import { HERO } from '../heroes/HeroConfig';

/**
 * Modo Guerreiro (Arven) — todo o balanceamento num só lugar: atributos, armas, loja, as duas
 * primeiras missões do rei, a Colônia da Enseada e a administração automática da aldeia.
 * Tempos em segundos de jogo, distâncias em metros.
 */
export const ARVEN = {
  /** atributos de Arven (mesma estrutura dos campeões; sem energia elemental por enquanto) */
  stats: {
    ...HERO.kael,
    vitality: 440,
    combo: [
      { dmg: 30, reach: 2.3, arc: 1.15, stun: 0 },
      { dmg: 34, reach: 2.3, arc: 1.2, stun: 0 },
      { dmg: 52, reach: 2.5, arc: 1.3, stun: 0.3, heavy: true },
    ],
    regen: { ...HERO.kael.regen, vitality: [1.2, 9] },
  },
  /** arco: alcance útil, cone da mira assistida (rad), recuo antes de voltar a andar (fração do intervalo) */
  bow: { range: 62, assist: 0.088, recover: 0.22, jitter: 0.006 },
  /** velocidade ao andar sobre o convés (m/s, em relação ao navio) */
  deckWalk: 1.6,
  /** antecipação do passo no convés (m): o ponto à frente também precisa de piso livre */
  deckStride: 0.45,
  /** distância do centro do corpo ao costado subindo a escada do navio (m) */
  ladderOff: 0.7,
  /** câmera ao mirar com o arco */
  aimCam: { dist: 3.3, side: 0.55, minPitch: -30 },
  /** queda: tempo caído antes de retomar no último ponto seguro */
  defeat: { delay: 3.2 },
  /** raio (m) das ações de proximidade */
  interact: 3.4,
  /** Missão 1 — A Conquista da Margem */
  cove: {
    /** alvo em terra para achar ancoradouro + praia, e centro do acampamento */
    landing: { x: 100, z: -178 },
    camp: { x: 80, z: -180 },
    /** os defensores descem à margem quando os barcos chegam a esta distância */
    alarm: 125,
    /** distância (m) da praia em que os barcos aguardam durante a fase de tiro */
    standoff: 30,
    /** a margem está limpa com no máximo este número de defensores nos postos; ou após `shoreTime` s */
    shoreLeft: 1,
    shoreTime: 80,
    /** defensor ferido abaixo desta fração recua para o acampamento */
    fleeHp: 0.5,
    warrior: { hp: 150, dmg: 18, block: 0.22, aggro: 24 },
    archer: { hp: 80, dmg: 9, aggro: 50 },
    chief: { hp: 520, dmg: 30, block: 0.4, aggro: 26, scale: 1.1 },
    /** defensores: guerreiros na margem, arqueiros na margem, guardas do chefe */
    shoreWarriors: 4,
    shoreArchers: 2,
    guards: 2,
    /** aliados recuam quando sobra esta fração da infantaria e Arven pouco contribuiu */
    allyRout: 0.34,
    reward: { coins: 100, gear: 'bowPatrol' as const },
  },
  /** Colônia da Enseada: duração de cada etapa (a obra anda mesmo com Arven longe) */
  colony: { garrison: 45, voyageMax: 240, haul: 7, trips: 6, depot: 70, shelter: 55, dock: 80, workers: 4, guards: 3 },
  /** Missão 2 — O Lobo dos Pastores */
  wolf: {
    shepherdess: { x: -46, z: 22 },
    pen: { x: -88, z: 38 },
    clearing: { x: -124, z: 34 },
    searchRadius: 17,
    sheep: 7,
    hp: 430,
    scale: 1.28,
    /** distância em que o lobo nota Arven */
    notice: 15,
    /** desiste da caça: Arven além de `giveUp` m ou o lobo além de `leash` m da clareira */
    giveUp: 38,
    leash: 70,
    circleR: 6.2,
    circleSpeed: 4.2,
    /** preparação visível do salto (s), duração e velocidade do salto, descanso depois */
    crouch: 0.95,
    leap: 0.5,
    leapSpeed: 13.5,
    recover: 1.1,
    leapDmg: 62,
    biteDmg: 26,
    /** intervalo entre saltos (s) */
    leapCd: [3.2, 5.2] as [number, number],
    reward: { coins: 75, gear: 'swordGuard' as const },
  },
  /** administração automática da aldeia no modo Guerreiro */
  village: {
    tick: 4,
    /** trabalhadores extras no início e estoque inicial */
    extraWorkers: 8,
    stock: { wood: 260, clay: 180, iron: 90, coins: 260, potato: 60, barley: 40 },
    /** lenhadores e mineiros desejados */
    wood: 4,
    perDeposit: 2,
    /** obras previstas, em ordem */
    plan: ['house', 'barracks', 'house', 'market', 'tavern', 'house', 'stable', 'church', 'house', 'university'] as const,
    maxSites: 1,
  },
};
