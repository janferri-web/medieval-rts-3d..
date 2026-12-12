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
import { SEA_TEXT } from './FalconSea';
import { FALCON } from '../world/FalconIsle';
import { travelTo } from '../world/Region';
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
  /** levando a força de ataque à praia norte (a capitânia volta ao píer depois) */
  north?: boolean;
  /** vigia do desembarque: tempo parado sem rota e tentativas */
  stuckT?: number;
  tries?: number;
  /** retirando-se para o mar aberto (sai de cena fora da vista da câmera) */
  leaving?: boolean;
  leaveT?: number;
}
/**
 * papéis dos invasores: `land`/`crew` desembarcando e atacando; `garrison` ocupa a aldeia; `migrant`
 * a caminho da capitânia; `assault` rumo à Aldeia da Areia; `areia` ocupa a Aldeia da Areia
 */
type InvRole = 'land' | 'crew' | 'garrison' | 'migrant' | 'assault' | 'areia';
type Flags = { noRaze?: boolean; settled?: boolean; quest?: boolean };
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
const _pm = new THREE.Matrix4();
const _fr = new THREE.Frustum();
const _sph = new THREE.Sphere();

/**
 * "A Coroa Cativa" (modo Rei, depois da Coroa da Serra): Ravian preso numa cela junto ao Salão Real,
 * o ultimato do irmão dele (prazo de ~30 min de jogo ativo, salvo), a frota do falcão (capitânia,
 * navios de desembarque e a escolta do rei, sem canhões) que desembarca pelas rampas dos modelos, duas
 * rotas (vitória no Porto / aldeia ocupada → rendição ou ataque à Aldeia da Areia → contra-ataque), o
 * rei que foge na escolta, prisioneiros (interrogatório, carta de bordo revelada uma vez), o cofre de
 * guerra e a capitânia capturada, que o jogador carrega e faz partir. Os modelos `cc` e os quatro
 * personagens só carregam quando o capítulo começa.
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
  private sinceLaunch = 0;
  /** aldeia / Aldeia da Areia ocupadas pelo falcão */
  villageLost = false;
  areiaLost = false;
  /** produção entregue enquanto a aldeia estava ocupada (foi para o falcão) */
  tribute = 0;
  /** contadores (s de jogo ativo): mensagem do almirante, embarque, queda da Areia, recuo à serra */
  private offerT = 0;
  private migT = 0;
  private boarding = false;
  private areiaT = 0;
  private serraT = 0;
  private alliesSent = false;
  private counterSent = false;
  /** força de ataque: reunida na praia norte (s desde o primeiro desembarque) / já em marcha */
  private rallyT = 0;
  private marched = false;
  /** o rei do falcão fugiu na escolta (uma vez) */
  kingFled = false;
  /** cofre de guerra entregue (uma vez, nunca de novo ao recarregar) */
  rewarded = false;
  /** prisioneiros feitos (rendidos em terra e tripulação da capitânia) */
  captives = 0;
  /** interrogatório: assuntos já revelados (relatório no diário) */
  intel: string[] = [];
  private checkT = 0;
  kit: WindKit | null = null;
  private loading: Promise<boolean> | null = null;
  readonly fleet: FleetShip[] = [];
  readonly inv = new Map<Soldier, InvRole>();
  private npcs: Npc[] = [];
  private objs: THREE.Object3D[] = [];
  cell: (Placed & { ravian: Npc | null }) | null = null;
  tent: Placed | null = null;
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
      case 'occupied':
      case 'migrate':
      case 'areia':
      case 'serra':
      case 'counter':
        if (tick) this.tickOccupation(0.5);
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
    // ilustrações: frota (invasão/ocupação), Portão do Sol (Aldeia da Areia), refúgio da serra,
    // travessia de barco (contra-ataque), almirante (prisioneiros), carta (travessia)
    const art =
      st === 'areia' ? 'campaign/rp_m06_a_queda_ravian.jpg'
      : st === 'serra' ? 'campaign/rp_m03_o_rei_perdido.jpg'
      : st === 'counter' ? 'campaign/rp_m01_a_outra_margem.jpg'
      : st === 'prisoners' ? CAPTIVE.art.admiral
      : st === 'crossing' ? CAPTIVE.art.chart
      : CAPTIVE.art.fleet;
    const n = el('div', 'ccard', `<div class="cart"><img src="${art}" alt=""></div><div class="cinfo"><small>A Coroa Cativa</small><h2>${s.title}</h2>${extra.map((p) => `<p>${p}</p>`).join('')}<p><b>${s.goal}</b></p><div class="cbtns"></div></div>`);
    this.modal(n, after);
  }

  // ======================================================================== frota
  private async launch() {
    if (this.stage !== 'prepare') return;
    // cópia de antes da invasão (a rendição volta a ela, com alguns minutos de prazo)
    this.left = CAPTIVE.retryLeft;
    this.g.saves.snapshot('cc_pre');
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
      const f: FleetShip = { ship: s, role, op: null, dock: null, slideT: 0, from: null, ramp: null, anchored: false, north: false };
      this.fleet.push(f);
      return f;
    };
    const flag = spawn('cc_flagship', 'Capitânia do Falcão', 'flagship');
    flag.ship.minHp = flag.ship.spec.hp * CAPTIVE.flagshipMinHp;
    const l1 = spawn('cc_landing', 'Desembarque I', 'landing');
    const l2 = spawn('cc_landing', 'Desembarque II', 'landing');
    const es = spawn('cc_escort', 'Escolta do Falcão', 'escort');
    es.ship.minHp = es.ship.spec.hp * CAPTIVE.escortMinHp;
    this.board(flag.ship, Array(CAPTIVE.flagshipCrew).fill('swordsman'), 'cc_marinheira', 'crew');
    this.board(l1.ship, CAPTIVE.landingTroops, 'cc_infantaria', 'land');
    this.board(l2.ship, CAPTIVE.landingTroops, 'cc_infantaria', 'land');
    // escolta = navio do rei: a guarda fica no convés, ao largo (não desembarca nem conta na batalha)
    this.board(es.ship, CAPTIVE.escortTroops, 'cc_marinheira', 'land');
    this.royalGuard(es);
    // almirante e piloto no tombadilho da capitânia (figurantes presos ao convés)
    this.deckNpcs(flag.ship);
    this.startLanding(l1, 0);
    this.startLanding(l2, 1);
    this.watch(es);
    this.sail(flag);
    g.sfx.chime();
    g.kc.toasts.say(CC_TEXT.arrival, 'ship', true);
    this.campaign.refreshTracker();
    this.showStageCard('repel');
    g.saves.save();
  }

  /** a guarda do rei, no convés da escolta: fora da contagem da batalha */
  private royalGuard(f: FleetShip) {
    for (const a of f.ship.aboard) this.inv.delete(a.unit as Soldier);
  }
  /**
   * a escolta do rei fica ao largo, perto da entrada da baía e fora do canal da frota (a reta da
   * chegada ao Porto e às praias): no caminho, a capitânia se arrastava minutos atrás dela
   */
  private watch(f: FleetShip) {
    const p = this.port.pos, st = CAPTIVE.fleetStart, nav = this.g.naval.nav;
    const dx = p.x - st.x, dz = p.z - st.z, L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    let w: THREE.Vector2 | null = null;
    search: for (const along of [0.25, 0.15, 0.35])
      for (const side of [70, -70, 55, -55, 90, -90]) {
        const x = st.x + ux * L * along - uz * side, z = st.z + uz * L * along + ux * side;
        const q = nav.nearestOk(x, z, f.ship.spec, 12);
        if (!q) continue;
        // longe da reta de chegada (distância ao segmento entrada → Porto)
        const t = Math.max(0, Math.min(1, ((q.x - st.x) * ux + (q.y - st.z) * uz) / L));
        if (Math.hypot(st.x + ux * L * t - q.x, st.z + uz * L * t - q.y) < 40) continue;
        w = q;
        break search;
      }
    f.anchored = true;
    if (w) f.ship.goTo(w.x, w.y, undefined, 8);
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
    // só caçam soldados: nunca edifícios nem trabalhadores
    (s as unknown as Flags).quest = true;
    (s as unknown as Flags).noRaze = true;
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
  shoreBerth(ship: Ship, target: THREE.Vector3) {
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
  private startLanding(f: FleetShip, i: number, north = false) {
    const g = this.g;
    const target = (k: number) => (north ? this.northTarget(k) : this.beachTarget(k));
    let op: LandingOp | null = null;
    for (let k = i; k < i + 5 && !op; k++) {
      const b = f.ship.model.gangway ? this.shoreBerth(f.ship, target(k)) : null;
      if (!b) continue;
      this.takenBerths.push(new THREE.Vector2(b.tip.x, b.tip.z));
      const site = { anchor: b.ap, beach: new THREE.Vector2(b.tip.x, b.tip.z), facing: b.h };
      op = new LandingOp(f.ship, site, g.naval, g.naval.mats.wood, (u) => this.landed(u as Soldier));
      op.berth = { x: b.x, z: b.z, h: b.h, side: b.side };
    }
    if (!op) {
      // sem rampa possível: praia comum (prancha ou bote)
      let site = null;
      for (let k = i; k < i + 5 && !site; k++) site = g.naval.nav.landingSite(target(k), f.ship.spec, this.avoid(f.ship));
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
      if (this.inv.get(u) === 'assault') {
        // praia norte: reúnem-se na praia e marcham juntos (antes, chegavam ao portão um a um)
        if (!this.marched) {
          u.hold = u.pos.clone();
          this.rallyT ||= 1;
          return;
        }
        const gp = this.gatePoint();
        u.march = new THREE.Vector3(gp.x + (Math.random() - 0.5) * 12, 0, gp.z + (Math.random() - 0.5) * 12);
        u.moveTo(u.march.x, u.march.z, undefined, { clip: `${u.prefix}Walk`, speed: u.walkSpeed });
        return;
      }
      if (this.route === 'defeat') {
        // a aldeia já caiu: quem ainda desembarca reforça a guarnição (sem arrasar as casas)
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
    if (f.leaving) return this.tickLeave(f, dt);
    // escolta do rei batida (bandeira arriada): foge com o rei, sem deixar ninguém no meio da rampa
    if (f.role === 'escort' && s.alive && s.struck && !this.captured && !(f.op && f.op.inTransit > 0)) {
      this.kingFlee(f);
      return;
    }
    // desembarque sem rota até a praia (navio parado, ainda aproximando): tenta outra praia; depois de 3, desiste
    if (f.op && f.op.phase === 'aproximando' && !s.navigating && s.alive) {
      f.stuckT = (f.stuckT ?? 0) + dt;
      if (f.stuckT > 20) {
        f.stuckT = 0;
        f.tries = (f.tries ?? 0) + 1;
        f.op.dispose();
        f.op = null;
        if (f.tries <= 3) this.startLanding(f, 1 + f.tries * 2, !!f.north);
        if (!f.op) {
          f.anchored = true;
          if (f.north && f.role === 'flagship') {
            f.north = false;
            this.sail(f);
          }
        }
      }
    } else f.stuckT = 0;
    if (f.op && f.op.phase === 'concluído' && f.op.inTransit <= 0) {
      f.op.dispose();
      f.op = null;
      f.anchored = true;
      // a capitânia deixou a força na praia norte e volta ao píer do Porto
      if (f.north && f.role === 'flagship' && s.alive) {
        f.north = false;
        f.anchored = false;
        this.sail(f);
      }
      f.north = false;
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
    // ocupação: nenhum soldado do reino na aldeia com invasores em terra (morreram ou cruzaram o lago)
    if (land.length >= 3 && this.kingdomNear(hp.x, hp.z, CAPTIVE.lossR) === 0) this.lossT += dt;
    else this.lossT = Math.max(0, this.lossT - dt * 2);
    if (this.lossT >= CAPTIVE.lossT) return this.occupyVillage();
    this.hunt(land, hp, CAPTIVE.lossR);
    this.alarm(land, hp);
    // vitória: ninguém do falcão em terra nem descendo; quem ficou a bordo depois do desembarque se rende
    const fs = this.flag;
    const crewDocked = fs?.dock === 'docked' || !fs?.ship.alive;
    // os últimos dispersos (≤ 2) largam as armas quando o reino domina claramente a aldeia
    // (pelo menos o dobro deles na aldeia; antes exigia 6, e um invasor perdido segurava a batalha para sempre)
    const stragglers = land.length <= 2 && this.sinceLaunch > 240 && this.kingdomNear(hp.x, hp.z, CAPTIVE.lossR) >= Math.max(2, land.length * 2);
    if ((!land.length || stragglers) && !inTransit && crewDocked && (aboard === 0 || this.sinceLaunch > 240) && this.sinceLaunch > 20) this.victory();
    this.campaign.refreshTracker();
  }
  /**
   * invasores em terra que chegaram ao objetivo (ou ficaram sem alvo) vão atrás das tropas do reino
   * mais próximas dele — sem isso, defensores parados nos postos e invasores parados no Salão
   * empatavam. Só soldados: quem cruzou o lago (fora do raio) não é perseguido.
   */
  private stall = new WeakMap<Soldier, { x: number; z: number; t: number }>();
  private hunt(land: Soldier[], home: THREE.Vector3, maxR: number) {
    const king = this.kingdomSoldiers().filter((u) => Math.hypot(u.pos.x - home.x, u.pos.z - home.z) < maxR);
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
      // travado num alvo distante (sem caminho até ele) por 12 s: larga e volta à marcha
      if (s.target && st.t >= 12 && s.target.aimPoint(_w).distanceTo(s.pos) > 6) {
        st.t = 0;
        s.target = null;
        s.march = null;
      }
      // em luta: segue; marchando: segue a marcha
      if (s.target || (s.march && s.march.distanceTo(s.pos) > 6)) continue;
      let best: Unit | null = null, bd = 180;
      for (const u of king) {
        const d = Math.hypot(u.pos.x - s.pos.x, u.pos.z - s.pos.z);
        if (d < bd) (bd = d), (best = u);
      }
      if (!best && !s.march) {
        // ninguém do reino por perto: volta a marchar sobre o objetivo
        s.march = new THREE.Vector3(home.x, 0, home.z + 8);
        s.moveTo(home.x, home.z + 8, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
        continue;
      }
      if (!best || (s.march && s.march.distanceTo(best.pos) < 5)) continue;
      s.target = null;
      s.hold = null;
      s.march = best.pos.clone();
      s.moveTo(best.pos.x, best.pos.z, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
    }
  }
  /**
   * alarme na aldeia: soldado do reino parado no posto (sem ordem em curso) sai ao encontro do invasor
   * em terra mais próximo a até `alarmR` m — antes só reagia ao alcance de visão (~22 m) e os grupos
   * eram batidos um a um. O posto (`hold`) fica: vencida a luta, ele volta.
   */
  private alarm(land: Soldier[], hp: THREE.Vector3) {
    if (!land.length) return;
    for (const u of this.kingdomSoldiers()) {
      if (u.target || u.moving || u.dead || Math.hypot(u.pos.x - hp.x, u.pos.z - hp.z) > CAPTIVE.lossR) continue;
      let best: Soldier | null = null, bd = CAPTIVE.alarmR;
      for (const s of land) {
        const d = Math.hypot(s.pos.x - u.pos.x, s.pos.z - u.pos.z);
        if (d < bd) (bd = d), (best = s);
      }
      if (best) u.target = best;
    }
  }
  get flag() {
    return this.fleet.find((f) => f.role === 'flagship') ?? null;
  }

  private victory() {
    if (this.route) return;
    this.route = 'victory';
    // os dispersos em terra largam as armas e são levados presos (antes caíam mortos de uma vez)
    this.yieldUnits(this.ashore(), this.quay());
    this.capture();
    this.g.sfx.chime();
    this.showStageCard('prisoners', [...CC_TEXT.victory, this.fledText()], () => this.rewardCard(() => this.focusTent()));
    this.g.saves.save();
  }

  // ======================================================================== ocupação → rendição ou guerra no norte
  /**
   * A aldeia ficou sem soldados do reino: o falcão ocupa (não queima casas nem fere trabalhadores) e
   * não persegue quem cruzou o lago. As entregas passam a ir para o ocupante até a aldeia ser retomada.
   */
  private occupyVillage() {
    if (this.route) return;
    this.route = 'defeat';
    this.stage = 'occupied';
    this.villageLost = true;
    for (const s of this.ashore()) this.occupy(s);
    this.offerT = CAPTIVE.offerDelay;
    this.divert();
    // Ravian sai da cela antes de o falcão chegar a ela
    if (this.cell?.ravian) {
      this.dropNpc(this.cell.ravian);
      this.cell.ravian = null;
      this.g.kc.toasts.say(CC_TEXT.ravianMoved, 'crown', true);
    }
    this.campaign.refreshTracker();
    this.showStageCard('occupied', CC_TEXT.occupied);
    this.g.saves.save();
  }
  /** invasor que se instala (guarnição da aldeia ou da Aldeia da Areia): fica em posto, não assusta trabalhadores */
  private occupy(s: Soldier, role: InvRole = 'garrison') {
    this.inv.set(s, role);
    const f = s as unknown as Flags;
    f.noRaze = true;
    f.settled = true;
    s.march = null;
    s.target = null;
    s.hold = s.pos.clone();
  }
  /** entregas no Salão/Porto/armazém: para o falcão enquanto a aldeia estiver ocupada */
  private divert() {
    this.g.kc.economy.divert = this.villageLost ? (_r, n) => (this.tribute += n) : null;
  }
  /** ponto de reunião diante do Portão do Sol (do lado de fora) */
  private gatePoint() {
    const G = this.gate();
    return new THREE.Vector3(G.x + G.ox * 12, 0, G.z + G.oz * 12);
  }
  /** Portão do Sol: centro e direção para fora (da Coroa da Serra) */
  private gate() {
    const Z = this.campaign.capital.zone;
    return Z ? { x: Z.gx, z: Z.gz, ox: Z.ox, oz: Z.oz } : { x: 56.7, z: -855.6, ox: 0, oz: 1 };
  }
  private kingdomSoldiers() {
    return this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && !u.transfer && !(u as unknown as Flags).quest) as Soldier[];
  }
  /** ordem de marcha (cavalaria pela própria condução) */
  private orderTo(u: Soldier, x: number, z: number, run = false) {
    const q = this.g.nav.nearestFree(x, z, 12) ?? new THREE.Vector2(x, z);
    u.target = null;
    u.march = null;
    u.hold = new THREE.Vector3(q.x, 0, q.y);
    if (u instanceof Rider) return this.g.kc.recruit.cavalry.moveRider(u, u.hold.clone());
    u.moveTo(q.x, q.y, undefined, { clip: `${u.prefix}${run ? 'Run' : 'Walk'}`, speed: run ? u.runSpeed : u.walkSpeed });
  }

  private tickOccupation(dt: number) {
    const hp = this.hallPos(), gp = this.gatePoint();
    // quem ainda descia a rampa quando a aldeia caiu (ou voltou assim do salvamento) entra na guarnição
    for (const s of [...this.alive('land'), ...this.alive('crew')]) if (!s.carrier && !s.transfer) this.occupy(s);
    this.holdArea('garrison', hp, 50, 8);
    this.defend('garrison', hp);
    this.holdArea('areia', gp, 45, 0);
    this.defend('areia', gp);
    if (this.villageLost && !this.alive('garrison').length && !this.alive('migrant').length) {
      this.villageLost = false;
      this.divert();
      this.g.kc.toasts.say(CC_TEXT.villageBack, 'crown', true);
    }
    if (this.areiaLost && !this.alive('areia').length) {
      this.areiaLost = false;
      this.g.kc.toasts.say(CC_TEXT.areiaBack, 'crown', true);
    }
    switch (this.stage) {
      case 'occupied':
        if ((this.offerT -= dt) <= 0 && !this.busy && !this.campaign.hasModal) this.offer();
        break;
      case 'migrate':
        this.tickMigrate(dt);
        break;
      case 'areia':
        this.tickAreia(dt, gp);
        break;
      case 'serra':
        if ((this.serraT -= dt) <= 0) this.serraReady();
        break;
    }
    // fim: nenhum invasor em terra nem a caminho dela → a capitânia é tomada
    const all = this.alive();
    const landing = this.fleet.some((f) => f.op && f.op.phase !== 'concluído') || all.some((s) => s.transfer) || this.queue.some((q) => this.inv.has(q.u as Soldier));
    const sailing = all.some((s) => s.carrier && this.inv.get(s) === 'assault');
    if (!all.some((s) => !s.carrier) && !landing && !sailing && this.stage !== 'serra') this.retaken();
    this.campaign.refreshTracker();
  }

  // ------------------------------------------------------------------ mensagem do almirante
  private offer() {
    this.offerT = 1e9;
    const n = el(
      'div',
      'cletter',
      `<div class="cportrait"><img src="${CAPTIVE.art.admiral}" alt="Almirante"></div>
<div class="cparch"><p class="cgreet">${CC_TEXT.offerTitle}</p>${CC_TEXT.offer.map((p) => `<p>${p}</p>`).join('')}<p class="csign">— o almirante do falcão</p><div class="cbtns"></div></div>`,
    );
    let answered = false;
    this.busy = true;
    const close = this.campaign.open(n, () => {
      this.busy = false;
      // fechada sem resposta (Voltar): o arauto volta a perguntar daqui a pouco
      if (!answered) this.offerT = 30;
    });
    const yes = el('button', 'tbtn', CC_TEXT.yieldBtn);
    yes.onclick = () => {
      answered = true;
      close();
      this.surrender();
    };
    const no = el('button', 'tbtn primary', CC_TEXT.refuseBtn);
    no.onclick = () => {
      answered = true;
      close();
      this.refuse();
    };
    n.querySelector('.cbtns')!.append(yes, no);
  }
  /** rendição aceita: derrota do capítulo → volta ao salvamento de antes da invasão */
  private surrender() {
    const n = el('div', 'ccard', `<div class="cart"><img src="${CAPTIVE.art.fleet}" alt=""></div><div class="cinfo"><small>A Coroa Cativa</small><h2>Derrota</h2>${CC_TEXT.yielded.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    this.modal(n, () => {
      // o fechamento do cartão volta o histórico (Voltar do Android); recarregar logo em seguida seria
      // cancelado por essa navegação — o salvamento é restaurado um instante depois
      if (this.g.saves.hasSnapshot('cc_pre')) {
        setTimeout(() => this.g.saves.restoreSnapshot('cc_pre'), 400);
        return;
      }
      // sem a cópia de antes da invasão (salvamento antigo): o arauto espera outra resposta
      this.g.kc.toasts.say('Não há salvamento de antes da invasão — a guerra continua', 'close', true);
      this.offerT = 60;
    }, 'Voltar ao salvamento');
  }
  private refuse() {
    this.stage = 'migrate';
    this.migT = CAPTIVE.migrateDelay;
    this.boarding = false;
    this.g.sfx.chime();
    this.showStageCard('migrate', [CC_TEXT.refused]);
    this.campaign.refreshTracker();
    this.g.saves.save();
  }

  // ------------------------------------------------------------------ migração pelos navios
  private tickMigrate(dt: number) {
    this.migT -= dt;
    if (!this.boarding) {
      if (this.migT <= 0) this.startMigration();
      return;
    }
    // embarque pelo píer (um por vez na rampa); acabou a fila ou o tempo → a frota parte
    const m = this.alive('migrant');
    if (!m.length || (this.migT <= 0 && !m.some((s) => s.transfer))) this.sailNorth();
  }
  /** parte da guarnição (os mais perto do cais) embarca na capitânia pelo píer do Porto */
  private startMigration() {
    const f = this.flag;
    this.boarding = true;
    this.migT = CAPTIVE.boardTimeout;
    if (!f?.ship.alive || f.dock !== 'docked' || !f.ramp) return this.sailNorth();
    const q = this.quay();
    const gar = this.alive('garrison').filter((s) => !s.carrier && !s.transfer);
    gar.sort((a, b) => a.pos.distanceTo(q) - b.pos.distanceTo(q));
    const free = this.troopSlots(f.ship);
    const go = gar.slice(0, Math.max(0, Math.min(gar.length - CAPTIVE.garrisonKeep, free.length)));
    go.forEach((s, i) => {
      this.inv.set(s, 'migrant');
      (s as unknown as Flags).settled = false;
      this.queue.push({ u: s, dir: 'in', slot: free[i], horse: false });
      this.toFoot(s, q, i);
    });
    this.g.kc.toasts.say(CC_TEXT.migrate, 'ship', true);
    this.g.saves.save();
  }
  /** a frota cruza o lago: capitânia com a força embarcada + navios de desembarque com quem ficou a bordo */
  private sailNorth() {
    this.boarding = false;
    // quem não chegou à rampa fica na guarnição
    for (const s of this.alive('migrant')) {
      if (s.carrier || s.transfer) continue;
      const k = this.queue.findIndex((q) => q.u === s);
      if (k >= 0) this.queue.splice(k, 1);
      this.occupy(s);
    }
    let n = 0;
    const f = this.flag;
    if (f?.ship.alive && f.ship.aboard.some((a) => this.inv.get(a.unit as Soldier) === 'assault')) {
      f.ramp?.close();
      f.ramp = null;
      f.dock = null;
      f.north = true;
      f.anchored = false;
      this.startLanding(f, n++, true);
    }
    let need = CAPTIVE.areiaForce - this.alive('assault').length;
    for (const o of this.fleet) {
      // a escolta do rei não entra no ataque
      if (o.role !== 'landing' || !o.ship.alive || o.op || o.leaving) continue;
      if (need > 0 && !o.ship.aboard.length) {
        const kinds = CAPTIVE.landingTroops.slice(0, Math.min(need, o.ship.model.slots.length));
        this.board(o.ship, kinds, 'cc_infantaria', 'assault');
        need -= kinds.length;
      }
      for (const a of o.ship.aboard) if (this.inv.has(a.unit as Soldier)) this.inv.set(a.unit as Soldier, 'assault');
      if (!o.ship.aboard.length) continue;
      o.anchored = false;
      o.north = true;
      this.startLanding(o, n++, true);
    }
    this.stage = 'areia';
    this.areiaT = 0;
    this.spawnAreiaDefenders();
    this.g.sfx.chime();
    this.showStageCard('areia', CC_TEXT.areiaGo);
    this.campaign.refreshTracker();
    this.g.saves.save();
  }
  /** praias do norte (dos dois lados da praia de desembarque da Chapada) */
  private northTarget(i: number) {
    const L = CAPTIVE.northLanding;
    const offs: [number, number][] = [[0, 0], [32, -8], [-32, -8], [56, -16], [-56, -16], [80, -20]];
    const [dx, dz] = offs[i % offs.length];
    return new THREE.Vector3(L.x + dx, 0, L.z + dz);
  }
  /** leais de Branor diante do Portão do Sol (moradores da Aldeia da Areia, uma única vez) */
  private spawnAreiaDefenders() {
    if (this.alliesSent) return;
    this.alliesSent = true;
    const G = this.gate();
    CAPTIVE.allies.forEach((k, i) => {
      const lat = (i - CAPTIVE.allies.length / 2) * 2.2;
      const x = G.x + G.ox * 8 + G.oz * lat, z = G.z + G.oz * 8 - G.ox * lat;
      const s = this.spawnAlly(k, x, z, i);
      if (s) s.hold = s.pos.clone();
    });
  }
  private spawnAlly(k: SoldierKind, x: number, z: number, i: number) {
    const g = this.g;
    const q = g.nav.nearestFree(x, z, 12);
    if (!q) return null;
    const v: CharacterVariant | undefined = k === 'archer' ? undefined : i % 2 ? 'leal_b' : 'leal_a';
    const has = (g.characters as unknown as { has?(v: CharacterVariant): boolean }).has?.(v!);
    const s = g.units.spawnSoldier(k, q.x, q.y, k === 'archer' ? 'Arqueiro vardano' : 'Leal vardano', 'kingdom', has ? v : undefined);
    s.combat = g.combat;
    return s;
  }

  // ------------------------------------------------------------------ ataque à Aldeia da Areia
  private tickAreia(dt: number, gp: THREE.Vector3) {
    // conta só quem está em terra ou num navio que ainda desembarca (o que encalhou a bordo não trava a etapa)
    const as = this.alive('assault').filter((s) => !s.carrier || this.fleet.some((f) => f.op && f.ship.aboard.some((a) => a.unit === s)));
    if (!this.marched && this.rallyT > 0) {
      this.rallyT += dt;
      const landing = as.some((s) => s.carrier || s.transfer);
      if (!landing || this.rallyT > 90) this.march(as.filter((s) => !s.carrier && !s.transfer), gp);
    }
    if (this.marched) this.hunt(as.filter((s) => !s.carrier && !s.transfer), gp, 160);
    const near = as.filter((s) => !s.carrier && Math.hypot(s.pos.x - gp.x, s.pos.z - gp.z) < 40).length;
    if (near >= 2 && this.kingdomNear(gp.x, gp.z, 90) === 0) this.areiaT += dt;
    else this.areiaT = Math.max(0, this.areiaT - dt * 2);
    if (this.areiaT >= CAPTIVE.areiaFallT) return this.areiaFall();
    if (!as.length) this.areiaHeld();
  }
  /** a força reunida na praia marcha junta sobre o Portão do Sol (em fileiras, mesmo passo) */
  private march(list: Soldier[], gp: THREE.Vector3) {
    this.marched = true;
    list.forEach((u, i) => {
      const lat = ((i % 5) - 2) * 2, back = Math.floor(i / 5) * 2.2;
      const x = gp.x + lat, z = gp.z + back * Math.sign(this.gate().oz || 1);
      u.hold = null;
      u.march = new THREE.Vector3(x, 0, z);
      u.moveTo(x, z, undefined, { clip: `${u.prefix}Walk`, speed: u.walkSpeed });
    });
    this.g.kc.toasts.say('A força do falcão marcha da praia norte sobre o Portão do Sol', 'attack', true);
  }
  /** a Aldeia da Areia caiu: os atacantes a ocupam; Branor e os sobreviventes sobem a pé ao refúgio da serra */
  private areiaFall() {
    this.stage = 'serra';
    this.areiaLost = true;
    for (const s of this.alive('assault')) if (!s.carrier) this.occupy(s, 'areia');
    const c = this.campaign.refuge.center, G = this.gate();
    const list = this.kingdomSoldiers().filter((u) => Math.hypot(u.pos.x - G.x, u.pos.z - G.z) < 320);
    list.forEach((u, i) => {
      const a = i * 2.39, r = 4 + (i % 4) * 2;
      this.orderTo(u, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, true);
    });
    this.serraT = CAPTIVE.serraTime;
    this.g.sfx.chime();
    this.showStageCard('serra', CC_TEXT.areiaFell);
    this.campaign.refreshTracker();
    this.g.saves.save();
  }
  /** os leais da serra chegam ao refúgio (vindos da trilha a oeste) e o contra-ataque começa */
  private serraReady() {
    this.stage = 'counter';
    if (!this.counterSent) {
      this.counterSent = true;
      const c = this.campaign.refuge.center;
      CAPTIVE.counterAllies.forEach((k, i) => {
        const s = this.spawnAlly(k, c.x - 34 + (i % 4) * 1.8, c.z + Math.floor(i / 4) * 1.8, i);
        if (s) this.orderTo(s, c.x - 6 + (i % 4) * 1.8, c.z + 4 + Math.floor(i / 4) * 1.8);
      });
    }
    this.g.sfx.chime();
    this.showStageCard('counter', [CC_TEXT.serraReady]);
    this.campaign.refreshTracker();
    this.g.saves.save();
  }
  /** a Aldeia da Areia resistiu: Branor manda os leais à praia norte (o jogador os leva de barco) */
  private areiaHeld() {
    this.stage = 'counter';
    if (!this.counterSent) {
      this.counterSent = true;
      const G = this.gate(), L = CAPTIVE.northLanding;
      CAPTIVE.counterAllies.forEach((k, i) => {
        const s = this.spawnAlly(k, G.x + G.ox * 4 + (i % 4) * 1.8, G.z + G.oz * 4 + Math.floor(i / 4) * 1.8, i);
        if (s) this.orderTo(s, L.x + (i % 4) * 1.8, L.z - 18 - Math.floor(i / 4) * 1.8);
      });
    }
    this.g.sfx.chime();
    this.showStageCard('counter', CC_TEXT.areiaHeld);
    this.campaign.refreshTracker();
    this.g.saves.save();
  }

  // ------------------------------------------------------------------ guarnições
  /** quem se afasta do posto (perseguindo alguém) volta para perto do centro ocupado */
  private holdArea(role: InvRole, c: THREE.Vector3, r: number, dz: number) {
    const g = this.g;
    let i = 0;
    for (const s of this.alive(role)) {
      i++;
      if (s.carrier || s.transfer) continue;
      const d = Math.hypot(s.pos.x - c.x, s.pos.z - c.z);
      const tp = s.target ? s.target.aimPoint(_w) : null;
      const busy = !!tp && Math.hypot(tp.x - c.x, tp.z - c.z) < r + 10;
      if (d < r || busy || (s.hold && Math.hypot(s.hold.x - c.x, s.hold.z - c.z) < 30 && s.moving)) continue;
      const a = i * 2.39, rr = 9 + (i % 3) * 5;
      const q = g.nav.nearestFree(c.x + Math.cos(a) * rr, c.z + dz + Math.sin(a) * rr, 12) ?? new THREE.Vector2(c.x, c.z + dz);
      s.target = null;
      s.march = null;
      s.hold = new THREE.Vector3(q.x, 0, q.y);
      s.moveTo(q.x, q.y, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
    }
  }
  /** a guarnição sai ao encontro das tropas do reino que entram na área; os últimos se rendem */
  private defend(role: InvRole, c: THREE.Vector3) {
    const list = this.alive(role).filter((s) => !s.carrier && !s.transfer);
    if (!list.length) return;
    const king = this.kingdomSoldiers();
    for (const s of list) {
      if (s.target) continue;
      let best: Unit | null = null, bd = 55;
      for (const u of king) {
        const d = Math.hypot(u.pos.x - s.pos.x, u.pos.z - s.pos.z);
        if (d < bd && Math.hypot(u.pos.x - c.x, u.pos.z - c.z) < 90) (bd = d), (best = u);
      }
      if (!best || (s.march && s.march.distanceTo(best.pos) < 5)) continue;
      s.hold = null;
      s.march = best.pos.clone();
      s.moveTo(best.pos.x, best.pos.z, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
    }
    // os últimos (≤ 2) largam as armas quando o reino domina o lugar e vão embora a pé
    if (list.length > 2 || this.kingdomNear(c.x, c.z, 60) < 3) return;
    // presos: na aldeia, levados ao cais; na Aldeia da Areia, para dentro do Portão do Sol
    const G = this.gate();
    this.yieldUnits(list, role === 'areia' ? new THREE.Vector3(G.x - G.ox * 14, 0, G.z - G.oz * 14) : this.quay());
    this.g.kc.toasts.say(role === 'areia' ? 'Os últimos do falcão na Aldeia da Areia se rendem e são feitos prisioneiros' : 'Os últimos homens do falcão na aldeia se rendem e são feitos prisioneiros', 'crown', true);
  }
  /** invasores que largam as armas: andam desarmados até o ponto de guarda e saem de cena como prisioneiros */
  private yieldUnits(list: Soldier[], to: THREE.Vector3) {
    for (const s of list) {
      if (s.dead) continue;
      this.inv.delete(s);
      this.captives++;
      s.faction = 'wind';
      s.target = null;
      s.hold = null;
      s.march = null;
      (s as unknown as { ai: boolean }).ai = false;
      // armas no chão: anda desarmado (passo comum, sem a pose de guarda)
      s.avatar.equip('main', null, 'rightFist');
      s.avatar.equip('shield', null, 'leftArm');
      s.avatar.unequipBow();
      const gone = () => {
        if (!s.dead) this.g.units.remove(s);
      };
      const q = this.g.nav.nearestFree(to.x + (Math.random() - 0.5) * 6, to.z + (Math.random() - 0.5) * 6, 8);
      if (!q || !s.moveTo(q.x, q.y, gone, { clip: 'walk', speed: BALANCE.walkSpeed })) gone();
    }
  }
  /** a escolta foge com o rei: larga o desembarque e ganha o mar aberto (os que estão a bordo vão com ela) */
  private kingFlee(f: FleetShip, quiet = false) {
    if (f.leaving) return;
    this.kingFled = true;
    this.leave(f);
    if (!quiet) {
      this.g.kc.toasts.say(CC_TEXT.kingFlees, 'ship', true);
      this.g.saves.save();
    }
  }
  /** navio do falcão que se retira: sem desembarque, ninguém a bordo conta mais na batalha */
  private leave(f: FleetShip) {
    f.leaving = true;
    f.leaveT = 0;
    f.op?.dispose();
    f.op = null;
    f.ramp?.close();
    f.ramp = null;
    f.anchored = false;
    f.north = false;
    for (const a of f.ship.aboard) this.inv.delete(a.unit as Soldier);
    const ex = this.exitPoint(f.ship);
    if (!f.ship.goTo(ex.x, ex.y, undefined, 12)) f.leaveT = 8;
  }
  /** saída para o mar aberto: além do ponto de chegada da frota, na água navegável mais a leste */
  private exitPoint(s: Ship) {
    const st = CAPTIVE.fleetStart, nav = this.g.naval.nav;
    for (const [dx, dz] of [[56, -40], [40, -20], [20, 0], [0, 0]]) {
      const p = nav.nearestOk(st.x + dx, st.z + dz, s.spec, 24);
      if (p) return p;
    }
    return new THREE.Vector2(st.x, st.z);
  }
  /** chegou ao largo (ou parou): sai de cena só fora da vista da câmera — nunca some diante do jogador */
  private tickLeave(f: FleetShip, dt: number) {
    f.leaveT = (f.leaveT ?? 0) + dt;
    const s = f.ship;
    if (!s.alive) return this.dropShip(f);
    const ex = this.exitPoint(s);
    const there = Math.hypot(s.x - ex.x, s.z - ex.y) < 30 || (!s.navigating && f.leaveT > 8);
    if (!there) return;
    if (!s.navigating) s.throttle = 0;
    if (!this.onScreen(s.x, s.z) || f.leaveT > 600) this.dropShip(f);
  }
  private onScreen(x: number, z: number) {
    const cam = this.g.camera;
    cam.updateMatrixWorld();
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _fr.setFromProjectionMatrix(_pm);
    _v.set(x, 4, z);
    return _fr.intersectsSphere(_sph.set(_v, 18)) && cam.position.distanceTo(_v) < 520;
  }
  private dropShip(f: FleetShip) {
    for (const a of f.ship.aboard) {
      const u = a.unit as Unit;
      this.inv.delete(u as Soldier);
      u.carrier = null;
      if (!u.dead) this.g.units.remove(u);
    }
    f.ship.aboard.length = 0;
    f.ship.root.visible = false;
    this.g.naval.remove(f.ship);
    const i = this.fleet.indexOf(f);
    if (i >= 0) this.fleet.splice(i, 1);
  }
  private fledText() {
    return this.fleet.some((o) => o.role === 'escort') || this.kingFled ? CC_TEXT.kingFled : CC_TEXT.kingFledBoat;
  }
  /** cartão da recompensa (o ouro já entrou no caixa na captura) */
  private rewardCard(after?: () => void) {
    const n = el(
      'div',
      'ccard',
      `<div class="cart"><img src="${CAPTIVE.art.fleet}" alt=""></div><div class="cinfo"><small>A Coroa Cativa · Recompensa</small><h2>${CC_TEXT.rewardTitle}</h2>${CC_TEXT.reward.map((p) => `<p>${p}</p>`).join('')}<p class="ccreward">${icon('coins')}<b>+${CAPTIVE.reward.toLocaleString('pt-BR')} moedas de ouro</b></p><div class="cbtns"></div></div>`,
    );
    this.g.sfx.chime();
    this.modal(n, after);
  }

  /** nenhum invasor em terra: a capitânia é tomada e os prisioneiros vão para a tenda */
  private retaken() {
    this.villageLost = false;
    this.areiaLost = false;
    this.divert();
    this.capture();
    this.g.sfx.chime();
    this.showStageCard('prisoners', [CC_TEXT.retaken, this.fledText()], () => this.rewardCard(() => this.focusTent()));
    this.g.saves.save();
  }

  // ======================================================================== captura e prisioneiros
  /** a capitânia passa ao reino (mesmo casco); os outros navios do falcão se retiram */
  private capture() {
    if (this.captured) return;
    this.captured = true;
    this.stage = 'prisoners';
    const g = this.g;
    const f = this.flag;
    // a tripulação ainda a bordo da capitânia se rende com ela (presos no porão, não morrem no convés)
    if (f) {
      for (const a of [...f.ship.aboard]) {
        const u = a.unit as Soldier;
        if (u.faction !== 'invaders') continue;
        f.ship.aboard.splice(f.ship.aboard.indexOf(a), 1);
        this.inv.delete(u);
        u.carrier = null;
        g.units.remove(u);
        this.captives++;
      }
    }
    if (f) {
      this.flip(f.ship);
      // longe do píer (levando tropas ao norte, ou à deriva): volta e atraca com as cores do reino
      if (f.ship.alive && f.dock !== 'docked') {
        f.op?.dispose();
        f.op = null;
        f.north = false;
        this.sail(f);
      }
    }
    // os outros navios se retiram para o mar aberto; a escolta leva o rei
    for (const o of [...this.fleet]) {
      if (o.role === 'flagship' || !o.ship.alive || o.leaving) continue;
      if (o.role === 'escort') this.kingFlee(o, true);
      else this.leave(o);
    }
    if (!this.kingFled) this.kingFled = true;
    // o cofre de guerra do rei (uma única vez)
    if (!this.rewarded) {
      this.rewarded = true;
      g.kc.economy.coins += CAPTIVE.reward;
      g.kc.economy.changed();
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
    this.kneelPrisoners();
  }
  /** prisioneiros ajoelhados em fila diante da tenda, sem armas, em células livres (os outros, no porão) */
  private kneelPrisoners() {
    const T = this.tent!, g = this.g;
    const n = Math.min(CAPTIVE.maxKneel, Math.max(3, this.captives));
    const fx = Math.sin(T.yaw), fz = Math.cos(T.yaw), rx = Math.cos(T.yaw), rz = -Math.sin(T.yaw);
    let k = 0;
    for (let row = 0; row < 3 && k < n; row++)
      for (let i = 0; i < 4 && k < n; i++) {
        const lat = (i - 1.5) * 1.5, fwd = 6.2 + row * 1.6;
        const x = T.x + fx * fwd + rx * lat, z = T.z + fz * fwd + rz * lat;
        if (!g.nav.isFree(x, z) || g.world.isWater(x, z)) continue;
        const v: CharacterVariant = k % 3 === 2 ? 'cc_marinheira' : 'cc_infantaria';
        // de frente para a tenda (vigiados pela sentinela)
        this.npc(v, x, z, T.yaw + Math.PI, 'swKneelIdle', undefined, 'invaders');
        k++;
      }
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
    // interrogatório: o almirante fala dos pontos fortes por orgulho; geografia e pontos fracos só
    // depois da troca dos feridos (a piloto e os marinheiros devolvidos)
    const ask = el('div', 'ccask');
    for (const [id, t] of Object.entries(CC_TEXT.intel)) {
      const locked = t.needDeal && !this.dealt;
      const b = el('button', 'tbtn' + (this.intel.includes(id) ? ' done' : ''), `${icon(id === 'geo' ? 'map' : id === 'strong' ? 'shield' : 'eye')}${t.title.replace(' do falcão', '').replace(' do reino', '')}${locked ? '<small> · após a troca</small>' : ''}`);
      b.title = locked ? 'Depois da troca dos feridos' : t.who;
      b.disabled = locked;
      b.onclick = () => {
        close();
        this.showIntel(id as keyof typeof CC_TEXT.intel, () => this.showPrisoners());
      };
      ask.appendChild(b);
    }
    btns.before(ask);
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
  /** um assunto do interrogatório (revelado uma vez; depois fica no relatório do diário) */
  showIntel(id: keyof typeof CC_TEXT.intel, after?: () => void) {
    const t = CC_TEXT.intel[id];
    if (!this.intel.includes(id)) {
      this.intel.push(id);
      this.g.saves.save();
    }
    const art = t.art === 'admiral' ? CAPTIVE.art.admiral : t.art === 'pilot' ? CAPTIVE.art.pilot : CAPTIVE.art.fleet;
    const n = el('div', 'ccard', `<div class="cart"><img src="${art}" alt=""></div><div class="cinfo"><small>Interrogatório · ${t.who}</small><h2>${t.title}</h2>${t.lines.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    this.modal(n, after, 'Voltar');
  }
  /** relatório reunido de tudo o que os prisioneiros contaram (diário) */
  showReport() {
    const parts = (Object.keys(CC_TEXT.intel) as (keyof typeof CC_TEXT.intel)[]).filter((k) => this.intel.includes(k));
    const body = parts.map((k) => `<p><b>${CC_TEXT.intel[k].title}</b> <small>(${CC_TEXT.intel[k].who.toLowerCase()})</small></p>${CC_TEXT.intel[k].lines.map((p) => `<p>${p}</p>`).join('')}`).join('');
    const n = el('div', 'ccard ccreport', `<div class="cart"><img src="${CAPTIVE.art.chart}" alt=""></div><div class="cinfo"><small>A Coroa Cativa</small><h2>${CC_TEXT.reportTitle}</h2>${body}<div class="cbtns"></div></div>`);
    this.modal(n);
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
    this.showChart(() => this.showStageCard('crossing', [CC_TEXT.captured, ...SEA_TEXT.intro]));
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
    // depois da partida, a capitânia é comandada pelo painel dos barcos (O Mar do Falcão)
    if (f && this.captured && !this.departed && f.ship.alive && f.ship.root.visible) {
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
      this.g.kc.toasts.say(this.cell.ravian ? 'Ravian está preso na cela, sob a guarda do reino' : this.areiaLost || this.stage === 'serra' ? 'Ravian está com Branor, no refúgio da serra' : 'Ravian está sob a guarda de Branor, na Aldeia da Areia', 'crown');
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
      } else if (!this.campaign.sea.ready) {
        b.appendChild(el('div', 'mpnote', `${icon('cannon')}A capitânia só parte com a frota de guerra pronta (veja os objetivos)`));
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
      row.appendChild(actBtn(icon('anchor'), 'Partir', 'com a frota de guerra', () => this.confirmDepart(), !docked || !this.routeKnown || !this.campaign.sea.ready || (!s.aboard.length && !this.aboardHorse.size)));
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
          if (this.inv.has(q.u as Soldier)) this.occupy(q.u as Soldier);
          else this.g.kc.toasts.say(`${q.u.name || 'Um soldado'} não encontrou caminho até o cais`, 'embark');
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
          // invasor embarcando para o norte vira força de ataque
          if (this.inv.get(q.u as Soldier) === 'migrant') this.inv.set(q.u as Soldier, 'assault');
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
    const n = el('div', 'ccard', `<div class="cart"><img src="${CAPTIVE.art.chart}" alt=""></div><div class="cinfo"><small>O Mar do Falcão</small><h2>Partir agora?</h2><p>A capitânia e os navios de guerra levam quem está a bordo rumo à Ilha do Falcão. Quem ficar em terra fica guardando o reino.</p><div class="cbtns"></div></div>`);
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
    // o estreito abre: a capitânia e a frota de guerra saem para o mar aberto, rumo ao leste
    this.g.openFalcon(false);
    const o = FALCON.offing;
    s.goTo(o.x, o.z, undefined, 14);
    this.campaign.sea.sailAll(o);
    this.sailing = 1;
    this.g.kc.toasts.say(CC_TEXT.depart, 'anchor', true);
  }
  private tickDeparture(dt: number) {
    const f = this.flag;
    if (!f) return;
    this.sailing += dt;
    const s = f.ship, o = FALCON.offing;
    if (Math.hypot(s.x - o.x, s.z - o.z) < 60 || s.x > o.x - 20 || this.sailing > 260 || (!s.navigating && this.sailing > 12)) this.endChapter();
  }
  /**
   * fim do capítulo: a frota deixa o mar conhecido. Quem está a bordo (tropas e cavalos da capitânia,
   * tripulações dos navios de guerra) segue viagem guardado no salvamento; o Reino do Falcão é um
   * mapa próprio, carregado depois do cartão (`travelTo('falcao')`).
   */
  private endChapter() {
    this.stow();
    this.sailing = 0;
    this.departed = true;
    this.stage = 'done';
    this.nextChapter = 'do_outro_lado_do_mar';
    this.g.kc.trader.hold = false;
    this.campaign.refreshTracker();
    this.g.saves.save();
    this.voyageCard();
  }
  /** quem está a bordo da capitânia e dos navios de guerra sai de cena, guardado para a viagem */
  private stow() {
    const f = this.flag;
    if (f) {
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
    }
    if (this.campaign.sea.warships().length) this.campaign.sea.departAll();
  }
  /** cartão da viagem: Seguir viagem carrega o Reino do Falcão (também ao reabrir um salvamento feito aqui) */
  voyageCard() {
    const n = el('div', 'ccard', `<div class="cart"><img src="${CAPTIVE.art.fleet}" alt=""></div><div class="cinfo"><small>A Coroa Cativa</small><h2>Do Outro Lado do Mar</h2>${CC_TEXT.end.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    const close = this.campaign.open(n);
    const later = el('button', 'tbtn', 'Ficar no reino');
    later.onclick = () => close();
    const go = el('button', 'tbtn primary', 'Seguir viagem');
    go.onclick = () => {
      close();
      this.g.saves.save();
      travelTo('falcao', 300);
    };
    n.querySelector('.cbtns')!.append(later, go);
  }

  // ======================================================================== rastreador e diário
  track(): [string, { text: string; done: boolean }[]] | null {
    if (this.stage === 'idle') return null;
    if (this.stage === 'done') return ['Do Outro Lado do Mar', [{ text: 'A frota partiu rumo ao Reino do Falcão — toque no diário para seguir viagem', done: false }]];
    const st = CC_STAGES[this.stage];
    const steps: { text: string; done: boolean }[] = [{ text: st.goal, done: false }];
    if (this.stage === 'prepare') steps.push({ text: `Frota do falcão em ${fmt(this.left)}`, done: false });
    if (this.stage === 'repel') {
      const all = this.alive();
      steps.push({ text: `Invasores em terra: ${this.ashore(all).length}`, done: false });
      if (this.lossT > 0) steps.push({ text: `Aldeia sem defensores! (${Math.ceil(CAPTIVE.lossT - this.lossT)} s)`, done: false });
    }
    if (this.stage === 'occupied' && this.offerT < 1e8) steps.push({ text: `Mensagem do falcão em ${fmt(this.offerT)}`, done: false });
    if (this.stage === 'migrate') steps.push({ text: this.boarding ? `Embarcando na capitânia: ${this.alive('migrant').length}` : `Embarque do falcão em ${fmt(this.migT)}`, done: false });
    if (this.stage === 'areia') {
      steps.push({ text: `Força do falcão: ${this.alive('assault').length}`, done: false });
      if (this.areiaT > 0) steps.push({ text: `Portão do Sol sem defensores! (${Math.ceil(CAPTIVE.areiaFallT - this.areiaT)} s)`, done: false });
    }
    if (this.stage === 'serra') steps.push({ text: `Leais da serra em ${fmt(this.serraT)}`, done: false });
    if (this.villageLost) steps.push({ text: `Guarnição na aldeia: ${this.alive('garrison').length + this.alive('migrant').length}`, done: false });
    if (this.areiaLost) steps.push({ text: `Guarnição na Aldeia da Areia: ${this.alive('areia').length}`, done: false });
    if (this.villageLost && this.tribute > 0) steps.push({ text: `Entregas tomadas pelo falcão: ${Math.round(this.tribute)}`, done: false });
    if (this.stage === 'prisoners' || this.stage === 'crossing') {
      const all = Object.keys(CC_TEXT.intel).length;
      if (this.stage === 'prisoners') steps.push({ text: 'Toque na tenda do almirante', done: false });
      steps.push({ text: `Interrogatório: ${this.intel.length}/${all}`, done: this.intel.length >= all });
    }
    if (this.stage === 'crossing') {
      steps.push(...this.campaign.sea.steps());
      if (this.campaign.sea.ready) {
        const f = this.flag;
        steps.push({ text: `Capitânia: ${f?.ship.aboard.length ?? 0} tropas, ${this.aboardHorse.size} cavalos, ${this.provisions} provisões`, done: false });
      }
    }
    return [st.title, steps];
  }
  journalRows(row: (label: string, sub: string, fn: () => void) => void) {
    if (this.scroll) row('Ultimato do falcão', 'O pergaminho do irmão de Ravian', () => this.showUltimatum());
    if (this.routeKnown) row('Carta de bordo', 'A rota para o Porto do Falcão', () => this.showChart());
    if (this.intel.length) row(CC_TEXT.reportTitle, `${this.intel.length} de ${Object.keys(CC_TEXT.intel).length} assuntos — geografia, forças e fraquezas do falcão`, () => this.showReport());
    if (this.departed && this.stage === 'done') row('Do Outro Lado do Mar', 'Seguir viagem ao Reino do Falcão', () => this.voyageCard());
    if (this.rewarded) row(CC_TEXT.rewardTitle, `+${CAPTIVE.reward.toLocaleString('pt-BR')} moedas de ouro`, () => this.rewardCard());
  }

  // ======================================================================== salvamento
  serialize() {
    if (this.stage === 'idle' && !this.custody) return undefined;
    const r1 = (v: number) => Math.round(v * 10) / 10;
    const fleet = this.fleet.filter((f) => f.ship.state === 'ok').map((f) => ({
      role: f.role, leaving: !!f.leaving, cls: f.ship.spec.cls, x: r1(f.ship.x), z: r1(f.ship.z), h: Math.round(f.ship.heading * 1000) / 1000, hp: Math.round(f.ship.hp), dock: f.dock, anchored: f.anchored || (!!f.op && f.op.phase === 'concluído'), north: !!f.north,
      // tropas do falcão a bordo (tipo, variante, vida) — as do reino vão por nome e posto
      inv: f.ship.aboard.filter((a) => (a.unit as Unit).faction === 'invaders').map((a) => ({ k: (a.unit as Soldier).kind, v: (a.unit as Unit).avatar.variant, hp: Math.round((a.unit as Unit).hp), slot: a.slot, role: this.inv.get(a.unit as Soldier) })),
      own: f.ship.aboard.filter((a) => (a.unit as Unit).faction === 'kingdom').map((a) => ({ n: (a.unit as Unit).name, x: r1((a.unit as Unit).pos.x), z: r1((a.unit as Unit).pos.z), slot: a.slot })),
    }));
    // em terra (ou no meio da rampa: voltam ao pé da rampa)
    const inv = [...this.inv].filter(([s]) => !s.dead && !s.carrier).map(([s, role]) => ({ k: s.kind, v: s.avatar.variant, x: r1(s.pos.x), z: r1(s.pos.z), hp: Math.round(s.hp), role, hold: !!s.hold }));
    const horses = [...this.aboardHorse].map(([slot, u]) => ({ n: u.name, x: r1(u.pos.x), z: r1(u.pos.z), slot }));
    return {
      stage: this.stage, custody: this.custody, scroll: this.scroll, wait: this.wait, left: Math.round(this.left * 10) / 10, route: this.route, routeKnown: this.routeKnown, dealt: this.dealt,
      captured: this.captured, departed: this.departed, next: this.nextChapter, provisions: this.provisions, warned: this.warned, since: this.sinceLaunch, counterSent: this.counterSent,
      villageLost: this.villageLost, areiaLost: this.areiaLost, tribute: Math.round(this.tribute), offerT: this.offerT >= 1e8 ? 30 : Math.round(this.offerT), migT: Math.round(this.migT), boarding: this.boarding, areiaT: this.areiaT, serraT: Math.round(this.serraT), alliesSent: this.alliesSent, rallyT: Math.round(this.rallyT), marched: this.marched,
      kingFled: this.kingFled, rewarded: this.rewarded, captives: this.captives, intel: this.intel,
      cell: this.cellSpot, tent: this.tent ? { x: this.tent.x, z: this.tent.z, yaw: this.tent.yaw } : null,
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
      nextChapter: d.next, provisions: d.provisions, warned: d.warned ?? [], sinceLaunch: d.since ?? 0, voyage: d.voyage ?? [], counterSent: d.counterSent ?? false,
      villageLost: d.villageLost ?? false, areiaLost: d.areiaLost ?? false, tribute: d.tribute ?? 0, offerT: d.offerT ?? CAPTIVE.offerDelay, migT: d.migT ?? 0, boarding: false, areiaT: d.areiaT ?? 0, serraT: d.serraT ?? 0, alliesSent: d.alliesSent ?? false, rallyT: d.rallyT ?? 0, marched: d.marched ?? false,
      kingFled: d.kingFled ?? false, rewarded: d.rewarded ?? false, captives: d.captives ?? 0, intel: d.intel ?? [],
    });
    // salvamento da versão anterior já com a capitânia tomada: o cofre de guerra entra agora (uma vez)
    if (this.captured && !this.rewarded) {
      this.rewarded = true;
      this.g.kc.economy.coins += CAPTIVE.reward;
      this.kingFled = true;
    }
    // salvamentos da versão anterior (recuo automático ao Jalapão): continuam com a aldeia ocupada
    const old = d.stage as string;
    if (old === 'retreat' || old === 'siege') {
      this.stage = 'occupied';
      this.villageLost = true;
      this.offerT = CAPTIVE.offerDelay;
    }
    // embarque interrompido: recomeça (quem estava a caminho da rampa volta à guarnição)
    if (this.stage === 'migrate' && d.boarding) this.migT = 3;
    this.divert();
    this.takenBerths = [];
    this.cellSpot = d.cell;
    if (!(await this.ensure())) return;
    const g = this.g;
    if (this.custody) this.setupCustody();
    if (d.tent) {
      this.cellSpot = d.cell;
      const keep = this.freeSpot;
      this.freeSpot = () => d.tent;
      this.pitchTent();
      this.freeSpot = keep;
    }
    if (this.stage !== 'idle' && this.stage !== 'prepare' && this.stage !== 'done') g.kc.trader.hold = true;
    for (const fs of d.fleet) {
      const s = g.naval.spawn(fs.cls as CcShipClass, this.captured && fs.role === 'flagship' ? 'kingdom' : 'invaders', fs.x, fs.z, fs.h, fs.role === 'flagship' ? 'Capitânia do Falcão' : fs.role === 'landing' ? 'Desembarque' : 'Escolta do Falcão');
      s.hp = fs.hp;
      const f: FleetShip = { ship: s, role: fs.role as Role, op: null, dock: null, slideT: 0, from: null, ramp: null, anchored: fs.anchored, north: false };
      this.fleet.push(f);
      if (fs.role === 'flagship') {
        s.minHp = s.spec.hp * CAPTIVE.flagshipMinHp;
        if (this.captured) this.flip(s);
        else if (this.stage === 'repel') this.deckNpcs(s);
      }
      if (fs.role === 'escort' && !this.captured) s.minHp = s.spec.hp * CAPTIVE.escortMinHp;
      s.root.updateMatrixWorld(true);
      for (const e of fs.inv) {
        const sl = s.model.slots[e.slot];
        if (!sl) continue;
        const role = (e as { role?: InvRole }).role === 'assault' ? 'assault' : fs.role === 'flagship' ? 'crew' : 'land';
        const so = this.spawnInv(e.k as SoldierKind, s.x, s.z, e.v as CharacterVariant, role);
        so.hp = e.hp;
        so.carrier = { obj: s.root, local: sl.pos.clone(), yaw: sl.yaw };
        s.aboard.push({ unit: so, slot: e.slot });
      }
      // retirando-se (ou de uma versão anterior, parado ao largo depois da captura): segue para o mar aberto
      if (fs.role !== 'flagship' && ((fs as { leaving?: boolean }).leaving || this.captured)) {
        this.leave(f);
        continue;
      }
      const north = (fs as { north?: boolean }).north && fs.inv.some((e) => (e as { role?: InvRole }).role === 'assault');
      if (north) {
        // a caminho da praia norte: refaz o desembarque de lá
        f.north = true;
        this.startLanding(f, this.fleet.length - 1, true);
      }
      if (fs.role === 'flagship') {
        if (north) void 0;
        else if (fs.dock === 'docked' || fs.dock === 'slide') this.docked(f, true);
        else if ((fs as { north?: boolean }).north) this.sail(f);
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
      } else if (fs.role === 'escort') {
        this.royalGuard(f);
        if (!this.captured) this.watch(f);
      } else if (!north && !fs.anchored && fs.inv.length && this.stage === 'repel') {
        // desembarque interrompido pelo salvamento: recomeça da aproximação
        this.startLanding(f, this.fleet.filter((o) => o.role === 'landing').length - 1);
      }
    }
    for (const e of d.inv) {
      const q = g.nav.nearestFree(e.x, e.z, 8) ?? new THREE.Vector2(e.x, e.z);
      // papéis da versão anterior (cerco do Jalapão) não voltam: a força do cerco se dispersou
      const r0 = e.role as string;
      if (r0 === 'siege' || r0 === 'camp' || r0 === 'reserve') continue;
      const role: InvRole = r0 === 'migrant' ? 'garrison' : (r0 as InvRole);
      const s = this.spawnInv(e.k as SoldierKind, q.x, q.y, e.v as CharacterVariant, role);
      s.hp = e.hp;
      if (role === 'garrison' || role === 'areia') this.occupy(s, role);
      else if (e.hold) s.hold = s.pos.clone();
      else this.landed(s);
    }
    if (this.captured) this.showCrates();
    // a frota já partiu (salvamento da versão com a ilha próxima: capitânia e frota ainda no mar
    // aberto) — guarda quem está a bordo e oferece seguir viagem ao Reino do Falcão
    if (this.departed && this.stage === 'done') {
      if (this.flag || this.campaign.sea.warships().length) this.stow();
      this.nextChapter = 'do_outro_lado_do_mar';
      this.g.kc.trader.hold = false;
      setTimeout(() => this.voyageCard(), 1500);
    }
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
