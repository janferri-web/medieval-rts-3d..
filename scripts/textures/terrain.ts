/** Geradores das camadas de material do terreno (tileáveis). */
import { Img, PeriodicNoise, RNG, StrokeCanvas, RGB, hex, mix3, mul3, clamp, smooth, lerp, worley, blur } from './lib';

export interface Layer {
  albedo: Img; // RGB
  height: Img; // 1 canal
  rough: Img; // 1 canal
  ao: Img; // 1 canal
}

function finalize(sc: StrokeCanvas, rough: Img, aoStrength: number): Layer {
  const S = sc.w;
  const h = sc.height;
  const bl = blur(h, 6);
  const ao = new Img(S, S, 1);
  for (let i = 0; i < S * S; i++) ao.data[i] = clamp(1 - Math.max(0, bl.data[i] - h.data[i]) * aoStrength, 0.25, 1);
  const albedo = new Img(S, S, 3);
  for (let i = 0; i < S * S; i++) {
    const a = ao.data[i];
    // AO leve já embutido no albedo (ajuda a ler detalhes sob luz difusa)
    const k = lerp(1, a, 0.55);
    albedo.data[i * 3] = sc.color.data[i * 4] * k;
    albedo.data[i * 3 + 1] = sc.color.data[i * 4 + 1] * k;
    albedo.data[i * 3 + 2] = sc.color.data[i * 4 + 2] * k;
  }
  return { albedo, height: h, rough, ao };
}

function baseFill(sc: StrokeCanvas, fn: (u: number, v: number) => [RGB, number]) {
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

function constRough(S: number, fn: (u: number, v: number) => number): Img {
  const r = new Img(S, S, 1);
  r.forEach((_x, _y, u, v, i) => (r.data[i] = fn(u, v)));
  return r;
}

/** Gramado de verão: lâminas vistas de cima sobre solo escuro. */
export function grassLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 1);
  const sc = new StrokeCanvas(S, S, true);
  const soil = hex('#3d3423');
  const soil2 = hex('#4a4128');
  baseFill(sc, (u, v) => {
    const f = n.fbm(u, v, 16, 5) * 0.5 + 0.5;
    return [mix3(soil, soil2, f), 0.05 + f * 0.1];
  });
  const greens: RGB[] = [hex('#4e6830'), hex('#587234'), hex('#607a38'), hex('#6a823f'), hex('#4c6334'), hex('#738a45')];
  const dry: RGB[] = [hex('#8d8a52'), hex('#9a8f58'), hex('#7d7c46')];
  const count = Math.round((S * S) / 14);
  for (let b = 0; b < count; b++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const u = x / S;
    const v = y / S;
    const patch = n.fbm(u, v, 4, 3) * 0.5 + 0.5;
    const dryness = smooth(0.55, 0.85, n.fbm(u + 0.3, v + 0.7, 6, 3) * 0.5 + 0.5);
    const isDry = rng.next() < 0.06 + dryness * 0.35;
    let col = isDry ? rng.pick(dry) : rng.pick(greens);
    col = mul3(col, 0.82 + patch * 0.3 + rng.gauss() * 0.06);
    const ang = rng.next() * Math.PI * 2;
    const len = rng.range(0.012, 0.03) * S;
    const bend = rng.gauss() * 0.6;
    const pts: [number, number][] = [];
    const segs = 4;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const a = ang + bend * t * t;
      pts.push([x + Math.cos(a) * len * t, y + Math.sin(a) * len * t]);
    }
    const hBase = rng.range(0.25, 0.5);
    const hTop = hBase + rng.range(0.3, 0.5);
    sc.polyline(
      pts,
      rng.range(2.0, 3.2) * (S / 1024),
      0.8 * (S / 1024),
      (t, a) => mul3(col, (0.62 + 0.5 * t) * (1 - 0.12 * a * a)),
      (t) => lerp(hBase, hTop, t),
    );
  }
  // pequenas folhas de trevo / ervas rasteiras
  const clover = Math.round((S * S) / 3500);
  for (let c = 0; c < clover; c++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const col = mul3(hex('#55762f'), rng.range(0.8, 1.15));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + rng.next();
      const r = 5 * (S / 1024);
      sc.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r, r * 0.8, a, col, (lx, ly) => 0.6 + 0.2 * (1 - lx * lx - ly * ly));
    }
  }
  const rough = constRough(S, (u, v) => 0.82 + n.fbm(u, v, 8, 2) * 0.08);
  return finalize(sc, rough, 2.2);
}

/** Solo de floresta boreal: agulhas, folhas, musgo, terra e gravetos. */
export function forestFloorLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 7);
  const sc = new StrokeCanvas(S, S, true);
  const dirtA = hex('#3a3024');
  const dirtB = hex('#4a3e2e');
  const mossA = hex('#4a5a2c');
  const mossB = hex('#5f6e35');
  const mossMask = (u: number, v: number) => smooth(0.05, 0.3, n.fbm(u + 0.5, v + 0.1, 4, 4));
  baseFill(sc, (u, v) => {
    const f = n.fbm(u, v, 12, 5) * 0.5 + 0.5;
    const m = mossMask(u, v);
    const fine = n.fbm(u, v, 128, 2) * 0.5 + 0.5;
    const moss = mix3(mossA, mossB, fine);
    return [mix3(mix3(dirtA, dirtB, f), moss, m), 0.1 + f * 0.12 + m * (0.2 + fine * 0.15)];
  });
  // musgo granulado (pequenos tufos)
  const tufts = Math.round((S * S) / 60);
  for (let i = 0; i < tufts; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const m = mossMask(x / S, y / S);
    if (rng.next() > m) continue;
    const col = mul3(rng.pick([mossA, mossB, hex('#7d8c3c')]), rng.range(0.85, 1.2));
    const r = rng.range(1.5, 3.2) * (S / 1024);
    sc.ellipse(x, y, r, r, 0, col, (lx, ly) => 0.35 + 0.15 * (1 - lx * lx - ly * ly));
  }
  // agulhas de abeto caídas
  const needleCols: RGB[] = [hex('#6b5843'), hex('#77624a'), hex('#5e4d3a'), hex('#847055'), hex('#544637'), hex('#7a6c52')];
  const needles = Math.round((S * S) / 22);
  for (let i = 0; i < needles; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const m = mossMask(x / S, y / S);
    if (rng.next() < m * 0.85) continue;
    const a = rng.next() * Math.PI * 2;
    const l = rng.range(7, 14) * (S / 1024);
    const col = mul3(rng.pick(needleCols), rng.range(0.75, 1.1));
    const hh = rng.range(0.3, 0.55);
    sc.segment(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 1.5 * (S / 1024), 1.1 * (S / 1024), (_t, ac) => mul3(col, 1 - 0.2 * ac * ac), hh);
  }
  // folhas de bétula caídas
  const leafCols: RGB[] = [hex('#7d6e3e'), hex('#8a7642'), hex('#6a5c34'), hex('#74683f'), hex('#8f7c48')];
  const leaves = Math.round((S * S) / 1800);
  for (let i = 0; i < leaves; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const a = rng.next() * Math.PI * 2;
    const r = rng.range(8, 13) * (S / 1024);
    const col = mul3(rng.pick(leafCols), rng.range(0.7, 1.05));
    const hh = rng.range(0.5, 0.7);
    sc.ellipse(
      x,
      y,
      r,
      r * 0.62,
      a,
      (lx, ly) => mul3(col, 0.85 + 0.15 * (1 - Math.abs(ly)) - (Math.abs(ly) < 0.08 ? 0.15 : 0)),
      (lx, ly) => hh + 0.06 * (1 - lx * lx),
      1,
      0.45,
    );
  }
  // gravetos
  const twigs = Math.round((S * S) / 9000);
  for (let i = 0; i < twigs; i++) {
    let x = rng.next() * S;
    let y = rng.next() * S;
    let a = rng.next() * Math.PI * 2;
    const len = rng.range(40, 110) * (S / 1024);
    const w = rng.range(2.5, 5) * (S / 1024);
    const col = mul3(hex('#4f3f30'), rng.range(0.8, 1.2));
    const segs = 5;
    for (let k = 0; k < segs; k++) {
      const nx = x + Math.cos(a) * (len / segs);
      const ny = y + Math.sin(a) * (len / segs);
      sc.segment(x, y, nx, ny, w, w * 0.9, (_t, ac) => mul3(col, 1.1 - 0.4 * ac * ac), (_t, ac) => 0.75 + 0.1 * (1 - ac * ac));
      x = nx;
      y = ny;
      a += rng.gauss() * 0.3;
    }
  }
  // pinhas pequenas
  const cones = Math.round((S * S) / 40000);
  for (let i = 0; i < cones; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const a = rng.next() * Math.PI;
    const col = hex('#5a3d24');
    sc.ellipse(x, y, 14 * (S / 1024), 7 * (S / 1024), a, (lx, ly) => mul3(col, 0.7 + 0.5 * Math.abs(Math.sin(lx * 14 + ly * 3))), (lx, ly) => 0.8 + 0.15 * (1 - lx * lx - ly * ly));
  }
  const rough = constRough(S, (u, v) => 0.86 - mossMask(u, v) * 0.06 + n.fbm(u, v, 16, 2) * 0.05);
  return finalize(sc, rough, 2.6);
}

/** Granito cinzento com fissuras e líquens. */
export function rockLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 3);
  const sc = new StrokeCanvas(S, S, true);
  const g1 = hex('#7b7870');
  const g2 = hex('#96928a');
  const g3 = hex('#5e5b55');
  const lichen = hex('#a3a68a');
  const lichenOr = hex('#a48a52');
  baseFill(sc, (u, v) => {
    const big = n.fbm(u, v, 4, 6, 0.55) * 0.5 + 0.5;
    const mid = n.fbm(u + 0.2, v + 0.4, 16, 4) * 0.5 + 0.5;
    const wu = u + n.fbm(u, v, 3, 4) * 0.08;
    const wv = v + n.fbm(u + 0.5, v + 0.5, 3, 4) * 0.08;
    const [f1, f2] = worley(wu, wv, 4, seed);
    const crack = smooth(0.0, 0.035, f2 - f1 + n.fbm(u, v, 24, 3) * 0.02);
    const rid = n.ridged(u + 0.3, v + 0.1, 5, 5);
    const crack2 = 1 - smooth(0.78, 0.9, rid) * 0.45;
    const grain = n.noise(u * 300, v * 300, 300) * 0.5 + 0.5;
    let c = mix3(g3, mix3(g1, g2, mid), big);
    c = mix3(c, grain > 0.75 ? hex('#cfcac0') : grain < 0.2 ? hex('#3c3a37') : c, 0.25);
    const lm = smooth(0.15, 0.4, n.fbm(u + 0.7, v, 8, 4)) * (0.6 + 0.4 * big);
    c = mix3(c, lichen, lm * 0.6);
    const lo = smooth(0.35, 0.5, n.fbm(u + 0.1, v + 0.9, 20, 3));
    c = mix3(c, lichenOr, lo * 0.35);
    const crMask = smooth(-0.05, 0.25, n.fbm(u + 0.9, v + 0.2, 3, 3));
    const cr = lerp(1, 0.35 + 0.65 * crack, crMask) * crack2;
    c = mul3(c, 0.55 + 0.45 * cr);
    const h = big * 0.55 + mid * 0.25 + grain * 0.04 + lm * 0.03 - (1 - cr) * 0.25;
    return [c, clamp(h + 0.3)];
  });
  void rng;
  const rough = constRough(S, (u, v) => 0.78 + n.fbm(u, v, 8, 3) * 0.1);
  return finalize(sc, rough, 1.6);
}

/** Areia grossa e cascalho de margem de lago glacial. */
export function sandLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 9);
  const sc = new StrokeCanvas(S, S, true);
  const s1 = hex('#857a64');
  const s2 = hex('#978b73');
  const s3 = hex('#6c6354');
  baseFill(sc, (u, v) => {
    const f = n.fbm(u, v, 8, 4) * 0.5 + 0.5;
    const gr = n.noise(u * 400, v * 400, 400) * 0.5 + 0.5;
    const gr2 = n.noise(u * 170 + 3, v * 170, 170) * 0.5 + 0.5;
    let c = mix3(s3, mix3(s1, s2, gr), 0.6 + 0.4 * f);
    c = mul3(c, 0.88 + 0.24 * gr2);
    return [c, 0.15 + gr * 0.08 + f * 0.1];
  });
  const pebbleCols: RGB[] = [hex('#7f7a70'), hex('#8f887b'), hex('#6e6a62'), hex('#a39a88'), hex('#86735c'), hex('#77716a')];
  const count = Math.round((S * S) / 500);
  for (let i = 0; i < count; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const clump = n.fbm(x / S, y / S, 6, 2) * 0.5 + 0.5;
    if (rng.next() > clump * 1.4) continue;
    const r = rng.range(2.5, 8) * (S / 1024) * (rng.next() < 0.08 ? 1.7 : 1);
    const col = mul3(rng.pick(pebbleCols), rng.range(0.85, 1.15));
    const hh = rng.range(0.45, 0.65);
    sc.ellipse(
      x,
      y,
      r,
      r * rng.range(0.6, 0.95),
      rng.next() * Math.PI,
      (lx, ly) => mul3(col, 0.8 + 0.3 * (1 - (lx * 0.6 + ly * 0.8 + 1) * 0.5)),
      (lx, ly) => hh + 0.3 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)),
    );
  }
  const rough = constRough(S, (u, v) => 0.88 + n.fbm(u, v, 8, 2) * 0.05);
  return finalize(sc, rough, 2.4);
}

/** Terra úmida/lamacenta da margem. */
export function mudLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 5);
  const sc = new StrokeCanvas(S, S, true);
  const m1 = hex('#3b3225');
  const m2 = hex('#4e4331');
  const m3 = hex('#2c261d');
  const wetMask = (u: number, v: number) => smooth(0.0, 0.25, n.fbm(u + 0.4, v + 0.4, 5, 4));
  baseFill(sc, (u, v) => {
    const f = n.fbm(u, v, 10, 5) * 0.5 + 0.5;
    const wet = wetMask(u, v);
    const fine = n.noise(u * 220, v * 220, 220) * 0.5 + 0.5;
    let c = mix3(m1, m2, f);
    c = mix3(c, m3, wet * 0.7);
    c = mul3(c, 0.92 + 0.12 * fine);
    return [c, 0.3 + f * 0.25 - wet * 0.2 + fine * 0.03];
  });
  // detritos de vegetação (talos de junco secos)
  const stalks = Math.round((S * S) / 2500);
  for (let i = 0; i < stalks; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const a = rng.next() * Math.PI * 2;
    const l = rng.range(15, 45) * (S / 1024);
    const col = mul3(hex('#6e6040'), rng.range(0.7, 1.1));
    sc.segment(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 2.2 * (S / 1024), 1.4 * (S / 1024), col, 0.5);
  }
  const pebbles = Math.round((S * S) / 5000);
  for (let i = 0; i < pebbles; i++) {
    const x = rng.next() * S;
    const y = rng.next() * S;
    const r = rng.range(3, 8) * (S / 1024);
    const col = mul3(hex('#5d5850'), rng.range(0.8, 1.2));
    sc.ellipse(x, y, r, r * 0.8, rng.next() * 3, col, (lx, ly) => 0.55 + 0.25 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)));
  }
  const rough = constRough(S, (u, v) => lerp(0.75, 0.32, wetMask(u, v)) + n.fbm(u, v, 24, 2) * 0.05);
  return finalize(sc, rough, 2.0);
}
