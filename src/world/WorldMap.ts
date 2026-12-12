import * as THREE from 'three';
import { ScalarGrid, Bounds } from './Grid';
import { DEPOSITS, MAP, PLAY_AREAS } from './MapConfig';

/** Tipos de terreno por célula — base para construção, pathfinding e IA futuros. */
export enum TerrainType {
  Grass = 0,
  Forest = 1,
  Shore = 2,
  ShallowWater = 3,
  DeepWater = 4,
  Rock = 5,
  /** bofedal / área encharcada (andável, lenta) */
  Wetland = 6,
  /** caminho de terra (preferido pelo pathfinding) */
  Path = 7,
  /** puna aberta (pastagem) */
  Puna = 8,
  /** encosta montanhosa (não construível) */
  Mountain = 9,
  /** areia (dunas, praia de rio) */
  Sand = 10,
}

/** Recursos naturais registrados no mapa (consumidos por sistemas futuros de coleta). */
export type ResourceKind = 'wood' | 'stone' | 'fish' | 'berries' | 'gold' | 'iron' | 'clay' | 'aeralite' | 'sulfur';
export interface ResourceNode {
  id: number;
  kind: ResourceKind;
  /** Variante visual (espécie de árvore, tipo de rocha...). */
  variant: string;
  x: number;
  y: number;
  z: number;
  /** Raio de ocupação aproximado (colisão / bloqueio de construção). */
  radius: number;
  amount: number;
}

/**
 * Representação lógica do mapa: altura, máscaras de bioma, tipos de terreno e recursos.
 * É independente da renderização; os sistemas visuais leem daqui e futuros sistemas
 * (pathfinding, construção, IA) também.
 */
export class WorldMap {
  readonly height: ScalarGrid;
  readonly lakeDistance: ScalarGrid;
  /** distância com sinal à margem do lago andino (negativa dentro) */
  readonly lake2Distance: ScalarGrid;
  /** nível d'água do lago andino (m) */
  lake2Level = 0;
  readonly meadow: ScalarGrid;
  readonly forest: ScalarGrid;
  readonly rock: ScalarGrid;
  /** áreas reservadas para edificações (sem vegetação) */
  readonly reserved: ScalarGrid;
  /** 0 = Alasca, 1 = puna andina (transição gradual) */
  readonly andes: ScalarGrid;
  /** umidade do solo (bofedales, margens de riachos e lagoas) */
  readonly wet: ScalarGrid;
  /** peso dos caminhos de terra */
  readonly path: ScalarGrid;
  /** faixa livre de árvores em volta dos caminhos (copas não cobrem a pista) */
  readonly pathClear: ScalarGrid;
  /** nível da água das lagoas/bofedales/riachos da puna (-1e4 = sem água) */
  readonly waterLevel: ScalarGrid;
  /** máscara da aldeia (área aberta reservada ao crescimento) */
  readonly village: ScalarGrid;
  /** clareira da aldeia bárbara (arco 1): 1 = chão aberto/pisoteado, 0 = floresta */
  readonly tribe: ScalarGrid;
  /** Chapada (cerrado de altitude ao norte do lago): 0 = fora, 1 = cerrado pleno */
  readonly chapada: ScalarGrid;
  /** veredas: depressões úmidas com buritis (1 = eixo encharcado) */
  readonly vereda: ScalarGrid;
  /** afloramentos de quartzito (campo/cerrado rupestre, paredões do Morro da Baleia) */
  readonly rupestre: ScalarGrid;
  /** Areias do Norte: 0 = fora, 1 = módulo pleno (transição contínua a partir da serra norte da Chapada) */
  readonly areias: ScalarGrid;
  readonly padHeights: number[] = [];
  /** Pesos de material por amostra: R=floresta, G=rocha, B=areia, A=lama (grama = restante). */
  splat!: Uint8Array;
  /** Segundo conjunto: R=puna, G=bofedal, B=caminho, A=neve. */
  splatB!: Uint8Array;
  /** Terceiro conjunto (Chapada): R=capim do cerrado, G=solo laterítico, B=quartzito, A=areia quartzosa. */
  splatC!: Uint8Array;
  /** Quarto conjunto (Areias do Norte): R=areia alaranjada, G=areia clara de praia, B=terra úmida escura, A=arenito. */
  splatD!: Uint8Array;
  /** Tipo de terreno por amostra. */
  terrainType!: Uint8Array;
  /** Máscara de caminhabilidade (1 = andável). Pré-cálculo para pathfinding futuro. */
  walkable!: Uint8Array;
  readonly resources: ResourceNode[] = [];
  private nextResourceId = 1;
  /**
   * Floresta como era antes da expansão norte (Chapada). Usada só durante a montagem da vegetação
   * para repetir exatamente os sorteios da região aprovada; liberada depois (`dropLegacy`).
   */
  legacyForest: ScalarGrid | null = null;
  /**
   * Caminhos, faixa livre e relevo como eram antes das trilhas das Areias do Norte: os sorteios da
   * vegetação da Chapada usam estes dados (mesma sequência aleatória); liberados após a montagem.
   */
  prePath: ScalarGrid | null = null;
  prePathClear: ScalarGrid | null = null;
  legacyHeight: ScalarGrid | null = null;

  constructor(
    readonly bounds: Bounds = MAP.bounds,
    readonly resolution = MAP.dataResolution,
  ) {
    const mk = () => new ScalarGrid(bounds, resolution);
    this.height = mk();
    this.lakeDistance = mk();
    this.lake2Distance = mk();
    this.meadow = mk();
    this.forest = mk();
    this.rock = mk();
    this.reserved = mk();
    this.andes = mk();
    this.wet = mk();
    this.path = mk();
    this.pathClear = mk();
    this.waterLevel = mk();
    this.village = mk();
    this.tribe = mk();
    this.chapada = mk();
    this.vereda = mk();
    this.rupestre = mk();
    this.areias = mk();
    this.windMask = mk();
  }

  /**
   * País do Vento: áreas ocupadas (patamares das cidades/minas e faixas das estradas novas; 1 =
   * ocupado). A vegetação suprime o que cairia aqui sem mudar a sequência de sorteios.
   */
  readonly windMask: ScalarGrid;
  /** Relevo/trilhas antes dos patamares e estradas do País do Vento (sorteios das Areias). */
  preWind: { height: ScalarGrid; path: ScalarGrid; pathClear: ScalarGrid; splatC?: Uint8Array; splatD?: Uint8Array } | null = null;

  /**
   * Executa `fn` vendo o relevo e as trilhas anteriores ao País do Vento (os sorteios da vegetação
   * das Areias se repetem exatamente); `live` dá o relevo/trilhas atuais para posicionar e excluir.
   */
  asPreWind<T>(fn: () => T): T {
    const pw = this.preWind;
    if (!pw || this.inPreWind) return fn();
    this.inPreWind = true;
    const self = this as unknown as { height: ScalarGrid; path: ScalarGrid; pathClear: ScalarGrid };
    const live = { height: this.height, path: this.path, pathClear: this.pathClear };
    self.height = pw.height;
    self.path = pw.path;
    self.pathClear = pw.pathClear;
    const sC = this.splatC, sD = this.splatD;
    if (pw.splatC) this.splatC = pw.splatC;
    if (pw.splatD) this.splatD = pw.splatD;
    const prevLive = this.live;
    this.live = live;
    try {
      return fn();
    } finally {
      self.height = live.height;
      self.path = live.path;
      self.pathClear = live.pathClear;
      this.splatC = sC;
      this.splatD = sD;
      this.live = prevLive;
      this.inPreWind = false;
    }
  }
  private inPreWind = false;

  /** Área ocupada pelo País do Vento (patamares/estradas): sem vegetação nova. */
  windOccupied(x: number, z: number, thr = 0.35): boolean {
    return this.windMask.sample(x, z) > thr;
  }

  /** Inclinação com o relevo anterior às trilhas das Areias (sorteios da vegetação aprovada). */
  /** Peso (0..1) de um canal do terceiro conjunto de texturas (cerrado, laterita, quartzito, areia). */
  splatCAt(x: number, z: number, ch: number): number {
    const g = this.height;
    const ix = Math.round((x - g.x0) * g.resolution), iz = Math.round((z - g.z0) * g.resolution);
    if (ix < 0 || iz < 0 || ix >= g.sizeX || iz >= g.sizeZ) return 0;
    return this.splatC[(iz * g.sizeX + ix) * 4 + ch] / 255;
  }
  /** Peso (0..1) de um canal do quarto conjunto de texturas (Areias). */
  splatDAt(x: number, z: number, ch: number): number {
    const g = this.height;
    const ix = Math.round((x - g.x0) * g.resolution), iz = Math.round((z - g.z0) * g.resolution);
    if (ix < 0 || iz < 0 || ix >= g.sizeX || iz >= g.sizeZ) return 0;
    return this.splatD[(iz * g.sizeX + ix) * 4 + ch] / 255;
  }

  get sizeX() {
    return this.height.sizeX;
  }
  get sizeZ() {
    return this.height.sizeZ;
  }

  /**
   * Reino do Falcão: nível do mar com a maré (m). Com ele, a água cobre também a terra baixa que a
   * maré alta alcança (bairro baixo, atalho de pedras); null no reino (nível fixo do lago).
   */
  tideLevel: number | null = null;

  /** Nível de água local (lago principal ou águas da puna), ou -1e4. */
  waterAt(x: number, z: number): number {
    if (this.tideLevel !== null) {
      const t = this.tideLevel;
      return this.lakeDistance.sample(x, z) < 0 || this.height.sample(x, z) < t ? t : -1e4;
    }
    const w = this.waterLevel.sample(x, z);
    return w > -100 ? w : this.lakeDistance.sample(x, z) < 0 ? MAP.waterLevel : -1e4;
  }

  heightAt(x: number, z: number): number {
    return this.height.sample(x, z);
  }

  /** Pontes (trilhas sobre rio/córrego): eixo, alturas do tabuleiro nas cabeceiras, meia-largura. */
  readonly bridges: Bridge[] = [];

  /** Altura do tabuleiro de ponte em (x, z) ou null fora delas. */
  bridgeAt(x: number, z: number, pad = 0): number | null {
    for (const b of this.bridges) {
      const dx = b.bx - b.ax, dz = b.bz - b.az;
      const l2 = dx * dx + dz * dz;
      const t = ((x - b.ax) * dx + (z - b.az) * dz) / l2;
      if (t < -0.02 || t > 1.02) continue;
      const tc = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = b.ax + dx * tc - x, pz = b.az + dz * tc - z;
      const r = b.hw + pad;
      if (px * px + pz * pz > r * r) continue;
      return b.ha + (b.hb - b.ha) * tc + bridgeCamber(b, tc);
    }
    return null;
  }

  /**
   * Pisos construídos acima do relevo (píer, rampa do porto): retângulos orientados com a altura do
   * tabuleiro variando linearmente de uma cabeceira à outra. Contam como chão para quem anda.
   */
  readonly platforms: Platform[] = [];
  /**
   * Cascos de navios (registrado pelo `NavalWorld`): verdadeiro se (x, z) cai dentro do contorno de
   * algum casco — quem anda em terra/água rasa nunca entra na madeira de um navio encostado.
   */
  hullAt: (x: number, z: number) => boolean = () => false;

  /** Altura do piso construído em (x, z) ou null fora deles. */
  platformAt(x: number, z: number): number | null {
    let best: number | null = null;
    for (const b of this.platforms) {
      const dx = b.bx - b.ax, dz = b.bz - b.az;
      const l2 = dx * dx + dz * dz;
      const t = ((x - b.ax) * dx + (z - b.az) * dz) / l2;
      if (t < 0 || t > 1) continue;
      const px = b.ax + dx * t - x, pz = b.az + dz * t - z;
      if (px * px + pz * pz > b.hw * b.hw) continue;
      if (b.holes && b.holes.some(([hx, hz, r]) => (x - hx) ** 2 + (z - hz) ** 2 < r * r)) continue;
      const h = b.ha + (b.hb - b.ha) * t;
      if (best === null || h > best) best = h;
    }
    return best;
  }

  /** Chão para quem anda: relevo, tabuleiro de ponte ou piso construído (píer). */
  groundAt(x: number, z: number): number {
    let h = this.height.sample(x, z);
    if (this.platforms.length) {
      const p = this.platformAt(x, z);
      if (p !== null && p > h - 0.3) h = Math.max(h, p);
    }
    if (this.bridges.length === 0) return h;
    // folga: a grade de navegação é de 1 m — quem anda numa célula livre do tabuleiro pode estar até
    // ~0,7 m além da borda lógica; sem a folga ele "caía" ao fundo do canal (parecia andar na água)
    const d = this.bridgeAt(x, z, 0.8);
    return d !== null && d > h - 0.3 ? Math.max(h, d) : h;
  }

  normalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const e = 0.75;
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }

  /** Inclinação (0 = plano, 1 = 45°). */
  slopeAt(x: number, z: number): number {
    const n = this.normalAt(x, z, _n);
    return Math.sqrt(1 - n.y * n.y) / Math.max(n.y, 1e-3);
  }

  isWater(x: number, z: number): boolean {
    const h = this.heightAt(x, z);
    return h < MAP.waterLevel || h < this.waterLevel.sample(x, z) - 0.05;
  }

  /** Profundidade da água (0 em terra). */
  waterDepth(x: number, z: number): number {
    return Math.max(0, this.waterAt(x, z) - this.heightAt(x, z));
  }

  /** Próximo id de recurso (a vegetação restaura os ids aprovados; recursos da Chapada usam outra faixa). */
  get resourceIdCursor() {
    return this.nextResourceId;
  }
  set resourceIdCursor(v: number) {
    this.nextResourceId = v;
  }

  /** Áreas jogáveis anteriores à Chapada (reproduz os ids dos recursos aprovados). */
  isPlayableLegacy(x: number, z: number): boolean {
    if (PLAY_AREAS.length < 2) return this.isPlayable(x, z);
    for (let k = 0; k < 2; k++) {
      const a = PLAY_AREAS[k];
      if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return true;
    }
    return false;
  }

  isPlayable(x: number, z: number): boolean {
    const n = this.legacyAreas ?? PLAY_AREAS.length;
    for (let k = 0; k < n; k++) {
      const a = PLAY_AREAS[k];
      if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return true;
    }
    return false;
  }

  /** Áreas jogáveis consideradas durante `asLegacy` (as anteriores às Areias). */
  private legacyAreas: number | null = null;
  /** Relevo e trilhas atuais enquanto `asLegacy` expõe os anteriores (posicionamento e exclusão). */
  live: { height: ScalarGrid; path: ScalarGrid; pathClear: ScalarGrid } | null = null;

  /**
   * Executa `fn` vendo o mapa como era antes da expansão das Areias (relevo sem a trilha nova,
   * trilhas antigas, áreas jogáveis antigas): os sorteios da vegetação aprovada se repetem
   * exatamente. `live` dá acesso ao relevo/trilhas atuais.
   */
  asLegacy<T>(fn: () => T): T {
    if (!this.legacyHeight || !this.prePath || !this.prePathClear) return fn();
    const self = this as unknown as { height: ScalarGrid; path: ScalarGrid; pathClear: ScalarGrid };
    // dentro de `asPreWind` o relevo atual verdadeiro já está em `live`
    const prevLive = this.live;
    const cur = { height: this.height, path: this.path, pathClear: this.pathClear };
    const live = prevLive ?? cur;
    self.height = this.legacyHeight;
    self.path = this.prePath;
    self.pathClear = this.prePathClear;
    this.live = live;
    this.legacyAreas = 3;
    try {
      return fn();
    } finally {
      self.height = cur.height;
      self.path = cur.path;
      self.pathClear = cur.pathClear;
      this.live = prevLive;
      this.legacyAreas = null;
    }
  }

  /** Descarta os instantâneos anteriores às Areias (depois de montar a vegetação). */
  dropLegacy() {
    this.legacyHeight = this.prePath = this.prePathClear = null;
    this.preWind = null;
  }

  terrainTypeAt(x: number, z: number): TerrainType {
    const g = this.height;
    const ix = Math.round((x - g.x0) * g.resolution);
    const iz = Math.round((z - g.z0) * g.resolution);
    if (ix < 0 || iz < 0 || ix >= g.sizeX || iz >= g.sizeZ) return TerrainType.Forest;
    return this.terrainType[iz * g.sizeX + ix] as TerrainType;
  }

  /** Proximidade de depósitos minerais (para excluir vegetação/rochas decorativas). */
  isNearDeposit(x: number, z: number, r: number): boolean {
    for (const d of DEPOSITS) if (Math.hypot(x - d.x, z - d.z) < r + (d.kind === 'clay' ? 4 : d.kind === 'aeralite' ? 7 : 5)) return true;
    return false;
  }

  addResource(r: Omit<ResourceNode, 'id'>): ResourceNode {
    const node = { ...r, id: this.nextResourceId++ };
    this.resources.push(node);
    return node;
  }
}

const _n = new THREE.Vector3();

export interface Bridge {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** altura do tabuleiro em cada cabeceira */
  ha: number;
  hb: number;
  /** meia-largura útil do tabuleiro */
  hw: number;
  /** nível d'água sob a ponte */
  wl: number;
}

/** Leve arqueamento do tabuleiro (m) na fração t do vão. */
/** Piso construído (ver `WorldMap.platforms`); `owner` identifica quem o registrou. */
export interface Platform {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ha: number;
  hb: number;
  hw: number;
  owner: string;
  /** obstáculos sobre o piso (postes, guindaste): círculos [x, z, r] no mundo onde não se pisa */
  holes?: [number, number, number][];
}

export function bridgeCamber(b: Bridge, t: number) {
  const L = Math.hypot(b.bx - b.ax, b.bz - b.az);
  return Math.sin(Math.PI * t) * Math.min(0.35, L * 0.012);
}
