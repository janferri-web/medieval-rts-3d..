// Mapa ASCII do lago e profundidades (para planejar a área navegável)
import { generateWorld } from '../../src/world/MapGenerator';
const w = generateWorld();
const rows: string[] = [];
for (let z = -280; z <= 120; z += 10) {
  let r = '';
  for (let x = -100; x <= 280; x += 6) {
    const h = w.heightAt(x, z);
    r += h < -4 ? '#' : h < -2 ? '=' : h < 0 ? '-' : Math.abs(x - 30) < 14 && Math.abs(z - 4) < 12 ? 'C' : Math.abs(x) <= 160 && Math.abs(z) <= 160 ? '.' : ' ';
  }
  rows.push(String(z).padStart(5) + ' ' + r);
}
console.log(rows.join('\n'));
