import { NodeIO } from '@gltf-transform/core';
import { loadGlb, normalize, hooves, weldMap, segment, SegRegions } from './segmentMounted';
// Inspeção da separação cavalo/cavaleiro: grava um glb com cores por classe (dev).
async function main() {
const [file, out, regJson, measure] = process.argv.slice(2);
const L = await loadGlb(file);
const sc = normalize(L.pos);
const h = hooves(L.pos);
console.log('escala', sc.toFixed(3), 'cascos', JSON.stringify(Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v.map((x) => +x.toFixed(3))]))));
if (measure) {
  // perfil: por z, faixa de y ocupada e |x| máx
  for (let z = -1.4; z < 1.4; z += 0.1) {
    const s = L.pos.filter((p) => p[2] >= z && p[2] < z + 0.1);
    if (!s.length) continue;
    const occ = [...new Set(s.map((p) => Math.floor(p[1] / 0.05)))].sort((a, b) => a - b);
    const runs: string[] = []; let st = occ[0], pv = occ[0];
    for (const b of occ.slice(1).concat([1e9])) { if (b !== pv + 1) { runs.push(`${(st * 0.05).toFixed(2)}-${((pv + 1) * 0.05).toFixed(2)}`); st = b; } pv = b; }
    console.log(z.toFixed(1), 'x', Math.max(...s.map((p) => Math.abs(p[0]))).toFixed(2), 'y', runs.join(' '));
  }
}
const R: SegRegions = JSON.parse(regJson);
const weld = weldMap(L.pos, 0.004);
const lab = segment(L, R, weld);
const cnt = [0, 0, 0]; for (const l of lab) cnt[l]++;
console.log('rótulos cavalo/cavaleiro/rédeas', cnt.join('/'));
{
  const rp = L.pos.filter((_, i) => lab[i] === 1);
  const top = Math.max(...rp.map((p) => p[1]));
  const seat = Math.min(...rp.filter((p) => Math.abs(p[0]) < 0.1 && p[2] > -0.35 && p[2] < 0.15).map((p) => p[1]));
  const hp = L.pos.filter((_, i) => lab[i] === 0);
  const wz = hp.filter((p) => Math.abs(p[0]) < 0.08 && p[2] > 0.3 && p[2] < 0.6);
  console.log('cavaleiro: topo', top.toFixed(3), 'assento', seat.toFixed(3), 'altura sentado', (top - seat).toFixed(3));
}
// glb de inspeção com cores por rótulo e posições normalizadas
const doc = L.src; const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
prim.getAttribute('POSITION')!.setArray(new Float32Array(L.pos.flat()));
const col = new Float32Array(L.pos.length * 4);
const C = [[0.75, 0.55, 0.35], [0.3, 0.5, 0.9], [1, 0.1, 0.1]];
lab.forEach((l, i) => col.set([...C[l], 1], i * 4));
prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(col).setBuffer(doc.getRoot().listBuffers()[0]));
await new NodeIO().write(out, doc);
}
main();
