import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { ScalarGrid } from '../world/Grid';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { MAP } from '../world/MapConfig';
import { globalUniforms, replaceChunk } from './GlobalUniforms';
import { patchMaterial } from './Materials';

/** Opções para reutilizar o material em outras águas (lago andino, rio e fervedouro das Areias). */
export interface WaterOpts {
  name: string;
  /** campo de distância à margem (lagos) */
  dist?: ScalarGrid;
  /** nível plano (lagos, poço do fervedouro) */
  level?: number;
  /** retângulo coberto (águas sem campo de distância) */
  box?: { x0: number; x1: number; z0: number; z1: number };
  /**
   * Malha própria em coordenadas do mundo (rio: fita que acompanha o nível do leito). Atributo
   * `aFlow` (x, z = velocidade da corrente em m/s; w = espuma de corredeira). A profundidade vem do
   * nível d'água local (`WorldMap.waterLevel`).
   */
  geometry?: THREE.BufferGeometry;
  /** nível da superfície em (x, z) para a textura de profundidade (malha própria) */
  levelAt?: (x: number, z: number) => number;
  /** água cristalina (rios de areia do Jalapão): fundo visível, menos absorção */
  clear?: boolean;
  /** água principal com reflexo planar próprio (Reino do Falcão: o mar é a única água) */
  main?: boolean;
  /** maré: profundidade codificada com folga negativa e nível ajustável (`setTide`) */
  tide?: boolean;
  /** rio: espuma (0..1) em volta das pedras que afloram e na esteira rio abaixo (canal G da textura) */
  foam?: (x: number, z: number) => number;
  /** pixels por metro da textura de profundidade (padrão 2) */
  res?: number;
  /** retângulo da malha quando maior que o da textura (mar aberto até o horizonte; fora da
   * textura vale a borda dela — água funda) */
  extent?: { x0: number; x1: number; z0: number; z1: number };
  /** só as células com x ≤ este valor entram no contorno (lago principal sem o mar) */
  maxX?: number;
  /** usa o reflexo planar de outra água no mesmo nível (mar aberto continuando o lago) */
  reflectWith?: Water;
}

/**
 * Lago: material PBR transparente com cor por profundidade (absorção), ondulações por
 * normal maps animados, reflexo do céu via IBL + reflexo planar opcional, espuma suave na margem.
 * O mesmo material serve ao rio e aos córregos (corrente por mapa de fluxo, espuma da corredeira).
 */
export class Water {
  readonly mesh: THREE.Mesh;
  private reflectionRT: THREE.WebGLRenderTarget | null = null;
  private mirrorCam = new THREE.PerspectiveCamera();
  private textureMatrix = new THREE.Matrix4();
  private uniforms: Record<string, THREE.IUniform>;
  /** águas que usam este reflexo (escondidas enquanto ele é desenhado) */
  readonly linked: Water[] = [];

  private level: number;

  /**
   * `opts` permite reutilizar o mesmo material em outros lagos (ex.: lago andino), com seu
   * próprio campo de distância à margem e nível. O reflexo planar fica só no lago principal.
   */
  constructor(world: WorldMap, tex: GameTextures, private q: QualitySettings, opts?: WaterOpts) {
    const level = (this.level = opts?.level ?? MAP.waterLevel);
    // área do lago (com margem) a partir da distância à margem
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    const g = opts?.dist ?? (opts?.box ? null : world.lakeDistance);
    const scanMaxX = opts?.maxX ?? (opts ? Infinity : MAP.legacyX1);
    if (g && !opts?.box) {
      for (let iz = 0; iz < g.sizeZ; iz++)
        for (let ix = 0; ix < g.sizeX; ix++)
          if (g.data[iz * g.sizeX + ix] < 0.5) {
            const x = g.coordX(ix), z = g.coordZ(iz);
            if (x > scanMaxX) continue;
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
          }
    } else {
      const bx = opts!.box!;
      minX = bx.x0; maxX = bx.x1; minZ = bx.z0; maxZ = bx.z1;
    }
    minX -= 6; maxX += 6; minZ -= 6; maxZ += 6;
    // nível local (rio com declive) ou plano
    const levelAt = opts?.levelAt ?? (opts?.geometry ? (x: number, z: number) => world.waterLevel.sample(x, z) : () => level);
    const W = Math.ceil(maxX - minX);
    const D = Math.ceil(maxZ - minZ);
    // textura de profundidade (R: profundidade/8m, G: distância da margem)
    const res = opts?.res ?? 2;
    const tw = W * res, th = D * res;
    const data = new Uint8Array(tw * th * 4);
    for (let j = 0; j < th; j++)
      for (let i = 0; i < tw; i++) {
        const x = minX + (i + 0.5) / res;
        const z = minZ + (j + 0.5) / res;
        const depth = levelAt(x, z) - world.heightAt(x, z);
        const k = (j * tw + i) * 4;
        // com maré: R = (profundidade + 2) / 10 (terra até 2 m acima do nível médio ainda conta)
        data[k] = Math.max(0, Math.min(255, Math.round((opts?.tide ? (depth + 2) / 10 : depth / 8) * 255)));
        data[k + 1] = g ? Math.max(0, Math.min(255, Math.round((-g.sample(x, z) / 30) * 255))) : opts?.foam ? Math.round(Math.min(1, opts.foam(x, z)) * 255) : 0;
        data[k + 3] = 255;
      }
    const depthTex = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat);
    depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter;
    depthTex.needsUpdate = true;

    this.uniforms = {
      uDepthTex: { value: depthTex },
      uTide: { value: 0 },
      uBoxMin: { value: new THREE.Vector2(minX, minZ) },
      uBoxSize: { value: new THREE.Vector2(W, D) },
      uWaterNormal: { value: tex.waterNormal },
      uReflTex: opts?.reflectWith ? opts.reflectWith.uniforms.uReflTex : { value: null },
      uTexMatrix: opts?.reflectWith ? opts.reflectWith.uniforms.uTexMatrix : { value: this.textureMatrix },
    };

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0,
      transparent: true,
      depthWrite: false,
    });
    const useRefl = q.waterReflection && (!opts || !!opts.reflectWith || !!opts.main);
    opts?.reflectWith?.linked.push(this);
    patchMaterial(mat, {}, (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      if (useRefl) shader.defines = { ...(shader.defines ?? {}), USE_PLANAR_REFL: '' };
      if (opts?.geometry) shader.defines = { ...(shader.defines ?? {}), WATER_FLOW: '' };
      if (opts?.clear) shader.defines = { ...(shader.defines ?? {}), WATER_CLEAR: '' };
      if (opts?.tide) shader.defines = { ...(shader.defines ?? {}), WATER_TIDE: '' };
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <common>',
        `#include <common>
uniform mat4 uTexMatrix;
varying vec4 vReflUv;
#ifdef WATER_FLOW
attribute vec3 aFlow;
varying vec3 vFlow;
#endif`,
      );
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <fog_vertex>',
        `#include <fog_vertex>
vReflUv = uTexMatrix * vec4(vWorldPosCS, 1.0);
#ifdef WATER_FLOW
vFlow = aFlow;
#endif`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>
uniform sampler2D uDepthTex;
uniform float uTide;
uniform vec2 uBoxMin; uniform vec2 uBoxSize;
uniform sampler2D uWaterNormal;
uniform sampler2D uReflTex;
varying vec4 vReflUv;
#ifdef WATER_FLOW
varying vec3 vFlow;
#endif
vec3 wN; float wDepth;`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <map_fragment>',
        `{
  vec3 wp = vWorldPosCS;
  vec4 dd = texture2D(uDepthTex, (wp.xz - uBoxMin) / uBoxSize);
#ifdef WATER_TIDE
  wDepth = max(0.0, dd.r * 10.0 - 2.0 + uTide);
#else
  wDepth = dd.r * 8.0;
#endif
  float t = uTime;
#ifdef WATER_FLOW
  // corrente: mapa de fluxo com duas fases defasadas (a textura escorre rio abaixo sem esticar)
  vec2 fl = vFlow.xy;
  float spd = length(fl);
  float ph0 = fract(t * 0.22), ph1 = fract(t * 0.22 + 0.5);
  float fw = abs(1.0 - 2.0 * ph0);
  vec2 off0 = fl * ph0 * 4.5, off1 = fl * ph1 * 4.5;
  vec2 bA = wp.xz / 3.4, bB = mat2(0.8, -0.6, 0.6, 0.8) * wp.xz / 1.6;
  vec3 n1 = mix(texture2D(uWaterNormal, bA - off0 / 3.4).xyz, texture2D(uWaterNormal, bA - off1 / 3.4 + 0.37).xyz, 1.0 - fw) * 2.0 - 1.0;
  vec3 n2 = mix(texture2D(uWaterNormal, bB - off0 / 1.6).xyz, texture2D(uWaterNormal, bB - off1 / 1.6 + 0.61).xyz, 1.0 - fw) * 2.0 - 1.0;
  vec3 n3 = texture2D(uWaterNormal, wp.xz / 9.0 + vec2(t * 0.01, -t * 0.008)).xyz * 2.0 - 1.0;
  vec2 nxy = (n1.xy * 0.6 + n2.xy * 0.35) * mix(0.7, 1.25, smoothstep(0.4, 2.0, spd)) + n3.xy * 0.2;
#else
  vec2 uv1 = wp.xz / 7.0 + vec2(t * 0.021, t * 0.012);
  vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * wp.xz / 19.0 - vec2(t * 0.011, -t * 0.017);
  vec2 uv3 = wp.xz / 2.3 + vec2(-t * 0.035, t * 0.028);
  vec3 n1 = texture2D(uWaterNormal, uv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uWaterNormal, uv2).xyz * 2.0 - 1.0;
  vec3 n3 = texture2D(uWaterNormal, uv3).xyz * 2.0 - 1.0;
  vec2 nxy = n1.xy * 0.5 + n2.xy * 0.6 + n3.xy * 0.22;
#endif
  // rajadas de vento: áreas mais crespas e mais calmas
  float gust = texture2D(uNoise, wp.xz / 90.0 + vec2(t * 0.006, t * 0.003)).g;
  float calm = mix(0.35, 1.15, smoothstep(0.3, 0.75, gust)) * mix(0.35, 1.0, smoothstep(0.0, 1.5, wDepth));
  float distK = 1.0 / (1.0 + length(vViewPosition) * 0.008);
  nxy *= 0.32 * calm * mix(0.55, 1.0, distK);
#ifdef WATER_FLOW
  // poços: espelho quase parado (o céu e as margens refletem); degraus e corredeira: crespa
  nxy *= mix(0.22, 0.7, smoothstep(0.35, 1.6, spd));
  // água crespa em volta das pedras e na esteira
  nxy *= 1.0 + dd.g * 2.2;
#endif
  wN = normalize(vec3(nxy.x, 1.0, nxy.y));
  // absorção: raso verde-azulado translúcido, fundo azul-esverdeado escuro
#ifdef WATER_CLEAR
  // água cristalina sobre areia: o fundo aparece; verde-azulado só nas partes fundas
  // rio de areia do Jalapão: transparente no raso (o fundo claro aparece), verde-esmeralda no
  // meio, chá-escuro (taninos das veredas) no fundo
  // rio de lajedo do cerrado (Rio dos Couros): água limpa tingida pelos taninos das veredas —
  // dourada sobre a laje rasa, âmbar no meio, chá-escuro quase preto nos poços
  vec3 shallow = vec3(0.62, 0.38, 0.12);
  vec3 mid = vec3(0.15, 0.055, 0.018);
  vec3 deep = vec3(0.025, 0.011, 0.006);
  vec3 col = mix(shallow, mid, smoothstep(0.1, 0.9, wDepth));
  col = mix(col, deep, smoothstep(0.7, 2.2, wDepth));
  float alpha = mix(0.03, 0.96, 1.0 - exp(-wDepth * 1.35));
  // cáusticas no fundo raso: rede de luz que dança com a superfície (só onde a luz chega ao fundo)
  {
    vec2 cu = wp.xz * 0.62;
    float ca = texture2D(uNoise, cu + vec2(t * 0.045, t * 0.03)).a;
    float cb = texture2D(uNoise, cu * 1.31 + vec2(-t * 0.035, t * 0.05) + 0.41).a;
    float caus = pow(1.0 - abs(ca - cb), 9.0);
    // água tingida: a luz só chega ao fundo na lâmina rasa
    float ck = smoothstep(0.03, 0.1, wDepth) * (1.0 - smoothstep(0.22, 0.55, wDepth)) * distK;
    col += vec3(0.95, 0.8, 0.5) * caus * ck * 0.3;
    alpha = max(alpha, caus * ck * 0.12);
  }
#else
  vec3 shallow = vec3(0.13, 0.26, 0.22);
  vec3 mid = vec3(0.035, 0.11, 0.11);
  vec3 deep = vec3(0.012, 0.045, 0.06);
  vec3 col = mix(shallow, mid, smoothstep(0.0, 1.8, wDepth));
  col = mix(col, deep, smoothstep(1.5, 6.0, wDepth));
  float alpha = mix(0.18, 0.93, 1.0 - exp(-wDepth * 0.9));
#endif
  alpha *= smoothstep(0.0, 0.08, wDepth);
  // espuma fina junto à margem
  float fn = texture2D(uNoise, wp.xz / 3.0 + vec2(t * 0.02, -t * 0.015)).a;
  float foam = (1.0 - smoothstep(0.02, 0.28, wDepth)) * smoothstep(0.45, 0.75, fn) * smoothstep(0.0, 0.04, wDepth);
#ifdef WATER_FLOW
  // rio: a lâmina fina sobre a laje da corredeira não vira um lençol branco
  foam *= (1.0 - smoothstep(0.1, 0.5, vFlow.z));
#endif
  col = mix(col, vec3(0.75, 0.78, 0.76), foam * 0.55);
  alpha = max(alpha, foam * 0.6);
#ifdef WATER_FLOW
  // corredeira: espuma branca em faixas que descem com a corrente, atrás das pedras
  if (vFlow.z > 0.01) {
    vec2 fd = spd > 0.01 ? fl / spd : vec2(1.0, 0.0);
    vec2 fp = vec2(dot(wp.xz, fd), dot(wp.xz, vec2(-fd.y, fd.x)));
    fp.x -= t * (0.6 + spd);
    float s1 = texture2D(uNoise, vec2(fp.x / 3.6, fp.y / 0.9)).a;
    float s2 = texture2D(uNoise, vec2(fp.x / 1.2, fp.y / 0.4) + 0.31).r;
    float s3 = texture2D(uNoise, vec2(fp.x / 0.5, fp.y / 0.25) + 0.67).g;
    float fA = s1 * 0.55 + s2 * 0.3 + s3 * 0.15;
    float rf = smoothstep(0.6, 0.78, fA) * vFlow.z * smoothstep(0.03, 0.14, wDepth);
    // água agitada entre as faixas: mais escura e esverdeada (bolhas, sem reflexo calmo)
    col = mix(col, vec3(0.2, 0.12, 0.05), vFlow.z * 0.45);
    // espuma de rio de taninos: creme
    col = mix(col, vec3(0.9, 0.86, 0.76), rf * 0.88);
    alpha = max(alpha, max(rf * 0.88, vFlow.z * 0.3));
  }
  // pedras aflorando: colarinho branco no contorno e esteira em V rio abaixo
  if (dd.g > 0.01) {
    vec2 fu = wp.xz - vFlow.xy * t * 1.15;
    float fA = texture2D(uNoise, fu / 1.05).a * 0.55 + texture2D(uNoise, fu / 0.42 + 0.27).r * 0.45;
    float rk = smoothstep(0.62 - dd.g * 0.45, 0.8, fA + dd.g * 0.3) * dd.g;
    col = mix(col, vec3(0.9, 0.86, 0.77), rk * 0.9);
    alpha = max(alpha, rk * 0.92);
    // bolhas escuras/claras logo atrás da pedra
    col *= 1.0 - dd.g * 0.12;
  }
  // espuma fina carregada pela corrente nas margens
  {
    vec2 fu = wp.xz - vFlow.xy * t;
    float st = smoothstep(0.62, 0.8, texture2D(uNoise, fu / 1.3 + 0.7).a) * (1.0 - smoothstep(0.05, 0.6, wDepth)) * smoothstep(0.02, 0.06, wDepth);
    col = mix(col, vec3(0.84, 0.79, 0.68), st * 0.5);
    alpha = max(alpha, st * 0.5);
  }
#endif
  diffuseColor = vec4(col, alpha);
}`,
      );
      // corredeira e esteiras: superfície quebrada (bolhas, respingos) reflete o céu difuso, não espelhado
      if (opts?.geometry)
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = min(0.4, roughnessFactor + vFlow.z * 0.14 + texture2D(uDepthTex, (vWorldPosCS.xz - uBoxMin) / uBoxSize).g * 0.2);`,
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
#ifdef WATER_FLOW
  // sem véu claro onde a lâmina some (margem) nem sobre a corredeira (superfície quebrada)
  fres *= smoothstep(0.04, 0.35, wDepth) * (1.0 - vFlow.z * 0.85);
#endif
  diffuseColor.a = clamp(diffuseColor.a + fres * 0.6, 0.0, 1.0);
}
#include <opaque_fragment>`,
      );
    });
    // garante o recompilar se mudar o modo de reflexo
    const baseKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => baseKey.call(mat) + (useRefl ? '-refl' : '') + (opts?.geometry ? '-flow' : '') + (opts?.clear ? '-clear' : '') + (opts?.tide ? '-tide' : '');

    if (opts?.geometry) {
      this.mesh = new THREE.Mesh(opts.geometry, mat);
    } else if (opts?.extent) {
      const e = opts.extent;
      const geo = new THREE.PlaneGeometry(e.x1 - e.x0, e.z1 - e.z0, 1, 1).rotateX(-Math.PI / 2);
      this.mesh = new THREE.Mesh(geo, mat);
      this.mesh.position.set((e.x0 + e.x1) / 2, level, (e.z0 + e.z1) / 2);
    } else {
      const geo = new THREE.PlaneGeometry(W, D, 1, 1).rotateX(-Math.PI / 2);
      this.mesh = new THREE.Mesh(geo, mat);
      this.mesh.position.set(minX + W / 2, level, minZ + D / 2);
    }
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 10;
    this.mesh.name = opts?.name ?? 'water';
    void globalUniforms;

    if (useRefl && !opts?.reflectWith) {
      this.reflectionRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
    }
  }

  /** nível da maré (m em relação ao médio): sobe a superfície e a profundidade vista no sombreador */
  setTide(t: number) {
    this.uniforms.uTide.value = t;
    this.mesh.position.y = this.level + t;
    this.tideY = t;
  }
  private tideY = 0;

  setSize(w: number, h: number) {
    if (this.reflectionRT) this.reflectionRT.setSize(Math.max(1, Math.round(w * this.q.reflectionScale)), Math.max(1, Math.round(h * this.q.reflectionScale)));
  }

  /** Renderiza o reflexo planar (perfil alto). `hide` são objetos omitidos do reflexo. */
  renderReflection(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    const rt = this.reflectionRT;
    if (!rt) return;
    const y = this.level + this.tideY;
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
    const lv = this.linked.map((l) => l.mesh.visible);
    for (const l of this.linked) l.mesh.visible = false;
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, mc);
    renderer.setRenderTarget(prevRT);
    this.mesh.visible = true;
    this.linked.forEach((l, i) => (l.mesh.visible = lv[i]));
    hide.forEach((o, i) => (o.visible = vis[i]));
    this.uniforms.uReflTex.value = rt.texture;
  }
}
