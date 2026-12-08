import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Building, Port } from '../buildings/Building';
import type { DropPoint, Store } from '../buildings/Store';
import { RESOURCE_TYPES, emptyStock, type ResourceType } from '../game/Economy';
import { WorkContext } from '../units/WorkContext';
import type { Worker } from '../units/Worker';
import { Avatar } from '../units/Avatar';
import { Horse } from '../animals/HorseModel';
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
  readonly gate: THREE.Vector3;
  readonly yardCenter: THREE.Vector3;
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
    const pile = b.toWorld(3.9, 0, 0.6);
    this.drop = { stand, facing: Math.atan2(pile.x - stand.x, pile.z - stand.z), pile };
    // pilhas: três de cada lado do pátio coberto, sobre o piso do armazém
    const kit = (b.constructor as typeof Building).rpKit!;
    const slots: [number, number][] = [[3.9, 0.6], [-3.9, 0.6], [3.9, -1.0], [-3.9, -1.0], [3.9, -2.6], [-3.9, -2.6]];
    for (const [x, z] of slots) {
      const grp = new THREE.Group();
      for (const id of ['carga_minerio', 'carga_sacos', 'carga_caixotes']) {
        const m = kit.mesh(id, 1);
        m.name = id;
        m.scale.setScalar(S);
        m.visible = false;
        grp.add(m);
      }
      grp.position.set(x, 0, z);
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
  private deposit(r: ResourceType, n: number) {
    this.stock[r] += n;
    this.refresh();
    this.g.kc.economy.changed();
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
type CartState = 'aguardando' | 'carregando' | 'aoCais' | 'descarregando' | 'aBase' | 'descarregandoBase' | 'aoArmazem';
const CART_LABEL: Record<CartState, string> = {
  aguardando: 'aguardando condutor',
  carregando: 'carregando no armazém',
  aoCais: 'levando a carga ao cais',
  descarregando: 'descarregando no cais',
  aBase: 'levando enxofre à base avançada',
  descarregandoBase: 'descarregando na base avançada',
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
  private seatClip = 'idle';

  constructor(private g: Game, readonly home: FrontierStore, x: number, z: number, heading: number) {
    this.x = x;
    this.z = z;
    this.heading = heading;
    const kit = (home.b.constructor as typeof Building).rpKit!;
    this.body = kit.mesh('carroca', 0);
    this.body.scale.setScalar(S);
    this.body.traverse((o) => {
      if (o.name.startsWith('pivot.PIVOT_WHEEL')) this.wheels.push(o);
    });
    const cf = kit.get('carroca').sockets.get('SOCKET_CARGO_FULL')!.p;
    for (const id of ['carga_minerio', 'carga_sacos', 'carga_caixotes']) {
      const m = kit.mesh(id, 1);
      m.position.copy(cf);
      m.visible = false;
      this.body.add(m);
      this.cargo.set(id, m);
    }
    this.root.add(this.body);
    this.horse = new Horse(3, { blanket: new THREE.Color('#6b5a44') });
    this.root.name = 'carroca';
    g.scene.add(this.root, this.horse.root);
    this.place();
  }

  /** ponto do kit (local da carroça) no mundo */
  socket(name: string, out = new THREE.Vector3()) {
    const kit = (this.home.b.constructor as typeof Building).rpKit!;
    const p = kit.get('carroca').sockets.get(name)!.p;
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    const lx = p.x * S, lz = p.z * S;
    return out.set(this.x + lx * c + lz * s, this.g.world.groundAt(this.x, this.z) + p.y * S, this.z - lx * s + lz * c);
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
      case 'aguardando':
        break;
      case 'carregando': {
        if (this.moving) break;
        // parte cheia, ou com carga parcial depois de esperar sem estoque
        const sulfur = this.load.sulfur > 0.01;
        const stockless = (sulfur ? this.home.stock.sulfur < 1 : this.home.richest() === null) && this.pending === 0;
        this.waitT = stockless && this.total > 0 ? this.waitT + dt : 0;
        const ready = this.pending === 0 && (this.full || this.waitT > L.partialWait);
        if (ready && sulfur) {
          const base = sys.forwardBase();
          if (base) this.go('aBase', sys.basePark(base, this));
        } else if (ready && port?.done) this.go('aoCais', sys.cartPark(this));
        break;
      }
      case 'aBase': {
        const base = sys.forwardBase();
        if (!base) {
          // base perdida no caminho: volta ao armazém com a carga (nada se perde)
          this.go('aoArmazem', this.park());
          break;
        }
        if (!this.moving && this.arrived(sys.basePark(base, this))) {
          this.state = 'descarregandoBase';
          this.unloadAt(base, sys);
        }
        break;
      }
      case 'descarregandoBase':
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
          // voltou com enxofre (base perdida): devolve ao armazém pelo carregador — aqui, direto ao estoque
          if (this.load.sulfur > 0.01) {
            this.home.put('sulfur', this.load.sulfur);
            this.load.sulfur = 0;
          }
          this.state = 'carregando';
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
    } else this.retryT = 3; // rota bloqueada: aguarda e tenta de novo, sem perder nem duplicar a carga
  }
  private arrived(p: THREE.Vector3) {
    if (Math.hypot(this.x - p.x, this.z - p.z) < 4) return true;
    // parou longe (desvio): refaz a rota
    if (!this.route(p)) this.retryT = 3;
    return false;
  }
  // ------------------------------------------------------------ descarga na base avançada
  private baseRef: Building | null = null;
  private unloading = false;
  private unloadHand = 0;
  /** o condutor desce, leva os lotes da carroça para dentro da base e volta ao banco */
  private unloadAt(base: Building, _sys: Logistics) {
    this.baseRef = base;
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
    const base = this.baseRef;
    if (this.load.sulfur < 0.01 || !base) {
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
    const drop = sys.baseDrop(base);
    const fail = () => (this.unloading = false);
    const ok = w.moveTo(spot.x, spot.z, () => {
      const c = this.socket('SOCKET_CARGO_FULL');
      w.faceTo(Math.atan2(c.x - w.pos.x, c.z - w.pos.z), () =>
        w.playAction('liftCrate', () => {
          const n = Math.min(this.load.sulfur, L.lot);
          this.load.sulfur -= n;
          this.unloadHand = n;
          w.avatar.equip('carry', 'basket', 'basket');
          const go = w.moveTo(drop.x, drop.z, () => w.playAction('deposit', () => (this.unloading = false)), { clip: 'carryBasket', speed: BALANCE.carrySpeed });
          if (!go) {
            // sem caminho até a base: a carga volta à carroça
            this.load.sulfur += this.unloadHand;
            this.unloadHand = 0;
            w.avatar.equip('carry', null, 'basket');
            this.unloading = false;
          }
        }),
      );
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) fail();
  }
  /** evento do clipe do condutor (descarga na base): o lote só conta ao soltar a carga lá dentro */
  driverEvent(name: string, clip: string, sys: Logistics) {
    if (clip === 'deposit' && name === 'release' && this.unloadHand > 0 && this.baseRef) {
      sys.creditSulfur(this.baseRef, this.unloadHand);
      this.unloadHand = 0;
      this.driver?.avatar.equip('carry', null, 'basket');
    }
  }
  /** enxofre na mão do condutor (salvamento: volta à carroça) */
  get driverHand() {
    return this.unloadHand;
  }

  /** vaga diante do armazém (chegada/saída da carroça, fora do prédio) */
  park() {
    const p = this.home.b.point('carroca_chegada');
    const f = this.g.nav.nearestFree(p.x, p.z, 6);
    return f ? new THREE.Vector3(f.x, 0, f.y) : p;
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
      if (this.pathI === this.path.length - 1 && dist < 1.2) {
        this.path = [];
        target = 0;
      }
    }
    this.speed += THREE.MathUtils.clamp(target - this.speed, -2.2 * dt, 1.2 * dt);
    if (Math.abs(this.speed) < 0.01 && !target) this.speed = 0;
    const ds = this.speed * dt;
    this.x += Math.sin(this.heading) * ds;
    this.z += Math.cos(this.heading) * ds;
    this.wheelA += ds / (0.536 * S);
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
    // cavalo à frente da lança
    const hit = this.socket('SOCKET_HITCH');
    const hx = hit.x + s * 1.7, hz = hit.z + c * 1.7;
    this.horse.root.position.set(hx, 0, hz);
    this.horse.root.rotation.y = this.heading;
    const yawRate = dt > 0 ? Math.atan2(Math.sin(this.heading - this.lastYaw), Math.cos(this.heading - this.lastYaw)) / dt : 0;
    this.lastYaw = this.heading;
    this.horse.update(dt, this.speed, yawRate, (x, z) => W.groundAt(x, z));
    this.root.updateMatrixWorld(true);
    // condutor no banco (bacia no encaixe do assento)
    if (this.seat) {
      const kit = (this.home.b.constructor as typeof Building).rpKit!;
      const sp = kit.get('carroca').sockets.get('SOCKET_DRIVER_SEAT')!.p.clone().multiplyScalar(S);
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
    if (this.driver && this.seat && this.seat.root.visible && this.state !== 'descarregandoBase') this.driver.pos.set(this.x, this.root.position.y, this.z);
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
    // descarregando na base: o lote nas mãos do condutor volta à carroça (contado uma única vez ao recarregar)
    const load = { ...this.load };
    load.sulfur += this.unloadHand;
    return { x: this.x, z: this.z, h: this.heading, state: this.state, load, driver: this.driver?.name ?? null };
  }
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
  update() {
    if (this.busy) return;
    const cart = this.sys.carts.find((c) => c.home === this.store && c.state === 'carregando' && !c.moving && !c.full && c.driver);
    const r = cart ? this.store.pickFor(cart, !!this.sys.forwardBase()) : this.store.richest();
    if (!cart || !r) {
      this.label = cart ? 'Carregador — armazém vazio' : 'Carregador — aguardando a carroça';
      const st = this.store.dropFor().stand;
      if (!this.w.moving && this.w.pos.distanceTo(st) > 3) this.w.moveTo(st.x, st.z, undefined, { clip: 'walk', speed: BALANCE.walkSpeed });
      return;
    }
    this.busy = true;
    this.label = 'Carregador — enchendo a carroça';
    cart.pending++;
    const dp = this.store.dropFor();
    const w = this.w;
    const fail = () => {
      cart.pending = Math.max(0, cart.pending - 1);
      this.busy = false;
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
  update() {
    if (this.ship.active) return this.ship.update();
    if (this.busy) return;
    const kc = this.sys.g.kc;
    if (kc.trader.dockedAt(this.port) && sum(this.sys.dock) >= 1 && kc.trader.capacityLeft >= 1) {
      this.label = 'Estivador do cais — embarcando';
      return this.ship.update();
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
      this.stores.push(new FrontierStore(b, this.g));
      this.g.kc.toasts.say('Armazém da fronteira pronto: os colonos entregam aqui', 'crown');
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
      if (!s.b.done) continue;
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
    const p = store.b.point('carroca_chegada');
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
      if (!s.b.done || !this.carts.some((c) => c.home === s)) continue;
      const cur = this.loaders.get(s);
      if (cur && !cur.dead && cur.role instanceof LoaderRole) continue;
      const w = kc.available().find((x) => north(x.pos.z));
      if (!w) continue;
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
    for (const w of g.kc.workers()) {
      if (w.dead || w.carrier || w.transfer) continue;
      const st = north(w.pos.z) ? this.storeNear(w.pos) : null;
      const want = st ? st.ctx : g.work;
      if (w.context !== want) {
        w.setContext(want);
        if (st && !w.busy) w.home = () => st.gate;
      }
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
      return { x: s.b.pos.x, z: s.b.pos.z, stock: st };
    });
    const dock = { ...this.dock };
    const carts = this.carts.map((c) => c.serialize());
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
    };
  }

  load(d: ReturnType<Logistics['serialize']> | undefined) {
    if (!d) return;
    const g = this.g, kc = g.kc;
    this.dest = d.dest ?? 'venda';
    this.sulfurDelivered = d.sulfur?.delivered ?? 0;
    this.sulfurStock = d.sulfur?.stock ?? 0;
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
        st.refresh();
      }
    }
    for (const c of d.carts) {
      const st = this.storeNear(new THREE.Vector3(c.x, 0, c.z)) ?? this.stores[0];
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
      } else cart.state = 'aguardando';
      // em viagem: refaz a rota até o destino da etapa
      (cart as unknown as { retryT: number }).retryT = 0;
    }
  }
  /** carroças em viagem retomam a rota depois do carregamento */
  resumeRoutes() {
    for (const c of this.carts) {
      const priv = c as unknown as { route(p: THREE.Vector3): boolean };
      if (c.state === 'aoCais' && this.port) priv.route(this.cartPark(c));
      if (c.state === 'aoArmazem') priv.route(c.park());
      const base = this.forwardBase(new THREE.Vector3(c.x, 0, c.z));
      if (c.state === 'aBase' && base) priv.route(this.basePark(base, c));
      // salvo no meio da descarga na base: o condutor desceu de novo e continua lote a lote
      if (c.state === 'descarregandoBase') {
        if (base) (c as unknown as { unloadAt(b: Building, s: Logistics): void }).unloadAt(base, this);
        else c.state = 'aBase';
      }
    }
  }

  get labelOf() {
    return CART_LABEL;
  }
}
