import * as THREE from 'three';
import { Unit } from './Unit';
import type { Avatar } from './Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import { BALANCE } from '../config/balance';

export type SoldierDemo = 'draw' | 'attackH' | 'attackV' | 'thrust' | 'block' | 'combat' | 'hit' | 'retreat' | 'death' | 'rise';

/** Guerreiro: seleção, movimento e demonstração de animações militares (sem IA de combate nesta etapa). */
export class Soldier extends Unit {
  private retreatTime = 0;
  private dead = false;
  private stance: string | null = null;
  private stanceTimer = 0;

  constructor(kind: 'swordsman' | 'spearman', avatar: Avatar, nav: NavGrid, world: WorldMap) {
    super(kind, avatar, nav, world);
    const sw = kind === 'swordsman';
    this.idleClip = sw ? 'swIdle' : 'spIdle';
    this.moveClip = sw ? 'swWalk' : 'spWalk';
    if (sw) {
      avatar.equip('main', 'sword', 'rightFist');
      avatar.equip('shield', 'shield', 'leftArm');
      avatar.equip('scabbard', 'scabbard', 'hip');
      avatar.equip('helmet', 'helmetNasal', 'head');
    } else {
      avatar.equip('main', 'spear', 'twoHandLtoR');
      avatar.equip('helmet', 'helmetKettle', 'head');
    }
    avatar.onEvent = (n, c) => {
      if (c === 'swDraw' && n === 'draw') avatar.equip('main', 'sword', 'rightFist');
    };
  }

  get prefix() {
    return this.kind === 'swordsman' ? 'sw' : 'sp';
  }

  commandMove(x: number, z: number) {
    if (this.dead) return;
    const far = Math.hypot(x - this.pos.x, z - this.pos.z) > 14;
    this.stance = null;
    this.moveTo(x, z, undefined, { clip: `${this.prefix}${far ? 'Run' : 'Walk'}`, speed: far ? BALANCE.runSpeed : BALANCE.walkSpeed });
  }

  demo(a: SoldierDemo) {
    const p = this.prefix;
    if (a === 'rise') {
      this.dead = false;
      this.action = null;
      this.avatar.play(this.idleClip, { fade: 0.8 });
      return;
    }
    if (this.dead) return;
    this.stop();
    this.stance = null;
    const back = () => {
      this.action = null;
    };
    switch (a) {
      case 'draw':
        if (this.kind !== 'swordsman') return;
        this.avatar.equip('main', null, 'rightFist');
        this.playAction('swDraw', back);
        break;
      case 'attackH':
        this.playAction(this.kind === 'swordsman' ? 'swAttackH' : 'spThrust', back, 0.2);
        break;
      case 'attackV':
        this.playAction(this.kind === 'swordsman' ? 'swAttackV' : 'spThrust', back, 0.2);
        break;
      case 'thrust':
        this.playAction('spThrust', back, 0.2);
        break;
      case 'block':
        this.playAction(`${p}Block`, undefined, 0.25);
        this.stance = `${p}Block`;
        this.stanceTimer = 2.8;
        break;
      case 'combat':
        this.playAction(this.kind === 'spearman' ? 'spCombat' : 'swBlock', undefined, 0.3);
        this.stance = 'combat';
        this.stanceTimer = 4;
        break;
      case 'hit':
        this.playAction(`${p}Hit`, back, 0.08);
        break;
      case 'retreat':
        this.playAction(`${p}Retreat`, undefined, 0.25);
        this.retreatTime = 2.6;
        break;
      case 'death':
        this.dead = true;
        this.playAction(`${p}Death`, undefined, 0.15);
        break;
    }
  }

  update(dt: number) {
    if (this.retreatTime > 0) {
      this.retreatTime -= dt;
      // recuo de costas com passos sincronizados
      const sp = Math.abs(this.avatar.clipSpeed(`${this.prefix}Retreat`)) || 0.8;
      const nx = this.pos.x - Math.sin(this.yaw) * sp * dt;
      const nz = this.pos.z - Math.cos(this.yaw) * sp * dt;
      if (this.nav.isFree(nx, nz)) this.pos.set(nx, this.world.heightAt(nx, nz), nz);
      if (this.retreatTime <= 0) this.action = null;
    }
    if (this.stance && this.stanceTimer > 0) {
      this.stanceTimer -= dt;
      if (this.stanceTimer <= 0) {
        this.stance = null;
        this.action = null;
      }
    }
    super.update(dt);
  }

  get stateLabel() {
    if (this.dead) return 'Caído';
    if (this.action) return 'Demonstração: ' + this.action;
    return this.moving ? 'Em movimento' : 'Em guarda';
  }
}

export const _unused = THREE;
