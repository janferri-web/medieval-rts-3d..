import * as THREE from 'three';
import { GeometryBuilder } from '../vegetation/GeometryBuilder';
import { ACELL, andesRect } from '../vegetation/AndesVegetation';
import { RNG } from '../utils/random';
import { saturate } from '../utils/math';
import type { CropId, PlantStage } from './CropTypes';
import { WCELL, windRect } from '../wind/WindAtlas';

const upN = (k: number) => (_p: THREE.Vector3, n: THREE.Vector3) => n.clone().multiplyScalar(1 - k).add(new THREE.Vector3(0, k, 0)).normalize();

interface CardOpt {
  cell: number;
  h: number;
  w: number;
  tilt?: number;
  a?: number;
  base?: THREE.Vector3;
  droop?: number;
  flex?: number;
  y0?: number;
  ao?: [number, number];
  normalK?: number;
  rows?: number;
  /** atlas do País do Vento (painço, sorgo) em vez do andino */
  wind?: boolean;
}

function card(b: GeometryBuilder, rng: RNG, o: CardOpt) {
  const a = o.a ?? rng.next() * Math.PI * 2;
  const tilt = o.tilt ?? 0;
  const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
  const H = o.h;
  const [ao0, ao1] = o.ao ?? [0.6, 1.05];
  b.card({
    base: o.base ?? new THREE.Vector3(0, o.y0 ?? -0.02, 0),
    axis: dir.multiplyScalar(H),
    side: tilt > 0.05 ? new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)) : new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
    width: o.w,
    cell: o.cell,
    rect: o.wind ? windRect(o.cell) : andesRect(o.cell),
    rows: o.rows ?? 2,
    droop: o.droop ?? 0,
    normal: upN(o.normalK ?? 0.55),
    color: (p) => {
      const t = saturate((p.y - (o.y0 ?? 0)) / Math.max(0.05, H));
      const k = ao0 + (ao1 - ao0) * t;
      return [k, k, k];
    },
    bend: (p) => (o.flex ?? 0.1) * Math.pow(saturate(p.y / Math.max(0.05, H + (o.y0 ?? 0))), 2),
    phase: rng.next() * 6.28,
  });
}

/**
 * Geometria de uma planta (ou touceira de plantas) por cultura e estágio.
 * Cada cultura tem estrutura própria — não é o mesmo modelo recolorido:
 * batata = moita baixa e larga sobre montículo; quinoa = haste alta com panícula; cevada = colmo
 * denso de espigas; fava = hastes eretas com folíolos, flores e vagens.
 */
export function cropGeometry(crop: CropId, stage: PlantStage | 'stubble' | 'panicle', seed: number): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  if (crop === 'millet' || crop === 'sorghum') return windCrop(b, rng, crop, stage);
  if (stage === 'panicle') {
    // panícula da quinoa (malha separada para tingir: vermelha, laranja, roxa, amarela)
    for (let k = 0; k < 3; k++) card(b, rng, { cell: ACELL.quinoaPanicle, h: 0.6, w: 0.38, a: (k / 3) * Math.PI + 0.4, tilt: k === 2 ? 0.3 : 0.04, base: new THREE.Vector3(0, 0.93, 0), y0: 0.93, flex: 0.22, ao: [0.85, 1.1], normalK: 0.35 });
    return b.build();
  }
  if (stage === 'stubble') {
    for (let k = 0; k < 3; k++) card(b, rng, { cell: ACELL.stubble, h: 0.22, w: 0.5, a: (k / 3) * Math.PI, ao: [0.75, 1] });
    return b.build();
  }
  if (stage === 0) {
    // mudas: cotilédones (quinoa/cevada a lanço formam tufinhos; batata/fava brotos isolados)
    const n = crop === 'barley' ? 3 : 2;
    for (let k = 0; k < n; k++) card(b, rng, { cell: crop === 'barley' ? ACELL.punaGrass : ACELL.sprouts, h: crop === 'barley' ? 0.16 : 0.12, w: 0.2, a: (k / n) * Math.PI, ao: [0.7, 1.05], flex: 0.03 });
    return b.build();
  }
  const s = stage === 1 ? 0.45 : stage === 2 ? 0.75 : 1;
  switch (crop) {
    case 'potato': {
      // moita: folhas compostas arqueadas em domo (larga e baixa, ~0,6 m)
      const n = stage === 1 ? 4 : 7;
      for (let k = 0; k < n; k++) card(b, rng, { cell: ACELL.potatoLeaves, h: 0.55 * s, w: 0.5 * s, tilt: k === 0 ? 0.05 : 0.5 + rng.next() * 0.45, a: (k / n) * Math.PI * 2 + rng.gauss() * 0.3, y0: 0.08, droop: 0.12 * s, flex: 0.06, ao: [0.55, 1.05] });
      if (stage >= 3) for (let k = 0; k < 2; k++) card(b, rng, { cell: ACELL.potatoFlower, h: 0.6, w: 0.42, a: k * 1.6 + rng.next(), y0: 0.1, flex: 0.08, ao: [0.8, 1.1] });
      if (stage === 4) for (let k = 0; k < 2; k++) card(b, rng, { cell: ACELL.potatoLeaves, h: 0.45, w: 0.55, tilt: 1.1, a: rng.next() * 6.28, y0: 0.08, droop: 0.15, ao: [0.6, 0.9] });
      return b.build();
    }
    case 'quinoa': {
      // haste com folhas (rômbicas) e panícula no topo (cor por instância: vermelha, laranja, roxa, amarela)
      const H = 1.5 * s;
      const n = stage === 1 ? 2 : 3;
      for (let k = 0; k < n; k++) card(b, rng, { cell: ACELL.quinoaLeaves, h: H * 0.85, w: 0.5 * Math.max(0.6, s), a: (k / n) * Math.PI + rng.gauss() * 0.15, tilt: 0.04, flex: 0.12, ao: [0.6, 1.05] });
      // copa de folhas inclinadas (volume visto de cima)
      const m = stage === 1 ? 3 : 5;
      for (let k = 0; k < m; k++) card(b, rng, { cell: ACELL.quinoaLeaves, h: H * 0.55, w: 0.42 * Math.max(0.6, s), a: (k / m) * Math.PI * 2 + rng.gauss() * 0.3, tilt: 0.55 + rng.next() * 0.35, y0: H * 0.18, droop: 0.08 * s, flex: 0.1, ao: [0.65, 1.05] });
      return b.build();
    }
    case 'barley': {
      // colmo: várias hastes num tufo (vista de cima forma um tapete denso)
      const H = (stage === 4 ? 0.95 : 0.9) * s;
      const cell = stage === 4 ? ACELL.barleyRipe : stage >= 2 ? ACELL.barleyGreen : ACELL.punaGrass;
      for (let k = 0; k < 3; k++) card(b, rng, { cell, h: H, w: 0.75, a: (k / 3) * Math.PI + rng.gauss() * 0.12, tilt: 0.03, flex: stage === 4 ? 0.2 : 0.14, ao: [0.6, 1.08] });
      // espigas inclinadas em todas as direções: de cima, o campo forma um tapete contínuo
      for (let k = 0; k < 4; k++) card(b, rng, { cell, h: H * 0.85, w: 0.6, tilt: 0.55 + rng.next() * 0.3, a: (k / 4) * Math.PI * 2 + rng.gauss() * 0.3, droop: 0.1, flex: 0.15, ao: [0.75, 1.05] });
      return b.build();
    }
    case 'fava': {
      const H = 1.1 * s;
      const cell = stage >= 3 ? ACELL.favaPods : ACELL.favaLeaves;
      const n = stage === 1 ? 2 : 3;
      for (let k = 0; k < n; k++) card(b, rng, { cell: k === 0 ? ACELL.favaLeaves : cell, h: H, w: 0.45 * Math.max(0.6, s), a: (k / n) * Math.PI + rng.gauss() * 0.1, tilt: 0.02, flex: 0.07, ao: [0.6, 1.05] });
      // hastes abertas em leque (moita densa vista de cima)
      const m = stage === 1 ? 2 : 4;
      for (let k = 0; k < m; k++) card(b, rng, { cell: k % 2 ? cell : ACELL.favaLeaves, h: H * 0.8, w: 0.4 * Math.max(0.6, s), a: (k / m) * Math.PI * 2 + rng.gauss() * 0.3, tilt: 0.45 + rng.next() * 0.3, droop: 0.06, flex: 0.08, ao: [0.65, 1.05] });
      return b.build();
    }
  }
}

/**
 * Painço (milheto) e sorgo, no atlas do País do Vento. Painço: touceira de colmos finos (~1,8 m)
 * com espigas em vela; sorgo: colmo grosso e alto (~2,3 m) com folhas largas de nervura clara e
 * panícula compacta castanho-avermelhada. A espiga/panícula é a malha `panicle` (tingida por
 * instância ao amadurecer); a folhagem madura seca para palha.
 */
function windCrop(b: GeometryBuilder, rng: RNG, crop: 'millet' | 'sorghum', stage: PlantStage | 'stubble' | 'panicle') {
  const millet = crop === 'millet';
  const H = millet ? 1.8 : 2.3;
  if (stage === 'panicle') {
    if (millet) for (let k = 0; k < 3; k++) card(b, rng, { wind: true, cell: WCELL.milletHead, h: 0.62, w: 0.13, a: (k / 3) * Math.PI + 0.3, tilt: 0.06 + k * 0.05, base: new THREE.Vector3(0, H * 0.72, 0), y0: H * 0.72, flex: 0.25, ao: [0.85, 1.1], normalK: 0.3, rows: 3 });
    else for (let k = 0; k < 2; k++) card(b, rng, { wind: true, cell: WCELL.sorghumHead, h: 0.75, w: 0.42, a: (k / 2) * Math.PI + 0.5, tilt: 0.04, base: new THREE.Vector3(0, H * 0.74, 0), y0: H * 0.74, flex: 0.2, ao: [0.85, 1.1], normalK: 0.3, rows: 3 });
    return b.build();
  }
  if (stage === 'stubble') {
    for (let k = 0; k < 3; k++) card(b, rng, { wind: true, cell: WCELL.strawLeaves, h: 0.3, w: 0.35, a: (k / 3) * Math.PI, ao: [0.7, 1] });
    return b.build();
  }
  if (stage === 0) {
    for (let k = 0; k < 2; k++) card(b, rng, { wind: true, cell: millet ? WCELL.milletLeaves : WCELL.sorghumLeaves, h: 0.2, w: 0.22, a: (k / 2) * Math.PI, ao: [0.7, 1.05], flex: 0.03 });
    return b.build();
  }
  const s = stage === 1 ? 0.3 : stage === 2 ? 0.62 : 1;
  const cell = stage === 4 ? WCELL.strawLeaves : millet ? WCELL.milletLeaves : WCELL.sorghumLeaves;
  const n = stage === 1 ? 2 : 3;
  for (let k = 0; k < n; k++) card(b, rng, { wind: true, cell, h: H * s * 0.92, w: (millet ? 0.62 : 0.85) * Math.max(0.55, s), a: (k / n) * Math.PI + rng.gauss() * 0.12, tilt: 0.03, flex: 0.14, ao: [0.55, 1.05], rows: 3 });
  // folhas abertas em volta (volume visto de cima)
  const m = stage === 1 ? 2 : 4;
  for (let k = 0; k < m; k++) card(b, rng, { wind: true, cell, h: H * s * 0.6, w: (millet ? 0.5 : 0.7) * Math.max(0.55, s), tilt: 0.5 + rng.next() * 0.35, a: (k / m) * Math.PI * 2 + rng.gauss() * 0.3, y0: H * s * 0.1, droop: 0.1 * s, flex: 0.14, ao: [0.6, 1.05] });
  return b.build();
}
