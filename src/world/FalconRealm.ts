import { Simplex2 } from '../utils/noise';
import { lerp, saturate, smoothstep } from '../utils/math';
import { MAP, REALM_TIDE } from './MapConfig';
import { TerrainType, WorldMap, type Bridge } from './WorldMap';

/**
 * Reino do Falcão (capítulo "Do Outro Lado do Mar"): mapa próprio, carregado sozinho. Uma ilha
 * grande de costa recortada no mar aberto — metade sul baixa, verde e sujeita à maré, subindo aos
 * poucos até os penhascos do norte. Coordenadas em metros, +X = leste, −Z = norte.
 *
 * - SUL: porto externo numa baía funda entre dois promontórios de pedra escura (farol a leste),
 *   quebra-mares, cais de carga e a praça de desembarque.
 * - OESTE: braço sinuoso entre juncos e lodaçais até a aldeia de palafitas; um braço secundário
 *   entre as casas (só navegável na maré alta) e o atalho de pedras (só emerge na maré baixa).
 * - LESTE: canal fundo até a enseada dos estaleiros reais; estrada de serviço pela mata até o centro.
 * - CENTRO: cidade de canais em ilhotas; os braços oeste e leste se reencontram na bacia do mercado
 *   (circuito navegável para barcos pequenos); bairro baixo que alaga na maré alta.
 * - NORTE: cidadela do falcão sobre a rocha, água em três lados; ponte monumental da praça ao
 *   portão; cais ao pé da rocha com escadaria lateral até a muralha.
 */

type Pt = [number, number];
export interface RealmCanal {
  id: string;
  name: string;
  /** largura (m) e fundo (m, maré média) */
  w: number;
  bed: number;
  pts: Pt[];
  /** margens de cais (paredes de pedra) em vez de praia/lodo */
  quay?: boolean;
}
export interface RealmBridge {
  id: string;
  name: string;
  a: Pt;
  b: Pt;
  /** meia-largura útil do tabuleiro */
  hw: number;
  /** altura do tabuleiro nas cabeceiras (m acima da maré média) */
  ha: number;
  hb: number;
  kind: 'pedra' | 'madeira' | 'monumental';
}

export const REALM = {
  /** lóbulos da ilha (união suave) */
  lobes: [
    { x: 0, z: -70, r: 235 },
    { x: -205, z: -55, r: 150 },
    { x: 205, z: -50, r: 140 },
    { x: -160, z: -255, r: 128 },
    { x: 160, z: -250, r: 126 },
    { x: 0, z: -300, r: 110 },
    { x: -125, z: 105, r: 92 },
    { x: 125, z: 95, r: 92 },
    { x: -86, z: 182, r: 34 },
    { x: 90, z: 172, r: 30 },
  ],
  /** porto externo: baía funda aberta ao sul */
  bay: { x: 0, z: 92, r: 88, bed: -9 },
  /** promontórios de pedra escura na boca da baía (farol no leste) */
  promontories: [
    { x: -92, z: 192, r: 36, h: 16 },
    { x: 94, z: 182, r: 32, h: 14 },
  ],
  lighthouse: { x: 100, z: 190 },
  /** quebra-mares (eixo, largura e altura do topo) */
  breakwaters: [
    { a: [-66, 206] as Pt, b: [-24, 214] as Pt, w: 8, h: 2.8 },
    { a: [70, 200] as Pt, b: [30, 214] as Pt, w: 8, h: 2.8 },
  ],
  /** cais de carga (margem norte da baía) e praça de desembarque */
  quay: { x0: -66, x1: 66, z: 8, h: 2.3 },
  landing: { x: -30, z: -16, r: 14 },
  /** enseada dos estaleiros reais */
  cove: { x: 210, z: -18, r: 54, bed: -7 },
  /** bacia do mercado (encontro dos braços) */
  basin: { x: 0, z: -196, r: 30, bed: -1.8 },
  /** enseada estreita sob a ponte monumental (sai para o mar a leste) */
  inlet: { w: 26, bed: -5, pts: [[170, -360], [110, -366], [56, -370], [10, -368], [-30, -362]] as Pt[] },
  /** rocha da cidadela (topo plano) e o patamar do portão */
  citadel: { x: 0, z: -448, r: 50, h: 42, gate: { x: 0, z: -398, h: 8.5, r: 20 } },
  /** praça central com o campanário */
  square: { x: 0, z: -326, r: 24, h: 3.4, bell: { x: 16, z: -338 } },
  /** cais ao pé da rocha e escadaria lateral (rampa em ziguezague) até a esplanada do portão */
  footQuay: { x: 42, z: -389, hw: 14, hd: 3.5, h: 1.9 },
  stair: { pts: [[34, -391], [40, -400], [30, -405], [14, -396]] as Pt[], h0: 1.9, h1: 8.5, w: 4 },
  /** canais (largura, fundo) */
  canals: [
    { id: 'principal', name: 'Canal Principal', w: 18, bed: -2.6, quay: true, pts: [[0, 14], [6, -44], [-4, -104], [0, -168]] },
    { id: 'estaleiro', name: 'Canal dos Estaleiros', w: 30, bed: -7, pts: [[62, 50], [104, 34], [146, 16], [182, -4]] },
    { id: 'oeste', name: 'Braço Oeste', w: 20, bed: -2.0, pts: [[-64, 50], [-128, 52], [-196, 30], [-262, -22], [-270, -94], [-232, -148], [-166, -180], [-96, -198], [-30, -196]] },
    { id: 'leste', name: 'Braço Leste', w: 14, bed: -1.7, pts: [[214, -66], [182, -118], [136, -160], [78, -190], [30, -196]] },
    { id: 'norte', name: 'Canal Norte', w: 12, bed: -1.7, quay: true, pts: [[0, -224], [-14, -262], [-34, -300], [-48, -336], [-34, -364]] },
    { id: 'mercado', name: 'Canal do Mercado', w: 9, bed: -1.4, quay: true, pts: [[-94, -122], [-46, -140], [18, -128], [68, -142], [114, -130]] },
    { id: 'curtidores', name: 'Canal dos Curtidores', w: 8, bed: -1.3, quay: true, pts: [[-74, -252], [-26, -262], [28, -250], [74, -268]] },
  ] as RealmCanal[],
  /** braço secundário entre as casas da aldeia: fundo raso — só barcos chatos e só na maré alta */
  tidalArm: { w: 10, bed: -0.6, pts: [[-150, 46], [-156, -6], [-166, -64], [-178, -120], [-198, -160]] as Pt[] },
  /** atalho de pedras (topo abaixo da maré média: emerge na baixa) */
  causeway: { a: [-188, -58] as Pt, b: [-146, -52] as Pt, hw: 2.2, top: -0.25 },
  /** ilhota da aldeia de palafitas */
  village: { x: -214, z: -70, r: 52 },
  /** bairro baixo da cidade (alaga em parte na maré alta) */
  lowDistrict: { x: 74, z: -100, r: 30, h: 0.48 },
  /** área da cidade de canais e do porto (sem árvores) */
  city: { x: 0, z: -190, rx: 150, rz: 150 },
  port: { x: 0, z: -10, rx: 92, rz: 40 },
  yard: { x: 212, z: -30, r: 92 },
  /** estradas (eixo, largura) */
  roads: [
    { id: 'cais', w: 7, pts: [[-60, -2], [-20, -6], [20, -6], [60, -2]] },
    { id: 'porto-centro', w: 6, pts: [[-14, -20], [-18, -60], [-22, -104], [-18, -150], [-30, -178]] },
    { id: 'porto-leste', w: 5, pts: [[16, -20], [22, -60], [18, -104], [22, -150], [34, -176]] },
    { id: 'centro-praca', w: 7, pts: [[-2, -228], [10, -262], [20, -296], [4, -318]] },
    { id: 'estaleiro', w: 7, pts: [[206, 30], [240, -40], [230, -96], [190, -152], [140, -200], [90, -222], [34, -226]] },
    { id: 'passarela', w: 4, pts: [[-52, 26], [-96, 22], [-140, 12], [-180, 2], [-210, -30], [-214, -72]] },
    { id: 'aldeia-centro', w: 4, pts: [[-214, -72], [-206, -120], [-200, -150], [-196, -192], [-150, -214], [-90, -220], [-36, -214]] },
    { id: 'cais-pe', w: 4, pts: [[20, -340], [36, -356], [44, -376]] },
  ] as { id: string; w: number; pts: Pt[] }[],
  /** pontes (quem anda passa por cima; barcos passam por baixo se couberem no vão) */
  bridges: [
    { id: 'foz', name: 'Ponte da Foz', a: [-14, -6], b: [14, -6], hw: 4.6, ha: 2.6, hb: 2.6, kind: 'pedra' },
    { id: 'p1', name: 'Ponte do Peixe', a: [-14, -104], b: [12, -104], hw: 4.0, ha: 2.7, hb: 2.7, kind: 'pedra' },
    { id: 'merc-o', name: 'Ponte do Mercado', a: [-48, -128], b: [-44, -152], hw: 3.4, ha: 2.6, hb: 2.6, kind: 'pedra' },
    { id: 'merc-l', name: 'Ponte dos Tecelões', a: [20, -116], b: [16, -140], hw: 3.4, ha: 2.6, hb: 2.6, kind: 'pedra' },
    { id: 'bacia-o', name: 'Ponte da Bacia', a: [-40, -178], b: [-40, -214], hw: 3.6, ha: 2.7, hb: 2.7, kind: 'pedra' },
    { id: 'norte1', name: 'Ponte das Pedras', a: [4, -248], b: [-19, -241], hw: 3.6, ha: 2.9, hb: 2.9, kind: 'pedra' },
    { id: 'curt', name: 'Ponte dos Curtidores', a: [12, -244], b: [16, -268], hw: 3.6, ha: 3.0, hb: 3.0, kind: 'pedra' },
    { id: 'leste', name: 'Ponte do Estaleiro', a: [104, -162], b: [116, -185], hw: 4.6, ha: 2.8, hb: 2.8, kind: 'pedra' },
    { id: 'aldeia', name: 'Passarela das Palafitas', a: [-140, 12], b: [-176, 4], hw: 2.6, ha: 2.4, hb: 2.4, kind: 'madeira' },
    { id: 'aldeia-n', name: 'Passarela do Norte', a: [-202, -142], b: [-196, -194], hw: 2.6, ha: 2.4, hb: 2.4, kind: 'madeira' },
    { id: 'monumental', name: 'Ponte do Falcão', a: [0, -344], b: [0, -392], hw: 5.2, ha: 3.6, hb: 8.3, kind: 'monumental' },
  ] as RealmBridge[],
  /** chegada da capitânia: mar aberto ao sul, proa para o norte */
  arrival: { x: -40, z: 470, h: Math.PI },
} as const;

function smin(a: number, b: number, k: number) {
  const h = saturate(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
}

/** distância a uma polilinha e posição ao longo dela */
export function polyProj(pts: readonly (readonly [number, number])[], x: number, z: number) {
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
function bbox(pts: readonly (readonly [number, number])[], pad: number) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of pts) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z));
  return { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad };
}

/** Relevo, águas e máscaras do Reino do Falcão (funções puras, também usadas pelo minimapa). */
export function makeRealm() {
  const n = new Simplex2(MAP.seed + 3100);
  const n2 = new Simplex2(MAP.seed + 3101);
  const n3 = new Simplex2(MAP.seed + 3102);
  const R = REALM;
  /** distância para dentro da ilha (positiva em terra) */
  const island = (x: number, z: number) => {
    const wx = x + n2.fbm(x / 90, z / 90, 3) * 22, wz = z + n3.fbm(x / 90 + 7.3, z / 90 - 3.1, 3) * 22;
    let d = 1e9;
    for (const b of R.lobes) d = smin(d, Math.hypot(wx - b.x, wz - b.z) - b.r, 40);
    // cidadela: península ao norte (a rocha avança sobre o mar)
    d = smin(d, Math.hypot(x - R.citadel.x, (z - R.citadel.z) * 0.92) - R.citadel.r - 6, 22);
    // costa recortada: enseadinhas e pontas
    d += n.fbm(x / 26, z / 26, 3) * 7 + n2.fbm(x / 9, z / 9, 2) * 1.6;
    return -d;
  };
  const canalsBB = R.canals.map((c) => bbox(c.pts, c.w));
  const armBB = bbox(R.tidalArm.pts, R.tidalArm.w);
  const inletBB = bbox(R.inlet.pts, R.inlet.w);
  /** águas internas: distância assinada (negativa dentro) e fundo */
  const inner = (x: number, z: number) => {
    let d = 1e9, bed = -1, slope = 6, quay = 0, tidal = 0;
    const take = (dd: number, b: number, sl: number, q: number, t = 0) => {
      if (dd < d) (d = dd), (bed = b), (slope = sl), (quay = q), (tidal = t);
    };
    const B = R.bay;
    // junto ao cais norte o fundo cai logo (a capitânia encosta); nas outras margens, rampa longa
    take(Math.hypot(x - B.x, (z - B.z) * 0.95) - B.r + n.fbm(x / 20, z / 20, 2) * 4, B.bed, z < 40 && Math.abs(x) < 72 ? 3 : 16, 0);
    // a baía se abre para o mar entre os promontórios (corredor até fora da costa)
    if (z > 120) take(Math.abs(x) - 44 + n.fbm(z / 18, 1.3, 2) * 4, B.bed, 14, 0);
    const C = R.cove;
    take(Math.hypot(x - C.x, z - C.z) - C.r + n.fbm(x / 18, z / 18, 2) * 4, C.bed, 14, 0);
    const Bs = R.basin;
    take(Math.hypot(x - Bs.x, z - Bs.z) - Bs.r + n.fbm(x / 12, z / 12, 2) * 1.5, Bs.bed, 5, 1);
    R.canals.forEach((c, k) => {
      const bb = canalsBB[k];
      if (x < bb.x0 || x > bb.x1 || z < bb.z0 || z > bb.z1) return;
      const p = polyProj(c.pts, x, z);
      const wob = c.quay ? 0.4 : 3;
      take(p.d - c.w / 2 - n.fbm(p.s / 30 + k * 3.1, 1.7, 2) * wob, c.bed, c.quay ? 2.5 : c.w * 0.4, c.quay ? 1 : 0);
    });
    if (x > inletBB.x0 && x < inletBB.x1 && z > inletBB.z0 && z < inletBB.z1) {
      const p = polyProj(R.inlet.pts, x, z);
      take(p.d - R.inlet.w / 2 - n.fbm(p.s / 20, 4.4, 2) * 2, R.inlet.bed, 8, 0);
    }
    if (x > armBB.x0 && x < armBB.x1 && z > armBB.z0 && z < armBB.z1) {
      const p = polyProj(R.tidalArm.pts, x, z);
      take(p.d - R.tidalArm.w / 2 - n.fbm(p.s / 16, 8.8, 2) * 1.2, R.tidalArm.bed, 3, 0, 1);
    }
    return { d, bed, slope, quay, tidal };
  };
  /** relevo da terra firme (sem a beira d'água) */
  const land = (x: number, z: number, s: number) => {
    // sobe devagar do sul (baixo, verde) aos penhascos do norte
    const north = smoothstep(60, -380, z);
    const hn = n.fbm(x / 160, z / 160, 4) * 0.5 + 0.5;
    let h = 1.4 + 2.6 * smoothstep(0, 60, s) + north * (6 + 20 * hn) * smoothstep(10, 70, s);
    h += n.ridged(x / 90 + 3, z / 90, 4) * 7 * north * smoothstep(20, 90, s);
    h += n2.fbm(x / 26, z / 26, 3) * 0.6 + n2.fbm(x / 7, z / 7, 2) * 0.1;
    return h;
  };
  return { n, n2, n3, island, inner, land };
}

/** Gera o mundo do Reino do Falcão (substitui `generateWorld` nesta região). */
export function generateFalconRealm(): WorldMap {
  const world = new WorldMap();
  const g = world.height;
  const SX = world.sizeX, SZ = world.sizeZ;
  const { n, n2, n3, island, inner, land } = makeRealm();
  const R = REALM;
  const Ci = R.citadel, Gt = Ci.gate, Sq = R.square, Q = R.quay, LD = R.lowDistrict, Vg = R.village;
  const cityK = (x: number, z: number) => {
    const c = R.city, p = R.port;
    const kc = 1 - smoothstep(0.78, 1.05, Math.hypot((x - c.x) / c.rx, (z - c.z) / c.rz) + n3.fbm(x / 50, z / 50, 2) * 0.08);
    const kp = 1 - smoothstep(0.8, 1.1, Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) + n3.fbm(x / 40, z / 40, 2) * 0.1);
    return Math.max(kc, kp);
  };
  const yardK = (x: number, z: number) => 1 - smoothstep(R.yard.r * 0.6, R.yard.r, Math.hypot(x - R.yard.x, z - R.yard.z) + n3.fbm(x / 30, z / 30, 2) * 10);
  const villageK = (x: number, z: number) => 1 - smoothstep(Vg.r * 0.7, Vg.r * 1.15, Math.hypot(x - Vg.x, z - Vg.z) + n3.fbm(x / 20, z / 20, 2) * 6);
  const roadsBB = R.roads.map((r) => bbox(r.pts, r.w + 8));
  const stairBB = bbox(R.stair.pts, 8);
  const reserveG = world.reserved, pathG = world.path, clearG = world.pathClear;
  world.waterLevel.data.fill(-1e3);
  // ---------- relevo ----------
  for (let iz = 0; iz < SZ; iz++) {
    const z = g.coordZ(iz);
    for (let ix = 0; ix < SX; ix++) {
      const x = g.coordX(ix);
      const i = iz * SX + ix;
      const sI = island(x, z);
      const w = inner(x, z);
      const dW = Math.min(sI, w.d);
      let h: number;
      // ---- terra firme
      const s = Math.max(0, sI);
      let hIn = land(x, z, s);
      let rock = 0, meadow = 0, reserve = 0, road = 0;
      const ck = cityK(x, z), yk = yardK(x, z), vk = villageK(x, z);
      // cidade e porto: plataforma baixa que sobe para a praça; estaleiro plano; aldeia baixa (lodo)
      const cityH = 2.25 + smoothstep(-180, -320, z) * 1.1 + n2.fbm(x / 40, z / 40, 2) * 0.12;
      hIn = lerp(hIn, cityH, ck);
      hIn = lerp(hIn, 2.1 + n2.fbm(x / 30, z / 30, 2) * 0.15, yk * (1 - ck));
      hIn = lerp(hIn, 1.25 + n2.fbm(x / 14, z / 14, 2) * 0.18, vk);
      // bairro baixo
      const kl = 1 - smoothstep(LD.r * 0.55, LD.r, Math.hypot(x - LD.x, z - LD.z) + n.fbm(x / 9, z / 9, 2) * 4);
      if (kl > 0) hIn = lerp(hIn, LD.h + n2.fbm(x / 6, z / 6, 2) * 0.05, kl);
      // promontórios de pedra escura
      for (const p of R.promontories) {
        const dp = Math.hypot(x - p.x, z - p.z);
        if (dp > p.r * 2) continue;
        const k = 1 - smoothstep(p.r * 0.25, p.r * 1.25, dp + n.fbm(x / 8, z / 8, 2) * 5);
        hIn = Math.max(hIn, k * p.h + n.ridged(x / 12, z / 12, 3) * 2.5 * k);
        rock = Math.max(rock, smoothstep(0.15, 0.5, k));
      }
      // rocha da cidadela: topo plano, paredões; patamar do portão ao sul
      const dc = Math.hypot(x - Ci.x, (z - Ci.z) * 0.92);
      if (dc < Ci.r + 40) {
        const top = Ci.h * (1 - smoothstep(Ci.r * 0.7, Ci.r + 10, dc + n.fbm(x / 10, z / 10, 2) * 4));
        const dg = Math.hypot(x - Gt.x, z - Gt.z);
        hIn = Math.max(hIn, top);
        // patamar do portão: corte plano na encosta sul (a muralha sobe em degraus atrás dele)
        hIn = lerp(hIn, Gt.h, 1 - smoothstep(Gt.r, Gt.r + 6, dg));
        rock = Math.max(rock, smoothstep(Ci.r * 0.55, Ci.r * 0.95, dc) * (1 - smoothstep(Ci.r + 8, Ci.r + 26, dc)), smoothstep(Gt.r + 2, Gt.r + 8, dg) * (dc < Ci.r + 12 ? 1 : 0));
      }
      // praça central (plana)
      const dq = Math.hypot(x - Sq.x, z - Sq.z);
      if (dq < Sq.r + 16) hIn = lerp(hIn, Sq.h, 1 - smoothstep(Sq.r, Sq.r + 14, dq));
      // cais ao pé da rocha e escadaria lateral
      const F = R.footQuay;
      if (Math.abs(x - F.x) < F.hw + 4 && Math.abs(z - F.z) < F.hd + 4) {
        const k = (1 - smoothstep(F.hw, F.hw + 3, Math.abs(x - F.x))) * (1 - smoothstep(F.hd, F.hd + 3, Math.abs(z - F.z)));
        hIn = lerp(hIn, F.h, k);
        reserve = Math.max(reserve, k);
      }
      if (x > stairBB.x0 && x < stairBB.x1 && z > stairBB.z0 && z < stairBB.z1) {
        const p = polyProj(R.stair.pts, x, z);
        if (p.d < R.stair.w + 4) {
          const k = 1 - smoothstep(R.stair.w * 0.5, R.stair.w * 0.5 + 3, p.d);
          hIn = lerp(hIn, lerp(R.stair.h0, R.stair.h1, saturate(p.s / p.len)), k);
          road = Math.max(road, 1 - smoothstep(R.stair.w * 0.4, R.stair.w * 0.6, p.d));
        }
      }
      // estradas: leito suave (corta/aterra pouco)
      R.roads.forEach((r, k) => {
        const bb = roadsBB[k];
        if (x < bb.x0 || x > bb.x1 || z < bb.z0 || z > bb.z1) return;
        const p = polyProj(r.pts, x, z);
        if (p.d > r.w + 6) return;
        road = Math.max(road, 1 - smoothstep(r.w * 0.45, r.w * 0.5 + 0.8, p.d + n3.fbm(x / 6, z / 6, 2) * 0.5));
      });
      // cerrado de costa: pastos no sul, campo no meio
      meadow = (1 - smoothstep(0.38, 0.62, n.fbm(x / 70 + 11, z / 70, 3) * 0.5 + 0.5 + smoothstep(-40, -260, z) * 0.25)) * (1 - ck) * (1 - yk);
      // penhascos da costa norte
      const cliff = smoothstep(-250, -330, z) * smoothstep(-0.2, 0.3, n3.fbm(x / 50, z / 50, 2) + 0.2) * (1 - smoothstep(Ci.r + 30, Ci.r + 60, dc));
      if (cliff > 0) rock = Math.max(rock, cliff * (1 - smoothstep(6, 20, s)));
      reserve = Math.max(reserve, smoothstep(0.35, 0.65, ck), smoothstep(0.3, 0.6, yk), smoothstep(0.3, 0.7, vk), 1 - smoothstep(Ci.r * 0.85, Ci.r + 4, dc), 1 - smoothstep(Gt.r, Gt.r + 6, Math.hypot(x - Gt.x, z - Gt.z)));
      // ---- beira d'água
      if (dW >= 0) {
        const quayEdge = (w.quay > 0 && w.d <= sI) || (ck > 0.6 && w.d <= sI && w.d < 6);
        if (quayEdge) {
          // cais de pedra: parede quase vertical (o modelo da parede cobre a face)
          const qh = Math.max(hIn, z > -40 && Math.abs(x) < Q.x1 + 10 ? Q.h : 2.0);
          h = dW < 0.9 ? lerp(-0.6, qh, dW / 0.9) : qh;
          rock = Math.max(rock, 1 - smoothstep(0.6, 1.6, dW));
        } else {
          const cliffBand = rock > 0.5 ? 5 : 0;
          const band = lerp(lerp(22, 9, vk), cliffBand || 22, rock > 0.5 ? 1 : 0);
          const shoreH = 0.15 + dW * 0.07 + n2.fbm(x / 7, z / 7, 2) * 0.12;
          h = lerp(shoreH, hIn, smoothstep(0, band, dW));
        }
      } else {
        const dd = -dW;
        if (sI < 0 && sI <= w.d) {
          // mar aberto: cai para águas profundas; perto dos promontórios, fundo de pedra
          h = -(0.4 + 17.5 * (1 - Math.exp(-dd / 42))) + n.fbm(x / 30, z / 30, 3) * 0.8 * smoothstep(0, 12, dd);
          // a baía se funde com o mar (mesma água funda até o canal de entrada)
          if (w.d < 40) h = Math.min(h, lerp(R.bay.bed, h, smoothstep(-10, 40, w.d)));
        } else {
          h = lerp(-0.35, w.bed, smoothstep(0, w.slope, dd)) + n.fbm(x / 20, z / 20, 2) * 0.12 * smoothstep(0, w.slope, dd);
          if (w.tidal) h = Math.max(h, R.tidalArm.bed + n.fbm(x / 6, z / 6, 2) * 0.05);
        }
      }
      // quebra-mares (topo de pedra acima da maré alta)
      for (const b of R.breakwaters) {
        const p = polyProj([b.a, b.b], x, z);
        if (p.d > b.w) continue;
        const k = 1 - smoothstep(b.w * 0.35, b.w * 0.55, p.d);
        h = lerp(h, b.h, k);
        rock = Math.max(rock, k);
        reserve = Math.max(reserve, k);
      }
      // atalho de pedras no braço secundário (emerge na maré baixa)
      {
        const C = R.causeway;
        const p = polyProj([C.a, C.b], x, z);
        if (p.d < C.hw + 2) {
          const k = 1 - smoothstep(C.hw * 0.7, C.hw + 1, p.d);
          if (h < C.top) h = lerp(h, C.top + n.fbm(x * 1.7, z * 1.7, 2) * 0.05, k);
          rock = Math.max(rock, k * 0.9);
        }
      }
      g.data[i] = h;
      world.lakeDistance.data[i] = dW;
      world.meadow.data[i] = meadow;
      world.rock.data[i] = rock;
      reserveG.data[i] = Math.max(reserve, road);
      pathG.data[i] = road;
      clearG.data[i] = road > 0 ? road : 0;
      world.village.data[i] = Math.max(ck, vk, yk);
      // lodaçais e juncos na volta da aldeia e no braço oeste
      world.wet.data[i] = dW > -6 && dW < 4 ? vk * 0.9 * (1 - smoothstep(-0.3, 0.6, h)) : 0;
    }
  }
  // ---------- pontes (tabuleiro para quem anda) ----------
  for (const b of R.bridges) {
    const br: Bridge = { ax: b.a[0], az: b.a[1], bx: b.b[0], bz: b.b[1], ha: b.ha, hb: b.hb, hw: b.hw, wl: 0 };
    world.bridges.push(br);
  }
  // ---------- floresta ----------
  world.forest.fill((x, z) => {
    const d = world.lakeDistance.sample(x, z);
    if (d < 3) return 0;
    let f = 1 - world.meadow.sample(x, z);
    f *= 0.4 + 0.6 * smoothstep(-0.35, 0.25, n3.fbm(x / 60, z / 60, 3));
    f *= smoothstep(3, 14, d);
    f *= 1 - world.rock.sample(x, z) * 0.8;
    f *= 1 - world.reserved.sample(x, z);
    return saturate(f);
  });
  // ---------- pesos de textura e tipo de terreno ----------
  world.splat = new Uint8Array(SX * SZ * 4);
  world.splatB = new Uint8Array(SX * SZ * 4);
  world.splatC = new Uint8Array(SX * SZ * 4);
  world.splatD = new Uint8Array(SX * SZ * 4);
  world.terrainType = new Uint8Array(SX * SZ);
  world.walkable = new Uint8Array(SX * SZ);
  const HI = REALM_TIDE.high;
  for (let iz = 0; iz < SZ; iz++) {
    const z = g.coordZ(iz);
    for (let ix = 0; ix < SX; ix++) {
      const x = g.coordX(ix);
      const i = iz * SX + ix;
      const h = g.data[i];
      const hx = g.getCell(ix + 1, iz) - g.getCell(ix - 1, iz);
      const hz = g.getCell(ix, iz + 1) - g.getCell(ix, iz - 1);
      const slope = Math.hypot(hx, hz) * 0.5;
      const d = world.lakeDistance.data[i];
      const f = world.forest.data[i];
      const nb = n.fbm(x / 7, z / 7, 3), nb2 = n2.fbm(x / 13 + 5, z / 13, 3);
      const rk = world.rock.data[i], pw = world.path.data[i], urb = world.village.data[i], wt = world.wet.data[i];
      let forestW = smoothstep(0.15, 0.7, f + nb * 0.12);
      let rockW = Math.max(smoothstep(0.6, 1.0, slope + nb * 0.15), smoothstep(0.3, 0.65, rk + nb2 * 0.2));
      // faixa entre marés: areia molhada e lodo escuro (marca da maré alta)
      const tideBand = h < HI + 0.25 && h > -1.2 ? 1 : 0;
      const shore = 1 - smoothstep(1.0, 5 + nb2 * 2.5, d);
      let sandW = shore * smoothstep(-0.25, 0.3, nb2 + 0.15) * (1 - urb * 0.6);
      let mudW = Math.max(shore * (1 - sandW) * 0.7, tideBand * 0.55 * smoothstep(-0.2, 0.3, nb));
      if (d < 0) {
        const deep = smoothstep(-2, -14, d);
        sandW = Math.max(sandW, (1 - deep) * 0.7);
        mudW = Math.max(mudW, deep);
        forestW = 0;
      }
      // ruas e pátios da cidade: terra batida com lajes (caminho + pedra)
      let pathW = Math.max(pw * (0.85 + 0.15 * nb), urb * smoothstep(-0.2, 0.4, nb2) * 0.55 * (d > 1 ? 1 : 0));
      rockW = Math.max(rockW, urb * 0.22 * smoothstep(0, 0.5, nb) * (d > 1 ? 1 : 0));
      forestW *= 1 - Math.min(1, pathW + urb * 0.8);
      sandW *= 1 - pathW;
      // turfa escura e brejo nos lodaçais da aldeia
      const ptW = wt * smoothstep(-0.2, 0.3, nb2 + 0.1) * 0.75;
      const bofW = wt * (1 - smoothstep(-0.2, 0.3, nb2 + 0.1)) * 0.6;
      mudW *= 1 - wt * 0.5;
      // praia clara nas enseadinhas do sul
      const bcW = shore * smoothstep(0.2, 0.6, nb2) * smoothstep(-40, 80, z) * (1 - urb) * (1 - rk) * 0.7;
      const total = forestW + rockW + sandW + mudW + bofW + pathW + ptW + bcW;
      const k = total > 1 ? 1 / total : 1;
      world.splat[i * 4] = Math.round(forestW * k * 255);
      world.splat[i * 4 + 1] = Math.round(rockW * k * 255);
      world.splat[i * 4 + 2] = Math.round(sandW * k * 255);
      world.splat[i * 4 + 3] = Math.round(mudW * k * 255);
      world.splatB[i * 4 + 1] = Math.round(bofW * k * 255);
      world.splatB[i * 4 + 2] = Math.round(pathW * k * 255);
      world.splatD[i * 4 + 1] = Math.round(bcW * k * 255);
      world.splatD[i * 4 + 2] = Math.round(ptW * k * 255);
      let t = TerrainType.Grass;
      const water = h < 0;
      if (water && h < -1.5) t = TerrainType.DeepWater;
      else if (water) t = TerrainType.ShallowWater;
      else if (d < 3) t = TerrainType.Shore;
      else if (pw > 0.5) t = TerrainType.Path;
      else if (wt > 0.5) t = TerrainType.Wetland;
      else if (rockW > 0.6) t = TerrainType.Rock;
      else if (f > 0.45) t = TerrainType.Forest;
      world.terrainType[i] = t;
      world.walkable[i] = h >= 0 && slope < 0.8 ? 1 : 0;
    }
  }
  return world;
}
