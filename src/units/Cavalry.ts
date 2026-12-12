import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Soldier, SoldierKind } from './Soldier';
import { Avatar } from './Avatar';
import type { Unit } from './Unit';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import { Horse, type HorseModelId } from '../animals/HorseModel';
import { IMPORTED, type CharacterVariant } from './CharacterAssets';
import { patchMaterial } from '../render/Materials';
import { BALANCE } from '../config/balance';
import { counterMul } from '../config/counters';
import { cloak, greatHelm, lance } from './RiderGear';
import { plateShells } from './PlateShell';

export type MountedKind = 'lightCav' | 'heavyCav' | 'horseArcher';

/** Atributos da cavalaria (configuráveis). */
export const MOUNTED: Record<MountedKind, { base: SoldierKind; hp: number; dmg: number; reach: number; armor: number; trot: number; gallop: number }> = {
  // Reinos Rivais: marchas ~30 % mais rápidas (a cadência do cavalo segue a velocidade real: passada ÷ velocidade)
  lightCav: { base: 'swordsman', hp: 190, dmg: 24, reach: 2.2, armor: 0.1, trot: 4.7, gallop: 10.6 },
  heavyCav: { base: 'spearman', hp: 300, dmg: 34, reach: 3.0, armor: 0.3, trot: 4.2, gallop: 8.6 },
  horseArcher: { base: 'archer', hp: 160, dmg: 14, reach: 38, armor: 0.05, trot: 4.7, gallop: 9.9 },
};

/** cavalarias do reino com modelos realistas importados (cavaleiro sentado + cavalo com arreios próprios) */
export const IMPORTED_CAV: Partial<Record<MountedKind, { rider: CharacterVariant; horse: HorseModelId }>> = {
  lightCav: { rider: 'cav_leve', horse: 'horse_lc' },
  heavyCav: { rider: 'cav_pesada', horse: 'horse_hc' },
  horseArcher: { rider: 'cav_arqueiro', horse: 'horse_ha' },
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
  private trampleCd = 0;
  private fallT = -1;
  private reins: Reins;
  private plate: ReturnType<typeof plateShells> | null = null;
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
    // corpo do cavalo: cápsula ao longo do rumo (separação e distância de golpe)
    this.bodyHalf = 0.85;
    this.bodyR = 0.5;
    // inércia de um animal de 500 kg: acelera e freia aos poucos, gira no lugar devagar
    this.accel = 2.4;
    this.brake = 6;
    this.turnMaxIdle = 1.6;
    const M = MOUNTED[mkind];
    this.hp = this.maxHp = M.hp;
    // atributos montados (não os do soldado a pé de mesma arma)
    this.stat = { ...this.stat, dmg: M.dmg, reach: M.reach, aggro: mkind === 'horseArcher' ? this.stat.aggro : 30 };
    if (mkind === 'horseArcher') this.stat.range = M.reach;
    // carga: a cavalaria de choque chega a galope; a ligeira reduz perto do alvo para o corte
    this.runDist = 0;
    this.useSlots = false;
    // o tranco no cavaleiro é raro (o cavalo recua/empina): a pé, cada golpe interrompe o ataque
    this.hitReact = 0.3;
    this.walkSpeed = 2.1;
    this.runSpeed = MOUNTED[mkind].gallop;
    this.moveSpeed = 2.1;
    // equipamento conforme a referência: capa carmesim, elmo de chapéu (ligeira/arqueiro),
    // armadura de placas com elmo fechado, penacho e lança com flâmula (pesada)
    const eq = avatar.equipment;
    if (IMPORTED.has(avatar.variant)) {
      // malha realista: elmo, capa e roupas já vêm no modelo; só a arma do jogo (a mão esquerda leva as rédeas)
      avatar.equip('shield', null, 'leftArm');
      avatar.equip('helmet', null, 'head');
      avatar.equip('scabbard', null, 'hip');
      // arqueiro: o estojo de couro do modelo ocupa as costas (a aljava do jogo atravessaria o estojo)
      if (mkind === 'horseArcher') avatar.equip('quiver', null, 'back');
      if (mkind === 'heavyCav') avatar.attachObject('main', lance(eq), 'lance');
    } else if (mkind === 'heavyCav') {
      avatar.attachObject('helmet', greatHelm(eq), 'head');
      this.plate = plateShells(avatar.inst.lods, avatar.rig);
      avatar.attachObject('main', lance(eq), 'lance');
    } else {
      avatar.equip('helmet', 'helmetKettle', 'head');
      avatar.attachObject('cloak', cloak(kingdom, mkind === 'horseArcher'), 'cloak');
      if (mkind === 'lightCav') avatar.equip('shield', null, 'leftArm');
    }
    // rédeas: correias de couro do freio às mãos
    this.reins = new Reins();
    horse.root.add(this.reins.mesh);
  }

  get alive() {
    return !this.dead;
  }

  /** o alvo fica à direita (sabre) ou ligeiramente à direita da cabeça do cavalo (lança) */
  protected get engageRel() {
    return this.mkind === 'lightCav' ? -0.9 : this.mkind === 'heavyCav' ? -0.22 : 0;
  }

  /** aproximação de lado: chega com o alvo no lado do golpe, sem precisar girar o cavalo no lugar */
  protected approachPoint(tp: THREE.Vector3, d: number, reach: number, out: THREE.Vector3) {
    if (this.mkind === 'horseArcher') return super.approachPoint(tp, d, reach, out);
    const h = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z) - this.engageRel * Math.min(1, 6 / Math.max(d, 1));
    const r = reach * 0.85;
    const a = h + this.engageRel;
    out.set(tp.x - Math.sin(a) * r, 0, tp.z - Math.cos(a) * r);
    // de longe: carga que atravessa — o destino fica além do alvo, o golpe sai na passagem
    if (d > 7) {
      const bx = out.x + Math.sin(h) * 10, bz = out.z + Math.cos(h) * 10;
      if (this.nav.isFree(bx, bz)) out.set(bx, 0, bz);
    }
    return out;
  }

  /** passo × galope pela velocidade real (com histerese) — o clipe nunca é um galope em câmera lenta */
  protected pickMoveClip() {
    const m = /^(sw|sp|ar)(Walk|Run)$/.exec(this.moveClip);
    if (!m) return;
    // segue a marcha do cavalo: passo e trote têm dois tempos por passada (clipe Walk), o galope um (Run)
    const k = this.horse.gait;
    if (m[2] === 'Run' && k < 1.3) this.moveClip = `${m[1]}Walk`;
    else if (m[2] === 'Walk' && k > 1.5) this.moveClip = `${m[1]}Run`;
  }

  /** o corpo do cavaleiro acompanha o compasso das passadas do cavalo, não só a velocidade */
  protected locoScale(clipSpeed: number) {
    const dur = this.avatar.clipDuration(this.moveClip);
    if (!dur || this.horse.cycleHz <= 0) return super.locoScale(clipSpeed);
    return Math.min(2.2, Math.max(0.35, this.horse.cycleHz * dur));
  }

  /** tempo parado em corpo a corpo (s) */
  private meleeT = 0;

  /** sai a galope para longe de (x, z): reto e, se bloqueado, em diagonal */
  private rideAway(x: number, z: number, dist: number, speedK: number) {
    let ax = this.pos.x - x, az = this.pos.z - z;
    const l = Math.hypot(ax, az) || 1;
    ax /= l;
    az /= l;
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {
      const cs = Math.cos(turn), sn = Math.sin(turn);
      const dx = ax * cs - az * sn, dz = ax * sn + az * cs;
      const px = this.pos.x + dx * dist, pz = this.pos.z + dz * dist;
      if (this.nav.isFree(px, pz) && this.moveTo(px, pz, undefined, { clip: `${this.prefix}Run`, speed: this.runSpeed * speedK })) return true;
    }
    return false;
  }

  /** passagem depois da estocada a galope (s): segue em frente antes de virar para nova carga */
  private passT = 0;
  /** afastamento do arqueiro montado (s) */
  private kiteT = 0;

  protected think(dt: number) {
    if (this.passT > 0) {
      this.passT -= dt;
      if (this.passT > 0) return;
    }
    if (this.kiteT > 0) {
      this.kiteT -= dt;
      if (this.kiteT > 0 && this.moving) return;
    }
    const c = this.combat;
    if (this.ai && c && !this.dead && this.stunT <= 0 && this.retreatT <= 0) {
      // golpe na passagem: a lança em riste (pesada) ou o sabre de lado (ligeira) acertam a galope
      // e o cavalo segue em frente antes de virar para nova carga
      const t = this.target;
      const heavy = this.mkind === 'heavyCav';
      if (this.mkind !== 'horseArcher' && !this.action && this.speed > (heavy ? 4.2 : 3.5) && t?.alive && t.targetKind === 'unit') {
        const tp = t.aimPoint(_v);
        // posição do alvo no referencial do cavalo (frente / direita) e antecipação: o impacto do
        // clipe sai ~0,5 s depois, quando o cavalo já avançou alguns metros
        const dx = tp.x - this.pos.x, dz = tp.z - this.pos.z;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const fwd = dx * fx + dz * fz, right = dz * fx - dx * fz; // +X local = esquerda do cavaleiro
        const lead = this.speed * (heavy ? 0.53 : 0.65);
        const hit = heavy
          ? fwd > lead + 0.5 && fwd < lead + 3.5 && right > -0.6 && right < 1.6
          : fwd > lead - 1.2 && fwd < lead + 1.2 && right > 0.5 && right < this.stat.reach + 0.6;
        if (hit) {
          const f = 14;
          const ax = this.pos.x + Math.sin(this.yaw) * f, az = this.pos.z + Math.cos(this.yaw) * f;
          if (this.nav.isFree(ax, az)) this.moveTo(ax, az, undefined, { clip: `${this.prefix}Run`, speed: this.runSpeed });
          this.playAction(heavy ? 'spThrust' : 'swAttackH', () => (this.action = null), 0.15);
          this.passT = heavy ? 1.7 : 1.5;
          return;
        }
      }
      // corpo a corpo parado tira a vantagem do cavalo: depois de alguns segundos, sai a galope
      // para tomar distância e carregar de novo (ligeira mais cedo, pesada aguenta mais)
      if (this.mkind !== 'horseArcher' && t?.alive && this.speed < 2 && t.targetKind === 'unit') {
        const tp = t.aimPoint(_v);
        if (Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z) < 5) this.meleeT += dt;
        else this.meleeT = Math.max(0, this.meleeT - dt);
        if (this.meleeT > (this.mkind === 'lightCav' ? 3 : 5) && !this.action) {
          this.meleeT = 0;
          if (this.rideAway(tp.x, tp.z, 20, 1)) {
            this.passT = 2.6;
            return;
          }
        }
      } else if (this.speed > 3) this.meleeT = 0;
      // arqueiro montado: mantém distância da infantaria (atira enquanto se afasta)
      if (this.mkind === 'horseArcher') {
        const e = c.nearestEnemy(this, 11);
        if (e && e.targetKind === 'unit' && (e as unknown as Soldier).kind !== 'archer') {
          const ep = e.aimPoint(_v);
          if (this.rideAway(ep.x, ep.z, 18, 0.8)) {
            this.kiteT = 2.2;
            return;
          }
        }
      }
    }
    super.think(dt);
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
    // raio de giro: a galope o cavalo faz curvas abertas
    this.turnMax = Math.min(2.2, 11 / Math.max(this.speed, 1));
    this.strikeSlack = this.speed * (this.mkind === 'heavyCav' ? 0.6 : 0.3);
    // arqueiro montado: dispara em movimento quando há alvo ao alcance
    // atira para o lado em que o alvo está — à frente, aos lados ou para trás (tiro parto)
    if (this.mkind === 'horseArcher' && this.ai && this.moving && this.combat && !this.dead) {
      const t = this.combat.nearestEnemy(this, MOUNTED.horseArcher.reach);
      if (t) {
        this.target = t;
        const tp = t.aimPoint(_v);
        const rel = angDelta(Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z), this.yaw);
        const clip = Math.abs(rel) < 0.6 ? 'arShoot' : Math.abs(rel) > 2.1 ? 'arShootB' : rel > 0 ? 'arShootL' : 'arShootR';
        if (!this.action?.startsWith('arShoot')) this.playAction(clip, () => (this.action = null), 0.25);
      } else if (this.action?.startsWith('arShoot')) this.action = null;
    }
    // carga: a cavalaria de choque atropela quem está à frente (dano pesado, sem defesa)
    this.trampleCd -= dt;
    if (this.mkind !== 'horseArcher' && this.combat && !this.dead && this.speed > 4.2 && this.trampleCd <= 0) {
      const t = this.combat.nearestEnemy(this, 2.4);
      if (t && t.alive && t.targetKind === 'unit') {
        const tp = t.aimPoint(_v);
        const rel = angDelta(Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z), this.yaw);
        if (Math.abs(rel) < 0.7) {
          this.trampleCd = 0.7;
          const sp = t as unknown as Soldier;
          // lanceiro firme (parado ou quase, de frente para a carga): a lança firmada no chão detém o cavalo —
          // sem atropelo, o cavaleiro leva o golpe da haste e o cavalo empina e perde o embalo
          const braced = sp.kind === 'spearman' && !sp.mounted && !sp.dead && sp.speed < 1.2 && Math.abs(angDelta(Math.atan2(this.pos.x - sp.pos.x, this.pos.z - sp.pos.z), sp.yaw)) < 1.3;
          if (braced) {
            this.hit(sp.stat.dmg * Soldier.atkMul(sp) * counterMul(sp, this) * 1.3, sp.pos, { by: sp, heavy: true } as never);
            this.horse.react('rear');
            this.speed *= 0.3;
            if (!sp.action || sp.action.endsWith('Idle') || sp.action === 'spCombat') sp.playAction('spThrust', () => (sp.action = null), 0.1);
          } else {
            t.hit(MOUNTED[this.mkind].dmg * (this.mkind === 'heavyCav' ? 1.6 : 1.1) * counterMul(this, t), this.pos, { heavy: true, by: this } as never);
            if (this.mkind === 'heavyCav' && Math.random() < 0.35) this.horse.react('rear');
          }
          this.combat.sfx.clash(this.pos.x, this.pos.z);
        }
      }
    }
    // deslocamento scriptado (rampa, convés): o cavalo anda na velocidade real do trajeto
    const tr = this.transfer;
    if (tr) {
      const a = tr.from(), b = tr.to();
      this.speed = Math.hypot(b.x - a.x, b.z - a.z) / Math.max(0.1, tr.dur);
    } else if (this.carrier) this.speed = this.deckSpeed;
    super.update(dt);
  }

  /** golpe recebido: o cavalo recua (ou empina com golpes fortes) e o cavaleiro sente o tranco */
  hit(damage: number, from: THREE.Vector3, opts: { fire?: boolean; point?: THREE.Vector3; heavy?: boolean } = {}) {
    // a armadura da montaria entra na tabela de vantagens (config/counters: armadura por classe)
    super.hit(damage, from, opts);
    if (this.dead) return;
    this.horse.react(damage > 22 || (opts.heavy && Math.random() < 0.5) || (this.speed < 0.5 && Math.random() < 0.12) ? 'rear' : 'flinch');
  }

  playAction(name: string, then?: () => void, fade = 0.25, timeScale = 1) {
    super.playAction(name, then, fade, timeScale);
    // o cavalo acompanha o golpe por cima da cavalaria ligeira (às vezes empina parado)
    if (name === 'swAttackV' && this.speed < 0.5 && Math.random() < 0.25) this.horse.react('rear');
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
    // a bordo ou numa rampa/prancha: os cascos apoiam no piso que a unidade pisa (convés, tábuas)
    const onBoard = !!(this.carrier || this.transfer);
    h.update(dt, this.speed, yawRate, (x, z) => (onBoard ? this.pos.y : this.world.groundAt(x, z)));
    const av = this.avatar;
    const hipY = (av.rig.rest.get('hips')?.y ?? 0.95) * 0.98 * BALANCE.charScale;
    h.saddle(_p, _q);
    if (this.fallT >= 0) {
      // queda: escorrega da sela para o chão ao lado do cavalo
      this.fallT += dt;
      const k = Math.min(1, Math.max(0, (this.fallT - 0.5) / 0.9));
      const side = _v.set(1.2, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      const ground = new THREE.Vector3(this.pos.x + side.x, this.world.groundAt(this.pos.x + side.x, this.pos.z + side.z), this.pos.z + side.z);
      const seat = _p.clone().addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(_q), -hipY);
      av.root.position.lerpVectors(seat, ground, k * k);
      av.root.rotation.set(0, this.yaw, 0);
      this.reins.mesh.visible = false;
      return;
    }
    this.plate?.sync();
    av.root.quaternion.copy(_q);
    av.root.position.copy(_p).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(_q), -hipY);
    // rédeas
    const bit = h.bit(new THREE.Vector3());
    const handL = av.inst.bones.get('grip_L'), handR = av.inst.bones.get('grip_R');
    h.root.updateWorldMatrix(true, false);
    const inv = h.root.matrixWorld.clone().invert();
    const b = bit.applyMatrix4(inv);
    const lh = handL ? handL.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv) : b;
    // rédeas sempre na mão esquerda (a direita leva a lança)
    const twoHands = false;
    const rh = handR && twoHands ? handR.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv) : lh;
    this.reins.update(b, lh, rh, h.neckTop(new THREE.Vector3()).applyMatrix4(inv));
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
let RM: THREE.MeshStandardMaterial | null = null;
const reinMat = () => (RM ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0x3e2412, roughness: 0.55, side: THREE.DoubleSide }), {}) as THREE.MeshStandardMaterial);

/**
 * Rédeas: duas correias de couro chatas (2 cm × 4 mm) que saem das argolas do freio, passam junto
 * ao pescoço e chegam às mãos com uma leve barriga (catenária). Seção em losango achatado para ter
 * volume visível de qualquer ângulo. Atualizadas a cada quadro no referencial do cavalo.
 */
export class Reins {
  static readonly N = 14;
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nrm: THREE.BufferAttribute;
  constructor() {
    const N = Reins.N;
    const g = new THREE.BufferGeometry();
    // 2 rédeas × N pontos × 4 vértices da seção
    this.pos = new THREE.BufferAttribute(new Float32Array(2 * N * 4 * 3), 3);
    this.nrm = new THREE.BufferAttribute(new Float32Array(2 * N * 4 * 3), 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('normal', this.nrm);
    const idx: number[] = [];
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < N - 1; i++)
        for (let k = 0; k < 4; k++) {
          const a = (r * N + i) * 4 + k, b = (r * N + i) * 4 + ((k + 1) % 4);
          idx.push(a, a + 4, b, b, a + 4, b + 4);
        }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, reinMat());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  update(bit: THREE.Vector3, lh: THREE.Vector3, rh: THREE.Vector3, neck: THREE.Vector3) {
    const N = Reins.N;
    const p = new THREE.Vector3(), t = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(), prev = new THREE.Vector3();
    for (let r = 0; r < 2; r++) {
      const sd = r === 0 ? 1 : -1;
      const a = new THREE.Vector3(bit.x + sd * 0.075, bit.y, bit.z);
      const hand = r === 0 ? lh : rh;
      const e = hand.clone().add(new THREE.Vector3(sd * 0.02, 0, 0));
      // ponto de apoio ao lado do pescoço: a rédea acompanha a curva do pescoço
      const m = new THREE.Vector3(neck.x + sd * 0.11, neck.y + 0.02, neck.z);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        // Bézier quadrática freio → pescoço → mão, com barriga suave
        const q0 = a.clone().lerp(m, u), q1 = m.clone().lerp(e, u);
        const c = q0.lerp(q1, u);
        c.y -= 0.05 * Math.sin(u * Math.PI);
        pts.push(c);
      }
      for (let i = 0; i < N; i++) {
        p.copy(pts[i]);
        t.copy(pts[Math.min(N - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
        // largura na horizontal, perpendicular à correia
        w.set(-t.z, 0, t.x).normalize();
        if (w.lengthSq() < 1e-6) w.set(1, 0, 0);
        up.crossVectors(t, w).normalize();
        const hw = 0.011, ht = 0.0025;
        const sec = [w.clone().multiplyScalar(hw), up.clone().multiplyScalar(ht), w.clone().multiplyScalar(-hw), up.clone().multiplyScalar(-ht)];
        const nr = [w, up, w.clone().negate(), up.clone().negate()];
        for (let k = 0; k < 4; k++) {
          const vi = (r * N + i) * 4 + k;
          prev.copy(p).add(sec[k]);
          this.pos.setXYZ(vi, prev.x, prev.y, prev.z);
          const nn = nr[k].clone().add(nr[(k + 1) % 4].clone().multiplyScalar(0.3)).normalize();
          this.nrm.setXYZ(vi, nn.x, nn.y, nn.z);
        }
      }
    }
    this.pos.needsUpdate = true;
    this.nrm.needsUpdate = true;
  }
}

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

  /**
   * `opts.faction`/`opts.color`: cavaleiros de outra facção (País do Vento) — fora da lista do reino
   * (contagem do exército, seleção); o dono cuida do LOD do cavalo.
   */
  spawn(kind: MountedKind | 'packHorse', at: THREE.Vector3, spot: THREE.Vector3, name: string, opts?: { faction: import('../combat/Targets').FactionId; color: THREE.Color }) {
    if (kind === 'packHorse') {
      const h = new Horse(this.coat++, { blanket: new THREE.Color('#7a6a52'), pack: true, model: 'horse_ha_bare' });
      h.root.position.set(at.x, this.g.world.groundAt(at.x, at.z), at.z);
      this.group.add(h.root);
      this.packHorses.push({ horse: h, pos: h.root.position.clone(), yaw: 0, wander: 3, target: spot.clone(), speed: 0 });
      return null;
    }
    const base = MOUNTED[kind].base;
    const units = this.g.units;
    const imp = IMPORTED_CAV[kind];
    const av = new Avatar(this.g.characters, imp?.rider ?? base, riderTints(units.tints(base), kind), (units as unknown as { eq: import('./Equipment').EquipmentMaterials }).eq, true);
    const col = opts?.color ?? this.kingdomColor();
    const blanket = col.clone();
    const heavy = kind === 'heavyCav';
    const horse = new Horse(heavy ? [2, 5][this.coat++ % 2] : [0, 1, 3, 4, 5, 0][this.coat++ % 6], { blanket, barding: heavy ? col.clone() : undefined, heavy, model: imp?.horse });
    const r = new Rider(kind, av, this.g.nav, this.g.world, horse, col);
    if (opts) r.faction = opts.faction;
    r.name = name;
    r.place(at.x, at.z, 0);
    r.combat = this.g.combat;
    r.ai = true;
    this.group.add(horse.root);
    units.group.add(av.root);
    units.units.push(r);
    if (!opts) this.riders.push(r);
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
    const cam = this.g.camera.position;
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
      ph.pos.y = this.g.world.groundAt(ph.pos.x, ph.pos.z);
      ph.horse.root.position.copy(ph.pos);
      ph.horse.root.rotation.y = ph.yaw;
      ph.horse.update(dt, ph.speed, 0, (x, z) => this.g.world.groundAt(x, z));
    }
  }

  /** modelo para a miniatura do menu */
  /**
   * Miniatura (e quadros de pré-visualização): `pose` posiciona o cavaleiro num instante de um clipe
   * e pode fazer o cavalo reagir/andar.
   */
  thumbObject(kind: MountedKind | 'packHorse', pose?: { clip: string; t: number; react?: 'rear' | 'flinch'; reactT?: number; speed?: number }): THREE.Object3D {
    const grp = new THREE.Group();
    if (kind === 'packHorse') {
      const h = new Horse(1, { blanket: new THREE.Color('#7a6a52'), pack: true, model: 'horse_ha_bare' });
      h.update(0.016, 0, 0, () => 0);
      grp.add(h.root);
      return grp;
    }
    const base = MOUNTED[kind].base;
    const units = this.g.units;
    const imp = IMPORTED_CAV[kind];
    const av = new Avatar(this.g.characters, imp?.rider ?? base, riderTints(units.tints(base), kind), (units as unknown as { eq: import('./Equipment').EquipmentMaterials }).eq, true);
    const heavy = kind === 'heavyCav';
    const horse = new Horse(heavy ? 2 : kind === 'lightCav' ? 0 : 5, { blanket: this.kingdomColor().clone(), barding: heavy ? this.kingdomColor().clone() : undefined, heavy, model: imp?.horse });
    // terreno plano (y = 0) para a miniatura: mesma montagem da sela usada no jogo
    const flat = new Proxy(this.g.world, { get: (t, k) => (k === 'heightAt' || k === 'groundAt' ? () => 0 : Reflect.get(t, k)) });
    const r = new Rider(kind, av, this.g.nav, flat, horse, this.kingdomColor());
    grp.add(horse.root, av.root);
    r.place(0, 0, 0);
    av.play(pose?.clip ?? `${r.prefix}Idle`, { fade: 0 });
    const sync = () => (r as unknown as { syncAvatar(): void }).syncAvatar();
    const priv = r as unknown as { lastDt: number; speed: number };
    if (pose) {
      // avança o cavalo (marcha/reação) e o clipe até o instante pedido
      if (pose.react) horse.react(pose.react);
      const steps = Math.max(1, Math.round((pose.reactT ?? pose.t) / (1 / 30)));
      for (let i = 0; i < steps; i++) {
        priv.lastDt = 1 / 30;
        priv.speed = pose.speed ?? 0;
        horse.update(1 / 30, pose.speed ?? 0, 0, () => 0);
      }
      priv.lastDt = 0;
      av.update(pose.t, 5);
    } else av.update(0.3, 5);
    sync();
    av.update(0.01, 5);
    return grp;
  }
}
