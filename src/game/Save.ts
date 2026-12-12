import type { CharacterVariant } from '../units/CharacterAssets';
import { IN_FALCON } from '../world/Region';
import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Worker } from '../units/Worker';
import type { Soldier, SoldierKind } from '../units/Soldier';
import { Rider, MountedKind } from '../units/Cavalry';
import type { BuildingId } from '../buildings/BuildingTypes';
import { FarmerBehavior } from '../farm/Farmer';
import { ShepherdRole } from '../animals/Shepherd';
import { BuilderRole } from '../units/Builder';
import { PorterRole } from './Trade';
import { SmithRole } from './KingdomController';
import type { CropId } from '../farm/CropTypes';
import { isKitShip, type ShipClass } from '../naval/ShipTypes';
import { UNIT_SPECS, RecruitKind, type BuildClass } from './Recruit';

/** variantes de soldado gravadas no salvamento (leais de Branor); as demais seguem o padrão da classe */
const KEEP_VARIANT = new Set<CharacterVariant>(['leal_a', 'leal_b']);

/** chave do salvamento: o modo de teste e os testes da travessia e da invasão da ilha têm a sua (não tocam no jogo do jogador) */
export function saveKey() {
  return homeSaveKey() + (IN_FALCON ? '.falcao' : '');
}
/** jogo salvo do reino (na região do Falcão, de onde vem a expedição) */
export function homeSaveKey() {
  const q = location.search;
  return 'rts-medieval.save.v1' + ((window as unknown as { __SANDBOX?: boolean }).__SANDBOX || q.includes('teste') ? '.teste' : q.includes('travessia') ? '.travessia' : q.includes('invasao') ? '.invasao' : '');
}
const KEY = saveKey();
const LOAD_FLAG = 'rts-medieval.loadOnStart';

interface SaveData {
  v: 1;
  time: number;
  economy: ReturnType<Game['economy']['serialize']>;
  market: ReturnType<Game['kc']['market']['serialize']>;
  kingdom: ReturnType<Game['kc']['kingdom']['serialize']>;
  felled: number[];
  buildings: { id: BuildingId; x: number; z: number; y: number; yaw: number; state: string; progress: number; delivered: number; prep: number; hp: number; rubble?: number }[];
  workers: { name: string; v: string; x: number; z: number; role: string; dep?: number; field?: number; herd?: number; bld?: number; quota?: number | null }[];
  soldiers: { kind: SoldierKind; name: string; x: number; z: number; hp: number; v?: string; storm?: { gear?: Soldier['gear']; blade?: number } }[];
  riders: { kind: MountedKind; name: string; x: number; z: number; hp: number }[];
  packHorses: number;
  queues: { at: 'barracks' | 'stable'; kind: RecruitKind; paid: number }[];
  fields: { crop: CropId; cx: number; cz: number; g: number; planted: boolean; fertility: number; level?: number; boost?: number; /** lavoura em plantio: fração das covas já plantadas */ sowing?: number }[];
  herds: { x: number; z: number; n: number; level?: number; improve?: number; health?: number }[];
  trader: { state: string; timer: number; voyages: number; lastSale: number };
  fleet: { cls: ShipClass; x: number; z: number; h: number; hp: number; name: string }[];
  shipyard: { cls: ShipClass; t: number }[];
  /** arco 1 (opcional: jogos salvos antes do arco carregam sem ele) */
  storm?: ReturnType<Game['storm']['serialize']>;
  /** campanha A Coroa da Serra (null = jogo livre) */
  campaign?: ReturnType<Game['campaign']['serialize']>;
  logistics?: ReturnType<Game['campaign']['logistics']['serialize']>;
  fleetAboard?: ReturnType<Game['campaign']['fleet']['serialize']>;
  /** heróis liberados (Kael) */
  heroes?: ReturnType<Game['heroes']['serialize']>;
  forestWolves?: ReturnType<Game['forestWolves']['serialize']>;
  /** País do Vento: estoques, caixa e consumo (a população é recriada) */
  wind?: ReturnType<NonNullable<Game['windPeople']>['serialize']>;
  /** papel da partida e aventura de Arven (ausente nos jogos antigos = Rei) */
  adventure?: ReturnType<Game['adventure']['serialize']>;
  /** Reino do Falcão: maré, expedição, barcos locais */
  realm?: ReturnType<NonNullable<Game['realm']>['serialize']>;
  fog?: string;
  /** Reinos Rivais: estado dos dois reinos do computador e catapultas do jogador */
  rivals?: ReturnType<NonNullable<Game['rivals']>['serialize']>;
  catapults?: ReturnType<Game['catapults']['serialize']>;
}

/**
 * Salvamento/carregamento no armazenamento local do navegador. Carregar recarrega a página e
 * aplica o jogo salvo sobre o mundo recém-gerado (o mapa é determinístico).
 */
export class SaveSystem {
  /** há um jogo salvo para aplicar neste carregamento */
  pending = false;
  constructor(private g: Game) {
    // carregamento pendente (pedido antes de recarregar a página)
    let flag = false;
    try {
      flag = sessionStorage.getItem(LOAD_FLAG) === '1';
      sessionStorage.removeItem(LOAD_FLAG);
    } catch {
      /* sem armazenamento */
    }
    // Reino do Falcão: a região sempre continua do próprio salvamento (a chegada só acontece uma vez)
    if (IN_FALCON && this.hasSave()) flag = true;
    this.pending = flag && this.hasSave();
    if (flag) queueMicrotask(() => this.apply());
  }

  hasSave() {
    try {
      return !!localStorage.getItem(KEY);
    } catch {
      return false;
    }
  }

  save() {
    const g = this.g, kc = g.kc;
    // o ferreiro é um morador com ofício fixo (staff): é salvo e volta à forja no carregamento
    const workers = kc.workers().filter((w) => !w.staff || w.role instanceof SmithRole);
    const fields = g.farm.fields.filter((f) => !f.foreign);
    const blds = kc.buildings.buildings.filter((b) => b.spec.id !== 'port');
    const deposits = g.deposits.deposits;
    // figurantes das missões (guarda da enseada, colonos, rebanho do curral) ficam por conta da aventura
    const quest = (o: unknown) => !!(o as { quest?: boolean }).quest;
    const herds = g.herds.filter((h) => !quest(h));
    const data: SaveData = {
      v: 1,
      time: Date.now(),
      economy: kc.economy.serialize(),
      market: kc.market.serialize(),
      kingdom: kc.kingdom.serialize(),
      felled: [...g.work.fallen.keys()],
      buildings: blds.map((b) => ({ id: b.spec.id, x: b.pos.x, z: b.pos.z, y: b.pos.y, yaw: b.yaw, state: b.state, progress: b.progress, delivered: b.delivered, prep: b.prep, hp: b.hp, rubble: b.rubble })),
      workers: workers.map((w) => {
          const r = w.role as unknown;
          // reservados (imigrantes a bordo, recrutas na fila, carpinteiros do estaleiro): voltam disponíveis no Porto
          // — as filas não são salvas, mas a pessoa não pode sumir da população
          if (w.reserved || w.carrier || w.transfer) {
            const gate = kc.buildings.port.gate;
            return { name: w.name, v: w.avatar.variant, x: gate.x, z: gate.z, role: 'idle' };
          }
          const base = { name: w.name, v: w.avatar.variant, x: w.pos.x, z: w.pos.z };
          if (r instanceof SmithRole) return { ...base, role: 'smith', bld: blds.indexOf(r.b) };
          if (w.farmer) return { ...base, role: 'farmer', field: fields.indexOf(w.farmer.field) };
          if (r instanceof ShepherdRole) return { ...base, role: 'shepherd', herd: herds.indexOf(r.herd) };
          if (r instanceof BuilderRole) return { ...base, role: 'builder', bld: blds.indexOf(r.b) };
          if (r instanceof PorterRole) return { ...base, role: 'idle' };
          if (w.job) {
            const dep = (w as unknown as { deposit: { kind: string } | null }).deposit;
            return { ...base, role: w.job, dep: dep ? deposits.indexOf(dep as never) : -1, quota: w.quota !== null ? Math.max(1, w.quota - w.treesDone) : null };
          }
          return { ...base, role: 'idle' };
        }),
      soldiers: g.units.units.filter((u) => u.kind !== 'worker' && !u.dead && !(u instanceof Rider) && u.faction === 'kingdom' && !quest(u) && !(u as unknown as { isChampion?: boolean }).isChampion).map((u) => ({ kind: u.kind as SoldierKind, name: u.name, x: u.pos.x, z: u.pos.z, hp: u.hp, ...(KEEP_VARIANT.has(u.avatar.variant) ? { v: u.avatar.variant } : {}) })),
      riders: kc.recruit.cavalry.riders.filter((r) => !r.dead).map((r) => ({ kind: r.mkind, name: r.name, x: r.pos.x, z: r.pos.z, hp: r.hp })),
      packHorses: kc.recruit.cavalry.packHorses.length,
      queues: (['barracks', 'stable'] as const).flatMap((at) => kc.recruit.queues[at].filter((q) => !q.dismiss).map((q) => ({ at, kind: q.spec.kind, paid: q.paid }))),
      fields: fields.map((f) => {
        const planted = f.plants.filter((p) => p.plantedAt >= 0 && !p.harvested);
        let gsum = 0;
        for (const p of planted) gsum += g.farm.growthOf(f, p);
        return { crop: f.crop.id, cx: f.cx, cz: f.cz, g: planted.length ? gsum / planted.length : 0, planted: planted.length > f.plants.length * 0.5, fertility: f.baseFertility, level: f.level, boost: f.fertBoost, ...(f.stage === 'plantio' ? { sowing: planted.length / Math.max(1, f.plants.length) } : {}) };
      }),
      herds: herds.map((h) => ({ x: h.pasture.x, z: h.pasture.z, n: h.sheep.length, level: h.level, improve: h.improve, health: h.health })),
      trader: kc.trader.serialize(),
      fleet: kc.recruit.fleet.filter((s) => s.alive).map((s) => ({ cls: s.spec.cls, x: s.x, z: s.z, h: s.heading, hp: s.hp, name: s.name })),
      /** tropas a bordo da frota no jogo livre (na campanha, dentro de `campaign`) */
      fleetAboard: g.campaign.active ? undefined : g.campaign.fleet.serialize(),
      shipyard: kc.recruit.shipyard.map((y) => ({ cls: y.cls, t: y.t })),
      storm: g.storm.serialize(),
      campaign: g.campaign.serialize(),
      /** armazéns de carroças e carroças do jogo livre (na campanha, dentro de `campaign`) */
      logistics: g.campaign.active ? undefined : g.campaign.logistics.serialize(),
      /** neblina de exploração do jogo livre (na campanha, dentro de `campaign`) */
      fog: g.campaign.freeFog(),
      rivals: g.rivals?.serialize(),
      catapults: g.catapults.serialize(),
      heroes: g.heroes.serialize(),
      forestWolves: g.forestWolves.serialize(),
      wind: g.windPeople?.serialize(),
      adventure: g.adventure.serialize(),
      realm: g.realm?.serialize(),
    };
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      if (this.snapTag) localStorage.setItem(KEY + '.' + this.snapTag, JSON.stringify(data));
      kc.toasts.say('Jogo salvo', 'save');
    } catch (e) {
      kc.toasts.say('Não foi possível salvar', 'close');
      console.error(e);
    }
  }

  private snapTag: string | null = null;
  /** salva e guarda uma cópia à parte (ex.: antes da invasão da Coroa Cativa) */
  snapshot(tag: string) {
    this.snapTag = tag;
    try {
      this.save();
    } finally {
      this.snapTag = null;
    }
  }
  hasSnapshot(tag: string) {
    try {
      return !!localStorage.getItem(KEY + '.' + tag);
    } catch {
      return false;
    }
  }
  /** volta à cópia guardada: ela vira o salvamento atual e o jogo recarrega */
  restoreSnapshot(tag: string) {
    try {
      const v = localStorage.getItem(KEY + '.' + tag);
      if (!v) return false;
      localStorage.setItem(KEY, v);
      localStorage.removeItem(KEY + '.' + tag);
    } catch {
      return false;
    }
    this.load();
    return true;
  }

  load() {
    if (!this.hasSave()) return;
    try {
      sessionStorage.setItem(LOAD_FLAG, '1');
    } catch {
      return this.apply();
    }
    location.reload();
  }

  newGame() {
    try {
      sessionStorage.removeItem(LOAD_FLAG);
    } catch {
      /* ignora */
    }
    location.reload();
  }

  /** Aplica o jogo salvo sobre o início padrão. */
  apply() {
    let d: SaveData;
    try {
      d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return;
    }
    if (!d || d.v !== 1) return;
    const g = this.g, kc = g.kc;
    // limpa o início padrão (mantém o Porto, o estivador e o cargueiro)
    for (const w of kc.workers()) if (!w.staff || w.role instanceof SmithRole) g.units.remove(w);
    for (const h of [...g.herds]) {
      h.sheep.length = 0;
      g.removeHerd(h);
    }
    kc.economy.load(d.economy);
    kc.market.load(d.market);
    kc.kingdom.load(d.kingdom);
    // árvores já derrubadas
    for (const id of d.felled) {
      const t = g.vegetation.trees.get(id);
      if (!t) continue;
      t.layer.hide(t.instance);
      const p = new THREE.Vector3().setFromMatrixPosition(t.matrix);
      g.nav.disc(p.x, p.z, Math.max(0.5, t.trunkRadius * 2), -1);
      g.vegetation.trees.delete(id);
    }
    // edifícios
    const blds = d.buildings.map((s) => {
      const b = kc.buildings.place(s.id, s.x, s.z, s.yaw, s.y);
      b.delivered = s.delivered;
      b.prep = s.prep;
      if (s.prep > 0) kc.buildings.flatten(b, 1);
      if (s.state === 'done') {
        b.complete();
        b.hp = s.hp;
      } else b.setProgress(s.progress);
      if (s.state === 'ruin') {
        b.ruin();
        if (s.rubble !== undefined) b.rubble = Math.min(b.rubble, s.rubble);
      }
      return b;
    });
    const hall = kc.buildings.hall;
    if (hall?.castle) {
      kc.store.current = hall.castle;
      kc.economy.storeIsPort = false;
    }
    // lavouras
    const fields = d.fields.map((s) => {
      const f = g.farm.createField(s.crop, s.cx, s.cz);
      if (f) {
        // níveis de expansão refeitos com a mesma forma
        for (let l = 1; l <= (s.level ?? 0); l++) {
          const n = g.farm.previewExpand(f);
          if (!g.farm.expandField(f, n)) break;
        }
        g.farm.hidePreview();
        f.baseFertility = s.fertility;
        f.fertBoost = s.boost ?? 0;
        if (s.sowing !== undefined) g.farm.restorePlanting(f, s.sowing, s.g);
        else if (s.planted) g.farm.fastForward(f, Math.max(0.05, s.g));
      }
      return f;
    });
    // rebanhos
    const herds = d.herds.map((h) => {
      const hd = g.addHerd(new THREE.Vector3(h.x, 0, h.z), h.n, h.level ?? 0);
      hd.improve = h.improve ?? 0;
      hd.health = h.health ?? hd.health;
      hd.refreshQuality();
      return hd;
    });
    // campanha: jazidas da margem norte antes dos mineiros (os índices salvos apontam para elas)
    if (d.campaign) g.campaign.ensureDeposits();
    // trabalhadores e suas funções
    for (const s of d.workers) {
      const w = g.units.spawnWorker(s.v as never, s.x, s.z, null, s.name) as Worker;
      kc.prepWorker(w);
      if (s.role === 'farmer' && s.field !== undefined && fields[s.field]) w.setRole(new FarmerBehavior(w, fields[s.field]!, g.farm, g.store, kc.economy, g.fx, g.work.group));
      else if (s.role === 'shepherd' && s.herd !== undefined && herds[s.herd]) w.setRole(new ShepherdRole(w, herds[s.herd], g.store, kc.economy, g.fx, g.work.group));
      else if (s.role === 'smith' && s.bld !== undefined && blds[s.bld]) {
        w.setRole(new SmithRole(w, blds[s.bld], g.fx));
        w.staff = true;
      } else if (s.role === 'builder' && s.bld !== undefined && blds[s.bld] && blds[s.bld].state === 'building') kc.assignBuilder(w, blds[s.bld]);
      else if (s.role === 'wood') w.assign('wood', undefined, s.quota ?? null);
      else if (s.role === 'gold' || s.role === 'iron' || s.role === 'clay' || s.role === 'sulfur') w.assign(s.role, { deposit: s.dep !== undefined && s.dep >= 0 ? g.deposits.deposits[s.dep] : undefined });
    }
    // tropas
    if (d.storm) g.storm.load(d.storm);
    if (d.campaign) g.campaign.load(d.campaign);
    else if (d.logistics) g.campaign.logistics.load(d.logistics);
    if (!d.campaign) g.campaign.loadFreeFog(d.fog);
    if (d.heroes?.list.length) g.heroes.load(d.heroes);
    if (d.forestWolves) g.forestWolves.load(d.forestWolves);
    if (d.wind) g.windPeople?.load(d.wind);
    d.soldiers.forEach((s) => {
      // guerreiros bárbaros de salvamentos antigos (tribo removida) voltam como espadachins comuns
      const u = g.units.spawnSoldier(s.kind, s.x, s.z, s.name.replace(' (bárbaro)', ''), 'kingdom', s.v && KEEP_VARIANT.has(s.v as CharacterVariant) && g.characters.has(s.v as CharacterVariant) ? (s.v as CharacterVariant) : undefined) as Soldier;
      u.hp = s.hp;
      u.combat = g.combat;
      u.ai = true;
      u.hold = u.pos.clone();
    });
    for (const s of d.riders) {
      const r = kc.recruit.cavalry.spawn(s.kind, new THREE.Vector3(s.x, 0, s.z), new THREE.Vector3(s.x, 0, s.z), s.name);
      if (r) r.hp = s.hp;
    }
    for (let i = 0; i < d.packHorses; i++) {
      const st = kc.buildings.doneOf('stable');
      const p = st ? st.point('yard') : kc.store.gate;
      kc.recruit.cavalry.spawn('packHorse', p, p, '');
    }
    // filas de recrutamento: ouro já pago; os recrutas recomeçam o caminho até o edifício
    for (const q of d.queues) {
      kc.economy.coins += q.paid;
      const spec = UNIT_SPECS[q.kind];
      if (spec) kc.recruit.recruit(spec);
    }
    // navios
    for (const s of d.fleet) {
      const sh = g.naval.spawn(s.cls, 'kingdom', s.x, s.z, s.h, s.name);
      sh.hp = s.hp;
      kc.recruit.fleet.push(sh);
    }
    // barcos amontoados ou com o casco em terra (salvamentos antigos) vão para vagas livres na margem
    if (!IN_FALCON) kc.recruit.spreadFleet();
    if (!d.campaign) g.campaign.fleet.restore(d.fleetAboard);
    if (d.campaign) g.campaign.afterLoad(d.campaign);
    else if (d.logistics) g.campaign.logistics.resumeRoutes();
    // obra naval interrompida: retoma de onde parou (o casco cresce de novo até o ponto gravado)
    for (const y of d.shipyard ?? []) if (y.cls !== 'cargo' && !isKitShip(y.cls)) kc.recruit.resumeShip(y.cls as BuildClass, y.t);
    kc.trader.voyages = d.trader.voyages;
    kc.trader.lastSale = d.trader.lastSale;
    // papel de Guerreiro: Arven, missões, loja e colônia voltam por último (edifícios já existem)
    g.adventure.load(d.adventure);
    if (d.realm) g.realm?.load(d.realm);
    // Reinos Rivais: os dois reinos do computador voltam com edifícios, estoques e exércitos
    if (d.rivals) void g.startRivals(d.rivals.difficulty, d.rivals);
    for (const c of d.catapults ?? []) g.kc.siege.restore(c);
    kc.refreshTop();
    kc.toasts.say('Jogo carregado', 'load');
  }
}
