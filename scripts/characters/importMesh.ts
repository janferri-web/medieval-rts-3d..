/**
 * Importa uma malha externa texturizada (ex.: gerada no Meshy, licença registrada em docs/ASSETS.md)
 * e a converte para o formato de personagem do jogo:
 *  - normaliza escala/orientação (pés em y=0, frente +Z, altura alvo);
 *  - ajusta o esqueleto de jogo (52 ossos + fixações) à malha: o corpo MakeHuman da variante de
 *    referência é posado membro a membro (ICP articulado) até coincidir com a malha importada;
 *  - transfere os pesos de pele pelo ponto mais próximo da superfície do corpo posado, com
 *    tratamento das peças soltas (tabardo/saiotes entre as pernas) e suavização na malha soldada;
 *  - gera LODs (meshoptimizer), corrige as frestas entre ilhas UV das texturas e exporta
 *    `public/characters/<id>.gltf.json` + albedo/orm/normal em webp.
 *
 * Uso: npx tsx scripts/characters/importMesh.ts <arquivo.glb> <id> [altura_m]
 * O esqueleto mantém nomes e convenções (rotação identidade no repouso), então todos os clipes
 * (`clipsFor`) e encaixes de equipamento continuam funcionando sem alteração.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO, Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { loadBase, loadSkeleton } from './mh';
import { buildBody, BodySpec } from './body';
import { loadGlb, normalize as normalizeMounted, weldMap as weldMounted, segment as segmentMounted } from './segmentMounted';
import { readFileSync } from 'node:fs';

type V3 = [number, number, number];
const OUT = join(process.cwd(), 'public', 'characters');

/** Corpo de referência (mesmas proporções da variante MakeHuman anterior). */
const SPECS: Record<string, BodySpec> = {
  kael: { female: false, muscle: 0.82, thin: 0.12, height: 0.26, asian: 0.0, african: 0 },
  lanceiro: { female: false, muscle: 0.6, thin: 0.2, height: 0.08, asian: 0.0, african: 0 },
  espadachim: { female: false, muscle: 0.65, thin: 0.18, height: 0.08, asian: 0.0, african: 0 },
  arqueiro: { female: false, muscle: 0.55, thin: 0.25, height: 0.08, asian: 0.0, african: 0 },
  // guerreiro da tribo de Tharok: corpulento, um pouco mais alto
  barb_guerreiro: { female: false, muscle: 0.8, thin: 0.1, height: 0.16, asian: 0.0, african: 0 },
  // cavaleiros (malha montada: o cavaleiro é separado do cavalo e ligado na pose sentada)
  cav_leve: { female: false, muscle: 0.6, thin: 0.2, height: 0.08, asian: 0.0, african: 0 },
  cav_pesada: { female: false, muscle: 0.7, thin: 0.1, height: 0.1, asian: 0.0, african: 0 },
  cav_arqueiro: { female: false, muscle: 0.55, thin: 0.25, height: 0.06, asian: 0.0, african: 0 },
  // A Coroa da Serra: rei Branor (maduro, manto cinza-oliva) e os leais vardanos
  branor: { female: false, muscle: 0.55, thin: 0.22, height: 0.06, asian: 0.0, african: 0 },
  leal_a: { female: false, muscle: 0.6, thin: 0.22, height: 0.04, asian: 0.0, african: 0 },
  leal_b: { female: true, muscle: 0.5, thin: 0.25, height: 0.04, asian: 0.0, african: 0 },
  // A Coroa Cativa: invasores do reino do falcão (infantaria de desembarque, combatente do convés) e os NPCs
  cc_infantaria: { female: false, muscle: 0.65, thin: 0.18, height: 0.08, asian: 0.0, african: 0 },
  cc_marinheira: { female: true, muscle: 0.55, thin: 0.22, height: 0.04, asian: 0.0, african: 0 },
  cc_almirante: { female: false, muscle: 0.55, thin: 0.2, height: 0.05, asian: 0.0, african: 0 },
  cc_piloto: { female: true, muscle: 0.45, thin: 0.28, height: 0.0, asian: 0.0, african: 0 },
};
/**
 * Correção do ponto de empunhadura (m, referencial da mão), medida no estúdio: centróide da mão
 * fechada (clipe de repouso com espada) menos o `grip` — aplicada a 70% para o cabo passar por
 * dentro dos dedos, não sobre os nós.
 */
/** personagens de luvas: as mãos transplantadas recebem a cor da luva, não a da pele */
const GLOVED = new Set(['cav_leve', 'cav_pesada']);
/** mangas fundidas ao tronco: posse dos braços pela distância à superfície dos ossos (como montado) */
const GEO_OWN = new Set(['barb_guerreiro', 'cav_arqueiro']);
/** mantos de pele/golas sobre os ombros: a camada externa segue a clavícula, não o braço */
const MANTLE = new Set(['barb_guerreiro']);
/** elmos com penacho: a altura sentada usa o topo do elmo, não a pluma */
const PLUMED = new Set(['cav_pesada']);
/**
 * pontas dos dedos marcadas à mão (referencial final, após a escala) quando os punhos estão
 * fundidos ao cinto/coxas e o rastreio do antebraço precisa de uma direção de partida
 */
const ELBOW: Record<string, Record<string, V3>> = {
  cav_pesada: { '.L': [0.27, 1.2, 0.17] },
  cav_arqueiro: { '.L': [0.25, 1.06, 0.2], '.R': [-0.3, 1.08, 0.08] },
};
const HAND_TIP: Record<string, Record<string, V3>> = {
  cav_pesada: { '.L': [0.15, 1.02, 0.4], '.R': [-0.3, 0.98, 0.36] },
  // mão esquerda (descartada, apoiada na cernelha) e direita pousada sobre a coxa
  cav_arqueiro: { '.L': [0.102, 0.974, 0.528], '.R': [-0.31, 0.81, 0.45] },
};
/** mangas largas (casaco bufante do Meshy): folga extra (m) para a manga continuar sendo braço */
const SLEEVE: Record<string, number> = { cav_arqueiro: 0.04 };
// mãos sem luva: toda pele perto do punho original sai (restos de dedos fora da cápsula)
const BARE_HAND = new Set(['cav_arqueiro']);
/** tom das mãos tirado do antebraço (rosto pintado mais escuro que os braços) */
const ARM_SKIN = new Set(['leal_b']);
/** marcadores de depuração (DEBUG_W) */
const dbgMarks: V3[] = [];
const GRIP_FIX: Record<string, { L: V3; R: V3 }> = {
  // empunhadura medida no punho fechado (centróide dedos+palma+polegar menos grip, 70%)
  lanceiro: { R: [0.0184 * 0.7, 0.0292 * 0.7, -0.0095 * 0.7], L: [-0.0209 * 0.7, 0.0399 * 0.7, -0.005 * 0.7] },
  espadachim: { R: [0.0191 * 0.7, 0.027 * 0.7, -0.0059 * 0.7], L: [-0.0223 * 0.7, 0.0242 * 0.7, -0.0024 * 0.7] },
};

// ---------------------------------------------------------------- álgebra mínima
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** transformação afim: R (linha-major 3x3) + t */
interface Xf {
  R: number[];
  t: V3;
}
const ident = (): Xf => ({ R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] });
const apply = (m: Xf, p: V3): V3 => [
  m.R[0] * p[0] + m.R[1] * p[1] + m.R[2] * p[2] + m.t[0],
  m.R[3] * p[0] + m.R[4] * p[1] + m.R[5] * p[2] + m.t[1],
  m.R[6] * p[0] + m.R[7] * p[1] + m.R[8] * p[2] + m.t[2],
];
const rotV = (m: Xf, p: V3): V3 => [m.R[0] * p[0] + m.R[1] * p[1] + m.R[2] * p[2], m.R[3] * p[0] + m.R[4] * p[1] + m.R[5] * p[2], m.R[6] * p[0] + m.R[7] * p[1] + m.R[8] * p[2]];
const compose = (a: Xf, b: Xf): Xf => {
  // a ∘ b
  const R = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) R[i * 3 + j] += a.R[i * 3 + k] * b.R[k * 3 + j];
  return { R, t: apply(a, b.t) };
};
/** rotação mínima que leva a direção u em v (ângulo limitado), em torno do pivô P */
function rotBetween(u: V3, v: V3, P: V3, maxAng: number): Xf {
  u = norm(u);
  v = norm(v);
  let ax = cross(u, v);
  const s = len(ax);
  const c = dot(u, v);
  let ang = Math.atan2(s, c);
  if (s < 1e-9) return ident();
  ax = mul(ax, 1 / s);
  ang = Math.min(ang, maxAng);
  const [x, y, z] = ax;
  const C = Math.cos(ang), S = Math.sin(ang), T = 1 - C;
  const R = [T * x * x + C, T * x * y - S * z, T * x * z + S * y, T * x * y + S * z, T * y * y + C, T * y * z - S * x, T * x * z - S * y, T * y * z + S * x, T * z * z + C];
  const m: Xf = { R, t: [0, 0, 0] };
  const rp = rotV(m, P);
  m.t = sub(P, rp);
  return m;
}

/** grade espacial de pontos */
class PointGrid {
  cells = new Map<string, number[]>();
  constructor(public pts: V3[], public h: number) {
    pts.forEach((p, i) => {
      const k = this.key(p);
      let c = this.cells.get(k);
      if (!c) this.cells.set(k, (c = []));
      c.push(i);
    });
  }
  key(p: V3) {
    return `${Math.floor(p[0] / this.h)},${Math.floor(p[1] / this.h)},${Math.floor(p[2] / this.h)}`;
  }
  /** índices num raio (em células) */
  *near(p: V3, rc: number) {
    const cx = Math.floor(p[0] / this.h), cy = Math.floor(p[1] / this.h), cz = Math.floor(p[2] / this.h);
    for (let x = cx - rc; x <= cx + rc; x++)
      for (let y = cy - rc; y <= cy + rc; y++)
        for (let z = cz - rc; z <= cz + rc; z++) {
          const c = this.cells.get(`${x},${y},${z}`);
          if (c) yield* c;
        }
  }
}

/** ponto mais próximo num triângulo (Ericson), devolve baricêntricas */
function closestTri(p: V3, a: V3, b: V3, c: V3): [number, number, number] {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b);
  const d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [1 - v, v, 0];
  }
  const cp = sub(p, c);
  const d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [1 - w, 0, w];
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [0, 1 - w, w];
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  return [1 - v - w, v, w];
}

async function main() {
  const [file, id, hArg] = process.argv.slice(2);
  if (!file || !id || !SPECS[id]) throw new Error('uso: importMesh.ts <arquivo.glb> <id: ' + Object.keys(SPECS).join('|') + '> [altura]');
  const t0 = Date.now();
  // ------------------------------------------------------------ malha importada
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const src = await io.read(file);
  const node = src.getRoot().listNodes().find((n) => n.getMesh())!;
  const prim = node.getMesh()!.listPrimitives()[0];
  const wm = node.getWorldMatrix();
  const P0 = prim.getAttribute('POSITION')!, N0 = prim.getAttribute('NORMAL'), UV0 = prim.getAttribute('TEXCOORD_0')!;
  let nv = P0.getCount();
  const pos: V3[] = [], nrm: V3[] = [], uv: [number, number][] = [];
  for (let i = 0; i < nv; i++) {
    const p = P0.getElement(i, []) as V3;
    pos.push([wm[0] * p[0] + wm[4] * p[1] + wm[8] * p[2] + wm[12], wm[1] * p[0] + wm[5] * p[1] + wm[9] * p[2] + wm[13], wm[2] * p[0] + wm[6] * p[1] + wm[10] * p[2] + wm[14]]);
    const n = N0 ? (N0.getElement(i, []) as V3) : [0, 1, 0];
    nrm.push(norm([wm[0] * n[0] + wm[4] * n[1] + wm[8] * n[2], wm[1] * n[0] + wm[5] * n[1] + wm[9] * n[2], wm[2] * n[0] + wm[6] * n[1] + wm[10] * n[2]]));
    uv.push(UV0.getElement(i, []) as [number, number]);
  }
  let idx = Array.from(prim.getIndices()!.getArray()!);
  // modo montado: só o cavaleiro (separado do cavalo), nas coordenadas normalizadas do cavalo
  const MOUNT = process.env.MOUNTED_SEG;
  let seatH: V3 = [0, 0, 0];
  if (MOUNT) {
    const Lm = await loadGlb(file);
    normalizeMounted(Lm.pos);
    const lab = segmentMounted(Lm, JSON.parse(readFileSync(MOUNT, 'utf8')), weldMounted(Lm.pos, 0.004));
    const mp = new Map<number, number>();
    pos.length = nrm.length = uv.length = 0;
    idx = [];
    for (let t = 0; t < Lm.idx.length; t += 3) {
      const tv = [Lm.idx[t], Lm.idx[t + 1], Lm.idx[t + 2]];
      if (!tv.every((v) => lab[v] === 1)) continue;
      for (const v of tv) {
        let j = mp.get(v);
        if (j === undefined) {
          j = pos.length;
          mp.set(v, j);
          pos.push([...Lm.pos[v]] as V3);
          nrm.push(norm(Lm.nrm[v]));
          uv.push(Lm.uv[v]);
        }
        idx.push(j);
      }
    }
    nv = pos.length;
    // topo da cabeça/elmo: a fatia mais alta com largura de cabeça (penachos e plumas são estreitos)
    let top = Math.max(...pos.map((p) => p[1]));
    for (let y = top; PLUMED.has(id) && y > top - 0.6; y -= 0.01) {
      const sl = pos.filter((p) => p[1] > y - 0.01 && p[1] <= y);
      if (sl.length < 4) continue;
      const w = Math.max(...sl.map((p) => p[0])) - Math.min(...sl.map((p) => p[0]));
      if (w > 0.16) {
        if (y < top - 0.02) console.log(`montado: topo sem penacho ${y.toFixed(3)} (malha ${top.toFixed(3)})`);
        top = y;
        break;
      }
    }
    const sp = pos.filter((p) => Math.abs(p[0]) < 0.08 && p[2] > -0.35 && p[2] < 0.12);
    const seat = Math.min(...sp.map((p) => p[1]));
    const seatPts = sp.filter((p) => p[1] < seat + 0.03);
    seatH = [0, seat, seatPts.reduce((a, p) => a + p[2], 0) / seatPts.length];
    (globalThis as unknown as { __mount: { top: number; seat: number } }).__mount = { top, seat };
    console.log(`montado: cavaleiro ${nv} vértices, topo ${top.toFixed(3)}, assento ${seatH.map((v) => v.toFixed(3))}`);
  }
  // ------------------------------------------------------------ corpo de referência
  const base = loadBase();
  const sk = loadSkeleton();
  const body = buildBody(base, sk, SPECS[id]);
  // o topo da malha fica acima do couro cabeludo: cabelo (Kael) ou elmo (lanceiro)
  const TOP: Record<string, number> = { barb_guerreiro: 0.04, kael: 0.015, lanceiro: 0.06, espadachim: 0.07, arqueiro: 0.05, cav_leve: 0.07, cav_pesada: 0.07, cav_arqueiro: 0.06 };
  const H = hArg ? +hArg : body.lm.H + (TOP[id] ?? 0.02);
  // assento do cavaleiro (≈ 9 cm abaixo da articulação do quadril) e escala pela altura sentado
  const seatR: V3 = [0, body.lm.hipY - 0.09, body.bones[body.boneIndex.get('thigh.L')!].head[2]];
  if (MOUNT) {
    const { top, seat } = (globalThis as unknown as { __mount: { top: number; seat: number } }).__mount;
    const sc = (H - seatR[1]) / (top - seat);
    for (const p of pos) for (let k = 0; k < 3; k++) p[k] = (p[k] - seatH[k]) * sc + seatR[k];
    console.log(`montado: escala do cavaleiro ${sc.toFixed(3)}`);
  } else {
    // escala e alinhamento: pés em 0, centro x = 0, tronco alinhado em z com o corpo de referência
    let mn: V3 = [1e9, 1e9, 1e9], mx: V3 = [-1e9, -1e9, -1e9];
    for (const p of pos) for (let k = 0; k < 3; k++) (mn[k] = Math.min(mn[k], p[k])), (mx[k] = Math.max(mx[k], p[k]));
    const sc = H / (mx[1] - mn[1]);
    for (const p of pos) {
      p[0] = (p[0] - (mn[0] + mx[0]) / 2) * sc;
      p[1] = (p[1] - mn[1]) * sc;
      p[2] *= sc;
    }
  }
  const bodyTris: number[] = [];
  for (const f of base.groups.get('body')!) bodyTris.push(f.v[0], f.v[1], f.v[2], f.v[0], f.v[2], f.v[3]);
  const used = [...new Set(bodyTris)];
  const zMean = (pts: Iterable<V3>, y0: number, y1: number) => {
    let s = 0, c = 0;
    for (const p of pts) if (p[1] > y0 && p[1] < y1) (s += p[2]), c++;
    return s / Math.max(1, c);
  };
  const mhP = (v: number): V3 => [body.pos[v * 3], body.pos[v * 3 + 1], body.pos[v * 3 + 2]];
  const lm = body.lm;
  const dz = zMean(used.map(mhP), lm.waistY, lm.chestY) - zMean(pos, lm.waistY, lm.chestY);
  for (const p of pos) p[2] += dz;
  seatR[2] += dz;

  // ------------------------------------------------------------ soldagem
  // A malha exportada vem dividida em centenas de ilhas (uma por ilha UV) cujas bordas não
  // compartilham vértices e ficam afastadas por ~1 mm. Soldamos por tolerância (vértices de
  // ilhas vizinhas passam a ter posição e pesos idênticos) e prendemos as junções em T à aresta
  // vizinha — assim a pele não abre frestas quando o corpo se deforma.
  const TOL = 0.0035;
  const par = new Int32Array(nv).map((_, i) => i);
  const find = (i: number): number => {
    while (par[i] !== i) i = par[i] = par[par[i]];
    return i;
  };
  {
    const g = new PointGrid(pos, TOL);
    for (let i = 0; i < nv; i++)
      for (const j of g.near(pos[i], 1)) {
        if (j <= i) continue;
        const d = sub(pos[i], pos[j]);
        if (dot(d, d) < TOL * TOL) par[find(j)] = find(i);
      }
  }
  let weld = new Int32Array(nv);
  const wpos: V3[] = [];
  const wnrm: V3[] = [];
  {
    const rootId = new Map<number, number>();
    const cnt: number[] = [];
    for (let i = 0; i < nv; i++) {
      const r = find(i);
      let w = rootId.get(r);
      if (w === undefined) {
        w = wpos.length;
        rootId.set(r, w);
        wpos.push([0, 0, 0]);
        wnrm.push([0, 0, 0]);
        cnt.push(0);
      }
      weld[i] = w;
      wpos[w] = add(wpos[w], pos[i]);
      cnt[w]++;
    }
    wpos.forEach((p, w) => (wpos[w] = mul(p, 1 / cnt[w])));
  }
  // junções em T: vértice de borda sobre a aresta de borda de outra ilha
  const tj: { v: number; a: number; c: number; t: number }[] = [];
  {
    const eu = new Map<string, number>();
    for (let t = 0; t < idx.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = weld[idx[t + k]], b = weld[idx[t + ((k + 1) % 3)]];
        if (a === b) continue;
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        eu.set(key, (eu.get(key) ?? 0) + 1);
      }
    const bEdges: [number, number][] = [];
    const bVerts = new Set<number>();
    for (const [k, c] of eu)
      if (c === 1) {
        const [a, b] = k.split('_').map(Number);
        bEdges.push([a, b]);
        bVerts.add(a);
        bVerts.add(b);
      }
    const EH = 0.02;
    const eg = new Map<string, number[]>();
    bEdges.forEach(([a, b], ei) => {
      const lo = [0, 1, 2].map((k) => Math.floor((Math.min(wpos[a][k], wpos[b][k]) - TOL) / EH));
      const hi = [0, 1, 2].map((k) => Math.floor((Math.max(wpos[a][k], wpos[b][k]) + TOL) / EH));
      for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let z = lo[2]; z <= hi[2]; z++) {
            const k = `${x},${y},${z}`;
            let l = eg.get(k);
            if (!l) eg.set(k, (l = []));
            l.push(ei);
          }
    });
    for (const v of bVerts) {
      const p = wpos[v];
      let best = -1, bd = TOL * 1.2, bt = 0;
      for (const ei of eg.get(p.map((c) => Math.floor(c / EH)).join(',')) ?? []) {
        const [a, b] = bEdges[ei];
        if (a === v || b === v) continue;
        const ab = sub(wpos[b], wpos[a]);
        const L2 = dot(ab, ab);
        if (L2 < 1e-12) continue;
        const t = dot(sub(p, wpos[a]), ab) / L2;
        if (t <= 0.02 || t >= 0.98) continue;
        const d = len(sub(p, add(wpos[a], mul(ab, t))));
        if (d < bd) (bd = d), (best = ei), (bt = t);
      }
      if (best >= 0) {
        const [a, c] = bEdges[best];
        tj.push({ v, a, c, t: bt });
      }
    }
    for (const j of tj) wpos[j.v] = add(mul(wpos[j.a], 1 - j.t), mul(wpos[j.c], j.t));
    // divide o triângulo dono da aresta em cada junção: as bordas das ilhas passam a coincidir
    // vértice a vértice (costura real), o que fecha as frestas e permite simplificar os LODs
    const ek = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
    const tri: number[][] = [];
    for (let t = 0; t < idx.length; t += 3) tri.push([idx[t], idx[t + 1], idx[t + 2]]);
    const owner = new Map<string, number>();
    tri.forEach((tr, ti) => {
      for (let k = 0; k < 3; k++) {
        const key = ek(weld[tr[k]], weld[tr[(k + 1) % 3]]);
        if (eu.get(key) === 1) owner.set(key, ti);
      }
    });
    const byEdge = new Map<string, { v: number; a: number; t: number }[]>();
    for (const j of tj) {
      const key = ek(j.a, j.c);
      let l = byEdge.get(key);
      if (!l) byEdge.set(key, (l = []));
      l.push({ v: j.v, a: j.a, t: j.t });
    }
    const wl = Array.from(weld);
    let splits = 0;
    for (const [key, list] of byEdge) {
      const ti = owner.get(key);
      if (ti === undefined) continue;
      const tr = tri[ti];
      let k = 0;
      while (k < 3 && ek(wl[tr[k]], wl[tr[(k + 1) % 3]]) !== key) k++;
      if (k === 3) continue;
      const p0 = tr[k], p1 = tr[(k + 1) % 3], o = tr[(k + 2) % 3];
      const pts = list
        .map((j) => ({ v: j.v, s: wl[p0] === j.a ? j.t : 1 - j.t }))
        .sort((x, y) => x.s - y.s)
        .filter((j, i, arr) => i === 0 || j.s - arr[i - 1].s > 1e-4);
      const chain = [p0];
      for (const j of pts) {
        const ni = pos.length;
        pos.push([...wpos[j.v]] as V3);
        nrm.push(norm(add(mul(nrm[p0], 1 - j.s), mul(nrm[p1], j.s))));
        uv.push([uv[p0][0] * (1 - j.s) + uv[p1][0] * j.s, uv[p0][1] * (1 - j.s) + uv[p1][1] * j.s]);
        wl.push(j.v);
        chain.push(ni);
        splits++;
      }
      chain.push(p1);
      tri[ti] = [chain[0], chain[1], o];
      for (let c = 1; c < chain.length - 1; c++) tri.push([chain[c], chain[c + 1], o]);
      const last = tri.length - 1;
      const kOut = ek(wl[p1], wl[o]);
      if (owner.get(kOut) === ti) owner.set(kOut, last);
    }
    idx.length = 0;
    for (const tr of tri) idx.push(...tr);
    nv = pos.length;
    weld = Int32Array.from(wl);
    console.log(`soldagem: ${P0.getCount()} -> ${wpos.length} vértices, ${bEdges.length} arestas de borda, ${tj.length} junções em T (${splits} divisões)`);
  }
  for (let i = 0; i < nv; i++) pos[i] = [...wpos[weld[i]]] as V3;
  const nw = wpos.length;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [weld[idx[t]], weld[idx[t + 1]], weld[idx[t + 2]]];
    const fn = cross(sub(wpos[b], wpos[a]), sub(wpos[c], wpos[a]));
    for (const v of [a, b, c]) wnrm[v] = add(wnrm[v], fn);
  }
  for (let i = 0; i < nw; i++) wnrm[i] = norm(wnrm[i]);
  const adj: Set<number>[] = Array.from({ length: nw }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) {
    const v = [weld[idx[t]], weld[idx[t + 1]], weld[idx[t + 2]]];
    for (let k = 0; k < 3; k++) {
      adj[v[k]].add(v[(k + 1) % 3]);
      adj[v[(k + 1) % 3]].add(v[k]);
    }
  }
  for (const j of tj) {
    for (const o of [j.a, j.c]) {
      adj[j.v].add(o);
      adj[o].add(j.v);
    }
  }
  // amostras de superfície (vértices + centróides) para o ajuste
  const samp: V3[] = [...wpos];
  const sampN: V3[] = [...wnrm];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [weld[idx[t]], weld[idx[t + 1]], weld[idx[t + 2]]];
    samp.push(mul(add(add(wpos[a], wpos[b]), wpos[c]), 1 / 3));
    sampN.push(norm(cross(sub(wpos[b], wpos[a]), sub(wpos[c], wpos[a]))));
  }
  const sgrid = new PointGrid(samp, 0.03);

  // ------------------------------------------------------------ ICP articulado
  const bones = body.bones;
  const nb = bones.length;
  const bi = body.boneIndex;
  const M: Xf[] = bones.map(() => ident());
  const children: number[][] = bones.map(() => []);
  bones.forEach((b, i) => b.parent && children[bi.get(b.parent)!].push(i));
  const subtree = (b: number): number[] => [b, ...children[b].flatMap(subtree)];
  const dom = new Int32Array(base.nVerts).fill(-1);
  for (const v of used) dom[v] = body.jIdx[v * 4];
  // normais de repouso do corpo de referência
  const mhN: V3[] = Array.from({ length: base.nVerts }, () => [0, 0, 0] as V3);
  for (let t = 0; t < bodyTris.length; t += 3) {
    const [a, b, c] = [bodyTris[t], bodyTris[t + 1], bodyTris[t + 2]];
    const fn = cross(sub(mhP(b), mhP(a)), sub(mhP(c), mhP(a)));
    for (const v of [a, b, c]) mhN[v] = add(mhN[v], fn);
  }
  for (const v of used) mhN[v] = norm(mhN[v]);
  const posed = (v: number): V3 => {
    let r: V3 = [0, 0, 0];
    const p = mhP(v);
    for (let k = 0; k < 4; k++) {
      const w = body.jW[v * 4 + k];
      if (w > 0) r = add(r, mul(apply(M[body.jIdx[v * 4 + k]], p), w));
    }
    return r;
  };
  const posedN = (v: number): V3 => norm(rotV(M[body.jIdx[v * 4]], mhN[v]));
  const head = (b: number) => apply(M[b], bones[b].head);
  const applyTo = (b: number, D: Xf) => {
    for (const s of subtree(b)) M[s] = compose(D, M[s]);
  };
  /** correspondências: vértice do corpo (do osso) -> amostra mais próxima com normal compatível */
  const pairs = (bset: Set<number>, maxD: number) => {
    const P: V3[] = [], Q: V3[] = [];
    for (const v of used) {
      if (!bset.has(dom[v])) continue;
      const p = posed(v), n = posedN(v);
      let best = -1, bd = maxD * maxD;
      for (const i of sgrid.near(p, Math.ceil(maxD / sgrid.h))) {
        if (dot(sampN[i], n) < 0.25) continue;
        const d = sub(samp[i], p);
        const dd = dot(d, d);
        if (dd < bd) (bd = dd), (best = i);
      }
      if (best >= 0) P.push(p), Q.push(samp[best]);
    }
    return { P, Q };
  };
  const mean = (a: V3[]) => mul(a.reduce((s, p) => add(s, p), [0, 0, 0] as V3), 1 / Math.max(1, a.length));
  const fitBone = (name: string, extra: string[], child: string | null, maxD: number) => {
    const b = bi.get(name)!;
    const bset = new Set([b, ...extra.map((e) => bi.get(e)!)]);
    const { P, Q } = pairs(bset, maxD);
    if (P.length < 8) return;
    const piv = head(b);
    const cp = mean(P), cq = mean(Q);
    applyTo(b, rotBetween(sub(cp, piv), sub(cq, piv), piv, 0.25));
    if (child) {
      // comprimento do segmento: razão das projeções médias no eixo do osso
      const c = bi.get(child)!;
      const ch = head(c);
      const ax = norm(sub(ch, piv));
      const { P: P2, Q: Q2 } = pairs(bset, maxD);
      let sp = 0, sq = 0;
      for (let i = 0; i < P2.length; i++) (sp += dot(sub(P2[i], piv), ax)), (sq += dot(sub(Q2[i], piv), ax));
      if (sp > 1e-3) {
        const s = Math.min(1.15, Math.max(0.87, sq / sp));
        const L = dot(sub(ch, piv), ax);
        applyTo(c, { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: mul(ax, (s - 1) * L) });
      }
    }
  };
  const fingers = (s: string) => ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((k) => `${f}${k}${s}`));
  // ---- juntas medidas diretamente na geometria (linha central dos membros).
  // O ICP por correspondência se deixa levar pelas roupas (tabardo, botas, braçadeiras) e
  // desloca joelhos/cotovelos; a linha central das seções transversais não.
  const R0 = (n: string): V3 => [...bones[bi.get(n)!].head] as V3;
  const aim = (name: string, child: string, target: V3) => {
    const b = bi.get(name)!, c = bi.get(child)!;
    const P = head(b);
    applyTo(b, rotBetween(sub(head(c), P), sub(target, P), P, Math.PI));
    applyTo(c, { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: sub(target, head(c)) });
  };
  /** centróide das amostras de um lado do corpo numa fatia horizontal */
  const hslice = (y: number, sx: number, h = 0.012, minX = 0.04): V3 | null => {
    let sxm = 0, szm = 0, c = 0;
    for (const p of samp)
      if (Math.abs(p[1] - y) < h && p[0] * sx > minX) {
        sxm += p[0];
        szm += p[2];
        c++;
      }
    return c > 10 ? [sxm / c, y, szm / c] : null;
  };
  /** linha central do braço: fatias perpendiculares ao eixo, iteradas */
  const armLine = (S: V3, sx: number) => {
    let T: V3 = S, td = 0;
    for (const p of samp) {
      if (p[0] * sx < Math.abs(S[0]) + 0.12 || p[1] > S[1]) continue;
      const d = len(sub(p, S));
      if (d > td) (td = d), (T = p);
    }
    const N = 28;
    let pts: V3[] = Array.from({ length: N + 1 }, (_, i) => add(S, mul(sub(T, S), i / N)));
    for (let it = 0; it < 4; it++) {
      const next = pts.map((p) => [...p] as V3);
      for (let i = 4; i < N - 1; i++) {
        const D = norm(sub(pts[i + 1], pts[i - 1]));
        let acc: V3 = [0, 0, 0], c = 0;
        for (const q of samp) {
          if (q[0] * sx < 0.1) continue;
          const r = sub(q, pts[i]);
          const a = dot(r, D);
          if (Math.abs(a) > 0.012) continue;
          if (len(sub(r, mul(D, a))) > 0.085) continue;
          acc = add(acc, q);
          c++;
        }
        if (c > 6) next[i] = mul(acc, 1 / c);
      }
      // suaviza a linha (as braçadeiras/ombreiras não podem entortá-la)
      for (let i = 1; i < N; i++) pts[i] = mul(add(add(next[i - 1], mul(next[i], 2)), next[i + 1]), 0.25);
      pts[0] = S;
      pts[N] = T;
    }
    const cum = [0];
    for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
    const at = (f: number): V3 => {
      const L = f * cum[N];
      let i = 1;
      while (i < N && cum[i] < L) i++;
      const t = (L - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
      return add(pts[i - 1], mul(sub(pts[i], pts[i - 1]), t));
    };
    return { at, T };
  };
  const handInfo: Record<string, { W: V3; d: V3; sx: number; L: number }> = {};
  /** IK de dois segmentos: joelho/cotovelo entre A e C com comprimentos l1, l2, dobrando para `pole` */
  const ik2 = (A: V3, C: V3, l1: number, l2: number, pole: V3): V3 => {
    const d = sub(C, A);
    const dist = Math.min(len(d), (l1 + l2) * 0.999);
    const dir = norm(d);
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pp = norm(sub(pole, mul(dir, dot(pole, dir))));
    return add(add(A, mul(dir, a)), mul(pp, h));
  };
  if (MOUNT)
    for (const s of ['.L', '.R']) {
      const sx = s === '.L' ? 1 : -1;
      // pernas: tornozelo = centro do cano da bota acima da sola; ponta = frente do pé; joelho por IK
      const side = samp.filter((p) => p[0] * sx > 0.06);
      const sole = Math.min(...side.map((p) => p[1]));
      const foot = side.filter((p) => p[1] < sole + 0.16);
      const toe = foot.reduce((a, p) => (p[2] > a[2] ? p : a));
      const sl = side.filter((p) => Math.abs(p[1] - (sole + 0.13)) < 0.015 && p[2] < toe[2] - 0.08);
      const ank = mul(sl.reduce((a, p) => add(a, p), [0, 0, 0] as V3), 1 / sl.length);
      const hip = head(bi.get('thigh' + s)!);
      const lT = len(sub(R0('shin' + s), R0('thigh' + s))), lS = len(sub(R0('foot' + s), R0('shin' + s)));
      const knee = ik2(hip, ank, lT, lS, norm([sx * 0.3, 0, 1]));
      aim('thigh' + s, 'shin' + s, knee);
      aim('shin' + s, 'foot' + s, ank);
      const fd = norm([toe[0] - ank[0], 0, toe[2] - ank[2]]);
      aim('foot' + s, 'toes' + s, [toe[0] - fd[0] * 0.075, sole + R0('toes' + s)[1], toe[2] - fd[2] * 0.075]);
      // braços: ponta dos dedos = ponto da mão mais distante do ombro; punho recuado da ponta ao
      // longo do antebraço; cotovelo por IK (para fora, para trás e para baixo)
      const S = head(bi.get('upperarm' + s)!);
      const e0 = R0('forearm' + s), w0 = R0('hand' + s);
      const up = len(sub(e0, R0('upperarm' + s))), fo = len(sub(w0, e0));
      let T: V3 = S, td = 0;
      for (const p of samp) {
        if (p[0] * sx < 0.02 || p[1] < seatR[1] + 0.05 || p[1] > S[1] || p[2] < seatR[2] - 0.05) continue;
        const d = len(sub(p, S));
        if (d > td) (td = d), (T = p);
      }
      const pole = norm([sx * 0.55, -0.35, -0.75]);
      let Wr: V3 = sub(T, mul(norm(sub(T, S)), 0.11)), E: V3 = S;
      for (let it = 0; it < 4; it++) {
        E = ik2(S, Wr, up, fo, pole);
        Wr = sub(T, mul(norm(sub(T, E)), 0.11));
      }
      // o braço do modelo é mais longo que o de referência: com o alcance no limite o IK alinha o
      // cotovelo na reta ombro–punho, que atravessa o peito. Cotovelo pela geometria da manga:
      // parte de um palpite aberto para fora/trás e converge ao eixo do tubo (média das amostras
      // vizinhas, só do lado de fora do tronco).
      {
        const reach = len(sub(Wr, S)), k = Math.max(1, (reach * 1.12) / (up + fo));
        const eo = ELBOW[id]?.[s];
        let Eg = eo ?? ik2(S, Wr, up * k, fo * k, norm([sx * 0.8, -0.2, -0.55]));
        const minX = eo ? eo[0] * sx - 0.06 : 0.1;
        for (let it = 0; it < 8; it++) {
          let c: V3 = [0, 0, 0], n = 0;
          for (const p of samp)
            if (p[0] * sx > minX && len(sub(p, Eg)) < 0.1) (c = add(c, p)), n++;
          if (n < 8) break;
          Eg = mul(c, 1 / n);
        }
        if (HAND_TIP[id]) {
          T = HAND_TIP[id][s];
          Wr = sub(T, mul(norm(sub(T, Eg)), 0.11));
          if (process.env.TUBE) dbgMarks.push(T, Wr);
        } else
        // antebraço: segue o tubo a partir do cotovelo (centróide de fatias perpendiculares); a
        // ponta dos dedos é o último ponto do tubo — a mão pousada na coxa não puxa para a túnica
        {
          let c = Eg, dir = norm(sub(Wr, Eg));
          const path: V3[] = [];
          let tip: V3 | null = null;
          for (let st = 0; st < 22; st++) {
            const nx = add(c, mul(dir, 0.03));
            let cc: V3 = [0, 0, 0], n = 0;
            const pts: V3[] = [];
            for (const p of samp)
              if (Math.abs(dot(sub(p, nx), dir)) < 0.018 && len(sub(p, nx)) < 0.075) (cc = add(cc, p)), n++, pts.push(p);
            // a mão termina quando a fatia fica rala (sobram só alças/dobras soltas)
            if (n < (st > 6 ? 10 : 3)) break;
            cc = mul(cc, 1 / n);
            const spread = pts.reduce((a, p) => a + len(sub(p, cc)), 0) / n;
            const nd = norm(sub(cc, c));
            if (st > 2 && dot(nd, dir) < 0.5) break;
            // não atravessa para o outro lado do corpo nem volta para trás
            if (cc[0] * sx < -0.06 || nd[2] < -0.2) break;
            dir = norm(add(mul(dir, 0.6), mul(nd, 0.4)));
            c = cc;
            path.push(c);
            // farthest point of this slice along dir: candidate fingertip
            let best = -1e9;
            for (const p of pts) {
              const pr = dot(sub(p, Eg), dir);
              if (pr > best) (best = pr), (tip = p);
            }
            if (process.env.TUBE) console.log(`tubo ${s} ${st}: n ${n} dispersão ${spread.toFixed(3)} ${c.map((v) => v.toFixed(3))}`);
            if (spread > 0.075) break;
          }
          if (tip && path.length > 4) {
            const Tn = tip as V3;
            if (process.env.TUBE) dbgMarks.push(...path, Tn);
            console.log(`montado ${s}: tubo ${path.length} passos, dedos ${T.map((v) => v.toFixed(3))} → ${Tn.map((v) => v.toFixed(3))}`);
            T = Tn;
            Wr = sub(T, mul(norm(sub(T, Eg)), 0.11));
          }
        }
        console.log(`montado ${s}: cotovelo IK ${E.map((v) => v.toFixed(3))} → manga ${Eg.map((v) => v.toFixed(3))} (alcance ${reach.toFixed(3)}, ref ${(up + fo).toFixed(3)})`);
        E = Eg;
      }
      aim('upperarm' + s, 'forearm' + s, E);
      aim('forearm' + s, 'hand' + s, Wr);
      const hb = bi.get('hand' + s)!, mb = bi.get('middle1' + s)!;
      const Wp = head(hb);
      applyTo(hb, rotBetween(sub(head(mb), Wp), sub(T, Wp), Wp, Math.PI));
      const m3b = bi.get('middle3' + s)!;
      const tipNow = apply(M[m3b], bones[m3b].tail as V3);
      const k = Math.min(1.35, Math.max(0.85, len(sub(T, Wp)) / Math.max(0.05, len(sub(tipNow, Wp)))));
      applyTo(hb, { R: [k, 0, 0, 0, k, 0, 0, 0, k], t: sub(Wp, mul(Wp, k)) });
      handInfo[s] = { W: Wp, d: norm(sub(T, Wp)), sx, L: len(sub(T, Wp)) };
      const f3 = (v: V3) => v.map((x) => x.toFixed(3)).join(',');
      console.log(`montado ${s}: quadril ${f3(hip)} joelho ${f3(knee)} tornozelo ${f3(ank)} ponta ${f3(toe)} | ombro ${f3(S)} cotovelo ${f3(E)} punho ${f3(Wr)} dedos ${f3(T)}`);
    }
  else
  for (const s of ['.L', '.R']) {
    const sx = s === '.L' ? 1 : -1;
    // pernas: joelho e tornozelo nas alturas anatômicas do corpo de referência, centrados na seção
    const knee0 = R0('shin' + s), ank0 = R0('foot' + s), toe0 = R0('toes' + s);
    const kc = hslice(knee0[1], sx);
    const ac = hslice(0.16, sx) ?? hslice(0.2, sx);
    if (kc && ac) {
      aim('thigh' + s, 'shin' + s, [kc[0], knee0[1], kc[2]]);
      aim('shin' + s, 'foot' + s, [ac[0], ank0[1], ac[2]]);
      // ponta do pé: frente da bota, recuada até a articulação dos dedos
      let zf = -1e9;
      for (const p of samp) if (p[1] < 0.06 && p[0] * sx > 0.04 && Math.abs(p[0] - ac[0]) < 0.08) zf = Math.max(zf, p[2]);
      aim('foot' + s, 'toes' + s, [ac[0] + (toe0[0] - ank0[0]), toe0[1], zf - 0.075]);
    }
    // braços: proporções do corpo de referência ao longo da linha central do braço
    const S = head(bi.get('upperarm' + s)!);
    const e0 = R0('forearm' + s), w0 = R0('hand' + s), m3 = bones[bi.get('middle3' + s)!].tail as V3;
    const up = len(sub(e0, R0('upperarm' + s))), fo = len(sub(w0, e0)), ha = len(sub(m3, w0));
    const tot = up + fo + ha;
    const line = armLine(S, sx);
    const E = line.at(up / tot), Wr = line.at((up + fo) / tot);
    aim('upperarm' + s, 'forearm' + s, E);
    aim('forearm' + s, 'hand' + s, Wr);
    // mão: o médio aponta para a ponta dos dedos
    const hb = bi.get('hand' + s)!, mb = bi.get('middle1' + s)!;
    const Wp = head(hb);
    applyTo(hb, rotBetween(sub(head(mb), Wp), sub(line.T, Wp), Wp, Math.PI));
    // tamanho da mão: escala uniforme em torno do punho até a ponta do médio alcançar a da malha
    const m3b = bi.get('middle3' + s)!;
    const tipNow = apply(M[m3b], bones[m3b].tail as V3);
    const k = Math.min(1.35, Math.max(0.85, len(sub(line.T, Wp)) / Math.max(0.05, len(sub(tipNow, Wp)))));
    applyTo(hb, { R: [k, 0, 0, 0, k, 0, 0, 0, k], t: sub(Wp, mul(Wp, k)) });
    handInfo[s] = { W: Wp, d: norm(sub(line.T, Wp)), sx, L: len(sub(line.T, Wp)) };
  }
  const J: V3[] = bones.map((_, i) => head(i));
  const gf = GRIP_FIX[id];
  if (gf) for (const sd of ['L', 'R'] as const) J[bi.get('grip.' + sd)!] = add(J[bi.get('grip.' + sd)!], gf[sd]);
  const fitLog = ['upperarm.L', 'forearm.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L'].map((n) => `${n} ${J[bi.get(n)!].map((v) => v.toFixed(3)).join(',')}`);
  console.log('juntas ajustadas:\n  ' + fitLog.join('\n  '));

  // ------------------------------------------------------------ transferência de pesos
  const tp: V3[] = used.map(posed);
  const tpI = new Map(used.map((v, i) => [v, i]));
  const tris = bodyTris.map((v) => tpI.get(v)!);
  const triGrid = new Map<string, number[]>();
  const TH = 0.05;
  for (let t = 0; t < tris.length; t += 3) {
    const a = tp[tris[t]], b = tp[tris[t + 1]], c = tp[tris[t + 2]];
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(a[k], b[k], c[k]) / TH));
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(a[k], b[k], c[k]) / TH));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const k = `${x},${y},${z}`;
          let l = triGrid.get(k);
          if (!l) triGrid.set(k, (l = []));
          l.push(t);
        }
  }
  // segmentos dos ossos posados: evita herdar pesos de um membro vizinho (ex.: mão encostada na coxa)
  const segA: V3[] = bones.map((_, b) => J[b]);
  const segB: V3[] = bones.map((b, i) => apply(M[i], b.tail));
  const segD = (p: V3, b: number) => {
    const ab = sub(segB[b], segA[b]);
    const L2 = dot(ab, ab);
    const t = L2 > 1e-9 ? Math.min(1, Math.max(0, dot(sub(p, segA[b]), ab) / L2)) : 0;
    return len(sub(p, add(segA[b], mul(ab, t))));
  };
  const deforming = bones.map((b, i) => (b.attach ? -1 : i)).filter((i) => i >= 0);
  const triBone = (t: number) => body.jIdx[used[tris[t]] * 4];
  const W: Map<number, number>[] = [];
  const dist = new Float32Array(nw);
  for (let i = 0; i < nw; i++) {
    const p = wpos[i], n = wnrm[i];
    let capMin = 1e9;
    for (const b of deforming) capMin = Math.min(capMin, segD(p, b));
    const capCache = new Map<number, number>();
    let best = -1, bs = 1e9, bb: [number, number, number] = [1, 0, 0], bd = 0;
    for (let r = 1; r <= 8 && best < 0; r *= 2) {
      const c = p.map((v) => Math.floor(v / TH));
      const seen = new Set<number>();
      for (let x = c[0] - r; x <= c[0] + r; x++)
        for (let y = c[1] - r; y <= c[1] + r; y++)
          for (let z = c[2] - r; z <= c[2] + r; z++)
            for (const t of triGrid.get(`${x},${y},${z}`) ?? []) {
              if (seen.has(t)) continue;
              seen.add(t);
              const a = tp[tris[t]], b = tp[tris[t + 1]], cc = tp[tris[t + 2]];
              const bc = closestTri(p, a, b, cc);
              const q = add(add(mul(a, bc[0]), mul(b, bc[1])), mul(cc, bc[2]));
              const d = len(sub(p, q));
              const fn = norm(cross(sub(b, a), sub(cc, a)));
              // penaliza superfícies voltadas para o lado oposto (ex.: a outra perna)
              const tb = triBone(t);
              let cd = capCache.get(tb);
              if (cd === undefined) capCache.set(tb, (cd = segD(p, tb)));
              const score = d * (1.6 - 0.6 * dot(fn, n)) + 0.8 * Math.max(0, cd - capMin - 0.04);
              if (score < bs) (bs = score), (best = t), (bb = bc), (bd = d);
            }
    }
    const m = new Map<number, number>();
    if (best >= 0)
      for (let k = 0; k < 3; k++) {
        const v = used[tris[best + k]];
        for (let j = 0; j < 4; j++) {
          const w = body.jW[v * 4 + j] * bb[k];
          if (w > 0) m.set(body.jIdx[v * 4 + j], (m.get(body.jIdx[v * 4 + j]) ?? 0) + w);
        }
      }
    else m.set(0, 1);
    W.push(m);
    dist[i] = bd;
  }
  const hipYc = J[bi.get('thigh.L')!][1];
  // posse dos membros: vértices claramente de um braço/perna só herdam ossos daquela cadeia
  // (+ ossos de ligação), nunca de um membro vizinho encostado (mão na coxa, braço no tronco)
  const chainOf = (name: string): string => {
    const b = name.replace(/\.(L|R)$/, '');
    const s = name.endsWith('.L') ? 'L' : name.endsWith('.R') ? 'R' : '';
    if (['upperarm', 'forearm', 'hand'].includes(b) || /^(thumb|index|middle|ring|pinky)\d$/.test(b)) return 'arm' + s;
    if (['thigh', 'shin', 'foot', 'toes'].includes(b)) return 'leg' + s;
    return 'core';
  };
  const chainIdx = bones.map((b) => chainOf(b.name));
  const allowed: Record<string, Set<string>> = { armL: new Set(['armL', 'core']), armR: new Set(['armR', 'core']), legL: new Set(['legL', 'core']), legR: new Set(['legR', 'core']) };
  let refiltered = 0;
  const armOwned = new Uint8Array(nw);
  // montado: as mãos repousam no colo — a posse por distância ao osso confunde coxa/bolsa/cinto
  // com o antebraço. Posse geodésica: crescimento de regiões pela malha soldada a partir de
  // sementes inequívocas (perto de uma cadeia e longe das outras).
  let geoLabel: string[] | null = null;
  // GEO_OWN: a pé, mas com mangas fundidas ao casaco (Meshy) — mesma posse pela superfície dos ossos
  if (MOUNT || GEO_OWN.has(id)) {
    // montado: braços dobrados à frente do peito e mãos no colo. A distância bruta ao eixo do osso
    // favorece os membros finos (o peito fica mais perto do eixo do braço que do da coluna). Posse
    // pela distância à SUPERFÍCIE de cada osso: eixo menos o raio medido no corpo de referência.
    const rad = new Float32Array(bones.length);
    {
      const acc: number[][] = bones.map(() => []);
      for (let k = 0; k < used.length; k++) {
        const v = used[k];
        let bb = body.jIdx[v * 4], bw = body.jW[v * 4];
        for (let j = 1; j < 4; j++) if (body.jW[v * 4 + j] > bw) (bw = body.jW[v * 4 + j]), (bb = body.jIdx[v * 4 + j]);
        if (bw > 0.6) acc[bb].push(segD(tp[k], bb));
      }
      for (let b = 0; b < bones.length; b++) {
        const a = acc[b].sort((x, y) => x - y);
        rad[b] = a.length ? a[Math.floor(a.length / 2)] : 0.03;
      }
    }
    const surfD = (p: V3, b: number) => segD(p, b) - rad[b];
    const hipJY = J[bi.get('thigh.L')!][1];
    const handBone = bones.map((b) => /^(hand|thumb|index|middle|ring|pinky)/.test(b.name));
    const cnt: Record<string, number> = {};
    geoLabel = [];
    for (let i = 0; i < nw; i++) {
      const best: Record<string, number> = {};
      // a mão original é substituída pela do MakeHuman: os ossos da mão não reivindicam a túnica do colo
      // e a superfície do braço precisa estar voltada para fora do eixo (a túnica sob o antebraço olha para cima)
      for (const b of deforming) {
        if (handBone[b]) continue;
        const ch = chainIdx[b];
        let d = surfD(wpos[i], b);
        if (ch.startsWith('arm')) {
          const ab = sub(segB[b], segA[b]);
          const t = Math.min(1, Math.max(0, dot(sub(wpos[i], segA[b]), ab) / Math.max(1e-9, dot(ab, ab))));
          const radial = norm(sub(wpos[i], add(segA[b], mul(ab, t))));
          if (dot(radial, wnrm[i]) < 0) d += 0.1;
        }
        best[ch] = Math.min(best[ch] ?? 1e9, d);
      }
      const own = Object.entries(best).sort((a, b) => a[1] - b[1]);
      let c = own[1][1] - own[0][1] < 0.02 && own[1][0] === 'core' ? 'core' : own[0][0];
      // manga justa: longe da superfície do braço é roupa do tronco/colo (fica com o 2º colocado)
      // (o punho/manopla alarga: perto do eixo do antebraço continua sendo braço)
      if (c.startsWith('arm') && best[c] > 0.07 + (SLEEVE[id] ?? 0) && segD(wpos[i], bi.get('forearm' + (c === 'armL' ? '.L' : '.R'))!) > 0.085 + (SLEEVE[id] ?? 0))
        c = own.find(([ch]) => !ch.startsWith('arm'))![0];
      // manga justa sobre a saia (antebraço apoiado no colo): o que fica abaixo do eixo do antebraço,
      // além do raio da manga, é a saia do casaco — volta para a coxa/tronco
      if (SLEEVE[id] && c.startsWith('arm')) {
        const fb = bi.get('forearm.' + c.slice(3))!, ab = sub(segB[fb], segA[fb]);
        const t = dot(sub(wpos[i], segA[fb]), ab) / Math.max(1e-9, dot(ab, ab));
        const rv = sub(wpos[i], add(segA[fb], mul(ab, Math.min(1, Math.max(0, t)))));
        if (t > 0.15 && norm(rv)[1] < -0.45 && len(rv) > 0.065) c = own.find(([ch]) => !ch.startsWith('arm'))![0];
      }
      // cinto e cintura (acima da articulação do quadril) pertencem ao tronco
      if (c.startsWith('leg') && wpos[i][1] > hipJY + 0.03) c = 'core';
      // mangas largas: o punho (metade distal do antebraço, até a mão) é sempre do braço — restos do
      // punho cortado junto à mão original não podem ficar com a coxa/túnica e esticar como lâminas
      if (SLEEVE[id])
        for (const sd of ['L', 'R']) {
          const fb = bi.get('forearm.' + sd)!, ab = sub(segB[fb], segA[fb]);
          const t = dot(sub(wpos[i], segA[fb]), ab) / Math.max(1e-9, dot(ab, ab));
          const rv = sub(wpos[i], add(segA[fb], mul(ab, Math.min(1, t))));
          // só superfície de manga: voltada para fora do eixo (a saia sob o antebraço olha para o lado/baixo)
          if (t > 0.45 && t < 1.2 && len(rv) < 0.075 + SLEEVE[id] && dot(norm(rv), wnrm[i]) > 0.35 && best['arm' + sd] < (best[c] ?? 1e9) + 0.05) c = 'arm' + sd;
        }
      geoLabel.push(c);
      cnt[c] = (cnt[c] ?? 0) + 1;
    }
    // ilhas de braço soltas na saia/coxa (perto do antebraço apoiado no colo): só o componente
    // ligado ao ombro é braço; o resto volta para a cadeia não-braço mais próxima
    if (SLEEVE[id]) {
      let fixed = 0;
      for (const sd of ['L', 'R']) {
        const lab = 'arm' + sd, S = J[bi.get('upperarm.' + sd)!];
        const seen = new Uint8Array(nw);
        let root = -1, rd = 1e9;
        for (let i = 0; i < nw; i++) if (geoLabel[i] === lab && len(sub(wpos[i], S)) < rd) (rd = len(sub(wpos[i], S))), (root = i);
        if (root < 0) continue;
        const st = [root];
        seen[root] = 1;
        while (st.length) for (const j of adj[st.pop()!]) if (!seen[j] && geoLabel[j] === lab) (seen[j] = 1), st.push(j);
        for (let i = 0; i < nw; i++)
          if (geoLabel[i] === lab && !seen[i]) {
            let bc = 'core', bd = 1e9;
            for (const b of deforming) {
              const ch = chainIdx[b];
              if (ch.startsWith('arm') || handBone[b]) continue;
              const d = surfD(wpos[i], b);
              if (d < bd) (bd = d), (bc = ch);
            }
            if (bc.startsWith('leg') && wpos[i][1] > hipJY + 0.03) bc = 'core';
            geoLabel[i] = bc;
            fixed++;
          }
      }
      console.log(`ilhas de braço devolvidas ao corpo: ${fixed}`);
    }
    const shoulderY = Math.min(J[bi.get('upperarm.L')!][1], J[bi.get('upperarm.R')!][1]);
    console.log(`posse por superfície (raios ${['chest', 'spineMid', 'upperarm.L', 'forearm.L', 'thigh.L'].map((n) => bi.has(n) ? n + ' ' + rad[bi.get(n)!].toFixed(3) : '').join(', ')}; ombro ${shoulderY.toFixed(2)}):`, JSON.stringify(cnt));
  }
  for (let i = 0; i < nw; i++) {
    const p = wpos[i];
    if (geoLabel) {
      const c0 = geoLabel[i];
      if (c0.startsWith('arm')) armOwned[i] = 1;
      // fora dos braços: nenhum peso de braço, exceto a costura do ombro
      const keep = (b: number) => {
        const c = chainIdx[b];
        if (c0 === 'core') return !c.startsWith('arm') || (bones[b].name.startsWith('upperarm') && p[1] > J[b][1] - 0.12);
        return c === c0 || c === 'core';
      };
      const m = new Map<number, number>();
      let s = 0;
      for (const [b, w] of W[i]) if (keep(b)) (m.set(b, w), (s += w));
      if (s < 0.999) refiltered++;
      if (s < 0.2) {
        let bb = -1, bd = 1e9;
        for (const b of deforming) if ((c0 === 'core' ? !chainIdx[b].startsWith('arm') : chainIdx[b] === c0) && segD(p, b) < bd) (bd = segD(p, b)), (bb = b);
        W[i] = new Map([[bb, 1]]);
      } else {
        for (const [b, w] of m) m.set(b, w / s);
        W[i] = m;
      }
      continue;
    }
    const best: Record<string, number> = {};
    for (const b of deforming) {
      const c = chainIdx[b];
      best[c] = Math.min(best[c] ?? 1e9, segD(p, b));
    }
    const own = Object.entries(best).sort((a, b) => a[1] - b[1]);
    const [c0, d0] = own[0];
    if (c0 === 'core' || own[1][1] - d0 < 0.035) continue;
    const ok = allowed[c0];
    if (c0.startsWith('arm')) armOwned[i] = 1;
    const m = new Map<number, number>();
    let s = 0;
    for (const [b, w] of W[i])
      if (ok.has(chainIdx[b]) && (chainIdx[b] !== 'core' || p[1] > hipYc - 0.05 || c0.startsWith('leg'))) (m.set(b, w), (s += w));
    if (s < 0.999) refiltered++;
    if (s < 0.2) {
      let bb = -1, bd = 1e9;
      for (const b of deforming) if (chainIdx[b] === c0 && segD(p, b) < bd) (bd = segD(p, b)), (bb = b);
      W[i] = new Map([[bb, 1]]);
    } else {
      for (const [b, w] of m) m.set(b, w / s);
      W[i] = m;
    }
  }
  console.log(`pesos refiltrados por membro: ${refiltered}`);
  // peças soltas abaixo do quadril (tabardo, saiotes de couro): mistura quadril/coxas por x,
  // como a saia dos outros personagens, para não rasgar quando as pernas se afastam
  const hipsI = bi.get('hips')!, thL = bi.get('thigh.L')!, thR = bi.get('thigh.R')!;
  const hipY = J[thL][1], kneeY = (J[bi.get('shin.L')!][1] + J[bi.get('shin.R')!][1]) / 2;
  const loose = new Float32Array(nw);
  for (let i = 0; i < nw; i++) {
    const p = wpos[i];
    if (MOUNT || p[1] > hipY + 0.04 || p[1] < kneeY - 0.3 || armOwned[i]) continue;
    const away = Math.min(1, Math.max(0, (dist[i] - 0.025) / 0.03));
    const gap = Math.abs(p[0]) < Math.abs(J[thL][0]) * 0.9 && p[1] < hipY - 0.05 ? 1 : 0;
    const fade = Math.min(1, (hipY + 0.04 - p[1]) / 0.08);
    loose[i] = Math.max(away, gap * Math.min(1, dist[i] / 0.02)) * fade;
  }
  for (let it = 0; it < 4; it++) {
    const nl = new Float32Array(loose);
    for (let i = 0; i < nw; i++) {
      let s = loose[i], c = 1;
      for (const j of adj[i]) (s += loose[j]), c++;
      nl[i] = Math.max(loose[i] * 0.5, s / c);
    }
    loose.set(nl);
  }
  for (let i = 0; i < nw; i++) {
    if (loose[i] <= 0.01 || armOwned[i]) continue;
    const p = wpos[i];
    const f = Math.min(1, Math.max(0, (hipY - p[1]) / Math.max(0.1, hipY - kneeY)));
    const thighShare = 0.3 + 0.45 * f;
    const l = Math.min(1, Math.max(0, p[0] / 0.16 * 0.5 + 0.5));
    const sk = new Map<number, number>([
      [hipsI, 1 - thighShare],
      [thL, thighShare * l],
      [thR, thighShare * (1 - l)],
    ]);
    const m = new Map<number, number>();
    for (const [b, w] of W[i]) m.set(b, w * (1 - loose[i]));
    for (const [b, w] of sk) m.set(b, (m.get(b) ?? 0) + w * loose[i]);
    W[i] = m;
  }
  // mantos e golas sobre os ombros (pele, capuz): a camada de roupa por cima da articulação do ombro
  // segue a clavícula e o peito, não o braço — senão estica junto quando o braço sobe
  const mantle = new Float32Array(nw);
  const furCls = new Uint8Array(nw); // 1 = pele do manto que segue o tronco, 2 = pele que segue o braço
  if (!MOUNT && MANTLE.has(id)) {
    let moved = 0;
    for (const side of ['L', 'R'] as const) {
      const ua = bi.get('upperarm.' + side)!, fa = bi.get('forearm.' + side)!, cl = bi.get('clavicle.' + side)!, ch = bi.get('chest')!;
      const S = J[ua], E = J[fa];
      const ax = sub(E, S), L = len(ax);
      for (let i = 0; i < nw; i++) {
        const p = wpos[i];
        if (Math.sign(p[0]) !== (side === 'L' ? 1 : -1)) continue;
        // só a camada de fora (roupa), não a pele do braço
        const layer = dist[i] > 0.03 ? 1 : 0;
        if (layer <= 0) continue;
        // altura: plena acima do ombro, some até ~16 cm abaixo dele
        const h = Math.min(1, Math.max(0, (p[1] - (S[1] - 0.36)) / 0.08));
        // ao longo do braço: plena na raiz, some até 45% do úmero
        const t = dot(sub(p, S), ax) / (L * L);
        const along = Math.min(1, Math.max(0, (1.0 - t) / 0.25));
        let k = layer * h * along;
        // camada de pele (bem afastada do corpo): sem gradiente — ou segue o tronco ou o braço,
        // senão os tufos intermediários esticam em tiras ao erguer o braço
        if (p[1] > S[1] - 0.6) {
          k = k > 0.35 ? 1 : 0;
          furCls[i] = k ? 1 : 2;
        }
        if (k <= 0.01) continue;
        let armW = 0;
        for (const [bb, w] of W[i]) if (chainIdx[bb].startsWith('arm')) armW += w;
        if (armW <= 0.01) continue;
        const take = armW * k;
        const m = new Map<number, number>();
        for (const [bb, w] of W[i]) m.set(bb, chainIdx[bb].startsWith('arm') ? w * (1 - k) : w);
        m.set(cl, (m.get(cl) ?? 0) + take * 0.65);
        m.set(ch, (m.get(ch) ?? 0) + take * 0.35);
        W[i] = m;
        mantle[i] = Math.max(mantle[i], k);
        armOwned[i] = 0;
        moved++;
      }
    }
    if (process.env.DEBUG_MANTLE) for (const side of ['L', 'R']) {
      const S = J[bi.get('upperarm.' + side)!];
      const hs: number[] = [];
      for (let i = 0; i < nw; i++) { const p = wpos[i]; if (Math.abs(p[0]) > Math.abs(S[0]) && Math.abs(p[0] - S[0]) < 0.12 && Math.abs(p[1] - S[1]) < 0.06) hs.push(dist[i]); }
      hs.sort((a, b) => a - b);
      console.log(side, S.map((v) => v.toFixed(3)), 'n', hs.length, 'dist pct', [0.1, 0.3, 0.5, 0.7, 0.9].map((q) => hs[Math.floor(q * hs.length)]?.toFixed(3)));
    }
    console.log(`manto sobre os ombros: ${moved} vértices passados do braço para clavícula/peito`);
  }
  // suavização laplaciana (mais forte nas peças soltas)
  for (let it = 0; it < 6; it++) {
    const next: Map<number, number>[] = [];
    for (let i = 0; i < nw; i++) {
      const lam = it < 2 ? 0.5 : loose[i] > 0.05 || mantle[i] > 0.05 ? 0.5 : 0;
      if (!lam) {
        next.push(W[i]);
        continue;
      }
      const avg = new Map<number, number>();
      // montado: não mistura pesos através da fronteira entre membros (mão no colo)
      const ns = [...adj[i]].filter((j) => (!geoLabel || geoLabel[j] === geoLabel[i]) && (!furCls[i] || !furCls[j] || furCls[i] === furCls[j]));
      if (!ns.length) {
        next.push(W[i]);
        continue;
      }
      for (const j of ns) for (const [b, w] of W[j]) avg.set(b, (avg.get(b) ?? 0) + w / ns.length);
      const m = new Map<number, number>();
      for (const [b, w] of W[i]) m.set(b, w * (1 - lam));
      for (const [b, w] of avg) m.set(b, (m.get(b) ?? 0) + w * lam);
      next.push(m);
    }
    W.splice(0, nw, ...next);
  }
  // junções em T herdam a interpolação dos pesos da aresta (deformação contínua)
  for (let pass = 0; pass < 3; pass++)
    for (const j of tj) {
      const m = new Map<number, number>();
      for (const [b, w] of W[j.a]) m.set(b, w * (1 - j.t));
      for (const [b, w] of W[j.c]) m.set(b, (m.get(b) ?? 0) + w * j.t);
      W[j.v] = m;
    }
  let jIdx: ArrayLike<number> & number[] = new Array(nv * 4).fill(0), jW: number[] = new Array(nv * 4).fill(0);
  const wj = new Uint16Array(nw * 4), ww = new Float32Array(nw * 4);
  for (let i = 0; i < nw; i++) {
    const top = [...W[i].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = top.reduce((a, [, w]) => a + w, 0) || 1;
    top.forEach(([b, w], k) => ((wj[i * 4 + k] = b), (ww[i * 4 + k] = w / s)));
  }
  // dev: DEBUG_W=<saída.glb> — malha soldada colorida pela cadeia dominante (braço R vermelho, L azul, pernas verde/amarelo)
  if (process.env.DEBUG_W) {
    const d = new Document(), bf = d.createBuffer(), sc = d.createScene();
    const P: number[] = [], C: number[] = [], I: number[] = [];
    const col: Record<string, number[]> = { core: [0.7, 0.7, 0.7], armR: [1, 0.1, 0.1], armL: [0.1, 0.3, 1], legR: [0.1, 0.9, 0.1], legL: [1, 0.9, 0.1] };
    for (let t = 0; t < idx.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const w = weld[idx[t + k]];
        const acc: Record<string, number> = {};
        const key = (b: number) => {
          if (!process.env.DEBUG_BONES) return chainIdx[b];
          const n = bones[b].name;
          return n.startsWith('upperarm') ? 'armR' : n.startsWith('forearm') ? 'legR' : chainIdx[b].startsWith('arm') ? 'armL' : 'core';
        };
        for (let j = 0; j < 4; j++) acc[key(wj[w * 4 + j])] = (acc[key(wj[w * 4 + j])] ?? 0) + ww[w * 4 + j];
        const c = [0, 0, 0];
        for (const [ch, x] of Object.entries(acc)) for (let q = 0; q < 3; q++) c[q] += (col[ch] ?? col.core)[q] * x;
        P.push(...wpos[w]); C.push(...c); I.push(I.length);
      }
    for (const m of [...dbgMarks, ...(process.env.MARK ?? '').split(';').filter(Boolean).map((q) => q.split(',').map(Number) as V3)]) {
      const q = 0.012, b0 = P.length / 3;
      for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) P.push(m[0] + x * q, m[1] + y * q, m[2] + z * q), C.push(1, 0, 1);
      for (const k of [0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5]) I.push(b0 + k);
    }
    const acc = (a: number[], ty: 'VEC3' | 'SCALAR') => d.createAccessor().setType(ty).setArray(ty === 'SCALAR' ? new Uint32Array(a) : new Float32Array(a)).setBuffer(bf);
    sc.addChild(d.createNode().setMesh(d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', acc(P, 'VEC3')).setAttribute('COLOR_0', acc(C, 'VEC3')).setIndices(acc(I, 'SCALAR')))));
    await new NodeIO().write(process.env.DEBUG_W, d);
  }
  for (let i = 0; i < nv; i++)
    for (let k = 0; k < 4; k++) {
      jIdx[i * 4 + k] = wj[weld[i] * 4 + k];
      jW[i * 4 + k] = ww[weld[i] * 4 + k];
    }

  // ------------------------------------------------------------ texturas (frestas entre ilhas UV)
  const mat = prim.getMaterial()!;
  const texOut = async (img: Uint8Array | null, name: string, size: number, opts: { flipG?: boolean; q: number }) => {
    if (!img) throw new Error('textura ausente: ' + name);
    const { data, info } = await sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width, h = info.height;
    // máscara de cobertura: rasteriza os triângulos no espaço UV
    const cov = new Uint8Array(w * h);
    for (let t = 0; t < idx.length; t += 3) {
      const q = [0, 1, 2].map((k) => [uv[idx[t + k]][0] * w - 0.5, uv[idx[t + k]][1] * h - 0.5]);
      const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0])) - 1), x1 = Math.min(w - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])) + 1);
      const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1])) - 1), y1 = Math.min(h - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])) + 1);
      const ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if (Math.abs(ar) < 1e-12) continue;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const e = (ax: number, ay: number, bx: number, by: number) => ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / ar;
          const w0 = e(q[1][0], q[1][1], q[2][0], q[2][1]), w1 = e(q[2][0], q[2][1], q[0][0], q[0][1]), w2 = e(q[0][0], q[0][1], q[1][0], q[1][1]);
          if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) cov[y * w + x] = 1;
        }
    }
    // dilatação: preenche os texels fora das ilhas com a média dos vizinhos cobertos
    for (let pass = 0; pass < 12; pass++) {
      const nc = cov.slice();
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (cov[i]) continue;
          let r = 0, g = 0, b = 0, c = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx, yy = y + dy;
              if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
              const j = yy * w + xx;
              if (!cov[j]) continue;
              r += data[j * 3];
              g += data[j * 3 + 1];
              b += data[j * 3 + 2];
              c++;
            }
          if (c) {
            data[i * 3] = r / c;
            data[i * 3 + 1] = g / c;
            data[i * 3 + 2] = b / c;
            nc[i] = 1;
          }
        }
      cov.set(nc);
    }
    if (opts.flipG) for (let i = 0; i < w * h; i++) data[i * 3 + 1] = 255 - data[i * 3 + 1];
    await sharp(data, { raw: { width: w, height: h, channels: 3 } })
      .resize(size, size, { kernel: 'lanczos3' })
      .webp({ quality: opts.q, smartSubsample: true })
      .toFile(join(OUT, `${id}_${name}.webp`));
  };
  await texOut(mat.getBaseColorTexture()?.getImage() ?? null, 'albedo', 2048, { q: 88 });
  // ORM do jogo: R = classe de tintura (255 = sem tintura), G = rugosidade, B = metal (igual ao glTF)
  await texOut(mat.getMetallicRoughnessTexture()?.getImage() ?? null, 'orm', 1024, { q: 92 });
  await texOut(mat.getNormalTexture()?.getImage() ?? null, 'normal', 2048, { q: 90 });

  // ------------------------------------------------------------ mãos
  // As mãos da malha gerada têm poucos polígonos e dedos parcialmente unidos: rasgam ao fechar.
  // São substituídas pelas mãos do corpo de referência MakeHuman (dedos separados, pesos reais de
  // cada falange), já posadas/escaladas no esqueleto ajustado, entrando por dentro do punho da
  // manga; a pele usa um trecho uniforme da própria textura da mão original.
  {
    const alb = await sharp(mat.getBaseColorTexture()!.getImage()!).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const AW = alb.info.width, AH = alb.info.height;
    const texel = (u: number, v: number): V3 => {
      const x = Math.min(AW - 1, Math.max(0, Math.floor(u * AW))), y = Math.min(AH - 1, Math.max(0, Math.floor(v * AH)));
      const i = (y * AW + x) * 3;
      return [alb.data[i] / 255, alb.data[i + 1] / 255, alb.data[i + 2] / 255];
    };
    const skinLike = (c: V3) => c[0] > 0.42 && c[0] > c[1] + 0.05 && c[1] > c[2] - 0.03 && c[0] < 0.99;
    const keep: number[] = [];
    let removed = 0, bridges = 0;
    const armBridgeY = Math.min(J[bi.get('upperarm.L')!][1], J[bi.get('upperarm.R')!][1]) - 0.15;
    const skinTris: { uv: [number, number]; c: V3; a: number }[] = [];
    const gloveTris: typeof skinTris = [];
    for (let t = 0; t < idx.length; t += 3) {
      const tv = [idx[t], idx[t + 1], idx[t + 2]];
      const cen = mul(add(add(pos[tv[0]], pos[tv[1]]), pos[tv[2]]), 1 / 3);
      const cuv: [number, number] = [(uv[tv[0]][0] + uv[tv[1]][0] + uv[tv[2]][0]) / 3, (uv[tv[0]][1] + uv[tv[1]][1] + uv[tv[2]][1]) / 3];
      let del = false;
      // montado: a malha original funde o antebraço/mão com a coxa onde a mão repousa — as
      // "pontes" entre braço e o resto (abaixo do ombro) esticariam como lâminas ao erguer o braço
      if (MOUNT || GEO_OWN.has(id)) {
        const arm = tv.map((v) => {
          const w = weld[v];
          let a = 0;
          for (let j = 0; j < 4; j++) if (chainIdx[wj[w * 4 + j]].startsWith('arm')) a += ww[w * 4 + j];
          return a;
        });
        // manto: as franjas de pele que ligam a manga à camada do manto (que segue o tronco) também
        // (com o úmero de referência inserido por baixo, as tiras na região do braço podem sair)
        const furLayer = MANTLE.has(id) && ['L', 'R'].some((sd) => {
          const S = J[bi.get('upperarm.' + sd)!], E = J[bi.get('forearm.' + sd)!], ab = sub(E, S);
          const t = dot(sub(cen, S), ab) / dot(ab, ab);
          return t > -0.3 && t < 1.05 && len(sub(cen, add(S, mul(ab, Math.min(1, Math.max(0, t)))))) < 0.25;
        });
        // mangas sobre o colo (SLEEVE): tiras de couro entre as duas mãos e ligações braço–coxa esticariam
        const sum = (pre: string) => tv.map((v) => {
          const w = weld[v];
          let a = 0;
          for (let j = 0; j < 4; j++) if (chainIdx[wj[w * 4 + j]] === pre) a += ww[w * 4 + j];
          return a;
        });
        let lapBridge = false;
        if (SLEEVE[id]) {
          const aL = sum('armL'), aR = sum('armR'), lL = sum('legL'), lR = sum('legR');
          const leg = tv.map((_, k) => lL[k] + lR[k]);
          lapBridge = (Math.max(...aL) > 0.3 && Math.max(...aR) > 0.3) || (Math.max(...arm) - Math.min(...arm) > 0.4 && Math.max(...leg) > 0.3);
        }
        if (lapBridge || (Math.max(...arm) > 0.6 && Math.min(...arm) < 0.25 && cen[1] < armBridgeY) || (furLayer && Math.max(...arm) - Math.min(...arm) > 0.12)) {
          bridges++;
          continue;
        }
      }
      for (const h of Object.values(handInfo)) {
        if ((!MOUNT && cen[0] * h.sx < 0.15) || len(sub(cen, h.W)) > 0.32) continue;
        // mãos nuas: pedaços de pele da mão original fora da cápsula (nós dos dedos, polegar) também saem
        if (BARE_HAND.has(id) && len(sub(cen, h.W)) < 0.2 && skinLike(texel(cuv[0], cuv[1]))) { del = true; continue; }
        const proj = dot(sub(cen, h.W), h.d);
        // distância ao eixo punho→ponta: só o volume da própria mão (o tabardo atrás dela fica)
        const ax = len(sub(sub(cen, h.W), mul(h.d, Math.min(h.L, Math.max(0, proj)))));
        const c = texel(cuv[0], cuv[1]);
        if (proj > h.L + 0.03 || ax > (skinLike(c) ? 0.085 : 0.06)) continue;
        if (proj > 0.03 || (proj > 0.008 && ax < 0.045) || (proj > -0.015 && skinLike(c))) {
          del = true;
          if (proj > 0.04) gloveTris.push({ uv: cuv, c, a: 0 });
          if (proj > 0.04 && skinLike(c)) {
            const a = Math.abs((uv[tv[1]][0] - uv[tv[0]][0]) * (uv[tv[2]][1] - uv[tv[0]][1]) - (uv[tv[2]][0] - uv[tv[0]][0]) * (uv[tv[1]][1] - uv[tv[0]][1]));
            skinTris.push({ uv: cuv, c, a });
          }
        }
      }
      if (del) removed++;
      else keep.push(...tv);
    }
    // lascas soltas que sobraram da mão original (componentes pequenos junto ao punho)
    {
      const par = new Map<number, number>();
      const find = (a: number): number => { let r = a; while (par.has(r) && par.get(r) !== r) r = par.get(r)!; return r; };
      const uni = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) par.set(ra, rb); };
      for (let t = 0; t < keep.length; t += 3) { uni(weld[keep[t]], weld[keep[t + 1]]); uni(weld[keep[t]], weld[keep[t + 2]]); }
      const size = new Map<number, number>();
      for (let t = 0; t < keep.length; t += 3) { const r = find(weld[keep[t]]); size.set(r, (size.get(r) ?? 0) + 1); }
      if (process.env.DEBUG_COMP) {
        const cs = new Map<number, { n: number; c: number[] }>();
        for (let t = 0; t < keep.length; t += 3) { const r = find(weld[keep[t]]); const e = cs.get(r) ?? { n: 0, c: [0, 0, 0] }; e.n++; for (let k = 0; k < 3; k++) e.c[k] += pos[keep[t]][k]; cs.set(r, e); }
        for (const [r, e] of [...cs].sort((a, b) => b[1].n - a[1].n)) console.log('comp', r, e.n, e.c.map((v) => (v / e.n).toFixed(2)).join(','));
      }
      const out: number[] = [];
      let frag = 0;
      for (let t = 0; t < keep.length; t += 3) {
        const r = find(weld[keep[t]]);
        const p = pos[keep[t]];
        // montado: a luva original encostada na coxa pode sobrar como peça separada maior (dedos curvados)
        const rad = MOUNT ? 0.16 : 0.1, maxSz = MOUNT ? 400 : 60;
        const near = Object.values(handInfo).some((h) => len(sub(p, add(h.W, mul(h.d, Math.min(h.L, Math.max(0, dot(sub(p, h.W), h.d))))))) < rad && dot(sub(p, h.W), h.d) > -0.06);
        // mão afastada da coxa (A-pose larga): restos da mão original herdam a perna mais próxima
        // e ficariam flutuando ao lado do quadril quando a mão se move
        const legByHand = !MOUNT && GEO_OWN.has(id) && chainIdx[wj[weld[keep[t]] * 4]].startsWith('leg') && Object.values(handInfo).some((h) => {
          const pr = dot(sub(p, h.W), h.d);
          return pr > -0.03 && pr < h.L + 0.05 && len(sub(p, add(h.W, mul(h.d, Math.min(h.L, Math.max(0, pr)))))) < 0.17;
        });
        if ((near && size.get(r)! < maxSz) || legByHand) { frag++; if (process.env.DEBUG_HAND) console.log('lasca', size.get(r)); continue; }
        out.push(keep[t], keep[t + 1], keep[t + 2]);
      }
      keep.length = 0;
      keep.push(...out);
      console.log(`mãos: ${frag} triângulos de lascas soltas removidos`);
      if (process.env.DEBUG_HAND)
        for (const [hn, h] of Object.entries(handInfo)) {
          const bins = new Map<string, number>();
          for (let t = 0; t < keep.length; t += 3) {
            const p = pos[keep[t]];
            const pr = dot(sub(p, h.W), h.d);
            const d = len(sub(p, add(h.W, mul(h.d, Math.min(h.L, Math.max(0, pr))))));
            if (d > 0.2) continue;
            const w = weld[keep[t]];
            const k = `${chainIdx[wj[w * 4]]} d${(Math.floor(d * 20) / 20).toFixed(2)} pr${(Math.floor(pr * 10) / 10).toFixed(1)} sz${find(w) % 1000}`;
            bins.set(k, (bins.get(k) ?? 0) + 1);
          }
          console.log('DEBUG_HAND', hn, 'W', h.W.map((v) => v.toFixed(2)), 'd', h.d.map((v) => v.toFixed(2)), 'L', h.L.toFixed(2), [...bins.entries()].sort().map(([k, n]) => k + ':' + n).join('  '));
        }
    }
    // tom de pele: o do rosto (bochechas/testa), para as mãos não destoarem do resto da pele
    const faceTris: typeof skinTris = [];
    for (const t of keep.keys()) {
      if (t % 3) continue;
      const tv = [keep[t], keep[t + 1], keep[t + 2]];
      const cen = mul(add(add(pos[tv[0]], pos[tv[1]]), pos[tv[2]]), 1 / 3);
      // faixa do rosto proporcional à altura (1,66–1,80 m num personagem de 1,80 m)
      if (cen[1] < H * 0.922 || cen[1] > H || Math.abs(cen[0]) > 0.06 || cen[2] < 0.05) continue;
      const cuv: [number, number] = [(uv[tv[0]][0] + uv[tv[1]][0] + uv[tv[2]][0]) / 3, (uv[tv[0]][1] + uv[tv[1]][1] + uv[tv[2]][1]) / 3];
      const c = texel(cuv[0], cuv[1]);
      if (!skinLike(c)) continue;
      const a = Math.abs((uv[tv[1]][0] - uv[tv[0]][0]) * (uv[tv[2]][1] - uv[tv[0]][1]) - (uv[tv[2]][0] - uv[tv[0]][0]) * (uv[tv[1]][1] - uv[tv[0]][1]));
      faceTris.push({ uv: cuv, c, a });
    }
    console.log(`pele: ${faceTris.length} triângulos do rosto`);
    if (faceTris.length > 20) skinTris.splice(0, skinTris.length, ...faceTris);
    // antebraço mais claro que o rosto (pele pintada diferente no modelo): a mão segue o braço vizinho
    if (ARM_SKIN.has(id)) {
      const armTris: typeof skinTris = [];
      const wrists = ['hand.L', 'hand.R'].map((n) => J[bi.get(n)!]);
      for (const t of keep.keys()) {
        if (t % 3) continue;
        const tv = [keep[t], keep[t + 1], keep[t + 2]];
        const cen = mul(add(add(pos[tv[0]], pos[tv[1]]), pos[tv[2]]), 1 / 3);
        const d = Math.min(...wrists.map((w) => len(sub(cen, w))));
        if (d < 0.04 || d > 0.16) continue;
        const cuv: [number, number] = [(uv[tv[0]][0] + uv[tv[1]][0] + uv[tv[2]][0]) / 3, (uv[tv[0]][1] + uv[tv[1]][1] + uv[tv[2]][1]) / 3];
        if (cuv[0] < 0.02 || cuv[0] > 0.98 || cuv[1] < 0.02 || cuv[1] > 0.98) continue;
        const c = texel(cuv[0], cuv[1]);
        if (!skinLike(c)) continue;
        const a = Math.abs((uv[tv[1]][0] - uv[tv[0]][0]) * (uv[tv[2]][1] - uv[tv[0]][1]) - (uv[tv[2]][0] - uv[tv[0]][0]) * (uv[tv[1]][1] - uv[tv[0]][1]));
        armTris.push({ uv: cuv, c, a });
      }
      console.log(`pele do antebraço: ${armTris.length} triângulos`);
      if (armTris.length > 10) skinTris.splice(0, skinTris.length, ...armTris);
    }
    // triângulo de maior área UV com a cor mais próxima da média
    const mc = skinTris.reduce((acc, s2) => add(acc, s2.c), [0, 0, 0] as V3).map((v) => v / Math.max(1, skinTris.length)) as V3;
    skinTris.sort((x, y) => len(sub(x.c, mc)) - y.a * 2000 - (len(sub(y.c, mc)) - x.a * 2000));
    let skinUV = skinTris[0]?.uv ?? [0.5, 0.5];
    // luvas (cavaleiros): as mãos de referência usam a cor mediana da própria luva
    if (GLOVED.has(id) && gloveTris.length) {
      const lum = (c: V3) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      gloveTris.sort((x, y) => lum(x.c) - lum(y.c));
      skinUV = gloveTris[Math.floor(gloveTris.length / 2)].uv;
      console.log(`luvas: ${gloveTris.length} triângulos, cor ${gloveTris[Math.floor(gloveTris.length / 2)].c.map((v) => v.toFixed(2))}`);
    }
    // mãos do corpo de referência
    const hipJY = J[bi.get('thigh.L')!][1];
    const handBone = bones.map((b) => /^(forearm|hand|thumb|index|middle|ring|pinky)/.test(b.name));
    const handFaces = base.groups.get('body')!.filter((fc) =>
      fc.v.every((v) => {
        const p = posed(v);
        let wh = 0;
        for (let k = 0; k < 4; k++) if (handBone[body.jIdx[v * 4 + k]]) wh += body.jW[v * 4 + k];
        return wh > 0.6 && Object.values(handInfo).some((h) => (MOUNT ? p[0] * h.sx > h.W[0] * h.sx - 0.12 : p[0] * h.sx > 0.15) && len(sub(p, h.W)) < 0.35 && dot(sub(p, h.W), h.d) > -0.035);
      }),
    );
    const domCount = new Map<string, number>();
    for (const fc of handFaces) for (const v of fc.v) { const n = bones[body.jIdx[v * 4]].name; domCount.set(n, (domCount.get(n) ?? 0) + 1); }
    {
      const acc = new Map<number, [V3, number]>();
      for (const fc of handFaces) for (const v of fc.v) { const b = body.jIdx[v * 4]; const e = acc.get(b) ?? [[0, 0, 0] as V3, 0]; acc.set(b, [add(e[0], posed(v)), e[1] + 1]); }
      for (const n of ['hand.R', 'index1.R', 'index2.R', 'index3.R', 'middle1.R', 'middle2.R', 'middle3.R', 'thumb1.R']) {
        const b = bi.get(n)!; const e = acc.get(b);
        console.log(n, 'J', J[b].map((x) => x.toFixed(3)).join(','), 'cen', e ? mul(e[0], 1 / e[1]).map((x) => x.toFixed(3)).join(',') : '-');
      }
    }
    console.log('mãos — ossos dominantes:', [...domCount].map(([n, c]) => `${n}:${c}`).join(' '));
    const remap = new Map<number, number>();
    const hp: V3[] = [];
    const hTris: number[] = [];
    for (const fc of handFaces) {
      const q = fc.v.map((v) => {
        let i = remap.get(v);
        if (i === undefined) {
          i = hp.length;
          remap.set(v, i);
          hp.push(posed(v));
        }
        return i;
      });
      hTris.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    const hn: V3[] = hp.map(() => [0, 0, 0]);
    for (let t = 0; t < hTris.length; t += 3) {
      const [a, b, c] = [hTris[t], hTris[t + 1], hTris[t + 2]];
      const fn = cross(sub(hp[b], hp[a]), sub(hp[c], hp[a]));
      for (const v of [a, b, c]) hn[v] = add(hn[v], fn);
    }
    const off = pos.length;
    idx.length = 0;
    idx.push(...keep);
    for (const [v, i] of remap) {
      pos[off + i] = hp[i];
      nrm[off + i] = norm(hn[i]);
      uv[off + i] = [skinUV[0], skinUV[1]];
      for (let k = 0; k < 4; k++) {
        jIdx[(off + i) * 4 + k] = body.jIdx[v * 4 + k];
        jW[(off + i) * 4 + k] = body.jW[v * 4 + k];
      }
    }
    for (const t of hTris) idx.push(off + t);
    // manto de pele sem manga por baixo (Meshy funde a pele no antebraço): ao erguer o braço
    // apareceria um vão. Insere o úmero do corpo de referência, um pouco para dentro (oculto em
    // repouso), com a cor da manga junto ao cotovelo e os pesos do próprio MakeHuman.
    if (MANTLE.has(id)) {
      const sleeve: { uv: [number, number]; l: number }[] = [];
      for (let t = 0; t < keep.length; t += 3) {
        const tv = [keep[t], keep[t + 1], keep[t + 2]];
        const cen = mul(add(add(pos[tv[0]], pos[tv[1]]), pos[tv[2]]), 1 / 3);
        if (!['L', 'R'].some((sd) => len(sub(cen, J[bi.get('forearm.' + sd)!])) < 0.09)) continue;
        const cuv: [number, number] = [(uv[tv[0]][0] + uv[tv[1]][0] + uv[tv[2]][0]) / 3, (uv[tv[0]][1] + uv[tv[1]][1] + uv[tv[2]][1]) / 3];
        const c = texel(cuv[0], cuv[1]);
        sleeve.push({ uv: cuv, l: c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 });
      }
      sleeve.sort((x, y) => x.l - y.l);
      const sUV = sleeve[Math.floor(sleeve.length / 2)]?.uv ?? skinUV;
      const upper = bones.map((bb) => bb.name.startsWith('upperarm'));
      const armFaces = base.groups.get('body')!.filter((fc) =>
        fc.v.every((v) => {
          let wu = 0;
          for (let k = 0; k < 4; k++) if (upper[body.jIdx[v * 4 + k]]) wu += body.jW[v * 4 + k];
          // o deltoide do MakeHuman sairia pelo manto: só do ombro para baixo
          return wu > 0.45 && posed(v)[1] < J[bi.get('upperarm.L')!][1] - 0.05;
        }),
      );
      const rm = new Map<number, number>();
      const ap: V3[] = [];
      const aT: number[] = [];
      for (const fc of armFaces) {
        const q = fc.v.map((v) => {
          let i = rm.get(v);
          if (i === undefined) (i = ap.length), rm.set(v, i), ap.push(posed(v));
          return i;
        });
        aT.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
      const an: V3[] = ap.map(() => [0, 0, 0]);
      for (let t = 0; t < aT.length; t += 3) {
        const fn = cross(sub(ap[aT[t + 1]], ap[aT[t]]), sub(ap[aT[t + 2]], ap[aT[t]]));
        for (const v of [aT[t], aT[t + 1], aT[t + 2]]) an[v] = add(an[v], fn);
      }
      const off2 = pos.length;
      for (const [v, i] of rm) {
        const n = norm(an[i]);
        pos[off2 + i] = add(ap[i], mul(n, -0.015));
        nrm[off2 + i] = n;
        uv[off2 + i] = [sUV[0], sUV[1]];
        for (let k = 0; k < 4; k++) {
          jIdx[(off2 + i) * 4 + k] = body.jIdx[v * 4 + k];
          jW[(off2 + i) * 4 + k] = body.jW[v * 4 + k];
        }
      }
      for (const t of aT) idx.push(off2 + t);
      console.log(`manto: úmero de referência inserido sob a pele (${aT.length / 3} triângulos, manga uv ${sUV.map((v) => v.toFixed(3))})`);
    }
    nv = pos.length;
    console.log(`pontes braço–corpo removidas: ${bridges}`);
    console.log(`mãos: ${removed} triângulos da malha original removidos, ${hTris.length / 3} da mão de referência (pele uv ${skinUV.map((v) => v.toFixed(3))})`);
  }

  // ------------------------------------------------------------ LODs
  await MeshoptSimplifier.ready;
  const posF = new Float32Array(pos.flat());
  let baseIdx = new Uint32Array(idx);
  // LOD0: as divisões das junções em T incham a malha; reduz só o imperceptível (erro 0,4%)
  if (baseIdx.length / 3 > 36000) baseIdx = MeshoptSimplifier.simplify(baseIdx, posF, 3, 30000 * 3, 0.004, [])[0];
  const lods: Uint32Array[] = [baseIdx];
  const uvF = new Float32Array(uv.flat());
  const UVW = +(process.env.UVW ?? 1);
  for (const target of [11000, 3600]) {
    // peças soltas (pelos, franjas) travam a simplificação no limite de erro: relaxa aos poucos
    let err = 0.05, ix = baseIdx;
    const flags: ('Permissive' | 'Prune')[] = [];
    for (;;) {
      // com Permissive, as coordenadas UV entram no erro: só cruza costuras onde a textura casa
      ix = flags.includes('Permissive')
        ? MeshoptSimplifier.simplifyWithAttributes(baseIdx, posF, 3, uvF, 2, [UVW, UVW], null, Math.min(baseIdx.length, target * 3), err, flags)[0]
        : MeshoptSimplifier.simplify(baseIdx, posF, 3, Math.min(baseIdx.length, target * 3), err, flags)[0];
      if (ix.length / 3 <= target * 1.25) break;
      // bordas abertas e costuras de UV travam o colapso: permite atravessá-las e poda lascas pequenas
      // primeiro só poda lascas e relaxa o erro (costuras de UV preservadas); atravessar costuras
      // (Permissive) borra a textura — último recurso
      if (!flags.length) flags.push('Prune');
      else if (err < 0.2) err *= 1.6;
      else if (!flags.includes('Permissive')) (console.log(`LOD ${target}: sem atravessar costuras pára em ${ix.length / 3} tri`), flags.push('Permissive'), (err = 0.05));
      else break;
    }
    if (err > 0.05 || flags.length) console.log(`LOD ${target}: erro ${err.toFixed(3)} ${flags.join('+')} (${ix.length / 3} tri)`);
    lods.push(ix);
  }

  // ------------------------------------------------------------ glTF
  const doc = new Document();
  const buf = doc.createBuffer();
  const acc = (arr: ArrayLike<number>, type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR' | 'MAT4', Ctor: typeof Float32Array | typeof Uint16Array | typeof Uint32Array) =>
    doc.createAccessor().setType(type).setArray(new Ctor(arr as number[]) as Float32Array).setBuffer(buf);
  const aPos = acc(posF, 'VEC3', Float32Array);
  const aNrm = acc(nrm.flat(), 'VEC3', Float32Array);
  const aUv = acc(uv.flat(), 'VEC2', Float32Array);
  const aJ = acc(jIdx, 'VEC4', Uint16Array);
  const aW = acc(jW, 'VEC4', Float32Array);
  const gmat = doc.createMaterial('body');
  const nodes: GNode[] = bones.map((b) => doc.createNode(b.name.replace('.', '_')));
  // Ligação: em pé, o esqueleto já está na pose da malha (rotação identidade). Montado, a malha está
  // sentada: o repouso é o esqueleto em pé com os comprimentos medidos (cada segmento "desrotacionado"
  // pela rotação do osso pai) e as matrizes inversas de ligação são as da pose sentada medida (F⁻¹),
  // de modo que os clipes montados reproduzem a malha sem alteração.
  let Jr: V3[] = J;
  const ibm: number[] = [];
  if (MOUNT) {
    const Rn = M.map((m) => {
      const R = m.R;
      const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[1] * (R[3] * R[8] - R[5] * R[6]) + R[2] * (R[3] * R[7] - R[4] * R[6]);
      const k = Math.cbrt(det);
      return R.map((v) => v / k);
    });
    const tr = (R: number[], v: V3): V3 => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
    const Sp: V3[] = bones.map((_, i) => head(i));
    Jr = bones.map(() => [0, 0, 0] as V3);
    bones.forEach((b, i) => {
      const p = b.parent ? bi.get(b.parent)! : -1;
      Jr[i] = p < 0 ? Sp[i] : add(Jr[p], tr(Rn[p], sub(Sp[i], Sp[p])));
    });
    if (gf) for (const sd of ['L', 'R'] as const) Jr[bi.get('grip.' + sd)!] = add(Jr[bi.get('grip.' + sd)!], gf[sd]);
    for (let i = 0; i < nb; i++) {
      // F = T(S)·R  →  F⁻¹ = Rᵀ·T(−S)  (coluna-major)
      const R = Rn[i], t = tr(R, Sp[i]);
      ibm.push(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, -t[0], -t[1], -t[2], 1);
    }
    const pr = (n: string) => Jr[bi.get(n)!].map((v) => v.toFixed(3)).join(',');
    console.log(`repouso em pé: quadril ${pr('hips')} joelho.L ${pr('shin.L')} pé.L ${pr('foot.L')} cotovelo.L ${pr('forearm.L')} punho.L ${pr('hand.L')}`);
    const hipsS = Sp[bi.get('hips')!];
    console.log(`sela: articulação do quadril em relação ao assento do cavalo ${sub(hipsS, seatR).map((v) => v.toFixed(3))} (assento do cavalo ${seatH.map((v) => v.toFixed(3))})`);
  } else for (let i = 0; i < nb; i++) ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -J[i][0], -J[i][1], -J[i][2], 1);
  bones.forEach((b, i) => {
    const ph = b.parent ? Jr[bi.get(b.parent)!] : [0, 0, 0];
    nodes[i].setTranslation([Jr[i][0] - ph[0], Jr[i][1] - ph[1], Jr[i][2] - ph[2]]);
    if (b.parent) nodes[bi.get(b.parent)!].addChild(nodes[i]);
  });
  const skin = doc.createSkin('skin').setInverseBindMatrices(acc(ibm, 'MAT4', Float32Array));
  nodes.forEach((nd) => skin.addJoint(nd));
  skin.setSkeleton(nodes[0]);
  const root = doc.createNode(id);
  root.addChild(nodes[0]);
  lods.forEach((ix, l) => {
    const p = doc
      .createPrimitive()
      .setAttribute('POSITION', aPos)
      .setAttribute('NORMAL', aNrm)
      .setAttribute('TEXCOORD_0', aUv)
      .setAttribute('JOINTS_0', aJ)
      .setAttribute('WEIGHTS_0', aW)
      .setIndices(acc(ix, 'SCALAR', Uint32Array))
      .setMaterial(gmat);
    const m = doc.createMesh(`LOD${l}`).addPrimitive(p);
    root.addChild(doc.createNode(`LOD${l}`).setMesh(m).setSkin(skin));
  });
  doc.createScene(id).addChild(root);
  await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }));
  const jd = await io.writeJSON(doc);
  for (const b of jd.json.buffers ?? []) {
    if (!b.uri) continue;
    b.uri = 'data:application/octet-stream;base64,' + Buffer.from(jd.resources[b.uri]).toString('base64');
  }
  writeFileSync(join(OUT, `${id}.gltf.json`), JSON.stringify(jd.json));
  console.log(`${id}: ${nv} vértices (${nw} soldados), tris LOD ${lods.map((l) => l.length / 3).join('/')} — altura ${H.toFixed(2)} m (${Date.now() - t0} ms)`);
}

main();
