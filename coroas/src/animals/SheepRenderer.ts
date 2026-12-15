import * as THREE from 'three';
import { buildSheepMesh, bakeSheep, Baked } from './SheepModel';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';

/** Estado visual de uma ovelha a cada quadro. */
export interface SheepVisual {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  scale: number;
  clipA: string;
  timeA: number; // s
  clipB: string;
  timeB: number;
  mixB: number; // 0 = só A
  wool: number; // 0..1 (espessura da lã)
  tint: THREE.Color;
  darkFace: number;
}

const VS_HEAD = `
attribute float aVid;
attribute float aWool;
attribute float aFace;
attribute vec4 iA;
attribute vec4 iB;
attribute float iFace;
varying vec3 vObjP;
varying float vWoolM;
uniform highp sampler2D uVatP;
uniform highp sampler2D uVatN;
vec3 vatP(float start, float frames, float t) {
  float f0 = mod(floor(t), frames), f1 = mod(f0 + 1.0, frames);
  vec3 a = texelFetch(uVatP, ivec2(int(aVid), int(start + f0)), 0).xyz;
  vec3 b = texelFetch(uVatP, ivec2(int(aVid), int(start + f1)), 0).xyz;
  return mix(a, b, fract(t));
}
vec3 vatN(float start, float frames, float t) {
  float f0 = mod(floor(t), frames);
  return texelFetch(uVatN, ivec2(int(aVid), int(start + f0)), 0).xyz;
}
`;
const VS_NORMAL = `
vec3 objectNormal = normalize(mix(vatN(iA.x, iA.y, iA.z), vatN(iB.x, iB.y, iB.z), iA.w));
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif
`;
const VS_POS = `
vec3 transformed = mix(vatP(iA.x, iA.y, iA.z), vatP(iB.x, iB.y, iB.z), iA.w);
// lã: espessura por instância (tosquiada = fina); só nas partes lanosas
transformed += objectNormal * (iB.w - 0.5) * 0.06 * aWool;
vObjP = transformed;
vWoolM = aWool;
`;

const noise = new THREE.DataTexture(Uint8Array.from({length:64*64*4},(_,i)=>Math.floor(128+127*Math.sin(i*789.613+Math.cos(i)*627))),64,64)
noise.wrapS=noise.wrapT=THREE.RepeatWrapping
noise.needsUpdate=true
function patchVat(mat: THREE.Material, baked: Baked, key: string, depth: boolean) {
  const u = { uVatP: { value: baked.posTex }, uVatN: { value: baked.nrmTex } };
  patchMaterial(
    mat,
    {},
    (shader) => {
      Object.assign(shader.uniforms, u,{uNoise:{value:noise}});shader.fragmentShader="uniform sampler2D uNoise;\n"+shader.fragmentShader;
      shader.vertexShader = replaceChunk(shader.vertexShader, '#include <common>', '#include <common>\n' + VS_HEAD);
      if (!depth) {
        shader.vertexShader = replaceChunk(shader.vertexShader, '#include <beginnormal_vertex>', VS_NORMAL);
        shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vObjP;\nvarying float vWoolM;');
        // lã: cachos finos na cor e na normal (amostrados no espaço do objeto)
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float wn = texture2D(uNoise, vObjP.xz * 3.1 + vObjP.y * 1.7).r * 0.6 + texture2D(uNoise, vObjP.zy * 7.3 + vObjP.x * 2.1).g * 0.4;
  diffuseColor.rgb *= mix(1.0, 0.72 + 0.48 * wn, vWoolM);
}`,
        );
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  vec2 g = vec2(texture2D(uNoise, vObjP.xz * 4.0 + vObjP.y * 2.3).r, texture2D(uNoise, vObjP.zy * 4.0 + vObjP.x * 2.3).g) - 0.5;
  vec3 t1 = normalize(cross(normal, vec3(0.0, 1.0, 0.1)));
  vec3 t2 = cross(normal, t1);
  normal = normalize(normal + (t1 * g.x + t2 * g.y) * 1.1 * vWoolM);
}`,
        );
        shader.vertexShader = replaceChunk(shader.vertexShader, '#include <begin_vertex>', VS_POS);
        // cor: lã tingida por instância, cara/patas escuras em algumas raças
        shader.vertexShader = replaceChunk(
          shader.vertexShader,
          '#include <color_vertex>',
          `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  vColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, aWool);
#endif
  vColor.xyz = mix(vColor.xyz, vec3(0.12, 0.1, 0.09), aFace * iFace);`,
        );
      } else {
        shader.vertexShader = replaceChunk(shader.vertexShader, '#include <begin_vertex>', VS_NORMAL + VS_POS);
      }
    },
    key,
  );
}

/**
 * Renderiza todas as ovelhas com malhas instanciadas por LOD (perto: ~3k vértices; longe: ~1k),
 * animação lida da textura VAT e mistura entre dois clipes por instância.
 */
export class SheepRenderer {
  readonly group = new THREE.Group();
  private lods: { mesh: THREE.InstancedMesh; baked: Baked; iA: THREE.InstancedBufferAttribute; iB: THREE.InstancedBufferAttribute; iFace: THREE.InstancedBufferAttribute }[] = [];
  readonly clips: Baked['clips'];
  private cap = 160;

  constructor() {
    this.group.name = 'ovelhas';
    for (const lod of [0, 1] as const) {
      const geo = buildSheepMesh(lod);
      const baked = bakeSheep(geo);
      const iA = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4);
      const iB = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4);
      const iFace = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1);
      for (const a of [iA, iB, iFace]) a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iA', iA);
      geo.setAttribute('iB', iB);
      geo.setAttribute('iFace', iFace);
      // limites para culling por instância desligado: a malha cobre o rebanho todo
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
      patchVat(mat, baked, `vat-sheep-${lod}`, false);
      const dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      patchVat(dmat, baked, `vat-sheep-d-${lod}`, true);
      const mesh = new THREE.InstancedMesh(geo, mat, this.cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3);
      mesh.customDepthMaterial = dmat;
      mesh.castShadow = lod === 0;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.name = `ovelhas.lod${lod}`;
      this.group.add(mesh);
      this.lods.push({ mesh, baked, iA, iB, iFace });
    }
    this.clips = this.lods[0].baked.clips;
  }

  clipSpeed(name: string) {
    return this.clips[name]?.speed ?? 0;
  }
  clipDur(name: string) {
    return this.clips[name]?.dur ?? 1;
  }

  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  /** Envia o estado de todas as ovelhas (culling por frustum e distância; LOD por distância). */
  update(list: SheepVisual[], camera: THREE.Camera) {
    const cam = camera as THREE.PerspectiveCamera;
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const sph = new THREE.Sphere(new THREE.Vector3(), 1.2);
    const n = [0, 0];
    for (const v of list) {
      sph.center.set(v.x, v.y + 0.6, v.z);
      if (!fr.intersectsSphere(sph)) continue;
      const d = sph.center.distanceTo(cam.position);
      if (d > 280) continue;
      const li = d < 48 ? 0 : 1;
      const L = this.lods[li];
      const k = n[li]++;
      if (k >= this.cap) continue;
      this.e.set(v.pitch, v.yaw, v.roll, 'YXZ');
      this.m.compose(this.p.set(v.x, v.y, v.z), this.q.setFromEuler(this.e), this.s.set(v.scale, v.scale, v.scale));
      L.mesh.setMatrixAt(k, this.m);
      L.mesh.setColorAt(k, v.tint);
      const a = L.baked.clips[v.clipA], b = L.baked.clips[v.clipB] ?? a;
      L.iA.setXYZW(k, a.start, a.frames, (v.timeA / a.dur) * a.frames, v.mixB);
      L.iB.setXYZW(k, b.start, b.frames, (v.timeB / b.dur) * b.frames, v.wool);
      L.iFace.setX(k, v.darkFace);
    }
    this.lods.forEach((L, i) => {
      L.mesh.count = Math.min(this.cap, n[i]);
      L.mesh.visible = n[i] > 0;
      L.mesh.instanceMatrix.needsUpdate = true;
      if (L.mesh.instanceColor) L.mesh.instanceColor.needsUpdate = true;
      L.iA.needsUpdate = L.iB.needsUpdate = L.iFace.needsUpdate = true;
    });
  }
}
