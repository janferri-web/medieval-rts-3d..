/**
 * Importa um lobo realista (Meshy, malha única sem esqueleto) para o esqueleto do lobo do jogo
 * (`storm/WolfModel`), mantendo a IA, as marchas com IK das patas e as poses procedurais.
 *
 *   npx tsx scripts/characters/importWolf.ts <glb> <id>
 *
 *  - normaliza pelo vão entre as patas dianteiras e traseiras (0,78 m, o mesmo do lobo procedural);
 *  - ajusta a pose do esqueleto procedural ao modelo (ângulos das patas, pescoço/cabeça, cauda e
 *    orelhas) por descida coordenada minimizando a distância (chamfer) entre a superfície procedural
 *    posada e a importada;
 *  - transfere os pesos da superfície procedural posada (vizinhos mais próximos com concordância de
 *    normal, sem misturar patas de lados opostos) e suaviza pela malha soldada;
 *  - liga na pose ajustada (matrizes inversas de ligação); a postura neutra do pescoço, da cabeça, da
 *    cauda e das orelhas vira o repouso (`extras.restQ`), as patas seguem o IK do jogo;
 *  - exporta `public/wolves/<id>.gltf.json` (3 LODs) + albedo/orm/normal em webp.
 */
import { Document, NodeIO } from '@gltf-transform/core';
import { quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { BONE_DEF, wolfGeometry } from '../../src/storm/WolfModel';
import { loadGlb, weldMap, type V3 } from './segmentMounted';

const OUT = 'public/wolves';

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
function skinMats(pose: Pose) {
  return worldMats(pose).map((w, i) => w.clone().multiply(new THREE.Matrix4().makeTranslation(-restAbs[i].x, -restAbs[i].y, -restAbs[i].z)));
}
/** lado da pata (+1 esquerda, -1 direita, 0 tronco) */
const TAIL = new Set(['tail1', 'tail2', 'tail3'].map((n) => names.indexOf(n)));
const TAIL1 = names.indexOf('tail1'), HIPS = names.indexOf('hips');
const sideOf = names.map((n) => (/^[fh]l/.test(n) ? 1 : /^[fh]r/.test(n) ? -1 : 0));

async function main() {
  const [file, id] = process.argv.slice(2);
  const t0 = Date.now();
  const L = await loadGlb(file);
  // normaliza pela altura (ponta das orelhas ≈ 0,97 m, a do lobo procedural): o modelo está numa
  // pose curvada (tronco arqueado, cabeça e cauda viradas), o vão entre patas não serve de medida
  let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
  for (const p of L.pos) (y0 = Math.min(y0, p[1])), (y1 = Math.max(y1, p[1])), (x0 = Math.min(x0, p[0])), (x1 = Math.max(x1, p[0]));
  const scale = +(process.env.HEIGHT ?? 0.97) / (y1 - y0);
  for (const p of L.pos) (p[0] = (p[0] - (x0 + x1) / 2) * scale), (p[1] = (p[1] - y0) * scale), (p[2] *= scale);
  // endireita o modelo (está virando: tronco arqueado de lado, cabeça e cauda viradas): linha
  // central do tronco em fatias de z (vista de cima) e cisalhamento x' = x − c(z); normais corrigidas
  {
    const zs = L.pos.map((p) => p[2]);
    const z0 = Math.min(...zs), z1 = Math.max(...zs), dz = 0.02, nb = Math.ceil((z1 - z0) / dz) + 1;
    const lo = new Array(nb).fill(1e9), hi = new Array(nb).fill(-1e9);
    for (const p of L.pos) {
      if (p[1] < 0.42) continue;
      const k = Math.floor((p[2] - z0) / dz);
      lo[k] = Math.min(lo[k], p[0]);
      hi[k] = Math.max(hi[k], p[0]);
    }
    let c = lo.map((l, k) => (l < 1e8 ? (l + hi[k]) / 2 : NaN));
    // preenche fatias vazias e suaviza
    for (let k = 0; k < nb; k++) if (isNaN(c[k])) c[k] = k > 0 ? c[k - 1] : NaN;
    for (let k = nb - 1; k >= 0; k--) if (isNaN(c[k])) c[k] = c[k + 1] ?? 0;
    for (let it = 0; it < 4; it++) c = c.map((v, k) => (c[Math.max(0, k - 2)] + c[Math.max(0, k - 1)] + v + c[Math.min(nb - 1, k + 1)] + c[Math.min(nb - 1, k + 2)]) / 5);
    const cz = (z: number) => {
      const f = Math.min(nb - 1.001, Math.max(0, (z - z0) / dz)), k = Math.floor(f);
      return c[k] + (c[k + 1] - c[k]) * (f - k);
    };
    // referência: o centro na altura das espáduas fica onde está
    const ref = cz(0.15);
    for (let i = 0; i < L.pos.length; i++) {
      const p = L.pos[i], n = L.nrm[i];
      const d = (cz(p[2] + 0.005) - cz(p[2] - 0.005)) / 0.01;
      p[0] -= cz(p[2]) - ref;
      const nn = [n[0], n[1], n[2] + n[0] * d];
      const l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
      L.nrm[i] = [nn[0] / l, nn[1] / l, nn[2] / l];
    }
    console.log('linha central (cm):', [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((z) => ((cz(z) - ref) * 100).toFixed(1)).join(' '));
  }
  {
    // patas: pontos baixos de cada quadrante (uma pata pode estar um pouco erguida)
    const quad = (fx: number, fz: number) => {
      const q = L.pos.filter((p) => Math.sign(p[0] - (fx > 0 ? -0.0 : 0)) === fx && Math.sign(p[2]) === fz);
      const lo = Math.min(...q.map((p) => p[1]));
      const s = q.filter((p) => p[1] < lo + 0.03);
      return [0, 1, 2].map((k) => s.reduce((a, p) => a + p[k], 0) / s.length) as V3;
    };
    let h = { fl: quad(1, 1), fr: quad(-1, 1), hl: quad(1, -1), hr: quad(-1, -1) };
    const zc = (h.fl[2] + h.fr[2] + h.hl[2] + h.hr[2]) / 4 + 0.005;
    const xc = (h.fl[0] + h.fr[0] + h.hl[0] + h.hr[0]) / 4;
    for (const p of L.pos) (p[2] -= zc), (p[0] -= xc);
    h = { fl: quad(1, 1), fr: quad(-1, 1), hl: quad(1, -1), hr: quad(-1, -1) };
    console.log('patas', JSON.stringify(h, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  }
  if (process.env.DUMP_LEGS) {
    for (const [nm, sx, sz] of [['fl', 1, 1], ['fr', -1, 1], ['hl', 1, -1], ['hr', -1, -1]] as const) {
      const rows: string[] = [];
      for (let y = 0.02; y < 0.62; y += 0.04) {
        const s = L.pos.filter((p) => Math.abs(p[1] - y) < 0.02 && p[0] * sx > 0.02 && p[2] * sz > 0.08 && p[2] * sz < 0.55);
        if (!s.length) continue;
        const m = [0, 2].map((k) => s.reduce((a, p) => a + p[k], 0) / s.length);
        const zr = [Math.min(...s.map((p) => p[2])), Math.max(...s.map((p) => p[2]))];
        rows.push(`y${y.toFixed(2)} x${m[0].toFixed(3)} z${m[1].toFixed(3)} [${zr[0].toFixed(2)},${zr[1].toFixed(2)}] n${s.length}`);
      }
      console.log(nm + '\n  ' + rows.join('\n  '));
    }
    process.exit(0);
  }
  const pos = L.pos, nrm = L.nrm, uv = L.uv, idx = L.idx;
  const nv = pos.length;
  let ymax = 0;
  for (const p of pos) ymax = Math.max(ymax, p[1]);
  console.log(`lobo: ${nv} vértices, ${idx.length / 3} triângulos (escala ${scale.toFixed(3)}, altura ${ymax.toFixed(3)} m)`);
  const P = new Float32Array(pos.flat());
  const gI = new Grid(P, 0.03);
  // a cauda pende baixa entre as patas traseiras: abaixo da barriga, cada parte ligada da malha
  // que não toca o chão é cauda (fica fora do ajuste e dos pesos das patas)
  const weld = weldMap(pos, 0.002);
  const adj: Set<number>[] = Array.from({ length: nv }, () => new Set());
  for (let t = 0; t < idx.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = weld[idx[t + k]], b = weld[idx[t + ((k + 1) % 3)]];
      adj[a].add(b);
      adj[b].add(a);
    }
  const tailV = new Uint8Array(nv);
  {
    const inR = (i: number) => pos[i][1] < 0.4 && pos[i][2] < -0.12;
    const comp = new Int32Array(nv).fill(-1);
    const comps: { lo: number; n: number }[] = [];
    for (let i = 0; i < nv; i++) {
      if (weld[i] !== i || comp[i] >= 0 || !inR(i)) continue;
      const c = comps.length, st = [i];
      comps.push({ lo: 1e9, n: 0 });
      comp[i] = c;
      while (st.length) {
        const a = st.pop()!;
        comps[c].lo = Math.min(comps[c].lo, pos[a][1]);
        comps[c].n++;
        for (const b of adj[a]) if (comp[b] < 0 && inR(b)) ((comp[b] = c), st.push(b));
      }
    }
    for (let i = 0; i < nv; i++) {
      const c = comp[weld[i]];
      if (c >= 0 && comps[c].lo > 0.06) tailV[i] = 1;
    }
    // e tudo o que está atrás da garupa acima disso
    for (let i = 0; i < nv; i++) if (pos[i][2] < -0.5 && pos[i][1] >= 0.4) tailV[i] = 1;
    console.log('partes abaixo da barriga (traseira):', comps.filter((c) => c.n > 20).map((c) => `${c.n}v chão ${c.lo.toFixed(2)}`).join(' · '), '· cauda', tailV.reduce((a, b) => a + b, 0));
  }
  const gTail = new Grid(new Float32Array(pos.flatMap((p, i) => (tailV[i] ? p : [9, 9, 9]))), 0.03);
  const gLeg = new Grid(new Float32Array(pos.flatMap((p, i) => (tailV[i] ? [9, 9, 9] : p))), 0.03);

  // ---------------------------------------------------- superfície procedural (só a pele; os cartões de pelo entram nos pesos)
  const proc = (lod: number, skinOnly: boolean) => {
    const g = wolfGeometry(0, lod);
    const nSkin = g.groups[0].count ? Math.max(...Array.from(g.index!.array).slice(0, g.groups[0].count)) + 1 : 0;
    const cnt = skinOnly ? nSkin : g.attributes.position.count;
    const p = (g.attributes.position.array as Float32Array).slice(0, cnt * 3), n = (g.attributes.normal.array as Float32Array).slice(0, cnt * 3);
    const si = Array.from(g.attributes.skinIndex.array as ArrayLike<number>).slice(0, cnt * 4), sw = Array.from(g.attributes.skinWeight.array as ArrayLike<number>).slice(0, cnt * 4);
    const dom = new Int32Array(cnt);
    for (let i = 0; i < cnt; i++) {
      let b = 0;
      for (let k = 1; k < 4; k++) if (sw[i * 4 + k] > sw[i * 4 + b]) b = k;
      dom[i] = si[i * 4 + b];
    }
    return { p, n, si, sw, dom, count: cnt, nSkin };
  };
  const pr = proc(1, true);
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
  const regionImp = (fn: (p: V3, i: number) => boolean) => {
    const r: number[] = [];
    for (let i = 0; i < nv; i++) if (fn(pos[i], i)) r.push(i);
    return r;
  };
  interface Grp { root: string; params: [string, 0 | 1 | 2 | 3][]; imp: number[]; only?: string[]; leg?: boolean; tail?: boolean }
  const legY = +(process.env.LEG_Y ?? 0.42);
  const groups: Grp[] = [
    // tronco: só os ossos do tronco entram (patas, pescoço e cauda ainda não ajustados atrapalhariam)
    { root: 'body', only: ['body', 'chest', 'hips'], params: [['body', 0], ['body', 3], ['chest', 0], ['hips', 0]], imp: regionImp((p) => p[1] > legY + 0.08 && p[2] > -0.42 && p[2] < 0.36) },
    { root: 'flU', params: [['flU', 0], ['flU', 2], ['flM', 0], ['flL', 0], ['flL', 2]], leg: true, imp: regionImp((p, i) => !tailV[i] && p[1] < legY && p[2] > 0.05 && p[0] > 0) },
    { root: 'frU', params: [['frU', 0], ['frU', 2], ['frM', 0], ['frL', 0], ['frL', 2]], leg: true, imp: regionImp((p, i) => !tailV[i] && p[1] < legY && p[2] > 0.05 && p[0] < 0) },
    { root: 'hlU', params: [['hlU', 0], ['hlU', 2], ['hlM', 0], ['hlL', 0], ['hlL', 2]], leg: true, imp: regionImp((p, i) => !tailV[i] && p[1] < legY && p[2] < -0.05 && p[0] > 0) },
    { root: 'hrU', params: [['hrU', 0], ['hrU', 2], ['hrM', 0], ['hrL', 0], ['hrL', 2]], leg: true, imp: regionImp((p, i) => !tailV[i] && p[1] < legY && p[2] < -0.05 && p[0] < 0) },
    { root: 'neck', params: [['neck', 0], ['neck', 1], ['neck', 3], ['head', 0], ['head', 1], ['head', 2], ['head', 3]], imp: regionImp((p) => p[2] > 0.42 && p[1] > 0.55) },
    { root: 'tail1', params: [['tail1', 0], ['tail1', 1], ['tail2', 0], ['tail2', 1], ['tail3', 0], ['tail3', 1], ['tail1', 3]], tail: true, imp: regionImp((_, i) => !!tailV[i]) },
  ];
  // limites anatômicos (rad; escala do deslocamento)
  const LIMIT: Record<string, Partial<Record<number, [number, number]>>> = {
    body: { 0: [-0.25, 0.25], 1: [-0.8, 0.8], 3: [0.85, 1.25] },
    chest: { 0: [-0.3, 0.3], 1: [-0.8, 0.8] },
    hips: { 0: [-0.35, 0.35], 1: [-0.8, 0.8] },
    flU: { 0: [-0.9, 0.9], 2: [-0.3, 0.3] }, frU: { 0: [-0.9, 0.9], 2: [-0.3, 0.3] },
    hlU: { 0: [-0.9, 0.9], 2: [-0.3, 0.3] }, hrU: { 0: [-0.9, 0.9], 2: [-0.3, 0.3] },
    flM: { 0: [-1, 1] }, frM: { 0: [-1, 1] }, hlM: { 0: [-1, 1] }, hrM: { 0: [-1, 1] },
    flL: { 0: [-1, 1] }, frL: { 0: [-1, 1] }, hlL: { 0: [-1, 1] }, hrL: { 0: [-1, 1] },
    neck: { 3: [0.7, 1.8] }, head: { 3: [0.7, 1.4] },
  };
  for (const g of groups) {
    const bones = g.only ? new Set(g.only.map((n) => names.indexOf(n))) : desc(g.root);
    const sel = (i: number) => bones.has(pr.dom[i]);
    const selIdx: number[] = [];
    for (let i = 0; i < pr.count; i++) if (sel(i)) selIdx.push(i);
    const cost = () => {
      const q = posed(pr, pose, sel);
      let c = 0;
      for (const i of selIdx) {
        const nb = (g.leg ? gLeg : g.tail ? gTail : gI).knn(q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2], 1, 0.2);
        const d = nb.length ? nb[0][0] : 0.2;
        c += d * d;
      }
      c /= selIdx.length;
      const gp = new Grid(new Float32Array(selIdx.flatMap((i) => [q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2]])), 0.03);
      let c2 = 0;
      for (const i of g.imp) {
        const nb = gp.knn(pos[i][0], pos[i][1], pos[i][2], 1, 0.2);
        const d = nb.length ? nb[0][0] : 0.2;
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
            const lim = LIMIT[prm[0]]?.[prm[1]] ?? (prm[1] === 3 ? [0.6, 2] : [-1.4, 1.4]);
            if (old + s < lim[0] || old + s > lim[1]) continue;
            set(prm, old + s);
            const c = cost();
            if (c < best - 1e-7) {
              best = c;
              improved = true;
            } else set(prm, old);
          }
      }
    }
    console.log(`ajuste ${g.root}: rms ${Math.sqrt(c0 / 2).toFixed(4)} → ${Math.sqrt(best / 2).toFixed(4)} m`, g.params.map((p) => `${p[0]}.${'xyzs'[p[1]]}=${get(p).toFixed(3)}`).join(' '));
  }

  // inspeção: vistas lateral e de cima (modelo em cinza, procedural ajustado em vermelho)
  if (process.env.DEBUG_OV) {
    const q = posed(pr, pose);
    const W = 900, H = 1100, S = 420;
    const img = Buffer.alloc(W * H * 3, 255);
    const put = (a: number, b: number, oy: number, c: number[]) => {
      const x = Math.round(W / 2 + a * S), y = Math.round(oy - b * S);
      if (x >= 0 && y >= 0 && x < W && y < H) img.set(c, (y * W + x) * 3);
    };
    for (const p of pos) (put(p[2], p[1], 520, [130, 130, 130]), put(p[2], p[0], 820, [130, 130, 130]));
    for (let i = 0; i < q.p.length; i += 3) (put(q.p[i + 2], q.p[i + 1], 520, [220, 30, 30]), put(q.p[i + 2], q.p[i], 820, [220, 30, 30]));
    await sharp(img, { raw: { width: W, height: H, channels: 3 } }).png().toFile(process.env.DEBUG_OV);
  }

  // ---------------------------------------------------- pesos
  const norm = (m: Map<number, number>) => {
    const s = [...m.values()].reduce((a, b) => a + b, 0) || 1;
    for (const [k, v] of m) m.set(k, v / s);
    return m;
  };
  const p0 = proc(0, false);
  const q0 = posed(p0, pose);
  const gP = new Grid(q0.p, 0.03);
  const W: Map<number, number>[] = [];
  for (let i = 0; i < nv; i++) {
    const [x, y, z] = pos[i];
    // perto do chão e longe do eixo: só patas do mesmo lado (sem pontes entre patas)
    const side = Math.abs(x) > 0.015 && y < 0.5 ? Math.sign(x) : 0;
    const isTail = tailV[i], nearTail = z < -0.25 && y < 0.55;
    const ok = (j: number) => {
      const b = p0.dom[j];
      if (isTail) return TAIL.has(b) || b === HIPS;
      if (nearTail && TAIL.has(b) && b !== TAIL1) return false;
      return !side || sideOf[b] !== -side;
    };
    let nb = gP.knn(x, y, z, 8, 0.25, ok);
    if (!nb.length) nb = gP.knn(x, y, z, 8, 2, ok);
    const m = new Map<number, number>();
    const n = nrm[i];
    for (const [d, j] of nb) {
      const skinV = j < p0.nSkin;
      const dot = skinV ? n[0] * q0.n[j * 3] + n[1] * q0.n[j * 3 + 1] + n[2] * q0.n[j * 3 + 2] : 0.5;
      const w = Math.max(0.05, dot) / (d * d + 1e-4);
      for (let k = 0; k < 4; k++) {
        const ww = p0.sw[j * 4 + k];
        if (ww) m.set(p0.si[j * 4 + k], (m.get(p0.si[j * 4 + k]) ?? 0) + w * ww);
      }
    }
    W.push(m);
  }
  // patas: posse pela altura das articulações ao longo da cadeia (ombro/quadril → cotovelo/joelho →
  // punho/jarrete → pata). Os pesos vindos da superfície procedural (magra) puxavam a coxa larga
  // do modelo para a canela e ela se esticava no passo
  {
    const WM = worldMats(pose);
    const jp = (n: string) => new THREE.Vector3().setFromMatrixPosition(WM[names.indexOf(n)]);
    const sm = (a: number, b: number, v: number) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    let changed = 0;
    for (const pre of ['fl', 'fr', 'hl', 'hr']) {
      const front = pre[0] === 'f', sd = pre[1] === 'l' ? 1 : -1;
      const U = jp(pre + 'U'), M = jp(pre + 'M'), Lj = jp(pre + 'L');
      const bU = names.indexOf(pre + 'U'), bM = names.indexOf(pre + 'M'), bL = names.indexOf(pre + 'L');
      const top = U.y - 0.02, bl = 0.035;
      for (let i = 0; i < nv; i++) {
        if (tailV[i]) continue;
        const [x, y, z] = pos[i];
        if (x * sd < 0.025 || y > top + bl) continue;
        if (front ? z < 0.1 : z > -0.12) continue;
        // pesos da cadeia pela altura, com transições suaves nas articulações
        const aM = sm(M.y + bl, M.y - bl, y), aL = sm(Lj.y + bl * 0.8, Lj.y - bl * 0.8, y);
        const leg = new Map<number, number>([
          [bU, 1 - aM],
          [bM, aM * (1 - aL)],
          [bL, aL],
        ]);
        // topo: mistura com os pesos do tronco
        const k = sm(top + bl, top - bl, y);
        const m = norm(W[i]);
        const out = new Map<number, number>();
        for (const [b, w] of m) out.set(b, w * (1 - k));
        for (const [b, w] of leg) if (w > 1e-4) out.set(b, (out.get(b) ?? 0) + w * k);
        W[i] = out;
        changed++;
      }
    }
    console.log('vértices das patas por altura:', changed);
  }
  const keepW = new Set<number>(); // focinho: sem suavização (linha da boca nítida)
  // mandíbula: o modelo vem de boca fechada; a parte do focinho abaixo da linha da boca (da
  // comissura à ponta, um pouco abaixo da trufa) passa ao osso da mandíbula
  {
    const WM = worldMats(pose);
    const bH = names.indexOf('head'), bJ = names.indexOf('jaw');
    const J = new THREE.Vector3().setFromMatrixPosition(WM[bJ]);
    const qH = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(WM[bH]));
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(qH), u = new THREE.Vector3(0, 1, 0).applyQuaternion(qH);
    const v = new THREE.Vector3();
    const A = new Float32Array(nv), Hh = new Float32Array(nv);
    let aTip = -1;
    for (let i = 0; i < nv; i++) {
      v.set(...pos[i]).sub(J);
      A[i] = v.dot(f);
      Hh[i] = v.dot(u);
      if (v.length() < 0.3 && pos[i][2] > 0.3) aTip = Math.max(aTip, A[i]);
    }
    let hmin = 1, hmax = -1;
    for (let i = 0; i < nv; i++) if (A[i] > aTip - 0.025 && Math.abs(v.set(...pos[i]).sub(J).dot(new THREE.Vector3().crossVectors(f, u))) < 0.04) (hmin = Math.min(hmin, Hh[i])), (hmax = Math.max(hmax, Hh[i]));
    // linha da boca pintada na textura (vinco escuro): reta h = h0 + k·a pelos vértices escuros do focinho
    const img0 = L.src.getRoot().listMaterials()[0].getBaseColorTexture()?.getImage();
    let hTip = hmin + 0.42 * (hmax - hmin), h0 = 0;
    if (img0) {
      const { data, info } = await sharp(img0).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const lum = (i: number) => {
        const x = Math.min(info.width - 1, Math.max(0, Math.floor(uv[i][0] * info.width))), y = Math.min(info.height - 1, Math.max(0, Math.floor(uv[i][1] * info.height)));
        const o = (y * info.width + x) * 3;
        return (0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2]) / 255;
      };
      const pts: [number, number][] = [];
      for (let i = 0; i < nv; i++) {
        if (A[i] < 0.03 || A[i] > aTip - 0.02 || pos[i][2] < 0.3 || Hh[i] < -0.03 || Hh[i] > hmax - 0.01) continue;
        if (lum(i) < 0.3 && Hh[i] < hmax - 0.025) pts.push([A[i], Hh[i]]);
      }
      if (pts.length >= 4) {
        const n = pts.length, sa = pts.reduce((x, p) => x + p[0], 0), sh = pts.reduce((x, p) => x + p[1], 0);
        const saa = pts.reduce((x, p) => x + p[0] * p[0], 0), sah = pts.reduce((x, p) => x + p[0] * p[1], 0);
        const k = (n * sah - sa * sh) / (n * saa - sa * sa);
        h0 = (sh - k * sa) / n;
        hTip = h0 + k * aTip;
      }
      console.log(`linha da boca: ${pts.length} vértices escuros, h0 ${h0.toFixed(3)} ponta ${hTip.toFixed(3)}`);
    }
    h0 += +(process.env.JAW_DH ?? -0.012);
    hTip += +(process.env.JAW_DH ?? -0.012);
    let n = 0;
    for (let i = 0; i < nv; i++) {
      if (A[i] < 0 || Hh[i] < -0.09 || pos[i][2] < 0.3) continue;
      keepW.add(weld[i]);
      const t = Math.min(1, A[i] / aTip);
      const hl = h0 + (hTip - h0) * t;
      const w = Math.min(1, Math.max(0, (hl + 0.004 - Hh[i]) / 0.008)) * Math.min(1, A[i] / 0.02);
      if (w <= 0) continue;
      const m = norm(W[i]);
      const out = new Map<number, number>();
      for (const [b, x] of m) out.set(b, x * (1 - w));
      out.set(bJ, (out.get(bJ) ?? 0) + w);
      W[i] = out;
      n++;
    }
    console.log(`mandíbula: ponta a ${aTip.toFixed(3)} m, focinho ${hmin.toFixed(3)}…${hmax.toFixed(3)}, ${n} vértices`);
    if (process.env.JAW_DBG) process.exit(0);
  }
  // os pesos dos vértices soldados se somam no representante
  const acc0: Map<number, number>[] = Array.from({ length: nv }, () => new Map());
  for (let i = 0; i < nv; i++) for (const [k, v] of W[i]) acc0[weld[i]].set(k, (acc0[weld[i]].get(k) ?? 0) + v);
  let Wr: Map<number, number>[] = acc0.map((m, i) => (weld[i] === i ? norm(m) : new Map()));
  for (let it = 0; it < 3; it++) {
    const nx: Map<number, number>[] = Wr.map(() => new Map());
    for (let i = 0; i < nv; i++) {
      if (weld[i] !== i) continue;
      if (keepW.has(i)) {
        nx[i] = Wr[i];
        continue;
      }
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
  {
    const qs = posed(pr, pose);
    const gS = new Grid(qs.p, 0.03);
    const hist = new Array(8).fill(0);
    for (let i = 0; i < nv; i++) hist[Math.min(7, Math.floor(gS.knn(pos[i][0], pos[i][1], pos[i][2], 1, 1)[0][0] / 0.01))]++;
    console.log('distância à superfície procedural (faixas de 1 cm):', hist.join(' '));
  }

  // ---------------------------------------------------- texturas
  mkdirSync(OUT, { recursive: true });
  const mat = L.src.getRoot().listMaterials()[0];
  const texOut = async (img: Uint8Array | null, name: string, q: number) => {
    if (!img) throw new Error('textura ausente: ' + name);
    const { data, info } = await sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width, h = info.height;
    const cov = new Uint8Array(w * h);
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
  lods.push(MeshoptSimplifier.simplify(baseIdx, P, 3, 3600 * 3, 0.05, [])[0]);
  lods.push(MeshoptSimplifier.simplifySloppy(baseIdx, P, 3, null, 1200 * 3, 0.05)[0]);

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
  // repouso do jogo: tronco reto e cabeça/cauda alinhadas (o modelo está virado para o lado); mantém
  // só a inclinação natural do pescoço, da cabeça e da cauda e a postura das orelhas
  const restQ: Record<string, number[]> = {};
  for (const n of ['neck', 'head', 'earL', 'earR', 'tail1', 'tail2', 'tail3']) {
    const e = pose.get(n) ?? DEF;
    const full = n.startsWith('ear');
    restQ[n] = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], full ? e[1] : 0, full ? e[2] : 0, 'XYZ')).toArray();
  }
  const root = doc.createNode(id).setExtras({ restQ, bindPose: Object.fromEntries(pose) });
  root.addChild(nodes[0]);
  const gmat = doc.createMaterial('wolf');
  const aPos = acc(P, 'VEC3', Float32Array), aNrm = acc(nrm.flat(), 'VEC3', Float32Array), aUv = acc(uv.flat(), 'VEC2', Float32Array);
  const aJ = acc(jIdx, 'VEC4', Uint16Array), aW = acc(jW, 'VEC4', Float32Array);
  lods.forEach((ix, l) => {
    const p = doc.createPrimitive().setAttribute('POSITION', aPos).setAttribute('NORMAL', aNrm).setAttribute('TEXCOORD_0', aUv).setAttribute('JOINTS_0', aJ).setAttribute('WEIGHTS_0', aW).setIndices(acc(ix, 'SCALAR', Uint32Array)).setMaterial(gmat);
    root.addChild(doc.createNode(`LOD${l}`).setMesh(doc.createMesh(`LOD${l}`).addPrimitive(p)).setSkin(skin));
  });
  doc.createScene(id).addChild(root);
  await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }));
  const jd = await new NodeIO().writeJSON(doc);
  for (const b of jd.json.buffers ?? []) {
    if (!b.uri) continue;
    b.uri = 'data:application/octet-stream;base64,' + Buffer.from(jd.resources[b.uri]).toString('base64');
  }
  writeFileSync(join(OUT, `${id}.gltf.json`), JSON.stringify(jd.json));
  console.log(`${id}: tris LOD ${lods.map((l) => l.length / 3).join('/')} (${Date.now() - t0} ms)`);
}
main();
