import * as THREE from 'three';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { CLOUD_SHADOW_APPLY, CLOUD_SHADOW_GLSL, globalUniforms, replaceChunk } from './GlobalUniforms';
import { MAP } from '../world/MapConfig';

/**
 * Material do terreno: MeshStandardMaterial (PBR) com splatting de 5 camadas em
 * texture arrays, mistura por altura (height blending), normal maps por camada,
 * anti-repetição por amostragem rotacionada, variação macro e sombras de nuvens.
 */
export function createTerrainMaterial(tex: GameTextures, splat: THREE.DataTexture, splatSize: number, q: QualitySettings) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  const uniforms = {
    uAlbedoArr: { value: tex.terrainAlbedo },
    uNormalArr: { value: tex.terrainNormal },
    uSplat: { value: splat },
    uSplatSize: { value: splatSize },
    uHalf: { value: MAP.worldHalf },
    // metros por repetição de cada camada: grama, floresta, rocha, areia, lama
    uScales: { value: [5.0, 6.0, 7.5, 4.0, 5.0] },
    uWaterLevel: { value: MAP.waterLevel },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      uNoise: globalUniforms.uNoise,
      uTime: globalUniforms.uTime,
      uCloudParams: globalUniforms.uCloudParams,
    });
    if (q.terrainDetailBlend) shader.defines = { ...(shader.defines ?? {}), DETAIL_BLEND: '' };

    shader.vertexShader = replaceChunk(
      shader.vertexShader,
      '#include <common>',
      `#include <common>
varying highp vec3 vWorldPosCS;
varying vec3 vTNormal;`,
    );
    shader.vertexShader = replaceChunk(
      shader.vertexShader,
      '#include <fog_vertex>',
      `#include <fog_vertex>
vWorldPosCS = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTNormal = normalize(mat3(modelMatrix) * objectNormal);`,
    );

    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uAlbedoArr;
uniform sampler2DArray uNormalArr;
uniform sampler2D uSplat;
uniform float uSplatSize;
uniform float uHalf;
uniform float uScales[5];
uniform float uWaterLevel;
varying highp vec3 vWorldPosCS;
varying vec3 vTNormal;
${CLOUD_SHADOW_GLSL}

vec3 tAlbedo; vec3 tNormalTS; float tRough; float tAO;

const mat2 ROT = mat2(0.7986, -0.6018, 0.6018, 0.7986);

void sampleLayer(int i, vec2 uv, vec2 dx, vec2 dy, float detail, out vec4 alb, out vec4 nrm) {
  float s = 1.0 / uScales[i];
  vec2 u = uv * s; vec2 ddx = dx * s; vec2 ddy = dy * s;
  alb = textureGrad(uAlbedoArr, vec3(u, float(i)), ddx, ddy);
  nrm = textureGrad(uNormalArr, vec3(u, float(i)), ddx, ddy);
#ifdef DETAIL_BLEND
  if (detail > 0.01) {
    vec2 u2 = ROT * u + vec2(0.37, 0.71);
    vec4 alb2 = textureGrad(uAlbedoArr, vec3(u2, float(i)), ROT * ddx, ROT * ddy);
    vec4 nrm2 = textureGrad(uNormalArr, vec3(u2, float(i)), ROT * ddx, ROT * ddy);
    // gira o vetor normal de volta para o espaço da primeira amostra
    vec2 n2 = nrm2.xy * 2.0 - 1.0;
    n2 = vec2(dot(vec2(ROT[0][0], ROT[0][1]), n2), dot(vec2(ROT[1][0], ROT[1][1]), n2));
    nrm2.xy = n2 * 0.5 + 0.5;
    alb = mix(alb, alb2, detail);
    nrm = mix(nrm, nrm2, detail);
  }
#endif
}
`,
    );

    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <map_fragment>',
      `
{
  vec3 wp = vWorldPosCS;
  vec2 uv = vec2(wp.x, -wp.z);
  vec2 dx = dFdx(uv); vec2 dy = dFdy(uv);
  vec2 suv = (wp.xz + uHalf + 0.5) / uSplatSize;
  vec4 macro = texture2D(uNoise, wp.xz / 190.0);
  vec4 macro2 = texture2D(uNoise, wp.xz / 37.0 + 0.5);
  vec4 sp = texture2D(uSplat, suv);
  // quebra as bordas bilineares do splat com ruído
  float jitter = (macro2.a - 0.5) * 0.18 + (texture2D(uNoise, wp.xz / 9.0).g - 0.5) * 0.14;
  vec4 w4 = clamp(sp + jitter * step(0.02, sp) * (1.0 - step(0.98, sp)), 0.0, 1.0);
  float wg = clamp(1.0 - dot(sp, vec4(1.0)) + jitter * 0.5, 0.0, 1.0);
  float w[5]; w[0] = wg; w[1] = w4.r; w[2] = w4.g; w[3] = w4.b; w[4] = w4.a;
  float detail = smoothstep(0.35, 0.65, macro2.r);
  vec4 alb[5]; vec4 nrm[5];
  float ma = 0.0;
  for (int i = 0; i < 5; i++) {
    alb[i] = vec4(0.0); nrm[i] = vec4(0.5, 0.5, 0.8, 1.0);
    if (w[i] > 0.003) {
      sampleLayer(i, uv, dx, dy, detail, alb[i], nrm[i]);
      ma = max(ma, w[i] + alb[i].a * 0.55);
    }
  }
  ma -= 0.18;
  float bsum = 0.0; float b[5];
  for (int i = 0; i < 5; i++) {
    b[i] = w[i] > 0.003 ? max(w[i] + alb[i].a * 0.55 - ma, 0.0) : 0.0;
    bsum += b[i];
  }
  bsum = max(bsum, 1e-4);
  tAlbedo = vec3(0.0); vec2 nxy = vec2(0.0); tRough = 0.0; tAO = 0.0;
  // solo de floresta levemente dessaturado (evita manchas avermelhadas à distância)
  alb[1].rgb = mix(alb[1].rgb, vec3(dot(alb[1].rgb, vec3(0.3, 0.55, 0.15))), 0.3);
  for (int i = 0; i < 5; i++) {
    float k = b[i] / bsum;
    tAlbedo += alb[i].rgb * k;
    nxy += (nrm[i].xy * 2.0 - 1.0) * k;
    tRough += nrm[i].z * k;
    tAO += nrm[i].w * k;
  }
  tNormalTS = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.05)));
  // variação macro de cor (manchas de grama mais seca/viçosa, solo mais claro/escuro)
  float m = macro.r;
  tAlbedo *= mix(0.86, 1.1, m);
  float grassK = b[0] / bsum;
  vec4 macro3 = texture2D(uNoise, wp.xz / 71.0 + 0.27);
  tAlbedo = mix(tAlbedo, tAlbedo * vec3(1.16, 1.06, 0.74), grassK * smoothstep(0.5, 0.78, macro.g) * 0.85);
  tAlbedo = mix(tAlbedo, tAlbedo * vec3(0.8, 0.95, 0.86), grassK * smoothstep(0.52, 0.28, macro.g) * 0.7);
  tAlbedo *= mix(1.0, mix(0.88, 1.1, macro3.r), grassK);
  // margem molhada
  float hW = wp.y - uWaterLevel;
  float wet = 1.0 - smoothstep(0.05, 0.75, hW);
  tAlbedo *= mix(1.0, 0.62, wet);
  tRough = mix(tRough, 0.3, wet * 0.85);
  // fundo do lago: absorção leve (a água cuida do resto)
  if (hW < 0.0) tAlbedo *= mix(vec3(1.0), vec3(0.72, 0.84, 0.8), smoothstep(0.0, -2.0, hW));
  diffuseColor.rgb *= tAlbedo;
}
`,
    );

    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <roughnessmap_fragment>',
      'float roughnessFactor = tRough;',
    );

    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      `
{
  vec3 Ng = normalize(vTNormal);
  vec3 T = normalize(vec3(1.0, 0.0, 0.0) - Ng * Ng.x);
  vec3 B = normalize(cross(Ng, T));
  vec3 nW = normalize(T * tNormalTS.x + B * tNormalTS.y + Ng * tNormalTS.z);
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}
`,
    );

    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= tAO;
reflectedLight.indirectSpecular *= tAO;
${CLOUD_SHADOW_APPLY}`,
    );
  };
  mat.customProgramCacheKey = () => `terrain-${q.terrainDetailBlend}`;
  return mat;
}
