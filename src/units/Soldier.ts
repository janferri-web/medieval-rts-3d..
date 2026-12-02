import * as THREE from 'three';
import { Unit, angDiff } from './Unit';
import type { Avatar } from './Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import type { Target } from '../combat/Targets';
import type { CombatSystem } from '../combat/CombatSystem';
import { BALANCE } from '../config/balance';

export type SoldierDemo = 'draw' | 'attackH' | 'attackV' | 'thrust' | 'block' | 'combat' | 'hit' | 'retreat' | 'death' | 'rise';
export type SoldierKind = 'swordsman' | 'spearman' | 'archer';

/** Atributos de combate por tipo (ajustáveis em balance via COMBAT). */
export const COMBAT: Record<SoldierKind, { hp: number; dmg: number; reach: number; cd: number; aggro: number; block: number; range?: number }> = {
  swordsman: { hp: 150, dmg: 22, reach: 1.7, cd: 1.6, aggro: 22, block: 0.35 },
  spearman: { hp: 130, dmg: 20, reach: 2.4, cd: 1.4, aggro: 22, block: 0.15 },
  archer: { hp: 85, dmg: 14, reach: 1.5, cd: 0.5, aggro: 46, block: 0, range: 42 },
};

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

/**
 * Guerreiro: movimento, demonstração de animações e IA de combate (aquisição de alvo,
 * aproximação, ataques com os clipes existentes, defesa com escudo, reação ao impacto, morte).
 * Arqueiros disparam flechas (normais/incendiárias) em terra ou a bordo de navios.
 */
export class Soldier extends Unit {
  private retreatTime = 0;
  private stance: string | null = null;
  private stanceTimer = 0;
  ai = false;
  target: Target | null = null;
  /** destino de avanço (ataque em movimento) */
  march: THREE.Vector3 | null = null;
  private cd = 0;
  private repath = 0;
  private attackSeq = 0;
  combat: CombatSystem | null = null;
  fireArrows = false;
  /** multiplicadores das melhorias do Ferreiro (injetados pelo jogo; valem para existentes e novos) */
  static atkMul: (s: Soldier) => number = () => 1;
  static defMul: (s: Soldier) => number = () => 1;
  /** vantagem por tipo de alvo (lanceiros contra cavalaria) */
  static bonusVs: (s: Soldier, t: Target) => number = () => 1;
  /** ordem de posição a defender (formação) */
  hold: THREE.Vector3 | null = null;
  /** velocidades de marcha e corrida (cavalaria usa as do cavalo) */
  walkSpeed = BALANCE.walkSpeed;
  runSpeed = BALANCE.runSpeed;
  /** alvo montado (lanceiros têm vantagem) */
  mounted = false;

  constructor(kind: SoldierKind, avatar: Avatar, nav: NavGrid, world: WorldMap) {
    super(kind, avatar, nav, world);
    const p = this.prefix;
    this.idleClip = `${p}Idle`;
    this.moveClip = `${p}Walk`;
    this.hp = this.maxHp = COMBAT[kind].hp;
    if (kind === 'swordsman') {
      avatar.equip('main', 'sword', 'rightFist');
      avatar.equip('shield', 'shield', 'leftArm');
      avatar.equip('scabbard', 'scabbard', 'hip');
      avatar.equip('helmet', 'helmetNasal', 'head');
    } else if (kind === 'spearman') {
      avatar.equip('main', 'spear', 'twoHandLtoR');
      avatar.equip('helmet', 'helmetKettle', 'head');
    } else {
      avatar.equipBow();
      avatar.equip('quiver', 'quiver', 'back');
    }
    avatar.onEvent = (n, c) => this.onAnim(n, c);
  }

  get skind() {
    return this.kind as SoldierKind;
  }
  get prefix() {
    return this.kind === 'swordsman' ? 'sw' : this.kind === 'spearman' ? 'sp' : 'ar';
  }

  commandMove(x: number, z: number) {
    if (this.dead || this.carrier || this.transfer) return;
    const far = Math.hypot(x - this.pos.x, z - this.pos.z) > 14;
    this.stance = null;
    this.target = null;
    this.march = null;
    this.moveTo(x, z, undefined, { clip: `${this.prefix}${far ? 'Run' : 'Walk'}`, speed: far ? this.runSpeed : this.walkSpeed });
  }

  // ------------------------------------------------------------------ demonstração (painel)
  demo(a: SoldierDemo) {
    const p = this.prefix;
    if (a === 'rise') {
      this.dead = false;
      this.hp = this.maxHp;
      this.anchored = false;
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
        this.playAction(this.kind === 'swordsman' ? 'swAttackH' : this.kind === 'spearman' ? 'spThrust' : 'arShoot', back, 0.2);
        break;
      case 'attackV':
        this.playAction(this.kind === 'swordsman' ? 'swAttackV' : this.kind === 'spearman' ? 'spThrust' : 'arShoot', back, 0.2);
        break;
      case 'thrust':
        this.playAction(this.kind === 'archer' ? 'arShoot' : 'spThrust', back, 0.2);
        break;
      case 'block':
        if (this.kind === 'archer') return;
        this.playAction(`${p}Block`, undefined, 0.25);
        this.stance = `${p}Block`;
        this.stanceTimer = 2.8;
        break;
      case 'combat':
        this.playAction(this.kind === 'spearman' ? 'spCombat' : this.kind === 'archer' ? 'arShoot' : 'swBlock', undefined, 0.3);
        this.stance = 'combat';
        this.stanceTimer = 4;
        break;
      case 'hit':
        this.playAction(`${p}Hit`, back, 0.08);
        break;
      case 'retreat':
        if (this.kind === 'archer') return;
        this.playAction(`${p}Retreat`, undefined, 0.25);
        this.retreatTime = 2.6;
        break;
      case 'death':
        this.die();
        break;
    }
  }

  // ------------------------------------------------------------------ combate
  hit(damage: number, from: THREE.Vector3, opts: { fire?: boolean; point?: THREE.Vector3; heavy?: boolean } = {}) {
    if (this.dead) return;
    // defesa com escudo/haste quando o golpe vem pela frente
    const facing = Math.abs(angDiff(Math.atan2(from.x - this.pos.x, from.z - this.pos.z), this.yaw)) < 1.1;
    if (!opts.heavy && facing && this.kind !== 'archer' && !this.transfer && Math.random() < COMBAT[this.skind].block) {
      damage *= 0.15;
      if (!this.action || this.action.endsWith('Idle')) this.playAction(`${this.prefix}Block`, () => (this.action = null), 0.1);
      setTimeout(() => {
        if (this.action?.endsWith('Block')) this.action = null;
      }, 700);
      this.combat?.sfx.clash(this.pos.x, this.pos.z);
    }
    this.hp -= damage / Soldier.defMul(this);
    if (this.hp <= 0) return this.die();
    if (damage > 4 && !this.transfer && (!this.action || !/Attack|Thrust|Shoot/.test(this.action))) this.playAction(`${this.prefix}Hit`, () => (this.action = null), 0.08);
  }

  die() {
    if (this.dead) return;
    super.die();
    this.avatar.nocked = false;
    this.action = `${this.prefix}Death`;
    this.avatar.play(`${this.prefix}Death`, { fade: 0.15, restart: true });
  }

  private reach() {
    return COMBAT[this.skind].range ?? COMBAT[this.skind].reach;
  }

  private onAnim(n: string, c: string) {
    if (c === 'swDraw' && n === 'draw') this.avatar.equip('main', 'sword', 'rightFist');
    if (this.dead) return;
    if (c.startsWith('arShoot')) {
      if (n === 'nock') {
        this.avatar.nocked = true;
        this.avatar.fireArrow = this.fireArrows;
      }
      if (n === 'release' && this.avatar.nocked) {
        this.avatar.nocked = false;
        const t = this.target;
        if (t && t.alive && this.combat) {
          const from = this.avatar.arrowTip(_v);
          const aim = t.aimPoint(_w);
          // antecipa alvos em movimento (navios)
          const ship = t as unknown as { speed?: number; heading?: number };
          if (ship.speed && ship.heading !== undefined) {
            const tt = from.distanceTo(aim) / 32;
            aim.x += Math.sin(ship.heading) * ship.speed * tt;
            aim.z += Math.cos(ship.heading) * ship.speed * tt;
          }
          this.combat.naval.launchArrow(from, aim, this, this.faction, COMBAT.archer.dmg * Soldier.atkMul(this) * Soldier.bonusVs(this, t), this.fireArrows);
        }
      }
    }
    if ((c === 'swAttackH' || c === 'swAttackV' || c === 'spThrust') && n === 'impact') {
      const t = this.target;
      if (t && t.alive) {
        const tp = t.aimPoint(_v);
        if (Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z) < this.reach() + 0.8) {
          t.hit(COMBAT[this.skind].dmg * Soldier.atkMul(this) * Soldier.bonusVs(this, t) * (0.8 + Math.random() * 0.4), this.pos);
          this.combat?.sfx.clash(this.pos.x, this.pos.z);
        }
      }
    }
  }

  /** IA de combate: alvo, aproximação, ataque. */
  private think(dt: number) {
    if (!this.combat || this.dead || this.transfer) return;
    this.cd -= dt;
    this.repath -= dt;
    const st = COMBAT[this.skind];
    if (!this.target || !this.target.alive) {
      this.target = this.combat.nearestEnemy(this, this.carrier ? st.aggro * 1.1 : st.aggro);
      if (!this.target && this.kind === 'archer') this.target = this.combat.nearestEnemyShip(this, st.range! + 6);
    }
    const t = this.target;
    if (!t) {
      this.faceOverride = null;
      if (this.action?.startsWith('arShoot')) this.action = null;
      if (this.march && !this.moving && !this.carrier) {
        if (this.pos.distanceTo(this.march) > 6) this.moveTo(this.march.x, this.march.z, undefined, { clip: `${this.prefix}Walk`, speed: this.walkSpeed });
        else this.march = null;
      }
      return;
    }
    const tp = t.aimPoint(_v);
    const d = Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z);
    const yaw = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z);
    if (d > st.aggro * 1.6 && !this.carrier) {
      this.target = null;
      return;
    }
    const reach = this.reach();
    if (d > reach) {
      if (this.carrier) {
        // a bordo: só arqueiros/ataques à distância; quem não alcança espera
        this.faceOverride = null;
        if (this.kind !== 'archer') this.target = null;
        else if (this.action?.startsWith('arShoot')) this.action = null;
        return;
      }
      if (this.action?.startsWith('arShoot')) this.action = null;
      if (!this.moving || this.repath <= 0) {
        this.repath = 1.2;
        const run = d > 10;
        // para corpo a corpo: aproxima-se até o alcance, por um ponto ao lado do alvo
        const k = (d - reach * 0.8) / d;
        this.moveTo(this.pos.x + (tp.x - this.pos.x) * k, this.pos.z + (tp.z - this.pos.z) * k, undefined, { clip: `${this.prefix}${run ? 'Run' : 'Walk'}`, speed: run ? this.runSpeed : this.walkSpeed });
      }
      return;
    }
    // no alcance: para, vira para o alvo e ataca
    if (this.moving) this.stop();
    if (this.carrier) this.faceOverride = yaw;
    else this.faceTo(yaw);
    if (Math.abs(angDiff(yaw, this.yaw)) > 0.5) return;
    if (this.kind === 'archer') {
      this.fireArrows = t.targetKind !== 'unit' || Math.random() < 0.25;
      if (this.action !== 'arShoot') this.playAction('arShoot', undefined, 0.25);
      return;
    }
    if (this.cd > 0 || (this.action && !this.action.endsWith('Idle'))) return;
    this.cd = st.cd * (0.85 + Math.random() * 0.4);
    const clip = this.kind === 'spearman' ? 'spThrust' : this.attackSeq++ % 2 ? 'swAttackV' : 'swAttackH';
    this.playAction(clip, () => (this.action = null), 0.2);
  }

  update(dt: number) {
    if (this.ai) this.think(dt);
    if (this.retreatTime > 0) {
      this.retreatTime -= dt;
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
    if (this.transfer) return 'Embarcando/desembarcando';
    if (this.carrier) return this.target ? 'A bordo — atacando' : 'A bordo';
    if (this.target) return 'Em combate';
    if (this.action) return 'Ação: ' + this.action;
    return this.moving ? 'Em movimento' : 'Em guarda';
  }
}
