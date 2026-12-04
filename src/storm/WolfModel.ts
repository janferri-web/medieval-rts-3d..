import * as THREE from 'three';
import { patchMaterial } from '../render/Materials';
import { hairTexture, patchCoatShader } from '../animals/HorseAnatomy';
import { BALANCE } from '../config/balance';
import { loadEmbeddedGltf } from '../units/EmbeddedGltf';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Lobo-cinzento procedural (arco 1): mesma técnica do cavalo aprovado — superfície implícita
 * (elipsoides e cones arredondados com união suave: caixa torácica funda, cintura recolhida, garupa,
 * espáduas, pescoço com colar de pelos, crânio, focinho longo, mandíbula articulada, orelhas eretas,
 * patas finas com carpo e jarrete, cauda espessa) → Surface Nets com vértices projetados e normais
 * do gradiente, oclusão por vértice e pelagem pintada por vértice (sela escura no dorso, flancos
 * castanho-acinzentados, ventre/patas/bochechas creme, máscara escura). Pelos longos (colar, dorso,
 * calças das coxas e cauda) em cartões alfa; pelo curto no sombreador (`patchCoatShader`).
 * Esqueleto com IK das patas no plano sagital (patas plantadas), marchas passo/trote/galope pela
 * velocidade real e poses de alto nível: deitado, vigilante, rosnando, mordida em bote, recuo e morte.
 * Proporções reais: ≈ 0,8 m na cernelha, 1,5 m do focinho à base da cauda.
 */

type Vec = [number, number, number];
interface Prim {
  kind: 0 | 1;
  a: Vec;
  b: Vec;
  r: Vec;
  pitch: number;
  k: number;
  bone: string;
  sub?: boolean;
  min: Vec;
  max: Vec;
  ca: number;
  sa: number;
}
const ell = (c: Vec, r: Vec, bone: string, k = 0.03, pitch = 0): Prim => ({ kind: 0, a: c, b: c, r, pitch, k, bone, min: [0, 0, 0], max: [0, 0, 0], ca: Math.cos(pitch), sa: Math.sin(pitch) });
const cone = (a: Vec, b: Vec, ra: number, rb: number, bone: string, k = 0.02, sx = 1): Prim => ({ kind: 1, a, b, r: [ra, rb, sx], pitch: 0, k, bone, min: [0, 0, 0], max: [0, 0, 0], ca: 1, sa: 0 });
const groove = (p: Prim): Prim => ((p.sub = true), p);

// ------------------------------------------------------------------ esqueleto (frente = +z, x = esquerda)
export const BONE_DEF: [string, string | null, Vec][] = [
  ['root', null, [0, 0, 0]],
  ['body', 'root', [0, 0.58, 0]],
  ['chest', 'body', [0, 0.04, 0.3]],
  ['neck', 'chest', [0, 0.06, 0.12]],
  ['head', 'neck', [0, 0.12, 0.2]],
  ['jaw', 'head', [0, -0.05, 0.03]],
  ['earL', 'head', [0.045, 0.06, -0.02]],
  ['earR', 'head', [-0.045, 0.06, -0.02]],
  ['flU', 'chest', [0.085, -0.1, 0.04]],
  ['flM', 'flU', [0, -0.16, -0.05]],
  ['flL', 'flM', [0, -0.23, 0.06]],
  ['frU', 'chest', [-0.085, -0.1, 0.04]],
  ['frM', 'frU', [0, -0.16, -0.05]],
  ['frL', 'frM', [0, -0.23, 0.06]],
  ['hips', 'body', [0, 0.04, -0.32]],
  ['tail1', 'hips', [0, 0.0, -0.14]],
  ['tail2', 'tail1', [0, -0.1, -0.14]],
  ['tail3', 'tail2', [0, -0.12, -0.12]],
  ['hlU', 'hips', [0.085, -0.12, -0.02]],
  ['hlM', 'hlU', [0, -0.16, 0.1]],
  ['hlL', 'hlM', [0, -0.17, -0.2]],
  ['hrU', 'hips', [-0.085, -0.12, -0.02]],
  ['hrM', 'hrU', [0, -0.16, 0.1]],
  ['hrL', 'hrM', [0, -0.17, -0.2]],
];
const BI = new Map(BONE_DEF.map((b, i) => [b[0], i]));
const ABS = new Map<string, THREE.Vector3>();
for (const [n, p, o] of BONE_DEF) ABS.set(n, (p ? ABS.get(p)!.clone() : new THREE.Vector3()).add(new THREE.Vector3(...o)));
const PAW: Record<string, THREE.Vector3> = {
  fl: new THREE.Vector3(0.085, 0, 0.385), fr: new THREE.Vector3(-0.085, 0, 0.385),
  hl: new THREE.Vector3(0.085, 0, -0.395), hr: new THREE.Vector3(-0.085, 0, -0.395),
};

function anatomy(): Prim[] {
  const P: Prim[] = [
    // tronco: caixa torácica funda, cintura recolhida, garupa
    ell([0, 0.6, 0.14], [0.115, 0.165, 0.25], 'body', 0.05),
    ell([0, 0.55, 0.3], [0.1, 0.17, 0.13], 'chest', 0.05),
    ell([0, 0.7, 0.24], [0.07, 0.07, 0.2], 'chest', 0.05, -0.15),
    ell([0, 0.62, -0.12], [0.085, 0.105, 0.2], 'body', 0.06, 0.1),
    ell([0, 0.63, -0.32], [0.1, 0.11, 0.14], 'hips', 0.05),
    // colar de pelos (juba curta do pescoço e peito)
    ell([0, 0.68, 0.43], [0.11, 0.13, 0.12], 'neck', 0.06, -0.3),
    ell([0, 0.55, 0.42], [0.08, 0.1, 0.08], 'chest', 0.05),
    cone([0, 0.66, 0.4], [0, 0.78, 0.58], 0.095, 0.07, 'neck', 0.05, 0.9),
    // cabeça: crânio largo, bochechas, focinho longo, mandíbula, nariz
    ell([0, 0.815, 0.635], [0.072, 0.066, 0.085], 'head', 0.03),
    ell([0, 0.85, 0.6], [0.05, 0.035, 0.06], 'head', 0.03),
    cone([0, 0.81, 0.68], [0, 0.79, 0.86], 0.043, 0.026, 'head', 0.03, 0.95),
    cone([0, 0.75, 0.66], [0, 0.755, 0.83], 0.034, 0.02, 'jaw', 0.02),
    ell([0, 0.795, 0.868], [0.022, 0.018, 0.02], 'head', 0.012),
  ];
  for (const sd of [1, -1]) {
    // bochechas e arcadas
    P.push(ell([sd * 0.05, 0.785, 0.655], [0.042, 0.048, 0.06], 'head', 0.02));
    P.push(ell([sd * 0.04, 0.835, 0.68], [0.022, 0.016, 0.03], 'head', 0.015));
    P.push(groove(ell([sd * 0.046, 0.826, 0.712], [0.012, 0.01, 0.014], 'head', 0.012)));
    // orelhas eretas, triangulares
    P.push(cone([sd * 0.045, 0.87, 0.61], [sd * 0.058, 0.95, 0.598], 0.028, 0.006, sd > 0 ? 'earL' : 'earR', 0.012, 0.5));
    // espáduas e garupa laterais
    P.push(ell([sd * 0.075, 0.63, 0.32], [0.045, 0.12, 0.08], 'chest', 0.03, 0.45));
    P.push(ell([sd * 0.07, 0.58, -0.32], [0.06, 0.12, 0.1], 'hips', 0.04, 0.3));
    // patas dianteiras
    const x = sd * 0.085;
    const pf = sd > 0 ? 'fl' : 'fr';
    P.push(ell([x, 0.46, 0.32], [0.045, 0.09, 0.058], pf + 'U', 0.03, -0.2));
    P.push(cone([x, 0.37, 0.3], [x, 0.14, 0.35], 0.036, 0.022, pf + 'M', 0.02, 0.85));
    P.push(ell([x, 0.13, 0.352], [0.022, 0.026, 0.022], pf + 'L', 0.012));
    P.push(cone([x, 0.12, 0.355], [x, 0.03, 0.378], 0.019, 0.018, pf + 'L', 0.012, 0.9));
    P.push(ell([x, 0.024, 0.392], [0.027, 0.024, 0.04], pf + 'L', 0.012));
    // patas traseiras: coxa musculosa, perna, jarrete, metatarso
    const ph = sd > 0 ? 'hl' : 'hr';
    P.push(ell([sd * 0.08, 0.5, -0.32], [0.055, 0.12, 0.085], ph + 'U', 0.04, 0.35));
    P.push(cone([x, 0.36, -0.26], [x, 0.18, -0.44], 0.044, 0.024, ph + 'M', 0.025, 0.85));
    P.push(ell([x, 0.17, -0.445], [0.02, 0.026, 0.026], ph + 'L', 0.012));
    P.push(cone([x, 0.17, -0.44], [x, 0.03, -0.41], 0.019, 0.017, ph + 'L', 0.012, 0.9));
    P.push(ell([x, 0.024, -0.398], [0.026, 0.024, 0.038], ph + 'L', 0.012));
  }
  // cauda espessa (o volume principal vem dos cartões de pelo)
  P.push(cone([0, 0.64, -0.44], [0, 0.53, -0.6], 0.045, 0.058, 'tail1', 0.03));
  P.push(cone([0, 0.53, -0.6], [0, 0.41, -0.72], 0.058, 0.045, 'tail2', 0.025));
  P.push(cone([0, 0.41, -0.72], [0, 0.3, -0.8], 0.045, 0.014, 'tail3', 0.02));
  for (const p of P) {
    if (p.kind === 0) {
      const m = Math.max(p.r[0], p.r[1], p.r[2]);
      p.min = [p.a[0] - p.r[0], p.a[1] - m, p.a[2] - m];
      p.max = [p.a[0] + p.r[0], p.a[1] + m, p.a[2] + m];
    } else {
      const m = Math.max(p.r[0], p.r[1]);
      p.min = [Math.min(p.a[0], p.b[0]) - m, Math.min(p.a[1], p.b[1]) - m, Math.min(p.a[2], p.b[2]) - m];
      p.max = [Math.max(p.a[0], p.b[0]) + m, Math.max(p.a[1], p.b[1]) + m, Math.max(p.a[2], p.b[2]) + m];
    }
    for (let i = 0; i < 3; i++) {
      p.min[i] -= p.k + 0.02;
      p.max[i] += p.k + 0.02;
    }
  }
  return P;
}

function primDist(p: Prim, x: number, y: number, z: number): number {
  if (p.kind === 0) {
    let qy = y - p.a[1], qz = z - p.a[2];
    const qx = x - p.a[0];
    if (p.pitch) {
      const ny = qy * p.ca - qz * p.sa, nz = qy * p.sa + qz * p.ca;
      qy = ny;
      qz = nz;
    }
    const k0 = Math.hypot(qx / p.r[0], qy / p.r[1], qz / p.r[2]);
    const k1 = Math.hypot(qx / (p.r[0] * p.r[0]), qy / (p.r[1] * p.r[1]), qz / (p.r[2] * p.r[2]));
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(p.r[0], p.r[1], p.r[2]);
  }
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
function field(P: Prim[], x: number, y: number, z: number): number {
  let d = 1;
  let subs = false;
  for (const p of P) {
    if (x < p.min[0] || y < p.min[1] || z < p.min[2] || x > p.max[0] || y > p.max[1] || z > p.max[2]) continue;
    if (p.sub) subs = true;
    else d = smin(d, primDist(p, x, y, z), p.k);
  }
  if (subs)
    for (const p of P) {
      if (!p.sub || x < p.min[0] || y < p.min[1] || z < p.min[2] || x > p.max[0] || y > p.max[1] || z > p.max[2]) continue;
      d = -smin(-d, primDist(p, x, y, z), p.k);
    }
  return Math.max(d, -y);
}

// ------------------------------------------------------------------ Surface Nets
interface Surf {
  pos: Float32Array;
  nrm: Float32Array;
  idx: number[];
}
function surfaceNets(P: Prim[], h: number): Surf {
  const x0 = -0.2, y0 = -0.02, z0 = -0.88;
  const nx = Math.ceil(0.4 / h) + 1, ny = Math.ceil(1.02 / h) + 1, nz = Math.ceil(1.84 / h) + 1;
  const F = new Float32Array(nx * ny * nz);
  const I = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[I(i, j, k)] = field(P, x0 + i * h, y0 + j * h, z0 + k * h);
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
        if (v0 !== F[I(i + 1, j, k)] < 0) quad(cellV[C(i, j - 1, k - 1)], cellV[C(i, j, k - 1)], cellV[C(i, j, k)], cellV[C(i, j - 1, k)], !v0);
        if (v0 !== F[I(i, j + 1, k)] < 0) quad(cellV[C(i - 1, j, k - 1)], cellV[C(i - 1, j, k)], cellV[C(i, j, k)], cellV[C(i, j, k - 1)], !v0);
        if (v0 !== F[I(i, j, k + 1)] < 0) quad(cellV[C(i - 1, j - 1, k)], cellV[C(i, j - 1, k)], cellV[C(i, j, k)], cellV[C(i - 1, j, k)], !v0);
      }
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

function skinFor(P: Prim[], x: number, y: number, z: number): [number[], number[]] {
  const acc = new Map<string, number>();
  let dmin = Infinity;
  const ds = P.map((p) => {
    const d = p.sub ? Infinity : primDist(p, x, y, z);
    if (d < dmin) dmin = d;
    return d;
  });
  const tau = 0.016;
  P.forEach((p, i) => {
    const dd = ds[i] - dmin;
    if (dd > 0.05) return;
    acc.set(p.bone, (acc.get(p.bone) ?? 0) + Math.exp(-dd / tau));
  });
  const list = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = list.reduce((a, b) => a + b[1], 0);
  const bi = [0, 0, 0, 0], bw = [0, 0, 0, 0];
  list.forEach(([n, w], i) => {
    bi[i] = BI.get(n) ?? 0;
    bw[i] = w / sum;
  });
  return [bi, bw];
}

function ambientOcclusion(P: Prim[], s: Surf) {
  const n = s.pos.length / 3;
  const ao = new Float32Array(n);
  const R = [0.012, 0.03, 0.06, 0.11];
  for (let v = 0; v < n; v++) {
    const x = s.pos[v * 3], y = s.pos[v * 3 + 1], z = s.pos[v * 3 + 2];
    const nx = s.nrm[v * 3], ny = s.nrm[v * 3 + 1], nz = s.nrm[v * 3 + 2];
    let occ = 0;
    for (let i = 0; i < R.length; i++) {
      const r = R[i];
      occ += (Math.max(0, r - field(P, x + nx * r, y + ny * r, z + nz * r)) / r) * (1 / (i + 1));
    }
    ao[v] = Math.max(0, 1 - occ * 0.7) * (0.8 + 0.2 * Math.min(1, Math.max(0, ny * 0.5 + 0.5)));
  }
  return ao;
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
/** pelagens: cinzento clássico, mais escuro e mais claro (variação por indivíduo) */
export const WOLF_COATS: { saddle: Vec; flank: Vec; pale: Vec; tip: Vec }[] = [
  { saddle: [0.22, 0.2, 0.18], flank: [0.5, 0.44, 0.36], pale: [0.82, 0.78, 0.7], tip: [0.1, 0.09, 0.08] },
  { saddle: [0.15, 0.14, 0.13], flank: [0.36, 0.33, 0.3], pale: [0.66, 0.62, 0.56], tip: [0.07, 0.06, 0.06] },
  { saddle: [0.34, 0.31, 0.28], flank: [0.6, 0.55, 0.47], pale: [0.88, 0.85, 0.78], tip: [0.16, 0.14, 0.12] },
];
type Coat = (typeof WOLF_COATS)[number];
const mix = (a: Vec, b: Vec, k: number): Vec => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function coatColor(c: Coat, x: number, y: number, z: number, ny: number): Vec {
  const nv = vnoise(x * 9, y * 9, z * 9) * 0.18 + vnoise(x * 30, y * 30, z * 30) * 0.1;
  // ventre, peito, interior das patas e bochechas claros; flancos castanho-acinzentados; sela escura
  let col = mix(c.pale, c.flank, ss(0.42, 0.56, y + nv * 0.08) * (ny > -0.4 ? 1 : 0.3));
  const saddle = ss(0.62, 0.7, y + nv * 0.06) * ss(-0.5, -0.2, z) * ss(0.52, 0.3, z) * (ny > 0.2 ? 1 : 0.5);
  col = mix(col, c.saddle, saddle * 0.85);
  // pelos de guarda com pontas pretas salpicadas no dorso
  col = mix(col, c.tip, ss(0.55, 0.75, vnoise(x * 60, y * 60, z * 60)) * saddle * 0.5);
  // patas: creme com risca escura na frente das dianteiras
  if (y < 0.42 && Math.abs(x) > 0.05) col = mix(col, mix(c.pale, c.flank, 0.6), ss(0.42, 0.2, y) * 0.7);
  // cabeça: máscara clara nas bochechas e focinho, testa e dorso do focinho mais escuros
  if (z > 0.55 && y > 0.7) {
    col = mix(col, c.pale, ss(0.82, 0.76, y) * 0.8);
    col = mix(col, c.saddle, ss(0.82, 0.86, y) * ss(0.6, 0.7, z) * 0.6);
    // nariz e lábios pretos
    if (z > 0.85 || (y < 0.765 && z > 0.7 && Math.abs(x) > 0.015)) col = mix(col, [0.04, 0.035, 0.03], z > 0.85 ? 1 : 0.6);
    // olhos âmbar com pupila escura
    for (const s of [1, -1]) {
      const ed = Math.hypot(x - s * 0.047, y - 0.828, z - 0.715);
      if (ed < 0.012) col = ed < 0.0045 ? [0.03, 0.02, 0.01] : [0.72, 0.5, 0.12];
      else if (ed < 0.018) col = mix(col, [0.05, 0.04, 0.03], 0.85);
    }
  }
  // ponta das orelhas e da cauda escuras
  if (y > 0.9) col = mix(col, c.tip, 0.6);
  if (z < -0.7) col = mix(col, c.tip, ss(-0.7, -0.78, z));
  return col;
}

// ------------------------------------------------------------------ pelos longos (cartões)
interface Cards {
  pos: number[];
  nrm: number[];
  uv: number[];
  col: number[];
  si: number[];
  sw: number[];
  idx: number[];
}
/** cartão de pelos ancorado em `p`, crescendo em `dir`, largura ao longo de `side` */
function card(o: Cards, p: Vec, dir: Vec, side: Vec, len: number, w: number, bone: string, color: Vec, u0: number) {
  const b = o.pos.length / 3;
  const n = new THREE.Vector3(...dir).cross(new THREE.Vector3(...side)).normalize();
  const segs = 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    // pelos caem levemente (gravidade) ao longo do comprimento
    const cx = p[0] + dir[0] * len * t, cy = p[1] + dir[1] * len * t - 0.25 * len * t * t, cz = p[2] + dir[2] * len * t;
    const ww = w * (1 - 0.35 * t);
    for (const s of [-1, 1]) {
      o.pos.push(cx + side[0] * ww * s * 0.5, cy + side[1] * ww * s * 0.5, cz + side[2] * ww * s * 0.5);
      o.nrm.push(n.x * 0.4, 0.8, n.z * 0.4);
      o.uv.push(u0 + (s > 0 ? 0.25 : 0), 1 - t);
      const k = 0.75 + 0.25 * (1 - t);
      o.col.push(color[0] * k, color[1] * k, color[2] * k);
      o.si.push(BI.get(bone) ?? 0, 0, 0, 0);
      o.sw.push(1, 0, 0, 0);
    }
  }
  for (let i = 0; i < segs; i++) {
    const a = b + i * 2;
    o.idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
}
function buildFur(c: Coat, lod: number): Cards {
  const o: Cards = { pos: [], nrm: [], uv: [], col: [], si: [], sw: [], idx: [] };
  if (lod > 1) return o;
  const step = lod === 0 ? 1 : 2;
  // colar do pescoço: anel de cartões para trás e para baixo
  for (let i = 3; i < 11; i += step * 2) {
    const a = (i / 13) * Math.PI * 1.6 - Math.PI * 0.8;
    const p: Vec = [Math.sin(a) * 0.1, 0.68 + Math.cos(a) * 0.11, 0.48];
    card(o, p, [Math.sin(a) * 0.18, Math.cos(a) * 0.2 - 0.25, -0.95], [Math.cos(a), -Math.sin(a), 0], 0.1, 0.07, 'neck', mix(c.flank, c.saddle, Math.max(0, Math.cos(a)) * 0.6), (i % 4) * 0.25);
  }
  // crista do dorso
  for (let i = 0; i < 10; i += step) {
    const z = 0.36 - i * 0.075;
    card(o, [0, 0.74 - Math.abs(z - 0.05) * 0.12, z], [0, 0.25, -0.97], [1, 0, 0], 0.09, 0.08, z > 0.1 ? 'chest' : z > -0.2 ? 'body' : 'hips', c.saddle, (i % 4) * 0.25);
  }
  // calças das coxas
  for (const sd of [1, -1])
    for (let i = 0; i < 4; i += step) card(o, [sd * 0.1, 0.52 - i * 0.04, -0.38], [sd * 0.2, -0.5, -0.84], [0, 0.4, 0.2], 0.08, 0.07, sd > 0 ? 'hlU' : 'hrU', c.flank, (i % 4) * 0.25);
  // cauda espessa: cartões cruzados ao longo dos três ossos
  const tail: [Vec, string][] = [[[0, 0.62, -0.47], 'tail1'], [[0, 0.56, -0.57], 'tail1'], [[0, 0.49, -0.64], 'tail2'], [[0, 0.43, -0.71], 'tail2'], [[0, 0.36, -0.77], 'tail3']];
  tail.forEach(([p, bone], i) => {
    for (let k = 0; k < 4; k += lod === 0 ? 1 : 2) {
      const a = (k / 4) * Math.PI;
      card(o, p, [0, -0.72, -0.7], [Math.cos(a), 0, Math.sin(a) * 0.4], 0.13, 0.11, bone, i > 3 ? c.tip : mix(c.flank, c.saddle, 0.4), ((i + k) % 4) * 0.25);
    }
  });
  return o;
}

const LOD_H = [0.011, 0.018, 0.03];
const geoCache = new Map<string, THREE.BufferGeometry>();
let PRIMS: Prim[] | null = null;
const surfCache = new Map<number, { s: Surf; ao: Float32Array; si: Uint16Array; sw: Float32Array }>();

export function wolfGeometry(coatIdx: number, lod: number) {
  const key = `${coatIdx}:${lod}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const P = (PRIMS ??= anatomy());
  let S = surfCache.get(lod);
  if (!S) {
    const s = surfaceNets(P, LOD_H[lod]);
    const n = s.pos.length / 3;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) {
      const [bi, bw] = skinFor(P, s.pos[v * 3], s.pos[v * 3 + 1], s.pos[v * 3 + 2]);
      si.set(bi, v * 4);
      sw.set(bw, v * 4);
    }
    S = { s, ao: ambientOcclusion(P, s), si, sw };
    surfCache.set(lod, S);
  }
  const coat = WOLF_COATS[coatIdx % WOLF_COATS.length];
  const fur = buildFur(coat, lod);
  const nV = S.s.pos.length / 3, nH = fur.pos.length / 3, N = nV + nH;
  const pos = new Float32Array(N * 3), nrm = new Float32Array(N * 3), col = new Float32Array(N * 3), uv = new Float32Array(N * 2);
  const si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
  pos.set(S.s.pos);
  nrm.set(S.s.nrm);
  si.set(S.si);
  sw.set(S.sw);
  const lin = new THREE.Color();
  for (let v = 0; v < nV; v++) {
    const c = coatColor(coat, S.s.pos[v * 3], S.s.pos[v * 3 + 1], S.s.pos[v * 3 + 2], S.s.nrm[v * 3 + 1]);
    const a = 0.35 + 0.65 * S.ao[v];
    lin.setRGB(c[0] * a, c[1] * a, c[2] * a, THREE.SRGBColorSpace);
    col.set([lin.r, lin.g, lin.b], v * 3);
  }
  pos.set(fur.pos, nV * 3);
  nrm.set(fur.nrm, nV * 3);
  uv.set(fur.uv, nV * 2);
  si.set(fur.si, nV * 4);
  sw.set(fur.sw, nV * 4);
  for (let v = 0; v < nH; v++) {
    lin.setRGB(fur.col[v * 3], fur.col[v * 3 + 1], fur.col[v * 3 + 2], THREE.SRGBColorSpace);
    col.set([lin.r, lin.g, lin.b], (nV + v) * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(S.s.idx.concat(fur.idx.map((i) => i + nV)));
  g.addGroup(0, S.s.idx.length, 0);
  g.addGroup(S.s.idx.length, fur.idx.length, 1);
  g.computeBoundingSphere();
  geoCache.set(key, g);
  return g;
}

let MATS: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] | null = null;
function wolfMats() {
  if (MATS) return MATS;
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
  patchMaterial(coat, {}, patchCoatShader, 'coat-v1');
  const hair = new THREE.MeshStandardMaterial({ vertexColors: true, map: hairTexture(), alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.75 });
  patchMaterial(hair, { alphaMipFix: true });
  MATS = [coat, hair];
  return MATS;
}

// ------------------------------------------------------------------ modelo importado (Meshy → esqueleto do jogo)
interface WolfModelData {
  lods: THREE.BufferGeometry[];
  ibm: THREE.Matrix4[];
  offsets: Map<string, THREE.Vector3>;
  restQ: Map<string, THREE.Quaternion>;
  mats: THREE.MeshStandardMaterial[];
}
let MODEL: WolfModelData | null = null;
/** tons por indivíduo (cinzento, mais escuro, mais claro) sobre a mesma textura */
const MODEL_TINTS: Vec[] = [[1, 1, 1], [0.78, 0.77, 0.8], [1.1, 1.06, 1.0]];
/**
 * Lobo realista importado (`scripts/characters/importWolf.ts`): 3 LODs ligados ao esqueleto do lobo
 * procedural na pose ajustada ao modelo; sem ele, os lobos usam a malha procedural.
 */
export async function loadWolfModel(id: string, anisotropy: number) {
  const base = import.meta.env.BASE_URL;
  const tl = new THREE.TextureLoader();
  const [gltf, alb, orm, nrm] = await Promise.all([
    loadEmbeddedGltf(new GLTFLoader(), `${base}wolves/${id}.gltf.json`),
    tl.loadAsync(`${base}wolves/${id}_albedo.webp`),
    tl.loadAsync(`${base}wolves/${id}_orm.webp`),
    tl.loadAsync(`${base}wolves/${id}_normal.webp`),
  ]);
  for (const t of [alb, orm, nrm]) {
    t.flipY = false;
    t.anisotropy = anisotropy;
  }
  alb.colorSpace = THREE.SRGBColorSpace;
  const mats = MODEL_TINTS.map((c) =>
    patchMaterial(
      new THREE.MeshStandardMaterial({ map: alb, color: new THREE.Color(...c), normalMap: nrm, normalScale: new THREE.Vector2(1, -1), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, side: THREE.DoubleSide }),
      {},
    ) as THREE.MeshStandardMaterial,
  );
  const offsets = new Map<string, THREE.Vector3>();
  let restQ = new Map<string, THREE.Quaternion>();
  const meshes: THREE.SkinnedMesh[] = [];
  gltf.scene.traverse((o) => {
    if ((o as THREE.Bone).isBone) offsets.set(o.name, o.position.clone());
    if (o.userData?.restQ) restQ = new Map(Object.entries(o.userData.restQ as Record<string, number[]>).map(([k, q]) => [k, new THREE.Quaternion().fromArray(q)]));
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  // a quantização das posições é por malha: as inversas de ligação de cada LOD levam ao espaço do LOD0
  const order = (m: THREE.SkinnedMesh) => BONE_DEF.map(([n]) => m.skeleton.boneInverses[m.skeleton.bones.findIndex((b) => b.name === n)]);
  const nameOf = (m: THREE.SkinnedMesh) => m.name || m.parent?.name || '';
  const ref = meshes.find((m) => /LOD0/.test(nameOf(m))) ?? meshes[0];
  const ibm = order(ref).map((m) => m.clone());
  const lods: THREE.BufferGeometry[] = [];
  for (const m of meshes) {
    const src = m.geometry;
    const g = new THREE.BufferGeometry();
    g.setIndex(src.index!.clone());
    for (const k of Object.keys(src.attributes)) {
      const a = src.attributes[k] as THREE.BufferAttribute;
      const f = k === 'skinIndex' ? new Uint16Array(a.count * a.itemSize) : new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
    }
    g.applyMatrix4(ibm[0].clone().invert().multiply(order(m)[0]));
    g.computeBoundingSphere();
    lods[+(/LOD(\d)/.exec(nameOf(m))?.[1] ?? 0)] = g;
  }
  MODEL = { lods, ibm, offsets, restQ, mats };
}

// ------------------------------------------------------------------ animação
type Gait = { duty: number; stride: number; offs: [number, number, number, number]; lift: number; bob: number };
// fl, fr, hl, hr
const WALK: Gait = { duty: 0.6, stride: 0.8, offs: [0.25, 0.75, 0.0, 0.5], lift: 0.07, bob: 0.008 };
const TROT: Gait = { duty: 0.4, stride: 1.3, offs: [0.0, 0.5, 0.5, 0.0], lift: 0.1, bob: 0.02 };
const GALLOP: Gait = { duty: 0.27, stride: 2.4, offs: [0.55, 0.45, 0.05, 0.0], lift: 0.14, bob: 0.04 };
const lerpG = (a: Gait, b: Gait, k: number): Gait => ({
  duty: a.duty + (b.duty - a.duty) * k,
  stride: a.stride + (b.stride - a.stride) * k,
  offs: a.offs.map((o, i) => {
    let d = b.offs[i] - o;
    d -= Math.round(d);
    return o + d * k;
  }) as Gait['offs'],
  lift: a.lift + (b.lift - a.lift) * k,
  bob: a.bob + (b.bob - a.bob) * k,
});
const smooth = (x: number) => x * x * (3 - 2 * x);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/** pose de alto nível (escolhida pela IA da alcateia) */
export type WolfPose = 'stand' | 'alert' | 'growl' | 'lie' | 'howl';

/**
 * Lobo animado: `update(dt, speed, yawRate, ground)` mistura marchas pela velocidade real (casando a
 * cadência), planta as patas (IK) e aplica a pose atual com transições suaves; `bite()`, `react()` e
 * `die()` disparam ações curtas.
 */
export class Wolf3D {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones = new Map<string, THREE.Bone>();
  private restQ = new Map<string, THREE.Quaternion>();
  private phase = Math.random();
  private gaitK = 0;
  private t = Math.random() * 10;
  private lean = 0;
  pose: WolfPose = 'stand';
  /** pesos das poses (transição suave) */
  private w = { alert: 0, growl: 0, lie: 0, howl: 0 };
  private biteT = -1;
  private reactT = -1;
  dead = false;
  private deathT = 0;
  private lod = -1;
  private coat: number;
  private model: WolfModelData | null;
  /** altura do tronco em repouso (a do modelo importado pode diferir da procedural) */
  private bodyY = 0.58;

  constructor(coat: number) {
    this.coat = coat;
    const list: THREE.Bone[] = [];
    for (const [n, p, o] of BONE_DEF) {
      const b = new THREE.Bone();
      b.name = n;
      b.position.set(...o);
      if (MODEL) {
        b.position.copy(MODEL.offsets.get(n) ?? b.position);
        const q = MODEL.restQ.get(n);
        if (q) b.quaternion.copy(q);
      }
      if (p) this.bones.get(p)!.add(b);
      this.bones.set(n, b);
      list.push(b);
    }
    this.model = MODEL;
    this.bodyY = this.bones.get('body')!.position.y;
    if (MODEL) {
      this.mesh = new THREE.SkinnedMesh(MODEL.lods[0], MODEL.mats[coat % MODEL.mats.length]);
      this.mesh.add(list[0]);
      this.mesh.bind(new THREE.Skeleton(list, MODEL.ibm.map((m) => m.clone())), new THREE.Matrix4());
    } else {
      this.mesh = new THREE.SkinnedMesh(wolfGeometry(coat, 0), wolfMats());
      this.mesh.add(list[0]);
      this.mesh.bind(new THREE.Skeleton(list));
    }
    this.lod = 0;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    // mesma ampliação de leitura das pessoas e cavalos
    this.root.scale.setScalar(BALANCE.charScale);
    for (const [n, b] of this.bones) this.restQ.set(n, b.quaternion.clone());
  }

  setLod(dist: number) {
    const lod = dist < 30 ? 0 : dist < 80 ? 1 : 2;
    if (lod === this.lod) return;
    this.lod = lod;
    this.mesh.geometry = this.model ? this.model.lods[Math.min(lod, this.model.lods.length - 1)] : wolfGeometry(this.coat, lod);
    this.mesh.castShadow = lod < 2;
  }

  bite() {
    if (!this.dead) this.biteT = 0;
  }
  react() {
    if (!this.dead) this.reactT = 0;
  }
  die() {
    this.dead = true;
    this.deathT = 0;
  }
  /** a mordida chega ao alvo neste instante do bote */
  static readonly BITE_IMPACT = 0.32;
  static readonly BITE_TIME = 0.7;
  /** mordida em curso */
  get biting() {
    return this.biteT >= 0;
  }

  private setRot(n: string, x: number, y = 0, z = 0) {
    const b = this.bones.get(n)!;
    _q.setFromEuler(_e.set(x, y, z, 'XYZ'));
    b.quaternion.copy(this.restQ.get(n)!).multiply(_q);
  }
  private pitchOf(b: THREE.Bone) {
    let p = 0;
    let o: THREE.Object3D | null = b;
    while (o && o !== this.mesh) {
      p += -_e.setFromQuaternion((o as THREE.Bone).quaternion, 'XYZ').x;
      o = o.parent;
    }
    return p;
  }
  /** IK de 3 segmentos no plano sagital (como o cavalo): pata no alvo, articulações no sentido anatômico */
  private leg(pre: string, foot: THREE.Vector3, flex: number) {
    const U = this.bones.get(pre + 'U')!, M = this.bones.get(pre + 'M')!, L = this.bones.get(pre + 'L')!;
    const front = pre[0] === 'f';
    const lU = M.position.length(), lM = L.position.length();
    const lowRest = PAW[pre].clone().sub(ABS.get(pre + 'L')!);
    const lL = lowRest.length();
    const lowAng = Math.atan2(lowRest.z, -lowRest.y) + (front ? 1.3 : 0.7) * flex;
    const knee = new THREE.Vector3(foot.x, foot.y + Math.cos(lowAng) * lL, foot.z - Math.sin(lowAng) * lL);
    U.parent!.updateWorldMatrix(true, false);
    this.root.updateWorldMatrix(true, false);
    _m.copy(this.root.matrixWorld).invert().multiply(U.parent!.matrixWorld);
    const top = U.position.clone().applyMatrix4(_m).divideScalar(1);
    const d = knee.clone().sub(top);
    const dist = Math.min(d.length(), (lU + lM) * 0.999);
    const base = Math.atan2(d.z, -d.y);
    const cosA = (lU * lU + dist * dist - lM * lM) / (2 * lU * dist);
    const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
    const aU = base + (front ? -A : A);
    const mid = top.clone().add(new THREE.Vector3(0, -Math.cos(aU) * lU, Math.sin(aU) * lU));
    const angOf = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.z - from.z, -(to.y - from.y));
    const restU = Math.atan2(M.position.z, -M.position.y);
    const restM = Math.atan2(L.position.z, -L.position.y);
    const parentPitch = this.pitchOf(U.parent as THREE.Bone);
    const wantU = angOf(top, mid), wantM = angOf(mid, knee);
    this.setRot(pre + 'U', -(wantU - restU - parentPitch));
    this.setRot(pre + 'M', -(wantM - restM - (wantU - restU)));
    const restL = Math.atan2(lowRest.z, -lowRest.y);
    this.setRot(pre + 'L', -(lowAng - restL - (wantM - restM)));
  }

  update(dt: number, speedW: number, yawRate: number, groundW: (x: number, z: number) => number) {
    this.t += dt;
    const S = this.root.scale.x || 1;
    const speed = speedW / S;
    const ground = (x: number, z: number) => groundW(x, z) / S;
    this.root.updateWorldMatrix(true, false);
    if (this.dead) return this.updateDeath(dt, ground);
    // poses
    for (const k of ['alert', 'growl', 'lie', 'howl'] as const) {
      const want = this.pose === k ? 1 : 0;
      this.w[k] += (want - this.w[k]) * Math.min(1, dt * (k === 'lie' ? 1.4 : 4));
    }
    const { alert, growl, lie, howl } = this.w;
    const wantK = speed < 1.6 ? 0 : speed < 4.2 ? 1 : 2;
    this.gaitK += (wantK - this.gaitK) * Math.min(1, dt * 3);
    const g = this.gaitK < 1 ? lerpG(WALK, TROT, this.gaitK) : lerpG(TROT, GALLOP, this.gaitK - 1);
    const moving = speed > 0.06;
    const f = moving ? speed / g.stride : 0;
    this.phase = (this.phase + f * dt) % 1;
    const ph = this.phase;
    const move = Math.min(1, speed / 0.5);
    const cyc = Math.PI * 2 * ph;
    // ação: mordida em bote (avança o tronco e a cabeça, abre e fecha a mandíbula)
    let lunge = 0, jaw = 0;
    if (this.biteT >= 0) {
      this.biteT += dt;
      const k = this.biteT / Wolf3D.BITE_TIME;
      lunge = Math.sin(Math.min(1, k) * Math.PI);
      jaw = k < 0.45 ? smooth(k / 0.45) : 1 - smooth(Math.min(1, (k - 0.45) / 0.15));
      if (k >= 1) this.biteT = -1;
    }
    let flinch = 0;
    if (this.reactT >= 0) {
      this.reactT += dt;
      flinch = Math.sin(Math.min(1, this.reactT / 0.45) * Math.PI);
      if (this.reactT >= 0.45) this.reactT = -1;
    }
    // tronco: deitado abaixa até o chão; rosnar = garupa alta, peito baixo
    const body = this.bones.get('body')!;
    const beats = this.gaitK > 1.5 ? 1 : 2;
    const bob = -g.bob * move * Math.cos(cyc * beats);
    const breath = Math.sin(this.t * (growl > 0.5 ? 5 : 1.8)) * 0.004;
    body.position.y = this.bodyY + bob + breath - 0.38 * lie - 0.05 * growl + 0.03 * lunge - 0.03 * flinch;
    body.position.z = 0.08 * lunge - 0.05 * flinch;
    this.lean += (THREE.MathUtils.clamp(-yawRate * speed * 0.06, -0.2, 0.2) - this.lean) * Math.min(1, dt * 4);
    const fw = new THREE.Vector3(0, 0, 0.38).applyMatrix4(this.root.matrixWorld), bw = new THREE.Vector3(0, 0, -0.4).applyMatrix4(this.root.matrixWorld);
    const slope = Math.atan2(ground(fw.x, fw.z) - ground(bw.x, bw.z), 0.78);
    const pitch = (this.gaitK > 1.5 ? 0.06 : 0.02) * move * Math.sin(cyc);
    this.setRot('body', -slope + pitch + 0.06 * growl - 0.06 * lunge, 0, this.lean + 0.08 * flinch + 0.08 * lie);
    // patas (IK): no apoio a pata fica plantada enquanto o corpo avança
    (['fl', 'fr', 'hl', 'hr'] as const).forEach((pre, i) => {
      const target = PAW[pre].clone();
      let flex = 0;
      if (moving && lie < 0.5) {
        const lp = (ph - g.offs[i] + 1) % 1;
        const Sd = (speed * g.duty) / Math.max(1e-3, f);
        if (lp < g.duty) target.z += Sd * (0.5 - lp / g.duty);
        else {
          const s = (lp - g.duty) / (1 - g.duty);
          target.z += Sd * (-0.5 + s);
          target.y += g.lift * Math.sin(Math.PI * s) * (0.6 + 0.4 * move);
          flex = (pre[0] === 'f' ? 1.1 : 0.8) * Math.sin(Math.PI * Math.min(1, s * 1.25)) * Math.min(1, 0.4 + this.gaitK * 0.4);
        }
      }
      if (pre[0] === 'f') {
        target.z += 0.1 * lunge + 0.03 * growl;
        // deitado: patas dianteiras estendidas à frente, apoiadas no chão
        // deitado: antebraços estendidos à frente, apoiados no chão
        target.z += 0.32 * lie;
        flex = flex * (1 - lie) + 1.15 * lie;
      } else {
        // traseiras dobradas sob o corpo (jarretes no chão, patas à frente)
        target.z += 0.22 * lie - 0.04 * growl + 0.06 * move * (1 - lie);
        target.x *= 1 + 0.7 * lie;
        flex = flex * (1 - lie) + 2.1 * lie;
      }
      const wp = target.clone().applyMatrix4(this.root.matrixWorld);
      target.y += ground(wp.x, wp.z) - this.root.position.y / S;
      this.leg(pre, target, flex);
    });
    // pescoço e cabeça: alerta = cabeça alta e orelhas em pé; rosnar = cabeça baixa à frente; uivo = focinho para o céu
    const nod = 0.05 * move * Math.sin(cyc * beats + 0.5);
    const look = Math.sin(this.t * 0.35) * 0.25 * (1 - move) * (1 - growl) * (1 - lie * 0.5);
    this.setRot('neck', -0.15 * alert + 0.4 * growl + 0.15 * lie - 0.7 * howl + nod + 0.2 * lunge - 0.25 * flinch + (this.gaitK > 1.5 ? 0.18 * move : 0), look, 0.1 * flinch);
    this.setRot('head', 0.1 * alert - 0.3 * growl - 0.2 * lie - 0.5 * howl - nod * 0.6 - 0.15 * lunge, look * 0.4);
    this.setRot('jaw', (this.model ? 0.6 : 1) * (0.18 * growl * (0.6 + 0.4 * Math.sin(this.t * 13)) + 0.55 * jaw + 0.22 * howl + (this.gaitK > 1.5 ? 0.12 * move : 0)));
    const pin = Math.max(growl, flinch);
    // modelo importado: a base da orelha fica longe do pivô do osso, giro menor (não estica)
    const ek = this.model ? 0.3 : 1;
    this.setRot('earL', ek * (-0.15 * alert + 0.7 * pin), 0, ek * (0.15 * pin + Math.sin(this.t * 0.8) * 0.06 * (1 - alert)));
    this.setRot('earR', ek * (-0.15 * alert + 0.7 * pin), 0, ek * (-0.15 * pin - Math.sin(this.t * 0.9 + 1) * 0.06 * (1 - alert)));
    // cauda: baixa no passo, horizontal no galope, erguida e rígida no rosnar, abanando de leve parado
    const wag = Math.sin(this.t * (moving ? 3 : 1.4)) * (moving ? 0.08 : 0.15) * (1 - growl);
    this.setRot('tail1', -0.25 * Math.max(0, this.gaitK - 1) * move - 0.35 * growl - 0.15 * alert + 0.2 * lie, wag);
    this.setRot('tail2', -0.1 * growl + 0.25 * lie, wag * 1.4);
    this.setRot('tail3', 0.1 * lie, wag * 1.6);
    this.setRot('chest', -0.06 * growl);
    this.setRot('hips', 0.08 * lie);
  }

  /** queda de lado e assentamento */
  private updateDeath(dt: number, ground: (x: number, z: number) => number) {
    this.deathT += dt;
    const k = Math.min(1, this.deathT / 1.1);
    const e = smooth(k);
    const body = this.bones.get('body')!;
    body.position.y = this.bodyY - e * (this.bodyY - 0.16);
    this.setRot('body', 0, 0, e * 1.45);
    for (const pre of ['fl', 'fr', 'hl', 'hr']) {
      this.setRot(pre + 'U', (pre[0] === 'f' ? -0.5 : 0.5) * e);
      this.setRot(pre + 'M', 0.3 * e);
      this.setRot(pre + 'L', 0.2 * e);
    }
    this.setRot('neck', 0.25 * e, 0, 0.35 * e);
    this.setRot('head', -0.1 * e);
    this.setRot('jaw', 0.15 * e);
    this.setRot('tail1', 0.3 * e);
    void ground;
  }

  /** ponto da boca (efeitos da mordida) no mundo */
  mouth(out: THREE.Vector3) {
    const h = this.bones.get('head')!;
    h.updateWorldMatrix(true, false);
    return out.set(0, -0.04, 0.22).applyMatrix4(h.matrixWorld);
  }
}

export { BI as WOLF_BONES };
