/**
 * Camadas de terreno das Areias do Norte (inspiradas no Jalapão): areia laranja das dunas com
 * marcas onduladas do vento, areia clara de praia de rio, terra escura e úmida de vereda (turfa
 * com ciperáceas) e arenito ocre com acamamento horizontal. Tileáveis, 512².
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

function grains(sc: StrokeCanvas, rng: RNG, count: number, cols: RGB[], rmin: number, rmax: number, h = 0.5) {
  const S = sc.w;
  for (let i = 0; i < count; i++) {
    const x = rng.next() * S, y = rng.next() * S;
    const r = rng.range(rmin, rmax) * k(S);
    const col = mul3(rng.pick(cols), rng.range(0.85, 1.1));
    sc.ellipse(x, y, r, r * rng.range(0.6, 0.95), rng.next() * Math.PI, (lx, ly) => mul3(col, 0.82 + 0.25 * (1 - (lx * 0.6 + ly * 0.8 + 1) * 0.5)), (lx, ly) => h + 0.2 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)));
  }
}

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

/**
 * Areia das dunas: laranja-cobre fina, marcas onduladas do vento (ripples assimétricas, levemente
 * sinuosas, que se bifurcam), grãos escuros de minerais pesados nas cavas das ondulações.
 */
export function duneSandLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 1);
  const sc = new StrokeCanvas(S, S, true);
  const a1 = hex('#c47a44'), a2 = hex('#d48c52'), a3 = hex('#b06a3c'), pale = hex('#dca070'), heavy = hex('#6e4430');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 4, 4) * 0.5 + 0.5;
    const fine = n.noise(u * 380, v * 380, 380) * 0.5 + 0.5;
    // ondulações: ~11 cristas por repetição (≈ 0,4 m na escala do jogo), eixo deformado por ruído
    const warp = n.fbm(u, v, 3, 3) * 0.55 + n.fbm(u + 0.3, v + 0.8, 7, 2) * 0.12;
    const ph = (v * 11 + warp * 3) % 1;
    const p = ph < 0 ? ph + 1 : ph;
    // perfil assimétrico: subida longa (barlavento), descida curta
    const rip = p < 0.72 ? p / 0.72 : 1 - (p - 0.72) / 0.28;
    const ripS = smooth(0, 1, rip);
    // terminações e bifurcações: a amplitude some em manchas
    const amp = smooth(-0.25, 0.35, n.fbm(u + 0.6, v + 0.2, 5, 3));
    let c = mix3(a3, mix3(a1, a2, fine), 0.5 + 0.5 * f);
    c = mix3(c, pale, smooth(0.55, 0.85, n.fbm(u + 0.1, v + 0.5, 3, 3) * 0.5 + 0.5) * 0.35);
    // cavas com minerais pesados escuros, cristas mais claras
    const trough = (1 - smooth(0.05, 0.35, rip)) * amp;
    c = mix3(c, heavy, trough * 0.18);
    c = mul3(c, 0.92 + 0.1 * ripS * amp + 0.06 * fine);
    return [c, 0.3 + ripS * 0.22 * amp + f * 0.08 + fine * 0.02];
  });
  grains(sc, rng, Math.round((S * S) / 900), [hex('#e8b888'), hex('#a05a34'), hex('#5a3a2a')], 0.6, 1.3);
  return finalize(sc, rough(S, (u, v) => 0.86 + n.fbm(u, v, 8, 2) * 0.05), 1.6);
}

/** Areia de praia de rio: clara (creme), lavada, com marcas suaves de corrente, seixos e detritos. */
export function beachSandLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 2);
  const sc = new StrokeCanvas(S, S, true);
  const s1 = hex('#d8c7a4'), s2 = hex('#e6d8b8'), s3 = hex('#bfa984'), ochre = hex('#cfa676');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 5, 4) * 0.5 + 0.5;
    const gr = n.noise(u * 420, v * 420, 420) * 0.5 + 0.5;
    const warp = n.fbm(u + 0.2, v, 2, 3) * 0.8;
    const cur = Math.sin((u * 7 + warp) * Math.PI * 2) * 0.5 + 0.5;
    let c = mix3(s3, mix3(s1, s2, gr), 0.55 + 0.45 * f);
    c = mix3(c, ochre, smooth(0.4, 0.8, n.fbm(u + 0.5, v + 0.3, 3, 3) * 0.5 + 0.5) * 0.3);
    c = mul3(c, 0.9 + 0.08 * cur + 0.08 * gr);
    return [c, 0.25 + cur * 0.06 + f * 0.08 + gr * 0.03];
  });
  grains(sc, rng, Math.round((S * S) / 700), [hex('#f0e6d0'), hex('#a8957a'), hex('#8a7058'), hex('#c8b090')], 1.4, 4.5, 0.45);
  // gravetos e folhas de buriti levados pela água
  blades(sc, rng, n, Math.round((S * S) / 6000), () => (rng.next() < 0.5 ? hex('#9a8a68') : hex('#7e705a')), [0.01, 0.022], [1.0, 1.4], 3);
  return finalize(sc, rough(S, (u, v) => 0.84 + n.fbm(u, v, 8, 2) * 0.05), 1.5);
}

/** Terra de vereda: turfa escura e encharcada, manchas de musgo, ciperáceas e brilho úmido (baixa rugosidade). */
export function peatLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed + 3);
  const sc = new StrokeCanvas(S, S, true);
  const p1 = hex('#433b2c'), p2 = hex('#544834'), p3 = hex('#352f24'), moss = hex('#5a6232'), rust = hex('#6e4a2e');
  base(sc, (u, v) => {
    const f = n.fbm(u, v, 5, 4) * 0.5 + 0.5;
    const fine = n.noise(u * 300, v * 300, 300) * 0.5 + 0.5;
    let c = mix3(p3, mix3(p1, p2, fine), 0.5 + 0.5 * f);
    c = mix3(c, moss, smooth(0.52, 0.8, n.fbm(u + 0.4, v + 0.2, 6, 3) * 0.5 + 0.5) * 0.45);
    // poças rasas refletem (escuras, lisas)
    c = mul3(c, 1 - smooth(0.62, 0.8, n.fbm(u + 0.2, v + 0.9, 3, 3) * 0.5 + 0.5) * 0.25);
    // óxido de ferro (água ferruginosa típica das veredas)
    c = mix3(c, rust, smooth(0.6, 0.85, n.fbm(u + 0.9, v + 0.6, 4, 3) * 0.5 + 0.5) * 0.4);
    return [c, 0.2 + f * 0.1 + fine * 0.04];
  });
  blades(sc, rng, n, Math.round((S * S) / 60), (p) => (p > 0.62 ? hex('#56602c') : p > 0.4 ? hex('#454c26') : hex('#6e6238')), [0.01, 0.026], [1.2, 2.0], 5);
  return finalize(sc, rough(S, (u, v) => 0.5 + n.fbm(u, v, 6, 2) * 0.12), 2.0);
}

/**
 * Arenito ocre: estratos horizontais de espessura irregular (alternando creme, ocre, laranja e
 * vermelho-ferrugem), estratificação cruzada fina dentro dos estratos, juntas verticais e
 * escorrimentos escuros. Nas encostas (projeção triplanar) as faixas ficam horizontais.
 */
export function sandstoneLayer(S: number, seed: number): Layer {
  const n = new PeriodicNoise(seed);
  const sc = new StrokeCanvas(S, S, true);
  const tones: RGB[] = [hex('#b48a62'), hex('#c49c72'), hex('#a87856'), hex('#9c6a4c'), hex('#bc9670'), hex('#94664a'), hex('#c8a882')];
  const stain = hex('#3e2a20');
  base(sc, (u, v) => {
    const big = n.fbm(u, v, 3, 5, 0.55) * 0.5 + 0.5;
    const bedV = v * 6 + n.fbm(u, v, 2, 3) * 0.35 + n.fbm(u * 2, v, 5, 2) * 0.05;
    const bi = ((Math.floor(bedV) % 7) + 7) % 7;
    const fr = bedV - Math.floor(bedV);
    const t0 = tones[bi], t1 = tones[(bi + 1) % 7];
    // estratos com contraste suave (de longe as faixas não podem parecer listras pintadas)
    let c = mix3(mix3(t0, t1, smooth(0.85, 1, fr)), hex('#b08660'), 0.55);
    // estratificação cruzada: lâminas finas inclinadas dentro de cada estrato
    const cross = Math.abs(Math.sin((v * 60 + u * 14 * (bi % 2 ? 1 : -1) + n.fbm(u, v, 4, 2) * 2) * Math.PI));
    c = mul3(c, 0.95 + 0.07 * cross);
    const bedEdge = 1 - smooth(0.0, 0.07, Math.min(fr, 1 - fr));
    // estratos mais resistentes ressaltam; os friáveis recuam (relevo da normal)
    const hard = n.noise(bi * 7.3, 0.4, 64) * 0.5 + 0.5;
    // juntas quase verticais, esparsas (células altas) e só em parte dos estratos
    const [f1, f2] = worley(u * 1.6 + n.fbm(u, v, 5, 3) * 0.03, v * 0.5, 3, seed);
    const joint = (1 - smooth(0.0, 0.018, f2 - f1)) * smooth(0.0, 0.35, n.fbm(u + 0.3, v + 0.6, 3, 2)) * 0.7;
    const grain = n.noise(u * 340, v * 340, 340) * 0.5 + 0.5;
    c = mul3(c, 1 - bedEdge * 0.12 - joint * 0.14);
    c = mul3(c, 0.9 + 0.14 * grain);
    const streak = smooth(0.58, 0.82, n.fbm(u * 9, v * 0.6, 1, 3) * 0.5 + 0.5) * smooth(0.2, 0.6, n.fbm(u + 0.7, v, 2, 2) * 0.5 + 0.5);
    c = mix3(c, stain, streak * 0.32);
    c = mul3(c, 0.86 + 0.22 * big);
    const h = big * 0.3 + hard * 0.25 - bedEdge * 0.2 - joint * 0.22 + cross * 0.03 + grain * 0.03;
    return [c, clamp(h + 0.35)];
  });
  return finalize(sc, rough(S, (u, v) => 0.82 + n.fbm(u, v, 8, 3) * 0.08), 1.8);
}
