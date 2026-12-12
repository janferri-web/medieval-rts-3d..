import type { BuildingId } from '../buildings/BuildingTypes';
import type { RecruitKind } from '../game/Recruit';
import type { CharacterVariant } from '../units/CharacterAssets';

/** Reinos Rivais: dificuldade da partida */
export type Difficulty = 'facil' | 'normal' | 'dificil';
export type RivalId = 'areia' | 'falcao';

export const DIFF_NAME: Record<Difficulty, string> = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' };

/**
 * Regulagem por dificuldade. `grace`: s de jogo ativo antes do primeiro ataque ao jogador; `gather`:
 * ritmo de produção dos rivais (multiplica o tributo e o comércio); `wave`: tamanho das levas de ataque
 * (cresce a cada leva); `waveGap`: intervalo mínimo entre levas do mesmo reino; `recruit`: ritmo de
 * recrutamento; `maxArmy`: teto do exército de cada rival.
 */
export const DIFFICULTY: Record<Difficulty, { grace: number; gather: number; tribute: number; wave: number[]; waveGap: number; recruit: number; maxArmy: number; build: number }> = {
  facil: { grace: 1200, gather: 0.75, tribute: 0.55, wave: [5, 8, 11, 14], waveGap: 420, recruit: 0.7, maxArmy: 22, build: 0.8 },
  normal: { grace: 900, gather: 1, tribute: 1, wave: [7, 11, 15, 20], waveGap: 330, recruit: 1, maxArmy: 32, build: 1 },
  dificil: { grace: 600, gather: 1.3, tribute: 1.5, wave: [9, 14, 19, 26], waveGap: 260, recruit: 1.35, maxArmy: 44, build: 1.25 },
};

/** valores comuns aos dois rivais */
export const RIVALS = {
  /** os rivais só guerreiam entre si depois disto (s de jogo) */
  rivalWar: 540,
  startWorkers: 8,
  /** trabalhadores mantidos na economia (o resto pode virar soldado) */
  minWorkers: 7,
  maxWorkers: 18,
  /** chegada de um novo morador (s), havendo moradia */
  immigrate: 40,
  /** decisões da IA (s) */
  think: 1.5,
  /** tributo/comércio do reino rival: moedas por minuto (× `tribute`) */
  coinsPerMin: 120,
  /** venda abstrata da produção (moedas por unidade): ouro inteiro; argila/ferro/madeira só o excedente */
  sell: { gold: 2, clay: 0.6, iron: 1, wood: 0.5 } as Record<'gold' | 'clay' | 'iron' | 'wood', number>,
  keep: { clay: 320, iron: 180, wood: 420 } as Record<'clay' | 'iron' | 'wood', number>,
  /** obras ao mesmo tempo (× dificuldade: 2/2/3) */
  works: 2,
  /** compra de madeira/argila/ferro quando faltam (lote, preço em moedas por unidade) */
  trade: { lot: 60, price: { wood: 0.9, clay: 1.0, iron: 1.6 } as Record<'wood' | 'clay' | 'iron', number>, every: 25 },
  /** leva em retirada quando cai abaixo desta fração do tamanho inicial e o inimigo é mais numeroso */
  retreatAt: 0.35,
  /** marcha: passos de rota (m) e raio de chegada de cada etapa */
  marchStep: 45,
  /** território do rival onde ele defende (além dos raios dos edifícios) */
  defendR: 90,
  /** ataque ao edifício-alvo: raio em que a leva procura o próximo edifício inimigo */
  sweepR: 110,
  /** leva desiste depois disto (s) e o assalto sem resultado depois disto (s) */
  waveMax: 900,
  assaultMax: 240,
  /** sem Mercado: a venda rende menos e a compra custa mais (mesmo papel do Mercado do jogador) */
  noMarket: { sell: 0.6, buy: 1.3 },
  /** satisfação de base do povo rival (Igreja, Taverna e Administração somam como no jogador) */
  satisfaction: 56,
  /** ordem das pesquisas (Universidade) e melhorias (Ferreiro), com os custos e tempos do jogador */
  research: ['economics', 'administration'] as const,
  upgrades: ['armor', 'swords', 'arrows', 'tools'] as const,
};

export interface RivalDef {
  name: string;
  short: string;
  color: string;
  /** centro planejado do reino */
  center: { x: number; z: number };
  /** começa com o Salão pronto (Areia) ou com o Porto e o cargueiro (Falcão) */
  start: 'hall' | 'port';
  /** caixa da margem para o porto (Falcão) */
  portBox?: { x0: number; x1: number; z0: number; z1: number };
  /** ordem de construção (repete as últimas entradas quando o ouro sobra) */
  plan: BuildingId[];
  /** composição do exército (pesos) */
  mix: Partial<Record<RecruitKind, number>>;
  /** malhas dos soldados a pé */
  variant: { swordsman: CharacterVariant; spearman: CharacterVariant; archer: CharacterVariant };
  /** navios de guerra próprios (patrulha da baía) */
  navy: number;
  /** cor da manta dos cavalos / anéis de facção */
  ring: string;
  /** comércio (multiplica o tributo): o Falcão vive do mar */
  trade: number;
}

export const RIVAL_DEF: Record<RivalId, RivalDef> = {
  areia: {
    name: 'Aldeia da Areia',
    short: 'Areia',
    color: '#c0862e',
    ring: '#e0a83c',
    center: { x: 53, z: -817 },
    start: 'hall',
    plan: ['house', 'house', 'barracks', 'stable', 'house', 'market', 'tower', 'blacksmith', 'house', 'workshop', 'tavern', 'tower', 'house', 'church', 'university', 'fort', 'tower', 'house'],
    mix: { swordsman: 0.22, spearman: 0.18, archer: 0.18, lightCav: 0.22, horseArcher: 0.12, heavyCav: 0.08 },
    variant: { swordsman: 'espadachim', spearman: 'lanceiro', archer: 'arqueiro' },
    navy: 0,
    trade: 1,
  },
  falcao: {
    name: 'Reino do Falcão',
    short: 'Falcão',
    color: '#7a1f2a',
    ring: '#b0283a',
    center: { x: 150, z: -262 },
    start: 'port',
    portBox: { x0: 60, x1: 260, z0: -320, z1: -150 },
    plan: ['hall', 'house', 'house', 'barracks', 'house', 'market', 'tower', 'stable', 'blacksmith', 'house', 'workshop', 'tavern', 'tower', 'church', 'university', 'house', 'fort', 'tower'],
    mix: { swordsman: 0.42, spearman: 0.16, archer: 0.3, lightCav: 0.12 },
    variant: { swordsman: 'cc_infantaria', spearman: 'lanceiro', archer: 'cc_marinheira' },
    navy: 2,
    trade: 1.35,
  },
};

/** custo das torres/flechas dos edifícios de defesa (todos os reinos) */
export const DEFENSE = {
  tower: { range: 34, every: 1.9, dmg: 13, arrows: 1 },
  fort: { range: 40, every: 1.5, dmg: 15, arrows: 3 },
  hall: { range: 30, every: 2.2, dmg: 10, arrows: 2 },
};
