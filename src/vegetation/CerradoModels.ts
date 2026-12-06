import * as THREE from 'three';
import { RNG } from '../utils/random';
import { saturate, smoothstep, lerp } from '../utils/math';
import { GeometryBuilder } from './GeometryBuilder';

/**
 * Modelos procedurais da vegetação do cerrado de altitude (Chapada): buriti, árvores tortuosas
 * (folhagem, quaresmeira roxa, pau-santo claro), canela-de-ema, arbustos nativos, chuveirinho,
 * bromélia, flores, ciperáceas das veredas e touceiras de capim. Proporções reais; folhagem em
 * cards com textura alfa (atlas `cerrado_atlas.webp`), normais volumétricas e AO por vértice.
 */

/** Células do atlas do cerrado (4x4; ver scripts/textures/cerrado.ts). */
export const CCELL = {
  grassGold: 0,
  grassGreen: 1,
  grassSeed: 2,
  grassTopGold: 3,
  palmFan: 4,
  palmDead: 5,
  vellozia: 6,
  chuveirinho: 7,
  broadleaf: 8,
  purpleFlower: 9,
  pinkFlower: 10,
  shrubLeaves: 11,
  fieldFlowers: 12,
  veredaSedge: 13,
  grassTopGreen: 14,
  bromelia: 15,
} as const;

/** UV de uma célula do atlas do cerrado (4×4, textura com flipY). [u0, vBase, u1, vTopo] */
export function cerradoRect(cell: number, half?: 'top' | 'bottom'): [number, number, number, number] {
  const col = cell % 4, row = Math.floor(cell / 4);
  const p = 7 / 2048;
  const u0 = col / 4 + p, u1 = (col + 1) / 4 - p;
  const vTop = 1 - row / 4 - p, vBot = 1 - (row + 1) / 4 + p;
  const vMid = (vTop + vBot) / 2;
  if (half === 'top') return [u0, vMid, u1, vTop];
  if (half === 'bottom') return [u1, vMid, u0, vBot];
  return [u0, vBot, u1, vTop];
}

export interface CerradoTreeGeometry {
  bark: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
}

const UP = new THREE.Vector3(0, 1, 0);
const BARK_U: [number, number] = [0.0, 0.5];
const upN = (k: number) => (_p: THREE.Vector3, n: THREE.Vector3) => n.clone().multiplyScalar(1 - k).add(new THREE.Vector3(0, k, 0)).normalize();
const sideOf = (d: THREE.Vector3) => {
  const s = new THREE.Vector3().crossVectors(d, UP);
  if (s.lengthSq() < 1e-4) s.set(1, 0, 0);
  return s.normalize();
};

/**
 * Buriti (Mauritia flexuosa): estipe reto, cinza, com cicatrizes anelares; coroa de folhas em
 * leque (costapalmadas) sobre pecíolos longos, as mais novas eretas e as velhas abertas; saia de
 * folhas secas pendentes sob a coroa. Altura do estipe 11–16 m.
 */
export function buriti(seed: number, lod: number): CerradoTreeGeometry {
  const rng = new RNG(seed);
  const bark = new GeometryBuilder();
  const fol = new GeometryBuilder();
  const T = rng.range(11, 15.5);
  const segs = lod === 0 ? 10 : lod === 1 ? 5 : 3;
  const lean = new THREE.Vector3(rng.gauss() * 0.02, 0, rng.gauss() * 0.02);
  const path: THREE.Vector3[] = [];
  const radii: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = t * T;
    path.push(new THREE.Vector3(lean.x * y + Math.sin(t * 2.6) * 0.08, y, lean.z * y));
    // estipe com leve engrossamento no meio e base alargada
    radii.push(0.23 * (1 + 0.1 * Math.sin(t * Math.PI) + 0.35 * Math.exp(-y * 1.4)) * (1 - 0.12 * t));
  }
  const top = path[segs].clone();
  const bendAt = (p: THREE.Vector3) => 0.25 * Math.pow(saturate(p.y / T), 2);
  bark.tube({
    path,
    radii,
    sides: lod === 0 ? 9 : lod === 1 ? 6 : 4,
    uRange: BARK_U,
    vScale: 2.2,
    color: (p) => {
      // cicatrizes anelares das folhas antigas
      const ring = 0.9 + 0.1 * Math.sin(p.y * 7.5);
      const k = (0.8 + 0.2 * smoothstep(0, 2, p.y)) * ring;
      return [1.02 * k, 0.98 * k, 0.92 * k];
    },
    bend: bendAt,
  });
  const tipFlex = (p: THREE.Vector3) => bendAt(top) + 0.12 * Math.hypot(p.x - top.x, p.z - top.z) + 0.05 * Math.max(0, p.y - top.y);
  // coroa
  const nLive = lod === 0 ? 17 : lod === 1 ? 11 : 7;
  let az = rng.next() * Math.PI * 2;
  for (let i = 0; i < nLive; i++) {
    az += 2.39996 + rng.gauss() * 0.15;
    const age = i / (nLive - 1); // 0 = jovem (ereta) … 1 = velha (aberta)
    const elev = lerp(1.25, 0.15, age) + rng.gauss() * 0.08;
    const d = new THREE.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
    const PL = rng.range(2.2, 3.3) * (lod === 2 ? 0.9 : 1);
    const base = top.clone().add(new THREE.Vector3(0, -0.2 + rng.gauss() * 0.08, 0));
    // pecíolo arqueado (cai um pouco na ponta)
    const tip = base.clone().addScaledVector(d, PL);
    tip.y -= PL * 0.12 * age;
    if (lod < 2) {
      const mid = base.clone().lerp(tip, 0.5);
      mid.y += 0.15;
      bark.tube({ path: [base, mid, tip], radii: [0.07, 0.05, 0.035], sides: lod === 0 ? 4 : 3, uRange: BARK_U, vScale: 1.2, color: () => [0.78, 0.82, 0.62], bend: tipFlex });
    }
    // leque: o centro pintado na célula (66% da altura) fica na ponta do pecíolo
    const F = rng.range(2.9, 3.6);
    const dir = tip.clone().sub(base).normalize();
    // o leque fica perpendicular ao pecíolo, de frente para fora/cima (vista frontal do leque)
    const fanUp = new THREE.Vector3().copy(dir).multiplyScalar(-0.35).add(new THREE.Vector3(0, 1, 0)).normalize();
    const out = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    const axis = fanUp.clone().lerp(dir, 0.55).normalize();
    const side = new THREE.Vector3().crossVectors(axis, out).normalize();
    if (side.lengthSq() < 1e-4) side.copy(sideOf(axis));
    const cardBase = tip.clone().addScaledVector(axis, -F * 0.66);
    const shade = (p: THREE.Vector3): [number, number, number] => {
      const r = Math.hypot(p.x - top.x, p.z - top.z);
      const k = (0.62 + 0.38 * saturate(r / 4)) * (0.85 + 0.15 * saturate((p.y - top.y + 1) / 3));
      return [k, k, k];
    };
    const crownN = (p: THREE.Vector3, cn: THREE.Vector3) => {
      const v = p.clone().sub(top);
      v.y = v.y * 0.6 + 1.2;
      return v.normalize().multiplyScalar(0.65).addScaledVector(cn, 0.35).normalize();
    };
    fol.card({ base: cardBase, axis: axis.clone().multiplyScalar(F), side, width: F * 1.05, cell: CCELL.palmFan, rect: cerradoRect(CCELL.palmFan), rows: lod === 0 ? 4 : 2, droop: F * 0.18 * (0.4 + age), normal: crownN, color: shade, bend: tipFlex, phase: rng.next() * 6.28 });
    // segundo plano cruzado (leque plissado, volume)
    if (lod === 0) {
      const side2 = side.clone().applyAxisAngle(axis, 1.15);
      fol.card({ base: cardBase.clone().addScaledVector(axis, F * 0.08), axis: axis.clone().multiplyScalar(F * 0.86), side: side2, width: F * 0.8, cell: CCELL.palmFan, rect: cerradoRect(CCELL.palmFan), rows: 3, droop: F * 0.15, normal: crownN, color: shade, bend: tipFlex, phase: rng.next() * 6.28 });
    }
  }
  // saia de folhas secas pendentes
  const nDead = lod === 0 ? 9 : lod === 1 ? 5 : 3;
  for (let i = 0; i < nDead; i++) {
    const a = (i / nDead) * Math.PI * 2 + rng.gauss() * 0.3;
    const o = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const L = rng.range(2.4, 3.4);
    const attach = top.clone().addScaledVector(o, rng.range(0.35, 0.6)).add(new THREE.Vector3(0, -0.45 - rng.next() * 0.4, 0));
    const hang = new THREE.Vector3(o.x * 0.3, -1, o.z * 0.3).normalize();
    const base = attach.clone().addScaledVector(hang, L);
    fol.card({
      base,
      axis: attach.clone().sub(base),
      side: new THREE.Vector3(-o.z, 0, o.x),
      width: L * 0.75,
      cell: CCELL.palmDead,
      rect: cerradoRect(CCELL.palmDead),
      rows: 2,
      normal: (_p, cn) => o.clone().multiplyScalar(0.7).addScaledVector(cn, 0.3).normalize(),
      color: (p) => {
        const k = 0.55 + 0.35 * saturate((p.y - top.y + L) / L);
        return [k, k, k];
      },
      bend: (p) => bendAt(top) + 0.04 * (top.y - p.y),
      phase: rng.next() * 6.28,
    });
  }
  return { bark: bark.build(), foliage: fol.build() };
}

export type TwistedKind = 'green' | 'purple' | 'pink';
/** Espécies com silhueta própria (a folhagem verde varia por espécie). */
export type CerradoSpecies = 'tortuosa' | 'pauterra' | 'pequi' | 'lixeira' | 'barbatimao';
interface SpeciesForm {
  H: [number, number]; tilt: [number, number]; trunk: [number, number]; R: [number, number];
  nMain: [number, number]; el: [number, number]; limb: number; wiggle: number; subs: [number, number];
  tuft: [number, number]; flat: number; cards: number; cell?: number; tint: [number, number, number]; bark: [number, number, number];
}
/**
 * Silhuetas: pau-terra (tronco torto e alto, casca suberosa clara, copa aberta e irregular de folhas
 * grandes), pequi (tronco curto e grosso, copa larga, arredondada e densa, verde-escura), lixeira
 * (galhos baixos muito tortos e espalhados, folhas ásperas ralas, cinza-esverdeadas), barbatimão
 * (arvoreta fina, poucos galhos, copa achatada em guarda-chuva de folhagem miúda).
 */
const SPECIES: Record<CerradoSpecies, SpeciesForm> = {
  tortuosa: { H: [3.2, 5.6], tilt: [0.15, 0.45], trunk: [1.0, 1.9], R: [0.13, 0.2], nMain: [2, 4], el: [0.35, 0.9], limb: 1, wiggle: 0.3, subs: [1, 3], tuft: [1.3, 2.0], flat: 1, cards: 4, tint: [1, 1, 1], bark: [0.64, 0.58, 0.52] },
  pauterra: { H: [4.5, 7.0], tilt: [0.2, 0.5], trunk: [1.6, 2.6], R: [0.15, 0.22], nMain: [3, 4], el: [0.55, 1.05], limb: 0.9, wiggle: 0.42, subs: [1, 2], tuft: [1.2, 1.9], flat: 0.9, cards: 3, tint: [1.08, 1.06, 0.82], bark: [0.74, 0.69, 0.6] },
  pequi: { H: [6.0, 8.5], tilt: [0.04, 0.14], trunk: [0.9, 1.4], R: [0.22, 0.3], nMain: [4, 5], el: [0.38, 0.75], limb: 1.15, wiggle: 0.17, subs: [2, 3], tuft: [1.9, 2.6], flat: 0.85, cards: 5, tint: [0.72, 0.84, 0.7], bark: [0.52, 0.47, 0.42] },
  lixeira: { H: [3.0, 4.8], tilt: [0.45, 0.75], trunk: [0.5, 0.9], R: [0.12, 0.17], nMain: [3, 5], el: [0.08, 0.4], limb: 1.2, wiggle: 0.48, subs: [1, 2], tuft: [0.9, 1.3], flat: 0.8, cards: 3, tint: [0.92, 0.95, 0.86], bark: [0.6, 0.55, 0.5] },
  barbatimao: { H: [2.6, 4.2], tilt: [0.08, 0.28], trunk: [1.5, 2.3], R: [0.08, 0.12], nMain: [2, 3], el: [0.15, 0.4], limb: 0.85, wiggle: 0.28, subs: [1, 2], tuft: [1.4, 1.9], flat: 0.45, cards: 4, cell: CCELL.shrubLeaves, tint: [0.9, 0.98, 0.84], bark: [0.48, 0.42, 0.38] },
};

/**
 * Árvore tortuosa do cerrado (pequi, pau-terra, lobeira; quaresmeira roxa; pau-santo claro):
 * tronco baixo inclinado e sinuoso, casca grossa e suberosa, ramos abertos e retorcidos,
 * copa irregular em tufos nas pontas dos ramos. Altura 3–6 m, copa mais larga que alta.
 */
export function twistedTree(seed: number, lod: number, kind: TwistedKind, species: CerradoSpecies = 'tortuosa'): CerradoTreeGeometry {
  const rng = new RNG(seed);
  const bark = new GeometryBuilder();
  const fol = new GeometryBuilder();
  const F = SPECIES[species];
  const cell = kind === 'green' ? (F.cell ?? CCELL.broadleaf) : kind === 'purple' ? CCELL.purpleFlower : CCELL.pinkFlower;
  const barkTint: [number, number, number] = kind === 'pink' ? [0.78, 0.74, 0.68] : F.bark;
  const tint = kind === 'green' ? F.tint : ([1, 1, 1] as [number, number, number]);
  const tips: { p: THREE.Vector3; d: THREE.Vector3; s: number }[] = [];
  const H = rng.range(F.H[0], F.H[1]);
  const bendAt = (p: THREE.Vector3) => 0.05 * Math.pow(saturate(p.y / H), 2) * H;
  const sidesFor = (r: number) => (lod === 0 ? (r > 0.1 ? 7 : 5) : lod === 1 ? 4 : 3);
  /** galho sinuoso: direção inicial, comprimento, raio; devolve os pontos */
  const limb = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, wiggle: number, upPull: number) => {
    const n = lod === 0 ? 6 : lod === 1 ? 4 : 2;
    const pts = [start.clone()];
    const radii = [r0];
    const d = dir.clone().normalize();
    const p = start.clone();
    for (let k = 1; k <= n; k++) {
      d.x += rng.gauss() * wiggle;
      d.z += rng.gauss() * wiggle;
      d.y += upPull + rng.gauss() * wiggle * 0.5;
      d.normalize();
      p.addScaledVector(d, len / n);
      pts.push(p.clone());
      radii.push(lerp(r0, r1, k / n));
    }
    bark.tube({
      path: pts,
      radii,
      sides: sidesFor(r0),
      uRange: BARK_U,
      vScale: 0.9,
      color: (pp) => {
        const k = 0.78 + 0.22 * smoothstep(0, 1.2, pp.y);
        return [barkTint[0] * k, barkTint[1] * k, barkTint[2] * k];
      },
      bend: bendAt,
    });
    return { pts, end: p.clone(), dir: d.clone() };
  };
  // tronco: inclinado e torto até a primeira bifurcação
  const tiltA = rng.next() * Math.PI * 2, tilt = rng.range(F.tilt[0], F.tilt[1]);
  const tdir = new THREE.Vector3(Math.cos(tiltA) * Math.sin(tilt), Math.cos(tilt), Math.sin(tiltA) * Math.sin(tilt));
  const trunkLen = rng.range(F.trunk[0], F.trunk[1]);
  const R = rng.range(F.R[0], F.R[1]);
  const trunk = limb(new THREE.Vector3(0, -0.1, 0), tdir, trunkLen, R * 1.25, R * 0.85, F.wiggle * 0.8, 0.05);
  const nMain = rng.int(F.nMain[0], F.nMain[1]);
  const ts = F.tuft[1] / 2.0;
  for (let m = 0; m < nMain; m++) {
    const a = tiltA + (m / nMain) * Math.PI * 2 + rng.gauss() * 0.5;
    const el = rng.range(F.el[0], F.el[1]);
    const d = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const L = rng.range(1.4, 2.6) * (H / 4.4) * F.limb;
    const br = limb(trunk.end, d, L, R * 0.75, R * 0.35, F.wiggle, F.flat < 0.6 ? 0.02 : 0.08);
    const nSub = lod === 0 ? rng.int(F.subs[0], F.subs[1]) : lod === 1 ? 1 : 0;
    for (let s = 0; s < nSub; s++) {
      const k = rng.int(Math.floor(br.pts.length * 0.4), br.pts.length - 1);
      const sa = a + rng.gauss() * 1.0;
      const sd = new THREE.Vector3(Math.cos(sa) * 0.8, rng.range(0.3, 0.9) * F.flat, Math.sin(sa) * 0.8);
      const sb = limb(br.pts[k], sd, rng.range(0.7, 1.4) * (H / 4.4) * F.limb, R * 0.32, R * 0.14, F.wiggle * 1.15, 0.1 * F.flat);
      tips.push({ p: sb.end, d: sb.dir, s: rng.range(1.1, 1.6) * ts });
    }
    tips.push({ p: br.end, d: br.dir, s: rng.range(F.tuft[0], F.tuft[1]) });
  }
  // copa: tufos nas pontas (cards cruzados com normais esféricas a partir do centro do tufo)
  const center = new THREE.Vector3();
  for (const t of tips) center.add(t.p);
  center.multiplyScalar(1 / tips.length);
  center.y -= 0.3;
  const cardsPer = lod === 0 ? F.cards : lod === 1 ? Math.max(2, Math.round(F.cards / 2)) : 0;
  for (const t of tips) {
    const S = t.s * (H / 4.4) * (lod === 1 ? 1.25 : 1);
    for (let c = 0; c < cardsPer; c++) {
      const a = rng.next() * Math.PI;
      const tiltC = rng.range(-0.5, 0.5);
      const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      // copa achatada (guarda-chuva): cards baixos e largos
      const axis = new THREE.Vector3(-Math.sin(a) * Math.sin(tiltC), Math.cos(tiltC) * F.flat, Math.cos(a) * Math.sin(tiltC)).multiplyScalar(S);
      const base = t.p.clone().addScaledVector(axis, -0.45).add(new THREE.Vector3(rng.gauss() * 0.15, 0, rng.gauss() * 0.15));
      fol.card({
        base,
        axis,
        side,
        width: S * 1.15,
        cell,
        rect: cerradoRect(cell),
        rows: 2,
        droop: S * 0.08,
        normal: (p, cn) => p.clone().sub(center).normalize().multiplyScalar(0.7).addScaledVector(cn, 0.3).normalize(),
        color: (p) => {
          const k = (0.6 + 0.45 * saturate((p.y - center.y + 0.6) / 2)) * (0.8 + 0.2 * saturate(p.distanceTo(center) / 2.5));
          return [k * tint[0], k * tint[1], k * tint[2]];
        },
        bend: (p) => bendAt(p) + 0.05 * p.distanceTo(t.p),
        phase: rng.next() * 6.28,
      });
    }
    // tufo visto de cima (copa lida de longe na câmera estratégica)
    if (lod < 2) {
      const a = rng.next() * Math.PI;
      const Rt = S * (0.55 + (1 - F.flat) * 0.5);
      for (const half of ['top', 'bottom'] as const) {
        const sg = half === 'top' ? 1 : -1;
        fol.card({
          base: t.p.clone().add(new THREE.Vector3(0, S * 0.2, 0)),
          axis: new THREE.Vector3(Math.cos(a) * Rt * sg, 0, Math.sin(a) * Rt * sg),
          side: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(sg),
          width: Rt * 2,
          cell,
          rect: cerradoRect(cell, half),
          rows: 1,
          droop: S * 0.15,
          normal: () => UP.clone(),
          color: () => [0.95 * tint[0], 0.95 * tint[1], 0.95 * tint[2]],
          bend: (p) => bendAt(p) + 0.04,
          phase: rng.next() * 6.28,
        });
      }
    }
  }
  if (lod === 2) {
    // copa inteira em 3 planos cruzados
    const span = new THREE.Box3();
    for (const t of tips) span.expandByPoint(t.p);
    const c = span.getCenter(new THREE.Vector3());
    const sz = span.getSize(new THREE.Vector3());
    const W = Math.max(sz.x, sz.z) + 2.2;
    const hgt = sz.y + 2.0 * F.flat;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      fol.card({ base: new THREE.Vector3(c.x, c.y - hgt * 0.45, c.z), axis: new THREE.Vector3(0, hgt, 0), side: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), width: W, cell, rect: cerradoRect(cell), rows: 1, normal: upN(0.5), color: () => [0.85 * tint[0], 0.85 * tint[1], 0.85 * tint[2]], bend: () => 0.08 });
    }
  }
  return { bark: bark.build(), foliage: fol.build() };
}

/**
 * Canela-de-ema (Vellozia squamata): caule fibroso escuro, ramificado em forquilhas (0,6–2 m),
 * cada ponta com uma roseta de folhas lineares cinza-esverdeadas (e flores lilases discretas).
 */
export function canelaDeEma(seed: number, lod: number): CerradoTreeGeometry {
  const rng = new RNG(seed);
  const bark = new GeometryBuilder();
  const fol = new GeometryBuilder();
  const tips: THREE.Vector3[] = [];
  const H = rng.range(0.7, 1.7);
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, r: number, depth: number) => {
    const n = lod === 0 ? 3 : 2;
    const pts = [p.clone()];
    const q = p.clone();
    const dd = d.clone();
    for (let k = 1; k <= n; k++) {
      dd.x += rng.gauss() * 0.12;
      dd.z += rng.gauss() * 0.12;
      dd.y += 0.05;
      dd.normalize();
      q.addScaledVector(dd, len / n);
      pts.push(q.clone());
    }
    bark.tube({
      path: pts,
      radii: pts.map((_, k) => r * (1 - 0.25 * (k / n))),
      sides: lod === 0 ? 5 : 3,
      uRange: BARK_U,
      vScale: 0.5,
      // bainhas foliares velhas: caule quase negro, fibroso
      color: () => [0.34, 0.31, 0.28],
      bend: (pp) => 0.03 * pp.y,
    });
    if (depth <= 0 || (lod === 2 && depth < 2)) {
      tips.push(q.clone());
      return;
    }
    const nb = rng.next() < 0.7 ? 2 : 3;
    for (let b = 0; b < nb; b++) {
      const a = rng.next() * Math.PI * 2;
      const nd = new THREE.Vector3(Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55).normalize();
      grow(q, nd, len * rng.range(0.55, 0.8), r * 0.78, depth - 1);
    }
  };
  const depth = H > 1.2 ? 2 : 1;
  grow(new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(rng.gauss() * 0.1, 1, rng.gauss() * 0.1).normalize(), H * 0.5, 0.06, depth);
  const planes = lod === 0 ? 3 : 2;
  for (const t of tips) {
    const S = rng.range(0.55, 0.75);
    const a0 = rng.next() * Math.PI;
    for (let k = 0; k < planes; k++) {
      const a = a0 + (k / planes) * Math.PI;
      fol.card({
        base: t.clone().add(new THREE.Vector3(0, -0.12, 0)),
        axis: new THREE.Vector3(rng.gauss() * 0.05, S, rng.gauss() * 0.05),
        side: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
        width: S * 1.25,
        cell: CCELL.vellozia,
        rect: cerradoRect(CCELL.vellozia),
        rows: 2,
        normal: upN(0.6),
        color: (p) => {
          const k = 0.62 + 0.4 * saturate((p.y - t.y + 0.1) / S);
          return [k, k, k];
        },
        bend: (p) => 0.03 * p.y + 0.06 * Math.max(0, p.y - t.y),
        phase: rng.next() * 6.28,
      });
    }
  }
  return { bark: bark.build(), foliage: fol.build() };
}

/** Tufo genérico de planos cruzados no atlas do cerrado (flores, chuveirinho, ciperáceas, bromélias). */
export function cerradoTuft(cell: number, width: number, height: number, planes: number, seed: number, flex = 0.12): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const a0 = rng.next() * Math.PI;
  for (let k = 0; k < planes; k++) {
    const a = a0 + (k / planes) * Math.PI;
    const tilt = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(rng.gauss() * 0.08 * height);
    b.card({
      base: new THREE.Vector3(0, -0.03, 0),
      axis: new THREE.Vector3(tilt.x, height, tilt.z),
      side: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
      width,
      cell,
      rect: cerradoRect(cell),
      rows: 2,
      normal: upN(0.7),
      color: (p) => {
        const ao = 0.66 + 0.4 * saturate(p.y / height);
        return [ao, ao, ao];
      },
      bend: (p) => flex * Math.pow(saturate(p.y / height), 2) * height,
      phase: rng.next() * 6.28,
    });
  }
  return b.build();
}

/** Arbusto nativo em domo irregular (murici, canela-de-perdiz) ou arbusto florido baixo. */
export function cerradoBush(cell: number, seed: number, lod: number, size = 1): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const n = lod === 0 ? 10 : 5;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rng.gauss() * 0.3;
    const tilt = k === 0 ? 0 : rng.range(0.25, 0.75);
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const L = rng.range(0.85, 1.15) * size;
    b.card({
      base: new THREE.Vector3(Math.cos(a) * 0.08 * size, -0.03, Math.sin(a) * 0.08 * size),
      axis: dir.multiplyScalar(L),
      side: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)),
      width: L * rng.range(1.0, 1.25),
      cell,
      rect: cerradoRect(cell),
      rows: 2,
      droop: 0.08 * size,
      normal: (p, cn) => p.clone().setY(p.y - 0.3 * size).normalize().multiplyScalar(0.6).addScaledVector(cn, 0.4).normalize(),
      color: (p) => {
        const ao = 0.55 + 0.55 * saturate(p.y / size);
        return [ao, ao, ao];
      },
      bend: (p) => 0.06 * saturate(p.y / size),
      phase: rng.next() * 6.28,
    });
  }
  return b.build();
}
