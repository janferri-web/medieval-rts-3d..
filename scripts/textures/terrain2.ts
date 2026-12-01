/** Camadas de terreno da etapa 4 (puna, bofedal, caminho, neve, terra cultivada). Tileáveis. */
import { PeriodicNoise, RNG, StrokeCanvas, RGB, hex, mix3, mul3, smooth, lerp, Img, blur, clamp, worley } from './lib';
import type { Layer } from './terrain';

function finalize(sc: StrokeCanvas, rough: Img, aoStrength: number): Layer {
  const S = sc.w;
  const h = sc.height;
  const bl = blur(h, 5);
  const ao = new Img(S, S, 1);
  for (let i = 0; i < S * S; i++) ao.data[i] = clamp(1 - Math.max(0, bl.data[i] - h.data[i]) * aoStrength, 0.25, 1);
  const albedo = new Img(S, S, 3);
  for (let i = 0; i < S * S; i++) {
    const k = lerp(1, ao.data[i], 0.55);
    albedo.data[i * 3] = sc.color.data[i * 4] * k;
    albedo.data[i * 3 + 1] = sc.color.data[i * 4 + 1] * k;
    albedo.data[i * 3 + 2] = sc.color.data[i * 4 + 2] * k;
  }
  return { albedo, height: h, rough, ao };
}
function base(sc: StrokeCanvas, fn: (u: number, v: number) => [RGB, number]) {
  const S = sc.w;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [c, hh] = fn((x + 0.5) / S, (y + 0.5) / S);
      const i = (y * S + x) * 4;
      sc.color.data[i] = c[0];
      sc.color.data[i + 1] = c[1];
      sc.color.data[i + 2] = c[2];
      sc.color.data[i + 3] = 1;
      sc.height.data[y * S + x] = hh;
    }
}
function rough(S: number, fn: (u: number, v: number) => number) {
  const r = new Img(S, S, 1);
  r.forEach((_x, _y, u, v, i) => (r.data[i] = fn(u, v)));
  return r;
}
const k = (S: number) => S / 1024;

function pebbles(sc: StrokeCanvas, rng: RNG, n: PeriodicNoise, count: number, cols: RGB[], rmin: number, rmax: number, clumpScale = 6) {
  const S = sc.w;
  for (let i = 0; i < count; i++) {
    const x = rng.next() * S, y = rng.next() * S;
    const cl = n.fbm(x / S, y / S, clumpScale, 2) * 0.5 + 0.5;
    if (rng.next() > cl * 1.5) continue;
    const r = rng.range(rmin, rmax) * k(S);
    const col = mul3(rng.pick(cols), rng.range(0.8, 1.15));
    const hh = rng.range(0.4, 0.6);
    sc.ellipse(x, y, r, r * rng.range(0.6, 0.95), rng.next() * Math.PI, (lx, ly) => mul3(col, 0.78 + 0.32 * (1 - (lx * 0.6 + ly * 0.8 + 1) * 0.5)), (lx, ly) => hh + 0.3 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)));
  }
}

/** Puna: solo cinza-acastanhado exposto, cascalho, capim baixo seco e rosetas verdes esparsas (foto de referência do ichu). */
export function punaLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 1);
  const sc = new StrokeCanvas(S, S, true);
  const soilA = hex('#7d7160'), soilB = hex('#8e8270'), soilC = hex('#6a5f50'), ochre = hex('#9a8358');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 6, 4) * 0.5 + 0.5;
    const fine = n.noise(u * 240, v * 240, 240) * 0.5 + 0.5;
    const oc = smooth(0.1, 0.5, n.fbm(u + 0.3, v, 4, 3));
    let c = mix3(soilC, mix3(soilA, soilB, fine), 0.55 + 0.45 * f);
    c = mix3(c, ochre, oc * 0.35);
    return [mul3(c, 0.92 + 0.14 * fine), 0.12 + f * 0.1 + fine * 0.04];
  });
  pebbles(sc, rng, n, Math.round((S * S) / 700), [hex('#8a8478'), hex('#6f6a62'), hex('#a09684'), hex('#7a6a58'), hex('#5f5850')], 2, 6);
  // capim baixo seco (dourado/ocre) em manchas e algumas lâminas verdes
  const dry: RGB[] = [hex('#b59a5e'), hex('#c2a868'), hex('#a88c52'), hex('#9d8a5a'), hex('#c9b27a')];
  const green: RGB[] = [hex('#7c8a48'), hex('#6e7d40'), hex('#8a9550')];
  const blades = Math.round((S * S) / 9);
  for (let b = 0; b < blades; b++) {
    const x = rng.next() * S, y = rng.next() * S;
    const patch = smooth(-0.35, 0.3, n.fbm(x / S + 0.2, y / S + 0.6, 5, 3));
    if (rng.next() > 0.25 + patch * 0.72) continue;
    const col = mul3(rng.next() < 0.3 ? rng.pick(green) : rng.pick(dry), rng.range(0.78, 1.12));
    const a = rng.next() * Math.PI * 2, len = rng.range(0.008, 0.022) * S;
    const bend = rng.gauss() * 0.7;
    const pts: [number, number][] = [];
    for (let q = 0; q <= 3; q++) {
      const t = q / 3, aa = a + bend * t * t;
      pts.push([x + Math.cos(aa) * len * t, y + Math.sin(aa) * len * t]);
    }
    const h0 = rng.range(0.3, 0.5);
    sc.polyline(pts, rng.range(1.6, 2.6) * k(S), 0.7 * k(S), (t, ac) => mul3(col, (0.65 + 0.45 * t) * (1 - 0.12 * ac * ac)), (t) => lerp(h0, h0 + 0.35, t));
  }
  // rosetas verdes (plantas de almofada pequenas)
  const ros = Math.round((S * S) / 9000);
  for (let r = 0; r < ros; r++) {
    const x = rng.next() * S, y = rng.next() * S;
    const col = mul3(hex('#5f7536'), rng.range(0.8, 1.15));
    const rr = rng.range(5, 11) * k(S);
    for (let q = 0; q < 7; q++) {
      const a = (q / 7) * Math.PI * 2 + rng.next();
      sc.ellipse(x + Math.cos(a) * rr * 0.5, y + Math.sin(a) * rr * 0.5, rr * 0.55, rr * 0.22, a, (lx) => mul3(col, 0.75 + 0.3 * (1 - Math.abs(lx))), () => 0.55, 1, 0.6);
    }
  }
  return finalize(sc, rough(S, (u, v) => 0.9 + n.fbm(u, v, 8, 2) * 0.05), 2.2);
}

/** Bofedal: almofadas densas de plantas minúsculas (verde intenso), musgo, crostas brancas e algas avermelhadas. */
export function bofedalLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 3);
  const sc = new StrokeCanvas(S, S, true);
  const g1 = hex('#5a6e30'), g2 = hex('#748838'), g3 = hex('#3f5226'), yel = hex('#9a9c50');
  base(sc, (u, v) => {
    // almofadas arredondadas (montículos por ruído em duas escalas, sem contornos de células)
    const m1 = n.fbm(u + n.fbm(u, v, 6, 3) * 0.05, v, 16, 3) * 0.5 + 0.5;
    const m2 = n.fbm(u + 0.37, v + 0.21, 40, 2) * 0.5 + 0.5;
    const cushion = smooth(0.3, 0.75, m1) * 0.65 + smooth(0.35, 0.7, m2) * 0.35;
    const lump = n.fbm(u, v, 22, 3) * 0.5 + 0.5;
    const big = n.fbm(u, v, 3, 3) * 0.5 + 0.5;
    const hgt = cushion * 0.7 + lump * 0.3;
    let c = mix3(g3, mix3(g1, g2, lump), smooth(0.15, 0.75, hgt));
    c = mix3(c, yel, smooth(0.25, 0.6, n.fbm(u + 0.7, v + 0.2, 5, 3)) * 0.35);
    // crostas minerais esbranquiçadas em manchas (foto do bofedal com rebanho)
    const crust = smooth(0.3, 0.5, n.fbm(u + 0.1, v + 0.9, 5, 4) + (n.noise(u * 90, v * 90, 90) * 0.15)) * smooth(0.8, 0.35, hgt);
    c = mix3(c, hex('#d6d4c6'), crust * 0.75);
    // algas avermelhadas nas depressões úmidas
    const red = smooth(0.3, 0.05, hgt) * smooth(0.05, 0.35, n.fbm(u + 0.4, v + 0.4, 6, 3));
    c = mix3(c, hex('#74402e'), red * 0.5);
    return [mul3(c, 0.88 + big * 0.18), 0.12 + hgt * 0.6];
  });
  // grânulos das rosetas (textura "almofadada" fina)
  const gr = Math.round((S * S) / 40);
  for (let i = 0; i < gr; i++) {
    const x = rng.next() * S, y = rng.next() * S;
    const col = mul3(rng.pick([g1, g2, hex('#7a9a3c'), hex('#5c7a2e')]), rng.range(0.8, 1.2));
    const r = rng.range(1.2, 2.6) * k(S);
    sc.ellipse(x, y, r, r, 0, (lx, ly) => mul3(col, 0.7 + 0.4 * (1 - (lx * 0.5 + ly * 0.7 + 1) * 0.5)), (lx, ly) => 0.5 + 0.12 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)));
  }
  return finalize(sc, rough(S, (u, v) => 0.8 + n.fbm(u, v, 8, 2) * 0.08), 2.8);
}

/** Caminho de terra compactada: trilhas de passagem, pedrinhas, raízes e tufos nas bordas. */
export function pathLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 5);
  const sc = new StrokeCanvas(S, S, true);
  const e1 = hex('#756350'), e2 = hex('#86725a'), e3 = hex('#5f5040');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 5, 4) * 0.5 + 0.5;
    const fine = n.noise(u * 300, v * 300, 300) * 0.5 + 0.5;
    // sulcos suaves de passagem (direção v)
    const rut = Math.pow(Math.abs(Math.sin((u + n.fbm(u, v, 3, 3) * 0.05) * Math.PI * 4)), 6) * smooth(0.1, 0.5, n.fbm(u, v + 0.3, 2, 2));
    let c = mix3(e3, mix3(e1, e2, fine), 0.6 + 0.4 * f);
    c = mul3(c, 1 - rut * 0.12);
    // trechos mais claros e secos (pó)
    c = mix3(c, hex('#a48d6a'), smooth(0.2, 0.55, n.fbm(u + 0.6, v, 4, 3)) * 0.35);
    return [mul3(c, 0.93 + 0.12 * fine), 0.2 + f * 0.08 + fine * 0.03 - rut * 0.08];
  });
  pebbles(sc, rng, n, Math.round((S * S) / 380), [hex('#8a8172'), hex('#76705f'), hex('#9b907c'), hex('#6c6252')], 2, 7);
  // raízes expostas
  const roots = Math.round((S * S) / 60000);
  for (let r = 0; r < roots; r++) {
    let x = rng.next() * S, y = rng.next() * S, a = rng.next() * Math.PI * 2;
    const w = rng.range(4, 8) * k(S);
    const col = mul3(hex('#4e3a28'), rng.range(0.8, 1.2));
    for (let q = 0; q < 9; q++) {
      const nx = x + Math.cos(a) * 18 * k(S), ny = y + Math.sin(a) * 18 * k(S);
      sc.segment(x, y, nx, ny, w * (1 - q / 11), w * (1 - (q + 1) / 11), (_t, ac) => mul3(col, 1.15 - 0.45 * ac * ac), (_t, ac) => 0.62 + 0.15 * (1 - ac * ac));
      x = nx;
      y = ny;
      a += rng.gauss() * 0.35;
    }
  }
  // tufos de grama pisoteados
  const tufts = Math.round((S * S) / 700);
  for (let t = 0; t < tufts; t++) {
    const x = rng.next() * S, y = rng.next() * S;
    if (rng.next() > smooth(0.15, 0.5, n.fbm(x / S, y / S + 0.5, 4, 2))) continue;
    const col = mul3(rng.pick([hex('#6d7a3a'), hex('#8a8448'), hex('#5a6a32')]), rng.range(0.8, 1.1));
    for (let q = 0; q < 6; q++) {
      const a = rng.next() * Math.PI * 2, l = rng.range(6, 14) * k(S);
      sc.segment(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 2 * k(S), 0.8 * k(S), (tt) => mul3(col, 0.7 + 0.4 * tt), (tt) => 0.4 + tt * 0.2);
    }
  }
  return finalize(sc, rough(S, (u, v) => 0.88 + n.fbm(u, v, 8, 2) * 0.05), 2.0);
}

/** Neve dos picos: branco azulado, ondulações do vento e rochas aflorando. */
export function snowLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const sc = new StrokeCanvas(S, S, true);
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 4, 4) * 0.5 + 0.5;
    const ripple = (Math.sin((u * 11 + v * 3 + n.fbm(u, v, 3, 4) * 2.4) * Math.PI * 2) * 0.5 + 0.5) * smooth(-0.1, 0.4, n.fbm(u + 0.2, v, 2, 2)) * 0.5;
    const rock = smooth(0.42, 0.5, n.fbm(u + 0.3, v + 0.7, 5, 4));
    let c = mix3(hex('#cfd6de'), hex('#f2f4f6'), 0.5 + 0.5 * f);
    c = mul3(c, 0.96 + ripple * 0.04);
    c = mix3(c, mix3(hex('#4d4a46'), hex('#6e6a64'), f), rock);
    return [c, 0.4 + f * 0.25 + ripple * 0.04 + rock * 0.15];
  });
  return finalize(sc, rough(S, (u, v) => 0.6 + n.fbm(u, v, 6, 2) * 0.1), 1.2);
}

/**
 * Terra lavrada: solo escuro, fofo e úmido (referência: lavouras do Tropico 5). Manchas amplas de
 * umidade, torrões de vários tamanhos com sombra própria, grumos finos, poucas pedrinhas e restos
 * vegetais. Os sulcos/leiras são gerados no sombreador pela orientação do campo.
 */
export function tilledLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 7);
  const sc = new StrokeCanvas(S, S, true);
  const wetC = hex('#271e17'), d1 = hex('#3a2d22'), d2 = hex('#4a3a2b'), dry = hex('#5e4c3b');
  const moist = (u: number, v: number) => smooth(-0.15, 0.35, n.fbm(u + 0.31, v, 3, 3));
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 8, 4) * 0.5 + 0.5;
    const fine = n.noise(u * 300, v * 300, 300) * 0.5 + 0.5;
    const grit = n.noise(u * 90 + 5, v * 90, 90) * 0.5 + 0.5;
    let c = mix3(d1, d2, smooth(0.25, 0.8, f * 0.7 + fine * 0.3));
    c = mix3(c, dry, smooth(0.62, 0.9, grit) * 0.35);
    c = mix3(c, wetC, moist(u, v) * 0.55);
    return [c, 0.22 + f * 0.14 + fine * 0.06 + grit * 0.04];
  });
  // torrões: muitos pequenos, alguns grandes; topo mais seco/claro, base sombreada
  const clods = Math.round((S * S) / 70);
  for (let i = 0; i < clods; i++) {
    const x = rng.next() * S, y = rng.next() * S;
    const big = rng.next() < 0.12;
    const r = (big ? rng.range(6, 12) : rng.range(1.8, 5)) * k(S);
    const m = moist(x / S, y / S);
    const col = mix3(mul3(rng.pick([d1, d2, dry, hex('#54432f')]), rng.range(0.82, 1.12)), wetC, m * 0.45);
    sc.ellipse(x, y, r, r * rng.range(0.55, 0.95), rng.next() * 3, (lx, ly) => mul3(col, 0.62 + 0.55 * (1 - (lx * 0.6 + ly * 0.8 + 1) * 0.5)), (lx, ly) => 0.42 + (big ? 0.4 : 0.28) * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)));
  }
  pebbles(sc, rng, n, Math.round((S * S) / 14000), [hex('#77706a'), hex('#5f5953')], 1.6, 3.6);
  // restos vegetais esparsos (palha escurecida)
  const straw = Math.round((S * S) / 16000);
  for (let i = 0; i < straw; i++) {
    const x = rng.next() * S, y = rng.next() * S, a = rng.next() * Math.PI;
    const l = rng.range(8, 20) * k(S);
    sc.segment(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 1.3 * k(S), 1 * k(S), mul3(hex('#857049'), rng.range(0.6, 0.95)), 0.55);
  }
  return finalize(sc, rough(S, (u, v) => 0.9 - moist(u, v) * 0.18 + n.fbm(u, v, 8, 2) * 0.04), 2.8);
}
