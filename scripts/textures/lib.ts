/**
 * Biblioteca mínima de geração procedural de imagens (executada offline em Node).
 * Todas as funções trabalham com buffers Float32 normalizados (0..1) e suportam
 * desenho "tileável" (com wrap) para texturas que se repetem sem costura.
 */
import sharp from 'sharp';

export class RNG {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    // mulberry32
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  gauss(): number {
    return (this.next() + this.next() + this.next() + this.next() - 2) * 0.866;
  }
}

/** Ruído gradiente periódico (tileável) 2D. */
export class PeriodicNoise {
  private perm: Uint16Array;
  private gx: Float32Array;
  private gy: Float32Array;
  constructor(seed: number) {
    const rng = new RNG(seed);
    this.perm = new Uint16Array(512);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    this.gx = new Float32Array(256);
    this.gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const a = rng.next() * Math.PI * 2;
      this.gx[i] = Math.cos(a);
      this.gy[i] = Math.sin(a);
    }
  }
  /** Ruído em [-1,1] aprox. com período `period` (inteiro) em ambos os eixos. */
  noise(x: number, y: number, period: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const x0 = ((xi % period) + period) % period;
    const y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const h = (a: number, b: number) => this.perm[this.perm[a & 255] + (b & 255)];
    const d = (hh: number, dx: number, dy: number) => this.gx[hh] * dx + this.gy[hh] * dy;
    const n00 = d(h(x0, y0), xf, yf);
    const n10 = d(h(x1, y0), xf - 1, yf);
    const n01 = d(h(x0, y1), xf, yf - 1);
    const n11 = d(h(x1, y1), xf - 1, yf - 1);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    return 1.41 * ((n00 + u * (n10 - n00)) * (1 - v) + (n01 + u * (n11 - n01)) * v);
  }
  /** fBm tileável. u,v em [0,1). `freq` inteiro. */
  fbm(u: number, v: number, freq: number, octaves: number, gain = 0.5, lac = 2): number {
    let amp = 1;
    let sum = 0;
    let norm = 0;
    let f = freq;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.noise(u * f, v * f, Math.round(f));
      norm += amp;
      amp *= gain;
      f *= lac;
    }
    return sum / norm;
  }
  ridged(u: number, v: number, freq: number, octaves: number): number {
    let amp = 0.5;
    let sum = 0;
    let f = freq;
    for (let o = 0; o < octaves; o++) {
      const n = 1 - Math.abs(this.noise(u * f, v * f, Math.round(f)));
      sum += amp * n * n;
      amp *= 0.5;
      f *= 2;
    }
    return sum;
  }
}

/** Ruído celular (Worley) tileável: retorna [F1, F2, id]. */
export function worley(u: number, v: number, cells: number, seed: number): [number, number, number] {
  const x = u * cells;
  const y = v * cells;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i;
      const cy = yi + j;
      const wx = ((cx % cells) + cells) % cells;
      const wy = ((cy % cells) + cells) % cells;
      const hsh = hash2(wx, wy, seed);
      const px = cx + hsh[0];
      const py = cy + hsh[1];
      const dx = px - x;
      const dy = py - y;
      const dd = Math.sqrt(dx * dx + dy * dy);
      if (dd < f1) {
        f2 = f1;
        f1 = dd;
        id = hsh[2];
      } else if (dd < f2) f2 = dd;
    }
  }
  return [f1, f2, id];
}

export function hash2(x: number, y: number, seed: number): [number, number, number] {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const a = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  h = Math.imul(h + 0x9e3779b9, 1274126177);
  const b = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  h = Math.imul(h + 0x7f4a7c15, 668265263);
  const c = ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  return [a, b, c];
}

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export type RGB = [number, number, number];
export const hex = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const mix3 = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mul3 = (a: RGB, s: number): RGB => [a[0] * s, a[1] * s, a[2] * s];

/** Imagem com canais float. */
export class Img {
  readonly data: Float32Array;
  constructor(
    readonly w: number,
    readonly h: number,
    readonly ch = 4,
  ) {
    this.data = new Float32Array(w * h * ch);
  }
  idx(x: number, y: number) {
    return (y * this.w + x) * this.ch;
  }
  get(x: number, y: number, c: number) {
    return this.data[this.idx(x, y) + c];
  }
  set(x: number, y: number, c: number, v: number) {
    this.data[this.idx(x, y) + c] = v;
  }
  fill(vals: number[]) {
    for (let i = 0; i < this.w * this.h; i++) for (let c = 0; c < this.ch; c++) this.data[i * this.ch + c] = vals[c] ?? 0;
  }
  forEach(fn: (x: number, y: number, u: number, v: number, i: number) => void) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) fn(x, y, (x + 0.5) / this.w, (y + 0.5) / this.h, (y * this.w + x) * this.ch);
  }
  /** Amostragem bilinear com wrap. */
  sample(u: number, v: number, c: number): number {
    const x = u * this.w - 0.5;
    const y = v * this.h - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const W = this.w;
    const H = this.h;
    const g = (xx: number, yy: number) => this.get(((xx % W) + W) % W, ((yy % H) + H) % H, c);
    return lerp(lerp(g(x0, y0), g(x0 + 1, y0), fx), lerp(g(x0, y0 + 1), g(x0 + 1, y0 + 1), fx), fy);
  }
}

/**
 * Canvas de "pinceladas" com cobertura anti-aliased. Cada traço escreve cor (RGB),
 * altura (H) e alfa. Suporta wrap (tileável) ou clip.
 */
export class StrokeCanvas {
  readonly color: Img; // RGB + coverage
  readonly height: Img; // 1 canal
  constructor(
    readonly w: number,
    readonly h: number,
    readonly wrap: boolean,
  ) {
    this.color = new Img(w, h, 4);
    this.height = new Img(w, h, 1);
  }

  private plot(x: number, y: number, cov: number, col: RGB, hgt: number, heightMode: 'max' | 'over') {
    if (cov <= 0) return;
    if (this.wrap) {
      x = ((x % this.w) + this.w) % this.w;
      y = ((y % this.h) + this.h) % this.h;
    } else if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const d = this.color.data;
    const a = Math.min(1, cov);
    d[i] = d[i] * (1 - a) + col[0] * a;
    d[i + 1] = d[i + 1] * (1 - a) + col[1] * a;
    d[i + 2] = d[i + 2] * (1 - a) + col[2] * a;
    d[i + 3] = d[i + 3] + a * (1 - d[i + 3]);
    const hi = y * this.w + x;
    const hd = this.height.data;
    if (heightMode === 'max') hd[hi] = Math.max(hd[hi], hgt * a + hd[hi] * (1 - a));
    else hd[hi] = hd[hi] * (1 - a) + hgt * a;
  }

  /**
   * Segmento com espessura variável (w0->w1), cor e altura variáveis ao longo do traço.
   * `shade(t, across)` permite sombreamento (across em [-1,1] da borda à borda).
   */
  segment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w0: number,
    w1: number,
    col: RGB | ((t: number, across: number) => RGB),
    hgt: number | ((t: number, across: number) => number),
    opacity = 1,
    heightMode: 'max' | 'over' = 'max',
  ) {
    const minx = Math.floor(Math.min(x0, x1) - Math.max(w0, w1) - 1);
    const maxx = Math.ceil(Math.max(x0, x1) + Math.max(w0, w1) + 1);
    const miny = Math.floor(Math.min(y0, y1) - Math.max(w0, w1) - 1);
    const maxy = Math.ceil(Math.max(y0, y1) + Math.max(w0, w1) + 1);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy || 1e-6;
    const len = Math.sqrt(len2);
    const nx = -dy / len;
    const ny = dx / len;
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5 - x0;
        const py = y + 0.5 - y0;
        let t = (px * dx + py * dy) / len2;
        t = clamp(t);
        const cx = px - t * dx;
        const cy = py - t * dy;
        const dist = Math.sqrt(cx * cx + cy * cy);
        const hw = lerp(w0, w1, t) * 0.5;
        const cov = clamp(hw - dist + 0.5) * opacity;
        if (cov <= 0) continue;
        const across = clamp((cx * nx + cy * ny) / Math.max(hw, 0.3), -1, 1);
        const c = typeof col === 'function' ? col(t, across) : col;
        const hh = typeof hgt === 'function' ? hgt(t, across) : hgt;
        this.plot(x, y, cov, c, hh, heightMode);
      }
    }
  }

  /** Polilinha suave (por exemplo, lâmina de grama curva). */
  polyline(
    pts: [number, number][],
    w0: number,
    w1: number,
    col: (t: number, across: number) => RGB,
    hgt: (t: number, across: number) => number,
    opacity = 1,
  ) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const ta = i / n;
      const tb = (i + 1) / n;
      this.segment(
        pts[i][0],
        pts[i][1],
        pts[i + 1][0],
        pts[i + 1][1],
        lerp(w0, w1, ta),
        lerp(w0, w1, tb),
        (t, a) => col(lerp(ta, tb, t), a),
        (t, a) => hgt(lerp(ta, tb, t), a),
        opacity,
      );
    }
  }

  /** Elipse preenchida (folhas, pedrinhas). */
  ellipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    col: RGB | ((nx: number, ny: number) => RGB),
    hgt: (nx: number, ny: number) => number,
    opacity = 1,
    tipPointiness = 0,
    heightMode: 'max' | 'over' = 'max',
  ) {
    const r = Math.max(rx, ry) + 2;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const px = x + 0.5 - cx;
        const py = y + 0.5 - cy;
        const lx = (px * c + py * s) / rx;
        const ly = (-px * s + py * c) / ry;
        // folha pontiaguda: estreita a largura nas pontas
        const pinch = tipPointiness > 0 ? 1 - tipPointiness * lx * lx : 1;
        const d = Math.sqrt(lx * lx + (ly * ly) / Math.max(pinch * pinch, 0.05));
        const edge = (1 - d) * Math.min(rx, ry);
        const cov = clamp(edge + 0.5) * opacity;
        if (cov <= 0) continue;
        const cc = typeof col === 'function' ? col(lx, ly) : col;
        this.plot(x, y, cov, cc, hgt(lx, ly), heightMode);
      }
    }
  }
}

/** Gera normal map (tangent space, +Y para cima na imagem invertido para convenção OpenGL) a partir de altura. */
export function normalFromHeight(h: Img, strength: number, wrap = true): Img {
  const out = new Img(h.w, h.h, 3);
  const W = h.w;
  const H = h.h;
  const g = (x: number, y: number) => {
    if (wrap) return h.data[((((y % H) + H) % H) * W + (((x % W) + W) % W)) * h.ch];
    return h.data[(clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)) * h.ch];
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx =
        (g(x + 1, y - 1) + 2 * g(x + 1, y) + g(x + 1, y + 1) - g(x - 1, y - 1) - 2 * g(x - 1, y) - g(x - 1, y + 1)) / 8;
      const dy =
        (g(x - 1, y + 1) + 2 * g(x, y + 1) + g(x + 1, y + 1) - g(x - 1, y - 1) - 2 * g(x, y - 1) - g(x + 1, y - 1)) / 8;
      let nx = -dx * strength;
      let ny = dy * strength; // convenção OpenGL (verde para cima)
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const i = (y * W + x) * 3;
      out.data[i] = nx * 0.5 + 0.5;
      out.data[i + 1] = ny * 0.5 + 0.5;
      out.data[i + 2] = nz * 0.5 + 0.5;
    }
  }
  return out;
}

/** Desfoque box separável simples (wrap). */
export function blur(img: Img, radius: number, wrap = true): Img {
  const out = new Img(img.w, img.h, img.ch);
  const tmp = new Img(img.w, img.h, img.ch);
  const W = img.w;
  const H = img.h;
  const C = img.ch;
  const k = 2 * radius + 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < C; c++) {
        let s = 0;
        for (let i = -radius; i <= radius; i++) {
          const xx = wrap ? (((x + i) % W) + W) % W : clamp(x + i, 0, W - 1);
          s += img.data[(y * W + xx) * C + c];
        }
        tmp.data[(y * W + x) * C + c] = s / k;
      }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < C; c++) {
        let s = 0;
        for (let i = -radius; i <= radius; i++) {
          const yy = wrap ? (((y + i) % H) + H) % H : clamp(y + i, 0, H - 1);
          s += tmp.data[(yy * W + x) * C + c];
        }
        out.data[(y * W + x) * C + c] = s / k;
      }
  return out;
}

/**
 * Dilata cores RGB para pixels transparentes (evita halos escuros nas bordas de
 * texturas alpha-testadas quando mipmaps são gerados).
 */
export function dilateColor(img: Img, passes = 24) {
  const W = img.w;
  const H = img.h;
  const d = img.data;
  const filled = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) filled[i] = d[i * 4 + 3] > 0.02 ? 1 : 0;
  for (let p = 0; p < passes; p++) {
    const next = filled.slice();
    let changed = false;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (filled[i]) continue;
        let r = 0,
          g = 0,
          b = 0,
          n = 0;
        for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++) {
            const xx = x + k;
            const yy = y + j;
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
            const q = yy * W + xx;
            if (!filled[q]) continue;
            r += d[q * 4];
            g += d[q * 4 + 1];
            b += d[q * 4 + 2];
            n++;
          }
        if (n) {
          d[i * 4] = r / n;
          d[i * 4 + 1] = g / n;
          d[i * 4 + 2] = b / n;
          next[i] = 1;
          changed = true;
        }
      }
    filled.set(next);
    if (!changed) break;
  }
  // pixels ainda vazios: média global
  let r = 0,
    g = 0,
    b = 0,
    n = 0;
  for (let i = 0; i < W * H; i++)
    if (filled[i]) {
      r += d[i * 4];
      g += d[i * 4 + 1];
      b += d[i * 4 + 2];
      n++;
    }
  for (let i = 0; i < W * H; i++)
    if (!filled[i] && n) {
      d[i * 4] = r / n;
      d[i * 4 + 1] = g / n;
      d[i * 4 + 2] = b / n;
    }
}

/** Salva imagem; channels: lista de [img, canal] para R,G,B,A. */
export async function save(
  path: string,
  w: number,
  h: number,
  channels: [Img, number][],
  opts: { quality?: number; lossless?: boolean } = {},
) {
  const nch = channels.length;
  const buf = Buffer.alloc(w * h * nch);
  for (let i = 0; i < w * h; i++) {
    for (let c = 0; c < nch; c++) {
      const [img, ch] = channels[c];
      buf[i * nch + c] = Math.round(clamp(img.data[i * img.ch + ch]) * 255);
    }
  }
  let s = sharp(buf, { raw: { width: w, height: h, channels: nch as 3 | 4 } });
  if (path.endsWith('.png')) s = s.png({ compressionLevel: 9 });
  else
    s = s.webp({
      quality: opts.quality ?? 90,
      lossless: opts.lossless ?? false,
      alphaQuality: 100,
      effort: 5,
      exact: true,
      smartSubsample: true,
    });
  await s.toFile(path);
}
