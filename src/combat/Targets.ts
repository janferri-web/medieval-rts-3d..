import type * as THREE from 'three';

export type FactionId = 'kingdom' | 'invaders';

/** Qualquer coisa que pode ser atingida (navio, unidade, edifício). */
export interface Target {
  readonly faction: FactionId;
  readonly targetKind: 'ship' | 'unit' | 'building';
  readonly alive: boolean;
  /** centro aproximado para mira */
  aimPoint(out: THREE.Vector3): THREE.Vector3;
  radius: number;
  hit(damage: number, from: THREE.Vector3, opts?: { fire?: boolean; point?: THREE.Vector3; heavy?: boolean }): void;
}
