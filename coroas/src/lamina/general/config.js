/**
 * General Silencioso — configuração central (tudo o que se ajusta no chefe fica aqui).
 *
 * Velho general samurai que luta com o saque (iai): a espada fica na bainha, a mão no cabo, e o
 * corte sai do saque, rápido como um estalo; depois de cada sequência a lâmina volta para a bainha
 * (o "clique" é a abertura para o contra-ataque). Estilo inspirado no mestre de iai dos animes e
 * jogos de luta ninja, com nome, aparência e golpes próprios.
 *
 * Do material de referência (luta do anime contra o mestre da foice com corrente, cenas da reunião
 * dos líderes e o golpe final dos jogos de PlayStation):
 *  - postura de saque: base baixa, a mão esquerda segura a bainha com o polegar na guarda, a direita
 *    pousada no cabo; imóvel, ele espera o adversário entrar no alcance (e corta antes dele);
 *  - o saque que atravessa: some num avanço, cruza o adversário cortando, para de costas, devolve a
 *    lâmina à bainha e só no clique o corte "chega" (o golpe final dos jogos, em tinta preto e branco);
 *  - o corte à distância: um arco de ar que voa a partir do saque;
 *  - a lâmina corta no ar o que vem voando (correntes, armas, flechas) e apara de frente;
 *  - lê o adversário depois de cada choque, saltos altos e ágeis, e uma calma que quase não cede
 *    a golpes (recua deslizando, a mão no cabo, e volta à postura).
 *
 * Tempos em segundos, distâncias em metros, ângulos em graus, dano em pontos de vida do Kael (220).
 * Golpes: `wind` = preparação, `act` = janela ativa (a lâmina varre de `sweep[0]` a `sweep[1]` graus
 * em relação à frente dele: negativo = lado direito dele), `dur` = total, `track` = até quando gira
 * atrás do alvo.
 */
export const GENERAL = {
  name: 'General Silencioso',
  model: 'cav_pesada', // humanoide de armadura do projeto (trocável)
  weapon: 'katana', // src/lamina/general/katana.js (lâmina longa e curva, bainha na cintura)
  tint: { primary: '#2f363d', secondary: '#6b1a1a', skin: '#c79f80', hair: '#dedad2' },
  hp: 1350,
  posture: 700,
  radius: 0.48,
  scale: 0.98,
  walk: 1.6, // passos calmos
  run: 5.2,
  regen: 22, // recompõe a postura depressa (calma)
  armor: 0.5,
  poise: true, // cortes leves não o fazem recuar
  souls: 10,
  finisherDmg: 0.12,
  issenStagger: 0.3, // o Golpe do Clarão o abala, mas ele é mestre do saque: não cai nele de novo tão cedo
  issenCd: 16,
  arrowPost: 0.5,
  reward: { souls: 14, heal: 1.0, focus: 3 },
  parriedT: 0.7, // aparado, se recompõe mais depressa que os outros

  think: { ring: 4.0, near: 3.2, far: 7.5, every: [0.4, 0.8], everyNear: [0.25, 0.5], firstDelay: 1.0 },
  intro: 1.8, // parado, a mão no cabo, olhos fechados
  globalCd: 1.0,
  phase2: { at: 0.5, speed: 0.86, stanceK: 0.7, pose: 1.4 },

  // POSTURA DE SAQUE: agachado, espada na bainha. Quem entra na zona (ou ataca de frente) leva o
  // contra-saque antes de completar o golpe. Gira devagar: pelas costas a postura não serve.
  stance: { cd: 3.0, hold: [1.6, 3.0], zone: 2.6, turn: 2.2, arc: 80, minDist: 2.6 },
  counter: { clip: 'gnDraw', wind: 0.18, act: 0.07, dur: 0.62, dmg: 20, post: 0, range: 3.3, sweep: [80, -75], lunge: 1.8, track: 0.1 },

  // DEFESA: a lâmina apara cortes de frente (sai meio palmo da bainha e volta). Lê o adversário:
  // cada choque aumenta a leitura (até 3) e com ela a chance de aparar e de devolver na hora.
  guard: { arc: 75, light: 0.45, perRead: 0.12, heavy: 0.25, post: 0.35, heavyPost: 0.8, riposte: 0.35, riposteRead: 0.12, dur: 0.3 },
  read: { max: 3, decay: 9 }, // perde 1 de leitura a cada `decay` s sem choques (e a cada golpe limpo que leva)

  // corta no ar as flechas que vêm de frente (com intervalo); na postura, sempre
  arrowCut: { chance: 0.55, gap: 0.45, arc: 70 },

  // COMBOS (de perto): saque → corte(s) → volta à bainha (a abertura)
  combos: [
    ['draw', 'back'],
    ['rise', 'down'],
    ['draw', 'back', 'down'],
    ['draw', 'back', 'thrust'],
  ],
  strikes: {
    draw: { clip: 'gnDraw', wind: 0.22, act: 0.08, dur: 0.5, dmg: 13, range: 3.0, sweep: [80, -70], lunge: 1.4, track: 0.15 },
    back: { clip: 'gnBack', wind: 0.2, act: 0.08, dur: 0.5, dmg: 12, range: 3.0, sweep: [-80, 70], lunge: 0.8, track: 0.13 },
    rise: { clip: 'gnRise', wind: 0.24, act: 0.08, dur: 0.56, dmg: 14, range: 2.9, sweep: [45, -35], lunge: 1.2, track: 0.16 },
    down: { clip: 'gnDown', wind: 0.36, act: 0.07, dur: 0.74, dmg: 20, range: 3.1, sweep: [-10, 10], lunge: 1.0, track: 0.26, heavy: true },
    thrust: { clip: 'gnThrust', wind: 0.46, act: 0.1, dur: 0.86, dmg: 24, range: 3.9, sweep: [-12, 12], lunge: 2.4, track: 0.32, red: true, knock: true },
    riposte: { clip: 'gnBack', wind: 0.16, act: 0.08, dur: 0.6, dmg: 16, range: 3.0, sweep: [-80, 70], lunge: 0.9, track: 0.1 },
  },
  feint: 0.3, // às vezes segura o último golpe um instante (pega quem aperta defesa cedo)
  sheath: { dur: 0.62, click: 0.5 }, // devolve a lâmina: o clique é no fim; até lá, aberto

  // SAQUE RELÂMPAGO: agacha (brilho vermelho), atravessa o adversário cortando e para atrás dele,
  // de costas; devolve a lâmina e no clique o corte chega. Esquive (ou abaixe/pule) na passagem.
  iai: { cd: 5.5, minDist: 3.6, maxDist: 11, wind: 0.6, speed: 32, past: 2.6, width: 0.75, after: 0.3, sheath: 0.55, dmg: 30, post: 0 },

  // CORTE À DISTÂNCIA: arco de ar que voa rente ao peito (abaixe, esquive ou defenda); na fase 2, três
  flash: { cd: 4.2, minDist: 5.5, wind: 0.5, recover: 0.55, speed: 19, width: 3.0, height: 1.7, low: 0.55, len: 24, dmg: 15, fan: 16 },

  // SALTO DO GENERAL: salto alto e ágil até o adversário e corte na descida (dá para sair da área)
  leap: { cd: 6.5, minDist: 4.2, maxDist: 9, wind: 0.26, air: 0.62, h: 2.5, dmg: 22, r: 2.2, arc: 150, recover: 0.7,
    back: { dist: 4.5, air: 0.5, h: 1.6 } },

  // SAQUE FINAL (fase 2): três travessias seguidas em zigue-zague; os cortes chegam juntos no clique
  final: { cd: 16, minDist: 3.5, maxDist: 10, wind: 0.8, passes: 3, gap: 0.22, dmg: 14, sheath: 0.7 },

  // ao levar golpes: recua deslizando com a mão no cabo; depois de um golpe pesado, às vezes salta
  // para trás e volta à postura
  hurt: { backhop: 0.5 },
  // depois do salto para trás: postura (espera), saque relâmpago ou corte à distância
  afterBackleap: { stance: 2, iai: 1.6, flash: 0.8, leap: 0.9 },
  // ao devolver a lâmina de perto, às vezes salta para longe
  sheathHop: 0.3,
};

/** Definições de inimigo que o resto do jogo entende (FOES). */
export function generalFoes() {
  const N = GENERAL;
  return {
    general: {
      name: N.name, model: N.model, weapon: N.weapon, view: 'gn', brain: 'general', hp: N.hp, posture: N.posture, radius: N.radius, run: N.run, walk: N.walk,
      regen: N.regen, scale: N.scale, guard: 0, evade: 0, riposte: 0, armor: N.armor, poise: N.poise, flinch: false, boss: true, souls: N.souls,
      parriedT: N.parriedT, finisherDmg: N.finisherDmg, issenStagger: N.issenStagger, issenCd: N.issenCd, arrowPost: N.arrowPost, reward: N.reward, tint: N.tint,
      // no avanço do saque, no salto e no clique final ele não é interrompido
      superArmor: ['iai', 'final', 'leap'],
      silent: true, // não fala (sem provocações)
      flashTrail: N.flash.wind + 0.45,
      swordGuard: true,
      arrowCut: true,
      attacks: [],
    },
  };
}
