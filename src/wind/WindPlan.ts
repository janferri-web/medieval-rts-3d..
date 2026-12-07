/**
 * País do Vento — disposição física dos assentamentos (dados puros, sem renderização).
 *
 * Convenções dos módulos (ficha `pv_modulos_defensivos.txt`): metros, +Y para cima, origem no
 * solo, face +Z exterior nos trechos retos; trecho reto de 4 m entre os encaixes X = ±2; canto em L
 * com saídas (−3,2; 0) e (0; −3,2); passarela a Y = 5,69; escada de 32 degraus da base (0; −9,904)
 * ao topo (0; 5,69; −1,2), subindo rumo a +Z; portão com encaixes de muralha em X = ±6,1
 * (sobreposição oculta de 0,6 m) e passagem entre as dobradiças (X = ±1,98).
 *
 * Rotação `yaw` igual à do three (Y): mundo = (lx·cos + lz·sen, −lx·sen + lz·cos).
 */
import { WIND_CAPITAL as C } from '../world/WindLayout';

export interface Placement {
  /** modelo do kit (`public/pv/kit.json`) ou peça procedural (`proc:*`) */
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** altura da base; ausente = relevo no centro */
  y?: number;
  /** função no jogo (armazém, quartel...) */
  role?: string;
  /** assentamento */
  town: string;
}

/** Bloqueio de navegação em coordenadas locais do modelo (retângulo: centro, meias medidas). */
export type LocalRect = [cx: number, cz: number, hw: number, hd: number];

/** Retângulos de colisão por modelo (prismas simples, não os chanfros/molduras). */
export const FOOTPRINT: Record<string, LocalRect[]> = {
  muralha_reta: [[0, 0.02, 2.0, 1.28]],
  torre: [[0, 0, 2.1, 2.05]],
  // canto: braço oeste (−X) + braço norte (−Z) + núcleo
  muralha_canto: [
    [-1.0, 0.02, 2.2, 1.28],
    [0.02, -1.0, 1.28, 2.2],
  ],
  // escada: só a projeção dos degraus (a base fica livre)
  muralha_escada: [[0, -5.3, 0.95, 4.1]],
  // portão: torres e muralhas laterais; a passagem (|x| < 2) fica aberta
  portao: [
    [-4.15, 0, 2.15, 2.2],
    [4.15, 0, 2.15, 2.2],
  ],
  palacio: [[0, -0.2, 10.1, 8.0]],
  casa_menor: [[0, 0.25, 2.3, 2.2]],
  casa_torre: [[0, 0.38, 2.9, 2.8]],
  estabulo: [[0, 0, 5.0, 3.6]],
  oficina: [[0, 0.35, 4.05, 3.55]],
  ferreiro: [[0, 0.35, 4.05, 3.55]],
  deposito: [[0, 0.35, 4.05, 3.55]],
  oficina_util: [[0, 0.35, 4.05, 3.55]],
  abrigo: [[0, 0, 3.1, 2.35]],
  estandarte: [[0, 0.04, 0.12, 0.12]],
  'proc:poco': [[0, 0, 1.3, 1.3]],
  'proc:minerio': [[0, 0, 1.4, 1.1]],
};

/** Piso elevado (passarela, escada) no referencial do mundo. */
export interface WalkSeg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ha: number;
  hb: number;
  hw: number;
}

export const WALK_Y = 5.69;
const STAIR_BASE = -9.904;
const STAIR_TOP = -1.2;

export interface TownPlan {
  placements: Placement[];
  walks: WalkSeg[];
  /** rotas de ronda na passarela (pontos com altura) */
  rounds: { x: number; y: number; z: number }[][];
  /** portões (folhas móveis): centro, rumo do exterior, assentamento */
  gates: { x: number; z: number; yaw: number; y: number; name: string }[];
  /** escadas: base (chão) e topo (passarela) */
  stairs: { base: { x: number; z: number }; top: { x: number; z: number }; y: number; yaw: number }[];
}

const rot = (lx: number, lz: number, yaw: number) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: lx * c + lz * s, z: -lx * s + lz * c };
};

/**
 * Muralha da capital: retângulo de cantos `C.x0..x1 × C.z0..z1` (eixo da muralha), portão principal
 * no lado sul e portão secundário no norte, torres de muralha intercaladas e escadas internas.
 */
function capitalWalls(plan: TownPlan) {
  const y = C.h;
  const town = 'capital';
  const P = plan.placements;
  // lados: origem no canto de partida, direção de avanço, rumo do exterior (yaw), nº de módulos
  //  sul: de oeste para leste (exterior +Z, yaw 0); norte: de oeste para leste (exterior −Z, yaw π)
  //  leste: de sul para norte (exterior +X, yaw π/2); oeste: de sul para norte (exterior −X, yaw −π/2)
  const sides = [
    { name: 'sul', x: C.x0, z: C.z1, dx: 1, dz: 0, yaw: 0, n: 20, gate: true, towers: [4, 15], stairs: [1, 18] },
    { name: 'norte', x: C.x0, z: C.z0, dx: 1, dz: 0, yaw: Math.PI, n: 20, gate: true, towers: [4, 15], stairs: [1, 18] },
    { name: 'leste', x: C.x1, z: C.z1, dx: 0, dz: -1, yaw: Math.PI / 2, n: 15, gate: false, towers: [3, 11], stairs: [10] },
    { name: 'oeste', x: C.x0, z: C.z1, dx: 0, dz: -1, yaw: -Math.PI / 2, n: 15, gate: false, towers: [3, 11], stairs: [10] },
  ];
  const wy = y + WALK_Y;
  for (const s of sides) {
    const at = (d: number) => ({ x: s.x + s.dx * d, z: s.z + s.dz * d });
    let d = 3.2;
    const segs: [number, number][] = [];
    let segStart = 0;
    for (let i = 0; i < s.n; i++) {
      if (s.gate && i === s.n / 2) {
        const g = at(d + 5.5);
        P.push({ id: 'portao', ...g, yaw: s.yaw, y, town, role: s.name === 'sul' ? 'portao' : 'portao2' });
        plan.gates.push({ ...g, yaw: s.yaw, y, name: s.name === 'sul' ? 'Portão do Sol' : 'Portão do Vento' });
        segs.push([segStart, d + 0.15]);
        d += 11;
        segStart = d - 0.15;
      }
      const m = at(d + 2);
      const tower = s.towers.includes(i);
      P.push({ id: tower ? 'torre' : 'muralha_reta', ...m, yaw: s.yaw, y, town, role: tower ? 'torre' : undefined });
      if (s.stairs.includes(i)) {
        P.push({ id: 'muralha_escada', ...m, yaw: s.yaw, y, town });
        const b = rot(0, STAIR_BASE, s.yaw), t = rot(0, STAIR_TOP, s.yaw);
        plan.stairs.push({ base: { x: m.x + b.x, z: m.z + b.z }, top: { x: m.x + t.x, z: m.z + t.z }, y, yaw: s.yaw });
        // degraus (rampa contínua sob a geometria) + ligação até o eixo da passarela
        plan.walks.push({ ax: m.x + b.x, az: m.z + b.z, bx: m.x + t.x, bz: m.z + t.z, ha: y, hb: wy, hw: 0.78 });
        plan.walks.push({ ax: m.x + t.x, az: m.z + t.z, bx: m.x, bz: m.z, ha: wy, hb: wy, hw: 0.78 });
      }
      d += 4;
    }
    segs.push([segStart, d + 3.2]);
    for (const [a, b] of segs) {
      const pa = at(a), pb = at(b);
      plan.walks.push({ ax: pa.x, az: pa.z, bx: pb.x, bz: pb.z, ha: wy, hb: wy, hw: 0.85 });
    }
  }
  // cantos: SE (yaw 0), NE (π/2), NW (π), SW (−π/2)
  P.push({ id: 'muralha_canto', x: C.x1, z: C.z1, yaw: 0, y, town });
  P.push({ id: 'muralha_canto', x: C.x1, z: C.z0, yaw: Math.PI / 2, y, town });
  P.push({ id: 'muralha_canto', x: C.x0, z: C.z0, yaw: Math.PI, y, town });
  P.push({ id: 'muralha_canto', x: C.x0, z: C.z1, yaw: -Math.PI / 2, y, town });
  // ronda: volta completa pela passarela (os portões interrompem: a ronda volta por onde veio)
  const r = (x: number, z: number) => ({ x, y: wy, z });
  // a ronda para 0,7 m antes das torres do portão (corpo da torre: |x| até 6,3 m do eixo do portão)
  const gx = C.x0 + 3.2 + 40 + 5.5;
  const wEnd = gx - 6.3 - 0.7, eEnd = gx + 6.3 + 0.7;
  plan.rounds.push([r(C.x0, C.z1), r(wEnd, C.z1), r(C.x0, C.z1), r(C.x0, C.z0), r(wEnd, C.z0)]);
  plan.rounds.push([r(C.x1, C.z1), r(eEnd, C.z1), r(C.x1, C.z1), r(C.x1, C.z0), r(eEnd, C.z0)]);
}

const H = Math.PI / 2;

/** Interior da capital: palácio, praça, mercado, armazéns, ferreiro, estábulo, quartel e casas. */
function capitalInterior(plan: TownPlan) {
  const y = C.h;
  const town = 'capital';
  const P = plan.placements;
  const put = (id: string, x: number, z: number, yaw: number, role?: string) => P.push({ id, x, z, yaw, y, town, role });
  // palácio ao norte-oeste, pátio voltado para a rua leste-oeste (sul)
  put('palacio', 32, -906, 0, 'palacio');
  // quartel com pátio de treino a nordeste
  put('oficina', 84, -916, 0, 'quartel');
  // armazém e celeiro junto ao portão principal (rua principal a oeste)
  put('deposito', 66.5, -866, -H, 'armazem');
  put('deposito', 66.5, -877, -H, 'celeiro');
  // ferreiro e estábulo frente a frente numa travessa
  put('ferreiro', 80, -865, Math.PI, 'ferreiro');
  put('estabulo', 82, -877.5, 0, 'estabulo');
  // mercado: tendas e oficina de utilidades em volta de um largo
  put('abrigo', 26, -864, Math.PI, 'mercado');
  put('abrigo', 34, -864, Math.PI, 'mercado');
  put('abrigo', 42, -864, Math.PI, 'mercado');
  put('oficina_util', 34, -876, 0, 'mercado');
  // Praça Imperial no cruzamento das ruas: lajes, chafariz com o imperador (a água dos moradores),
  // palmeiras-imperiais nos cantos do sul (canteiros) e os estandartes nos cantos do norte
  put('proc:praca', 56.7, -890.5, 0);
  put('proc:chafariz', 56.7, -890.5, 0, 'poco');
  put('proc:canteiro', 51.6, -885.2, 0, 'palmeira');
  put('proc:canteiro', 61.8, -885.2, 0, 'palmeira');
  // pátio do palácio: lajes, guardiões de mármore ladeando a entrada e palmeiras nas pontas
  put('proc:patio', 33, -895.1, 0);
  put('proc:estatua', 27.4, -895.3, 0);
  put('proc:estatua', 38.6, -895.3, 0);
  put('proc:canteiro', 23.2, -895.2, 0, 'palmeira');
  put('proc:canteiro', 42.8, -895.2, 0, 'palmeira');
  // portão principal: colunas triunfais com o sol dourado e avenida de palmeiras até a praça
  put('proc:coluna', 51.4, -863.2, 0);
  put('proc:coluna', 62.0, -863.2, 0);
  for (const z of [-868.2, -879.6]) {
    put('proc:canteiro', 51.9, z, 0, 'palmeira');
    put('proc:canteiro', 61.5, z, 0, 'palmeira');
  }
  put('estandarte', 51.8, -896.8, 0);
  put('estandarte', 61.6, -896.8, 0);
  put('estandarte', 52.6, -857.9 - 1.6, 0);
  put('estandarte', 60.8, -857.9 - 1.6, 0);
  // casas: fileira ao sul da rua leste-oeste (portas para o norte)
  const row: [string, number][] = [
    ['casa_menor', 13],
    ['casa_torre', 19.6],
    ['casa_menor', 26.1],
    ['casa_torre', 32.6],
    ['casa_menor', 39.1],
    ['casa_torre', 45.7],
  ];
  for (const [id, x] of row) put(id, x, -883.5, Math.PI);
  // casas a oeste (portas para leste)
  put('casa_menor', 13, -876.2, H);
  put('casa_menor', 13, -869.2, H);
  put('casa_torre', 13.5, -892.5 - 0.5, H);
  // entre o palácio e a rua principal (portas para leste)
  put('casa_torre', 48.5, -912, H);
  put('casa_torre', 48.5, -904, H);
  // a leste da rua principal, norte (portas para oeste)
  put('casa_menor', 65, -912, -H);
  put('casa_menor', 65, -905, -H);
  put('casa_menor', 65, -898, -H);
  put('casa_torre', 72.2, -912.5, -H);
  // quadra sudeste
  put('casa_torre', 95, -875, -H);
  put('casa_menor', 95, -883, -H);
  put('casa_menor', 100.5, -891, -H);
  put('casa_menor', 92, -868.2, -H);
}

/** Povoados, minas, acampamento, torres de vigia e porto (fora da capital). */
function outposts(plan: TownPlan) {
  const P = plan.placements;
  const put = (town: string, id: string, x: number, z: number, yaw: number, role?: string) => P.push({ id, x, z, yaw, town, role });
  // povoado agrícola (sudoeste do córrego, junto às lavouras e tamareiras)
  put('agricola', 'casa_menor', -30, -1008, H);
  put('agricola', 'casa_menor', -30, -1000, H);
  put('agricola', 'casa_torre', -22, -1013, Math.PI);
  put('agricola', 'casa_menor', -16.5, -1016, Math.PI);
  put('agricola', 'deposito', -8, -1007, -H, 'celeiro');
  put('agricola', 'abrigo', -22, -989.5, 0, 'abrigo');
  put('agricola', 'proc:poco', -24, -1003, 0, 'poco');
  put('agricola', 'estandarte', -25, -995, 0);
  // povoado mineiro (ao sul do Morro da Baleia, na trilha das minas)
  put('mineiro', 'casa_menor', 121, -427, 0);
  put('mineiro', 'casa_menor', 128, -427, 0);
  put('mineiro', 'casa_torre', 135.5, -427.5, 0);
  put('mineiro', 'deposito', 130, -445.5, Math.PI, 'armazem');
  put('mineiro', 'abrigo', 141.5, -445, Math.PI, 'abrigo');
  put('mineiro', 'casa_menor', 113, -428, 0);
  put('mineiro', 'estandarte', 143.5, -431.5, 0);
  // minas: abrigo dos mineiros + depósito de minério junto à frente de trabalho
  const mine = (id: string, x: number, z: number, shelter: [number, number, number], dep: [number, number, number]) => {
    put(id, 'abrigo', shelter[0], shelter[1], shelter[2], 'abrigo');
    put(id, 'proc:minerio', dep[0], dep[1], dep[2], 'deposito');
    void x;
    void z;
  };
  mine('goldA', 100, -456, [92.5, -453.5, H], [95.5, -459.5, 0]);
  mine('ironA', 150, -461, [157.5, -459, -H], [146, -456.5, 0]);
  mine('goldB', 221, -499, [226.5, -505.5, Math.PI], [225.5, -494.5, 0]);
  mine('ironB', 140, -588, [132.5, -590, H], [146.5, -586, 0]);
  mine('clayA', 219, -427, [212.5, -422.5, H], [224.5, -431.5, 0]);
  mine('clayB', 165, -628, [157.5, -630.5, H], [159.5, -623, 0]);
  // acampamento militar
  const cx = 140, cz = -316;
  for (let i = 0; i < 6; i++) {
    const a = 0.25 + (i / 6) * Math.PI * 2;
    if (i === 0) continue; // abertura para a estrada (sul)
    const x = cx + Math.sin(a) * 11, z = cz + Math.cos(a) * 11;
    put('acampamento', 'abrigo', x, z, a + Math.PI, 'tenda');
  }
  put('acampamento', 'torre', cx - 2, cz - 3, 0, 'vigia');
  put('acampamento', 'estandarte', cx + 4, cz + 3, 0);
  // torres de vigia isoladas
  put('vigia', 'torre', 70, -826, 0, 'vigia');
  put('vigia', 'torre', 190, -312, H, 'vigia');
  put('vigia', 'torre', 242, -472, 0, 'vigia');
  put('vigia', 'torre', 22, -962, H, 'vigia');
  // porto: armazém do porto no terraço, abrigo dos estivadores, oficina; cais na margem
  put('porto', 'deposito', 197, -295, 0, 'armazem');
  put('porto', 'abrigo', 211, -296, 0, 'abrigo');
  put('porto', 'oficina_util', 215, -288.5, Math.PI, 'oficina');
  put('porto', 'estandarte', 206.5, -285.5, 0);
}

/** Cais (módulos de 6 m na direção +Z do modelo) e posição do mercante atracado. */
export const WIND_QUAY = {
  x: 213,
  /** borda da terra (encaixe SOCKET_CAIS_SHORE do primeiro módulo) */
  z: -275,
  modules: 3,
  /** nível da água do lago (convés do cais a +1,4 m) */
  y: 0,
};

let cache: TownPlan | null = null;
export function windPlan(): TownPlan {
  if (cache) return cache;
  const plan: TownPlan = { placements: [], walks: [], rounds: [], gates: [], stairs: [] };
  capitalWalls(plan);
  capitalInterior(plan);
  outposts(plan);
  cache = plan;
  return plan;
}

/** Retângulos de colisão de uma colocação, no mundo (centro, meias medidas, yaw). */
export function worldRects(p: Placement): { cx: number; cz: number; hw: number; hd: number; yaw: number }[] {
  const out: { cx: number; cz: number; hw: number; hd: number; yaw: number }[] = [];
  for (const [lx, lz, hw, hd] of FOOTPRINT[p.id] ?? []) {
    const o = rot(lx, lz, p.yaw);
    out.push({ cx: p.x + o.x, cz: p.z + o.z, hw, hd, yaw: p.yaw });
  }
  return out;
}
