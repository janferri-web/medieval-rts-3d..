import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import { ANDES_LAKE, MAP } from '../world/MapConfig';
import { RNG } from '../utils/random';
import { Simplex2 } from '../utils/noise';
import { smoothstep, saturate } from '../utils/math';
import { ChunkGrid, InstancedLayer } from '../render/InstancedLayer';
import { GeometryBuilder } from './GeometryBuilder';
import { rockGeometry } from './PlantGeometry';

/** Células do atlas andino (andes_atlas.webp, mesma disposição 4x4 do atlas da floresta). */
export const ACELL = {
  ichuGold: 0,
  ichuGreen: 1,
  ichuDry: 2,
  tola: 3,
  punaGrass: 4,
  sedge: 5,
  punaFlowers: 6,
  potatoLeaves: 7,
  potatoFlower: 8,
  quinoaLeaves: 9,
  quinoaPanicle: 10,
  barleyGreen: 11,
  barleyRipe: 12,
  favaLeaves: 13,
  favaPods: 14,
  sprouts: 15,
  ichuTopGold: 16,
  ichuTopGreen: 17,
  ichuTopDry: 18,
  stubble: 19,
} as const;

/** UV de uma célula do atlas andino (4 colunas × 5 linhas, textura com flipY). [u0, vBase, u1, vTopo] */
export function andesRect(cell: number, half?: 'top' | 'bottom'): [number, number, number, number] {
  const col = cell % 4, row = Math.floor(cell / 4);
  const pu = 7 / 2048, pv = 7 / 2560;
  const u0 = col / 4 + pu, u1 = (col + 1) / 4 - pu;
  const vTop = 1 - row / 5 - pv, vBot = 1 - (row + 1) / 5 + pv;
  const vMid = (vTop + vBot) / 2;
  if (half === 'top') return [u0, vMid, u1, vTop];
  if (half === 'bottom') return [u1, vMid, u0, vBot];
  return [u0, vBot, u1, vTop];
}

/** Tufo de planos cruzados usando o atlas andino. */
export function andesTuft(cell: number, width: number, height: number, planes: number, seed: number, flex = 0.12): THREE.BufferGeometry {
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
      rect: andesRect(cell),
      rows: 2,
      normal: upN(0.75),
      color: (p) => {
        const ao = 0.68 + 0.4 * saturate(p.y / height);
        return [ao, ao, ao];
      },
      bend: (p) => flex * Math.pow(saturate(p.y / height), 2) * height,
      phase: rng.next() * 6.28,
    });
  }
  return b.build();
}

const upN = (k: number) => (_p: THREE.Vector3, n: THREE.Vector3) => n.clone().multiplyScalar(1 - k).add(new THREE.Vector3(0, k, 0)).normalize();

/**
 * Touceira de ichu em forma de fonte: cards curvos que se abrem a partir de uma base estreita
 * (lâminas eretas no centro, arqueadas para fora na periferia). LODs com menos cards.
 */
export function tussock(
  cell: number,
  topCell: number,
  seed: number,
  lod: number,
  /** UV das células (atlas andino por padrão; o cerrado usa o próprio atlas) */
  rectOf: (cell: number, half?: 'top' | 'bottom') => [number, number, number, number] = andesRect,
): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const side = lod === 0 ? 9 : lod === 1 ? 5 : 2;
  const H = 1;
  for (let k = 0; k < side; k++) {
    const outer = lod < 2 && k >= side * 0.45;
    const a = (k / side) * Math.PI * 2 * (lod === 2 ? 0.5 : 1) + rng.gauss() * 0.3;
    const tilt = outer ? rng.range(0.3, 0.55) : rng.range(0.02, 0.16);
    const r0 = outer ? rng.range(0.04, 0.1) : rng.range(0, 0.04);
    const h = H * (outer ? rng.range(0.72, 0.9) : rng.range(0.9, 1.06));
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    b.card({
      base: new THREE.Vector3(Math.cos(a) * r0, -0.04, Math.sin(a) * r0),
      axis: dir.multiplyScalar(h),
      side: lod === 2 ? new THREE.Vector3(Math.cos(a), 0, Math.sin(a)) : new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)),
      width: h * (outer ? 0.8 : 0.62),
      cell,
      rect: rectOf(cell),
      rows: lod === 0 ? 3 : 2,
      droop: outer ? h * tilt * 0.3 : 0,
      normal: upN(0.55),
      color: (p) => {
        const ao = 0.5 + 0.55 * Math.pow(saturate(p.y / H), 0.8);
        return [ao, ao, ao];
      },
      bend: (p) => 0.2 * Math.pow(saturate(p.y / H), 2),
      phase: rng.next() * 6.28,
    });
  }
  // domo de topo: duas metades da copa radial (vista de cima lê como touceira, não como folhas)
  const domes = lod === 0 ? 2 : 1;
  for (let d = 0; d < domes; d++) {
    const a = rng.next() * Math.PI + d * 1.1;
    const R = rng.range(0.55, 0.7);
    const y = rng.range(0.52, 0.66) - d * 0.08;
    for (const half of ['top', 'bottom'] as const) {
      const s = half === 'top' ? 1 : -1;
      b.card({
        base: new THREE.Vector3(0, y, 0),
        axis: new THREE.Vector3(Math.cos(a) * R * s, 0, Math.sin(a) * R * s),
        side: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(s),
        width: R * 2,
        cell: topCell,
        rect: rectOf(topCell, half),
        rows: lod === 0 ? 3 : 2,
        droop: y * 0.55,
        normal: () => new THREE.Vector3(0, 1, 0),
        color: (p) => {
          const r = Math.hypot(p.x, p.z) / R;
          const ao = 1.02 - 0.25 * r;
          return [ao, ao, ao];
        },
        bend: () => 0.08,
        phase: rng.next() * 6.28,
      });
    }
  }
  return b.build();
}

/** Arbusto de tola: domo baixo e compacto. */
export function tolaBush(seed: number, lod: number): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const n = lod === 0 ? 9 : 4;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rng.gauss() * 0.25;
    const tilt = k === 0 ? 0 : rng.range(0.35, 0.8);
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    b.card({
      base: new THREE.Vector3(Math.cos(a) * 0.06, -0.02, Math.sin(a) * 0.06),
      axis: dir.multiplyScalar(rng.range(0.55, 0.75)),
      side: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)),
      width: rng.range(0.75, 0.95),
      cell: ACELL.tola,
      rect: andesRect(ACELL.tola),
      rows: 2,
      droop: 0.06,
      normal: upN(0.45),
      color: (p) => {
        const ao = 0.55 + 0.6 * saturate(p.y / 0.6);
        return [ao, ao, ao];
      },
      bend: (p) => 0.05 * saturate(p.y / 0.6),
      phase: rng.next() * 6.28,
    });
  }
  return b.build();
}

export interface CoverLayers {
  grassA: InstancedLayer[];
  grassB: InstancedLayer[];
  shrubs: InstancedLayer[];
  ferns: InstancedLayer[];
  flowers: InstancedLayer[];
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/**
 * Vegetação da transição e da puna: densidades, alturas, formatos e tons variando por manchas
 * de ruído (nada de repetir o mesmo tufo). Ichu dominante, tola nas encostas secas, capim baixo,
 * juncos e flores nos bofedales, pedras e cascalho nos sopés da cordilheira.
 */
export function buildAndesVegetation(
  w: WorldMap,
  grid: ChunkGrid,
  mats: { andes: THREE.Material; andesDepth: THREE.Material; andesFar: THREE.Material; rock: THREE.Material },
  density: number,
  cover: CoverLayers,
  out: InstancedLayer[],
) {
  const mk = (name: string, lods: { g: THREE.BufferGeometry; d: number; far?: boolean }[], shadowLods = 0) => {
    const l = new InstancedLayer(
      `andes.${name}`,
      lods.map((L) => ({ parts: [{ geometry: L.g, material: L.far ? mats.andesFar : mats.andes, depthMaterial: mats.andesDepth }], maxDistance: L.d })),
      grid,
      { castShadow: shadowLods > 0, useColor: true, shadowLods },
    );
    out.push(l);
    return l;
  };
  // ichu: 3 variedades × 2 formas, 3 LODs (sombra só no LOD0)
  // as 3 variedades (dourado, verde, seco) ficam em colunas vizinhas do atlas (lateral e topo):
  // uma única malha por forma, com a variedade escolhida por instância no shader (atlasVariantU)
  if (ACELL.ichuGreen - ACELL.ichuGold !== 1 || ACELL.ichuDry - ACELL.ichuGold !== 2 || ACELL.ichuTopGreen - ACELL.ichuTopGold !== 1 || ACELL.ichuTopDry - ACELL.ichuTopGold !== 2)
    throw new Error('atlas andino: variedades de ichu devem ocupar colunas consecutivas');
  const ichuShapes = [0, 1].map((f) => mk(`ichu.${f}`, [{ g: tussock(ACELL.ichuGold, ACELL.ichuTopGold, 900 + f, 0), d: 38 }, { g: tussock(ACELL.ichuGold, ACELL.ichuTopGold, 900 + f, 1), d: 85 }, { g: tussock(ACELL.ichuGold, ACELL.ichuTopGold, 900 + f, 2), d: 150, far: true }], 1));
  const ichu: InstancedLayer[][] = [0, 1, 2].map(() => ichuShapes);
  const tola = [0, 1].map((v) => mk(`tola.${v}`, [{ g: tolaBush(960 + v, 0), d: 45 }, { g: tolaBush(960 + v, 1), d: 120, far: true }], 1));
  const pgrass = [0, 1].map((v) => mk(`punaGrass.${v}`, [{ g: andesTuft(ACELL.punaGrass, 0.75, 0.45, 3, 970 + v), d: 70 }]));
  const sedge = [mk('sedge', [{ g: andesTuft(ACELL.sedge, 0.7, 0.85, 3, 980, 0.1), d: 80 }])];
  const flowers = [mk('flowers', [{ g: andesTuft(ACELL.punaFlowers, 0.55, 0.4, 2, 985), d: 55 }])];
  const rockV = [0, 1, 2].map((v) => ({ lod0: rockGeometry(560 + v, 4), lod1: rockGeometry(560 + v, 2) }));
  const rocks = rockV.map((v, i) => {
    const l = new InstancedLayer(`andes.rock.${i}`, [{ parts: [{ geometry: v.lod0, material: mats.rock }], maxDistance: 60 }, { parts: [{ geometry: v.lod1, material: mats.rock }], maxDistance: Infinity }], grid, { castShadow: true, useColor: true, shadowLods: 1 });
    out.push(l);
    return l;
  });

  const rng = new RNG(MAP.seed + 4041);
  const n = new Simplex2(MAP.seed + 4042);
  const n2 = new Simplex2(MAP.seed + 4043);
  const place = (layers: InstancedLayer[], x: number, z: number, sx: number, sy: number, tint: [number, number, number], sink = 0.03, lean = 0.4, variant = 0) => {
    const h = w.heightAt(x, z);
    const nr = w.normalAt(x, z);
    _e.set(nr.z * lean + rng.gauss() * 0.04, rng.next() * Math.PI * 2, -nr.x * lean + rng.gauss() * 0.04, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x, h - sink, z);
    _s.set(sx, sy, sx * rng.range(0.85, 1.15));
    _m.compose(_p, _q, _s);
    // variedade do atlas (lida e zerada no shader)
    _m.elements[3] = variant;
    _c.setRGB(tint[0], tint[1], tint[2]);
    layers[rng.int(0, layers.length - 1)].add(_m, _c);
    _m.elements[3] = 0;
  };

  const step = 0.92 / Math.sqrt(density);
  const X0 = w.bounds.x0 + 3, X1 = -150, Z0 = -266, Z1 = 266;
  for (let z = Z0; z < Z1; z += step) {
    for (let x = X0; x < X1; x += step) {
      const px = x + rng.next() * step, pz = z + rng.next() * step;
      const A = w.andes.sample(px, pz);
      // a leste de -200 com pouca influência andina: vegetação original já cobre
      if (A < 0.12 && px > -200) continue;
      const r = rng.next();
      const h = w.heightAt(px, pz);
      const wd = w.waterDepth(px, pz);
      const wet = w.wet.sample(px, pz);
      if (w.path.sample(px, pz) > 0.35) continue;
      if (wd > 0.12) continue;
      const slope = w.slopeAt(px, pz);
      if (slope > 0.9 || h > 70) continue;
      const f = w.forest.sample(px, pz);
      const patch = n.fbm(px / 42, pz / 42, 3);
      const patch2 = n2.fbm(px / 15, pz / 15, 3);
      // ---- floresta de transição (a oeste de x = -200, onde a vegetação original não chega)
      const alaska = (1 - smoothstep(0.25, 0.7, A + patch2 * 0.12)) * (px < -200 ? 1 : 0);
      if (alaska > 0.05 && rng.next() < alaska) {
        if (f > 0.25) {
          const rr = r * 3.2;
          if (rr < f * 0.12) place(cover.ferns, px, pz, rng.range(0.7, 1.2), 1, [0.95, 0.95, 0.95], 0.02, 0.5);
          else if (rr < f * 0.12 + 0.06) place(cover.shrubs, px, pz, rng.range(0.7, 1.3), 1, [0.92, 0.92, 0.9], 0.02, 0.5);
          else if (rr < f * 0.12 + 0.12) place(cover.grassA, px, pz, rng.range(0.5, 0.9), 1, [0.85, 0.85, 0.85], 0.02, 0.5);
        } else if (r < 0.32 + 0.4 * smoothstep(-0.3, 0.3, patch)) {
          const k = rng.next();
          const t: [number, number, number] = [1.05, 1.05, 0.98];
          if (k < 0.08) place(cover.shrubs, px, pz, rng.range(0.6, 1.2), rng.range(0.7, 1.1), [0.95, 0.95, 0.92], 0.02, 0.5);
          else if (k < 0.12) place(cover.flowers, px, pz, rng.range(0.7, 1.0), 1, [1, 1, 1], 0.02, 0.5);
          else if (k < 0.45) place(cover.grassB, px, pz, rng.range(0.6, 1.05), 1, t, 0.02, 0.5);
          else place(cover.grassA, px, pz, rng.range(0.55, 1.1), 1, t, 0.02, 0.5);
        }
        continue;
      }
      // ---- bofedal: almofadas (na textura), juncos e capim verde baixo, flores
      if (wet > 0.45) {
        if (wd > 0.01) {
          if (r < 0.06) place(sedge, px, pz, rng.range(0.6, 1.0), rng.range(0.6, 1.0), [0.9, 0.95, 0.9], 0.08);
          continue;
        }
        const edge = 1 - smoothstep(0.02, 0.4, h - w.waterAt(px, pz));
        if (r < 0.05 + edge * 0.18) place(sedge, px, pz, rng.range(0.55, 1.0), rng.range(0.6, 1.1), [0.92 + rng.gauss() * 0.05, 1, 0.9], 0.05);
        else if (r < 0.1 + edge * 0.18) place(pgrass, px, pz, rng.range(0.5, 0.8), rng.range(0.4, 0.7), [0.8, 0.95, 0.7], 0.03);
        else if (r < 0.112 + edge * 0.18) place(flowers, px, pz, rng.range(0.6, 0.9), 0.8, [1, 1, 1]);
        else if (r < 0.14 + edge * 0.18 && wet < 0.75) place(ichu[1], px, pz, rng.range(0.35, 0.55), rng.range(0.35, 0.6), [0.95, 1.0, 0.85], 0.03, 0.4, 1);
        continue;
      }
      // ---- puna aberta (cresce com a transição)
      const punaK = smoothstep(0.2, 0.75, A + patch2 * 0.1);
      // densidade de ichu: manchas amplas (campo denso como na foto dos vulcões, ou ralo com solo exposto)
      const dens = (0.3 + 0.45 * smoothstep(-0.4, 0.4, patch)) * punaK * (1 - smoothstep(0.45, 0.85, slope)) * (1 - smoothstep(30, 60, h));
      if (r < dens) {
        // variedade: dourado (dominante), verde perto da umidade, seco/prateado em manchas
        // mistura de verdes e dourados (como na foto de referência); seco/prateado só em poucas manchas
        const green = 0.42 + smoothstep(0.1, 0.45, wet) * 0.3 + smoothstep(0.2, 0.7, patch2) * 0.25;
        const dry = smoothstep(0.35, 0.7, n2.fbm(px / 70 + 9, pz / 70, 2)) * 0.25;
        const k = rng.next();
        const v = k < green ? 1 : k < green + dry ? 2 : 0;
        // touceiras volumosas, alturas variadas
        const size = (0.95 + 0.6 * smoothstep(-0.4, 0.5, patch + patch2 * 0.4)) * rng.range(0.7, 1.35);
        // tom por instância: do verde-oliva ao ocre/dourado
        const warm = rng.range(-0.06, 0.08);
        place(ichu[v], px, pz, size * rng.range(0.85, 1.2), size * rng.range(0.85, 1.15), [1 + warm, 1, 1 - warm * 1.6], 0.04, 0.4, v);
        continue;
      }
      const r2 = (r - dens) / Math.max(0.05, 1 - dens);
      // tola em encostas secas e pedregosas
      const tolaP = punaK * 0.035 * (0.4 + smoothstep(0.08, 0.35, slope) + smoothstep(18, 28, h)) * smoothstep(0.3, 0.0, wet);
      if (r2 < tolaP) {
        place(tola, px, pz, rng.range(0.6, 1.2), rng.range(0.6, 1.05), [1, 1, 1], 0.03);
        continue;
      }
      // capim baixo entre as touceiras e algumas flores
      // capim baixo e verde preenchendo os espaços entre as touceiras, e algumas flores
      if (r2 < tolaP + punaK * 0.4 * (0.6 + 0.4 * smoothstep(-0.2, 0.4, patch2))) {
        place(pgrass, px, pz, rng.range(0.55, 1.05), rng.range(0.45, 0.9), [0.86 + rng.gauss() * 0.05, 1.04, 0.72], 0.02);
        continue;
      }
      if (r2 < tolaP + punaK * 0.415) place(flowers, px, pz, rng.range(0.6, 0.9), 0.8, [1, 1, 1]);
    }
  }

  // ---- pedras: espalhadas na puna, cascalho e blocos nos sopés da cordilheira
  const addRock = (x: number, z: number, size: number, maxWater = 0.05) => {
    if (w.waterDepth(x, z) > maxWater || w.path.sample(x, z) > 0.3) return;
    const h = w.heightAt(x, z);
    _e.set(rng.gauss() * 0.2, rng.next() * Math.PI * 2, rng.gauss() * 0.2, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x, h - size * 0.25, z);
    _s.set(size, size * rng.range(0.55, 1.0), size * rng.range(0.8, 1.2));
    _m.compose(_p, _q, _s);
    const b = rng.range(0.85, 1.08);
    _c.setRGB(b * 1.04, b, b * 0.94);
    rocks[rng.int(0, rocks.length - 1)].add(_m, _c);
  };
  for (let i = 0; i < 26000; i++) {
    const x = rng.range(w.bounds.x0 + 4, -170), z = rng.range(-268, 268);
    const A = w.andes.sample(x, z);
    if (A < 0.45) continue;
    const h = w.heightAt(x, z);
    const slope = w.slopeAt(x, z);
    const foot = smoothstep(20, 34, h) * (1 - smoothstep(70, 110, h));
    const cl = smoothstep(0.2, 0.6, n.fbm(x / 26 + 3, z / 26, 3));
    const p = 0.05 + cl * 0.25 + foot * 0.6;
    if (rng.next() > p || slope > 1.2) continue;
    const big = rng.next() < 0.05 + foot * 0.1;
    const size = big ? rng.range(0.9, 2.2) : Math.pow(rng.next(), 2) * 0.55 + 0.12;
    addRock(x, z, size);
    if (big) for (let j = 0; j < rng.int(2, 6); j++) addRock(x + rng.gauss() * size * 1.6, z + rng.gauss() * size * 1.6, rng.range(0.1, 0.4));
  }
  // margem do lago andino: pedras em grupos, algumas parcialmente submersas
  const L = ANDES_LAKE;
  for (let i = 0; i < 5000; i++) {
    const x = L.x + rng.range(-95, 95), z = L.z + rng.range(-80, 80);
    const d = w.lake2Distance.sample(x, z);
    if (d < -4 || d > 5) continue;
    const cluster = smoothstep(-0.1, 0.45, n.fbm(x / 18 + 11, z / 18, 3));
    if (rng.next() > 0.12 + cluster * 0.6) continue;
    const big = rng.next() < 0.07;
    const size = big ? rng.range(0.9, 1.9) : Math.pow(rng.next(), 2.2) * 0.7 + 0.15;
    addRock(x, z, size, 0.7);
  }
}
