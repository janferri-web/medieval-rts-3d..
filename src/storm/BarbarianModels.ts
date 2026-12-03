import * as THREE from 'three';
import { box, tube, gableRoof, gableWall, coneRoof } from '../buildings/GeoKit';
import { Kit, addColored } from '../buildings/BuildingModels';
import type { TribeBuildingId } from '../world/MapConfig';
import { RNG } from '../utils/random';

/**
 * Arquitetura da tribo de Tharok: madeira bruta (troncos roliços), pedra seca, couro e peles.
 * Nada de reboco nem telha — colmo grosso, empenas com tábuas cruzadas em chifre, troféus,
 * escudos redondos pintados e couros secando. Mesmo kit/materiais dos edifícios do reino
 * (≈ 6 malhas por edifício, cor por vértice nas peles e pinturas).
 */

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(s, s, s));
const at = (base: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => M(x, y, z, ry, rx, rz).premultiply(base);

/** cores das peles, couros e pinturas tribais */
export const TRIBE_COLORS = {
  fur: [new THREE.Color('#5b4634'), new THREE.Color('#3d3026'), new THREE.Color('#7a6650'), new THREE.Color('#8d8479'), new THREE.Color('#2e2924')],
  hide: new THREE.Color('#9a7754'),
  hideDark: new THREE.Color('#6b4e35'),
  paintRed: new THREE.Color('#7e2f22'),
  paintBlue: new THREE.Color('#2d4a66'),
  bone: new THREE.Color('#d8cfb8'),
  soot: new THREE.Color('#1c1a18'),
  soil: new THREE.Color('#4a3828'),
  soilDark: new THREE.Color('#382a1f'),
  barley: new THREE.Color('#8f9a4a'),
};

/** tronco roliço deitado ao longo de x local (comprimento L, raio r) */
function log(k: Kit, m: THREE.Matrix4, L: number, r: number, mat: 'timber' | 'wood' = 'timber') {
  k.add(mat, tube(r, r * 0.92, L, 7, 2, false).rotateZ(Math.PI / 2), m);
}
/** poste vertical roliço */
function post(k: Kit, m: THREE.Matrix4, h: number, r: number) {
  k.add('timber', tube(r * 1.08, r, h, 7, 2, false), m);
}

/** parede de troncos horizontais (ao longo de x local) com pontas cruzadas nas quinas */
function logWall(k: Kit, base: THREE.Matrix4, x: number, z: number, ry: number, L: number, h: number, r: number, rng: RNG, gap?: { x: number; w: number; h: number }) {
  const n = Math.max(2, Math.round(h / (r * 1.8)));
  for (let i = 0; i < n; i++) {
    const y = r + i * r * 1.8;
    const rr = r * (0.9 + rng.next() * 0.2);
    if (gap && y < gap.h) {
      // vão de porta: dois troncos, um de cada lado
      const l0 = L / 2 + gap.x - gap.w / 2, l1 = L / 2 - gap.x - gap.w / 2;
      if (l0 > 0.2) log(k, at(base, x + Math.cos(ry) * (-L / 2 + l0 / 2), y, z - Math.sin(ry) * (-L / 2 + l0 / 2), ry), l0, rr);
      if (l1 > 0.2) log(k, at(base, x + Math.cos(ry) * (L / 2 - l1 / 2), y, z - Math.sin(ry) * (L / 2 - l1 / 2), ry), l1, rr);
      continue;
    }
    // pontas passam um pouco das quinas (encaixe em sela)
    log(k, at(base, x, y, z, ry), L + 0.5 + rng.next() * 0.25, rr);
  }
}

/** escudo redondo de tábuas pintadas com umbo de ferro */
function roundShield(k: Kit, m: THREE.Matrix4, r: number, color: THREE.Color, pattern: number) {
  addColored(k, new THREE.CylinderGeometry(r, r, 0.05, 16).rotateX(Math.PI / 2), m, (p) => {
    const d = Math.hypot(p.x, p.y);
    if (d > r - 0.05) return TRIBE_COLORS.hideDark;
    const a = Math.atan2(p.y, p.x);
    const band = pattern === 0 ? Math.floor(((a + Math.PI) / (Math.PI * 2)) * 4) % 2 : pattern === 1 ? (Math.abs(p.x) < r * 0.18 ? 1 : 0) : Math.floor(d / (r * 0.3)) % 2;
    return band ? color : TRIBE_COLORS.hide;
  });
  k.add('iron', new THREE.SphereGeometry(r * 0.22, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), new THREE.Matrix4().multiplyMatrices(m, M(0, 0, 0.02)));
}

/** pele esticada (couro ou pelagem) numa moldura, ou pendurada */
function pelt(k: Kit, m: THREE.Matrix4, w: number, h: number, color: THREE.Color, rng: RNG) {
  const g = new THREE.PlaneGeometry(w, h, 4, 5);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    // contorno irregular de pele (patas e pescoço)
    const edge = Math.abs(x) / (w / 2);
    p.setX(i, x * (1 - 0.18 * Math.sin((y / h + 0.5) * Math.PI * 3) * edge));
    p.setZ(i, (rng.next() - 0.5) * 0.04 + Math.sin(x * 3) * 0.03);
  }
  g.computeVertexNormals();
  const c2 = color.clone().multiplyScalar(0.72);
  addColored(k, g, m, (pp) => (Math.abs(pp.x) > w * 0.36 ? c2 : color));
}

/** colmo grosso: telhado de duas águas + camada inferior desfiada nas beiradas */
function heavyThatch(k: Kit, base: THREE.Matrix4, w: number, d: number, y: number, h: number, over: number) {
  k.add('thatch', gableRoof(w, d, h, over, 2), at(base, 0, y, 0));
  k.add('thatch', gableRoof(w + 0.1, d + 0.05, h, over + 0.18, 2), at(base, 0, y - 0.22, 0));
  // cumeeira de pele/turfa amarrada
  k.add('wood', tube(0.22, 0.22, w + over * 2 + 0.2, 7, 2, false).rotateZ(Math.PI / 2), at(base, 0, y + h + 0.02, 0));
}

/** empena de tábuas com as pontas cruzadas em "chifres" entalhados (frente ±x) */
function hornedGable(k: Kit, base: THREE.Matrix4, x: number, d: number, y: number, h: number, sx: 1 | -1) {
  k.add('wood', gableWall(d, h, 0.16, 2).rotateY(Math.PI / 2), at(base, x, y, 0));
  const ang = Math.atan2(h, d / 2);
  for (const s of [1, -1]) {
    const L = Math.hypot(d / 2, h) + 1.3;
    // tábua de beirada que cruza no topo e continua para cima, curvando-se como chifre
    k.box('timber', 0.12, 0.3, L, x + sx * 0.12, y + h / 2 + 0.35, s * (-d / 4 + 0.32), 0, s * -ang, 0);
    k.add('timber', new THREE.TorusGeometry(0.38, 0.07, 5, 8, Math.PI * 0.8), at(base, x + sx * 0.12, y + h + 0.95, s * 0.48, Math.PI / 2, 0, s > 0 ? -0.2 : Math.PI + 0.2));
  }
}

/** crânio de chifres (troféu) sobre porta/estaca */
function skull(k: Kit, m: THREE.Matrix4) {
  addColored(k, new THREE.SphereGeometry(0.17, 8, 6).scale(1, 0.85, 1.35), m, TRIBE_COLORS.bone);
  for (const s of [1, -1]) {
    const g = new THREE.TorusGeometry(0.28, 0.045, 5, 9, Math.PI * 0.75);
    addColored(k, g, new THREE.Matrix4().multiplyMatrices(m, M(s * 0.12, 0.12, 0, 0, 0, s > 0 ? 0 : Math.PI)), TRIBE_COLORS.bone);
  }
}

/** fogueira com anel de pedras, troncos e brasas */
function firePit(k: Kit, x: number, z: number, r: number, rng: RNG) {
  const n = Math.round(r * 9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const s = 0.22 + rng.next() * 0.1;
    k.add('stone', new THREE.DodecahedronGeometry(s, 0).scale(1.2, 0.7, 1), M(x + Math.cos(a) * r, s * 0.4, z + Math.sin(a) * r, rng.next() * 3));
  }
  k.add('glow', new THREE.CylinderGeometry(r * 0.75, r * 0.85, 0.12, 10), M(x, 0.04, z));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    log(k, M(x + Math.cos(a) * r * 0.35, 0.25, z + Math.sin(a) * r * 0.35, -a, 0, 0.5), r * 1.2, 0.08);
  }
  // espeto de assar com tripé
  for (const s of [1, -1]) {
    k.add('timber', tube(0.04, 0.04, 1.4, 5, 1), M(x + s * (r + 0.1), 0.65, z, 0, 0, s * 0.15));
  }
  k.add('iron', tube(0.02, 0.02, r * 2 + 0.6, 5, 1).rotateZ(Math.PI / 2), M(x, 1.3, z));
}

/** banco de tronco partido */
function logBench(k: Kit, x: number, z: number, ry: number, L: number) {
  log(k, M(x, 0.22, z, ry), L, 0.22, 'wood');
}

/** paliçada baixa: estacas pontudas ao longo de um segmento */
function palisade(k: Kit, x0: number, z0: number, x1: number, z1: number, h: number, rng: RNG) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(L / 0.36));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const hh = h * (0.88 + rng.next() * 0.2);
    const r = 0.12 + rng.next() * 0.04;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    k.add('timber', tube(r, r * 0.95, hh, 6, 2, false), M(x, hh / 2, z, rng.next() * 3));
    k.add('timber', new THREE.ConeGeometry(r * 0.95, 0.4, 6), M(x, hh + 0.2, z));
  }
  const ry = -Math.atan2(z1 - z0, x1 - x0);
  for (const y of [h * 0.35, h * 0.72]) k.box('timber', L, 0.08, 0.08, (x0 + x1) / 2, y, (z0 + z1) / 2 + 0.14, ry);
}

/** cerca de vime/varas (lavouras) */
function wattle(k: Kit, x0: number, z0: number, x1: number, z1: number, rng: RNG) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(L / 1.6));
  const ry = -Math.atan2(z1 - z0, x1 - x0);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    k.add('timber', tube(0.05, 0.04, 1.1, 5, 1), M(x0 + (x1 - x0) * t, 0.55, z0 + (z1 - z0) * t, 0, (rng.next() - 0.5) * 0.1));
  }
  for (const y of [0.35, 0.6, 0.85]) k.box('wood', L, 0.07, 0.05, (x0 + x1) / 2, y, (z0 + z1) / 2, ry, 0, (rng.next() - 0.5) * 0.03);
}

/** varal de couros secando */
function hideRack(k: Kit, x: number, z: number, ry: number, rng: RNG) {
  const B = M(x, 0, z, ry);
  for (const s of [1, -1]) post(k, at(B, s * 1.3, 1.1, 0), 2.2, 0.07);
  log(k, at(B, 0, 2.15, 0), 2.9, 0.05);
  for (let i = 0; i < 3; i++) pelt(k, at(B, -0.85 + i * 0.85, 1.45, 0.02 * i), 0.75, 1.3, TRIBE_COLORS.fur[(i + Math.floor(rng.next() * 5)) % 5], rng);
}

/** boneco de treino de troncos e palha com escudo velho */
function dummy(k: Kit, x: number, z: number, ry: number, rng: RNG) {
  const B = M(x, 0, z, ry);
  post(k, at(B, 0, 1.0, 0), 2.0, 0.1);
  log(k, at(B, 0, 1.45, 0), 1.1, 0.06);
  k.add('straw', new THREE.SphereGeometry(0.3, 8, 6).scale(0.95, 1.45, 0.7), at(B, 0, 1.18, 0));
  k.add('straw', new THREE.SphereGeometry(0.19, 8, 6), at(B, 0, 1.86, 0));
  pelt(k, at(B, 0, 1.25, 0.24), 0.6, 0.6, TRIBE_COLORS.hide, rng);
  roundShield(k, at(B, -0.5, 1.2, 0.2, 0.3), 0.32, TRIBE_COLORS.paintRed, 0);
}

/** cavalete de armas: machados, lanças e escudos redondos */
function weaponRack(k: Kit, x: number, z: number, ry: number) {
  const B = M(x, 0, z, ry);
  for (const s of [1, -1]) post(k, at(B, s * 0.95, 0.75, 0), 1.5, 0.07);
  log(k, at(B, 0, 1.35, 0), 2.0, 0.05);
  log(k, at(B, 0, 0.2, 0.12), 2.0, 0.07);
  for (let i = 0; i < 5; i++) {
    const xx = -0.75 + i * 0.37;
    k.add('timber', tube(0.022, 0.022, 2.2, 5, 1), at(B, xx, 1.15, 0.12, 0, 0.12));
    if (i % 2) k.add('iron', new THREE.ConeGeometry(0.04, 0.26, 5), at(B, xx, 2.32, 0.26, 0, 0.12));
    else k.add('iron', box(0.03, 0.22, 0.26, 1), at(B, xx, 2.08, 0.32, 0, 0.12));
  }
  roundShield(k, at(B, -0.45, 0.78, 0.3, 0, 0.15), 0.36, TRIBE_COLORS.paintBlue, 1);
  roundShield(k, at(B, 0.45, 0.78, 0.3, 0, 0.15), 0.36, TRIBE_COLORS.paintRed, 2);
}

/** pilha de lenha */
function woodpile(k: Kit, x: number, z: number, ry: number, n: number) {
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 4), c = i % 4;
    log(k, M(x, 0.14 + row * 0.25, z, ry).multiply(M(0, 0, -0.45 + c * 0.29 + row * 0.12, Math.PI / 2)), 1.1, 0.13);
  }
}

/** barril/tina de madeira com aros */
function tub(k: Kit, x: number, z: number, r: number, h: number) {
  k.add('wood', tube(r, r * 1.05, h, 10, 1), M(x, h / 2, z));
  k.add('dark', new THREE.CircleGeometry(r * 0.96, 10).rotateX(-Math.PI / 2), M(x, h * 0.88, z));
  for (const y of [0.18, 0.82]) k.add('iron', tube(r * 1.04, r * 1.04, 0.04, 10, 1), M(x, h * y, z));
}

// ====================================================================== edifícios

/** Salão de Tharok: casa longa de troncos sobre embasamento de pedra seca, colmo grosso, empenas em chifre. */
function hall(k: Kit, w: number, d: number, rng: RNG) {
  const B = new THREE.Matrix4();
  const pl = 0.7, wallH = 3.0, roofH = 4.6;
  // embasamento de pedras irregulares
  for (let i = 0; i < 70; i++) {
    const side = i % 4;
    const t = rng.next() - 0.5;
    const s = 0.35 + rng.next() * 0.25;
    const px = side < 2 ? t * w : (side === 2 ? 1 : -1) * w / 2;
    const pz = side < 2 ? (side === 0 ? 1 : -1) * d / 2 : t * d;
    k.add('stone', new THREE.DodecahedronGeometry(s, 0).scale(1.3, 0.75, 1), M(px, s * 0.5, pz, rng.next() * 3));
  }
  k.box('stone', w + 0.3, pl, d + 0.3, 0, pl / 2, 0);
  // paredes de troncos (porta larga na frente +z)
  const W = M(0, pl, 0);
  logWall(k, W, 0, d / 2 - 0.15, 0, w, wallH, 0.2, rng, { x: 0, w: 2.6, h: 2.8 });
  logWall(k, W, 0, -d / 2 + 0.15, 0, w, wallH, 0.2, rng);
  for (const s of [1, -1]) logWall(k, W, s * (w / 2 - 0.15), 0, Math.PI / 2, d, wallH, 0.2, rng);
  // pilares entalhados que sustentam o beiral (alpendre frontal)
  for (const sx of [-1, -0.45, 0.45, 1]) {
    const px = sx * (w / 2 - 0.6);
    post(k, M(px, pl + 1.6, d / 2 + 1.5), 3.2, 0.2);
    for (const y of [0.9, 1.8, 2.7]) k.add('timber', new THREE.TorusGeometry(0.21, 0.035, 4, 10).rotateX(Math.PI / 2), M(px, pl + y, d / 2 + 1.5));
    k.add('stone', new THREE.DodecahedronGeometry(0.36, 0).scale(1.1, 0.6, 1.1), M(px, 0.18, d / 2 + 1.5));
  }
  log(k, M(0, pl + 3.25, d / 2 + 1.5), w + 0.4, 0.18);
  // degraus de pedra até a porta
  for (let i = 0; i < 3; i++) k.box('stone', 3.4 - i * 0.3, 0.24, 0.6, 0, 0.12 + i * 0.22, d / 2 + 1.25 - i * 0.45);
  // porta dupla de tábuas reforçada com ferro
  for (const s of [1, -1]) {
    k.box('wood', 1.22, 2.6, 0.12, s * 0.63, pl + 1.3, d / 2 - 0.2);
    for (const y of [0.5, 1.4, 2.2]) k.box('iron', 1.1, 0.07, 0.04, s * 0.63, pl + y, d / 2 - 0.12);
  }
  k.box('timber', 3.2, 0.36, 0.4, 0, pl + 2.95, d / 2 - 0.05);
  skull(k, M(0, pl + 3.5, d / 2 + 0.2));
  // telhado: colmo pesado que desce baixo, empenas em chifre
  const yR = pl + wallH + 0.1;
  heavyThatch(k, M(0, 0, 0), w + 0.4, d + 0.4, yR, roofH, 1.4);
  for (const s of [1, -1] as const) hornedGable(k, B, s * (w / 2 + 0.05), d + 0.3, yR, roofH, s);
  // alpendre: água do telhado que avança sobre os pilares
  k.add('thatch', gableRoof(w + 0.8, 3.2, 0.55, 0.2, 2).rotateY(0), M(0, pl + 3.35, d / 2 + 1.55, 0, -0.08));
  // fumeiro no telhado (buraco de fumaça com capuz)
  k.box('timber', 1.0, 0.7, 0.9, 1.5, yR + roofH - 0.1, 0);
  k.add('thatch', gableRoof(1.2, 1.1, 0.4, 0.15, 2), M(1.5, yR + roofH + 0.3, 0));
  k.smoke.push(new THREE.Vector3(1.5, yR + roofH + 0.5, 0));
  // escudos pintados ao longo da fachada
  const cols = [TRIBE_COLORS.paintRed, TRIBE_COLORS.paintBlue, TRIBE_COLORS.hide];
  for (let i = 0; i < 6; i++) {
    const px = -w / 2 + 2 + i * ((w - 4) / 5);
    if (Math.abs(px) < 2) continue;
    roundShield(k, M(px, pl + 2.0, d / 2 + 0.12), 0.42, cols[i % 3], i % 3);
  }
  // peles penduradas nas laterais e um estandarte de pele com crânio
  for (const s of [1, -1]) {
    pelt(k, M(s * (w / 2 + 0.12), pl + 1.6, d * 0.18, s * Math.PI / 2), 1.1, 1.6, TRIBE_COLORS.fur[s > 0 ? 0 : 3], rng);
    pelt(k, M(s * (w / 2 + 0.12), pl + 1.6, -d * 0.2, s * Math.PI / 2), 1.0, 1.5, TRIBE_COLORS.fur[s > 0 ? 2 : 1], rng);
  }
  for (const s of [1, -1]) {
    post(k, M(s * 4.2, 3.0, d / 2 + 4.2), 6, 0.1);
    pelt(k, M(s * 4.2, 4.3, d / 2 + 4.28), 0.9, 2.1, TRIBE_COLORS.fur[4], rng);
    skull(k, M(s * 4.2, 6.15, d / 2 + 4.3));
  }
  // lenha e barris
  woodpile(k, -w / 2 - 1.2, -d / 4, Math.PI / 2, 12);
  tub(k, w / 2 + 1.0, d / 2 - 0.6, 0.38, 0.9);
  tub(k, w / 2 + 1.1, d / 2 - 1.5, 0.34, 0.8);
  k.blocks.push([0, 0, w / 2 + 0.4, d / 2 + 0.4]);
  k.points.door = new THREE.Vector3(0, 0, d / 2 + 3.2);
  k.points.drop = new THREE.Vector3(-4.5, 0, d / 2 + 3.6);
  k.points.throne = new THREE.Vector3(0, 0, d / 2 + 5.5);
}

/** Casa de família: troncos baixos, colmo quase até o chão, couros secando. */
function house(k: Kit, w: number, d: number, rng: RNG) {
  const B = new THREE.Matrix4();
  const wallH = 1.9, roofH = 3.0;
  for (let i = 0; i < 26; i++) {
    const s = 0.28 + rng.next() * 0.18, side = i % 4, t = rng.next() - 0.5;
    const px = side < 2 ? t * w : (side === 2 ? 1 : -1) * w / 2;
    const pz = side < 2 ? (side === 0 ? 1 : -1) * d / 2 : t * d;
    k.add('stone', new THREE.DodecahedronGeometry(s, 0).scale(1.3, 0.7, 1), M(px, s * 0.4, pz, rng.next() * 3));
  }
  logWall(k, B, 0, d / 2 - 0.12, 0, w, wallH, 0.17, rng, { x: 0.6, w: 1.1, h: 1.85 });
  logWall(k, B, 0, -d / 2 + 0.12, 0, w, wallH, 0.17, rng);
  for (const s of [1, -1]) logWall(k, B, s * (w / 2 - 0.12), 0, Math.PI / 2, d, wallH, 0.17, rng);
  k.box('wood', 1.0, 1.8, 0.1, 0.6, 0.9, d / 2 - 0.12);
  pelt(k, M(0.6, 1.0, d / 2 + 0.05), 1.15, 1.85, TRIBE_COLORS.fur[Math.floor(rng.next() * 5)], rng);
  heavyThatch(k, M(0, 0, 0), w, d, wallH, roofH, 1.0);
  for (const s of [1, -1] as const) hornedGable(k, B, s * (w / 2), d, wallH, roofH, s);
  k.smoke.push(new THREE.Vector3(-w * 0.2, wallH + roofH + 0.1, 0));
  hideRack(k, -w / 2 - 1.4, d / 2 + 0.6, Math.PI / 2 + 0.3, rng);
  if (rng.next() < 0.6) woodpile(k, w / 2 + 0.8, -d / 4, Math.PI / 2, 8);
  if (rng.next() < 0.6) tub(k, w / 2 + 0.6, d / 2 + 0.3, 0.32, 0.7);
  roundShield(k, M(-1.3, 1.25, d / 2 + 0.1), 0.36, rng.next() < 0.5 ? TRIBE_COLORS.paintRed : TRIBE_COLORS.paintBlue, Math.floor(rng.next() * 3));
  k.blocks.push([0, 0, w / 2 + 0.3, d / 2 + 0.3]);
  k.points.door = new THREE.Vector3(0.6, 0, d / 2 + 1.4);
}

/** Forja tribal: alpendre aberto de postes, forja de pedra com brasa, bigorna, fole de couro, tina. */
function smithy(k: Kit, w: number, d: number, rng: RNG) {
  const h = 2.8;
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) post(k, M(sx * (w / 2 - 0.3), h / 2, sz * (d / 2 - 0.3)), h, 0.16);
  for (const sz of [-1, 1]) log(k, M(0, h, sz * (d / 2 - 0.3)), w + 0.3, 0.14);
  heavyThatch(k, M(0, 0, 0), w, d, h + 0.1, 2.6, 0.8);
  // parede de troncos ao fundo (−z) contra o vento
  logWall(k, new THREE.Matrix4(), 0, -d / 2 + 0.3, 0, w - 0.6, 1.6, 0.16, rng);
  // forja de pedra seca com brasa e chaminé baixa
  const fx = -w / 4, fz = -d / 2 + 1.5;
  for (let i = 0; i < 20; i++) {
    const s = 0.24 + rng.next() * 0.1;
    const a = (i / 20) * Math.PI * 2;
    k.add('stone', new THREE.DodecahedronGeometry(s, 0), M(fx + Math.cos(a) * 0.95, 0.3 + (i % 3) * 0.28, fz + Math.sin(a) * 0.75, rng.next() * 3));
  }
  k.box('stone', 1.9, 0.85, 1.5, fx, 0.42, fz);
  k.add('glow', new THREE.CylinderGeometry(0.45, 0.5, 0.1, 10), M(fx, 0.9, fz));
  k.add('stone', tube(0.55, 0.38, 2.6, 8, 2), M(fx, 2.2, fz - 0.4));
  k.smoke.push(new THREE.Vector3(fx, 3.7, fz - 0.4));
  // fole de couro
  addColored(k, new THREE.SphereGeometry(0.45, 10, 6).scale(1, 0.4, 1.4), M(fx + 1.35, 0.85, fz + 0.2, 0.4), TRIBE_COLORS.hideDark);
  k.box('wood', 0.9, 0.06, 1.3, fx + 1.35, 1.03, fz + 0.2, 0.4);
  // bigorna sobre cepo
  log(k, M(w / 6, 0.35, 0.4, 0, 0, Math.PI / 2), 0.7, 0.32, 'wood');
  k.box('iron', 0.6, 0.22, 0.26, w / 6, 0.82, 0.4);
  k.add('iron', new THREE.ConeGeometry(0.12, 0.35, 6).rotateZ(-Math.PI / 2), M(w / 6 + 0.45, 0.85, 0.4));
  tub(k, w / 6 + 1.0, 1.2, 0.4, 0.75);
  weaponRack(k, w / 2 - 1.2, -d / 2 + 1.0, 0);
  woodpile(k, -w / 2 - 0.9, d / 4, Math.PI / 2, 10);
  // lingotes e minério empilhados
  for (let i = 0; i < 6; i++) k.box('iron', 0.42, 0.1, 0.16, w / 2 - 1.5 + (i % 3) * 0.2, 0.06 + Math.floor(i / 3) * 0.1, 1.8, (i % 2) * 0.2);
  k.blocks.push([fx, fz, 1.1, 0.9]);
  k.blocks.push([0, -d / 2 + 0.3, w / 2, 0.3]);
  k.points.door = new THREE.Vector3(0, 0, d / 2 + 0.8);
  k.points.forge = new THREE.Vector3(fx, 0.95, fz);
  k.points.anvil = new THREE.Vector3(w / 6, 0, 1.15);
}

/** Campo de treino: arena de terra batida cercada por paliçada baixa, bonecos e cavaletes. */
function training(k: Kit, w: number, d: number, rng: RNG) {
  const hw = w / 2, hd = d / 2;
  // paliçada com abertura na frente (+z)
  palisade(k, -hw, -hd, hw, -hd, 1.3, rng);
  palisade(k, -hw, -hd, -hw, hd, 1.3, rng);
  palisade(k, hw, -hd, hw, hd, 1.3, rng);
  palisade(k, -hw, hd, -2.2, hd, 1.3, rng);
  palisade(k, 2.2, hd, hw, hd, 1.3, rng);
  for (let i = 0; i < 4; i++) dummy(k, -hw + 2 + i * ((w - 4) / 3), -hd + 1.6, 0, rng);
  weaponRack(k, -hw + 1.0, 0, Math.PI / 2);
  weaponRack(k, hw - 1.0, 1.5, -Math.PI / 2);
  logBench(k, hw - 1.2, -2.0, Math.PI / 2, 2.4);
  // poste de pedra para levantar (prova de força)
  for (let i = 0; i < 3; i++) k.add('stone', new THREE.DodecahedronGeometry(0.3 + i * 0.07, 0).scale(1, 0.8, 1), M(-hw + 1.6 + i * 0.8, 0.25, hd - 1.2, i));
  for (let i = 0; i < 4; i++) k.points[`spot${i}`] = new THREE.Vector3(-hw + 2 + i * ((w - 4) / 3), 0, -hd + 3.0);
  for (let i = 0; i < 3; i++) k.points[`spar${i}`] = new THREE.Vector3(-3 + i * 3, 0, 1.0);
  k.points.door = new THREE.Vector3(0, 0, hd + 1.2);
  // somente as cercas bloqueiam
  k.blocks.push([0, -hd, hw, 0.3], [-hw, 0, 0.3, hd], [hw, 0, 0.3, hd]);
}

/** Torre de vigia de troncos: quatro postes, plataforma com parapeito de estacas e telhado cônico. */
function tower(k: Kit, w: number, rng: RNG) {
  const h = 6.2, s = w / 2 - 0.35;
  for (const sx of [1, -1])
    for (const sz of [1, -1]) {
      post(k, M(sx * s, h / 2 + 0.6, sz * s, 0, sz * 0.03, -sx * 0.03), h + 1.4, 0.15);
      k.add('stone', new THREE.DodecahedronGeometry(0.4, 0), M(sx * s, 0.15, sz * s, rng.next() * 3));
    }
  // contraventamento em X
  for (const side of [0, 1, 2, 3]) {
    const ry = (side * Math.PI) / 2;
    const B = M(0, 0, 0, ry);
    for (const sgn of [1, -1]) k.box('timber', 0.08, 4.6, 0.08, 0, 2.6, s, 0, 0, sgn * 0.42);
    void B;
    k.box('timber', s * 2 + 0.3, 0.1, 0.1, 0, 1.0, s, ry);
  }
  // plataforma de tábuas
  k.box('wood', w + 0.4, 0.14, w + 0.4, 0, h, 0);
  for (const side of [0, 1, 2, 3]) {
    const ry = (side * Math.PI) / 2;
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (let i = 0; i < 9; i++) {
      const t = (i / 8 - 0.5) * (w + 0.3);
      const x = c * t + sn * (w / 2 + 0.15), z = -sn * t + c * (w / 2 + 0.15);
      k.add('timber', tube(0.07, 0.07, 1.15, 5, 1), M(x, h + 0.6, z));
    }
  }
  // telhado cônico de colmo
  k.add('thatch', coneRoof(w * 0.85, 2.4, 10, 2, 0.3), M(0, h + 2.0, 0));
  for (const sx of [1, -1]) for (const sz of [1, -1]) post(k, M(sx * s, h + 1.0, sz * s), 2.0, 0.08);
  // escada de mão
  for (const sx of [1, -1]) k.box('timber', 0.08, h + 0.6, 0.08, sx * 0.3, h / 2, s + 0.9, 0, -0.14);
  for (let i = 0; i < 12; i++) k.box('timber', 0.62, 0.05, 0.05, 0, 0.4 + i * 0.5, s + 0.9 - (0.4 + i * 0.5 - h / 2) * Math.tan(0.14));
  // trombeta de chifre pendurada
  addColored(k, new THREE.ConeGeometry(0.09, 0.6, 7, 1, true).rotateZ(1.2), M(s - 0.1, h + 0.9, -s - 0.2), TRIBE_COLORS.bone);
  k.blocks.push([0, 0, w / 2 - 0.1, w / 2 - 0.1]);
  k.points.door = new THREE.Vector3(0, 0, s + 1.6);
  k.points.top = new THREE.Vector3(0, h + 0.07, 0);
}

/** Fogueira comunal com bancos de troncos, peles e espeto. */
function fire(k: Kit, w: number, rng: RNG) {
  firePit(k, 0, 0, 0.85, rng);
  const R = w / 2 - 0.6;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    logBench(k, Math.cos(a) * R, Math.sin(a) * R, -a + Math.PI / 2, 2.2);
    pelt(k, M(Math.cos(a) * R, 0.46, Math.sin(a) * R, -a + Math.PI / 2, -Math.PI / 2), 0.8, 0.9, TRIBE_COLORS.fur[i % 5], rng);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.15;
    k.points[`seat${i}`] = new THREE.Vector3(Math.cos(a) * (R + 0.7), 0, Math.sin(a) * (R + 0.7));
  }
  k.blocks.push([0, 0, 1.1, 1.1]);
  k.smoke.push(new THREE.Vector3(0, 0.6, 0));
  k.points.fire = new THREE.Vector3(0, 0.3, 0);
  k.points.door = new THREE.Vector3(0, 0, w / 2 + 0.6);
}

/** Pequena lavoura de cevada: terra lavrada em leiras, cerca de varas e espantalho. */
function field(k: Kit, w: number, d: number, rng: RNG) {
  const hw = w / 2, hd = d / 2;
  wattle(k, -hw, -hd, hw, -hd, rng);
  wattle(k, -hw, -hd, -hw, hd, rng);
  wattle(k, hw, -hd, hw, hd, rng);
  wattle(k, -hw, hd, -1.4, hd, rng);
  wattle(k, 1.4, hd, hw, hd, rng);
  // leiras (camalhões) de terra escura
  const rows = Math.floor((d - 1.2) / 0.9);
  for (let i = 0; i < rows; i++) {
    const z = -hd + 0.9 + i * 0.9;
    const g = new THREE.CylinderGeometry(0.32, 0.32, w - 1.2, 6, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.45, 1);
    addColored(k, g, M(0, 0.0, z), i % 2 ? TRIBE_COLORS.soil : TRIBE_COLORS.soilDark);
    // touceiras de cevada (cartões cruzados)
    for (let j = 0; j < Math.floor((w - 1.6) / 0.55); j++) {
      const x = -hw + 0.9 + j * 0.55 + (rng.next() - 0.5) * 0.12;
      const hh = 0.55 + rng.next() * 0.25;
      for (const r of [0, Math.PI / 2]) {
        const p = new THREE.PlaneGeometry(0.34, hh, 1, 2);
        const pos = p.getAttribute('position') as THREE.BufferAttribute;
        for (let v = 0; v < pos.count; v++) if (pos.getY(v) > 0) pos.setX(v, pos.getX(v) * 1.6);
        addColored(k, p, M(x, 0.1 + hh / 2, z, r + rng.next()), (pp) => (pp.y > hh * 0.3 ? new THREE.Color('#b2a55c') : TRIBE_COLORS.barley));
      }
    }
  }
  // espantalho com pele
  post(k, M(hw - 1.4, 1.0, -hd + 1.4), 2.0, 0.06);
  log(k, M(hw - 1.4, 1.5, -hd + 1.4), 1.2, 0.04);
  pelt(k, M(hw - 1.4, 1.25, -hd + 1.45), 0.8, 0.9, TRIBE_COLORS.fur[1], rng);
  skull(k, M(hw - 1.4, 2.05, -hd + 1.4));
  for (let i = 0; i < 6; i++) k.points[`row${i}`] = new THREE.Vector3(-hw + 1.5 + (i % 3) * ((w - 3) / 2), 0, -hd + 1.6 + Math.floor(i / 3) * (d - 3.2));
  k.points.door = new THREE.Vector3(0, 0, hd + 1);
  k.blocks.push([0, -hd, hw, 0.2], [-hw, 0, 0.2, hd], [hw, 0, 0.2, hd]);
}

/** Kit de um edifício da tribo (centro local na origem, frente para +z). */
export function tribeKit(id: TribeBuildingId, w: number, d: number, seed: number): Kit {
  const k = new Kit();
  const rng = new RNG(seed);
  switch (id) {
    case 'tribeHall':
      hall(k, w, d, rng);
      break;
    case 'tribeHouse':
      house(k, w, d, rng);
      break;
    case 'tribeSmithy':
      smithy(k, w, d, rng);
      break;
    case 'tribeTraining':
      training(k, w, d, rng);
      break;
    case 'tribeTower':
      tower(k, w, rng);
      break;
    case 'tribeFire':
      fire(k, w, rng);
      break;
    case 'tribeField':
      field(k, w, d, rng);
      break;
  }
  return k;
}
