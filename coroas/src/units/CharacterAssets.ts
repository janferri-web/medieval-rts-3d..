import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';
import { loadEmbeddedGltf } from './EmbeddedGltf';

const BASE = import.meta.env.BASE_URL;

/** Variantes de personagens geradas por scripts/characters/build.ts. */
export type CharacterVariant =
  | 'pirata_capitao' | 'pirata_saqueador' | 'pirata_veterano'
  | 'worker_m_a' | 'worker_m_b' | 'worker_f_a' | 'worker_f_b' | 'swordsman' | 'spearman' | 'archer'
  // arco 1: tribo de Tharok e conselheiros (estes só nos retratos e no visualizador)
  | 'barb_warrior_a' | 'barb_warrior_b' | 'barb_worker_m' | 'barb_worker_f' | 'tharok' | 'aldren' | 'valerius'
  // heróis
  | 'kael'
  // exército do reino com malhas realistas
  | 'lanceiro' | 'espadachim' | 'arqueiro' | 'barb_guerreiro'
  // cavaleiros com malhas realistas (montados)
  | 'cav_leve' | 'cav_pesada' | 'cav_arqueiro'
  // A Coroa da Serra: rei Branor e os leais vardanos
  | 'branor' | 'leal_a' | 'leal_b'
  // A Coroa Cativa: invasores do reino do falcão (infantaria, marinheira) e prisioneiros (almirante, piloto)
  | 'cc_infantaria' | 'cc_marinheira' | 'cc_almirante' | 'cc_piloto';
/** variantes vindas de malhas externas (scripts/characters/importMesh.ts) */
export const IMPORTED = new Set<CharacterVariant>(['pirata_capitao', 'pirata_saqueador', 'pirata_veterano', 'kael', 'lanceiro', 'espadachim', 'arqueiro', 'barb_guerreiro', 'cav_leve', 'cav_pesada', 'cav_arqueiro', 'branor', 'leal_a', 'leal_b', 'cc_infantaria', 'cc_marinheira', 'cc_almirante', 'cc_piloto']);
export const ALL_VARIANTS: CharacterVariant[] = ['worker_m_a', 'worker_m_b', 'worker_f_a', 'worker_f_b', 'archer', 'kael', 'lanceiro', 'espadachim', 'arqueiro', 'barb_guerreiro', 'cav_leve', 'cav_pesada', 'cav_arqueiro'];

/** Cores por classe de material: 0 pele, 1 cabelo, 2 roupa primária, 3 roupa secundária, 4 fixo. */
export interface Tints {
  pirate?: boolean;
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

  /** variante já carregada (personagens da campanha são carregados sob demanda) */
  has(v: CharacterVariant) {
    return this.variants.has(v);
  }

  instantiate(v: CharacterVariant, tints: Tints): CharacterInstance {
    const src = this.variants.get(v);
    if (!src) throw new Error('variante não carregada: ' + v);
    const root = SkeletonUtils.clone(src.scene);
    const material = v.startsWith("pirata_") ? src.material.clone() : createCharacterMaterial(src.material, tints);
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
  // Leitura (direção visual, bloco A): luz de recorte suave controlada por instância.
  // uRim = cor e força do recorte; uFlow > 0 ativa o brilho ondulado da cópia de água.
  const rim = { value: new THREE.Color(0, 0, 0) };
  const flow = { value: 0 };
  mat.userData.rim = rim;
  mat.userData.flow = flow;
  patchMaterial(mat, {}, (shader) => {
    // Faixas no tecido, em coordenadas de repouso. A estampa acompanha os
    // ossos sem deslizar quando o espadachim corre, vira ou cai.
    if (t.pirate) {
      shader.vertexShader = 'varying float vClothY;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n vClothY = position.y;');
      shader.fragmentShader = 'varying float vClothY;\n' + shader.fragmentShader;
    }
    shader.uniforms.uTints = tints;
    shader.uniforms.uRim = rim;
    shader.uniforms.uFlow = flow;
    shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nuniform vec3 uTints[5];\nuniform vec3 uRim;\nuniform float uFlow;');
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
{
  float facing = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
  float edge = 1. - facing;
  float rimK = edge * edge * (1.2 - .2 * edge);
  if (uFlow > 0.) {
    // cópia de água: reflexos frios correndo pelo corpo e espuma nas bordas
    float wave = .5 + .5 * sin(vViewPosition.y * 7.3 + vViewPosition.x * 4.1 + uFlow * 5.7);
    float foam = smoothstep(.62, .9, edge + .16 * wave);
    totalEmissiveRadiance += uRim * (rimK * (.55 + .7 * wave)) + vec3(.82, .97, 1.) * foam * .55;
  } else totalEmissiveRadiance += uRim * rimK * rimK * 1.6;
}`,
    );
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <color_fragment>',
      `#include <color_fragment>
{
  float cls = texture2D(roughnessMap, vRoughnessMapUv).r * 4.0 + 0.5;
  int ci = int(cls);
  vec3 tint = ci == 0 ? uTints[0] : ci == 1 ? uTints[1] : ci == 2 ? uTints[2] : ci == 3 ? uTints[3] : uTints[4];
  vec3 a=diffuseColor.rgb;
  float cloth=ci==4?smoothstep(.008,.055,a.r-2.45*a.g)*smoothstep(-.009,.015,a.b-.43*a.g):0.;
  diffuseColor.rgb=mix(a*tint,uTints[2]*(.24+3.5*a.r),cloth);
  ${t.pirate ? `
  // A malha importada tem tecido azul-marinho pintado no albedo fixo.
  // Separe-o do couro castanho e deixe a pele e as ferragens intactas.
  float navy = smoothstep(.0005,.003,a.b-a.r) * (1.-smoothstep(.04,.09,a.b));
  float thread = clamp(.24 + dot(a, vec3(4.,7.,6.)),.25,1.1);
  float stripe = smoothstep(.04,.22,sin(vClothY*44.));
  vec3 jersey = mix(vec3(.028,.033,.058),vec3(.84,.75,.56),stripe);
  if (vClothY < -.04) jersey=vec3(.047,.038,.052);
  if (abs(vClothY-.04)<.065 || vClothY>.64) jersey=uTints[3];
  float mask = ci==2 || ci==3 ? 1. : max(navy,cloth);
  if (vClothY > .845 && a.r < .11) {
    mask = 1.;
    jersey = vClothY < .9 ? vec3(.095,.038,.025) : vec3(.94,.027,.035);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, thread*(ci==3 ? uTints[3] : jersey),mask);` : ''}
}`,
    );
  });
  mat.customProgramCacheKey = () => t.pirate ? 'character-pirate' : 'character-v2';
  return mat;
}
