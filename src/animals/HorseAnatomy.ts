import * as THREE from 'three';
import { replaceChunk } from '../render/GlobalUniforms';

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
  /** subtração suave (sulcos e depressões) */
  sub?: boolean;
  // pré-calculados
  min: Vec;
  max: Vec;
  ca: number;
  sa: number;
}

const ell = (c: Vec, r: Vec, bone: string, k = 0.06, pitch = 0): Prim => ({ kind: 0, a: c, b: c, r, pitch, k, bone, min: [0, 0, 0], max: [0, 0, 0], ca: Math.cos(pitch), sa: Math.sin(pitch) });
const cone = (a: Vec, b: Vec, ra: number, rb: number, bone: string, k = 0.04, sx = 1): Prim => ({ kind: 1, a, b, r: [ra, rb, sx], pitch: 0, k, bone, min: [0, 0, 0], max: [0, 0, 0], ca: 1, sa: 0 });
/** sulco: primitiva subtraída com suavização (não participa do skinning) */
const groove = (p: Prim): Prim => ((p.sub = true), p);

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
    ell([0, 1.23, 0.04], [0.29 * W, 0.35, 0.6], 'body', 0.08),
    ell([0, 1.2, 0.5], [0.25 * W, 0.33, 0.27], 'chest', 0.1),
    ell([0, 1.45, 0.38], [0.09 * W, 0.15, 0.3], 'chest', 0.1, -0.2),
    ell([0, 1.41, -0.18], [0.19 * W, 0.17, 0.52], 'body', 0.1),
    ell([0, 1.0, 0.04], [0.26 * W, 0.24, 0.42], 'body', 0.12, 0.12),
    ell([0, 1.3, -0.6], [0.27 * W, 0.28, 0.33], 'hips', 0.08),
    cone([0, 1.43, -0.84], [0, 1.3, -0.97], 0.06, 0.04, 'tail1', 0.07),
  ];
  for (const sd of [1, -1]) {
    // espádua (escápula inclinada da cernelha à ponta do ombro) e peitoral
    P.push(ell([sd * 0.15 * W, 1.24, 0.55], [0.1, 0.27, 0.15], 'chest', 0.05, 0.45));
    P.push(ell([sd * 0.09 * W, 1.0, 0.68], [0.1, 0.15, 0.1], 'chest', 0.05));
    // ponta do ombro e massa do tríceps atrás do cotovelo
    P.push(ell([sd * 0.17 * W, 1.13, 0.72], [0.065, 0.075, 0.07], 'chest', 0.035));
    P.push(ell([sd * 0.15 * W, 1.06, 0.46], [0.1, 0.14, 0.13], 'chest', 0.04, -0.25));
    // nádegas e coxa
    P.push(ell([sd * 0.15 * W, 1.16, -0.7], [0.14 * W, 0.27, 0.25], 'hips', 0.06));
    // ponta do quadril (tuberosidade coxal) e glúteo
    P.push(ell([sd * 0.19 * W, 1.4, -0.4], [0.05, 0.045, 0.06], 'hips', 0.06));
    // costelas: relevo discreto no barril
    for (let r = 0; r < 4; r++) P.push(ell([sd * 0.235 * W, 1.12 + r * 0.015, 0.2 - r * 0.13], [0.04, 0.2, 0.035], 'body', 0.06, -0.15));
    // fossa do flanco à frente do quadril, sulco entre bíceps femoral e semitendinoso,
    // sulco entre espádua e pescoço, sulco jugular
    P.push(groove(ell([sd * 0.31 * W, 1.32, -0.3], [0.06, 0.11, 0.12], 'body', 0.08)));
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
  for (const sd of [1, -1]) {
    P.push(ell([sd * 0.085, 1.925, 1.2], [0.028, 0.02, 0.04], 'head', 0.02));
    P.push(groove(ell([sd * 0.08, 1.97, 1.14], [0.03, 0.022, 0.03], 'head', 0.025)));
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
    P.push(ell([x, 0.53, -0.76], [0.042 * Lg, 0.06, 0.055 * Lg], pre + 'L', 0.04));
    P.push(cone([x, 0.6, -0.8], [x, 0.5, -0.79], 0.028 * Lg, 0.026 * Lg, pre + 'L', 0.035));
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
  let subs = false;
  for (const p of list) {
    if (x < p.min[0] || y < p.min[1] || z < p.min[2] || x > p.max[0] || y > p.max[1] || z > p.max[2]) continue;
    if (p.sub) subs = true;
    else d = smin(d, primDist(p, x, y, z), p.k);
  }
  if (subs)
    for (const p of list) {
      if (!p.sub || x < p.min[0] || y < p.min[1] || z < p.min[2] || x > p.max[0] || y > p.max[1] || z > p.max[2]) continue;
      d = -smin(-d, primDist(p, x, y, z), p.k);
    }
  // sola dos cascos plana
  return Math.max(d, -y);
}

// ------------------------------------------------------------------ Surface Nets
interface Surf {
  pos: Float32Array;
  nrm: Float32Array;
  idx: number[];
  /** oclusão de ambiente por vértice (dobras, sulcos, entre as patas) */
  ao?: Float32Array;
}

/** oclusão: amostra o campo ao longo da normal e em direções inclinadas (cavidades escurecem) */
function ambientOcclusion(P: Prim[], s: Surf) {
  const n = s.pos.length / 3;
  const ao = new Float32Array(n);
  const R = [0.025, 0.06, 0.12, 0.22];
  for (let v = 0; v < n; v++) {
    const x = s.pos[v * 3], y = s.pos[v * 3 + 1], z = s.pos[v * 3 + 2];
    const nx = s.nrm[v * 3], ny = s.nrm[v * 3 + 1], nz = s.nrm[v * 3 + 2];
    let occ = 0;
    for (let i = 0; i < R.length; i++) {
      const r = R[i];
      const d = field(P, x + nx * r, y + ny * r, z + nz * r);
      occ += (Math.max(0, r - d) / r) * (1 / (i + 1));
    }
    // chão: a parte de baixo do ventre e das patas recebe menos luz do céu
    ao[v] = Math.max(0, 1 - occ * 0.75) * (0.82 + 0.18 * Math.min(1, Math.max(0, ny * 0.5 + 0.5)));
  }
  return ao;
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
    const d = p.sub ? Infinity : primDist(p, x, y, z);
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
  const nv = vnoise(x * 4, y * 4, z * 4) * 0.16 + vnoise(x * 13, y * 13, z * 13) * 0.08 + vnoise(x * 40, y * 40, z * 40) * 0.04;
  const counter = 0.9 + 0.14 * ss(1.35, 0.9, y) * (ny < 0 ? 1 : 0.6) - 0.05 * ss(1.3, 1.6, y);
  const v = counter * (0.94 + nv);
  let c: Vec = [coat.body[0] * v, coat.body[1] * v, coat.body[2] * v];
  if (coat.dapple) {
    const d = vnoise(x * 14 + 3, y * 14, z * 14);
    const d2 = vnoise(x * 34 + 7, y * 34, z * 34);
    c = mix(c, [0.8, 0.79, 0.76], (ss(0.5, 0.62, d) * 0.22 + ss(0.55, 0.7, d2) * 0.14) * ss(0.6, 1.0, y));
  }
  // sabugo da cauda coberto de pelos (mesma cor da cauda)
  c = mix(c, coat.dark, ss(-0.84, -0.9, z) * ss(1.2, 1.3, y) * 0.92);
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
/**
 * Textura alfa de pelos longos (crina e cauda), gerada em canvas de forma determinística: mechas
 * agrupadas com fios finos ondulados, comprimentos variados (pontas desfiadas), afinando na ponta.
 * Repete na horizontal (u ao longo da crista).
 */
export function hairTexture() {
  if (HAIR_TEX) return HAIR_TEX;
  const W = 256, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.lineCap = 'round';
  // fios individuais finos agrupados em mechas frouxas; comprimentos independentes, de modo que
  // a cobertura diminui da raiz (opaca) para as pontas (fios esparsos)
  const clumps = 40;
  for (let c = 0; c < clumps; c++) {
    const cx = rnd() * W;
    const clen = 0.4 + rnd() * 0.32;
    const sway = (rnd() - 0.5) * 18;
    const nS = 14 + Math.floor(rnd() * 10);
    for (let i = 0; i < nS; i++) {
      const off = (rnd() - 0.5) * 14;
      const len = H * Math.min(1, clen * (0.6 + rnd() * 0.75));
      const l = 110 + rnd() * 145;
      const steps = 12;
      const wid = 0.6 + rnd() * 0.7;
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const X = (t: number) => {
          const x = cx + off * (0.5 + 1.2 * t) + sway * Math.sin(t * Math.PI * 0.9) + Math.sin(t * 11 + i * 1.3) * 1.5;
          return ((x % W) + W) % W;
        };
        const x0 = X(t0), x1 = X(t1);
        if (Math.abs(x1 - x0) > W / 2) continue;
        ctx.strokeStyle = `rgba(${l},${l},${l},${(0.95 - t0 * 0.25).toFixed(2)})`;
        ctx.lineWidth = wid * (1 - t0 * 0.5);
        ctx.beginPath();
        ctx.moveTo(x0, t0 * len);
        ctx.lineTo(x1, t1 * len);
        ctx.stroke();
      }
    }
  }
  // raiz densa (sem falhas junto à pele)
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.18);
  g.addColorStop(0, 'rgba(150,150,150,1)');
  g.addColorStop(1, 'rgba(150,150,150,0)');
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.18);
  HAIR_TEX = new THREE.CanvasTexture(cv);
  HAIR_TEX.colorSpace = THREE.SRGBColorSpace;
  HAIR_TEX.wrapS = THREE.RepeatWrapping;
  HAIR_TEX.anisotropy = 8;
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
function hairCard(o: HairOut, pts: THREE.Vector3[], widths: number[], side: THREE.Vector3, color: Vec, skin: (p: THREE.Vector3, t: number) => [number[], number[]], uo = 0, us = 0.4) {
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
      o.uv.push(s < 0 ? uo : uo + us, t);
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

/**
 * Folha contínua de pelos: grade de pontos [coluna][linha] (linha 0 = raiz). u ao longo das
 * colunas (repete a textura de mechas), v da raiz à ponta. Sem vãos entre mechas.
 */
function hairSheet(o: HairOut, grid: THREE.Vector3[][], u: number[], color: Vec, skin: (c: number) => [number[], number[]], tone: (c: number, r: number) => number) {
  const base = o.pos.length / 3;
  const nC = grid.length, nR = grid[0].length;
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let c = 0; c < nC; c++) {
    const [bi, bw] = skin(c);
    for (let r = 0; r < nR; r++) {
      const p = grid[c][r];
      tmpA.subVectors(grid[Math.min(nC - 1, c + 1)][r], grid[Math.max(0, c - 1)][r]);
      tmpB.subVectors(grid[c][Math.min(nR - 1, r + 1)], grid[c][Math.max(0, r - 1)]);
      nrm.crossVectors(tmpA, tmpB).normalize();
      o.pos.push(p.x, p.y, p.z);
      o.nrm.push(nrm.x, nrm.y, nrm.z);
      o.uv.push(u[c], r / (nR - 1));
      const k = tone(c, r);
      o.col.push(color[0] * k, color[1] * k, color[2] * k);
      o.si.push(...bi);
      o.sw.push(...bw);
    }
  }
  for (let c = 0; c < nC - 1; c++)
    for (let r = 0; r < nR - 1; r++) {
      const a = base + c * nR + r, b = a + nR;
      o.idx.push(a, b, a + 1, a + 1, b, b + 1);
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
  // ---- crina: camadas contínuas da cernelha à nuca, caindo sobre o lado esquerdo (+x) do
  // pescoço; cada camada mais curta e mais afastada, com ondulação e mechas desencontradas
  const layers = lod === 0 ? 2 : 1;
  const nC = lod === 0 ? 46 : lod === 1 ? 24 : 12, nR = lod === 0 ? 7 : 4;
  const hk = shape.heavy ? 1.22 : 1;
  for (let L = 0; L < layers; L++) {
    const grid: THREE.Vector3[][] = [], us: number[] = [], roots: THREE.Vector3[] = [];
    for (let c = 0; c <= nC; c++) {
      const t = c / nC;
      const cz = 0.5 + t * 0.6, cy = 1.49 + t * 0.42;
      const root = top(L === 0 ? -0.012 : 0.004 * L, cy - 0.12, cz);
      roots.push(root);
      const len = (0.17 + 0.09 * Math.sin(t * Math.PI * 0.85) + 0.05 * (vnoise(t * 7 + L * 3.1, L, 0.5) - 0.5)) * hk * (1 - 0.16 * L) * (t > 0.93 ? 0.6 : 1);
      const col: THREE.Vector3[] = [];
      for (let r = 0; r < nR; r++) {
        const sR = r / (nR - 1);
        const out = (0.016 + 0.012 * L + (0.1 + 0.03 * sR) * Math.sin(sR * Math.PI * 0.5)) * (shape.heavy ? 1.1 : 1);
        const wave = 0.012 * Math.sin(t * 38 + L * 1.7) * sR;
        col.push(new THREE.Vector3(out + wave, root.y + 0.028 * Math.sin(sR * Math.PI) - len * sR * 0.96, root.z - 0.035 * sR + 0.018 * Math.sin(t * 21 + L * 2.3) * sR));
      }
      col[0].set(root.x, root.y, root.z);
      grid.push(col);
      us.push(t * 5.5 + L * 0.31);
    }
    const skins = roots.map((r) => skinAt(r));
    hairSheet(o, grid, us, dark, (c) => skins[c], (c, r) => (0.78 + 0.22 * (r / (nR - 1))) * (0.9 + 0.2 * hash(c, L, 7)) * (1 - 0.06 * (layers - 1 - L)));
  }
  // mechas soltas por cima: larguras, comprimentos e torções variadas (quebram a lâmina)
  const nK = lod === 0 ? 70 : lod === 1 ? 22 : 0;
  for (let i = 0; i < nK; i++) {
    const t = Math.min(0.97, (i + hash(i, 3, 3)) / nK);
    const cz = 0.5 + t * 0.6, cy = 1.49 + t * 0.42;
    const root = top(0.006, cy - 0.12, cz);
    const side = 1;
    const len = (0.16 + 0.1 * Math.sin(t * Math.PI * 0.85)) * hk * (0.7 + hash(i, 1, 1) * 0.55);
    const out = (0.03 + hash(i, 6, 6) * 0.04) * (shape.heavy ? 1.1 : 1);
    const sw = (hash(i, 2, 8) - 0.5) * 0.05;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 5; k++) {
      const sR = k / 5;
      pts.push(new THREE.Vector3(side * (0.008 + (0.1 + out) * Math.sin(sR * Math.PI * 0.5)), root.y + 0.03 * Math.sin(sR * Math.PI) - len * sR * 0.96, root.z - 0.03 * sR + sw * sR * sR));
    }
    pts[0].copy(root);
    const w = (0.035 + hash(i, 4, 4) * 0.04) * (shape.heavy ? 1.15 : 1);
    const sk = skinAt(root);
    const tw = new THREE.Vector3(0, 0.3 + (hash(i, 7, 1) - 0.5) * 0.8, 1).normalize();
    const tone = 0.8 + hash(i, 5, 2) * 0.35;
    hairCard(o, pts, [w * 0.5, w, w * 1.1, w * 0.95, w * 0.7, w * 0.3], tw, [dark[0] * tone, dark[1] * tone, dark[2] * tone], () => sk, hash(i, 8, 8), 0.2 + hash(i, 3, 9) * 0.15);
  }
  // ---- topete sobre a testa
  {
    const r = top(0, 1.9, 1.1);
    const pts = [r, new THREE.Vector3(0, r.y + 0.01, r.z + 0.06), new THREE.Vector3(0.01, r.y - 0.06, r.z + 0.12), new THREE.Vector3(0.015, r.y - 0.14, r.z + 0.16)];
    hairCard(o, pts, [0.06, 0.08, 0.07, 0.04], new THREE.Vector3(1, 0, 0), dark, fixed('head'));
  }
  // ---- cauda: feixe de cartões em leque a partir do sabugo
  const tailPath = (s: number, a: number, spread: number) => {
    const z = -0.86 - 0.28 * Math.sin(s * Math.PI * 0.5) - 0.02 * s;
    const y = 1.47 - s * 0.98;
    return new THREE.Vector3(Math.sin(a) * spread * (0.3 + s), y, z + Math.cos(a) * spread * 0.5 * s);
  };
  const nT = lod === 0 ? 18 : lod === 1 ? 8 : 5;
  for (let i = 0; i < nT; i++) {
    const a = (i / nT) * Math.PI * 2 + hash(i, 4, 1) * 0.4;
    const lenK = 0.86 + hash(i, 2, 9) * 0.18;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 7; k++) pts.push(tailPath((k / 7) * lenK, a, 0.035 + hash(i, 5, 5) * 0.03));
    const side = new THREE.Vector3(Math.cos(a + 0.4), 0, -Math.sin(a + 0.4));
    const ws = [0.08, 0.1, 0.12, 0.13, 0.14, 0.14, 0.12, 0.08].map((w) => w * (shape.heavy ? 1.2 : 1) * (lod === 0 ? 1 : 1.5));
    hairCard(o, pts, ws, side, dark, (_p, t) => [[boneIndex('tail1'), boneIndex('tail2'), 0, 0], [1 - ss(0.1, 0.35, t), ss(0.1, 0.35, t), 0, 0]], hash(i, 8, 3), 0.45);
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
  surf.ao ??= ambientOcclusion(P, surf);
  for (let v = 0; v < nV; v++) {
    const c = coatColor(coat, surf.pos[v * 3], surf.pos[v * 3 + 1], surf.pos[v * 3 + 2], surf.nrm[v * 3], surf.nrm[v * 3 + 1], surf.nrm[v * 3 + 2], shape.heavy);
    const a = 0.35 + 0.65 * surf.ao[v];
    lin.setRGB(Math.min(1, c[0] * a), Math.min(1, c[1] * a), Math.min(1, c[2] * a), THREE.SRGBColorSpace);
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

/**
 * Pelo curto no sombreador da pelagem: fios orientados pela direção natural do pelo (para trás e
 * para baixo no corpo, para baixo nas patas, para o focinho na cabeça), em coordenadas de repouso
 * (acompanham o esqueleto). Variam cor, relevo (normal) e rugosidade — brilho acetinado de pelo
 * escovado. Some suavemente quando os fios ficam menores que o pixel (sem cintilar).
 */
export const COAT_GLSL_VERT_HEAD = 'varying vec3 vRestP;\nvarying vec3 vRestN;\n';
export const COAT_GLSL_VERT = 'vRestP = position; vRestN = normal;\n';
export const COAT_GLSL_FRAG_HEAD = `varying vec3 vRestP;
varying vec3 vRestN;
float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHash(i), cHash(i + vec3(1, 0, 0)), f.x), mix(cHash(i + vec3(0, 1, 0)), cHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(cHash(i + vec3(0, 0, 1)), cHash(i + vec3(1, 0, 1)), f.x), mix(cHash(i + vec3(0, 1, 1)), cHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 coatFlow(vec3 p) {
  vec3 body = normalize(vec3(0.0, -0.3, -1.0));
  vec3 legs = vec3(0.0, -1.0, 0.0);
  vec3 neck = normalize(vec3(0.0, -0.75, -0.65));
  vec3 head = normalize(vec3(0.0, -0.7, 0.7));
  float leg = smoothstep(0.98, 0.8, p.y) * step(0.3, abs(p.z));
  float nk = smoothstep(0.55, 0.75, p.z) * smoothstep(1.25, 1.4, p.y);
  float hd = smoothstep(1.05, 1.12, p.z) * smoothstep(1.4, 1.5, p.y);
  vec3 f = mix(body, legs, leg);
  f = mix(f, neck, nk);
  return normalize(mix(f, head, hd));
}
vec3 perturbCoat(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = normalize(dFdx(surf_pos));
  vec3 vSigmaY = normalize(dFdy(surf_pos));
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
float coatH; float coatFade;
`;
/** cor: fios finos + mechas médias; deve ficar depois de <color_fragment> */
export const COAT_GLSL_COLOR = `{
  // base fixa por região com o eixo t = fluxo do pelo: fios = ruído 3D comprimido em t
  vec3 t = coatFlow(vRestP);
  vec3 a1 = normalize(cross(t, abs(t.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
  vec3 a2 = cross(t, a1);
  vec3 q = vec3(dot(vRestP, a1), dot(vRestP, a2), dot(vRestP, t));
  vec3 fine = q * vec3(420.0, 420.0, 28.0);
  coatFade = 1.0 - smoothstep(0.5, 1.6, length(fwidth(fine.xy)));
  float hf = cNoise(fine) * 0.7 + cNoise(fine * vec3(2.3, 2.3, 1.9) + 3.7) * 0.3;
  vec3 mid = q * vec3(70.0, 70.0, 7.0);
  float mf = 1.0 - smoothstep(0.5, 1.8, length(fwidth(mid.xy)));
  float hm = cNoise(mid);
  coatH = (hf - 0.5) * coatFade + (hm - 0.5) * 0.45 * mf;
  diffuseColor.rgb *= 1.0 + coatH * 0.3;
}
`;
export const COAT_GLSL_NORMAL = `normal = perturbCoat(-vViewPosition, normal, vec2(dFdx(coatH), dFdy(coatH)) * 0.012, faceDirection);
`;
export const COAT_GLSL_ROUGH = `roughnessFactor = clamp(roughnessFactor + coatH * 0.18, 0.3, 1.0);
`;

/** aplica o pelo curto a um material de pelagem já preparado com patchMaterial */
export function patchCoatShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = replaceChunk(shader.vertexShader, '#include <common>', '#include <common>\n' + COAT_GLSL_VERT_HEAD);
  shader.vertexShader = replaceChunk(shader.vertexShader, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + COAT_GLSL_VERT);
  shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\n' + COAT_GLSL_FRAG_HEAD);
  shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <color_fragment>', '#include <color_fragment>\n' + COAT_GLSL_COLOR);
  shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + COAT_GLSL_NORMAL);
  shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + COAT_GLSL_ROUGH);
}
