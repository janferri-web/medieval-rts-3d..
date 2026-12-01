// Mapa ASCII das regiões (etapa 4): altura, água, caminhos, floresta e puna
import { generateWorld } from '../../src/world/MapGenerator';
const t0 = Date.now();
const w = generateWorld();
console.log(`gerado em ${Date.now() - t0} ms, ${w.sizeX}x${w.sizeZ}`);
const rows: string[] = [];
for (let z = -280; z <= 280; z += 12) {
  let r = '';
  for (let x = -730; x <= 284; x += 7) {
    const h = w.heightAt(x, z);
    const wl = w.waterLevel.sample(x, z);
    let c = ' ';
    if (h < 0) c = '~';
    else if (wl > -100 && h < wl) c = '=';
    else if (w.path.sample(x, z) > 0.5) c = '#';
    else if (h > 150) c = '^';
    else if (h > 60) c = 'M';
    else if (h > 28) c = 'm';
    else if (w.forest.sample(x, z) > 0.45) c = 'T';
    else if (w.forest.sample(x, z) > 0.15) c = 't';
    else if (w.wet.sample(x, z) > 0.5) c = ',';
    else if (w.andes.sample(x, z) > 0.6) c = '.';
    else if (w.village.sample(x, z) > 0.5) c = 'v';
    else c = '-';
    r += c;
  }
  rows.push(String(z).padStart(5) + ' ' + r);
}
console.log(rows.join('\n'));
let mx = -1e9; for (const v of w.height.data) mx = Math.max(mx, v);
console.log('altura máx', mx.toFixed(1), 'h(-400,0)=', w.heightAt(-400, 0).toFixed(1), 'h(-250,0)=', w.heightAt(-250, 0).toFixed(1), 'h(30,4)=', w.heightAt(30, 4).toFixed(2));
