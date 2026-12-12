import * as THREE from 'three';
import { Inventory } from './Inventory';
import { Soldier } from '../units/Soldier';
import { Unit, angDiff } from '../units/Unit';
import type { Avatar } from '../units/Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import type { Target, HitOpts } from '../combat/Targets';
import { Diplomacy } from '../combat/Factions';
import { damp, clamp } from '../utils/math';
import type { ChampionDef, ChampionKit } from './ChampionDef';
import { HERO } from './HeroConfig';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

/** ordem do modo estratégico */
export type HeroOrder =
  | { kind: 'defend'; at: THREE.Vector3 }
  | { kind: 'patrol'; a: THREE.Vector3; b: THREE.Vector3; leg: 0 | 1 }
  | { kind: 'follow'; squad: Soldier[] }
  | { kind: 'attack'; at: THREE.Vector3; target: Target | null }
  | { kind: 'hold'; at: THREE.Vector3 }
  | { kind: 'home' };

/** comando do jogador neste quadro (modo guerreiro) */
export interface HeroInput {
  /** direção desejada no mundo (x, z), comprimento 0..1 = intensidade do joystick */
  mx: number;
  mz: number;
  /** guarda (botão mantido) */
  block: boolean;
}

type Mode = 'free' | 'shoot' | 'attack' | 'block' | 'dodge' | 'jump' | 'hit' | 'stun' | 'ability' | 'down' | 'rise' | 'wounded' | 'healing';

export type Foe = Target & { pos: THREE.Vector3; radius: number };

/**
 * Campeão elemental (herói): um guerreiro único, controlável em terceira pessoa ou comandado no
 * modo estratégico. Herda do Soldado a integração com combate, diplomacia, salvamento e seleção,
 * mas tem locomoção própria (direcional, com aceleração), combo de três golpes com contato real,
 * guarda que gasta fôlego, esquivas com deslocamento físico, reações, atordoamento e
 * incapacitação (cai, levanta-se ferido e recupera-se no Salão Real — sem morte permanente).
 * Atributos: Vitalidade (hp), Energia Elemental e Resistência Física.
 */
export class Champion extends Soldier {
  readonly kit: ChampionKit;
  /** itens carregados (couro dos lobos abatidos etc.) */
  readonly inventory = new Inventory();
  /** fora da seleção militar e do exército comum */
  readonly isChampion = true;
  readonly S: ChampionDef['stats'];
  /** jogador no controle (modo guerreiro) */
  controlled = false;
  input: HeroInput = { mx: 0, mz: 0, block: false };
  energy: number;
  stamina: number;
  maxEnergy: number;
  maxStamina: number;
  mode: Mode = 'free';
  protected modeT = 0;
  /** golpe do combo em curso (0..2) e próximo pedido (buffer) */
  combo = 0;
  private queued = false;
  private chainOpen = false;
  private comboReset = 0;
  /** tempo desde o último dano causado/recebido (regeneração fora de combate) */
  calmT = 99;
  /** invulnerável (esquiva) */
  protected iframes = 0;
  private dodgeDir = new THREE.Vector2();
  /** pulo: fase, velocidade vertical e altura (o corpo sai do chão; pés só voltam ao relevo na aterrissagem) */
  private jumpPhase: 'prep' | 'air' | 'land' = 'prep';
  private vy = 0;
  private dodgeDone = 0;
  /** guarda quebrada: sem bloquear até recuperar parte do fôlego */
  private guardBroken = 0;
  /** velocidade atual no chão (vetor) e taxa de giro (para inclinações) */
  readonly vel = new THREE.Vector2();
  private turnRate = 0;
  private lastYaw = 0;
  private lean = { pitch: 0, roll: 0 };
  /** IA */
  order: HeroOrder = { kind: 'home' };
  private aiT = 0;
  private aiBlock = 0;
  /** autorização da suprema pelo jogador (ponto de impacto) */
  ultOrder: THREE.Vector3 | null = null;
  /** recuperação no Salão Real */
  recoverT = 0;
  /** ponto do Salão Real (ou do Porto) para recuperar-se; injetado pelo sistema */
  home: () => THREE.Vector3 = () => this.pos.clone();
  /** inimigos ao alcance (unidades e criaturas), injetado pelo sistema */
  foes: (r: number) => Foe[] = () => [];
  /** eventos para a interface/efeitos */
  onHitLanded?: (t: Target, p: THREE.Vector3, heavy: boolean) => void;
  onDown?: () => void;
  onRecovered?: () => void;
  /** ferramenta de alvo travado (strafe) */
  lock: Foe | null = null;
  /** rumo de mira imposto (arco): o corpo encara este rumo e anda de lado/para trás */
  aimYaw: number | null = null;
  /** multiplicadores do equipamento: velocidade dos golpes, dano e fração do dano absorvida pela armadura */
  atkSpeed = 1;
  dmgMul = 1;
  armor = 0;
  /** guarda: fração do dano que passa e fôlego gasto por golpe aparado (escudos mudam isto) */
  guardLeak = () => this.S.blockLeak;
  guardCost = () => this.S.staminaCost.blockPerHit;

  constructor(readonly def: ChampionDef, avatar: Avatar, nav: NavGrid, world: WorldMap) {
    super('swordsman', avatar, nav, world);
    this.S = def.stats;
    // equipamento próprio (o soldado-base vestiria espada/escudo/elmo do reino)
    avatar.equip('shield', null, 'leftArm');
    avatar.equip('helmet', null, 'head');
    avatar.equip('scabbard', null, 'hip');
    avatar.equip('main', def.sword, 'rightFist');
    this.swordKind = 'sword';
    this.idleClip = `${def.clips}Idle`;
    this.moveClip = `${def.clips}Walk`;
    this.hp = this.maxHp = this.S.vitality;
    this.energy = this.maxEnergy = this.S.energy;
    this.stamina = this.maxStamina = this.S.stamina;
    this.stat = { ...this.stat, hp: this.S.vitality, dmg: this.S.combo[0].dmg, reach: this.S.combo[0].reach, block: 0, aggro: HERO.ai.aggro };
    this.walkSpeed = this.S.walkSpeed;
    this.runSpeed = this.S.runSpeed;
    this.radius = 0.42;
    this.kit = def.kit(this);
    avatar.onEvent = (n, c) => this.heroAnim(n, c);
    avatar.post = () => this.postPose();
    this.lastYaw = this.yaw;
  }

  get alive() {
    return !this.dead && this.mode !== 'down' && this.mode !== 'rise' && this.mode !== 'wounded' && this.mode !== 'healing';
  }
  /** incapacitado (caído ou a caminho/no Salão) */
  get incapacitated() {
    return this.mode === 'down' || this.mode === 'rise' || this.mode === 'wounded' || this.mode === 'healing';
  }
  get prefixH() {
    return this.def.clips;
  }
  protected clip(n: string) {
    return this.def.clips + n;
  }
  get stateLabel() {
    switch (this.mode) {
      case 'down':
      case 'rise':
        return 'Incapacitado';
      case 'wounded':
        return 'Ferido — a caminho do Salão Real';
      case 'healing':
        return `Recuperando-se no Salão Real (${Math.ceil(this.recoverT)} s)`;
      case 'stun':
        return 'Atordoado';
      default:
        if (this.controlled) return 'Sob seu comando';
        // mesma regra da IA: pouca vitalidade (e ordem que não seja manter posição) = recuo
        if (this.hp < this.maxHp * HERO.ai.retreatHp && this.order.kind !== 'hold') return 'Recuando para o Salão Real';
        return this.target ? 'Em combate' : ORDER_LABEL[this.order.kind];
    }
  }

  // ================================================================== recursos
  spendStamina(n: number) {
    if (this.stamina < n * 0.5) return false;
    this.stamina = Math.max(0, this.stamina - n);
    return true;
  }
  spendEnergy(n: number) {
    if (this.energy < n) return false;
    this.energy -= n;
    return true;
  }
  private regen(dt: number) {
    const R = this.S.regen;
    const calm = this.calmT > R.calm ? 1 : 0;
    const k = (a: number[]) => a[0] + (a[1] - a[0]) * calm;
    if (!this.incapacitated) this.hp = Math.min(this.maxHp, this.hp + k(R.vitality) * dt);
    this.energy = Math.min(this.maxEnergy, this.energy + k(R.energy) * dt * Champion.energyMul);
    // fôlego: não volta enquanto corre, guarda ou golpeia
    const busy = this.mode === 'block' || this.mode === 'attack' || this.mode === 'dodge' || (this.mode === 'free' && this.vel.length() > this.walkSpeed * 1.3);
    if (!busy) this.stamina = Math.min(this.maxStamina, this.stamina + k(R.stamina) * dt);
  }
  /** melhoria do Pergaminho do Raio (regeneração da energia) */
  static energyMul = 1;

  // ================================================================== ações do jogador (e da IA)
  /** pode agir agora (não caído, atordoado, esquivando, usando habilidade) */
  get free() {
    return !this.dead && (this.mode === 'free' || this.mode === 'block') && !this.kit.busy && this.stunT <= 0;
  }

  /** golpe: começa o combo ou encadeia o próximo */
  attack() {
    if (this.dead || this.incapacitated || this.stunT > 0 || this.kit.busy) return false;
    if (this.mode === 'attack') {
      this.queued = true;
      if (this.chainOpen) this.nextStrike();
      return true;
    }
    if (this.mode !== 'free' && this.mode !== 'block') return false;
    if (this.comboReset <= 0) this.combo = -1;
    return this.nextStrike(true);
  }
  private nextStrike(fresh = false) {
    const i = fresh ? (this.combo + 1) % 3 : this.combo + 1;
    if (i > 2) return false;
    const cost = this.S.staminaCost.attack[i];
    if (!this.spendStamina(cost)) {
      this.queued = false;
      return false;
    }
    this.combo = i;
    this.queued = false;
    this.chainOpen = false;
    this.mode = 'attack';
    this.modeT = 0;
    this.stop();
    this.assistAim(this.S.combo[i].reach + 1.6);
    const name = this.clip(`Atk${i + 1}`);
    this.playAction(name, () => {
      if (this.action === name) this.toFree();
      this.comboReset = this.S.comboWindow;
    }, i ? 0.1 : 0.14, this.atkSpeed);
    return true;
  }

  /** mira assistida discreta: corrige o rumo para o inimigo no cone à frente (ou da direção pedida) */
  assistAim(range = this.S.assist.range, wantYaw?: number) {
    const A = this.S.assist;
    const base = wantYaw ?? (Math.hypot(this.input.mx, this.input.mz) > 0.2 && this.controlled ? Math.atan2(this.input.mx, this.input.mz) : this.yaw);
    let best: Foe | null = null, bs = Infinity;
    for (const f of this.foes(range)) {
      const d = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z);
      const a = Math.abs(angDiff(Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z), base));
      if (a > A.cone && d > 1.6) continue;
      const s = d + a * 2.5;
      if (s < bs) {
        bs = s;
        best = f;
      }
    }
    let yaw = base;
    if (best) {
      const want = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
      yaw = base + clamp(angDiff(want, base), -A.cone, A.cone);
      this.target = best;
    }
    // gira imediatamente parte do caminho (o resto, suave)
    const d = angDiff(yaw, this.yaw);
    this.yaw += clamp(d, -A.turn, A.turn);
    this.yawGoal = yaw;
    return best;
  }

  /** guarda (mantida) */
  setBlock(on: boolean) {
    if (on) {
      if (this.mode !== 'free' || this.kit.busy || this.guardBroken > 0 || this.stamina < 4 || this.stunT > 0) return;
      this.mode = 'block';
      this.stop();
      this.playAction(this.clip('BlockIn'), () => {
        if (this.mode === 'block') this.playAction(this.clip('Block'), undefined, 0.1);
      }, 0.1);
    } else if (this.mode === 'block') this.toFree();
  }

  /** esquiva na direção (mundo) pedida; sem direção = para trás */
  dodge(dx = 0, dz = 0) {
    if (this.dead || this.incapacitated || this.stunT > 0 || this.kit.busy) return false;
    if (this.mode !== 'free' && this.mode !== 'block' && !(this.mode === 'attack' && this.chainOpen)) return false;
    if (!this.spendStamina(this.S.staminaCost.dodge)) return false;
    let l = Math.hypot(dx, dz);
    if (l < 0.2) {
      dx = -Math.sin(this.yaw);
      dz = -Math.cos(this.yaw);
      l = 1;
    }
    dx /= l;
    dz /= l;
    // clipe pelo lado em relação ao rumo (frente vira esquiva lateral para o lado mais próximo)
    const rel = angDiff(Math.atan2(dx, dz), this.yaw);
    const side = Math.abs(rel) > 2.3 ? 'B' : rel > 0 ? 'L' : 'R';
    this.dodgeDir.set(dx, dz);
    this.dodgeDone = 0;
    this.iframes = this.S.dodge.iframes;
    this.mode = 'dodge';
    this.modeT = 0;
    this.stop();
    const name = this.clip('Dodge' + side);
    this.playAction(name, () => {
      if (this.action === name) this.toFree();
    }, 0.06, 0.55 / this.S.dodge.dur);
    return true;
  }

  /** pulo: agacha, sai do chão com o impulso da corrida, voa sob a gravidade e amortece na aterrissagem */
  jump() {
    if (this.dead || this.incapacitated || this.stunT > 0 || this.kit.busy || this.carrier || this.transfer) return false;
    if (this.mode !== 'free' && this.mode !== 'block') return false;
    if (!this.spendStamina(this.S.staminaCost.jump)) return false;
    this.mode = 'jump';
    this.modeT = 0;
    this.jumpPhase = 'prep';
    this.vy = 0;
    this.path = [];
    this.playAction(this.clip('JumpUp'), undefined, 0.08);
    return true;
  }
  /** no ar (pulo ou arremessado): a câmera e a interface podem consultar */
  get airborne() {
    return this.mode === 'jump' && this.jumpPhase === 'air';
  }
  private jumpStep(dt: number) {
    const J = this.S.jump;
    const ground = this.world.groundAt(this.pos.x, this.pos.z);
    if (this.jumpPhase === 'prep') {
      this.vel.multiplyScalar(Math.exp(-2.5 * dt));
      this.pos.y = ground;
      if (this.modeT >= J.prep) {
        this.jumpPhase = 'air';
        this.modeT = 0;
        this.vy = J.vy;
        this.vel.multiplyScalar(J.carry);
        this.playAction(this.clip('JumpAir'), undefined, 0.06);
      }
    } else if (this.jumpPhase === 'air') {
      // pouco controle no ar: a direção do joystick corrige o impulso sem freá-lo de vez
      if (this.controlled) {
        const inp = this.input;
        const mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
        if (mag > 0.12) {
          const cur = Math.max(this.vel.length(), this.walkSpeed * mag);
          const yaw = Math.atan2(inp.mx, inp.mz);
          this.vel.x = damp(this.vel.x, Math.sin(yaw) * cur, J.airCtl, dt);
          this.vel.y = damp(this.vel.y, Math.cos(yaw) * cur, J.airCtl, dt);
          this.yawGoal = yaw;
        }
      }
      this.vy -= J.g * dt;
      this.pos.y += this.vy * dt;
      if (!this.tryMove(this.vel.x * dt, this.vel.y * dt)) this.vel.multiplyScalar(0.3);
      const g2 = this.world.groundAt(this.pos.x, this.pos.z);
      if (this.vy < 0 && this.pos.y <= g2) {
        this.pos.y = g2;
        this.vy = 0;
        this.jumpPhase = 'land';
        this.modeT = 0;
        this.vel.multiplyScalar(0.55);
        const name = this.clip('JumpLand');
        this.playAction(name, () => {
          if (this.action === name && this.mode === 'jump') this.toFree();
        }, 0.05);
      }
    } else {
      this.vel.multiplyScalar(Math.exp(-6 * dt));
      this.tryMove(this.vel.x * dt, this.vel.y * dt);
      this.pos.y = ground;
      if (this.modeT > J.land + 0.15) this.toFree();
    }
    const err = angDiff(this.yawGoal, this.yaw);
    this.yaw += Math.sign(err) * Math.min(Math.abs(err), 6 * dt);
    this.speed = this.vel.length();
    this.syncAvatar();
  }

  protected toFree() {
    this.mode = 'free';
    this.action = null;
    this.chainOpen = false;
    this.queued = false;
  }

  // ================================================================== dano recebido
  hit(damage: number, from: THREE.Vector3, opts: HitOpts = {}) {
    if (this.dead || this.incapacitated) {
      // ferido a caminho do Salão: os inimigos o deixam (não morre)
      return;
    }
    if (this.iframes > 0) return;
    const by = (opts.by as Soldier | undefined) ?? null;
    if (by && by.faction !== this.faction) {
      Soldier.onAttacked?.(this, by);
      if (!by.dead) this.combat?.callHelp(this, by);
    }
    this.calmT = 0;
    let stun = (opts.stun ?? 0) * (1 - this.S.stunResist);
    const fromYaw = Math.atan2(from.x - this.pos.x, from.z - this.pos.z);
    const frontal = Math.abs(angDiff(fromYaw, this.yaw)) < this.S.blockArc;
    // guarda frontal: a espada apara o golpe e o fôlego paga a diferença
    if (this.mode === 'block' && frontal) {
      damage *= this.guardLeak();
      stun = 0;
      this.stamina -= this.guardCost() * (opts.heavy ? 1.6 : 1);
      this.combat?.sfx.clash(this.pos.x, this.pos.z);
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.guardBroken = 2.5;
        this.mode = 'hit';
        this.playAction(this.clip('BlockBreak'), () => this.toFree(), 0.06);
      } else this.playAction(this.clip('BlockHit'), () => {
        if (this.mode === 'block') this.playAction(this.clip('Block'), undefined, 0.08);
      }, 0.05);
    }
    this.hp -= (damage * (1 - this.armor)) / Soldier.defMul(this);
    if (this.hp <= 0) return this.incapacitate();
    if (stun > 0.08) return this.stun(stun);
    if (this.mode !== 'block' && damage >= this.S.flinchDamage && this.mode !== 'ability' && this.mode !== 'hit' && !(this.mode === 'attack' && this.combo === 2)) {
      this.kit.interrupt();
      this.mode = 'hit';
      this.stop();
      this.playAction(this.clip('Hit'), () => this.toFree(), 0.06);
    }
  }

  stun(dur: number) {
    if (this.dead || this.incapacitated || this.transfer || this.carrier) return;
    const fresh = this.stunT <= 0;
    if (fresh && this.stunGuard > 0) return;
    this.stunT = Math.max(this.stunT, dur);
    this.stop();
    this.kit.interrupt();
    this.mode = 'stun';
    if (fresh || this.action !== this.clip('Stun')) this.playAction(this.clip('Stun'), undefined, 0.06);
    Soldier.onStunned?.(this, dur);
  }

  /** sem vitalidade: cai (incapacitado), sem morte permanente */
  incapacitate() {
    this.hp = 0;
    this.kit.interrupt();
    this.blade?.extinguish(false);
    this.stunT = 0;
    this.target = null;
    this.ultOrder = null;
    this.stop();
    this.mode = 'down';
    this.modeT = 0;
    this.anchored = true;
    this.playAction(this.clip('Down'), () => this.playAction(this.clip('DownIdle'), undefined, 0.4), 0.12);
    this.onDown?.();
  }
  die() {
    // campeões nunca morrem: a queda é uma incapacitação temporária
    if (!this.incapacitated) this.incapacitate();
  }

  // ================================================================== eventos de animação
  protected heroAnim(n: string, c: string) {
    if (this.dead) return;
    if (c.startsWith(this.def.clips + 'Atk')) {
      if (n === 'impact') this.strikeNow(this.combo);
      if (n === 'chain') {
        this.chainOpen = true;
        if (this.queued && this.combo < 2) this.nextStrike();
      }
      return;
    }
    this.kit.onAnim(n, c);
  }

  /** golpe com contato real: alvos dentro do alcance e do arco do corte, neste instante */
  strikeNow(i: number, over?: { dmg: number; reach: number; arc: number; stun: number; heavy?: boolean }) {
    const C = over ?? this.S.combo[i];
    let hits = 0;
    for (const f of this.foes(C.reach + 1.2)) {
      const dx = f.pos.x - this.pos.x, dz = f.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz) - f.radius * 0.8;
      if (d > C.reach) continue;
      const a = Math.abs(angDiff(Math.atan2(dx, dz), this.yaw));
      if (a > C.arc && d > 0.5) continue;
      let dmg = C.dmg * this.dmgMul * Soldier.atkMul(this) * (0.92 + Math.random() * 0.16);
      const st = this.kit.strike(dmg);
      const p = f.aimPoint(_v);
      if (st) {
        f.hit(dmg + st.elemental, this.pos, { by: this, elemental: st.elemental, stun: Math.max(C.stun, st.stun), heavy: C.heavy });
        Soldier.onStormHit?.(f, this, p, Math.max(C.stun, st.stun));
      } else f.hit(dmg, this.pos, { by: this, stun: C.stun, heavy: C.heavy });
      this.onHitLanded?.(f, p, !!C.heavy);
      hits++;
      dmg = 0;
    }
    if (hits) {
      this.calmT = 0;
      this.combat?.sfx.clash(this.pos.x, this.pos.z);
    }
    return hits;
  }

  // ================================================================== quadro
  update(dt: number) {
    this.calmT += dt;
    if (this.iframes > 0) this.iframes -= dt;
    if (this.guardBroken > 0) this.guardBroken -= dt;
    if (this.comboReset > 0) this.comboReset -= dt;
    if (this.stunGuard > 0) this.stunGuard -= dt;
    this.regen(dt);
    this.kit.update(dt);
    this.blade?.update(dt);
    this.modeT += dt;
    // atordoamento
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.stunT <= 0) {
        this.stunGuard = 1.2;
        if (this.mode === 'stun') this.toFree();
      }
    }
    if (this.incapacitated) {
      this.updateDown(dt);
      return;
    }
    // a bordo ou em deslocamento scriptado (prancha): segue o convés
    if (this.transfer || this.carrier) {
      this.vel.set(0, 0);
      this.speed = 0;
      this.aboard(dt);
      Unit.prototype.update.call(this, dt);
      return;
    }
    if (this.target && (!this.target.alive || (this.target.targetKind === 'unit' && !Diplomacy.hostile(this.target.faction, this.faction)))) this.target = null;
    if (this.controlled) this.updateControlled(dt);
    else {
      this.ai = false;
      this.updateAI(dt);
      if (this.mode === 'free' && !this.action) Unit.prototype.update.call(this, dt);
      else this.physicalStep(dt);
    }
    this.separate();
    // giro (inclinação procedural do tronco nas curvas e nas arrancadas)
    const dy = angDiff(this.yaw, this.lastYaw);
    this.lastYaw = this.yaw;
    this.turnRate = damp(this.turnRate, dt > 0 ? dy / dt : 0, 8, dt);
  }

  /** a bordo (subclasses: mira e tiro do convés) */
  protected aboard(_dt: number) {}

  /** corpos não se atravessam: afasta Kael (e metade do empurrão no outro) de quem estiver colado */
  private separate() {
    for (const f of this.foes(1.4)) {
      if (f.targetKind !== 'unit') continue;
      const dx = this.pos.x - f.pos.x, dz = this.pos.z - f.pos.z;
      const d = Math.hypot(dx, dz), min = (this.radius + f.radius) * 1.15;
      if (d >= min || d < 1e-4) continue;
      const push = (min - d) * 0.5;
      const nx = dx / d, nz = dz / d;
      this.tryMove(nx * push, nz * push);
      const ox = f.pos.x - nx * push, oz = f.pos.z - nz * push;
      if (this.nav.isFree(ox, oz)) {
        f.pos.x = ox;
        f.pos.z = oz;
      }
    }
  }

  /** movimentos fora da locomoção (esquiva, avanço do golpe), mantendo a altura do chão */
  protected physicalStep(dt: number) {
    if (this.mode === 'jump') return this.jumpStep(dt);
    const sp = this.dodgeOrLunge(dt);
    if (sp) this.tryMove(sp.x * dt, sp.y * dt);
    // giro suave para o rumo pedido
    const err = angDiff(this.yawGoal, this.yaw);
    this.yaw += Math.sign(err) * Math.min(Math.abs(err), 9 * dt);
    this.settle(dt);
    this.speed = sp ? sp.length() : 0;
    this.syncAvatar();
  }
  /** altura do corpo: no chão; se um golpe interrompeu o pulo no ar, cai sob a gravidade */
  private settle(dt: number) {
    const g = this.world.groundAt(this.pos.x, this.pos.z);
    if (this.pos.y > g + 0.01) {
      this.vy -= this.S.jump.g * dt;
      this.pos.y = Math.max(g, this.pos.y + this.vy * dt);
    } else {
      this.pos.y = g;
      this.vy = 0;
    }
  }
  private _sp = new THREE.Vector2();
  /** velocidade do deslocamento físico da esquiva ou do passo do golpe */
  private dodgeOrLunge(dt: number): THREE.Vector2 | null {
    if (this.mode === 'dodge') {
      const D = this.S.dodge;
      const u = clamp(this.modeT / D.dur, 0, 1);
      // perfil: impulso forte no começo, aterrissagem freando
      const k = u < 0.18 ? 0.3 : u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28);
      const v = (D.dist / D.dur) * 1.35 * k;
      if (u >= 1) return null;
      this.dodgeDone += v * dt;
      return this._sp.set(this.dodgeDir.x * v, this.dodgeDir.y * v);
    }
    if (this.mode === 'attack') {
      const c = this.avatar.clip(this.clip(`Atk${this.combo + 1}`));
      const u = c ? (this.modeT * this.atkSpeed) / c.duration : 1;
      const lo = this.combo === 2 ? 0.3 : 0.22, hi = this.combo === 2 ? 0.52 : 0.46;
      if (u > lo && u < hi) {
        // não avança para dentro do inimigo
        const t = this.target as Foe | null;
        if (t?.pos && Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < 1.3) return null;
        const v = (this.combo === 2 ? 0.75 : 0.5) / ((hi - lo) * (c?.duration ?? 0.8));
        return this._sp.set(Math.sin(this.yaw) * v, Math.cos(this.yaw) * v);
      }
    }
    return null;
  }

  /** desloca respeitando a navegação (desliza ao longo dos obstáculos) */
  /** limite de movimento alternativo (interiores): quando definido, substitui a grade de navegação */
  bounds: ((x: number, z: number) => boolean) | null = null;
  private canStand(x: number, z: number) {
    if (this.bounds) return this.bounds(x, z);
    // pisos construídos (píer, rampa): sobe-se por onde o degrau é pequeno; a borda alta é parede
    if (this.world.platforms.length) {
      const p = this.world.platformAt(x, z);
      if (p !== null && p > this.world.heightAt(x, z) - 0.3) return Math.abs(p - this.pos.y) < 0.45;
    }
    // ponte: o tabuleiro é o chão (a água do canal fica embaixo)
    if (this.world.bridges.length && this.world.bridgeAt(x, z) !== null) return this.nav.isFree(x, z) && Math.abs(this.world.groundAt(x, z) - this.pos.y) < 0.6;
    return this.nav.isFree(x, z) && this.world.waterDepth(x, z) < 0.5 && !this.world.hullAt(x, z);
  }
  tryMove(dx: number, dz: number): boolean {
    const nx = this.pos.x + dx, nz = this.pos.z + dz;
    if (this.canStand(nx, nz)) {
      this.pos.x = nx;
      this.pos.z = nz;
      return true;
    }
    if (Math.abs(dx) > 1e-4 && this.canStand(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
    else if (Math.abs(dz) > 1e-4 && this.canStand(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
    else return false;
    return true;
  }

  // ------------------------------------------------------------------ modo guerreiro
  protected updateControlled(dt: number) {
    this.path = [];
    this.anchored = false;
    const inp = this.input;
    let mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
    if (mag < 0.12) mag = 0;
    // guarda mantida
    if (inp.block && this.mode === 'free') this.setBlock(true);
    if (!inp.block && this.mode === 'block') this.setBlock(false);
    if (this.mode === 'block') {
      this.stamina = Math.max(0, this.stamina - this.S.staminaCost.blockPerSec * dt);
      if (mag > 0) this.yawGoal = Math.atan2(inp.mx, inp.mz);
    }
    if (this.mode !== 'free' || this.kit.busy) {
      if (this.mode !== 'jump') this.vel.multiplyScalar(Math.exp(-10 * dt));
      if (this.mode === 'block') {
        const err = angDiff(this.yawGoal, this.yaw);
        this.yaw += Math.sign(err) * Math.min(Math.abs(err), 5 * dt);
        this.pos.y = this.world.groundAt(this.pos.x, this.pos.z);
        this.syncAvatar();
      } else this.physicalStep(dt);
      return;
    }
    // velocidade alvo: andar proporcional, correr acima de 70% (gasta fôlego; sem fôlego, trote)
    const run = mag > 0.72;
    let want = 0;
    if (mag > 0) want = run ? (this.stamina > 1 ? this.runSpeed : this.runSpeed * 0.68) : this.walkSpeed * Math.min(1, 0.35 + mag / 0.72 * 0.65);
    if (run && this.stamina > 0) this.stamina = Math.max(0, this.stamina - this.S.staminaCost.sprintPerSec * dt);
    // alvo travado: perto de inimigos e andando devagar = passos laterais/para trás encarando-o
    this.lock = null;
    if (!run) {
      let bd = 7;
      for (const f of this.foes(7)) {
        const d = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z);
        if (d < bd) {
          bd = d;
          this.lock = f;
        }
      }
    }
    const dirYaw = mag > 0 ? Math.atan2(inp.mx, inp.mz) : this.yaw;
    if (this.aimYaw !== null) {
      this.lock = null;
      this.yawGoal = this.aimYaw;
      want = Math.min(want, this.walkSpeed * 1.25);
    } else if (this.lock) this.yawGoal = Math.atan2(this.lock.pos.x - this.pos.x, this.lock.pos.z - this.pos.z);
    else if (mag > 0) this.yawGoal = dirYaw;
    // aceleração / frenagem progressivas
    const tvx = mag > 0 ? Math.sin(dirYaw) * want : 0, tvz = mag > 0 ? Math.cos(dirYaw) * want : 0;
    const err = angDiff(this.yawGoal, this.yaw);
    // virada brusca correndo: freia antes de virar
    const sharp = !this.lock && this.aimYaw === null && Math.abs(err) > 2.2 && this.vel.length() > 2.5;
    const acc = mag > 0 ? (sharp ? 3 : 7) : 9;
    this.vel.x = damp(this.vel.x, sharp ? tvx * 0.2 : tvx, acc, dt);
    this.vel.y = damp(this.vel.y, sharp ? tvz * 0.2 : tvz, acc, dt);
    const turnRate = this.lock || this.aimYaw !== null ? 9 : this.vel.length() > 3 ? 6.5 : 10;
    this.yaw += Math.sign(err) * Math.min(Math.abs(err), turnRate * dt);
    // separação (os outros se afastam, Kael é pouco empurrado)
    const sx = this.sep.x * 0.35, sz = this.sep.y * 0.35;
    if (!this.tryMove((this.vel.x + sx) * dt, (this.vel.y + sz) * dt)) this.vel.multiplyScalar(0.5);
    this.pos.y = this.world.groundAt(this.pos.x, this.pos.z);
    const speed = this.vel.length();
    this.speed = speed;
    // locomoção: mistura sincronizada (parado/andar/correr e, com alvo travado, as quatro direções);
    // pesos pela velocidade e direção reais, cadência = velocidade ÷ passada misturada (pés sem deslizar)
    const av = this.avatar;
    if (speed < 0.1 && Math.abs(err) < 0.3) av.play(this.idleClip, { fade: 0.3 });
    // girando parado: passos curtos no lugar
    else this.locomote(speed < 0.1 ? 0.5 : speed, speed < 0.1 ? 0 : angDiff(Math.atan2(this.vel.x, this.vel.y), this.yaw));
    this.syncAvatar();
  }

  /** comprimento do ciclo (2 passos, m) de um clipe de locomoção na escala do jogo */
  private cycleLen(name: string) {
    const c = this.avatar.clip(name);
    return c ? Math.abs(this.avatar.clipSpeed(name)) * c.duration : 1;
  }

  /** escolhe os pesos da mistura de locomoção pela velocidade e pela direção do passo (`rel`, rad) */
  private locomote(speed: number, rel: number) {
    const W = this.clip('Walk'), R = this.clip('Run');
    const nodes: [string, number][] = [];
    // abaixo de ~meia velocidade natural: passos curtos misturados ao repouso, cadência mínima
    const slow = Math.abs(this.avatar.clipSpeed(W)) * 0.5;
    const move = Math.min(1, speed / slow);
    if (move < 1) nodes.push([this.idleClip, 1 - move]);
    let L = 0;
    if (this.lock || this.aimYaw !== null) {
      // passos direcionais encarando o alvo (frente, trás, lados) com pesos pelo ângulo
      const c = Math.cos(rel), sn = Math.sin(rel);
      const dirs: [string, number][] = [
        [W, Math.max(0, c)],
        [this.clip('WalkB'), Math.max(0, -c)],
        [this.clip('WalkL'), Math.max(0, sn)],
        [this.clip('WalkR'), Math.max(0, -sn)],
      ];
      const tot = dirs.reduce((a, d) => a + d[1], 0) || 1;
      for (const [n, w] of dirs) {
        if (w <= 0.001) continue;
        nodes.push([n, (w / tot) * move]);
        L += (w / tot) * this.cycleLen(n);
      }
    } else {
      const vW = this.walkSpeed, vR = this.runSpeed * 0.85;
      const r = clamp((speed - vW) / (vR - vW), 0, 1);
      const rs = r * r * (3 - 2 * r);
      if (rs < 0.999) nodes.push([W, (1 - rs) * move]);
      if (rs > 0.001) nodes.push([R, rs * move]);
      L = this.cycleLen(W) * (1 - rs) + this.cycleLen(R) * rs;
    }
    this.avatar.locomote(nodes, Math.max(speed, slow) / Math.max(0.3, L), 0.25);
  }

  /** inclinação procedural: o tronco acompanha a aceleração e a curva (sem mexer nos pés) */
  protected postPose() {
    if (this.dead || this.mode !== 'free') {
      this.lean.pitch = damp(this.lean.pitch, 0, 6, 1 / 30);
      this.lean.roll = damp(this.lean.roll, 0, 6, 1 / 30);
    } else {
      const sp = this.speed;
      this.lean.roll = damp(this.lean.roll, clamp(-this.turnRate * sp * 0.035, -0.16, 0.16), 6, 1 / 30);
      this.lean.pitch = damp(this.lean.pitch, clamp((sp - this.prevSpeed) * 0.9, -0.12, 0.12), 5, 1 / 30);
    }
    this.prevSpeed = this.speed;
    if (Math.abs(this.lean.pitch) + Math.abs(this.lean.roll) > 0.004) this.avatar.bendSpine(this.lean.pitch, this.lean.roll);
    // pés no relevo (só de perto; o mundo é a fonte da altura). A bordo, no píer ou na prancha o piso é o
    // convés/tabuado: o relevo ali é o fundo do lago e puxaria a pelve para dentro do navio
    if (!this.dead && this.mode !== 'down' && !this.carrier && !this.transfer && !(this.mode === 'jump' && this.jumpPhase === 'air') && this.pos.y <= this.world.groundAt(this.pos.x, this.pos.z) + 0.02 && this.avatar.updateInterval === 0) this.avatar.footIK((x, z) => this.world.groundAt(x, z));
  }
  private prevSpeed = 0;

  // ------------------------------------------------------------------ incapacitação e recuperação
  protected updateDown(dt: number) {
    const S = this.S;
    if (this.mode === 'down') {
      this.syncAvatar();
      if (this.modeT > S.downTime) {
        this.mode = 'rise';
        this.modeT = 0;
        this.playAction(this.clip('Rise'), () => {
          // levanta-se ferido e vai, andando, ao Salão Real
          this.hp = this.maxHp * 0.12;
          this.mode = 'wounded';
          this.action = null;
          this.anchored = false;
          this.retreatT = 999;
          const h = this.home();
          this.moveTo(h.x, h.z, () => this.enterHall(), { clip: this.clip('Walk'), speed: this.walkSpeed * 0.8 });
          if (this.lastPathFail) this.enterHall();
        }, 0.3);
      }
      return;
    }
    if (this.mode === 'rise') {
      this.syncAvatar();
      return;
    }
    if (this.mode === 'wounded') {
      // controle tirado do jogador: segue até o Salão
      this.controlled = false;
      if (!this.moving && !this.action) {
        const h = this.home();
        if (this.pos.distanceTo(_w.set(h.x, this.pos.y, h.z)) < 3) this.enterHall();
        else if (!this.moveTo(h.x, h.z, () => this.enterHall(), { clip: this.clip('Walk'), speed: this.walkSpeed * 0.8 })) this.enterHall();
      }
      Unit.prototype.update.call(this, dt);
      return;
    }
    if (this.mode === 'healing') {
      this.recoverT -= dt;
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp / S.recoverTime) * dt);
      if (this.recoverT <= 0) {
        this.mode = 'free';
        this.hp = this.maxHp;
        this.energy = Math.max(this.energy, this.maxEnergy * 0.5);
        this.stamina = this.maxStamina;
        this.retreatT = 0;
        this.avatar.root.userData.hidden = false;
        this.anchored = false;
        this.action = null;
        const h = this.home();
        this.place(h.x, h.z + 1.5, 0);
        this.order = { kind: 'home' };
        this.onRecovered?.();
      }
    }
  }
  private enterHall() {
    if (this.mode !== 'wounded') return;
    this.mode = 'healing';
    this.recoverT = this.S.recoverTime;
    this.stop();
    this.avatar.root.userData.hidden = true;
    this.anchored = true;
  }

  // ------------------------------------------------------------------ IA (modo estratégico)
  private updateAI(dt: number) {
    if (this.mode === 'block') {
      this.aiBlock -= dt;
      if (this.aiBlock <= 0) this.setBlock(false);
      return;
    }
    if (this.mode !== 'free' || this.kit.busy || this.stunT > 0 || this.transfer || this.carrier) return;
    const A = HERO.ai;
    this.kit.think(dt);
    if (this.kit.busy) return;
    this.aiT -= dt;
    const o = this.order;
    // âncora da ordem: onde ele deve estar e até onde persegue
    let anchor: THREE.Vector3 | null = null, leash = A.guardRadius;
    if (o.kind === 'defend') anchor = o.at;
    else if (o.kind === 'hold') (anchor = o.at), (leash = 3);
    else if (o.kind === 'home') anchor = this.home();
    else if (o.kind === 'follow') {
      const alive = o.squad.filter((s) => !s.dead);
      if (!alive.length) this.order = { kind: 'defend', at: this.pos.clone() };
      else {
        anchor = _w.set(0, 0, 0);
        for (const s of alive) anchor.add(s.pos);
        anchor.multiplyScalar(1 / alive.length);
        anchor = anchor.clone();
        leash = 18;
      }
    } else if (o.kind === 'attack') {
      anchor = o.at;
      leash = 60;
      if (o.target && !o.target.alive) o.target = null;
    } else if (o.kind === 'patrol') anchor = o.leg ? o.b : o.a;
    // pouca vitalidade: recua para o Salão
    if (this.hp < this.maxHp * A.retreatHp && o.kind !== 'hold') {
      this.target = null;
      if (!this.moving || this.aiT <= 0) {
        this.aiT = 2;
        const h = this.home();
        this.moveTo(h.x, h.z, undefined, { clip: this.clip('Run'), speed: this.runSpeed });
      }
      return;
    }
    // alvo
    const far = (p: THREE.Vector3) => (anchor ? Math.hypot(p.x - anchor.x, p.z - anchor.z) > leash + 6 : false);
    if (this.target && ((this.target as Foe).pos && far((this.target as Foe).pos))) this.target = null;
    if (!this.target || !this.target.alive) {
      this.target = null;
      if (o.kind === 'attack' && o.target?.alive) this.target = o.target;
      else {
        let bd = o.kind === 'hold' ? this.S.combo[0].reach + 2.5 : A.aggro;
        for (const f of this.foes(bd)) {
          const d = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z);
          if (d < bd && !far(f.pos)) {
            bd = d;
            this.target = f;
          }
        }
      }
    }
    const t = this.target as Foe | null;
    if (t && t.pos) {
      const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - t.radius * 0.6;
      const reach = this.S.combo[0].reach * 0.85;
      if (d > reach) {
        if (o.kind === 'hold') return;
        if (!this.moving || this.aiT <= 0) {
          this.aiT = 0.8;
          const run = d > 4;
          const k = Math.max(0, (d - reach * 0.7) / (d + 1e-3));
          this.moveTo(this.pos.x + (t.pos.x - this.pos.x) * k, this.pos.z + (t.pos.z - this.pos.z) * k, undefined, { clip: this.clip(run ? 'Run' : 'Walk'), speed: run ? this.runSpeed : this.walkSpeed });
        }
        return;
      }
      if (this.moving) this.stop();
      const yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      this.faceTo(yaw);
      if (Math.abs(angDiff(yaw, this.yaw)) > 0.6) return;
      // guarda quando cercado e com fôlego; senão, combo
      const near = this.foes(3.2).length;
      if (near >= 2 && this.stamina > 40 && Math.random() < dt * 0.6) {
        this.aiBlock = 0.9 + Math.random() * 0.8;
        this.setBlock(true);
        return;
      }
      if (this.stamina > 18 && this.aiT <= 0) {
        this.aiT = 0.25;
        this.attack();
      }
      return;
    }
    // sem alvo: cumprir a ordem
    if (o.kind === 'patrol') {
      const p = o.leg ? o.b : o.a;
      if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2.5) o.leg = o.leg ? 0 : 1;
      else if (!this.moving || this.aiT <= 0) {
        this.aiT = 3;
        this.moveTo(p.x, p.z, undefined, { clip: this.clip('Walk'), speed: this.walkSpeed });
      }
      return;
    }
    if (anchor) {
      const d = Math.hypot(anchor.x - this.pos.x, anchor.z - this.pos.z);
      const near = o.kind === 'follow' ? HERO.ai.follow : o.kind === 'hold' ? 0.8 : 3;
      if (d > near && (!this.moving || this.aiT <= 0)) {
        this.aiT = o.kind === 'follow' ? 1 : 3;
        const run = d > 12;
        this.moveTo(anchor.x, anchor.z, undefined, { clip: this.clip(run ? 'Run' : 'Walk'), speed: run ? this.runSpeed : this.walkSpeed });
      }
    }
  }

  /** volta a agir no ponto dado (modo Guerreiro: retomada depois da queda) */
  revive(x: number, z: number, yaw: number, hpK = 1) {
    this.carrier = null;
    this.transfer = null;
    this.mode = 'free';
    this.action = null;
    this.anchored = false;
    this.stunT = 0;
    this.retreatT = 0;
    this.hp = this.maxHp * hpK;
    this.stamina = this.maxStamina;
    this.vel.set(0, 0);
    this.target = null;
    this.avatar.root.userData.hidden = false;
    this.place(x, z, yaw);
    this.avatar.play(this.idleClip, { fade: 0.1, restart: true });
  }

  /** vira imediatamente (habilidades) */
  setYaw(y: number) {
    this.yaw = this.yawGoal = y;
  }

  /** ordem do jogador no modo estratégico */
  command(o: HeroOrder) {
    this.order = o;
    this.target = o.kind === 'attack' ? o.target : null;
    this.aiT = 0;
    if (this.mode === 'block') this.toFree();
  }
  commandMove(x: number, z: number) {
    this.command({ kind: 'defend', at: new THREE.Vector3(x, 0, z) });
  }

  serializeHero() {
    return {
      x: this.pos.x,
      z: this.pos.z,
      yaw: this.yaw,
      hp: this.hp,
      energy: this.energy,
      stamina: this.stamina,
      mode: this.mode,
      recoverT: this.recoverT,
      order: this.order.kind === 'defend' || this.order.kind === 'hold' ? { kind: this.order.kind, x: this.order.at.x, z: this.order.at.z } : { kind: 'home' },
      kit: this.kit.serialize(),
      inv: this.inventory.serialize(),
    };
  }
  loadHero(d: ReturnType<Champion['serializeHero']>) {
    this.place(d.x, d.z, d.yaw);
    this.energy = d.energy;
    this.stamina = d.stamina;
    this.kit.load(d.kit);
    this.inventory.load(d.inv);
    const o = d.order as { kind: string; x?: number; z?: number };
    if ((o.kind === 'defend' || o.kind === 'hold') && o.x !== undefined) this.order = { kind: o.kind, at: new THREE.Vector3(o.x, 0, o.z) };
    else this.order = { kind: 'home' };
    if (d.mode === 'healing' || d.mode === 'wounded' || d.mode === 'down' || d.mode === 'rise') {
      this.mode = 'wounded';
      this.hp = this.maxHp * 0.12;
      this.enterHall();
      this.recoverT = Math.max(5, d.recoverT || this.S.recoverTime);
    } else this.hp = Math.max(1, d.hp);
  }
}

const ORDER_LABEL: Record<HeroOrder['kind'], string> = {
  defend: 'Defendendo a posição',
  patrol: 'Patrulhando',
  follow: 'Acompanhando o esquadrão',
  attack: 'Avançando',
  hold: 'Mantendo a posição',
  home: 'Guardando o Salão Real',
};
