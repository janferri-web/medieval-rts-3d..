import * as THREE from 'three';
import { GeoBucket, box, coneRoof, gableRoof, gableWall, tube, archedWall } from './GeoKit';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';
import type { CastleTextures } from './Castle';
import type { BuildingId } from './BuildingTypes';

/** material de sombra (corte da obra) por uniform de corte */
export const BUILD_DEPTH = new WeakMap<object, THREE.MeshDepthMaterial>();

/** metros por repetição de textura */
const T = { stone: 3.2, roof: 2.4, wood: 2, plaster: 2.2 };

export type BMatKey = 'stone' | 'plaster' | 'wood' | 'timber' | 'roof' | 'thatch' | 'dark' | 'iron' | 'cloth' | 'straw';

/**
 * Materiais de um edifício. Todos compartilham o mesmo programa de sombreador; cada edifício tem sua
 * própria instância (uniform `uCut`, altura de mundo acima da qual nada é desenhado) — a construção
 * revela o edifício de baixo para cima: fundação, paredes e, por último, o telhado.
 */
export function makeBuildingMaterials(tex: CastleTextures, cut: { value: number }, base: number): Record<BMatKey, THREE.MeshStandardMaterial> {
  const mk = (o: THREE.MeshStandardMaterialParameters, dirt = true) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.88, ...o });
    patchMaterial(m, {}, (shader) => {
      shader.uniforms.uCut = cut;
      shader.uniforms.uBase = { value: base };
      shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nuniform float uCut;\nuniform float uBase;');
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // construção: some acima do nível já erguido; a borda recém-assentada fica um pouco mais clara (argamassa fresca)
  float cutN = (texture2D(uNoise, vWorldPosCS.xz * 0.35).g - 0.5) * 0.25;
  if (vWorldPosCS.y > uCut + cutN) discard;
  diffuseColor.rgb *= 1.0 + 0.12 * (1.0 - smoothstep(0.0, 0.35, uCut + cutN - vWorldPosCS.y)) * step(uCut, uBase + 60.0);
  ${dirt ? `float g = 1.0 - smoothstep(0.0, 1.4, vWorldPosCS.y - uBase);
  float n = texture2D(uNoise, vWorldPosCS.xz * 0.15 + vWorldPosCS.y * 0.05).r;
  diffuseColor.rgb *= mix(1.0, 0.74, g * (0.6 + 0.4 * n));` : ''}
}`,
      );
    }, 'building');
    return m;
  };
  const [sA, sN] = tex.stone, [rA, rN] = tex.roof, [wA, wN] = tex.wood, [pA, pN] = tex.plaster;
  // sombra que respeita o corte da obra
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.uCut = cut;
    sh.vertexShader = replaceChunk('varying vec3 vWorldPosB;\n' + sh.vertexShader, '#include <project_vertex>', '#include <project_vertex>\nvWorldPosB = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = replaceChunk('varying vec3 vWorldPosB;\nuniform float uCut;\n' + sh.fragmentShader, 'void main() {', 'void main() {\n  if (vWorldPosB.y > uCut) discard;');
  };
  depth.customProgramCacheKey = () => 'building-cut-depth';
  BUILD_DEPTH.set(cut, depth);
  return {
    stone: mk({ map: sA, normalMap: sN }),
    plaster: mk({ map: pA, normalMap: pN, roughness: 0.95 }),
    wood: mk({ map: wA, normalMap: wN, roughness: 0.85 }),
    timber: mk({ map: wA, normalMap: wN, color: 0x5e4f40, roughness: 0.9 }),
    roof: mk({ map: rA, normalMap: rN, roughness: 0.75 }, false),
    thatch: mk({ map: wA, normalMap: wN, color: 0xa38a5a, roughness: 1 }, false),
    dark: mk({ color: 0x0e0f12, roughness: 0.45 }, false),
    iron: mk({ color: 0x2b2b2d, roughness: 0.5, metalness: 0.7 }, false),
    cloth: mk({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }, false),
    straw: mk({ color: 0xc2a45e, roughness: 1 }, false),
  };
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(s, s, s));

/** Coleção de baldes por material (uma malha por material no final). */
export class Kit {
  readonly b: Record<BMatKey, GeoBucket> = {
    stone: new GeoBucket(T.stone), plaster: new GeoBucket(T.plaster), wood: new GeoBucket(T.wood), timber: new GeoBucket(T.wood),
    roof: new GeoBucket(T.roof), thatch: new GeoBucket(T.wood), dark: new GeoBucket(1), iron: new GeoBucket(1), cloth: new GeoBucket(1), straw: new GeoBucket(1),
  };
  /** retângulos ocupados (local): [cx, cz, hw, hd] */
  readonly blocks: [number, number, number, number][] = [];
  /** pontos locais de interesse */
  readonly points: Record<string, THREE.Vector3> = {};
  /** pontos de fogo/fumaça (forja, chaminés) */
  readonly smoke: THREE.Vector3[] = [];

  add(k: BMatKey, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    this.b[k].add(g, m);
  }
  box(k: BMatKey, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    const tile = this.b[k].tile;
    this.b[k].add(box(w, h, d, tile), M(x, y, z, ry, rx, rz));
  }
  /** pano colorido (toldo, estandarte) com cor por vértice */
  clothQuad(w: number, d: number, color: THREE.Color, m: THREE.Matrix4, sag = 0.12) {
    const g = new THREE.PlaneGeometry(w, d, 6, 2).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, -sag * Math.sin((p.getX(i) / w + 0.5) * Math.PI));
    g.computeVertexNormals();
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const stripe = Math.floor((p.getX(i) / w + 0.5) * 6) % 2 ? 1 : 0.82;
      c[i * 3] = color.r * stripe;
      c[i * 3 + 1] = color.g * stripe;
      c[i * 3 + 2] = color.b * stripe;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.applyMatrix4(m);
    this.clothParts.push(g);
  }
  clothParts: THREE.BufferGeometry[] = [];

  build(mats: Record<BMatKey, THREE.MeshStandardMaterial>, castShadow = true, depth?: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    for (const k of Object.keys(this.b) as BMatKey[]) {
      if (k === 'cloth') continue;
      const geo = this.b[k].build();
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mats[k]);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      if (depth) mesh.customDepthMaterial = depth;
      g.add(mesh);
    }
    if (this.clothParts.length) {
      const parts = this.clothParts.map((p) => (p.index ? p.toNonIndexed() : p));
      for (const p of parts) if (!p.getAttribute('uv')) p.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.getAttribute('position').count * 2), 2));
      const geo = mergeSimple(parts);
      const mesh = new THREE.Mesh(geo, mats.cloth);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      g.add(mesh);
    }
    return g;
  }

  // ------------------------------------------------------------------ elementos arquitetônicos
  /** janela: vão escuro, moldura de madeira e venezianas abertas (na face +z local do edifício após rot) */
  window(x: number, y: number, z: number, ry: number, w = 0.9, h = 1.1) {
    const m = (lx: number, ly: number, lz: number, r = 0) => M(lx, ly, lz, r).premultiply(M(x, y, z, ry));
    this.add('dark', box(w, h, 0.08, 1), m(0, 0, 0.02));
    this.add('timber', box(w + 0.24, 0.12, 0.16, T.wood), m(0, h / 2 + 0.06, 0.05));
    this.add('timber', box(w + 0.3, 0.12, 0.2, T.wood), m(0, -h / 2 - 0.06, 0.07));
    this.add('timber', box(0.1, h, 0.14, T.wood), m(0, 0, 0.05));
    for (const s of [1, -1]) {
      this.add('timber', box(0.12, h + 0.12, 0.16, T.wood), m(s * (w / 2 + 0.06), 0, 0.05));
      this.add('wood', box(w / 2, h, 0.05, T.wood), m(s * (w / 2 + 0.06 + w / 4), 0, 0.22, s * 0.35));
    }
  }
  /** porta de tábuas com moldura e lintel */
  door(x: number, z: number, ry: number, w = 1.3, h = 2.2, y = 0) {
    const m = (lx: number, ly: number, lz: number) => M(lx, ly, lz).premultiply(M(x, y, z, ry));
    this.add('wood', box(w, h, 0.09, T.wood), m(0, h / 2, 0.03));
    this.add('timber', box(w + 0.36, 0.2, 0.24, T.wood), m(0, h + 0.1, 0.08));
    for (const s of [1, -1]) this.add('timber', box(0.18, h, 0.22, T.wood), m(s * (w / 2 + 0.09), h / 2, 0.08));
    for (const yy of [0.5, h - 0.5]) this.add('iron', box(w * 0.8, 0.06, 0.03, 1), m(0, yy, 0.09));
    this.add('stone', box(w + 0.6, 0.18, 0.7, T.stone), m(0, 0.09, 0.4));
  }
  /**
   * Bloco enxaimel: embasamento de pedra, paredes rebocadas com estrutura de madeira aparente
   * (postes, travessas, escoras em cruz de santo André) e telhado de duas águas com empenas.
   * Cumeeira ao longo de x. (x, z) = centro, y0 = base.
   */
  timberBlock(o: { x: number; z: number; w: number; d: number; y0?: number; plinth?: number; wallH: number; roofH: number; over?: number; roof?: 'roof' | 'thatch'; stoneWalls?: boolean; ry?: number; windows?: number; chimney?: number }) {
    const y0 = o.y0 ?? 0, pl = o.plinth ?? 0.6, ry = o.ry ?? 0;
    const base = M(o.x, y0, o.z, ry);
    const at = (g: THREE.BufferGeometry, k: BMatKey, lx: number, ly: number, lz: number, r = 0) => this.add(k, g, M(lx, ly, lz, r).premultiply(base));
    const { w, d, wallH } = o;
    at(box(w + 0.3, pl, d + 0.3, T.stone), 'stone', 0, pl / 2 - 0.3, 0);
    const wy = pl - 0.3;
    at(box(w, wallH, d, o.stoneWalls ? T.stone : T.plaster), o.stoneWalls ? 'stone' : 'plaster', 0, wy + wallH / 2, 0);
    if (!o.stoneWalls) {
      // estrutura de madeira aparente nas quatro faces
      const beam = (bw: number, bh: number, bd: number, lx: number, ly: number, lz: number, r = 0, rz = 0) => this.add('timber', box(bw, bh, bd, T.wood), M(lx, ly, lz, r, 0, rz).premultiply(base));
      for (const [side, len, axis] of [[1, w, 'x'], [-1, w, 'x'], [1, d, 'z'], [-1, d, 'z']] as [number, number, 'x' | 'z'][]) {
        const off = (axis === 'x' ? d : w) / 2 + 0.06;
        const r = axis === 'x' ? 0 : Math.PI / 2;
        const P = (t: number, y: number) => (axis === 'x' ? [t, y, side * off] : [side * off, y, t]) as [number, number, number];
        beam(len + 0.1, 0.22, 0.16, ...P(0, wy + 0.11), r);
        beam(len + 0.1, 0.2, 0.16, ...P(0, wy + wallH - 0.1), r);
        beam(len, 0.14, 0.14, ...P(0, wy + wallH * 0.52), r);
        const n = Math.max(2, Math.round(len / 1.5));
        for (let i = 0; i <= n; i++) {
          const t = -len / 2 + (i / n) * len;
          beam(0.18, wallH, 0.17, ...P(t, wy + wallH / 2), r);
          if (i < n && i % 2 === 0) {
            const bw = len / n, bh = wallH * 0.48;
            const ang = Math.atan2(bh, bw);
            const L = Math.hypot(bw, bh);
            for (const s of [1, -1]) {
              const [px, py, pz] = P(t + bw / 2, wy + wallH * 0.26);
              this.add('timber', box(L, 0.12, 0.13, T.wood), M(px, py, pz, r, 0, s * ang).premultiply(base));
            }
          }
        }
      }
    }
    // telhado + empenas
    const rk: BMatKey = o.roof ?? 'roof';
    at(gableRoof(w, d, o.roofH, o.over ?? 0.6, T.roof), rk, 0, wy + wallH, 0);
    for (const s of [1, -1]) {
      at(gableWall(d, o.roofH, 0.2, o.stoneWalls ? T.stone : T.plaster), o.stoneWalls ? 'stone' : 'plaster', s * (w / 2 - 0.1), wy + wallH, 0, Math.PI / 2);
      if (!o.stoneWalls) {
        // pendural e escoras da empena
        this.add('timber', box(0.16, o.roofH * 0.95, 0.14, T.wood), M(s * (w / 2 + 0.03), wy + wallH + o.roofH * 0.47, 0, Math.PI / 2).premultiply(base));
        for (const k of [1, -1]) {
          const L = Math.hypot(d / 2, o.roofH) * 0.92;
          this.add('timber', box(L, 0.16, 0.14, T.wood), M(s * (w / 2 + 0.03), wy + wallH + o.roofH * 0.47, k * d / 4, Math.PI / 2, -k * Math.atan2(o.roofH, d / 2)).premultiply(base));
        }
      }
    }
    // cumeeira
    at(box(w + (o.over ?? 0.6) * 2 + 0.1, 0.22, 0.3, T.wood), 'timber', 0, wy + wallH + o.roofH + 0.02, 0);
    if (o.chimney !== undefined) {
      at(box(0.9, o.roofH + 1.6, 0.9, T.stone), 'stone', o.chimney, wy + wallH + (o.roofH + 1.6) / 2 - 0.2, d * 0.15);
      at(box(1.1, 0.18, 1.1, T.stone), 'stone', o.chimney, wy + wallH + o.roofH + 1.4, d * 0.15);
      this.smoke.push(new THREE.Vector3(o.chimney, wy + wallH + o.roofH + 1.6, d * 0.15).applyMatrix4(base));
    }
    // janelas nas faces longas
    const nw = o.windows ?? Math.max(1, Math.floor(w / 3));
    for (const s of [1, -1])
      for (let i = 0; i < nw; i++) {
        const x = -w / 2 + ((i + 0.5) / nw) * w;
        const p = new THREE.Vector3(x, wy + wallH * 0.55, s * (d / 2 + 0.02)).applyMatrix4(base);
        this.window(p.x, p.y, p.z, ry + (s > 0 ? 0 : Math.PI));
      }
    return wy;
  }
  /** cerca de tábuas (polilinha local) */
  fence(pts: [number, number][], h = 1.1) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
      const n = Math.max(1, Math.round(L / 2));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        this.box('timber', 0.14, h + 0.2, 0.14, ax + (bx - ax) * t, (h + 0.2) / 2 - 0.1, az + (bz - az) * t);
      }
      for (const y of [h * 0.45, h * 0.9]) this.add('wood', box(L, 0.12, 0.05, T.wood), M((ax + bx) / 2, y, (az + bz) / 2, -ang));
    }
  }
  barrel(x: number, z: number, y = 0, s = 1) {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(new THREE.Vector2((0.3 + 0.06 * Math.sin(Math.PI * t)) * s, t * 0.9 * s));
    }
    this.add('wood', new THREE.LatheGeometry(pts, 12), M(x, y, z));
    for (const yy of [0.12, 0.78]) this.add('iron', tube(0.33 * s, 0.33 * s, 0.05, 12, 1), M(x, y + yy * s, z));
  }
  crate(x: number, z: number, s = 0.7, y = 0, ry = 0) {
    this.box('wood', s, s, s, x, y + s / 2, z, ry);
    this.box('timber', s + 0.04, 0.08, s + 0.04, x, y + s - 0.04, z, ry);
    this.box('timber', s + 0.04, 0.08, s + 0.04, x, y + 0.04, z, ry);
  }
  sack(x: number, z: number, y = 0, ry = 0) {
    const g = new THREE.SphereGeometry(0.32, 8, 6);
    g.scale(1, 1.25, 0.85);
    this.add('straw', g, M(x, y + 0.36, z, ry));
  }
  hay(x: number, z: number, y = 0, ry = 0) {
    this.add('straw', box(1.1, 0.5, 0.55, 1), M(x, y + 0.25, z, ry));
  }
}

function mergeSimple(parts: THREE.BufferGeometry[]) {
  let n = 0;
  for (const p of parts) n += p.getAttribute('position').count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    const c = p.getAttribute('position').count;
    pos.set(p.getAttribute('position').array as Float32Array, o * 3);
    nrm.set(p.getAttribute('normal').array as Float32Array, o * 3);
    uv.set(p.getAttribute('uv').array as Float32Array, o * 2);
    col.set(p.getAttribute('color').array as Float32Array, o * 3);
    o += c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

// ====================================================================== modelos
/** Monta o modelo de um edifício no referencial local (frente = +z, base em y = 0). */
export function buildingKit(id: BuildingId, kingdom: THREE.Color, opts: { pierLen?: number } = {}): Kit {
  const k = new Kit();
  switch (id) {
    case 'house': {
      k.timberBlock({ x: 0, z: 0, w: 6.4, d: 5.2, wallH: 3.0, roofH: 2.9, over: 0.55, roof: 'thatch', windows: 2, chimney: -2.2 });
      k.door(0.9, 2.7, 0, 1.1, 2.0, 0.3);
      // lenha empilhada e barril
      for (let i = 0; i < 4; i++) k.add('timber', tube(0.12, 0.12, 1.2, 6, 1), M(-3.6, 0.15 + i * 0.22, -1 + (i % 2) * 0.13, 0, 0, Math.PI / 2));
      k.barrel(2.9, 3.1);
      k.fence([[-4, 4.2], [-1, 4.2]], 0.8);
      k.blocks.push([0, 0, 3.5, 2.9]);
      k.points.door = new THREE.Vector3(0.9, 0, 3.6);
      break;
    }
    case 'barracks': {
      // casa da guarda: térreo de pedra, pavimento superior enxaimel, pátio de treino cercado
      const wy = k.timberBlock({ x: -1, z: -3.2, w: 15, d: 7.2, wallH: 3.2, roofH: 3.4, over: 0.6, stoneWalls: true, windows: 0 });
      k.timberBlock({ x: -1, z: -3.2, y0: wy + 3.2 - 0.3, plinth: 0.3, w: 15.4, d: 7.6, wallH: 2.6, roofH: 3.6, over: 0.7, windows: 5, chimney: 5.5 });
      for (const x of [-6, -3, 3, 6]) k.window(x - 1, wy + 1.8, -3.2 + 3.62, 0, 0.7, 0.9);
      k.door(-1, 0.42, 0, 1.8, 2.5, 0.3);
      // escudos com as cores do reino na fachada
      for (const x of [-4.5, 2.5]) k.clothQuad(0.9, 1.1, kingdom, M(x - 1, wy + 2.4, 0.5, 0, Math.PI / 2), 0.04);
      k.fence([[-9, 1.5], [-9, 7.6], [8, 7.6], [8, 1.5]], 1.0);
      // bonecos de treino (palha) e cavaletes de armas
      for (const x of [-5, -1.5, 2]) {
        k.box('timber', 0.14, 2.0, 0.14, x, 1.0, 5.2);
        k.box('timber', 1.0, 0.12, 0.12, x, 1.45, 5.2);
        const g = new THREE.SphereGeometry(0.32, 8, 6);
        g.scale(0.9, 1.4, 0.7);
        k.add('straw', g, M(x, 1.2, 5.2));
        k.add('straw', new THREE.SphereGeometry(0.2, 8, 6), M(x, 1.85, 5.2));
      }
      for (let i = 0; i < 5; i++) {
        k.box('iron', 0.04, 2.2, 0.04, 5 + i * 0.3, 1.1, 3.0, 0, 0.12);
      }
      k.box('timber', 1.8, 0.1, 0.12, 5.6, 1.6, 3.1);
      k.barrel(6.8, 5.8);
      k.blocks.push([-1, -3.2, 8.1, 4.2], [-9, 4.5, 0.2, 3.2], [8, 4.5, 0.2, 3.2], [-0.5, 7.6, 8.6, 0.2]);
      k.points.door = new THREE.Vector3(-1, 0, 1.4);
      k.points.yard = new THREE.Vector3(0, 0, 4.5);
      break;
    }
    case 'stable': {
      // celeiro de tábuas com portões largos, baias laterais, feno e piquete
      const W2 = 13, D2 = 8;
      k.box('stone', W2 + 0.3, 0.5, D2 + 0.3, 0, 0.05, -2.5);
      k.box('wood', W2, 3.4, D2, 0, 0.3 + 1.7, -2.5);
      for (const x of [-W2 / 2, -2.2, 2.2, W2 / 2]) for (const z of [-2.5 - D2 / 2, -2.5 + D2 / 2]) k.box('timber', 0.3, 3.5, 0.3, x, 2.05, z);
      k.add('roof', gableRoof(W2, D2, 3.6, 0.7, T.roof), M(0, 3.7, -2.5));
      for (const s of [1, -1]) k.add('wood', gableWall(D2, 3.6, 0.2, T.wood), M(s * (W2 / 2 - 0.1), 3.7, -2.5, Math.PI / 2));
      k.box('timber', W2 + 1.6, 0.22, 0.3, 0, 7.32, -2.5);
      // portões duplos abertos
      k.box('dark', 3.4, 3.0, 0.1, 0, 1.8, -2.5 + D2 / 2 + 0.02);
      for (const s of [1, -1]) {
        k.add('wood', box(1.7, 3.0, 0.1, T.wood), M(s * 2.6, 1.8, -2.5 + D2 / 2 + 0.9, s * 1.1));
        k.add('timber', box(1.7, 0.12, 0.12, T.wood), M(s * 2.6, 1.3, -2.5 + D2 / 2 + 0.95, s * 1.1, 0, s * 0.9));
      }
      // telheiro lateral com baias
      k.add('roof', gableRoof(4.5, 2.6, 0.6, 0.3, T.roof), M(-W2 / 2 - 1.6, 2.6, -2.5, Math.PI / 2));
      for (const z of [-5.5, -2.5, 0.5]) k.box('timber', 0.18, 2.6, 0.18, -W2 / 2 - 2.7, 1.3, z + 1.5);
      for (const z of [-4, -1]) k.box('wood', 2.4, 1.2, 0.08, -W2 / 2 - 1.5, 0.9, z);
      for (const [x, z] of [[4.5, 3.5], [5.6, 3.2], [5.0, 4.4]] as [number, number][]) k.hay(x, z, 0, x);
      k.hay(5.1, 3.6, 0.5, 0.4);
      // cocho
      k.box('wood', 2.2, 0.5, 0.6, -3.8, 0.25, 4.6);
      k.box('dark', 2.0, 0.05, 0.45, -3.8, 0.47, 4.6);
      k.fence([[-8.5, 1.8], [-8.5, 7], [8.5, 7], [8.5, 1.8]], 1.15);
      k.blocks.push([0, -2.5, 6.8, 4.3], [-W2 / 2 - 1.6, -2.5, 1.3, 3], [-8.5, 4.4, 0.2, 2.6], [8.5, 4.4, 0.2, 2.6], [0, 7, 8.6, 0.2]);
      k.points.door = new THREE.Vector3(0, 0, 2.2);
      k.points.yard = new THREE.Vector3(0, 0, 4.8);
      break;
    }
    case 'market': {
      // pavilhão de feira: telhado sobre colunas de madeira, bancas com toldos e mercadorias
      k.box('stone', 11.4, 0.3, 7.4, 0, 0.0, -1);
      for (const x of [-5.4, -1.8, 1.8, 5.4]) for (const z of [-4.4, 2.4]) {
        k.box('timber', 0.32, 3.4, 0.32, x, 1.85, z);
        k.box('stone', 0.6, 0.3, 0.6, x, 0.3, z);
      }
      k.box('timber', 11.4, 0.28, 0.3, 0, 3.55, -4.4);
      k.box('timber', 11.4, 0.28, 0.3, 0, 3.55, 2.4);
      k.add('roof', gableRoof(11.2, 7.2, 2.6, 0.8, T.roof), M(0, 3.7, -1));
      for (const s of [1, -1]) k.add('plaster', gableWall(7.2, 2.6, 0.18, T.plaster), M(s * 5.55, 3.7, -1, Math.PI / 2));
      k.box('timber', 13, 0.22, 0.3, 0, 6.32, -1);
      const cols = ['#a0402e', '#2f5a8a', '#b88a2a', '#4f7a3a'].map((c) => new THREE.Color(c));
      [[-4.5, 4.4], [-0.5, 5.0], [3.8, 4.3], [6.8, 1.2]].forEach(([x, z], i) => {
        k.box('wood', 2.2, 0.08, 1.0, x, 0.95, z);
        for (const sx of [1, -1]) for (const sz of [1, -1]) k.box('timber', 0.1, 2.0, 0.1, x + sx * 1.05, 1.0, z + sz * 0.45);
        k.clothQuad(2.5, 1.5, cols[i], M(x, 2.05, z, 0, 0.18), 0.12);
        k.crate(x - 0.6, z, 0.45, 1.0);
        k.sack(x + 0.5, z, 1.0);
      });
      for (const [x, z] of [[-3, -2], [-2.2, -2.6], [2.2, -1.5], [3.0, -2.4], [0.4, -3.4]] as [number, number][]) k.crate(x, z, 0.7, 0.15, x);
      k.barrel(-4.8, -3.4, 0.15);
      k.barrel(4.6, -3.6, 0.15);
      k.blocks.push([0, -4.4, 5.8, 0.4], [0, 2.4, 5.8, 0.4], [-0.6, -2.6, 3.8, 1.2]);
      k.points.door = new THREE.Vector3(0, 0, 3.4);
      break;
    }
    case 'university': {
      // colégio de pedra com dois pavimentos, torre com coruchéu e janelas em arco
      const wy = k.timberBlock({ x: -1.5, z: -1.5, w: 12, d: 8.5, wallH: 6.4, roofH: 4.2, over: 0.4, stoneWalls: true, windows: 0, chimney: 3.5 });
      for (const fl of [1.9, 5.0]) for (const x of [-6.2, -3.4, 2.2, 5.0]) k.window(x, wy + fl, -1.5 + 4.27, 0, 0.8, 1.4);
      for (const fl of [1.9, 5.0]) for (const x of [-6.2, -3.4, -0.6, 2.2, 5.0]) k.window(x, wy + fl, -1.5 - 4.27, Math.PI, 0.8, 1.4);
      // portal em arco
      k.add('stone', archedWall(3.4, 4.2, 0.6, 1.8, 3.0, T.stone), M(-1.5 + 0, wy, -1.5 + 4.45));
      k.box('dark', 1.8, 3.0, 0.1, -1.5, wy + 1.5, -1.5 + 4.2);
      k.add('wood', box(1.7, 2.6, 0.08, T.wood), M(-1.5, wy + 1.3, -1.5 + 4.26));
      // torre
      const tx = 5.6, tz = 2.8;
      k.box('stone', 4.2, 13.5, 4.2, tx, 6.45, tz);
      k.box('stone', 4.7, 0.4, 4.7, tx, 13.2, tz);
      k.add('roof', coneRoof(3.2, 5.0, 4, T.roof, 0.2), M(tx, 13.4, tz, Math.PI / 4));
      for (const y of [4.5, 8.5, 11.5]) k.window(tx, y, tz + 2.12, 0, 0.6, 1.1);
      // relógio de sol / armilar no pátio
      k.box('stone', 0.8, 1.1, 0.8, -5.5, 0.55, 4.6);
      k.add('iron', new THREE.TorusGeometry(0.45, 0.03, 5, 20), M(-5.5, 1.6, 4.6, 0.6, 0.5));
      k.add('iron', new THREE.TorusGeometry(0.45, 0.03, 5, 20), M(-5.5, 1.6, 4.6, -0.4, 1.2));
      k.clothQuad(1.0, 2.6, kingdom, M(tx, 10.5, tz + 2.2, 0, Math.PI / 2), 0.03);
      k.blocks.push([-1.5, -1.5, 6.4, 4.6], [tx, tz, 2.2, 2.2]);
      k.points.door = new THREE.Vector3(-1.5, 0, 3.8);
      break;
    }
    case 'blacksmith': {
      // oficina de pedra com alpendre aberto, forja acesa, bigorna e tina de têmpera
      const wy = k.timberBlock({ x: 0, z: -2.2, w: 9, d: 5, wallH: 3.0, roofH: 2.8, over: 0.5, stoneWalls: false, windows: 2 });
      k.door(-2.6, 0.32, 0, 1.2, 2.1, 0.3);
      // alpendre (meia-água)
      for (const x of [-4.3, 0, 4.3]) k.box('timber', 0.22, 2.7, 0.22, x, 1.35, 2.6);
      const lean = new THREE.PlaneGeometry(9.6, 2.9, 1, 1).rotateX(-Math.PI / 2 + 0.32);
      k.add('roof', lean, M(0, 3.0, 1.35));
      k.add('roof', lean.clone().rotateX(Math.PI).translate(0, 0, 0), M(0, 2.99, 1.35));
      // forja: bloco de pedra com braseiro e chaminé
      k.box('stone', 2.2, 1.0, 1.6, 2.4, 0.5 + wy * 0, 0.2);
      k.box('dark', 1.4, 0.1, 0.9, 2.4, 1.02, 0.2);
      k.box('stone', 1.2, 5.6, 1.0, 2.4, 3.6, -0.5);
      k.add('stone', coneRoof(1.0, 1.3, 4, T.stone, 0.05), M(2.4, 1.0, 0.2, Math.PI / 4));
      k.smoke.push(new THREE.Vector3(2.4, 6.6, -0.5));
      k.points.forge = new THREE.Vector3(2.4, 1.1, 0.2);
      // fole
      k.add('wood', box(0.9, 0.18, 0.6, T.wood), M(3.9, 0.9, 0.0, 0, 0, 0.2));
      // bigorna
      k.box('timber', 0.5, 0.6, 0.5, 0.4, 0.3, 1.8);
      k.box('iron', 0.7, 0.18, 0.3, 0.4, 0.72, 1.8);
      k.box('iron', 0.3, 0.12, 0.22, 0.85, 0.75, 1.8);
      k.points.anvil = new THREE.Vector3(0.4, 0.8, 1.8);
      k.points.smith = new THREE.Vector3(0.4, 0, 2.55);
      k.barrel(-0.9, 2.1, 0, 0.9);
      // ferramentas na parede e peças prontas
      for (let i = 0; i < 5; i++) k.box('iron', 0.05, 0.8, 0.05, -1.5 + i * 0.3, 1.6, 0.36, 0, 0, 0.1 * (i - 2));
      for (let i = 0; i < 3; i++) k.box('iron', 0.08, 1.4, 0.04, -3.6 + i * 0.25, 0.8, 1.4, 0, 0.2);
      k.blocks.push([0, -2.2, 4.8, 2.8], [2.4, 0.2, 1.2, 0.9]);
      k.points.door = new THREE.Vector3(-2.6, 0, 1.5);
      break;
    }
    case 'port': {
      // Porto: armazém em terra, píer de tábuas sobre estacas avançando sobre a água, guindaste e
      // área de armazenamento (as pilhas de mercadorias são dinâmicas, ver Port).
      const L = opts.pierLen ?? 16;
      k.timberBlock({ x: -4.5, z: -6, w: 8, d: 6, wallH: 3.2, roofH: 3.0, over: 0.6, windows: 2, chimney: -2.6 });
      k.door(-4.5, -2.75, 0, 2.2, 2.6, 0.3);
      // píer
      k.box('wood', 3.6, 0.22, L + 2, 0, 0.55, L / 2 - 1);
      for (let z = -1; z <= L; z += 2.4) for (const x of [-1.6, 1.6]) k.add('timber', tube(0.17, 0.17, 4.2, 7, 1), M(x, -1.4, z));
      for (const x of [-1.85, 1.85]) k.box('timber', 0.16, 0.22, L + 2, x, 0.4, L / 2 - 1);
      // cabeços de amarração
      for (const z of [L * 0.35, L - 1]) for (const x of [-1.7, 1.7]) k.add('timber', tube(0.14, 0.18, 0.7, 7, 1), M(x, 0.95, z));
      // guindaste de madeira na ponta do píer
      k.box('timber', 0.3, 5.0, 0.3, -1.2, 3.0, L - 2.5);
      k.box('timber', 0.2, 0.2, 4.0, -1.2, 5.3, L - 1.0, 0, -0.25);
      k.box('timber', 0.1, 2.4, 0.1, -1.2, 4.2, L + 0.6);
      k.crate(-1.2, L + 0.6, 0.6, 2.6);
      // escada para o barco a remo
      k.box('timber', 0.8, 0.08, 2.0, 2.0, 0.1, L - 4, 0, 0.5);
      // rampa de terra até o píer
      k.box('wood', 3.6, 0.2, 3.0, 0, 0.42, -2.2, 0, -0.12);
      // estrados da área de armazenamento (as pilhas ficam sobre eles)
      k.box('wood', 6.4, 0.12, 4.6, 4.8, 0.06, -5.0);
      k.fence([[1.6, -7.6], [8.2, -7.6], [8.2, -2.6]], 0.9);
      k.barrel(1.8, -2.2);
      k.barrel(2.4, -2.0, 0, 0.9);
      // estandarte do reino
      k.box('timber', 0.12, 6.5, 0.12, -8.9, 3.25, -2.6);
      k.clothQuad(1.6, 1.0, kingdom, M(-8.1, 5.9, -2.6, 0, Math.PI / 2), 0.05);
      k.blocks.push([-4.5, -6, 4.4, 3.4], [4.8, -5.0, 3.3, 2.5]);
      k.points.door = new THREE.Vector3(-4.5, 0, -2.0);
      k.points.storage = new THREE.Vector3(4.8, 0.12, -5.0);
      k.points.pierRoot = new THREE.Vector3(0, 0.66, -0.5);
      k.points.pierEnd = new THREE.Vector3(0, 0.66, L - 0.6);
      k.points.camp = new THREE.Vector3(3, 0, -12);
      break;
    }
    case 'hall':
      break;
  }
  return k;
}
