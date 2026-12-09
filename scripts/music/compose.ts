/**
 * Trilha sonora original do jogo: 18 faixas compostas por regras (escalas pentatônicas, frases
 * pergunta/resposta com motivo e variação, progressões por modo, cadências) e sintetizadas offline
 * por `synth.ts` — estilo fantasia oriental orquestral (cítara, flautas dizi/xiao, erhu, cordas,
 * harpa, sinos, tambores). Determinístico: a mesma semente gera sempre a mesma faixa.
 *
 *   npx tsx scripts/music/compose.ts            → todas as faixas em public/music/
 *   npx tsx scripts/music/compose.ts 3 7        → só as faixas 3 e 7 (1-based)
 *   WAV=1 …                                     → guarda também o .wav (scratch)
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { SR, Rng, mtof, Mix, Biquad, pluck, line, pad, bell, taiko, frameDrum, woodblock, swell, gong, reverb, sub, type LineNote, type LineKind } from './synth';

// ------------------------------------------------------------------ teoria
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const PENT = [0, 2, 4, 7, 9];
type Mode = 'gong' | 'shang' | 'zhi' | 'yu';
/** grau (escala maior da tônica "gong") onde o modo repousa */
const HOME_DEG: Record<Mode, number> = { gong: 0, shang: 1, zhi: 4, yu: 5 };
const PROGS: Record<Mode, number[][]> = {
  gong: [[0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 0, 4], [0, 2, 3, 4], [3, 4, 2, 5], [0, 4, 5, 3], [0, 5, 1, 4]],
  zhi: [[4, 3, 0, 4], [4, 0, 3, 4], [4, 1, 3, 4], [4, 5, 3, 0]],
  yu: [[5, 3, 4, 5], [5, 1, 4, 5], [5, 2, 3, 4], [5, 3, 0, 4], [5, 4, 3, 2]],
  shang: [[1, 4, 1, 0], [1, 3, 4, 1], [1, 5, 3, 4]],
};
const chordPcs = (gong: number, deg: number) => [0, 2, 4].map((k) => (gong + MAJOR[(deg + k) % 7]) % 12);

type Perc = 'none' | 'soft' | 'march' | 'festive' | 'epic' | 'tense';
type Lead = 'dizi' | 'xiao' | 'erhu' | 'guzheng' | 'pipa' | 'cello';
interface Spec {
  title: string;
  seed: number;
  bpm: number;
  mode: Mode;
  /** classe de altura da tônica gong (0 = dó) */
  gong: number;
  lead1: Lead;
  lead2: Lead | null;
  arp: 'guzheng' | 'harp' | 'pipa' | null;
  perc: Perc;
  density: 'calm' | 'flow' | 'lively';
  bells?: boolean;
  /** 0..1 reverberação */
  space: number;
  /** duração alvo (s) */
  len: number;
}

const TRACKS: Spec[] = [
  { title: 'Alvorada no Vale', seed: 101, bpm: 72, mode: 'gong', gong: 2, lead1: 'dizi', lead2: 'guzheng', arp: 'guzheng', perc: 'soft', density: 'flow', bells: true, space: 0.7, len: 170 },
  { title: 'Ventos da Serra', seed: 202, bpm: 66, mode: 'yu', gong: 5, lead1: 'erhu', lead2: 'xiao', arp: 'harp', perc: 'none', density: 'calm', space: 0.8, len: 175 },
  { title: 'Porto ao Entardecer', seed: 303, bpm: 76, mode: 'gong', gong: 7, lead1: 'xiao', lead2: 'erhu', arp: 'harp', perc: 'soft', density: 'flow', bells: true, space: 0.75, len: 170 },
  { title: 'Campos de Cevada', seed: 404, bpm: 98, mode: 'gong', gong: 0, lead1: 'dizi', lead2: 'pipa', arp: 'pipa', perc: 'festive', density: 'lively', space: 0.5, len: 160 },
  { title: 'Lago Espelhado', seed: 505, bpm: 60, mode: 'zhi', gong: 3, lead1: 'guzheng', lead2: 'xiao', arp: 'harp', perc: 'none', density: 'calm', bells: true, space: 0.9, len: 180 },
  { title: 'Caminho dos Mercadores', seed: 606, bpm: 104, mode: 'zhi', gong: 9, lead1: 'pipa', lead2: 'dizi', arp: 'guzheng', perc: 'festive', density: 'lively', space: 0.5, len: 160 },
  { title: 'Lua sobre o Castelo', seed: 707, bpm: 58, mode: 'yu', gong: 0, lead1: 'xiao', lead2: 'erhu', arp: 'guzheng', perc: 'none', density: 'calm', bells: true, space: 0.95, len: 185 },
  { title: 'Estandartes do Reino', seed: 808, bpm: 88, mode: 'gong', gong: 5, lead1: 'erhu', lead2: 'dizi', arp: 'pipa', perc: 'march', density: 'flow', space: 0.65, len: 165 },
  { title: 'Neve nos Picos', seed: 909, bpm: 64, mode: 'shang', gong: 10, lead1: 'dizi', lead2: 'guzheng', arp: 'harp', perc: 'none', density: 'calm', bells: true, space: 0.95, len: 175 },
  { title: 'Floresta Antiga', seed: 1010, bpm: 70, mode: 'yu', gong: 2, lead1: 'erhu', lead2: 'guzheng', arp: 'guzheng', perc: 'soft', density: 'flow', space: 0.85, len: 170 },
  { title: 'Festa na Aldeia', seed: 1111, bpm: 112, mode: 'gong', gong: 7, lead1: 'dizi', lead2: 'pipa', arp: 'pipa', perc: 'festive', density: 'lively', space: 0.45, len: 155 },
  { title: 'Memórias do Fundador', seed: 1212, bpm: 62, mode: 'yu', gong: 8, lead1: 'erhu', lead2: 'guzheng', arp: 'harp', perc: 'none', density: 'calm', space: 0.85, len: 180 },
  { title: 'Rio de Lajedo', seed: 1313, bpm: 80, mode: 'zhi', gong: 0, lead1: 'dizi', lead2: 'erhu', arp: 'guzheng', perc: 'soft', density: 'flow', space: 0.7, len: 165 },
  { title: 'Chapada Dourada', seed: 1414, bpm: 74, mode: 'gong', gong: 4, lead1: 'cello', lead2: 'dizi', arp: 'harp', perc: 'soft', density: 'flow', bells: true, space: 0.8, len: 170 },
  { title: 'Céu de Tempestade', seed: 1515, bpm: 92, mode: 'yu', gong: 3, lead1: 'erhu', lead2: 'cello', arp: 'pipa', perc: 'tense', density: 'flow', space: 0.7, len: 160 },
  { title: 'Retorno ao Lar', seed: 1616, bpm: 68, mode: 'gong', gong: 9, lead1: 'xiao', lead2: 'cello', arp: 'guzheng', perc: 'soft', density: 'calm', bells: true, space: 0.85, len: 175 },
  { title: 'Jardins de Seda', seed: 1717, bpm: 84, mode: 'zhi', gong: 5, lead1: 'guzheng', lead2: 'dizi', arp: 'harp', perc: 'soft', density: 'flow', bells: true, space: 0.75, len: 165 },
  { title: 'Horizonte Infinito', seed: 1818, bpm: 78, mode: 'gong', gong: 2, lead1: 'erhu', lead2: 'dizi', arp: 'guzheng', perc: 'epic', density: 'flow', bells: true, space: 0.8, len: 185 },
];

// ------------------------------------------------------------------ melodia
interface N { t: number; d: number; p: number; v: number; orn?: 'grace' | 'slide' | 'bend' | 'trem' }
const RHY = {
  calm: [[2, 1, 1], [1, 1, 2], [3, 1], [1.5, 0.5, 2], [2, 2], [1, 0.5, 0.5, 2], [2.5, 0.5, 1], [1, 1, 1, 1]],
  flow: [[1, 1, 2], [1.5, 0.5, 1, 1], [1, 0.5, 0.5, 1, 1], [2, 1, 1], [0.5, 0.5, 1, 2], [1, 1, 1, 1], [1.5, 0.5, 2]],
  lively: [[1, 1, 1, 1], [0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 2], [0.5, 0.5, 0.5, 0.5, 1, 1], [1.5, 0.5, 1, 1], [0.5, 0.5, 1, 0.5, 0.5, 1]],
};
const CAD = { calm: [[4], [1, 3], [2, 2]], flow: [[1, 3], [2, 2], [1, 1, 2], [4]], lively: [[1, 1, 2], [2, 2], [1, 3], [0.5, 0.5, 1, 2]] };

class Theory {
  ladder: number[] = [];
  constructor(readonly s: Spec) {
    for (let m = 36; m <= 96; m++) if (PENT.includes((m - s.gong + 120) % 12)) this.ladder.push(m);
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
}

/** frase de 4 compassos: ritmo por compasso, notas fortes nos acordes, cadência no fim */
function phrase(th: Theory, r: Rng, chords: number[], start: number, cad: 'half' | 'full', lo: number, hi: number, dens: Spec['density'], keep: N[] = [], keepBars = 0): N[] {
  const out: N[] = keep.filter((n) => n.t < keepBars * 4).map((n) => ({ ...n }));
  let cur = out.length ? th.idxOf(out[out.length - 1].p) : start;
  let lastLeap = 0;
  for (let bar = keepBars; bar < 4; bar++) {
    const pat = bar === 3 ? r.pick(CAD[dens]) : r.pick(RHY[dens]);
    const pcs = chordPcs(th.s.gong, chords[bar]);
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
        const step = r.weighted([[-1, 30], [1, 30], [0, 6], [-2, 11], [2, 11], [-3, 4], [3, 4]] as const);
        next = cur + step;
        // puxa para o meio da tessitura
        const mid = (lo + hi) / 2;
        if (Math.abs(next - mid) > (hi - lo) * 0.35 && r.next() < 0.5) next = cur - Math.sign(next - mid);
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

// ------------------------------------------------------------------ partitura
interface Part { inst: string; notes: N[]; gain: number; pan: number; send: number; oct?: number }
interface Score { bars: number; parts: Part[]; chords: number[]; sections: { at: number; kind: string }[] }

function compose(s: Spec): Score {
  const r = new Rng(s.seed);
  const th = new Theory(s);
  const home = HOME_DEG[s.mode];
  const progs = PROGS[s.mode];
  // tessitura de cada instrumento solista (MIDI)
  const RANGE: Record<Lead, [number, number]> = { dizi: [72, 93], xiao: [60, 79], erhu: [62, 86], guzheng: [62, 86], pipa: [62, 84], cello: [48, 67] };
  const rng = (l: Lead, up = 0) => [th.idxOf(RANGE[l][0] + up), th.idxOf(RANGE[l][1] + up)] as const;

  // estrutura: introdução 4 + seções de 16 + ponte de 8 + final 4
  const totalBars = Math.round((s.len * s.bpm) / 240);
  const seq: string[] = [];
  let left = totalBars - 8;
  const cycle = ['A', 'B', 'A2', 'B2', 'A3', 'B', 'A2'];
  for (let i = 0; left >= 12; i++) {
    seq.push(cycle[i % cycle.length]);
    left -= 16;
  }
  if (left >= 6) seq.splice(Math.max(1, seq.length - 1), 0, 'C');
  if (seq[seq.length - 1].startsWith('B')) seq.push('A3');

  const chords: number[] = [];
  const parts: Record<string, Part> = {};
  const P = (inst: string, gain: number, pan: number, send: number) => (parts[inst] ??= { inst, notes: [], gain, pan, send });
  const sections: Score['sections'] = [];
  const progFor = (cad: 'half' | 'full') => {
    const p = [...r.pick(progs)];
    if (cad === 'full') {
      p[3] = home;
      if (p[2] === home) p[2] = (home + 3) % 7;
    } else if (p[3] === home) p[3] = (home + 4) % 7;
    return p;
  };

  // temas: A (lead1) e B (lead2 ou lead1 mais agudo)
  const l1 = s.lead1, l2 = s.lead2 ?? s.lead1;
  const [a0, a1] = rng(l1);
  const [b0, b1] = s.lead2 ? rng(l2) : rng(l1, 5);
  const chA = [progFor('half'), progFor('full'), progFor('half'), progFor('full')];
  const chB = [progFor('half'), progFor('full'), progFor('half'), progFor('full')];
  const aStart = th.near(Math.round((a0 + a1) / 2) - 1, (pc) => chordPcs(s.gong, chA[0][0]).includes(pc), r);
  const pa = phrase(th, r, chA[0], aStart, 'half', a0, a1, s.density);
  const pa2 = phrase(th, r, chA[1], aStart, 'full', a0, a1, s.density, pa, 2);
  const pb = phrase(th, r, chA[2], Math.min(a1 - 2, aStart + 2), 'half', a0 + 1, a1, s.density);
  const pa3 = phrase(th, r, chA[3], aStart, 'full', a0, a1, s.density, pa, 2);
  const bStart = th.near(Math.round((b0 + b1) / 2), (pc) => chordPcs(s.gong, chB[0][0]).includes(pc), r);
  const pc_ = phrase(th, r, chB[0], bStart, 'half', b0, b1, s.density);
  // sequência: segunda frase de B repete o começo um grau acima
  const pc2 = phrase(th, r, chB[1], bStart, 'full', b0, b1, s.density, pc_.map((n) => ({ ...n, p: th.ladder[Math.min(b1, th.idxOf(n.p) + 1)] })), 2);
  const pd = phrase(th, r, chB[2], bStart - 1, 'half', b0, b1, s.density);
  const pc3 = phrase(th, r, chB[3], bStart, 'full', b0, b1, s.density, pc_, 2);
  const themeA = [pa, pa2, pb, pa3], themeB = [pc_, pc2, pd, pc3];

  let bar = 0;
  const spb = 60 / s.bpm;
  const put = (part: Part, ns: N[], at: number, tr = 0) => {
    for (const n of ns) part.notes.push({ ...n, t: n.t + at * 4, p: n.p + tr });
  };
  const harmony = (ns: N[], steps: number, lo: number) =>
    ns.map((n) => {
      const i = th.idxOf(n.p) - steps;
      return { ...n, p: Math.max(th.ladder[lo], th.ladder[Math.max(0, i)]), v: n.v * 0.7 };
    });

  // introdução: acorde da casa, arpejos, glissando de cítara e sino
  const intro = [home, home, (home + 3) % 7, (home + 4) % 7];
  chords.push(...intro);
  sections.push({ at: 0, kind: 'intro' });
  if (s.bells) P('bell', 0.16, 0.3, 0.6).notes.push({ t: 0, d: 4, p: th.ladder[th.idxOf(84)], v: 0.8 });
  P('gliss', 0.5, -0.2, 0.5).notes.push({ t: 0, d: 1, p: th.ladder[th.idxOf(55)], v: 0.7 });
  bar = 4;
  for (const sec of seq) {
    sections.push({ at: bar, kind: sec });
    if (sec === 'C') {
      // ponte: só cítara/harpa e o lead2 em notas longas (respiro)
      const ch = [home, (home + 5) % 7, (home + 3) % 7, (home + 4) % 7, home, (home + 3) % 7, (home + 1) % 7, (home + 4) % 7];
      chords.push(...ch);
      const lead = P('lead2', 0.55, 0.2, 0.55);
      for (let k = 0; k < 8; k += 2) {
        const pcs = chordPcs(s.gong, ch[k]);
        const i = th.near(Math.round((b0 + b1) / 2), (pc) => pcs.includes(pc), r);
        lead.notes.push({ t: (bar + k) * 4, d: 6, p: th.ladder[i], v: 0.6 }, { t: (bar + k) * 4 + 6, d: 2, p: th.ladder[Math.min(b1, i + 1)], v: 0.55 });
      }
      bar += 8;
      continue;
    }
    const isA = sec.startsWith('A');
    const theme = isA ? themeA : themeB;
    const prog = isA ? chA : chB;
    for (let ph = 0; ph < 4; ph++) chords.push(...prog[ph]);
    if (isA) {
      const lead = P('lead1', 0.62, -0.08, 0.45);
      theme.forEach((p, ph) => put(lead, p, bar + ph * 4));
      if (sec === 'A2' && s.lead2) {
        // contracanto: lead2 em notas longas dos acordes
        const cm = P('counter', 0.32, 0.35, 0.6);
        for (let b = 0; b < 16; b += 2) {
          const pcs = chordPcs(s.gong, prog[b >> 2][b & 3]);
          const i = th.near(Math.round((b0 + b1) / 2) - 2, (pc) => pcs.includes(pc), r);
          cm.notes.push({ t: (bar + b) * 4, d: 8, p: th.ladder[i], v: 0.55 });
        }
      }
      if (sec === 'A3') {
        const h = P('harm', 0.3, 0.3, 0.5);
        theme.forEach((p, ph) => put(h, harmony(p, 2, a0 - 3), bar + ph * 4));
      }
    } else {
      const lead = P('lead2', 0.6, 0.12, 0.5);
      theme.forEach((p, ph) => put(lead, p, bar + ph * 4));
      if (sec === 'B2') {
        const h = P('harm', 0.3, -0.3, 0.5);
        theme.forEach((p, ph) => put(h, harmony(p, 2, b0 - 3), bar + ph * 4));
      }
    }
    // glissando de cítara na entrada da seção
    P('gliss', 0.5, -0.2, 0.5).notes.push({ t: bar * 4 - 1, d: 1, p: th.ladder[th.idxOf(55)], v: 0.6 });
    bar += 16;
  }
  // final: casa, motivo inicial, sino
  sections.push({ at: bar, kind: 'outro' });
  chords.push(home, (home + 3) % 7, home, home);
  const lead = P('lead1', 0.62, -0.08, 0.45);
  put(lead, pa.filter((n) => n.t < 4).concat([{ t: 4, d: 8, p: th.ladder[th.near(th.idxOf(pa[0].p), (pc) => pc === th.homePc, r)], v: 0.6 }]), bar);
  if (s.bells) P('bell', 0.16, 0.3, 0.6).notes.push({ t: (bar + 2) * 4, d: 4, p: th.ladder[th.near(th.idxOf(84), (pc) => pc === th.homePc, r)], v: 0.8 });
  bar += 4;

  // acompanhamento por compasso
  const pcsAt = (b: number) => chordPcs(s.gong, chords[b]);
  const secAt = (b: number) => {
    let k = 'intro';
    for (const x of sections) if (x.at <= b) k = x.kind;
    return k;
  };
  let voicing = [55, 59, 62];
  const padP = P('pad', 0.26, 0, 0.7);
  const bassP = P('bass', 0.4, -0.05, 0.35);
  for (let b = 0; b < bar; b++) {
    const pcs = pcsAt(b), sec = secAt(b);
    const full = sec === 'A2' || sec === 'B2' || sec === 'B' || sec === 'A3';
    // naipe: tríade em posição próxima da anterior (condução de vozes)
    const vo = pcs.map((pc) => {
      let best = 0, bd = 99;
      for (let m = 50; m <= 70; m++) if (m % 12 === pc) for (const v of voicing) if (Math.abs(m - v) < bd) (bd = Math.abs(m - v)), (best = m);
      return best;
    }).sort((x, y) => x - y);
    voicing = vo;
    if (b === 0 || chords[b] !== chords[b - 1] || b % 2 === 0) padP.notes.push({ t: b * 4, d: chords[b + 1] === chords[b] && b % 2 === 0 ? 8 : 4, p: 0, v: full ? 0.9 : 0.6, orn: undefined, ...{ chord: vo } } as N);
    // baixo
    const root = 36 + ((pcs[0] - 36 + 120) % 12);
    if (s.density === 'lively') bassP.notes.push({ t: b * 4, d: 1.8, p: root, v: 0.8 }, { t: b * 4 + 2, d: 1.8, p: root + 7, v: 0.65 });
    else bassP.notes.push({ t: b * 4, d: 3.9, p: root, v: sec === 'intro' || sec === 'C' ? 0.55 : 0.75 });
    // arpejo
    if (s.arp && sec !== 'outro') {
      const ap = P('arp', s.arp === 'harp' ? 0.3 : 0.26, s.arp === 'harp' ? 0.4 : -0.35, 0.6);
      const tones: number[] = [];
      for (let m = 50; m <= 81; m++) if (pcs.includes(m % 12) || (s.arp !== 'harp' && PENT.includes((m - s.gong + 120) % 12) && (m % 12) === (pcs[0] + 7) % 12)) tones.push(m);
      const step = s.density === 'lively' ? 0.5 : s.density === 'flow' ? 0.5 : 1;
      const n = Math.round(4 / step);
      const up = tones.slice(0, Math.min(tones.length, 6));
      const seqT = [...up, ...up.slice(1, -1).reverse()];
      for (let k = 0; k < n; k++) {
        if (sec === 'intro' && b < 2 && k % 2) continue;
        ap.notes.push({ t: b * 4 + k * step, d: step * 2, p: seqT[k % seqT.length], v: (k === 0 ? 0.75 : 0.55) * (full ? 1 : 0.85) });
      }
    }
    // percussão
    const pr = P('perc', 0.5, 0, 0.35);
    const hit = (t: number, kind: number, v: number) => pr.notes.push({ t: b * 4 + t, d: 0.5, p: kind, v });
    const active = sec !== 'intro' && sec !== 'C' && sec !== 'outro';
    if (s.perc === 'soft' && active && b % 4 === 0) hit(0, 1, 0.5);
    if (s.perc === 'march' && active) {
      hit(0, 0, 0.8); hit(1.5, 1, 0.45); hit(2, 0, 0.6);
      if (full) hit(3.5, 1, 0.4);
    }
    if (s.perc === 'festive' && active) {
      hit(0, 1, 0.7); hit(2, 1, 0.55);
      for (let k = 0; k < 8; k++) if (k % 2 || full) hit(k * 0.5, 2, k % 2 ? 0.35 : 0.55);
      if (full && b % 4 === 3) hit(3, 0, 0.6);
    }
    if (s.perc === 'epic' && active && full) {
      hit(0, 0, 0.9); if (b % 2) { hit(2.5, 0, 0.6); hit(3, 0, 0.7); }
      if (b % 8 === 7) for (let k = 0; k < 8; k++) hit(2 + k * 0.25, 1, 0.3 + k * 0.06);
    }
    if (s.perc === 'tense' && active) {
      hit(0, 0, 0.75); hit(0.75, 0, 0.45);
      if (full) { hit(2, 0, 0.6); hit(3.25, 1, 0.4); hit(3.5, 1, 0.45); }
    }
    // prato em crescendo antes das seções cheias; gongo nas entradas épicas
    if (sections.some((x) => x.at === b + 1 && (x.kind === 'B' || x.kind === 'A2' || x.kind === 'B2')) && s.perc !== 'none') hit(2, 3, 0.5);
    if ((s.perc === 'epic' || s.perc === 'tense') && sections.some((x) => x.at === b && (x.kind === 'A2' || x.kind === 'B2'))) hit(0, 4, 0.7);
  }
  return { bars: bar, parts: Object.values(parts), chords, sections };
}

// ------------------------------------------------------------------ síntese da partitura
function render(s: Spec, sc: Score) {
  const r = new Rng(s.seed * 7 + 3);
  const spb = 60 / s.bpm;
  const dur = sc.bars * 4 * spb + 5;
  const mix = new Mix(Math.floor(dur * SR));
  const at = (beats: number) => Math.max(0, Math.floor((beats * spb + 0.25 + r.range(-0.006, 0.006)) * SR));
  const instOf = (role: string): Lead | 'pad' | 'bass' | 'arp' | 'bell' | 'perc' | 'gliss' => {
    if (role === 'lead1') return s.lead1;
    if (role === 'lead2' || role === 'counter') return s.lead2 ?? s.lead1;
    if (role === 'harm') return s.lead2 && s.lead2 !== 'guzheng' && s.lead2 !== 'pipa' ? s.lead2 : s.lead1 === 'dizi' ? 'xiao' : 'erhu';
    if (role === 'arp' && s.arp && s.arp !== 'harp') return s.arp;
    return role as never;
  };
  for (const part of sc.parts) {
    const inst = instOf(part.inst);
    const g = part.gain, pan = part.pan, send = part.send * s.space;
    if (inst === 'guzheng' || inst === 'pipa') {
      for (const n of part.notes) {
        const f = mtof(n.p);
        const long = n.d * spb;
        const lead = part.inst !== 'arp';
        if (inst === 'pipa' && lead && long >= 0.9) {
          // tremolo de pipa nas notas longas
          const k = Math.floor(long * 11);
          for (let j = 0; j < k; j++) mix.add(pluck(f, { decay: 0.35, bright: 0.85, max: 0.25 }), at(n.t) + Math.floor((j / 11) * SR), g * n.v * (j ? 0.55 : 0.9), pan, send);
          continue;
        }
        // cítara: notas longas com vibrato; às vezes chega à nota pressionando a corda de baixo
        const prev = part.notes[part.notes.indexOf(n) - 1];
        const bendUp = lead && inst === 'guzheng' && prev && n.p - prev.p === 2 && r.next() < 0.35;
        const sig = pluck(bendUp ? mtof(n.p - 2) : f, {
          decay: inst === 'pipa' ? 0.7 : lead ? 1.9 : 1.3,
          bright: inst === 'pipa' ? 0.95 : lead ? 0.85 : 0.6,
          vib: lead && long > 0.7 ? 0.012 : 0,
          bend: bendUp ? 2 : 0,
          max: Math.max(0.6, long + (lead ? 1.2 : 1.6)),
        });
        mix.add(sig, at(n.t), g * n.v * (lead ? 1 : 0.8), pan + (lead ? 0 : (n.p - 66) / 60), send);
      }
    } else if (inst === 'dizi' || inst === 'xiao' || inst === 'erhu' || inst === 'cello') {
      // agrupa em frases ligadas (respiração no fim de cada frase)
      const ns = [...part.notes].sort((a, b) => a.t - b.t);
      let grp: N[] = [];
      const flush = () => {
        if (!grp.length) return;
        const t0 = grp[0].t;
        const ln: LineNote[] = grp.map((n, k) => {
          const nx = grp[k + 1];
          const d = (nx ? nx.t - n.t : n.d) * spb - (nx ? 0 : 0.18);
          const prev = grp[k - 1];
          let slide: number | undefined, grace: number | undefined;
          if (inst === 'erhu' && prev && n.p > prev.p && r.next() < 0.3) slide = -2;
          if ((inst === 'dizi' || inst === 'xiao') && n.d >= 1 && r.next() < 0.22) grace = 2;
          return { t: (n.t - t0) * spb, d: Math.max(0.12, d), f: mtof(n.p), v: n.v, slide, grace };
        });
        const kind: LineKind = inst;
        mix.add(line(kind, ln), at(t0), g * (inst === 'cello' ? 1.1 : 1), pan, send);
        grp = [];
      };
      for (const n of ns) {
        const last = grp[grp.length - 1];
        // frase nova depois de pausa, de nota longa de cadência ou a cada 8 compassos
        if (last && (n.t - (last.t + last.d) > 0.3 || (last.d >= 2 && n.t >= last.t + last.d - 0.01) || n.t - grp[0].t > 30)) flush();
        grp.push(n);
      }
      flush();
    } else if (inst === 'pad') {
      for (const n of part.notes) {
        const ch = (n as N & { chord: number[] }).chord;
        mix.add(pad(ch.map(mtof), n.d * spb, 0.25 + 0.4 * n.v), at(n.t), g * n.v, pan, send);
        if (s.density !== 'lively') mix.add(line('strings', [{ t: 0, d: n.d * spb, f: mtof(ch[ch.length - 1] + 12), v: 0.35 * n.v }]), at(n.t), g * 0.5, 0.25, send);
      }
    } else if (inst === 'bass') {
      for (const n of part.notes) {
        mix.add(line('cello', [{ t: 0, d: n.d * spb, f: mtof(n.p), v: n.v }]), at(n.t), g, pan, send);
        mix.add(sub(mtof(n.p), n.d * spb), at(n.t), g * 0.35 * n.v, 0, 0);
      }
    } else if (inst === 'arp') {
      // (não ocorre: o arpejo usa a cítara/pipa/harpa conforme a faixa)
    } else if (inst === 'bell') {
      for (const n of part.notes) for (const [k, dp] of [[0, 0], [1, 7], [2, 12]] as const) mix.add(bell(mtof(n.p + dp), 4.5), at(n.t + k * 0.5), g * n.v * (k ? 0.6 : 1), pan - k * 0.2, send);
    } else if (inst === 'gliss') {
      // glissando ascendente da cítara pela escala pentatônica (duas oitavas em ~0,9 s)
      const th = new Theory(s);
      const i0 = th.idxOf(part.notes[0].p);
      for (const n of part.notes)
        for (let k = 0; k < 11; k++) mix.add(pluck(mtof(th.ladder[i0 + k]), { decay: 1.1, bright: 0.7, max: 2 }), at(n.t) + Math.floor(k * 0.075 * SR), g * n.v * (0.5 + k * 0.05), -0.4 + k * 0.07, send);
    } else if (inst === 'perc') {
      for (const n of part.notes) {
        const sig = n.p === 0 ? taiko(1, s.perc === 'epic' ? 1.15 : 1) : n.p === 1 ? frameDrum(1) : n.p === 2 ? woodblock(1, 1100 + r.range(-60, 60)) : n.p === 3 ? swell(2 * spb, 1) : gong(1);
        const gg = n.p === 0 ? 0.9 : n.p === 1 ? 0.55 : n.p === 2 ? 0.22 : n.p === 3 ? 0.18 : 0.45;
        mix.add(sig, n.p === 3 ? at(n.t) : at(n.t), g * gg * n.v, n.p === 2 ? 0.3 : 0, n.p === 0 ? 0.35 : 0.5);
      }
    }
    // arpejo usa o instrumento declarado
    if (part.inst === 'arp' && s.arp === 'harp') {
      for (const n of part.notes) mix.add(pluck(mtof(n.p), { decay: 1.6, bright: 0.65, harp: true, max: n.d * spb + 1.8 }), at(n.t), g * n.v, pan + (n.p - 66) / 50, send);
    }
  }
  // reverberação e mastering
  const [wl, wr] = reverb(mix.sendL, mix.sendR, 0.84 + 0.1 * s.space, 0.3);
  const L = new Float32Array(mix.len), R = new Float32Array(mix.len);
  const hl = Biquad.hp(32), hr = Biquad.hp(32);
  for (let i = 0; i < mix.len; i++) {
    L[i] = hl.run(mix.L[i] + wl[i] * 1.1);
    R[i] = hr.run(mix.R[i] + wr[i] * 1.1);
  }
  // nível médio igual entre faixas (RMS), limitador suave, entrada e saída em fade
  let ss = 0;
  for (let i = 0; i < mix.len; i++) ss += L[i] * L[i] + R[i] * R[i];
  const rms = Math.sqrt(ss / (2 * mix.len));
  const k = 0.11 / (rms || 1);
  const th = 0.72;
  const lim = (x: number) => {
    const a = Math.abs(x);
    return a < th ? x : Math.sign(x) * (th + (1 - th) * Math.tanh((a - th) / (1 - th)));
  };
  const fo = 4 * SR;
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
