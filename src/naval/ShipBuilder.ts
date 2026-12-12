import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ShipSpec, Faction, SailSpec } from './ShipTypes';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';

/**
 * Construtor procedural de navios: casco por seções (loft) com quilha, tosado, recolhimento
 * do costado (tumblehome) e painel de popa; castelos de proa/popa que prolongam o próprio costado;
 * portinholas, mastros com cestos de gávea e vergas, velas redondas e latinas (tecido animado),
 * enxárcias com enfrechates, leme, âncoras, lanternas, galeria de popa, escadas, cabrestante,
 * escotilhas, bandeiras e flâmulas.
 */

const TILE = 2; // m por repetição da textura de tábuas
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export interface Gunport {
  pos: THREE.Vector3; // centro da portinhola (local)
  side: 1 | -1; // +1 bombordo (+X), -1 estibordo
  row: 0 | 1;
}
/**
 * Escada entre pisos (local): `foot` no piso de baixo diante do 1º degrau, `top` sobre o último degrau,
 * `land` já no piso de cima, além da antepara. `lower`/`upper` = alturas dos dois pisos.
 */
export interface Stair {
  foot: THREE.Vector3;
  top: THREE.Vector3;
  land: THREE.Vector3;
  /** passagem no piso de baixo antes do pé (escadas atravessadas: contorna a própria escada) */
  via?: THREE.Vector3;
  lower: number;
  upper: number;
}
export interface DeckSlot {
  pos: THREE.Vector3;
  kind: 'troop' | 'archer';
  /** direção preferida do olhar (yaw local) */
  yaw: number;
  /** folga horizontal (m) até a estrutura sólida mais próxima, do piso até 2,3 m acima */
  clear: number;
}

/**
 * Pontos da geometria sólida do navio (amostrados sobre os triângulos, ~0,2 m) numa grade
 * horizontal de 0,5 m, para medir a folga em volta de um posto no convés.
 */
class DeckObstacles {
  private cells = new Map<number, number[]>();
  private static key(ix: number, iz: number) {
    return (ix + 512) * 4096 + (iz + 2048);
  }
  constructor(buckets: { parts: THREE.BufferGeometry[] }[]) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
    for (const bk of buckets)
      for (const g of bk.parts) {
        const p = g.getAttribute('position') as THREE.BufferAttribute;
        if (g.getAttribute('aSail') || g.getAttribute('aFlag')) continue;
        for (let i = 0; i + 2 < p.count; i += 3) {
          a.fromBufferAttribute(p, i);
          b.fromBufferAttribute(p, i + 1);
          c.fromBufferAttribute(p, i + 2);
          const n = Math.min(40, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.2));
          for (let u = 0; u <= n; u++)
            for (let v = 0; v <= n - u; v++) {
              const w = n === 0 ? 1 : 1 - (u + v) / n;
              const uu = n === 0 ? 0 : u / n, vv = n === 0 ? 0 : v / n;
              q.set(0, 0, 0).addScaledVector(a, w).addScaledVector(b, uu).addScaledVector(c, vv);
              this.push(q.x, q.y, q.z);
            }
        }
      }
  }
  private push(x: number, y: number, z: number) {
    const k = DeckObstacles.key(Math.floor(x / 0.5), Math.floor(z / 0.5));
    let l = this.cells.get(k);
    if (!l) this.cells.set(k, (l = []));
    l.push(x, y, z);
  }
  /** menor distância horizontal (até 1,6 m) a um sólido entre floor + 0,1 m e floor + 2,3 m */
  clearance(x: number, floor: number, z: number) {
    let best = 1.6;
    const ix = Math.floor(x / 0.5), iz = Math.floor(z / 0.5);
    for (let j = -4; j <= 4; j++)
      for (let i = -4; i <= 4; i++) {
        const l = this.cells.get(DeckObstacles.key(ix + i, iz + j));
        if (!l) continue;
        for (let k = 0; k < l.length; k += 3) {
          const y = l[k + 1];
          if (y < floor + 0.1 || y > floor + 2.3) continue;
          const d = Math.hypot(l[k] - x, l[k + 2] - z);
          if (d < best) best = d;
        }
      }
    return best;
  }
}

export interface ShipModel {
  group: THREE.Group;
  detail: THREE.Group; // cordame e miudezas (ocultos à distância)
  sails: THREE.Mesh;
  sailMat: THREE.MeshStandardMaterial;
  hullMat: THREE.MeshStandardMaterial;
  gunports: Gunport[];
  slots: DeckSlot[];
  /** escadas para os castelos (de popa e de proa), por nível */
  stairs: Stair[];
  /** pontos de embarque (bordo baixo, meia-nau) por lado */
  boarding: { side: 1 | -1; pos: THREE.Vector3 }[];
  /** pontos de incêndio/fumaça (local) */
  firePoints: THREE.Vector3[];
  /** onde fica o bote auxiliar sobre o convés */
  boatSpot: THREE.Vector3 | null;
  deckY: (z: number) => number;
  halfBeamAt: (z: number, y: number) => number;
  /** piso andável do convés principal em (x, z) local: altura ou null (amurada, mastros, castelos, carga) */
  deckWalk: (x: number, z: number) => number | null;
  spec: ShipSpec;
  /** animação própria do modelo (barcos importados: leme, bandeira, remos) */
  tick?: (ship: import('./Ship').Ship, dt: number, t: number) => void;
  /** rampas articuladas do modelo (A Coroa Cativa) */
  gangway?: import('./KitShips').GangwayRig;
  /** postos de cavalos e de provisões do modelo (local) */
  horseSlots?: THREE.Vector3[];
  cargoSlots?: THREE.Vector3[];
  /** troca as camadas de textura do pano só nesta instância (vela/bandeira capturadas) */
  swapCloth?: (map: Record<number, number>) => void;
}

// ---------------------------------------------------------------- forma do casco
export class HullShape {
  constructor(readonly s: ShipSpec) {}
  /** t: 0 popa .. 1 proa */
  z(t: number) {
    return -this.s.length / 2 + t * this.s.length;
  }
  t(z: number) {
    return clamp((z + this.s.length / 2) / this.s.length, 0, 1);
  }
  keel(t: number) {
    const s = this.s;
    // quilha sobe na roda de proa (curva) e um pouco no cadaste
    const bow = sstep(0.78, 1.0, t);
    return -s.draft * (1 - 0.92 * Math.pow(bow, 1.6)) * (1 - 0.12 * (1 - sstep(0, 0.12, t)));
  }
  deck(t: number) {
    const s = this.s;
    return s.depth - s.draft + s.sheerStern * Math.pow(1 - t, 2.4) + s.sheerBow * Math.pow(t, 2.6);
  }
  /** topo do costado (amurada), incluindo castelos */
  top(t: number) {
    const s = this.s;
    let top = this.deck(t) + 1.05;
    const aft = s.aftcastle.len / s.length;
    const lvl = s.cls === 'galleon' ? 2.05 : 2.0;
    top += sstep(aft + 0.03, aft - 0.005, t) * s.aftcastle.levels * lvl;
    if (s.forecastle) {
      const f = 1 - s.forecastle.len / s.length;
      top += sstep(f - 0.03, f + 0.005, t) * s.forecastle.levels * 1.9;
    }
    return top;
  }
  halfBeam(t: number) {
    const s = this.s;
    let w = s.beam / 2;
    if (t > 0.5) w *= Math.pow(Math.cos(((t - 0.5) / 0.5) * (Math.PI / 2)), 1 / s.bowSharp) * 0.98 + 0.02;
    if (t < 0.35) w *= s.sternWidth + (1 - s.sternWidth) * Math.sin((t / 0.35) * (Math.PI / 2));
    return Math.max(0.05, w);
  }
  /** largura do costado na altura y (para posicionar portinholas, tropas etc.) */
  shape(v: number) {
    const s = this.s;
    let x = Math.pow(Math.sin(Math.min(1, v / 0.5) * (Math.PI / 2)), 0.65);
    x *= 1 - s.tumblehome * sstep(0.55, 1.0, v);
    return x;
  }
  section(t: number, v: number): [number, number] {
    const k = this.keel(t);
    const top = this.top(t);
    const y = k + (top - k) * v;
    return [this.halfBeam(t) * this.shape(v), y];
  }
  halfBeamAtY(t: number, y: number) {
    const k = this.keel(t);
    const v = clamp((y - k) / (this.top(t) - k), 0, 1);
    return this.halfBeam(t) * this.shape(v);
  }
}

// ---------------------------------------------------------------- utilidades de geometria
class Bucket {
  parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, m?: THREE.Matrix4, color?: THREE.Color) {
    let gg = g.index ? g.toNonIndexed() : g;
    if (m) gg.applyMatrix4(m);
    if (!gg.getAttribute('uv')) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(gg.getAttribute('position').count * 2), 2));
    if (!gg.getAttribute('normal')) gg.computeVertexNormals();
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) gg.deleteAttribute(k);
    if (!gg.getAttribute('color')) {
      const c = color ?? new THREE.Color(1, 1, 1);
      const n = gg.getAttribute('position').count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      gg.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    this.parts.push(gg);
    return this;
  }
  build() {
    return this.parts.length ? mergeGeometries(this.parts)! : null;
  }
}

function metricBox(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, (uv.getX(f * 4 + k) * dims[f][0]) / TILE, (uv.getY(f * 4 + k) * dims[f][1]) / TILE);
  return g;
}
const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));

/** Cabo/verga entre dois pontos. */
function spar(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, seg = 6): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1, true);
  g.translate(0, d.length() / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

// ---------------------------------------------------------------- texturas (canvas)
let texCache: Map<string, THREE.Texture> | null = null;
function canvasTex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  texCache ??= new Map();
  let t = texCache.get(key);
  if (t) return t;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

function drawEmblem(x: CanvasRenderingContext2D, kind: Faction['sailEmblem'], cx: number, cy: number, r: number, color: string) {
  x.fillStyle = color;
  if (kind === 'cross') {
    // cruz pátea (estilo Ordem de Cristo)
    const arm = (rot: number) => {
      x.save();
      x.translate(cx, cy);
      x.rotate(rot);
      x.beginPath();
      x.moveTo(-r * 0.14, 0);
      x.lineTo(-r * 0.2, -r * 0.78);
      x.quadraticCurveTo(0, -r * 0.9, r * 0.2, -r * 0.78);
      x.lineTo(r * 0.14, 0);
      x.closePath();
      x.fill();
      x.restore();
    };
    for (let k = 0; k < 4; k++) arm((k * Math.PI) / 2);
    x.fillRect(cx - r * 0.15, cy - r * 0.15, r * 0.3, r * 0.3);
  } else if (kind === 'falcon') {
    // falcão de asas abertas sobre três ondas
    x.save();
    x.translate(cx, cy);
    x.beginPath();
    x.moveTo(0, -r * 0.55);
    x.quadraticCurveTo(r * 0.1, -r * 0.62, r * 0.12, -r * 0.48);
    x.lineTo(r * 0.2, -r * 0.4);
    x.quadraticCurveTo(r * 0.55, -r * 0.62, r * 0.92, -r * 0.5);
    x.quadraticCurveTo(r * 0.7, -r * 0.38, r * 0.78, -r * 0.28);
    x.quadraticCurveTo(r * 0.5, -r * 0.22, r * 0.58, -r * 0.1);
    x.quadraticCurveTo(r * 0.32, -r * 0.08, r * 0.18, r * 0.05);
    x.lineTo(r * 0.24, r * 0.32);
    x.lineTo(0, r * 0.2);
    x.lineTo(-r * 0.24, r * 0.32);
    x.lineTo(-r * 0.18, r * 0.05);
    x.quadraticCurveTo(-r * 0.32, -r * 0.08, -r * 0.58, -r * 0.1);
    x.quadraticCurveTo(-r * 0.5, -r * 0.22, -r * 0.78, -r * 0.28);
    x.quadraticCurveTo(-r * 0.7, -r * 0.38, -r * 0.92, -r * 0.5);
    x.quadraticCurveTo(-r * 0.55, -r * 0.62, -r * 0.2, -r * 0.4);
    x.lineTo(-r * 0.12, -r * 0.48);
    x.quadraticCurveTo(-r * 0.1, -r * 0.62, 0, -r * 0.55);
    x.closePath();
    x.fill();
    x.lineWidth = r * 0.08;
    x.strokeStyle = color;
    for (let k = 0; k < 3; k++) {
      const y = r * (0.48 + k * 0.17);
      x.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = -0.8 + (i / 24) * 1.6;
        const yy = y + Math.sin(u * 9 + k) * r * 0.05;
        if (i) x.lineTo(u * r, yy);
        else x.moveTo(u * r, yy);
      }
      x.stroke();
    }
    x.restore();
  } else {
    for (let t = 0; t < 4; t++) {
      const top = cy - r * 0.85 + t * r * 0.34;
      const w = r * (0.22 + t * 0.14);
      x.beginPath();
      x.moveTo(cx, top);
      x.lineTo(cx - w, top + r * 0.42);
      x.lineTo(cx + w, top + r * 0.42);
      x.closePath();
      x.fill();
    }
    x.fillRect(cx - r * 0.07, cy + r * 0.55, r * 0.14, r * 0.3);
  }
}

function sailTexture(f: Faction) {
  return canvasTex('sail-' + f.id + f.sailEmblem, 512, 512, (x) => {
    let s = 77;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    x.fillStyle = '#e6dcc6';
    x.fillRect(0, 0, 512, 512);
    // panos costurados (faixas verticais) e sujeira
    for (let i = 0; i < 12; i++) {
      x.fillStyle = `rgba(${150 + r() * 40},${135 + r() * 30},${110 + r() * 20},${0.06 + r() * 0.08})`;
      x.fillRect(i * 43, 0, 43, 512);
      x.fillStyle = 'rgba(90,78,60,0.35)';
      x.fillRect(i * 43, 0, 1.5, 512);
    }
    for (let i = 0; i < 90; i++) {
      x.fillStyle = `rgba(110,95,70,${r() * 0.07})`;
      x.beginPath();
      x.ellipse(r() * 512, r() * 512, 10 + r() * 60, 6 + r() * 30, r() * 3, 0, 7);
      x.fill();
    }
    const g = x.createLinearGradient(0, 380, 0, 512);
    g.addColorStop(0, 'rgba(80,70,55,0)');
    g.addColorStop(1, 'rgba(80,70,55,0.25)');
    x.fillStyle = g;
    x.fillRect(0, 380, 512, 132);
    // bainha/tralha
    x.strokeStyle = 'rgba(90,75,55,0.6)';
    x.lineWidth = 6;
    x.strokeRect(3, 3, 506, 506);
    drawEmblem(x, f.sailEmblem, 256, 250, 150, f.sailEmblem === 'cross' ? '#a3201b' : f.sailEmblem === 'falcon' ? f.color : '#2f4f9a');
  });
}

function flagTexture(f: Faction) {
  return canvasTex('flag-' + f.id + f.sailEmblem, 256, 160, (x) => {
    x.fillStyle = f.sailEmblem === 'cross' ? '#f1ece0' : f.color;
    x.fillRect(0, 0, 256, 160);
    x.fillStyle = f.sailEmblem === 'cross' ? f.color : f.sailEmblem === 'falcon' ? '#d9c8a4' : f.accent;
    x.fillRect(0, 8, 256, 10);
    x.fillRect(0, 142, 256, 10);
    drawEmblem(x, f.sailEmblem, 128, 82, 62, f.sailEmblem === 'cross' ? f.color : f.sailEmblem === 'falcon' ? '#d9c8a4' : f.accent);
  });
}

// ---------------------------------------------------------------- materiais compartilhados
export interface ShipMaterials {
  wood: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  rope: THREE.MeshStandardMaterial;
  fittings: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
}

export function createShipMaterials(planks: THREE.Texture, planksNormal: THREE.Texture): ShipMaterials {
  const wood = new THREE.MeshStandardMaterial({ map: planks, normalMap: planksNormal, vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  patchMaterial(wood, {});
  const dark = new THREE.MeshStandardMaterial({ color: 0x0f0d0b, roughness: 0.6 });
  patchMaterial(dark, {});
  const rope = new THREE.MeshStandardMaterial({ color: 0x3b3025, roughness: 0.95 });
  patchMaterial(rope, {});
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2b, roughness: 0.5, metalness: 0.7 });
  patchMaterial(iron, {});
  const fittings = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15, side: THREE.DoubleSide });
  patchMaterial(fittings, {});
  return { wood, dark, rope, iron, fittings };
}

/** Velas: tecido inflado pelo vento, com rasgos e queimaduras controlados por uniforms (dano). */
function createSailMaterial(f: Faction) {
  const m = new THREE.MeshStandardMaterial({ map: sailTexture(f), side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.5 });
  const u = { uTear: { value: 0 }, uBurn: { value: 0 }, uFill: { value: 1 } };
  m.userData.u = u;
  patchMaterial(
    m,
    {},
    (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <common>',
        `#include <common>
attribute vec3 aSail; // x: inflagem (0 nas tralhas, 1 no centro), yz: direção local do vento
uniform float uFill;
varying vec2 vSailUv;`,
      );
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float ph = uTime * 1.7 + position.y * 0.45 + position.x * 0.2;
  float flap = sin(ph) * 0.06 + sin(ph * 2.3 + 1.0) * 0.03;
  float b = aSail.x * (uFill * (0.85 + 0.15 * sin(uTime * 0.6 + position.z)) + flap);
  transformed += vec3(aSail.y, 0.0, aSail.z) * b;
}
vSailUv = uv;`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>
uniform float uTear; uniform float uBurn; varying vec2 vSailUv;`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <alphatest_fragment>',
        `{
  float n = texture2D(uNoise, vSailUv * 1.7 + 0.13).r * 0.6 + texture2D(uNoise, vSailUv * 5.0).g * 0.4;
  if (n < uTear * 0.75) discard; // rasgos
  float scorch = smoothstep(uTear * 0.75 + 0.12, uTear * 0.75, n) * step(0.001, uTear);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.06, 0.05), clamp(scorch + uBurn * 0.6 * n, 0.0, 1.0));
}
#include <alphatest_fragment>`,
      );
    },
    'sail',
  );
  return m;
}

function createFlagMaterial(f: Faction) {
  const m = new THREE.MeshStandardMaterial({ map: flagTexture(f), side: THREE.DoubleSide, roughness: 0.85 });
  patchMaterial(
    m,
    {},
    (shader) => {
      shader.vertexShader = replaceChunk(shader.vertexShader, '#include <common>', '#include <common>\nattribute float aFlag;');
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float k = aFlag;
  float ph = uTime * 3.4 - aFlag * 6.0;
  transformed.x += (sin(ph) * 0.6 + sin(ph * 1.8 + 1.1) * 0.3) * k * 0.28;
  transformed.y -= k * k * 0.12;
}`,
      );
    },
    'shipflag',
  );
  return m;
}

const hullColors = {
  bottom: new THREE.Color(0.42, 0.27, 0.19), // breu/obras vivas
  body: new THREE.Color(0.62, 0.48, 0.36),
  upper: new THREE.Color(0.78, 0.66, 0.5),
  wale: new THREE.Color(0.18, 0.13, 0.1),
};

// ---------------------------------------------------------------- construção
export function buildShip(spec: ShipSpec, f: Faction, mats: ShipMaterials, lowDetail = false): ShipModel {
  const H = new HullShape(spec);
  const W = new Bucket(); // madeira (casco, conveses, castelos, mastros)
  const D = new Bucket(); // escuro (portinholas, janelas)
  const R = new Bucket(); // cordame
  const I = new Bucket(); // ferro
  const S: THREE.BufferGeometry[] = []; // velas
  const F: THREE.BufferGeometry[] = []; // bandeiras
  const faction = new THREE.Color(f.color);
  const L = spec.length;

  // ---- casco (loft)
  const NS = lowDetail ? 18 : 34;
  const NV = lowDetail ? 7 : 14;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const ring = NV * 2 + 1;
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    const z = H.z(t);
    let girth = 0;
    let prev: [number, number] | null = null;
    const pts: [number, number, number][] = [];
    // borda de bombordo → quilha → borda de estibordo (aberto em cima: sem tampa sobre o convés)
    for (let k = -NV; k <= NV; k++) {
      const v = Math.abs(k) / NV;
      const [x, y] = H.section(t, v);
      const sx = k < 0 ? -x : x;
      if (prev) girth += Math.hypot(sx - prev[0], y - prev[1]);
      prev = [sx, y];
      pts.push([sx, y, girth]);
    }
    for (const [x, y, g] of pts) {
      pos.push(x, y, z);
      uv.push(g / TILE, z / TILE);
      const deckY = H.deck(t);
      let c = y < 0.12 ? hullColors.bottom : y < deckY - 0.3 ? hullColors.body : hullColors.upper;
      // faixa pintada com a cor do povo sob a borda
      if (y > H.top(t) - 0.55) c = faction.clone().lerp(hullColors.upper, 0.15);
      if (y > H.top(t) - 0.12) c = hullColors.wale;
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NS; i++)
    for (let k = 0; k < ring - 1; k++) {
      const a = i * ring + k, b = a + ring;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  hull.setIndex(idx);
  hull.computeVertexNormals();
  W.add(hull);

  // painel de popa (fecha o casco atrás)
  {
    const shape = new THREE.Shape();
    const t = 0;
    for (let k = -NV; k <= NV; k++) {
      const v = 1 - Math.abs(k) / NV;
      const [x, y] = H.section(t, v);
      const sx = k < 0 ? -x : x;
      if (k === -NV) shape.moveTo(sx, y);
      else shape.lineTo(sx, y);
    }
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    const u = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / TILE, u.getY(i) / TILE);
    W.add(g, M(0, 0, H.z(0) + 0.001, 0, Math.PI, 0), hullColors.upper.clone().multiplyScalar(0.9));
  }

  // cintas (wales) ao longo do costado
  const wales = spec.cls === 'caravel' ? [0.35, 0.62] : spec.cls === 'nau' ? [0.28, 0.5, 0.68] : [0.22, 0.4, 0.55, 0.7];
  for (const wv of wales)
    for (const side of [1, -1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = 0.01 + (i / 24) * 0.97;
        const k = H.keel(t);
        const y = k + (H.deck(t) + 1.05 - k) * wv;
        pts.push(new THREE.Vector3(side * (H.halfBeamAtY(t, y) + 0.04), y, H.z(t)));
      }
      W.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.09, 4), undefined, hullColors.wale);
    }

  // ---- conveses
  const deckStrip = (y0: (t: number) => number, t0: number, t1: number, inset = 0.03) => {
    const p: number[] = [], u: number[] = [], ix: number[] = [];
    const n = 20;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const y = y0(t);
      const w = Math.max(0.05, H.halfBeamAtY(t, y) - inset);
      const z = H.z(t);
      p.push(-w, y, z, w, y, z);
      u.push(-w / TILE, z / TILE, w / TILE, z / TILE);
      if (i < n) {
        const a = i * 2;
        ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  };
  const deckCol = new THREE.Color(0.86, 0.76, 0.6);
  const stairs: Stair[] = [];
  W.add(deckStrip((t) => H.deck(t), 0.005, 0.985), undefined, deckCol);
  // conveses dos castelos
  const aftT = spec.aftcastle.len / L;
  for (let l = 1; l <= spec.aftcastle.levels; l++) {
    const tEnd = aftT * (1 - (l - 1) * 0.22);
    const y = (t: number) => H.deck(t) + l * 2.05;
    W.add(deckStrip(y, 0.005, tEnd), undefined, deckCol);
    // antepara frontal com porta e janelas
    const zf = H.z(tEnd);
    const w = H.halfBeamAtY(tEnd, H.deck(tEnd) + l * 2.05 - 1) * 2;
    W.add(metricBox(w, 2.0, 0.12), M(0, H.deck(tEnd) + (l - 1) * 2.05 + 1.0, zf), hullColors.upper.clone().lerp(faction, 0.15));
    D.add(new THREE.PlaneGeometry(0.85, 1.6), M(0, H.deck(tEnd) + (l - 1) * 2.05 + 0.8, zf + 0.07));
    for (const s of [1, -1]) D.add(new THREE.PlaneGeometry(0.5, 0.45), M(s * w * 0.3, H.deck(tEnd) + (l - 1) * 2.05 + 1.35, zf + 0.07));
    // escada deste nível: ao longo do navio no 1º; atravessada (desviando de mastro) nos de cima
    const zPrev = l > 1 ? H.z(aftT * (1 - (l - 2) * 0.22)) : 0, zs = Math.min(zf + 0.75, (zf + zPrev) / 2 - 0.05);
    const sdir = l > 1 && spec.masts.some((m) => Math.abs(m.z - zs) < 1.1) ? -1 : 1, x0 = sdir > 0 ? -0.55 : 1.9;
    const topX = l === 1 ? w * 0.3 : x0 + sdir * 1.1;
    // balaustrada no topo do nível mais alto
    if (l === spec.aftcastle.levels) {
      const yr = y(tEnd * 0.5) + 0.9;
      for (let i = 0; i <= 8; i++) {
        const t = (i / 8) * tEnd;
        for (const s of [1, -1]) W.add(metricBox(0.08, 0.9, 0.08), M(s * (H.halfBeamAtY(t, yr) - 0.06), y(t) + 0.45, H.z(t)), hullColors.upper);
      }
      // corrimão frontal com vão onde a escada chega (sem barra atravessando o caminho)
      const gx = topX, g0 = gx - 0.8, g1 = Math.min(w / 2 - 0.1, gx + 0.8);
      for (const [a, b] of [[-w / 2, g0], [g1, w / 2]]) if (b - a > 0.05) W.add(metricBox(b - a, 0.08, 0.1), M((a + b) / 2, y(tEnd) + 0.9, zf + 0.05), hullColors.wale);
      for (const x of [g0, g1]) W.add(metricBox(0.08, 0.9, 0.08), M(x, y(tEnd) + 0.45, zf + 0.05), hullColors.upper);
    }
    // escadas: do convés ao 1º nível, ao longo do navio (boreste); dos níveis de cima, atravessada
    // junto à antepara, sobre a faixa descoberta do nível de baixo (sem invadir a escada de baixo)
    const sb = H.deck(tEnd) + (l - 1) * 2.05, rise = 2.05 / 6;
    if (l === 1) {
      for (let k = 0; k < 6; k++) W.add(metricBox(0.9, 0.06, 0.28), M(w * 0.3, sb + 0.3 + k * 0.33, zf + 0.35 + k * 0.22 * -1 + 1.3), deckCol);
      stairs.push({ foot: new THREE.Vector3(w * 0.3, sb, zf + 2.15), top: new THREE.Vector3(w * 0.3, sb + 1.98, zf + 0.55), land: new THREE.Vector3(w * 0.3, sb + 2.05, zf - 0.45), lower: sb, upper: sb + 2.05 });
    } else {
      for (let k = 0; k < 6; k++) W.add(metricBox(0.28, 0.06, 0.8), M(x0 + sdir * k * 0.22, sb + rise * (k + 1) - 0.03, zs), deckCol);
      const rl = Math.hypot(1.32, 2.05), ra = Math.atan2(2.05, 1.32);
      for (const dz of [-0.42, 0.42]) W.add(metricBox(rl, 0.16, 0.06), M(x0 + sdir * 0.55, sb + 1.0, zs + dz, 0, 0, sdir * ra), deckCol);
      stairs.push({
        foot: new THREE.Vector3(x0 - sdir * 0.5, sb, zs),
        top: new THREE.Vector3(topX, sb + 2.05 - 0.07, zs),
        land: new THREE.Vector3(topX, sb + 2.05, zf - 0.45),
        via: new THREE.Vector3(x0 - sdir * 0.5, sb, (zs + 0.45 + zPrev) / 2),
        lower: sb,
        upper: sb + 2.05,
      });
    }
  }
  if (spec.forecastle) {
    const fc = spec.forecastle;
    const t0 = 1 - fc.len / L;
    for (let l = 1; l <= fc.levels; l++) {
      const tStart = t0 + (l - 1) * 0.02;
      W.add(deckStrip((t) => H.deck(t) + l * 1.9, tStart, 0.97), undefined, deckCol);
      const zb = H.z(tStart);
      const w = H.halfBeamAtY(tStart, H.deck(tStart) + l * 1.9 - 1) * 2;
      W.add(metricBox(w, 1.85, 0.12), M(0, H.deck(tStart) + (l - 1) * 1.9 + 0.93, zb), hullColors.upper.clone().lerp(faction, 0.15));
      D.add(new THREE.PlaneGeometry(0.8, 1.5), M(0, H.deck(tStart) + (l - 1) * 1.9 + 0.75, zb - 0.07, 0, Math.PI, 0));
    }
    // escada de acesso (bombordo), do convés direto ao nível mais alto (o de baixo é coberto pelo de
    // cima); os degraus de cima passam por sobre a faixa do nível inferior, sem tocar a antepara
    {
      const tTop = t0 + (fc.levels - 1) * 0.02, zb = H.z(tTop), sb = H.deck(t0), R = fc.levels * 1.9;
      const n = 6 * fc.levels, rise = R / n, x = -H.halfBeamAtY(tTop, H.deck(tTop) + R - 1) * 0.6;
      const zTop = zb - 0.55, run = 0.22 * (n - 1);
      for (let k = 0; k < n; k++) W.add(metricBox(0.9, 0.06, 0.28), M(x, sb + rise * (k + 1) - 0.03, zTop - run + k * 0.22), deckCol);
      const rl = Math.hypot(run + 0.28, R), ra = Math.atan2(R, run + 0.28);
      for (const sx of [-0.47, 0.47]) W.add(metricBox(0.06, 0.16, rl), M(x + sx, sb + R / 2, zTop - run / 2, -ra), deckCol);
      stairs.push({ foot: new THREE.Vector3(x, sb, zTop - run - 0.6), top: new THREE.Vector3(x, sb + R - 0.03, zTop), land: new THREE.Vector3(x, sb + R, zb + 0.45), lower: sb, upper: sb + R });
    }
    // castelo de proa saliente (naus): plataforma triangular além da roda de proa
    if (fc.overhang > 0.5) {
      const yb = H.deck(0.97) + fc.levels * 1.9;
      const zb = H.z(0.97);
      const sh = new THREE.Shape();
      const hw = H.halfBeamAtY(0.93, yb - 0.5);
      sh.moveTo(-hw, 0);
      sh.lineTo(hw, 0);
      sh.lineTo(0, fc.overhang + 0.6);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false });
      g.rotateX(Math.PI / 2);
      const u = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / TILE, u.getY(i) / TILE);
      W.add(g, M(0, yb + 1.2, zb - 0.6, 0, 0, 0), hullColors.upper.clone().lerp(faction, 0.25));
      W.add(metricBox(hw * 2, 0.15, 0.4), M(0, yb + 1.25, zb - 0.6), hullColors.wale);
    }
  }

  // ---- portinholas e canhões
  const gunports: Gunport[] = [];
  const rows: [number, number][] = [[0, spec.guns[0]], [1, spec.guns[1]]];
  for (const [row, n] of rows) {
    if (!n) continue;
    for (let i = 0; i < n; i++) {
      const t = 0.24 + ((i + 0.5) / n) * (spec.cls === 'caravel' ? 0.4 : 0.5);
      const y = row === 0 ? H.deck(t) + 0.62 : H.deck(t) - 1.25;
      for (const side of [1, -1] as const) {
        const hb = H.halfBeamAtY(t, y);
        const p = new THREE.Vector3(side * hb, y, H.z(t));
        gunports.push({ pos: p, side, row: row as 0 | 1 });
        if (spec.cls !== 'caravel' || row === 1) {
          D.add(new THREE.PlaneGeometry(0.62, 0.55), M(side * (hb + 0.02), y, H.z(t), 0, (side * Math.PI) / 2, 0));
          // tampa aberta (dobradiça em cima)
          W.add(metricBox(0.66, 0.06, 0.6), M(side * (hb + 0.3), y + 0.33, H.z(t), 0, 0, side * 0.35), faction.clone().lerp(hullColors.upper, 0.35));
        }
      }
    }
  }

  // ---- mastros, gáveas, vergas, velas e cordame
  const firePoints: THREE.Vector3[] = [];
  const shroudFoot = (z: number, side: number) => {
    const t = H.t(z);
    const y = H.top(t) - 0.2;
    return new THREE.Vector3(side * (H.halfBeamAtY(t, y) + 0.35), y, z);
  };
  spec.masts.forEach((m, mi) => {
    const t = H.t(m.z);
    const base = H.deck(t);
    const topY = base + m.height;
    const rakeDz = -Math.sin(m.rake) * m.height;
    const top = new THREE.Vector3(0, topY, m.z + rakeDz);
    const mr = 0.11 + m.height * 0.012;
    W.add(spar(new THREE.Vector3(0, base - 1, m.z), top, mr, mr * 0.45, 10), undefined, new THREE.Color(0.7, 0.56, 0.4));
    const at = (h: number) => new THREE.Vector3(0, base + h, m.z + (rakeDz * h) / m.height);
    // cesto da gávea
    if (spec.cls !== 'caravel') {
      const h = m.height * 0.62;
      const c = at(h);
      W.add(new THREE.CylinderGeometry(0.85, 0.6, 0.6, 12, 1, true), M(c.x, c.y, c.z), new THREE.Color(0.66, 0.52, 0.38));
      W.add(new THREE.CircleGeometry(0.84, 12).rotateX(-Math.PI / 2), M(c.x, c.y - 0.28, c.z), new THREE.Color(0.6, 0.48, 0.36));
      if (mi <= 1) firePoints.push(c.clone());
    }
    // flâmula no topo (comprida, tremulando para ré)
    F.push(streamer(spec.cls === 'galleon' ? 4.6 : 3.4, 0.5, top.clone().add(new THREE.Vector3(0, 0.3, 0))));
    // cordame: enxárcias com enfrechates
    if (!lowDetail) {
      const nSh = spec.cls === 'caravel' ? 3 : 4;
      for (const side of [1, -1]) {
        const feet: THREE.Vector3[] = [];
        for (let k = 0; k < nSh; k++) {
          const foot = shroudFoot(m.z - 0.6 + k * (1.4 / nSh), side);
          const head = at(m.height * (spec.cls === 'caravel' ? 0.85 : 0.6));
          R.add(spar(foot, head, 0.022, 0.022, 3));
          feet.push(foot);
        }
        const head = at(m.height * (spec.cls === 'caravel' ? 0.85 : 0.6));
        for (let h = 0.6; h < head.y - feet[0].y - 0.4; h += 0.55) {
          const a = feet[0].clone().lerp(head, h / (head.y - feet[0].y));
          const b = feet[nSh - 1].clone().lerp(head, h / (head.y - feet[nSh - 1].y));
          R.add(spar(a, b, 0.012, 0.012, 3));
        }
        // enxárcias do mastaréu
        if (spec.cls !== 'caravel') R.add(spar(at(m.height * 0.62).add(new THREE.Vector3(side * 0.8, 0, 0)), at(m.height * 0.95), 0.018, 0.018, 3));
      }
      // estai para vante
      const next = mi === 0 ? (spec.bowsprit ? new THREE.Vector3(0, H.top(0.99) + 1.5, H.z(1) + spec.bowsprit * 0.8) : new THREE.Vector3(0, H.top(0.99), H.z(0.99))) : at(0).setZ(spec.masts[mi - 1].z).setY(H.deck(H.t(spec.masts[mi - 1].z)) + 1.2);
      R.add(spar(at(m.height * 0.92), next, 0.03, 0.03, 4));
    }
    // velas
    for (const sp of m.sails) addSail(sp, m.z + (rakeDz * sp.y) / m.height, base, side0(mi), S, W, R, m, at, lowDetail);
  });
  function side0(mi: number) {
    return mi % 2 === 0 ? 1 : -1;
  }

  // gurupés + cevadeira
  if (spec.bowsprit) {
    const a = new THREE.Vector3(0, H.top(0.97) - 0.2, H.z(0.94));
    const b = new THREE.Vector3(0, a.y + spec.bowsprit * 0.42, H.z(1) + spec.bowsprit * 0.85);
    W.add(spar(a, b, 0.2, 0.09, 8), undefined, new THREE.Color(0.7, 0.56, 0.4));
    const c = a.clone().lerp(b, 0.72);
    const yard = spec.bowsprit * 0.55;
    W.add(spar(c.clone().add(new THREE.Vector3(-yard / 2, -0.3, 0)), c.clone().add(new THREE.Vector3(yard / 2, -0.3, 0)), 0.07, 0.07, 6), undefined, new THREE.Color(0.62, 0.5, 0.36));
    addSquareSail(S, c.z, c.y - 0.35, yard * 0.92, yard, yard * 0.45, 1);
  }

  // leme
  {
    const t = 0;
    const k = H.keel(0.02);
    const g = metricBox(0.22, H.deck(t) - k + 0.4, 1.0);
    W.add(g, M(0, (H.deck(t) + k) / 2, H.z(0) - 0.55), hullColors.body.clone().multiplyScalar(0.85));
    for (let i = 0; i < 3; i++) I.add(new THREE.BoxGeometry(0.28, 0.08, 0.9), M(0, k + 0.6 + i * 1.1, H.z(0) - 0.45));
  }
  // galeria e janelas de popa
  const sternZ = H.z(0) - 0.02;
  for (let l = 0; l < spec.aftcastle.levels; l++) {
    const y = H.deck(0) + 0.9 + l * 2.05;
    const hw = H.halfBeamAtY(0.01, y) * 0.8;
    const nw = spec.cls === 'galleon' ? 5 : 3;
    for (let i = 0; i < nw; i++) D.add(new THREE.PlaneGeometry(0.55, 0.75), M(-hw + ((i + 0.5) / nw) * hw * 2, y, sternZ - 0.02, 0, Math.PI, 0));
    if (spec.cls === 'galleon' && l >= 1) {
      W.add(metricBox(hw * 2.1, 0.12, 0.9), M(0, y - 0.6, sternZ - 0.45), hullColors.upper);
      for (let i = 0; i <= 10; i++) W.add(metricBox(0.06, 0.7, 0.06), M(-hw * 1.05 + (i / 10) * hw * 2.1, y - 0.25, sternZ - 0.85), hullColors.upper);
    }
  }
  // brasão pintado na popa
  W.add(new THREE.CircleGeometry(0.55, 16), M(0, H.deck(0) + 0.3 + spec.aftcastle.levels * 2.05, sternZ - 0.03, 0, Math.PI, 0), faction);
  // lanternas de popa
  if (spec.cls !== 'caravel') {
    const yl = H.top(0.01) + 0.2;
    for (const s of spec.cls === 'galleon' ? [-1, 0, 1] : [0]) {
      I.add(new THREE.CylinderGeometry(0.12, 0.2, 0.7, 6), M(s * 1.2, yl + 0.35, sternZ + 0.2));
      D.add(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 6), M(s * 1.2, yl + 0.35, sternZ + 0.2), new THREE.Color(1, 0.7, 0.3));
    }
  }
  // âncoras penduradas na proa
  for (const side of [1, -1]) {
    const t = 0.88;
    const y = H.deck(t) + 0.2;
    const x = side * (H.halfBeamAtY(t, y) + 0.12);
    const s = spec.length / 25;
    I.add(new THREE.CylinderGeometry(0.06 * s, 0.06 * s, 1.6 * s, 6), M(x, y - 0.6 * s, H.z(t), 0, 0, 0));
    I.add(new THREE.TorusGeometry(0.5 * s, 0.07 * s, 5, 10, Math.PI), M(x, y - 1.35 * s, H.z(t), 0, Math.PI / 2, Math.PI));
    W.add(metricBox(0.12 * s, 0.12 * s, 1.4 * s), M(x, y + 0.1, H.z(t)), hullColors.body);
  }
  // escada de acesso no costado (meia-nau) e pontos de embarque
  const boarding: ShipModel['boarding'] = [];
  // meia-nau, fora da faixa das enxárcias (quem salta a amurada não passa pelo cordame)
  const ladT = (() => {
    const z0 = H.z(0.47), clear = (z: number) => spec.masts.every((m) => z < m.z - 0.6 - 0.75 || z > m.z + 0.8 + 0.75);
    for (let d = 0; d < 4; d += 0.1) for (const z of [z0 - d, z0 + d]) if (clear(z)) return H.t(z);
    return 0.47;
  })();
  for (const side of [1, -1] as const) {
    const t = ladT;
    // degraus pregados no costado (salientes ~0,15 m, largos ao longo do casco)
    for (let k = 0; k < 7; k++) {
      const y = 0.25 + k * ((H.deck(t) + 0.9 - 0.25) / 6);
      W.add(metricBox(0.16, 0.07, 0.62), M(side * (H.halfBeamAtY(t, y) + 0.07), y, H.z(t)), hullColors.wale);
    }
    // banzos laterais seguindo o costado, trecho a trecho
    for (const dz of [-0.33, 0.33]) {
      const y1 = H.deck(t) + 0.95;
      for (let k = 0; k < 8; k++) {
        const ya = 0.2 + (k * (y1 - 0.2)) / 8, yb = 0.2 + ((k + 1) * (y1 - 0.2)) / 8;
        const a = new THREE.Vector3(side * (H.halfBeamAtY(t, ya) + 0.07), ya, H.z(t) + dz), b = new THREE.Vector3(side * (H.halfBeamAtY(t, yb) + 0.07), yb, H.z(t) + dz);
        W.add(spar(a, b, 0.032, 0.032, 5), undefined, hullColors.wale);
      }
    }
    boarding.push({ side, pos: new THREE.Vector3(side * (H.halfBeamAtY(t, H.deck(t) + 1) - 0.65), H.deck(t), H.z(t)) });
  }
  // cabrestante, escotilhas, barris
  {
    const t = 0.56;
    W.add(new THREE.CylinderGeometry(0.35, 0.45, 0.9, 10), M(0, H.deck(t) + 0.45, H.z(t)), hullColors.body);
    for (let k = 0; k < 4; k++) W.add(metricBox(0.07, 0.07, 1.6), M(0, H.deck(t) + 0.75, H.z(t), 0, (k * Math.PI) / 4, 0), hullColors.body);
    const t2 = 0.36;
    W.add(metricBox(1.6, 0.18, 1.3), M(0, H.deck(t2) + 0.09, H.z(t2)), hullColors.wale);
    for (let k = 0; k < 4; k++) D.add(metricBox(1.4, 0.02, 0.06), M(0, H.deck(t2) + 0.19, H.z(t2) - 0.5 + k * 0.33));
    for (let k = 0; k < (spec.cls === 'caravel' ? 2 : 4); k++) {
      const z = H.z(0.66 + k * 0.03);
      W.add(new THREE.CylinderGeometry(0.28, 0.24, 0.75, 10), M(H.halfBeamAtY(0.66, H.deck(0.66)) * 0.6, H.deck(0.66) + 0.38, z), new THREE.Color(0.55, 0.42, 0.3));
    }
  }
  // bandeira de popa (pavilhão)
  {
    const pole = new THREE.Vector3(0, H.top(0.0) + 0.1, H.z(0.0) + 0.3);
    W.add(spar(pole, pole.clone().add(new THREE.Vector3(0, 4.2, -0.6)), 0.06, 0.04, 6), undefined, hullColors.body);
    F.push(streamer(spec.length / 9, spec.length / 14, pole.clone().add(new THREE.Vector3(0, 3.8 - spec.length / 28, -0.6)), true));
  }
  firePoints.push(new THREE.Vector3(0, H.deck(0.3) + 0.4, H.z(0.3)), new THREE.Vector3(0, H.deck(0.7) + 0.4, H.z(0.7)));

  // bote auxiliar sobre o convés (naus e galeões)
  let boatSpot: THREE.Vector3 | null = null;
  if (spec.hasBoat) {
    const t = 0.44;
    boatSpot = new THREE.Vector3(0, H.deck(t) + 0.15, H.z(t) - 1);
  }

  // ---- postos no convés para tropas e arqueiros
  // Folga medida contra a geometria sólida real (amuradas inclinadas, antepara e escada dos castelos,
  // mastros, cabrestante, barris, escotilha, cordame): cada posto fica onde um homem em pé (2,2 m na
  // escala do jogo, braços, escudo, arco) cabe sem atravessar nada.
  const obst = new DeckObstacles([W, D, I, R]);
  const walkMemo = new Map<number, number>();
  let walkZ0 = 0, walkZ1 = 0;
  const slots: DeckSlot[] = [];
  const nTroop = spec.capacity;
  const aftEnd = spec.aftcastle.len / L, foreStart = spec.forecastle ? 1 - spec.forecastle.len / L : 0.97;
  {
    // candidatos no convés principal (entre os castelos), numa grade fina
    const cand: { p: THREE.Vector3; clear: number }[] = [];
    const z0 = H.z(aftEnd + 0.015), z1 = H.z(foreStart - 0.015);
    for (let z = z0; z <= z1; z += 0.3) {
      const t = H.t(z), y = H.deck(t);
      const hb = H.halfBeamAtY(t, y + 1.0);
      for (let x = -hb + 0.3; x <= hb - 0.3; x += 0.25) {
        const clear = Math.min(obst.clearance(x, y, z), hb - Math.abs(x) + 0.1);
        cand.push({ p: new THREE.Vector3(x, y, z), clear });
      }
    }
    // escolha gulosa: maior folga primeiro, sem dois postos colados (1,15 m entre centros)
    const pick = (need: number, minClear: number) => {
      cand.sort((p, q) => q.clear - p.clear || p.p.z - q.p.z);
      for (const c of cand) {
        if (slots.length >= need) break;
        if (c.clear < minClear) break;
        if (slots.some((sl) => Math.hypot(sl.pos.x - c.p.x, sl.pos.z - c.p.z) < 1.15)) continue;
        slots.push({ pos: c.p.clone(), kind: 'troop', yaw: 0, clear: c.clear });
      }
    };
    for (const m of [0.75, 0.6, 0.48, 0.36, 0]) pick(nTroop, m);
    walkZ0 = Math.min(z0, z1);
    walkZ1 = Math.max(z0, z1);
    // da popa para a proa (ordem estável para quem distribui as tropas)
    slots.sort((p, q) => p.pos.z - q.pos.z || p.pos.x - q.pos.x);
  }
  // arqueiros: junto às amuradas e no topo dos castelos, recuados até caberem
  // (no castelo de popa, desce um nível quando o topo é apertado demais para o arco)
  for (let a = 0; a < spec.archerSlots; a++) {
    const side = a % 2 === 0 ? 1 : -1;
    const levels = a < 2 ? Array.from({ length: spec.aftcastle.levels }, (_, i) => spec.aftcastle.levels - i) : [0];
    let pick: { x: number; y: number; z: number; c: number } | null = null;
    for (const lvl of levels) {
      let t: number, y: number;
      if (a < 2) {
        const hi = aftEnd * (1 - (lvl - 1) * 0.22), lo = lvl < spec.aftcastle.levels ? aftEnd * (1 - lvl * 0.22) : 0;
        t = lo > 0 ? (lo + hi) / 2 : hi * 0.55;
        y = H.deck(t) + lvl * 2.05;
      } else if (a < 4 && spec.forecastle) {
        t = 1 - (spec.forecastle.len / L) * 0.45;
        y = H.deck(t) + spec.forecastle.levels * 1.9;
      } else {
        t = 0.3 + (Math.floor(a / 2) / Math.max(1, spec.archerSlots / 2)) * 0.45;
        y = H.deck(t);
      }
      // procura em volta do ponto nominal (junto à amurada) o lugar com folga, preferindo ficar perto dele
      const z0 = H.z(t);
      let best = { x: side * (H.halfBeamAtY(t, y + 0.6) - 0.55), z: z0, c: -1, score: -1e9 };
      for (let dz = -1.6; dz <= 1.6; dz += 0.2) {
        const z = z0 + dz, tz = H.t(z);
        // mesmo piso (castelo ou convés) no ponto testado
        const floor = a < 2 ? H.deck(tz) + lvl * 2.05 : a < 4 && spec.forecastle ? H.deck(tz) + spec.forecastle.levels * 1.9 : H.deck(tz);
        if (Math.abs(floor - y) > 0.25) continue;
        if (a < 2 && tz > aftEnd * (1 - (lvl - 1) * 0.22) - 0.02) continue;
        if (a < 2 && lvl < spec.aftcastle.levels && tz < aftEnd * (1 - lvl * 0.22) + 0.02) continue; // sob o nível de cima (coberto)
        if (a >= 2 && a < 4 && spec.forecastle && tz < foreStart + 0.02) continue;
        const hb = H.halfBeamAtY(tz, y + 0.6);
        for (let x = hb - 0.45; x > 0.2; x -= 0.1) {
          const c = Math.min(obst.clearance(side * x, y, z), hb - x + 0.1);
          if (slots.some((sl) => Math.abs(sl.pos.y - y) < 0.5 && Math.hypot(sl.pos.x - side * x, sl.pos.z - z) < 1.0)) continue;
          const score = Math.min(c, 0.7) * 3 - Math.abs(dz) * 0.25 - (hb - x) * 0.3;
          if (score > best.score) best = { x: side * x, z, c, score };
        }
      }
      if (!pick || best.c > pick.c) pick = { x: best.x, y, z: best.z, c: best.c };
      if (best.c >= 0.5) break;
    }
    slots.push({ pos: new THREE.Vector3(pick!.x, pick!.y, pick!.z), kind: 'archer', yaw: (side * Math.PI) / 2, clear: pick!.c });
  }

  // ---- montagem
  const group = new THREE.Group();
  const detail = new THREE.Group();
  const hullMat = mats.wood.clone();
  const hu = { uDamage: { value: 0 } };
  hullMat.userData.u = hu;
  patchMaterial(
    hullMat,
    {},
    (shader) => {
      shader.uniforms.uDamage = hu.uDamage;
      shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nuniform float uDamage;');
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // marcas de dano: chamuscados e rombos escuros progressivos
  vec3 wp = vWorldPosCS;
  float n = texture2D(uNoise, vec2(wp.x + wp.z, wp.y) * 0.21).r * 0.7 + texture2D(uNoise, (wp.xz + wp.y) * 0.9).g * 0.3;
  float burn = smoothstep(1.0 - uDamage * 0.75, 1.02 - uDamage * 0.75, n);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.05, 0.04), burn * 0.9);
}`,
      );
    },
    'hull',
  );
  const add = (b: Bucket, mat: THREE.Material, target: THREE.Group, shadow = true) => {
    const g = b.build();
    if (!g) return null;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    target.add(m);
    return m;
  };
  add(W, hullMat, group);
  // acessórios estáticos (madeira escura, ferragens, cordame) numa malha só: cor por vértice
  const F2 = new Bucket();
  const tint = (b: Bucket, c: THREE.Color) => {
    for (const g of b.parts) {
      const col = g.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * c.r, col.getY(i) * c.g, col.getZ(i) * c.b);
      F2.parts.push(g);
    }
  };
  tint(D, (mats.dark as THREE.MeshStandardMaterial).color);
  tint(I, (mats.iron as THREE.MeshStandardMaterial).color.clone().multiplyScalar(1.6));
  tint(R, (mats.rope as THREE.MeshStandardMaterial).color);
  add(F2, mats.fittings, group, false);
  const sailMat = createSailMaterial(f);
  const sailGeo = mergeGeometries(S)!;
  const sails = new THREE.Mesh(sailGeo, sailMat);
  sails.castShadow = true;
  sails.receiveShadow = true;
  group.add(sails);
  const flags = new THREE.Mesh(mergeGeometries(F)!, createFlagMaterial(f));
  detail.add(flags);
  group.add(detail);
  // velas, bandeiras e cordame não detêm flechas (lona/cabos finos); casco, mastros e castelos sim
  detail.userData.noBlock = true;
  sails.userData.noBlock = true;
  return {
    group,
    detail,
    sails,
    sailMat,
    hullMat,
    gunports,
    slots,
    stairs,
    boarding,
    firePoints,
    boatSpot,
    deckY: (z) => H.deck(H.t(z)),
    halfBeamAt: (z, y) => H.halfBeamAtY(H.t(z), y),
    deckWalk: (x, z) => {
      if (z < walkZ0 || z > walkZ1) return null;
      const t = H.t(z), y = H.deck(t);
      if (Math.abs(x) > H.halfBeamAtY(t, y + 1.0) - 0.42) return null;
      // folga medida contra a geometria real (memo em grade de 0,2 m; o corpo tem ~0,3 m de raio)
      const k = Math.round(x * 5) * 10007 + Math.round(z * 5);
      let c = walkMemo.get(k);
      if (c === undefined) walkMemo.set(k, (c = obst.clearance(Math.round(x * 5) / 5, y, Math.round(z * 5) / 5)));
      return c >= 0.32 ? y : null;
    },
    spec,
  };
}

/** Bandeira/flâmula ao longo de -Z a partir do ponto de içar, com atributo aFlag (0 na tralha, 1 na ponta). */
function streamer(len: number, h: number, at: THREE.Vector3, rect = false): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(len, h, 12, 2);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const k = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) + len / 2) / len; // 0 tralha .. 1 ponta
    k[i] = u;
    const y = p.getY(i) * (rect ? 1 : 1 - u * 0.85);
    p.setXYZ(i, 0, y - h / 2, -u * len);
  }
  g.setAttribute('aFlag', new THREE.BufferAttribute(k, 1));
  g.computeVertexNormals();
  g.translate(at.x, at.y, at.z);
  return g.toNonIndexed();
}

// ---------------------------------------------------------------- velas
function sailAttr(g: THREE.BufferGeometry, fn: (x: number, y: number, u: number, v: number) => [number, number, number]) {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) a.set(fn(p.getX(i), p.getY(i), uv.getX(i), uv.getY(i)), i * 3);
  g.setAttribute('aSail', new THREE.BufferAttribute(a, 3));
  return g;
}

/** Vela redonda: trapézio entre duas vergas, inflada para vante (+Z). */
function addSquareSail(S: THREE.BufferGeometry[], z: number, yTop: number, wTop: number, wBot: number, h: number, depthK = 1) {
  const g = new THREE.PlaneGeometry(1, 1, 10, 8);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5; // v=1 topo
    const w = wBot + (wTop - wBot) * v;
    const bulge = Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.85 * (1 - v)) * 0.95) * h * 0.16 * depthK;
    p.setXYZ(i, (u - 0.5) * w, yTop - (1 - v) * h, z + bulge);
  }
  g.computeVertexNormals();
  sailAttr(g, (_x, _y, u, v) => [Math.sin(Math.PI * u) * (1 - v) * 0.9, 0, 0.35]);
  S.push(g.toNonIndexed());
}

function addSail(
  sp: SailSpec,
  z: number,
  deck: number,
  side: number,
  S: THREE.BufferGeometry[],
  W: Bucket,
  R: Bucket,
  m: { height: number; z: number },
  at: (h: number) => THREE.Vector3,
  lowDetail: boolean,
) {
  const yardCol = new THREE.Color(0.62, 0.5, 0.36);
  if (sp.kind === 'square') {
    const yTop = deck + sp.y + sp.h;
    W.add(spar(new THREE.Vector3(-sp.w0 / 2 - 0.4, yTop + 0.15, z), new THREE.Vector3(sp.w0 / 2 + 0.4, yTop + 0.15, z), 0.1, 0.1, 6), undefined, yardCol);
    W.add(spar(new THREE.Vector3(-sp.w1 / 2 - 0.3, deck + sp.y - 0.05, z + 0.25), new THREE.Vector3(sp.w1 / 2 + 0.3, deck + sp.y - 0.05, z + 0.25), 0.08, 0.08, 6), undefined, yardCol);
    addSquareSail(S, z + 0.12, yTop, sp.w0, sp.w1, sp.h);
    if (!lowDetail) for (const s of [1, -1]) R.add(spar(new THREE.Vector3((s * sp.w0) / 2, yTop + 0.15, z), at(Math.min(m.height, sp.y + sp.h + 1.6)), 0.015, 0.015, 3));
  } else {
    // vela latina: verga inclinada (ponta de vante baixa), triângulo punho-pena-escota
    const len = sp.len;
    const ang = Math.atan2(sp.drop * 0.72, len);
    const cx = 0, cy = deck + sp.y + sp.drop * 0.62;
    const fore = new THREE.Vector3(cx, cy - Math.sin(ang) * len * 0.42, z + Math.cos(ang) * len * 0.42);
    const peak = new THREE.Vector3(cx, cy + Math.sin(ang) * len * 0.58, z - Math.cos(ang) * len * 0.58);
    W.add(spar(fore, peak, 0.08, 0.05, 6), undefined, yardCol);
    const clew = new THREE.Vector3(0, deck + sp.y + 0.2, z - len * 0.38);
    const g = new THREE.BufferGeometry();
    const N = 10;
    const pos: number[] = [], uv: number[] = [], sail: number[] = [];
    // grade triangular: linhas da verga (topo) para o pé (escota)
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N - i; j++) {
        const a = i / N, b = j / N; // a: ao longo da verga a partir de fore; b: para a escota
        const pt = fore.clone().multiplyScalar(1 - a - b).add(peak.clone().multiplyScalar(a)).add(clew.clone().multiplyScalar(b));
        const bulge = Math.sin(Math.PI * Math.min(1, (a + b))) * b * (1 - b) * 4 * 0.9 * (sp.drop / 8);
        pos.push(pt.x + side * bulge, pt.y, pt.z);
        uv.push(0.05 + (1 - pt.z / len - 0.5 * 0) * 0 + a * 0.9 + b * 0.1, 0.95 - b * 0.9 + a * 0.1);
        sail.push(b * (1 - b) * 4 * Math.min(1, a + b) * 0.8, side * 0.45, 0);
      }
    const idx: number[] = [];
    const id = (i: number, j: number) => {
      let k = 0;
      for (let r = 0; r < i; r++) k += N - r + 1;
      return k + j;
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N - i; j++) {
        idx.push(id(i, j), id(i + 1, j), id(i, j + 1));
        if (j < N - i - 1) idx.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aSail', new THREE.Float32BufferAttribute(sail, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    S.push(g.toNonIndexed());
    if (!lowDetail) {
      R.add(spar(clew, new THREE.Vector3(side * 1.5, deck + 1.1, clew.z - 1.2), 0.015, 0.015, 3));
      R.add(spar(fore, new THREE.Vector3(0, deck + 1.0, fore.z + 0.5), 0.02, 0.02, 3));
    }
  }
}
