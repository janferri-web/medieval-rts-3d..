import * as THREE from 'three';
import type { Game } from '../core/Game';
import { WindKit } from '../wind/WindKit';
import { fitKitSpecs } from '../naval/KitShips';
import type { Ship } from '../naval/Ship';
import { FACTIONS, SHIP_SPECS, type CcShipClass } from '../naval/ShipTypes';
import { LandingOp, RampExit, rampSupport, deckRoute } from '../naval/Transport';
import { Soldier, type SoldierKind } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { Worker } from '../units/Worker';
import { Avatar } from '../units/Avatar';
import type { CharacterVariant } from '../units/CharacterAssets';
import { registerTool } from '../units/Equipment';
import { Rider } from '../units/Cavalry';
import { kitShape } from '../buildings/Building';
import { BALANCE } from '../config/balance';
import { CAPTIVE, CC_STAGES, CC_TEXT, type CcStage } from './CaptiveConfig';
import { chip, actBtn, el, icon } from '../ui/KingdomUI';

/** escala dos modelos do kit em cena (a mesma dos personagens) */
const S = BALANCE.charScale;
const VARS: CharacterVariant[] = ['cc_infantaria', 'cc_marinheira', 'cc_almirante', 'cc_piloto'];
type Stage = 'idle' | CcStage | 'done';
type Role = 'flagship' | 'landing' | 'escort';
interface FleetShip {
  ship: Ship;
  role: Role;
  op: LandingOp | null;
  /** atracação da capitânia: aproximação → deslizar até o píer → atracada */
  dock: 'approach' | 'slide' | 'docked' | null;
  slideT: number;
  from: { x: number; z: number; h: number } | null;
  ramp: RampExit | null;
  /** ancorado ao largo depois do desembarque */
  anchored: boolean;
}
type InvRole = 'land' | 'crew' | 'garrison' | 'siege' | 'camp' | 'reserve';
interface Npc {
  av: Avatar;
  x: number;
  z: number;
  y: number;
  yaw: number;
  clip: string;
}
interface Placed {
  obj: THREE.Group;
  points: Record<string, THREE.Vector3>;
  x: number;
  z: number;
  yaw: number;
  y: number;
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _inv = new THREE.Matrix4();

/**
 * "A Coroa Cativa" (modo Rei, depois da Coroa da Serra): Ravian preso numa cela junto ao Salão Real,
 * o ultimato do irmão dele (prazo de ~30 min de jogo ativo, salvo), a frota do falcão (capitânia,
 * navio de desembarque e escolta, sem canhões) que desembarca pelas rampas dos modelos, duas rotas
 * (vitória no Porto / recuo ao Jalapão → cerco → contra-ataque), prisioneiros, carta de bordo (rota
 * revelada uma vez) e a capitânia capturada, que o jogador carrega e faz partir. Os modelos `cc` e os
 * quatro personagens só carregam quando o capítulo começa.
 */
export class CaptiveCrown {
  stage: Stage = 'idle';
  /** Ravian na cela (custódia) */
  custody = false;
  /** ultimato entregue (uma vez) */
  scroll = false;
  /** espera (s) até o ultimato; −1 = não agendado */
  wait = -1;
  /** prazo restante (s de jogo ativo) */
  left: number = CAPTIVE.deadline;
  route: 'victory' | 'defeat' | null = null;
  /** carta de bordo revelada (uma vez) */
  routeKnown = false;
  dealt = false;
  captured = false;
  departed = false;
  /** a partida encerrou o capítulo: o próximo ("Do Outro Lado do Mar") fica marcado */
  nextChapter: string | null = null;
  provisions = 0;
  private warned: number[] = [];
  private lossT = 0;
  private siegeT = 0;
  private wave = 0;
  private waveT = 0;
  private sinceLaunch = 0;
  private checkT = 0;
  kit: WindKit | null = null;
  private loading: Promise<boolean> | null = null;
  readonly fleet: FleetShip[] = [];
  readonly inv = new Map<Soldier, InvRole>();
  private npcs: Npc[] = [];
  private objs: THREE.Object3D[] = [];
  cell: (Placed & { ravian: Npc | null }) | null = null;
  tent: Placed | null = null;
  camp: Placed | null = null;
  refuge: Placed | null = null;
  private crates: THREE.Object3D[] = [];
  /** fila de embarque/desembarque na capitânia (um por vez na rampa) */
  private queue: { u: Unit; dir: 'in' | 'out'; slot: number; horse: boolean; tries?: number }[] = [];
  private queueT = 0;
  readonly aboardHorse = new Map<number, Unit>();
  private sailing = 0;
  /** sobreviventes guardados para a viagem (gravados no salvamento) */
  voyage: { kind: string; name: string; v?: string }[] = [];
  /** cartão/diálogo aberto (o rastreador fica quieto) */
  private busy = false;

  constructor(private g: Game) {}

  // ======================================================================== recursos (sob demanda)
  /** kit `cc` + personagens do capítulo: só carregam quando o capítulo começa */
  ensure(): Promise<boolean> {
    if (this.kit) return Promise.resolve(true);
    this.loading ??= (async () => {
      const g = this.g;
      const chars = g.characters as unknown as { has?(v: CharacterVariant): boolean };
      const want = VARS.filter((v) => !chars.has?.(v));
      const [kit] = await Promise.all([WindKit.load(g.q.anisotropy, undefined, './cc/', ['cc']), want.length ? g.characters.load(want, g.q.anisotropy) : Promise.resolve()]);
      this.kit = kit;
      fitKitSpecs(kit);
      g.naval.ccKit = kit;
      // escudo do falcão: malha do kit presa ao antebraço (frente em +Z, como os escudos do jogo)
      registerTool('falconShield', () => {
        const o = kit.mesh('escudo', 1);
        const grip = kit.get('escudo').sockets.get('SOCKET_EMPUNHADURA');
        o.position.set(0, -0.05, -(grip?.p.z ?? -0.08) - 0.07);
        const wrap = new THREE.Group();
        wrap.add(o);
        return wrap;
      });
      return true;
    })().catch((e) => {
      console.warn('A Coroa Cativa: modelos indisponíveis', e);
      this.loading = null;
      return false;
    });
    return this.loading;
  }

  private get campaign() {
    return this.g.campaign;
  }
  private get port() {
    return this.g.kc.buildings.port;
  }
  private hallPos() {
    const h = this.g.kc.buildings.hall;
    return (h ?? this.port).pos;
  }

  // ======================================================================== cena: modelos do kit
  private place(id: string, x: number, z: number, yaw: number, y?: number, block = true): Placed {
    const g = this.g, kit = this.kit!;
    const yy = y ?? g.world.heightAt(x, z) - 0.03;
    const o = kit.mesh(id, 0);
    o.scale.setScalar(S);
    o.position.set(x, yy, z);
    o.rotation.y = yaw;
    o.name = 'cc.' + id;
    g.scene.add(o);
    this.objs.push(o);
    const sh = kitShape(kit, id, S);
    if (block) {
      // colisão pela forma real do modelo (vãos abertos), como os edifícios do kit
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const [bx, bz, hw, hd] of sh.blocks) g.nav.orect(x + bx * c + bz * s, z - bx * s + bz * c, hw, hd, yaw, 1);
    }
    return { obj: o, points: sh.points, x, z, yaw, y: yy };
  }
  /** ponto local de um modelo posto em cena → mundo */
  private at(p: Placed, key: string, out = new THREE.Vector3()) {
    const l = p.points[key] ?? new THREE.Vector3();
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    return out.set(p.x + l.x * c + l.z * s, p.y + l.y, p.z - l.x * s + l.z * c);
  }
  /** lugar livre (todas as células da planta livres) num anel em volta de um ponto */
  private freeSpot(cx: number, cz: number, r0: number, r1: number, id: string, face?: { x: number; z: number }) {
    const g = this.g, sh = kitShape(this.kit!, id, S);
    for (let r = r0; r <= r1; r += 2)
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2 + r * 0.37;
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (g.world.isWater(x, z) || g.world.slopeAt(x, z) > 0.25) continue;
        const yaw = face ? Math.atan2(face.x - x, face.z - z) : 0;
        const c = Math.cos(yaw), s = Math.sin(yaw);
        let ok = true;
        for (const [bx, bz, hw, hd] of sh.blocks) {
          for (const [ox, oz] of [[0, 0], [hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) {
            const lx = bx + ox, lz = bz + oz;
            if (!g.nav.isFree(x + lx * c + lz * s, z - lx * s + lz * c)) ok = false;
          }
          if (!ok) break;
        }
        // a porta/entrada também livre
        if (ok) return { x, z, yaw };
      }
    return null;
  }

  /** avatar de figurante (fora das unidades: não entra em combate nem no salvamento) */
  private npc(v: CharacterVariant, x: number, z: number, yaw: number, clip = 'idle', y?: number, faction: 'kingdom' | 'invaders' | 'ravian' = 'kingdom'): Npc {
    const g = this.g;
    const um = g.units as unknown as { tints(v: CharacterVariant, f: string): ReturnType<typeof g.units.tints>; eq: never };
    const av = new Avatar(g.characters, v, um.tints(v, faction), um.eq);
    const n: Npc = { av, x, z, y: y ?? g.world.groundAt(x, z), yaw, clip };
    av.root.position.set(x, n.y, z);
    av.root.rotation.y = yaw;
    av.play(av.clip(clip) ? clip : 'idle');
    g.scene.add(av.root);
    this.npcs.push(n);
    return n;
  }
  private dropNpc(n: Npc | null) {
    if (!n) return;
    n.av.root.removeFromParent();
    const i = this.npcs.indexOf(n);
    if (i >= 0) this.npcs.splice(i, 1);
  }

  // ======================================================================== custódia
  /** cela junto ao Salão Real com Ravian (o mesmo modelo do capítulo anterior) */
  private setupCustody() {
    const hp = this.hallPos();
    const spot = this.cellSpot ?? this.freeSpot(hp.x, hp.z, 16, 40, 'cela', { x: hp.x, z: hp.z });
    if (!spot) {
      console.warn('A Coroa Cativa: sem lugar para a cela');
      return false;
    }
    this.cellSpot = spot;
    const p = this.place('cela', spot.x, spot.z, spot.yaw);
    const cat = this.at(p, 'cativo');
    const ravian = this.route === 'defeat' && this.stage !== 'prisoners' && this.stage !== 'crossing' && this.stage !== 'done' ? null : this.npc('espadachim', cat.x, cat.z, spot.yaw, 'idle', p.y, 'ravian');
    this.cell = { ...p, ravian };
    return true;
  }
  private cellSpot: { x: number; z: number; yaw: number } | null = null;

  // ======================================================================== atualização
  update(dt: number) {
    const C = this.campaign;
    // carregando (o kit chega assíncrono): sem lógica até a cena do capítulo estar reconstruída —
    // antes, a batalha via "frota vazia" e dava vitória no meio do carregamento
    if (this.restoring) return;
    // só no modo Rei: o modo Guerreiro nunca dispara o ultimato nem a frota
    if (this.g.adventure?.warrior) return;
    if (!C.active || this.stage === 'done' && this.departed && !this.sailing) {
      this.tickNpcs(dt);
      return;
    }
    // só jogo ativo: pausado (cartões, menus) ou em segundo plano não conta
    const live = this.g.timeScale > 0 && document.visibilityState === 'visible';
    const sdt = live ? Math.min(dt, 0.25) : 0;
    this.tickNpcs(dt);
    for (const f of this.fleet) this.tickShip(f, dt);
    this.tickQueue(sdt);
    if (this.stage === 'idle') {
      if (!C.won || this.busy || C.hasModal) return;
      if (!this.kit) {
        void this.ensure();
        return;
      }
      if (!this.custody) {
        if (!this.setupCustody()) return;
        this.custody = true;
        this.wait = testStart() ?? CAPTIVE.ultimatumDelay;
        this.g.kc.toasts.say(CC_TEXT.custody, 'crown', true);
        this.g.saves.save();
      }
      if (this.wait >= 0) {
        this.wait -= sdt;
        if (this.wait < 0) this.deliverUltimatum();
      }
      return;
    }
    this.checkT -= sdt;
    const tick = this.checkT <= 0;
    if (tick) this.checkT = 0.5;
    switch (this.stage) {
      case 'prepare':
        this.left -= sdt;
        for (const w of CAPTIVE.warnAt)
          if (this.left <= w && !this.warned.includes(w)) {
            this.warned.push(w);
            this.g.kc.toasts.say(`Frota do falcão em ${fmt(this.left)} — tropas na aldeia e no Porto`, 'ship', true);
          }
        if (this.left <= 0) void this.launch();
        if (tick) this.campaign.refreshTracker();
        break;
      case 'repel':
        this.sinceLaunch += sdt;
        if (tick) this.checkBattle(0.5);
        break;
      case 'siege':
        if (tick) {
          this.tickSiege(0.5);
          this.garrisonLeash();
        }
        break;
      case 'counter':
        if (tick) {
          this.garrisonLeash();
          this.checkCounter();
        }
        break;
      case 'crossing':
        if (this.sailing) this.tickDeparture(sdt);
        break;
    }
  }

  private tickNpcs(dt: number) {
    const cam = this.g.camera.position;
    for (const n of this.npcs) {
      n.av.root.position.set(n.x, n.y, n.z);
      n.av.root.rotation.y = n.yaw;
      n.av.update(dt, cam.distanceTo(n.av.root.position));
    }
  }

  // ======================================================================== ultimato
  private deliverUltimatum() {
    if (this.scroll) return;
    this.scroll = true;
    this.stage = 'prepare';
    this.left = testDeadline() ?? CAPTIVE.deadline;
    this.g.sfx.chime();
    this.campaign.refreshTracker();
    this.showUltimatum(() => this.showStageCard('prepare'));
    this.g.saves.save();
  }
  showUltimatum(after?: () => void) {
    const n = el(
      'div',
      'cletter',
      `<div class="cportrait ccscroll"><img src="${CAPTIVE.art.scroll}" alt="Pergaminho"></div>
<div class="cparch"><p class="cgreet">${CC_TEXT.scrollTitle}</p><p><i>${CC_TEXT.scrollFrom}</i></p><p class="ccquote">“${CAPTIVE.ultimatum}”</p><p class="csign">— o irmão de Ravian, do outro lado do mar</p><div class="cbtns"></div></div>`,
    );
    this.modal(n, after);
  }
  private modal(n: HTMLElement, after?: () => void, label = 'Continuar', pause = true) {
    this.busy = true;
    const close = this.campaign.open(n, () => {
      this.busy = false;
      after?.();
    }, pause);
    const b = el('button', 'tbtn primary', label);
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
    return close;
  }
  showStageCard(st: CcStage, extra: string[] = [], after?: () => void) {
    const s = CC_STAGES[st];
    const art = st === 'prepare' || st === 'repel' ? CAPTIVE.art.fleet : st === 'prisoners' ? CAPTIVE.art.admiral : st === 'crossing' ? CAPTIVE.art.chart : CAPTIVE.art.fleet;
    const n = el('div', 'ccard', `<div class="cart"><img src="${art}" alt=""></div><div class="cinfo"><small>A Coroa Cativa</small><h2>${s.title}</h2>${extra.map((p) => `<p>${p}</p>`).join('')}<p><b>${s.goal}</b></p><div class="cbtns"></div></div>`);
    this.modal(n, after);
  }

  // ======================================================================== frota
  private async launch() {
    if (this.stage !== 'prepare') return;
    this.stage = 'repel';
    this.left = 0;
    this.takenBerths = [];
    if (!(await this.ensure())) return;
    const g = this.g;
    g.kc.trader.hold = true;
    // posições de chegada separadas (cascos de até 34 m não nascem encostados)
    const st = CAPTIVE.fleetStart;
    const spots: THREE.Vector2[] = [];
    const rings: [number, number][] = [];
    for (const r of [0, 60, 110, 160]) for (let a = 0; a < 8; a++) rings.push([r, a * 0.785 + r * 0.01]);
    for (const [r, a] of rings) {
      if (spots.length >= 4) break;
      const p = g.naval.nav.nearestOk(st.x + Math.cos(a) * r, st.z + Math.sin(a) * r, SHIP_SPECS.cc_flagship, 30);
      if (p && spots.every((q) => q.distanceTo(p) > 52)) spots.push(p);
    }
    while (spots.length < 4) spots.push(new THREE.Vector2(st.x + spots.length * 40, st.z - spots.length * 30));
    let n = 0;
    const spawn = (cls: CcShipClass, name: string, role: Role) => {
      const e = spots[n++];
      const toBay = Math.atan2(this.port.pos.x - e.x, this.port.pos.z - e.y);
      const s = g.naval.spawn(cls, 'invaders', e.x, e.y, toBay, name);
      const f: FleetShip = { ship: s, role, op: null, dock: null, slideT: 0, from: null, ramp: null, anchored: false };
      this.fleet.push(f);
      return f;
    };
    const flag = spawn('cc_flagship', 'Capitânia do Falcão', 'flagship');
    flag.ship.minHp = flag.ship.spec.hp * CAPTIVE.flagshipMinHp;
    const l1 = spawn('cc_landing', 'Desembarque I', 'landing');
    const l2 = spawn('cc_landing', 'Desembarque II', 'landing');
    const es = spawn('cc_escort', 'Escolta do Falcão', 'escort');
    this.board(flag.ship, Array(CAPTIVE.flagshipCrew).fill('swordsman'), 'cc_marinheira', 'crew');
    this.board(l1.ship, CAPTIVE.landingTroops, 'cc_infantaria', 'land');
    this.board(l2.ship, CAPTIVE.landingTroops, 'cc_infantaria', 'land');
    this.board(es.ship, CAPTIVE.escortTroops, 'cc_marinheira', 'land');
    // almirante e piloto no tombadilho da capitânia (figurantes presos ao convés)
    this.deckNpcs(flag.ship);
    this.startLanding(l1, 0);
    this.startLanding(l2, 1);
    this.startLanding(es, 2);
    this.sail(flag);
    g.sfx.chime();
    g.kc.toasts.say(CC_TEXT.arrival, 'ship', true);
    this.campaign.refreshTracker();
    this.showStageCard('repel');
    g.saves.save();
  }

  /** tropas do falcão nos postos do convés (nunca nascem em terra) */
  private board(s: Ship, kinds: SoldierKind[], v: CharacterVariant, role: InvRole, hp?: number[]) {
    const g = this.g;
    s.root.updateMatrixWorld(true);
    const slots = s.model.slots;
    kinds.slice(0, slots.length).forEach((k, i) => {
      const so = this.spawnInv(k, s.x, s.z, k === 'archer' ? 'cc_marinheira' : v, role);
      if (hp?.[i] !== undefined) so.hp = hp[i];
      so.carrier = { obj: s.root, local: slots[i].pos.clone(), yaw: slots[i].yaw };
      s.aboard.push({ unit: so, slot: i });
    });
    void g;
  }
  private spawnInv(k: SoldierKind, x: number, z: number, v: CharacterVariant, role: InvRole) {
    const g = this.g;
    const name = v === 'cc_infantaria' ? 'Infantaria do falcão' : 'Marinheira do falcão';
    const s = g.units.spawnSoldier(k, x, z, name, 'invaders', v);
    s.combat = g.combat;
    s.ai = true;
    s.stat.dmg *= CAPTIVE.invDmg;
    s.hp = s.maxHp = s.maxHp * CAPTIVE.invHp;
    if (k === 'swordsman' && v === 'cc_infantaria') s.avatar.equip('shield', 'falconShield', 'leftArm');
    (s as unknown as { quest: boolean }).quest = true;
    if (role === 'garrison') (s as unknown as { noRaze: boolean }).noRaze = true;
    this.inv.set(s, role);
    return s;
  }
  private deckNpcs(s: Ship) {
    const k = this.kit!.get('nau_capitania');
    const cmd = k.sockets.get('SOCKET_COMANDO')?.p ?? new THREE.Vector3(0, 0, -10);
    for (const [v, dx] of [['cc_almirante', -0.6], ['cc_piloto', 0.7]] as const) {
      const n = this.npc(v, 0, 0, 0, 'idle', 0, 'invaders');
      const local = new THREE.Vector3(cmd.x * S + dx, s.model.deckY(cmd.z * S), cmd.z * S);
      (n as Npc & { ship?: Ship; local?: THREE.Vector3 }).ship = s;
      (n as Npc & { ship?: Ship; local?: THREE.Vector3 }).local = local;
    }
  }

  /** praias de desembarque perto da aldeia (os dois lados do píer, sem cruzar o píer) */
  private beachTarget(i: number) {
    // praias dos dois lados do Porto, do lado da aldeia
    const p = this.port.pos;
    const offs: [number, number][] = [[32, 14], [-30, 16], [56, 10], [-54, 12], [44, 24]];
    const [dx, dz] = offs[i % offs.length];
    return new THREE.Vector3(p.x + dx, 0, p.z + dz);
  }
  private avoid(self: Ship) {
    const port = this.port;
    const a = port.pierRoot(), b = port.pierEnd();
    const pts: THREE.Vector2[] = [];
    for (let t = 0; t <= 1.001; t += 0.125) pts.push(new THREE.Vector2(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
    for (const f of this.fleet) if (f.ship !== self && f.ship.alive) pts.push(new THREE.Vector2(f.ship.x, f.ship.z));
    return pts;
  }
  /** pontas de rampa já reservadas (cada navio desembarca num trecho próprio da margem) */
  private takenBerths: THREE.Vector2[] = [];
  /**
   * Atracação na praia para navios com rampa: procura em anéis em volta do alvo um ponto e um rumo em
   * que o casco inteiro tem fundo (≥ 60 % do calado) e uma das rampas do modelo apoia em terra firme
   * e livre; devolve também o ponto de aproximação navegável, recuado para a água funda.
   */
  private shoreBerth(ship: Ship, target: THREE.Vector3) {
    const g = this.g, W = g.naval.world, sp = ship.spec;
    const half = sp.beam * 0.5, L2 = sp.length * 0.45, need = sp.draft * 0.6;
    const x0 = ship.x, z0 = ship.z, h0 = ship.heading;
    const hullOk = (x: number, z: number, h: number) => {
      const rx = Math.cos(h), rz = -Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
      for (const lz of [-L2, -L2 / 2, 0, L2 / 2, L2])
        for (const lx of [-half, 0, half]) if (W.waterDepth(x + rx * lx + fx * lz, z + rz * lx + fz * lz) < need) return false;
      return true;
    };
    let found: { x: number; z: number; h: number; side: 1 | -1; tip: THREE.Vector3; ap: THREE.Vector2 } | null = null;
    search: for (let r = 6; r <= 80; r += 2.5)
      for (let k = 0, n = Math.max(8, Math.round(r * 0.8)); k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r;
        if (W.waterDepth(x, z) < need) continue;
        for (let j = 0; j < 24; j++) {
          const h = (j / 24) * Math.PI * 2;
          if (!hullOk(x, z, h)) continue;
          ship.place(x, z, h);
          for (const side of [1, -1] as const) {
            const rs = rampSupport(g.naval, ship, side);
            if (!rs || rs.ext) continue;
            const t = rs.tip;
            if (W.waterDepth(t.x, t.z) > 0.05 || !g.nav.isFree(t.x, t.z)) continue;
            // dois metros adiante da ponta também é chão livre (a tropa sai andando)
            const out = ship.toWorld(_v.set(side, 0, 0), new THREE.Vector3()).sub(ship.toWorld(_v.set(0, 0, 0), new THREE.Vector3())).setY(0).normalize();
            if (!g.nav.isFree(t.x + out.x * 2.5, t.z + out.z * 2.5)) continue;
            if (this.takenBerths.some((q) => Math.hypot(q.x - t.x, q.y - t.z) < 28)) continue;
            // a margem precisa ligar a pé ao alvo, sem volta enorme (outra margem do lago, ilha, bolsão)
            const ox = t.x + out.x * 2.5, oz = t.z + out.z * 2.5;
            const path = g.nav.findPath(ox, oz, target.x, target.z);
            if (!path) continue;
            let plen = 0;
            for (let q = 1; q < path.length; q++) plen += path[q].distanceTo(path[q - 1]);
            if (plen > Math.hypot(target.x - ox, target.z - oz) * 1.8 + 40) continue;
            // aproximação: recuada para o lado oposto à rampa, em água navegável; o deslize até a pose
            // passa só por água funda
            let ap: THREE.Vector2 | null = null;
            for (const d of [14, 20, 26]) {
              const px = x - out.x * d, pz = z - out.z * d;
              let wet = true;
              for (let u = 0.25; u <= 1.001; u += 0.25) if (!hullOk(x - out.x * d * u, z - out.z * d * u, h)) wet = false;
              if (!wet) continue;
              ap = g.naval.nav.nearestOk(px, pz, sp, 8);
              if (ap) break;
            }
            if (!ap) continue;
            found = { x, z, h, side, tip: t.clone(), ap };
            break search;
          }
        }
      }
    ship.place(x0, z0, h0);
    ship.root.updateMatrixWorld(true);
    return found;
  }
  private startLanding(f: FleetShip, i: number) {
    const g = this.g;
    let op: LandingOp | null = null;
    for (let k = i; k < i + 5 && !op; k++) {
      const b = f.ship.model.gangway ? this.shoreBerth(f.ship, this.beachTarget(k)) : null;
      if (!b) continue;
      this.takenBerths.push(new THREE.Vector2(b.tip.x, b.tip.z));
      const site = { anchor: b.ap, beach: new THREE.Vector2(b.tip.x, b.tip.z), facing: b.h };
      op = new LandingOp(f.ship, site, g.naval, g.naval.mats.wood, (u) => this.landed(u as Soldier));
      op.berth = { x: b.x, z: b.z, h: b.h, side: b.side };
    }
    if (!op) {
      // sem rampa possível: praia comum (prancha ou bote)
      let site = null;
      for (let k = i; k < i + 5 && !site; k++) site = g.naval.nav.landingSite(this.beachTarget(k), f.ship.spec, this.avoid(f.ship));
      if (!site) {
        console.warn('A Coroa Cativa: sem praia para', f.ship.name);
        return;
      }
      op = new LandingOp(f.ship, site, g.naval, g.naval.mats.wood, (u) => this.landed(u as Soldier));
    }
    op.withArchers = true;
    f.op = op;
  }
  /** em terra: avançam sobre a aldeia (ataque em movimento) */
  private landed(u: Soldier) {
    const hp = this.hallPos();
    const t = new THREE.Vector3(hp.x + (Math.random() - 0.5) * 10, 0, hp.z + 8 + (Math.random() - 0.5) * 10);
    setTimeoutSim(this.g, 2.5, () => {
      if (u.dead || u.carrier || u.transfer) return;
      if (this.route === 'defeat') {
        // a aldeia já caiu: completa a guarnição (sem arrasar as casas); o excedente segue para o cerco
        if (this.alive('garrison').length >= CAPTIVE.garrison.length) return this.toSiegeForce(u);
        this.occupy(u);
        u.hold = t.clone();
        u.moveTo(t.x, t.z, undefined, { clip: `${u.prefix}Walk`, speed: u.walkSpeed });
        return;
      }
      u.march = t;
      u.moveTo(t.x, t.z, undefined, { clip: `${u.prefix}Walk`, speed: u.walkSpeed });
    });
  }

  // ------------------------------------------------------------------ capitânia: atracação no píer
  /**
   * pose de atracação: lado de águas fundas do píer, proa para a margem (chega do largo já nesse
   * rumo), costado a ~3 m das tábuas e a rampa de bombordo sobre o tabuleiro (z local ≈ 22,7 de 26)
   */
  berth() {
    const p = this.port;
    const w = p.toWorld(8.4, 0, 28);
    return { x: w.x, z: w.z, heading: p.yaw + Math.PI };
  }
  /** costado da capitânia voltado para o píer (+1 bombordo / −1 estibordo) */
  private pierSide(s: Ship): 1 | -1 {
    s.root.updateMatrixWorld(true);
    const a = s.toWorld(_v.set(1, 0, 0), new THREE.Vector3()), b = s.toWorld(_v.set(-1, 0, 0), new THREE.Vector3());
    const r = this.port.pierRoot(), e = this.port.pierEnd();
    const mid = r.clone().lerp(e, 0.6);
    return a.distanceTo(mid) < b.distanceTo(mid) ? 1 : -1;
  }
  private sail(f: FleetShip) {
    const b = this.berth(), y = this.port.yaw;
    const ax = b.x + Math.sin(y) * 40, az = b.z + Math.cos(y) * 40;
    const ap = this.g.naval.nav.nearestOk(ax, az, f.ship.spec, 30) ?? new THREE.Vector2(ax, az);
    f.dock = 'approach';
    if (!f.ship.goTo(ap.x, ap.y, undefined, 8)) f.ship.place(ap.x, ap.y, b.heading + Math.PI);
  }
  private tickShip(f: FleetShip, dt: number) {
    const s = f.ship;
    f.op?.update(dt);
    if (f.op && f.op.phase === 'concluído' && f.op.inTransit <= 0) {
      f.op.dispose();
      f.op = null;
      f.anchored = true;
    }
    if (f.ramp) f.ramp.update();
    // figurantes presos ao convés (almirante e piloto)
    for (const n of this.npcs as (Npc & { ship?: Ship; local?: THREE.Vector3 })[]) {
      if (n.ship !== s || !n.local) continue;
      s.toWorld(n.local, _w);
      n.x = _w.x;
      n.y = _w.y;
      n.z = _w.z;
      n.yaw = s.heading + Math.PI;
    }
    if (f.role !== 'flagship' || !s.alive) return;
    if (f.dock === 'approach' && !s.navigating) {
      f.dock = 'slide';
      f.slideT = 0;
      f.from = { x: s.x, z: s.z, h: s.heading };
    }
    if (f.dock === 'slide') {
      f.slideT += dt / 12;
      const k = Math.min(1, f.slideT), e = k * k * (3 - 2 * k);
      const b = this.berth(), fr = f.from!;
      let dh = b.heading - fr.h;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      s.x = fr.x + (b.x - fr.x) * e;
      s.z = fr.z + (b.z - fr.z) * e;
      s.heading = fr.h + dh * e;
      s.speed = (1 - e) * 1.0;
      if (k >= 1) this.docked(f);
    } else if (f.dock === 'docked') {
      // amarras: o casco fica junto ao píer
      const b = this.berth();
      s.speed = 0;
      s.throttle = 0;
      s.x += (b.x - s.x) * Math.min(1, dt * 0.8);
      s.z += (b.z - s.z) * Math.min(1, dt * 0.8);
      s.heading += Math.atan2(Math.sin(b.heading - s.heading), Math.cos(b.heading - s.heading)) * Math.min(1, dt * 0.8);
    }
  }
  /** atracada: a rampa do costado desce até o tabuleiro do píer e a tripulação sai */
  private docked(f: FleetShip, restore = false) {
    const s = f.ship, g = this.g;
    f.dock = 'docked';
    const b = this.berth();
    s.place(b.x, b.z, b.heading);
    s.stopNav();
    s.root.updateMatrixWorld(true);
    const side = this.pierSide(s);
    const r = rampSupport(g.naval, s, side);
    if (!r) {
      console.warn('A Coroa Cativa: a rampa da capitânia não alcança o píer');
      return;
    }
    f.ramp = new RampExit(s, side, r.elev, r.ext, g.naval.mats.wood, g.naval.group);
    if (restore) s.model.gangway!.set(side, r.elev, true);
    if (this.captured) return;
    // tripulação desce pela rampa, um por vez, e defende o cais
    const crew = s.aboard.map((a) => a.unit as Soldier).filter((u) => !u.dead);
    crew.forEach((u, i) => {
      setTimeoutSim(g, 1.5 + i * 1.6, () => {
        if (u.dead || !u.carrier || !f.ramp) return;
        const k = s.aboard.findIndex((a) => a.unit === u);
        if (k >= 0) s.aboard.splice(k, 1);
        const fromLocal = u.pos.clone().applyMatrix4(_inv.copy(s.root.matrixWorld).invert());
        u.carrier = null;
        f.ramp.down(u, fromLocal, () => this.offPier(u, () => this.landed(u)));
      });
    });
  }
  /** da ponta da rampa (no tabuleiro) até o chão: pelo píer e pela rampa do Porto */
  /**
   * entrada do patamar do Porto: o pé da rampa fica num patamar fora da grade de navegação (a área
   * do porto é bloqueada), ligado às células livres em z local ≤ −7,5 — a tropa se reúne aqui
   */
  quay(out = new THREE.Vector3()) {
    const p = this.port.toWorld(0.6, 0, -9.2);
    const q = this.g.nav.nearestFree(p.x, p.z, 4);
    return out.set(q?.x ?? p.x, this.port.pos.y, q?.y ?? p.z);
  }
  /** anda pelo patamar entre a entrada (grade) e o pé da rampa */
  private terrace(u: Unit, up: boolean, clip: string, then: () => void) {
    const port = this.port, a = u.pos.clone(), e = this.quay(), f = port.pierFoot(new THREE.Vector3());
    const leg = (from: THREE.Vector3, to: THREE.Vector3, next: () => void) => {
      if (from.distanceTo(to) < 0.2) return next();
      u.transfer = { from: () => from, to: () => to, t: 0, dur: Math.max(0.4, from.distanceTo(to) / 1.25), arc: 0, clip, onDone: next };
    };
    if (up) leg(a, e, () => leg(e, f, then));
    else leg(a, f, () => leg(f, e, then));
  }
  private offPier(u: Unit, then: () => void) {
    const port = this.port, clip = walk(u);
    const from = u.pos.clone();
    const root = port.pierRoot(new THREE.Vector3());
    u.transfer = {
      from: () => from, to: () => root, t: 0, dur: Math.max(0.8, from.distanceTo(root) / 1.25), arc: 0, clip,
      onDone: () => port.rampTransfer(u, false, clip, () => this.terrace(u, false, clip, then)),
    };
  }
  private onPier(u: Unit, tip: () => THREE.Vector3, then: () => void) {
    const port = this.port, clip = walk(u);
    this.terrace(u, true, clip, () =>
      port.rampTransfer(u, true, clip, () => {
        const root = port.pierRoot(new THREE.Vector3());
        u.transfer = { from: () => root, to: tip, t: 0, dur: Math.max(0.8, root.distanceTo(tip()) / 1.25), arc: 0, clip, onDone: then };
      }),
    );
  }

  // ======================================================================== batalha no Porto
  private alive(role?: InvRole) {
    const out: Soldier[] = [];
    for (const [s, r] of this.inv) {
      if (s.dead) {
        this.inv.delete(s);
        continue;
      }
      if (!role || r === role) out.push(s);
    }
    return out;
  }
  private ashore(list = this.alive()) {
    return list.filter((s) => !s.carrier && !s.transfer);
  }
  private kingdomNear(x: number, z: number, r: number) {
    return this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && Math.hypot(u.pos.x - x, u.pos.z - z) < r).length;
  }
  private checkBattle(dt: number) {
    const all = this.alive();
    const land = this.ashore(all);
    const inTransit = this.fleet.some((f) => f.op && f.op.phase !== 'concluído') || all.some((s) => s.transfer);
    const aboard = all.filter((s) => s.carrier).length;
    const hp = this.hallPos();
    const hallDown = this.g.kc.buildings.hall && !this.g.kc.buildings.hall.alive;
    // derrota: o Salão caiu, ou nenhum soldado do reino defende a aldeia com invasores em terra
    if (hallDown || (land.length >= 3 && this.kingdomNear(hp.x, hp.z, CAPTIVE.lossR) === 0)) this.lossT += dt;
    else this.lossT = Math.max(0, this.lossT - dt * 2);
    if (this.lossT >= CAPTIVE.lossT || hallDown) return this.defeat();
    this.hunt(land);
    // vitória: ninguém do falcão em terra nem descendo; quem ficou a bordo depois do desembarque se rende
    const fs = this.flag;
    const crewDocked = fs?.dock === 'docked' || !fs?.ship.alive;
    // os últimos dispersos (≤ 2) largam as armas quando o reino domina claramente a aldeia
    const stragglers = land.length <= 2 && this.sinceLaunch > 240 && this.kingdomNear(hp.x, hp.z, CAPTIVE.lossR) >= 6;
    if ((!land.length || stragglers) && !inTransit && crewDocked && (aboard === 0 || this.sinceLaunch > 240) && this.sinceLaunch > 20) this.victory();
    this.campaign.refreshTracker();
  }
  /**
   * invasores em terra que chegaram ao Salão (ou ficaram sem alvo) vão atrás das tropas do reino
   * mais próximas — sem isso, defensores parados nos postos e invasores parados no Salão empatavam
   */
  private stall = new WeakMap<Soldier, { x: number; z: number; t: number }>();
  private hunt(land: Soldier[]) {
    const king = this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && !u.transfer && !(u as { quest?: boolean }).quest);
    if (!king.length) return;
    const units = new Set<unknown>(this.g.units.units);
    for (const s of land) {
      // parado longe do destino (caminho perdido, empurrado para fora): refaz a ordem
      const st = this.stall.get(s) ?? { x: s.pos.x, z: s.pos.z, t: 0 };
      if (Math.hypot(s.pos.x - st.x, s.pos.z - st.z) > 1.5) (st.x = s.pos.x), (st.z = s.pos.z), (st.t = 0);
      else st.t += 0.5;
      this.stall.set(s, st);
      if (!s.target && s.march && st.t >= 8 && s.march.distanceTo(s.pos) > 6) {
        st.t = 0;
        s.march = null;
      }
      // alvo vivo do reino: segue a luta; edifício: troca por soldado a até 120 m (não fica golpeando casas)
      const onUnit = !!s.target && units.has(s.target);
      if (onUnit || (!s.target && s.march && s.march.distanceTo(s.pos) > 6)) continue;
      let best: Unit | null = null, bd = s.target ? 120 : 180;
      for (const u of king) {
        const d = Math.hypot(u.pos.x - s.pos.x, u.pos.z - s.pos.z);
        if (d < bd) (bd = d), (best = u);
      }
      if (!best && !s.target && !s.march) {
        // ninguém do reino por perto: volta a marchar sobre o Salão
        const hp = this.hallPos();
        s.march = new THREE.Vector3(hp.x, 0, hp.z + 8);
        s.moveTo(hp.x, hp.z + 8, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
        continue;
      }
      if (!best || (s.march && s.march.distanceTo(best.pos) < 5)) continue;
      s.target = null;
      s.hold = null;
      s.march = best.pos.clone();
      s.moveTo(best.pos.x, best.pos.z, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
    }
  }
  get flag() {
    return this.fleet.find((f) => f.role === 'flagship') ?? null;
  }

  private victory() {
    if (this.route) return;
    this.route = 'victory';
    for (const s of this.alive()) s.die();
    this.capture();
    this.g.sfx.chime();
    this.showStageCard('prisoners', CC_TEXT.victory, () => this.focusTent());
    this.g.saves.save();
  }

  // ======================================================================== derrota → Jalapão
  private defeat() {
    if (this.route) return;
    this.route = 'defeat';
    this.stage = 'retreat';
    const g = this.g;
    // os invasores em terra ocupam a aldeia (sem arrasar as casas) até o tamanho da guarnição; os que
    // passam disso (e os que ainda desembarcam) seguem para o acampamento do cerco no Jalapão
    const land = this.ashore();
    land.forEach((s, i) => (i < CAPTIVE.garrison.length ? this.occupy(s) : this.toSiegeForce(s)));
    // quem ficou a bordo permanece nos navios ancorados
    this.campaign.refreshTracker();
    this.showStageCard('retreat', CC_TEXT.defeat, () => void this.toRefuge());
    g.saves.save();
  }
  private occupy(s: Soldier) {
    this.inv.set(s, 'garrison');
    (s as unknown as { noRaze: boolean }).noRaze = true;
    s.march = null;
    s.target = null;
    s.hold = s.pos.clone();
  }
  /**
   * Excedente da ocupação: marcha para o cerco. A viagem acontece durante o recuo (como a dos
   * refugiados); antes de o acampamento existir, espera na reserva.
   */
  private toSiegeForce(s: Soldier) {
    const c = this.camp;
    s.target = null;
    s.march = null;
    if (!c) {
      this.inv.set(s, 'reserve');
      s.hold = s.pos.clone();
      return;
    }
    // guarda da tenda; as ondas saem dela
    this.inv.set(s, 'camp');
    const n = this.alive('camp').length;
    const q = this.g.nav.nearestFree(c.x + Math.cos(n * 1.3) * (6 + (n % 4) * 2), c.z + Math.sin(n * 1.3) * (6 + (n % 4) * 2), 12) ?? new THREE.Vector2(c.x, c.z);
    s.stop?.();
    s.place(q.x, q.y, Math.atan2(-this.gate().ox, -this.gate().oz));
    s.hold = s.pos.clone();
  }
  /** uma onda do cerco: sai da guarda do acampamento; só o que faltar chega de reforço */
  private drawWave(kinds: SoldierKind[]) {
    const c = this.camp!;
    const pool = this.alive('camp');
    const out: Soldier[] = [];
    kinds.forEach((k, i) => {
      const j = pool.findIndex((p) => p.kind === k);
      const s = j >= 0 ? pool.splice(j, 1)[0] : pool.length > 3 ? pool.shift()! : null;
      if (s) {
        this.inv.set(s, 'siege');
        out.push(s);
        return;
      }
      const q = this.g.nav.nearestFree(c.x + Math.cos(i) * 6, c.z + Math.sin(i) * 6, 10) ?? new THREE.Vector2(c.x, c.z);
      out.push(this.spawnInv(k, q.x, q.y, k === 'archer' ? 'cc_marinheira' : 'cc_infantaria', 'siege'));
    });
    return out;
  }
  /** aldeia retomada: a guarda do acampamento abandona a tenda e se retira pelo sertão */
  private withdrawCamp() {
    const G = this.gate(), g = this.g;
    for (const s of [...this.alive('camp'), ...this.alive('siege'), ...this.alive('reserve')]) {
      s.target = null;
      s.hold = null;
      s.march = null;
      (s as unknown as { calm?: boolean }).calm = true;
      const x = G.x + G.ox * 260 + (Math.random() - 0.5) * 40, z = G.z + G.oz * 260 + (Math.random() - 0.5) * 40;
      const q = g.nav.nearestFree(x, z, 30) ?? new THREE.Vector2(x, z);
      const gone = () => {
        this.inv.delete(s);
        if (!s.dead) g.units.remove(s);
      };
      if (!s.moveTo(q.x, q.y, gone, { clip: `${s.prefix}Walk`, speed: s.walkSpeed })) gone();
    }
  }
  /** Portão do Sol: centro e direção para fora (da Coroa da Serra) */
  private gate() {
    const Z = this.campaign.capital.zone;
    return Z ? { x: Z.gx, z: Z.gz, ox: Z.ox, oz: Z.oz } : { x: 56.7, z: -855.6, ox: 0, oz: 1 };
  }
  private async toRefuge() {
    if (!(await this.ensure())) return;
    const g = this.g;
    this.buildRefuge();
    // sobreviventes: soldados do reino (fora dos navios) chegam ao refúgio
    const G = this.gate();
    const base = { x: G.x + G.ox * (CAPTIVE.refugeOff + 4), z: G.z + G.oz * (CAPTIVE.refugeOff + 4) };
    const soldiers = g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && !u.transfer) as Soldier[];
    soldiers.forEach((u, i) => {
      const a = (i / Math.max(1, soldiers.length)) * Math.PI * 2;
      const q = g.nav.nearestFree(base.x + Math.cos(a) * (3 + (i % 3) * 2), base.z + Math.sin(a) * (3 + (i % 3) * 2), 12);
      if (!q) return;
      u.stop?.();
      u.target = null;
      u.march = null;
      u.place(q.x, q.y, Math.atan2(G.ox, G.oz));
    });
    // leais de Branor ao lado dos refugiados
    CAPTIVE.allies.forEach((k, i) => {
      const lat = (i - CAPTIVE.allies.length / 2) * 2.2;
      const x = G.x + G.ox * (CAPTIVE.palisadeOff - 4) + G.oz * lat, z = G.z + G.oz * (CAPTIVE.palisadeOff - 4) - G.ox * lat;
      const q = g.nav.nearestFree(x, z, 10) ?? new THREE.Vector2(x, z);
      const v: CharacterVariant | undefined = k === 'archer' ? undefined : i % 2 ? 'leal_b' : 'leal_a';
      const s = g.units.spawnSoldier(k, q.x, q.y, k === 'archer' ? 'Arqueiro vardano' : 'Leal vardano', 'kingdom', (g.characters as unknown as { has?(v: CharacterVariant): boolean }).has?.(v!) ? v : undefined);
      s.combat = g.combat;
      s.hold = s.pos.clone();
    });
    this.stage = 'siege';
    this.siegeT = CAPTIVE.siegeTime;
    this.wave = 0;
    this.spawnSiegeCamp();
    g.rts.target.set(base.x, g.world.heightAt(base.x, base.z), base.z);
    this.campaign.refreshTracker();
    this.branorWelcome();
    g.saves.save();
  }
  private branorWelcome() {
    const n = el(
      'div',
      'cletter',
      `<div class="cportrait"><img src="campaign/rp_m00_retrato_branor.jpg" alt="Branor"></div>
<div class="cparch"><p class="cgreet">Branor recebe os refugiados</p>${CC_TEXT.branorRefuge.map((p) => `<p>${p}</p>`).join('')}<p class="csign">— Branor</p><div class="cbtns"></div></div>`,
    );
    this.modal(n, () => this.showStageCard('siege'));
  }
  /** abrigo vardano + paliçada modular (trechos separados, vãos de acesso) diante do Portão do Sol */
  private buildRefuge() {
    if (this.refuge) return;
    const g = this.g, G = this.gate();
    const face = Math.atan2(G.ox, G.oz); // de frente para fora (de onde vem o ataque)
    const ax = G.x + G.ox * CAPTIVE.refugeOff, az = G.z + G.oz * CAPTIVE.refugeOff;
    const sp = g.nav.nearestFree(ax, az, 14) ?? new THREE.Vector2(ax, az);
    this.refuge = this.place('abrigo', sp.x, sp.y, face);
    const br = this.at(this.refuge, 'branor');
    this.npc('branor', br.x, br.z, face, 'idle', this.refuge.y);
    const rf = this.at(this.refuge, 'refugiado');
    for (let i = 0; i < 3; i++) this.npc(i % 2 ? 'worker_f_a' : 'worker_m_b', rf.x + (i - 1) * 0.8, rf.z + (i % 2) * 0.6, face + Math.PI + (i - 1) * 0.4, 'swKneelIdle', this.refuge.y);
    // paliçada: módulos de 4,23 m em arco, em trechos de 2 com vão de 3 m entre eles
    const M = 4.23 * S / 1.22;
    const R = CAPTIVE.palisadeOff;
    const cx = G.x, cz = G.z;
    const baseA = Math.atan2(G.ox, G.oz);
    let a = baseA - 0.62;
    let n = 0;
    while (a < baseA + 0.62 && n < 10) {
      for (let k = 0; k < 2; k++, n++) {
        const x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R;
        if (!g.world.isWater(x, z) && g.world.slopeAt(x, z) < 0.45) this.place('palicada', x, z, a + Math.PI / 2);
        a += M / R;
      }
      a += 3.2 / R;
    }
  }
  private spawnSiegeCamp() {
    const G = this.gate();
    if (!this.camp) {
      const x = G.x + G.ox * CAPTIVE.campOff, z = G.z + G.oz * CAPTIVE.campOff;
      const sp = this.freeSpot(x, z, 0, 30, 'tenda', { x: G.x, z: G.z }) ?? { x, z, yaw: Math.atan2(-G.ox, -G.oz) };
      this.camp = this.place('tenda', sp.x, sp.z, sp.yaw);
      const bp = this.at(this.camp, 'estampante');
      this.place('estandarte', bp.x, bp.z, sp.yaw, undefined, false);
    }
    // a reserva da ocupação chega ao acampamento
    for (const r of this.alive('reserve')) this.toSiegeForce(r);
    // primeira onda: postada diante da tenda (sai da guarda; completa só o que faltar)
    if (!this.alive('siege').length && this.wave === 0) for (const s of this.drawWave(CAPTIVE.siegeWaves[0])) s.hold = s.pos.clone();
  }
  private fallT = 0;
  /** leais do contra-ataque já enviados */
  private counterSent = false;
  private tickSiege(dt: number) {
    this.leash();
    const G = this.gate();
    if (this.wave === 0) {
      this.siegeT -= dt;
      if (this.siegeT <= 0) {
        this.wave = 1;
        this.attack(this.alive('siege'));
        this.g.kc.toasts.say('O falcão ataca a paliçada!', 'attack', true);
        this.waveT = CAPTIVE.waveGap;
        this.g.saves.save();
      }
    } else {
      this.waveT -= dt;
      if (this.wave < CAPTIVE.siegeWaves.length && this.waveT <= 0) {
        const list = this.drawWave(CAPTIVE.siegeWaves[this.wave]);
        this.wave++;
        this.waveT = CAPTIVE.waveGap;
        this.attack(list);
        this.g.kc.toasts.say('Nova onda do falcão sai do acampamento', 'attack', true);
      }
      if (this.wave >= CAPTIVE.siegeWaves.length) {
        // poucos restantes ou ataque travado: o que sobra debanda para a tenda e o cerco se rompe
        const left = this.alive('siege');
        const total = CAPTIVE.siegeWaves.reduce((n, w) => n + w.length, 0);
        if (!left.length || left.length <= Math.ceil(total * 0.25) || this.waveT < -90) {
          const c = this.camp;
          for (const s of left) {
            this.inv.set(s, 'camp');
            s.target = null;
            s.hold = null;
            if (c) {
              const q = this.g.nav.nearestFree(c.x + (Math.random() - 0.5) * 10, c.z + (Math.random() - 0.5) * 10, 10) ?? new THREE.Vector2(c.x, c.z);
              s.march = null;
              s.moveTo(q.x, q.y, () => (s.hold = s.pos.clone()), { clip: `${s.prefix}Run`, speed: s.runSpeed });
            }
          }
          if (left.length) this.g.kc.toasts.say('Os restantes debandam para a tenda do almirante', 'retreat', true);
          this.siegeBroken();
        }
      }
    }
    // nenhum defensor de pé no refúgio: os sobreviventes recuam para dentro da capital e o cerco recomeça
    // o refúgio só cai com atacantes junto ao abrigo e nenhum defensor por perto por alguns segundos
    // (defensores perseguindo o inimigo não contam como derrota)
    const r = this.refuge;
    const pressed = !!r && this.alive('siege').some((s) => Math.hypot(s.pos.x - r.x, s.pos.z - r.z) < 26);
    this.fallT = this.wave > 0 && pressed && r && this.kingdomNear(r.x, r.z, 60) === 0 ? this.fallT + dt : 0;
    void G;
    if (this.fallT > 10) {
      this.fallT = 0;
      this.g.kc.toasts.say('A paliçada caiu — Branor recolhe todos atrás do Portão do Sol. Recrute e tente de novo.', 'retreat', true);
      // os atacantes voltam à tenda; os defensores se reagrupam no abrigo
      const c = this.camp;
      for (const s of this.alive('siege')) {
        this.inv.set(s, 'camp');
        s.target = null;
        s.march = null;
        if (c) s.moveTo(c.x + (Math.random() - 0.5) * 12, c.z + (Math.random() - 0.5) * 12, () => (s.hold = s.pos.clone()), { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
      }
      this.regroup();
      this.wave = 0;
      this.siegeT = CAPTIVE.siegeTime;
      this.spawnSiegeCamp();
    }
    this.campaign.refreshTracker();
  }
  /** defensores (perto do Jalapão) voltam a postos em volta do abrigo */
  private regroup() {
    const r = this.refuge, g = this.g, G = this.gate();
    if (!r) return;
    const list = g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && !u.transfer && Math.hypot(u.pos.x - G.x, u.pos.z - G.z) < 320) as Soldier[];
    list.forEach((u, i) => {
      const a = (i / Math.max(1, list.length)) * Math.PI * 2;
      const q = g.nav.nearestFree(r.x + Math.cos(a) * (4 + (i % 3) * 2), r.z + Math.sin(a) * (4 + (i % 3) * 2), 12);
      if (!q) return;
      u.target = null;
      u.march = null;
      u.hold = new THREE.Vector3(q.x, 0, q.y);
      u.moveTo(q.x, q.y, undefined, { clip: `${u.prefix}Run`, speed: u.runSpeed });
    });
  }
  /** coleira do cerco: atacantes não entram na capital (os moradores ficam fora da luta) */
  private leash() {
    const G = this.gate(), r = this.refuge;
    if (!r) return;
    for (const s of this.alive('siege')) {
      const d = (s.pos.x - G.x) * G.ox + (s.pos.z - G.z) * G.oz;
      if (d > -6) continue;
      s.target = null;
      s.march = new THREE.Vector3(r.x, 0, r.z);
      s.moveTo(r.x, r.z, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
    }
  }
  private attack(list: Soldier[]) {
    const r = this.refuge!;
    for (const s of list) {
      s.hold = null;
      s.march = new THREE.Vector3(r.x, 0, r.z);
      s.moveTo(r.x, r.z, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
    }
  }
  private siegeBroken() {
    if (this.stage !== 'siege') return;
    this.stage = 'counter';
    this.g.sfx.chime();
    this.showStageCard('counter', [CC_TEXT.siegeBroken, CC_TEXT.counterGo], () => this.marchBack());
    this.g.saves.save();
  }
  /** contra-ataque: o exército (com os leais) chega aos arredores da aldeia ocupada */
  private marchBack() {
    const g = this.g, hp = this.hallPos();
    const G = this.gate();
    // todo o exército em terra (refugiados, leais e quem se afastou perseguindo o inimigo)
    void G;
    const army = g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && !u.transfer && !(u as unknown as { quest?: boolean }).quest) as Soldier[];
    // concentração a oeste da aldeia (fora do alcance da guarnição)
    const sx = hp.x - 70, sz = hp.z + 20;
    army.forEach((u, i) => {
      const q = g.nav.nearestFree(sx + (i % 6) * 1.8, sz + Math.floor(i / 6) * 1.8, 14);
      if (!q) return;
      u.stop?.();
      u.hold = null;
      u.place(q.x, q.y, Math.PI / 2);
    });
    // destacamento de leais de Branor (uma única vez; no salvamento já são soldados do reino)
    if (!this.counterSent) {
      this.counterSent = true;
      CAPTIVE.counterAllies.forEach((k, i) => {
        const q = g.nav.nearestFree(sx - 4 - (i % 4) * 1.8, sz + 6 + Math.floor(i / 4) * 1.8, 14);
        if (!q) return;
        const v: CharacterVariant | undefined = k === 'archer' ? undefined : i % 2 ? 'leal_b' : 'leal_a';
        const s = g.units.spawnSoldier(k, q.x, q.y, k === 'archer' ? 'Arqueiro vardano' : 'Leal vardano', 'kingdom', (g.characters as unknown as { has?(v: CharacterVariant): boolean }).has?.(v!) ? v : undefined);
        s.combat = g.combat;
      });
      g.kc.toasts.say('Branor envia seus leais para retomar a aldeia', 'attack', true);
    }
    g.rts.target.set(sx, g.world.heightAt(sx, sz), sz);
    this.campaign.refreshTracker();
    g.saves.save();
  }
  /** a guarnição ocupa a aldeia: quem se afasta (perseguindo trabalhadores) volta a um posto junto ao Salão */
  private garrisonLeash() {
    const hp = this.hallPos(), g = this.g;
    let i = 0;
    for (const s of this.alive('garrison')) {
      i++;
      const d = Math.hypot(s.pos.x - hp.x, s.pos.z - hp.z);
      const tp = s.target ? s.target.aimPoint(_w) : null;
      const busy = !!tp && Math.hypot(tp.x - hp.x, tp.z - hp.z) < 60;
      if (d < 50 || busy || (s.hold && Math.hypot(s.hold.x - hp.x, s.hold.z - hp.z) < 30 && s.moving)) continue;
      const a = i * 2.39, r = 9 + (i % 3) * 5;
      const q = g.nav.nearestFree(hp.x + Math.cos(a) * r, hp.z + 8 + Math.sin(a) * r, 12) ?? new THREE.Vector2(hp.x, hp.z + 10);
      s.target = null;
      s.march = null;
      s.hold = new THREE.Vector3(q.x, 0, q.y);
      s.moveTo(q.x, q.y, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
    }
  }
  private checkCounter() {
    // a guarnição sai ao encontro das tropas do reino que entram na aldeia (não espera parada nos postos)
    const king = this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && !u.transfer);
    for (const s of this.alive('garrison')) {
      if (s.target) continue;
      let best: Unit | null = null, bd = 55;
      for (const u of king) {
        const d = Math.hypot(u.pos.x - s.pos.x, u.pos.z - s.pos.z);
        if (d < bd) (bd = d), (best = u);
      }
      if (!best || (s.march && s.march.distanceTo(best.pos) < 5)) continue;
      s.hold = null;
      s.march = best.pos.clone();
      s.moveTo(best.pos.x, best.pos.z, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
    }
    // os últimos da guarnição largam as armas e se rendem (descem à praia como prisioneiros e embarcam de volta)
    const rest = this.alive('garrison');
    if (rest.length && rest.length <= 2 && !this.ashore(this.alive('land')).length && king.some((u) => Math.hypot(u.pos.x - this.hallPos().x, u.pos.z - this.hallPos().z) < 60)) {
      const foot = this.quay();
      for (const s of rest) {
        this.inv.delete(s);
        s.faction = 'wind';
        s.target = null;
        s.hold = null;
        s.march = null;
        (s as unknown as { ai: boolean }).ai = false;
        const gone = () => {
          if (!s.dead) this.g.units.remove(s);
        };
        if (!s.moveTo(foot.x, foot.z, gone, { clip: `${s.prefix}Walk`, speed: s.walkSpeed })) gone();
      }
      this.g.kc.toasts.say('Os últimos homens do falcão na aldeia se rendem', 'crown', true);
    }
    if (!this.alive('garrison').length && !this.ashore(this.alive('land')).length) {
      this.stage = 'prisoners';
      this.withdrawCamp();
      this.capture();
      this.g.sfx.chime();
      this.showStageCard('prisoners', [CC_TEXT.retaken], () => this.focusTent());
      this.g.saves.save();
    }
    this.campaign.refreshTracker();
  }

  // ======================================================================== captura e prisioneiros
  /** a capitânia passa ao reino (mesmo casco); os outros navios do falcão se retiram */
  private capture() {
    if (this.captured) return;
    this.captured = true;
    this.stage = 'prisoners';
    const g = this.g;
    for (const s of this.alive()) if (s.carrier) s.die();
    const f = this.flag;
    if (f) this.flip(f.ship);
    for (const o of this.fleet) {
      if (o.role === 'flagship' || !o.ship.alive) continue;
      o.op?.dispose();
      o.op = null;
      const st = CAPTIVE.fleetStart;
      o.ship.goTo(st.x, st.z, undefined, 12);
    }
    // almirante e piloto descem presos para a tenda de comando, na praia junto ao Porto
    for (const n of [...this.npcs] as (Npc & { ship?: Ship })[]) if (n.ship) this.dropNpc(n);
    this.pitchTent();
    // Ravian volta à cela (na rota da derrota ele ficou sob a guarda de Branor)
    if (this.cell && !this.cell.ravian) {
      const c = this.at(this.cell, 'cativo');
      this.cell.ravian = this.npc('espadachim', c.x, c.z, this.cell.yaw, 'idle', this.cell.y, 'ravian');
    }
    g.kc.toasts.say('A capitânia do falcão foi tomada', 'ship', true);
  }
  /** bandeira e velas capturadas só nesta instância (o material compartilhado não muda) */
  private flip(s: Ship) {
    s.factionDef = FACTIONS.kingdom;
    s.name = 'Capitânia do Reino';
    s.struck = false;
    s.minHp = s.spec.hp * CAPTIVE.flagshipMinHp;
    const alt = this.kit!.alt;
    const map: Record<number, number> = {};
    if (alt.vela_capitania !== undefined) map[alt.vela_capitania_src] = alt.vela_capitania;
    if (alt.banner !== undefined) map[alt.banner_src] = alt.banner;
    s.model.swapCloth?.(map);
  }
  private pitchTent() {
    if (this.tent) return;
    const port = this.port;
    const foot = port.pierFoot(new THREE.Vector3());
    const hp = this.hallPos();
    const sp = this.freeSpot(foot.x, foot.z, 12, 40, 'tenda', { x: hp.x, z: hp.z });
    if (!sp) return;
    this.tent = this.place('tenda', sp.x, sp.z, sp.yaw);
    const T = this.tent;
    const cp = this.at(T, 'carta_de_bordo');
    const carta = this.kit!.mesh('carta', 0);
    carta.scale.setScalar(S);
    carta.position.copy(cp);
    carta.rotation.y = T.yaw;
    this.g.scene.add(carta);
    this.objs.push(carta);
    const ad = this.at(T, 'almirante');
    this.npc('cc_almirante', ad.x, ad.z, T.yaw + Math.PI, 'idle', T.y, 'invaders');
    const se = this.at(T, 'sentinela');
    this.npc('cc_piloto', se.x, se.z, T.yaw + Math.PI * 0.8, 'idle', T.y, 'invaders');
    const bp = this.at(T, 'estampante');
    this.place('estandarte', bp.x, bp.z, T.yaw, undefined, false);
  }
  private focusTent() {
    const T = this.tent;
    if (!T) return;
    this.g.rts.target.set(T.x, T.y, T.z);
    this.g.kc.toasts.say('Toque na tenda do almirante para falar com os prisioneiros', 'talk', true);
    this.campaign.refreshTracker();
  }
  /** almirante e piloto (retratos), troca dos feridos pela rota */
  showPrisoners() {
    const n = el(
      'div',
      'ccduo',
      `<div class="ccface"><img src="${CAPTIVE.art.admiral}" alt="Almirante"><b>O almirante</b>${CC_TEXT.admiral.map((p) => `<p>${p}</p>`).join('')}</div>
<div class="ccface"><img src="${CAPTIVE.art.pilot}" alt="Piloto"><b>A piloto</b>${CC_TEXT.pilot.map((p) => `<p>${p}</p>`).join('')}</div><div class="cbtns"></div>`,
    );
    const close = this.campaign.open(n, () => (this.busy = false));
    this.busy = true;
    const btns = n.querySelector('.cbtns')!;
    const deal = el('button', 'tbtn primary', this.routeKnown ? 'Ver a carta de bordo' : CC_TEXT.pilotDeal);
    deal.onclick = () => {
      close();
      if (!this.routeKnown) this.revealRoute();
      else this.showChart();
    };
    const later = el('button', 'tbtn', 'Depois');
    later.onclick = () => close();
    btns.append(later, deal);
  }
  /** rota revelada uma única vez: a travessia abre e a capitânia fica sob o comando do jogador */
  private revealRoute() {
    if (this.routeKnown) return;
    this.routeKnown = true;
    this.dealt = true;
    this.stage = 'crossing';
    this.g.kc.toasts.say('Os marinheiros feridos foram levados à praia com água e um barco de pesca', 'health');
    this.g.sfx.chime();
    this.campaign.refreshTracker();
    this.showChart(() => this.showStageCard('crossing', [CC_TEXT.captured]));
    this.g.saves.save();
  }
  showChart(after?: () => void) {
    // a imagem da carta é ilustrativa: não é o minimapa nem coordenadas reais
    const n = el('div', 'ccard ccchart', `<div class="cart"><img src="${CAPTIVE.art.chart}" alt="Carta de bordo"></div><div class="cinfo"><small>Carta de bordo</small><h2>O Porto do Falcão</h2>${CC_TEXT.route.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    this.modal(n, after);
  }

  // ======================================================================== toque
  tap(ray: THREE.Ray, p: THREE.Vector3 | null): boolean {
    if (this.tent && p && (this.stage === 'prisoners' || this.stage === 'crossing') && Math.hypot(p.x - this.tent.x, p.z - this.tent.z) < 6) {
      this.showPrisoners();
      return true;
    }
    const f = this.flag;
    if (f && this.captured && f.ship.alive && f.ship.root.visible) {
      f.ship.root.updateMatrixWorld(true);
      const r = ray.clone().applyMatrix4(_inv.copy(f.ship.root.matrixWorld).invert());
      const sp = f.ship.spec;
      const box = new THREE.Box3(new THREE.Vector3(-sp.beam / 2 - 0.6, -1, -sp.length / 2 - 0.6), new THREE.Vector3(sp.beam / 2 + 0.6, 12, sp.length / 2 + 0.6));
      if (r.intersectsBox(box)) {
        this.openShip();
        return true;
      }
    }
    if (this.cell && p && Math.hypot(p.x - this.cell.x, p.z - this.cell.z) < 3) {
      this.g.kc.toasts.say(this.cell.ravian ? 'Ravian está preso na cela, sob a guarda do reino' : 'Ravian está sob a guarda de Branor, no Jalapão', 'crown');
      return true;
    }
    return false;
  }

  // ======================================================================== capitânia do jogador
  private troopSlots(s: Ship) {
    const used = new Set(s.aboard.map((a) => a.slot));
    for (const q of this.queue) if (q.dir === 'in' && !q.horse) used.add(q.slot);
    return s.model.slots.map((_, i) => i).filter((i) => !used.has(i));
  }
  /** postos de cavalo confirmados no convés (pegada do cavalo livre + rota da rampa até lá) */
  horsePosts(s: Ship) {
    const m = s.model, out: number[] = [];
    const acc = this.flag?.ramp?.access() ?? m.boarding[0]?.pos;
    m.horseSlots?.forEach((p, i) => {
      for (const dz of [-1.3, -0.6, 0, 0.6, 1.3]) for (const dx of [-0.45, 0, 0.45]) if (m.deckWalk(p.x + dx, p.z + dz) === null) return;
      if (acc && deckRoute(s, acc, p).length === 0 && acc.distanceTo(p) > 1) return;
      out.push(i);
    });
    return out;
  }
  private freeHorse(s: Ship) {
    const used = new Set([...this.aboardHorse.keys()]);
    for (const q of this.queue) if (q.dir === 'in' && q.horse) used.add(q.slot);
    return this.horsePosts(s).filter((i) => !used.has(i));
  }
  openShip() {
    const f = this.flag;
    if (!f) return;
    const k = this.g.kc, s = f.ship;
    k.panel.open('ccflag', s.name, icon('ship'), 1, 1, 'Nau capitânia', (b) => {
      const troops = s.aboard.filter((a) => !(a.unit instanceof Rider)).length;
      const horses = this.aboardHorse.size, hp = this.horsePosts(s).length;
      const chips = el('div', 'mpchips');
      chips.innerHTML =
        chip(icon('soldier'), `${troops}/${s.model.slots.length}`, 'Tropas', troops / Math.max(1, s.model.slots.length)) +
        chip(icon('horse'), `${horses}/${hp}`, 'Cavalos', horses / Math.max(1, hp)) +
        chip(icon('food'), `${this.provisions}/${this.cargoPosts().length}`, 'Provisões');
      b.appendChild(chips);
      if (!this.routeKnown) {
        b.appendChild(el('div', 'mpnote', `${icon('map')}Sem a rota da piloto a capitânia não parte (fale com os prisioneiros)`));
      }
      const sel = k.army.current();
      const foot = sel.filter((u) => !(u instanceof Rider) && !u.carrier);
      const mounted = sel.filter((u) => u instanceof Rider && !u.carrier);
      const row = el('div', 'mpacts');
      const docked = f.dock === 'docked' && !this.sailing;
      row.appendChild(actBtn(icon('embark'), 'Tropas', foot.length ? `${foot.length} selecionadas` : 'selecione tropas', () => this.embark(foot, false), !docked || !foot.length || !this.troopSlots(s).length));
      row.appendChild(actBtn(icon('horse'), 'Cavalos', mounted.length ? `${mounted.length} selecionados` : 'selecione cavalaria', () => this.embark(mounted, true), !docked || !mounted.length || !this.freeHorse(s).length));
      row.appendChild(actBtn(icon('food'), 'Provisões', `40 de comida`, () => this.addProvision(), !docked || this.provisions >= this.cargoPosts().length || this.food() < 40));
      row.appendChild(actBtn(icon('back'), 'Desembarcar', 'todos ao cais', () => this.disembarkAll(), !docked || (!s.aboard.length && !this.aboardHorse.size)));
      row.appendChild(actBtn(icon('anchor'), 'Partir', 'encerra o capítulo', () => this.confirmDepart(), !docked || !this.routeKnown || (!s.aboard.length && !this.aboardHorse.size)));
      b.appendChild(row);
    });
  }
  private food() {
    const st = this.g.kc.economy.stock as unknown as Record<string, number>;
    return ['potato', 'quinoa', 'barley', 'fava'].reduce((a, r) => a + (st[r] ?? 0), 0);
  }
  private addProvision() {
    if (this.provisions >= this.cargoPosts().length || this.food() < 40) return;
    const st = this.g.kc.economy.stock as unknown as Record<string, number>;
    let need = 40;
    for (const r of ['potato', 'quinoa', 'barley', 'fava']) {
      const t = Math.min(need, st[r] ?? 0);
      st[r] -= t;
      need -= t;
      if (need <= 0) break;
    }
    this.g.kc.economy.changed();
    this.provisions++;
    this.showCrates();
    this.g.kc.panel.refresh();
  }
  /** provisões só nos postos que não fecham a passagem da rampa às tropas e aos cavalos */
  cargoPosts() {
    const f = this.flag;
    if (!f) return [];
    const s = f.ship, m = s.model;
    const acc = f.ramp?.access() ?? m.boarding[0]?.pos;
    if (!acc) return [];
    const targets = [...m.slots.map((q) => q.pos), ...this.horsePosts(s).map((i) => m.horseSlots![i])];
    const routes = targets.map((t) => [acc, ...deckRoute(s, acc, t), t]);
    const out: number[] = [];
    m.cargoSlots?.forEach((c, i) => {
      for (const r of routes)
        for (let k = 0; k + 1 < r.length; k++) if (segDist(c, r[k], r[k + 1]) < 1.0) return;
      out.push(i);
    });
    return out;
  }
  private showCrates() {
    const f = this.flag;
    if (!f || !this.kit) return;
    for (const c of this.crates) c.removeFromParent();
    this.crates = [];
    const posts = this.cargoPosts();
    for (let i = 0; i < Math.min(this.provisions, posts.length); i++) {
      const p = f.ship.model.cargoSlots![posts[i]];
      const o = this.kit.mesh('provisoes', 1);
      o.scale.setScalar(S);
      o.position.copy(p);
      f.ship.model.group.add(o);
      this.crates.push(o);
    }
  }
  /** embarque pelo cais: Porto → píer → rampa da capitânia → posto (um por vez na rampa) */
  embark(units: Unit[], horse: boolean) {
    const f = this.flag;
    if (!f?.ramp) return;
    const s = f.ship;
    const free = horse ? this.freeHorse(s) : this.troopSlots(s);
    const foot = this.quay();
    const list = units.filter((u) => !u.dead && !u.carrier && !u.transfer).slice(0, free.length);
    this.g.kc.army.select([]);
    list.forEach((u, i) => {
      this.queue.push({ u, dir: 'in', slot: free[i], horse });
      this.toFoot(u, foot, i);
    });
    this.g.kc.panel.close();
    if (list.length) this.g.kc.toasts.say(`${list.length} ${horse ? 'cavaleiros' : 'soldados'} a caminho da capitânia`, 'embark');
  }
  /** marcha até o pé da rampa do Porto (ordem como a do jogador: posto guardado, a IA não a desfaz) */
  private toFoot(u: Unit, foot: THREE.Vector3, i: number) {
    const a = i * 2.4, r = 1.2 + (i % 3) * 1.1;
    let q = this.g.nav.nearestFree(foot.x + Math.cos(a) * r, foot.z + Math.sin(a) * r, 4) ?? new THREE.Vector2(foot.x, foot.z);
    // o posto de espera precisa ligar à entrada do patamar (não cair no bolsão fechado junto ao pé da rampa)
    if (!this.g.nav.findPath(foot.x, foot.z, q.x, q.y)) q = new THREE.Vector2(foot.x, foot.z);
    const so = u as Soldier;
    so.target = null;
    so.march = null;
    so.hold = new THREE.Vector3(q.x, 0, q.y);
    if (u instanceof Rider) {
      this.g.kc.recruit.cavalry.moveRider(u, so.hold.clone());
      return true;
    }
    return u.moveTo(q.x, q.y, undefined, { clip: walk(u), speed: BALANCE.walkSpeed }) !== false;
  }
  disembarkAll() {
    const f = this.flag;
    if (!f?.ramp) return;
    for (const a of f.ship.aboard) this.queue.push({ u: a.unit as Unit, dir: 'out', slot: a.slot, horse: false });
    for (const [i, u] of this.aboardHorse) this.queue.push({ u, dir: 'out', slot: i, horse: true });
    this.g.kc.panel.close();
  }
  /** no pé da rampa do Porto: perto dele, ou parado no próprio posto de espera em volta (até ~6 m) */
  private atFoot(u: Unit, foot: THREE.Vector3) {
    const d = Math.hypot(u.pos.x - foot.x, u.pos.z - foot.z);
    if (d < 4.5) return true;
    const h = (u as Soldier).hold;
    return !!h && d < 9 && Math.hypot(u.pos.x - h.x, u.pos.z - h.z) < 1.5 && Math.hypot(h.x - foot.x, h.z - foot.z) < 9;
  }
  private refootT = 0;
  private tickQueue(dt: number) {
    const f = this.flag;
    if (!this.queue.length || !f?.ramp || !f.ramp.ready) return;
    this.queueT -= dt;
    if (this.queueT > 0) return;
    const s = f.ship, foot = this.quay(_v);
    // o próximo da fila que já está pronto (no pé da rampa do Porto, ou no convés para sair)
    // quem parou longe do pé da rampa (desviado por outra unidade ou pelo combate) retoma a marcha
    if ((this.refootT -= dt) <= 0) {
      this.refootT = 6;
      for (const q of [...this.queue]) {
        if (q.dir !== 'in' || q.u.dead || q.u.moving || q.u.transfer || q.u.carrier || this.atFoot(q.u, foot)) continue;
        q.tries = (q.tries ?? 0) + 1;
        if (q.tries > 3 || !this.toFoot(q.u, foot.clone(), this.queue.indexOf(q))) {
          // sem caminho até o cais: sai da fila (o posto fica livre)
          this.queue.splice(this.queue.indexOf(q), 1);
          this.g.kc.toasts.say(`${q.u.name || 'Um soldado'} não encontrou caminho até o cais`, 'embark');
        }
      }
    }
    const i = this.queue.findIndex((q) => q.u.dead || (q.dir === 'in' ? !q.u.moving && !q.u.transfer && this.atFoot(q.u, foot) : !q.u.transfer));
    if (i < 0) return;
    const q = this.queue.splice(i, 1)[0];
    if (q.u.dead) return;
    this.queueT = q.horse ? 2.6 : 1.5;
    const ramp = f.ramp;
    if (q.dir === 'in') {
      const local = q.horse ? s.model.horseSlots![q.slot].clone() : s.model.slots[q.slot].pos.clone();
      this.onPier(q.u, () => ramp.end(new THREE.Vector3()), () =>
        ramp.up(q.u, local, () => {
          q.u.carrier = { obj: s.root, local, yaw: q.horse ? 0 : s.model.slots[q.slot].yaw };
          if (q.horse) this.aboardHorse.set(q.slot, q.u);
          else s.aboard.push({ unit: q.u, slot: q.slot });
          this.g.kc.panel.refresh();
        }),
      );
    } else {
      const local = q.u.carrier?.local.clone() ?? q.u.pos.clone().applyMatrix4(_inv.copy(s.root.matrixWorld).invert());
      if (q.horse) this.aboardHorse.delete(q.slot);
      else {
        const k = s.aboard.findIndex((a) => a.unit === q.u);
        if (k >= 0) s.aboard.splice(k, 1);
      }
      q.u.carrier = null;
      ramp.down(q.u, local, () => this.offPier(q.u, () => this.g.kc.panel.refresh()));
    }
  }

  private confirmDepart() {
    const n = el('div', 'ccard', `<div class="cart"><img src="${CAPTIVE.art.chart}" alt=""></div><div class="cinfo"><small>Do Outro Lado do Mar</small><h2>Partir agora?</h2><p>A capitânia leva quem está a bordo rumo ao Porto do Falcão. O capítulo termina com a partida.</p><div class="cbtns"></div></div>`);
    const close = this.campaign.open(n, () => (this.busy = false));
    this.busy = true;
    const no = el('button', 'tbtn', 'Ainda não');
    no.onclick = () => close();
    const yes = el('button', 'tbtn primary', 'Partir');
    yes.onclick = () => {
      close();
      this.depart();
    };
    n.querySelector('.cbtns')!.append(no, yes);
    this.g.kc.panel.close();
  }
  private depart() {
    const f = this.flag;
    if (!f || this.sailing) return;
    const s = f.ship;
    this.queue.length = 0;
    f.ramp?.close();
    f.ramp = null;
    f.dock = null;
    const st = CAPTIVE.fleetStart;
    s.goTo(st.x, st.z, undefined, 14);
    this.sailing = 1;
    this.g.kc.toasts.say(CC_TEXT.depart, 'anchor', true);
  }
  private tickDeparture(dt: number) {
    const f = this.flag;
    if (!f) return;
    this.sailing += dt;
    const s = f.ship, st = CAPTIVE.fleetStart;
    if (Math.hypot(s.x - st.x, s.z - st.z) < 30 || this.sailing > 150 || (!s.navigating && this.sailing > 8)) this.endChapter();
  }
  /** fim do capítulo: quem está a bordo segue viagem (guardado para o próximo capítulo) */
  private endChapter() {
    const f = this.flag!;
    const s = f.ship;
    const gone: Unit[] = [...s.aboard.map((a) => a.unit as Unit), ...this.aboardHorse.values()];
    this.voyage = gone.filter((u) => !u.dead).map((u) => ({ kind: u instanceof Rider ? (u as Rider).mkind : u.kind, name: u.name, v: u.avatar.variant }));
    for (const u of gone) {
      u.carrier = null;
      this.g.units.remove(u);
    }
    s.aboard.length = 0;
    this.aboardHorse.clear();
    s.root.visible = false;
    this.g.naval.remove(s);
    this.fleet.splice(this.fleet.indexOf(f), 1);
    this.sailing = 0;
    this.departed = true;
    this.stage = 'done';
    this.nextChapter = 'do_outro_lado_do_mar';
    this.g.kc.trader.hold = false;
    this.campaign.refreshTracker();
    const n = el('div', 'ccard', `<div class="cart"><img src="${CAPTIVE.art.fleet}" alt=""></div><div class="cinfo"><small>A Coroa Cativa</small><h2>Do Outro Lado do Mar</h2>${CC_TEXT.end.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    this.modal(n);
    this.g.saves.save();
  }

  // ======================================================================== rastreador e diário
  track(): [string, { text: string; done: boolean }[]] | null {
    if (this.stage === 'idle') return null;
    if (this.stage === 'done') return ['A Coroa Cativa', [{ text: 'A capitânia partiu — continua em “Do Outro Lado do Mar”', done: true }]];
    const st = CC_STAGES[this.stage];
    const steps: { text: string; done: boolean }[] = [{ text: st.goal, done: false }];
    if (this.stage === 'prepare') steps.push({ text: `Frota do falcão em ${fmt(this.left)}`, done: false });
    if (this.stage === 'repel') {
      const all = this.alive();
      steps.push({ text: `Invasores em terra: ${this.ashore(all).length}`, done: false });
      if (this.lossT > 0) steps.push({ text: `Aldeia sem defensores! (${Math.ceil(CAPTIVE.lossT - this.lossT)} s)`, done: false });
    }
    if (this.stage === 'siege') steps.push({ text: this.wave === 0 ? `Ataque por terra em ${fmt(this.siegeT)}` : `Onda ${this.wave}/${CAPTIVE.siegeWaves.length} · inimigos ${this.alive('siege').length}`, done: false });
    if (this.stage === 'counter') steps.push({ text: `Guarnição na aldeia: ${this.alive('garrison').length}`, done: false });
    if (this.stage === 'prisoners') steps.push({ text: 'Toque na tenda do almirante', done: false });
    if (this.stage === 'crossing') {
      const f = this.flag;
      steps.push({ text: `A bordo: ${f?.ship.aboard.length ?? 0} tropas, ${this.aboardHorse.size} cavalos, ${this.provisions} provisões`, done: false });
      steps.push({ text: 'Toque na capitânia para embarcar e partir', done: false });
    }
    return [st.title, steps];
  }
  journalRows(row: (label: string, sub: string, fn: () => void) => void) {
    if (this.scroll) row('Ultimato do falcão', 'O pergaminho do irmão de Ravian', () => this.showUltimatum());
    if (this.routeKnown) row('Carta de bordo', 'A rota para o Porto do Falcão', () => this.showChart());
  }

  // ======================================================================== salvamento
  serialize() {
    if (this.stage === 'idle' && !this.custody) return undefined;
    const r1 = (v: number) => Math.round(v * 10) / 10;
    const fleet = this.fleet.filter((f) => f.ship.state === 'ok').map((f) => ({
      role: f.role, cls: f.ship.spec.cls, x: r1(f.ship.x), z: r1(f.ship.z), h: Math.round(f.ship.heading * 1000) / 1000, hp: Math.round(f.ship.hp), dock: f.dock, anchored: f.anchored || (!!f.op && f.op.phase === 'concluído'),
      // tropas do falcão a bordo (tipo, variante, vida) — as do reino vão por nome e posto
      inv: f.ship.aboard.filter((a) => (a.unit as Unit).faction === 'invaders').map((a) => ({ k: (a.unit as Soldier).kind, v: (a.unit as Unit).avatar.variant, hp: Math.round((a.unit as Unit).hp), slot: a.slot })),
      own: f.ship.aboard.filter((a) => (a.unit as Unit).faction === 'kingdom').map((a) => ({ n: (a.unit as Unit).name, x: r1((a.unit as Unit).pos.x), z: r1((a.unit as Unit).pos.z), slot: a.slot })),
    }));
    // em terra (ou no meio da rampa: voltam ao pé da rampa)
    const inv = [...this.inv].filter(([s]) => !s.dead && !s.carrier).map(([s, role]) => ({ k: s.kind, v: s.avatar.variant, x: r1(s.pos.x), z: r1(s.pos.z), hp: Math.round(s.hp), role, hold: !!s.hold }));
    const horses = [...this.aboardHorse].map(([slot, u]) => ({ n: u.name, x: r1(u.pos.x), z: r1(u.pos.z), slot }));
    return {
      stage: this.stage, custody: this.custody, scroll: this.scroll, wait: this.wait, left: Math.round(this.left * 10) / 10, route: this.route, routeKnown: this.routeKnown, dealt: this.dealt,
      captured: this.captured, departed: this.departed, next: this.nextChapter, provisions: this.provisions, warned: this.warned, siegeT: this.siegeT, wave: this.wave, waveT: this.waveT, since: this.sinceLaunch, counterSent: this.counterSent,
      cell: this.cellSpot, tent: this.tent ? { x: this.tent.x, z: this.tent.z, yaw: this.tent.yaw } : null, refuge: !!this.refuge, camp: this.camp ? { x: this.camp.x, z: this.camp.z, yaw: this.camp.yaw } : null,
      fleet, inv, horses, voyage: this.voyage,
    };
  }

  /** depois que unidades e navios do reino foram recriados (Save): reconstrói a cena do capítulo */
  private restoring = false;
  async load(d: ReturnType<CaptiveCrown['serialize']>) {
    if (!d) return;
    this.restoring = true;
    try {
      await this.loadInner(d);
    } finally {
      this.restoring = false;
    }
  }
  private async loadInner(d: NonNullable<ReturnType<CaptiveCrown['serialize']>>) {
    Object.assign(this, {
      stage: d.stage, custody: d.custody, scroll: d.scroll, wait: d.wait, left: d.left, route: d.route, routeKnown: d.routeKnown, dealt: d.dealt, captured: d.captured, departed: d.departed,
      nextChapter: d.next, provisions: d.provisions, warned: d.warned ?? [], siegeT: d.siegeT, wave: d.wave, waveT: d.waveT, sinceLaunch: d.since ?? 0, voyage: d.voyage ?? [], counterSent: d.counterSent ?? false,
    });
    this.takenBerths = [];
    this.cellSpot = d.cell;
    if (!(await this.ensure())) return;
    const g = this.g;
    if (this.custody) this.setupCustody();
    if (d.refuge) this.buildRefuge();
    if (d.camp) {
      this.camp = this.place('tenda', d.camp.x, d.camp.z, d.camp.yaw);
      const bp = this.at(this.camp, 'estampante');
      this.place('estandarte', bp.x, bp.z, d.camp.yaw, undefined, false);
    }
    if (d.tent) {
      this.cellSpot = d.cell;
      const keep = this.freeSpot;
      this.freeSpot = () => d.tent;
      this.pitchTent();
      this.freeSpot = keep;
    }
    if (this.stage === 'repel' || this.stage === 'retreat' || this.stage === 'siege' || this.stage === 'counter' || this.stage === 'prisoners' || this.stage === 'crossing') g.kc.trader.hold = true;
    for (const fs of d.fleet) {
      const s = g.naval.spawn(fs.cls as CcShipClass, this.captured && fs.role === 'flagship' ? 'kingdom' : 'invaders', fs.x, fs.z, fs.h, fs.role === 'flagship' ? 'Capitânia do Falcão' : fs.role === 'landing' ? 'Desembarque' : 'Escolta do Falcão');
      s.hp = fs.hp;
      const f: FleetShip = { ship: s, role: fs.role as Role, op: null, dock: null, slideT: 0, from: null, ramp: null, anchored: fs.anchored };
      this.fleet.push(f);
      if (fs.role === 'flagship') {
        s.minHp = s.spec.hp * CAPTIVE.flagshipMinHp;
        if (this.captured) this.flip(s);
        else if (this.stage === 'repel') this.deckNpcs(s);
      }
      s.root.updateMatrixWorld(true);
      for (const e of fs.inv) {
        const sl = s.model.slots[e.slot];
        if (!sl) continue;
        const so = this.spawnInv(e.k as SoldierKind, s.x, s.z, e.v as CharacterVariant, fs.role === 'flagship' ? 'crew' : 'land');
        so.hp = e.hp;
        so.carrier = { obj: s.root, local: sl.pos.clone(), yaw: sl.yaw };
        s.aboard.push({ unit: so, slot: e.slot });
      }
      if (fs.role === 'flagship') {
        if (fs.dock === 'docked' || fs.dock === 'slide') this.docked(f, true);
        else if (fs.dock === 'approach') this.sail(f);
        for (const e of fs.own) {
          const u = this.findOwn(e);
          const sl = s.model.slots[e.slot];
          if (!u || !sl) continue;
          u.carrier = { obj: s.root, local: sl.pos.clone(), yaw: sl.yaw };
          s.aboard.push({ unit: u, slot: e.slot });
        }
        for (const e of d.horses) {
          const u = this.findOwn(e);
          const p = s.model.horseSlots?.[e.slot];
          if (!u || !p) continue;
          u.carrier = { obj: s.root, local: p.clone(), yaw: 0 };
          this.aboardHorse.set(e.slot, u);
        }
      } else if (!fs.anchored && fs.inv.length && this.stage === 'repel') {
        // desembarque interrompido pelo salvamento: recomeça da aproximação
        this.startLanding(f, fs.role === 'escort' ? 2 : this.fleet.filter((o) => o.role === 'landing').length - 1);
      }
    }
    for (const e of d.inv) {
      const q = g.nav.nearestFree(e.x, e.z, 8) ?? new THREE.Vector2(e.x, e.z);
      const s = this.spawnInv(e.k as SoldierKind, q.x, q.y, e.v as CharacterVariant, e.role as InvRole);
      s.hp = e.hp;
      if (e.role === 'garrison') this.occupy(s);
      else if (e.hold) s.hold = s.pos.clone();
      else if (e.role === 'land' || e.role === 'crew') this.landed(s);
      else if (e.role === 'siege' && this.wave > 0) this.attack([s]);
    }
    if (this.captured) this.showCrates();
    this.campaign.refreshTracker();
  }
  private findOwn(e: { n: string; x: number; z: number }) {
    let best: Unit | null = null, bd = 4;
    for (const u of this.g.units.units) {
      if (u.dead || u.faction !== 'kingdom' || u.name !== e.n || u.carrier) continue;
      const dd = Math.hypot(u.pos.x - e.x, u.pos.z - e.z);
      if (dd < bd) {
        bd = dd;
        best = u;
      }
    }
    return best;
  }

  // ======================================================================== testes (`__game.campaign.captive`)
  /** encurta o prazo atual (só testes) */
  setDeadline(s: number) {
    this.left = s;
  }
  /** pula a espera do ultimato (só testes) */
  forceUltimatum() {
    this.wait = 0.01;
  }
}

/** prazo de teste: `?prazo=<s>` (o valor normal do jogo não muda) */
/** teste: `?inicio=<s>` encurta a espera entre o fim da Coroa da Serra e o ultimato */
function testStart(): number | null {
  const v = new URLSearchParams(location.search).get('inicio');
  return v && +v > 0 ? +v : null;
}
function testDeadline(): number | null {
  const v = new URLSearchParams(location.search).get('prazo');
  return v && +v > 0 ? +v : null;
}
function fmt(s: number) {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function walk(u: Unit) {
  const p = (u as Soldier).prefix;
  return p ? `${p}Walk` : 'walk';
}
function segDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const abx = b.x - a.x, abz = b.z - a.z;
  const L = abx * abx + abz * abz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / L));
  return Math.hypot(a.x + abx * t - p.x, a.z + abz * t - p.z);
}
/** atraso em tempo de simulação (pausa com o jogo) */
function setTimeoutSim(g: Game, s: number, fn: () => void) {
  const t = { left: s, fn };
  (g as unknown as { simTimers?: { left: number; fn: () => void }[] }).simTimers ??= [];
  (g as unknown as { simTimers: { left: number; fn: () => void }[] }).simTimers.push(t);
}
/** avança os atrasos de simulação (chamado pela campanha) */
export function tickSimTimers(g: Game, dt: number) {
  const list = (g as unknown as { simTimers?: { left: number; fn: () => void }[] }).simTimers;
  if (!list?.length) return;
  for (let i = list.length - 1; i >= 0; i--) {
    list[i].left -= dt;
    if (list[i].left <= 0) {
      const t = list.splice(i, 1)[0];
      t.fn();
    }
  }
}
export type { Worker };
