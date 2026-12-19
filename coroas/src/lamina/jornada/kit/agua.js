// Lâmina · Jornada — kit de água: riachos de montanha, rio fundo, cachoeira sagrada e lago.
//
// Feito para rodar no celular: nada de passes de reflexo planar nem de textura de profundidade.
//  · A profundidade é um atributo por vértice (`depth`): raso nas margens, fundo no meio. Com
//    `heightAt` o kit mede a lâmina d'água real sobre o terreno e funde a borda com ele.
//  · Reflexo sem ambiente: gradiente de céu + faixa escura de mata no horizonte + brilho do sol.
//  · Transparência real: na parte rasa o leito (o terreno do chamador) aparece através da água;
//    na parte funda a água escurece para verde-azulado.
//  · As normais rolam ao longo da curva do rio (UV em metros: u atravessa, v segue a corrente) com
//    a técnica de "flow map" em duas fases, que aceita velocidades diferentes sem esticar.
//  · Espuma procedural nas margens, nas corredeiras e em volta das pedras (anel + esteira em V).
//  · Cachoeira: cortina parabólica (abaulada no lábio) cujo ruído é amostrado no "tempo de
//    soltura" da água, de modo que os fios caem com a aceleração física e se alongam na queda.
//    Base com espuma revolta, respingos e névoa animados inteiramente na GPU.
//
// Unidades: metros, +Y para cima. Os objetos são construídos em coordenadas de mundo (deixe o
// `object` sem transformação para `waterAt` continuar valendo).
import * as T from "three";

const BASE = import.meta.env?.BASE_URL ?? "./";
const asset = (p) => (typeof window !== "undefined" && window.assetPath?.(p)) || p;

// ------------------------------------------------------------------------------------- estilo
/** Cores e parâmetros padrão. Altere e chame `applyWaterStyle()` para propagar. */
export const WATER_STYLE = {
  shallow: "#4a9282", // tinta da água rasa (escura: tinge o leito em vez de leitosar)
  deep: "#06221f", // cor da água funda
  foam: "#f4f8f6",
  skyZenith: "#5f93c9",
  skyHorizon: "#c8dbe3",
  treeLine: "#1f2c1c", // reflexo da mata na linha do horizonte
  treeLineAmount: 0.85, // 0 = só céu; 1 = margens bem escuras no reflexo
  treeLineHeight: 0.6, // até que altura (seno do ângulo) a mata cobre o céu refletido
  ambient: "#7f97a0", // luz difusa que ilumina o corpo da água
  sunDirection: [0.45, 0.75, 0.35],
  sunColor: "#fff1dc",
  sunIntensity: 2.6,
  absorption: 0.85, // opacidade por metro de caminho dentro da água
  colorAbsorption: 0.85, // quão rápido a cor vai de rasa a funda (por metro)
  alphaShallow: 0.05, // água rasa quase invisível: leito aparece
  alphaDeep: 0.96,
  normalTile: 3.4, // metros por repetição da textura de normais
  normalStrength: 0.95,
  flowCycle: 1.6, // segundos por ciclo do flow map
  chop: 0.07, // altura (m) das ondas estacionárias nas corredeiras
  specPower: 420,
  specStrength: 2.2,
  fresnelMax: 0.8,
  caustics: 0.6,
  shoreFoam: 0.55,
  rapidsFoam: 1.0,
  rockFoam: 1.0,
  lakeShoreFoam: 0.22,
  fallColor: "#eef4f3", // cortina aerada
  fallTint: "#86b9b0", // água lisa no lábio
  wadeDepth: 0.75, // até quanto a água é "rasa" (atravessável) para waterAt().shallow
  lowQuality: false, // celulares fracos: menos amostras e sem cáusticas
};

// ---------------------------------------------------------------------------- ruído procedural
function hash(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
function vnoise(x, y, period, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = fade(x - ix), fy = fade(y - iy);
  const w = (i) => ((i % period) + period) % period;
  const a = hash(w(ix), w(iy), seed), b = hash(w(ix + 1), w(iy), seed);
  const c = hash(w(ix), w(iy + 1), seed), d = hash(w(ix + 1), w(iy + 1), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u, v, base, oct, seed) {
  let s = 0, amp = 0.5, tot = 0, f = base;
  for (let o = 0; o < oct; o++) {
    s += vnoise(u * f, v * f, f, seed + o * 17) * amp;
    tot += amp;
    amp *= 0.5;
    f *= 2;
  }
  return s / tot;
}
function voronoi(u, v, cells, seed) {
  const x = u * cells, y = v * cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j;
      const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
      const px = cx + hash(wx, wy, seed), py = cy + hash(wx, wy, seed + 5);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  return [f1, f2];
}
function normalize01(a) {
  let lo = Infinity, hi = -Infinity;
  for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = 1 / (hi - lo || 1);
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k;
  return a;
}
function dataTex(data, N) {
  const t = new T.DataTexture(data, N, N, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
// RGBA: R = fbm grosso, G = F2-F1 (rede de cáusticas), B = fbm fino, A = bolhas (F1 celular).
function makeNoise(N = 256) {
  const R = new Float32Array(N * N), G = new Float32Array(N * N), B = new Float32Array(N * N), A = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, i = y * N + x;
      R[i] = fbm(u, v, 4, 5, 11);
      B[i] = fbm(u, v, 16, 3, 41);
      const [f1, f2] = voronoi(u, v, 9, 3);
      G[i] = f2 - f1;
      const [b1] = voronoi(u, v, 22, 7);
      A[i] = 1 - b1;
    }
  normalize01(R); normalize01(G); normalize01(B); normalize01(A);
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = R[i] * 255; d[i * 4 + 1] = G[i] * 255; d[i * 4 + 2] = B[i] * 255; d[i * 4 + 3] = A[i] * 255;
  }
  return { tex: dataTex(d, N), R, B, N };
}
// Normal de reserva (até a textura carregar, ou se ela falhar): derivada do ruído.
function makeFallbackNormal({ R, B, N }) {
  const d = new Uint8Array(N * N * 4);
  const h = (x, y) => { const i = ((y + N) % N) * N + ((x + N) % N); return R[i] * 0.6 + B[i] * 0.4; };
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * 6, dy = (h(x, y + 1) - h(x, y - 1)) * 6;
      const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  return dataTex(d, N);
}

// ------------------------------------------------------------------------- recursos partilhados
let S = null;
function shared() {
  if (S) return S;
  const noise = makeNoise(256);
  const fallback = makeFallbackNormal(noise);
  const u = (value) => ({ value });
  const U = {
    uNormal: u(fallback), uNoise: u(noise.tex),
    uTimeV: u(0), uT4: u(0), uPhase: u(new T.Vector3(0, 0.5, 1)), uCycle: u(1.6), uCaus: u(new T.Vector4()),
    uSunDir: u(new T.Vector3(0.45, 0.75, 0.35).normalize()), uSunColor: u(new T.Color(1, 1, 1)),
    uAmbient: u(new T.Color()), uSkyZenith: u(new T.Color()), uSkyHorizon: u(new T.Color()), uTreeLine: u(new T.Color()),
    uTreeLineAmt: u(0.7), uTreeLineH: u(0.4), uShallow: u(new T.Color()), uDeep: u(new T.Color()), uFoamColor: u(new T.Color()),
    uAbsorb: u(1), uAbsorbColor: u(0.7), uAlphaShallow: u(0.1), uAlphaDeep: u(0.95), uTile: u(3.4), uNStrength: u(0.5),
    uSpecPower: u(200), uSpecAmt: u(2), uFresMax: u(0.9), uCaustics: u(0.5), uChop: u(0.07),
    uFallColor: u(new T.Color()), uFallTint: u(new T.Color()),
  };
  S = { U, noise: noise.tex, fallback, loading: null, lastT: NaN };
  applyWaterStyle();
  return S;
}

/** Recarrega `WATER_STYLE` nos uniforms partilhados (todas as águas mudam juntas). */
export function applyWaterStyle(style = WATER_STYLE) {
  const { U } = shared();
  U.uShallow.value.set(style.shallow); U.uDeep.value.set(style.deep); U.uFoamColor.value.set(style.foam);
  U.uSkyZenith.value.set(style.skyZenith); U.uSkyHorizon.value.set(style.skyHorizon); U.uTreeLine.value.set(style.treeLine);
  U.uTreeLineAmt.value = style.treeLineAmount; U.uTreeLineH.value = style.treeLineHeight; U.uAmbient.value.set(style.ambient);
  U.uAbsorb.value = style.absorption; U.uAbsorbColor.value = style.colorAbsorption;
  U.uAlphaShallow.value = style.alphaShallow; U.uAlphaDeep.value = style.alphaDeep;
  U.uTile.value = style.normalTile; U.uNStrength.value = style.normalStrength; U.uCycle.value = style.flowCycle;
  U.uSpecPower.value = style.specPower; U.uSpecAmt.value = style.specStrength; U.uFresMax.value = style.fresnelMax;
  U.uCaustics.value = style.caustics; U.uChop.value = style.chop;
  U.uFallColor.value.set(style.fallColor); U.uFallTint.value.set(style.fallTint);
  setWaterSun({ direction: style.sunDirection, color: style.sunColor, intensity: style.sunIntensity });
}

/**
 * Define o sol usado no brilho especular e na iluminação da água.
 * Aceita uma `DirectionalLight` (usa posição − alvo, cor × intensidade) ou
 * `{ direction: Vector3|[x,y,z], color, intensity }`.
 */
export function setWaterSun(sun) {
  if (!sun) return;
  const { U } = shared();
  if (sun.isDirectionalLight) {
    const tp = sun.target ? sun.target.getWorldPosition(_v) : _v.set(0, 0, 0);
    U.uSunDir.value.copy(sun.getWorldPosition(_v2)).sub(tp).normalize();
    U.uSunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    return;
  }
  if (sun.direction) {
    const d = sun.direction;
    if (Array.isArray(d)) U.uSunDir.value.set(d[0], d[1], d[2]).normalize();
    else U.uSunDir.value.copy(d).normalize();
  }
  if (sun.color !== undefined || sun.intensity !== undefined)
    U.uSunColor.value.set(sun.color ?? "#ffffff").multiplyScalar(sun.intensity ?? 1);
}
const _v = new T.Vector3(), _v2 = new T.Vector3();

// Avança o relógio partilhado. Tempos são embrulhados na CPU para a GPU nunca ver números grandes.
function tick(t) {
  const s = shared();
  if (s.lastT === t) return;
  s.lastT = t;
  const U = s.U;
  U.uTimeV.value = t % 3600;
  U.uT4.value = ((t % 4) + 4) % 4; // as escalas temporais da cachoeira são múltiplos de 1/4 → período 4 s
  const ph0 = (((t / U.uCycle.value) % 1) + 1) % 1;
  U.uPhase.value.set(ph0, (ph0 + 0.5) % 1, Math.abs(1 - 2 * ph0));
  const w = (x) => ((x % 1) + 1) % 1;
  U.uCaus.value.set(w(t * 0.021), w(t * 0.013), w(-t * 0.017), w(t * 0.024));
}

/** Carrega a textura de normais partilhada. Pode ser chamada várias vezes. */
export async function loadWater({ anisotropy = 4 } = {}) {
  const s = shared();
  if (!s.loading)
    s.loading = new T.TextureLoader()
      .loadAsync(asset(`${BASE}textures/water_normal.webp`))
      .then((tex) => {
        tex.wrapS = tex.wrapT = T.RepeatWrapping;
        tex.anisotropy = anisotropy;
        s.U.uNormal.value = tex;
        return tex;
      })
      .catch((e) => {
        console.warn("agua: water_normal.webp falhou, usando normal procedural", e);
        return s.fallback;
      });
  await s.loading;
  return { normal: s.U.uNormal.value, noise: s.noise };
}

// --------------------------------------------------------------------------- shader da água
const WATER_VS = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uTimeV;
uniform float uChop;
attribute vec2 aCoord;   // (u em metros através, v em metros ao longo da corrente)
attribute vec3 aTan;     // direção da corrente (mundo)
attribute vec4 aInfo;    // profundidade, corredeira, velocidade, distância à margem
attribute vec2 aInfo2;   // lâmina real sobre o terreno, u 0..1
varying vec2 vCoord;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vT;
varying vec4 vInfo;
varying vec2 vInfo2;
void main() {
  vec3 p = position;
  float r = aInfo.y;
  float inner = smoothstep(0.15, 1.2, aInfo.w);
  // ondas estacionárias das corredeiras (pulsam no lugar, não descem com a corrente)
  float w1 = sin(aCoord.y * 2.3 + aCoord.x * 1.1) * cos(uTimeV * 2.1 + aCoord.x * 0.7);
  float w2 = sin(aCoord.y * 4.1 - aCoord.x * 2.6 - uTimeV * 3.3);
  p.y += uChop * r * inner * (w1 * 0.65 + w2 * 0.35);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vT = normalize(mat3(modelMatrix) * aTan);
  vCoord = aCoord;
  vInfo = aInfo;
  vInfo2 = aInfo2;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const WATER_FS = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uNormal;
uniform sampler2D uNoise;
uniform vec3 uPhase;
uniform float uCycle;
uniform vec4 uDrift;
uniform vec4 uCaus;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uTreeLine;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uFoamColor;
uniform float uTreeLineAmt;
uniform float uTreeLineH;
uniform float uAbsorb;
uniform float uAbsorbColor;
uniform float uAlphaShallow;
uniform float uAlphaDeep;
uniform float uTile;
uniform float uNStrength;
uniform float uSpecPower;
uniform float uSpecAmt;
uniform float uFresMax;
uniform float uCaustics;
uniform float uShoreFoam;
uniform float uRapidsFoam;
uniform float uOpacity;
#ifdef ROCKS
uniform vec4 uRocks[ROCKS];
#endif
varying vec2 vCoord;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vT;
varying vec4 vInfo;
varying vec2 vInfo2;

vec2 nrm(vec2 uv) { return texture2D(uNormal, uv).xy * 2.0 - 1.0; }

void main() {
  float depth = max(vInfo.x, 0.0);
  float rapids = clamp(vInfo.y, 0.0, 1.0);
  float speed = vInfo.z;
  float wet = vInfo2.x;
  vec2 c = vCoord;

  // ---- flow map em duas fases, com fase deslocada por ruído para não pulsar em uníssono
#ifndef LOWQ
  float jit = texture2D(uNoise, c * 0.021).r;
#else
  float jit = 0.0;
#endif
  float ph0 = fract(uPhase.x + jit);
  float ph1 = fract(ph0 + 0.5);
  float bl = abs(1.0 - 2.0 * ph0);
  float o0 = speed * ph0 * uCycle;
  float o1 = speed * ph1 * uCycle;

  vec2 uvA = c / uTile + uDrift.xy;
  vec2 nA = mix(nrm(uvA - vec2(0.0, o0 / uTile)), nrm(uvA - vec2(0.0, o1 / uTile)), bl);
#ifndef LOWQ
  float tB = uTile * 0.23;
  vec2 uvB = c / tB + uDrift.zw + vec2(0.13, 0.29);
  vec2 nB = mix(nrm(uvB - vec2(0.0, o0 / tB)), nrm(uvB - vec2(0.0, o1 / tB)), bl);
  vec2 nxy = nA * 0.7 + nB * 0.5;
#else
  vec2 nxy = nA;
#endif
  nxy *= uNStrength * (1.0 + rapids * 1.8 + min(speed, 3.0) * 0.12);

  vec3 N = normalize(vN);
  vec3 Tn = normalize(vT - N * dot(vT, N));
  vec3 Bn = cross(Tn, N);
  vec3 n = normalize(N + Bn * nxy.x + Tn * nxy.y);

  vec3 V = normalize(cameraPosition - vWorld);
  float NdV = max(dot(n, V), 0.0);
  float F = min(0.02 + 0.98 * pow(1.0 - NdV, 5.0), uFresMax);
  vec3 R = reflect(-V, n);
  float ry = max(R.y, 0.0);
  vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(ry, 0.55));
#ifndef LOWQ
  // silhueta recortada da mata refletida: as ondulações a quebram de forma visível
  float az = atan(R.z, R.x) * 0.6366;
  float tlh = uTreeLineH * (0.45 + 0.75 * texture2D(uNoise, vec2(az * 2.0, 0.37)).b);
#else
  float tlh = uTreeLineH;
#endif
  sky = mix(sky, uTreeLine, uTreeLineAmt * (1.0 - smoothstep(tlh * 0.55, tlh, ry)));

  vec3 L = normalize(uSunDir);
  float sunUp = clamp(L.y * 4.0, 0.0, 1.0);
  float rl = max(dot(R, L), 0.0);
  vec3 spec = uSunColor * (pow(rl, uSpecPower) * uSpecAmt + pow(rl, 18.0) * 0.035) * sunUp;

  // ---- corpo da água: Beer-Lambert falso com a profundidade por vértice
  float gN = max(dot(N, V), 0.12);
  float path = depth * (0.55 + 0.45 / gN);
  float absorb = 1.0 - exp(-path * uAbsorb);
  vec3 light = uAmbient + uSunColor * max(L.y, 0.0) * 0.32;
  vec3 body = mix(uShallow, uDeep, 1.0 - exp(-depth * uAbsorbColor)) * light;
  float aBody = mix(uAlphaShallow, uAlphaDeep, absorb);
  // água aerada da corredeira: mais clara e opaca
  body = mix(body, uShallow * light * 1.25, rapids * 0.35);
  aBody = max(aBody, rapids * 0.45 * smoothstep(0.05, 0.3, depth));

  vec3 col = F * sky + (1.0 - F) * aBody * body; // pré-multiplicado
  float alpha = 1.0 - (1.0 - F) * (1.0 - aBody);

#ifndef LOWQ
  // ---- cáusticas no leito, com paralaxe (parecem estar no fundo, não na superfície)
  vec2 bed = vWorld.xz - V.xz / max(V.y, 0.25) * depth * 0.75;
  vec2 wob = (texture2D(uNoise, bed * 0.08 + uCaus.yx).rb - 0.5) * 0.5;
  float c1 = 1.0 - smoothstep(0.0, 0.1, texture2D(uNoise, bed * 0.43 + wob + uCaus.xy).g);
  float c2 = 1.0 - smoothstep(0.0, 0.1, texture2D(uNoise, bed * 0.37 - wob + uCaus.zw).g);
  float caus = c1 * c2 * 1.6 + (c1 + c2) * 0.22;
  float causK = caus * uCaustics * (1.0 - absorb) * sunUp * smoothstep(0.03, 0.25, depth) * (1.0 - F);
  col += uSunColor * causK * 0.07;
  alpha = min(1.0, alpha + causK * 0.03);
#endif

  // ---- espuma
  vec2 fc = vec2(c.x * 0.55, c.y * 0.17); // esticada ao longo da corrente: estrias
  float fs = 0.17;
  vec4 f0 = texture2D(uNoise, fc - vec2(0.0, o0 * fs));
  vec4 f1 = texture2D(uNoise, fc - vec2(0.0, o1 * fs) + vec2(0.5, 0.25));
  vec4 fn = mix(f0, f1, bl);
  float fnoise = fn.r * 0.55 + fn.b * 0.45;
  float shore = (1.0 - smoothstep(0.0, 0.07 + rapids * 0.1, wet)) * uShoreFoam;
  float rap = rapids * uRapidsFoam * (0.42 + 0.22 * smoothstep(0.5, 3.0, speed));
  float rock = 0.0;
#ifdef ROCKS
  for (int i = 0; i < ROCKS; i++) {
    vec4 rk = uRocks[i];
    vec2 d = c - rk.xy;
    float rr = rk.z;
    // contorno irregular: a distância é deformada pelo ruído da espuma
    float dist = length(d) + (fn.r - 0.5) * rr * 0.9 + (fn.b - 0.5) * 0.25;
    float up = 1.0 + 0.6 * smoothstep(0.0, -rr, d.y); // almofada a montante
    float ring = mix(0.5, 1.0, smoothstep(rr * 0.3, rr * 0.9, dist)) * (1.0 - smoothstep(rr * 0.9, rr + (0.14 + 0.22 * rk.w) * up, dist)) * 0.85;
  #ifdef WAKE
    float down = max(d.y, 0.0);
    float fall = step(0.0, d.y) * exp(-down / (rr * 5.0 + 2.5));
    float hw = rr * (0.8 + 0.1 * down);
    float core = 1.0 - smoothstep(hw * 0.35, hw, abs(d.x));
    float vline = 1.0 - smoothstep(0.0, 0.16 + 0.03 * down, abs(abs(d.x) - (rr * 0.85 + 0.3 * down)));
    ring = max(ring, fall * max(core * 0.55, vline * 0.5));
  #endif
    rock = max(rock, ring * min(rk.w, 1.0));
  }
#endif
  float mask = clamp(max(max(shore, rap), rock), 0.0, 1.25);
  float foam = smoothstep(1.0 - mask, 1.0 - mask + 0.3, fnoise + fn.a * 0.18 * mask);
  foam *= 0.62 + 0.38 * smoothstep(0.15, 0.55, fn.a);
  vec3 fcol = uFoamColor * (uAmbient * 1.1 + uSunColor * max(L.y, 0.0) * 0.55) * (0.82 + 0.18 * fn.b);
  col = col * (1.0 - foam) + fcol * foam;
  alpha = alpha * (1.0 - foam) + foam * 0.96;
  spec *= 1.0 - foam;

  col += spec;
  alpha = min(1.0, alpha + dot(spec, vec3(0.3)) * 0.5);

  // ---- borda: funde com o terreno onde a lâmina some
  float edge = smoothstep(-0.005, 0.035, wet);
  col *= edge;
  alpha *= edge * uOpacity;
  col *= uOpacity;

  gl_FragColor = vec4(col / max(alpha, 0.001), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function waterMaterial({ rocks = [], wake = true, shoreFoam, rapidsFoam }) {
  const { U } = shared();
  const uniforms = {
    ...U,
    ...T.UniformsUtils.clone(T.UniformsLib.fog),
    uDrift: { value: new T.Vector4() },
    uShoreFoam: { value: shoreFoam },
    uRapidsFoam: { value: rapidsFoam },
    uOpacity: { value: 1 },
  };
  const defines = {};
  if (rocks.length) {
    defines.ROCKS = rocks.length;
    uniforms.uRocks = { value: rocks.map((r) => new T.Vector4(r[0], r[1], r[2], r[3])) };
    if (wake) defines.WAKE = 1;
  }
  if (WATER_STYLE.lowQuality) defines.LOWQ = 1;
  return new T.ShaderMaterial({
    name: "agua",
    uniforms,
    defines,
    vertexShader: WATER_VS,
    fragmentShader: WATER_FS,
    transparent: true,
    depthWrite: false,
    fog: true,
    side: T.DoubleSide,
  });
}

// ------------------------------------------------------------------------------------- rio
const DEF = { w: 4, y: 0, depth: 0.6, flow: 0.8, rapids: 0 };

/**
 * Rio/riacho em faixa seguindo uma linha central (Catmull-Rom).
 * @param {object} a
 * @param {Array<{x:number,z:number,w?:number,y?:number,depth?:number,flow?:number,rapids?:number}>} a.points
 * @param {(x:number,z:number)=>number} [a.heightAt] altura do terreno (funde as margens)
 * @param {object} [a.opts]
 */
export function createRiver({ points, heightAt = null, opts = {} } = {}) {
  if (!points || points.length < 2) throw new Error("createRiver: precisa de pelo menos 2 pontos");
  shared();
  const o = {
    step: 0.6, // metros entre linhas da malha ao longo da corrente
    across: 0, // vértices através (0 = automático, ~0.45 m)
    overlap: heightAt ? 1.0 : 0, // quanto a faixa entra sob a margem (m)
    smoothing: 1, // suavização das tangentes (× meia largura)
    chunkLength: 70, // metros por pedaço (culling + lista de pedras por pedaço)
    depthSource: heightAt ? "min" : "profile", // "profile" | "terrain" | "min"
    profilePower: 0.8, // forma do perfil de profundidade (1 − x²)^p
    bankSlowdown: 0.65, // a corrente perde até 65% de velocidade junto à margem
    rocks: [], // [{ x, z, r, strength? }]
    rockFoam: WATER_STYLE.rockFoam,
    shoreFoam: WATER_STYLE.shoreFoam,
    rapidsFoam: WATER_STYLE.rapidsFoam,
    wake: true,
    yOffset: 0,
    renderOrder: 0,
    ...opts,
  };
  const P = points.map((p) => ({ ...DEF, ...p }));
  const n = P.length;
  const curve = new T.CatmullRomCurve3(P.map((p) => new T.Vector3(p.x, 0, p.z)), false, "centripetal");
  const scalar = (key, t) => {
    const f = t * (n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    const u = f - i;
    const p0 = P[Math.max(0, i - 1)][key], p1 = P[i][key], p2 = P[i + 1][key], p3 = P[Math.min(n - 1, i + 2)][key];
    const u2 = u * u, u3 = u2 * u;
    const v = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
    return Math.min(Math.max(p1, p2), Math.max(Math.min(p1, p2), v)); // monotônico entre vizinhos
  };

  // amostragem densa e reamostragem por comprimento de arco
  const M = (n - 1) * 32;
  const dense = [], lens = [0];
  for (let i = 0; i <= M; i++) dense.push(curve.getPoint(i / M));
  for (let i = 1; i <= M; i++) lens.push(lens[i - 1] + dense[i].distanceTo(dense[i - 1]));
  const total = lens[M];
  const rowsN = Math.max(2, Math.ceil(total / o.step) + 1);
  const rows = [];
  let k = 0;
  for (let r = 0; r < rowsN; r++) {
    const L = (r / (rowsN - 1)) * total;
    while (k < M - 1 && lens[k + 1] < L) k++;
    const f = (L - lens[k]) / (lens[k + 1] - lens[k] || 1);
    const t = (k + f) / M;
    const p = dense[k].clone().lerp(dense[k + 1], f);
    rows.push({
      x: p.x, z: p.z, v: L, t,
      w: Math.max(0.2, scalar("w", t)), y: scalar("y", t) + o.yOffset, depth: Math.max(0, scalar("depth", t)),
      flow: Math.max(0, scalar("flow", t)), rapids: Math.min(1, Math.max(0, scalar("rapids", t))),
    });
  }
  // tangentes suavizadas numa janela ~meia largura (evita que a faixa se dobre na curva interna)
  const ds = total / (rowsN - 1);
  for (let r = 0; r < rowsN; r++) {
    const win = Math.max(1, Math.round((rows[r].w * 0.5 * o.smoothing) / ds));
    const a = rows[Math.max(0, r - win)], b = rows[Math.min(rowsN - 1, r + win)];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    rows[r].tx = tx / l; rows[r].tz = tz / l;
    const a1 = rows[Math.max(0, r - 1)], b1 = rows[Math.min(rowsN - 1, r + 1)];
    rows[r].dy = (b1.y - a1.y) / Math.max(1e-3, b1.v - a1.v);
  }

  let maxW = 0;
  for (const r of rows) maxW = Math.max(maxW, r.w);
  const nA = o.across || Math.min(32, Math.max(10, Math.ceil((maxW + 2 * o.overlap) / 0.45)));

  const profile = (s, w) => {
    const x = Math.abs(s) / (w * 0.5);
    return x >= 1 ? 0 : Math.pow(1 - x * x, o.profilePower);
  };
  const depthAt = (dp, wet) => {
    if (!heightAt || o.depthSource === "profile") return dp;
    const real = Math.max(0, wet);
    return o.depthSource === "terrain" ? real : Math.min(dp, real);
  };
  const speedAt = (flow, pr) => flow * (1 - o.bankSlowdown + o.bankSlowdown * Math.sqrt(pr));

  // vértices
  const VN = rowsN * (nA + 1);
  const pos = new Float32Array(VN * 3), coord = new Float32Array(VN * 2), tan = new Float32Array(VN * 3);
  const info = new Float32Array(VN * 4), info2 = new Float32Array(VN * 2);
  for (let r = 0; r < rowsN; r++) {
    const R = rows[r];
    const rx = -R.tz, rz = R.tx; // direita = tangente × cima
    const half = R.w * 0.5 + o.overlap;
    const tl = Math.hypot(1, R.dy);
    for (let j = 0; j <= nA; j++) {
      const i = r * (nA + 1) + j;
      const s = -half + (j / nA) * 2 * half;
      const x = R.x + rx * s, z = R.z + rz * s;
      const pr = profile(s, R.w);
      const bank = R.w * 0.5 - Math.abs(s);
      const wet = heightAt ? R.y - heightAt(x, z) : bank * 0.35;
      pos.set([x, R.y, z], i * 3);
      coord.set([s, R.v], i * 2);
      tan.set([R.tx / tl, R.dy / tl, R.tz / tl], i * 3);
      info.set([depthAt(R.depth * pr, wet), R.rapids, speedAt(R.flow, pr), bank], i * 4);
      info2.set([wet, s / R.w + 0.5], i * 2);
    }
  }

  // pedras → coordenadas (s, v) da faixa
  const project = (x, z) => {
    let best = null;
    for (let r = 0; r < rowsN - 1; r++) {
      const a = rows[r], b = rows[r + 1];
      const ex = b.x - a.x, ez = b.z - a.z, el = ex * ex + ez * ez || 1;
      const f = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / el));
      const px = a.x + ex * f, pz = a.z + ez * f;
      const d2 = (x - px) ** 2 + (z - pz) ** 2;
      if (!best || d2 < best.d2) best = { d2, r, f, px, pz };
    }
    const a = rows[best.r], b = rows[best.r + 1], f = best.f;
    const tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f;
    const s = (x - best.px) * -tz + (z - best.pz) * tx;
    const lerp = (key) => a[key] + (b[key] - a[key]) * f;
    return { s, v: lerp("v"), w: lerp("w"), flow: lerp("flow"), rapids: lerp("rapids") };
  };
  const rocks = [];
  for (const rk of o.rocks) {
    const p = project(rk.x, rk.z);
    if (Math.abs(p.s) > p.w * 0.5 + rk.r) continue;
    const pr = profile(Math.min(Math.abs(p.s), p.w * 0.49), p.w);
    const sp = speedAt(p.flow, pr);
    const str = (rk.strength ?? 1) * o.rockFoam * Math.min(1.3, Math.max(0.3, 0.4 + sp * 0.28 + p.rapids * 0.5));
    rocks.push({ s: p.s, v: p.v, r: rk.r, str });
  }

  // pedaços
  const group = new T.Group();
  group.name = "rio";
  const materials = [];
  const rowsPerChunk = Math.max(4, Math.round(o.chunkLength / ds));
  for (let r0 = 0; r0 < rowsN - 1; r0 += rowsPerChunk) {
    const r1 = Math.min(rowsN - 1, r0 + rowsPerChunk);
    const a = r0 * (nA + 1), b = (r1 + 1) * (nA + 1);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos.slice(a * 3, b * 3), 3));
    g.setAttribute("aCoord", new T.BufferAttribute(coord.slice(a * 2, b * 2), 2));
    g.setAttribute("aTan", new T.BufferAttribute(tan.slice(a * 3, b * 3), 3));
    g.setAttribute("aInfo", new T.BufferAttribute(info.slice(a * 4, b * 4), 4));
    g.setAttribute("aInfo2", new T.BufferAttribute(info2.slice(a * 2, b * 2), 2));
    const idx = [];
    for (let r = 0; r < r1 - r0; r++)
      for (let j = 0; j < nA; j++) {
        const i0 = r * (nA + 1) + j, i1 = i0 + 1, i2 = i0 + nA + 1, i3 = i2 + 1;
        idx.push(i0, i1, i2, i1, i3, i2);
      }
    g.setIndex(idx);
    g.computeVertexNormals();
    // normais para cima (a ordem dos índices pode inverter conforme o sentido)
    const nr = g.attributes.normal;
    for (let i = 0; i < nr.count; i++) if (nr.getY(i) < 0) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
    g.computeBoundingSphere();
    const vA = rows[r0].v, vB = rows[r1].v;
    const local = rocks
      .filter((k) => k.v + k.r + 1 >= vA - (o.wake ? k.r * 5 + 2.5 : 0) * 3 && k.v - k.r - 1 <= vB)
      .map((k) => [k.s, k.v, k.r, k.str]);
    const mat = waterMaterial({ rocks: local, wake: o.wake, shoreFoam: o.shoreFoam, rapidsFoam: o.rapidsFoam });
    materials.push(mat);
    const mesh = new T.Mesh(g, mat);
    mesh.renderOrder = o.renderOrder;
    mesh.name = `rio-${r0}`;
    group.add(mesh);
  }

  // consulta espacial: grade de segmentos
  const CELL = 6;
  const grid = new Map();
  const key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  for (let r = 0; r < rowsN - 1; r++) {
    const a = rows[r], b = rows[r + 1];
    const pad = Math.max(a.w, b.w) * 0.5 + o.overlap + 0.5;
    const x0 = Math.floor((Math.min(a.x, b.x) - pad) / CELL), x1 = Math.floor((Math.max(a.x, b.x) + pad) / CELL);
    const z0 = Math.floor((Math.min(a.z, b.z) - pad) / CELL), z1 = Math.floor((Math.max(a.z, b.z) + pad) / CELL);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const kk = key(cx, cz);
        if (!grid.has(kk)) grid.set(kk, []);
        grid.get(kk).push(r);
      }
  }
  function waterAt(x, z) {
    const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return null;
    let best = null;
    for (const r of list) {
      const a = rows[r], b = rows[r + 1];
      const ex = b.x - a.x, ez = b.z - a.z, el = ex * ex + ez * ez || 1;
      const fr = ((x - a.x) * ex + (z - a.z) * ez) / el;
      const f = Math.min(1, Math.max(0, fr));
      const px = a.x + ex * f, pz = a.z + ez * f;
      const d2 = (x - px) ** 2 + (z - pz) ** 2;
      if (!best || d2 < best.d2) best = { d2, r, f, fr, px, pz };
    }
    // além das pontas do rio não há rio
    if ((best.r === 0 && best.fr < 0) || (best.r === rowsN - 2 && best.fr > 1)) return null;
    const a = rows[best.r], b = rows[best.r + 1], f = best.f;
    const L = (key2) => a[key2] + (b[key2] - a[key2]) * f;
    let tx = L("tx"), tz = L("tz");
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    const s = (x - best.px) * -tz + (z - best.pz) * tx;
    const w = L("w"), y = L("y");
    if (Math.abs(s) > w * 0.5 + o.overlap) return null;
    let wet = (w * 0.5 - Math.abs(s)) * 0.35;
    if (heightAt) wet = y - heightAt(x, z);
    if (wet <= 0 || (!heightAt && Math.abs(s) > w * 0.5)) return null;
    const pr = profile(s, w);
    const depth = depthAt(L("depth") * pr, wet);
    const sp = speedAt(L("flow"), pr);
    return {
      y, depth, flow: [tx * sp, tz * sp], speed: sp, rapids: L("rapids"),
      shallow: depth <= WATER_STYLE.wadeDepth, u: s / w + 0.5, s, v: L("v"), kind: "river",
    };
  }

  let tris = 0;
  group.traverse((m) => m.isMesh && (tris += m.geometry.index.count / 3));
  group.userData.water = { kind: "river", length: total, triangles: tris };
  return {
    object: group,
    length: total,
    rows,
    update(t, camera, sun) {
      tick(t);
      if (sun) setWaterSun(sun);
    },
    waterAt,
    dispose() {
      group.traverse((m) => m.isMesh && m.geometry.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

// ------------------------------------------------------------------------------------- lago
function polygonRadius(poly, cx, cz, ang) {
  // maior interseção do raio (cx,cz)+t(cos,sin) com o polígono
  const dx = Math.cos(ang), dz = Math.sin(ang);
  let best = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ax = a.x ?? a[0], az = a.z ?? a[1], bx = b.x ?? b[0], bz = b.z ?? b[1];
    const ex = bx - ax, ez = bz - az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - cx) * ez - (az - cz) * ex) / den;
    const u = ((ax - cx) * dz - (az - cz) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.max(best, t);
  }
  return best;
}

/**
 * Lago (ou poço) calmo. `polygon` deve ser estrelado em relação ao centro.
 * @param {object} a
 * @param {{x:number,z:number}|[number,number]} [a.center]
 * @param {number} [a.radius]
 * @param {Array<{x:number,z:number}|[number,number]>} [a.polygon]
 * @param {number} a.y altura da superfície
 * @param {number} a.depth profundidade máxima
 * @param {(x:number,z:number)=>number} [a.heightAt]
 */
export function createLake({ center, radius, polygon, y = 0, depth = 3, heightAt = null, opts = {} } = {}) {
  shared();
  const o = {
    shelf: 0, // largura (m) da plataforma rasa (0 = automático)
    shoreNoise: 1, // irregularidade da margem (0..2)
    segments: 0,
    rings: 22,
    overlap: heightAt ? 1.2 : 0,
    wind: [0.06, 0.035], // deriva das ondulações (m/s)
    depthSource: heightAt ? "min" : "profile",
    shoreFoam: WATER_STYLE.lakeShoreFoam,
    rocks: [],
    seed: 1,
    renderOrder: 0,
    ...opts,
  };
  let cx, cz;
  if (center) { cx = center.x ?? center[0]; cz = center.z ?? center[1]; }
  else if (polygon) {
    cx = 0; cz = 0;
    for (const p of polygon) { cx += p.x ?? p[0]; cz += p.z ?? p[1]; }
    cx /= polygon.length; cz /= polygon.length;
  } else throw new Error("createLake: center ou polygon");
  const baseR = (ang) => (polygon ? polygonRadius(polygon, cx, cz, ang) : radius);
  let meanR = 0;
  for (let i = 0; i < 64; i++) meanR += baseR((i / 64) * Math.PI * 2) / 64;
  const segs = o.segments || Math.min(220, Math.max(48, Math.round((Math.PI * 2 * meanR) / 0.8)));
  const sd = o.seed * 31;
  // margem orgânica: ondulação larga + ruído fino (período fechado no círculo)
  const radAt = (ang) => {
    const u = ang / (Math.PI * 2);
    const big = (vnoise(u * 5, 0.5, 5, sd) - 0.5) * 0.14 + (vnoise(u * 11, 0.5, 11, sd + 1) - 0.5) * 0.06;
    const fine = (vnoise(u * 47, 0.5, 47, sd + 2) - 0.5) * 0.7 + (vnoise(u * 97, 0.5, 97, sd + 3) - 0.5) * 0.35;
    return baseR(ang) * (1 + big * o.shoreNoise) + fine * o.shoreNoise * Math.min(1, meanR / 8);
  };
  const shelf = o.shelf || Math.min(meanR * 0.5, Math.max(1.5, depth * 2.2));
  const rads = [];
  for (let i = 0; i <= segs; i++) rads.push(radAt((i / segs) * Math.PI * 2));

  const ringsN = o.rings;
  const VN = 1 + ringsN * (segs + 1);
  const pos = new Float32Array(VN * 3), coord = new Float32Array(VN * 2), tan = new Float32Array(VN * 3);
  const info = new Float32Array(VN * 4), info2 = new Float32Array(VN * 2), nor = new Float32Array(VN * 3);
  const put = (i, x, z, shoreDist) => {
    const wet = heightAt ? y - heightAt(x, z) : shoreDist * 0.3;
    const dp = depth * T.MathUtils.smoothstep(shoreDist, 0, shelf) ** 0.85;
    let d = dp;
    if (heightAt && o.depthSource !== "profile") d = o.depthSource === "terrain" ? Math.max(0, wet) : Math.min(dp, Math.max(0, wet));
    pos.set([x, y, z], i * 3);
    coord.set([-x, z], i * 2);
    tan.set([0, 0, 1], i * 3);
    nor.set([0, 1, 0], i * 3);
    info.set([d, 0, 0, shoreDist], i * 4);
    info2.set([wet, 0.5], i * 2);
  };
  put(0, cx, cz, meanR);
  for (let k = 1; k <= ringsN; k++) {
    // anéis mais densos perto da margem; o último passa `overlap` metros para dentro do terreno
    const q = k / ringsN;
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI * 2, R = rads[i];
      const rr = (1 - (1 - q) ** 1.6) * (R + o.overlap);
      put(1 + (k - 1) * (segs + 1) + i, cx + Math.cos(ang) * rr, cz + Math.sin(ang) * rr, R - rr);
    }
  }
  const idx = [];
  for (let i = 0; i < segs; i++) idx.push(0, 1 + i + 1, 1 + i);
  for (let k = 1; k < ringsN; k++)
    for (let i = 0; i < segs; i++) {
      const a = 1 + (k - 1) * (segs + 1) + i, b = a + 1, c = a + segs + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.BufferAttribute(nor, 3));
  g.setAttribute("aCoord", new T.BufferAttribute(coord, 2));
  g.setAttribute("aTan", new T.BufferAttribute(tan, 3));
  g.setAttribute("aInfo", new T.BufferAttribute(info, 4));
  g.setAttribute("aInfo2", new T.BufferAttribute(info2, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();

  const rocks = o.rocks.map((r) => [-r.x, r.z, r.r, (r.strength ?? 0.5) * WATER_STYLE.rockFoam]);
  const mat = waterMaterial({ rocks, wake: false, shoreFoam: o.shoreFoam, rapidsFoam: 0 });
  const mesh = new T.Mesh(g, mat);
  mesh.name = "lago";
  mesh.renderOrder = o.renderOrder;
  mesh.userData.water = { kind: "lake", triangles: idx.length / 3 };

  const tile = () => shared().U.uTile.value;
  function waterAt(x, z) {
    const dx = x - cx, dz = z - cz;
    const r = Math.hypot(dx, dz);
    let ang = Math.atan2(dz, dx);
    if (ang < 0) ang += Math.PI * 2;
    const f = (ang / (Math.PI * 2)) * segs, i = Math.floor(f) % segs;
    const R = rads[i] + (rads[i + 1] - rads[i]) * (f - Math.floor(f));
    if (r > R + o.overlap) return null;
    const shoreDist = R - r;
    let wet = shoreDist * 0.3;
    if (heightAt) wet = y - heightAt(x, z);
    if (wet <= 0 || (!heightAt && shoreDist < 0)) return null;
    const dp = depth * T.MathUtils.smoothstep(shoreDist, 0, shelf) ** 0.85;
    let d = dp;
    if (heightAt && o.depthSource !== "profile") d = o.depthSource === "terrain" ? wet : Math.min(dp, wet);
    return { y, depth: d, flow: [0, 0], speed: 0, rapids: 0, shallow: d <= WATER_STYLE.wadeDepth, kind: "lake" };
  }
  const wrap = (v) => ((v % 1) + 1) % 1;
  return {
    object: mesh,
    center: new T.Vector3(cx, y, cz),
    update(t, camera, sun) {
      tick(t);
      if (sun) setWaterSun(sun);
      const tl = tile(), [wx, wz] = o.wind;
      mat.uniforms.uDrift.value.set(wrap((wx * t) / tl), wrap((wz * t) / tl), wrap((-wz * 1.3 * t) / (tl * 0.31)), wrap((wx * 0.9 * t) / (tl * 0.31)));
    },
    waterAt,
    dispose() { g.dispose(); mat.dispose(); },
  };
}

// --------------------------------------------------------------------------------- cachoeira
const FALL_VS = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uTimeV;
attribute vec4 aFall; // u 0..1, k (tempo normalizado de queda; <0 no lábio), x em metros, k·Tqueda
varying vec4 vF;
varying vec3 vWorld;
varying vec3 vN;
void main() {
  vec3 p = position;
  float k = max(aFall.y, 0.0);
  // ondulação leve da cortina (o vento empurra a água)
  p += normal * sin(aFall.z * 2.1 + uTimeV * 3.1 + k * 7.0) * 0.06 * k;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vF = aFall;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FALL_FS = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uNoise;
uniform float uT4;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uFallColor;
uniform vec3 uFallTint;
uniform vec3 uFoamColor;
uniform float uOpacity;
uniform float uLipK;
varying vec4 vF;
varying vec3 vWorld;
varying vec3 vN;
void main() {
  float a = vF.x;
  float k = vF.y;
  float xm = vF.z;
  float rel = vF.w - uT4; // "tempo de soltura": o ruído cai com a aceleração física da água
  float side = 1.0 - smoothstep(0.0, 0.14, min(a, 1.0 - a));
  float kk = clamp(k, 0.0, 1.0);

  float s1 = texture2D(uNoise, vec2(xm * 0.45, rel * 0.25)).r;
  float s2 = texture2D(uNoise, vec2(xm * 1.7 + 0.31, rel * 0.75)).b;
  float s3 = texture2D(uNoise, vec2(xm * 4.1 + 0.67, rel * 1.25)).r;
  float n = s1 * 0.45 + s2 * 0.35 + s3 * 0.2;

  // cobertura: grossa no alto e no meio, rasgando-se perto da base e nas laterais
  float thr = mix(0.16, 0.6, pow(kk, 1.25)) + side * 0.32;
  float cov = smoothstep(thr - 0.1, thr + 0.12, n + 0.12 * (1.0 - kk));
  // aeração: lisa e esverdeada no lábio, branca na queda
  float aer = smoothstep(0.02, 0.3, kk) * (0.6 + 0.4 * s3);
  float lipBand = (1.0 - smoothstep(0.0, 0.07, abs(k - 0.015))) * (0.5 + 0.5 * s2);
  aer = max(aer, lipBand * 0.85);
  float alphaK = 1.0;
  if (k < 0.0) {
    // água chegando ao lábio: faixa de espuma que cresce até a borda
    float lip = smoothstep(-uLipK, 0.0, k);
    float fn = texture2D(uNoise, vec2(xm * 0.9, rel * 0.5)).a * 0.5 + s2 * 0.5;
    float foam = smoothstep(1.0 - lip * 0.9, 1.15 - lip * 0.9, fn + 0.2);
    cov = max(foam, 0.35 * lip);
    aer = foam;
    alphaK = smoothstep(-uLipK, -uLipK * 0.5, k);
  }

  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vN);
  if (dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(uSunDir);
  float diff = max(dot(N, L), 0.0) * 0.55 + 0.45;
  float back = pow(max(dot(-V, L), 0.0), 5.0) * 0.7; // luz atravessando a cortina fina
  vec3 light = uAmbient * 1.05 + uSunColor * (diff * 0.42 + back * (1.0 - aer * 0.5));
  vec3 col = mix(uFallTint, uFallColor, aer) * light;
  vec3 R = reflect(-V, N);
  col += uSunColor * pow(max(dot(R, L), 0.0), 50.0) * (1.0 - aer) * 0.5;

  float alpha = cov * mix(0.42, 0.9, aer) * (1.0 - side * 0.45);
  alpha *= mix(1.0, 0.62, smoothstep(0.45, 1.0, kk)); // partes finas deixam ver o que há atrás
  alpha *= 1.0 - smoothstep(0.9, 1.0, kk) * 0.7;
  alpha *= alphaK * uOpacity;
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const FOAM_VS = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uTimeV;
uniform float uHalfW;
uniform float uRad;
varying vec2 vL;
varying vec3 vWorld;
void main() {
  vec3 p = position;
  vL = uv;
  float dx = max(abs(uv.x) - uHalfW, 0.0);
  float dd = length(vec2(dx, uv.y));
  // borbulho: a espuma sobe e desce perto do impacto
  p.y += (sin(uv.x * 3.1 + uTimeV * 5.0) * cos(uv.y * 2.7 - uTimeV * 4.0)) * 0.07 * exp(-dd / (uRad * 0.3));
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FOAM_FS = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uNoise;
uniform float uT4;
uniform float uHalfW;
uniform float uRad;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uFoamColor;
uniform float uOpacity;
varying vec2 vL;
varying vec3 vWorld;
void main() {
  float dx = max(abs(vL.x) - uHalfW, 0.0);
  float dd = length(vec2(dx, vL.y));
  float inten = exp(-dd / (uRad * 0.42));
  float edge = 1.0 - smoothstep(uRad * 0.6, uRad, dd);
  // espuma empurrada para fora do impacto + redemoinho de bolhas
  float n1 = texture2D(uNoise, vec2(vL.x * 0.3, (dd - uT4) * 0.5)).r;
  float n2 = texture2D(uNoise, vL * 0.27 + vec2(uT4 * 0.25, -uT4 * 0.5)).a;
  float n3 = texture2D(uNoise, vL * 0.61 + vec2(-uT4 * 0.5, uT4 * 0.25)).b;
  float n = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
  float m = inten * 1.05;
  float foam = smoothstep(1.0 - m, 1.0 - m + 0.3, n) * edge;
  foam *= 0.5 + 0.5 * smoothstep(0.25, 0.7, n2 + n3 * 0.3); // bolhas estourando: buracos na espuma
  vec3 L = normalize(uSunDir);
  vec3 col = uFoamColor * (uAmbient * 1.1 + uSunColor * max(L.y, 0.0) * 0.5);
  col *= 0.85 + 0.15 * n3;
  gl_FragColor = vec4(col, foam * 0.92 * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// Partículas em billboard instanciado, animadas inteiramente na GPU (sem custo de CPU por quadro).
const PART_VS = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uTimeV;
uniform vec3 uOrigin;
uniform vec3 uRight;
uniform vec3 uFwd;
uniform float uHalfW;
uniform vec2 uLife;
uniform vec4 uVel;   // subida min/max, saída min/max (m/s)
uniform vec2 uSize;  // início, fim (m)
uniform float uGrav;
uniform float uDrag;
uniform float uRise;
uniform float uFwdBias;
uniform float uFloorY;
uniform float uSpreadZ;
attribute vec4 aSeed;
varying vec2 vUv;
varying float vA;
varying vec2 vSeed;
void main() {
  float life = mix(uLife.x, uLife.y, aSeed.z);
  float ph = fract(uTimeV / life + aSeed.w);
  float tau = ph * life;
  float ang = aSeed.y * 6.2831853;
  vec2 dir = vec2(cos(ang), sin(ang));
  dir.y = mix(dir.y, abs(dir.y), uFwdBias);
  float up = mix(uVel.x, uVel.y, fract(aSeed.z * 7.13 + aSeed.x * 3.7));
  float outv = mix(uVel.z, uVel.w, fract(aSeed.x * 5.31 + aSeed.w * 2.1));
  vec3 o = uOrigin + uRight * ((aSeed.x * 2.0 - 1.0) * uHalfW) + uFwd * ((fract(aSeed.y * 9.7) - 0.5) * uSpreadZ);
  vec3 vel = (uRight * dir.x + uFwd * dir.y) * outv + vec3(0.0, up, 0.0);
  float tt = uDrag > 0.0 ? (1.0 - exp(-tau * uDrag)) / uDrag : tau;
  vec3 p = o + vel * tt + vec3(0.0, uRise * tau - 0.5 * uGrav * tau * tau, 0.0);
  float size = mix(uSize.x, uSize.y, sqrt(ph)) * (0.7 + 0.6 * fract(aSeed.w * 13.1));
  vA = smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(0.55, 1.0, ph));
  vA *= smoothstep(uFloorY - 0.05, uFloorY + 0.15, p.y);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vA *= smoothstep(0.6, 3.0 + size, -mvPosition.z); // some quando encosta na câmera
  float rot = aSeed.y * 6.28 + tau * 0.3;
  vec2 q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * position.xy;
  mvPosition.xy += q * size;
  vUv = position.xy + 0.5;
  vSeed = aSeed.xy;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const PART_FS = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uNoise;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uFoamColor;
uniform float uOpacity;
uniform float uSoft;
varying vec2 vUv;
varying float vA;
varying vec2 vSeed;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float a = 1.0 - smoothstep(1.0 - uSoft, 1.0, r);
#ifdef WISPY
  float n = texture2D(uNoise, vUv * 0.45 + vSeed).r;
  a *= smoothstep(0.25, 0.8, n + (1.0 - r) * 0.35);
#endif
  a *= vA * uOpacity;
  if (a < 0.003) discard;
  vec3 L = normalize(uSunDir);
  vec3 col = uFoamColor * (uAmbient * 1.15 + uSunColor * max(L.y, 0.0) * 0.45);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function seeds(n, seed) {
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) a[i] = hash(i, seed, 99);
  return a;
}
function quadInstances(n, seed) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("aSeed", new T.InstancedBufferAttribute(seeds(n, seed), 4));
  g.instanceCount = n;
  return g;
}

/**
 * Cachoeira: cortina + lábio de espuma + espuma revolta na base + respingos + névoa.
 * O espaço atrás da cortina fica livre (entrada de caverna escondida).
 */
export function createWaterfall({ top, bottom, width = 5, opts = {} } = {}) {
  const { U } = shared();
  const o = {
    dir: null, // [x, z] para fora do penhasco (padrão: de top para bottom, ou +z)
    bulge: 0.35, // abaulamento do lábio no meio (m)
    spread: 0.12, // a cortina alarga 12% até a base
    rows: 40,
    cols: 26,
    lipLength: 1.4, // faixa de água que chega ao lábio (m)
    foamRadius: 0,
    splash: 220,
    spray: 36,
    mist: 22,
    mistScale: 1,
    poolY: bottom.y,
    seed: 3,
    renderOrder: 2,
    ...opts,
  };
  const H = Math.max(0.5, top.y - bottom.y);
  const Tf = Math.sqrt((2 * H) / 9.81);
  let fx = bottom.x - top.x, fz = bottom.z - top.z;
  let D = Math.hypot(fx, fz);
  if (o.dir) { fx = o.dir[0]; fz = o.dir[1]; }
  if (Math.hypot(fx, fz) < 1e-4) { fx = 0; fz = 1; }
  const fl = Math.hypot(fx, fz);
  fx /= fl; fz /= fl;
  if (D < 0.2) D = Math.max(0.6, H * 0.1);
  const rx = -fz, rz = fx;
  const kLip = o.lipLength / D;
  const lipRows = 5;

  // ---- cortina
  const ks = [];
  for (let i = lipRows; i > 0; i--) ks.push(-kLip * (i / lipRows) ** 1.3);
  for (let i = 0; i <= o.rows; i++) ks.push((i / o.rows) ** 1.12);
  const C = o.cols;
  const pos = [], fall = [];
  for (const k of ks) {
    const kk = Math.max(k, 0);
    for (let j = 0; j <= C; j++) {
      const a = j / C, ac = a * 2 - 1;
      const xm = ac * width * 0.5 * (1 + o.spread * kk);
      const bul = o.bulge * (1 - ac * ac) * T.MathUtils.smoothstep(k, -kLip, 0);
      const out = D * k + bul;
      const yy = k > 0 ? -H * k * k : 0.02;
      pos.push(top.x + rx * xm + fx * out, top.y + yy, top.z + rz * xm + fz * out);
      fall.push(a, k, xm, k * Tf);
    }
  }
  const idx = [];
  for (let r = 0; r < ks.length - 1; r++)
    for (let j = 0; j < C; j++) {
      const i0 = r * (C + 1) + j, i1 = i0 + 1, i2 = i0 + C + 1, i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  const cg = new T.BufferGeometry();
  cg.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  cg.setAttribute("aFall", new T.Float32BufferAttribute(fall, 4));
  cg.setIndex(idx);
  cg.computeVertexNormals();
  cg.computeBoundingSphere();
  const fogU = () => T.UniformsUtils.clone(T.UniformsLib.fog);
  const common = {
    uNoise: U.uNoise, uT4: U.uT4, uTimeV: U.uTimeV, uSunDir: U.uSunDir, uSunColor: U.uSunColor,
    uAmbient: U.uAmbient, uFoamColor: U.uFoamColor,
  };
  const curtainMat = new T.ShaderMaterial({
    name: "cachoeira",
    uniforms: { ...common, ...fogU(), uFallColor: U.uFallColor, uFallTint: U.uFallTint, uOpacity: { value: 1 }, uLipK: { value: kLip } },
    vertexShader: FALL_VS,
    fragmentShader: FALL_FS,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    fog: true,
  });
  const curtain = new T.Mesh(cg, curtainMat);
  curtain.name = "cachoeira-cortina";
  curtain.renderOrder = o.renderOrder + 1;

  // ---- espuma revolta na base (retângulo centrado na linha de impacto)
  const impact = new T.Vector3(top.x + fx * D, o.poolY, top.z + fz * D);
  const halfW = width * 0.5 * (1 + o.spread);
  const rad = o.foamRadius || Math.max(2.5, width * 0.35 + H * 0.17);
  const back = Math.min(rad * 0.75, D + 0.4); // não atravessa a parede atrás da cortina
  const fw = halfW + rad, fsx = 30, fsz = 16;
  const fp = [], fuv = [];
  for (let i = 0; i <= fsz; i++)
    for (let j = 0; j <= fsx; j++) {
      const lx = -fw + (j / fsx) * 2 * fw, lz = -back + (i / fsz) * (back + rad);
      fp.push(impact.x + rx * lx + fx * lz, o.poolY + 0.03, impact.z + rz * lx + fz * lz);
      fuv.push(lx, lz);
    }
  const fidx = [];
  for (let i = 0; i < fsz; i++)
    for (let j = 0; j < fsx; j++) {
      const a = i * (fsx + 1) + j, b = a + 1, c = a + fsx + 1, d = c + 1;
      fidx.push(a, c, b, b, c, d);
    }
  const fg = new T.BufferGeometry();
  fg.setAttribute("position", new T.Float32BufferAttribute(fp, 3));
  fg.setAttribute("uv", new T.Float32BufferAttribute(fuv, 2));
  fg.setIndex(fidx);
  fg.computeBoundingSphere();
  const foamMat = new T.ShaderMaterial({
    name: "cachoeira-espuma",
    uniforms: { ...common, ...fogU(), uHalfW: { value: halfW }, uRad: { value: rad }, uOpacity: { value: 1 } },
    vertexShader: FOAM_VS,
    fragmentShader: FOAM_FS,
    transparent: true,
    depthWrite: false,
    fog: true,
    side: T.DoubleSide,
  });
  const foam = new T.Mesh(fg, foamMat);
  foam.name = "cachoeira-espuma";
  foam.renderOrder = o.renderOrder;

  // ---- respingos e névoa
  const partMat = (p, wispy) =>
    new T.ShaderMaterial({
      name: wispy ? "cachoeira-nevoa" : "cachoeira-respingos",
      uniforms: {
        ...common, ...fogU(),
        uOrigin: { value: impact.clone() }, uRight: { value: new T.Vector3(rx, 0, rz) }, uFwd: { value: new T.Vector3(fx, 0, fz) },
        uHalfW: { value: halfW }, uOpacity: { value: p.opacity }, uSoft: { value: p.soft }, uFloorY: { value: o.poolY },
        uLife: { value: new T.Vector2(...p.life) }, uVel: { value: new T.Vector4(...p.vel) }, uSize: { value: new T.Vector2(...p.size) },
        uGrav: { value: p.grav }, uDrag: { value: p.drag }, uRise: { value: p.rise }, uFwdBias: { value: p.fwdBias }, uSpreadZ: { value: p.spreadZ },
      },
      defines: wispy ? { WISPY: 1 } : {},
      vertexShader: PART_VS,
      fragmentShader: PART_FS,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
  const splashMat = partMat({ life: [0.5, 1.2], vel: [1.2, 5.0, 0.5, 2.8], size: [0.07, 0.22], grav: 9.81, drag: 0, rise: 0, fwdBias: 0.5, spreadZ: 0.7, opacity: 0.55, soft: 0.9 }, false);
  const splash = new T.Mesh(quadInstances(o.splash, o.seed), splashMat);
  splash.name = "cachoeira-respingos";
  splash.renderOrder = o.renderOrder + 2;
  // borrifo: nuvem branca baixa e revolta logo no impacto
  const sprayMat = partMat({ life: [0.9, 1.8], vel: [0.8, 2.6, 0.3, 1.6], size: [0.6, 2.2], grav: 1.5, drag: 0.8, rise: 0.3, fwdBias: 0.4, spreadZ: 0.8, opacity: 0.32, soft: 1.0 }, true);
  sprayMat.uniforms.uFloorY.value = o.poolY - 0.6;
  const spray = new T.Mesh(quadInstances(o.spray, o.seed + 2), sprayMat);
  spray.name = "cachoeira-borrifo";
  spray.renderOrder = o.renderOrder + 2;
  const ms = o.mistScale;
  const mistMat = partMat({ life: [5, 9], vel: [0.0, 0.3, 1.4 * ms, 3.2 * ms], size: [2.2 * ms, 8 * ms], grav: 0, drag: 0.45, rise: 0.38 * ms, fwdBias: 0.8, spreadZ: 1.0, opacity: 0.26, soft: 0.95 }, true);
  mistMat.uniforms.uOrigin.value.y += 0.4;
  mistMat.uniforms.uFloorY.value = -1e6;
  const mist = new T.Mesh(quadInstances(o.mist, o.seed + 1), mistMat);
  mist.name = "cachoeira-nevoa";
  mist.renderOrder = o.renderOrder + 3;
  // as posições saem do shader: caixa de culling manual
  const bs = new T.Sphere(impact.clone().add(new T.Vector3(0, H * 0.3, 0)), Math.max(halfW, H) + 10 * ms);
  splash.geometry.boundingSphere = bs.clone();
  spray.geometry.boundingSphere = bs.clone();
  mist.geometry.boundingSphere = bs.clone();

  const group = new T.Group();
  group.name = "cachoeira";
  group.add(foam, curtain, spray, splash, mist);
  const mistCenter = impact.clone().add(new T.Vector3(fx * rad * 0.35, 1.5, fz * rad * 0.35));
  const tris = idx.length / 3 + fidx.length / 3 + (o.splash + o.spray + o.mist) * 2;
  group.userData.water = { kind: "waterfall", triangles: tris };
  const mats = [curtainMat, foamMat, splashMat, sprayMat, mistMat];
  return {
    object: group,
    mistCenter,
    impact,
    fallTime: Tf,
    /** direção para fora do penhasco e largura do vão atrás da cortina na base (para posicionar a caverna) */
    frame: { forward: new T.Vector3(fx, 0, fz), right: new T.Vector3(rx, 0, rz), gapAtBase: D },
    update(t, camera, sun) {
      tick(t);
      if (sun) setWaterSun(sun);
    },
    dispose() {
      group.traverse((m) => m.isMesh && m.geometry.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

// ---------------------------------------------------------------------- respingos dos passos
const SPL_VS = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec3 aPos;
attribute vec2 aLA; // alfa, tamanho
varying vec2 vUv;
varying float vA;
void main() {
  vec4 mvPosition = viewMatrix * vec4(aPos, 1.0);
  mvPosition.xy += position.xy * aLA.y;
  vUv = position.xy + 0.5;
  vA = aLA.x;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SPL_FS = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uFoamColor;
varying vec2 vUv;
varying float vA;
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.35, 1.0, r)) * vA;
  if (a < 0.003) discard;
  vec3 col = uFoamColor * (uAmbient * 1.15 + uSunColor * max(normalize(uSunDir).y, 0.0) * 0.45);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * Emissor de respingos com pool fixo (passos na água rasa, quedas, golpes na água).
 * `emit(x, y, z, n, { speed, up, size })`; `update(dt)` uma vez por quadro.
 */
export function createSplashes({ max = 96 } = {}) {
  const { U } = shared();
  const g = new T.InstancedBufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const aPos = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(T.DynamicDrawUsage);
  const aLA = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(T.DynamicDrawUsage);
  g.setAttribute("aPos", aPos);
  g.setAttribute("aLA", aLA);
  g.instanceCount = max;
  const mat = new T.ShaderMaterial({
    name: "respingos",
    uniforms: { uSunDir: U.uSunDir, uSunColor: U.uSunColor, uAmbient: U.uAmbient, uFoamColor: U.uFoamColor, ...T.UniformsUtils.clone(T.UniformsLib.fog) },
    vertexShader: SPL_VS,
    fragmentShader: SPL_FS,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.name = "respingos";
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const P = Array.from({ length: max }, () => ({ age: 1, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, floor: 0, size: 0.1 }));
  let cursor = 0, rnd = 12345;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  return {
    object: mesh,
    emit(x, y, z, n = 8, { speed = 1.1, up = 2.0, size = 0.15 } = {}) {
      for (let i = 0; i < n; i++) {
        const p = P[cursor];
        cursor = (cursor + 1) % max;
        const a = rand() * Math.PI * 2, s = speed * (0.4 + rand() * 0.8);
        Object.assign(p, {
          x: x + Math.cos(a) * 0.08, y: y + 0.02, z: z + Math.sin(a) * 0.08,
          vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.5 + rand() * 0.7),
          age: 0, life: 0.35 + rand() * 0.4, floor: y, size: size * (0.6 + rand() * 0.9),
        });
      }
    },
    update(dt) {
      const pa = aPos.array, la = aLA.array;
      for (let i = 0; i < max; i++) {
        const p = P[i];
        if (p.age < p.life) {
          p.age += dt;
          p.vy -= 9.81 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (p.y < p.floor && p.vy < 0) p.age = p.life;
        }
        const alive = p.age < p.life;
        const f = alive ? p.age / p.life : 1;
        pa[i * 3] = p.x; pa[i * 3 + 1] = p.y; pa[i * 3 + 2] = p.z;
        la[i * 2] = alive ? (1 - f * f) * 0.85 : 0;
        la[i * 2 + 1] = alive ? p.size * (1 + f * 0.8) : 0;
      }
      aPos.needsUpdate = true;
      aLA.needsUpdate = true;
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
}
