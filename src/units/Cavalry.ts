import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Soldier, SoldierKind } from './Soldier';
import { Avatar } from './Avatar';
import type { Unit } from './Unit';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import { Horse } from '../animals/HorseModel';
import { patchMaterial } from '../render/Materials';
import { BALANCE } from '../config/balance';
import { cloak, greatHelm, lance, plateArmor } from './RiderGear';

export type MountedKind = 'lightCav' | 'heavyCav' | 'horseArcher';

/** Atributos da cavalaria (configuráveis). */
export const MOUNTED: Record<MountedKind, { base: SoldierKind; hp: number; dmg: number; reach: number; armor: number; trot: number; gallop: number }> = {
  lightCav: { base: 'swordsman', hp: 190, dmg: 24, reach: 2.2, armor: 0.1, trot: 3.6, gallop: 8.2 },
  heavyCav: { base: 'spearman', hp: 300, dmg: 34, reach: 3.0, armor: 0.3, trot: 3.2, gallop: 6.6 },
  horseArcher: { base: 'archer', hp: 160, dmg: 14, reach: 38, armor: 0.05, trot: 3.6, gallop: 7.6 },
};

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

/**
 * Cavaleiro: guerreiro montado. Usa a mesma IA de combate da infantaria (mesmos nomes de clipe,
 * com a versão montada) e um cavalo com esqueleto próprio; o avatar é preso à sela e acompanha
 * o dorso do cavalo; as mãos seguram rédeas, espada, lança ou arco.
 */
export class Rider extends Soldier {
  readonly horse: Horse;
  private lastDt = 0;
  private lastYaw = 0;
  private fallT = -1;
  private reins: THREE.LineSegments;
  /** cavalaria pesada em investida (velocidade alta no choque) */
  get charging() {
    return this.mkind === 'heavyCav' && this.speed > 4.2;
  }

  constructor(
    readonly mkind: MountedKind,
    avatar: Avatar,
    nav: NavGrid,
    world: WorldMap,
    horse: Horse,
    kingdom = new THREE.Color('#2f4f9a'),
  ) {
    super(MOUNTED[mkind].base, avatar, nav, world);
    this.horse = horse;
    this.mounted = true;
    this.radius = 1.05;
    this.hp = this.maxHp = MOUNTED[mkind].hp;
    this.walkSpeed = 1.6;
    this.runSpeed = MOUNTED[mkind].gallop;
    this.moveSpeed = 1.6;
    // equipamento conforme a referência: capa carmesim, elmo de chapéu (ligeira/arqueiro),
    // armadura de placas com elmo fechado, penacho e lança com flâmula (pesada)
    const eq = avatar.equipment;
    if (mkind === 'heavyCav') {
      avatar.attachObject('helmet', greatHelm(eq), 'head');
      avatar.attachObject('plate', plateArmor(eq), 'chest');
      avatar.attachObject('main', lance(eq), 'twoHandLtoR');
    } else {
      avatar.equip('helmet', 'helmetKettle', 'head');
      avatar.attachObject('cloak', cloak(kingdom, mkind === 'horseArcher'), 'chest');
      if (mkind === 'lightCav') avatar.equip('shield', null, 'leftArm');
    }
    // rédeas: do freio às mãos
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    this.reins = new THREE.LineSegments(g, reinMat());
    this.reins.frustumCulled = false;
    horse.root.add(this.reins);
  }

  get alive() {
    return !this.dead;
  }

  commandMove(x: number, z: number) {
    if (this.dead) return;
    const far = Math.hypot(x - this.pos.x, z - this.pos.z) > 18;
    this.target = null;
    this.march = null;
    this.moveTo(x, z, undefined, { clip: `${this.prefix}${far ? 'Run' : 'Walk'}`, speed: far ? MOUNTED[this.mkind].trot * 1.5 : this.walkSpeed });
  }

  update(dt: number) {
    this.lastDt = dt;
    // arqueiro montado: dispara em movimento quando há alvo ao alcance
    if (this.mkind === 'horseArcher' && this.ai && this.moving && this.combat && !this.dead) {
      const t = this.combat.nearestEnemy(this, MOUNTED.horseArcher.reach);
      if (t) {
        this.target = t;
        if (this.action !== 'arShoot') this.playAction('arShoot', undefined, 0.25);
      } else if (this.action === 'arShoot') this.action = null;
    }
    super.update(dt);
  }

  die() {
    if (this.dead) return;
    super.die();
    this.horse.dead = true;
    this.fallT = 0;
  }

  /** prende o avatar à sela (chamado ao fim da atualização da unidade) */
  protected syncAvatar() {
    const h = this.horse;
    h.root.position.copy(this.pos);
    h.root.rotation.y = this.yaw;
    const dt = this.lastDt;
    const yawRate = dt > 0 ? angDelta(this.yaw, this.lastYaw) / dt : 0;
    this.lastYaw = this.yaw;
    h.update(dt, this.speed, yawRate, (x, z) => this.world.heightAt(x, z));
    const av = this.avatar;
    const hipY = (av.rig.rest.get('hips')?.y ?? 0.95) * 0.98 * BALANCE.charScale;
    h.saddle(_p, _q);
    if (this.fallT >= 0) {
      // queda: escorrega da sela para o chão ao lado do cavalo
      this.fallT += dt;
      const k = Math.min(1, Math.max(0, (this.fallT - 0.5) / 0.9));
      const side = _v.set(1.2, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      const ground = new THREE.Vector3(this.pos.x + side.x, this.world.heightAt(this.pos.x + side.x, this.pos.z + side.z), this.pos.z + side.z);
      const seat = _p.clone().addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(_q), -hipY);
      av.root.position.lerpVectors(seat, ground, k * k);
      av.root.rotation.set(0, this.yaw, 0);
      this.reins.visible = false;
      return;
    }
    av.root.quaternion.copy(_q);
    av.root.position.copy(_p).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(_q), -hipY);
    // rédeas
    const bit = h.bit(new THREE.Vector3());
    const handL = av.inst.bones.get('grip_L'), handR = av.inst.bones.get('grip_R');
    const pos = this.reins.geometry.getAttribute('position') as THREE.BufferAttribute;
    h.root.updateWorldMatrix(true, false);
    const inv = h.root.matrixWorld.clone().invert();
    const b = bit.applyMatrix4(inv);
    const lh = handL ? handL.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv) : b;
    const rh = handR && this.mkind !== 'lightCav' && this.mkind !== 'horseArcher' ? handR.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv) : lh;
    pos.setXYZ(0, b.x + 0.08, b.y, b.z);
    pos.setXYZ(1, lh.x, lh.y, lh.z);
    pos.setXYZ(2, b.x - 0.08, b.y, b.z);
    pos.setXYZ(3, rh.x, rh.y, rh.z);
    pos.needsUpdate = true;
  }

  dispose() {
    this.horse.root.removeFromParent();
  }
}

/** cores do cavaleiro: aço e ouro na cavalaria pesada (armadura de placas) */
function riderTints<T extends { primary: THREE.Color; secondary: THREE.Color }>(t: T, kind: MountedKind): T {
  if (kind === 'heavyCav') {
    t.primary = new THREE.Color('#9aa0a8');
    t.secondary = new THREE.Color('#7a1c1a');
  }
  return t;
}

function angDelta(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
let RM: THREE.LineBasicMaterial | null = null;
const reinMat = () => (RM ??= new THREE.LineBasicMaterial({ color: 0x2a1a10 }));

/**
 * Cavalaria do reino: criação dos cavaleiros (avatar montado + cavalo), cavalos de transporte no
 * piquete do Estábulo, ordens de movimento com a marcha do grupo.
 */
export class CavalrySystem {
  readonly group = new THREE.Group();
  readonly riders: Rider[] = [];
  readonly packHorses: { horse: Horse; pos: THREE.Vector3; yaw: number; wander: number; target: THREE.Vector3 | null; speed: number }[] = [];
  private coat = 0;

  constructor(private g: Game) {
    this.group.name = 'cavalaria';
    g.scene.add(this.group);
    void patchMaterial;
    // gera as malhas dos cavalos aos poucos, fora do caminho do primeiro recrutamento
    const jobs: [number, boolean, number][] = [[0, false, 2], [0, false, 1], [0, false, 0], [2, true, 2], [2, true, 1], [2, true, 0]];
    const next = () => {
      const j = jobs.shift();
      if (!j) return;
      Horse.geometry(...j);
      setTimeout(next, 120);
    };
    setTimeout(next, 4000);
  }

  isRider(u: Unit): u is Rider {
    return u instanceof Rider;
  }

  private kingdomColor() {
    return this.g.kingdomColor;
  }

  spawn(kind: MountedKind | 'packHorse', at: THREE.Vector3, spot: THREE.Vector3, name: string) {
    if (kind === 'packHorse') {
      const h = new Horse(this.coat++, { blanket: new THREE.Color('#7a6a52'), pack: true });
      h.root.position.set(at.x, this.g.world.heightAt(at.x, at.z), at.z);
      this.group.add(h.root);
      this.packHorses.push({ horse: h, pos: h.root.position.clone(), yaw: 0, wander: 3, target: spot.clone(), speed: 0 });
      return null;
    }
    const base = MOUNTED[kind].base;
    const units = this.g.units;
    const av = new Avatar(this.g.characters, base, riderTints(units.tints(base), kind), (units as unknown as { eq: import('./Equipment').EquipmentMaterials }).eq, true);
    const blanket = this.kingdomColor().clone();
    const heavy = kind === 'heavyCav';
    const horse = new Horse(heavy ? [2, 5][this.coat++ % 2] : [0, 1, 3, 4, 5, 0][this.coat++ % 6], { blanket, barding: heavy ? this.kingdomColor().clone() : undefined, heavy });
    const r = new Rider(kind, av, this.g.nav, this.g.world, horse, this.kingdomColor());
    r.name = name;
    r.place(at.x, at.z, 0);
    r.combat = this.g.combat;
    r.ai = true;
    this.group.add(horse.root);
    units.group.add(av.root);
    units.units.push(r);
    this.riders.push(r);
    r.hold = spot.clone();
    r.commandMove(spot.x, spot.z);
    return r;
  }

  remove(u: Unit) {
    const i = this.riders.indexOf(u as Rider);
    if (i >= 0) this.riders.splice(i, 1);
    (u as Rider).dispose();
    this.g.units.remove(u);
  }

  moveRider(u: Unit, p: THREE.Vector3, cb?: () => void, speed?: number) {
    const r = u as Rider;
    r.target = null;
    r.march = null;
    const far = Math.hypot(p.x - r.pos.x, p.z - r.pos.z) > 18;
    const sp = speed ?? (far ? MOUNTED[r.mkind].trot * 1.5 : r.walkSpeed);
    r.moveTo(p.x, p.z, cb, { clip: `${r.prefix}${sp > 2.5 ? 'Run' : 'Walk'}`, speed: sp });
  }

  /** cavalos de transporte: pastam e caminham devagar pelo piquete; LOD dos cavalos pela distância */
  update(dt: number) {
    const cam = this.g.rts.camera.position;
    for (const r of this.riders) r.horse.setLod(cam.distanceTo(r.horse.root.position));
    for (const ph of this.packHorses) ph.horse.setLod(cam.distanceTo(ph.pos));
    for (const ph of this.packHorses) {
      ph.wander -= dt;
      if (ph.wander <= 0 && !ph.target) {
        ph.wander = 6 + Math.random() * 10;
        if (Math.random() < 0.4) ph.target = ph.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));
      }
      let want = 0;
      if (ph.target) {
        const d = Math.hypot(ph.target.x - ph.pos.x, ph.target.z - ph.pos.z);
        if (d < 0.4 || !this.g.nav.isFree(ph.target.x, ph.target.z)) ph.target = null;
        else {
          const yaw = Math.atan2(ph.target.x - ph.pos.x, ph.target.z - ph.pos.z);
          ph.yaw += angDelta(yaw, ph.yaw) * Math.min(1, dt * 2);
          want = 1.2;
        }
      }
      ph.speed += (want - ph.speed) * Math.min(1, dt * 2);
      ph.pos.x += Math.sin(ph.yaw) * ph.speed * dt;
      ph.pos.z += Math.cos(ph.yaw) * ph.speed * dt;
      ph.pos.y = this.g.world.heightAt(ph.pos.x, ph.pos.z);
      ph.horse.root.position.copy(ph.pos);
      ph.horse.root.rotation.y = ph.yaw;
      ph.horse.update(dt, ph.speed, 0, (x, z) => this.g.world.heightAt(x, z));
    }
  }

  /** modelo para a miniatura do menu */
  thumbObject(kind: MountedKind | 'packHorse'): THREE.Object3D {
    const grp = new THREE.Group();
    if (kind === 'packHorse') {
      const h = new Horse(1, { blanket: new THREE.Color('#7a6a52'), pack: true });
      h.update(0.016, 0, 0, () => 0);
      grp.add(h.root);
      return grp;
    }
    const base = MOUNTED[kind].base;
    const units = this.g.units;
    const av = new Avatar(this.g.characters, base, riderTints(units.tints(base), kind), (units as unknown as { eq: import('./Equipment').EquipmentMaterials }).eq, true);
    const heavy = kind === 'heavyCav';
    const horse = new Horse(heavy ? 2 : kind === 'lightCav' ? 0 : 5, { blanket: this.kingdomColor().clone(), barding: heavy ? this.kingdomColor().clone() : undefined, heavy });
    // terreno plano (y = 0) para a miniatura: mesma montagem da sela usada no jogo
    const flat = new Proxy(this.g.world, { get: (t, k) => (k === 'heightAt' ? () => 0 : Reflect.get(t, k)) });
    const r = new Rider(kind, av, this.g.nav, flat, horse, this.kingdomColor());
    grp.add(horse.root, av.root);
    r.place(0, 0, 0);
    av.play(`${r.prefix}Idle`, { fade: 0 });
    av.update(0.3, 5);
    (r as unknown as { syncAvatar(): void }).syncAvatar();
    av.update(0.01, 5);
    return grp;
  }
}
