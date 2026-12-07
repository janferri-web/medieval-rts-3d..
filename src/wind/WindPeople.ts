import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Store, DropPoint } from '../buildings/Store';
import type { ResourceType } from '../game/Economy';
import { WorkContext } from '../units/WorkContext';
import type { Worker } from '../units/Worker';
import type { Soldier } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { CharacterVariant } from '../units/CharacterAssets';
import type { Field } from '../farm/Field';
import { FarmerBehavior } from '../farm/Farmer';
import { buildRoyalPalms } from './WindPalms';
import { WindOasis } from './WindOasis';
import { WIND_CAPITAL as C, WIND_DEPOSITS, WIND_PADS, WIND_ROADS } from '../world/WindLayout';
import { windPlan, FOOTPRINT, WALK_Y, type Placement } from './WindPlan';
import { BALANCE } from '../config/balance';
import { RNG } from '../utils/random';

/**
 * País do Vento — população, produção e transporte (etapa PV3).
 *
 *  - Armazéns com pilhas visíveis (`WindStore`): depósitos das minas, armazém do povoado mineiro,
 *    armazém e celeiro da capital, celeiro do povoado agrícola, mercado e armazém do porto.
 *  - Mineiros (2 por mina) com o fluxo de extração do reino (`Worker`), entregando no depósito da mina.
 *  - Carregadores (`HaulRole`): mina → povoado mineiro → capital → porto; povoado agrícola → capital;
 *    celeiro → mercado. A carga sai de um estoque, fica "em trânsito" e entra no outro: nada se duplica.
 *  - Lavouras de painço e sorgo no povoado agrícola (`FarmerBehavior` com o celeiro local).
 *  - Moradores circulando (mercado, poço, praça, casas), compras no mercado (consumo).
 *  - Guardas na passarela da muralha (rondas por `Unit.transfer`), sentinelas nos portões, treino no
 *    pátio do quartel, acampamento, patrulhas a pé e a cavalo e vigias nas torres.
 *
 * Personagens PROVISÓRIOS: malhas do jogo (trabalhadores MakeHuman e soldados importados) com as cores
 * do Vento — os modelos `pv_*` serão importados um por vez, com aprovação (CLAUDE.md).
 */

export type WindGood = 'gold' | 'iron' | 'clay' | 'millet' | 'sorghum' | 'dates';
export const WIND_GOODS: WindGood[] = ['gold', 'iron', 'clay', 'millet', 'sorghum', 'dates'];
const ORES: WindGood[] = ['gold', 'iron', 'clay'];
const FOODS: WindGood[] = ['millet', 'sorghum', 'dates'];

const NAMES = ['Amenu', 'Sethi', 'Nefru', 'Kaemu', 'Tahir', 'Iset', 'Meret', 'Hesy', 'Sanu', 'Rami', 'Teti', 'Neshi', 'Ahmes', 'Djesu', 'Kiya', 'Nubet', 'Paser', 'Huya', 'Tiaa', 'Wenu', 'Ipuy', 'Merit', 'Rensi', 'Satu', 'Khay', 'Nakht', 'Baki', 'Tuya', 'Sennu', 'Hapu', 'Ineni', 'Mahu', 'Ruia', 'Tjay', 'Yuya', 'Henut'];

/** unidades por peça visível nas pilhas */
const PER_PIECE = 10;
const PIECES = 12;
/** estoque máximo no depósito de uma mina (acima disso os mineiros descansam) */
const MINE_CAP = 160;

// ------------------------------------------------------------------ armazém com pilhas visíveis
let pileRes: { geo: Record<WindGood, THREE.BufferGeometry>; mat: Record<WindGood, THREE.MeshStandardMaterial> } | null = null;
function pileResources() {
  if (pileRes) return pileRes;
  const ore = new THREE.DodecahedronGeometry(0.2, 0);
  const sack = new THREE.SphereGeometry(0.27, 9, 6).scale(1, 1.15, 0.85);
  const basket = new THREE.CylinderGeometry(0.24, 0.19, 0.3, 10);
  const m = (c: number, r = 0.85, mt = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt });
  pileRes = {
    geo: { gold: ore, iron: ore, clay: ore, millet: sack, sorghum: sack, dates: basket },
    mat: { gold: m(0x9a8a62, 0.55, 0.4), iron: m(0x5c463a, 0.75, 0.25), clay: m(0x83563a, 0.6), millet: m(0xc2ad80, 0.95), sorghum: m(0xa47a58, 0.95), dates: m(0x8a6438, 0.9) },
  };
  return pileRes;
}

/**
 * Armazém do País do Vento: pilhas por mercadoria à frente da porta (+Z local do modelo), uma
 * `InstancedMesh` por mercadoria (as peças aparecem conforme o estoque).
 */
export class WindStore implements Store {
  readonly stock = Object.fromEntries(WIND_GOODS.map((g) => [g, 0])) as Record<WindGood, number>;
  readonly yardCenter: THREE.Vector3;
  readonly gate: THREE.Vector3;
  private drops = new Map<WindGood, DropPoint[]>();
  private turn = new Map<WindGood, number>();
  private piles = new Map<WindGood, THREE.InstancedMesh>();
  /** lado do edifício escolhido para as pilhas (0 frente, 1 +X, 2 fundos, 3 −X local) */
  readonly side: number;

  /**
   * `rect`: retângulo de colisão local do edifício; `reach`: ponto que precisa alcançar as pilhas a pé
   * (ex.: a frente de lavra da mina) — escolhe o lado do edifício com caminho até ele.
   */
  constructor(
    readonly name: string,
    p: { x: number; z: number; yaw: number },
    rect: [number, number, number, number],
    readonly goods: WindGood[],
    parent: THREE.Group,
    g: Game,
    reach?: THREE.Vector3,
  ) {
    const R = pileResources();
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const L = (lx: number, lz: number) => new THREE.Vector3(p.x + lx * c + lz * s, 0, p.z - lx * s + lz * c);
    const ground = (v: THREE.Vector3) => v.setY(g.world.groundAt(v.x, v.z));
    const [rcx, rcz, hw, hd] = rect;
    const n = goods.length;
    // frame de cada lado: direção para fora (dx,dz), lateral (px,pz) e distância da face
    const frame = (k: number) => {
      const dx = [0, 1, 0, -1][k], dz = [1, 0, -1, 0][k];
      const F = [rcz + hd, rcx + hw, hd - rcz, hw - rcx][k];
      const ox = k % 2 ? 0 : rcx, oz = k % 2 ? rcz : 0;
      return (lat: number, out: number) => L(ox + dz * lat + dx * (F + out), oz - dx * lat + dz * (F + out));
    };
    let side = 0;
    const ok = (k: number) => {
      const at = frame(k);
      for (let i = 0; i < n; i++) {
        const st = at((i - (n - 1) / 2) * 1.7, 2.1);
        if (!g.nav.isFree(st.x, st.z)) return false;
        if (reach && i === 0) {
          const path = g.nav.findPath(reach.x, reach.z, st.x, st.z);
          if (!path || Math.hypot(path[path.length - 1].x - st.x, path[path.length - 1].y - st.z) > 0.5) return false;
        }
      }
      return true;
    };
    for (const k of [0, 1, 3, 2]) if (ok(k)) {
      side = k;
      break;
    }
    this.side = side;
    const at = frame(side);
    this.yardCenter = ground(at(0, 1.6));
    this.gate = ground(at(0, 3.2));
    const yawSide = p.yaw + [0, Math.PI / 2, Math.PI, -Math.PI / 2][side];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    goods.forEach((k, i) => {
      const lx = (i - (n - 1) / 2) * 1.7;
      const base = ground(at(lx, 0.85));
      // três vagas de entrega por pilha (quem chega junto não disputa o mesmo ponto)
      const pts: DropPoint[] = [];
      for (const o of [0, -0.8, 0.8]) {
        let stand = at(lx + o, 2.1);
        if (!g.nav.isFree(stand.x, stand.z)) {
          const free = g.nav.nearestFree(stand.x, stand.z, 3);
          if (!free) continue;
          stand = new THREE.Vector3(free.x, 0, free.y);
        }
        ground(stand);
        pts.push({ stand, facing: Math.atan2(base.x - stand.x, base.z - stand.z), pile: base });
      }
      this.drops.set(k, pts);
      this.turn.set(k, 0);
      const im = new THREE.InstancedMesh(R.geo[k], R.mat[k], PIECES);
      for (let j = 0; j < PIECES; j++) {
        const row = Math.floor(j / 3), col = j % 3;
        // pirâmide baixa: 3 por camada, camadas recuadas
        const off = at(lx + (col - 1) * 0.42 * (1 - row * 0.12), 0.85 - row * 0.05);
        const y = g.world.groundAt(off.x, off.z) + (k === 'dates' ? 0.15 : 0.16) + row * (k === 'dates' ? 0.3 : 0.24);
        q.setFromEuler(new THREE.Euler(0, yawSide + j * 1.7, 0));
        sc.setScalar(k === 'millet' || k === 'sorghum' ? 1 : 0.9 + ((j * 37) % 7) * 0.04);
        im.setMatrixAt(j, m4.compose(new THREE.Vector3(off.x, y, off.z), q, sc));
      }
      // a pilha ocupa espaço (ninguém a atravessa)
      g.nav.disc(base.x, base.z, 0.75, 1);
      im.count = 0;
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.computeBoundingSphere();
      parent.add(im);
      this.piles.set(k, im);
    });
  }

  private key(r: ResourceType): WindGood {
    const k = r as WindGood;
    return this.goods.includes(k) ? k : this.goods[0];
  }
  dropFor(r: ResourceType): DropPoint {
    const k = this.key(r);
    const list = this.drops.get(k)!;
    const t = this.turn.get(k)!;
    this.turn.set(k, t + 1);
    return list[t % list.length];
  }
  addStock(r: ResourceType, amount: number) {
    const k = this.key(r);
    this.stock[k] += amount;
    this.refresh(k);
  }
  removeStock(r: ResourceType, amount: number) {
    const k = this.key(r);
    this.stock[k] = Math.max(0, this.stock[k] - amount);
    this.refresh(k);
  }
  /** retira até `n` (o que houver) e devolve o retirado */
  take(k: WindGood, n: number) {
    const t = Math.min(n, this.stock[k]);
    if (t > 0) this.removeStock(k, t);
    return t;
  }
  private refresh(k: WindGood) {
    const im = this.piles.get(k);
    if (im) im.count = Math.min(PIECES, Math.ceil(this.stock[k] / PER_PIECE));
  }
  /** economia "de bolso" exigida pelo contexto de trabalho (o estoque já está nas pilhas) */
  readonly economy = { deposit: (_r: ResourceType, _n: number) => {} };
}

/** Contabilidade do País do Vento: mercadorias em trânsito, moedas e vendas. */
export class WindEconomy {
  readonly inTransit = Object.fromEntries(WIND_GOODS.map((g) => [g, 0])) as Record<WindGood, number>;
  /** consumido pelos moradores (compras no mercado) */
  readonly consumed = Object.fromEntries(WIND_GOODS.map((g) => [g, 0])) as Record<WindGood, number>;
  /** embarcado e vendido (navio mercante) */
  readonly exported = Object.fromEntries(WIND_GOODS.map((g) => [g, 0])) as Record<WindGood, number>;
  coins = 200;
}

// ------------------------------------------------------------------ carregadores
interface Route {
  from: WindStore;
  to: WindStore;
  goods: WindGood[];
  /** estoque mantido na origem */
  keep: number;
  /** carga mínima que justifica a viagem */
  min: number;
}

/** Carregador: leva mercadorias de um armazém a outro pelas estradas (carga em trânsito, nada duplica). */
class HaulRole {
  label = 'Transporte';
  private carrying: { g: WindGood; n: number; to: WindStore } | null = null;
  private busy = false;
  private wait: number;
  private turn = 0;
  private disposed = false;
  stalls = 0;
  trips = 0;

  constructor(
    private w: Worker,
    private routes: Route[],
    private econ: WindEconomy,
    private home: THREE.Vector3,
    private carry: number,
    private name: string,
    delay = 0,
  ) {
    this.wait = delay;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('back', null, 'back');
    w.avatar.equip('carry', null, 'basket');
  }

  private pick(): { r: Route; g: WindGood } | null {
    for (let k = 0; k < this.routes.length; k++) {
      const r = this.routes[(this.turn + k) % this.routes.length];
      let best: WindGood | null = null, bq = 0;
      for (const g of r.goods) {
        const q = r.from.stock[g] - r.keep;
        if (q >= r.min && q > bq) {
          bq = q;
          best = g;
        }
      }
      if (best) {
        this.turn = (this.turn + k + 1) % this.routes.length;
        return { r, g: best };
      }
    }
    return null;
  }

  private fail() {
    this.stalls++;
    this.busy = false;
    this.wait = 8;
  }

  private next() {
    if (this.disposed) return;
    const job = this.pick();
    const w = this.w;
    if (!job) {
      this.label = `${this.name}: aguardando carga`;
      this.busy = true;
      if (w.pos.distanceTo(this.home) > 5) {
        if (!w.moveTo(this.home.x, this.home.z, () => ((this.busy = false), (this.wait = 12)), { clip: 'walk', speed: BALANCE.walkSpeed })) this.fail();
      } else {
        this.busy = false;
        this.wait = 10;
      }
      return;
    }
    const { r, g } = job;
    const src = r.from.dropFor(g);
    this.busy = true;
    this.label = `${this.name}: indo buscar (${r.from.name})`;
    const ok = w.moveTo(src.stand.x, src.stand.z, () =>
      w.faceTo(src.facing, () =>
        w.playAction('pickup', () => {
          w.action = null;
          const n = r.from.take(g, this.carry);
          if (n <= 0) return void ((this.busy = false), (this.wait = 2));
          this.econ.inTransit[g] += n;
          this.carrying = { g, n, to: r.to };
          w.avatar.equip('carry', 'basket', 'basket');
          const dst = r.to.dropFor(g);
          this.label = `${this.name}: levando ${n} (${r.from.name} → ${r.to.name})`;
          const ok2 = w.moveTo(dst.stand.x, dst.stand.z, () =>
            w.faceTo(dst.facing, () => w.playAction('deposit', () => {
              w.action = null;
              this.trips++;
              this.busy = false;
              this.wait = 1.5;
            })),
          { clip: 'carryBasket', speed: BALANCE.carrySpeed });
          if (!ok2) this.giveBack(r.from);
        }),
      ),
    { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) this.fail();
  }

  /** sem caminho até o destino: a carga volta à origem (nada some) */
  private giveBack(from: WindStore) {
    if (this.carrying) {
      this.econ.inTransit[this.carrying.g] -= this.carrying.n;
      from.addStock(this.carrying.g, this.carrying.n);
      this.carrying = null;
    }
    this.w.avatar.equip('carry', null, 'basket');
    this.fail();
  }

  update(dt: number) {
    if (this.busy || this.w.dead) return;
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }

  onEvent(name: string, clip: string) {
    if (clip === 'deposit' && name === 'release' && this.carrying) {
      const { g, n, to } = this.carrying;
      this.econ.inTransit[g] -= n;
      to.addStock(g, n);
      this.carrying = null;
      this.w.avatar.equip('carry', null, 'basket');
    }
  }

  dispose() {
    this.disposed = true;
    if (this.carrying) {
      // devolve ao destino (já estava a caminho): conservação da carga
      this.econ.inTransit[this.carrying.g] -= this.carrying.n;
      this.carrying.to.addStock(this.carrying.g, this.carrying.n);
      this.carrying = null;
    }
  }
}

// ------------------------------------------------------------------ moradores
/** Morador: circula entre o mercado, o poço, a praça e as casas; compra no mercado (consumo). */
class CitizenRole {
  label = 'Morador';
  private busy = false;
  private wait: number;
  private basket = false;
  constructor(
    private w: Worker,
    private spots: { p: THREE.Vector3; face: number; kind: 'market' | 'well' | 'home' | 'plaza' }[],
    private market: WindStore,
    private econ: WindEconomy,
    private rng: RNG,
  ) {
    this.wait = rng.range(0.5, 6);
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
  }
  private next() {
    const w = this.w;
    // depois de comprar, vai para casa com o cesto
    const pool = this.basket ? this.spots.filter((s) => s.kind === 'home') : this.spots;
    const s = pool[Math.floor(this.rng.next() * pool.length)];
    const a = this.rng.next() * Math.PI * 2, rr = s.kind === 'plaza' ? this.rng.range(0.5, 4) : this.rng.range(0, 0.8);
    let x = s.p.x + Math.cos(a) * rr, z = s.p.z + Math.sin(a) * rr;
    // destino sempre numa célula livre (nunca dentro de parede, poço ou barraca)
    // (o centro da célula: o corpo inteiro fica fora das malhas)
    x = Math.round(x);
    z = Math.round(z);
    if (!(this.w as unknown as { nav: import('../game/NavGrid').NavGrid }).nav.isFree(x, z)) {
      x = s.p.x;
      z = s.p.z;
    }
    this.busy = true;
    this.label = s.kind === 'market' ? 'Morador: indo ao mercado' : s.kind === 'well' ? 'Morador: indo ao poço' : s.kind === 'home' ? 'Morador: voltando para casa' : 'Morador: passeando';
    const ok = w.moveTo(x, z, () =>
      w.faceTo(s.face + this.rng.range(-0.4, 0.4), () => {
        if (s.kind === 'market' && !this.basket) {
          const g = FOODS[Math.floor(this.rng.next() * FOODS.length)];
          w.playAction('pickup', () => {
            w.action = null;
            const n = this.market.take(g, 2);
            if (n > 0) {
              this.econ.consumed[g] += n;
              this.econ.coins += n * 2;
              this.basket = true;
              w.avatar.equip('carry', 'basket', 'basket');
            }
            this.busy = false;
            this.wait = this.rng.range(1, 3);
          });
        } else if (s.kind === 'home' && this.basket) {
          w.playAction('deposit', () => {
            w.action = null;
            this.basket = false;
            w.avatar.equip('carry', null, 'basket');
            this.busy = false;
            this.wait = this.rng.range(8, 20);
          });
        } else if (s.kind === 'well') {
          w.playAction('tend', () => ((w.action = null), (this.busy = false), (this.wait = this.rng.range(2, 5))), 0.3);
        } else {
          this.busy = false;
          this.wait = this.rng.range(5, 16);
        }
      }),
    { clip: this.basket ? 'carryBasket' : 'walk', speed: BALANCE.walkSpeed * this.rng.range(0.8, 1.05) });
    if (!ok) {
      this.busy = false;
      this.wait = 4;
    }
  }
  update(dt: number) {
    if (this.busy || this.w.dead) return;
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }
  onEvent() {}
  dispose() {}
}

// ------------------------------------------------------------------ soldados
type Duty = 'wall' | 'gate' | 'train' | 'camp' | 'patrol' | 'tower';
interface SoldierMind {
  s: Soldier;
  duty: Duty;
  post: THREE.Vector3;
  face: number;
  t: number;
  /** rota (patrulha) ou pontos da ronda na muralha */
  route?: THREE.Vector3[];
  wp: number;
  dir: 1 | -1;
  busy?: boolean;
}

/** distância de (x,z) ao eixo mais próximo das estradas do Vento */
function roadDist(x: number, z: number) {
  let best = 1e9;
  for (const r of WIND_ROADS) {
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - r.w / 2);
    }
  }
  return best;
}

export class WindPeople {
  readonly econ = new WindEconomy();
  readonly stores = new Map<string, WindStore>();
  readonly group = new THREE.Group();
  readonly workers: Worker[] = [];
  readonly miners: Worker[] = [];
  readonly haulers: { w: Worker; role: HaulRole }[] = [];
  readonly farmers: Worker[] = [];
  readonly citizens: Worker[] = [];
  readonly soldiers: SoldierMind[] = [];
  readonly riders: Unit[] = [];
  readonly fields: Field[] = [];
  readonly contexts: WorkContext[] = [];
  oasis!: WindOasis;
  readonly color = new THREE.Color('#2f6f6a');
  private rng = new RNG(4242);
  private names = 0;
  private plan = windPlan();

  constructor(private g: Game) {
    g.scene.add(this.group);
    this.buildStores();
    g.combat.refuges.wind = this.storeOf('capital.armazem').gate.clone();
  }

  /** cria toda a população (chamado depois das jazidas e da vegetação) */
  populate() {
    this.mines();
    this.haul();
    this.oasis = new WindOasis(this.g);
    this.group.add(this.oasis.group);
    for (const l of this.oasis.layers) this.g.vegetation.layers.push(l);
    // palmeiras-imperiais da capital (nos canteiros da praça, do pátio e da avenida)
    {
      const spots = this.g.wind.placed.filter((p) => p.id === 'proc:canteiro').map((p) => ({ x: p.x, z: p.z, y: p.y }));
      const palms = buildRoyalPalms(this.g, spots);
      this.group.add(palms.group);
      for (const l of palms.layers) this.g.vegetation.layers.push(l);
    }
    this.farms();
    {
      const st = this.storeOf('agricola.celeiro');
      const w = this.spawnWorker(st.gate, this.g.work, this.workers.length, false);
      w.home = () => st.gate;
      this.oasis.startHarvester(w, st, this.econ);
      this.farmers.push(w);
    }
    this.townsfolk();
    this.army();
  }

  storeOf(id: string) {
    return this.stores.get(id)!;
  }

  private name() {
    return NAMES[this.names++ % NAMES.length];
  }

  private find(town: string, id: string, role?: string): Placement {
    const p = this.plan.placements.find((q) => q.town === town && q.id === id && (role === undefined || q.role === role));
    if (!p) throw new Error(`País do Vento: colocação ausente ${town}/${id}/${role}`);
    return p;
  }

  private front(id: string) {
    const r = FOOTPRINT[id]?.[0];
    return r ? r[1] + r[3] : 2;
  }
  private rect(id: string): [number, number, number, number] {
    return (FOOTPRINT[id]?.[0] ?? [0, 0, 1, 1]) as [number, number, number, number];
  }

  private buildStores() {
    const add = (key: string, name: string, p: Placement, goods: WindGood[], reach?: THREE.Vector3) => {
      this.stores.set(key, new WindStore(name, p, this.rect(p.id), goods, this.group, this.g, reach));
    };
    add('capital.armazem', 'Armazém da capital', this.find('capital', 'deposito', 'armazem'), ORES);
    add('capital.celeiro', 'Celeiro da capital', this.find('capital', 'deposito', 'celeiro'), FOODS);
    add('capital.mercado', 'Mercado', this.find('capital', 'oficina_util', 'mercado'), FOODS);
    add('mineiro.armazem', 'Armazém do povoado mineiro', this.find('mineiro', 'deposito', 'armazem'), ORES);
    add('agricola.celeiro', 'Celeiro do povoado agrícola', this.find('agricola', 'deposito', 'celeiro'), FOODS);
    add('porto.armazem', 'Armazém do porto', this.find('porto', 'deposito', 'armazem'), [...ORES, ...FOODS]);
    // depósitos das minas: as pilhas ficam do lado alcançável a partir da frente de lavra (o patamar)
    for (const d of WIND_DEPOSITS) {
      const pad = WIND_PADS.find((q) => q.id === d.id)!;
      const f = this.g.nav.nearestFree(pad.x, pad.z, 6);
      add(`mina.${d.id}`, `Depósito da mina (${d.id})`, this.find(d.id, 'proc:minerio'), [d.kind], f ? new THREE.Vector3(f.x, 0, f.y) : undefined);
    }
  }

  private shelter(town: string) {
    const p = this.find(town, 'abrigo', town === 'acampamento' ? 'tenda' : 'abrigo');
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const lz = this.front('abrigo') + 1.5;
    const f = this.g.nav.nearestFree(p.x + lz * s, p.z + lz * c, 4);
    return new THREE.Vector3(f?.x ?? p.x, 0, f?.y ?? p.z);
  }

  private variant(i: number): CharacterVariant {
    return (['worker_m_a', 'worker_m_b', 'worker_f_a', 'worker_m_a', 'worker_f_b', 'worker_m_b'] as CharacterVariant[])[i % 6];
  }

  private spawnWorker(at: THREE.Vector3, ctx: WorkContext, i: number, female?: boolean) {
    const g = this.g;
    const v = female === undefined ? this.variant(i) : female ? (i % 2 ? 'worker_f_a' : 'worker_f_b') : i % 2 ? 'worker_m_a' : 'worker_m_b';
    const a = this.rng.next() * Math.PI * 2;
    const f = g.nav.nearestFree(at.x + Math.cos(a) * 1.5, at.z + Math.sin(a) * 1.5, 6);
    const w = g.units.spawnWorkerIn(v, f?.x ?? at.x, f?.y ?? at.z, this.name(), ctx, 'wind');
    w.staff = true;
    this.workers.push(w);
    return w;
  }

  // ---------------------------------------------------------------- minas
  private mines() {
    const g = this.g;
    // jazidas do Vento: ids de recurso ≥ 2 000 000 (os ids salvos do reino não mudam)
    const cursor = g.world.resourceIdCursor;
    g.world.resourceIdCursor = Math.max(2_000_000, cursor);
    WIND_DEPOSITS.forEach((d, i) => {
      const dep = g.deposits.add(g.world, { kind: d.kind, x: d.x, z: d.z, seed: d.seed, owner: 'wind' });
      // jazida grande (o País do Vento a explora há gerações)
      (dep as { max: number }).max = dep.amount = 1e6;
      for (const b of dep.blockers) g.nav.disc(b.x, b.z, b.r, 1);
      const store = this.storeOf(`mina.${d.id}`);
      const ctx = new WorkContext(g.world, g.nav, g.vegetation, store, g.deposits, g.fx, store.economy as never, g.work.eq);
      ctx.owner = 'wind';
      this.contexts.push(ctx);
      g.scene.add(ctx.group);
      const home = this.shelter(d.id);
      for (let k = 0; k < 2; k++) {
        const w = this.spawnWorker(home, ctx, i * 2 + k, false);
        w.home = () => home;
        w.assign(d.kind);
        this.miners.push(w);
      }
    });
    g.world.resourceIdCursor = cursor;
  }

  private haulWorker(home: THREE.Vector3, routes: Route[], carry: number, delay: number) {
    const w = this.spawnWorker(home, this.g.work, this.workers.length);
    w.home = () => home;
    const role = new HaulRole(w, routes, this.econ, home, carry, w.name, delay);
    w.setRole(role);
    this.haulers.push({ w, role });
    return w;
  }

  // ---------------------------------------------------------------- transporte
  private haul() {
    const S = (k: string) => this.storeOf(k);
    const mv = S('mineiro.armazem'), capA = S('capital.armazem'), capC = S('capital.celeiro');
    const mine = (id: string, kind: WindGood): Route => ({ from: S(`mina.${id}`), to: mv, goods: [kind], keep: 0, min: 12 });
    const mvHome = mv.gate.clone();
    // minas → povoado mineiro
    this.haulWorker(mvHome, [mine('goldA', 'gold'), mine('ironA', 'iron')], 30, 4);
    this.haulWorker(mvHome, [mine('clayA', 'clay'), mine('goldB', 'gold')], 30, 9);
    this.haulWorker(mvHome, [mine('ironB', 'iron'), mine('clayB', 'clay')], 30, 14);
    // povoado mineiro → capital (caravana)
    for (let i = 0; i < 3; i++) this.haulWorker(mvHome, [{ from: mv, to: capA, goods: ORES, keep: 0, min: 20 }], 40, 20 + i * 30);
    // povoado agrícola → celeiro da capital
    const ag = S('agricola.celeiro');
    this.haulWorker(ag.gate.clone(), [{ from: ag, to: capC, goods: FOODS, keep: 0, min: 12 }], 20, 15);
    // celeiro → mercado (abastece as tendas)
    this.haulWorker(capC.gate.clone(), [{ from: capC, to: S('capital.mercado'), goods: FOODS, keep: 0, min: 6 }], 12, 25);
    // capital → porto (exportação: só o excedente sobre a reserva da capital)
    const port = S('porto.armazem');
    for (let i = 0; i < 2; i++)
      this.haulWorker(capA.gate.clone(), [
        { from: capA, to: port, goods: ORES, keep: 30, min: 15 },
        { from: capC, to: port, goods: FOODS, keep: 60, min: 15 },
      ], 40, 30 + i * 50);
  }

  // ---------------------------------------------------------------- lavouras
  private farms() {
    const g = this.g;
    const ag = this.find('agricola', 'deposito', 'celeiro');
    const store = this.storeOf('agricola.celeiro');
    const econ = { deposit: () => {} } as never;
    const R = BALANCE.farm.levels[0].R;
    const crops: ('millet' | 'sorghum')[] = ['millet', 'sorghum'];
    for (const crop of crops) {
      let made: Field | null = null;
      for (let r = 34; r <= 80 && !made; r += 6)
        for (let k = 0; k < 24 && !made; k++) {
          const a = (k / 24) * Math.PI * 2;
          const x = ag.x + Math.cos(a) * r, z = ag.z + Math.sin(a) * r;
          if (roadDist(x, z) < R + 2) continue;
          if (this.fields.some((f) => Math.hypot(f.cx - x, f.cz - z) < R * 2 + 4)) continue;
          made = g.farm.createField(crop, x, z);
        }
      if (!made) {
        console.warn('País do Vento: sem área para lavoura de', crop);
        continue;
      }
      made.foreign = true;
      this.fields.push(made);
      for (let k = 0; k < 2; k++) {
        const w = this.spawnWorker(store.gate, g.work, this.workers.length);
        w.home = () => store.gate;
        w.setRole(new FarmerBehavior(w, made, g.farm, store, econ, g.fx, this.group));
        this.farmers.push(w);
      }
    }
  }

  // ---------------------------------------------------------------- moradores
  private townsfolk() {
    const g = this.g;
    const spots: { p: THREE.Vector3; face: number; kind: 'market' | 'well' | 'home' | 'plaza' }[] = [];
    const free = (x: number, z: number) => {
      const f = g.nav.nearestFree(x, z, 4);
      return new THREE.Vector3(f?.x ?? x, 0, f?.y ?? z);
    };
    // portas das casas (encaixes de entrada: +Z local)
    for (const p of this.plan.placements) {
      if (p.town !== 'capital') continue;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const L = (lx: number, lz: number) => free(p.x + lx * c + lz * s, p.z - lx * s + lz * c);
      if (p.id === 'casa_menor') spots.push({ p: L(-0.6, 3.6), face: p.yaw + Math.PI, kind: 'home' });
      else if (p.id === 'casa_torre') spots.push({ p: L(0, 4.2), face: p.yaw + Math.PI, kind: 'home' });
      else if (p.id === 'abrigo' && p.role === 'mercado') spots.push({ p: L(0, 3.4), face: p.yaw + Math.PI, kind: 'market' });
      else if (p.id === 'proc:poco') spots.push({ p: L(0, 2.2), face: p.yaw + Math.PI, kind: 'well' }, { p: L(0, -2.2), face: p.yaw, kind: 'well' });
      else if (p.id === 'proc:chafariz')
        // água do chafariz: quatro pontos em volta da bacia, de frente para ela
        for (const a of [0.4, 2.0, 3.6, 5.2]) spots.push({ p: L(Math.sin(a) * 4.1, Math.cos(a) * 4.1), face: p.yaw + a + Math.PI, kind: 'well' });
    }
    const mk = this.storeOf('capital.mercado');
    spots.push({ p: mk.dropFor('millet').stand.clone(), face: mk.dropFor('millet').facing, kind: 'market' });
    spots.push({ p: free(56.7, -884), face: 0, kind: 'plaza' }, { p: free(40, -870), face: 0, kind: 'plaza' }, { p: free(32, -893.5), face: Math.PI, kind: 'plaza' });
    for (let i = 0; i < 10; i++) {
      const s = spots[Math.floor(this.rng.next() * spots.length)];
      const w = this.spawnWorker(s.p, g.work, i + 3, i % 2 === 0);
      w.home = () => s.p;
      w.setRole(new CitizenRole(w, spots, mk, this.econ, new RNG(900 + i)));
      this.citizens.push(w);
    }
  }

  // ---------------------------------------------------------------- exército
  private soldier(kind: 'swordsman' | 'spearman' | 'archer', at: THREE.Vector3, duty: Duty, face = 0) {
    const g = this.g;
    const f = g.nav.nearestFree(at.x, at.z, 5);
    const s = g.units.spawnSoldier(kind, f?.x ?? at.x, f?.y ?? at.z, this.name(), 'wind');
    s.combat = g.combat;
    s.ai = duty !== 'wall';
    s.walkSpeed = 1.25;
    s.yaw = face;
    const m: SoldierMind = { s, duty, post: new THREE.Vector3(f?.x ?? at.x, 0, f?.y ?? at.z), face, t: this.rng.range(1, 6), wp: 0, dir: 1 };
    this.soldiers.push(m);
    return m;
  }

  private army() {
    const g = this.g;
    const P = this.plan;
    // guardas na passarela: sobem pela escada e fazem a ronda
    const wy = C.h + WALK_Y;
    P.rounds.forEach((round, ri) => {
      for (let k = 0; k < 2; k++) {
        // escadas: 0–1 sul (oeste/leste), 2–3 norte, 4 leste, 5 oeste
        const st = P.stairs[ri === 0 ? (k === 0 ? 0 : 5) : (k === 0 ? 1 : 4)] ?? P.stairs[0];
        const m = this.soldier(k === 0 ? 'archer' : 'spearman', new THREE.Vector3(st.base.x, 0, st.base.z), 'wall');
        m.route = round.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        m.wp = k === 0 ? 0 : 3;
        m.t = 2 + ri * 3 + k * 7;
        m.post = new THREE.Vector3(st.base.x, C.h, st.base.z);
        (m as SoldierMind & { stair: typeof st }).stair = st;
        void wy;
      }
    });
    // guarda de honra do palácio: dois lanceiros ladeando o arco de entrada, de frente para o pátio
    {
      const pal = P.placements.find((p) => p.id === 'palacio');
      if (pal) for (const lx of [-3.0, 3.0]) this.soldier('spearman', new THREE.Vector3(pal.x + lx, 0, pal.z + 9.2), 'gate', pal.yaw);
    }
    // sentinelas dos portões (por dentro, um de cada lado da passagem)
    for (const gt of P.gates) {
      const c = Math.cos(gt.yaw), s = Math.sin(gt.yaw);
      for (const side of [-1, 1]) {
        const lx = side * 3.2, lz = -3.6;
        const p = new THREE.Vector3(gt.x + lx * c + lz * s, 0, gt.z - lx * s + lz * c);
        this.soldier('spearman', p, 'gate', gt.yaw);
      }
    }
    // treino no pátio do quartel: pares frente a frente
    for (let i = 0; i < 6; i++) {
      const x = 79 + (i >> 1) * 5, z = -903 + (i & 1 ? 1.3 : -1.3);
      this.soldier('swordsman', new THREE.Vector3(x, 0, z), 'train', i & 1 ? Math.PI : 0);
    }
    // acampamento: guarnição em volta do fogo, uma vigia na torre
    const cx = 140, cz = -316;
    for (let i = 0; i < 5; i++) {
      const a = 0.6 + i * 1.25;
      this.soldier(i === 4 ? 'archer' : i % 2 ? 'spearman' : 'swordsman', new THREE.Vector3(cx + Math.sin(a) * 5, 0, cz + Math.cos(a) * 5), 'camp', a + Math.PI);
    }
    // patrulha a pé: acampamento → torre do porto → porto → acampamento
    const pr = [new THREE.Vector3(145, 0, -305), new THREE.Vector3(188, 0, -318), new THREE.Vector3(204, 0, -302), new THREE.Vector3(170, 0, -296)];
    for (let i = 0; i < 4; i++) {
      const m = this.soldier(i === 3 ? 'archer' : 'spearman', pr[0].clone().add(new THREE.Vector3((i % 2) * 1.6, 0, (i >> 1) * 1.6)), 'patrol');
      m.route = pr;
      m.t = 3 + i * 0.6;
    }
    // patrulha da capital: portão do Sol → torre do entroncamento → volta
    const cr = [new THREE.Vector3(56.7, 0, -846), new THREE.Vector3(64, 0, -830), new THREE.Vector3(56.5, 0, -818), new THREE.Vector3(48, 0, -832)];
    for (let i = 0; i < 3; i++) {
      const m = this.soldier(i === 2 ? 'archer' : 'swordsman', cr[0].clone().add(new THREE.Vector3(i * 1.6, 0, 0)), 'patrol');
      m.route = cr;
      m.t = 6 + i * 0.6;
    }
    // vigias ao pé das torres isoladas
    for (const p of P.placements)
      if (p.town === 'vigia') {
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
        this.soldier('archer', new THREE.Vector3(p.x + 3.4 * s, 0, p.z + 3.4 * c), 'tower', p.yaw);
      }
    // cavalaria ligeira: ronda entre o acampamento e o povoado mineiro
    const cav = g.kc?.recruit?.cavalry;
    if (cav) {
      const ride = [new THREE.Vector3(146, 0, -322), new THREE.Vector3(150, 0, -395), new THREE.Vector3(150, 0, -436), new THREE.Vector3(150, 0, -395)];
      for (let i = 0; i < 2; i++) {
        const r = cav.spawn('lightCav', ride[0].clone().add(new THREE.Vector3(i * 3, 0, 0)), ride[0], this.name(), { faction: 'wind', color: this.color });
        if (r) {
          this.riders.push(r);
          const m: SoldierMind = { s: r as unknown as Soldier, duty: 'patrol', post: ride[0].clone(), face: 0, t: 10 + i * 1.2, wp: 0, dir: 1, route: ride };
          (m as SoldierMind & { mounted: boolean }).mounted = true;
          this.soldiers.push(m);
        }
      }
    }
  }

  // ---------------------------------------------------------------- comportamento dos soldados
  private walk(m: SoldierMind, p: THREE.Vector3, then?: () => void) {
    const s = m.s;
    if ((m as SoldierMind & { mounted?: boolean }).mounted) {
      this.g.kc.recruit.cavalry.moveRider(s, p, then, 2.2);
      return true;
    }
    return s.moveTo(p.x, p.z, then, { clip: 'swWalk', speed: s.walkSpeed });
  }

  /** ronda da muralha: transferências encadeadas pela passarela (o A* não sobe nos muros) */
  private wallStep(m: SoldierMind) {
    const s = m.s, route = m.route!;
    const stair = (m as SoldierMind & { stair: { base: { x: number; z: number }; top: { x: number; z: number }; y: number } }).stair;
    const go = (to: THREE.Vector3, then: () => void, clip = 'swWalk', arc = 0) => {
      const from = s.pos.clone();
      const d = Math.hypot(to.x - from.x, to.z - from.z);
      s.transfer = { from: () => from, to: () => to, t: 0, dur: Math.max(0.3, d / 1.05), arc, clip, onDone: then };
    };
    if (s.pos.y < C.h + 2) {
      // no chão: vai até o pé da escada e sobe degrau por degrau (pisada de 0,27 m, espelho de 0,18 m)
      const steps = stairSteps(stair.base, stair.top);
      const chain = (i: number) => {
        if (i < steps.length) return go(steps[i], () => chain(i + 1), i === 0 ? 'swWalk' : 'swWalk', 0.04);
        // topo: entra no eixo da passarela e segue pelo trecho em que caiu
        const top = steps[steps.length - 1];
        const ax = this.axisPoint(top, route);
        go(ax.p, () => {
          // vai primeiro à ponta do trecho mais próxima (sempre ao longo do muro)
          const a = route[ax.i], b = route[ax.i + 1];
          const first = ax.p.distanceTo(a) < ax.p.distanceTo(b) ? ax.i : ax.i + 1;
          m.dir = first === ax.i ? 1 : -1;
          go(route[first], () => {
            m.wp = first;
            m.t = 0.5;
            m.busy = false;
          });
        });
      };
      const foot = steps[0];
      m.busy = true;
      if (Math.hypot(s.pos.x - foot.x, s.pos.z - foot.z) > 0.6) {
        if (!s.moveTo(foot.x, foot.z, () => chain(1), { clip: 'swWalk', speed: s.walkSpeed })) chain(0);
      } else chain(1);
      return;
    }
    // na passarela: próximo ponto da ronda (vai e volta)
    let nx = m.wp + m.dir;
    if (nx < 0 || nx >= route.length) {
      m.dir = (m.dir === 1 ? -1 : 1) as 1 | -1;
      nx = m.wp + m.dir;
    }
    const target = route[nx];
    m.busy = true;
    go(target, () => {
      m.wp = nx;
      m.busy = false;
      // pausa em alguns pontos: olha para fora da muralha
      m.t = this.rng.next() < 0.5 ? this.rng.range(3, 8) : 0.2;
      if (m.t > 1) s.faceTo(this.outward(target));
    });
  }

  /** ponto do eixo da passarela mais próximo de `p` e o trecho da ronda (i → i+1) em que está */
  private axisPoint(p: THREE.Vector3, route: THREE.Vector3[]) {
    let best = route[0].clone(), bd = 1e9, bi = 0;
    for (let i = 0; i + 1 < route.length; i++) {
      const a = route[i], b = route[i + 1];
      const ab = b.clone().sub(a);
      const L2 = ab.lengthSq();
      if (L2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / L2));
      const q = a.clone().addScaledVector(ab, t);
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) {
        bd = d;
        best = q;
        bi = i;
      }
    }
    return { p: best, i: bi };
  }

  /** rumo para fora da capital a partir de um ponto da muralha */
  private outward(p: THREE.Vector3) {
    const dx = p.x - C.cx, dz = p.z - C.cz;
    const ex = Math.abs(dx) / ((C.x1 - C.x0) / 2), ez = Math.abs(dz) / ((C.z1 - C.z0) / 2);
    return ex > ez ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : dz > 0 ? 0 : Math.PI;
  }

  private updateSoldier(m: SoldierMind, dt: number) {
    const s = m.s;
    if (s.dead || s.transfer) return;
    if (m.busy && m.duty === 'wall') return;
    if (s.target) return; // em combate: a IA de combate decide
    m.t -= dt;
    if (m.t > 0) return;
    switch (m.duty) {
      case 'wall':
        this.wallStep(m);
        return;
      case 'gate':
      case 'tower': {
        if (s.pos.distanceTo(m.post.setY(s.pos.y)) > 1.5) this.walk(m, m.post, () => s.faceTo(m.face));
        else s.faceTo(m.face + this.rng.range(-0.5, 0.5));
        m.t = this.rng.range(6, 14);
        return;
      }
      case 'train': {
        if (s.pos.distanceTo(m.post.setY(s.pos.y)) > 1.2) {
          this.walk(m, m.post, () => s.faceTo(m.face));
          m.t = 4;
          return;
        }
        s.faceTo(m.face);
        const r = this.rng.next();
        s.playAction(r < 0.4 ? 'swAttackH' : r < 0.8 ? 'swAttackV' : 'swBlock', () => (s.action = null), 0.25);
        m.t = this.rng.range(1.6, 3.2);
        return;
      }
      case 'camp': {
        if (s.pos.distanceTo(m.post.setY(s.pos.y)) > 1.5) this.walk(m, m.post, () => s.faceTo(m.face));
        else if (this.rng.next() < 0.5 && s.action !== 'swKneelIdle') s.faceTo(m.face, () => s.playAction('swKneelIdle', undefined, 0.6));
        m.t = this.rng.range(20, 50);
        return;
      }
      case 'patrol': {
        const route = m.route!;
        if (s.moving) {
          m.t = 1;
          return;
        }
        m.wp = (m.wp + 1) % route.length;
        const p = route[m.wp];
        if (s.action === 'swKneelIdle') s.action = null;
        this.walk(m, p, () => (m.t = this.rng.range(2, 6)));
        m.t = 30;
        return;
      }
    }
  }

  private mineT = 0;
  /** depósito da mina cheio: os mineiros descansam no abrigo até a carga ser levada */
  private regulateMines() {
    for (const w of this.miners) {
      if (w.dead || w.fleeing) continue;
      const ctx = this.contexts.find((c) => c === (w as unknown as { ctx: WorkContext }).ctx)!;
      const st = ctx.castle as WindStore;
      const kind = st.goods[0];
      const full = st.stock[kind] >= MINE_CAP;
      if (full && w.job && (w.state === 'RETORNAR' || w.state === 'BUSCAR' || w.state === 'CAMINHAR')) w.goHome();
      else if (!w.job && w.state === 'IDLE' && st.stock[kind] < MINE_CAP * 0.5) w.assign(kind as 'gold' | 'iron' | 'clay');
    }
  }

  update(dt: number) {
    if ((this.mineT -= dt) <= 0) {
      this.mineT = 4;
      this.regulateMines();
    }
    for (const m of this.soldiers) {
      // guarda da muralha não fica com ação de ajoelhar etc.
      this.updateSoldier(m, dt);
    }
    // LOD dos cavalos do Vento (fora da lista do reino)
    const cam = this.g.camera.position;
    for (const r of this.riders) (r as unknown as { horse: { setLod(d: number): void; root: THREE.Object3D } }).horse.setLod(cam.distanceTo((r as unknown as { horse: { root: THREE.Object3D } }).horse.root.position));
    for (const c of this.contexts) c.update(dt);
    this.oasis?.update(dt);
  }

  /** resumo para testes (`__game.wind.people.report()`) */
  report() {
    const st: Record<string, Record<string, number>> = {};
    for (const [k, s] of this.stores) st[k] = Object.fromEntries(s.goods.map((g) => [g, Math.round(s.stock[g])]));
    const total = Object.fromEntries(WIND_GOODS.map((g) => [g, Math.round([...this.stores.values()].reduce((a, s) => a + s.stock[g], 0) + this.econ.inTransit[g])]));
    return {
      stores: st,
      inTransit: { ...this.econ.inTransit },
      total,
      consumed: { ...this.econ.consumed },
      coins: this.econ.coins,
      haulers: this.haulers.map((h) => ({ name: h.w.name, label: h.role.label, trips: h.role.trips, stalls: h.role.stalls, pos: [Math.round(h.w.pos.x), Math.round(h.w.pos.z)] })),
      miners: this.miners.map((w) => ({ name: w.name, state: w.stateLabel, pos: [Math.round(w.pos.x), Math.round(w.pos.z)] })),
      soldiers: this.soldiers.length,
      riders: this.riders.length,
      fields: this.fields.map((f) => ({ crop: f.crop.id, x: Math.round(f.cx), z: Math.round(f.cz) })),
      population: this.workers.length + this.soldiers.length,
    };
  }

  /** estado salvo (estoques; a população é recriada) */
  serialize() {
    const st: Record<string, Record<string, number>> = {};
    for (const [k, s] of this.stores) st[k] = Object.fromEntries(s.goods.map((g) => [g, s.stock[g]]));
    // carga em trânsito: gravada no destino (a viagem é refeita do zero ao carregar, sem duplicar)
    for (const h of this.haulers) {
      const c = (h.role as unknown as { carrying: { g: WindGood; n: number; to: WindStore } | null }).carrying;
      if (!c) continue;
      const key = [...this.stores].find(([, s]) => s === c.to)?.[0];
      if (key) st[key][c.g] = (st[key][c.g] ?? 0) + c.n;
    }
    return { stores: st, coins: this.econ.coins, consumed: { ...this.econ.consumed }, exported: { ...this.econ.exported } };
  }
  load(d: ReturnType<WindPeople['serialize']>) {
    for (const [k, v] of Object.entries(d.stores ?? {})) {
      const s = this.stores.get(k);
      if (!s) continue;
      for (const g of s.goods) {
        s.removeStock(g, s.stock[g]);
        s.addStock(g, v[g] ?? 0);
      }
    }
    this.econ.coins = d.coins ?? this.econ.coins;
    Object.assign(this.econ.consumed, d.consumed ?? {});
    Object.assign(this.econ.exported, d.exported ?? {});
  }
}


/**
 * Degraus da escada interna da muralha (medidos na malha `muralha_escada`: primeira pisada a 0,18 m
 * em z −9,9, espelho 0,18 m, piso 0,27 m, até a passarela a 5,69 m): pontos no meio de cada pisada,
 * do pé da escada (chão) ao topo.
 */
function stairSteps(base: { x: number; z: number }, top: { x: number; z: number }) {
  const L = Math.hypot(top.x - base.x, top.z - base.z); // 8,704 m (z −9,904 → −1,2)
  const dx = (top.x - base.x) / L, dz = (top.z - base.z) / L;
  const at = (s: number, y: number) => new THREE.Vector3(base.x + dx * s, C.h + y, base.z + dz * s);
  const out = [at(-0.6, 0)];
  for (let k = 0; ; k++) {
    const s = 0.135 + k * 0.27;
    const y = Math.min(WALK_Y, 0.18 * (k + 1));
    if (s > L - 0.2) break;
    out.push(at(s, y));
  }
  out.push(at(L, WALK_Y));
  return out;
}
