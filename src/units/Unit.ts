import * as THREE from 'three';
import type { Avatar } from './Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import { damp } from '../utils/math';

export type UnitKind = 'worker' | 'swordsman' | 'spearman';

const _v = new THREE.Vector2();

/**
 * Unidade móvel: segue caminhos do A*, gira suavemente (passos no lugar em giros grandes),
 * casa a cadência dos passos com a velocidade real e evita sobrepor outras unidades.
 */
export class Unit {
  static nextId = 1;
  readonly id = Unit.nextId++;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  private yawGoal = 0;
  path: THREE.Vector2[] = [];
  private pathIdx = 0;
  speed = 0;
  /** clipe de locomoção e de repouso atuais */
  moveClip = 'walk';
  idleClip = 'idle';
  moveSpeed = 1.35;
  /** clipe de ação em execução (trabalho, combate...) — bloqueia a locomoção */
  action: string | null = null;
  private onArrive: (() => void) | null = null;
  private turnCb: (() => void) | null = null;
  readonly sep = new THREE.Vector2();
  selected = false;
  radius = 0.38;
  name = '';
  /** quando verdadeiro, outras unidades desviam, mas esta não é empurrada (trabalhando) */
  anchored = false;
  lastPathFail = false;

  constructor(
    readonly kind: UnitKind,
    readonly avatar: Avatar,
    protected nav: NavGrid,
    protected world: WorldMap,
  ) {}

  get moving() {
    return this.pathIdx < this.path.length;
  }

  place(x: number, z: number, yaw = 0) {
    this.pos.set(x, this.world.heightAt(x, z), z);
    this.yaw = this.yawGoal = yaw;
    this.syncAvatar();
  }

  moveTo(x: number, z: number, onArrive?: () => void, opts: { clip?: string; speed?: number } = {}): boolean {
    const p = this.nav.findPath(this.pos.x, this.pos.z, x, z);
    this.action = null;
    this.anchored = false;
    if (opts.clip) this.moveClip = opts.clip;
    if (opts.speed) this.moveSpeed = opts.speed;
    if (!p) {
      this.lastPathFail = true;
      this.path = [];
      this.pathIdx = 0;
      return false;
    }
    this.lastPathFail = false;
    this.path = p;
    this.pathIdx = 0;
    this.onArrive = onArrive ?? null;
    return true;
  }

  stop() {
    this.path = [];
    this.pathIdx = 0;
    this.onArrive = null;
  }

  /** Gira até `yaw` (com passos se necessário) e chama `cb`. */
  faceTo(yaw: number, cb?: () => void) {
    this.yawGoal = yaw;
    this.turnCb = cb ?? null;
  }

  /** Executa um clipe de ação; `then` ao terminar (clipes sem repetição). */
  playAction(name: string, then?: () => void, fade = 0.25, timeScale = 1) {
    this.action = name;
    this.avatar.play(name, { fade, restart: true, timeScale });
    this.avatar.onFinished = (clip) => {
      if (clip !== name) return;
      if (then) then();
    };
  }

  update(dt: number) {
    const av = this.avatar;
    let wantSpeed = 0;
    if (this.moving) {
      const t = this.path[this.pathIdx];
      _v.set(t.x - this.pos.x, t.y - this.pos.z);
      const d = _v.length();
      const last = this.pathIdx === this.path.length - 1;
      if (d < (last ? 0.12 : 0.6)) {
        this.pathIdx++;
        if (!this.moving) {
          this.speed = 0;
          const cb = this.onArrive;
          this.onArrive = null;
          cb?.();
        }
      } else {
        this.yawGoal = Math.atan2(_v.x, _v.y);
        const turnErr = Math.abs(angDiff(this.yawGoal, this.yaw));
        // desacelera em curvas fechadas e na chegada
        wantSpeed = this.moveSpeed * Math.max(0.15, 1 - turnErr / 1.6) * (last ? Math.min(1, 0.4 + d / 1.5) : 1);
      }
    }
    this.speed = damp(this.speed, wantSpeed, 8, dt);
    // giro suave
    const err = angDiff(this.yawGoal, this.yaw);
    const rate = this.moving ? 4.5 : 3.2;
    this.yaw += Math.sign(err) * Math.min(Math.abs(err), rate * dt);
    if (Math.abs(err) < 0.03 && this.turnCb) {
      const cb = this.turnCb;
      this.turnCb = null;
      cb();
    }
    // deslocamento + separação
    if (this.speed > 0.01) {
      this.pos.x += Math.sin(this.yaw) * this.speed * dt;
      this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    }
    if (!this.anchored && this.sep.lengthSq() > 0) {
      const nx = this.pos.x + this.sep.x * dt, nz = this.pos.z + this.sep.y * dt;
      if (this.nav.isFree(nx, nz)) {
        this.pos.x = nx;
        this.pos.z = nz;
      }
    }
    this.pos.y = this.world.heightAt(this.pos.x, this.pos.z);
    // animação de locomoção
    if (!this.action) {
      const turning = Math.abs(err) > 0.25 && this.speed < 0.2;
      if (this.speed > 0.05 || turning) {
        const cs = av.clipSpeed(this.moveClip) || 1.3;
        av.play(this.moveClip, { fade: 0.3, timeScale: turning && this.speed < 0.2 ? 0.55 : Math.max(0.35, this.speed / cs) });
      } else av.play(this.idleClip, { fade: 0.35 });
    }
    this.syncAvatar();
  }

  protected syncAvatar() {
    this.avatar.root.position.copy(this.pos);
    this.avatar.root.rotation.y = this.yaw;
  }
}

export function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
