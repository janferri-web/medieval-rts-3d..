import * as THREE from 'three';

/**
 * Anatomia do cavalo como superfície implícita (etapa 5, revisão): o corpo é um campo de distância
 * com sinal formado por elipsoides e cones arredondados (barril, cernelha, garupa, músculos da
 * espádua, coxa e gaskin, pescoço achatado com crista, cabeça com ganacha, chanfro e focinho,
 * joelhos, jarretes, canelas com tendão, boletos, quartelas e cascos), unidos com união suave —
 * sem emendas entre "peças". A malha sai por Surface Nets com os vértices projetados na superfície
 * e normais do gradiente do campo (sombreamento liso). Pesos de skinning vêm da proximidade de cada
 * primitiva (e do osso a que pertence), com transição suave nas articulações.
 * Crina, topete, cauda e (no cavalo pesado) os "feathers" das canelas são cartões de pelos com
 * textura alfa, presos aos mesmos ossos.
 */

export interface Coat {
  body: [number, number, number];
  dark: [number, number, number]; // crina, cauda, canelas
  socks: number; // 0..1 meias brancas
  blaze: boolean;
  /** malhas claras (tordilho rodado) */
  dapple?: boolean;
}

export interface Shape {
  heavy: boolean;
}

type Vec = [number, number, number];
interface Prim {
  kind: 0 | 1; // 0 = elipsoide, 1 = cone arredondado
  a: Vec;
  b: Vec;
  r: Vec; // elipsoide: raios; cone: [ra, rb, sx]
  pitch: number;
  k: number; // suavização da união
  bone: string;
  // pré-calculados
  min: Vec;
  max: Vec;
  ca: number;
  sa: number;
}

const ell = (c: Vec, r: Vec, bone: string, k = 0.06, pitch = 0): Prim => ({ kind: 0, a: c, b: c, r, pitch, k, bone, min: [0, 0, 0], max: [0, 0, 0], ca: Math.cos(pitch), sa: Math.sin(pitch) });
const cone = (a: Vec, b: Vec, ra: number, rb: number, bone: string, k = 0.04, sx = 1): Prim => ({ kind: 1, a, b, r: [ra, rb, sx], pitch: 0, k, bone, min: [0, 0, 0], max: [0, 0, 0], ca: 1, sa: 0 });

/** primitivas do corpo no referencial de repouso (frente = +z, x = lado esquerdo do animal) */
const anatomyCache = new Map<boolean, Prim[]>();
function anatomy(s: Shape): Prim[] {
  const hit = anatomyCache.get(s.heavy);
  if (hit) return hit;
  const W = s.heavy ? 1.14 : 1; // tronco mais largo
  const Lg = s.heavy ? 1.2 : 1; // patas mais grossas
  const Nk = s.heavy ? 1.12 : 1;
  const P: Prim[] = [
    // ---- tronco
    ell([0, 1.22, 0.02], [0.31 * W, 0.37, 0.62], 'body', 0.1),
    ell([0, 1.2, 0.5], [0.26 * W, 0.33, 0.27], 'chest', 0.12),
    ell([0, 1.45, 0.38], [0.1 * W, 0.15, 0.3], 'chest', 0.12, -0.2),
    ell([0, 1.41, -0.18], [0.2 * W, 0.17, 0.52], 'body', 0.12),
    ell([0, 1.02, -0.06], [0.28 * W, 0.25, 0.48], 'body', 0.15),
    ell([0, 1.3, -0.6], [0.28 * W, 0.28, 0.33], 'hips', 0.1),
    cone([0, 1.42, -0.86], [0, 1.34, -1.0], 0.085, 0.055, 'tail1', 0.05),
  ];
  for (const sd of [1, -1]) {
    // espádua (escápula inclinada da cernelha à ponta do ombro) e peitoral
    P.push(ell([sd * 0.15 * W, 1.24, 0.55], [0.1, 0.27, 0.15], 'chest', 0.08, 0.45));
    P.push(ell([sd * 0.09 * W, 1.0, 0.68], [0.1, 0.15, 0.1], 'chest', 0.07));
    // nádegas e coxa
    P.push(ell([sd * 0.15 * W, 1.16, -0.7], [0.14 * W, 0.27, 0.25], 'hips', 0.08));
  }
  // ---- pescoço (achatado lateralmente), crista e garganta
  P.push(cone([0, 1.3, 0.6], [0, 1.58, 0.84], 0.3 * Nk, 0.19 * Nk, 'neck1', 0.1, 0.58));
  P.push(cone([0, 1.58, 0.84], [0, 1.86, 1.04], 0.19 * Nk, 0.11 * Nk, 'neck2', 0.08, 0.6));
  P.push(ell([0, 1.69, 0.8], [0.07 * Nk, 0.085, 0.28], 'neck1', 0.1, 0.85));
  P.push(ell([0, 1.55, 0.98], [0.065, 0.07, 0.12], 'neck2', 0.08, 0.9));
  // ---- cabeça
  P.push(ell([0, 1.92, 1.14], [0.1, 0.1, 0.11], 'head', 0.06));
  for (const sd of [1, -1]) {
    P.push(ell([sd * 0.045, 1.8, 1.12], [0.065, 0.12, 0.12], 'head', 0.05, 0.3));
    P.push(ell([sd * 0.084, 1.885, 1.215], [0.03, 0.03, 0.03], 'head', 0.02));
    P.push(ell([sd * 0.042, 1.585, 1.49], [0.03, 0.03, 0.035], 'head', 0.02));
    P.push(cone([sd * 0.055, 2.0, 1.1], [sd * 0.075, 2.14, 1.08], 0.032, 0.008, sd > 0 ? 'earL' : 'earR', 0.02, 0.75));
  }
  P.push(cone([0, 1.88, 1.2], [0, 1.62, 1.42], 0.085, 0.06, 'head', 0.05, 0.95));
  P.push(ell([0, 1.56, 1.45], [0.072, 0.075, 0.08], 'head', 0.05));
  P.push(ell([0, 1.5, 1.41], [0.05, 0.04, 0.06], 'head', 0.03));
  P.push(cone([0, 1.74, 1.12], [0, 1.54, 1.38], 0.05, 0.045, 'head', 0.05));
  // ---- patas dianteiras
  for (const sd of [1, -1]) {
    const x = sd * 0.16 * (s.heavy ? 1.06 : 1);
    const pre = sd > 0 ? 'fl' : 'fr';
    P.push(cone([x, 1.12, 0.66], [x, 0.92, 0.54], 0.11 * Lg, 0.085 * Lg, pre + 'U', 0.08));
    P.push(cone([x, 0.92, 0.55], [x, 0.48, 0.585], 0.085 * Lg, 0.048 * Lg, pre + 'M', 0.05, 0.85));
    P.push(ell([x, 0.8, 0.57], [0.07 * Lg, 0.14, 0.08 * Lg], pre + 'M', 0.05));
    P.push(ell([x, 0.45, 0.59], [0.05 * Lg, 0.065, 0.055 * Lg], pre + 'L', 0.03));
    P.push(cone([x, 0.44, 0.585], [x, 0.15, 0.585], 0.037 * Lg, 0.035 * Lg, pre + 'L', 0.02, 0.82));
    P.push(cone([x, 0.4, 0.56], [x, 0.16, 0.565], 0.02 * Lg, 0.022 * Lg, pre + 'L', 0.02));
    P.push(ell([x, 0.13, 0.585], [0.042 * Lg, 0.047, 0.05 * Lg], pre + 'L', 0.02));
    P.push(cone([x, 0.12, 0.59], [x, 0.06, 0.62], 0.033 * Lg, 0.04 * Lg, pre + 'L', 0.02));
    P.push(cone([x, 0.075, 0.62], [x, -0.02, 0.64], 0.042 * Lg, 0.06 * Lg, pre + 'L', 0.015));
  }
  // ---- patas traseiras
  for (const sd of [1, -1]) {
    const x = sd * 0.17 * (s.heavy ? 1.06 : 1);
    const pre = sd > 0 ? 'hl' : 'hr';
    P.push(ell([sd * 0.15 * W, 1.05, -0.58], [0.12 * W, 0.26, 0.2], pre + 'U', 0.1, 0.4));
    P.push(ell([x, 0.92, -0.47], [0.07 * Lg, 0.08, 0.08], pre + 'U', 0.06));
    P.push(cone([x, 0.93, -0.5], [x, 0.55, -0.75], 0.095 * Lg, 0.05 * Lg, pre + 'M', 0.05, 0.8));
    P.push(ell([x, 0.78, -0.64], [0.065 * Lg, 0.14, 0.085 * Lg], pre + 'M', 0.05, -0.6));
    P.push(ell([x, 0.53, -0.765], [0.048 * Lg, 0.07, 0.07 * Lg], pre + 'L', 0.03));
    P.push(cone([x, 0.6, -0.81], [x, 0.5, -0.8], 0.035 * Lg, 0.035 * Lg, pre + 'L', 0.03));
    P.push(cone([x * 0.97, 0.5, -0.75], [x * 0.94, 0.15, -0.72], 0.04 * Lg, 0.036 * Lg, pre + 'L', 0.02, 0.82));
    P.push(cone([x * 0.97, 0.46, -0.78], [x * 0.94, 0.16, -0.745], 0.02 * Lg, 0.022 * Lg, pre + 'L', 0.02));
    P.push(ell([x * 0.94, 0.13, -0.715], [0.043 * Lg, 0.047, 0.05 * Lg], pre + 'L', 0.02));
    P.push(cone([x * 0.94, 0.12, -0.71], [x * 0.94, 0.06, -0.685], 0.033 * Lg, 0.04 * Lg, pre + 'L', 0.02));
    P.push(cone([x * 0.94, 0.075, -0.685], [x * 0.94, -0.02, -0.665], 0.042 * Lg, 0.06 * Lg, pre + 'L', 0.015));
  }
  for (const p of P) {
    let ext: Vec;
    if (p.kind === 0) {
      const m = Math.max(p.r[0], p.r[1], p.r[2]);
      ext = [p.r[0], m, m];
      p.min = [p.a[0] - ext[0], p.a[1] - ext[1], p.a[2] - ext[2]];
      p.max = [p.a[0] + ext[0], p.a[1] + ext[1], p.a[2] + ext[2]];
    } else {
      const m = Math.max(p.r[0], p.r[1]);
      p.min = [Math.min(p.a[0], p.b[0]) - m, Math.min(p.a[1], p.b[1]) - m, Math.min(p.a[2], p.b[2]) - m];
      p.max = [Math.max(p.a[0], p.b[0]) + m, Math.max(p.a[1], p.b[1]) + m, Math.max(p.a[2], p.b[2]) + m];
    }
    const pad = p.k + 0.03;
    for (let i = 0; i < 3; i++) {
      p.min[i] -= pad;
      p.max[i] += pad;
    }
  }
  anatomyCache.set(s.heavy, P);
  return P;
}

/** distância (aproximada) até uma primitiva */
function primDist(p: Prim, x: number, y: number, z: number): number {
  if (p.kind === 0) {
    let qx = x - p.a[0], qy = y - p.a[1], qz = z - p.a[2];
    if (p.pitch) {
      const ny = qy * p.ca - qz * p.sa, nz = qy * p.sa + qz * p.ca;
      qy = ny;
      qz = nz;
    }
    const k0 = Math.hypot(qx / p.r[0], qy / p.r[1], qz / p.r[2]);
    const k1 = Math.hypot(qx / (p.r[0] * p.r[0]), qy / (p.r[1] * p.r[1]), qz / (p.r[2] * p.r[2]));
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(p.r[0], p.r[1], p.r[2]);
  }
  // cone arredondado (Inigo Quilez), com achatamento lateral sx
  const sx = p.r[2];
  const ax = p.a[0], bx = p.b[0];
  const px = ax + (x - ax) / sx;
  const r1 = p.r[0], r2 = p.r[1];
  const bax = bx - ax, bay = p.b[1] - p.a[1], baz = p.b[2] - p.a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - ax, pay = y - p.a[1], paz = z - p.a[2];
  const yy = pax * bax + pay * bay + paz * baz;
  const zz = yy - l2;
  const cx = pax * l2 - bax * yy, cy = pay * l2 - bay * yy, cz = paz * l2 - baz * yy;
  const x2 = cx * cx + cy * cy + cz * cz;
  const y2 = yy * yy * l2, z2 = zz * zz * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  let d: number;
  if (Math.sign(zz) * a2 * z2 > k) d = Math.sqrt(x2 + z2) * il2 - r2;
  else if (Math.sign(yy) * a2 * y2 < k) d = Math.sqrt(x2 + y2) * il2 - r1;
  else d = (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  return d * Math.min(1, sx);
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** grade grossa com as primitivas que alcançam cada célula (acelera a avaliação do campo) */
const BIN = 0.12, BX0 = -0.5, BY0 = -0.1, BZ0 = -1.2, BNX = 9, BNY = 21, BNZ = 25;
const binsOf = new WeakMap<Prim[], Prim[][]>();
function bins(P: Prim[]) {
  let b = binsOf.get(P);
  if (b) return b;
  b = Array.from({ length: BNX * BNY * BNZ }, () => [] as Prim[]);
  for (const p of P) {
    const i0 = Math.max(0, Math.floor((p.min[0] - BX0) / BIN)), i1 = Math.min(BNX - 1, Math.floor((p.max[0] - BX0) / BIN));
    const j0 = Math.max(0, Math.floor((p.min[1] - BY0) / BIN)), j1 = Math.min(BNY - 1, Math.floor((p.max[1] - BY0) / BIN));
    const k0 = Math.max(0, Math.floor((p.min[2] - BZ0) / BIN)), k1 = Math.min(BNZ - 1, Math.floor((p.max[2] - BZ0) / BIN));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) b[i + BNX * (j + BNY * k)].push(p);
  }
  binsOf.set(P, b);
  return b;
}

function field(P: Prim[], x: number, y: number, z: number): number {
  const i = Math.floor((x - BX0) / BIN), j = Math.floor((y - BY0) / BIN), k = Math.floor((z - BZ0) / BIN);
  if (i < 0 || j < 0 || k < 0 || i >= BNX || j >= BNY || k >= BNZ) return 1;
  const list = bins(P)[i + BNX * (j + BNY * k)];
  let d = 1;
  for (const p of list) {
    if (x < p.min[0] || y < p.min[1] || z < p.min[2] || x > p.max[0] || y > p.max[1] || z > p.max[2]) continue;
    d = smin(d, primDist(p, x, y, z), p.k);
  }
  // sola dos cascos plana
  return Math.max(d, -y);
}

// ------------------------------------------------------------------ Surface Nets
interface Surf {
  pos: Float32Array;
  nrm: Float32Array;
  idx: number[];
}
function surfaceNets(P: Prim[], h: number): Surf {
  const x0 = -0.44, y0 = -0.03, z0 = -1.12;
  const nx = Math.ceil(0.88 / h) + 1, ny = Math.ceil(2.3 / h) + 1, nz = Math.ceil(2.72 / h) + 1;
  const F = new Float32Array(nx * ny * nz);
  const I = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) F[I(i, j, k)] = field(P, x0 + i * h, y0 + j * h, z0 + k * h);
  const cellV = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const C = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos: number[] = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const val = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          val[c] = F[I(i + corners[c][0], j + corners[c][1], k + corners[c][2])];
          if (val[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of edges) {
          if ((val[a] < 0) === (val[b] < 0)) continue;
          const t = val[a] / (val[a] - val[b]);
          sx += corners[a][0] + (corners[b][0] - corners[a][0]) * t;
          sy += corners[a][1] + (corners[b][1] - corners[a][1]) * t;
          sz += corners[a][2] + (corners[b][2] - corners[a][2]) * t;
          n++;
        }
        cellV[C(i, j, k)] = pos.length / 3;
        pos.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
      }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, d, c, a, c, b);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = F[I(i, j, k)] < 0;
        // aresta +x
        if (v0 !== F[I(i + 1, j, k)] < 0) quad(cellV[C(i, j - 1, k - 1)], cellV[C(i, j, k - 1)], cellV[C(i, j, k)], cellV[C(i, j - 1, k)], !v0);
        // aresta +y
        if (v0 !== F[I(i, j + 1, k)] < 0) quad(cellV[C(i - 1, j, k - 1)], cellV[C(i - 1, j, k)], cellV[C(i, j, k)], cellV[C(i, j, k - 1)], !v0);
        // aresta +z
        if (v0 !== F[I(i, j, k + 1)] < 0) quad(cellV[C(i - 1, j - 1, k)], cellV[C(i, j - 1, k)], cellV[C(i, j, k)], cellV[C(i - 1, j, k)], !v0);
      }
  // projeta na superfície (2 passos de Newton) e normais pelo gradiente
  const P3 = new Float32Array(pos), N3 = new Float32Array(pos.length);
  const e = h * 0.25;
  for (let v = 0; v < P3.length; v += 3) {
    let x = P3[v], y = P3[v + 1], z = P3[v + 2];
    let gx = 0, gy = 0, gz = 1;
    for (let it = 0; it < 3; it++) {
      const d = field(P, x, y, z);
      gx = field(P, x + e, y, z) - field(P, x - e, y, z);
      gy = field(P, x, y + e, z) - field(P, x, y - e, z);
      gz = field(P, x, y, z + e) - field(P, x, y, z - e);
      const gl = Math.hypot(gx, gy, gz) || 1;
      gx /= gl;
      gy /= gl;
      gz /= gl;
      if (it < 2) {
        const step = Math.max(-h * 0.6, Math.min(h * 0.6, d));
        x -= gx * step;
        y -= gy * step;
        z -= gz * step;
      }
    }
    P3[v] = x;
    P3[v + 1] = Math.max(0, y);
    P3[v + 2] = z;
    N3[v] = gx;
    N3[v + 1] = gy;
    N3[v + 2] = gz;
  }
  return { pos: P3, nrm: N3, idx };
}

// ------------------------------------------------------------------ pesos de skinning
function skinFor(P: Prim[], boneIndex: (n: string) => number, x: number, y: number, z: number): [number[], number[]] {
  const acc = new Map<string, number>();
  let dmin = Infinity;
  const ds: number[] = [];
  const i0 = Math.floor((x - BX0) / BIN), j0 = Math.floor((y - BY0) / BIN), k0 = Math.floor((z - BZ0) / BIN);
  const near = i0 >= 0 && j0 >= 0 && k0 >= 0 && i0 < BNX && j0 < BNY && k0 < BNZ ? bins(P)[i0 + BNX * (j0 + BNY * k0)] : P;
  const cand = near.length ? near : P;
  for (const p of cand) {
    const d = primDist(p, x, y, z);
    ds.push(d);
    if (d < dmin) dmin = d;
  }
  const tau = 0.028;
  cand.forEach((p, i) => {
    const dd = ds[i] - dmin;
    if (dd > 0.09) return;
    acc.set(p.bone, (acc.get(p.bone) ?? 0) + Math.exp(-dd / tau));
  });
  const list = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = list.reduce((a, b) => a + b[1], 0);
  const bi = [0, 0, 0, 0], bw = [0, 0, 0, 0];
  list.forEach(([n, w], i) => {
    bi[i] = boneIndex(n);
    bw[i] = w / sum;
  });
  return [bi, bw];
}

// ------------------------------------------------------------------ pelagem
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** ruído suave de baixa frequência (variação natural do pelo) */
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  let r = 0;
  for (let c = 0; c < 8; c++) {
    const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
    r += hash(ix + dx, iy + dy, iz + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return r;
}

function coatColor(coat: Coat, x: number, y: number, z: number, _nx: number, ny: number, nz: number, heavy: boolean): Vec {
  const mix = (a: Vec, b: Vec, k: number): Vec => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  // sombreamento natural: dorso mais escuro, ventre e parte interna mais claros, variação suave
  const nv = vnoise(x * 6, y * 6, z * 6) * 0.12 + vnoise(x * 19, y * 19, z * 19) * 0.05;
  const counter = 0.9 + 0.14 * ss(1.35, 0.9, y) * (ny < 0 ? 1 : 0.6) - 0.05 * ss(1.3, 1.6, y);
  const v = counter * (0.94 + nv);
  let c: Vec = [coat.body[0] * v, coat.body[1] * v, coat.body[2] * v];
  if (coat.dapple) {
    const d = vnoise(x * 14 + 3, y * 14, z * 14);
    const d2 = vnoise(x * 34 + 7, y * 34, z * 34);
    c = mix(c, [0.8, 0.79, 0.76], (ss(0.5, 0.62, d) * 0.22 + ss(0.55, 0.7, d2) * 0.14) * ss(0.6, 1.0, y));
  }
  // pontas escuras (patas abaixo dos joelhos/jarretes)
  const legDark = ss(0.62, 0.38, y) * (Math.abs(x) > 0.07 ? 1 : 0) * (Math.abs(z) > 0.35 ? 1 : 0);
  c = mix(c, coat.dark, legDark * 0.9);
  // meias brancas (traseira esquerda e dianteira direita)
  const leg = Math.abs(z) > 0.35 && y < 0.6;
  if (leg && coat.socks > 0) {
    const sockLeg = (x > 0) === (z < 0);
    if (sockLeg && y < 0.08 + 0.32 * coat.socks + vnoise(x * 30, y * 30, z * 30) * 0.04) c = [0.82, 0.8, 0.75];
  }
  if (heavy && leg && y < 0.3) c = mix(c, [0.82, 0.8, 0.76], 0.65);
  // casco
  if (leg && y < 0.07) c = coat.socks > 0.5 || heavy ? [0.36, 0.32, 0.26] : [0.11, 0.1, 0.09];
  // cabeça: focinho escuro e macio, narinas, olhos, estrela/listra
  if (z > 1.0 && y > 1.4) {
    const muzzle = ss(1.38, 1.47, z) * ss(1.7, 1.6, y);
    c = mix(c, [0.13, 0.11, 0.1], muzzle * 0.75);
    for (const s of [1, -1]) {
      const nd = Math.hypot((x - s * 0.05) / 0.018, (y - 1.585) / 0.028, (z - 1.515) / 0.03);
      if (nd < 1) c = [0.04, 0.035, 0.03];
      const ed = Math.hypot(x - s * 0.105, y - 1.885, z - 1.225);
      if (ed < 0.024) c = ed < 0.006 && ny > 0.3 ? [0.5, 0.48, 0.45] : [0.03, 0.025, 0.02];
      else if (ed < 0.032) c = mix(c, [0.05, 0.04, 0.035], 0.7);
    }
    if (coat.blaze && Math.abs(x) < 0.03 + 0.012 * Math.sin(y * 40) && nz + ny > 0.6 && y > 1.6 && z > 1.18) c = [0.86, 0.84, 0.8];
  }
  return c;
}

// ------------------------------------------------------------------ pelos (crina, topete, cauda, feathers)
let HAIR_TEX: THREE.CanvasTexture | null = null;
/** textura alfa de mechas de pelo (gerada em canvas, determinística) */
export function hairTexture() {
  if (HAIR_TEX) return HAIR_TEX;
  const W = 128, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W;
    const len = H * (0.62 + rnd() * 0.38);
    const wv = (rnd() - 0.5) * 10;
    const l = 150 + rnd() * 105;
    ctx.strokeStyle = `rgba(${l},${l},${l},${0.55 + rnd() * 0.45})`;
    ctx.lineWidth = 0.8 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + wv, len * 0.33, x - wv, len * 0.66, x + wv * 0.5, len);
    ctx.stroke();
  }
  // raiz mais densa
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.25);
  g.addColorStop(0, 'rgba(170,170,170,0.9)');
  g.addColorStop(1, 'rgba(170,170,170,0)');
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.25);
  HAIR_TEX = new THREE.CanvasTexture(cv);
  HAIR_TEX.colorSpace = THREE.SRGBColorSpace;
  HAIR_TEX.anisotropy = 4;
  return HAIR_TEX;
}

interface HairOut {
  pos: number[];
  nrm: number[];
  uv: number[];
  col: number[];
  si: number[];
  sw: number[];
  idx: number[];
}
/** cartão de pelos ao longo de uma curva (largura no plano perpendicular a `side`) */
function hairCard(o: HairOut, pts: THREE.Vector3[], widths: number[], side: THREE.Vector3, color: Vec, skin: (p: THREE.Vector3, t: number) => [number[], number[]]) {
  const base = o.pos.length / 3;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const tan = (i < n - 1 ? pts[i + 1].clone().sub(pts[i]) : pts[i].clone().sub(pts[i - 1])).normalize();
    const nrm = new THREE.Vector3().crossVectors(tan, side).normalize();
    const across = new THREE.Vector3().crossVectors(nrm, tan).normalize();
    for (const s of [-1, 1]) {
      const p = pts[i].clone().addScaledVector(across, (s * widths[i]) / 2);
      o.pos.push(p.x, p.y, p.z);
      o.nrm.push(nrm.x, nrm.y, nrm.z);
      o.uv.push(s < 0 ? 0 : 1, t);
      const shade = 0.85 + 0.25 * (1 - t);
      o.col.push(color[0] * shade, color[1] * shade, color[2] * shade);
      const [bi, bw] = skin(pts[i], t);
      o.si.push(...bi);
      o.sw.push(...bw);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const a = base + i * 2;
    o.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
}

function buildHair(P: Prim[], boneIndex: (n: string) => number, coat: Coat, shape: Shape, lod: number): HairOut {
  const o: HairOut = { pos: [], nrm: [], uv: [], col: [], si: [], sw: [], idx: [] };
  const fixed = (n: string) => (): [number[], number[]] => [[boneIndex(n), 0, 0, 0], [1, 0, 0, 0]];
  const skinAt = (p: THREE.Vector3): [number[], number[]] => skinFor(P, boneIndex, p.x, p.y, p.z);
  // topo da superfície acima de um ponto interno (para enraizar a crina)
  const top = (x: number, y: number, z: number) => {
    let yy = y;
    while (field(P, x, yy, z) < 0 && yy < 2.4) yy += 0.004;
    return new THREE.Vector3(x, yy - 0.006, z);
  };
  const dark: Vec = shape.heavy ? [coat.dark[0] * 0.9, coat.dark[1] * 0.9, coat.dark[2] * 0.9] : coat.dark;
  const step = lod === 0 ? 1 : 2;
  // ---- crina: mechas da cernelha à nuca caindo sobre o lado esquerdo (+x) do pescoço
  const nM = 44;
  for (let i = 0; i < nM; i += step) {
    const t = i / (nM - 1);
    const cz = 0.52 + t * 0.56, cy = 1.5 + t * 0.4;
    const root = top(0, cy - 0.12, cz);
    const side = i % 5 === 3 ? -1 : 1;
    const L = (0.2 + 0.08 * Math.sin(t * Math.PI)) * (0.85 + hash(i, 1, 2) * 0.3) * (shape.heavy ? 1.25 : 1);
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 4; k++) {
      const s = k / 4;
      pts.push(new THREE.Vector3(side * (0.015 + (0.12 + 0.03 * s) * Math.sin(s * Math.PI * 0.5)) * (shape.heavy ? 1.12 : 1), root.y + 0.03 * Math.sin(s * Math.PI) - L * s * 0.95, root.z - 0.02 * s));
      pts[k].add(new THREE.Vector3(0, 0, 0)).setY(pts[k].y + (k === 0 ? 0 : 0)).setX(k === 0 ? 0 : pts[k].x);
    }
    const sk = skinAt(root);
    hairCard(o, pts, [0.075, 0.085, 0.08, 0.07, 0.05], new THREE.Vector3(0, 0.35, 1).normalize(), dark, () => sk);
  }
  // ---- topete sobre a testa
  {
    const r = top(0, 1.9, 1.1);
    const pts = [r, new THREE.Vector3(0, r.y + 0.01, r.z + 0.06), new THREE.Vector3(0.01, r.y - 0.06, r.z + 0.12), new THREE.Vector3(0.015, r.y - 0.14, r.z + 0.16)];
    hairCard(o, pts, [0.06, 0.08, 0.07, 0.04], new THREE.Vector3(1, 0, 0), dark, fixed('head'));
  }
  // ---- cauda: feixe de cartões em leque a partir do sabugo
  const tailPath = (s: number, a: number, spread: number) => {
    const z = -1.0 - 0.18 * Math.sin(s * Math.PI * 0.55) - 0.02 * s;
    const y = 1.36 - s * 0.88;
    return new THREE.Vector3(Math.sin(a) * spread * (0.3 + s), y, z + Math.cos(a) * spread * 0.5 * s);
  };
  const nT = lod === 0 ? 9 : 5;
  for (let i = 0; i < nT; i++) {
    const a = (i / nT) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) pts.push(tailPath(k / 6, a, 0.05));
    const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    const ws = [0.07, 0.1, 0.13, 0.15, 0.16, 0.15, 0.1].map((w) => w * (shape.heavy ? 1.2 : 1));
    hairCard(o, pts, ws, side, dark, (_p, t) => [[boneIndex('tail1'), boneIndex('tail2'), 0, 0], [1 - ss(0.1, 0.35, t), ss(0.1, 0.35, t), 0, 0]]);
  }
  // ---- "feathers" (pelos longos das canelas) no cavalo pesado
  if (shape.heavy) {
    const feather: Vec = [0.85, 0.83, 0.79];
    const legs: [string, number, number][] = [['flL', 0.17, 0.585], ['frL', -0.17, 0.585], ['hlL', 0.17, -0.72], ['hrL', -0.17, -0.72]];
    for (const [b, x, z] of legs)
      for (let i = 0; i < (lod === 0 ? 6 : 3); i++) {
        const a = (i / (lod === 0 ? 6 : 3)) * Math.PI * 2 + 0.3;
        const dx = Math.sin(a), dz = Math.cos(a);
        const pts = [0, 1, 2, 3].map((k) => new THREE.Vector3(x + dx * (0.035 + 0.025 * k), 0.32 - k * 0.1, z + dz * (0.035 + 0.025 * k) - 0.01 * k));
        hairCard(o, pts, [0.06, 0.08, 0.09, 0.08], new THREE.Vector3(dz, 0, -dx), feather, fixed(b));
      }
  }
  return o;
}

// ------------------------------------------------------------------ montagem
const surfCache = new Map<string, Surf>();
const skinCache = new Map<string, { si: Uint16Array; sw: Float32Array }>();
const LOD_H = [0.03, 0.05, 0.085];

/**
 * Geometria do cavalo: grupo 0 = pele (material da pelagem), grupo 1 = pelos (material com alfa).
 * @param lod 0..2 (resolução da superfície)
 */
export function buildHorseGeometry(coat: Coat, shape: Shape, lod: number, boneIndex: (n: string) => number): THREE.BufferGeometry {
  const P = anatomy(shape);
  const key = `${shape.heavy ? 'h' : 'n'}${lod}`;
  let surf = surfCache.get(key);
  if (!surf) {
    surf = surfaceNets(P, LOD_H[lod]);
    surfCache.set(key, surf);
  }
  let skin = skinCache.get(key);
  const nV = surf.pos.length / 3;
  if (!skin) {
    const si = new Uint16Array(nV * 4), sw = new Float32Array(nV * 4);
    for (let v = 0; v < nV; v++) {
      const [bi, bw] = skinFor(P, boneIndex, surf.pos[v * 3], surf.pos[v * 3 + 1], surf.pos[v * 3 + 2]);
      si.set(bi, v * 4);
      sw.set(bw, v * 4);
    }
    skin = { si, sw };
    skinCache.set(key, skin);
  }
  const hair = buildHair(P, boneIndex, coat, shape, lod);
  const nH = hair.pos.length / 3;
  const N = nV + nH;
  const pos = new Float32Array(N * 3), nrm = new Float32Array(N * 3), col = new Float32Array(N * 3), uv = new Float32Array(N * 2);
  const si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
  pos.set(surf.pos);
  nrm.set(surf.nrm);
  si.set(skin.si);
  sw.set(skin.sw);
  const lin = new THREE.Color();
  for (let v = 0; v < nV; v++) {
    const c = coatColor(coat, surf.pos[v * 3], surf.pos[v * 3 + 1], surf.pos[v * 3 + 2], surf.nrm[v * 3], surf.nrm[v * 3 + 1], surf.nrm[v * 3 + 2], shape.heavy);
    lin.setRGB(Math.min(1, c[0]), Math.min(1, c[1]), Math.min(1, c[2]), THREE.SRGBColorSpace);
    col.set([lin.r, lin.g, lin.b], v * 3);
  }
  pos.set(hair.pos, nV * 3);
  nrm.set(hair.nrm, nV * 3);
  uv.set(hair.uv, nV * 2);
  si.set(hair.si, nV * 4);
  sw.set(hair.sw, nV * 4);
  for (let v = 0; v < nH; v++) {
    lin.setRGB(hair.col[v * 3], hair.col[v * 3 + 1], hair.col[v * 3 + 2], THREE.SRGBColorSpace);
    col.set([lin.r, lin.g, lin.b], (nV + v) * 3);
  }
  const idx = surf.idx.concat(hair.idx.map((i) => i + nV));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.addGroup(0, surf.idx.length, 0);
  g.addGroup(surf.idx.length, hair.idx.length, 1);
  g.computeBoundingSphere();
  return g;
}

/** distância implícita (para ajustar arreios à superfície) */
export function horseField(shape: Shape) {
  const P = anatomy(shape);
  return (x: number, y: number, z: number) => field(P, x, y, z);
}
