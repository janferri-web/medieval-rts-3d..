import type { Cost } from '../game/Economy';

export type BuildingId = 'hall' | 'house' | 'barracks' | 'stable' | 'market' | 'university' | 'port' | 'blacksmith' | 'church' | 'tavern';

export interface BuildingSpec {
  id: BuildingId;
  name: string;
  cost: Cost;
  /** tempo de construção (s) */
  time: number;
  /** pode existir apenas um */
  unique: boolean;
  /** pegada (m) no referencial local: largura (x) × profundidade (z) */
  w: number;
  d: number;
  /** altura total aproximada (revelação progressiva da construção) */
  h: number;
  /** moradores acomodados */
  pop: number;
  /** viagens de material que o construtor faz antes de levantar a estrutura */
  trips: number;
  /** pontos de vida (alvo de combate) */
  hp: number;
  buildable: boolean;
}

/** Edifícios do reino — valores iniciais ajustáveis (etapa 5). */
export const BUILDINGS: Record<BuildingId, BuildingSpec> = {
  hall: { id: 'hall', name: 'Salão Real', cost: { wood: 200, clay: 150, iron: 50, coins: 100 }, time: 40, unique: true, w: 40, d: 26, h: 33, pop: 10, trips: 1, hp: 5000, buildable: true },
  house: { id: 'house', name: 'Casa', cost: { wood: 60, clay: 30 }, time: 15, unique: false, w: 8, d: 7, h: 8, pop: 5, trips: 1, hp: 700, buildable: true },
  barracks: { id: 'barracks', name: 'Quartel', cost: { wood: 120, clay: 80, iron: 30 }, time: 30, unique: true, w: 20, d: 16, h: 11, pop: 0, trips: 1, hp: 2200, buildable: true },
  stable: { id: 'stable', name: 'Estábulo', cost: { wood: 100, clay: 60, coins: 40 }, time: 25, unique: true, w: 20, d: 15, h: 9, pop: 0, trips: 1, hp: 1800, buildable: true },
  market: { id: 'market', name: 'Mercado', cost: { wood: 100, clay: 50, coins: 50 }, time: 25, unique: true, w: 16, d: 13, h: 8, pop: 0, trips: 1, hp: 1400, buildable: true },
  university: { id: 'university', name: 'Universidade', cost: { wood: 150, clay: 120, coins: 150 }, time: 35, unique: true, w: 20, d: 17, h: 16, pop: 0, trips: 1, hp: 2600, buildable: true },
  port: { id: 'port', name: 'Porto', cost: {}, time: 0, unique: true, w: 16, d: 12, h: 10, pop: 0, trips: 0, hp: 2400, buildable: false },
  church: { id: 'church', name: 'Igreja', cost: { wood: 120, clay: 180, coins: 120 }, time: 35, unique: true, w: 20, d: 24, h: 27, pop: 0, trips: 1, hp: 2400, buildable: true },
  tavern: { id: 'tavern', name: 'Taverna', cost: { wood: 100, clay: 60, coins: 60 }, time: 20, unique: true, w: 14, d: 12, h: 10, pop: 0, trips: 1, hp: 1200, buildable: true },
  blacksmith: { id: 'blacksmith', name: 'Ferreiro', cost: { wood: 80, clay: 80, iron: 60 }, time: 25, unique: true, w: 12, d: 10, h: 9, pop: 0, trips: 1, hp: 1500, buildable: true },
};

export const BUILD_ORDER: BuildingId[] = ['hall', 'house', 'barracks', 'stable', 'market', 'university', 'blacksmith', 'church', 'tavern', 'port'];
/** satisfação extra concedida por edifício concluído */
export const SATISFACTION_BONUS: Partial<Record<BuildingId, number>> = { church: 8, tavern: 6 };
