/**
 * Espadachim da Névoa — configuração central (tudo o que se ajusta no chefe fica aqui).
 *
 * Tempos em segundos, distâncias em metros, ângulos em graus, dano em pontos de vida do Kael (220).
 * Cada golpe: `wind` = preparação (telegrafada), `hit` = início da janela ativa, `act` = quanto a
 * janela ativa dura (a lâmina varre de `sweep[0]` a `sweep[1]` graus em relação à frente dele; o
 * jogador só é atingido quando a lâmina passa por onde ele está), `dur` = total (o resto é a
 * recuperação, a abertura para o contra-ataque), `track` = até quando ele ainda gira atrás do alvo.
 */
export const NEVOA = {
  name: 'Espadachim da Névoa',
  model: 'espadachim', // humanoide do projeto (trocável)
  weapon: 'cutelo', // espada gigante (src/lamina/nevoa/cleaver.js; trocável)
  tint: { primary: '#1b1f25', secondary: '#3b4046', skin: '#c9a184', hair: '#121212' }, // roupas escuras
  hp: 1100,
  posture: 440,
  radius: 0.55,
  scale: 1.12,
  run: 5.4,
  walk: 2.1,
  regen: 18,
  armor: 0.5,
  poise: true, // cortes leves não o fazem recuar (só os pesados, chutes e o tiro tenso)
  guard: 0.3, // levanta o cutelo de frente (vale também contra flechas)
  evade: 0.2,
  riposte: 0.3,
  souls: 10,
  finisherDmg: 0.15, // o Fim do Duelo nele tira 15% da vida (só mata se restar menos que isso)
  issenStagger: 0.4, // o Golpe do Clarão enche 40% da postura e faz cambalear (sem quebrar)
  arrowPost: 0.4, // flechas abalam menos a postura dele (o arco desgasta a vida, a espada quebra a guarda)
  issenCd: 10, // e ele não cai no Clarão de novo antes disso

  // fase 2 (abaixo de 50% da vida): névoa e clone mais frequentes, golpes um pouco mais rápidos
  phase2: { at: 0.5, speed: 0.9, mistCd: 0.6, cloneCd: 0.6, roar: 1.1 },

  // recompensa única ao vencê-lo (uma vez por confronto)
  reward: { souls: 14, heal: 1.0, focus: 3 },

  // leitura da distância: perto = combo; longe = avanço ou água
  think: { ring: 4.2, near: 3.4, far: 7.0, every: [0.45, 0.9], firstDelay: 1.0 },
  intro: 1.6, // parado com o cutelo cravado no chão antes de começar

  // 1. combo de espada: corte ascendente → horizontal → revés → golpe pesado de cima para baixo
  combo: [
    { clip: 'nvRise', wind: 0.4, act: 0.1, dur: 0.78, dmg: 14, post: 0, range: 3.1, inner: 0, arc: 0, sweep: [-70, 40], lunge: 1.4, track: 0.28 },
    { clip: 'nvSweepR', wind: 0.3, act: 0.1, dur: 0.62, dmg: 14, range: 3.3, sweep: [-95, 85], lunge: 0.9, track: 0.18 },
    { clip: 'nvSweepL', wind: 0.3, act: 0.1, dur: 0.66, dmg: 15, range: 3.3, sweep: [95, -85], lunge: 0.9, track: 0.18 },
    { clip: 'nvCrash', wind: 0.78, act: 0.08, dur: 1.85, dmg: 32, range: 3.5, sweep: [-14, 14], lunge: 1.1, track: 0.5, knock: true, heavy: true, shock: 1.6 },
  ],
  // na fase 2 entra uma rasteira giratória antes do golpe pesado (pular ou esquivar; abaixar não serve)
  comboP2Extra: { clip: 'nvSpinLow', wind: 0.36, act: 0.16, dur: 0.78, dmg: 16, range: 3.4, sweep: [100, -250], lunge: 0.6, track: 0.2, low: true },
  comboBreak: 1.6, // se o jogador fugir para além do alcance + isso, ele para o combo
  recover: { combo: 0.25, end: 0.55 }, // pausa curta entre golpes; longa depois do último

  // 2. avanço rápido + corte amplo (alcança e pressiona quem fica no arco)
  dash: { cd: 6.5, minDist: 5.0, wind: 0.5, speed: 17, maxDist: 13, maxT: 0.95, steer: 0.5, stop: 2.6,
    cut: { clip: 'nvDashCut', wind: 0.12, act: 0.12, dur: 0.95, dmg: 22, range: 3.6, sweep: [-110, 110], lunge: 0.6, track: 0.05, red: true } },

  // 3. névoa: baixa a visibilidade, ele some, contorna e ataca de lado (passos e preparação audíveis)
  mist: { cd: 17, seal: 0.9, dur: 8.5, fadeIn: 1.0, fadeOut: 1.4, flankR: 3.0, flankAngle: 105, lurkMin: 1.2, lurkMax: 3.6,
    stepEvery: 0.42, hideDist: 5.0, ambushP2: 2,
    strike: { clip: 'nvSweepR', wind: 0.85, act: 0.12, dur: 1.55, dmg: 24, range: 3.3, sweep: [-95, 85], lunge: 1.2, track: 0.4 } },

  // 4. reflexo do lago: distrai e ataca de forma simples; estoura em água ao ser atingido
  clone: { tint: { primary: '#3f8fc4', secondary: '#2a6e9e', skin: '#8fcbe8', hair: '#2a6a96' }, cd: 15, seal: 0.7, life: 11, hp: 1, run: 4.6, walk: 1.8, max: 1, maxP2: 2, side: 2.4,
    attack: { clip: 'nvSweepR', wind: 0.65, act: 0.1, dur: 1.35, dmg: 11, range: 3.0, sweep: [-90, 80], lunge: 0.8, track: 0.35 },
    every: [1.6, 2.6] },

  // 5. água à distância: dragão (rápido, estreito) e, na fase 2, também a onda (larga, baixa: dá
  //    para pular). Trajetória reta mostrada no chão antes de sair; para em colunas e muros
  water: { cd: 9, minDist: 4.5, seal: 1.05, aimLock: 0.5,
    dragon: { speed: 13, width: 1.3, len: 24, dmg: 24, height: 2.1 },
    wave: { speed: 8.5, width: 6.5, len: 18, dmg: 20, height: 0.55, low: true } },

  // contra quem só martela: depois de `hits` golpes em `window` s, devolve um revés rápido
  punish: { hits: 4, window: 2.2, cd: 3.5, strike: { clip: 'nvSweepL', wind: 0.3, act: 0.1, dur: 0.85, dmg: 16, range: 3.2, sweep: [95, -85], lunge: 0.4, track: 0.2 } },

  // custo comum: depois de qualquer habilidade especial, ele espera isso antes da próxima
  globalCd: 2.2,
};

/** Definições de inimigo que o resto do jogo entende (FOES). */
export function nevoaFoes() {
  const N = NEVOA;
  return {
    nevoa: {
      name: N.name, model: N.model, weapon: N.weapon, brain: 'nevoa', hp: N.hp, posture: N.posture, radius: N.radius, run: N.run, walk: N.walk,
      regen: N.regen, scale: N.scale, guard: N.guard, evade: N.evade, riposte: N.riposte, armor: N.armor, flinch: false, boss: true,
      souls: N.souls, poise: N.poise, finisherDmg: N.finisherDmg, issenStagger: N.issenStagger, issenCd: N.issenCd, arrowPost: N.arrowPost, arrowShield: true, reward: N.reward, tint: N.tint,
      // usado quando o sistema comum pede um contra-ataque (riposta): o primeiro golpe do combo
      attacks: [moveDef(N.combo[1])],
    },
    nevoaClone: {
      name: 'Clone de Água', model: N.model, weapon: N.weapon, brain: 'clone', clone: true, hp: N.clone.hp, posture: 999, radius: N.radius,
      run: N.clone.run, walk: N.clone.walk, regen: 0, scale: N.scale, guard: 0, evade: 0, riposte: 0, armor: 0, flinch: true, souls: 0, tint: N.clone.tint,
      attacks: [moveDef(N.clone.attack)],
    },
  };
}

/** Golpe da configuração → movimento da simulação (hit = início da janela ativa). */
export function moveDef(a, speed = 1) {
  const wind = a.wind * speed;
  return {
    ...a,
    hit: wind,
    hitEnd: wind + a.act,
    dur: Math.max(wind + a.act + 0.05, a.dur * speed),
    track: a.track * speed,
    arc: Math.abs(a.sweep[1] - a.sweep[0]),
    lungeT: [Math.max(0, wind - 0.3), wind + a.act * 0.5],
  };
}
