import * as THREE from 'three';
import { RNG } from '../utils/random';
import { smoothstep, lerp, saturate } from '../utils/math';
import { CELL, GeometryBuilder } from './GeometryBuilder';

/** Geometria de uma árvore em um nível de detalhe: casca + folhagem. */
export interface TreeLodGeometry {
  bark: THREE.BufferGeometry;
  foliage: THREE.BufferGeometry;
}

const UP = new THREE.Vector3(0, 1, 0);
const SPRUCE_BARK: [number, number] = [0.0, 0.5];
const BIRCH_BARK: [number, number] = [0.5, 1.0];

export interface ConiferParams {
  height: number;
  crownBase: number; // fração da altura
  crownRadius: number; // m na base da copa
  shapeExp: number; // perfil da copa
  trunkRadius: number;
  cell: number;
  droop: number; // inclinação dos galhos (rad, para baixo)
  whorlSpacing: number; // m
  branchesPerWhorl: [number, number];
  gapChance: number; // probabilidade de verticilo ausente (irregularidade)
  clubTop: boolean; // copa em "clava" (espruce-negro)
  deadBranches: boolean;
  barkTint: [number, number, number];
}

function rotateAround(v: THREE.Vector3, axis: THREE.Vector3, ang: number) {
  return v.applyAxisAngle(axis, ang);
}

/** Conífera (espruce-branco, espruce-negro, mudas). LOD 0..2. */
export function generateConifer(p: ConiferParams, seed: number, lod: number): TreeLodGeometry {
  const rng = new RNG(seed);
  const bark = new GeometryBuilder();
  const fol = new GeometryBuilder();
  const H = p.height;
  const cb = p.crownBase * H;

  // tronco: leve curvatura e inclinação natural
  const lean = new THREE.Vector3(rng.gauss() * 0.012, 0, rng.gauss() * 0.012);
  const segs = lod === 0 ? 10 : lod === 1 ? 5 : 3;
  const trunk: THREE.Vector3[] = [];
  const radii: number[] = [];
  const sweep = new THREE.Vector3(rng.gauss(), 0, rng.gauss()).multiplyScalar(0.06);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = t * H * (lod === 2 ? 0.6 : 0.98);
    trunk.push(new THREE.Vector3(lean.x * y + sweep.x * Math.sin(t * Math.PI), y, lean.z * y + sweep.z * Math.sin(t * Math.PI)));
    const flare = 1 + 0.45 * Math.exp(-y * 2.2);
    radii.push(Math.max(0.015, p.trunkRadius * Math.pow(1 - t * 0.97, 1.1) * flare));
  }
  const trunkAt = (y: number) => {
    const t = saturate(y / (H * 0.98));
    return new THREE.Vector3(lean.x * y + sweep.x * Math.sin(t * Math.PI), y, lean.z * y + sweep.z * Math.sin(t * Math.PI));
  };
  const bendAt = (y: number) => 0.22 * Math.pow(saturate(y / H), 2) * (H / 15);
  bark.tube({
    path: trunk,
    radii,
    sides: lod === 0 ? 8 : lod === 1 ? 6 : 4,
    uRange: SPRUCE_BARK,
    vScale: 1.6,
    color: (pt) => {
      const k = 0.75 + 0.25 * smoothstep(0, 2, pt.y);
      return [p.barkTint[0] * k, p.barkTint[1] * k, p.barkTint[2] * k];
    },
    bend: (pt) => bendAt(pt.y),
  });

  const crownRadiusAt = (y: number) => {
    const t = saturate((y - cb) / (H - cb));
    let r = p.crownRadius * Math.pow(1 - t, p.shapeExp);
    if (p.clubTop) r += p.crownRadius * 0.55 * Math.exp(-Math.pow((t - 0.86) / 0.07, 2));
    return Math.max(r, 0.12);
  };

  const folNormal = (pt: THREE.Vector3, cardN: THREE.Vector3) => {
    const c = trunkAt(pt.y);
    const radial = new THREE.Vector3(pt.x - c.x, 0, pt.z - c.z);
    const d = radial.length();
    radial.normalize().multiplyScalar(Math.min(1, d / 0.4));
    radial.y = 0.55;
    return radial.normalize().multiplyScalar(0.7).addScaledVector(cardN, 0.3).normalize();
  };
  const folColor = (pt: THREE.Vector3): [number, number, number] => {
    const c = trunkAt(pt.y);
    const d = Math.hypot(pt.x - c.x, pt.z - c.z);
    const r = crownRadiusAt(pt.y);
    const outer = smoothstep(0.0, 1.0, d / (r + 0.2));
    const t = saturate((pt.y - cb) / (H - cb));
    const ao = (0.55 + 0.45 * outer) * (0.74 + 0.26 * t);
    return [ao, ao, ao];
  };
  const folBend = (pt: THREE.Vector3) => {
    const c = trunkAt(pt.y);
    const d = Math.hypot(pt.x - c.x, pt.z - c.z);
    return bendAt(pt.y) + 0.07 * d;
  };

  // verticilos de galhos
  const spacing = p.whorlSpacing * (lod === 0 ? 1 : lod === 1 ? 2.3 : 5.5);
  const cardLen = lod === 0 ? 1.15 : lod === 1 ? 2.0 : 3.5;
  let az = rng.next() * Math.PI * 2;
  for (let y = cb; y < H * 0.93; y += spacing * rng.range(0.8, 1.2)) {
    if (lod === 0 && rng.chance(p.gapChance)) continue;
    const t = saturate((y - cb) / (H - cb));
    let nb = rng.int(p.branchesPerWhorl[0], p.branchesPerWhorl[1]);
    if (lod === 2) nb = 3;
    for (let b = 0; b < nb; b++) {
      az += 2.39996 + rng.gauss() * 0.25;
      const L = crownRadiusAt(y) * rng.range(0.78, 1.12);
      const pitch = -lerp(p.droop, p.droop * 0.35, t) + rng.gauss() * 0.08;
      const dir = new THREE.Vector3(Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch));
      const base = trunkAt(y);
      const nc = Math.max(1, Math.round(L / cardLen));
      for (let k = 0; k < nc; k++) {
        const s0 = (k / nc) * 0.9;
        const s1 = Math.min(1.12, (k + 1) / nc + 0.12);
        const b0 = base.clone().addScaledVector(dir, L * s0);
        // galho curva para cima perto da ponta
        b0.y += 0.12 * L * s0 * s0;
        const b1 = base.clone().addScaledVector(dir, L * s1);
        b1.y += 0.12 * L * s1 * s1;
        const axis = b1.clone().sub(b0);
        const len = axis.length();
        const side = new THREE.Vector3().crossVectors(axis, UP).normalize();
        rotateAround(side, axis.clone().normalize(), rng.gauss() * 0.35);
        const width = len * (lod === 0 ? 1.25 : lod === 1 ? 1.35 : 1.45);
        fol.card({
          base: b0,
          axis,
          side,
          width,
          cell: p.cell,
          rows: lod === 2 ? 1 : 2,
          droop: len * 0.1,
          normal: folNormal,
          color: folColor,
          bend: folBend,
          phase: rng.next() * 6.28,
        });
      }
    }
  }
  // ponta (guia apical) com dois cards cruzados
  const topH = H * (lod === 2 ? 0.14 : 0.1);
  const topBase = trunkAt(H - topH);
  for (let k = 0; k < 2; k++) {
    const a = az + k * Math.PI * 0.5;
    const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    fol.card({
      base: topBase,
      axis: new THREE.Vector3(0, topH * 1.05, 0),
      side,
      width: topH * 0.7,
      cell: p.cell,
      rows: 1,
      normal: folNormal,
      color: () => [0.95, 0.95, 0.95],
      bend: folBend,
    });
  }
  // galhos secos na parte inferior do tronco
  if (p.deadBranches && lod === 0) {
    for (let y = 1.0; y < cb; y += rng.range(0.35, 0.6)) {
      const n = rng.int(1, 3);
      for (let i = 0; i < n; i++) {
        const a = rng.next() * Math.PI * 2;
        const L = rng.range(0.5, 1.2) * (p.crownRadius / 2.2);
        const dir = new THREE.Vector3(Math.cos(a), -0.15 + rng.gauss() * 0.1, Math.sin(a)).normalize();
        const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
        rotateAround(side, dir, rng.gauss() * 0.6);
        fol.card({
          base: trunkAt(y),
          axis: dir.multiplyScalar(L),
          side,
          width: L * 0.9,
          cell: CELL.deadTwig,
          rows: 1,
          normal: folNormal,
          color: () => [0.7, 0.7, 0.7],
          bend: () => 0,
        });
      }
    }
  }
  return { bark: bark.build(), foliage: fol.build() };
}

export interface BroadleafParams {
  height: number;
  stems: [number, number];
  trunkRadius: number;
  crownStart: number; // fração da altura
  crownRadius: number; // fração da altura (horizontal)
  cells: number[];
  barkTint: [number, number, number];
  limbAngle: [number, number]; // ângulo a partir da vertical (rad)
}

/** Folhosa (bétula-de-papel, álamo-tremedor). LOD 0..2. */
export function generateBroadleaf(p: BroadleafParams, seed: number, lod: number): TreeLodGeometry {
  const rng = new RNG(seed);
  const bark = new GeometryBuilder();
  const fol = new GeometryBuilder();
  const H = p.height;
  const nStems = rng.int(p.stems[0], p.stems[1]);
  const bendAt = (y: number) => 0.24 * Math.pow(saturate(y / H), 2) * (H / 15);

  for (let s = 0; s < nStems; s++) {
    const stemH = H * (s === 0 ? 1 : rng.range(0.75, 0.92));
    const leanA = rng.next() * Math.PI * 2;
    const leanK = nStems > 1 ? rng.range(0.06, 0.16) : rng.range(0, 0.04);
    const baseOff = nStems > 1 ? new THREE.Vector3(Math.cos(leanA) * 0.18, 0, Math.sin(leanA) * 0.18) : new THREE.Vector3();
    const segs = lod === 0 ? 9 : lod === 1 ? 5 : 3;
    const wob = new THREE.Vector3(rng.gauss(), 0, rng.gauss()).multiplyScalar(0.15);
    const stemAt = (y: number) => {
      const t = y / stemH;
      return new THREE.Vector3(
        baseOff.x + Math.cos(leanA) * leanK * y + wob.x * Math.sin(t * 3.0),
        y,
        baseOff.z + Math.sin(leanA) * leanK * y + wob.z * Math.sin(t * 3.0),
      );
    };
    const path: THREE.Vector3[] = [];
    const radii: number[] = [];
    const r0 = p.trunkRadius * (s === 0 ? 1 : 0.75);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = t * stemH * 0.92;
      path.push(stemAt(y));
      radii.push(Math.max(0.02, r0 * (1 - t * 0.85) * (1 + 0.35 * Math.exp(-y * 2.5))));
    }
    const barkColor = (pt: THREE.Vector3): [number, number, number] => {
      // base da bétula é escura e rugosa
      const k = lerp(0.42, 1, smoothstep(0.1, 1.6, pt.y));
      return [p.barkTint[0] * k, p.barkTint[1] * k, p.barkTint[2] * k];
    };
    bark.tube({ path, radii, sides: lod === 0 ? 8 : lod === 1 ? 6 : 4, uRange: BIRCH_BARK, vScale: 1.4, color: barkColor, bend: (pt) => bendAt(pt.y) });

    // copa elipsoidal
    const top = stemAt(stemH);
    const cy0 = stemH * p.crownStart;
    const center = stemAt((cy0 + stemH) * 0.5);
    const radX = H * p.crownRadius * (s === 0 ? 1 : 0.8);
    const radY = (stemH - cy0) * 0.55;
    const folNormal = (pt: THREE.Vector3, cardN: THREE.Vector3) => {
      const d = new THREE.Vector3((pt.x - center.x) / (radX * radX), (pt.y - center.y) / (radY * radY) + 0.15 / radY, (pt.z - center.z) / (radX * radX));
      return d.normalize().multiplyScalar(0.75).addScaledVector(cardN, 0.25).normalize();
    };
    const folColor = (pt: THREE.Vector3): [number, number, number] => {
      const rn = Math.sqrt(Math.pow((pt.x - center.x) / radX, 2) + Math.pow((pt.y - center.y) / radY, 2) + Math.pow((pt.z - center.z) / radX, 2));
      const ao = (0.5 + 0.5 * smoothstep(0.15, 1.0, rn)) * (0.78 + 0.22 * smoothstep(center.y - radY, center.y + radY, pt.y));
      return [ao, ao, ao];
    };
    const folBend = (pt: THREE.Vector3) => bendAt(pt.y) + 0.06 * Math.hypot(pt.x - center.x, pt.z - center.z);

    const cluster = (c: THREE.Vector3, size: number, outward: THREE.Vector3) => {
      const n = lod === 2 ? 2 : 2;
      for (let k = 0; k < n; k++) {
        const dir = outward.clone().multiplyScalar(0.6).add(new THREE.Vector3(rng.gauss() * 0.5, 0.6 + rng.next() * 0.4, rng.gauss() * 0.5)).normalize();
        const side = new THREE.Vector3().crossVectors(dir, UP);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
        side.normalize();
        rotateAround(side, dir, (k ? 1 : -1) * rng.range(0.5, 1.1));
        const base = c.clone().addScaledVector(dir, -size * 0.45);
        fol.card({
          base,
          axis: dir.clone().multiplyScalar(size),
          side,
          width: size,
          cell: rng.pick(p.cells),
          rows: lod === 0 ? 2 : 1,
          droop: size * 0.08,
          normal: folNormal,
          color: folColor,
          bend: folBend,
          phase: rng.next() * 6.28,
        });
      }
    };

    // galhos principais
    const nLimbs = lod === 2 ? 0 : rng.int(6, 9);
    const clusterSize = lod === 0 ? rng.range(1.3, 1.7) * (H / 15) : lod === 1 ? 2.4 * (H / 15) : 4.2 * (H / 15);
    for (let l = 0; l < nLimbs; l++) {
      const y = lerp(cy0, stemH * 0.88, rng.next());
      const a = rng.next() * Math.PI * 2;
      const ang = rng.range(p.limbAngle[0], p.limbAngle[1]);
      const dir = new THREE.Vector3(Math.sin(ang) * Math.cos(a), Math.cos(ang), Math.sin(ang) * Math.sin(a));
      const start = stemAt(y);
      const L = radX * rng.range(0.75, 1.05) * (1 - 0.35 * saturate((y - cy0) / (stemH - cy0)));
      const end = start.clone().addScaledVector(dir, L);
      end.y += L * 0.1;
      const mid = start.clone().lerp(end, 0.5);
      mid.y += L * 0.08;
      bark.tube({
        path: [start, mid, end],
        radii: [r0 * 0.32, r0 * 0.2, 0.012],
        sides: lod === 0 ? 4 : 3,
        uRange: BIRCH_BARK,
        vScale: 1.2,
        color: barkColor,
        bend: (pt) => folBend(pt),
      });
      if (lod === 0) {
        const nc = Math.max(2, Math.round(L / 1.0));
        for (let k = 1; k <= nc; k++) {
          const t = 0.3 + (k / nc) * 0.75;
          const c = start.clone().lerp(end, t).add(new THREE.Vector3(rng.gauss() * 0.3, rng.gauss() * 0.2, rng.gauss() * 0.3));
          cluster(c, clusterSize, dir);
        }
      } else {
        cluster(end.clone().lerp(start, 0.25), clusterSize, dir);
      }
    }
    // preenchimento da copa (superfície do elipsoide)
    const fill = lod === 0 ? 34 : lod === 1 ? 14 : 9;
    for (let f = 0; f < fill; f++) {
      const u = rng.next() * 2 - 1;
      const th = rng.next() * Math.PI * 2;
      const sq = Math.sqrt(1 - u * u);
      const nrm = new THREE.Vector3(sq * Math.cos(th), u * 0.9 + 0.1, sq * Math.sin(th)).normalize();
      const rr = rng.range(0.62, 0.92);
      const c = new THREE.Vector3(center.x + nrm.x * radX * rr, center.y + nrm.y * radY * rr, center.z + nrm.z * radX * rr);
      cluster(c, clusterSize * (lod === 2 ? 1.0 : 1), nrm);
    }
    void top;
  }
  return { bark: bark.build(), foliage: fol.build() };
}

/** Catálogo de espécies e variantes. */
export type SpeciesId = 'whiteSpruce' | 'blackSpruce' | 'spruceSapling' | 'birch' | 'aspen';

export interface SpeciesDef {
  id: SpeciesId;
  variants: number;
  /** Altura típica (m) da geometria base; a escala por instância varia ao redor. */
  baseHeight: number;
  scaleRange: [number, number];
  build: (seed: number, lod: number) => TreeLodGeometry;
}

export const SPECIES: SpeciesDef[] = [
  {
    id: 'whiteSpruce',
    variants: 3,
    baseHeight: 17,
    scaleRange: [0.62, 1.2],
    build: (seed, lod) =>
      generateConifer(
        {
          height: 17,
          crownBase: 0.12,
          crownRadius: 3.3,
          shapeExp: 0.9,
          trunkRadius: 0.24,
          cell: CELL.spruceWhite,
          droop: 0.5,
          whorlSpacing: 0.4,
          branchesPerWhorl: [5, 7],
          gapChance: 0.08,
          clubTop: false,
          deadBranches: true,
          barkTint: [1, 1, 1],
        },
        seed,
        lod,
      ),
  },
  {
    id: 'blackSpruce',
    variants: 2,
    baseHeight: 9,
    scaleRange: [0.7, 1.25],
    build: (seed, lod) =>
      generateConifer(
        {
          height: 9,
          crownBase: 0.06,
          crownRadius: 1.45,
          shapeExp: 0.7,
          trunkRadius: 0.1,
          cell: CELL.spruceBlack,
          droop: 0.75,
          whorlSpacing: 0.3,
          branchesPerWhorl: [3, 5],
          gapChance: 0.2,
          clubTop: true,
          deadBranches: true,
          barkTint: [0.85, 0.85, 0.85],
        },
        seed,
        lod,
      ),
  },
  {
    id: 'spruceSapling',
    variants: 1,
    baseHeight: 3.2,
    scaleRange: [0.5, 1.3],
    build: (seed, lod) =>
      generateConifer(
        {
          height: 3.2,
          crownBase: 0.04,
          crownRadius: 0.95,
          shapeExp: 1.0,
          trunkRadius: 0.05,
          cell: CELL.spruceYoung,
          droop: 0.3,
          whorlSpacing: 0.22,
          branchesPerWhorl: [4, 5],
          gapChance: 0.05,
          clubTop: false,
          deadBranches: false,
          barkTint: [1, 1, 1],
        },
        seed,
        lod,
      ),
  },
  {
    id: 'birch',
    variants: 2,
    baseHeight: 15,
    scaleRange: [0.7, 1.15],
    build: (seed, lod) =>
      generateBroadleaf(
        {
          height: 15,
          stems: [1, 3],
          trunkRadius: 0.16,
          crownStart: 0.36,
          crownRadius: 0.25,
          cells: [CELL.birch, CELL.birchB],
          barkTint: [1, 1, 1],
          limbAngle: [0.45, 0.95],
        },
        seed,
        lod,
      ),
  },
  {
    id: 'aspen',
    variants: 1,
    baseHeight: 14,
    scaleRange: [0.75, 1.15],
    build: (seed, lod) =>
      generateBroadleaf(
        {
          height: 14,
          stems: [1, 1],
          trunkRadius: 0.14,
          crownStart: 0.55,
          crownRadius: 0.15,
          cells: [CELL.aspen],
          barkTint: [0.82, 0.9, 0.8],
          limbAngle: [0.35, 0.75],
        },
        seed,
        lod,
      ),
  },
];
