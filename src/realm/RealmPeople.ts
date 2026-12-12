import * as THREE from 'three';
import type { Game } from '../core/Game';
import { REALM } from '../world/FalconRealm';
import type { RealmBox } from './RealmVolumes';
import type { Worker } from '../units/Worker';
import type { Soldier, SoldierKind } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { CharacterVariant } from '../units/CharacterAssets';
import { registerTool } from '../units/Equipment';
import type { WindKit } from '../wind/WindKit';
import { ShipAI } from '../naval/NavalAI';
import { FALCON_LOOK, SHIP_SPECS, type ShipClass } from '../naval/ShipTypes';
import type { Ship } from '../naval/Ship';
import { playerShipAI } from '../campaign/FalconSea';
import { BALANCE } from '../config/balance';
import { RNG } from '../utils/random';

/**
 * Povo e guarnição do Reino do Falcão (mapa da região). Tudo é do falcão (facção de jogo `invaders`,
 * uniformes bordô, escudo do falcão) e fica na ilha:
 *
 *  - Guerreiros: guarda do portão e da esplanada da cidadela, guarda de honra do palácio, treino no
 *    pátio, sentinelas nas pontes, no campanário, na alfândega, nos armazéns, no estaleiro, no atalho
 *    de pedras e no farol; patrulhas pelas estradas e em volta da praça. Ficam em paz enquanto a
 *    expedição está a bordo — **só ficam agressivos quando o reino desembarca na ilha** (`alert`), e
 *    mesmo então lutam perto dos seus postos (`leash`) e voltam a eles.
 *  - Trabalhadores: estivadores do cais ↔ armazéns, carpinteiros da nau em obras (martelo, tábuas
 *    dos galpões), moradores da cidade (casa, mercado, praça, cais dos canais), pescadores da aldeia
 *    das palafitas e criados da cidadela. Fogem das tropas do reino (refúgio: o portão da cidadela)
 *    e retomam a rotina depois.
 *  - Marinha do falcão: navios de guerra fundeados na baía, na enseada dos estaleiros e ao largo da
 *    cidadela. **Resistem sempre**: atacam os navios do reino que entram no seu raio (`SHIP_AGGRO`),
 *    sem persegui-los além da área do posto (`SHIP_LEASH`).
 *
 * Nada disso entra na economia nem na seleção do jogador; o salvamento guarda o alarme, os mortos e
 * o estado dos navios.
 */

const SHIP_AGGRO = 150;
const SHIP_LEASH = 250;
/** navios do reino parados atacam sozinhos até esta distância */
const KINGDOM_ENGAGE = 170;

const NAMES = ['Afonso', 'Beatriz', 'Duarte', 'Inês', 'Gonçalo', 'Leonor', 'Nuno', 'Mafalda', 'Vasco', 'Teresa', 'Álvaro', 'Brites', 'Fernão', 'Catarina', 'Pêro', 'Isabel', 'Rui', 'Filipa', 'Martim', 'Constança', 'Lopo', 'Guiomar', 'Estêvão', 'Violante', 'Diogo', 'Urraca', 'Gil', 'Branca', 'Tristão', 'Joana', 'Bartolomeu', 'Aldonça', 'Garcia', 'Sancha', 'Henrique', 'Mécia'];

type Duty = 'post' | 'patrol' | 'train';
interface Mind {
  s: Soldier;
  duty: Duty;
  post: THREE.Vector3;
  face: number;
  t: number;
  route?: THREE.Vector3[];
  wp: number;
  dir: 1 | -1;
  leash: number;
}

type SpotKind = 'home' | 'market' | 'plaza' | 'quay' | 'work';
interface Spot {
  p: THREE.Vector3;
  face: number;
  kind: SpotKind;
}

type Flags = { noRaze?: boolean; settled?: boolean; quest?: boolean };

// ------------------------------------------------------------------ papéis dos trabalhadores
/** base: rotina parada enquanto foge; retoma sozinha depois */
abstract class Routine {
  label = 'Morador do falcão';
  protected busy = false;
  protected wait: number;
  constructor(
    protected w: Worker,
    protected rng: RNG,
  ) {
    this.wait = rng.range(0.5, 8);
  }
  protected abstract next(): void;
  protected go(p: THREE.Vector3, then: () => void, clip = 'walk') {
    this.busy = true;
    const ok = this.w.moveTo(p.x, p.z, then, { clip, speed: BALANCE.walkSpeed * this.rng.range(0.82, 1.04) });
    if (!ok) {
      this.busy = false;
      this.wait = this.rng.range(3, 6);
    }
  }
  protected done(wait: number) {
    this.w.action = null;
    this.busy = false;
    this.wait = wait;
  }
  update(dt: number) {
    const w = this.w;
    if (w.dead) return;
    if (w.fleeing) {
      this.busy = false;
      this.wait = this.rng.range(1, 4);
      return;
    }
    if (this.busy) return;
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }
  onEvent() {}
  dispose() {}
}

/** morador: casa, mercado (sai com o cesto), praça, cais dos canais */
class Citizen extends Routine {
  private basket = false;
  constructor(
    w: Worker,
    rng: RNG,
    private spots: Spot[],
    label = 'Morador do falcão',
  ) {
    super(w, rng);
    this.label = label;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
  }
  protected next() {
    const w = this.w;
    const pool = this.basket ? this.spots.filter((s) => s.kind === 'home') : this.spots;
    const s = (pool.length ? pool : this.spots)[Math.floor(this.rng.next() * (pool.length || this.spots.length))];
    const a = this.rng.next() * Math.PI * 2, rr = s.kind === 'plaza' ? this.rng.range(0.5, 4) : this.rng.range(0, 0.8);
    let x = Math.round(s.p.x + Math.cos(a) * rr), z = Math.round(s.p.z + Math.sin(a) * rr);
    if (!(w as unknown as { nav: import('../game/NavGrid').NavGrid }).nav.isFree(x, z)) {
      x = s.p.x;
      z = s.p.z;
    }
    this.go(
      new THREE.Vector3(x, 0, z),
      () =>
        w.faceTo(s.face + this.rng.range(-0.4, 0.4), () => {
          if (s.kind === 'market' && !this.basket) {
            w.playAction('pickup', () => {
              this.basket = true;
              w.avatar.equip('carry', 'basket', 'basket');
              this.done(this.rng.range(1, 3));
            });
          } else if (s.kind === 'home' && this.basket) {
            w.playAction('deposit', () => {
              this.basket = false;
              w.avatar.equip('carry', null, 'basket');
              this.done(this.rng.range(8, 20));
            });
          } else if (s.kind === 'quay' || s.kind === 'work') {
            w.playAction(this.rng.next() < 0.5 ? 'tend' : 'gather', () => this.done(this.rng.range(2, 6)), 0.3);
          } else this.done(this.rng.range(5, 16));
        }),
      this.basket ? 'carryBasket' : 'walk',
    );
  }
}

/** estivador / carregador: pega a carga num ponto, leva ao outro e larga (vai e volta) */
class Porter extends Routine {
  private loaded = false;
  constructor(
    w: Worker,
    rng: RNG,
    private from: Spot[],
    private to: Spot[],
    private logs: boolean,
    label: string,
  ) {
    super(w, rng);
    this.label = label;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
  }
  private pick(l: Spot[]) {
    return l[Math.floor(this.rng.next() * l.length)];
  }
  protected next() {
    const w = this.w;
    const s = this.pick(this.loaded ? this.to : this.from);
    const clip = this.loaded ? (this.logs ? 'carryLog' : 'carryBasket') : 'walk';
    this.go(
      s.p,
      () =>
        w.faceTo(s.face, () => {
          if (!this.loaded)
            w.playAction('pickup', () => {
              this.loaded = true;
              w.avatar.equip('carry', this.logs ? 'logs' : 'basket', 'basket');
              this.done(0.3);
            });
          else
            w.playAction(this.logs ? 'depositLog' : 'deposit', () => {
              this.loaded = false;
              w.avatar.equip('carry', null, 'basket');
              this.done(this.rng.range(1, 4));
            });
        }),
      clip,
    );
  }
  update(dt: number) {
    if (this.w.fleeing && this.loaded) {
      // quem foge larga a carga
      this.loaded = false;
      this.w.avatar.equip('carry', null, 'basket');
    }
    super.update(dt);
  }
}

/** carpinteiro da nau em obras: vai a um posto junto ao casco e martela; às vezes muda de posto */
class Carpenter extends Routine {
  label = 'Carpinteiro naval';
  constructor(
    w: Worker,
    rng: RNG,
    private posts: Spot[],
  ) {
    super(w, rng);
    w.avatar.equip('main', 'hammer', 'rightFist');
    w.avatar.equip('carry', null, 'basket');
  }
  protected next() {
    const w = this.w;
    const s = this.posts[Math.floor(this.rng.next() * this.posts.length)];
    this.go(s.p, () =>
      w.faceTo(s.face, () => {
        w.playAction(this.rng.next() < 0.5 ? 'hammer' : 'hammerLow', undefined, 0.3);
        // martela um tempo (o clipe repete) e depois descansa/muda de posto
        this.busy = false;
        this.wait = this.rng.range(10, 24);
      }),
    );
  }
  update(dt: number) {
    if (!this.busy && this.wait < 0.05 && this.w.action?.startsWith('hammer')) this.w.action = null;
    super.update(dt);
  }
}

// ------------------------------------------------------------------ população
export class RealmPeople {
  readonly soldiers: Mind[] = [];
  readonly workers: Worker[] = [];
  /** todos os do falcão em terra, na ordem de criação (o salvamento grava os índices dos mortos) */
  private roster: Unit[] = [];
  readonly ships: { s: Ship; post: THREE.Vector2; heading: number; name: string; cls: ShipClass }[] = [];
  alert = false;
  private rng = new RNG(31337);
  private names = 0;
  private alertT = 0;
  private shipT = 0;
  /** postos alcançáveis no topo da cidadela (calculado na montagem) */
  topOk = false;

  constructor(
    private g: Game,
    private boxes: RealmBox[],
    private slip: { x: number; z: number; h: number },
  ) {}

  /** personagens do falcão (infantaria e marinheiras) e o escudo do kit `cc` */
  static async load(g: Game, kit: WindKit) {
    const chars = g.characters as unknown as { has?(v: CharacterVariant): boolean };
    const want = (['cc_infantaria', 'cc_marinheira'] as CharacterVariant[]).filter((v) => !chars.has?.(v));
    if (want.length) await g.characters.load(want, g.q.anisotropy);
    registerTool('falconShield', () => {
      const o = kit.mesh('escudo', 1);
      const grip = kit.get('escudo').sockets.get('SOCKET_EMPUNHADURA');
      o.position.set(0, -0.05, -(grip?.p.z ?? -0.08) - 0.07);
      const wrap = new THREE.Group();
      wrap.add(o);
      return wrap;
    });
  }

  private name() {
    return NAMES[this.names++ % NAMES.length];
  }
  private free(x: number, z: number, r = 6) {
    const f = this.g.nav.nearestFree(x, z, r);
    return f ? new THREE.Vector3(f.x, 0, f.y) : null;
  }
  /** caminho a pé entre dois pontos (postos inalcançáveis são descartados) */
  private reach(a: THREE.Vector3, b: THREE.Vector3) {
    if (a.distanceTo(b) < 2) return true;
    return !!this.g.nav.findPath(a.x, a.z, b.x, b.z);
  }

  populate() {
    const t0 = performance.now();
    this.garrison();
    this.labour();
    this.navy();
    this.g.combat.refuges['invaders'] = new THREE.Vector3(REALM.citadel.gate.x, 0, REALM.citadel.gate.z - 2);
    console.info(`[reino do falcão] povo: ${this.soldiers.length} guerreiros, ${this.workers.length} trabalhadores, ${this.ships.length} navios (${Math.round(performance.now() - t0)} ms)`);
  }

  // ---------------------------------------------------------------- guerreiros
  private soldier(kind: SoldierKind, x: number, z: number, duty: Duty, face = 0, leash = 30): Mind | null {
    const g = this.g;
    const p = this.free(x, z);
    if (!p) return null;
    const v: CharacterVariant = kind === 'archer' ? 'cc_marinheira' : 'cc_infantaria';
    const nm = kind === 'archer' ? 'Besteira do falcão' : kind === 'spearman' ? 'Lanceiro do falcão' : 'Guarda do falcão';
    const s = g.units.spawnSoldier(kind, p.x, p.z, `${nm} ${this.name()}`, 'invaders', v);
    s.combat = g.combat;
    s.ai = this.alert;
    s.walkSpeed = 1.2;
    s.yaw = face;
    if (kind === 'swordsman') s.avatar.equip('shield', 'falconShield', 'leftArm');
    const f = s as unknown as Flags;
    f.noRaze = true;
    f.settled = true;
    f.quest = true;
    const m: Mind = { s, duty, post: p, face, t: this.rng.range(0.5, 6), wp: 0, dir: 1, leash };
    this.soldiers.push(m);
    this.roster.push(s);
    return m;
  }
  /** rota de patrulha: pontos livres e ligados a pé (trechos sem caminho são cortados) */
  private route(pts: readonly (readonly [number, number])[]) {
    const out: THREE.Vector3[] = [];
    for (const [x, z] of pts) {
      const p = this.free(x, z, 8);
      if (!p) continue;
      if (out.length && !this.reach(out[out.length - 1], p)) continue;
      out.push(p);
    }
    return out;
  }
  private patrol(kinds: SoldierKind[], pts: readonly (readonly [number, number])[], leash = 45) {
    const r = this.route(pts);
    if (r.length < 2) return;
    kinds.forEach((k, i) => {
      const m = this.soldier(k, r[0].x + (i % 2) * 1.4, r[0].z + Math.floor(i / 2) * 1.4, 'patrol', 0, leash);
      if (!m) return;
      m.route = r;
      m.t = 2 + i * 0.7;
    });
  }
  /** par de sentinelas (lado a lado, de frente para `face`) */
  private pair(kind: SoldierKind, x: number, z: number, face: number, gap = 3) {
    const c = Math.cos(face), s = Math.sin(face);
    for (const side of [-1, 1]) this.soldier(kind, x + c * side * gap * 0.5, z - s * side * gap * 0.5, 'post', face);
  }
  private boxesOf(kind: RealmBox['kind']) {
    return this.boxes.filter((b) => b.kind === kind);
  }
  /** ponto diante de um volume (lado +Z local, ou o lado livre mais próximo de `toward`) */
  private front(b: RealmBox, out = 2, toward?: THREE.Vector3): Spot | null {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    let best: Spot | null = null, bd = 1e9;
    const sides: [number, number, number][] = [
      [0, b.d / 2 + out, 0],
      [b.w / 2 + out, 0, Math.PI / 2],
      [0, -b.d / 2 - out, Math.PI],
      [-b.w / 2 - out, 0, -Math.PI / 2],
    ];
    for (const [lx, lz, a] of sides) {
      const x = b.x + lx * c + lz * s, z = b.z - lx * s + lz * c;
      const p = this.free(x, z, 3);
      if (!p) continue;
      const d = toward ? p.distanceTo(toward) : 0;
      if (d < bd) {
        bd = d;
        best = { p, face: b.yaw + a + Math.PI, kind: 'home' };
      }
      if (!toward) break;
    }
    return best;
  }

  private garrison() {
    const R = REALM, G = R.citadel.gate, C = R.citadel, Q = R.quay;
    const gate = this.free(G.x, G.z - 2, 10) ?? new THREE.Vector3(G.x, 0, G.z);
    // --- cidadela: portão, esplanada, torres do portão
    // de frente para a ponte (o sul, +Z, é o rumo 0)
    this.pair('spearman', G.x, G.z - 3, 0, 4.4);
    this.pair('swordsman', G.x, G.z + 4, 0, 8);
    for (const dx of [-8, 8]) this.soldier('archer', G.x + dx, G.z - 1, 'post', 0, 25);
    for (const dx of [-12, 12]) this.soldier('archer', G.x + dx, G.z + 3, 'post', 0, 25);
    // topo da cidadela (se houver subida a pé): guarda de honra, menagem, pátio de treino, ronda
    const top = this.free(C.x - 6, C.z + 18, 10);
    this.topOk = !!top && this.reach(gate, top);
    if (this.topOk && top) {
      this.pair('spearman', C.x - 6, C.z + 14, 0, 5);
      this.pair('swordsman', C.x + 18, C.z + 22, 0, 3);
      for (let i = 0; i < 6; i++) {
        const x = C.x - 22 + (i >> 1) * 4.5, z = C.z + 24 + (i & 1 ? 1.3 : -1.3);
        this.soldier('swordsman', x, z, 'train', i & 1 ? Math.PI : 0, 20);
      }
      this.patrol(['spearman', 'archer', 'spearman'], [
        [C.x - 24, C.z + 26],
        [C.x - 30, C.z - 4],
        [C.x - 6, C.z - 30],
        [C.x + 26, C.z - 10],
        [C.x + 28, C.z + 22],
      ], 35);
    } else {
      // sem subida: treino na esplanada do portão
      for (let i = 0; i < 4; i++) this.soldier('swordsman', G.x - 6 + (i >> 1) * 4.5, G.z + 8 + (i & 1 ? 1.3 : -1.3), 'train', i & 1 ? Math.PI : 0, 20);
    }
    // --- Ponte do Falcão: sentinelas nas duas cabeceiras
    this.pair('spearman', 0, -341, 0, 6);
    this.pair('swordsman', 0, -395, 0, 6);
    // --- praça do sino: guarda no campanário e ronda em volta da praça
    const S = R.square, B = S.bell;
    this.pair('spearman', B.x - 1, B.z + 6, 0.2, 3.2);
    this.soldier('archer', S.x - 16, S.z + 8, 'post', Math.PI * 0.75, 25);
    this.patrol(['swordsman', 'spearman', 'swordsman', 'archer'], [
      [S.x - 18, S.z + 14],
      [S.x + 20, S.z + 14],
      [S.x + 22, S.z - 12],
      [S.x - 20, S.z - 14],
      [S.x - 18, S.z + 14],
    ], 40);
    // --- pontes de pedra da cidade: uma sentinela em cada cabeceira
    for (const b of R.bridges) {
      if (b.kind !== 'pedra' || b.id === 'foz') continue;
      const yaw = Math.atan2(b.b[0] - b.a[0], b.b[1] - b.a[1]);
      const ux = Math.sin(yaw), uz = Math.cos(yaw);
      this.soldier(b.id.length % 2 ? 'spearman' : 'swordsman', b.a[0] - ux * 3.5 + uz * 2.4, b.a[1] - uz * 3.5 - ux * 2.4, 'post', yaw, 28);
      this.soldier('spearman', b.b[0] + ux * 3.5 - uz * 2.4, b.b[1] + uz * 3.5 + ux * 2.4, 'post', yaw + Math.PI, 28);
    }
    // --- porto externo: alfândega, armazéns, ronda do cais, besteiras
    for (const a of this.boxesOf('alfandega')) {
      const f = this.front(a, 2.2, new THREE.Vector3(a.x, 0, Q.z));
      if (f) this.pair('spearman', f.p.x, f.p.z, f.face + Math.PI, 3.4);
      this.soldier('archer', a.x - a.w / 2 - 3, a.z + 4, 'post', 0, 30);
      this.soldier('archer', a.x + a.w / 2 + 3, a.z + 4, 'post', 0, 30);
    }
    for (const a of this.boxesOf('armazem').slice(0, 2)) {
      const f = this.front(a, 2.2, new THREE.Vector3(a.x, 0, Q.z));
      if (f) this.soldier('swordsman', f.p.x + 3, f.p.z, 'post', f.face + Math.PI, 30);
    }
    this.patrol(['spearman', 'swordsman', 'spearman'], [
      [-58, 1],
      [-20, -2],
      [20, -2],
      [58, 1],
    ], 40);
    // --- estradas da cidade: patrulhas
    this.patrol(['swordsman', 'spearman', 'spearman', 'archer'], R.roads.find((r) => r.id === 'porto-centro')!.pts, 45);
    this.patrol(['spearman', 'swordsman', 'archer'], R.roads.find((r) => r.id === 'porto-leste')!.pts, 45);
    this.patrol(['swordsman', 'spearman', 'swordsman'], R.roads.find((r) => r.id === 'centro-praca')!.pts, 45);
    // --- estaleiros: guarda do portão de serviço e ronda pela estrada
    const Y = R.cove;
    this.pair('spearman', Y.x - 4, Y.z - Y.r - 34, 0, 4);
    this.soldier('archer', Y.x + 20, Y.z - Y.r - 34, 'post', 0, 30);
    this.patrol(['swordsman', 'spearman', 'archer'], R.roads.find((r) => r.id === 'estaleiro')!.pts, 50);
    // --- aldeia das palafitas: atalho de pedras e passarela
    const K = R.causeway;
    this.pair('spearman', K.b[0] + 5, K.b[1], Math.PI / 2 + Math.PI, 3);
    this.pair('swordsman', -136, 14, -Math.PI / 2, 3);
    this.patrol(['spearman', 'archer'], R.roads.find((r) => r.id === 'aldeia-centro')!.pts, 45);
    // --- farol: besteiras de vigia (se houver caminho)
    const L = R.lighthouse;
    const lp = this.free(L.x - 6, L.z - 6, 10);
    if (lp && this.reach(this.free(0, -10) ?? lp, lp)) {
      this.soldier('archer', lp.x, lp.z, 'post', 0, 25);
      this.soldier('archer', lp.x + 2.5, lp.z - 1, 'post', 0.6, 25);
    }
    // --- cais ao pé da rocha
    const F = R.footQuay;
    this.pair('spearman', F.x, F.z - 1, 0, 6);
  }

  // ---------------------------------------------------------------- trabalhadores
  private worker(at: THREE.Vector3, female?: boolean): Worker | null {
    const g = this.g;
    const i = this.workers.length;
    const v: CharacterVariant = female === undefined ? (['worker_m_a', 'worker_m_b', 'worker_f_a', 'worker_m_a', 'worker_f_b', 'worker_m_b'] as CharacterVariant[])[i % 6] : female ? (i % 2 ? 'worker_f_a' : 'worker_f_b') : i % 2 ? 'worker_m_a' : 'worker_m_b';
    const a = this.rng.next() * Math.PI * 2;
    const p = this.free(at.x + Math.cos(a) * 1.5, at.z + Math.sin(a) * 1.5, 6);
    if (!p) return null;
    const w = g.units.spawnWorkerIn(v, p.x, p.z, this.name(), g.work, 'invaders');
    w.staff = true;
    (w as unknown as Flags).quest = true;
    w.home = () => at;
    this.workers.push(w);
    this.roster.push(w);
    return w;
  }

  private labour() {
    const R = REALM, Q = R.quay;
    const spot = (x: number, z: number, face: number, kind: SpotKind): Spot | null => {
      const p = this.free(x, z, 4);
      return p ? { p, face, kind } : null;
    };
    const ok = (s: Spot | null): s is Spot => !!s;
    const homes = (filter: (b: RealmBox) => boolean) =>
      this.boxes.filter((b) => (b.kind === 'casa' || b.kind === 'sobrado' || b.kind === 'palafita') && filter(b)).map((b) => this.front(b, 1.6)).filter(ok);

    // --- porto externo: estivadores entre a borda do cais e as portas dos armazéns/alfândega
    const quayEdge: Spot[] = [];
    for (let x = -56; x <= 56; x += 8) {
      if (Math.abs(x + 30) < 10) continue; // praça de desembarque livre
      const s = spot(x, Q.z - 2.5, 0, 'quay');
      if (s) quayEdge.push(s);
    }
    const stores: Spot[] = [...this.boxesOf('armazem'), ...this.boxesOf('alfandega')].map((b) => this.front(b, 1.6, new THREE.Vector3(b.x, 0, Q.z))).filter(ok);
    if (quayEdge.length && stores.length)
      for (let i = 0; i < 10; i++) {
        const w = this.worker(quayEdge[i % quayEdge.length].p, i % 4 === 3);
        if (w) w.setRole(new Porter(w, new RNG(500 + i), quayEdge, stores, false, 'Estivador do falcão'));
      }

    // --- estaleiros: carpinteiros em volta da nau em obras e carregadores de tábuas dos galpões
    const sl = this.slip;
    const posts: Spot[] = [];
    if (sl.x || sl.z) {
      const fx = Math.sin(sl.h), fz = Math.cos(sl.h), rx = fz, rz = -fx;
      const sp = SHIP_SPECS.nau;
      for (const along of [-0.3, -0.1, 0.1, 0.3]) {
        for (const side of [-1, 1]) {
          const off = sp.beam / 2 + 1.6;
          const x = sl.x + fx * along * sp.length + rx * side * off, z = sl.z + fz * along * sp.length + rz * side * off;
          const s = spot(x, z, Math.atan2(-rx * side, -rz * side), 'work');
          if (s) posts.push(s);
        }
      }
      // proa (terra adentro)
      const s = spot(sl.x + fx * (sp.length * 0.55 + 1.5), sl.z + fz * (sp.length * 0.55 + 1.5), sl.h + Math.PI, 'work');
      if (s) posts.push(s);
    }
    const sheds: Spot[] = this.boxesOf('galpao').map((b) => this.front(b, 1.6, new THREE.Vector3(sl.x, 0, sl.z))).filter(ok);
    if (posts.length) {
      for (let i = 0; i < 8; i++) {
        const w = this.worker(posts[i % posts.length].p, false);
        if (w) w.setRole(new Carpenter(w, new RNG(600 + i), posts));
      }
      if (sheds.length)
        for (let i = 0; i < 5; i++) {
          const w = this.worker(sheds[i % sheds.length].p, false);
          if (w) w.setRole(new Porter(w, new RNG(650 + i), sheds, posts, true, 'Carregador de tábuas'));
        }
    }

    // --- cidade dos canais: moradores do bairro (casa, mercado, praça, cais dos canais)
    const city = (b: RealmBox) => Math.hypot(b.x - R.city.x, b.z - R.city.z) < 150 && Math.hypot(b.x - R.village.x, b.z - R.village.z) > 70;
    const cityHomes = homes(city);
    const plazas: Spot[] = [
      spot(R.square.x - 8, R.square.z + 10, 0, 'plaza'),
      spot(R.square.x + 10, R.square.z + 12, Math.PI, 'plaza'),
      spot(R.basin.x - R.basin.r - 4, R.basin.z, Math.PI / 2, 'quay'),
      spot(R.basin.x + R.basin.r + 4, R.basin.z, -Math.PI / 2, 'quay'),
      spot(R.landing.x + 12, R.landing.z - 6, 0, 'plaza'),
    ].filter(ok);
    // mercado: cais do Canal do Mercado e dos Curtidores (bancas junto à água)
    const markets: Spot[] = [];
    for (const id of ['mercado', 'curtidores', 'norte']) {
      const c = R.canals.find((k) => k.id === id)!;
      for (let i = 0; i < c.pts.length; i++) {
        const [x, z] = c.pts[i];
        const nx = c.pts[Math.min(i + 1, c.pts.length - 1)], px = c.pts[Math.max(i - 1, 0)];
        const yaw = Math.atan2(nx[0] - px[0], nx[1] - px[1]);
        const ox = Math.cos(yaw), oz = -Math.sin(yaw);
        const s = spot(x + ox * (c.w / 2 + 2.2), z + oz * (c.w / 2 + 2.2), yaw - Math.PI / 2, 'market');
        if (s) markets.push(s);
      }
    }
    const cityAll = [...cityHomes, ...plazas, ...markets];
    const nCity = Math.min(30, cityHomes.length);
    for (let i = 0; i < nCity; i++) {
      const home = cityHomes[Math.floor((i / nCity) * cityHomes.length)];
      // bairro: lugares a até ~90 m de casa (caminhadas curtas, A* barato)
      const near = cityAll.filter((s) => s.p.distanceTo(home.p) < 90);
      if (!near.some((s) => s.kind !== 'home')) near.push(...plazas.slice(0, 2));
      const mine = [home, ...near.filter((s) => s !== home && s.kind !== 'home'), ...near.filter((s) => s.kind === 'home').slice(0, 2)];
      const w = this.worker(home.p, i % 2 === 0);
      if (w) w.setRole(new Citizen(w, new RNG(700 + i), mine));
    }

    // --- aldeia das palafitas: pescadores (redes na margem, cestos), casas sobre estacas
    const V = R.village;
    const vHomes = homes((b) => Math.hypot(b.x - V.x, b.z - V.z) < V.r + 30);
    const shore: Spot[] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      // da água para dentro: primeiro ponto livre a partir da borda
      for (let r = V.r + 8; r > V.r - 20; r -= 2) {
        const x = V.x + Math.sin(a) * r, z = V.z + Math.cos(a) * r;
        if (this.g.nav.isFree(x, z)) {
          shore.push({ p: new THREE.Vector3(Math.round(x), 0, Math.round(z)), face: a, kind: 'quay' });
          break;
        }
      }
    }
    const vAll = [...vHomes, ...shore];
    if (vAll.length >= 2)
      for (let i = 0; i < 12; i++) {
        const base = vAll[i % vAll.length];
        const w = this.worker(base.p, i % 3 === 0);
        if (w) w.setRole(new Citizen(w, new RNG(800 + i), vAll, i % 3 === 0 ? 'Moradora das palafitas' : 'Pescador'));
      }

    // --- cidadela: criados entre o palácio, a menagem e o pátio
    if (this.topOk) {
      const C = R.citadel;
      const court: Spot[] = [...this.boxesOf('palacio'), ...this.boxesOf('torre').filter((b) => Math.hypot(b.x - C.x, b.z - C.z) < 30)]
        .map((b) => this.front(b, 1.6, new THREE.Vector3(C.x, 0, C.z + 30)))
        .filter(ok)
        .map((s) => ({ ...s, kind: 'work' as SpotKind }));
      const yard = spot(C.x - 14, C.z + 28, 0, 'plaza');
      if (yard) court.push(yard);
      if (court.length >= 2)
        for (let i = 0; i < 6; i++) {
          const w = this.worker(court[i % court.length].p, i % 2 === 1);
          if (w) w.setRole(new Citizen(w, new RNG(900 + i), court, 'Criado da cidadela'));
        }
    }
  }

  // ---------------------------------------------------------------- marinha do falcão
  private navy() {
    const R = REALM;
    const posts: [ShipClass, string, number, number, number][] = [
      ['caravel', 'Vigia da Baía', 64, 138, -Math.PI / 2],
      ['nau', 'Asa Rubra', -70, 150, Math.PI / 2],
      ['galleon', 'Garra do Falcão', R.cove.x - 6, R.cove.z + 6, Math.PI],
      ['caravel', 'Penas Negras', R.cove.x + 18, R.cove.z - 22, Math.PI * 0.8],
      ['nau', 'Sombra do Rochedo', 196, -372, -Math.PI / 2],
    ];
    for (const [cls, name, x, z, h] of posts) this.spawnShip(cls, name, x, z, h);
  }
  private spawnShip(cls: ShipClass, name: string, x: number, z: number, h: number, hp = 1) {
    const g = this.g;
    const ok = g.naval.nav.nearestOk(x, z, SHIP_SPECS[cls], 45);
    if (!ok) {
      console.warn(`[reino do falcão] sem fundeadouro para ${name}`);
      return;
    }
    const s = g.naval.spawn(cls, 'invaders', ok.x, ok.y, h, name, FALCON_LOOK);
    s.hp = s.spec.hp * hp;
    const ai = new ShipAI(s, g.naval);
    ai.retreatAt = 0.22;
    ai.home.set(ok.x, ok.y);
    ai.order = { kind: 'hold' };
    s.ai = ai;
    s.holdHeading = h;
    s.holdThrottle = 0;
    // besteiras no convés: atiram em quem chegar perto (os navios resistem sempre)
    s.root.updateMatrixWorld(true);
    const slots = s.model.slots.filter((sl) => sl.kind === 'archer');
    slots.slice(0, cls === 'caravel' ? 2 : 3).forEach((sl) => {
      const i = s.model.slots.indexOf(sl);
      const u = g.units.spawnSoldier('archer', ok.x, ok.y, `Besteira do falcão ${this.name()}`, 'invaders', 'cc_marinheira');
      u.combat = g.combat;
      u.ai = true;
      (u as unknown as Flags).noRaze = true;
      (u as unknown as Flags).quest = true;
      u.carrier = { obj: s.root, local: sl.pos.clone(), yaw: sl.yaw };
      s.aboard.push({ unit: u, slot: i });
    });
    this.ships.push({ s, post: new THREE.Vector2(ok.x, ok.y), heading: h, name, cls });
  }

  /** navios do falcão: atacam quem entra no raio do posto, não perseguem além dele, voltam ao fundeio */
  private tickNavy(dt: number) {
    const g = this.g;
    const mine = g.naval.ships.filter((e) => e.alive && !e.struck && e.faction === 'kingdom');
    this.shipT -= dt;
    const think = this.shipT <= 0;
    if (think) this.shipT = 1;
    for (const f of this.ships) {
      const s = f.s, ai = s.ai;
      if (!s.alive || !ai) continue;
      if (think && ai.order.kind !== 'retreat') {
        const e = ai.enemy;
        const far = (o: Ship) => Math.hypot(o.x - f.post.x, o.z - f.post.y) > SHIP_LEASH;
        if (ai.order.kind === 'engage' && (!e || !e.alive || e.struck || far(e))) {
          // inimigo fora da área do posto: volta ao fundeio
          ai.enemy = null;
          ai.order = { kind: 'move', x: f.post.x, z: f.post.y, heading: f.heading };
        }
        if (ai.order.kind !== 'engage') {
          let best: Ship | null = null, bd = SHIP_AGGRO;
          for (const o of mine) {
            if (far(o)) continue;
            const d = Math.hypot(o.x - s.x, o.z - s.z);
            if (d < bd) {
              bd = d;
              best = o;
            }
          }
          if (best) {
            ai.enemy = best;
            ai.order = { kind: 'engage' };
            if (!this.navalWarned) {
              this.navalWarned = true;
              g.kc.toasts.say(`${f.name} abre fogo: a marinha do falcão defende as águas da ilha`, 'ship', true);
            }
          } else if (ai.order.kind === 'move' && Math.hypot(s.x - f.post.x, s.z - f.post.y) < 12 && !s.navigating) ai.order = { kind: 'hold' };
        }
      }
      ai.update(dt);
    }
    // navios de guerra do reino: fogo oportunista sempre; parados, atacam o falcão mais próximo
    const foes = this.ships.filter((f) => f.s.alive && !f.s.struck).map((f) => f.s);
    const fleet = (g as unknown as { campaign?: { fleet?: { isBusy(s: Ship): boolean } } }).campaign?.fleet;
    for (const s of mine) {
      if (s.spec.cls === 'cc_flagship' || !(s.spec.guns[0] + s.spec.guns[1] > 0)) continue;
      const ai = playerShipAI(s, g.naval);
      if (ai.order.kind === 'engage' && (!ai.enemy || !ai.enemy.alive || ai.enemy.struck)) {
        ai.enemy = null;
        ai.order = { kind: 'hold' };
      }
      if (ai.manual > 0 && !s.navigating) ai.manual -= dt;
      if (think && ai.order.kind === 'hold' && ai.manual <= 0 && !s.navigating && !fleet?.isBusy(s)) {
        let best: Ship | null = null, bd = KINGDOM_ENGAGE;
        for (const e of foes) {
          const d = Math.hypot(e.x - s.x, e.z - s.z);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) {
          ai.enemy = best;
          ai.order = { kind: 'engage' };
        }
      }
      ai.update(dt);
    }
  }
  private navalWarned = false;

  // ---------------------------------------------------------------- quadro a quadro
  update(dt: number) {
    const g = this.g;
    this.tickNavy(dt);
    // alarme: a primeira tropa do reino que pisa na ilha
    if (!this.alert && (this.alertT -= dt) <= 0) {
      this.alertT = 0.5;
      const landed = g.units.units.some((u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && !u.carrier && !u.transfer);
      if (landed) this.raise();
    }
    for (const m of this.soldiers) this.tickSoldier(m, dt);
  }
  /** a ilha resiste ao desembarque: a guarnição toda passa a combater (perto dos postos) */
  raise(quiet = false) {
    if (this.alert) return;
    this.alert = true;
    for (const m of this.soldiers) if (!m.s.dead) m.s.ai = true;
    if (!quiet) {
      this.g.kc.toasts.say('Os sinos tocam: a guarnição do falcão pega em armas contra o desembarque', 'attack', true);
      this.g.sfx.bell?.(REALM.square.bell.x, REALM.square.bell.z, 4);
    }
  }

  private walk(m: Mind, p: THREE.Vector3, then?: () => void, run = false) {
    const s = m.s;
    return s.moveTo(p.x, p.z, then, { clip: run ? 'swRun' : 'swWalk', speed: run ? s.runSpeed : s.walkSpeed });
  }
  private tickSoldier(m: Mind, dt: number) {
    const s = m.s;
    if (s.dead || s.transfer) return;
    if (s.target) {
      // combate perto do posto: além da corda, larga o alvo e volta
      const anchor = m.duty === 'patrol' && m.route ? m.route[m.wp] : m.post;
      if (Math.hypot(s.pos.x - anchor.x, s.pos.z - anchor.z) > m.leash) {
        s.target = null;
        s.retreatT = 8;
        this.walk(m, anchor, undefined, true);
        m.t = 2;
      }
      return;
    }
    if (s.retreatT > 0) return;
    m.t -= dt;
    if (m.t > 0) return;
    switch (m.duty) {
      case 'post': {
        if (Math.hypot(s.pos.x - m.post.x, s.pos.z - m.post.z) > 1.5) this.walk(m, m.post, () => s.faceTo(m.face));
        else s.faceTo(m.face + this.rng.range(-0.5, 0.5));
        m.t = this.rng.range(6, 14);
        return;
      }
      case 'train': {
        if (Math.hypot(s.pos.x - m.post.x, s.pos.z - m.post.z) > 1.2) {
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
      case 'patrol': {
        const route = m.route!;
        if (s.moving) {
          m.t = 1;
          return;
        }
        let nx = m.wp + m.dir;
        if (nx < 0 || nx >= route.length) {
          m.dir = (m.dir === 1 ? -1 : 1) as 1 | -1;
          nx = m.wp + m.dir;
        }
        m.wp = nx;
        if (!this.walk(m, route[nx], () => (m.t = this.rng.range(2, 6)))) m.t = 3;
        else m.t = 40;
        return;
      }
    }
  }

  // ---------------------------------------------------------------- salvamento
  serialize() {
    const dead: number[] = [];
    this.roster.forEach((u, i) => {
      if (u.dead) dead.push(i);
    });
    return {
      alert: this.alert,
      dead,
      ships: this.ships.map((f) => (f.s.alive ? Math.round((f.s.hp / f.s.spec.hp) * 100) / 100 : -1)),
    };
  }
  load(d: ReturnType<RealmPeople['serialize']> | undefined) {
    if (!d) return;
    const g = this.g;
    for (const i of d.dead ?? []) {
      const u = this.roster[i];
      if (!u || u.dead) continue;
      u.dead = true;
      g.units.remove(u);
    }
    for (let i = this.soldiers.length - 1; i >= 0; i--) if (this.soldiers[i].s.dead) this.soldiers.splice(i, 1);
    (d.ships ?? []).forEach((hp, i) => {
      const f = this.ships[i];
      if (!f) return;
      if (hp < 0) {
        for (const a of f.s.aboard) g.units.remove(a.unit as Unit);
        g.naval.remove(f.s);
      } else f.s.hp = f.s.spec.hp * Math.max(0.05, hp);
    });
    for (let i = this.ships.length - 1; i >= 0; i--) if ((d.ships ?? [])[i] < 0) this.ships.splice(i, 1);
    if (d.alert) this.raise(true);
  }
}
