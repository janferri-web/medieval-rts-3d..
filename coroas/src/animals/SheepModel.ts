import * as THREE from 'three';

/**
 * Ovelha procedural (etapa 4): malha orgânica por "lofting" (corpo em barril, pescoço, cabeça
 * estreita com focinho, orelhas, patas finas com joelho/jarrete e cascos, cauda curta), lã com
 * deslocamento por ruído (cachos), esqueleto de 16 ossos e animações autorais amostradas numa
 * textura de animação de vértices (VAT) — o rebanho inteiro é desenhado com uma chamada instanciada.
 * Coordenadas: +Z frente (cabeça), Y para cima, origem no chão sob o centro do corpo.
 */

// ------------------------------------------------------------------ esqueleto
export const BONES = ['root', 'hips', 'chest', 'neck', 'head', 'earL', 'earR', 'tail', 'flU', 'flL', 'frU', 'frL', 'hlU', 'hlL', 'hrU', 'hrL'] as const;
type BoneName = (typeof BONES)[number];
const B = (n: BoneName) => BONES.indexOf(n);
const PARENT: Record<BoneName, BoneName | null> = {
  root: null, hips: 'root', chest: 'root', neck: 'chest', head: 'neck', earL: 'head', earR: 'head', tail: 'hips',
  flU: 'chest', flL: 'flU', frU: 'chest', frL: 'frU', hlU: 'hips', hlL: 'hlU', hrU: 'hips', hrL: 'hrU',
};
const REST: Record<BoneName, [number, number, number]> = {
  root: [0, 0.7, 0], hips: [0, 0.7, -0.28], chest: [0, 0.72, 0.22], neck: [0, 0.8, 0.36], head: [0, 0.98, 0.55],
  earL: [0.06, 1.02, 0.52], earR: [-0.06, 1.02, 0.52], tail: [0, 0.66, -0.6],
  flU: [0.12, 0.52, 0.28], flL: [0.12, 0.27, 0.29], frU: [-0.12, 0.52, 0.28], frL: [-0.12, 0.27, 0.29],
  hlU: [0.12, 0.55, -0.4], hlL: [0.12, 0.28, -0.47], hrU: [-0.12, 0.55, -0.4], hrL: [-0.12, 0.28, -0.47],
};

// ------------------------------------------------------------------ ruído (lã)
function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dz = 0; dz <= 1; dz++)
    for (let dy = 0; dy <= 1; dy++)
      for (let dx = 0; dx <= 1; dx++)
        r += hash3(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  return r;
}

// ------------------------------------------------------------------ construção da malha
interface Vtx {
  p: THREE.Vector3;
  c: [number, number, number];
  wool: number;
  face: number;
  b0: number;
  b1: number;
  w1: number; // peso do segundo osso
}
class MeshB {
  v: Vtx[] = [];
  idx: number[] = [];
  add(v: Vtx) {
    this.v.push(v);
    return this.v.length - 1;
  }
}

/** Tubo com seções elípticas ao longo de um caminho (tampa nas pontas por convergência). */
function loft(
  m: MeshB,
  path: THREE.Vector3[],
  w: number[],
  h: number[],
  seg: number,
  attr: (p: THREE.Vector3, t: number, ang: number) => Omit<Vtx, 'p'>,
  up = new THREE.Vector3(0, 1, 0),
) {
  const start = m.v.length;
  for (let i = 0; i < path.length; i++) {
    const t = i / (path.length - 1);
    const tan = (i === 0 ? path[1].clone().sub(path[0]) : i === path.length - 1 ? path[i].clone().sub(path[i - 1]) : path[i + 1].clone().sub(path[i - 1])).normalize();
    const side = new THREE.Vector3().crossVectors(up, tan);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const nUp = new THREE.Vector3().crossVectors(tan, side).normalize();
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const p = path[i].clone().addScaledVector(side, Math.cos(a) * w[i]).addScaledVector(nUp, Math.sin(a) * h[i]);
      m.add({ p, ...attr(p, t, a) });
    }
  }
  // anéis fechados (sem costura) e tampas nas pontas
  const ring = seg;
  for (let i = 0; i < path.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      const a = start + i * ring + s, a1 = start + i * ring + s1, b = a + ring, b1 = a1 + ring;
      m.idx.push(a, a1, b, a1, b1, b);
    }
  for (const end of [0, path.length - 1]) {
    const c = m.add({ p: path[end].clone(), ...attr(path[end], end ? 1 : 0, 0) });
    for (let s = 0; s < seg; s++) {
      const a = start + end * ring + s, a1 = start + end * ring + ((s + 1) % seg);
      if (end === 0) m.idx.push(c, a1, a);
      else m.idx.push(c, a, a1);
    }
  }
}

const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerpArr = (xs: number[], ys: number[], x: number) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
};

const WOOL: [number, number, number] = [0.86, 0.82, 0.74];
const SKIN: [number, number, number] = [0.8, 0.72, 0.66];
const HOOF: [number, number, number] = [0.16, 0.14, 0.13];

/** Gera a malha (LOD 0 ou 1) com pesos de 2 ossos por vértice. */
export function buildSheepMesh(lod: 0 | 1) {
  const m = new MeshB();
  const q = lod === 0 ? 1 : 0.5;
  const seg = Math.round(18 * q);
  // ---- corpo (barril de lã)
  const zs = [-0.66, -0.6, -0.5, -0.36, -0.15, 0.08, 0.26, 0.38, 0.46, 0.5];
  const ws = [0.02, 0.13, 0.21, 0.255, 0.27, 0.265, 0.24, 0.2, 0.13, 0.03];
  const hs = [0.02, 0.15, 0.22, 0.255, 0.265, 0.26, 0.245, 0.21, 0.15, 0.03];
  const cy = [0.66, 0.67, 0.69, 0.7, 0.7, 0.71, 0.73, 0.75, 0.77, 0.78];
  const nB = Math.round(22 * q);
  const path: THREE.Vector3[] = [], W: number[] = [], H: number[] = [];
  for (let i = 0; i <= nB; i++) {
    const z = -0.66 + (1.16 * i) / nB;
    path.push(new THREE.Vector3(0, lerpArr(zs, cy, z), z));
    W.push(lerpArr(zs, ws, z));
    H.push(lerpArr(zs, hs, z));
  }
  loft(m, path, W, H, seg, (p) => ({ c: WOOL, wool: 1, face: 0, b0: B('hips'), b1: B('chest'), w1: sstep(-0.25, 0.2, p.z) }));
  // ---- pescoço curto e grosso, coberto de lã até a nuca
  const neck = [new THREE.Vector3(0, 0.74, 0.26), new THREE.Vector3(0, 0.82, 0.4), new THREE.Vector3(0, 0.9, 0.49), new THREE.Vector3(0, 0.94, 0.53)];
  loft(m, neck, [0.17, 0.15, 0.12, 0.09], [0.18, 0.16, 0.125, 0.095], Math.round(14 * q), (p) => ({ c: WOOL, wool: p.z < 0.5 ? 1 : 0.5, face: 0, b0: B('chest'), b1: B('neck'), w1: sstep(0.32, 0.46, p.z) }));
  // ---- cabeça: testa arredondada, chanfro reto e focinho estreito (≈ 0,24 m), voltada para baixo
  const head: THREE.Vector3[] = [];
  const hw: number[] = [], hh: number[] = [];
  const nH = Math.round(10 * q) + 2;
  for (let i = 0; i <= nH; i++) {
    const t = i / nH;
    head.push(new THREE.Vector3(0, 0.99 - t * 0.12 - t * t * 0.035, 0.49 + t * 0.185));
    const skull = Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.12));
    hw.push(t < 0.62 ? 0.03 + 0.047 * skull : 0.078 - t * 0.036 - (t > 0.95 ? (t - 0.95) * 0.5 : 0));
    hh.push(t < 0.62 ? 0.035 + 0.058 * skull : 0.094 - t * 0.05 - (t > 0.95 ? (t - 0.95) * 0.6 : 0));
  }
  loft(m, head, hw, hh, Math.round(14 * q), (_p, t, a) => {
    // olhos, narinas e boca escuros; topete de lã no alto da cabeça
    const side = Math.cos(a), up = Math.sin(a);
    const eye = t > 0.3 && t < 0.42 && Math.abs(side) > 0.72 && up > 0.05;
    const nose = t > 0.88 && up > -0.3 && up < 0.7;
    const mouth = t > 0.8 && up < -0.55;
    const poll = t < 0.3 && up > 0.15;
    const c: [number, number, number] = eye ? [0.04, 0.035, 0.03] : nose ? [0.2, 0.15, 0.15] : mouth ? [0.3, 0.24, 0.22] : poll ? WOOL : SKIN;
    return { c, wool: poll ? 0.7 : 0, face: eye || nose || poll ? 0 : 1, b0: B('head'), b1: B('head'), w1: 0 };
  });
  // ---- orelhas: caídas para os lados, finas e largas
  for (const s of [1, -1]) {
    const base = new THREE.Vector3(s * 0.055, 0.985, 0.55);
    const ear = [base, base.clone().add(new THREE.Vector3(s * 0.055, -0.03, 0.01)), base.clone().add(new THREE.Vector3(s * 0.11, -0.065, 0.02))];
    loft(m, ear, [0.014, 0.035, 0.008], [0.01, 0.008, 0.004], 6, () => ({ c: SKIN, wool: 0, face: 1, b0: B(s > 0 ? 'earL' : 'earR'), b1: B('head'), w1: 0 }), new THREE.Vector3(0, 0, 1));
  }
  // ---- cauda curta e lanosa
  loft(m, [new THREE.Vector3(0, 0.67, -0.6), new THREE.Vector3(0, 0.6, -0.68), new THREE.Vector3(0, 0.5, -0.71)], [0.06, 0.055, 0.03], [0.06, 0.05, 0.03], 8, () => ({ c: WOOL, wool: 1, face: 0, b0: B('tail'), b1: B('hips'), w1: 0 }));
  // ---- patas: dianteiras retas, traseiras com jarrete para trás; lã no alto, pele no resto, cascos escuros
  const legs: [string, string, string, number, THREE.Vector3[]][] = [];
  for (const s of [1, -1]) {
    legs.push(['fl', s > 0 ? 'flU' : 'frU', s > 0 ? 'flL' : 'frL', s, [new THREE.Vector3(s * 0.12, 0.6, 0.27), new THREE.Vector3(s * 0.12, 0.42, 0.29), new THREE.Vector3(s * 0.12, 0.27, 0.29), new THREE.Vector3(s * 0.12, 0.12, 0.3), new THREE.Vector3(s * 0.12, 0.04, 0.31), new THREE.Vector3(s * 0.12, 0.0, 0.32)]]);
    legs.push(['hl', s > 0 ? 'hlU' : 'hrU', s > 0 ? 'hlL' : 'hrL', s, [new THREE.Vector3(s * 0.12, 0.62, -0.38), new THREE.Vector3(s * 0.12, 0.44, -0.42), new THREE.Vector3(s * 0.12, 0.28, -0.48), new THREE.Vector3(s * 0.12, 0.13, -0.45), new THREE.Vector3(s * 0.12, 0.04, -0.43), new THREE.Vector3(s * 0.12, 0.0, -0.42)]]);
  }
  for (const [, up, lo, , pts] of legs) {
    const rw = [0.075, 0.05, 0.03, 0.025, 0.028, 0.03];
    const kneeY = pts[2].y;
    loft(m, pts, rw, rw.map((r) => r * 1.05), Math.round(8 * q), (p) => {
      const wool = p.y > 0.42 ? 1 : 0;
      const hoof = p.y < 0.06;
      return { c: hoof ? HOOF : wool ? WOOL : SKIN, wool, face: hoof || wool ? 0 : 1, b0: B(up as BoneName), b1: B(lo as BoneName), w1: sstep(kneeY + 0.04, kneeY - 0.04, p.y) };
    }, new THREE.Vector3(0, 0, 1));
  }
  // ---- lã: cachos por ruído deslocando ao longo da normal (só onde wool > 0)
  const geo = new THREE.BufferGeometry();
  const N = m.v.length;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos.set([m.v[i].p.x, m.v[i].p.y, m.v[i].p.z], i * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(m.idx);
  geo.computeVertexNormals();
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const col = new Float32Array(N * 3), wool = new Float32Array(N), face = new Float32Array(N), skin = new Float32Array(N * 4), vid = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const v = m.v[i];
    if (v.wool > 0) {
      const n1 = vnoise(v.p.x * 30, v.p.y * 30, v.p.z * 30), n2 = vnoise(v.p.x * 11 + 7, v.p.y * 11, v.p.z * 11);
      const d = (n1 * 0.03 + n2 * 0.045 - 0.03) * v.wool;
      pos[i * 3] += nrm.getX(i) * d;
      pos[i * 3 + 1] += nrm.getY(i) * d;
      pos[i * 3 + 2] += nrm.getZ(i) * d;
      // lã mais suja embaixo e nas pontas dos cachos
      const k = 0.78 + n1 * 0.18 + n2 * 0.12 - (v.p.y < 0.55 ? 0.1 : 0);
      col.set([v.c[0] * k, v.c[1] * k, v.c[2] * k * 0.98], i * 3);
    } else col.set(v.c, i * 3);
    wool[i] = v.wool;
    face[i] = v.face;
    skin.set([v.b0, v.b1, 1 - v.w1, v.w1], i * 4);
    vid[i] = i;
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aWool', new THREE.BufferAttribute(wool, 1));
  geo.setAttribute('aFace', new THREE.BufferAttribute(face, 1));
  geo.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4));
  geo.setAttribute('aVid', new THREE.BufferAttribute(vid, 1));
  return geo;
}

// ------------------------------------------------------------------ animações (rotações locais por osso)
type BonePose = Partial<Record<BoneName, [number, number, number]>> & { lift?: number; fwd?: number };
const D = Math.PI / 180;
const S = Math.sin, C = Math.cos;

/** perna em marcha: fase 0..1 (apoio + balanço), amplitude (graus), flexão no balanço */
function legGait(ph: number, amp: number, flex: number, stance = 0.62): [number, number] {
  const p = ((ph % 1) + 1) % 1;
  if (p < stance) {
    const q = p / stance;
    return [(-amp + 2 * amp * q) * D, 0];
  }
  const q = (p - stance) / (1 - stance);
  return [(amp - 2 * amp * (0.5 - 0.5 * C(Math.PI * q))) * D, flex * S(Math.PI * q) * D];
}

export interface ClipSpec {
  name: string;
  dur: number;
  /** velocidade de deslocamento correspondente (m/s) — casa a cadência com o movimento */
  speed: number;
  pose(u: number): BonePose;
}

export const SHEEP_CLIPS: ClipSpec[] = [
  {
    name: 'idle', dur: 4, speed: 0,
    pose: (u) => {
      const b = S(u * Math.PI * 2);
      return { chest: [0, 0, 0.6 * b * D], neck: [(-6 + 2 * S(u * Math.PI * 4)) * D, 10 * S(u * Math.PI * 2 + 1) * D, 0], head: [6 * D, 6 * S(u * Math.PI * 2) * D, 0], earL: [0, 0, (8 * Math.max(0, S(u * Math.PI * 6)) ** 8) * D], tail: [6 * S(u * Math.PI * 8) * D, 0, 0], lift: 0.004 * b };
    },
  },
  {
    // caminhada em sequência lateral: posterior esq. → anterior esq. → posterior dir. → anterior dir.
    name: 'walk', dur: 1.0, speed: 0.62,
    pose: (u) => {
      const [hl, hll] = legGait(u, 20, 38), [fl, fll] = legGait(u + 0.25, 22, 55), [hr, hrl] = legGait(u + 0.5, 20, 38), [fr, frl] = legGait(u + 0.75, 22, 55);
      const ph = u * Math.PI * 2;
      return {
        hlU: [hl, 0, 0], hlL: [-hll * 0.8, 0, 0], hrU: [hr, 0, 0], hrL: [-hrl * 0.8, 0, 0],
        flU: [fl, 0, 0], flL: [fll, 0, 0], frU: [fr, 0, 0], frL: [frl, 0, 0],
        root: [1.2 * S(2 * ph) * D, 2 * S(ph) * D, 1.6 * S(ph) * D], neck: [(-4 + 4 * S(2 * ph + 0.6)) * D, 3 * S(ph) * D, 0], head: [(4 + 2 * S(2 * ph)) * D, 0, 0], tail: [8 * S(2 * ph) * D, 0, 0],
        lift: 0.012 * S(2 * ph),
      };
    },
  },
  {
    // trote/galope curto: diagonais juntas, corpo saltando
    name: 'run', dur: 0.52, speed: 2.3,
    pose: (u) => {
      const [a, al] = legGait(u, 34, 70, 0.42), [b, bl] = legGait(u + 0.5, 34, 70, 0.42);
      const ph = u * Math.PI * 2;
      return {
        flU: [a, 0, 0], flL: [al, 0, 0], hrU: [a * 0.9, 0, 0], hrL: [-al * 0.7, 0, 0],
        frU: [b, 0, 0], frL: [bl, 0, 0], hlU: [b * 0.9, 0, 0], hlL: [-bl * 0.7, 0, 0],
        root: [3 * S(2 * ph) * D, 0, 0], neck: [(-14 + 6 * S(2 * ph)) * D, 0, 0], head: [-4 * D, 0, 0], tail: [(18 + 10 * S(2 * ph)) * D, 0, 0], earL: [0, 0, -12 * D], earR: [0, 0, 12 * D],
        lift: 0.04 * Math.abs(S(2 * ph)),
      };
    },
  },
  {
    // pastando: cabeça no chão, arrancando e mastigando; um passo lento no meio do ciclo
    name: 'graze', dur: 3.2, speed: 0.12,
    pose: (u) => {
      const chew = S(u * Math.PI * 2 * 5);
      const tug = Math.max(0, S(u * Math.PI * 2 * 2)) ** 4;
      const step = u > 0.55 && u < 0.8 ? S(Math.PI * (u - 0.55) / 0.25) : 0;
      return {
        neck: [(62 - 6 * tug) * D, 8 * S(u * Math.PI * 2) * D, 0], head: [(34 + 3 * chew) * D, 6 * S(u * Math.PI * 2 + 2) * D, 0],
        flU: [-14 * step * D, 0, 0], flL: [26 * step * D, 0, 0], frU: [-4 * D, 0, 0],
        root: [4 * D, 0, 0], chest: [3 * D, 0, 0], tail: [5 * S(u * Math.PI * 6) * D, 0, 0], earL: [0, 0, 18 * D], earR: [0, 0, -18 * D],
        lift: -0.02,
      };
    },
  },
  {
    // bebendo na margem: patas dianteiras abertas, cabeça baixa e esticada
    name: 'drink', dur: 2.4, speed: 0,
    pose: (u) => {
      const lap = S(u * Math.PI * 2 * 4);
      return {
        neck: [72 * D, 0, 0], head: [(26 + 3 * lap) * D, 0, 0], flU: [-12 * D, 0, 8 * D], frU: [-12 * D, 0, -8 * D], flL: [10 * D, 0, 0], frL: [10 * D, 0, 0],
        root: [7 * D, 0, 0], earL: [0, 0, 20 * D], earR: [0, 0, -20 * D], lift: -0.05,
      };
    },
  },
  {
    // alerta: cabeça erguida, orelhas para frente, vira a cabeça para a ameaça
    name: 'alert', dur: 2.4, speed: 0,
    pose: (u) => ({ neck: [-30 * D, 22 * S(u * Math.PI * 2) * D, 0], head: [-6 * D, 18 * S(u * Math.PI * 2 + 0.4) * D, 0], earL: [-10 * D, 0, -15 * D], earR: [-10 * D, 0, 15 * D], tail: [-6 * D, 0, 0], lift: 0.01 }),
  },
  {
    // deitada ruminando
    name: 'rest', dur: 4, speed: 0,
    pose: (u) => {
      const b = S(u * Math.PI * 2);
      return {
        flU: [-80 * D, 0, 0], flL: [150 * D, 0, 0], frU: [-80 * D, 0, 0], frL: [150 * D, 0, 0],
        hlU: [-60 * D, 0, 12 * D], hlL: [-100 * D, 0, 0], hrU: [-60 * D, 0, -12 * D], hrL: [-100 * D, 0, 0],
        neck: [(-4 + 2 * b) * D, 14 * S(u * Math.PI * 2 * 0.5) * D, 0], head: [(4 + 2 * S(u * Math.PI * 2 * 6)) * D, 0, 0], chest: [0, 0, 1.2 * b * D],
        lift: -0.4,
      };
    },
  },
  {
    // deitar: dobra os joelhos da frente (apoia nos carpos), depois abaixa a traseira
    name: 'lieDown', dur: 1.6, speed: 0,
    pose: (u) => {
      const f = Math.min(1, u / 0.55), h = Math.max(0, Math.min(1, (u - 0.35) / 0.65));
      const sf = f * f * (3 - 2 * f), sh = h * h * (3 - 2 * h);
      return {
        flU: [-80 * sf * D, 0, 0], flL: [150 * sf * D, 0, 0], frU: [-80 * sf * D, 0, 0], frL: [150 * sf * D, 0, 0],
        hlU: [-60 * sh * D, 0, 12 * sh * D], hlL: [-100 * sh * D, 0, 0], hrU: [-60 * sh * D, 0, -12 * sh * D], hrL: [-100 * sh * D, 0, 0],
        root: [(12 * sf - 12 * sh) * D, 0, 0], neck: [(-8 + 10 * sf - 6 * sh) * D, 0, 0],
        lift: -0.22 * sf - 0.18 * sh,
      };
    },
  },
  {
    // levantar: ergue primeiro a traseira (como as ovelhas fazem), depois as patas da frente
    name: 'getUp', dur: 1.4, speed: 0,
    pose: (u) => {
      const h = Math.min(1, u / 0.5), f = Math.max(0, Math.min(1, (u - 0.35) / 0.65));
      const sh = 1 - h * h * (3 - 2 * h), sf = 1 - f * f * (3 - 2 * f);
      return {
        flU: [-80 * sf * D, 0, 0], flL: [150 * sf * D, 0, 0], frU: [-80 * sf * D, 0, 0], frL: [150 * sf * D, 0, 0],
        hlU: [-60 * sh * D, 0, 12 * sh * D], hlL: [-100 * sh * D, 0, 0], hrU: [-60 * sh * D, 0, -12 * sh * D], hrL: [-100 * sh * D, 0, 0],
        root: [(-14 * (1 - sh) * sf) * D, 0, 0], neck: [(-12 + 6 * sf) * D, 0, 0],
        lift: -0.22 * sf - 0.18 * sh,
      };
    },
  },
  {
    // cordeiro mamando: sob o flanco da mãe, cabeça erguida e torcida, empurrões e rabo abanando
    name: 'suckle', dur: 1.6, speed: 0,
    pose: (u) => {
      const bump = Math.max(0, S(u * Math.PI * 2 * 2)) ** 3;
      return {
        neck: [(-38 - 6 * bump) * D, 0, 0], head: [(-24 - 8 * bump) * D, 12 * D, 18 * D],
        flU: [-8 * D, 0, 6 * D], frU: [-8 * D, 0, -6 * D], hlU: [10 * D, 0, 0], hrU: [10 * D, 0, 0],
        root: [-4 * D, 0, 0], tail: [(20 + 26 * S(u * Math.PI * 2 * 6)) * D, 0, 0], earL: [0, 0, 20 * D], earR: [0, 0, -20 * D],
        lift: -0.03 + 0.01 * bump,
      };
    },
  },
  {
    // cordeiro brincando: pinotes de pernas rígidas (as quatro saem do chão juntas), corpo torcendo
    name: 'gambol', dur: 0.7, speed: 1.1,
    pose: (u) => {
      const air = Math.max(0, S(u * Math.PI * 2));
      const tw = S(u * Math.PI * 2 + 0.6);
      return {
        flU: [(-14 + 22 * air) * D, 0, 0], frU: [(-14 + 22 * air) * D, 0, 0], hlU: [(16 - 24 * air) * D, 0, 0], hrU: [(16 - 24 * air) * D, 0, 0],
        flL: [10 * D, 0, 0], frL: [10 * D, 0, 0],
        root: [(-8 * air) * D, 10 * tw * D, 8 * tw * D], neck: [(-20 + 8 * air) * D, -12 * tw * D, 0], head: [-6 * D, 0, 0],
        tail: [(24 + 10 * air) * D, 0, 0], earL: [0, 0, -14 * air * D], earR: [0, 0, 14 * air * D],
        lift: 0.16 * air,
      };
    },
  },
  {
    name: 'look', dur: 3, speed: 0,
    pose: (u) => ({ neck: [-10 * D, 40 * S(u * Math.PI * 2) * D, 0], head: [2 * D, 25 * S(u * Math.PI * 2 + 0.6) * D, 4 * S(u * Math.PI * 2) * D], earL: [0, 0, 10 * D * S(u * 12)], tail: [4 * S(u * 20) * D, 0, 0] }),
  },
];

// ------------------------------------------------------------------ amostragem para textura (VAT)
export interface Baked {
  posTex: THREE.DataTexture;
  nrmTex: THREE.DataTexture;
  clips: Record<string, { start: number; frames: number; dur: number; speed: number }>;
  vertexCount: number;
  frames: number;
}

const FPS = 20;
export function bakeSheep(geo: THREE.BufferGeometry): Baked {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const skin = geo.getAttribute('aSkin') as THREE.BufferAttribute;
  const N = pos.count;
  const clips: Baked['clips'] = {};
  let total = 0;
  for (const c of SHEEP_CLIPS) {
    const f = Math.max(2, Math.round(c.dur * FPS));
    clips[c.name] = { start: total, frames: f, dur: c.dur, speed: c.speed };
    total += f;
  }
  const half = THREE.DataUtils.toHalfFloat;
  const P = new Uint16Array(N * total * 4), Nn = new Uint16Array(N * total * 4);
  const world = BONES.map(() => new THREE.Matrix4());
  const skinM = BONES.map(() => new THREE.Matrix4());
  const invRest = BONES.map((b) => new THREE.Matrix4().makeTranslation(-REST[b][0], -REST[b][1], -REST[b][2]));
  const q = new THREE.Quaternion(), e = new THREE.Euler(), t = new THREE.Matrix4(), r = new THREE.Matrix4();
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), n = new THREE.Vector3(), n2 = new THREE.Vector3();
  for (const c of SHEEP_CLIPS) {
    const info = clips[c.name];
    for (let fi = 0; fi < info.frames; fi++) {
      const pose = c.pose(fi / info.frames);
      BONES.forEach((b, i) => {
        const par = PARENT[b];
        const rp = REST[b], pp = par ? REST[par] : [0, 0, 0];
        t.makeTranslation(rp[0] - pp[0], rp[1] - pp[1] + (b === 'root' ? pose.lift ?? 0 : 0), rp[2] - pp[2]);
        const rot = pose[b] ?? [0, 0, 0];
        e.set(rot[0], rot[1], rot[2], 'YXZ');
        r.makeRotationFromQuaternion(q.setFromEuler(e));
        world[i].multiplyMatrices(t, r);
        if (par) world[i].premultiply(world[B(par)]);
        skinM[i].multiplyMatrices(world[i], invRest[i]);
      });
      const row = info.start + fi;
      for (let k = 0; k < N; k++) {
        const b0 = skin.getX(k), b1 = skin.getY(k), w0 = skin.getZ(k), w1 = skin.getW(k);
        v.fromBufferAttribute(pos, k);
        n.fromBufferAttribute(nrm, k);
        v2.copy(v).applyMatrix4(skinM[b0]).multiplyScalar(w0);
        n2.copy(n).transformDirection(skinM[b0]).multiplyScalar(w0);
        if (w1 > 0) {
          v2.add(v.clone().applyMatrix4(skinM[b1]).multiplyScalar(w1));
          n2.add(n.clone().transformDirection(skinM[b1]).multiplyScalar(w1));
        }
        n2.normalize();
        const o = (row * N + k) * 4;
        P[o] = half(v2.x);
        P[o + 1] = half(v2.y);
        P[o + 2] = half(v2.z);
        P[o + 3] = half(1);
        Nn[o] = half(n2.x);
        Nn[o + 1] = half(n2.y);
        Nn[o + 2] = half(n2.z);
        Nn[o + 3] = half(0);
      }
    }
  }
  const mk = (d: Uint16Array) => {
    const tx = new THREE.DataTexture(d, N, total, THREE.RGBAFormat, THREE.HalfFloatType);
    tx.magFilter = tx.minFilter = THREE.NearestFilter;
    tx.generateMipmaps = false;
    tx.needsUpdate = true;
    return tx;
  };
  return { posTex: mk(P), nrmTex: mk(Nn), clips, vertexCount: N, frames: total };
}
