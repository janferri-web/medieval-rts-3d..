import type { Cost } from '../game/Economy';

export type BuildingId = 'hall' | 'house' | 'barracks' | 'stable' | 'market' | 'university' | 'port' | 'blacksmith' | 'church' | 'tavern' | 'fort' | 'tower' | 'workshop' | 'wall' | 'gate' | KitBuildingId;
/** edifícios da fronteira (campanha A Coroa da Serra): modelos do kit `rp` */
export type KitBuildingId = 'rp_warehouse' | 'rp_base' | 'rp_fort' | 'rp_siege';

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
  // Reinos Rivais: defesas de pedra e a oficina de cerco da aldeia
  fort: { id: 'fort', name: 'Forte', cost: { wood: 260, clay: 320, iron: 80, coins: 160 }, time: 70, unique: false, w: 30, d: 30, h: 14, pop: 0, trips: 2, hp: 7000, buildable: true },
  tower: { id: 'tower', name: 'Torre', cost: { wood: 70, clay: 110, iron: 15 }, time: 28, unique: false, w: 7, d: 7, h: 14, pop: 0, trips: 1, hp: 2600, buildable: true },
  wall: { id: 'wall', name: 'Muralha', cost: { clay: 22, wood: 6 }, time: 9, unique: false, w: 6, d: 2.6, h: 7.8, pop: 0, trips: 1, hp: 1600, buildable: false },
  gate: { id: 'gate', name: 'Portão', cost: { clay: 40, wood: 24, iron: 6 }, time: 15, unique: false, w: 6, d: 4.2, h: 10.5, pop: 0, trips: 1, hp: 2400, buildable: false },
  workshop: { id: 'workshop', name: 'Oficina de Catapultas', cost: { wood: 180, clay: 60, iron: 40, coins: 80 }, time: 35, unique: true, w: 20, d: 16, h: 10, pop: 0, trips: 1, hp: 1900, buildable: true },
  // fronteira (só na campanha, na margem norte; pegada = caixa do modelo × KIT_BUILDING_SCALE)
  rp_warehouse: { id: 'rp_warehouse', name: 'Armazém', cost: { wood: 80, clay: 40 }, time: 25, unique: false, w: 12.2, d: 12.6, h: 10.8, pop: 0, trips: 1, hp: 1500, buildable: false },
  rp_base: { id: 'rp_base', name: 'Base militar', cost: { wood: 120, iron: 30, coins: 40 }, time: 30, unique: false, w: 11.2, d: 10.6, h: 5.8, pop: 0, trips: 1, hp: 2000, buildable: false },
  rp_fort: { id: 'rp_fort', name: 'Forte', cost: { wood: 220, clay: 120, iron: 60 }, time: 45, unique: false, w: 20.7, d: 18.4, h: 6.2, pop: 0, trips: 2, hp: 4000, buildable: false },
  rp_siege: { id: 'rp_siege', name: 'Oficina de cerco', cost: { wood: 160, iron: 60, coins: 80 }, time: 40, unique: true, w: 12.2, d: 12.4, h: 7.0, pop: 0, trips: 2, hp: 1800, buildable: false },
};

/** modelo do kit `rp` de cada edifício da fronteira */
export const KIT_BUILDINGS: Partial<Record<BuildingId, string>> = { rp_base: 'base_militar', rp_fort: 'forte', rp_siege: 'oficina_cerco' };
/** escala dos modelos do kit (mesma ampliação das pessoas, `BALANCE.charScale`) */
export const KIT_BUILDING_SCALE = 1.22;
/** o que se constrói na margem norte (campanha); a oficina só depois da pesquisa de cerco */
export const NORTH_BUILD: BuildingId[] = ['rp_warehouse', 'rp_base', 'rp_fort', 'rp_siege'];

export const BUILD_ORDER: BuildingId[] = ['hall', 'house', 'barracks', 'stable', 'workshop', 'tower', 'fort', 'market', 'university', 'blacksmith', 'church', 'tavern', 'port'];
/** projeção de território (m) dos edifícios de comando e defesa (Reinos Rivais) */
export const TERRITORY_R: Partial<Record<BuildingId, number>> = { hall: 75, fort: 58, tower: 30, port: 42 };
/** satisfação extra concedida por edifício concluído */
export const SATISFACTION_BONUS: Partial<Record<BuildingId, number>> = { church: 8, tavern: 6 };
