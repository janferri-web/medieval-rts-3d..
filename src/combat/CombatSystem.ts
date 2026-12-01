import * as THREE from 'three';
import type { Unit } from '../units/Unit';
import type { Target } from './Targets';
import type { NavalWorld } from '../naval/NavalWorld';
import type { Sfx } from '../fx/Sfx';
import type { Worker } from '../units/Worker';

const _v = new THREE.Vector3();

/**
 * Consultas de combate compartilhadas: inimigos próximos (unidades, navios, edifícios),
 * fuga dos trabalhadores e contagem de forças.
 */
export class CombatSystem {
  /** edifícios atacáveis em terra (castelo) */
  buildings: Target[] = [];
  refuge = new THREE.Vector3();
  private fleeTimer = new Map<number, number>();

  constructor(
    private units: () => Unit[],
    readonly naval: NavalWorld,
    readonly sfx: Sfx,
  ) {}

  nearestEnemy(u: Unit, maxDist: number): Target | null {
    let best: Target | null = null;
    let bd = maxDist;
    for (const o of this.units()) {
      if (o.dead || o.faction === u.faction) continue;
      const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    if (!best && u.faction === 'invaders' && !u.carrier)
      for (const b of this.buildings) {
        if (!b.alive) continue;
        const p = b.aimPoint(_v);
        const d = Math.hypot(p.x - u.pos.x, p.z - u.pos.z) - b.radius;
        if (d < Math.min(maxDist, 8)) best = b;
      }
    return best;
  }

  nearestEnemyShip(u: Unit, maxDist: number): Target | null {
    let best: Target | null = null;
    let bd = maxDist;
    for (const s of this.naval.ships) {
      if (!s.alive || s.faction === u.faction) continue;
      const d = Math.hypot(s.x - u.pos.x, s.z - u.pos.z) - s.spec.beam * 0.5;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  /** inimigo mais próximo (qualquer tipo) de um ponto */
  threatNear(p: THREE.Vector3, faction: string, r: number): boolean {
    for (const o of this.units()) if (!o.dead && o.faction !== faction && !o.carrier && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < r) return true;
    return false;
  }

  update(dt: number) {
    // trabalhadores fogem para trás do castelo quando o inimigo se aproxima e retomam depois
    for (const u of this.units()) {
      if (u.kind !== 'worker' || u.dead) continue;
      const w = u as Worker;
      const danger = this.threatNear(w.pos, w.faction, 24);
      if (danger) {
        this.fleeTimer.set(w.id, 10);
        if (!w.fleeing) w.flee(this.refuge);
      } else if (w.fleeing) {
        const t = (this.fleeTimer.get(w.id) ?? 0) - dt;
        this.fleeTimer.set(w.id, t);
        if (t <= 0) w.resume();
      }
    }
  }

  count(faction: string) {
    let land = 0;
    for (const u of this.units()) if (!u.dead && u.faction === faction && u.kind !== 'worker') land++;
    return land;
  }
}
