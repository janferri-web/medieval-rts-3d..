/**
 * Perfis de qualidade gráfica. Todos os sistemas leem daqui os seus orçamentos.
 * A troca de perfil recarrega a página (MSAA e tamanho da malha exigem recriação do contexto).
 */
export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualitySettings {
  level: QualityLevel;
  /** Multiplicador do devicePixelRatio (resolução de renderização), limitado por maxPixelRatio. */
  renderScale: number;
  maxPixelRatio: number;
  antialias: boolean;
  /** Tamanho do shadow map (0 = sem sombras). */
  shadowMapSize: number;
  softShadows: boolean;
  /** Segmentos da malha do terreno por lado. */
  terrainSegments: number;
  /** Amostragem dupla anti-repetição das texturas do terreno. */
  terrainDetailBlend: boolean;
  /** Distâncias (m) de troca de LOD das árvores: [LOD0->LOD1, LOD1->LOD2]. */
  treeLodDistances: [number, number];
  /** Multiplicador de densidade de vegetação rasteira (grama, flores, samambaias). */
  groundCoverDensity: number;
  /** Instâncias de vegetação reenviadas à GPU por quadro (o resto fica para os quadros seguintes). */
  uploadBudget: number;
  /** Distância máxima (m) da vegetação rasteira. */
  groundCoverDistance: number;
  /** Reflexo planar da água. */
  waterReflection: boolean;
  /** Resolução relativa do reflexo. */
  reflectionScale: number;
  anisotropy: number;
  /** Escala da resolução das texturas carregadas (1 = original). */
  textureScale: number;
  /** Personagens: distâncias (m) de troca de LOD [LOD0→LOD1, LOD1→LOD2] */
  charLod: [number, number];
  /** Personagens: animação completa até [0] m, a 30 Hz até [1] m, depois 15 Hz */
  charAnim: [number, number];
  /** Personagens projetam sombra só até este LOD (0 = só o mais próximo) */
  charShadowLod: number;
}

const PRESETS: Record<QualityLevel, Omit<QualitySettings, 'level'>> = {
  low: {
    renderScale: 0.75,
    maxPixelRatio: 1.25,
    antialias: false,
    shadowMapSize: 1024,
    softShadows: false,
    terrainSegments: 256,
    terrainDetailBlend: false,
    treeLodDistances: [30, 70],
    groundCoverDensity: 0.4,
    uploadBudget: 30000,
    groundCoverDistance: 45,
    waterReflection: false,
    reflectionScale: 0.35,
    anisotropy: 2,
    textureScale: 0.5,
    charLod: [16, 45],
    charAnim: [18, 50],
    charShadowLod: 0,
  },
  medium: {
    renderScale: 1,
    maxPixelRatio: 1.75,
    antialias: true,
    shadowMapSize: 2048,
    softShadows: false,
    terrainSegments: 384,
    terrainDetailBlend: true,
    treeLodDistances: [45, 100],
    groundCoverDensity: 0.7,
    uploadBudget: 50000,
    groundCoverDistance: 65,
    waterReflection: false,
    reflectionScale: 0.4,
    anisotropy: 4,
    textureScale: 1,
    charLod: [24, 60],
    charAnim: [28, 70],
    charShadowLod: 0,
  },
  high: {
    renderScale: 1,
    maxPixelRatio: 2,
    antialias: true,
    shadowMapSize: 4096,
    softShadows: true,
    terrainSegments: 576,
    terrainDetailBlend: true,
    treeLodDistances: [60, 140],
    groundCoverDensity: 1,
    uploadBudget: 80000,
    groundCoverDistance: 90,
    waterReflection: true,
    reflectionScale: 0.5,
    anisotropy: 8,
    textureScale: 1,
    charLod: [38, 85],
    charAnim: [60, 110],
    charShadowLod: 1,
  },
};

const STORAGE_KEY = 'medieval-rts.quality';

function detectDefault(): QualityLevel {
  const touch = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (!touch) return 'high';
  // celulares: o médio só em aparelhos com muita memória (8 núcleos já é comum em intermediários,
  // que travavam com MSAA + resolução alta); o jogador pode subir nas configurações
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return cores >= 8 && mem >= 8 ? 'medium' : 'low';
}

export function loadQuality(): QualitySettings {
  const url = new URLSearchParams(location.search).get('q') as QualityLevel | null;
  let level: QualityLevel | null = url && url in PRESETS ? url : null;
  if (!level) {
    try {
      const s = localStorage.getItem(STORAGE_KEY) as QualityLevel | null;
      if (s && s in PRESETS) level = s;
    } catch {
      /* armazenamento indisponível */
    }
  }
  level ??= detectDefault();
  return { level, ...PRESETS[level] };
}

export function saveQuality(level: QualityLevel) {
  try {
    localStorage.setItem(STORAGE_KEY, level);
  } catch {
    /* ignora */
  }
}

export const QUALITY_LEVELS: QualityLevel[] = ['low', 'medium', 'high'];
