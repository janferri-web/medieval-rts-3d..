/** Medidas do cavaleiro sentado numa malha montada (dev): assento, pés, mãos. */
import { readFileSync } from 'fs';
import { loadGlb, normalize, weldMap, segment, type V3 } from './segmentMounted';
async function main() {
  const [file, reg] = process.argv.slice(2);
  const L = await loadGlb(file);
  normalize(L.pos);
  const lab = segment(L, JSON.parse(readFileSync(reg, 'utf8')), weldMap(L.pos, 0.004));
  const R = L.pos.filter((_, i) => lab[i] === 1);
  const f = (v: V3) => v.map((x) => x.toFixed(3)).join(',');
  const top = Math.max(...R.map((p) => p[1]));
  const seatPts = R.filter((p) => Math.abs(p[0]) < 0.06 && p[2] > -0.4 && p[2] < 0.2);
  const seat = Math.min(...seatPts.map((p) => p[1]));
  console.log('topo', top.toFixed(3), 'assento', seat.toFixed(3));
  for (const sx of [1, -1]) {
    const side = R.filter((p) => p[0] * sx > 0.08);
    const ymin = Math.min(...side.map((p) => p[1]));
    const foot = side.filter((p) => p[1] < ymin + 0.16);
    const toe = foot.reduce((a, p) => (p[2] > a[2] ? p : a));
    const heel = foot.reduce((a, p) => (p[2] < a[2] ? p : a));
    const sl = side.filter((p) => Math.abs(p[1] - (ymin + 0.13)) < 0.015 && p[2] < toe[2] - 0.08);
    const ank = sl.reduce((a, p) => [a[0] + p[0] / sl.length, a[1] + p[1] / sl.length, a[2] + p[2] / sl.length] as V3, [0, 0, 0] as V3);
    // joelho: ponto mais à frente da perna entre o assento e 0,35 m abaixo
    const leg = side.filter((p) => p[1] < seat + 0.05 && p[1] > seat - 0.4 && p[0] * sx < 0.45);
    const knee = leg.reduce((a, p) => (p[2] > a[2] ? p : a));
    const hand = side.filter((p) => p[1] > seat + 0.1).reduce((a, p) => (p[2] > a[2] ? p : a));
    console.log(sx > 0 ? 'L' : 'R', 'sola', ymin.toFixed(3), 'dedo', f(toe), 'calcanhar', f(heel), 'tornozelo~', f(ank), 'joelho(frente)', f(knee), 'mão(frente)', f(hand));
  }
}
if (!process.env.RIDER_GLB) main();
// glb só do cavaleiro + marcadores (dev): RIDER_GLB=<saída> MARK='x,y,z;x,y,z'
import { Document, NodeIO } from '@gltf-transform/core';
export async function riderGlb(file: string, reg: string, out: string, marks: V3[]) {
  const L = await loadGlb(file);
  normalize(L.pos);
  const lab = segment(L, JSON.parse(readFileSync(reg, 'utf8')), weldMap(L.pos, 0.004));
  const d = new Document(), b = d.createBuffer(), sc = d.createScene();
  const tri: number[] = [];
  for (let t = 0; t < L.idx.length; t += 3) if (lab[L.idx[t]] === 1 && lab[L.idx[t + 1]] === 1 && lab[L.idx[t + 2]] === 1) tri.push(L.idx[t], L.idx[t + 1], L.idx[t + 2]);
  const add = (pos: number[], idx: number[], col: number[]) =>
    sc.addChild(d.createNode().setMesh(d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(b)).setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)).setBuffer(b)).setMaterial(d.createMaterial().setBaseColorFactor([...col, 1] as any)))));
  add(L.pos.flat(), tri, [0.75, 0.75, 0.78]);
  for (const m of marks) {
    const s = 0.025, P: number[] = [], I: number[] = [];
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) P.push(m[0] + x * s, m[1] + y * s, m[2] + z * s);
    I.push(0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5);
    add(P, I, [1, 0.1, 0.1]);
  }
  await new NodeIO().write(out, d);
}
if (process.env.RIDER_GLB) riderGlb(process.argv[2], process.argv[3], process.env.RIDER_GLB, (process.env.MARK ?? '').split(';').filter(Boolean).map((s) => s.split(',').map(Number) as V3));
