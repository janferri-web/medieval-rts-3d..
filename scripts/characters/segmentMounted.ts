/**
 * Separa uma malha montada (cavalo + cavaleiro fundidos numa só superfície, como sai do Meshy) em
 * cavaleiro, cavalo e rédeas modeladas (descartadas: o jogo desenha as próprias rédeas, do freio às mãos).
 *
 * Sementes por região (tronco/cabeça e botas → cavaleiro; patas, cabeça, cauda → cavalo) crescem pela
 * superfície soldada (Dijkstra com custo maior em vincos côncavos, onde o cavaleiro encosta na sela);
 * cada vértice fica com a classe da semente mais próxima. As rédeas são as tiras finas suspensas entre
 * as mãos e a cabeça do cavalo.
 *
 * Coordenadas: as da malha normalizada — chão em y = 0, centro x = 0, frente +Z, unidade = metro após
 * a escala `scale` (calculada pelo vão entre cascos dianteiros e traseiros).
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

export type V3 = [number, number, number];
export const HORSE = 0, RIDER = 1, REIN = 2;

/** caixa de sementes: x em valor absoluto (os dois lados), y e z como estão */
export interface SeedBox {
  cls: 0 | 1;
  min: V3;
  max: V3;
}
export interface SegRegions {
  seeds: SeedBox[];
  /** reclassificação final (x com sinal): sobras soltas do cavaleiro presas ao cavalo — cls 1 devolve ao
   * cavaleiro (coxa ao lado da sela), cls 2 descarta dos dois (mãos originais na cernelha) */
  force?: { cls: 0 | 1 | 2; min: V3; max: V3 }[];
  /** caixa das rédeas (entre mãos e freio, acima do pescoço) */
  reins?: { zMin: number; zMax: number; xMax: number; yMin: number; yMax: number; thick: number };
  /** reclassificação pela cor da textura dentro da caixa (x com sinal): aglomerados contínuos de vértices com a
   * cor pedida e uma faixa de `grow` metros pela superfície em volta. Padrão: pele nua (mãos originais apoiadas
   * na cernelha) → descarte (cls 2); com `sat`/`vMin`/`rb` e `cls` 0, p. ex. a manta vermelha e dourada da sela
   * que o cavaleiro levou junto da perna */
  skin?: { min: V3; max: V3; grow?: number; minCluster?: number; cls?: 0 | 1 | 2; sat?: [number, number]; vMin?: number; rb?: number }[];
}

export interface Loaded {
  pos: V3[];
  nrm: V3[];
  uv: [number, number][];
  idx: number[];
  /** cor da textura base por vértice (0–255), quando disponível */
  col?: [number, number, number][];
}

export async function loadGlb(file: string): Promise<Loaded & { src: Awaited<ReturnType<NodeIO['read']>> }> {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const src = await io.read(file);
  const node = src.getRoot().listNodes().find((n) => n.getMesh())!;
  const prim = node.getMesh()!.listPrimitives()[0];
  const P = prim.getAttribute('POSITION')!, N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0')!;
  const pos: V3[] = [], nrm: V3[] = [], uv: [number, number][] = [];
  for (let i = 0; i < P.getCount(); i++) {
    pos.push(P.getElement(i, []) as V3);
    nrm.push(N ? (N.getElement(i, []) as V3) : [0, 1, 0]);
    uv.push(U.getElement(i, []) as [number, number]);
  }
  // cor da textura base por vértice (para separar pele nua do pelo do cavalo)
  let col: [number, number, number][] | undefined;
  const bt = prim.getMaterial()?.getBaseColorTexture();
  if (bt?.getImage()) {
    const sharp = (await import('sharp')).default;
    const r = await sharp(Buffer.from(bt.getImage()!)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = r.info.width, H = r.info.height;
    col = uv.map(([u, v]) => {
      const x = Math.min(W - 1, Math.max(0, Math.floor((u - Math.floor(u)) * W))), y = Math.min(H - 1, Math.max(0, Math.floor((v - Math.floor(v)) * H)));
      const k = (y * W + x) * 3;
      return [r.data[k], r.data[k + 1], r.data[k + 2]];
    });
  }
  return { pos, nrm, uv, idx: Array.from(prim.getIndices()!.getArray()!), src, col };
}

/** cascos: os 4 aglomerados mais baixos (dianteiros/traseiros, esquerdo/direito) */
export function hooves(pos: V3[]) {
  const low = pos.filter((p) => p[1] < 0.03);
  const q = (fx: number, fz: number) => {
    const s = low.filter((p) => Math.sign(p[0]) === fx && (fz > 0 ? p[2] > 0 : p[2] < 0));
    const c = s.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]] as V3, [0, 0, 0] as V3);
    return c.map((v) => v / Math.max(1, s.length)) as V3;
  };
  return { fl: q(1, 1), fr: q(-1, 1), hl: q(1, -1), hr: q(-1, -1) };
}

/** normaliza: chão em 0, centro x 0, escala pelo vão entre cascos (alvo do cavalo do jogo: 1,305 m) */
export function normalize(pos: V3[], span = 1.305) {
  let y0 = 1e9, x0 = 1e9, x1 = -1e9;
  for (const p of pos) (y0 = Math.min(y0, p[1])), (x0 = Math.min(x0, p[0])), (x1 = Math.max(x1, p[0]));
  for (const p of pos) (p[1] -= y0), (p[0] -= (x0 + x1) / 2);
  const h = hooves(pos);
  const cur = (h.fl[2] + h.fr[2]) / 2 - (h.hl[2] + h.hr[2]) / 2;
  const sc = span / cur;
  const zc = ((h.fl[2] + h.fr[2]) / 2 + (h.hl[2] + h.hr[2]) / 2) / 2;
  for (const p of pos) (p[0] *= sc), (p[1] *= sc), (p[2] = (p[2] - zc) * sc);
  return sc;
}

/** solda por tolerância (union-find em grade) — devolve o representante de cada vértice */
export function weldMap(pos: V3[], tol: number): Int32Array {
  const n = pos.length, par = new Int32Array(n).map((_, i) => i);
  const find = (i: number): number => {
    while (par[i] !== i) i = par[i] = par[par[i]];
    return i;
  };
  const cell = (v: number) => Math.floor(v / tol);
  const grid = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const k = `${cell(pos[i][0])},${cell(pos[i][1])},${cell(pos[i][2])}`;
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
  }
  for (let i = 0; i < n; i++) {
    const [cx, cy, cz] = pos[i].map(cell);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
            if (j <= i) continue;
            const d = Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1], pos[i][2] - pos[j][2]);
            if (d < tol) par[find(j)] = find(i);
          }
  }
  const w = new Int32Array(n);
  for (let i = 0; i < n; i++) w[i] = find(i);
  return w;
}

/** classe por vértice (HORSE / RIDER / REIN) */
export function segment(L: Loaded, R: SegRegions, weld: Int32Array): Uint8Array {
  const { pos, idx } = L;
  const n = pos.length;
  // grafo nos representantes soldados
  const adj = new Map<number, Map<number, number>>();
  const faceN: V3[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = pos[idx[t]], b = pos[idx[t + 1]], c = pos[idx[t + 2]];
    const e1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const fn: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...fn) || 1;
    faceN.push([fn[0] / l, fn[1] / l, fn[2] / l]);
  }
  // normal média por representante (para custo em vincos)
  const vn = new Map<number, V3>();
  for (let t = 0; t < idx.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const r = weld[idx[t + k]];
      const s = vn.get(r) ?? [0, 0, 0];
      const f = faceN[t / 3];
      vn.set(r, [s[0] + f[0], s[1] + f[1], s[2] + f[2]]);
    }
  for (const [r, s] of vn) {
    const l = Math.hypot(...s) || 1;
    vn.set(r, [s[0] / l, s[1] / l, s[2] / l]);
  }
  const link = (a: number, b: number) => {
    if (a === b) return;
    const pa = pos[a], pb = pos[b];
    const d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    const na = vn.get(a)!, nb = vn.get(b)!;
    const bend = 1 - (na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]); // 0..2
    const w = d * (1 + 12 * bend);
    (adj.get(a) ?? adj.set(a, new Map()).get(a)!).set(b, w);
    (adj.get(b) ?? adj.set(b, new Map()).get(b)!).set(a, w);
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    link(a, b), link(b, c), link(c, a);
  }
  const reps = [...adj.keys()];
  const lab = new Map<number, number>(), dist = new Map<number, number>();
  // rédeas: tiras finas na caixa entre as mãos e a cabeça
  const inReinBox = (p: V3) =>
    !!R.reins && p[2] > R.reins.zMin && p[2] < R.reins.zMax && Math.abs(p[0]) < R.reins.xMax && p[1] > R.reins.yMin && p[1] < R.reins.yMax;
  // espessura local: distância, ao longo da normal para dentro, até a face oposta
  const reinSet = new Set<number>();
  if (R.reins) {
    const boxTris: number[] = [];
    const pad = 0.06;
    const nearBox = (p: V3) =>
      p[2] > R.reins!.zMin - pad && p[2] < R.reins!.zMax + pad && Math.abs(p[0]) < R.reins!.xMax + pad && p[1] > R.reins!.yMin - pad && p[1] < R.reins!.yMax + pad;
    for (let t = 0; t < idx.length; t += 3) if (nearBox(pos[idx[t]])) boxTris.push(t);
    for (const v of reps) {
      const p = pos[v];
      if (!inReinBox(p)) continue;
      const nn = vn.get(v)!;
      const d: V3 = [-nn[0], -nn[1], -nn[2]];
      let best = Infinity;
      for (const t of boxTris) {
        const a = pos[idx[t]], b = pos[idx[t + 1]], c = pos[idx[t + 2]];
        if (weld[idx[t]] === v || weld[idx[t + 1]] === v || weld[idx[t + 2]] === v) continue;
        // Möller–Trumbore
        const e1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const h: V3 = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
        const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(det) < 1e-12) continue;
        const f = 1 / det, sv: V3 = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
        const u = f * (sv[0] * h[0] + sv[1] * h[1] + sv[2] * h[2]);
        if (u < 0 || u > 1) continue;
        const q: V3 = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]];
        const w = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
        if (w < 0 || u + w > 1) continue;
        const tt = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
        if (tt > 1e-4 && tt < best) best = tt;
      }
      if (best < R.reins.thick) reinSet.add(v);
    }
  }
  // só tiras longas e contínuas (descarta pontas de crina e dedos)
  {
    const seen = new Set<number>();
    for (const v0 of [...reinSet]) {
      if (seen.has(v0)) continue;
      const comp: number[] = [], st = [v0];
      seen.add(v0);
      while (st.length) {
        const v = st.pop()!;
        comp.push(v);
        for (const u of adj.get(v)?.keys() ?? []) if (reinSet.has(u) && !seen.has(u)) (seen.add(u), st.push(u));
      }
      let z0 = 1e9, z1 = -1e9;
      for (const v of comp) (z0 = Math.min(z0, pos[v][2])), (z1 = Math.max(z1, pos[v][2]));
      if (z1 - z0 < 0.3) for (const v of comp) reinSet.delete(v);
    }
  }
  const isRein = (p: V3, v?: number) => v !== undefined && reinSet.has(v);
  // fila de prioridade simples (heap binário)
  const heap: [number, number][] = [];
  const push = (d: number, v: number) => {
    heap.push([d, v]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const seed = (v: number, c: number) => {
    lab.set(v, c);
    dist.set(v, 0);
    push(0, v);
  };
  for (const v of reps) {
    const p = pos[v];
    const q: V3 = [Math.abs(p[0]), p[1], p[2]];
    // a última caixa que contém o ponto vence (permite exceções dentro de caixas maiores)
    let c = -1;
    for (const b of R.seeds) if (q.every((x, k) => x >= b.min[k] && x <= b.max[k])) c = b.cls;
    if (c >= 0 && !isRein(p, v)) seed(v, c);
  }
  while (heap.length) {
    const [d, v] = pop();
    if (d > dist.get(v)!) continue;
    for (const [u, w] of adj.get(v)!) {
      const nd = d + w;
      if (nd < (dist.get(u) ?? Infinity)) {
        dist.set(u, nd);
        lab.set(u, lab.get(v)!);
        push(nd, u);
      }
    }
  }
  // a reclassificação forçada vence também a detecção das rédeas (crina fina junto às mãos)
  if (R.force)
    for (const v of reps) {
      const p = pos[v];
      for (const b of R.force) if (p.every((x, k) => x >= b.min[k] && x <= b.max[k])) (lab.set(v, b.cls), reinSet.delete(v));
    }
  // pele nua (mãos originais apoiadas na cernelha): cor de pele na caixa + faixa em volta → descarte
  if (R.skin && L.col) {
    const col = L.col;
    for (const b of R.skin) {
      const [s0, s1] = b.sat ?? [0, 0.5], vMin = b.vMin ?? 140, rb = b.rb ?? 25;
      const skinLike = (c: [number, number, number]) => {
        const mx = Math.max(...c), mn = Math.min(...c), s = mx ? (mx - mn) / mx : 0;
        return mx >= vMin && s >= s0 && s <= s1 && c[0] > c[2] + rb;
      };
      const inB = (p: V3) => p.every((x, k) => x >= b.min[k] && x <= b.max[k]);
      const d = new Map<number, number>();
      const st: number[] = [];
      // só aglomerados contínuos de pele (descarta pontos soltos do pelo com tom parecido)
      const sk = new Set<number>();
      for (let i = 0; i < n; i++) if (inB(pos[i]) && skinLike(col[i])) sk.add(weld[i]);
      const seen = new Set<number>();
      for (const v0 of sk) {
        if (seen.has(v0)) continue;
        const comp = [v0], q = [v0];
        seen.add(v0);
        while (q.length) for (const [u] of adj.get(q.pop()!) ?? []) if (sk.has(u) && !seen.has(u)) (seen.add(u), comp.push(u), q.push(u));
        if (comp.length >= (b.minCluster ?? 25)) for (const v of comp) (d.set(v, 0), st.push(v));
      }
      const grow = b.grow ?? 0.015;
      while (st.length) {
        const v = st.pop()!;
        for (const [u] of adj.get(v) ?? []) {
          const pu = pos[u], pv = pos[v];
          const nd = d.get(v)! + Math.hypot(pu[0] - pv[0], pu[1] - pv[1], pu[2] - pv[2]);
          if (nd <= grow && inB(pu) && nd < (d.get(u) ?? Infinity)) (d.set(u, nd), st.push(u));
        }
      }
      for (const v of d.keys()) (lab.set(v, b.cls ?? REIN), reinSet.delete(v));
    }
  }
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = weld[i];
    out[i] = reinSet.has(r) ? REIN : lab.get(r) ?? HORSE;
  }
  return out;
}
