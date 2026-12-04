import * as THREE from 'three';
import type { Game } from '../core/Game';
import { TRIBE } from '../world/MapConfig';
import { TribeVillage } from './TribeVillage';
import { WorkContext } from '../units/WorkContext';
import type { TreeRef } from '../vegetation/VegetationSystem';
import { Worker } from '../units/Worker';
import { Soldier } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import { StormBlade } from './StormBlade';
import { STORM } from './StormConfig';
import { Diplomacy } from '../combat/Factions';
import { RNG } from '../utils/random';
import { HERO } from '../heroes/HeroConfig';
import { BALANCE } from '../config/balance';
import type { ResourceType } from '../game/Economy';
import type { CharacterVariant } from '../units/CharacterAssets';

const NAMES_W = ['Brann', 'Hakon', 'Torvald', 'Ulf', 'Eirik', 'Gorm', 'Skarde', 'Rurik', 'Halvar', 'Bjarke', 'Orm', 'Vidar', 'Kjell', 'Asbjorn', 'Trygve', 'Arne', 'Sten', 'Leif'];
const NAMES_P = ['Sigrun', 'Ragna', 'Ingrid', 'Tove', 'Astrid', 'Hild', 'Ylva', 'Gunnar', 'Ketil', 'Folke', 'Alrik', 'Dagny', 'Frode', 'Solvei', 'Ebbe'];

/** contexto de trabalho da tribo: árvores só no território, minas próprias, armazém próprio */
class TribeWork extends WorkContext {
  findTree(from: THREE.Vector3, workerId: number, near = false): TreeRef | null {
    const t = super.findTree(from, workerId, near);
    if (!t) return null;
    const p = new THREE.Vector3().setFromMatrixPosition(t.matrix);
    if (Math.hypot(p.x - TRIBE.x, p.z - TRIBE.z) > TRIBE.territory + 25) {
      this.releaseTree(t.resourceId);
      return null;
    }
    return t;
  }
}

type Duty = 'patrol' | 'train' | 'rest' | 'guard' | 'raid' | 'home' | 'aid';
interface WarriorMind {
  s: Soldier;
  duty: Duty;
  t: number;
  /** ponto da tarefa atual */
  at: THREE.Vector3 | null;
  wp: number;
  busy: number;
  guardOf?: Worker;
}
interface FarmerMind {
  w: Worker;
  field: number;
  t: number;
  phase: 'go' | 'work' | 'carry';
  spot: THREE.Vector3;
  load: number;
}
export type RaidKind = 'patrol' | 'mines' | 'workers' | 'village' | 'periodic';
interface Raid {
  kind: RaidKind;
  members: Soldier[];
  target: THREE.Vector3;
  phase: 'go' | 'act' | 'home';
  t: number;
  loot: Partial<Record<ResourceType, number>>;
  /** trabalhadores do reino mortos nesta incursão (limite por incursão) */
  victims: Set<number>;
  looted?: boolean;
}

/**
 * A tribo de Tharok: aldeia viva desde o início — trabalhadores cortam, mineram, lavram e
 * transportam para o armazém do salão; guerreiros patrulham, treinam, descansam junto às
 * fogueiras e guardam quem trabalha nas minas. Territorial: expulsa os trabalhadores do reino
 * das suas minas; em guerra, defende a aldeia com a Lâmina da Tempestade; depois da derrota do
 * reino, faz incursões (ataques reais, saque e retorno); rende-se quando suas forças caem.
 */
export class Tribe {
  readonly village: TribeVillage;
  readonly ctx: TribeWork;
  readonly workers: Worker[] = [];
  readonly warriors: WarriorMind[] = [];
  readonly farmers: FarmerMind[] = [];
  tharok!: Soldier;
  private rng = new RNG(7777);
  private respawnT = 0;
  private expelCd = new Map<number, number>();
  readonly raids: Raid[] = [];
  surrendered = false;
  /** Tharok se ajoelhou (rendição em curso/concluída) */
  kneeling = false;
  /** eventos para o arco narrativo */
  onExpel?: (w: Worker) => void;
  onSurrender?: () => void;
  onRaidStart?: (r: Raid) => void;
  onRaidLoot?: (r: Raid, amount: number) => void;
  /** saqueadores mortos: carga devolvida ao reino */
  onRaidRecovered?: (r: Raid, amount: number) => void;
  /** baixas do reino causadas pela tribo (derrota) */
  kills = 0;
  private patrolRing: THREE.Vector3[] = [];
  private tharokHome: THREE.Vector3;

  constructor(private g: Game) {
    this.village = new TribeVillage(g.world, g.nav, { ...g.tex.castle, bark: [g.tex.barkAlbedo, g.tex.barkNormal] });
    g.scene.add(this.village.group);
    const v = this.village;
    this.ctx = new TribeWork(g.world, g.nav, g.vegetation, v.store, g.deposits, g.fx, v.store.economy as never, g.work.eq);
    this.ctx.owner = 'tribe';
    // árvores reservadas compartilhadas com o reino (ninguém corta a mesma árvore)
    (this.ctx as unknown as { claimedTrees: unknown }).claimedTrees = (g.work as unknown as { claimedTrees: unknown }).claimedTrees;
    g.scene.add(this.ctx.group);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = TRIBE.r + 6 + (i % 2) * 7;
      const x = TRIBE.x + Math.cos(a) * r, z = TRIBE.z + Math.sin(a) * r;
      const ok = g.nav.nearestFree ? g.nav.nearestFree(x, z) : null;
      this.patrolRing.push(new THREE.Vector3(ok?.x ?? x, 0, ok?.y ?? z));
    }
    this.tharokHome = (v.hall.points.throne ?? v.hall.points.door).clone();
    g.combat.refuges.barbarians = v.hall.points.door.clone();
    this.populate();
  }

  // ------------------------------------------------------------------ população
  private populate() {
    const g = this.g, v = this.village;
    const door = v.hall.points.door;
    const jobs: (ResourceType | 'farm')[] = ['wood', 'wood', 'wood', 'gold', 'gold', 'iron', 'iron', 'iron', 'clay', 'clay', 'farm', 'farm', 'farm', 'farm', 'farm'];
    jobs.slice(0, STORM.tribe.workers).forEach((job, i) => {
      const variant: CharacterVariant = i % 3 === 2 ? 'barb_worker_f' : 'barb_worker_m';
      const a = this.rng.next() * Math.PI * 2;
      const w = g.units.spawnWorkerIn(variant, door.x + Math.cos(a) * 6, door.z + Math.sin(a) * 6, NAMES_P[i % NAMES_P.length], this.ctx, 'barbarians');
      w.home = () => v.store.gate;
      this.workers.push(w);
      if (job === 'farm') this.startFarmer(w, i);
      else w.assign(job as 'wood' | 'gold' | 'iron' | 'clay');
    });
    for (let i = 0; i < STORM.tribe.warriors; i++) this.spawnWarrior(i, true);
    // Tharok
    const t = g.units.spawnSoldier('swordsman', this.tharokHome.x, this.tharokHome.z, 'Tharok', 'barbarians', 'tharok');
    t.avatar.equip('main', 'tharokSword', 'rightFist');
    t.swordKind = 'tharokSword';
    t.avatar.equip('shield', null, 'leftArm');
    t.avatar.equip('helmet', null, 'head');
    t.avatar.equip('scabbard', 'scabbard', 'hip');
    const T = STORM.tribe.tharok;
    Object.assign(t.stat, { hp: T.hp, dmg: T.dmg, block: T.block, aggro: T.aggro });
    t.hp = t.maxHp = T.hp;
    t.blade = new StormBlade(t, 'tharok');
    t.combat = g.combat;
    t.ai = true;
    t.walkSpeed = 1.5;
    t.runSpeed = 3.6;
    t.yaw = v.hall.yaw;
    this.tharok = t;
  }

  private spawnWarrior(i: number, initial: boolean) {
    const g = this.g, v = this.village;
    const door = v.hall.points.door;
    // malha realista importada (Meshy): cabelo, pintura de guerra e manto de pele já no modelo
    const variant: CharacterVariant = 'barb_guerreiro';
    const p = initial ? this.patrolRing[i % this.patrolRing.length] : door;
    const s = g.units.spawnSoldier('swordsman', p.x + (initial ? this.rng.range(-3, 3) : 0), p.z + (initial ? this.rng.range(-3, 3) : 0), NAMES_W[i % NAMES_W.length], 'barbarians', variant);
    s.avatar.equip('main', 'barbSword', 'rightFist');
    s.swordKind = 'barbSword';
    s.avatar.equip('shield', i % 4 === 3 ? null : 'roundShield', 'leftArm');
    s.avatar.equip('helmet', null, 'head');
    s.avatar.equip('scabbard', null, 'hip');
    const W = STORM.tribe.warrior;
    Object.assign(s.stat, { hp: W.hp, dmg: W.dmg, block: W.block, aggro: W.aggro });
    s.hp = s.maxHp = W.hp;
    s.blade = new StormBlade(s, 'barbarian');
    s.combat = g.combat;
    s.ai = true;
    const duties: Duty[] = ['patrol', 'train', 'rest', 'guard'];
    const m: WarriorMind = { s, duty: duties[i % 4], t: this.rng.range(20, 70), at: null, wp: i, busy: 0 };
    this.warriors.push(m);
    s.onDied = () => {
      if (s.faction === 'barbarians') this.respawnT = Math.max(this.respawnT, STORM.tribe.respawn * 0.5);
    };
    return m;
  }

  // ------------------------------------------------------------------ agricultura simplificada
  private startFarmer(w: Worker, i: number) {
    const fields = this.village.all('tribeField');
    const f = i % fields.length;
    const m: FarmerMind = { w, field: f, t: 0, phase: 'go', spot: this.fieldSpot(f), load: 0 };
    this.farmers.push(m);
    w.avatar.equip('main', 'hoe', 'twoHandLtoR');
    this.farmGo(m);
  }
  private fieldSpot(f: number) {
    const b = this.village.all('tribeField')[f];
    const k = `row${Math.floor(this.rng.next() * 6)}`;
    return (b.points[k] ?? b.pos).clone();
  }
  private farmGo(m: FarmerMind) {
    m.phase = 'go';
    m.spot = this.fieldSpot(m.field);
    m.w.moveTo(m.spot.x, m.spot.z, () => {
      m.phase = 'work';
      m.t = 8 + this.rng.next() * 6;
      m.w.playAction(this.rng.next() < 0.6 ? 'hoe' : 'tend', undefined, 0.3);
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
  }
  private updateFarmer(m: FarmerMind, dt: number) {
    const w = m.w;
    if (w.dead || w.fleeing) return;
    if (m.phase === 'work') {
      m.t -= dt;
      if (m.t <= 0) {
        m.load += 3;
        w.action = null;
        if (m.load >= STORM.tribe.carry) {
          m.phase = 'carry';
          w.avatar.equip('main', null, 'rightFist');
          w.avatar.equip('carry', 'basket', 'basket');
          const d = this.village.store.dropFor('barley');
          w.moveTo(d.stand.x, d.stand.z, () => {
            w.faceTo(d.facing, () =>
              w.playAction('deposit', () => {
                this.village.store.addStock('barley', m.load);
                m.load = 0;
                w.avatar.equip('carry', null, 'basket');
                w.avatar.equip('main', 'hoe', 'twoHandLtoR');
                w.action = null;
                this.farmGo(m);
              }),
            );
          }, { clip: 'carryBasket', speed: BALANCE.walkSpeed * 0.9 });
        } else this.farmGo(m);
      }
    } else if (m.phase === 'go' && !w.moving && !w.action) this.farmGo(m);
  }

  // ------------------------------------------------------------------ guerreiros
  private nextDuty(m: WarriorMind) {
    if (this.surrendered) {
      m.duty = this.rng.next() < 0.5 ? 'rest' : 'train';
    } else {
      const r = this.rng.next();
      m.duty = r < 0.3 ? 'patrol' : r < 0.55 ? 'train' : r < 0.78 ? 'rest' : 'guard';
    }
    m.t = this.rng.range(45, 110);
    m.at = null;
    m.busy = 0;
    m.guardOf = undefined;
  }

  private walk(s: Soldier, p: THREE.Vector3, then?: () => void, run = false) {
    return s.moveTo(p.x, p.z, then, { clip: run ? 'swRun' : 'swWalk', speed: run ? s.runSpeed : s.walkSpeed });
  }

  private updateWarrior(m: WarriorMind, dt: number, foe: Unit | null) {
    const s = m.s;
    if (s.dead || s.stunT > 0 || s.blade?.state === 'charging' || m.duty === 'raid' || m.duty === 'aid') return;
    // não persegue além do território: larga o alvo e volta (ou alvo em retirada)
    const tg = s.target as unknown as { retreatT?: number } | null;
    if (s.target && (Math.hypot(s.pos.x - TRIBE.x, s.pos.z - TRIBE.z) > TRIBE.territory + 14 || (tg?.retreatT ?? 0) > 0)) {
      s.target = null;
      s.march = null;
      this.walk(s, this.village.center, undefined, true);
      m.busy = 4;
      return;
    }
    // aldeia invadida: todos largam o que fazem e correm para enfrentar o inimigo
    if (foe && !this.kneeling) {
      if (s.action === 'swKneelIdle' || s.action === 'swKneel') s.action = null;
      if (!s.target && (!s.moving || (m.busy -= dt) <= 0)) {
        m.busy = 1.5;
        s.march = foe.pos.clone();
        this.walk(s, foe.pos, undefined, true);
      }
      m.at = null;
      return;
    }
    if (s.target) return;
    m.t -= dt;
    if (m.t <= 0) this.nextDuty(m);
    m.busy -= dt;
    const v = this.village;
    switch (m.duty) {
      case 'patrol': {
        if (!s.moving && m.busy <= 0) {
          m.wp = (m.wp + 1) % this.patrolRing.length;
          this.walk(s, this.patrolRing[m.wp], () => (m.busy = this.rng.range(2, 6)));
        }
        break;
      }
      case 'train': {
        const tr = v.all('tribeTraining')[0];
        if (!m.at) {
          const k = this.rng.next() < 0.5 ? `spot${Math.floor(this.rng.next() * 4)}` : `spar${Math.floor(this.rng.next() * 3)}`;
          m.at = (tr.points[k] ?? tr.pos).clone();
          this.walk(s, m.at, () => (m.busy = 0));
          m.busy = 30;
        } else if (!s.moving && m.busy <= 0) {
          // golpes no boneco/no ar (sem dano): alterna corte horizontal e vertical e defesa
          const dum = Object.entries(tr.points).filter(([k]) => k.startsWith('spot')).map(([, p]) => p);
          const near = dum.reduce((a, b) => (a.distanceTo(s.pos) < b.distanceTo(s.pos) ? a : b), dum[0]);
          const fy = Math.atan2(near.x - s.pos.x, (near.z - 1.4) - s.pos.z);
          s.faceTo(fy);
          const r = this.rng.next();
          s.playAction(r < 0.4 ? 'swAttackH' : r < 0.8 ? 'swAttackV' : 'swBlock', () => (s.action = null), 0.25);
          m.busy = this.rng.range(1.6, 3.2);
        }
        break;
      }
      case 'rest': {
        if (!m.at) {
          const fires = v.all('tribeFire');
          const f = fires[Math.floor(this.rng.next() * fires.length)];
          const seats = Object.entries(f.points).filter(([k]) => k.startsWith('seat')).map(([, p]) => p);
          m.at = seats[Math.floor(this.rng.next() * seats.length)].clone();
          const fire = f.pos;
          this.walk(s, m.at, () => {
            s.faceTo(Math.atan2(fire.x - s.pos.x, fire.z - s.pos.z), () => {
              // descansa ajoelhado junto ao fogo
              s.playAction('swKneelIdle', undefined, 0.6);
            });
          });
        }
        break;
      }
      case 'guard': {
        // acompanha um trabalhador das minas/lavouras
        if (!m.guardOf || m.guardOf.dead) {
          const list = this.workers.filter((w) => !w.dead && (w.busy || this.farmers.some((f) => f.w === w)));
          m.guardOf = list[Math.floor(this.rng.next() * list.length)];
        }
        const w = m.guardOf;
        if (w && !s.moving && m.busy <= 0) {
          const d = w.pos.distanceTo(s.pos);
          if (d > 7) {
            const a = this.rng.next() * Math.PI * 2;
            this.walk(s, new THREE.Vector3(w.pos.x + Math.cos(a) * 4, 0, w.pos.z + Math.sin(a) * 4), () => (m.busy = this.rng.range(3, 7)));
          } else {
            s.faceTo(Math.atan2(s.pos.x - w.pos.x, s.pos.z - w.pos.z) + this.rng.range(-0.8, 0.8));
            m.busy = this.rng.range(3, 6);
          }
        }
        break;
      }
      case 'home': {
        if (!s.moving && m.busy <= 0) {
          this.walk(s, v.hall.points.door, () => this.nextDuty(m));
          m.busy = 10;
        }
        break;
      }
    }
    // ao sair do descanso, levanta-se
    if (m.duty !== 'rest' && (s.action === 'swKneelIdle' || s.action === 'swKneel') && !this.surrendered) s.action = null;
  }

  // ------------------------------------------------------------------ território: expulsão das minas
  private guardMines(dt: number) {
    if (Diplomacy.tribe !== 'neutral') return;
    for (const [id, t] of this.expelCd) this.expelCd.set(id, t - dt);
    for (const u of this.g.units.units) {
      if (u.dead || u.kind !== 'worker' || u.faction !== 'kingdom') continue;
      const w = u as Worker;
      if (!this.village.inTerritory(w.pos.x, w.pos.z, TRIBE.territory + 6)) continue;
      // está a caminho de uma mina da tribo ou trabalhando nela
      const near = this.g.deposits.deposits.some((d) => d.owner === 'tribe' && d.center.distanceTo(w.pos) < 16);
      if (!near && !this.village.inTerritory(w.pos.x, w.pos.z, TRIBE.r)) continue;
      if ((this.expelCd.get(w.id) ?? 0) > 0) continue;
      this.expelCd.set(w.id, 12);
      // o guerreiro mais próximo vai até ele, ergue a espada e o trabalhador recua
      const free = this.warriors.filter((m) => !m.s.dead && !m.s.target && m.duty !== 'raid').sort((a, b) => a.s.pos.distanceTo(w.pos) - b.s.pos.distanceTo(w.pos))[0];
      if (free) {
        free.duty = 'guard';
        free.t = 30;
        free.at = null;
        free.busy = 6;
        this.walk(free.s, w.pos.clone().lerp(free.s.pos, 0.25), () => {
          free.s.faceTo(Math.atan2(w.pos.x - free.s.pos.x, w.pos.z - free.s.pos.z), () => free.s.playAction('swDraw', () => (free.s.action = null), 0.2));
        }, true);
      }
      const ww = w;
      setTimeout(() => {
        if (ww.dead) return;
        ww.recall();
        const h = ww.home?.() ?? this.g.combat.refuge;
        ww.flee(h);
        setTimeout(() => ww.fleeing && ww.resume(), 9000);
      }, 1600);
      this.onExpel?.(w);
    }
  }

  // ------------------------------------------------------------------ incursões
  /** inicia uma incursão real: o grupo sai do salão, ataca/saqueia e volta */
  raid(kind: RaidKind): Raid | null {
    if (this.surrendered) return null;
    const party = STORM.raids.party[kind];
    const free = this.warriors.filter((m) => !m.s.dead && m.duty !== 'raid' && !m.s.target).slice(0, party);
    if (!free.length) return null;
    const target = this.raidTarget(kind);
    if (!target) return null;
    const r: Raid = { kind, members: free.map((m) => m.s), target, phase: 'go', t: 0, loot: {}, victims: new Set() };
    for (const m of free) {
      m.duty = 'raid';
      m.s.action = null;
      const a = this.rng.next() * Math.PI * 2;
      this.walk(m.s, new THREE.Vector3(target.x + Math.cos(a) * 3, 0, target.z + Math.sin(a) * 3), undefined, true);
      m.s.march = target.clone();
    }
    this.raids.push(r);
    this.onRaidStart?.(r);
    return r;
  }

  private raidTarget(kind: RaidKind): THREE.Vector3 | null {
    const g = this.g;
    const kc = g.kc;
    const hall = kc.buildings.hall ?? kc.buildings.port;
    const from = this.village.center;
    if (kind === 'village' || kind === 'periodic') return hall ? hall.point('door').clone() : null;
    if (kind === 'patrol') {
      // instalações periféricas: o edifício do reino mais próximo da tribo
      const bs = kc.buildings.buildings.filter((b) => b.alive);
      const b = bs.sort((a, c) => a.pos.distanceTo(from) - c.pos.distanceTo(from))[0];
      return b ? b.pos.clone().lerp(from, 0.25) : null;
    }
    // minas, lavouras distantes ou trabalhadores do reino
    const ws = g.units.units.filter((u) => !u.dead && u.kind === 'worker' && u.faction === 'kingdom' && (u as Worker).busy) as Worker[];
    if (!ws.length) return hall ? hall.point('door').clone() : null;
    const hp = hall?.pos ?? from;
    const pick = kind === 'mines' ? ws.sort((a, b) => b.pos.distanceTo(hp) - a.pos.distanceTo(hp))[0] : ws.sort((a, b) => a.pos.distanceTo(from) - b.pos.distanceTo(from))[0];
    return pick.pos.clone();
  }

  /** a CombatSystem pergunta: este guerreiro pode atacar este trabalhador? (só em incursão) */
  raidMayHit = (a: Unit, w: Unit) => {
    const r = this.raids.find((x) => x.members.includes(a as Soldier));
    if (!r || r.kind === 'patrol') return false;
    // poucas vítimas por incursão; contra a aldeia só quem estiver colado ao guerreiro
    if (r.victims.size >= STORM.raids.maxVictims) return false;
    return a.pos.distanceTo(w.pos) < (r.kind === 'mines' || r.kind === 'workers' ? 26 : 5);
  };

  private updateRaids(dt: number) {
    const kc = this.g.kc;
    for (const r of [...this.raids]) {
      r.t += dt;
      const alive = r.members.filter((s) => !s.dead);
      const home = this.village.hall.points.door;
      for (const s of alive) {
        const t = s.target as Unit | null;
        if (t && (t as Unit).kind === 'worker' && t.dead) r.victims.add(t.id);
      }
      if (!alive.length) {
        // todos os saqueadores caíram: o reino recolhe o que eles carregavam
        let back = 0;
        for (const [res, n] of Object.entries(r.loot)) {
          kc.store.addStock(res as ResourceType, n!);
          kc.economy.deposit(res as ResourceType, n!);
          back += n!;
        }
        if (back >= 1) this.onRaidRecovered?.(r, back);
        this.raids.splice(this.raids.indexOf(r), 1);
        continue;
      }
      const lead = alive[0];
      if (r.phase === 'go' && (lead.pos.distanceTo(r.target) < 9 || r.t > 160)) {
        r.phase = 'act';
        r.t = 0;
      }
      if (r.phase === 'act') {
        // saque: tira do estoque interno do reino (nada aparece do nada) e leva para casa
        if (r.kind !== 'patrol' && r.t > 6 && !r.looted) {
          r.looted = true;
          const eco = kc.economy;
          let total = 0;
          const hall = kc.buildings.hall ?? kc.buildings.port;
          const atStore = !!hall && hall.point('door').distanceTo(lead.pos) < 40;
          // longe do armazém: levam o minério das minas próximas (nada sai do estoque do Salão)
          if (!atStore)
            for (const d of this.g.deposits.deposits) {
              if (d.owner === 'tribe' || d.hidden || d.depleted || d.kind === 'clay' || d.center.distanceTo(lead.pos) > 30) continue;
              const n = d.take(Math.min(STORM.raids.stealMax, d.amount));
              if (n <= 0) continue;
              r.loot[d.kind as ResourceType] = (r.loot[d.kind as ResourceType] ?? 0) + n;
              total += n;
            }
          if (atStore) for (const res of ['wood', 'gold', 'iron', 'clay', 'potato', 'quinoa', 'barley', 'fava', 'wool', 'milk'] as ResourceType[]) {
            const have = eco.stock[res] ?? 0;
            if (have <= 0) continue;
            const take = Math.min(have * STORM.raids.steal, STORM.raids.stealMax / 2, have);
            if (take < 1) continue;
            eco.stock[res] -= take;
            kc.store.removeStock?.(res, take);
            r.loot[res] = take;
            total += take;
          }
          eco.changed();
          if (total > 0) for (const s of alive) s.avatar.equip('back', 'basket', 'back');
          this.onRaidLoot?.(r, total);
        }
        const fighting = alive.some((s) => s.target && s.target.alive);
        const hurt = alive.reduce((a, s) => a + s.hp / s.maxHp, 0) / alive.length < 0.45 || alive.length < r.members.length * 0.5;
        if ((!fighting && r.t > (r.kind === 'patrol' ? 25 : 18)) || hurt || r.t > 70) {
          r.phase = 'home';
          r.t = 0;
          for (const s of alive) {
            s.target = null;
            s.march = null;
            this.walk(s, home, undefined, true);
          }
        }
      }
      if (r.phase === 'home') {
        for (const s of alive) if (!s.moving && !s.target && s.pos.distanceTo(home) > 6) this.walk(s, home, undefined, true);
        if (lead.pos.distanceTo(home) < 8 || r.t > 200) {
          for (const [res, n] of Object.entries(r.loot)) this.village.store.addStock(res as ResourceType, n!);
          for (const s of r.members) {
            s.avatar.equip('back', null, 'back');
            const m = this.warriors.find((w) => w.s === s);
            if (m) this.nextDuty(m);
          }
          this.raids.splice(this.raids.indexOf(r), 1);
        }
      }
    }
  }

  // ------------------------------------------------------------------ rendição
  /** forças da tribo derrotadas (guerreiros vivos perto da aldeia) */
  forcesLeft() {
    return this.warriors.filter((m) => !m.s.dead && m.s.faction === 'barbarians').length;
  }

  private burstCd = 6;
  /** descarga de área de Tharok (lâmina acesa, inimigos colados): atordoa e fere todos em volta */
  onBurst?: (p: THREE.Vector3) => void;
  private updateTharok(dt: number, foe: Unit | null) {
    const t = this.tharok;
    if (!t || t.dead) return;
    this.burstCd -= dt;
    if (!this.kneeling && t.blade?.active && this.burstCd <= 0 && t.stunT <= 0) {
      const near = this.g.units.units.filter((u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && !u.carrier && u.pos.distanceTo(t.pos) < 4.5);
      if (near.length >= 2) {
        this.burstCd = STORM.tribe.tharok.burstCd;
        t.playAction('swAttackV', () => (t.action = null), 0.15);
        const B = STORM.tribe.tharok;
        setTimeout(() => {
          if (t.dead || this.kneeling) return;
          this.onBurst?.(t.pos.clone());
          for (const u of near) if (!u.dead) u.hit(B.burstDmg, t.pos, { by: t, elemental: B.burstDmg * 0.5, stun: B.burstStun, heavy: true } as never);
        }, 380);
      }
    }
    // a aldeia invadida: Tharok sai do salão e entra na luta
    if (foe && !this.kneeling && !t.target && t.hp > t.maxHp * STORM.surrenderAt && !t.moving && t.stunT <= 0) {
      t.march = foe.pos.clone();
      this.walk(t, foe.pos, undefined, true);
    }
    if (this.kneeling) {
      t.hp = Math.max(t.hp, 1);
      return;
    }
    const T = STORM.tribe.tharok;
    // nunca morre antes de render-se: no limite, recua para o salão (e se rende sem forças)
    if (t.hp < t.maxHp * 0.06) t.hp = t.maxHp * 0.06;
    const critical = t.hp <= t.maxHp * STORM.surrenderAt;
    if (critical && Diplomacy.tribe === 'war' && this.forcesLeft() <= STORM.surrenderForces) return this.surrender();
    // sem guerreiros e com o exército do reino dentro da aldeia: Tharok depõe a espada mesmo ferido de leve
    if (Diplomacy.tribe === 'war' && this.forcesLeft() === 0) {
      const inVillage = this.g.units.units.filter((u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && Math.hypot(u.pos.x - TRIBE.x, u.pos.z - TRIBE.z) < TRIBE.territory).length;
      if (inVillage >= 4) return this.surrender();
    }
    if (!t.target) {
      // só se recupera longe do combate (sem tropas do reino por perto)
      if (!this.g.combat.threatNear(t.pos, 'barbarians', 40)) t.hp = Math.min(t.maxHp, t.hp + T.regen * dt);
      if (!foe && !t.moving && !t.action && t.pos.distanceTo(this.tharokHome) > 4) this.walk(t, this.tharokHome);
      // não se afasta da aldeia para perseguir
    } else if (t.pos.distanceTo(this.village.center) > TRIBE.territory + 10) {
      t.target = null;
      this.walk(t, this.tharokHome, undefined, true);
    }
    if (critical && this.forcesLeft() > STORM.surrenderForces && t.target) {
      // recua para trás dos seus guerreiros
      t.target = null;
      this.walk(t, this.village.hall.points.door, undefined, true);
    }
  }

  /** Tharok depõe a espada e ajoelha-se; a tribo cessa o combate */
  surrender() {
    if (this.kneeling) return;
    this.kneeling = true;
    const t = this.tharok;
    t.blade?.extinguish(false);
    t.target = null;
    t.march = null;
    t.ai = false;
    t.stop();
    t.stunT = 0;
    for (const m of this.warriors) {
      m.s.blade?.extinguish(false);
      m.s.target = null;
      m.s.march = null;
      m.duty = 'home';
      m.busy = 0;
    }
    for (const r of this.raids) for (const s of r.members) s.target = null;
    this.raids.length = 0;
    Diplomacy.tribe = 'allied';
    // o reino para de atacar
    for (const u of this.g.units.units) {
      const s = u as Soldier;
      if (s.faction === 'kingdom' && s.target && (s.target as Unit).faction === 'barbarians') {
        s.target = null;
        s.march = null;
        s.ordered = false;
      }
    }
    t.playAction('swKneel', () => {
      t.playAction('swKneelIdle', undefined, 0.4);
    }, 0.3);
    this.onSurrender?.();
  }

  /** depois das falas: Tharok levanta-se (aliado), a aldeia segue funcionando */
  rise() {
    const t = this.tharok;
    this.surrendered = true;
    if (!t || t.dead) return;
    t.playAction('swKneelRise', () => {
      t.action = null;
      t.ai = true;
      t.avatar.equip('main', 'tharokSword', 'rightFist');
    }, 0.3);
  }

  // ------------------------------------------------------------------ aliança: reforços ao reino
  /** esquadrão enviado em socorro do reino (sai a pé da aldeia, luta e os sobreviventes voltam) */
  private aid: { members: WarriorMind[]; at: THREE.Vector3; quiet: number; back: boolean } | null = null;
  private aidCd = 0;
  private aidScan = 0;
  /** eventos para a interface */
  onAid?: (n: number, at: THREE.Vector3) => void;
  onAidHome?: (n: number) => void;
  /** pontos do reino que a tribo defende (Salão, Porto, edifícios), injetado pelo jogo */
  kingdomSites: () => THREE.Vector3[] = () => [];

  /** ameaça ao reino: centro dos inimigos (não-lobos) perto de um local do reino */
  private kingdomThreat(): { at: THREE.Vector3; n: number } | null {
    const A = HERO.allies;
    const sites = this.kingdomSites();
    let best: { at: THREE.Vector3; n: number } | null = null;
    for (const site of sites) {
      let n = 0;
      const c = new THREE.Vector3();
      for (const u of this.g.units.units) {
        if (u.dead || u.kind === 'worker' || u.carrier || !Diplomacy.hostile(u.faction, 'kingdom') || u.faction === 'barbarians') continue;
        if (Math.hypot(u.pos.x - site.x, u.pos.z - site.z) > A.detect) continue;
        n++;
        c.add(u.pos);
      }
      if (n >= A.minThreat && (!best || n > best.n)) best = { at: c.multiplyScalar(1 / n), n };
    }
    return best;
  }
  private updateAid(dt: number) {
    if (!this.surrendered || Diplomacy.tribe !== 'allied') return;
    const A = HERO.allies;
    this.aidCd -= dt;
    this.aidScan -= dt;
    const a = this.aid;
    if (!a) {
      if (this.aidCd > 0 || this.aidScan > 0) return;
      this.aidScan = 2;
      const th = this.kingdomThreat();
      if (!th) return;
      const free = this.warriors.filter((m) => !m.s.dead && m.duty !== 'raid' && m.s.faction === 'barbarians').sort((x, y) => x.s.pos.distanceTo(th.at) - y.s.pos.distanceTo(th.at)).slice(0, A.squad);
      if (!free.length) return;
      for (const m of free) {
        m.duty = 'aid';
        m.s.ai = true;
        m.s.march = th.at.clone();
        m.s.target = null;
        m.s.stat.aggro = 30;
        this.walk(m.s, th.at, undefined, true);
      }
      this.aid = { members: free, at: th.at.clone(), quiet: 0, back: false };
      this.onAid?.(free.length, th.at);
      return;
    }
    const alive = a.members.filter((m) => !m.s.dead);
    if (!alive.length) {
      this.aid = null;
      this.aidCd = A.cooldown;
      return;
    }
    if (!a.back) {
      // a ameaça se move: o esquadrão acompanha o centro dos inimigos
      this.aidScan -= dt;
      if (this.aidScan <= 0) {
        this.aidScan = 3;
        const th = this.kingdomThreat();
        if (th) {
          a.at.copy(th.at);
          a.quiet = 0;
          for (const m of alive) if (!m.s.target) m.s.march = th.at.clone();
        }
      }
      const fighting = alive.some((m) => m.s.target) || this.g.combat.threatNear(a.at, 'barbarians', 35);
      a.quiet = fighting ? 0 : a.quiet + dt;
      if (a.quiet > A.returnAfter) {
        a.back = true;
        for (const m of alive) {
          m.s.march = null;
          m.s.target = null;
          m.s.retreatT = 60;
          this.walk(m.s, this.village.center, undefined, false);
        }
      }
      return;
    }
    // de volta à aldeia
    let home = true;
    for (const m of alive) {
      if (Math.hypot(m.s.pos.x - TRIBE.x, m.s.pos.z - TRIBE.z) < TRIBE.r + 6) continue;
      home = false;
      if (!m.s.moving) this.walk(m.s, this.village.center);
    }
    if (home) {
      for (const m of alive) {
        m.s.retreatT = 0;
        m.s.stat.aggro = STORM.tribe.warrior.aggro;
        this.nextDuty(m);
      }
      this.onAidHome?.(alive.length);
      this.aid = null;
      this.aidCd = A.cooldown;
    }
  }

  // ------------------------------------------------------------------ quadro
  update(dt: number) {
    this.updateAid(dt);
    this.village.update(dt, this.g.naval.fx);
    for (const f of this.farmers) this.updateFarmer(f, dt);
    // inimigo dentro do território (guerra): o mais próximo do salão
    let foe: Unit | null = null;
    if (Diplomacy.tribe === 'war' && !this.kneeling) {
      let bd = TRIBE.territory + 8;
      for (const u of this.g.units.units) {
        if (u.dead || u.faction !== 'kingdom' || u.kind === 'worker' || u.carrier) continue;
        const d = Math.hypot(u.pos.x - TRIBE.x, u.pos.z - TRIBE.z);
        if (d < bd) {
          bd = d;
          foe = u;
        }
      }
    }
    for (const m of this.warriors) this.updateWarrior(m, dt, foe);
    this.updateTharok(dt, foe);
    this.guardMines(dt);
    this.updateRaids(dt);
    // trabalhadores ociosos (após fuga) voltam ao trabalho
    for (const w of this.workers) if (!w.dead && w.available && !this.farmers.some((f) => f.w === w)) w.assign(['wood', 'gold', 'iron', 'clay'][w.id % 4] as 'wood');
    // reposição de guerreiros (o ferreiro da tribo arma um novo guerreiro com ferro e comida);
    // aliada, a tribo continua repondo as forças que envia em socorro do reino
    if (!this.kneeling) {
      this.respawnT -= dt;
      const alive = this.forcesLeft();
      const st = this.village.store.stock;
      if (alive < STORM.tribe.warriors && this.respawnT <= 0 && !this.g.combat.threatNear(this.village.center, 'barbarians', 60)) {
        this.respawnT = STORM.tribe.respawn;
        // economia tribal: um novo guerreiro custa ferro e cevada do armazém da aldeia
        if (st.iron < 6 || st.barley < 6) return;
        this.village.store.removeStock('iron', 6);
        this.village.store.removeStock('barley', 6);
        // remove corpos antigos para não acumular
        const dead = this.warriors.find((m) => m.s.dead);
        if (dead) {
          this.g.units.remove(dead.s);
          this.warriors.splice(this.warriors.indexOf(dead), 1);
        }
        this.spawnWarrior(this.warriors.length + this.rng.int(0, 9), false);
      }
    }
  }

  /** testes: repõe na hora os guerreiros mortos (sem custo) */
  rearm() {
    for (let i = this.warriors.length - 1; i >= 0; i--) {
      const m = this.warriors[i];
      if (!m.s.dead) continue;
      this.g.units.remove(m.s);
      this.warriors.splice(i, 1);
    }
    while (this.forcesLeft() < STORM.tribe.warriors) this.spawnWarrior(this.warriors.length + this.rng.int(0, 9), false);
  }

  serialize() {
    return {
      stock: { ...this.village.store.stock },
      surrendered: this.surrendered,
      kneeling: this.kneeling,
      warriors: this.forcesLeft(),
      tharokHp: this.tharok?.hp ?? 0,
    };
  }
  load(d: ReturnType<Tribe['serialize']>) {
    for (const [k, v] of Object.entries(d.stock)) {
      this.village.store.stock[k] = 0;
      this.village.store.addStock(k as ResourceType, v);
    }
    // guerreiros perdidos continuam perdidos (até a reposição)
    const extra = this.forcesLeft() - d.warriors;
    for (let i = 0; i < extra; i++) {
      const m = this.warriors.find((w) => !w.s.dead);
      if (m) {
        this.g.units.remove(m.s);
        this.warriors.splice(this.warriors.indexOf(m), 1);
      }
    }
    if (this.tharok) this.tharok.hp = Math.max(1, d.tharokHp);
    if (d.surrendered || d.kneeling) {
      this.kneeling = true;
      this.surrendered = true;
      Diplomacy.tribe = 'allied';
    }
  }
}
