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
  }

  /** jogo novo pela tela inicial */
  startNew() {
    const e = this.g.kc.economy;
    for (const [k, v] of Object.entries(CAMPAIGN.start)) {
      if (k === 'coins') e.coins = v;
      else (e.stock as Record<string, number>)[k] = v;
    }
    this.active = true;
    this.stage = 0;
    this.fog.enable(true);
    this.mountUi();
    this.applyRules();
  }

  /** regras fixas da campanha: frota sem canhões (cargueiro = barco de carga), flechas de fogo a bordo */
  private applyRules() {
    this.g.kc.trader.useClass('rp_cargo', 'Santa Clara');
    Soldier.fireAboard = true;
  }

  private mountUi() {
    document.body.classList.add('campaign');
    // inimigos e estrangeiros só aparecem sob a visão atual das tropas (o terreno descoberto continua visível)
    this.g.units.veil = (u) => u.faction !== 'kingdom' && !this.fog.seesNow(u.pos.x, u.pos.z);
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

  private refreshTracker() {
    if (!this.tracker) return;
    const st = STAGES[this.stage];
    if (this.stage === 0) this.tracker.set(`Fundação`, this.foundation());
    else if (this.stage === 1) this.tracker.set(st.title, this.stage1());
    else if (this.stage === 2) this.tracker.set(st.title, this.stage2());
    else this.tracker.set(st.title, [{ text: st.goal, done: false }]);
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

  /** avança de etapa: cartão ilustrado, novos postos e salvamento */
  private goStage(n: number) {
    if (n <= this.stage) return;
    this.stage = n;
    this.frontier.activate(n);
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
    if (this.fleet.tap(ray, p)) return true;
    if (!p) return false;
    for (const post of this.frontier.posts) {
      if (post.state === 'oculto' || !this.fog.known(post.def.x, post.def.z)) continue;
      if (Math.hypot(p.x - post.def.x, p.z - post.def.z) < Math.min(14, post.def.r * 0.45)) {
        this.openPost(post);
        return true;
      }
    }
    return false;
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
    if (!this.active) return;
    this.fleet.update(dt);
    this.frontier.update(dt);
    this.fog.update(dt, () => this.sources());
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      if (this.stage === 0) {
        const steps = this.foundation();
        this.tracker?.set('Fundação', steps);
        if (!this.letter && this.letterT < 0 && steps.every((s) => s.done)) this.letterT = CAMPAIGN.letterDelay;
      } else if (this.stage === 1 || this.stage === 2) {
        this.refreshTracker();
        if (this.stage === 2 && this.stage2Done()) this.goStage(3);
      }
    }
    if (this.letterT >= 0) {
      this.letterT -= dt;
      if (this.letterT < 0) this.deliverLetter();
    }
  }

  /** o que enxerga: unidades, navios e edifícios do reino */
  private sources(): FowSource[] {
    const g = this.g, s: FowSource[] = [], S = FOW.sight;
    for (const u of g.units.units) if (u.faction === 'kingdom' && u.alive) s.push({ x: u.pos.x, z: u.pos.z, r: u.kind === 'worker' ? S.worker : S.soldier });
    for (const sh of g.naval.ships) if (sh.faction === 'kingdom' && sh.state !== 'sunk') s.push({ x: sh.x, z: sh.z, r: S.ship });
    for (const b of g.kc.buildings.buildings) s.push({ x: b.pos.x, z: b.pos.z, r: S.building });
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
  private open(node: HTMLElement, onClose?: () => void, pause = true) {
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

  // ======================================================================== salvamento
  serialize() {
    if (!this.active) return null;
    return { stage: this.stage, letter: this.letter, seen: this.seen, fog: this.fog.serialize(), posts: this.frontier.serialize(), fleet: this.fleet.serialize() };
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
  }
  /** depois de recriar unidades e navios (Save): tripulações a bordo e colonos */
  afterLoad(d: ReturnType<Campaign['serialize']> | undefined) {
    if (!d) return;
    this.fleet.restore(d.fleet);
    this.refreshTracker();
  }
}
