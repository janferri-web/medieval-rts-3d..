import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RNG } from '../utils/random';
import { Simplex2 } from '../utils/noise';
import { saturate } from '../utils/math';
import { CELL, GeometryBuilder } from './GeometryBuilder';

const UP = new THREE.Vector3(0, 1, 0);

/** Normal "macia" voltada para cima: vegetação rasteira iluminada como o solo. */
const upNormal = (k: number) => (_p: THREE.Vector3, cardN: THREE.Vector3) => cardN.clone().multiplyScalar(1 - k).add(new THREE.Vector3(0, k, 0)).normalize();

/** Tufo com planos cruzados (grama, flores, juncos). */
export function crossTuft(cell: number, width: number, height: number, planes: number, seed: number, flex = 0.12): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const a0 = rng.next() * Math.PI;
  for (let k = 0; k < planes; k++) {
    const a = a0 + (k / planes) * Math.PI;
    const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const tilt = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(rng.gauss() * 0.08 * height);
    b.card({
      base: new THREE.Vector3(0, -0.03, 0),
      axis: new THREE.Vector3(tilt.x, height, tilt.z),
      side,
      width,
      cell,
      rows: 2,
      droop: 0,
      normal: upNormal(0.75),
      color: (p) => {
        const t = saturate(p.y / height);
        const ao = 0.68 + 0.4 * t;
        return [ao, ao, ao];
      },
      bend: (p) => flex * Math.pow(saturate(p.y / height), 2) * height,
      phase: rng.next() * 6.28,
    });
  }
  return b.build();
}

/** Samambaia: frondes arqueadas em roseta. */
export function fernRosette(seed: number, length = 0.9): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rng.gauss() * 0.2;
    const tilt = rng.range(0.55, 0.95);
    const L = length * rng.range(0.75, 1.1);
    const dir = new THREE.Vector3(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt));
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
    b.card({
      base: new THREE.Vector3(0, 0, 0),
      axis: dir.multiplyScalar(L),
      side,
      width: L * 0.62,
      cell: CELL.fern,
      rows: 3,
      droop: L * 0.55,
      normal: upNormal(0.6),
      color: (p) => {
        const r = Math.hypot(p.x, p.z) / L;
        const ao = 0.55 + 0.45 * saturate(r * 1.3);
        return [ao, ao, ao];
      },
      bend: (p) => 0.1 * Math.hypot(p.x, p.z),
      phase: rng.next() * 6.28,
    });
  }
  return b.build();
}

/** Arbusto em domo (salgueiro-anão, mirtilo). */
export function shrubDome(seed: number, radius = 0.8, cards = 12): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const center = new THREE.Vector3(0, radius * 0.35, 0);
  for (let k = 0; k < cards; k++) {
    const th = rng.next() * Math.PI * 2;
    const el = rng.range(0.15, 1.3);
    const outward = new THREE.Vector3(Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el));
    const c = center.clone().addScaledVector(outward, radius * rng.range(0.35, 0.75));
    const dir = outward.clone().multiplyScalar(0.5).add(new THREE.Vector3(rng.gauss() * 0.3, 0.8, rng.gauss() * 0.3)).normalize();
    const side = new THREE.Vector3().crossVectors(dir, UP);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().applyAxisAngle(dir, rng.gauss() * 0.8);
    const size = radius * rng.range(1.0, 1.4);
    b.card({
      base: c.clone().addScaledVector(dir, -size * 0.5),
      axis: dir.clone().multiplyScalar(size),
      side,
      width: size,
      cell: CELL.shrub,
      rows: 1,
      normal: (p, cardN) => p.clone().sub(center).normalize().multiplyScalar(0.7).addScaledVector(cardN, 0.3).normalize(),
      color: (p) => {
        const r = p.distanceTo(center) / radius;
        const ao = 0.45 + 0.55 * saturate(r);
        return [ao, ao, ao];
      },
      bend: (p) => 0.05 * p.y,
      phase: rng.next() * 6.28,
    });
  }
  return b.build();
}

/** Plantas rasteiras planas (corniso-anão) — cards quase horizontais. */
export function flatPatch(seed: number, size = 0.55): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  for (let k = 0; k < 2; k++) {
    const a = rng.next() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), 0.12, Math.sin(a)).normalize();
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
    b.card({
      base: new THREE.Vector3(rng.gauss() * 0.1, 0.04 + k * 0.03, rng.gauss() * 0.1).addScaledVector(dir, -size * 0.5),
      axis: dir.multiplyScalar(size),
      side,
      width: size,
      cell: CELL.bunchberry,
      rows: 1,
      normal: upNormal(0.9),
      color: () => [0.85, 0.85, 0.85],
      bend: () => 0.02,
    });
  }
  return b.build();
}

/** Rocha irregular: icosaedro deslocado por ruído e cortado por planos (facetas de granito). */
export function rockGeometry(seed: number, detail: number): THREE.BufferGeometry {
  const rng = new RNG(seed);
  const noise = new Simplex2(seed * 7 + 3);
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const planes: { n: THREE.Vector3; d: number }[] = [];
  const np = rng.int(4, 7);
  for (let i = 0; i < np; i++) {
    const n = new THREE.Vector3(rng.gauss(), rng.gauss() * 0.7 + 0.2, rng.gauss()).normalize();
    planes.push({ n, d: rng.range(0.62, 0.88) });
  }
  const sx = rng.range(0.85, 1.25);
  const sy = rng.range(0.55, 0.8);
  const sz = rng.range(0.75, 1.1);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n3 =
      (noise.fbm(v.x * 1.3 + 3, v.y * 1.3, 4) + noise.fbm(v.y * 1.3, v.z * 1.3 + 7, 4) + noise.fbm(v.z * 1.3 - 5, v.x * 1.3, 4)) / 3;
    const fine = (noise.noise(v.x * 6, v.z * 6 + v.y * 3) + noise.noise(v.y * 6 + 2, v.x * 6)) * 0.02;
    v.multiplyScalar(1 + n3 * 0.32 + fine);
    for (const p of planes) {
      const d = v.dot(p.n);
      if (d > p.d) v.addScaledVector(p.n, -(d - p.d) * 0.9);
    }
    v.set(v.x * sx, v.y * sy, v.z * sz);
    // base achatada (rocha assentada)
    if (v.y < -0.35 * sy) v.y = -0.35 * sy + (v.y + 0.35 * sy) * 0.25;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const ao = 0.55 + 0.45 * saturate((y + 0.3 * sy) / (0.9 * sy));
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeBoundingSphere();
  return g;
}

/** Tronco caído com musgo, extremidades quebradas. */
export function logGeometry(seed: number, length: number, radius: number, lod: number): THREE.BufferGeometry {
  const b = new GeometryBuilder();
  const rng = new RNG(seed);
  const segs = lod === 0 ? 8 : 3;
  const path: THREE.Vector3[] = [];
  const radii: number[] = [];
  const bow = rng.gauss() * 0.15;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    path.push(new THREE.Vector3(-length / 2 + t * length, Math.sin(t * Math.PI) * 0.06, Math.sin(t * Math.PI) * bow));
    radii.push(radius * (1.15 - t * 0.45) * (1 + (i === 0 ? 0.25 : 0)));
  }
  b.tube({
    path,
    radii,
    sides: lod === 0 ? 9 : 5,
    uRange: [0, 0.5],
    vScale: 1.6,
    capEnd: true,
    color: (p) => {
      // musgo na parte superior
      const top = saturate((p.y - 0.02) / (radius * 0.8));
      return [0.8 - 0.25 * top, 0.8 - 0.05 * top, 0.75 - 0.4 * top];
    },
    bend: () => 0,
  });
  return b.build();
}
