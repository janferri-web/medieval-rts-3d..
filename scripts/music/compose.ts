/**
 * Trilha sonora original do jogo: 10 músicas compostas à mão (melodia nota a nota, harmonia,
 * forma e arranjo próprios de cada uma) e sintetizadas offline por `synth.ts`.
 * Metade oriental e tranquila (cítara guzheng, flautas dizi/xiao, erhu, pipa, piano, caixinha de
 * música), metade de aventura no espírito dos jogos de exploração (ocarina e cordas pastorais,
 * marcha de metais, tema saltitante com xilofone, caverna de marimba, lenda épica com taikos).
 * Nenhuma melodia, gravação ou amostra de terceiros. Determinístico.
 *
 * Notação das melodias: `NOTA:duração` em tempos (ex. `F#5:1.5`), `-:1` = pausa, `|` separa
 * compassos (conferidos). Sufixos: `*` nota sustentada ornamentada (tremolo na cítara/pipa,
 * trinado nas flautas), `~` chega deslizando de baixo (erhu/flautas; nota pressionada na cítara),
 * `^` apojatura de cima, `t` trinado.
 *
 *   npx tsx scripts/music/compose.ts        → todas em public/music/
 *   npx tsx scripts/music/compose.ts 3 7    → só as músicas 3 e 7
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync, unlinkSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  SR, Rng, mtof, Mix, Biquad, pluck, line, section, pad, choir, piano, bell, taiko, frameDrum, woodblock, swell, gong, reverb, sub,
  marimba, musicBox, pizz, snare, hat, timpani, type LineNote, type LineKind,
} from './synth';
import { renderGuqinLoop } from './guqinLoop';

// ------------------------------------------------------------------ notação
const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(s: string) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
  if (!m) throw new Error('nota inválida ' + s);
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
interface N { t: number; d: number; p: number; v: number; orn: string }
function mel(src: string, bar: number): N[] {
  const out: N[] = [];
  let t = 0;
  src.split('|').forEach((bs, bi) => {
    let sum = 0;
    for (const tok of bs.trim().split(/\s+/).filter(Boolean)) {
      const m = /^([^:]+):([\d.]+)([*~^t]*)$/.exec(tok);
      if (!m) throw new Error('token inválido ' + tok);
      const d = Number(m[2]);
      if (m[1] !== '-') out.push({ t: t + sum, d, p: midi(m[1]), v: d >= 1.5 ? 0.85 : 0.75, orn: m[3] });
      sum += d;
    }
    if (Math.abs(sum - bar) > 1e-6) throw new Error(`compasso ${bi + 1} soma ${sum} ≠ ${bar}: ${bs}`);
    t += bar;
  });
  return out;
}
const QUAL: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], dim: [0, 3, 6], add9: [0, 4, 7, 2] };
function chord(s: string) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(s);
  if (!m || !(m[3] in QUAL)) throw new Error('acorde inválido ' + s);
  const root = (NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  return { root, pcs: QUAL[m[3]].map((x) => (root + x) % 12) };
}
type Chord = ReturnType<typeof chord>;
/** notas do acorde entre lo e hi */
const tones = (c: Chord, lo: number, hi: number) => {
  const o: number[] = [];
  for (let m = lo; m <= hi; m++) if (c.pcs.includes(m % 12)) o.push(m);
  return o;
};
const rootIn = (c: Chord, lo: number) => lo + ((c.root - lo + 120) % 12);

// ------------------------------------------------------------------ músicas
type Lead = LineKind | 'guzheng' | 'pipa' | 'piano' | 'harp' | 'musicbox' | 'marimba' | 'xylo' | 'hornsec' | 'violsec';
type Style = 'teagarden' | 'waltz' | 'pastoral' | 'march' | 'bouncy' | 'temple' | 'festival' | 'lantern' | 'cave' | 'epic';
interface Pass {
  sec: string;
  lead?: Lead;
  /** transposição da melodia (semitons) */
  tr?: number;
  /** dobras: instrumento e transposição */
  dbl?: [Lead, number][];
  /** 0 calmo … 3 pleno */
  e: number;
  /** contracanto sustentado */
  counter?: Lead;
  /** modulação de todo o trecho (semitons) */
  key?: number;
}
interface Track {
  title: string;
  seed: number;
  bpm: number;
  bar: number;
  style: Style;
  space: number;
  secs: Record<string, { mel?: string; ch: string[] }>;
  form: Pass[];
  /** faixa com renderização própria (ex.: laço contínuo) */
  custom?: () => readonly [Float32Array, Float32Array, number];
  /** taxa do Opus (kbps) */
  kbps?: number;
}

const TRACKS: Track[] = [
  {
    title: 'Jardim de Chá', seed: 11, bpm: 60, bar: 4, style: 'teagarden', space: 0.9,
    secs: {
      intro: { ch: ['D', 'G', 'D', 'A'] },
      A: {
        mel: 'A4:1.5 B4:.5 D5:2* | E5:1 D5:.5 B4:.5 A4:2 | B4:1 D5:1 E5:1.5~ F#5:.5 | E5:3* -:1 | F#5:1.5 E5:.5 D5:1 B4:1 | A4:1 B4:.5 A4:.5 F#4:2 | E4:1 F#4:1 A4:1 B4:1^ | D5:4*',
        ch: ['D', 'G', 'Em7', 'A', 'Bm', 'D', 'A', 'D'],
      },
      B: {
        mel: 'F#5:2^ A5:1 F#5:1 | E5:2 D5:2 | B4:1 D5:1 E5:2~ | F#5:4* | A5:1.5 F#5:.5 E5:1 D5:1 | E5:2 B4:2 | A4:1 B4:1 D5:1 E5:1 | D5:2* -:2',
        ch: ['Bm', 'G', 'Em', 'F#m', 'D', 'G', 'Em7', 'D'],
      },
      outro: { mel: 'A4:1.5 B4:.5 D5:2* | E5:1 D5:.5 B4:.5 A4:2 | -:4 | -:4', ch: ['G', 'A', 'D', 'D'] },
    },
    form: [
      { sec: 'intro', e: 0 },
      { sec: 'A', lead: 'guzheng', e: 1 },
      { sec: 'A', lead: 'xiao', e: 1, counter: 'guzheng' },
      { sec: 'B', lead: 'xiao', e: 2 },
      { sec: 'A', lead: 'guzheng', dbl: [['xiao', 0]], e: 2 },
      { sec: 'outro', lead: 'guzheng', e: 0 },
    ],
  },
  {
    title: 'Lago de Lótus', seed: 22, bpm: 70, bar: 3, style: 'waltz', space: 0.85,
    secs: {
      intro: { ch: ['Bm', 'G', 'D', 'A'] },
      A: { mel: 'F#5:2 E5:1 | D5:1 E5:1 F#5:1 | A5:3* | F#5:2 -:1 | E5:1.5 D5:.5 B4:1 | D5:2 E5:1 | F#5:1 E5:1 D5:1 | B4:3*', ch: ['Bm', 'G', 'D', 'Bm', 'Em', 'G', 'D', 'Bm'] },
      B: { mel: 'A5:1 B5:1 D6:1 | B5:2 A5:1 | F#5:1 A5:1 B5:1 | E5:3* | D5:1 E5:1 F#5:1 | A5:2^ F#5:1 | E5:2 D5:1 | E5:3', ch: ['D', 'G', 'Bm', 'Em', 'G', 'D', 'A', 'A'] },
      outro: { mel: 'F#5:2 E5:1 | D5:1 E5:1 F#5:1 | B4:3* | -:3', ch: ['Em', 'A', 'Bm', 'Bm'] },
    },
    form: [
      { sec: 'intro', e: 0 },
      { sec: 'A', lead: 'piano', e: 1 },
      { sec: 'A', lead: 'dizi', e: 1 },
      { sec: 'B', lead: 'dizi', e: 2, counter: 'violsec' },
      { sec: 'B', lead: 'erhu', tr: -12, e: 2 },
      { sec: 'A', lead: 'dizi', dbl: [['violsec', -12]], e: 3 },
      { sec: 'A', lead: 'piano', e: 1 },
      { sec: 'outro', lead: 'piano', e: 0 },
    ],
  },
  {
    title: 'Vila ao Amanhecer', seed: 33, bpm: 216, bar: 6, style: 'pastoral', space: 0.6,
    secs: {
      intro: { ch: ['G', 'D'] },
      A: { mel: 'D5:2 G5:1 B5:2 A5:1 | G5:3 D5:3 | E5:2 F#5:1 G5:2 A5:1 | B5:6* | C6:2 B5:1 A5:2 G5:1 | E5:3 G5:3 | F#5:2 E5:1 D5:2 F#5:1 | G5:6', ch: ['G', 'G', 'C', 'G', 'Am', 'C', 'D', 'G'] },
      B: { mel: 'E5:2 G5:1 B5:3 | A5:2 G5:1 F#5:3 | G5:2 A5:1 B5:2 D6:1 | C6:6* | B5:2 A5:1 G5:2 E5:1 | D5:3 G5:3 | A5:2 B5:1 A5:2 F#5:1 | D5:6', ch: ['Em', 'D', 'G', 'C', 'Em', 'G', 'D', 'D'] },
      outro: { mel: 'D5:2 G5:1 B5:2 A5:1 | G5:6 | -:6', ch: ['C', 'G', 'G'] },
    },
    form: [
      { sec: 'intro', e: 0 },
      { sec: 'A', lead: 'ocarina', e: 1 },
      { sec: 'A', lead: 'ocarina', e: 2, counter: 'violsec' },
      { sec: 'B', lead: 'violsec', tr: -12, e: 2 },
      { sec: 'A', lead: 'ocarina', dbl: [['violsec', -12]], e: 3 },
      { sec: 'B', lead: 'ocarina', e: 2 },
      { sec: 'A', lead: 'ocarina', dbl: [['dizi', 0]], e: 3 },
      { sec: 'B', lead: 'dizi', e: 1, key: 2 },
      { sec: 'A', lead: 'ocarina', e: 2, key: 2, counter: 'violsec' },
      { sec: 'B', lead: 'violsec', tr: -12, dbl: [['ocarina', 0]], e: 3, key: 2 },
      { sec: 'A', lead: 'ocarina', dbl: [['violsec', -12], ['dizi', 0]], e: 3, key: 2 },
      { sec: 'outro', lead: 'ocarina', e: 1, key: 2 },
    ],
  },
  {
    title: 'Rumo ao Horizonte', seed: 44, bpm: 120, bar: 4, style: 'march', space: 0.65,
    secs: {
      intro: { mel: '-:2 F4:.5 F4:.5 Bb4:1 | F5:3 -:1 | Eb5:.5 D5:.5 C5:1 D5:1 F4:1 | Bb4:4', ch: ['Bb', 'Bb', 'F', 'Bb'] },
      A: { mel: 'Bb4:1.5 F4:.5 Bb4:1 C5:.5 D5:.5 | Eb5:1.5 D5:.5 C5:2 | Bb4:1.5 F4:.5 Bb4:1 D5:.5 F5:.5 | Bb5:3 -:1 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | F5:1.5 Eb5:.5 D5:2 | C5:1 D5:1 Eb5:1 C5:1 | F5:3 -:1', ch: ['Bb', 'Eb', 'Bb', 'Bb', 'Ab', 'Bb', 'Cm', 'F'] },
      A2: { mel: 'Bb4:1.5 F4:.5 Bb4:1 C5:.5 D5:.5 | Eb5:1.5 D5:.5 C5:2 | Bb4:1.5 F4:.5 Bb4:1 D5:.5 F5:.5 | Bb5:3 -:1 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | F5:1.5 Eb5:.5 D5:2 | Eb5:1 D5:1 C5:1 D5:1 | Bb4:4', ch: ['Bb', 'Eb', 'Bb', 'Bb', 'Ab', 'Bb', 'F', 'Bb'] },
      B: { mel: 'G5:2 F5:1 D5:1 | Eb5:2 D5:1 C5:1 | D5:1.5 C5:.5 Bb4:1 A4:1 | G4:3 -:1 | Eb5:2 F5:1 G5:1 | Ab5:2 G5:1 F5:1 | G5:1 F5:1 Eb5:1 D5:1 | C5:2 F5:2', ch: ['Gm', 'Eb', 'F', 'Gm', 'Cm', 'Ab', 'Eb', 'F'] },
      outro: { mel: 'Bb4:1 D5:1 F5:1 Bb5:1 | Bb5:4', ch: ['Bb', 'Bb'] },
    },
    form: [
      { sec: 'intro', lead: 'hornsec', e: 1 },
      { sec: 'A', lead: 'trumpet', e: 2 },
      { sec: 'A2', lead: 'trumpet', e: 2 },
      { sec: 'B', lead: 'violsec', e: 2, counter: 'hornsec' },
      { sec: 'B', lead: 'violsec', dbl: [['trumpet', -12]], e: 3 },
      { sec: 'A', lead: 'trumpet', dbl: [['violsec', 0]], e: 3 },
      { sec: 'A2', lead: 'trumpet', dbl: [['hornsec', -12], ['violsec', 0]], e: 3 },
      { sec: 'outro', lead: 'trumpet', dbl: [['hornsec', -12]], e: 3 },
    ],
  },
  {
    title: 'Pulos e Moedas', seed: 55, bpm: 144, bar: 4, style: 'bouncy', space: 0.4,
    secs: {
      intro: { ch: ['C', 'G7'] },
      A: { mel: 'E5:.5 G5:.5 -:.5 C6:.5 -:.5 G5:.5 E5:1 | F5:.5 A5:.5 -:.5 C6:.5 B5:.5 A5:.5 G5:1 | E5:.5 G5:.5 -:.5 C6:.5 -:.5 D6:.5 E6:1 | D6:.5 C6:.5 A5:.5 G5:.5 -:2 | A5:.5 -:.5 A5:.5 B5:.5 C6:1 A5:1 | G5:.5 E5:.5 -:.5 C5:.5 D5:1 E5:1 | F5:.5 E5:.5 D5:.5 E5:.5 F5:.5 G5:.5 A5:.5 B5:.5 | C6:1 G5:.5 E5:.5 C5:1 -:1', ch: ['C', 'F', 'C', 'G', 'F', 'C', 'G7', 'C'] },
      B: { mel: 'A5:1 -:.5 A5:.5 G5:.5 A5:.5 -:1 | F5:1 -:.5 F5:.5 E5:.5 F5:.5 -:1 | D5:.5 E5:.5 F5:.5 G5:.5 A5:.5 B5:.5 C6:1 | B5:2 G5:2 | A5:1 -:.5 A5:.5 G5:.5 A5:.5 C6:1 | D6:1 C6:.5 A5:.5 F5:1 -:1 | E5:.5 F5:.5 G5:.5 E5:.5 D5:1 G5:1 | G5:2 -:2', ch: ['Am', 'Dm', 'G', 'Em', 'Am', 'F', 'Dm7', 'G7'] },
      C: { mel: 'C5:.5 E5:.5 G5:.5 C6:.5 -:2 | B4:.5 D5:.5 G5:.5 B5:.5 -:2 | A4:.5 C5:.5 F5:.5 A5:.5 -:2 | G5:.5 F5:.5 E5:.5 D5:.5 G4:1 -:1', ch: ['C', 'G', 'F', 'G7'] },
      outro: { mel: 'C6:.5 -:.5 G5:.5 -:.5 C5:1 -:1 | -:4', ch: ['C', 'C'] },
    },
    form: [
      { sec: 'intro', e: 1 },
      { sec: 'A', lead: 'square', dbl: [['xylo', 0]], e: 2 },
      { sec: 'B', lead: 'square', e: 2 },
      { sec: 'A', lead: 'trumpet', dbl: [['xylo', 0]], e: 3 },
      { sec: 'C', lead: 'xylo', e: 1 },
      { sec: 'B', lead: 'marimba', dbl: [['square', 0]], e: 2 },
      { sec: 'A', lead: 'square', dbl: [['xylo', 0]], e: 3 },
      { sec: 'C', lead: 'xylo', e: 1, key: 2 },
      { sec: 'A', lead: 'square', dbl: [['xylo', 0], ['trumpet', -12]], e: 3, key: 2 },
      { sec: 'B', lead: 'square', dbl: [['xylo', 0]], e: 3, key: 2 },
      { sec: 'A', lead: 'square', dbl: [['xylo', 0], ['trumpet', -12]], e: 3, key: 2 },
      { sec: 'outro', lead: 'xylo', e: 2, key: 2 },
    ],
  },
  {
    title: 'Templo da Montanha', seed: 66, bpm: 76, bar: 4, style: 'temple', space: 1,
    secs: {
      intro: { ch: ['Dm', 'Dm', 'Eb', 'Dm'] },
      A: { mel: 'D5:2~ Eb5:1 D5:1 | C5:1 A4:1 Bb4:2 | A4:1.5 G4:.5 F4:1 G4:1 | A4:4* | D5:1 F5:1 G5:1.5~ F5:.5 | Eb5:2 D5:2 | C5:1 Bb4:1 A4:1 G4:1 | A4:2 D5:2*', ch: ['Dm', 'Bb', 'F', 'Asus4', 'Dm', 'Eb', 'Cm', 'Dm'] },
      B: { mel: 'F5:3 G5:1 | A5:2 G5:1 F5:1 | Eb5:3 D5:1 | C5:4* | D5:1 Eb5:1 F5:1 A5:1 | Bb5:2 A5:2 | G5:1.5 F5:.5 Eb5:1 C5:1 | D5:4*', ch: ['Bb', 'F', 'Eb', 'Cm', 'Dm', 'Bb', 'Cm', 'Dm'] },
      outro: { ch: ['Dm', 'Eb', 'Dm', 'Dm'] },
    },
    form: [
      { sec: 'intro', e: 0 },
      { sec: 'A', lead: 'erhu', e: 1 },
      { sec: 'B', lead: 'xiao', e: 1 },
      { sec: 'A', lead: 'erhu', e: 2 },
      { sec: 'B', lead: 'xiao', dbl: [['violsec', -12]], e: 3 },
      { sec: 'A', lead: 'erhu', e: 2 },
      { sec: 'outro', e: 0 },
    ],
  },
  {
    title: 'Mercado de Seda', seed: 77, bpm: 126, bar: 4, style: 'festival', space: 0.55,
    secs: {
      intro: { ch: ['A', 'E', 'A', 'E'] },
      A: { mel: 'E5:.5 F#5:.5 A5:1 F#5:.5 E5:.5 C#5:1 | B4:.5 C#5:.5 E5:.5 F#5:.5 E5:2* | A5:.5 B5:.5 C#6:1 B5:.5 A5:.5 F#5:1 | E5:.5 F#5:.5 E5:.5 C#5:.5 B4:2 | C#5:.5 E5:.5 F#5:.5 A5:.5 B5:1 A5:1 | F#5:.5 E5:.5 C#5:.5 E5:.5 F#5:2* | E5:.5 C#5:.5 B4:.5 C#5:.5 E5:.5 F#5:.5 E5:.5 C#5:.5 | A4:2 -:2', ch: ['A', 'E', 'D', 'E', 'A', 'F#m', 'E', 'A'] },
      B: { mel: 'A5:1.5^ B5:.5 C#6:2 | B5:.5 A5:.5 F#5:1 E5:2 | F#5:1 A5:1 B5:1 C#6:.5 B5:.5 | A5:4t | C#6:1.5 B5:.5 A5:1 F#5:1 | E5:1 F#5:.5 E5:.5 C#5:2 | B4:1 C#5:1 E5:1 F#5:1 | E5:4t', ch: ['A', 'D', 'Bm', 'A', 'F#m', 'A', 'E', 'E'] },
      outro: { mel: 'A5:1 E5:1 A4:2 | -:4', ch: ['A', 'A'] },
    },
    form: [
      { sec: 'intro', e: 1 },
      { sec: 'A', lead: 'pipa', e: 2 },
      { sec: 'A', lead: 'dizi', e: 2 },
      { sec: 'B', lead: 'dizi', e: 2 },
      { sec: 'A', lead: 'pipa', dbl: [['dizi', 0]], e: 3 },
      { sec: 'B', lead: 'erhu', tr: -12, e: 2 },
      { sec: 'A', lead: 'erhu', e: 2 },
      { sec: 'B', lead: 'dizi', dbl: [['violsec', -12]], e: 3 },
      { sec: 'A', lead: 'pipa', dbl: [['dizi', 0], ['violsec', -12]], e: 3 },
      { sec: 'outro', lead: 'pipa', e: 2 },
    ],
  },
  {
    title: 'Céu de Lanternas', seed: 88, bpm: 66, bar: 3, style: 'lantern', space: 1,
    secs: {
      intro: { ch: ['Eb', 'Ab', 'Eb', 'Bb'] },
      A: { mel: 'Bb5:1 G5:1 Eb5:1 | F5:2 G5:1 | Ab5:1 G5:1 F5:1 | Eb5:3 | C6:1 Bb5:1 G5:1 | Ab5:1.5 G5:.5 F5:1 | G5:1 F5:1 D5:1 | Bb4:3', ch: ['Eb', 'Bb', 'Ab', 'Eb', 'Cm', 'Fm', 'Bb', 'Bb'] },
      A2: { mel: 'Bb5:1 G5:1 Eb5:1 | F5:2 G5:1 | Ab5:1 G5:1 F5:1 | Eb5:3 | C6:1 Bb5:1 G5:1 | Ab5:1.5 G5:.5 F5:1 | G5:1 F5:1 Bb4:1 | Eb5:3', ch: ['Eb', 'Bb', 'Ab', 'Eb', 'Cm', 'Fm', 'Bb', 'Eb'] },
      B: { mel: 'G5:2 Ab5:1 | Bb5:2 C6:1 | Bb5:1 Ab5:1 G5:1 | F5:3* | Ab5:2 Bb5:1 | C6:1 D6:1 Eb6:1 | D6:1 C6:1 Bb5:1 | Bb5:3*', ch: ['Cm', 'Ab', 'Eb', 'Bb', 'Fm', 'Ab', 'Bb', 'Bb'] },
      outro: { mel: 'Bb5:1 G5:1 Eb5:1 | F5:2 G5:1 | Eb5:3 | -:3', ch: ['Ab', 'Bb', 'Eb', 'Eb'] },
    },
    form: [
      { sec: 'intro', e: 0 },
      { sec: 'A', lead: 'musicbox', e: 0 },
      { sec: 'A2', lead: 'musicbox', e: 1 },
      { sec: 'B', lead: 'xiao', tr: -12, e: 2 },
      { sec: 'A', lead: 'xiao', tr: -12, e: 2, counter: 'harp' },
      { sec: 'A2', lead: 'musicbox', dbl: [['violsec', -12]], e: 2 },
      { sec: 'B', lead: 'xiao', tr: -12, dbl: [['violsec', -12]], e: 3 },
      { sec: 'A2', lead: 'musicbox', e: 1 },
      { sec: 'outro', lead: 'musicbox', e: 0 },
    ],
  },
  {
    title: 'Caverna de Cristal', seed: 99, bpm: 100, bar: 4, style: 'cave', space: 0.95,
    secs: {
      intro: { ch: ['Am', 'Am', 'F', 'E'] },
      A: { mel: 'E5:1.5 C5:.5 A4:1 B4:1 | C5:1 D5:1 E5:2 | F5:1.5 E5:.5 D5:1 C5:1 | B4:3 -:1 | E5:1 A5:1 G5:1 E5:1 | F5:1.5 E5:.5 D5:2 | C5:1 B4:1 A4:1 G#4:1 | A4:3 -:1', ch: ['Am', 'C', 'Dm', 'E', 'Am', 'Dm', 'E', 'Am'] },
      B: { mel: 'C6:2 B5:1 A5:1 | G5:2 E5:2 | F5:1 G5:1 A5:1 B5:1 | C6:3 -:1 | D6:1.5 C6:.5 B5:1 A5:1 | G#5:2 E5:2 | A5:1 B5:1 C6:1 D6:1 | E6:2 -:2', ch: ['F', 'C', 'G', 'C', 'Dm', 'E', 'Am', 'E'] },
      outro: { mel: 'E5:1.5 C5:.5 A4:1 B4:1 | A4:4 | -:4 | -:4', ch: ['Am', 'E', 'Am', 'Am'] },
    },
    form: [
      { sec: 'intro', e: 0 },
      { sec: 'A', lead: 'musicbox', e: 1 },
      { sec: 'A', lead: 'ocarina', e: 2 },
      { sec: 'B', lead: 'dizi', e: 2 },
      { sec: 'A', lead: 'ocarina', dbl: [['musicbox', 12]], e: 2 },
      { sec: 'B', lead: 'dizi', dbl: [['violsec', -12]], e: 3 },
      { sec: 'A', lead: 'musicbox', e: 1 },
      { sec: 'outro', lead: 'musicbox', e: 0 },
    ],
  },
  {
    title: 'Lenda do Dragão', seed: 110, bpm: 108, bar: 4, style: 'epic', space: 0.8,
    secs: {
      intro: { ch: ['Em', 'Em', 'C', 'D'] },
      A: { mel: 'E5:1 G5:.5 A5:.5 B5:2~ | A5:.5 G5:.5 E5:1 D5:2 | E5:1 G5:.5 A5:.5 B5:1 D6:1 | B5:4* | E6:1.5 D6:.5 B5:1 A5:1 | G5:1 A5:.5 G5:.5 E5:2~ | D5:1 E5:.5 G5:.5 A5:1 B5:1 | E5:4*', ch: ['Em', 'D', 'Em', 'G', 'C', 'Em', 'D', 'Em'] },
      B: { mel: 'G4:2 A4:1 B4:1 | D5:2 B4:2 | C5:1.5 B4:.5 A4:1 G4:1 | A4:4 | B4:2 C5:1 D5:1 | E5:2 D5:1 B4:1 | A4:1 B4:1 C5:1 A4:1 | B4:4', ch: ['C', 'G', 'Am', 'D', 'G', 'C', 'Am', 'B'] },
      outro: { mel: 'E5:1 G5:.5 A5:.5 B5:2 | E5:4*', ch: ['Em', 'Em'] },
    },
    form: [
      { sec: 'intro', e: 1 },
      { sec: 'A', lead: 'erhu', e: 2 },
      { sec: 'B', lead: 'hornsec', e: 2 },
      { sec: 'A', lead: 'xiao', tr: -12, e: 1 },
      { sec: 'B', lead: 'hornsec', dbl: [['violsec', 12]], e: 2 },
      { sec: 'A', lead: 'erhu', dbl: [['violsec', 0]], e: 3 },
      { sec: 'B', lead: 'hornsec', dbl: [['violsec', 12], ['trumpet', 12]], e: 3 },
      { sec: 'A', lead: 'erhu', dbl: [['violsec', 0], ['dizi', 0]], e: 3 },
      { sec: 'outro', lead: 'erhu', dbl: [['violsec', 0]], e: 3 },
    ],
  },
  {
    // laço contínuo de ~3 min: guqin, silêncio, resposta da xiao (ver guqinLoop.ts)
    title: 'Névoa no Vale', seed: 121, bpm: 58, bar: 4, style: 'temple', space: 1, secs: {}, form: [],
    custom: renderGuqinLoop, kbps: 96,
  },
];

// ------------------------------------------------------------------ síntese
function render(T: Track) {
  const r = new Rng(T.seed);
  const spb = 60 / T.bpm;
  let bars = 0;
  for (const p of T.form) bars += T.secs[p.sec].ch.length;
  const dur = bars * T.bar * spb + 8;
  const mix = new Mix(Math.floor(dur * SR));
  const smp = (beat: number, jit = 0.006) => Math.max(0, Math.floor((beat * spb + 0.35 + r.range(-jit, jit)) * SR));
  const sendK = 0.55 + 0.5 * T.space;
  const add = (sig: Float32Array, beat: number, g: number, pan: number, send: number, jit = 0.006) =>
    mix.add(sig, smp(beat, jit), g, Math.max(-1, Math.min(1, pan)), send * sendK);

  // ---------------------------------------------------------------- vozes solistas
  const WIND: Partial<Record<Lead, LineKind>> = { dizi: 'dizi', xiao: 'xiao', erhu: 'erhu', cello: 'cello', ocarina: 'ocarina', trumpet: 'trumpet', square: 'square', hornsec: 'horn', violsec: 'violins' };
  const LEAD_G: Partial<Record<Lead, number>> = { dizi: 0.55, xiao: 0.62, erhu: 0.6, ocarina: 0.6, trumpet: 0.5, square: 0.32, hornsec: 0.62, violsec: 0.42, guzheng: 0.62, pipa: 0.55, piano: 0.75, harp: 0.5, musicbox: 0.42, marimba: 0.6, xylo: 0.5, cello: 0.6 };
  function playLead(inst: Lead, ns: N[], at: number, gMul = 1, pan = 0) {
    const g = (LEAD_G[inst] ?? 0.5) * gMul;
    const kind = WIND[inst];
    if (kind) {
      // frases ligadas: separa nas pausas
      let grp: N[] = [];
      const flush = () => {
        if (!grp.length) return;
        const t0 = grp[0].t;
        const ln: LineNote[] = grp.map((n, k) => {
          const nx = grp[k + 1];
          const staccato = inst === 'square' || inst === 'trumpet' ? 0.86 : 1;
          const d = (nx ? (nx.t - n.t) * staccato : n.d * 0.95) * spb;
          const flute = inst === 'dizi' || inst === 'xiao';
          return {
            t: (n.t - t0) * spb,
            d: Math.max(0.08, d),
            f: mtof(n.p),
            v: n.v,
            slide: n.orn.includes('~') && inst !== 'square' ? -2 : undefined,
            grace: n.orn.includes('^') ? 2 : undefined,
            trill: n.orn.includes('t') || (n.orn.includes('*') && flute) ? 2 : undefined,
          };
        });
        const sig = inst === 'hornsec' ? section('horn', ln, 3, 8) : inst === 'violsec' ? section('violins', ln, 6, 10) : line(kind, ln);
        add(sig, at + t0, g, pan, inst === 'square' ? 0.25 : 0.55);
        grp = [];
      };
      for (const n of ns) {
        const last = grp[grp.length - 1];
        if (last && (n.t - (last.t + last.d) > 0.2 || n.t - grp[0].t > 28)) flush();
        grp.push(n);
      }
      flush();
      return;
    }
    for (const n of ns) {
      const f = mtof(n.p);
      const long = n.d * spb;
      const t = at + n.t;
      if (n.orn.includes('^') && (inst === 'guzheng' || inst === 'pipa' || inst === 'harp')) add(pluck(mtof(n.p + 2), { decay: 0.3, bright: 0.7, max: 0.2 }), t - 0.12, g * 0.5, pan, 0.5);
      switch (inst) {
        case 'guzheng':
        case 'pipa':
          if (n.orn.includes('*') && long > 0.8) {
            // tremolo: o dedo repete a nota, mais leve no meio
            const rate = inst === 'pipa' ? 12 : 10;
            const cnt = Math.floor(long * rate);
            for (let j = 0; j < cnt; j++) add(pluck(f, { decay: 0.45, bright: 0.8, max: 0.3 }), t + j / rate / spb, g * n.v * (j ? 0.4 + 0.25 * Math.sin((Math.PI * j) / cnt) : 0.95), pan, 0.5, 0.002);
          } else {
            const bend = n.orn.includes('~') && inst === 'guzheng';
            add(pluck(bend ? mtof(n.p - 2) : f, { decay: inst === 'pipa' ? 0.8 : 2.2, bright: inst === 'pipa' ? 0.95 : 0.85, vib: long > 0.7 ? 0.013 : 0, bend: bend ? 2 : 0, max: long + 1.5 }), t, g * n.v, pan, 0.5);
          }
          break;
        case 'piano':
          add(piano(f, n.v, long + 2.2), t, g * n.v, pan, 0.5);
          break;
        case 'harp':
          add(pluck(f, { decay: 1.6, bright: 0.65, harp: true, max: long + 1.8 }), t, g * n.v, pan, 0.55);
          break;
        case 'musicbox':
          add(musicBox(f), t, g * n.v, pan, 0.6);
          break;
        case 'marimba':
        case 'xylo':
          if (inst === 'marimba' && long >= 1) for (let j = 0; j < long * 8; j++) add(marimba(f, 0.6), t + j / 8 / spb, g * n.v * 0.6, pan, 0.4, 0.002);
          else add(marimba(f, n.v, inst === 'xylo'), t, g * n.v, pan, 0.35);
          break;
      }
    }
  }

  // ---------------------------------------------------------------- acompanhamento por compasso
  type Ctx = { c: Chord; nx: Chord; b0: number; e: number; first: boolean; bi: number; secBars: number };
  let voicing = [55, 59, 62];
  const voice = (c: Chord, lo = 50, hi = 70) => {
    const vo = c.pcs.slice(0, 3).map((pc) => {
      let best = 0, bd = 99;
      for (let m = lo; m <= hi; m++) if (m % 12 === pc) for (const v of voicing) if (Math.abs(m - v) < bd) (bd = Math.abs(m - v)), (best = m);
      return best;
    }).sort((a, b) => a - b);
    voicing = vo;
    return vo;
  };
  const B = T.bar;
  const strings = (x: Ctx, g: number, bright = 0.4) => add(pad(voice(x.c).map(mtof), B * spb, bright), x.b0, g, -0.2, 0.75);
  const choirOn = (x: Ctx, g: number, vowel: 'a' | 'o' | 'u') => add(choir(voicing.map((p) => mtof(p < 57 ? p + 12 : p)), B * spb, vowel), x.b0, g, 0.15, 0.9);
  const cello = (x: Ctx, g: number, d = B) => {
    const p = rootIn(x.c, 36);
    add(section('bass', [{ t: 0, d: d * spb, f: mtof(p), v: 0.8 }], 2, 6), x.b0, g, -0.05, 0.35);
    add(sub(mtof(p), d * spb), x.b0, g * 0.3, 0, 0);
  };
  const harpArp = (x: Ctx, step: number, g: number, lo = 50, hi = 81) => {
    const ts = tones(x.c, lo, hi).slice(0, 6);
    const seq = [...ts, ...ts.slice(1, -1).reverse()];
    for (let k = 0; k < B / step; k++) {
      const p = seq[k % seq.length];
      add(pluck(mtof(p), { decay: 1.5, bright: 0.6, harp: true, max: step * spb * 2 + 1.2 }), x.b0 + k * step, g * (k ? 0.75 : 1), 0.3 + (p - 66) / 50, 0.6);
    }
  };
  const gliss = (x: Ctx, g: number, beat = -1) => {
    const ts: number[] = [];
    for (let m = 55; m < 92 && ts.length < 11; m++) if ([0, 2, 4, 7, 9].includes((m - x.c.root + 120) % 12)) ts.push(m);
    ts.forEach((p, k) => add(pluck(mtof(p), { decay: 1.1, bright: 0.7, max: 2 }), x.b0 + beat + (k * 0.075) / spb, g * (0.5 + k * 0.05), -0.4 + k * 0.07, 0.6, 0));
  };

  const STYLE: Record<Style, (x: Ctx) => void> = {
    teagarden: (x) => {
      // cítara ondulando pela pentatônica do acorde, gotas d'água (caixinha), cordas e violoncelo suaves
      const pent: number[] = [];
      for (let m = 50; m < 80; m++) if ([0, 2, 4, 7, 9].includes((m - x.c.root + 120) % 12)) pent.push(m);
      const step = x.e === 0 ? 1 : 0.5;
      const n = B / step;
      for (let k = 0; k < n; k++) {
        const i = k < n / 2 ? k : n - k;
        const p = pent[Math.min(pent.length - 1, i * 2 + (k % 2))];
        add(pluck(mtof(p), { decay: 1.4, bright: 0.55, max: 1.6 }), x.b0 + k * step, 0.22 * (k ? 0.8 : 1), -0.35 + (p - 60) / 60, 0.6);
      }
      if (x.e >= 1) strings(x, 0.13 + 0.05 * x.e, 0.3);
      if (x.e >= 1 && (x.first || x.c.root !== x.nx.root || x.bi % 2 === 0)) cello(x, 0.28);
      for (let k = 0; k < 2; k++) if (r.next() < 0.45) add(musicBox(mtof(pent[pent.length - 1 - r.int(0, 3)] + 12)), x.b0 + r.int(0, B * 2 - 1) / 2, 0.07, r.range(-0.6, 0.6), 0.9);
      if (x.first) gliss(x, 0.35);
    },
    waltz: (x) => {
      // piano em valsa (baixo no 1, acorde no 2 e no 3)
      const root = rootIn(x.c, 38);
      add(piano(mtof(root), 0.7, B * spb), x.b0, 0.55, -0.1, 0.45);
      const vo = voice(x.c, 55, 72);
      for (const k of [1, 2]) for (const p of vo) add(piano(mtof(p), 0.45, spb * 0.9), x.b0 + k, 0.22, 0.1, 0.45);
      if (x.e >= 2) add(pad(vo.map(mtof), B * spb, 0.35), x.b0, 0.12 + 0.04 * x.e, -0.25, 0.75);
      if (x.e >= 2) cello(x, 0.22);
      if (x.e >= 3) harpArp(x, 0.5, 0.18, 62, 86);
      if (x.first && x.e >= 2) add(swell(spb * 2, 1), x.b0 - 2, 0.06, 0, 0.6);
    },
    pastoral: (x) => {
      // 6/8: pizzicato no 1 e no 4, harpa em colcheias quebradas, chocalho leve, cordas
      const root = rootIn(x.c, 43);
      add(pizz(mtof(root)), x.b0, 0.5, -0.1, 0.3);
      add(pizz(mtof(root + 7)), x.b0 + 3, 0.42, -0.1, 0.3);
      const ts = tones(x.c, 55, 79);
      [0, 2, 1, 3, 2, 1].forEach((i, k) => add(pluck(mtof(ts[Math.min(ts.length - 1, i)]), { decay: 1.2, bright: 0.6, harp: true, max: 1.4 }), x.b0 + k, 0.2 * (k % 3 ? 0.75 : 1), 0.35, 0.5));
      if (x.e >= 1) for (const k of [2, 5]) add(hat(0.6, false, true), x.b0 + k, 0.12, 0.4, 0.3);
      if (x.e >= 2) add(pad(voice(x.c).map(mtof), B * spb, 0.35), x.b0, 0.13, -0.25, 0.7);
      if (x.e >= 3) {
        add(frameDrum(0.8), x.b0, 0.3, 0, 0.3);
        if (x.bi % 2) add(frameDrum(0.5), x.b0 + 4, 0.2, 0, 0.3);
      }
    },
    march: (x) => {
      const root = rootIn(x.c, 36);
      // cordas em staccato (colcheias) e tímpanos
      for (let k = 0; k < 8; k++) add(section('spic', [{ t: 0, d: spb * 0.4, f: mtof(root + 12 + (k % 4 === 3 ? 7 : 0)), v: k % 2 ? 0.6 : 0.85 }], 3, 7), x.b0 + k * 0.5, 0.16 + 0.03 * x.e, 0.2, 0.4, 0.003);
      const tp = root < 41 ? root + 12 : root;
      add(timpani(mtof(tp)), x.b0, 0.5, 0, 0.35);
      if (x.e >= 2) add(timpani(mtof(tp - 5)), x.b0 + 2, 0.4, 0, 0.35);
      // caixa: marcha com rufo no fim da frase
      const sn = x.bi % 4 === 3 ? [0, 1, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75] : [1, 1.75, 3, 3.5];
      if (x.e >= 1) for (const s of sn) add(snare(s % 1 ? 0.55 : 0.8), x.b0 + s, 0.22, 0.1, 0.3, 0.003);
      if (x.e >= 2) {
        add(pad(voice(x.c).map(mtof), B * spb, 0.5), x.b0, 0.14, -0.25, 0.7);
        if (x.first || x.c.root !== x.nx.root) add(section('horn', [{ t: 0, d: spb * 0.9, f: mtof(voicing[0]), v: 0.9 }], 3, 8), x.b0, 0.25, -0.3, 0.5);
        cello(x, 0.25);
      }
      if (x.e >= 3 && x.first) add(gong(0.6), x.b0, 0.25, 0, 0.6);
      if (x.bi === x.secBars - 1 && x.e >= 1) add(swell(spb * 2, 1), x.b0 + 2, 0.12, 0, 0.6);
    },
    bouncy: (x) => {
      // baixo saltitante (fundamental/quinta), acordes no contratempo, chimbal, caixa no 2 e no 4
      const root = rootIn(x.c, 36);
      [root, root + 7, root + 12, root + 7].forEach((p, k) => {
        add(pizz(mtof(p), 0.9), x.b0 + k, 0.5, -0.05, 0.15, 0.003);
        add(sub(mtof(p), spb * 0.45), x.b0 + k, 0.22, 0, 0, 0.003);
      });
      const vo = voice(x.c, 57, 74);
      for (const k of [0.5, 1.5, 2.5, 3.5]) for (const p of vo) add(piano(mtof(p), 0.55, spb * 0.35), x.b0 + k, 0.15, 0.2, 0.2, 0.003);
      if (x.e >= 1) for (let k = 0; k < 8; k++) add(hat(k % 2 ? 0.5 : 0.8), x.b0 + k * 0.5, 0.12, 0.35, 0.1, 0.002);
      if (x.e >= 2) {
        add(taiko(0.6, 0.7), x.b0, 0.35, 0, 0.1);
        add(taiko(0.5, 0.7), x.b0 + 2, 0.3, 0, 0.1);
        add(snare(0.7), x.b0 + 1, 0.16, 0.05, 0.15);
        add(snare(0.7), x.b0 + 3, 0.16, 0.05, 0.15);
      }
      if (x.e >= 3 && x.bi % 2 === 1) add(woodblock(0.8, 1300), x.b0 + 3.5, 0.18, -0.3, 0.2);
      if (x.bi === x.secBars - 1 && x.e >= 2) add(hat(0.8, true), x.b0 + 3.5, 0.12, 0.3, 0.2);
    },
    temple: (x) => {
      // bordão grave (fundamental + quinta), pulsação baixa, sinos esparsos, gongo
      const root = rootIn(x.c, 38);
      add(pad([mtof(root), mtof(root + 7), mtof(root + 12)], B * spb, 0.2), x.b0, 0.2, 0, 0.7);
      for (let k = 0; k < 4; k++) add(section('spic', [{ t: 0, d: spb * 0.6, f: mtof(root), v: k ? 0.5 : 0.8 }], 2, 6), x.b0 + k, 0.13 + 0.03 * x.e, -0.15, 0.5);
      if (r.next() < 0.35) add(bell(mtof(tones(x.c, 74, 88)[r.int(0, 2)]), 4), x.b0 + r.int(0, 3), 0.06, r.range(-0.5, 0.5), 0.9);
      if (x.first) add(gong(0.7), x.b0, x.e >= 2 ? 0.28 : 0.18, 0, 0.8);
      if (x.e >= 2) {
        add(pad(voice(x.c).map(mtof), B * spb, 0.35), x.b0, 0.13, -0.25, 0.75);
        choirOn(x, 0.14 + 0.06 * (x.e - 2), x.e >= 3 ? 'a' : 'u');
        if (x.bi % 2 === 0) add(taiko(0.8, 1.2), x.b0, 0.35, 0, 0.5);
      }
    },
    festival: (x) => {
      // pipa em rasgueado no contratempo, bloco de madeira, tambor, baixo curto
      const root = rootIn(x.c, 40);
      add(section('bass', [{ t: 0, d: spb * 0.8, f: mtof(root), v: 0.8 }], 2, 6), x.b0, 0.3, -0.05, 0.3);
      add(section('bass', [{ t: 0, d: spb * 0.8, f: mtof(root + 7), v: 0.7 }], 2, 6), x.b0 + 2, 0.26, -0.05, 0.3);
      const vo = tones(x.c, 60, 76).slice(0, 3);
      for (const k of [0.5, 1.5, 2.5, 3.5]) vo.forEach((p, j) => add(pluck(mtof(p), { decay: 0.4, bright: 0.9, max: 0.4 }), x.b0 + k + (j * 0.02) / spb, 0.12, -0.3, 0.35, 0.002));
      if (x.e >= 1) for (let k = 0; k < 8; k++) add(woodblock(k % 2 ? 0.5 : 0.8, 1050), x.b0 + k * 0.5, 0.1, 0.35, 0.2, 0.002);
      if (x.e >= 2) {
        add(frameDrum(0.9), x.b0, 0.35, 0, 0.3);
        add(frameDrum(0.6), x.b0 + 2, 0.28, 0, 0.3);
        if (x.bi % 2) add(frameDrum(0.5), x.b0 + 3.5, 0.2, 0, 0.3);
      }
      if (x.e >= 3) add(pad(voice(x.c).map(mtof), B * spb, 0.5), x.b0, 0.12, -0.25, 0.7);
      if (x.first && x.e >= 2) add(gong(0.4), x.b0, 0.15, 0.2, 0.6);
    },
    lantern: (x) => {
      // harpa em semínimas (3/4), cordas e violoncelo bem suaves
      const ts = tones(x.c, 50, 72);
      [0, 2, 1].forEach((i, k) => add(pluck(mtof(ts[Math.min(ts.length - 1, i + (k === 1 ? 1 : 0))]), { decay: 1.8, bright: 0.5, harp: true, max: 2.4 }), x.b0 + k, 0.2, 0.3, 0.65));
      add(pad(voice(x.c).map(mtof), B * spb, 0.25), x.b0, 0.1 + 0.04 * x.e, -0.25, 0.8);
      if (x.e >= 1) cello(x, 0.2);
      if (x.e >= 3) choirOn(x, 0.12, 'u');
      if (x.first) add(bell(mtof(tones(x.c, 79, 91)[0]), 4), x.b0, 0.08, 0.4, 0.9);
    },
    cave: (x) => {
      // marimba em ostinato de colcheias, pizzicato, chocalho, cordas e harpa nos trechos fortes
      const ts = tones(x.c, 57, 81);
      [0, 2, 3, 2, 4, 2, 3, 1].forEach((i, k) => add(marimba(mtof(ts[Math.min(ts.length - 1, i)]), k % 2 ? 0.55 : 0.8), x.b0 + k * 0.5, 0.2, -0.25, 0.5, 0.002));
      const root = rootIn(x.c, 40);
      add(pizz(mtof(root)), x.b0, 0.45, 0, 0.35);
      add(pizz(mtof(root + 7)), x.b0 + 2.5, 0.35, 0, 0.35);
      if (x.e >= 1) for (let k = 0; k < 8; k++) add(hat(k % 2 ? 0.45 : 0.7, false, true), x.b0 + k * 0.5, 0.08, 0.4, 0.3, 0.002);
      if (x.e >= 2) add(pad(voice(x.c).map(mtof), B * spb, 0.3), x.b0, 0.13, 0.2, 0.75);
      if (x.e >= 3) {
        add(frameDrum(0.7), x.b0, 0.25, 0, 0.4);
        if (x.first) gliss(x, 0.3);
      }
      if (r.next() < 0.3) add(musicBox(mtof(ts[ts.length - 1] + 12)), x.b0 + 3.5, 0.05, 0.5, 0.95);
    },
    epic: (x) => {
      // ostinato de cordas, taikos, coro e gongo no clímax
      const root = rootIn(x.c, 36);
      for (let k = 0; k < 8; k++) add(section('spic', [{ t: 0, d: spb * 0.35, f: mtof(root + 12 + (k === 6 ? 7 : k === 7 ? 10 : 0)), v: k % 2 ? 0.6 : 0.9 }], 3, 8), x.b0 + k * 0.5, 0.15 + 0.03 * x.e, 0.2, 0.4, 0.003);
      const tk = x.e >= 3 ? [0, 0.75, 1.5, 2, 2.75, 3.5] : x.e >= 2 ? [0, 1.5, 2, 3.5] : [0, 2];
      for (const s of tk) add(taiko(s % 1 ? 0.6 : 0.95, 1.15), x.b0 + s, 0.45, 0, 0.35, 0.003);
      if (x.bi === x.secBars - 1 && x.e >= 2) for (let k = 0; k < 8; k++) add(frameDrum(0.4 + k * 0.07), x.b0 + 2 + k * 0.25, 0.25, 0, 0.3, 0.002);
      if (x.e >= 2) {
        add(pad(voice(x.c).map(mtof), B * spb, 0.5), x.b0, 0.15, -0.25, 0.7);
        cello(x, 0.28);
      }
      if (x.e >= 3) choirOn(x, 0.16, 'a');
      if (x.first && x.e >= 2) add(gong(0.8), x.b0, 0.3, 0, 0.7);
      if (x.bi === x.secBars - 1) add(swell(spb * 2, 1), x.b0 + 2, 0.12, 0, 0.6);
    },
  };

  // ---------------------------------------------------------------- percorre a forma
  const shift = (c: Chord, k: number): Chord => (k ? { root: (c.root + k) % 12, pcs: c.pcs.map((p) => (p + k) % 12) } : c);
  const allChords: Chord[] = [];
  for (const p of T.form) for (const s of T.secs[p.sec].ch) allChords.push(shift(chord(s), p.key ?? 0));
  let beat = 0;
  let ci = 0;
  for (const p of T.form) {
    const sec = T.secs[p.sec];
    const key = p.key ?? 0;
    const notes = sec.mel ? mel(sec.mel, T.bar) : [];
    if (p.lead && notes.length) {
      playLead(p.lead, notes.map((n) => ({ ...n, p: n.p + key + (p.tr ?? 0) })), beat, 1, 0);
      for (const [inst, o] of p.dbl ?? []) playLead(inst, notes.map((n) => ({ ...n, p: n.p + key + o, orn: inst === 'violsec' ? '' : n.orn })), beat, 0.55, inst === 'violsec' ? 0.25 : -0.2);
    }
    sec.ch.forEach((_, bi) => {
      const x: Ctx = { c: allChords[ci], nx: allChords[Math.min(allChords.length - 1, ci + 1)], b0: beat + bi * T.bar, e: p.e, first: bi === 0, bi, secBars: sec.ch.length };
      STYLE[T.style](x);
      // contracanto sustentado em notas do acorde (a cada 2 compassos)
      if (p.counter && bi % 2 === 0) {
        const ts = tones(x.c, 60, 76);
        const plucked = p.counter === 'guzheng' || p.counter === 'harp';
        playLead(p.counter, [{ t: 0, d: T.bar * 2 - 0.5, p: ts[(bi / 2 + 1) % ts.length], v: 0.55, orn: '' }], x.b0 + (plucked ? 0 : 0.5), 0.5, -0.3);
        if (plucked) playLead(p.counter, [{ t: 0, d: 2, p: ts[(bi / 2 + 2) % ts.length], v: 0.5, orn: '' }], x.b0 + T.bar, 0.45, -0.3);
      }
      ci++;
    });
    beat += sec.ch.length * T.bar;
  }

  // ---------------------------------------------------------------- reverberação e masterização
  const [wl, wr] = reverb(mix.sendL, mix.sendR, 0.84 + 0.11 * T.space, 0.26, 0.04);
  const L = new Float32Array(mix.len), R = new Float32Array(mix.len);
  const hl = Biquad.hp(32), hr = Biquad.hp(32);
  const al = Biquad.peak(8000, 0.6, 2.5), ar = Biquad.peak(8000, 0.6, 2.5);
  for (let i = 0; i < mix.len; i++) {
    L[i] = al.run(hl.run(mix.L[i] + wl[i] * 1.2));
    R[i] = ar.run(hr.run(mix.R[i] + wr[i] * 1.2));
  }
  let ss = 0;
  for (let i = 0; i < mix.len; i++) ss += L[i] * L[i] + R[i] * R[i];
  const k = 0.105 / (Math.sqrt(ss / (2 * mix.len)) || 1);
  const thr = 0.72;
  const lim = (x: number) => {
    const a = Math.abs(x);
    return a < thr ? x : Math.sign(x) * (thr + (1 - thr) * Math.tanh((a - thr) / (1 - thr)));
  };
  // corta o silêncio do fim (depois que a reverberação cai) e faz um fade curto
  let end = mix.len;
  while (end > SR && Math.abs(L[end - 1] * k) < 0.0008 && Math.abs(R[end - 1] * k) < 0.0008) end--;
  end = Math.min(mix.len, end + Math.floor(0.3 * SR));
  const fo = 2 * SR;
  const oL = new Float32Array(end), oR = new Float32Array(end);
  for (let i = 0; i < end; i++) {
    const f = Math.min(1, i / (0.2 * SR)) * Math.min(1, (end - i) / fo);
    oL[i] = lim(L[i] * k) * f * 0.97;
    oR[i] = lim(R[i] * k) * f * 0.97;
  }
  return [oL, oR, bars] as const;
}

function wav(path: string, L: Float32Array, R: Float32Array) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  let s = 99991;
  const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  for (let i = 0; i < n; i++) {
    const d = (rnd() - rnd()) / 32768;
    b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((L[i] + d) * 32767))), 44 + i * 4);
    b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((R[i] + d) * 32767))), 46 + i * 4);
  }
  writeFileSync(path, b);
}

// ------------------------------------------------------------------ principal
const OUT = join(process.cwd(), 'public', 'music');
const TMP = join(process.cwd(), '.cache', 'music');
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });
const only = process.argv.slice(2).map(Number).filter((x) => x > 0);
// confere toda a notação antes de sintetizar
for (const T of TRACKS)
  for (const [name, s] of Object.entries(T.secs)) {
    s.ch.forEach(chord);
    if (s.mel) {
      mel(s.mel, T.bar);
      if (s.mel.split('|').length !== s.ch.length) throw new Error(`${T.title}/${name}: ${s.mel.split('|').length} compassos de melodia × ${s.ch.length} acordes`);
    }
  }
const idxPath = join(OUT, 'index.json');
const prev: { file: string; title: string; dur: number }[] = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')).tracks : [];
const index = TRACKS.map((T, i) => prev.find((p) => p.title === T.title) ?? { file: `musica_${String(i + 1).padStart(2, '0')}.ogg`, title: T.title, dur: 0 });
TRACKS.forEach((T, i) => {
  if (only.length && !only.includes(i + 1)) return;
  const t0 = Date.now();
  const [L, R, bars] = T.custom ? T.custom() : render(T);
  const file = `musica_${String(i + 1).padStart(2, '0')}.ogg`;
  const w = join(TMP, file.replace('.ogg', '.wav'));
  wav(w, L, R);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-c:a', 'libopus', '-b:a', `${T.kbps ?? 64}k`, '-vbr', 'on', '-application', 'audio', join(OUT, file)]);
  if (!process.env.WAV) unlinkSync(w);
  index[i] = { file, title: T.title, dur: Math.round(L.length / SR) };
  console.log(`${i + 1}. ${T.title} — ${bars} compassos, ${Math.round(L.length / SR)} s (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
});
// remove arquivos da trilha anterior que não estão mais no índice
for (const f of readdirSync(OUT)) if (f.endsWith('.ogg') && !index.some((x) => x.file === f)) unlinkSync(join(OUT, f));
writeFileSync(idxPath, JSON.stringify({ tracks: index }, null, 1));
