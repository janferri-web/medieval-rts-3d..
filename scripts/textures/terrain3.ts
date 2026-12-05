/**
 * Camadas de terreno da Chapada (cerrado de altitude): capim verde-dourado, solo laterítico
 * avermelhado/ocre, quartzito em lajedos e paredões, areia quartzosa branca. Tileáveis, 512².
 * Referências: fotos do Jardim de Maytrea e do Morro da Baleia (Chapada dos Veadeiros).
 */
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
    const col = mul3(rng.pick(cols), rng.range(0.82, 1.12));
    const hh = rng.range(0.4, 0.6);
    sc.ellipse(x, y, r, r * rng.range(0.6, 0.95), rng.next() * Math.PI, (lx, ly) => mul3(col, 0.78 + 0.32 * (1 - (lx * 0.6 + ly * 0.8 + 1) * 0.5)), (lx, ly) => hh + 0.3 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)));
  }
}

/** lâminas de capim (vistas de cima, deitadas em várias direções) */
function blades(sc: StrokeCanvas, rng: RNG, n: PeriodicNoise, count: number, pick: (patch: number) => RGB, len: [number, number], width: [number, number], patchFreq = 5) {
  const S = sc.w;
  for (let b = 0; b < count; b++) {
    const x = rng.next() * S, y = rng.next() * S;
    const patch = n.fbm(x / S + 0.2, y / S + 0.6, patchFreq, 3) * 0.5 + 0.5;
    const col = mul3(pick(patch), rng.range(0.78, 1.12));
    const a = rng.next() * Math.PI * 2, L = rng.range(len[0], len[1]) * S;
    const bend = rng.gauss() * 0.7;
    const pts: [number, number][] = [];
    for (let q = 0; q <= 3; q++) {
      const t = q / 3, aa = a + bend * t * t;
      pts.push([x + Math.cos(aa) * L * t, y + Math.sin(aa) * L * t]);
    }
    const h0 = rng.range(0.32, 0.5);
    sc.polyline(pts, rng.range(width[0], width[1]) * k(S), 0.7 * k(S), (t, ac) => mul3(col, (0.62 + 0.45 * t) * (1 - 0.12 * ac * ac)), (t) => lerp(h0, h0 + 0.35, t));
  }
}

/** Capim do cerrado: cobertura densa verde com manchas douradas (meio da transição chuva→seca), solo avermelhado entre as touceiras. */
export function cerradoGrassLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 1);
  const sc = new StrokeCanvas(S, S, true);
  const soilA = hex('#7a5a3c'), soilB = hex('#8a6a44'), dark = hex('#4c4a2a');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 6, 4) * 0.5 + 0.5;
    const fine = n.noise(u * 240, v * 240, 240) * 0.5 + 0.5;
    // fundo: base escura das touceiras (verde-oliva) com terra avermelhada aparecendo
    const soil = smooth(0.58, 0.8, n.fbm(u + 0.4, v + 0.1, 8, 3) * 0.5 + 0.5);
    let c = mix3(dark, hex('#5e6232'), f);
    c = mix3(c, mix3(soilA, soilB, fine), soil * 0.8);
    return [mul3(c, 0.9 + 0.14 * fine), 0.12 + f * 0.08 + fine * 0.03];
  });
  pebbles(sc, rng, n, Math.round((S * S) / 5000), [hex('#8a5a3a'), hex('#a07048'), hex('#cfc6b0')], 1.6, 4);
  const greens: RGB[] = [hex('#6f7f3a'), hex('#7d8c42'), hex('#64773a'), hex('#879448'), hex('#5d6e34')];
  const golds: RGB[] = [hex('#bfa35e'), hex('#c9ae6a'), hex('#a98e50'), hex('#d3bc7e'), hex('#9e8a52')];
  blades(sc, rng, n, Math.round((S * S) / 6.5), (patch) => {
    const g = smooth(0.35, 0.7, patch);
    return rng.next() < 0.28 + g * 0.5 ? rng.pick(golds) : rng.pick(greens);
  }, [0.008, 0.024], [1.5, 2.5]);
  // hastes secas e espiguetas claras
  blades(sc, rng, n, Math.round((S * S) / 120), () => hex('#d8c48e'), [0.015, 0.03], [1.0, 1.4]);
  return finalize(sc, rough(S, (u, v) => 0.9 + n.fbm(u, v, 8, 2) * 0.05), 2.2);
}

/** Solo laterítico: terra vermelha/ocre compactada, concreções escuras, rachaduras finas, palha e folhas secas. */
export function lateriteLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 2);
  const sc = new StrokeCanvas(S, S, true);
  const r1 = hex('#87563a'), r2 = hex('#99674a'), r3 = hex('#6e4a34'), ocre = hex('#ab8a58'), pale = hex('#b49a78');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 5, 4) * 0.5 + 0.5;
    const fine = n.noise(u * 300, v * 300, 300) * 0.5 + 0.5;
    const oc = smooth(0.1, 0.55, n.fbm(u + 0.3, v, 3, 3));
    let c = mix3(r3, mix3(r1, r2, fine), 0.5 + 0.5 * f);
    c = mix3(c, ocre, oc * 0.45);
    c = mix3(c, pale, smooth(0.25, 0.6, n.fbm(u + 0.8, v + 0.4, 4, 3)) * 0.25);
    // rachaduras de ressecamento (poligonais, finas)
    const [f1, f2] = worley(u + n.fbm(u, v, 4, 3) * 0.03, v, 9, seed);
    const crack = (1 - smooth(0.0, 0.02, f2 - f1)) * smooth(0.1, 0.5, n.fbm(u + 0.2, v + 0.7, 3, 3));
    c = mul3(c, 1 - crack * 0.14);
    return [mul3(c, 0.93 + 0.12 * fine), 0.2 + f * 0.08 + fine * 0.04 - crack * 0.08];
  });
  // concreções lateríticas (pedrinhas ferruginosas) e alguns seixos de quartzo
  pebbles(sc, rng, n, Math.round((S * S) / 420), [hex('#5a3222'), hex('#6e3c26'), hex('#4a2a1c'), hex('#7a4a2e')], 1.6, 5);
  pebbles(sc, rng, n, Math.round((S * S) / 4000), [hex('#d6cfc0'), hex('#c4bba8')], 1.8, 4.5);
  // palha seca e folhas caídas
  blades(sc, rng, n, Math.round((S * S) / 260), () => (rng.next() < 0.6 ? hex('#b89a5e') : hex('#7c7a40')), [0.008, 0.02], [1.4, 2.2], 3);
  for (let i = 0; i < Math.round((S * S) / 9000); i++) {
    const x = rng.next() * S, y = rng.next() * S, a = rng.next() * Math.PI;
    const col = mul3(rng.pick([hex('#8a6a3a'), hex('#6e5430'), hex('#9a7c48')]), rng.range(0.8, 1.1));
    sc.ellipse(x, y, rng.range(5, 9) * k(S), rng.range(2.4, 4) * k(S), a, (lx) => mul3(col, 0.85 + 0.2 * (1 - Math.abs(lx))), () => 0.55, 1, 0.5);
  }
  return finalize(sc, rough(S, (u, v) => 0.9 + n.fbm(u, v, 8, 2) * 0.04), 2.0);
}

/**
 * Quartzito: rocha clara (creme, cinza-rosado), acamamento em faixas (que viram estratos
 * horizontais nos paredões com a projeção triplanar), juntas verticais, manchas escuras de
 * escorrimento e liquens.
 */
export function quartziteLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const sc = new StrokeCanvas(S, S, true);
  const q1 = hex('#958d80'), q2 = hex('#aaa294'), q3 = hex('#736c62'), pink = hex('#a48d80'), stain = hex('#34312d');
  base(sc, (u, v) => {
    const big = n.fbm(u, v, 3, 5, 0.55) * 0.5 + 0.5;
    const mid = n.fbm(u + 0.2, v + 0.4, 12, 4) * 0.5 + 0.5;
    // acamamento: faixas ao longo de u (estratos), espessura irregular
    const bedV = v * 5 + n.fbm(u, v, 2, 3) * 0.6 + n.fbm(u * 3, v, 6, 2) * 0.08;
    const bed = Math.abs(Math.sin(bedV * Math.PI));
    const bedEdge = (1 - smooth(0.0, 0.16, bed)) * smooth(-0.3, 0.3, n.fbm(u + 0.4, v, 3, 2));
    const layerTone = n.noise((((Math.floor(bedV) % 7) + 7) % 7) * 9.1, 0.5, 64) * 0.5 + 0.5;
    // juntas (fraturas) quase verticais entre os estratos
    const [f1, f2] = worley(u + n.fbm(u, v, 5, 3) * 0.04, v * 3, 5, seed);
    const joint = 1 - smooth(0.0, 0.03, f2 - f1);
    const grain = n.noise(u * 320, v * 320, 320) * 0.5 + 0.5;
    let c = mix3(q3, mix3(q1, q2, mid), 0.45 + 0.55 * big);
    c = mix3(c, pink, smooth(0.45, 0.8, layerTone) * 0.45);
    c = mul3(c, 0.9 + 0.16 * layerTone);
    c = mul3(c, 1 - bedEdge * 0.2 - joint * 0.1 * smooth(-0.2, 0.4, n.fbm(u, v + 0.3, 3, 2)));
    c = mix3(c, grain > 0.82 ? hex('#c9c1b2') : grain < 0.15 ? hex('#5e574e') : c, 0.18);
    // escorrimento escuro (faixas verticais de água) e liquens negros/laranjas
    const streak = smooth(0.55, 0.8, n.fbm(u * 8, v, 1, 3) * 0.5 + 0.5) * smooth(0.2, 0.6, n.fbm(u + 0.7, v, 2, 2) * 0.5 + 0.5);
    c = mix3(c, stain, streak * 0.4);
    // superfícies expostas escurecidas (liquens cinza-escuros, típicos do quartzito da Chapada)
    const lich = smooth(0.5, 0.72, n.fbm(u + 0.1, v + 0.9, 9, 3) * 0.5 + 0.5);
    c = mix3(c, hex('#3a3834'), lich * 0.34);
    const lichO = smooth(0.66, 0.78, n.fbm(u + 0.5, v + 0.3, 22, 3) * 0.5 + 0.5);
    c = mix3(c, hex('#9a7a4c'), lichO * 0.25);
    const h = big * 0.4 + mid * 0.2 + layerTone * 0.15 - bedEdge * 0.18 - joint * 0.2 + grain * 0.03;
    return [c, clamp(h + 0.32)];
  });
  return finalize(sc, rough(S, (u, v) => 0.74 + n.fbm(u, v, 8, 3) * 0.1), 1.8);
}

/** Areia quartzosa: branca/bege grossa, grânulos de quartzo, matéria orgânica escura e tufos esparsos. */
export function quartzSandLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 4);
  const sc = new StrokeCanvas(S, S, true);
  const s1 = hex('#cfc5ae'), s2 = hex('#ddd4c0'), s3 = hex('#b3a78e'), grey = hex('#8e877a');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 6, 4) * 0.5 + 0.5;
    const gr = n.noise(u * 400, v * 400, 400) * 0.5 + 0.5;
    const gr2 = n.noise(u * 160 + 3, v * 160, 160) * 0.5 + 0.5;
    let c = mix3(s3, mix3(s1, s2, gr), 0.55 + 0.45 * f);
    c = mix3(c, grey, smooth(0.3, 0.7, n.fbm(u + 0.5, v + 0.2, 4, 3)) * 0.3);
    c = mul3(c, 0.86 + 0.24 * gr2);
    return [c, 0.15 + gr * 0.08 + f * 0.08];
  });
  pebbles(sc, rng, n, Math.round((S * S) / 600), [hex('#eae4d6'), hex('#d8d0be'), hex('#bdb39e'), hex('#9a9284')], 1.6, 5);
  // detritos orgânicos escuros
  for (let i = 0; i < Math.round((S * S) / 1800); i++) {
    const x = rng.next() * S, y = rng.next() * S;
    sc.ellipse(x, y, rng.range(1, 2.4) * k(S), rng.range(0.8, 1.6) * k(S), rng.next() * 3, mul3(hex('#4a4232'), rng.range(0.7, 1.1)), () => 0.3);
  }
  // tufos esparsos de capim e cyperáceas
  blades(sc, rng, n, Math.round((S * S) / 90), (p) => (p > 0.55 ? hex('#a99a5c') : hex('#6e7a3e')), [0.008, 0.02], [1.4, 2.2], 4);
  return finalize(sc, rough(S, (u, v) => 0.88 + n.fbm(u, v, 8, 2) * 0.05), 1.6);
}
