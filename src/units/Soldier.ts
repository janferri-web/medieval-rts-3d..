import * as THREE from 'three';
import { Unit, angDiff } from './Unit';
import type { Avatar } from './Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import type { Target, HitOpts } from '../combat/Targets';
import { StormBlade } from '../storm/StormBlade';
import { STORM } from '../storm/StormConfig';
import { Diplomacy } from '../combat/Factions';
import type { CombatSystem } from '../combat/CombatSystem';
import { BALANCE } from '../config/balance';
import { IMPORTED } from './CharacterAssets';
import { ENGAGE } from '../combat/Engagement';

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
  /** usa o cerco organizado (postos/vez); a cavalaria tem tática própria de carga */
  protected useSlots = true;
  private engaged = false;
  private stuckT = 0;
  private stuckD = 1e9;
  private kiteT_ = 0;
  /** tempo recuando seguido / descanso: quem corre na mesma velocidade não pode ser fugido para sempre */
  private kiteRun = 0;
  private kiteRest = 0;
  private scanT = 0;
  private failT = 0;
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
  /** campanha: arqueiros embarcados sempre usam flechas de fogo */
  static fireAboard = false;
  static atkMul: (s: Soldier) => number = () => 1;
  static defMul: (s: Soldier) => number = () => 1;
  /** vantagem por tipo de alvo (lanceiros contra cavalaria) */
  static bonusVs: (s: Soldier, t: Target) => number = () => 1;
  /** alvo dado por ordem direta (pode ser um neutro: declara guerra) */
  ordered = false;
  /** ordem de posição a defender (formação) */
  hold: THREE.Vector3 | null = null;
  /** velocidades de marcha e corrida (cavalaria usa as do cavalo) — tropas mais ágeis que os trabalhadores */
  walkSpeed = BALANCE.troopWalk;
  runSpeed = BALANCE.troopRun;
  /** retirada em curso (s): a IA não procura combate */
  retreatT = 0;
  /** recua correndo para um ponto, sem reagir a inimigos no caminho */
  retreat(p: THREE.Vector3, time = 30) {
    this.target = null;
    this.march = null;
    this.hold = p.clone();
    this.retreatT = time;
    this.ordered = false;
    if (this.action && !this.action.endsWith('Idle')) this.action = null;
    this.moveTo(p.x, p.z, undefined, { clip: `${this.prefix}Run`, speed: this.runSpeed });
  }
  /** alvo montado (lanceiros têm vantagem) */
  mounted = false;
  /** atributos desta unidade (cópia da tabela do tipo; a tribo e Tharok sobrescrevem) */
  stat: { hp: number; dmg: number; reach: number; cd: number; aggro: number; block: number; range?: number };
  /** Lâmina da Tempestade (guerreiros da tribo, Tharok e espadachins treinados) */
  blade: StormBlade | null = null;
  /** atordoamento restante (s) */
  stunT = 0;
  /** imunidade curta depois de um atordoamento (evita atordoamento em cadeia) */
  stunGuard = 0;
  /** equipamentos dos Ventos (forjados com Aeralita) */
  gear = { windSword: false, windShield: false, windArmor: false };
  /** espada empunhada (o clipe de sacar volta a ela) */
  swordKind: 'sword' | 'barbSword' | 'tharokSword' | 'windSword' = 'sword';
  /** reação ao golpe elétrico (efeitos), injetada pelo jogo */
  static onStormHit?: (victim: Target, attacker: Soldier, point: THREE.Vector3, stun: number) => void;
  /** atordoado (descargas no corpo), injetado pelo jogo */
  static onStunned?: (s: Soldier, dur: number) => void;
  /** ataque recebido de outra facção (diplomacia: a tribo entra em guerra) */
  static onAttacked?: (victim: Soldier, by: Soldier | null) => void;

  constructor(kind: SoldierKind, avatar: Avatar, nav: NavGrid, world: WorldMap) {
    super(kind, avatar, nav, world);
    const p = this.prefix;
    this.idleClip = `${p}Idle`;
    this.moveClip = `${p}Walk`;
    this.stat = { ...COMBAT[kind] };
    this.hp = this.maxHp = COMBAT[kind].hp;
    if (kind === 'swordsman') {
      avatar.equip('main', 'sword', 'rightFist');
      avatar.equip('shield', 'shield', 'leftArm');
      avatar.equip('scabbard', 'scabbard', 'hip');
      if (!IMPORTED.has(avatar.variant)) avatar.equip('helmet', 'helmetNasal', 'head');
    } else if (kind === 'spearman') {
      avatar.equip('main', 'spear', 'twoHandLtoR');
      if (!IMPORTED.has(avatar.variant)) avatar.equip('helmet', 'helmetKettle', 'head');
    } else {
      avatar.equipBow();
      avatar.equip('quiver', 'quiver', 'back');
    }
    avatar.onEvent = (n, c) => this.onAnim(n, c);
  }

  /**
   * Andar × marcha acelerada × corrida pela velocidade real (histerese): o clipe escolhido é o que
   * roda mais perto do próprio ritmo natural — nunca um andar acelerado além do natural (patinação)
   * nem uma corrida em câmera lenta. Fronteiras na média geométrica das velocidades dos clipes.
   */
  protected pickMoveClip() {
    const m = /^(sw|sp|ar)(Walk|Jog|Run)$/.exec(this.moveClip);
    if (!m) return;
    const av = this.avatar, p = m[1];
    const j = av.clipSpeed(`${p}Jog`);
    if (!j) return;
    const w = av.clipSpeed(`${p}Walk`) || 1.5, r = av.clipSpeed(`${p}Run`) || 4;
    const b1 = Math.sqrt(w * j), b2 = Math.sqrt(j * r), s = this.speed;
    let k = m[2];
    if (k === 'Walk' && s > b1 * 1.08) k = s > b2 * 1.08 ? 'Run' : 'Jog';
    else if (k === 'Jog') k = s < b1 * 0.92 ? 'Walk' : s > b2 * 1.08 ? 'Run' : 'Jog';
    else if (k === 'Run' && s < b2 * 0.92) k = s < b1 * 0.92 ? 'Walk' : 'Jog';
    if (k !== m[2]) this.moveClip = p + k;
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
    this.ordered = false;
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
  hit(damage: number, from: THREE.Vector3, opts: HitOpts = {}) {
    if (this.dead) return;
    const by = (opts.by as Soldier | undefined) ?? null;
    if (by && by.faction !== this.faction) {
      Soldier.onAttacked?.(this, by);
      if (!by.dead) this.combat?.callHelp(this, by);
    }
    // raio: o Escudo dos Ventos absorve parte do dano elemental; a Armadura dos Ventos encurta o atordoamento
    let stun = opts.stun ?? 0;
    if (opts.elemental) {
      if (this.gear.windShield) damage -= opts.elemental * (1 - STORM.wind.shieldElemental);
      if (this.gear.windArmor) stun *= STORM.wind.armorStun;
    }
    // defesa com escudo/haste quando o golpe vem pela frente
    const facing = Math.abs(angDiff(Math.atan2(from.x - this.pos.x, from.z - this.pos.z), this.yaw)) < 1.1;
    if (!opts.heavy && facing && this.kind !== 'archer' && !this.transfer && this.stunT <= 0 && Math.random() < this.stat.block) {
      damage *= 0.15;
      stun *= this.gear.windShield ? 0 : 0.5;
      if (!this.action || this.action.endsWith('Idle')) this.playAction(`${this.prefix}Block`, () => (this.action = null), 0.1);
      setTimeout(() => {
        if (this.action?.endsWith('Block')) this.action = null;
      }, 700);
      this.combat?.sfx.clash(this.pos.x, this.pos.z);
    }
    // aura da Lâmina da Tempestade: o aço comum resvala na energia (a Espada dos Ventos a atravessa)
    // (flechas atravessam: a aura protege do aço de perto); a Espada dos Ventos pode dispersar o raio
    if (this.blade?.active && this.faction !== 'kingdom') {
      const att = opts.by as Soldier | undefined;
      if (att && att.kind !== 'archer') {
        if (!att.gear?.windSword) damage *= STORM.wind.auraWard;
        else if (Math.random() < STORM.wind.disperse) this.blade.extinguish(true);
      }
    }
    this.hp -= damage / Soldier.defMul(this);
    if (this.hp <= 0) return this.die();
    if (stun > 0.05) return this.stun(stun);
    if (damage > 4 && !this.transfer && (!this.action || !/Attack|Thrust|Shoot|Hit/.test(this.action)) && Math.random() < this.hitReact) this.playAction(`${this.prefix}Hit`, () => (this.action = null), 0.08);
  }

  /** atordoamento pelo raio: interrompe tudo, espasmos e descargas no corpo */
  stun(dur: number) {
    if (this.dead || this.transfer || this.carrier) return;
    const fresh = this.stunT <= 0;
    if (fresh && this.stunGuard > 0) return;
    this.stunT = Math.max(this.stunT, dur);
    this.stop();
    this.stance = null;
    this.retreatTime = 0;
    // a pé: espasmos próprios; montado (sem o clipe): reação ao golpe
    const clip = this.avatar.clip('swStunned') ? 'swStunned' : `${this.prefix}Hit`;
    if (fresh || this.action !== clip) this.playAction(clip, undefined, 0.06);
    Soldier.onStunned?.(this, dur);
  }

  die() {
    if (this.dead) return;
    this.blade?.extinguish(false);
    this.stunT = 0;
    super.die();
    this.avatar.nocked = false;
    this.action = `${this.prefix}Death`;
    this.avatar.play(`${this.prefix}Death`, { fade: 0.15, restart: true });
  }

  protected reach() {
    return this.stat.range ?? this.stat.reach;
  }
  /** chance de o golpe recebido interromper a ação com o clipe de reação (montado: o cavalo absorve) */
  hitReact = 1;
  /** folga extra no golpe (cavalaria em investida: o alvo passa rápido pela ponta da lança) */
  strikeSlack = 0;
  /** ângulo do alvo em relação à frente na hora do golpe (+ = esquerda); cavaleiros golpeiam de lado */
  protected get engageRel() {
    return 0;
  }
  /** abaixo desta distância a aproximação é a passo (cavalaria carrega até o contato) */
  protected runDist = 10;
  /** ponto de aproximação para o corpo a corpo (padrão: na reta, até o alcance) */
  protected approachPoint(tp: THREE.Vector3, d: number, reach: number, out: THREE.Vector3) {
    const k = (d - reach * 0.8) / d;
    return out.set(this.pos.x + (tp.x - this.pos.x) * k, 0, this.pos.z + (tp.z - this.pos.z) * k);
  }

  private onAnim(n: string, c: string) {
    if (c === 'swDraw' && n === 'draw') this.avatar.equip('main', this.swordKind, 'rightFist');
    if (this.dead) return;
    if (c === 'swStorm' || c === 'swStormH') this.blade?.onEvent(n);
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
          this.combat.naval.launchArrow(from, aim, this, this.faction, this.stat.dmg * Soldier.atkMul(this) * Soldier.bonusVs(this, t), this.fireArrows);
        }
      }
    }
    if ((c === 'swAttackH' || c === 'swAttackV' || c === 'spThrust') && n === 'impact') {
      const t = this.target;
      if (t && t.alive) {
        const tp = t.aimPoint(_v);
        if (bodyDist(t, this.pos.x, this.pos.z, tp) < this.reach() + 0.8 + this.strikeSlack) {
          let dmg = this.stat.dmg * Soldier.atkMul(this) * Soldier.bonusVs(this, t) * (0.8 + Math.random() * 0.4);
          // Espada dos Ventos: vantagem contra os guerreiros do raio
          if (this.gear.windSword && (t as Soldier).blade && (t as Soldier).faction !== 'kingdom') dmg *= STORM.wind.swordVsStorm;
          const st = this.blade?.strike(dmg) ?? null;
          if (st) {
            t.hit(dmg + st.elemental, this.pos, { by: this, elemental: st.elemental, stun: st.stun });
            Soldier.onStormHit?.(t, this, tp, st.stun);
          } else if (t.targetKind === 'building') {
            // infantaria contra edifício: tocha e machado (pouco dano, fogo na madeira)
            (t as unknown as { hit: (d: number, f: THREE.Vector3, o: object) => void }).hit(dmg, this.pos, { by: this, torch: true });
            const fp = _w.set(this.pos.x + Math.sin(this.yaw) * 1.4, this.pos.y + 1.4, this.pos.z + Math.cos(this.yaw) * 1.4);
            this.combat?.naval.fx.emit('fire', fp.x, fp.y, fp.z, 2, { spread: 0.3, size: 0.6, vy: 0.6 });
            this.combat?.naval.fx.emit('smoke', fp.x, fp.y + 0.6, fp.z, 1, { spread: 0.3, size: 0.8 });
          } else t.hit(dmg, this.pos, { by: this });
          this.combat?.sfx.clash(this.pos.x, this.pos.z);
        }
      }
    }
  }

  /** IA de combate: alvo, aproximação, ataque. */
  protected think(dt: number) {
    if (!this.combat || this.dead || this.transfer) return;
    this.cd -= dt;
    this.repath -= dt;
    if (this.stunT > 0 || this.blade?.state === 'charging' || this.action === 'swKneel' || this.action === 'swKneelIdle') return;
    // em retirada: não procura combate até chegar (ou o tempo acabar)
    if (this.retreatT > 0) {
      this.retreatT -= dt;
      this.target = null;
      if (!this.moving) this.retreatT = 0;
      return;
    }
    const st = this.stat;
    if (this.target && !this.target.alive) this.target = null;
    // procura de alvo escalonada: cada soldado olha em volta em seu próprio ritmo (não todos no mesmo quadro)
    if (!this.target && (this.scanT -= dt) <= 0) {
      this.scanT = 0.25 + (this.id % 7) * 0.03;
      this.ordered = false;
      this.target = this.combat.nearestEnemy(this, this.carrier ? st.aggro * 1.1 : st.aggro);
      // percepção: quem está atrás de troncos ou de um morro só é notado de perto
      const nt = this.target;
      if (nt && nt.targetKind === 'unit' && !this.carrier) {
        const np = nt.aimPoint(_w);
        if (Math.hypot(np.x - this.pos.x, np.z - this.pos.z) > 9 && !this.combat.los(_v.set(this.pos.x, this.pos.y + 1.6, this.pos.z), np)) this.target = null;
      }
      if (!this.target && this.kind === 'archer') this.target = this.combat.nearestEnemyShip(this, st.range! + 6);
    }
    const t = this.target;
    if (this.engaged && (!t || !this.useSlots)) {
      this.engaged = false;
      this.combat.engage.release(this);
    }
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
    // distância até o corpo do alvo (o cavalo é comprido: conta a cápsula, não só o centro)
    const d = bodyDist(t, this.pos.x, this.pos.z, tp);
    const yaw = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z);
    if (d > st.aggro * 1.6 && !this.carrier) {
      this.target = null;
      return;
    }
    // a tribo acende a lâmina ao entrar em combate
    if (this.blade?.auto && this.blade.ready && d < 16 && t.targetKind === 'unit' && !this.carrier && this.blade.activate()) return;
    const reach = this.reach();
    // alvo inalcançável (dentro de edifício, outra margem, bolsão): sem caminho e parado longe dele por
    // 2 s → larga e procura de novo daqui a pouco (antes ficava parado para sempre com o alvo travado)
    if (d > reach + 1.5 && this.lastPathFail && !this.moving && !this.carrier) {
      if ((this.failT += dt) > 2) {
        this.failT = 0;
        this.lastPathFail = false;
        this.target = null;
        this.ordered = false;
        this.scanT = 3;
        return;
      }
    } else this.failT = 0;
    // corpo a corpo organizado: postos em volta do alvo, poucos atacam por vez, os outros cercam
    if (this.kind !== 'archer' && this.useSlots && !this.carrier && t.targetKind === 'unit') {
      if (this.engageMelee(dt, t, d, yaw, reach)) return;
    } else if (this.kind === 'archer' && this.useSlots && !this.carrier && t.targetKind === 'unit') {
      if (this.archerPosition(dt, t, tp, d)) return;
    }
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
        const run = d > this.runDist;
        // para corpo a corpo: aproxima-se até o alcance (cavaleiros: por um ponto ao lado do alvo);
        // edifício: vai à parede mais próxima, cada soldado num trecho dela (tochas ao redor)
        const eb = t.targetKind === 'building' && this.kind !== 'archer' ? (t as unknown as { edgePoint?: (x: number, z: number, o: THREE.Vector3) => THREE.Vector3 }) : null;
        const ap = eb?.edgePoint ? eb.edgePoint(this.pos.x + Math.sin(this.id * 2.4) * 7, this.pos.z + Math.cos(this.id * 2.4) * 7, _w) : this.approachPoint(tp, d, reach, _w);
        this.moveTo(ap.x, ap.z, undefined, { clip: `${this.prefix}${run ? 'Run' : 'Walk'}`, speed: run ? this.runSpeed : this.walkSpeed });
      }
      return;
    }
    // no alcance: para, vira para o alvo e ataca
    if (this.moving) this.stop();
    const face = yaw - this.engageRel;
    if (this.carrier) this.faceOverride = face;
    else this.faceTo(face);
    if (Math.abs(angDiff(face, this.yaw)) > 0.5) return;
    if (this.kind === 'archer') {
      this.fireArrows = t.targetKind !== 'unit' || Math.random() < 0.25 || (!!this.carrier && Soldier.fireAboard);
      if (this.action !== 'arShoot') this.playAction('arShoot', undefined, 0.25);
      return;
    }
    if (this.action === 'swBlock' || this.action === 'spCombat') this.action = null;
    if (this.cd > 0 || (this.action && !this.action.endsWith('Idle'))) return;
    this.cd = st.cd * (0.85 + Math.random() * 0.4);
    const clip = this.kind === 'spearman' ? 'spThrust' : this.attackSeq++ % 2 ? 'swAttackV' : 'swAttackH';
    this.playAction(clip, () => (this.action = null), 0.2);
    if (this.engaged) this.combat.engage.swung(this, t);
  }

  /** guarda de quem espera a vez (escudo erguido / lança em riste), sem andar com o clipe parado */
  private guard(on: boolean) {
    const g = this.kind === 'spearman' ? 'spCombat' : 'swBlock';
    if (on) {
      if (!this.action) this.playAction(g, undefined, 0.3);
    } else if (this.action === g) this.action = null;
  }
  /** vai até o posto; se não avança por um tempo (tronco, rocha, outro soldado), pede outro posto */
  private goSlot(dt: number, x: number, z: number, ds: number, run: boolean, t: Target) {
    this.guard(false);
    if (!this.moving || this.repath <= 0) {
      this.repath = 0.5;
      this.moveTo(x, z, undefined, { clip: `${this.prefix}${run ? 'Run' : 'Walk'}`, speed: run ? this.runSpeed : this.walkSpeed });
    }
    if (ds < this.stuckD - 0.3) {
      this.stuckD = ds;
      this.stuckT = 0;
    } else if ((this.stuckT += dt) > ENGAGE.stuck) {
      this.stuckT = 0;
      this.stuckD = 1e9;
      this.repath = 0;
      this.combat?.engage.nudge(this, t);
    }
  }
  /** decide a aproximação no corpo a corpo; true = já tratou o quadro (não ataca agora) */
  private engageMelee(dt: number, t: Target, d: number, yaw: number, reach: number): boolean {
    const hero = 'stamina' in (t as object);
    const slot = this.combat!.engage.request(this, this.pos, t, reach, hero);
    this.engaged = true;
    const ds = Math.hypot(slot.pos.x - this.pos.x, slot.pos.z - this.pos.z);
    if (slot.role === 'wait') {
      // cerca o alvo no anel de fora, de frente para ele, guarda alta
      if (ds > 0.9) this.goSlot(dt, slot.pos.x, slot.pos.z, ds, ds > 8, t);
      else {
        if (this.moving) this.stop();
        this.stuckD = 1e9;
        this.faceTo(yaw);
        this.guard(Math.abs(angDiff(yaw, this.yaw)) < 0.6);
      }
      return true;
    }
    if (d > reach) {
      this.goSlot(dt, slot.pos.x, slot.pos.z, ds, d > this.runDist, t);
      return true;
    }
    this.stuckD = 1e9;
    return false;
  }
  /** arqueiro: recua de quem chega perto com arma curta e procura linha de tiro livre */
  private archerPosition(dt: number, _t: Target, tp: THREE.Vector3, d: number): boolean {
    this.kiteT_ -= dt;
    this.kiteRest = Math.max(0, this.kiteRest - dt);
    const range = this.stat.range ?? 30;
    if (this.kiteT_ <= 0) {
      this.kiteT_ = 0.4;
      const th = this.combat!.nearestEnemy(this, 7) as unknown as (Target & { kind?: string; pos: THREE.Vector3 }) | null;
      const threat = !!th && th.targetKind === 'unit' && th.kind !== 'archer';
      if (!threat) this.kiteRun = Math.max(0, this.kiteRun - 0.4);
      // perseguido sem ganhar distância por ~5 s: firma o pé e atira de perto por um tempo
      else if (this.kiteRest <= 0 && (this.kiteRun += 0.4) > 5) {
        this.kiteRun = 0;
        this.kiteRest = 9;
        if (this.moving) this.stop();
      }
      if (threat && this.kiteRest <= 0) {
        if (this.action?.startsWith('arShoot')) this.action = null;
        const dx = this.pos.x - th!.pos.x, dz = this.pos.z - th!.pos.z, l = Math.hypot(dx, dz) || 1;
        const n = this.nav.nearestFree(this.pos.x + (dx / l) * 9, this.pos.z + (dz / l) * 9, 4);
        if (n) this.moveTo(n.x, n.y, undefined, { clip: 'arRun', speed: this.runSpeed });
        return true;
      }
      if (d <= range && !this.moving && !this.combat!.los(_w.set(this.pos.x, this.pos.y + 1.5, this.pos.z), tp)) {
        // sem linha de tiro: desloca-se de lado (alternando o lado por soldado)
        if (this.action?.startsWith('arShoot')) this.action = null;
        const side = this.id % 2 ? 1 : -1, dx = tp.x - this.pos.x, dz = tp.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
        const n = this.nav.nearestFree(this.pos.x - (dz / l) * 6 * side + (dx / l) * 2, this.pos.z + (dx / l) * 6 * side + (dz / l) * 2, 4);
        if (n) this.moveTo(n.x, n.y, undefined, { clip: 'arWalk', speed: this.walkSpeed });
        return true;
      }
    }
    return this.moving && d <= range;
  }

  update(dt: number) {
    if (this.stunGuard > 0) this.stunGuard -= dt;
    if (this.stunT > 0 && !this.dead) {
      this.stunT -= dt;
      if (this.stunT <= 0) this.stunGuard = STORM.stunGuard;
      if (this.stunT <= 0 && (this.action === 'swStunned' || this.action?.endsWith('Hit'))) this.action = null;
    }
    this.blade?.update(dt);
    if (this.target && this.target.alive && this.target.targetKind === 'unit' && !Diplomacy.hostile(this.target.faction, this.faction) && !this.ordered) this.target = null;
    if (this.ai) this.think(dt);
    if (this.retreatTime > 0) {
      this.retreatTime -= dt;
      const sp = Math.abs(this.avatar.clipSpeed(`${this.prefix}Retreat`)) || 0.8;
      const nx = this.pos.x - Math.sin(this.yaw) * sp * dt;
      const nz = this.pos.z - Math.cos(this.yaw) * sp * dt;
      if (this.nav.isFree(nx, nz)) this.pos.set(nx, this.world.groundAt(nx, nz), nz);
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
    if (this.stunT > 0) return 'Atordoado pelo raio';
    if (this.action === 'swKneel' || this.action === 'swKneelIdle') return 'Rendido';
    if (this.transfer) return 'Embarcando/desembarcando';
    if (this.carrier) return this.target ? 'A bordo — atacando' : 'A bordo';
    if (this.target) return 'Em combate';
    if (this.action) return 'Ação: ' + this.action;
    return this.moving ? 'Em movimento' : 'Em guarda';
  }
}

/**
 * Distância horizontal de (x, z) ao corpo de um alvo, comparável à distância entre centros de
 * dois homens a pé: para cavalos (cápsula ao longo do rumo) mede até o eixo do corpo e desconta
 * a largura além de um homem.
 */
export function bodyDist(t: Target, x: number, z: number, tp: THREE.Vector3): number {
  // edifício: até a borda da pegada (a parede), não até o centro
  if (t.targetKind === 'building') {
    const b = t as unknown as { edgeDist?: (x: number, z: number) => number };
    if (b.edgeDist) return Math.max(0, b.edgeDist(x, z) - 1.1);
  }
  const u = t as unknown as { bodyHalf?: number; bodyR?: number; yaw?: number; pos?: THREE.Vector3 };
  if (!u.bodyHalf || u.yaw === undefined || !u.pos) return Math.hypot(tp.x - x, tp.z - z);
  const fx = Math.sin(u.yaw), fz = Math.cos(u.yaw);
  const s = Math.max(-u.bodyHalf, Math.min(u.bodyHalf, (x - u.pos.x) * fx + (z - u.pos.z) * fz));
  const cx = u.pos.x + fx * s, cz = u.pos.z + fz * s;
  return Math.max(0, Math.hypot(x - cx, z - cz) - Math.max(0, (u.bodyR ?? 0.4) - 0.4));
}
