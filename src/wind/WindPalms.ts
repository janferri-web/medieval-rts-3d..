import * as THREE from 'three';
import type { Game } from '../core/Game';
import { GeometryBuilder } from '../vegetation/GeometryBuilder';
import { InstancedLayer } from '../render/InstancedLayer';
import { patchMaterial } from '../render/Materials';
import { RNG } from '../utils/random';
import { WCELL, windRect } from './WindAtlas';

/**
 * Palmeiras-imperiais (Roystonea oleracea) da capital do País do Vento: estipe liso cinza-claro,
 * colunar com leve barriga e cicatrizes anelares, palmito verde e lustroso no topo e coroa de
 * folhas pinadas longas que sobem e arqueiam até pender. Plantadas nos canteiros da praça, do
 * pátio do palácio e da avenida do portão (o canteiro bloqueia a passagem).
 */

const UP = new THREE.Vector3(0, 1, 0);
const sat = (x: number) => Math.min(1, Math.max(0, x));

export function royalPalm(seed: number, lod: number) {
  const rng = new RNG(seed);
  const bark = new GeometryBuilder();
  const fol = new GeometryBuilder();
  const T = rng.range(11.5, 14.5);
  const shaft = rng.range(1.9, 2.4); // palmito (bainhas verdes)
  const segs = lod === 0 ? 16 : lod === 1 ? 8 : 4;
  const path: THREE.Vector3[] = [];
  const radii: number[] = [];
  const lean = new THREE.Vector3(rng.gauss() * 0.012, 0, rng.gauss() * 0.012);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, y = t * (T + shaft);
    path.push(new THREE.Vector3(lean.x * y, y, lean.z * y));
    // base alargada, barriga no meio do estipe, afina sob o palmito; palmito um pouco mais largo
    const belly = 1 + 0.16 * Math.exp(-Math.pow((y - T * 0.45) / (T * 0.22), 2));
    const foot = 1 + 0.35 * Math.exp(-y * 1.4);
    const r = y < T ? 0.26 * belly * foot * (1 - 0.12 * (y / T)) : 0.27 * (1 - 0.25 * sat((y - T) / shaft) ** 2);
    radii.push(r);
  }
  const top = path[segs].clone();
  const bendAt = (p: THREE.Vector3) => 0.12 * Math.pow(sat(p.y / (T + shaft)), 2.2);
  bark.tube({
    path,
    radii,
    sides: lod === 0 ? 10 : lod === 1 ? 7 : 4,
    // metade clara do atlas (casca lisa com lenticelas = cicatrizes anelares)
    uRange: [0.56, 0.94],
    vScale: 3.2,
    color: (p) => {
      if (p.y > T) {
        const k = 0.92 + 0.08 * Math.sin(p.y * 7);
        return [0.36 * k, 0.56 * k, 0.24 * k];
      }
      const k = 0.86 + 0.08 * Math.sin(p.y * 1.7) - 0.12 * sat(1 - p.y / 1.2);
      return [0.7 * k, 0.69 * k, 0.65 * k];
    },
    bend: bendAt,
  });
  const tipFlex = (p: THREE.Vector3) => bendAt(top) + 0.11 * Math.hypot(p.x - top.x, p.z - top.z) + 0.03 * Math.max(0, p.y - top.y);
  const crownN = (p: THREE.Vector3, cn: THREE.Vector3) => {
    const v = p.clone().sub(top);
    v.y = v.y * 0.5 + 1.2;
    return v.normalize().multiplyScalar(0.55).addScaledVector(cn, 0.45).normalize();
  };
  const green = (p: THREE.Vector3): [number, number, number] => {
    const r = Math.hypot(p.x - top.x, p.z - top.z);
    const k = (0.62 + 0.38 * sat(r / 4)) * (0.88 + 0.12 * sat((p.y - top.y + 2) / 3));
    // folhas da Roystonea: verde mais vivo que a tamareira (o atlas é cinza-esverdeado)
    return [0.72 * k, 0.98 * k, 0.6 * k];
  };
  // coroa: ~16 folhas longas em espiral, sobem e arqueiam (as velhas pendem abaixo do palmito)
  const n = lod === 0 ? 17 : lod === 1 ? 12 : 7;
  let az = rng.next() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    az += 2.39996 + rng.gauss() * 0.1;
    const age = i / (n - 1);
    const elev = 1.05 - 1.15 * age + rng.gauss() * 0.07;
    const d = new THREE.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
    const L = rng.range(3.7, 4.7);
    const base = top.clone().add(new THREE.Vector3(0, -0.1 - age * 0.25, 0));
    const side = new THREE.Vector3().crossVectors(d, UP);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const planes = lod === 0 ? 2 : 1;
    for (let k = 0; k < planes; k++) {
      // folíolos pendentes dos dois lados da ráquis (V aberto para baixo)
      const sd = side.clone().applyAxisAngle(d, planes === 2 ? (k ? 0.55 : -0.55) : 0);
      fol.card({
        base,
        axis: d.clone().multiplyScalar(L),
        side: sd,
        width: L * 0.5,
        cell: WCELL.dateFrond,
        rect: windRect(WCELL.dateFrond),
        rows: lod === 0 ? 6 : lod === 1 ? 3 : 2,
        droop: L * (0.32 + 0.5 * age),
        normal: crownN,
        color: green,
        bend: tipFlex,
        phase: rng.next() * 6.28,
      });
    }
  }
  return { bark: bark.build(), foliage: fol.build() };
}

/** Camada instanciada das palmeiras-imperiais nos canteiros (`proc:canteiro`) da capital. */
export function buildRoyalPalms(g: Game, spots: { x: number; z: number; y: number }[]) {
  const q = g.q;
  const foliage = new THREE.MeshStandardMaterial({ map: g.tex.wind, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 });
  foliage.alphaToCoverage = q.antialias;
  patchMaterial(foliage, { wind: true, noBackfaceFlip: true, alphaMipFix: true, translucency: 0.25, nearFade: 9 }, undefined, 'wind-royal');
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: g.tex.wind, alphaTest: 0.5, side: THREE.DoubleSide });
  patchMaterial(depth, { wind: true }, undefined, 'wind-royal');
  const tm = g.vegetation.treeMaterials;
  const [d0, d1] = q.treeLodDistances;
  const layers: InstancedLayer[] = [];
  const group = new THREE.Group();
  const variants = [0, 1].map((v) => {
    const lods = [0, 1, 2].map((lod) => {
      const geo = royalPalm(3300 + v * 29, lod);
      return {
        parts: [
          { geometry: geo.bark, material: tm.bark, depthMaterial: tm.barkDepth },
          { geometry: geo.foliage, material: foliage, depthMaterial: depth },
        ],
        maxDistance: lod === 0 ? d0 * 1.3 : lod === 1 ? d1 * 1.4 : Infinity,
      };
    });
    const l = new InstancedLayer(`pv.palmeira_imperial.${v}`, lods, g.grid, { castShadow: true, useColor: true, shadowLods: 2 });
    layers.push(l);
    group.add(l.group);
    return l;
  });
  const rng = new RNG(7177);
  const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), c = new THREE.Color();
  spots.forEach((p, i) => {
    const s = rng.range(0.94, 1.08);
    qq.setFromEuler(new THREE.Euler(0, rng.next() * 6.28, 0));
    m.compose(new THREE.Vector3(p.x, p.y + 0.3, p.z), qq, new THREE.Vector3(s, s, s));
    const t = rng.range(0.95, 1.04);
    variants[i % 2].add(m, c.setRGB(t, t, t));
  });
  for (const l of layers) l.finalize();
  return { group, layers };
}
