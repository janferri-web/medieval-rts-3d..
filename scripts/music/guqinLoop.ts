/**
 * "Névoa no Vale" — faixa de exploração em laço contínuo (~3 min, 58 BPM, sem fade).
 *
 * Ideia: três notas suaves de guqin deixadas soando, silêncio de alguns tempos, a flauta xiao,
 * grave e soprada, responde com uma frase curta descendente, outro silêncio. Cinco trocas assim
 * por passagem (modo yu em Ré: Ré Fá Sol Lá Dó), sobre um leito denso e baixinho (contrabaixos,
 * cordas, coro, ar, cordas agudas, sinos, gongo e taiko distantes). A segunda passagem é idêntica
 * à primeira; só a última nota da flauta muda (Mi suspenso → Ré, a resposta).
 *
 * Laço sem emenda: tudo é renderizado uma vez num buffer maior que o laço; reverberação e filtros
 * (lineares) correm no buffer inteiro e as caudas que passam do fim são somadas ao começo — é a
 * mesma coisa que tocar o laço para sempre. Sem fade de entrada nem de saída.
 */
import { SR, mtof, Mix, Biquad, line, section, pad, choir, bell, taiko, gong, reverb, sub, pluck, guqin, air, type LineNote } from './synth';

const BPM = 58;
const SPB = 60 / BPM;
const BAR = 4;
const EX = 16; // tempos por troca (4 compassos)
const PASS_BEATS = 5 * EX + 2 * BAR; // 5 trocas + 2 compassos de respiro = 22 compassos
const LOOP_BEATS = 2 * PASS_BEATS; // 44 compassos ≈ 182 s

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const m = (s: string) => {
  const r = /^([A-G])(b?)(\d)$/.exec(s)!;
  return 12 * (Number(r[3]) + 1) + NOTE[r[1]] - (r[2] ? 1 : 0);
};

// ------------------------------------------------------------------ material
/** guqin: [tempo, nota, técnica] — o: corda solta, h: harmônico, v: vibrato, sN: desliza N semitons */
type Q = [number, string, string];
const GUQIN: Q[][] = [
  [[0, 'D2', 'o'], [1.5, 'A2', 'o'], [3, 'D4', 'h']],
  [[0, 'F2', 'o'], [1.5, 'C3', 's-2'], [3, 'A3', 'h']],
  [[0, 'G2', 'o'], [1, 'D3', 'v'], [3, 'C4', 'h']],
  [[0, 'F2', 'o'], [1.5, 'C3', 'o'], [3, 'G3', 's-2v']],
  [[0, 'D2', 'o'], [1.5, 'A2', 'o'], [3, 'F3', 's-3v']],
];
/** xiao: início (tempo) e frase "NOTA:dur" com ~ (entra deslizando) e ^ (apojatura) */
const XIAO: [number, string][] = [
  [7.5, 'A4:1.5~ G4:.5 F4:1 D4:3'],
  [7.5, 'C5:1 A4:1 G4:2.5'],
  [8, 'D5:1.5^ C5:.5 A4:1 G4:2.5'],
  [7.5, 'C5:.75 A4:.75 G4:1.5 F4:2.5'],
  [8, 'A4:1.5~ G4:.5 F4:1 LAST:4'],
];
/** última nota da flauta em cada passagem: pergunta (Mi) e resposta (Ré) */
const LAST = ['E4', 'D4'];

/** leito: por meia troca (2 compassos) — baixo e voicing das cordas */
const BED: [string, number[]][] = [
  ['D2', [50, 57, 64, 65]], ['D2', [50, 57, 62, 65]], // Rém(add9) → Rém
  ['Bb1', [50, 57, 60, 65]], ['Bb1', [50, 57, 62, 65]], // Si♭maj7(add9)
  ['G1', [50, 55, 58, 65]], ['C2', [50, 55, 60, 67]], // Solm7 → Dó sus2
  ['F2', [53, 57, 60, 67]], ['A1', [52, 57, 60, 67]], // Fá(add9) → Lám7
  ['Bb1', [50, 57, 60, 65]], ['D2', [50, 57, 60, 65]], // Si♭maj7 → Rém7 (Mi = 9ª, Ré = fundamental)
  ['G1', [50, 53, 57, 58]], ['A1', [50, 52, 57, 64]], // respiro: Solm9 → Lá sus4 → volta a Rém
];
/** linha das cordas agudas (sustentadas, bem baixas), por meia troca a partir da troca 3 */
const HIGH = ['D6', 'C6', 'C6', 'E6', 'D6', 'C6', 'A5', 'A5'];

// ------------------------------------------------------------------ renderização
export function renderGuqinLoop() {
  const loopLen = Math.round(LOOP_BEATS * SPB * SR);
  const TAIL = 24 * SR;
  const mix = new Mix(loopLen + TAIL);
  // eventos antes do início caem no fim do laço (que volta ao começo)
  const at = (beat: number) => Math.round((beat < 0 ? beat + LOOP_BEATS : beat) * SPB * SR);
  const add = (sig: Float32Array, beat: number, g: number, pan: number, send: number) => mix.add(sig, at(beat), g, pan, send);

  for (let pass = 0; pass < 2; pass++) {
    const p0 = pass * PASS_BEATS;
    for (let ex = 0; ex < 5; ex++) {
      const b0 = p0 + ex * EX;
      // --- três notas de guqin, deixadas soando
      GUQIN[ex].forEach(([t, nm, tech], k) => {
        const sl = /s(-?\d)/.exec(tech);
        const sig = guqin(mtof(m(nm)), { v: k === 2 ? 0.7 : 0.85, harm: tech === 'h', vib: tech.includes('v'), slide: sl ? Number(sl[1]) : 0, dur: tech === 'h' ? 7 : 9.5 });
        add(sig, b0 + t, tech === 'h' ? 0.5 : 0.78, -0.18 + k * 0.06, 0.5);
      });
      // --- resposta da xiao, com eco espaçoso
      const [x0, src] = XIAO[ex];
      let t = 0;
      const notes: LineNote[] = [];
      for (const tok of src.split(' ')) {
        const r = /^([A-Z]+[b]?\d?):([\d.]+)([~^]*)$/.exec(tok)!;
        const d = Number(r[2]);
        const nm = r[1] === 'LAST' ? LAST[pass] : r[1];
        notes.push({ t: t * SPB, d: d * SPB * 0.97, f: mtof(m(nm)), v: d >= 2 ? 0.8 : 0.7, slide: r[3].includes('~') ? -2 : undefined, grace: r[3].includes('^') ? 2 : undefined });
        t += d;
      }
      const fl = line('xiaob', notes);
      add(fl, b0 + x0, 0.82, 0.18, 0.6);
      add(fl, b0 + x0 + 0.75, 0.15, -0.55, 0.9);
      add(fl, b0 + x0 + 1.5, 0.07, 0.6, 1);
    }
    // --- leito (igual nas duas passagens)
    BED.forEach(([bass, vo], h) => {
      const b = p0 + h * 8;
      const ex = Math.floor(h / 2);
      const lvl = [0.62, 0.7, 0.82, 0.86, 0.84, 0.9][ex];
      const bf = mtof(m(bass));
      // contrabaixos e violoncelos com arco, sobrepostos na troca de acorde
      add(section('bass', [{ t: 0, d: 8.6 * SPB, f: bf, v: 0.7 }], 3, 7), b - 0.3, 0.2 * lvl, -0.05, 0.4);
      add(sub(bf, 8.4 * SPB), b, 0.07 * lvl, 0, 0);
      // cordas graves (voicing) com ataque lento
      add(pad(vo.map(mtof), 8.2 * SPB, 0.22), b - 0.5, 0.1 * lvl, -0.3, 0.85);
      add(pad(vo.map((x) => mtof(x + 12)), 8.2 * SPB, 0.12), b - 0.5, 0.035 * lvl, 0.35, 1);
      // coro em "u", só a partir da segunda troca
      if (ex >= 1) add(choir(vo.slice(1).map((x) => mtof(x + 12)), 8 * SPB, ex >= 3 ? 'o' : 'u'), b, (ex >= 2 && ex <= 4 ? 0.055 : 0.035) * lvl, 0.2, 1);
      // cordas agudas sustentadas, como luz atravessando a névoa
      if (h >= 4 && h < 12) add(section('strings', [{ t: 0, d: 8.4 * SPB, f: mtof(m(HIGH[h - 4])), v: 0.6 }], 5, 11), b, 0.028, 0.45, 1);
    });
    // ar: vento leve passeando, um trecho por troca, com cruzamento
    for (let ex = 0; ex < 6; ex++) {
      const len = (ex < 5 ? EX : 2 * BAR) + 6;
      add(air(len * SPB, 260, 950, ex * 1.3), p0 + ex * EX - 3, 0.045, ex % 2 ? 0.5 : -0.5, 0.6);
    }
    // sinos e harpa em harmônico nos silêncios depois da flauta (trocas 3 e 4)
    for (const [ex, beat, nm] of [[2, 13.5, 'A5'], [2, 14.5, 'D6'], [3, 13.5, 'G5'], [3, 14.25, 'C6'], [4, 15, 'D6']] as [number, number, string][]) {
      add(pluck(mtof(m(nm)), { decay: 2.2, bright: 0.35, harp: true, max: 6 }), p0 + ex * EX + beat, 0.09, 0.55, 1);
    }
    add(bell(mtof(m('A5')), 6), p0 + 4 * EX + 13, 0.03, -0.5, 1);
    // gongo distante no começo de cada passagem e no respiro; taiko grave como passos ao longe
    add(gong(0.5), p0, 0.075, 0, 1);
    add(gong(0.35), p0 + 5 * EX, 0.05, 0.1, 1);
    for (const ex of [2, 3, 4]) add(taiko(0.55, 1.45), p0 + ex * EX, 0.13, 0, 0.7);
    add(taiko(0.35, 1.45), p0 + 4 * EX + 8, 0.08, 0, 0.7);
  }

  // ------------------------------------------------------------------ espaço e laço
  const [wl, wr] = reverb(mix.sendL, mix.sendR, 0.955, 0.3, 0.05);
  const n = mix.len;
  const L = new Float32Array(n), R = new Float32Array(n);
  const hl = Biquad.hp(30), hr = Biquad.hp(30);
  const sl = Biquad.peak(300, 0.8, -1.5), sr = Biquad.peak(300, 0.8, -1.5);
  const al = Biquad.peak(7500, 0.6, 1.5), ar = Biquad.peak(7500, 0.6, 1.5);
  for (let i = 0; i < n; i++) {
    L[i] = al.run(sl.run(hl.run(mix.L[i] + wl[i] * 1.35)));
    R[i] = ar.run(sr.run(hr.run(mix.R[i] + wr[i] * 1.35)));
  }
  // soma as caudas que passam do fim ao começo (o laço tocado para sempre)
  const oL = new Float32Array(loopLen), oR = new Float32Array(loopLen);
  for (let i = 0; i < n; i++) {
    oL[i % loopLen] += L[i];
    oR[i % loopLen] += R[i];
  }
  let ss = 0;
  for (let i = 0; i < loopLen; i++) ss += oL[i] * oL[i] + oR[i] * oR[i];
  const k = 0.09 / (Math.sqrt(ss / (2 * loopLen)) || 1);
  const thr = 0.75;
  const lim = (x: number) => {
    const a = Math.abs(x);
    return a < thr ? x : Math.sign(x) * (thr + (1 - thr) * Math.tanh((a - thr) / (1 - thr)));
  };
  for (let i = 0; i < loopLen; i++) {
    oL[i] = lim(oL[i] * k);
    oR[i] = lim(oR[i] * k);
  }
  return [oL, oR, LOOP_BEATS / BAR] as const;
}
