import { generateWorld } from '../../src/world/MapGenerator';
import { NavGrid } from '../../src/game/NavGrid';
import { Field } from '../../src/farm/Field';
import { CROPS } from '../../src/farm/CropTypes';
const w = generateWorld();
const nav = new NavGrid(w);
const reasons: Record<string, number> = {};
let ok = 0;
for (let z = -90; z <= 150; z += 9)
  for (let x = -262; x >= -440; x -= 9) {
    const f = new Field(CROPS.barley, x, z, w, nav, []);
    if (f.valid && f.area >= 300) ok++;
    else for (const r of f.valid ? ['area<300 (' + f.area + ')'] : f.reasons) reasons[r.replace(/\d+/g, '#')] = (reasons[r.replace(/\d+/g, '#')] ?? 0) + 1;
  }
console.log('ok', ok, reasons);
