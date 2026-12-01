import type { Bounds } from './Grid';

/**
 * Parâmetros globais do mapa. Unidades em metros; Y para cima; -Z = norte.
 * Leste (+X): aldeia, lago e baía (Alasca no verão). Oeste (-X): floresta de transição,
 * pastizales andinos (puna) e a cordilheira ao fundo (etapa 4).
 */
export const MAP = {
  seed: 1337,
  /** Retângulo total do terreno com dados em 1 m (inclui bordas decorativas e a cordilheira próxima). */
  bounds: { x0: -736, x1: 288, z0: -288, z1: 288 } as Bounds,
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

/** Depósitos minerais naturais. */
export const DEPOSITS: { kind: 'gold' | 'iron' | 'clay'; x: number; z: number; seed: number }[] = [
  { kind: 'gold', x: -20, z: -28, seed: 11 },
  { kind: 'gold', x: 58, z: 68, seed: 12 },
  { kind: 'iron', x: -66, z: -18, seed: 21 },
  { kind: 'iron', x: -12, z: -44, seed: 22 },
  { kind: 'clay', x: 22, z: -27, seed: 31 },
  { kind: 'clay', x: 68, z: -14, seed: 32 },
];

/** Áreas jogáveis (união): região original e o território andino a oeste. */
export const PLAY_AREAS: Bounds[] = [
  { x0: -160, x1: 160, z0: -160, z1: 160 },
  { x0: -560, x1: -150, z0: -232, z1: 232 },
];
export const PLAY_BOUNDS: Bounds = { x0: -560, x1: 160, z0: -232, z1: 232 };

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
