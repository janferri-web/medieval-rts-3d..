import { Simplex2 } from '../utils/noise';
import { lerp, saturate, smoothstep } from '../utils/math';
import { MAP } from './MapConfig';
import type { WorldMap } from './WorldMap';
import { makeChapadaHeight, makeNorthBase, sampleSpline } from './MapGenerator';
import { makeAreiasHeight, makeAreiasMask } from './Areias';

/**
 * O Mar do Falcão: faixa de dados a leste da borda antiga (`MAP.legacyX1`). A baía sai por um
 * estreito para o mar aberto; a costa do continente continua alta (o relevo do horizonte vira
 * dados) e, no mar, fica a Ilha do Falcão — cortada por canais fundos de costa a costa (Grande,
 * Norte, Leste e Sul) que se encontram na bacia do Porto do Falcão, ao pé da colina da fortaleza.
 * Ao norte da ilha, bancos de areia; a sudoeste, a enseada rasa dos pescadores (desembarque por
 * bote). Nada do mapa aprovado muda: só o estreito rebaixa células da boca da baía, e a vegetação
 * aprovada é sorteada sobre o relevo anterior (as plantas que cairiam no estreito são suprimidas).
 */
export const FALCON = {
  /** estreito: da boca da baía ao mar aberto */
  strait: { pts: [[238, -214], [276, -216], [312, -214], [352, -208]] as [number, number][], w: 46 },
  /** contorno da ilha: união suave de lóbulos */
  blobs: [
    { x: 560, z: -400, r: 80 },
    { x: 650, z: -410, r: 78 },
    { x: 505, z: -300, r: 72 },
    { x: 612, z: -280, r: 120 },
    { x: 712, z: -300, r: 44 },
    { x: 530, z: -150, r: 90 },
    { x: 660, z: -150, r: 100 },
    { x: 560, z: -20, r: 88 },
    { x: 668, z: -10, r: 74 },
    { x: 620, z: 110, r: 70 },
    { x: 718, z: -80, r: 40 },
  ],
  /** bacia do Porto do Falcão (encontro dos canais) */
  harbor: { x: 602, z: -180, r: 44 },
  /** colina da fortaleza do rei (topo plano) */
  fortress: { x: 676, z: -292, r: 28, h: 36 },
  canals: [
    { id: 'grande', name: 'Canal Grande', w: 46, pts: [[396, -206], [440, -204], [480, -198], [522, -190], [562, -186], [602, -180]] as [number, number][] },
    { id: 'norte', name: 'Canal Norte', w: 36, pts: [[602, -180], [596, -236], [590, -300], [600, -368], [610, -440], [606, -520]] as [number, number][] },
    { id: 'leste', name: 'Canal Leste', w: 36, pts: [[602, -180], [650, -196], [700, -208], [742, -216], [796, -222]] as [number, number][] },
    { id: 'sul', name: 'Canal Sul', w: 38, pts: [[602, -180], [612, -128], [600, -60], [588, 10], [600, 80], [612, 210]] as [number, number][] },
  ],
  /** enseada dos pescadores (rasa: navios ao largo, bote até a praia) */
  cove: { x: 452, z: 64, r: 62 },
  /** bancos de areia ao norte da ilha */
  sandbanks: [
    { x: 500, z: -540, r: 34 },
    { x: 570, z: -560, r: 30 },
    { x: 640, z: -548, r: 32 },
    { x: 700, z: -530, r: 26 },
  ],
  /** barras de areia nas bocas dos canais Norte, Leste e Sul: só botes passam — o único caminho dos
   *  navios até o porto é o Canal Grande, fechado pela corrente das duas torres */
  bars: [
    { x: 608, z: -482, r: 24 },
    { x: 742, z: -216, r: 22 },
    { x: 607, z: 160, r: 26 },
  ],
  /** rampas de desembarque da cidade (sem cais: a margem desce em praia até a água) */
  slips: [
    { x: 628, z: -216, r: 22 },
  ],
  /** estrada da fortaleza: sobe da cidade (margem norte do Canal Leste) ao topo, rampa ≈ 21 % */
  keepRoad: [[630, -228], [662, -240], [686, -258], [704, -276], [704, -292], [692, -294]] as [number, number][],
  /** torres da corrente na boca do Canal Grande */
  chainTowers: [
    { x: 446, z: -232 },
    { x: 446, z: -178 },
  ],
  /** área do capítulo (câmera e navegação a pé, liberadas só no capítulo) */
  area: { x0: 300, x1: 792, z0: -700, z1: 280 },
} as const;

function smin(a: number, b: number, k: number) {
  const h = saturate(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
}
function smax(a: number, b: number, k: number) {
  return -smin(-a, -b, k);
}

/** Distância (m) de (x, z) a uma polilinha. */
function polyDist(pts: readonly (readonly [number, number])[], x: number, z: number) {
  let d = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const vx = bx - ax, vz = bz - az;
    const t = saturate(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}

/** Distância à polilinha e posição (m) ao longo dela. */
function polyProj(pts: readonly (readonly [number, number])[], x: number, z: number) {
  let d = 1e9, at = 0, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz);
    const t = saturate(((x - ax) * vx + (z - az) * vz) / (L * L));
    const dd = Math.hypot(x - ax - vx * t, z - az - vz * t);
    if (dd < d) (d = dd), (at = acc + t * L);
    acc += L;
  }
  return { d, s: at, len: acc };
}

/**
 * Relevo do continente além da borda antiga (o mesmo do horizonte da Chapada: chapadões ao longe,
 * base norte e Areias), usado pela faixa de dados nova e pelo horizonte (continuidade).
 */
export function makeEastLand() {
  const chap = makeChapadaHeight();
  const nM = new Simplex2(MAP.seed + 516);
  const north = makeNorthBase();
  const aMask = makeAreiasMask();
  const ar = makeAreiasHeight();
  const LZ0 = MAP.legacyZ0;
  const far = (x: number, z: number) => {
    const out = Math.max(smoothstep(-760, -1000, z), smoothstep(300, 560, x));
    if (out <= 0) return 0;
    const e = nM.fbm(x / 420, z / 420, 4) + 0.35 * nM.fbm(x / 120 + 7, z / 120, 3);
    const plateau = smoothstep(-0.05, 0.08, e);
    const level = 60 + 70 * smoothstep(-900, -1900, z) + 40 * smoothstep(500, 1300, x);
    return out * (plateau * level + nM.ridged(x / 160, z / 160, 3) * 10 * out);
  };
  return (x: number, z: number) => {
    let h = chap.H(x, z) + far(x, z);
    if (z < LZ0) h = lerp(h, north(x, z), smoothstep(0, 64, LZ0 - z));
    const M = aMask(x, z);
    if (M > 0.001) h = lerp(h, ar.H(x, z), M);
    return h;
  };
}

/** Geometria do mar e da ilha (funções puras, também usadas pelo horizonte e pela água distante). */
export function makeFalconSea() {
  const n = new Simplex2(MAP.seed + 1500);
  const n2 = new Simplex2(MAP.seed + 1501);
  const n3 = new Simplex2(MAP.seed + 1502);
  /** distância para dentro da ilha (positiva em terra) */
  const isle = (x: number, z: number) => {
    const wx = x + n2.fbm(x / 70, z / 70, 3) * 16, wz = z + n3.fbm(x / 70 + 7.3, z / 70 - 3.1, 3) * 16;
    let d = 1e9;
    for (const b of FALCON.blobs) d = smin(d, Math.hypot(wx - b.x, wz - b.z) - b.r, 36);
    d += n.fbm(x / 11, z / 11, 3) * 2.6;
    return -d;
  };
  /** costa leste do continente (x) e costa norte (z) */
  const coastX = (z: number) => 322 + 14 * n.fbm(z / 80, 3.1, 3) + 5 * n2.fbm(z / 21, 1.7, 2);
  const coastZ = (x: number) => -706 + 18 * n.fbm(x / 90, 7.7, 3) + 5 * n2.fbm(x / 23, 4.4, 2);
  /** distância para dentro do continente (positiva em terra) */
  const main = (x: number, z: number) => Math.max(coastX(z) - x, coastZ(x) - z);
  /** estreito da baía: distância assinada (negativa na água) */
  const strait = (x: number, z: number) => {
    if (x < 226 || x > 372 || z < -262 || z > -160) return 1e3;
    return polyDist(FALCON.strait.pts, x, z) - FALCON.strait.w / 2 - n.fbm(x / 13, z / 13, 2) * 4;
  };
  return { n, n2, n3, isle, main, strait, coastX, coastZ };
}

/**
 * Aplica o mar do falcão à grade (depois do relevo antigo, das trilhas e do País do Vento; antes
 * da floresta e dos pesos). Devolve a distância à água do estreito nas células antigas (para os
 * pesos de textura — `lakeDistance` não muda ali, senão a floresta aprovada mudaria).
 */
export function applyFalconSea(world: WorldMap) {
  const g = world.height;
  const SX = world.sizeX, SZ = world.sizeZ;
  const LX1 = MAP.legacyX1;
  const ixE = Math.round((LX1 - g.x0) * g.resolution);
  const sea = makeFalconSea();
  const { n, n2, n3, isle, main, strait } = sea;
  const land = makeEastLand();

  // ---- canais e bacia do porto: distância assinada por estampas (só na faixa nova)
  const SW = SX - ixE;
  const canal = new Float32Array(SW * SZ).fill(1e3);
  for (const c of FALCON.canals) {
    const pts = sampleSpline(c.pts, 1.5);
    pts.forEach((p, k) => {
      const hw = c.w / 2 + n.fbm(k / 26 + c.w, 2.3, 2) * 3;
      const R = hw + 30;
      const i0 = Math.max(ixE, Math.floor(p.x - R - g.x0)), i1 = Math.min(SX - 1, Math.ceil(p.x + R - g.x0));
      const j0 = Math.max(0, Math.floor(p.z - R - g.z0)), j1 = Math.min(SZ - 1, Math.ceil(p.z + R - g.z0));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(g.coordX(i) - p.x, g.coordZ(j) - p.z) - hw;
          const q = j * SW + (i - ixE);
          if (d < canal[q]) canal[q] = d;
        }
    });
  }
  {
    const H = FALCON.harbor;
    const R = H.r + 40;
    for (let j = Math.max(0, Math.floor(H.z - R - g.z0)); j <= Math.min(SZ - 1, Math.ceil(H.z + R - g.z0)); j++)
      for (let i = Math.max(ixE, Math.floor(H.x - R - g.x0)); i <= Math.min(SX - 1, Math.ceil(H.x + R - g.x0)); i++) {
        const x = g.coordX(i), z = g.coordZ(j);
        const d = Math.hypot(x - H.x, z - H.z) - H.r + n.fbm(x / 14, z / 14, 2) * 3;
        const q = j * SW + (i - ixE);
        canal[q] = smin(canal[q], d, 12);
      }
  }

  // ---- máscaras da borda antiga (continuam no continente)
  const edge = (gr: { data: Float32Array }, iz: number) => gr.data[iz * SX + ixE];
  const H = FALCON.harbor, Fo = FALCON.fortress, C = FALCON.cove;
  for (let iz = 0; iz < SZ; iz++) {
    const z = g.coordZ(iz);
    const hEdge = edge(g, iz);
    const eC = edge(world.chapada, iz), eM = edge(world.areias, iz), eMd = edge(world.meadow, iz), eV = edge(world.vereda, iz);
    for (let ix = ixE + 1; ix < SX; ix++) {
      const x = g.coordX(ix);
      const i = iz * SX + ix;
      const sI = isle(x, z), sM = main(x, z);
      const onIsle = sI > sM;
      const cn = canal[iz * SW + (ix - ixE)];
      let dW = Math.max(sI, sM);
      if (sI > -30 && cn < dW) dW = cn;
      const st = strait(x, z);
      if (st < dW) dW = st;

      // ---- terra firme (sem a beira d'água)
      let hIn: number;
      let meadow = 0, rock = 0, cliffK = 0, cityK = 0, reserve = 0, road = 0;
      if (onIsle) {
        const s = Math.max(0, sI);
        const hn = n.fbm(x / 150, z / 150, 4) * 0.5 + 0.5;
        const base = 1.6 + 2.8 * smoothstep(0, 70, s);
        const hills = hn * 30 * smoothstep(8, 85, s) + n.ridged(x / 80 + 3, z / 80, 4) * 14 * smoothstep(14, 95, s);
        const detail = n2.fbm(x / 24, z / 24, 3) * 0.7 + n2.fbm(x / 7, z / 7, 2) * 0.12;
        cliffK = Math.max(smoothstep(-392, -452, z), smoothstep(696, 730, x)) * smoothstep(-0.25, 0.25, n3.fbm(x / 60, z / 60, 2) + 0.15);
        const cove = 1 - smoothstep(C.r * 0.7, C.r * 1.6, Math.hypot(x - C.x, z - C.z));
        hIn = base + hills * (1 - cove) + cliffK * (14 + 10 * n3.fbm(x / 45 + 9, z / 45, 3)) * smoothstep(0, 12, s) + detail;
        // colina da fortaleza: topo plano, encostas largas
        const dF = Math.hypot(x - Fo.x, z - Fo.z);
        const fh = dF < Fo.r ? Fo.h : Fo.h * (1 - smoothstep(Fo.r, Fo.r + 82, dF + n.fbm(x / 25, z / 25, 2) * 8));
        hIn = smax(hIn, fh + (dF < Fo.r ? 0 : detail * 0.5), 5);
        // cidade em volta do porto: terraços baixos que sobem devagar
        const dH = Math.hypot(x - H.x, z - H.z) - H.r;
        cityK = (1 - smoothstep(28, 140, dH)) * smoothstep(Fo.r + 10, Fo.r + 52, dF);
        hIn = lerp(hIn, 2.1 + Math.max(0, dH) * 0.045 + n2.fbm(x / 30, z / 30, 2) * 0.25, cityK * 0.9);
        // estrada da fortaleza: leito com rampa constante, aterro/corte nos lados
        const rd = polyProj(FALCON.keepRoad, x, z);
        if (rd.d < 15) {
          const kr = 1 - smoothstep(3.2, 14, rd.d + n3.fbm(x / 8, z / 8, 2) * 1.2);
          hIn = lerp(hIn, lerp(3.4, Fo.h, saturate(rd.s / rd.len)), kr);
          road = 1 - smoothstep(1.8, 3.4, rd.d);
        }
        // vales cultivados (campo aberto) e paredões na costa alta
        meadow = (1 - smoothstep(0.32, 0.58, hn + n3.fbm(x / 40, z / 40, 2) * 0.12)) * smoothstep(12, 40, s) * (1 - cityK) * (1 - cliffK * 0.8);
        rock = cliffK * (1 - smoothstep(10, 26, s));
        // cidade do porto e topo da fortaleza: sem árvores (edifícios do falcão)
        reserve = Math.max(smoothstep(0.35, 0.7, cityK), 1 - smoothstep(Fo.r + 6, Fo.r + 16, dF));
      } else {
        // continente: a borda antiga continua e encontra o relevo do horizonte ao longe
        // (ao norte, o relevo do horizonte já tem o vale do rio das Areias e os chapadões)
        const k = smoothstep(LX1, LX1 + 44, x);
        const kz = smoothstep(-640, -700, z);
        const hFar = kz > 0 ? land(x, z) : 0;
        hIn = lerp(hEdge, lerp(hEdge + n.fbm(x / 70, z / 70, 3) * 4, hFar, kz), k);
        meadow = eMd;
      }
      // ---- beira d'água: praia baixa, cais nos canais da cidade, paredões na costa alta
      let h: number;
      if (dW >= 0) {
        // cais de pedra nos canais da cidade, menos nas rampas de desembarque (praia de pedra lisa)
        let slip = 0;
        for (const l of FALCON.slips) slip = Math.max(slip, 1 - smoothstep(l.r * 0.6, l.r, Math.hypot(x - l.x, z - l.z)));
        const quay = onIsle && cn <= dW + 0.01 ? cityK * (1 - slip) : 0;
        const band = lerp(lerp(26, 7, cliffK), 5, quay);
        const shoreH = lerp(0.25 + dW * 0.09 + n2.fbm(x / 7, z / 7, 2) * 0.12, 1.5, quay);
        h = lerp(shoreH, hIn, smoothstep(0, band, dW));
        if (quay > 0.3 && dW < 1.2) h = lerp(h, 0.2, 1 - dW / 1.2);
      } else {
        const dd = -dW;
        const inCanal = sI > -30 && cn <= Math.max(sI, sM) + 0.01 && cn <= st;
        const inStrait = st <= dW + 0.01 && !inCanal;
        let floor = inStrait ? -(0.5 + 5.6 * (1 - Math.exp(st / 8))) : inCanal ? -(0.6 + 5.2 * (1 - Math.exp(-dd / 5))) : -(0.5 + 11.5 * (1 - Math.exp(-dd / 34)));
        floor += n.fbm(x / 25, z / 25, 3) * (inStrait ? 0.4 : 0.6 * smoothstep(0, 10, dd));
        if (!inCanal && !inStrait) {
          // enseada dos pescadores: rasa por 70 m (navios ao largo, botes até a areia)
          const cove = 1 - smoothstep(C.r * 0.55, C.r * 1.15, Math.hypot(x - C.x, z - C.z));
          if (cove > 0) floor = lerp(floor, Math.max(floor, -(0.25 + dd * 0.022)), cove);
          for (const b of FALCON.sandbanks) {
            const kb = 1 - smoothstep(b.r * 0.4, b.r * 1.25, Math.hypot(x - b.x, z - b.z) + n3.fbm(x / 12, z / 12, 2) * 6);
            if (kb > 0) floor = lerp(floor, Math.max(floor, -0.55 + n.fbm(x / 6, z / 6, 2) * 0.25), kb);
          }
        }
        for (const b of FALCON.bars) {
          const kb = 1 - smoothstep(b.r * 0.85, b.r * 1.4, Math.hypot(x - b.x, z - b.z) + n3.fbm(x / 9, z / 9, 2) * 4);
          if (kb > 0) floor = lerp(floor, Math.max(floor, -0.75 + n.fbm(x / 5, z / 5, 2) * 0.2), kb);
        }
        h = floor;
      }
      // emenda com a borda antiga (sem degrau) — o estreito continua água
      if (x < LX1 + 44 && dW >= 0) h = lerp(hEdge, h, smoothstep(LX1, LX1 + 44, x));
      if (st < 16 && st >= 0) h = Math.min(h, lerp(0.3, h, smoothstep(0, 16, st)));
      g.data[i] = h;
      world.lakeDistance.data[i] = dW;
      world.meadow.data[i] = meadow;
      world.rock.data[i] = rock;
      world.reserved.data[i] = Math.max(reserve, road);
      if (road > world.path.data[i]) world.path.data[i] = road;
      if (road > 0 && world.pathClear.data[i] < road) world.pathClear.data[i] = road;
      const keep = onIsle ? 0 : smoothstep(4, 30, dW);
      world.chapada.data[i] = eC * keep;
      world.areias.data[i] = eM * keep;
      world.vereda.data[i] = eV * keep * (1 - smoothstep(LX1, LX1 + 30, x));
    }
  }

  // ---- estreito nas células antigas: só rebaixa (o resto do mapa aprovado fica igual)
  const fix = { x0: 226, z0: -262, w: LX1 - 226 + 1, h: 103, d: new Float32Array((LX1 - 226 + 1) * 103).fill(1e3) };
  for (let j = 0; j < fix.h; j++)
    for (let k = 0; k < fix.w; k++) {
      const x = fix.x0 + k, z = fix.z0 + j;
      const ix = Math.round((x - g.x0) * g.resolution), iz = Math.round((z - g.z0) * g.resolution);
      const i = iz * SX + ix;
      const st = strait(x, z);
      fix.d[j * fix.w + k] = st;
      if (st > 16) continue;
      const h0 = g.data[i];
      const hs = st < 0 ? -(0.5 + 5.6 * (1 - Math.exp(st / 8))) + n.fbm(x / 25, z / 25, 3) * 0.4 : lerp(0.3, h0, smoothstep(0, 16, st));
      if (hs < h0 - 0.02) {
        g.data[i] = hs;
        // plantas sorteadas sobre o relevo anterior não ficam dentro do estreito
        world.windMask.data[i] = Math.max(world.windMask.data[i], 1 - smoothstep(4, 8, st));
      }
    }

  // os instantâneos (antes do País do Vento / das Areias) valem igual na faixa nova
  const snaps = [world.preWind?.height, world.legacyHeight].filter(Boolean) as { data: Float32Array }[];
  const pathSnaps = [world.preWind?.path, world.prePath].filter(Boolean) as { data: Float32Array }[];
  const clearSnaps = [world.preWind?.pathClear, world.prePathClear].filter(Boolean) as { data: Float32Array }[];
  for (let iz = 0; iz < SZ; iz++)
    for (let ix = ixE + 1; ix < SX; ix++) {
      const i = iz * SX + ix;
      for (const s of snaps) s.data[i] = g.data[i];
      for (const s of pathSnaps) s.data[i] = world.path.data[i];
      for (const s of clearSnaps) s.data[i] = world.pathClear.data[i];
    }
  return fix;
}
