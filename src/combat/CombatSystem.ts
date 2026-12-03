import * as THREE from 'three';
import type { Unit } from '../units/Unit';
import type { Target } from './Targets';
import type { NavalWorld } from '../naval/NavalWorld';
import type { Sfx } from '../fx/Sfx';
import type { Worker } from '../units/Worker';
import { Diplomacy } from './Factions';

const _v = new THREE.Vector3();

/**
 * Consultas de combate compartilhadas: inimigos próximos (unidades, navios, edifícios),
 * fuga dos trabalhadores e contagem de forças.
 */
export class CombatSystem {
  /** edifícios atacáveis em terra (castelo) */
  buildings: Target[] = [];
  refuge = new THREE.Vector3();
  /** refúgio por facção (a tribo foge para o salão de Tharok) */
  refuges: Partial<Record<string, THREE.Vector3>> = {};
  /** incursões: guerreiros bárbaros podem mirar trabalhadores do reino */
  raidTarget?: (attacker: Unit, worker: Unit) => boolean;
  private fleeTimer = new Map<number, number>();
  /** criaturas fora do UnitManager (lobos): alvos e ameaças */
  creatures: () => (Target & { pos: THREE.Vector3 })[] = () => [];

  constructor(
    private units: () => Unit[],
    readonly naval: NavalWorld,
    readonly sfx: Sfx,
  ) {}

  nearestEnemy(u: Unit, maxDist: number): Target | null {
    let best: Target | null = null;
    let bd = maxDist;
    for (const o of this.units()) {
      if (o.dead || !Diplomacy.hostile(o.faction, u.faction) || o.avatar.root.userData.hidden) continue;
      // trabalhadores da tribo e do reino não são alvos automáticos (só por ordem direta)
      if (o.kind === 'worker' && u.faction !== 'invaders' && u.faction !== 'wild' && !(u.faction === 'barbarians' && this.raidTarget?.(u, o))) continue;
      const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    for (const c of this.creatures()) {
      if (!c.alive || !Diplomacy.hostile(c.faction, u.faction)) continue;
      const d = Math.hypot(c.pos.x - u.pos.x, c.pos.z - u.pos.z);
      if (d < bd) {
        bd = d;
        best = c;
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
      if (!s.alive || !Diplomacy.hostile(s.faction, u.faction)) continue;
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
    for (const o of this.units()) if (!o.dead && o.kind !== 'worker' && Diplomacy.hostile(o.faction, faction as never) && !o.carrier && !o.avatar.root.userData.hidden && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < r) return true;
    for (const c of this.creatures()) if (c.alive && Diplomacy.hostile(c.faction, faction as never) && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < r) return true;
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
        if (!w.fleeing) w.flee(this.refuges[w.faction] ?? this.refuge);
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
