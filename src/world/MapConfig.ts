import type { Bounds } from './Grid';

/**
 * Parâmetros globais do mapa. Unidades em metros; Y para cima; -Z = norte.
 * Leste (+X): aldeia, lago e baía (Alasca no verão). Oeste (-X): floresta de transição,
 * pastizales andinos (puna) e a cordilheira ao fundo (etapa 4).
 */
export const MAP = {
  seed: 1337,
  /** Retângulo total do terreno com dados em 1 m (inclui bordas decorativas e a cordilheira próxima). */
  bounds: { x0: -736, x1: 288, z0: -736, z1: 288 } as Bounds,
  /** Meia-largura do quadrado original (aldeia + lago); também usado pela navegação naval. */
  worldHalf: 288,
  /** Meia-largura da área jogável original. */
  playHalf: 160,
  /** Resolução dos dados do mapa (amostras por metro). */
  dataResolution: 1,
  waterLevel: 0,
  /** Tamanho (m) dos chunks usados em culling/LOD e, futuramente, em consultas espaciais. */
  chunkSize: 32,
} as const;

/** Formas que definem as regiões principais. */
export const LAKE_BLOBS: { x: number; z: number; r: number }[] = [
  { x: 72, z: -62, r: 46 },
  { x: 108, z: -30, r: 28 },
  { x: 44, z: -98, r: 30 },
  { x: 116, z: -88, r: 32 },
  { x: 30, z: -50, r: 18 },
  // etapa 3: baía a nordeste ligando o lago à borda do mapa (área navegável para a frota)
  { x: 148, z: -128, r: 40 },
  { x: 168, z: -78, r: 30 },
  { x: 190, z: -170, r: 52 },
  { x: 125, z: -148, r: 28 },
  { x: 230, z: -215, r: 50 },
];
export const LAKE_ISLANDS: { x: number; z: number; r: number }[] = [{ x: 96, z: -76, r: 7.5 }];

export const MEADOW_BLOBS: { x: number; z: number; r: number }[] = [
  { x: -38, z: 42, r: 74 },
  { x: 18, z: 34, r: 52 },
  { x: 46, z: 2, r: 32 },
  { x: -70, z: 95, r: 34 },
  // etapa 4: aldeia ampliada (área aberta para futuras construções, junto ao lago)
  { x: 78, z: 22, r: 44 },
  { x: 60, z: 56, r: 36 },
  { x: 4, z: -8, r: 30 },
  { x: 98, z: -2, r: 26 },
  { x: -6, z: 70, r: 34 },
];

/** Afloramento rochoso na floresta norte-oeste. */
export const OUTCROPS: { x: number; z: number; r: number }[] = [
  { x: -95, z: -95, r: 22 },
  { x: -128, z: -40, r: 12 },
  { x: 140, z: 40, r: 14 },
];

/** Castelo Real (centro do edifício; portão voltado para o sul, +Z). */
export const CASTLE_SITE = { x: 30, z: 4 };

/** Plataformas niveladas para edificações (retângulos em coordenadas de mundo). */
export const BUILDING_PADS: { x0: number; x1: number; z0: number; z1: number; falloff: number; yard?: boolean }[] = [
  { x0: CASTLE_SITE.x - 15, x1: CASTLE_SITE.x + 25, z0: CASTLE_SITE.z - 16, z1: CASTLE_SITE.z + 12, falloff: 9 },
];

/**
 * Arco 1 — Os Senhores da Tempestade: aldeia bárbara de Tharok numa clareira da floresta do
 * sudoeste (longe do castelo, ligada ao ramal do campo sudoeste por uma estrada de terra).
 * `r` = raio da clareira; `territory` = raio do território que os guerreiros defendem.
 */
export const TRIBE = { x: -122, z: 126, r: 40, territory: 64 };
export type TribeBuildingId = 'tribeHall' | 'tribeHouse' | 'tribeSmithy' | 'tribeTraining' | 'tribeTower' | 'tribeFire' | 'tribeField';
/** Implantação da aldeia (relativa ao centro; yaw = rumo da fachada/porta, 0 = +Z). */
export const TRIBE_LAYOUT: { id: TribeBuildingId; dx: number; dz: number; yaw: number; w: number; d: number }[] = [
  { id: 'tribeHall', dx: -2, dz: -10, yaw: 0.12, w: 20, d: 10 },
  { id: 'tribeHouse', dx: -24, dz: -14, yaw: 0.9, w: 8, d: 6 },
  { id: 'tribeHouse', dx: -27, dz: 4, yaw: 1.5, w: 8, d: 6 },
  { id: 'tribeHouse', dx: -17, dz: 21, yaw: 2.4, w: 8, d: 6 },
  { id: 'tribeHouse', dx: 22, dz: -18, yaw: -0.8, w: 8, d: 6 },
  { id: 'tribeHouse', dx: 25, dz: 16, yaw: -2.2, w: 8, d: 6 },
  { id: 'tribeSmithy', dx: 21, dz: 0, yaw: -1.57, w: 9, d: 7 },
  { id: 'tribeTraining', dx: 3, dz: 22, yaw: 3.14, w: 16, d: 11 },
  { id: 'tribeFire', dx: 0, dz: 5, yaw: 0, w: 7, d: 7 },
  { id: 'tribeFire', dx: -14, dz: 6, yaw: 0.6, w: 6, d: 6 },
  { id: 'tribeTower', dx: 30, dz: -28, yaw: -0.7, w: 4, d: 4 },
  { id: 'tribeTower', dx: -35, dz: -24, yaw: 0.8, w: 4, d: 4 },
  { id: 'tribeTower', dx: 6, dz: 39, yaw: 3.1, w: 4, d: 4 },
  { id: 'tribeField', dx: -6, dz: -33, yaw: 0.1, w: 16, d: 9 },
  { id: 'tribeField', dx: -33, dz: -6, yaw: 1.4, w: 12, d: 8 },
];
/** Depósito de Aeralita (mineral raro): contraforte norte da cordilheira, junto aos pastizales. */
export const AERALITE_SITE = { x: -468, z: -186 };

/** Depósitos minerais naturais (`owner: 'tribe'` = território bárbaro). */
export type DepositKind = 'gold' | 'iron' | 'clay' | 'aeralite';
export const DEPOSITS: { kind: DepositKind; x: number; z: number; seed: number; owner?: 'tribe' }[] = [
  { kind: 'gold', x: -20, z: -28, seed: 11 },
  { kind: 'gold', x: 58, z: 68, seed: 12 },
  { kind: 'iron', x: -66, z: -18, seed: 21 },
  { kind: 'iron', x: -12, z: -44, seed: 22 },
  { kind: 'clay', x: 22, z: -27, seed: 31 },
  { kind: 'clay', x: 68, z: -14, seed: 32 },
  // minas da tribo de Tharok (defendidas pelos guerreiros)
  { kind: 'gold', x: TRIBE.x + 36, z: TRIBE.z + 6, seed: 41, owner: 'tribe' },
  { kind: 'iron', x: TRIBE.x - 34, z: TRIBE.z + 26, seed: 42, owner: 'tribe' },
  { kind: 'clay', x: TRIBE.x + 14, z: TRIBE.z - 34, seed: 43, owner: 'tribe' },
  { kind: 'aeralite', x: AERALITE_SITE.x, z: AERALITE_SITE.z, seed: 51 },
];

/** Áreas jogáveis (união): região original, território andino a oeste e a Chapada ao norte do lago. */
export const PLAY_AREAS: Bounds[] = [
  { x0: -160, x1: 160, z0: -160, z1: 160 },
  { x0: -560, x1: -150, z0: -232, z1: 232 },
  { x0: -120, x1: 262, z0: -690, z1: -150 },
];
export const PLAY_BOUNDS: Bounds = { x0: -560, x1: 262, z0: -690, z1: 232 };

/** Aldeia ampliada: área aberta reservada ao crescimento em volta do castelo. */
export const VILLAGE = { x: 34, z: 16, rx: 92, rz: 72 };

/** Faixa de transição floresta → puna (x do início e do fim, com deformação por ruído). */
export const ANDES = { east: -165, west: -370 };
/** Pé da cordilheira (x) — a oeste daqui o relevo sobe para as montanhas. */
export const CORDILLERA = { foot: -500, full: -770 };

/** Caminhos de terra (polilinhas suavizadas). w = largura média (m). */
export const PATHS: { pts: [number, number][]; w: number; main?: boolean }[] = [
  // principal: portão do castelo → floresta → puna
  { main: true, w: 3.6, pts: [[30, 17], [14, 26], [-12, 30], [-38, 22], [-62, 8], [-90, 4], [-118, -6], [-146, -4], [-172, 6], [-200, 2], [-228, -10], [-258, -14], [-290, -6], [-322, 4], [-352, 0], [-382, -14]] },
  // secundário: ferro do oeste
  { w: 2.4, pts: [[-62, 8], [-66, -4], [-64, -14]] },
  // secundário: campo do sudoeste
  { w: 2.6, pts: [[-38, 22], [-46, 44], [-58, 66], [-70, 84]] },
  // puna: bifurcação sul (até a margem leste do lago andino) e norte
  { w: 2.8, pts: [[-290, -6], [-308, -26], [-334, -38], [-362, -40], [-384, -34]] },
  { w: 2.8, pts: [[-322, 4], [-334, 32], [-352, 62], [-372, 86], [-392, 96]] },
  // trilha da floresta norte
  { w: 2.2, pts: [[-118, -6], [-124, -30], [-112, -56], [-98, -76]] },
  // arco 1: estrada de terra do ramal sudoeste até a aldeia bárbara (entra pelo nordeste)
  { w: 2.6, pts: [[-58, 66], [-70, 84], [-82, 96], [-94, 104], [-106, 114], [-116, 120]] },
  // trilhas internas da aldeia (pisoteadas entre as moradias, a forja e o campo de treino)
  { w: 1.5, pts: [[TRIBE.x - 24, TRIBE.z - 12], [TRIBE.x - 12, TRIBE.z - 2], [TRIBE.x, TRIBE.z + 4], [TRIBE.x + 18, TRIBE.z + 1]] },
  { w: 1.4, pts: [[TRIBE.x - 26, TRIBE.z + 5], [TRIBE.x - 15, TRIBE.z + 18], [TRIBE.x + 2, TRIBE.z + 14], [TRIBE.x + 22, TRIBE.z + 14]] },
  { w: 1.3, pts: [[TRIBE.x + 20, TRIBE.z - 16], [TRIBE.x + 10, TRIBE.z - 4], [TRIBE.x, TRIBE.z + 4]] },
  // trilha de pastores até o contraforte da Aeralita (vinda da bifurcação norte da puna)
  { w: 1.8, pts: [[-322, 4], [-352, -40], [-392, -88], [-430, -140], [-456, -172]] },
];

/**
 * Lago andino (único corpo d'água da região oeste): tamanho médio, margens irregulares,
 * nível definido pela borda mais baixa da bacia. Renderizado com o mesmo material do lago principal.
 */
export const ANDES_LAKE = {
  x: -446,
  z: -34,
  /** lóbulos (centro relativo e raio) — contorno orgânico */
  blobs: [
    { x: 0, z: 0, r: 30 },
    { x: 26, z: 10, r: 22 },
    { x: -24, z: -12, r: 20 },
    { x: 10, z: -24, r: 16 },
    { x: -8, z: 22, r: 15 },
  ],
  depth: 5.5,
};

/**
 * Chapada (expansão norte): cerrado de altitude inspirado no Jardim de Maytrea e no Morro da Baleia
 * (Chapada dos Veadeiros, GO), na margem do lago oposta ao Porto. Campos abertos (limpo/sujo),
 * cerrado e campo rupestres nas colinas, veredas com buritis nas depressões úmidas.
 */
export const CHAPADA = {
  /** início da transição a partir da margem norte do lago (z) e largura da faixa */
  south: -128,
  full: -185,
  /** limite oeste (x) — a oeste continua a floresta boreal com colinas */
  west: -120,
  westFull: -70,
  /** praia natural de desembarque na margem norte (oposta ao Porto) */
  landing: { x: 62, z: -136, r: 34 },
};

/**
 * Morro da Baleia: elevação isolada e alongada (cauda baixa a oeste, dorso longo, "cabeça" mais
 * alta a leste), topo rochoso de quartzito com faixa de paredão e tálus de vegetação baixa.
 */
export const WHALE = { ax: -48, az: -468, bx: 202, bz: -540, height: 54, width: 24 };

/** Veredas: depressões úmidas com buritis (polilinhas suavizadas; w = meia-largura úmida em m). */
export const VEREDAS: { pts: [number, number][]; w: number }[] = [
  { w: 15, pts: [[-110, -640], [-96, -580], [-74, -510], [-62, -440], [-58, -380], [-40, -310], [-18, -240], [4, -190], [22, -150], [26, -128]] },
  { w: 14, pts: [[262, -680], [248, -620], [256, -560], [250, -490], [236, -420], [214, -350], [200, -290], [194, -236]] },
  { w: 11, pts: [[10, -690], [40, -650], [86, -628], [130, -616], [168, -620]] },
];

/** Trilhas naturais da Chapada (mesmo sistema de caminhos de terra). */
export const CHAPADA_PATHS: { pts: [number, number][]; w: number }[] = [
  // da praia de desembarque ao campo aberto e à cauda do Morro da Baleia, onde começa a trilha do dorso (gerada pelo eixo do morro)
  { w: 2.4, pts: [[62, -140], [58, -176], [46, -228], [28, -290], [4, -350], [-24, -404], [-52, -440], [-74, -456]] },
  // ramal leste: campo limpo até a vereda dos buritis junto à baía
  { w: 2.0, pts: [[46, -228], [96, -262], [150, -292], [208, -322]] },
];
