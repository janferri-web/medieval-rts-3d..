import * as THREE from 'three';
import { Kit, makeBuildingMaterials, addColored, windowF, doorF, cornice, pilaster, crest, quoins, chimney, finials, gable, atM, mat4, TILE_M } from '../buildings/BuildingModels';
import type { BMatKey } from '../buildings/BuildingModels';
import { box, tube } from '../buildings/GeoKit';
import { InstancedLayer } from '../render/InstancedLayer';
import type { ChunkGrid } from '../render/InstancedLayer';
import type { CastleTextures } from '../buildings/Castle';
import { bridgeCamber, type Bridge, type WorldMap } from '../world/WorldMap';
import { REALM } from '../world/FalconRealm';
import type { RealmBox } from './RealmVolumes';

/**
 * Arquitetura do Reino do Falcão (referências do usuário: Universidade de Coimbra, Mafra, Tomar,
 * Jerónimos, Torre de Belém, Templo de Évora): cal branca com cunhais, cintas e molduras de calcário,
 * fachadas ocre nos edifícios nobres, telhados de quatro águas de telha terracota, janelas com
 * venezianas verdes, varandas de ferro, portais em arco com brasão; torres ameadas com guaritas;
 * pontes de madeira lavrada em arco com guarda-corpo em treliça e lanternas.
 *
 * - Casario (centenas): poucos arquétipos instanciados (`InstancedLayer`, 2 LODs), sem textura nova:
 *   os mesmos materiais dos edifícios do reino (cantaria, reboco, madeira, telha).
 * - Marcos (cidadela, farol, campanário, alfândega, armazéns, muralhas) e pontes: medidas exatas,
 *   tudo numa só coleção (≈ 6 malhas no total).
 */

const BORDEAUX = new THREE.Color('#6e1a24');
const WHITE = new THREE.Color('#f2eee4');
const GOLD = new THREE.Color('#c9a24a');
const _Y = new THREE.Vector3(0, 1, 0);

/** telhado de quatro águas (beiral `over`), base em y = 0, UV métrica */
function hipRoof(w: number, d: number, h: number, over: number, tile: number): THREE.BufferGeometry {
  if (w < d) return hipRoof(d, w, h, over, tile).rotateY(Math.PI / 2);
  const hw = w / 2 + over, hd = d / 2 + over, ey = -over * 0.55, rx = Math.max(0, hw - hd);
  const pos: number[] = [], uv: number[] = [];
  const sl = Math.hypot(hd, h - ey);
  const V = (p: number[], u: number) => {
    pos.push(...p);
    uv.push(u / tile, (((p[1] - ey) / (h - ey)) * sl) / tile);
  };
  const tri = (a: number[], b: number[], c: number[], ua: number, ub: number, uc: number) => {
    V(a, ua);
    V(b, ub);
    V(c, uc);
  };
  // frente e fundo (trapézios), lados (triângulos)
  tri([-hw, ey, hd], [hw, ey, hd], [rx, h, 0], -hw, hw, rx);
  tri([-hw, ey, hd], [rx, h, 0], [-rx, h, 0], -hw, rx, -rx);
  tri([hw, ey, -hd], [-hw, ey, -hd], [-rx, h, 0], hw, -hw, -rx);
  tri([hw, ey, -hd], [-rx, h, 0], [rx, h, 0], hw, -rx, rx);
  tri([hw, ey, hd], [hw, ey, -hd], [rx, h, 0], hd, -hd, 0);
  tri([-hw, ey, -hd], [-hw, ey, hd], [-rx, h, 0], -hd, hd, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** telhado de 4 águas com cumeeira e espigões de telhas de capa */
function roof(k: Kit, O: THREE.Matrix4, w: number, d: number, y: number, h: number, over = 0.5) {
  k.add('tile', hipRoof(w, d, h, over, TILE_M.roof), atM(O, 0, y, 0));
  const rx = Math.max(0, (Math.max(w, d) - Math.min(w, d)) / 2);
  if (rx > 0.2) k.add('tile', box(w >= d ? rx * 2 + 0.3 : 0.32, 0.2, w >= d ? 0.32 : rx * 2 + 0.3, 1), atM(O, 0, y + h + 0.02, 0));
  // beiral: cimalha de cal sob a telha
  k.add('ashlar', box(w + 0.36, 0.22, d + 0.36, TILE_M.stone), atM(O, 0, y - 0.05, 0));
}

/** varanda de ferro (sacada) com laje de pedra numa fachada; normal +z local após `ry` */
function balcony(k: Kit, O: THREE.Matrix4, x: number, y: number, z: number, ry: number, w: number) {
  const B = atM(O, x, y, z, ry);
  const a = (g: THREE.BufferGeometry, m: BMatKey, lx: number, ly: number, lz: number) => k.add(m, g, mat4(lx, ly, lz).premultiply(B));
  a(box(w, 0.16, 0.8, 1), 'ashlar', 0, 0, 0.4);
  for (let i = -2; i <= 2; i++) a(box(0.16, 0.24, 0.5, 1), 'ashlar', (i * (w - 0.3)) / 4, -0.18, 0.25); // mísulas
  a(box(w, 0.05, 0.05, 1), 'iron', 0, 1.0, 0.76);
  a(box(w, 0.04, 0.04, 1), 'iron', 0, 0.12, 0.76);
  for (const s of [1, -1]) a(box(0.05, 1.0, 0.75, 1), 'iron', (s * w) / 2, 0.55, 0.4);
  const n = Math.round(w / 0.14);
  for (let i = 0; i <= n; i++) a(box(0.025, 0.88, 0.025, 1), 'iron', -w / 2 + (i * w) / n, 0.56, 0.76);
}

/** ameias (merlões) e cimalha em volta do topo de uma torre/muralha; `step` = passo dos merlões */
function battlements(k: Kit, O: THREE.Matrix4, w: number, d: number, y: number, mat: BMatKey = 'ashlar', sides: (1 | -1)[] = [1, -1], ends = true) {
  cornice(k, O, w, d, y - 0.35, 0.18);
  const m = (x: number, z: number, ry: number) => k.add(mat, box(0.62, 0.95, 0.45, TILE_M.stone), atM(O, x, y + 0.5, z, ry));
  for (const s of sides) for (let x = -w / 2 + 0.4; x <= w / 2 - 0.3; x += 1.25) m(x, (s * d) / 2, 0);
  if (ends) for (const s of [1, -1]) for (let z = -d / 2 + 1.0; z <= d / 2 - 0.6; z += 1.25) m((s * w) / 2, z, Math.PI / 2);
}

/** guarita manuelina na quina (cilindro com cúpula gomada e pináculo) */
function garita(k: Kit, O: THREE.Matrix4, x: number, y: number, z: number, r = 0.55, h = 1.7) {
  k.add('ashlar', tube(r * 0.6, r, 0.6, 10, TILE_M.stone), atM(O, x, y - 0.3, z));
  k.add('ashlar', tube(r, r, h, 10, TILE_M.stone), atM(O, x, y + h / 2, z));
  k.add('dark', box(0.18, 0.6, r * 2 + 0.02, 1), atM(O, x, y + h * 0.55, z));
  k.add('dark', box(r * 2 + 0.02, 0.6, 0.18, 1), atM(O, x, y + h * 0.55, z));
  k.add('ashlar', new THREE.SphereGeometry(r * 1.05, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), atM(O, x, y + h, z));
  k.add('ashlar', new THREE.ConeGeometry(r * 0.35, r * 1.4, 8), atM(O, x, y + h + r * 1.4, z));
  addColored(k, new THREE.SphereGeometry(0.08, 6, 4), atM(O, x, y + h + r * 2.15, z), GOLD);
}

/** arco aberto (vão escuro com aduelas) numa fachada; normal +z local após `ry` */
function archOpening(k: Kit, O: THREE.Matrix4, x: number, y: number, z: number, ry: number, w: number, h: number) {
  const B = atM(O, x, y, z, ry);
  k.add('dark', box(w, h - w / 2, 0.06, 1), mat4(0, (h - w / 2) / 2, 0).premultiply(B));
  k.add('dark', new THREE.CircleGeometry(w / 2, 10, 0, Math.PI), mat4(0, h - w / 2, 0.01).premultiply(B));
  k.add('ashlar', new THREE.TorusGeometry(w / 2 + 0.12, 0.13, 4, 12, Math.PI), mat4(0, h - w / 2, 0.06).premultiply(B));
  for (const s of [1, -1]) k.add('ashlar', box(0.24, h - w / 2, 0.22, TILE_M.stone), mat4((s * (w / 2 + 0.12)), (h - w / 2) / 2, 0.06).premultiply(B));
}

// ====================================================================== arquétipos do casario
interface Arch {
  w: number;
  d: number;
  hi: Kit;
  lo: Kit;
}

/** fundação de pedra até 2,4 m abaixo da base (terreno em declive) e rodapé de cantaria */
function footing(k: Kit, O: THREE.Matrix4, w: number, d: number) {
  k.add('stone', box(w + 0.2, 2.6, d + 0.2, TILE_M.stone), atM(O, 0, -1.2, 0));
  k.add('ashlar', box(w + 0.16, 0.45, d + 0.16, TILE_M.stone), atM(O, 0, 0.22, 0));
}

/** casa de cal com cunhais, cinta e cimalha de calcário, 2 pavimentos, `bays` vãos na frente */
function casa(bays: 2 | 3, wall: BMatKey, seed: number): Arch {
  const w = bays === 2 ? 7 : 10, d = 6.6, f0 = 3.3, f1 = 3.0, H = f0 + f1;
  const mk = (lo: boolean) => {
    const k = new Kit(), O = new THREE.Matrix4();
    footing(k, O, w, d);
    k.add(wall, box(w, H, d, TILE_M.plaster), atM(O, 0, H / 2, 0));
    roof(k, O, w, d, H + 0.2, 2.5, 0.55);
    const xs = bays === 2 ? [-1.6, 1.6] : [-3.2, 0, 3.2];
    if (lo) {
      for (const x of xs) {
        k.add('dark', box(0.9, 1.3, 0.05, 1), atM(O, x, f0 + 1.4, d / 2 + 0.03));
        k.add('dark', box(0.9, 1.3, 0.05, 1), atM(O, x, f0 + 1.4, -d / 2 - 0.03));
      }
      k.add('dark', box(1.2, 2.3, 0.05, 1), atM(O, bays === 2 ? -1.6 : 0, 1.15, d / 2 + 0.03));
      k.add('ashlar', box(w + 0.1, 0.18, d + 0.1, 1), atM(O, 0, f0, 0));
      return k;
    }
    quoins(k, O, w, d, 0.45, H - 0.55);
    k.add('ashlar', box(w + 0.14, 0.18, d + 0.14, TILE_M.stone), atM(O, 0, f0, 0));
    const doorX = bays === 2 ? -1.6 : 0;
    for (const x of xs) {
      if (x === doorX) doorF(k, O, x, d / 2, 0, { stone: true, arch: true, w: 1.3, h: 2.5 });
      else windowF(k, O, x, 1.6, d / 2 + 0.03, 0, { stone: true, w: 0.9, h: 1.3 });
      windowF(k, O, x, f0 + 1.45, d / 2 + 0.03, 0, { stone: true, w: 0.9, h: 1.4, flowers: (seed + x) % 2 === 0 });
      windowF(k, O, x, f0 + 1.45, -d / 2 - 0.03, Math.PI, { stone: true, w: 0.9, h: 1.3 });
    }
    for (const s of [1, -1]) windowF(k, O, (s * w) / 2 + s * 0.03, f0 + 1.45, 0, (s * Math.PI) / 2, { stone: true, w: 0.8, h: 1.2 });
    chimney(k, O, w * 0.28, -d * 0.18, H + 1.0, H + 3.4);
    return k;
  };
  return { w, d, hi: mk(false), lo: mk(true) };
}

/** sobrado estreito de 3 pavimentos com sacadas de ferro (Lisboa/Porto) */
function sobrado(wall: BMatKey): Arch {
  const w = 6.2, d = 8, f = [3.4, 3.1, 3.0], H = f[0] + f[1] + f[2];
  const mk = (lo: boolean) => {
    const k = new Kit(), O = new THREE.Matrix4();
    footing(k, O, w, d);
    k.add(wall, box(w, H, d, TILE_M.plaster), atM(O, 0, H / 2, 0));
    roof(k, O, w, d, H + 0.2, 2.4, 0.55);
    const xs = [-1.4, 1.4];
    if (lo) {
      for (const x of xs) for (const y of [f[0] + 1.3, f[0] + f[1] + 1.3]) k.add('dark', box(0.9, 1.8, 0.05, 1), atM(O, x, y, d / 2 + 0.03));
      k.add('ashlar', box(w - 0.6, 0.16, 0.7, 1), atM(O, 0, f[0] + 0.05, d / 2 + 0.35));
      return k;
    }
    // térreo de cantaria (loja) com arcos
    k.add('ashlar', box(w + 0.06, f[0], d + 0.06, TILE_M.stone), atM(O, 0, f[0] / 2, 0));
    archOpening(k, O, -1.4, 0, d / 2 + 0.04, 0, 1.5, 2.7);
    doorF(k, O, 1.4, d / 2 + 0.03, 0, { stone: true, arch: true, w: 1.1, h: 2.4 });
    quoins(k, O, w, d, f[0], H - f[0] - 0.1);
    cornice(k, O, w, d, f[0] - 0.1, 0.14);
    cornice(k, O, w, d, H - 0.25, 0.22);
    balcony(k, O, 0, f[0] + 0.05, d / 2, 0, w - 0.6);
    for (const x of xs) {
      windowF(k, O, x, f[0] + 1.3, d / 2 + 0.03, 0, { stone: true, w: 0.95, h: 2.1 });
      windowF(k, O, x, f[0] + f[1] + 1.3, d / 2 + 0.03, 0, { stone: true, w: 0.9, h: 1.5, flowers: x > 0 });
      windowF(k, O, x, f[0] + f[1] + 1.3, -d / 2 - 0.03, Math.PI, { stone: true, w: 0.9, h: 1.4 });
    }
    chimney(k, O, -w * 0.25, -d * 0.25, H + 1.0, H + 3.2);
    return k;
  };
  return { w, d, hi: mk(false), lo: mk(true) };
}

/** palafita de tábuas sobre estacas, com varanda de frente para a água */
function palafita(): Arch {
  const w = 6, d = 5;
  const mk = (lo: boolean) => {
    const k = new Kit(), O = new THREE.Matrix4();
    for (const x of [-w / 2 - 0.3, 0, w / 2 + 0.3]) for (const z of [-d / 2, 0, d / 2, d / 2 + 1.4]) k.add('timber', tube(0.13, 0.11, 4.2, 6, 1), atM(O, x, -2.1, z));
    k.add('wood', box(w + 1.0, 0.2, d + 1.8, TILE_M.wood), atM(O, 0, 0, 0.6));
    k.add('wood', box(w, 2.7, d, TILE_M.wood), atM(O, 0, 1.45, 0));
    gable(k, O, w, d, 2.8, 1.8, 'tile', 'wood', 0.55);
    if (lo) {
      k.add('dark', box(1.0, 2.0, 0.05, 1), atM(O, 0, 1.1, d / 2 + 0.03));
      return k;
    }
    for (let x = -w / 2 + 0.25; x < w / 2; x += 0.55) for (const s of [1, -1]) k.add('timber', box(0.08, 2.7, 0.06, 1), atM(O, x, 1.45, s * (d / 2 + 0.03)));
    doorF(k, O, 0, d / 2 + 0.05, 0, { w: 1.0, h: 2.0, y: 0.1, canopy: null });
    windowF(k, O, -1.9, 1.6, d / 2 + 0.05, 0, { w: 0.7, h: 0.8 });
    windowF(k, O, 1.9, 1.6, d / 2 + 0.05, 0, { w: 0.7, h: 0.8, flowers: true });
    // guarda-corpo da varanda
    k.add('timber', box(w + 0.9, 0.08, 0.08, 1), atM(O, 0, 1.0, d / 2 + 1.42));
    for (let x = -w / 2 - 0.4; x <= w / 2 + 0.45; x += 0.6) k.add('timber', box(0.07, 0.95, 0.07, 1), atM(O, x, 0.55, d / 2 + 1.42));
    return k;
  };
  return { w, d, hi: mk(false), lo: mk(true) };
}

/** galpão do estaleiro: esteios de madeira, meia parede de tábuas, telha */
function galpao(): Arch {
  const w = 12, d = 8, h = 4.6;
  const mk = (lo: boolean) => {
    const k = new Kit(), O = new THREE.Matrix4();
    k.add('ashlar', box(w + 0.4, 0.35, d + 0.4, TILE_M.stone), atM(O, 0, 0.0, 0));
    for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 4) for (const s of [1, -1]) k.add('timber', box(0.3, h, 0.3, 1), atM(O, x, h / 2, (s * d) / 2));
    k.add('wood', box(w, h * 0.55, 0.12, TILE_M.wood), atM(O, 0, h * 0.28, -d / 2));
    k.add('timber', box(w + 0.3, 0.3, 0.3, 1), atM(O, 0, h, d / 2));
    k.add('timber', box(w + 0.3, 0.3, 0.3, 1), atM(O, 0, h, -d / 2));
    gable(k, O, w, d, h + 0.15, 2.2, 'tile', 'wood', 0.6);
    if (!lo) {
      k.crate(-3, 1.5, 0.8, 0.2);
      k.crate(-2.1, 2.4, 0.7, 0.2, 0.4);
      k.barrel(3.4, -1.5, 0.2);
      k.barrel(4.1, -0.8, 0.2);
      for (let i = 0; i < 6; i++) k.add('wood', box(0.3, 0.25, 7, TILE_M.wood), atM(O, -0.8 + (i % 3) * 0.32, 0.3 + Math.floor(i / 3) * 0.26, 0, Math.PI / 2));
    }
    return k;
  };
  return { w, d, hi: mk(false), lo: mk(true) };
}

// ====================================================================== marcos (medidas exatas)
/** torre ameada de calcário com guaritas nas quinas (Torre de Belém) */
function towerBelem(k: Kit, O: THREE.Matrix4, w: number, h: number) {
  k.add('stone', box(w + 0.6, 3, w + 0.6, TILE_M.stone), atM(O, 0, -1.2, 0));
  k.add('ashlar', box(w, h, w, TILE_M.stone), atM(O, 0, h / 2, 0));
  for (const y of [h * 0.35, h * 0.68]) cornice(k, O, w, w, y, 0.16);
  battlements(k, O, w, w, h);
  for (const sx of [1, -1]) for (const sz of [1, -1]) garita(k, O, (sx * w) / 2, h - 0.2, (sz * w) / 2, 0.55 * Math.min(1.5, w / 6), 1.7);
  // janelas geminadas e a varanda (loggia) da frente
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
    for (const y of [h * 0.22, h * 0.52, h * 0.82]) {
      const B = atM(O, 0, 0, 0, r);
      archOpening(k, B, -0.45, y, w / 2 + 0.02, 0, 0.7, 1.6);
      archOpening(k, B, 0.45, y, w / 2 + 0.02, 0, 0.7, 1.6);
    }
  balcony(k, O, 0, h * 0.5 - 0.15, w / 2, 0, Math.min(w - 1, 4));
  crest(k, O, 0, h * 0.68 + 1.2, w / 2 + 0.06, 0, BORDEAUX, 1.2);
}

/** campanário (Coimbra): fuste de cal com cunhais, relógio, sineira em arcos, balaustrada e cúpula */
function bellTower(k: Kit, O: THREE.Matrix4, w: number, h: number) {
  const hs = h * 0.74;
  k.add('stone', box(w + 0.6, 3, w + 0.6, TILE_M.stone), atM(O, 0, -1.2, 0));
  k.add('lime', box(w, hs, w, TILE_M.plaster), atM(O, 0, hs / 2, 0));
  quoins(k, O, w, w, 0.4, hs - 0.4);
  for (const y of [hs * 0.33, hs * 0.66]) cornice(k, O, w, w, y, 0.14);
  cornice(k, O, w, w, hs - 0.2, 0.25);
  // relógio na frente e atrás
  for (const r of [0, Math.PI]) {
    const B = atM(O, 0, hs * 0.83, 0, r);
    addColored(k, new THREE.CylinderGeometry(1.15, 1.15, 0.12, 24).rotateX(Math.PI / 2), mat4(0, 0, w / 2 + 0.06).premultiply(B), WHITE);
    k.add('ashlar', new THREE.TorusGeometry(1.2, 0.1, 4, 24), mat4(0, 0, w / 2 + 0.1).premultiply(B));
    k.add('iron', box(0.08, 0.8, 0.04, 1), mat4(0, 0.36, w / 2 + 0.14).premultiply(B));
    k.add('iron', box(0.55, 0.08, 0.04, 1), mat4(0.24, 0, w / 2 + 0.15).premultiply(B));
    windowF(k, B, 0, -hs * 0.3, w / 2 + 0.03, 0, { stone: true, w: 0.8, h: 1.6, arch: true });
  }
  // sineira: pilares de quina e um arco por face
  const wb = w - 0.6, hb = h - hs - 1.6;
  k.add('dark', box(wb - 0.6, hb, wb - 0.6, 1), atM(O, 0, hs + hb / 2, 0));
  for (const sx of [1, -1]) for (const sz of [1, -1]) k.add('ashlar', box(1.0, hb, 1.0, TILE_M.stone), atM(O, (sx * (wb - 1)) / 2, hs + hb / 2, (sz * (wb - 1)) / 2));
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) archOpening(k, atM(O, 0, 0, 0, r), 0, hs, wb / 2 - 0.25, 0, wb - 2.2, hb - 0.1);
  cornice(k, O, wb, wb, hs + hb, 0.22);
  // balaustrada e cúpula com lanternim
  const yb = hs + hb + 0.45;
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const B = atM(O, 0, yb, 0, r);
    k.add('ashlar', box(wb + 0.3, 0.12, 0.2, 1), mat4(0, 0.75, wb / 2).premultiply(B));
    for (let x = -wb / 2 + 0.2; x <= wb / 2 - 0.1; x += 0.32) k.add('ashlar', tube(0.07, 0.1, 0.7, 6, 1), mat4(x, 0.35, wb / 2).premultiply(B));
  }
  k.add('ashlar', tube(1.5, 1.5, 0.8, 12, TILE_M.stone), atM(O, 0, yb + 0.4, 0));
  k.add('lime', new THREE.SphereGeometry(1.55, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), atM(O, 0, yb + 0.8, 0));
  k.add('ashlar', tube(0.35, 0.35, 0.8, 8, 1), atM(O, 0, yb + 2.7, 0));
  finials(k, O, [0], yb + 2.9);
}

/** palácio ocre (Mafra/Coimbra): pilastras e molduras de calcário, portal com frontão e brasão */
function palace(k: Kit, O: THREE.Matrix4, w: number, d: number, h: number, crown: boolean) {
  const floors = h > 10 ? 3 : 2, fh = h / floors;
  k.add('stone', box(w + 0.6, 3, d + 0.6, TILE_M.stone), atM(O, 0, -1.2, 0));
  k.add('ashlar', box(w + 0.4, 0.7, d + 0.4, TILE_M.stone), atM(O, 0, 0.35, 0));
  k.add('ochre', box(w, h, d, TILE_M.plaster), atM(O, 0, h / 2, 0));
  for (let f = 1; f < floors; f++) cornice(k, O, w, d, fh * f - 0.1, 0.12);
  cornice(k, O, w, d, h - 0.2, 0.3);
  roof(k, O, w, d, h + 0.35, Math.min(5, d * 0.32), 0.6);
  const bays = Math.max(3, Math.round(w / 3.4)), sp = w / bays;
  for (let i = 0; i <= bays; i++) for (const s of [1, -1]) pilaster(k, O, -w / 2 + i * sp, (s * d) / 2 + s * 0.02, 0.7, h - 0.9, s > 0 ? 0 : Math.PI, 0.5);
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + (i + 0.5) * sp, center = i === Math.floor(bays / 2);
    for (let f = 0; f < floors; f++) {
      const y = f * fh + fh * 0.5 + (f === 0 ? 0.3 : 0);
      if (f === 0 && center) continue;
      windowF(k, O, x, y, d / 2 + 0.03, 0, { stone: true, w: 1.1, h: fh * 0.45, arch: f === floors - 1 });
      windowF(k, O, x, y, -d / 2 - 0.03, Math.PI, { stone: true, w: 1.1, h: fh * 0.45 });
    }
  }
  // portal: arco, colunas, frontão triangular, brasão do falcão (bordô) e sacada sobre o portal
  doorF(k, O, 0, d / 2 + 0.03, 0, { stone: true, arch: true, w: 2.2, h: 3.4, canopy: null });
  for (const s of [1, -1]) k.add('ashlar', tube(0.24, 0.28, fh * 0.92, 10, 1), atM(O, s * 1.9, fh * 0.46 + 0.7, d / 2 + 0.35));
  const tri = new THREE.Shape();
  tri.moveTo(-2.6, 0);
  tri.lineTo(2.6, 0);
  tri.lineTo(0, 1.4);
  tri.closePath();
  k.add('ashlar', new THREE.ExtrudeGeometry(tri, { depth: 0.4, bevelEnabled: false }), atM(O, 0, h - 0.1, d / 2 - 0.1));
  crest(k, O, 0, fh + fh * 0.5, d / 2 + 0.12, 0, BORDEAUX, 1.3);
  balcony(k, O, 0, fh + 0.05, d / 2, 0, 3.4);
  if (crown) finials(k, O, [-w / 2 + 0.4, w / 2 - 0.4], h + 0.2, d / 2);
  for (const sx of [1, -1]) chimney(k, O, sx * w * 0.3, -d * 0.15, h + 1.6, h + 4.2);
}

/** armazém do porto: pedra com cunhais, portões em arco, telha */
function warehouse(k: Kit, O: THREE.Matrix4, w: number, d: number, h: number) {
  k.add('stone', box(w + 0.4, 3, d + 0.4, TILE_M.stone), atM(O, 0, -1.2, 0));
  k.add('stone', box(w, h, d, TILE_M.stone), atM(O, 0, h / 2, 0));
  quoins(k, O, w, d, 0.3, h - 0.4);
  cornice(k, O, w, d, h - 0.2, 0.18);
  roof(k, O, w, d, h + 0.2, Math.min(3.4, d * 0.36), 0.55);
  const n = Math.max(2, Math.round(w / 5));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    archOpening(k, O, x, 0, d / 2 + 0.03, 0, 2.6, Math.min(4, h - 1));
    windowF(k, O, x, h - 1.0, -d / 2 - 0.03, Math.PI, { stone: true, w: 0.7, h: 0.6 });
  }
}

/** muralha de calcário com ameias e caminho de ronda */
function wall(k: Kit, O: THREE.Matrix4, w: number, d: number, h: number) {
  k.add('stone', box(w, h + 2.4, d, TILE_M.stone), atM(O, 0, (h - 2.4) / 2, 0));
  k.add('ashlar', box(w + 0.1, 0.4, d + 0.3, TILE_M.stone), atM(O, 0, 0.2, 0));
  battlements(k, O, w, d, h, 'ashlar', [1, -1], false);
}

// ====================================================================== pontes de madeira lavrada
/**
 * Ponte de madeira em arco: duas vigas curvas laterais (lanços), tabuado transversal, guarda-corpo
 * com pilaretes de topo torneado e treliça em X, pilares de estacas com contraventamento junto às
 * margens (o meio do vão fica livre para os barcos) e lanternas nos pilaretes das cabeceiras.
 * A ponte monumental da cidadela é de cantaria: arcos plenos, talha-mares e balaustrada.
 */
function woodBridge(k: Kit, w: WorldMap, b: Bridge) {
  const dx = b.bx - b.ax, dz = b.bz - b.az, L = Math.hypot(dx, dz);
  const O = mat4(b.ax, 0, b.az, Math.atan2(dx, dz));
  const deck = (z: number) => {
    const t = Math.max(0, Math.min(1, z / L));
    return b.ha + (b.hb - b.ha) * t + bridgeCamber(b, t);
  };
  const ang = (z: number) => -Math.atan((deck(z + 0.3) - deck(z - 0.3)) / 0.6);
  const hw = b.hw + 0.1, plank = 0.08;
  // tabuado
  for (let z = -0.6, i = 0; z < L + 0.6; i++, z += 0.3) k.add('wood', box(hw * 2 + 0.3, plank, 0.28, TILE_M.wood), atM(O, 0, deck(z) - plank / 2, z + 0.15, 0, ang(z)));
  // vigas laterais (lanços de 1,5 m) e frechal em arco por baixo
  const n = Math.max(3, Math.ceil((L + 1.2) / 1.5));
  for (let i = 0; i < n; i++) {
    const z0 = -0.6 + ((L + 1.2) * i) / n, z1 = -0.6 + ((L + 1.2) * (i + 1)) / n, zc = (z0 + z1) / 2;
    const len = Math.hypot(z1 - z0, deck(z1) - deck(z0)) + 0.06;
    const arch = Math.sin(Math.PI * Math.max(0, Math.min(1, zc / L))) * Math.min(0.9, L * 0.03);
    for (const s of [1, -1]) {
      k.add('timber', box(0.22, 0.42, len, 1), atM(O, s * (hw + 0.05), deck(zc) - plank - 0.21, zc, 0, ang(zc)));
      if (L > 10) k.add('timber', box(0.18, 0.2, len, 1), atM(O, s * (hw - 0.1), deck(zc) - plank - 0.62 - (Math.min(0.9, L * 0.03) - arch), zc, 0, ang(zc)));
    }
  }
  // guarda-corpo: pilaretes a cada ~1,6 m, corrimão, treliça em X
  const np = Math.max(2, Math.round(L / 1.6));
  for (const s of [1, -1]) {
    for (let i = 0; i <= np; i++) {
      const z = (i * L) / np, end = i === 0 || i === np;
      const ph = end ? 1.45 : 1.05;
      k.add('timber', box(end ? 0.24 : 0.15, ph, end ? 0.24 : 0.15, 1), atM(O, s * (hw + 0.06), deck(z) + ph / 2, z));
      k.add('timber', box(end ? 0.3 : 0.2, 0.06, end ? 0.3 : 0.2, 1), atM(O, s * (hw + 0.06), deck(z) + ph + 0.03, z));
      k.add('wood', new THREE.SphereGeometry(end ? 0.14 : 0.09, 8, 5), atM(O, s * (hw + 0.06), deck(z) + ph + 0.12, z));
      if (end) {
        // lanterna de ferro no pilarete da cabeceira
        k.add('iron', box(0.05, 0.5, 0.05, 1), atM(O, s * (hw + 0.06), deck(z) + ph + 0.45, z));
        k.add('glow', box(0.2, 0.26, 0.2, 1), atM(O, s * (hw + 0.06), deck(z) + ph + 0.82, z));
        k.add('iron', new THREE.ConeGeometry(0.2, 0.2, 4).rotateY(Math.PI / 4), atM(O, s * (hw + 0.06), deck(z) + ph + 1.05, z));
      }
      if (i < np) {
        const z1 = ((i + 1) * L) / np, zm = (z + z1) / 2, seg = z1 - z;
        const dyz = deck(z1) - deck(z);
        k.add('wood', box(0.1, 0.09, Math.hypot(seg, dyz) + 0.05, 1), atM(O, s * (hw + 0.06), deck(zm) + 1.02, zm, 0, -Math.atan2(dyz, seg)));
        k.add('wood', box(0.07, 0.07, Math.hypot(seg, dyz), 1), atM(O, s * (hw + 0.06), deck(zm) + 0.2, zm, 0, -Math.atan2(dyz, seg)));
        const diag = Math.hypot(seg, 0.78);
        for (const t of [1, -1]) k.add('wood', box(0.05, 0.07, diag, 1), atM(O, s * (hw + 0.06), deck(zm) + 0.61, zm, 0, t * Math.atan2(0.78, seg) - Math.atan2(dyz, seg)));
      }
    }
  }
  // pilares de estacas junto às margens (vão central livre)
  if (L > 12)
    for (const t of [0.2, 0.8]) {
      const z = L * t;
      const [wx, wz] = [b.ax + (dx * z) / L, b.az + (dz * z) / L];
      const bed = Math.min(w.heightAt(wx, wz), -0.4) - 0.5, top = deck(z) - plank - 0.42;
      for (const s of [1, -0.33, 0.33, -1]) k.add('timber', tube(0.15, 0.13, top - bed, 7, 1), atM(O, s * hw, (top + bed) / 2, z));
      k.add('timber', box(hw * 2 + 0.6, 0.22, 0.26, 1), atM(O, 0, top - 0.11, z));
      const h = Math.min(2.2, top - bed - 0.6);
      for (const s of [1, -1]) k.add('timber', box(0.1, 0.12, Math.hypot(hw * 2, h), 1), atM(O, 0, top - 0.3 - h / 2, z + 0.02, Math.PI / 2, 0, s * Math.atan2(h, hw * 2)));
    }
}

function stoneBridge(k: Kit, w: WorldMap, b: Bridge) {
  const dx = b.bx - b.ax, dz = b.bz - b.az, L = Math.hypot(dx, dz);
  const O = mat4(b.ax, 0, b.az, Math.atan2(dx, dz));
  const deck = (z: number) => {
    const t = Math.max(0, Math.min(1, z / L));
    return b.ha + (b.hb - b.ha) * t + bridgeCamber(b, t);
  };
  const hw = b.hw + 0.25;
  const n = Math.max(4, Math.ceil(L / 2));
  for (let i = 0; i < n; i++) {
    const z0 = (L * i) / n, z1 = (L * (i + 1)) / n, zc = (z0 + z1) / 2, dy = deck(z1) - deck(z0);
    const a = -Math.atan2(dy, z1 - z0), len = Math.hypot(z1 - z0, dy) + 0.05;
    k.add('ashlar', box(hw * 2 + 0.6, 0.9, len, TILE_M.stone), atM(O, 0, deck(zc) - 0.45, zc, 0, a));
    for (const s of [1, -1]) {
      k.add('ashlar', box(0.4, 0.14, len, 1), atM(O, s * (hw + 0.1), deck(zc) + 1.0, zc, 0, a));
      k.add('ashlar', box(0.5, 0.18, len, 1), atM(O, s * (hw + 0.1), deck(zc) + 0.09, zc, 0, a));
      for (let z = z0 + 0.2; z < z1; z += 0.34) k.add('ashlar', tube(0.07, 0.11, 0.8, 6, 1), atM(O, s * (hw + 0.1), deck(z) + 0.55, z));
    }
  }
  // pegões com talha-mares e arcos plenos (aduelas) entre eles
  const piers = Math.max(2, Math.round(L / 11));
  for (let i = 1; i < piers; i++) {
    const z = (L * i) / piers, [wx, wz] = [b.ax + (dx * z) / L, b.az + (dz * z) / L];
    const bed = Math.min(w.heightAt(wx, wz), -0.5) - 0.6, top = deck(z) - 0.9;
    k.add('stone', box(hw * 2 + 1.4, top - bed, 1.8, TILE_M.stone), atM(O, 0, (top + bed) / 2, z));
    for (const s of [1, -1]) k.add('stone', new THREE.CylinderGeometry(0.01, 1.3, top - bed, 3).rotateY(s > 0 ? 0 : Math.PI), atM(O, s * (hw + 1.2), (top + bed) / 2, z));
  }
  for (let i = 0; i < piers; i++) {
    const z0 = (L * i) / piers, z1 = (L * (i + 1)) / piers, zc = (z0 + z1) / 2, span = z1 - z0 - 1.6;
    for (const s of [1, -1]) k.add('ashlar', new THREE.TorusGeometry(span / 2, 0.35, 4, 14, Math.PI).rotateY(Math.PI / 2), atM(O, s * (hw + 0.45), deck(zc) - 0.9 - span / 2, zc));
  }
}

// ====================================================================== montagem
export class RealmArchitecture {
  readonly group = new THREE.Group();
  readonly layers: InstancedLayer[] = [];
  private mats: ReturnType<typeof makeBuildingMaterials>;

  constructor(
    private world: WorldMap,
    private grid: ChunkGrid,
    tex: CastleTextures,
  ) {
    this.group.name = 'reino-do-falcao.arquitetura';
    // sem corte de obra (tudo pronto) e sem sujeira de base fixa (as instâncias estão em alturas diversas)
    this.mats = makeBuildingMaterials(tex, { value: 1e9 }, -1e9);
  }

  build(boxes: RealmBox[]) {
    const W = this.world;
    // ---- casario instanciado
    const arch: Record<string, Arch> = {
      casa2: casa(2, 'lime', 1),
      casa3: casa(3, 'lime', 2),
      casa2o: casa(2, 'ochre', 3),
      sobrado: sobrado('lime'),
      sobradoO: sobrado('ochre'),
      palafita: palafita(),
      galpao: galpao(),
    };
    const lists: Record<string, THREE.Matrix4[]> = {};
    for (const k of Object.keys(arch)) lists[k] = [];
    const land = new Kit();
    const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const b of boxes) {
      const hv = hash(b.x, b.z);
      if (b.kind === 'casa' || b.kind === 'sobrado' || b.kind === 'palafita' || b.kind === 'galpao') {
        // fachada voltada para a rua (ou para a água): a planta gira 90° e troca largura/fundo
        let yaw = b.yaw, w = b.w, d = b.d;
        const front = (a: number) => {
          let v = 0;
          for (const r of [4, 7, 10]) {
            const x = b.x + Math.sin(a) * (d / 2 + r), z = b.z + Math.cos(a) * (d / 2 + r);
            v += W.path.sample(x, z) * 2 + (W.waterDepth(x, z) > 0.2 ? 0.6 : 0) - (W.heightAt(x, z) - W.heightAt(b.x, b.z)) * 0.05;
          }
          return v;
        };
        if (b.kind !== 'galpao') {
          const cands = [b.yaw, b.yaw + Math.PI, b.yaw + Math.PI / 2, b.yaw - Math.PI / 2];
          let best = -1e9;
          for (const a of cands) {
            const side = Math.abs(Math.sin(a - b.yaw)) > 0.5;
            const dd = side ? b.w : b.d;
            const v = front(a) - (dd > b.d + 0.01 ? 0 : 0);
            if (v > best + 1e-6) {
              best = v;
              yaw = a;
              w = side ? b.d : b.w;
              d = side ? b.w : b.d;
            }
          }
        }
        const key =
          b.kind === 'palafita' ? 'palafita' : b.kind === 'galpao' ? 'galpao' : b.kind === 'sobrado' ? (hv < 0.3 ? 'sobradoO' : 'sobrado') : w > 8.6 ? 'casa3' : hv < 0.18 ? 'casa2o' : 'casa2';
        const A = arch[key];
        const sx = Math.min(1.25, Math.max(0.8, w / A.w)), sz = Math.min(1.25, Math.max(0.8, d / A.d));
        q.setFromAxisAngle(_Y, yaw);
        p.set(b.x, b.y, b.z);
        s.set(sx, (sx + sz) / 2, sz);
        lists[key].push(new THREE.Matrix4().compose(p, q, s));
        continue;
      }
      const O = mat4(b.x, b.y, b.z, b.yaw);
      switch (b.kind) {
        case 'farol':
          towerBelem(land, O, b.w, b.h);
          break;
        case 'torre':
          towerBelem(land, O, b.w, b.h);
          break;
        case 'campanario':
          bellTower(land, O, b.w, b.h);
          break;
        case 'palacio':
          palace(land, O, b.w, b.d, b.h, true);
          break;
        case 'alfandega':
          palace(land, O, b.w, b.d, b.h, false);
          break;
        case 'armazem':
          warehouse(land, O, b.w, b.d, b.h);
          break;
        case 'muralha':
          wall(land, O, b.w, b.d, b.h);
          break;
      }
    }
    for (const br of W.bridges) {
      const def = REALM.bridges.find((r) => Math.hypot(r.a[0] - br.ax, r.a[1] - br.az) < 0.5);
      if (def?.kind === 'monumental') stoneBridge(land, W, br);
      else woodBridge(land, W, br);
    }
    const lg = land.build(this.mats, true);
    this.group.add(lg);
    // ---- camadas instanciadas (2 LODs; o distante só projeta sombra do volume)
    for (const [key, A] of Object.entries(arch)) {
      const list = lists[key];
      if (!list.length) continue;
      const parts = (kit: Kit) =>
        kit.build(this.mats, true).children.map((m) => ({ geometry: (m as THREE.Mesh).geometry, material: (m as THREE.Mesh).material as THREE.Material }));
      const layer = new InstancedLayer(
        'rf.' + key,
        [
          { parts: parts(A.hi), maxDistance: 150 },
          { parts: parts(A.lo), maxDistance: 2400 },
        ],
        this.grid,
        { castShadow: true, receiveShadow: true, shadowLods: 1 },
      );
      for (const m of list) layer.add(m);
      layer.finalize();
      this.layers.push(layer);
      this.group.add(layer.group);
    }
  }
}

function hash(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
