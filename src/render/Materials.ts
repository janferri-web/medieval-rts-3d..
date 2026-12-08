import * as THREE from 'three';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { CLOUD_SHADOW_APPLY, CLOUD_SHADOW_GLSL, WIND_GLSL, applyFow, globalUniforms, replaceChunk } from './GlobalUniforms';
import { SUN_DIRECTION } from './Sky';

export interface PatchOptions {
  wind?: boolean;
  /** Fade por distância (encolhe a instância) — vegetação rasteira. [início, fim] em metros. */
  fade?: [number, number];
  cloudShadow?: boolean;
  /** Não inverter normais nas faces traseiras (cards de folhagem com normais volumétricas). */
  noBackfaceFlip?: boolean;
  /** Compensa a perda de cobertura alfa nos mipmaps. */
  alphaMipFix?: boolean;
  /** Translucidez da folhagem (luz atravessando as folhas). */
  translucency?: number;
  /** Dissolve (dithering) de objetos muito próximos da câmera, para ela nunca "entrar" nas copas. */
  nearFade?: number;
  /**
   * Variante de atlas por instância: o elemento [3] da matriz da instância (normalmente 0) guarda
   * o índice da variante; o shader o zera e desloca o UV em `atlasVariantU × índice`.
   * Permite várias variedades (ex.: ichu dourado/verde/seco) numa única chamada de desenho.
   */
  atlasVariantU?: number;
  /**
   * Borda do streaming: a instância encolhe ao se aproximar do raio carregado (some suavemente
   * antes de o setor sair da GPU). Padrão: ligado na vegetação com vento.
   */
  stream?: boolean;
}

/** Injeta vento, fade, sombras de nuvens e ajustes de folhagem em materiais padrão do three. */
export function patchMaterial(mat: THREE.Material, o: PatchOptions, extra?: (shader: THREE.WebGLProgramParametersWithUniforms) => void, extraKey = '') {
  const fadeU = { value: new THREE.Vector2(o.fade?.[0] ?? 0, o.fade?.[1] ?? 1) };
  const sunDirU = { value: SUN_DIRECTION };
  const translU = { value: o.translucency ?? 0 };
  const isDepth = (mat as THREE.MeshDepthMaterial).isMeshDepthMaterial === true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uWind = globalUniforms.uWind;
    shader.uniforms.uNoise = globalUniforms.uNoise;
    shader.uniforms.uCloudParams = globalUniforms.uCloudParams;
    shader.uniforms.uFade = fadeU;
    shader.uniforms.uSunDir = sunDirU;
    shader.uniforms.uTransl = translU;
    shader.uniforms.uStreamR = globalUniforms.uStreamR;
    shader.uniforms.uStreamC = globalUniforms.uStreamC;

    let vHead = `#include <common>
varying highp vec3 vWorldPosCS;
uniform vec2 uFade;
uniform float uStreamR;
uniform vec2 uStreamC;
`;
    if (o.atlasVariantU) vHead += '#ifdef USE_INSTANCING\nmat4 instMatFix;\nfloat instVariant;\n#define instanceMatrix instMatFix\n#endif\nuniform float uVariantU;\n';
    if (o.wind) vHead += `attribute vec2 aWind;\n${WIND_GLSL}`;
    else vHead += 'uniform float uTime;\n';
    shader.vertexShader = replaceChunk(shader.vertexShader, '#include <common>', vHead);
    if (o.atlasVariantU) {
      shader.uniforms.uVariantU = { value: o.atlasVariantU };
      shader.vertexShader = replaceChunk(
        shader.vertexShader,
        '#include <uv_vertex>',
        `#ifdef USE_INSTANCING
#undef instanceMatrix
  instMatFix = instanceMatrix;
#define instanceMatrix instMatFix
  instVariant = instMatFix[0][3];
  instMatFix[0][3] = 0.0;
#endif
#include <uv_vertex>
#if defined(USE_INSTANCING) && defined(USE_MAP)
  vMapUv.x += instVariant * uVariantU;
#endif`,
      );
    }

    let vBody = `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 iPos = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
  vec3 iPos = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif
`;
    if (o.fade) vBody += `transformed *= 1.0 - smoothstep(uFade.x, uFade.y, distance(iPos, cameraPosition));\n`;
    if (o.stream ?? o.wind) vBody += `transformed *= 1.0 - smoothstep(uStreamR, uStreamR + 48.0, distance(iPos.xz, uStreamC));\n`;
    if (o.wind)
      vBody += `{
  float phase = dot(iPos.xz, vec2(0.37, 0.23)) + aWind.y;
  vec3 wo = windOffset(iPos + transformed, aWind.x, phase);
#ifdef USE_INSTANCING
  mat3 im = mat3(instanceMatrix);
  transformed += transpose(im) * wo / max(dot(im[0], im[0]), 1e-4);
#else
  transformed += wo;
#endif
}
`;
    shader.vertexShader = replaceChunk(shader.vertexShader, '#include <begin_vertex>', vBody);
    shader.vertexShader = replaceChunk(
      shader.vertexShader,
      '#include <project_vertex>',
      `#include <project_vertex>
#ifdef USE_INSTANCING
  vWorldPosCS = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vWorldPosCS = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`,
    );

    if (!isDepth) {
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>
varying highp vec3 vWorldPosCS;
uniform vec3 uSunDir;
uniform float uTransl;
${CLOUD_SHADOW_GLSL}`,
      );
      if (o.nearFade)
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
{
  float dc = length(vViewPosition) / ${o.nearFade.toFixed(1)};
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (dc < 1.0 && dc < ign) discard;
}`,
        );
      if (o.noBackfaceFlip)
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <normal_fragment_begin>',
          replaceChunk(THREE.ShaderChunk.normal_fragment_begin, 'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'),
        );
      if (o.alphaMipFix)
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <map_fragment>',
          `#include <map_fragment>
#ifdef USE_MAP
{
  vec2 tsz = vec2(textureSize(map, 0));
  vec2 ddx = dFdx(vMapUv * tsz); vec2 ddy = dFdy(vMapUv * tsz);
  float mip = max(0.0, 0.5 * log2(max(dot(ddx, ddx), dot(ddy, ddy))));
  diffuseColor.a *= 1.0 + mip * 0.28;
}
#endif`,
        );
      let after = '#include <aomap_fragment>\n';
      if (o.translucency)
        after += `{
  vec3 Ls = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float back = clamp(dot(-normalize(vViewPosition), Ls), 0.0, 1.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * uTransl * (0.25 + 1.6 * pow(back, 4.0));
}
`;
      if (o.cloudShadow !== false) after += CLOUD_SHADOW_APPLY;
      shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <aomap_fragment>', after);
    }
    extra?.(shader);
    if (!isDepth && shader.fragmentShader.includes('#include <premultiplied_alpha_fragment>')) applyFow(shader);
  };
  const key = JSON.stringify(o) + (extra ? 'x:' + extraKey : '');
  mat.customProgramCacheKey = () => key;
  return mat;
}

export interface VegetationMaterials {
  foliage: THREE.MeshStandardMaterial;
  foliageDepth: THREE.MeshDepthMaterial;
  bark: THREE.MeshStandardMaterial;
  barkDepth: THREE.MeshDepthMaterial;
}

export function createTreeMaterials(tex: GameTextures, q: QualitySettings): VegetationMaterials {
  const foliage = new THREE.MeshStandardMaterial({
    map: tex.foliage,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0,
  });
  foliage.alphaToCoverage = q.antialias;
  patchMaterial(foliage, { wind: true, noBackfaceFlip: true, alphaMipFix: true, translucency: 0.22, nearFade: 9 });
  const foliageDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.foliage, alphaTest: 0.5, side: THREE.DoubleSide });
  patchMaterial(foliageDepth, { wind: true });

  const bark = new THREE.MeshStandardMaterial({
    map: tex.barkAlbedo,
    normalMap: tex.barkNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
  });
  patchMaterial(bark, { wind: true, nearFade: 9 });
  const barkDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patchMaterial(barkDepth, { wind: true });
  return { foliage, foliageDepth, bark, barkDepth };
}

/** Material da vegetação rasteira (grama, flores, samambaias) com fade por distância. */
export function createGroundCoverMaterials(tex: GameTextures, q: QualitySettings, fade: [number, number], map: THREE.Texture = tex.foliage, atlasVariantU = 0) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0,
  });
  mat.alphaToCoverage = q.antialias;
  patchMaterial(mat, { wind: true, fade, noBackfaceFlip: true, alphaMipFix: true, translucency: 0.18, atlasVariantU }, undefined, atlasVariantU ? 'var' : '');
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
  patchMaterial(depth, { wind: true, fade, atlasVariantU }, undefined, atlasVariantU ? 'var' : '');
  return { mat, depth };
}

/** Rochas: projeção triplanar da camada de granito, musgo no topo e umidade junto à água. */
/** Nível d'água local numa textura R8 (12 m + v·20 m; 0 = sem água) cobrindo `min`..`min + size`. */
export interface WetLevel {
  tex: THREE.Texture;
  min: THREE.Vector2;
  size: THREE.Vector2;
}

export function createRockMaterial(
  tex: GameTextures,
  moss: number,
  ore?: 'gold' | 'iron' | 'aeralite' | 'sulfur',
  /** outra camada de terreno (ex.: quartzito da Chapada = terceira array, camada 2) */
  arr?: { albedo: THREE.Texture; normal: THREE.Texture; layer: number; scale?: number },
  /** rio/córregos: faixa molhada e película de algas pelo nível d'água local */
  wetLevel?: WetLevel,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, vertexColors: true });
  if (wetLevel) {
    const base = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => base.call(mat) + '-wetlvl';
  }
  const L = (arr?.layer ?? 2).toFixed(1);
  const uniforms = {
    uAlbedoArr: { value: arr?.albedo ?? tex.terrainAlbedo },
    uNormalArr: { value: arr?.normal ?? tex.terrainNormal },
    uMoss: { value: moss },
    uWetTex: { value: wetLevel?.tex ?? null },
    uWetMin: { value: wetLevel?.min ?? new THREE.Vector2() },
    uWetSize: { value: wetLevel?.size ?? new THREE.Vector2(1, 1) },
  };
  patchMaterial(mat, { stream: true }, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (wetLevel) shader.defines = { ...(shader.defines ?? {}), ROCK_WETLEVEL: '' };
    shader.vertexShader = replaceChunk(
      shader.vertexShader,
      '#include <project_vertex>',
      `#include <project_vertex>
#ifdef USE_INSTANCING
  vRockN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);
#else
  vRockN = normalize(mat3(modelMatrix) * objectNormal);
#endif`,
    );
    shader.vertexShader = 'varying vec3 vRockN;\n' + shader.vertexShader;
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray uAlbedoArr;
uniform sampler2DArray uNormalArr;
uniform float uMoss;
uniform sampler2D uWetTex; uniform vec2 uWetMin; uniform vec2 uWetSize;
varying vec3 vRockN;
vec3 rN; float rRough; float rMetal = 0.0;`,
    );
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <map_fragment>',
      `{
  vec3 wp = vWorldPosCS;
  vec3 wn = normalize(vRockN);
  vec3 bw = pow(abs(wn), vec3(4.0)); bw /= dot(bw, vec3(1.0));
  float s = 1.0 / ${(arr?.scale ?? 3.2).toFixed(2)};
  vec4 ax = texture(uAlbedoArr, vec3(wp.zy * s, ${L}));
  vec4 ay = texture(uAlbedoArr, vec3(wp.xz * s, ${L}));
  vec4 az = texture(uAlbedoArr, vec3(wp.xy * s, ${L}));
  vec4 nx = texture(uNormalArr, vec3(wp.zy * s, ${L}));
  vec4 ny = texture(uNormalArr, vec3(wp.xz * s, ${L}));
  vec4 nz = texture(uNormalArr, vec3(wp.xy * s, ${L}));
  vec3 alb = ax.rgb * bw.x + ay.rgb * bw.y + az.rgb * bw.z;
  vec2 tx = nx.xy * 2.0 - 1.0; vec2 ty = ny.xy * 2.0 - 1.0; vec2 tz = nz.xy * 2.0 - 1.0;
  rN = normalize(wn + vec3(0.0, tx.y, tx.x) * bw.x * 1.5 + vec3(ty.x, 0.0, ty.y) * bw.y * 1.5 + vec3(tz.x, tz.y, 0.0) * bw.z * 1.5);
  rRough = nx.z * bw.x + ny.z * bw.y + nz.z * bw.z;
  // musgo nas faces voltadas para cima
  float nse = texture2D(uNoise, wp.xz * 0.21).g;
  float mossK = uMoss * smoothstep(0.35, 0.8, wn.y + (nse - 0.5) * 0.7);
  vec3 mossC = mix(vec3(0.16, 0.2, 0.07), vec3(0.3, 0.34, 0.12), texture2D(uNoise, wp.xz * 1.3).r);
  alb = mix(alb, mossC, mossK);
  rRough = mix(rRough, 0.95, mossK);
  // umidade junto à água
  float wet = 1.0 - smoothstep(0.0, 0.5, wp.y);
  alb *= mix(1.0, 0.55, wet);
  rRough = mix(rRough, 0.25, wet);
#ifdef ROCK_WETLEVEL
  {
    // rio: pedra escura e brilhante junto à linha d'água (faixa irregular que a marola molha),
    // película de algas na parte submersa
    float wv = texture2D(uWetTex, (wp.xz - uWetMin) / uWetSize).r;
    float lvl = wv > 0.003 ? 12.0 + wv * 20.0 : -1e4;
    float hw = wp.y - lvl;
    float band = 0.12 + 0.3 * texture2D(uNoise, wp.xz * 0.9 + wp.y * 0.3).g;
    float wetK = 1.0 - smoothstep(0.0, band, hw);
    float sub = 1.0 - smoothstep(-0.06, 0.0, hw);
    alb *= mix(1.0, 0.58, wetK);
    rRough = mix(rRough, 0.16, wetK * (1.0 - sub * 0.5));
    vec3 algae = alb * vec3(0.62, 0.74, 0.46) + vec3(0.012, 0.022, 0.004);
    alb = mix(alb, algae, sub * smoothstep(0.2, 0.75, texture2D(uNoise, wp.xz * 2.3).b + 0.25));
  }
#endif
  ${ore === 'gold' ? `
  // veios de quartzo com ouro: faixas finas e irregulares, pontuais
  {
    float v1 = texture2D(uNoise, wp.xz * 0.11 + wp.y * 0.07).a;
    float v2 = texture2D(uNoise, vec2(wp.x + wp.z, wp.y) * 0.13).g;
    float band = 1.0 - smoothstep(0.0, 0.025, abs(v1 - 0.55 + (v2 - 0.5) * 0.25));
    float quartz = band * smoothstep(0.35, 0.6, v2);
    alb = mix(alb, vec3(0.62, 0.6, 0.55), quartz * 0.5);
    float fleck = smoothstep(0.62, 0.7, texture2D(uNoise, wp.xz * 1.7 + wp.y * 0.9).r) * band;
    float gold = clamp(quartz * smoothstep(0.55, 0.75, texture2D(uNoise, wp.zy * 0.6).b) + fleck, 0.0, 1.0);
    alb = mix(alb, vec3(0.78, 0.58, 0.2), gold * 0.85);
    rRough = mix(rRough, 0.32, gold);
    rMetal = gold * 0.85;
  }` : ''}
  ${ore === 'sulfur' ? `
  // rocha vulcânica clara com crostas amarelas de enxofre nas fendas e faces voltadas para cima
  {
    alb *= vec3(0.78, 0.74, 0.66);
    float n1 = texture2D(uNoise, wp.xz * 0.21 + wp.y * 0.11).g;
    float n2 = texture2D(uNoise, wp.xz * 1.3 + wp.y * 0.7).r;
    float crust = smoothstep(0.52, 0.68, n1 + (n2 - 0.5) * 0.35);
    alb = mix(alb, vec3(0.8, 0.68, 0.16), crust * 0.85);
    alb = mix(alb, vec3(0.92, 0.84, 0.36), crust * smoothstep(0.6, 0.8, n2) * 0.6);
    rRough = mix(rRough, 0.7, crust);
  }` : ''}
  ${ore === 'iron' ? `
  // rocha escura com oxidação (ferrugem) e veios metálicos discretos
  {
    alb *= vec3(0.62, 0.58, 0.56);
    float rust = smoothstep(0.45, 0.7, texture2D(uNoise, wp.xz * 0.09 + wp.y * 0.05).r + (texture2D(uNoise, wp.xz * 0.5).g - 0.5) * 0.3);
    alb = mix(alb, vec3(0.42, 0.21, 0.1), rust * 0.75);
    alb = mix(alb, vec3(0.55, 0.36, 0.16), rust * smoothstep(0.6, 0.8, texture2D(uNoise, wp.zy * 0.4).b) * 0.6);
    float v1 = texture2D(uNoise, vec2(wp.x - wp.z, wp.y) * 0.12).a;
    float vein = 1.0 - smoothstep(0.0, 0.05, abs(v1 - 0.5));
    alb = mix(alb, vec3(0.2, 0.19, 0.2), vein * 0.8);
    rMetal = vein * 0.6;
    rRough = mix(rRough, 0.45, vein);
  }` : ''}
  ${ore === 'aeralite' ? `
  // Aeralita: rocha cinza-azulada com veios prateados e tom verde discreto (mica e cristais)
  {
    alb *= vec3(0.8, 0.84, 0.84);
    float v1 = texture2D(uNoise, wp.xz * 0.13 + wp.y * 0.09).a;
    float v2 = texture2D(uNoise, vec2(wp.x - wp.z, wp.y) * 0.17).g;
    float vein = 1.0 - smoothstep(0.0, 0.04, abs(v1 - 0.52 + (v2 - 0.5) * 0.3));
    float glint = smoothstep(0.66, 0.74, texture2D(uNoise, wp.xz * 2.1 + wp.y * 1.3).r);
    float k = clamp(vein * 0.85 + glint * 0.5, 0.0, 1.0);
    alb = mix(alb, vec3(0.66, 0.72, 0.68), k);
    rRough = mix(rRough, 0.28, k);
    rMetal = k * 0.75;
  }` : ''}
  diffuseColor.rgb *= alb;
}`,
    );
    shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <roughnessmap_fragment>', 'float roughnessFactor = rRough;');
    shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <metalnessmap_fragment>', 'float metalnessFactor = rMetal;');
    shader.fragmentShader = replaceChunk(
      shader.fragmentShader,
      '#include <normal_fragment_maps>',
      'normal = normalize((viewMatrix * vec4(rN, 0.0)).xyz);',
    );
  });
  mat.customProgramCacheKey = () => 'rock-' + (ore ?? 'plain') + L + (arr?.scale ?? '');
  return mat;
}
