import * as THREE from 'three';
import { REALM_TIDE } from '../world/MapConfig';
import { REALM, polyProj } from '../world/FalconRealm';
import type { Game } from '../core/Game';
import type { Unit } from '../units/Unit';

/**
 * Maré do Reino do Falcão: dois estados (baixa e alta) com transição gradual. O nível move a água
 * (malha e reflexo), a profundidade da navegação (só as zonas afetadas são recalculadas) e o atalho
 * de pedras: ele só abre para quem anda com a maré baixa, e antes de fechar quem está nele sai.
 * A rota seca (passarelas e pontes) nunca fecha.
 */
export const TIDE = {
  low: REALM_TIDE.low,
  high: REALM_TIDE.high,
  /** tempo de jogo parado em cada estado (s) e duração da virada */
  hold: 360,
  turn: 90,
  /** atalho: aberto abaixo deste nível; aviso e evacuação a partir de `warn` */
  causewayOpen: -0.5,
  causewayWarn: -0.62,
};

type State = 'low' | 'rising' | 'high' | 'falling';

export class Tide {
  state: State = 'low';
  /** 0 = baixa, 1 = alta */
  k = 0;
  /** tempo restante no estado parado */
  holdT = TIDE.hold;
  level: number = TIDE.low;
  private applied = NaN;
  private retided = NaN;
  /** células do atalho na grade de navegação a pé */
  private causeway: number[] = [];
  causewayOpen = false;
  private warned = false;
  private evacT = 0;
  /** zonas da navegação recalculadas com a maré (braço secundário, atalho, bairro baixo) */
  private zones: [number, number, number, number][] = [];
  onTurn: ((to: 'high' | 'low') => void) | null = null;

  constructor(private g: Game) {
    const A = REALM.tidalArm, C = REALM.causeway, L = REALM.lowDistrict;
    const bb = (pts: readonly (readonly [number, number])[], pad: number): [number, number, number, number] => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of pts) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (z0 = Math.min(z0, z)), (z1 = Math.max(z1, z));
      return [x0 - pad, z0 - pad, x1 + pad, z1 + pad];
    };
    this.zones = [bb(A.pts, A.w), bb([C.a, C.b], 6), [L.x - L.r - 4, L.z - L.r - 4, L.x + L.r + 4, L.z + L.r + 4]];
    // células do atalho (planta da calçada de pedras) — bloqueadas pelo relevo baixo; abrem na baixa
    const nav = g.nav;
    for (let z = Math.floor(Math.min(C.a[1], C.b[1]) - C.hw - 1); z <= Math.ceil(Math.max(C.a[1], C.b[1]) + C.hw + 1); z++)
      for (let x = Math.floor(Math.min(C.a[0], C.b[0]) - 1); x <= Math.ceil(Math.max(C.a[0], C.b[0]) + 1); x++) {
        const p = polyProj([C.a, C.b], x + 0.5, z + 0.5);
        if (p.d > C.hw * 0.85) continue;
        const k = nav.idx(x + 0.5, z + 0.5);
        if (k >= 0) this.causeway.push(k);
      }
  }

  /** força a virada (painel de testes): começa já a subir/descer */
  turnTo(to: 'high' | 'low') {
    if (to === 'high' && (this.state === 'high' || this.state === 'rising')) return;
    if (to === 'low' && (this.state === 'low' || this.state === 'falling')) return;
    this.state = to === 'high' ? 'rising' : 'falling';
    this.onTurn?.(to);
  }
  /** salta direto ao estado (testes e carregamento) */
  setNow(to: 'high' | 'low') {
    this.state = to;
    this.k = to === 'high' ? 1 : 0;
    this.holdT = TIDE.hold;
    this.apply(true);
  }

  update(dt: number) {
    switch (this.state) {
      case 'low':
      case 'high':
        if ((this.holdT -= dt) <= 0) this.turnTo(this.state === 'low' ? 'high' : 'low');
        break;
      case 'rising':
        this.k = Math.min(1, this.k + dt / TIDE.turn);
        if (this.k >= 1) (this.state = 'high'), (this.holdT = TIDE.hold);
        break;
      case 'falling':
        this.k = Math.max(0, this.k - dt / TIDE.turn);
        if (this.k <= 0) (this.state = 'low'), (this.holdT = TIDE.hold);
        break;
    }
    this.apply(false, dt);
  }

  private apply(force: boolean, dt = 0) {
    const e = this.k * this.k * (3 - 2 * this.k);
    this.level = TIDE.low + (TIDE.high - TIDE.low) * e;
    const g = this.g;
    if (force || Math.abs(this.level - this.applied) > 0.004) {
      this.applied = this.level;
      g.world.tideLevel = this.level;
      g.naval.nav.level = this.level;
      g.water.setTide(this.level);
    }
    // navegação: zonas rasas recalculadas a cada 10 cm de maré
    if (force || Math.abs(this.level - this.retided) > 0.1) {
      this.retided = this.level;
      for (const [x0, z0, x1, z1] of this.zones) g.naval.nav.retide(x0, z0, x1, z1, this.level);
    }
    this.gateCauseway(force, dt);
  }

  /** atalho de pedras: abre na baixa; na subida avisa, esvazia e só então fecha */
  private gateCauseway(force: boolean, dt: number) {
    const g = this.g, nav = g.nav;
    const want = this.level <= TIDE.causewayOpen;
    if (want && !this.causewayOpen) {
      nav.cells(this.causeway, -1);
      this.causewayOpen = true;
      this.warned = false;
      if (!force) g.kc.toasts.say('Maré baixa: o atalho de pedras da aldeia apareceu', 'map');
      return;
    }
    if (!this.causewayOpen) return;
    if (this.level > TIDE.causewayWarn && !this.warned) {
      this.warned = true;
      this.evacT = 0;
      if (!force) g.kc.toasts.say('A maré está subindo: o atalho de pedras vai fechar', 'map', true);
    }
    if (!want) {
      // quem está sobre o atalho sai pela cabeceira mais perto antes de a água cobrir
      const on = this.onCauseway();
      this.evacT += dt;
      if (on.length && !force && this.evacT < 25) {
        for (const u of on) if (!u.moving && !u.transfer) this.evacuate(u);
        return;
      }
      for (const u of on) this.evacuate(u, true);
      nav.cells(this.causeway, 1);
      this.causewayOpen = false;
    }
  }
  private onCauseway(): Unit[] {
    const C = REALM.causeway, out: Unit[] = [];
    for (const u of this.g.units.units) {
      if (u.dead || u.carrier) continue;
      const p = polyProj([C.a, C.b], u.pos.x, u.pos.z);
      if (p.d < C.hw + 1.5 && p.s > -1 && p.s < p.len + 1) out.push(u);
    }
    return out;
  }
  private evacuate(u: Unit, now = false) {
    const C = REALM.causeway;
    const da = Math.hypot(u.pos.x - C.a[0], u.pos.z - C.a[1]), db = Math.hypot(u.pos.x - C.b[0], u.pos.z - C.b[1]);
    const [ex, ez] = da < db ? C.a : C.b;
    const dir = new THREE.Vector2(ex - (C.a[0] + C.b[0]) / 2, ez - (C.a[1] + C.b[1]) / 2).normalize();
    const f = this.g.nav.nearestFree(ex + dir.x * 4, ez + dir.y * 4, 10);
    if (!f) return;
    if (now) u.place(f.x, f.y, u.yaw);
    else u.moveTo(f.x, f.y);
  }

  serialize() {
    return { s: this.state, k: Math.round(this.k * 1000) / 1000, t: Math.round(this.holdT) };
  }
  load(d: ReturnType<Tide['serialize']> | undefined) {
    if (!d) return;
    this.state = d.s;
    this.k = d.k;
    this.holdT = d.t;
    this.apply(true);
  }
}
