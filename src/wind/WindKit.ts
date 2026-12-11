import * as THREE from 'three';
import { patchMaterial } from '../render/Materials';
import { replaceChunk, globalUniforms } from '../render/GlobalUniforms';

/**
 * Modelos do País do Vento (GLB do dot convertidos por `scripts/pv/build.ts`).
 *
 * Cada modelo é uma geometria por LOD (todas as primitivas juntas) que lê a textura de um texture
 * array pela camada por vértice (`aMat.x`), com cor base, rugosidade e metalicidade por vértice:
 * uma chamada de desenho por modelo/LOD, instanciável. Tecidos balançam ao vento (peso no alfa da
 * cor); os remos da galé giram no sombreador em volta do tolete (`aMat.w` = 10+i bombordo, 20+i estibordo).
 */

export type KitId = 'arch' | 'naval' | 'rp' | 'cc';
interface Range {
  o: number;
  n: number;
}
interface LodDesc {
  v: number | { vc: number; pos: Range; nrm: Range; uv: Range; mat: Range; col: Range };
  i: Range & { w: number; c: number };
}
interface PartDesc {
  name: string;
  pivot: number[] | null;
  lods: LodDesc[];
}
interface ModelDesc {
  file: string;
  kit: KitId;
  bounds: [number[], number[]];
  parts: PartDesc[];
  sockets: { name: string; p: number[]; q: number[] }[];
  oars: { name: string; p: number[] }[];
}

export interface KitPart {
  name: string;
  /** pivô no espaço do modelo (partes móveis); null = estática */
  pivot: THREE.Matrix4 | null;
  /** geometria por LOD (LOD0 primeiro) */
  lods: THREE.BufferGeometry[];
}
export interface KitModel {
  id: string;
  kit: KitId;
  box: THREE.Box3;
  parts: KitPart[];
  sockets: Map<string, { p: THREE.Vector3; yaw: number }>;
  oars: THREE.Vector3[];
  material: THREE.MeshStandardMaterial;
  depth: THREE.MeshDepthMaterial;
}


async function fetchBuf(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`País do Vento: falha ao carregar ${url} (${r.status})`);
  return r.arrayBuffer();
}

/** Faixa vertical JPEG → DataArrayTexture (linha 0 = topo da imagem: convenção UV do glTF). */
async function loadStrip(url: string, res: number, layers: number, aniso: number): Promise<THREE.DataArrayTexture> {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const cv = document.createElement('canvas');
  cv.width = res;
  cv.height = res * layers;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(bmp, 0, 0);
  bmp.close();
  const data = new Uint8Array(c.getImageData(0, 0, res, res * layers).data.buffer);
  const tex = new THREE.DataArrayTexture(data, res, res, layers);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** Ângulo dos remos (bombordo/estibordo): x = varredura (rad), y = elevação (rad). */
export interface OarState {
  sweep: number;
  lift: number;
}

function makeMaterial(tex: THREE.DataArrayTexture, oarPivots: THREE.Vector3[] | null, oar: { value: THREE.Vector2 } | null, side: THREE.Side = THREE.FrontSide, cut: { value: number } | null = null) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side });
  const uTex = { value: tex };
  const oarP = { value: oarPivots ?? [] };
  const vertexMods = (shader: THREE.WebGLProgramParametersWithUniforms, depth: boolean) => {
    shader.uniforms.uPvTex = uTex;
    if (oar) {
      shader.uniforms.uOar = oar;
      shader.uniforms.uOarP = oarP;
    }
    shader.vertexShader = replaceChunk(
      shader.vertexShader,
      '#include <common>',
      `#include <common>
attribute vec4 aMat;
attribute vec4 aCol;
attribute vec2 aUv;
varying vec4 vPvMat;
varying vec3 vPvCol;
varying vec2 vPvUv;
${oar ? 'uniform vec2 uOar;\nuniform vec3 uOarP[20];' : ''}
${cut && depth ? 'varying vec3 vPvW;' : ''}
`,
    );
    if (cut) shader.uniforms.uCut = cut;
    shader.vertexShader = replaceChunk(
      shader.vertexShader,
      '#include <begin_vertex>',
      `#include <begin_vertex>
vPvMat = aMat;
vPvCol = pow(aCol.rgb, vec3(2.2));
${cut && depth ? 'vPvW = (modelMatrix * vec4(position, 1.0)).xyz;' : ''}
vPvUv = aUv;
{
  float kind = floor(aMat.w * 255.0 + 0.5);
  // tecidos: ondulação ao vento crescendo para a ponta livre
  if (kind == 1.0) {
    float sw = aCol.a;
    float ph = uTime * 2.3 + transformed.x * 0.9 + transformed.z * 0.7 - sw * 3.0;
    vec3 swN = ${depth ? 'vec3(0.7, 0.0, 0.7)' : 'objectNormal'};
    transformed += swN * sin(ph) * 0.07 * sw + vec3(0.0, 0.0, sin(ph * 0.7) * 0.05 * sw);
  }
${oar ? `  if (kind >= 10.0 && kind < 30.0) {
    int k = int(kind) - 10;
    float side = k < 10 ? 1.0 : -1.0;
    vec3 p0 = uOarP[k];
    vec3 r = transformed - p0;
    float a = uOar.x * side, b = uOar.y * side;
    // varredura em torno de Y (proa/popa), elevação em torno do eixo longitudinal
    r = vec3(r.x * cos(a) + r.z * sin(a), r.y, -r.x * sin(a) + r.z * cos(a));
    r = vec3(r.x * cos(b) - r.y * sin(b), r.x * sin(b) + r.y * cos(b), r.z);
    transformed = p0 + r;
  }` : ''}
}
`,
    );
  };
  patchMaterial(m, {}, (shader) => {
    vertexMods(shader, false);
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
${cut ? 'uniform float uCut;' : ''}
uniform highp sampler2DArray uPvTex;
varying vec4 vPvMat;
varying vec3 vPvCol;
varying vec2 vPvUv;
`,
    );
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <map_fragment>',
      `{
  ${cut ? 'if (vWorldPosCS.y > uCut) discard;' : ''}
  float layer = floor(vPvMat.x * 255.0 + 0.5);
  vec4 t = texture(uPvTex, vec3(vPvUv, layer));
  diffuseColor.rgb *= t.rgb * vPvCol;
}`,
    );
    shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <roughnessmap_fragment>', 'float roughnessFactor = vPvMat.y;');
    shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <metalnessmap_fragment>', 'float metalnessFactor = vPvMat.z;');
  }, (oar ? 'pv-oar' : 'pv') + (cut ? '-cut' : '') + (side === THREE.DoubleSide ? '-2s' : ''));
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patchMaterial(depth, {}, (shader) => {
    vertexMods(shader, true);
    if (cut) shader.fragmentShader = replaceChunk('varying vec3 vPvW;\nuniform float uCut;\n' + shader.fragmentShader, 'void main() {', 'void main() {\n  if (vPvW.y > uCut) discard;');
  }, (oar ? 'pvd-oar' : 'pvd') + (cut ? '-cut' : ''));
  return { m, depth };
}

export class WindKit {
  readonly models = new Map<string, KitModel>();
  private textures = new Map<KitId, THREE.DataArrayTexture>();
  /** nomes das camadas de textura de cada kit (índice = camada) */
  readonly layers = new Map<KitId, string[]>();
  /** material compartilhado de cada kit (peças procedurais usam o mesmo) */
  readonly shared = new Map<KitId, { m: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial }>();
  /** camadas alternativas (A Coroa Cativa: vela/bandeira da capitânia capturada → índice da camada) */
  readonly alt: Record<string, number> = {};
  /** remos da galé (todas as galés remam juntas) */
  readonly oar = { value: new THREE.Vector2() };

  /** `base`/`kits`: kit do País do Vento (padrão) ou o da campanha A Coroa da Serra (`./rp/`, ['rp']) */
  static async load(aniso: number, onProgress?: (p: number) => void, BASE = './pv/', kits: KitId[] = ['arch', 'naval']): Promise<WindKit> {
    const k = new WindKit();
    const kit = (await (await fetch(BASE + 'kit.json')).json()) as { textures: Record<KitId, { file: string; res: number; layers: number; names: string[]; alt?: Record<string, number> }>; models: Record<string, ModelDesc> };
    for (const id of kits) k.layers.set(id, kit.textures[id].names);
    for (const id of kits) if (kit.textures[id].alt) Object.assign(k.alt, kit.textures[id].alt);
    for (const id of kits) {
      const t = kit.textures[id];
      k.textures.set(id, await loadStrip(BASE + t.file, t.res, t.layers, aniso));
    }
    const shared = k.shared;
    // kit da campanha: velas, bandeiras e lonas são planos de face única no modelo → face dupla
    for (const id of kits) shared.set(id, makeMaterial(k.textures.get(id)!, null, null, id === 'rp' || id === 'cc' ? THREE.DoubleSide : THREE.FrontSide));
    const ids = Object.keys(kit.models);
    let done = 0;
    await Promise.all(
      ids.map(async (id) => {
        const d = kit.models[id];
        const buf = await fetchBuf(BASE + d.file);
        const oars = d.oars.map((o) => new THREE.Vector3(o.p[0], o.p[1], o.p[2]));
        const mats = oars.length ? makeMaterial(k.textures.get(d.kit)!, oars, k.oar) : shared.get(d.kit)!;
        const model: KitModel = {
          id,
          kit: d.kit,
          box: new THREE.Box3(new THREE.Vector3(...d.bounds[0]), new THREE.Vector3(...d.bounds[1])),
          parts: d.parts.map((p) => k.part(buf, p)),
          sockets: new Map(),
          oars,
          material: mats.m,
          depth: mats.depth,
        };
        for (const s of d.sockets) {
          const q = new THREE.Quaternion(s.q[0], s.q[1], s.q[2], s.q[3]);
          const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
          model.sockets.set(s.name, { p: new THREE.Vector3(s.p[0], s.p[1], s.p[2]), yaw: Math.atan2(f.x, f.z) });
        }
        k.models.set(id, model);
        onProgress?.(++done / ids.length);
      }),
    );
    return k;
  }

  private part(buf: ArrayBuffer, p: PartDesc): KitPart {
    let base: THREE.BufferGeometry | null = null;
    const geos: THREE.BufferGeometry[] = [];
    const vsets: THREE.BufferGeometry[] = [];
    for (const l of p.lods) {
      let g: THREE.BufferGeometry;
      if (typeof l.v === 'number') {
        // índices novos sobre um conjunto de vértices anterior
        const src = vsets[l.v];
        g = new THREE.BufferGeometry();
        for (const name of Object.keys(src.attributes)) g.setAttribute(name, src.getAttribute(name));
      } else {
        const v = l.v;
        g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, v.pos.o, v.vc * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, v.nrm.o, v.vc * 4), 4, true));
        g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(buf, v.uv.o, v.vc * 2), 2));
        g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(buf, v.mat.o, v.vc * 4), 4, true));
        g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(buf, v.col.o, v.vc * 4), 4, true));
        vsets.push(g);
      }
      const idx = l.i.w === 2 ? new Uint16Array(buf, l.i.o, l.i.c) : new Uint32Array(buf, l.i.o, l.i.c);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      geos.push(g);
      base ??= g;
    }
    return { name: p.name, pivot: p.pivot ? new THREE.Matrix4().fromArray(p.pivot) : null, lods: geos };
  }

  /** índice da camada de textura pelo nome (ex.: 't_stone') */
  layer(kit: KitId, name: string): number {
    const i = this.layers.get(kit)!.indexOf(name);
    if (i < 0) throw new Error('País do Vento: camada inexistente ' + name);
    return i;
  }

  get(id: string): KitModel {
    const m = this.models.get(id);
    if (!m) throw new Error('País do Vento: modelo inexistente ' + id);
    return m;
  }

  /** Malha individual (navios, folhas do portão): partes como filhas, cada uma com LOD0. */
  mesh(id: string, lod = 0): THREE.Group {
    const m = this.get(id);
    const g = new THREE.Group();
    g.name = 'pv.' + id;
    for (const p of m.parts) {
      const mesh = new THREE.Mesh(p.lods[Math.min(lod, p.lods.length - 1)], m.material);
      mesh.customDepthMaterial = m.depth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = p.name;
      if (p.pivot) {
        const piv = new THREE.Group();
        piv.name = 'pivot.' + p.name;
        p.pivot.decompose(piv.position, piv.quaternion, piv.scale);
        piv.add(mesh);
        g.add(piv);
      } else g.add(mesh);
    }
    return g;
  }

  /**
   * Malha de um modelo com material próprio de obra: nada acima da altura de mundo `cut.value` é
   * desenhado (nem projeta sombra) — construção revelada de baixo para cima.
   */
  cutMesh(id: string, cut: { value: number }, scale = 1): THREE.Group {
    const m = this.get(id);
    const mats = makeMaterial(this.texOf(m.kit), null, null, m.kit === 'rp' || m.kit === 'cc' ? THREE.DoubleSide : THREE.FrontSide, cut);
    const g = this.mesh(id);
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = mats.m;
      mesh.customDepthMaterial = mats.depth;
    });
    g.scale.setScalar(scale);
    return g;
  }
  private texOf(kit: KitId) {
    return this.textures.get(kit)!;
  }

  /** atualiza o ciclo dos remos (fase em rad) */
  row(phase: number, strength: number) {
    this.oar.value.set(Math.sin(phase) * 0.42 * strength, (Math.cos(phase) * 0.5 + 0.5) * 0.12 * strength - 0.04);
  }
  get uTime() {
    return globalUniforms.uTime;
  }
}
