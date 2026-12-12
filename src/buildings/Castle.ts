import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBucket, archRing, archedWall, box, coneRoof, gableRoof, gableWall, tube } from './GeoKit';
import { patchMaterial } from '../render/Materials';
import { replaceChunk, globalUniforms } from '../render/GlobalUniforms';
import type { ResourceType } from '../game/Economy';
import type { DropPoint, Store } from './Store';
import type { Target } from '../combat/Targets';
import { lumpGeometry } from '../units/Equipment';
import { buildingKit, type BStyle, type BMatKey } from './BuildingModels';

export interface CastleTextures {
  stone: [THREE.Texture, THREE.Texture];
  roof: [THREE.Texture, THREE.Texture];
  wood: [THREE.Texture, THREE.Texture];
  plaster: [THREE.Texture, THREE.Texture];
  bark: [THREE.Texture, THREE.Texture];
}

const T = { stone: 4.2, roof: 2.4, wood: 2, plaster: 2 };

export type { DropPoint } from './Store';
/** Pilhas visíveis da área de recebimento (as culturas compartilham a pilha de sacos de alimento). */
export type PileKind = 'wood' | 'gold' | 'iron' | 'clay' | 'food' | 'wool' | 'manure';
export const pileOf = (r: ResourceType): PileKind => (r === 'potato' || r === 'quinoa' || r === 'barley' || r === 'fava' || r === 'milk' ? 'food' : r === 'aeralite' ? 'gold' : (r as PileKind));

export function flagTexture(kingdom: THREE.Color, w = 256, h = 160): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#' + kingdom.getHexString();
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#c29a45';
  x.fillRect(0, h * 0.06, w, h * 0.05);
  x.fillRect(0, h * 0.89, w, h * 0.05);
  const cx = w * 0.5;
  for (let t = 0; t < 4; t++) {
    const top = h * (0.18 + t * 0.14);
    const ww = h * (0.08 + t * 0.045);
    x.beginPath();
    x.moveTo(cx, top);
    x.lineTo(cx - ww, top + h * 0.17);
    x.lineTo(cx + ww, top + h * 0.17);
    x.closePath();
    x.fill();
  }
  x.fillRect(cx - h * 0.025, h * 0.74, h * 0.05, h * 0.1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Corte irregular da ruína (alturas de mundo): descarta acima do corte e escurece as bordas quebradas. */
const RUIN_GLSL = `{
  float rn1 = texture2D(uNoise, vWorldPosCS.xz * 0.09).g;
  float rn2 = texture2D(uNoise, vWorldPosCS.xz * 0.2 + 0.3).r;
  float rcut = uRuin + ((rn1 - 0.5) * 6.0 + rn2 * 0.9) * uRuinNoise;
  if (vWorldPosCS.y > rcut) discard;
  #ifdef RUIN_COLOR
  #endif
}`;

/** Material de bandeira: tecido ondulando ao vento (vertex shader), preso na borda x=0. */
export function flagMaterial(tex: THREE.Texture, hanging: boolean) {
  const m = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.85 });
  patchMaterial(m, {}, (shader) => {
    shader.vertexShader = replaceChunk(
      shader.vertexShader,
      '#include <begin_vertex>',
      `#include <begin_vertex>
{
  ${hanging ? 'float k = clamp(-position.y / 3.5, 0.0, 1.0);' : 'float k = clamp(position.x / 1.8, 0.0, 1.0);'}
  float ph = uTime * ${hanging ? '1.3' : '3.2'} - ${hanging ? 'position.y * 1.4' : 'position.x * 3.0'};
  float w = sin(ph) * 0.6 + sin(ph * 1.9 + 1.3) * 0.3;
  transformed.z += w * k * ${hanging ? '0.12' : '0.22'};
  ${hanging ? 'transformed.x += sin(ph * 0.7) * k * 0.05;' : 'transformed.y -= k * k * 0.12 + abs(w) * k * 0.04;'}
}`,
    );
  }, 'flag-' + hanging);
  return m;
}

export class Castle implements Target, Store {
  readonly faction = 'kingdom' as const;
  readonly targetKind = 'building' as const;
  readonly maxHp = 5000;
  hp = 5000;
  radius = 12;
  fire = 0;
  collapse = -1; // >= 0 quando desmoronando
  /** pontos de madeira que podem pegar fogo (local) */
  readonly woodPoints: THREE.Vector3[] = [];
  private hitMarks: THREE.InstancedMesh | null = null;
  private nMarks = 0;
  onHitFx?: (p: THREE.Vector3, fire: boolean) => void;
  get alive() {
    return this.hp > 0;
  }
  aimPoint(out: THREE.Vector3) {
    return out.copy(this.toWorld(0, 6, 2));
  }
  readonly group = new THREE.Group();
  readonly drop: Record<PileKind, DropPoint>;
  /** retângulos girados (mundo) para navegação: [cx, cz, hw, hd] + yaw */
  readonly oboxes: [number, number, number, number][] = [];
  /** retângulos no referencial local (entulho) */
  private localObs: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  /** retângulos ocupados (mundo) para navegação */
  readonly obstacles: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  readonly gate: THREE.Vector3;
  readonly yardCenter: THREE.Vector3;
  private stock: Record<PileKind, number> = { wood: 0, gold: 0, iron: 0, clay: 0, food: 0, wool: 0, manure: 0 };
  private logMesh!: THREE.InstancedMesh;
  private logSlots: THREE.Matrix4[] = [];
  private heaps: Partial<Record<PileKind, THREE.InstancedMesh>> = {};
  private heapSlots: Partial<Record<PileKind, THREE.Matrix4[]>> = {};
  private mats: Record<string, THREE.MeshStandardMaterial> = {};
  /** altura (mundo) do corte de ruína; 999 = intacto */
  private readonly ruinU = { value: 999 };
  /** irregularidade do corte (ruína: bordas quebradas; obra: fiada nivelada) */
  private readonly ruinNoiseU = { value: 1 };
  rubble: THREE.InstancedMesh | null = null;
  private ruinDepth: THREE.MeshDepthMaterial | null = null;

  private ray = new THREE.Raycaster();
  private ruinMats = new Set<THREE.Material>();
  private hiddenOnRuin: THREE.Object3D[] = [];
  private solid: THREE.Mesh[] | null = null;
  private solidMeshes() {
    if (!this.solid) {
      this.solid = [];
      this.group.updateMatrixWorld(true);
      for (const c of this.group.children) {
        const m = c as THREE.Mesh;
        if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && (m.material === this.mats.stone || m.material === this.mats.plaster || m.material === this.mats.roof)) this.solid.push(m);
      }
    }
    return this.solid;
  }

  private ruinPatch(m: THREE.MeshStandardMaterial, key: string) {
    patchMaterial(m, {}, (shader) => {
      shader.uniforms.uRuin = this.ruinU;
      shader.uniforms.uRuinNoise = this.ruinNoiseU;
      shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nuniform float uRuin;\nuniform float uRuinNoise;');
      shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <color_fragment>', `#include <color_fragment>\n${RUIN_GLSL}`);
    }, 'castle-ruin-' + key);
    this.ruinMats.add(m);
    return m;
  }

  /** material de sombra que respeita o corte da ruína */
  private ruinDepthMaterial() {
    if (this.ruinDepth) return this.ruinDepth;
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    dm.onBeforeCompile = (sh) => {
      sh.uniforms.uRuin = this.ruinU;
      sh.uniforms.uRuinNoise = this.ruinNoiseU;
      sh.uniforms.uNoise = globalUniforms.uNoise;
      sh.vertexShader = replaceChunk('varying vec3 vWorldPosCS;\n' + sh.vertexShader, '#include <project_vertex>', '#include <project_vertex>\nvWorldPosCS = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = replaceChunk('varying vec3 vWorldPosCS;\nuniform float uRuin;\nuniform float uRuinNoise;\nuniform sampler2D uNoise;\n' + sh.fragmentShader, 'void main() {', `void main() {\n${RUIN_GLSL}`);
    };
    dm.customProgramCacheKey = () => 'castle-ruin-depth';
    return (this.ruinDepth = dm);
  }

  constructor(
    tex: CastleTextures,
    readonly position: THREE.Vector3,
    readonly kingdom: THREE.Color,
    readonly yaw = 0,
    /** estilo do reino dono (rivais): troca o castelo pelo paço no estilo da aldeia; pátio igual */
    readonly style: BStyle = 'kingdom',
  ) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;
    this.group.name = 'castelo';
    const std = (name: string, maps: [THREE.Texture, THREE.Texture], o: THREE.MeshStandardMaterialParameters = {}) => {
      const [a, n] = maps;
      const m = new THREE.MeshStandardMaterial({ map: a, normalMap: n, roughness: 0.88, ...o });
      // sujeira/musgo junto ao solo e escorrimentos
      patchMaterial(m, {}, (shader) => {
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <color_fragment>',
          `#include <color_fragment>
${RUIN_GLSL}
{
  float base = ${position.y.toFixed(2)};
  float g = 1.0 - smoothstep(0.0, 1.8, vWorldPosCS.y - base);
  float n = texture2D(uNoise, vWorldPosCS.xz * 0.15 + vWorldPosCS.y * 0.05).r;
  diffuseColor.rgb *= mix(1.0, 0.72, g * (0.6 + 0.4 * n));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.85, 0.95, 0.7), g * smoothstep(0.45, 0.7, n) * 0.6);
}`,
        );
        shader.uniforms.uRuin = this.ruinU;
      shader.uniforms.uRuinNoise = this.ruinNoiseU;
        shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nuniform float uRuin;\nuniform float uRuinNoise;');
      }, 'castle-' + position.y.toFixed(2));
      this.mats[name] = m;
      this.ruinMats.add(m);
      return m;
    };
    const stoneM = std('stone', tex.stone);
    const roofM = std('roof', tex.roof, { roughness: 0.75 });
    const woodM = std('wood', tex.wood, { roughness: 0.85 });
    const plasterM = std('plaster', tex.plaster, { roughness: 0.95 });
    const timberM = std('timber', tex.wood, { color: 0x6a5a4a, roughness: 0.9 });
    const darkM = this.ruinPatch(new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.4, metalness: 0.0 }), 'dark');
    const ironM = this.ruinPatch(new THREE.MeshStandardMaterial({ color: 0x2b2b2d, roughness: 0.55, metalness: 0.7 }), 'iron');

    const S = new GeoBucket(T.stone);
    const R = new GeoBucket(T.roof);
    const W = new GeoBucket(T.wood);
    const P = new GeoBucket(T.plaster);
    const TB = new GeoBucket(T.wood);
    const D = new GeoBucket(1);
    const I = new GeoBucket(1);
    const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

    // ---------------- embasamento (talude)
    S.add(box(26.2, 3.4, 20.6, T.stone), M(0, 0.0, -3.3));
    S.add(box(26.6, 0.3, 21.0, T.stone), M(0, 1.6, -3.3));

    // ---------------- torre de menagem (salão principal)
    const kx = 16, kz = 11, kh = 9, kcz = -3.5;
    S.add(box(kx, kh, kz, T.stone), M(0, 1.5 + kh / 2 - 0.75, kcz));
    // cornija
    S.add(box(kx + 0.5, 0.35, kz + 0.5, T.stone), M(0, 1.5 + kh - 0.6, kcz));
    // pavimento superior enxaimel (balançado)
    const uy = 1.5 + kh - 0.4;
    const uh = 3.4;
    const ux = kx + 0.8, uz = kz + 0.8;
    P.add(box(ux - 0.1, uh, uz - 0.1, T.plaster), M(0, uy + uh / 2, kcz));
    // estrutura de madeira aparente
    const beam = (w: number, h: number, d: number, m: THREE.Matrix4) => TB.add(box(w, h, d, T.wood), m);
    for (const side of [1, -1]) {
      // faces frontal/traseira (z)
      const zf = kcz + side * (uz / 2);
      beam(ux, 0.26, 0.2, M(0, uy + 0.13, zf));
      beam(ux, 0.22, 0.2, M(0, uy + uh - 0.11, zf));
      beam(ux, 0.16, 0.18, M(0, uy + uh * 0.48, zf));
      const nPost = 12;
      for (let i = 0; i <= nPost; i++) {
        const x = -ux / 2 + (i / nPost) * ux;
        beam(0.2, uh, 0.2, M(x, uy + uh / 2, zf));
        if (i < nPost && i % 3 === 1) {
          // escoras diagonais (cruz de santo André)
          const bw = ux / nPost;
          const L = Math.hypot(bw, uh * 0.46);
          const ang = Math.atan2(uh * 0.46, bw);
          beam(L, 0.14, 0.16, M(x + bw / 2, uy + uh * 0.25, zf, 0, 0, ang));
          beam(L, 0.14, 0.16, M(x + bw / 2, uy + uh * 0.25, zf, 0, 0, -ang));
        }
      }
      // faces laterais (x)
      const xf = side * (ux / 2);
      beam(0.2, 0.26, uz, M(xf, uy + 0.13, kcz));
      beam(0.2, 0.22, uz, M(xf, uy + uh - 0.11, kcz));
      for (let i = 0; i <= 8; i++) beam(0.2, uh, 0.2, M(xf, uy + uh / 2, kcz - uz / 2 + (i / 8) * uz));
      // mísulas sob o balanço
      for (let i = 0; i < 12; i++) beam(0.22, 0.22, 0.6, M(-ux / 2 + 0.6 + i * ((ux - 1.2) / 11), uy - 0.12, kcz + side * (kz / 2 + 0.15)));
      // janelas do pavimento superior com venezianas
      for (let i = 0; i < 4; i++) {
        const x = -6 + i * 4;
        D.add(box(0.9, 1.15, 0.12), M(x, uy + uh * 0.52, zf + side * 0.06));
        W.add(box(0.5, 1.2, 0.06, T.wood), M(x - 0.75, uy + uh * 0.52, zf + side * 0.1, 0, 0, 0));
        W.add(box(0.5, 1.2, 0.06, T.wood), M(x + 0.75, uy + uh * 0.52, zf + side * 0.1));
        TB.add(box(1.2, 0.12, 0.22, T.wood), M(x, uy + uh * 0.52 - 0.65, zf + side * 0.08));
      }
    }
    // telhado de duas águas + empenas
    const ry = uy + uh;
    R.add(gableRoof(ux, uz, 5.6, 0.75, T.roof), M(0, ry, kcz));
    for (const s of [1, -1]) P.add(gableWall(uz, 5.6, 0.3, T.plaster).rotateY(Math.PI / 2), M(s * (ux / 2 - 0.05), ry, kcz));
    TB.add(box(ux + 1.6, 0.25, 0.3, T.wood), M(0, ry + 5.62, kcz));
    // chaminés
    for (const [x, z] of [[5.2, kcz - 2.5], [-5.8, kcz + 2]] as [number, number][]) {
      S.add(box(1.1, 4.2, 1.1, T.stone), M(x, ry + 3.6, z));
      S.add(box(1.35, 0.3, 1.35, T.stone), M(x, ry + 5.75, z));
      D.add(box(0.7, 0.05, 0.7), M(x, ry + 5.92, z));
    }
    // janelas em arco nas laterais do salão
    const archWindow = (m: THREE.Matrix4, w = 1.0, h = 2.0) => {
      const g = archRing(w, h, 0.18, 0.22, T.stone);
      S.add(g, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0)));
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0);
      sh.lineTo(-w / 2, h - w / 2);
      sh.absarc(0, h - w / 2, w / 2, Math.PI, 0, true);
      sh.lineTo(w / 2, 0);
      sh.closePath();
      D.add(new THREE.ShapeGeometry(sh, 8), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.02)));
      // mainel e peitoril
      S.add(box(0.12, h - 0.2, 0.12, T.stone), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, (h - 0.2) / 2, 0.06)));
      S.add(box(w + 0.6, 0.18, 0.4, T.stone), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.05, 0.1)));
    };
    for (const s of [1, -1]) for (const z of [-6.5, -3.2, 0]) archWindow(M(s * (kx / 2 + 0.01), 5.2, kcz + z + 3.3, (s * Math.PI) / 2));
    for (const x of [-5.2, -1.6, 1.6, 5.2]) archWindow(M(x, 5.6, kcz - kz / 2 - 0.01, Math.PI));

    // ---------------- torres redondas frontais
    const towerR = 3.1;
    const towerTop = 15.5;
    for (const s of [1, -1]) {
      const tx = s * 9.6, tz = 4.2;
      S.add(tube(towerR + 0.55, towerR, 3, 22, T.stone, false), M(tx, 0.4, tz));
      S.add(tube(towerR, towerR, towerTop - 1.9, 22, T.stone, false), M(tx, 1.9 + (towerTop - 1.9) / 2, tz));
      // mísulas (matacães) e parapeito
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        S.add(box(0.32, 0.75, 0.55, T.stone), M(tx + Math.sin(a) * (towerR + 0.18), towerTop - 0.2, tz + Math.cos(a) * (towerR + 0.18), a));
      }
      S.add(tube(towerR + 0.45, towerR + 0.45, 1.6, 22, T.stone, false), M(tx, towerTop + 0.95, tz));
      S.add(tube(towerR + 0.55, towerR + 0.55, 0.22, 22, T.stone, false), M(tx, towerTop + 0.2, tz));
      // telhado cônico
      R.add(coneRoof(towerR + 0.95, 8.8, 24, T.roof), M(tx, towerTop + 1.6, tz));
      I.add(new THREE.CylinderGeometry(0.05, 0.07, 3.0, 6), M(tx, towerTop + 1.6 + 8.8 + 1.2, tz));
      I.add(new THREE.SphereGeometry(0.16, 8, 6), M(tx, towerTop + 1.6 + 8.6, tz));
      this.addFlag(new THREE.Vector3(tx, towerTop + 1.6 + 8.8 + 2.4, tz), 1.9, 1.15);
      // seteiras e janelas
      for (const [y, a] of [[5, 0.35], [8.5, -0.5], [11.5, 0.9], [6.5, s * 1.3], [12, s * 1.6]] as [number, number][]) {
        const ang = a * s;
        D.add(box(0.2, 1.4, 0.3), M(tx + Math.sin(ang) * (towerR - 0.08), y, tz + Math.cos(ang) * (towerR - 0.08), ang));
        S.add(box(0.5, 1.8, 0.2, T.stone), M(tx + Math.sin(ang) * (towerR + 0.02), y, tz + Math.cos(ang) * (towerR + 0.02), ang));
        D.add(box(0.2, 1.4, 0.06), M(tx + Math.sin(ang) * (towerR + 0.13), y, tz + Math.cos(ang) * (towerR + 0.13), ang));
      }
    }

    // ---------------- portaria (portão principal)
    const gw = 12.8, gh = 11.2, gd = 4.2, gz = 4.6;
    const gateW = 3.6, gateH = 4.8;
    S.add(archedWall(gw, gh, gd, gateW, gateH, T.stone), M(0, 1.5, gz));
    S.add(archRing(gateW, gateH, 0.3, 0.6, T.stone), M(0, 1.5, gz + gd / 2 - 0.05));
    // passagem escura e portas reforçadas
    D.add(box(gateW, gateH, 0.2), M(0, 1.5 + gateH / 2, gz - gd / 2 + 0.6));
    for (const s of [1, -1]) {
      const leafW = gateW / 2 - 0.02;
      const lx = s * (gateW / 4);
      const doorZ = gz + gd / 2 - 0.85;
      const doorH = gateH - 0.05;
      W.add(box(leafW, doorH - gateW / 2 + 0.3, 0.14, T.wood), M(lx, 1.5 + (doorH - gateW / 2 + 0.3) / 2, doorZ));
      // parte superior arredondada da folha
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.absarc(0, 0, gateW / 2 - 0.02, s > 0 ? 0 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI, false);
      sh.lineTo(0, 0);
      const top = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false, curveSegments: 10 });
      top.translate(0, 0, -0.07);
      const uv = top.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / T.wood, uv.getY(i) / T.wood);
      W.add(top, M(0, 1.5 + gateH - gateW / 2, doorZ));
      // ferragens
      for (const y of [0.6, 1.9, 3.1]) I.add(box(leafW - 0.15, 0.1, 0.04), M(lx, 1.5 + y, doorZ + 0.09));
      for (let k = 0; k < 4; k++) for (const y of [0.6, 1.9, 3.1]) I.add(new THREE.SphereGeometry(0.035, 5, 4), M(lx - leafW / 2 + 0.25 + k * (leafW - 0.5) / 3, 1.5 + y, doorZ + 0.12));
      I.add(new THREE.TorusGeometry(0.12, 0.022, 5, 12), M(s * 0.35, 1.5 + 1.6, doorZ + 0.13));
    }
    // ameias da portaria
    const crenel = (x0: number, x1: number, y: number, z: number, ry = 0) => {
      const n = Math.floor((x1 - x0) / 1.5);
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const p = new THREE.Vector3(x, y + 0.6, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        S.add(box(0.8, 1.2, 0.6, T.stone), M(p.x, p.y, z + p.z, ry));
      }
    };
    S.add(box(gw + 0.4, 0.35, gd + 0.4, T.stone), M(0, 1.5 + gh + 0.17, gz));
    crenel(-gw / 2 + 0.4, gw / 2 - 0.4, 1.5 + gh + 0.35, gz + gd / 2 - 0.1);
    crenel(-gw / 2 + 0.4, gw / 2 - 0.4, 1.5 + gh + 0.35, gz - gd / 2 + 0.1);
    archWindow(M(0, 8.1, gz + gd / 2 + 0.01), 1.1, 2.2);
    // estandartes pendurados na fachada
    for (const s of [1, -1]) this.addBanner(new THREE.Vector3(s * 3.6, 1.5 + gh - 0.8, gz + gd / 2 + 0.08), 1.3, 3.8);
    // degraus
    for (let i = 0; i < 4; i++) S.add(box(gateW + 2.4 - i * 0.3, 0.3, 0.6, T.stone), M(0, 1.5 - 0.15 - i * 0.3, gz + gd / 2 + 0.3 + i * 0.6));

    // ---------------- torre de menagem traseira (donjon quadrado)
    const dx = 4.5, dz = -10.5, dw = 6.6, dh = 21;
    S.add(box(dw + 0.8, 2.5, dw + 0.8, T.stone), M(dx, 0.9, dz));
    S.add(box(dw, dh, dw, T.stone), M(dx, dh / 2 + 0.5, dz));
    S.add(box(dw + 0.5, 0.35, dw + 0.5, T.stone), M(dx, dh + 0.6, dz));
    for (const [a, b] of [[0, 1], [1, 0]] as [number, number][]) {
      for (const s of [1, -1]) {
        const n = 4;
        for (let i = 0; i <= n; i++) {
          const t = -dw / 2 + (i / n) * dw;
          S.add(box(0.8, 1.2, 0.6, T.stone), M(dx + (a ? s * (dw / 2) : t), dh + 1.35, dz + (b ? s * (dw / 2) : t), a ? Math.PI / 2 : 0));
        }
      }
    }
    R.add(new THREE.ConeGeometry(dw * 0.62, 5.2, 4, 1, true).rotateY(Math.PI / 4).translate(0, 2.6, 0), M(dx, dh + 0.8, dz));
    this.addFlag(new THREE.Vector3(dx, dh + 0.8 + 5.2 + 1.6, dz), 2.1, 1.3);
    I.add(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 6), M(dx, dh + 0.8 + 5.2 + 1.0, dz));
    for (const y of [6, 10, 14, 17.5]) for (const [fx, fz, r] of [[0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, -1, Math.PI]] as [number, number, number][]) {
      D.add(box(0.22, 1.3, 0.1), M(dx + (fx * dw) / 2 + fx * 0.02, y, dz + (fz * dw) / 2 + fz * 0.02, r));
    }

    // ---------------- anexo traseiro com telhado de uma água
    S.add(box(7, 6, 6, T.stone), M(-5, 3.5, -11.5));
    R.add(gableRoof(7.2, 6.4, 1.6, 0.5, T.roof), M(-5, 6.5, -11.5));

    // ---------------- malhas finais
    const add = (b: GeoBucket, m: THREE.Material, shadow = true) => {
      const g = b.build();
      if (!g) return;
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    if (style === 'kingdom') {
      add(S, stoneM);
      add(R, roofM);
      add(W, woodM);
      add(P, plasterM);
      add(TB, timberM);
      add(D, darkM, false);
      add(I, ironM);
    } else {
      // reinos rivais: paço no estilo da aldeia (mesma planta, mesmo pátio de recebimento); as
      // bandeiras do castelo saem com ele. Materiais com tom por vértice, com corte de obra/ruína.
      for (const c of [...this.group.children]) this.group.remove(c);
      const vc = { vertexColors: true };
      const mats = {
        stone: std('stone', tex.stone, vc),
        plaster: std('plaster', tex.plaster, { ...vc, roughness: 0.95 }),
        wood: std('wood', tex.wood, { ...vc, roughness: 0.85 }),
        roof: std('roof', tex.roof, { ...vc, roughness: 0.78 }),
        cloth: this.ruinPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 'cloth'),
        glow: this.ruinPatch(new THREE.MeshStandardMaterial({ color: 0x220a02, emissive: 0xff7a22, emissiveIntensity: 2.2, roughness: 1 }), 'glow'),
      } as unknown as Record<BMatKey, THREE.MeshStandardMaterial>;
      const grp = buildingKit('hall', kingdom, { style }).build(mats, true);
      for (const c of [...grp.children]) this.group.add(c);
    }

    // ---------------- área de recebimento (leste)
    this.buildYard(woodM, tex);
    // marcas de impacto (instanciadas) e pontos de madeira inflamáveis (pavimento enxaimel, telhados)
    const markGeo = new THREE.CircleGeometry(0.7, 9);
    const mp = markGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 1; i < mp.count; i++) mp.setXY(i, mp.getX(i) * (0.7 + Math.random() * 0.5), mp.getY(i) * (0.7 + Math.random() * 0.5));
    const markMat = new THREE.MeshStandardMaterial({ color: 0x1a1714, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    patchMaterial(markMat, {});
    this.hitMarks = new THREE.InstancedMesh(markGeo, markMat, 60);
    this.hitMarks.visible = false;
    for (let i = 0; i < 60; i++) this.hitMarks.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    this.hitMarks.userData.keep = true;
    this.group.add(this.hitMarks);
    for (const [x, y, z] of [[-6, 12, -9], [6, 12, 2], [0, 13, -3.5], [-9.6, 18, 4.2], [9.6, 18, 4.2], [4.5, 24, -10.5]] as [number, number, number][]) this.woodPoints.push(new THREE.Vector3(x, y, z));

    const wp = (x: number, z: number, y = 0) => this.toWorld(x, y, z);
    this.gate = wp(0, gz + gd / 2 + 3.5);
    this.yardCenter = wp(18, 1.5);
    this.drop = {
      wood: { stand: wp(15.2, -2.4), facing: Math.PI / 2 + yaw, pile: wp(17.4, -2.4) },
      gold: { stand: wp(19.0, 1.4), facing: Math.PI / 2 + yaw, pile: wp(21.0, 1.4) },
      iron: { stand: wp(19.0, 4.9), facing: Math.PI / 2 + yaw, pile: wp(21.0, 4.9) },
      clay: { stand: wp(14.6, 4.6), facing: Math.PI / 2 + yaw, pile: wp(16.6, 4.6) },
      // etapa 4: alimentos (sacos e cestos) e lã (fardos) — entrega provisória no pátio do castelo
      food: { stand: wp(22.6, -4.6), facing: Math.PI / 2 + yaw, pile: wp(24.4, -4.6) },
      wool: { stand: wp(20.0, -5.2), facing: Math.PI + yaw, pile: wp(20.0, -7.2) },
      // pecuária v2: monte de esterco (adubo) num canto do pátio
      manure: { stand: wp(24.4, 2.2), facing: Math.PI / 2 + yaw, pile: wp(26.2, 2.2) },
    };
    const ob = (x0: number, x1: number, z0: number, z1: number) => {
      this.localObs.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
      const c = this.toWorld((x0 + x1) / 2, 0, (z0 + z1) / 2);
      this.oboxes.push([c.x, c.z, (x1 - x0) / 2, (z1 - z0) / 2]);
      // caixa alinhada aos eixos que envolve o retângulo girado (alvos de combate, efeitos)
      let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
      for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
        const w = this.toWorld(a, 0, b);
        mnx = Math.min(mnx, w.x); mxx = Math.max(mxx, w.x); mnz = Math.min(mnz, w.z); mxz = Math.max(mxz, w.z);
      }
      this.obstacles.push({ minX: mnx, maxX: mxx, minZ: mnz, maxZ: mxz });
    };
    ob(-13.6, 13.6, -14.5, 7.1); // castelo
    ob(16.2, 18.8, -4.3, -0.5); // pilha de toras
    ob(20.2, 22.0, 0.3, 2.5); // caixa de ouro
    ob(20.2, 22.0, 3.8, 6.0); // caixa de ferro
    ob(15.9, 17.5, 3.6, 5.6); // argila
    ob(13.6, 15.2, -7.2, -4.6); // barris
    ob(23.4, 25.4, -5.8, -3.4); // alimentos
    ob(19.0, 21.0, -8.2, -6.4); // lã
  }

  private flagsTex?: THREE.CanvasTexture;
  private addFlag(pole: THREE.Vector3, w: number, h: number) {
    this.flagsTex ??= flagTexture(this.kingdom);
    const g = new THREE.PlaneGeometry(w, h, 14, 6).translate(w / 2, -h / 2, 0);
    const m = new THREE.Mesh(g, (this.mats.flag ??= flagMaterial(this.flagsTex, false)));
    m.position.copy(pole);
    m.rotation.y = -0.6;
    m.castShadow = true;
    this.group.add(m);
  }
  private addBanner(top: THREE.Vector3, w: number, h: number) {
    this.flagsTex ??= flagTexture(this.kingdom);
    const tex = this.flagsTex.clone();
    tex.rotation = Math.PI / 2;
    tex.center.set(0.5, 0.5);
    const g = new THREE.PlaneGeometry(w, h, 4, 12).translate(0, -h / 2, 0);
    // ponta em V na base
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -h + 0.01) p.setY(i, -h + Math.abs(p.getX(i)) * 0.7);
    const m = new THREE.Mesh(g, (this.mats.banner ??= flagMaterial(tex, true)));
    m.position.copy(top);
    m.castShadow = true;
    this.group.add(m);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, w + 0.3, 6).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a2a1c }));
    rod.position.copy(top);
    this.group.add(rod);
  }

  /** Pilhas e recipientes da área de recebimento. */
  private buildYard(woodM: THREE.Material, tex: CastleTextures) {
    const g = new THREE.Group();
    // estrado de tábuas sob a pilha de madeira
    const W = new GeoBucket(T.wood);
    W.add(box(3.0, 0.12, 4.2, T.wood), new THREE.Matrix4().makeTranslation(17.5, 0.06, -2.4));
    // caixas (baias) de minério: 3 lados de tábuas
    for (const z of [1.4, 4.9]) {
      W.add(box(1.8, 0.7, 0.1, T.wood), new THREE.Matrix4().makeTranslation(21.1, 0.35, z - 1.0));
      W.add(box(1.8, 0.7, 0.1, T.wood), new THREE.Matrix4().makeTranslation(21.1, 0.35, z + 1.0));
      W.add(box(0.1, 0.7, 2.1, T.wood), new THREE.Matrix4().makeTranslation(22.0, 0.35, z));
      W.add(box(0.1, 0.35, 2.1, T.wood), new THREE.Matrix4().makeTranslation(20.2, 0.18, z));
    }
    // moldura do depósito de argila
    for (const [x, z, w, d] of [[16.7, 3.6, 1.7, 0.1], [16.7, 5.6, 1.7, 0.1], [17.6, 4.6, 0.1, 2.1], [15.85, 4.6, 0.1, 2.1]] as number[][])
      W.add(box(w, 0.3, d, T.wood), new THREE.Matrix4().makeTranslation(x, 0.15, z));
    const wg = W.build()!;
    const wm = new THREE.Mesh(wg, woodM);
    wm.castShadow = wm.receiveShadow = true;
    g.add(wm);
    // barris e caixotes decorativos
    const barrelProfile: THREE.Vector2[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      barrelProfile.push(new THREE.Vector2(0.3 + 0.06 * Math.sin(Math.PI * t), t * 0.9));
    }
    const barrel = new THREE.LatheGeometry(barrelProfile, 14);
    const bm = this.mats.wood;
    const barrelMat = bm.clone();
    barrelMat.map = bm.map!.clone();
    barrelMat.map.repeat.set(2, 0.5);
    barrelMat.map.needsUpdate = true;
    const barrels: THREE.BufferGeometry[] = [];
    const hoops: THREE.BufferGeometry[] = [];
    for (const [x, z] of [[14.2, -6.6], [14.9, -6.0], [14.1, -5.3], [14.8, -4.9]]) {
      barrels.push(barrel.clone().translate(x, 0, z));
      for (const y of [0.12, 0.78]) hoops.push(new THREE.TorusGeometry(0.31, 0.015, 4, 16).rotateX(Math.PI / 2).translate(x, y, z).toNonIndexed());
    }
    const bmesh = new THREE.Mesh(mergeGeometries(barrels.map((b) => (b.index ? b.toNonIndexed() : b)))!, barrelMat);
    bmesh.castShadow = bmesh.receiveShadow = true;
    g.add(bmesh);
    const hm = new THREE.MeshStandardMaterial({ color: 0x2c2b2a, metalness: 0.6, roughness: 0.5 });
    patchMaterial(hm, {});
    g.add(new THREE.Mesh(mergeGeometries(hoops.map((h) => { h.deleteAttribute('uv'); return h; }))!, hm));
    const crates = new GeoBucket(T.wood);
    for (const [x, z, s] of [[13.5, -3.6, 0.7], [13.6, -2.8, 0.55], [13.55, -3.2, 0.45]])
      crates.add(box(s, s, s, T.wood), new THREE.Matrix4().compose(new THREE.Vector3(x, s / 2 + (s < 0.5 ? 0.7 : 0), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, x * 3, 0)), new THREE.Vector3(1, 1, 1)));
    const cm = new THREE.Mesh(crates.build()!, woodM);
    cm.castShadow = true;
    g.add(cm);
    // toras empilhadas (instanciadas, aparecem conforme o estoque)
    const logGeo = new THREE.CylinderGeometry(0.13, 0.14, 2.6, 10).rotateX(Math.PI / 2);
    const bmap = tex.bark[0].clone();
    bmap.repeat.set(0.5, 1); // metade do atlas = casca de espruce
    bmap.needsUpdate = true;
    const barkMat = new THREE.MeshStandardMaterial({ map: bmap, normalMap: tex.bark[1], roughness: 0.9, color: 0xd8c8b8 });
    patchMaterial(barkMat, {});
    this.logMesh = new THREE.InstancedMesh(logGeo, barkMat, 60);
    this.logMesh.castShadow = true;
    this.logMesh.receiveShadow = true;
    this.logMesh.count = 0;
    let k = 0;
    for (let layer = 0; layer < 6; layer++)
      for (let i = 0; i < 10 - layer; i++) {
        const x = 16.2 + (layer * 0.14) + i * 0.28;
        const y = 0.25 + layer * 0.24;
        if (x > 18.9) continue;
        this.logSlots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, -2.4 + ((k * 7) % 5) * 0.03), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ((k * 13) % 7) * 0.01, 0)), new THREE.Vector3(1, 1, 1)));
        k++;
      }
    g.add(this.logMesh);
    // montes de minério e argila (pedaços instanciados)
    const heapMat: Record<'gold' | 'iron' | 'clay' | 'manure', THREE.MeshStandardMaterial> = {
      gold: new THREE.MeshStandardMaterial({ color: 0x8a7a55, roughness: 0.6, metalness: 0.35 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x5a4438, roughness: 0.8, metalness: 0.2 }),
      clay: new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.95 }),
      manure: new THREE.MeshStandardMaterial({ color: 0x3e2f22, roughness: 1 }),
    };
    const centers: Record<'gold' | 'iron' | 'clay' | 'manure', [number, number]> = { gold: [21.0, 1.4], iron: [21.0, 4.9], clay: [16.7, 4.6], manure: [26.2, 2.2] };
    // sacos de alimentos e fardos de lã: pilhas que crescem com as entregas
    {
      const sack = new THREE.SphereGeometry(0.28, 10, 8);
      const sp = sack.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        const y = sp.getY(i);
        sp.setXYZ(i, sp.getX(i) * (1 + 0.15 * Math.sin(i)), y * 0.85 + (y > 0.2 ? (y - 0.2) * -0.5 : 0), sp.getZ(i) * 0.82);
      }
      sack.computeVertexNormals();
      const bale = new THREE.SphereGeometry(0.3, 12, 8).scale(1.3, 0.8, 1);
      const bp = bale.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < bp.count; i++) {
        const k = 1 + 0.08 * Math.sin(i * 3.7) + 0.05 * Math.sin(i * 11.3);
        bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) * k, bp.getZ(i) * k);
      }
      bale.computeVertexNormals();
      const mats = {
        food: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xa08a62, roughness: 0.95 }), {}) as THREE.MeshStandardMaterial,
        wool: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 1 }), {}) as THREE.MeshStandardMaterial,
      };
      const piles: Record<'food' | 'wool', [number, number]> = { food: [24.4, -4.6], wool: [20.0, -7.3] };
      for (const r of ['food', 'wool'] as const) {
        const im = new THREE.InstancedMesh(r === 'food' ? sack : bale, mats[r], 40);
        im.castShadow = im.receiveShadow = true;
        im.count = 0;
        const slots: THREE.Matrix4[] = [];
        let sd = r === 'food' ? 3 : 5;
        const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 40; i++) {
          const layer = i < 16 ? 0 : i < 28 ? 1 : i < 36 ? 2 : 3;
          const k = layer === 0 ? i : layer === 1 ? i - 16 : layer === 2 ? i - 28 : i - 36;
          const cols = 4 - layer;
          const x = piles[r][0] + ((k % cols) - (cols - 1) / 2) * 0.5 + (rr() - 0.5) * 0.08;
          const z = piles[r][1] + (Math.floor(k / cols) - (cols - 1) / 2) * 0.45 * (r === 'wool' ? 0.8 : 1) + (rr() - 0.5) * 0.08;
          slots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.22 + layer * 0.36, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rr() * 3, (rr() - 0.5) * 0.3)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.9 + rr() * 0.2)));
        }
        this.heaps[r] = im;
        this.heapSlots[r] = slots;
        g.add(im);
      }
    }
    for (const r of ['gold', 'iron', 'clay', 'manure'] as const) {
      patchMaterial(heapMat[r], {});
      const im = new THREE.InstancedMesh(lumpGeometry(r.length + 3), heapMat[r], 160);
      im.castShadow = true;
      im.receiveShadow = true;
      im.count = 0;
      const slots: THREE.Matrix4[] = [];
      let s = r.length * 977;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 160; i++) {
        // empilhamento em cone: camadas sucessivas mais estreitas
        const layer = Math.floor(Math.sqrt(i / 160) * 6);
        const rad = 0.75 * (1 - layer / 7) * Math.sqrt(rnd());
        const a = rnd() * Math.PI * 2;
        const [cx, cz] = centers[r];
        const sc = r === 'clay' || r === 'manure' ? 2.6 : 2.0;
        slots.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + Math.cos(a) * rad * (r === 'clay' || r === 'manure' ? 1 : 0.95), 0.05 + layer * 0.07 + rnd() * 0.03, cz + Math.sin(a) * rad), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3)), new THREE.Vector3(sc, sc * 0.8, sc)));
      }
      this.heaps[r] = im;
      this.heapSlots[r] = slots;
      g.add(im);
    }
    this.group.add(g);
  }

  /** Dano estrutural progressivo (balas, flechas, golpes). */
  hit(damage: number, from: THREE.Vector3, opts: { fire?: boolean; point?: THREE.Vector3; heavy?: boolean } = {}) {
    if (!this.alive) return;
    // alvenaria: as balas lascam a pedra mas a muralha absorve boa parte do impacto
    this.hp -= damage * (opts.heavy ? 0.4 : 0.3);
    const p = opts.point ?? this.aimPoint(new THREE.Vector3());
    // marca de impacto na parede: só onde a bala realmente toca a cantaria (raycast na geometria)
    if (opts.heavy && this.hitMarks) {
      const dir = p.clone().sub(from).normalize();
      this.ray.set(p.clone().addScaledVector(dir, -5), dir);
      this.ray.far = 12;
      const hits = this.ray.intersectObjects(this.solidMeshes(), false);
      const h = hits[0];
      if (h && h.face) {
        const nrm = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        const n = this.nMarks++ % this.hitMarks.count;
        const local = this.group.worldToLocal(h.point.clone().addScaledVector(nrm, 0.06));
        nrm.transformDirection(new THREE.Matrix4().makeRotationY(-this.yaw));
        const m = new THREE.Matrix4().compose(local, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm), new THREE.Vector3(1, 1, 1).multiplyScalar(0.7 + Math.random() * 0.7));
        this.hitMarks.setMatrixAt(n, m);
        this.hitMarks.instanceMatrix.needsUpdate = true;
        this.hitMarks.visible = true;
      }
    }
    if (opts.fire || (opts.heavy && p.y - this.position.y > 9 && Math.random() < 0.3)) this.fire = Math.min(1, this.fire + 0.15);
    this.onHitFx?.(p, !!opts.fire);
    if (this.hp <= 0) {
      this.hp = 0;
      this.collapse = 0;
    }
  }

  /** Incêndio e desmoronamento ao longo do tempo. */
  update(dt: number, fx: { emit: (k: 'fire' | 'darkSmoke' | 'dust' | 'smoke', x: number, y: number, z: number, n: number, o?: { spread?: number; size?: number; vy?: number }) => void }) {
    if (this.fire > 0) {
      this.fire = Math.max(0, this.fire - dt * 0.012);
      this.hp -= this.fire * 6 * dt;
      for (const wp of this.woodPoints) {
        if (Math.random() > dt * this.fire * 6) continue;
        const w = this.toWorld(wp.x, wp.y, wp.z);
        fx.emit('fire', w.x, w.y, w.z, 2, { spread: 1.2, size: 1.4 });
        fx.emit('darkSmoke', w.x, w.y + 1.5, w.z, 1, { spread: 0.8, size: 1.6 });
      }
      if (this.hp <= 0 && this.collapse < 0) this.collapse = 0;
    } else if (this.hp < this.maxHp * 0.5 && Math.random() < dt * 0.6) {
      const lp = this.woodPoints[Math.floor(Math.random() * this.woodPoints.length)];
      const wp = this.toWorld(lp.x, lp.y, lp.z);
      fx.emit('smoke', wp.x, wp.y, wp.z, 1, { spread: 1, size: 1.5 });
    }
    if (this.collapse >= 0 && this.collapse < 10) {
      // desmoronamento de cima para baixo: o corte irregular desce, a poeira sobe e o entulho se acumula
      if (this.collapse === 0) this.beginCollapse();
      this.collapse += dt;
      const t = Math.min(1, this.collapse / 8);
      const e = t * t * (3 - 2 * t);
      const base = this.position.y;
      this.ruinU.value = base + 33 - e * 27.5;
      const cutY = this.ruinU.value;
      if (Math.random() < dt * 18 && t < 1) {
        const o = this.obstacles[Math.floor(Math.random() * this.obstacles.length)];
        const x = o.minX + Math.random() * (o.maxX - o.minX), z = o.minZ + Math.random() * (o.maxZ - o.minZ);
        fx.emit('dust', x, Math.min(cutY, base + 22), z, 3, { spread: 2.5, size: 3.2, vy: -1 });
        if (Math.random() < 0.5) fx.emit('dust', x, base + 1, z, 2, { spread: 3, size: 3.5 });
      }
      if (this.rubble) {
        this.rubble.count = Math.floor(this.rubble.instanceMatrix.count * Math.min(1, t * 1.15));
        this.rubble.visible = true;
      }
    } else if (this.collapse >= 10 && Math.random() < dt * 1.2) {
      // ruína fumegante
      const o = this.obstacles[0];
      fx.emit('darkSmoke', (o.minX + o.maxX) / 2 + (Math.random() - 0.5) * 8, this.position.y + 5, (o.minZ + o.maxZ) / 2 + (Math.random() - 0.5) * 8, 1, { spread: 1, size: 2 });
    }
  }

  private beginCollapse() {
    if (this.hitMarks) this.hitMarks.visible = false;
    // bandeiras e estandartes caem com o edifício
    this.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      // peças altas sem corte de ruína (mastros, varões, bandeiras) caem junto
      if (m && (o as THREE.Mesh).isMesh && !this.ruinMats.has(m) && o !== this.rubble && o !== this.hitMarks) {
        const bb = new THREE.Box3().setFromObject(o);
        if (bb.max.y > this.position.y + 6 && o.visible) {
          o.visible = false;
          this.hiddenOnRuin.push(o);
        }
      }
      if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.Mesh).castShadow) (o as THREE.Mesh).customDepthMaterial = this.ruinDepthMaterial();
    });
    if (!this.rubble) {
      // entulho: blocos irregulares de cantaria espalhados pela planta
      const g = new THREE.IcosahedronGeometry(0.5, 0);
      const pp = g.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pp.count; i++) pp.setXYZ(i, pp.getX(i) * (0.8 + ((i * 7) % 5) * 0.1), pp.getY(i) * 0.7, pp.getZ(i) * (0.9 + ((i * 3) % 4) * 0.08));
      g.computeVertexNormals();
      const N = 200;
      const rm = this.mats.stone.clone();
      rm.color.set(0x8e8982);
      const im = new THREE.InstancedMesh(g, rm, N);
      // distribui os blocos proporcionalmente à área de cada parte da planta
      const areas = this.localObs.map((o) => (o.maxX - o.minX) * (o.maxZ - o.minZ));
      const total = areas.reduce((a, b) => a + b, 0);
      const pickObs = (r: number) => {
        let acc = 0;
        for (let k = 0; k < areas.length; k++) if ((acc += areas[k] / total) >= r) return this.localObs[k];
        return this.localObs[0];
      };
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const m = new THREE.Matrix4();
      for (let i = 0; i < N; i++) {
        const o = pickObs(rnd());
        const cx = (o.minX + o.maxX) / 2, cz = (o.minZ + o.maxZ) / 2;
        const hx = (o.maxX - o.minX) / 2 + 1.8, hz = (o.maxZ - o.minZ) / 2 + 1.8;
        const x = cx + (rnd() * 2 - 1) * hx, z = cz + (rnd() * 2 - 1) * hz;
        const edge = Math.max(Math.abs(x - cx) / hx, Math.abs(z - cz) / hz);
        const sc = (0.45 + rnd() * 1.1) * (1.15 - edge * 0.5);
        m.compose(new THREE.Vector3(x, (1 - edge) * rnd() * 1.1 + 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3)), new THREE.Vector3(sc * (0.9 + rnd() * 0.6), sc, sc * (0.9 + rnd() * 0.5)));
        im.setMatrixAt(i, m);
      }
      im.castShadow = im.receiveShadow = true;
      im.userData.keep = true;
      this.rubble = im;
      this.group.add(im);
    }
    this.rubble.count = 0;
  }

  /** Restaura o castelo (reinício da simulação). */
  restore() {
    this.hp = this.maxHp;
    this.fire = 0;
    this.collapse = -1;
    this.ruinU.value = 999;
    if (this.rubble) {
      this.rubble.count = 0;
      this.rubble.visible = false;
    }
    for (const o of this.hiddenOnRuin) o.visible = true;
    this.hiddenOnRuin = [];
    if (this.hitMarks) {
      this.hitMarks.visible = false;
      this.nMarks = 0;
      for (let i = 0; i < this.hitMarks.count; i++) this.hitMarks.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      this.hitMarks.instanceMatrix.needsUpdate = true;
    }
  }

  /** Converte coordenadas locais (referencial do castelo) em mundo. */
  toWorld(x: number, y: number, z: number) {
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    return new THREE.Vector3(this.position.x + x * c + z * sn, this.position.y + y, this.position.z - x * sn + z * c);
  }

  dropFor(r: ResourceType): DropPoint {
    return this.drop[pileOf(r)];
  }

  /** Registra uma entrega física: atualiza a pilha visível correspondente. */
  addStock(r: ResourceType, amount: number) {
    const k = pileOf(r);
    this.stock[k] += amount;
    this.refreshPile(k);
  }
  /** Retirada (consumo, obras, exportação): a pilha visível diminui. */
  removeStock(r: ResourceType, amount: number) {
    const k = pileOf(r);
    this.stock[k] = Math.max(0, this.stock[k] - amount);
    this.refreshPile(k);
  }
  /** Ajusta a pilha ao estoque real (carregamento de jogo salvo, consumo). */
  setPile(k: PileKind, amount: number) {
    this.stock[k] = Math.max(0, amount);
    this.refreshPile(k);
  }
  private refreshPile(k: PileKind) {
    if (k === 'wood') {
      const n = Math.min(this.logSlots.length, Math.ceil(this.stock.wood / 5));
      for (let i = 0; i < n; i++) this.logMesh.setMatrixAt(i, this.logSlots[i]);
      this.logMesh.count = n;
      this.logMesh.instanceMatrix.needsUpdate = true;
    } else {
      const im = this.heaps[k]!;
      const slots = this.heapSlots[k]!;
      const n = Math.min(slots.length, Math.ceil(this.stock[k] / 2));
      for (let i = 0; i < n; i++) im.setMatrixAt(i, slots[i]);
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------------ construção progressiva (etapa 5)
  private buildHidden: THREE.Object3D[] | null = null;
  /** Progresso da obra (0..1): o corte sobe da fundação ao telhado; peças sem corte surgem no fim. */
  setBuildProgress(p: number) {
    const base = this.position.y;
    if (p >= 1) {
      this.ruinU.value = 999;
      this.ruinNoiseU.value = 1;
      if (this.buildHidden) for (const o of this.buildHidden) o.visible = true;
      this.buildHidden = null;
      return;
    }
    if (!this.buildHidden) {
      this.buildHidden = [];
      this.group.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m && (o as THREE.Mesh).isMesh && !this.ruinMats.has(m) && o !== this.rubble && o !== this.hitMarks && o.visible) {
          o.visible = false;
          this.buildHidden!.push(o);
        }
      });
      if (this.logMesh) this.logMesh.visible = true;
      // sombras: só o que já foi erguido projeta sombra
      this.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && m.castShadow && this.ruinMats.has(m.material as THREE.Material)) m.customDepthMaterial = this.ruinDepthMaterial();
      });
    }
    this.ruinNoiseU.value = 0.06;
    this.ruinU.value = base - 0.6 + p * 34;
  }
}
