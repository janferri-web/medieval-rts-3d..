import * as THREE from 'three';
import type { Target, HitOpts, FactionId } from '../combat/Targets';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import type { Unit } from '../units/Unit';
import type { Sfx } from '../fx/Sfx';
import type { SpriteFX } from '../fx/SpriteFX';
import { Wolf3D, WolfPose } from './WolfModel';
import { STORM } from './StormConfig';
import { AERALITE_SITE } from '../world/MapConfig';
import { RNG } from '../utils/random';

type WState = 'rest' | 'roam' | 'alert' | 'growl' | 'chase' | 'return' | 'stunned' | 'dead';

const _v = new THREE.Vector3();
const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** um lobo: alvo de combate (facção 'wild'), corpo animado e estado da IA */
export class Wolf implements Target {
  readonly faction: FactionId = 'wild';
  readonly targetKind = 'unit' as const;
  radius = 0.7;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  hp: number;
  readonly maxHp: number;
  state: WState = 'rest';
  /** quanto tempo no estado atual */
  t = 0;
  prey: Unit | null = null;
  cd = 0;
  stunT = 0;
  private path: THREE.Vector2[] = [];
  private goal: THREE.Vector3 | null = null;
  private goalSpeed = 0;
  private repath = 0;
  private prevYaw = 0;
  private biteDone = false;
  readonly body: Wolf3D;
  onHurt?: (w: Wolf, by: Unit | null) => void;
  /** abatido (quem deu o golpe final, se conhecido) */
  onDeath?: (w: Wolf, by: unknown) => void;
  /** tranquilo (descansando, vagando ou voltando): não assusta trabalhadores nem atrai tropas */
  get calm() {
    return this.state === 'rest' || this.state === 'roam' || this.state === 'return';
  }

  constructor(
    readonly id: number,
    coat: number,
    x: number,
    z: number,
    private world: WorldMap,
    private nav: NavGrid,
    hp = STORM.wolves.hp,
  ) {
    this.hp = this.maxHp = hp;
    this.body = new Wolf3D(coat);
    this.pos.set(x, world.heightAt(x, z), z);
  }
  get alive() {
    return this.state !== 'dead';
  }
  get dead() {
    return this.state === 'dead';
  }
  aimPoint(out: THREE.Vector3) {
    return out.set(this.pos.x, this.pos.y + 0.6, this.pos.z);
  }
  hit(damage: number, _from: THREE.Vector3, opts: HitOpts = {}) {
    if (this.dead) return;
    this.hp -= damage;
    this.body.react();
    if (this.hp <= 0) {
      this.hp = 0;
      this.state = 'dead';
      this.t = 0;
      this.speed = 0;
      this.body.die();
      this.onDeath?.(this, opts.by);
      return;
    }
    if ((opts.stun ?? 0) > 0.05) {
      this.stunT = Math.max(this.stunT, opts.stun!);
      this.state = 'stunned';
      this.t = 0;
    }
    const by = (opts.by as Unit | undefined) ?? null;
    this.onHurt?.(this, by);
  }

  /** move-se em direção a um ponto (A* na grade de 1 m, repath periódico) */
  go(p: THREE.Vector3, speed: number) {
    this.goalSpeed = speed;
    if (this.goal && this.goal.distanceTo(p) < 1.5 && this.repath > 0) return;
    // alvo que se move (presa correndo, ronda em círculo): entre dois A* só a ponta do caminho acompanha
    // o alvo — recalcular a rota a cada quadro custava dezenas de ms numa perseguição longa
    if (this.goal && this.repath > 0 && this.path.length && this.goal.distanceTo(p) < 8) {
      this.goal.copy(p);
      this.path[this.path.length - 1].set(p.x, p.z);
      return;
    }
    this.goal = p.clone();
    this.repath = 1.2;
    const path = this.nav.findPath(this.pos.x, this.pos.z, p.x, p.z);
    // findPath já exclui o ponto de partida
    this.path = path ?? [new THREE.Vector2(p.x, p.z)];
  }
  halt() {
    this.goal = null;
    this.path.length = 0;
    this.goalSpeed = 0;
  }
  get arrived() {
    return !this.goal;
  }

  step(dt: number) {
    this.t += dt;
    this.cd -= dt;
    this.repath -= dt;
    let want = 0;
    if (this.state !== 'dead' && this.state !== 'stunned' && this.goal) {
      const n = this.path[0];
      if (n) {
        const dx = n.x - this.pos.x, dz = n.y - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.6) this.path.shift();
        else {
          const yaw = Math.atan2(dx, dz);
          const turn = angDiff(yaw, this.yaw);
          const rate = this.speed > 4 ? 3.2 : 5;
          this.yaw += THREE.MathUtils.clamp(turn, -rate * dt, rate * dt);
          // desacelera em curvas fechadas e ao chegar
          want = this.goalSpeed * Math.max(0.25, Math.cos(Math.min(Math.PI / 2, Math.abs(turn)))) * Math.min(1, (d + this.path.length) / 1.5);
        }
      }
      if (!this.path.length) this.halt();
    }
    // aceleração progressiva (sem saltos de velocidade)
    const acc = want > this.speed ? 6 : 9;
    this.speed += THREE.MathUtils.clamp(want - this.speed, -acc * dt, acc * dt);
    if (this.speed > 0.01) {
      const nx = this.pos.x + Math.sin(this.yaw) * this.speed * dt, nz = this.pos.z + Math.cos(this.yaw) * this.speed * dt;
      if (this.nav.isFree(nx, nz)) {
        this.pos.x = nx;
        this.pos.z = nz;
      } else this.speed *= 0.5;
    }
    this.pos.y = this.world.heightAt(this.pos.x, this.pos.z);
  }

  /** gira parado para encarar um ponto */
  face(p: THREE.Vector3, dt: number) {
    const yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    this.yaw += THREE.MathUtils.clamp(angDiff(yaw, this.yaw), -4 * dt, 4 * dt);
    return Math.abs(angDiff(yaw, this.yaw));
  }

  /** atualiza o corpo animado (velocidade real → marcha; pose pela IA) */
  animate(dt: number, pose: WolfPose, camPos: THREE.Vector3) {
    const b = this.body;
    b.root.position.copy(this.pos);
    b.root.rotation.y = this.yaw;
    const yawRate = angDiff(this.yaw, this.prevYaw) / Math.max(1e-3, dt);
    this.prevYaw = this.yaw;
    b.pose = pose;
    const dist = camPos.distanceTo(this.pos);
    b.setLod(dist);
    // longe da câmera, anima a cada dois quadros
    b.update(dt, this.speed, yawRate, (x, z) => this.world.heightAt(x, z));
  }

  /** mordida: começa o bote; o dano acontece no instante do impacto */
  startBite() {
    this.body.bite();
    this.biteDone = false;
    this.t = 0;
  }
  get biting() {
    return this.body.biting;
  }
  biteReady(): boolean {
    if (this.biteDone || this.t < Wolf3D.BITE_IMPACT) return false;
    this.biteDone = true;
    return true;
  }
}

/**
 * Alcateia territorial que guarda o depósito de Aeralita: descansa, vagueia em grupo seguindo a
 * loba-alfa, fica vigilante e rosna quando alguém entra no território, ataca em conjunto quem
 * insiste (ou quem fere um deles), persegue só até a borda do território e volta para a toca.
 * Continua simplificada fora da vista (sem animação do esqueleto).
 */
export class WolfPack {
  readonly group = new THREE.Group();
  readonly wolves: Wolf[] = [];
  readonly den: THREE.Vector3;
  private rng = new RNG(4242);
  private roamGoal: THREE.Vector3 | null = null;
  private roamT = 20;
  private howlT = 40;
  /** chamado quando alguém do reino é avistado no território (narrativa) */
  onIntruder?: (u: Unit) => void;
  onBite?: (p: THREE.Vector3) => void;

  constructor(
    private world: WorldMap,
    nav: NavGrid,
    private units: () => Unit[],
    private sfx: Sfx,
    private fx: SpriteFX,
  ) {
    this.group.name = 'lobos';
    // toca: logo abaixo do depósito, num ponto livre
    const p = nav.nearestFree(AERALITE_SITE.x + 9, AERALITE_SITE.z + 10, 20) ?? new THREE.Vector2(AERALITE_SITE.x + 9, AERALITE_SITE.z + 10);
    this.den = new THREE.Vector3(p.x, world.heightAt(p.x, p.y), p.y);
    for (let i = 0; i < STORM.wolves.count; i++) {
      const a = (i / STORM.wolves.count) * Math.PI * 2;
      const q = nav.nearestFree(this.den.x + Math.cos(a) * 3.5, this.den.z + Math.sin(a) * 3.5, 8) ?? new THREE.Vector2(this.den.x, this.den.z);
      const w = new Wolf(i, i % 3, q.x, q.y, world, nav);
      w.yaw = a + Math.PI;
      w.t = this.rng.range(0, 10);
      w.onHurt = (ww, by) => this.alarm(ww, by);
      this.wolves.push(w);
      this.group.add(w.body.root);
    }
  }

  get alive() {
    return this.wolves.filter((w) => !w.dead).length;
  }
  get cleared() {
    return this.alive === 0;
  }
  /** centro do território */
  get center() {
    return this.den;
  }

  private inTerritory(p: THREE.Vector3, extra = 0) {
    return Math.hypot(p.x - this.den.x, p.z - this.den.z) < STORM.wolves.territory + extra;
  }

  /** um lobo ferido chama a alcateia contra o agressor */
  private alarm(w: Wolf, by: Unit | null) {
    if (!by || by.dead) return;
    this.sfx.growl(w.pos.x, w.pos.z);
    for (const o of this.wolves) {
      if (o.dead || o.state === 'stunned') continue;
      if (o.state !== 'chase' || !o.prey || o.prey.dead) {
        o.prey = by;
        o.state = 'chase';
        o.t = 0;
      }
    }
  }

  /** intruso mais próximo dentro do território (pessoas a pé ou montadas, de qualquer facção) */
  private intruder(): { u: Unit; d: number } | null {
    let best: Unit | null = null, bd = Infinity;
    for (const u of this.units()) {
      if (u.dead || u.carrier || u.avatar.root.userData.hidden) continue;
      const d = Math.hypot(u.pos.x - this.den.x, u.pos.z - this.den.z);
      if (d < STORM.wolves.territory && d < bd) {
        bd = d;
        best = u;
      }
    }
    return best ? { u: best, d: bd } : null;
  }

  update(dt: number, camPos: THREE.Vector3) {
    const W = STORM.wolves;
    const intr = this.intruder();
    if (intr) this.onIntruder?.(intr.u);
    // vaguear em grupo: a alfa escolhe pontos do território, as outras seguem em leque
    this.roamT -= dt;
    const alpha = this.wolves.find((w) => !w.dead);
    if (this.roamT <= 0) {
      this.roamT = this.rng.range(35, 80);
      if (this.roamGoal) this.roamGoal = null;
      else {
        const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(8, W.territory * 0.6);
        this.roamGoal = new THREE.Vector3(this.den.x + Math.cos(a) * r, 0, this.den.z + Math.sin(a) * r);
      }
    }
    this.howlT -= dt;
    let anyHostile = false;
    for (const w of this.wolves) {
      if (w.dead) {
        w.step(dt);
        continue;
      }
      if (w.state === 'stunned') {
        w.stunT -= dt;
        if (w.stunT <= 0) w.state = w.prey ? 'chase' : 'alert';
      }
      // reação ao intruso: vigilância → rosnado → ataque
      if (intr && (w.state === 'rest' || w.state === 'roam')) {
        w.state = 'alert';
        w.t = 0;
        w.prey = intr.u;
        w.halt();
      }
      switch (w.state) {
        case 'rest':
        case 'roam': {
          const home = this.roamGoal ?? this.den;
          const off = w === alpha ? 0 : 2.5 + (w.id % 3) * 1.4;
          const a = w.id * 1.3;
          const spot = _v.set(home.x + Math.cos(a) * off, 0, home.z + Math.sin(a) * off);
          if (Math.hypot(spot.x - w.pos.x, spot.z - w.pos.z) > 3) {
            w.state = 'roam';
            w.go(spot, w === alpha ? W.walk : Math.hypot(spot.x - w.pos.x, spot.z - w.pos.z) > 8 ? W.trot : W.walk);
          } else if (w.arrived) w.state = 'rest';
          break;
        }
        case 'alert': {
          const p = w.prey;
          if (!p || p.dead || !this.inTerritory(p.pos, 6)) {
            w.state = 'return';
            break;
          }
          w.face(p.pos, dt);
          const d = p.pos.distanceTo(w.pos);
          if (w.t > 1.2 && (d < W.aggro || w.t > 5)) {
            w.state = 'growl';
            w.t = 0;
            this.sfx.growl(w.pos.x, w.pos.z);
          }
          break;
        }
        case 'growl': {
          const p = w.prey;
          if (!p || p.dead || !this.inTerritory(p.pos, 6)) {
            w.state = 'return';
            break;
          }
          w.face(p.pos, dt);
          // avança devagar, rosnando, e ataca se o intruso insiste
          if (p.pos.distanceTo(w.pos) > 6) w.go(p.pos, 0.6);
          else w.halt();
          if (w.t > 2.2) {
            w.state = 'chase';
            w.t = 0;
          }
          break;
        }
        case 'chase': {
          anyHostile = true;
          let p = w.prey;
          if (!p || p.dead) {
            // procura outro intruso por perto
            const n = this.intruder();
            p = w.prey = n ? n.u : null;
          }
          if (!p || !this.inTerritory(p.pos, 14)) {
            w.state = 'return';
            w.prey = null;
            break;
          }
          const d = Math.hypot(p.pos.x - w.pos.x, p.pos.z - w.pos.z);
          if (d > W.reach + 0.4) {
            // aproxima-se em leque (cerco), não em fila
            const a = Math.atan2(w.pos.x - p.pos.x, w.pos.z - p.pos.z) + ((w.id % 3) - 1) * 0.5;
            const dst = new THREE.Vector3(p.pos.x + Math.sin(a) * 1.1, 0, p.pos.z + Math.cos(a) * 1.1);
            w.go(dst, d > 5 ? W.run : W.trot);
          } else {
            w.halt();
            const off = w.face(p.pos, dt);
            if (w.cd <= 0 && off < 0.5) {
              w.cd = W.cd * this.rng.range(0.85, 1.25);
              w.startBite();
              this.sfx.growl(w.pos.x, w.pos.z);
            }
          }
          // impacto da mordida
          if (w.biteReady() && p && !p.dead && Math.hypot(p.pos.x - w.pos.x, p.pos.z - w.pos.z) < W.reach + 0.8) {
            (p as unknown as Target).hit(W.dmg * this.rng.range(0.8, 1.2), w.pos, { by: w });
            const m = w.body.mouth(new THREE.Vector3());
            this.fx.emit('dust', m.x, m.y, m.z, 3, { spread: 0.2, size: 0.25, vy: 0.4 });
            this.onBite?.(m);
            // o trabalhador mordido foge
            const wk = p as unknown as { kind: string; flee?: (h: THREE.Vector3) => void };
            if (wk.kind === 'worker') wk.flee?.(new THREE.Vector3(p.pos.x + (p.pos.x - w.pos.x) * 8, 0, p.pos.z + (p.pos.z - w.pos.z) * 8));
          }
          break;
        }
        case 'return': {
          w.prey = null;
          if (Math.hypot(this.den.x - w.pos.x, this.den.z - w.pos.z) > 5) w.go(this.den, W.trot);
          else {
            w.state = 'rest';
            w.t = 0;
          }
          break;
        }
      }
      w.step(dt);
    }
    // uivo da alcateia ao entardecer do ciclo (ambiente), só em paz
    if (this.howlT <= 0 && !anyHostile && !intr) {
      this.howlT = this.rng.range(90, 160);
      const h = this.wolves.find((w) => !w.dead && w.state === 'rest');
      if (h) {
        (h as Wolf & { howlT?: number }).howlT = 4;
        this.sfx.growl(h.pos.x, h.pos.z, true);
      }
    }
    // corpos animados (só perto da câmera; longe ficam parados em pose)
    for (const w of this.wolves) {
      const far = camPos.distanceTo(w.pos) > 220;
      w.body.root.visible = !far;
      if (far) continue;
      const hw = w as Wolf & { howlT?: number };
      if (hw.howlT) hw.howlT = Math.max(0, hw.howlT - dt);
      const pose: WolfPose = hw.howlT ? 'howl' : w.state === 'rest' && w.t > 4 ? 'lie' : w.state === 'alert' ? 'alert' : w.state === 'growl' || (w.state === 'chase' && w.speed < 0.5) ? 'growl' : 'stand';
      w.animate(dt, pose, camPos);
    }
  }

  serialize() {
    return this.wolves.map((w) => ({ x: w.pos.x, z: w.pos.z, hp: w.hp, dead: w.dead }));
  }
  load(d: ReturnType<WolfPack['serialize']>) {
    d.forEach((s, i) => {
      const w = this.wolves[i];
      if (!w) return;
      w.pos.set(s.x, this.world.heightAt(s.x, s.z), s.z);
      w.hp = s.hp;
      if (s.dead && !w.dead) {
        w.state = 'dead';
        w.body.die();
      }
    });
  }
}
