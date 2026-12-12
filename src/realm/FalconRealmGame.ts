import * as THREE from 'three';
import type { Game } from '../core/Game';
import { REALM } from '../world/FalconRealm';
import { RealmDressing } from './RealmDressing';
import { RealmArchitecture } from './RealmArchitecture';
import { REALM_TIDE } from '../world/MapConfig';
import { travelTo } from '../world/Region';
import { WindKit } from '../wind/WindKit';
import { fitKitSpecs } from '../naval/KitShips';
import { SHIP_SPECS, FACTIONS, type ShipClass } from '../naval/ShipTypes';
import { RampExit, rampSupport } from '../naval/Transport';
import type { Ship } from '../naval/Ship';
import type { Unit } from '../units/Unit';
import type { Soldier, SoldierKind } from '../units/Soldier';
import { Rider, type MountedKind } from '../units/Cavalry';
import { BALANCE } from '../config/balance';
import type { ResourceType } from '../game/Economy';
import { homeSaveKey } from '../game/Save';
import { el, icon } from '../ui/KingdomUI';
import { RealmVolumes } from './RealmVolumes';
import { Tide } from './Tide';
import { LocalBoats } from './LocalBoats';
import { RealmPeople } from './RealmPeople';
import { FleetBar } from '../ui/FleetBar';
import type { RTSCamera } from '../camera/RTSCamera';

/**
 * Capítulo "Do Outro Lado do Mar": o Reino do Falcão, mapa próprio. A capitânia capturada chega pelo
 * sul com as tropas e os cavalos guardados na viagem (`captive.voyage`) e os navios de guerra com as
 * suas tripulações (`sea.voyage`), lidos do jogo salvo do reino. Esta entrega: chegada (vista do
 * convés), desembarque pela rampa no cais do porto externo, exploração em terceira pessoa (Arven) e
 * comando das tropas na câmera estratégica. Sem missões nem combate ainda.
 */
type Phase = 'sea' | 'slide' | 'unload' | 'landed';

interface Voyage {
  troops: { kind: string; name: string; v?: string }[];
  ships: { cls: string; name: string; hp: number; crew: { kind: string; name: string; v?: string }[] }[];
  stock: Partial<Record<ResourceType, number>>;
  coins: number;
}

const MOUNTED: MountedKind[] = ['lightCav', 'heavyCav', 'horseArcher'];
const FOOT: SoldierKind[] = ['swordsman', 'spearman', 'archer'];
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _inv = new THREE.Matrix4();

export class FalconRealmGame {
  volumes!: RealmVolumes;
  tide!: Tide;
  boats!: LocalBoats;
  flag: Ship | null = null;
  phase: Phase = 'landed';
  private ramp: RampExit | null = null;
  private slideT = 0;
  private from: { x: number; z: number; h: number } | null = null;
  private queue: { u: Unit; horse: boolean }[] = [];
  private queueT = 0;
  private landedN = 0;
  /** postos de cavalos ocupados na capitânia (local) */
  private horses = new Map<Unit, THREE.Vector3>();
  /** câmera da chegada (convés, à altura dos olhos) */
  private cine: THREE.PerspectiveCamera | null = null;
  private cineLook = new THREE.Vector3();
  private skipBtn: HTMLElement | null = null;
  focus: THREE.Vector3 | null = null;
  /** barco local da enseada já saiu (cena da chegada) */
  private canalGo = false;
  private bellT = -1;

  constructor(private g: Game) {}

  /** montagem do mundo (durante o carregamento): kit da capitânia, volumes, maré, barcos locais */
  async boot() {
    const g = this.g;
    const kit = await WindKit.load(g.q.anisotropy, undefined, './cc/', ['cc']);
    fitKitSpecs(kit);
    g.naval.ccKit = kit;
    this.ccKit = kit;
    this.volumes = new RealmVolumes(g.world, g.grid, g.nav, g.naval.nav);
    this.dressing = new RealmDressing(g);
    const slip = this.dressing.findSlip();
    if (slip) this.volumes.keepOut.push(slip);
    this.volumes.build();
    for (const l of this.volumes.layers) g.vegetation.layers.push(l);
    g.scene.add(this.volumes.group);
    // arquitetura de inspiração portuguesa sobre as plantas dos volumes (casario instanciado, marcos, pontes)
    const archi = new RealmArchitecture(g.world, g.grid, { ...g.tex.castle, bark: [g.tex.barkAlbedo, g.tex.barkNormal] });
    archi.build(this.volumes.boxes);
    for (const l of archi.layers) g.vegetation.layers.push(l);
    g.scene.add(archi.group);
    this.dressing.build(this.volumes.lamp);
    const v = this.voyage();
    const L = REALM.landing;
    g.kc.startRegion({ x: L.x, z: L.z, yaw: Math.PI }, v.stock, v.coins);
    this.tide = new Tide(g);
    this.tide.onTurn = (to) => {
      this.bellT = 0;
      g.kc.toasts.say(to === 'high' ? 'O sino do campanário: a maré começa a subir' : 'O sino do campanário: a maré começa a baixar', 'clock');
    };
    this.tide.setNow('low');
    this.boats = new LocalBoats(g);
    // o barco do canal só sai quando a capitânia contorna os promontórios
    this.boats.boats[0].wait = 1e9;
    // povo, guarnição e marinha do falcão (só agressivos em terra depois do desembarque; os navios resistem sempre)
    await RealmPeople.load(g, kit);
    this.people = new RealmPeople(g, this.volumes.boxes, this.dressing.slip);
    this.people.populate();
  }
  people!: RealmPeople;
  fleetBar: FleetBar | null = null;
  private ccKit: WindKit | null = null;
  dressing!: RealmDressing;

  /** expedição guardada no jogo salvo do reino (ou a de teste, sem salvamento) */
  voyage(): Voyage {
    if (FalconRealmGame.invasionTest) return this.invasionVoyage();
    let d: Record<string, unknown> | null = null;
    try {
      d = JSON.parse(localStorage.getItem(homeSaveKey()) ?? 'null');
    } catch {
      d = null;
    }
    const camp = (d?.campaign ?? {}) as { captive?: { voyage?: Voyage['troops']; provisions?: number }; sea?: { voyage?: Voyage['ships'] } };
    const troops = camp.captive?.voyage ?? [];
    const ships = camp.sea?.voyage ?? [];
    const eco = (d?.economy ?? {}) as { stock?: Record<string, number>; coins?: number };
    if (troops.length || ships.length) {
      // provisões a bordo: comida levada na capitânia; ouro do cofre de guerra
      const food = (camp.captive?.provisions ?? 2) * 40;
      return { troops, ships, stock: { potato: food * 0.5, barley: food * 0.5, wood: 60, iron: 20 }, coins: Math.round((eco.coins ?? 400) * 0.5) };
    }
    // acesso de teste: expedição padrão
    const T = (kind: string, n: number, base: string) => Array.from({ length: n }, (_, i) => ({ kind, name: `${base} ${i + 1}` }));
    return {
      troops: [...T('swordsman', 6, 'Espadachim'), ...T('spearman', 4, 'Lanceiro'), ...T('archer', 4, 'Arqueiro'), ...T('lightCav', 2, 'Cavaleiro'), ...T('heavyCav', 1, 'Lanceiro montado'), ...T('horseArcher', 1, 'Arqueiro montado')],
      ships: [
        { cls: 'caravel', name: 'Gaivota', hp: 1, crew: T('archer', 3, 'Besteiro') },
        { cls: 'nau', name: 'Esperança', hp: 1, crew: T('swordsman', 4, 'Marinheiro') },
        { cls: 'galleon', name: 'Leão do Norte', hp: 1, crew: [] },
      ],
      stock: { potato: 80, barley: 80, wood: 60, iron: 20 },
      coins: 300,
    };
  }

  /** teste da invasão (`?invasao`, menu Testar missões): exército veterano e frota de guerra completa */
  static readonly invasionTest = typeof location !== 'undefined' && new URLSearchParams(location.search).has('invasao');
  private invasionVoyage(): Voyage {
    const T = (kind: string, n: number, base: string) => Array.from({ length: n }, (_, i) => ({ kind, name: `${base} ${i + 1}` }));
    return {
      troops: [...T('swordsman', 12, 'Espadachim veterano'), ...T('spearman', 10, 'Lanceiro veterano'), ...T('archer', 8, 'Arqueiro veterano'), ...T('lightCav', 4, 'Cavaleiro'), ...T('heavyCav', 4, 'Lanceiro montado'), ...T('horseArcher', 3, 'Arqueiro montado')],
      ships: [
        { cls: 'galleon', name: 'Leão do Norte', hp: 1, crew: [...T('archer', 4, 'Besteiro do Leão'), ...T('swordsman', 6, 'Abordador do Leão')] },
        { cls: 'galleon', name: 'Coroa de Ferro', hp: 1, crew: [...T('archer', 4, 'Besteiro da Coroa'), ...T('spearman', 6, 'Lanceiro da Coroa')] },
        { cls: 'nau', name: 'Esperança', hp: 1, crew: [...T('archer', 3, 'Besteiro da Esperança'), ...T('swordsman', 5, 'Abordador da Esperança')] },
        { cls: 'nau', name: 'Santa Clara', hp: 1, crew: [...T('archer', 3, 'Besteiro da Santa Clara'), ...T('spearman', 5, 'Lanceiro da Santa Clara')] },
        { cls: 'caravel', name: 'Gaivota', hp: 1, crew: T('archer', 3, 'Besteiro da Gaivota') },
        { cls: 'caravel', name: 'Andorinha', hp: 1, crew: T('archer', 3, 'Besteiro da Andorinha') },
      ],
      stock: { potato: 200, barley: 200, wood: 150, iron: 80 },
      coins: 1000,
    };
  }
  /** exército veterano do teste: mais resistência e golpes mais fortes (armas e armaduras do arsenal) */
  private veteran(u: Unit) {
    if (!FalconRealmGame.invasionTest) return;
    u.maxHp *= 1.5;
    u.hp = u.maxHp;
    const st = (u as unknown as { stat?: { dmg: number } }).stat;
    if (st) st.dmg *= 1.3;
  }

  /** câmera estratégica inicial: a praça de desembarque, vista do sul */
  frameStart(rts: RTSCamera) {
    const L = REALM.landing;
    rts.target.set(L.x, this.g.world.heightAt(L.x, L.z), L.z + 30);
    rts.zoomGoal = rts.zoom = 0.62;
  }

  /** nomes do minimapa/mapa grande */
  labels(): [string, number, number, number?][] {
    const R = REALM;
    return [
      ['Reino do Falcão', 0, 120, 1],
      ['Porto Externo', 0, -22],
      ['Aldeia das Palafitas', R.village.x, R.village.z - 46],
      ['Estaleiros Reais', R.yard.x, R.yard.z - 40],
      ['Cidade dos Canais', 0, -150],
      ['Praça do Sino', R.square.x, R.square.z + 30],
      ['Cidadela', R.citadel.x, R.citadel.z - 10, 1],
      ['Farol', R.lighthouse.x, R.lighthouse.z + 22],
      ['Atalho de pedras', (R.causeway.a[0] + R.causeway.b[0]) / 2, R.causeway.a[1] + 14],
    ];
  }

  /** depois do carregamento: continua a região salva ou começa a chegada */
  afterInit(loaded: boolean) {
    const g = this.g;
    document.body.classList.add('regiao-falcao');
    // painel de testes só para o desenvolvimento (a maré é automática, sem botões na tela)
    if (new URLSearchParams(location.search).has('painel')) this.testPanel();
    this.fleetBar = new FleetBar(g);
    g.campaign.fleet.bar = this.fleetBar;
    if (loaded) return;
    // sem neblina: a primeira vista (do convés) mostra a baía, o casario, o estaleiro e a cidadela;
    // a ilha é explorada de fato andando por ela (como o modo Rei sem campanha)
    this.arrive();
    g.saves.save();
  }

  // ======================================================================== chegada
  private arrive() {
    const g = this.g, v = this.voyage(), A = REALM.arrival;
    const s = g.naval.spawn('cc_flagship', 'kingdom', A.x, A.z, A.h, 'Capitânia do Reino');
    this.dressFlag(s);
    g.kc.recruit.fleet.push(s);
    this.flag = s;
    s.root.updateMatrixWorld(true);
    // tropas nos postos do convés; cavalos nos postos de cavalos (o resto em terra, na praça)
    const slots = s.model.slots;
    const hslots = [...(s.model.horseSlots ?? [])];
    let si = 0;
    for (const e of v.troops) {
      const u = this.spawnUnit(e, A.x, A.z);
      if (!u) continue;
      if (u instanceof Rider) {
        const p = hslots.shift();
        if (p) {
          u.carrier = { obj: s.root, local: p.clone(), yaw: 0 };
          this.horses.set(u, p.clone());
          continue;
        }
      } else if (si < slots.length) {
        const sl = slots[si];
        u.carrier = { obj: s.root, local: sl.pos.clone(), yaw: sl.yaw };
        s.aboard.push({ unit: u, slot: si });
        si++;
        continue;
      }
      // sem posto a bordo: segue no porão e desce no cais junto com os outros
      u.carrier = { obj: s.root, local: new THREE.Vector3(0, s.model.deckY(0), 0), yaw: 0 };
      this.horses.set(u, u.carrier.local.clone());
    }
    // navios de guerra: seguem a capitânia em fila, cada um com a sua tripulação
    v.ships.forEach((e, i) => {
      if (!(e.cls in SHIP_SPECS)) return;
      // em leque ao lado e atrás da capitânia, sempre dentro da água navegável do mapa (z ≤ 576)
      const row = i >> 1;
      const q = g.naval.nav.nearestOk(A.x + (i % 2 ? 1 : -1) * (42 + row * 44), A.z + 16 + row * 16, SHIP_SPECS[e.cls as ShipClass], 40);
      const x = q?.x ?? A.x, z = q?.y ?? A.z + 30;
      const sh = g.naval.spawn(e.cls as ShipClass, 'kingdom', x, z, A.h, e.name);
      sh.hp = sh.spec.hp * Math.max(0.3, e.hp ?? 1);
      g.kc.recruit.fleet.push(sh);
      sh.root.updateMatrixWorld(true);
      e.crew.forEach((c, k) => {
        const sl = sh.model.slots[k];
        const u = this.spawnUnit(c, x, z);
        if (!u || !sl || u instanceof Rider) return;
        u.carrier = { obj: sh.root, local: sl.pos.clone(), yaw: sl.yaw };
        sh.aboard.push({ unit: u, slot: k });
      });
      // fundeio em leque na baía (longe do cais e do corredor da capitânia)
      const an = [[-48, 120], [52, 118], [-20, 150], [36, 152], [0, 176], [-64, 182]][i % 6];
      const p = g.naval.nav.nearestOk(an[0], an[1], sh.spec, 30);
      if (p) sh.goTo(p.x, p.y, undefined, 10);
    });
    // rota da capitânia: pelo corredor entre os promontórios até a frente do cais
    const b = this.berth(s);
    const ap = g.naval.nav.nearestOk(b.x - 30, b.z + 34, s.spec, 30) ?? new THREE.Vector2(b.x, b.z + 30);
    s.goTo(ap.x, ap.y, () => this.startSlide(), 8);
    this.phase = 'sea';
    this.startCine();
  }

  private spawnUnit(e: { kind: string; name: string; v?: string }, x: number, z: number): Unit | null {
    const g = this.g;
    if ((MOUNTED as string[]).includes(e.kind)) {
      const p = new THREE.Vector3(x, 0, z);
      const r = g.kc.recruit.cavalry.spawn(e.kind as MountedKind, p, p, e.name) as unknown as Unit | null;
      if (r) this.veteran(r);
      return r;
    }
    const kind = (FOOT as string[]).includes(e.kind) ? (e.kind as SoldierKind) : 'swordsman';
    const u = g.units.spawnSoldier(kind, x, z, e.name);
    u.combat = g.combat;
    u.ai = true;
    this.veteran(u);
    return u;
  }
  /** pano capturado: vela e bandeira do reino só nesta instância */
  private dressFlag(s: Ship) {
    s.factionDef = FACTIONS.kingdom;
    s.minHp = s.spec.hp * 0.3;
    const alt = (this.ccKit as unknown as { alt?: Record<string, number> })?.alt;
    if (!alt) return;
    const map: Record<number, number> = {};
    if (alt.vela_capitania !== undefined) map[alt.vela_capitania_src] = alt.vela_capitania;
    if (alt.banner !== undefined) map[alt.banner_src] = alt.banner;
    s.model.swapCloth?.(map);
  }

  /**
   * ancoradouro da capitânia no cais do porto externo: costado norte encostado na parede de pedra,
   * proa a leste, a oeste da foz do canal (onde o fundo cai logo junto ao cais)
   */
  berth(s: Ship) {
    const W = this.g.world, Q = REALM.quay, sp = s.spec;
    const x = -34;
    // primeira linha com fundo suficiente na maré baixa (o costado fica a ~0,6 m da parede)
    let z = Q.z;
    for (; z < Q.z + 40; z += 0.5) if (REALM_TIDE.low - W.heightAt(x, z) > sp.draft + 0.4 && REALM_TIDE.low - W.heightAt(x - sp.length * 0.4, z) > sp.draft + 0.4 && REALM_TIDE.low - W.heightAt(x + sp.length * 0.4, z) > sp.draft + 0.4) break;
    return { x, z: z + sp.beam / 2 + 0.4, heading: Math.PI / 2 };
  }
  private startSlide() {
    const s = this.flag;
    if (!s || this.phase !== 'sea') return;
    this.phase = 'slide';
    this.slideT = 0;
    this.from = { x: s.x, z: s.z, h: s.heading };
    s.stopNav();
  }
  private docked() {
    const g = this.g, s = this.flag!;
    const b = this.berth(s);
    s.place(b.x, b.z, b.heading);
    s.stopNav();
    s.root.updateMatrixWorld(true);
    // rampa do costado voltado para o cais
    const a = s.toWorld(_v.set(1, 0, 0), new THREE.Vector3()), c = s.toWorld(_v.set(-1, 0, 0), new THREE.Vector3());
    const side: 1 | -1 = a.z < c.z ? 1 : -1;
    const r = rampSupport(g.naval, s, side);
    if (r) this.ramp = new RampExit(s, side, r.elev, r.ext, g.naval.mats.wood, g.naval.group);
    else console.warn('Reino do Falcão: a rampa da capitânia não alcança o cais — saída pelo costado');
    this.phase = 'unload';
    this.queue = [...s.aboard.map((a) => ({ u: a.unit as Unit, horse: false })), ...[...this.horses.keys()].map((u) => ({ u, horse: true }))];
    this.queueT = 2.5;
    this.endCine();
    g.kc.toasts.say('A capitânia atracou no porto externo — as tropas descem pela rampa', 'anchor', true);
  }
  /** posto de reunião na praça de desembarque (fileiras de frente para o norte) */
  private rally(i: number) {
    const L = REALM.landing;
    const row = Math.floor(i / 8), col = (i % 8) - 3.5;
    const p = this.g.nav.nearestFree(L.x + col * 2.2, L.z - 4 - row * 2.6, 8);
    return p ?? new THREE.Vector2(L.x, L.z);
  }
  private tickUnload(dt: number) {
    const s = this.flag;
    if (!s) return;
    if (this.ramp && !this.ramp.ready) return;
    this.queueT -= dt;
    if (this.queueT > 0) return;
    const q = this.queue.shift();
    if (!q) {
      this.phase = 'landed';
      this.landed();
      return;
    }
    this.queueT = q.horse ? 2.6 : 1.4;
    const u = q.u;
    if (u.dead) return;
    const local = u.carrier?.local.clone() ?? u.pos.clone().applyMatrix4(_inv.copy(s.root.matrixWorld).invert());
    if (q.horse) this.horses.delete(u);
    else {
      const k = s.aboard.findIndex((a) => a.unit === u);
      if (k >= 0) s.aboard.splice(k, 1);
    }
    u.carrier = null;
    const n = this.landedN++;
    const go = () => {
      const p = this.rally(n);
      const so = u as Soldier;
      so.hold = new THREE.Vector3(p.x, 0, p.y);
      if (u instanceof Rider) this.g.kc.recruit.cavalry.moveRider(u, so.hold.clone());
      else u.moveTo(p.x, p.y, undefined, { speed: BALANCE.walkSpeed });
    };
    if (this.ramp) this.ramp.down(u, local, go);
    else {
      // sem rampa (cais alto demais): salto pelo costado até o cais
      const from = s.toWorld(local, new THREE.Vector3());
      const L = REALM.landing;
      const to = this.g.nav.nearestFree(s.x, s.z - 9, 6) ?? new THREE.Vector2(L.x, L.z);
      const dest = new THREE.Vector3(to.x, this.g.world.groundAt(to.x, to.y), to.y);
      u.transfer = { from: () => from, to: () => dest, t: 0, dur: 1.6, arc: 1.2, clip: 'walk', onDone: go };
    }
  }
  private landed() {
    const g = this.g;
    g.kc.toasts.say('A expedição desembarcou no Reino do Falcão', 'crown', true);
    // capitão da expedição: Arven (terceira pessoa pelo botão do retrato)
    const L = REALM.landing;
    if (!g.heroes.champions.some((c) => c.def.id === 'arven')) {
      const c = g.heroes.unlock('arven', new THREE.Vector3(L.x + 6, 0, L.z - 2));
      c.name = 'Arven';
      c.command({ kind: 'defend', at: c.pos.clone() });
    }
    this.ramp?.update();
    g.saves.save();
  }

  // ======================================================================== câmera da chegada (convés)
  private startCine() {
    const g = this.g;
    this.cine = new THREE.PerspectiveCamera(62, g.rts.camera.aspect, 0.3, 6000);
    this.focus = new THREE.Vector3();
    const b = el('button', 'tbtn cineskip', `${icon('skip')}<span>Pular chegada</span>`);
    b.onclick = () => this.skipArrival();
    document.body.appendChild(b);
    this.skipBtn = b;
    document.body.classList.add('cine');
  }
  private endCine() {
    this.cine = null;
    this.focus = null;
    this.skipBtn?.remove();
    this.skipBtn = null;
    document.body.classList.remove('cine');
    const L = REALM.landing;
    const rts = this.g.rts;
    rts.target.set(L.x - 6, this.g.world.heightAt(L.x, L.z), L.z + 10);
    rts.zoomGoal = 0.5;
  }
  /** pula a chegada: a capitânia já atracada e o desembarque começa */
  skipArrival() {
    if (this.phase !== 'sea' && this.phase !== 'slide') return;
    this.canalGo = true;
    this.boats.boats[0].wait = 0;
    for (const s of this.g.kc.recruit.fleet) {
      if (s === this.flag || !s.navigating) continue;
      const p = s.path?.[s.path.length - 1];
      if (p) s.place(p.x, p.y, s.heading);
      s.stopNav();
    }
    this.docked();
  }
  camera(dt: number): THREE.PerspectiveCamera | null {
    const s = this.flag, c = this.cine;
    if (!c || !s) return null;
    // olhos de quem está no castelo de proa (a 1,7 m do convés), horizonte nivelado
    s.root.updateMatrixWorld(true);
    const L = s.spec.length;
    const z = L * 0.4;
    s.toWorld(_v.set(-1.5, s.model.deckY(z) + 1.72 * BALANCE.charScale, z), _w);
    c.position.copy(_w);
    const f = new THREE.Vector3(Math.sin(s.heading), 0, Math.cos(s.heading));
    // contornando os promontórios: o olhar se abre para a baía (citadela entre os mastros)
    const want = new THREE.Vector3().copy(_w).addScaledVector(f, 120);
    want.y = _w.y + 4;
    if (s.z < 260) want.lerp(new THREE.Vector3(REALM.citadel.x, REALM.citadel.h * 0.6, REALM.citadel.z), Math.min(0.55, (260 - s.z) / 300));
    this.cineLook.lerp(want, this.cineLook.lengthSq() ? Math.min(1, dt * 1.5) : 1);
    c.lookAt(this.cineLook);
    c.aspect = this.g.rts.camera.aspect;
    c.updateProjectionMatrix();
    this.focus!.set(s.x, 0, s.z);
    return c;
  }

  // ======================================================================== quadro a quadro
  update(dt: number) {
    const g = this.g;
    this.tide.update(dt);
    this.boats.update(dt, g.camera.position);
    this.dressing.update(dt);
    this.people.update(dt);
    this.fleetBar?.update(dt);
    if (this.bellT >= 0) {
      this.bellT += dt;
      if (this.bellT > 0.1) {
        const b = this.volumes.bell;
        g.sfx.bell(b.x, b.z, 3);
        this.bellT = -1;
      }
    }
    const s = this.flag;
    if (!s) return;
    if (this.phase === 'sea') {
      if (!this.canalGo && s.z < 230) {
        this.canalGo = true;
        this.boats.boats[0].wait = 0;
      }
      // a frota segue a capitânia (mesmo rumo, pouco atrás)
      if (!s.navigating && s.speed < 0.05) this.startSlide();
    } else if (this.phase === 'slide') {
      this.slideT += dt / 12;
      const k = Math.min(1, this.slideT), e = k * k * (3 - 2 * k);
      const b = this.berth(s), fr = this.from!;
      let dh = b.heading - fr.h;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      s.x = fr.x + (b.x - fr.x) * e;
      s.z = fr.z + (b.z - fr.z) * e;
      s.heading = fr.h + dh * e;
      s.speed = (1 - e) * 1.0;
      if (k >= 1) this.docked();
    } else if (this.phase === 'unload') {
      this.ramp?.update();
      this.tickUnload(dt);
    }
    if (this.phase === 'unload' || this.phase === 'landed') {
      // amarras: o casco fica junto ao cais enquanto não navega
      if (!s.navigating && s.speed < 0.3 && Math.hypot(s.x - this.berth(s).x, s.z - this.berth(s).z) < 4) {
        const b = this.berth(s);
        s.x += (b.x - s.x) * Math.min(1, dt * 0.8);
        s.z += (b.z - s.z) * Math.min(1, dt * 0.8);
      }
      this.ramp?.update();
    }
  }

  // ======================================================================== painel de testes
  private testPanel() {
    const p = el('div', 'rftest');
    p.innerHTML = `<b>Reino do Falcão</b>`;
    const row = (label: string, fn: () => void) => {
      const b = el('button', 'tbtn', label);
      b.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      p.appendChild(b);
    };
    row('Maré alta', () => this.tide.turnTo('high'));
    row('Maré baixa', () => this.tide.turnTo('low'));
    row('Pular chegada', () => this.skipArrival());
    row('Rotas', () => console.info('[rotas]', JSON.stringify(this.checkRoutes(), null, 1)));
    row('Voltar ao reino', () => travelTo('home', 100));
    document.body.appendChild(p);
  }

  /**
   * Verificação das rotas (testes): a pé (com a maré atual) e de barco por porte. Retorna, para cada
   * rota, se há caminho e o comprimento.
   */
  checkRoutes() {
    const g = this.g, R = REALM;
    const foot = (a: readonly [number, number], b: readonly [number, number]) => {
      const fa = g.nav.nearestFree(a[0], a[1], 20), fb = g.nav.nearestFree(b[0], b[1], 20);
      if (!fa || !fb) return -1;
      const p = g.nav.findPath(fa.x, fa.y, fb.x, fb.y);
      if (!p) return -1;
      let L = 0;
      for (let i = 1; i < p.length; i++) L += p[i].distanceTo(p[i - 1]);
      return Math.round(L);
    };
    const sea = (cls: ShipClass, a: readonly [number, number], b: readonly [number, number]) => {
      const sp = SHIP_SPECS[cls];
      const fa = g.naval.nav.nearestOk(a[0], a[1], sp, 20), fb = g.naval.nav.nearestOk(b[0], b[1], sp, 12);
      if (!fa || !fb) return -1;
      const p = g.naval.nav.path(fa.x, fa.y, fb.x, fb.y, sp);
      if (!p) return -1;
      let L = 0;
      for (let i = 1; i < p.length; i++) L += p[i].distanceTo(p[i - 1]);
      return Math.round(L);
    };
    const L = [R.landing.x, R.landing.z] as const;
    const square = [R.square.x, R.square.z + 10] as const;
    const gate = [R.citadel.gate.x, R.citadel.gate.z + 4] as const;
    const village = [R.village.x, R.village.z] as const;
    const yard = [R.yard.x - 20, R.yard.z - 60] as const;
    const C = R.causeway;
    return {
      mare: Math.round(this.tide.level * 100) / 100,
      atalhoAberto: this.tide.causewayOpen,
      pe: {
        'praça de desembarque → praça do sino': foot(L, square),
        'praça do sino → portão da cidadela (ponte do falcão)': foot(square, gate),
        'porto → aldeia (passarela)': foot(L, village),
        'aldeia → centro': foot(village, square),
        'porto → estaleiros (estrada de serviço)': foot(L, yard),
        'estaleiros → centro (mata)': foot(yard, square),
        'atalho de pedras (cabeceira a cabeceira)': foot([C.a[0] - 4, C.a[1]], [C.b[0] + 4, C.b[1]]),
        'cais ao pé da rocha → portão (escadaria)': foot([R.footQuay.x, R.footQuay.z + 1], gate),
      },
      barco: {
        'capitânia: mar → cais': sea('cc_flagship', [R.arrival.x, R.arrival.z], [-34, 30]),
        'galeão: baía → enseada dos estaleiros': sea('galleon', [0, 120], [R.cove.x, R.cove.z]),
        'nau: baía → canal principal (deve falhar: pontes/fundo)': sea('nau', [0, 120], [0, -60]),
        'caravela: baía → bacia do mercado (deve falhar: pontes)': sea('caravel', [0, 120], [R.basin.x, R.basin.z]),
        'nau: baía → mar ao norte pela enseada da cidadela': sea('nau', [0, 120], [R.inlet.pts[0][0] + 40, R.inlet.pts[0][1]]),
      },
    };
  }

  // ======================================================================== salvamento
  serialize() {
    return {
      phase: this.phase,
      tide: this.tide.serialize(),
      boats: this.boats.serialize(),
      people: this.people.serialize(),
    };
  }
  load(d: ReturnType<FalconRealmGame['serialize']>) {
    const g = this.g;
    this.tide.load(d.tide);
    this.boats.load(d.boats);
    this.people.load(d.people);
    this.canalGo = true;
    if (this.boats.boats[0].wait > 1e8) this.boats.boats[0].wait = 0;
    // capitânia: a que o salvamento recriou na frota (pano capturado de novo)
    const s = g.kc.recruit.fleet.find((o) => o.spec.cls === 'cc_flagship') ?? null;
    this.flag = s;
    if (s) {
      this.dressFlag(s);
      if (d.phase !== 'landed') {
        // salvo no meio da chegada: atracada, todos já em terra
        const b = this.berth(s);
        s.place(b.x, b.z, b.heading);
      }
    }
    this.phase = 'landed';
    if (!g.heroes.champions.some((c) => c.def.id === 'arven')) this.landed();
  }
}

