/**
 * A Ilha do Falcão (contra-ataque, etapa MF3): a frota do reino passa o estreito e enfrenta a marinha de
 * guerra do falcão no mar aberto; depois, as torres da corrente na boca do Canal Grande (bombardeio
 * naval até a corrente cair); então o desembarque no Bairro do Castelo e o assalto à fortaleza do rei.
 * Vitória: o rei do falcão se rende, a ilha vira território do reino, os navios do falcão que restam e
 * os do arsenal passam à frota do reino, e o Almirantado do Falcão dá a vantagem marítima (canhoneiros
 * veteranos: recarga mais rápida; pilotos dos canais: navios mais velozes; rota do falcão: exportação
 * mais cara; tributo da ilha). Toda a regulagem fica em `ISLE`; os textos em `ISLE_TEXT`.
 */
import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Ship } from '../naval/Ship';
import { ShipAI } from '../naval/NavalAI';
import { FALCON_LOOK, SHIP_SPECS, isCcShip, type Faction, type ShipClass } from '../naval/ShipTypes';
import type { Soldier, SoldierKind } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { CharacterVariant } from '../units/CharacterAssets';
import type { LandingOp } from '../naval/Transport';
import type { Target } from '../combat/Targets';
import { BALANCE } from '../config/balance';
import { FALCON } from '../world/FalconIsle';
import { CAPTIVE } from './CaptiveConfig';
import { FalconTown } from './FalconTown';
import { el } from '../ui/KingdomUI';

type Stage = 'off' | 'voyage' | 'sea' | 'chain' | 'assault' | 'keep' | 'won';

export const ISLE = {
  /** reunião da frota do reino depois do estreito */
  muster: { x: 332, z: -212 },
  /** marinha de guerra do falcão no mar aberto (entre a costa e a ilha) */
  fleet: [
    { cls: 'galleon' as ShipClass, name: 'Rainha do Falcão', x: 392, z: -160 },
    { cls: 'nau' as ShipClass, name: 'Garra de Ferro', x: 390, z: -262 },
    { cls: 'nau' as ShipClass, name: 'Asa Rubra', x: 376, z: -110 },
    { cls: 'nau' as ShipClass, name: 'Penhasco', x: 378, z: -318 },
    { cls: 'caravel' as ShipClass, name: 'Bico Curvo', x: 364, z: -186 },
    { cls: 'caravel' as ShipClass, name: 'Pena Negra', x: 366, z: -238 },
  ],
  /** a frota do falcão sai ao combate quando um navio do reino chega a esta distância de qualquer um */
  aggroR: 230,
  /** não perseguem além disto: a oeste de x (boca do estreito) ou longe do posto → voltam ao posto */
  leashX: 340,
  leashR: 250,
  /** cadência dos canhões do falcão (tripulações recém-recrutadas: a marinha veterana ficou nos canais) */
  reloadK: 1.5,
  /** recuam com o casco abaixo desta fração e arriam a bandeira diante da corrente */
  retreatAt: 0.24,
  /** ancoradouro dos que arriam a bandeira (diante da corrente, fora do canal) */
  struckAt: { x: 410, z: -150 },
  /** caravelas ligeiras dentro do porto (saem quando a corrente cai) */
  harbor: [
    { cls: 'caravel' as ShipClass, name: 'Sentinela do Canal', x: 590, z: -176 },
    { cls: 'caravel' as ShipClass, name: 'Guarda do Porto', x: 612, z: -190 },
  ],
  /** torres da corrente: resistência, alcance, recarga e dano dos dois canhões de cada uma */
  tower: { hp: 1500, range: 165, reload: 6.5, dmg: 45, cal: 0.11 },
  /** guarnição em terra: bairro do castelo e pátio da fortaleza */
  city: ['swordsman', 'spearman', 'swordsman', 'archer', 'spearman', 'swordsman', 'archer', 'spearman', 'swordsman'] as SoldierKind[],
  keep: ['swordsman', 'swordsman', 'spearman', 'spearman', 'archer', 'archer', 'swordsman', 'archer'] as SoldierKind[],
  /** o defensor sai do posto contra quem chega a esta distância e volta além do limite */
  guardR: 40,
  leash: 72,
  /** os últimos (≤ yieldAt) se rendem quando o reino domina o lugar (≥ `holdN` soldados a até 60 m) */
  yieldAt: 2,
  holdN: 3,
  /** arsenal do Porto do Falcão: navios tomados na rendição (além dos que sobrarem da batalha) */
  arsenal: [
    { cls: 'galleon' as ShipClass, name: 'Falcão Tomado' },
    { cls: 'nau' as ShipClass, name: 'Vento dos Canais' },
    { cls: 'nau' as ShipClass, name: 'Maré Bordô' },
  ],
  /** Almirantado do Falcão: vantagem marítima depois da vitória */
  admiralty: { reloadK: 0.8, speedK: 1.12, trade: 1.2, tribute: 90, every: 60 },
  /** cofre do rei do falcão (moedas, uma única vez) */
  reward: 2500,
};

export const ISLE_TEXT = {
  voyage: 'A frota do reino passa o estreito: mar aberto à frente e, no horizonte, a Ilha do Falcão',
  seaTitle: 'A Batalha do Mar Aberto',
  sea: [
    'Do outro lado do estreito, a marinha de guerra do falcão espera em linha diante da ilha: dois galeões, duas naus e caravelas — a frota que o almirante deixou em casa.',
    'Leve os navios de guerra ao combate. A capitânia, com as tropas e os cavalos, fica atrás da linha até o mar estar limpo.',
  ],
  struck: (n: string) => `${n} arriou a bandeira e ancorou diante da corrente`,
  chainTitle: 'A Corrente das Torres',
  chain: [
    'A frota do falcão foi batida. Os que arriaram a bandeira esperam ancorados — serão presas do reino.',
    'Na boca do Canal Grande, duas torres seguram uma corrente de ferro que fecha o caminho ao Porto do Falcão. Bombardeie as torres com os navios de guerra (selecione um navio e toque numa torre).',
  ],
  chainDown: 'As duas torres caíram: a corrente afunda e o Canal Grande está aberto',
  assaultTitle: 'O Bairro do Castelo',
  assault: [
    'O caminho ao porto está livre. O Bairro do Castelo fica na margem nordeste da bacia, sob a colina da fortaleza.',
    'Desembarque as tropas e os cavalos ali (navio selecionado → toque na margem) e tome o bairro.',
  ],
  keepTitle: 'A Fortaleza do Rei',
  keep: [
    'O bairro caiu e seus defensores largaram as armas. No alto da colina, a guarda do rei ainda resiste.',
    'Suba à fortaleza e vença a guarda pessoal: o rei do falcão não tem mais para onde fugir.',
  ],
  wonTitle: 'A Ilha do Falcão',
  won: [
    'A guarda do rei largou as armas. O irmão de Ravian, sem frota e sem porto, manda abrir os portões e se rende ao reino.',
    'A Ilha do Falcão passa a ser território do reino. Os navios do falcão — os que arriaram a bandeira e os do arsenal — juntam-se à frota.',
  ],
  admiraltyTitle: 'O Almirantado do Falcão',
  admiralty: [
    'Os canhoneiros veteranos do falcão juram lealdade ao reino e passam a servir nos navios de guerra: as baterias recarregam mais depressa.',
    'Os pilotos dos canais ensinam as correntes do mar: todos os navios do reino ficam mais velozes.',
    'A rota do falcão, que ligava a ilha aos portos do mar aberto, agora leva as mercadorias do reino — e a ilha paga tributo à coroa.',
  ],
};

/** aparência das presas: o casco bordô do falcão com as cores do reino no mastro (facção do reino) */
const PRIZE_LOOK: Faction = { ...FALCON_LOOK, id: 'kingdom', name: 'Presas do Reino' };

type Role = 'city' | 'keep';
const _v = new THREE.Vector3();

export class IsleWar {
  stage: Stage = 'off';
  readonly town: FalconTown;
  /** marinha do falcão (mar aberto + porto) */
  readonly enemy: { ship: Ship; harbor: boolean; px: number; pz: number; backT: number }[] = [];
  private garrison = new Map<Soldier, { role: Role; post: THREE.Vector3 }>();
  captives = 0;
  sailT = 0;
  private checkT = 0;
  private tributeT = 0;
  private pendingCard: { title: string; lines: string[] } | null = null;
  private shown: string[] = [];
  /** o arsenal já foi entregue (uma única vez) */
  private prized = false;

  constructor(private g: Game) {
    this.town = new FalconTown(g);
  }
  /** cena física (sempre montada; a área só abre no capítulo) */
  build() {
    this.town.build();
    for (const t of this.town.towers) {
      t.hp = t.maxHp = ISLE.tower.hp;
      t.onRuin = () => this.towerDown();
    }
    this.town.setChain(true, true);
  }
  get active() {
    return this.stage !== 'off';
  }
  private get cc() {
    return this.g.campaign.captive;
  }
  private get fleet() {
    return this.g.campaign.fleet;
  }

  // ======================================================================== partida
  /** a frota parte: o estreito abre e todos navegam até a reunião depois dele */
  depart(flag: Ship) {
    const g = this.g;
    g.openFalcon(false);
    const m = ISLE.muster;
    flag.goTo(m.x, m.z, undefined, 14);
    this.g.campaign.sea.warships().forEach((s, i) => {
      const a = (i / 6) * Math.PI * 2;
      if (s.ai) s.ai.order = { kind: 'hold' };
      s.goTo(m.x + 30 + Math.cos(a) * 26, m.z + Math.sin(a) * 26, undefined, 14);
    });
  }
  /** o capítulo começa (fim da Coroa Cativa): a frota do falcão já espera no mar aberto */
  begin() {
    if (this.active) return;
    this.stage = 'sea';
    this.restoreVoyage();
    this.spawnFleet();
    void this.spawnGarrison();
    this.attachFlag();
    this.g.kc.toasts.say(ISLE_TEXT.voyage, 'ship', true);
    this.card(ISLE_TEXT.seaTitle, ISLE_TEXT.sea);
    this.g.saves.save();
  }

  /**
   * Salvamento da versão anterior (a frota "sumia no horizonte" e ficava guardada): os navios de guerra e
   * suas tripulações voltam no mar aberto, depois do estreito.
   */
  private restoreVoyage() {
    const g = this.g, sea = g.campaign.sea, m = ISLE.muster;
    if (!sea.voyageFleet.length) return;
    g.openFalcon(false);
    sea.voyageFleet.forEach((v, i) => {
      const cls = v.cls as ShipClass;
      const a = (i / Math.max(1, sea.voyageFleet.length)) * Math.PI * 2;
      const ok = g.naval.nav.nearestOk(m.x + 30 + Math.cos(a) * 26, m.z + Math.sin(a) * 26, SHIP_SPECS[cls], 60);
      if (!ok) return;
      const s = g.naval.spawn(cls, 'kingdom', ok.x, ok.y, Math.PI / 2, v.name);
      s.hp = s.spec.hp * v.hp;
      g.kc.recruit.fleet.push(s);
      s.root.updateMatrixWorld(true);
      v.crew.slice(0, s.model.slots.length).forEach((c, k) => {
        if (c.kind === 'worker') return;
        const u = g.units.spawnSoldier(c.kind as SoldierKind, s.x, s.z, c.name, 'kingdom', c.v as CharacterVariant | undefined);
        u.combat = g.combat;
        const sl = s.model.slots[k];
        u.carrier = { obj: s.root, local: sl.pos.clone(), yaw: sl.yaw };
        s.aboard.push({ unit: u, slot: k });
      });
    });
    sea.voyageFleet = [];
  }

  /** capitânia sob o comando do jogador (mesmo painel dos barcos), cavalos saem pela rampa */
  private attachFlag() {
    const f = this.cc.flag;
    if (!f || !f.ship.alive) return;
    const fl = this.fleet;
    if (!fl.extra.includes(f.ship)) fl.extra.push(f.ship);
    f.ship.minHp = f.ship.spec.hp * 0.3;
    fl.extraAboard = (s) => (s === f.ship ? [...this.cc.aboardHorse.values()] : []);
    fl.landHook = (s, p) => {
      if (!isCcShip(s.spec.cls)) return null;
      const b = this.cc.shoreBerth(s, p);
      if (!b) return null;
      return { site: { anchor: b.ap, beach: new THREE.Vector2(b.tip.x, b.tip.z), facing: b.h }, berth: { x: b.x, z: b.z, h: b.h, side: b.side } };
    };
    fl.onLanding = (op) => this.wireLanding(op);
    fl.pickLand = (ray) => this.pickTower(ray);
  }
  private wireLanding(op: LandingOp) {
    const f = this.cc.flag;
    if (!f || op.ship !== f.ship) return;
    const horses = this.cc.aboardHorse;
    op.extra = [...horses.values()];
    op.onRelease = (u) => {
      for (const [k, h] of horses) if (h === u) horses.delete(k);
    };
  }
  private pickTower(ray: THREE.Ray): Target | null {
    if (this.stage !== 'chain') return null;
    for (const t of this.town.towers) {
      if (!t.alive) continue;
      const c = t.aimPoint(_v);
      const box = new THREE.Box3(new THREE.Vector3(t.x - t.radius - 2, t.y - 1, t.z - t.radius - 2), new THREE.Vector3(t.x + t.radius + 2, t.y + t.top + 2, t.z + t.radius + 2));
      if (ray.intersectsBox(box)) return t;
      void c;
    }
    return null;
  }

  // ======================================================================== frota do falcão
  private spawnFleet(hp?: { name: string; x: number; z: number; h: number; hp: number; struck: boolean; harbor: boolean; cls: string }[]) {
    const g = this.g;
    const list = hp ?? [
      ...ISLE.fleet.map((e) => ({ ...e, h: -Math.PI / 2, hp: SHIP_SPECS[e.cls].hp, struck: false, harbor: false })),
      ...ISLE.harbor.map((e) => ({ ...e, h: Math.PI / 2, hp: SHIP_SPECS[e.cls].hp, struck: false, harbor: true })),
    ];
    for (const e of list) {
      const sp = SHIP_SPECS[e.cls as ShipClass];
      const ok = g.naval.nav.nearestOk(e.x, e.z, sp, 40);
      const s = g.naval.spawn(e.cls as ShipClass, 'invaders', ok?.x ?? e.x, ok?.y ?? e.z, e.h, e.name, FALCON_LOOK);
      s.hp = e.hp;
      s.struck = e.struck;
      if (e.struck) s.minHp = Math.max(1, s.hp);
      const ai = new ShipAI(s, g.naval);
      ai.retreatAt = ISLE.retreatAt;
      ai.home.set(ISLE.struckAt.x, ISLE.struckAt.z);
      ai.order = { kind: 'hold' };
      s.ai = ai;
      s.reloadK = ISLE.reloadK;
      this.enemy.push({ ship: s, harbor: e.harbor, px: ok?.x ?? e.x, pz: ok?.y ?? e.z, backT: 0 });
    }
  }
  private tickFleet(dt: number) {
    const kingdom = this.g.naval.ships.filter((s) => s.alive && s.faction === 'kingdom' && !s.struck);
    for (const e of this.enemy) {
      const s = e.ship, ai = s.ai;
      if (!s.alive || !ai) continue;
      if (s.struck) {
        ai.order = { kind: 'hold' };
        continue;
      }
      // em retirada: chegando diante da corrente, arria a bandeira (presa do reino)
      if (ai.order.kind === 'retreat') {
        if (Math.hypot(s.x - ISLE.struckAt.x, s.z - ISLE.struckAt.z) < 40 || (!s.navigating && s.speed < 0.3)) {
          s.struck = true;
          s.minHp = Math.max(1, s.hp); // bandeira arriada: o fogo e as balas perdidas não a afundam (é presa)
          s.stopNav();
          ai.order = { kind: 'hold' };
          this.g.kc.toasts.say(ISLE_TEXT.struck(s.name), 'ship');
        }
      } else if (ai.order.kind === 'engage') {
        // guarda da ilha: não persegue até a baía do reino
        if (s.x < ISLE.leashX || Math.hypot(s.x - e.px, s.z - e.pz) > ISLE.leashR) {
          s.stopNav(); // a rota da perseguição seguiria até a baía
          ai.order = { kind: 'move', x: e.px, z: e.pz };
          e.backT = 0;
        }
      } else if (ai.order.kind === 'move') {
        e.backT += dt;
        if (Math.hypot(s.x - e.px, s.z - e.pz) < 30 || (e.backT > 8 && !s.navigating && s.speed < 0.3) || e.backT > 120) ai.order = { kind: 'hold' };
      } else if (ai.order.kind === 'hold') {
        // os do porto só saem quando a corrente cai
        if (e.harbor && this.town.chain > 0.5) continue;
        // inimigo nas águas da ilha (a leste do estreito) perto do posto deste navio
        const near = kingdom.some((k) => k.x > ISLE.leashX && Math.hypot(k.x - e.px, k.z - e.pz) < ISLE.aggroR);
        if (near) ai.order = { kind: 'engage' };
      }
      ai.update(dt);
    }
    for (let i = this.enemy.length - 1; i >= 0; i--) if (this.enemy[i].ship.state === 'sunk') this.enemy.splice(i, 1);
  }
  private fighting(harbor: boolean) {
    return this.enemy.filter((e) => e.harbor === harbor && e.ship.alive && !e.ship.struck);
  }

  // ======================================================================== torres
  private tickTowers(dt: number) {
    const T = ISLE.tower, naval = this.g.naval;
    for (const t of this.town.towers) {
      if (!t.alive) continue;
      t.fireT -= dt;
      if (t.fireT > 0) continue;
      let best: Ship | null = null, bd = T.range;
      for (const s of naval.ships) {
        if (!s.alive || s.faction !== 'kingdom' || s.struck) continue;
        const d = Math.hypot(s.x - t.x, s.z - t.z);
        if (d < bd) (bd = d), (best = s);
      }
      if (!best) {
        t.fireT = 1;
        continue;
      }
      t.fireT = T.reload * (0.85 + Math.random() * 0.3);
      // dois canhões nas ameias, com antecipação do movimento do alvo
      for (let k = 0; k < 2; k++) {
        const lead = bd / 58;
        const aim = new THREE.Vector3(best.x + Math.sin(best.heading) * best.speed * lead + (Math.random() - 0.5) * 3, 1.4, best.z + Math.cos(best.heading) * best.speed * lead + (Math.random() - 0.5) * 3);
        const mz = t.muzzle(aim);
        mz.x += (k - 0.5) * 2.4;
        naval.shoreCannon(mz, aim, T.dmg, T.cal);
      }
    }
    // navios de guerra do reino: fogo oportunista também nas torres ao alcance
    for (const s of this.g.campaign.sea.warships()) {
      const ai = s.ai;
      if (ai && !ai.landFire) ai.landFire = () => this.town.towers.filter((t) => t.alive) as Target[];
    }
  }
  private towerDown() {
    const other = this.town.towers.find((t) => t.alive);
    if (other) {
      this.g.kc.toasts.say('Uma das torres da corrente desabou!', 'cannon', true);
      // quem bombardeava a torre caída passa à outra
      for (const s of this.g.naval.ships)
        if (s.alive && s.faction === 'kingdom' && s.ai?.order.kind === 'bombard' && !s.ai.order.target()) this.fleet.bombard(s, other);
      return;
    }
    this.town.setChain(false);
    this.g.kc.toasts.say(ISLE_TEXT.chainDown, 'anchor', true);
  }

  // ======================================================================== guarnição
  private async spawnGarrison(saved?: { k: string; v: string; hp: number; x: number; z: number; role: Role; px: number; pz: number }[]) {
    if (!(await this.cc.ensure())) return;
    const g = this.g, posts = this.town.posts;
    const make = (k: SoldierKind, v: CharacterVariant, x: number, z: number, role: Role, post: THREE.Vector3) => {
      const name = role === 'keep' ? 'Guarda do rei' : v === 'cc_infantaria' ? 'Infantaria do falcão' : 'Marinheira do falcão';
      const s = g.units.spawnSoldier(k, x, z, name, 'invaders', v);
      s.combat = g.combat;
      s.ai = true;
      s.stat.dmg *= CAPTIVE.invDmg;
      s.hp = s.maxHp = s.maxHp * CAPTIVE.invHp * (role === 'keep' ? 1.08 : 1);
      if (k === 'swordsman' && v === 'cc_infantaria') s.avatar.equip('shield', 'falconShield', 'leftArm');
      const fl = s as unknown as { quest?: boolean; noRaze?: boolean; settled?: boolean };
      fl.quest = true;
      fl.noRaze = true;
      fl.settled = true;
      s.hold = post.clone();
      this.garrison.set(s, { role, post: post.clone() });
      return s;
    };
    if (saved) {
      for (const e of saved) {
        const q = g.nav.nearestFree(e.x, e.z, 8) ?? new THREE.Vector2(e.x, e.z);
        const s = make(e.k as SoldierKind, e.v as CharacterVariant, q.x, q.y, e.role, new THREE.Vector3(e.px, 0, e.pz));
        s.hp = e.hp;
      }
      return;
    }
    const put = (list: SoldierKind[], P: THREE.Vector3[], role: Role) =>
      list.forEach((k, i) => {
        const p = P[i % P.length];
        if (!p) return;
        const a = i * 2.39, r = 1.5 + (i % 3) * 1.2;
        const q = g.nav.nearestFree(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 6) ?? new THREE.Vector2(p.x, p.z);
        const v: CharacterVariant = k === 'archer' ? 'cc_marinheira' : 'cc_infantaria';
        make(k, v, q.x, q.y, role, new THREE.Vector3(q.x, 0, q.y));
      });
    put(ISLE.city, posts.city, 'city');
    put(ISLE.keep, posts.keep, 'keep');
  }
  private alive(role?: Role) {
    const out: Soldier[] = [];
    for (const [s, e] of this.garrison) {
      if (s.dead) {
        this.garrison.delete(s);
        continue;
      }
      if (!role || e.role === role) out.push(s);
    }
    return out;
  }
  private kingdomSoldiers() {
    return this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && !u.transfer) as Soldier[];
  }
  /** defensores: saem do posto contra quem chega perto e voltam além do limite */
  private guard() {
    const king = this.kingdomSoldiers();
    for (const [s, e] of this.garrison) {
      if (s.dead) continue;
      const fromPost = Math.hypot(s.pos.x - e.post.x, s.pos.z - e.post.z);
      if (s.target && fromPost > ISLE.leash) {
        s.target = null;
        s.march = null;
        s.moveTo(e.post.x, e.post.z, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
        continue;
      }
      if (s.target) continue;
      let best: Unit | null = null, bd = ISLE.guardR;
      for (const u of king) {
        const d = Math.hypot(u.pos.x - e.post.x, u.pos.z - e.post.z);
        if (d < bd) (bd = d), (best = u);
      }
      if (best) s.target = best;
    }
  }
  private kingdomNear(x: number, z: number, r: number) {
    return this.kingdomSoldiers().filter((u) => Math.hypot(u.pos.x - x, u.pos.z - z) < r).length;
  }
  /** os últimos largam as armas e são levados presos ao cais do Porto do Falcão */
  private yieldRole(role: Role) {
    const H = FALCON.harbor;
    for (const s of this.alive(role)) {
      this.garrison.delete(s);
      this.captives++;
      s.faction = 'wind';
      s.target = null;
      s.hold = null;
      s.march = null;
      (s as unknown as { ai: boolean }).ai = false;
      s.avatar.equip('main', null, 'rightFist');
      s.avatar.equip('shield', null, 'leftArm');
      s.avatar.unequipBow();
      const gone = () => {
        if (!s.dead) this.g.units.remove(s);
      };
      const q = this.g.nav.nearestFree(H.x + 40 + (Math.random() - 0.5) * 8, H.z - 30 + (Math.random() - 0.5) * 8, 10);
      if (!q || !s.moveTo(q.x, q.y, gone, { clip: 'walk', speed: BALANCE.walkSpeed })) gone();
    }
  }
  private center(role: Role) {
    const P = role === 'keep' ? this.town.posts.keep : this.town.posts.city;
    const c = new THREE.Vector3();
    for (const p of P) c.add(p);
    return P.length ? c.multiplyScalar(1 / P.length) : new THREE.Vector3(FALCON.fortress.x, 0, FALCON.fortress.z);
  }

  // ======================================================================== quadro
  update(dt: number) {
    if (!this.active) return;
    this.town.update(dt);
    if (this.stage === 'won') {
      this.tickAdmiralty(dt);
      return;
    }
    if (this.cc.flag && !this.fleet.extra.includes(this.cc.flag.ship)) this.attachFlag();
    this.tickFleet(dt);
    this.tickTowers(dt);
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = 0.5;
    this.guard();
    if (this.pendingCard && !this.g.campaign.hasModal) {
      const c = this.pendingCard;
      this.pendingCard = null;
      this.card(c.title, c.lines);
    }
    if (this.stage === 'sea' && !this.fighting(false).length) this.goStage('chain', ISLE_TEXT.chainTitle, ISLE_TEXT.chain);
    if (this.stage === 'chain' && this.town.towers.every((t) => !t.alive)) this.goStage('assault', ISLE_TEXT.assaultTitle, ISLE_TEXT.assault);
    if (this.stage === 'assault') {
      const c = this.center('city'), left = this.alive('city');
      if (left.length <= ISLE.yieldAt && this.kingdomNear(c.x, c.z, 70) >= ISLE.holdN) {
        this.yieldRole('city');
        this.goStage('keep', ISLE_TEXT.keepTitle, ISLE_TEXT.keep);
      }
    }
    if (this.stage === 'keep') {
      const c = this.center('keep'), left = this.alive('keep');
      if (left.length <= ISLE.yieldAt && this.kingdomNear(c.x, c.z, 60) >= ISLE.holdN) this.victory();
    }
    this.g.campaign.refreshTracker();
  }
  private goStage(st: Stage, title: string, lines: string[]) {
    if (this.stage === st) return;
    this.stage = st;
    this.card(title, lines);
    this.g.sfx.chime?.();
    this.g.saves.save();
  }

  // ======================================================================== vitória
  private victory() {
    if (this.stage === 'won') return;
    this.yieldRole('keep');
    this.yieldRole('city');
    this.stage = 'won';
    const g = this.g;
    // presas: os que arriaram a bandeira e os que ainda estão no porto
    const prizes: Ship[] = [];
    for (const e of this.enemy) {
      const s = e.ship;
      if (!s.alive) continue;
      this.toKingdom(s, s.name);
      prizes.push(s);
    }
    this.enemy.length = 0;
    if (!this.prized) {
      this.prized = true;
      const H = FALCON.harbor;
      ISLE.arsenal.forEach((a, i) => {
        const ang = Math.PI * 0.2 + i * 1.9;
        const ok = g.naval.nav.nearestOk(H.x + Math.sin(ang) * 22, H.z + Math.cos(ang) * 22, SHIP_SPECS[a.cls], 40);
        if (!ok) return;
        const s = g.naval.spawn(a.cls, 'kingdom', ok.x, ok.y, ang + Math.PI, a.name, PRIZE_LOOK);
        this.toKingdom(s, a.name);
        prizes.push(s);
      });
      g.kc.economy.coins += ISLE.reward;
      g.kc.economy.changed();
      g.kc.market.tradeBonus *= ISLE.admiralty.trade;
    }
    this.applyAdmiralty();
    g.campaign.fog.reveal(FALCON.harbor.x, FALCON.harbor.z, 260);
    g.sfx.chime?.();
    const n = prizes.length;
    this.card(ISLE_TEXT.wonTitle, [...ISLE_TEXT.won, `Presas: ${n} navios. Cofre do rei: +${ISLE.reward.toLocaleString('pt-BR')} moedas. Prisioneiros: ${this.captives}.`], () =>
      this.card(ISLE_TEXT.admiraltyTitle, [...ISLE_TEXT.admiralty, `Recarga dos canhões −${Math.round((1 - ISLE.admiralty.reloadK) * 100)} % · velocidade +${Math.round((ISLE.admiralty.speedK - 1) * 100)} % · exportações +${Math.round((ISLE.admiralty.trade - 1) * 100)} % · tributo de ${ISLE.admiralty.tribute} moedas por minuto.`]),
    );
    g.saves.save();
  }
  /** navio do falcão passa à frota do reino (casco bordô, comando do jogador) */
  private toKingdom(s: Ship, name: string) {
    s.factionDef = PRIZE_LOOK;
    s.struck = false;
    s.minHp = 0;
    s.ai = null;
    s.stopNav();
    s.name = this.fleet.ships().some((o) => o.name === name) ? `${name} II` : name;
    const f = this.g.kc.recruit.fleet;
    if (!f.includes(s)) f.push(s);
  }
  /** canhoneiros veteranos e pilotos dos canais em todos os navios do reino (inclusive os novos) */
  private applyAdmiralty() {
    const A = ISLE.admiralty;
    for (const s of this.g.naval.ships)
      if (s.faction === 'kingdom') {
        s.reloadK = A.reloadK;
        s.speedK = A.speedK;
      }
  }
  private tickAdmiralty(dt: number) {
    this.tributeT += dt;
    if (this.tributeT >= ISLE.admiralty.every) {
      this.tributeT = 0;
      this.g.kc.economy.coins += ISLE.admiralty.tribute;
      this.g.kc.economy.changed();
      this.g.kc.toasts.say(`Tributo da Ilha do Falcão: +${ISLE.admiralty.tribute} moedas`, 'coins');
    }
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 2;
      this.applyAdmiralty();
    }
  }

  // ======================================================================== interface
  private card(title: string, lines: string[], after?: () => void) {
    if (this.g.campaign.hasModal) {
      if (!this.shown.includes(title)) this.pendingCard = { title, lines };
      return;
    }
    if (this.shown.includes(title)) return after?.();
    this.shown.push(title);
    const n = el('div', 'ccard', `<div class="cart"><img src="campaign/cc_frota.jpg" alt=""></div><div class="cinfo"><small>A Ilha do Falcão</small><h2>${title}</h2>${lines.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    const close = this.g.campaign.open(n, after);
    const b = el('button', 'tbtn primary', 'Continuar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
  }
  track(): [string, { text: string; done: boolean }[]] | null {
    if (!this.active) return null;
    const out: { text: string; done: boolean }[] = [];
    const sea = this.fighting(false).length, struck = this.enemy.filter((e) => e.ship.alive && e.ship.struck).length;
    if (this.stage === 'won') return [ISLE_TEXT.wonTitle, [{ text: 'A Ilha do Falcão é território do reino — Almirantado do Falcão ativo', done: true }]];
    out.push({ text: sea ? `Vença a frota do falcão no mar aberto (${sea} navios)` : 'Frota do falcão batida no mar aberto', done: !sea });
    if (struck) out.push({ text: `Navios que arriaram a bandeira: ${struck}`, done: true });
    if (this.stage !== 'sea') {
      const up = this.town.towers.filter((t) => t.alive);
      out.push({ text: up.length ? `Bombardeie as torres da corrente (${up.map((t) => `${Math.round((t.hp / t.maxHp) * 100)} %`).join(' · ')})` : 'A corrente caiu: Canal Grande aberto', done: !up.length });
    }
    if (this.stage === 'assault' || this.stage === 'keep') {
      const port = this.fighting(true).length;
      if (port) out.push({ text: `Caravelas do porto: ${port}`, done: false });
      out.push({ text: this.stage === 'assault' ? `Tome o Bairro do Castelo (defensores: ${this.alive('city').length})` : 'Bairro do Castelo tomado', done: this.stage === 'keep' });
      if (this.stage === 'keep') out.push({ text: `Tome a fortaleza do rei (guarda: ${this.alive('keep').length})`, done: false });
    }
    const f = this.cc.flag;
    if (f?.ship.alive) out.push({ text: `Capitânia: ${f.ship.aboard.length} tropas, ${this.cc.aboardHorse.size} cavalos a bordo`, done: false });
    return [this.stage === 'sea' ? ISLE_TEXT.seaTitle : this.stage === 'chain' ? ISLE_TEXT.chainTitle : this.stage === 'assault' ? ISLE_TEXT.assaultTitle : ISLE_TEXT.keepTitle, out];
  }

  // ======================================================================== salvamento
  serialize() {
    if (!this.active) return undefined;
    const r1 = (v: number) => Math.round(v * 10) / 10;
    return {
      stage: this.stage,
      enemy: this.enemy.filter((e) => e.ship.alive).map((e) => ({ cls: e.ship.spec.cls, name: e.ship.name, x: r1(e.ship.x), z: r1(e.ship.z), h: Math.round(e.ship.heading * 1000) / 1000, hp: Math.round(e.ship.hp), struck: e.ship.struck, harbor: e.harbor })),
      towers: this.town.towers.map((t) => Math.round(t.hp)),
      garrison: [...this.garrison].filter(([s]) => !s.dead).map(([s, e]) => ({ k: s.kind, v: s.avatar.variant ?? 'cc_infantaria', hp: Math.round(s.hp), x: r1(s.pos.x), z: r1(s.pos.z), role: e.role, px: r1(e.post.x), pz: r1(e.post.z) })),
      captives: this.captives,
      shown: this.shown,
      prized: this.prized,
    };
  }
  load(d: ReturnType<IsleWar['serialize']>) {
    if (!d) return;
    this.stage = d.stage;
    this.captives = d.captives ?? 0;
    this.shown = d.shown ?? [];
    this.prized = !!d.prized;
    this.g.openFalcon(false);
    d.towers.forEach((hp, i) => {
      const t = this.town.towers[i];
      if (!t) return;
      t.hp = hp;
      if (hp <= 0) t.ruin(true);
    });
    if (this.town.towers.every((t) => !t.alive)) this.town.setChain(false, true);
    if (this.stage === 'won') {
      this.applyAdmiralty();
      return;
    }
    this.spawnFleet(d.enemy);
    void this.spawnGarrison(d.garrison);
  }
  // ======================================================================== testes (`__game.campaign.isle`)
  /**
   * Teste do capítulo (campanha ativa, ex.: `?travessia`): frota de guerra completa com tropas já depois
   * do estreito e a frota do falcão no mar aberto.
   */
  async testFleet(troops = 8) {
    const g = this.g;
    if (!g.campaign.active || this.active) return false;
    if (!(await this.cc.ensure())) return false;
    const kinds = ['swordsman', 'spearman', 'archer', 'swordsman'];
    const crew = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: kinds[i % kinds.length], name: `Soldado ${i + 1}` }));
    g.campaign.sea.voyageFleet = [
      { cls: 'galleon', name: 'Galeão Real', hp: 1, crew: crew(troops) },
      { cls: 'nau', name: 'Nau Serra', hp: 1, crew: crew(troops) },
      { cls: 'nau', name: 'Nau Areia', hp: 1, crew: crew(troops) },
      { cls: 'caravel', name: 'Caravela Pinho', hp: 1, crew: [] },
      { cls: 'caravel', name: 'Caravela Vento', hp: 1, crew: [] },
    ];
    g.campaign.sea.powder = true;
    this.begin();
    g.rts.target.set(ISLE.muster.x + 40, 0, ISLE.muster.z);
    return true;
  }
  /** pula para uma etapa (só testes): 'chain' afunda a frota, 'assault' derruba as torres */
  skip(to: 'chain' | 'assault' | 'keep') {
    if (to === 'chain' || to === 'assault' || to === 'keep') for (const e of this.enemy) if (!e.harbor && e.ship.alive) e.ship.hit(1e5, new THREE.Vector3(e.ship.x, 0, e.ship.z));
    if (to === 'assault' || to === 'keep') for (const t of this.town.towers) t.ruin();
    if (to === 'keep') for (const s of this.alive('city')) s.die();
  }
}
