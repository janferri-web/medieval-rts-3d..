import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { ScalarGrid } from '../world/Grid';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { MAP } from '../world/MapConfig';
import { globalUniforms, replaceChunk } from './GlobalUniforms';
import { patchMaterial } from './Materials';

/**
 * Lago: material PBR transparente com cor por profundidade (absorção), ondulações por
 * normal maps animados, reflexo do céu via IBL + reflexo planar opcional, espuma suave na margem.
 */
export class Water {
  readonly mesh: THREE.Mesh;
  private reflectionRT: THREE.WebGLRenderTarget | null = null;
  private mirrorCam = new THREE.PerspectiveCamera();
  private textureMatrix = new THREE.Matrix4();
  private uniforms: Record<string, THREE.IUniform>;

  private level: number;

  /**
   * `opts` permite reutilizar o mesmo material em outros lagos (ex.: lago andino), com seu
   * próprio campo de distância à margem e nível. O reflexo planar fica só no lago principal.
   */
  constructor(world: WorldMap, tex: GameTextures, private q: QualitySettings, opts?: { dist: ScalarGrid; level: number; name: string }) {
    const level = (this.level = opts?.level ?? MAP.waterLevel);
    // área do lago (com margem) a partir da distância à margem
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    const g = opts?.dist ?? world.lakeDistance;
    for (let iz = 0; iz < g.sizeZ; iz++)
      for (let ix = 0; ix < g.sizeX; ix++)
        if (g.data[iz * g.sizeX + ix] < 0.5) {
          const x = g.coordX(ix), z = g.coordZ(iz);
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
        }
    minX -= 6; maxX += 6; minZ -= 6; maxZ += 6;
    const W = Math.ceil(maxX - minX);
    const D = Math.ceil(maxZ - minZ);
    // textura de profundidade (R: profundidade/8m, G: distância da margem)
    const res = 2;
    const tw = W * res, th = D * res;
    const data = new Uint8Array(tw * th * 4);
    for (let j = 0; j < th; j++)
      for (let i = 0; i < tw; i++) {
        const x = minX + (i + 0.5) / res;
        const z = minZ + (j + 0.5) / res;
        const depth = level - world.heightAt(x, z);
        const k = (j * tw + i) * 4;
        data[k] = Math.max(0, Math.min(255, Math.round((depth / 8) * 255)));
        data[k + 1] = Math.max(0, Math.min(255, Math.round((-g.sample(x, z) / 30) * 255)));
        data[k + 3] = 255;
      }
    const depthTex = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat);
    depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter;
    depthTex.needsUpdate = true;

    this.uniforms = {
      uDepthTex: { value: depthTex },
      uBoxMin: { value: new THREE.Vector2(minX, minZ) },
      uBoxSize: { value: new THREE.Vector2(W, D) },
      uWaterNormal: { value: tex.waterNormal },
      uReflTex: { value: null },
      uTexMatrix: { value: this.textureMatrix },
    };

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0,
      transparent: true,
      depthWrite: false,
    });
    const useRefl = q.waterReflection && !opts;
    patchMaterial(mat, {}, (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      if (useRefl) shader.defines = { ...(shader.defines ?? {}), USE_PLANAR_REFL: '' };
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <common>',
        `#include <common>
uniform mat4 uTexMatrix;
varying vec4 vReflUv;`,
      );
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <fog_vertex>',
        `#include <fog_vertex>
vReflUv = uTexMatrix * vec4(vWorldPosCS, 1.0);`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>
uniform sampler2D uDepthTex;
uniform vec2 uBoxMin; uniform vec2 uBoxSize;
uniform sampler2D uWaterNormal;
uniform sampler2D uReflTex;
varying vec4 vReflUv;
vec3 wN; float wDepth;`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <map_fragment>',
        `{
  vec3 wp = vWorldPosCS;
  vec4 dd = texture2D(uDepthTex, (wp.xz - uBoxMin) / uBoxSize);
  wDepth = dd.r * 8.0;
  float t = uTime;
  vec2 uv1 = wp.xz / 7.0 + vec2(t * 0.021, t * 0.012);
  vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * wp.xz / 19.0 - vec2(t * 0.011, -t * 0.017);
  vec2 uv3 = wp.xz / 2.3 + vec2(-t * 0.035, t * 0.028);
  vec3 n1 = texture2D(uWaterNormal, uv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uWaterNormal, uv2).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(uWaterNormal, uv3).xyz * 2.0 - 1.0;
  vec2 nxy = n1.xy * 0.5 + n2.xy * 0.6 + n3.xy * 0.22;
  // rajadas de vento: áreas mais crespas e mais calmas
  float gust = texture2D(uNoise, wp.xz / 90.0 + vec2(t * 0.006, t * 0.003)).g;
  float calm = mix(0.35, 1.15, smoothstep(0.3, 0.75, gust)) * mix(0.35, 1.0, smoothstep(0.0, 1.5, wDepth));
  float distK = 1.0 / (1.0 + length(vViewPosition) * 0.008);
  nxy *= 0.32 * calm * mix(0.55, 1.0, distK);
  wN = normalize(vec3(nxy.x, 1.0, nxy.y));
  // absorção: raso verde-azulado translúcido, fundo azul-esverdeado escuro
  vec3 shallow = vec3(0.13, 0.26, 0.22);
  vec3 mid = vec3(0.035, 0.11, 0.11);
  vec3 deep = vec3(0.012, 0.045, 0.06);
  vec3 col = mix(shallow, mid, smoothstep(0.0, 1.8, wDepth));
  col = mix(col, deep, smoothstep(1.5, 6.0, wDepth));
  float alpha = mix(0.18, 0.93, 1.0 - exp(-wDepth * 0.9));
  alpha *= smoothstep(0.0, 0.08, wDepth);
  // espuma fina junto à margem
  float fn = texture2D(uNoise, wp.xz / 3.0 + vec2(t * 0.02, -t * 0.015)).a;
  float foam = (1.0 - smoothstep(0.02, 0.28, wDepth)) * smoothstep(0.45, 0.75, fn) * smoothstep(0.0, 0.04, wDepth);
  col = mix(col, vec3(0.75, 0.78, 0.76), foam * 0.55);
  alpha = max(alpha, foam * 0.6);
  diffuseColor = vec4(col, alpha);
}`,
      );
      shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);');
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
#ifdef USE_PLANAR_REFL
{
  vec4 ruv = vReflUv;
  ruv.xy += wN.xz * 0.9 * ruv.w;
  vec3 refl = texture2DProj(uReflTex, ruv).rgb;
  radiance = mix(radiance, refl, 0.85);
}
#endif`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        `// fresnel aumenta a opacidade em ângulos rasantes
{
  float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
  diffuseColor.a = clamp(diffuseColor.a + fres * 0.6, 0.0, 1.0);
}
#include <opaque_fragment>`,
      );
    });
    // garante o recompilar se mudar o modo de reflexo
    const baseKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => baseKey.call(mat) + (useRefl ? '-refl' : '');

    const geo = new THREE.PlaneGeometry(W, D, 1, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(minX + W / 2, level, minZ + D / 2);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 10;
    this.mesh.name = opts?.name ?? 'water';
    void globalUniforms;

    if (useRefl) {
      this.reflectionRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
    }
  }

  setSize(w: number, h: number) {
    if (this.reflectionRT) this.reflectionRT.setSize(Math.max(1, Math.round(w * this.q.reflectionScale)), Math.max(1, Math.round(h * this.q.reflectionScale)));
  }

  /** Renderiza o reflexo planar (perfil alto). `hide` são objetos omitidos do reflexo. */
  renderReflection(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    const rt = this.reflectionRT;
    if (!rt) return;
    const y = this.level;
    const mc = this.mirrorCam;
    mc.copy(camera, false);
    // espelha a posição/orientação em relação ao plano y = nível da água
    const reflect = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1);
    mc.matrixWorld.multiplyMatrices(reflect, camera.matrixWorld);
    // corrige a lateralidade (reflexo inverte o eixo)
    mc.matrixWorld.multiply(new THREE.Matrix4().makeScale(1, -1, 1));
    mc.matrixWorld.decompose(mc.position, mc.quaternion, mc.scale);
    mc.updateMatrixWorld(true);
    mc.projectionMatrix.copy(camera.projectionMatrix);
    // plano de corte oblíquo (Lengyel) para descartar o que está abaixo da água
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.05);
    plane.applyMatrix4(mc.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = mc.projectionMatrix;
    const qv = new THREE.Vector4(
      (Math.sign(cp.x) + pm.elements[8]) / pm.elements[0],
      (Math.sign(cp.y) + pm.elements[9]) / pm.elements[5],
      -1,
      (1 + pm.elements[10]) / pm.elements[14],
    );
    cp.multiplyScalar(2 / cp.dot(qv));
    pm.elements[2] = cp.x;
    pm.elements[6] = cp.y;
    pm.elements[10] = cp.z + 1;
    pm.elements[14] = cp.w;
    mc.projectionMatrixInverse.copy(pm).invert();

    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.textureMatrix.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    this.mesh.visible = false;
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, mc);
    renderer.setRenderTarget(prevRT);
    this.mesh.visible = true;
    hide.forEach((o, i) => (o.visible = vis[i]));
    this.uniforms.uReflTex.value = rt.texture;
  }
}
