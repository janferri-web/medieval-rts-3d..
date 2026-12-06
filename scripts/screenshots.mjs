// Captura screenshots do mapa nos 3 níveis de zoom e registra erros de console.
// Uso: node scripts/screenshots.mjs [url] [outDir] [quality]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'screenshots';
const quality = process.argv[4] ?? 'high';
const views = JSON.parse(process.env.VIEWS ?? 'null') ?? [
  { name: 'zoom-proximo', x: -10, z: 10, zoom: 0 },
  { name: 'zoom-medio', x: 10, z: -10, zoom: 0.5 },
  { name: 'zoom-distante', x: 20, z: -20, zoom: 1 },
];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 640) }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`${url}?q=${quality}&papel=rei`);
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 600000 });
// avança a simulação (trabalhadores em atividade) antes das capturas
const simSecs = Number(process.env.SIM ?? 0);
if (simSecs) await page.evaluate((s) => { window.__game.renderer.setAnimationLoop(null); window.__game.simulate(s); }, simSecs);
for (const v of views) {
  await page.evaluate((v) => {
    const g = window.__game;
    g.renderer.setAnimationLoop(null);
    g.setView(v.x, v.z, v.zoom);
    g.renderFrame(1 / 30);
  }, v);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  await page.screenshot({ path: `${out}/${v.name}.png`, timeout: 300000 });
  console.log('shot', v.name);
}
const info = await page.evaluate(() => {
  const g = window.__game;
  const i = g.renderer.info;
  return { calls: i.render.calls, tris: i.render.triangles, res: g.world.resources.length, eco: g.economy?.stock };
});
console.log(JSON.stringify(info));
console.log(logs.join('\n'));
await browser.close();
