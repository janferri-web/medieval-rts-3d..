/**
 * Importa o cavalo de um modelo montado (Meshy) para o esqueleto do cavalo do jogo (`HorseModel`).
 *
 *   npx tsx scripts/characters/importHorse.ts <glb> <id> <regiões.json>
 *
 *  - separa cavalo / cavaleiro / rédeas (`segmentMounted`) e fica só com o cavalo (com sela e arreios);
 *  - normaliza pelo vão entre cascos (1,305 m, o mesmo do cavalo procedural — as proporções coincidem);
 *  - ajusta o esqueleto procedural à postura do modelo (que está em passo): ângulos das patas, do
 *    pescoço/cabeça e da cauda por descida coordenada minimizando a distância (chamfer) entre a
 *    superfície procedural posada e a importada;
 *  - transfere os pesos da superfície procedural posada (vizinhos mais próximos com concordância de
 *    normal; arreios afastados do corpo só seguem o tronco) e suaviza pela malha soldada;
 *  - a pose ajustada vira a pose de ligação (matrizes inversas de ligação), e a postura neutra do
 *    pescoço/cabeça/cauda do modelo vira o repouso (`extras.restQ`); as patas usam o repouso do jogo.
 *  - exporta `public/horses/<id>.gltf.json` (3 LODs) + albedo/orm/normal em webp.
 *
 * Cavalo sem cavaleiro (`-` no lugar das regiões, ex.: o cavalo de tração preparado por
 * `prepDraftHorse.ts`): tudo é cavalo, sem base interna; a cor por vértice (COLOR_0) é mantida e a
 * textura (pelo repetido, UV fora de 0..1) é exportada sem preenchimento de bordas.
 */
import { Document, NodeIO } from '@gltf-transform/core';
import { quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { BONE_DEF, HORSE_BONES } from '../../src/animals/HorseModel';
import { buildHorseGeometry } from '../../src/animals/HorseAnatomy';
import { loadGlb, normalize, weldMap, segment, type V3 } from './segmentMounted';

const OUT = 'public/horses';

// ------------------------------------------------------------------ vizinhos (grade uniforme)
class Grid {
  cells = new Map<number, number[]>();
  constructor(public pts: Float32Array, public h = 0.04) {
    for (let i = 0; i < pts.length / 3; i++) this.cellOf(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], i);
  }
  private key(i: number, j: number, k: number) {
    return ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  }
  private cellOf(x: number, y: number, z: number, idx: number) {
    const k = this.key(Math.floor(x / this.h), Math.floor(y / this.h), Math.floor(z / this.h));
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = []));
    c.push(idx);
  }
  /** k vizinhos mais próximos até `rMax` (com filtro opcional) */
  knn(x: number, y: number, z: number, k: number, rMax: number, ok?: (i: number) => boolean) {
    const ci = Math.floor(x / this.h), cj = Math.floor(y / this.h), ck = Math.floor(z / this.h);
    const best: [number, number][] = [];
    const R = Math.ceil(rMax / this.h);
    for (let r = 0; r <= R; r++) {
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++)
          for (let c = -r; c <= r; c++) {
            if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r) continue;
            const cell = this.cells.get(this.key(ci + a, cj + b, ck + c));
            if (!cell) continue;
            for (const i of cell) {
              if (ok && !ok(i)) continue;
              const d = Math.hypot(this.pts[i * 3] - x, this.pts[i * 3 + 1] - y, this.pts[i * 3 + 2] - z);
              if (d > rMax) continue;
              best.push([d, i]);
            }
          }
      // anel r cobre com certeza distâncias até r·h
      if (best.length >= k) {
        best.sort((p, q) => p[0] - q[0]);
        if (best[k - 1][0] <= r * this.h) return best.slice(0, k);
      }
    }
    best.sort((p, q) => p[0] - q[0]);
    return best.slice(0, k);
  }
}

// ------------------------------------------------------------------ esqueleto procedural
const NB = BONE_DEF.length;
const names = BONE_DEF.map((b) => b[0]);
const parentOf = BONE_DEF.map((b) => (b[1] ? names.indexOf(b[1]) : -1));
const restAbs: THREE.Vector3[] = [];
BONE_DEF.forEach(([, , o], i) => restAbs.push(new THREE.Vector3(...o).add(parentOf[i] >= 0 ? restAbs[parentOf[i]] : new THREE.Vector3())));
type Pose = Map<string, number[]>; // [euler X, Y, Z, escala do deslocamento] local por osso
const DEF = [0, 0, 0, 1];
const offOf = (pose: Pose, i: number) => new THREE.Vector3(...BONE_DEF[i][2]).multiplyScalar((pose.get(names[i]) ?? DEF)[3]);
function worldMats(pose: Pose) {
  const W: THREE.Matrix4[] = [];
  BONE_DEF.forEach(([n], i) => {
    const e = pose.get(n) ?? DEF;
    const L = new THREE.Matrix4().compose(offOf(pose, i), new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'XYZ')), new THREE.Vector3(1, 1, 1));
    W.push(parentOf[i] >= 0 ? W[parentOf[i]].clone().multiply(L) : L);
  });
  return W;
}
/** matrizes de skinning (mundo × inversa do repouso procedural) */
function skinMats(pose: Pose) {
  return worldMats(pose).map((w, i) => w.clone().multiply(new THREE.Matrix4().makeTranslation(-restAbs[i].x, -restAbs[i].y, -restAbs[i].z)));
}

async function main() {
  const [file, id, regFile] = process.argv.slice(2);
  const t0 = Date.now();
  const L = await loadGlb(file);
  const src0 = [...L.pos[0]];
  const scale = normalize(L.pos);
  // referencial de origem: novo = (antigo − srcOff) × escala (para posicionar peças do mesmo conjunto)
  // (o preparo pode ter deslocado o conjunto: `extras.shift` do nó volta ao referencial original)
  const shift = (L.src.getRoot().listNodes().find((n) => n.getMesh())!.getExtras().shift as number[] | undefined) ?? [0, 0, 0];
  const srcOff = [0, 1, 2].map((k) => src0[k] - L.pos[0][k] / scale - shift[k]);
  const solo = regFile === '-';
  const lab = solo ? new Uint8Array(L.pos.length) : segment(L, JSON.parse(readFileSync(regFile, 'utf8')), weldMap(L.pos, 0.004));
  // cor por vértice do original (cavalo sem cavaleiro)
  const colA = L.src.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('COLOR_0');
  const col: number[] = [];
  // triângulos do cavalo → malha compacta
  const tri: number[] = [];
  for (let t = 0; t < L.idx.length; t += 3) if (lab[L.idx[t]] === 0 && lab[L.idx[t + 1]] === 0 && lab[L.idx[t + 2]] === 0) tri.push(L.idx[t], L.idx[t + 1], L.idx[t + 2]);
  const map = new Map<number, number>();
  const pos: V3[] = [], nrm: V3[] = [], uv: [number, number][] = [];
  const idx = tri.map((v) => {
    let j = map.get(v);
    if (j === undefined) {
      j = pos.length;
      map.set(v, j);
      pos.push(L.pos[v]);
      const n = L.nrm[v];
      nrm.push(n);
      uv.push(L.uv[v]);
      if (colA) col.push(...(colA.getElement(v, []) as number[]));
    }
    return j;
  });
  const nv = pos.length;
  console.log(`cavalo: ${nv} vértices, ${idx.length / 3} triângulos (escala ${scale.toFixed(3)})`);
  const P = new Float32Array(pos.flat());
  const gI = new Grid(P, 0.04);

  // ---------------------------------------------------- superfície procedural (repouso)
  const coat = { body: [0.4, 0.22, 0.12] as V3, dark: [0.07, 0.055, 0.045] as V3, socks: 0, blaze: false };
  const proc = (lod: number) => {
    const g = buildHorseGeometry(coat, { heavy: false }, lod, (n) => HORSE_BONES.get(n)!);
    const p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Float32Array;
    const si = g.attributes.skinIndex.array as ArrayLike<number>, sw = g.attributes.skinWeight.array as ArrayLike<number>;
    const dom = new Int32Array(p.length / 3);
    for (let i = 0; i < dom.length; i++) {
      let b = 0;
      for (let k = 1; k < 4; k++) if (sw[i * 4 + k] > sw[i * 4 + b]) b = k;
      dom[i] = si[i * 4 + b];
    }
    return { p, n, si, sw, dom, count: dom.length };
  };
  const pr = proc(1);
  const posed = (S: { p: Float32Array; n: Float32Array; si: ArrayLike<number>; sw: ArrayLike<number> }, pose: Pose, sel?: (i: number) => boolean) => {
    const M = skinMats(pose);
    const out = new Float32Array(S.p.length), on = new Float32Array(S.n.length);
    const v = new THREE.Vector3(), a = new THREE.Vector3(), nn = new THREE.Vector3(), an = new THREE.Vector3();
    for (let i = 0; i < S.p.length / 3; i++) {
      if (sel && !sel(i)) continue;
      a.set(0, 0, 0);
      an.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const w = S.sw[i * 4 + k];
        if (!w) continue;
        const m = M[S.si[i * 4 + k]];
        a.addScaledVector(v.set(S.p[i * 3], S.p[i * 3 + 1], S.p[i * 3 + 2]).applyMatrix4(m), w);
        an.addScaledVector(nn.set(S.n[i * 3], S.n[i * 3 + 1], S.n[i * 3 + 2]).transformDirection(m), w);
      }
      an.normalize();
      out.set([a.x, a.y, a.z], i * 3);
      on.set([an.x, an.y, an.z], i * 3);
    }
    return { p: out, n: on };
  };

  // ---------------------------------------------------- ajuste da pose (descida coordenada)
  const desc = (root: string) => {
    const s = new Set([names.indexOf(root)]);
    for (let i = 0; i < NB; i++) if (parentOf[i] >= 0 && s.has(parentOf[i])) s.add(i);
    return s;
  };
  const pose: Pose = new Map();
  const regionImp = (fn: (p: V3) => boolean) => {
    const r: number[] = [];
    for (let i = 0; i < nv; i++) if (fn(pos[i])) r.push(i);
    return r;
  };
  interface Grp { root: string; params: [string, 0 | 1 | 2 | 3][]; imp: number[] }
  const xm = 0.02; // eixo de simetria aproximado dos cascos
  const groups: Grp[] = [
    { root: 'flU', params: [['flU', 0], ['flU', 2], ['flM', 0], ['flL', 0]], imp: regionImp((p) => p[1] < 0.95 && p[2] > 0.15 && p[0] > xm) },
    { root: 'frU', params: [['frU', 0], ['frU', 2], ['frM', 0], ['frL', 0]], imp: regionImp((p) => p[1] < 0.95 && p[2] > 0.15 && p[0] < xm) },
    { root: 'hlU', params: [['hlU', 0], ['hlU', 2], ['hlM', 0], ['hlL', 0]], imp: regionImp((p) => p[1] < 0.95 && p[2] < -0.15 && p[0] > xm) },
    { root: 'hrU', params: [['hrU', 0], ['hrU', 2], ['hrM', 0], ['hrL', 0]], imp: regionImp((p) => p[1] < 0.95 && p[2] < -0.15 && p[0] < xm) },
    { root: 'neck1', params: [['neck1', 0], ['neck1', 1], ['neck2', 0], ['neck2', 1], ['neck2', 3], ['head', 0], ['head', 1], ['head', 2], ['head', 3]], imp: regionImp((p) => p[2] > 0.95 && p[1] > 1.45) },
    { root: 'tail1', params: [['tail1', 0], ['tail1', 1], ['tail2', 0], ['tail2', 1]], imp: regionImp((p) => p[2] < -0.9 && p[1] > 0.35) },
  ];
  for (const g of groups) {
    const bones = desc(g.root);
    const sel = (i: number) => bones.has(pr.dom[i]);
    const selIdx: number[] = [];
    for (let i = 0; i < pr.count; i++) if (sel(i)) selIdx.push(i);
    const cost = () => {
      const q = posed(pr, pose, sel);
      let c = 0;
      for (const i of selIdx) {
        const nb = gI.knn(q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2], 1, 0.12);
        const d = nb.length ? nb[0][0] : 0.12;
        c += d * d;
      }
      c /= selIdx.length;
      // sentido inverso: a região importada deve estar coberta pela procedural
      const gp = new Grid(new Float32Array(selIdx.flatMap((i) => [q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2]])), 0.04);
      let c2 = 0;
      for (const i of g.imp) {
        const nb = gp.knn(pos[i][0], pos[i][1], pos[i][2], 1, 0.12);
        const d = nb.length ? nb[0][0] : 0.12;
        c2 += d * d;
      }
      return c + c2 / Math.max(1, g.imp.length);
    };
    const get = ([b, a]: [string, number]) => (pose.get(b) ?? DEF)[a];
    const set = ([b, a]: [string, number], v: number) => {
      const e = [...(pose.get(b) ?? DEF)];
      e[a] = v;
      pose.set(b, e);
    };
    let best = cost();
    const c0 = best;
    for (let step = 0.16; step > 0.004; step /= 2) {
      let improved = true;
      while (improved) {
        improved = false;
        for (const prm of g.params)
          for (const s of prm[1] === 3 ? [step / 2, -step / 2] : [step, -step]) {
            const old = get(prm);
            set(prm, old + s);
            const c = cost();
            if (c < best - 1e-7) {
              best = c;
              improved = true;
            } else set(prm, old);
          }
      }
    }
    console.log(`ajuste ${g.root}: rms ${Math.sqrt(c0 / 2).toFixed(4)} → ${Math.sqrt(best / 2).toFixed(4)} m`, g.params.map((p) => `${p[0]}.${'xyz'[p[1]]}=${get(p).toFixed(3)}`).join(' '));
  }

  // ---------------------------------------------------- pesos
  const p0 = proc(0);
  const q0 = posed(p0, pose);
  const torso = new Set(['body', 'chest', 'hips', 'neck1', 'neck2', 'head', 'earL', 'earR', 'tail1', 'tail2'].map((n) => names.indexOf(n)));
  const gP = new Grid(q0.p, 0.03);
  const W: Map<number, number>[] = [];
  let far = 0;
  for (let i = 0; i < nv; i++) {
    const [x, y, z] = pos[i];
    let nb = gP.knn(x, y, z, 8, 0.4);
    if (!nb.length) nb = gP.knn(x, y, z, 8, 2);
    const dmin = nb[0][0];
    // arreios afastados do corpo (borlas, estribos, sela) seguem só o tronco
    if (dmin > 0.035 && y > 0.6) {
      far++;
      nb = gP.knn(x, y, z, 8, 0.6, (j) => torso.has(p0.dom[j]));
    }
    const m = new Map<number, number>();
    const n = nrm[i];
    for (const [d, j] of nb) {
      const dot = n[0] * q0.n[j * 3] + n[1] * q0.n[j * 3 + 1] + n[2] * q0.n[j * 3 + 2];
      const w = Math.max(0.05, dot) / (d * d + 1e-4);
      for (let k = 0; k < 4; k++) {
        const ww = p0.sw[j * 4 + k];
        if (ww) m.set(p0.si[j * 4 + k], (m.get(p0.si[j * 4 + k]) ?? 0) + w * ww);
      }
    }
    W.push(m);
  }
  // suavização pela malha soldada (vizinhos de aresta)
  const weld = weldMap(pos, 0.003);
  const adj: Set<number>[] = Array.from({ length: nv }, () => new Set());
  for (let t = 0; t < idx.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[idx[t + k]], b = weld[idx[t + ((k + 1) % 3)]];
      adj[a].add(b);
      adj[b].add(a);
    }
  const norm = (m: Map<number, number>) => {
    const s = [...m.values()].reduce((a, b) => a + b, 0) || 1;
    for (const [k, v] of m) m.set(k, v / s);
    return m;
  };
  let Wr: Map<number, number>[] = W.map((m, i) => (weld[i] === i ? norm(m) : new Map()));
  for (let it = 0; it < 3; it++) {
    const nx: Map<number, number>[] = Wr.map(() => new Map());
    for (let i = 0; i < nv; i++) {
      if (weld[i] !== i) continue;
      const m = new Map(Wr[i]);
      for (const [k, v] of m) m.set(k, v * 2);
      for (const j of adj[i]) for (const [k, v] of Wr[j]) m.set(k, (m.get(k) ?? 0) + v);
      nx[i] = norm(m);
    }
    Wr = nx;
  }
  const jIdx = new Uint16Array(nv * 4), jW = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    const top = [...Wr[weld[i]].entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = top.reduce((a, [, w]) => a + w, 0) || 1;
    top.forEach(([b, w], k) => ((jIdx[i * 4 + k] = b), (jW[i * 4 + k] = w / s)));
  }
  console.log(`pesos: ${far} vértices de arreio seguem o tronco`);
  {
    const hist = new Array(8).fill(0);
    for (let i = 0; i < nv; i++) hist[Math.min(7, Math.floor(gP.knn(pos[i][0], pos[i][1], pos[i][2], 1, 1)[0][0] / 0.02))]++;
    console.log('distância à superfície procedural (faixas de 2 cm):', hist.join(' '));
  }

  // ---------------------------------------------------- base interna (preenche os buracos do cavaleiro)
  // O Meshy funde o cavaleiro ao cavalo: sob as coxas e o assento não existe superfície. A metade de
  // cima do tronco procedural, posada na mesma ligação e mantida por baixo da superfície importada,
  // fecha esses vãos com a cor amostrada da vizinhança (manta, sela).
  const albRaw = await sharp(L.src.getRoot().listMaterials()[0].getBaseColorTexture()!.getImage()!).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const texel = (u: number, v: number): V3 => {
    const x = Math.min(albRaw.info.width - 1, Math.max(0, Math.floor(u * albRaw.info.width)));
    const y = Math.min(albRaw.info.height - 1, Math.max(0, Math.floor(v * albRaw.info.height)));
    const i = (y * albRaw.info.width + x) * 3;
    return [albRaw.data[i] / 255, albRaw.data[i + 1] / 255, albRaw.data[i + 2] / 255];
  };
  const trunk = new Set(['body', 'chest', 'hips'].map((n) => names.indexOf(n)));
  const pb = proc(1);
  const qb = posed(pb, pose);
  const bIdxSrc = buildHorseGeometry(coat, { heavy: false }, 1, (n) => HORSE_BONES.get(n)!).index!.array;
  const bMap = new Map<number, number>();
  const bPos: number[] = [], bNrm: number[] = [], bCol: number[] = [], bJ: number[] = [], bW: number[] = [], bIdx: number[] = [];
  const keepV = (i: number) => !solo && trunk.has(pb.dom[i]) && qb.p[i * 3 + 1] > 0.95;
  for (let t = 0; t < bIdxSrc.length; t += 3) {
    const tv = [bIdxSrc[t], bIdxSrc[t + 1], bIdxSrc[t + 2]];
    if (!tv.every(keepV)) continue;
    for (const v of tv) {
      let j = bMap.get(v);
      if (j === undefined) {
        j = bPos.length / 3;
        bMap.set(v, j);
        const p = new THREE.Vector3(qb.p[v * 3], qb.p[v * 3 + 1], qb.p[v * 3 + 2]);
        const nb = gI.knn(p.x, p.y, p.z, 6, 0.5);
        // fica por baixo da superfície importada (inclusive na borda dos vãos: só desce ao longo da
        // normal da superfície vizinha, sem se mover para os lados)
        const pn = new THREE.Vector3(qb.n[v * 3], qb.n[v * 3 + 1], qb.n[v * 3 + 2]);
        p.addScaledVector(pn, -0.02);
        for (let it = 0; it < 3; it++) {
          const nn = gI.knn(p.x, p.y, p.z, 4, 0.16);
          for (const [, q] of nn) {
            const nq = new THREE.Vector3(...nrm[q]).normalize();
            if (nq.dot(pn) < 0.3) continue;
            const out = p.clone().sub(new THREE.Vector3(...pos[q])).dot(nq);
            if (out > -0.03) p.addScaledVector(nq, -(out + 0.03));
          }
        }
        bPos.push(p.x, p.y, p.z);
        bNrm.push(qb.n[v * 3], qb.n[v * 3 + 1], qb.n[v * 3 + 2]);
        const c: V3 = [0, 0, 0];
        let ws = 0;
        for (const [d, q] of nb) {
          const w = 1 / (d + 0.01);
          const tc = texel(uv[q][0], uv[q][1]);
          for (let k = 0; k < 3; k++) c[k] += tc[k] * w;
          ws += w;
        }
        // escurece um pouco: fica na sombra do cavaleiro e não deve chamar atenção
        // texel em sRGB → cor de vértice linear
        bCol.push(...c.map((x) => Math.pow(ws ? (x / ws) * 0.8 : 0.2, 2.2)), 1);
        for (let k = 0; k < 4; k++) (bJ.push(pb.si[v * 4 + k]), bW.push(pb.sw[v * 4 + k]));
      }
      bIdx.push(j);
    }
  }
  console.log(`base interna: ${bPos.length / 3} vértices, ${bIdx.length / 3} triângulos`);

  // ---------------------------------------------------- texturas
  mkdirSync(OUT, { recursive: true });
  const mat = L.src.getRoot().listMaterials()[0];
  const texOut = async (img: Uint8Array | null, name: string, q: number) => {
    if (!img) throw new Error('textura ausente: ' + name);
    const { data, info } = await sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width, h = info.height;
    const cov = new Uint8Array(w * h);
    if (solo) cov.fill(1); // textura repetida: sem bordas a preencher
    for (let t = 0; t < idx.length; t += 3) {
      const qq = [0, 1, 2].map((k) => [uv[idx[t + k]][0] * w - 0.5, uv[idx[t + k]][1] * h - 0.5]);
      const x0 = Math.max(0, Math.floor(Math.min(qq[0][0], qq[1][0], qq[2][0])) - 1), x1 = Math.min(w - 1, Math.ceil(Math.max(qq[0][0], qq[1][0], qq[2][0])) + 1);
      const y0 = Math.max(0, Math.floor(Math.min(qq[0][1], qq[1][1], qq[2][1])) - 1), y1 = Math.min(h - 1, Math.ceil(Math.max(qq[0][1], qq[1][1], qq[2][1])) + 1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cov[y * w + x] = 1;
    }
    for (let pass = 0; pass < 8; pass++) {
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
    await sharp(data, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: q, smartSubsample: true }).toFile(join(OUT, `${id}_${name}.webp`));
  };
  await texOut(mat.getBaseColorTexture()?.getImage() ?? null, 'albedo', 90);
  await texOut(mat.getMetallicRoughnessTexture()?.getImage() ?? null, 'orm', 92);
  await texOut(mat.getNormalTexture()?.getImage() ?? null, 'normal', 92);

  // ---------------------------------------------------- LODs
  await MeshoptSimplifier.ready;
  const baseIdx = new Uint32Array(idx);
  const lods: Uint32Array[] = [baseIdx];
  lods.push(MeshoptSimplifier.simplify(baseIdx, P, 3, 9000 * 3, 0.05, [])[0]);
  lods.push(MeshoptSimplifier.simplifySloppy(baseIdx, P, 3, null, 3500 * 3, 0.05)[0]);

  // ---------------------------------------------------- glTF (ligação na pose ajustada)
  const Wm = worldMats(pose);
  const doc = new Document();
  const buf = doc.createBuffer();
  const acc = (arr: ArrayLike<number>, type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR' | 'MAT4', Ctor: typeof Float32Array | typeof Uint16Array | typeof Uint32Array) =>
    doc.createAccessor().setType(type).setArray(new Ctor(arr as number[]) as Float32Array).setBuffer(buf);
  const nodes = names.map((n) => doc.createNode(n));
  BONE_DEF.forEach((_, i) => {
    nodes[i].setTranslation(offOf(pose, i).toArray());
    if (parentOf[i] >= 0) nodes[parentOf[i]].addChild(nodes[i]);
  });
  const ibm: number[] = [];
  for (const w of Wm) ibm.push(...w.clone().invert().elements);
  const skin = doc.createSkin('skin').setInverseBindMatrices(acc(ibm, 'MAT4', Float32Array));
  nodes.forEach((nd) => skin.addJoint(nd));
  skin.setSkeleton(nodes[0]);
  // postura neutra do modelo (pescoço, cabeça e cauda); as patas usam o repouso do jogo
  const restQ: Record<string, number[]> = {};
  for (const n of ['neck1', 'neck2', 'head', 'tail1', 'tail2']) {
    const e = pose.get(n) ?? DEF;
    restQ[n] = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'XYZ')).toArray();
  }
  const root = doc.createNode(id).setExtras({ restQ, bindPose: Object.fromEntries(pose), srcScale: scale, srcOff });
  root.addChild(nodes[0]);
  const gmat = doc.createMaterial('horse');
  const aPos = acc(P, 'VEC3', Float32Array), aNrm = acc(nrm.flat(), 'VEC3', Float32Array), aUv = acc(uv.flat(), 'VEC2', Float32Array);
  const aJ = acc(jIdx, 'VEC4', Uint16Array), aW = acc(jW, 'VEC4', Float32Array);
  const aCol = col.length ? acc(col, 'VEC4', Float32Array) : null;
  const baseP = doc
    .createPrimitive()
    .setAttribute('POSITION', acc(bPos, 'VEC3', Float32Array))
    .setAttribute('NORMAL', acc(bNrm, 'VEC3', Float32Array))
    .setAttribute('COLOR_0', acc(bCol, 'VEC4', Float32Array))
    .setAttribute('JOINTS_0', acc(bJ, 'VEC4', Uint16Array))
    .setAttribute('WEIGHTS_0', acc(bW, 'VEC4', Float32Array))
    .setIndices(acc(bIdx, 'SCALAR', Uint32Array))
    .setMaterial(doc.createMaterial('base'));
  lods.forEach((ix, l) => {
    const p = doc.createPrimitive().setAttribute('POSITION', aPos).setAttribute('NORMAL', aNrm).setAttribute('TEXCOORD_0', aUv).setAttribute('JOINTS_0', aJ).setAttribute('WEIGHTS_0', aW).setIndices(acc(ix, 'SCALAR', Uint32Array)).setMaterial(gmat);
    if (aCol) p.setAttribute('COLOR_0', aCol);
    const mesh = doc.createMesh(`LOD${l}`).addPrimitive(p);
    root.addChild(doc.createNode(`LOD${l}`).setMesh(mesh).setSkin(skin));
  });
  // base interna num nó próprio (a quantização de posições é por malha)
  if (bIdx.length) root.addChild(doc.createNode('BASE').setMesh(doc.createMesh('BASE').addPrimitive(baseP)).setSkin(skin));
  doc.createScene(id).addChild(root);
  await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }));
  const io = new NodeIO();
  const jd = await io.writeJSON(doc);
  for (const b of jd.json.buffers ?? []) {
    if (!b.uri) continue;
    b.uri = 'data:application/octet-stream;base64,' + Buffer.from(jd.resources[b.uri]).toString('base64');
  }
  writeFileSync(join(OUT, `${id}.gltf.json`), JSON.stringify(jd.json));
  // glb de inspeção (pose de ligação, cores pelo osso dominante) para o visualizador de desenvolvimento
  if (process.env.DEBUG_GLB) {
    const d2 = new Document();
    const b2 = d2.createBuffer();
    const col = new Float32Array(nv * 4);
    const pal = (b: number): V3 => [((b * 0.37) % 1) * 0.8 + 0.2, ((b * 0.61) % 1) * 0.8 + 0.2, ((b * 0.83) % 1) * 0.8 + 0.2];
    for (let i = 0; i < nv; i++) col.set([...pal(jIdx[i * 4]), 1], i * 4);
    const pr2 = d2.createPrimitive().setAttribute('POSITION', d2.createAccessor().setType('VEC3').setArray(P).setBuffer(b2)).setAttribute('COLOR_0', d2.createAccessor().setType('VEC4').setArray(col).setBuffer(b2)).setIndices(d2.createAccessor().setType('SCALAR').setArray(baseIdx).setBuffer(b2));
    d2.createScene().addChild(d2.createNode().setMesh(d2.createMesh().addPrimitive(pr2)));
    const prb = d2.createPrimitive().setAttribute('POSITION', d2.createAccessor().setType('VEC3').setArray(new Float32Array(bPos)).setBuffer(b2)).setAttribute('COLOR_0', d2.createAccessor().setType('VEC4').setArray(new Float32Array(bCol)).setBuffer(b2)).setIndices(d2.createAccessor().setType('SCALAR').setArray(new Uint32Array(bIdx)).setBuffer(b2));
    d2.getRoot().listScenes()[0].addChild(d2.createNode().setMesh(d2.createMesh().addPrimitive(prb)));
    const pq = posed(pr, pose);
    const pr3 = d2.createPrimitive().setAttribute('POSITION', d2.createAccessor().setType('VEC3').setArray(pq.p).setBuffer(b2)).setIndices(d2.createAccessor().setType('SCALAR').setArray(new Uint32Array(buildHorseGeometry(coat, { heavy: false }, 1, (n) => HORSE_BONES.get(n)!).index!.array)).setBuffer(b2)).setMaterial(d2.createMaterial().setBaseColorFactor([0.3, 0.5, 0.9, 1]).setDoubleSided(true));
    d2.getRoot().listScenes()[0].addChild(d2.createNode().setMesh(d2.createMesh().addPrimitive(pr3)));
    await new NodeIO().write(process.env.DEBUG_GLB, d2);
  }
  console.log(`${id}: tris LOD ${lods.map((l) => l.length / 3).join('/')} (${Date.now() - t0} ms)`);
}
main();
