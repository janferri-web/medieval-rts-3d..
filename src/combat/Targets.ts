import type * as THREE from 'three';

/** 'ravian': forças de Ravian na campanha A Coroa da Serra (guarnições da fronteira, defesa da capital) */
/** 'areia' e 'falcao': reinos rivais controlados pelo computador (Reinos Rivais) */
export type FactionId = 'kingdom' | 'invaders' | 'barbarians' | 'wild' | 'wind' | 'ravian' | 'areia' | 'falcao';

/** Qualquer coisa que pode ser atingida (navio, unidade, edifício). */
export interface Target {
  readonly faction: FactionId;
  readonly targetKind: 'ship' | 'unit' | 'building';
  readonly alive: boolean;
  /** centro aproximado para mira */
  aimPoint(out: THREE.Vector3): THREE.Vector3;
  radius: number;
  hit(damage: number, from: THREE.Vector3, opts?: HitOpts): void;
}

/** detalhes de um golpe: fogo, ponto, golpe pesado, autor, dano elemental (raio) e atordoamento */
export interface HitOpts {
  fire?: boolean;
  point?: THREE.Vector3;
  heavy?: boolean;
  by?: unknown;
  elemental?: number;
  stun?: number;
}
