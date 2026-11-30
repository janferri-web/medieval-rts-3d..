/** Texturas do castelo: cantaria, ardósia, tábuas e reboco (tileáveis). */
import { Img, PeriodicNoise, RNG, hex, mix3, mul3, clamp, smooth, RGB } from './lib';

export interface Mat {
  albedo: Img;
  height: Img;
  rough: Img;
}

function newMat(S: number): Mat {
  return { albedo: new Img(S, S, 3), height: new Img(S, S, 1), rough: new Img(S, S, 1) };
}

/** Cantaria de pedra em fiadas (tile = 2,4 m; 8 fiadas). */
export function ashlar(S: number, seed: number): Mat {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed);
  const m = newMat(S);
  const rows = 8;
  const rowH = S / rows;
  // por fiada: deslocamento e larguras dos blocos (somam S, com wrap)
  const palette: RGB[] = [hex('#a09888'), hex('#968f80'), hex('#a59b88'), hex('#8f897d'), hex('#a8a08e'), hex('#9a8f7d'), hex('#938d82')];
  const rowsDef: { off: number; cum: number[]; tint: RGB[]; hh: number[] }[] = [];
  for (let r = 0; r < rows; r++) {
    const cum = [0];
    const tint: RGB[] = [];
    const hh: number[] = [];
    while (cum[cum.length - 1] < S) {
      let w = S * rng.range(0.12, 0.26);
      if (cum[cum.length - 1] + w > S - S * 0.07) w = S - cum[cum.length - 1];
      cum.push(cum[cum.length - 1] + w);
      tint.push(mul3(rng.pick(palette), rng.range(0.93, 1.05)));
      hh.push(rng.range(0.8, 1));
    }
    rowsDef.push({ off: rng.next() * S, cum, tint, hh });
  }
  const mortarW = S * 0.007;
  m.albedo.forEach((px, py, u, v, i) => {
    const r = Math.floor(py / rowH);
    const fy = (py - r * rowH) / rowH;
    const rd = rowsDef[r];
    const x = (px - rd.off + S * 2) % S;
    let k = 0;
    while (k < rd.cum.length - 2 && x >= rd.cum[k + 1]) k++;
    const dx = Math.min(x - rd.cum[k], rd.cum[k + 1] - x);
    const dy = Math.min(fy * rowH, (1 - fy) * rowH);
    const edge = Math.min(dx, dy);
    const chip = n.fbm(u * 3, v * 3, 24, 3) * mortarW * 1.4;
    const inner = smooth(mortarW * 0.5, mortarW * 1.8, edge + chip);
    const grain = n.fbm(u, v, 64, 4) * 0.5 + 0.5;
    const large = n.fbm(u + 0.3, v + 0.6, 6, 4) * 0.5 + 0.5;
    const streak = n.fbm(u * 0.3, v * 2.5, 8, 3) * 0.5 + 0.5;
    let c = mul3(rd.tint[k], 0.84 + 0.24 * grain);
    c = mix3(c, mul3(c, 0.78), smooth(0.55, 0.8, streak) * 0.45);
    c = mix3(c, hex('#8d9070'), smooth(0.62, 0.75, large) * 0.22 * (1 - grain * 0.5));
    // borda do bloco levemente escurecida (sujeira acumulada)
    c = mul3(c, 0.86 + 0.14 * smooth(mortarW * 1.5, mortarW * 6, edge));
    const mortar: RGB = mul3(hex('#827c72'), 0.88 + 0.2 * grain);
    const col = mix3(mortar, c, inner);
    m.albedo.data[i] = col[0];
    m.albedo.data[i + 1] = col[1];
    m.albedo.data[i + 2] = col[2];
    const hi = py * S + px;
    const bulge = Math.sin(Math.min(1, edge / (rowH * 0.45)) * Math.PI * 0.5);
    m.height.data[hi] = inner * (0.5 + 0.35 * bulge * rd.hh[k] + 0.1 * grain);
    m.rough.data[hi] = 0.84 + 0.12 * (1 - inner);
  });
  return m;
}

/** Ardósia em escamas sobrepostas (tile = 2 m). */
export function slate(S: number, seed: number): Mat {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 1);
  const m = newMat(S);
  const rows = 14;
  const rowH = S / rows;
  const cols = 10;
  const colW = S / cols;
  const tints: number[] = [];
  for (let i = 0; i < rows * cols; i++) tints.push(rng.range(0.78, 1.12));
  const base: RGB = hex('#5a5f66');
  m.albedo.forEach((px, py, u, v, i) => {
    const r = Math.floor(py / rowH);
    const off = (r % 2) * colW * 0.5;
    const c = Math.floor(((px + off) % S) / colW);
    const fx = (((px + off) % S) - c * colW) / colW;
    const fy = (py - r * rowH) / rowH;
    const t = tints[(r * cols + c) % tints.length];
    // canto inferior arredondado
    const round = Math.max(0, Math.hypot(Math.max(0, Math.abs(fx - 0.5) - 0.35), Math.max(0, fy - 0.8)) - 0.0);
    const gap = smooth(0.0, 0.04, Math.min(fx, 1 - fx)) * (round > 0.12 ? 0.2 : 1);
    const grain = n.fbm(u, v, 48, 3) * 0.5 + 0.5;
    const lichen = smooth(0.62, 0.78, n.fbm(u + 0.2, v, 10, 4) * 0.5 + 0.5);
    let col = mul3(base, t * (0.82 + 0.25 * grain));
    col = mix3(col, hex('#8a8a62'), lichen * 0.35);
    col = mul3(col, 0.55 + 0.45 * gap * (0.6 + 0.4 * fy));
    m.albedo.data[i] = col[0];
    m.albedo.data[i + 1] = col[1];
    m.albedo.data[i + 2] = col[2];
    const hi = py * S + px;
    m.height.data[hi] = gap * (0.3 + 0.6 * fy) + grain * 0.05;
    m.rough.data[hi] = 0.7 + 0.15 * grain;
  });
  return m;
}

/** Tábuas de madeira verticais (tile = 2 m). */
export function planks(S: number, seed: number): Mat {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 2);
  const m = newMat(S);
  const cols = 10;
  const colW = S / cols;
  const tints = Array.from({ length: cols }, () => rng.range(0.8, 1.12));
  const base: RGB = hex('#6e5438');
  m.albedo.forEach((px, py, u, v, i) => {
    const c = Math.floor(px / colW);
    const fx = (px - c * colW) / colW;
    const grain = n.noise(u * 6 + c * 3.1, v * 90, 90) * 0.5 + 0.5;
    const knots = smooth(0.82, 0.9, n.fbm(u * 2 + c, v * 4, 8, 3) * 0.5 + 0.5);
    let col = mul3(base, tints[c] * (0.8 + 0.35 * grain));
    col = mix3(col, mul3(col, 0.55), knots);
    const gap = smooth(0, 0.05, Math.min(fx, 1 - fx));
    col = mul3(col, 0.45 + 0.55 * gap);
    // cravos
    const nailY = (v * 2) % 1;
    if (Math.abs(fx - 0.5) < 0.06 && (Math.abs(nailY - 0.15) < 0.012 || Math.abs(nailY - 0.85) < 0.012)) col = hex('#2a2826');
    m.albedo.data[i] = col[0];
    m.albedo.data[i + 1] = col[1];
    m.albedo.data[i + 2] = col[2];
    const hi = py * S + px;
    m.height.data[hi] = gap * (0.6 + 0.15 * grain);
    m.rough.data[hi] = 0.8;
  });
  return m;
}

/** Reboco de cal com manchas (tile = 2 m). */
export function plaster(S: number, seed: number): Mat {
  const n = new PeriodicNoise(seed);
  const m = newMat(S);
  m.albedo.forEach((px, py, u, v, i) => {
    const f = n.fbm(u, v, 8, 5) * 0.5 + 0.5;
    const fine = n.fbm(u, v, 96, 2) * 0.5 + 0.5;
    const stain = smooth(0.55, 0.8, n.fbm(u * 0.5, v * 3, 4, 4) * 0.5 + 0.5);
    let col = mul3(hex('#d6cfbd'), 0.9 + 0.12 * f + 0.05 * fine);
    col = mix3(col, hex('#a89e88'), stain * 0.35);
    m.albedo.data[i] = col[0];
    m.albedo.data[i + 1] = col[1];
    m.albedo.data[i + 2] = col[2];
    m.height.data[py * S + px] = 0.5 + 0.1 * f + 0.05 * fine;
    m.rough.data[py * S + px] = 0.92;
  });
  void clamp;
  return m;
}
