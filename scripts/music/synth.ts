/**
 * Síntese offline dos instrumentos da trilha (sem amostras: tudo calculado aqui, determinístico).
 * Osciladores por tabela de onda com limite de harmônicos por registro (sem serrilhado), cordas
 * dedilhadas (cítara/guzheng, alaúde/pipa, harpa) por mistura de espectro brilhante → escuro,
 * vozes contínuas com portamento e vibrato (flauta dizi, flauta xiao, erhu), naipe de cordas,
 * violoncelo/baixo, sinos, tambores (taiko), bloco de madeira, gongo e prato em crescendo.
 * Reverberação Freeverb estéreo; mistura com panorâmica de potência constante.
 */
export const SR = 44100;

// ------------------------------------------------------------------ aleatório determinístico
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next() {
    // mulberry32
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number) {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(a: readonly T[]): T {
    return a[Math.floor(this.next() * a.length)];
  }
  /** escolha ponderada: pares [valor, peso] */
  weighted<T>(a: readonly (readonly [T, number])[]): T {
    let tot = 0;
    for (const [, w] of a) tot += w;
    let r = this.next() * tot;
    for (const [v, w] of a) if ((r -= w) <= 0) return v;
    return a[a.length - 1][0];
  }
}

export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ------------------------------------------------------------------ tabelas de onda
const TS = 2048;
type TableSet = { n: number; t: Float32Array }[];
/** conjunto de tabelas (harmônicos 1..N) para vários limites de banda */
function tableSet(amp: (n: number) => number, phase: (n: number) => number = () => 0): TableSet {
  const out: TableSet = [];
  for (const N of [96, 48, 24, 12, 6, 3, 1]) {
    const t = new Float32Array(TS + 1);
    for (let n = 1; n <= N; n++) {
      const a = amp(n);
      if (Math.abs(a) < 1e-5) continue;
      const ph = phase(n);
      for (let i = 0; i <= TS; i++) t[i] += a * Math.sin((2 * Math.PI * n * i) / TS + ph);
    }
    let pk = 0;
    for (let i = 0; i < TS; i++) pk = Math.max(pk, Math.abs(t[i]));
    for (let i = 0; i <= TS; i++) t[i] /= pk || 1;
    out.push({ n: N, t });
  }
  return out;
}
function pickTable(ts: TableSet, f: number) {
  const maxH = 15000 / Math.max(20, f);
  for (const e of ts) if (e.n <= maxH) return e.t;
  return ts[ts.length - 1].t;
}
// espectros
const SAW = tableSet((n) => 1 / n);
const SOFT_SAW = tableSet((n) => 1 / Math.pow(n, 1.35));
const FLUTE = tableSet((n) => (n === 1 ? 1 : n === 2 ? 0.42 : n === 3 ? 0.2 : n === 4 ? 0.09 : n === 5 ? 0.05 : n < 9 ? 0.02 / n : 0));
const XIAO = tableSet((n) => (n === 1 ? 1 : n === 2 ? 0.22 : n === 3 ? 0.1 : n === 4 ? 0.03 : 0));
// erhu: rico em harmônicos ímpares e pares, com cume nasal (aplicado depois por filtro)
const ERHU = tableSet((n) => (1 / Math.pow(n, 0.85)) * (n % 2 ? 1 : 0.75));
// dedilhados: espectro com o pente da posição do dedo + versão escura
const PLUCK_B = tableSet((n) => (Math.abs(Math.sin(n * Math.PI * 0.12)) + 0.08) / Math.pow(n, 0.75));
const PLUCK_D = tableSet((n) => (n > 10 ? 0 : 1 / (n * n)));
const HARP_B = tableSet((n) => (Math.abs(Math.sin(n * Math.PI * 0.3)) + 0.05) / Math.pow(n, 1.1));
const SINE = tableSet((n) => (n === 1 ? 1 : 0));

// ------------------------------------------------------------------ filtros
export class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  static lp(f: number, q = 0.707) { return new Biquad().set('lp', f, q); }
  static hp(f: number, q = 0.707) { return new Biquad().set('hp', f, q); }
  static bp(f: number, q = 1) { return new Biquad().set('bp', f, q); }
  static peak(f: number, q: number, db: number) { return new Biquad().set('peak', f, q, db); }
  set(type: 'lp' | 'hp' | 'bp' | 'peak', f: number, q: number, db = 0) {
    const w = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else { const A = Math.pow(10, db / 40); b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
  proc(a: Float32Array) {
    for (let i = 0; i < a.length; i++) a[i] = this.run(a[i]);
    return a;
  }
}

// ------------------------------------------------------------------ mistura
/** barramento estéreo da faixa inteira + envio de reverberação */
export class Mix {
  readonly L: Float32Array;
  readonly R: Float32Array;
  readonly sendL: Float32Array;
  readonly sendR: Float32Array;
  constructor(readonly len: number) {
    this.L = new Float32Array(len);
    this.R = new Float32Array(len);
    this.sendL = new Float32Array(len);
    this.sendR = new Float32Array(len);
  }
  /** soma um sinal mono a partir da amostra `at` */
  add(sig: Float32Array, at: number, gain: number, pan: number, send: number) {
    const a = ((pan + 1) * Math.PI) / 4, gl = Math.cos(a) * gain, gr = Math.sin(a) * gain;
    const n = Math.min(sig.length, this.len - at);
    for (let i = Math.max(0, -at); i < n; i++) {
      const v = sig[i], j = at + i;
      this.L[j] += v * gl;
      this.R[j] += v * gr;
      this.sendL[j] += v * gl * send;
      this.sendR[j] += v * gr * send;
    }
  }
}

// ------------------------------------------------------------------ osciladores
/** lê a tabela com frequência variável por amostra */
function oscF(ts: TableSet, freq: Float32Array, phase0 = 0) {
  const out = new Float32Array(freq.length);
  let ph = phase0 * TS;
  let f0 = freq[0], t = pickTable(ts, f0);
  for (let i = 0; i < freq.length; i++) {
    const f = freq[i];
    if ((i & 255) === 0 && Math.abs(f - f0) > f0 * 0.2) t = pickTable(ts, (f0 = f));
    const k = ph | 0, fr = ph - k;
    out[i] = t[k] + (t[k + 1] - t[k]) * fr;
    ph += (f * TS) / SR;
    if (ph >= TS) ph -= TS;
  }
  return out;
}
function constF(f: number, n: number) {
  return new Float32Array(n).fill(f);
}
let NOISE_SEED = 12345;
function noise(n: number) {
  const out = new Float32Array(n);
  let s = NOISE_SEED;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    out[i] = s / 2147483648 - 1;
  }
  NOISE_SEED = s;
  return out;
}

// ------------------------------------------------------------------ cordas dedilhadas
export interface PluckOpts {
  /** tempo de decaimento (s) da fundamental */
  decay: number;
  /** 0..1 brilho inicial */
  bright?: number;
  /** cítara: vibrato da mão esquerda depois do ataque (profundidade relativa) */
  vib?: number;
  /** cítara: curva de afinação (semitons) depois do ataque — "pressão" na corda */
  bend?: number;
  harp?: boolean;
  /** duração máxima (s) — abafa a corda */
  max?: number;
}
export function pluck(f: number, o: PluckOpts) {
  const dur = Math.min(o.max ?? o.decay * 4.5, o.decay * 5);
  const n = Math.floor(dur * SR);
  const freq = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let m = 1;
    if (o.bend) m *= Math.pow(2, (o.bend * Math.min(1, Math.max(0, (t - 0.12) / 0.18))) / 12);
    if (o.vib && t > 0.25) m *= 1 + o.vib * Math.min(1, (t - 0.25) / 0.4) * Math.sin(2 * Math.PI * 5.2 * t);
    freq[i] = f * m;
  }
  const b = oscF(o.harp ? HARP_B : PLUCK_B, freq), d = oscF(PLUCK_D, freq, 0.13);
  const out = new Float32Array(n);
  const br = o.bright ?? 0.8;
  const tb = o.decay * 0.18 * (o.harp ? 0.7 : 1);
  const nz = noise(Math.floor(0.012 * SR));
  const hp = Biquad.hp(2500);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.0015) * Math.exp(-t / o.decay) * (t > dur - 0.08 ? (dur - t) / 0.08 : 1);
    const m = br * Math.exp(-t / tb);
    let v = (d[i] * (1 - m) + b[i] * m) * env;
    if (i < nz.length) v += hp.run(nz[i]) * 0.25 * br * (1 - i / nz.length);
    out[i] = v;
  }
  return out;
}

// ------------------------------------------------------------------ vozes contínuas (sopros, arco)
export interface LineNote { t: number; d: number; f: number; v: number; slide?: number; grace?: number }
export type LineKind = 'dizi' | 'xiao' | 'erhu' | 'cello' | 'strings';
/**
 * Uma frase legato: frequência contínua com portamento entre notas ligadas, vibrato que entra
 * depois do ataque, ataque e respiração/arco próprios. `notes` em segundos (relativos ao início).
 */
export function line(kind: LineKind, notes: LineNote[]) {
  const end = Math.max(...notes.map((x) => x.t + x.d)) + 0.4;
  const n = Math.floor(end * SR);
  const freq = new Float32Array(n), amp = new Float32Array(n);
  const P = {
    dizi: { att: 0.05, rel: 0.09, glide: 0.05, vibR: 5.6, vibD: 0.007, vibDelay: 0.22, breath: 0.08 },
    xiao: { att: 0.09, rel: 0.16, glide: 0.07, vibR: 4.8, vibD: 0.006, vibDelay: 0.3, breath: 0.14 },
    erhu: { att: 0.09, rel: 0.12, glide: 0.11, vibR: 6.0, vibD: 0.013, vibDelay: 0.14, breath: 0.03 },
    cello: { att: 0.14, rel: 0.25, glide: 0.08, vibR: 5.2, vibD: 0.006, vibDelay: 0.25, breath: 0.015 },
    strings: { att: 0.35, rel: 0.6, glide: 0.06, vibR: 5.0, vibD: 0.004, vibDelay: 0.3, breath: 0 },
  }[kind];
  for (let k = 0; k < notes.length; k++) {
    const nt = notes[k], prev = notes[k - 1], next = notes[k + 1];
    const s0 = Math.floor(nt.t * SR), s1 = Math.min(n, Math.floor((nt.t + nt.d) * SR));
    const legIn = prev && nt.t - (prev.t + prev.d) < 0.06;
    const legOut = next && next.t - (nt.t + nt.d) < 0.06;
    const fromF = nt.slide ? nt.f * Math.pow(2, nt.slide / 12) : legIn ? prev.f : nt.f;
    const gl = nt.slide ? 0.13 : legIn ? P.glide : 0;
    for (let i = s0; i < s1 + (legOut ? 0 : Math.floor(P.rel * SR)) && i < n; i++) {
      const t = (i - s0) / SR;
      let f = nt.f;
      if (nt.grace && t < 0.07) f = nt.f * Math.pow(2, nt.grace / 12);
      else if (gl > 0 && t < gl) {
        const u = t / gl;
        f = fromF + (nt.f - fromF) * (u * u * (3 - 2 * u));
      }
      const vd = t > P.vibDelay ? Math.min(1, (t - P.vibDelay) / 0.35) : 0;
      f *= 1 + P.vibD * vd * Math.sin(2 * Math.PI * P.vibR * (i / SR));
      if (i < s1) freq[i] = f;
      else freq[i] = freq[i - 1] || f;
      // envolvente: ataque (menor se ligado), leve crescendo nas notas longas, soltura no fim
      const a = legIn ? Math.min(1, 0.82 + t / P.att) : Math.min(1, t / P.att);
      const swell = 1 + 0.12 * Math.min(1, t / Math.max(0.3, nt.d)) * (nt.d > 0.8 ? 1 : 0);
      const r = i >= s1 ? Math.max(0, 1 - (i - s1) / (P.rel * SR)) : 1;
      amp[i] = Math.max(amp[i], nt.v * a * swell * r);
    }
  }
  for (let i = 1; i < n; i++) if (!freq[i]) freq[i] = freq[i - 1] || notes[0].f;
  if (!freq[0]) freq[0] = notes[0].f;
  // suaviza a amplitude (sem cliques)
  let s = 0;
  for (let i = 0; i < n; i++) amp[i] = s += (amp[i] - s) * 0.004;
  const ts = kind === 'dizi' ? FLUTE : kind === 'xiao' ? XIAO : kind === 'erhu' ? ERHU : SOFT_SAW;
  const osc = oscF(ts, freq);
  const out = new Float32Array(n);
  const nz = noise(n);
  const bLp = Biquad.lp(kind === 'xiao' ? 1800 : 3200), bHp = Biquad.hp(500);
  const f1 = kind === 'erhu' ? Biquad.peak(950, 1.6, 7) : null, f2 = kind === 'erhu' ? Biquad.peak(2600, 2.2, 5) : null;
  const lp = Biquad.lp(kind === 'cello' ? 2200 : kind === 'strings' ? 2600 : kind === 'erhu' ? 5200 : 7000, 0.6);
  for (let i = 0; i < n; i++) {
    let v = osc[i];
    if (f1) v = f2!.run(f1.run(v)) * 0.5;
    v = lp.run(v);
    if (P.breath) v += bHp.run(bLp.run(nz[i])) * P.breath * (1 + 2 * Math.max(0, 1 - amp[i] * 3));
    out[i] = v * amp[i];
  }
  // dizi: zumbido da membrana (leve distorção par)
  if (kind === 'dizi') for (let i = 0; i < n; i++) out[i] += 0.12 * out[i] * Math.abs(out[i]);
  return out;
}

/** naipe de cordas: várias vozes desafinadas por nota, ataque lento, filtro passa-baixa */
export function pad(freqs: number[], dur: number, bright = 0.5) {
  const n = Math.floor((dur + 1.4) * SR);
  const out = new Float32Array(n);
  let seed = 0;
  for (const f of freqs)
    for (const cents of [-9, -3, 4, 10]) {
      const fr = f * Math.pow(2, cents / 1200);
      const freq = new Float32Array(n);
      for (let i = 0; i < n; i++) freq[i] = fr * (1 + 0.0025 * Math.sin(2 * Math.PI * (4.6 + seed * 0.3) * (i / SR) + seed));
      const o = oscF(SOFT_SAW, freq, (seed++ * 0.37) % 1);
      for (let i = 0; i < n; i++) out[i] += o[i];
    }
  const lp = Biquad.lp(900 + 1600 * bright, 0.7);
  const k = 1 / (freqs.length * 4);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.9) * (t > dur ? Math.max(0, 1 - (t - dur) / 1.3) : 1);
    out[i] = lp.run(out[i] * k) * env;
  }
  return out;
}

/** sino / celesta: parciais inarmônicos */
export function bell(f: number, dur = 4) {
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const parts: [number, number, number][] = [[1, 1, 2.6], [2.0, 0.45, 1.6], [2.76, 0.4, 1.1], [5.4, 0.18, 0.5], [8.93, 0.08, 0.25]];
  for (const [r, a, d] of parts) {
    const fr = f * r;
    if (fr > 16000) continue;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      out[i] += Math.sin(2 * Math.PI * fr * t) * a * Math.exp(-t / d) * Math.min(1, t / 0.002);
    }
  }
  return out;
}

// ------------------------------------------------------------------ percussão
export function taiko(v = 1, big = 1) {
  const n = Math.floor(1.6 * SR);
  const out = new Float32Array(n);
  const nz = noise(n), lp = Biquad.lp(900);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const f = (42 + 75 * Math.exp(-t * 22)) / big;
    ph += (2 * Math.PI * f) / SR;
    out[i] = (Math.sin(ph) * Math.exp(-t * 3.2) + lp.run(nz[i]) * 0.5 * Math.exp(-t * 35)) * v;
  }
  return out;
}
export function frameDrum(v = 1) {
  const n = Math.floor(0.7 * SR);
  const out = new Float32Array(n);
  const nz = noise(n), bp = Biquad.bp(260, 1.2);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (2 * Math.PI * (95 + 50 * Math.exp(-t * 30))) / SR;
    out[i] = (Math.sin(ph) * 0.8 * Math.exp(-t * 7) + bp.run(nz[i]) * 1.5 * Math.exp(-t * 18)) * v;
  }
  return out;
}
export function woodblock(v = 1, f = 1150) {
  const n = Math.floor(0.18 * SR);
  const out = new Float32Array(n);
  const nz = noise(n), bp = Biquad.bp(f * 1.6, 4);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = (Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 45) + bp.run(nz[i]) * 0.6 * Math.exp(-t * 70)) * v;
  }
  return out;
}
/** prato em crescendo (rufar suave até o tempo forte) */
export function swell(dur: number, v = 1) {
  const n = Math.floor((dur + 0.15) * SR);
  const out = new Float32Array(n);
  const nz = noise(n), hp = Biquad.hp(4500), bp = Biquad.bp(8000, 0.8);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = t < dur ? Math.pow(t / dur, 2.2) : Math.max(0, 1 - (t - dur) / 0.15);
    out[i] = (hp.run(nz[i]) * 0.6 + bp.run(nz[i]) * 0.4) * env * v;
  }
  return out;
}
export function gong(v = 1) {
  const n = Math.floor(7 * SR);
  const out = new Float32Array(n);
  const parts: [number, number, number][] = [[92, 1, 4.5], [147, 0.5, 3.2], [188, 0.45, 2.6], [253, 0.3, 2], [331, 0.25, 1.5], [419, 0.18, 1.2], [612, 0.1, 0.8]];
  for (const [f, a, d] of parts)
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      // o gongo "floresce": parciais altos crescem depois do golpe
      const bloom = f > 200 ? Math.min(1, 0.3 + t * 1.5) : 1;
      out[i] += Math.sin(2 * Math.PI * f * (1 + 0.004 * Math.exp(-t * 2)) * t) * a * bloom * Math.exp(-t / d);
    }
  for (let i = 0; i < n; i++) out[i] *= v * 0.5 * Math.min(1, i / 60);
  return out;
}

// ------------------------------------------------------------------ reverberação (Freeverb)
class Comb {
  private buf: Float32Array; private i = 0; private store = 0;
  constructor(len: number, private fb: number, private damp: number) { this.buf = new Float32Array(len); }
  run(x: number) {
    const y = this.buf[this.i];
    this.store = y * (1 - this.damp) + this.store * this.damp;
    this.buf[this.i] = x + this.store * this.fb;
    if (++this.i >= this.buf.length) this.i = 0;
    return y;
  }
}
class Allpass {
  private buf: Float32Array; private i = 0;
  constructor(len: number) { this.buf = new Float32Array(len); }
  run(x: number) {
    const b = this.buf[this.i];
    this.buf[this.i] = x + b * 0.5;
    if (++this.i >= this.buf.length) this.i = 0;
    return b - x;
  }
}
export function reverb(inL: Float32Array, inR: Float32Array, room = 0.86, damp = 0.32, pre = 0.03) {
  const CL = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], AL = [556, 441, 341, 225];
  const k = SR / 44100;
  const mk = (sp: number) => ({ c: CL.map((l) => new Comb(Math.floor((l + sp) * k), room, damp)), a: AL.map((l) => new Allpass(Math.floor((l + sp) * k))) });
  const l = mk(0), r = mk(23);
  const n = inL.length, pd = Math.floor(pre * SR);
  const oL = new Float32Array(n), oR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i >= pd ? inL[i - pd] + inR[i - pd] : 0) * 0.5) * 0.03;
    let yl = 0, yr = 0;
    for (const c of l.c) yl += c.run(x);
    for (const c of r.c) yr += c.run(x);
    for (const a of l.a) yl = a.run(yl);
    for (const a of r.a) yr = a.run(yr);
    oL[i] = yl;
    oR[i] = yr;
  }
  return [oL, oR] as const;
}

/** sinal de partida senoidal simples (graves de apoio) */
export function sub(f: number, dur: number) {
  const n = Math.floor((dur + 0.3) * SR);
  const o = oscF(SINE, constF(f, n));
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    o[i] *= Math.min(1, t / 0.05) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.3) : 1);
  }
  return o;
}
