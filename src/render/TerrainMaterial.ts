import * as THREE from 'three';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { CLOUD_SHADOW_APPLY, CLOUD_SHADOW_GLSL, applyFow, globalUniforms, replaceChunk } from './GlobalUniforms';
import { MAP } from '../world/MapConfig';
import type { Bounds } from '../world/Grid';

/**
 * Material do terreno: MeshStandardMaterial (PBR) com splatting de 5 camadas em
 * texture arrays, mistura por altura (height blending), normal maps por camada,
 * anti-repetição por amostragem rotacionada, variação macro e sombras de nuvens.
 */
export function createTerrainMaterial(
  tex: GameTextures,
  splat: THREE.DataTexture,
  splatB: THREE.DataTexture,
  splatC: THREE.DataTexture,
  splatD: THREE.DataTexture,
  field: THREE.DataTexture,
  canopy: THREE.DataTexture,
  b: Bounds,
  q: QualitySettings,
) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  const uniforms = {
    uAlbedoArr: { value: tex.terrainAlbedo },
    uNormalArr: { value: tex.terrainNormal },
    uAlbedoArr2: { value: tex.terrainAlbedo2 },
    uNormalArr2: { value: tex.terrainNormal2 },
    uSplat: { value: splat },
    uSplatB: { value: splatB },
    uSplatC: { value: splatC },
    uAlbedoArr3: { value: tex.terrainAlbedo3 },
    uNormalArr3: { value: tex.terrainNormal3 },
    uSplatD: { value: splatD },
    /** raio (m) até onde a vegetação 3D está carregada; além dele as matas viram cor de copa no terreno */
    uStreamR: globalUniforms.uStreamR,
    uField: { value: field },
    uCanopy: { value: canopy },
    uOrigin: { value: new THREE.Vector2(b.x0, b.z0) },
    uExtent: { value: new THREE.Vector2(b.x1 - b.x0, b.z1 - b.z0) },
    // metros por repetição: grama, floresta, rocha, areia, lama | puna, bofedal, caminho, neve, terra lavrada
    // | capim do cerrado, laterito, quartzito, areia quartzosa | duna, praia, turfa, arenito
    uScales: { value: [5.0, 6.0, 7.5, 4.0, 5.0, 4.5, 4.0, 3.6, 9.0, 3.2, 4.6, 5.5, 13.0, 4.2, 6.5, 4.4, 4.2, 12.0] },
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
uniform sampler2DArray uAlbedoArr2;
uniform sampler2DArray uNormalArr2;
uniform sampler2D uSplat;
uniform sampler2D uSplatB;
uniform sampler2D uSplatC;
uniform sampler2DArray uAlbedoArr3;
uniform sampler2DArray uNormalArr3;
uniform sampler2D uSplatD;
uniform float uStreamR;
uniform sampler2D uField;
uniform sampler2D uCanopy;
uniform vec2 uOrigin;
uniform vec2 uExtent;
uniform float uScales[18];
uniform float uWaterLevel;
varying highp vec3 vWorldPosCS;
varying vec3 vTNormal;
${CLOUD_SHADOW_GLSL}

vec3 tAlbedo; vec3 tNormalTS; float tRough; float tAO;

const mat2 ROT = mat2(0.7986, -0.6018, 0.6018, 0.7986);

vec4 tA(int i, vec2 u, vec2 ddx, vec2 ddy) {
  if (i < 5) return textureGrad(uAlbedoArr, vec3(u, float(i)), ddx, ddy);
  if (i < 10) return textureGrad(uAlbedoArr2, vec3(u, float(i - 5)), ddx, ddy);
  // camadas 10–17: Chapada e Areias do Norte (mesma array)
  return textureGrad(uAlbedoArr3, vec3(u, float(i - 10)), ddx, ddy);
}
vec4 tN(int i, vec2 u, vec2 ddx, vec2 ddy) {
  if (i < 5) return textureGrad(uNormalArr, vec3(u, float(i)), ddx, ddy);
  if (i < 10) return textureGrad(uNormalArr2, vec3(u, float(i - 5)), ddx, ddy);
  return textureGrad(uNormalArr3, vec3(u, float(i - 10)), ddx, ddy);
}

void sampleLayer(int i, vec2 uv, vec2 dx, vec2 dy, float detail, out vec4 alb, out vec4 nrm) {
  float s = 1.0 / uScales[i];
  vec2 u = uv * s; vec2 ddx = dx * s; vec2 ddy = dy * s;
  alb = tA(i, u, ddx, ddy);
  nrm = tN(i, u, ddx, ddy);
#ifdef DETAIL_BLEND
  if (detail > 0.01) {
    vec2 u2 = ROT * u + vec2(0.37, 0.71);
    vec4 alb2 = tA(i, u2, ROT * ddx, ROT * ddy);
    vec4 nrm2 = tN(i, u2, ROT * ddx, ROT * ddy);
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
  vec2 suv = (wp.xz - uOrigin + 0.5) / (uExtent + 1.0);
  vec4 macro = texture2D(uNoise, wp.xz / 190.0);
  vec4 macro2 = texture2D(uNoise, wp.xz / 37.0 + 0.5);
  vec4 sp = texture2D(uSplat, suv);
  vec4 spB = texture2D(uSplatB, suv);
  vec4 spC = texture2D(uSplatC, suv);
  vec4 spD = texture2D(uSplatD, suv);
  vec4 fld = texture2D(uField, suv);
  // quebra as bordas bilineares do splat com ruído
  float jitter = (macro2.a - 0.5) * 0.18 + (texture2D(uNoise, wp.xz / 9.0).g - 0.5) * 0.14;
  vec4 w4 = clamp(sp + jitter * step(0.02, sp) * (1.0 - step(0.98, sp)), 0.0, 1.0);
  vec4 w4b = clamp(spB + jitter * step(0.02, spB) * (1.0 - step(0.98, spB)), 0.0, 1.0);
  vec4 w4c = clamp(spC + jitter * step(0.02, spC) * (1.0 - step(0.98, spC)), 0.0, 1.0);
  vec4 w4d = clamp(spD + jitter * step(0.02, spD) * (1.0 - step(0.98, spD)), 0.0, 1.0);
  float wg = clamp(1.0 - dot(sp, vec4(1.0)) - dot(spB, vec4(1.0)) - dot(spC, vec4(1.0)) - dot(spD, vec4(1.0)) + jitter * 0.5, 0.0, 1.0);
  // terra lavrada dos campos (pintada dinamicamente) substitui gradualmente as demais camadas
  float tilledRaw = clamp(fld.r, 0.0, 1.0);
  // contorno orgânico: ruído em duas escalas quebra a borda e deixa capim invadir a margem
  float edgeN = texture2D(uNoise, wp.xz / 2.7).g * 0.6 + texture2D(uNoise, wp.xz / 10.0 + 0.4).b * 0.4;
  float tilled = smoothstep(0.12, 0.88, tilledRaw + (edgeN - 0.5) * 0.6 * (1.0 - tilledRaw * tilledRaw));
  float keep = 1.0 - tilled;
  float w[18];
  w[0] = wg * keep; w[1] = w4.r * keep; w[2] = w4.g * keep; w[3] = w4.b * keep; w[4] = w4.a * keep;
  w[5] = w4b.r * keep; w[6] = w4b.g * keep; w[7] = w4b.b * keep; w[8] = w4b.a * keep; w[9] = tilled;
  w[10] = w4c.r * keep; w[11] = w4c.g * keep; w[12] = w4c.b * keep; w[13] = w4c.a * keep;
  w[14] = w4d.r * keep; w[15] = w4d.g * keep; w[16] = w4d.b * keep; w[17] = w4d.a * keep;
  float detail = smoothstep(0.35, 0.65, macro2.r);
  vec4 alb[18]; vec4 nrm[18];
  float ma = 0.0;
  for (int i = 0; i < 18; i++) {
    alb[i] = vec4(0.0); nrm[i] = vec4(0.5, 0.5, 0.8, 1.0);
    if (w[i] > 0.003) {
      sampleLayer(i, uv, dx, dy, detail, alb[i], nrm[i]);
      ma = max(ma, w[i] + alb[i].a * 0.55);
    }
  }
  // encostas íngremes (cordilheira, afloramentos): rocha e neve em projeção triplanar, sem estiramento
  {
    vec3 Ngt = normalize(vTNormal);
    float steep = smoothstep(0.92, 0.7, Ngt.y);
    if (steep > 0.01) {
      vec3 bw = pow(abs(Ngt), vec3(4.0));
      bw /= (bw.x + bw.y + bw.z);
      for (int q = 0; q < 5; q++) {
        int li = q == 0 ? 2 : q == 1 ? 8 : q == 2 ? 12 : q == 3 ? 11 : 17;
        if (w[li] > 0.003) {
          float s = 1.0 / uScales[li];
          vec2 uX = vec2(wp.z, wp.y) * s, uZ = vec2(wp.x, wp.y) * s;
          vec4 aX = tA(li, uX, dFdx(uX), dFdy(uX)), aZ = tA(li, uZ, dFdx(uZ), dFdy(uZ));
          vec4 nX = tN(li, uX, dFdx(uX), dFdy(uX)), nZ = tN(li, uZ, dFdx(uZ), dFdy(uZ));
          vec4 aT = alb[li] * bw.y + aX * bw.x + aZ * bw.z;
          vec4 nT = nrm[li] * bw.y + vec4(0.5, 0.5, nX.z, nX.w) * bw.x + vec4(0.5, 0.5, nZ.z, nZ.w) * bw.z;
          alb[li] = mix(alb[li], aT, steep);
          nrm[li] = mix(nrm[li], nT, steep);
        }
      }
    }
  }
  // sulcos das fileiras: coordenada u (m) acompanha as curvas de nível do campo
  float furrowN = 0.0; vec2 furrowG = vec2(0.0); float furrowAO = 1.0;
  if (tilled > 0.01) {
    // leiras retas, só com a pequena imperfeição do trabalho manual
    float fu = fld.g + (texture2D(uNoise, wp.xz / 5.5).r - 0.5) * 0.05;
    float spacing = 0.75;
    float ph = fu / spacing * 6.2831853;
    // gradiente de u no mundo a partir das derivadas de tela
    vec2 dU = vec2(dFdx(fu), dFdy(fu));
    mat2 J = mat2(dFdx(wp.x), dFdy(wp.x), dFdx(wp.z), dFdy(wp.z));
    float det = J[0][0] * J[1][1] - J[1][0] * J[0][1];
    vec2 gU = abs(det) > 1e-8 ? vec2(J[1][1] * dU.x - J[1][0] * dU.y, -J[0][1] * dU.x + J[0][0] * dU.y) / det : vec2(0.0);
    // some com a distância (evita serrilhado) e na borda do campo (as leiras não terminam em degrau)
    float fade = (1.0 - smoothstep(0.25, 0.6, fwidth(fu) / spacing)) * smoothstep(0.35, 0.85, tilledRaw);
    // perfil da leira: crista arredondada, sulco mais estreito
    float c = cos(ph);
    float r01 = c * 0.5 + 0.5;
    float ridge = pow(r01, 0.65) * 2.0 - 1.0;
    float dRidge = 0.65 * pow(max(r01, 1e-3), -0.35);
    furrowN = ridge;
    furrowG = -sin(ph) * 0.5 * dRidge * gU * (6.2831853 / spacing) * 0.12 * fade;
    // sulcos escuros e úmidos, cristas mais secas; tom varia de leira para leira
    float rowId = floor(fu / spacing + 0.5);
    float rowTone = 0.93 + 0.14 * fract(sin(rowId * 12.9898) * 43758.5453);
    furrowAO = mix(1.0, (0.68 + 0.4 * r01) * rowTone, fade * tilled);
    alb[9].a = clamp(alb[9].a * 0.5 + r01 * 0.5 * fade, 0.0, 1.0);
  }
  ma -= 0.18;
  float bsum = 0.0; float b[18];
  for (int i = 0; i < 18; i++) {
    // puna e grama se misturam de forma larga (transição de bioma sem contorno nítido)
    float hk = (i == 0 || i == 5) ? mix(0.55, 0.12, smoothstep(0.1, 0.5, w[5])) : 0.55;
    b[i] = w[i] > 0.003 ? max(w[i] + alb[i].a * hk - ma + (0.55 - hk) * 0.5, 0.0) : 0.0;
    bsum += b[i];
  }
  bsum = max(bsum, 1e-4);
  tAlbedo = vec3(0.0); vec2 nxy = vec2(0.0); tRough = 0.0; tAO = 0.0;
  // transição de biomas: a grama amarelece e seca gradualmente rumo à puna (sem linha visível)
  float andesA = clamp(fld.a, 0.0, 1.0);
  float goldK = smoothstep(0.05, 0.75, andesA + (macro.b - 0.5) * 0.25);
  // páramo: verde-oliva com manchas douradas (capim e ichu vistos de longe), nunca árido
  float lumG = dot(alb[0].rgb, vec3(0.3, 0.59, 0.11));
  float gp = texture2D(uNoise, wp.xz / 37.0 + 0.13).g * 0.65 + texture2D(uNoise, wp.xz / 9.0 + 0.51).b * 0.35;
  vec3 paramoG = lumG * vec3(1.06, 1.36, 0.58);
  vec3 goldG = lumG * vec3(1.5, 1.3, 0.7);
  alb[0].rgb = mix(alb[0].rgb, mix(paramoG, goldG, 0.2 + 0.45 * smoothstep(0.35, 0.75, gp)), goldK * 0.8);
  // de longe (onde as touceiras 3D já sumiram) o ichu continua legível como pontilhado dourado/verde
  {
    float farI = smoothstep(90.0, 150.0, length(wp - cameraPosition));
    if (farI > 0.0 && goldK > 0.01) {
      vec4 sn = texture2D(uNoise, wp.xz / 1.9 + 0.37);
      float speck = smoothstep(0.55, 0.78, sn.a) * (0.55 + 0.45 * smoothstep(0.3, 0.7, gp));
      vec3 tuft = mix(lumG * vec3(1.12, 1.3, 0.62), lumG * vec3(1.6, 1.36, 0.74), sn.r);
      alb[0].rgb = mix(alb[0].rgb, tuft, speck * farI * goldK * 0.7);
    }
  }
  alb[5].rgb = mix(alb[5].rgb * vec3(0.92, 1.04, 0.84), alb[5].rgb, smoothstep(0.3, 0.8, andesA));
  // solo de floresta levemente dessaturado (evita manchas avermelhadas à distância)
  alb[1].rgb = mix(alb[1].rgb, vec3(dot(alb[1].rgb, vec3(0.3, 0.55, 0.15))), 0.3);
  // Chapada: caminhos de terra avermelhada/arenosa; capim do cerrado com manchas mais douradas/verdes
  float chapA = clamp(-fld.a, 0.0, 1.0);
  if (chapA > 0.01) {
    alb[7].rgb = mix(alb[7].rgb, alb[7].rgb * vec3(1.22, 0.98, 0.82), chapA);
    vec4 cm = texture2D(uNoise, wp.xz / 120.0 + 0.33);
    alb[10].rgb *= mix(vec3(1.0), mix(vec3(0.93, 1.03, 0.9), vec3(1.1, 1.02, 0.84), smoothstep(0.35, 0.7, cm.r)), chapA);
    // vereda: brejo verde-oliva (um pouco mais escuro e quente que as turfeiras da puna, fosco)
    alb[6].rgb = mix(alb[6].rgb, alb[6].rgb * vec3(0.86, 0.9, 0.66), chapA * 0.85);
    nrm[6].z = mix(nrm[6].z, 0.88, chapA);
    alb[13].rgb *= mix(1.0, 0.8, chapA);
  }
  for (int i = 0; i < 18; i++) {
    float k = b[i] / bsum;
    tAlbedo += alb[i].rgb * k;
    nxy += (nrm[i].xy * 2.0 - 1.0) * k;
    tRough += nrm[i].z * k;
    tAO += nrm[i].w * k;
  }
  float tk = b[9] / bsum;
  tAlbedo *= mix(1.0, furrowAO, tk);
  // gradiente da altura do sulco (mundo xz) → normal em espaço tangente (T = +X, B = -Z)
  nxy += vec2(-furrowG.x, furrowG.y) * tk;
  tNormalTS = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.05)));
  // lavouras vistas de longe: a folhagem (pequena demais para a tela) vira cor sobre as leiras
  {
    vec4 cn = texture2D(uCanopy, suv);
    if (cn.a > 0.004) {
      float far = smoothstep(45.0, 130.0, length(wp - cameraPosition));
      float ck = cn.a * mix(0.2, 0.62, far) * (0.8 + 0.2 * clamp(furrowN, 0.0, 1.0));
      tAlbedo = mix(tAlbedo, cn.rgb * mix(0.85, 1.12, macro2.r), ck * far);
    }
  }
  // variação macro de cor (manchas de grama mais seca/viçosa, solo mais claro/escuro)
  float m = macro.r;
  tAlbedo *= mix(0.86, 1.1, m);
  float grassK = b[0] / bsum;
  vec4 macro3 = texture2D(uNoise, wp.xz / 71.0 + 0.27);
  tAlbedo = mix(tAlbedo, tAlbedo * vec3(1.16, 1.06, 0.74), grassK * smoothstep(0.5, 0.78, macro.g) * 0.85);
  tAlbedo = mix(tAlbedo, tAlbedo * vec3(0.8, 0.95, 0.86), grassK * smoothstep(0.52, 0.28, macro.g) * 0.7);
  tAlbedo *= mix(1.0, mix(0.88, 1.1, macro3.r), grassK);
  // rocha andina: tom vulcânico mais quente (marrom-arroxeado das fotos), mais clara que o granito
  float rockK = b[2] / bsum;
  float andesK = clamp(b[5] / bsum * 3.0 + smoothstep(25.0, 60.0, wp.y), 0.0, 1.0);
  tAlbedo = mix(tAlbedo, tAlbedo * vec3(1.22, 1.08, 1.0), rockK * andesK);
  // puna: capim mais dourado/ocre em manchas amplas (variação de tons das fotos)
  float punaK = b[5] / bsum;
  vec4 macro4 = texture2D(uNoise, wp.xz / 260.0 + 0.61);
  tAlbedo = mix(tAlbedo, tAlbedo * vec3(1.12, 1.04, 0.82), punaK * smoothstep(0.45, 0.75, macro4.r) * 0.8);
  tAlbedo = mix(tAlbedo, tAlbedo * vec3(0.92, 0.98, 0.9), punaK * smoothstep(0.5, 0.25, macro4.g) * 0.6);
  // margem molhada (lago principal e águas locais da puna)
  float hW = wp.y - fld.b;
  // águas da puna (nível > 0,5 m): faixa molhada estreita; lago principal: faixa original
  float wetBand = fld.b > 0.5 ? 0.22 : 0.75;
  float wet = 1.0 - smoothstep(0.03, wetBand, hW);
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
    applyFow(shader);
  };
  mat.customProgramCacheKey = () => `terrain3-${q.terrainDetailBlend}`;
  return mat;
}
