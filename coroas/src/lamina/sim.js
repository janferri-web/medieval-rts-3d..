// Lâmina — simulação do combate (sem dependência de renderização; testável em Node).
//
// Unidades: metros, segundos, graus só nas tabelas. Ângulo `yaw` em radianos: 0 = +Z, cresce
// para +X (yaw = atan2(dx, dz)). Tudo determinístico a partir da semente.
//
// Tempos de referência (medidos quadro a quadro nos vídeos de referência e ajustados ao toque):
//  - corte leve: impacto ~0,15 s depois do aperto, sequência de 4 cortes em ~1,7 s;
//  - golpe forte: impacto ~0,4 s, empurra 2,5 m e abre a guarda;
//  - esquiva: ~4 m em 0,38 s, invulnerável nos primeiros 0,24 s;
//  - aparo perfeito: defesa apertada até 0,16 s antes do impacto inimigo;
//  - pausa de impacto 50–180 ms e câmera lenta no aparo, na esquiva perfeita e na execução;
//  - pulo: ~1,1 m de altura, 0,6 s no ar; escalada com a mão na borda em ~0,45 s;
//  - almas: vermelhas curam, azuis enchem o foco; flutuam ~0,9 s e voam para o herói.

import { nevoaFoes } from './nevoa/config.js';
import { nevoaBrain, cloneBrain, nevoaWorld, nevoaDeath, burstClone, nevoaAction } from './nevoa/brain.js';
import { dunasFoes } from './dunas/config.js';
import { dunasBrain, sandCloneBrain, dunasWorld, dunasDeath, dunasAction, shieldCovers, shieldPoint, autoGuard } from './dunas/brain.js';
import { generalFoes } from './general/config.js';
import { generalBrain, generalWorld, generalDeath, generalAction, swordGuard, cutArrow } from './general/brain.js';
import { iniciarJornada, jornadaInimigo, jornadaMundo, antesDoGolpe, reforco, separados } from './jornada/mundo.js';
import { BRAINS_J } from './jornada/cerebros.js';
import { INIMIGOS } from './jornada/dados/inimigos.js';
import { armaDerivada, golpeComArma, especialDaArma, mobilidade, FOLEGO, equipar } from './jornada/equipamento.js';

export const TUNING = {
  player: {
    hp: 220,
    posture: 100,
    radius: 0.42,
    run: 5.2, // m/s com o direcional todo
    sprint: 7.2,
    strafe: 2.2, // com alvo travado
    accel: 26,
    decel: 22,
    turn: 16, // rad/s
    postureRegen: 22,
    focusMax: 3,
    focusPerHit: 0.07,
    healFrac: 0.32,
  },
  // ações do jogador: dur = duração total; hit = instante do impacto; cancel = a partir de quando
  // aceita o próximo comando; lunge = avanço (m) entre lungeT[0] e lungeT[1]
  moves: {
    // combinações (estilo controle de PS2): □ = corte, △ = forte. `next` = o que sai apertando □ de
    // novo na janela; `nextH` = o que sai apertando △. □□ = corte + chute, □□□ = revés,
    // □□□□ = golpe final, □△ = corte duplo, □□△ = redemoinho, △□ = forte + revés.
    L1: { dur: 0.42, hit: 0.15, cancel: 0.27, dmg: 12, post: 9, range: 2.35, arc: 120, push: 0.45, lunge: 1.1, lungeT: [0.03, 0.15], stop: 0.05, clip: 'klAtk1', next: 'K1', nextH: 'H2' },
    K1: { dur: 0.5, hit: 0.18, cancel: 0.3, dmg: 6, post: 30, range: 2.1, arc: 100, push: 2.0, lunge: 0.8, lungeT: [0.03, 0.18], stop: 0.04, clip: 'blKick', guardBreak: true, kick: true, next: 'L3', nextH: 'HC' },
    H2: { dur: 0.76, hit: 0.3, cancel: 0.52, dmg: 28, post: 30, range: 2.8, arc: 160, push: 2.4, lunge: 1.2, lungeT: [0.1, 0.3], stop: 0.1, clip: 'blHeavy', heavy: true, guardBreak: true, next: 'L3', nextH: null },
    L2: { dur: 0.42, hit: 0.15, cancel: 0.27, dmg: 13, post: 10, range: 2.35, arc: 120, push: 0.45, lunge: 1.0, lungeT: [0.03, 0.15], stop: 0.05, clip: 'klAtk2', next: 'L3' },
    L3: { dur: 0.46, hit: 0.16, cancel: 0.3, dmg: 14, post: 11, range: 2.4, arc: 140, push: 0.55, lunge: 1.0, lungeT: [0.03, 0.16], stop: 0.06, clip: 'blCutL3', next: 'L4', nextH: 'HC' },
    L4: { dur: 0.8, hit: 0.32, cancel: 0.56, dmg: 26, post: 24, range: 2.7, arc: 170, push: 2.2, lunge: 1.5, lungeT: [0.1, 0.32], stop: 0.1, clip: 'klAtk3', heavy: true, next: null },
    H: { dur: 0.84, hit: 0.4, cancel: 0.6, dmg: 30, post: 34, range: 2.8, arc: 160, push: 2.6, lunge: 1.4, lungeT: [0.18, 0.4], stop: 0.1, clip: 'blHeavy', heavy: true, guardBreak: true, next: 'L3', nextH: 'HH' },
    HC: { dur: 0.9, hit: 0.3, cancel: 0.62, dmg: 56, post: 70, range: 3.3, arc: 360, push: 3.4, lunge: 0.6, lungeT: [0.1, 0.3], stop: 0.16, clip: 'blSpin', heavy: true, guardBreak: true, unblockable: true, next: null },
    K: { dur: 0.52, hit: 0.2, cancel: 0.36, dmg: 4, post: 30, range: 2.0, arc: 90, push: 2.4, lunge: 0.7, lungeT: [0.05, 0.2], stop: 0.04, clip: 'blKick', guardBreak: true, kick: true, next: null },
    // investida: correndo + corte = estocada longa que atravessa a guarda
    R: { dur: 0.66, hit: 0.22, cancel: 0.44, dmg: 22, post: 28, range: 2.6, arc: 80, push: 1.8, lunge: 2.6, lungeT: [0.0, 0.22], stop: 0.1, clip: 'klDashHit', heavy: true, guardBreak: true, next: 'L2', nextH: 'RH' },
    // ataque aéreo: desce cravando a lâmina; o impacto é no pouso (área em volta)
    P: { dur: 0.42, hit: 0, cancel: 0.26, dmg: 34, post: 40, range: 2.6, arc: 360, push: 2.2, lunge: 0, lungeT: [0, 0.01], stop: 0.1, clip: 'blPlunge', heavy: true, guardBreak: true, unblockable: true, next: null },
    C: { dur: 0.5, hit: 0.13, cancel: 0.3, dmg: 26, post: 40, range: 2.7, arc: 150, push: 1.6, lunge: 1.8, lungeT: [0.0, 0.13], stop: 0.12, clip: 'klDashHit', heavy: true, guardBreak: true, next: 'L2' },
    // saindo do abaixar (L1 sem direção): □ = corte ascendente de baixo para cima; △ = estocada que
    // atravessa o corpo (e quem estiver atrás, na mesma linha) e arranca a lâmina de lado
    U: { dur: 0.6, hit: 0.2, cancel: 0.36, dmg: 24, post: 40, range: 2.6, arc: 150, push: 1.8, lunge: 0.9, lungeT: [0.02, 0.2], stop: 0.1, clip: 'blRise', heavy: true, guardBreak: true, next: 'L2', nextH: 'T' },
    T: { dur: 0.8, hit: 0.24, cancel: 0.62, dmg: 34, post: 50, range: 3.4, arc: 40, push: 2.6, lunge: 1.6, lungeT: [0.1, 0.24], stop: 0.14, clip: 'blPierce', heavy: true, guardBreak: true, unblockable: true, next: null },
    // golpes com pulo (o salto e o corte são um movimento só; a altura segue `leap`, roteirizada):
    // Salto Fendente: correndo + △ (ou △ com alvo travado a 3–8 m). Agacha, salta para a frente com a
    // espada erguida a duas mãos sobre a cabeça e desce cortando em diagonal: o impacto é no pouso
    JF: { dur: 0.86, hit: 0.44, cancel: 0.64, dmg: 36, post: 48, range: 2.8, arc: 130, push: 2.4, lunge: 3.0, lungeT: [0.08, 0.44], stop: 0.12, clip: 'blLeapCleave', heavy: true, guardBreak: true, trail: [0.33, 0.56], leap: { t0: 0.08, t1: 0.44, h: 0.95 }, next: 'L3', nextH: null },
    // Salto Ascendente: ✕ logo depois de acertar um corte. Corte de baixo para cima que leva o corpo
    // para o alto; no topo ele continua no ar (□ = Queda do Falcão, △ = Giro Aéreo)
    JA: { dur: 0.42, hit: 0.14, cancel: 0.42, dmg: 22, post: 34, range: 2.5, arc: 150, push: 1.4, lunge: 0.8, lungeT: [0.0, 0.3], stop: 0.06, clip: 'blRiseJump', heavy: true, guardBreak: true, trail: [0.04, 0.28], leap: { t0: 0.03, t1: 0.42, h: 1.3, rise: true }, next: null },
    // Giro Aéreo: ✕ e no ar △ (uma vez por pulo). Dá uma volta inteira no ar com a lâmina aberta
    // (acerta em volta), pousa numa base larga e baixa e emenda um corte horizontal à frente
    JG: { dur: 0.9, hit: 0.2, cancel: 0.68, dmg: 18, post: 20, range: 2.6, arc: 360, push: 1.6, lunge: 1.4, lungeT: [0.0, 0.44], stop: 0.1, clip: 'blAirSpin', heavy: true, guardBreak: true, trail: [0.04, 0.6],
      hits: [{ t: 0.2, arc: 360, range: 2.6, dmg: 18, post: 20 }, { t: 0.5, arc: 160, range: 2.9, dmg: 24, post: 32 }], leap: { t0: 0, t1: 0.44, h: 0.4 }, next: 'L3' },
    // cadeias novas (design/gdd/golpes-combos.md §2.2). Na jornada, cada uma passa por sabe(chave).
    // Lua Partida (△△): o segundo forte cai de cima, a duas mãos, e pune quem cambaleou no primeiro
    HH: { dur: 0.9, hit: 0.36, cancel: 0.62, dmg: 34, post: 42, range: 2.9, arc: 120, push: 2.8, lunge: 1.2, lungeT: [0.12, 0.36], stop: 0.12, clip: 'swAttackV', heavy: true, guardBreak: true, next: 'L3', nextH: null },
    // Presa do Tigre (correndo □, △): a investida para e abre num corte largo, para grupos
    RH: { dur: 0.78, hit: 0.26, cancel: 0.54, dmg: 30, post: 46, range: 2.8, arc: 200, push: 3.0, lunge: 1.0, lungeT: [0.04, 0.26], stop: 0.12, clip: 'swAttackH', heavy: true, guardBreak: true, next: null, nextH: null },
    // Vento Cruzado (esquiva com direção + □): passo e corte curto saindo da esquiva
    DL: { dur: 0.5, hit: 0.14, cancel: 0.32, dmg: 18, post: 22, range: 2.5, arc: 140, push: 1.2, lunge: 1.6, lungeT: [0.0, 0.14], stop: 0.06, clip: 'klDashHit', next: 'L2', nextH: 'HH' },
  },
  // golpes novos que só saem com a técnica (na jornada); os antigos seguem como antes
  golpesNovos: ['HH', 'RH', 'DL', 'FC', 'FL', 'FN'],
  // □ até dodgeFollow s depois de uma esquiva com direção = Vento Cruzado (DL)
  dodgeFollow: 0.25,
  // abaixar: L1 sem direção. Afunda o corpo debaixo do golpe (invulnerável, menos contra rasteiras),
  // e em seguida □ / △ saem como corte ascendente / estocada
  duck: { dur: 0.5, iframes: 0.32, perfect: 0.2, cancel: 0.18, slide: 0.35, follow: 0.4 },
  // Golpe do Clarão: □ no instante em que a lâmina inimiga vai acertar (últimos `window` s antes do
  // impacto). Mata na hora o soldado comum, quebra a postura do bruto e do chefe, e encadeia em quem
  // mais estiver atacando por perto, um a um, com o tempo quase parado
  issen: { window: 0.16, reach: 1.0, chainR: 7, chainMax: 3, first: 0.1, step: 0.17, end: 0.4, dmgArmor: 70, dmgBoss: 60, focus: 0.5 },
  jump: { v0: 7.2, g: 24, airAccel: 9, land: 0.14, landHard: 0.3, plungeG: 60, plungeHang: 0.12 },
  vault: { dur: 0.46, durAir: 0.34, reach: 0.65, minH: 0.35, maxH: 1.75, catch: 1.15 },
  souls: { delay: 0.9, red: 0.02, blue: 0.1 },
  chargeMin: 0.42, // segurar o forte além disso carrega o giro
  // buffer: a esquiva pedida fica guardada só 0,2 s (os outros comandos, bufferT = 0,35 s)
  dodge: { dur: 0.34, dist: 3.2, iframes: 0.24, perfect: 0.16, cancel: 0.24, cooldown: 0.12, counterWindow: 0.9, buffer: 0.2 },
  bufferT: 0.35,
  parryWindow: 0.16,
  // assistência de aparo no toque (input.toque): compensa a latência da tela
  parryWindowToque: 0.18,
  blockChip: 0.12, // fração do dano que passa pela guarda
  blockPost: 0.85, // dano de postura no jogador por ponto de dano defendido
  // execução mais rápida (era 1,3 s com câmera lenta forte): 1,0 s e só um leve retardo
  finisher: { range: 2.8, dur: 1.0, kill: 0.48, heal: 0.1, fear: 4.5 },
  // finalizações por direção/situação (golpes-combos.md §2.4): rel = ângulo entre o rosto do alvo e o
  // herói (0 = de frente, π = pelas costas). want = distância do golpe (+ raio do alvo × 0,5)
  finishers: {
    costas: 2.0,
    lado: 0.9,
    FF: { kill: 0.48, dur: 1.0, want: 1.15, fear: 4.5, clip: 'blFinisher' },
    FC: { kill: 0.34, dur: 0.8, want: 0.9, fear: 4.5, clip: 'blPierce' },
    FL: { kill: 0.4, dur: 0.9, want: 1.0, fear: 6.0, clip: 'swAttackH' },
    FN: { kill: 0.52, dur: 1.05, want: 1.6, fear: 4.5, clip: 'blRise' },
  },
  heal: { dur: 1.0, at: 0.55 },
  hitstop: { light: 0.07, heavy: 0.12, parry: 0.12, finisher: 0.14, block: 0.05 },
  comboReset: 2.6,
  // inimigos: passo para trás (esquiva), defesa por reação e o ritmo dos passos curtos medindo distância
  foeEvade: { dur: 0.36, dist: 2.2 },
  foeGuard: 0.75,
  foeStep: { every: [0.55, 1.4], speed: 2.6 },
  // arco: ciclo rápido (mão na aljava → encaixa → puxa → solta), tiro tenso segurando △, rajada
  // segurando □ (gasta foco), tiro triplo (□□△), flecha explosiva (○, munição contada) e chuva de
  // flechas (△ no ar, gasta foco). Flechas voam rápidas e quase retas, com leve queda.
  bow: {
    // passo travado com o arco: o arqueiro mantém a distância (o da espada caiu para 2,2)
    strafe: 3.4,
    quick: { dur: 0.5, release: 0.34, cancel: 0.4, speed: 44, dmg: 8, post: 5, move: 2.4 },
    aim: { min: 0.3, full: 1.05, speed: 62, dmg: [15, 42], post: [10, 38], pierceAt: 0.6, move: 1.6, maxHold: 4 },
    loose: { dur: 0.32, cancel: 0.14 },
    flurry: { full: 1.25, min: 3, max: 10, every: 0.075, speed: 48, dmg: 7, post: 5, cost: 1, spread: 0.05, move: 1.1 },
    triad: { dur: 0.6, release: 0.28, cancel: 0.44, speed: 46, dmg: 11, post: 9, spread: 0.18 },
    blast: { dur: 0.74, release: 0.5, cancel: 0.6, speed: 36, dmg: 28, post: 44, r: 2.7, ammo: 6, refill: 3 },
    rain: { cost: 1, delay: 0.6, n: 18, over: 1.0, r: 2.6, dmg: 9, post: 8, aimed: 0.55 },
    air: { max: 3, hang: 3.4, release: 0.16, dur: 0.36 },
    swap: { dur: 0.34, at: 0.17 },
    // flechas elementais
    // trovão (segurar ○, gasta foco): raio cai no alvo e salta para os vizinhos, paralisando todos
    thunder: { decide: 0.28, full: 0.9, maxHold: 2.2, cost: 1, speed: 70, dmg: [20, 40], post: 40, chain: 3, chainR: 5.5, chainK: 0.65, stun: 1.2, stunBoss: 0.6 },
    // veneno (□ △): dano contínuo que se acumula (até 3 doses), atrasa o passo e trava a recuperação da postura
    poison: { dur: 0.55, release: 0.3, cancel: 0.4, speed: 48, dmg: 6, post: 4, time: 7, dps: 3.5, stacks: 3, tick: 0.5, slow: 0.75 },
    // gelo (□ ○, gasta foco): atravessa a fila e congela quem está no caminho e em volta de onde cai
    ice: { dur: 0.6, release: 0.32, cancel: 0.46, cost: 1, speed: 50, dmg: 14, post: 12, path: 0.9, burst: 2.2, freeze: 3.0, freezeBoss: 1.4, freezeArmor: 2.2, frozenK: 1.3, shatter: 14 },
    g: 6, headK: 1.7, backK: 1.25, range: 28, life: 2.2,
  },
  arena: 17.5,
};

// Inimigos. Ataques: windup = antes do impacto (telegrafado), hit = instante do impacto,
// dur = total, red = imbloqueável (brilho vermelho), knock = derruba o jogador.
export const FOES = {
  soldado: {
    name: 'Soldado', model: 'espadachim', hp: 70, posture: 70, radius: 0.45, run: 4.3, walk: 1.7, regen: 14, scale: 1,
    guard: 0.35, evade: 0.18, riposte: 0.25, armor: 0, flinch: true, souls: 2,
    attacks: [
      { clip: 'swAttackH', dur: 1.05, hit: 0.6, dmg: 14, range: 2.3, arc: 100, lunge: 1.0, chain: 1 },
      { clip: 'swAttackV', dur: 0.95, hit: 0.5, dmg: 13, range: 2.2, arc: 70, lunge: 0.8 },
    ],
  },
  lanceiro: {
    name: 'Lanceiro', model: 'lanceiro', hp: 60, posture: 60, radius: 0.45, run: 4.5, walk: 1.8, regen: 14, scale: 1, longe: true,
    guard: 0.15, evade: 0.4, riposte: 0.2, armor: 0, flinch: true, souls: 2,
    attacks: [
      { clip: 'spThrust', dur: 1.1, hit: 0.66, dmg: 15, range: 3.3, arc: 40, lunge: 1.4 },
      { clip: 'spThrust', dur: 1.35, hit: 0.9, dmg: 26, range: 3.8, arc: 36, lunge: 2.4, red: true, weight: 0.35 },
    ],
  },
  bruto: {
    name: 'Bruto', model: 'pirata_veterano', hp: 260, posture: 180, radius: 0.62, run: 3.6, walk: 1.4, regen: 9, scale: 1.22,
    guard: 0, evade: 0, riposte: 0, armor: 1, flinch: false, souls: 5,
    attacks: [
      { clip: 'swAttackV', dur: 1.6, hit: 0.98, dmg: 30, range: 2.9, arc: 110, lunge: 1.0, knock: true },
      { clip: 'swAttackH', dur: 1.75, hit: 1.1, dmg: 34, range: 3.5, arc: 220, lunge: 0.6, red: true, knock: true, low: true, weight: 0.4 },
    ],
  },
  capitao: {
    name: 'Capitão Vermelho', model: 'pirata_capitao', hp: 560, posture: 240, radius: 0.5, run: 4.8, walk: 2.0, regen: 16, scale: 1.08,
    guard: 0.5, evade: 0.25, riposte: 0.5, armor: 0.5, flinch: false, boss: true, souls: 8,
    attacks: [
      { clip: 'swAttackH', dur: 0.85, hit: 0.42, dmg: 16, range: 2.5, arc: 110, lunge: 1.2, chain: 1 },
      { clip: 'swAttackV', dur: 0.8, hit: 0.4, dmg: 16, range: 2.4, arc: 80, lunge: 1.0, chain: 1 },
      { clip: 'swAttackH', dur: 1.05, hit: 0.55, dmg: 24, range: 2.7, arc: 140, lunge: 1.6 },
      { clip: 'blThrust', dur: 1.25, hit: 0.85, dmg: 34, range: 5.2, arc: 50, lunge: 4.2, red: true, knock: true, weight: 0.4 },
    ],
  },
  // chefe da névoa e o clone de água: configuração central em ./nevoa/config.js
  ...nevoaFoes(),
  // chefe da areia e o clone de areia: configuração central em ./dunas/config.js
  ...dunasFoes(),
  // general do saque (iai): configuração central em ./general/config.js
  ...generalFoes(),
  // jornada (Floresta dos Antigos): ./jornada/dados/inimigos.js
  ...INIMIGOS,
};

export const WAVES = [
  { name: 'Primeira onda', foes: ['soldado', 'soldado', 'soldado', 'soldado'] },
  { name: 'Segunda onda', foes: ['soldado', 'soldado', 'lanceiro', 'lanceiro', 'soldado'] },
  { name: 'Terceira onda', foes: ['bruto', 'soldado', 'lanceiro', 'soldado', 'lanceiro'] },
  { name: 'O Capitão', foes: ['capitao', 'soldado', 'soldado'] },
  { name: 'Espadachim da Névoa', foes: ['nevoa'] },
];

/** Desafio direto: só o confronto com o Espadachim da Névoa. */
export const NEVOA_WAVES = [{ name: 'Espadachim da Névoa', foes: ['nevoa'] }];
/** Desafio direto: o confronto com o Guardião das Dunas (chefe independente). */
export const DUNAS_WAVES = [{ name: 'Guardião das Dunas', foes: ['dunas'] }];
/** Desafio direto: o duelo com o General Silencioso (mestre do saque). */
export const GENERAL_WAVES = [{ name: 'General Silencioso', foes: ['general'] }];

export const DIFFICULTY = {
  facil: { tokens: 1, dmg: 0.6, cooldown: [2.0, 3.6], react: 0.6 },
  // tokensLonge: vaga a mais só para inimigos com `longe` (lanceiro, quem ataca de longe)
  normal: { tokens: 1, tokensLonge: 1, dmg: 1, cooldown: [1.3, 2.6], react: 0.85 },
  dificil: { tokens: 3, dmg: 1.35, cooldown: [0.8, 1.8], react: 1 },
};

const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const smooth = (u) => u * u * (3 - 2 * u);

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Mapa pequeno: pátio circular com colunas, poço e muretas. */
export function arenaLayout() {
  const obstacles = [];
  // colunas em anel interno (algumas quebradas)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    obstacles.push({ x: Math.sin(a) * 10.5, z: Math.cos(a) * 10.5, r: 0.75, kind: i % 3 === 1 ? 'broken' : 'pillar' });
  }
  obstacles.push({ x: 0, z: -4.2, r: 1.35, kind: 'well' });
  // `h` = dá para subir (altura do topo em metros); sem `h` é parede
  obstacles.push({ x: 6.2, z: 5.8, r: 0.9, h: 1.0, kind: 'crates' });
  obstacles.push({ x: -7.4, z: 3.6, r: 0.8, h: 0.85, kind: 'rock' });
  obstacles.push({ x: -9.4, z: -7.4, r: 2.0, h: 1.15, kind: 'dais' });
  // portões de onde chegam os inimigos
  const gates = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    return { x: Math.sin(a) * 16.2, z: Math.cos(a) * 16.2, yaw: wrap(a + Math.PI) };
  });
  return { radius: TUNING.arena, obstacles, gates };
}

export function createWorld({ seed = 1, difficulty = 'normal', waves = WAVES, jornada = null } = {}) {
  const w = {
    t: 0,
    rand: rng(seed),
    diff: DIFFICULTY[difficulty] ?? DIFFICULTY.normal,
    difficulty,
    map: arenaLayout(),
    actors: [],
    events: [],
    nextId: 1,
    hitstop: 0,
    slow: { t: 0, scale: 1 },
    combo: { n: 0, t: 0, best: 0 },
    waves,
    wave: -1,
    waveT: 1.2,
    state: 'play', // play | win | lose
    stats: { hits: 0, parries: 0, perfectDodges: 0, finishers: 0, kills: 0, damageTaken: 0, bestCombo: 0, time: 0, issens: 0 },
    lock: null,
    souls: [],
    arrows: [],
    rains: [],
    nextArrow: 1,
    // névoa do chefe (k = densidade 0..1) e ataques de água em voo; recompensas já entregues
    mist: { t: 0, dur: 0, k: 0 },
    waters: [],
    rewarded: {},
    // areia do Guardião: projéteis, ondas, mãos do caixão; captura do jogador
    sand: { shots: [], waves: [], hands: null },
    capture: null,
  };
  const P = TUNING.player;
  w.player = addActor(w, {
    team: 'player', type: 'kael', x: 0, z: 6, yaw: Math.PI, hp: P.hp, maxHp: P.hp, posture: 0, maxPosture: P.posture, radius: P.radius, focus: 1,
    weapon: 'sword', blastAmmo: TUNING.bow.blast.ammo, shotChain: 0, lastFireT: -9, airShotT: -1, airShots: 0,
  });
  // jornada: mundo semiaberto (terreno, encontros, itens, santuários) — ./jornada/mundo.js
  if (jornada) {
    iniciarJornada(w, jornada, API);
    aplicarEquipamento(w);
  }
  return w;
}

function addActor(w, o) {
  const a = {
    id: w.nextId++, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, state: 'idle', st: 0, move: null, moveT: 0, hitDone: new Set(),
    buffer: null, bufferT: 0, iframes: 0, blockT: -1, posture: 0, postureDelay: 0, alive: true, speed: 0,
    flinches: 0, flinchT: 0, cooldown: 1, token: false, circleDir: 1, circleT: 0, chain: 0, red: false, glint: false,
    ...o,
  };
  w.actors.push(a);
  return a;
}

function spawnWave(w) {
  w.wave++;
  const def = w.waves[w.wave];
  const gates = w.map.gates;
  def.foes.forEach((type, i) => {
    const F = FOES[type];
    const g = gates[(i + w.wave) % gates.length];
    const side = (Math.floor(i / gates.length) - 0.5) * 1.6;
    const a = addActor(w, {
      team: 'enemy', type, x: g.x + Math.cos(g.yaw) * side, z: g.z - Math.sin(g.yaw) * side, yaw: g.yaw,
      hp: F.hp, maxHp: F.hp, maxPosture: F.posture, radius: F.radius * F.scale, F,
      state: 'enter', cooldown: 1.4 + w.rand() * 1.5 + i * 0.35, circleDir: w.rand() < 0.5 ? -1 : 1,
    });
    a.enterT = 0.9 + i * 0.25;
  });
  const p = w.player;
  if (p && w.wave > 0) p.blastAmmo = Math.min(TUNING.bow.blast.ammo, p.blastAmmo + TUNING.bow.blast.refill);
  w.events.push({ type: 'wave', index: w.wave, name: def.name, count: def.foes.length, boss: def.foes.some((t) => FOES[t].boss) });
}

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

const GOLPE_STATES = new Set(['attack', 'plunge', 'issen', 'finisher']);
function setState(a, s) {
  a.state = s;
  a.st = 0;
  // id do golpe em curso (a cena escolhe o clipe por data/golpes_clipes.json)
  if (a.team === 'player' && !GOLPE_STATES.has(s)) a.golpe = null;
}

function startMove(w, a, key, def) {
  // jornada: o golpe passa pela arma equipada (tempos, dano, postura, alcance, impacto, fôlego)
  if (a.team === 'player' && a.arma && !def.especial) def = golpeComArma(a.arma, key, def);
  if (a.team === 'player' && w.rules?.folego) gastarFolego(w, a, def.folego ?? FOLEGO.golpes[key] ?? 10);
  a.ghost = !!def.pierce;
  a.move = { key, ...def };
  a.moveT = 0;
  a.hitDone = new Set();
  a.lungeDone = 0;
  a.leapY0 = a.y ?? 0;
  a.leapLanded = false;
  setState(a, 'attack');
  if (a.team === 'player') a.golpe = key;
}

// ------------------------------------------------------------------------------- jornada: arma, fôlego, técnicas
/** Aplica o equipamento do inventário ao jogador (arma ativa, carga, armadura). */
export function aplicarEquipamento(w) {
  const p = w.player;
  if (!p.inv) return;
  p.arma = armaDerivada(p.inv.equip.arma);
  p.mob = mobilidade(p.inv);
  p.maxStamina = FOLEGO.max;
  if (p.stamina === undefined) p.stamina = p.maxStamina;
  p.stamina = Math.min(p.stamina, p.maxStamina);
  w.events.push({ type: 'equip', who: p.id, arma: p.inv.equip.arma, armadura: p.inv.equip.armadura });
}

/** Equipa um item do inventário (arma principal, secundária ou armadura) e reaplica a carga. */
export function equiparItem(w, id, slot) {
  const p = w.player;
  if (!p.inv || !equipar(p.inv, id, slot)) return false;
  aplicarEquipamento(w);
  return true;
}

/** Gasta fôlego; zerar deixa o herói exausto por um instante (sem recuperar). */
function gastarFolego(w, p, n) {
  if (!w.rules?.folego || !(n > 0)) return;
  p.stamina = Math.max(0, p.stamina - n);
  p.folegoT = FOLEGO.espera;
  if (p.stamina <= 0) {
    p.folegoT = FOLEGO.exausto;
    w.events.push({ type: 'exausto', who: p.id, x: p.x, z: p.z });
  }
}

/** Tem fôlego para agir? (como nos jogos do gênero: basta não estar zerado) */
function temFolego(w, p) {
  if (!w.rules?.folego || p.stamina > 0) return true;
  w.events.push({ type: 'semFolego', who: p.id, x: p.x, z: p.z });
  return false;
}

/** Técnica conhecida? (fora da jornada, tudo liberado) */
function sabe(w, key) {
  const inv = w.player.inv;
  if (!inv || !w.rules?.tecnicas) return true;
  return w.rules.golpesDe(inv).has(key);
}

/** Golpe da cadeia liberado? Só as chaves novas (TUNING.golpesNovos) passam pelo gate da técnica. */
function liberado(w, key) {
  return !key || !TUNING.golpesNovos.includes(key) || sabe(w, key);
}

/** Escolhe o alvo do golpe: o mais perto na direção pedida (ímã de alvo). */
function pickTarget(w, a, dirYaw, maxD = 5.5) {
  let best = null, bs = Infinity;
  for (const e of w.actors) {
    if (e.team === a.team || !e.alive || e.state === 'enter' || e.hidden) continue;
    const d = Math.sqrt(dist2(a, e));
    if (d > maxD) continue;
    const da = Math.abs(wrap(yawTo(a, e) - dirYaw));
    if (da > 1.4 && d > 2.2) continue;
    const s = d + da * 2.2 + (e.state === 'broken' ? -3 : 0);
    if (s < bs) {
      bs = s;
      best = e;
    }
  }
  return best;
}

/** Entrada do jogador (um quadro). Botões *Pressed são bordas; *Held são estados. */
export function emptyInput() {
  return { mx: 0, mz: 0, sprint: false, light: false, heavy: false, heavyHeld: false, dodge: false, block: false, blockPressed: false, kick: false, heal: false, lock: false, jump: false, lightHeld: false, swap: false, interact: false, aimYaw: undefined, toque: false };
}

export function step(w, rdt, input = emptyInput()) {
  w.events.length = 0;
  if (w.state !== 'play') {
    w.t += rdt;
    // os corpos continuam caindo
    for (const a of w.actors) a.st += rdt;
    return;
  }
  // entradas do quadro ficam guardadas mesmo durante a pausa de impacto
  bufferInput(w, input);
  if (w.hitstop > 0) {
    w.hitstop -= rdt;
    return;
  }
  if (w.slow.t > 0) {
    w.slow.t -= rdt;
    if (w.slow.t <= 0) w.slow.scale = 1;
  }
  const dt = rdt * (w.slow.t > 0 ? w.slow.scale : 1);
  w.t += dt;
  w.stats.time += rdt;

  // ondas (na jornada os inimigos vêm dos encontros do mapa)
  const foes = w.jornada ? null : w.actors.filter((a) => a.team === 'enemy' && a.alive);
  if (foes && !foes.length) {
    if (w.wave >= w.waves.length - 1) {
      if (w.wave >= 0 && !w.souls.length) {
        w.state = 'win';
        w.events.push({ type: 'win' });
        return;
      }
    }
    w.waveT -= rdt;
    if (w.waveT <= 0) {
      spawnWave(w);
      w.waveT = 2.6;
    }
  }

  if (w.combo.n && (w.combo.t += rdt) > TUNING.comboReset) w.combo.n = 0;
  if (w.lock) {
    const l = w.actors.find((a) => a.id === w.lock);
    if (!l || !l.alive || l.hidden || dist2(l, w.player) > 26 * 26) w.lock = null;
  }

  updatePlayer(w, dt, input);
  assignTokens(w);
  for (const a of w.actors) if (a.team === 'enemy') updateEnemy(w, a, dt);
  physics(w, dt);
  nevoaWorld(w, dt, API);
  dunasWorld(w, dt, API);
  generalWorld(w, dt, API);
  updateArrows(w, dt);
  updateSouls(w, dt);
  if (w.jornada) jornadaMundo(w, dt, API, input);
  else if (w.player.hp <= 0 && w.state === 'play') {
    w.state = 'lose';
    w.events.push({ type: 'lose' });
  }
}

function bufferInput(w, inp) {
  const p = w.player;
  let press = inp.light ? 'light' : inp.heavy ? 'heavy' : inp.kick ? 'kick' : inp.dodge ? 'dodge' : inp.jump ? 'jump' : inp.heal ? 'heal' : inp.swap ? 'swap' : null;
  // com o arco, ○ dispara a flecha explosiva (não há defesa)
  if (!press && inp.blockPressed && p.weapon === 'bow') press = 'blast';
  if (press) {
    p.buffer = press;
    p.bufferT = 0;
    p.bufferDir = moveYaw(inp, p.yaw);
  }
  if (inp.blockPressed) p.blockPress = w.t;
  p.toque = !!inp.toque;
  if (inp.lock) {
    if (w.lock) w.lock = null;
    else {
      const t = pickTarget(w, p, p.yaw, 18);
      w.lock = t ? t.id : null;
    }
  }
}

function moveYaw(inp, fallback) {
  return Math.hypot(inp.mx, inp.mz) > 0.2 ? Math.atan2(inp.mx, inp.mz) : fallback;
}

// ------------------------------------------------------------------------------- jogador
function updatePlayer(w, dt, inp) {
  const p = w.player;
  const P = TUNING.player;
  p.st += dt;
  p.bufferT += dt;
  if (p.bufferT > (p.buffer === 'dodge' ? TUNING.dodge.buffer : TUNING.bufferT)) p.buffer = null;
  if (p.iframes > 0) p.iframes -= dt;
  if (p.dodgeCd > 0) p.dodgeCd -= dt;
  if (p.counterT > 0) p.counterT -= dt;
  p.postureDelay -= dt;
  if (p.postureDelay <= 0 && p.state !== 'block') p.posture = Math.max(0, p.posture - P.postureRegen * dt);
  if (w.rules?.folego) {
    if (p.folegoT > 0) p.folegoT -= dt;
    else if (p.state !== 'attack' && p.state !== 'dodge' && p.state !== 'charge' && !p.sprinting)
      p.stamina = Math.min(p.maxStamina, p.stamina + FOLEGO.regen * (p.mob?.folego ?? 1) * (p.state === 'block' ? FOLEGO.regenGuarda : 1) * dt);
  }
  if (!p.alive) return;
  // preso no casulo de areia: sem controle até ser solto
  if (p.state === 'captured') {
    p.vx = p.vz = 0;
    p.buffer = null;
    return;
  }

  const mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
  const lockT = w.lock ? w.actors.find((a) => a.id === w.lock) : null;
  const free = p.state === 'idle' || p.state === 'move' || p.state === 'block';

  // no ar: controle reduzido; corte ou forte vira o ataque aéreo
  if (p.state === 'air') {
    const J = TUNING.jump;
    const b = p.buffer;
    if (p.weapon === 'bow') {
      airBow(w, p, dt, inp, lockT);
    } else if (b === 'heavy' && !p.airSpun && sabe(w, 'JG') && p.y - groundAt(w, p.x, p.z) > 0.45) {
      p.buffer = null;
      p.airSpun = true;
      startMove(w, p, 'JG', TUNING.moves.JG);
      aimMove(w, p, lockT ? yawTo(p, lockT) : p.yaw);
      w.events.push({ type: 'swing', who: p.id, move: 'JG' });
      w.events.push({ type: 'leap', who: p.id, move: 'JG', x: p.x, z: p.z, y: p.y });
      return;
    } else if ((b === 'light' || b === 'heavy') && sabe(w, 'P') && p.y - groundAt(w, p.x, p.z) > 0.3) {
      p.buffer = null;
      startPlunge(w, p, lockT);
      return;
    }
    if (mag > 0.1) {
      const my = Math.atan2(inp.mx, inp.mz);
      const s = Math.max(p.airSpeed ?? 0, P.run * mag);
      accelerate(p, Math.sin(my) * s, Math.cos(my) * s, J.airAccel, dt);
      p.yaw = turnTo(p.yaw, lockT ? yawTo(p, lockT) : my, 5 * dt);
    }
    return;
  }
  if (p.state === 'plunge') {
    runPlunge(w, p, dt);
    if (!(p.plungeLand >= 0 && p.st - p.plungeLand >= TUNING.moves.P.cancel && p.buffer)) return;
  }
  if (p.state === 'vault') {
    runVault(w, p, dt);
    return;
  }

  // arco: estados de tiro (andam devagar, de frente para o alvo)
  if (BOW_STATES.has(p.state)) {
    const cut =
      (p.buffer === 'dodge' && !(p.dodgeCd > 0)) || p.buffer === 'jump' || p.buffer === 'swap' ||
      ((p.state === 'shoot' || p.state === 'triad' || p.state === 'blast' || p.state === 'loose' || p.state === 'poison' || p.state === 'ice') && p.buffer && p.st >= bowCancel(p.state));
    if (!cut) {
      runBow(w, p, dt, inp, lockT, mag);
      return;
    }
  }

  // carga do golpe forte (segurar)
  if (p.state === 'charge') {
    p.yaw = turnTo(p.yaw, lockT ? yawTo(p, lockT) : moveYaw(inp, p.yaw), 6 * dt);
    const spin = p.st >= TUNING.chargeMin && sabe(w, 'HC');
    if (!inp.heavyHeld || p.st > 0.95 || (!sabe(w, 'HC') && p.st >= TUNING.chargeMin)) startMove(w, p, spin ? 'HC' : 'H', TUNING.moves[spin ? 'HC' : 'H']);
    if (p.state === 'attack') {
      aimMove(w, p, p.yaw);
      w.events.push({ type: 'swing', who: p.id, move: p.move.key });
      foesReact(w, p);
    }
    damp(p, dt, P.decel);
    return;
  }

  // ação pronta para ser trocada? (livre ou na janela de cancelamento)
  const cancelable =
    free ||
    BOW_STATES.has(p.state) ||
    (p.state === 'swap' && p.st >= TUNING.bow.swap.dur * 0.8) ||
    (p.state === 'attack' && p.moveT >= p.move.cancel) ||
    (p.state === 'dodge' && p.st >= TUNING.dodge.cancel) ||
    (p.state === 'duck' && p.st >= TUNING.duck.cancel) ||
    p.state === 'land' ||
    p.state === 'plunge' ||
    (p.state === 'hit' && p.st > 0.32 && p.buffer === 'dodge');
  if (cancelable && p.buffer) {
    const b = p.buffer;
    const dirYaw = p.bufferDir ?? p.yaw;
    if (b === 'jump') {
      p.buffer = null;
      if (!temFolego(w, p)) return;
      if (p.weapon === 'sword' && sabe(w, 'JA') && p.state === 'attack' && p.move && !p.move.leap && p.moveT >= p.move.hit && p.y - groundAt(w, p.x, p.z) < 0.2) {
        p.airSpun = false;
        startMove(w, p, 'JA', TUNING.moves.JA);
        aimMove(w, p, lockT ? yawTo(p, lockT) : dirYaw);
        w.events.push({ type: 'swing', who: p.id, move: 'JA' });
        w.events.push({ type: 'leap', who: p.id, move: 'JA', x: p.x, z: p.z, y: p.y });
        foesReact(w, p);
        return;
      }
      gastarFolego(w, p, FOLEGO.pulo);
      startJump(w, p, inp, dirYaw);
      return;
    }
    if (b === 'swap') {
      p.buffer = null;
      setState(p, 'swap');
      p.move = null;
      p.swapped = false;
      w.events.push({ type: 'swapStart', who: p.id, to: p.weapon === 'bow' ? 'sword' : 'bow' });
      return;
    }
    if (p.weapon === 'bow' && (b === 'light' || b === 'heavy' || b === 'blast')) {
      p.buffer = null;
      startBow(w, p, b, dirYaw, lockT, inp);
      return;
    }
    if (b === 'dodge' && !(p.dodgeCd > 0) && !temFolego(w, p)) {
      p.buffer = null;
    } else if (b === 'dodge' && !(p.dodgeCd > 0) && Math.hypot(inp.mx, inp.mz) <= 0.2 && p.weapon !== 'bow') {
      // sem direção: abaixa no lugar, debaixo do golpe
      p.buffer = null;
      if (lockT) p.yaw = yawTo(p, lockT);
      p.perfectChecked = false;
      p.move = null;
      setState(p, 'duck');
      p.duckAt = w.t;
      p.iframes = TUNING.duck.iframes;
      gastarFolego(w, p, FOLEGO.abaixar);
      w.events.push({ type: 'duck', who: p.id, x: p.x, z: p.z });
    } else if (b === 'dodge' && !(p.dodgeCd > 0)) {
      p.buffer = null;
      const yaw = Math.hypot(inp.mx, inp.mz) > 0.2 ? Math.atan2(inp.mx, inp.mz) : p.yaw + Math.PI;
      p.dodgeYaw = yaw;
      p.dodgeRel = wrap(yaw - p.yaw);
      p.dodgeFrom = { x: p.x, z: p.z };
      p.perfectChecked = false;
      setState(p, 'dodge');
      p.iframes = TUNING.dodge.iframes;
      p.dodgeDist = TUNING.dodge.dist * (p.mob?.esquiva ?? 1);
      p.dodgeDur = TUNING.dodge.dur * (p.mob?.esquivaTempo ?? 1);
      gastarFolego(w, p, FOLEGO.esquiva);
      w.events.push({ type: 'dodge', who: p.id, rel: p.dodgeRel });
    } else if ((b === 'light' || b === 'heavy' || b === 'kick') && !temFolego(w, p)) {
      p.buffer = null;
    } else if (b === 'heavy' && inp.block && p.arma && p.weapon === 'sword' && especialDaArma(p.arma)) {
      // técnica da arma: segurar a defesa e apertar △
      p.buffer = null;
      const m = especialDaArma(p.arma);
      startMove(w, p, 'S', m);
      aimMove(w, p, lockT ? yawTo(p, lockT) : dirYaw);
      w.events.push({ type: 'swing', who: p.id, move: 'S', heavy: !!m.heavy, especial: m.especial });
      foesReact(w, p);
    } else if (b === 'light' || b === 'heavy' || b === 'kick') {
      p.buffer = null;
      // execução: alvo com a postura quebrada ao alcance
      // Golpe do Clarão: □ no instante do golpe inimigo
      const iss = b === 'light' && sabe(w, 'issen') ? issenTarget(w, p) : null;
      if (iss) {
        startIssen(w, p, iss);
        return;
      }
      const broken = w.actors.find((e) => e.team === 'enemy' && e.alive && e.state === 'broken' && dist2(p, e) < TUNING.finisher.range ** 2);
      const fromDuck = sabe(w, 'U') && (p.state === 'duck' || w.t - (p.duckAt ?? -9) < TUNING.duck.dur + TUNING.duck.follow);
      if (b === 'light' && broken) {
        startFinisher(w, p, broken);
        return;
      }
      let key;
      if (b === 'light') {
        if (fromDuck) key = 'U';
        else if (p.counterT > 0) key = 'C';
        else if (sabe(w, 'DL') && (p.state === 'dodge' || w.t - (p.dodgeEnd ?? -9) < TUNING.dodgeFollow)) key = 'DL';
        else if (p.state === 'move' && p.sprinting && p.speed > 5.5) key = 'R';
        else if (p.state === 'attack' && p.move.next && liberado(w, p.move.next)) key = p.move.next;
        else key = 'L1';
        p.counterT = 0;
      } else if (b === 'kick') key = 'K';
      else if (b === 'heavy' && (fromDuck || p.counterT > 0)) {
        key = 'T';
        p.counterT = 0;
      } else if (b === 'heavy' && sabe(w, 'JF') && leapReady(w, p, inp, lockT)) key = 'JF';
      else if (p.state === 'attack' && p.move.nextH && liberado(w, p.move.nextH)) key = p.move.nextH;
      else {
        // forte: segurar carrega
        setState(p, 'charge');
        p.move = null;
        w.events.push({ type: 'charge', who: p.id });
        return;
      }
      p.duckAt = -9;
      p.dodgeEnd = -9;
      startMove(w, p, key, TUNING.moves[key]);
      aimMove(w, p, lockT ? yawTo(p, lockT) : dirYaw);
      w.events.push({ type: 'swing', who: p.id, move: key, heavy: !!p.move.heavy });
      if (key === 'JF') w.events.push({ type: 'leap', who: p.id, move: key, x: p.x, z: p.z, y: p.y });
      foesReact(w, p);
    } else if (b === 'heal' && (p.focus >= 1 || p.inv?.ervas > 0) && p.hp < p.maxHp) {
      p.buffer = null;
      setState(p, 'heal');
      p.healed = false;
      w.events.push({ type: 'healStart', who: p.id });
    }
  }

  switch (p.state) {
    case 'idle':
    case 'move':
    case 'block': {
      const blocking = inp.block && p.weapon !== 'bow';
      if (blocking && p.state !== 'block') {
        setState(p, 'block');
        if (p.blockPress === undefined || w.t - p.blockPress > 0.05) p.blockPress = w.t;
      } else if (!blocking && p.state === 'block') setState(p, mag > 0.1 ? 'move' : 'idle');
      const blk = p.state === 'block';
      let speed = 0, yawWant = p.yaw;
      if (mag > 0.1) {
        const my = Math.atan2(inp.mx, inp.mz);
        const M = p.mob;
        const canSprint = inp.sprint && (!w.rules?.folego || p.stamina > 0);
        speed = blk ? 1.8 * mag * (M?.passoCombate ?? 1) : lockT ? (p.weapon === 'bow' ? TUNING.bow.strafe : P.strafe) * mag * (M ? M.passoCombate * M.corrida : 1) : canSprint ? P.sprint * (p.weapon === 'bow' ? 0.85 : 1) * (M?.corrida ?? 1) : P.run * Math.max(0.4, mag) * (M?.corrida ?? 1);
        if (canSprint && !lockT && !blk && w.rules?.folego) gastarFolego(w, p, FOLEGO.corrida * dt);
        if (lockT && !inp.sprint) yawWant = yawTo(p, lockT);
        else yawWant = blk && lockT ? yawTo(p, lockT) : my;
        accelerate(p, Math.sin(my) * speed, Math.cos(my) * speed, P.accel * (p.mob?.aceleracao ?? 1), dt);
        if (!blk) p.state = 'move';
      } else {
        if (lockT) yawWant = yawTo(p, lockT);
        damp(p, dt, P.decel);
        if (!blk && p.state === 'move' && Math.hypot(p.vx, p.vz) < 0.3) p.state = 'idle';
      }
      p.sprinting = inp.sprint && !lockT && mag > 0.1 && (!w.rules?.folego || p.stamina > 0);
      p.yaw = turnTo(p.yaw, yawWant, P.turn * (p.mob?.giro ?? 1) * dt);
      break;
    }
    case 'attack': {
      p.moveT += dt;
      runLunge(w, p, dt);
      const m = p.move;
      if (m.leap) runLeap(w, p);
      if (m.hits) {
        m.hits.forEach((h, i) => {
          if (p.moveT >= h.t && !p.hitDone.has(-1 - i)) {
            p.hitDone.add(-1 - i);
            resolveSwing(w, p, { ...m, ...h });
          }
        });
      } else if (p.moveT >= m.hit && !p.hitDone.has(-1)) {
        p.hitDone.add(-1);
        resolveSwing(w, p);
      }
      if (p.moveT >= m.dur) {
        p.move = null;
        p.ghost = false;
        // o Salto Ascendente termina no alto: continua o pulo (□ / △ no ar)
        if (m.leap?.rise) {
          setState(p, 'air');
          p.vy = 0.6;
          p.airSpeed = 0;
          p.airShots = 0;
          p.airShotT = -1;
        } else setState(p, 'idle');
      }
      break;
    }
    case 'dodge': {
      const D = TUNING.dodge;
      const dur = p.dodgeDur ?? D.dur, dist = p.dodgeDist ?? D.dist;
      const u0 = clamp((p.st - dt) / dur, 0, 1), u1 = clamp(p.st / dur, 0, 1);
      // curva de deslocamento: arranque forte, frenagem no fim
      const f = (u) => 1 - (1 - u) ** 2.4;
      const d = (f(u1) - f(u0)) * dist;
      p.vx = p.vz = 0;
      slide(w, p, Math.sin(p.dodgeYaw) * d, Math.cos(p.dodgeYaw) * d);
      if (p.st >= dur) {
        setState(p, 'idle');
        p.dodgeCd = D.cooldown;
        p.dodgeEnd = w.t;
      }
      break;
    }
    case 'duck': {
      // afunda e escorrega um pouco para a frente, por baixo da lâmina
      const D = TUNING.duck;
      const u0 = clamp((p.st - dt) / 0.2, 0, 1), u1 = clamp(p.st / 0.2, 0, 1);
      const d = (smooth(u1) - smooth(u0)) * D.slide;
      p.vx = p.vz = 0;
      slide(w, p, Math.sin(p.yaw) * d, Math.cos(p.yaw) * d);
      if (p.st >= D.dur) {
        setState(p, 'idle');
        p.dodgeCd = TUNING.dodge.cooldown;
      }
      break;
    }
    case 'issen':
      runIssen(w, p, dt);
      break;
    case 'heal':
      damp(p, dt, P.decel);
      if (!p.healed && p.st >= TUNING.heal.at) {
        p.healed = true;
        // o foco (das almas) primeiro; na jornada, sem foco, masca as ervas guardadas
        if (p.focus >= 1) p.focus -= 1;
        else if (p.inv?.ervas > 0) p.inv.ervas--;
        const amt = Math.round(p.maxHp * P.healFrac);
        p.hp = Math.min(p.maxHp, p.hp + amt);
        w.events.push({ type: 'heal', who: p.id, amount: amt });
      }
      if (p.st >= TUNING.heal.dur) setState(p, 'idle');
      break;
    case 'hit':
      damp(p, dt, 14);
      if (p.st >= p.hitDur) setState(p, 'idle');
      break;
    case 'land':
      damp(p, dt, P.decel * (p.hardLand ? 1 : 0.4));
      if (p.st >= (p.hardLand ? TUNING.jump.landHard : TUNING.jump.land)) setState(p, mag > 0.1 ? 'move' : 'idle');
      break;
    case 'plunge':
      setState(p, 'idle');
      break;
    case 'guardBroken':
      damp(p, dt, 10);
      if (p.st >= 1.1) setState(p, 'idle');
      break;
    // jornada: abaixar para pegar um item; ajoelhar no santuário
    case 'pegar':
      damp(p, dt, P.decel);
      if (p.st >= 0.7) setState(p, 'idle');
      break;
    case 'descanso':
      damp(p, dt, P.decel);
      if (p.st >= 1.8) setState(p, 'idle');
      break;
    case 'down':
      damp(p, dt, 8);
      if (p.st >= 1.05) {
        setState(p, 'getup');
        p.iframes = 0.75;
      }
      break;
    case 'getup':
      if (p.st >= 0.7) setState(p, 'idle');
      break;
    case 'finisher':
      runFinisher(w, p, dt);
      break;
    case 'swap':
      damp(p, dt, P.decel);
      if (!p.swapped && p.st >= TUNING.bow.swap.at) {
        p.swapped = true;
        p.weapon = p.weapon === 'bow' ? 'sword' : 'bow';
        p.shotChain = 0;
        w.events.push({ type: 'swap', who: p.id, weapon: p.weapon });
      }
      if (p.st >= TUNING.bow.swap.dur) setState(p, 'idle');
      break;
  }
}

// ------------------------------------------------------------------------------- pulo e escalada
/** Altura do chão sob um ponto (topo de pedra, caixotes, estrado). */
const _near = { o: [], s: [] };
/** Obstáculos a considerar perto de (x, z): todos na arena; na jornada, os do índice espacial. */
function obstaculos(w, x, z) {
  const T = w.map.terreno;
  return T ? T.perto(x, z, _near).o : w.map.obstacles;
}

export function groundAt(w, x, z) {
  let g = 0;
  for (const o of obstaculos(w, x, z)) {
    if (o.h === undefined || o.h <= g) continue;
    if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r) g = o.h;
  }
  return g;
}

/** Borda alcançável à frente (para subir com a mão). */
function findLedge(w, p, yaw) {
  const V = TUNING.vault;
  let best = null, bd = Infinity;
  for (const o of obstaculos(w, p.x, p.z)) {
    if (o.h === undefined) continue;
    const dh = o.h - p.y;
    if (dh < V.minH || dh > V.maxH) continue;
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    const gap = d - o.r - p.radius;
    if (gap > V.reach) continue;
    if (Math.abs(wrap(Math.atan2(o.x - p.x, o.z - p.z) - yaw)) > 1.15 && gap > 0.05) continue;
    if (gap < bd) {
      bd = gap;
      best = o;
    }
  }
  return best;
}

function startJump(w, p, inp, dirYaw) {
  const ledge = findLedge(w, p, dirYaw);
  if (ledge) return startVault(w, p, ledge, false);
  setState(p, 'air');
  p.airSpun = false;
  p.move = null;
  p.airShots = 0;
  p.airShotT = -1;
  p.vy = TUNING.jump.v0;
  p.airSpeed = Math.hypot(p.vx, p.vz);
  p.jumpFrom = p.y;
  w.events.push({ type: 'jump', who: p.id, x: p.x, z: p.z });
}

function startVault(w, p, o, fromAir) {
  const V = TUNING.vault;
  const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1;
  const inset = Math.max(0, o.r - 0.6);
  setState(p, 'vault');
  p.move = null;
  p.vaultDur = fromAir ? V.durAir : V.dur;
  p.vFrom = { x: p.x, y: p.y, z: p.z };
  p.vTo = { x: o.x + (dx / l) * inset, y: o.h, z: o.z + (dz / l) * inset };
  p.yaw = Math.atan2(-dx, -dz);
  p.vx = p.vz = p.vy = p.kx = p.kz = 0;
  w.events.push({ type: 'vault', who: p.id, x: p.x, z: p.z, h: o.h, air: fromAir });
}

function runVault(w, p, dt) {
  const u = clamp(p.st / p.vaultDur, 0, 1);
  const a = p.vFrom, b = p.vTo;
  // primeiro sobe (mão na borda, puxa o corpo), depois passa a perna e avança
  const uy = smooth(clamp(u / 0.62, 0, 1));
  const ux = smooth(clamp((u - 0.22) / 0.78, 0, 1));
  p.y = a.y + (b.y - a.y) * uy + Math.sin(Math.PI * clamp(u / 0.8, 0, 1)) * 0.18;
  p.x = a.x + (b.x - a.x) * ux;
  p.z = a.z + (b.z - a.z) * ux;
  p.vx = p.vz = p.vy = 0;
  if (u >= 1) {
    p.y = b.y;
    p.hardLand = false;
    setState(p, 'land');
  }
}

function startPlunge(w, p, lockT) {
  setState(p, 'plunge');
  const t = lockT ?? pickTarget(w, p, p.yaw, 4.5);
  p.target = t ? t.id : null;
  if (t) p.yaw = yawTo(p, t);
  p.move = { key: 'P', ...TUNING.moves.P };
  p.golpe = 'P';
  p.plungeLand = -1;
  p.vy = 2.2;
  w.events.push({ type: 'swing', who: p.id, move: 'P' });
}

/** Queda do ataque aéreo: procura o alvo embaixo; o golpe sai ao tocar o chão. */
function runPlunge(w, p, dt) {
  if (p.plungeLand >= 0) {
    damp(p, dt, 30);
    if (p.st - p.plungeLand >= TUNING.moves.P.dur) {
      p.move = null;
      setState(p, 'idle');
    }
    return;
  }
  const t = p.target && w.actors.find((e) => e.id === p.target && e.alive);
  if (t) {
    const d = Math.sqrt(dist2(p, t));
    const want = Math.max(0, d - t.radius - 0.7);
    const s = Math.min(want / 0.2, 7);
    accelerate(p, Math.sin(yawTo(p, t)) * s, Math.cos(yawTo(p, t)) * s, 40, dt);
    p.yaw = turnTo(p.yaw, yawTo(p, t), 10 * dt);
  } else damp(p, dt, 6);
}

/** Chamado pela física quando o jogador toca o chão. */
function landed(w, p, vy) {
  if (p.state === 'plunge' && p.plungeLand < 0) {
    p.plungeLand = p.st;
    p.vx = p.vz = 0;
    const m = p.move;
    let n = 0;
    for (const e of w.actors) {
      if (e.team === p.team || !e.alive || e.state === 'enter' || e.state === 'executed') continue;
      if (Math.abs(e.y - p.y) > 1.4) continue;
      if (Math.sqrt(dist2(p, e)) - e.radius > m.range) continue;
      n++;
      hitEnemy(w, p, e, m);
    }
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.heavy);
    w.events.push({ type: 'plunge', who: p.id, x: p.x, z: p.z, hits: n });
    return;
  }
  p.airShotT = -1;
  p.airShots = 0;
  p.airSpun = false;
  if (p.state === 'air') {
    p.hardLand = vy < -10;
    setState(p, 'land');
    p.vx *= 0.5;
    p.vz *= 0.5;
    w.events.push({ type: 'land', who: p.id, x: p.x, z: p.z, hard: p.hardLand });
  }
}

/** Inimigo cuja lâmina está a ponto de acertar o jogador (janela do Golpe do Clarão). */
function issenTarget(w, p) {
  const I = TUNING.issen;
  if (p.weapon === 'bow' || p.y > 0.4) return null;
  let best = null, bt = 9;
  for (const e of w.actors) {
    if (e.team !== 'enemy' || !e.alive || e.state !== 'attack' || !e.move || (e.issenImmune ?? -9) > w.t) continue;
    const left = e.move.hit - e.moveT;
    if (left < 0 || left > I.window) continue;
    const d = Math.sqrt(dist2(p, e));
    if (d > e.move.range + p.radius + I.reach) continue;
    const da = Math.abs(wrap(yawTo(e, p) - e.yaw));
    if (da > (e.move.arc / 2) * D2R + 0.35 && d > 1.2) continue;
    if (left < bt) {
      bt = left;
      best = e;
    }
  }
  return best;
}

function startIssen(w, p, first) {
  const I = TUNING.issen;
  const list = [first];
  // encadeia: quem mais estiver atacando (ou armando o golpe) por perto
  const others = w.actors
    .filter((e) => e !== first && e.team === 'enemy' && e.alive && e.state === 'attack' && dist2(p, e) < I.chainR ** 2)
    .sort((a, b) => dist2(p, a) - dist2(p, b));
  for (const e of others) if (list.length <= I.chainMax) list.push(e);
  for (const e of list) {
    setState(e, 'issenHeld');
    e.move = null;
    e.red = e.glint = false;
  }
  p.move = null;
  p.counterT = 0;
  p.duckAt = -9;
  p.issen = { list: list.map((e) => e.id), i: 0 };
  setState(p, 'issen');
  p.golpe = 'issen';
  p.yaw = yawTo(p, first);
  p.iframes = I.first + I.step * list.length + I.end;
  p.vx = p.vz = 0;
  w.stats.issens++;
  w.slow = { t: 0.35 + I.step * list.length, scale: 0.3 };
  w.events.push({ type: 'issen', who: p.id, by: first.id, n: list.length, x: p.x, z: p.z, dir: p.yaw });
}

function runIssen(w, p, dt) {
  const I = TUNING.issen;
  const s = p.issen;
  damp(p, dt, 20);
  if (s && s.i < s.list.length && p.st >= I.first + s.i * I.step) {
    const e = w.actors.find((a) => a.id === s.list[s.i]);
    s.i++;
    if (e && e.alive) {
      const dir = yawTo(p, e);
      p.yaw = dir;
      // num relance, para ao lado do próximo
      const d = Math.sqrt(dist2(p, e)) - p.radius - e.radius - 0.55;
      if (d > 0) slide(w, p, Math.sin(dir) * d, Math.cos(dir) * d);
      issenStrike(w, p, e, dir, s.i);
    }
  }
  if (!s || p.st >= I.first + s.list.length * I.step + I.end) {
    p.issen = null;
    setState(p, 'idle');
  }
}

function issenStrike(w, p, e, dir, n) {
  const I = TUNING.issen;
  const F = e.F;
  const dmg = F.boss ? I.dmgBoss : F.armor >= 1 ? I.dmgArmor : e.hp;
  e.hp -= dmg;
  w.stats.hits++;
  w.combo.n++;
  w.combo.t = 0;
  w.combo.best = Math.max(w.combo.best, w.combo.n);
  w.stats.bestCombo = w.combo.best;
  p.focus = Math.min(TUNING.player.focusMax, p.focus + I.focus);
  w.hitstop = Math.max(w.hitstop, 0.12);
  w.events.push({ type: 'issenHit', who: e.id, by: p.id, dmg, n, dir, x: e.x, z: e.z, kill: e.hp <= 0 });
  if (e.hp <= 0) kill(w, e, dir, 2.4);
  else if (F.issenStagger) {
    e.issenImmune = w.t + (F.issenCd ?? 0);
    // chefe da névoa: o Clarão corta fundo e faz cambalear, mas não quebra a postura de uma vez
    e.posture = Math.min(e.maxPosture - 1, e.posture + e.maxPosture * F.issenStagger);
    e.postureDelay = 1.6;
    setState(e, 'stagger');
    e.hitHeavy = true;
    knock(e, dir, 1.4);
  } else {
    e.posture = e.maxPosture;
    breakPosture(w, e, dir);
  }
}

function aimMove(w, p, dirYaw) {
  const k = p.move.key;
  const t = pickTarget(w, p, dirYaw, k === 'C' ? 7 : k === 'JF' ? 8.5 : 5.5);
  p.target = t ? t.id : null;
  // giro imediato para o alvo (ímã); sem alvo, para onde o jogador aponta
  p.yaw = t ? yawTo(p, t) : dirYaw;
  if (k === 'JF') {
    // o salto cobre a distância até o alvo (pousa a ~1 m dele)
    p.lungeLen = t ? clamp(Math.sqrt(dist2(p, t)) - p.radius - t.radius - 0.6, 1.2, 5.2) : p.move.lunge;
    return;
  }
  // avanço limitado: para a ~1,3 m do alvo, nunca o atravessa
  if (t) {
    const d = Math.sqrt(dist2(p, t)) - p.radius - t.radius;
    p.lungeLen = clamp(d - 0.55, 0, Math.max(p.move.lunge, d > 3 ? p.move.lunge * 2.2 : p.move.lunge));
  } else p.lungeLen = p.move.lunge * 0.6;
}

/** △ vira Salto Fendente: correndo, ou com alvo travado a meia distância empurrando para ele. */
function leapReady(w, p, inp, lockT) {
  if (p.weapon !== 'sword' || (p.state !== 'move' && p.state !== 'idle')) return false;
  if (p.sprinting && p.speed > 5.5) return true;
  if (!lockT || Math.hypot(inp.mx, inp.mz) < 0.5) return false;
  const d = Math.sqrt(dist2(p, lockT));
  return d > 3.2 && d < 8.5 && Math.abs(wrap(Math.atan2(inp.mx, inp.mz) - yawTo(p, lockT))) < 0.8;
}

/** Altura dos golpes com pulo: arco roteirizado (sobe, topo, desce até o chão onde pousa). */
function runLeap(w, p) {
  const L = p.move.leap;
  const u = clamp((p.moveT - L.t0) / (L.t1 - L.t0), 0, 1);
  const g = groundAt(w, p.x, p.z);
  const y = L.rise ? p.leapY0 + L.h * Math.sin((u * Math.PI) / 2) : p.leapY0 + (g - p.leapY0) * u + L.h * Math.sin(Math.PI * u);
  p.y = !L.rise && u >= 1 ? g : Math.max(g, y);
  p.vy = 0;
  if (!L.rise && u >= 1 && !p.leapLanded) {
    p.leapLanded = true;
    w.events.push({ type: 'leapLand', who: p.id, move: p.move.key, x: p.x, z: p.z, y: g });
  }
}

function runLunge(w, a, dt) {
  const m = a.move;
  const [t0, t1] = m.lungeT;
  const u0 = clamp((a.moveT - dt - t0) / (t1 - t0), 0, 1), u1 = clamp((a.moveT - t0) / (t1 - t0), 0, 1);
  const d = (smooth(u1) - smooth(u0)) * (a.lungeLen ?? m.lunge);
  a.vx = a.vz = 0;
  if (d > 0) {
    // acompanha o alvo enquanto avança (corrige o rumo até o impacto)
    const t = a.target && w.actors.find((e) => e.id === a.target);
    if (t && a.moveT < m.hit) a.yaw = turnTo(a.yaw, yawTo(a, t), 12 * dt);
    slide(w, a, Math.sin(a.yaw) * d, Math.cos(a.yaw) * d);
  }
}

/** Aplica o golpe do jogador em todos os inimigos dentro do arco. */
function resolveSwing(w, p, m = p.move) {
  let any = false;
  for (const e of w.actors) {
    if (e.team === p.team || !e.alive || e.state === 'executed' || e.hidden) continue;
    // quem ainda entra pelo portão (arena) não é alvo; na jornada quem acorda já pode levar o golpe
    if (e.state === 'enter' && !w.jornada) continue;
    if (Math.abs(e.y - p.y) > 1.4) continue;
    const d = Math.sqrt(dist2(p, e)) - e.radius;
    if (d > m.range) continue;
    if (w.jornada && separados(w.map.terreno, p, e)) continue;
    const da = Math.abs(wrap(yawTo(p, e) - p.yaw));
    if (da > (m.arc / 2) * D2R && d > 0.6) continue;
    any = true;
    hitEnemy(w, p, e, m);
  }
  if (!any) w.events.push({ type: 'whiff', who: p.id, move: m.key });
}

function hitEnemy(w, p, e, m) {
  const F = e.F;
  if (w.jornada) m = antesDoGolpe(w, p, e, m, API);
  const dirYaw = yawTo(p, e);
  // Escudo de Areia erguido: o golpe bate na parede (pequena deformação, grãos) e o jogador recua
  if (e.shieldUp && shieldCovers(e, dirYaw + Math.PI)) {
    const q = shieldPoint(e, dirYaw + Math.PI);
    e.shield.hits++;
    knock(p, dirYaw + Math.PI, 0.5);
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.block);
    w.events.push({ type: 'duShieldHit', who: e.id, by: p.id, x: q.x, y: 1.2, z: q.z, dir: dirYaw });
    return;
  }
  // defesa automática de areia: sobe sozinha onde o golpe ia acertar
  if (F.autoGuard && autoGuard(w, e, m.kick ? 'kick' : m.heavy ? 'heavy' : 'light', dirYaw, 1.15, API)) {
    knock(p, dirYaw + Math.PI, 0.35);
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.block);
    return;
  }
  // lâmina do general: apara de frente (e na postura de saque devolve na hora)
  if (F.swordGuard && swordGuard(w, e, m, dirYaw, API)) return;
  const front = Math.abs(wrap(e.yaw - (dirYaw + Math.PI))) < 1.2;
  // guarda do inimigo (escudo/espada): defende cortes leves de frente
  const guarding = front && (e.state === 'guard' || ((e.state === 'circle' || e.state === 'idle' || e.state === 'recover') && w.rand() < F.guard * 0.5));
  if (guarding && !m.guardBreak && !m.unblockable) {
    e.posture += m.post * 0.5;
    e.postureDelay = 1.2;
    setState(e, 'guard');
    e.guardHits = (e.guardHits ?? 0) + 1;
    e.yaw = dirYaw + Math.PI;
    knock(e, dirYaw, 0.35);
    // rebote: o jogador recua
    knock(p, dirYaw + Math.PI, 0.35);
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.block);
    w.events.push({ type: 'deflect', who: e.id, by: p.id, x: (p.x + e.x) / 2, z: (p.z + e.z) / 2 });
    if (e.posture >= e.maxPosture) breakPosture(w, e, dirYaw);
    else if (e.guardHits >= 3 || (m.key !== 'L1' && w.rand() < (F.riposte ?? 0) * w.diff.react)) {
      // contra-ataque: depois de defender três vezes, ou na hora (quem tem riposta)
      e.guardHits = 0;
      enemyAttack(w, e, 0, true);
      w.events.push({ type: 'riposte', who: e.id });
    }
    return;
  }
  const counter = m.key === 'C';
  const frozen = e.state === 'frozen';
  const dmg = Math.round(m.dmg * (e.state === 'broken' ? 1.5 : 1) * (e.state === 'attack' && !m.heavy ? 1.15 : 1) * (frozen ? TUNING.bow.ice.frozenK : 1));
  e.hp -= dmg;
  e.posture += m.post * (e.state === 'attack' ? 1.25 : 1) * (counter ? 1.4 : 1);
  e.postureDelay = 1.6;
  w.stats.hits++;
  w.combo.n++;
  w.combo.t = 0;
  w.combo.best = Math.max(w.combo.best, w.combo.n);
  w.stats.bestCombo = w.combo.best;
  p.focus = Math.min(TUNING.player.focusMax, p.focus + TUNING.player.focusPerHit * (m.heavy ? 2 : 1));
  const heavy = !!m.heavy;
  w.hitstop = Math.max(w.hitstop, heavy ? TUNING.hitstop.heavy : TUNING.hitstop.light);
  w.events.push({ type: 'hit', who: e.id, by: p.id, dmg, heavy, move: m.key, kick: !!m.kick, dir: dirYaw, x: e.x, z: e.z, combo: w.combo.n });
  if (e.hp <= 0) return kill(w, e, dirYaw, heavy ? 3.2 : 1.6);
  if (e.posture >= e.maxPosture) return breakPosture(w, e, dirYaw);
  // congelado: cortes leves lascam o gelo; golpe pesado ou chute estilhaça
  if (frozen) {
    if (heavy || m.kick || m.guardBreak) shatter(w, e, dirYaw);
    return;
  }
  // reação: armadura (bruto/capitão) só cede a golpes pesados
  const armored = F.superArmor?.includes(e.state) ? true : F.poise ? !heavy : F.armor >= 1 ? !m.guardBreak : F.armor > 0 ? !heavy && e.state === 'attack' : false;
  if (armored) {
    knock(e, dirYaw, m.push * 0.2);
    return;
  }
  // golpes seguidos: depois de 4 reações em 2 s, o inimigo aguenta e devolve
  e.flinches = e.flinchT > 0 ? e.flinches + 1 : 1;
  e.flinchT = 2;
  if (e.flinches >= 5 && !heavy) {
    e.flinches = 0;
    knock(e, dirYaw, m.push * 0.4);
    enemyAttack(w, e, 0, true);
    return;
  }
  knock(e, dirYaw, m.push);
  setState(e, heavy && m.push > 2 ? 'stagger' : 'hit');
  e.hitHeavy = heavy;
  e.move = null;
  e.red = e.glint = false;
  e.yaw = dirYaw + Math.PI;
}

function breakPosture(w, e, dirYaw) {
  setState(e, 'broken');
  e.move = null;
  e.red = e.glint = false;
  e.posture = e.maxPosture;
  e.yaw = dirYaw + Math.PI;
  knock(e, dirYaw, 0.8);
  w.hitstop = Math.max(w.hitstop, TUNING.hitstop.heavy);
  w.events.push({ type: 'postureBreak', who: e.id, x: e.x, z: e.z });
}

function kill(w, e, dirYaw, push) {
  // o clone de água não morre: estoura em água (sem almas, não conta como abate)
  if (e.F.clone) return burstClone(w, e, dirYaw);
  e.alive = false;
  e.hp = 0;
  setState(e, 'dead');
  e.move = null;
  e.red = e.glint = false;
  e.yaw = dirYaw + Math.PI;
  knock(e, dirYaw, push);
  w.stats.kills++;
  if (w.lock === e.id) w.lock = null;
  w.events.push({ type: 'death', who: e.id, x: e.x, z: e.z, dir: dirYaw });
  // almas: vermelhas (vida) e azuis (foco); execuções soltam mais azuis
  const finisher = w.player.state === 'finisher';
  const red = e.F.souls ?? 2;
  const blue = (finisher ? 2 : 0) + (w.rand() < 0.4 ? 1 : 0) + (e.F.boss ? 3 : 0);
  for (let i = 0; i < red + blue; i++) {
    const a = w.rand() * Math.PI * 2, s = 1 + w.rand() * 1.6;
    w.souls.push({
      kind: i < red ? 'red' : 'blue', x: e.x, y: 1.0 + w.rand() * 0.4, z: e.z,
      vx: Math.sin(a) * s, vy: 1.6 + w.rand() * 1.4, vz: Math.cos(a) * s, t: -i * 0.04,
    });
  }
  if (e.F.brain === 'nevoa') nevoaDeath(w, e);
  if (e.F.brain === 'dunas') dunasDeath(w, e, API);
  if (e.F.brain === 'general') generalDeath(w, e);
  // recompensa única do chefe: vida e foco cheios e uma chuva de almas, uma vez por confronto
  const R = e.F.reward;
  if (R && !w.rewarded[e.type]) {
    w.rewarded[e.type] = true;
    const p = w.player;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * R.heal);
    p.focus = Math.max(p.focus, R.focus);
    for (let i = 0; i < R.souls; i++) {
      const a = (i / R.souls) * Math.PI * 2;
      w.souls.push({ kind: i % 2 ? 'blue' : 'red', x: e.x, y: 1.2, z: e.z, vx: Math.sin(a) * 2.2, vy: 2.6 + (i % 3) * 0.5, vz: Math.cos(a) * 2.2, t: -0.3 - i * 0.03 });
    }
    w.stats.bossRewards = (w.stats.bossRewards ?? 0) + 1;
    w.events.push({ type: 'bossReward', who: e.id, name: e.F.name, x: e.x, z: e.z });
  }
}

function updateSouls(w, dt) {
  const p = w.player;
  const S = TUNING.souls;
  for (let i = w.souls.length - 1; i >= 0; i--) {
    const s = w.souls[i];
    s.t += dt;
    if (s.t < S.delay) {
      // flutua e se espalha, desacelerando
      const k = Math.exp(-3 * dt);
      s.vx *= k;
      s.vz *= k;
      s.vy = s.vy * k + Math.sin(s.t * 9 + i) * 0.4 * dt;
    } else {
      // voa para o peito do herói, cada vez mais rápido
      const tx = p.x - s.x, ty = p.y + 1.15 - s.y, tz = p.z - s.z;
      const l = Math.hypot(tx, ty, tz) || 1;
      const sp = 4 + (s.t - S.delay) * 30;
      const k = Math.min(1, 10 * dt);
      s.vx += ((tx / l) * sp - s.vx) * k;
      s.vy += ((ty / l) * sp - s.vy) * k;
      s.vz += ((tz / l) * sp - s.vz) * k;
      if (l < 0.4 || s.t > S.delay + 1.6) {
        w.souls.splice(i, 1);
        if (!p.alive) continue;
        if (s.kind === 'red') p.hp = Math.min(p.maxHp, p.hp + Math.max(1, Math.round(p.maxHp * S.red)));
        else p.focus = Math.min(TUNING.player.focusMax, p.focus + S.blue);
        w.events.push({ type: 'soul', kind: s.kind });
        continue;
      }
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
  }
}

/** Qual finalização: pela direção de onde o herói chega (costas, lado) e pela arma do alvo (lança). */
function finisherKind(w, p, e) {
  const FS = TUNING.finishers;
  const rel = Math.abs(wrap(yawTo(e, p) - e.yaw));
  if (rel >= FS.costas && sabe(w, 'FC')) return 'FC';
  if (rel >= FS.lado && sabe(w, 'FL')) return 'FL';
  if (e.F.longe && sabe(w, 'FN')) return 'FN';
  return 'FF';
}

function startFinisher(w, p, e) {
  const kind = finisherKind(w, p, e);
  const K = TUNING.finishers[kind];
  const relYaw = wrap(e.yaw - yawTo(p, e));
  setState(p, 'finisher');
  p.golpe = kind;
  p.finKind = kind;
  p.move = null;
  p.target = e.id;
  p.iframes = K.dur + 0.3;
  p.yaw = yawTo(p, e);
  p.vx = p.vz = 0;
  setState(e, 'executed');
  // de frente o alvo encara o herói; pelas costas fica de costas; pelo lado fica de lado
  e.yaw = kind === 'FC' ? p.yaw : kind === 'FL' ? p.yaw + (relYaw < 0 ? -Math.PI / 2 : Math.PI / 2) : p.yaw + Math.PI;
  e.vx = e.vz = 0;
  // o alvo fica à distância certa da estocada
  const d = Math.sqrt(dist2(p, e));
  const want = K.want + e.radius * 0.5;
  p.fromX = p.x;
  p.fromZ = p.z;
  p.toX = e.x - Math.sin(p.yaw) * want;
  p.toZ = e.z - Math.cos(p.yaw) * want;
  if (d < want) {
    p.toX = p.x;
    p.toZ = p.z;
  }
  w.slow = { t: 0.45, scale: 0.8 };
  w.events.push({ type: 'finisherStart', who: e.id, by: p.id, x: e.x, z: e.z, kind });
}

function runFinisher(w, p, dt) {
  const F = TUNING.finisher;
  const K = TUNING.finishers[p.finKind ?? 'FF'];
  const e = w.actors.find((a) => a.id === p.target);
  const u = clamp(p.st / 0.22, 0, 1);
  p.x = p.fromX + (p.toX - p.fromX) * smooth(u);
  p.z = p.fromZ + (p.toZ - p.fromZ) * smooth(u);
  if (e && e.alive && p.st >= K.kill && e.state === 'executed') {
    const dirYaw = p.yaw;
    w.stats.finishers++;
    // chefe com várias fases (névoa): o Fim do Duelo tira um pedaço grande da vida em vez de matar
    const fd = e.F.finisherDmg;
    const survived = !!fd && e.hp > e.maxHp * fd;
    if (survived) {
      e.hp -= Math.round(e.maxHp * fd);
      e.posture = e.maxPosture * 0.3;
      setState(e, 'stagger');
      e.hitHeavy = true;
      knock(e, dirYaw, 1.6);
    } else kill(w, e, dirYaw, 1.2);
    w.events.push({ type: 'finisher', who: e.id, by: p.id, x: e.x, z: e.z, dir: dirYaw, survived, kind: p.finKind ?? 'FF' });
    w.hitstop = TUNING.hitstop.finisher;
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * F.heal));
    p.focus = Math.min(TUNING.player.focusMax, p.focus + 1);
    w.combo.n += 3;
    w.combo.t = 0;
    w.combo.best = Math.max(w.combo.best, w.combo.n);
    w.stats.bestCombo = w.combo.best;
    // os outros recuam com medo
    for (const o of w.actors) {
      if (o.team !== 'enemy' || !o.alive || o.F.boss) continue;
      if (dist2(o, p) < K.fear ** 2 && (o.state === 'circle' || o.state === 'approach' || o.state === 'idle')) {
        setState(o, 'feared');
        o.fearT = 1.4 + w.rand() * 0.6;
      }
    }
  }
  if (p.st >= K.dur) setState(p, 'idle');
}

/** Golpe inimigo chega ao jogador. */
function enemyHitsPlayer(w, e, atk) {
  const p = w.player;
  const D = w.diff;
  const dirYaw = yawTo(e, p);
  if (!p.alive || p.state === 'captured') return;
  // esquiva: invulnerável; perfeita se o golpe chega no começo da esquiva
  // `sure`: corte que já passou (o saque do general chega no clique da bainha): esquivar agora não adianta
  if (p.iframes > 0 && !atk.sure && !(p.state === 'duck' && atk.low)) {
    if (((p.state === 'dodge' && p.st <= TUNING.dodge.perfect) || (p.state === 'duck' && p.st <= TUNING.duck.perfect)) && !p.perfectChecked) {
      p.perfectChecked = true;
      p.counterT = TUNING.dodge.counterWindow;
      w.stats.perfectDodges++;
      w.slow = { t: 0.55, scale: 0.25 };
      w.events.push({ type: 'perfectDodge', who: p.id, by: e.id, x: p.x, z: p.z, duck: p.state === 'duck' });
    }
    return;
  }
  const dmg = Math.round(atk.dmg * D.dmg * (1 - (p.mob?.protecao ?? 0)));
  const facing = Math.abs(wrap(p.yaw - (dirYaw + Math.PI))) < 1.35;
  if (p.state === 'block' && facing && !atk.red) {
    const sincePress = w.t - (p.blockPress ?? -9);
    if (sincePress <= (p.toque ? TUNING.parryWindowToque : TUNING.parryWindow)) {
      // aparo perfeito
      w.stats.parries++;
      if (atk.proj) {
        // projétil (arco de ar): desviado, sem efeito em quem lançou
        p.focus = Math.min(TUNING.player.focusMax, p.focus + 0.25);
        w.hitstop = TUNING.hitstop.parry;
        w.events.push({ type: 'parry', who: e.id, by: p.id, x: p.x + Math.sin(dirYaw + Math.PI) * 0.6, z: p.z + Math.cos(dirYaw + Math.PI) * 0.6, dir: dirYaw, proj: true });
        return;
      }
      e.posture += 38 * (e.F.boss ? 0.8 : 1);
      e.postureDelay = 2;
      p.focus = Math.min(TUNING.player.focusMax, p.focus + 0.25);
      w.hitstop = TUNING.hitstop.parry;
      w.slow = { t: 0.35, scale: 0.35 };
      w.events.push({ type: 'parry', who: e.id, by: p.id, x: (p.x + e.x) / 2, z: (p.z + e.z) / 2, dir: dirYaw });
      knock(e, dirYaw + Math.PI, 0.9);
      if (e.posture >= e.maxPosture) breakPosture(w, e, dirYaw + Math.PI);
      else {
        setState(e, 'parried');
        e.move = null;
        e.red = e.glint = false;
      }
      p.counterT = 0.6;
      if (w.rules?.folego) p.stamina = Math.min(p.maxStamina, p.stamina - FOLEGO.aparoPerfeito);
      return;
    }
    // defesa comum: passa um pouco de dano, enche a postura do jogador (a arma e a armadura pesam aqui)
    const chip = Math.max(1, Math.round(dmg * TUNING.blockChip));
    p.hp -= chip;
    w.stats.damageTaken += chip;
    const guardK = p.mob ? ((1.25 - 0.6 * p.mob.defesa) / (1.25 - 0.6 * 0.62)) * p.mob.firmeza : 1;
    p.posture += dmg * TUNING.blockPost * guardK;
    if (w.rules?.folego) {
      gastarFolego(w, p, dmg * FOLEGO.guardaPorDano * guardK);
      // sem fôlego a guarda cede
      if (p.stamina <= 0) p.posture = p.maxPosture;
    }
    p.postureDelay = 1.2;
    knock(p, dirYaw, atk.knock ? 1.2 : 0.55);
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.block);
    if (p.posture >= p.maxPosture) {
      p.posture = p.maxPosture * 0.5;
      setState(p, 'guardBroken');
      w.events.push({ type: 'guardBreak', who: p.id, x: p.x, z: p.z });
    } else w.events.push({ type: 'block', who: p.id, by: e.id, x: (p.x + e.x) / 2, z: (p.z + e.z) / 2, dir: dirYaw });
    return;
  }
  p.hp -= dmg;
  w.stats.damageTaken += dmg;
  w.combo.n = 0;
  p.move = null;
  p.buffer = null;
  knock(p, dirYaw, atk.knock ? 2.6 : 1.0);
  w.hitstop = Math.max(w.hitstop, atk.knock ? TUNING.hitstop.heavy : TUNING.hitstop.light);
  if (atk.knock) {
    setState(p, 'down');
    p.iframes = 1.2;
  } else {
    setState(p, 'hit');
    p.hitDur = 0.42;
    p.iframes = 0.18;
  }
  p.yaw = dirYaw + Math.PI;
  w.events.push({ type: 'hurt', who: p.id, by: e.id, dmg, heavy: !!atk.knock, red: !!atk.red, x: p.x, z: p.z, dir: dirYaw });
  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    setState(p, 'dead');
  }
}

// ------------------------------------------------------------------------------- inimigos
function assignTokens(w) {
  // contra o arco, um atacante a mais ao mesmo tempo (o arqueiro é cercado)
  const max = w.diff.tokens + (w.player.weapon === 'bow' ? 1 : 0);
  const busy = w.actors.filter((a) => a.team === 'enemy' && a.alive && !a.F.brain && (a.state === 'attack' || a.state === 'approach'));
  // a vaga extra (tokensLonge) é ocupada primeiro por quem tem `longe`; o resto usa as vagas comuns
  let freeL = w.diff.tokensLonge ?? 0;
  for (const a of busy) if (a.F.longe && freeL > 0) freeL--;
  let free = max - (busy.length - ((w.diff.tokensLonge ?? 0) - freeL));
  if (free <= 0 && freeL <= 0) return;
  const p = w.player;
  const ready = w.actors
    .filter((a) => a.team === 'enemy' && a.alive && a.state === 'circle' && a.cooldown <= 0 && !a.F.brain)
    .sort((a, b) => dist2(a, p) - dist2(b, p));
  for (const a of ready) {
    if (a.F.longe && freeL > 0) freeL--;
    else if (free > 0) free--;
    else if (freeL > 0) continue;
    else break;
    setState(a, 'approach');
  }
}

/**
 * O adversário vê o golpe saindo: levanta a guarda (cortes leves) ou dá um passo para trás
 * (golpes pesados e às vezes os leves). Só reage quem está de frente, livre e ao alcance.
 */
function foesReact(w, p) {
  const m = p.move;
  for (const e of w.actors) {
    if (e.team !== 'enemy' || !e.alive) continue;
    if (!(e.state === 'circle' || e.state === 'idle' || e.state === 'recover' || e.state === 'approach' || e.state === 'guard')) continue;
    const d = Math.sqrt(dist2(p, e));
    if (d > m.range + (p.lungeLen ?? 0) + e.radius + 0.6) continue;
    if (Math.abs(wrap(yawTo(p, e) - p.yaw)) > (m.arc / 2) * D2R + 0.3) continue;
    const facing = Math.abs(wrap(yawTo(e, p) - e.yaw)) < 1.1;
    if (!facing) continue;
    const F = e.F;
    const k = w.diff.react * (e.id === p.target ? 1 : 0.5);
    const r = w.rand();
    const heavy = m.guardBreak || m.unblockable;
    const pg = heavy ? 0 : F.guard * k;
    const pe = (F.evade ?? 0) * k * (heavy ? 1.5 : 1);
    if (r < pg) {
      if (e.state !== 'guard') setState(e, 'guard');
      e.guardT = TUNING.foeGuard;
      e.yaw = yawTo(e, p);
      e.vx = e.vz = 0;
      w.events.push({ type: 'foeGuard', who: e.id });
    } else if (r < pg + pe) {
      setState(e, 'evade');
      e.evadeYaw = yawTo(p, e) + (w.rand() - 0.5) * 0.8;
      e.yaw = yawTo(e, p);
      e.vx = e.vz = 0;
      w.events.push({ type: 'foeEvade', who: e.id, x: e.x, z: e.z });
    }
  }
}

function enemyAttack(w, e, chainIdx, forced = false) {
  const F = e.F;
  let atk;
  if (chainIdx > 0 && e.lastAtk?.chain) atk = F.attacks[(F.attacks.indexOf(e.lastAtk) + 1) % F.attacks.length];
  else {
    // sorteio ponderado; o vermelho fica mais provável com o jogador defendendo muito
    const p = w.player;
    const weights = F.attacks.map((a) => (a.weight ?? 1) * (a.red && p.state === 'block' ? 2 : 1));
    let r = w.rand() * weights.reduce((s, x) => s + x, 0);
    atk = F.attacks.find((_, i) => (r -= weights[i]) <= 0) ?? F.attacks[0];
    if (forced) atk = F.attacks.find((a) => !a.red) ?? atk;
  }
  // fase 2 do chefe: mais rápido
  const fast = F.boss && e.hp < e.maxHp * 0.5 ? 0.82 : 1;
  e.move = { ...atk, dur: atk.dur * fast, hit: atk.hit * fast, lungeT: [Math.max(0, atk.hit * fast - 0.32), atk.hit * fast] };
  e.lastAtk = atk;
  e.moveT = 0;
  e.hitDone = new Set();
  e.chain = chainIdx;
  e.red = !!atk.red;
  e.glint = false;
  const p = w.player;
  e.yaw = yawTo(e, p);
  e.target = p.id;
  const d = Math.sqrt(dist2(e, p)) - p.radius - e.radius;
  e.lungeLen = clamp(d - 0.7, 0, atk.lunge);
  setState(e, 'attack');
  w.events.push({ type: 'enemySwing', who: e.id, red: e.red, clip: atk.clip });
}

function updateEnemy(w, e, dt) {
  const p = w.player;
  const F = e.F;
  e.st += dt;
  if (e.flinchT > 0) e.flinchT -= dt;
  e.postureDelay -= dt;
  if (!e.alive) {
    damp(e, dt, 5);
    return;
  }
  if (e.poison) {
    tickPoison(w, e, dt);
    if (!e.alive) return;
  }
  if (e.postureDelay <= 0 && e.state !== 'broken' && !e.poison) e.posture = Math.max(0, e.posture - F.regen * dt * (e.hp / e.maxHp < 0.3 ? 0.5 : 1));
  if (e.cooldown > 0 && e.state !== 'attack') e.cooldown -= dt;
  const d = Math.sqrt(dist2(e, p));
  const toP = yawTo(e, p);
  const archer = p.weapon === 'bow';
  // contra o arco o anel aperta e eles acompanham o arqueiro mais depressa
  const ring = (4.4 + (e.id % 3) * 0.7) * (archer ? 0.75 : 1);
  // jornada: dormindo em casa, voltando para casa, penhasco entre os dois
  if (w.jornada && jornadaInimigo(w, e, dt, API)) return;
  // chefes com cérebro próprio; as reações comuns (golpe, cambaleio, postura...) ficam abaixo
  if (F.brain && BRAINS[F.brain](w, e, dt, API, d, toP)) return;

  switch (e.state) {
    case 'enter': {
      // entram pelo portão andando até o anel de combate
      e.yaw = turnTo(e.yaw, toP, 4 * dt);
      const s = F.run * 0.8;
      accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 20, dt);
      if (e.st > e.enterT || d < ring + 2) setState(e, 'circle');
      break;
    }
    case 'idle':
    case 'circle': {
      e.yaw = turnTo(e.yaw, toP, 6 * dt);
      if ((e.circleT -= dt) <= 0) {
        e.circleT = 1.2 + w.rand() * 2;
        e.circleDir = w.rand() < 0.5 ? -1 : 1;
      }
      // mede a distância: deriva devagar no anel e, de tempos em tempos, um passo curto e rápido
      // (para dentro, para trás ou de lado), sempre de frente, na postura
      const radial = clamp((d - ring) * 1.2, -1, 1);
      const tx = Math.sin(toP) * radial + Math.cos(toP) * e.circleDir * 0.45;
      const tz = Math.cos(toP) * radial - Math.sin(toP) * e.circleDir * 0.45;
      const l = Math.hypot(tx, tz) || 1;
      const s = archer && d > ring + 2 ? F.run * 0.62 : F.walk * Math.min(1, l) * 0.7;
      accelerate(e, (tx / l) * s, (tz / l) * s, 9, dt);
      if ((e.stepT = (e.stepT ?? w.rand()) - dt) <= 0 && d < 8 && p.alive) {
        const S = TUNING.foeStep;
        e.stepT = S.every[0] + w.rand() * (S.every[1] - S.every[0]);
        const r = w.rand();
        let dir;
        if (d < ring - 0.9) dir = toP + Math.PI;
        else if (d > ring + 0.9) dir = toP;
        else dir = r < 0.3 ? toP : r < 0.5 ? toP + Math.PI : toP + (r < 0.75 ? 1 : -1) * Math.PI / 2;
        e.vx += Math.sin(dir) * S.speed;
        e.vz += Math.cos(dir) * S.speed;
        w.events.push({ type: 'foeStep', who: e.id });
      }
      if (!p.alive) damp(e, dt, 10);
      break;
    }
    case 'approach': {
      const atkRange = Math.min(...F.attacks.map((a) => a.range)) + e.radius + p.radius - 0.4;
      e.yaw = turnTo(e.yaw, toP, 9 * dt);
      if (d <= atkRange + (F.boss ? 1.5 : 0.6)) {
        enemyAttack(w, e, 0);
      } else {
        const s = d > 6 ? F.run * (archer ? 1.15 : 1) : F.run * 0.75;
        accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 24, dt);
        if (e.st > (archer ? 6 : 4)) {
          setState(e, 'circle');
          e.cooldown = 0.8;
        }
      }
      break;
    }
    case 'attack': {
      const m = e.move;
      e.moveT += dt;
      // acompanha o jogador até pouco antes do impacto (depois fica comprometido)
      if (e.moveT < m.hit - 0.28) e.yaw = turnTo(e.yaw, toP, 5 * dt * w.diff.react);
      runLunge(w, e, dt);
      if (!e.glint && !e.red && e.moveT >= m.hit - 0.36) {
        e.glint = true;
        w.events.push({ type: 'glint', who: e.id });
      }
      if (e.moveT >= m.hit && !e.hitDone.has(-1)) {
        e.hitDone.add(-1);
        e.red = false;
        const reach = m.range + p.radius;
        const da = Math.abs(wrap(toP - e.yaw));
        const dy = p.y - e.y;
        const over = m.low ? dy > 0.5 : Math.abs(dy) > 1.3;
        if (!over && !e.separado && d <= reach && (da <= (m.arc / 2) * D2R || d < 0.9)) enemyHitsPlayer(w, e, m);
        else w.events.push({ type: 'enemyWhiff', who: e.id, jumped: over });
      }
      if (e.state === 'attack' && e.moveT >= m.dur) {
        if (m.chain && e.chain === 0 && d < m.range + 2 && p.alive) enemyAttack(w, e, 1);
        else {
          setState(e, 'recover');
          e.move = null;
          const [a, b] = w.diff.cooldown;
          e.cooldown = (a + w.rand() * (b - a)) * (F.boss ? 0.6 : 1);
        }
      }
      break;
    }
    case 'issenHeld':
      // pego pelo Clarão: paralisado no meio do golpe até o corte chegar
      damp(e, dt, 14);
      if (e.st > 3) setState(e, 'circle');
      break;
    case 'recover':
      damp(e, dt, 12);
      e.yaw = turnTo(e.yaw, toP, 3 * dt);
      if (e.st > 0.35) setState(e, 'circle');
      break;
    case 'guard':
      // contra o arco: avança devagar atrás do escudo até a distância de ataque
      if (e.shieldWalk && d > 2.6) accelerate(e, Math.sin(toP) * F.walk * 0.85, Math.cos(toP) * F.walk * 0.85, 10, dt);
      else damp(e, dt, 12);
      e.yaw = turnTo(e.yaw, toP, 8 * dt);
      if (e.st > (e.guardT ?? 0.7)) {
        e.guardT = 0.7;
        e.shieldWalk = false;
        setState(e, 'circle');
      }
      break;
    case 'evade': {
      // passo para trás rápido; quem tem alcance (lança) devolve logo em seguida
      const E = TUNING.foeEvade;
      const u0 = clamp((e.st - dt) / E.dur, 0, 1), u1 = clamp(e.st / E.dur, 0, 1);
      const f = (u) => 1 - (1 - u) ** 2.2;
      const dd = (f(u1) - f(u0)) * E.dist;
      e.vx = e.vz = 0;
      slide(w, e, Math.sin(e.evadeYaw) * dd, Math.cos(e.evadeYaw) * dd);
      e.yaw = turnTo(e.yaw, toP, 10 * dt);
      if (e.st >= E.dur) {
        const reach = Math.max(...F.attacks.map((a) => a.range)) + p.radius + e.radius;
        if (p.alive && d < reach && w.rand() < (F.riposte ?? 0) * 1.6 * w.diff.react) {
          enemyAttack(w, e, 0, true);
          w.events.push({ type: 'riposte', who: e.id });
        } else setState(e, 'circle');
      }
      break;
    }
    case 'hit':
      damp(e, dt, 9);
      if (e.st > (e.hitHeavy ? 0.6 : 0.42)) setState(e, 'circle');
      break;
    case 'stagger':
      damp(e, dt, 6);
      if (e.st > 0.95) setState(e, 'circle');
      break;
    case 'parried':
      damp(e, dt, 9);
      if (e.st > (F.parriedT ?? 0.95)) setState(e, 'circle');
      break;
    case 'broken':
      damp(e, dt, 8);
      if (e.st > (F.boss ? 2.0 : 2.6)) {
        e.posture = e.maxPosture * 0.4;
        setState(e, 'circle');
      }
      break;
    case 'feared':
      e.yaw = turnTo(e.yaw, toP, 5 * dt);
      accelerate(e, -Math.sin(toP) * F.walk, -Math.cos(toP) * F.walk, 10, dt);
      if (e.st > e.fearT) setState(e, 'circle');
      break;
    case 'executed':
      damp(e, dt, 20);
      break;
    case 'frozen':
      // preso no gelo: não anda, não ataca
      e.vx = e.vz = 0;
      if (e.st >= e.frozenT) {
        setState(e, 'circle');
        w.events.push({ type: 'thaw', who: e.id, x: e.x, z: e.z });
      }
      break;
    case 'shocked':
      damp(e, dt, 14);
      if (e.st >= e.shockT) setState(e, 'circle');
      break;
  }
}

// ------------------------------------------------------------------------------- arco
const BOW_STATES = new Set(['shoot', 'aim', 'loose', 'flurryCharge', 'flurry', 'triad', 'blast', 'thunderCharge', 'poison', 'ice']);
function bowCancel(state) {
  const B = TUNING.bow;
  return state === 'shoot' ? B.quick.cancel : state === 'triad' ? B.triad.cancel : state === 'blast' ? B.blast.cancel : state === 'poison' ? B.poison.cancel : state === 'ice' ? B.ice.cancel : B.loose.cancel;
}
const BOW_REACT_STATES = new Set(['circle', 'idle', 'recover', 'approach', 'guard']);

/** Alvo do arco: o travado, senão o mais perto num cone estreito à frente (até 28 m). */
function bowTarget(w, p, dirYaw, lockT) {
  if (lockT && lockT.alive) return lockT;
  let best = null, bs = Infinity;
  for (const e of w.actors) {
    if (e.team === p.team || !e.alive || e.state === 'enter' || e.state === 'executed') continue;
    const d = Math.sqrt(dist2(p, e));
    if (d > TUNING.bow.range) continue;
    const da = Math.abs(wrap(yawTo(p, e) - dirYaw));
    if (da > (d < 4 ? 1.3 : 0.75)) continue;
    const sc = d * 0.12 + da * 3 + (e.state === 'broken' ? -1 : 0);
    if (sc < bs) {
      bs = sc;
      best = e;
    }
  }
  return best;
}

/** Alvos para o tiro triplo: até três inimigos diferentes à frente. */
function bowTargets(w, p, n) {
  return w.actors
    .filter((e) => e.team !== p.team && e.alive && e.state !== 'enter' && e.state !== 'executed' && dist2(p, e) < TUNING.bow.range ** 2 && Math.abs(wrap(yawTo(p, e) - p.yaw)) < 0.8)
    .sort((a, b) => dist2(p, a) - dist2(p, b))
    .slice(0, n);
}

function startBow(w, p, b, dirYaw, lockT, inp) {
  const B = TUNING.bow;
  const chained = p.state === 'shoot' || p.state === 'triad' || w.t - p.lastFireT < 0.45;
  let kind;
  if (b === 'light') {
    kind = 'shoot';
    p.shotChain = chained ? p.shotChain + 1 : 1;
  } else if (b === 'heavy') {
    // □ △ = veneno; □ □ △ = triplo; △ sozinho = tiro tenso
    kind = chained && p.shotChain >= 2 ? 'triad' : chained && p.shotChain === 1 ? 'poison' : 'aim';
    p.shotChain = 0;
  } else {
    // □ ○ = gelo (com foco); ○ = explosiva (segurar vira trovão, decidido na puxada)
    kind = chained && p.shotChain >= 1 && p.focus >= B.ice.cost ? 'ice' : 'blast';
    p.shotChain = 0;
  }
  setState(p, kind);
  p.move = null;
  p.fired = false;
  p.released = false;
  p.decided = false;
  // o arco mira para onde a câmera olha (andar para trás não vira o tiro); sem câmera, para o direcional
  const aimDir = inp.aimYaw !== undefined ? inp.aimYaw : dirYaw;
  const t = bowTarget(w, p, aimDir, lockT);
  p.target = t ? t.id : null;
  if (t) p.yaw = turnTo(p.yaw, yawTo(p, t), kind === 'shoot' ? 1.2 : 0.6);
  else p.yaw = aimDir;
  w.events.push({ type: 'draw', who: p.id, kind, chain: p.shotChain });
  // quem tem escudo se protege ao ver o arco tenso apontado para si
  if (t && kind !== 'shoot') foesReactArrow(w, p, t, kind, 'draw');
}

function bowMoveSpeed(p) {
  const B = TUNING.bow;
  return p.state === 'shoot' ? B.quick.move : p.state === 'aim' || p.state === 'thunderCharge' ? B.aim.move : p.state === 'flurryCharge' ? B.flurry.move : p.state === 'loose' ? 1.6 : p.state === 'flurry' ? 0.5 : 1.0;
}

function runBow(w, p, dt, inp, lockT, mag) {
  const B = TUNING.bow;
  // anda devagar (de lado / para trás), sempre de frente para o alvo
  let t = p.target && w.actors.find((e) => e.id === p.target && e.alive);
  if (!t && lockT) t = lockT;
  if (mag > 0.1) {
    const my = Math.atan2(inp.mx, inp.mz);
    const s = bowMoveSpeed(p) * mag;
    accelerate(p, Math.sin(my) * s, Math.cos(my) * s, 20, dt);
  } else damp(p, dt, 18);
  if (t) p.yaw = turnTo(p.yaw, yawTo(p, t), 10 * dt);
  else if (inp.aimYaw !== undefined) p.yaw = turnTo(p.yaw, inp.aimYaw, 6 * dt);
  void lockT;

  switch (p.state) {
    case 'shoot': {
      const Q = B.quick;
      if (!p.fired && p.st >= Q.release) {
        // □ ainda apertado e foco disponível: a flecha não sai, começa a carregar a rajada
        if (inp.lightHeld && p.focus >= B.flurry.cost) {
          setState(p, 'flurryCharge');
          w.events.push({ type: 'flurryCharge', who: p.id });
          return;
        }
        p.fired = true;
        fireArrow(w, p, { kind: 'quick', speed: Q.speed, dmg: Q.dmg, post: Q.post, target: t, aimY: 1.2 });
      }
      if (p.st >= Q.dur) setState(p, 'idle');
      break;
    }
    case 'aim': {
      const A = B.aim;
      if (!inp.heavyHeld) p.released = true;
      if ((p.released || p.st > A.maxHold) && p.st >= A.min) {
        const kk = clamp((p.st - A.min) / (A.full - A.min), 0, 1);
        const full = kk >= 0.98;
        fireArrow(w, p, {
          kind: full ? 'full' : 'heavy', speed: A.speed, dmg: Math.round(A.dmg[0] + (A.dmg[1] - A.dmg[0]) * kk), post: A.post[0] + (A.post[1] - A.post[0]) * kk,
          target: t, aimY: kk > 0.5 ? 1.62 : 1.25, pierce: kk >= A.pierceAt, power: kk,
        });
        setState(p, 'loose');
        p.fired = true;
        p.loosePower = kk;
      }
      break;
    }
    case 'loose':
      if (p.st >= B.loose.dur) setState(p, 'idle');
      break;
    case 'flurryCharge': {
      const F = B.flurry;
      if (!inp.lightHeld || p.st > F.full + 0.9) {
        const k = clamp(p.st / F.full, 0, 1);
        p.flurryN = Math.round(F.min + (F.max - F.min) * k);
        p.flurryFired = 0;
        p.focus -= F.cost;
        setState(p, 'flurry');
        w.events.push({ type: 'flurry', who: p.id, n: p.flurryN });
        if (t) foesReactArrow(w, p, t, 'flurry', 'release');
      }
      break;
    }
    case 'flurry': {
      const F = B.flurry;
      while (p.flurryFired < p.flurryN && p.st >= p.flurryFired * F.every) {
        const i = p.flurryFired++;
        const sp = (w.rand() - 0.5) * 2 * F.spread;
        fireArrow(w, p, { kind: 'flurry', speed: F.speed, dmg: F.dmg, post: F.post, target: t, aimY: 0.9 + w.rand() * 0.75, spread: sp, quiet: i > 0 });
      }
      if (p.st >= p.flurryN * F.every + 0.3) {
        p.lastFireT = w.t;
        setState(p, 'idle');
      }
      break;
    }
    case 'triad': {
      const T = B.triad;
      if (!p.fired && p.st >= T.release) {
        p.fired = true;
        const ts = bowTargets(w, p, 3);
        for (let i = 0; i < 3; i++) {
          const tt = ts.length > 1 ? ts[i % ts.length] : t;
          const spread = ts.length > 1 && ts[i] ? 0 : (i - 1) * T.spread;
          fireArrow(w, p, { kind: 'triad', speed: T.speed, dmg: T.dmg, post: T.post, target: tt, aimY: 1.25, spread, quiet: i > 0 });
        }
      }
      if (p.st >= T.dur) setState(p, 'idle');
      break;
    }
    case 'blast': {
      const X = B.blast;
      // ○ ainda apertado: vira a flecha do trovão (carrega); sem munição e sem segurar, avisa
      if (!p.fired && !p.decided && p.st >= B.thunder.decide) {
        p.decided = true;
        if (inp.block && p.focus >= B.thunder.cost) {
          setState(p, 'thunderCharge');
          w.events.push({ type: 'thunderCharge', who: p.id });
          return;
        }
        if (p.blastAmmo <= 0) {
          w.events.push({ type: 'noAmmo', who: p.id });
          setState(p, 'idle');
          return;
        }
      }
      if (!p.fired && p.st >= X.release) {
        p.fired = true;
        p.blastAmmo--;
        fireArrow(w, p, { kind: 'blast', speed: X.speed, dmg: X.dmg, post: X.post, target: t, aimY: 1.0, blast: true });
      }
      if (p.st >= X.dur) setState(p, 'idle');
      break;
    }
    case 'thunderCharge': {
      const H = B.thunder;
      if (!inp.block || p.st > H.maxHold) {
        const k = clamp(0.35 + 0.65 * (p.st / H.full), 0, 1);
        p.focus -= H.cost;
        fireArrow(w, p, { kind: 'thunder', speed: H.speed, dmg: Math.round(H.dmg[0] + (H.dmg[1] - H.dmg[0]) * k), post: H.post, target: t, aimY: 1.2, power: k, thunder: true });
        setState(p, 'loose');
        p.fired = true;
      }
      break;
    }
    case 'poison': {
      const V = B.poison;
      if (!p.fired && p.st >= V.release) {
        p.fired = true;
        fireArrow(w, p, { kind: 'poison', speed: V.speed, dmg: V.dmg, post: V.post, target: t, aimY: 1.25 });
      }
      if (p.st >= V.dur) setState(p, 'idle');
      break;
    }
    case 'ice': {
      const I = B.ice;
      if (!p.fired && p.st >= I.release) {
        p.fired = true;
        p.focus -= I.cost;
        fireArrow(w, p, { kind: 'ice', speed: I.speed, dmg: I.dmg, post: I.post, target: t, aimY: 1.1, pierce: true, ice: true });
      }
      if (p.st >= I.dur) setState(p, 'idle');
      break;
    }
  }
}

/** No ar com o arco: □ = tiro aéreo (o impulso segura a queda, até 3 por pulo); △ = chuva de flechas. */
function airBow(w, p, dt, inp, lockT) {
  const B = TUNING.bow;
  const b = p.buffer;
  const high = p.y - groundAt(w, p.x, p.z) > 0.25;
  if (b === 'light' && high && p.airShotT < 0 && p.airShots < B.air.max) {
    p.buffer = null;
    p.airShots++;
    p.airShotT = 0;
    p.airFired = false;
    const t = bowTarget(w, p, inp.aimYaw ?? p.yaw, lockT);
    p.target = t ? t.id : null;
    w.events.push({ type: 'draw', who: p.id, kind: 'air' });
  } else if (b === 'heavy' && high && p.airShotT < 0 && p.focus >= B.rain.cost) {
    p.buffer = null;
    p.focus -= B.rain.cost;
    p.airShotT = 0;
    p.airFired = true;
    p.vy = Math.max(p.vy, B.air.hang);
    const t = bowTarget(w, p, inp.aimYaw ?? p.yaw, lockT);
    const R = B.rain;
    const yaw = t ? yawTo(p, t) : p.yaw;
    p.yaw = yaw;
    const cx = t ? t.x : p.x + Math.sin(yaw) * 7, cz = t ? t.z : p.z + Math.cos(yaw) * 7;
    w.rains.push({ x: cx, z: cz, target: t ? t.id : null, t: -R.delay, fired: 0 });
    // a flecha-guia sobe em arco
    fireArrow(w, p, { kind: 'sky', speed: 30, dmg: 0, post: 0, target: null, aimY: 0, up: 1.3 });
    w.events.push({ type: 'rain', who: p.id, x: cx, z: cz });
  }
  if (p.airShotT >= 0) {
    p.airShotT += dt;
    const t = p.target && w.actors.find((e) => e.id === p.target && e.alive);
    if (t) p.yaw = turnTo(p.yaw, yawTo(p, t), 14 * dt);
    if (!p.airFired && p.airShotT >= B.air.release) {
      p.airFired = true;
      p.vy = Math.max(p.vy, B.air.hang);
      const Q = B.quick;
      fireArrow(w, p, { kind: 'quick', speed: Q.speed, dmg: Q.dmg + 2, post: Q.post, target: t, aimY: 1.1 });
    }
    if (p.airShotT >= B.air.dur) p.airShotT = -1;
  }
}

/**
 * Dispara uma flecha. Com alvo: mira no peito (ou cabeça no tiro tenso), adianta o movimento dele e
 * compensa a queda; sem alvo: reto para a frente.
 */
function fireArrow(w, p, o) {
  const B = TUNING.bow;
  const yaw0 = p.yaw;
  const sx = p.x + Math.sin(yaw0) * 0.62 + Math.cos(yaw0) * 0.04;
  const sz = p.z + Math.cos(yaw0) * 0.62 - Math.sin(yaw0) * 0.04;
  const sy = p.y + 1.46;
  let vx, vy, vz;
  const t = o.target;
  if (t) {
    const sc = t.F?.scale ?? 1;
    let tx = t.x, tz = t.z;
    let flight = Math.hypot(tx - sx, tz - sz) / o.speed;
    // adianta o alvo pelo tempo de voo (duas iterações bastam)
    for (let i = 0; i < 2; i++) {
      tx = t.x + t.vx * flight * 0.8;
      tz = t.z + t.vz * flight * 0.8;
      flight = Math.hypot(tx - sx, tz - sz) / o.speed;
    }
    const ty = t.y + o.aimY * sc;
    const yaw = Math.atan2(tx - sx, tz - sz) + (o.spread ?? 0);
    const hs = o.speed;
    flight = Math.max(0.02, flight);
    vx = Math.sin(yaw) * hs;
    vz = Math.cos(yaw) * hs;
    vy = (ty - sy) / flight + 0.5 * B.g * flight;
    if (!o.quiet) p.yaw = Math.atan2(tx - p.x, tz - p.z);
  } else {
    const yaw = yaw0 + (o.spread ?? 0);
    const up = o.up ?? 0.02;
    vx = Math.sin(yaw) * o.speed * Math.cos(up);
    vz = Math.cos(yaw) * o.speed * Math.cos(up);
    vy = Math.sin(up) * o.speed;
  }
  const a = {
    id: w.nextArrow++, kind: o.kind, x: sx, y: sy, z: sz, vx, vy, vz, t: 0, dmg: o.dmg, post: o.post,
    pierce: !!o.pierce, blast: !!o.blast, thunder: !!o.thunder, ice: !!o.ice, power: o.power ?? 0, hits: new Set(), alive: true,
  };
  w.arrows.push(a);
  p.lastFireT = w.t;
  w.events.push({ type: 'arrowFire', who: p.id, id: a.id, kind: a.kind, quiet: !!o.quiet, x: sx, y: sy, z: sz });
  // o lanceiro (ágil) desvia de lado ao ver a flecha sair
  if (t && !o.quiet && o.kind !== 'quick') foesReactArrow(w, p, t, o.kind, 'release');
  return a;
}

/** Defesa dos rivais contra o arco: escudo erguido (avançando atrás dele), aparo do capitão, passo de lado do lanceiro. */
function foesReactArrow(w, p, t, kind, when) {
  if (!t.alive || !BOW_REACT_STATES.has(t.state)) return;
  const F = t.F, k = w.diff.react, r = w.rand();
  const shield = t.type === 'soldado' || t.type === 'capitao';
  if (when === 'draw' && shield && kind !== 'blast') {
    if (r < F.guard * 1.8 * k) {
      if (t.state !== 'guard') setState(t, 'guard');
      t.guardT = t.st + (kind === 'aim' ? 2.4 : 1.0);
      t.shieldWalk = t.type === 'soldado';
      t.yaw = yawTo(t, p);
      w.events.push({ type: 'foeGuard', who: t.id, arrow: true });
    }
  } else if (when === 'release' && !shield && t.state !== 'guard') {
    if (r < (F.evade ?? 0) * 1.4 * k) {
      setState(t, 'evade');
      t.evadeYaw = yawTo(p, t) + (w.rand() < 0.5 ? 1 : -1) * Math.PI * 0.5;
      t.yaw = yawTo(t, p);
      t.vx = t.vz = 0;
      w.events.push({ type: 'foeEvade', who: t.id, x: t.x, z: t.z, arrow: true });
    }
  }
}

/** Voo das flechas: leve queda, acerto por segmento (nada atravessa por ser rápido), cravam no chão. */
function updateArrows(w, dt) {
  const B = TUNING.bow;
  const R = B.rain;
  // chuva de flechas: caem do alto em volta do alvo (acompanhando-o)
  for (let i = w.rains.length - 1; i >= 0; i--) {
    const r = w.rains[i];
    r.t += dt;
    const t = r.target && w.actors.find((e) => e.id === r.target && e.alive);
    if (t) {
      r.x += (t.x - r.x) * Math.min(1, 4 * dt);
      r.z += (t.z - r.z) * Math.min(1, 4 * dt);
    }
    if (r.t < 0) continue;
    const due = Math.min(R.n, Math.floor((r.t / R.over) * R.n) + 1);
    while (r.fired < due) {
      r.fired++;
      // parte das flechas cai sobre quem está na área; o resto se espalha
      const inside = w.actors.filter((e) => e.team === 'enemy' && e.alive && e.state !== 'enter' && Math.hypot(e.x - r.x, e.z - r.z) < R.r + 1);
      const a = w.rand() * Math.PI * 2;
      let x, z;
      if (inside.length && w.rand() < R.aimed) {
        const e = inside[Math.floor(w.rand() * inside.length)];
        const rr = w.rand() * e.radius * 0.8;
        x = e.x + Math.sin(a) * rr + e.vx * 0.3;
        z = e.z + Math.cos(a) * rr + e.vz * 0.3;
      } else {
        const rr = Math.sqrt(w.rand()) * R.r;
        x = r.x + Math.sin(a) * rr;
        z = r.z + Math.cos(a) * rr;
      }
      w.arrows.push({
        id: w.nextArrow++, kind: 'rain', x: x - 1.2, y: 10, z: z - 0.4, vx: 3.2, vy: -28, vz: 1.1, t: 0, dmg: R.dmg, post: R.post,
        pierce: false, blast: false, power: 0, hits: new Set(), alive: true,
      });
    }
    if (r.fired >= R.n) w.rains.splice(i, 1);
  }
  for (let i = w.arrows.length - 1; i >= 0; i--) {
    const a = w.arrows[i];
    a.t += dt;
    if (a.kind !== 'rain') a.vy -= B.g * dt;
    const x0 = a.x, y0 = a.y, z0 = a.z;
    const x1 = x0 + a.vx * dt, y1 = y0 + a.vy * dt, z1 = z0 + a.vz * dt;
    let end = null;
    // inimigos
    if (a.kind !== 'sky') {
      const sx = x1 - x0, sz = z1 - z0, l2 = sx * sx + sz * sz || 1e-9;
      for (const e of w.actors) {
        if (e.team !== 'enemy' || !e.alive || e.state === 'enter' || e.state === 'executed' || a.hits.has(e.id)) continue;
        let u = ((e.x - x0) * sx + (e.z - z0) * sz) / l2;
        u = clamp(u, 0, 1);
        const px = x0 + sx * u, pz = z0 + sz * u, py = y0 + (y1 - y0) * u;
        // a flecha de gelo pega quem está no rumo (faixa larga em volta da linha de voo)
        const reach = e.radius + (a.ice ? B.ice.path : 0.06);
        if ((px - e.x) ** 2 + (pz - e.z) ** 2 > reach ** 2) continue;
        const sc = e.F.scale;
        if (py < e.y + (a.ice ? -0.4 : 0.1) || py > e.y + (a.ice ? 2.4 : 1.86) * sc) continue;
        a.hits.add(e.id);
        if (a.thunder) {
          end = { x: px, y: py, z: pz, thunder: e.id };
          break;
        }
        if (a.ice) {
          freezeHit(w, a, e, px, py, pz);
          continue;
        }
        const head = a.kind !== 'rain' && py > e.y + 1.5 * sc;
        const res = arrowHit(w, a, e, head, px, py, pz);
        if (a.blast) {
          end = { x: px, y: py, z: pz, blast: true };
          break;
        }
        if (res === 'blocked' || !a.pierce) {
          end = { x: px, y: py, z: pz, inFoe: e.id };
          break;
        }
      }
    }
    if (!end) {
      // chão, caixotes, colunas, muro
      const g = groundAt(w, x1, z1);
      if (y1 <= g) end = { x: x1, y: g, z: z1, ground: true };
      else
        for (const o of w.map.obstacles) {
          if (o.h !== undefined && y1 > o.h) continue;
          if ((x1 - o.x) ** 2 + (z1 - o.z) ** 2 < o.r * o.r) {
            end = { x: x1, y: y1, z: z1, ground: true };
            break;
          }
        }
      if (!end && Math.hypot(x1, z1) > w.map.radius + 0.6) end = { x: x1, y: y1, z: z1, ground: true, wall: true };
    }
    if (end) {
      a.alive = false;
      w.arrows.splice(i, 1);
      if (a.blast) explode(w, a, end.x, Math.max(end.y, 0.2), end.z);
      else if (a.thunder) thunderStrike(w, a, end.x, end.y, end.z, end.thunder ?? null);
      if (a.ice && end.ground) frostBurst(w, a, end.x, Math.max(end.y, 0.05), end.z);
      if (a.blast || a.thunder) continue;
      if (end.ground && a.kind !== 'sky') w.events.push({ type: 'arrowStick', id: a.id, kind: a.kind, x: end.x, y: end.y, z: end.z, vx: a.vx, vy: a.vy, vz: a.vz, wall: !!end.wall });
      continue;
    }
    a.x = x1;
    a.y = y1;
    a.z = z1;
    if (a.t > (a.kind === 'sky' ? 0.7 : B.life)) {
      a.alive = false;
      w.arrows.splice(i, 1);
      if (a.ice) frostBurst(w, a, a.x, a.y, a.z);
    }
  }
}

/** Flecha no inimigo: escudo de frente defende; cabeça e costas valem mais; só tiros fortes derrubam. */
function arrowHit(w, a, e, head, x, y, z) {
  const B = TUNING.bow;
  const p = w.player;
  const F = e.F;
  const dirYaw = Math.atan2(a.vx, a.vz);
  const front = Math.abs(wrap(e.yaw - (dirYaw + Math.PI))) < 1.15;
  const strong = a.kind === 'heavy' || a.kind === 'full';
  if (e.shieldUp && a.kind !== 'rain' && shieldCovers(e, dirYaw + Math.PI)) {
    const q = shieldPoint(e, dirYaw + Math.PI);
    e.shield.hits++;
    w.events.push({ type: 'duShieldHit', who: e.id, id: a.id, x: q.x, y, z: q.z, dir: dirYaw, arrow: true });
    return 'blocked';
  }
  if (F.autoGuard && a.kind !== 'rain' && autoGuard(w, e, strong || a.blast || a.thunder ? 'strongArrow' : 'arrow', dirYaw, y, API)) return 'blocked';
  if (F.arrowCut && a.kind !== 'rain' && !a.blast && cutArrow(w, e, a, dirYaw, strong, API)) return 'blocked';
  if (a.kind !== 'rain' && !a.blast && front) {
    const shield = e.type === 'soldado' || !!F.arrowShield;
    const parry = e.type === 'capitao';
    const ready = e.state === 'guard' || ((e.state === 'circle' || e.state === 'idle' || e.state === 'approach' || e.state === 'recover') && w.rand() < F.guard * (shield ? 0.7 : 0.4) * w.diff.react);
    if ((shield || parry) && ready) {
      e.posture += a.post * (strong ? 1.1 : 0.5);
      e.postureDelay = 1.2;
      if (e.state !== 'guard') {
        setState(e, 'guard');
        e.guardT = 0.6;
      }
      e.yaw = dirYaw + Math.PI;
      if (strong) knock(e, dirYaw, 0.4 + a.power * 0.8);
      w.events.push({ type: 'arrowBlock', who: e.id, id: a.id, x, y, z, strong, parry });
      if (e.posture >= e.maxPosture) breakPosture(w, e, dirYaw);
      return 'blocked';
    }
  }
  const frozen = e.state === 'frozen';
  const k = (head ? B.headK : 1) * (!front && a.kind !== 'rain' ? B.backK : 1) * (e.state === 'broken' ? 1.5 : 1) * (frozen ? B.ice.frozenK : 1);
  const dmg = Math.max(1, Math.round(a.dmg * k));
  e.hp -= dmg;
  e.posture += a.post * (head ? 1.3 : 1) * (F.arrowPost ?? 1);
  e.postureDelay = 1.4;
  w.stats.hits++;
  w.combo.n++;
  w.combo.t = 0;
  w.combo.best = Math.max(w.combo.best, w.combo.n);
  w.stats.bestCombo = w.combo.best;
  p.focus = Math.min(TUNING.player.focusMax, p.focus + TUNING.player.focusPerHit * (strong ? 1.5 : 0.45));
  if (strong) w.hitstop = Math.max(w.hitstop, a.kind === 'full' ? 0.07 : 0.045);
  w.events.push({ type: 'arrowHit', who: e.id, id: a.id, kind: a.kind, dmg, crit: head, back: !front, x, y, z, vx: a.vx, vy: a.vy, vz: a.vz, dir: dirYaw, combo: w.combo.n, power: a.power });
  if (a.kind === 'poison') poisonFoe(w, e);
  if (e.hp <= 0) return kill(w, e, dirYaw, strong ? 2.4 : 0.8);
  if (e.posture >= e.maxPosture) return breakPosture(w, e, dirYaw);
  // congelado: fica preso no gelo; só o tiro tenso estilhaça
  if (frozen) {
    if (strong) shatter(w, e, dirYaw);
    return;
  }
  // reação: tiro tenso faz cambalear (o bruto só no tiro cheio); flechas leves só fazem tremer
  if (strong) {
    const resists = F.armor >= 1 ? a.kind !== 'full' : F.armor > 0 ? e.state === 'attack' && a.power < 0.9 : false;
    knock(e, dirYaw, resists ? 0.25 : 1.0 + a.power);
    if (!resists) {
      setState(e, a.power > 0.6 ? 'stagger' : 'hit');
      e.hitHeavy = true;
      e.move = null;
      e.red = e.glint = false;
    }
  } else if (F.flinch && e.state !== 'attack' && e.state !== 'evade' && e.state !== 'broken' && e.state !== 'stagger') {
    knock(e, dirYaw, 0.12);
    if (head || e.state !== 'hit') {
      setState(e, 'hit');
      e.hitHeavy = false;
    }
  }
}

/** Flecha explosiva: estouro em área, derruba quem não tem armadura. */
function explode(w, a, x, y, z) {
  const X = TUNING.bow.blast;
  let n = 0;
  for (const e of w.actors) {
    if (e.team !== 'enemy' || !e.alive || e.state === 'enter' || e.state === 'executed') continue;
    if (Math.abs(e.y - y) > 2.2) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d > X.r + e.radius) continue;
    const f = 1 - 0.5 * clamp(d / X.r, 0, 1);
    const dirYaw = d > 0.05 ? Math.atan2(e.x - x, e.z - z) : Math.atan2(a.vx, a.vz);
    const dmg = Math.round(X.dmg * f * (e.state === 'broken' ? 1.5 : 1));
    e.hp -= dmg;
    e.posture += X.post * f;
    e.postureDelay = 1.6;
    n++;
    w.stats.hits++;
    w.combo.n++;
    w.combo.t = 0;
    w.combo.best = Math.max(w.combo.best, w.combo.n);
    w.stats.bestCombo = w.combo.best;
    w.events.push({ type: 'arrowHit', who: e.id, id: a.id, kind: 'blast', dmg, crit: false, back: false, x: e.x, y: e.y + 1.1, z: e.z, dir: dirYaw, combo: w.combo.n, power: 1 });
    if (e.hp <= 0) {
      kill(w, e, dirYaw, 3.2);
      continue;
    }
    if (e.posture >= e.maxPosture) {
      breakPosture(w, e, dirYaw);
      continue;
    }
    if (e.F.armor >= 1) knock(e, dirYaw, 0.8);
    else {
      knock(e, dirYaw, 2.4 * f);
      setState(e, 'stagger');
      e.hitHeavy = true;
      e.move = null;
      e.red = e.glint = false;
      e.yaw = dirYaw + Math.PI;
    }
  }
  w.player.focus = Math.min(TUNING.player.focusMax, w.player.focus + TUNING.player.focusPerHit * n);
  w.hitstop = Math.max(w.hitstop, 0.06);
  w.events.push({ type: 'blast', x, y, z, r: X.r, hits: n });
}

// ------------------------------------------------------------------------------- flechas elementais
function elementDamage(w, e, dmg, post, dirYaw, kind, x, y, z) {
  e.hp -= dmg;
  e.posture += post;
  e.postureDelay = 1.4;
  w.stats.hits++;
  w.combo.n++;
  w.combo.t = 0;
  w.combo.best = Math.max(w.combo.best, w.combo.n);
  w.stats.bestCombo = w.combo.best;
  w.events.push({ type: 'arrowHit', who: e.id, kind, dmg, crit: false, back: false, x, y, z, vx: Math.sin(dirYaw), vy: 0, vz: Math.cos(dirYaw), dir: dirYaw, combo: w.combo.n, power: 1, noStick: true });
  if (e.hp <= 0) {
    kill(w, e, dirYaw, 1.2);
    return false;
  }
  return true;
}

/** Veneno: cada dose soma dano por segundo (até 3); dura 7 s, renovado a cada flecha. */
function poisonFoe(w, e) {
  const V = TUNING.bow.poison;
  const st = e.poison ? Math.min(V.stacks, e.poison.stacks + 1) : 1;
  e.poison = { t: V.time, stacks: st, acc: e.poison?.acc ?? 0 };
  w.events.push({ type: 'poisoned', who: e.id, stacks: st, x: e.x, z: e.z });
}
function tickPoison(w, e, dt) {
  const V = TUNING.bow.poison;
  const P = e.poison;
  P.t -= dt;
  P.acc += dt;
  if (P.acc >= V.tick) {
    P.acc -= V.tick;
    const dmg = Math.max(1, Math.round(V.dps * P.stacks * V.tick));
    e.hp -= dmg;
    w.player.focus = Math.min(TUNING.player.focusMax, w.player.focus + 0.01);
    w.events.push({ type: 'poisonTick', who: e.id, dmg, x: e.x, y: e.y + 1.7 * e.F.scale, z: e.z, stacks: P.stacks });
    if (e.hp <= 0) {
      e.poison = null;
      kill(w, e, e.yaw + Math.PI, 0.3);
      w.events.push({ type: 'poisonKill', who: e.id });
      return;
    }
  }
  if (P.t <= 0) e.poison = null;
}

/** Trovão: o raio cai no alvo (ou onde a flecha cravou) e salta para os vizinhos, paralisando. */
function thunderStrike(w, a, x, y, z, firstId) {
  const H = TUNING.bow.thunder;
  const live = (e) => e.team === 'enemy' && e.alive && e.state !== 'enter' && e.state !== 'executed';
  let cur = firstId !== null ? w.actors.find((e) => e.id === firstId) : null;
  if (!cur) {
    // cravou no chão: o raio procura quem está perto do ponto
    cur = w.actors.filter((e) => live(e) && Math.hypot(e.x - x, e.z - z) < 2.4).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0] ?? null;
  }
  const chain = [];
  const hit = new Set();
  let dmg = a.dmg, from = { x, z };
  for (let i = 0; cur && i <= H.chain; i++) {
    hit.add(cur.id);
    const dirYaw = Math.atan2(cur.x - from.x, cur.z - from.z) || Math.atan2(a.vx, a.vz);
    chain.push({ id: cur.id, x: cur.x, y: cur.y + 1.1 * cur.F.scale, z: cur.z });
    if (elementDamage(w, cur, Math.round(dmg), H.post * (i ? H.chainK : 1), dirYaw, 'thunder', cur.x, cur.y + 1.3 * cur.F.scale, cur.z)) {
      if (cur.posture >= cur.maxPosture) breakPosture(w, cur, dirYaw);
      else if (cur.state !== 'frozen') {
        setState(cur, 'shocked');
        cur.shockT = cur.F.boss ? H.stunBoss : H.stun * (i ? 0.75 : 1);
        cur.move = null;
        cur.red = cur.glint = false;
        cur.vx = cur.vz = 0;
      }
    }
    from = cur;
    dmg *= H.chainK;
    const c = cur;
    cur = w.actors.filter((e) => live(e) && !hit.has(e.id) && Math.hypot(e.x - c.x, e.z - c.z) < H.chainR).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0] ?? null;
  }
  w.player.focus = Math.min(TUNING.player.focusMax, w.player.focus + TUNING.player.focusPerHit * chain.length * 0.5);
  w.hitstop = Math.max(w.hitstop, 0.07);
  w.events.push({ type: 'thunder', x, y, z, chain, power: a.power });
}

/** Gelo: congela por alguns segundos (menos no bruto e no capitão) e dá dano. */
function freezeHit(w, a, e, x, y, z) {
  const I = TUNING.bow.ice;
  const dirYaw = Math.atan2(a.vx, a.vz);
  if (!elementDamage(w, e, a.dmg, a.post, dirYaw, 'ice', x, Math.max(y, e.y + 1), z)) return;
  if (e.posture >= e.maxPosture) return breakPosture(w, e, dirYaw);
  const T = e.F.boss ? I.freezeBoss : e.F.armor >= 1 ? I.freezeArmor : I.freeze;
  if (e.state === 'frozen') e.frozenT = Math.max(e.frozenT, e.st + T);
  else {
    setState(e, 'frozen');
    e.frozenT = T;
  }
  e.move = null;
  e.red = e.glint = false;
  e.vx = e.vz = e.kx = e.kz = 0;
  w.events.push({ type: 'freeze', who: e.id, x: e.x, z: e.z, t: T });
}
/** onde a flecha de gelo crava: explosão de geada que congela quem está em volta */
function frostBurst(w, a, x, y, z) {
  const I = TUNING.bow.ice;
  for (const e of w.actors) {
    if (e.team !== 'enemy' || !e.alive || e.state === 'enter' || e.state === 'executed' || a.hits.has(e.id)) continue;
    if (Math.hypot(e.x - x, e.z - z) > I.burst + e.radius || Math.abs(e.y - y) > 2) continue;
    a.hits.add(e.id);
    freezeHit(w, a, e, e.x, e.y + 1, e.z);
  }
  w.events.push({ type: 'frost', x, y, z, r: I.burst });
}
/** golpe pesado num congelado: o gelo estilhaça (dano extra) e ele cambaleia */
function shatter(w, e, dirYaw) {
  const I = TUNING.bow.ice;
  e.hp -= I.shatter;
  w.events.push({ type: 'shatter', who: e.id, dmg: I.shatter, x: e.x, y: e.y + 1, z: e.z });
  if (e.hp <= 0) return kill(w, e, dirYaw, 2);
  setState(e, 'stagger');
  e.hitHeavy = true;
  knock(e, dirYaw, 1.2);
}

// ------------------------------------------------------------------------------- física
function accelerate(a, tx, tz, acc, dt) {
  const dx = tx - a.vx, dz = tz - a.vz;
  const l = Math.hypot(dx, dz);
  const m = acc * dt;
  if (l <= m) {
    a.vx = tx;
    a.vz = tz;
  } else {
    a.vx += (dx / l) * m;
    a.vz += (dz / l) * m;
  }
}
function damp(a, dt, dec) {
  const l = Math.hypot(a.vx, a.vz);
  if (l < 1e-4) {
    a.vx = a.vz = 0;
    return;
  }
  const k = Math.max(0, l - dec * dt) / l;
  a.vx *= k;
  a.vz *= k;
}
function turnTo(yaw, want, max) {
  if (want === undefined) return undefined;
  const d = wrap(want - yaw);
  return wrap(yaw + clamp(d, -max, max));
}
/** Empurrão (recuo): velocidade que decai, percorrendo ~`dist` metros. */
function knock(a, yaw, dist) {
  // decaimento exponencial k=7/s: distância total = v0 / 7
  const v = dist * 7;
  a.kx = Math.sin(yaw) * v;
  a.kz = Math.cos(yaw) * v;
}

/** Move com colisão contra obstáculos e o limite da arena (desliza ao longo deles). */
function slide(w, a, dx, dz) {
  a.x += dx;
  a.z += dz;
  collideStatic(w, a);
}

function collideStatic(w, a) {
  const T = w.map.terreno;
  if (T) T.perto(a.x, a.z, _near);
  for (const o of T ? _near.o : w.map.obstacles) {
    // por cima de algo que dá para subir: não bloqueia (degrau de até 0,3 m)
    if (o.h !== undefined && a.y >= o.h - 0.3) continue;
    const ox = a.x - o.x, oz = a.z - o.z;
    const r = o.r + a.radius;
    const l2 = ox * ox + oz * oz;
    if (l2 < r * r) {
      const l = Math.sqrt(l2) || 1e-3;
      a.x = o.x + (ox / l) * r;
      a.z = o.z + (oz / l) * r;
      // no ar contra uma borda baixa: agarra e sobe
      if (a.team === 'player' && a.state === 'air' && o.h !== undefined && o.h - a.y < TUNING.vault.catch && o.h - a.y > 0) a.ledge = o;
    }
  }
  if (T) {
    // paredes (segmentos com espessura): empurra para fora pela normal
    for (const s of _near.s) {
      if (s.h !== undefined && a.y >= s.h - 0.3) continue;
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, l2 = dx * dx + dz * dz || 1e-6;
      const u = clamp(((a.x - s.x1) * dx + (a.z - s.z1) * dz) / l2, 0, 1);
      const cx = s.x1 + dx * u, cz = s.z1 + dz * u;
      const ox = a.x - cx, oz = a.z - cz, r = s.r + a.radius, q = ox * ox + oz * oz;
      if (q < r * r) {
        const l = Math.sqrt(q) || 1e-3;
        a.x = cx + (ox / l) * r;
        a.z = cz + (oz / l) * r;
      }
    }
    // declive forte, água funda, borda do mapa: volta pelo eixo que dá (desliza ao longo)
    if (T.bloqueado(a.x, a.z)) {
      const ox = a.okx ?? a.x, oz = a.okz ?? a.z;
      if (!T.bloqueado(a.x, oz)) a.z = oz;
      else if (!T.bloqueado(ox, a.z)) a.x = ox;
      else {
        a.x = ox;
        a.z = oz;
      }
    }
    a.okx = a.x;
    a.okz = a.z;
    return;
  }
  const R = w.map.radius - a.radius;
  const l = Math.hypot(a.x, a.z);
  // os que entram pelos portões podem estar fora do círculo até chegarem
  if (l > R && a.state !== 'enter') {
    a.x *= R / l;
    a.z *= R / l;
  }
}

function physics(w, dt) {
  const kd = Math.exp(-7 * dt);
  for (const a of w.actors) {
    if (a.state === 'vault' || (a.state === 'finisher' && a.team === 'player')) {
      a.kx = a.kz = 0;
      continue;
    }
    const slow = a.poison ? TUNING.bow.poison.slow : 1;
    let dx = a.vx * dt * slow, dz = a.vz * dt * slow;
    // recuo (o integral de v·e^{-7t} é exato por quadro)
    dx += (a.kx * (1 - kd)) / 7;
    dz += (a.kz * (1 - kd)) / 7;
    a.kx *= kd;
    a.kz *= kd;
    a.x += dx;
    a.z += dz;
    a.speed = Math.hypot(a.vx, a.vz);
  }
  // separação entre corpos vivos (ninguém se empilha); de novo depois das paredes, que podem
  // devolver um corpo empurrado para cima de outro
  separateBodies(w, 2);
  for (const a of w.actors) if (a.state !== 'vault') collideStatic(w, a);
  separateBodies(w, 1);
  for (const a of w.actors) {
    if (a.state === 'vault') continue;
    collideStatic(w, a);
    gravity(w, a, dt);
  }
}

function separateBodies(w, passes) {
  const live = w.actors.filter((a) => a.alive && a.state !== 'executed');
  for (let it = 0; it < passes; it++)
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (a.state === 'finisher' || b.state === 'finisher' || a.state === 'vault' || b.state === 'vault') continue;
      // o saque que atravessa: o general passa pelo corpo do adversário
      if (a.ghost || b.ghost || a.hidden || b.hidden) continue;
      if (Math.abs(a.y - b.y) > 0.9) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const r = a.radius + b.radius;
      const l2 = dx * dx + dz * dz;
      if (l2 < r * r && l2 > 1e-8) {
        const l = Math.sqrt(l2);
        const push = (r - l) / 2;
        // o jogador em esquiva atravessa (só os outros são empurrados)
        const ka = a.team === 'player' && a.state === 'dodge' ? 0 : 1, kb = b.team === 'player' && b.state === 'dodge' ? 0 : 1;
        if (!ka && !kb) continue;
        const sa = ka / (ka + kb) * 2, sb = kb / (ka + kb) * 2;
        a.x -= (dx / l) * push * sa;
        a.z -= (dz / l) * push * sa;
        b.x += (dx / l) * push * sb;
        b.z += (dz / l) * push * sb;
      }
    }
}

const AIRBORNE_OK = new Set(['air', 'plunge', 'vault', 'dead']);
/** Altura: pulo, queda das bordas e pouso. */
function gravity(w, a, dt) {
  if (a.team === 'player' && a.state === 'attack' && a.move?.leap) return;
  // salto roteirizado de um chefe: a altura vem do cérebro
  if (a.airborne) return;
  const g = groundAt(w, a.x, a.z);
  if (a.y <= g + 1e-3 && a.vy <= 0) {
    a.y = g;
    a.vy = 0;
    return;
  }
  if (a.team === 'player' && a.ledge && a.state === 'air' && a.vy < 3) {
    const o = a.ledge;
    a.ledge = null;
    return startVault(w, a, o, true);
  }
  a.ledge = null;
  const J = TUNING.jump;
  const plunging = a.state === 'plunge' && a.st > J.plungeHang;
  if (plunging) a.vy = Math.min(a.vy, -2) - J.plungeG * dt;
  else a.vy -= J.g * dt;
  a.y += a.vy * dt;
  if (a.team === 'player' && !AIRBORNE_OK.has(a.state) && (a.state === 'idle' || a.state === 'move' || a.state === 'block' || a.state === 'land')) {
    setState(a, 'air');
    a.airSpeed = Math.hypot(a.vx, a.vz);
  }
  if (a.y <= g) {
    const vy = a.vy;
    a.y = g;
    a.vy = 0;
    if (a.team === 'player') landed(w, a, vy);
  }
}

/** Progresso normalizado da ação para a animação (alinha o impacto do clipe ao da simulação). */
export function actionPhase(t, dur, hit, clipImpact) {
  if (t <= hit) return (t / hit) * clipImpact;
  return clipImpact + ((t - hit) / Math.max(1e-3, dur - hit)) * (1 - clipImpact);
}

// sistemas comuns oferecidos aos cérebros dos chefes (./nevoa/brain.js)
const BRAINS = { nevoa: nevoaBrain, clone: cloneBrain, dunas: dunasBrain, sandClone: sandCloneBrain, general: generalBrain, ...BRAINS_J };
const API = {
  FOES, enemyHitsPlayer, accelerate, damp, turnTo, slide, knock, setState, runLunge, yawTo, dist2, wrap, clamp, addActor, collideStatic,
  enemyAttack, reforco: (w, e, tipo, x, z) => reforco(w, e, tipo, x, z, API),
};

/** Testes/depuração: faz o Espadachim da Névoa executar uma ação agora. */
export function forceNevoa(w, e, kind) {
  return nevoaAction(w, e, kind, API);
}

/** Testes/depuração: faz o General Silencioso executar uma ação agora. */
export function forceGeneral(w, e, kind) {
  return generalAction(w, e, kind, API);
}

/** Testes/depuração: faz o Guardião das Dunas executar uma ação agora. */
export function forceDunas(w, e, kind) {
  return dunasAction(w, e, kind, API);
}
