import * as THREE from 'three';
import type { Unit } from '../units/Unit';
import type { Target } from './Targets';
import type { NavalWorld } from '../naval/NavalWorld';
import type { Sfx } from '../fx/Sfx';
import type { Worker } from '../units/Worker';
import { Diplomacy } from './Factions';
import { Engagement } from './Engagement';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';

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
  /** cerco organizado do corpo a corpo (postos, vez de atacar) */
  readonly engage = new Engagement();
  /** grade/relevo para linha de visada (injetados pelo jogo) */
  nav: NavGrid | null = null;
  world: WorldMap | null = null;
  /**
   * Linha de visada/tiro entre dois pontos: troncos e obstáculos da grade de navegação no meio do
   * caminho e o relevo (morros) bloqueiam. Barato (amostras a cada 1 m).
   */
  los(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const nav = this.nav, w = this.world;
    if (!nav || !w) return true;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    const n = Math.floor(L);
    for (let i = 2; i < n - 1; i++) {
      const k = i / L;
      const x = a.x + dx * k, z = a.z + dz * k;
      if (!nav.isFree(x, z) && w.waterDepth(x, z) < 0.3) return false;
      if (w.heightAt(x, z) > a.y + (b.y - a.y) * k + 1.5) return false;
    }
    return true;
  }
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
      // a tribo deixa partir quem bate em retirada
      if (u.faction === 'barbarians' && (o as unknown as { retreatT?: number }).retreatT! > 0) continue;
      // trabalhadores da tribo e do reino não são alvos automáticos (só por ordem direta)
      if (o.kind === 'worker' && u.faction !== 'invaders' && u.faction !== 'wild' && !(u.faction === 'barbarians' && this.raidTarget?.(u, o))) continue;
      const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    for (const c of this.creatures()) {
      if (!c.alive || !Diplomacy.hostile(c.faction, u.faction) || (c as { calm?: boolean }).calm) continue;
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

  private helpT = new Map<number, number>();
  /** soldado atacado: companheiros próximos sem alvo entram na luta contra o agressor */
  callHelp(victim: Unit, attacker: Target & { pos?: THREE.Vector3 }, r = 24) {
    const now = performance.now();
    if ((this.helpT.get(victim.id) ?? 0) > now) return;
    this.helpT.set(victim.id, now + 600);
    for (const o of this.units()) {
      if (o === victim || o.dead || o.faction !== victim.faction || o.kind === 'worker' || o.carrier) continue;
      const s = o as unknown as { target: Target | null; retreatT?: number; ai?: boolean; ordered?: boolean };
      if (s.target || (s.retreatT ?? 0) > 0 || s.ai === false || s.ordered) continue;
      if (Math.hypot(o.pos.x - victim.pos.x, o.pos.z - victim.pos.z) < r) s.target = attacker;
    }
  }

  /** posição da ameaça hostil mais próxima (unidades e criaturas), ou null */
  nearestThreat(p: THREE.Vector3, faction: string, r: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bd = r;
    for (const o of this.units()) {
      if (o.dead || o.kind === 'worker' || o.carrier || o.avatar.root.userData.hidden || !Diplomacy.hostile(o.faction, faction as never)) continue;
      const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = o.pos;
      }
    }
    for (const c of this.creatures()) {
      if (!c.alive || !Diplomacy.hostile(c.faction, faction as never) || (c as { calm?: boolean }).calm) continue;
      const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = c.pos;
      }
    }
    return best;
  }
  private awayFrom(p: THREE.Vector3, threat: THREE.Vector3) {
    const dx = p.x - threat.x, dz = p.z - threat.z;
    const l = Math.hypot(dx, dz) || 1;
    const x = p.x + (dx / l) * 36, z = p.z + (dz / l) * 36;
    const f = this.nav?.nearestFree(x, z, 10);
    return f ? new THREE.Vector3(f.x, 0, f.y) : new THREE.Vector3(x, 0, z);
  }

  /** inimigo mais próximo (qualquer tipo) de um ponto */
  threatNear(p: THREE.Vector3, faction: string, r: number): boolean {
    for (const o of this.units()) if (!o.dead && o.kind !== 'worker' && Diplomacy.hostile(o.faction, faction as never) && !o.carrier && !o.avatar.root.userData.hidden && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < r) return true;
    for (const c of this.creatures()) if (c.alive && !(c as { calm?: boolean }).calm && Diplomacy.hostile(c.faction, faction as never) && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < r) return true;
    return false;
  }

  update(dt: number) {
    this.engage.update(dt);
    // trabalhadores fogem para trás do castelo quando o inimigo se aproxima e retomam depois
    for (const u of this.units()) {
      if (u.kind !== 'worker' || u.dead) continue;
      const w = u as Worker;
      const threat = this.nearestThreat(w.pos, w.faction, 24);
      if (threat) {
        this.fleeTimer.set(w.id, 10);
        // o refúgio só serve se o perigo não estiver lá: senão, foge para longe do inimigo
        const refuge = this.refuges[w.faction] ?? this.refuge;
        const unsafe = (p: THREE.Vector3) => this.threatNear(p, w.faction, 26);
        if (!w.fleeing) w.flee(unsafe(refuge) ? this.awayFrom(w.pos, threat) : refuge);
        else if (w.fleeDest && unsafe(w.fleeDest)) w.flee(this.awayFrom(w.pos, threat), true);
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
