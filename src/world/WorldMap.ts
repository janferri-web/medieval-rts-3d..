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
}

/** Recursos naturais registrados no mapa (consumidos por sistemas futuros de coleta). */
export type ResourceKind = 'wood' | 'stone' | 'fish' | 'berries' | 'gold' | 'iron' | 'clay' | 'aeralite';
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
  readonly padHeights: number[] = [];
  /** Pesos de material por amostra: R=floresta, G=rocha, B=areia, A=lama (grama = restante). */
  splat!: Uint8Array;
  /** Segundo conjunto: R=puna, G=bofedal, B=caminho, A=neve. */
  splatB!: Uint8Array;
  /** Terceiro conjunto (Chapada): R=capim do cerrado, G=solo laterítico, B=quartzito, A=areia quartzosa. */
  splatC!: Uint8Array;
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
  }

  get sizeX() {
    return this.height.sizeX;
  }
  get sizeZ() {
    return this.height.sizeZ;
  }

  /** Nível de água local (lago principal ou águas da puna), ou -1e4. */
  waterAt(x: number, z: number): number {
    const w = this.waterLevel.sample(x, z);
    return w > -100 ? w : this.lakeDistance.sample(x, z) < 0 ? MAP.waterLevel : -1e4;
  }

  heightAt(x: number, z: number): number {
    return this.height.sample(x, z);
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
    for (let k = 0; k < 2; k++) {
      const a = PLAY_AREAS[k];
      if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return true;
    }
    return false;
  }

  isPlayable(x: number, z: number): boolean {
    for (const a of PLAY_AREAS) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return true;
    return false;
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
