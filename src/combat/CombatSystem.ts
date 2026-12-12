import * as THREE from 'three';
import type { Unit } from '../units/Unit';
import type { Target } from './Targets';
import type { NavalWorld } from '../naval/NavalWorld';
import type { Sfx } from '../fx/Sfx';
import type { Worker } from '../units/Worker';
import { Diplomacy } from './Factions';
import { Engagement } from './Engagement';
import { preference } from '../config/counters';
import { RIVAL_FACTIONS } from './Factions';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';

const _v = new THREE.Vector3();

/**
 * Consultas de combate compartilhadas: inimigos próximos (unidades, navios, edifícios),
 * fuga dos trabalhadores e contagem de forças.
 */
export class CombatSystem {
  /** edifícios atacáveis em terra (todos os reinos) */
  buildingList: () => Target[] = () => [];
  get buildings() {
    return this.buildingList();
  }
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
  /** partida de Reinos Rivais: as tropas do jogador também atacam edifícios inimigos ao alcance */
  rivalsOn = false;
  /** máquinas de cerco (catapultas): alvos de qualquer soldado inimigo ao alcance */
  engineList: () => (Target & { pos: THREE.Vector3; busy?: boolean })[] = () => [];
  /** criaturas fora do UnitManager (lobos): alvos e ameaças */
  creatures: () => (Target & { pos: THREE.Vector3 })[] = () => [];

  constructor(
    private units: () => Unit[],
    readonly naval: NavalWorld,
    readonly sfx: Sfx,
  ) {}

  /** unidades hostis a cada facção, montadas uma vez por passo (centenas de soldados procurando alvo) */
  private enemyCache = new Map<string, { stamp: number; list: Unit[] }>();
  private stamp = 0;
  private enemiesOf(faction: string): Unit[] {
    let c = this.enemyCache.get(faction);
    if (!c) this.enemyCache.set(faction, (c = { stamp: -1, list: [] }));
    if (c.stamp !== this.stamp) {
      c.stamp = this.stamp;
      c.list.length = 0;
      for (const o of this.units()) if (!o.dead && Diplomacy.hostile(o.faction, faction as never)) c.list.push(o);
    }
    return c.list;
  }
  nearestEnemy(u: Unit, maxDist: number): Target | null {
    let best: Target | null = null;
    // distância "percebida" (com a preferência de classe); o alcance real é sempre `maxDist`
    let bd = 1e9;
    for (const o of this.enemiesOf(u.faction)) {
      if (o.dead || o.avatar.root.userData.hidden) continue;
      // a tribo deixa partir quem bate em retirada
      if (u.faction === 'barbarians' && (o as unknown as { retreatT?: number }).retreatT! > 0) continue;
      // trabalhadores da tribo e do reino não são alvos automáticos (só por ordem direta)
      // invasores que poupam a aldeia (Coroa Cativa: `noRaze`) só caçam soldados
      // reinos rivais (Reinos Rivais): em guerra, os trabalhadores do outro reino também são alvo (por último)
      const war = RIVAL_FACTIONS.has(o.faction) || RIVAL_FACTIONS.has(u.faction);
      if (o.kind === 'worker' && ((u as unknown as { noRaze?: boolean }).noRaze || (u.faction !== 'invaders' && u.faction !== 'wild' && !war && !(u.faction === 'barbarians' && this.raidTarget?.(u, o))))) continue;
      let d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z);
      if (d > maxDist) continue;
      // preferência: quem a unidade derrota parece "mais perto"; quem a derrota, mais longe (havendo escolha)
      if (u.kind !== 'worker') d /= o.kind === 'worker' ? 0.55 : Math.min(1.6, Math.max(0.7, preference(u, o)));
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    for (const c of this.creatures()) {
      if (!c.alive || !Diplomacy.hostile(c.faction, u.faction) || (c as { calm?: boolean }).calm) continue;
      const d = Math.hypot(c.pos.x - u.pos.x, c.pos.z - u.pos.z);
      if (d < bd && d < maxDist) {
        bd = d;
        best = c;
      }
    }
    if (!best && u.faction === 'invaders' && !u.carrier && !(u as unknown as { noRaze?: boolean }).noRaze)
      for (const b of this.buildings) {
        if (!b.alive) continue;
        const p = b.aimPoint(_v);
        const d = Math.hypot(p.x - u.pos.x, p.z - u.pos.z) - b.radius;
        if (d < Math.min(maxDist, 8)) best = b;
      }
    // reinos em guerra (Reinos Rivais): sem tropas inimigas por perto, a infantaria ataca os edifícios
    // inimigos ao alcance (a cavalaria não derruba paredes; o cerco tem a própria mira)
    if (!best && !u.carrier && u.kind !== 'worker') {
      let bc = maxDist;
      for (const c of this.engineList()) {
        if (!c.alive || c.busy || !Diplomacy.hostile(c.faction, u.faction)) continue;
        const d = Math.hypot(c.pos.x - u.pos.x, c.pos.z - u.pos.z);
        if (d < bc) {
          bc = d;
          best = c;
        }
      }
    }
    if (!best && !u.carrier && (u as unknown as { mounted?: boolean }).mounted !== true && u.kind !== 'worker' && (RIVAL_FACTIONS.has(u.faction) || this.rivalsOn)) {
      let bb = maxDist + 6;
      for (const t of this.buildings) {
        const b = t as Target & { edgeDist?: (x: number, z: number) => number; state?: string };
        if (!b.alive || !b.edgeDist || b.state === 'ruin' || !Diplomacy.hostile(b.faction, u.faction)) continue;
        const d = b.edgeDist(u.pos.x, u.pos.z);
        if (d < bb) {
          bb = d;
          best = b;
        }
      }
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
    for (const q of this.hostiles(faction)) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }
  /**
   * posições das ameaças hostis a uma facção (unidades armadas e criaturas não calmas). Durante o
   * `update` a lista é montada uma vez por facção (antes: cada trabalhador varria todas as unidades).
   */
  private tcache: Map<string, THREE.Vector3[]> | null = null;
  private hostiles(faction: string): THREE.Vector3[] {
    const hit = this.tcache?.get(faction);
    if (hit) return hit;
    const out: THREE.Vector3[] = [];
    for (const o of this.units()) {
      if (o.dead || o.kind === 'worker' || o.carrier || o.avatar.root.userData.hidden || !Diplomacy.hostile(o.faction, faction as never)) continue;
      // guarnição instalada que não está lutando (ocupação da Coroa Cativa): os trabalhadores seguem no serviço
      const so = o as unknown as { settled?: boolean; target?: unknown };
      if (so.settled && !so.target) continue;
      out.push(o.pos);
    }
    for (const c of this.creatures()) if (c.alive && !(c as { calm?: boolean }).calm && Diplomacy.hostile(c.faction, faction as never)) out.push(c.pos);
    this.tcache?.set(faction, out);
    return out;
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
    for (const q of this.hostiles(faction)) if (Math.hypot(q.x - p.x, q.z - p.z) < r) return true;
    return false;
  }

  update(dt: number) {
    this.stamp++;
    this.engage.update(dt);
    // trabalhadores fogem para trás do castelo quando o inimigo se aproxima e retomam depois
    this.tcache = new Map();
    try {
      for (const u of this.units()) {
        if (u.kind !== 'worker' || u.dead || (u as unknown as { noFlee?: boolean }).noFlee) continue;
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
    } finally {
      this.tcache = null;
    }
  }

  count(faction: string) {
    let land = 0;
    for (const u of this.units()) if (!u.dead && u.faction === faction && u.kind !== 'worker') land++;
    return land;
  }
}
