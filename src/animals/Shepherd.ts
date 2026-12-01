import * as THREE from 'three';
import type { Worker } from '../units/Worker';
import type { Herd, Sheep } from './Herd';
import type { Store } from '../buildings/Store';
import type { Economy } from '../game/Economy';
import type { Particles } from '../fx/Particles';
import { BALANCE } from '../config/balance';
import { patchMaterial } from '../render/Materials';

const sackMat = () => patchMaterial(new THREE.MeshStandardMaterial({ color: 0xe8e1d2, roughness: 1 }), {}) as THREE.MeshStandardMaterial;
let SACK_M: THREE.MeshStandardMaterial | null = null;

/**
 * Pastor: acompanha o rebanho apoiado no cajado, conduz o grupo para outra área (o rebanho
 * segue à frente e ao redor dele), tosquia as ovelhas com lã cheia e leva a lã ao castelo.
 */
export class ShepherdRole {
  label = 'Pastoreando';
  private busy = false;
  private wait = 0;
  private dest: THREE.Vector3 | null = null;
  private target: Sheep | null = null;
  private wool = 0;
  private sack: THREE.Group;
  private shears = 0;

  constructor(
    readonly u: Worker,
    readonly herd: Herd,
    private castle: Store,
    private economy: Economy,
    private fx: Particles,
  ) {
    u.avatar.equip('main', 'staff', 'rightFist');
    u.avatar.equip('back', null, 'back');
    u.avatar.equip('carry', null, 'basket');
    this.sack = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7).scale(1, 1.2, 0.8), (SACK_M ??= sackMat()));
    m.castShadow = true;
    m.position.set(0, -0.12, 0.05);
    this.sack.add(m);
    this.sack.visible = false;
    u.avatar.attachObject('bag', this.sack, 'hip');
    u.idleClip = 'shepherdIdle';
  }

  dispose() {
    this.u.avatar.equip('main', null, 'rightFist');
    this.u.avatar.getSlot('bag')?.removeFromParent();
    this.u.idleClip = 'idle';
    this.herd.lead = null;
    if (this.target) this.target.state = 'graze';
  }

  /** conduzir o rebanho até outra área de pastoreio */
  conduct(to: THREE.Vector3) {
    this.dest = to.clone();
    if (this.target) {
      this.target.state = 'graze';
      this.target = null;
    }
    this.u.action = null;
    this.busy = false;
    this.wait = 0;
  }

  private walk(x: number, z: number, then: () => void, speed = BALANCE.walkSpeed) {
    this.u.action = null;
    this.u.anchored = false;
    const carrying = this.wool >= 6 && this.sack.parent && this.u.avatar.getSlot('carrySack');
    this.u.moveClip = carrying ? 'carryLog' : 'walk';
    this.u.idleClip = 'shepherdIdle';
    this.busy = this.u.moveTo(x, z, then, { clip: this.u.moveClip, speed });
    if (!this.busy) this.wait = 1.5;
  }

  private next() {
    this.busy = false;
    const h = this.herd;
    const c = h.center;
    // 1) condução para nova área
    if (this.dest) {
      const d = Math.hypot(this.dest.x - this.u.pos.x, this.dest.z - this.u.pos.z);
      if (d < 6) {
        h.pasture.copy(this.dest);
        h.lead = null;
        this.dest = null;
        this.label = 'Rebanho na nova área de pastoreio';
        this.wait = 2;
        return;
      }
      // anda à frente do rebanho; o centro do pasto acompanha
      const dir = new THREE.Vector2(this.dest.x - c.x, this.dest.z - c.z).normalize();
      const step = Math.min(10, d);
      h.lead = new THREE.Vector3(this.u.pos.x + dir.x * 3, 0, this.u.pos.z + dir.y * 3);
      this.label = 'Conduzindo o rebanho';
      return this.walk(this.u.pos.x + dir.x * step, this.u.pos.z + dir.y * step, () => (this.wait = 0.8), 0.9);
    }
    // 2) entregar a lã
    if (this.wool >= 6) {
      this.label = 'Levando a lã ao castelo';
      this.u.avatar.attachObject('carrySack', this.sack, 'shoulder');
      this.sack.children[0].scale.setScalar(2);
      const dp = this.castle.dropFor('wool');
      return this.walk(dp.stand.x, dp.stand.z, () =>
        this.u.faceTo(dp.facing, () => {
          this.busy = true;
          this.u.anchored = true;
          this.u.playAction('depositLog', () => {
            this.u.action = null;
            this.label = 'Voltando ao rebanho';
            this.walk(c.x + 5, c.z + 5, () => (this.wait = 1));
          });
        }),
      );
    }
    // 3) tosquiar uma ovelha com lã cheia
    const ready = h.woolReady;
    if (ready.length) {
      const s = ready.reduce((a, b) => (Math.hypot(a.x - this.u.pos.x, a.z - this.u.pos.z) < Math.hypot(b.x - this.u.pos.x, b.z - this.u.pos.z) ? a : b));
      this.target = s;
      this.label = 'Indo tosquiar uma ovelha';
      return this.walk(s.x + Math.cos(s.yaw) * 0.85, s.z - Math.sin(s.yaw) * 0.85, () => {
        if (!this.target) return;
        // a ovelha é contida e fica parada durante a tosquia
        this.target.state = 'held';
        this.target.timer = 30;
        this.target.speed = 0;
        this.u.faceTo(Math.atan2(this.target.x - this.u.pos.x, this.target.z - this.u.pos.z), () => {
          this.u.avatar.equip('main', 'shears', 'rightFist');
          this.label = 'Tosquiando';
          this.shears = 0;
          this.busy = true;
          this.u.anchored = true;
          this.u.playAction('shear', undefined, 0.25, BALANCE.workSpeed);
        });
      });
    }
    // 4) vigiar: circula pela borda do grupo, apoiado no cajado
    this.label = 'Vigiando o rebanho';
    const a = Math.random() * Math.PI * 2;
    const r = Math.min(h.radius, 8) + 3;
    if (Math.random() < 0.5) return this.walk(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, () => (this.wait = 6 + Math.random() * 8));
    this.wait = 5 + Math.random() * 6;
  }

  onEvent(name: string, clip: string) {
    if (clip === 'shear' && name === 'shear' && this.target) {
      const s = this.target;
      s.woolAmount = Math.max(0, s.woolAmount - 0.25);
      this.wool += BALANCE.sheep.woolPerShear / 4;
      this.sack.visible = true;
      this.sack.children[0].scale.setScalar(0.7 + Math.min(1.3, this.wool / 6));
      this.fx.burst('dust', new THREE.Vector3(s.x, s.y + 0.6, s.z), new THREE.Vector3(0, 0.5, 0), 4, 0.6, 0.8);
      if (++this.shears >= 4) {
        s.state = 'graze';
        s.timer = 2;
        this.target = null;
        this.u.action = null;
        this.u.avatar.equip('main', 'staff', 'rightFist');
        this.busy = false;
        this.wait = 1;
      }
    }
    if (clip === 'depositLog' && name === 'release' && this.wool > 0) {
      const amount = Math.round(this.wool);
      this.castle.addStock('wool', amount);
      this.economy.deposit('wool', amount);
      this.wool = 0;
      this.sack.children[0].scale.setScalar(1);
      this.sack.visible = false;
      this.u.avatar.attachObject('bag', this.sack, 'hip');
    }
  }

  update(dt: number) {
    if (this.busy) {
      if (!this.u.moving && !this.u.action && !this.u.transfer && !this.u.turning) {
        this.busy = false;
        this.wait = Math.max(this.wait, 0.3);
      }
      // a ovelha contida espera; se o pastor demorar, ela se solta
      if (this.target && this.target.state !== 'held' && !this.u.action) this.target = null;
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }
}
