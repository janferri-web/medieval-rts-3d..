import * as THREE from 'three';
import type { KingdomController } from './KingdomController';
import type { Worker } from '../units/Worker';
import { Soldier, SoldierKind, COMBAT } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { Building } from '../buildings/Building';
import { BALANCE } from '../config/balance';
import { counterMul, classOf } from '../config/counters';
import { counterRow } from '../ui/CounterUI';
import { card, el, icon, bar, costHtml } from '../ui/KingdomUI';
import { SHIP_SPECS, ShipClass, type CcShipClass } from '../naval/ShipTypes';
import type { Ship } from '../naval/Ship';
import type { Cost } from './Economy';
import { CavalrySystem, MountedKind, MOUNTED } from '../units/Cavalry';

export type RecruitKind = SoldierKind | MountedKind | 'packHorse';

export interface UnitSpec {
  kind: RecruitKind;
  name: string;
  coins: number;
  pop: number;
  time: number;
  at: 'barracks' | 'stable';
  /** atributos exibidos/usados: velocidade (m/s), ataque, defesa, vida, alcance */
  speed: number;
  atk: number;
  def: number;
  hp: number;
  range: number;
}

/** Tropas recrutáveis — valores configuráveis. */
export const UNIT_SPECS: Record<RecruitKind, UnitSpec> = {
  swordsman: { kind: 'swordsman', name: 'Espadachim', coins: 80, pop: 1, time: 7, at: 'barracks', speed: BALANCE.troopWalk, atk: COMBAT.swordsman.dmg, def: 35, hp: COMBAT.swordsman.hp, range: COMBAT.swordsman.reach },
  spearman: { kind: 'spearman', name: 'Lanceiro', coins: 60, pop: 1, time: 6, at: 'barracks', speed: BALANCE.troopWalk, atk: COMBAT.spearman.dmg, def: 15, hp: COMBAT.spearman.hp, range: COMBAT.spearman.reach },
  archer: { kind: 'archer', name: 'Arqueiro', coins: 100, pop: 1, time: 9, at: 'barracks', speed: BALANCE.troopWalk, atk: COMBAT.archer.dmg, def: 0, hp: COMBAT.archer.hp, range: COMBAT.archer.range! },
  lightCav: { kind: 'lightCav', name: 'Cavalaria leve', coins: 150, pop: 1, time: 10, at: 'stable', speed: MOUNTED.lightCav.gallop, atk: MOUNTED.lightCav.dmg, def: MOUNTED.lightCav.armor * 100, hp: MOUNTED.lightCav.hp, range: MOUNTED.lightCav.reach },
  heavyCav: { kind: 'heavyCav', name: 'Cavalaria pesada', coins: 250, pop: 1, time: 14, at: 'stable', speed: MOUNTED.heavyCav.gallop, atk: MOUNTED.heavyCav.dmg, def: MOUNTED.heavyCav.armor * 100, hp: MOUNTED.heavyCav.hp, range: MOUNTED.heavyCav.reach },
  horseArcher: { kind: 'horseArcher', name: 'Arqueiro montado', coins: 180, pop: 1, time: 12, at: 'stable', speed: MOUNTED.horseArcher.gallop, atk: MOUNTED.horseArcher.dmg, def: MOUNTED.horseArcher.armor * 100, hp: MOUNTED.horseArcher.hp, range: MOUNTED.horseArcher.reach },
  packHorse: { kind: 'packHorse', name: 'Cavalo de transporte', coins: 100, pop: 0, time: 7, at: 'stable', speed: 1.6, atk: 0, def: 0, hp: 300, range: 0 },
};

interface QueueItem {
  id: number;
  spec: UnitSpec;
  worker: Worker | null;
  entered: boolean;
  t: number;
  paid: number;
  /** dispensa: o soldado volta a ser trabalhador */
  dismiss?: { unit: Unit };
}

/** custo e tempo das embarcações construídas no Porto */
/** recrutas treinados ao mesmo tempo em cada edifício */
export const RECRUIT_PARALLEL = 3;

export type BuildClass = Exclude<ShipClass, 'cargo' | CcShipClass>;
export const SHIP_BUILD: Record<BuildClass, { cost: Cost; time: number }> = {
  caravel: { cost: { wood: 180, iron: 40, coins: 120 }, time: 40 },
  nau: { cost: { wood: 320, iron: 90, coins: 260 }, time: 60 },
  galleon: { cost: { wood: 520, iron: 160, coins: 450 }, time: 85 },
  // barcos da campanha (A Coroa da Serra): sem canhões
  rp_scout: { cost: { wood: 90, coins: 40 }, time: 22 },
  rp_colonist: { cost: { wood: 160, iron: 20, coins: 80 }, time: 36 },
  rp_archer: { cost: { wood: 220, iron: 50, coins: 140 }, time: 46 },
  rp_cargo: { cost: { wood: 240, iron: 30, coins: 120 }, time: 50 },
};
/** nome curto de cada classe (cartões do estaleiro, nomes da frota) */
export const SHIP_SHORT: Record<BuildClass, string> = {
  caravel: 'Caravela',
  nau: 'Nau',
  galleon: 'Galeão',
  rp_scout: 'Batedor',
  rp_colonist: 'Colonos',
  rp_archer: 'Arqueiros',
  rp_cargo: 'Carga',
};

/**
 * Recrutamento (Quartel e Estábulo), dispensa, ordens e formações das tropas, e estaleiro naval.
 * Cada recruta exige um morador disponível e ouro, reservados na confirmação; o trabalhador caminha até
 * o edifício, entra, treina e sai equipado. A população total não muda na conversão.
 */
export class RecruitSystem {
  readonly queues: Record<'barracks' | 'stable', QueueItem[]> = { barracks: [], stable: [] };
  private nextId = 1;
  readonly cavalry: CavalrySystem;
  /** navios em construção junto ao Porto */
  readonly shipyard: { cls: BuildClass; t: number; total: number; ship: Ship; workers: Worker[]; retry: number }[] = [];
  readonly fleet: Ship[] = [];

  constructor(private k: KingdomController) {
    const g = (k as unknown as { g: import('../core/Game').Game }).g;
    this.cavalry = new CavalrySystem(g);
    Soldier.atkMul = (s) => (s.faction !== 'kingdom' ? 1 : s.kind === 'archer' ? k.kingdom.arrowMul : s.kind === 'swordsman' ? k.kingdom.swordMul : 1);
    Soldier.defMul = (s) => (s.faction === 'kingdom' ? k.kingdom.armorMul : 1);
    // vantagens entre classes (tabela única em config/counters); edifícios têm o dano próprio (Building.hit)
    Soldier.bonusVs = (s, t) => (t.targetKind === 'building' ? 1 : counterMul(s, t, s.kind === 'archer'));
  }

  private get g() {
    return (this.k as unknown as { g: import('../core/Game').Game }).g;
  }

  mountedCount() {
    return this.cavalry.riders.filter((r) => !r.dead).length;
  }

  // ------------------------------------------------------------------ recrutamento
  recruitKind(kind: RecruitKind, n = 1) {
    this.recruitMany(UNIT_SPECS[kind], n);
  }
  /** quantidade escolhida no painel de cada edifício (1, 3, 5, 10) */
  readonly qty: Record<'barracks' | 'stable', number> = { barracks: 1, stable: 1 };
  /** quantos dá para recrutar agora (ouro e trabalhadores disponíveis) */
  canRecruit(spec: UnitSpec) {
    const byCoins = Math.floor(this.k.economy.coins / Math.max(1, spec.coins));
    return spec.pop > 0 ? Math.min(byCoins, this.k.available().length) : byCoins;
  }
  /** recruta até `n` de uma vez (para no que faltar de ouro/trabalhadores); devolve quantos entraram na fila */
  recruitMany(spec: UnitSpec, n: number) {
    let done = 0;
    for (let i = 0; i < n; i++) {
      if (!this.recruit(spec, i > 0)) break;
      done++;
    }
    if (done > 1) this.k.toasts.say(`${done} × ${spec.name} na fila`, spec.at === 'stable' ? 'horse' : 'soldier');
    return done;
  }
  recruit(spec: UnitSpec, quiet = false): boolean {
    const b = this.k.buildings.doneOf(spec.at);
    if (!b) return false;
    const e = this.k.economy;
    if (e.coins < spec.coins) {
      if (!quiet) this.k.toasts.say('Ouro insuficiente', 'coins');
      return false;
    }
    let w: Worker | null = null;
    if (spec.pop > 0) {
      w = this.k.takeAvailable(b.pos);
      if (!w) return false;
    }
    e.coins -= spec.coins;
    e.changed();
    const it: QueueItem = { id: this.nextId++, spec, worker: w, entered: !w, t: 0, paid: spec.coins };
    this.queues[spec.at].push(it);
    if (w) this.walkIn(w, b, it);
    this.k.refreshTop();
    return true;
  }

  private walkIn(w: Worker, b: Building, it: QueueItem) {
    w.reserved = true;
    const door = b.point('door');
    const ok = w.moveTo(door.x, door.z, () => {
      // entra no edifício
      w.avatar.root.userData.hidden = true;
      w.anchored = true;
      it.entered = true;
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) {
      w.place(door.x, door.z, 0);
      w.avatar.root.userData.hidden = true;
      it.entered = true;
    }
  }

  cancel(at: 'barracks' | 'stable', id: number) {
    const q = this.queues[at];
    const i = q.findIndex((x) => x.id === id);
    if (i < 0) return;
    const it = q[i];
    q.splice(i, 1);
    if (it.dismiss) return;
    this.k.economy.coins += it.paid;
    this.k.economy.changed();
    if (it.worker) {
      const w = it.worker;
      w.avatar.root.userData.hidden = false;
      w.anchored = false;
      w.reserved = false;
      w.goHome();
    }
    this.k.refreshTop();
  }

  /** Dispensa: o soldado vai ao Quartel/Estábulo e sai como trabalhador. */
  dismiss(u: Unit) {
    const mounted = this.cavalry.isRider(u);
    const at = mounted ? 'stable' : 'barracks';
    const b = this.k.buildings.doneOf(at) ?? this.k.buildings.doneOf('barracks') ?? this.k.buildings.doneOf('stable');
    const it: QueueItem = { id: this.nextId++, spec: { ...UNIT_SPECS.swordsman, time: 6, name: 'Dispensa' }, worker: null, entered: false, t: 0, paid: 0, dismiss: { unit: u } };
    if (!b) {
      // sem edifício militar: dispensa no local
      it.entered = true;
      this.finishDismiss(it, u.pos.clone());
      return;
    }
    this.queues[at].push(it);
    const door = b.point('door');
    const done = () => {
      u.avatar.root.userData.hidden = true;
      it.entered = true;
    };
    if (mounted) this.cavalry.moveRider(u, door, done);
    else (u as Soldier).moveTo(door.x, door.z, done, { clip: `${(u as Soldier).prefix}Walk`, speed: (u as Soldier).walkSpeed });
  }

  private finishDismiss(it: QueueItem, at: THREE.Vector3) {
    const u = it.dismiss!.unit;
    const name = u.name;
    if (this.cavalry.isRider(u)) this.cavalry.remove(u);
    else this.g.units.remove(u);
    const w = this.g.units.spawnWorker(Math.random() < 0.5 ? 'worker_m_a' : 'worker_m_b', at.x, at.z, null, name);
    this.k.prepWorker(w);
    w.goHome();
    this.k.toasts.say(`${name} voltou a ser trabalhador`, 'worker');
  }

  private complete(at: 'barracks' | 'stable', it: QueueItem) {
    const b = this.k.buildings.doneOf(at);
    const door = b ? b.point('door') : it.worker?.pos.clone() ?? new THREE.Vector3();
    if (it.dismiss) return this.finishDismiss(it, door);
    const w = it.worker;
    const name = w?.name ?? 'Cavalo';
    if (w) this.g.units.remove(w);
    const yard = b ? b.point('yard') : door.clone();
    const spot = this.g.nav.nearestFree(yard.x + (Math.random() - 0.5) * 6, yard.z + (Math.random() - 0.5) * 4, 8) ?? new THREE.Vector2(door.x, door.z);
    const k = it.spec.kind;
    if (k === 'swordsman' || k === 'spearman' || k === 'archer') {
      const s = this.g.units.spawnSoldier(k, door.x, door.z, name);
      s.combat = this.g.combat;
      s.ai = true;
      s.hold = new THREE.Vector3(spot.x, 0, spot.y);
      s.commandMove(spot.x, spot.y);
      this.k.toasts.say(`${it.spec.name} ${name} pronto`, k === 'archer' ? 'arrow' : k === 'spearman' ? 'soldier' : 'sword');
    } else {
      this.cavalry.spawn(k, door, new THREE.Vector3(spot.x, 0, spot.y), name);
      this.k.toasts.say(`${it.spec.name} pronto`, 'horse');
    }
    this.k.refreshTop();
  }

  update(dt: number) {
    for (const at of ['barracks', 'stable'] as const) {
      const q = this.queues[at];
      if (!q.length) continue;
      const b = this.k.buildings.doneOf(at);
      // edifício destruído: cancela a fila
      if (!b && !q[0].dismiss) {
        for (const it of [...q]) this.cancel(at, it.id);
        continue;
      }
      // quem já está à porta entra (mesmo que outro recruta ocupe o vão)
      if (b) {
        const door = b.point('door');
        for (const x of q) {
          if (x.entered || !x.worker) continue;
          if (x.worker.pos.distanceTo(door) < 1.2) {
            x.worker.stop();
            x.worker.avatar.root.userData.hidden = true;
            x.worker.anchored = true;
            x.entered = true;
          }
        }
      }
      // treina até RECRUIT_PARALLEL ao mesmo tempo, na ordem; quem chega além disso espera lá dentro
      let slots = RECRUIT_PARALLEL;
      for (let i = 0; i < q.length && slots > 0; i++) {
        const it = q[i];
        if (it.dismiss && i > 0) break; // dispensas saem uma a uma, pela ordem
        slots--;
        if (!it.entered) continue;
        it.t += dt;
        if (it.t >= it.spec.time) {
          q.splice(i--, 1);
          this.complete(at, it);
        }
      }
    }
    this.cavalry.update(dt);
    this.updateShipyard(dt);
  }

  // ------------------------------------------------------------------ menus
  /** retrato da tropa (enquadrado pelo conteúdo); `square` para os retratos pequenos e quadrados */
  unitThumb(kind: RecruitKind, square = false) {
    const key = `u:${kind}${square ? ':sq' : ''}`;
    const T = this.k.thumbs;
    if (T.has(key)) return T.get(key);
    if (kind === 'swordsman' || kind === 'spearman' || kind === 'archer') {
      const s = this.g.units.spawnSoldier(kind, 0, 0, '');
      s.avatar.play(`${s.prefix}Idle`, { fade: 0 });
      s.avatar.update(0.5, 5);
      const url = T.render(key, s.avatar.root, { yaw: 0.5, pitch: 0.12, fit: true, square, trim: 0.12 });
      this.g.units.remove(s);
      return url;
    }
    return T.render(key, this.cavalry.thumbObject(kind), { yaw: 1.1, pitch: 0.15, fit: true, square, trim: 0.025 });
  }

  renderRecruit(body: HTMLElement, at: 'barracks' | 'stable') {
    const avail = this.k.available().length;
    const coins = this.k.economy.coins;
    body.appendChild(el('div', 'stats5', `<div class="st">${icon('worker')}<div>${avail}<small>disponíveis</small></div></div><div class="st">${icon('coins')}<div>${Math.floor(coins)}<small>ouro</small></div></div><div class="st">${icon('soldier')}<div>${this.k.kingdom.soldiers}<small>soldados</small></div></div>`));
    // quantidade por toque: 1, 3, 5 ou 10 (para no que faltar de ouro ou de trabalhadores)
    const qty = this.qty[at];
    const qrow = el('div', 'qtysel', `<span>${icon('formation')}Quantidade</span>`);
    for (const n of [1, 3, 5, 10]) {
      const b = el('button', n === qty ? 'on' : '', `${n}`);
      b.onclick = (e) => {
        e.stopPropagation();
        this.qty[at] = n;
        this.k.sheet.refresh();
      };
      qrow.appendChild(b);
    }
    body.appendChild(qrow);
    const grid = el('div', 'grid');
    for (const s of Object.values(UNIT_SPECS)) {
      // o cavalo de carga vem junto com a carroça (Armazém), não se recruta sozinho
      if (s.at !== at || s.kind === 'packHorse') continue;
      const can = this.canRecruit(s), n = Math.min(qty, can);
      const sub = `<span class="cost">${icon('coins')}${s.coins * Math.max(1, n)}</span>${s.pop ? `<span class="cost">${icon('worker')}${s.pop * Math.max(1, n)}</span>` : ''}<span class="cost">${icon('clock')}${s.time}s</span>`;
      const cls = s.kind === 'swordsman' ? 'heavyInf' : s.kind === 'spearman' ? 'spear' : s.kind === 'archer' ? 'archer' : (s.kind as 'lightCav');
      grid.appendChild(card(this.unitThumb(s.kind), s.name, sub, { label: n > 1 ? `Recrutar ${n}` : 'Recrutar', disabled: n < 1 || coins < s.coins || (s.pop > 0 && avail < 1), fn: () => { this.recruitMany(s, n); this.k.sheet.refresh(); } }, counterRow(cls, s.atk, s.hp)));
    }
    body.appendChild(grid);
    body.appendChild(el('div', 'desc', at === 'barracks'
      ? 'Um trabalhador disponível entra no Quartel e sai equipado. Lanceiros seguram a cavalaria, espadachins formam a linha principal, arqueiros atiram de trás.'
      : 'Um trabalhador disponível entra no Estábulo e sai montado. A cavalaria carrega a galope e atropela; o arqueiro a cavalo fustiga de longe.'));
    const q = this.queues[at];
    if (q.length) {
      body.appendChild(el('div', 'sect', `${icon('clock')}Fila`));
      const row = el('div', 'queue');
      q.forEach((it) => {
        const d = el('div', 'qi', `<img src="${this.unitThumb(it.dismiss ? 'swordsman' : it.spec.kind, true)}">${it.entered && it.t > 0 ? bar(it.t / it.spec.time) : bar(0, it.entered ? '' : '…')}`);
        if (!it.dismiss) {
          const x = el('button', '', icon('close'));
          x.onclick = (e) => {
            e.stopPropagation();
            this.cancel(at, it.id);
            this.k.sheet.refresh();
          };
          d.appendChild(x);
        }
        row.appendChild(d);
      });
      body.appendChild(row);
    }
  }

  // ------------------------------------------------------------------ ordens e formações
  showUnitBubble(u: Soldier | Unit, anchor: () => { x: number; y: number } | null) {
    const k = this.k;
    const army = () => this.army();
    k.bubble.show(anchor, [
      { icon: 'formation', label: 'Todos', fn: () => this.selectArmy(army()) },
      { icon: 'defend', label: 'Defender', fn: () => this.orderDefend([u as Soldier]) },
      { icon: 'retreat', label: 'Recuar', fn: () => this.orderRetreat([u as Soldier]) },
      { icon: 'dismiss', label: 'Dispensar', fn: () => { this.dismiss(u); k.clearSel(); } },
    ], `${u.name} · ${this.labelOf(u)}${counterRow(classOf(u), (u as Soldier).stat?.dmg, u.hp)}`);
  }
  labelOf(u: Unit) {
    if (this.cavalry.isRider(u)) return UNIT_SPECS[(u as unknown as { mkind: MountedKind }).mkind]?.name ?? 'Cavaleiro';
    return UNIT_SPECS[u.kind as SoldierKind]?.name ?? u.kind;
  }
  /** todas as tropas terrestres do reino (infantaria + cavalaria) */
  army(): Soldier[] {
    const inf = this.g.units.units.filter((u) => u.kind !== 'worker' && !u.dead && u.faction === 'kingdom' && !u.carrier && !this.cavalry.isRider(u) && !(u as unknown as { isChampion?: boolean }).isChampion) as Soldier[];
    return [...inf, ...(this.cavalry.riders.filter((r) => !r.dead) as unknown as Soldier[])];
  }
  selectArmy(list: Soldier[]) {
    this.k.army.select(list);
  }

  /**
   * Formação: lanceiros na linha de frente, espadachins na linha principal, arqueiros atrás e a
   * cavalaria nos flancos. A marcha usa a velocidade do mais lento.
   */
  formation(list: Soldier[], center: THREE.Vector3, facing: number) {
    const rows: Record<string, Soldier[]> = { front: [], main: [], back: [], flank: [] };
    for (const u of list) {
      if (this.cavalry.isRider(u)) rows.flank.push(u);
      else if (u.kind === 'spearman') rows.front.push(u);
      else if (u.kind === 'archer') rows.back.push(u);
      else rows.main.push(u);
    }
    if (!rows.front.length && rows.main.length) rows.front = rows.main.splice(0, Math.ceil(rows.main.length / 2));
    const fx = Math.cos(facing), fz = -Math.sin(facing); // direita
    const dx = Math.sin(facing), dz = Math.cos(facing); // frente
    const out = new Map<Soldier, THREE.Vector3>();
    const lay = (arr: Soldier[], depth: number, gap: number) => {
      const per = Math.max(1, Math.min(arr.length, 8));
      arr.forEach((u, i) => {
        const r = Math.floor(i / per), c = i % per;
        const lat = (c - (Math.min(per, arr.length - r * per) - 1) / 2) * gap;
        out.set(u, new THREE.Vector3(center.x + fx * lat + dx * (depth - r * gap), 0, center.z + fz * lat + dz * (depth - r * gap)));
      });
    };
    lay(rows.front, 2.2, 1.6);
    lay(rows.main, 0, 1.6);
    lay(rows.back, -3.6 - Math.ceil(rows.main.length / 8) * 1.6, 1.7);
    const wing = Math.max(rows.front.length, rows.main.length, 4) * 0.8 + 4;
    rows.flank.forEach((u, i) => {
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
      out.set(u, new THREE.Vector3(center.x + fx * side * (wing + k * 3.2), 0, center.z + fz * side * (wing + k * 3.2) + 0));
    });
    return out;
  }

  orderMove(list: Soldier[], p: THREE.Vector3) {
    if (!list.length) return;
    const c = list.reduce((a, u) => a.add(u.pos), new THREE.Vector3()).multiplyScalar(1 / list.length);
    const facing = Math.atan2(p.x - c.x, p.z - c.z);
    const slots = this.formation(list, p, facing);
    // velocidade da marcha: a do mais lento do grupo (ninguém abandona a formação)
    const slow = Math.min(...list.map((u) => (this.cavalry.isRider(u) ? 2.5 : u.walkSpeed)));
    for (const [u, s] of slots) {
      const f = this.g.nav.nearestFree(s.x, s.z, 6);
      if (!f) continue;
      u.hold = new THREE.Vector3(f.x, 0, f.y);
      if (this.cavalry.isRider(u)) this.cavalry.moveRider(u, u.hold, undefined, list.length > 1 ? slow : undefined);
      else {
        u.target = null;
        u.march = null;
        u.moveTo(f.x, f.y, undefined, { clip: `${u.prefix}Walk`, speed: list.length > 1 ? slow : u.walkSpeed });
      }
    }
  }
  orderDefend(list: Soldier[]) {
    for (const u of list) {
      u.hold = u.pos.clone();
      u.ai = true;
      if (!this.cavalry.isRider(u)) u.stop();
    }
    this.k.toasts.say('Tropas em posição de defesa', 'defend');
  }
  orderAttack(list: Soldier[]) {
    for (const u of list) {
      u.ai = true;
      u.march = u.pos.clone().add(new THREE.Vector3(Math.sin(u.yaw) * 30, 0, Math.cos(u.yaw) * 30));
    }
    this.k.toasts.say('Avançar!', 'attack');
  }
  /** ataque a um alvo tocado: todos avançam sobre ele (e seguem lutando com quem estiver por perto) */
  orderAttackTarget(list: Soldier[], t: Soldier) {
    for (const u of list) {
      u.ai = true;
      u.hold = null;
      u.target = t;
      u.ordered = true;
      u.march = t.pos.clone();
      if (this.cavalry.isRider(u)) this.cavalry.moveRider(u, t.pos.clone());
      else u.moveTo(t.pos.x, t.pos.z, undefined, { clip: `${u.prefix}Run`, speed: u.runSpeed });
    }
    this.k.toasts.say(`Atacar: ${t.name || 'inimigo'}`, 'attack');
  }
  orderRetreat(list: Soldier[]) {
    const home = this.k.store.gate;
    this.orderMove(list, home.clone());
    this.k.toasts.say('Recuar ao Salão', 'retreat');
  }

  // ------------------------------------------------------------------ estaleiro (Porto)
  shipThumb(cls: Exclude<ShipClass, 'cargo'>) {
    const key = 's:' + cls;
    const T = this.k.thumbs;
    if (T.has(key)) return T.get(key);
    const s = this.g.naval.spawn(cls, 'kingdom', 0, 0, 0, '');
    s.root.updateMatrixWorld(true);
    const url = T.render(key, s.root, { yaw: 2.4, pitch: 0.3, fill: 0.85, bg: '#2a3a44' });
    this.g.naval.remove(s);
    return url;
  }

  renderShipyard(body: HTMLElement) {
    const grid = el('div', 'grid');
    // na campanha o estaleiro só faz os barcos do reino de Branor (sem canhões)
    // O Mar do Falcão: depois da Artilharia naval o estaleiro também lança navios de guerra com canhões
    const sea = this.g.campaign?.active ? this.g.campaign.sea : null;
    sea?.renderShipyard(body);
    const list: BuildClass[] = this.g.campaign?.active ? [...(sea?.powder ? (['caravel', 'nau', 'galleon'] as BuildClass[]) : []), 'rp_scout', 'rp_colonist', 'rp_archer', 'rp_cargo'] : ['caravel', 'nau', 'galleon'];
    for (const cls of list) {
      const b = SHIP_BUILD[cls];
      grid.appendChild(card(this.shipThumb(cls), SHIP_SHORT[cls], `${costHtml(b.cost, this.k.economy)}<span class="cost">${icon('clock')}${b.time}s</span>`, {
        label: 'Construir',
        disabled: !!this.shipyard.length || !this.k.economy.canAfford(b.cost) || this.k.available().length < 1,
        fn: () => {
          this.buildShip(cls);
          this.k.sheet.refresh();
        },
      }));
    }
    body.appendChild(grid);
    for (const y of this.shipyard) body.appendChild(el('div', '', bar(y.t / y.total, `${SHIP_SPECS[y.cls].name} ${Math.round((y.t / y.total) * 100)}%`)));
    if (this.fleet.length) {
      body.appendChild(el('div', 'sect', `${icon('anchor')}Frota`));
      const t = el('table', 'table');
      t.innerHTML = this.fleet.filter((s) => s.alive).map((s) => `<tr><td>${icon('ship')}</td><td class="nm">${s.name}</td><td class="num">${Math.round(s.hpFrac * 100)}%</td></tr>`).join('');
      body.appendChild(t);
    }
  }

  /** Construção naval progressiva junto ao Porto: casco, mastros e velas surgem aos poucos. */
  private buildShip(cls: BuildClass, resumeT = -1) {
    const b = SHIP_BUILD[cls];
    const spec = SHIP_SPECS[cls];
    // carreira: vaga livre na água junto à margem, perto do Porto (nunca sobre outro barco nem em terra)
    const bth = this.berth(cls);
    if (!bth) {
      this.k.toasts.say('Sem espaço na margem para o estaleiro: afaste os barcos do Porto', 'ship');
      return false;
    }
    const w = this.k.takeAvailable(this.k.buildings.port.pos);
    if (!w) return false;
    // obra retomada de um salvamento já foi paga
    if (resumeT < 0 && !this.k.economy.spend(b.cost)) return false;
    const ship = this.g.naval.spawn(cls, 'kingdom', bth.x, bth.z, bth.h, `${SHIP_SPECS[cls].name} ${this.fleet.length + 1}`);
    ship.root.scale.setScalar(0.0001);
    w.reserved = true;
    w.avatar.equip('main', 'hammer', 'rightFist');
    const y = { cls, t: Math.max(0, resumeT), total: b.time, ship, workers: [w], retry: 0 };
    this.shipyard.push(y);
    this.toYard(w);
    this.k.toasts.say(`Estaleiro: ${spec.name}`, 'ship');
    return true;
  }

  /**
   * Vaga de ancoragem junto à margem perto do Porto para um barco desta classe: o casco inteiro
   * (proa, popa e costados) em água com fundo, longe do píer (rota do cargueiro) e sem encostar em
   * outro barco. Procura em anéis a partir da carreira ao lado do píer; prefere o rumo do Porto.
   */
  berth(cls: ShipClass, ignore: Ship[] = []): { x: number; z: number; h: number } | null {
    const port = this.k.buildings.port;
    const spec = SHIP_SPECS[cls];
    const nav = this.g.naval.nav;
    const a = port.pierRoot(), e = port.pierEnd();
    const others = this.g.naval.ships.filter((o) => !ignore.includes(o) && o.alive);
    const L = spec.length / 2 + 1, B = spec.beam / 2 + 1;
    const segD = (x: number, z: number) => {
      const dx = e.x - a.x, dz = e.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
    };
    const fits = (x: number, z: number, h: number) => {
      const fx = Math.sin(h), fz = Math.cos(h);
      for (let l = -L; l <= L + 0.01; l += Math.max(1.5, L / 4))
        for (const w of [-B, 0, B]) {
          const px = x + fx * l + fz * w, pz = z + fz * l - fx * w;
          if (nav.depthAt(px, pz) < spec.draft + 0.4) return false;
          // píer e a água diante dele ficam livres para o cargueiro atracar
          if (segD(px, pz) < 7) return false;
          for (const o of others) if (Math.hypot(px - o.x, pz - o.z) < o.spec.length / 2 + 2.5) return false;
        }
      return true;
    };
    const s0 = port.toWorld(-(1.8 + spec.beam / 2 + 6), 0, port.pierLen * 0.55);
    const hs = [port.yaw, port.yaw + Math.PI / 2, port.yaw - Math.PI / 2, port.yaw + Math.PI / 4, port.yaw - Math.PI / 4];
    for (let r = 0; r <= 160; r += 3) {
      const n = r ? Math.max(8, Math.round((Math.PI * 2 * r) / 4)) : 1;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const x = s0.x + Math.cos(t) * r, z = s0.z + Math.sin(t) * r;
        if (!nav.okAt(x, z, spec)) continue;
        for (const h of hs) if (fits(x, z, h)) return { x, z, h };
      }
    }
    return null;
  }

  /**
   * Barcos parados uns sobre os outros ou com o casco em terra (salvamentos antigos): cada um vai para
   * uma vaga livre na margem.
   */
  spreadFleet() {
    const done: Ship[] = [];
    for (const s of this.fleet) {
      // a capitânia capturada fica atracada no píer de propósito
      if (!s.alive || s.spec.cls.startsWith('cc_')) continue;
      const bad =
        done.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < (o.spec.length + s.spec.length) / 2 * 0.8) ||
        this.g.naval.nav.depthAt(s.x + Math.sin(s.heading) * s.spec.length * 0.45, s.z + Math.cos(s.heading) * s.spec.length * 0.45) < s.spec.draft ||
        this.g.naval.nav.depthAt(s.x - Math.sin(s.heading) * s.spec.length * 0.45, s.z - Math.cos(s.heading) * s.spec.length * 0.45) < s.spec.draft;
      if (bad) {
        // procura vaga ignorando os barcos ainda não conferidos (eles também podem mudar de lugar)
        const b = this.berth(s.spec.cls as ShipClass, [s, ...this.fleet.filter((o) => o !== s && !done.includes(o))]);
        if (b) s.place(b.x, b.z, b.h);
      }
      done.push(s);
    }
  }

  /** retoma a obra naval gravada no salvamento (sem cobrar de novo); sem trabalhador livre, devolve o custo */
  resumeShip(cls: BuildClass, t: number) {
    if (!this.buildShip(cls, t)) this.k.economy.refund(SHIP_BUILD[cls].cost);
  }

  /** posto do carpinteiro naval: chão livre junto à raiz do píer (o píer e a rampa são bloqueados na grade) */
  private yardSpot() {
    const site = this.k.buildings.port.pierRoot();
    const f = this.g.nav.nearestFree(site.x - 2, site.z, 8);
    return f ? { x: f.x, z: f.y } : { x: site.x - 2, z: site.z };
  }
  private toYard(w: Worker) {
    const p = this.yardSpot();
    const ok = w.moveTo(p.x, p.z, () => w.playAction('hammer', undefined, 0.3), { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) w.playAction('hammer', undefined, 0.3);
  }

  private updateShipyard(dt: number) {
    for (const y of [...this.shipyard]) {
      const w = y.workers[0];
      // carpinteiro parado fora do posto (rota interrompida, carregamento): volta ao trabalho
      if (w && w.action !== 'hammer' && !w.moving) {
        y.retry += dt;
        if (y.retry > 3) {
          y.retry = 0;
          this.toYard(w);
        }
      }
      if (w && w.action === 'hammer') y.t += dt * this.k.kingdom.workMul;
      const k = Math.min(1, y.t / y.total);
      // montagem: casco (escala vertical cresce), depois mastros e velas (escala total)
      y.ship.root.scale.set(Math.min(1, 0.35 + k * 1.3), Math.max(0.05, k), Math.min(1, 0.35 + k * 1.3));
      y.ship.speed = 0;
      if (Math.random() < dt * 3 && w) this.g.fx.burst('woodChip', y.ship.root.position.clone().setY(1.2), new THREE.Vector3(0, 1, 0), 2, 1.2, 0.6);
      if (k >= 1) {
        y.ship.root.scale.setScalar(1);
        this.shipyard.splice(this.shipyard.indexOf(y), 1);
        this.fleet.push(y.ship);
        for (const ww of y.workers) {
          ww.reserved = false;
          ww.action = null;
          ww.goHome();
        }
        this.k.toasts.say(`${y.ship.name} ${/^(Caravela|Nau)/.test(y.ship.name) ? 'lançada' : 'lançado'} ao mar`, 'ship');
      }
    }
  }
}
