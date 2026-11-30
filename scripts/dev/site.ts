import { generateWorld } from '../../src/world/MapGenerator';
const w = generateWorld();
const out: string[] = [];
for (let z = -40; z <= 60; z += 10)
  for (let x = -40; x <= 60; x += 10) {
    let mn = 1e9, mx = -1e9;
    for (let dz = -16; dz <= 16; dz += 4) for (let dx = -16; dx <= 16; dx += 4) { const h = w.heightAt(x + dx, z + dz); mn = Math.min(mn, h); mx = Math.max(mx, h); }
    out.push(`${x},${z} d=${w.lakeDistance.sample(x, z).toFixed(0)} m=${w.meadow.sample(x, z).toFixed(2)} f=${w.forest.sample(x,z).toFixed(2)} relevo=${(mx - mn).toFixed(2)} h=${w.heightAt(x,z).toFixed(1)}`);
  }
console.log(out.filter((l) => /m=0\.[89]|m=1/.test(l) && +l.split('d=')[1].split(' ')[0] < 50).join('\n'));
