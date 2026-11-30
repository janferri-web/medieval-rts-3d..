/**
 * Baixa os assets CC0 do MakeHuman (malha base hm08, esqueleto, pesos e targets)
 * para .cache/makehuman. Licença: CC0 (ver LICENSE.md do repositório MakeHuman).
 * Uso: npx tsx scripts/characters/fetch.ts
 */
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const BASE = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/';
export const FILES = [
  '3dobjs/base.obj',
  'rigs/default.mhskel',
  'rigs/default_weights.mhw',
  'eyes/high-poly/high-poly.obj',
  'targets/macrodetails/caucasian-male-young.target',
  'targets/macrodetails/caucasian-female-young.target',
  'targets/macrodetails/universal-male-young-maxmuscle-averageweight.target',
  'targets/macrodetails/universal-female-young-maxmuscle-averageweight.target',
  'targets/macrodetails/universal-male-young-averagemuscle-minweight.target',
  'targets/macrodetails/universal-female-young-averagemuscle-minweight.target',
  'targets/macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions.target',
  'targets/macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target',
  'targets/macrodetails/height/male-young-averagemuscle-averageweight-maxheight.target',
  'targets/macrodetails/height/female-young-averagemuscle-averageweight-maxheight.target',
  'targets/macrodetails/height/male-young-averagemuscle-averageweight-minheight.target',
  'targets/macrodetails/height/female-young-averagemuscle-averageweight-minheight.target',
  'targets/macrodetails/african-male-young.target',
  'targets/macrodetails/asian-male-young.target',
  'targets/macrodetails/asian-female-young.target',
];
const OUT = join(process.cwd(), '.cache', 'makehuman');

(async () => {
  for (const f of FILES) {
    const dst = join(OUT, f);
    if (existsSync(dst)) continue;
    mkdirSync(dirname(dst), { recursive: true });
    const res = await fetch(BASE + f);
    if (!res.ok) {
      console.warn('falhou', res.status, f);
      continue;
    }
    writeFileSync(dst, Buffer.from(await res.arrayBuffer()));
    console.log('ok', f);
  }
})();
