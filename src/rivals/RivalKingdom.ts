import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Rivals } from './Rivals';
import { RIVAL_DEF, RIVALS, DIFFICULTY, RivalId, RivalDef } from './RivalConfig';
import { BuildingSystem } from '../buildings/BuildingSystem';
import { Building, Port } from '../buildings/Building';
import { BUILDINGS, BuildingId } from '../buildings/BuildingTypes';
import { Economy, ResourceType } from '../game/Economy';
import { StoreRef } from '../buildings/Store';
import { WorkContext } from '../units/WorkContext';
import type { Worker, Job } from '../units/Worker';
import type { Soldier, SoldierKind } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import { BuilderRole } from '../units/Builder';
import { RubbleRole } from '../units/Rubble';
import { UNIT_SPECS, RecruitKind } from '../game/Recruit';
import { BALANCE } from '../config/balance';
import { Diplomacy } from '../combat/Factions';
import type { FactionId } from '../combat/Targets';
import type { Deposit } from '../resources/Deposits';
import type { Ship } from '../naval/Ship';
import { ShipAI } from '../naval/NavalAI';
import { FALCON_LOOK, SHIP_SPECS } from '../naval/ShipTypes';
import type { MountedKind } from '../units/Cavalry';
import type { Catapult } from '../units/Catapult';
import { RESEARCH, UPGRADES } from '../game/Kingdom';
import { SmithRole } from '../game/KingdomController';
import { SATISFACTION_BONUS } from '../buildings/BuildingTypes';

const _v = new THREE.Vector3();
const NAMES = ['Abel', 'Bento', 'Caio', 'Dario', 'Elias', 'Fábio', 'Gil', 'Heitor', 'Ivo', 'Joel', 'Lauro', 'Mauro', 'Nuno', 'Otávio', 'Paulo', 'Rui', 'Saulo', 'Teo', 'Urbano', 'Vasco', 'Zeca', 'Ana', 'Bia', 'Clara', 'Dora', 'Eva', 'Inês', 'Lia', 'Mara', 'Rosa'];

/** leva de ataque em marcha ou combate */
interface Wave {
  units: Soldier[];
  siege: Catapult[];
  target: FactionId;
  path: THREE.Vector2[];
  idx: number;
  size: number;
  phase: 'march' | 'assault' | 'return';
  t: number;
  sweepT: number;
  goal: THREE.Vector3;
  /** tempo total da leva e tempo no assalto (s) */
  age?: number;
  assaultT?: number;
}

/**
 * Reino rival controlado pelo computador (Reinos Rivais): usa os mesmos sistemas do jogador — Salão ou
 * Porto como armazém, trabalhadores que mineram e entregam fisicamente, construtores que erguem os
 * edifícios do plano, recrutas que entram no quartel/estábulo e saem soldados, torres e forte que
 * atiram, levas de ataque que marcham por terra até o inimigo e derrubam os edifícios.
 */
export class RivalKingdom {
  readonly def: RivalDef;
  readonly color: THREE.Color;
  readonly faction: FactionId;
  readonly sys: BuildingSystem;
  readonly economy = new Economy();
  readonly store: StoreRef;
  ctx!: WorkContext;
  readonly workers: Worker[] = [];
  readonly army: Soldier[] = [];
  readonly siege: Catapult[] = [];
  readonly deposits: Deposit[] = [];
  readonly ships: Ship[] = [];
  hall: Building | null = null;
  port: Port | null = null;
  planIdx = 0;
  /** obras em andamento (cada uma com o seu construtor) */
  obras: Building[] = [];
  wave: Wave | null = null;
  waves = 0;
  lastWave = -1e9;
  eliminated = false;
  /** contagem para o relatório */
  readonly stats = { built: 0, lost: 0, recruited: 0, unitsLost: 0, wavesSent: 0, catapults: 0 };
  private timers: { t: number; fn: () => void }[] = [];
  private thinkT = 0;
  private immT = 0;
  private tradeT = 0;
  private recT = 0;
  private navyT = 60;
  private names = 0;
  private hasWood = false;
  /** soldados em treinamento (o trabalhador já entrou no edifício) */
  training = 0;
  /** pesquisas da Universidade e melhorias do Ferreiro concluídas (mesmos ids do jogador) */
  readonly done = new Set<string>();
  /** estudo em andamento em cada edifício */
  studies: { research?: { id: string; t: number }; upgrade?: { id: string; t: number } } = {};
  private center: THREE.Vector3;
  private failedSites = 0;

  constructor(private g: Game, readonly id: RivalId, private mgr: Rivals) {
    this.def = RIVAL_DEF[id];
    this.faction = id;
    this.color = new THREE.Color(this.def.color);
    this.center = new THREE.Vector3(this.def.center.x, 0, this.def.center.z);
    const kc = g.kc;
    this.sys = new BuildingSystem(g.world, g.nav, g.terrain, g.vegetation, g.farm, (kc.buildings as unknown as { tex: never }).tex, this.color, id);
    this.sys.others = () => g.buildingSystems();
    this.sys.territory = (bid, x, z) => mgr.territory.check(id, bid, x, z, !!this.hall?.alive);
    this.sys.onRuin = (b) => this.onRuin(b);
    g.scene.add(this.sys.group);
    this.store = new StoreRef(null as never);
    // rivais não exportam: tudo fica no estoque interno
    for (const k of Object.keys(this.economy.exportShare)) this.economy.exportShare[k as ResourceType] = 0;
  }

  get diff() {
    return DIFFICULTY[this.mgr.difficulty];
  }
  get alive() {
    return !this.eliminated;
  }
  /** ponto de reunião das tropas (diante do armazém) */
  get rally(): THREE.Vector3 {
    const s = this.store.current;
    if (!s) return this.center;
    const g = s.gate;
    return _v.set(g.x + (this.center.x - g.x) * 0.3, 0, g.z + (this.center.z - g.z) * 0.3).clone();
  }
  /** soldados vivos */
  soldiers() {
    return this.army.filter((s) => !s.dead);
  }
  population() {
    return this.workers.filter((w) => !w.dead).length + this.soldiers().length + this.training;
  }
  capacity() {
    let c = this.hall?.alive && this.hall.done ? BALANCE.kingdom.hallCapacity : BALANCE.kingdom.camp;
    for (const b of this.sys.buildings) if (b.done && b.spec.id === 'house') c += BALANCE.kingdom.houseCapacity;
    return c + (this.sys.doneOf('fort') ? 10 : 0);
  }

  // ------------------------------------------------------------------ fundação
  /** cria o início do reino (Salão ou Porto), as jazidas e os trabalhadores */
  found(fresh: boolean): boolean {
    const g = this.g;
    if (this.def.start === 'port') {
      const port = this.sys.createRivalPort(g.naval.nav, SHIP_SPECS.cargo, this.def.portBox!, this.def.center, 'port.' + this.id);
      if (!port) {
        console.warn('Reinos Rivais: sem margem para o porto de', this.def.name);
        return false;
      }
      this.port = port;
      this.store.current = port;
      this.center.set(port.pos.x - Math.sin(port.yaw) * 30, 0, port.pos.z - Math.cos(port.yaw) * 30);
    } else {
      const s = this.siteFor('hall', 0, 70, true);
      if (!s) {
        console.warn('Reinos Rivais: sem lugar para o Salão de', this.def.name);
        return false;
      }
      const b = this.sys.place('hall', s.x, s.z, s.yaw, s.y);
      this.sys.flatten(b, 1);
      b.complete();
      this.hall = b;
      this.store.current = b.castle!;
    }
    this.ctx = new WorkContext(g.world, g.nav, g.vegetation, this.store, g.deposits, g.fx, this.economy, g.work.eq);
    this.ctx.owner = this.id;
    g.scene.add(this.ctx.group);
    this.makeDeposits();
    this.hasWood = !!this.ctx.findTree(this.store.gate, -1);
    if (fresh) {
      for (let i = 0; i < RIVALS.startWorkers; i++) this.spawnWorker();
      this.economy.coins = 250;
      this.economy.stock.wood = 200;
      this.economy.stock.clay = 120;
      this.economy.stock.iron = 40;
      this.economy.stock.potato = 120;
    }
    return true;
  }

  /** jazidas próprias perto do centro (ids ≥ 3 000 000: os ids salvos do jogador não mudam) */
  private makeDeposits() {
    const g = this.g;
    const cursor = g.world.resourceIdCursor;
    g.world.resourceIdCursor = Math.max(3_000_000 + (this.id === 'falcao' ? 100_000 : 0), cursor);
    const kinds: ('gold' | 'iron' | 'clay')[] = ['gold', 'iron', 'clay', 'clay', 'gold'];
    let sd = this.id === 'areia' ? 71 : 83;
    kinds.forEach((kind, i) => {
      const a0 = i * 1.37 + (this.id === 'areia' ? 0.4 : 2.1);
      for (let r = 40; r <= 80; r += 6) {
        let placed = false;
        for (let k = 0; k < 10 && !placed; k++) {
          const a = a0 + k * 0.6;
          const x = this.center.x + Math.cos(a) * r, z = this.center.z + Math.sin(a) * r;
          if (!this.freeArea(x, z, 6)) continue;
          if (this.deposits.some((d) => Math.hypot(d.center.x - x, d.center.z - z) < 16)) continue;
          const dep = g.deposits.add(g.world, { kind, x, z, seed: sd++, owner: this.id });
          (dep as { max: number }).max = dep.amount = 1e6;
          for (const b of dep.blockers) g.nav.disc(b.x, b.z, b.r, 1);
          this.deposits.push(dep);
          placed = true;
        }
        if (placed) break;
      }
    });
    g.world.resourceIdCursor = cursor;
  }
  /** terreno livre, jogável, seco e pouco inclinado num raio */
  private freeArea(x: number, z: number, r: number) {
    const W = this.g.world;
    let hmin = 1e9, hmax = -1e9;
    for (let dz = -r; dz <= r; dz += 2)
      for (let dx = -r; dx <= r; dx += 2) {
        const wx = x + dx, wz = z + dz;
        if (!W.isPlayable(wx, wz) || W.waterDepth(wx, wz) > 0 || !this.g.nav.isFree(wx, wz)) return false;
        const h = W.heightAt(wx, wz);
        hmin = Math.min(hmin, h);
        hmax = Math.max(hmax, h);
      }
    return hmax - hmin < 3 && hmin > 0.4;
  }

  private spawnWorker(at?: THREE.Vector3) {
    const g = this.g;
    const p = at ?? this.store.gate;
    const female = this.names % 3 === 2;
    const v = female ? (this.names % 2 ? 'worker_f_a' : 'worker_f_b') : this.names % 2 ? 'worker_m_a' : 'worker_m_b';
    const a = this.names * 2.1;
    const f = g.nav.nearestFree(p.x + Math.cos(a) * 2, p.z + Math.sin(a) * 2, 8);
    const w = g.units.spawnWorkerIn(v, f?.x ?? p.x, f?.y ?? p.z, NAMES[this.names++ % NAMES.length], this.ctx, this.faction);
    w.home = () => this.store.gate;
    this.workers.push(w);
    return w;
  }

  // ------------------------------------------------------------------ escolha de terreno
  /**
   * Lugar para um edifício: espiral em volta do centro, dentro do território (Torre e Forte na borda,
   * voltados para o inimigo mais próximo), com acesso a pé desde o armazém.
   */
  siteFor(id: BuildingId, r0: number, r1: number, first = false): { x: number; z: number; yaw: number; y: number } | null {
    const c = this.center;
    const spec = BUILDINGS[id];
    const step = Math.max(5, Math.min(spec.w, spec.d) * 0.6);
    // direção da ameaça (o vizinho mais próximo) para torres e forte
    const threat = this.mgr.threatDir(this);
    const access = first ? null : this.store.gate;
    for (let r = r0; r <= r1; r += step) {
      const n = Math.max(6, Math.round((2 * Math.PI * Math.max(r, 4)) / (step * 1.4)));
      const order: number[] = [];
      for (let i = 0; i < n; i++) order.push(i);
      // torres/forte: começa pelos ângulos voltados à ameaça
      const base = id === 'tower' || id === 'fort' ? Math.atan2(threat.z, threat.x) : (this.id === 'areia' ? 1.9 : 0.7) + this.planIdx * 0.9;
      order.sort((a, b) => Math.abs(angWrap((a / n) * Math.PI * 2)) - Math.abs(angWrap((b / n) * Math.PI * 2)));
      for (const i of order) {
        const a = base + (i / n) * Math.PI * 2;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        // porta voltada para o centro (torres: para fora)
        const yawIn = Math.atan2(c.x - x, c.z - z);
        const yaws = id === 'tower' || id === 'fort' ? [yawIn + Math.PI, yawIn] : [yawIn, yawIn + Math.PI / 2, yawIn - Math.PI / 2];
        for (const yaw of yaws) {
          const chk = this.sys.check(id, x, z, yaw, { access, ignoreUnique: first });
          if (chk.ok) return { x, z, yaw, y: chk.y };
        }
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ passo
  update(dt: number) {
    if (this.eliminated) return;
    this.ctx.update(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      if ((t.t -= dt) <= 0) {
        this.timers.splice(i, 1);
        t.fn();
      }
    }
    // tributo das terras e comércio (moedas), pelo ritmo da dificuldade
    this.economy.coins += ((RIVALS.coinsPerMin * this.diff.tribute * this.def.trade * this.taxMul) / 60) * dt * (this.hall?.done ? 1 : 0.6);
    this.studyStep(dt);
    this.immT += dt;
    this.tradeT += dt;
    this.recT += dt * this.diff.recruit;
    this.navyT -= dt;
    if ((this.thinkT -= dt) > 0) return;
    this.thinkT = RIVALS.think;
    this.think();
  }

  private after(t: number, fn: () => void) {
    this.timers.push({ t, fn });
  }

  private think() {
    this.prune();
    if (this.checkEliminated()) return;
    this.economyStep();
    this.buildStep();
    this.clearRuins();
    this.recruitStep();
    this.siegeStep();
    this.navyStep();
    this.defendStep();
    this.waveStep();
    this.mgr.refreshPiles(this);
  }

  private prune() {
    // recruta morto a caminho do quartel: o treino não acontece
    for (const w of this.enlisting)
      if (w.dead) {
        this.enlisting.delete(w);
        this.training = Math.max(0, this.training - 1);
      }
    for (let i = this.army.length - 1; i >= 0; i--)
      if (this.army[i].dead) {
        this.army.splice(i, 1);
        this.stats.unitsLost++;
      }
    for (let i = this.workers.length - 1; i >= 0; i--) if (this.workers[i].dead) this.workers.splice(i, 1);
    for (let i = this.siege.length - 1; i >= 0; i--) if (!this.siege[i].alive) this.siege.splice(i, 1);
  }

  /** sem Salão nem Porto de pé e sem exército: o reino cai */
  private checkEliminated() {
    const base = (this.hall && this.hall.alive) || (this.port && this.port.alive) || this.sys.buildings.some((b) => b.alive && b.done && (b.spec.id === 'fort'));
    if (base) return false;
    if (this.soldiers().length > 3) return false;
    this.eliminated = true;
    this.mgr.onEliminated(this);
    return true;
  }

  // ------------------------------------------------------------------ economia
  private economyStep() {
    const e = this.economy;
    // imigração: moradia sobrando e comida
    if (this.immT > (RIVALS.immigrate / this.diff.gather) * (62 / this.satisfaction()) && this.population() < this.capacity() && this.workers.length < RIVALS.maxWorkers && this.store.current) {
      this.immT = 0;
      this.spawnWorker();
    }
    // comércio: compra o que falta para o plano com o ouro do tributo
    if (this.tradeT > RIVALS.trade.every) {
      this.tradeT = 0;
      for (const r of ['wood', 'clay', 'iron'] as const) {
        const want = r === 'wood' ? 260 : r === 'clay' ? 220 : 80;
        if (e.stock[r] >= want) continue;
        const lot = RIVALS.trade.lot * this.diff.gather;
        const price = Math.ceil(lot * RIVALS.trade.price[r] * (this.market ? 1 : RIVALS.noMarket.buy));
        if (e.coins < price + 60) continue;
        e.coins -= price;
        e.deposit(r, lot);
        this.store.current?.addStock(r, lot);
      }
      // produção vendida (porto/caravanas abstratos): todo o ouro bruto e o excedente do resto
      for (const r of ['gold', 'clay', 'iron', 'wood'] as const) {
        const keep = r === 'gold' ? 0 : RIVALS.keep[r];
        const n = Math.floor(e.stock[r] - keep);
        if (n <= 0) continue;
        e.stock[r] -= n;
        this.store.removeStock(r, n);
        e.coins += n * RIVALS.sell[r] * (this.market ? 1 : RIVALS.noMarket.sell);
        e.changed();
      }
      // a comida da população: a lavoura do reino rival é abstrata (celeiro da capital / mantimentos do porto)
      e.stock.potato = Math.max(e.stock.potato, 60);
    }
    // trabalhadores ociosos: obra primeiro, depois reserva para recrutas, depois minas
    const idle = this.workers.filter((w) => w.available && !w.dead);
    const needBuild = this.obras.filter((b) => !b.done && b.builderId === null && b.state === 'building');
    const recruitOk = (!!this.sys.doneOf('barracks') || !!this.sys.doneOf('stable')) && this.soldiers().length + this.training < this.diff.maxArmy;
    const siegeOk = !!this.sys.doneOf('workshop') && this.siege.length < 2 && this.soldiers().length >= 6 && this.economy.coins >= 200;
    const reserve = siegeOk && this.workers.length >= RIVALS.minWorkers + 3 ? 3 : recruitOk && this.workers.length > RIVALS.minWorkers ? 2 : 0;
    // ninguém livre para a obra ou para recrutar: um mineiro entrega a carga e volta (nunca fica parado esperando)
    if (idle.length < needBuild.length + reserve && !this.workers.some((w) => w.recalling)) {
      const busy = this.workers.filter((w) => !w.dead && w.job && !w.recalling && !w.reserved);
      if (busy.length > (needBuild.length ? 1 : RIVALS.minWorkers)) busy.sort((x, y) => x.load - y.load)[0].recall();
    }
    if (!idle.length) return;
    const jobs = this.workers.filter((w) => w.job).map((w) => w.job as Job);
    const count = (j: Job) => jobs.filter((x) => x === j).length;
    let spare = idle.length;
    for (const w of idle) {
      const ob = needBuild.find((b) => b.builderId === null);
      if (ob) {
        this.assignBuilder(w, ob);
        spare--;
        continue;
      }
      if (spare <= reserve) break;
      spare--;
      const pref: Job[] = this.hasWood ? ['wood', 'gold', 'clay', 'iron', 'wood', 'clay'] : ['gold', 'clay', 'iron', 'gold', 'clay', 'iron'];
      let pick: Job = pref[0];
      let best = 1e9;
      pref.forEach((j, i) => {
        const v = count(j) * 2 + i * 0.3;
        if (v < best) {
          best = v;
          pick = j;
        }
      });
      if (pick !== 'wood' && !this.ctx.findDeposit(pick as 'gold', w.pos)) pick = (['clay', 'gold', 'iron'] as Job[]).find((j) => this.ctx.findDeposit(j as 'gold', w.pos)) ?? pick;
      w.assign(pick);
      jobs.push(pick);
    }
  }

  private assignBuilder(w: Worker, b: Building) {
    w.setRole(new BuilderRole(w, b, this.sys, this.store, this.g.fx, this.g.nav, (bb) => this.onBuilt(bb)));
  }
  private onBuilt(b: Building) {
    this.stats.built++;
    this.dropObra(b);
    if (b.spec.id === 'blacksmith') this.staffSmith(b);
    if (b.spec.id === 'hall') {
      this.hall = b;
      this.store.current = b.castle!;
      // o porto deixa de ser o armazém: as pilhas do porto vão ao Salão
    }
    this.mgr.territory.refresh();
  }

  // ------------------------------------------------------------------ construção
  private dropObra(b: Building) {
    const i = this.obras.indexOf(b);
    if (i >= 0) this.obras.splice(i, 1);
  }
  private buildStep() {
    this.obras = this.obras.filter((b) => b.state === 'building' && this.sys.buildings.includes(b));
    const max = RIVALS.works + (this.diff.build > 1.1 ? 1 : 0);
    if (this.obras.length >= max) return;
    // uma obra nova só depois que a anterior tem construtor (senão a fila só cresce)
    if (this.obras.some((b) => b.builderId === null)) return;
    // Salão perdido: reconstrói primeiro
    const plan = this.def.plan;
    let id: BuildingId | null = null;
    // edifícios-chave perdidos (já construídos antes no plano) voltam primeiro
    const lost = (['barracks', 'stable', 'workshop', 'market', 'blacksmith'] as BuildingId[]).find((x) => plan.slice(0, this.planIdx).includes(x) && !this.sys.get(x));
    if (this.hall && !this.hall.alive) id = 'hall';
    else if (lost) id = lost;
    else if (this.planIdx < plan.length) id = plan[this.planIdx];
    else {
      // plano cumprido: casa só com a moradia quase cheia; torres até 5; senão guarda para o exército
      const towers = this.sys.buildings.filter((x) => x.spec.id === 'tower' && x.state !== 'ruin').length;
      if (this.capacity() - this.population() < 5) id = 'house';
      else if (towers < 5) id = 'tower';
      else if (!this.sys.doneOf('barracks') && !this.sys.get('barracks')) id = 'barracks';
      else return;
    }
    if (!id) return;
    const spec = BUILDINGS[id];
    if (spec.unique && this.sys.get(id) && id !== 'hall') {
      this.planIdx++;
      return;
    }
    const cost = id === 'hall' && this.hall && !this.hall.alive ? spec.cost : spec.cost;
    if (!this.economy.canAfford(cost)) return;
    // Salão destruído: reconstrução no mesmo lugar depois de limpo; senão, novo lugar
    const [r0, r1] = id === 'hall' ? [10, 60] : id === 'tower' ? [38, 75] : id === 'fort' ? [45, 85] : id === 'house' ? [16, 55] : [24, 70];
    const s = this.siteFor(id, r0, r1);
    if (!s) {
      // sem lugar: pula a entrada (torre/forte longe demais, terreno tomado)
      if (++this.failedSites > 2) {
        this.failedSites = 0;
        this.planIdx++;
      }
      return;
    }
    this.failedSites = 0;
    if (!this.economy.spend(cost)) return;
    const b = this.sys.place(id, s.x, s.z, s.yaw, s.y);
    b.paid = { ...cost };
    this.obras.push(b);
    if (this.planIdx < plan.length && plan[this.planIdx] === id) this.planIdx++;
    if (id === 'hall') this.hall = b;
  }

  /** ruínas no próprio território (suas ou tomadas) são limpas por um trabalhador */
  private clearRuins() {
    for (const sys of this.g.buildingSystems()) {
      for (const b of sys.buildings) {
        if (b.state !== 'ruin' || b.rubble <= 0 || (b as unknown as { clearing?: number }).clearing) continue;
        if (Math.hypot(b.pos.x - this.center.x, b.pos.z - this.center.z) > RIVALS.defendR) continue;
        if (sys !== this.sys && this.mgr.territory.inEnemy(this.faction, b.pos.x, b.pos.z)) continue;
        const w = this.workers.find((x) => x.available && !x.dead);
        if (!w) return;
        (b as unknown as { clearing?: number }).clearing = w.id;
        w.setRole(new RubbleRole(w, b, () => this.store, this.economy, this.g.fx, this.g.nav, (bb) => this.mgr.cleared(this.faction, bb, sys), (ww) => {
          (b as unknown as { clearing?: number }).clearing = 0;
          ww.setRole(null);
          ww.goHome();
        }));
        return;
      }
    }
  }

  /** recriando o reino salvo: ruínas restauradas não contam como perdas novas */
  private loading = false;
  private onRuin(b: Building) {
    if (this.loading) return;
    this.stats.lost++;
    this.dropObra(b);
    this.mgr.onBuildingLost(this.faction, b);
  }

  // ------------------------------------------------------------------ edifícios do reino (mesmas capacidades do jogador)
  /** Mercado de pé: comércio a preço cheio */
  get market() {
    return !!this.sys.doneOf('market');
  }
  /** satisfação do povo: Igreja e Taverna prontas e a pesquisa de Administração somam como no reino do jogador */
  satisfaction() {
    let s = RIVALS.satisfaction;
    for (const [id, v] of Object.entries(SATISFACTION_BONUS)) if (this.sys.doneOf(id as BuildingId)) s += v!;
    if (this.done.has('administration')) s += 10;
    return Math.min(100, s);
  }
  /** arrecadação: Economia (+15 %) e o humor do povo */
  get taxMul() {
    return (this.done.has('economics') ? 1.15 : 1) * (1 + (this.satisfaction() - 60) / 200);
  }
  /** melhorias do Ferreiro (mesmos multiplicadores do jogador) */
  get workMul() {
    return this.done.has('tools') ? 1.2 : 1;
  }
  atkMul(s: Soldier) {
    return s.kind === 'archer' ? (this.done.has('arrows') ? 1.15 : 1) : s.kind === 'swordsman' ? (this.done.has('swords') ? 1.15 : 1) : 1;
  }
  defMul() {
    return this.done.has('armor') ? 1.15 : 1;
  }
  /** um morador passa a trabalhar na forja (como no reino do jogador) */
  private staffSmith(b: Building) {
    if (this.workers.some((w) => w.staff && !w.dead)) return;
    const w = this.workers.find((x) => x.available && !x.dead) ?? this.workers.find((x) => !x.dead && !x.reserved && !x.job);
    if (!w) {
      this.after(20, () => b.alive && b.done && this.staffSmith(b));
      return;
    }
    w.setRole(new SmithRole(w, b, this.g.fx) as never);
    w.staff = true;
  }
  /** Universidade e Ferreiro: um estudo por edifício, com os custos e tempos do jogador */
  private studyStep(dt: number) {
    for (const kind of ['research', 'upgrade'] as const) {
      const st = this.studies[kind];
      const where = kind === 'research' ? 'university' : 'blacksmith';
      if (st) {
        if (!this.sys.doneOf(where)) continue; // edifício caído: o estudo para
        const spec = kind === 'research' ? RESEARCH[st.id as keyof typeof RESEARCH] : UPGRADES[st.id as keyof typeof UPGRADES];
        if ((st.t += dt) >= spec.time) {
          this.done.add(st.id);
          this.studies[kind] = undefined;
          this.mgr.note('estudo', `${this.def.short}: ${spec.name}`);
        }
        continue;
      }
      if (!this.sys.doneOf(where) || this.underAttack) continue;
      const next = (kind === 'research' ? RIVALS.research : RIVALS.upgrades).find((id) => !this.done.has(id));
      if (!next) continue;
      const spec = kind === 'research' ? RESEARCH[next as keyof typeof RESEARCH] : UPGRADES[next as keyof typeof UPGRADES];
      // só com folga: o estudo não pode tirar as moedas do exército nem das catapultas
      if ((this.economy.coins - (spec.cost.coins ?? 0)) < this.savingFor() + 60) continue;
      if (!this.economy.spend(spec.cost)) continue;
      this.studies[kind] = { id: next, t: 0 };
    }
  }

  // ------------------------------------------------------------------ recrutamento
  private pickKind(): RecruitKind | null {
    const hasB = !!this.sys.doneOf('barracks'), hasS = !!this.sys.doneOf('stable');
    const mix = this.def.mix;
    const have = new Map<RecruitKind, number>();
    for (const s of this.soldiers()) {
      const k = ((s as unknown as { mkind?: MountedKind }).mkind ?? s.kind) as RecruitKind;
      have.set(k, (have.get(k) ?? 0) + 1);
    }
    const total = Math.max(1, this.soldiers().length);
    let best: RecruitKind | null = null, bd = -1e9;
    for (const [k, w] of Object.entries(mix) as [RecruitKind, number][]) {
      const at = UNIT_SPECS[k].at;
      if ((at === 'barracks' && !hasB) || (at === 'stable' && !hasS)) continue;
      const deficit = w - (have.get(k) ?? 0) / total;
      if (deficit > bd) {
        bd = deficit;
        best = k;
      }
    }
    return best;
  }
  private recruitStep() {
    if (this.recT < 7) return;
    const kind = this.pickKind();
    if (!kind) return;
    if (this.soldiers().length + this.training >= this.diff.maxArmy) return;
    const spec = UNIT_SPECS[kind];
    // guarda moedas para navios e catapultas (sem ameaça em casa)
    if (this.economy.coins - spec.coins < this.savingFor() && !this.underAttack) return;
    if (this.economy.coins < spec.coins) return;
    const free = this.workers.filter((w) => w.available && !w.dead);
    if (this.workers.length <= RIVALS.minWorkers || !free.length) return;
    const b = this.sys.doneOf(spec.at);
    if (!b) return;
    this.recT = 0;
    this.economy.coins -= spec.coins;
    const w = free[free.length - 1];
    w.reserved = true;
    const door = b.point('door');
    const f = this.g.nav.nearestFree(door.x, door.z, 6);
    const go = f ? new THREE.Vector3(f.x, 0, f.y) : door;
    this.training++;
    this.enlisting.add(w);
    const enter = () => {
      if (!this.enlisting.delete(w)) return;
      // entra no edifício e sai soldado depois do treino
      this.g.units.remove(w);
      const i = this.workers.indexOf(w);
      if (i >= 0) this.workers.splice(i, 1);
      this.after(spec.time / this.diff.recruit, () => {
        this.training--;
        if (b.alive) this.spawnUnit(kind, go);
      });
    };
    if (!w.moveTo(go.x, go.z, enter, { clip: 'walk', speed: BALANCE.walkSpeed })) enter();
  }

  spawnUnit(kind: RecruitKind, at: THREE.Vector3): Soldier | null {
    const g = this.g;
    const rally = this.rally;
    const a = this.stats.recruited * 2.4;
    const spot = new THREE.Vector3(rally.x + Math.cos(a) * (3 + (this.stats.recruited % 5)), 0, rally.z + Math.sin(a) * (3 + (this.stats.recruited % 5)));
    let s: Soldier;
    if (kind === 'lightCav' || kind === 'heavyCav' || kind === 'horseArcher') {
      const r = g.kc.recruit.cavalry.spawn(kind, at, spot, `${this.def.short} ${this.stats.recruited + 1}`, { faction: this.faction, color: new THREE.Color(this.def.ring) });
      if (!r) return null;
      s = r as unknown as Soldier;
      this.mgr.riders.push(r as unknown as Unit);
    } else if (kind === 'packHorse') return null;
    else {
      const v = this.def.variant[kind as SoldierKind];
      s = g.units.spawnSoldier(kind as SoldierKind, at.x, at.z, `${this.def.short} ${this.stats.recruited + 1}`, this.faction, v);
      s.combat = g.combat;
      s.ai = true;
      if (kind === 'swordsman' && v === 'cc_infantaria') s.avatar.equip('shield', 'falconShield', 'leftArm');
      s.march = spot;
    }
    s.hold = spot.clone();
    this.army.push(s);
    this.stats.recruited++;
    return s;
  }

  // ------------------------------------------------------------------ cerco e marinha
  /** moedas guardadas para a frota (Falcão) e as catapultas, antes de recrutar mais */
  private savingFor() {
    let c = 0;
    if (this.def.navy && this.port?.alive && this.hall?.done && this.ships.filter((s) => s.alive).length < this.def.navy) c = Math.max(c, 160);
    if (this.sys.doneOf('workshop') && this.siege.length < 2 && this.soldiers().length >= 6) c = Math.max(c, 200);
    return c;
  }
  /** soldados inimigos dentro do território (atualizado pela defesa) */
  underAttack = false;
  /** trabalhadores a caminho do quartel/estábulo para virar soldados */
  private enlisting = new Set<Worker>();
  private siegeStep() {
    // catapulta sem gente não anda nem atira: um trabalhador livre vai repor a tripulação
    for (const c of this.siege) {
      if (!c.needsCrew || this.workers.length <= RIVALS.minWorkers) continue;
      let w: Worker | null = null, bd = Infinity;
      for (const o of this.workers) {
        if (!o.available || o.dead) continue;
        const d = o.pos.distanceTo(c.pos);
        if (d < bd) (bd = d), (w = o);
      }
      if (!w) break;
      this.workers.splice(this.workers.indexOf(w), 1);
      this.g.catapults.addCrew(c, w);
      this.mgr.note('cerco', `${this.def.short}: tripulante novo para ${c.name} (${c.crewN})`);
      break;
    }
    const ws = this.sys.doneOf('workshop');
    if (!ws || this.siege.length >= 2 || this.economy.coins < 200 || this.economy.stock.wood < 120) return;
    if (this.soldiers().length < 6) return;
    const c = this.mgr.buildCatapult(this, ws);
    if (c) {
      this.economy.coins -= 160;
      this.economy.stock.wood -= 100;
      this.economy.stock.iron = Math.max(0, this.economy.stock.iron - 20);
      this.siege.push(c);
      this.stats.catapults++;
    }
  }
  private navyStep() {
    if (!this.def.navy || !this.port?.alive || this.navyT > 0) return;
    this.navyT = 20;
    const g = this.g;
    for (let i = this.ships.length - 1; i >= 0; i--) if (!this.ships[i].alive) this.ships.splice(i, 1);
    // navios de guerra: patrulham a baía do próprio porto
    if (this.ships.length < this.def.navy && this.hall?.done && this.economy.coins >= 160 && this.economy.stock.wood > 150) {
      const b = this.port.berth(SHIP_SPECS.caravel.beam);
      const f = g.naval.nav.nearestOk(b.x, b.z, SHIP_SPECS.caravel, 60);
      const s = g.naval.spawn('caravel', this.id, f?.x ?? b.x, f?.y ?? b.z, b.heading, `${this.def.short} ${this.ships.length + 1}`, { ...FALCON_LOOK, id: this.id, name: this.def.name });
      const ai = new ShipAI(s, g.naval);
      ai.retreatAt = 0.3;
      s.ai = ai;
      this.ships.push(s);
      this.economy.coins -= 220;
      this.economy.stock.wood -= 120;
    }
    for (const s of this.ships) {
      const ai = s.ai as ShipAI | null;
      if (!ai) continue;
      let enemy = false;
      for (const o of g.naval.ships) if (o.alive && !o.struck && Diplomacy.hostile(o.faction as FactionId, this.faction) && Math.hypot(o.x - this.port.pos.x, o.z - this.port.pos.z) < 180) enemy = true;
      if (enemy && ai.order.kind !== 'engage') ai.order = { kind: 'engage' };
      else if (!enemy && ai.order.kind === 'engage') ai.order = { kind: 'move', x: ai.home.x, z: ai.home.y };
    }
  }

  // ------------------------------------------------------------------ defesa e ataque
  /** inimigos dentro do território: as tropas em casa saem ao encontro */
  private defendStep() {
    const threats: Unit[] = [];
    for (const u of this.g.units.units) {
      if (u.dead || u.kind === 'worker' || !Diplomacy.hostile(u.faction, this.faction)) continue;
      if (Math.hypot(u.pos.x - this.center.x, u.pos.z - this.center.z) < RIVALS.defendR) threats.push(u);
    }
    const home = this.soldiers().filter((s) => !this.wave?.units.includes(s));
    this.underAttack = threats.length > 0;
    if (!threats.length) {
      // de volta ao ponto de reunião quando a área se acalma
      for (const s of home) if (!s.target && !s.moving && s.hold && s.pos.distanceTo(s.hold) > 14) s.march = s.hold.clone();
      return;
    }
    let i = 0;
    for (const s of home) {
      if (s.target) continue;
      const t = threats[i++ % threats.length];
      s.march = new THREE.Vector3(t.pos.x, 0, t.pos.z);
      s.retreatT = 0;
    }
    // aldeia sob ataque pesado e a leva ainda longe do alvo: volta para defender
    if (this.wave && this.wave.phase === 'march' && threats.length >= 6) this.endWave(true);
  }

  private waveStep() {
    const w = this.wave;
    if (w) return this.stepWave(w);
    const now = this.mgr.time;
    if (now - this.lastWave < this.diff.waveGap || this.underAttack) return;
    const home = this.soldiers().filter((s) => !s.dead);
    const need = this.diff.wave[Math.min(this.waves, this.diff.wave.length - 1)] + Math.max(0, this.waves - 3) * 3;
    if (home.length < need) return;
    const target = this.mgr.pickTarget(this);
    if (!target) return;
    const goal = this.mgr.targetPoint(this, target);
    if (!goal) return;
    const from = this.rally;
    const fa = this.g.nav.nearestFree(from.x, from.z, 8), fb = this.g.nav.nearestFree(goal.x, goal.z, 12);
    if (!fa || !fb) return;
    const raw = this.g.nav.findPath(fa.x, fa.y, fb.x, fb.y);
    if (!raw || raw.length < 2) {
      this.lastWave = now - this.diff.waveGap * 0.5;
      return;
    }
    // caminho em etapas de ~45 m (cada soldado só calcula rotas curtas)
    const path: THREE.Vector2[] = [raw[0].clone()];
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1], b = raw[i];
      const L = a.distanceTo(b), n = Math.ceil(L / RIVALS.marchStep);
      for (let k = 1; k <= n; k++) path.push(new THREE.Vector2(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n));
    }
    // guarnição: um quarto fica em casa quando o exército é grande
    const keep = home.length > 12 ? Math.floor(home.length * 0.25) : 0;
    const units = home.slice(0, home.length - keep);
    const siege = this.siege.filter((c) => c.alive && !c.busy);
    this.wave = { units, siege, target, path, idx: 1, size: units.length, phase: 'march', t: 0, sweepT: 0, goal: goal.clone() };
    this.waves++;
    this.stats.wavesSent++;
    this.lastWave = now;
    for (const c of siege) c.follow = true;
    this.mgr.onWave(this, target, units.length + siege.length);
    this.orderStage(this.wave);
  }

  /** posição de cada soldado na coluna, em volta da etapa atual do caminho */
  private orderStage(w: Wave) {
    const p = w.path[Math.min(w.idx, w.path.length - 1)];
    const q = w.path[Math.max(0, Math.min(w.idx, w.path.length - 1) - 1)];
    const dx = p.x - q.x, dz = p.y - q.y, L = Math.hypot(dx, dz) || 1;
    const fx = dx / L, fz = dz / L, rx = -fz, rz = fx;
    w.units.forEach((s, i) => {
      if (s.dead) return;
      const col = (i % 5) - 2, row = Math.floor(i / 5);
      const x = p.x + rx * col * 2.6 - fx * row * 2.8, z = p.y + rz * col * 2.6 - fz * row * 2.8;
      s.march = new THREE.Vector3(x, 0, z);
      s.retreatT = 0;
      if (!s.target) {
        const rider = (s as unknown as { commandMove?: (x: number, z: number) => void }).commandMove;
        if (rider && s.mounted) rider.call(s, x, z);
        else s.moveTo(x, z, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
      }
    });
    for (const c of w.siege) if (c.alive) c.moveTo(p.x - fx * 10, p.y - fz * 10);
  }

  private stepWave(w: Wave) {
    w.t += RIVALS.think;
    w.age = (w.age ?? 0) + RIVALS.think;
    w.units = w.units.filter((s) => !s.dead);
    w.siege = w.siege.filter((c) => c.alive);
    if (!w.units.length && !w.siege.length) return this.endWave(false);
    // restos da leva (≤ 2 e menos de um quarto) ou leva longa demais: volta e libera a próxima
    if (w.units.length + w.siege.length <= 2 && w.units.length < w.size * 0.25) return this.endWave(true);
    if (w.age > RIVALS.waveMax || (w.phase === 'assault' && (w.assaultT = (w.assaultT ?? 0) + RIVALS.think) > RIVALS.assaultMax)) return this.endWave(false);
    // derrota iminente: recua
    if (w.phase !== 'return' && w.units.length < w.size * RIVALS.retreatAt) {
      const c = centroid(w.units);
      let foes = 0;
      for (const u of this.g.units.units) if (!u.dead && u.kind !== 'worker' && Diplomacy.hostile(u.faction, this.faction) && Math.hypot(u.pos.x - c.x, u.pos.z - c.z) < 40) foes++;
      if (foes > w.units.length) return this.endWave(true);
    }
    if (w.phase === 'march') {
      const p = w.path[Math.min(w.idx, w.path.length - 1)];
      let near = 0, idle = 0;
      for (const s of w.units) {
        if (Math.hypot(s.pos.x - p.x, s.pos.z - p.y) < 16) near++;
        if (!s.moving && !s.target) idle++;
      }
      // a coluna avança quando a maioria chegou (ou ninguém mais anda), sem deixar os lentos para trás
      if (near >= w.units.length * 0.6 || (idle === w.units.length && w.t > 6)) {
        w.t = 0;
        if (w.idx >= w.path.length - 1) {
          w.phase = 'assault';
          w.sweepT = 0;
        } else {
          w.idx++;
          this.orderStage(w);
        }
      } else if (w.t > 40) {
        // travado (obstáculo, ponte estreita): pula a etapa
        w.t = 0;
        w.idx = Math.min(w.path.length - 1, w.idx + 1);
        this.orderStage(w);
      }
      return;
    }
    if (w.phase === 'assault') {
      if ((w.sweepT -= RIVALS.think) > 0) return;
      w.sweepT = 6;
      const c = centroid(w.units.length ? w.units : (w.siege as unknown as Soldier[]));
      const b = this.mgr.nearestEnemyBuilding(this.faction, c, RIVALS.sweepR, w.target);
      if (!b) {
        // nada mais de pé por perto: inimigos por perto? senão, volta para casa
        let foes = 0;
        for (const u of this.g.units.units) if (!u.dead && u.kind !== 'worker' && Diplomacy.hostile(u.faction, this.faction) && Math.hypot(u.pos.x - c.x, u.pos.z - c.z) < 50) foes++;
        if (!foes) this.endWave(false);
        return;
      }
      for (const s of w.units) {
        if (s.target && s.target.alive) continue;
        // sem inimigo à vista: vai à parede do edifício (soldados) ou ao alcance (arqueiros)
        const ep = b.edgePoint(s.pos.x + Math.sin(s.id) * 8, s.pos.z + Math.cos(s.id) * 8);
        s.march = ep;
        if (s.kind !== 'archer' && !s.mounted) s.target = b;
        else if (s.kind === 'archer') s.target = b;
      }
      for (const cat of w.siege) cat.attack(b);
      return;
    }
  }

  private endWave(retreat: boolean) {
    const w = this.wave;
    this.wave = null;
    if (!w) return;
    const home = this.rally;
    w.units.forEach((s, i) => {
      if (s.dead) return;
      const a = i * 2.4;
      const p = new THREE.Vector3(home.x + Math.cos(a) * (3 + (i % 6)), 0, home.z + Math.sin(a) * (3 + (i % 6)));
      s.hold = p.clone();
      if (retreat) s.retreat(p, 90);
      else {
        s.target = null;
        s.march = p;
      }
    });
    for (const c of w.siege) if (c.alive) c.goHome(home);
    if (retreat) this.mgr.onRetreat(this);
  }

  // ------------------------------------------------------------------ salvamento
  serialize() {
    return {
      id: this.id,
      planIdx: this.planIdx,
      waves: this.waves,
      lastWave: this.lastWave,
      eliminated: this.eliminated,
      eco: this.economy.serialize(),
      stats: this.stats,
      buildings: this.sys.buildings.map((b) => ({ id: b.spec.id, x: +b.pos.x.toFixed(2), z: +b.pos.z.toFixed(2), y: +b.pos.y.toFixed(2), yaw: +b.yaw.toFixed(4), state: b.state, progress: +b.progress.toFixed(3), hp: Math.round(b.hp), rubble: b.rubble, port: b instanceof Port ? 1 : 0 })),
      workers: this.workers.filter((w) => !w.dead).length,
      army: this.soldiers().map((s) => ({ k: ((s as unknown as { mkind?: string }).mkind ?? s.kind) as RecruitKind, x: +s.pos.x.toFixed(1), z: +s.pos.z.toFixed(1), hp: Math.round(s.hp) })),
      siege: this.siege.filter((c) => c.alive).map((c) => ({ x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1), hp: Math.round(c.hp) })),
      done: [...this.done],
      studies: this.studies,
    };
  }
  /** recria o reino salvo (edifícios, estoque, trabalhadores, exército) sobre o mundo recém-gerado */
  load(d: ReturnType<RivalKingdom['serialize']>) {
    const g = this.g;
    this.planIdx = d.planIdx;
    this.waves = d.waves;
    this.lastWave = d.lastWave;
    Object.assign(this.stats, d.stats);
    this.loading = true;
    // porto (Falcão) já criado por `found`; os demais edifícios voltam no estado salvo
    for (const s of d.buildings) {
      if (s.port) {
        if (this.port) {
          this.port.hp = s.hp;
          if (s.state === 'ruin') this.port.ruin();
        }
        continue;
      }
      let b: Building;
      if (s.id === 'hall' && this.hall && Math.hypot(this.hall.pos.x - s.x, this.hall.pos.z - s.z) < 1) b = this.hall;
      else {
        b = this.sys.place(s.id, s.x, s.z, s.yaw, s.y);
        this.sys.flatten(b, 1);
        b.prep = 1;
        b.delivered = b.spec.trips;
        if (s.state === 'done' || s.state === 'ruin') b.complete();
        else b.setProgress(s.progress);
      }
      b.hp = s.hp;
      if (s.id === 'hall' && !this.hall) this.hall = b;
      if (s.state === 'building') this.obras.push(b);
      if (s.state === 'ruin') {
        b.ruin();
        b.rubble = Math.min(b.rubble, s.rubble);
      }
    }
    // o Salão criado por `found` e não salvo (caiu e foi limpo): sai do mapa
    if (this.hall && !d.buildings.some((s) => s.id === 'hall' && Math.hypot(this.hall!.pos.x - s.x, this.hall!.pos.z - s.z) < 1)) {
      const h = this.hall;
      if (!d.buildings.some((s) => s.id === 'hall')) {
        this.sys.remove(h);
        this.hall = null;
      }
    }
    const hall = this.sys.buildings.find((b) => b.spec.id === 'hall' && b.alive && b.done);
    if (hall) {
      this.hall = hall;
      this.store.current = hall.castle!;
    }
    this.loading = false;
    for (const id of d.done ?? []) this.done.add(id);
    if (d.studies) this.studies = d.studies;
    this.economy.load(d.eco);
    for (const w of [...this.workers]) g.units.remove(w);
    this.workers.length = 0;
    for (let i = 0; i < d.workers; i++) this.spawnWorker();
    const smith = this.sys.doneOf('blacksmith');
    if (smith) this.staffSmith(smith);
    for (const a of d.army) {
      const s = this.spawnUnit(a.k, new THREE.Vector3(a.x, 0, a.z));
      if (s) {
        s.hp = Math.min(s.maxHp, a.hp);
        s.march = null;
        s.place(a.x, a.z, 0);
      }
    }
    this.stats.recruited = d.stats.recruited;
    for (const c of d.siege) {
      const k = this.mgr.buildCatapult(this, null, new THREE.Vector3(c.x, 0, c.z));
      if (k) {
        k.hp = c.hp;
        this.siege.push(k);
      }
    }
    if (d.eliminated) {
      this.eliminated = true;
      for (const s of this.soldiers()) g.units.remove(s);
      for (const w of this.workers) g.units.remove(w);
    }
  }
}

function centroid(list: { pos: THREE.Vector3 }[]) {
  const c = new THREE.Vector3();
  for (const u of list) c.add(u.pos);
  return list.length ? c.multiplyScalar(1 / list.length) : c;
}
function angWrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
