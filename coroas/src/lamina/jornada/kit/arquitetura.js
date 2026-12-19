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
    const strand = tnoise(u * 1, v, 64, 2) * 0.6 + tnoise(u, v * 0.25, 128, 9) * 0.4;
    const clump = tfbm(u, v, 4, 3, 21);
    const layer = ((v * 6) % 1) ** 3;
    const h = strand * 0.7 + clump * 0.3 - layer * 0.3;
    const base = 0.34 + (strand - 0.5) * 0.22 + (clump - 0.5) * 0.12 - layer * 0.12;
    const grey = sstep(0.45, 0.7, clump);
    const r = lerp(base * 1.18, base * 0.95, grey), g = lerp(base * 1.0, base * 0.95, grey), b = lerp(base * 0.68, base * 0.85, grey);
    return [r, g, b, h];
  }, { normal: 5 });

// reboco de cal manchado
const texPlaster = () =>
  pixTex("plaster", 256, 256, (u, v) => {
    const n = tfbm(u, v, 4, 5, 31);
    const s = tfbm(u * 0.5, v, 8, 3, 41);
    const crack = sstep(0.49, 0.5, tnoise(u, v, 24, 51)) * sstep(0.51, 0.5, tnoise(u, v, 24, 51));
    const g = 0.76 + (n - 0.5) * 0.12 - sstep(0.55, 0.8, s) * 0.12 - crack * 0.25;
    return [g * 1.02, g * 0.98, g * 0.9, n * 0.4 - crack];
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
    const chip = sstep(0.62, 0.66, tfbm(u, v, 8, 4, 101));
    const streak = tfbm(u * 0.15, v, 16, 3, 111);
    const grain = tnoise(u, v * 0.1, 64, 121);
    let r = 0.6 + (n - 0.5) * 0.15, g = 0.2 + (n - 0.5) * 0.05, b = 0.13;
    r -= streak * 0.12; g -= streak * 0.03;
    const w = 0.36 + grain * 0.1;
    return [lerp(r, w * 1.05, chip), lerp(g, w, chip), lerp(b, w * 0.9, chip), -chip * 0.5 + grain * 0.1];
  }, { normal: 2 });

// muro de pedra seca (nozura-zumi): pedras irregulares (Voronoi periódico), juntas escuras
const texDrystone = () =>
  pixTex("drystone", 256, 256, (u, v) => {
    const N = 7;
    let d1 = 9, d2 = 9, id = 0;
    const gx = Math.floor(u * N), gy = Math.floor(v * N * 1.3);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = gx + i, cy = gy + j;
        const wx = ((cx % N) + N) % N, wy = ((cy % Math.round(N * 1.3)) + Math.round(N * 1.3)) % Math.round(N * 1.3);
        const px = (cx + 0.15 + ihash(wx, wy, 1) * 0.7) / N;
        const py = (cy + 0.15 + ihash(wx, wy, 2) * 0.7) / (N * 1.3);
        const d = Math.hypot((u - px) * 1.0, (v - py) * 1.25);
        if (d < d1) { d2 = d1; d1 = d; id = wx * 31 + wy; } else if (d < d2) d2 = d;
      }
    const edge = (d2 - d1) * N;
    const joint = sstep(0.05, 0.16, edge);
    const n = tfbm(u, v, 8, 4, 131);
    const tone = 0.45 + ihash(id, 3, 3) * 0.18 + (n - 0.5) * 0.2;
    const g = tone * (0.25 + 0.75 * joint);
    const moss = sstep(0.55, 0.75, tfbm(u, v, 4, 3, 141)) * (1 - joint * 0.6);
    return [lerp(g, 0.3, moss * 0.6), lerp(g * 0.98, 0.36, moss * 0.6), lerp(g * 0.92, 0.2, moss * 0.6), Math.sqrt(joint) * 0.8 + n * 0.25];
  }, { normal: 5 });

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
    const y = 1 - v;
    const wdt = 0.42 * Math.pow(1 - y, 0.6) * (0.6 + 0.4 * Math.sin(y * 3.1));
    const d = Math.abs(u - 0.5) / Math.max(wdt, 0.001);
    const core = clamp(1 - d) * clamp(1 - y * 1.05);
    const a = Math.pow(core, 1.2);
    return [1, 0.55 + core * 0.35, 0.18 + core * 0.4, 0, a];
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
  wood: { tile: 2.2, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0xc4b8a8, roughness: 0.9, sat: 0.4 }) },
  woodDark: { tile: 2.2, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0x7c7068, roughness: 0.85, sat: 0.45 }) },
  woodPolish: { tile: 3.0, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0xa08068, roughness: 0.38, sat: 0.8 }) },
  woodNew: { tile: 2.2, f: () => std({ map: fileTex("castle_wood_albedo"), normalMap: fileTex("castle_wood_normal", false), color: 0xd8c8b0, roughness: 0.8, sat: 0.65 }) },
  bark: { tile: 1.2, f: () => std({ map: fileTex("bark_albedo"), normalMap: fileTex("bark_normal", false), color: 0x9a9088, roughness: 0.95, sat: 0.6 }) },
  vermilion: { tile: 1.6, f: () => { const t = texVermilion(); return std({ map: t.map, normalMap: t.normalMap, roughness: 0.75 }); } },
  lacquer: { tile: 2, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x2c2826, roughness: 0.6, sat: 0.2 }) },
  stone: { tile: 2.4, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0xcfcac0, roughness: 0.95, sat: 0.5 }) },
  stoneDark: { tile: 2.4, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x8e8a82, roughness: 0.95, sat: 0.5 }) },
  cutStone: { tile: 2.6, f: () => std({ map: fileTex("castle_stone_albedo"), color: 0xa8a49c, roughness: 0.92, sat: 0.35 }) },
  drystone: { tile: 4.5, f: () => { const t = texDrystone(); return std({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.95 }); } },
  tile: { tile: 1.25, f: () => { const t = texTile(); return std({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.62, metalness: 0.05 }); } },
  tileEdge: { tile: 1.25, f: () => { const t = texTileEdge(); return std({ map: t.map, normalMap: t.normalMap, roughness: 0.6 }); } },
  ridge: { tile: 1.6, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x4a4b4e, roughness: 0.65, sat: 0.2 }) },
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
  ember: { tile: 1, cast: false, f: () => std({ map: fileTex("terrain_rock_albedo"), color: 0x1a1210, emissive: 0xff5a1a, emissiveIntensity: 1.2, roughness: 1 }) },
  fire: { tile: 0, cast: false, f: () => fx(texFlame().map, 0xffc080) },
  smoke: { tile: 0, cast: false, f: () => { const m = fx(texSoft().map, 0x9a948a); m.blending = THREE.NormalBlending; m.opacity = 0.35; return m; } },
  halo: { tile: 0, cast: false, f: () => { const m = fx(texSoft().map, 0xffb060); m.opacity = 0.55; return m; } },
};

function std(o) {
  const { sat, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...rest });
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
    gableInset = 0.35, noRidge = false, sagAmt = 0.05,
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
    } else {
      // cumeeira principal com onigawara nas pontas
      ridgeSeg([[-xg - 0.1, yR, 0], [xg + 0.1, yR, 0]], 0.42, ridgeH * 1.25);
      for (const sx of [-1, 1]) {
        kit.box("ridge", cx + sx * (xg + 0.05), yR + ridgeH * 0.85, cz, 0.24, ridgeH * 1.6, 0.56, { dirt: 0, moss: moss * 0.5 });
        kit.beam("ridge", [cx + sx * (xg - 0.05), yR + ridgeH * 1.5, cz], [cx + sx * (xg + 0.35), yR + ridgeH * 1.9, cz], 0.12, 0.12, { dirt: 0 });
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
          pts[pts.length - 1] = [ext[0] + sx * 0.12, ext[1] + 0.1, ext[2] + sz * 0.12];
          ridgeSeg(pts, 0.3, ridgeH * 0.8);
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
      const g = sphere(0.19, 0.24, 0.06, 8, 6);
      g.rotateX(-0.75 - ring * 0.25);
      g.rotateY(Math.PI / 2 - a);
      k.add(st, S(g), { p: P(Math.cos(a) * rr, 0.56 + ring * 0.12, Math.sin(a) * rr), tint });
    }
  const y0 = 0.74;
  // pernas cruzadas e joelhos
  k.add(st, S(sphere(0.62, 0.2, 0.42, 16, 10)), { p: P(0, y0 + 0.14, 0.08), tint });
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
