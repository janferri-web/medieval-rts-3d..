// Lâmina · Jornada — kit de arquitetura do Japão feudal (período Sengoku, fictício).
//
// Cada construtor devolve um THREE.Group na origem local, com a frente voltada para +Z, apoiado em
// y = 0. Os grupos expõem em `userData`:
//   colliders : [{ type:'circle', x, z, r } | { type:'seg', x1, z1, x2, z2, r }]   (coordenadas locais)
//   floors    : [{ type:'rect', x, z, w, d, rot, h }]   superfícies elevadas caminháveis (opcional)
//   heightAt  : (x, z) => número | null   altura caminhável (escadas, rampas, pisos) (opcional)
//   lights    : [{ x, y, z, color, intensity, flicker }]   onde o jogo pode pôr uma PointLight (opcional)
//   update    : (t) => void   partes animadas (fogo, bandeiras, sino) (opcional)
//   rewardPoint: { x, y, z }   onde fica uma recompensa (altar/púlpito) (opcional)
//   stats     : { tris, drawCalls }
//
// A geometria de cada peça é fundida por material (poucas draw calls por construção). Materiais e
// texturas são compartilhados por um cache de módulo; `disposeKitCaches()` libera tudo.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const KIT_VERSION = "arq-1.0.0";

const BASE = import.meta.env?.BASE_URL ?? "/";
const asset = (p) => (typeof window !== "undefined" && window.assetPath?.(p)) ?? p;

// =====================================================================================  utilidades
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function rng(seed = 1) {
  let s = (Math.floor(seed * 9973) ^ 0x9e3779b9) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
function ihash(x, y, z = 0, s = 0) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
// ruído de valor 3D suave (determinístico pela posição — vértices coincidentes recebem o mesmo valor)
function noise3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (i, j, k) => ihash(xi + i, yi + j, zi + k, s);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u), x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u), x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}
// ruído 2D periódico (para texturas que repetem sem emenda)
function tnoise(u, v, per, s = 0) {
  const x = u * per, y = v * per;
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = xf * xf * (3 - 2 * xf), b = yf * yf * (3 - 2 * yf);
  const m = (i) => ((i % per) + per) % per;
  const c = (i, j) => ihash(m(xi + i), m(yi + j), 7, s);
  return lerp(lerp(c(0, 0), c(1, 0), a), lerp(c(0, 1), c(1, 1), a), b);
}
function tnoise2(u, v, pu, pv, s = 0) {
  const x = u * pu, y = v * pv;
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = xf * xf * (3 - 2 * xf), b = yf * yf * (3 - 2 * yf);
  const mu = (i) => ((i % pu) + pu) % pu, mv = (j) => ((j % pv) + pv) % pv;
  const c = (i, j) => ihash(mu(xi + i), mv(yi + j), 9, s);
  return lerp(lerp(c(0, 0), c(1, 0), a), lerp(c(0, 1), c(1, 1), a), b);
}
function tfbm(u, v, per, oct = 4, s = 0) {
  let sum = 0, amp = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    sum += tnoise(u, v, per << i, s + i * 17) * amp;
    n += amp;
    amp *= 0.5;
  }
  return sum / n;
}

// =====================================================================================  texturas
const _tex = new Map();
const _mats = new Map();

function fileTex(name, srgb = true) {
  const k = "f:" + name;
  if (_tex.has(k)) return _tex.get(k);
  const t = new THREE.TextureLoader().load(asset(`${BASE}textures/${name}.webp`));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  _tex.set(k, t);
  return t;
}

// recorte de um atlas (bark_albedo tem casca de pinheiro à esquerda e de bétula à direita)
function fileTexCrop(name, fx0, fw, srgb = true) {
  const k = `c:${name}:${fx0}:${fw}`;
  if (_tex.has(k)) return _tex.get(k);
  const c = makeCanvas(4, 4);
  const t = canvasTex(c, srgb);
  new THREE.ImageLoader().load(asset(`${BASE}textures/${name}.webp`), (img) => {
    const w = Math.round(img.width * fw), h = img.height;
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(img, img.width * fx0, 0, w, h, 0, 0, w, h);
    t.dispose();
    t.needsUpdate = true;
  });
  _tex.set(k, t);
  return t;
}
function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
function canvasTex(c, srgb = true, wrap = true) {
  const t = new THREE.CanvasTexture(c);
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
// gera mapa de cor (+ normal a partir da altura) pixel a pixel. fn(u, v) -> [r, g, b, h, a?] (0..1)
function pixTex(key, w, h, fn, { normal = 0, alpha = false } = {}) {
  if (_tex.has(key)) return _tex.get(key);
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h);
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = fn((x + 0.5) / w, (y + 0.5) / h);
      const i = y * w + x;
      img.data[i * 4] = clamp(r[0]) * 255;
      img.data[i * 4 + 1] = clamp(r[1]) * 255;
      img.data[i * 4 + 2] = clamp(r[2]) * 255;
      img.data[i * 4 + 3] = alpha ? clamp(r[4] ?? 1) * 255 : 255;
      H[i] = r[3] ?? 0;
    }
  ctx.putImageData(img, 0, 0);
  const out = { map: canvasTex(c) };
  if (normal) out.normalMap = normalFromHeight(H, w, h, normal);
  _tex.set(key, out);
  return out;
}
function normalFromHeight(H, w, h, k) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h);
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * k;
      const dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return canvasTex(c, false);
}
// textura desenhada com a API 2D (pergaminhos, estandartes, glifos)
function drawTex(key, w, h, draw, { srgb = true, wrap = false } = {}) {
  if (_tex.has(key)) return _tex.get(key);
  const c = makeCanvas(w, h);
  draw(c.getContext("2d"), w, h, rng(key.length * 31 + w));
  const t = canvasTex(c, srgb, wrap);
  _tex.set(key, t);
  return t;
}

// telhas cerâmicas escuras em colunas côncavas/convexas, com fiadas sobrepostas e líquen
const texTile = () =>
  pixTex("tile", 256, 256, (u, v) => {
    const cols = 4, rows = 4;
    const cu = u * cols, rv = v * rows;
    const ci = Math.floor(cu), ri = Math.floor(rv);
    const fu = cu - ci, fv = rv - ri;
    const ridge = 0.5 + 0.5 * Math.cos(fu * TAU); // 1 = capa convexa, 0 = canal
    const lap = fv; // cada telha sobe até a fiada de cima
    const hgt = ridge * 0.7 + lap * 0.25 - (fv > 0.94 ? 0.25 : 0);
    const tv = ihash(ci, ri, 3) * 0.12 - 0.06;
    const n = tfbm(u, v, 8, 4, 5);
    let g = 0.2 + ridge * 0.1 + tv + (n - 0.5) * 0.08 - (1 - lap) * 0.04;
    const lich = sstep(0.62, 0.75, tfbm(u, v, 6, 3, 11)) * (1 - ridge * 0.5);
    let r = g * 0.96, gg = g * 0.99, b = g * 1.07;
    r = lerp(r, 0.34, lich * 0.5); gg = lerp(gg, 0.36, lich * 0.5); b = lerp(b, 0.28, lich * 0.5);
    return [r, gg, b, hgt];
  }, { normal: 6 });

// bordas de beiral: discos de ponta de telha
const texTileEdge = () =>
  pixTex("tileEdge", 128, 64, (u, v) => {
    const cu = (u * 4) % 1;
    const d = Math.hypot(cu - 0.5, (v - 0.42) * 1.3);
    const disc = d < 0.36 ? 1 : 0;
    const ring = d > 0.3 && d < 0.36 ? 1 : 0;
    let g = disc ? 0.22 - ring * 0.05 : 0.11;
    if (v > 0.82) g = 0.13;
    g += (tnoise(u, v, 16, 4) - 0.5) * 0.04;
    return [g * 0.97, g, g * 1.06, disc * 0.8 - ring * 0.3];
  }, { normal: 3 });

// sapé envelhecido: fibras verticais, cinza-palha
const texThatch = () =>
  pixTex("thatch", 256, 256, (u, v) => {
    const wob = (tnoise(u, v, 4, 3) - 0.5) * 0.03;
    const strand = tnoise2(u + wob, v, 128, 6, 2) * 0.55 + tnoise2(u + wob, v, 48, 3, 9) * 0.45;
    const clump = tfbm(u, v, 4, 3, 21);
    const lv = (v * 3 + (tnoise(u, 0.5, 8, 4) - 0.5) * 0.4) % 1;
    const layer = sstep(0.75, 1, lv) * 0.6;
    const h = strand * 0.6 + clump * 0.25 - layer * 0.25;
    const base = 0.4 + (strand - 0.5) * 0.18 + (clump - 0.5) * 0.14 - layer * 0.08;
    const grey = sstep(0.4, 0.75, tfbm(u, v, 4, 3, 23));
    const r = lerp(base * 1.12, base * 0.92, grey), g = lerp(base * 1.0, base * 0.92, grey), b = lerp(base * 0.72, base * 0.84, grey);
    return [r, g, b, h];
  }, { normal: 3 });

// reboco de cal manchado
const texPlaster = () =>
  pixTex("plaster", 256, 256, (u, v) => {
    const n = tfbm(u, v, 4, 5, 31);
    const s = tfbm(u * 0.5, v, 8, 3, 41);
    const cn = tnoise(u, v, 12, 51);
    const crack = sstep(0.495, 0.5, cn) * sstep(0.505, 0.5, cn) * sstep(0.6, 0.75, tfbm(u, v, 4, 2, 53));
    const g = 0.76 + (n - 0.5) * 0.12 - sstep(0.55, 0.8, s) * 0.12 - crack * 0.12;
    return [g * 1.02, g * 0.98, g * 0.9, n * 0.4 - crack * 0.5];
  }, { normal: 2 });

// papel de shōji com treliça (UV 0..1 por painel)
const texShoji = () =>
  pixTex("shoji", 128, 256, (u, v) => {
    const bx = Math.abs(((u * 3) % 1) - 0.5) > 0.46 || u < 0.04 || u > 0.96;
    const by = Math.abs(((v * 6) % 1) - 0.5) > 0.465 || v < 0.03 || v > 0.97;
    const n = tfbm(u, v, 8, 3, 61);
    if (bx || by) {
      const g = 0.28 + n * 0.08;
      return [g * 1.1, g * 0.95, g * 0.78, 1];
    }
    const g = 0.78 + (n - 0.5) * 0.12 - sstep(0.6, 0.85, tfbm(u, v, 4, 3, 71)) * 0.15;
    return [g, g * 0.97, g * 0.87, 0];
  }, { normal: 2 });

// porta de treliça de madeira escura (shitomido)
const texLattice = () =>
  pixTex("lattice", 128, 128, (u, v) => {
    const fu = (u * 8) % 1, fv = (v * 8) % 1;
    const bar = Math.min(Math.abs(fu - 0.5), Math.abs(fv - 0.5)) > 0.36;
    const n = tfbm(u, v, 8, 3, 81);
    const g = bar ? 0.3 + n * 0.08 : 0.06 + n * 0.03;
    return [g * 1.12, g * 0.98, g * 0.84, bar ? 1 : 0];
  }, { normal: 3 });

// laca vermelhão desgastada, deixando a madeira cinza aparecer
const texVermilion = () =>
  pixTex("vermilion", 256, 256, (u, v) => {
    const n = tfbm(u, v, 4, 5, 91);
    const chip = sstep(0.7, 0.73, tfbm(u, v, 16, 4, 101)) * sstep(0.45, 0.6, tfbm(u, v, 4, 2, 103));
    const streak = tfbm(u * 0.15, v, 16, 3, 111);
    const grain = tnoise(u, v * 0.1, 64, 121);
    let r = 0.66 + (n - 0.5) * 0.14, g = 0.25 + (n - 0.5) * 0.06, b = 0.15;
    r -= streak * 0.12; g -= streak * 0.03;
    const w = 0.36 + grain * 0.1;
    return [lerp(r, w * 1.05, chip), lerp(g, w, chip), lerp(b, w * 0.9, chip), -chip * 0.5 + grain * 0.1];
  }, { normal: 2 });

// muro de pedra seca (nozura-zumi): pedras irregulares (Voronoi periódico), juntas escuras
const texDrystone = () =>
  pixTex("drystone", 256, 256, (u, v) => {
    // Voronoi periódico com pesos (pedras grandes e cunhas pequenas entre elas)
    const N = 6;
    let d1 = 9, d2 = 9, id = 0, cxB = 0, cyB = 0;
    const gx = Math.floor(u * N), gy = Math.floor(v * N);
    const wu = u + (tnoise(u, v, 6, 7) - 0.5) * 0.03, wv = v + (tnoise(u, v, 6, 8) - 0.5) * 0.03;
    for (let j = -2; j <= 2; j++)
      for (let i = -2; i <= 2; i++) {
        const cx = gx + i, cy = gy + j;
        const wx = ((cx % N) + N) % N, wy = ((cy % N) + N) % N;
        const px = (cx + 0.1 + ihash(wx, wy, 1) * 0.8) / N;
        const py = (cy + 0.1 + ihash(wx, wy, 2) * 0.8) / N;
        const wgt = ihash(wx, wy, 4) * 0.05; // pedras maiores "ganham" mais área (peso aditivo: juntas retas)
        const d = Math.hypot((wu - px) * 0.8, wv - py) - wgt;
        if (d < d1) { d2 = d1; d1 = d; id = wx * 31 + wy; cxB = px; cyB = py; } else if (d < d2) d2 = d;
      }
    const edge = (d2 - d1) * N;
    const joint = sstep(0.015, 0.075, edge);
    const n = tfbm(u, v, 8, 4, 131);
    const tone = 0.4 + ihash(id, 3, 3) * 0.2 + (n - 0.5) * 0.18;
    // face da pedra levemente abaulada: mais clara em cima, sombra embaixo
    const shade = 1 + clamp((cyB - v) * N * 0.5, -0.25, 0.2);
    const g = tone * shade * (0.55 + 0.45 * joint);
    const moss = sstep(0.55, 0.78, tfbm(u, v, 4, 3, 141)) * (0.4 + (1 - joint) * 0.6);
    const warm = ihash(id, 5, 5) * 0.06;
    return [lerp(g + warm, 0.3, moss * 0.55), lerp(g * 0.98 + warm * 0.6, 0.35, moss * 0.55), lerp(g * 0.93, 0.2, moss * 0.55), Math.pow(joint, 0.7) * 0.7 + n * 0.3];
  }, { normal: 4 });

// esteira de palha / cesto trançado
const texWeave = () =>
  pixTex("weave", 128, 128, (u, v) => {
    const a = (u * 12) % 1, b = (v * 12) % 1;
    const cell = (Math.floor(u * 12) + Math.floor(v * 12)) % 2;
    const h = cell ? Math.sin(a * Math.PI) : Math.sin(b * Math.PI);
    const n = tnoise(u, v, 32, 151);
    const g = 0.42 + h * 0.12 + (n - 0.5) * 0.08;
    return [g * 1.1, g * 0.95, g * 0.62, h];
  }, { normal: 3 });

// corda de palha torcida
const texRope = () =>
  pixTex("rope", 64, 64, (u, v) => {
    const t = ((u * 3 + v * 2) % 1);
    const h = Math.sin(t * Math.PI);
    const g = 0.42 + h * 0.18 + (tnoise(u, v, 16, 161) - 0.5) * 0.1;
    return [g * 1.05, g * 0.95, g * 0.68, h];
  }, { normal: 3 });

// capim seco / tufos (com alfa)
const texDryGrass = () =>
  pixTex("dryGrass", 128, 128, (u, v) => {
    let a = 0, shade = 0;
    for (let i = 0; i < 18; i++) {
      const x0 = 0.08 + ihash(i, 1, 9) * 0.84;
      const lean = (ihash(i, 2, 9) - 0.5) * 0.5;
      const top = 0.15 + ihash(i, 3, 9) * 0.5;
      const t = 1 - v;
      if (t > 1 - top) continue;
      const x = x0 + lean * (t * t);
      const wdt = 0.012 * (1 - t / (1 - top)) + 0.003;
      if (Math.abs(u - x) < wdt) { a = 1; shade = ihash(i, 4, 9); }
    }
    const g = 0.42 + shade * 0.2 - (1 - v) * 0.08;
    return [g * 1.12, g * 1.0, g * 0.6, 0, a];
  }, { alpha: true });

// trepadeira pendente (folhas com alfa)
const texVine = () =>
  pixTex("vine", 64, 256, (u, v) => {
    let a = 0, g = 0;
    const stem = Math.abs(u - 0.5 - Math.sin(v * 9) * 0.06) < 0.025;
    if (stem) { a = 1; g = 0.18; }
    for (let i = 0; i < 26; i++) {
      const vy = ihash(i, 1, 33);
      const side = ihash(i, 2, 33) > 0.5 ? 1 : -1;
      const cx = 0.5 + Math.sin(vy * 9) * 0.06 + side * (0.12 + ihash(i, 3, 33) * 0.12);
      const d = Math.hypot((u - cx) * 1.0, (v - vy) * 4.2);
      if (d < 0.14 * (1 - v * 0.4)) { a = 1; g = 0.2 + ihash(i, 4, 33) * 0.16 + (0.14 - d) * 0.8; }
    }
    return [g * 0.75, g * 1.0, g * 0.45, 0, a];
  }, { alpha: true });

// chama (gradiente vertical com alfa)
const texFlame = () =>
  pixTex("flame", 64, 128, (u, v) => {
    // três línguas de fogo de alturas diferentes, bordas suaves, núcleo amarelo e pontas avermelhadas
    const y = 1 - v;
    let a = 0;
    for (const [cx, top, wd, ph] of [[0.5, 0.95, 0.2, 0], [0.36, 0.62, 0.13, 1.7], [0.63, 0.72, 0.13, 3.1]]) {
      if (y > top) continue;
      const t = y / top;
      const x = cx + Math.sin(t * 5 + ph) * 0.05 * t;
      const w = wd * (1 - t) ** 0.8 * (0.85 + 0.3 * Math.sin(t * 3.14)) + 0.004;
      const d = (u - x) / w;
      a = Math.max(a, Math.exp(-d * d * 2.2) * (1 - t ** 3) * sstep(0, 0.08, y));
    }
    const heat = clamp(1 - y * 1.3);
    return [1, 0.35 + heat * 0.5, 0.08 + heat * 0.35, 0, a * 0.8 * (0.45 + 0.55 * sstep(0.02, 0.4, y))];
  }, { alpha: true });

// fumaça / brilho radial
const texSoft = () =>
  pixTex("soft", 64, 64, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const a = clamp(1 - d) ** 2 * (0.7 + tnoise(u, v, 4, 171) * 0.3);
    return [1, 1, 1, 0, a];
  }, { alpha: true });

// glifos abstratos de pincel (não é texto real)
function brushGlyphs(ctx, w, h, R, { ink = "rgba(20,16,12,0.9)", cols = 2, rowsPer = 7, x0 = 0.18, x1 = 0.82, y0 = 0.1, y1 = 0.9, size = 1 } = {}) {
  ctx.strokeStyle = ink;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const cw = (x1 - x0) * w / cols;
  const ch = (y1 - y0) * h / rowsPer;
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rowsPer; r++) {
      if (R() < 0.12) continue;
      const cx = x1 * w - (c + 0.5) * cw, cy = y0 * h + (r + 0.5) * ch;
      const s = Math.min(cw, ch) * 0.42 * size;
      const n = 2 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) {
        ctx.lineWidth = s * (0.12 + R() * 0.14);
        ctx.beginPath();
        const ax = cx + (R() - 0.5) * s * 1.6, ay = cy + (R() - 0.5) * s * 1.6;
        const bx = cx + (R() - 0.5) * s * 1.6, by = cy + (R() - 0.5) * s * 1.6;
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cx + (R() - 0.5) * s, cy + (R() - 0.5) * s, bx, by);
        ctx.stroke();
      }
    }
}
const texTablet = () =>
  drawTex("tablet", 128, 256, (ctx, w, h, R) => {
    ctx.fillStyle = "#8a877e";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(${R() < 0.5 ? "40,40,36" : "190,188,176"},${R() * 0.12})`;
      ctx.fillRect(R() * w, R() * h, 2 + R() * 10, 2 + R() * 10);
    }
    ctx.strokeStyle = "rgba(40,38,34,0.7)";
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    brushGlyphs(ctx, w, h, R, { ink: "rgba(38,36,32,0.85)", cols: 2, rowsPer: 8, y0: 0.08, y1: 0.92 });
    ctx.fillStyle = "rgba(70,90,40,0.35)";
    for (let i = 0; i < 30; i++) ctx.fillRect(R() * w, h * (0.8 + R() * 0.2), 4 + R() * 12, 3 + R() * 8);
  });
const texScroll = () =>
  drawTex("scroll", 128, 320, (ctx, w, h, R) => {
    ctx.fillStyle = "#2c3238";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#d8ceb4";
    ctx.fillRect(w * 0.12, h * 0.16, w * 0.76, h * 0.66);
    ctx.fillStyle = "rgba(120,90,50,0.12)";
    for (let i = 0; i < 60; i++) ctx.fillRect(w * 0.12 + R() * w * 0.7, h * 0.16 + R() * h * 0.6, 3 + R() * 9, 3 + R() * 9);
    brushGlyphs(ctx, w, h, R, { ink: "rgba(18,14,10,0.92)", cols: 1, rowsPer: 4, x0: 0.2, x1: 0.8, y0: 0.2, y1: 0.75, size: 1.25 });
    ctx.fillStyle = "#9a2a1e";
    ctx.fillRect(w * 0.3, h * 0.72, w * 0.1, w * 0.1);
  });

// brasão inventado: anel com três losangos empilhados e duas folhas
function drawCrest(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();
  for (let i = -1; i <= 1; i++) {
    const y = cy + i * r * 0.38;
    const s = r * (0.26 - Math.abs(i) * 0.03);
    ctx.beginPath();
    ctx.moveTo(cx, y - s * 0.7); ctx.lineTo(cx + s, y); ctx.lineTo(cx, y + s * 0.7); ctx.lineTo(cx - s, y);
    ctx.closePath();
    ctx.fill();
  }
  for (const sd of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + sd * r * 0.55, cy + r * 0.1, r * 0.1, r * 0.32, sd * 0.35, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
const texJinmaku = () =>
  drawTex("jinmaku", 512, 256, (ctx, w, h, R) => {
    ctx.fillStyle = "#d9d2c0";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#24242a";
    ctx.fillRect(0, h * 0.2, w, h * 0.17);
    ctx.fillRect(0, h * 0.63, w, h * 0.17);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = "rgba(60,50,40,0.25)";
      ctx.fillRect((i + 1) * w / 4 - 1, 0, 2, h);
    }
    ctx.fillStyle = "#d9d2c0";
    ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.3, 0, TAU); ctx.fill();
    drawCrest(ctx, w / 2, h / 2, h * 0.24, "#24242a");
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(70,55,35,0.3)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
const texNobori = () =>
  drawTex("nobori", 128, 512, (ctx, w, h, R) => {
    ctx.fillStyle = "#2a3140";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#cfc6ae";
    ctx.fillRect(0, 0, w, h * 0.06);
    ctx.fillStyle = "#cfc6ae";
    ctx.beginPath(); ctx.arc(w / 2, h * 0.2, w * 0.36, 0, TAU); ctx.fill();
    drawCrest(ctx, w / 2, h * 0.2, w * 0.28, "#2a3140");
    brushGlyphs(ctx, w, h, R, { ink: "rgba(214,206,186,0.95)", cols: 1, rowsPer: 4, x0: 0.25, x1: 0.75, y0: 0.38, y1: 0.95, size: 1.1 });
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "rgba(0,0,0,0.2)"); g.addColorStop(0.5, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });

// =====================================================================================  materiais
// sat: saturação do albedo (madeira envelhecida fica acinzentada); tile: metros por repetição de UV
const MATS = {
  wood: { tile: 2.2, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0xc4b8a8, roughness: 0.9, sat: 0.4, bright: 1.55 }) },
  woodDark: { tile: 2.2, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0x7c7068, roughness: 0.85, sat: 0.45, bright: 1.45 }) },
  woodPolish: { tile: 3.0, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0xa08068, roughness: 0.38, sat: 0.8, bright: 1.35 }) },
  woodNew: { tile: 2.2, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0xd8c8b0, roughness: 0.8, sat: 0.65, bright: 1.4 }) },
  bark: { tile: 0.9, f: () => std({ map: fileTexCrop("bark_albedo", 0, 0.5), normalMap: fileTexCrop("bark_normal", 0, 0.5, false), color: 0x9a9088, roughness: 0.95, sat: 0.6, bright: 1.4 }) },
  vermilion: { tile: 1.6, f: () => { const t = texVermilion(); return std({ map: t.map, normalMap: t.normalMap, roughness: 0.75 }); } },
  lacquer: { tile: 2, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x2c2826, roughness: 0.6, sat: 0.2 }) },
  stone: { tile: 2.4, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0xcfcac0, roughness: 0.95, sat: 0.5, bright: 1.7 }) },
  stoneDark: { tile: 2.4, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x8e8a82, roughness: 0.95, sat: 0.5, bright: 1.7 }) },
  cutStone: { tile: 2.6, f: () => std({ map: fileTex("castle_stone_albedo"), color: 0xa8a49c, roughness: 0.92, sat: 0.35, bright: 1.5 }) },
  drystone: { tile: 4.5, f: () => { const t = texDrystone(); return std({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.95 }); } },
  tile: { tile: 1.25, f: () => { const t = texTile(); return std({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.62, metalness: 0.05 }); } },
  tileEdge: { tile: 1.25, f: () => { const t = texTileEdge(); return std({ map: t.map, normalMap: t.normalMap, roughness: 0.6 }); } },
  ridge: { tile: 1.6, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x4a4b4e, roughness: 0.65, sat: 0.2, bright: 1.3 }) },
  thatch: { tile: 1.6, f: () => { const t = texThatch(); return std({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 1 }); } },
  plaster: { tile: 2.5, f: () => { const t = texPlaster(); return std({ map: t.map, normalMap: t.normalMap, roughness: 0.95 }); } },
  shoji: { tile: 0, f: () => { const t = texShoji(); return std({ map: t.map, normalMap: t.normalMap, roughness: 0.9, side: THREE.DoubleSide }); } },
  lattice: { tile: 0, f: () => { const t = texLattice(); return std({ map: t.map, normalMap: t.normalMap, roughness: 0.85 }); } },
  earth: { tile: 3, f: () => std({ map: fileTex("terrain_path_albedo"), color: 0xc8b8a4, roughness: 0.97, sat: 0.7 }) },
  mud: { tile: 3, f: () => std({ map: fileTex("terrain_path_albedo"), color: 0x8a8070, roughness: 0.45, sat: 0.6 }) },
  water: { tile: 4, cast: false, f: () => std({ color: 0x2a3230, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85 }) },
  moss: { tile: 2, f: () => std({ map: fileTex("terrain_grass_albedo"), color: 0x9aa078, roughness: 1, sat: 0.55 }) },
  forest: { tile: 3, f: () => std({ map: fileTex("terrain_forest_albedo"), color: 0xb0a898, roughness: 1, sat: 0.7 }) },
  straw: { tile: 1, f: () => { const t = texThatch(); return std({ map: t.map, normalMap: t.normalMap, color: 0xe0d0a8, roughness: 1 }); } },
  weave: { tile: 0.6, f: () => { const t = texWeave(); return std({ map: t.map, normalMap: t.normalMap, roughness: 1 }); } },
  rope: { tile: 0.5, f: () => { const t = texRope(); return std({ map: t.map, normalMap: t.normalMap, roughness: 1 }); } },
  paper: { tile: 1, f: () => std({ color: 0xe6e0d0, roughness: 0.9, side: THREE.DoubleSide }) },
  clothRed: { tile: 1, f: () => std({ color: 0x8a2a20, roughness: 0.95, side: THREE.DoubleSide }) },
  cloth: { tile: 1, f: () => std({ color: 0xb8ae98, roughness: 0.95, side: THREE.DoubleSide }) },
  jinmaku: { tile: 0, f: () => std({ map: texJinmaku(), roughness: 0.95, side: THREE.DoubleSide }) },
  nobori: { tile: 0, f: () => std({ map: texNobori(), roughness: 0.95, side: THREE.DoubleSide }) },
  scroll: { tile: 0, f: () => std({ map: texScroll(), roughness: 0.9, side: THREE.DoubleSide }) },
  tablet: { tile: 0, f: () => std({ map: texTablet(), roughness: 0.95 }) },
  bronze: { tile: 1.5, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x7a8a70, roughness: 0.55, metalness: 0.75, sat: 0.3 }) },
  iron: { tile: 1.5, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x4a4440, roughness: 0.6, metalness: 0.7, sat: 0.4 }) },
  steel: { tile: 1, f: () => std({ color: 0x8c8a86, roughness: 0.35, metalness: 0.9 }) },
  ceramic: { tile: 1, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x6a4a38, roughness: 0.45, sat: 0.5 }) },
  clay: { tile: 1, f: () => std({ map: fileTex("terrain_path_albedo"), color: 0xd09a78, roughness: 0.9, sat: 0.8 }) },
  wax: { tile: 1, f: () => std({ color: 0xe8dcc0, roughness: 0.6, emissive: 0x442a10, emissiveIntensity: 0.4 }) },
  ash: { tile: 1, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x5c5854, roughness: 1, sat: 0.1 }) },
  vine: { tile: 0, cast: true, f: () => std({ map: texVine().map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }) },
  grass: { tile: 0, cast: false, f: () => std({ map: texDryGrass().map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }) },
  glow: { tile: 1, cast: false, f: () => std({ color: 0x2a1408, emissive: 0xffa04a, emissiveIntensity: 2.2, roughness: 1 }) },
  ember: { tile: 0.6, cast: false, f: () => std({ map: fileTex("terrain_rock_albedo"), emissiveMap: fileTex("terrain_rock_albedo"), color: 0x1a1210, emissive: 0xff6a20, emissiveIntensity: 1.6, roughness: 1 }) },
  fire: { tile: 0, cast: false, f: () => fx(texFlame().map, 0xd88a48) },
  smoke: { tile: 0, cast: false, f: () => { const m = fx(texSoft().map, 0x9a948a); m.blending = THREE.NormalBlending; m.opacity = 0.35; return m; } },
  halo: { tile: 0, cast: false, f: () => { const m = fx(texSoft().map, 0xffb060); m.opacity = 0.55; return m; } },
  smokeAdd: { tile: 0, cast: false, f: () => fx(texSoft().map, 0xc8c2b8) },
};

function std(o) {
  const { sat, bright, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...rest });
  if (bright) m.color.multiplyScalar(bright);
  if (sat !== undefined && sat !== 1) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, ${sat.toFixed(3)});`,
      );
    };
    m.customProgramCacheKey = () => "kitsat" + sat;
  }
  return m;
}
function fx(map, color) {
  return new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true, fog: true });
}
function getMat(k) {
  if (_mats.has(k)) return _mats.get(k);
  const def = MATS[k];
  if (!def) throw new Error("kit: material desconhecido " + k);
  const m = def.f();
  m.name = "kit:" + k;
  _mats.set(k, m);
  return m;
}

/** Libera materiais e texturas compartilhados pelo kit (chame ao sair da região). */
export function disposeKitCaches() {
  for (const m of _mats.values()) m.dispose();
  _mats.clear();
  for (const t of _tex.values()) {
    if (t.isTexture) t.dispose();
    else { t.map?.dispose(); t.normalMap?.dispose(); }
  }
  _tex.clear();
}
/** Libera as geometrias de um grupo criado pelo kit (os materiais ficam no cache). */
export function disposeKitObject(group) {
  group.traverse((o) => o.geometry?.dispose());
}

// =====================================================================================  montador
const MOSS = [0.5, 0.6, 0.3];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

function toRGB(c) {
  if (Array.isArray(c)) return c;
  const col = new THREE.Color(c);
  return [col.r, col.g, col.b];
}

class Kit {
  constructor(name, seed = 1) {
    this.name = name;
    this.R = rng(seed);
    this.seed = seed;
    this.parts = new Map();
    this.dyn = [];
    this.colliders = [];
    this.floors = [];
    this.lights = [];
    this.updaters = [];
    this.heights = [];
    this.moss = 0;
  }
  r(a = 0, b = 1) { return a + (b - a) * this.R(); }

  /**
   * Adiciona uma geometria. o: { p:[x,y,z], r:[x,y,z], s:[x,y,z], m:Matrix4, uv:number|false, grain:'x'|'y'|'z',
   *  tint, vary, moss, mossH, dirt, jit, jitF, smooth }
   */
  add(mk, g, o = {}) {
    const def = MATS[mk];
    if (!def) throw new Error("kit: material desconhecido " + mk);
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const tile = o.uv ?? def.tile;
    if (tile) projectUV(g, tile, o.grain, this.R);
    else if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (o.m) g.applyMatrix4(o.m);
    else {
      _e.set(...(o.r ?? [0, 0, 0]));
      _m4.compose(_v.set(...(o.p ?? [0, 0, 0])), _q.setFromEuler(_e), _n.set(...(o.s ?? [1, 1, 1])));
      g.applyMatrix4(_m4);
    }
    const pos = g.attributes.position;
    if (o.jit) {
      const f = o.jitF ?? 1.3, a = o.jit, s = this.seed;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        pos.setXYZ(i,
          x + (noise3(x * f, y * f, z * f, s + 1) - 0.5) * 2 * a,
          y + (noise3(x * f, y * f, z * f, s + 2) - 0.5) * 2 * a * (o.jitY ?? 1),
          z + (noise3(x * f, y * f, z * f, s + 3) - 0.5) * 2 * a);
      }
      g.computeVertexNormals();
    } else if (o.smooth) g.computeVertexNormals();
    // cor por vértice: tinta, variação, musgo (bases e faces voltadas para cima), sujeira junto ao chão
    const base = toRGB(o.tint ?? 0xffffff);
    const vary = 1 + (this.R() - 0.5) * 2 * (o.vary ?? 0.08);
    const moss = o.moss ?? this.moss;
    const mossH = o.mossH ?? 0.5;
    const dirt = o.dirt ?? 0.5;
    const nrm = g.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      let r = base[0] * vary, gg = base[1] * vary, b = base[2] * vary;
      if (moss > 0) {
        const up = clamp(nrm.getY(i)) ** 2;
        const low = clamp(1 - y / mossH);
        const patch = sstep(0.3, 0.7, noise3(x * 1.4, y * 1.4, z * 1.4, 77));
        const w = clamp(moss * (up * 0.85 + low * 0.9) * patch * 1.4);
        r = lerp(r, MOSS[0], w); gg = lerp(gg, MOSS[1], w); b = lerp(b, MOSS[2], w);
      }
      const dk = 1 - dirt * 0.4 * clamp(1 - y / 0.6);
      col[i * 3] = r * dk; col[i * 3 + 1] = gg * dk; col[i * 3 + 2] = b * dk;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (!this.parts.has(mk)) this.parts.set(mk, []);
    this.parts.get(mk).push(g);
    return g;
  }

  /** caixa por cantos mínimo/máximo */
  boxMM(mk, a, b, o = {}) {
    const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), d = Math.abs(b[2] - a[2]);
    return this.add(mk, new THREE.BoxGeometry(w, h, d, o.seg ?? 1, o.segY ?? 1, o.segZ ?? o.seg ?? 1), {
      ...o, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    });
  }
  /** caixa por centro e tamanho (rotação opcional em o.r) */
  box(mk, x, y, z, w, h, d, o = {}) {
    return this.add(mk, new THREE.BoxGeometry(w, h, d, o.seg ?? 1, o.segY ?? 1, o.segZ ?? o.seg ?? 1), { ...o, p: [x, y, z] });
  }
  /** viga retangular entre dois pontos */
  beam(mk, a, b, w, h, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const dir = B.clone().sub(A).normalize();
    const up = Math.abs(dir.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4().lookAt(A, B, up);
    if (o.roll) m.multiply(new THREE.Matrix4().makeRotationZ(o.roll));
    m.setPosition(A.add(B).multiplyScalar(0.5));
    return this.add(mk, new THREE.BoxGeometry(w, h, len + (o.ext ?? 0), 1, 1, o.segL ?? 1), { ...o, m });
  }
  /** cilindro entre dois pontos */
  post(mk, a, b, r0, r1 = r0, seg = 8, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(r1, r0, len, seg, o.segL ?? 1, o.open ?? false);
    const dir = B.clone().sub(A).normalize();
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    m.setPosition(A.add(B).multiplyScalar(0.5));
    return this.add(mk, g, { ...o, m });
  }
  /** cilindro vertical com base em (x, y, z) */
  cyl(mk, x, y, z, rTop, rBot, h, seg = 8, o = {}) {
    return this.add(mk, new THREE.CylinderGeometry(rTop, rBot, h, seg, o.segY ?? 1, o.open ?? false), { ...o, p: [x, y + h / 2, z] });
  }
  /** sólido de revolução: pts = [[r, y], ...] */
  lathe(mk, pts, seg, o = {}) {
    return this.add(mk, new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg), { smooth: true, ...o });
  }
  /** quadrilátero (4 pontos, sentido anti-horário visto de frente); dupla face com o.both */
  quad(mk, a, b, c, d, o = {}) {
    const pos = [...a, ...b, ...c, ...a, ...c, ...d];
    const uv = o.uvs ?? [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
    if (o.both) { pos.push(...a, ...c, ...b, ...a, ...d, ...c); uv.push(0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return this.add(mk, g, { uv: o.uv ?? false, ...o });
  }
  /** cartões cruzados (tufos de capim, chamas) */
  cards(mk, x, y, z, w, h, n = 2, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI + (o.rot ?? 0);
      const g = new THREE.PlaneGeometry(w, h);
      g.translate(0, h / 2, 0);
      this.add(mk, g, { uv: false, ...o, p: [x, y, z], r: [o.tilt ?? 0, a, 0] });
    }
  }

  // ---------------------------------------------------------------- colisores e pisos
  circle(x, z, r) { this.colliders.push({ type: "circle", x: +x.toFixed(3), z: +z.toFixed(3), r: +r.toFixed(3) }); }
  seg(x1, z1, x2, z2, r = 0.1) { this.colliders.push({ type: "seg", x1: +x1.toFixed(3), z1: +z1.toFixed(3), x2: +x2.toFixed(3), z2: +z2.toFixed(3), r: +r.toFixed(3) }); }
  /** caixa sólida no chão como cápsula (um segmento ao longo do lado maior) */
  solid(x, z, w, d, rot = 0) {
    const long = w >= d;
    const half = Math.max(0, (long ? w - d : d - w) / 2);
    const r = (long ? d : w) / 2;
    const c = Math.cos(rot), s = Math.sin(rot);
    const dx = long ? half : 0, dz = long ? 0 : half;
    // rotação em Y (mesma convenção do three.js: x' = x cos + z sin, z' = -x sin + z cos)
    const ax = dx * c + dz * s, az = -dx * s + dz * c;
    if (half < 0.01) this.circle(x, z, Math.hypot(w, d) / 2 * 0.85);
    else this.seg(x - ax, z - az, x + ax, z + az, r);
  }
  floor(x, z, w, d, h, rot = 0) {
    this.floors.push({ type: "rect", x: +x.toFixed(3), z: +z.toFixed(3), w: +w.toFixed(3), d: +d.toFixed(3), rot, h: +h.toFixed(3) });
  }
  /** função de altura adicional (escadas, rampas): fn(x, z) -> número | null */
  height(fn) { this.heights.push(fn); }
  light(x, y, z, color = 0xffa050, intensity = 1, flicker = false) {
    this.lights.push({ x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3), color, intensity, flicker });
  }

  build() {
    const g = new THREE.Group();
    g.name = this.name;
    let tris = 0, calls = 0;
    for (const [mk, list] of this.parts) {
      for (const p of list) if (!p.index) p.setIndex([...Array(p.attributes.position.count).keys()]);
      const geo = mergeGeometries(list, false);
      if (!geo) throw new Error("kit: falha ao fundir " + mk);
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      for (const p of list) p.dispose();
      const mesh = new THREE.Mesh(geo, getMat(mk));
      mesh.name = this.name + ":" + mk;
      mesh.castShadow = MATS[mk].cast !== false;
      mesh.receiveShadow = MATS[mk].cast !== false;
      if (MATS[mk].cast === false) mesh.renderOrder = 2;
      g.add(mesh);
      tris += geo.index.count / 3;
      calls++;
    }
    for (const d of this.dyn) {
      g.add(d);
      d.traverse((o) => { if (o.isMesh) { calls++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    }
    const floors = this.floors;
    const heights = this.heights;
    g.userData.colliders = this.colliders;
    if (floors.length) g.userData.floors = floors;
    if (this.lights.length) g.userData.lights = this.lights;
    if (heights.length || floors.length) {
      g.userData.heightAt = (x, z) => {
        let best = null;
        for (const fn of heights) {
          const h = fn(x, z);
          if (h != null && (best == null || h > best)) best = h;
        }
        for (const f of floors) {
          const c = Math.cos(f.rot || 0), s = Math.sin(f.rot || 0);
          const dx = x - f.x, dz = z - f.z;
          const lx = dx * c - dz * s, lz = dx * s + dz * c;
          if (Math.abs(lx) <= f.w / 2 && Math.abs(lz) <= f.d / 2 && (best == null || f.h > best)) best = f.h;
        }
        return best;
      };
    }
    if (this.updaters.length) {
      const ups = this.updaters;
      g.userData.update = (t) => { for (const u of ups) u(t); };
    }
    g.userData.stats = { tris: Math.round(tris), drawCalls: calls };
    g.userData.kit = this.name;
    return g;
  }
}

// projeção de UV por eixo dominante (em espaço local, antes da transformação); o eixo mais longo
// (ou `grain`) vira V, alinhando o veio da madeira ao comprimento da peça
function projectUV(g, tile, grain, R) {
  const pos = g.attributes.position, nrm = g.attributes.normal;
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const size = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
  const L = grain ? "xyz".indexOf(grain) : size.indexOf(Math.max(...size));
  const ou = R() * 7, ov = R() * 7;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const n = [Math.abs(nrm.getX(i)), Math.abs(nrm.getY(i)), Math.abs(nrm.getZ(i))];
    const N = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2;
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    let a, b;
    const rest = [0, 1, 2].filter((k) => k !== N);
    if (rest.includes(L)) { b = L; a = rest[0] === L ? rest[1] : rest[0]; }
    else { a = rest[0]; b = rest[1]; }
    uv[i * 2] = p[a] / tile + ou;
    uv[i * 2 + 1] = p[b] / tile + ov;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

// =====================================================================================  telhado curvo
/**
 * Telhado irimoya (quatro águas com empena) curvo, com beirais levantados nos cantos.
 * vg = fração da subida em que a parte de quatro águas vira empena (0 = kirizuma/duas águas,
 * 1 = quatro águas puras). Cumeeira ao longo de X. Devolve funções de altura.
 */
function curvedRoof(kit, P) {
  const {
    cx = 0, cz = 0, y0, a, b, H, vg = 0.55, p = 1.6, up = 0.5, thick = 0.3,
    top = "tile", under = "woodDark", edge = "tileEdge", verge = "wood", gable = "wood",
    nu = 18, nv = 12, ruin = 0, seed = 1, ridgeH = 0.42, style = "tile", tileSize, moss = 0.2,
    gableInset = 0.35, noRidge = false, sagAmt = 0.05, cut = null,
  } = P;
  const xg = Math.max(0.2, a - b * vg);
  const f = (v) => Math.pow(clamp(v), p);
  const lift = (x, z, v) => {
    const ax = Math.abs(x) / a, az = Math.abs(z) / b;
    const c = sstep(0.35, 1, ax) * sstep(0.35, 1, az);
    const e = (1 - v) ** 3;
    // leve abaulamento irregular (madeira cedendo com a idade)
    const sag = (noise3(x * 0.4, 0, z * 0.4, seed) - 0.5) * sagAmt * 2 * Math.sin(Math.PI * clamp(v));
    return up * (c ** 1.3) * e * 1.6 + up * 0.18 * e + sag;
  };
  const hTop = (x, z, v) => y0 + H * f(v) + lift(x, z, v);
  const vAt = (x, z) => {
    const ax = Math.abs(x), az = Math.abs(z);
    let v = 1 - az / b;
    if (ax > xg) v = Math.min(v, (a - ax) / b);
    return clamp(v);
  };
  const out = {
    xg,
    top: (x, z) => hTop(x, z, vAt(x, z)),
    under: (x, z) => hTop(x, z, vAt(x, z)) - thick,
    ridgeY: hTop(0, 0, 1),
  };
  const hole = (x, z) => {
    if (cut && cut(x + cx, z + cz)) return 2;
    if (ruin <= 0) return 0;
    const n = noise3(x * 0.38 + 3.1, 1.7, z * 0.38 - 2.2, seed + 9);
    if (n < 1 - ruin * 0.42) return 0;
    return noise3(x * 1.1, 4.2, z * 1.1, seed + 13) > 0.45 ? 2 : 1; // 2 = aberto até o céu, 1 = mostra tábuas
  };
  // comprimento de arco ao longo da subida, para UV em metros
  const arc = (v0) => {
    let s = 0, prev = 0;
    const n = 24;
    for (let i = 1; i <= n; i++) {
      const v = (v0 * i) / n;
      s += Math.hypot(b * (v - prev), H * (f(v) - f(prev)));
      prev = v;
    }
    return s;
  };
  const tsz = tileSize ?? MATS[top].tile;

  // faces: param (u in [0,1], v) -> [x, z]
  const vRowsA = vg > 0 ? Math.max(2, Math.round(nv * vg)) : 0;
  const vRowsB = vg < 1 ? Math.max(2, Math.round(nv * (1 - vg))) : 0;
  const vs = [];
  for (let i = 0; i <= vRowsA; i++) vs.push((vg * i) / Math.max(1, vRowsA));
  for (let i = vRowsA ? 1 : 0; i <= vRowsB; i++) vs.push(vg + ((1 - vg) * i) / Math.max(1, vRowsB));
  const hw = (v) => (v < vg ? a - b * v : xg);
  const faces = [
    { vs, uvU: "x", at: (u, v) => [(2 * u - 1) * hw(v), b * (1 - v)], out: [0, 1] },
    { vs, uvU: "x", at: (u, v) => [-(2 * u - 1) * hw(v), -b * (1 - v)], out: [0, -1] },
  ];
  if (vg > 0) {
    const vsS = vs.filter((v) => v <= vg + 1e-6);
    faces.push({ vs: vsS, uvU: "z", side: true, at: (u, v) => [a - b * v, -(2 * u - 1) * b * (1 - v)], out: [1, 0] });
    faces.push({ vs: vsS, uvU: "z", side: true, at: (u, v) => [-(a - b * v), (2 * u - 1) * b * (1 - v)], out: [-1, 0] });
  }
  const arcs = vs.map((v) => arc(v));
  const arcOf = (v) => arcs[vs.findIndex((q) => Math.abs(q - v) < 1e-9)];

  const T = { pos: [], uv: [] }, U = { pos: [], uv: [] }, Bd = { pos: [], uv: [] }, E = { pos: [], uv: [] };
  const tri = (L, A, B, C, ua, ub, uc) => { L.pos.push(...A, ...B, ...C); L.uv.push(...ua, ...ub, ...uc); };
  const quadT = (L, A, B, C, D, ua, ub, uc, ud, upward) => {
    // garante orientação: normal para cima (upward=true) ou para baixo
    const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    const ok = upward ? ny > 0 : ny < 0;
    if (ok) { tri(L, A, B, C, ua, ub, uc); tri(L, A, C, D, ua, uc, ud); }
    else { tri(L, A, C, B, ua, uc, ub); tri(L, A, D, C, ua, ud, uc); }
  };
  const nuF = (fc) => (fc.side ? Math.max(4, Math.round(nu * (b / a) * 0.9)) : nu);
  for (const fc of faces) {
    const NU = nuF(fc);
    const grid = [];
    for (let j = 0; j < fc.vs.length; j++) {
      const row = [];
      for (let i = 0; i <= NU; i++) {
        const v = fc.vs[j];
        const [x, z] = fc.at(i / NU, v);
        const y = hTop(x, z, v);
        row.push({ x, z, y, v, s: arcOf(v), uu: (fc.uvU === "x" ? x : z) });
      }
      grid.push(row);
    }
    for (let j = 0; j < grid.length - 1; j++)
      for (let i = 0; i < NU; i++) {
        const q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
        const P3 = (k, dy = 0) => [q[k].x + cx, q[k].y + dy, q[k].z + cz];
        const uvT = (k) => [q[k].uu / tsz, q[k].s / tsz];
        const mx = (q[0].x + q[2].x) / 2, mz = (q[0].z + q[2].z) / 2;
        const hl = q[0].v > 0.02 ? hole(mx, mz) : 0;
        if (!hl) quadT(T, P3(0), P3(1), P3(2), P3(3), uvT(0), uvT(1), uvT(2), uvT(3), true);
        else if (hl === 1) quadT(Bd, P3(0, -0.12), P3(1, -0.12), P3(2, -0.12), P3(3, -0.12), uvT(0), uvT(1), uvT(2), uvT(3), true);
        if (hl !== 2) quadT(U, P3(0, -thick), P3(1, -thick), P3(2, -thick), P3(3, -thick), uvT(0), uvT(1), uvT(2), uvT(3), false);
      }
    // testeira do beiral (v = 0)
    const r0 = grid[0];
    for (let i = 0; i < NU; i++) {
      const A = r0[i], B = r0[i + 1];
      const pA = [A.x + cx, A.y, A.z + cz], pB = [B.x + cx, B.y, B.z + cz];
      const lo = thick + 0.06;
      const quad = [pA, pB, [pB[0], pB[1] - lo, pB[2]], [pA[0], pA[1] - lo, pA[2]]];
      const uvs = [[A.uu / 1.25, 1], [B.uu / 1.25, 1], [B.uu / 1.25, 0], [A.uu / 1.25, 0]];
      pushFacing(E, quad, uvs, fc.out);
    }
  }
  const mk = (L, matKey, o = {}) => {
    if (!L.pos.length) return;
    let g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(L.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(L.uv, 2));
    if (o.weld !== false) g = mergeVertices(g, 1e-4);
    g.computeVertexNormals();
    kit.add(matKey, g, { uv: false, moss, mossH: -1, dirt: 0, vary: 0.02, ...o });
  };
  mk(T, top, { tint: style === "thatch" ? 0xc8bfae : 0xffffff });
  mk(U, under, { moss: 0, tint: 0xb0a89c });
  mk(Bd, under, { moss: 0.3, tint: 0x8a8076 });
  mk(E, edge, { moss: 0.1, weld: false });

  // empenas (tímpano) e tábuas de beirada (hafu)
  if (vg < 1) {
    const vB = vs.filter((v) => v >= vg - 1e-6);
    for (const sx of [-1, 1]) {
      const xp = sx * (xg - gableInset) + cx;
      const baseY = hTop(xg, b * (1 - vg), vg) - thick * 0.5;
      const pts = [];
      for (const v of vB) pts.push([b * (1 - v), hTop(xg, b * (1 - v), v) - thick - 0.02]);
      for (let k = vB.length - 2; k >= 0; k--) pts.push([-b * (1 - vB[k]), hTop(xg, -b * (1 - vB[k]), vB[k]) - thick - 0.02]);
      const G = { pos: [], uv: [] };
      const c0 = [xp, baseY, cz];
      for (let k = 0; k < pts.length - 1; k++) {
        const A = [xp, pts[k][1], pts[k][0] + cz], B = [xp, pts[k + 1][1], pts[k + 1][0] + cz];
        const ua = [pts[k][0] / 2, A[1] / 2], ub = [pts[k + 1][0] / 2, B[1] / 2], uc = [0, baseY / 2];
        G.pos.push(...c0, ...A, ...B, ...c0, ...B, ...A);
        G.uv.push(...uc, ...ua, ...ub, ...uc, ...ub, ...ua);
      }
      // base da empena até as extremidades
      const zE = b * (1 - vg);
      const A0 = [xp, pts[0][1], pts[0][0] + cz], A1 = [xp, pts[pts.length - 1][1], pts[pts.length - 1][0] + cz];
      G.pos.push(...c0, ...A1, ...A0, ...c0, ...A0, ...A1);
      G.uv.push(0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(G.pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(G.uv, 2));
      g.computeVertexNormals();
      kit.add(gable, g, { uv: false, moss: 0, dirt: 0, tint: 0xa89c90 });
      // degrau (patamar) entre a água lateral e a empena
      if (vg > 0) {
        const yS = hTop(xg, 0, vg) + 0.01;
        const xa = sx * (xg - gableInset - 0.02) + cx, xb = sx * (xg + 0.02) + cx;
        const q = sx > 0 ? [[xa, yS, cz + zE], [xb, yS, cz + zE], [xb, yS, cz - zE], [xa, yS, cz - zE]] : [[xb, yS, cz + zE], [xa, yS, cz + zE], [xa, yS, cz - zE], [xb, yS, cz - zE]];
        kit.quad(top, q[0], q[1], q[2], q[3], { uvs: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1].map((t, i) => (i % 2 ? t * zE * 2 : t * gableInset) / 1.25), moss, mossH: -1, dirt: 0 });
        // telhas do patamar viradas para cima (ordem já anti-horária vista de cima)
      }
      // hafu: tábua larga seguindo a borda da empena (dupla face)
      for (const sz of [-1, 1]) {
        for (let k = 0; k < vB.length - 1; k++) {
          const v0 = vB[k], v1 = vB[k + 1];
          const z0 = sz * b * (1 - v0), z1 = sz * b * (1 - v1);
          const y0t = hTop(xg, z0, v0) + 0.06, y1t = hTop(xg, z1, v1) + 0.06;
          const x = sx * (xg + 0.02) + cx;
          const dropA = thick + 0.28, dropB = thick + 0.28;
          kit.quad(verge, [x, y0t - dropA, z0 + cz], [x, y1t - dropB, z1 + cz], [x, y1t, z1 + cz], [x, y0t, z0 + cz], { both: true, uvs: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], moss: 0, dirt: 0, tint: 0x9a8e84 });
        }
      }
    }
  }

  // cumeeiras
  if (!noRidge) {
    const R = kit.R;
    const ridgeSeg = (pts, w, h) => {
      for (let k = 0; k < pts.length - 1; k++) {
        if (ruin > 0 && R() < ruin * 0.18) continue;
        const A = pts[k], B = pts[k + 1];
        kit.beam(style === "thatch" ? "woodDark" : "ridge", [A[0] + cx, A[1] + h * 0.3, A[2] + cz], [B[0] + cx, B[1] + h * 0.3, B[2] + cz], w, h, { ext: 0.06, moss: moss * 0.6, dirt: 0 });
      }
    };
    const yR = hTop(0, 0, 1);
    if (style === "thatch") {
      // cumeeira de sapé: rolo espesso coberto por tábuas, com travessas cruzadas
      kit.box("thatch", cx, yR + 0.12, cz, xg * 2 + 0.3, 0.42, 0.9, { moss: moss, mossH: -1, dirt: 0, tint: 0xa89a86 });
      kit.box("woodDark", cx, yR + 0.36, cz, xg * 2 + 0.4, 0.1, 0.5, { dirt: 0 });
      const n = Math.max(3, Math.round(xg * 2 / 1.1));
      for (let i = 0; i < n; i++) {
        const x = cx - xg + 0.2 + (i / (n - 1)) * (xg * 2 - 0.4);
        if (ruin > 0 && R() < ruin * 0.3) continue;
        kit.beam("woodDark", [x, yR - 0.1, cz - 0.55], [x, yR + 0.62, cz + 0.42], 0.08, 0.08, { dirt: 0 });
        kit.beam("woodDark", [x, yR - 0.1, cz + 0.55], [x, yR + 0.62, cz - 0.42], 0.08, 0.08, { dirt: 0 });
      }
    } else if (style === "board") {
      // telhado de tábuas/casca: cumeeira simples com cobre-junta
      kit.box("woodDark", cx, yR + ridgeH * 0.3, cz, xg * 2 + 0.16, ridgeH, ridgeH * 1.6, { dirt: 0, moss: moss * 0.5 });
      kit.box("woodDark", cx, yR + ridgeH * 0.85, cz, xg * 2 + 0.24, ridgeH * 0.35, ridgeH * 2.2, { dirt: 0, moss: moss * 0.5 });
    } else {
      // cumeeira principal com onigawara nas pontas
      const rs = ridgeH / 0.42;
      ridgeSeg([[-xg - 0.1 * rs, yR, 0], [xg + 0.1 * rs, yR, 0]], 0.42 * rs, ridgeH * 1.25);
      for (const sx of [-1, 1]) {
        kit.box("ridge", cx + sx * (xg + 0.05 * rs), yR + ridgeH * 0.85, cz, 0.24 * rs, ridgeH * 1.6, 0.56 * rs, { dirt: 0, moss: moss * 0.5 });
        kit.beam("ridge", [cx + sx * (xg - 0.05 * rs), yR + ridgeH * 1.5, cz], [cx + sx * (xg + 0.35 * rs), yR + ridgeH * 1.9, cz], 0.12 * rs, 0.12 * rs, { dirt: 0 });
      }
      // cumeeiras descendentes (empena) e de canto (quatro águas)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const pts = [];
          const vB = vs.filter((v) => v >= vg - 1e-6).reverse();
          if (vg < 1) for (const v of vB) pts.push([sx * xg, hTop(xg, b * (1 - v), v), sz * b * (1 - v)]);
          const vA = vs.filter((v) => v <= vg + 1e-6).reverse();
          for (const v of vA) {
            if (vg < 1 && Math.abs(v - vg) < 1e-6) continue;
            const x = a - b * v, z = b * (1 - v);
            pts.push([sx * x, hTop(x, z, v), sz * z]);
          }
          const ext = pts[pts.length - 1];
          pts[pts.length - 1] = [ext[0] + sx * 0.12 * rs, ext[1] + 0.1 * rs, ext[2] + sz * 0.12 * rs];
          ridgeSeg(pts, 0.3 * rs, ridgeH * 0.8);
        }
    }
  }
  return out;
}
// faixa vertical com as duas faces (testeira do beiral)
function pushFacing(L, quad, uvs) {
  for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { L.pos.push(...quad[k]); L.uv.push(...uvs[k]); }
}

// =====================================================================================  auxiliares de forma
// curva uma geometria ao longo de X: y += rise * |x/half|^pw (vigas do torii, cumeeiras)
function bendX(g, rise, half, pw = 2.2) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + rise * Math.pow(Math.min(1, Math.abs(p.getX(i)) / half), pw));
  g.computeVertexNormals();
  return g;
}
// torna um sólido de revolução poligonal (n lados) e levanta as pontas (beirais de lanterna)
function polyfy(g, sides, curl = 0, rmax = 1, rot = 0) {
  const p = g.attributes.position;
  const seg = TAU / sides;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1e-5) continue;
    const ang = Math.atan2(z, x) - rot;
    const d = ((ang % seg) + seg) % seg;
    const k = Math.cos(seg / 2) / Math.cos(d - seg / 2);
    p.setX(i, x * k);
    p.setZ(i, z * k);
    if (curl) {
      const c = 1 - Math.min(d, seg - d) / (seg / 2);
      p.setY(i, p.getY(i) + curl * c ** 3 * (r / rmax) ** 6);
    }
  }
  g.computeVertexNormals();
  return g;
}
const sphere = (w, h, d, ws = 10, hs = 8) => new THREE.SphereGeometry(1, ws, hs).scale(w, h, d);
function weather(w) { return clamp(w); }

// =====================================================================================  1. torii
/**
 * Portal torii estilo myōjin: kasagi curvo sobre shimaki, nuki passante, gakuzuka com placa,
 * pilares levemente inclinados, mangas escuras na base e pedras de apoio.
 * @param {{height?:number, width?:number, color?:'vermilion'|'stone'|'wood', weathered?:number, seed?:number}} [o]
 *   width = vão entre os eixos dos pilares na base.
 */
export function toriiGate({ height = 6, width = 5.5, color = "vermilion", weathered = 0.5, seed = 3 } = {}) {
  const k = new Kit("torii", seed);
  const w = weather(weathered);
  const s = height / 6;
  const body = color === "stone" ? "stone" : color === "wood" ? "wood" : "vermilion";
  const capM = color === "stone" ? "stone" : color === "wood" ? "woodDark" : "lacquer";
  const tint = color === "vermilion" ? [1 - w * 0.15, 1 - w * 0.2, 1 - w * 0.2] : color === "stone" ? [0.92, 0.92, 0.88] : [1, 1, 1];
  const rB = 0.25 * s * (color === "stone" ? 1.15 : 1), rT = rB * 0.86;
  const yK = height - 0.62 * s; // base do shimaki
  const lean = 0.11 * s;
  const half = width / 2;
  k.moss = w * (color === "vermilion" ? 0.35 : 0.8);
  for (const sx of [-1, 1]) {
    const xb = sx * half, xt = sx * (half - lean);
    k.post(body, [xb, 0, 0], [xt, yK + 0.05, 0], rB, rT, 14, { tint, segL: 4, mossH: 0.9 });
    // kamaki (manga escura) e pedra kamebara
    if (color !== "stone") k.post("lacquer", [xb, 0, 0], [sx * (half - lean * 0.09), 0.55 * s, 0], rB + 0.03, rB + 0.025, 14, { mossH: 0.4, moss: w * 0.4 });
    k.cyl("stone", xb, -0.05, 0, rB + 0.2 * s, rB + 0.32 * s, 0.28 * s, 10, { jit: 0.025, moss: w, mossH: 0.6 });
    // daiwa (anel no topo do pilar)
    k.cyl(color === "stone" ? "stone" : "lacquer", xt, yK - 0.22 * s, 0, rT + 0.035, rT + 0.035, 0.18 * s, 14, { dirt: 0 });
  }
  // nuki (atravessa os pilares e se projeta)
  const yN = height * 0.71;
  const nukiL = width + 1.25 * s;
  k.box(body, 0, yN, 0, nukiL, 0.3 * s, 0.2 * s, { tint, grain: "x", dirt: 0 });
  for (const sx of [-1, 1]) k.box(body, sx * (half - lean * 0.7), yN, 0.17 * s, 0.12 * s, 0.22 * s, 0.1 * s, { tint, dirt: 0 });
  // gakuzuka e placa
  const yG0 = yN + 0.15 * s;
  k.box(body, 0, (yG0 + yK) / 2, 0, 0.22 * s, yK - yG0, 0.16 * s, { tint, dirt: 0 });
  const plH = 0.85 * s, plW = 0.58 * s;
  const plY = (yG0 + yK) / 2;
  k.box("lacquer", 0, plY, 0.11 * s, plW, plH, 0.07 * s, { r: [-0.06, 0, 0], dirt: 0 });
  k.box(color === "vermilion" ? "vermilion" : "woodDark", 0, plY, 0.115 * s, plW * 0.72, plH * 0.8, 0.075 * s, { r: [-0.06, 0, 0], dirt: 0, tint: color === "vermilion" ? [0.5, 0.45, 0.4] : [0.8, 0.8, 0.8] });
  // shimaki e kasagi curvos
  const shL = width + 1.9 * s, kaL = width + 2.5 * s;
  const shG = bendX(new THREE.BoxGeometry(shL, 0.3 * s, 0.32 * s, 16, 1, 1), 0.16 * s, shL / 2, 2.4);
  k.add(body, shG, { p: [0, yK + 0.15 * s, 0], tint, grain: "x", dirt: 0 });
  const kaG = bendX(new THREE.BoxGeometry(kaL, 0.3 * s, 0.44 * s, 20, 1, 1), 0.38 * s, kaL / 2, 2.6);
  k.add(body, kaG, { p: [0, yK + 0.45 * s, 0], tint, grain: "x", dirt: 0 });
  const capG = bendX(new THREE.BoxGeometry(kaL + 0.12 * s, 0.1 * s, 0.52 * s, 20, 1, 1), 0.38 * s * 1.05, kaL / 2, 2.6);
  k.add(capM, capG, { p: [0, yK + 0.64 * s, 0], grain: "x", dirt: 0, moss: w * 0.5, tint: color === "stone" ? [0.85, 0.85, 0.8] : [1, 1, 1] });
  for (const sx of [-1, 1]) k.circle(sx * half, 0, rB + 0.25 * s);
  return k.build();
}

// =====================================================================================  2. lanternas
/**
 * Lanterna de pedra (tōrō). kind: 'kasuga' (alta, sobre coluna), 'yukimi' (baixa, chapéu largo,
 * três pernas) ou 'small' (oki-dōrō). lit = true acende a câmara de fogo e registra uma luz.
 * @param {{kind?:'kasuga'|'yukimi'|'small', moss?:number, lit?:boolean, seed?:number}} [o]
 */
export function stoneLantern({ kind = "kasuga", moss = 0.6, lit = false, seed = 5 } = {}) {
  const k = new Kit("lantern-" + kind, seed);
  k.moss = moss;
  const st = "stone";
  const tint = [0.95, 0.94, 0.9];
  const hexCyl = (y, rT, rB, h, sides = 6, o = {}) => k.add(st, polyfy(new THREE.CylinderGeometry(rT, rB, h, sides * 2, 1), sides, 0, 1, o.rot ?? 0), { p: [0, y + h / 2, 0], tint, jit: 0.006, jitF: 6, ...o });
  const firebox = (y, r, h, sides = 6) => {
    // câmara de fogo: pilaretes nos cantos, aros e miolo (brilhante quando acesa)
    hexCyl(y, r, r, 0.05, sides);
    hexCyl(y + h - 0.05, r, r, 0.05, sides);
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      k.box(st, Math.cos(a) * r * 0.9, y + h / 2, Math.sin(a) * r * 0.9, 0.06, h, 0.06, { r: [0, -a, 0], tint });
    }
    // painéis sólidos em lados alternados, janelas nos demais
    for (let i = 0; i < sides; i += 2) {
      const a = ((i + 0.5) / sides) * TAU;
      const rr = r * Math.cos(Math.PI / sides) * 0.93;
      k.box(st, Math.cos(a) * rr, y + h / 2, Math.sin(a) * rr, 0.04, h - 0.1, 2 * r * Math.sin(Math.PI / sides) * 0.9, { r: [0, -a, 0], tint });
    }
    const coreM = lit ? "glow" : "stoneDark";
    k.add(coreM, polyfy(new THREE.CylinderGeometry(r * 0.62, r * 0.62, h - 0.1, sides * 2), sides), { p: [0, y + h / 2, 0], tint: lit ? 0xffffff : [0.25, 0.24, 0.22], uv: lit ? false : undefined, moss: 0, dirt: 0 });
    if (lit) k.light(0, y + h / 2, 0, 0xffa45a, 0.9, true);
  };
  const roof = (y, r, h, sides = 6, curl = 0.07) => {
    const g = new THREE.LatheGeometry([
      [0.001, h], [r * 0.18, h * 0.96], [r * 0.45, h * 0.62], [r * 0.8, h * 0.22], [r, 0.04], [r * 0.98, -0.02], [r * 0.7, 0.0], [r * 0.3, 0.02], [0.001, 0.02],
    ].map(([a, b]) => new THREE.Vector2(a, b)), sides * 4);
    k.add(st, polyfy(g, sides, curl, r), { p: [0, y, 0], tint, jit: 0.008, jitF: 5, moss: moss * 1.2 });
  };
  const jewel = (y, r) => {
    k.lathe(st, [[0.001, 0], [r * 0.9, 0.02], [r, r * 0.45], [r * 0.7, r * 1.1], [r * 0.25, r * 1.45], [0.001, r * 1.6]], 10, { p: [0, y, 0], tint });
    k.cyl(st, 0, y - 0.05, 0, r * 0.85, r * 0.7, 0.06, 10, { tint });
  };
  if (kind === "yukimi") {
    const yb = 0.55;
    // pernas curvas (3)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      const c = Math.cos(a), s = Math.sin(a);
      k.beam(st, [c * 0.18, yb, s * 0.18], [c * 0.42, 0.32, s * 0.42], 0.11, 0.11, { tint });
      k.beam(st, [c * 0.42, 0.34, s * 0.42], [c * 0.5, 0.0, s * 0.5], 0.12, 0.12, { tint, ext: 0.05 });
    }
    hexCyl(yb - 0.04, 0.3, 0.22, 0.1);
    firebox(yb + 0.06, 0.24, 0.26);
    roof(yb + 0.32, 0.78, 0.26, 6, 0.09);
    jewel(yb + 0.6, 0.1);
    k.circle(0, 0, 0.6);
  } else if (kind === "small") {
    k.cyl(st, 0, -0.04, 0, 0.26, 0.32, 0.16, 9, { jit: 0.03, tint });
    hexCyl(0.12, 0.2, 0.22, 0.08, 4, { rot: Math.PI / 4 });
    firebox(0.2, 0.17, 0.22, 4);
    roof(0.42, 0.32, 0.16, 4, 0.03);
    jewel(0.58, 0.06);
    k.circle(0, 0, 0.3);
  } else {
    hexCyl(0, 0.36, 0.42, 0.12);
    hexCyl(0.12, 0.26, 0.36, 0.12);
    k.lathe(st, [[0.001, 0], [0.24, 0], [0.24, 0.04], [0.15, 0.1], [0.13, 0.3], [0.13, 0.42], [0.15, 0.45], [0.15, 0.49], [0.13, 0.52], [0.12, 0.82], [0.14, 0.9], [0.001, 0.9]], 14, { p: [0, 0.24, 0], tint });
    hexCyl(1.12, 0.34, 0.2, 0.18);
    firebox(1.3, 0.25, 0.38);
    roof(1.68, 0.56, 0.3, 6, 0.08);
    k.cyl(st, 0, 1.96, 0, 0.1, 0.13, 0.06, 10, { tint });
    jewel(2.02, 0.1);
    k.circle(0, 0, 0.45);
  }
  return k.build();
}

// =====================================================================================  3. estátuas
/**
 * Estátua de pedra. 'seated': Buda sentado em meditação sobre pedestal de lótus, com auréola em
 * forma de folha; 'jizo': pequena figura em pé com babador (e touca) vermelhos.
 * @param {{kind?:'seated'|'jizo', height?:number, moss?:number, seed?:number}} [o] height = altura total.
 */
export function buddhaStatue({ kind = "seated", height, moss = 0.55, seed = 7 } = {}) {
  const k = new Kit("statue-" + kind, seed);
  k.moss = moss;
  const st = "stone";
  const tint = [0.88, 0.87, 0.82];
  if (kind === "jizo") {
    const H = height ?? 0.95;
    const s = H / 0.95;
    const o = (y) => [0, y * s, 0];
    k.add(st, new THREE.BoxGeometry(0.5, 0.16, 0.42).scale(s, s, s), { p: o(0.06), tint, jit: 0.02 });
    k.lathe(st, [[0.001, 0], [0.17, 0], [0.18, 0.05], [0.17, 0.3], [0.165, 0.48], [0.14, 0.56], [0.07, 0.6], [0.001, 0.61]].map(([r, y]) => [r * s, y * s]), 14, { p: o(0.14), s: [1, 1, 0.8], tint });
    k.add(st, sphere(0.125 * s, 0.14 * s, 0.125 * s, 14, 10), { p: o(0.83), tint, smooth: true });
    // mãos em prece segurando a joia
    k.add(st, sphere(0.06 * s, 0.07 * s, 0.05 * s), { p: [0, 0.58 * s, 0.13 * s], tint });
    // orelhas
    for (const sx of [-1, 1]) k.add(st, sphere(0.02 * s, 0.05 * s, 0.03 * s, 6, 5), { p: [sx * 0.12 * s, 0.82 * s, 0], tint });
    // babador vermelho (tecido) e touca
    const bib = new THREE.CylinderGeometry(0.12 * s, 0.205 * s, 0.24 * s, 16, 2, true, -Math.PI * 0.55, Math.PI * 1.1);
    k.add("clothRed", bib, { p: [0, 0.6 * s, 0], s: [1, 1, 0.85], uv: false, moss: 0, dirt: 0, jit: 0.006, jitF: 8 });
    k.add("clothRed", new THREE.SphereGeometry(0.133 * s, 14, 6, 0, TAU, 0, Math.PI * 0.45), { p: [0, 0.85 * s, -0.005], uv: false, moss: 0, dirt: 0, tint: [0.85, 0.8, 0.8] });
    k.circle(0, 0, 0.3 * s);
    return k.build();
  }
  const H = height ?? 2.6;
  const s = H / 2.6;
  const P = (x, y, z) => [x * s, y * s, z * s];
  const S = (g) => g.scale(s, s, s);
  // pedestal octogonal e lótus
  k.add("stoneDark", S(polyfy(new THREE.CylinderGeometry(0.85, 0.95, 0.28, 16), 8)), { p: P(0, 0.14, 0), tint: [0.9, 0.9, 0.86], jit: 0.015 * s });
  k.add("stoneDark", S(polyfy(new THREE.CylinderGeometry(0.7, 0.78, 0.14, 16), 8)), { p: P(0, 0.35, 0), tint: [0.9, 0.9, 0.86] });
  k.lathe(st, [[0.001, 0], [0.45, 0], [0.7, 0.12], [0.8, 0.28], [0.78, 0.32], [0.001, 0.32]].map(([r, y]) => [r * s, y * s]), 16, { p: P(0, 0.42, 0), tint });
  for (let ring = 0; ring < 2; ring++)
    for (let i = 0; i < 12; i++) {
      const a = ((i + ring * 0.5) / 12) * TAU;
      const rr = ring ? 0.66 : 0.6;
      const g = sphere(0.19, 0.24, 0.06, 6, 4);
      g.rotateX(-0.75 - ring * 0.25);
      g.rotateY(Math.PI / 2 - a);
      k.add(st, S(g), { p: P(Math.cos(a) * rr, 0.56 + ring * 0.12, Math.sin(a) * rr), tint });
    }
  const y0 = 0.74;
  // pernas cruzadas e joelhos
  k.add(st, S(sphere(0.62, 0.2, 0.42, 14, 8)), { p: P(0, y0 + 0.14, 0.08), tint });
  for (const sx of [-1, 1]) k.add(st, S(sphere(0.2, 0.15, 0.22, 10, 8)), { p: P(sx * 0.42, y0 + 0.15, 0.22), tint });
  // tronco (perfil de revolução achatado em profundidade)
  k.lathe(st, [[0.001, 0], [0.36, 0], [0.38, 0.12], [0.36, 0.3], [0.37, 0.45], [0.41, 0.58], [0.38, 0.66], [0.25, 0.73], [0.11, 0.76], [0.001, 0.77]].map(([r, y]) => [r * s, y * s]), 18, { p: P(0, y0 + 0.16, -0.02), s: [1, 1, 0.66], tint });
  // manto (faixa diagonal do kesa) e dobras
  k.beam(st, P(-0.34, y0 + 0.82, 0.07), P(0.3, y0 + 0.3, 0.2), 0.11 * s, 0.035 * s, { tint, roll: 0.15 });
  // braços e mãos em meditação
  for (const sx of [-1, 1]) {
    const sh = P(sx * 0.38, y0 + 0.74, 0), el = P(sx * 0.46, y0 + 0.38, 0.1), hd = P(sx * 0.1, y0 + 0.3, 0.3);
    k.post(st, sh, el, 0.11 * s, 0.12 * s, 10, { tint });
    k.add(st, S(sphere(0.12, 0.12, 0.12, 8, 6)), { p: el, tint });
    k.post(st, el, hd, 0.12 * s, 0.09 * s, 10, { tint });
    k.add(st, S(sphere(0.12, 0.12, 0.12, 8, 6)), { p: sh, tint });
  }
  k.add(st, S(sphere(0.17, 0.06, 0.11, 10, 6)), { p: P(0, y0 + 0.31, 0.3), tint });
  // pescoço, cabeça, cabelo em caracóis, ushnisha, orelhas longas, nariz e sobrancelha
  k.cyl(st, 0, (y0 + 0.86) * s, -0.02 * s, 0.1 * s, 0.11 * s, 0.14 * s, 10, { tint });
  const hy = y0 + 1.12;
  k.add(st, S(sphere(0.2, 0.235, 0.205, 18, 14)), { p: P(0, hy, 0), tint });
  k.add("stoneDark", S(new THREE.SphereGeometry(0.212, 18, 8, 0, TAU, 0, Math.PI * 0.42)), { p: P(0, hy + 0.012, -0.012), jit: 0.008 * s, jitF: 30, tint: [0.85, 0.85, 0.8] });
  k.add("stoneDark", S(sphere(0.12, 0.11, 0.12, 12, 8)), { p: P(0, hy + 0.23, -0.02), jit: 0.007 * s, jitF: 30, tint: [0.85, 0.85, 0.8] });
  for (const sx of [-1, 1]) k.add(st, S(sphere(0.035, 0.13, 0.06, 8, 6)), { p: P(sx * 0.205, hy - 0.06, -0.01), r: [0, 0, sx * 0.08], tint });
  k.add(st, S(new THREE.ConeGeometry(0.035, 0.09, 4)), { p: P(0, hy - 0.02, 0.2), r: [0.35, Math.PI / 4, 0], tint });
  k.add(st, S(sphere(0.13, 0.016, 0.03, 8, 4)), { p: P(0, hy + 0.045, 0.185), tint });
  // auréola em forma de folha (funagata kōhai)
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.bezierCurveTo(0.95, 0.15, 0.95, 1.4, 0.02, 2.25);
  sh.lineTo(-0.02, 2.25);
  sh.bezierCurveTo(-0.95, 1.4, -0.95, 0.15, 0, 0);
  const hg = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 10 });
  k.add("stoneDark", S(hg), { p: P(0, y0 - 0.05, -0.42), tint: [0.92, 0.92, 0.87], jit: 0.012 * s, jitF: 3 });
  k.circle(0, 0, 0.95 * s);
  return k.build();
}

// =====================================================================================  6. escadaria de pedra
/**
 * Escadaria de pedra irregular e musgosa com pedras laterais. Frente em z = 0, sobe para −Z.
 * userData.heightAt(x, z) dá a altura (rampa suave por padrão; `stepped: true` para degraus).
 * @param {{steps?:number, rise?:number, run?:number, width?:number, moss?:number, fill?:boolean, stepped?:boolean, seed?:number}} [o]
 */
export function stoneStairs({ steps = 20, rise = 0.18, run = 0.38, width = 3, moss = 0.6, fill = true, stepped = false, seed = 11 } = {}) {
  const k = new Kit("stairs", seed);
  const L = steps * run, Ht = steps * rise;
  for (let i = 0; i < steps; i++) {
    const zf = -i * run, yt = (i + 1) * rise;
    // cada degrau em 2–3 pedras de larguras diferentes
    const n = width > 2.2 ? 2 + (k.R() < 0.5 ? 1 : 0) : 1 + (k.R() < 0.6 ? 1 : 0);
    let x = -width / 2;
    const cuts = [];
    for (let j = 0; j < n - 1; j++) cuts.push(-width / 2 + ((j + 1) / n) * width + k.r(-0.2, 0.2));
    cuts.push(width / 2);
    for (const xe of cuts) {
      const dy = k.r(-0.025, 0.02), dz = k.r(-0.04, 0.05);
      const depth = run + 0.12;
      const hgt = rise + 0.22;
      k.boxMM("stone", [x + 0.015, yt + dy - hgt, zf - depth + 0.06], [xe - 0.015, yt + dy, zf + dz], {
        jit: 0.03, jitF: 2.5, jitY: 0.5, seg: 2, moss: moss * 0.8, mossH: -1, tint: [0.86, 0.86, 0.82], r: [0, k.r(-0.03, 0.03), 0],
      });
      x = xe;
    }
  }
  // pedras laterais (meio-fio) seguindo a inclinação
  for (const sx of [-1, 1]) {
    let z = 0.1;
    while (z > -L - 0.2) {
      const len = k.r(0.7, 1.3);
      const z1 = Math.max(z - len, -L - 0.3);
      const yA = clamp(-z / run, 0, steps) * rise, yB = clamp(-z1 / run, 0, steps) * rise;
      const wS = k.r(0.38, 0.5);
      k.beam("stoneDark", [sx * (width / 2 + wS / 2), yA + 0.02, z], [sx * (width / 2 + wS / 2), yB + 0.02, z1], wS, 0.5, {
        jit: 0.05, jitF: 2, moss: moss, mossH: -1, tint: [0.9, 0.9, 0.85], ext: 0.05,
      });
      z = z1;
    }
    k.seg(sx * (width / 2 + 0.22), 0.1, sx * (width / 2 + 0.22), -L - 0.2, 0.24);
  }
  if (fill) {
    // talude de pedra seca sob a escada (lados fechados)
    for (const sx of [-1, 1]) {
      const x = sx * (width / 2 + 0.45);
      const a = [x, -0.02, 0.1], b = [x, -0.02, -L - 0.2], c = [x, Ht - 0.1, -L - 0.2], d = [x, 0.0, 0.1];
      const g = new THREE.BufferGeometry();
      const tri = sx > 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c];
      g.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3));
      g.computeVertexNormals();
      k.add("drystone", g, { uv: 3.2, moss: moss * 0.6 });
      k.boxMM("drystone", [Math.min(x, sx * (width / 2 - 0.1)), Ht - 0.4, -L - 0.25], [Math.max(x, sx * (width / 2 - 0.1)), Ht - 0.05, -L - 0.05], { moss });
    }
  }
  const W2 = width / 2 + 0.05;
  k.height((x, z) => {
    if (Math.abs(x) > W2 || z > 0.05 || z < -L) return null;
    const t = -z / run;
    return stepped ? Math.min(steps, Math.floor(t) + 1) * rise : clamp(rise * (0.5 + t), 0, Ht);
  });
  const g = k.build();
  g.userData.top = { x: 0, y: Ht, z: -L };
  return g;
}

// =====================================================================================  auxiliares de construção
// incorpora as malhas de outro grupo do kit (mesmo cache de materiais) às listas deste montador
Kit.prototype.absorb = function (group, { p = [0, 0, 0], ry = 0, s = 1, colliders = true } = {}) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
  group.traverse((o) => {
    if (!o.isMesh || !o.material?.name?.startsWith("kit:")) return;
    const mk = o.material.name.slice(4);
    const g = o.geometry.clone().applyMatrix4(m);
    if (!this.parts.has(mk)) this.parts.set(mk, []);
    this.parts.get(mk).push(g);
    o.geometry.dispose();
  });
  if (colliders)
    for (const c of group.userData.colliders || []) {
      const T = (x, z) => [p[0] + (x * Math.cos(ry) + z * Math.sin(ry)) * s, p[2] + (-x * Math.sin(ry) + z * Math.cos(ry)) * s];
      if (c.type === "circle") { const [x, z] = T(c.x, c.z); this.circle(x, z, c.r * s); }
      else { const [x1, z1] = T(c.x1, c.z1), [x2, z2] = T(c.x2, c.z2); this.seg(x1, z1, x2, z2, c.r * s); }
    }
  for (const L of group.userData.lights || []) {
    const x = p[0] + (L.x * Math.cos(ry) + L.z * Math.sin(ry)) * s, z = p[2] + (-L.x * Math.sin(ry) + L.z * Math.cos(ry)) * s;
    this.light(x, p[1] + L.y * s, z, L.color, L.intensity, L.flicker);
  }
  if (group.userData.update) this.updaters.push(group.userData.update);
  for (const c of [...group.children]) if (!c.isMesh || !c.material?.name?.startsWith("kit:")) this.dyn.push(c);
  return this;
};
// trepadeiras pendentes ao longo de uma borda
function vines(k, pts, n, len = [1, 2.2]) {
  for (let i = 0; i < n; i++) {
    const a = pts[Math.floor(k.R() * pts.length)];
    const l = k.r(len[0], len[1]);
    const g = new THREE.PlaneGeometry(k.r(0.3, 0.5), l);
    g.translate(0, -l / 2, 0);
    k.add("vine", g, { uv: false, p: a, r: [k.r(-0.1, 0.1), k.r(0, Math.PI), 0], moss: 0, dirt: 0, tint: [k.r(0.8, 1.1), 1, k.r(0.8, 1)] });
  }
}
// tufos de capim
function tufts(k, n, area, h = [0.3, 0.6], y = 0) {
  for (let i = 0; i < n; i++) {
    const [x, z] = area(k.R);
    const hh = k.r(h[0], h[1]);
    k.cards("grass", x, y, z, hh * 1.1, hh, 3, { rot: k.r(0, 3), moss: 0, dirt: 0, tint: [k.r(0.8, 1.05), k.r(0.85, 1.05), k.r(0.75, 0.9)] });
  }
}
// tiras de papel shide em zigue-zague
function shide(k, x, y, z, len = 0.28, ry = 0) {
  const w = 0.05, n = 4, step = len / n;
  for (let i = 0; i < n; i++) {
    const ox = (i % 2 ? 1 : -1) * 0.018;
    const c = Math.cos(ry), s = Math.sin(ry);
    k.box("paper", x + ox * c, y - step * (i + 0.5), z - ox * s, w, step * 0.98, 0.004, { r: [0, ry, 0], uv: false, moss: 0, dirt: 0 });
  }
}
// corda shimenawa caída entre dois pontos
function shimenawa(k, A, B, r = 0.05, sag = 0.18, nShide = 3) {
  const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B);
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const tg = new THREE.TubeGeometry(curve, 16, r, 6, false);
  const tu = tg.attributes.uv, len = curve.getLength();
  for (let i = 0; i < tu.count; i++) tu.setX(i, (tu.getX(i) * len) / (r * 5));
  k.add("rope", tg, { uv: false, moss: 0, dirt: 0, smooth: true, tint: [0.9, 0.85, 0.75] });
  // pontas engrossadas
  for (const e of [a, b]) k.add("rope", sphere(r * 1.5, r * 1.3, r * 1.5, 8, 6), { p: [e.x, e.y, e.z], moss: 0, dirt: 0, uv: false });
  const ry = Math.atan2(-(b.z - a.z), b.x - a.x);
  for (let i = 1; i <= nShide; i++) {
    const p = curve.getPoint(i / (nShide + 1));
    shide(k, p.x, p.y - r, p.z, 0.3, ry);
  }
}

// paredes de um corpo retangular em vãos (pilares, soleira, nageshi, painéis, reboco superior)
// sides: { front:[...tipos por vão], back, left, right }, tipos: 'open'|'lattice'|'boards'|'shoji'|'plaster'|'up'|'fallen'|'missing'
function bayWalls(k, { bx, bz, y0, yTop, nbx, nbz, sides, colR = 0.15, colM = "woodDark", wallM = "wood", nagY = 2.2, coll = true, ruin = 0 }) {
  const defs = [
    { key: "front", th: 0, half: bx, off: bz, nb: nbx },
    { key: "right", th: Math.PI / 2, half: bz, off: bx, nb: nbz },
    { key: "back", th: Math.PI, half: bx, off: bz, nb: nbx },
    { key: "left", th: -Math.PI / 2, half: bz, off: bx, nb: nbz },
  ];
  const yN = y0 + nagY;
  const placed = new Set();
  for (const D of defs) {
    const c = Math.cos(D.th), s = Math.sin(D.th);
    const W = (t, zz = 0) => [t * c + (D.off + zz) * s, -t * s + (D.off + zz) * c];
    const bw = (2 * D.half) / D.nb;
    const types = sides[D.key] || [];
    // pilares (sem duplicar cantos)
    for (let i = 0; i <= D.nb; i++) {
      const [x, z] = W(-D.half + i * bw);
      const key = x.toFixed(2) + "," + z.toFixed(2);
      if (placed.has(key)) continue;
      placed.add(key);
      k.cyl(colM, x, y0 - 0.02, z, colR * 0.94, colR, yTop - y0 + 0.02, 10, { moss: 0, dirt: 0.2 });
    }
    // vigas corridas: nageshi e kashiranuki
    const [nx, nz] = W(0, 0.07);
    k.box(colM, nx, yN + 0.1, nz, 2 * D.half + 0.1, 0.2, 0.12, { r: [0, D.th, 0], moss: 0, dirt: 0 });
    k.box(colM, nx, yTop - 0.12, nz, 2 * D.half + 0.3, 0.24, 0.14, { r: [0, D.th, 0], moss: 0, dirt: 0 });
    let runStart = null;
    const flush = (tEnd) => {
      if (runStart == null || !coll) return;
      const [x1, z1] = W(runStart), [x2, z2] = W(tEnd);
      k.seg(x1, z1, x2, z2, 0.14);
      runStart = null;
    };
    for (let i = 0; i < D.nb; i++) {
      const t0 = -D.half + i * bw + colR, t1 = -D.half + (i + 1) * bw - colR;
      const tm = (t0 + t1) / 2, L = t1 - t0;
      const type = types[i] ?? "boards";
      // reboco acima do nageshi
      const [px, pz] = W(tm, -0.02);
      const ph = yTop - 0.24 - (yN + 0.2);
      if (ph > 0.1) {
        if (ruin > 0 && k.R() < ruin * 0.25) k.box(wallM, px, yN + 0.2 + ph / 2, pz, L, ph, 0.06, { r: [0, D.th, 0], moss: 0, dirt: 0, tint: [0.8, 0.8, 0.8] });
        else k.box("plaster", px, yN + 0.2 + ph / 2, pz, L, ph, 0.08, { r: [0, D.th, 0], moss: ruin * 0.4, mossH: -1, dirt: 0 });
      }
      if (type !== "open") {
        const [sx, sz] = W(tm, 0.0);
        k.box(colM, sx, y0 + 0.07, sz, L, 0.14, 0.14, { r: [0, D.th, 0], dirt: 0.3 });
      }
      const hP = yN - (y0 + 0.14);
      const yc = y0 + 0.14 + hP / 2;
      if (type === "lattice" || type === "shoji") {
        const mk = type === "shoji" ? "shoji" : "lattice";
        const nP = L > 1.6 ? 2 : 1;
        for (let j = 0; j < nP; j++) {
          const a0 = t0 + (j * L) / nP, a1 = t0 + ((j + 1) * L) / nP;
          const [qx, qz] = W((a0 + a1) / 2, j % 2 ? -0.03 : 0);
          k.add(mk, new THREE.BoxGeometry(a1 - a0, hP, 0.04), { p: [qx, yc, qz], r: [0, D.th, 0], uv: false, moss: 0, dirt: 0.2 });
        }
      } else if (type === "boards" || type === "plaster") {
        k.box(type === "plaster" ? "plaster" : wallM, px, yc, pz, L, hP, 0.07, { r: [0, D.th, 0], moss: ruin * 0.3, dirt: 0.4 });
      } else if (type === "up") {
        // shitomido erguido (articulado no topo), mostrando o vão aberto
        const [qx, qz] = W(tm, 0.5);
        k.add("lattice", new THREE.BoxGeometry(L, hP * 0.95, 0.05), { p: [qx, yN - 0.38, qz], r: [-1.05, D.th, 0, "YXZ"], uv: false, moss: 0, dirt: 0 });
      } else if (type === "fallen") {
        const [qx, qz] = W(tm, 0.9);
        k.add("lattice", new THREE.BoxGeometry(L * 0.95, hP * 0.95, 0.05), { p: [qx, y0 + 0.3, qz], r: [-1.35, D.th + k.r(-0.2, 0.2), 0], uv: false, moss: 0.2, dirt: 0.2 });
      } else if (type === "half") {
        const [qx, qz] = W(t0 + L * 0.25, -0.03);
        k.add("lattice", new THREE.BoxGeometry(L * 0.5, hP, 0.04), { p: [qx, yc, qz], r: [0, D.th, 0], uv: false, moss: 0, dirt: 0.2 });
      }
      const blocks = !["open", "up", "fallen", "missing"].includes(type);
      if (blocks && runStart == null) runStart = -D.half + i * bw;
      if (!blocks) flush(-D.half + i * bw + (i === 0 ? 0 : colR));
      if (!blocks && runStart == null) runStart = null;
    }
    flush(D.half);
  }
}

// =====================================================================================  4. templo (hondō)
/**
 * Salão budista (hondō) sobre piso elevado: escada frontal, varanda (engawa) com guarda-corpo,
 * paredes com portas abertas (interior caminhável), grande telhado irimoya curvo de telhas escuras
 * com consolos (tokyō), altar com Buda sentado e objetos espalhados.
 * @param {{w?:number, d?:number, ruined?:number, seed?:number}} [o] w × d = plataforma inteira (com a varanda).
 */
export function templeHall({ w = 12, d = 10, ruined = 0.6, seed = 21 } = {}) {
  const k = new Kit("temple", seed);
  const ru = clamp(ruined);
  const fh = 0.85, ver = 1.25;
  const ox = w / 2, oz = d / 2;
  const bx = ox - ver, bz = oz - ver;
  const wallTop = fh + 3.15;
  const nbx = Math.max(3, Math.round((bx * 2) / 2.3)), nbz = Math.max(2, Math.round((bz * 2) / 2.3));
  k.moss = 0.15 + ru * 0.4;
  // fundação: sapatas de pedra e pilaretes sob o piso
  const nx = Math.round(w / 1.9), nz = Math.round(d / 1.9);
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const x = -ox + 0.25 + (i / nx) * (w - 0.5), z = -oz + 0.25 + (j / nz) * (d - 0.5);
      k.box("stone", x, 0.06, z, 0.46, 0.2, 0.46, { jit: 0.03, r: [0, k.r(-0.2, 0.2), 0], moss: 0.6 });
      k.box("woodDark", x, (0.16 + fh - 0.3) / 2, z, 0.2, fh - 0.3 - 0.16, 0.2, { dirt: 0.6 });
    }
  // vigas de borda e piso de tábuas
  for (const [x, z, ww, dd] of [[0, oz - 0.08, w, 0.16], [0, -oz + 0.08, w, 0.16], [ox - 0.08, 0, 0.16, d], [-ox + 0.08, 0, 0.16, d]])
    k.box("woodDark", x, fh - 0.26, z, ww, 0.24, dd, { dirt: 0.3 });
  k.boxMM("wood", [-ox, fh - 0.14, -oz], [ox, fh, oz], { grain: "x", moss: 0.05, dirt: 0, tint: [0.95, 0.92, 0.88] });
  // escada frontal
  const sw = Math.min(3.4, bx * 0.55), nS = 5, run = 0.32, Ls = nS * run;
  for (let i = 0; i < nS; i++) {
    const y = fh - ((i + 1) * fh) / (nS + 1);
    const z = oz + i * run + run / 2;
    k.box("wood", 0, y, z + 0.0, sw, 0.07, run + 0.04, { grain: "x", dirt: 0.2 });
  }
  for (const sx of [-1, 1]) {
    k.beam("woodDark", [sx * (sw / 2 + 0.06), fh - 0.05, oz - 0.05], [sx * (sw / 2 + 0.06), 0.0, oz + Ls + 0.1], 0.12, 0.3, {});
    // corrimão da escada
    k.box("woodDark", sx * (sw / 2 + 0.06), (fh + 0.9 + 0.05) / 2, oz + Ls + 0.02, 0.12, fh + 0.85, 0.12, {});
    k.beam("woodDark", [sx * (sw / 2 + 0.06), fh + 0.78, oz], [sx * (sw / 2 + 0.06), 0.85, oz + Ls + 0.02], 0.08, 0.08, {});
    k.seg(sx * (sw / 2 + 0.06), oz, sx * (sw / 2 + 0.06), oz + Ls + 0.05, 0.1);
    k.box("stone", sx * (sw / 2 + 0.06), 0.05, oz + Ls + 0.02, 0.3, 0.12, 0.3, { jit: 0.03, moss: 0.6 });
  }
  k.height((x, z) => (Math.abs(x) <= sw / 2 && z >= oz - 0.01 && z <= oz + Ls ? fh * (1 - (z - oz) / (Ls + 0.15)) : null));
  // guarda-corpo da varanda (com abertura da escada)
  const rail = (x1, z1, x2, z2) => {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(L / 1.25));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(x1, x2, t), z = lerp(z1, z2, t);
      k.box("woodDark", x, fh + 0.42, z, 0.1, 0.84, 0.1, {});
    }
    for (let i = 0; i < n; i++) {
      if (ru > 0 && k.R() < ru * 0.25) {
        // trecho quebrado: barra caída
        const t = (i + 0.5) / n;
        k.beam("woodDark", [lerp(x1, x2, t - 0.3 / n), fh + 0.05, lerp(z1, z2, t - 0.3 / n)], [lerp(x1, x2, t + 0.4 / n), fh + 0.55, lerp(z1, z2, t + 0.4 / n)], 0.07, 0.07, {});
        continue;
      }
      const ta = i / n, tb = (i + 1) / n;
      for (const [yy, hh] of [[0.8, 0.07], [0.42, 0.05]])
        k.beam("wood", [lerp(x1, x2, ta), fh + yy, lerp(z1, z2, ta)], [lerp(x1, x2, tb), fh + yy, lerp(z1, z2, tb)], 0.07, hh, { ext: 0.08 });
    }
    k.seg(x1, z1, x2, z2, 0.1);
  };
  const e = 0.06;
  rail(-ox + e, oz - e, -sw / 2 - 0.06, oz - e);
  rail(sw / 2 + 0.06, oz - e, ox - e, oz - e);
  rail(ox - e, oz - e, ox - e, -oz + e);
  rail(ox - e, -oz + e, -ox + e, -oz + e);
  rail(-ox + e, -oz + e, -ox + e, oz - e);
  // paredes
  const midBays = (n) => (n % 2 ? [Math.floor(n / 2)] : [n / 2 - 1, n / 2]);
  const front = [], right = [], left = [], back = [];
  for (let i = 0; i < nbx; i++) {
    const open = midBays(nbx).includes(i);
    let t = open ? "open" : "lattice";
    if (!open && ru > 0.3) t = k.R() < ru * 0.5 ? (k.R() < 0.5 ? "up" : "fallen") : t;
    front.push(t);
    back.push(ru > 0.5 && k.R() < (ru - 0.5) * 0.6 ? "missing" : "boards");
  }
  for (let i = 0; i < nbz; i++) {
    const mid = midBays(nbz)[0] === i;
    right.push(mid ? "open" : ru > 0.4 && k.R() < ru * 0.3 ? "missing" : "boards");
    left.push(mid ? "half" : "boards");
  }
  bayWalls(k, { bx, bz, y0: fh, yTop: wallTop, nbx, nbz, sides: { front, right, back, left }, ruin: ru });
  // teto interno (o arruinado mostra o forro do telhado)
  if (ru < 0.5) k.boxMM("woodDark", [-bx + 0.1, wallTop - 0.04, -bz + 0.1], [bx - 0.1, wallTop + 0.02, bz - 0.1], { grain: "x", dirt: 0 });
  // consolos (masu + hijiki) em cada pilar e terça externa
  const brH = 0.78;
  const ov = ver + 1.1;
  const a = bx + ov, b = bz + ov;
  const H = b * 0.66;
  const p = 1.7, up = 0.55, thick = 0.32;
  const vw = ov / b;
  const yBr = wallTop + brH;
  const y0 = yBr + thick - H * Math.pow(vw, p) - up * 0.18 * (1 - vw) ** 3;
  const colsAt = [];
  for (let i = 0; i <= nbx; i++) for (const sz of [-1, 1]) colsAt.push([-bx + (i * 2 * bx) / nbx, sz * bz, 0, sz]);
  for (let j = 1; j < nbz; j++) for (const sx of [-1, 1]) colsAt.push([sx * bx, -bz + (j * 2 * bz) / nbz, sx, 0]);
  for (const [x, z, dx, dz] of colsAt) {
    k.box("woodDark", x, wallTop + 0.12, z, 0.34, 0.24, 0.34, { dirt: 0 });
    const along = dz !== 0 ? [0.95, 0.16, 0.2] : [0.2, 0.16, 0.95];
    k.box("wood", x, wallTop + 0.32, z, ...along, { dirt: 0, tint: [0.85, 0.82, 0.78] });
    for (const t of [-0.38, 0, 0.38]) k.box("woodDark", x + (dz !== 0 ? t : 0), wallTop + 0.48, z + (dx !== 0 ? t : 0), 0.2, 0.16, 0.2, { dirt: 0 });
    // braço projetado para fora sustentando a terça do beiral
    k.beam("wood", [x - dx * 0.1, wallTop + 0.62, z - dz * 0.1], [x + dx * 0.95, wallTop + 0.62, z + dz * 0.95], 0.18, 0.16, { dirt: 0, tint: [0.85, 0.82, 0.78] });
    k.box("woodDark", x + dx * 0.9, wallTop + 0.66, z + dz * 0.9, 0.24, 0.14, 0.24, { dirt: 0 });
  }
  // terças (sobre os consolos, ao longo das paredes e na linha externa)
  for (const sz of [-1, 1]) {
    k.box("woodDark", 0, yBr - 0.12, sz * bz, 2 * bx + 0.5, 0.22, 0.22, { grain: "x", dirt: 0 });
    k.box("woodDark", 0, wallTop + 0.78, sz * (bz + 0.9), 2 * bx + 1.6, 0.16, 0.18, { grain: "x", dirt: 0 });
  }
  for (const sx of [-1, 1]) {
    k.box("woodDark", sx * bx, yBr - 0.12, 0, 0.22, 0.22, 2 * bz + 0.5, { grain: "z", dirt: 0 });
    k.box("woodDark", sx * (bx + 0.9), wallTop + 0.78, 0, 0.18, 0.16, 2 * bz + 1.6, { grain: "z", dirt: 0 });
  }
  // telhado
  const roof = curvedRoof(k, { y0, a, b, H, vg: 0.52, p, up, thick, ruin: ru, seed, moss: 0.12 + ru * 0.45, nu: 22, nv: 12 });
  // caibros sob o beiral
  const raft = (x, z, nxv, nzv) => {
    const xo = x + nxv * (ov - 0.25), zo = z + nzv * (ov - 0.25);
    const yi = yBr - 0.02, yo = roof.under(xo, zo) - 0.07;
    k.beam("woodDark", [x - nxv * 0.15, yi, z - nzv * 0.15], [xo, yo, zo], 0.1, 0.12, { dirt: 0, moss: 0 });
  };
  for (let x = -bx - 0.1; x <= bx + 0.1; x += 0.46) { raft(x, bz, 0, 1); raft(x, -bz, 0, -1); }
  for (let z = -bz - 0.1; z <= bz + 0.1; z += 0.46) { raft(bx, z, 1, 0); raft(-bx, z, -1, 0); }
  // pisos caminháveis
  k.floor(0, 0, 2 * bx, 2 * bz, fh);
  k.floor(0, (oz + bz) / 2, w, ver, fh);
  k.floor(0, -(oz + bz) / 2, w, ver, fh);
  k.floor((ox + bx) / 2, 0, ver, 2 * bz, fh);
  k.floor(-(ox + bx) / 2, 0, ver, 2 * bz, fh);
  // altar (shumidan) com Buda
  const alW = Math.min(4.2, bx * 0.9), alD = 1.5, alH = 0.75, alZ = -bz + 1.3;
  k.boxMM("lacquer", [-alW / 2, fh, alZ - alD / 2], [alW / 2, fh + alH, alZ + alD / 2], { dirt: 0.2, moss: 0 });
  k.boxMM("woodDark", [-alW / 2 - 0.08, fh + alH - 0.04, alZ - alD / 2 - 0.08], [alW / 2 + 0.08, fh + alH + 0.06, alZ + alD / 2 + 0.08], { dirt: 0, moss: 0 });
  k.boxMM("woodDark", [-alW / 2 - 0.08, fh, alZ - alD / 2 - 0.08], [alW / 2 + 0.08, fh + 0.12, alZ + alD / 2 + 0.08], { dirt: 0, moss: 0 });
  k.solid(0, alZ, alW + 0.2, alD + 0.2);
  k.absorb(buddhaStatue({ height: Math.min(2.3, wallTop - fh - alH - 0.25), moss: ru * 0.5, seed: seed + 1 }), { p: [0, fh + alH + 0.06, alZ - 0.05], colliders: false });
  // oferendas e objetos espalhados
  for (const sx of [-1, 1]) {
    k.absorb(stoneLantern({ kind: "small", moss: 0.1, seed: seed + 3 + sx }), { p: [sx * (alW / 2 - 0.35), fh + alH + 0.06, alZ + 0.45], colliders: false });
    k.cyl("bronze", sx * 0.9, fh, alZ + alD / 2 + 0.6, 0.05, 0.12, 1.0, 8, { dirt: 0 }); // castiçais
    k.cyl("bronze", sx * 0.9, fh + 1.0, alZ + alD / 2 + 0.6, 0.1, 0.06, 0.06, 8, { dirt: 0 });
  }
  k.lathe("bronze", [[0.001, 0], [0.2, 0.02], [0.3, 0.16], [0.28, 0.24], [0.22, 0.24], [0.001, 0.22]], 14, { p: [0, fh + alH + 0.06, alZ + 0.6] });
  k.absorb(clutter({ kind: "temple", seed: seed + 5, ruin: ru }), { p: [bx * 0.35, fh, 0.6], colliders: false });
  // ruína: viga caída, entulho de telhas, trepadeiras, capim
  if (ru > 0.25) {
    k.beam("woodDark", [-bx + 0.6, fh + 0.12, bz - 1.2], [-bx * 0.1, wallTop - 0.3, -0.4], 0.24, 0.26, { moss: 0.5, dirt: 0.2 });
    k.solid(-bx * 0.55, bz * 0.35 - 0.6, 0.5, 2.4, 0.9);
    for (let i = 0; i < Math.round(30 * ru); i++) {
      const x = k.r(-bx + 0.5, bx - 0.5), z = k.r(-bz + 2.6, bz - 0.5);
      if (roof.top(x, z) - roof.under(x, z) < 0) continue;
      k.box("ridge", x, fh + 0.04, z, k.r(0.2, 0.35), 0.04, k.r(0.25, 0.35), { r: [k.r(-0.2, 0.2), k.r(0, 3), k.r(-0.2, 0.2)], moss: 0.2, dirt: 0 });
    }
    const eaveP = [];
    for (let i = 0; i < 30; i++) {
      const t = k.r(-1, 1);
      const side = Math.floor(k.R() * 4);
      const [x, z] = side === 0 ? [t * a * 0.8, b] : side === 1 ? [t * a * 0.8, -b] : side === 2 ? [a, t * b * 0.8] : [-a, t * b * 0.8];
      const xi = x * 0.97, zi = z * 0.97;
      eaveP.push([xi, roof.under(xi, zi) - 0.05, zi]);
    }
    vines(k, eaveP, Math.round(14 * ru), [1, 2.4]);
    tufts(k, Math.round(40 * ru), (R) => {
      const ang = R() * TAU, rr = 1 + R() * 0.25;
      return [Math.cos(ang) * ox * rr, Math.sin(ang) * oz * rr];
    }, [0.3, 0.7]);
    tufts(k, Math.round(10 * ru), (R) => [lerp(-ox + 0.4, ox - 0.4, R()), (R() < 0.5 ? 1 : -1) * lerp(bz + 0.2, oz - 0.3, R())], [0.2, 0.4], fh);
  }
  const g = k.build();
  g.userData.entrances = [{ x: 0, z: oz + Ls, y: 0 }];
  return g;
}

// =====================================================================================  5. campanário e santuário
/**
 * Campanário (shōrō): base de pedra, quatro pilares inclinados, telhado irimoya, sino de bronze
 * suspenso e tora de badalar pendurada por cordas (ambos oscilam em `update`).
 * @param {{size?:number, moss?:number, seed?:number}} [o]
 */
export function bellTower({ size = 4, moss = 0.4, seed = 31 } = {}) {
  const k = new Kit("bellTower", seed);
  k.moss = moss;
  const hb = size / 2, bh = 0.6;
  k.boxMM("cutStone", [-hb, -0.05, -hb], [hb, bh, hb], { jit: 0.02, moss: moss * 1.2, mossH: 0.9 });
  k.boxMM("stone", [-hb - 0.05, bh - 0.1, -hb - 0.05], [hb + 0.05, bh, hb + 0.05], { moss: moss, mossH: -1 });
  for (let i = 0; i < 3; i++) k.box("stone", 0, (i + 0.5) * (bh / 3) - 0.03, hb + 0.2 + (2 - i) * 0.3, 1.4, bh / 3 + 0.04, 0.34, { jit: 0.02, moss: moss });
  const pt = hb - 0.35, pb = hb - 0.2, top = bh + 3.6;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.post("woodDark", [sx * pb, bh, sz * pb], [sx * pt, top, sz * pt], 0.15, 0.13, 10, { dirt: 0 });
      k.box("stone", sx * pb, bh + 0.05, sz * pb, 0.42, 0.12, 0.42, { moss: moss });
    }
  for (const yy of [bh + 1.0, top - 0.6, top - 0.1]) {
    const t = (yy - bh) / (top - bh), r = lerp(pb, pt, t);
    for (const sz of [-1, 1]) k.box("wood", 0, yy, sz * r, 2 * r + 0.4, 0.2, 0.14, { grain: "x", dirt: 0 });
    for (const sx of [-1, 1]) k.box("wood", sx * r, yy, 0, 0.14, 0.2, 2 * r + 0.4, { grain: "z", dirt: 0 });
  }
  k.box("woodDark", 0, top + 0.12, 0, 0.24, 0.24, 2 * pt + 0.3, { grain: "z", dirt: 0 });
  curvedRoof(k, { y0: top + 0.45 - 0.05, a: hb + 0.9, b: hb + 0.75, H: 1.75, vg: 0.5, p: 1.6, up: 0.4, thick: 0.24, moss: moss * 0.6, seed, nu: 12, nv: 9, ridgeH: 0.3 });
  k.floor(0, 0, size, size, bh);
  k.height((x, z) => (Math.abs(x) < 0.7 && z > hb && z < hb + 0.95 ? bh * (1 - (z - hb) / 0.95) : null));
  k.seg(-hb, -hb, hb, -hb, 0.1); k.seg(hb, -hb, hb, hb, 0.1); k.seg(-hb, -hb, -hb, hb, 0.1);
  k.seg(-hb, hb, -0.7, hb, 0.1); k.seg(0.7, hb, hb, hb, 0.1);
  // sino (dinâmico)
  const bellK = new Kit("bell", seed + 1);
  const bH = 1.35, bR = 0.42;
  bellK.lathe("bronze", [[0.001, -0.02], [bR * 0.8, -0.02], [bR, -bH], [bR * 1.03, -bH + 0.04], [bR * 0.98, -bH + 0.15], [bR * 0.92, -bH + 0.6], [bR * 0.9, -0.3], [bR * 0.85, -0.18], [bR * 0.55, -0.12], [0.001, -0.1]], 20, { moss: 0, dirt: 0 });
  for (const yy of [-0.45, -0.85]) bellK.cyl("bronze", 0, yy, 0, bR * 0.93, bR * 0.94, 0.05, 20, { moss: 0, dirt: 0 });
  bellK.add("bronze", new THREE.TorusGeometry(0.12, 0.04, 6, 12), { p: [0, 0.04, 0], moss: 0, dirt: 0 });
  bellK.add("bronze", new THREE.TorusGeometry(0.11, 0.03, 6, 10), { p: [0, bR * 0.0 - bH * 0.78, bR * 0.97], moss: 0, dirt: 0 });
  const bell = bellK.build();
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, top, 0);
  bell.position.y = -0.05;
  bellPivot.add(bell);
  k.dyn.push(bellPivot);
  // tora de badalar (shumoku)
  const logK = new Kit("shumoku", seed + 2);
  const ly = -bH * 0.72 - 0.05;
  logK.post("bark", [0, ly, bR + 0.2], [0, ly, bR + 1.7], 0.11, 0.11, 10, { moss: 0, dirt: 0 });
  for (const zz of [bR + 0.5, bR + 1.4]) logK.beam("rope", [0, 0, zz], [0, ly + 0.1, zz], 0.025, 0.025, { moss: 0, dirt: 0 });
  const log = logK.build();
  const logPivot = new THREE.Group();
  logPivot.position.set(0, top - 0.6 + 0.0, 0);
  logPivot.add(log);
  k.dyn.push(logPivot);
  k.updaters.push((t) => {
    bellPivot.rotation.x = Math.sin(t * 0.9) * 0.012;
    bellPivot.rotation.z = Math.sin(t * 0.7 + 1) * 0.008;
    logPivot.rotation.x = Math.sin(t * 1.3) * 0.05;
  });
  return k.build();
}

/**
 * Pequeno santuário xintoísta (hokora) sobre base de pedra, com corda shimenawa e tiras shide.
 * @param {{moss?:number, seed?:number}} [o]
 */
export function smallShrine({ moss = 0.6, seed = 41 } = {}) {
  const k = new Kit("smallShrine", seed);
  k.moss = moss;
  k.box("stone", 0, 0.16, 0, 1.6, 0.36, 1.3, { jit: 0.03, moss });
  k.box("stone", 0, 0.48, -0.05, 1.15, 0.3, 0.95, { jit: 0.02, moss });
  k.box("stone", 0, 0.16, 0.85, 1.0, 0.28, 0.42, { jit: 0.03, moss });
  const y0 = 0.63;
  // corpo do hokora
  k.boxMM("woodDark", [-0.42, y0, -0.45], [0.42, y0 + 0.07, 0.35], { moss: 0.2 });
  k.boxMM("wood", [-0.36, y0 + 0.07, -0.4], [0.36, y0 + 0.78, 0.2], { moss: 0.2, dirt: 0 });
  for (const sx of [-1, 1]) {
    k.box("woodDark", sx * 0.36, y0 + 0.45, 0.2, 0.08, 0.86, 0.08, { dirt: 0 });
    k.box("woodDark", sx * 0.36, y0 + 0.45, -0.4, 0.08, 0.86, 0.08, { dirt: 0 });
  }
  k.add("lattice", new THREE.BoxGeometry(0.56, 0.55, 0.03), { p: [0, y0 + 0.4, 0.215], uv: false, moss: 0, dirt: 0 });
  k.box("woodDark", 0, y0 + 0.75, 0.22, 0.8, 0.06, 0.06, { dirt: 0 });
  // varandinha
  k.boxMM("wood", [-0.42, y0 + 0.04, 0.2], [0.42, y0 + 0.1, 0.42], { dirt: 0, grain: "x" });
  // telhado de duas águas (nagare)
  curvedRoof(k, { cy: 0, y0: y0 + 0.82, cz: -0.08, a: 0.62, b: 0.62, H: 0.42, vg: 0, p: 1.3, up: 0.06, thick: 0.07, top: "woodDark", under: "woodDark", edge: "woodDark", verge: "woodDark", gable: "wood", moss: moss * 0.9, nu: 6, nv: 6, ridgeH: 0.07, gableInset: 0.18, style: "board", tileSize: 0.8, seed });
  // shimenawa na frente
  shimenawa(k, [-0.42, y0 + 0.74, 0.3], [0.42, y0 + 0.74, 0.3], 0.035, 0.1, 3);
  // oferendas
  for (const sx of [-0.18, 0.18]) k.lathe("ceramic", [[0.001, 0], [0.04, 0], [0.05, 0.1], [0.03, 0.14], [0.02, 0.18], [0.03, 0.2], [0.001, 0.2]], 8, { p: [sx, y0 + 0.1, 0.32], tint: [1.6, 1.6, 1.6], moss: 0 });
  k.box("stone", 0, 0.33, 0.85, 0.08, 0.06, 0.08, { moss: 0 });
  k.solid(0, 0.1, 1.6, 1.5);
  return k.build();
}

// =====================================================================================  8. adereços
function crate(k, x, y, z, sz = 0.6, ry = 0, mk = "wood") {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  k.box(mk, ...P(0, sz / 2, 0), sz, sz, sz, { r: [0, ry, 0], tint: [0.95, 0.92, 0.88] });
  const h = sz / 2 + 0.012;
  for (const [lx, lz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box("woodDark", ...P(lx * (h - 0.03), sz / 2, lz * (h - 0.03)), 0.06, sz + 0.01, 0.06, { r: [0, ry, 0] });
  for (const ly of [0.08, sz - 0.08]) {
    k.box("woodDark", ...P(0, ly, 0), sz + 0.025, 0.06, sz + 0.025, { r: [0, ry, 0], dirt: 0.2 });
  }
}
function pot(k, x, y, z, h = 0.5, kind = 0) {
  const prof = kind === 0
    ? [[0.001, 0], [0.13, 0], [0.22, 0.14], [0.25, 0.3], [0.2, 0.44], [0.11, 0.5], [0.12, 0.56], [0.09, 0.56], [0.08, 0.5], [0.001, 0.48]]
    : [[0.001, 0], [0.16, 0], [0.2, 0.08], [0.22, 0.3], [0.2, 0.42], [0.21, 0.46], [0.18, 0.46], [0.001, 0.44]];
  k.lathe(kind === 0 ? "ceramic" : "clay", prof.map(([r, yy]) => [r * h * 1.8, yy * h * 1.8]), 12, { p: [x, y, z], moss: 0.1, tint: kind === 0 ? [1.5, 1.4, 1.3] : [1, 1, 1] });
}
function basket(k, x, y, z, r = 0.25) {
  k.lathe("weave", [[0.001, 0], [r * 0.7, 0], [r, r], [r * 1.06, r * 1.06], [r * 0.95, r * 1.03], [r * 0.66, r * 0.1], [0.001, r * 0.1]], 12, { p: [x, y, z], uv: 0.4, moss: 0 });
}
function bale(k, x, y, z, ry = 0, L = 0.75, r = 0.24) {
  const c = Math.cos(ry), s = Math.sin(ry);
  k.add("straw", new THREE.CylinderGeometry(r * 0.9, r * 0.9, L, 10, 3), { p: [x, y + r * 0.9, z], r: [0, ry, Math.PI / 2], jit: 0.02, jitF: 4, moss: 0.1 });
  for (const t of [-0.3, 0, 0.3]) k.add("rope", new THREE.CylinderGeometry(r * 0.93, r * 0.93, 0.04, 10, 1, true), { p: [x + t * L * c, y + r * 0.9, z - t * L * s], r: [0, ry, Math.PI / 2], moss: 0 });
  for (const e of [-1, 1]) k.add("straw", new THREE.SphereGeometry(r * 0.88, 10, 4, 0, TAU, 0, Math.PI / 2).scale(1, 0.3, 1), { p: [x + e * (L / 2) * c, y + r * 0.9, z - e * (L / 2) * s], r: [0, ry, -e * Math.PI / 2], moss: 0 });
}
function sheaf(k, x, y, z, h = 1.1, lean = 0) {
  k.lathe("straw", [[0.001, 0], [0.16, 0], [0.11, h * 0.45], [0.1, h * 0.55], [0.2, h * 0.9], [0.12, h], [0.001, h]], 9, { p: [x, y, z], r: [lean, k.r(0, 3), 0], jit: 0.02, jitF: 6, moss: 0.1 });
  k.add("rope", new THREE.CylinderGeometry(0.115, 0.115, 0.05, 9, 1, true), { p: [x + Math.sin(0) * 0, y + h * 0.5, z], r: [lean, 0, 0], moss: 0 });
}
function tool(k, x, y, z, kind, ry) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (l, yy, w = 0) => [x + l * c + w * s, y + yy, z - l * s + w * c];
  if (kind === 0) { // enxada
    k.beam("wood", P(-0.6, 0.03), P(0.55, 0.03), 0.04, 0.04, {});
    k.box("iron", ...P(0.6, 0.02, 0.08), 0.1, 0.02, 0.22, { r: [0, ry, 0] });
  } else if (kind === 1) { // malho
    k.beam("wood", P(-0.4, 0.035), P(0.3, 0.035), 0.035, 0.035, {});
    k.post("woodDark", P(0.35, 0.09, -0.15), P(0.35, 0.09, 0.15), 0.09, 0.09, 8, {});
  } else if (kind === 2) { // foice
    k.beam("wood", P(-0.15, 0.02), P(0.18, 0.02), 0.035, 0.03, {});
    const g = new THREE.TorusGeometry(0.13, 0.012, 3, 8, Math.PI * 0.8);
    k.add("iron", g.scale(1, 1, 2.2), { p: P(0.22, 0.012, 0.12), r: [Math.PI / 2, 0, ry], moss: 0 });
  } else { // balde de madeira
    k.lathe("wood", [[0.001, 0], [0.16, 0], [0.19, 0.3], [0.17, 0.3], [0.14, 0.03], [0.001, 0.03]], 12, { p: P(0, 0), uv: 0.6 });
    for (const yy of [0.06, 0.24]) k.cyl("iron", ...P(0, yy), 0.17 + yy * 0.08, 0.165 + yy * 0.08, 0.03, 12, { open: true, moss: 0 });
  }
}

/**
 * Grupo de entulho/adereços. kind: 'crates' | 'pots' | 'baskets' | 'straw' | 'tools' | 'mixed' | 'temple'.
 * @param {{kind?:string, seed?:number, ruin?:number}} [o]
 */
export function clutter({ kind = "mixed", seed = 51, ruin = 0.5 } = {}) {
  const k = new Kit("clutter-" + kind, seed);
  k.moss = 0.15;
  const R = () => k.R();
  if (kind === "crates" || kind === "mixed") {
    crate(k, 0, 0, 0, 0.62, 0.2);
    crate(k, 0.7, 0, 0.1, 0.55, -0.1);
    crate(k, 0.3, 0.62, 0.05, 0.5, 0.5);
    k.solid(0.35, 0.05, 1.4, 0.7, -0.05);
  }
  if (kind === "pots" || kind === "mixed") {
    const ox = kind === "mixed" ? -1.0 : 0;
    pot(k, ox, 0, 0, 0.5, 0); pot(k, ox - 0.55, 0, 0.25, 0.38, 1); pot(k, ox - 0.2, 0, 0.55, 0.3, 0);
    // pote caído e quebrado
    k.lathe("clay", [[0.001, 0], [0.2, 0], [0.24, 0.2], [0.22, 0.34], [0.2, 0.34], [0.2, 0.2], [0.17, 0.03], [0.001, 0.03]], 10, { p: [ox + 0.45, 0.22, 0.5], r: [1.5, 0.4, 0], moss: 0.2 });
    k.circle(ox - 0.2, 0.25, 0.5);
  }
  if (kind === "baskets" || kind === "mixed") {
    const oz = kind === "mixed" ? -0.9 : 0;
    basket(k, 0, 0, oz, 0.24); basket(k, 0.55, 0, oz + 0.1, 0.2);
    k.add("weave", new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14), { p: [-0.5, 0.03, oz], uv: 0.4, moss: 0 }); // peneira
  }
  if (kind === "straw" || kind === "mixed") {
    const ox = kind === "mixed" ? 1.6 : 0;
    bale(k, ox, 0, 0, 0.3); bale(k, ox + 0.1, 0, 0.55, 0.1); bale(k, ox + 0.05, 0.42, 0.28, 0.2);
    sheaf(k, ox + 0.9, 0, -0.2, 1.1, 0.1); sheaf(k, ox + 1.15, 0, 0.1, 1.0, -0.12);
    k.solid(ox + 0.4, 0.2, 1.6, 1.1);
  }
  if (kind === "tools" || kind === "mixed") {
    const oz = kind === "mixed" ? 1.1 : 0;
    for (let i = 0; i < 4; i++) tool(k, -0.6 + i * 0.5, 0, oz + R() * 0.5, i, R() * 3);
  }
  if (kind === "temple") {
    // almofadas, rolo de sutra caído, tambor de peixe, castiçal tombado
    for (let i = 0; i < 4; i++) k.box("clothRed", -1.2 + i * 0.75 + R() * 0.1, 0.04, R() * 0.4, 0.55, 0.08, 0.55, { r: [0, R() * 0.6, 0], tint: [0.32, 0.26, 0.3], moss: 0, uv: false });
    k.post("paper", [-0.9, 0.04, 1.0], [-0.4, 0.04, 1.15], 0.04, 0.04, 8, { moss: 0 });
    k.add("paper", new THREE.BoxGeometry(0.34, 0.004, 0.7), { p: [-0.35, 0.006, 1.55], r: [0, 0.3, 0], moss: 0, tint: [0.92, 0.88, 0.78] });
    k.add("woodPolish", sphere(0.22, 0.17, 0.2, 12, 8), { p: [1.0, 0.16, 0.9], moss: 0 });
    k.box("clothRed", 1.0, 0.03, 0.9, 0.5, 0.05, 0.5, { uv: false, moss: 0, tint: [0.35, 0.28, 0.3] });
    if (ruin > 0.3) k.post("bronze", [0.3, 0.06, -0.8], [1.1, 0.06, -0.5], 0.05, 0.11, 8, { moss: 0 });
    pot(k, -1.8, 0, -0.6, 0.3, 0);
  }
  return k.build();
}

/**
 * Poço com aro de pedra, armação de madeira com telhadinho, roldana, corda e balde.
 * @param {{seed?:number, moss?:number}} [o]
 */
export function well({ seed = 61, moss = 0.5 } = {}) {
  const k = new Kit("well", seed);
  k.moss = moss;
  k.lathe("stone", [[0.6, -1.2], [0.6, 0.62], [0.63, 0.72], [0.8, 0.72], [0.84, 0.62], [0.86, 0.0], [0.9, -0.05], [0.6, -0.05]].reverse(), 16, { jit: 0.025, jitF: 3, moss, mossH: 0.5 });
  k.add("water", new THREE.CircleGeometry(0.6, 16), { p: [0, -0.6, 0], r: [-Math.PI / 2, 0, 0], uv: false, moss: 0, dirt: 0 });
  // tábuas cobrindo metade
  for (let i = 0; i < 4; i++) k.box("wood", -0.55 + i * 0.16, 0.76, 0, 0.15, 0.04, 1.6 - Math.abs(i - 1.5) * 0.22, { grain: "z", dirt: 0, moss: 0.2 });
  for (const sx of [-1, 1]) {
    k.box("woodDark", sx * 1.0, 1.15, 0, 0.14, 2.3, 0.14, { dirt: 0.5 });
    k.box("stone", sx * 1.0, 0.05, 0, 0.34, 0.14, 0.34, { jit: 0.02 });
  }
  k.box("woodDark", 0, 2.2, 0, 2.3, 0.14, 0.14, { grain: "x", dirt: 0 });
  // telhadinho de tábuas
  for (const sz of [-1, 1]) k.box("wood", 0, 2.48, sz * 0.36, 2.6, 0.05, 0.85, { r: [sz * 0.55, 0, 0], grain: "x", dirt: 0, moss: moss * 0.8 });
  k.box("woodDark", 0, 2.63, 0, 2.7, 0.08, 0.1, { grain: "x", dirt: 0 });
  for (const sx of [-0.8, 0.8]) k.box("woodDark", sx, 2.35, 0, 0.08, 0.3, 0.08, { dirt: 0 });
  // roldana, corda e balde
  k.add("woodDark", new THREE.CylinderGeometry(0.14, 0.14, 0.07, 12), { p: [0.25, 2.03, 0], r: [0, 0, Math.PI / 2], dirt: 0 });
  k.box("iron", 0.25, 2.13, 0, 0.1, 0.16, 0.03, { moss: 0 });
  k.beam("rope", [0.28, 2.02, 0.12], [0.28, 0.98, 0.4], 0.02, 0.02, {});
  k.beam("rope", [0.22, 2.02, -0.12], [0.22, 1.0, -0.14], 0.02, 0.02, {});
  tool(k, 0.25, 0.78, 0.4, 3, 0);
  k.circle(0, 0, 0.92);
  k.circle(-1, 0, 0.12); k.circle(1, 0, 0.12);
  return k.build();
}

/**
 * Cerca rústica de postes e travessas amarradas. broken (0..1) derruba postes e trechos.
 * Corre ao longo de X, de −length/2 a +length/2.
 * @param {{length?:number, broken?:number, height?:number, seed?:number}} [o]
 */
export function woodenFence({ length = 6, broken = 0, height = 1.15, seed = 71 } = {}) {
  const k = new Kit("fence", seed);
  k.moss = 0.3 + broken * 0.3;
  const n = Math.max(1, Math.round(length / 1.5));
  const posts = [];
  for (let i = 0; i <= n; i++) {
    const x = -length / 2 + (i / n) * length;
    const fallen = broken > 0 && k.R() < broken * 0.35;
    const lean = fallen ? 0 : k.r(-0.05, 0.05) + (broken > 0 ? k.r(-0.2, 0.2) * broken : 0);
    const top = fallen ? [x + k.r(-0.4, 0.4), 0.06, k.r(0.5, 1.0)] : [x + Math.sin(lean) * height, height * Math.cos(lean), k.r(-0.04, 0.04)];
    const base = fallen ? [x, 0.06, 0.05] : [x, -0.05, 0];
    k.post("bark", base, top, 0.065, 0.055, 7, { moss: 0.4 });
    posts.push({ x, ok: !fallen, top, lean });
  }
  for (let i = 0; i < n; i++) {
    const A = posts[i], B = posts[i + 1];
    let any = false;
    for (const yy of [0.3, 0.65, 1.0]) {
      if (yy * height > Math.min(A.ok ? A.top[1] : 0, B.ok ? B.top[1] : 0) && A.ok && B.ok) continue;
      if (broken > 0 && k.R() < broken * 0.5) {
        // travessa solta, com uma ponta no chão
        if (A.ok && k.R() < 0.6) k.post("woodNew", [A.x, yy * height * 0.85, 0.05], [A.x + k.r(0.6, 1.3), 0.03, k.r(0.1, 0.6)], 0.028, 0.028, 6, { moss: 0.3 });
        continue;
      }
      if (!A.ok || !B.ok) continue;
      const ha = yy * height * Math.cos(A.lean), hb = yy * height * Math.cos(B.lean);
      k.post("woodNew", [A.x + Math.sin(A.lean) * yy * height - 0.12, ha, 0.07], [B.x + Math.sin(B.lean) * yy * height + 0.12, hb, 0.07], 0.03, 0.03, 6, { tint: [0.85, 0.82, 0.7] });
      for (const P of [A, B]) k.box("rope", P.x + Math.sin(P.lean) * yy * height, yy * height, 0.03, 0.1, 0.06, 0.12, { moss: 0 });
      any = true;
    }
    if (any) k.seg(A.x, 0, B.x, 0, 0.09);
  }
  return k.build();
}

/**
 * Arrozal abandonado: diques baixos de terra com capim, lama escura e úmida, poças e tufos secos.
 * @param {{w?:number, d?:number, seed?:number}} [o]
 */
export function ricePaddyAbandoned({ w = 12, d = 8, seed = 81 } = {}) {
  const k = new Kit("paddy", seed);
  const bund = (x1, z1, x2, z2) => {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const g = new THREE.CylinderGeometry(0.38, 0.38, L + 0.5, 9, Math.max(2, Math.round(L / 1.2)));
    g.rotateZ(Math.PI / 2);
    g.scale(1, 0.55, 1);
    k.add("forest", g, { p: [(x1 + x2) / 2, 0.0, (z1 + z2) / 2], r: [0, -Math.atan2(z2 - z1, x2 - x1), 0], jit: 0.06, jitF: 0.8, moss: 0.35, mossH: -1, dirt: 0, tint: [0.95, 1, 0.85] });
  };
  const hw = w / 2, hd = d / 2;
  bund(-hw, hd, hw, hd); bund(-hw, -hd, hw, -hd); bund(-hw, -hd, -hw, hd); bund(hw, -hd, hw, hd);
  bund(0.6, -hd, 0.4, hd);
  const g = new THREE.PlaneGeometry(w - 0.5, d - 0.5, 12, 8);
  g.rotateX(-Math.PI / 2);
  k.add("mud", g, { p: [0, 0.035, 0], jit: 0.015, jitY: 1, jitF: 0.7, moss: 0, dirt: 0, uv: 3 });
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.CircleGeometry(k.r(0.5, 1.4), 12);
    cg.rotateX(-Math.PI / 2);
    const pp = cg.attributes.position;
    for (let j = 1; j < pp.count; j++) { const f = 0.7 + ihash(j, i, 5) * 0.5; pp.setX(j, pp.getX(j) * f); pp.setZ(j, pp.getZ(j) * f * 0.7); }
    k.add("water", cg, { p: [k.r(-hw + 1.5, hw - 1.5), 0.05, k.r(-hd + 1.2, hd - 1.2)], uv: false, moss: 0, dirt: 0 });
  }
  // fileiras de tufos secos (muitos faltando)
  for (let x = -hw + 0.6; x < hw - 0.4; x += 0.55)
    for (let z = -hd + 0.6; z < hd - 0.4; z += 0.6) {
      if (k.R() < 0.62) continue;
      const hh = k.r(0.25, 0.55);
      k.cards("grass", x + k.r(-0.08, 0.08), 0.03, z + k.r(-0.08, 0.08), hh * 0.8, hh, 2, { rot: k.r(0, 3), moss: 0, dirt: 0, tint: [k.r(0.9, 1.1), k.r(0.85, 1), k.r(0.6, 0.8)] });
    }
  tufts(k, 26, (R) => {
    const side = Math.floor(R() * 4), t = R() * 2 - 1;
    return side < 2 ? [t * hw, (side ? 1 : -1) * hd] : [(side === 2 ? 1 : -1) * hw, t * hd];
  }, [0.4, 0.8], 0.15);
  const out = k.build();
  out.userData.water = { x: 0, z: 0, w: w - 0.5, d: d - 0.5, y: 0.04 };
  return out;
}

/**
 * Carroça de mão (daihachi-guruma) com duas rodas raiadas e alguma carga.
 * @param {{loaded?:boolean, seed?:number}} [o]
 */
export function woodenCart({ loaded = true, seed = 91 } = {}) {
  const k = new Kit("cart", seed);
  k.moss = 0.2;
  const R = 0.55, ax = 0.62, bedY = R + 0.08;
  // leito inclinado: frente (alças) apoiada no chão
  const tilt = Math.atan2(bedY - 0.12, 1.9);
  const bed = new Kit("cartbed", seed);
  bed.moss = 0.2;
  bed.boxMM("wood", [-0.55, -0.05, -1.0], [0.55, 0.0, 1.1], { grain: "z" });
  for (const sx of [-1, 1]) {
    bed.box("woodDark", sx * 0.52, -0.06, 0.4, 0.1, 0.1, 3.2, { grain: "z" });
    bed.box("woodDark", sx * 0.52, 0.12, -0.2, 0.06, 0.2, 1.7, { grain: "z" });
  }
  for (const zz of [-0.9, 0, 0.9]) bed.box("woodDark", 0, -0.09, zz, 1.1, 0.06, 0.08, {});
  bed.box("woodDark", 0, -0.06, 1.95, 1.1, 0.08, 0.08, {});
  if (loaded) {
    bale(bed, -0.18, 0.0, -0.4, 0, 0.75);
    bale(bed, 0.2, 0.0, 0.25, Math.PI / 2 - 0.1, 0.75);
    crate(bed, -0.2, 0, 0.5, 0.42, 0.2);
  }
  k.absorb(bed.build(), { p: [0, bedY, 0], colliders: false });
  // rotaciona o leito absorvido em torno do eixo das rodas
  const m = new THREE.Matrix4().makeTranslation(0, bedY, 0).multiply(new THREE.Matrix4().makeRotationX(tilt)).multiply(new THREE.Matrix4().makeTranslation(0, -bedY, 0));
  for (const list of k.parts.values()) for (const g of list) g.applyMatrix4(m);
  for (const sx of [-1, 1]) {
    k.add("woodDark", new THREE.TorusGeometry(R - 0.03, 0.05, 6, 22), { p: [sx * ax, R, 0], r: [0, Math.PI / 2, 0] });
    k.add("iron", new THREE.TorusGeometry(R, 0.018, 4, 22), { p: [sx * ax, R, 0], r: [0, Math.PI / 2, 0], moss: 0 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      k.beam("wood", [sx * ax, R, 0], [sx * ax, R + Math.sin(a) * (R - 0.05), Math.cos(a) * (R - 0.05)], 0.035, 0.035, {});
    }
    k.post("woodDark", [sx * (ax - 0.08), R, 0], [sx * (ax + 0.08), R, 0], 0.09, 0.09, 10, {});
  }
  k.post("woodDark", [-ax, R, 0], [ax, R, 0], 0.035, 0.035, 6, {});
  k.seg(0, -1.0, 0, 2.0, 0.7);
  return k.build();
}

// =====================================================================================  7. minka
/**
 * Casa rural (minka) com telhado de sapé espesso (irimoya), estrutura de madeira, paredes de tábuas
 * e reboco, entrada de chão de terra (doma) caminhável, área elevada de tábuas com fogareiro irori.
 * ruined (0..1): telhado parcialmente desabado, paredes quebradas e vegetação.
 * @param {{w?:number, d?:number, ruined?:number, thatched?:boolean, seed?:number}} [o]
 */
export function minkaHouse({ w = 9, d = 7, ruined = 0, thatched = true, seed = 101 } = {}) {
  const k = new Kit("minka", seed);
  const ru = clamp(ruined);
  k.moss = 0.1 + ru * 0.4;
  const bx = w / 2, bz = d / 2;
  const wallTop = 2.75;
  const dw = Math.max(2.6, w * 0.36); // largura do doma (lado esquerdo)
  const xb = -bx + dw; // borda da área elevada
  const fh = 0.5;
  const nbx = Math.max(4, Math.round(w / 1.8)), nbz = Math.max(3, Math.round(d / 1.8));
  // embasamento de pedras
  for (let i = 0; i <= nbx; i++) for (const sz of [-1, 1]) k.box("stone", -bx + (i * w) / nbx, 0.04, sz * bz, 0.38, 0.16, 0.38, { jit: 0.03, moss: 0.6 });
  for (let j = 1; j < nbz; j++) for (const sx of [-1, 1]) k.box("stone", sx * bx, 0.04, -bz + (j * d) / nbz, 0.38, 0.16, 0.38, { jit: 0.03, moss: 0.6 });
  // paredes: vão 0 da frente é a entrada do doma
  const bayW = w / nbx;
  const front = [], back = [], left = [], right = [];
  for (let i = 0; i < nbx; i++) {
    const x0 = -bx + i * bayW;
    let t = i === 0 ? "open" : x0 + bayW <= xb + 0.01 ? "boards" : "shoji";
    if (ru > 0.3 && t !== "open" && k.R() < ru * 0.45) t = "missing";
    front.push(t);
    back.push(ru > 0.3 && k.R() < ru * 0.35 ? "missing" : i % 2 ? "plaster" : "boards");
  }
  for (let j = 0; j < nbz; j++) {
    left.push(ru > 0.3 && k.R() < ru * 0.3 ? "missing" : "boards");
    right.push(ru > 0.3 && k.R() < ru * 0.3 ? "missing" : j === 1 ? "shoji" : "plaster");
  }
  bayWalls(k, { bx, bz, y0: 0, yTop: wallTop, nbx, nbz, sides: { front, right, back, left }, colR: 0.09, nagY: 1.95, ruin: ru });
  // chão de terra batida do doma
  k.boxMM("earth", [-bx + 0.05, -0.02, -bz + 0.05], [xb, 0.03, bz - 0.05], { uv: 2.5, moss: 0, dirt: 0 });
  // área elevada: tablado, viga de borda (agarikamachi) e pedra de degrau
  k.boxMM("woodDark", [xb, 0, -bz + 0.06], [bx - 0.06, fh - 0.06, bz - 0.06], { dirt: 0.4 });
  k.boxMM("wood", [xb, fh - 0.06, -bz + 0.06], [bx - 0.06, fh, bz - 0.06], { grain: "z", moss: ru * 0.2, dirt: 0, tint: [0.78, 0.72, 0.66] });
  k.box("woodPolish", xb + 0.06, fh - 0.08, 0, 0.14, 0.16, d - 0.12, { grain: "z", dirt: 0 });
  const zStep = bz - 1.4;
  k.box("stone", xb - 0.3, 0.12, zStep, 0.55, 0.24, 0.7, { jit: 0.025, moss: 0.1 });
  k.height((x, z) => (x > xb - 0.56 && x <= xb - 0.03 && Math.abs(z - zStep) < 0.33 ? 0.25 : null));
  k.floor((xb + bx - 0.06) / 2, 0, bx - 0.06 - xb, d - 0.12, fh);
  // engawa estreita na frente da área elevada
  k.boxMM("wood", [xb + 0.2, fh - 0.1, bz], [bx, fh - 0.04, bz + 0.85], { grain: "x", dirt: 0 });
  for (let x = xb + 0.4; x < bx; x += 1.4) k.box("woodDark", x, (fh - 0.1) / 2, bz + 0.75, 0.1, fh - 0.1, 0.1, {});
  k.floor((xb + 0.2 + bx) / 2, bz + 0.425, bx - xb - 0.2, 0.85, fh - 0.04);
  k.box("stone", (xb + bx) / 2, 0.1, bz + 1.15, 0.7, 0.2, 0.5, { jit: 0.02 });
  // irori
  const ix = (xb + bx) / 2, iz = -0.3;
  for (const [x, z, ww, dd] of [[ix, iz - 0.5, 1.1, 0.1], [ix, iz + 0.5, 1.1, 0.1], [ix - 0.5, iz, 0.1, 0.9], [ix + 0.5, iz, 0.1, 0.9]]) k.box("woodPolish", x, fh + 0.02, z, ww, 0.06, dd, { dirt: 0 });
  k.box("ash", ix, fh - 0.02, iz, 0.9, 0.04, 0.9, { uv: 1, moss: 0, dirt: 0 });
  // jizaikagi (gancho) e chaleira
  k.post("woodNew", [ix, wallTop + 0.2, iz], [ix, fh + 0.85, iz], 0.025, 0.025, 6, { dirt: 0 });
  k.box("woodDark", ix, fh + 1.0, iz, 0.36, 0.1, 0.05, {});
  k.lathe("iron", [[0.001, 0], [0.14, 0.02], [0.18, 0.12], [0.15, 0.2], [0.06, 0.24], [0.04, 0.27], [0.001, 0.27]], 12, { p: [ix, fh + 0.5, iz], moss: 0, dirt: 0 });
  if (ru < 0.4) {
    k.box("ember", ix, fh + 0.01, iz, 0.3, 0.06, 0.25, { jit: 0.03, jitF: 8, moss: 0, dirt: 0 });
    for (const a of [0.3, 1.9, 3.6]) k.post("bark", [ix + Math.cos(a) * 0.36, fh + 0.04, iz + Math.sin(a) * 0.36], [ix + Math.cos(a) * 0.06, fh + 0.08, iz + Math.sin(a) * 0.06], 0.04, 0.035, 6, { moss: 0, dirt: 0 });
    k.light(ix, fh + 0.4, iz, 0xff8a40, 0.6, true);
  }
  // vigas internas aparentes (tora curva)
  k.post("bark", [-bx, wallTop + 0.15, 0.2], [bx, wallTop + 0.15, 0.2], 0.17, 0.17, 9, { moss: 0, dirt: 0, tint: [0.6, 0.55, 0.5], segL: 4 });
  for (const x of [xb, ix + 0.9]) k.box("woodDark", x, wallTop - 0.02, 0, 0.16, 0.2, d, { grain: "z", moss: 0, dirt: 0 });
  // cozinha de barro (kamado) e talha d'água no doma
  const kx = -bx + 0.75, kz = -bz + 0.8;
  k.boxMM("clay", [kx - 0.55, 0, kz - 0.35], [kx + 0.55, 0.7, kz + 0.35], { jit: 0.03, jitF: 2, moss: 0 });
  for (const ox of [-0.25, 0.25]) k.cyl("iron", kx + ox, 0.7, kz, 0.17, 0.15, 0.06, 10, { moss: 0 });
  k.solid(kx, kz, 1.1, 0.7);
  pot(k, -bx + 0.5, 0, kz + 0.95, 0.42, 1);
  k.circle(-bx + 0.5, kz + 0.95, 0.35);
  k.absorb(clutter({ kind: ru > 0.5 ? "tools" : "baskets", seed: seed + 3 }), { p: [-bx + 1.3, 0.03, bz - 1.0], ry: 0.3, s: 0.8, colliders: false });
  // telhado
  const ov = 0.85;
  const a = bx + ov, b = bz + ov;
  const H = b * (thatched ? 1.05 : 0.62);
  const p = thatched ? 1.08 : 1.5;
  const thick = thatched ? 0.55 : 0.25;
  const vw = ov / b;
  const y0 = wallTop + 0.08 + thick - H * Math.pow(vw, p);
  const cut = ru > 0.35 ? (x, z) => x > a * 0.05 && x < a * 0.8 && z > b * 0.12 && z < b * 0.75 && noise3(x * 0.6, 0, z * 0.6, seed) > 0.32 : null;
  const roof = curvedRoof(k, thatched
    ? { y0, a, b, H, vg: 0.72, p, up: 0.0, thick, top: "thatch", under: "thatch", edge: "thatch", verge: "woodDark", gable: "wood", style: "thatch", ruin: ru * 0.5, seed, moss: 0.25 + ru * 0.6, nu: 16, nv: 10, gableInset: 0.25, sagAmt: 0.12, cut }
    : { y0, a, b, H, vg: 0.5, p, up: 0.25, thick, ruin: ru, seed, moss: 0.2 + ru * 0.5, nu: 16, nv: 10, cut });
  // caibros aparentes no beiral
  for (let x = -bx; x <= bx + 0.01; x += 0.6)
    for (const sz of [-1, 1]) k.beam("bark", [x, wallTop + 0.05, sz * (bz - 0.1)], [x, roof.under(x, sz * (b - 0.15)) - 0.05, sz * (b - 0.15)], 0.08, 0.08, { moss: 0, dirt: 0, tint: [0.7, 0.65, 0.6] });
  if (ru > 0.35) {
    // sapé desabado no interior, caibros quebrados
    k.add("thatch", sphere(1.5, 0.45, 1.1, 10, 6), { p: [a * 0.42, 0.25 + fh * 0.8, b * 0.35], jit: 0.18, jitF: 1.2, moss: 0.5, mossH: -1, uv: 1.6 });
    for (let i = 0; i < 4; i++) k.beam("bark", [a * 0.15 + i * 0.55, fh + 0.2, b * 0.2 + k.r(-0.3, 0.3)], [a * 0.2 + i * 0.5, wallTop + 0.4, b * 0.6], 0.08, 0.08, { moss: 0.3 });
    vines(k, [[-bx - 0.05, 2.4, bz + 0.05], [bx + 0.05, 2.4, 0.5], [-bx - 0.05, 2.3, -1], [bx * 0.5, 2.4, bz + 0.05], [bx + 0.05, 2.2, -bz * 0.5]], Math.round(8 * ru), [0.8, 1.8]);
    tufts(k, Math.round(50 * ru), (R) => {
      const ang = R() * TAU, rr = 0.95 + R() * 0.35;
      return [Math.cos(ang) * (bx + 0.4) * rr, Math.sin(ang) * (bz + 0.4) * rr];
    }, [0.35, 0.8]);
    tufts(k, Math.round(14 * ru), (R) => [lerp(-bx + 0.3, xb - 0.2, R()), lerp(-bz + 0.3, bz - 0.3, R())], [0.25, 0.5], 0.03);
  }
  const g = k.build();
  g.userData.entrances = [{ x: -bx + bayW / 2, z: bz + 0.5, y: 0 }];
  return g;
}

// =====================================================================================  9. dōjō
/**
 * Dōjō tradicional sobre base de pedra: escadas, varanda, grande telhado irimoya, piso interno de
 * madeira polida (caminhável), suportes de bokken e lanças, pergaminho pendurado, tambor taiko.
 * @param {{w?:number, d?:number, seed?:number, moss?:number}} [o] w × d = área do edifício (sem a base).
 */
export function dojo({ w = 16, d = 12, seed = 111, moss = 0.2 } = {}) {
  const k = new Kit("dojo", seed);
  k.moss = moss;
  const baseH = 0.6, m = 1.2; // base de pedra excede o edifício em m
  const fh = baseH + 0.55, ver = 1.2;
  const ox = w / 2, oz = d / 2;
  const bx = ox - ver, bz = oz - ver;
  const wallTop = fh + 3.4;
  // base de pedra (kidan) e escadaria frontal
  k.boxMM("cutStone", [-ox - m, -0.1, -oz - m], [ox + m, baseH, oz + m], { jit: 0.015, moss: moss * 2, mossH: 0.8 });
  k.boxMM("stone", [-ox - m - 0.06, baseH - 0.1, -oz - m - 0.06], [ox + m + 0.06, baseH + 0.02, oz + m + 0.06], { moss, mossH: -1, grain: "x" });
  const sw = 4.2, nS = 3;
  for (let i = 0; i < nS; i++) k.box("stone", 0, (baseH / nS) * (i + 0.5) - 0.02, oz + m + 0.2 + (nS - 1 - i) * 0.36, sw, baseH / nS + 0.04, 0.4, { jit: 0.02, moss });
  const zS0 = oz + m, zS1 = oz + m + nS * 0.36 + 0.02;
  k.height((x, z) => (Math.abs(x) < sw / 2 && z >= zS0 && z <= zS1 ? baseH * (1 - (z - zS0) / (zS1 - zS0)) : null));
  // base: colisores no perímetro (com abertura da escada)
  k.seg(-ox - m, -oz - m, ox + m, -oz - m, 0.1);
  k.seg(ox + m, -oz - m, ox + m, oz + m, 0.1);
  k.seg(-ox - m, -oz - m, -ox - m, oz + m, 0.1);
  k.seg(-ox - m, oz + m, -sw / 2, oz + m, 0.1);
  k.seg(sw / 2, oz + m, ox + m, oz + m, 0.1);
  // anel da base ao redor do edifício
  k.floor(0, oz + m / 2, w + 2 * m, m, baseH);
  k.floor(0, -oz - m / 2, w + 2 * m, m, baseH);
  k.floor(ox + m / 2, 0, m, d, baseH);
  k.floor(-ox - m / 2, 0, m, d, baseH);
  // pilaretes sob o piso
  for (let x = -ox + 0.2; x <= ox - 0.1; x += (w - 0.4) / Math.round(w / 2))
    for (let z = -oz + 0.2; z <= oz - 0.1; z += (d - 0.4) / Math.round(d / 2)) k.box("woodDark", x, (baseH + fh - 0.15) / 2, z, 0.18, fh - 0.15 - baseH, 0.18, { dirt: 0 });
  for (const [x, z, ww, dd] of [[0, oz - 0.08, w, 0.16], [0, -oz + 0.08, w, 0.16], [ox - 0.08, 0, 0.16, d], [-ox + 0.08, 0, 0.16, d]]) k.box("woodDark", x, fh - 0.24, z, ww, 0.22, dd, { dirt: 0 });
  k.boxMM("wood", [-ox, fh - 0.13, -oz], [ox, fh, oz], { grain: "x", dirt: 0, moss: 0.05 });
  // degraus de madeira da base até a varanda
  for (let i = 0; i < 2; i++) k.box("wood", 0, baseH + (fh - baseH) * ((i + 1) / 3), oz + 0.18 + (1 - i) * 0.34, 3.2, 0.07, 0.36, { grain: "x" });
  k.height((x, z) => (Math.abs(x) < 1.6 && z >= oz && z <= oz + 0.72 ? lerp(fh, baseH, (z - oz) / 0.72) : null));
  // paredes
  const nbx = Math.max(5, Math.round((bx * 2) / 2.4)), nbz = Math.max(3, Math.round((bz * 2) / 2.4));
  const mid = Math.floor(nbx / 2);
  const front = [...Array(nbx)].map((_, i) => (Math.abs(i - mid) <= (nbx >= 6 ? 1 : 0) ? "open" : "shoji"));
  const right = [...Array(nbz)].map((_, j) => (j === Math.floor(nbz / 2) ? "open" : "shoji"));
  const left = [...Array(nbz)].map(() => "shoji");
  const back = [...Array(nbx)].map(() => "boards");
  bayWalls(k, { bx, bz, y0: fh, yTop: wallTop, nbx, nbz, sides: { front, right, back, left }, colR: 0.17, nagY: 2.4 });
  // piso polido interno (levemente acima) e teto
  k.boxMM("woodPolish", [-bx + 0.1, fh, -bz + 0.1], [bx - 0.1, fh + 0.025, bz - 0.1], { grain: "x", uv: 3, moss: 0, dirt: 0 });
  k.boxMM("woodDark", [-bx + 0.1, wallTop - 0.04, -bz + 0.1], [bx - 0.1, wallTop + 0.02, bz - 0.1], { grain: "x", moss: 0, dirt: 0 });
  for (let x = -bx + 2; x < bx - 1; x += 2) k.box("woodDark", x, wallTop - 0.1, 0, 0.14, 0.12, 2 * bz - 0.2, { grain: "z", moss: 0, dirt: 0 });
  k.floor(0, 0, 2 * bx, 2 * bz, fh + 0.025);
  k.floor(0, (oz + bz) / 2, w, ver, fh);
  k.floor(0, -(oz + bz) / 2, w, ver, fh);
  k.floor((ox + bx) / 2, 0, ver, 2 * bz, fh);
  k.floor(-(ox + bx) / 2, 0, ver, 2 * bz, fh);
  // consolos simplificados e telhado
  const ov = ver + 1.15, a = bx + ov, b = bz + ov, H = b * 0.64, p = 1.65, up = 0.5, thick = 0.34;
  const yBr = wallTop + 0.6;
  const vw = ov / b;
  const y0 = yBr + thick - H * Math.pow(vw, p) - up * 0.18 * (1 - vw) ** 3;
  for (let i = 0; i <= nbx; i++)
    for (const sz of [-1, 1]) {
      const x = -bx + (i * 2 * bx) / nbx;
      k.box("woodDark", x, wallTop + 0.12, sz * bz, 0.34, 0.24, 0.34, { dirt: 0 });
      k.beam("wood", [x, wallTop + 0.36, sz * (bz - 0.1)], [x, wallTop + 0.36, sz * (bz + 0.9)], 0.18, 0.18, { dirt: 0, tint: [0.85, 0.82, 0.78] });
    }
  for (const sz of [-1, 1]) k.box("woodDark", 0, yBr - 0.12, sz * bz, 2 * bx + 0.5, 0.24, 0.24, { grain: "x", dirt: 0 });
  for (const sx of [-1, 1]) k.box("woodDark", sx * bx, yBr - 0.12, 0, 0.24, 0.24, 2 * bz + 0.5, { grain: "z", dirt: 0 });
  const roof = curvedRoof(k, { y0, a, b, H, vg: 0.5, p, up, thick, seed, moss: moss * 0.6, nu: 24, nv: 12, ridgeH: 0.48 });
  for (let x = -bx - 0.1; x <= bx + 0.1; x += 0.5) for (const sz of [-1, 1]) k.beam("woodDark", [x, yBr - 0.02, sz * (bz - 0.15)], [x, roof.under(x, sz * (b - 0.3)) - 0.07, sz * (b - 0.3)], 0.1, 0.12, { dirt: 0, moss: 0 });
  for (let z = -bz - 0.1; z <= bz + 0.1; z += 0.5) for (const sx of [-1, 1]) k.beam("woodDark", [sx * (bx - 0.15), yBr - 0.02, z], [sx * (a - 0.3), roof.under(sx * (a - 0.3), z) - 0.07, z], 0.1, 0.12, { dirt: 0, moss: 0 });
  // interior: suportes de armas nas laterais, pergaminho, kamidana, taiko
  for (const sx of [-1, 1]) {
    k.absorb(weaponRack({ kind: "bokken", seed: seed + 2 }), { p: [sx * (bx - 0.35), fh + 0.025, -1.2], ry: -sx * Math.PI / 2 });
    k.absorb(weaponRack({ kind: "spears", seed: seed + 3 }), { p: [sx * (bx - 0.4), fh + 0.025, 1.6], ry: -sx * Math.PI / 2 });
  }
  const sy = fh + 2.4;
  k.box("woodPolish", 0, fh + 0.18, -bz + 0.45, 3.4, 0.36, 0.7, { dirt: 0, moss: 0 }); // tokonoma
  k.solid(0, -bz + 0.45, 3.4, 0.7);
  const scG = new THREE.PlaneGeometry(0.8, 2.0);
  k.add("scroll", scG, { p: [0, sy - 1.05, -bz + 0.1], uv: false, moss: 0, dirt: 0 });
  for (const yy of [sy, sy - 2.06]) k.post("woodDark", [-0.47, yy, -bz + 0.12], [0.47, yy, -bz + 0.12], 0.025, 0.025, 6, { moss: 0, dirt: 0 });
  k.box("woodDark", 0, wallTop - 0.55, -bz + 0.25, 1.6, 0.06, 0.4, { moss: 0, dirt: 0 });
  k.absorb(smallShrineMini(seed + 9), { p: [0, wallTop - 0.52, -bz + 0.25], s: 0.5, colliders: false });
  const tx = bx - 1.3, tz = -bz + 1.2;
  k.lathe("woodPolish", [[0.36, -0.35], [0.44, -0.12], [0.45, 0], [0.44, 0.12], [0.36, 0.35]], 16, { p: [tx, fh + 0.8, tz], r: [Math.PI / 2, 0, 0], moss: 0, dirt: 0, tint: [0.7, 0.45, 0.35] });
  for (const e of [-1, 1]) k.add("paper", new THREE.CircleGeometry(0.37, 16), { p: [tx, fh + 0.8, tz + e * 0.352], r: [0, e > 0 ? 0 : Math.PI, 0], uv: false, moss: 0, dirt: 0, tint: [0.9, 0.82, 0.66] });
  for (const sx of [-1, 1]) k.beam("woodDark", [tx + sx * 0.35, fh, tz], [tx + sx * 0.3, fh + 0.7, tz], 0.07, 0.07, { dirt: 0 });
  k.circle(tx, tz, 0.5);
  k.light(0, fh + 2.6, 0, 0xffd6a0, 1.0, false);
  k.light(0, fh + 2.2, oz - 0.3, 0xffb070, 0.6, true);
  const g = k.build();
  g.userData.entrances = [{ x: 0, z: zS1, y: 0 }];
  return g;
}
// miniatura de santuário (kamidana)
function smallShrineMini(seed) {
  const k = new Kit("mini", seed);
  k.boxMM("woodNew", [-0.36, 0, -0.3], [0.36, 0.55, 0.2], { moss: 0, dirt: 0 });
  curvedRoof(k, { y0: 0.6, a: 0.55, b: 0.5, H: 0.3, vg: 0, p: 1.2, up: 0.04, thick: 0.05, top: "woodDark", under: "woodDark", edge: "woodDark", verge: "woodDark", gable: "woodNew", style: "board", ridgeH: 0.05, moss: 0, nu: 4, nv: 4, gableInset: 0.1, seed, tileSize: 0.6 });
  shimenawa(k, [-0.38, 0.5, 0.25], [0.38, 0.5, 0.25], 0.025, 0.06, 2);
  return k.build();
}

/**
 * Portão coberto (estilo yakuimon): pilares principais e traseiros, telhado de duas águas, folhas
 * de porta abertas para dentro e trechos de muro rebocado com capeamento de telhas.
 * @param {{width?:number, walls?:number, seed?:number, moss?:number}} [o] walls = comprimento de muro de cada lado.
 */
export function dojoGate({ width = 3.4, walls = 3, seed = 121, moss = 0.35 } = {}) {
  const k = new Kit("dojoGate", seed);
  k.moss = moss;
  const hw = width / 2, hP = 3.6, zb = -1.4;
  for (const sx of [-1, 1]) {
    k.box("woodDark", sx * hw, hP / 2, 0, 0.34, hP, 0.34, { dirt: 0.5 });
    k.box("woodDark", sx * hw, (hP - 0.4) / 2, zb, 0.22, hP - 0.4, 0.22, { dirt: 0.5 });
    k.box("stone", sx * hw, 0.06, 0, 0.6, 0.16, 0.6, { jit: 0.02 });
    k.box("stone", sx * hw, 0.05, zb, 0.4, 0.14, 0.4, { jit: 0.02 });
    for (const yy of [hP - 0.5, 0.35]) k.box("wood", sx * hw, yy, zb / 2, 0.16, 0.2, -zb + 0.3, { grain: "z" });
    k.circle(sx * hw, 0, 0.25);
    k.circle(sx * hw, zb, 0.17);
  }
  k.box("woodDark", 0, hP - 0.2, 0, width + 0.9, 0.36, 0.3, { grain: "x", dirt: 0 });
  k.box("woodDark", 0, hP - 0.55, zb, width + 0.5, 0.24, 0.2, { grain: "x", dirt: 0 });
  k.box("woodDark", 0, hP - 1.0, 0, width, 0.18, 0.22, { grain: "x", dirt: 0 });
  k.box("woodDark", 0, 0.08, 0, width - 0.3, 0.16, 0.24, { grain: "x" }); // soleira
  // folhas da porta (abertas para dentro)
  for (const sx of [-1, 1]) {
    const lw = width / 2 - 0.2, ang = sx * 1.2;
    const cx = sx * (hw - 0.17) - Math.cos(ang) * (lw / 2) * sx, cz = -0.12 - Math.sin(Math.abs(ang)) * (lw / 2);
    k.box("wood", cx, (hP - 1.1) / 2 + 0.05, cz, lw, hP - 1.2, 0.09, { r: [0, ang, 0], tint: [0.8, 0.75, 0.7] });
    for (const yy of [0.6, 1.5, 2.3]) k.box("iron", cx, yy, cz + 0.0, lw, 0.06, 0.11, { r: [0, ang, 0], moss: 0 });
    const ex = sx * (hw - 0.17), ez = -0.12;
    k.seg(ex, ez, ex - Math.cos(ang) * lw * sx, ez - Math.sin(Math.abs(ang)) * lw, 0.08);
  }
  curvedRoof(k, { y0: hP + 0.15, cz: zb / 2, a: hw + 1.3, b: -zb / 2 + 1.35, H: 1.35, vg: 0, p: 1.5, up: 0.15, thick: 0.22, moss: moss * 0.7, seed, nu: 10, nv: 7, ridgeH: 0.32, gableInset: 0.2 });
  // muros rebocados com capeamento
  for (const sx of [-1, 1]) {
    if (walls <= 0) break;
    const x0 = sx * (hw + 0.17), x1 = sx * (hw + 0.17 + walls);
    const xm = (x0 + x1) / 2;
    k.box("stone", xm, 0.25, zb / 2, walls, 0.5, 0.7, { jit: 0.02, moss, grain: "x" });
    k.box("plaster", xm, 1.35, zb / 2, walls, 1.7, 0.5, { moss: moss * 0.5, mossH: 0.3, dirt: 0.4 });
    for (const yy of [0.9, 1.6]) k.box("woodDark", xm, yy, zb / 2 + 0.255, walls, 0.05, 0.02, { moss: 0, dirt: 0 });
    curvedRoof(k, { y0: 2.38, cx: xm, cz: zb / 2, a: walls / 2, b: 0.6, H: 0.38, vg: 0, p: 1.2, up: 0, thick: 0.12, moss, seed: seed + 1, nu: 6, nv: 4, ridgeH: 0.16, gableInset: 0.05 });
    k.seg(x0, zb / 2, x1, zb / 2, 0.3);
  }
  return k.build();
}

/**
 * Muro de pedra seca inclinado (estilo das muralhas de castelo de montanha) para terraços e pátios.
 * Corre ao longo de X; a base frontal fica em z = 0 e a face recua para −Z ao subir.
 * O topo é um terraço caminhável de profundidade `depth`.
 * @param {{length?:number, height?:number, depth?:number, batter?:number, moss?:number, seed?:number}} [o]
 */
export function stoneWall({ length = 8, height = 3, depth = 2, batter = 0.3, moss = 0.5, seed = 131 } = {}) {
  const k = new Kit("stoneWall", seed);
  k.moss = moss;
  const L = length, H = height;
  const zf = (y) => -batter * H * (1 - Math.pow(1 - y / H, 1.6));
  const nx = Math.max(2, Math.ceil(L / 0.7)), ny = Math.max(2, Math.ceil(H / 0.5));
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const x = -L / 2 + (i / nx) * L, y = (j / ny) * H;
      const edge = i === 0 || i === nx || j === ny;
      const bulge = edge ? 0 : (noise3(x * 1.7, y * 1.7, 0, seed) - 0.5) * 0.16;
      pos.push(x, y, zf(y) + bulge);
      uv.push(x / 4.5, y / 4.5 + 0.3);
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  k.add("drystone", g, { uv: false, moss: moss * 0.7, mossH: 0.6 });
  // faces laterais e traseira
  const zt = zf(H), zBack = zt - depth;
  for (const sx of [-1, 1]) {
    const sp = [], su = [];
    const N = 8;
    for (let j = 0; j < N; j++) {
      const y0 = (j / N) * H, y1 = ((j + 1) / N) * H;
      const q = [[sx * L / 2, y0, zf(y0)], [sx * L / 2, y1, zf(y1)], [sx * L / 2, y1, zBack], [sx * L / 2, y0, zBack]];
      const order = sx > 0 ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3];
      for (const o of order) { sp.push(...q[o]); su.push(q[o][2] / 4.5, q[o][1] / 4.5); }
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    sg.setAttribute("uv", new THREE.Float32BufferAttribute(su, 2));
    sg.computeVertexNormals();
    k.add("drystone", sg, { uv: false, moss: moss * 0.6 });
    // pedras de canto (sangi-zumi) alternadas
    for (let j = 0; j < Math.ceil(H / 0.55); j++) {
      const y = j * 0.55 + 0.27;
      if (y > H - 0.2) break;
      const long = j % 2 === 0;
      const ww = long ? 1.0 : 0.55, dd = long ? 0.55 : 1.0;
      k.box("stone", sx * (L / 2 - ww / 2 + 0.04), y, zf(y) - dd / 2 + 0.06, ww, 0.53, dd, { jit: 0.03, jitF: 2, moss: moss * 0.8, r: [batter * 0.9, 0, 0] });
    }
  }
  k.boxMM("drystone", [-L / 2, 0, zBack - 0.05], [L / 2, H, zBack], { uv: 4.5, moss: moss * 0.3 });
  // capeamento irregular e terraço
  for (let x = -L / 2; x < L / 2 - 0.05;) {
    const ww = Math.min(k.r(0.6, 1.1), L / 2 - x);
    k.box("stone", x + ww / 2, H + 0.08, zt - 0.35, ww - 0.03, 0.26, 0.8, { jit: 0.035, jitF: 2, moss, mossH: -1 });
    x += ww;
  }
  k.boxMM("forest", [-L / 2, H - 0.12, zBack], [L / 2, H + 0.02, zt - 0.7], { uv: 3, moss: 0.2, mossH: -1, dirt: 0 });
  tufts(k, Math.round(L * 1.5), (R) => [lerp(-L / 2 + 0.2, L / 2 - 0.2, R()), lerp(zBack + 0.1, zt - 0.8, R())], [0.25, 0.5], H);
  tufts(k, Math.round(L * 0.8), (R) => [lerp(-L / 2 + 0.2, L / 2 - 0.2, R()), 0.15], [0.3, 0.6], 0);
  const zc = zBack / 2;
  k.seg(-L / 2, zc, L / 2, zc, Math.abs(zBack) / 2);
  k.floor(0, (zt + zBack) / 2, L, Math.abs(zBack - zt), H + 0.02);
  return k.build();
}

// =====================================================================================  10. ponte arqueada
/**
 * Ponte de madeira antiga em arco suave, com pilares, guarda-corpos com giboshi e tábuas gastas
 * (algumas faltando nas bordas). Atravessa ao longo de Z, de −span/2 a +span/2.
 * userData.heightAt(x, z) = altura do tabuleiro (null fora dele); colisores nos guarda-corpos.
 * @param {{span?:number, width?:number, rise?:number, depth?:number, seed?:number, moss?:number}} [o]
 *   depth = quanto os pilares descem abaixo de y = 0 (leito do rio).
 */
export function archedBridge({ span = 14, width = 2.6, rise = 1.4, depth = 2.5, seed = 141, moss = 0.35 } = {}) {
  const k = new Kit("bridge", seed);
  k.moss = moss;
  const hs = span / 2, hw = width / 2, yEnd = 0.22, th = 0.08;
  const deckY = (z) => yEnd + rise * (1 - (z / hs) ** 2);
  // tábuas transversais
  const pw = 0.26;
  for (let z = -hs + pw / 2; z < hs; z += pw) {
    const y = deckY(z);
    const slope = Math.atan(-2 * rise * z / (hs * hs));
    const edge = Math.abs(z) > hs - 0.6 ? 0 : 1;
    let xl = -hw, xr = hw;
    if (k.R() < 0.22) xl += k.r(0.1, 0.45);
    if (k.R() < 0.22) xr -= k.r(0.1, 0.45);
    k.box("wood", (xl + xr) / 2, y - th / 2, z, xr - xl, th, pw - 0.025, { r: [slope, 0, k.r(-0.01, 0.01)], grain: "x", tint: [k.r(0.8, 1), k.r(0.8, 0.95), k.r(0.75, 0.9)], moss: moss * 0.8, mossH: -1, dirt: 0 });
  }
  // longarinas curvas
  const N = 14;
  for (const x of [-hw + 0.25, 0, hw - 0.25])
    for (let i = 0; i < N; i++) {
      const z0 = -hs + (i / N) * span, z1 = -hs + ((i + 1) / N) * span;
      k.beam("woodDark", [x, deckY(z0) - th - 0.12, z0], [x, deckY(z1) - th - 0.12, z1], 0.18, 0.24, { ext: 0.05, dirt: 0 });
    }
  // cavaletes (pilares) e encontros de pedra
  const nb = Math.max(2, Math.round(span / 3.6));
  for (let i = 1; i < nb; i++) {
    const z = -hs + (i / nb) * span;
    const yTop = deckY(z) - th - 0.24;
    for (const sx of [-1, 1]) k.post("bark", [sx * (hw - 0.05), -depth, z], [sx * (hw - 0.1), yTop, z], 0.13, 0.12, 8, { moss: moss * 1.3, mossH: 0.2, tint: [0.8, 0.75, 0.7] });
    k.box("woodDark", 0, yTop - 0.1, z, width + 0.5, 0.22, 0.24, { grain: "x", dirt: 0 });
    k.box("woodDark", 0, Math.min(-0.2, yTop - 1.2), z, width + 0.3, 0.16, 0.16, { grain: "x", dirt: 0 });
    k.beam("woodDark", [-hw + 0.1, -depth + 0.4, z], [hw - 0.1, yTop - 0.25, z], 0.1, 0.12, {});
  }
  for (const sz of [-1, 1]) {
    k.boxMM("stone", [-hw - 0.4, -1.2, sz > 0 ? hs - 0.6 : -hs - 0.6], [hw + 0.4, yEnd - th, sz > 0 ? hs + 0.6 : -hs + 0.6], { jit: 0.04, jitF: 1.5, moss });
  }
  // guarda-corpos
  const np = Math.max(4, Math.round(span / 1.75));
  for (const sx of [-1, 1]) {
    const x = sx * (hw - 0.06);
    for (let i = 0; i <= np; i++) {
      const z = -hs + 0.12 + (i / np) * (span - 0.24);
      const end = i === 0 || i === np;
      const y = deckY(z);
      const ph = end ? 1.15 : 0.95;
      k.box("woodDark", x, y + ph / 2 - 0.1, z, end ? 0.2 : 0.12, ph + 0.1, end ? 0.2 : 0.12, { dirt: 0 });
      if (end) k.lathe("bronze", [[0.001, 0], [0.1, 0.02], [0.13, 0.12], [0.09, 0.22], [0.03, 0.3], [0.015, 0.36], [0.001, 0.38]], 10, { p: [x, y + ph, z], moss: 0, dirt: 0 });
    }
    for (let i = 0; i < np; i++) {
      const z0 = -hs + 0.12 + (i / np) * (span - 0.24), z1 = -hs + 0.12 + ((i + 1) / np) * (span - 0.24);
      if (k.R() < 0.08 && i > 0 && i < np - 1) {
        k.beam("wood", [x, deckY(z0) + 0.85, z0], [x + sx * 0.2, deckY(z1) + 0.1, z1 - 0.3], 0.08, 0.1, {});
      } else k.beam("wood", [x, deckY(z0) + 0.85, z0], [x, deckY(z1) + 0.85, z1], 0.1, 0.1, { ext: 0.1, dirt: 0 });
      k.beam("wood", [x, deckY(z0) + 0.4, z0], [x, deckY(z1) + 0.4, z1], 0.06, 0.07, { ext: 0.06, dirt: 0 });
      k.seg(sx * hw, z0, sx * hw, z1, 0.08);
    }
  }
  k.height((x, z) => (Math.abs(x) <= hw - 0.05 && Math.abs(z) <= hs ? deckY(z) : null));
  const g = k.build();
  g.userData.deckHeight = deckY;
  return g;
}

// =====================================================================================  11. acampamento militar
/**
 * Abrigo de acampamento. 'jinmaku': cercado de cortinas de pano com brasão inventado, banquetas e
 * mesa com mapa; 'lean': telheiro inclinado de esteiras de palha.
 * @param {{kind?:'jinmaku'|'lean', seed?:number}} [o]
 */
export function tent({ kind = "jinmaku", seed = 151 } = {}) {
  const k = new Kit("tent-" + kind, seed);
  k.moss = 0.1;
  if (kind === "lean") {
    const w = 3.2, hF = 2.0, dB = 2.4;
    for (const sx of [-1, 1]) {
      k.post("bark", [sx * w / 2, 0, 0], [sx * w / 2, hF + 0.15, 0], 0.07, 0.06, 7, {});
      k.post("bark", [sx * w / 2, hF + 0.05, 0], [sx * (w / 2 + 0.15), hF + 0.35, 0.1], 0.04, 0.03, 5, {});
      k.circle(sx * w / 2, 0, 0.12);
    }
    k.post("bark", [-w / 2 - 0.3, hF, 0], [w / 2 + 0.3, hF, 0], 0.06, 0.06, 7, {});
    const sl = Math.hypot(hF, dB);
    const ang = Math.atan2(hF, dB);
    for (let i = 0; i < 3; i++) {
      const x = -w / 2 + 0.1 + (i + 0.5) * ((w + 0.2) / 3) - 0.1;
      k.add("weave", new THREE.BoxGeometry((w + 0.4) / 3, 0.03, sl + 0.2, 2, 1, 4), { p: [x, hF / 2, -dB / 2], r: [-ang, 0, 0], uv: 0.8, jit: 0.04, jitF: 1.5, moss: 0.2 });
    }
    for (let i = 0; i < 6; i++) k.post("woodNew", [-w / 2 + (i / 5) * w, hF, 0], [-w / 2 + (i / 5) * w, 0, -dB], 0.025, 0.025, 5, {});
    k.box("weave", -0.5, 0.015, -1.0, 1.0, 0.03, 1.9, { uv: 0.8, moss: 0 });
    k.box("cloth", 0.6, 0.06, -1.0, 0.75, 0.12, 1.8, { jit: 0.03, jitF: 4, moss: 0, uv: false, tint: [0.55, 0.5, 0.45] });
    bale(k, 1.2, 0, -1.8, 0.1, 0.6, 0.2);
    k.seg(-w / 2, -dB * 0.6, w / 2, -dB * 0.6, dB * 0.4);
    return k.build();
  }
  // jinmaku: cortinas em U (aberto para a frente)
  const W = 7, D = 5.5, hC = 2.1, y0 = 0.35;
  const runs = [[[-W / 2, D / 2 - 1], [-W / 2, -D / 2]], [[-W / 2, -D / 2], [W / 2, -D / 2]], [[W / 2, -D / 2], [W / 2, D / 2 - 1]]];
  for (const [[x1, z1], [x2, z2]] of runs) {
    const L = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(L / 2.2));
    const ry = Math.atan2(-(z2 - z1), x2 - x1);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(x1, x2, t), z = lerp(z1, z2, t);
      k.post("woodDark", [x, 0, z], [x, hC + 0.35, z], 0.045, 0.04, 6, {});
      k.circle(x, z, 0.08);
    }
    for (let i = 0; i < n; i++) {
      const ta = i / n, tb = (i + 1) / n;
      const xa = lerp(x1, x2, ta), za = lerp(z1, z2, ta), xb = lerp(x1, x2, tb), zb = lerp(z1, z2, tb);
      const segL = L / n;
      const g = new THREE.PlaneGeometry(segL, hC - y0, 8, 4);
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const u = p.getX(j) / segL + 0.5, v = p.getY(j) / (hC - y0) + 0.5;
        p.setZ(j, Math.sin(u * Math.PI) * (0.06 + (1 - v) * 0.06) + Math.sin(u * 9 + i) * 0.015);
        p.setY(j, p.getY(j) - Math.sin(u * Math.PI) * 0.05 * v);
      }
      g.computeVertexNormals();
      k.add("jinmaku", g, { p: [(xa + xb) / 2, (hC + y0) / 2, (za + zb) / 2], r: [0, ry, 0], uv: false, moss: 0, dirt: 0.3 });
      k.post("rope", [xa, hC + 0.02, za], [xb, hC + 0.02, zb], 0.012, 0.012, 4, { moss: 0 });
      k.seg(xa, za, xb, zb, 0.1);
    }
  }
  // banquetas dobráveis (shōgi), mesa com mapa
  const stool = (x, z, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const sd of [-1, 1]) {
      const ox = sd * 0.22;
      k.beam("woodDark", [x + ox * c - 0.18 * s, 0, z - ox * s - 0.18 * c], [x + ox * c + 0.18 * s, 0.45, z - ox * s + 0.18 * c], 0.035, 0.035, {});
      k.beam("woodDark", [x + ox * c + 0.18 * s, 0, z - ox * s + 0.18 * c], [x + ox * c - 0.18 * s, 0.45, z - ox * s - 0.18 * c], 0.035, 0.035, {});
    }
    k.box("cloth", x, 0.45, z, 0.5, 0.02, 0.36, { r: [0, ry, 0], tint: [0.5, 0.42, 0.36], moss: 0, uv: false });
  };
  k.boxMM("wood", [-0.9, 0.62, -1.2], [0.9, 0.68, -0.4], { grain: "x" });
  for (const [x, z] of [[-0.8, -1.1], [0.8, -1.1], [-0.8, -0.5], [0.8, -0.5]]) k.box("woodDark", x, 0.31, z, 0.06, 0.62, 0.06, {});
  k.add("paper", new THREE.PlaneGeometry(1.1, 0.6).rotateX(-Math.PI / 2), { p: [0.1, 0.685, -0.8], r: [0, 0.1, 0], uv: false, moss: 0, tint: [0.92, 0.86, 0.72] });
  k.solid(0, -0.8, 1.8, 0.8);
  for (const [x, z, r] of [[-1.3, -0.8, 1.57], [1.3, -0.8, -1.57], [0, -1.9, 0], [-0.6, 0.3, 3.1], [0.6, 0.3, 3.1]]) stool(x, z, r);
  k.absorb(weaponRack({ kind: "spears", seed: seed + 1 }), { p: [-W / 2 + 0.5, 0, -0.6], ry: Math.PI / 2 });
  k.absorb(bannerPole({ seed: seed + 2, height: 4.2 }), { p: [W / 2 - 0.4, 0, -D / 2 + 0.4] });
  return k.build();
}

/**
 * Paliçada de toras afiadas, amarrada e escorada por trás. gate = abertura central com portas.
 * Corre ao longo de X; a frente (pontas) voltada para +Z.
 * @param {{length?:number, gate?:boolean, height?:number, seed?:number}} [o]
 */
export function palisade({ length = 8, gate = false, height = 2.8, seed = 161 } = {}) {
  const k = new Kit("palisade", seed);
  k.moss = 0.25;
  const r = 0.12, step = 0.235, gw = 2.6;
  const segs = gate ? [[-length / 2, -gw / 2], [gw / 2, length / 2]] : [[-length / 2, length / 2]];
  for (const [xa, xb] of segs) {
    for (let x = xa + r; x <= xb - r + 0.01; x += step) {
      const h = height + k.r(-0.25, 0.2);
      const lean = k.r(-0.03, 0.03);
      k.post("bark", [x, -0.1, 0], [x + lean, h, 0], r, r * 0.95, 7, { tint: [0.8, 0.75, 0.68], moss: 0.3 });
      k.add("woodNew", new THREE.ConeGeometry(r * 0.95, 0.38, 7), { p: [x + lean, h + 0.19, 0], tint: [0.85, 0.78, 0.65], moss: 0 });
    }
    for (const yy of [0.9, height - 0.6]) k.post("woodDark", [xa + 0.05, yy, -r - 0.06], [xb - 0.05, yy, -r - 0.06], 0.07, 0.07, 6, { moss: 0.2 });
    for (let x = xa + 1; x < xb - 0.5; x += 2.2) k.beam("bark", [x, height - 0.7, -r - 0.1], [x, 0, -1.7], 0.12, 0.12, {});
    k.seg(xa, 0, xb, 0, 0.15);
  }
  if (gate) {
    for (const sx of [-1, 1]) {
      k.post("bark", [sx * gw / 2, -0.1, 0], [sx * gw / 2, height + 0.6, 0], 0.2, 0.18, 8, {});
      k.circle(sx * gw / 2, 0, 0.22);
      // folha da porta aberta
      const ang = sx * 1.25;
      const lw = gw / 2 - 0.15;
      for (let i = 0; i < 5; i++) {
        const t = (i + 0.5) / 5 * lw;
        const x = sx * (gw / 2 - 0.1) - Math.cos(ang) * t * sx, z = -Math.sin(Math.abs(ang)) * t;
        k.post("bark", [x, 0.05, z], [x, height - 0.3, z], 0.1, 0.09, 6, { tint: [0.75, 0.7, 0.62] });
      }
      for (const yy of [0.6, height - 0.8]) k.beam("woodDark", [sx * (gw / 2 - 0.1), yy, 0], [sx * (gw / 2 - 0.1) - Math.cos(ang) * lw * sx, yy, -Math.sin(Math.abs(ang)) * lw], 0.08, 0.1, {});
    }
    k.box("woodDark", 0, height + 0.4, 0, gw + 0.8, 0.24, 0.26, { grain: "x" });
  }
  return k.build();
}

/**
 * Fogueira: anel de pedras, toras, brasas e chamas animadas (cartões aditivos) e trempe com panela.
 * userData.lights tem uma luz com flicker.
 * @param {{seed?:number, tripod?:boolean}} [o]
 */
export function campfire({ seed = 171, tripod = true } = {}) {
  const k = new Kit("campfire", seed);
  k.moss = 0.1;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + k.r(-0.1, 0.1), rr = 0.55 + k.r(-0.04, 0.04);
    k.add("stone", new THREE.IcosahedronGeometry(k.r(0.12, 0.17), 0), { p: [Math.cos(a) * rr, 0.06, Math.sin(a) * rr], s: [1, 0.7, 1.1], r: [k.r(0, 3), k.r(0, 3), 0], jit: 0.02, jitF: 6, tint: [0.7, 0.68, 0.64] });
  }
  k.add("ash", new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), { p: [0, 0.02, 0], uv: 1, moss: 0, dirt: 0 });
  k.add("ember", sphere(0.3, 0.06, 0.3, 10, 4), { p: [0, 0.03, 0], jit: 0.03, jitF: 6, moss: 0, dirt: 0, uv: 0.5, tint: [0.6, 0.6, 0.6] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    k.post("bark", [Math.cos(a) * 0.45, 0.06, Math.sin(a) * 0.45], [Math.cos(a) * 0.05, 0.3, Math.sin(a) * 0.05], 0.055, 0.045, 6, { moss: 0, dirt: 0, tint: [0.45, 0.4, 0.36] });
  }
  if (tripod) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      k.post("bark", [Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75], [0, 1.45, 0], 0.03, 0.025, 5, { moss: 0 });
    }
    k.beam("iron", [0, 1.42, 0], [0, 0.82, 0], 0.012, 0.012, { moss: 0 });
    k.lathe("iron", [[0.001, 0], [0.16, 0.02], [0.2, 0.12], [0.19, 0.22], [0.17, 0.22], [0.001, 0.2]], 12, { p: [0, 0.6, 0], moss: 0, dirt: 0 });
  }
  k.dyn.push(flameMesh(k, [[0, 0.1, 0, 0.55, 0.85, 3], [0.14, 0.08, -0.1, 0.28, 0.42, 1]]));
  k.light(0, 0.6, 0, 0xff8a3a, 1.6, true);
  k.circle(0, 0, 0.75);
  return k.build();
}
// chamas animadas: uma única malha com cartões cruzados; cada fonte [x, y, z, w, h, n] tem os
// vértices animados em altura e balanço (poucos vértices, custo desprezível)
function flameMesh(k, sources) {
  const pos = [], uv = [], piv = [];
  sources.forEach(([x, y, z, w, h, n = 3], si) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI, ww = (w * (i ? 0.75 : 1)) / 2, hh = h * (i ? 0.8 : 1);
      const ox = i ? Math.cos(i * 2.1) * w * 0.12 : 0, oz = i ? Math.sin(i * 2.1) * w * 0.12 : 0;
      const c = Math.cos(a) * ww, s = Math.sin(a) * ww;
      const P = [[x + ox - c, y, z + oz + s, 0, 0], [x + ox + c, y, z + oz - s, 1, 0], [x + ox + c, y + hh, z + oz - s, 1, 1], [x + ox - c, y + hh, z + oz + s, 0, 1]];
      for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(P[j][0], P[j][1], P[j][2]); uv.push(P[j][3], P[j][4]); piv.push(x, y, z, si * 7 + i); }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(new Array(pos.length).fill(1), 3));
  const base = new Float32Array(pos);
  const m = new THREE.Mesh(geo, getMat("fire"));
  m.renderOrder = 3;
  m.frustumCulled = false;
  k.updaters.push((t) => {
    const p = geo.attributes.position.array;
    for (let i = 0, v = 0; i < p.length; i += 3, v += 4) {
      const px = piv[v], py = piv[v + 1], pz = piv[v + 2], ph = piv[v + 3];
      const f = 0.84 + 0.16 * Math.sin(t * (9 + (ph % 7) * 2.3) + ph) * Math.sin(t * (5.1 + (ph % 5)) + ph * 2);
      const dy = base[i + 1] - py;
      const sway = Math.sin(t * 2.3 + ph) * 0.12 * dy;
      p[i] = px + (base[i] - px) * (1 + 0.06 * Math.sin(t * 7 + ph)) + sway;
      p[i + 1] = py + dy * f;
      p[i + 2] = pz + (base[i + 2] - pz) + sway * 0.5;
    }
    geo.attributes.position.needsUpdate = true;
  });
  return m;
}

/**
 * Suporte de armas. 'spears': cavalete com lanças (yari) e uma naginata; 'bokken': prateleira de
 * parede com espadas de madeira; 'mixed': ambos.
 * @param {{kind?:'spears'|'bokken'|'mixed', seed?:number}} [o]
 */
export function weaponRack({ kind = "spears", seed = 181 } = {}) {
  const k = new Kit("weaponRack-" + kind, seed);
  k.moss = 0;
  if (kind === "bokken") {
    for (const sx of [-1, 1]) k.box("woodPolish", sx * 0.55, 0.75, 0, 0.08, 1.5, 0.1, { dirt: 0 });
    k.box("woodPolish", 0, 0.05, 0.05, 1.3, 0.1, 0.3, { dirt: 0 });
    for (let i = 0; i < 5; i++) {
      const y = 0.4 + i * 0.24;
      for (const sx of [-1, 1]) k.box("woodPolish", sx * 0.55, y, 0.08, 0.05, 0.04, 0.12, { dirt: 0 });
      if (i < 4 && k.R() < 0.85) {
        const g = bendX(new THREE.BoxGeometry(1.02, 0.035, 0.028, 8, 1, 1), 0.03, 0.51, 2);
        k.add("woodNew", g, { p: [0, y + 0.035, 0.1], grain: "x", dirt: 0, tint: [1.05, 0.95, 0.8] });
        k.box("woodDark", 0.38, y + 0.036, 0.1, 0.26, 0.04, 0.034, { dirt: 0 });
      }
    }
    k.seg(-0.6, 0.05, 0.6, 0.05, 0.15);
    return k.build();
  }
  // cavalete em A
  for (const sx of [-1, 1]) {
    k.beam("woodDark", [sx * 0.8, 0, -0.35], [sx * 0.8, 1.5, -0.05], 0.08, 0.08, {});
    k.beam("woodDark", [sx * 0.8, 0, 0.3], [sx * 0.8, 1.5, -0.05], 0.08, 0.08, {});
  }
  k.box("woodDark", 0, 1.45, -0.05, 1.8, 0.08, 0.1, { grain: "x" });
  k.box("woodDark", 0, 0.25, 0.22, 1.7, 0.06, 0.12, { grain: "x" });
  const n = kind === "mixed" ? 3 : 5;
  for (let i = 0; i < n; i++) {
    const x = -0.6 + i * (1.2 / Math.max(1, n - 1));
    const base = [x + k.r(-0.03, 0.03), 0.0, 0.25], top = [x * 1.05, 2.8, -0.12];
    k.post("woodDark", base, top, 0.018, 0.016, 5, {});
    const d = new THREE.Vector3(...top).sub(new THREE.Vector3(...base)).normalize();
    k.add("steel", new THREE.ConeGeometry(0.025, 0.3, 4), { p: [top[0] + d.x * 0.15, top[1] + d.y * 0.15, top[2] + d.z * 0.15], r: [Math.atan2(d.z, d.y), 0, 0], uv: false, moss: 0, dirt: 0 });
  }
  // naginata (lâmina curva)
  const nx = 0.75;
  k.post("woodDark", [nx, 0, 0.27], [nx + 0.02, 2.3, -0.1], 0.02, 0.018, 5, {});
  const bl = bendX(new THREE.BoxGeometry(0.6, 0.05, 0.012, 6, 1, 1), 0.07, 0.3, 2);
  k.add("steel", bl, { p: [nx + 0.03, 2.6, -0.15], r: [0, 0, Math.PI / 2 - 0.02], uv: false, moss: 0, dirt: 0 });
  if (kind === "mixed") {
    for (let i = 0; i < 2; i++) {
      const g = bendX(new THREE.BoxGeometry(1.0, 0.035, 0.03, 8, 1, 1), 0.03, 0.5, 2);
      k.add("lacquer", g, { p: [-0.1, 1.1 - i * 0.3, 0.02], grain: "x" });
    }
  }
  k.seg(-0.85, 0, 0.85, 0, 0.3);
  return k.build();
}

/**
 * Pilha de suprimentos do acampamento: caixotes, fardos de arroz, aljava de flechas.
 * @param {{seed?:number}} [o]
 */
export function crateStack({ seed = 191 } = {}) {
  const k = new Kit("crateStack", seed);
  k.moss = 0.1;
  crate(k, 0, 0, 0, 0.7, 0.05);
  crate(k, 0.78, 0, -0.05, 0.7, -0.04);
  crate(k, 0.4, 0.7, 0.0, 0.62, 0.15);
  crate(k, -0.2, 0, 0.85, 0.55, 0.4);
  bale(k, -0.95, 0, -0.1, 1.5, 0.8, 0.26);
  bale(k, -0.95, 0, 0.5, 1.6, 0.8, 0.26);
  bale(k, -0.95, 0.45, 0.2, 1.55, 0.8, 0.26);
  // aljava com flechas
  k.cyl("lacquer", 1.25, 0, 0.6, 0.09, 0.08, 0.7, 8, {});
  for (let i = 0; i < 8; i++) k.post("woodNew", [1.25 + k.r(-0.05, 0.05), 0.5, 0.6 + k.r(-0.05, 0.05)], [1.25 + k.r(-0.12, 0.12), 1.05, 0.6 + k.r(-0.12, 0.12)], 0.007, 0.007, 3, { moss: 0 });
  k.solid(0.2, 0.25, 2.6, 1.6);
  return k.build();
}

/**
 * Torre de vigia (yagura) de madeira com escada de mão, plataforma caminhável, parapeito e telhado.
 * userData.ladder = { x, z, bottom, top } (a escada fica na frente, +Z).
 * @param {{h?:number, seed?:number}} [o]
 */
export function watchTower({ h = 6, seed = 201 } = {}) {
  const k = new Kit("watchTower", seed);
  k.moss = 0.2;
  const gb = 1.3, pt = 1.05, ph = 1.45;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      k.post("bark", [sx * gb, -0.1, sz * gb], [sx * pt, h + 2.2, sz * pt], 0.13, 0.11, 8, { tint: [0.8, 0.75, 0.7] });
      k.box("stone", sx * gb, 0.05, sz * gb, 0.45, 0.14, 0.45, { jit: 0.03 });
      k.circle(sx * gb, sz * gb, 0.2);
    }
  const at = (y) => lerp(gb, pt, (y + 0.1) / (h + 2.3));
  // travessas e cruzetas em X
  for (const yy of [1.2, h * 0.55, h - 0.15]) {
    const r = at(yy);
    for (const s of [-1, 1]) {
      k.box("woodDark", 0, yy, s * r, 2 * r + 0.3, 0.14, 0.12, { grain: "x" });
      k.box("woodDark", s * r, yy, 0, 0.12, 0.14, 2 * r + 0.3, { grain: "z" });
    }
  }
  for (const [y0, y1] of [[1.2, h * 0.55], [h * 0.55, h - 0.15]])
    for (const s of [-1, 1]) {
      const r0 = at(y0), r1 = at(y1);
      if (s > 0) { k.beam("wood", [-r0, y0, -r0 - 0.02], [r1, y1, -r1 - 0.02], 0.08, 0.08, {}); k.beam("wood", [r0, y0, -r0 - 0.02], [-r1, y1, -r1 - 0.02], 0.08, 0.08, {}); }
      k.beam("wood", [s * r0 + s * 0.02, y0, -r0], [s * r1 + s * 0.02, y1, r1], 0.08, 0.08, {});
      k.beam("wood", [s * r0 + s * 0.02, y0, r0], [s * r1 + s * 0.02, y1, -r1], 0.08, 0.08, {});
    }
  // plataforma, parapeito (com abertura da escada) e telhado
  k.boxMM("wood", [-ph, h - 0.08, -ph], [ph, h + 0.04, ph], { grain: "x" });
  for (const [x1, z1, x2, z2] of [[-ph, -ph, ph, -ph], [ph, -ph, ph, ph], [-ph, -ph, -ph, ph], [-ph, ph, -0.45, ph], [0.45, ph, ph, ph]]) {
    const L = Math.hypot(x2 - x1, z2 - z1);
    k.box("wood", (x1 + x2) / 2, h + 0.55, (z1 + z2) / 2, x1 === x2 ? 0.06 : L, 1.0, x1 === x2 ? L : 0.06, { tint: [0.85, 0.82, 0.78] });
  }
  const yR = h + 2.2;
  for (const s of [-1, 1]) k.box("wood", 0, yR + 0.42, s * 0.8, 3.4, 0.05, 1.75, { r: [-s * 0.5, 0, 0], grain: "x", moss: 0.4 });
  k.box("woodDark", 0, yR + 0.8, 0, 3.5, 0.1, 0.12, { grain: "x" });
  k.floor(0, 0, 2 * ph, 2 * ph, h + 0.04);
  // escada de mão (frente)
  const lz0 = ph + 0.55, lz1 = ph + 0.02;
  for (const sx of [-1, 1]) k.beam("woodNew", [sx * 0.3, 0, lz0], [sx * 0.3, h + 0.9, lz1], 0.06, 0.08, { tint: [0.8, 0.75, 0.65] });
  for (let y = 0.3; y < h + 0.1; y += 0.32) {
    const z = lerp(lz0, lz1, y / (h + 0.9));
    k.box("woodNew", 0, y, z, 0.6, 0.04, 0.05, { tint: [0.8, 0.75, 0.65] });
  }
  const g = k.build();
  g.userData.ladder = { x: 0, z: +((lz0 + lz1) / 2).toFixed(3), bottom: 0, top: h + 0.04 };
  return g;
}

/**
 * Mastro com estandarte vertical (nobori) que balança ao vento em `update`.
 * @param {{height?:number, seed?:number}} [o]
 */
export function bannerPole({ height = 4.6, seed = 211 } = {}) {
  const k = new Kit("banner", seed);
  k.moss = 0.1;
  k.post("woodNew", [0, -0.2, 0], [0, height, 0], 0.035, 0.03, 6, { tint: [0.9, 0.85, 0.7] });
  k.post("woodNew", [0, height - 0.12, 0], [0.62, height - 0.12, 0], 0.018, 0.018, 5, {});
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    k.beam("woodDark", [0, 0.6, 0], [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], 0.05, 0.05, {});
  }
  k.circle(0, 0, 0.15);
  const bw = 0.58, bh = Math.min(3.0, height - 1.0);
  const geo = new THREE.PlaneGeometry(bw, bh, 5, 12);
  geo.translate(bw / 2 + 0.04, -bh / 2, 0);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(new Array(geo.attributes.position.count * 3).fill(1), 3));
  const base = geo.attributes.position.array.slice();
  const mesh = new THREE.Mesh(geo, getMat("nobori"));
  mesh.position.set(0, height - 0.14, 0);
  mesh.castShadow = true;
  k.dyn.push(mesh);
  const ph = k.r(0, 6);
  k.updaters.push((t) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      const f = x / bw;
      p.setZ(i, Math.sin(t * 2.2 + ph - y * 1.4 + x * 2) * 0.09 * f + Math.sin(t * 3.7 + y * 2.5 + ph) * 0.03 * f);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return k.build();
}

// =====================================================================================  12. altar da caverna
/**
 * Altar de pedra com oferendas, espada antiga num suporte (userData.rewardPoint), velas com luz
 * tremulante e tábuas de pedra com inscrições abstratas.
 * @param {{seed?:number, moss?:number}} [o]
 */
export function caveAltar({ seed = 221, moss = 0.45 } = {}) {
  const k = new Kit("caveAltar", seed);
  k.moss = moss;
  k.boxMM("stoneDark", [-1.6, -0.02, -1.2], [1.6, 0.12, 1.0], { jit: 0.03, jitF: 1.5, moss });
  k.boxMM("stone", [-0.85, 0.1, -0.55], [0.85, 0.85, 0.15], { jit: 0.04, jitF: 1.8, moss: moss * 0.8, tint: [0.85, 0.84, 0.8] });
  k.boxMM("stone", [-0.95, 0.85, -0.62], [0.95, 0.97, 0.22], { jit: 0.02, jitF: 2, moss: moss * 0.6, mossH: -1 });
  k.solid(0, -0.2, 1.9, 0.9);
  // tábuas com inscrições
  const tablets = [[-1.05, -0.95, 1.5, -0.12], [0, -1.02, 1.9, 0], [1.05, -0.95, 1.4, 0.14]];
  for (const [x, z, h, ry] of tablets) {
    k.box("stone", x, h / 2 + 0.1, z, 0.62, h, 0.18, { r: [0, ry, 0], jit: 0.02, jitF: 2, moss, tint: [0.8, 0.8, 0.76] });
    const g = new THREE.PlaneGeometry(0.5, h - 0.15);
    k.add("tablet", g, { p: [x + Math.sin(ry) * 0.095, h / 2 + 0.12, z + Math.cos(ry) * 0.095], r: [0, ry, 0], uv: false, moss: moss * 0.5, mossH: 0.5, dirt: 0 });
    k.solid(x, z, 0.62, 0.2, ry);
  }
  shimenawa(k, [-1.05, 1.5, -0.84], [1.05, 1.4, -0.84], 0.04, 0.25, 4);
  // suporte da espada e espada antiga
  const sy = 0.97;
  for (const sx of [-1, 1]) {
    k.box("lacquer", sx * 0.42, sy + 0.16, -0.22, 0.05, 0.32, 0.18, {});
    k.box("lacquer", sx * 0.42, sy + 0.02, -0.22, 0.12, 0.04, 0.34, {});
  }
  const saya = bendX(new THREE.BoxGeometry(0.78, 0.04, 0.03, 8, 1, 1), 0.03, 0.39, 2);
  k.add("lacquer", saya, { p: [0.12, sy + 0.27, -0.2], uv: 1, moss: 0, dirt: 0, tint: [0.55, 0.4, 0.35] });
  k.post("rope", [-0.27, sy + 0.275, -0.2], [-0.55, sy + 0.3, -0.2], 0.022, 0.02, 6, { moss: 0, tint: [0.35, 0.3, 0.3] });
  k.add("iron", new THREE.CylinderGeometry(0.045, 0.045, 0.012, 10), { p: [-0.275, sy + 0.275, -0.2], r: [0, 0, Math.PI / 2], moss: 0 });
  // oferendas
  for (const [x, z] of [[-0.62, 0.0], [0.62, 0.0]]) k.lathe("ceramic", [[0.001, 0], [0.05, 0], [0.065, 0.1], [0.04, 0.17], [0.022, 0.22], [0.03, 0.24], [0.001, 0.24]], 8, { p: [x, sy, z], tint: [1.8, 1.8, 1.75], moss: 0 });
  for (const x of [-0.25, 0, 0.25]) k.cyl("ceramic", x, sy, 0.08, 0.05, 0.035, 0.035, 8, { tint: [1.6, 1.6, 1.55], moss: 0 });
  k.add("paper", sphere(0.07, 0.06, 0.07, 8, 6), { p: [0, sy + 0.05, 0.08], moss: 0, tint: [1, 1, 0.97] });
  for (let i = 0; i < 3; i++) k.add("clay", sphere(0.045, 0.045, 0.045, 8, 6), { p: [0.4 + i * 0.07, sy + 0.04, 0.08 + (i % 2) * 0.05], moss: 0, tint: [1.4, 0.7, 0.35] });
  // velas
  const cands = [[-0.75, sy, -0.35, 0.18], [0.75, sy, -0.38, 0.14], [-1.35, 0.12, 0.45, 0.22], [1.3, 0.12, 0.5, 0.16], [-1.2, 0.12, 0.7, 0.1], [0.55, sy, 0.12, 0.09]];
  for (const [x, y, z, h] of cands) {
    k.cyl("wax", x, y, z, 0.03, 0.035, h, 8, { moss: 0, dirt: 0 });
    k.cyl("wax", x, y, z, 0.05, 0.06, 0.02, 8, { moss: 0, dirt: 0, tint: [0.9, 0.85, 0.75] });
  }
  k.dyn.push(flameMesh(k, cands.map(([x, y, z, h]) => [x, y + h + 0.005, z, 0.06, 0.13, 2])));
  k.light(0, sy + 0.5, 0.1, 0xffb060, 0.9, true);
  k.light(-1.3, 0.5, 0.6, 0xff9a50, 0.5, true);
  const g = k.build();
  g.userData.rewardPoint = { x: 0.1, y: +(sy + 0.27).toFixed(3), z: -0.2 };
  return g;
}

/**
 * Púlpito baixo de madeira (kendai) com um pergaminho enrolado; userData.rewardPoint no pergaminho.
 * @param {{seed?:number}} [o]
 */
export function scrollPedestal({ seed = 231 } = {}) {
  const k = new Kit("scrollPedestal", seed);
  k.moss = 0.05;
  for (const sx of [-1, 1]) k.beam("woodPolish", [sx * 0.32, 0.0, 0.15], [sx * 0.22, 0.62, -0.05], 0.06, 0.06, { dirt: 0 });
  for (const sx of [-1, 1]) k.beam("woodPolish", [sx * 0.32, 0.0, -0.25], [sx * 0.22, 0.62, -0.05], 0.06, 0.06, { dirt: 0 });
  k.box("woodPolish", 0, 0.03, -0.05, 0.8, 0.06, 0.55, { dirt: 0 });
  k.box("woodPolish", 0, 0.66, -0.02, 0.62, 0.035, 0.42, { r: [0.32, 0, 0], dirt: 0 });
  k.box("woodPolish", 0, 0.62, 0.17, 0.62, 0.05, 0.03, { r: [0.32, 0, 0], dirt: 0 });
  const y = 0.71;
  k.post("paper", [-0.24, y, 0.06], [0.24, y, 0.06], 0.045, 0.045, 10, { moss: 0, tint: [0.95, 0.9, 0.78] });
  for (const sx of [-1, 1]) k.post("lacquer", [sx * 0.24, y, 0.06], [sx * 0.29, y, 0.06], 0.02, 0.02, 6, { moss: 0 });
  k.post("clothRed", [-0.03, y, 0.06], [0.03, y, 0.06], 0.048, 0.048, 10, { moss: 0, uv: false });
  k.box("clothRed", -0.6, 0.04, 0.25, 0.5, 0.08, 0.5, { uv: false, moss: 0, tint: [0.5, 0.4, 0.45] });
  k.circle(0, -0.05, 0.42);
  const g = k.build();
  g.userData.rewardPoint = { x: 0, y: +(y + 0.05).toFixed(3), z: 0.06 };
  return g;
}

// =====================================================================================  13. santuário de descanso
/**
 * Santuário de descanso (checkpoint): base de pedra, hokora de madeira iluminada, incensário com
 * brasas e fumaça (update), par de lanternas acesas e um halo quente no chão para ser reconhecível.
 * userData.restPoint = onde o jogador se ajoelha.
 * @param {{seed?:number, moss?:number}} [o]
 */
export function restShrine({ seed = 241, moss = 0.35 } = {}) {
  const k = new Kit("restShrine", seed);
  k.moss = moss;
  k.box("stone", 0, 0.12, -0.3, 2.4, 0.26, 1.8, { jit: 0.03, jitF: 1.5, moss });
  k.box("stone", 0, 0.38, -0.5, 1.5, 0.28, 1.1, { jit: 0.02, moss });
  for (let i = 0; i < 6; i++) k.box("stone", k.r(-1.4, 1.4), 0.02, k.r(0.8, 1.9), k.r(0.35, 0.6), 0.08, k.r(0.3, 0.5), { r: [0, k.r(0, 3), 0], jit: 0.02, moss: 0.5 }); // pedras de caminho
  const y0 = 0.52;
  k.boxMM("woodDark", [-0.45, y0, -0.95], [0.45, y0 + 0.08, -0.15]);
  k.boxMM("woodNew", [-0.36, y0 + 0.08, -0.85], [0.36, y0 + 0.82, -0.3], { moss: 0.05, dirt: 0, tint: [0.85, 0.78, 0.7] });
  k.add("glow", new THREE.PlaneGeometry(0.5, 0.56), { p: [0, y0 + 0.42, -0.288], uv: false, moss: 0, dirt: 0 });
  k.add("lattice", new THREE.BoxGeometry(0.56, 0.6, 0.02), { p: [0, y0 + 0.42, -0.28], uv: false, moss: 0, dirt: 0 });
  for (const sx of [-1, 1]) k.box("woodDark", sx * 0.36, y0 + 0.45, -0.3, 0.07, 0.86, 0.07, { dirt: 0 });
  curvedRoof(k, { y0: y0 + 0.86, cz: -0.55, a: 0.62, b: 0.55, H: 0.36, vg: 0, p: 1.3, up: 0.06, thick: 0.06, top: "woodDark", under: "woodDark", edge: "woodDark", verge: "woodDark", gable: "woodNew", style: "board", ridgeH: 0.06, moss: moss * 0.8, nu: 6, nv: 5, gableInset: 0.15, seed, tileSize: 0.8 });
  shimenawa(k, [-0.42, y0 + 0.8, -0.22], [0.42, y0 + 0.8, -0.22], 0.03, 0.08, 3);
  // incensário de bronze sobre pedra
  k.box("stone", 0, 0.18, 0.55, 0.55, 0.36, 0.45, { jit: 0.02, moss: 0.3 });
  const iy = 0.36;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    k.beam("bronze", [Math.cos(a) * 0.14, iy, 0.55 + Math.sin(a) * 0.14], [Math.cos(a) * 0.1, iy + 0.1, 0.55 + Math.sin(a) * 0.1], 0.03, 0.03, { moss: 0 });
  }
  k.lathe("bronze", [[0.001, 0.08], [0.12, 0.08], [0.17, 0.14], [0.19, 0.24], [0.17, 0.26], [0.16, 0.25], [0.001, 0.2]], 14, { p: [0, iy, 0.55], moss: 0, dirt: 0 });
  k.add("ember", new THREE.CircleGeometry(0.155, 12).rotateX(-Math.PI / 2), { p: [0, iy + 0.215, 0.55], uv: 0.4, moss: 0, dirt: 0 });
  for (let i = 0; i < 3; i++) {
    const x = -0.05 + i * 0.05;
    k.beam("woodDark", [x, iy + 0.21, 0.55], [x + (i - 1) * 0.02, iy + 0.42, 0.55 + 0.02], 0.006, 0.006, { moss: 0, dirt: 0 });
    k.box("glow", x + (i - 1) * 0.02, iy + 0.425, 0.552, 0.012, 0.015, 0.012, { uv: false, moss: 0, dirt: 0 });
  }
  // lanternas acesas
  for (const sx of [-1, 1]) k.absorb(stoneLantern({ kind: "small", lit: true, moss, seed: seed + sx }), { p: [sx * 1.0, 0.25, 0.25], colliders: false });
  k.lights.length = 0;
  // halo quente no chão
  const halo = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24).rotateX(-Math.PI / 2), getMat("halo"));
  halo.geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Array(halo.geometry.attributes.position.count * 3).fill(0.45), 3));
  halo.position.y = 0.04;
  halo.renderOrder = 1;
  k.dyn.push(halo);
  // fumaça de incenso: partículas recicladas (quads cruzados, cor aditiva esmaece)
  const N = 7;
  const sp = new Float32Array(N * 12 * 3), sc = new Float32Array(N * 12 * 3), su = new Float32Array(N * 12 * 2);
  const quadUV = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
  for (let i = 0; i < N * 2; i++) su.set(quadUV, i * 12);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  sg.setAttribute("color", new THREE.BufferAttribute(sc, 3));
  sg.setAttribute("uv", new THREE.BufferAttribute(su, 2));
  const smokeM = getMat("smokeAdd");
  const smoke = new THREE.Mesh(sg, smokeM);
  smoke.frustumCulled = false;
  smoke.renderOrder = 4;
  k.dyn.push(smoke);
  const ox = 0, oy = iy + 0.45, oz = 0.55;
  k.updaters.push((t) => {
    for (let i = 0; i < N; i++) {
      const ph = (t * 0.22 + i / N) % 1;
      const y = oy + ph * 1.5, s = 0.06 + ph * 0.32;
      const x = ox + Math.sin(t * 0.7 + i * 1.7 + ph * 4) * 0.12 * ph, z = oz + Math.cos(t * 0.5 + i) * 0.08 * ph;
      const c = Math.sin(ph * Math.PI) * 0.28;
      const quads = [[[x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z]], [[x, y - s, z - s], [x, y - s, z + s], [x, y + s, z + s], [x, y + s, z - s]]];
      for (let q = 0; q < 2; q++) {
        const [A, B, C, D] = quads[q];
        const base = (i * 2 + q) * 18;
        [A, B, C, A, C, D].forEach((P, j) => { sp.set(P, base + j * 3); sc.set([c, c * 0.95, c * 0.9], base + j * 3); });
      }
    }
    sg.attributes.position.needsUpdate = true;
    sg.attributes.color.needsUpdate = true;
    halo.material.opacity = 0.5 + 0.06 * Math.sin(t * 1.7);
  });
  k.light(0, 1.1, 0.3, 0xffb25e, 1.4, true);
  k.solid(0, -0.35, 2.4, 1.8);
  k.circle(0, 0.55, 0.32);
  const g = k.build();
  g.userData.restPoint = { x: 0, y: 0, z: 1.4 };
  return g;
}
