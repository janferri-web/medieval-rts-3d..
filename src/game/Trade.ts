import * as THREE from 'three';
import type { NavalWorld } from '../naval/NavalWorld';
import type { Ship } from '../naval/Ship';
import { Gangplank } from '../naval/Transport';
import { SHIP_SPECS, type ShipClass } from '../naval/ShipTypes';
import type { Port } from '../buildings/Building';
import type { Store } from '../buildings/Store';
import type { Worker } from '../units/Worker';
import type { Economy, ResourceType } from './Economy';
import { RESOURCE_TYPES, emptyStock } from './Economy';
import type { Market } from './Market';
import type { Particles } from '../fx/Particles';
import { BALANCE } from '../config/balance';

export type TraderState = 'docked' | 'departing' | 'away' | 'arriving' | 'docking' | 'toFrontier';

/** ponto de entrada/saída do cargueiro (borda do mapa, na baía a nordeste) */
const ENTRY = new THREE.Vector2(232, -222);

/**
 * Cargueiro comercial do Porto: ciclo
 * chegada → atracação → desembarque de novos moradores → carregamento → partida → viagem → retorno.
 * As mercadorias embarcadas são vendidas no momento da partida, ao preço vigente.
 */
export class CargoTrader {
  ship: Ship;
  state: TraderState = 'docked';
  /** campanha: o Porto está ocupado (frota do falcão, capitânia atracada) — o cargueiro fica ao largo */
  hold = false;
  timer = 0;
  plank: Gangplank | null = null;
  /** moradores a bordo aguardando o desembarque */
  passengers: Worker[] = [];
  /** receita da última venda e histórico */
  lastSale = 0;
  lastSaleItems: Partial<Record<ResourceType, number>> = {};
  /** preço registrado no momento da partida */
  voyages = 0;
  /** chamada ao chegar (o jogo decide quantos moradores vêm) */
  onArrival: ((t: CargoTrader) => void) | null = null;
  private dockFrom: { x: number; z: number; h: number } | null = null;
  /** cais onde está (ou para onde vai) atracar: o Porto da aldeia ou o cais da fronteira */
  at: Port;
  /**
   * Campanha: parada no cais da fronteira antes de seguir viagem (o estivador de lá embarca a carga
   * das carroças). `want` decide se vale a escala.
   */
  frontier: { port: Port; want: () => boolean } | null = null;
  /** carga da fronteira expedida para a própria aldeia (creditada ao atracar no Porto; não é vendida) */
  readonly homeCargo = emptyStock();
  private dockT = 0;
  private wood: THREE.Material;

  constructor(
    private naval: NavalWorld,
    readonly port: Port,
    private economy: Economy,
    private market: Market,
  ) {
    this.at = port;
    const b = port.berth(8);
    this.ship = naval.spawn('cargo', 'kingdom', b.x, b.z, b.heading, 'Santa Clara');
    this.wood = (naval as unknown as { mats: { wood: THREE.Material } }).mats?.wood ?? new THREE.MeshStandardMaterial({ color: 0x6a5038 });
    this.moor();
    this.timer = BALANCE.port.dockTime;
  }

  /** Troca o navio mercante (campanha: barco de carga do kit). Só no cais; a carga embarcada segue no novo. */
  useClass(cls: ShipClass, name: string) {
    if (this.ship.spec.cls === cls) return;
    const wasDocked = this.state === 'docked';
    this.unmoor();
    const old = this.ship;
    const b = this.port.berth(SHIP_SPECS[cls].beam);
    this.ship = this.naval.spawn(cls, 'kingdom', b.x, b.z, b.heading, name);
    this.ship.root.visible = old.root.visible;
    this.naval.remove(old);
    if (wasDocked) this.moor();
  }

  get docked() {
    return this.state === 'docked';
  }
  dockedAt(p: Port) {
    return this.state === 'docked' && this.at === p;
  }
  get capacityLeft() {
    let s = 0;
    for (const r of RESOURCE_TYPES) s += this.economy.shipCargo[r] + this.homeCargo[r];
    return Math.max(0, BALANCE.port.shipCapacity - s);
  }
  get cargoTotal() {
    return BALANCE.port.shipCapacity - this.capacityLeft;
  }

  /** prancha entre o costado voltado para o píer e a ponta do píer */
  private moor() {
    const s = this.ship;
    s.stopNav();
    s.speed = 0;
    s.throttle = 0;
    s.root.updateMatrixWorld(true);
    const sides = s.model.boarding;
    const pe = this.at.pierEnd();
    let best = sides[0];
    let bd = 1e9;
    for (const b of sides) {
      const w = s.toWorld(b.pos, new THREE.Vector3());
      const d = w.distanceTo(pe);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    const bw = s.toWorld(best.pos, new THREE.Vector3());
    // fim da prancha: na borda do píer, em frente ao ponto de embarque
    const root = this.at.pierRoot();
    const dir = new THREE.Vector3().subVectors(pe, root).setY(0).normalize();
    const t = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(bw, root).dot(dir), 2, root.distanceTo(pe));
    const side = new THREE.Vector3(dir.z, 0, -dir.x);
    if (side.dot(new THREE.Vector3().subVectors(bw, root)) < 0) side.negate();
    const end = root.clone().addScaledVector(dir, t).addScaledVector(side, 1.5);
    end.y = pe.y;
    this.plank = new Gangplank(s, best.side, end, this.wood);
    this.naval.group.add(this.plank.mesh);
    this.plank.update();
  }
  private unmoor() {
    if (this.plank) this.plank.mesh.removeFromParent();
    this.plank = null;
  }

  /** ponto do convés onde a carga é depositada */
  deckPoint(out = new THREE.Vector3()) {
    const sl = this.ship.model.slots[0];
    return this.ship.toWorld(sl ? sl.pos : new THREE.Vector3(0, 3, 0), out);
  }
  /** ponta do píer junto à prancha */
  plankEndOnPier(out = new THREE.Vector3()) {
    return out.copy(this.plank ? this.plank.end : this.at.pierEnd());
  }

  /** Embarca mercadorias (estivador) — tira do armazém do porto já ao pegar a carga. */
  load(r: ResourceType, amount: number) {
    this.economy.shipCargo[r] += amount;
    this.economy.changed();
  }

  private sell() {
    let total = 0;
    const items: Partial<Record<ResourceType, number>> = {};
    for (const r of RESOURCE_TYPES) {
      const q = this.economy.shipCargo[r];
      if (q <= 0) continue;
      const v = q * this.market.price[r];
      total += v;
      items[r] = q;
      this.market.sold(r, q);
      this.economy.shipCargo[r] = 0;
    }
    this.economy.coins += total;
    this.lastSale = Math.round(total);
    this.lastSaleItems = items;
    this.economy.changed();
  }

  update(dt: number) {
    const s = this.ship;
    this.timer -= dt;
    if (this.plank) this.plank.update();
    switch (this.state) {
      case 'docked': {
        s.speed = 0;
        const b = this.at.berth(s.spec.beam);
        // mantém o casco junto ao píer (amarras)
        s.x += (b.x - s.x) * Math.min(1, dt * 0.8);
        s.z += (b.z - s.z) * Math.min(1, dt * 0.8);
        // parte quando o tempo acaba, todos desembarcaram e (carregamento concluído ou porão cheio)
        const loading = (this.at === this.port ? this.loadingActive?.() : this.frontierLoading?.()) ?? false;
        if (this.timer <= 0 && !this.passengers.length && (!loading || this.capacityLeft <= 0 || this.timer < -40)) this.depart();
        // cais ocupado (campanha: frota inimiga ou capitânia no píer): o cargueiro sai e espera ao largo
        else if (this.hold && !this.passengers.length) this.depart();
        break;
      }
      case 'departing':
        if (!s.navigating) {
          s.stopNav();
          s.root.visible = false;
          this.state = 'away';
          this.timer = BALANCE.port.voyageTime;
        }
        break;
      case 'away':
        if (this.timer <= 0 && !this.hold) this.arrive();
        break;
      case 'arriving':
        if (!s.navigating) {
          s.stopNav();
          this.state = 'docking';
          this.dockFrom = { x: s.x, z: s.z, h: s.heading };
          this.dockT = 0;
        }
        break;
      case 'docking': {
        // manobra final de atracação: desliza até o costado encostar no píer
        this.dockT += dt / 9;
        const k = Math.min(1, this.dockT);
        const e = k * k * (3 - 2 * k);
        const b = this.at.berth(s.spec.beam);
        const f = this.dockFrom!;
        let dh = b.heading - f.h;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        s.x = f.x + (b.x - f.x) * e;
        s.z = f.z + (b.z - f.z) * e;
        s.heading = f.h + dh * e;
        s.speed = (1 - e) * 1.2;
        if (k >= 1) {
          this.state = 'docked';
          this.timer = BALANCE.port.dockTime;
          this.moor();
          if (this.at === this.port) {
            this.unloadHome();
            this.disembark?.(this);
          }
        }
        break;
      }
      case 'toFrontier':
        if (!s.navigating) {
          s.stopNav();
          this.state = 'docking';
          this.dockFrom = { x: s.x, z: s.z, h: s.heading };
          this.dockT = 0;
        }
        break;
    }
  }

  /** o jogo informa se o estivador ainda está carregando */
  loadingActive: (() => boolean) | null = null;
  /** estivador do cais da fronteira ainda embarcando */
  frontierLoading: (() => boolean) | null = null;
  /** o jogo conduz o desembarque dos passageiros */
  disembark: ((t: CargoTrader) => void) | null = null;

  /** carga da fronteira para a aldeia: entra no estoque interno ao atracar no Porto */
  private unloadHome() {
    let n = 0;
    for (const r of RESOURCE_TYPES) {
      const q = this.homeCargo[r];
      if (q <= 0) continue;
      this.economy.stock[r] += q;
      this.homeCargo[r] = 0;
      n += q;
    }
    if (n > 0) {
      this.economy.changed();
      this.onHomeCargo?.(n);
    }
  }
  onHomeCargo: ((n: number) => void) | null = null;

  private depart() {
    this.unmoor();
    // escala na fronteira: a venda fica para a partida de lá (mesma regra: vendido ao zarpar para fora)
    if (this.at === this.port && this.frontier && this.capacityLeft >= 6 && this.frontier.want()) {
      const fp = this.frontier.port;
      const b = fp.berth(this.ship.spec.beam);
      const ax = b.x + Math.sin(b.heading) * 22, az = b.z + Math.cos(b.heading) * 22;
      const appr = this.naval.nav.nearestOk(ax, az, this.ship.spec, 30);
      if (appr && this.ship.goTo(appr.x, appr.y, undefined, 5)) {
        this.at = fp;
        this.state = 'toFrontier';
        return;
      }
    }
    this.at = this.port;
    this.sell();
    this.voyages++;
    this.state = 'departing';
    const ok = this.ship.goTo(ENTRY.x, ENTRY.y, undefined, 10);
    if (!ok) {
      this.ship.root.visible = false;
      this.state = 'away';
      this.timer = BALANCE.port.voyageTime;
    }
  }

  private arrive() {
    const s = this.ship;
    const e = this.naval.nav.nearestOk(ENTRY.x, ENTRY.y, s.spec) ?? ENTRY;
    const b = this.port.berth(s.spec.beam);
    // ponto de aproximação: alinhado ao atracadouro, alguns comprimentos ao largo
    const ax = b.x + Math.sin(b.heading) * 26, az = b.z + Math.cos(b.heading) * 26;
    const appr = this.naval.nav.nearestOk(ax, az, s.spec, 30) ?? new THREE.Vector2(b.x, b.z);
    s.place(e.x, e.y, Math.atan2(appr.x - e.x, appr.y - e.y));
    s.root.visible = true;
    this.state = 'arriving';
    this.onArrival?.(this);
    if (!s.goTo(appr.x, appr.y, undefined, 5)) {
      s.place(appr.x, appr.y, b.heading + Math.PI);
      this.state = 'arriving';
    }
  }

  serialize() {
    return { state: this.state, timer: this.timer, voyages: this.voyages, lastSale: this.lastSale };
  }
}

// ====================================================================== estivador
/**
 * Estivador (trabalhador fixo do Porto): recolhe as mercadorias do armazém, caminha pelo píer, sobe a
 * prancha, deposita a carga no convés e volta — até lotar o navio ou acabar a mercadoria.
 */
export class StevedoreRole {
  label = 'Estivador — aguardando o navio';
  private carrying: { r: ResourceType; n: number } | null = null;
  private busy = false;

  constructor(
    private w: Worker,
    private port: Port,
    private trader: CargoTrader,
    private economy: Economy,
    private fx: Particles,
    /** cais da fronteira: estoque do cais e destino da carga (venda ou a própria aldeia) */
    private opts: { stock?: Record<ResourceType, number>; toShip?: (r: ResourceType, n: number) => void; staff?: boolean } = {},
  ) {
    if (opts.staff !== false) w.staff = true;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
  }

  get active() {
    return this.busy || !!this.carrying;
  }
  /** carga nas mãos (salvamento: volta ao estoque de origem) */
  get inHand() {
    return this.carrying;
  }
  private get stock() {
    return this.opts.stock ?? this.economy.portStock;
  }

  private pickResource(): ResourceType | null {
    // antes do Salão Real: a reserva de exportação do estoque (no próprio Porto) passa ao armazém do Porto
    if (!this.opts.stock && this.economy.storeIsPort) this.economy.releaseToPort();
    let best: ResourceType | null = null;
    let bq = 0.99;
    for (const r of RESOURCE_TYPES) {
      const q = this.stock[r];
      if (q > bq) {
        bq = q;
        best = r;
      }
    }
    return best;
  }

  private stallT = 0;
  private stallP = new THREE.Vector3();
  update(dt = 1 / 30) {
    if (this.busy) {
      // vigia: ocupado sem andar, sem transferência e sem animação por 15 s → desiste e devolve a carga
      const w = this.w;
      // (o nome do clipe fica gravado depois de terminar: a vigia mede se ele saiu do lugar)
      if (w.transfer || w.pos.distanceTo(this.stallP) > 0.3) {
        this.stallP.copy(w.pos);
        this.stallT = 0;
      } else this.stallT += dt;
      if (this.stallT > 20) {
        this.stallT = 0;
        this.abort();
      }
      return;
    }
    this.stallT = 0;
    this.stallP.copy(this.w.pos);
    const w = this.w;
    if (!this.trader.dockedAt(this.port) || this.trader.capacityLeft < 1 || this.trader.passengers.length) {
      this.label = this.trader.dockedAt(this.port) ? 'Estivador — aguardando' : 'Estivador — navio em viagem';
      const home = this.port.drop.food.stand;
      if (!w.moving && w.pos.distanceTo(home) > 3) w.moveTo(home.x, home.z, undefined, { clip: 'walk', speed: BALANCE.walkSpeed });
      return;
    }
    const r = this.pickResource();
    if (!r) {
      this.label = 'Estivador — armazém vazio';
      return;
    }
    this.busy = true;
    this.label = 'Estivador — carregando o navio';
    const dp = this.port.dropFor(r);
    const ok = w.moveTo(dp.stand.x, dp.stand.z, () =>
      w.faceTo(dp.facing, () =>
        w.playAction('liftCrate', () => {
          const n = Math.min(this.stock[r], BALANCE.port.loaderCarry * (StevedoreRole.carryMul()), this.trader.capacityLeft);
          if (n <= 0) {
            this.busy = false;
            return;
          }
          // a carga sai do armazém e fica nas mãos do estivador (em trânsito)
          this.stock[r] -= n;
          this.economy.inTransit[r] += n;
          this.carrying = { r, n };
          w.avatar.equip('carry', r === 'wood' ? 'logs' : 'basket', 'basket');
          if (r === 'wood') {
            const o = w.avatar.getSlot('carry');
            if (o) w.avatar.attachObject('carry', o, 'shoulder');
          }
          this.walkToShip();
        }),
      ),
    { clip: 'walk', speed: BALANCE.walkSpeed });
    // sem caminho até a pilha: tenta de novo depois (nunca fica ocupado para sempre)
    if (!ok) this.busy = false;
  }

  static carryMul = () => 1;

  private clip() {
    return this.carrying?.r === 'wood' ? 'carryLog' : 'carryBasket';
  }

  private walkToShip() {
    const w = this.w;
    const root = this.port.pierRoot();
    const foot = this.port.pierFoot();
    const ok = w.moveTo(foot.x, foot.z, () => this.port.rampTransfer(w, true, this.clip(), () => {
      const pe = this.trader.plankEndOnPier();
      w.transfer = {
        from: () => this.port.pierRoot(new THREE.Vector3()),
        to: () => this.trader.plankEndOnPier(new THREE.Vector3()),
        t: 0,
        dur: Math.max(2, root.distanceTo(pe) / BALANCE.carrySpeed),
        arc: 0,
        clip: this.clip(),
        onDone: () => this.boardPlank(),
      };
    }), { clip: this.clip(), speed: BALANCE.carrySpeed });
    // sem caminho até o píer: a carga volta ao armazém
    if (!ok) this.abort();
  }

  private boardPlank() {
    const w = this.w;
    const t = this.trader;
    if (!t.plank) return this.abort();
    w.transfer = {
      from: () => t.plankEndOnPier(new THREE.Vector3()),
      to: () => t.plank ? t.plank.start(new THREE.Vector3()) : t.deckPoint(new THREE.Vector3()),
      t: 0,
      dur: 2.2,
      arc: 0,
      clip: this.clip(),
      onDone: () => {
        w.transfer = {
          from: () => (t.plank ? t.plank.start(new THREE.Vector3()) : t.deckPoint(new THREE.Vector3())),
          to: () => t.deckPoint(new THREE.Vector3()),
          t: 0,
          dur: 1.6,
          arc: 0,
          clip: this.clip(),
          onDone: () => this.dropOnDeck(),
        };
      },
    };
  }

  private dropOnDeck() {
    const w = this.w;
    w.carrier = { obj: this.trader.ship.root, local: this.trader.ship.root.worldToLocal(w.pos.clone()), yaw: 0 };
    w.playAction(this.carrying?.r === 'wood' ? 'depositLog' : 'deposit', () => {
      w.carrier = null;
      this.returnAshore();
    });
  }

  private returnAshore() {
    const w = this.w;
    const t = this.trader;
    w.transfer = {
      from: () => t.deckPoint(new THREE.Vector3()),
      to: () => (t.plank ? t.plank.start(new THREE.Vector3()) : t.plankEndOnPier(new THREE.Vector3())),
      t: 0,
      dur: 1.6,
      arc: 0,
      clip: 'walk',
      onDone: () => {
        w.transfer = {
          from: () => (t.plank ? t.plank.start(new THREE.Vector3()) : t.plankEndOnPier(new THREE.Vector3())),
          to: () => t.plankEndOnPier(new THREE.Vector3()),
          t: 0,
          dur: 2.0,
          arc: 0,
          clip: 'walk',
          onDone: () => {
            w.transfer = {
              from: () => t.plankEndOnPier(new THREE.Vector3()),
              to: () => this.port.pierRoot(new THREE.Vector3()),
              t: 0,
              dur: Math.max(2, this.port.pierRoot().distanceTo(t.plankEndOnPier()) / BALANCE.walkSpeed),
              arc: 0,
              clip: 'walk',
              onDone: () => this.port.rampTransfer(w, false, 'walk', () => (this.busy = false)),
            };
          },
        };
      },
    };
  }

  private abort() {
    if (this.carrying) {
      this.economy.inTransit[this.carrying.r] -= this.carrying.n;
      this.stock[this.carrying.r] += this.carrying.n;
      this.carrying = null;
    }
    this.w.avatar.equip('carry', null, 'basket');
    this.busy = false;
  }

  onEvent(name: string, clip: string) {
    if ((clip === 'deposit' || clip === 'depositLog') && name === 'release' && this.carrying) {
      const { r, n } = this.carrying;
      this.economy.inTransit[r] -= n;
      if (this.opts.toShip) this.opts.toShip(r, n);
      else this.trader.load(r, n);
      this.carrying = null;
      this.w.avatar.equip('carry', null, 'basket');
      const p = this.trader.deckPoint();
      this.fx.burst('dust', p.setY(p.y + 0.2), new THREE.Vector3(0, 0.3, 0), 2, 0.5, 1);
    }
  }

  dispose() {
    this.abort();
  }
}

// ====================================================================== carregador (logística)
/**
 * Carregador: leva a parcela destinada à exportação do Salão Real até o armazém do Porto.
 * O recurso sai da fila de exportação ao ser recolhido e só entra no armazém do Porto na entrega.
 */
export class PorterRole {
  label = 'Logística — levando mercadorias ao Porto';
  private carrying: { r: ResourceType; n: number } | null = null;
  private disposed = false;

  constructor(
    private w: Worker,
    private hall: Store,
    private port: Port,
    private economy: Economy,
    private fx: Particles,
  ) {
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
  }

  private next() {
    if (this.disposed) return;
    let best: ResourceType | null = null;
    let bq = 0.99;
    for (const r of RESOURCE_TYPES)
      if (this.economy.reserved(r) > bq) {
        bq = this.economy.reserved(r);
        best = r;
      }
    if (!best) return this.w.goHome();
    const r = best;
    const dp = this.hall.dropFor(r);
    const w = this.w;
    w.moveTo(dp.stand.x, dp.stand.z, () =>
      w.faceTo(dp.facing, () =>
        w.playAction('pickup', () => {
          // só aqui a mercadoria sai do estoque do reino (já contada na entrega)
          const n = this.economy.takeExport(r, BALANCE.port.porterCarry * StevedoreRole.carryMul());
          if (n <= 0) return this.next();
          this.carrying = { r, n };
          if (r === 'wood') {
            w.avatar.equip('carry', 'logs', 'basket');
            const o = w.avatar.getSlot('carry');
            if (o) w.avatar.attachObject('carry', o, 'shoulder');
          } else w.avatar.equip('carry', 'basket', 'basket');
          const clip = r === 'wood' ? 'carryLog' : 'carryBasket';
          const pd = this.port.dropFor(r);
          w.moveTo(pd.stand.x, pd.stand.z, () => w.faceTo(pd.facing, () => w.playAction(r === 'wood' ? 'depositLog' : 'deposit', () => this.next())), { clip, speed: BALANCE.carrySpeed });
        }),
      ),
    { clip: 'walk', speed: BALANCE.walkSpeed });
  }

  private started = false;
  update() {
    if (!this.started) {
      this.started = true;
      this.next();
    }
  }

  onEvent(name: string, clip: string) {
    if ((clip === 'deposit' || clip === 'depositLog') && name === 'release' && this.carrying) {
      const { r, n } = this.carrying;
      this.economy.inTransit[r] -= n;
      this.economy.portStock[r] += n;
      this.carrying = null;
      this.w.avatar.equip('carry', null, 'basket');
      this.economy.changed();
      const p = this.port.dropFor(r).pile;
      this.fx.burst('dust', p.clone().setY(p.y + 0.3), new THREE.Vector3(0, 0.3, 0), 2, 0.5, 1);
    }
  }

  dispose() {
    this.disposed = true;
    if (this.carrying) {
      // devolve à fila (nada se perde nem se duplica)
      this.economy.returnExport(this.carrying.r, this.carrying.n);
      this.carrying = null;
    }
    this.w.avatar.equip('carry', null, 'basket');
  }
}
