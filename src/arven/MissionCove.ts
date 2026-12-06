import * as THREE from 'three';
import type { Adventure, Mission, Objective } from './Adventure';
import { ARVEN } from './ArvenConfig';
import { Prop, campfireKit, chestKit, palisadeKit, tentKit } from './QuestModels';
import type { Soldier, SoldierKind } from '../units/Soldier';
import type { Ship } from '../naval/Ship';
import { LandingOp, railHop, deckRoute, walkDeck } from '../naval/Transport';
import { SHIP_SPECS } from '../naval/ShipTypes';
import type { Target } from '../combat/Targets';
import { BALANCE } from '../config/balance';

type Stage = 'offer' | 'toPort' | 'boarding' | 'sail' | 'shore' | 'landing' | 'fight' | 'won' | 'done';
interface Foe {
  s: Soldier;
  role: 'shore' | 'guard' | 'chief';
  post: THREE.Vector3;
  shore: THREE.Vector3 | null;
  fled: boolean;
}

const KING_OFFER = 'Arven, os bárbaros tomaram a enseada do norte. Enquanto controlarem aquela margem, nossos barcos não terão onde atracar em segurança. A guarda espera por você no Porto.';
const KING_WIN = 'A enseada é nossa, Arven. Você abriu o caminho para os primeiros colonos. Quando voltar a esta margem, já encontrará os homens do reino trabalhando.';

/**
 * Missão 1 — A Conquista da Margem. Os bárbaros ocupam uma enseada na margem norte do lago.
 * Arven embarca com a guarda no Porto (duas caravelas), atira do convés durante a aproximação,
 * desembarca pela prancha e toma o acampamento em terra; a vitória ergue o estandarte do reino e
 * funda a Colônia da Enseada. Queda de Arven: retoma no embarque (antes de pisar em terra) ou na
 * praia (depois do desembarque).
 */
export class MissionCove implements Mission {
  readonly id = 'cove';
  readonly title = 'A Conquista da Margem';
  readonly brief = 'Os bárbaros tomaram a enseada do norte. Embarque com a guarda no Porto e tome a margem.';
  state: Mission['state'] = 'available';
  stage: Stage = 'offer';
  /** ancoradouro e praia do desembarque; centro do acampamento */
  readonly site: { anchor: THREE.Vector2; beach: THREE.Vector2; facing: number };
  readonly camp = new THREE.Vector3();
  /** direção praia → interior */
  private inland = new THREE.Vector2();
  private props: Prop[] = [];
  private chest: Prop | null = null;
  private chestTaken = false;
  private foes: Foe[] = [];
  private allies: Soldier[] = [];
  ships: Ship[] = [];
  private op: LandingOp | null = null;
  private stageT = 0;
  private alarmed = false;
  private arvenLanded = false;
  private routed = 0;
  /** dano causado por Arven aos defensores (a guarda sozinha não vence) */
  contribution = 0;
  private winT = 0;
  private rewarded = false;

  constructor(private a: Adventure) {
    const g = a.g;
    const C = ARVEN.cove;
    const site = g.naval.nav.landingSite(new THREE.Vector3(C.landing.x, 0, C.landing.z), SHIP_SPECS.caravel, []);
    this.site = site ?? { anchor: new THREE.Vector2(105, -164), beach: new THREE.Vector2(103, -170), facing: Math.PI };
    this.inland.set(this.site.beach.x - this.site.anchor.x, this.site.beach.y - this.site.anchor.y).normalize();
    const c = a.findOpen(C.camp.x, C.camp.z, 7, 30, 0.2);
    this.camp.set(c.x, g.world.heightAt(c.x, c.z), c.z);
  }

  get fighting() {
    return this.state === 'active' && (this.stage === 'sail' || this.stage === 'shore' || this.stage === 'landing' || this.stage === 'fight');
  }
  private get g() {
    return this.a.g;
  }
  /** ponto de reunião na praia (retomada depois da queda em terra) */
  private rally(i = 0) {
    const side = new THREE.Vector2(-this.inland.y, this.inland.x);
    const x = this.site.beach.x + this.inland.x * 7 + side.x * (i - 1.5) * 1.8, z = this.site.beach.y + this.inland.y * 7 + side.y * (i - 1.5) * 1.8;
    const f = this.g.nav.nearestFree(x, z, 8);
    return new THREE.Vector3(f?.x ?? x, 0, f?.y ?? z);
  }

  // ================================================================== diário e objetivo
  steps() {
    const order: Stage[] = ['toPort', 'boarding', 'sail', 'shore', 'landing', 'fight', 'won', 'done'];
    const i = order.indexOf(this.stage);
    const st = (text: string, from: number, to: number) => ({ text, done: i > to, now: i >= from && i <= to });
    return [st('Encontre a expedição no Porto', 0, 1), st('Navegue até a enseada do norte', 2, 2), st('Afaste os defensores da enseada', 3, 3), st('Desembarque na praia', 4, 4), st('Derrote o chefe bárbaro e os defensores', 5, 5)];
  }
  objective(): Objective | null {
    const port = this.g.kc.buildings.port;
    const s0 = this.ships[0];
    const beach = { x: this.site.beach.x, z: this.site.beach.y };
    switch (this.stage) {
      case 'toPort':
      case 'boarding': {
        // o barco fica marcado no Porto até Arven embarcar; só então o marcador vai para a enseada
        const p = s0 ? { x: s0.x, z: s0.z } : { x: port.pos.x, z: port.pos.z };
        return { text: 'Encontre a expedição no Porto', hint: 'Embarque no Porto', ...p };
      }
      case 'sail':
        return this.alarmed ? { text: 'Afaste os defensores da enseada', hint: 'Atire do convés nos defensores da margem', ...beach } : { text: 'Navegue até a enseada do norte', hint: 'Siga com os barcos até a enseada', ...beach };
      case 'shore':
        return { text: 'Afaste os defensores da enseada', hint: 'Atire do convés nos defensores da margem', ...beach };
      case 'landing':
        return { text: this.op?.exitPlank ? 'Desembarque na praia' : 'Os barcos vão encostar na praia', hint: 'Desembarque pela prancha', ...beach };
      case 'fight': {
        const chief = this.foes.find((f) => f.role === 'chief' && !f.s.dead);
        const t = chief ?? this.foes.find((f) => !f.s.dead);
        const p = t ? { x: t.s.pos.x, z: t.s.pos.z } : { x: this.camp.x, z: this.camp.z };
        return { text: chief ? 'Derrote o chefe bárbaro e os defensores' : 'Derrote os defensores restantes', hint: 'Derrote o chefe e os defensores restantes', ...p };
      }
      case 'won':
        return { text: 'A enseada foi tomada', hint: 'O estandarte do reino sobe na enseada', x: this.camp.x, z: this.camp.z };
      default:
        return null;
    }
  }

  offer() {
    if (this.state !== 'available') return;
    this.a.hud.dialog({
      title: this.title,
      who: 'Mensagem do rei',
      text: KING_OFFER,
      buttons: [
        { label: 'Aceitar e acompanhar', primary: true, fn: () => this.accept() },
        { label: 'Depois', fn: () => this.a.hud.pulseMissions(true) },
      ],
    });
  }
  accept() {
    if (this.state !== 'available') return;
    this.state = 'active';
    this.stage = 'toPort';
    this.a.track(this.id);
    this.spawnExpedition();
    this.a.toast('Missão aceita: a guarda espera no Porto', 'quest');
  }

  // ================================================================== mundo
  /** monta o que existe no mundo para o estado atual (início e carregamento) */
  private build() {
    if (this.state === 'done') return;
    this.buildCamp();
    this.spawnFoes();
    if (this.state === 'active') {
      this.stage = 'toPort';
      this.spawnExpedition();
    }
    this.a.addInteraction({
      id: 'cove-board',
      label: 'Embarcar',
      icon: 'embark',
      r: 5,
      pos: () => (this.stage === 'toPort' && this.ships[0] ? this.g.kc.buildings.port.pierFoot() : null),
      run: () => this.board(),
    });
    this.a.addInteraction({
      id: 'cove-land',
      label: 'Desembarcar',
      icon: 'embark',
      r: 99,
      pos: () => (this.stage === 'landing' && this.op && (this.op.exitPlank || this.op.phase === 'concluído') && this.a.arven?.carrier ? this.a.arven.pos : null),
      run: () => this.land(),
    });
  }

  private buildCamp() {
    const g = this.g, tex = this.a.propTex;
    const C = this.camp;
    const put = (kit: ReturnType<typeof tentKit>, dx: number, dz: number, yaw: number, h: number) => {
      const x = C.x + dx, z = C.z + dz;
      const p = new Prop(tex, kit, x, g.world.heightAt(x, z), z, yaw, h, g.nav);
      g.scene.add(p.group);
      this.props.push(p);
      return p;
    };
    // tendas de couro em volta da fogueira, paliçada voltada para a praia
    const toBeach = Math.atan2(this.site.beach.x - C.x, this.site.beach.y - C.z);
    put(campfireKit(), 0, 0, 0, 1);
    for (const [a, r, s] of [[2.2, 7.5, 1.15], [3.6, 7, 1], [4.9, 7.8, 1]] as number[][]) {
      const ang = toBeach + a;
      put(tentKit(true, s), Math.sin(ang) * r, Math.cos(ang) * r, ang + Math.PI, 2.6);
    }
    for (const a of [-0.55, 0.55]) put(palisadeKit(6), Math.sin(toBeach + a) * 11, Math.cos(toBeach + a) * 11, toBeach + a, 2.6);
    const ca = toBeach + Math.PI * 0.86;
    this.chest = put(chestKit(), Math.sin(ca) * 4.2, Math.cos(ca) * 4.2, ca + Math.PI, 1);
  }
  /** o baú do acampamento: espólio com metal raro (uma vez) */
  private chestInteraction() {
    if (this.chestTaken || !this.chest) return;
    const ch = this.chest;
    this.a.addInteraction({
      id: 'cove-chest',
      label: 'Coletar',
      icon: 'collect',
      r: 2.8,
      pos: () => (this.chestTaken ? null : ch),
      run: () => {
        if (this.chestTaken) return;
        this.chestTaken = true;
        this.a.arven!.inventory.add('rareMetal', 1);
        this.a.removeInteraction('cove-chest');
      },
    });
  }

  private spawnFoe(kind: SoldierKind, at: THREE.Vector3, name: string, role: Foe['role'], shore: THREE.Vector3 | null) {
    const g = this.g, C = ARVEN.cove;
    const f = g.nav.nearestFree(at.x, at.z, 8);
    const s = g.units.spawnSoldier(kind, f?.x ?? at.x, f?.y ?? at.z, name, 'invaders', kind === 'swordsman' ? 'barb_guerreiro' : undefined);
    if (kind === 'swordsman') {
      s.avatar.equip('main', 'barbSword', 'rightFist');
      s.swordKind = 'barbSword';
      s.avatar.equip('shield', role === 'chief' ? null : 'roundShield', 'leftArm');
      s.avatar.equip('helmet', null, 'head');
      s.avatar.equip('scabbard', null, 'hip');
    }
    const st = role === 'chief' ? C.chief : kind === 'archer' ? C.archer : C.warrior;
    Object.assign(s.stat, { hp: st.hp, dmg: st.dmg, aggro: st.aggro }, 'block' in st ? { block: st.block } : {});
    s.hp = s.maxHp = st.hp;
    if (role === 'chief') {
      s.avatar.root.scale.multiplyScalar(C.chief.scale);
      (s as unknown as { boss: boolean }).boss = true;
    }
    s.combat = g.combat;
    s.ai = true;
    (s as unknown as { quest: boolean }).quest = true;
    const post = new THREE.Vector3(s.pos.x, 0, s.pos.z);
    s.hold = post.clone();
    s.place(s.pos.x, s.pos.z, Math.atan2(this.site.beach.x - s.pos.x, this.site.beach.y - s.pos.z));
    this.foes.push({ s, role, post, shore, fled: false });
    return s;
  }
  private spawnFoes() {
    const C = ARVEN.cove, c = this.camp;
    const side = new THREE.Vector2(-this.inland.y, this.inland.x);
    const b = this.site.beach;
    const shoreAt = (i: number, n: number, back: number) => {
      const k = (i - (n - 1) / 2) * 3.2;
      return new THREE.Vector3(b.x + this.inland.x * back + side.x * k, 0, b.y + this.inland.y * back + side.y * k);
    };
    const ring = (i: number, n: number, r: number) => new THREE.Vector3(c.x + Math.cos((i / n) * Math.PI * 2) * r, 0, c.z + Math.sin((i / n) * Math.PI * 2) * r);
    const n = C.shoreWarriors + C.shoreArchers;
    for (let i = 0; i < C.shoreWarriors; i++) this.spawnFoe('swordsman', ring(i, n, 4.5), `Bárbaro ${i + 1}`, 'shore', shoreAt(i, C.shoreWarriors, 5));
    for (let i = 0; i < C.shoreArchers; i++) this.spawnFoe('archer', ring(C.shoreWarriors + i, n, 4.5), `Arqueiro bárbaro ${i + 1}`, 'shore', shoreAt(i, C.shoreArchers, 10));
    for (let i = 0; i < C.guards; i++) this.spawnFoe('swordsman', ring(i * 2 + 1, 6, 2.6), `Guarda do chefe ${i + 1}`, 'guard', null);
    this.spawnFoe('swordsman', new THREE.Vector3(c.x - this.inland.x * 2.5, 0, c.z - this.inland.y * 2.5), 'Chefe Vorgar', 'chief', null);
  }
  private clearFoes() {
    for (const f of this.foes) this.g.units.remove(f.s);
    this.foes.length = 0;
  }

  /** duas caravelas no Porto: a da infantaria atracada ao píer, a dos arqueiros fundeada ao lado */
  private spawnExpedition() {
    if (this.ships.length) return;
    const g = this.g, naval = g.naval, port = g.kc.buildings.port, spec = SHIP_SPECS.caravel;
    const side = -(1.8 + spec.beam / 2 + 0.7);
    let pa = port.toWorld(side, 0, port.pierLen - 8);
    if (!naval.nav.okAt(pa.x, pa.z, spec, 0.4)) {
      // sem fundo desse lado: logo além da ponta do píer
      const q = naval.nav.nearestOk(pa.x, pa.z, spec, 30);
      if (q) pa = new THREE.Vector3(q.x, 0, q.y);
    }
    const A = naval.spawn('caravel', 'kingdom', pa.x, pa.z, port.yaw, 'Andorinha');
    const pb0 = port.toWorld(side - 14, 0, port.pierLen + 10);
    const qb = naval.nav.nearestOk(pb0.x, pb0.z, spec, 40) ?? new THREE.Vector2(pb0.x, pb0.z);
    const B = naval.spawn('caravel', 'kingdom', qb.x, qb.y, port.yaw, 'Gaivota');
    this.ships = [A, B];
    for (const s of this.ships) s.root.updateMatrixWorld(true);
    const crew = (ship: Ship, kinds: SoldierKind[], slotKind: 'troop' | 'archer', skip: number) => {
      const slots = ship.model.slots.map((sl, i) => ({ sl, i })).filter((o) => o.sl.kind === slotKind);
      const all = slots.length ? slots : ship.model.slots.map((sl, i) => ({ sl, i }));
      kinds.forEach((k, i) => {
        const slot = all[(i + skip) % all.length];
        const u = g.units.spawnSoldier(k, ship.x, ship.z, `${k === 'archer' ? 'Arqueiro' : 'Guarda'} ${g.kc.nextName()}`, 'kingdom');
        u.carrier = { obj: ship.root, local: slot.sl.pos.clone(), yaw: slot.sl.yaw };
        ship.aboard.push({ unit: u, slot: slot.i });
        u.combat = g.combat;
        u.ai = true;
        (u as unknown as { quest: boolean }).quest = true;
        this.allies.push(u);
      });
    };
    crew(A, ['swordsman', 'swordsman', 'spearman'], 'troop', 1);
    crew(B, ['archer', 'archer', 'archer'], 'archer', 0);
  }
  private clearExpedition() {
    this.op?.dispose();
    this.op = null;
    for (const u of this.allies) this.g.units.remove(u);
    this.allies.length = 0;
    for (const s of this.ships) this.g.naval.remove(s);
    this.ships.length = 0;
  }

  // ================================================================== embarque e desembarque
  /** posto de Arven no convés: o mais à proa entre os da tropa */
  /** posto de Arven no convés: o mais afastado dos mastros (o arco e o escudo não atravessam a madeira) */
  private arvenSlot(ship: Ship) {
    // o posto livre com mais folga (arco aberto, escudo e capa não atravessam a madeira)
    let best = 0, bs = -1e9;
    ship.model.slots.forEach((sl, i) => {
      if (sl.kind !== 'troop' || ship.aboard.some((a) => a.slot === i)) return;
      const score = sl.clear + sl.pos.z * 0.01;
      if (score > bs) (bs = score), (best = i);
    });
    return best;
  }
  private board() {
    const c = this.a.arven!, ship = this.ships[0];
    if (this.stage !== 'toPort' || !ship || !c.alive) return;
    const port = this.g.kc.buildings.port;
    this.stage = 'boarding';
    c.setBlock(false);
    c.vel.set(0, 0);
    c.setWeapon('bow');
    const walk = 'klWalk';
    const slot = ship.model.slots[this.arvenSlot(ship)];
    const pierSide = Math.sign(ship.root.worldToLocal(port.pos.clone()).x) || 1;
    const root = port.pierRoot();
    // escada do costado do lado do píer: pé no tabuleiro, de frente para o casco, sobe degrau a degrau
    const lad = ship.model.boarding.find((b) => b.side === pierSide) ?? ship.model.boarding[0];
    // afastado do costado o bastante para canelas e joelhos passarem fora dos degraus (salientes 0,15 m)
    const ladX = (y: number) => lad.side * (ship.model.halfBeamAt(lad.pos.z, y) + ARVEN.ladderOff);
    const pierLocalY = () => ship.root.worldToLocal(port.pierRoot()).y;
    const ladTopY = lad.pos.y + 0.94;
    // pé da escada sobre as tábuas do píer (em coordenadas do mundo: o balanço do navio não o afunda)
    const ladderLow = () => {
      const y = pierLocalY();
      const v = ship.toWorld(new THREE.Vector3(ladX(y), y, lad.pos.z), new THREE.Vector3());
      v.y = this.g.world.platformAt(v.x, v.z) ?? port.pierRoot().y;
      return v;
    };
    const ladderTop = () => ship.toWorld(new THREE.Vector3(ladX(ladTopY), ladTopY, lad.pos.z), new THREE.Vector3());
    const faceHull = () => {
      const a = ship.toWorld(new THREE.Vector3(lad.side, 0, 0), new THREE.Vector3()), b = ship.toWorld(new THREE.Vector3(0, 0, 0), new THREE.Vector3());
      return Math.atan2(b.x - a.x, b.z - a.z);
    };
    const insideLad = () => ship.toWorld(new THREE.Vector3(lad.pos.x, lad.pos.y, lad.pos.z), new THREE.Vector3());
    const climbClip = c.avatar.clip('klClimb') ? 'klClimb' : walk;
    const from0 = c.pos.clone(), foot = port.pierFoot();
    const leg = (from: () => THREE.Vector3, to: () => THREE.Vector3, speed: number, arc: number, then: () => void) => {
      c.transfer = { from, to, t: 0, dur: Math.max(0.5, from().distanceTo(to()) / speed), arc, clip: walk, onDone: then };
    };
    // já sobre as tábuas (elevadas acima do terreno), não no patamar de terra diante da rampa
    const plat = this.g.world.platformAt(c.pos.x, c.pos.z) ?? -1e9;
    const onPier = plat > c.pos.y - 0.3 && plat > this.g.world.heightAt(c.pos.x, c.pos.z) + 0.25;
    const toPier = (then: () => void) => (onPier ? then() : leg(() => from0, () => foot, 1.9, 0, () => port.rampTransfer(c, true, walk, then)));
    const pierStart = onPier ? () => from0 : () => root;
    toPier(() =>
        leg(pierStart, ladderLow, 1.8, 0, () => {
          // sobe a escada do costado (sem atravessar o casco) e passa por cima da amurada
          const h = Math.max(0.4, ladTopY - pierLocalY());
          c.transfer = { from: ladderLow, to: ladderTop, t: 0, dur: h / 0.65, arc: 0, clip: climbClip, face: faceHull, onDone: () =>
            railHop(c, ship, ladderTop, insideLad, () =>
              walkDeck(c, ship, lad.pos, deckRoute(ship, lad.pos, slot.pos), 1.3, () => {
                c.carrier = { obj: ship.root, local: slot.pos.clone(), yaw: 0, deck: (x, z) => ship.model.deckWalk(x, z) };
                this.depart();
              }),
            ),
          };
        }),
    );
  }
  private depart() {
    const naval = this.g.naval, spec = SHIP_SPECS.caravel, S = this.site, C = ARVEN.cove;
    this.stage = 'sail';
    this.stageT = 0;
    this.alarmed = false;
    const side = new THREE.Vector2(-this.inland.y, this.inland.x);
    const sa = naval.nav.nearestOk(S.anchor.x - this.inland.x * C.standoff, S.anchor.y - this.inland.y * C.standoff, spec, 40) ?? S.anchor;
    const sb = naval.nav.nearestOk(S.anchor.x - this.inland.x * (C.standoff - 6) + side.x * 24, S.anchor.y - this.inland.y * (C.standoff - 6) + side.y * 24, spec, 40) ?? S.anchor;
    this.standA.copy(sa);
    this.ships[0].goTo(sa.x, sa.y, undefined, 8);
    this.ships[1].goTo(sb.x, sb.y, undefined, 8);
    this.g.heroes.hud.flash('A expedição zarpa — arco na mão');
  }
  private standA = new THREE.Vector2();

  private land() {
    const c = this.a.arven!, op = this.op, ship = this.ships[0];
    const plank = op?.exitPlank;
    if (!op || !c.carrier || this.stage !== 'landing') return;
    const inv = ship.root.matrixWorld.clone().invert();
    const local = c.pos.clone().applyMatrix4(inv);
    c.carrier = null;
    c.faceOverride = null;
    const walk = 'klWalk';
    const beach = this.rally(1);
    beach.y = this.g.world.heightAt(beach.x, beach.z);
    const done = () => {
      this.arvenLanded = true;
      c.setWeapon('sword');
      this.g.heroes.hud.flash('Em terra — avance com a guarda');
    };
    if (!plank) {
      // sem prancha (fundo irregular): salta por cima da amurada para um ponto firme e raso
      const W = this.g.world;
      if (W.waterDepth(beach.x, beach.z) > 0.45 || !this.g.nav.isFree(beach.x, beach.z)) {
        const n = this.g.nav.nearestFree(beach.x, beach.z, 10);
        if (n) beach.set(n.x, W.groundAt(n.x, n.y), n.y);
      }
      const from = c.pos.clone();
      railHop(c, ship, () => ship.toWorld(local, from), () => beach, done);
      return;
    }
    const end = plank.end.clone();
    const leg = (from: () => THREE.Vector3, to: () => THREE.Vector3, speed: number, then: () => void) => {
      c.transfer = { from, to, t: 0, dur: Math.max(0.6, from().distanceTo(to()) / speed), arc: 0, clip: walk, onDone: then };
    };
    // pelo convés até o ponto de embarque, contornando mastros e escotilhas
    const bl = ship.root.worldToLocal(op.boardPoint());
    walkDeck(c, ship, local, deckRoute(ship, local, bl), 1.4, () =>
      railHop(c, ship, () => op.boardPoint(), () => plank.start(new THREE.Vector3()), () =>
        leg(() => plank.start(new THREE.Vector3()), () => end, 1.2, () =>
          leg(() => end, () => beach, 1.7, done),
        ),
      ),
    );
  }

  // ================================================================== contribuição
  /** dano de Arven num defensor (flecha ou golpe) */
  credit(t: Target, dmg: number) {
    if (this.foes.some((f) => (f.s as unknown) === t)) this.contribution += dmg;
  }

  // ================================================================== quadro
  update(dt: number) {
    if (this.state === 'done' || this.state === 'locked') return;
    this.stageT += dt;
    const C = ARVEN.cove;
    const alive = this.foes.filter((f) => !f.s.dead);
    // os defensores não largam o acampamento atrás de quem está na água
    for (const f of alive) {
      if (f.fled && !f.s.moving && f.s.retreatT <= 0 && this.stage !== 'fight') f.s.stat.aggro = 12;
    }
    // vitória: chefe e defensores derrotados (por barco ou a pé, com ou sem a missão aceita)
    if (this.foes.length && !alive.length && this.stage !== 'won') return this.win();
    if (this.stage === 'won') return this.updateWon(dt);
    if (this.state !== 'active') return;
    const A = this.ships[0];
    if (this.stage === 'sail' || this.stage === 'shore') {
      const d = A ? Math.hypot(A.x - this.site.beach.x, A.z - this.site.beach.y) : 1e9;
      if (!this.alarmed && d < C.alarm) {
        this.alarmed = true;
        // os defensores descem à margem
        for (const f of alive) {
          if (!f.shore) continue;
          f.s.stat.aggro = f.s.kind === 'archer' ? C.archer.aggro : 8;
          f.s.moveTo(f.shore.x, f.shore.z, undefined, { clip: `${f.s.prefix}Run`, speed: f.s.runSpeed });
        }
        this.a.toast('Bárbaros na margem! Atire do convés', 'gBow');
      }
      // ferido na margem: perde a posição e recua para o acampamento
      for (const f of alive) {
        if (f.fled || !f.shore || f.s.hp > f.s.maxHp * C.fleeHp) continue;
        f.fled = true;
        f.s.retreat(f.post, 25);
      }
    }
    if (this.stage === 'sail') {
      if (A && (Math.hypot(A.x - this.standA.x, A.z - this.standA.y) < 12 || (!A.navigating && this.stageT > 8))) {
        this.stage = 'shore';
        this.stageT = 0;
      }
    } else if (this.stage === 'shore') {
      const holding = alive.filter((f) => f.shore && !f.fled).length;
      if (holding <= C.shoreLeft || this.stageT > C.shoreTime) {
        this.stage = 'landing';
        this.stageT = 0;
        this.op = new LandingOp(A, this.site, this.g.naval, this.g.naval.mats.wood, (u) => {
          (u as Soldier).hold = u.pos.clone();
        });
        this.op.keepPlank = true;
        this.g.heroes.hud.flash('A margem cedeu — os barcos vão encostar');
      }
    } else if (this.stage === 'landing') {
      this.op?.update(dt);
      if (this.arvenLanded) {
        this.stage = 'fight';
        this.stageT = 0;
        for (const f of alive) f.s.stat.aggro = f.role === 'chief' ? C.chief.aggro : f.s.kind === 'archer' ? C.archer.aggro : C.warrior.aggro;
      }
    } else if (this.stage === 'fight') {
      this.op?.update(dt);
      this.updateFight(dt, alive);
    }
  }

  /** em terra: a infantaria avança em grupo com Arven; sem ele na frente, resiste um tempo e recua */
  private updateFight(dt: number, alive: Foe[]) {
    const C = ARVEN.cove, c = this.a.arven!;
    const inf = this.allies.filter((u) => u.kind !== 'archer');
    const up = inf.filter((u) => !u.dead);
    this.routed -= dt;
    // a guarda acompanha Arven: marcha para o acampamento só quando ele avança
    const lead = Math.hypot(c.pos.x - this.camp.x, c.pos.z - this.camp.z);
    for (const u of up) {
      if (u.carrier || u.transfer || this.routed > 0) continue;
      const du = Math.hypot(u.pos.x - this.camp.x, u.pos.z - this.camp.z);
      if (!u.target && !u.moving && du > lead + 4 && du > 6) {
        const k = Math.max(0, (du - Math.max(4, lead - 3)) / du);
        u.march = new THREE.Vector3(u.pos.x + (this.camp.x - u.pos.x) * k, 0, u.pos.z + (this.camp.z - u.pos.z) * k);
      }
    }
    // sem a contribuição de Arven a guarda não sustenta a luta: recua para a praia e volta depois
    const need = this.stageT * 3.2;
    if (this.routed <= 0 && inf.length && up.length <= Math.ceil(inf.length * C.allyRout) && this.contribution < need && alive.length > 2) {
      this.routed = 22;
      up.forEach((u, i) => u.retreat(this.rally(i), 18));
      this.a.toast('A guarda recua para a praia — ela precisa de você na frente', 'retreat');
    }
    // chefe caído há tempo: os últimos debandam para o mato
    const chief = this.foes.find((f) => f.role === 'chief');
    if (chief?.s.dead) {
      this.winT += dt;
      if (this.winT > 35) for (const f of alive) f.s.die();
    }
  }

  private win() {
    const a = this.a;
    if (this.state === 'available') {
      this.state = 'active';
      a.track(this.id);
    }
    this.stage = 'won';
    this.stageT = 0;
    this.winT = 0;
    // quem ainda está a bordo fica; a guarda reúne-se junto à fogueira
    this.allies.filter((u) => !u.dead && !u.carrier && !u.transfer).forEach((u, i) => {
      u.target = null;
      u.moveTo(this.camp.x + Math.cos(i * 1.4) * 3.4, this.camp.z + Math.sin(i * 1.4) * 3.4, undefined, { clip: `${u.prefix}Walk`, speed: BALANCE.walkSpeed });
    });
    this.a.colony!.raiseBanner();
    this.g.heroes.hud.flash('A enseada é do reino!');
  }
  private updateWon(dt: number) {
    this.op?.update(dt);
    if (this.rewarded || this.stageT < 6 || this.a.hud.busy || !this.a.arven!.alive) return;
    const a = this.a, L = a.arven!.loadout, R = ARVEN.cove.reward;
    // recompensa entregue uma única vez, antes de a mensagem aparecer
    this.rewarded = true;
    L.earn(R.coins);
    L.add(R.gear);
    this.state = 'done';
    this.stage = 'done';
    a.removeInteraction('cove-board');
    a.removeInteraction('cove-land');
    // o acampamento bárbaro vira a Colônia da Enseada
    const garrison = this.allies.filter((u) => !u.dead);
    this.allies = [];
    const ships = this.ships;
    this.ships = [];
    this.op?.dispose();
    this.op = null;
    for (const f of this.foes) if (f.s.dead) this.g.units.remove(f.s);
    this.foes.length = 0;
    this.dropCamp();
    this.chestInteraction();
    a.colony!.begin(garrison, ships);
    const wolf = a.mission('wolf');
    if (wolf && wolf.state === 'locked') wolf.state = 'available';
    a.hud.reward({
      title: 'A enseada é nossa',
      text: KING_WIN,
      coins: R.coins,
      gear: R.gear,
      then: () =>
        a.hud.dialog({
          title: 'Colônia da Enseada',
          who: 'Diário de Arven',
          ic: 'banner',
          text: 'O acampamento passa a se chamar Colônia da Enseada e já aparece no mapa. Um navio com trabalhadores e mantimentos está a caminho.',
          buttons: [
            { label: 'Ver próxima missão', primary: true, fn: () => wolf?.offer() },
            { label: 'Continuar explorando', fn: () => a.hud.pulseMissions(!!a.nextAvailable()) },
          ],
        }),
    });
  }
  /** tira as tendas, a fogueira e a paliçada dos bárbaros (o baú fica; a colônia monta o resto) */
  private dropCamp() {
    for (const p of this.props) if (p !== this.chest) p.dispose();
    this.props = this.props.filter((p) => p === this.chest);
  }

  // ================================================================== queda de Arven
  onDown() {
    const g = this.g;
    if (this.stage === 'fight' || (this.stage === 'landing' && this.arvenLanded)) {
      // já em terra: retoma na praia; a guarda caída é reposta e os defensores tomam fôlego
      const r = this.rally(1);
      this.allies = this.allies.filter((u) => {
        if (u.dead) g.units.remove(u);
        return !u.dead;
      });
      const inf = this.allies.filter((u) => u.kind !== 'archer').length;
      for (let i = inf; i < 3; i++) {
        const p = this.rally(i);
        const u = g.units.spawnSoldier(i === 2 ? 'spearman' : 'swordsman', p.x, p.z, `Guarda ${g.kc.nextName()}`, 'kingdom');
        u.combat = g.combat;
        u.ai = true;
        (u as unknown as { quest: boolean }).quest = true;
        this.allies.push(u);
      }
      for (const f of this.foes) if (!f.s.dead) f.s.hp = Math.min(f.s.maxHp, f.s.hp + f.s.maxHp * 0.3);
      this.routed = 0;
      this.stageT = 0;
      this.contribution = 0;
      return { x: r.x, z: r.z, yaw: Math.atan2(this.camp.x - r.x, this.camp.z - r.z) };
    }
    if (this.stage === 'boarding' || this.stage === 'sail' || this.stage === 'shore' || this.stage === 'landing') {
      // ainda embarcado: a expedição recomeça do Porto, com a enseada outra vez guarnecida
      this.clearExpedition();
      this.clearFoes();
      this.spawnFoes();
      this.arvenLanded = false;
      this.alarmed = false;
      this.contribution = 0;
      this.stage = 'toPort';
      this.spawnExpedition();
      const p = this.a.portSpot();
      this.a.toast('A expedição se reagrupa no Porto', 'embark');
      return { x: p.x, z: p.z, yaw: 0 };
    }
    return null;
  }

  // ================================================================== salvamento
  serialize() {
    return { state: this.state, chest: this.chestTaken, rewarded: this.rewarded };
  }
  load(d: ReturnType<MissionCove['serialize']> | undefined) {
    if (d) {
      this.state = d.state;
      this.chestTaken = !!d.chest;
      this.rewarded = !!d.rewarded;
      if (this.state === 'done') {
        this.stage = 'done';
        // o baú continua no acampamento (a colônia desenha o resto)
        const g = this.g;
        const toBeach = Math.atan2(this.site.beach.x - this.camp.x, this.site.beach.y - this.camp.z);
        const ca = toBeach + Math.PI * 0.86;
        const x = this.camp.x + Math.sin(ca) * 4.2, z = this.camp.z + Math.cos(ca) * 4.2;
        this.chest = new Prop(this.a.propTex, chestKit(), x, g.world.heightAt(x, z), z, ca + Math.PI, 1, g.nav);
        g.scene.add(this.chest.group);
        this.chestInteraction();
      }
    }
    this.build();
  }
}
