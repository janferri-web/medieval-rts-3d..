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
const _q = new THREE.Quaternion(), _d = new THREE.Vector3();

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
    // a bordo: a madeira do próprio navio (amurada, mastro, castelo) detém a flecha desde a origem
    const ship = this.carrier ? this.combat.naval.ships.find((s) => s.root === this.carrier!.obj) : undefined;
    if (ship) {
      const hit = shipBlock(ship.root, this.pos, this.avatar.root.scale.y, from, aim);
      if (hit) {
        this.combat.naval.stickArrow(hit.p, hit.d, ship);
        this.calmT = 0;
        return;
      }
    }
    this.combat.naval.launchArrow(from, aim, this, this.faction, dmg, false, ARVEN.bow.jitter, true);
    this.calmT = 0;
    this.onShot?.();
  }

  private endShot() {
    this.avatar.nocked = false;
    if (this.mode === 'shoot') this.toFree();
  }

  /** primeira pessoa a bordo (Adventure): parado, segura o arco erguido com a flecha encaixada */
  fpReady = false;
  private baseIdle = '';
  update(dt: number) {
    if (!this.baseIdle) this.baseIdle = this.idleClip;
    const ready = this.fpReady && this.weapon === 'bow' && !!this.carrier && !this.transfer && !!this.avatar.clip('arReady');
    const idle = ready ? 'arReady' : this.baseIdle;
    if (this.idleClip !== idle) {
      this.idleClip = idle;
      if (!ready && this.mode !== 'shoot') this.avatar.nocked = false;
    }
    if (ready && this.mode === 'free') this.avatar.nocked = true;
    if (this.shotT > 0) this.shotT -= dt;
    if (this.mode === 'shoot') {
      if (this.aimYaw !== null) this.yawGoal = this.aimYaw;
      if (this.modeT > this.interval * (0.7 + ARVEN.bow.recover * 0.7)) this.endShot();
    }
    super.update(dt);
  }

  /** no convés: gira para a mira e segue atirando; o clipe de tiro corre sobre o balanço do barco */
  protected aboard(dt: number) {
    this.faceOverride = this.weapon === 'bow' && this.aimYaw !== null ? this.aimYaw : null;
    if (this.mode === 'block') this.toFree();
    this.deckSpeed = 0;
    // convés como plataforma móvel: o joystick anda sobre o piso do navio (coordenadas locais, o
    // balanço e o rumo vêm do navio — o deslocamento dele nunca é somado duas vezes)
    const cr = this.carrier;
    if (!cr || !cr.deck || this.transfer || this.mode !== 'free' || this.kit.busy) return;
    const mag = Math.min(1, Math.hypot(this.input.mx, this.input.mz));
    if (mag < 0.12) return;
    cr.obj.getWorldQuaternion(_q).invert();
    _d.set(this.input.mx, 0, this.input.mz).applyQuaternion(_q);
    _d.y = 0;
    _d.normalize();
    const sp = ARVEN.deckWalk * Math.min(1, 0.4 + mag * 0.6);
    const L = cr.local;
    let moved = false;
    for (const [dx, dz] of [[_d.x, _d.z], [_d.x, 0], [0, _d.z]]) {
      if (Math.abs(dx) + Math.abs(dz) < 0.2) continue;
      const nx = L.x + dx * sp * dt, nz = L.z + dz * sp * dt;
      const y = cr.deck(nx, nz);
      if (y === null) continue;
      // o pé da frente avança ~0,45 m além do centro (na direção do passo e na direção em que o corpo
      // ainda está virado, com a largura dos pés): nada de pisar dentro de canhões, malaguetas ou escotilhas
      if (!this.stepClear(cr, nx, nz, dx, dz) || !this.stepClear(cr, nx, nz, Math.sin(this.yaw - this.shipYaw(cr)), Math.cos(this.yaw - this.shipYaw(cr)))) continue;
      L.set(nx, y, nz);
      moved = true;
      break;
    }
    if (!moved) return;
    this.deckSpeed = sp;
    cr.yaw = Math.atan2(_d.x, _d.z);
  }

  private shipYaw(cr: NonNullable<Arven['carrier']>) {
    cr.obj.getWorldQuaternion(_q);
    return _e.setFromQuaternion(_q, 'YXZ').y;
  }
  /** piso livre no ponto do pé da frente (centro e as duas laterais da passada) */
  private stepClear(cr: NonNullable<Arven['carrier']>, x: number, z: number, dx: number, dz: number) {
    const dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl, S = ARVEN.deckStride, W = 0.16;
    for (const w of [0, W, -W]) if (cr.deck!(x + ux * S - uz * w, z + uz * S + ux * w) === null) return false;
    return true;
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

const _e = new THREE.Euler();
const _ray = new THREE.Raycaster(), _o2 = new THREE.Vector3(), _d2 = new THREE.Vector3();
/**
 * Primeiro sólido do navio no caminho da flecha: do peito até a ponta da flecha encaixada (a flecha
 * não pode nascer do outro lado da amurada) e da ponta até 8 m na direção do alvo.
 */
function shipBlock(root: THREE.Object3D, pos: THREE.Vector3, s: number, tip: THREE.Vector3, aim: THREE.Vector3) {
  const solid = (o: THREE.Object3D) => {
    for (let q: THREE.Object3D | null = o; q; q = q.parent) if (q.userData.noBlock) return false;
    return (o as THREE.Mesh).isMesh === true;
  };
  const test = (a: THREE.Vector3, b: THREE.Vector3, far: number) => {
    _d2.copy(b).sub(a);
    const L = Math.min(far, _d2.length());
    if (L < 1e-3) return null;
    _d2.normalize();
    _ray.set(a, _d2);
    _ray.far = L;
    for (const h of _ray.intersectObject(root, true)) if (solid(h.object)) return { p: h.point.clone(), d: _d2.clone() };
    return null;
  };
  _o2.set(pos.x, pos.y + 1.35 * s, pos.z);
  return test(_o2, tip, 2) ?? test(tip, aim, 8);
}
