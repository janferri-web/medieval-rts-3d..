import { generateWorld } from '../../src/world/MapGenerator';
const w = generateWorld();
for (const z of [-40, 0, 40]) {
  let s = `z=${z}\n`;
  for (let x = -190; x >= -330; x -= 10) {
    const g = w.height;
    const i = Math.round(z - g.z0) * g.sizeX + Math.round(x - g.x0);
    const a = w.splat, b = w.splatB;
    s += `x=${x} A=${w.andes.sample(x, z).toFixed(2)} f=${w.forest.sample(x, z).toFixed(2)} splat=[${a[i*4]},${a[i*4+1]},${a[i*4+2]},${a[i*4+3]}] B=[${b[i*4]},${b[i*4+1]},${b[i*4+2]},${b[i*4+3]}] grass=${255-a[i*4]-a[i*4+1]-a[i*4+2]-a[i*4+3]-b[i*4]-b[i*4+1]-b[i*4+2]-b[i*4+3]}\n`;
  }
  console.log(s);
}
