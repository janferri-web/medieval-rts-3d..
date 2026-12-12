import { Simplex2 } from '../utils/noise';
import { lerp, saturate, smoothstep } from '../utils/math';
import { MAP } from './MapConfig';
import type { WorldMap } from './WorldMap';
import { makeChapadaHeight, makeNorthBase } from './MapGenerator';
import { makeAreiasHeight, makeAreiasMask } from './Areias';

/**
 * O Mar do Falcão: faixa de dados a leste da borda antiga (`MAP.legacyX1`). A baía sai por um
 * estreito para o mar aberto; a costa do continente continua alta (o relevo do horizonte vira
 * dados). A ilha que ficava aqui foi removida a pedido do usuário: o Reino do Falcão fica do outro
 * lado de um longo trecho de mar, num mapa próprio (`world/FalconRealm`). Nada do mapa aprovado muda: só o estreito rebaixa células da boca da baía, e a vegetação
 * aprovada é sorteada sobre o relevo anterior (as plantas que cairiam no estreito são suprimidas).
 */
export const FALCON = {
  /** estreito: da boca da baía ao mar aberto */
  strait: { pts: [[238, -214], [276, -216], [312, -214], [352, -208]] as [number, number][], w: 46 },
  /** rumo da partida da frota (mar aberto a leste, longe da costa) */
  offing: { x: 700, z: -190 },
  /** área do mar aberto (câmera, liberada só na partida) */
  area: { x0: 300, x1: 792, z0: -700, z1: 280 },
} as const;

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

/** Geometria do mar (funções puras, também usadas pelo horizonte e pela água distante). */
export function makeFalconSea() {
  const n = new Simplex2(MAP.seed + 1500);
  const n2 = new Simplex2(MAP.seed + 1501);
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
  return { n, n2, main, strait, coastX, coastZ };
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
  const { n, n2, main, strait } = makeFalconSea();
  const land = makeEastLand();

  // ---- máscaras da borda antiga (continuam no continente)
  const edge = (gr: { data: Float32Array }, iz: number) => gr.data[iz * SX + ixE];
  for (let iz = 0; iz < SZ; iz++) {
    const z = g.coordZ(iz);
    const hEdge = edge(g, iz);
    const eC = edge(world.chapada, iz), eM = edge(world.areias, iz), eMd = edge(world.meadow, iz), eV = edge(world.vereda, iz);
    for (let ix = ixE + 1; ix < SX; ix++) {
      const x = g.coordX(ix);
      const i = iz * SX + ix;
      let dW = main(x, z);
      const st = strait(x, z);
      if (st < dW) dW = st;
      // continente: a borda antiga continua e encontra o relevo do horizonte ao longe
      // (ao norte, o relevo do horizonte já tem o vale do rio das Areias e os chapadões)
      const k = smoothstep(LX1, LX1 + 44, x);
      const kz = smoothstep(-640, -700, z);
      const hFar = kz > 0 ? land(x, z) : 0;
      const hIn = lerp(hEdge, lerp(hEdge + n.fbm(x / 70, z / 70, 3) * 4, hFar, kz), k);
      let h: number;
      if (dW >= 0) {
        // praia baixa subindo para o continente
        const shoreH = 0.25 + dW * 0.09 + n2.fbm(x / 7, z / 7, 2) * 0.12;
        h = lerp(shoreH, hIn, smoothstep(0, 26, dW));
        // emenda com a borda antiga (sem degrau)
        if (x < LX1 + 44) h = lerp(hEdge, h, smoothstep(LX1, LX1 + 44, x));
      } else {
        const dd = -dW;
        const inStrait = st <= dW + 0.01;
        // mar aberto: fundo cai depressa para águas profundas (a frota sai sem encalhar)
        let floor = inStrait ? -(0.5 + 5.6 * (1 - Math.exp(st / 8))) : -(0.5 + 13.5 * (1 - Math.exp(-dd / 30)));
        floor += n.fbm(x / 25, z / 25, 3) * (inStrait ? 0.4 : 0.6 * smoothstep(0, 10, dd));
        h = floor;
      }
      if (st < 16 && st >= 0) h = Math.min(h, lerp(0.3, h, smoothstep(0, 16, st)));
      g.data[i] = h;
      world.lakeDistance.data[i] = dW;
      world.meadow.data[i] = eMd;
      world.rock.data[i] = 0;
      world.reserved.data[i] = 0;
      const keep = smoothstep(4, 30, dW);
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
