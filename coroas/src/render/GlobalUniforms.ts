import * as THREE from 'three';

/**
 * Uniforms compartilhados por referência entre todos os materiais customizados
 * (tempo, vento, sombras de nuvens). Atualizados uma vez por frame.
 */
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;

export const globalUniforms = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  /** x: escala (1/m), y/z: velocidade (uv/s), w: intensidade da sombra */
  uCloudParams: { value: new THREE.Vector4(1 / 260, 0.0045, 0.0022, 0.32) },
  /** xy: direção do vento, z: força, w: rajada */
  uWind: { value: new THREE.Vector4(0.8, 0.6, 1.0, 0.0) },
  /** streaming do mundo: raio (m) da vegetação 3D carregada em volta do foco */
  uStreamR: { value: 100000 },
  /** streaming do mundo: centro (x, z) da área carregada */
  uStreamC: { value: new THREE.Vector2(0, 0) },
  /** neblina negra da campanha (`campaign/FogOfWar`): máscara, limites (x0, z0, 1/largura, 1/altura) e liga/desliga */
  uFow: { value: WHITE as THREE.Texture },
  uFowB: { value: new THREE.Vector4(0, 0, 1, 1) },
  uFowOn: { value: 0 },
};

/** neblina de guerra: preto no inexplorado; descoberto = limpo para sempre (usa vWorldPosCS) */
export const FOW_GLSL = /* glsl */ `
uniform sampler2D uFow;
uniform vec4 uFowB;
uniform float uFowOn;
`;
export const FOW_APPLY = /* glsl */ `
if (uFowOn > 0.5) {
  // R = explorado: preto onde nunca se viu; o que já foi descoberto fica limpo para sempre
  vec2 fowUv = (vWorldPosCS.xz - uFowB.xy) * uFowB.zw;
  float fowEx = texture2D(uFow, fowUv).r;
  // uFowOn = 2 (Reino do Falcão): fora do mapa é mar aberto/horizonte, sempre à vista
  if (uFowOn > 1.5 && (fowUv.x < 0.0 || fowUv.y < 0.0 || fowUv.x > 1.0 || fowUv.y > 1.0)) fowEx = 1.0;
  gl_FragColor.rgb *= smoothstep(0.05, 0.95, fowEx);
}
`;
/** liga a neblina negra a um shader já patcheado (com vWorldPosCS no fragmento) */
export function applyFow(shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }, anchor = '#include <premultiplied_alpha_fragment>') {
  shader.uniforms.uFow = globalUniforms.uFow;
  shader.uniforms.uFowB = globalUniforms.uFowB;
  shader.uniforms.uFowOn = globalUniforms.uFowOn;
  shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <common>', '#include <common>\n' + FOW_GLSL);
  shader.fragmentShader = replaceChunk(shader.fragmentShader, anchor, FOW_APPLY + anchor);
}

/** GLSL comum injetado nos fragment shaders. */
export const CLOUD_SHADOW_GLSL = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform vec4 uCloudParams;
float cloudShadow(vec3 wp) {
  vec2 uv = wp.xz * uCloudParams.x + uTime * uCloudParams.yz;
  float c = texture2D(uNoise, uv).b;
  return 1.0 - uCloudParams.w * smoothstep(0.5, 0.7, c);
}
`;

/** Aplica sombra de nuvens à luz direta (após o cálculo de luzes). */
export const CLOUD_SHADOW_APPLY = /* glsl */ `
{
  float cs = cloudShadow(vWorldPosCS);
  reflectedLight.directDiffuse *= cs;
  reflectedLight.directSpecular *= cs;
}
`;

/** GLSL de vento para vértices (usa uTime/uWind). */
export const WIND_GLSL = /* glsl */ `
uniform float uTime;
uniform vec4 uWind;
// deslocamento de vento: "bend" = flexibilidade (0 no chão/tronco, 1 nas pontas)
vec3 windOffset(vec3 worldPos, float bend, float phase) {
  vec2 dir = uWind.xy;
  float t = uTime;
  float gust = 0.55 + 0.45 * sin(t * 0.35 + worldPos.x * 0.013 + worldPos.z * 0.011);
  float sway = sin(t * 1.25 + phase) * 0.6 + sin(t * 2.1 + phase * 1.7) * 0.25;
  float flutter = sin(t * 7.0 + phase * 3.1 + worldPos.y * 1.7) * 0.12;
  float amp = uWind.z * bend * gust;
  return vec3(dir.x, 0.0, dir.y) * (sway * amp) + vec3(flutter, flutter * 0.4, -flutter) * amp * 0.5;
}
`;

/** Ajuda para patchear shaders com verificação (falha explícita se o chunk mudar). */
export function replaceChunk(src: string, find: string, replace: string): string {
  if (!src.includes(find)) throw new Error(`Shader chunk não encontrado: ${find}`);
  return src.replace(find, replace);
}
