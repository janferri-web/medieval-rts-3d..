import { HERO } from '../heroes/HeroConfig';
/**
 * Arco 1 — "Os Senhores da Tempestade": todos os valores ajustáveis num só lugar.
 * Tempos em segundos de jogo ativo; danos como fração do dano físico base.
 */
export const STORM = {
  /** Lâmina da Tempestade por portador */
  blade: {
    barbarian: { duration: 22, cooldown: 14, elemental: 0.6, stun: 1.2, chance: 0.55 },
    tharok: { duration: 22, cooldown: 18, elemental: 0.85, stun: 1.8, chance: 1 },
    /** versão ensinada aos espadachins do reino (treino no Quartel) */
    kingdom: { duration: 10, cooldown: 45, elemental: 0.3, stun: 1.0, chance: 1 },
    /** Kael (herói): valores em HERO.blade (heroes/HeroConfig) */
    kael: { duration: HERO.blade.duration, cooldown: HERO.blade.cooldown, elemental: HERO.blade.bonus, stun: HERO.blade.stun, chance: HERO.blade.chance },
    /** tempo da animação de ativação (carga) e da dissipação gradual */
    charge: 1.25,
    fade: 1.4,
  },
  /** equipamentos dos Ventos (forjados com Aeralita) */
  wind: {
    swordVsStorm: 1.25, // +25% de dano contra guerreiros do raio
    /** aura da lâmina acesa: fração do dano que o aço comum (sem Espada dos Ventos) consegue causar */
    auraWard: 0.5,
    /** chance de um golpe da Espada dos Ventos dispersar a lâmina acesa do guerreiro atingido */
    disperse: 0.3,
    shieldElemental: 0.6, // −40% de dano elemental
    armorStun: 0.5, // −50% de duração do atordoamento
    cost: {
      windSword: { aeralite: 1, iron: 6, coins: 20 },
      windShield: { aeralite: 1, wood: 6, iron: 4, coins: 18 },
      windArmor: { aeralite: 2, iron: 10, coins: 26 },
    },
    /** tempo de forja por soldado */
    forgeTime: 6,
  },
  /** guerreiros da tribo */
  tribe: {
    warriors: 14,
    workers: 15,
    /** atributos (sobre a base do espadachim) */
    warrior: { hp: 175, dmg: 22, block: 0.3, aggro: 26 },
    tharok: { hp: 900, dmg: 44, block: 0.5, aggro: 30, regen: 6, burstCd: 9, burstDmg: 34, burstStun: 1.6 },
    /** reposição de guerreiros mortos (só antes da rendição) */
    respawn: 75,
    /** raio do núcleo da aldeia: tropas ordenadas a entrar aqui são um ataque */
    coreRadius: 38,
    /** ritmo da economia tribal (recurso por viagem) */
    carry: 6,
  },
  /**
   * derrota que ativa a missão: baixas do reino perto da aldeia e nenhum soldado restante na área.
   * Debandada: perdidos `rout` dos soldados engajados (com a tribo ainda forte), os sobreviventes
   * sem equipamento dos Ventos recuam sozinhos — desativada quando `gearShare` deles está equipado.
   */
  defeat: { losses: 4, clearRadius: 90, clearTime: 6, rout: 0.4, routMinFoes: 4, gearShare: 0.5 },
  /** incursões quando a pesquisa é ignorada (minutos de jogo após a derrota) */
  raids: {
    patrol: 5 * 60,
    mines: 10 * 60,
    workers: 15 * 60,
    village: 20 * 60,
    /** intervalo das pequenas incursões periódicas depois da primeira contra a aldeia */
    periodic: 6 * 60,
    party: { patrol: 3, mines: 4, workers: 4, village: 6, periodic: 3 },
    /** fração do estoque interno roubada por incursão (por recurso, teto) */
    steal: 0.08,
    stealMax: 40,
    /** trabalhadores do reino que uma incursão pode abater */
    maxVictims: 2,
  },
  /** pesquisas */
  research: {
    secret: { cost: { coins: 120 }, time: 45 },
    metallurgy: { cost: { aeralite: 20, coins: 80 }, time: 180 },
    scroll: { cost: { coins: 160 }, time: 90 },
    /** treino da Lâmina da Tempestade no Quartel, por espadachim */
    training: { cost: { coins: 40, iron: 4 }, time: 8 },
    /** recrutamento de guerreiros bárbaros aliados (Quartel, após a rendição) */
    barbarian: { cost: { coins: 70, iron: 8, food: 15 }, time: 14 },
  },
  /** Aeralita */
  aeralite: { amount: 400, carry: 20 },
  /** lobos */
  wolves: { count: 5, hp: 95, dmg: 13, cd: 1.3, reach: 1.5, territory: 42, aggro: 30, run: 7.2, trot: 3.2, walk: 1.4 },
  /** conselheiros */
  advisors: {
    duration: 10,
    /** intervalo mínimo entre conselhos espontâneos (dados reais) e repetição de um mesmo tema */
    gap: 150,
    repeat: 900,
    history: 60,
  },
  /** rendição: vida crítica de Tharok (fração) */
  surrenderAt: 0.25,
  /** imunidade a novo atordoamento logo após um (s) */
  stunGuard: 1.6,
  /** Tharok ferido se rende quando restam no máximo estes guerreiros */
  surrenderForces: 5,
};

export type BladeOwner = 'barbarian' | 'tharok' | 'kingdom' | 'kael';
