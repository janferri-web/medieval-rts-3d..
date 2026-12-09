/**
 * Trilha sonora original do jogo: 18 faixas compostas por regras e sintetizadas offline por
 * `synth.ts`, no estilo das trilhas de MMORPG de fantasia chinesa (orquestra + instrumentos
 * tradicionais): melodias pentatônicas líricas de notas longas com ornamentos (deslizes do erhu,
 * apojaturas e trinados da flauta dizi/xiao, tremolo e notas pressionadas da cítara guzheng),
 * sobre naipe de cordas sustentando os acordes, coro etéreo, arpejos de cítara/piano/harpa,
 * baixo de violoncelos e reverberação de salão. Cada faixa cresce em camadas até um clímax em que
 * os violinos dobram a melodia (tutti), e volta ao silêncio no final.
 * Nenhuma melodia, gravação ou amostra de terceiros: só regras de composição e síntese própria.
 * Determinístico: a mesma semente gera sempre a mesma faixa.
 *
 *   npx tsx scripts/music/compose.ts            → todas as faixas em public/music/
 *   npx tsx scripts/music/compose.ts 3 7        → só as faixas 3 e 7 (1-based)
 *   WAV=1 …                                     → guarda também o .wav (.cache/music)
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { SR, Rng, mtof, Mix, Biquad, pluck, line, section, pad, choir, piano, bell, taiko, frameDrum, woodblock, swell, gong, reverb, sub, type LineNote, type LineKind } from './synth';

// ------------------------------------------------------------------ teoria
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const PENT = [0, 2, 4, 7, 9];
type Mode = 'gong' | 'shang' | 'zhi' | 'yu';
/** grau (escala maior da tônica "gong") onde o modo repousa */
const HOME_DEG: Record<Mode, number> = { gong: 0, shang: 1, zhi: 4, yu: 5 };
const PROGS: Record<Mode, number[][]> = {
  gong: [[0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 0, 4], [0, 2, 3, 4], [3, 4, 2, 5], [0, 4, 5, 3], [0, 5, 1, 4]],
  zhi: [[4, 3, 0, 4], [4, 0, 3, 4], [4, 1, 3, 4], [4, 5, 3, 0]],
  yu: [[5, 3, 4, 5], [5, 1, 4, 5], [5, 2, 3, 4], [5, 3, 0, 4], [5, 4, 3, 2], [5, 3, 1, 4]],
  shang: [[1, 4, 1, 0], [1, 3, 4, 1], [1, 5, 3, 4]],
};
const chordPcs = (gong: number, deg: number) => [0, 2, 4].map((k) => (gong + MAJOR[(deg + k) % 7]) % 12);

type Perc = 'none' | 'soft' | 'march' | 'festive' | 'epic' | 'tense';
type Wind = 'dizi' | 'xiao' | 'erhu' | 'cello' | 'horn';
type Plucked = 'guzheng' | 'pipa' | 'piano';
type Lead = Wind | Plucked;
const isPlucked = (l: string): l is Plucked => l === 'guzheng' || l === 'pipa' || l === 'piano';
interface Spec {
  title: string;
  seed: number;
  bpm: number;
  mode: Mode;
  /** classe de altura da tônica gong (0 = dó) */
  gong: number;
  lead1: Lead;
  lead2: Lead;
  arp: 'guzheng' | 'harp' | 'pipa' | 'piano';
  perc: Perc;
  density: 'calm' | 'flow' | 'lively';
  /** 0..1 reverberação */
  space: number;
  /** duração alvo (s) */
  len: number;
}

const TRACKS: Spec[] = [
  { title: 'Alvorada no Vale', seed: 101, bpm: 70, mode: 'gong', gong: 2, lead1: 'dizi', lead2: 'guzheng', arp: 'guzheng', perc: 'soft', density: 'flow', space: 0.75, len: 200 },
  { title: 'Ventos da Serra', seed: 202, bpm: 62, mode: 'yu', gong: 5, lead1: 'erhu', lead2: 'xiao', arp: 'harp', perc: 'none', density: 'calm', space: 0.9, len: 210 },
  { title: 'Porto ao Entardecer', seed: 303, bpm: 66, mode: 'yu', gong: 7, lead1: 'xiao', lead2: 'erhu', arp: 'piano', perc: 'soft', density: 'calm', space: 0.85, len: 205 },
  { title: 'Campos de Cevada', seed: 404, bpm: 92, mode: 'gong', gong: 0, lead1: 'dizi', lead2: 'pipa', arp: 'pipa', perc: 'festive', density: 'lively', space: 0.6, len: 180 },
  { title: 'Lago Espelhado', seed: 505, bpm: 56, mode: 'zhi', gong: 3, lead1: 'guzheng', lead2: 'xiao', arp: 'piano', perc: 'none', density: 'calm', space: 0.95, len: 210 },
  { title: 'Caminho dos Mercadores', seed: 606, bpm: 96, mode: 'zhi', gong: 9, lead1: 'pipa', lead2: 'dizi', arp: 'guzheng', perc: 'festive', density: 'lively', space: 0.6, len: 180 },
  { title: 'Lua sobre o Castelo', seed: 707, bpm: 54, mode: 'yu', gong: 0, lead1: 'xiao', lead2: 'erhu', arp: 'guzheng', perc: 'none', density: 'calm', space: 1, len: 215 },
  { title: 'Estandartes do Reino', seed: 808, bpm: 80, mode: 'gong', gong: 5, lead1: 'erhu', lead2: 'horn', arp: 'pipa', perc: 'march', density: 'flow', space: 0.75, len: 195 },
  { title: 'Neve nos Picos', seed: 909, bpm: 58, mode: 'shang', gong: 10, lead1: 'dizi', lead2: 'guzheng', arp: 'harp', perc: 'none', density: 'calm', space: 1, len: 210 },
  { title: 'Floresta Antiga', seed: 1010, bpm: 64, mode: 'yu', gong: 2, lead1: 'erhu', lead2: 'guzheng', arp: 'guzheng', perc: 'soft', density: 'flow', space: 0.9, len: 205 },
  { title: 'Festa na Aldeia', seed: 1111, bpm: 104, mode: 'gong', gong: 7, lead1: 'dizi', lead2: 'pipa', arp: 'pipa', perc: 'festive', density: 'lively', space: 0.55, len: 175 },
  { title: 'Memórias do Fundador', seed: 1212, bpm: 56, mode: 'yu', gong: 8, lead1: 'erhu', lead2: 'piano', arp: 'piano', perc: 'none', density: 'calm', space: 0.95, len: 215 },
  { title: 'Rio de Lajedo', seed: 1313, bpm: 74, mode: 'zhi', gong: 0, lead1: 'dizi', lead2: 'erhu', arp: 'guzheng', perc: 'soft', density: 'flow', space: 0.8, len: 195 },
  { title: 'Chapada Dourada', seed: 1414, bpm: 68, mode: 'gong', gong: 4, lead1: 'cello', lead2: 'dizi', arp: 'harp', perc: 'soft', density: 'flow', space: 0.9, len: 200 },
  { title: 'Céu de Tempestade', seed: 1515, bpm: 86, mode: 'yu', gong: 3, lead1: 'erhu', lead2: 'horn', arp: 'pipa', perc: 'tense', density: 'flow', space: 0.8, len: 185 },
  { title: 'Retorno ao Lar', seed: 1616, bpm: 62, mode: 'gong', gong: 9, lead1: 'xiao', lead2: 'cello', arp: 'piano', perc: 'soft', density: 'calm', space: 0.9, len: 205 },
  { title: 'Jardins de Seda', seed: 1717, bpm: 72, mode: 'zhi', gong: 5, lead1: 'guzheng', lead2: 'dizi', arp: 'harp', perc: 'soft', density: 'flow', space: 0.85, len: 195 },
  { title: 'Horizonte Infinito', seed: 1818, bpm: 72, mode: 'yu', gong: 2, lead1: 'erhu', lead2: 'dizi', arp: 'guzheng', perc: 'epic', density: 'flow', space: 0.9, len: 215 },
];

// ------------------------------------------------------------------ melodia
interface N {
  t: number;
  d: number;
  p: number;
  v: number;
  grace?: number;
  slide?: number;
  trill?: number;
  /** cítara/pipa: tremolo (dedo que repete a nota) */
  trem?: boolean;
  chord?: number[];
  vowel?: 'a' | 'o' | 'u';
}
// ritmos líricos: notas longas, poucas notas por compasso, colcheias só como passagem
const RHY = {
  calm: [[3, 1], [2, 2], [4], [2, 1, 1], [1.5, 0.5, 2], [3, 0.5, 0.5], [1, 1, 2], [2.5, 0.5, 1]],
  flow: [[2, 1, 1], [1.5, 0.5, 2], [1, 1, 2], [3, 1], [1, 0.5, 0.5, 2], [2, 2], [0.5, 0.5, 1, 2], [1.5, 0.5, 1, 1]],
  lively: [[1, 1, 2], [0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 2], [1.5, 0.5, 1, 1], [2, 1, 1], [0.5, 0.5, 1, 2]],
};
const CAD = { calm: [[4], [2, 2], [1, 3]], flow: [[1, 3], [4], [2, 2]], lively: [[1, 1, 2], [2, 2], [1, 3]] };
/** contorno em arco da frase: posição relativa na tessitura por compasso */
const ARCS = [[0.4, 0.6, 0.85, 0.5], [0.5, 0.75, 0.6, 0.4], [0.35, 0.55, 0.75, 0.55], [0.6, 0.85, 0.65, 0.45]];

class Theory {
  ladder: number[] = [];
  constructor(readonly s: Spec) {
    for (let m = 28; m <= 100; m++) if (PENT.includes((m - s.gong + 120) % 12)) this.ladder.push(m);
  }
  idxOf(m: number) {
    let best = 0;
    for (let i = 0; i < this.ladder.length; i++) if (Math.abs(this.ladder[i] - m) < Math.abs(this.ladder[best] - m)) best = i;
    return best;
  }
  get homePc() {
    return (this.s.gong + MAJOR[HOME_DEG[this.s.mode]]) % 12;
  }
  /** índice mais próximo de `i` cuja classe de altura satisfaz `ok` */
  near(i: number, ok: (pc: number) => boolean, r: Rng) {
    const c: number[] = [];
    for (let k = 0; k <= 4 && c.length < 2; k++) for (const j of k ? [i - k, i + k] : [i]) if (j >= 0 && j < this.ladder.length && ok(this.ladder[j] % 12)) c.push(j);
    return c.length ? (c.length > 1 && r.next() < 0.3 ? c[1] : c[0]) : i;
  }
  /** semitons até o vizinho pentatônico acima/abaixo */
  up(p: number) {
    const i = this.idxOf(p);
    return this.ladder[Math.min(this.ladder.length - 1, i + 1)] - p;
  }
  down(p: number) {
    const i = this.idxOf(p);
    return this.ladder[Math.max(0, i - 1)] - p;
  }
}

/** frase de 4 compassos: contorno em arco, notas fortes nos acordes, cadência longa no fim */
function phrase(th: Theory, r: Rng, chords: number[], start: number, cad: 'half' | 'full', lo: number, hi: number, dens: Spec['density'], keep: N[] = [], keepBars = 0): N[] {
  const out: N[] = keep.filter((n) => n.t < keepBars * 4).map((n) => ({ t: n.t, d: n.d, p: n.p, v: n.v }));
  let cur = out.length ? th.idxOf(out[out.length - 1].p) : start;
  let lastLeap = 0;
  const arc = r.pick(ARCS);
  for (let bar = keepBars; bar < 4; bar++) {
    const pat = bar === 3 ? r.pick(CAD[dens]) : r.pick(RHY[dens]);
    const pcs = chordPcs(th.s.gong, chords[bar]);
    const target = lo + (hi - lo) * arc[bar];
    let t = bar * 4;
    pat.forEach((d, k) => {
      const last = bar === 3 && k === pat.length - 1;
      const strong = k === 0 || d >= 1.5;
      let next: number;
      if (last) {
        const want = cad === 'full' ? (pc: number) => pc === th.homePc : (pc: number) => pcs.includes(pc) && pc !== th.homePc;
        next = th.near(cur, want, r);
      } else if (lastLeap) {
        next = cur - Math.sign(lastLeap);
      } else {
        const dir = Math.sign(target - cur);
        const w = (s: number) => (Math.sign(s) === dir ? 1.8 : 1);
        const step = r.weighted([[-1, 28 * w(-1)], [1, 28 * w(1)], [0, 5], [-2, 10 * w(-2)], [2, 10 * w(2)], [-3, 3], [3, 4 * w(3)]] as const);
        next = cur + step;
        if (strong) next = th.near(next, (pc) => pcs.includes(pc), r);
      }
      next = Math.max(lo, Math.min(hi, next));
      lastLeap = Math.abs(next - cur) >= 2 && !last ? next - cur : 0;
      cur = next;
      out.push({ t, d, p: th.ladder[cur], v: (strong ? 0.85 : 0.7) + r.range(-0.05, 0.05) });
      t += d;
    });
  }
  return out;
}

/** ornamentos idiomáticos de cada instrumento (decididos na composição, determinísticos) */
function ornament(th: Theory, r: Rng, inst: Lead, ns: N[]): N[] {
  return ns.map((n, k) => {
    const o: N = { ...n };
    const prev = ns[k - 1];
    const next = ns[k + 1];
    const endsPhrase = !next || next.t - (n.t + n.d) > 0.1 || n.d >= 3;
    if (inst === 'dizi' || inst === 'xiao') {
      if (n.d >= 1 && r.next() < (inst === 'dizi' ? 0.38 : 0.25)) o.grace = th.up(n.p);
      if (n.d >= 2 && endsPhrase && r.next() < (inst === 'dizi' ? 0.45 : 0.25)) (o.trill = th.up(n.p)), (o.grace = undefined);
    } else if (inst === 'erhu' || inst === 'cello' || inst === 'horn') {
      if (prev && n.p > prev.p && n.d >= 1 && r.next() < 0.45) o.slide = th.down(n.p);
      else if (n.d >= 2 && r.next() < 0.2) o.slide = th.down(n.p);
    } else if (inst === 'guzheng' || inst === 'pipa') {
      if (n.d >= 2 && r.next() < 0.5) o.trem = true;
    }
    return o;
  });
}

// ------------------------------------------------------------------ partitura
type Inst = Lead | 'violins' | 'counter' | 'pad' | 'choir' | 'bass' | 'arp' | 'spic' | 'perc' | 'bell' | 'gliss';
interface Part { inst: Inst; notes: N[]; gain: number; pan: number; send: number }
interface Score { bars: number; parts: Part[]; chords: number[]; sections: { at: number; kind: string }[] }
/** energia de cada seção (0 introdução … 3 clímax) */
const ENERGY: Record<string, number> = { intro: 0, A: 1, B: 2, C: 1, A2: 2, B2: 3, A3: 3, outro: 0 };
const RANGE: Record<Lead, [number, number]> = { dizi: [72, 93], xiao: [60, 79], erhu: [62, 86], guzheng: [62, 86], pipa: [62, 84], piano: [64, 86], cello: [48, 67], horn: [55, 74] };

function compose(s: Spec): Score {
  const r = new Rng(s.seed);
  const th = new Theory(s);
  const home = HOME_DEG[s.mode];
  const progs = PROGS[s.mode];
  const rng = (l: Lead) => [th.idxOf(RANGE[l][0]), th.idxOf(RANGE[l][1])] as const;

  // estrutura: introdução 4 + seções de 16 (+ ponte de 8) + final 4; termina no clímax
  const totalBars = Math.round((s.len * s.bpm) / 240);
  const main: string[] = [];
  let left = totalBars - 8;
  const cycle = ['A', 'B', 'A2', 'B2', 'A3'];
  for (let i = 0; left >= 12 && i < cycle.length; i++) {
    main.push(cycle[i]);
    left -= 16;
  }
  if (main.length === 2) main[1] = 'B2';
  if (main.length >= 3) {
    main[main.length - 1] = main[main.length - 1].startsWith('A') ? 'A3' : 'B2';
    if (main.length >= 4 && main[main.length - 2].startsWith('B')) main[main.length - 2] = 'B2';
  }
  if (left >= 6) main.splice(Math.min(2, main.length - 1), 0, 'C');

  const chords: number[] = [];
  const parts = new Map<string, Part>();
  const P = (key: string, inst: Inst, gain: number, pan: number, send: number) => {
    if (!parts.has(key)) parts.set(key, { inst, notes: [], gain, pan, send });
    return parts.get(key)!;
  };
  const sections: Score['sections'] = [];
  const progFor = (cad: 'half' | 'full') => {
    const p = [...r.pick(progs)];
    if (cad === 'full') {
      p[3] = home;
      if (p[2] === home) p[2] = (home + 3) % 7;
    } else if (p[3] === home) p[3] = (home + 4) % 7;
    return p;
  };

  // temas: A (lead1) e B (lead2)
  const [a0, a1] = rng(s.lead1);
  const [b0, b1] = rng(s.lead2);
  const chA = [progFor('half'), progFor('full'), progFor('half'), progFor('full')];
  const chB = [progFor('half'), progFor('full'), progFor('half'), progFor('full')];
  const aStart = th.near(Math.round(a0 + (a1 - a0) * 0.4), (pc) => chordPcs(s.gong, chA[0][0]).includes(pc), r);
  const pa = phrase(th, r, chA[0], aStart, 'half', a0, a1, s.density);
  const pa2 = phrase(th, r, chA[1], aStart, 'full', a0, a1, s.density, pa, 2);
  const pb = phrase(th, r, chA[2], Math.min(a1 - 2, aStart + 2), 'half', a0 + 1, a1, s.density);
  const pa3 = phrase(th, r, chA[3], aStart, 'full', a0, a1, s.density, pa, 2);
  const bStart = th.near(Math.round(b0 + (b1 - b0) * 0.5), (pc) => chordPcs(s.gong, chB[0][0]).includes(pc), r);
  const pc_ = phrase(th, r, chB[0], bStart, 'half', b0, b1, s.density);
  const pc2 = phrase(th, r, chB[1], bStart, 'full', b0, b1, s.density, pc_.map((n) => ({ ...n, p: th.ladder[Math.min(b1, th.idxOf(n.p) + 1)] })), 2);
  const pd = phrase(th, r, chB[2], bStart - 1, 'half', b0, b1, s.density);
  const pc3 = phrase(th, r, chB[3], bStart, 'full', b0, b1, s.density, pc_, 2);
  const themeA = [pa, pa2, pb, pa3], themeB = [pc_, pc2, pd, pc3];

  const put = (part: Part, ns: N[], at: number, tr = 0) => {
    for (const n of ns) part.notes.push({ ...n, t: n.t + at * 4, p: n.p + tr });
  };
  /** oitava em que os violinos dobram a melodia (soam bem entre 55 e 84) */
  const dblShift = (ns: N[]) => {
    const m = ns.reduce((a, n) => a + n.p, 0) / ns.length;
    return m > 80 ? -12 : m < 58 ? 12 : 0;
  };

  let bar = 0;
  // introdução: acordes da casa em cordas e coro, glissando da cítara, sino
  chords.push(home, home, (home + 3) % 7, (home + 4) % 7);
  sections.push({ at: 0, kind: 'intro' });
  P('bell', 'bell', 0.14, 0.3, 0.7).notes.push({ t: 0, d: 4, p: th.ladder[th.idxOf(84)], v: 0.8 });
  P('gliss', 'gliss', 0.45, -0.2, 0.6).notes.push({ t: 0.5, d: 1, p: th.ladder[th.idxOf(55)], v: 0.7 });
  // o instrumento solo anuncia o motivo em notas longas, sem acompanhamento rítmico
  const lead1 = P('lead1', s.lead1, 0.6, -0.06, 0.5);
  put(lead1, ornament(th, r, s.lead1, pa.filter((n) => n.t < 4).map((n) => ({ ...n, t: n.t * 2, d: n.d * 2, v: n.v * 0.8 })).filter((n) => n.t < 8)), 8 / 4);
  bar = 4;
  for (const sec of main) {
    sections.push({ at: bar, kind: sec });
    const e = ENERGY[sec];
    if (sec === 'C') {
      // ponte: respiro — só arpejo, cordas e o segundo solista em notas longas
      const ch = [home, (home + 5) % 7, (home + 3) % 7, (home + 4) % 7, home, (home + 3) % 7, (home + 1) % 7, (home + 4) % 7];
      chords.push(...ch);
      const lead = P('lead2', s.lead2, 0.58, 0.14, 0.55);
      const ns: N[] = [];
      for (let k = 0; k < 8; k += 2) {
        const pcs = chordPcs(s.gong, ch[k]);
        const i = th.near(Math.round((b0 + b1) / 2), (pc) => pcs.includes(pc), r);
        ns.push({ t: k * 4, d: 6, p: th.ladder[i], v: 0.6 }, { t: k * 4 + 6, d: 2, p: th.ladder[Math.min(b1, i + 1)], v: 0.55 });
      }
      put(lead, ornament(th, r, s.lead2, ns), bar);
      bar += 8;
      continue;
    }
    const isA = sec.startsWith('A');
    const theme = isA ? themeA : themeB;
    const prog = isA ? chA : chB;
    const inst = isA ? s.lead1 : s.lead2;
    for (let ph = 0; ph < 4; ph++) chords.push(...prog[ph]);
    const lead = isA ? lead1 : P('lead2', s.lead2, 0.58, 0.14, 0.55);
    theme.forEach((p, ph) => put(lead, ornament(th, r, inst, p), bar + ph * 4));
    // clímax: naipe de violinos dobra a melodia (tutti)
    if (e >= 3) {
      const vl = P('violins', 'violins', isPlucked(inst) ? 0.42 : 0.3, 0.22, 0.65);
      theme.forEach((p, ph) => put(vl, p, bar + ph * 4, dblShift(p)));
    }
    // energia 2: contracanto em notas longas (violinos, ou o outro solista de sopro/arco)
    if (e === 2) {
      const other = isA ? s.lead2 : s.lead1;
      const useOther = !isPlucked(other) && other !== inst;
      const cm = P(useOther ? 'counter_' + other : 'counter', useOther ? other : 'violins', useOther ? 0.34 : 0.26, -0.3, 0.7);
      const [c0, c1] = useOther ? rng(other) : [th.idxOf(62), th.idxOf(79)];
      let ci = th.idxOf((th.ladder[c0] + th.ladder[c1]) / 2);
      for (let b = 2; b < 16; b += 2) {
        const pcs = chordPcs(s.gong, prog[b >> 2][b & 3]);
        ci = th.near(ci + (r.next() < 0.5 ? -1 : 1), (pc) => pcs.includes(pc), r);
        ci = Math.max(c0, Math.min(c1, ci));
        cm.notes.push({ t: (bar + b) * 4 + (b % 4 ? 0 : 1), d: b % 4 ? 8 : 7, p: th.ladder[ci], v: 0.5 });
      }
    }
    // glissando de cítara e sino na entrada da seção
    P('gliss', 'gliss', 0.45, -0.2, 0.6).notes.push({ t: bar * 4 - 1, d: 1, p: th.ladder[th.idxOf(55)], v: 0.5 + 0.1 * e });
    if (e >= 2) P('bell', 'bell', 0.12, 0.3, 0.7).notes.push({ t: bar * 4, d: 4, p: th.ladder[th.near(th.idxOf(84), (pc) => chordPcs(s.gong, prog[0][0]).includes(pc), r)], v: 0.7 });
    bar += 16;
  }
  // final: motivo inicial devagar, nota da casa sustentada, sino
  sections.push({ at: bar, kind: 'outro' });
  chords.push(home, (home + 3) % 7, home, home);
  const fin = pa.filter((n) => n.t < 4).map((n) => ({ ...n, t: n.t * 1.5, d: n.d * 1.5, v: n.v * 0.75 })).filter((n) => n.t < 6);
  fin.push({ t: 6, d: 10, p: th.ladder[th.near(th.idxOf(fin[fin.length - 1]?.p ?? pa[0].p), (pc) => pc === th.homePc, r)], v: 0.55 });
  put(lead1, ornament(th, r, s.lead1, fin), bar);
  P('bell', 'bell', 0.14, 0.3, 0.7).notes.push({ t: (bar + 2) * 4, d: 4, p: th.ladder[th.near(th.idxOf(84), (pc) => pc === th.homePc, r)], v: 0.8 });
  bar += 4;

  // ---------------------------------------------------------------- acompanhamento por compasso
  const pcsAt = (b: number) => chordPcs(s.gong, chords[b]);
  const secAt = (b: number) => {
    let k = 'intro';
    for (const x of sections) if (x.at <= b) k = x.kind;
    return k;
  };
  let voicing = [55, 59, 62];
  const padP = P('pad', 'pad', 0.3, 0, 0.75);
  const choirP = P('choir', 'choir', 0.34, 0.1, 0.85);
  const bassP = P('bass', 'bass', 0.42, -0.05, 0.35);
  const arpP = P('arp', 'arp', s.arp === 'piano' ? 0.34 : s.arp === 'harp' ? 0.3 : 0.26, s.arp === 'harp' ? 0.35 : -0.3, 0.65);
  const spicP = P('spic', 'spic', 0.22, 0.15, 0.4);
  const pr = P('perc', 'perc', 0.5, 0, 0.35);
  for (let b = 0; b < bar; b++) {
    const pcs = pcsAt(b), sec = secAt(b), e = ENERGY[sec];
    const fresh = b === 0 || chords[b] !== chords[b - 1];
    // cordas: tríade em posição próxima da anterior (condução de vozes), acordes de 2 compassos quando iguais
    const vo = pcs
      .map((pc) => {
        let best = 0, bd = 99;
        for (let m = 50; m <= 70; m++) if (m % 12 === pc) for (const v of voicing) if (Math.abs(m - v) < bd) (bd = Math.abs(m - v)), (best = m);
        return best;
      })
      .sort((x, y) => x - y);
    voicing = vo;
    const holdBars = chords[b + 1] === chords[b] ? 2 : 1;
    if (fresh || b % 2 === 0) {
      padP.notes.push({ t: b * 4, d: holdBars * 4, p: 0, v: [0.55, 0.7, 0.85, 1][e], chord: vo });
      // coro: na introdução (bem baixo), nas seções B e no clímax
      if (e >= 2 || (sec === 'intro' && b >= 1) || sec === 'C')
        choirP.notes.push({ t: b * 4, d: holdBars * 4, p: 0, v: e >= 3 ? 1 : e === 2 ? 0.75 : 0.5, chord: e >= 3 ? [...vo, vo[2] + 12 - (vo[2] + 12 > 79 ? 12 : 0)] : vo, vowel: e >= 3 ? 'a' : e === 2 ? 'o' : 'u' });
    }
    // baixo: violoncelos/contrabaixos sustentados (animado: fundamental e quinta)
    const root = 36 + ((pcs[0] - 36 + 120) % 12);
    if (e >= 1 || sec === 'outro') {
      if (s.density === 'lively' && e >= 1) bassP.notes.push({ t: b * 4, d: 1.8, p: root, v: 0.8 }, { t: b * 4 + 2, d: 1.8, p: root + 7, v: 0.65 });
      else if (fresh || b % 2 === 0) bassP.notes.push({ t: b * 4, d: holdBars * 4 - 0.1, p: root, v: sec === 'C' || sec === 'outro' ? 0.55 : 0.75, chord: e >= 3 ? [1] : undefined });
    } else if (b === 2) bassP.notes.push({ t: b * 4, d: 8, p: root, v: 0.5 });
    // arpejo ondulante (sobe e desce ~1,5 oitava) — some no final, esparso na introdução
    if (sec !== 'outro' && !(sec === 'intro' && b < 2)) {
      const tones: number[] = [];
      for (let m = 50; m <= 81; m++) if (pcs.includes(m % 12)) tones.push(m);
      const up = tones.slice(0, Math.min(tones.length, 6));
      const seqT = [...up, ...up.slice(1, -1).reverse()];
      const step = s.density === 'calm' && s.bpm > 60 ? 1 : 0.5;
      for (let k = 0; k < 4 / step; k++) {
        if (sec === 'intro' && k % 2) continue;
        arpP.notes.push({ t: b * 4 + k * step, d: step * 2, p: seqT[k % seqT.length], v: (k === 0 ? 0.75 : 0.55) * [0.75, 0.85, 0.95, 1][e] });
      }
    }
    // cordas em staccato (ostinato) nas faixas de marcha/épicas/tensas
    if ((s.perc === 'epic' || s.perc === 'tense' || s.perc === 'march') && e >= 2)
      for (let k = 0; k < 8; k++) spicP.notes.push({ t: b * 4 + k * 0.5, d: 0.22, p: (k % 4 === 3 ? root + 7 : root) + 12, v: k % 2 ? 0.55 : 0.8 });
    // percussão
    const hit = (t: number, kind: number, v: number) => pr.notes.push({ t: b * 4 + t, d: 0.5, p: kind, v });
    const active = e >= 1 && sec !== 'C';
    if (s.perc === 'soft' && active) {
      if (b % 2 === 0) hit(0, 1, 0.45 + 0.1 * e);
      if (e >= 3 && b % 4 === 0) hit(0, 0, 0.5);
    }
    if (s.perc === 'march' && active) {
      hit(0, 0, 0.8); hit(2, 0, 0.55);
      hit(1.5, 1, 0.4); hit(3, 1, 0.45); if (e >= 2) hit(3.5, 1, 0.4);
    }
    if (s.perc === 'festive' && active) {
      hit(0, 1, 0.7); hit(2, 1, 0.55);
      for (let k = 0; k < 8; k++) if (k % 2 || e >= 2) hit(k * 0.5, 2, k % 2 ? 0.35 : 0.55);
      if (e >= 2 && b % 4 === 3) hit(3, 0, 0.6);
    }
    if (s.perc === 'epic' && active && e >= 2) {
      hit(0, 0, 0.9); if (b % 2) { hit(2.5, 0, 0.6); hit(3, 0, 0.7); }
      if (b % 8 === 7) for (let k = 0; k < 8; k++) hit(2 + k * 0.25, 1, 0.3 + k * 0.06);
    }
    if (s.perc === 'tense' && active) {
      hit(0, 0, 0.75); hit(0.75, 0, 0.45);
      if (e >= 2) { hit(2, 0, 0.6); hit(3.25, 1, 0.4); hit(3.5, 1, 0.45); }
    }
    // prato em crescendo antes das seções fortes; gongo na entrada do clímax
    const nx = sections.find((x) => x.at === b + 1);
    if (nx && ENERGY[nx.kind] >= 2) hit(2, 3, ENERGY[nx.kind] >= 3 ? 0.6 : 0.4);
    if (sections.some((x) => x.at === b && ENERGY[x.kind] >= 3) && s.perc !== 'festive') hit(0, 4, s.perc === 'none' || s.perc === 'soft' ? 0.35 : 0.7);
  }
  return { bars: bar, parts: [...parts.values()], chords, sections };
}

// ------------------------------------------------------------------ síntese da partitura
function render(s: Spec, sc: Score) {
  const r = new Rng(s.seed * 7 + 3);
  const th = new Theory(s);
  const spb = 60 / s.bpm;
  const dur = sc.bars * 4 * spb + 7;
  const mix = new Mix(Math.floor(dur * SR));
  const at = (beats: number) => Math.max(0, Math.floor((beats * spb + 0.3 + r.range(-0.006, 0.006)) * SR));
  const sendK = 0.6 + 0.5 * s.space;
  /** agrupa notas em frases ligadas (respiração entre frases) e toca como linha contínua */
  const lines = (notes: N[], kind: LineKind, gain: number, pan: number, send: number, voices = 0) => {
    const ns = [...notes].sort((a, b) => a.t - b.t);
    let grp: N[] = [];
    const flush = () => {
      if (!grp.length) return;
      const t0 = grp[0].t;
      const ln: LineNote[] = grp.map((n, k) => {
        const nx = grp[k + 1];
        const d = (nx ? nx.t - n.t : n.d) * spb - (nx ? 0 : 0.15);
        return { t: (n.t - t0) * spb, d: Math.max(0.1, d), f: mtof(n.p), v: n.v, slide: n.slide, grace: n.grace, trill: n.trill };
      });
      mix.add(voices ? section(kind, ln, voices) : line(kind, ln), at(t0), gain, pan, send);
      grp = [];
    };
    for (const n of ns) {
      const last = grp[grp.length - 1];
      if (last && (n.t - (last.t + last.d) > 0.3 || (last.d >= 3 && n.t >= last.t + last.d - 0.01) || n.t - grp[0].t > 32)) flush();
      grp.push(n);
    }
    flush();
  };
  const plucked = (inst: 'guzheng' | 'pipa' | 'piano' | 'harp', notes: N[], g: number, pan: number, send: number, lead: boolean) => {
    for (let k = 0; k < notes.length; k++) {
      const n = notes[k];
      const f = mtof(n.p);
      const long = n.d * spb;
      if (inst === 'piano') {
        mix.add(piano(f, n.v, long + (lead ? 2.5 : 1.8)), at(n.t), g * n.v * 1.3, pan + (lead ? 0 : (n.p - 66) / 60), send);
        continue;
      }
      if (inst === 'harp') {
        mix.add(pluck(f, { decay: 1.6, bright: 0.65, harp: true, max: long + 1.8 }), at(n.t), g * n.v, pan + (n.p - 66) / 50, send);
        continue;
      }
      if (n.trem) {
        // tremolo: a mão direita repete a nota cada vez mais suave e depois cresce
        const rate = inst === 'pipa' ? 11 : 9;
        const cnt = Math.floor(long * rate);
        for (let j = 0; j < cnt; j++) {
          const u = j / Math.max(1, cnt - 1);
          mix.add(pluck(f, { decay: 0.45, bright: 0.8, max: 0.3 }), at(n.t) + Math.floor((j / rate) * SR), g * n.v * (j ? 0.45 + 0.25 * Math.sin(Math.PI * u) : 0.95), pan, send);
        }
        continue;
      }
      const prev = notes[k - 1];
      const bendUp = lead && inst === 'guzheng' && prev && n.p - prev.p === 2 && r.next() < 0.4;
      const sig = pluck(bendUp ? mtof(n.p - 2) : f, {
        decay: inst === 'pipa' ? 0.7 : lead ? 2.1 : 1.4,
        bright: inst === 'pipa' ? 0.95 : lead ? 0.85 : 0.6,
        vib: lead && long > 0.7 ? 0.014 : 0,
        bend: bendUp ? 2 : 0,
        max: Math.max(0.6, long + (lead ? 1.4 : 1.6)),
      });
      mix.add(sig, at(n.t), g * n.v * (lead ? 1 : 0.8), pan + (lead ? 0 : (n.p - 66) / 60), send);
    }
  };
  for (const part of sc.parts) {
    const g = part.gain, pan = part.pan, send = part.send * sendK;
    const inst = part.inst;
    switch (inst) {
      case 'guzheng':
      case 'pipa':
      case 'piano':
        plucked(inst, part.notes, g, pan, send, true);
        break;
      case 'dizi':
      case 'xiao':
      case 'erhu':
      case 'cello':
      case 'horn':
        lines(part.notes, inst, g * (inst === 'cello' ? 1.1 : inst === 'horn' ? 1.2 : 1), pan, send, inst === 'horn' ? 3 : 0);
        break;
      case 'violins':
      case 'counter':
        lines(part.notes, 'violins', g, pan, send, 5);
        break;
      case 'arp':
        plucked(s.arp, part.notes, g, pan, send, false);
        break;
      case 'spic':
        for (const n of part.notes) mix.add(section('spic', [{ t: 0, d: n.d * spb, f: mtof(n.p), v: n.v }], 3, 7), at(n.t), g, pan, send);
        break;
      case 'pad':
        for (const n of part.notes) {
          mix.add(pad(n.chord!.map(mtof), n.d * spb, 0.2 + 0.45 * n.v), at(n.t), g * n.v, -0.25, send);
          // segunda camada de cordas (violas) uma oitava acima no topo do acorde, à direita
          mix.add(pad([mtof(n.chord![n.chord!.length - 1] + 12)], n.d * spb, 0.3), at(n.t), g * 0.35 * n.v, 0.35, send);
        }
        break;
      case 'choir':
        for (const n of part.notes) mix.add(choir(n.chord!.map((p) => mtof(p + (p < 57 ? 12 : 0))), n.d * spb, n.vowel), at(n.t), g * n.v, 0.1, send * 1.2);
        break;
      case 'bass':
        for (const n of part.notes) {
          mix.add(section('bass', [{ t: 0, d: n.d * spb, f: mtof(n.p), v: n.v }], 2, 6), at(n.t), g, pan, send);
          mix.add(sub(mtof(n.p), n.d * spb), at(n.t), g * (n.chord ? 0.5 : 0.3) * n.v, 0, 0);
          if (n.chord) mix.add(sub(mtof(n.p - 12), n.d * spb), at(n.t), g * 0.3 * n.v, 0, 0);
        }
        break;
      case 'bell':
        for (const n of part.notes) for (const [k, dp] of [[0, 0], [1, 7], [2, 12]] as const) mix.add(bell(mtof(n.p + dp), 4.5), at(n.t + k * 0.5), g * n.v * (k ? 0.6 : 1), pan - k * 0.2, send);
        break;
      case 'gliss': {
        // glissando ascendente da cítara pela escala pentatônica (duas oitavas em ~0,9 s)
        for (const n of part.notes) {
          const i0 = th.idxOf(n.p);
          for (let k = 0; k < 11; k++) mix.add(pluck(mtof(th.ladder[i0 + k]), { decay: 1.1, bright: 0.7, max: 2 }), at(n.t) + Math.floor(k * 0.075 * SR), g * n.v * (0.5 + k * 0.05), -0.4 + k * 0.07, send);
        }
        break;
      }
      case 'perc':
        for (const n of part.notes) {
          const sig = n.p === 0 ? taiko(1, s.perc === 'epic' ? 1.15 : 1) : n.p === 1 ? frameDrum(1) : n.p === 2 ? woodblock(1, 1100 + r.range(-60, 60)) : n.p === 3 ? swell(2 * spb, 1) : gong(1);
          const gg = n.p === 0 ? 0.9 : n.p === 1 ? 0.55 : n.p === 2 ? 0.22 : n.p === 3 ? 0.16 : 0.45;
          mix.add(sig, at(n.t), g * gg * n.v, n.p === 2 ? 0.3 : 0, n.p === 0 ? 0.35 : 0.55);
        }
        break;
    }
  }
  // reverberação de salão e mastering
  const [wl, wr] = reverb(mix.sendL, mix.sendR, 0.87 + 0.08 * s.space, 0.24, 0.045);
  const L = new Float32Array(mix.len), R = new Float32Array(mix.len);
  const hl = Biquad.hp(32), hr = Biquad.hp(32);
  // leve brilho ("ar") e menos acúmulo nos graves médios
  const al = Biquad.peak(8000, 0.6, 3), ar = Biquad.peak(8000, 0.6, 3);
  const ml = Biquad.peak(180, 0.8, -1.5), mr = Biquad.peak(180, 0.8, -1.5);
  for (let i = 0; i < mix.len; i++) {
    L[i] = ml.run(al.run(hl.run(mix.L[i] + wl[i] * 1.25)));
    R[i] = mr.run(ar.run(hr.run(mix.R[i] + wr[i] * 1.25)));
  }
  // nível médio igual entre faixas (RMS), limitador suave, entrada e saída em fade
  let ss = 0;
  for (let i = 0; i < mix.len; i++) ss += L[i] * L[i] + R[i] * R[i];
  const rms = Math.sqrt(ss / (2 * mix.len));
  const k = 0.11 / (rms || 1);
  const thr = 0.72;
  const lim = (x: number) => {
    const a = Math.abs(x);
    return a < thr ? x : Math.sign(x) * (thr + (1 - thr) * Math.tanh((a - thr) / (1 - thr)));
  };
  const fo = 5 * SR;
  for (let i = 0; i < mix.len; i++) {
    const f = Math.min(1, i / (0.3 * SR)) * Math.min(1, (mix.len - i) / fo);
    L[i] = lim(L[i] * k) * f * 0.97;
    R[i] = lim(R[i] * k) * f * 0.97;
  }
  return [L, R] as const;
}

function wav(path: string, L: Float32Array, R: Float32Array) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  // pontilhado triangular simples ao converter para 16 bits
  let s = 99991;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const d = (rnd() - rnd()) / 32768;
    b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((L[i] + d) * 32767))), 44 + i * 4);
    b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((R[i] + d) * 32767))), 46 + i * 4);
  }
  writeFileSync(path, b);
}

// ------------------------------------------------------------------ principal
const OUT = join(process.cwd(), 'public', 'music');
const TMP = process.env.MUSIC_TMP ?? join(process.cwd(), '.cache', 'music');
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });
const only = process.argv.slice(2).map(Number).filter((x) => x > 0);
const idxPath = join(OUT, 'index.json');
const index: { file: string; title: string; dur: number }[] = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')).tracks : [];
TRACKS.forEach((s, i) => {
  if (only.length && !only.includes(i + 1)) return;
  const t0 = Date.now();
  const sc = compose(s);
  const [L, R] = render(s, sc);
  const file = `faixa_${String(i + 1).padStart(2, '0')}.ogg`;
  const w = join(TMP, file.replace('.ogg', '.wav'));
  wav(w, L, R);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', '-application', 'audio', join(OUT, file)]);
  if (!process.env.WAV) unlinkSync(w);
  index[i] = { file, title: s.title, dur: Math.round(L.length / SR) };
  console.log(`${i + 1}. ${s.title} — ${sc.bars} compassos, ${Math.round(L.length / SR)} s, ${sc.sections.map((x) => x.kind).join(' ')} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
});
writeFileSync(idxPath, JSON.stringify({ tracks: index.filter(Boolean) }, null, 1));
