/**
 * Gera todas as texturas procedurais do projeto em public/textures.
 * Uso: npm run textures
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Img, RNG, StrokeCanvas, save, normalFromHeight, dilateColor, blur, clamp } from './lib';
import { grassLayer, forestFloorLayer, rockLayer, sandLayer, mudLayer, Layer } from './terrain';
import { FOLIAGE_CELLS } from './foliage';
import { ANDES_CELLS } from './andes';
import { CERRADO_CELLS } from './cerrado';
import { WIND_CELLS } from './wind';
import { cerradoGrassLayer, lateriteLayer, quartziteLayer, quartzSandLayer } from './terrain3';
import { beachSandLayer, duneSandLayer, peatLayer, sandstoneLayer } from './terrain4';
import { punaLayer, bofedalLayer, pathLayer, snowLayer, tilledLayer } from './terrain2';
import { spruceBark, birchBark, waterNormalHeight, noiseTex } from './misc';
import { ashlar, slate, planks, plaster } from './castle';

const OUT = join(process.cwd(), 'public', 'textures');
mkdirSync(OUT, { recursive: true });

const only = process.argv[2];
const want = (k: string) => !only || only.split(',').includes(k);

async function terrain() {
  const S = 1024;
  const layers: [string, () => Layer, number][] = [
    ['grass', () => grassLayer(S, 101), 5],
    ['forest', () => forestFloorLayer(S, 202), 6],
    ['rock', () => rockLayer(S, 303), 7],
    ['sand', () => sandLayer(S, 404), 5],
    ['mud', () => mudLayer(S, 505), 5],
  ];
  for (const [name, fn, nStrength] of layers) {
    if (process.argv[3] && !process.argv[3].split(',').includes(name)) continue;
    const t0 = Date.now();
    const L = fn();
    const nm = normalFromHeight(L.height, nStrength * (S / 512));
    await save(join(OUT, `terrain_${name}_albedo.webp`), S, S, [[L.albedo, 0], [L.albedo, 1], [L.albedo, 2], [L.height, 0]], { quality: 92 });
    await save(join(OUT, `terrain_${name}_normal.webp`), S, S, [[nm, 0], [nm, 1], [L.rough, 0], [L.ao, 0]], { quality: 94 });
    console.log(`terrain ${name} ${Date.now() - t0}ms`);
  }
}

/** Etapa 4: segunda array de camadas do terreno (512², economiza memória no Android). */
async function terrain2() {
  const S = 512;
  const layers: [string, () => Layer, number][] = [
    ['puna', () => punaLayer(S, 606), 5],
    ['bofedal', () => bofedalLayer(S, 707), 3.5],
    ['path', () => pathLayer(S, 808), 5],
    ['snow', () => snowLayer(S, 909), 3],
    ['tilled', () => tilledLayer(S, 1010), 6],
  ];
  for (const [name, fn, nStrength] of layers) {
    if (process.argv[3] && !process.argv[3].split(',').includes(name)) continue;
    const t0 = Date.now();
    const L = fn();
    const nm = normalFromHeight(L.height, nStrength * (S / 512));
    await save(join(OUT, `terrain_${name}_albedo.webp`), S, S, [[L.albedo, 0], [L.albedo, 1], [L.albedo, 2], [L.height, 0]], { quality: 90 });
    await save(join(OUT, `terrain_${name}_normal.webp`), S, S, [[nm, 0], [nm, 1], [L.rough, 0], [L.ao, 0]], { quality: 92 });
    console.log(`terrain2 ${name} ${Date.now() - t0}ms`);
  }
}

/** Chapada: terceira array de camadas (512²). */
async function terrain3() {
  const S = 512;
  const layers: [string, () => Layer, number][] = [
    ['cerrado', () => cerradoGrassLayer(S, 1111), 4.5],
    ['laterite', () => lateriteLayer(S, 1212), 4],
    ['quartzite', () => quartziteLayer(S, 1313), 6],
    ['qsand', () => quartzSandLayer(S, 1414), 3.5],
  ];
  for (const [name, fn, nStrength] of layers) {
    if (process.argv[3] && !process.argv[3].split(',').includes(name)) continue;
    const t0 = Date.now();
    const L = fn();
    const nm = normalFromHeight(L.height, nStrength * (S / 512));
    await save(join(OUT, `terrain_${name}_albedo.webp`), S, S, [[L.albedo, 0], [L.albedo, 1], [L.albedo, 2], [L.height, 0]], { quality: 90 });
    await save(join(OUT, `terrain_${name}_normal.webp`), S, S, [[nm, 0], [nm, 1], [L.rough, 0], [L.ao, 0]], { quality: 92 });
    console.log(`terrain3 ${name} ${Date.now() - t0}ms`);
  }
}

/** Areias do Norte: quarta array de camadas (512²). */
async function terrain4() {
  const S = 512;
  const layers: [string, () => Layer, number][] = [
    ['dune', () => duneSandLayer(S, 1515), 3.2],
    ['beach', () => beachSandLayer(S, 1616), 3],
    ['peat', () => peatLayer(S, 1717), 4],
    ['sandstone', () => sandstoneLayer(S, 1818), 6],
  ];
  for (const [name, fn, nStrength] of layers) {
    if (process.argv[3] && !process.argv[3].split(',').includes(name)) continue;
    const t0 = Date.now();
    const L = fn();
    const nm = normalFromHeight(L.height, nStrength * (S / 512));
    await save(join(OUT, `terrain_${name}_albedo.webp`), S, S, [[L.albedo, 0], [L.albedo, 1], [L.albedo, 2], [L.height, 0]], { quality: 90 });
    await save(join(OUT, `terrain_${name}_normal.webp`), S, S, [[nm, 0], [nm, 1], [L.rough, 0], [L.ao, 0]], { quality: 92 });
    console.log(`terrain4 ${name} ${Date.now() - t0}ms`);
  }
}

async function foliage(cells = FOLIAGE_CELLS, file = 'foliage_atlas.webp', seedBase = 1000) {
  const C = 512;
  const S = C * 4;
  const rows = Math.ceil(cells.length / 4);
  const SH = C * rows;
  const atlas = new Img(S, SH, 4);
  cells.forEach((cell, idx) => {
    const t0 = Date.now();
    const sc = new StrokeCanvas(C, C, false);
    cell.painter(sc, new RNG(seedBase + idx * 17));
    // margem transparente para evitar sangramento entre células nos mipmaps
    const pad = 6;
    const cx = (idx % 4) * C;
    const cy = Math.floor(idx / 4) * C;
    for (let y = 0; y < C; y++)
      for (let x = 0; x < C; x++) {
        const si = (y * C + x) * 4;
        const di = ((cy + y) * S + cx + x) * 4;
        const inside = x >= pad && y >= pad && x < C - pad && y < C - pad;
        const a = inside ? sc.color.data[si + 3] : 0;
        atlas.data[di] = sc.color.data[si];
        atlas.data[di + 1] = sc.color.data[si + 1];
        atlas.data[di + 2] = sc.color.data[si + 2];
        atlas.data[di + 3] = a;
      }
    console.log(`foliage ${cell.name} ${Date.now() - t0}ms`);
  });
  dilateColor(atlas, 40);
  // alfa nítido (limiar suavizado) para alpha-test/alpha-to-coverage
  for (let i = 0; i < S * SH; i++) atlas.data[i * 4 + 3] = clamp((atlas.data[i * 4 + 3] - 0.2) / 0.5);
  await save(join(OUT, file), S, SH, [[atlas, 0], [atlas, 1], [atlas, 2], [atlas, 3]], { quality: 90 });
}

async function bark() {
  const W = 512;
  const H = 1024;
  const out = new Img(W * 2, H, 4);
  const nrm = new Img(W * 2, H, 4);
  const parts = [spruceBark(W, H, 77), birchBark(W, H, 88)];
  parts.forEach((sc, k) => {
    const nm = normalFromHeight(sc.height, k === 0 ? 10 : 3);
    const ao = blur(sc.height, 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const si = y * W + x;
        const di = (y * W * 2 + x + k * W) * 4;
        const occl = clamp(1 - Math.max(0, ao.data[si] - sc.height.data[si]) * 2.5, 0.3, 1);
        out.data[di] = sc.color.data[si * 4] * occl;
        out.data[di + 1] = sc.color.data[si * 4 + 1] * occl;
        out.data[di + 2] = sc.color.data[si * 4 + 2] * occl;
        out.data[di + 3] = 1;
        nrm.data[di] = nm.data[si * 3];
        nrm.data[di + 1] = nm.data[si * 3 + 1];
        nrm.data[di + 2] = nm.data[si * 3 + 2];
        nrm.data[di + 3] = 1;
      }
  });
  await save(join(OUT, 'bark_albedo.webp'), W * 2, H, [[out, 0], [out, 1], [out, 2]], { quality: 90 });
  await save(join(OUT, 'bark_normal.webp'), W * 2, H, [[nrm, 0], [nrm, 1], [nrm, 2]], { quality: 95 });
}

async function water() {
  const S = 512;
  const h = waterNormalHeight(S, 999);
  const nm = normalFromHeight(h, 6);
  await save(join(OUT, 'water_normal.webp'), S, S, [[nm, 0], [nm, 1], [nm, 2]], { lossless: true });
}

async function noise() {
  const S = 512;
  const img = noiseTex(S, 4242);
  await save(join(OUT, 'noise.png'), S, S, [[img, 0], [img, 1], [img, 2], [img, 3]]);
}

async function castle() {
  const list: [string, (S: number, seed: number) => { albedo: Img; height: Img; rough: Img }, number, number][] = [
    ['stone', ashlar, 1024, 7],
    ['roof', slate, 512, 5],
    ['wood', planks, 512, 4],
    ['plaster', plaster, 512, 2],
  ];
  for (const [name, fn, S, ns] of list) {
    const m = fn(S, 900 + name.length);
    const nm = normalFromHeight(m.height, ns * (S / 512));
    await save(join(OUT, `castle_${name}_albedo.webp`), S, S, [[m.albedo, 0], [m.albedo, 1], [m.albedo, 2]], { quality: 90 });
    await save(join(OUT, `castle_${name}_normal.webp`), S, S, [[nm, 0], [nm, 1], [nm, 2]], { quality: 92 });
    console.log('castle', name);
  }
}

(async () => {
  if (want('castle')) await castle();
  if (want('terrain')) await terrain();
  if (want('terrain2')) await terrain2();
  if (want('terrain3')) await terrain3();
  if (want('terrain4')) await terrain4();
  if (want('andes')) await foliage(ANDES_CELLS, 'andes_atlas.webp', 5000);
  if (want('foliage')) await foliage();
  if (want('cerrado')) await foliage(CERRADO_CELLS, 'cerrado_atlas.webp', 7000);
  if (want('wind')) await foliage(WIND_CELLS, 'wind_atlas.webp', 9000);
  if (want('bark')) await bark();
  if (want('water')) await water();
  if (want('noise')) await noise();
  console.log('ok');
})();
