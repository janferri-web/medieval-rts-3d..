import type { Bounds } from './Grid';
import { IN_FALCON } from './Region';

/** Reino do Falcão (mapa próprio, `world/FalconRealm`): ilha + mar aberto, 1 m. */
export const REALM_BOUNDS: Bounds = { x0: -544, x1: 544, z0: -640, z1: 576 };
/** área jogável do Reino do Falcão (ilha e o mar da chegada ao sul) */
export const REALM_PLAY: Bounds = { x0: -480, x1: 480, z0: -560, z1: 520 };
/** marés do Reino do Falcão (nível da água em relação ao médio, m) */
export const REALM_TIDE = { low: -0.7, high: 0.7 };

/**
 * Parâmetros globais do mapa. Unidades em metros; Y para cima; -Z = norte.
 * Leste (+X): aldeia, lago e baía (Alasca no verão). Oeste (-X): floresta de transição,
 * pastizales andinos (puna) e a cordilheira ao fundo (etapa 4).
 */
export const MAP = {
  seed: 1337,
  /** Retângulo total do terreno com dados em 1 m (inclui bordas decorativas e a cordilheira próxima). */
  bounds: (IN_FALCON ? REALM_BOUNDS : { x0: -736, x1: 800, z0: -1248, z1: 288 }) as Bounds,
  /** Borda norte dos dados antes das Areias do Norte: varreduras da vegetação aprovada param aqui. */
  legacyZ0: -736,
  /** Borda leste dos dados antes do Mar do Falcão: varreduras da vegetação aprovada param aqui. */
  legacyX1: 288,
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
 * Clareira da antiga aldeia de Tharok (tribo removida a pedido do usuário). A clareira, as trilhas
 * e os patamares ficam: a máscara `tribe` decide sorteios da floresta aprovada e não pode mudar.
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
export type DepositKind = 'gold' | 'iron' | 'clay' | 'aeralite' | 'sulfur';
export const DEPOSITS: { kind: DepositKind; x: number; z: number; seed: number; owner?: 'tribe' }[] = [
  { kind: 'gold', x: -20, z: -28, seed: 11 },
  { kind: 'gold', x: 58, z: 68, seed: 12 },
  { kind: 'iron', x: -66, z: -18, seed: 21 },
  { kind: 'iron', x: -12, z: -44, seed: 22 },
  { kind: 'clay', x: 22, z: -27, seed: 31 },
  { kind: 'clay', x: 68, z: -14, seed: 32 },
  // jazidas da antiga clareira de Tharok (a tribo foi removida: minas livres do reino)
  { kind: 'gold', x: TRIBE.x + 36, z: TRIBE.z + 6, seed: 41 },
  { kind: 'iron', x: TRIBE.x - 34, z: TRIBE.z + 26, seed: 42 },
  { kind: 'clay', x: TRIBE.x + 14, z: TRIBE.z - 34, seed: 43 },
  { kind: 'aeralite', x: AERALITE_SITE.x, z: AERALITE_SITE.z, seed: 51 },
];

/** Áreas jogáveis (união): região original, território andino a oeste e a Chapada ao norte do lago. */
export const PLAY_AREAS: Bounds[] = IN_FALCON ? [REALM_PLAY] : [
  { x0: -160, x1: 160, z0: -160, z1: 160 },
  { x0: -560, x1: -150, z0: -232, z1: 232 },
  { x0: -120, x1: 262, z0: -690, z1: -150 },
  // Areias do Norte (além da serra norte da Chapada) e o corredor da passagem
  { x0: -296, x1: 276, z0: -1176, z1: -736 },
  { x0: 30, x1: 112, z0: -742, z1: -686 },
  // O Mar do Falcão: mar aberto e a Ilha do Falcão (a câmera só entra depois de liberado)
  { x0: 300, x1: 792, z0: -700, z1: 280 },
];
/** Índice da área do Mar do Falcão em `PLAY_AREAS` e o corredor do estreito (câmera). */
export const FALCON_AREA = 5;
export const FALCON_STRAIT: Bounds = { x0: 228, x1: 320, z0: -250, z1: -178 };
/** Estado do mapa que muda durante o jogo (liberado pela campanha ou pelos testes). */
export const MAP_STATE = { falconOpen: false };
export const PLAY_BOUNDS: Bounds = IN_FALCON ? REALM_PLAY : { x0: -560, x1: 792, z0: -1176, z1: 280 };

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

/** Areias do Norte: coordenadas locais do módulo (leste, norte a partir do canto sudoeste) → mundo. */
const AW = (e: number, n: number): [number, number] => [-312 + e, -736 - n];

/**
 * Areias do Norte (expansão inspirada no Jalapão, TO): módulo de 600 × 450 m além da serra norte
 * da Chapada, alinhado aos 600 m mais orientais da borda antiga. Areia alaranjada, dunas ao pé de
 * uma serra de arenito de topo plano, rio de água limpa com praia clara, córrego com buritis que
 * nasce numa vereda a oeste, manchas de cerradão, campos de capim dourado e ipês. Pontes onde as
 * trilhas cruzam a água. Posições escolhidas sobre o relevo real.
 */
export const AREIAS = {
  /** retângulo do módulo (mundo) */
  x0: -312,
  x1: 288,
  z0: -1186,
  z1: -736,
  /** largura (m) da faixa de transição Chapada → areia */
  blend: 55,
  /** sela da serra norte da Chapada por onde passa a trilha */
  pass: AW(378, 0),
  /** lomba de areia firme logo depois da entrada (esconde a vista até o alto) */
  lomba: { at: AW(372, 46), top: 37.5, rx: 52, rz: 30 },
  /** dunas: três cordões (linha da crista, altura acima da base); face suave a oeste, face de deslizamento a leste */
  dunes: [
    { h: 24, pts: [AW(148, 112), AW(166, 150), AW(160, 196), AW(171, 236), AW(166, 262)] },
    { h: 17, pts: [AW(208, 128), AW(222, 160), AW(214, 200), AW(226, 236)] },
    { h: 12, pts: [AW(252, 168), AW(262, 196), AW(256, 226)] },
  ],
  /** serra de arenito: linha do pé do paredão (o platô fica ao norte), alturas absolutas */
  scarp: {
    foot: [AW(-60, 300), AW(-10, 306), AW(40, 318), AW(95, 326), AW(145, 330), AW(195, 337), AW(245, 348), AW(290, 365), AW(318, 392), AW(338, 424), AW(390, 438), AW(460, 446), AW(540, 452), AW(660, 460)],
    top: 100,
    /** patamar do mirante (cortado no paredão), sua altura e a rampa que sobe pela face a partir do oeste */
    bench: { a: AW(112, 342), b: AW(198, 352), h: 55, depth: 26 },
    ramp: { a: AW(30, 317), b: AW(114, 336) },
    /** saliência que desce do patamar para leste até o alto da margem do rio */
    ledge: { a: AW(198, 343), mid: AW(246, 355), b: AW(296, 374) },
  },
  /** rio: eixo, nível da água (m) e meia-largura; continua para leste além da borda dos dados */
  river: [
    { p: AW(330, 404), lvl: 27.0, w: 2.2 },
    { p: AW(352, 380), lvl: 26.7, w: 3.2 },
    { p: AW(386, 356), lvl: 26.2, w: 4.2 },
    { p: AW(430, 330), lvl: 25.7, w: 5 },
    { p: AW(462, 300), lvl: 25.2, w: 5.5 },
    { p: AW(480, 262), lvl: 24.7, w: 6 },
    { p: AW(495, 220), lvl: 24.2, w: 6 },
    { p: AW(506, 180), lvl: 23.7, w: 6.5 },
    { p: AW(518, 148), lvl: 23.4, w: 7 },
    { p: AW(514, 120), lvl: 23.1, w: 7 },
    { p: AW(497, 100), lvl: 22.9, w: 6.5 },
    { p: AW(486, 80), lvl: 22.7, w: 6.5 },
    { p: AW(496, 62), lvl: 22.5, w: 6.5 },
    { p: AW(522, 52), lvl: 22.3, w: 6 },
    // corredeira (desnível sobre lajes de arenito)
    { p: AW(540, 48), lvl: 22.1, w: 5 },
    { p: AW(560, 45), lvl: 20.6, w: 4.6 },
    { p: AW(582, 42), lvl: 20.3, w: 6 },
    { p: AW(600, 40), lvl: 20.1, w: 6.5 },
    { p: AW(660, 30), lvl: 19.5, w: 7 },
    { p: AW(740, 14), lvl: 18.5, w: 7.5 },
    { p: AW(840, -6), lvl: 17.2, w: 8 },
    { p: AW(960, -30), lvl: 15.8, w: 9 },
  ],
  /** trecho da corredeira (índices dos nós) */
  rapids: [14, 15] as [number, number],
  /** praia clara na parte interna da curva */
  beach: { at: AW(492, 138), r: 22 },
  /**
   * córregos: da nascente (vereda) até a foz no rio; nível calculado do relevo (sempre descendo) e
   * meia-largura da nascente à foz
   */
  streams: [
    {
      name: 'Córrego das Dunas',
      w0: 0.9,
      w1: 3.2,
      pts: [AW(18, 236), AW(50, 258), AW(84, 280), AW(120, 292), AW(160, 298), AW(205, 302), AW(250, 308), AW(292, 312), AW(318, 296), AW(342, 268), AW(366, 238), AW(394, 212), AW(428, 198), AW(466, 190), AW(503, 184)] as [number, number][],
    },
  ],
  /** manchas de cerradão (mata seca alta) */
  cerradao: [
    { at: AW(66, 150), r: 58 },
    { at: AW(318, 232), r: 40 },
    { at: AW(566, 128), r: 34 },
    { at: AW(250, 380), r: 30 },
  ] as { at: [number, number]; r: number }[],
  /** campos de capim dourado (areia úmida junto às veredas e ao córrego) */
  dourado: [
    { at: AW(52, 248), r: 34 },
    { at: AW(412, 262), r: 30 },
    { at: AW(300, 64), r: 36 },
    { at: AW(200, 286), r: 26 },
  ] as { at: [number, number]; r: number }[],
  /** veredas (baixadas úmidas com buritis) */
  wetlands: [
    { at: AW(450, 298), r: 24 },
    { at: AW(20, 232), r: 26 },
  ],
};

/** Trilhas das Areias: extensão do ramal leste da Chapada (contorna o Morro da Baleia pelo lado seco das veredas) e o circuito. */
export const AREIAS_PATHS: { pts: [number, number][]; w: number; grade?: number }[] = [
  // ramal leste → lado seco da vereda leste → contorno da cabeça do Morro → lado seco da vereda norte → sela
  {
    w: 2.6,
    grade: 0.25,
    pts: [[208, -322], [196, -368], [210, -424], [226, -478], [231, -502], [233, -524], [234, -544], [233, -562], [228, -582], [212, -606], [188, -626], [160, -642], [130, -648], [104, -654], [84, -662], [68, -674], [59, -694], [60, -716], AW(378, 0), AW(376, 22), AREIAS.lomba.at, AW(368, 78)],
  },
  // braço oeste: dunas (pela face suave do cordão maior) → rampa → mirante → saliência → alto da margem
  {
    w: 2.3,
    grade: 0.26,
    pts: [AW(368, 78), AW(326, 106), AW(276, 124), AW(232, 126), AW(186, 108), AW(146, 120), AW(140, 156), AW(146, 196), AW(150, 236), AW(132, 270), AW(96, 296), AW(54, 312), AREIAS.scarp.ramp.a, AREIAS.scarp.ramp.b, AW(136, 350), AW(160, 354), AW(184, 350), AREIAS.scarp.ledge.a, AREIAS.scarp.ledge.mid, AREIAS.scarp.ledge.b, AW(316, 384)],
  },
  // braço leste: praia do rio → margem (ponte sobre o córrego) → vereda → margem alta → cabeceira (encontro)
  {
    w: 2.2,
    grade: 0.22,
    pts: [AW(368, 78), AW(410, 96), AW(452, 116), AW(482, 132), AW(476, 170), AW(462, 214), AW(446, 252), AW(430, 276), AW(414, 300), AW(398, 324), AW(370, 346), AW(344, 368), AW(316, 384)],
  },
  // ramal da corredeira: ponte sobre o rio e mirante na margem leste
  {
    w: 2.0,
    grade: 0.22,
    pts: [AW(452, 116), AW(466, 100), AW(478, 91), AW(504, 87), AW(530, 84), AW(556, 72)],
  },
];
