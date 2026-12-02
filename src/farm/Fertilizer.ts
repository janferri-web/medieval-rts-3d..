import * as THREE from 'three';
import type { Worker } from '../units/Worker';
import type { FarmSystem } from './FarmSystem';
import type { Field, Plant } from './Field';
import type { Store } from '../buildings/Store';
import type { Economy } from '../game/Economy';
import type { Particles } from '../fx/Particles';
import { BALANCE } from '../config/balance';
import { patchMaterial } from '../render/Materials';
import { lumpGeometry } from '../units/Equipment';

let DUNG: THREE.MeshStandardMaterial | null = null;

/**
 * Adubação orgânica (botão Adubar do menu da lavoura): um trabalhador vai ao monte de esterco do
 * armazém, enche o cesto com a pá, leva-o à lavoura e espalha o esterco em vários pontos do campo
 * (cesto pousado ao lado, pá tirando do cesto e lançando em leque). A fertilidade sobe aos poucos,
 * a cada ponto adubado, até o bônus da aplicação; o esterco fica visível no solo até ser incorporado.
 */
export class FertilizeRole {
  label = 'Indo buscar esterco';
  private busy = false;
  private wait = 0;
  private basket: THREE.Object3D | null = null;
  private mound: THREE.Mesh | null = null;
  private onGround = false;
  private load = 0;
  private spots: { x: number; z: number }[] = [];
  private spot = 0;
  private tosses = 0;
  private phase: 'fetch' | 'scoop' | 'carry' | 'spread' | 'done' = 'fetch';
  private paid = false;
  private leaving = false;
  /** bônus total desta aplicação, distribuído pelos pontos */
  private boost = 0;

  constructor(
    readonly u: Worker,
    readonly field: Field,
    private sys: FarmSystem,
    private store: Store,
    private economy: Economy,
    private fx: Particles,
    private scene: THREE.Object3D,
    private onDone?: (f: Field) => void,
  ) {
    field.manurePending = true;
    u.avatar.equip('main', null, 'rightFist');
    u.avatar.equip('back', 'shovel', 'back');
    u.avatar.equip('carry', null, 'basket');
    this.spots = this.pickSpots(BALANCE.farm.manure.spots[field.level] ?? 8);
    this.wait = 0.1;
  }

  /** pontos de adubação espalhados pelo campo (amostragem do mais afastado) */
  private pickSpots(n: number) {
    const ps = this.field.plants;
    if (!ps.length) return [{ x: this.field.cx, z: this.field.cz }];
    const out: Plant[] = [ps[Math.floor(ps.length / 2)]];
    while (out.length < n) {
      let best: Plant | null = null, bd = -1;
      for (let i = 0; i < ps.length; i += 7) {
        const p = ps[i];
        let d = 1e9;
        for (const o of out) d = Math.min(d, Math.hypot(p.x - o.x, p.z - o.z));
        if (d > bd) {
          bd = d;
          best = p;
        }
      }
      if (!best || bd < 2) break;
      out.push(best);
    }
    // ordem de percurso: vizinho mais próximo a partir do primeiro
    const ord: { x: number; z: number }[] = [];
    const rest = out.slice();
    let cur = rest.splice(0, 1)[0];
    ord.push(cur);
    while (rest.length) {
      let bi = 0, bd = 1e9;
      rest.forEach((p, i) => {
        const d = Math.hypot(p.x - cur.x, p.z - cur.z);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      });
      cur = rest.splice(bi, 1)[0];
      ord.push(cur);
    }
    return ord;
  }

  dispose() {
    this.field.manurePending = false;
    if (this.onGround && this.basket) this.basket.removeFromParent();
    this.u.avatar.equip('main', null, 'rightFist');
    this.u.avatar.equip('back', null, 'back');
    this.u.avatar.equip('carry', null, 'basket');
  }

  /** recolher: o esterco que sobrou volta ao monte do armazém */
  recall() {
    this.leaving = true;
    this.u.action = null;
    this.busy = false;
    this.wait = 0;
  }

  private walk(x: number, z: number, then: () => void) {
    this.u.action = null;
    this.u.anchored = false;
    const carrying = !!this.basket && !this.onGround;
    const c = carrying ? 'carryBasket' : 'walk';
    this.u.moveClip = c;
    this.u.idleClip = carrying ? 'idleBasket' : 'idle';
    this.busy = this.u.moveTo(x, z, then, { clip: c, speed: carrying ? BALANCE.carrySpeed : BALANCE.walkSpeed });
    if (!this.busy) this.wait = 1.5;
  }
  private act(clip: string, then?: () => void) {
    this.busy = true;
    this.u.anchored = true;
    this.u.playAction(clip, then, 0.25, BALANCE.workSpeed);
  }
  private ensureBasket() {
    if (this.basket) return;
    const b = this.u.avatar.equip('carry', 'basket', 'basket')!;
    DUNG ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 1 }), {}) as THREE.MeshStandardMaterial;
    const m = new THREE.Mesh(lumpGeometry(19).scale(3.6, 1.6, 3.6), DUNG);
    m.visible = false;
    b.add(m);
    this.basket = b;
    this.mound = m;
  }
  private fill() {
    if (!this.mound) return;
    const f = Math.min(1, this.load / BALANCE.farm.manure.cost);
    this.mound.visible = f > 0.02;
    this.mound.position.y = -0.22 + 0.2 * f;
    this.mound.scale.set(0.7 + 0.3 * f, 0.6 + 0.6 * f, 0.7 + 0.3 * f);
  }
  private putDown() {
    const c = this.basket!;
    this.u.avatar.root.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    c.getWorldPosition(wp);
    c.removeFromParent();
    this.u.avatar.equip('carry', null, 'basket');
    c.position.set(wp.x, this.sys.world.heightAt(wp.x, wp.z) + 0.25, wp.z);
    c.rotation.set(0, this.u.yaw, 0);
    this.scene.add(c);
    this.onGround = true;
  }
  private pickUp() {
    const c = this.basket!;
    c.removeFromParent();
    c.position.set(0, 0, 0);
    c.rotation.set(0, 0, 0);
    this.u.avatar.attachObject('carry', c, 'basket');
    this.onGround = false;
  }
  private shovel(on: boolean) {
    this.u.avatar.equip('back', on ? null : 'shovel', 'back');
    this.u.avatar.equip('main', on ? 'shovel' : null, on ? 'twoHandLtoR' : 'rightFist');
  }

  private next() {
    this.busy = false;
    this.u.action = null;
    const M = BALANCE.farm.manure;
    // cesto no chão: recolhe antes de seguir
    if (this.onGround && this.basket && this.phase !== 'scoop' && this.phase !== 'spread') {
      const p = this.basket.position;
      this.shovel(false);
      return this.walk(p.x - Math.sin(this.u.yaw) * 0.45, p.z - Math.cos(this.u.yaw) * 0.45, () =>
        this.u.faceTo(Math.atan2(p.x - this.u.pos.x, p.z - this.u.pos.z), () => this.act('pickup', () => this.next())),
      );
    }
    if (this.leaving) {
      if (this.load > 0.1) return this.returnManure();
      return this.u.goHome();
    }
    if (this.phase === 'fetch') {
      // reserva o esterco no armazém (sai do monte na primeira pazada)
      if (!this.economy.canAfford({ manure: M.cost })) {
        this.label = 'Sem esterco no armazém';
        this.field.manurePending = false;
        return this.u.goHome();
      }
      const dp = this.store.dropFor('manure');
      this.label = 'Buscando esterco no Salão Real';
      this.ensureBasket();
      return this.walk(dp.stand.x, dp.stand.z, () =>
        this.u.faceTo(dp.facing, () => {
          this.phase = 'scoop';
          this.act('deposit', () => {
            this.shovel(true);
            this.act('scoopManure');
          });
        }),
      );
    }
    if (this.phase === 'carry') {
      if (this.spot >= this.spots.length || this.load <= 0.05) return this.finish();
      const s = this.spots[this.spot];
      this.label = 'Levando esterco à lavoura';
      // de frente para o ponto, com o cesto pousado à esquerda
      const a = Math.atan2(s.x - this.u.pos.x, s.z - this.u.pos.z);
      return this.walk(s.x - Math.sin(a) * 1.4, s.z - Math.cos(a) * 1.4, () =>
        this.u.faceTo(a, () => {
          this.phase = 'spread';
          this.label = 'Adubando a terra';
          this.act('deposit', () => {
            this.shovel(true);
            this.tosses = 0;
            this.act('spreadManure');
          });
        }),
      );
    }
    if (this.phase === 'done') return this.finish();
    this.wait = 0.5;
  }

  private returnManure() {
    const dp = this.store.dropFor('manure');
    this.label = 'Devolvendo o esterco';
    this.shovel(false);
    this.walk(dp.stand.x, dp.stand.z, () => this.u.faceTo(dp.facing, () => this.act('deposit', () => this.u.goHome())));
  }

  private finish() {
    this.field.manurePending = false;
    this.field.manured++;
    this.onDone?.(this.field);
    this.shovel(false);
    if (this.basket && !this.onGround) this.u.avatar.equip('carry', null, 'basket');
    this.basket = null;
    this.u.goHome();
  }

  onEvent(name: string, clip: string) {
    const M = BALANCE.farm.manure;
    if (clip === 'deposit' && name === 'release') {
      if (this.leaving && this.load > 0 && !this.onGround) {
        this.store.addStock('manure', this.load);
        this.economy.stock.manure += this.load;
        this.economy.changed();
        this.load = 0;
        this.fill();
        return;
      }
      if (this.basket && !this.onGround) this.putDown();
      return;
    }
    if (clip === 'pickup' && name === 'grab' && this.basket && this.onGround) {
      this.pickUp();
      return;
    }
    if (clip === 'scoopManure' && this.phase === 'scoop') {
      const dp = this.store.dropFor('manure');
      if (name === 'scoop') {
        if (!this.paid) {
          if (!this.economy.spend({ manure: M.cost })) {
            this.leaving = true;
            this.u.action = null;
            this.busy = false;
            return;
          }
          this.paid = true;
          // fertilidade máxima desta aplicação: até +15 p.p. sem passar de 100%
          const f = this.field;
          this.boost = Math.max(0, Math.min(M.boost, M.maxBoost - f.fertBoost, 1 - f.baseFertility - f.fertBoost));
        }
        this.store.removeStock?.('manure', M.cost / 3);
        this.fx.burst('clay', dp.pile.clone().setY(dp.pile.y + 0.2), new THREE.Vector3(0, 1, 0), 3, 0.6, 0.5);
      } else if (name === 'dump') {
        this.load = Math.min(M.cost, this.load + M.cost / 3);
        this.fill();
        if (this.load >= M.cost - 0.01) {
          this.u.action = null;
          this.shovel(false);
          this.act('pickup', () => {
            this.phase = 'carry';
            this.busy = false;
            this.wait = 0.1;
          });
        }
      }
      return;
    }
    if (clip === 'spreadManure' && this.phase === 'spread') {
      if (name === 'toss') {
        const f = this.field;
        const fwd = new THREE.Vector2(Math.sin(this.u.yaw), Math.cos(this.u.yaw));
        const side = new THREE.Vector2(-fwd.y, fwd.x);
        const k = (this.tosses % 3) - 1;
        const x = this.u.pos.x + fwd.x * 2.0 - side.x * k * 1.1, z = this.u.pos.z + fwd.y * 2.0 - side.y * k * 1.1;
        this.sys.scatterManure(x, z, 9, 1.4);
        this.fx.burst('clay', new THREE.Vector3(x, this.u.pos.y + 1.0, z), new THREE.Vector3(fwd.x, -0.3, fwd.y), 6, 1.6, 0.5);
        const per = M.cost / this.spots.length / 3;
        this.load = Math.max(0, this.load - per);
        f.fertBoost = Math.min(M.maxBoost, f.fertBoost + this.boost / this.spots.length / 3);
        this.fill();
        if (++this.tosses >= 3) {
          this.u.action = null;
          this.shovel(false);
          this.spot++;
          this.act('pickup', () => {
            this.phase = this.spot >= this.spots.length ? 'done' : 'carry';
            this.busy = false;
            this.wait = 0.1;
          });
        }
      }
    }
  }

  update(dt: number) {
    if (this.busy) {
      if (!this.u.moving && !this.u.action && !this.u.transfer && !this.u.turning) {
        this.busy = false;
        this.wait = Math.max(this.wait, 0.2);
      }
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }
}
