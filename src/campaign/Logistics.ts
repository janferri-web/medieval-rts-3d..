import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Building, Port } from '../buildings/Building';
import type { DropPoint, Store } from '../buildings/Store';
import { RESOURCE_TYPES, TRADE_TYPES, emptyStock, type ResourceType } from '../game/Economy';
import { WorkContext } from '../units/WorkContext';
import type { Worker } from '../units/Worker';
import { Avatar } from '../units/Avatar';
import { Horse } from '../animals/HorseModel';
import { draftCart, type DraftCart } from './CartModel';
import { BALANCE } from '../config/balance';
import { StevedoreRole } from '../game/Trade';
import { LOGISTICS, NORTH_DEPOSITS } from './CampaignConfig';
import type { PileKind } from '../buildings/Castle';
import type { Deposit } from '../resources/Deposits';

const L = LOGISTICS;
const S = 1.22; // escala dos modelos do kit (= BALANCE.charScale)
const UP = new THREE.Vector3(0, 1, 0);
const north = (z: number) => z < -118;
type Stock = Record<ResourceType, number>;
const sum = (s: Stock) => RESOURCE_TYPES.reduce((a, r) => a + s[r], 0);
/** o que circula nos armazéns e carroças da fronteira: os recursos de exportação + o enxofre (reservado ao cerco) */
const CARGO: ResourceType[] = [...RESOURCE_TYPES, 'sulfur'];
const sumAll = (s: Stock) => CARGO.reduce((a, r) => a + s[r], 0);
/** grupo visual de carga do kit por recurso: minério (jazidas), sacos (alimentos, lã), caixotes (resto) */
const cargoKind = (r: ResourceType) => (r === 'iron' || r === 'gold' || r === 'clay' || r === 'aeralite' || r === 'sulfur' ? 'carga_minerio' : r === 'wool' || r === 'potato' || r === 'quinoa' || r === 'barley' || r === 'fava' || r === 'milk' ? 'carga_sacos' : 'carga_caixotes');

// ======================================================================== armazém da fronteira
/**
 * Armazém da fronteira (modelo `armazem` do kit): os colonos da margem norte entregam aqui (estoque
 * próprio, separado do estoque da aldeia); o carregador tira os lotes para a carroça. Pilhas de carga
 * do kit crescem no pátio coberto conforme o estoque real.
 */
export class FrontierStore implements Store {
  readonly stock = emptyStock();
  /** (salvamentos antigos) — as carroças do reino vão sempre ao Salão Real */
  dest: 'porto' | 'salao' = 'salao';
  /** armazém da margem norte da campanha (carroças vão ao cais da fronteira) */
  get north() {
    return north(this.b.pos.z);
  }
  readonly gate: THREE.Vector3;
  readonly yardCenter: THREE.Vector3;
  waitSpot: THREE.Vector3;
  /** onde o carregador pega os lotes */
  readonly pick: DropPoint;
  readonly ctx: WorkContext;
  private readonly drop: DropPoint;
  private piles: THREE.Object3D[] = [];

  constructor(readonly b: Building, private g: Game) {
    const free = (p: THREE.Vector3, r = 5) => {
      const f = g.nav.nearestFree(p.x, p.z, r);
      return f ? new THREE.Vector3(f.x, b.pos.y, f.y) : p;
    };
    // pátio de fora, diante da fachada (+Z local): ponto de reunião e de chegada
    this.gate = free(b.toWorld(-3, 0, 11.5));
    this.yardCenter = b.toWorld(0, 0, 3);
    const stand = free(b.point('entrega_recurso'), 3);
    // pilhas sob o alpendre de carga (pontos do modelo do armazém)
    const P = b.local.points;
    const slots: [number, number][] = [0, 1, 2, 3, 4, 5].map((i) => P['pile' + i]).filter(Boolean).map((v) => [v.x, v.z]);
    const pile = b.toWorld(slots[0][0], 0, slots[0][1]);
    this.drop = { stand, facing: Math.atan2(pile.x - stand.x, pile.z - stand.z), pile };
    // espera do carregador: 3,5 m ao lado do ponto de entrega, numa célula livre
    const side = b.toWorld(-3.5, 0, 0).sub(b.pos);
    this.waitSpot = free(stand.clone().add(side), 4);
    // o carregador pega do outro lado da pilha (nunca disputa a vaga de quem entrega)
    const away = pile.clone().sub(stand).setY(0);
    const ps = free(pile.clone().addScaledVector(away.lengthSq() > 0.01 ? away.normalize() : side.clone().normalize(), 1.3), 3);
    // só vale um ponto alcançável a partir do pátio (uma célula livre presa entre paredes do kit não serve)
    const reach = (p: THREE.Vector3) => !!g.nav.findPath(this.gate.x, this.gate.z, p.x, p.z);
    const at = (p: THREE.Vector3): DropPoint => ({ stand: p, facing: Math.atan2(pile.x - p.x, pile.z - p.z), pile });
    const cands = [ps.distanceTo(stand) > 1.2 ? ps : null, this.waitSpot, stand].filter((p): p is THREE.Vector3 => !!p);
    this.pick = at(cands.find(reach) ?? stand);
    if (!reach(this.waitSpot)) this.waitSpot = this.gate.clone();
    // pilhas de carga do kit, sobre o piso do alpendre
    const kit = (b.constructor as typeof Building).rpKit!;
    for (const [x, z] of slots) {
      const grp = new THREE.Group();
      for (const id of ['carga_minerio', 'carga_sacos', 'carga_caixotes']) {
        const m = kit.mesh(id, 1);
        m.name = id;
        m.scale.setScalar(S);
        m.visible = false;
        grp.add(m);
      }
      grp.position.set(x, 0.08, z);
      grp.rotation.y = Math.PI / 2;
      b.group.add(grp);
      this.piles.push(grp);
    }
    this.ctx = new WorkContext(g.world, g.nav, g.vegetation, this, g.deposits, g.fx, { deposit: (r: ResourceType, n: number) => this.deposit(r, n) } as never, g.work.eq);
    g.scene.add(this.ctx.group);
  }

  dropFor(): DropPoint {
    return this.drop;
  }
  /** a pilha segue o estoque (o depósito em si é contabilizado por `deposit`) */
  addStock() {}
  /**
   * Armazém do reino (fora da fronteira norte): a carga já conta no estoque do reino na entrega aqui;
   * a carroça só a leva fisicamente ao Salão Real, sem contar de novo (`Logistics.credit`).
   */
  get counts() {
    return !this.north;
  }
  private deposit(r: ResourceType, n: number) {
    this.stock[r] += n;
    this.refresh();
    if (this.counts && RESOURCE_TYPES.includes(r)) this.g.kc.economy.deposit(r, n);
    else this.g.kc.economy.changed();
  }
  take(r: ResourceType, n: number) {
    const q = Math.min(this.stock[r], n);
    this.stock[r] -= q;
    this.refresh();
    return q;
  }
  put(r: ResourceType, n: number) {
    this.stock[r] += n;
    this.refresh();
  }
  get total() {
    return sumAll(this.stock);
  }
  /** recurso com mais estoque (sem o enxofre: ele só sai para a base avançada) */
  richest(): ResourceType | null {
    let best: ResourceType | null = null, bq = 0.99;
    for (const r of RESOURCE_TYPES) if (this.stock[r] > bq) (bq = this.stock[r]), (best = r);
    return best;
  }
  /**
   * O que o carregador põe nesta carroça: uma carroça leva só enxofre (rumo à base avançada) ou só
   * carga comum (rumo ao cais). Vazia, o enxofre tem prioridade quando há base avançada pronta.
   */
  pickFor(cart: Cart, base: boolean): ResourceType | null {
    if (cart.load.sulfur > 0.01) return this.stock.sulfur >= 1 ? 'sulfur' : null;
    if (cart.total > 0.01) return this.richest();
    if (base && this.stock.sulfur >= 1) return 'sulfur';
    return this.richest();
  }
  refresh() {
    const order = CARGO.filter((r) => this.stock[r] >= 1).sort((a, b) => this.stock[b] - this.stock[a]);
    let i = 0;
    for (const r of order) {
      const n = Math.min(this.piles.length - i, Math.ceil(this.stock[r] / 25));
      for (let k = 0; k < n; k++, i++) for (const c of this.piles[i].children) c.visible = c.name === cargoKind(r);
    }
    for (; i < this.piles.length; i++) for (const c of this.piles[i].children) c.visible = false;
  }
}

// ======================================================================== carroça
type CartState = 'aguardando' | 'carregando' | 'aoCais' | 'descarregando' | 'aBase' | 'descarregandoBase' | 'aoPorto' | 'descarregandoPorto' | 'aoSalao' | 'descarregandoSalao' | 'aoArmazem';
/** destinos em que o próprio condutor desce e descarrega lote a lote */
export type DestKind = 'base' | 'porto' | 'salao';
const DEST: Partial<Record<CartState, DestKind>> = { aBase: 'base', descarregandoBase: 'base', aoPorto: 'porto', descarregandoPorto: 'porto', aoSalao: 'salao', descarregandoSalao: 'salao' };
const TO: Record<DestKind, CartState> = { base: 'aBase', porto: 'aoPorto', salao: 'aoSalao' };
const UNLOAD: Record<DestKind, CartState> = { base: 'descarregandoBase', porto: 'descarregandoPorto', salao: 'descarregandoSalao' };
const CART_LABEL: Record<CartState, string> = {
  aguardando: 'aguardando condutor',
  carregando: 'carregando no armazém',
  aoCais: 'levando a carga ao cais',
  descarregando: 'descarregando no cais',
  aBase: 'levando enxofre à base avançada',
  descarregandoBase: 'descarregando na base avançada',
  aoPorto: 'levando a carga ao Porto',
  descarregandoPorto: 'descarregando no Porto',
  aoSalao: 'levando a carga ao Salão Real',
  descarregandoSalao: 'descarregando no Salão Real',
  aoArmazem: 'voltando vazia',
};

/**
 * Carroça do kit (`carroca`): quatro rodas girando pela distância (Δângulo = Δs / raio), cavalo
 * procedural atrelado à lança, condutor sentado no banco (o morador designado fica oculto enquanto
 * conduz). Segue a rota da grade de navegação com perseguição pura (curvas largas, sem girar no
 * lugar), reduz em curva e subida e acompanha o relevo (arfagem e balanço pelas rodas).
 */
export class Cart {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  private wheels: THREE.Object3D[] = [];
  private cargo = new Map<string, THREE.Object3D>();
  readonly horse: Horse;
  seat: Avatar | null = null;
  driver: Worker | null = null;
  state: CartState = 'aguardando';
  readonly load = emptyStock();
  /** lotes já reservados pelo carregador/estivador (a caminho, nas mãos) */
  pending = 0;
  x: number;
  z: number;
  heading: number;
  speed = 0;
  private path: THREE.Vector2[] = [];
  private pathI = 0;
  private wheelA = 0;
  private waitT = 0;
  private retryT = 0;
  private lastYaw = 0;
  private boardT = -1;
  private boardWait = 0;
  private reroutes = 0;
  private lastLegT = 0;
  private boardStill = 0;
  private boardP = new THREE.Vector3();
  private seatClip = 'idle';

  constructor(private g: Game, readonly home: FrontierStore, x: number, z: number, heading: number) {
    this.x = x;
    this.z = z;
    this.heading = heading;
    const kit = (home.b.constructor as typeof Building).rpKit!;
    // carroça de duas rodas do conjunto com o cavalo de tração (sem o modelo: a carroça do kit)
    this.dc = draftCart();
    if (this.dc) {
      this.body = this.dc.obj;
      this.wheels.push(...this.dc.wheels);
    } else {
      this.body = kit.mesh('carroca', 0);
      this.body.scale.setScalar(S);
      this.body.traverse((o) => {
        if (o.name.startsWith('pivot.PIVOT_WHEEL')) this.wheels.push(o);
      });
    }
    const cf = this.local('SOCKET_CARGO_FULL');
    for (const id of ['carga_minerio', 'carga_sacos', 'carga_caixotes']) {
      const m = kit.mesh(id, 1);
      m.scale.setScalar(S);
      m.position.copy(cf);
      m.visible = false;
      this.root.add(m);
      this.cargo.set(id, m);
    }
    this.root.add(this.body);
    // cavalo de tração do mesmo conjunto (com cabeçada e coleira); sem ele, o da cavalaria em pelo
    this.horse = new Horse(3, { blanket: new THREE.Color('#6b5a44'), model: this.dc ? 'horse_draft' : 'horse_ha_bare' });
    this.root.name = 'carroca';
    g.scene.add(this.root, this.horse.root);
    this.place();
  }

  private readonly dc: DraftCart | null;
  /** encaixe no referencial da carroça (escala aplicada) */
  private local(name: string, out = new THREE.Vector3()) {
    if (this.dc) return out.copy(this.dc.sockets.get(name)!);
    const kit = (this.home.b.constructor as typeof Building).rpKit!;
    return out.copy(kit.get('carroca').sockets.get(name)!.p).multiplyScalar(S);
  }
  /** encaixe (local da carroça) no mundo */
  socket(name: string, out = new THREE.Vector3()) {
    const p = this.local(name, out);
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    const lx = p.x, lz = p.z;
    return out.set(this.x + lx * c + lz * s, this.g.world.groundAt(this.x, this.z) + p.y, this.z - lx * s + lz * c);
  }
  /** ponto do chão ao lado da carroça onde o trabalhador fica para passar a carga */
  loadSpot(from: THREE.Vector3) {
    const a = this.socket('SOCKET_LOAD_LEFT'), b = this.socket('SOCKET_LOAD_RIGHT');
    const p = a.distanceTo(from) <= b.distanceTo(from) ? a : b;
    const f = this.g.nav.nearestFree(p.x, p.z, 3);
    return f ? new THREE.Vector3(f.x, 0, f.y) : p;
  }
  get total() {
    return sumAll(this.load);
  }
  get full() {
    return this.total + this.pending * L.lot >= L.lot * L.cartLots - 0.01;
  }

  /** chega a bordo o condutor: anda até o estribo esquerdo, some e aparece sentado no banco */
  assign(w: Worker) {
    this.driver = w;
    w.setRole({ label: 'Condutor de carroça', update: () => {}, onEvent: (n: string, c: string) => this.g.campaign.logistics && this.driverEvent(n, c, this.g.campaign.logistics), dispose: () => this.dropDriver() });
    const b = this.socket('SOCKET_BOARD_DRIVER');
    const ok = w.moveTo(b.x, b.z, () => this.board(), { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) this.board();
  }
  /** condutor direto no banco (carregamento de salvamento com a carroça fora do armazém) */
  seatNow() {
    this.driver?.stop();
    this.board();
  }
  private board() {
    const w = this.driver;
    if (!w) return;
    w.avatar.root.userData.hidden = true;
    const units = this.g.units as unknown as { tints(v: string): never; eq: never };
    this.seat?.root.removeFromParent();
    this.seat = new Avatar(this.g.characters, w.avatar.variant, units.tints(w.avatar.variant), units.eq, true);
    this.seat.play('idle', { fade: 0 });
    this.g.scene.add(this.seat.root);
    this.boardT = 0;
    if (this.state === 'aguardando') this.state = 'carregando';
  }
  /** o condutor desce (função removida, carroça destruída) */
  private dropDriver() {
    const w = this.driver;
    if (!w) return;
    this.putBackHand();
    this.selfLoad = false;
    this.loadBusy = false;
    this.driver = null;
    w.avatar.root.userData.hidden = false;
    const b = this.socket('SOCKET_BOARD_DRIVER');
    const f = this.g.nav.nearestFree(b.x, b.z, 4);
    if (f) w.pos.set(f.x, this.g.world.groundAt(f.x, f.y), f.y);
    this.seat?.root.removeFromParent();
    this.seat = null;
    this.state = 'aguardando';
    this.path = [];
    this.speed = 0;
  }
  release() {
    const w = this.driver;
    if (w) w.setRole(null);
  }

  /** rota pela grade de navegação até o destino (falha: tenta de novo depois — rota bloqueada) */
  private route(to: THREE.Vector3) {
    const p = this.g.nav.findPath(this.x, this.z, to.x, to.z);
    if (!p) return false;
    // densifica para a perseguição pura (curvas largas nas quinas)
    const pts: THREE.Vector2[] = [];
    let a = new THREE.Vector2(this.x, this.z);
    for (const b of p) {
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / 2));
      for (let i = 1; i <= n; i++) pts.push(a.clone().lerp(b, i / n));
      a = b;
    }
    this.path = pts;
    this.pathI = 0;
    return true;
  }
  get moving() {
    return this.path.length > 0;
  }

  update(dt: number, sys: Logistics) {
    if (dt <= 0) return;
    const port = sys.port;
    switch (this.state) {
      case 'aguardando': {
        // condutor a caminho do estribo: se a rota falhou ou ele parou longe, sobe direto (sem ficar preso)
        const w = this.driver;
        if (w && !this.seat) {
          // sem sair do lugar por 4 s, ou 90 s sem conseguir subir
          if (w.pos.distanceTo(this.boardP) > 0.3) {
            this.boardP.copy(w.pos);
            this.boardStill = 0;
          } else this.boardStill += dt;
          this.boardWait += dt;
          if (this.boardStill > 4 || this.boardWait > 90) {
            this.boardStill = 0;
            this.boardWait = 0;
            w.stop();
            this.board();
          }
        }
        break;
      }
      case 'carregando': {
        if (this.moving) break;
        // armazém do reino (fora da fronteira): o próprio condutor desce e enche a carroça lote a lote
        if (!this.home.north && this.driver && this.seat && this.selfLoadStep(dt)) break;
        // parte cheia, ou com carga parcial depois de esperar sem estoque
        const sulfur = this.load.sulfur > 0.01;
        const stockless = (sulfur ? this.home.stock.sulfur < 1 : this.home.richest() === null) && this.pending === 0;
        this.waitT = stockless && this.total > 0 ? this.waitT + dt : 0;
        const ready = this.pending === 0 && (this.full || this.waitT > L.partialWait);
        if (!ready) break;
        if (sulfur) {
          if (sys.destReady('base', this)) this.go('aBase', sys.destPark('base', this));
        } else if (this.home.north) {
          if (port?.done) this.go('aoCais', sys.cartPark(this));
        } else if (sys.destReady('salao', this)) this.go('aoSalao', sys.destPark('salao', this)); // sempre ao Salão Real (antes dele, o Porto)
        break;
      }
      case 'aBase':
      case 'aoPorto':
      case 'aoSalao': {
        const k = DEST[this.state]!;
        if (!sys.destReady(k, this)) {
          // destino perdido no caminho: volta ao armazém com a carga (nada se perde)
          this.go('aoArmazem', this.park());
          break;
        }
        if (!this.moving && this.arrived(sys.destPark(k, this))) {
          this.state = UNLOAD[k];
          this.unloadAt(k);
        }
        break;
      }
      case 'descarregandoBase':
      case 'descarregandoPorto':
      case 'descarregandoSalao':
        this.unloadStep(sys);
        break;
      case 'aoCais':
        if (!this.moving && this.arrived(sys.cartPark(this))) this.state = 'descarregando';
        break;
      case 'descarregando':
        if (this.total < 0.01 && this.pending === 0) this.go('aoArmazem', this.park());
        break;
      case 'aoArmazem':
        if (!this.moving && this.arrived(this.park())) {
          // voltou com carga (destino perdido): devolve ao estoque do armazém
          for (const r of CARGO)
            if (this.load[r] > 0.01) {
              this.home.put(r, this.load[r]);
              this.load[r] = 0;
            }
          this.state = 'carregando';
          if (this.retire) sys.dismiss(this);
          return;
        }
        break;
    }
    this.drive(dt);
  }
  private go(s: CartState, to: THREE.Vector3) {
    this.retryT -= 1 / 30;
    if (this.retryT > 0) return;
    if (this.route(to)) {
      this.state = s;
      this.waitT = 0;
      this.reroutes = 0;
    } else this.retryT = 3; // rota bloqueada: aguarda e tenta de novo, sem perder nem duplicar a carga
  }
  private arrived(p: THREE.Vector3) {
    const d = Math.hypot(this.x - p.x, this.z - p.z);
    // perto da vaga; ou, depois de duas tentativas, no pátio (o raio de giro do cavalo não fecha a curva)
    if (d < 4 || (this.reroutes >= 2 && d < 12)) {
      this.reroutes = 0;
      return true;
    }
    // parou longe (desvio): refaz a rota
    this.reroutes++;
    if (!this.route(p)) this.retryT = 3;
    return false;
  }
  // ------------------------------------------------------------ descarga no destino (base, Porto, Salão)
  private unloadKind: DestKind = 'base';
  private unloading = false;
  private unloadHand: { r: ResourceType; n: number } | null = null;
  /** o condutor desce, leva os lotes da carroça até a área de recebimento do destino e volta ao banco */
  private unloadAt(kind: DestKind) {
    this.unloadKind = kind;
    this.unloading = false;
    const w = this.driver;
    if (!w) return;
    this.seat && (this.seat.root.visible = false);
    w.avatar.root.userData.hidden = false;
    const b = this.socket('SOCKET_BOARD_DRIVER');
    const f = this.g.nav.nearestFree(b.x, b.z, 4);
    w.pos.set(f?.x ?? b.x, this.g.world.groundAt(f?.x ?? b.x, f?.y ?? b.z), f?.y ?? b.z);
    w.avatar.equip('main', null, 'rightFist');
  }
  private unloadStep(sys: Logistics) {
    const w = this.driver;
    if (!w || this.unloading || w.moving || w.action) return;
    const kind = this.unloadKind;
    let r: ResourceType | null = null;
    for (const k of CARGO) if (this.load[k] > 0.01 && (!r || this.load[k] > this.load[r])) r = k;
    if (!r || !sys.destReady(kind, this)) {
      // vazia: sobe de volta e retorna ao armazém
      const b = this.socket('SOCKET_BOARD_DRIVER');
      this.unloading = true;
      const back = () => {
        this.unloading = false;
        w.avatar.root.userData.hidden = true;
        if (this.seat) this.seat.root.visible = true;
        this.go('aoArmazem', this.park());
      };
      if (!w.moveTo(b.x, b.z, back, { clip: 'walk', speed: BALANCE.walkSpeed })) back();
      return;
    }
    this.unloading = true;
    const spot = this.loadSpot(w.pos);
    const res = r;
    const drop = sys.destDrop(kind, res, this);
    const fail = () => (this.unloading = false);
    const ok = w.moveTo(spot.x, spot.z, () => {
      const c = this.socket('SOCKET_CARGO_FULL');
      w.faceTo(Math.atan2(c.x - w.pos.x, c.z - w.pos.z), () =>
        w.playAction('liftCrate', () => {
          const n = Math.min(this.load[res], L.lot);
          this.load[res] -= n;
          this.unloadHand = { r: res, n };
          w.avatar.equip('carry', 'basket', 'basket');
          const go = w.moveTo(drop.stand.x, drop.stand.z, () => w.faceTo(drop.facing, () => w.playAction('deposit', () => {
            w.action = null;
            this.unloading = false;
          })), { clip: 'carryBasket', speed: BALANCE.carrySpeed });
          if (!go) {
            // sem caminho até o destino: a carga volta à carroça
            this.load[res] += n;
            this.unloadHand = null;
            w.avatar.equip('carry', null, 'basket');
            this.unloading = false;
          }
        }),
      );
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) fail();
  }
  /** evento do clipe do condutor (descarga): o lote só conta ao soltar a carga no destino */
  driverEvent(name: string, clip: string, sys: Logistics) {
    if (clip === 'deposit' && name === 'release' && this.loadHand) {
      // lote posto na carroça pelo próprio condutor
      this.load[this.loadHand.r] += this.loadHand.n;
      this.loadHand = null;
      this.driver?.avatar.equip('carry', null, 'basket');
      return;
    }
    if (clip === 'deposit' && name === 'release' && this.unloadHand) {
      sys.credit(this.unloadKind, this.unloadHand.r, this.unloadHand.n, this);
      this.unloadHand = null;
      this.driver?.avatar.equip('carry', null, 'basket');
    }
  }
  // ------------------------------------------------------------ carga no armazém pelo condutor
  /** dispensada pelo jogador em viagem: some ao voltar ao armazém */
  retire = false;
  private selfLoad = false;
  private loadBusy = false;
  private loadT = 0;
  private loadCool = 0;
  private loadHand: { r: ResourceType; n: number } | null = null;
  /** lote do armazém nas mãos do condutor (salvamento: volta ao estoque do armazém) */
  get loadingHand() {
    return this.loadHand;
  }
  /**
   * Um passo da carga feita pelo condutor: desce do banco, pega um lote na pilha do armazém, leva ao
   * lado da carroça e solta (conta no evento `release`); cheia ou sem estoque, volta ao banco.
   * Devolve true enquanto o condutor está fora do banco (a carroça não parte).
   */
  private selfLoadStep(dt: number): boolean {
    const w = this.driver!;
    if (this.loadBusy) {
      // vigia: preso por 25 s (rota perdida, clipe interrompido) → devolve o lote e recomeça
      if ((this.loadT += dt) > 25) {
        this.loadT = 0;
        w.stop();
        w.action = null;
        this.putBackHand();
        this.loadBusy = false;
      }
      return true;
    }
    this.loadT = 0;
    if (this.loadCool > 0) this.loadCool -= dt;
    const r = this.full || this.loadCool > 0 || this.retire ? null : this.home.richest();
    if (!r) {
      if (!this.selfLoad) return false;
      // terminou: sobe de volta ao banco
      this.loadBusy = true;
      const b = this.socket('SOCKET_BOARD_DRIVER');
      const up = () => {
        this.loadBusy = false;
        this.selfLoad = false;
        w.avatar.root.userData.hidden = true;
        if (this.seat) this.seat.root.visible = true;
      };
      if (!w.moveTo(b.x, b.z, up, { clip: 'walk', speed: BALANCE.walkSpeed })) up();
      return true;
    }
    if (!this.selfLoad) {
      // desce pelo estribo
      this.selfLoad = true;
      if (this.seat) this.seat.root.visible = false;
      w.avatar.root.userData.hidden = false;
      const b = this.socket('SOCKET_BOARD_DRIVER');
      const f = this.g.nav.nearestFree(b.x, b.z, 4);
      w.pos.set(f?.x ?? b.x, this.g.world.groundAt(f?.x ?? b.x, f?.y ?? b.z), f?.y ?? b.z);
      w.avatar.equip('main', null, 'rightFist');
    }
    this.loadBusy = true;
    const dp = this.home.pick;
    const fail = () => {
      this.loadBusy = false;
      this.loadCool = 2;
    };
    const ok = w.moveTo(dp.stand.x, dp.stand.z, () =>
      w.faceTo(dp.facing, () =>
        w.playAction('liftCrate', () => {
          const n = this.home.take(r, L.lot);
          if (n <= 0) return fail();
          this.loadHand = { r, n };
          w.avatar.equip('carry', 'basket', 'basket');
          const spot = this.loadSpot(w.pos);
          const go = w.moveTo(spot.x, spot.z, () => {
            const c = this.socket('SOCKET_CARGO_FULL');
            w.faceTo(Math.atan2(c.x - w.pos.x, c.z - w.pos.z), () => w.playAction('deposit', () => {
              w.action = null;
              this.loadBusy = false;
            }));
          }, { clip: 'carryBasket', speed: BALANCE.carrySpeed });
          if (!go) {
            this.putBackHand();
            fail();
          }
        }),
      ),
    { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) fail();
    return true;
  }
  /** o lote nas mãos volta à pilha do armazém */
  private putBackHand() {
    if (!this.loadHand) return;
    this.home.put(this.loadHand.r, this.loadHand.n);
    this.loadHand = null;
    this.driver?.avatar.equip('carry', null, 'basket');
  }
  /** parada no armazém, sem ninguém com carga nas mãos (pode ser dispensada já) */
  get idleAtHome() {
    return (this.state === 'carregando' || this.state === 'aguardando') && !this.moving && this.pending === 0 && !this.loadBusy;
  }

  /** lote nas mãos do condutor (salvamento: volta à carroça) */
  get driverHand() {
    return this.unloadHand;
  }

  /** vaga diante do armazém (chegada/saída da carroça, fora do prédio) */
  park() {
    // cada carroça do armazém na sua vaga, lado a lado ao longo da fachada (nunca uma sobre a outra)
    const i = Math.max(0, this.g.campaign.logistics.carts.filter((c) => c.home === this.home).indexOf(this));
    return parkSlot(this.g, this.home.b, i);
  }

  private drive(dt: number) {
    const W = this.g.world;
    let target = 0;
    if (this.path.length && this.driver && this.seat && this.seat.root.visible) {
      // ponto à frente na rota (perseguição pura, ~5 m)
      while (this.pathI < this.path.length - 1 && this.path[this.pathI].distanceTo(new THREE.Vector2(this.x, this.z)) < 5) this.pathI++;
      const t = this.path[this.pathI];
      const dx = t.x - this.x, dz = t.y - this.z;
      const dist = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      let err = want - this.heading;
      err = Math.atan2(Math.sin(err), Math.cos(err));
      // curva: mais devagar; subida: mais devagar; nunca gira parada
      const slope = (W.groundAt(this.x + Math.sin(this.heading) * 2, this.z + Math.cos(this.heading) * 2) - W.groundAt(this.x, this.z)) / 2;
      target = L.cartSpeed * (1 - Math.min(0.65, Math.abs(err) * 0.9)) * (1 - THREE.MathUtils.clamp(slope * 2.2, 0, 0.5));
      if (this.pathI === this.path.length - 1) target = Math.min(target, Math.max(0.6, dist * 0.6));
      const maxTurn = (Math.max(this.speed, 0.4) / 5.5) * dt; // raio de giro ~5,5 m (lança + animal)
      this.heading += THREE.MathUtils.clamp(err, -maxTurn, maxTurn);
      // fim da rota: chegou; ou o ponto ficou dentro do círculo de giro (rodaria em volta dele para
      // sempre) — para ali mesmo; e, por segurança, no máximo 10 s rodeando o último ponto
      const lastLeg = this.pathI === this.path.length - 1;
      this.lastLegT = lastLeg ? this.lastLegT + dt : 0;
      if (lastLeg && (dist < 1.2 || (dist < 4.5 && Math.abs(err) > 0.9) || this.lastLegT > 10)) {
        this.path = [];
        target = 0;
        this.lastLegT = 0;
      }
    }
    this.speed += THREE.MathUtils.clamp(target - this.speed, -2.2 * dt, 1.2 * dt);
    if (Math.abs(this.speed) < 0.01 && !target) this.speed = 0;
    const ds = this.speed * dt;
    this.x += Math.sin(this.heading) * ds;
    this.z += Math.cos(this.heading) * ds;
    this.wheelA += ds / (this.dc ? this.dc.wheelR : 0.536 * S);
    this.place(dt);
  }

  /** chassi sobre o relevo (arfagem pelas rodas da frente/trás, balanço pelas laterais), cavalo e condutor */
  private place(dt = 0) {
    const W = this.g.world;
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    const at = (lx: number, lz: number) => W.groundAt(this.x + lx * c + lz * s, this.z - lx * s + lz * c);
    const wb = 0.87 * S, tr = 0.98 * S;
    const hf = (at(-tr, wb) + at(tr, wb)) / 2, hr = (at(-tr, -wb) + at(tr, -wb)) / 2;
    const hl = (at(-tr, wb) + at(-tr, -wb)) / 2, hR = (at(tr, wb) + at(tr, -wb)) / 2;
    const pitch = Math.atan2(hf - hr, 2 * wb), roll = Math.atan2(hR - hl, 2 * tr);
    this.root.position.set(this.x, (hf + hr) / 2, this.z);
    this.root.rotation.set(0, 0, 0);
    this.root.quaternion.setFromEuler(new THREE.Euler(-pitch, this.heading, roll, 'YXZ'));
    for (const w of this.wheels) w.rotation.x = this.wheelA;
    // cavalo à frente da lança (modelo do conjunto: entre os varais, no lugar de origem)
    const hit = this.socket('SOCKET_HITCH');
    const ahead = this.dc ? 0 : 1.7;
    const hx = hit.x + s * ahead, hz = hit.z + c * ahead;
    // na altura real do chão (na altura 0 ficava enterrado sob o relevo e a carroça andava sozinha)
    this.horse.root.position.set(hx, W.groundAt(hx, hz), hz);
    this.horse.root.rotation.y = this.heading;
    const yawRate = dt > 0 ? Math.atan2(Math.sin(this.heading - this.lastYaw), Math.cos(this.heading - this.lastYaw)) / dt : 0;
    this.lastYaw = this.heading;
    this.horse.update(dt, this.speed, yawRate, (x, z) => W.groundAt(x, z));
    this.root.updateMatrixWorld(true);
    // condutor no banco (bacia no encaixe do assento)
    if (this.seat) {
      const sp = this.local('SOCKET_DRIVER_SEAT');
      const wp = this.root.localToWorld(sp);
      const hipY = (this.seat.rig.rest.get('hips')?.y ?? 0.95) * 0.98 * BALANCE.charScale;
      this.seat.root.quaternion.copy(this.root.quaternion);
      this.seat.root.position.copy(wp).addScaledVector(UP.clone().applyQuaternion(this.root.quaternion), -hipY);
      const want = this.speed > 0.3 ? 'walk' : 'idle';
      if (this.seatClip !== want) {
        this.seatClip = want;
        this.seat.play(want, { fade: 0.3 });
      }
      const cam = this.g.camera.position;
      this.seat.update(dt, cam.distanceTo(wp));
      if (this.boardT >= 0) this.boardT += dt;
    }
    // condutor no banco: acompanha a carroça (descendo para descarregar, o banco fica vazio e ele anda)
    if (this.driver && this.seat && this.seat.root.visible) this.driver.pos.set(this.x, this.root.position.y, this.z);
    const cam = this.g.camera.position;
    this.horse.setLod(cam.distanceTo(this.horse.root.position));
    // carga visível = conteúdo real da carroça
    const tot = this.total;
    let kind = '';
    if (tot > 0.01) {
      let best: ResourceType = 'wood';
      for (const r of CARGO) if (this.load[r] > this.load[best]) best = r;
      kind = cargoKind(best);
    }
    for (const [id, m] of this.cargo) m.visible = id === kind;
  }

  dispose() {
    this.release();
    this.root.removeFromParent();
    this.horse.root.removeFromParent();
    this.seat?.root.removeFromParent();
  }

  serialize() {
    // descarregando: o lote nas mãos do condutor volta à carroça (contado uma única vez ao recarregar)
    const load = { ...this.load };
    if (this.unloadHand) load[this.unloadHand.r] += this.unloadHand.n;
    return { x: this.x, z: this.z, h: this.heading, state: this.state, load, driver: this.driver?.name ?? null };
  }
}

/** vaga i diante do armazém: a partir da chegada do kit, 4,5 m de lado a lado (alternando os lados) */
function parkSlot(g: Game, b: Building, i: number) {
  const p0 = b.point('carroca_chegada');
  const side = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4.5;
  const c = Math.cos(b.yaw), sn = Math.sin(b.yaw);
  const x = p0.x + side * c, z = p0.z - side * sn;
  const f = g.nav.nearestFree(x, z, 6);
  return f ? new THREE.Vector3(f.x, 0, f.y) : new THREE.Vector3(x, 0, z);
}

// ======================================================================== carregador e estivador
/**
 * Carregador do armazém: tira um lote do estoque (já debitado ao pegar) e leva nas mãos até o lado da
 * carroça estacionada; o lote só entra na carroça no evento de soltar a carga.
 */
class LoaderRole {
  label = 'Carregador — aguardando a carroça';
  private hand: { r: ResourceType; n: number; cart: Cart } | null = null;
  private busy = false;
  constructor(private w: Worker, private sys: Logistics, readonly store: FrontierStore) {
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
  }
  get inHand() {
    return this.hand;
  }
  private stallT = 0;
  private coolT = 0;
  private stallP = new THREE.Vector3();
  update(dt = 1 / 30) {
    if (this.busy) {
      // vigia: ocupado e sem sair do lugar por 20 s (rota perdida, clipe interrompido) → devolve o lote e recomeça
      if (this.w.pos.distanceTo(this.stallP) > 0.3) {
        this.stallP.copy(this.w.pos);
        this.stallT = 0;
      } else if ((this.stallT += dt) > 20) {
        this.stallT = 0;
        if (!this.hand) this.sys.carts.forEach((c) => c.home === this.store && c.pending > 0 && (c.pending = 0));
        this.w.stop();
        this.abort();
      }
      return;
    }
    this.stallT = 0;
    this.stallP.copy(this.w.pos);
    // rota falhou há pouco: espera antes de procurar caminho de novo (sem A* a cada quadro)
    if (this.coolT > 0) return void (this.coolT -= dt);
    const cart = this.sys.carts.find((c) => c.home === this.store && c.state === 'carregando' && !c.moving && !c.full && c.driver);
    const r = cart ? this.store.pickFor(cart, !!this.sys.forwardBase()) : this.store.richest();
    if (!cart || !r) {
      this.label = cart ? 'Carregador — armazém vazio' : 'Carregador — aguardando a carroça';
      // espera ao lado do pátio, fora do ponto de entrega (quem chega com carga precisa da vaga livre)
      const st = this.store.waitSpot;
      if (!this.w.moving && this.w.pos.distanceTo(st) > 2) this.w.moveTo(st.x, st.z, undefined, { clip: 'walk', speed: BALANCE.walkSpeed });
      return;
    }
    this.busy = true;
    this.label = 'Carregador — enchendo a carroça';
    cart.pending++;
    const dp = this.store.pick;
    const w = this.w;
    const fail = () => {
      cart.pending = Math.max(0, cart.pending - 1);
      this.busy = false;
      this.coolT = 2;
    };
    const ok = w.moveTo(dp.stand.x, dp.stand.z, () =>
      w.faceTo(dp.facing, () =>
        w.playAction('liftCrate', () => {
          const n = this.store.take(r, L.lot);
          if (n <= 0) return fail();
          this.hand = { r, n, cart };
          w.avatar.equip('carry', 'basket', 'basket');
          const spot = cart.loadSpot(w.pos);
          w.moveTo(spot.x, spot.z, () => {
            const c = cart.socket('SOCKET_CARGO_FULL');
            w.faceTo(Math.atan2(c.x - w.pos.x, c.z - w.pos.z), () => w.playAction('deposit', () => (this.busy = false)));
          }, { clip: 'carryBasket', speed: BALANCE.carrySpeed }) || this.abort();
        }),
      ),
    { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) fail();
  }
  private abort() {
    if (this.hand) {
      this.store.put(this.hand.r, this.hand.n);
      this.hand.cart.pending = Math.max(0, this.hand.cart.pending - 1);
      this.hand = null;
    }
    this.w.avatar.equip('carry', null, 'basket');
    this.busy = false;
    return true;
  }
  onEvent(name: string, clip: string) {
    if (clip === 'deposit' && name === 'release' && this.hand) {
      const { r, n, cart } = this.hand;
      cart.load[r] += n;
      cart.pending = Math.max(0, cart.pending - 1);
      this.hand = null;
      this.w.avatar.equip('carry', null, 'basket');
    }
  }
  dispose() {
    this.abort();
  }
}

/**
 * Estivador do cais da fronteira: descarrega as carroças no estoque do cais (lote a lote) e, com o
 * cargueiro atracado ali, embarca a carga pelo píer e pela prancha (mesmo trabalho do estivador do
 * Porto, sobre o estoque do cais).
 */
class DockRole {
  label = 'Estivador do cais — aguardando';
  private ship: StevedoreRole;
  private hand: { r: ResourceType; n: number; cart: Cart } | null = null;
  private busy = false;
  constructor(private w: Worker, private sys: Logistics, private port: Port) {
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
    const kc = sys.g.kc;
    this.ship = new StevedoreRole(w, port, kc.trader, kc.economy, sys.g.fx, {
      stock: sys.dock,
      staff: false,
      toShip: (r, n) => {
        if (sys.dest === 'aldeia') kc.trader.homeCargo[r] += n;
        else kc.trader.load(r, n);
        sys.refreshDock();
      },
    });
  }
  get inHand() {
    return this.hand ?? this.ship.inHand;
  }
  get loadingShip() {
    return this.ship.active;
  }
  update(dt = 1 / 30) {
    if (this.ship.active) return this.ship.update(dt);
    if (this.busy) return;
    const kc = this.sys.g.kc;
    if (kc.trader.dockedAt(this.port) && sum(this.sys.dock) >= 1 && kc.trader.capacityLeft >= 1) {
      this.label = 'Estivador do cais — embarcando';
      return this.ship.update(dt);
    }
    const cart = this.sys.carts.find((c) => c.state === 'descarregando' && c.total - c.pending * L.lot > 0.01);
    if (!cart) {
      this.label = kc.trader.dockedAt(this.port) ? 'Estivador do cais — aguardando carga' : 'Estivador do cais — aguardando';
      const st = this.port.drop.food.stand;
      if (!this.w.moving && this.w.pos.distanceTo(st) > 3) this.w.moveTo(st.x, st.z, undefined, { clip: 'walk', speed: BALANCE.walkSpeed });
      return;
    }
    if (sum(this.sys.dock) >= L.dockCap) {
      this.label = 'Estivador do cais — cais lotado';
      return;
    }
    let r: ResourceType = 'wood';
    for (const k of RESOURCE_TYPES) if (cart.load[k] > cart.load[r]) r = k;
    this.busy = true;
    this.label = 'Estivador do cais — descarregando a carroça';
    cart.pending++;
    const w = this.w;
    const spot = cart.loadSpot(w.pos);
    const fail = () => {
      cart.pending = Math.max(0, cart.pending - 1);
      this.busy = false;
    };
    const ok = w.moveTo(spot.x, spot.z, () => {
      const c = cart.socket('SOCKET_CARGO_FULL');
      w.faceTo(Math.atan2(c.x - w.pos.x, c.z - w.pos.z), () =>
        w.playAction('liftCrate', () => {
          const n = Math.min(cart.load[r], L.lot);
          cart.load[r] -= n;
          cart.pending = Math.max(0, cart.pending - 1);
          if (n <= 0) return (this.busy = false);
          this.hand = { r, n, cart };
          w.avatar.equip('carry', 'basket', 'basket');
          const dp = this.port.dropFor(r);
          w.moveTo(dp.stand.x, dp.stand.z, () => w.faceTo(dp.facing, () => w.playAction('deposit', () => (this.busy = false))), { clip: 'carryBasket', speed: BALANCE.carrySpeed }) || this.abort();
        }),
      );
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) fail();
  }
  private abort() {
    if (this.hand) {
      this.hand.cart.load[this.hand.r] += this.hand.n;
      this.hand = null;
    }
    this.w.avatar.equip('carry', null, 'basket');
    this.busy = false;
    return true;
  }
  onEvent(name: string, clip: string) {
    if (this.ship.active) return this.ship.onEvent(name, clip);
    if (clip === 'deposit' && name === 'release' && this.hand) {
      const { r, n } = this.hand;
      this.sys.dock[r] += n;
      this.sys.refreshDock();
      this.hand = null;
      this.w.avatar.equip('carry', null, 'basket');
    }
  }
  dispose() {
    this.abort();
    this.ship.dispose();
  }
}

// ======================================================================== sistema
/**
 * Logística da fronteira: armazéns (estoque próprio), carroças, cais da fronteira (estoque do cais) e
 * a escala do cargueiro. Estoques separados e contabilizados uma só vez: armazém → mãos do carregador
 * → carroça → mãos do estivador → cais → mãos do estivador → navio (vendido ao zarpar, ou creditado
 * na aldeia ao atracar no Porto).
 */
export class Logistics {
  readonly stores: FrontierStore[] = [];
  readonly carts: Cart[] = [];
  readonly dock = emptyStock();
  port: Port | null = null;
  /** destino da carga embarcada no cais da fronteira */
  dest: 'venda' | 'aldeia' = 'venda';
  readonly deposits: Deposit[] = [];
  private loaders = new Map<FrontierStore, Worker>();
  private noLoaderAt = new Map<FrontierStore, number>();
  private docker: Worker | null = null;
  private checkT = 0;

  constructor(readonly g: Game) {}

  /** jazidas da margem norte (sempre criadas na mesma ordem: os índices salvos dos mineiros valem) */
  ensureDeposits() {
    if (this.deposits.length) return;
    const g = this.g;
    for (const d of NORTH_DEPOSITS) {
      const dep = g.deposits.add(g.world, { kind: d.kind, x: d.x, z: d.z, seed: d.seed });
      for (const b of dep.blockers) g.nav.disc(b.x, b.z, b.r, 1);
      this.deposits.push(dep);
    }
  }

  /** cais da fronteira: obra na margem perto da praia (o mesmo modelo do Porto) */
  ensurePort() {
    if (this.port) return this.port;
    const g = this.g, kc = g.kc;
    const p = kc.buildings.createFrontierPort(g.naval.nav, kc.trader.ship.spec, L.dockBox, L.dockTarget);
    if (!p) return null;
    this.port = p;
    kc.trader.frontier = { port: p, want: () => p.done && (sum(this.dock) >= L.lot || this.carts.some((c) => c.state === 'aoCais' || c.state === 'descarregando')) };
    kc.trader.frontierLoading = () => !!(this.docker && (this.docker.role as unknown as DockRole | null)?.loadingShip);
    return p;
  }

  /** edifício concluído (KingdomController.onBuilt) */
  onBuilt(b: Building) {
    if (b.spec.id === 'rp_warehouse' && !this.stores.some((s) => s.b === b)) {
      const st = new FrontierStore(b, this.g);
      this.stores.push(st);
      this.g.kc.toasts.say(st.north ? 'Armazém da fronteira pronto: os colonos entregam aqui' : 'Armazém pronto: designe trabalhadores — cada um conduz uma carroça ao Salão Real', 'cart');
    }
    if (b === this.port) {
      this.g.kc.buildings.addPlatforms(this.port);
      this.g.kc.toasts.say('Cais da fronteira pronto: o cargueiro fará escala aqui', 'anchor');
    }
  }

  /**
   * De onde o construtor tira o material de uma obra na margem norte: o armazém da fronteira mais
   * próximo; antes dele, as provisões trazidas pelos barcos (caixotes no ponto de reunião da praia).
   */
  builderStore(p: THREE.Vector3): Store {
    const st = this.storeNear(p);
    if (st) return st;
    if (!this.camp) {
      const g = this.g;
      const at = g.campaign.fleet.rally(p);
      const f = g.nav.nearestFree(at.x + 3, at.z + 2, 6);
      const pile = new THREE.Vector3(f?.x ?? at.x, 0, f?.y ?? at.z);
      pile.y = g.world.groundAt(pile.x, pile.z);
      const kit = (this.g.kc.buildings.buildings[0].constructor as typeof Building).rpKit!;
      const m = kit.mesh('carga_caixotes', 1);
      m.scale.setScalar(S);
      m.position.copy(pile);
      g.scene.add(m);
      const sf = g.nav.nearestFree(pile.x + 1.6, pile.z, 4);
      const stand = new THREE.Vector3(sf?.x ?? pile.x + 1.6, pile.y, sf?.y ?? pile.z);
      const drop: DropPoint = { stand, facing: Math.atan2(pile.x - stand.x, pile.z - stand.z), pile };
      this.camp = { dropFor: () => drop, addStock: () => {}, yardCenter: pile, gate: at };
    }
    return this.camp;
  }
  private camp: Store | null = null;

  /** armazém mais próximo (concluído) */
  storeNear(p: THREE.Vector3) {
    let best: FrontierStore | null = null, bd = 1e9;
    for (const s of this.stores) {
      if (!s.b.done || s.north !== north(p.z)) continue;
      const d = s.b.pos.distanceTo(p);
      if (d < bd) (bd = d), (best = s);
    }
    return best;
  }

  cartPark(cart: Cart) {
    const p = this.port!;
    // pátio de terra diante do armazém do cais, ao lado das pilhas (cada carroça numa vaga)
    const i = this.carts.filter((c) => c.state === 'aoCais' || c.state === 'descarregando').indexOf(cart);
    const v = p.toWorld(-6 - Math.max(0, i) * 4, 0, -12);
    const f = this.g.nav.nearestFree(v.x, v.z, 8);
    return f ? new THREE.Vector3(f.x, 0, f.y) : v;
  }

  /** nova carroça no armazém (custo pago pela aldeia; condutor = colono livre da margem norte) */
  buyCart(store: FrontierStore) {
    const kc = this.g.kc;
    if (this.carts.filter((c) => c.home === store).length >= L.maxCarts) return kc.toasts.say('Limite de carroças neste armazém', 'cart');
    const w = kc.takeAvailable(store.gate);
    if (!w) return;
    if (!kc.economy.spend(L.cartCost)) return kc.toasts.say('Recursos insuficientes', 'coins');
    const p = parkSlot(this.g, store.b, this.carts.filter((c) => c.home === store).length);
    const cart = new Cart(this.g, store, p.x, p.z, store.b.yaw);
    this.carts.push(cart);
    cart.assign(w);
    kc.toasts.say(`Carroça pronta — condutor: ${w.name}`, 'cart');
    return cart;
  }

  // ---------------------------------------------------------------- enxofre e base avançada
  /** enxofre descarregado nas bases avançadas (contador da missão) e o que resta no estoque do cerco */
  sulfurDelivered = 0;
  sulfurStock = 0;
  private basePiles = new Map<Building, THREE.Object3D[]>();
  /** base avançada pronta (Base militar ou Forte do reino na margem norte) — a mais próxima do ponto */
  forwardBase(near?: THREE.Vector3): Building | null {
    let best: Building | null = null, bd = 1e9;
    for (const b of this.g.kc.buildings.buildings) {
      if ((b.spec.id !== 'rp_base' && b.spec.id !== 'rp_fort') || !b.done || !north(b.pos.z)) continue;
      const d = near ? b.pos.distanceTo(near) : 0;
      if (d < bd) (bd = d), (best = b);
    }
    return best;
  }
  /** vaga da carroça diante do portão da base */
  basePark(b: Building, cart: Cart) {
    const i = Math.max(0, this.carts.filter((c) => c.state === 'aBase' || c.state === 'descarregandoBase').indexOf(cart));
    const d = b.point('door');
    const out = d.clone().sub(b.pos).setY(0).normalize();
    const p = d.clone().addScaledVector(out, 7 + i * 4);
    const f = this.g.nav.nearestFree(p.x, p.z, 8);
    return f ? new THREE.Vector3(f.x, 0, f.y) : p;
  }
  /** onde o condutor deixa o enxofre: pátio interno da base */
  baseDrop(b: Building) {
    const p = b.local.points.entrada_interna ? b.point('entrada_interna') : b.point('door');
    const f = this.g.nav.nearestFree(p.x, p.z, 5);
    return f ? new THREE.Vector3(f.x, 0, f.y) : p;
  }
  /** lote solto dentro da base: conta para a missão e vira estoque do cerco (pilha visível no pátio) */
  creditSulfur(b: Building, n: number) {
    this.sulfurDelivered += n;
    this.sulfurStock += n;
    this.refreshBasePiles(b);
    this.g.kc.economy.changed();
    this.g.campaign.onSulfur(n);
  }
  /** pilhas de enxofre (minério do kit) no pátio da base: uma por 10 unidades, até 6 */
  refreshBasePiles(b: Building | null = this.forwardBase()) {
    if (!b) return;
    let piles = this.basePiles.get(b);
    if (!piles) {
      piles = [];
      const kit = (b.constructor as typeof Building).rpKit!;
      const c = b.local.points.reuniao ?? b.local.points.entrada_interna ?? { x: 0, z: 0 };
      for (let i = 0; i < 6; i++) {
        const m = kit.mesh('carga_minerio', 1);
        m.scale.setScalar(S);
        m.position.set(c.x - 2.2 + (i % 3) * 1.1, 0, c.z - 1.6 - Math.floor(i / 3) * 1.1);
        m.visible = false;
        b.group.add(m);
        piles.push(m);
      }
      this.basePiles.set(b, piles);
    }
    const n = Math.min(6, Math.ceil(this.sulfurStock / 10));
    piles.forEach((m, i) => (m.visible = i < n));
  }
  /** a Oficina de cerco consome o enxofre do estoque do cerco */
  spendSulfur(n: number) {
    if (this.sulfurStock < n) return false;
    this.sulfurStock -= n;
    for (const b of this.basePiles.keys()) this.refreshBasePiles(b);
    return true;
  }

  // ---------------------------------------------------------------- destinos das carroças
  /** destino disponível? (base avançada pronta; Porto do reino; Salão Real ou, antes dele, o Porto) */
  destReady(k: DestKind, cart: Cart) {
    if (k === 'base') return !!this.forwardBase(new THREE.Vector3(cart.x, 0, cart.z));
    if (k === 'porto') return !!this.g.kc.buildings.port;
    return true;
  }
  /** ponto de recebimento do destino (cada carroça numa vaga diante dele, fora do prédio) */
  private destGate(k: DestKind, cart: Cart): THREE.Vector3 {
    const kc = this.g.kc;
    if (k === 'porto') {
      const p = kc.buildings.port;
      const d = p.dropFor('wood').stand;
      // pátio de terra no lado de terra do armazém do Porto (longe do píer)
      return d.clone().add(d.clone().sub(p.pos).setY(0).normalize().multiplyScalar(6));
    }
    if (k === 'salao') return kc.store.gate.clone();
    const b = this.forwardBase(new THREE.Vector3(cart.x, 0, cart.z))!;
    return this.basePark(b, cart);
  }
  destPark(k: DestKind, cart: Cart) {
    if (k === 'base') return this.destGate(k, cart);
    const g = this.destGate(k, cart);
    const i = Math.max(0, this.carts.filter((c) => c.state === TO[k] || c.state === UNLOAD[k]).indexOf(cart));
    const f = this.g.nav.nearestFree(g.x + (i % 3) * 4, g.z + Math.floor(i / 3) * 4, 10);
    return f ? new THREE.Vector3(f.x, 0, f.y) : g;
  }
  /** onde o condutor solta cada lote: pátio interno da base, área de recebimento do Porto ou do Salão */
  destDrop(k: DestKind, r: ResourceType, cart: Cart): { stand: THREE.Vector3; facing: number } {
    const kc = this.g.kc;
    if (k === 'porto') return kc.buildings.port.dropFor(r);
    if (k === 'salao') return kc.store.dropFor(r);
    const stand = this.baseDrop(this.forwardBase(new THREE.Vector3(cart.x, 0, cart.z))!);
    return { stand, facing: 0 };
  }
  /**
   * Lote solto no destino. Porto: entra no armazém do Porto (mercadoria; o estivador embarca no
   * cargueiro e a venda conta na partida); Salão: entrega física no estoque do reino (mesma partilha
   * consumo/exportação dos trabalhadores); base: enxofre do cerco.
   */
  credit(k: DestKind, r: ResourceType, n: number, cart: Cart) {
    const e = this.g.kc.economy;
    if (k === 'base') {
      const b = this.forwardBase(new THREE.Vector3(cart.x, 0, cart.z));
      if (b && r === 'sulfur') return this.creditSulfur(b, n);
      cart.load[r] += n; // destino perdido no último instante: volta à carroça
      return;
    }
    if (k === 'porto' && TRADE_TYPES.includes(r)) {
      e.portStock[r] += n;
      e.changed();
    } else if (k === 'salao' && cart.home.counts && RESOURCE_TYPES.includes(r)) {
      // já contado na entrega no armazém: aqui só a pilha física muda de lugar
      e.changed();
    } else e.deposit(r, n);
    this.delivered += n;
  }
  /** total levado pelas carroças aos destinos do reino (painel) */
  delivered = 0;

  /** há estrada (caminho do mapa) a até `r` m? (armazém de carroças fora da fronteira da campanha) */
  nearRoad(x: number, z: number, r = 16) {
    const P = this.g.world.path;
    for (let dz = -r; dz <= r; dz += 2) for (let dx = -r; dx <= r; dx += 2) if (dx * dx + dz * dz <= r * r && P.sample(x + dx, z + dz) > 0.45) return true;
    return false;
  }

  refreshDock() {
    if (!this.port) return;
    const a: Record<PileKind, number> = { wood: 0, gold: 0, iron: 0, clay: 0, food: 0, wool: 0, manure: 0 };
    for (const r of RESOURCE_TYPES) {
      const k = (r === 'potato' || r === 'quinoa' || r === 'barley' || r === 'fava' || r === 'milk' ? 'food' : r === 'aeralite' ? 'gold' : r) as PileKind;
      if (k in a) a[k] += this.dock[r];
    }
    this.port.refreshPiles(a);
    this.g.kc.economy.changed();
  }

  private staff() {
    const kc = this.g.kc;
    // um carregador por armazém com carroça; um estivador no cais pronto
    for (const s of this.stores) {
      // armazéns do reino: cada condutor carrega a própria carroça (sem carregador à parte)
      if (!s.north || !s.b.done || !this.carts.some((c) => c.home === s)) continue;
      const cur = this.loaders.get(s);
      if (cur && !cur.dead && cur.role instanceof LoaderRole) continue;
      const w = s.north ? kc.available().find((x) => north(x.pos.z)) : kc.available().filter((x) => !north(x.pos.z)).sort((a, b) => a.pos.distanceTo(s.gate) - b.pos.distanceTo(s.gate))[0];
      if (!w) {
        // sem carregador a carroça fica parada no pátio: avisa (no máximo a cada 90 s por armazém)
        const t = performance.now();
        if (t - (this.noLoaderAt.get(s) ?? -1e9) > 90000) {
          this.noLoaderAt.set(s, t);
          kc.toasts.say(s.north ? 'Carroça parada: falta um colono livre na margem norte para carregá-la' : 'Carroça parada: falta um trabalhador livre para carregá-la', 'cart');
        }
        continue;
      }
      w.setRole(new LoaderRole(w, this, s));
      this.loaders.set(s, w);
    }
    if (this.port?.done && !(this.docker && !this.docker.dead && this.docker.role instanceof DockRole)) {
      const w = kc.available().filter((x) => north(x.pos.z)).sort((a, b) => a.pos.distanceTo(this.port!.pos) - b.pos.distanceTo(this.port!.pos))[0];
      if (w) {
        w.setRole(new DockRole(w, this, this.port));
        this.docker = w;
      }
    }
    // obra do cais sem construtor: o colono livre mais próximo assume
    if (this.port && this.port.state === 'building' && this.port.builderId === null) {
      const w = kc.available().find((x) => north(x.pos.z));
      if (w) kc.assignBuilder(w, this.port);
    }
  }

  /** colonos da margem norte entregam no armazém da fronteira; quem volta ao sul entrega no Salão */
  private contexts() {
    const g = this.g;
    const main = g.kc.store.gate;
    for (const w of g.kc.workers()) {
      if (w.dead || w.carrier || w.transfer) continue;
      if (north(w.pos.z)) {
        const st = this.storeNear(w.pos);
        const want = st ? st.ctx : g.work;
        if (w.context !== want) {
          w.setContext(want);
          if (st && !w.busy) w.home = () => st.gate;
        }
        continue;
      }
      // resto do reino: lenhadores e mineiros entregam no armazém de carroças mais próximo do trabalho
      // (com carroça, ao alcance e mais perto que o Salão/Porto); decidido no local de trabalho, para
      // ninguém trocar de destino com a carga nas mãos
      const cur = this.stores.find((s) => s.ctx === w.context);
      const atSite = w.job && (w.state === 'POSICIONAR' || w.state === 'EXTRAIR' || w.state === 'AGUARDAR_QUEDA');
      if (!w.job) {
        if (cur && w.state !== 'TRANSPORTAR' && w.state !== 'DEPOSITAR') w.setContext(g.work);
        continue;
      }
      if (!atSite) continue;
      let best: FrontierStore | null = null, bd = L.reach;
      for (const s of this.stores) {
        if (s.north || !s.b.done || !this.carts.some((c) => c.home === s)) continue;
        const d = w.pos.distanceTo(s.gate);
        if (d < bd && d < w.pos.distanceTo(main)) (bd = d), (best = s); // só se o armazém estiver mais perto que o Salão
      }
      const want = best ? best.ctx : g.work;
      if (w.context !== want) w.setContext(want);
    }
  }

  update(dt: number) {
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1.5;
      if (this.stores.length || this.port) {
        this.contexts();
        this.staff();
      }
    }
    // árvores derrubadas por quem entrega nos armazéns caem e são divididas no contexto do armazém
    // (sem isto o lenhador ficava esperando a queda para sempre)
    for (const s of this.stores) s.ctx.update(dt);
    for (const c of this.carts) c.update(dt, this);
    if (this.sulfurStock > 0 && !this.pilesShown) {
      this.pilesShown = true;
      this.refreshBasePiles();
    }
  }
  private pilesShown = false;

  /** atribuição de mineiro na margem norte: precisa de armazém e de posto seguro */
  canMine(d: Deposit): string | null {
    if (!north(d.center.z)) return null;
    if (d.hidden) return 'Jazida ainda não descoberta';
    if (!this.storeNear(d.center)) return 'Construa um Armazém da fronteira para receber a lavra';
    const z = this.g.campaign.frontier.buildOk(d.center.x, d.center.z);
    return z ? `Jazida em ${z}` : null;
  }

  // ---------------------------------------------------------------- salvamento
  serialize() {
    // cargas nas mãos voltam ao estoque de origem (nada se perde nem se duplica ao recarregar)
    const stores = this.stores.map((s) => {
      const st = { ...s.stock };
      const lw = this.loaders.get(s);
      const h = (lw?.role as unknown as LoaderRole | null)?.inHand;
      if (h && lw?.role instanceof LoaderRole) st[h.r] += h.n;
      for (const c of this.carts) if (c.home === s && c.loadingHand) st[c.loadingHand.r] += c.loadingHand.n;
      return { x: s.b.pos.x, z: s.b.pos.z, stock: st, dest: s.dest };
    });
    const dock = { ...this.dock };
    const carts = this.carts.map((c) => ({ ...c.serialize(), home: this.stores.indexOf(c.home) }));
    const dr = this.docker?.role instanceof DockRole ? (this.docker.role as DockRole).inHand : null;
    if (dr) {
      // nas mãos do estivador: da carroça para o cais (volta à carroça) ou do cais para o navio (volta ao cais)
      const cart = 'cart' in dr ? this.carts.indexOf((dr as { cart: Cart }).cart) : -1;
      if (cart >= 0) carts[cart].load[dr.r] += dr.n;
      else dock[dr.r] += dr.n;
    }
    const kc = this.g.kc;
    return {
      stores,
      dock,
      carts,
      dest: this.dest,
      port: this.port ? { state: this.port.state, progress: this.port.progress, delivered: this.port.delivered, prep: this.port.prep } : null,
      homeCargo: { ...kc.trader.homeCargo },
      sulfur: { delivered: this.sulfurDelivered, stock: this.sulfurStock },
      delivered: this.delivered,
      /** cargas dos armazéns do reino já contadas no estoque do reino */
      counted: true as boolean | undefined,
    };
  }

  load(d: ReturnType<Logistics['serialize']> | undefined) {
    if (!d) return;
    const g = this.g, kc = g.kc;
    this.dest = d.dest ?? 'venda';
    this.sulfurDelivered = d.sulfur?.delivered ?? 0;
    this.sulfurStock = d.sulfur?.stock ?? 0;
    this.delivered = d.delivered ?? 0;
    Object.assign(kc.trader.homeCargo, d.homeCargo ?? {});
    if (d.port) {
      const p = this.ensurePort();
      if (p) {
        p.delivered = d.port.delivered;
        p.prep = d.port.prep;
        if (d.port.prep > 0) kc.buildings.flatten(p, 1);
        if (d.port.state === 'done') {
          p.complete();
          this.onBuilt(p);
        } else p.setProgress(d.port.progress);
      }
    }
    Object.assign(this.dock, d.dock);
    this.refreshDock();
    for (const s of d.stores) {
      const b = kc.buildings.buildings.find((x) => x.spec.id === 'rp_warehouse' && Math.hypot(x.pos.x - s.x, x.pos.z - s.z) < 0.5);
      if (!b) continue;
      if (b.done) this.onBuilt(b);
      const st = this.stores.find((x) => x.b === b);
      if (st) {
        Object.assign(st.stock, s.stock);
        if (s.dest) st.dest = s.dest;
        st.refresh();
      }
    }
    for (const c of d.carts) {
      // armazém de origem gravado (salvamentos antigos: o mais próximo)
      const st = (c.home !== undefined && c.home >= 0 ? this.stores[c.home] : null) ?? this.storeNear(new THREE.Vector3(c.x, 0, c.z)) ?? this.stores[0];
      if (!st) continue;
      const cart = new Cart(g, st, c.x, c.z, c.h);
      Object.assign(cart.load, c.load);
      cart.state = c.state === 'aguardando' ? 'aguardando' : c.state;
      this.carts.push(cart);
      const w = c.driver ? kc.workers().find((x) => x.name === c.driver && x.available) : null;
      if (w) {
        w.pos.set(c.x, g.world.groundAt(c.x, c.z), c.z);
        const st0 = cart.state;
        cart.assign(w);
        cart.state = st0 === 'aguardando' ? 'carregando' : st0;
        // em viagem ou descarregando: o condutor já está no banco (sem a caminhada até o estribo, que
        // brigava com a descida para descarregar e deixava a carroça parada para sempre)
        if (st0 !== 'aguardando' && st0 !== 'carregando') cart.seatNow();
      } else cart.state = 'aguardando';
      // em viagem: refaz a rota até o destino da etapa
      (cart as unknown as { retryT: number }).retryT = 0;
    }
    // salvamentos antigos: a carga dos armazéns do reino só contava ao chegar ao Salão — passa a contar agora
    if (!d.counted) {
      const e = kc.economy;
      for (const st of this.stores) if (st.counts) for (const r of RESOURCE_TYPES) if (st.stock[r] > 0) e.deposit(r, st.stock[r]);
      for (const c of this.carts) if (c.home.counts) for (const r of RESOURCE_TYPES) if (c.load[r] > 0) e.deposit(r, c.load[r]);
    }
  }
  /** carroças em viagem retomam a rota depois do carregamento */
  resumeRoutes() {
    for (const c of this.carts) {
      const priv = c as unknown as { route(p: THREE.Vector3): boolean };
      if (c.state === 'aoCais' && this.port) priv.route(this.cartPark(c));
      if (c.state === 'aoArmazem') priv.route(c.park());
      const k = DEST[c.state];
      if (!k) continue;
      if (!this.destReady(k, c)) {
        c.state = 'aoArmazem';
        priv.route(c.park());
        continue;
      }
      if (c.state === TO[k]) priv.route(this.destPark(k, c));
      // salvo no meio da descarga: o condutor desce de novo e continua lote a lote
      else (c as unknown as { unloadAt(k: DestKind): void }).unloadAt(k);
    }
  }

  get labelOf() {
    return CART_LABEL;
  }

  /** carroças de um armazém */
  cartsOf(store: FrontierStore) {
    return this.carts.filter((c) => c.home === store);
  }
  /**
   * Designar trabalhador ao armazém do reino: ele vira condutor de uma carroça nova (cada trabalhador,
   * uma carroça — até `LOGISTICS.maxCarts`), que carrega no armazém e leva ao Salão Real sozinha.
   */
  designate(store: FrontierStore) {
    const kc = this.g.kc;
    const list = this.cartsOf(store);
    if (list.length >= L.maxCarts) return kc.toasts.say(`O armazém já tem ${L.maxCarts} carroças`, 'cart');
    const w = kc.takeAvailable(store.gate);
    if (!w) return;
    const p = parkSlot(this.g, store.b, list.length);
    const cart = new Cart(this.g, store, p.x, p.z, store.b.yaw);
    this.carts.push(cart);
    cart.assign(w);
    kc.toasts.say(`${w.name} conduz uma carroça do armazém`, 'cart');
  }
  /** Recolher trabalhador: a carroça parada sai já; em viagem, termina a entrega e sai ao voltar */
  recallCart(store: FrontierStore) {
    const list = this.cartsOf(store).filter((c) => !c.retire);
    if (!list.length) return;
    const c = list.find((x) => x.idleAtHome) ?? list[list.length - 1];
    if (c.idleAtHome) return this.dismiss(c);
    c.retire = true;
    this.g.kc.toasts.say(`${c.driver?.name ?? 'O condutor'} entrega a carga e deixa o armazém`, 'cart');
  }
  /** tira a carroça do jogo: a carga volta ao armazém e o condutor volta ao ponto de reunião */
  dismiss(c: Cart) {
    const store = c.home;
    for (const r of CARGO) if (c.load[r] > 0.01) store.put(r, c.load[r]);
    const w = c.driver;
    c.dispose();
    this.carts.splice(this.carts.indexOf(c), 1);
    w?.goHome();
  }
  /** dispensa uma carroça do armazém (fronteira da campanha) */
  removeCart(store: FrontierStore) {
    const list = this.cartsOf(store);
    const c = list.find((x) => x.idleAtHome) ?? null;
    if (!c) return this.g.kc.toasts.say('As carroças estão em viagem: dispense quando voltarem', 'cart');
    this.dismiss(c);
    this.g.kc.toasts.say('Carroça dispensada', 'cart');
  }

  /** armazém do reino tocado? (sem menu: só Designar / Recolher trabalhador na bolha) */
  storeOf(b: Building) {
    return this.stores.find((s) => s.b === b) ?? null;
  }
}
