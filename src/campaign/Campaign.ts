import type { Game } from '../core/Game';
import { el, icon } from '../ui/KingdomUI';
import { Tracker } from '../ui/Advisors';
import { pushBack, dropBack } from '../ui/BackStack';
import { FogOfWar, FOW, type FowSource } from './FogOfWar';
import { BRANOR_LETTER, CAMPAIGN, STAGES } from './CampaignConfig';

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
  private tracker: Tracker | null = null;
  private checkT = 0;
  private letterT = -1;
  private journalBtn: HTMLElement | null = null;
  private modal: HTMLElement | null = null;

  constructor(private g: Game) {}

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
  }

  private mountUi() {
    document.body.classList.add('campaign');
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
    else this.tracker.set(st.title, [{ text: st.goal, done: false }]);
  }

  update(dt: number) {
    if (!this.active) return;
    this.fog.update(dt, () => this.sources());
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      if (this.stage === 0) {
        const steps = this.foundation();
        this.tracker?.set('Fundação', steps);
        if (!this.letter && this.letterT < 0 && steps.every((s) => s.done)) this.letterT = CAMPAIGN.letterDelay;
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
  private deliverLetter() {
    this.letter = true;
    this.stage = 1;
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
    return { stage: this.stage, letter: this.letter, seen: this.seen, fog: this.fog.serialize() };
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
  }
}
