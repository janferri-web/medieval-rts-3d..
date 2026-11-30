import { generateWorld } from '../../src/world/MapGenerator';
const w = generateWorld();
const C = { x: 30, z: 4 };
const cand: string[] = [];
for (let z = -140; z <= 140; z += 6)
  for (let x = -140; x <= 140; x += 6) {
    const d = Math.hypot(x - C.x, z - C.z);
    const lake = w.lakeDistance.sample(x, z);
    const f = w.forest.sample(x, z), m = w.meadow.sample(x, z), res = w.reserved.sample(x, z);
    const slope = w.slopeAt(x, z);
    if (res > 0) continue;
    if (lake > 3 && lake < 8 && f < 0.35 && d < 75 && slope < 0.2) cand.push(`clay ${x},${z} d=${d.toFixed(0)} lake=${lake.toFixed(1)} f=${f.toFixed(2)}`);
    if (lake > 15 && f > 0.15 && f < 0.5 && m < 0.5 && d > 45 && d < 110 && slope < 0.35) cand.push(`rock ${x},${z} d=${d.toFixed(0)} f=${f.toFixed(2)} m=${m.toFixed(2)} slope=${slope.toFixed(2)}`);
  }
console.log(cand.filter((c) => c.startsWith('clay')).slice(0, 30).join('\n'));
console.log(cand.filter((c) => c.startsWith('rock')).filter((_, i) => i % 4 === 0).slice(0, 60).join('\n'));
