import type { Game } from '../core/Game';
import { el, icon } from '../ui/KingdomUI';
import { Tracker } from '../ui/Advisors';
import { pushBack, dropBack } from '../ui/BackStack';
import { FogOfWar, FOW, type FowSource } from './FogOfWar';
import * as THREE from 'three';
import { BRANOR_LETTER, CAMPAIGN, STAGES } from './CampaignConfig';
import { Frontier, type Post, type PostState } from './Frontier';
import { chip, actBtn } from '../ui/KingdomUI';
import { CampaignFleet } from './Fleet';
import { Soldier } from '../units/Soldier';
import { Logistics } from './Logistics';
import { LOGISTICS } from './CampaignConfig';
import type { Building } from '../buildings/Building';
import { NORTH_BUILD, type BuildingId } from '../buildings/BuildingTypes';
import { costHtml, resIcon, type Tab } from '../ui/KingdomUI';
import { RES_NAMES, RESOURCE_TYPES, type ResourceType } from '../game/Economy';
import { Refuge } from './Refuge';
import { SiegeSystem, SiegeEngine } from './Siege';
import { CapitalFront } from './Capital';
import { REFUGE, SIEGE, SECOND_SCROLL, BRANOR_PLAN, EPILOGUE, GOVERNOR } from './CampaignConfig';
import { FalconSea } from './FalconSea';
import { IsleWar } from './IsleWar';
import { CaptiveCrown, tickSimTimers } from './CaptiveCrown';
import { Soldier as SoldierCls } from '../units/Soldier';

type ArtId = keyof typeof CAMPAIGN.art;

/**
 * Campanha "A Coroa da Serra" (modo Rei). Opção própria na tela inicial; o jogo livre continua
 * igual. Controla a etapa atual, a lista visível da fundação (IDs reais dos edifícios), a carta de
 * Branor (uma única vez, com o retrato dele), os cartões ilustrados das missões, o diário (rever
 * carta e missões) e a neblina negra persistente. Tudo vai no salvamento (`Save.campaign`).
 */
export class Campaign {
  active = false;
  stage = 0;
  /** carta inicial já entregue (dispara uma vez) */
  letter = false;
  /** cartões de missão já vistos (pausam só na primeira abertura) */
  seen: number[] = [];
  readonly fog = new FogOfWar();
  readonly fleet: CampaignFleet;
  readonly frontier: Frontier;
  readonly logistics: Logistics;
  readonly refuge: Refuge;
  readonly siege: SiegeSystem;
  readonly capital: CapitalFront;
  /** A Coroa Cativa (capítulo seguinte, modo Rei) */
  readonly captive: CaptiveCrown;
  /** O Mar do Falcão: marinha de guerra para o contra-ataque (depois da rota da piloto) */
  readonly sea: FalconSea;
  /** contra-ataque na Ilha do Falcão (depois da partida da frota) */
  readonly isle: IsleWar;
  /** campanha vencida (Ravian derrotado, Branor restaurado): comércio com a capital aberto */
  won = false;
  private rebuildUiT = 0;
  /** pesquisa de cerco concluída (CS4): libera a Oficina de cerco */
  siegeUnlocked = false;
  /** armazém da fronteira mais próximo (ponto de reunião/entrega dos colonos) — definido pela logística */
  frontierStore: ((near: THREE.Vector3) => THREE.Vector3 | null) | null = null;
  private tracker: Tracker | null = null;
  private checkT = 0;
  private letterT = -1;
  private journalBtn: HTMLElement | null = null;
  private modal: HTMLElement | null = null;

  constructor(private g: Game) {
    this.fleet = new CampaignFleet(g);
    this.frontier = new Frontier(g);
    this.frontier.onChange = (p, prev) => this.postChanged(p, prev);
    this.logistics = new Logistics(g);
    this.frontierStore = (near) => this.logistics.storeNear(near)?.gate ?? null;
    this.refuge = new Refuge(g);
    this.refuge.onClue = (i) => {
      const k = this.g.kc;
      k.toasts.say(`Pista ${this.refuge.clues.size}/${REFUGE.clues.length}: ${REFUGE.clues[i].text}`, 'map', true);
      this.refreshTracker();
      this.g.saves.save();
    };
    this.refuge.onFound = () => this.metBranor();
    this.siege = new SiegeSystem(g);
    this.siege.onResearched = () => {
      this.siegeUnlocked = true;
      g.kc.toasts.say('Pesquisa de cerco concluída: a Oficina de cerco pode ser erguida na fronteira', 'hammer', true);
      g.sfx.chime();
      this.refreshTracker();
      g.saves.save();
    };
    this.siege.onEngine = (e, first) => this.engineReady(e, first);
    this.capital = new CapitalFront(g);
    this.capital.onWarn = () => g.kc.toasts.say('Zona de defesa da Aldeia da Areia: recue ou a guarnição de Ravian sairá do portão', 'attack', true);
    this.capital.onResponse = () => g.kc.toasts.say('A guarnição de Ravian saiu pelo Portão do Sol — recue para fora dos estandartes', 'attack', true);
    this.capital.onGateBroken = () => {
      g.kc.toasts.say('O Portão do Sol cedeu! Ravian sai com a guarda pessoal', 'attack', true);
      this.refreshTracker();
    };
    this.capital.onVictory = () => this.victory();
    this.capital.onRebuilt = () => this.governorship();
    this.captive = new CaptiveCrown(g);
    this.sea = new FalconSea(g);
    this.isle = new IsleWar(g);
    this.isle.build();
  }

  /** jazidas da campanha, sempre na mesma ordem (índices salvos dos mineiros) */
  ensureDeposits() {
    this.logistics.ensureDeposits();
    this.refuge.ensureDeposits();
  }

  /** jogo novo pela tela inicial */
  startNew() {
    const e = this.g.kc.economy;
    for (const [k, v] of Object.entries(CAMPAIGN.start)) {
      if (k === 'coins') e.coins = v;
      else (e.stock as Record<string, number>)[k] = v;
    }
    // moradores iniciais da campanha (o Porto já trouxe os 8 do jogo livre)
    const kc = this.g.kc;
    kc.spawnCampWorkers(Math.max(0, CAMPAIGN.workers - kc.workers().filter((w) => !w.staff).length));
    this.active = true;
    this.stage = 0;
    this.startFog();
    this.mountUi();
    this.applyRules();
    this.ensureDeposits();
  }

  /**
   * Teste da travessia: a campanha começa com a fundação concluída e a carta de Branor já lida,
   * direto na etapa 1 (A Outra Margem) — falta só embarcar as tropas e cruzar o lago até a Praia Norte.
   */
  startCrossing() {
    this.startNew();
    this.g.kc.crossingVillage();
    this.letter = true;
    this.stage = 1;
    this.frontier.activate(1);
    // aldeia já desenvolvida: o entorno da margem sul foi explorado (a margem norte continua no escuro)
    const hall = this.g.kc.buildings.hall;
    if (hall) this.fog.reveal(hall.pos.x, hall.pos.z, 170);
    this.fog.update(1, () => this.sources());
    this.refreshTracker();
    this.showStage(1);
    this.g.saves.save();
  }

  /** neblina de um jogo novo: só um círculo em volta do Porto é conhecido */
  private startFog() {
    this.fog.enable(true);
    const port = this.g.kc.buildings.buildings.find((b) => b.spec.id === 'port');
    const c = port?.pos ?? this.g.kc.store.gate;
    this.fog.reveal(c.x, c.z, FOW.start);
    this.fog.update(1, () => this.sources());
    this.veilForeign();
  }
  /** estrangeiros só aparecem sob a visão atual (o terreno explorado continua visível, escurecido) */
  private veilForeign() {
    this.g.units.veil = (u) => u.faction !== 'kingdom' && !this.fog.seesNow(u.pos.x, u.pos.z);
  }
  /** jogo livre novo pela tela inicial: a mesma neblina de exploração, sem o roteiro */
  startFreeFog() {
    if (this.active) return;
    this.startFog();
  }
  /** salvamento do jogo livre (na campanha a neblina vai em `serialize`) */
  freeFog() {
    return !this.active && this.fog.active ? this.fog.serialize() : undefined;
  }
  loadFreeFog(s: string | undefined) {
    if (!s || this.active) return;
    this.fog.enable(false);
    this.fog.load(s);
    this.veilForeign();
  }

  /** regras fixas da campanha: frota sem canhões (cargueiro = barco de carga), flechas de fogo a bordo */
  private applyRules() {
    this.g.kc.trader.useClass('rp_cargo', 'Santa Clara');
    this.g.kc.buildings.campCap = CAMPAIGN.campCapacity;
    Soldier.fireAboard = true;
  }

  private mountUi() {
    document.body.classList.add('campaign');
    this.veilForeign();
    this.tracker ??= new Tracker();
    this.tracker.el.classList.add('ctrack');
    if (!this.journalBtn) {
      const b = el('button', 'cjournal', icon('scroll'));
      b.title = 'Diário da campanha';
      b.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      b.onclick = (ev) => {
        ev.stopPropagation();
        this.journal();
      };
      document.body.appendChild(b);
      this.journalBtn = b;
    }
    this.refreshTracker();
  }

  // ======================================================================== etapa 0: fundação
  private foundation() {
    const g = this.g;
    return CAMPAIGN.foundation.map((f) => {
      const have = f.id === 'field' ? g.farm.fields.filter((fl) => !fl.foreign).length : g.kc.buildings.buildings.filter((b) => b.spec.id === f.id && b.state === 'done').length;
      const n = Math.min(have, f.n);
      return { text: f.n > 1 ? `${f.label} (${n}/${f.n})` : f.label, done: have >= f.n };
    });
  }

  refreshTracker() {
    if (!this.tracker) return;
    const cc = this.captive.track();
    if (cc) return this.tracker.set(cc[0], cc[1]);
    const st = STAGES[this.stage];
    // etapa 0: a lista da Fundação não aparece na tela (a pedido do usuário); fica só no diário
    if (this.stage === 0) this.tracker.set('', null);
    else if (this.stage === 1) this.tracker.set(st.title, this.stage1());
    else if (this.stage === 2) this.tracker.set(st.title, this.stage2());
    else if (this.stage === 3) this.tracker.set(st.title, this.stage3());
    else if (this.stage === 4) this.tracker.set(st.title, this.stage4());
    else if (this.stage === 5) this.tracker.set(st.title, this.stage5());
    else if (this.stage === 6 && !this.won) this.tracker.set(st.title, this.stage6());
    else if (!this.capital.rebuilt)
      this.tracker.set('A Coroa da Serra', [
        { text: 'Campanha concluída — Branor restaurado, comércio com a capital aberto', done: true },
        { text: `Reconstrução da Aldeia da Areia: ${Math.round(this.capital.rebuildK * 100)} %`, done: false },
      ]);
    else this.tracker.set('A Coroa da Serra', [{ text: 'A Aldeia da Areia faz parte do reino — Branor é o governador da região', done: true }]);
  }

  // ======================================================================== etapas 1 e 2
  private northTroops() {
    return this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && CampaignFleet.north(u.pos.z));
  }
  private stage1() {
    const g = this.g;
    const aboard = g.kc.recruit.fleet.some((s) => s.aboard.some((a) => (a.unit as { kind: string }).kind !== 'worker'));
    const landed = this.northTroops().length > 0;
    const beach = this.frontier.get('praia');
    return [
      { text: 'Embarque batedores e uma escolta (Porto → barco)', done: aboard || landed || beach.held },
      { text: 'Desembarque na Praia Norte', done: landed || beach.held },
      { text: beach.held ? 'Guarda da praia repelida' : `Repila a guarda de Ravian (${beach.garrison.length})`, done: beach.held },
    ];
  }
  private stage2() {
    const held = this.frontier.posts.filter((p) => p.def.id !== 'praia');
    const rows = held.filter((p) => this.fog.known(p.def.x, p.def.z) || p.state !== 'ocupado').map((p) => ({ text: `${p.def.name} — ${p.label}`, done: p.state === 'bandeira' }));
    rows.unshift({ text: 'Leve colonos à margem norte', done: this.fleet.colonists.size > 0 });
    rows.push({ text: 'Armazém da fronteira', done: !!this.frontierStore?.(new THREE.Vector3(60, 0, -160)) });
    return rows;
  }

  // ======================================================================== etapas 3–6
  private stage3() {
    const n = this.refuge.clues.size;
    return [
      { text: `Pistas do refúgio (${n}/${REFUGE.clues.length}) — comece pela Vereda Oeste`, done: n >= REFUGE.clues.length },
      { text: 'Encontre o refúgio na serra', done: this.refuge.found },
    ];
  }
  private stage4() {
    const L = this.logistics;
    const near = (b: { pos: THREE.Vector3 }) => this.refuge.sulfur.some((d) => d.center.distanceTo(b.pos) < 140);
    const mining = this.g.kc.workers().some((w) => w.job === 'sulfur');
    return [
      { text: 'Armazém da fronteira perto do enxofre', done: L.stores.some((s) => s.b.done && near(s.b)) },
      { text: 'Trabalhadores na jazida de enxofre', done: mining },
      { text: 'Base avançada (Base militar ou Forte)', done: !!L.forwardBase() },
      { text: 'Carroça com condutor no armazém', done: L.carts.some((c) => !!c.driver) },
      { text: `Enxofre entregue na base: ${Math.min(SIEGE.sulfurGoal, Math.floor(L.sulfurDelivered))}/${SIEGE.sulfurGoal}`, done: L.sulfurDelivered >= SIEGE.sulfurGoal },
    ];
  }
  private stage5() {
    const S = this.siege;
    return [
      { text: S.researched ? 'Pesquisa de cerco concluída' : S.researchT >= 0 ? `Pesquisa de cerco (${Math.ceil(S.researchT)} s)` : 'Pesquise o cerco na base avançada', done: S.researched },
      { text: 'Oficina de cerco', done: !!S.workshop() },
      { text: S.buildT >= 0 ? `Bombarda em produção (${Math.ceil(S.buildT)} s)` : 'Primeira unidade de cerco pronta', done: S.firstDone },
    ];
  }
  private stage6() {
    const C = this.capital;
    const engines = this.siege.engines.filter((e) => e.alive).length;
    return [
      { text: `Bombardas no campo: ${engines}`, done: engines > 0 },
      { text: C.gate ? (C.gate.broken ? 'Portão do Sol rompido' : `Rompa o Portão do Sol (${Math.max(0, Math.round((C.gate.hp / C.gate.maxHp) * 100))}%)`) : 'Leve o cerco ao Portão do Sol', done: !!C.gate?.broken },
      { text: 'Derrote Ravian', done: C.won },
      { text: 'Poupe as casas dos moradores', done: true },
    ];
  }

  /** encontro com Branor (uma única vez): retrato, plano, terreno aliado, enxofre */
  private metBranor() {
    const g = this.g;
    g.sfx.chime();
    this.showBranor(BRANOR_PLAN.title, BRANOR_PLAN.body, () => this.goStage(4));
    g.kc.toasts.say('Jazidas de enxofre reveladas no setor aliado da serra', 'sulfur', true);
    g.saves.save();
  }
  /** primeira bombarda pronta: aliados no ponto de reunião (uma vez) e o assalto liberado */
  private engineReady(_e: SiegeEngine, first: boolean) {
    const g = this.g;
    g.kc.toasts.say('Bombarda de campanha pronta diante da Oficina de cerco', 'hammer', true);
    if (first && !this.siege.alliesGiven) {
      const base = this.logistics.forwardBase();
      const at = base ? base.point('reuniao') : this.siege.workshop()?.pos ?? this.refuge.center;
      this.siege.giveAllies(at);
      g.kc.toasts.say('Os leais de Branor chegaram ao ponto de reunião', 'banner', true);
      this.goStage(6);
    }
    this.refreshTracker();
    g.saves.save();
  }
  /** vitória: segundo pergaminho, Branor restaurado, comércio com a capital, epílogo */
  private victory() {
    if (this.won) return;
    this.won = true;
    const g = this.g;
    g.sfx.chime();
    this.openTrade();
    this.refreshTracker();
    this.showBranor(SECOND_SCROLL.title, SECOND_SCROLL.body, () => this.showEpilogue());
    g.saves.save();
  }
  /** obra concluída: Branor aceita governar a região como parte do reino (uma única vez) */
  private governorship() {
    const g = this.g;
    g.sfx.chime();
    g.kc.toasts.say('A Aldeia da Areia foi reconstruída e agora faz parte do reino', 'crown', true);
    this.refreshTracker();
    this.showBranor(GOVERNOR.title, GOVERNOR.body, undefined, GOVERNOR.sign);
    g.saves.save();
  }
  /** comércio com a capital libertada: o mercado paga melhor pelas exportações (acesso comercial, sem anexação) */
  private openTrade() {
    this.g.kc.market.tradeBonus = EPILOGUE.tradeBonus;
    // Flechas da Rã da Serra (efeito fictício): arqueiros do reino ferem mais
    const prev = SoldierCls.atkMul;
    SoldierCls.atkMul = (s) => prev(s) * (s.kind === 'archer' && s.faction === 'kingdom' ? EPILOGUE.frogArrows : 1);
  }
  showBranor(title: string, body: string[], after?: () => void, sign = 'Branor') {
    const n = el(
      'div',
      'cletter',
      `<div class="cportrait"><img src="${CAMPAIGN.art.branor}" alt="Branor"></div>
<div class="cparch"><p class="cgreet">${title}</p>${body.map((p) => `<p>${p}</p>`).join('')}<p class="csign">— ${sign}</p><div class="cbtns"></div></div>`,
    );
    const close = this.open(n, after);
    const b = el('button', 'tbtn primary', 'Continuar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
  }
  showEpilogue() {
    const n = el('div', 'ccard', `<div class="cart"><img src="${CAMPAIGN.art.m6}" alt=""></div><div class="cinfo"><small>Epílogo</small><h2>${EPILOGUE.title}</h2>${EPILOGUE.body.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    const close = this.open(n);
    const b = el('button', 'tbtn primary', 'Continuar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
  }

  /** avança de etapa: cartão ilustrado, novos postos e salvamento */
  private goStage(n: number) {
    if (n <= this.stage) return;
    this.stage = n;
    this.frontier.activate(n);
    if (n >= 2) this.logistics.ensurePort();
    if (n >= 3) this.refuge.build();
    if (n >= 6) {
      this.capital.startAssault();
      this.revealGate();
    }
    this.refreshTracker();
    this.g.sfx.chime();
    this.showStage(n);
    this.g.saves.save();
  }

  private postChanged(p: Post, prev: PostState) {
    const k = this.g.kc;
    if (p.state === 'seguro') {
      if (p.def.id === 'praia') {
        // praia: área marcada como segura automaticamente; libera o primeiro assentamento
        this.frontier.raiseFlag(p);
        k.toasts.say('Praia Norte segura — primeiro assentamento liberado', 'banner', true);
        if (this.stage === 1) this.goStage(2);
      } else k.toasts.say(`${p.def.name}: guarnição derrotada — hasteie a bandeira`, 'banner', true);
    } else if (p.state === 'bandeira' && prev === 'seguro' && p.def.id !== 'praia') k.toasts.say(`${p.def.name}: bandeira do reino hasteada`, 'banner', true);
    else if (p.state === 'ocupado' && (prev === 'bandeira' || prev === 'seguro')) k.toasts.say(`${p.def.name} foi retomado por Ravian`, 'attack', true);
    else if (p.state === 'disputado' && prev === 'ocupado') k.toasts.say(`${p.def.name}: combate pelo posto`, 'attack', true);
    this.refreshTracker();
  }

  // ======================================================================== toque (barcos e postos)
  tap(ray: THREE.Ray, p: THREE.Vector3 | null) {
    if (this.captive.tap(ray, p)) return true;
    if (this.fleet.tap(ray, p)) return true;
    if (!p) return false;
    for (const e of this.siege.engines) {
      if (!e.alive || Math.hypot(p.x - e.pos.x, p.z - e.pos.z) > 3.5) continue;
      this.openEngine(e);
      return true;
    }
    for (const post of this.frontier.posts) {
      if (post.state === 'oculto' || !this.fog.known(post.def.x, post.def.z)) continue;
      if (Math.hypot(p.x - post.def.x, p.z - post.def.z) < Math.min(14, post.def.r * 0.45)) {
        this.openPost(post);
        return true;
      }
    }
    return false;
  }

  /** ordens da bombarda: ir ao portão (com o assalto liberado), voltar à base */
  openEngine(e: SiegeEngine) {
    const k = this.g.kc;
    k.panel.open('engine', e.name, icon('hammer'), 1, 1, e.moving ? 'em marcha' : e.target?.alive ? 'em posição de tiro' : 'parada', (b) => {
      b.appendChild(el('div', 'mpchips', chip(icon('health'), `${Math.round(e.hp)}/${e.maxHp}`, 'resistência', e.hp / e.maxHp)));
      const row = el('div', 'mpacts');
      const C = this.capital;
      row.appendChild(actBtn(icon('attack'), 'Bombardear o portão', this.stage >= 6 ? 'posição a 70 m do Portão do Sol' : 'assalto ainda não liberado', () => {
        const Z = C.zone;
        if (!Z || !C.gate) return;
        const fx = Z.gx + Z.ox * 70 + (this.siege.engines.indexOf(e) % 3 - 1) * 6 * Z.oz;
        const fz = Z.gz + Z.oz * 70 - (this.siege.engines.indexOf(e) % 3 - 1) * 6 * Z.ox;
        const f = this.g.nav.nearestFree(fx, fz, 12);
        if (f && e.moveTo(f.x, f.y)) {
          e.target = C.gate;
          k.toasts.say('Bombarda a caminho da posição de tiro', 'attack');
        } else k.toasts.say('Sem caminho até a posição de tiro', 'close');
        k.panel.refresh();
      }, this.stage < 6 || !C.gate || C.gate.broken));
      row.appendChild(actBtn(icon('retreat'), 'Voltar à base', 'recua para a base avançada', () => {
        const base = this.logistics.forwardBase(e.pos);
        const pt = base?.point('reuniao') ?? this.siege.workshop()?.pos;
        if (pt) {
          const f = this.g.nav.nearestFree(pt.x, pt.z, 12);
          e.target = null;
          if (f) e.moveTo(f.x, f.y);
        }
        k.panel.refresh();
      }));
      b.appendChild(row);
    });
  }

  openPost(post: Post) {
    const k = this.g.kc, d = post.def;
    const risk = { baixo: 0.25, médio: 0.6, alto: 0.95 }[d.risk];
    k.panel.open('post:' + d.id, d.name, icon('banner'), 1, 1, post.label, (b) => {
      const chips = el('div', 'mpchips');
      chips.innerHTML = chip(icon('soldier'), `${post.garrison.length}`, 'Guarnição') + chip(icon('attack'), d.risk, 'Risco', risk) + chip(icon('banner'), post.held ? 'Reino' : 'Ravian', 'Domínio');
      b.appendChild(chips);
      b.appendChild(el('div', 'mpnote', `${icon('star')}${d.value}`));
      b.appendChild(el('div', 'mpnote', `${icon('map')}${d.route}`));
      const row = el('div', 'mpacts');
      const troopsHere = this.g.units.units.some((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && Math.hypot(u.pos.x - d.x, u.pos.z - d.z) < d.r);
      row.appendChild(actBtn(icon('banner'), 'Hastear', troopsHere ? 'bandeira do reino' : 'precisa de tropas', () => {
        this.frontier.raiseFlag(post);
        k.panel.refresh();
      }, post.state !== 'seguro' || !troopsHere));
      row.appendChild(actBtn(icon('hammer'), 'Desmontar', 'estruturas de Ravian', () => {
        const w = this.frontier.clearProps(post);
        if (w) k.toasts.say(`Estruturas desmontadas: +${w} madeira`, 'wood');
        k.panel.refresh();
      }, !post.held || post.cleared || !post.props.length));
      b.appendChild(row);
    });
  }

  update(dt: number) {
    // carroças e armazéns valem no reino inteiro (também no jogo livre)
    this.logistics.update(dt);
    // neblina de exploração: campanha e jogo livre iniciado pela tela inicial
    this.fog.update(dt, () => this.sources());
    // embarque/desembarque nos barcos do reino (também no jogo livre)
    this.fleet.update(dt);
    if (!this.active) return;
    this.frontier.update(dt);
    this.refuge.update(dt);
    this.siege.update(dt);
    this.capital.update(dt, this.stage >= 6);
    if (this.won && !this.capital.rebuilt && (this.rebuildUiT -= dt) <= 0) {
      this.rebuildUiT = 3;
      this.refreshTracker();
    }
    tickSimTimers(this.g, dt);
    this.captive.update(dt);
    this.sea.update(dt);
    // salvamento feito com o cartão "Do Outro Lado do Mar" aberto: o contra-ataque começa agora
    if (!this.isle.active && this.captive.departed && this.captive.stage === 'done' && !this.hasModal) this.isle.begin();
    this.isle.update(dt);
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      if (this.stage === 0) {
        const steps = this.foundation();
        this.tracker?.set('', null);
        if (!this.letter && this.letterT < 0 && steps.every((s) => s.done)) this.letterT = CAMPAIGN.letterDelay;
      } else if (!this.modal) {
        this.refreshTracker();
        if (this.stage === 2 && this.stage2Done()) this.goStage(3);
        if (this.stage === 4 && this.logistics.sulfurDelivered >= SIEGE.sulfurGoal) this.goStage(5);
      }
    }
    if (this.letterT >= 0) {
      this.letterT -= dt;
      if (this.letterT < 0) this.deliverLetter();
    }
  }

  /** enxofre descarregado na base avançada (contador da Estrada do Enxofre) */
  onSulfur(n: number) {
    const L = this.logistics;
    // meta cumprida: o aviso passa a mostrar a reserva do cerco (não um 40/40 congelado a cada viagem)
    const goal = L.sulfurDelivered - n >= SIEGE.sulfurGoal;
    this.g.kc.toasts.say(goal ? `+${Math.round(n)} enxofre na reserva do cerco (${Math.floor(L.sulfurStock)})` : `+${Math.round(n)} enxofre na base avançada (${Math.min(SIEGE.sulfurGoal, Math.floor(L.sulfurDelivered))}/${SIEGE.sulfurGoal})`, 'sulfur');
    this.refreshTracker();
  }

  /** o que enxerga: unidades, navios e edifícios do reino */
  private sources(): FowSource[] {
    const g = this.g, s: FowSource[] = [], S = FOW.sight;
    for (const u of g.units.units) if (u.faction === 'kingdom' && u.alive) s.push({ x: u.pos.x, z: u.pos.z, r: u.kind === 'worker' ? S.worker : S.soldier });
    for (const sh of g.naval.ships) if (sh.faction === 'kingdom' && sh.state !== 'sunk') s.push({ x: sh.x, z: sh.z, r: S.ship });
    for (const b of g.kc.buildings.buildings) s.push({ x: b.pos.x, z: b.pos.z, r: S.building });
    for (const e of this.siege.engines) if (e.alive) s.push({ x: e.pos.x, z: e.pos.z, r: S.soldier });
    return s;
  }

  // ======================================================================== carta e cartões
  /** etapa 2 concluída: um posto além da praia com bandeira e um armazém na fronteira (não exige todos) */
  private stage2Done() {
    const flag = this.frontier.posts.some((p) => p.def.id !== 'praia' && p.state === 'bandeira');
    return flag && !!this.frontierStore?.(new THREE.Vector3(60, 0, -160));
  }

  private deliverLetter() {
    this.letter = true;
    this.stage = 1;
    this.frontier.activate(1);
    this.refreshTracker();
    this.g.sfx.chime();
    this.showLetter(() => this.showStage(1));
    this.g.saves.save();
  }

  /** pausa a simulação enquanto a janela está aberta; Voltar do Android fecha */
  /** há uma janela da campanha aberta */
  get hasModal() {
    return !!this.modal;
  }
  open(node: HTMLElement, onClose?: () => void, pause = true) {
    this.modal?.remove();
    const g = this.g;
    const scale = g.timeScale;
    if (pause) g.timeScale = 0;
    const wrap = el('div', 'cmodal');
    wrap.appendChild(node);
    for (const t of ['pointerdown', 'pointerup', 'click', 'wheel']) wrap.addEventListener(t, (e) => e.stopPropagation());
    document.body.appendChild(wrap);
    this.modal = wrap;
    const close = () => {
      dropBack(close);
      wrap.remove();
      if (this.modal === wrap) this.modal = null;
      if (pause) g.timeScale = scale || 1;
      onClose?.();
    };
    pushBack(close);
    return close;
  }

  /** pergaminho de Branor com o retrato dele (o mesmo no encontro e nas cartas seguintes) */
  showLetter(after?: () => void) {
    const L = BRANOR_LETTER;
    const n = el(
      'div',
      'cletter',
      `<div class="cportrait"><img src="${CAMPAIGN.art.branor}" alt="Branor"></div>
<div class="cparch"><p class="cgreet">${L.greeting}</p>${L.body.map((p) => `<p>${p}</p>`).join('')}<p class="csign">${L.sign}</p><div class="cbtns"></div></div>`,
    );
    const close = this.open(n, after);
    const b = el('button', 'tbtn primary', 'Continuar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
  }

  /** cartão ilustrado da etapa: imagem panorâmica, objetivo curto, Continuar */
  showStage(i: number) {
    const st = STAGES[i];
    const first = !this.seen.includes(i);
    if (first) this.seen.push(i);
    const art = st.art ? `<img src="${CAMPAIGN.art[st.art as ArtId]}" alt="">` : `<img src="${CAMPAIGN.art.branor}" alt="" class="cport">`;
    const n = el('div', 'ccard', `<div class="cart">${art}</div><div class="cinfo"><small>Etapa ${i}</small><h2>${st.title}</h2><p>${st.goal}</p><div class="cbtns"></div></div>`);
    const close = this.open(n, undefined, first);
    const b = el('button', 'tbtn primary', 'Continuar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
    // pré-carrega só o próximo quadro
    const nx = STAGES[i + 1]?.art;
    if (nx) new Image().src = CAMPAIGN.art[nx as ArtId];
  }

  /** diário: rever a carta e os cartões já abertos */
  journal() {
    const rows = STAGES.map((s, i) => ({ s, i })).filter(({ i }) => i <= this.stage);
    const n = el('div', 'cjour', `<h2>${icon('scroll')} Diário — A Coroa da Serra</h2><div class="clist"></div><div class="cbtns"></div>`);
    const list = n.querySelector('.clist')!;
    const close = this.open(n, undefined, false);
    const row = (label: string, sub: string, fn: () => void) => {
      const r = el('button', 'crow', `<b>${label}</b><span>${sub}</span>`);
      r.onclick = () => {
        close();
        fn();
      };
      list.appendChild(r);
    };
    if (this.letter) row('Carta de Branor', 'O pergaminho que abriu a campanha', () => this.showLetter());
    for (const { s, i } of rows) row(`${i} · ${s.title}${i < this.stage ? ' ✓' : ''}`, s.goal, () => (i === 0 ? this.showFoundation() : this.showStage(i)));
    if (this.capital.rebuilt) row(GOVERNOR.title, 'Branor governa a região em nome do reino', () => this.showBranor(GOVERNOR.title, GOVERNOR.body, undefined, GOVERNOR.sign));
    this.captive.journalRows(row);
    const b = el('button', 'tbtn', 'Fechar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
  }

  private showFoundation() {
    const steps = this.foundation();
    const n = el(
      'div',
      'ccard',
      `<div class="cinfo"><small>Etapa 0</small><h2>Fundação</h2><p>${STAGES[0].goal} O Porto inicial já conta.</p><ul class="cfound">${steps.map((s) => `<li class="${s.done ? 'ok' : ''}">${s.done ? icon('check') : '<i></i>'}${s.text}</li>`).join('')}</ul><div class="cbtns"></div></div>`,
    );
    const close = this.open(n, undefined, false);
    const b = el('button', 'tbtn primary', 'Continuar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
  }

  // ======================================================================== edifícios da fronteira
  /** o que se constrói na margem norte (lista de edifícios) */
  northBuild(): BuildingId[] {
    if (this.stage < 2) return [];
    return NORTH_BUILD.filter((id) => id !== 'rp_siege' || this.siegeUnlocked);
  }

  /** painéis próprios: armazém da fronteira, cais da fronteira, base militar e forte */
  buildingTabs(b: Building): { title: string; tabs: Tab[] } | null {
    const L = this.logistics, k = this.g.kc;
    const stockRows = (st: Record<ResourceType, number>) => {
      const rows = [...RESOURCE_TYPES, 'sulfur' as ResourceType].filter((r) => st[r] >= 1).map((r) => chip(resIcon(r), `${Math.floor(st[r])}`, RES_NAMES[r])).join('');
      return rows || `<div class="mpnote">vazio</div>`;
    };
    const destRow = (body: HTMLElement) => {
      const row = el('div', 'mpacts');
      row.appendChild(actBtn(icon('coins'), 'Vender', 'o cargueiro vende ao zarpar', () => {
        L.dest = 'venda';
        k.sheet.refresh();
      }, L.dest === 'venda'));
      row.appendChild(actBtn(icon('house'), 'Para a aldeia', 'entra no estoque ao atracar no Porto', () => {
        L.dest = 'aldeia';
        k.sheet.refresh();
      }, L.dest === 'aldeia'));
      body.appendChild(el('div', 'mpnote', `${icon('ship')}Destino da carga do cais: <b>${L.dest === 'venda' ? 'venda' : 'a própria aldeia'}</b>`));
      body.appendChild(row);
    };
    if (b.spec.id === 'rp_warehouse') {
      const st = L.stores.find((s) => s.b === b);
      return {
        title: b.spec.name,
        tabs: [{ id: 'arm', label: 'Armazém', icon: 'cart', render: (body) => {
          if (!st) return body.appendChild(el('div', 'mpnote', 'Aguardando a conclusão da obra.'));
          body.appendChild(el('div', 'mpchips', stockRows(st.stock)));
          const carts = L.carts.filter((c) => c.home === st);
          for (const c of carts) body.appendChild(el('div', 'mpnote', `${icon('cart')}<b>${c.driver?.name ?? 'sem condutor'}</b> — ${L.labelOf[c.state]} · ${Math.round(c.total)} un.`));
          const row = el('div', 'mpacts');
          row.appendChild(actBtn(icon('cart'), 'Nova carroça', costHtml(LOGISTICS.cartCost, k.economy), () => {
            L.buyCart(st);
            k.sheet.refresh();
          }, carts.length >= LOGISTICS.maxCarts || !k.economy.canAfford(LOGISTICS.cartCost)));
          body.appendChild(row);
          if (!L.port?.done) body.appendChild(el('div', 'mpnote', `${icon('anchor')}O cais da fronteira ainda não está pronto: as carroças esperam.`));
          destRow(body);
        } }],
      };
    }
    if (b === L.port) {
      return {
        title: 'Cais da fronteira',
        tabs: [{ id: 'cais', label: 'Cais', icon: 'anchor', render: (body) => {
          body.appendChild(el('div', 'mpchips', stockRows(L.dock)));
          const t = k.trader;
          const where = t.dockedAt(b as never) ? 'atracado aqui — embarcando' : t.state === 'toFrontier' ? 'a caminho do cais' : t.dockedAt(k.buildings.port) ? 'no Porto da aldeia' : 'em viagem';
          body.appendChild(el('div', 'mpnote', `${icon('ship')}Cargueiro: ${where} · porão livre ${Math.round(t.capacityLeft)}`));
          body.appendChild(el('div', 'mpnote', `${icon('cart')}Estoque do cais ${Math.round(L.dock ? Object.values(L.dock).reduce((a, v) => a + v, 0) : 0)}/${LOGISTICS.dockCap}`));
          destRow(body);
        } }],
      };
    }
    if (b.spec.id === 'rp_base' || b.spec.id === 'rp_fort') {
      return {
        title: b.spec.name,
        tabs: [{ id: 'base', label: b.spec.name, icon: 'banner', render: (body) => {
          const near = this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && u.pos.distanceTo(b.pos) < 40).length;
          body.appendChild(el('div', 'mpchips', chip(icon('soldier'), `${near}`, 'tropas por perto') + chip(icon('banner'), b.spec.id === 'rp_fort' ? '60 m' : '40 m', 'apoio regional')));
          body.appendChild(el('div', 'mpnote', `${icon('star')}${b.spec.id === 'rp_fort' ? 'Paliçada e vigias: amplia a área segura para construir e guarda a estrada.' : 'Posto de comando: amplia a área segura e serve de ponto de reunião das tropas.'}`));
          if (this.stage >= 4) {
            body.appendChild(el('div', 'mpchips', chip(resIcon('sulfur'), `${Math.floor(L.sulfurDelivered)}/${SIEGE.sulfurGoal}`, 'enxofre entregue') + chip(resIcon('sulfur'), `${Math.floor(L.sulfurStock)}`, 'reserva do cerco')));
            body.appendChild(el('div', 'mpnote', `${icon('cart')}O enxofre chega por carroça do armazém e fica reservado ao cerco: nunca é vendido nem embarcado.`));
          }
          if (this.stage >= 5) {
            const S = this.siege;
            const row = el('div', 'mpacts');
            row.appendChild(actBtn(icon('scroll'), S.researched ? 'Cerco pesquisado' : S.researchT >= 0 ? `Pesquisando… ${Math.ceil(S.researchT)} s` : 'Pesquisa de cerco', costHtml(SIEGE.research.cost as never, k.economy), () => {
              if (S.startResearch()) k.toasts.say('Pesquisa de cerco iniciada', 'scroll');
              else k.toasts.say('Recursos insuficientes', 'coins');
              k.sheet.refresh();
            }, S.researched || S.researchT >= 0 || !k.economy.canAfford(SIEGE.research.cost as never)));
            body.appendChild(row);
          }
        } }],
      };
    }
    if (b.spec.id === 'rp_siege') {
      const S = this.siege;
      return {
        title: b.spec.name,
        tabs: [{ id: 'cerco', label: 'Oficina', icon: 'hammer', render: (body) => {
          if (!b.done) return body.appendChild(el('div', 'mpnote', 'Aguardando a conclusão da obra.'));
          const alive = S.engines.filter((e) => e.alive).length;
          body.appendChild(el('div', 'mpchips', chip(resIcon('sulfur'), `${Math.floor(L.sulfurStock)}`, 'reserva do cerco') + chip(icon('hammer'), `${alive}`, 'bombardas')));
          const row = el('div', 'mpacts');
          const cost = { ...SIEGE.unit.cost };
          row.appendChild(actBtn(icon('hammer'), S.buildT >= 0 ? `Produzindo… ${Math.ceil(S.buildT)} s` : 'Bombarda de campanha', `${costHtml(cost as never, k.economy)} · ${SIEGE.unit.sulfur} enxofre`, () => {
            if (S.startUnit()) k.toasts.say('Bombarda em produção', 'hammer');
            else k.toasts.say(L.sulfurStock < SIEGE.unit.sulfur ? 'Enxofre insuficiente na reserva do cerco' : 'Recursos insuficientes', 'sulfur');
            k.sheet.refresh();
          }, !S.canBuild()));
          body.appendChild(row);
          body.appendChild(el('div', 'mpnote', `${icon('star')}Unidade de cerco terrestre: lenta, rebocada por cavalo, alcance ${90} m, recarga longa. Só ela rompe o Portão do Sol.`));
        } }],
      };
    }
    return null;
  }

  // ======================================================================== salvamento
  serialize() {
    if (!this.active) return null;
    return { stage: this.stage, letter: this.letter, seen: this.seen, fog: this.fog.serialize(), posts: this.frontier.serialize(), fleet: this.fleet.serialize(), logistics: this.logistics.serialize(), siege: this.siegeUnlocked, refuge: this.refuge.serialize(), siegeSys: this.siege.serialize(), capital: this.capital.serialize(), won: this.won, captive: this.captive.serialize(), sea: this.sea.serialize(), isle: this.isle.serialize() };
  }
  load(d: ReturnType<Campaign['serialize']> | undefined) {
    if (!d) return;
    this.active = true;
    this.stage = d.stage;
    this.letter = d.letter;
    this.seen = d.seen ?? [];
    this.fog.enable(false);
    this.fog.load(d.fog);
    this.mountUi();
    this.applyRules();
    this.frontier.load(d.posts);
    this.siegeUnlocked = !!d.siege;
    if (this.stage >= 2) this.logistics.ensurePort();
    this.logistics.load(d.logistics);
    this.refuge.load(d.refuge);
    if (this.stage >= 3) this.refuge.build();
    this.won = !!d.won;
    if (this.won) this.openTrade();
  }
  /** depois de recriar unidades e navios (Save): tripulações a bordo e colonos */
  afterLoad(d: ReturnType<Campaign['serialize']> | undefined) {
    if (!d) return;
    this.fleet.restore(d.fleet);
    this.logistics.resumeRoutes();
    this.siege.load(d.siegeSys);
    this.capital.load(d.capital);
    if (this.stage >= 6 && !this.capital.assault) this.capital.startAssault();
    if (this.stage >= 6) this.revealGate();
    if (d.captive) void this.captive.load(d.captive);
    this.sea.load(d.sea);
    this.isle.load(d.isle);
    this.refreshTracker();
  }
  /**
   * assalto liberado: o Portão do Sol e o campo diante dele ficam descobertos (a bombarda atira de
   * 70 m, fora da visão das tropas — sem isso o jogador bombardearia um borrão preto). Só o
   * terreno/muralha: a guarnição continua escondida fora da visão atual.
   */
  private revealGate() {
    const Z = this.capital.zone;
    if (Z && this.fog.active) this.fog.reveal(Z.gx + Z.ox * 30, Z.gz + Z.oz * 30, 60);
  }
}
