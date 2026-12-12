import * as THREE from 'three';
import { GeoBucket, box, coneRoof, gableRoof, gableWall, tube, archedWall, archRing } from './GeoKit';
/** arco de aduelas para portais */
const archRingGeo = (w: number, h: number) => archRing(w, h, 0.25, 0.32, 3.2);
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';
import type { CastleTextures } from './Castle';
import type { BuildingId } from './BuildingTypes';

/** grupo de malha de cada material (mesma textura) e tom por vértice */
const GROUP_OF: Record<BMatKey, BMatKey> = {
  stone: 'stone', ashlar: 'stone', plaster: 'plaster', wood: 'wood', timber: 'wood', paint: 'wood', thatch: 'wood',
  roof: 'roof', tile: 'roof', dark: 'cloth', iron: 'cloth', straw: 'cloth', cloth: 'cloth', glow: 'glow',
  lime: 'plaster', ochre: 'plaster',
};
const TINT: Partial<Record<BMatKey, number>> = {
  // cal branca e ocre (Reino do Falcão; fator > 1 clareia a textura do reboco)
  lime: 0xfff8ec, ochre: 0xe8b860,
  ashlar: 0xd8d0c0, timber: 0x5e4f40, paint: 0x4a6a86, thatch: 0xe2c27e, tile: 0xffa27c, dark: 0x0e0f12, iron: 0x3a3a3c, straw: 0xc2a45e,
};

/** material de sombra (corte da obra) por uniform de corte */
export const BUILD_DEPTH = new WeakMap<object, THREE.MeshDepthMaterial>();

/** metros por repetição de textura */
const T = { stone: 3.2, roof: 2.4, wood: 2, plaster: 2.2 };

export type BMatKey = 'stone' | 'ashlar' | 'plaster' | 'wood' | 'timber' | 'roof' | 'tile' | 'thatch' | 'dark' | 'iron' | 'cloth' | 'straw' | 'paint' | 'glow' | 'lime' | 'ochre';
export const BMAT_KEYS: BMatKey[] = ['stone', 'ashlar', 'plaster', 'wood', 'timber', 'roof', 'tile', 'thatch', 'dark', 'iron', 'cloth', 'straw', 'paint', 'glow', 'lime', 'ochre'];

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
    stone: mk({ map: sA, normalMap: sN, vertexColors: true }),
    plaster: mk({ map: pA, normalMap: pN, roughness: 0.95, vertexColors: true }),
    wood: mk({ map: wA, normalMap: wN, roughness: 0.86, vertexColors: true }),
    timber: mk({ map: wA, normalMap: wN, color: 0x5e4f40, roughness: 0.9 }),
    // cantaria clara (quinas, molduras, cornijas)
    ashlar: mk({ map: sA, normalMap: sN, color: 0xd8d0c0 }),
    roof: mk({ map: rA, normalMap: rN, roughness: 0.78, vertexColors: true }, false),
    // telha de barro (tom terracota, como nas aldeias europeias do Age of Empires III)
    tile: mk({ map: rA, normalMap: rN, color: 0xffa27c, roughness: 0.8 }, false),
    thatch: mk({ map: wA, normalMap: wN, color: 0xe2c27e, roughness: 1 }, false),
    // madeira pintada (venezianas, portas, letreiros)
    paint: mk({ map: wA, normalMap: wN, color: 0x4a6a86, roughness: 0.8 }, false),
    // brasa/fogo da forja e janelas acesas
    glow: mk({ color: 0x220a02, emissive: 0xff7a22, emissiveIntensity: 2.2, roughness: 1 }, false),
    dark: mk({ color: 0x0e0f12, roughness: 0.45 }, false),
    iron: mk({ color: 0x2b2b2d, roughness: 0.5, metalness: 0.7 }, false),
    cloth: mk({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }, false),
    straw: mk({ color: 0xc2a45e, roughness: 1 }, false),
    lime: mk({ map: pA, normalMap: pN, color: 0xfff8ec, roughness: 0.95 }),
    ochre: mk({ map: pA, normalMap: pN, color: 0xe8b860, roughness: 0.95 }),
  };
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(s, s, s));

/**
 * Estilo arquitetônico do reino dono do edifício (mesmo programa, mesma planta e capacidade):
 * `kingdom` = aldeia do jogador (pedra, enxaimel, telhados íngremes); `areia` = País do Vento
 * (taipa ocre sobre embasamento de pedra, ornamentos caiados, terraços com ameias, coberturas de
 * tábuas); `falcao` = Reino do Falcão (cal branca, ocre, cantaria clara, telhados de quatro águas).
 */
export type BStyle = 'kingdom' | 'areia' | 'falcao';
/** troca de material por estilo (aplicada ao acrescentar a peça) */
const STYLE_REMAP: Record<BStyle, Partial<Record<BMatKey, BMatKey>>> = {
  kingdom: {},
  areia: { plaster: 'ochre', ashlar: 'lime', roof: 'wood', thatch: 'wood' },
  falcao: { plaster: 'lime', roof: 'tile', thatch: 'tile' },
};
/** tons por estilo (substituem `TINT`) */
const STYLE_TINT: Record<BStyle, Partial<Record<BMatKey, number>>> = {
  kingdom: {},
  // taipa queimada (laranja-terra), cal levemente amarelada, madeira escura, tinta verde-azulada
  areia: { ochre: 0xdc9466, lime: 0xf6ecd8, paint: 0x2f6e6a, stone: 0xb8aa98, wood: 0xa88c70 },
  // cal, ocre dourado, cantaria clara (lioz), venezianas verdes
  falcao: { ochre: 0xe2b25a, paint: 0x3d6b3a, stone: 0xe6ddd0, ashlar: 0xf2ebdf },
};
const _bb = new THREE.Box3();

/** Coleção de baldes por material (uma malha por material no final). */
export class Kit {
  /** estilo do reino (ver `BStyle`) — as peças compartilhadas consultam isto */
  style: BStyle = 'kingdom';
  readonly b: Record<BMatKey, GeoBucket> = {
    stone: new GeoBucket(T.stone), ashlar: new GeoBucket(T.stone), plaster: new GeoBucket(T.plaster), wood: new GeoBucket(T.wood), timber: new GeoBucket(T.wood),
    roof: new GeoBucket(T.roof), tile: new GeoBucket(T.roof), thatch: new GeoBucket(T.wood), dark: new GeoBucket(1), iron: new GeoBucket(1), cloth: new GeoBucket(1), straw: new GeoBucket(1),
    paint: new GeoBucket(T.wood), glow: new GeoBucket(1), lime: new GeoBucket(T.plaster), ochre: new GeoBucket(T.plaster),
  };
  /** retângulos ocupados (local): [cx, cz, hw, hd, rotação local opcional] */
  readonly blocks: [number, number, number, number, number?][] = [];
  /** pontos locais de interesse */
  readonly points: Record<string, THREE.Vector3> = {};
  /** pontos de fogo/fumaça (forja, chaminés) */
  readonly smoke: THREE.Vector3[] = [];

  add(k: BMatKey, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    this.b[this.styled(k, g, m)].add(g, m);
  }
  /** acrescenta sem trocar o material pelo estilo (embasamentos de pedra, degraus) */
  raw(k: BMatKey, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    this.b[k].add(g, m);
  }
  box(k: BMatKey, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    const g = box(w, h, d, this.b[k].tile), m = M(x, y, z, ry, rx, rz);
    this.b[this.styled(k, g, m)].add(g, m);
  }
  private styled(k: BMatKey, g: THREE.BufferGeometry, m?: THREE.Matrix4): BMatKey {
    if (this.style === 'kingdom') return k;
    if (this.style === 'areia' && k === 'stone') {
      // alvenaria alta vira taipa; a pedra fica só no embasamento (até ~1,6 m)
      if (!g.boundingBox) g.computeBoundingBox();
      _bb.copy(g.boundingBox!);
      if (m) _bb.applyMatrix4(m);
      return _bb.max.y > 1.7 && _bb.max.y - _bb.min.y > 1.1 ? 'ochre' : 'stone';
    }
    return STYLE_REMAP[this.style][k] ?? k;
  }
  /**
   * Coruchéu/telhado cônico de torre (base em y = 0 do referencial `m`). No País do Vento vira
   * terraço com ameias caiadas (os altos, cúpula de cal); nos outros estilos, o cone do material.
   */
  cone(mat: BMatKey, r: number, h: number, seg: number, flare: number, m: THREE.Matrix4) {
    if (this.style !== 'areia') {
      this.add(mat, coneRoof(r, h, seg, T.roof, flare), m);
      return;
    }
    const L = (lx: number, ly: number, lz: number, ry = 0) => M(lx, ly, lz, ry).premultiply(m);
    if (seg <= 4) {
      // quadrada: o chamador gira π/4 para alinhar as faces; desfaz no referencial das ameias
      const s = r / Math.SQRT2 - 0.1;
      const R = (lx: number, ly: number, lz: number, ry = 0) => M(lx, ly, lz, ry).premultiply(M(0, 0, 0, -Math.PI / 4).premultiply(m));
      this.raw('ochre', box(s * 2, 0.5, s * 2, T.plaster), R(0, 0.25, 0));
      this.raw('lime', box(s * 2 + 0.16, 0.12, s * 2 + 0.16, T.plaster), R(0, 0.06, 0));
      const n = Math.max(2, Math.round((s * 2) / 0.9));
      for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1]] as [number, number][])
        for (let i = 0; i < n; i++) {
          const t = -s + 0.25 + (i / (n - 1)) * (2 * s - 0.5);
          const [x, z] = ax ? [sg * (s - 0.15), t] : [t, sg * (s - 0.15)];
          this.raw('ochre', box(0.42, 0.42, 0.42, T.plaster), R(x, 0.71, z));
          this.raw('lime', box(0.5, 0.07, 0.5, T.plaster), R(x, 0.95, z));
        }
      return;
    }
    const rr = r * 0.96;
    this.raw('ochre', tube(rr, rr, 0.5, seg, T.plaster, false), L(0, 0.25, 0));
    this.raw('lime', tube(rr + 0.08, rr + 0.08, 0.12, seg, T.plaster, false), L(0, 0.06, 0));
    if (h >= 5) {
      // cúpula caiada sobre tambor (igreja, torres altas)
      this.raw('ochre', tube(rr * 0.78, rr * 0.78, 1.2, seg, T.plaster, false), L(0, 0.95, 0));
      this.raw('lime', new THREE.SphereGeometry(rr * 0.8, Math.max(10, seg * 2), 8, 0, Math.PI * 2, 0, Math.PI / 2), L(0, 1.5, 0));
      this.raw('lime', tube(0.06, 0.03, 1.2, 6, 1), L(0, 1.5 + rr * 0.8 + 0.5, 0));
    }
    const n = Math.max(6, Math.round((Math.PI * 2 * rr) / 0.95));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * (rr - 0.18), z = Math.sin(a) * (rr - 0.18);
      this.raw('ochre', box(0.42, 0.42, 0.36, T.plaster), L(x, 0.71, z, -a));
      this.raw('lime', box(0.5, 0.07, 0.44, T.plaster), L(x, 0.95, z, -a));
    }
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

  /**
   * Monta as malhas agrupando materiais que compartilham textura (o tom de cada peça vai na cor do
   * vértice): cantaria, reboco, madeiras, telhados, peças lisas e brasas — ≈ 6 malhas por edifício.
   */
  build(mats: Record<BMatKey, THREE.MeshStandardMaterial>, castShadow = true, depth?: THREE.Material, tintK?: Partial<Record<BMatKey, number>>): THREE.Group {
    const g = new THREE.Group();
    const parts = new Map<BMatKey, THREE.BufferGeometry[]>();
    for (const k of Object.keys(this.b) as BMatKey[]) {
      const geo = this.b[k].build();
      if (!geo) continue;
      const lead = GROUP_OF[k];
      // telhas de barro e colmo mais claros que a textura base (fator > 1 permitido na cor do vértice)
      const tint = new THREE.Color(STYLE_TINT[this.style][k] ?? TINT[k] ?? 0xffffff).multiplyScalar(k === 'tile' ? 1.75 : k === 'thatch' ? 1.35 : k === 'lime' ? 1.2 : 1).multiplyScalar(tintK?.[k] ?? 1);
      const n = geo.getAttribute('position').count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set([tint.r, tint.g, tint.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      if (!parts.has(lead)) parts.set(lead, []);
      parts.get(lead)!.push(geo);
    }
    if (this.clothParts.length) {
      const cp = this.clothParts.map((p) => (p.index ? p.toNonIndexed() : p));
      for (const p of cp) if (!p.getAttribute('uv')) p.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.getAttribute('position').count * 2), 2));
      if (!parts.has('cloth')) parts.set('cloth', []);
      parts.get('cloth')!.push(...cp);
    }
    for (const [lead, list] of parts) {
      const geo = mergeSimple(list.map((x) => (x.index ? x.toNonIndexed() : x)));
      const mesh = new THREE.Mesh(geo, mats[lead]);
      mesh.userData.lead = lead;
      mesh.castShadow = castShadow && lead !== 'glow';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      if (depth) mesh.customDepthMaterial = depth;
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

// ====================================================================== peças arquitetônicas (etapa 5)
/** transformação local → pai (posição, giro em y) */
const P = (x: number, y: number, z: number, ry = 0) => M(x, y, z, ry);
/** aplica `m` depois da base */
const at = (base: THREE.Matrix4, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => M(x, y, z, ry, rx, rz).premultiply(base);

/** geometria com cor por vértice (flores, alvos, frutas) */
function colored(g: THREE.BufferGeometry, color: THREE.Color | ((p: THREE.Vector3) => THREE.Color)) {
  const gg = g.index ? g.toNonIndexed() : g;
  const p = gg.getAttribute('position') as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const col = typeof color === 'function' ? color(v) : color;
    c.set([col.r, col.g, col.b], i * 3);
  }
  gg.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (!gg.getAttribute('uv')) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  return gg;
}
export function addColored(k: Kit, g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color | ((p: THREE.Vector3) => THREE.Color)) {
  const gg = colored(g, color);
  gg.applyMatrix4(m);
  k.clothParts.push(gg);
}

/** pedras de cunhal alternadas nas quinas (cantaria clara) */
/** País do Vento: fiada de losangos caiados numa cinta (as quatro faces) */
function diamonds(k: Kit, base: THREE.Matrix4, w: number, d: number, y: number) {
  for (const [len, axis] of [[w, 'x'], [d, 'z']] as [number, 'x' | 'z'][])
    for (const sg of [1, -1]) {
      const n = Math.max(2, Math.floor(len / 0.75));
      const off = (axis === 'x' ? d : w) / 2 + 0.02;
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + ((i + 0.5) / n) * len;
        const [x, z, ry] = axis === 'x' ? [t, sg * off, 0] : [sg * off, t, Math.PI / 2];
        k.raw('lime', box(0.15, 0.15, 0.05, 1), at(base, x, y, z, ry, 0, Math.PI / 4));
      }
    }
}
/** País do Vento: pontas de vigas de madeira saindo da taipa nas faces longas */
function vigas(k: Kit, base: THREE.Matrix4, w: number, d: number, y: number) {
  const n = Math.max(2, Math.round(w / 1.05));
  for (const sz of [1, -1]) for (let i = 0; i < n; i++) k.raw('timber', box(0.16, 0.16, 0.42, T.wood), at(base, -w / 2 + ((i + 0.5) / n) * w, y, sz * (d / 2 + 0.12)));
}
/**
 * País do Vento: último pavimento de taipa com janelas em arco, cinta caiada com losangos, vigas e
 * terraço com parapeito ameado (ameias com capa de cal) e casinha da escada — em lugar do telhado.
 * Topo do parapeito em y0 + h (a mesma altura da cumeeira que substitui).
 */
function terrace(k: Kit, base: THREE.Matrix4, w: number, d: number, y0: number, h: number) {
  const ah = Math.max(0.6, h - 1.0);
  k.raw('ochre', box(w, ah, d, T.plaster), at(base, 0, y0 + ah / 2, 0));
  vigas(k, base, w, d, y0 + ah - 0.75);
  diamonds(k, base, w, d, y0 + ah - 0.32);
  k.raw('lime', box(w + 0.18, 0.14, d + 0.18, T.plaster), at(base, 0, y0 + ah + 0.02, 0));
  if (ah > 1.8) {
    const nw = Math.max(1, Math.floor(w / 2.6));
    for (const sz of [1, -1]) for (let i = 0; i < nw; i++) windowF(k, base, -w / 2 + ((i + 0.5) / nw) * w, y0 + ah * 0.45, sz * (d / 2 + 0.02), sz > 0 ? 0 : Math.PI, { w: 0.55, h: 0.8 });
  }
  // parapeito ameado
  const py = y0 + ah, ph = 0.5, t = 0.26;
  for (const [len, axis] of [[w, 'x'], [d, 'z']] as [number, 'x' | 'z'][])
    for (const sg of [1, -1]) {
      const off = (axis === 'x' ? d : w) / 2 - t / 2;
      const [x, z, ry] = axis === 'x' ? [0, sg * off, 0] : [sg * off, 0, Math.PI / 2];
      k.raw('ochre', box(len, ph, t, T.plaster), at(base, x, py + ph / 2, z, ry));
      const n = Math.max(2, Math.round(len / 1.0));
      for (let i = 0; i < n; i++) {
        const u = -len / 2 + 0.25 + (i / (n - 1)) * (len - 0.5);
        const [mx, mz] = axis === 'x' ? [u, sg * off] : [sg * off, u];
        k.raw('ochre', box(0.44, 0.42, t + 0.04, T.plaster), at(base, mx, py + ph + 0.21, mz, ry));
        k.raw('lime', box(0.52, 0.07, t + 0.12, T.plaster), at(base, mx, py + ph + 0.45, mz, ry));
      }
    }
  // piso do terraço e casinha da escada
  k.raw('tile', box(w - 2 * t, 0.12, d - 2 * t, T.roof), at(base, 0, py + 0.06, 0));
  if (w > 6.5 && d > 4) {
    const cx = w / 2 - 1.6, cz = -d / 2 + 1.3;
    k.raw('ochre', box(1.9, 1.5, 1.7, T.plaster), at(base, cx, py + 0.75, cz));
    k.raw('lime', box(2.05, 0.1, 1.85, T.plaster), at(base, cx, py + 1.55, cz));
    k.raw('dark', box(0.7, 1.1, 0.04, 1), at(base, cx - 0.3, py + 0.55, cz + 0.86));
  }
}

function quoins(k: Kit, base: THREE.Matrix4, w: number, d: number, y0: number, h: number) {
  const n = Math.max(2, Math.floor(h / 0.34));
  for (const sx of [1, -1])
    for (const sz of [1, -1])
      for (let i = 0; i < n; i++) {
        const long = i % 2 === 0;
        const bw = long ? 0.62 : 0.34, bd = long ? 0.34 : 0.62;
        k.add('ashlar', box(bw, 0.3, bd, T.stone), at(base, sx * (w / 2 - bw / 2 + 0.06), y0 + 0.17 + i * 0.34, sz * (d / 2 - bd / 2 + 0.06)));
      }
}

/** pavimento de pedra com cunhais, rodapé e cinta de cantaria */
function stoneStorey(k: Kit, base: THREE.Matrix4, w: number, d: number, y0: number, h: number) {
  if (k.style === 'areia') {
    // embasamento de pedra rejuntada e taipa ocre acima, cinta caiada com losangos
    const ph = y0 < 0.5 ? Math.min(1.2, h * 0.32) : 0;
    if (ph > 0) k.raw('stone', box(w + 0.12, ph, d + 0.12, T.stone), at(base, 0, y0 + ph / 2, 0));
    k.raw('ochre', box(w, h - ph, d, T.plaster), at(base, 0, y0 + ph + (h - ph) / 2, 0));
    k.raw('lime', box(w + 0.14, 0.14, d + 0.14, T.plaster), at(base, 0, y0 + h - 0.07, 0));
    diamonds(k, base, w, d, y0 + h - 0.4);
    quoins(k, base, w, d, y0 + ph + 0.2, h - ph - 0.5);
    return;
  }
  if (k.style === 'falcao') {
    // térreo caiado com soco, cinta e cunhais de cantaria clara
    k.raw('lime', box(w, h, d, T.plaster), at(base, 0, y0 + h / 2, 0));
    k.add('ashlar', box(w + 0.24, Math.min(0.7, h * 0.2), d + 0.24, T.stone), at(base, 0, y0 + Math.min(0.35, h * 0.1), 0));
    k.add('ashlar', box(w + 0.14, 0.18, d + 0.14, T.stone), at(base, 0, y0 + h - 0.09, 0));
    quoins(k, base, w, d, y0 + 0.32, h - 0.5);
    return;
  }
  k.add('stone', box(w, h, d, T.stone), at(base, 0, y0 + h / 2, 0));
  k.add('ashlar', box(w + 0.24, 0.32, d + 0.24, T.stone), at(base, 0, y0 + 0.16, 0));
  k.add('ashlar', box(w + 0.14, 0.18, d + 0.14, T.stone), at(base, 0, y0 + h - 0.09, 0));
  quoins(k, base, w, d, y0 + 0.32, h - 0.5);
}

/** pavimento enxaimel: reboco claro e estrutura escura (postes, travessas, escoras e cruzes) */
function timberStorey(k: Kit, base: THREE.Matrix4, w: number, d: number, y0: number, h: number, pattern = 0) {
  if (k.style === 'areia') {
    // pavimento de taipa: cinta caiada, losangos e pontas de vigas sob o piso de cima
    k.raw('ochre', box(w, h, d, T.plaster), at(base, 0, y0 + h / 2, 0));
    k.raw('lime', box(w + 0.14, 0.14, d + 0.14, T.plaster), at(base, 0, y0 + h - 0.07, 0));
    diamonds(k, base, w, d, y0 + h - 0.4);
    vigas(k, base, w, d, y0 + 0.25);
    quoins(k, base, w, d, y0 + 0.2, h - 0.6);
    return;
  }
  if (k.style === 'falcao') {
    // sobrado caiado com pilastras de ocre nos cantos e cornija de cantaria
    k.raw('lime', box(w, h, d, T.plaster), at(base, 0, y0 + h / 2, 0));
    for (const sx of [1, -1]) for (const sz of [1, -1]) k.raw('ochre', box(0.5, h, 0.5, T.plaster), at(base, sx * (w / 2 - 0.2), y0 + h / 2, sz * (d / 2 - 0.2)));
    k.add('ochre', box(w + 0.1, 0.3, d + 0.1, T.plaster), at(base, 0, y0 + 0.15, 0));
    k.add('ashlar', box(w + 0.2, 0.16, d + 0.2, T.stone), at(base, 0, y0 + h - 0.08, 0));
    return;
  }
  k.add('plaster', box(w, h, d, T.plaster), at(base, 0, y0 + h / 2, 0));
  const beam = (bw: number, bh: number, bd: number, x: number, y: number, z: number, ry = 0, rz = 0) => k.add('timber', box(bw, bh, bd, T.wood), at(base, x, y, z, ry, 0, rz));
  for (const [side, len, axis] of [[1, w, 'x'], [-1, w, 'x'], [1, d, 'z'], [-1, d, 'z']] as [number, number, 'x' | 'z'][]) {
    const off = (axis === 'x' ? d : w) / 2 + 0.05;
    const ry = axis === 'x' ? 0 : Math.PI / 2;
    const Q = (t: number, y: number): [number, number, number] => (axis === 'x' ? [t, y, side * off] : [side * off, y, t]);
    beam(len + 0.12, 0.24, 0.16, ...Q(0, y0 + 0.12), ry);
    beam(len + 0.12, 0.22, 0.16, ...Q(0, y0 + h - 0.11), ry);
    beam(len, 0.14, 0.14, ...Q(0, y0 + h * 0.36), ry);
    const n = Math.max(2, Math.round(len / 1.1));
    for (let i = 0; i <= n; i++) {
      const t = -len / 2 + (i / n) * len;
      beam(0.17, h, 0.17, ...Q(t, y0 + h / 2), ry);
      if (i === n) continue;
      const bw = len / n;
      const style = (i + pattern) % 3;
      if (style === 0) {
        // cruz de santo André no peitoril
        const bh = h * 0.36, L = Math.hypot(bw, bh), a = Math.atan2(bh, bw);
        for (const sg of [1, -1]) beam(L, 0.1, 0.12, ...Q(t + bw / 2, y0 + bh / 2), ry, sg * a);
      } else if (style === 1) {
        // escora diagonal alta ("homem")
        const bh = h * 0.6, L = Math.hypot(bw, bh), a = Math.atan2(bh, bw);
        beam(L, 0.12, 0.12, ...Q(t + bw / 2, y0 + h * 0.36 + bh / 2 - 0.05), ry, (i % 2 ? 1 : -1) * a);
      }
    }
  }
}

/** mísulas sob o pavimento projetado (jettying) */
function corbels(k: Kit, base: THREE.Matrix4, w: number, d: number, y: number, jetty: number) {
  const n = Math.max(2, Math.round(w / 1.1));
  for (const sz of [1, -1])
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + (i / n) * w;
      k.add('timber', box(0.16, 0.18, jetty + 0.25, T.wood), at(base, x, y - 0.09, sz * (d / 2 + (jetty - 0.25) / 2)));
      k.add('timber', box(0.14, 0.42, 0.12, T.wood), at(base, x, y - 0.32, sz * (d / 2 + 0.02), 0, sz * 0.5));
    }
}

/** telhado de duas águas íngreme com empenas, guarda-ventos e cumeeira; cumeeira ao longo de x */
function gable(k: Kit, base: THREE.Matrix4, w: number, d: number, y0: number, h: number, mat: BMatKey, gableMat: BMatKey = 'plaster', over = 0.45) {
  if (k.style === 'falcao') {
    // telhado de quatro águas de telha de barro sobre cimalha de cal (sem empenas)
    const hh = Math.min(h * 0.8, Math.min(w, d) * 0.55);
    k.raw('ashlar', box(w + 0.12, 0.24, d + 0.12, T.stone), at(base, 0, y0 - 0.02, 0));
    k.raw('tile', hipRoof(w, d, hh, Math.min(over, 0.5), T.roof), at(base, 0, y0 + 0.1, 0));
    const rx = Math.abs(w - d) / 2;
    if (rx > 0.2) k.raw('tile', box(w >= d ? rx * 2 + 0.3 : 0.32, 0.2, w >= d ? 0.32 : rx * 2 + 0.3, 1), at(base, 0, y0 + 0.1 + hh + 0.02, 0));
    return;
  }
  if (k.style === 'areia') {
    if (mat === 'thatch' || gableMat === 'wood') {
      // galpão: cobertura de tábuas de pouco caimento com cumeeira de barro, oitões de taipa
      const hh = h * 0.42;
      k.raw('wood', gableRoof(w, d, hh, over, T.wood), at(base, 0, y0, 0));
      for (const sx of [1, -1]) k.raw('ochre', gableWall(d, hh, 0.2, T.plaster), at(base, sx * (w / 2 - 0.1), y0, 0, Math.PI / 2));
      k.raw('tile', box(w + over * 2 + 0.1, 0.2, 0.36, T.roof), at(base, 0, y0 + hh + 0.04, 0));
      return;
    }
    terrace(k, base, w - 0.2, d - 0.3, y0, h);
    return;
  }
  k.add(mat, gableRoof(w, d, h, over, T.roof), at(base, 0, y0, 0));
  for (const sx of [1, -1]) {
    k.add(gableMat, gableWall(d, h, 0.2, gableMat === 'stone' ? T.stone : T.plaster), at(base, sx * (w / 2 - 0.1), y0, 0, Math.PI / 2));
    // guarda-ventos (tábuas na borda da empena)
    const L = Math.hypot(d / 2 + over, h + over * (h / (d / 2)));
    const a = Math.atan2(h, d / 2);
    for (const sz of [1, -1]) k.add('timber', box(0.08, 0.28, L, T.wood), at(base, sx * (w / 2 + over + 0.02), y0 + h / 2 - over * (h / (d / 2)) / 2, sz * (d / 4 + over / 2), 0, sz * a));
    if (gableMat === 'plaster') {
      // pendural e escoras da empena
      k.add('timber', box(0.15, h * 0.92, 0.14, T.wood), at(base, sx * (w / 2 + 0.02), y0 + h * 0.46, 0, Math.PI / 2));
      for (const sz of [1, -1]) {
        const L2 = Math.hypot(d / 2, h) * 0.6;
        k.add('timber', box(L2, 0.14, 0.12, T.wood), at(base, sx * (w / 2 + 0.02), y0 + h * 0.3, sz * d / 6, Math.PI / 2, 0, -sz * Math.atan2(h, d / 2)));
      }
      k.add('timber', box(0.14, 0.14, d * 0.62, T.wood), at(base, sx * (w / 2 + 0.03), y0 + h * 0.42, 0));
    }
  }
  // cumeeira com telhas de capa
  k.add(mat === 'thatch' ? 'thatch' : mat, box(w + over * 2 + 0.1, 0.24, 0.42, T.roof), at(base, 0, y0 + h + 0.04, 0, 0, Math.PI / 4 * 0));
}

/** lucarna (janela no telhado) na água da frente (sz = 1) ou de trás (sz = -1) */
function dormer(k: Kit, base: THREE.Matrix4, x: number, y0: number, d: number, h: number, sz: 1 | -1, mat: BMatKey) {
  if (k.style !== 'kingdom') return;
  const z = sz * d * 0.2, y = y0 + h * 0.36;
  k.add('plaster', box(1.1, 1.1, 1.3, T.plaster), at(base, x, y + 0.5, z + sz * 0.25));
  k.add(mat, gableRoof(1.1, 1.3, 0.6, 0.16, T.roof), at(base, x, y + 1.05, z + sz * 0.25, Math.PI / 2));
  k.add('dark', box(0.55, 0.62, 0.04, 1), at(base, x, y + 0.5, z + sz * 0.92));
  k.add('timber', box(0.75, 0.1, 0.1, T.wood), at(base, x, y + 0.86, z + sz * 0.93));
  k.add('timber', box(0.75, 0.1, 0.12, T.wood), at(base, x, y + 0.14, z + sz * 0.95));
}

/** chaminé de pedra com capelo e fumeiro */
function chimney(k: Kit, base: THREE.Matrix4, x: number, z: number, y0: number, top: number) {
  const h = top - y0;
  k.add('stone', box(0.95, h, 0.95, T.stone), at(base, x, y0 + h / 2, z));
  k.add('ashlar', box(1.15, 0.16, 1.15, T.stone), at(base, x, top + 0.08, z));
  k.add('ashlar', box(0.3, 0.32, 0.3, T.stone), at(base, x + 0.18, top + 0.32, z));
  k.add('ashlar', box(0.3, 0.26, 0.3, T.stone), at(base, x - 0.2, top + 0.29, z + 0.1));
  k.smoke.push(new THREE.Vector3(x, top + 0.5, z).applyMatrix4(base));
}

/** telhado de quatro águas (cumeeira ao longo do lado maior), sem índice */
export function hipRoof(w: number, d: number, h: number, over: number, tile: number): THREE.BufferGeometry {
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

const FLOWERS = [new THREE.Color('#b8362a'), new THREE.Color('#e0b23a'), new THREE.Color('#c45a8a'), new THREE.Color('#f0e6d0')];
/** janela com moldura, venezianas pintadas e (opcional) floreira; normal da fachada = +z local após `ry` */
function windowF(k: Kit, base: THREE.Matrix4, x: number, y: number, z: number, ry: number, o: { w?: number; h?: number; stone?: boolean; flowers?: boolean; lit?: boolean; arch?: boolean } = {}) {
  const w = o.w ?? 0.8, h = o.h ?? 1.0;
  if (k.style === 'areia') o = { ...o, arch: true, stone: true, flowers: false };
  const B = at(base, x, y, z, ry);
  const a = (gg: THREE.BufferGeometry, m: BMatKey, lx: number, ly: number, lz: number, r = 0) => k.add(m, gg, M(lx, ly, lz, r).premultiply(B));
  a(box(w, h, 0.06, 1), o.lit ? 'glow' : 'dark', 0, 0, 0.0);
  const frame: BMatKey = o.stone ? 'ashlar' : 'timber';
  a(box(w + 0.3, 0.16, 0.18, T.stone), frame, 0, h / 2 + 0.08, 0.06);
  a(box(w + 0.36, 0.14, 0.26, T.stone), frame, 0, -h / 2 - 0.07, 0.1);
  for (const s of [1, -1]) a(box(0.15, h, 0.16, T.stone), frame, s * (w / 2 + 0.075), 0, 0.06);
  // caixilho em cruz
  a(box(0.06, h, 0.05, 1), 'timber', 0, 0, 0.04);
  a(box(w, 0.06, 0.05, 1), 'timber', 0, h * 0.1, 0.04);
  if (o.arch) a(new THREE.CylinderGeometry(w / 2 + 0.15, w / 2 + 0.15, 0.18, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(0), frame, 0, h / 2, 0.06);
  // venezianas abertas
  for (const s of [1, -1]) {
    a(box(w / 2, h, 0.05, T.wood), 'paint', s * (w / 2 + 0.15 + w / 4), 0, 0.12, s * 0.12);
    a(box(w / 2 - 0.05, 0.05, 0.06, 1), 'timber', s * (w / 2 + 0.15 + w / 4), h * 0.3, 0.15, s * 0.12);
  }
  if (o.flowers) {
    a(box(w + 0.2, 0.2, 0.26, T.wood), 'wood', 0, -h / 2 - 0.22, 0.24);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.IcosahedronGeometry(0.09, 0);
      addColored(k, g, M(-w / 2 + 0.05 + (i / 5) * (w - 0.1), -h / 2 - 0.06, 0.26 + (i % 2) * 0.05, i).premultiply(B), (p) => (p.y > 0.02 ? FLOWERS[i % FLOWERS.length] : new THREE.Color('#3f6a2a')));
    }
  }
}

/** porta de tábuas com ferragens, moldura, degrau e alpendre */
function doorF(k: Kit, base: THREE.Matrix4, x: number, z: number, ry: number, o: { w?: number; h?: number; y?: number; stone?: boolean; canopy?: BMatKey | null; arch?: boolean } = {}) {
  const w = o.w ?? 1.2, h = o.h ?? 2.2, y = o.y ?? 0;
  const B = at(base, x, y, z, ry);
  const a = (gg: THREE.BufferGeometry, m: BMatKey, lx: number, ly: number, lz: number, r = 0, rx = 0) => k.add(m, gg, M(lx, ly, lz, r, rx).premultiply(B));
  a(box(w, h, 0.1, T.wood), 'paint', 0, h / 2, 0.02);
  for (let i = 0; i < 4; i++) a(box(0.03, h - 0.1, 0.03, 1), 'timber', -w / 2 + (i + 0.5) * (w / 4), h / 2, 0.08);
  for (const yy of [0.45, h - 0.45]) a(box(w * 0.7, 0.07, 0.03, 1), 'iron', -w * 0.1, yy, 0.1);
  a(new THREE.TorusGeometry(0.07, 0.015, 4, 10), 'iron', w * 0.3, h * 0.5, 0.11);
  const fm: BMatKey = o.stone ? 'ashlar' : 'timber';
  a(box(w + 0.5, 0.26, 0.3, T.stone), fm, 0, h + 0.13, 0.08);
  for (const s of [1, -1]) a(box(0.25, h, 0.28, T.stone), fm, s * (w / 2 + 0.125), h / 2, 0.08);
  if (o.arch) a(new THREE.CylinderGeometry(w / 2 + 0.25, w / 2 + 0.25, 0.3, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), fm, 0, h, 0.08);
  a(box(w + 0.9, 0.16, 0.9, T.stone), 'ashlar', 0, 0.08 - y, 0.5);
  if (o.canopy) {
    a(box(w + 1.2, 0.08, 1.1, T.roof), o.canopy, 0, h + 0.55, 0.55, 0, 0.32);
    for (const s of [1, -1]) a(box(0.1, 0.7, 0.1, T.wood), 'timber', s * (w / 2 + 0.4), h + 0.15, 0.6, 0, -0.7);
  }
  // lanterna ao lado da porta
  a(box(0.16, 0.22, 0.16, 1), 'glow', w / 2 + 0.45, h * 0.78, 0.2);
  a(box(0.22, 0.04, 0.22, 1), 'iron', w / 2 + 0.45, h * 0.78 + 0.13, 0.2);
}

/** estandarte vertical com as cores do reino */
function banner(k: Kit, x: number, z: number, h: number, color: THREE.Color, ry = 0) {
  k.add('timber', tube(0.07, 0.06, h, 7, 1), M(x, h / 2, z));
  k.add('iron', new THREE.SphereGeometry(0.1, 8, 6), M(x, h + 0.05, z));
  k.add('timber', box(1.1, 0.06, 0.06, 1), M(x, h - 0.3, z, ry));
  const g = new THREE.PlaneGeometry(1.0, 1.9, 2, 6);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const yy = p.getY(i);
    // ponta em "rabo de andorinha"
    if (yy < -0.9) p.setY(i, yy + (Math.abs(p.getX(i)) < 0.1 ? 0.35 : 0));
    p.setZ(i, Math.sin(yy * 2.2) * 0.06);
  }
  g.computeVertexNormals();
  addColored(k, g, M(x, h - 1.27, z + 0.04, ry), (pp) => (Math.abs(pp.y) < 0.12 || Math.abs(pp.x) > 0.42 ? new THREE.Color('#c29a45') : color));
}

/** carroça de madeira com rodas raiadas */
function cart(k: Kit, x: number, z: number, ry: number, load: 'hay' | 'crates' | 'logs' = 'crates') {
  const B = M(x, 0, z, ry);
  const a = (gg: THREE.BufferGeometry, m: BMatKey, lx: number, ly: number, lz: number, r = 0, rx = 0, rz = 0) => k.add(m, gg, M(lx, ly, lz, r, rx, rz).premultiply(B));
  a(box(1.3, 0.1, 2.2, T.wood), 'wood', 0, 0.75, 0);
  for (const s of [1, -1]) a(box(0.06, 0.4, 2.2, T.wood), 'wood', s * 0.62, 0.98, 0);
  a(box(1.3, 0.4, 0.06, T.wood), 'wood', 0, 0.98, -1.08);
  for (const s of [1, -1]) {
    a(new THREE.TorusGeometry(0.46, 0.05, 5, 14).rotateY(Math.PI / 2), 'timber', s * 0.76, 0.5, 0.2);
    for (let i = 0; i < 6; i++) a(box(0.04, 0.88, 0.05, 1), 'timber', s * 0.76, 0.5, 0.2, 0, (i * Math.PI) / 6);
    a(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 8).rotateZ(Math.PI / 2), 'iron', s * 0.76, 0.5, 0.2);
  }
  for (const s of [1, -1]) a(box(0.07, 0.07, 1.6, T.wood), 'timber', s * 0.32, 0.62, 1.8, 0, 0.18);
  if (load === 'hay') a(new THREE.SphereGeometry(0.75, 10, 7).scale(0.95, 0.55, 1.4), 'straw', 0, 1.1, -0.05);
  if (load === 'crates') {
    k.crate(x, z, 0.5, 0.8, ry);
    const o = new THREE.Vector3(0.25, 0, -0.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    k.crate(x + o.x, z + o.z, 0.42, 0.8, ry + 0.3);
    const o2 = new THREE.Vector3(-0.3, 0, 0.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    k.sack(x + o2.x, z + o2.z, 0.8, ry);
  }
  if (load === 'logs') for (let i = 0; i < 5; i++) a(new THREE.CylinderGeometry(0.13, 0.14, 2.1, 7).rotateX(Math.PI / 2), 'timber', -0.38 + (i % 3) * 0.38, 0.95 + Math.floor(i / 3) * 0.25, 0);
}

/** alvo de tiro com arco sobre cavalete */
function archeryTarget(k: Kit, x: number, z: number, ry: number) {
  const B = M(x, 0, z, ry);
  for (const s of [1, -1]) k.add('timber', box(0.09, 1.7, 0.09, 1), M(s * 0.45, 0.8, -0.2, 0, -0.2).premultiply(B));
  k.add('timber', box(0.09, 1.6, 0.09, 1), M(0, 0.75, -0.55, 0, 0.45).premultiply(B));
  k.add('straw', new THREE.CylinderGeometry(0.62, 0.62, 0.22, 18).rotateX(Math.PI / 2), M(0, 1.2, -0.05).premultiply(B));
  const rings = [new THREE.Color('#e8dfc8'), new THREE.Color('#2f4f9a'), new THREE.Color('#b8362a'), new THREE.Color('#e0b23a')];
  addColored(k, new THREE.CircleGeometry(0.6, 20), M(0, 1.2, 0.07).premultiply(B), (p) => rings[Math.min(3, Math.floor((Math.hypot(p.x, p.y) < 0.12 ? 3 : Math.hypot(p.x, p.y) < 0.26 ? 2 : Math.hypot(p.x, p.y) < 0.42 ? 1 : 0)))]);
}

/** boneco de treino de palha */
function dummy(k: Kit, x: number, z: number) {
  k.box('timber', 0.13, 2.0, 0.13, x, 1.0, z);
  k.box('timber', 1.0, 0.11, 0.11, x, 1.45, z);
  const g = new THREE.SphereGeometry(0.3, 8, 6);
  g.scale(0.95, 1.45, 0.7);
  k.add('straw', g, M(x, 1.18, z));
  k.add('straw', new THREE.SphereGeometry(0.19, 8, 6), M(x, 1.86, z));
}

/** cavalete de armas (lanças e escudos) */
function weaponRack(k: Kit, x: number, z: number, ry: number, color: THREE.Color) {
  const B = M(x, 0, z, ry);
  const a = (gg: THREE.BufferGeometry, m: BMatKey, lx: number, ly: number, lz: number, r = 0, rx = 0, rz = 0) => k.add(m, gg, M(lx, ly, lz, r, rx, rz).premultiply(B));
  for (const s of [1, -1]) a(box(0.1, 1.5, 0.1, 1), 'timber', s * 0.9, 0.75, 0);
  a(box(1.9, 0.1, 0.12, 1), 'timber', 0, 1.35, 0);
  a(box(1.9, 0.1, 0.3, 1), 'timber', 0, 0.2, 0.1);
  for (let i = 0; i < 6; i++) {
    a(tube(0.02, 0.02, 2.3, 5, 1), 'timber', -0.75 + i * 0.3, 1.2, 0.12, 0, 0.12);
    a(new THREE.ConeGeometry(0.035, 0.22, 5), 'iron', -0.75 + i * 0.3, 2.36, 0.26, 0, 0.12);
  }
  for (const s of [1, -1]) addColored(k, new THREE.CylinderGeometry(0.34, 0.34, 0.06, 14).rotateX(Math.PI / 2), M(s * 0.5, 0.8, 0.28, 0, 0.15).premultiply(B), (p) => (Math.hypot(p.x, p.y) > 0.28 ? new THREE.Color('#5a5048') : Math.abs(p.x) < 0.05 || Math.abs(p.y) < 0.05 ? new THREE.Color('#c29a45') : color));
}

/** pilha de lenha encostada */
function woodpile(k: Kit, x: number, z: number, ry: number, n = 9) {
  const B = M(x, 0, z, ry);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 4), c = i % 4;
    k.add('timber', new THREE.CylinderGeometry(0.13, 0.14, 1.1, 7).rotateZ(Math.PI / 2), M(0, 0.14 + row * 0.25, -0.45 + c * 0.29 + row * 0.12).premultiply(B));
  }
}

/** barraca de feira com toldo listrado */
function stall(k: Kit, x: number, z: number, ry: number, color: THREE.Color, goods: 'fruit' | 'cloth' | 'pots') {
  const B = M(x, 0, z, ry);
  const a = (gg: THREE.BufferGeometry, m: BMatKey, lx: number, ly: number, lz: number, r = 0, rx = 0, rz = 0) => k.add(m, gg, M(lx, ly, lz, r, rx, rz).premultiply(B));
  a(box(2.4, 0.1, 1.1, T.wood), 'wood', 0, 0.95, 0);
  a(box(2.4, 0.8, 0.08, T.wood), 'wood', 0, 0.5, 0.5);
  for (const sx of [1, -1]) for (const sz of [1, -1]) a(box(0.1, 2.3, 0.1, 1), 'timber', sx * 1.15, 1.15, sz * 0.5);
  const aw = new THREE.PlaneGeometry(2.7, 1.7, 8, 3).rotateX(-Math.PI / 2 + 0.3);
  const pp = aw.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) pp.setY(i, pp.getY(i) - 0.06 * Math.sin((pp.getX(i) / 2.7 + 0.5) * Math.PI * 4));
  aw.computeVertexNormals();
  addColored(k, aw, M(0, 2.3, 0.15).premultiply(B), (p) => (Math.floor((p.x / 2.7 + 0.5) * 8) % 2 ? color : new THREE.Color('#efe6d0')));
  // franja
  addColored(k, new THREE.PlaneGeometry(2.7, 0.22), M(0, 2.0, 0.95).premultiply(B), (p) => (Math.floor((p.x / 2.7 + 0.5) * 8) % 2 ? color : new THREE.Color('#efe6d0')));
  for (let i = 0; i < 5; i++) {
    const gx = -0.9 + i * 0.45;
    if (goods === 'fruit') {
      a(box(0.36, 0.14, 0.3, T.wood), 'wood', gx, 1.07, -0.1);
      for (let j = 0; j < 4; j++) addColored(k, new THREE.SphereGeometry(0.06, 6, 5), M(gx - 0.08 + (j % 2) * 0.16, 1.18, -0.16 + Math.floor(j / 2) * 0.12).premultiply(B), [new THREE.Color('#b8362a'), new THREE.Color('#d9a032'), new THREE.Color('#6a8a2a'), new THREE.Color('#8a4a8a')][i % 4]);
    } else if (goods === 'cloth') {
      addColored(k, new THREE.BoxGeometry(0.34, 0.12, 0.3), M(gx, 1.07 + (i % 2) * 0.12, -0.1).premultiply(B), [new THREE.Color('#2f4f9a'), new THREE.Color('#b8452e'), new THREE.Color('#d9c48a'), new THREE.Color('#4f6a32')][i % 4]);
    } else {
      a(new THREE.LatheGeometry([new THREE.Vector2(0.05, 0), new THREE.Vector2(0.13, 0.08), new THREE.Vector2(0.14, 0.2), new THREE.Vector2(0.07, 0.3), new THREE.Vector2(0.08, 0.34)], 9), 'stone', gx, 1.0, -0.1);
    }
  }
}

/** mó de afiar (ferreiro) */
function grindstone(k: Kit, x: number, z: number) {
  k.add('stone', new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16).rotateZ(Math.PI / 2), M(x, 0.75, z));
  for (const s of [1, -1]) k.box('timber', 0.1, 0.8, 0.1, x + s * 0.15, 0.4, z);
  k.box('timber', 0.5, 0.06, 0.06, x, 0.75, z);
  k.add('timber', box(0.05, 0.3, 0.05, 1), M(x + 0.32, 0.6, z, 0, 0, 0.3));
}

// ====================================================================== peças "imperiais"
const GOLD = new THREE.Color('#c9a24a');
/** embasamento de cantaria em dois ressaltos: assenta o edifício num pódio de pedra */
function plinth(k: Kit, base: THREE.Matrix4, w: number, d: number, h = 0.55) {
  if (k.style === 'areia') {
    k.raw('stone', box(w + 1.0, h * 0.45, d + 1.0, T.stone), at(base, 0, h * 0.225, 0));
    k.raw('stone', box(w + 0.55, h, d + 0.55, T.stone), at(base, 0, h / 2, 0));
    return;
  }
  k.add('ashlar', box(w + 1.0, h * 0.45, d + 1.0, T.stone), at(base, 0, h * 0.225, 0));
  k.add('ashlar', box(w + 0.55, h, d + 0.55, T.stone), at(base, 0, h / 2, 0));
  k.add('stone', box(w + 0.62, 0.08, d + 0.62, T.stone), at(base, 0, h + 0.04, 0));
}

/** cornija de cantaria em três ressaltos (cinta entre pavimentos ou coroamento) */
function cornice(k: Kit, base: THREE.Matrix4, w: number, d: number, y: number, out = 0.22) {
  k.add('ashlar', box(w + out * 0.6, 0.14, d + out * 0.6, T.stone), at(base, 0, y + 0.07, 0));
  k.add('ashlar', box(w + out * 1.3, 0.1, d + out * 1.3, T.stone), at(base, 0, y + 0.19, 0));
  k.add('ashlar', box(w + out * 2, 0.12, d + out * 2, T.stone), at(base, 0, y + 0.3, 0));
}

/** pilastra de cantaria (base, fuste almofadado e capitel) numa fachada; normal = +z local após `ry` */
function pilaster(k: Kit, base: THREE.Matrix4, x: number, z: number, y0: number, h: number, ry = 0, wd = 0.5) {
  const B = at(base, x, 0, z, ry);
  const a = (g: THREE.BufferGeometry, m: BMatKey, ly: number, lz: number) => k.add(m, g, M(0, ly, lz).premultiply(B));
  a(box(wd + 0.16, 0.3, 0.3, T.stone), 'ashlar', y0 + 0.15, 0.1);
  a(box(wd, h - 0.6, 0.18, T.stone), 'ashlar', y0 + h / 2, 0.06);
  for (let i = 1; i < Math.floor((h - 0.6) / 0.5); i++) a(box(wd + 0.02, 0.05, 0.2, T.stone), 'stone', y0 + 0.3 + i * 0.5, 0.07);
  a(box(wd + 0.2, 0.14, 0.3, T.stone), 'ashlar', y0 + h - 0.22, 0.1);
  a(box(wd + 0.3, 0.1, 0.36, T.stone), 'ashlar', y0 + h - 0.08, 0.12);
}

/** brasão do reino: escudo nas cores do reino com faixa e moldura dourada, sob uma coroa */
function crest(k: Kit, base: THREE.Matrix4, x: number, y: number, z: number, ry: number, kingdom: THREE.Color, s = 1) {
  const B = at(base, x, y, z, ry);
  const sh = new THREE.Shape();
  sh.moveTo(-0.42, 0.45);
  sh.lineTo(0.42, 0.45);
  sh.lineTo(0.42, -0.05);
  sh.quadraticCurveTo(0.4, -0.42, 0, -0.62);
  sh.quadraticCurveTo(-0.4, -0.42, -0.42, -0.05);
  sh.closePath();
  const back = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 6 }).scale(s * 1.16, s * 1.12, 1).translate(0, 0.02 * s, 0);
  addColored(k, back, M(0, 0, 0).premultiply(B), GOLD);
  const face = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 6 }).scale(s, s, 1);
  addColored(k, face, M(0, 0, 0.05).premultiply(B), (p) => (Math.abs(p.x - p.y * 0.55) < 0.09 * s ? GOLD : kingdom));
  // coroa: aro e três pontas
  addColored(k, box(0.56 * s, 0.1 * s, 0.08, 1), M(0, 0.6 * s, 0.05).premultiply(B), GOLD);
  for (const cx of [-0.22, 0, 0.22]) addColored(k, new THREE.ConeGeometry(0.06 * s, 0.2 * s, 4), M(cx * s, 0.74 * s, 0.05).premultiply(B), GOLD);
  // mísula de pedra sob o escudo
  k.add('ashlar', box(0.5 * s, 0.16, 0.22, T.stone), M(0, -0.7 * s, 0.06).premultiply(B));
}

/** escadaria de cantaria diante de uma porta, do alto do pódio (h) ao chão; desce para +z local */
function steps(k: Kit, base: THREE.Matrix4, x: number, z: number, w: number, h: number, ry = 0) {
  const n = Math.max(2, Math.round(h / 0.17)), rise = h / n, run = 0.3;
  const B = at(base, x, 0, z, ry);
  for (let i = 0; i < n; i++) (k.style === 'areia' ? k.raw('stone', box(w + 0.1 * (n - i), rise * (n - i), run, T.stone), M(0, (rise * (n - i)) / 2, run * (i + 0.5)).premultiply(B)) : k.add('ashlar', box(w + 0.1 * (n - i), rise * (n - i), run, T.stone), M(0, (rise * (n - i)) / 2, run * (i + 0.5)).premultiply(B)));
}

/** remates de ferro nas pontas da cumeeira (cumeeira ao longo de x) */
function finials(k: Kit, base: THREE.Matrix4, xs: number[], y: number, z = 0) {
  if (k.style !== 'kingdom') return;
  for (const x of xs) {
    k.add('iron', tube(0.03, 0.015, 0.9, 6, 1), at(base, x, y + 0.45, z));
    k.add('iron', new THREE.SphereGeometry(0.07, 8, 6), at(base, x, y + 0.35, z));
    addColored(k, new THREE.ConeGeometry(0.05, 0.18, 6), at(base, x, y + 0.98, z), GOLD);
  }
}

// ====================================================================== modelos
/** Monta o modelo de um edifício no referencial local (frente = +z, base em y = 0). */
/** rampa do píer (coordenadas locais do Porto): topo da tábua de z0 (rente ao chão) a z1 (borda do tabuleiro) */
export const RAMP = { z1: -2.0, run: 2.5, rise: 0.63, top: 0.66, x: 0.65, w: 1.7 };
export function buildingKit(id: BuildingId, kingdom: THREE.Color, opts: { pierLen?: number; style?: BStyle } = {}): Kit {
  const k = new Kit();
  k.style = opts.style ?? 'kingdom';
  const O = new THREE.Matrix4();
  switch (id) {
    case 'house': {
      // casa senhorial de pedra: pódio de cantaria, térreo de pedra, sobrado rebocado com cunhais e
      // pilastras, cornijas em ressalto, empenas de pedra, telhado de ardósia com lucarnas e remates,
      // brasão do reino ao centro da fachada
      const W = 5.6, D = 4.6, P = 0.5, g0 = 3.0, u = 2.9, rh = 4.1;
      const top = g0 + 0.36 + u;
      plinth(k, O, W, D, P);
      stoneStorey(k, O, W, D, 0, g0);
      cornice(k, O, W, D, g0, 0.18);
      k.add('plaster', box(W, u, D, T.plaster), at(O, 0, g0 + 0.36 + u / 2, 0));
      quoins(k, O, W, D, g0 + 0.36, u);
      for (const x of [-0.65, 0.65]) pilaster(k, O, x, D / 2, g0 + 0.36, u, 0, 0.34);
      cornice(k, O, W, D, top, 0.26);
      gable(k, O, W + 0.3, D + 0.5, top + 0.36, rh, 'roof', 'stone', 0.4);
      finials(k, O, [-(W + 0.3) / 2 - 0.4, (W + 0.3) / 2 + 0.4], top + 0.36 + rh + 0.12);
      for (const x of [-1.35, 1.35]) dormer(k, O, x, top + 0.36, D + 0.5, rh, 1, 'roof');
      chimney(k, O, 2.0, -0.9, top - 0.4, top + rh + 1.4);
      doorF(k, O, 1.15, D / 2 + 0.02, 0, { w: 1.1, h: 2.2, y: P, stone: true, arch: true });
      steps(k, O, 1.15, D / 2 + 0.3, 1.5, P);
      windowF(k, O, -1.25, P + 1.3, D / 2 + 0.02, 0, { stone: true, arch: true, w: 0.75, h: 1.05 });
      crest(k, O, 0, g0 + 0.36 + u * 0.55, D / 2 + 0.1, 0, kingdom, 0.6);
      for (const x of [-1.75, 1.75]) windowF(k, O, x, g0 + 0.36 + 1.35, D / 2 + 0.02, 0, { stone: true, arch: true, flowers: true, w: 0.72, h: 1.15 });
      for (const x of [-1.2, 1.2]) windowF(k, O, x, g0 + 0.36 + 1.35, -(D / 2 + 0.02), Math.PI, { stone: true, w: 0.7, h: 1.0 });
      windowF(k, O, W / 2 + 0.02, P + 1.25, -0.6, Math.PI / 2, { stone: true, arch: true, w: 0.6, h: 0.85 });
      windowF(k, O, W / 2 + 0.02, g0 + 0.36 + 1.35, 0, Math.PI / 2, { stone: true, w: 0.65, h: 1.0 });
      // telheiro lateral com lenha, barril e cerca de horta
      k.add('roof', gableRoof(1.4, 3.0, 0.5, 0.15, T.roof), M(-W / 2 - 0.85, 2.1, 0, Math.PI / 2));
      for (const z of [-1.3, 1.3]) k.box('timber', 0.12, 2.1, 0.12, -W / 2 - 1.45, 1.05, z);
      woodpile(k, -W / 2 - 0.9, 0, Math.PI / 2, 10);
      k.barrel(W / 2 + 0.6, D / 2 + 0.5, 0, 0.9);
      k.fence([[-3.9, 3.3], [-3.9, 4.6], [-1.2, 4.6]], 0.75);
      k.blocks.push([0, 0, 3.6, 2.9]);
      k.points.door = new THREE.Vector3(1.15, 0, 3.6);
      break;
    }
    case 'barracks': {
      // quartel: salão de pedra de dois pavimentos, torre de vigia ameada, pátio de treino cercado
      const W = 13, D = 7, g0 = 3.4, u = 3.0, rh = 3.8, cz = -3.6;
      const B = M(-1, 0, cz);
      stoneStorey(k, B, W, D, 0, g0);
      corbels(k, B, W, D, g0, 0.3);
      timberStorey(k, B, W + 0.2, D + 0.6, g0, u, 0);
      gable(k, B, W + 0.2, D + 0.6, g0 + u, rh, 'roof', 'plaster', 0.55);
      for (const x of [-3.5, 0.5, 3.8]) dormer(k, B, x, g0 + u, D + 0.6, rh, 1, 'roof');
      chimney(k, B, -4.6, -1.2, g0 + u, g0 + u + rh + 1.1);
      doorF(k, B, 0, D / 2 + 0.02, 0, { w: 1.9, h: 2.7, stone: true, arch: true });
      for (const x of [-5, -2.6, 2.6, 5]) windowF(k, B, x, 1.9, D / 2 + 0.02, 0, { stone: true, w: 0.55, h: 1.0, arch: true });
      for (const x of [-5, -2.5, 0, 2.5, 5]) windowF(k, B, x, g0 + 1.35, D / 2 + 0.36, 0, { w: 0.7, h: 1.0, lit: x === 0 });
      // torre de vigia no canto
      const T0 = M(6.4, 0, cz - 2.2);
      stoneStorey(k, T0, 3.8, 3.8, 0, 10.5);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.add('stone', box(0.6, 0.8, 0.45, T.stone), at(T0, Math.round(Math.cos(a) * 1.7 * 1.2) / 1.2 * 0.95, 10.9, Math.round(Math.sin(a) * 1.7 * 1.2) / 1.2 * 0.95));
      }
      k.add('ashlar', box(4.3, 0.25, 4.3, T.stone), at(T0, 0, 10.5, 0));
      k.cone('roof', 2.6, 3.4, 4, 0.12, at(T0, 0, 10.6, 0, Math.PI / 4));
      for (const y of [4, 7.2]) windowF(k, T0, 0, y, 1.92, 0, { stone: true, w: 0.4, h: 0.8 });
      banner(k, 6.4, cz - 2.2 + 0.1, 15.8, kingdom);
      // escudos de armas na fachada
      for (const x of [-3.8, 1.8]) addColored(k, new THREE.CylinderGeometry(0.5, 0.5, 0.06, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI), M(x - 1, g0 + u * 0.55, cz + D / 2 + 0.42), (p) => (Math.abs(p.x) < 0.07 ? new THREE.Color('#c29a45') : kingdom));
      // pátio: paliçada baixa, alvos, bonecos, cavaletes de armas, barril e carroça
      k.fence([[-9.4, 0.9], [-9.4, 7.6], [8.6, 7.6], [8.6, 0.9]], 1.05);
      for (const x of [-7, -4.6]) archeryTarget(k, x, 6.6, Math.PI);
      for (const x of [-1.2, 1.2, 3.6]) dummy(k, x, 5.6);
      weaponRack(k, 6.6, 3.0, -Math.PI / 2, kingdom);
      k.barrel(7.6, 6.6);
      k.barrel(7.1, 6.9, 0, 0.85);
      cart(k, -7.8, 2.6, 0.4, 'crates');
      banner(k, -9.4, 0.9, 4.2, kingdom);
      banner(k, 8.6, 0.9, 4.2, kingdom);
      k.blocks.push([-1, cz, 7.2, 4.0], [6.4, cz - 2.2, 2.2, 2.2], [-9.4, 4.25, 0.2, 3.35], [8.6, 4.25, 0.2, 3.35], [-0.4, 7.6, 9.0, 0.2]);
      k.points.door = new THREE.Vector3(-1, 0, 0.9);
      k.points.yard = new THREE.Vector3(0, 0, 4.2);
      break;
    }
    case 'stable': {
      // estábulo: celeiro alto de tábuas sobre base de pedra, telhado de colmo, palheiro com guincho,
      // baias laterais, piquete cercado, bebedouro, feno e carroça
      const W = 12, D = 8, cz = -2.6;
      const B = M(0, 0, cz);
      k.add('stone', box(W + 0.3, 1.0, D + 0.3, T.stone), at(B, 0, 0.5, 0));
      quoins(k, B, W + 0.3, D + 0.3, 0, 1.0);
      k.add('wood', box(W, 3.6, D, T.wood), at(B, 0, 1.0 + 1.8, 0));
      // tábuas verticais (mata-juntas) e esteios
      for (const sz of [1, -1]) for (let i = 0; i <= 16; i++) k.add('timber', box(0.06, 3.6, 0.04, 1), at(B, -W / 2 + (i / 16) * W, 2.8, sz * (D / 2 + 0.02)));
      for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const sz of [1, -1]) k.add('timber', box(0.3, 3.7, 0.3, T.wood), at(B, x, 2.85, sz * (D / 2 + 0.05)));
      gable(k, B, W, D, 4.6, 4.2, 'thatch', 'plaster', 0.7);
      // grande portão de duas folhas abertas
      k.add('dark', box(3.4, 3.1, 0.1, 1), at(B, 0, 2.55, D / 2 + 0.03));
      for (const s of [1, -1]) {
        k.add('paint', box(1.7, 3.1, 0.1, T.wood), at(B, s * 2.55, 2.55, D / 2 + 0.85, s * 1.1));
        k.add('timber', box(1.75, 0.12, 0.13, 1), at(B, s * 2.55, 2.55, D / 2 + 0.9, s * 1.1, 0, s * 0.95));
      }
      k.add('timber', box(3.9, 0.3, 0.3, T.wood), at(B, 0, 4.2, D / 2 + 0.1));
      // porta do palheiro na empena e viga do guincho
      k.add('dark', box(0.1, 1.2, 1.3, 1), at(B, W / 2 + 0.12, 5.6, 0));
      k.add('timber', box(1.6, 0.18, 0.18, T.wood), at(B, W / 2 + 0.7, 6.7, 0));
      k.add('timber', box(0.02, 1.2, 0.02, 1), at(B, W / 2 + 1.35, 6.0, 0));
      k.add('straw', new THREE.SphereGeometry(0.45, 8, 6).scale(1, 0.7, 1), at(B, W / 2 + 0.2, 5.1, 0.2));
      for (const z of [-1.6, 1.6]) windowF(k, B, -W / 2 - 0.02, 2.6, z, -Math.PI / 2, { w: 0.9, h: 0.6 });
      // baias com telheiro
      k.add('thatch', gableRoof(5.0, 2.8, 0.7, 0.3, T.roof), at(B, -W / 2 - 1.5, 2.6, 0, Math.PI / 2));
      for (const z of [-2.5, 0, 2.5]) k.add('timber', box(0.2, 2.6, 0.2, T.wood), at(B, -W / 2 - 2.7, 1.3, z));
      for (const z of [-1.25, 1.25]) k.add('wood', box(2.6, 1.3, 0.08, T.wood), at(B, -W / 2 - 1.4, 0.65, z));
      for (const z of [-2.2, -1.6, 0.3, 0.9]) k.hay(-W / 2 - 0.8, cz + z, 0, z);
      // piquete
      k.fence([[-8.8, 2.0], [-8.8, 7.0], [8.8, 7.0], [8.8, 2.0]], 1.2);
      k.add('wood', box(2.4, 0.5, 0.6, T.wood), M(-4.2, 0.25, 6.2));
      k.add('dark', box(2.2, 0.05, 0.45, 1), M(-4.2, 0.47, 6.2));
      for (const [x, z, r] of [[5.2, 4.0, 0.3], [6.4, 3.6, 1.2], [5.8, 4.9, 2.0]] as [number, number, number][]) k.hay(x, z, 0, r);
      k.hay(6.0, 4.1, 0.5, 0.7);
      cart(k, 7.0, -1.0, 0.2, 'hay');
      for (let i = 0; i < 3; i++) k.add('iron', new THREE.TorusGeometry(0.12, 0.02, 4, 10, Math.PI), M(-1.5 + i * 0.4, 3.5, cz + D / 2 + 0.06));
      banner(k, -8.8, 2.0, 4.5, kingdom);
      k.blocks.push([0, cz, 6.4, 4.3], [-W / 2 - 1.5, cz, 1.5, 2.8], [-8.8, 4.5, 0.2, 2.5], [8.8, 4.5, 0.2, 2.5], [0, 7, 8.9, 0.2]);
      k.points.door = new THREE.Vector3(0, 0, 2.2);
      k.points.yard = new THREE.Vector3(0, 0, 4.6);
      break;
    }
    case 'market': {
      // mercado: casa de câmbio de dois pavimentos com arcada aberta e torre do sino; bancas com toldos
      const W = 9, D = 6, g0 = 3.2, u = 2.8, rh = 3.4, cz = -2.8;
      const B = M(0, 0, cz);
      // arcada (pilares de pedra) no térreo
      k.add('stone', box(W + 0.4, 0.3, D + 0.4, T.stone), at(B, 0, 0.15, 0));
      for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const sz of [1, -1]) {
        k.add('ashlar', box(0.55, g0, 0.55, T.stone), at(B, x, g0 / 2, sz * D / 2));
      }
      for (const sz of [1, -1]) for (const x of [-W / 3, 0, W / 3])
        k.add('stone', archedWall(W / 3 - 0.5, 1.0, 0.45, W / 3 - 0.7, 0.75, T.stone), at(B, x, g0 - 1.0, sz * D / 2));
      k.add('stone', box(W + 0.4, 0.3, D + 0.4, T.stone), at(B, 0, g0 - 0.15, 0));
      timberStorey(k, B, W + 0.4, D + 0.4, g0, u, 2);
      gable(k, B, W + 0.4, D + 0.4, g0 + u, rh, 'tile', 'plaster', 0.5);
      for (const x of [-2.8, 0, 2.8]) windowF(k, B, x, g0 + 1.3, D / 2 + 0.26, 0, { flowers: x !== 0, w: 0.75, h: 1.0 });
      dormer(k, B, -2.2, g0 + u, D + 0.4, rh, 1, 'tile');
      // torre do sino sobre a cumeeira
      const top = g0 + u + rh;
      k.add('timber', box(1.3, 1.6, 1.3, T.wood), at(B, 2.2, top + 0.4, 0));
      k.add('dark', box(1.0, 0.9, 1.34, 1), at(B, 2.2, top + 0.6, 0));
      k.add('iron', new THREE.LatheGeometry([new THREE.Vector2(0.02, 0.4), new THREE.Vector2(0.16, 0.32), new THREE.Vector2(0.22, 0.05), new THREE.Vector2(0.26, 0)], 10), at(B, 2.2, top + 0.35, 0));
      k.cone('tile', 1.05, 1.6, 4, 0.15, at(B, 2.2, top + 1.2, 0, Math.PI / 4));
      // balança e mercadorias sob a arcada
      k.box('timber', 0.1, 1.8, 0.1, -1.5, 0.9, cz);
      k.box('timber', 1.4, 0.06, 0.06, -1.5, 1.75, cz);
      for (const s of [1, -1]) k.add('iron', new THREE.CylinderGeometry(0.22, 0.18, 0.05, 10), M(-1.5 + s * 0.65, 1.2, cz));
      for (const [x, z] of [[1.2, -1.5], [1.9, -2.3], [2.6, -3.6], [-3.2, -4.2], [-2.4, -3.8]] as [number, number][]) k.crate(x, z, 0.65, 0.3, x);
      for (const [x, z] of [[0.4, -4.4], [3.4, -2.0]] as [number, number][]) k.barrel(x, z, 0.3);
      for (let i = 0; i < 4; i++) k.sack(-3.6 + i * 0.45, -1.6, 0.3, i);
      // bancas ao redor da praça
      stall(k, -5.4, 3.6, 0.25, new THREE.Color('#a0402e'), 'fruit');
      stall(k, -1.4, 4.6, 0, new THREE.Color('#2f5a8a'), 'cloth');
      stall(k, 2.8, 4.4, -0.15, new THREE.Color('#b88a2a'), 'pots');
      stall(k, 6.4, 2.6, -0.6, new THREE.Color('#4f7a3a'), 'fruit');
      cart(k, -6.6, -1.0, 1.2, 'crates');
      banner(k, 4.8, 0.0, 5, kingdom);
      k.blocks.push([0, cz, 4.9, 3.4], [-5.4, 3.6, 1.4, 0.7], [-1.4, 4.6, 1.4, 0.7], [2.8, 4.4, 1.4, 0.7], [6.4, 2.6, 1.4, 0.7]);
      k.points.door = new THREE.Vector3(0, 0, 1.6);
      break;
    }
    case 'university': {
      // universidade: colégio em quadra (sem torre sineira nem coruchéu, para não lembrar uma igreja):
      // biblioteca de dois pavimentos ao fundo, duas alas com claustro em arcada voltado ao pátio,
      // observatório redondo com cúpula de cobre e luneta, pátio-jardim com poço, esfera armilar e bancos
      const LIB = M(0, 0, -5.4);
      const W = 15, D = 5.6, g0 = 3.6, u = 3.0, rh = 4.0;
      stoneStorey(k, LIB, W, D, 0, g0);
      corbels(k, LIB, W, D, g0, 0.3);
      timberStorey(k, LIB, W + 0.2, D + 0.6, g0, u, 2);
      gable(k, LIB, W + 0.2, D + 0.6, g0 + u, rh, 'roof', 'plaster', 0.5);
      for (const x of [-4.5, -1.5, 1.5, 4.5]) dormer(k, LIB, x, g0 + u, D + 0.6, rh, 1, 'roof');
      chimney(k, LIB, -5.6, -1.2, g0 + u, g0 + u + rh + 1.0);
      // janelões retangulares de biblioteca (mainéis de pedra), acesos no andar de leitura
      for (const x of [-5.4, -3.2, 3.2, 5.4]) windowF(k, LIB, x, 1.9, D / 2 + 0.02, 0, { stone: true, w: 1.0, h: 1.6 });
      for (const x of [-5.4, -2.7, 0, 2.7, 5.4]) windowF(k, LIB, x, g0 + 1.45, D / 2 + 0.36, 0, { w: 0.95, h: 1.2, lit: x !== 0, flowers: x === 0 });
      doorF(k, LIB, 0, D / 2 + 0.02, 0, { w: 1.8, h: 2.7, stone: true, canopy: 'roof' });
      // brasão do saber (livro aberto) sobre a porta
      addColored(k, box(1.1, 0.7, 0.05, 1), at(LIB, 0, 3.15, D / 2 + 0.06), (p) => (Math.abs(p.x) < 0.04 ? new THREE.Color('#5a3a22') : Math.abs(p.y) > 0.28 || Math.abs(p.x) > 0.48 ? new THREE.Color('#c29a45') : new THREE.Color('#efe6d0')));
      // alas laterais com claustro (cumeeira ao longo de z)
      for (const s of [1, -1]) {
        const WG = M(s * 7.4, 0, 0.6, Math.PI / 2);
        const L = 7.0, d = 4.2, h0 = 3.2, u1 = 2.6, r1 = 3.2;
        stoneStorey(k, WG, L, d, 0, h0);
        timberStorey(k, WG, L + 0.2, d + 0.3, h0, u1, s > 0 ? 0 : 1);
        gable(k, WG, L + 0.2, d + 0.3, h0 + u1, r1, 'roof', 'plaster', 0.45);
        // arcada do claustro voltada para o pátio
        const fz = -s;
        for (let i = -1; i <= 1; i++) k.add('stone', archedWall(L / 3, h0 - 0.3, 0.4, L / 3 - 0.75, h0 - 0.75, T.stone), at(WG, (i * L) / 3, 0, fz * (d / 2 + 1.1)));
        k.add('ashlar', box(L + 0.3, 0.2, 0.55, T.stone), at(WG, 0, h0 - 0.2, fz * (d / 2 + 1.1)));
        k.add('roof', box(L + 0.5, 0.12, 1.6, T.roof), at(WG, 0, h0 + 0.15, fz * (d / 2 + 0.7), 0, fz * 0.3));
        k.add('stone', box(L, 0.15, 1.2, T.stone), at(WG, 0, 0.07, fz * (d / 2 + 0.6)));
        for (let i = -1; i <= 1; i++) windowF(k, WG, (i * L) / 3, h0 + 1.3, fz * (d / 2 + 0.17), fz > 0 ? 0 : Math.PI, { w: 0.75, h: 1.0, flowers: i === 0 });
        for (let i = -1; i <= 1; i++) windowF(k, WG, (i * L) / 3, h0 + 1.3, -fz * (d / 2 + 0.17), fz > 0 ? Math.PI : 0, { w: 0.75, h: 1.0 });
      }
      // observatório: torre redonda com cúpula de cobre (verdete), fenda e luneta
      const OB = M(-7.8, 0, -6.4);
      k.add('stone', tube(2.3, 2.2, 9.0, 16, T.stone, false), at(OB, 0, 4.5, 0));
      k.add('ashlar', tube(2.45, 2.45, 0.3, 16, T.stone, false), at(OB, 0, 0.15, 0));
      k.add('ashlar', tube(2.5, 2.5, 0.35, 16, T.stone, false), at(OB, 0, 9.05, 0));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        k.add('ashlar', box(0.3, 0.32, 0.25, T.stone), at(OB, Math.cos(a) * 2.42, 8.8, Math.sin(a) * 2.42, -a));
      }
      addColored(k, new THREE.SphereGeometry(2.25, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), at(OB, 0, 9.2, 0), (p) => (Math.abs(p.x) < 0.28 && p.z > 0 ? new THREE.Color('#1a1b1e') : new THREE.Color(Math.abs(Math.atan2(p.z, p.x) * 8) % 1 < 0.08 ? '#3f6a5c' : '#5f907e')));
      k.add('iron', tube(0.17, 0.12, 3.0, 8, 1), at(OB, 0, 11.0, 1.4, 0, 0.9));
      k.add('iron', new THREE.SphereGeometry(0.14, 6, 4), at(OB, 0, 12.5, 2.1));
      for (const y of [2.2, 5.0, 7.4]) windowF(k, OB, 0, y, 2.28, 0, { stone: true, w: 0.5, h: 0.9 });
      // pátio: poço, esfera armilar, bancos, canteiros e púlpito
      const R = M(0, 0, 2.6);
      k.add('stone', tube(0.75, 0.75, 0.8, 12, T.stone, false), at(R, 0, 0.4, 0));
      k.add('dark', new THREE.CircleGeometry(0.62, 12).rotateX(-Math.PI / 2), at(R, 0, 0.78, 0));
      for (const s of [1, -1]) k.box('timber', 0.14, 2.0, 0.14, s * 0.75, 1.0, 2.6);
      k.add('tile', gableRoof(1.8, 1.6, 0.6, 0.12, T.roof), at(R, 0, 2.0, 0));
      k.box('ashlar', 0.8, 1.0, 0.8, 3.4, 0.5, 5.2);
      for (const [ry, rx] of [[0.6, 0.5], [-0.4, 1.2], [0, 0]] as [number, number][]) k.add('iron', new THREE.TorusGeometry(0.44, 0.03, 5, 20), M(3.4, 1.5, 5.2, ry, rx, rx === 0 ? 1.57 : 0));
      for (const x of [-3.4, 3.4]) {
        k.box('ashlar', 1.6, 0.12, 0.45, x, 0.45, 0.4);
        for (const q of [1, -1]) k.box('stone', 0.3, 0.45, 0.4, x + q * 0.6, 0.22, 0.4);
      }
      for (const x of [-3.0, 3.0]) {
        k.box('ashlar', 2.6, 0.25, 1.4, x, 0.12, 3.6);
        addColored(k, box(2.3, 0.3, 1.1, 1), M(x, 0.35, 3.6), (p) => (p.y > 0.05 ? new THREE.Color(Math.sin(p.x * 9) > 0.3 ? '#b8362a' : '#4f7a3a') : new THREE.Color('#3f6a2a')));
      }
      k.box('timber', 0.5, 1.1, 0.4, -1.6, 0.55, 5.6);
      k.add('wood', box(0.7, 0.06, 0.5, T.wood), M(-1.6, 1.15, 5.6, 0, 0.35));
      // mureta frontal com portão aberto e pilares
      for (const s of [1, -1]) {
        k.add('stone', box(7.8, 0.9, 0.5, T.stone), M(s * 5.6, 0.45, 7.6));
        k.add('ashlar', box(8.0, 0.14, 0.6, T.stone), M(s * 5.6, 0.95, 7.6));
        k.add('ashlar', box(0.8, 2.2, 0.8, T.stone), M(s * 1.75, 1.1, 7.6));
        k.add('ashlar', new THREE.SphereGeometry(0.32, 10, 6), M(s * 1.75, 2.5, 7.6));
      }
      banner(k, -2.6, 7.0, 4.6, kingdom);
      banner(k, 2.6, 7.0, 4.6, kingdom);
      k.blocks.push([0, -5.4, 7.6, 3.2], [7.4, 0.6, 2.4, 3.6], [-7.4, 0.6, 2.4, 3.6], [-7.8, -6.4, 2.4, 2.4], [5.6, 7.6, 3.9, 0.3], [-5.6, 7.6, 3.9, 0.3], [0, 2.6, 0.9, 0.9]);
      k.points.door = new THREE.Vector3(0, 0, -1.6);
      break;
    }
    case 'church': {
      // igreja românico-gótica: nave longa de cantaria (eixo z) com contrafortes e janelas ogivais,
      // abside semicircular ao fundo, torre sineira com coruchéu na fachada (+z), rosácea, portal
      // em arco com degraus, pequeno cemitério cercado com lápides e cruzes
      const NV = M(0, 0, -1.0, Math.PI / 2); // x local → -z do mundo
      const L = 14, D = 7.4, h = 7.6, rh = 5.2;
      stoneStorey(k, NV, L, D, 0, h);
      gable(k, NV, L, D, h, rh, 'roof', 'stone', 0.45);
      for (let i = 0; i < 4; i++) {
        const x = -L / 2 + 2.2 + i * 3.2;
        for (const sz of [1, -1]) {
          k.add('stone', box(0.6, h * 0.82, 0.9, T.stone), at(NV, x - 1.6, h * 0.41, sz * (D / 2 + 0.42)));
          k.add('ashlar', box(0.66, 0.6, 1.0, T.stone), at(NV, x - 1.6, h * 0.82 + 0.1, sz * (D / 2 + 0.38), 0, sz * -0.45));
          windowF(k, NV, x, 3.9, sz * (D / 2 + 0.02), sz > 0 ? 0 : Math.PI, { stone: true, w: 0.7, h: 2.4, arch: true, lit: i === 1 && sz > 0 });
        }
      }
      k.add('stone', box(0.6, h * 0.82, 0.9, T.stone), at(NV, L / 2 - 0.2 + 0.0, h * 0.41, D / 2 + 0.42));
      // abside (meio cilindro + meia cúpula cônica)
      const AP = at(NV, L / 2, 0, 0);
      k.add('stone', new THREE.CylinderGeometry(3.3, 3.3, h - 1.0, 14, 3, true, 0, Math.PI), AP.clone().multiply(M(0, (h - 1.0) / 2, 0)));
      k.cone('roof', 3.6, 3.4, 14, 0.1, AP.clone().multiply(M(0, h - 1.05, 0)));
      for (const a of [0.5, 1.57, 2.64]) windowF(k, AP, Math.sin(a) * 3.32, 3.6, Math.cos(a) * 3.32, a, { stone: true, w: 0.5, h: 1.8, arch: true });
      // torre sineira na fachada
      const TW = M(0, 0, 7.2);
      const th = 15.5;
      stoneStorey(k, TW, 4.6, 4.6, 0, th);
      k.add('ashlar', box(5.0, 0.3, 5.0, T.stone), at(TW, 0, 9.0, 0));
      for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const F = at(TW, 0, 0, 0, r);
        k.add('dark', box(1.5, 2.6, 0.1, 1), F.clone().multiply(M(0, th - 2.3, 2.32)));
        k.add('ashlar', new THREE.CylinderGeometry(0.95, 0.95, 0.3, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), F.clone().multiply(M(0, th - 1.0, 2.38)));
        k.add('ashlar', box(0.22, 2.6, 0.3, T.stone), F.clone().multiply(M(0, th - 2.3, 2.36)));
      }
      k.add('iron', new THREE.LatheGeometry([new THREE.Vector2(0.02, 0.7), new THREE.Vector2(0.28, 0.6), new THREE.Vector2(0.42, 0.1), new THREE.Vector2(0.5, 0)], 12), at(TW, 0, th - 3.2, 0));
      k.add('ashlar', box(5.1, 0.35, 5.1, T.stone), at(TW, 0, th + 0.1, 0));
      k.cone('roof', 2.9, 9.0, 8, 0.08, at(TW, 0, th + 0.25, 0, Math.PI / 8));
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        k.add('roof', new THREE.ConeGeometry(0.4, 1.6, 6), at(TW, Math.cos(a) * 2.25, th + 1.0, Math.sin(a) * 2.25));
      }
      k.add('iron', box(0.12, 1.6, 0.12, 1), at(TW, 0, th + 10.0, 0));
      k.add('iron', box(0.8, 0.12, 0.12, 1), at(TW, 0, th + 10.3, 0));
      // portal, rosácea e janelas da torre
      doorF(k, TW, 0, 2.32, 0, { w: 1.9, h: 3.2, stone: true, arch: true });
      k.add('ashlar', archRingGeo(2.0, 3.25), at(TW, 0, 0, 2.36));
      addColored(k, new THREE.CircleGeometry(0.95, 24), at(TW, 0, 6.6, 2.34), (p) => {
        const r = Math.hypot(p.x, p.y), a = Math.atan2(p.y, p.x);
        if (r > 0.82) return new THREE.Color('#bdb5a2');
        if (r < 0.2) return new THREE.Color('#e0b23a');
        return new THREE.Color(Math.cos(a * 8) > 0.6 ? '#bdb5a2' : (Math.floor((a + 3.2) * 1.3) % 2 ? '#2f4f8a' : '#9a2a26'));
      });
      for (const y of [10.4]) for (const sx of [1, -1]) windowF(k, TW, sx * 2.32, y, 0, sx * Math.PI / 2, { stone: true, w: 0.45, h: 1.3, arch: true });
      k.add('ashlar', box(4.2, 0.2, 2.0, T.stone), at(TW, 0, 0.1, 3.2));
      k.add('ashlar', box(3.6, 0.2, 1.4, T.stone), at(TW, 0, 0.3, 2.9));
      // cemitério ao lado (lado +x)
      k.fence([[5.0, 6.0], [9.4, 6.0], [9.4, -6.0], [5.0, -6.0]], 0.8);
      for (let i = 0; i < 9; i++) {
        const gx = 6.2 + (i % 3) * 1.25, gz = -4.4 + Math.floor(i / 3) * 2.6 + (i % 2) * 0.3;
        if (i % 3 === 1) {
          k.add('ashlar', box(0.12, 1.0, 0.1, 1), M(gx, 0.5, gz));
          k.add('ashlar', box(0.55, 0.12, 0.1, 1), M(gx, 0.75, gz));
        } else {
          k.add('ashlar', box(0.55, 0.75, 0.12, T.stone), M(gx, 0.37, gz, (i % 2) * 0.08, 0, (i % 4 - 1.5) * 0.04));
          k.add('ashlar', new THREE.CylinderGeometry(0.275, 0.275, 0.12, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), M(gx, 0.75, gz));
        }
        k.add('straw', box(0.7, 0.08, 1.5, 1), M(gx, 0.04, gz + 0.85));
      }
      banner(k, -3.0, 9.0, 4.4, kingdom);
      k.blocks.push([0, -1.0, 3.9, 7.0], [0, -9.4, 3.3, 1.8], [0, 7.2, 2.4, 2.4], [9.4, 0, 0.2, 6.0], [7.2, 6.0, 2.2, 0.2], [7.2, -6.0, 2.2, 0.2]);
      k.points.door = new THREE.Vector3(0, 0, 10.6);
      break;
    }
    case 'tavern': {
      // taverna: casarão de dois pavimentos com andar projetado e telhado de colmo, alpendre com
      // mesas e bancos, placa pendurada com caneca, barris, lanternas e janelas acesas
      const B = M(0, 0, -2.2);
      const W = 9.6, D = 6.0, g0 = 3.0, j = 0.4, u = 2.7, rh = 4.0;
      stoneStorey(k, B, W, D, 0, g0);
      corbels(k, B, W, D, g0, j);
      timberStorey(k, B, W + 0.2, D + j * 2, g0, u, 2);
      gable(k, B, W + 0.2, D + j * 2, g0 + u, rh, 'tile', 'plaster', 0.7);
      for (const x of [-2.8, 2.6]) dormer(k, B, x, g0 + u, D + j * 2, rh, 1, 'tile');
      chimney(k, B, -3.6, -1.0, g0 + u - 0.5, g0 + u + rh + 1.0);
      chimney(k, B, 3.8, 1.2, g0 + u - 0.5, g0 + u + rh + 0.6);
      doorF(k, B, 0.6, D / 2 + 0.02, 0, { w: 1.5, h: 2.3, stone: true });
      for (const x of [-3.2, -1.4, 2.6]) windowF(k, B, x, 1.6, D / 2 + 0.02, 0, { stone: true, w: 0.9, h: 0.95, lit: true });
      for (const x of [-3.4, -1.2, 1.2, 3.4]) windowF(k, B, x, g0 + 1.3, D / 2 + j + 0.06, 0, { flowers: x < 0, w: 0.8, h: 1.0, lit: x > 0 });
      for (const x of [-2.4, 2.4]) windowF(k, B, x, g0 + 1.3, -(D / 2 + j + 0.06), Math.PI, { w: 0.8, h: 1.0 });
      // alpendre de colmo com esteios
      for (const x of [-4.6, -1.6, 1.6, 4.6]) k.box('timber', 0.22, 2.6, 0.22, x, 1.3, 3.0);
      k.box('timber', 9.6, 0.22, 0.24, 0, 2.65, 3.0);
      k.add('tile', box(10.2, 0.22, 2.6, T.roof), M(0, 3.05, 1.9, 0, 0.32));
      // placa: suporte de ferro e tabuleta com caneca
      k.box('iron', 0.06, 0.06, 1.3, 4.9, 2.4, 3.7);
      for (const s of [1, -1]) k.box('iron', 0.02, 0.4, 0.02, 4.9, 2.18, 3.7 + s * 0.4);
      addColored(k, box(0.06, 0.8, 1.0, 1), M(4.9, 1.75, 3.7), (p) => {
        if (Math.abs(p.y) > 0.34 || Math.abs(p.z) > 0.44) return new THREE.Color('#3a2a1c');
        const mug = Math.abs(p.z + 0.05) < 0.17 && p.y > -0.25 && p.y < 0.18;
        const handle = p.z > 0.12 && p.z < 0.26 && Math.abs(p.y + 0.03) < 0.12;
        return mug ? new THREE.Color(p.y > 0.1 ? '#efe6d0' : '#c29a45') : handle ? new THREE.Color('#c29a45') : new THREE.Color('#6a2a22');
      });
      // mesas e bancos no terreiro
      for (const [x, z, r] of [[-3.2, 5.4, 0.1], [0.4, 6.2, -0.2], [3.4, 5.2, 0.3]] as [number, number, number][]) {
        const TB = M(x, 0, z, r);
        k.add('wood', box(2.0, 0.1, 0.8, T.wood), TB.clone().multiply(M(0, 0.78, 0)));
        for (const s of [1, -1]) k.add('timber', box(0.1, 0.75, 0.7, 1), TB.clone().multiply(M(s * 0.8, 0.38, 0)));
        for (const s of [1, -1]) {
          k.add('wood', box(1.9, 0.08, 0.3, T.wood), TB.clone().multiply(M(0, 0.45, s * 0.7)));
          for (const q of [1, -1]) k.add('timber', box(0.08, 0.42, 0.26, 1), TB.clone().multiply(M(q * 0.75, 0.21, s * 0.7)));
        }
        for (const q of [-0.5, 0.4]) k.add('iron', tube(0.06, 0.05, 0.16, 6, 1), TB.clone().multiply(M(q, 0.91, (q > 0 ? 0.1 : -0.15))));
      }
      for (const [x, z] of [[5.3, 1.0], [5.9, 1.4], [5.5, 0.2], [-5.4, 2.6]] as [number, number][]) k.barrel(x, z);
      k.barrel(5.6, 0.7, 0.9, 0.9);
      k.crate(-5.6, 3.6, 0.6);
      woodpile(k, -5.6, -2.6, Math.PI / 2, 8);
      cart(k, -6.4, 5.6, 0.9, 'crates');
      k.blocks.push([0, -2.2, 5.0, 3.5], [-3.2, 5.4, 1.1, 0.8], [0.4, 6.2, 1.1, 0.8], [3.4, 5.2, 1.1, 0.8], [5.6, 0.8, 0.8, 1.0]);
      k.points.door = new THREE.Vector3(0.6, 0, 3.8);
      break;
    }
    case 'rp_warehouse': {
      // armazém: galpão comprido de pedra com sobrado enxaimel em balanço, dois portões em arco para
      // carroças, lucarnas de carga, guincho no oitão leste (portas do sótão, viga com escora e
      // telhadinho, roldana, corda, fardo içado, sarilho), alpendre de carga a oeste e pátio aberto a
      // leste onde as pilhas crescem; barris, caixotes, sacos, balança e tabuleta com barril pintado
      const W = 11.6, D = 6.2, g0 = 3.8, u = 2.7, rh = 4.0, cz = -3.0, J = 0.3;
      const B = M(0, 0, cz);
      const top = g0 + u;
      stoneStorey(k, B, W, D, 0, g0);
      corbels(k, B, W, D, g0, J);
      timberStorey(k, B, W + 2 * J, D + 2 * J, g0, u, 1);
      gable(k, B, W + 2 * J, D + 2 * J, top, rh, 'tile', 'plaster', 0.55);
      // portões das carroças: vão escuro em arco, folhas de tábuas abertas para fora, frechal de cantaria
      const fz = D / 2 + 0.02;
      for (const x of [-2.9, 2.9]) {
        const gw = 2.7, gh = 2.6;
        k.add('dark', box(gw, gh, 0.12, 1), at(B, x, gh / 2, fz));
        k.add('dark', new THREE.CylinderGeometry(gw / 2, gw / 2, 0.12, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), at(B, x, gh, fz));
        k.add('ashlar', archRingGeo(gw, gh), at(B, x, 0, fz + 0.06));
        for (const s2 of [1, -1]) {
          const hx = x + s2 * (gw / 2 + 0.05);
          k.add('paint', box(gw / 2, gh - 0.1, 0.09, T.wood), at(B, hx + s2 * 0.12, (gh - 0.1) / 2, fz + gw / 4 + 0.1, s2 * 1.35));
          for (const yy of [0.5, gh - 0.6]) k.add('iron', box(gw / 2 - 0.1, 0.07, 0.03, 1), at(B, hx + s2 * 0.18, yy, fz + gw / 4 + 0.16, s2 * 1.35));
          for (let i = 0; i < 4; i++) k.add('timber', box(0.03, gh - 0.2, 0.03, 1), at(B, hx + s2 * (0.16 + i * 0.03), (gh - 0.1) / 2, fz + 0.18 + i * 0.3, s2 * 1.35));
        }
        // marcos de pedra nos cantos do portão (protegem das rodas)
        for (const s2 of [1, -1]) k.add('ashlar', new THREE.CylinderGeometry(0.16, 0.22, 0.6, 7), at(B, x + s2 * (gw / 2 + 0.35), 0.3, fz + 0.3));
      }
      // seteiras de ventilação no térreo (frente, fundos e oitões)
      for (const x of [-5.0, 0, 5.0]) windowF(k, B, x, 2.2, fz, 0, { stone: true, w: 0.28, h: 1.0 });
      for (const x of [-4, -1.3, 1.3, 4]) windowF(k, B, x, 2.2, -fz, Math.PI, { stone: true, w: 0.28, h: 1.0 });
      for (const sx of [1, -1]) for (const z of [-1.4, 1.4]) windowF(k, B, sx * (W / 2 + 0.02), 2.2, z, sx * Math.PI / 2, { stone: true, w: 0.28, h: 1.0 });
      // sobrado: janelas de venezianas na frente e nos fundos
      for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) windowF(k, B, x, g0 + 1.4, D / 2 + J + 0.02, 0, { w: 0.7, h: 0.9 });
      for (const x of [-3.3, 0, 3.3]) windowF(k, B, x, g0 + 1.4, -(D / 2 + J + 0.02), Math.PI, { w: 0.7, h: 0.9 });
      // lucarnas de carga na água da frente
      for (const x of [-3.0, 3.0]) dormer(k, B, x, top, D + 2 * J, rh, 1, 'tile');
      // guincho no oitão leste, sobre o pátio de carga: portas do sótão, viga em balanço com escora,
      // roldana, corda e fardo içado a meia altura
      const ex = W / 2 + J + 0.03;
      for (const [y, h2] of [[g0 + 1.05, 1.9], [top + 1.2, 1.5]] as [number, number][]) {
        k.add('dark', box(0.08, h2, 1.3, 1), at(B, ex, y, 0));
        for (const s2 of [1, -1]) k.add('paint', box(0.07, h2, 0.65, T.wood), at(B, ex + 0.28, y, s2 * 0.95, s2 * 1.15));
        k.add('timber', box(0.5, 0.16, 1.7, T.wood), at(B, ex + 0.18, y - h2 / 2 - 0.02, 0));
      }
      const by = top + rh - 0.7;
      k.add('timber', box(2.6, 0.26, 0.26, T.wood), at(B, ex + 1.0, by, 0));
      k.add('timber', box(1.3, 0.14, 0.14, T.wood), at(B, ex + 0.45, by - 0.55, 0, 0, 0, 0.85));
      k.add('tile', gableRoof(1.4, 1.0, 0.45, 0.1, T.roof), at(B, ex + 1.75, by + 0.12, 0));
      k.add('iron', new THREE.TorusGeometry(0.22, 0.05, 6, 14).rotateY(Math.PI / 2), at(B, ex + 2.05, by - 0.3, 0));
      k.add('straw', box(0.03, 3.6, 0.03, 1), at(B, ex + 2.05, by - 2.3, 0.17));
      k.add('straw', box(0.03, by - 0.3 - 1.0, 0.03, 1), at(B, ex + 2.05, (by - 0.3 + 1.0) / 2, -0.17));
      k.add('straw', new THREE.SphereGeometry(0.42, 8, 6).scale(1, 1.25, 0.9), at(B, ex + 2.05, by - 4.5, 0.17));
      k.add('iron', new THREE.TorusGeometry(0.09, 0.015, 4, 8), at(B, ex + 2.05, by - 4.0, 0.17));
      // sarilho (molinete) junto ao oitão, onde o guincho é manobrado
      k.add('timber', tube(0.18, 0.18, 1.3, 10, 1).rotateZ(Math.PI / 2), at(B, ex + 0.7, 1.1, 1.7));
      for (const s2 of [1, -1]) k.add('timber', box(0.12, 1.2, 0.12, 1), at(B, ex + 0.7 + s2 * 0.7, 0.6, 1.7));
      k.add('timber', box(0.06, 0.6, 0.06, 1), at(B, ex + 1.45, 1.1, 1.95, 0, 0.6));
      // tabuleta do armazém (barril pintado) num braço de ferro no canto
      k.add('iron', box(0.9, 0.05, 0.05, 1), at(B, W / 2 + 0.45, g0 - 0.5, D / 2 + 0.1));
      k.add('paint', box(0.7, 0.55, 0.05, T.wood), at(B, W / 2 + 0.6, g0 - 0.9, D / 2 + 0.1));
      k.add('wood', new THREE.CylinderGeometry(0.15, 0.15, 0.3, 10).rotateZ(Math.PI / 2), at(B, W / 2 + 0.6, g0 - 0.9, D / 2 + 0.15));
      // alpendre de carga a oeste (meia-água de telha sobre esteios) e pátio aberto a leste, onde as
      // pilhas de mercadoria crescem à vista
      const p0 = D / 2 + cz, p1 = 4.4, py0 = g0 - 0.15, py1 = 2.85, x0 = -W / 2 - 0.2, x1 = -0.5;
      const pl = Math.hypot(p1 - p0, py0 - py1), pa = Math.atan2(py0 - py1, p1 - p0), pw = x1 - x0, pc = (x0 + x1) / 2;
      k.add('tile', box(pw + 0.5, 0.1, pl + 0.5, T.roof), M(pc, (py0 + py1) / 2 + 0.1, (p0 + p1) / 2 + 0.2, 0, pa));
      k.box('timber', pw + 0.3, 0.22, 0.24, pc, py1 - 0.1, p1);
      const posts = [x0 + 0.2, pc, x1 - 0.1];
      for (const x of posts) {
        k.box('timber', 0.26, py1, 0.26, x, py1 / 2, p1);
        k.add('ashlar', box(0.44, 0.22, 0.44, T.stone), M(x, 0.11, p1));
        for (const s2 of [1, -1]) if (x + s2 * 0.5 > x0 && x + s2 * 0.5 < x1) k.add('timber', box(0.12, 0.9, 0.12, 1), M(x + s2 * 0.32, py1 - 0.42, p1, 0, 0, s2 * 0.75));
        k.box('timber', 0.14, 0.16, pl, x, (py0 + py1) / 2 - 0.02, (p0 + p1) / 2, 0, pa); // caibro
      }
      // piso de lajes do alpendre e do pátio
      k.add('ashlar', box(W + 0.2, 0.08, p1 - p0 + 0.6, T.stone), M(0, 0.04, (p0 + p1) / 2 + 0.2));
      // mercadoria fixa: barris empilhados, caixotes e sacos sob o alpendre; balança no pátio
      for (const [x, z, y] of [[-5.4, 3.6, 0], [-4.8, 3.6, 0], [-5.1, 3.6, 0.9], [-5.5, 0.8, 0]] as [number, number, number][]) k.barrel(x, z, y, 0.95);
      k.crate(-1.3, 0.9, 0.7, 0, 0.2);
      k.crate(-1.3, 0.9, 0.5, 0.7, 0.6);
      for (const [x, z, r] of [[-2.0, 3.7, 0.2], [-1.4, 3.75, 1.1], [-1.7, 3.7, 0.6]] as [number, number, number][]) k.sack(x, z, r > 1 ? 0.4 : 0, r);
      k.box('timber', 0.14, 2.1, 0.14, 5.4, 1.05, 0.7);
      k.box('timber', 1.4, 0.1, 0.1, 5.4, 2.1, 0.7);
      for (const s2 of [1, -1]) {
        k.add('iron', box(0.02, 0.9, 0.02, 1), M(5.4 + s2 * 0.65, 1.65, 0.7));
        k.add('iron', new THREE.CylinderGeometry(0.28, 0.24, 0.05, 12), M(5.4 + s2 * 0.65, 1.2, 0.7));
      }
      banner(k, -6.0, 5.3, 4.6, kingdom);
      k.blocks.push([0, cz, W / 2 + 0.2, D / 2 + 0.2]);
      for (const x of posts) k.blocks.push([x, p1, 0.2, 0.2]);
      k.blocks.push([-5.1, 3.6, 0.7, 0.45], [-5.5, 0.8, 0.4, 0.4], [-1.3, 0.9, 0.45, 0.45], [-1.7, 3.7, 0.5, 0.35], [5.4, 0.7, 0.12, 0.12], [W / 2 + 1.0, cz + 1.7, 0.8, 0.2]);
      // pontos usados pela logística: entrega dos trabalhadores, pilhas (pátio e alpendre), chegada da carroça
      k.points.entrega_recurso = new THREE.Vector3(0.9, 0, 2.6);
      const piles: [number, number][] = [[2.6, 1.9], [4.4, 1.9], [2.6, 3.7], [4.4, 3.7], [-3.0, 1.8], [-4.4, 2.3]];
      piles.forEach(([x, z], i) => (k.points['pile' + i] = new THREE.Vector3(x, 0, z)));
      k.points.carroca_chegada = new THREE.Vector3(0, 0, 9.0);
      k.points.door = new THREE.Vector3(0, 0, 5.6);
      break;
    }
    case 'blacksmith': {
      // ferreiro: oficina de pedra com telhado de telha, grande chaminé da forja, alpendre aberto,
      // bigorna, forja acesa, mó, cavalete de armas, barras de ferro, carvão e tina de têmpera
      const W = 8.6, D = 5.2, h = 3.4, rh = 3.0, cz = -2.2;
      const B = M(0, 0, cz);
      stoneStorey(k, B, W, D, 0, h);
      gable(k, B, W, D, h, rh, 'tile', 'stone', 0.5);
      doorF(k, B, -2.6, D / 2 + 0.02, 0, { w: 1.2, h: 2.2, stone: true });
      windowF(k, B, 0.4, 1.8, D / 2 + 0.02, 0, { stone: true, w: 0.7, h: 0.8, lit: true });
      windowF(k, B, -W / 2 - 0.02, 1.8, 0, -Math.PI / 2, { stone: true, w: 0.6, h: 0.7 });
      // chaminé da forja
      chimney(k, B, 2.4, -0.8, h - 0.4, h + rh + 2.4);
      // alpendre (meia-água de telha) com esteios
      for (const x of [-4.2, 0, 4.2]) k.box('timber', 0.24, 2.8, 0.24, x, 1.4, 2.5);
      k.box('timber', 8.8, 0.24, 0.26, 0, 2.85, 2.5);
      k.add('tile', box(9.4, 0.1, 2.9, T.roof), M(0, 3.25, 1.4, 0, 0.3));
      for (const x of [-4.2, 0, 4.2]) k.add('timber', box(0.14, 0.9, 0.14, 1), M(x, 2.55, 2.1, 0, -0.75));
      // forja
      k.box('stone', 2.2, 1.0, 1.6, 2.4, 0.5, 0.4);
      k.box('ashlar', 2.4, 0.12, 1.8, 2.4, 1.05, 0.4);
      k.box('glow', 1.2, 0.08, 0.8, 2.4, 1.12, 0.4);
      k.add('stone', coneRoof(1.05, 1.5, 4, T.stone, 0.05), M(2.4, 1.15, 0.2, Math.PI / 4));
      k.smoke.push(new THREE.Vector3(2.4, h + rh + 2.9, cz - 0.8));
      k.points.forge = new THREE.Vector3(2.4, 1.15, 0.4);
      // fole
      k.add('wood', box(1.0, 0.16, 0.6, T.wood), M(3.9, 0.95, 0.3, 0, 0, 0.2));
      k.add('paint', box(0.9, 0.1, 0.55, T.wood), M(3.9, 1.1, 0.3, 0, 0, 0.35));
      // bigorna sobre cepo
      k.add('timber', tube(0.3, 0.3, 0.6, 9, 1), M(0.2, 0.3, 1.8));
      k.box('iron', 0.7, 0.18, 0.28, 0.2, 0.7, 1.8);
      k.add('iron', new THREE.ConeGeometry(0.12, 0.35, 6).rotateZ(-Math.PI / 2), M(0.7, 0.72, 1.8));
      k.box('iron', 0.32, 0.12, 0.2, 0.2, 0.56, 1.8);
      k.points.anvil = new THREE.Vector3(0.2, 0.8, 1.8);
      k.points.smith = new THREE.Vector3(0.2, 0, 2.55);
      k.barrel(-1.1, 2.0, 0, 0.9);
      grindstone(k, -3.0, 1.8);
      weaponRack(k, -4.6, 0.4, Math.PI / 2, kingdom);
      // barras de ferro e monte de carvão
      for (let i = 0; i < 6; i++) k.box('iron', 0.08, 0.08, 1.3, 4.6 + (i % 3) * 0.12, 0.08 + Math.floor(i / 3) * 0.09, 2.6);
      k.add('dark', new THREE.SphereGeometry(0.6, 8, 5).scale(1, 0.4, 1), M(4.9, 0.1, 1.2));
      k.blocks.push([0, cz, 4.6, 2.9], [2.4, 0.4, 1.2, 0.9]);
      k.points.door = new THREE.Vector3(-2.6, 0, 1.5);
      break;
    }
    case 'port': {
      // Porto: armazém de dois pavimentos (pedra + enxaimel) com guincho, píer sobre estacas,
      // guindaste de madeira, cabeços, área de armazenamento cercada e estandarte
      const L = opts.pierLen ?? 16;
      const B = M(-4.5, 0, -6);
      stoneStorey(k, B, 8, 6, 0, 3.0);
      corbels(k, B, 8, 6, 3.0, 0.3);
      timberStorey(k, B, 8.2, 6.6, 3.0, 2.6, 1);
      gable(k, B, 8.2, 6.6, 5.6, 3.2, 'tile', 'plaster', 0.5);
      chimney(k, B, -2.6, -1.4, 5.0, 9.6);
      doorF(k, B, 0, 3.02, 0, { w: 2.2, h: 2.6, stone: true });
      for (const x of [-2.6, 2.6]) windowF(k, B, x, 4.3, 3.32, 0, { w: 0.75, h: 0.95, flowers: x < 0 });
      k.add('dark', box(1.2, 1.3, 0.1, 1), at(B, 0, 4.4, 3.33));
      k.add('timber', box(0.2, 0.2, 1.6, T.wood), at(B, 0, 5.4, 3.9));
      k.add('timber', box(0.02, 1.4, 0.02, 1), at(B, 0, 4.7, 4.6));
      // píer
      k.box('wood', 3.6, 0.22, L + 2, 0, 0.55, L / 2 - 1);
      for (let z = -1; z <= L; z += 2.4) for (const x of [-1.6, 1.6]) k.add('timber', tube(0.17, 0.17, 4.2, 7, 1), M(x, -1.4, z));
      for (const x of [-1.85, 1.85]) k.box('timber', 0.16, 0.22, L + 2, x, 0.4, L / 2 - 1);
      for (const z of [L * 0.35, L - 1]) for (const x of [-1.7, 1.7]) k.add('timber', tube(0.14, 0.18, 0.7, 7, 1), M(x, 0.95, z));
      // guindaste
      k.box('timber', 0.3, 5.0, 0.3, -1.2, 3.0, L - 2.5);
      k.box('timber', 0.2, 0.2, 4.0, -1.2, 5.3, L - 1.0, 0, -0.25);
      for (const s of [1, -1]) k.box('timber', 0.14, 2.2, 0.14, -1.2, 1.4, L - 2.5 + s * 0.8, 0, s * 0.5);
      k.box('timber', 0.1, 2.4, 0.1, -1.2, 4.2, L + 0.6);
      k.crate(-1.2, L + 0.6, 0.6, 2.6);
      k.box('timber', 0.8, 0.08, 2.0, 2.0, 0.1, L - 4, 0, 0.5);
      // rampa: nasce rente ao chão (z −4,75) e encosta na borda do tabuleiro (z −2,0, topo 0,66) sem
      // degrau; estreita e deslocada para leste, no corredor entre a parede do armazém (x −0,4) e o
      // estrado do armazenamento (x 1,6)
      {
        const th = Math.atan(RAMP.rise / RAMP.run), run = RAMP.run + 0.25, S = run / Math.cos(th);
        const zm = RAMP.z1 - run / 2, ym = RAMP.top - (run / 2) * Math.tan(th);
        k.box('wood', RAMP.w, 0.2, S, RAMP.x, ym - 0.1 * Math.cos(th), zm + 0.1 * Math.sin(th), 0, -th);
        for (const s of [-1, 1]) k.box('timber', 0.12, 0.2, S, RAMP.x + s * (RAMP.w / 2 - 0.02), ym - 0.06 * Math.cos(th), zm + 0.06 * Math.sin(th), 0, -th);
      }
      // armazenamento
      k.box('wood', 6.4, 0.12, 4.6, 4.8, 0.06, -5.0);
      k.fence([[1.6, -7.6], [8.2, -7.6], [8.2, -2.6]], 0.9);
      k.barrel(2.4, -3.5);
      k.barrel(3.0, -3.8, 0, 0.9);
      cart(k, 9.8, -4.4, 0.1, 'crates');
      banner(k, -9.2, -2.6, 6.5, kingdom);
      // a área sob a rampa e sob todo o píer fica bloqueada (não se anda por baixo das tábuas): só se sobe pela rampa
      k.blocks.push([-4.5, -6, 4.4, 3.6], [5.0, -5.0, 3.5, 2.9], [0, (L - 3.6) / 2, 2.1, (L + 3.6) / 2], [9.8, -3.9, 1.3, 1.9]);
      k.points.pierFoot = new THREE.Vector3(0.6, 0, -4.9);
      k.points.door = new THREE.Vector3(-4.5, 0, -2.0);
      k.points.storage = new THREE.Vector3(4.8, 0.12, -5.0);
      k.points.pierRoot = new THREE.Vector3(0, 0.66, -0.5);
      k.points.pierEnd = new THREE.Vector3(0, 0.66, L - 0.6);
      k.points.camp = new THREE.Vector3(3, 0, -12);
      break;
    }
    case 'wall': {
      // Muralha (lanço de 6 m; +Z local = lado de fora): talude de cantaria, pano de alvenaria com
      // fiadas, contraforte externo, adarve com ameias e seteiras por fora e parapeito baixo por dentro;
      // pilar na ponta −X mais alto que o parapeito (fecha a junta com o lanço vizinho, mesmo em ângulo)
      const L = 6.1, T2 = 2.2, H = 5.6;
      k.add('ashlar', box(L, 0.9, T2 + 0.9, T.stone), at(O, 0, 0.45, 0.2));
      k.add('stone', box(L, H - 0.8, T2, T.stone), at(O, 0, 0.8 + (H - 0.8) / 2, 0));
      for (const y of [1.7, 3.1, 4.5]) for (const s of [-1, 1]) k.add('ashlar', box(L + 0.02, 0.13, 0.06, T.stone), at(O, 0, y, s * (T2 / 2 + 0.01)));
      k.add('ashlar', box(L + 0.06, 0.3, T2 + 0.5, T.stone), at(O, 0, H + 0.15, 0));
      k.add('stone', box(L + 0.06, 0.5, 0.45, T.stone), at(O, 0, H + 0.55, T2 / 2 + 0.02));
      for (let i = 0; i < 3; i++) {
        const x = -L / 2 + 1.55 + i * 1.75;
        k.add('stone', box(0.95, 1.05, 0.45, T.stone), at(O, x, H + 1.3, T2 / 2 + 0.02));
        k.add('ashlar', box(1.05, 0.12, 0.55, T.stone), at(O, x, H + 1.86, T2 / 2 + 0.02));
        k.add('dark', box(0.1, 0.62, 0.06, 1), at(O, x, H + 1.3, T2 / 2 + 0.26));
      }
      k.add('stone', box(L + 0.06, 0.8, 0.35, T.stone), at(O, 0, H + 0.7, -T2 / 2 - 0.05));
      k.add('stone', box(1.3, H * 0.72, 0.8, T.stone), at(O, 0.4, (H * 0.72) / 2, T2 / 2 + 0.4));
      k.add('ashlar', box(1.4, 0.24, 0.9, T.stone), at(O, 0.4, H * 0.72, T2 / 2 + 0.4));
      // pilar da junta (cunhais) e seu topo
      k.add('ashlar', box(1.0, H + 1.6, T2 + 0.5, T.stone), at(O, -L / 2 + 0.3, (H + 1.6) / 2, 0));
      k.add('ashlar', box(1.2, 0.22, T2 + 0.7, T.stone), at(O, -L / 2 + 0.3, H + 1.71, 0));
      k.add('stone', box(0.7, 0.5, 0.7, T.stone), at(O, -L / 2 + 0.3, H + 2.07, 0));
      k.blocks.push([0, 0, L / 2, T2 / 2 + 0.7]);
      k.points.door = new THREE.Vector3(0, 0, -T2 / 2 - 2.4);
      k.points.top = new THREE.Vector3(0, H + 0.4, 0);
      break;
    }
    case 'gate': {
      // Portão da muralha (6 m): duas torrinhas de cantaria com ameias e telhado de ardósia, arco de
      // volta perfeita com aduelas, mata-cães sobre o arco, brasão; folhas de madeira ferradas são
      // peças à parte (`gateLeaves`) que giram para dentro ao abrir
      const H = 7.4, T2 = 3.0, tw = 1.7, gw = 2.8, gh = 4.2;
      k.add('stone', archedWall(6.1, H, T2, gw, gh, T.stone), at(O, 0, 0, -T2 / 2));
      for (const s of [-1, 1]) {
        const x = s * (6.1 / 2 - tw / 2);
        k.add('ashlar', box(tw + 0.5, 1.1, T2 + 1.2, T.stone), at(O, x, 0.55, 0.3));
        k.add('stone', box(tw + 0.3, H + 2.4, T2 + 0.8, T.stone), at(O, x, (H + 2.4) / 2, 0.2));
        quoins(k, at(O, x, 0, 0.2), tw + 0.3, T2 + 0.8, 0.4, H + 1.6);
        k.add('ashlar', box(tw + 0.6, 0.28, T2 + 1.1, T.stone), at(O, x, H + 2.5, 0.2));
        for (const [mx, mz] of [[-0.55, 1.75], [0.55, 1.75], [-0.55, -1.35], [0.55, -1.35]]) k.add('stone', box(0.6, 0.9, 0.5, T.stone), at(O, x + mx, H + 3.1, mz));
        k.cone('roof', 1.55, 2.6, 4, 0.1, at(O, x, H + 3.1, 0.2, Math.PI / 4));
        k.add('dark', box(0.1, 0.7, 0.06, 1), at(O, x, 4.6, T2 / 2 + 0.62));
      }
      // aduelas em volta do arco (frente e trás)
      for (const fz of [T2 / 2 + 0.01, -T2 / 2 - 0.01])
        for (let i = 0; i <= 8; i++) {
          const a = Math.PI - (i / 8) * Math.PI;
          const r = gw / 2 + 0.22;
          k.add('ashlar', box(0.36, 0.5, 0.08, T.stone), at(O, Math.cos(a) * r, gh - gw / 2 + Math.sin(a) * r, fz, 0, 0, a - Math.PI / 2));
        }
      // mata-cães sobre o arco e parapeito com ameias
      for (let i = 0; i < 4; i++) k.add('ashlar', box(0.3, 0.6, 0.6, T.stone), at(O, -1.2 + i * 0.8, H - 0.4, T2 / 2 + 0.25));
      k.add('stone', box(2.9, 1.0, 0.5, T.stone), at(O, 0, H + 0.3, T2 / 2 + 0.3));
      for (const x of [-0.9, 0.9]) k.add('stone', box(0.7, 0.8, 0.5, T.stone), at(O, x, H + 1.2, T2 / 2 + 0.3));
      k.add('ashlar', box(2.9, 0.26, T2, T.stone), at(O, 0, H + 0.13, 0));
      crest(k, O, 0, gh + 1.1, T2 / 2 + 0.05, 0, kingdom, 0.55);
      banner(k, 2.2, -0.4, H + 5.4, kingdom);
      // tímpano de pedra sobre as folhas (as folhas têm 3,3 m; o arco sobe a 4,2 m)
      k.add('ashlar', box(gw, gh - 3.3, 0.36, T.stone), at(O, 0, (3.3 + gh) / 2, T2 / 2 - 0.62));
      // soleira e trilhos de ferro
      k.add('ashlar', box(gw + 0.2, 0.12, T2 + 0.4, T.stone), at(O, 0, 0.06, 0));
      for (const s of [-1, 1]) k.add('iron', box(0.06, gh - gw / 2, 0.08, 1), at(O, s * (gw / 2 - 0.04), (gh - gw / 2) / 2, T2 / 2 - 0.5));
      // torres bloqueiam; a passagem é bloqueada à parte quando o portão fecha
      for (const s of [-1, 1]) k.blocks.push([s * (6.1 / 2 - tw / 2), 0.2, tw / 2 + 0.25, T2 / 2 + 0.6]);
      k.points.door = new THREE.Vector3(0, 0, -T2 / 2 - 2.4);
      k.points.top = new THREE.Vector3(0, H + 0.6, 0.6);
      k.points.passA = new THREE.Vector3(0, 0, T2 / 2 + 0.6);
      k.points.passB = new THREE.Vector3(0, 0, -T2 / 2 - 0.6);
      break;
    }
    case 'fort': {
      // Forte: muralha quadrada de cantaria com adarve e ameias, quatro baluartes redondos com
      // telhado cônico de ardósia, portaria de duas torres com arco, grade levadiça e ponte levadiça
      // baixada, guaritas nos cantos da portaria, torre de menagem no pátio, poço, escadas do adarve
      const H = 7.6, R = 13, th = 2.2, TR = 3.3, TH = 10.6;
      // panos de muralha (o da frente com vão da portaria)
      const curtain = (x0: number, z0: number, x1: number, z1: number) => {
        const L = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0);
        const B = M((x0 + x1) / 2, 0, (z0 + z1) / 2, ry);
        k.add('stone', box(L, H, th, T.stone), at(B, 0, H / 2, 0));
        k.add('ashlar', box(L, 0.9, th + 0.5, T.stone), at(B, 0, 0.45, 0));          // talude da base
        k.add('ashlar', box(L, 0.22, th + 0.24, T.stone), at(B, 0, H - 0.11, 0));   // cinta do adarve
        // ameias (lado de fora) e parapeito baixo (lado de dentro)
        const n = Math.max(2, Math.floor(L / 1.35));
        for (let i = 0; i < n; i++) k.add('stone', box(0.78, 0.95, 0.5, T.stone), at(B, -L / 2 + (i + 0.5) * (L / n), H + 0.47, th / 2 - 0.25));
        k.add('stone', box(L, 0.55, 0.35, T.stone), at(B, 0, H + 0.27, -th / 2 + 0.18));
        // seteiras
        for (let i = 1; i < n; i += 3) k.add('dark', box(0.12, 1.0, 0.06, 1), at(B, -L / 2 + i * (L / n), H * 0.55, th / 2 + 0.02));
        if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) k.blocks.push([(x0 + x1) / 2, (z0 + z1) / 2, L / 2, th / 2 + 0.3]);
        else k.blocks.push([(x0 + x1) / 2, (z0 + z1) / 2, th / 2 + 0.3, L / 2]);
      };
      const gw = 3.6, gx = 4.3;       // vão do portão e eixo das torres da portaria
      curtain(-R, -R, R, -R);
      curtain(-R, -R, -R, R);
      curtain(R, -R, R, R);
      curtain(-R, R, -gx - 2.2, R);
      curtain(gx + 2.2, R, R, R);
      // baluartes
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const B = M(sx * R, 0, sz * R);
        k.add('ashlar', tube(TR + 0.5, TR, 1.4, 18, T.stone, false), at(B, 0, 0.7, 0));
        k.add('stone', tube(TR, TR, TH, 18, T.stone, false), at(B, 0, TH / 2, 0));
        k.add('ashlar', tube(TR + 0.3, TR + 0.3, 0.3, 18, T.stone, false), at(B, 0, TH + 0.15, 0));
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          k.add('stone', box(0.75, 0.95, 0.45, T.stone), at(B, Math.cos(a) * (TR + 0.05), TH + 0.77, Math.sin(a) * (TR + 0.05), -a + Math.PI / 2));
        }
        k.cone('roof', TR - 0.1, 4.2, 14, 0.1, at(B, 0, TH + 0.4, 0));
        finials(k, B, [0], TH + 4.5);
        for (const y of [3.2, 6.6]) {
          const a = Math.atan2(sz, sx);
          k.add('dark', box(0.12, 1.0, 0.06, 1), at(B, Math.cos(a) * (TR + 0.02), y, Math.sin(a) * (TR + 0.02), -a + Math.PI / 2));
        }
        k.blocks.push([sx * R, sz * R, TR, TR]);
      }
      // portaria: duas torres quadradas, arco, grade levadiça, ponte levadiça e correntes
      const PH = 11.2, pw = 4.4, pd = 5.6;
      for (const s of [-1, 1]) {
        const B = M(s * gx, 0, R + 0.6);
        stoneStorey(k, B, pw, pd, 0, PH);
        for (let i = 0; i < 4; i++) for (const sz2 of [1, -1]) k.add('stone', box(0.72, 0.95, 0.45, T.stone), at(B, -pw / 2 + (i + 0.5) * (pw / 4), PH + 0.47, sz2 * (pd / 2 - 0.22)));
        for (let i = 0; i < 4; i++) k.add('stone', box(0.45, 0.95, 0.72, T.stone), at(B, s * (pw / 2 - 0.22), PH + 0.47, -pd / 2 + (i + 0.5) * (pd / 4)));
        for (const y of [3.4, 7.2]) k.add('dark', box(0.14, 1.1, 0.06, 1), at(B, 0, y, pd / 2 + 0.02));
        // guarita (balcão de vigia) no canto externo
        const G = at(B, s * (pw / 2), PH - 1.2, pd / 2);
        k.add('stone', new THREE.ConeGeometry(0.85, 1.4, 10).rotateX(Math.PI), G);
        k.add('stone', tube(0.85, 0.85, 1.9, 10, T.stone, false), M(0, 1.65, 0).premultiply(G));
        k.cone('roof', 1.0, 1.6, 10, 0.08, M(0, 2.6, 0).premultiply(G));
        k.add('dark', box(0.1, 0.6, 0.05, 1), M(0, 1.7, 0.86).premultiply(G));
        k.blocks.push([s * gx, R + 0.6, pw / 2, pd / 2]);
      }
      const PB = M(0, 0, R + 0.6);
      k.add('stone', archedWall(gw + 0.4 + 2 * (gx - pw / 2 - gw / 2 - 0.2), PH, pd, gw, 4.6, T.stone), at(PB, 0, 0, 0));
      k.add('ashlar', archRingGeo(gw, 4.6), at(PB, 0, 0, pd / 2 - 0.12));
      for (let i = 0; i < 5; i++) k.add('stone', box(0.7, 0.95, 0.45, T.stone), at(PB, -1.6 + i * 0.8, PH + 0.47, pd / 2 - 0.22));
      // grade levadiça meio erguida e mísulas do balcão de mata-cães
      for (let i = 0; i < 7; i++) k.add('iron', box(0.07, 2.2, 0.07, 1), at(PB, -gw / 2 + 0.25 + i * ((gw - 0.5) / 6), 3.5, pd / 2 - 0.7));
      for (const y of [2.7, 3.5, 4.2]) k.add('iron', box(gw - 0.3, 0.07, 0.07, 1), at(PB, 0, y, pd / 2 - 0.7));
      for (let i = 0; i < 5; i++) k.add('ashlar', box(0.3, 0.5, 0.6, T.stone), at(PB, -1.8 + i * 0.9, PH - 2.3, pd / 2 + 0.25));
      k.add('stone', box(gw + 1.4, 1.1, 0.5, T.stone), at(PB, 0, PH - 1.55, pd / 2 + 0.55));
      // ponte levadiça baixada sobre o fosso seco e correntes até a portaria
      const DL = 5.2, dz = R + 0.6 + pd / 2 + DL / 2;
      k.add('wood', box(gw - 0.2, 0.26, DL, T.wood), M(0, 0.32, dz));
      for (let i = 0; i < 6; i++) k.add('timber', box(gw - 0.1, 0.08, 0.12, 1), M(0, 0.48, dz - DL / 2 + 0.5 + i * ((DL - 1) / 5)));
      for (const s of [-1, 1]) {
        const ax = s * (gw / 2 - 0.15), ay = 5.4, az = R + 0.6 + pd / 2 + 0.05, bz = dz + DL / 2 - 0.2;
        const L = Math.hypot(ay - 0.5, bz - az);
        k.add('iron', box(0.06, L, 0.06, 1), M(ax, (ay + 0.5) / 2, (az + bz) / 2, 0, -Math.atan2(bz - az, ay - 0.5)));
      }
      k.add('dark', box(gw + 2.4, 0.4, DL - 0.4, 1), M(0, -0.12, dz));
      // brasão sobre o arco e estandartes
      crest(k, PB, 0, 6.6, pd / 2 + 0.08, 0, kingdom, 1.25);
      for (const s of [-1, 1]) banner(k, s * gx, R + 0.6, PH + 4.0, kingdom);
      // torre de menagem
      const KB = M(0, 0, -4.6), KW = 8.6, KH = 13.6;
      plinth(k, KB, KW, KW, 0.8);
      stoneStorey(k, KB, KW, KW, 0, KH);
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
        k.add('stone', box(0.75, 1.0, 0.5, T.stone), at(KB, -KW / 2 + (i + 0.5) * (KW / 6), KH + 0.5, sx * (KW / 2 - 0.25)));
        k.add('stone', box(0.5, 1.0, 0.75, T.stone), at(KB, sx * (KW / 2 - 0.25), KH + 0.5, -KW / 2 + (i + 0.5) * (KW / 6)));
      }
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const tb = at(KB, x * KW / 2, KH - 1.5, z * KW / 2);
        k.add('stone', tube(1.05, 1.05, 3.2, 12, T.stone, false), M(0, 1.6, 0).premultiply(tb));
        k.add('stone', new THREE.ConeGeometry(1.05, 1.4, 12).rotateX(Math.PI), M(0, -0.7, 0).premultiply(tb));
        k.cone('roof', 1.2, 2.2, 12, 0.1, M(0, 3.2, 0).premultiply(tb));
      }
      doorF(k, KB, 0, KW / 2 + 0.02, 0, { w: 1.6, h: 2.8, y: 0.8, stone: true, arch: true });
      steps(k, KB, 0, KW / 2 + 0.3, 2.2, 0.8);
      for (const y of [5.2, 9.2]) for (const x of [-2.2, 2.2]) windowF(k, KB, x, y, KW / 2 + 0.02, 0, { stone: true, arch: true, w: 0.6, h: 1.1, lit: y < 6 });
      for (const y of [5.2, 9.2]) for (const s of [-1, 1]) windowF(k, KB, s * (KW / 2 + 0.02), y, 0, s * Math.PI / 2, { stone: true, arch: true, w: 0.55, h: 1.0 });
      crest(k, KB, 0, 11.6, KW / 2 + 0.1, 0, kingdom, 1.0);
      banner(k, 0, -4.6, KH + 6.5, kingdom);
      k.blocks.push([0, -4.6, KW / 2 + 0.4, KW / 2 + 0.4]);
      // escadas do adarve (encostadas aos panos leste e oeste)
      for (const s of [-1, 1]) {
        const n = 16;
        for (let i = 0; i < n; i++) k.add('ashlar', box(1.4, (i + 1) * (H / n), 0.5, T.stone), M(s * (R - th / 2 - 0.75), (i + 1) * (H / n) / 2, 6.5 - i * 0.5));
        k.blocks.push([s * (R - th / 2 - 0.75), 6.5 - (n - 1) * 0.25, 0.75, n * 0.25 + 0.1]);
      }
      // pátio: poço, cavalete de armas, barris, feno, carroça
      k.add('ashlar', tube(1.0, 1.0, 0.85, 14, T.stone), M(-6.4, 0.42, 4.6));
      k.add('dark', new THREE.CircleGeometry(0.85, 14).rotateX(-Math.PI / 2), M(-6.4, 0.8, 4.6));
      for (const s of [-1, 1]) k.box('timber', 0.14, 2.2, 0.14, -6.4 + s * 0.95, 1.1, 4.6);
      k.box('timber', 2.1, 0.16, 0.16, -6.4, 2.25, 4.6);
      k.add('roof', gableRoof(2.4, 1.6, 0.7, 0.1, T.roof), M(-6.4, 2.35, 4.6, Math.PI / 2));
      k.blocks.push([-6.4, 4.6, 1.1, 1.1]);
      weaponRack(k, 6.8, 3.6, -Math.PI / 2, kingdom);
      k.barrel(7.6, 6.8);
      k.barrel(8.2, 7.4, 0, 0.85);
      k.hay(-8.2, -9.6);
      k.hay(-7.0, -10.2, 0, 0.6);
      cart(k, 7.4, -9.6, 0.6, 'crates');
      k.points.door = new THREE.Vector3(0, 0, dz + DL / 2 + 1.0);
      k.points.yard = new THREE.Vector3(0, 0, 5.4);
      // postos dos arqueiros da guarnição (alto dos baluartes e da portaria)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.points[`post${(sx + 1) + (sz + 1) / 2}`] = new THREE.Vector3(sx * R, TH + 0.3, sz * R);
      k.points.top = new THREE.Vector3(0, PH + 0.3, R + 0.6);
      break;
    }
    case 'tower': {
      // Torre de defesa: base em talude, fuste quadrado de cantaria com seteiras, mata-cães sobre
      // mísulas, parapeito ameado, guarita de madeira (hourd) com telhado de ardósia e estandarte
      const W = 5.0, H = 10.8, B = O;
      k.add('ashlar', box(W + 1.4, 1.2, W + 1.4, T.stone), at(B, 0, 0.6, 0));
      k.add('ashlar', box(W + 0.7, 0.6, W + 0.7, T.stone), at(B, 0, 1.4, 0));
      stoneStorey(k, B, W, W, 0, H);
      for (const [x, z, r] of [[0, W / 2 + 0.02, 0], [0, -W / 2 - 0.02, Math.PI], [W / 2 + 0.02, 0, Math.PI / 2], [-W / 2 - 0.02, 0, -Math.PI / 2]] as const)
        for (const y of [3.6, 6.4, 9.0]) {
          k.add('dark', box(0.14, 1.1, 0.06, 1), at(B, x, y, z, r));
          k.add('ashlar', box(0.5, 0.12, 0.1, 1), at(B, x, y + 0.62, z, r));
        }
      // mísulas e parapeito saliente
      const P = W + 1.0;
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
        k.add('ashlar', box(0.32, 0.7, 0.6, T.stone), at(B, -W / 2 + 0.5 + i * ((W - 1) / 4), H - 0.35, s * (W / 2 + 0.25)));
        k.add('ashlar', box(0.6, 0.7, 0.32, T.stone), at(B, s * (W / 2 + 0.25), H - 0.35, -W / 2 + 0.5 + i * ((W - 1) / 4)));
      }
      k.add('ashlar', box(P, 0.35, P, T.stone), at(B, 0, H + 0.17, 0));
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        k.add('stone', box(0.85, 1.05, 0.42, T.stone), at(B, -P / 2 + 0.6 + i * ((P - 1.2) / 3), H + 0.87, s * (P / 2 - 0.21)));
        k.add('stone', box(0.42, 1.05, 0.85, T.stone), at(B, s * (P / 2 - 0.21), H + 0.87, -P / 2 + 0.6 + i * ((P - 1.2) / 3)));
      }
      // guarita de madeira coberta no alto
      for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) k.box('timber', 0.22, 2.4, 0.22, x, H + 1.55, z);
      k.cone('roof', 2.7, 2.6, 4, 0.12, at(B, 0, H + 2.7, 0, Math.PI / 4));
      finials(k, B, [0], H + 5.3);
      banner(k, 1.9, -1.9, H + 6.2, kingdom);
      doorF(k, B, 0, W / 2 + 0.02, 0, { w: 1.1, h: 2.2, y: 0, stone: true, arch: true });
      crest(k, B, 0, 4.9, W / 2 + 0.1, 0, kingdom, 0.6);
      k.blocks.push([0, 0, W / 2 + 0.7, W / 2 + 0.7]);
      k.points.door = new THREE.Vector3(0, 0, W / 2 + 1.4);
      k.points.top = new THREE.Vector3(0, H + 0.4, 0);
      break;
    }
    case 'workshop': {
      // Oficina de Catapultas: galpão aberto de esteios sobre muro de pedra, telhado de telha,
      // bancada de carpintaria, catapulta em montagem no pátio, guindaste de roda, toras, pedras
      // de arremesso e rolos de corda
      const W = 14, D = 7, cz = -4.2, B = M(0, 0, cz);
      k.add('stone', box(W, 3.0, 0.7, T.stone), at(B, 0, 1.5, -D / 2));
      for (const s of [-1, 1]) k.add('stone', box(0.7, 3.0, D, T.stone), at(B, s * (W / 2), 1.5, 0));
      quoins(k, B, W + 0.4, D + 0.4, 0, 3.0);
      for (let i = 0; i <= 4; i++) k.add('timber', box(0.34, 4.4, 0.34, T.wood), at(B, -W / 2 + i * (W / 4), 2.2, D / 2));
      k.add('timber', box(W + 0.4, 0.36, 0.4, T.wood), at(B, 0, 4.4, D / 2));
      k.add('timber', box(W + 0.4, 0.3, 0.36, T.wood), at(B, 0, 3.1, -D / 2));
      k.add('timber', box(0.3, 1.4, 0.3, T.wood), at(B, -W / 2 + W / 4, 3.7, -D / 2));
      gable(k, B, W + 0.6, D + 0.8, 4.4, 3.2, 'tile', 'plaster', 0.6);
      for (const x of [-W / 4, W / 4]) for (const s of [-1, 1]) k.add('timber', box(0.16, 1.4, 0.16, 1), at(B, x + s * 0.6, 3.75, D / 2 - 0.4, 0, 0, s * 0.6));
      // bancada, toras e ferramentas no galpão
      k.box('wood', 4.0, 0.16, 1.0, -3.0, 0.95, cz - 1.8);
      for (const x of [-4.7, -1.3]) k.box('timber', 0.14, 0.9, 0.9, x, 0.45, cz - 1.8);
      k.box('iron', 0.5, 0.06, 0.1, -3.6, 1.07, cz - 1.7);
      k.box('timber', 0.08, 0.08, 0.6, -2.4, 1.07, cz - 1.9, 0.4);
      for (let i = 0; i < 7; i++) k.add('wood', tube(0.22, 0.22, 5.0, 8, 1).rotateZ(Math.PI / 2), M(3.4, 0.24 + Math.floor(i / 4) * 0.4, cz - 2.4 + (i % 4) * 0.46 + (i >= 4 ? 0.23 : 0)));
      // roda de guindaste e lança
      const WB = M(-6.6, 0, 3.4);
      for (const s of [-0.5, 0.5]) k.add('timber', new THREE.TorusGeometry(1.5, 0.08, 5, 18), at(WB, 0, 1.7, s, Math.PI / 2));
      for (let i = 0; i < 8; i++) k.add('timber', box(0.08, 3.0, 0.08, 1), at(WB, 0, 1.7, 0, Math.PI / 2, 0, (i / 8) * Math.PI));
      for (const s of [-0.8, 0.8]) k.box('timber', 0.2, 3.6, 0.2, -6.6, 1.8, 3.4 + s);
      k.add('timber', box(0.22, 0.22, 4.8, 1), M(-6.6, 4.4, 4.6, 0, -0.5));
      k.add('iron', box(0.03, 2.2, 0.03, 1), M(-6.6, 4.4, 6.6));
      k.crate(-6.6, 6.6, 0.6, 2.8);
      // catapulta em montagem (estrutura e braço apoiado)
      const C = M(1.8, 0, 3.6, 0.35);
      for (const s of [-0.75, 0.75]) k.add('timber', box(0.26, 0.26, 4.6, 1), at(C, s, 0.5, 0));
      for (const z of [-1.9, 0, 1.9]) k.add('timber', box(1.8, 0.2, 0.2, 1), at(C, 0, 0.55, z));
      for (const s of [-0.75, 0.75]) for (const z of [-0.5, 0.5]) k.add('timber', box(0.2, 2.2, 0.2, 1), at(C, s, 1.6, z * 1.0, 0, -z * 0.5));
      k.add('timber', box(1.9, 0.22, 0.22, 1), at(C, 0, 2.6, 0));
      k.add('timber', box(0.2, 0.2, 3.6, 1), at(C, 0, 1.5, 0.6, 0, 0.42));
      k.add('straw', tube(0.32, 0.32, 1.3, 10, 1).rotateZ(Math.PI / 2), at(C, 0, 0.9, -0.6));
      for (const s of [-1, 1]) for (const z of [-1.6, 1.6]) k.add('timber', new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12).rotateZ(Math.PI / 2), at(C, s * 1.0, 0.45, z));
      // pedras de arremesso e rolos de corda
      for (let i = 0; i < 9; i++) k.add('stone', new THREE.IcosahedronGeometry(0.28, 1), M(5.6 + (i % 3) * 0.55, 0.26 + Math.floor(i / 6) * 0.42, 4.4 + Math.floor((i % 6) / 3) * 0.55));
      for (const [x, z] of [[-1.6, 6.4], [-0.9, 6.7]]) k.add('straw', new THREE.TorusGeometry(0.32, 0.12, 6, 12).rotateX(Math.PI / 2), M(x, 0.12, z));
      k.fence([[-9.6, 2.0], [-9.6, 7.6], [9.6, 7.6], [9.6, 2.0]], 1.0);
      banner(k, 7.4, cz + D / 2 + 0.6, 6.2, kingdom);
      k.blocks.push([0, cz - D / 2, W / 2 + 0.4, 0.5], [-W / 2, cz, 0.5, D / 2 + 0.3], [W / 2, cz, 0.5, D / 2 + 0.3], [3.4, cz - 1.7, 2.6, 1.0],
        [-6.6, 3.4, 0.6, 1.4], [5.9, 4.7, 0.9, 0.7], [-9.6, 4.8, 0.2, 2.8], [9.6, 4.8, 0.2, 2.8], [0, 7.6, 9.6, 0.2]);
      k.points.door = new THREE.Vector3(0, 0, 9.0);
      k.points.yard = new THREE.Vector3(-2.2, 0, 4.4);
      break;
    }
    case 'hall': {
      // Salão dos reinos rivais (o do jogador é a classe `Castle`): paço de dois pavimentos com
      // pavilhão de entrada, torres de canto e ala dos fundos, na planta do castelo (x ±13,6,
      // z −14,5…7,1; pátio de recebimento a leste fica por conta do `Castle`). As peças seguem o
      // estilo do reino (taipa e terraços ameados na Areia; cal e telha de quatro águas no Falcão).
      const cz = -5.2, W = 17, D = 10.5, g0 = 4.6, u = 4.0, rh = 5.2;
      const B = M(0, 0, cz);
      plinth(k, M(0, 0, -4.2), 22, 17.5, 0.7);
      const Y = (m: THREE.Matrix4) => m.premultiply(M(0, 0.7, 0));
      const BB = Y(B.clone());
      stoneStorey(k, BB, W, D, 0, g0);
      cornice(k, BB, W, D, g0, 0.2);
      timberStorey(k, BB, W, D, g0 + 0.36, u, 1);
      cornice(k, BB, W, D, g0 + 0.36 + u, 0.26);
      gable(k, BB, W + 0.3, D + 0.5, g0 + 0.72 + u, rh, 'roof', 'stone', 0.5);
      for (let i = 0; i < 6; i++) {
        const x = -W / 2 + 1.4 + i * ((W - 2.8) / 5);
        if (Math.abs(x) > 2.6) windowF(k, BB, x, 2.4, D / 2 + 0.02, 0, { stone: true, arch: true, w: 0.8, h: 1.4 });
        windowF(k, BB, x, g0 + 0.36 + 1.9, D / 2 + 0.02, 0, { stone: true, w: 0.85, h: 1.5, flowers: i % 2 === 0 });
        windowF(k, BB, x, g0 + 0.36 + 1.9, -D / 2 - 0.02, Math.PI, { stone: true, w: 0.8, h: 1.4 });
      }
      // pavilhão de entrada saliente
      const PV = Y(M(0, 0, cz + D / 2 + 1.4));
      const pw = 6.2, pd = 3.2;
      stoneStorey(k, PV, pw, pd, 0, g0 + 0.36);
      timberStorey(k, PV, pw, pd, g0 + 0.36, u + 0.8, 0);
      gable(k, PV, pw + 0.2, pd + 0.4, g0 + 1.16 + u, rh * 0.75, 'roof', 'stone', 0.4);
      doorF(k, PV, 0, pd / 2 + 0.02, 0, { w: 2.2, h: 3.2, stone: true, arch: true, canopy: null });
      crest(k, PV, 0, g0 + 0.36 + 2.2, pd / 2 + 0.12, 0, kingdom, 1.0);
      for (const x of [-1.9, 1.9]) windowF(k, PV, x, g0 + 0.36 + 2.2, pd / 2 + 0.02, 0, { stone: true, arch: true, w: 0.7, h: 1.4 });
      steps(k, M(0, 0, cz + D / 2 + 1.4 + pd / 2 + 0.25), 0, 0, 3.0, 0.7);
      // torres de canto
      for (const sx of [1, -1]) {
        const TW = Y(M(sx * 10.4, 0, -2.2));
        stoneStorey(k, TW, 4.6, 4.6, 0, 12.5);
        cornice(k, TW, 4.6, 4.6, 12.5, 0.3);
        k.cone('roof', 3.7, 5.2, 4, 0.12, at(TW, 0, 12.95, 0, Math.PI / 4));
        for (const y of [3.0, 6.6, 10.0]) windowF(k, TW, 0, y, 2.32, 0, { stone: true, arch: true, w: 0.55, h: 1.1 });
        banner(k, sx * 7.2, 3.9, 6.5, kingdom);
      }
      // ala dos fundos, mais baixa
      const AL = Y(M(0, 0, -12.4));
      stoneStorey(k, AL, 12, 3.8, 0, 4.2);
      gable(k, AL, 12.3, 4.3, 4.2, 3.4, 'roof', 'stone', 0.4);
      for (const x of [-4, 0, 4]) windowF(k, AL, x, 2.4, -1.92, Math.PI, { stone: true, w: 0.7, h: 1.1 });
      chimney(k, BB, -5.5, -2.5, g0 + u, g0 + u + rh + 1.6);
      k.blocks.push([0, -4.2, 11.6, 9.4], [10.4, -2.2, 2.6, 2.6], [-10.4, -2.2, 2.6, 2.6]);
      k.points.door = new THREE.Vector3(0, 0, 4.6);
      break;
    }
  }
  return k;
}
void P;

/** peças arquitetônicas para outros módulos (Reino do Falcão) */
export { quoins, windowF, doorF, cornice, pilaster, crest, plinth, gable, chimney, finials, steps, dormer, at as atM, M as mat4, T as TILE_M };

/**
 * Folha do portão da muralha (uma de duas): tábuas verticais de carvalho com mata-juntas, três
 * ferragens horizontais com dobradiças longas, cravos e argola. Dobradiça na origem; a folha avança
 * para +X (`side` = −1, folha esquerda) ou −X (`side` = +1, direita), 1,38 × 3,3 m.
 */
export function gateLeafKit(side: -1 | 1): Kit {
  const k = new Kit();
  const W = 1.38, H = 3.3, dir = -side;
  for (let i = 0; i < 6; i++) k.box('wood', W / 6 - 0.012, H, 0.12, dir * (W / 12 + (i * W) / 6), H / 2, 0);
  for (const y of [0.5, 1.65, 2.8]) {
    k.box('iron', W - 0.06, 0.1, 0.03, dir * (W / 2), y, 0.075);
    k.box('iron', 0.12, 0.16, 0.05, dir * 0.06, y, 0.06);
    for (let i = 0; i < 5; i++) k.box('iron', 0.05, 0.05, 0.03, dir * (0.2 + i * 0.26), y, 0.095);
  }
  k.box('wood', W - 0.1, 0.14, 0.06, dir * (W / 2), 1.1, -0.085, 0, 0, dir * 0.85);
  k.add('iron', new THREE.TorusGeometry(0.09, 0.018, 5, 12), M(dir * (W - 0.22), 1.45, 0.1));
  return k;
}
