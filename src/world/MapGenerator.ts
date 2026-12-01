import { Simplex2 } from '../utils/noise';
import { saturate, smoothstep, lerp } from '../utils/math';
import {
  ANDES,
  BOFEDALES,
  BUILDING_PADS,
  CASTLE_SITE,
  CORDILLERA,
  DEPOSITS,
  LAKE_BLOBS,
  LAKE_ISLANDS,
  LAGOONS,
  MAP,
  MEADOW_BLOBS,
  OUTCROPS,
  PATHS,
  STREAMS,
  VILLAGE,
} from './MapConfig';
import { TerrainType, WorldMap } from './WorldMap';
import type { ScalarGrid } from './Grid';

/** União suave (smooth-min) de distâncias. */
function smin(a: number, b: number, k: number) {
  const h = saturate(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
}

/** Curva Catmull-Rom amostrada a cada `step` metros. */
export function sampleSpline(pts: [number, number][], step = 1): { x: number; z: number; tx: number; tz: number }[] {
  const out: { x: number; z: number; tx: number; tz: number }[] = [];
  const P = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const dcr = (a: number, b: number, c: number, d: number) => 0.5 * (-a + c + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t2);
      const tx = dcr(p0[0], p1[0], p2[0], p3[0]), tz = dcr(p0[1], p1[1], p2[1], p3[1]);
      const l = Math.hypot(tx, tz) || 1;
      out.push({ x: cr(p0[0], p1[0], p2[0], p3[0]), z: cr(p0[1], p1[1], p2[1], p3[1]), tx: tx / l, tz: tz / l });
    }
  }
  const last = pts[pts.length - 1];
  const prev = out[out.length - 1];
  out.push({ x: last[0], z: last[1], tx: prev?.tx ?? 1, tz: prev?.tz ?? 0 });
  return out;
}

/** Percorre as células da grade dentro de um raio em volta de (x,z). */
function stamp(g: ScalarGrid, x: number, z: number, r: number, fn: (i: number, cx: number, cz: number, d: number) => void) {
  const i0 = Math.max(0, Math.floor((x - r - g.x0) * g.resolution)), i1 = Math.min(g.sizeX - 1, Math.ceil((x + r - g.x0) * g.resolution));
  const j0 = Math.max(0, Math.floor((z - r - g.z0) * g.resolution)), j1 = Math.min(g.sizeZ - 1, Math.ceil((z + r - g.z0) * g.resolution));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const cx = g.coordX(i), cz = g.coordZ(j);
      const d = Math.hypot(cx - x, cz - z);
      if (d <= r) fn(j * g.sizeX + i, cx, cz, d);
    }
}

/**
 * Relevo do território andino (planalto, contrafortes e cordilheira). Também usado pela
 * malha distante das montanhas, garantindo continuidade na borda dos dados.
 * `grand` (0..1) acrescenta os maciços mais altos que só existem ao longe.
 */
export function makePunaHeight() {
  const n = new Simplex2(MAP.seed);
  const n2 = new Simplex2(MAP.seed + 101);
  const nA = new Simplex2(MAP.seed + 303);
  const nM = new Simplex2(MAP.seed + 404);
  return (x: number, z: number, grand = 0) => {
    // planalto da puna: mais alto, colinas suaves e amplas, microrrelevo de tufos
    const rise = smoothstep(ANDES.west, CORDILLERA.foot, x);
    let hp = 11 + rise * 6 + nA.fbm(x / 170, z / 170, 4) * 5.5 + nA.fbm(x / 55 + 3, z / 55, 3) * 1.7 + n.fbm(x / 16, z / 16, 3) * 0.35;
    hp += n2.fbm(x / 4.5, z / 4.5, 2) * 0.09;
    // contrafortes ao norte e ao sul do território andino
    const side = smoothstep(190, 282, Math.abs(z) + nM.fbm(x / 70, z / 70, 3) * 28);
    if (side > 0) hp += side * (10 + 62 * Math.pow(nM.ridged(x / 120 + 11, z / 120, 5), 1.4) + n.fbm(x / 30, z / 30, 3) * 5);
    // cordilheira: cristas e vales por ruído ridged com deformação de domínio
    if (x < CORDILLERA.foot + 80) {
      const wx = x + nM.fbm(x / 130, z / 130, 3) * 55, wz = z + nM.fbm(x / 130 + 9, z / 130, 3) * 55;
      const M = smoothstep(CORDILLERA.foot, CORDILLERA.full, wx);
      if (M > 0) {
        const ridge = Math.pow(nM.ridged(wx / 150, wz / 175, 6), 1.55);
        const mass = 0.55 + 0.45 * nM.fbm(wx / 320 + 4, wz / 320, 3);
        // sopés graduais (sem paredões): a altura cresce devagar e acelera para dentro do maciço
        hp += Math.pow(M, 1.9) * (34 + 250 * ridge * mass) + M * n.fbm(x / 26, z / 26, 4) * 7;
      }
      if (grand > 0) {
        // maciços distantes: picos maiores e mais espaçados (vulcões erodidos, sem cones regulares)
        const r2 = Math.pow(nM.ridged(wx / 420 + 3, wz / 460, 5), 1.8);
        hp += grand * (120 + 520 * r2 * (0.6 + 0.4 * nM.fbm(wx / 700, wz / 700, 2)));
      }
    }
    return hp;
  };
}

/**
 * Gera relevo, máscaras de bioma, águas da puna, caminhos e pesos de textura.
 * Tudo é determinístico a partir de MAP.seed. A região original (aldeia, lago, floresta)
 * usa as mesmas funções aprovadas; a puna e a cordilheira entram a oeste com
 * transição gradual.
 */
export function generateWorld(): WorldMap {
  const world = new WorldMap();
  const n = new Simplex2(MAP.seed);
  const n2 = new Simplex2(MAP.seed + 101);
  const n3 = new Simplex2(MAP.seed + 202);
  const nA = new Simplex2(MAP.seed + 303);
  const punaHeight = makePunaHeight();

  const warp = (x: number, z: number, scale: number, amp: number): [number, number] => [
    x + n2.fbm(x / scale, z / scale, 3) * amp,
    z + n3.fbm(x / scale + 7.3, z / scale - 3.1, 3) * amp,
  ];

  const lakeSdf = (x: number, z: number) => {
    if (x < -150) return 200; // o lago fica a leste: evita custo no oeste
    const [wx, wz] = warp(x, z, 45, 11);
    let d = 1e9;
    for (const b of LAKE_BLOBS) d = smin(d, Math.hypot(wx - b.x, wz - b.z) - b.r, 16);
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
    const p = 6;
    return Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(z), p), 1 / p);
  };

  /** 0 = Alasca, 1 = puna (transição deformada por ruído, sem linha visível). */
  const andesMask = (x: number, z: number) => {
    if (x > ANDES.east + 70) return 0;
    const wob = nA.fbm(x / 140, z / 140, 3) * 30 + nA.fbm(x / 35, z / 35, 2) * 6;
    return smoothstep(ANDES.east, ANDES.west, x + wob);
  };

  // ---------- máscaras ----------
  world.lakeDistance.fill(lakeSdf);
  world.andes.fill(andesMask);
  world.meadow.fill((x, z) => (x < -200 ? 0 : 1 - smoothstep(-22, 14, meadowSdf(x, z))));
  world.rock.fill((x, z) => {
    let r = 0;
    for (const o of OUTCROPS) {
      if (Math.abs(x - o.x) > o.r * 1.6 || Math.abs(z - o.z) > o.r * 1.6) continue;
      const [wx, wz] = warp(x, z, 20, 6);
      r = Math.max(r, 1 - smoothstep(o.r * 0.4, o.r, Math.hypot(wx - o.x, wz - o.z)));
    }
    return r;
  });
  world.village.fill((x, z) => {
    if (Math.abs(x - VILLAGE.x) > VILLAGE.rx * 1.3 || Math.abs(z - VILLAGE.z) > VILLAGE.rz * 1.3) return 0;
    const dx = (x - VILLAGE.x) / VILLAGE.rx, dz = (z - VILLAGE.z) / VILLAGE.rz;
    return 1 - smoothstep(0.7, 1.05, Math.hypot(dx, dz) + n3.fbm(x / 40, z / 40, 2) * 0.12);
  });

  // ---------- relevo ----------
  world.height.fill((x, z) => {
    const A = world.andes.sample(x, z);
    const V = world.village.sample(x, z);
    let h = 0;
    if (A < 0.999) {
      // relevo original (Alasca); a aldeia ampliada tem colinas médias atenuadas
      h = 3.2 + n.fbm(x / 230, z / 230, 4) * 5.5 + n.fbm(x / 75 + 10, z / 75, 4) * 2.4 * (1 - V * 0.55) + n.fbm(x / 22, z / 22, 3) * 0.45;
      h += n2.fbm(x / 6, z / 6, 2) * 0.12;
      // colinas da borda: a oeste a borda se abre para a floresta de transição
      const eOrig = smoothstep(150, 285, boxDist(x, z));
      const west = smoothstep(-130, -205, x);
      const e = eOrig * (1 - west);
      if (e > 0) h += e * (9 + 26 * n.ridged(x / 140 + 3, z / 140, 4) + n.fbm(x / 40, z / 40, 3) * 4);
      const m = world.meadow.sample(x, z);
      if (m > 0) {
        const meadowH = 3.4 + n.fbm(x / 60, z / 60, 3) * 2.4 + n.fbm(x / 22 + 2, z / 22, 3) * 0.55 + n2.fbm(x / 7, z / 7, 2) * 0.08;
        h = lerp(h, meadowH, m * 0.82);
      }
      const r = world.rock.sample(x, z);
      if (r > 0) h += r * (3 + n.ridged(x / 14, z / 14, 3) * 5);
    }
    if (A > 0.001) {
      const hp = punaHeight(x, z);
      h = lerp(h, hp, A);
    }
    // bacia do lago
    const d = world.lakeDistance.sample(x, z);
    if (d < 26) {
      if (d > 0) {
        const shoreH = 0.25 + d * 0.09 + n.fbm(x / 7, z / 7, 2) * 0.12;
        h = lerp(shoreH, h, smoothstep(0, 26, d));
      } else {
        const depth = 6.8 * (1 - Math.exp(d / 16)) + 0.35 + n.fbm(x / 25, z / 25, 3) * 0.8 * smoothstep(0, -10, d);
        h = MAP.waterLevel - depth;
      }
    }
    return h;
  });

  // ---------- plataformas niveladas (edificações) ----------
  const padDist = (x: number, z: number, p: (typeof BUILDING_PADS)[number]) => {
    const dx = Math.max(p.x0 - x, 0, x - p.x1);
    const dz = Math.max(p.z0 - z, 0, z - p.z1);
    return Math.hypot(dx, dz);
  };
  const g = world.height;
  for (const p of BUILDING_PADS) {
    let sum = 0, cnt = 0;
    for (let z = p.z0; z <= p.z1; z += 2)
      for (let x = p.x0; x <= p.x1; x += 2) {
        sum += g.sample(x, z);
        cnt++;
      }
    const ph = sum / cnt;
    world.padHeights.push(ph);
    stamp(g, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, Math.hypot(p.x1 - p.x0, p.z1 - p.z0) / 2 + p.falloff, (i, cx, cz) => {
      const d = padDist(cx, cz, p);
      if (d > p.falloff) return;
      g.data[i] = lerp(g.data[i], ph, 1 - smoothstep(0, p.falloff, d));
    });
  }
  world.reserved.fill((x, z) => {
    let r = 0;
    for (const p of BUILDING_PADS) r = Math.max(r, 1 - smoothstep(0, 3, padDist(x, z, p)));
    return r;
  });

  // ---------- águas da puna ----------
  const W = world.waterLevel;
  W.data.fill(-1e4);
  const wet = world.wet;
  // lagoas: nível pelo terreno em volta (a água nunca transborda), bacia com margens suaves
  for (const L of LAGOONS) {
    let lvl = 1e9;
    for (let a = 0; a < 48; a++) {
      const t = (a / 48) * Math.PI * 2;
      lvl = Math.min(lvl, g.sample(L.x + Math.cos(t) * L.r * 1.25, L.z + Math.sin(t) * L.r * 1.25));
    }
    lvl -= 0.25;
    stamp(g, L.x, L.z, L.r * 1.9 + 8, (i, cx, cz, d) => {
      const sd = d - L.r * (1 + n3.fbm(cx / 11, cz / 11, 3) * 0.28) + n.fbm(cx / 4, cz / 4, 2) * 1.2;
      const h = g.data[i];
      if (sd < 0) g.data[i] = Math.min(h, lvl - 0.12 - L.depth * smoothstep(0, -L.r * 0.65, sd));
      else g.data[i] = Math.min(h, lerp(lvl + 0.05 + sd * 0.12, h, smoothstep(0, 9, sd)));
      if (sd < 3) W.data[i] = Math.max(W.data[i], lvl);
      wet.data[i] = Math.max(wet.data[i], 1 - smoothstep(-1, 7, sd));
    });
  }
  // bofedales: planície encharcada com almofadas verdes, canais sinuosos e poças
  for (const B of BOFEDALES) {
    // nível pela margem mais baixa (a água nunca transborda) e transição larga e suave
    let lvl = 1e9;
    for (let a = 0; a < 64; a++) {
      const t = (a / 64) * Math.PI * 2;
      lvl = Math.min(lvl, g.sample(B.x + Math.cos(t) * B.rx * 1.25, B.z + Math.sin(t) * B.rz * 1.25));
    }
    lvl -= 0.12;
    const nb = new Simplex2(MAP.seed + 900 + B.seed);
    stamp(g, B.x, B.z, Math.max(B.rx, B.rz) * 1.7, (i, cx, cz) => {
      const e = Math.hypot((cx - B.x) / B.rx, (cz - B.z) / B.rz) + nb.fbm(cx / 26, cz / 26, 3) * 0.18;
      const k = 1 - smoothstep(0.7, 1.55, e);
      if (k <= 0) return;
      const inner = smoothstep(0.55, 0.85, k);
      // canais: linhas de cruzamento por zero de um ruído (meandros conectados); poças; almofadas
      const cn = Math.abs(nb.fbm(cx / 17, cz / 17, 3) + nb.fbm(cx / 6, cz / 6, 2) * 0.12);
      const chan = 1 - smoothstep(0.035, 0.085, cn);
      const pool = smoothstep(0.32, 0.55, nb.fbm(cx / 9 + 40, cz / 9, 3));
      const cushion = 0.12 + 0.2 * smoothstep(-0.2, 0.5, nb.fbm(cx / 3.5, cz / 3.5, 2)) + 0.06 * n2.fbm(cx / 1.6, cz / 1.6, 1);
      const flat = lvl + cushion - Math.max(chan * 0.6, pool * 0.45) * inner;
      g.data[i] = lerp(g.data[i], flat, smoothstep(0, 1, k));
      if (k > 0.45) W.data[i] = Math.max(W.data[i], lvl);
      wet.data[i] = Math.max(wet.data[i], smoothstep(0.1, 0.65, k));
    });
  }
  // riachos: leito escavado, nível descendente (de oeste para leste) e margens úmidas
  for (const S of STREAMS) {
    const pts = sampleSpline(S.pts, 1);
    const base: number[] = [];
    for (const p of pts) {
      // nível pelo ponto mais baixo das margens: a água nunca transborda para os lados
      let s = 1e9;
      for (let a = 0; a < 8; a++) for (const r of [2, S.w * 0.5 + 2.5]) s = Math.min(s, g.sample(p.x + Math.cos(a * 0.785) * r, p.z + Math.sin(a * 0.785) * r));
      base.push(s - 0.05);
    }
    for (let k = 1; k < base.length; k++) base[k] = Math.min(base[k], base[k - 1] - 0.004);
    pts.forEach((p, k) => {
      const wHere = S.w * (0.8 + 0.4 * (n.fbm(k / 25, S.w, 2) * 0.5 + 0.5));
      const R = wHere * 0.5 + 4;
      stamp(g, p.x, p.z, R, (i, cx, cz, d) => {
        const dd = d + n.fbm(cx / 3, cz / 3, 2) * 0.35;
        const bed = base[k] - 0.18 - 0.42 * (1 - smoothstep(0, wHere * 0.55, dd));
        g.data[i] = Math.min(g.data[i], lerp(bed, g.data[i], smoothstep(wHere * 0.45, R, dd)));
        if (dd < wHere * 0.5 + 2) W.data[i] = Math.max(W.data[i], base[k] - 0.1);
        const wn = n3.fbm(cx / 5, cz / 5, 2) * 2.2;
        wet.data[i] = Math.max(wet.data[i], 1 - smoothstep(wHere * 0.5, wHere * 0.5 + 3.5 + wn, dd));
      });
    });
  }

  // ---------- caminhos de terra ----------
  const P = world.path;
  for (const path of PATHS) {
    const pts = sampleSpline(path.pts, 0.7);
    pts.forEach((p, k) => {
      const w = path.w * (0.78 + 0.44 * (n2.fbm(k / 40 + path.w, 3.3, 2) * 0.5 + 0.5));
      // ramais se estreitam no fim
      const taper = path.main ? 1 : Math.min(1, (pts.length - k) / 14 + 0.45);
      const ww = w * taper;
      stamp(P, p.x, p.z, ww, (i, cx, cz, d) => {
        const edge = ww * 0.5 + n.fbm(cx / 2.2, cz / 2.2, 2) * 0.45 + n3.fbm(cx / 7, cz / 7, 2) * 0.35;
        const v = 1 - smoothstep(edge - 0.9, edge + 0.35, d);
        if (v > P.data[i]) P.data[i] = v;
      });
      // faixa sem árvores: a pista + raio típico de copa (variável, deixa a borda orgânica)
      const clear = ww * 0.5 + 3.2 + n3.fbm(k / 18, 1.7, 2) * 1.5;
      stamp(world.pathClear, p.x, p.z, clear + 1, (i, _cx, _cz, d) => {
        const v = 1 - smoothstep(clear - 1, clear + 1, d);
        if (v > world.pathClear.data[i]) world.pathClear.data[i] = v;
      });
    });
  }
  // leve depressão do caminho (terra compactada), sem achatar o relevo
  for (let i = 0; i < P.data.length; i++) {
    const v = P.data[i];
    if (v > 0 && W.data[i] < -100) g.data[i] -= v * 0.07;
  }

  // ---------- floresta ----------
  world.forest.fill((x, z) => {
    const m = world.meadow.sample(x, z);
    const d = world.lakeDistance.sample(x, z);
    const A = world.andes.sample(x, z);
    let f = 1 - m;
    f *= 0.55 + 0.45 * smoothstep(-0.45, 0.2, n3.fbm(x / 55, z / 55, 3));
    f *= smoothstep(2, 10, d);
    f *= 1 - world.rock.sample(x, z) * 0.6;
    // transição: floresta densa → rala → árvores isoladas → campo aberto
    // densa → rala → bosques isolados: a densidade cai devagar e em manchas
    if (A > 0) f *= 1 - smoothstep(0.02, 0.85, A + n2.fbm(x / 45, z / 45, 3) * 0.22);
    f *= 1 - world.village.sample(x, z) * 0.85;
    f *= 1 - world.path.sample(x, z);
    f *= 1 - world.wet.sample(x, z);
    return saturate(f);
  });

  // ---------- pesos de textura e tipo de terreno ----------
  const SX = world.sizeX, SZ = world.sizeZ;
  world.splat = new Uint8Array(SX * SZ * 4);
  world.splatB = new Uint8Array(SX * SZ * 4);
  world.terrainType = new Uint8Array(SX * SZ);
  world.walkable = new Uint8Array(SX * SZ);
  for (let iz = 0; iz < SZ; iz++) {
    const z = g.coordZ(iz);
    for (let ix = 0; ix < SX; ix++) {
      const x = g.coordX(ix);
      const i = iz * SX + ix;
      const h = g.data[i];
      const hx = g.getCell(ix + 1, iz) - g.getCell(ix - 1, iz);
      const hz = g.getCell(ix, iz + 1) - g.getCell(ix, iz - 1);
      const slope = Math.hypot(hx, hz) * 0.5 * g.resolution;
      const d = world.lakeDistance.data[i];
      const f = world.forest.data[i];
      const A = world.andes.data[i];
      const wt = wet.data[i];
      const pw = P.data[i];
      const wl = W.data[i];
      const nb = n.fbm(x / 7, z / 7, 3);
      const nb2 = n2.fbm(x / 13 + 5, z / 13, 3);

      let forestW = smoothstep(0.15, 0.7, f + nb * 0.12);
      let rockW = Math.max(smoothstep(0.55, 0.95, slope + nb * 0.15), smoothstep(0.35, 0.7, world.rock.data[i] + nb2 * 0.25));
      const shore = 1 - smoothstep(1.2, 4.5 + nb2 * 2.5, d);
      let sandW = shore * smoothstep(-0.35, 0.25, nb2 + 0.1);
      let mudW = shore * (1 - sandW) * 0.9;
      if (d < 0) {
        const deep = smoothstep(-2, -14, d);
        sandW = Math.max(sandW, (1 - deep) * 0.8);
        mudW = Math.max(mudW, deep);
        forestW = 0;
      }
      rockW = Math.max(rockW, shore * smoothstep(0.35, 0.6, nb) * 0.9);
      // pátio do castelo e acesso ao portão
      const cx = x - CASTLE_SITE.x, cz = z - CASTLE_SITE.z;
      const yard = (cx > 11 && cx < 26 && cz > -9 && cz < 9 ? 1 : 0) * smoothstep(0, 2.5, Math.min(cx - 11, 26 - cx, cz + 9, 9 - cz));
      const gatePath = (1 - smoothstep(1.2, 2.6 + nb * 0.8, Math.abs(cx - 0 + Math.sin(cz * 0.08) * 2))) * (cz > 8 && cz < 40 ? 1 : 0);
      const ground = Math.max(yard * (0.75 + nb * 0.25), gatePath * 0.8, world.reserved.data[i] * 0.35);
      mudW = Math.max(mudW, ground * 0.75);
      sandW = Math.max(sandW, ground * 0.35 * smoothstep(-0.2, 0.3, nb2));
      forestW *= 1 - ground;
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

      // ---- puna, bofedal, caminho e neve
      let punaW = smoothstep(0.22, 1.0, A + nb2 * 0.18) * (1 - forestW * 0.6);
      // encostas da cordilheira: rocha e cascalho
      const mountain = smoothstep(26, 60, h + nb * 6) * A;
      rockW = Math.max(rockW, mountain * smoothstep(0.25, 0.6, slope + nb2 * 0.25), A * smoothstep(0.65, 1.0, slope + nb * 0.2));
      const bofW = wt * smoothstep(0.15, 0.6, A + 0.3) * smoothstep(-0.25, 0.35, nb + wt * 0.6);
      if (wl > -100) mudW = Math.max(mudW, smoothstep(0.05, -0.4, h - wl) * 0.85);
      let pathW = pw * (0.85 + 0.15 * nb);
      // neve: só nos picos mais altos, poupando paredões muito íngremes
      const snowW = smoothstep(150 + nb2 * 22, 175 + nb2 * 22, h) * (1 - smoothstep(0.9, 1.4, slope));
      if (snowW > 0) rockW *= 1 - snowW * 0.7;
      punaW *= 1 - Math.max(bofW, pathW, mountain * 0.75, snowW);
      forestW *= 1 - pathW;
      sandW *= 1 - pathW;
      pathW *= 1 - snowW;

      // normaliza os 8 pesos (grama = restante)
      const total = forestW + rockW + sandW + mudW + punaW + bofW + pathW + snowW;
      const s = total > 1 ? 1 / total : 1;
      world.splat[i * 4] = Math.round(forestW * s * 255);
      world.splat[i * 4 + 1] = Math.round(rockW * s * 255);
      world.splat[i * 4 + 2] = Math.round(sandW * s * 255);
      world.splat[i * 4 + 3] = Math.round(mudW * s * 255);
      world.splatB[i * 4] = Math.round(punaW * s * 255);
      world.splatB[i * 4 + 1] = Math.round(bofW * s * 255);
      world.splatB[i * 4 + 2] = Math.round(pathW * s * 255);
      world.splatB[i * 4 + 3] = Math.round(snowW * s * 255);

      let t = TerrainType.Grass;
      const water = h < 0 || (wl > -100 && h < wl - 0.05);
      const depth = water ? (h < 0 ? -h : wl - h) : 0;
      if (water && depth > 1.5) t = TerrainType.DeepWater;
      else if (water) t = TerrainType.ShallowWater;
      else if (d < 3) t = TerrainType.Shore;
      else if (pw > 0.5) t = TerrainType.Path;
      else if (bofW > 0.4 || wt > 0.7) t = TerrainType.Wetland;
      else if (A > 0.2 && h > 30 && slope > 0.35) t = TerrainType.Mountain;
      else if (rockW > 0.6) t = TerrainType.Rock;
      else if (f > 0.45) t = TerrainType.Forest;
      else if (A > 0.55) t = TerrainType.Puna;
      world.terrainType[i] = t;
      // água rasa da puna (até ~0,6 m) é atravessável a pé
      world.walkable[i] = h >= 0 && (!water || h < 0 || depth < 0.6) && slope < 0.8 && !(h < 0) ? 1 : 0;
    }
  }
  return world;
}
