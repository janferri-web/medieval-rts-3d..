/**
 * Atributos e desenho das três classes de embarcação (inspiração: Descobrimentos portugueses, séc. XV–XVI).
 * Dimensões em metros, comprimidas ~0,7× em relação às históricas para caberem no lago mantendo
 * coerência com humanos de 1,8 m, árvores de 10–20 m e o castelo.
 */
export type ShipClass = 'caravel' | 'nau' | 'galleon' | 'cargo' | KitShipClass;
/** barcos da campanha (modelos importados do kit `rp`, ver `naval/KitShips`) */
export type KitShipClass = 'rp_scout' | 'rp_colonist' | 'rp_archer' | 'rp_cargo' | CcShipClass;
/** A Coroa Cativa: frota do reino do falcão (kit `cc`) — capitânia, navio de desembarque, escolta */
export type CcShipClass = 'cc_flagship' | 'cc_landing' | 'cc_escort';
export const KIT_SHIP_CLASSES: KitShipClass[] = ['rp_scout', 'rp_colonist', 'rp_archer', 'rp_cargo', 'cc_flagship', 'cc_landing', 'cc_escort'];
export function isKitShip(cls: ShipClass): cls is KitShipClass {
  return cls.startsWith('rp_') || cls.startsWith('cc_');
}
export function isCcShip(cls: ShipClass): cls is CcShipClass {
  return cls.startsWith('cc_');
}
/** porte usado pela física (inércia, adernamento, balanço, tripulação) */
export function hullSize(cls: ShipClass): 'caravel' | 'nau' | 'galleon' {
  return cls === 'caravel' || cls === 'rp_scout' || cls === 'rp_colonist' || cls === 'rp_archer' || cls === 'cc_escort' ? 'caravel' : cls === 'nau' || cls === 'rp_cargo' || cls === 'cc_landing' ? 'nau' : 'galleon';
}

export interface MastSpec {
  z: number; // posição ao longo do casco (+Z proa)
  height: number; // acima do convés
  rake: number; // inclinação (rad, + para ré)
  sails: SailSpec[];
}
export type SailSpec =
  | { kind: 'square'; y: number; w0: number; w1: number; h: number } // vela redonda (largura no topo/base)
  | { kind: 'lateen'; y: number; len: number; drop: number }; // vela latina triangular

export interface ShipSpec {
  cls: ShipClass;
  name: string;
  length: number;
  beam: number;
  depth: number; // quilha -> convés principal (meia-nau)
  draft: number; // calado
  sheerBow: number; // elevação do convés na proa
  sheerStern: number;
  tumblehome: number; // estreitamento do costado acima da linha d'água
  bowSharp: number; // afilamento da proa
  sternWidth: number; // largura relativa do painel de popa
  forecastle: { len: number; levels: number; overhang: number } | null;
  aftcastle: { len: number; levels: number };
  masts: MastSpec[];
  bowsprit: number;
  /** canhões por bordo em cada coberta: [convés principal, coberta inferior] */
  guns: [number, number];
  gunCaliber: number; // raio da bala (m)
  // ---- atributos de jogo
  hp: number;
  maxSpeed: number; // m/s
  accel: number;
  turnRate: number; // rad/s em velocidade de cruzeiro
  capacity: number; // tropas transportadas
  archerSlots: number;
  range: number; // alcance dos canhões
  reload: number; // s
  damage: number; // dano por bala
  armor: number; // redução de dano (0..1)
  hasBoat: boolean; // leva bote auxiliar para desembarque
  /** altura acima da água (m) para passar sob pontes; sem ela, estimada pelos mastros */
  air?: number;
}

export const SHIP_SPECS = {
  caravel: {
    cls: 'caravel',
    name: 'Caravela de guerra',
    length: 17,
    beam: 4.6,
    depth: 3.0,
    draft: 1.6,
    sheerBow: 0.9,
    sheerStern: 1.3,
    tumblehome: 0.06,
    bowSharp: 1.6,
    sternWidth: 0.55,
    forecastle: null,
    aftcastle: { len: 4.2, levels: 1 },
    masts: [
      { z: 4.6, height: 12.5, rake: -0.06, sails: [{ kind: 'lateen', y: 2.2, len: 14, drop: 9.5 }] },
      { z: 0.0, height: 11.5, rake: 0.03, sails: [{ kind: 'lateen', y: 2.0, len: 13, drop: 8.5 }] },
      { z: -4.3, height: 8.5, rake: 0.08, sails: [{ kind: 'lateen', y: 1.6, len: 9, drop: 6 }] },
    ],
    bowsprit: 0,
    guns: [2, 0],
    gunCaliber: 0.06,
    hp: 520,
    maxSpeed: 5.4,
    accel: 0.75,
    turnRate: 0.32,
    capacity: 6,
    archerSlots: 4,
    range: 62,
    reload: 6.5,
    damage: 26,
    armor: 0.05,
    hasBoat: false,
  },
  nau: {
    cls: 'nau',
    name: 'Nau de guerra',
    length: 25,
    beam: 7.6,
    depth: 4.2,
    draft: 2.6,
    sheerBow: 1.4,
    sheerStern: 1.6,
    tumblehome: 0.12,
    bowSharp: 1.1,
    sternWidth: 0.7,
    forecastle: { len: 5.5, levels: 2, overhang: 2.2 },
    aftcastle: { len: 7.0, levels: 2 },
    masts: [
      {
        z: 7.6,
        height: 15,
        rake: -0.04,
        sails: [
          { kind: 'square', y: 3.0, w0: 8.5, w1: 10.5, h: 6.0 },
          { kind: 'square', y: 10.0, w0: 5.0, w1: 7.0, h: 3.6 },
        ],
      },
      {
        z: 0.6,
        height: 18.5,
        rake: 0.02,
        sails: [
          { kind: 'square', y: 3.4, w0: 11, w1: 13.5, h: 7.4 },
          { kind: 'square', y: 12.0, w0: 6.5, w1: 9.0, h: 4.4 },
        ],
      },
      { z: -7.4, height: 12, rake: 0.06, sails: [{ kind: 'lateen', y: 3.6, len: 11, drop: 7 }] },
    ],
    bowsprit: 8,
    guns: [5, 0],
    gunCaliber: 0.08,
    hp: 980,
    maxSpeed: 4.2,
    accel: 0.45,
    turnRate: 0.2,
    capacity: 12,
    archerSlots: 6,
    range: 72,
    reload: 8,
    damage: 38,
    armor: 0.15,
    hasBoat: true,
  },
  galleon: {
    cls: 'galleon',
    name: 'Galeão pesado',
    length: 33,
    beam: 9.4,
    depth: 5.0,
    draft: 3.2,
    sheerBow: 1.0,
    sheerStern: 2.2,
    tumblehome: 0.18,
    bowSharp: 1.25,
    sternWidth: 0.78,
    forecastle: { len: 6.0, levels: 1, overhang: 0.4 },
    aftcastle: { len: 10.5, levels: 3 },
    masts: [
      {
        z: 10.4,
        height: 19,
        rake: -0.03,
        sails: [
          { kind: 'square', y: 3.4, w0: 11, w1: 13.5, h: 6.8 },
          { kind: 'square', y: 11.2, w0: 7.0, w1: 9.6, h: 4.6 },
          { kind: 'square', y: 16.4, w0: 4.0, w1: 5.6, h: 2.4 },
        ],
      },
      {
        z: 2.2,
        height: 23.5,
        rake: 0.02,
        sails: [
          { kind: 'square', y: 4.0, w0: 13.5, w1: 16.5, h: 8.0 },
          { kind: 'square', y: 13.0, w0: 8.5, w1: 11.6, h: 5.4 },
          { kind: 'square', y: 19.4, w0: 5.0, w1: 7.0, h: 2.8 },
        ],
      },
      { z: -7.6, height: 15, rake: 0.05, sails: [{ kind: 'lateen', y: 4.2, len: 13, drop: 8.5 }] },
      { z: -12.6, height: 11.5, rake: 0.07, sails: [{ kind: 'lateen', y: 3.6, len: 9.5, drop: 6 }] },
    ],
    bowsprit: 10,
    guns: [7, 6],
    gunCaliber: 0.1,
    hp: 1800,
    maxSpeed: 3.5,
    accel: 0.28,
    turnRate: 0.13,
    capacity: 20,
    archerSlots: 8,
    range: 82,
    reload: 9.5,
    damage: 52,
    armor: 0.28,
    hasBoat: true,
  },
} as Record<ShipClass, ShipSpec>;

/**
 * Cargueiro comercial (etapa 5) — nau mercante de bojo largo, inspirada nas naus de carreira
 * portuguesas dos séculos XV–XVI: castelos baixos, porão amplo, sem artilharia.
 */
SHIP_SPECS.cargo = {
  cls: 'cargo',
  name: 'Nau mercante',
  length: 23,
  beam: 7.8,
  depth: 4.0,
  draft: 2.4,
  sheerBow: 1.3,
  sheerStern: 1.5,
  tumblehome: 0.14,
  bowSharp: 0.95,
  sternWidth: 0.74,
  forecastle: { len: 4.5, levels: 1, overhang: 1.6 },
  aftcastle: { len: 6.0, levels: 1 },
  masts: [
    { z: 6.8, height: 14, rake: -0.04, sails: [{ kind: 'square', y: 3.0, w0: 8.0, w1: 9.8, h: 6.0 }] },
    {
      z: 0.2,
      height: 17,
      rake: 0.02,
      sails: [
        { kind: 'square', y: 3.4, w0: 10.5, w1: 12.8, h: 7.2 },
        { kind: 'square', y: 11.6, w0: 6.0, w1: 8.4, h: 4.0 },
      ],
    },
    { z: -7.0, height: 11, rake: 0.06, sails: [{ kind: 'lateen', y: 3.4, len: 10, drop: 6.5 }] },
  ],
  bowsprit: 7,
  guns: [0, 0],
  gunCaliber: 0.07,
  hp: 900,
  maxSpeed: 3.8,
  accel: 0.38,
  turnRate: 0.19,
  capacity: 14,
  archerSlots: 0,
  range: 0,
  reload: 99,
  damage: 0,
  armor: 0.1,
  hasBoat: false,
};

/**
 * Barcos da campanha (A Coroa da Serra): modelos importados, sem canhões. Comprimento, boca, calado e
 * pontal são medidos da malha em `fitKitSpecs` (KitShips); aqui ficam os atributos de jogo.
 */
function kitSpec(cls: KitShipClass, name: string, o: Partial<ShipSpec>): ShipSpec {
  return {
    ...SHIP_SPECS.caravel,
    cls,
    name,
    forecastle: null,
    aftcastle: { len: 0, levels: 0 },
    masts: [],
    bowsprit: 0,
    guns: [0, 0],
    range: 0,
    reload: 99,
    damage: 0,
    hasBoat: false,
    ...o,
  };
}
SHIP_SPECS.rp_scout = kitSpec('rp_scout', 'Barco batedor', { hp: 240, maxSpeed: 5.4, accel: 0.95, turnRate: 0.6, capacity: 4, archerSlots: 0, armor: 0.05 });
SHIP_SPECS.rp_colonist = kitSpec('rp_colonist', 'Barco de colonos', { hp: 420, maxSpeed: 4.4, accel: 0.62, turnRate: 0.4, capacity: 8, archerSlots: 0, armor: 0.1 });
SHIP_SPECS.rp_archer = kitSpec('rp_archer', 'Barco de arqueiros', { hp: 520, maxSpeed: 4.6, accel: 0.62, turnRate: 0.38, capacity: 8, archerSlots: 8, armor: 0.15 });
SHIP_SPECS.rp_cargo = kitSpec('rp_cargo', 'Barco de carga', { hp: 600, maxSpeed: 3.9, accel: 0.45, turnRate: 0.28, capacity: 8, archerSlots: 0, armor: 0.12 });
// A Coroa Cativa (reino do falcão): sem canhões; capacidade = postos TROPA_* confirmados no convés
SHIP_SPECS.cc_flagship = kitSpec('cc_flagship', 'Nau capitânia', { hp: 1400, maxSpeed: 4.2, accel: 0.32, turnRate: 0.2, capacity: 14, archerSlots: 0, armor: 0.25 });
SHIP_SPECS.cc_landing = kitSpec('cc_landing', 'Navio de desembarque', { hp: 800, maxSpeed: 4.0, accel: 0.42, turnRate: 0.28, capacity: 14, archerSlots: 0, armor: 0.15 });
SHIP_SPECS.cc_escort = kitSpec('cc_escort', 'Navio de escolta', { hp: 620, maxSpeed: 5.6, accel: 0.7, turnRate: 0.45, capacity: 14, archerSlots: 0, armor: 0.12 });

/**
 * Barcos do jogador um pouco mais rápidos (pedido do usuário): velocidade máxima e aceleração ×1,4,
 * giro ×1,15. A frenagem e o raio de chegada acompanham (calculados da aceleração).
 */
export const SHIP_SPEED_K = 1.4;
for (const cls of ['caravel', 'nau', 'galleon', 'rp_scout', 'rp_colonist', 'rp_archer', 'rp_cargo'] as const) {
  const sp = SHIP_SPECS[cls];
  sp.maxSpeed *= SHIP_SPEED_K;
  sp.accel *= SHIP_SPEED_K;
  sp.turnRate *= 1.15;
}

/** Identidade visual de cada povo. */
export interface Faction {
  id: 'kingdom' | 'invaders' | 'areia' | 'falcao';
  name: string;
  color: string; // cor principal (faixas do casco, bandeiras)
  accent: string;
  sailEmblem: 'pine' | 'cross' | 'falcon';
}
export const FACTIONS: Record<'kingdom' | 'invaders', Faction> = {
  kingdom: { id: 'kingdom', name: 'Reino do Norte', color: '#2f4f9a', accent: '#c29a45', sailEmblem: 'pine' },
  invaders: { id: 'invaders', name: 'Invasores do Sul', color: '#8e1f1c', accent: '#e8e2d0', sailEmblem: 'cross' },
};
/** marinha de guerra do falcão (O Mar do Falcão): lado inimigo, bordô e ferro escurecido, falcão sobre ondas */
export const FALCON_LOOK: Faction = { id: 'invaders', name: 'Marinha do Falcão', color: '#6a1a24', accent: '#2c2a2b', sailEmblem: 'falcon' };
