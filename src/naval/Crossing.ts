import * as THREE from 'three';
import type { NavalWorld } from './NavalWorld';
import type { Ship } from './Ship';
import { ShipAI } from './NavalAI';
import { LandingOp } from './Transport';
import type { UnitManager } from '../units/UnitManager';
import type { Soldier, SoldierKind } from '../units/Soldier';
import { CHAPADA } from '../world/MapConfig';
import { SHIP_SPECS } from './ShipTypes';

/**
 * Teste da travessia do rio até a Chapada (só testes: `__game.crossing.start()`): uma caravela do
 * reino sai de junto do Porto com tropas a bordo, navega até a praia de desembarque na margem norte
 * e desembarca pela prancha (mesmo `LandingOp` da etapa 3); as tropas formam e marcham para o
 * interior do cerrado. `status()` resume a operação para o Playwright.
 */
export class CrossingTest {
  ship: Ship | null = null;
  op: LandingOp | null = null;
  troops: Soldier[] = [];
  private ai: ShipAI | null = null;
  private marched = false;
  marchOk: boolean[] = [];
  t = 0;

  constructor(private h: { naval: NavalWorld; units: UnitManager; portPos: THREE.Vector3 }) {}

  start(kinds: SoldierKind[] = ['swordsman', 'swordsman', 'spearman', 'spearman', 'swordsman', 'spearman']) {
    const { naval, units } = this.h;
    const p0 = this.h.portPos;
    // água livre perto do Porto
    const start = naval.nav.nearestOk(p0.x + 26, p0.z - 22, SHIP_SPECS.caravel) ?? new THREE.Vector2(p0.x + 26, p0.z - 22);
    const s = (this.ship = naval.spawn('caravel', 'kingdom', start.x, start.y, Math.PI * 0.5, 'Travessia'));
    s.ai = this.ai = new ShipAI(s, naval);
    s.root.updateMatrixWorld(true);
    const slots = s.model.slots.map((sl, i) => ({ sl, i })).filter((o) => o.sl.kind === 'troop');
    kinds.forEach((k, i) => {
      const slot = slots[i % slots.length];
      const u = units.spawnSoldier(k, s.x, s.z, `Travessia ${i + 1}`, 'kingdom');
      u.carrier = { obj: s.root, local: slot.sl.pos.clone(), yaw: slot.sl.yaw };
      s.aboard.push({ unit: u, slot: slot.i });
      this.troops.push(u);
    });
    // praia de desembarque: a margem mais próxima do interior da Chapada
    const target = new THREE.Vector3(CHAPADA.landing.x, 0, CHAPADA.landing.z - 26);
    const site = naval.nav.landingSite(target, s.spec, []);
    if (!site) throw new Error('travessia: sem ponto de desembarque na margem norte');
    s.ai.order = { kind: 'land' };
    this.op = new LandingOp(s, site, naval, naval.mats.wood, () => {});
    return { from: [start.x, start.y], anchor: [site.anchor.x, site.anchor.y], beach: [site.beach.x, site.beach.y] };
  }

  update(dt: number) {
    if (!this.op) return;
    this.t += dt;
    this.ai?.update(dt);
    this.op.update(dt);
    // depois de todos em terra: marcha em coluna para o interior (campo aberto do cerrado)
    if (!this.marched && this.op.phase === 'concluído' && this.troops.every((u) => !u.carrier && !u.transfer)) {
      this.marched = true;
      this.marchOk = this.troops.map((u, i) => u.moveTo(CHAPADA.landing.x - 10 + (i % 3) * 2.2, CHAPADA.landing.z - 70 - Math.floor(i / 3) * 2.2));
    }
  }

  status() {
    return {
      t: Math.round(this.t),
      phase: this.op?.phase ?? 'parado',
      ship: this.ship ? [Math.round(this.ship.x), Math.round(this.ship.z)] : null,
      aboard: this.ship?.aboard.length ?? 0,
      marchOk: this.marchOk,
      landed: this.troops.filter((u) => !u.carrier && !u.transfer).length,
      troops: this.troops.map((u) => [Math.round(u.pos.x), Math.round(u.pos.z), u.avatar.dormant ? 1 : 0]),
    };
  }
}
