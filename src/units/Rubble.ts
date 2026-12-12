import * as THREE from 'three';
import type { Worker } from './Worker';
import type { Building } from '../buildings/Building';
import type { Store } from '../buildings/Store';
import type { Economy } from '../game/Economy';
import type { Particles } from '../fx/Particles';
import type { NavGrid } from '../game/NavGrid';
import { BALANCE } from '../config/balance';

/**
 * Limpeza de ruína (Reinos Rivais): o trabalhador vai até o entulho, cava com a pá, recolhe uma carga
 * (toras chamuscadas ou pedra/argila no cesto), leva ao próprio armazém (a entrega conta no estoque) e
 * volta, até o entulho acabar. Terreno limpo → o edifício sai do mapa e o lugar pode ser construído.
 */
export class RubbleRole {
  label = 'Limpando ruínas';
  private carrying: 'wood' | 'clay' | null = null;
  private digs = 0;
  private disposed = false;
  private started = false;
  private trips = 0;

  constructor(
    private w: Worker,
    readonly b: Building,
    private store: () => Store,
    private economy: Economy,
    private fx: Particles,
    private nav: NavGrid,
    private onCleared: (b: Building) => void,
    private onDone: (w: Worker) => void,
  ) {
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('back', 'shovel', 'back');
    w.avatar.equip('carry', null, 'basket');
  }

  private spot() {
    // ponto da borda do entulho voltado para o trabalhador, espalhado por quem limpa
    const a = (this.w.id * 2.39996) % (Math.PI * 2);
    const p = this.b.edgePoint(this.w.pos.x + Math.cos(a) * 6, this.w.pos.z + Math.sin(a) * 6);
    const f = this.nav.nearestFree(p.x, p.z, 8);
    return f ? new THREE.Vector3(f.x, 0, f.y) : p;
  }

  private next() {
    if (this.disposed) return;
    if (this.b.rubble <= 0) return this.finish();
    const p = this.spot();
    const w = this.w;
    this.label = 'Limpando ruínas';
    w.moveClip = 'walk';
    w.idleClip = 'idle';
    const ok = w.moveTo(p.x, p.z, () => {
      if (this.disposed) return;
      if (this.b.rubble <= 0) return this.finish();
      w.avatar.equip('back', null, 'back');
      w.avatar.equip('main', 'shovel', 'twoHandLtoR');
      this.digs = 0;
      w.faceTo(Math.atan2(this.b.pos.x - w.pos.x, this.b.pos.z - w.pos.z), () => w.playAction('dig', undefined, 0.3, 1));
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) {
      // sem caminho até o entulho: desiste (outro trabalhador pode tentar por outro lado)
      this.finish();
    }
  }

  private haul() {
    const w = this.w;
    w.action = null;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('back', 'shovel', 'back');
    if (!this.b.takeRubble()) return this.finish();
    this.carrying = this.trips++ % 2 === 0 ? 'wood' : 'clay';
    if (this.carrying === 'wood') w.avatar.equip('carry', 'logs', 'basket');
    else w.avatar.equip('carry', 'basket', 'basket');
    if (this.carrying === 'wood') {
      const logs = w.avatar.getSlot('carry');
      if (logs) w.avatar.attachObject('carry', logs, 'shoulder');
    }
    const clip = this.carrying === 'wood' ? 'carryLog' : 'carryBasket';
    w.moveClip = clip;
    w.idleClip = this.carrying === 'wood' ? 'idleLog' : 'idleBasket';
    this.label = 'Levando entulho ao armazém';
    const dp = this.store().dropFor(this.carrying);
    const ok = w.moveTo(dp.stand.x, dp.stand.z, () => {
      w.faceTo(dp.facing, () => w.playAction(this.carrying === 'wood' ? 'depositLog' : 'deposit', () => this.next()));
    }, { clip, speed: BALANCE.walkSpeed });
    if (!ok) this.drop();
  }
  /** entrega (evento `release` do clipe): madeira e pedra reaproveitadas entram no estoque */
  private drop() {
    const w = this.w;
    if (this.carrying) this.economy.deposit(this.carrying, this.carrying === 'wood' ? 4 : 3);
    this.carrying = null;
    w.avatar.equip('carry', null, 'basket');
    w.moveClip = 'walk';
    w.idleClip = 'idle';
  }

  private finish() {
    if (this.disposed) return;
    this.disposed = true;
    const w = this.w;
    w.action = null;
    if (this.b.rubble <= 0) this.onCleared(this.b);
    this.cleanup();
    this.onDone(w);
  }
  private cleanup() {
    const w = this.w;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('back', null, 'back');
    w.avatar.equip('carry', null, 'basket');
    w.moveClip = 'walk';
    w.idleClip = 'idle';
  }

  update(_dt: number) {
    if (this.disposed) return;
    if (!this.started) {
      this.started = true;
      this.next();
    }
  }

  onEvent(name: string, clip: string) {
    if (this.disposed) return;
    const w = this.w;
    if (clip === 'dig' && name === 'impact') {
      const p = w.pos.clone().add(new THREE.Vector3(Math.sin(w.yaw) * 0.9, 0.2, Math.cos(w.yaw) * 0.9));
      this.fx.burst('dust', p, new THREE.Vector3(0, 0.7, 0), 4, 1.0, 1.2);
      if (++this.digs >= 3) this.haul();
      return;
    }
    if ((clip === 'deposit' || clip === 'depositLog') && name === 'release' && this.carrying) this.drop();
  }

  dispose() {
    if (!this.disposed) {
      this.disposed = true;
      // carga nas mãos não se perde: volta ao entulho
      if (this.carrying) this.b.rubble++;
      this.cleanup();
    }
  }
}
