import { Simplex2 } from '../utils/noise';
import { saturate, smoothstep, lerp } from '../utils/math';
import { BUILDING_PADS, CASTLE_SITE, DEPOSITS, LAKE_BLOBS, LAKE_ISLANDS, MAP, MEADOW_BLOBS, OUTCROPS } from './MapConfig';
import { TerrainType, WorldMap } from './WorldMap';

/** União suave (smooth-min) de distâncias. */
function smin(a: number, b: number, k: number) {
  const h = saturate(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
}

/**
 * Gera relevo, máscaras de bioma e pesos de textura do mapa do Alasca.
 * Tudo é determinístico a partir de MAP.seed.
 */
export function generateWorld(): WorldMap {
  const world = new WorldMap();
  const n = new Simplex2(MAP.seed);
  const n2 = new Simplex2(MAP.seed + 101);
  const n3 = new Simplex2(MAP.seed + 202);

  const warp = (x: number, z: number, scale: number, amp: number): [number, number] => [
    x + n2.fbm(x / scale, z / scale, 3) * amp,
    z + n3.fbm(x / scale + 7.3, z / scale - 3.1, 3) * amp,
  ];

  const lakeSdf = (x: number, z: number) => {
    const [wx, wz] = warp(x, z, 45, 11);
    let d = 1e9;
    for (const b of LAKE_BLOBS) d = smin(d, Math.hypot(wx - b.x, wz - b.z) - b.r, 16);
    // irregularidades finas na margem
    d += n.fbm(x / 9, z / 9, 3) * 2.2;
    for (const i of LAKE_ISLANDS) {
      const di = Math.hypot(x - i.x, z - i.z) - i.r + n.fbm(x / 4, z / 4, 2) * 1.8;
      d = Math.max(d, -di);
    }
    return d;
  };

  const meadowSdf = (x: number, z: number) => {
    const [wx, wz] = warp(x + 31, z - 17, 60, 18);
    let d = 1e9;
    for (const b of MEADOW_BLOBS) d = smin(d, Math.hypot(wx - 31 - b.x, wz + 17 - b.z) - b.r, 30);
    return d + n.fbm(x / 20 + 4, z / 20, 3) * 6;
  };

  const boxDist = (x: number, z: number) => {
    // distância "arredondada" do centro (para a borda decorativa)
    const p = 6;
    return Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(z), p), 1 / p);
  };

  // ---------- máscaras ----------
  world.lakeDistance.fill(lakeSdf);
  world.meadow.fill((x, z) => 1 - smoothstep(-22, 14, meadowSdf(x, z)));
  world.rock.fill((x, z) => {
    let r = 0;
    for (const o of OUTCROPS) {
      const [wx, wz] = warp(x, z, 20, 6);
      r = Math.max(r, 1 - smoothstep(o.r * 0.4, o.r, Math.hypot(wx - o.x, wz - o.z)));
    }
    return r;
  });

  // ---------- relevo ----------
  world.height.fill((x, z) => {
    let h = 3.2 + n.fbm(x / 230, z / 230, 4) * 5.5 + n.fbm(x / 75 + 10, z / 75, 4) * 2.4 + n.fbm(x / 22, z / 22, 3) * 0.45;
    // pequenas irregularidades (montículos, raízes) visíveis com zoom
    h += n2.fbm(x / 6, z / 6, 2) * 0.12;
    // colinas da borda (fora da área jogável)
    const e = smoothstep(150, 285, boxDist(x, z));
    h += e * (9 + 26 * n.ridged(x / 140 + 3, z / 140, 4) + n.fbm(x / 40, z / 40, 3) * 4);
    // campo aberto: suaviza mantendo ondulações naturais
    const m = world.meadow.sample(x, z);
    const meadowH = 3.4 + n.fbm(x / 60, z / 60, 3) * 2.4 + n.fbm(x / 22 + 2, z / 22, 3) * 0.55 + n2.fbm(x / 7, z / 7, 2) * 0.08;
    h = lerp(h, meadowH, m * 0.82);
    // afloramentos rochosos: relevo mais acentuado
    const r = world.rock.sample(x, z);
    h += r * (3 + n.ridged(x / 14, z / 14, 3) * 5);
    // bacia do lago
    const d = world.lakeDistance.sample(x, z);
    if (d > 0) {
      const shoreH = 0.25 + d * 0.09 + n.fbm(x / 7, z / 7, 2) * 0.12;
      h = lerp(shoreH, h, smoothstep(0, 26, d));
    } else {
      const depth = 6.8 * (1 - Math.exp(d / 16)) + 0.35 + n.fbm(x / 25, z / 25, 3) * 0.8 * smoothstep(0, -10, d);
      h = MAP.waterLevel - depth;
    }
    return h;
  });

  // ---------- plataformas niveladas (edificações) ----------
  const padDist = (x: number, z: number, p: (typeof BUILDING_PADS)[number]) => {
    const dx = Math.max(p.x0 - x, 0, x - p.x1);
    const dz = Math.max(p.z0 - z, 0, z - p.z1);
    return Math.hypot(dx, dz);
  };
  for (const p of BUILDING_PADS) {
    let sum = 0, cnt = 0;
    for (let z = p.z0; z <= p.z1; z += 2)
      for (let x = p.x0; x <= p.x1; x += 2) {
        sum += world.height.sample(x, z);
        cnt++;
      }
    const ph = sum / cnt;
    world.padHeights.push(ph);
    const g = world.height;
    for (let iz = 0; iz < g.size; iz++)
      for (let ix = 0; ix < g.size; ix++) {
        const d = padDist(g.coord(ix), g.coord(iz), p);
        if (d > p.falloff) continue;
        const k = 1 - smoothstep(0, p.falloff, d);
        const i = iz * g.size + ix;
        g.data[i] = lerp(g.data[i], ph, k);
      }
  }
  world.reserved.fill((x, z) => {
    let r = 0;
    for (const p of BUILDING_PADS) r = Math.max(r, 1 - smoothstep(0, 3, padDist(x, z, p)));
    return r;
  });

  // ---------- floresta ----------
  world.forest.fill((x, z) => {
    const m = world.meadow.sample(x, z);
    const d = world.lakeDistance.sample(x, z);
    let f = 1 - m;
    // clareiras e manchas de densidade
    f *= 0.55 + 0.45 * smoothstep(-0.45, 0.2, n3.fbm(x / 55, z / 55, 3));
    f *= smoothstep(2, 10, d);
    f *= 1 - world.rock.sample(x, z) * 0.6;
    return saturate(f);
  });

  // ---------- pesos de textura e tipo de terreno ----------
  const size = world.size;
  world.splat = new Uint8Array(size * size * 4);
  world.terrainType = new Uint8Array(size * size);
  world.walkable = new Uint8Array(size * size);
  const g = world.height;
  for (let iz = 0; iz < size; iz++) {
    const z = g.coord(iz);
    for (let ix = 0; ix < size; ix++) {
      const x = g.coord(ix);
      const i = iz * size + ix;
      const h = g.data[i];
      const hx = g.getCell(ix + 1, iz) - g.getCell(ix - 1, iz);
      const hz = g.getCell(ix, iz + 1) - g.getCell(ix, iz - 1);
      const slope = Math.hypot(hx, hz) * 0.5 * g.resolution; // tan
      const d = world.lakeDistance.data[i];
      const f = world.forest.data[i];
      const nb = n.fbm(x / 7, z / 7, 3);
      const nb2 = n2.fbm(x / 13 + 5, z / 13, 3);

      let forestW = smoothstep(0.15, 0.7, f + nb * 0.12);
      let rockW = Math.max(smoothstep(0.55, 0.95, slope + nb * 0.15), smoothstep(0.35, 0.7, world.rock.data[i] + nb2 * 0.25));
      // margem: areia/cascalho, lama em pontos úmidos
      const shore = 1 - smoothstep(1.2, 4.5 + nb2 * 2.5, d);
      let sandW = shore * smoothstep(-0.35, 0.25, nb2 + 0.1);
      let mudW = shore * (1 - sandW) * 0.9;
      // fundo do lago: areia no raso, lama no fundo
      if (d < 0) {
        const deep = smoothstep(-2, -14, d);
        sandW = Math.max(sandW, (1 - deep) * 0.8);
        mudW = Math.max(mudW, deep);
        forestW = 0;
      }
      // ilha e margens rochosas ocasionais
      rockW = Math.max(rockW, shore * smoothstep(0.35, 0.6, nb) * 0.9);
      // pátio de terra batida do castelo e caminhos
      const cx = x - CASTLE_SITE.x, cz = z - CASTLE_SITE.z;
      const yard = (cx > 11 && cx < 26 && cz > -9 && cz < 9 ? 1 : 0) * smoothstep(0, 2.5, Math.min(cx - 11, 26 - cx, cz + 9, 9 - cz));
      const path = (1 - smoothstep(1.2, 2.6 + nb * 0.8, Math.abs(cx - 0 + Math.sin(cz * 0.08) * 2))) * (cz > 8 && cz < 40 ? 1 : 0);
      const ground = Math.max(yard * (0.75 + nb * 0.25), path * 0.8, world.reserved.data[i] * 0.35);
      mudW = Math.max(mudW, ground * 0.75);
      sandW = Math.max(sandW, ground * 0.35 * smoothstep(-0.2, 0.3, nb2));
      forestW *= 1 - ground;
      // solo dos depósitos minerais
      for (const dp of DEPOSITS) {
        const dd = Math.hypot(x - dp.x, z - dp.z);
        if (dd > 9) continue;
        const k = 1 - smoothstep(dp.kind === 'clay' ? 4 : 2.5, dp.kind === 'clay' ? 8 : 5.5, dd + nb * 1.8);
        if (dp.kind === 'clay') mudW = Math.max(mudW, k * 0.9);
        else {
          rockW = Math.max(rockW, k * 0.55);
          sandW = Math.max(sandW, k * 0.25);
        }
        forestW *= 1 - k;
      }
      // normaliza (grama = restante)
      const total = forestW + rockW + sandW + mudW;
      const s = total > 1 ? 1 / total : 1;
      world.splat[i * 4] = Math.round(forestW * s * 255);
      world.splat[i * 4 + 1] = Math.round(rockW * s * 255);
      world.splat[i * 4 + 2] = Math.round(sandW * s * 255);
      world.splat[i * 4 + 3] = Math.round(mudW * s * 255);

      let t = TerrainType.Grass;
      if (h < -1.5) t = TerrainType.DeepWater;
      else if (h < 0) t = TerrainType.ShallowWater;
      else if (d < 3) t = TerrainType.Shore;
      else if (rockW > 0.6) t = TerrainType.Rock;
      else if (f > 0.45) t = TerrainType.Forest;
      world.terrainType[i] = t;
      world.walkable[i] = h >= 0 && slope < 0.8 ? 1 : 0;
    }
  }
  return world;
}
