import * as THREE from 'three';
import { ScalarGrid } from './Grid';
import { DEPOSITS, MAP } from './MapConfig';

/** Tipos de terreno por célula — base para construção, pathfinding e IA futuros. */
export enum TerrainType {
  Grass = 0,
  Forest = 1,
  Shore = 2,
  ShallowWater = 3,
  DeepWater = 4,
  Rock = 5,
}

/** Recursos naturais registrados no mapa (consumidos por sistemas futuros de coleta). */
export type ResourceKind = 'wood' | 'stone' | 'fish' | 'berries' | 'gold' | 'iron' | 'clay';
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
  readonly meadow: ScalarGrid;
  readonly forest: ScalarGrid;
  readonly rock: ScalarGrid;
  /** áreas reservadas para edificações (sem vegetação) */
  readonly reserved: ScalarGrid;
  readonly padHeights: number[] = [];
  /** Pesos de material por amostra: R=floresta, G=rocha, B=areia, A=lama (grama = restante). */
  splat!: Uint8Array;
  /** Tipo de terreno por amostra. */
  terrainType!: Uint8Array;
  /** Máscara de caminhabilidade (1 = andável). Pré-cálculo para pathfinding futuro. */
  walkable!: Uint8Array;
  readonly resources: ResourceNode[] = [];
  private nextResourceId = 1;

  constructor(
    readonly half = MAP.worldHalf,
    readonly resolution = MAP.dataResolution,
  ) {
    this.height = new ScalarGrid(half, resolution);
    this.lakeDistance = new ScalarGrid(half, resolution);
    this.meadow = new ScalarGrid(half, resolution);
    this.forest = new ScalarGrid(half, resolution);
    this.rock = new ScalarGrid(half, resolution);
    this.reserved = new ScalarGrid(half, resolution);
  }

  get size() {
    return this.height.size;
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
    return this.heightAt(x, z) < MAP.waterLevel;
  }

  isPlayable(x: number, z: number): boolean {
    return Math.abs(x) <= MAP.playHalf && Math.abs(z) <= MAP.playHalf;
  }

  terrainTypeAt(x: number, z: number): TerrainType {
    const g = this.height;
    const ix = Math.round((x + g.half) * g.resolution);
    const iz = Math.round((z + g.half) * g.resolution);
    if (ix < 0 || iz < 0 || ix >= g.size || iz >= g.size) return TerrainType.Forest;
    return this.terrainType[iz * g.size + ix] as TerrainType;
  }

  /** Proximidade de depósitos minerais (para excluir vegetação/rochas decorativas). */
  isNearDeposit(x: number, z: number, r: number): boolean {
    for (const d of DEPOSITS) if (Math.hypot(x - d.x, z - d.z) < r + (d.kind === 'clay' ? 4 : 5)) return true;
    return false;
  }

  addResource(r: Omit<ResourceNode, 'id'>): ResourceNode {
    const node = { ...r, id: this.nextResourceId++ };
    this.resources.push(node);
    return node;
  }
}

const _n = new THREE.Vector3();
