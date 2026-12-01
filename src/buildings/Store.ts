import type * as THREE from 'three';
import type { ResourceType } from '../game/Economy';

/** Ponto de entrega de um recurso (coordenadas de mundo). */
export interface DropPoint {
  stand: THREE.Vector3;
  facing: number; // yaw do trabalhador ao depositar
  pile: THREE.Vector3;
}

/** Armazém que recebe entregas físicas (Salão Real; antes dele, o Porto). */
export interface Store {
  dropFor(r: ResourceType): DropPoint;
  addStock(r: ResourceType, amount: number): void;
  /** retira das pilhas visíveis (consumo, construção, exportação) */
  removeStock?(r: ResourceType, amount: number): void;
  readonly yardCenter: THREE.Vector3;
  /** ponto de reunião dos trabalhadores disponíveis */
  readonly gate: THREE.Vector3;
}

/**
 * Referência ao armazém atual: os trabalhadores sempre entregam no armazém vigente (o Porto no
 * início; o Salão Real depois de construído) sem precisar saber qual é.
 */
export class StoreRef implements Store {
  constructor(public current: Store) {}
  dropFor(r: ResourceType) {
    return this.current.dropFor(r);
  }
  addStock(r: ResourceType, amount: number) {
    this.current.addStock(r, amount);
  }
  removeStock(r: ResourceType, amount: number) {
    this.current.removeStock?.(r, amount);
  }
  get yardCenter() {
    return this.current.yardCenter;
  }
  get gate() {
    return this.current.gate;
  }
}
