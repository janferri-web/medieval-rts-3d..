import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';

const BASE = import.meta.env.BASE_URL;

/** Variantes de personagens geradas por scripts/characters/build.ts. */
export type CharacterVariant =
  | 'worker_m_a' | 'worker_m_b' | 'worker_f_a' | 'worker_f_b' | 'swordsman' | 'spearman' | 'archer'
  // arco 1: tribo de Tharok e conselheiros (estes só nos retratos e no visualizador)
  | 'barb_warrior_a' | 'barb_warrior_b' | 'barb_worker_m' | 'barb_worker_f' | 'tharok' | 'aldren' | 'valerius'
  // heróis
  | 'kael'
  // exército do reino com malhas realistas
  | 'lanceiro' | 'espadachim';
/** variantes vindas de malhas externas (scripts/characters/importMesh.ts) */
export const IMPORTED = new Set<CharacterVariant>(['kael', 'lanceiro', 'espadachim']);
export const ALL_VARIANTS: CharacterVariant[] = ['worker_m_a', 'worker_m_b', 'worker_f_a', 'worker_f_b', 'swordsman', 'spearman', 'archer', 'barb_warrior_a', 'barb_warrior_b', 'barb_worker_m', 'barb_worker_f', 'tharok', 'kael', 'lanceiro', 'espadachim'];

/** Cores por classe de material: 0 pele, 1 cabelo, 2 roupa primária, 3 roupa secundária, 4 fixo. */
export interface Tints {
  skin: THREE.Color;
  hair: THREE.Color;
  primary: THREE.Color;
  secondary: THREE.Color;
}

interface LoadedVariant {
  scene: THREE.Object3D;
  material: THREE.MeshStandardMaterial;
}

export interface CharacterInstance {
  root: THREE.Object3D;
  bones: Map<string, THREE.Bone>;
  lods: THREE.SkinnedMesh[];
  material: THREE.MeshStandardMaterial;
  setLod(l: number): void;
}

/**
 * Carrega e instancia personagens. Malha, esqueleto e texturas são compartilhados por variante;
 * cada instância tem apenas um material próprio (tinturas individuais) que reutiliza o mesmo programa.
 */
export class CharacterAssets {
  private variants = new Map<CharacterVariant, LoadedVariant>();

  async load(list: CharacterVariant[], anisotropy: number, onProgress?: (p: number) => void) {
    const gl = new GLTFLoader();
    const tl = new THREE.TextureLoader();
    let done = 0;
    await Promise.all(
      list.map(async (v) => {
        const [gltf, alb, orm, nrm] = await Promise.all([
          loadEmbeddedGltf(gl, `${BASE}characters/${v}.gltf.json`),
          tl.loadAsync(`${BASE}characters/${v}_albedo.webp`),
          tl.loadAsync(`${BASE}characters/${v}_orm.webp`),
          tl.loadAsync(`${BASE}characters/${v}_normal.webp`),
        ]);
        for (const t of [alb, orm, nrm]) {
          t.flipY = false;
          t.anisotropy = anisotropy;
          t.needsUpdate = true;
        }
        alb.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshStandardMaterial({
          map: alb,
          normalMap: nrm,
          normalScale: new THREE.Vector2(1, -1),
          roughnessMap: orm,
          metalnessMap: orm,
          roughness: 1,
          metalness: 1,
          // malhas importadas (Meshy) têm micro-frestas entre ilhas: o verso preenche os furos
          side: IMPORTED.has(v) ? THREE.DoubleSide : THREE.FrontSide,
        });
        this.variants.set(v, { scene: gltf.scene, material: mat });
        onProgress?.(++done / list.length);
      }),
    );
  }

  instantiate(v: CharacterVariant, tints: Tints): CharacterInstance {
    const src = this.variants.get(v);
    if (!src) throw new Error('variante não carregada: ' + v);
    const root = SkeletonUtils.clone(src.scene);
    const material = createCharacterMaterial(src.material, tints);
    const bones = new Map<string, THREE.Bone>();
    const lods: THREE.SkinnedMesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        const m = o as THREE.SkinnedMesh;
        m.material = material;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        lods[+m.name.replace(/\D/g, '') || 0] = m;
      }
    });
    lods.forEach((m, i) => (m.visible = i === 0));
    let cur = 0;
    return {
      root,
      bones,
      lods,
      material,
      setLod(l: number) {
        if (l === cur) return;
        lods[cur].visible = false;
        lods[l].visible = true;
        cur = l;
      },
    };
  }
}

/** Material do personagem: PBR + tintura por classe (pele, cabelo, roupas) + sombras de nuvens. */
export function createCharacterMaterial(base: THREE.MeshStandardMaterial, t: Tints): THREE.MeshStandardMaterial {
  const mat = base.clone();
  const tints = { value: [t.skin, t.hair, t.primary, t.secondary, new THREE.Color(1, 1, 1)] };
  patchMaterial(mat, {}, (shader) => {
    shader.uniforms.uTints = tints;
    shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nuniform vec3 uTints[5];');
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
{
  float cls = texture2D(roughnessMap, vRoughnessMapUv).r * 4.0 + 0.5;
  int ci = int(cls);
  vec3 tint = ci == 0 ? uTints[0] : ci == 1 ? uTints[1] : ci == 2 ? uTints[2] : ci == 3 ? uTints[3] : uTints[4];
  diffuseColor.rgb *= tint;
}`,
    );
  });
  mat.customProgramCacheKey = () => 'character-v1';
  return mat;
}

/**
 * Carrega um glTF JSON com buffers embutidos em base64 SEM pedir ao navegador para abrir
 * URLs `data:` (bloqueadas por políticas de segurança em alguns hospedeiros, como artefatos):
 * decodifica o base64 em JavaScript e monta um GLB em memória.
 */
async function loadEmbeddedGltf(loader: GLTFLoader, url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar ${url}: ${res.status}`);
  const json = await res.json();
  const buffers = json.buffers as { uri?: string; byteLength: number }[];
  if (buffers.length !== 1 || !buffers[0].uri?.startsWith('data:')) throw new Error('glTF inesperado: ' + url);
  const b64 = buffers[0].uri.slice(buffers[0].uri.indexOf(',') + 1);
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  delete buffers[0].uri;
  const enc = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = Math.ceil(enc.length / 4) * 4;
  const binLen = Math.ceil(bin.length / 4) * 4;
  const glb = new Uint8Array(12 + 8 + jsonLen + 8 + binLen);
  const dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true);
  dv.setUint32(8, glb.length, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
  glb.fill(0x20, 20, 20 + jsonLen);
  glb.set(enc, 20);
  const o = 20 + jsonLen;
  dv.setUint32(o, binLen, true);
  dv.setUint32(o + 4, 0x004e4942, true); // 'BIN'
  glb.set(bin, o + 8);
  return loader.parseAsync(glb.buffer, url.slice(0, url.lastIndexOf('/') + 1));
}
