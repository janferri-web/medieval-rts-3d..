/**
 * Guardião das Dunas — configuração central (tudo o que se ajusta no chefe fica aqui).
 * Tempos em segundos, distâncias em metros, ângulos em graus, dano em pontos de vida do Kael (220).
 * O chefe quase não se mexe: a areia faz a ação. Cada habilidade tem preparação, ação e
 * recuperação (a abertura para o contra-ataque) e uma recarga própria; além disso há uma recarga
 * comum curta entre habilidades.
 */
export const DUNAS = {
  name: 'Guardião das Dunas',
  model: 'pirata_saqueador', // humanoide encapuzado do projeto (trocável); sem arma: a areia é a arma
  tint: { primary: '#7c3a22', secondary: '#c8a066', skin: '#d8b08a', hair: '#7a2c1a' },
  hp: 1000,
  posture: 520,
  radius: 0.5,
  scale: 1.04,
  walk: 1.5, // passo calmo
  glide: 6.5, // deslizar na areia (reposicionamento)
  regen: 16,
  armor: 0.5,
  poise: true, // cortes leves não o fazem recuar
  souls: 10,
  finisherDmg: 0.15, // Fim do Duelo nele tira 15% da vida (não mata de uma vez)
  issenStagger: 0.4,
  issenCd: 10,
  arrowPost: 0.5,
  reward: { souls: 14, heal: 1.0, focus: 3 },

  // perto (< far) ele luta no básico: onda rápida + areia protetora, decidindo mais depressa (everyNear);
  // as técnicas grandes ficam para quando há distância
  think: { ring: 5.5, near: 3.6, far: 6.5, every: [0.5, 1.0], everyNear: [0.2, 0.45], firstDelay: 1.2 },
  intro: 1.6,
  globalCd: 1.2, // entre duas habilidades (além da recuperação de cada uma)
  lowHp: { at: 0.5, cdK: 0.75 }, // abaixo de 50%: recargas 25% menores

  // defesa automática (sempre ativa): a areia sobe sozinha e intercepta golpes e flechas de qualquer
  // lado. Cada bloqueio gasta "areia"; ela volta depois de `delay` sem bloquear. Esgotada, a areia
  // cai, ele cambaleia e fica aberto por `breakT`. Nas recuperações (depois dos ataques) não defende.
  guard: { max: 100, regen: 14, delay: 1.6, breakT: 4, refill: 0.7,
    cost: { light: 25, heavy: 48, kick: 40, arrow: 11, strongArrow: 28 } },

  // ataque normal: uma pequena onda de areia corre rente ao chão até o oponente e sobe sobre ele
  // (acompanha só de longe, com giro limitado; perto, segue reta: dá para sair de lado ou esquivar)
  surge: { cd: 1.0, any: 0.3, wind: 0.28, recover: 0.55, speed: 12.5, width: 1.7, height: 1.35, len: 18, dmg: 7, turn: 45, trackUntil: 5 },

  // 1. Escudo de Areia: parede curva no setor da frente (fixa quando se forma)
  shield: { cd: 12, form: 0.4, hold: 0.8, fall: 0.35, recover: 1.0, arc: 130, dist: 1.45, height: 2.3, trigger: 3.8, arrowChance: 0.45 },

  // 2. Rajada de Areia: 6 projéteis, disparados em 3 pares; cada par mira onde o jogador está agora
  blast: { cd: 5.5, minDist: 6, wind: 0.9, gap: 0.25, recover: 1.0, speed: 14, radius: 0.3, spread: 0.55, dmg: 12, range: 26 },

  // 3. Abraço das Dunas + Aperto Final: mãos de areia rente ao chão; a captura só vale se fecharem nele
  coffin: { cd: 10, minDist: 5.5, maxDist: 13, wind: 1.0, speed: 10, track: 2.2, close: 0.4, catchR: 1.15,
    wrap: 0.55, pause: 0.75, crush: 0.5, dmg: 40, recover: 1.5, missRecover: 1.1 },

  // 4. Maré de Areia: parede larga que avança (direção fixa antes de sair), saída pelos lados
  tsunami: { cd: 15, minDist: 6.5, wind: 1.8, recover: 2.0, width: 9, speed: 6.5, len: 22, height: 2.4, depth: 1.6, dmg: 30 },

  // 5. Duplo de Areia: um por vez; ele se reposiciona de lado enquanto o clone avança
  clone: { cd: 14, form: 1.0, life: 14, hp: 1, run: 3.8, walk: 1.6, side: 1.8, slide: 5,
    tint: { primary: '#a8834e', secondary: '#c9a46c', skin: '#cfae7c', hair: '#9c7444' },
    attack: { clip: 'duCloneStrike', wind: 0.7, act: 0.12, dur: 1.4, dmg: 12, range: 2.4, sweep: [-60, 50], lunge: 0.6, track: 0.4 },
    every: [1.6, 2.6] },
};

export function dunasFoes() {
  const N = DUNAS;
  return {
    dunas: {
      name: N.name, model: N.model, view: 'du', brain: 'dunas', hp: N.hp, posture: N.posture, radius: N.radius, run: N.glide, walk: N.walk,
      regen: N.regen, scale: N.scale, guard: 0, evade: 0, riposte: 0, armor: N.armor, poise: N.poise, flinch: false, boss: true, souls: N.souls,
      finisherDmg: N.finisherDmg, issenStagger: N.issenStagger, issenCd: N.issenCd, arrowPost: N.arrowPost, reward: N.reward, tint: N.tint,
      // conjurando, a areia o sustenta: golpes não interrompem (só a quebra de postura)
      superArmor: ['shield', 'blast', 'coffin', 'tsunami', 'conjure', 'surge'],
      autoGuard: true,
      attacks: [],
    },
    dunasClone: {
      name: 'Duplo de Areia', model: N.model, view: 'du', brain: 'sandClone', clone: true, cloneKind: 'sand', hp: N.clone.hp, posture: 999,
      radius: N.radius, run: N.clone.run, walk: N.clone.walk, regen: 0, scale: N.scale, guard: 0, evade: 0, riposte: 0, armor: 0, flinch: true,
      souls: 0, tint: N.clone.tint, attacks: [],
    },
  };
}
