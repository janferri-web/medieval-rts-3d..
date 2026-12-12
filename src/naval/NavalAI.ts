import * as THREE from 'three';
import type { Ship } from './Ship';
import type { NavalWorld } from './NavalWorld';
import type { Target } from '../combat/Targets';
import { Diplomacy } from '../combat/Factions';
import type { FactionId } from '../combat/Targets';

const _p = new THREE.Vector3();

export type NavalOrder =
  | { kind: 'hold' }
  | { kind: 'move'; x: number; z: number; heading?: number }
  | { kind: 'engage' }
  | { kind: 'bombard'; target: () => Target | null; spot?: THREE.Vector2 }
  | { kind: 'land' }
  | { kind: 'retreat'; x: number; z: number };

/**
 * IA de um navio: ordens de alto nível (formação, engajamento, bombardeio, desembarque, retirada)
 * traduzidas em rotas no NavalNav e no posicionamento de costado para as baterias.
 * O fogo é sempre oportunista: qualquer inimigo dentro do alcance e do arco de tiro é alvejado.
 */
export class ShipAI {
  order: NavalOrder = { kind: 'hold' };
  /** postos de tiro já descartados por falta de rota */
  private noSpot: THREE.Vector2[] = [];
  private repath = 0;
  private aimTimer = Math.random() * 1.5;
  /** alvo naval atual */
  enemy: Ship | null = null;
  /** alvos terrestres permitidos para fogo oportunista (fase de bombardeio/apoio) */
  landFire: (() => Target[]) | null = null;
  retreatAt = 0.25;
  /** navios do jogador: segundos sem atacar sozinho depois de uma ordem de navegar/parar */
  manual = 0;
  home: THREE.Vector2;

  constructor(readonly ship: Ship, private naval: NavalWorld) {
    this.home = new THREE.Vector2(ship.x, ship.z);
  }

  get label() {
    const o = this.order.kind;
    return { hold: 'Em espera', move: 'Navegando em formação', engage: 'Combate naval', bombard: 'Bombardeando', land: 'Desembarque', retreat: 'Retirada (avariado)' }[o];
  }

  update(dt: number) {
    const s = this.ship;
    if (!s.alive) return;
    this.repath -= dt;
    // retirada quando criticamente avariado (exceto quem está desembarcando tropas)
    if (s.hpFrac < this.retreatAt && this.order.kind !== 'retreat' && this.order.kind !== 'land') {
      this.order = { kind: 'retreat', x: this.home.x, z: this.home.y };
      this.repath = 0;
    }
    const o = this.order;
    switch (o.kind) {
      case 'move':
        if (this.repath <= 0 && !s.navigating && Math.hypot(o.x - s.x, o.z - s.z) > 10) {
          this.repath = 3;
          s.goTo(o.x, o.z, undefined, 8);
        } else if (!s.navigating && o.heading !== undefined) {
          s.holdHeading = o.heading;
          s.holdThrottle = 0;
        }
        break;
      case 'retreat':
        if (this.repath <= 0 && !s.navigating && Math.hypot(o.x - s.x, o.z - s.z) > 12) {
          this.repath = 4;
          s.goTo(o.x, o.z, undefined, 10);
        }
        break;
      case 'engage':
        this.engage();
        break;
      case 'bombard':
        this.bombard(o);
        break;
      default:
        break;
    }
    this.aimTimer -= dt;
    if (this.aimTimer <= 0) {
      this.aimTimer = 0.4 + Math.random() * 0.4;
      this.opportunisticFire();
    }
  }

  private nearestEnemy(maxD: number) {
    let best: Ship | null = null;
    let bd = maxD;
    for (const e of this.naval.ships) {
      // navio que arriou a bandeira não é mais alvo
      if (!e.alive || e.struck || !Diplomacy.hostile(e.faction as FactionId, this.ship.faction as FactionId)) continue;
      const d = Math.hypot(e.x - this.ship.x, e.z - this.ship.z);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /** combate naval: escolhe alvo, busca posição de través a ~60% do alcance e mantém o costado. */
  private engage() {
    const s = this.ship;
    if (!this.enemy || !this.enemy.alive || this.repath < -12) {
      this.enemy = this.nearestEnemy(600);
      this.repath = 0;
    }
    const e = this.enemy;
    if (!e) return;
    const d = Math.hypot(e.x - s.x, e.z - s.z);
    const want = s.spec.range * 0.6;
    if (d < s.spec.range * 0.85 && d > s.spec.length * 0.9) {
      // dentro do alcance: deixa de seguir rota e gira para apresentar o costado
      if (s.navigating) s.stopNav();
      const toE = Math.atan2(e.x - s.x, e.z - s.z);
      const b = s.bearingTo(e.x, e.z);
      const side = b > 0 ? 1 : -1;
      s.holdHeading = toE - (side * Math.PI) / 2;
      // mantém seguimento para conseguir manobrar; afasta-se/aproxima-se suavemente
      s.holdThrottle = d < want * 0.7 ? 0.55 : 0.35;
      return;
    }
    if (this.repath <= 0) {
      this.repath = 3 + Math.random();
      // ponto de través do inimigo, do lado mais próximo de nós
      const toS = Math.atan2(s.x - e.x, s.z - e.z);
      for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
        const a = toS + off;
        const x = e.x + Math.sin(a) * want, z = e.z + Math.cos(a) * want;
        if (this.naval.nav.okAt(x, z, s.spec, 0.8)) {
          s.goTo(x, z, undefined, 10);
          break;
        }
      }
      if (!s.navigating) s.goTo(e.x, e.z, undefined, want);
    }
  }

  /** bombardeio: posição na água dentro do alcance do alvo em terra, costado voltado para a costa. */
  private bombard(o: Extract<NavalOrder, { kind: 'bombard' }>) {
    const s = this.ship;
    const t = o.target();
    if (!t) {
      // alvo destruído: para e volta a guardar a posição
      s.stopNav();
      this.order = { kind: 'hold' };
      return;
    }
    const tp = t.aimPoint(_p);
    if (!o.spot) {
      o.spot = this.findFiringSpot(tp) ?? undefined;
      // posto sem rota (outro lado de uma corrente, barra de areia): descarta e procura outro
      if (o.spot && !s.goTo(o.spot.x, o.spot.y, undefined, 6) && Math.hypot(o.spot.x - s.x, o.spot.y - s.z) > 10) {
        if (this.noSpot.length > 24) this.noSpot.shift();
        this.noSpot.push(o.spot);
        o.spot = undefined;
        return;
      }
    }
    const d = Math.hypot(tp.x - s.x, tp.z - s.z);
    if (o.spot && !s.navigating && d < s.spec.range * 0.98) {
      const b = s.bearingTo(tp.x, tp.z);
      const side = b > 0 ? 1 : -1;
      s.holdHeading = Math.atan2(tp.x - s.x, tp.z - s.z) - (side * Math.PI) / 2;
      s.holdThrottle = 0.06;
    } else if (o.spot && !s.navigating && this.repath <= 0) {
      this.repath = 5;
      s.goTo(o.spot.x, o.spot.y, undefined, 6);
    }
  }

  findFiringSpot(tp: THREE.Vector3): THREE.Vector2 | null {
    const s = this.ship;
    let best: THREE.Vector2 | null = null;
    let bd = 1e9;
    const others = this.naval.ships.filter((o) => o !== s && o.alive);
    for (let a = 0; a < 48; a++) {
      const ang = (a / 48) * Math.PI * 2;
      for (const f of [0.55, 0.68, 0.8]) {
        const r = s.spec.range * f;
        const x = tp.x + Math.sin(ang) * r, z = tp.z + Math.cos(ang) * r;
        if (!this.naval.nav.okAt(x, z, s.spec, 1.2)) continue;
        if (this.noSpot.some((b) => Math.hypot(b.x - x, b.y - z) < 26)) continue;
        // evita posições ocupadas por outros navios
        let crowd = 0;
        for (const o of others) {
          const ai = o.ai;
          const spot = ai && ai.order.kind === 'bombard' ? ai.order.spot : null;
          const ox = spot ? spot.x : o.x, oz = spot ? spot.y : o.z;
          const dd = Math.hypot(ox - x, oz - z);
          if (dd < (o.spec.length + s.spec.length) * 0.75) crowd += 1000;
        }
        const cost = Math.hypot(x - s.x, z - s.z) + crowd + f * 20;
        if (cost < bd) {
          bd = cost;
          best = new THREE.Vector2(x, z);
        }
      }
    }
    return bd < 1000 ? best : null;
  }

  /** dispara contra qualquer alvo válido em alcance: navios primeiro, depois terra (se permitido). */
  private opportunisticFire() {
    const s = this.ship;
    if (s.state !== 'ok' || s.struck) return;
    const salvo = s.spec.cls !== 'caravel' || Math.random() < 0.5;
    // navios inimigos
    let best: Ship | null = null;
    let bd = s.spec.range;
    for (const e of this.naval.ships) {
      if (!e.alive || e.struck || !Diplomacy.hostile(e.faction as FactionId, s.faction as FactionId)) continue;
      const d = Math.hypot(e.x - s.x, e.z - s.z);
      if (d < bd && (s.canBear(1, e.x, e.z) || s.canBear(-1, e.x, e.z))) {
        bd = d;
        best = e;
      }
    }
    if (best) {
      // mira com antecipação do movimento do alvo
      const tt = bd / 58;
      _p.set(best.x + Math.sin(best.heading) * best.speed * tt, 1.2, best.z + Math.cos(best.heading) * best.speed * tt);
      s.fireAt(_p, salvo);
      return;
    }
    if (!this.landFire) return;
    const o = this.order;
    const prio = o.kind === 'bombard' ? o.target() : null;
    const cands = prio && prio.alive ? [prio, ...this.landFire()] : this.landFire();
    for (const t of cands) {
      if (!t.alive) continue;
      t.aimPoint(_p);
      const d = Math.hypot(_p.x - s.x, _p.z - s.z);
      if (d > s.spec.range || !(s.canBear(1, _p.x, _p.z) || s.canBear(-1, _p.x, _p.z))) continue;
      // espalha os tiros pela área do alvo
      const spread = t.targetKind === 'building' ? t.radius * 0.6 : 2;
      _p.x += (Math.random() - 0.5) * spread;
      _p.z += (Math.random() - 0.5) * spread;
      if (s.fireAt(_p, salvo) > 0) return;
    }
  }
}
