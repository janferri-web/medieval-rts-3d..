import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Economy, RESOURCE_TYPES, ResourceType, RES_NAMES, FOOD_RESOURCES, TRADE_TYPES, Cost } from './Economy';
import { Market } from './Market';
import { Kingdom, RESEARCH, UPGRADES } from './Kingdom';
import { TRIBE } from '../world/MapConfig';
import { BuildingSystem } from '../buildings/BuildingSystem';
import { Building, Port } from '../buildings/Building';
import { studyArt } from '../ui/StudyArt';
import { BUILDINGS, BuildingId, BUILD_ORDER, SATISFACTION_BONUS, KIT_BUILDINGS, TERRITORY_R } from '../buildings/BuildingTypes';
import { buildingKit, makeBuildingMaterials } from '../buildings/BuildingModels';
import { StoreRef } from '../buildings/Store';
import { CargoTrader, PorterRole, StevedoreRole } from './Trade';
import { BuilderRole } from '../units/Builder';
import { Worker } from '../units/Worker';
import type { Unit } from '../units/Unit';
import type { Soldier } from '../units/Soldier';
import { SHIP_SPECS } from '../naval/ShipTypes';
import { BALANCE } from '../config/balance';
import { TopBar, ActionBubble, Sheet, PlaceBar, Toasts, MiniPanel, chip, stepper, actBtn, card, costHtml, resIcon, bar, el, icon, fmt, Tab } from '../ui/KingdomUI';
import { DEFENSE } from '../rivals/RivalConfig';
import { herdArt } from '../ui/StudyArt';
import { FertilizeRole } from '../farm/Fertilizer';
import { ICON, type IconName } from '../ui/Icons';
import type { FrontierStore } from '../campaign/Logistics';
import { LOGISTICS } from '../campaign/CampaignConfig';
import { ExploreRole } from '../units/Explorer';
import { Thumbs } from '../ui/Thumbs';
import { CROPS, CROP_IDS, CropId } from '../farm/CropTypes';
import { cropGeometry } from '../farm/CropModels';
import { FertilityOverlay, fertility } from '../farm/Fertility';
import { STAGE_LABEL } from '../farm/Field';
import { FarmerBehavior } from '../farm/Farmer';
import type { Field } from '../farm/Field';
import type { TreeRef } from '../vegetation/VegetationSystem';
import type { Deposit } from '../resources/Deposits';
import { Herd } from '../animals/Herd';
import { ShepherdRole } from '../animals/Shepherd';
import { RecruitSystem } from './Recruit';
import { SiegeControl } from '../rivals/SiegeControl';
import { WallTool, WALL_STEP } from '../rivals/WallTool';
import { Diplomacy } from '../combat/Factions';
import { Building as BuildingCls } from '../buildings/Building';
import { ArmySelect, classOf } from './ArmySelect';

type Mode =
  | { kind: 'build'; id: BuildingId; builder: Worker | null; x: number; z: number; yaw: number; y: number; ok: boolean; placed: boolean }
  | { kind: 'field'; crop: CropId; x: number; z: number; placed: boolean; ok: boolean }
  | { kind: 'expand'; f: Field; n: Field; ok: boolean }
  | { kind: 'pasture'; h: Herd; ok: boolean }
  | { kind: 'herd'; x: number; z: number; placed: boolean; ok: boolean }
  | { kind: 'wall'; ok: boolean }
  | null;

type Sel =
  | { kind: 'unit'; u: Unit }
  | { kind: 'army'; list: Soldier[] }
  | { kind: 'building'; b: Building }
  | { kind: 'tree'; t: TreeRef }
  | { kind: 'deposit'; d: Deposit }
  | { kind: 'field'; f: Field }
  | { kind: 'herd'; h: Herd }
  | null;

/** modo de teste: `?teste` na URL ou `window.__SANDBOX` definido pela página */
export const SANDBOX = (() => {
  try {
    return new URLSearchParams(location.search).has('teste') || !!(window as unknown as { __SANDBOX?: boolean }).__SANDBOX;
  } catch {
    return false;
  }
})();

/** custo para abrir uma lavoura (sementes/mudas) */
export const CROP_COST: Record<CropId, Cost> = { potato: { coins: 30 }, quinoa: { coins: 40 }, barley: { coins: 30 }, fava: { coins: 35 }, millet: { coins: 30 }, sorghum: { coins: 30 } };

/** ferreiro na bigorna (ofício fixo do edifício) */
export class SmithRole {
  label = 'Ferreiro — forjando';
  private started = false;
  constructor(private w: Worker, readonly b: Building, private fx: import('../fx/Particles').Particles) {
    w.avatar.equip('main', 'hammer', 'rightFist');
    w.avatar.equip('back', null, 'back');
  }
  update() {
    if (this.started || this.b.state !== 'done') return;
    this.started = true;
    const p = this.b.point('smith');
    const a = this.b.point('anvil');
    this.w.moveTo(p.x, p.z, () => this.w.faceTo(Math.atan2(a.x - this.w.pos.x, a.z - this.w.pos.z), () => this.w.playAction('smith', undefined, 0.3)), { clip: 'walk', speed: 1.35 });
  }
  onEvent(n: string, c: string) {
    if (c === 'smith' && n === 'impact') {
      const a = this.b.point('anvil');
      a.y += 0.05;
      this.fx.burst('goldGlint', a, new THREE.Vector3(0, 1, 0), 10, 3.2, 0.5);
    }
  }
  dispose() {
    this.w.staff = false;
  }
}

const NAMES = ['Inês', 'Afonso', 'Beatriz', 'Duarte', 'Leonor', 'Gonçalo', 'Isabel', 'Martim', 'Catarina', 'Nuno', 'Teresa', 'Vasco', 'Brites', 'Rodrigo', 'Guiomar', 'Pedro', 'Mécia', 'Lourenço', 'Violante', 'Fernão', 'Urraca', 'Álvaro', 'Constança', 'Diogo'];

/**
 * Jogo do reino (etapa 5): início com o Porto, oito trabalhadores e o cargueiro; designação de
 * trabalhadores por toque; construção física dos edifícios; economia, impostos, satisfação,
 * imigração, exportação e mercado; lavouras com fertilidade; recrutamento (ver Recruit).
 * Também cuida da interface contextual (barra superior, bolhas de ação e painéis por edifício).
 */
export class KingdomController {
  readonly economy = new Economy();
  readonly market = new Market();
  readonly kingdom: Kingdom;
  readonly store: StoreRef;
  buildings!: BuildingSystem;
  trader!: CargoTrader;
  stevedore: Worker | null = null;
  recruit!: RecruitSystem;
  readonly thumbs: Thumbs;
  readonly top = new TopBar();
  readonly bubble = new ActionBubble();
  readonly sheet = new Sheet();
  readonly placeBar = new PlaceBar();
  readonly toasts = new Toasts();
  readonly panel = new MiniPanel();
  /** catapultas, ruínas e ataque a edifícios rivais (Reinos Rivais) */
  readonly siege: SiegeControl;
  private pastureMesh: THREE.Mesh | null = null;
  private availEl = el('div', 'avail');
  readonly fert: FertilityOverlay;
  mode: Mode = null;
  /** ferramenta de muralha (lanços + portão) */
  readonly walls: WallTool;
  sel: Sel = null;
  private uiT = 0;
  private nameI = 0;
  private selRing: THREE.Mesh;
  /** seleção militar (círculo, barra de classes, esquadrões) */
  readonly army: ArmySelect;
  /** seleção militar ativa no momento em que um edifício foi aberto */
  private buildingArmy: Soldier[] = [];
  /** tropas selecionadas (ou as que estavam selecionadas ao abrir o edifício atual) */
  troopsAtHand(): Soldier[] {
    const c = this.army.current();
    if (c.length) return c;
    return this.sel?.kind === 'building' ? this.buildingArmy.filter((u) => !u.dead) : [];
  }
  private lastUnitTap: { u: Unit; t: number } | null = null;

  constructor(private g: Game) {
    this.kingdom = new Kingdom(this.economy, this.market);
    this.siege = new SiegeControl(g, this);
    this.store = g.store;
    g.work.economy = this.economy;
    this.thumbs = new Thumbs(g.renderer, g.scene.environment);
    this.fert = new FertilityOverlay(g.world);
    g.scene.add(this.fert.mesh);
    this.availEl.innerHTML = `${icon('worker')}<span>0</span>`;
    this.availEl.title = 'Trabalhadores disponíveis';
    document.body.appendChild(this.availEl);
    this.sheet.onClose = () => {
      this.sel = null;
      this.selRing.visible = false;
    };
    this.panel.onClose = () => {
      if (this.sel?.kind === 'field' || this.sel?.kind === 'herd') this.sel = null;
      this.selRing.visible = false;
    };
    this.walls = new WallTool(this.g, this);
    this.placeBar.onCancel = () => this.cancelMode();
    this.placeBar.onConfirm = () => this.confirmMode();
    this.placeBar.onRotate = (d) => this.rotateMode(d);
    this.top.onMenu = () => g.toggleMenu();
    const rg = new THREE.RingGeometry(0.94, 1, 56).rotateX(-Math.PI / 2);
    this.selRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xf2d27a, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false }));
    this.selRing.renderOrder = 8;
    this.selRing.visible = false;
    g.scene.add(this.selRing);
    this.army = new ArmySelect(this, g);
    FarmerBehavior.yieldMul = (f) => f.fertility * this.kingdom.farmMul * 1.15;
    BuilderRole.speedMul = (w) => (!w || w.faction === 'kingdom' ? this.kingdom.workMul : (this.g.rivals?.get(w.faction)?.workMul ?? 1));
    StevedoreRole.carryMul = () => this.kingdom.carryMul;
  }

  /** regras dos Reinos Rivais no sistema de edifícios do jogador (território, sobreposição, perdas) */
  private hookRivals() {
    const g = this.g;
    this.buildings.others = () => g.buildingSystems();
    this.buildings.territory = (id, x, z) => (g.rivals ? g.rivals.territory.check('kingdom', id, x, z, !!this.buildings.hall?.alive) : null);
    this.buildings.onRuin = (b) => {
      g.rivals?.playerLost(b);
      if (this.sel?.kind === 'building' && this.sel.b === b) this.clearSel();
    };
    // portões da muralha: fecham com inimigo a 18 m e ninguém do reino no vão (5 m)
    this.buildings.gateSense = (b) => {
      let foe = false, friend = false;
      for (const u of g.units.units) {
        if (u.dead) continue;
        const d = Math.hypot(u.pos.x - b.pos.x, u.pos.z - b.pos.z);
        if (d > 18) continue;
        if (u.faction === 'kingdom') friend ||= d < 5;
        else if (Diplomacy.hostile(u.faction, 'kingdom')) foe = true;
      }
      return { foe, friend };
    };
    // edifício do reino atacado: aviso (no máximo a cada 20 s por edifício)
    BuildingCls.onAttacked = (b) => {
      if (b.faction !== 'kingdom' || !g.rivals) return;
      const by = g.rivals.kingdoms.find((k) => k.wave?.target === 'kingdom');
      this.toasts.say(`${b.spec.name} sob ataque${by ? ` (${by.def.short})` : ''}`, 'attack');
    };
  }

  // ================================================================== início da partida
  /** Porto, oito trabalhadores, cargueiro atracado e recursos iniciais. */
  start() {
    const g = this.g;
    this.buildings = new BuildingSystem(g.world, g.nav, g.terrain, g.vegetation, g.farm, { ...g.tex.castle, bark: [g.tex.barkAlbedo, g.tex.barkNormal] }, g.kingdomColor);
    g.scene.add(this.buildings.group);
    const cargo = SHIP_SPECS.cargo;
    const port = this.buildings.createPort(g.naval.nav, cargo);
    this.store.current = port;
    this.economy.storeIsPort = true;
    this.trader = new CargoTrader(g.naval, port, this.economy, this.market);
    this.trader.loadingActive = () => !!this.stevedore && ((this.stevedore.role as unknown as StevedoreRole)?.active ?? false);
    this.trader.onArrival = (t) => this.boardImmigrants(t);
    this.trader.disembark = (t) => this.disembark(t);
    // recursos iniciais
    const S = BALANCE.kingdom.start;
    for (const r of RESOURCE_TYPES) this.economy.stock[r] = S[r as keyof typeof S] ?? 0;
    this.economy.coins = S.coins;
    // oito trabalhadores no acampamento do Porto + o estivador fixo
    this.spawnCampWorkers(8);
    const sd = port.drop.food.stand;
    const st = g.units.spawnWorker('worker_m_b', sd.x, sd.z, null, 'Estivador Brás');
    this.prepWorker(st);
    st.setRole(new StevedoreRole(st, port, this.trader, this.economy, g.fx));
    st.staff = true;
    this.stevedore = st;
    // o rebanho não vem pronto: o jogador escolhe onde formar a pastagem (Cultivos → Rebanho).
    // No modo de teste a aldeia de demonstração já traz um rebanho nos campos andinos.
    if (SANDBOX) {
      const pas = g.farm.findSites(1, { x0: -400, x1: -330, z0: 10, z1: 90 })[0] ?? { x: -360, z: 40 };
      g.addHerd(new THREE.Vector3(pas.x, 0, pas.z), 9);
    }
    this.recruit = new RecruitSystem(this);
    g.combat.buildingList = () => g.allBuildings();
    this.hookRivals();
    if (SANDBOX) this.setupSandbox();
    this.refreshTop();
  }

  /**
   * Reino do Falcão (região própria): a expedição não tem aldeia. Um ponto de reunião invisível na
   * praça de desembarque faz as vezes do Porto (estoque da expedição, ponto de reunião); sem
   * trabalhadores, estivador nem cargueiro (o navio mercante fica fora de cena).
   */
  region = false;
  startRegion(at: { x: number; z: number; yaw: number }, stock: Partial<Record<ResourceType, number>>, coins: number) {
    const g = this.g;
    this.region = true;
    this.buildings = new BuildingSystem(g.world, g.nav, g.terrain, g.vegetation, g.farm, { ...g.tex.castle, bark: [g.tex.barkAlbedo, g.tex.barkNormal] }, g.kingdomColor);
    g.scene.add(this.buildings.group);
    const y = g.world.heightAt(at.x, at.z);
    const port = new Port(new THREE.Vector3(at.x, y, at.z), at.yaw, { ...g.tex.castle, bark: [g.tex.barkAlbedo, g.tex.barkNormal] }, g.kingdomColor, 16);
    port.group.visible = false;
    this.buildings.port = port;
    this.store.current = port;
    this.economy.storeIsPort = true;
    this.trader = new CargoTrader(g.naval, port, this.economy, this.market);
    this.trader.hold = true;
    this.trader.ship.root.visible = false;
    g.naval.remove(this.trader.ship);
    for (const r of RESOURCE_TYPES) this.economy.stock[r] = stock[r] ?? 0;
    this.economy.coins = coins;
    this.recruit = new RecruitSystem(this);
    g.combat.buildingList = () => g.allBuildings();
    this.refreshTop();
  }

  /** modo de teste: recursos infinitos */
  readonly sandbox = SANDBOX;

  /** depois do arco 1 criado: no modo de teste, reforço militar e painel de etapas */
  afterStorm() {
    if (!SANDBOX) return;
    const g = this.g;
    const bar = this.buildings.doneOf('barracks');
    if (bar) {
      const yard = bar.point('yard');
      const list: Soldier[] = [];
      for (let i = 0; i < 16; i++) {
        const k = i < 10 ? 'swordsman' : 'spearman';
        const p = g.nav.nearestFree(yard.x + (i % 8) * 1.6 - 6, yard.z + Math.floor(i / 8) * 1.8 + 18, 12);
        if (!p) continue;
        const sd = g.units.spawnSoldier(k, p.x, p.y, this.nextName());
        sd.combat = g.combat;
        sd.ai = true;
        sd.hold = new THREE.Vector3(p.x, 0, p.y);
        list.push(sd);
      }
      if (list.length) this.recruit.orderMove(list, new THREE.Vector3(yard.x, 0, yard.z + 22));
    }
  }

  /**
   * Modo de teste (sandbox): todos os edifícios já construídos em volta da aldeia, recursos
   * infinitos e mais trabalhadores, para experimentar menus, recrutamento, cavalaria e comércio.
   */
  private setupSandbox() {
    const plan: [BuildingId, number, number, number][] = [
      ['hall', 30, 4, 0.3], ['barracks', 4, 42, 0.2], ['stable', 48, 44, -0.3], ['market', -28, 62, 0.4], ['university', 4, 82, 0.1],
      ['blacksmith', -46, 42, 0.6], ['church', 96, 66, -0.4], ['tavern', -20, 8, 0.5],
      ['house', -14, 34, 0.2], ['house', -26, 22, -0.4], ['house', -6, 58, 0.5], ['house', 18, 62, -0.2],
      ['house', -40, 64, 0.3], ['house', 30, 70, 0.1], ['house', 84, 40, -0.6], ['house', 76, 14, -0.9], ['house', -52, 20, 0.8], ['house', 40, 98, 0.2],
    ];
    for (const [id, x0, z0, yaw] of plan) {
      // procura em espiral o ponto válido mais próximo do planejado
      let done = false;
      for (let r = 0; r <= 90 && !done; r += 3)
        for (let a = 0; a < (r ? 12 : 1) && !done; a++) {
          const x = x0 + Math.cos((a / 12) * Math.PI * 2) * r, z = z0 + Math.sin((a / 12) * Math.PI * 2) * r;
          const c = this.buildings.check(id, x, z, yaw, { access: this.store.gate });
          if (!c.ok) continue;
          const b = this.buildings.place(id, x, z, yaw, c.y);
          b.delivered = b.spec.trips;
          b.prep = 1;
          this.buildings.flatten(b, 1);
          b.complete();
          this.onBuilt(b);
          done = true;
        }
    }
    const say = this.toasts.say;
    this.toasts.say = () => {};
    this.showcase();
    this.toasts.say = say;
    this.fillInfinite();
    this.toasts.say('Modo de teste: aldeia completa e recursos infinitos', 'crown');
  }

  /**
   * Aldeia de demonstração (modo de teste): moradores trabalhando (lenha, minas, lavouras, pastor),
   * lavouras dos quatro cultivos em estágios variados, tropas a pé e montadas em formação junto ao
   * Quartel e ao Estábulo, cavalos de carga no piquete e a frota de guerra (caravela, nau e galeão)
   * fundeada perto do Porto.
   */
  private showcase() {
    const g = this.g;
    const variants = ['worker_m_a', 'worker_f_a', 'worker_m_b', 'worker_f_b'] as const;
    const gate = this.store.gate;
    const spawnW = () => {
      const i = this.nameI;
      const p = g.nav.nearestFree(gate.x + (i % 6) * 1.6 - 4, gate.z + Math.floor((i % 30) / 6) * 1.6 + 3, 10);
      if (!p) return null;
      const w = g.units.spawnWorker(variants[i % 4], p.x, p.y, null, this.nextName());
      this.prepWorker(w);
      return w;
    };
    for (let i = 0; i < 34; i++) spawnW();
    // lavouras perto da aldeia (quatro cultivos, estágios variados)
    const sites = g.farm.findSites(8, { x0: -120, x1: 150, z0: -70, z1: 150 });
    const crops = ['potato', 'quinoa', 'barley', 'fava', 'barley', 'potato', 'quinoa', 'fava'] as const;
    const stages = [0.55, 0.9, 1.08, 0.4, 0.75, 1.0, 0.3, 0.65];
    sites.forEach((st, i) => {
      const f = g.farm.createField(crops[i], st.x, st.z) ?? g.farm.createField('barley', st.x, st.z);
      if (!f) return;
      g.farm.fastForward(f, stages[i]);
      for (let k = 0; k < 2; k++) this.designateField(f);
      if (i === 1) f.fertBoost = 0.1;
    });
    // lenhadores e mineiros
    const trees: TreeRef[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const t = g.work.findTree(new THREE.Vector3(gate.x + Math.cos(a) * 60, 0, gate.z + Math.sin(a) * 60), 9000 + i);
      if (t && !trees.includes(t)) trees.push(t);
    }
    for (const t of trees) this.designateWood(t);
    for (const d of g.deposits.deposits) if (d.kind !== 'aeralite' && Math.hypot(d.center.x - TRIBE.x, d.center.z - TRIBE.z) > TRIBE.territory) for (let k = 0; k < 2; k++) this.designateDeposit(d);
    if (g.herds[0]) {
      // rebanho de demonstração: nível máximo, pastagem melhorada e vários pastores
      const h = g.herds[0];
      h.setLevel(2);
      h.improve = 1;
      for (let i = h.sheep.length; i < 24; i++) h.add(h.pasture.x + (i % 5) * 2 - 4, h.pasture.z + Math.floor(i / 5) * 2 - 4, i % 4 ? BALANCE.sheep.growUp * 2 : BALANCE.sheep.growUp * 0.4, i % 4 ? null : h.sheep[i - 1] ?? null);
      for (const s of h.sheep) {
        s.milk = 0.95;
        s.woolAmount = Math.max(s.woolAmount, 0.8);
      }
      for (let k = 0; k < 3; k++) this.designateShepherd(h);
    }
    // tropas a pé em formação diante do Quartel
    const bar = this.buildings.doneOf('barracks'), stb = this.buildings.doneOf('stable');
    const kinds = ['swordsman', 'spearman', 'archer'] as const;
    if (bar) {
      const yard = bar.point('yard');
      const list: Soldier[] = [];
      for (let i = 0; i < 18; i++) {
        const k = kinds[Math.floor(i / 6)];
        const p = g.nav.nearestFree(yard.x + (i % 6) * 1.6 - 4, yard.z + Math.floor(i / 6) * 1.8 + 6, 10);
        if (!p) continue;
        const sd = g.units.spawnSoldier(k, p.x, p.y, this.nextName());
        sd.combat = g.combat;
        sd.ai = true;
        sd.hold = new THREE.Vector3(p.x, 0, p.y);
        list.push(sd);
      }
      if (list.length) this.recruit.orderMove(list, new THREE.Vector3(yard.x, 0, yard.z + 12));
    }
    // cavalaria e cavalos de carga junto ao Estábulo
    if (stb) {
      const yard = stb.point('yard');
      const mk = ['lightCav', 'lightCav', 'lightCav', 'heavyCav', 'heavyCav', 'heavyCav', 'horseArcher', 'horseArcher', 'horseArcher'] as const;
      mk.forEach((k, i) => {
        const p = g.nav.nearestFree(yard.x + (i % 3) * 3.2 - 3.2, yard.z + 10 + Math.floor(i / 3) * 4, 12);
        if (p) this.recruit.cavalry.spawn(k, new THREE.Vector3(p.x, 0, p.y), new THREE.Vector3(p.x, 0, p.y), this.nextName());
      });
      for (let i = 0; i < 2; i++) this.recruit.cavalry.spawn('packHorse', new THREE.Vector3(yard.x - 2 + i * 4, 0, yard.z), new THREE.Vector3(yard.x - 2 + i * 4, 0, yard.z), '');
    }
    // frota de guerra fundeada perto do Porto
    const port = this.buildings.port;
    (['caravel', 'nau', 'galleon'] as const).forEach((cls, i) => {
      const spec = SHIP_SPECS[cls];
      const p = port.toWorld((i - 1) * 24, 0, port.pierLen + 22 + i * 6);
      const at = g.naval.nav.nearestOk(p.x, p.z, spec, 60);
      if (!at) return;
      const ship = g.naval.spawn(cls, 'kingdom', at.x, at.y, port.yaw + (i - 1) * 0.5, `${spec.name} ${i + 1}`);
      this.recruit.fleet.push(ship);
    });
  }
  /**
   * Teste da travessia (campanha): a fundação já está de pé (Salão Real, Casas, Quartel, Estábulo,
   * lavouras) com mais alguns edifícios da aldeia, moradores trabalhando, uma força de desembarque
   * (batedores + escolta) no pátio do Quartel e barcos nas vagas do estaleiro, prontos para cruzar o lago.
   */
  crossingVillage() {
    const g = this.g;
    const say = this.toasts.say;
    this.toasts.say = () => {};
    const plan: [BuildingId, number, number, number][] = [
      ['hall', 30, 4, 0.3], ['barracks', 4, 42, 0.2], ['stable', 48, 44, -0.3],
      ['house', -14, 34, 0.2], ['house', -26, 22, -0.4], ['house', -6, 58, 0.5], ['house', 18, 62, -0.2], ['house', 76, 14, -0.9],
      ['market', -28, 62, 0.4], ['blacksmith', -46, 42, 0.6], ['tavern', -20, 8, 0.5], ['church', 96, 66, -0.4],
    ];
    for (const [id, x, z, yaw] of plan) this.foundAt(id, x, z, yaw, true);
    // lavouras do reino com trabalhadores
    const sites = g.farm.findSites(3, { x0: -120, x1: 150, z0: -70, z1: 150 });
    (['potato', 'barley', 'quinoa'] as const).forEach((c, i) => {
      const st = sites[i];
      if (!st) return;
      const f = g.farm.createField(c, st.x, st.z) ?? g.farm.createField('barley', st.x, st.z);
      if (!f) return;
      g.farm.fastForward(f, 0.4 + i * 0.25);
      for (let k = 0; k < 2; k++) this.designateField(f);
    });
    // lenha e uma mina perto da aldeia
    const gate = this.store.gate;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const t = g.work.findTree(new THREE.Vector3(gate.x + Math.cos(a) * 55, 0, gate.z + Math.sin(a) * 55), 9100 + i);
      if (t) this.designateWood(t);
    }
    const dep = g.deposits.deposits
      .filter((d) => d.kind !== 'aeralite' && d.center.z > -118 && !d.hidden)
      .sort((a, b) => a.center.distanceTo(gate) - b.center.distanceTo(gate))[0];
    if (dep) for (let k = 0; k < 2; k++) this.designateDeposit(dep);
    // força de desembarque: batedores (arqueiros) e escolta (espadachins e lanceiros) no pátio do Quartel
    const bar = this.buildings.doneOf('barracks');
    if (bar) {
      const yard = bar.point('yard');
      const kinds = ['swordsman', 'swordsman', 'swordsman', 'swordsman', 'spearman', 'spearman', 'spearman', 'spearman', 'archer', 'archer', 'archer', 'archer'] as const;
      const list: Soldier[] = [];
      kinds.forEach((k, i) => {
        const p = g.nav.nearestFree(yard.x + (i % 6) * 1.6 - 4, yard.z + Math.floor(i / 6) * 1.8 + 6, 10);
        if (!p) return;
        const sd = g.units.spawnSoldier(k, p.x, p.y, this.nextName());
        sd.combat = g.combat;
        sd.ai = true;
        sd.hold = new THREE.Vector3(p.x, 0, p.y);
        list.push(sd);
      });
      if (list.length) this.recruit.orderMove(list, new THREE.Vector3(yard.x, 0, yard.z + 12));
    }
    // colonos livres no ponto de reunião (para lotar os barcos da travessia)
    this.spawnCampWorkers(8);
    // barcos nas vagas do estaleiro (cada um no seu lugar, com fundo para o casco inteiro)
    for (const cls of ['caravel', 'caravel', 'nau'] as const) {
      const b = this.recruit.berth(cls);
      if (!b) continue;
      const ship = g.naval.spawn(cls, 'kingdom', b.x, b.z, b.h, `${SHIP_SPECS[cls].name} ${this.recruit.fleet.length + 1}`);
      this.recruit.fleet.push(ship);
    }
    this.toasts.say = say;
    this.refreshTop();
  }
  private fillInfinite() {
    // a Aeralita nunca é infinita: o arco exige extraí-la da mina
    for (const r of RESOURCE_TYPES) if (r !== 'aeralite' && this.economy.stock[r] < 50000) this.economy.stock[r] = 99999;
    if (this.economy.coins < 50000) this.economy.coins = 99999;
  }

  /** moradores iniciais em volta do acampamento do Porto (a campanha acrescenta os seus) */
  spawnCampWorkers(n: number) {
    const g = this.g, camp = this.buildings.port.gate;
    const variants = ['worker_m_a', 'worker_f_a', 'worker_m_b', 'worker_f_b'] as const;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = 3.5 + (i % 3) * 1.6;
      const p = g.nav.nearestFree(camp.x + Math.cos(a) * r, camp.z + Math.sin(a) * r, 6) ?? new THREE.Vector2(camp.x, camp.z);
      const w = g.units.spawnWorker(variants[i % 4], p.x, p.y, null, this.nextName());
      this.prepWorker(w);
    }
  }

  nextName() {
    return NAMES[this.nameI++ % NAMES.length] + (this.nameI > NAMES.length ? ` ${Math.ceil(this.nameI / NAMES.length)}` : '');
  }

  /** liga o trabalhador ao armazém atual e às fábricas de papéis */
  prepWorker(w: Worker) {
    w.home = () => this.store.gate;
    w.onAvailable = () => this.refreshTop();
    this.g.prepWorker(w);
  }

  // ================================================================== trabalhadores
  workers(): Worker[] {
    return this.g.units.units.filter((u) => u.kind === 'worker' && !u.dead && u.faction === 'kingdom') as Worker[];
  }
  available(): Worker[] {
    return this.workers().filter((w) => w.available);
  }
  /** trabalhador disponível mais próximo de um ponto */
  takeAvailable(near?: THREE.Vector3): Worker | null {
    let list = this.available();
    // campanha: o lago separa a aldeia (sul) da fronteira (norte) — só serve quem está na mesma margem
    if (near && this.g.campaign?.active) {
      const north = near.z < -118;
      list = list.filter((w) => w.pos.z < -118 === north);
      if (!list.length) {
        this.toasts.say(north ? 'Nenhum colono livre na margem norte — leve trabalhadores de barco' : 'Nenhum trabalhador disponível', 'worker');
        return null;
      }
    }
    if (!list.length) {
      this.toasts.say('Nenhum trabalhador disponível', 'worker');
      return null;
    }
    if (!near) return list[0];
    return list.reduce((a, b) => (a.pos.distanceTo(near) <= b.pos.distanceTo(near) ? a : b));
  }

  designateWood(t: TreeRef) {
    const w = this.takeAvailable(new THREE.Vector3().setFromMatrixPosition(t.matrix));
    if (!w) return;
    w.assign('wood', { tree: t }, 3);
    this.toasts.say(`${w.name}: cortar madeira`, 'axe');
    this.afterDesignate();
  }
  designateDeposit(d: Deposit) {
    const why = this.g.campaign?.active ? this.g.campaign.logistics.canMine(d) : null;
    if (why) return this.toasts.say(why, 'pick');
    const w = this.takeAvailable(d.center);
    if (!w) return;
    w.assign(d.kind, { deposit: d });
    this.toasts.say(`${w.name}: ${d.kind === 'clay' ? 'argila' : d.kind === 'gold' ? 'mina de ouro' : d.kind === 'aeralite' ? 'mina de Aeralita' : d.kind === 'sulfur' ? 'jazida de enxofre' : 'mina de ferro'}`, d.kind === 'clay' ? 'clay' : d.kind === 'aeralite' ? 'aeralite' : d.kind === 'sulfur' ? 'sulfur' : 'pick');
    this.afterDesignate();
  }
  designateField(f: Field) {
    if (f.workers.size >= f.maxWorkers) return this.toasts.say('Lavoura com a capacidade máxima de trabalhadores', f.crop.id);
    const w = this.takeAvailable(new THREE.Vector3(f.cx, 0, f.cz));
    if (!w || !w.makeFarmerFor) return;
    w.setRole(w.makeFarmerFor(f));
    this.toasts.say(`${w.name}: lavoura de ${f.crop.name.toLowerCase()}`, f.crop.id);
    this.afterDesignate();
  }
  /** pastores ativos de um rebanho */
  shepherdsOf(h: Herd) {
    return this.workers().filter((w) => w.role instanceof ShepherdRole && (w.role as ShepherdRole).herd === h && !(w.role as unknown as { leaving: boolean }).leaving);
  }
  /** trabalhadores de uma lavoura (o mais ocioso primeiro, para o botão −) */
  farmersOf(f: Field) {
    return this.workers().filter((w) => w.farmer?.field === f);
  }
  designateShepherd(h: Herd) {
    if (this.shepherdsOf(h).length >= h.maxShepherds) return this.toasts.say('Rebanho com o máximo de pastores do nível', 'herd');
    const w = this.takeAvailable(h.center);
    if (!w) return;
    w.setRole(new ShepherdRole(w, h, this.store, this.economy, this.g.fx, this.g.work.group));
    this.toasts.say(`${w.name}: pastor`, 'herd');
    this.afterDesignate();
  }
  private afterDesignate() {
    this.bubble.hide();
    this.refreshTop();
  }

  /** logística: com a fila de exportação no Salão, um trabalhador disponível leva as mercadorias ao Porto */
  private porterT = 0;
  private autoPorters(dt: number) {
    this.porterT -= dt;
    if (this.porterT > 0 || this.economy.storeIsPort) return;
    this.porterT = 4;
    const hall = this.buildings.hall;
    if (!hall || !hall.castle) return;
    const active = this.workers().filter((w) => w.role instanceof PorterRole).length;
    const want = Math.min(3, Math.floor(this.economy.exportPending / 40) + (this.economy.exportPending >= 8 ? 1 : 0));
    if (active >= want) return;
    const avail = this.available();
    if (avail.length < 2) return; // mantém ao menos um trabalhador livre para o jogador
    const w = avail[0];
    w.setRole(new PorterRole(w, hall.castle, this.buildings.port, this.economy, this.g.fx));
  }

  // ================================================================== imigração
  private boardImmigrants(t: CargoTrader) {
    const n = this.kingdom.immigrants();
    const ship = t.ship;
    const slots = ship.model.slots.filter((s) => s.kind === 'troop');
    const variants = ['worker_m_a', 'worker_f_a', 'worker_m_b', 'worker_f_b'] as const;
    for (let i = 0; i < Math.min(n, slots.length); i++) {
      const w = this.g.units.spawnWorker(variants[(this.nameI + i) % 4], ship.x, ship.z, null, this.nextName());
      this.prepWorker(w);
      w.reserved = true;
      const sl = slots[i];
      w.carrier = { obj: ship.root, local: sl.pos.clone(), yaw: sl.yaw };
      t.passengers.push(w);
    }
    if (n > 0) this.toasts.say(`Cargueiro a caminho com ${Math.min(n, slots.length)} novos moradores`, 'ship');
  }
  /** desembarque físico: convés → prancha → píer → caminhada até o armazém (Salão Real) */
  private disembark(t: CargoTrader) {
    const port = this.buildings.port;
    t.passengers.forEach((w, i) => {
      this.later(0.5 + i * 1.6, () => {
        if (!t.plank) return;
        w.carrier = null;
        const deck = w.pos.clone();
        w.transfer = {
          from: () => deck,
          to: () => (t.plank ? t.plank.start(new THREE.Vector3()) : deck),
          t: 0,
          dur: 1.4,
          arc: 0,
          clip: 'walk',
          onDone: () => {
            w.transfer = {
              from: () => (t.plank ? t.plank.start(new THREE.Vector3()) : deck),
              to: () => t.plankEndOnPier(new THREE.Vector3()),
              t: 0,
              dur: 2.0,
              arc: 0,
              clip: 'walk',
              onDone: () => {
                w.transfer = {
                  from: () => t.plankEndOnPier(new THREE.Vector3()),
                  to: () => port.pierRoot(new THREE.Vector3()),
                  t: 0,
                  dur: Math.max(2, port.pierRoot().distanceTo(t.plankEndOnPier()) / BALANCE.walkSpeed),
                  arc: 0,
                  clip: 'walk',
                  onDone: () => port.rampTransfer(w, false, 'walk', () => {
                    const idx = t.passengers.indexOf(w);
                    if (idx >= 0) t.passengers.splice(idx, 1);
                    w.reserved = false;
                    w.goHome();
                    this.toasts.say(`${w.name} chegou ao reino`, 'people');
                  }),
                };
              },
            };
          },
        };
      });
    });
  }

  /** agenda em tempo de jogo (respeita pausa e aceleração) */
  private timers: { t: number; fn: () => void }[] = [];
  later(t: number, fn: () => void) {
    this.timers.push({ t, fn });
  }

  // ================================================================== toque no mapa
  /** Retorna true se o toque foi tratado aqui. */
  tap(ndc: THREE.Vector2): boolean {
    const g = this.g;
    if (this.mode) {
      const p = g.groundPick(ndc);
      if (p) this.modeTap(p);
      return true;
    }
    const cam = g.rts.camera;
    const troops = this.army.current();
    // ordem pendente da catapulta (mover / atacar)
    if (this.siege.pending) return this.siege.tap(g.groundPick(ndc), troops);
    // unidade?
    let u = g.units.pick(ndc, cam, cam.aspect);
    // trabalhador selecionado + toque num barco do reino: ele vai embarcar (colono)
    const selW = this.sel?.kind === 'unit' && this.sel.u.kind === 'worker' ? (this.sel.u as Worker) : null;
    if (selW && !selW.dead && !selW.staff && !selW.reserved && !selW.carrier && g.campaign && !troops.length) {
      const r0 = new THREE.Raycaster();
      r0.setFromCamera(ndc, cam);
      const sh = g.campaign.fleet.pick(r0.ray);
      if (sh) {
        if (selW.busy || selW.state !== 'IDLE') selW.recall();
        this.clearSel();
        g.campaign.fleet.board(sh, [selW]);
        return true;
      }
    }
    // soldado do reino a bordo: o toque vale para o barco (painel com Desembarcar)
    if (u && !u.dead && u.carrier && u.faction === 'kingdom' && g.campaign) {
      const r0 = new THREE.Raycaster();
      r0.setFromCamera(ndc, cam);
      const fl = g.campaign.fleet;
      const sh = fl.pick(r0.ray);
      if (sh && !fl.pending) {
        fl.open(sh);
        return true;
      }
      u = null;
    }
    if (u && !u.dead) {
      // tropas selecionadas + toque num inimigo: ordem de ataque; sem tropas, só informação
      if (u.faction !== 'kingdom') {
        if (troops.length) {
          g.rivals?.breakTruce(u.faction);
          this.recruit.orderAttackTarget(troops, u as unknown as Soldier);
        } else this.selectUnit(u);
        return true;
      }
      // toque duplo num soldado: seleciona os próximos da mesma classe
      const now = performance.now();
      const lt = this.lastUnitTap;
      this.lastUnitTap = { u, t: now };
      if (u.kind !== 'worker' && lt && now - lt.t < 380 && classOf(lt.u) === classOf(u)) {
        this.lastUnitTap = null;
        const near = this.recruit.army().filter((o) => classOf(o) === classOf(u) && Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z) < 28);
        this.army.select(near);
        return true;
      }
      this.selectUnit(u);
      return true;
    }
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, cam);
    const b = this.buildings.pick(ray.ray);
    const p = g.groundPick(ndc);
    // modo Explorar: o trabalhador escolhido anda até o ponto tocado, abrindo a neblina pelo caminho
    if (this.exploring) {
      const w = this.exploring;
      this.exploring = null;
      document.body.classList.remove('exploring');
      if (p && !w.dead) this.sendExplorer(w, p);
      return true;
    }
    // campanha: barcos do jogador (painel, navegar, desembarcar) e postos
    if (g.campaign?.active && g.campaign.tap(ray.ray, p)) return true;
    // jogo livre: barcos do reino (embarcar tropas, navegar, desembarcar)
    if (g.campaign && !g.campaign.active && g.campaign.fleet.tap(ray.ray, p)) return true;
    // lobo sob o toque: ataque (com tropas) ou aviso
    if (p && g.storm) {
      const near = (w: { dead: boolean; pos: THREE.Vector3 }) => !w.dead && Math.hypot(w.pos.x - p.x, w.pos.z - p.z) < 1.6;
      const wolf = g.storm.wolves.wolves.find(near) ?? g.forestWolves?.wolves.find(near);
      if (wolf) {
        if (troops.length) this.recruit.orderAttackTarget(troops, wolf as unknown as Soldier);
        else this.toasts.say(g.storm.wolves.wolves.includes(wolf) ? 'Lobo da alcateia · selecione tropas para afastá-la' : 'Lobo da floresta · seu couro pode ser obtido por Kael', 'wolf');
        return true;
      }
    }
    // catapulta sob o toque (própria: painel; inimiga: atacar com as tropas)
    if (!b && this.siege.tap(p, troops)) return true;
    // edifício (ou ruína) de outro reino: atacar com as tropas, informação ou limpar a ruína
    if (!b && g.rivals) {
      for (const k of g.rivals.kingdoms) {
        const rb = k.sys.pick(ray.ray);
        if (rb) {
          this.siege.rivalBuilding(rb, k.sys, troops);
          return true;
        }
      }
    }
    // com soldados selecionados, toque no chão = ordem de movimento
    if (troops.length && p && !b) {
      this.recruit.orderMove(troops, p);
      this.army.marker(p);
      return true;
    }
    if (b) {
      this.openBuilding(b);
      return true;
    }
    if (!p) {
      this.clearSel();
      return true;
    }
    // trabalhador selecionado + toque no chão: mover
    if (this.sel?.kind === 'unit' && this.sel.u.kind === 'worker') {
      const w = this.sel.u as Worker;
      const fld = g.farm.fieldAt(p.x, p.z);
      if (fld && !fld.foreign && w.makeFarmerFor && !w.staff && fld.workers.size < fld.maxWorkers) {
        w.setRole(w.makeFarmerFor(fld));
        this.clearSel();
        return true;
      }
    }
    // depósito?
    for (const d of g.deposits.deposits) {
      if (d.center.distanceTo(p) < (d.kind === 'clay' ? 6 : 4.5) && !d.depleted) {
        if (d.hidden && d.kind !== 'aeralite') continue; // jazida ainda não descoberta (enxofre antes de Branor)
        if (d.hidden) {
          this.toasts.say('Aeralita · uma alcateia ocupa a região', 'wolf');
          return true;
        }
        this.select({ kind: 'deposit', d });
        const anchor = d.center.clone().setY(d.center.y + 2);
        const n = d.slots.filter((s) => s.occupant !== null).length;
        const miners = this.workers().filter((w) => w.mine === d);
        const acts: { icon: IconName; label: string; fn: () => void; badge?: string }[] = [{ icon: d.kind === 'clay' ? 'clay' : 'pick', label: 'Designar trabalhador', fn: () => this.designateDeposit(d), badge: n ? String(n) : '' }];
        if (miners.length)
          acts.push({ icon: 'back', label: 'Recolher trabalhador', badge: String(miners.length), fn: () => {
            // o mais próximo da saída: entrega o que carrega e volta ao Salão Real (ou ao Porto)
            const w = miners.sort((a, b) => b.load - a.load)[0];
            w.recall();
            this.toasts.say(`${w.name} deixa a mina e volta ao ${this.buildings.hall?.done ? 'Salão Real' : 'Porto'}`, 'worker');
            this.bubble.hide();
            this.selRing.visible = false;
            this.sel = null;
          } });
        this.bubble.show(() => this.screen(anchor), acts, d.kind === 'clay' ? 'Argila' : d.kind === 'gold' ? 'Mina de ouro' : d.kind === 'aeralite' ? 'Mina de Aeralita' : d.kind === 'sulfur' ? 'Jazida de enxofre' : 'Mina de ferro');
        this.ring(d.center, 4);
        return true;
      }
    }
    // árvore?
    let bestT: TreeRef | null = null;
    let bd = 3;
    for (const t of g.vegetation.trees.values()) {
      if (t.height < 5 || g.work.fallen.has(t.resourceId)) continue;
      const tp = new THREE.Vector3().setFromMatrixPosition(t.matrix);
      const d = Math.hypot(tp.x - p.x, tp.z - p.z);
      if (d < bd) {
        bd = d;
        bestT = t;
      }
    }
    if (bestT) {
      const tp = new THREE.Vector3().setFromMatrixPosition(bestT.matrix);
      const anchor = tp.clone().setY(tp.y + Math.min(bestT.height * 0.6, 8));
      this.select({ kind: 'tree', t: bestT });
      this.ring(tp, 1.6);
      const tt = bestT;
      this.bubble.show(() => this.screen(anchor), [{ icon: 'axe', label: 'Cortar madeira', fn: () => this.designateWood(tt) }]);
      return true;
    }
    // lavoura?
    const f = g.farm.fieldAt(p.x, p.z);
    if (f && !f.foreign) {
      this.openField(f);
      return true;
    }
    // rebanho?
    for (const h of g.herds) {
      const near = h.sheep.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 3.5);
      if (near || Math.hypot(h.pasture.x - p.x, h.pasture.z - p.z) < Math.min(14, h.radius * 0.6)) {
        this.openHerd(h);
        return true;
      }
    }
    this.clearSel();
    return true;
  }

  private screen(p: THREE.Vector3) {
    const v = p.clone().project(this.g.rts.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }
  private ring(p: THREE.Vector3, r: number) {
    this.selRing.visible = true;
    this.selRing.position.set(p.x, this.g.world.heightAt(p.x, p.z) + 0.15, p.z);
    this.selRing.scale.setScalar(r);
  }
  private select(s: Sel) {
    this.sheet.close();
    this.panel.close();
    this.g.units.select(null);
    this.sel = s;
  }
  clearSel() {
    this.sel = null;
    this.army.hideBar();
    this.bubble.hide();
    this.sheet.close();
    this.panel.close();
    this.selRing.visible = false;
    this.g.units.select(null);
  }

  /** Unidade tocada: trabalhador (Construir / Recolher) ou soldado (ordens). */
  selectUnit(u: Unit) {
    this.select({ kind: 'unit', u });
    this.g.units.select(u);
    this.selRing.visible = false;
    const anchor = () => this.screen(u.pos.clone().setY(u.pos.y + 2.3));
    if (u.faction !== 'kingdom') {
      const who = u.faction === 'barbarians' ? (u.name === 'Tharok' ? 'Tharok, Senhor da Tempestade' : `${u.name} · tribo de Tharok`) : u.name;
      return this.bubble.show(anchor, [], `${who} · ${(u as Soldier).stateLabel}`);
    }
    if (u.kind === 'worker') {
      const w = u as Worker;
      if (w.staff) return this.bubble.show(anchor, [{ icon: 'anchor', label: 'Estivador', fn: () => this.openBuilding(this.buildings.port) }], w.name);
      if (w.reserved) return this.bubble.show(anchor, [], `${w.name} · ${w.carrier ? 'a bordo' : 'em recrutamento'}`);
      const explore = { icon: 'map' as IconName, label: 'Explorar', fn: () => this.beginExplore(w) };
      // embarcar: com o trabalhador selecionado, o próximo toque num barco o leva a bordo
      const embark = { icon: 'embark' as IconName, label: 'Embarcar', fn: () => this.toasts.say(`Toque num barco para ${w.name} embarcar`, 'embark') };
      if (w.busy || w.state !== 'IDLE') {
        this.bubble.show(anchor, [{ icon: 'back', label: 'Recolher', fn: () => {
          w.recall();
          this.toasts.say(`${w.name} voltará ao armazém`, 'worker');
          this.clearSel();
        } }, explore, embark], `${w.name} · ${w.stateLabel}`);
      } else {
        this.bubble.show(anchor, [{ icon: 'hammer', label: 'Construir', fn: () => this.openBuildMenu(w) }, explore, embark], `${w.name} · disponível`);
      }
    } else this.recruit.showUnitBubble(u as Soldier, anchor);
  }

  // ================================================================== exploração
  /** trabalhador escolhido para explorar: o próximo toque no mapa marca o destino */
  private exploring: Worker | null = null;
  beginExplore(w: Worker) {
    this.clearSel();
    this.exploring = w;
    document.body.classList.add('exploring');
    this.toasts.say(`Toque no mapa: para onde ${w.name} deve explorar`, 'map');
  }
  /** deixa a função atual (a carga volta ao armazém), anda até o ponto e depois volta sozinho */
  sendExplorer(w: Worker, p: THREE.Vector3) {
    const role = new ExploreRole(w, p);
    w.setRole(role);
    if (!role.start()) {
      w.setRole(null);
      w.goHome();
      return this.toasts.say('Sem caminho por terra até lá', 'map');
    }
    this.army.marker(p);
    this.toasts.say(`${w.name} parte em exploração`, 'map');
  }

  // ================================================================== construção
  /** pequeno menu de edifícios a partir de um trabalhador disponível */
  openBuildMenu(w: Worker | null) {
    this.bubble.hide();
    this.sheet.open('build', 'Construir', '', [{ id: 'b', label: 'Edifícios', icon: 'hammer', render: (body) => this.renderBuildList(body, w) }]);
  }

  buildingThumb(id: BuildingId) {
    const key = 'b:' + id;
    if (this.thumbs.has(key)) return this.thumbs.get(key);
    let obj: THREE.Object3D;
    if (id === 'hall') obj = (this.buildings.hall?.castle?.group ?? null)?.clone() ?? this.hallThumbObj();
    else if (KIT_BUILDINGS[id]) obj = Building.rpKit!.mesh(KIT_BUILDINGS[id]!, 0);
    else {
      const kit = buildingKit(id, this.g.kingdomColor, { pierLen: 10 });
      obj = kit.build(makeBuildingMaterials({ ...this.g.tex.castle, bark: [this.g.tex.barkAlbedo, this.g.tex.barkNormal] }, { value: 999 }, 0), false);
    }
    return this.thumbs.render(key, obj, { yaw: id === 'port' ? 2.2 : 0.55, pitch: 0.45, fill: 0.95 });
  }
  private hallThumbObj() {
    // castelo provisório só para a miniatura
    const tmp = new Building('hall', new THREE.Vector3(), 0, { ...this.g.tex.castle, bark: [this.g.tex.barkAlbedo, this.g.tex.barkNormal] }, this.g.kingdomColor);
    tmp.setProgress(1);
    return tmp.group;
  }

  private renderBuildList(body: HTMLElement, w: Worker | null) {
    const grid = el('div', 'grid');
    // campanha: edifícios da fronteira (margem norte); a oficina de cerco só depois da pesquisa
    const extra: BuildingId[] = this.g.campaign?.active ? this.g.campaign.northBuild() : [];
    // armazém de carroças: em qualquer lugar junto a uma estrada (jogo livre e campanha)
    if (!extra.includes('rp_warehouse')) extra.unshift('rp_warehouse');
    for (const id of [...BUILD_ORDER, ...extra]) {
      const s = BUILDINGS[id];
      if (!s.buildable && !extra.includes(id)) continue;
      const exists = s.unique && this.buildings.get(id);
      const ruin = s.unique && this.buildings.ruinOf(id);
      const needHall = id !== 'hall' && id !== 'house' && id !== 'rp_warehouse' && !this.buildings.hall;
      const afford = this.economy.canAfford(s.cost);
      const sub = `${costHtml(s.cost, this.economy)}<span class="cost">${icon('clock')}${s.time}s</span>`;
      const label = exists ? 'Construído' : ruin ? 'Reconstruir' : 'Construir';
      grid.appendChild(card(this.buildingThumb(id), s.name, sub, {
        label,
        disabled: !!exists || !afford || needHall,
        fn: () => (ruin ? this.rebuild(ruin, w) : this.beginPlacement(id, w)),
      }, needHall ? '<div class="csub" style="opacity:.7">requer Salão Real</div>' : ''));
    }
    // muralha: traçada em lanços de 6 m, com portão
    {
      const ws = BUILDINGS.wall;
      const needHall = !this.buildings.hall;
      const sub = `${costHtml(ws.cost, this.economy)}<span class="cost">/${WALL_STEP} m</span>`;
      grid.appendChild(card(this.buildingThumb('gate'), 'Muralha', sub, { label: 'Traçar', disabled: needHall || !this.economy.canAfford(ws.cost), fn: () => this.beginWall() }, needHall ? '<div class="csub" style="opacity:.7">requer Salão Real</div>' : '<div class="csub" style="opacity:.75">toque no início e no fim · setas: portão</div>'));
    }
    body.appendChild(grid);
  }

  beginWall() {
    this.sheet.close();
    this.bubble.hide();
    this.mode = { kind: 'wall', ok: false };
    this.walls.begin();
    this.placeBar.show(true);
    this.walls.info();
  }

  beginPlacement(id: BuildingId, builder: Worker | null) {
    this.sheet.close();
    this.bubble.hide();
    const t = this.g.rts.target;
    this.mode = { kind: 'build', id, builder, x: t.x, z: t.z, yaw: this.g.rts.yaw, y: 0, ok: false, placed: false };
    this.placeBar.show(true);
    this.modeTap(new THREE.Vector3(t.x, 0, t.z));
  }

  private modeTap(p: THREE.Vector3) {
    const m = this.mode!;
    if (m.kind === 'expand' || m.kind === 'pasture') return;
    if (m.kind === 'wall') {
      this.walls.tap(p);
      m.ok = this.walls.ok;
      return;
    }
    if (m.kind === 'herd') {
      m.x = p.x;
      m.z = p.z;
      m.placed = true;
      this.updateHerdPreview();
      return;
    }
    if (m.kind === 'build') {
      m.x = p.x;
      m.z = p.z;
      m.placed = true;
      this.updateBuildGhost();
    } else {
      m.x = p.x;
      m.z = p.z;
      m.placed = true;
      const f = this.g.farm.showPreview(m.crop, p.x, p.z);
      this.fert.show(m.crop, p.x, p.z);
      let fsum = 0, n = 0;
      for (const pl of f.plants) {
        fsum += fertility(this.g.world, m.crop, pl.x, pl.z);
        n++;
      }
      const fert = n ? fsum / n : fertility(this.g.world, m.crop, p.x, p.z);
      m.ok = f.valid && this.economy.canAfford(CROP_COST[m.crop]);
      this.placeBar.setInfo(`${icon(m.crop)} <b>${Math.round(fert * 100)}%</b> ${f.valid ? '' : `<span class="bad">${f.reasons[0] ?? ''}</span>`}`, m.ok);
    }
  }
  private updateBuildGhost() {
    const m = this.mode;
    if (!m || m.kind !== 'build') return;
    // campanha: obra na margem norte é alcançada a partir do ponto de reunião dos colonos
    const camp = this.g.campaign?.active ? this.g.campaign : null;
    const north = camp && m.z < -118;
    const access = north ? camp.fleet.rally(new THREE.Vector3(m.x, 0, m.z)) : this.store.gate;
    const c = this.buildings.check(m.id, m.x, m.z, m.yaw, { access });
    const afford = this.economy.canAfford(BUILDINGS[m.id].cost);
    // campanha: fora da margem inicial só perto de um posto seguro (nunca em zona hostil)
    const roadOnly = m.id === 'rp_warehouse' && !north;
    const zone = roadOnly
      ? this.g.campaign.logistics.nearRoad(m.x, m.z) ? null : 'precisa ficar junto a uma estrada'
      : this.g.campaign?.active ? (KIT_BUILDINGS[m.id] && !north ? 'só na margem norte' : this.g.campaign.frontier.buildOk(m.x, m.z)) : null;
    if (zone) {
      c.ok = false;
      c.reasons.unshift(zone);
    }
    m.ok = c.ok && afford;
    m.y = c.y;
    this.buildings.showGhost(m.id, m.x, m.z, m.yaw, m.ok, c.y);
    const why = !afford ? 'recursos insuficientes' : c.reasons.join(', ');
    this.placeBar.setInfo(`<b>${BUILDINGS[m.id].name}</b> ${m.ok ? '' : `<span class="bad">${why}</span>`}`, m.ok);
  }
  private rotateMode(d: 1 | -1) {
    const m = this.mode;
    if (m?.kind === 'wall') {
      this.walls.shiftGate(d);
      m.ok = this.walls.ok;
      return;
    }
    if (m?.kind !== 'build') return;
    m.yaw += d * (Math.PI / 12);
    this.updateBuildGhost();
  }
  cancelMode() {
    const m = this.mode;
    this.mode = null;
    this.placeBar.hide();
    this.buildings.hideGhost();
    if (m?.kind === 'wall') this.walls.cancel();
    this.g.farm.hidePreview();
    this.fert.hide();
    if (this.pastureMesh) this.pastureMesh.visible = false;
    // volta ao menu do objeto
    if (m?.kind === 'expand') this.openField(m.f);
    if (m?.kind === 'pasture') this.openHerd(m.h);
  }
  private confirmMode() {
    const m = this.mode;
    if (m?.kind === 'wall') {
      if (!this.walls.ok) return this.toasts.say('Recursos insuficientes', 'coins');
      if (this.walls.confirm()) {
        this.mode = null;
        this.placeBar.hide();
        this.refreshTop();
      }
      return;
    }
    if (!m || !m.ok) return;
    if (m.kind === 'expand') {
      const cost = BALANCE.farm.levels[m.f.level + 1].cost as Cost;
      if (!this.economy.spend(cost)) return this.toasts.say('Recursos insuficientes', 'coins');
      if (!this.g.farm.expandField(m.f, m.n)) {
        this.economy.refund(cost);
        return;
      }
      this.toasts.say(`${m.f.crop.name}: lavoura ampliada (nível ${m.f.level + 1})`, 'expand');
      this.cancelMode();
      return;
    }
    if (m.kind === 'herd') {
      const F = BALANCE.sheep.found;
      const cost = this.herdCost();
      if (!this.economy.spend(cost)) return this.toasts.say('Recursos insuficientes', 'coins');
      // pastagem criada vazia; as ovelhas chegam caminhando pela trilha da serra
      const h = this.g.addHerd(new THREE.Vector3(m.x, 0, m.z), 0);
      h.mods = { breed: this.kingdom.breedMul, graze: this.kingdom.grazeMul, health: this.kingdom.healthBonus, wool: this.kingdom.woolMul, animal: this.kingdom.animalMul };
      h.arrive(F.count);
      this.mode = null;
      this.placeBar.hide();
      if (this.pastureMesh) this.pastureMesh.visible = false;
      this.toasts.say(`Rebanho formado: ${F.count} ovelhas a caminho`, 'herd');
      this.openHerd(h);
      return;
    }
    if (m.kind === 'pasture') {
      const cost = BALANCE.sheep.levels[m.h.level + 1].cost as Cost;
      if (!this.economy.spend(cost)) return this.toasts.say('Recursos insuficientes', 'coins');
      m.h.setLevel(m.h.level + 1);
      this.toasts.say(`Pastagem ampliada (nível ${m.h.level + 1})`, 'pasture');
      this.cancelMode();
      return;
    }
    if (m.kind === 'build') {
      const spec = BUILDINGS[m.id];
      const builder = m.builder && m.builder.available ? m.builder : this.takeAvailable(new THREE.Vector3(m.x, 0, m.z));
      if (!builder) return;
      // reserva dos recursos no momento da confirmação
      if (!this.economy.spend(spec.cost)) return this.toasts.say('Recursos insuficientes', 'coins');
      const b = this.buildings.place(m.id, m.x, m.z, m.yaw, m.y);
      b.paid = { ...spec.cost };
      this.assignBuilder(builder, b);
      this.toasts.say(`Obra iniciada: ${spec.name}`, 'hammer');
    } else {
      if (!this.economy.spend(CROP_COST[m.crop])) return;
      const f = this.g.farm.createField(m.crop, m.x, m.z);
      if (!f) {
        this.economy.refund(CROP_COST[m.crop]);
        return;
      }
      this.toasts.say(`Lavoura de ${f.crop.name.toLowerCase()} · ${Math.round(f.fertility * 100)}%`, f.crop.id);
      // um trabalhador disponível começa a cultivar
      const w = this.available()[0];
      if (w?.makeFarmerFor) w.setRole(w.makeFarmerFor(f));
    }
    this.cancelMode();
    this.refreshTop();
  }

  assignBuilder(w: Worker, b: Building) {
    // campanha: obra na margem norte busca o material no armazém da fronteira (ou nas provisões do desembarque)
    const store = (this.g.campaign?.active && b.pos.z < -118 ? this.g.campaign.logistics.builderStore(b.pos) : null) ?? this.store;
    w.setRole(new BuilderRole(w, b, this.buildings, store, this.g.fx, this.g.nav, (bb) => {
      this.onBuilt(bb);
      // muralha: o construtor segue para o próximo lanço sem construtor
      if (bb.spec.id === 'wall' || bb.spec.id === 'gate') this.later(0.3, () => this.walls.next(bb, w));
    }));
  }
  private rebuild(b: Building, w: Worker | null) {
    const builder = w && w.available ? w : this.takeAvailable(b.pos);
    if (!builder) return;
    if (!this.economy.spend(b.spec.cost)) return;
    b.restartConstruction();
    this.assignBuilder(builder, b);
    this.sheet.close();
  }

  /**
   * Põe um edifício no ponto válido mais próximo do planejado (busca em espiral). `built`: já
   * pronto (aldeia inicial do modo Guerreiro); senão, obra paga à espera de construtores.
   */
  foundAt(id: BuildingId, x0: number, z0: number, yaw: number, built: boolean, maxR = 90): Building | null {
    for (let r = 0; r <= maxR; r += 3)
      for (let a = 0; a < (r ? 12 : 1); a++) {
        const x = x0 + Math.cos((a / 12) * Math.PI * 2) * r, z = z0 + Math.sin((a / 12) * Math.PI * 2) * r;
        const c = this.buildings.check(id, x, z, yaw, { access: this.store.gate });
        if (!c.ok) continue;
        const b = this.buildings.place(id, x, z, yaw, c.y);
        if (built) {
          b.delivered = b.spec.trips;
          b.prep = 1;
          this.buildings.flatten(b, 1);
          b.complete();
          this.onBuilt(b);
        } else b.paid = { ...b.spec.cost };
        return b;
      }
    return null;
  }

  onBuilt(b: Building) {
    // cais e armazéns da logística têm aviso próprio (mais explicativo)
    const lg = this.g.campaign?.logistics;
    if (b.spec.id !== 'rp_warehouse' && b !== lg?.port && b.spec.id !== 'wall' && b.spec.id !== 'gate')
      this.toasts.say(`${b.spec.name} ${/^(Casa|Base|Igreja|Oficina|Taverna|Universidade)/.test(b.spec.name) ? 'concluída' : 'concluído'}`, b.spec.id === 'house' ? 'house' : 'crown');
    lg?.onBuilt(b);
    if (b.spec.id === 'blacksmith') {
      // o ferreiro: um morador passa a trabalhar na forja (martelando metal, faíscas e fogo)
      const w = this.available()[0];
      if (w) {
        w.setRole(new SmithRole(w, b, this.g.fx));
        w.staff = true;
      }
    }
    if (b.spec.id === 'hall' && b.castle) {
      // o Salão Real passa a ser o armazém e o ponto de reunião; o estoque do porto (interno) muda-se para lá
      this.store.current = b.castle;
      // a reserva de exportação acumulada no Porto já está lá: passa ao armazém do Porto
      this.economy.releaseToPort();
      this.economy.storeIsPort = false;
      for (const w of this.available()) w.goHome();
    }
    this.refreshTop();
  }

  // ================================================================== edifícios: menus
  private warehouseBubble(b: Building, st: FrontierStore) {
    const lg = this.g.campaign.logistics;
    this.sheet.close();
    const anchor = b.pos.clone().setY(b.pos.y + b.spec.h + 1);
    const carts = lg.cartsOf(st).filter((c) => !c.retire);
    const acts: { icon: IconName; label: string; fn: () => void; badge?: string }[] = [{ icon: 'cart', label: 'Designar trabalhador', badge: carts.length ? String(carts.length) : '', fn: () => {
      lg.designate(st);
      this.warehouseBubble(b, st);
    } }];
    if (carts.length)
      acts.push({ icon: 'back', label: 'Recolher trabalhador', badge: String(carts.length), fn: () => {
        lg.recallCart(st);
        this.warehouseBubble(b, st);
      } });
    const stock = Math.floor(st.total);
    this.bubble.show(() => this.screen(anchor), acts, `Armazém · ${carts.length}/${LOGISTICS.maxCarts} carroças${stock ? ` · ${stock} em estoque` : ''}`);
  }

  openBuilding(b: Building) {
    // tropas que estavam selecionadas ao tocar no edifício (Ferreiro/Quartel atendem a seleção)
    if (this.sel?.kind !== 'building') this.buildingArmy = this.army.current();
    this.bubble.hide();
    this.g.units.select(null);
    this.sel = { kind: 'building', b };
    this.ring(b.pos, Math.hypot(b.spec.w, b.spec.d) / 2 + 0.5);
    const img = this.buildingThumb(b.spec.id);
    if (b.state === 'building') {
      return this.sheet.open('b' + b.id, b.spec.name, img, [{ id: 'obra', label: 'Obra', icon: 'hammer', render: (body) => this.renderSite(body, b) }]);
    }
    if (b.state === 'ruin') {
      // Reinos Rivais: entulho de verdade (limpa-se antes de reerguer ou construir outra coisa no lugar)
      if (this.g.rivals && b.rubble > 0) {
        this.sheet.close();
        return this.siege.openRuin(b, this.buildings);
      }
      return this.sheet.open('b' + b.id, `${b.spec.name} (ruína)`, img, [{ id: 'r', label: 'Ruína', icon: 'hammer', render: (body) => {
        body.appendChild(card(img, b.spec.name, costHtml(b.spec.cost, this.economy), { label: 'Reconstruir', disabled: !this.economy.canAfford(b.spec.cost), fn: () => this.rebuild(b, null) }));
      } }]);
    }
    // armazém do reino: funciona sozinho, sem menu — só Designar / Recolher trabalhador (cada um, uma carroça)
    const lgs = b.spec.id === 'rp_warehouse' && b.pos.z >= -118 ? this.g.campaign.logistics.storeOf(b) : null;
    if (lgs) return this.warehouseBubble(b, lgs);
    const tabs: Tab[] = [];
    switch (b.spec.id) {
      case 'hall':
        tabs.push(
          { id: 'home', label: 'Início', icon: 'crown', render: (body) => this.renderHallHome(body) },
          { id: 'bld', label: 'Edifícios', icon: 'hammer', render: (body) => this.renderBuildList(body, null) },
          { id: 'crops', label: 'Cultivos', icon: 'barley', render: (body) => this.renderCrops(body) },
          { id: 'council', label: 'Conselho', icon: 'advisor', render: (body) => this.g.storm.advisors.renderHistory(body) },
        );
        break;
      case 'port':
        tabs.push(
          { id: 'trade', label: 'Comércio', icon: 'coins', render: (body) => this.renderPort(body) },
          { id: 'ships', label: 'Embarcações', icon: 'ship', render: (body) => this.recruit.renderShipyard(body) },
        );
        if (!this.buildings.hall) {
          // antes do Salão Real, o Porto concentra a administração provisória
          tabs.push({ id: 'bld', label: 'Edifícios', icon: 'hammer', render: (body) => this.renderBuildList(body, null) });
          tabs.push({ id: 'crops', label: 'Cultivos', icon: 'barley', render: (body) => this.renderCrops(body) });
        }
        break;
      case 'house':
        tabs.push({ id: 'h', label: 'Casa', icon: 'house', render: (body) => {
          const k = this.kingdom, free = Math.max(0, k.capacity - k.population);
          const st = (ic: string, v: string, lab: string) => `<div class="st">${ic}<div>${v}<small>${lab}</small></div></div>`;
          body.appendChild(el('div', 'stats5',
            st(icon('people'), `+${BALANCE.kingdom.houseCapacity}`, 'moradores por casa') +
            st(icon('house'), `${this.buildings.count('house')}`, 'casas no reino') +
            st(icon('people'), `${k.population}/${k.capacity}`, 'população') +
            st(icon(free > 0 ? 'check' : 'close'), `${free}`, 'vagas livres'),
          ));
          body.appendChild(el('div', 'desc', free > 0
            ? 'Famílias de artesãos e lavradores vivem aqui. Com vagas livres e o povo satisfeito, imigrantes chegam pelo Porto.'
            : 'Todas as casas estão ocupadas: construa mais casas para receber novos moradores.'));
        } });
        break;
      case 'church':
      case 'tavern':
        tabs.push({ id: 'h', label: b.spec.name, icon: b.spec.id === 'church' ? 'crown' : 'food', render: (body) => {
          const bonus = SATISFACTION_BONUS[b.spec.id] ?? 0;
          body.appendChild(el('div', 'stats5', `<div class="st">${icon('up')}<div>+${bonus}<small>satisfação dada</small></div></div><div class="st">${ICON.mood(this.kingdom.satisfaction)}<div>${Math.round(this.kingdom.satisfaction)}%<small>satisfação do reino</small></div></div><div class="st">${icon('people')}<div>${this.kingdom.population}<small>moradores atendidos</small></div></div>`));
          body.appendChild(el('div', 'desc', b.spec.id === 'church' ? 'Missas, festas de padroeiro e consolo nas horas difíceis: o povo se sente amparado e mais disposto a permanecer no reino.' : 'Cerveja de cevada, música e conversa depois do trabalho: a taverna anima a aldeia e atrai novos moradores.'));
        } });
        break;
      case 'market':
        tabs.push({ id: 'm', label: 'Mercado', icon: 'market', render: (body) => this.renderMarket(body) });
        break;
      case 'university':
        tabs.push({ id: 'u', label: 'Pesquisas', icon: 'books', render: (body) => this.renderStudies(body, 'research') });
        break;
      case 'blacksmith':
        tabs.push({ id: 'f', label: 'Melhorias', icon: 'anvil', render: (body) => this.renderStudies(body, 'upgrade') });
        break;
      case 'barracks':
        tabs.push({ id: 'r', label: 'Infantaria', icon: 'sword', render: (body) => this.recruit.renderRecruit(body, 'barracks') });
        break;
      case 'stable':
        tabs.push({ id: 'r', label: 'Cavalaria', icon: 'horse', render: (body) => this.recruit.renderRecruit(body, 'stable') });
        break;
      case 'workshop':
        tabs.push({ id: 'c', label: 'Catapultas', icon: 'catapult', render: (body) => this.siege.renderWorkshop(body, b) });
        break;
      case 'tower':
      case 'fort':
        tabs.push({ id: 'd', label: 'Defesa', icon: 'tower', render: (body) => this.renderDefense(body, b) });
        break;
    }
    // campanha: armazém da fronteira, cais da fronteira, base e forte
    const camp = this.g.campaign?.active ? this.g.campaign.buildingTabs(b) : null;
    if (camp) {
      this.sheet.open('b' + b.id, camp.title, img, camp.tabs);
      return;
    }
    this.sheet.open('b' + b.id, b.spec.name, img, tabs);
  }

  /** Torre e Forte: resistência, alcance das flechas e território que sustentam */
  private renderDefense(body: HTMLElement, b: Building) {
    const d = DEFENSE[b.spec.id as keyof typeof DEFENSE];
    const chips = el('div', 'mpchips');
    chips.innerHTML =
      chip(icon('health'), `${Math.round((b.hp / b.maxHp) * 100)}%`, 'Resistência', b.hp / b.maxHp) +
      (d ? chip(icon('arrow'), `${d.range} m`, 'Alcance') + chip(icon('sword'), `${d.arrows}×${d.dmg}`, 'Flechas') : '') +
      chip(icon('territory'), `${TERRITORY_R[b.spec.id] ?? 0} m`, 'Território');
    body.appendChild(chips);
    body.appendChild(el('div', 'mpnote', `${icon('tower')}Atira sozinha nos inimigos ao alcance. Catapultas e tochas a derrubam mais depressa; flechas quase não a danificam.`));
  }

  private renderSite(body: HTMLElement, b: Building) {
    const builder = b.builderId !== null ? (this.g.units.units.find((u) => u.id === b.builderId) as Worker | undefined) : undefined;
    const stage = b.delivered < b.spec.trips ? `Materiais ${b.delivered}/${b.spec.trips}` : b.prep < 1 ? 'Preparando o terreno' : b.progress < 0.15 ? 'Fundação' : b.progress < 0.8 ? 'Paredes' : 'Telhado';
    body.appendChild(el('div', '', `${bar(b.progress, `${Math.round(b.progress * 100)}% · ${stage}`)}`));
    const row = el('div', 'queue');
    if (builder) row.innerHTML = `<div class="st">${icon('worker')}<div>${builder.name}<small>${builder.stateLabel}</small></div></div>`;
    else {
      const btn = el('button', 'mini', 'Designar construtor');
      btn.onclick = () => {
        const w = this.takeAvailable(b.pos);
        if (w) this.assignBuilder(w, b);
        this.sheet.refresh();
      };
      row.appendChild(btn);
    }
    const cancel = el('button', 'mini', 'Cancelar obra');
    cancel.onclick = () => {
      if (builder) builder.goHome();
      // reembolso de metade dos recursos já entregues/consumidos
      const back: Cost = {};
      for (const [k, v] of Object.entries(b.paid)) back[k as keyof Cost] = Math.floor((v ?? 0) * (b.progress > 0 ? 0.5 : 1));
      this.economy.refund(back);
      this.buildings.cancel(b);
      this.clearSel();
    };
    row.appendChild(cancel);
    body.appendChild(row);
  }

  /** linha ícone · (nome) · − barra + · dois valores; `set` aplica o valor e devolve os textos [reino/renda, exportar/%] */
  private shareRow(ic: string, name: string, v0: number, min: number, max: number, step: number, set: (v: number) => [string, string], scale: number) {
    const row = el('div', 'sharerow' + (name ? ' named' : ''), `${ic}${name ? `<span class="nm">${name}</span>` : ''}<div class="shctl"><button class="mpbtn">${icon('minus')}</button><div class="shbar"><i></i></div><button class="mpbtn">${icon('plus')}</button></div><span class="in"></span><span class="ex"></span>`);
    const [minus, plus] = row.querySelectorAll('button');
    const fill = row.querySelector('.shbar i') as HTMLElement;
    let v = Math.round(v0);
    const show = () => {
      const [tin, tex] = set(v);
      row.querySelector('.in')!.textContent = tin;
      row.querySelector('.ex')!.textContent = tex;
      fill.style.width = `${(v / scale) * 100}%`;
      minus.disabled = v <= min;
      plus.disabled = v >= max;
    };
    const go = (d: number) => {
      v = Math.max(min, Math.min(max, Math.round((v + d) / step) * step));
      show();
    };
    minus.onclick = (ev) => (ev.stopPropagation(), go(-step));
    plus.onclick = (ev) => (ev.stopPropagation(), go(step));
    show();
    return row;
  }

  private renderHallHome(body: HTMLElement) {
    const k = this.kingdom, e = this.economy;
    const ws = this.workers().filter((w) => !w.staff);
    const st = (ic: string, v: string, lab: string) => `<div class="st">${ic}<div>${v}<small>${lab}</small></div></div>`;
    body.appendChild(el('div', 'stats5',
      st(icon('people'), `${k.population}/${k.capacity}`, 'população') +
      st(icon('worker'), `${ws.length}`, 'trabalhadores') +
      st(icon('check'), `${this.available().length}`, 'disponíveis') +
      st(icon('soldier'), `${k.soldiers}`, 'soldados') +
      st(ICON.mood(k.satisfaction), `${Math.round(k.satisfaction)}%`, 'satisfação') +
      st(icon('coins'), `${k.incomeHour.toFixed(0)}/h`, 'arrecadação') +
      st(icon('food'), `${fmt(e.food)}`, 'alimentos') +
      st(icon('coins'), `${fmt(e.coins)}`, 'caixa'),
    ));
    // diversidade alimentar (alimentos suficientes no estoque interno)
    const have = k.foodVariety;
    body.appendChild(el('div', 'foodrow', FOOD_RESOURCES.map((r) => `<span class="${have.includes(r) ? '' : 'off'}" title="${RES_NAMES[r]}">${resIcon(r)}</span>`).join('') + `<small style="opacity:.65;margin-left:auto;margin-right:6px">diversidade alimentar</small><b>+${k.diversityBonus}</b><small style="opacity:.7;margin-left:3px">${ICON.mood(70)}</small>`));
    // impostos
    // impostos e exportação: só os botões − / + mudam o valor (o controle deslizante mudava
    // sozinho no toque ao rolar o painel no celular)
    const tax = this.shareRow(icon('tax'), '', k.taxRate * 100, 0, 50, 1, (v) => {
      k.taxRate = v / 100;
      return [`${k.hourlyIncome().toFixed(0)}/h`, `${v}%`];
    }, 50);
    body.appendChild(el('div', 'sect', `${icon('tax')}Impostos`));
    body.appendChild(tax);
    // estoque + consumo interno × exportação
    body.appendChild(el('div', 'sect', `${icon('ship')}Consumo interno · Exportação`));
    body.appendChild(el('div', 'sharerow named legend', `<span></span><span></span><span></span><span class="in">reino</span><span class="ex">exportar</span>`));
    for (const r of TRADE_TYPES) {
      const row = this.shareRow(resIcon(r), RES_NAMES[r], e.exportShare[r] * 100, 0, 100, 10, (v) => {
        e.setExportShare(r, v / 100);
        return [`${100 - v}%`, `${v}%`];
      }, 100);
      row.title = `${RES_NAMES[r]} — estoque ${fmt(e.stock[r])}`;
      body.appendChild(row);
    }
    body.appendChild(el('div', 'sect', `${icon('scroll')}Estoque`));
    const t = el('table', 'table');
    t.innerHTML = RESOURCE_TYPES.map((r) => `<tr><td>${resIcon(r)}</td><td>${RES_NAMES[r]}</td><td class="num">${fmt(e.stock[r])}</td><td class="num" style="opacity:.7">${e.reserved(r) >= 1 ? '→ ' + fmt(e.reserved(r)) : ''}</td></tr>`).join('');
    body.appendChild(t);
  }

  cropThumb(c: CropId) {
    const key = 'c:' + c;
    if (this.thumbs.has(key)) return this.thumbs.get(key);
    const g = new THREE.Group();
    // material simples (o do campo esmaece com a distância e o streaming — a miniatura sairia vazia)
    const src = (this.g.farm as unknown as { mat: THREE.MeshStandardMaterial }).mat;
    const mat = new THREE.MeshStandardMaterial({ map: src.map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 });
    const geo = cropGeometry(c, 4, 7);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set((i % 3 - 1) * 0.55, 0, (Math.floor(i / 3) - 1) * 0.55);
      m.rotation.y = i * 1.7;
      g.add(m);
    }
    const soil = new THREE.Mesh(new THREE.BoxGeometry(2, 0.06, 2), new THREE.MeshStandardMaterial({ color: 0x3a2d22, roughness: 1 }));
    soil.position.y = -0.03;
    g.add(soil);
    return this.thumbs.render(key, g, { yaw: 0.5, pitch: 0.55, fill: 0.8 });
  }

  private renderCrops(body: HTMLElement) {
    const grid = el('div', 'grid');
    for (const c of CROP_IDS) {
      const n = this.g.farm.fields.filter((f) => f.crop.id === c).length;
      const grow = Math.round((CROPS[c].growTime * BALANCE.farm.growthScale) / 60);
      grid.appendChild(card(this.cropThumb(c), CROPS[c].name, `${costHtml(CROP_COST[c], this.economy)}<span class="cost" title="tempo de crescimento">${icon('clock')}${grow} min</span>${n ? `<span class="cost" title="lavouras deste cultivo">${icon('plow')}${n}</span>` : ''}${CROPS[c].needsWaterWithin ? `<span class="cost" title="precisa de água a até ${CROPS[c].needsWaterWithin} m">${icon('bucket')}</span>` : ''}`, {
        label: 'Cultivar',
        disabled: !this.economy.canAfford(CROP_COST[c]),
        fn: () => this.beginField(c),
      }));
    }
    // rebanho: o jogador escolhe o local da pastagem
    const F = BALANCE.sheep.found;
    const nh = this.g.herds.length;
    const hc = this.herdCost();
    const full = nh >= F.maxHerds;
    const art = 'data:image/svg+xml;utf8,' + encodeURIComponent(herdArt(3));
    grid.appendChild(card(art, 'Rebanho', `${full ? '<span class="cost">máximo</span>' : Object.keys(hc).length ? costHtml(hc, this.economy) : '<span class="cost ok">gratuito</span>'}<span class="cost">${icon('herd')}${F.count}</span>${nh ? `<span class="cost">${icon('pasture')}${nh}</span>` : ''}`, {
      label: 'Posicionar',
      disabled: full || !this.economy.canAfford(hc),
      fn: () => this.beginHerd(),
    }));
    body.appendChild(grid);
    body.appendChild(el('div', 'desc', 'Toque em Cultivar e escolha o terreno: lavouras pedem chão plano e livre; a fava precisa de água por perto. Toque numa lavoura ou num rebanho para ampliar, adubar ou trocar trabalhadores. O primeiro rebanho é gratuito.'));
  }

  /** custo de um rebanho novo (o primeiro é gratuito) */
  herdCost(): Cost {
    const F = BALANCE.sheep.found;
    return (F.firstFree && this.g.herds.length === 0 ? {} : F.cost) as Cost;
  }

  /** Posicionar um rebanho novo: tocar no mapa mostra a pastagem (qualidade do capim) com confirmar/cancelar. */
  beginHerd() {
    this.sheet.close();
    this.bubble.hide();
    const t = this.g.rts.target;
    this.mode = { kind: 'herd', x: t.x, z: t.z, placed: false, ok: false };
    this.placeBar.show(false);
    this.modeTap(new THREE.Vector3(t.x, 0, t.z));
  }

  private updateHerdPreview() {
    const m = this.mode;
    if (!m || m.kind !== 'herd') return;
    const S = BALANCE.sheep, F = S.found;
    const R = S.levels[0].radius;
    const g = this.g;
    // lavouras, edifícios, árvores e água ficam fora da pastagem
    const blocked = (x: number, z: number) => g.farm.fieldAt(x, z) !== null || !g.nav.isFree(x, z);
    const sv = Herd.surveyAt(g.world, blocked, m.x, m.z, R);
    const near = g.herds.find((h) => Math.hypot(h.pasture.x - m.x, h.pasture.z - m.z) < h.radius + R + F.gap);
    const cost = this.herdCost();
    const afford = this.economy.canAfford(cost);
    const inMap = g.world.isPlayable(m.x, m.z);
    const center = Herd.okAt(g.world, blocked, m.x, m.z);
    const valid = inMap && center && sv.okFrac >= 0.6 && !near;
    m.ok = valid && afford && g.herds.length < F.maxHerds;
    this.showPastureMesh(m.x, m.z, R, 0, blocked);
    this.ring(new THREE.Vector3(m.x, g.world.heightAt(m.x, m.z), m.z), R);
    const why = !inMap ? 'fora da área jogável' : near ? 'muito perto de outro rebanho' : !center || sv.okFrac < 0.6 ? 'pouco pasto (água, lavoura, rochas ou encosta)' : !afford ? 'recursos insuficientes' : '';
    this.placeBar.setInfo(`${icon('herd')} <b>${F.count}</b> · ${icon('pasture')}<b>${Math.round(Math.min(1, sv.grass / 0.8) * 100)}%</b> · ${icon('expand')}${R * 2} m ${why ? `<span class="bad">${why}</span>` : ''}`, m.ok);
  }

  beginField(c: CropId) {
    this.sheet.close();
    const t = this.g.rts.target;
    this.mode = { kind: 'field', crop: c, x: t.x, z: t.z, placed: false, ok: false };
    this.placeBar.show(false);
    this.modeTap(new THREE.Vector3(t.x, 0, t.z));
  }

  private renderPort(body: HTMLElement) {
    const e = this.economy, m = this.market, t = this.trader;
    const st = t.state === 'docked' ? 'Atracado' : t.state === 'away' ? `Em viagem · ${Math.max(0, Math.ceil(t.timer))}s` : t.state === 'departing' ? 'Partindo' : 'Chegando';
    body.appendChild(el('div', 'stats5',
      `<div class="st">${icon('ship')}<div>${st}<small>${t.ship.name}</small></div></div>` +
      `<div class="st">${icon('anchor')}<div>${fmt(t.cargoTotal)}/${BALANCE.port.shipCapacity}<small>carga</small></div></div>` +
      `<div class="st">${icon('coins')}<div>${t.lastSale}<small>última venda</small></div></div>` +
      `<div class="st">${icon('people')}<div>${t.passengers.length}<small>a bordo</small></div></div>`,
    ));
    const tr = (r: ResourceType) => {
      const k = m.trend(r);
      return k > 0 ? icon('up') : k < 0 ? icon('down') : icon('flat');
    };
    const tb = el('table', 'table');
    tb.innerHTML = `<tr class="thead"><td></td><td></td><td class="num">preço</td><td></td><td class="num">no armazém</td><td class="num">embarcado</td></tr>` +
      TRADE_TYPES.map((r) => `<tr title="${RES_NAMES[r]}"><td>${resIcon(r)}</td><td class="nm">${RES_NAMES[r]}</td><td class="num">${m.price[r].toFixed(2)}</td><td class="tr">${tr(r)}</td><td class="num">${fmt(e.portStock[r])}</td><td class="num">${fmt(e.shipCargo[r])}</td></tr>`).join('');
    body.appendChild(tb);
    body.appendChild(el('div', 'desc', 'O estivador embarca o que chega ao armazém do Porto; a venda é paga quando o navio zarpa, ao preço do dia. Ajuste no Salão Real quanto de cada recurso vai para exportação.'));
  }

  private renderMarket(body: HTMLElement) {
    const e = this.economy, m = this.market;
    body.appendChild(el('div', 'stats5',
      `<div class="st">${icon('coins')}<div>${fmt(e.coins)}<small>caixa</small></div></div>` +
      `<div class="st">${icon('market')}<div>${Math.round((m.buyPrice(TRADE_TYPES[0]) / Math.max(0.01, m.price[TRADE_TYPES[0]]) - 1) * 100)}%<small>ágio na compra</small></div></div>`));
    const tb = el('table', 'table');
    tb.innerHTML = `<tr class="thead"><td></td><td class="num">estoque</td><td class="num">preço</td><td></td><td class="num">negociar 10</td></tr>`;
    for (const r of TRADE_TYPES) {
      const tr = el('tr');
      const k = m.trend(r);
      tr.title = RES_NAMES[r];
      tr.innerHTML = `<td>${resIcon(r)}</td><td class="num">${fmt(e.stock[r])}</td><td class="num">${m.price[r].toFixed(2)}</td><td class="tr">${k > 0 ? icon('up') : k < 0 ? icon('down') : icon('flat')}</td>`;
      const td = el('td');
      td.className = 'num';
      const sell = el('button', 'mini', `Vender · +${Math.floor(10 * m.price[r])}`);
      sell.disabled = e.stock[r] < 10;
      sell.onclick = () => {
        e.stock[r] -= 10;
        e.coins += 10 * m.price[r];
        m.sold(r, 10);
        e.changed();
        this.sheet.refresh();
      };
      const buy = el('button', 'mini', `Comprar · −${Math.ceil(10 * m.buyPrice(r))}`);
      buy.disabled = e.coins < 10 * m.buyPrice(r);
      buy.onclick = () => {
        const c = 10 * m.buyPrice(r);
        if (e.coins < c) return;
        e.coins -= c;
        e.stock[r] += 10;
        m.bought(r, 10);
        e.changed();
        this.sheet.refresh();
      };
      td.append(sell, ' ', buy);
      tr.appendChild(td);
      tb.appendChild(tr);
    }
    body.appendChild(tb);
    body.appendChild(el('div', 'desc', 'Venda imediata do estoque interno ao preço do dia; a compra custa um pouco mais. Para exportar em grande volume, use o Porto.'));
  }

  private renderStudies(body: HTMLElement, kind: 'research' | 'upgrade') {
    const k = this.kingdom;
    const list = kind === 'research' ? RESEARCH : UPGRADES;
    const cur = kind === 'research' ? k.study : k.forge;
    const wrap = el('div', 'slist');
    for (const [id, s] of Object.entries(list)) {
      const done = k.done.has(id);
      const running = cur?.id === id;
      const c = el('div', `scard${done ? ' sdone' : ''}${running ? ' srun' : ''}`, `<div class="sart">${studyArt(id)}${done ? `<div class="done">${icon('check')}</div>` : ''}</div>
        <div class="sbody"><div class="cname">${icon(s.icon)}${s.name}</div><div class="sben">${s.benefit}</div><div class="sdesc">${s.desc}</div>
        <div class="csub">${done ? '<span class="ok">Concluída</span>' : `${costHtml(s.cost, this.economy)}<span class="cost">${icon('clock')}${s.time}s</span>`}</div>
        ${running ? bar(cur!.t / cur!.total, `${Math.round((cur!.t / cur!.total) * 100)}%`) : ''}</div>`);
      if (!done && !running) {
        const b = el('button', 'cbtn', kind === 'research' ? 'Pesquisar' : 'Melhorar') as HTMLButtonElement;
        b.disabled = !!cur || !this.economy.canAfford(s.cost);
        b.onclick = (e) => {
          e.stopPropagation();
          if (k.start(kind, id)) this.toasts.say(`${s.name}: iniciado`, s.icon);
          this.sheet.refresh();
        };
        c.querySelector('.sbody')!.appendChild(b);
      }
      wrap.appendChild(c);
    }
    body.appendChild(wrap);
  }

  // ================================================================== lavoura: menu, adubação e expansão
  /** Menu compacto da lavoura: cultivo, fertilidade, produção/h, área, nível e trabalhadores. */
  openField(f: Field) {
    this.select({ kind: 'field', f });
    this.bubble.hide();
    const anchor = new THREE.Vector3(f.cx, this.g.world.heightAt(f.cx, f.cz) + 1.5, f.cz);
    this.ring(anchor, Math.hypot(f.R, f.r) * 0.95);
    const L = BALANCE.farm.levels;
    this.panel.open('f' + f.id, f.crop.name, this.cropThumb(f.crop.id), f.level, L.length, '', (body) => {
      this.panel.setSub(`${icon('clock')}${STAGE_LABEL[f.stage]}`);
      const n = f.workers.size;
      const prod = this.g.farm.productivity(f, n, FarmerBehavior.yieldMul(f));
      const prodMax = this.g.farm.productivity(f, f.maxWorkers, FarmerBehavior.yieldMul(f));
      const M = BALANCE.farm.manure;
      // fertilidade: barra verde (solo) + marrom (adubo)
      const fb = `<i class="boost" style="left:${Math.round(f.baseFertility * 100)}%;width:${Math.round((f.fertility - Math.min(1, f.baseFertility)) * 100)}%"></i>`;
      body.appendChild(el('div', 'mpgrid',
        chip(icon('fertile'), `${Math.round(f.fertility * 100)}%`, f.fertBoost > 0.004 ? `fertilidade · +${Math.round(f.fertBoost * 100)} adubo` : 'fertilidade', Math.min(1, f.baseFertility), fb) +
        chip(icon(f.crop.id), `${prod.toFixed(0)}/h`, `máx ${prodMax.toFixed(0)}/h`, prodMax ? prod / prodMax : 0) +
        chip(icon('expand'), `${fmt(f.area)} m²`, 'área cultivada') +
        chip(icon('food'), fmt(f.harvestedFood), 'colhido'),
      ));
      body.appendChild(stepper(icon('worker'), n, f.maxWorkers, () => {
        const list = this.farmersOf(f);
        const w = list.find((x) => !(x.farmer as unknown as { load: number }).load) ?? list[0];
        if (w) {
          w.recall();
          this.toasts.say(`${w.name} recolhido`, 'worker');
        }
        this.panel.refresh();
      }, () => {
        this.designateField(f);
        this.panel.refresh();
      }, this.available().length > 0));
      // ações: adubar e expandir
      const acts = el('div', 'mpacts');
      const canBoost = f.fertBoost < M.maxBoost - 0.005 && f.fertility < 0.995;
      const manureOk = this.economy.stock.manure >= M.cost;
      acts.appendChild(actBtn(icon('manure'), f.manurePending ? 'Adubando…' : 'Adubar', `<span class="${manureOk ? '' : 'lack'}">${resIcon('manure')}${M.cost}</span>`, () => this.fertilize(f), f.manurePending || !canBoost || !manureOk || !this.available().length));
      if (f.level < L.length - 1) {
        const c = L[f.level + 1].cost as Cost;
        acts.appendChild(actBtn(icon('expand'), 'Expandir', `${costHtml(c, this.economy)}`, () => this.beginExpand(f), !this.economy.canAfford(c)));
      } else acts.appendChild(actBtn(icon('expand'), 'Expandir', 'nível máximo', () => {}, true));
      body.appendChild(acts);
      if (f.manurePending || (f.fertBoost > 0.004 && !canBoost))
        body.appendChild(el('div', 'mpnote', `${icon('manure')}${f.manurePending ? 'esterco a caminho' : 'adubo no máximo'}<span class="dots">${[0, 1, 2].map((i) => `<i class="${f.fertBoost > (i + 0.5) * (M.maxBoost / 3) ? 'on' : ''}"></i>`).join('')}</span>`));
    });
  }

  /** Adubar: um trabalhador disponível busca 10 de esterco no armazém e espalha no campo. */
  fertilize(f: Field) {
    if (f.manurePending) return;
    const w = this.takeAvailable(new THREE.Vector3(f.cx, 0, f.cz));
    if (!w) return;
    w.setRole(new FertilizeRole(w, f, this.g.farm, this.store, this.economy, this.g.fx, this.g.work.group, (ff) => {
      this.toasts.say(`${ff.crop.name}: solo adubado · ${Math.round(ff.fertility * 100)}%`, 'manure');
    }));
    this.toasts.say(`${w.name}: adubar a lavoura de ${f.crop.name.toLowerCase()}`, 'manure');
    this.refreshTop();
    this.panel.refresh();
  }

  /** Expandir: pré-visualiza no mapa a faixa nova (fertilidade, obstáculos) com confirmar/cancelar. */
  beginExpand(f: Field) {
    if (f.level >= BALANCE.farm.levels.length - 1) return;
    this.panel.hide();
    const n = this.g.farm.previewExpand(f);
    const cost = BALANCE.farm.levels[f.level + 1].cost as Cost;
    const afford = this.economy.canAfford(cost);
    const ok = n.valid && afford;
    this.mode = { kind: 'expand', f, n, ok };
    this.placeBar.show(false);
    const add = Math.max(0, n.area - f.area);
    const why = !n.valid ? n.reasons[0] ?? 'área inválida' : !afford ? 'recursos insuficientes' : '';
    this.placeBar.setInfo(`${icon('expand')} <b>Nv ${f.level + 2}</b> +${fmt(add)} m² · ${icon('fertile')}<b>${Math.round(Math.min(1, n.baseFertility + f.fertBoost) * 100)}%</b> · ${icon('worker')}${BALANCE.farm.levels[f.level + 1].workers} ${why ? `<span class="bad">${why}</span>` : ''}`, ok);
  }

  // ================================================================== rebanho: menu, compra, melhoria e expansão
  /** Menu compacto do rebanho: ovelhas, nível, pasto, saúde, produção/h e pastores. */
  openHerd(h: Herd) {
    this.select({ kind: 'herd', h });
    this.bubble.hide();
    this.ring(h.pasture, h.radius);
    const S = BALANCE.sheep;
    this.panel.open('h' + h.id, 'Rebanho', herdArt(Math.min(5, Math.ceil(h.sheep.length / 6))), h.level, S.levels.length, '', (body) => {
      const r = h.rates();
      const shep = this.shepherdsOf(h);
      this.panel.setSub(`${icon('lamb')}${h.lambs} cordeiros · ${icon('expand')}${Math.round(h.radius * 2)} m`);
      body.appendChild(el('div', 'mpgrid',
        chip(icon('herd'), `${h.sheep.length}/${h.maxSheep}`, 'ovelhas', h.sheep.length / h.maxSheep) +
        chip(icon('pasture'), `${Math.round(h.quality * 100)}%`, 'pastagem', h.quality) +
        chip(icon('health'), `${Math.round(h.health * 100)}%`, 'saúde', h.health) +
        chip(icon('wool'), `${r.wool.toFixed(1)}/h`, 'lã'),
      ));
      body.appendChild(el('div', 'mpgrid c3', chip(icon('milk'), `${r.milk.toFixed(1)}`, 'leite/h') + chip(icon('manure'), `${r.manure.toFixed(1)}`, 'adubo/h') + chip(icon('scroll'), `${h.dung.reduce((a, p) => a + p.amount, 0).toFixed(0)}`, 'adubo solto')));
      body.appendChild(stepper(icon('worker'), shep.length, h.maxShepherds, () => {
        const w = shep.find((x) => !(x.role as ShepherdRole).carried) ?? shep[0];
        if (w) {
          w.recall();
          this.toasts.say(`${w.name} recolhido`, 'worker');
        }
        this.panel.refresh();
      }, () => {
        this.designateShepherd(h);
        this.panel.refresh();
      }, this.available().length > 0));
      const acts = el('div', 'mpacts');
      if (h.level < S.levels.length - 1) {
        const c = S.levels[h.level + 1].cost as Cost;
        acts.appendChild(actBtn(icon('expand'), 'Expandir', costHtml(c, this.economy), () => this.beginPasture(h), !this.economy.canAfford(c)));
      } else acts.appendChild(actBtn(icon('expand'), 'Expandir', 'máximo', () => {}, true));
      const lvl = h.improve + h.improvePending;
      if (lvl < S.improve.levels) {
        const c = S.improve.cost[lvl] as Cost;
        acts.appendChild(actBtn(icon('pasture'), h.improvePending ? 'Semeando…' : 'Melhorar', `${costHtml(c, this.economy)}<span class="dots">${Array.from({ length: S.improve.levels }, (_, i) => `<i class="${i < h.improve ? 'on' : ''}"></i>`).join('')}</span>`, () => {
          if (!this.economy.spend(c)) return;
          h.improvePending++;
          this.toasts.say(shep.length ? 'Pastagem: semeadura de trevo e capins' : 'Pastagem paga: designe um pastor para semear', 'pasture');
          this.panel.refresh();
        }, !this.economy.canAfford(c) || h.improvePending > 0));
      } else acts.appendChild(actBtn(icon('pasture'), 'Melhorar', 'máximo', () => {}, true));
      const B = S.buy;
      const room = h.maxSheep - h.sheep.length;
      const nBuy = Math.min(B.count, room);
      const price = { coins: Math.max(1, nBuy) * B.price } as Cost;
      acts.appendChild(actBtn(icon('herd'), `+${Math.max(nBuy, 0)}`, costHtml(price, this.economy), () => {
        if (nBuy <= 0 || !this.economy.spend(price)) return;
        h.arrive(nBuy);
        this.toasts.say(`${nBuy} ovelhas compradas — chegando pela trilha da serra`, 'herd');
        this.panel.refresh();
      }, nBuy <= 0 || !this.economy.canAfford(price)));
      body.appendChild(acts);
      if (h.health < 0.45) body.appendChild(el('div', 'mpnote', `${icon('health')}saúde baixa: melhore a pastagem ou reduza a lotação`));
      else if (!shep.length) body.appendChild(el('div', 'mpnote', `${icon('worker')}sem pastor: nada é recolhido`));
    });
  }

  /** Expandir a pastagem: anel do novo raio colorido pela qualidade do pasto, com confirmar/cancelar. */
  beginPasture(h: Herd) {
    if (h.level >= BALANCE.sheep.levels.length - 1) return;
    this.panel.hide();
    const S = BALANCE.sheep;
    const R = S.levels[h.level + 1].radius;
    const sv = h.survey(h.pasture.x, h.pasture.z, R);
    const cost = S.levels[h.level + 1].cost as Cost;
    const afford = this.economy.canAfford(cost);
    const valid = sv.okFrac >= 0.55;
    const ok = valid && afford;
    this.mode = { kind: 'pasture', h, ok };
    this.showPastureMesh(h.pasture.x, h.pasture.z, R, h.radius - 1, (x, z) => !h.ok(x, z));
    this.ring(h.pasture, R);
    this.placeBar.show(false);
    const why = !valid ? 'pouco pasto (água, rochas ou encosta)' : !afford ? 'recursos insuficientes' : '';
    this.placeBar.setInfo(`${icon('pasture')} <b>Nv ${h.level + 2}</b> ${icon('herd')}${S.levels[h.level + 1].sheep} · ${icon('worker')}${S.levels[h.level + 1].shepherds} · <b>${Math.round(Math.min(1, sv.grass / 0.8) * 100)}%</b> ${why ? `<span class="bad">${why}</span>` : ''}`, ok);
  }

  /** malha de pré-visualização da pastagem (disco ou anel): verde = capim bom → amarelo → vermelho = inaproveitável */
  private showPastureMesh(cx: number, cz: number, R: number, inner: number, bad: (x: number, z: number) => boolean) {
    // malha de pré-visualização: só o anel novo, verde (capim bom) → amarelo → vermelho (inaproveitável)
    const pos: number[] = [], col: number[] = [];
    const W = this.g.world;
    const step = 2;
    for (let z = -R; z <= R; z += step)
      for (let x = -R; x <= R; x += step) {
        const d = Math.hypot(x, z);
        if (d > R || d < inner) continue;
        const wx = cx + x, wz = cz + z;
        const good = !bad(wx, wz) && Herd.okAt(W, null, wx, wz);
        const g = good ? Herd.grassAt(W, wx, wz) : 0;
        const c = !good ? [0.6, 0.15, 0.1] : g > 0.6 ? [0.45, 0.8, 0.3] : g > 0.35 ? [0.85, 0.75, 0.3] : [0.85, 0.45, 0.25];
        const k = d > R - step ? 0.55 : 0.85;
        const y = (a: number, b: number) => W.heightAt(a, b) + 0.08;
        const x0 = wx - step / 2, x1 = wx + step / 2, z0 = wz - step / 2, z1 = wz + step / 2;
        pos.push(x0, y(x0, z0), z0, x0, y(x0, z1), z1, x1, y(x1, z0), z0, x1, y(x1, z0), z0, x0, y(x0, z1), z1, x1, y(x1, z1), z1);
        for (let i = 0; i < 6; i++) col.push(c[0] * k, c[1] * k, c[2] * k);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (!this.pastureMesh) {
      this.pastureMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      this.pastureMesh.renderOrder = 6;
      this.pastureMesh.frustumCulled = false;
      this.g.scene.add(this.pastureMesh);
    } else {
      this.pastureMesh.geometry.dispose();
      this.pastureMesh.geometry = geo;
    }
    this.pastureMesh.visible = true;
  }

  // ================================================================== atualização
  refreshTop() {
    const e = this.economy, k = this.kingdom;
    this.top.set('wood', fmt(e.stock.wood));
    this.top.set('iron', fmt(e.stock.iron));
    this.top.set('clay', fmt(e.stock.clay));
    this.top.set('coins', fmt(e.coins));
    this.top.set('food', fmt(e.food));
    this.top.set('pop', `${k.population}/${k.capacity}`);
    this.top.setMood(k.satisfaction);
    (this.availEl.querySelector('span') as HTMLElement).textContent = String(this.available().length);
  }

  /** pilhas visíveis seguem os estoques reais */
  private refreshPiles() {
    const e = this.economy;
    const food = (src: Record<ResourceType, number>) => FOOD_RESOURCES.reduce((a, r) => a + src[r], 0);
    const port = this.buildings.port;
    const atPort = e.storeIsPort
      ? { wood: e.stock.wood + e.portStock.wood, gold: e.stock.gold + e.portStock.gold, iron: e.stock.iron + e.portStock.iron, clay: e.stock.clay + e.portStock.clay, food: food(e.stock) + food(e.portStock), wool: e.stock.wool + e.portStock.wool, manure: e.stock.manure }
      : { wood: e.portStock.wood, gold: e.portStock.gold, iron: e.portStock.iron, clay: e.portStock.clay, food: food(e.portStock), wool: e.portStock.wool, manure: 0 };
    if (!this.region) port.refreshPiles(atPort);
    const hall = this.buildings.hall?.castle;
    if (hall) {
      hall.setPile('wood', e.stock.wood);
      hall.setPile('gold', e.stock.gold);
      hall.setPile('iron', e.stock.iron);
      hall.setPile('clay', e.stock.clay);
      hall.setPile('food', food(e.stock));
      hall.setPile('wool', e.stock.wool);
      hall.setPile('manure', e.stock.manure);
    }
  }

  update(dt: number) {
    if (this.sandbox) this.fillInfinite();
    this.siege.update(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) {
        this.timers.splice(i, 1);
        tm.fn();
      }
    }
    const k = this.kingdom;
    const ws = this.workers();
    k.workers = ws.length;
    k.soldiers = this.g.units.units.filter((u) => u.kind !== 'worker' && !u.dead && u.faction === 'kingdom').length;
    k.capacity = this.buildings.capacity();
    k.buildingBonus = this.buildings.buildings.reduce((a, b) => a + (b.done ? SATISFACTION_BONUS[b.spec.id] ?? 0 : 0), 0);
    k.update(dt);
    if (!this.region) this.trader.update(dt);
    this.buildings.update(dt, this.g.naval.fx);
    this.autoPorters(dt);
    this.recruit.update(dt);
    for (const h of this.g.herds) h.mods = { breed: k.breedMul, graze: k.grazeMul, health: k.healthBonus, wool: k.woolMul, animal: k.animalMul };
    this.uiT -= dt;
    if (this.uiT <= 0) {
      this.uiT = 0.5;
      this.refreshTop();
      this.refreshPiles();
      if (this.panel.isOpen) this.panel.refreshAuto();
      if (this.sheet.isOpen && (this.sheet.current === 'home' || this.sheet.current === 'trade' || this.sheet.current === 'obra' || this.sheet.current === 'u' || this.sheet.current === 'f' || this.sheet.current === 'r' || this.sheet.current === 'ships' || this.sheet.current === 'wind' || this.sheet.current === 'storm')) this.sheet.refreshAuto();
      if (this.sel?.kind === 'building' && this.sel.b.state === 'done' && this.sheet.current === 'obra') this.openBuilding(this.sel.b);
    }
  }
  /** acompanha a posição da bolha (câmera em movimento) */
  frame() {
    this.bubble.update();
    this.army.frame();
    if (this.sel?.kind === 'herd' && this.selRing.visible && !this.mode) this.ring(this.sel.h.pasture, this.sel.h.radius);
    if (this.sel?.kind === 'unit') {
      if (this.sel.u.dead) this.clearSel();
    }
  }
}
