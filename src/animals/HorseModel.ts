import * as THREE from 'three';
import { patchMaterial } from '../render/Materials';

/**
 * Cavalo procedural com esqueleto, skinning e animação esquelética (etapa 5).
 * Malha lofted contínua (barril, peito, pescoço, cabeça, patas com articulações reais, crina e cauda),
 * proporções reais (≈ 1,55 m na cernelha, 2,4 m de comprimento). As patas usam IK no plano sagital
 * com os cascos plantados no chão durante o apoio (sem deslizar) e marchas que casam a cadência com
 * a velocidade: passo (4 tempos), trote (diagonal) e galope.
 */

// ------------------------------------------------------------------ esqueleto
const BONE_DEF: [string, string | null, [number, number, number]][] = [
  ['root', null, [0, 0, 0]],
  ['body', 'root', [0, 1.18, 0]],
  ['chest', 'body', [0, 0.25, 0.45]],
  ['neck1', 'chest', [0, -0.05, 0.32]],
  ['neck2', 'neck1', [0, 0.3, 0.24]],
  ['head', 'neck2', [0, 0.24, 0.17]],
  ['earL', 'head', [0.07, 0.12, 0.02]],
  ['earR', 'head', [-0.07, 0.12, 0.02]],
  ['flU', 'chest', [0.17, -0.3, 0.2]],
  ['flM', 'flU', [0, -0.34, -0.08]],
  ['flL', 'flM', [0, -0.37, 0.02]],
  ['frU', 'chest', [-0.17, -0.3, 0.2]],
  ['frM', 'frU', [0, -0.34, -0.08]],
  ['frL', 'frM', [0, -0.37, 0.02]],
  ['hips', 'body', [0, 0.22, -0.6]],
  ['tail1', 'hips', [0, -0.02, -0.34]],
  ['tail2', 'tail1', [0, -0.28, -0.12]],
  ['hlU', 'hips', [0.18, -0.2, -0.02]],
  ['hlM', 'hlU', [0.01, -0.3, 0.16]],
  ['hlL', 'hlM', [-0.02, -0.38, -0.3]],
  ['hrU', 'hips', [-0.18, -0.2, -0.02]],
  ['hrM', 'hrU', [-0.01, -0.3, 0.16]],
  ['hrL', 'hrM', [0.02, -0.38, -0.3]],
];
const BI = new Map(BONE_DEF.map((b, i) => [b[0], i]));
const ABS = new Map<string, THREE.Vector3>();
for (const [n, p, o] of BONE_DEF) ABS.set(n, (p ? ABS.get(p)!.clone() : new THREE.Vector3()).add(new THREE.Vector3(...o)));
/** ponto do casco (base) de cada pata no repouso */
const HOOF: Record<string, THREE.Vector3> = {
  fl: new THREE.Vector3(0.16, 0, 0.64), fr: new THREE.Vector3(-0.16, 0, 0.64),
  hl: new THREE.Vector3(0.16, 0, -0.68), hr: new THREE.Vector3(-0.16, 0, -0.68),
};

export interface Coat {
  body: [number, number, number];
  dark: [number, number, number]; // crina, cauda, canelas
  socks: number; // 0..1 meias brancas
  blaze: boolean;
}
export const COATS: Coat[] = [
  { body: [0.36, 0.2, 0.11], dark: [0.07, 0.055, 0.045], socks: 0, blaze: true }, // baio
  { body: [0.5, 0.27, 0.13], dark: [0.42, 0.22, 0.1], socks: 0.6, blaze: false }, // alazão
  { body: [0.09, 0.075, 0.07], dark: [0.04, 0.035, 0.03], socks: 0, blaze: false }, // preto
  { body: [0.62, 0.6, 0.57], dark: [0.3, 0.29, 0.28], socks: 0, blaze: false }, // tordilho
  { body: [0.56, 0.44, 0.28], dark: [0.1, 0.08, 0.06], socks: 0.3, blaze: true }, // lobuno/baio claro
];

interface V {
  p: THREE.Vector3;
  c: [number, number, number];
  b: [number, number];
  w: number; // peso do 2º osso
}

function loft(vs: V[], idx: number[], path: THREE.Vector3[], w: number[], h: number[], seg: number, attr: (p: THREE.Vector3, t: number, a: number) => Omit<V, 'p'>, up = new THREE.Vector3(0, 1, 0), caps = true) {
  const start = vs.length;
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
      vs.push({ p, ...attr(p, t, a) });
    }
  }
  for (let i = 0; i < path.length - 1; i++)
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      const a = start + i * seg + s, a1 = start + i * seg + s1, b = a + seg, b1 = a1 + seg;
      idx.push(a, a1, b, a1, b1, b);
    }
  if (!caps) return;
  for (const end of [0, path.length - 1]) {
    const c = vs.length;
    vs.push({ p: path[end].clone(), ...attr(path[end], end ? 1 : 0, 0) });
    for (let s = 0; s < seg; s++) {
      const a = start + end * seg + s, a1 = start + end * seg + ((s + 1) % seg);
      if (end === 0) idx.push(c, a1, a);
      else idx.push(c, a, a1);
    }
  }
}
const ss = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerpArr = (xs: number[], ys: number[], x: number) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys[ys.length - 1];
};
const mix3 = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Geometria do cavalo (pelagem por vértice, pesos de 2 ossos). */
export function buildHorseGeometry(coat: Coat, lod: 0 | 1 = 0): THREE.BufferGeometry {
  const vs: V[] = [], idx: number[] = [];
  const q = lod === 0 ? 1 : 0.55;
  const seg = Math.round(28 * q);
  const B = (n: string) => BI.get(n)!;
  const shade = (p: THREE.Vector3, k = 1): [number, number, number] => {
    // ventre um pouco mais claro, dorso mais escuro (pelagem natural)
    const v = 0.9 + 0.12 * ss(1.4, 0.95, p.y);
    return [coat.body[0] * v * k, coat.body[1] * v * k, coat.body[2] * v * k];
  };
  // ---- barril (peito → garupa)
  const zs = [-1.02, -0.92, -0.78, -0.55, -0.25, 0.05, 0.35, 0.6, 0.78, 0.9];
  const ws = [0.05, 0.19, 0.27, 0.3, 0.29, 0.29, 0.29, 0.27, 0.2, 0.07];
  const hs = [0.06, 0.23, 0.32, 0.35, 0.37, 0.39, 0.4, 0.37, 0.27, 0.09];
  const cy = [1.28, 1.3, 1.31, 1.29, 1.22, 1.2, 1.22, 1.27, 1.24, 1.2];
  const nB = Math.round(34 * q);
  const path: THREE.Vector3[] = [], W: number[] = [], H: number[] = [];
  for (let i = 0; i <= nB; i++) {
    const z = -1.02 + (1.92 * i) / nB;
    path.push(new THREE.Vector3(0, lerpArr(zs, cy, z), z));
    W.push(lerpArr(zs, ws, z));
    H.push(lerpArr(zs, hs, z));
  }
  loft(vs, idx, path, W, H, seg, (p) => ({ c: shade(p), b: [B('hips'), B('chest')], w: ss(-0.45, 0.25, p.z) }));
  // ---- pescoço (arqueado, largo na base) e crina
  const nPts = [new THREE.Vector3(0, 1.36, 0.62), new THREE.Vector3(0, 1.5, 0.82), new THREE.Vector3(0, 1.68, 0.98), new THREE.Vector3(0, 1.84, 1.1), new THREE.Vector3(0, 1.93, 1.17)];
  loft(vs, idx, nPts, [0.2, 0.16, 0.12, 0.1, 0.09], [0.3, 0.24, 0.18, 0.14, 0.12], Math.round(16 * q), (p, t) => ({ c: shade(p), b: [t < 0.45 ? B('neck1') : B('neck2'), t < 0.45 ? B('chest') : B('neck1')], w: t < 0.45 ? 1 - t / 0.45 : 1 - (t - 0.45) / 0.55 }));
  // crina: lâmina escura sobre o pescoço
  const mane: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    mane.push(new THREE.Vector3(0.02, 1.58 + t * 0.38 + Math.sin(t * Math.PI) * 0.06, 0.62 + t * 0.56));
  }
  loft(vs, idx, mane, mane.map((_, i) => 0.03 + (i % 2) * 0.008), mane.map((_, i) => 0.09 - i * 0.004), 6, (_p, t) => ({ c: coat.dark, b: [t < 0.5 ? B('neck1') : B('neck2'), B('neck1')], w: 0 }));
  // ---- cabeça: fronte, chanfro e focinho, orientada para frente-baixo
  const hPts: THREE.Vector3[] = [], hw: number[] = [], hh: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    hPts.push(new THREE.Vector3(0, 1.98 - t * 0.42, 1.13 + t * 0.36));
    hw.push(0.095 - t * 0.035 + (t > 0.85 ? (t - 0.85) * 0.2 : 0));
    hh.push(t < 0.25 ? 0.12 + t * 0.1 : 0.145 - (t - 0.25) * 0.11);
  }
  loft(vs, idx, hPts, hw, hh, Math.round(14 * q), (p, t, a) => {
    const side = Math.cos(a), upv = Math.sin(a);
    const eye = t > 0.16 && t < 0.26 && Math.abs(side) > 0.8 && upv > 0.0;
    const muzzle = t > 0.82;
    const blaze = coat.blaze && Math.abs(side) < 0.35 && upv > 0.3 && t > 0.05 && t < 0.85;
    let c = shade(p);
    if (muzzle) c = mix3(c, [0.12, 0.1, 0.09], 0.7);
    if (blaze) c = [0.82, 0.8, 0.76];
    if (eye) c = [0.03, 0.025, 0.02];
    return { c, b: [B('head'), B('head')], w: 0 };
  }, new THREE.Vector3(0, 0, 1));
  // orelhas
  for (const s of [1, -1]) {
    const e = [new THREE.Vector3(s * 0.06, 2.05, 1.14), new THREE.Vector3(s * 0.075, 2.15, 1.13), new THREE.Vector3(s * 0.08, 2.22, 1.12)];
    loft(vs, idx, e, [0.03, 0.025, 0.004], [0.02, 0.016, 0.003], 6, (p) => ({ c: shade(p, 0.85), b: [B(s > 0 ? 'earL' : 'earR'), B('head')], w: 0 }), new THREE.Vector3(0, 0, 1));
  }
  // topete
  loft(vs, idx, [new THREE.Vector3(0, 2.02, 1.12), new THREE.Vector3(0, 1.94, 1.22), new THREE.Vector3(0, 1.86, 1.27)], [0.05, 0.04, 0.01], [0.02, 0.02, 0.01], 5, () => ({ c: coat.dark, b: [B('head'), B('head')], w: 0 }));
  // ---- cauda: inserção curta e longa cauda de crina
  const tPts = [new THREE.Vector3(0, 1.36, -0.98), new THREE.Vector3(0, 1.28, -1.12), new THREE.Vector3(0, 1.04, -1.2), new THREE.Vector3(0, 0.78, -1.22), new THREE.Vector3(0, 0.6, -1.2)];
  loft(vs, idx, tPts, [0.07, 0.09, 0.11, 0.1, 0.03], [0.06, 0.07, 0.07, 0.06, 0.02], 8, (_p, t) => ({ c: coat.dark, b: [t < 0.3 ? B('tail1') : B('tail2'), B('tail1')], w: t < 0.3 ? 0 : 1 - Math.min(1, (t - 0.3) * 3) }), new THREE.Vector3(0, 0, -1));
  // ---- patas com articulações (cotovelo/joelho/boleto; jarrete nas traseiras)
  const legs: { pre: string; s: number; pts: THREE.Vector3[]; r: number[] }[] = [];
  for (const s of [1, -1]) {
    const x = s * 0.17;
    legs.push({ pre: s > 0 ? 'fl' : 'fr', s, pts: [new THREE.Vector3(x, 1.24, 0.66), new THREE.Vector3(x, 1.02, 0.6), new THREE.Vector3(x * 0.97, 0.84, 0.56), new THREE.Vector3(x * 0.96, 0.62, 0.57), new THREE.Vector3(x * 0.95, 0.48, 0.58), new THREE.Vector3(x * 0.95, 0.3, 0.59), new THREE.Vector3(x * 0.94, 0.15, 0.6), new THREE.Vector3(x * 0.94, 0.07, 0.62), new THREE.Vector3(x * 0.94, 0.0, 0.64)], r: [0.15, 0.13, 0.085, 0.065, 0.058, 0.042, 0.048, 0.05, 0.055] });
    legs.push({ pre: s > 0 ? 'hl' : 'hr', s, pts: [new THREE.Vector3(s * 0.17, 1.26, -0.6), new THREE.Vector3(s * 0.19, 1.05, -0.55), new THREE.Vector3(s * 0.19, 0.93, -0.48), new THREE.Vector3(s * 0.18, 0.74, -0.62), new THREE.Vector3(s * 0.17, 0.55, -0.77), new THREE.Vector3(s * 0.16, 0.34, -0.74), new THREE.Vector3(s * 0.16, 0.15, -0.72), new THREE.Vector3(s * 0.16, 0.07, -0.7), new THREE.Vector3(s * 0.16, 0.0, -0.68)], r: [0.17, 0.16, 0.12, 0.085, 0.055, 0.044, 0.048, 0.05, 0.055] });
  }
  for (const L of legs) {
    const U = B(L.pre + 'U'), Mm = B(L.pre + 'M'), Lo = B(L.pre + 'L');
    const top = L.pre[0] === 'f' ? 'chest' : 'hips';
    const j1 = L.pts[2].y, j2 = L.pts[4].y;
    const sock = coat.socks > 0 && (L.s > 0) === (L.pre[0] === 'h');
    loft(vs, idx, L.pts, L.r, L.r.map((r) => r * 1.12), Math.round(12 * q), (p) => {
      const hoof = p.y < 0.06;
      const lower = ss(0.55, 0.35, p.y);
      let c = mix3(shade(p), coat.dark, lower * 0.85);
      if (sock && p.y < 0.3 * coat.socks + 0.1) c = [0.8, 0.78, 0.74];
      if (hoof) c = [0.1, 0.09, 0.085];
      // pesos: topo → osso do tronco; segmentos → U, M, L com transição suave nas articulações
      if (p.y > L.pts[1].y) return { c, b: [U, B(top)], w: ss(L.pts[1].y, L.pts[0].y, p.y) * 0.7 };
      if (p.y > j1) return { c, b: [U, Mm], w: ss(j1 + 0.07, j1 - 0.02, p.y) };
      if (p.y > j2) return { c, b: [Mm, Lo], w: ss(j2 + 0.06, j2 - 0.02, p.y) };
      return { c, b: [Lo, Lo], w: 0 };
    }, new THREE.Vector3(0, 0, 1));
  }
  // ---- geometria
  const N = vs.length;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
  const lin = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const v = vs[i];
    pos.set([v.p.x, v.p.y, v.p.z], i * 3);
    // pelagem definida em sRGB → atributo de cor em espaço linear
    lin.setRGB(v.c[0], v.c[1], v.c[2], THREE.SRGBColorSpace);
    col.set([lin.r, lin.g, lin.b], i * 3);
    si.set([v.b[0], v.b[1], 0, 0], i * 4);
    sw.set([1 - v.w, v.w, 0, 0], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ arreios
export interface TackOpts {
  blanket: THREE.Color;
  barding?: THREE.Color; // cavalaria pesada: caparazão
  pack?: boolean; // cangalhas
}
/** Sela, manta, rédeas/cabeçada (fixas aos ossos) — peças simples, materiais compartilhados. */
/**
 * Faixa curva que abraça o barril (manta, sela, caparazão): ângulo ±aMax a partir do dorso,
 * comprimento zLen; raios ligeiramente maiores que o corpo.
 */
function wrapPatch(rx: number, ry: number, zLen: number, aMax: number, thick = 0.02, flare = 0) {
  const g = new THREE.BufferGeometry();
  const nA = 14, nZ = 6;
  const pos: number[] = [], idx: number[] = [];
  for (let iz = 0; iz <= nZ; iz++)
    for (let ia = 0; ia <= nA; ia++) {
      const z = -zLen / 2 + (iz / nZ) * zLen;
      const a = -aMax + (ia / nA) * aMax * 2;
      const taper = 1 - 0.12 * Math.pow(Math.abs(z) / (zLen / 2), 2);
      const k = 1 + flare * Math.pow(Math.abs(a) / aMax, 2);
      pos.push(Math.sin(a) * rx * taper * k + 0, Math.cos(a) * ry * taper, z);
    }
  for (let iz = 0; iz < nZ; iz++)
    for (let ia = 0; ia < nA; ia++) {
      const p = iz * (nA + 1) + ia;
      idx.push(p, p + nA + 1, p + 1, p + 1, p + nA + 1, p + nA + 2);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  void thick;
  return g;
}

/** Sela, manta, rédeas/cabeçada (presas aos ossos) — peças simples, materiais compartilhados. */
function tack(bones: Map<string, THREE.Bone>, o: TackOpts, mats: HorseMats) {
  const chest = bones.get('chest')!, head = bones.get('head')!, hips = bones.get('hips')!;
  // centro do barril no referencial do osso do peito (barril em y ≈ 1,2 abs; peito em 1,43 abs, z 0,45)
  const BX = (y: number, z: number) => new THREE.Vector3(0, y - 1.43, z - 0.45);
  const blanketMat = mats.cloth.clone();
  blanketMat.color.copy(o.blanket);
  blanketMat.side = THREE.DoubleSide;
  // manta colorida com franja dourada
  const blanket = new THREE.Mesh(wrapPatch(0.31, 0.41, 0.72, 0.8, 0.02, 0.05), blanketMat);
  blanket.position.copy(BX(1.215, 0.02));
  blanket.castShadow = true;
  chest.add(blanket);
  // sela de couro (assento, arção e patilha)
  const seat = new THREE.Mesh(wrapPatch(0.315, 0.425, 0.55, 0.62), mats.leather);
  seat.material = mats.leather.clone();
  (seat.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  seat.position.copy(BX(1.22, 0.05));
  seat.castShadow = true;
  chest.add(seat);
  const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 10, Math.PI), mats.leather);
  pommel.position.copy(BX(1.63, 0.3));
  chest.add(pommel);
  const cantle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 12, Math.PI), mats.leather);
  cantle.position.copy(BX(1.63, -0.2));
  chest.add(cantle);
  // cilha e estribos
  const girth = new THREE.Mesh(wrapPatch(0.33, 0.43, 0.08, Math.PI * 0.98), mats.leather);
  girth.position.copy(BX(1.2, 0.22));
  chest.add(girth);
  for (const s of [1, -1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.035), mats.leather);
    strap.position.copy(BX(1.25, 0.1)).add(new THREE.Vector3(s * 0.33, 0, 0));
    strap.rotation.z = s * 0.06;
    chest.add(strap);
    const stir = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 4, 10), mats.iron);
    stir.position.copy(BX(1.0, 0.1)).add(new THREE.Vector3(s * 0.345, 0, 0));
    stir.rotation.y = Math.PI / 2;
    chest.add(stir);
  }
  // peitoral (correia no peito)
  const breast = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.015, 4, 18, Math.PI * 1.1), mats.leather);
  breast.position.copy(BX(1.22, 0.62));
  breast.rotation.set(-0.3, 0, Math.PI * 1.45);
  chest.add(breast);
  // cabeçada e freio
  const brow = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 4, 14), mats.leather);
  brow.position.set(0, 0.02, 0.0);
  brow.rotation.x = Math.PI / 2 - 0.45;
  head.add(brow);
  const nose = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.009, 4, 14), mats.leather);
  nose.position.set(0, -0.2, 0.25);
  nose.rotation.x = Math.PI / 2 - 0.6;
  head.add(nose);
  if (o.barding) {
    const bm = mats.cloth.clone();
    bm.color.copy(o.barding);
    bm.side = THREE.DoubleSide;
    // caparazão: pano largo que cai pelos flancos (sem cobrir o assento)
    const cap = new THREE.Mesh(wrapPatch(0.335, 0.43, 1.35, Math.PI * 0.62, 0.02, 0.35), bm);
    cap.position.copy(BX(1.17, -0.05));
    cap.castShadow = true;
    chest.add(cap);
    const crupper = new THREE.Mesh(wrapPatch(0.33, 0.4, 0.7, Math.PI * 0.7, 0.02, 0.3), bm);
    crupper.position.set(0, -0.24, -0.15);
    hips.add(crupper);
    const chanfron = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.025, 0.4), mats.iron);
    chanfron.position.set(0, 0.02, 0.17);
    chanfron.rotation.x = 0.6;
    head.add(chanfron);
  }
  if (o.pack) {
    for (const s of [1, -1]) {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.42, 10), mats.wicker);
      pan.position.copy(BX(1.15, -0.05)).add(new THREE.Vector3(s * 0.48, 0, 0));
      pan.castShadow = true;
      chest.add(pan);
    }
  }
}

export interface HorseMats {
  coat: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  wicker: THREE.MeshStandardMaterial;
}
let MATS: HorseMats | null = null;
export function horseMats(): HorseMats {
  if (MATS) return MATS;
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  patchMaterial(coat, {});
  MATS = {
    coat,
    leather: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.7 }), {}) as THREE.MeshStandardMaterial,
    iron: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8a8e92, roughness: 0.4, metalness: 0.8 }), {}) as THREE.MeshStandardMaterial,
    cloth: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), {}) as THREE.MeshStandardMaterial,
    wicker: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x9a7a4a, roughness: 1 }), {}) as THREE.MeshStandardMaterial,
  };
  return MATS;
}
const geoCache = new Map<number, THREE.BufferGeometry>();

// ------------------------------------------------------------------ marchas
type Gait = { duty: number; stride: number; offs: [number, number, number, number]; lift: number; bob: number; pitch: number; nod: number };
// ordem das patas: fl, fr, hl, hr — fase de pouso de cada uma no ciclo
const WALK: Gait = { duty: 0.62, stride: 1.65, offs: [0.25, 0.75, 0.0, 0.5], lift: 0.14, bob: 0.018, pitch: 1.2, nod: 5 };
const TROT: Gait = { duty: 0.44, stride: 2.7, offs: [0.0, 0.5, 0.5, 0.0], lift: 0.22, bob: 0.05, pitch: 1.0, nod: 1.5 };
const GALLOP: Gait = { duty: 0.34, stride: 5.4, offs: [0.6, 0.5, 0.1, 0.0], lift: 0.3, bob: 0.07, pitch: 5.5, nod: 9 };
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
  pitch: a.pitch + (b.pitch - a.pitch) * k,
  nod: a.nod + (b.nod - a.nod) * k,
});

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();

/**
 * Cavalo animado: SkinnedMesh + esqueleto; `update(dt, speed, yawRate, ground)` escolhe e mistura as
 * marchas pela velocidade real, planta os cascos no chão (IK) e move dorso, pescoço, cabeça e cauda.
 */
export class Horse {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly bones = new Map<string, THREE.Bone>();
  private phase = 0;
  private gaitK = 0; // 0 = passo, 1 = trote, 2 = galope (contínuo)
  private t = Math.random() * 10;
  private lean = 0;
  dead = false;
  deathT = 0;
  /** ponto da sela no espaço do osso do peito (cavaleiro) */
  readonly saddleLocal = new THREE.Vector3(0, 0.2, -0.42);
  private restQ = new Map<string, THREE.Quaternion>();
  private graze = 0;
  private grazeT = 4 + Math.random() * 6;
  private tailSwish = 0;

  constructor(coatIdx: number, opts: TackOpts) {
    const coat = COATS[coatIdx % COATS.length];
    let geo = geoCache.get(coatIdx % COATS.length);
    if (!geo) {
      geo = buildHorseGeometry(coat);
      geoCache.set(coatIdx % COATS.length, geo);
    }
    const mats = horseMats();
    const list: THREE.Bone[] = [];
    for (const [n, p, o] of BONE_DEF) {
      const b = new THREE.Bone();
      b.name = n;
      b.position.set(...o);
      if (p) this.bones.get(p)!.add(b);
      this.bones.set(n, b);
      list.push(b);
    }
    this.mesh = new THREE.SkinnedMesh(geo, mats.coat);
    this.mesh.add(list[0]);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    for (const [n, b] of this.bones) this.restQ.set(n, b.quaternion.clone());
    tack(this.bones, opts, mats);
  }

  /** posição de mundo da sela e orientação do peito (para o cavaleiro) */
  saddle(outP: THREE.Vector3, outQ: THREE.Quaternion) {
    const c = this.bones.get('chest')!;
    c.updateWorldMatrix(true, false);
    outP.copy(this.saddleLocal).applyMatrix4(c.matrixWorld);
    c.getWorldQuaternion(outQ);
    return outP;
  }
  /** ponto do freio (rédeas) */
  bit(out: THREE.Vector3) {
    const h = this.bones.get('head')!;
    h.updateWorldMatrix(true, false);
    return out.set(0, -0.18, 0.26).applyMatrix4(h.matrixWorld);
  }

  private setRot(n: string, x: number, y = 0, z = 0) {
    const b = this.bones.get(n)!;
    _q.setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
    b.quaternion.copy(this.restQ.get(n)!).multiply(_q);
  }

  /**
   * IK de uma pata no plano sagital: o casco vai ao alvo (coordenadas do root) e a pata dobra no
   * sentido anatômico (cotovelo/joelho para trás nas dianteiras; jarrete para trás nas traseiras).
   */
  private leg(pre: string, foot: THREE.Vector3, flex: number) {
    const U = this.bones.get(pre + 'U')!, M = this.bones.get(pre + 'M')!, L = this.bones.get(pre + 'L')!;
    const front = pre[0] === 'f';
    // comprimentos (repouso)
    const lU = M.position.length(), lM = L.position.length();
    const lowRest = HOOF[pre].clone().sub(ABS.get(pre + 'L')!);
    const lL = lowRest.length();
    // osso L: em apoio quase vertical; no balanço dobra (dianteira: casco para trás; traseira: para trás também, pelo jarrete)
    const lowAng = Math.atan2(lowRest.z, -lowRest.y) + (front ? 1 : 0.6) * flex;
    // posição do joelho/jarrete (root) a partir do casco
    const knee = new THREE.Vector3(foot.x, foot.y + Math.cos(lowAng) * lL, foot.z - Math.sin(lowAng) * lL);
    // ombro/quadril em coordenadas do root (o tronco já foi posicionado)
    U.parent!.updateWorldMatrix(true, false);
    this.root.updateWorldMatrix(true, false);
    _m.copy(this.root.matrixWorld).invert().multiply(U.parent!.matrixWorld);
    const top = U.position.clone().applyMatrix4(_m);
    // IK de 2 ossos (top → meio → joelho)
    const d = knee.clone().sub(top);
    const dist = Math.min(d.length(), (lU + lM) * 0.999);
    const dyz = Math.hypot(d.y, d.z);
    const base = Math.atan2(d.z, -d.y); // ângulo a partir da vertical para baixo (positivo = para frente)
    const cosA = (lU * lU + dist * dist - lM * lM) / (2 * lU * dist);
    const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
    // dianteira: o cotovelo dobra para trás (meio atrás da reta); traseira: soldra para frente
    const aU = base + (front ? -A : A);
    const mid = top.clone().add(new THREE.Vector3(0, -Math.cos(aU) * lU, Math.sin(aU) * lU));
    void dyz;
    // ângulos desejados (root) de cada segmento; converte para rotações locais em x
    const angOf = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.z - from.z, -(to.y - from.y));
    const restU = Math.atan2(M.position.z, -M.position.y);
    const restM = Math.atan2(L.position.z, -L.position.y);
    const parentPitch = this.pitchOf(U.parent as THREE.Bone);
    const wantU = angOf(top, mid), wantM = angOf(mid, knee), wantL = lowAng;
    // rotação em x: ângulo positivo leva o osso para frente (+z) → rotação negativa em x
    const rU = wantU - restU - parentPitch;
    this.setRot(pre + 'U', -rU);
    const rM = wantM - restM - (wantU - restU);
    this.setRot(pre + 'M', -rM);
    const restL = Math.atan2(lowRest.z, -lowRest.y);
    const rL = wantL - restL - (wantM - restM);
    this.setRot(pre + 'L', -rL);
  }
  /** inclinação acumulada (rad, + = frente desce) de um osso do tronco em relação ao root */
  private pitchOf(b: THREE.Bone) {
    let p = 0;
    let o: THREE.Object3D | null = b;
    while (o && o !== this.mesh) {
      const e = new THREE.Euler().setFromQuaternion((o as THREE.Bone).quaternion, 'XYZ');
      p += -e.x;
      o = o.parent;
    }
    return p;
  }

  /**
   * @param speed velocidade real (m/s)  @param yawRate rad/s (curvas)  @param ground altura do terreno
   * em coordenadas de mundo (para plantar os cascos em declives)
   */
  update(dt: number, speed: number, yawRate: number, ground: (x: number, z: number) => number, mode: 'normal' | 'rear' = 'normal') {
    this.t += dt;
    if (this.dead) return this.updateDeath(dt);
    // marcha contínua pela velocidade (passo < 2,2 m/s < trote < 4,8 m/s < galope)
    const wantK = speed < 2.2 ? 0 : speed < 4.8 ? 1 : 2;
    this.gaitK += (wantK - this.gaitK) * Math.min(1, dt * 2.5);
    const g = this.gaitK < 1 ? lerpG(WALK, TROT, this.gaitK) : lerpG(TROT, GALLOP, this.gaitK - 1);
    const moving = speed > 0.08;
    const f = moving ? speed / g.stride : 0;
    this.phase = (this.phase + f * dt) % 1;
    const ph = this.phase;
    const move = Math.min(1, speed / 0.6);
    // ---- tronco: balanço vertical, arfagem e inclinação nas curvas
    const body = this.bones.get('body')!;
    const cyc = Math.PI * 2 * ph;
    const beats = this.gaitK < 0.5 ? 2 : this.gaitK < 1.5 ? 2 : 1;
    const bob = -g.bob * move * Math.cos(cyc * beats) - (this.gaitK > 1.5 ? 0.04 * move : 0);
    const breath = Math.sin(this.t * 1.6) * 0.004;
    body.position.y = 1.18 + bob + breath;
    const pitch = (g.pitch * move * Math.sin(cyc) * Math.PI) / 180;
    this.lean += (THREE.MathUtils.clamp(-yawRate * speed * 0.05, -0.18, 0.18) - this.lean) * Math.min(1, dt * 4);
    // declive: o tronco acompanha a inclinação do terreno entre patas dianteiras e traseiras
    this.root.updateWorldMatrix(true, false);
    const fw = _v.set(0, 0, 0.66).applyMatrix4(this.root.matrixWorld), bw = _v2.set(0, 0, -0.68).applyMatrix4(this.root.matrixWorld);
    const slope = Math.atan2(ground(fw.x, fw.z) - ground(bw.x, bw.z), 1.34);
    this.setRot('body', -slope + pitch, 0, this.lean);
    // ---- patas
    const pres = ['fl', 'fr', 'hl', 'hr'] as const;
    pres.forEach((pre, i) => {
      const hoof = HOOF[pre];
      const target = hoof.clone();
      let flex = 0;
      if (moving) {
        let lp = (ph - g.offs[i] + 1) % 1; // 0 = pousa
        const S = (speed * g.duty) / Math.max(1e-3, f); // deslocamento do corpo durante o apoio
        if (lp < g.duty) {
          // apoio: o casco fica parado no chão enquanto o corpo avança
          target.z += S * (0.5 - lp / g.duty);
        } else {
          const s = (lp - g.duty) / (1 - g.duty);
          target.z += S * (-0.5 + s);
          target.y += g.lift * Math.sin(Math.PI * s) * (0.6 + 0.4 * move);
          flex = (pre[0] === 'f' ? 1.25 : 0.9) * Math.sin(Math.PI * Math.min(1, s * 1.25)) * Math.min(1, 0.4 + this.gaitK * 0.4);
        }
        lp = 0;
        void lp;
      } else if (mode === 'rear') {
        flex = 0;
      }
      // altura do chão sob o casco (declives)
      const wp = target.clone().applyMatrix4(this.root.matrixWorld);
      target.y += ground(wp.x, wp.z) - this.root.position.y;
      this.leg(pre, target, flex);
    });
    // ---- pescoço e cabeça: aceno no passo/galope, firme no trote; pastar quando parado
    if (!moving) {
      this.grazeT -= dt;
      if (this.grazeT <= 0) {
        this.graze = this.graze > 0.5 ? 0 : 1;
        this.grazeT = this.graze ? 3 + Math.random() * 4 : 5 + Math.random() * 8;
      }
    } else this.graze = 0;
    const gz = (this._gz += (this.graze - this._gz) * Math.min(1, dt * 1.2));
    const nod = (g.nod * move * Math.sin(cyc * (this.gaitK > 1.5 ? 1 : 2) + 0.6) * Math.PI) / 180;
    this.setRot('neck1', nod * 0.5 - gz * 0.55 + (this.gaitK > 1.5 ? -0.12 * move : 0), Math.sin(this.t * 0.3) * 0.04 * (1 - move));
    this.setRot('neck2', nod * 0.6 - gz * 0.45);
    this.setRot('head', -nod * 0.4 + gz * 0.65 + Math.sin(this.t * 2.3) * 0.02);
    this.setRot('earL', Math.sin(this.t * 0.9) * 0.15, 0, 0.1 + Math.sin(this.t * 0.37) * 0.15);
    this.setRot('earR', Math.sin(this.t * 1.1 + 1) * 0.15, 0, -0.1 - Math.sin(this.t * 0.41) * 0.15);
    // ---- cauda: espanta moscas parado, ergue-se no galope
    this.tailSwish += dt * (moving ? 2 : 1.3);
    const sw = moving ? 0.1 : 0.32 * Math.max(0, Math.sin(this.tailSwish * 0.7)) ;
    this.setRot('tail1', -0.25 * Math.max(0, this.gaitK - 1) * move, Math.sin(this.tailSwish * 2.6) * sw);
    this.setRot('tail2', 0.15 * move, Math.sin(this.tailSwish * 2.6 - 0.8) * sw * 1.4);
    this.setRot('chest', 0);
    this.setRot('hips', 0);
  }
  private _gz = 0;

  /** queda: o cavalo tomba de lado e assenta no chão */
  private updateDeath(dt: number) {
    this.deathT += dt;
    const k = Math.min(1, this.deathT / 1.6);
    const e = k * k * (3 - 2 * k);
    const body = this.bones.get('body')!;
    body.position.y = 1.18 - e * 0.82;
    this.setRot('body', 0.05 * e, 0, e * 1.35);
    for (const pre of ['fl', 'fr', 'hl', 'hr']) {
      this.setRot(pre + 'U', (pre[0] === 'f' ? -0.6 : 0.5) * e);
      this.setRot(pre + 'M', 0.4 * e);
    }
    this.setRot('neck1', 0.3 * e, 0, 0.3 * e);
    this.setRot('head', -0.2 * e);
  }
}

export { BI as HORSE_BONES };
