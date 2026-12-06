import * as THREE from 'three';
import { Champion } from '../heroes/Champion';
import type { ChampionDef, ChampionKit } from '../heroes/ChampionDef';
import { Soldier } from '../units/Soldier';
import type { Avatar } from '../units/Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import type { HitOpts } from '../combat/Targets';
import { ARVEN } from './ArvenConfig';
import { GEAR, Loadout } from './Gear';

const _v = new THREE.Vector3();

/** kit sem habilidades: as habilidades especiais de Arven começam bloqueadas */
export class ArvenKit implements ChampionKit {
  readonly abilities = [];
  readonly busy = false;
  use() {
    return false;
  }
  canUse() {
    return false;
  }
  update() {}
  onAnim() {}
  strike() {
    return null;
  }
  think() {}
  interrupt() {}
  serialize() {
    return {};
  }
  load() {}
}

/**
 * Arven — o guerreiro do rei no modo Guerreiro. Reaproveita o corpo, os clipes e o combate do
 * campeão (malha e animações de Kael), mas com equipamento comum: espada, arco e escudo, levados
 * ao mesmo tempo em seus lugares (espada na mão ou na bainha, arco na mão ou às costas, escudo no
 * braço ou às costas). A arma ativa troca em combate; o arco é mirado pelo jogador (ponto de mira
 * dado pela câmera) e dispara flechas reais. Dano, velocidade, bloqueio e defesa vêm do
 * equipamento (`Loadout`). Não morre: cai e retoma no último ponto seguro (decidido pela aventura).
 */
export class Arven extends Champion {
  readonly loadout = new Loadout();
  weapon: 'sword' | 'bow' = 'sword';
  /** ponto de mira no mundo (centro da tela), atualizado pela aventura com o arco na mão */
  aimAt: THREE.Vector3 | null = null;
  /** tempo até o próximo disparo */
  shotT = 0;
  /** flecha solta (som/efeitos/contagem) */
  onShot?: () => void;
  /** caiu: a aventura decide onde e quando ele retoma */
  private bowTone = -1;

  constructor(def: ChampionDef, avatar: Avatar, nav: NavGrid, world: WorldMap) {
    super(def, avatar, nav, world);
    this.guardLeak = () => 1 - (this.loadout.get('shield').protect ?? 0.7);
    this.guardCost = () => this.maxStamina / (this.loadout.get('shield').sturdy ?? 6);
    this.loadout.onChange = () => {
      this.applyGear();
      this.onGear?.();
    };
    this.applyGear();
  }
  /** equipamento ou moedas mudaram (interface) */
  onGear?: () => void;

  /** intervalo entre disparos do arco equipado */
  get interval() {
    return this.loadout.get('bow').interval ?? 1.45;
  }

  /** põe no corpo as peças equipadas, cada uma no seu lugar conforme a arma ativa */
  applyGear() {
    const L = this.loadout, av = this.avatar;
    const sw = L.get('sword'), bw = L.get('bow'), sh = L.get('shield'), ar = L.get('armor');
    const bow = av.equipBow();
    if (this.bowTone !== bw.tone) {
      this.bowTone = bw.tone ?? 0x4a3626;
      bow.setTone(this.bowTone);
    }
    if (!av.getSlot('scabbard')) av.equip('scabbard', 'scabbard', 'hip');
    if (!av.getSlot('quiver')) av.equip('quiver', 'quiver', 'back');
    const armed = this.weapon === 'sword';
    this.setSlot('main', sw.model!, armed ? 'rightFist' : 'sheath');
    this.setSlot('shield', sh.model!, armed ? 'leftArm' : 'backFlat');
    av.bowStowed = armed;
    if (armed) av.nocked = false;
    this.dmgMul = (sw.dmg ?? 30) / (GEAR.swordSimple.dmg ?? 30);
    this.atkSpeed = sw.speed ?? 1;
    this.armor = ar.defense ?? 0;
    // o peso da armadura pesa nas pernas
    const k = 1 - Math.max(0, (ar.weight ?? 2) - 2) * 0.006;
    this.walkSpeed = this.S.walkSpeed;
    this.runSpeed = this.S.runSpeed * k;
  }
  private slotKey = new Map<string, string>();
  private setSlot(slot: string, kind: NonNullable<(typeof GEAR)['swordSimple']['model']>, grip: 'rightFist' | 'sheath' | 'leftArm' | 'backFlat') {
    const key = `${kind}:${grip}`;
    if (this.slotKey.get(slot) === key) return;
    this.slotKey.set(slot, key);
    this.avatar.equip(slot, kind, grip);
  }

  /** troca a arma ativa (espada ↔ arco); falso se não pode agora */
  swap() {
    if (this.dead || this.incapacitated || this.stunT > 0) return false;
    if (this.mode !== 'free' && this.mode !== 'block') return false;
    if (this.mode === 'block') this.toFree();
    this.weapon = this.weapon === 'sword' ? 'bow' : 'sword';
    this.applyGear();
    this.combat?.sfx.clash(this.pos.x, this.pos.z);
    return true;
  }
  setWeapon(w: 'sword' | 'bow') {
    if (this.weapon === w) return;
    this.weapon = w;
    this.applyGear();
  }

  attack() {
    if (this.weapon === 'bow') return this.shoot();
    return super.attack();
  }
  setBlock(on: boolean) {
    // o escudo está às costas com o arco na mão
    if (on && this.weapon === 'bow') return;
    super.setBlock(on);
  }

  /** arma, mira e solta uma flecha no ponto de mira */
  shoot() {
    if (this.dead || this.incapacitated || this.stunT > 0 || this.transfer) return false;
    if (this.mode !== 'free' || this.shotT > 0) return false;
    this.mode = 'shoot';
    this.modeT = 0;
    this.stop();
    const clip = this.avatar.clip('arShoot');
    this.playAction('arShoot', undefined, 0.12, (clip?.duration ?? 2.3) / this.interval);
    this.shotT = this.interval;
    return true;
  }

  protected heroAnim(n: string, c: string) {
    if (c === 'arShoot') {
      if (this.dead || this.mode !== 'shoot') return;
      if (n === 'nock') this.avatar.nocked = true;
      if (n === 'release' && this.avatar.nocked) {
        this.avatar.nocked = false;
        this.loose();
      }
      return;
    }
    super.heroAnim(n, c);
  }

  private loose() {
    if (!this.combat) return;
    const from = this.avatar.arrowTip(_v).clone();
    const aim = this.aimAt ? this.aimAt.clone() : new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 30, this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw) * 30);
    const dmg = (this.loadout.get('bow').dmg ?? 26) * Soldier.atkMul(this);
    this.combat.naval.launchArrow(from, aim, this, this.faction, dmg, false, ARVEN.bow.jitter, true);
    this.calmT = 0;
    this.onShot?.();
  }

  private endShot() {
    this.avatar.nocked = false;
    if (this.mode === 'shoot') this.toFree();
  }

  update(dt: number) {
    if (this.shotT > 0) this.shotT -= dt;
    if (this.mode === 'shoot') {
      if (this.aimYaw !== null) this.yawGoal = this.aimYaw;
      if (this.modeT > this.interval * (0.7 + ARVEN.bow.recover * 0.7)) this.endShot();
    }
    super.update(dt);
  }

  /** no convés: gira para a mira e segue atirando; o clipe de tiro corre sobre o balanço do barco */
  protected aboard(_dt: number) {
    this.faceOverride = this.weapon === 'bow' && this.aimYaw !== null ? this.aimYaw : null;
    if (this.mode === 'block') this.toFree();
  }

  hit(damage: number, from: THREE.Vector3, opts: HitOpts = {}) {
    const was = this.mode;
    super.hit(damage, from, opts);
    if (was === 'shoot' && this.mode !== 'shoot') this.avatar.nocked = false;
  }

  /** caído: fica no chão até a aventura retomá-lo (sem caminhada ao Salão) */
  protected updateDown(_dt: number) {
    this.syncAvatar();
  }

  serializeArven() {
    return { x: this.pos.x, z: this.pos.z, yaw: this.yaw, hp: this.hp, weapon: this.weapon, load: this.loadout.serialize(), inv: this.inventory.serialize() };
  }
  loadArven(d: ReturnType<Arven['serializeArven']>) {
    this.loadout.load(d.load);
    this.inventory.load(d.inv);
    this.weapon = d.weapon === 'bow' ? 'bow' : 'sword';
    this.applyGear();
    this.hp = Math.max(1, Math.min(this.maxHp, d.hp ?? this.maxHp));
  }
}
