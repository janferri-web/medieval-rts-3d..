import { icon, IconName } from './Icons';
import { STORM } from '../storm/StormConfig';

export type Speaker = 'aldren' | 'valerius' | 'tharok' | 'kael';

export const SPEAKERS: Record<Speaker, { name: string; role: string; icon: IconName }> = {
  aldren: { name: 'Aldren', role: 'Conselheiro real', icon: 'advisor' },
  valerius: { name: 'Valerius', role: 'General', icon: 'general' },
  tharok: { name: 'Tharok', role: 'Senhor da Tempestade', icon: 'tribe' },
  kael: { name: 'Kael', role: 'Mestre da Tempestade', icon: 'hero' },
};

export interface AdviceEntry {
  who: Speaker;
  text: string;
  /** tempo de jogo (s) */
  at: number;
  /** tema (evita repetição de conselhos espontâneos) */
  topic?: string;
}

const el = (tag: string, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

/** retrato renderizado do próprio modelo 3D (com ícone de reserva se a imagem faltar) */
export function portrait(who: Speaker, cls = 'aportrait') {
  const src = `${import.meta.env.BASE_URL}ui/portraits/${who}.webp`;
  return `<div class="${cls}"><img src="${src}" alt="" onerror="this.remove()">${icon(SPEAKERS[who].icon)}</div>`;
}

/**
 * Conselheiros: avisos com retrato que não bloqueiam o jogo (somem em 8–12 s, botão fechar), um
 * de cada vez em fila, e histórico guardado no Salão Real (aba "Conselho").
 */
export class Advisors {
  readonly history: AdviceEntry[] = [];
  private queue: AdviceEntry[] = [];
  private box = el('div', 'advisors');
  private cur: { e: HTMLElement; t: number } | null = null;
  private lastTopic = new Map<string, number>();
  lastSpontaneous = -1e9;
  onShow?: (e: AdviceEntry) => void;
  /** relógio de jogo (s) */
  clock = 0;

  constructor() {
    document.body.appendChild(this.box);
  }

  /** fala de um conselheiro (eventos da narrativa: sempre mostrada) */
  say(who: Speaker, text: string, topic?: string) {
    const e: AdviceEntry = { who, text, at: this.clock, topic };
    this.queue.push(e);
    this.history.push(e);
    while (this.history.length > STORM.advisors.history) this.history.shift();
    if (topic) this.lastTopic.set(topic, this.clock);
  }

  /** conselho espontâneo baseado em dados: respeita o intervalo mínimo e não repete o tema */
  advise(who: Speaker, topic: string, text: string) {
    const A = STORM.advisors;
    if (this.clock - this.lastSpontaneous < A.gap) return false;
    const last = this.lastTopic.get(topic);
    if (last !== undefined && this.clock - last < A.repeat) return false;
    if (this.queue.length) return false;
    this.lastSpontaneous = this.clock;
    this.say(who, text, topic);
    return true;
  }

  get busy() {
    return !!this.cur || this.queue.length > 0;
  }

  update(dt: number) {
    this.clock += dt;
  }

  /** quadro (tempo real, independe da escala da simulação) */
  frame(rdt: number) {
    if (this.cur) {
      this.cur.t -= rdt;
      if (this.cur.t <= 0) this.dismiss();
      return;
    }
    const e = this.queue.shift();
    if (!e) return;
    const s = SPEAKERS[e.who];
    const node = el('div', `advice ${e.who}`, `${portrait(e.who)}<div class="atext"><div class="awho">${s.name}<small>${s.role}</small></div><div class="aline">${e.text}</div></div>`);
    const close = el('button', 'aclose', '×');
    close.onclick = (ev) => {
      ev.stopPropagation();
      this.dismiss();
    };
    node.appendChild(close);
    node.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    // duração proporcional ao texto (8–12 s)
    const dur = Math.min(12, Math.max(8, STORM.advisors.duration * (0.55 + e.text.length / 260)));
    const bar = el('div', 'atime');
    bar.style.animationDuration = `${dur}s`;
    node.appendChild(bar);
    this.box.appendChild(node);
    requestAnimationFrame(() => node.classList.add('in'));
    this.cur = { e: node, t: dur };
    this.onShow?.(e);
  }

  dismiss() {
    if (!this.cur) return;
    const n = this.cur.e;
    n.classList.remove('in');
    n.classList.add('out');
    setTimeout(() => n.remove(), 400);
    this.cur = null;
  }

  /** aba "Conselho" do Salão Real */
  renderHistory(body: HTMLElement) {
    if (!this.history.length) {
      body.appendChild(el('div', 'desc', 'Nenhum conselho registrado ainda.'));
      return;
    }
    const list = el('div', 'ahist');
    for (const e of [...this.history].reverse()) {
      const m = Math.floor(e.at / 60), s = Math.floor(e.at % 60);
      list.appendChild(el('div', 'hrow', `${portrait(e.who, 'hportrait')}<div><div class="awho">${SPEAKERS[e.who].name}<small>${m}:${String(s).padStart(2, '0')}</small></div><div class="aline">${e.text}</div></div>`));
    }
    body.appendChild(list);
  }

  serialize() {
    return { history: this.history.map((h) => ({ ...h })), clock: this.clock, topics: [...this.lastTopic] };
  }
  load(d: ReturnType<Advisors['serialize']>) {
    this.history.length = 0;
    this.history.push(...d.history);
    this.clock = d.clock;
    this.lastTopic = new Map(d.topics);
    this.queue.length = 0;
    this.dismiss();
  }
}

/** painel pequeno de investigação (objetivo atual do arco, opcional) */
export class Tracker {
  readonly el = el('div', 'tracker');
  private open = true;
  constructor() {
    document.body.appendChild(this.el);
    this.el.hidden = true;
    this.el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    this.el.onclick = () => {
      this.open = !this.open;
      this.el.classList.toggle('closed', !this.open);
    };
  }
  set(title: string, steps: { text: string; done: boolean }[] | null) {
    if (!steps) {
      this.el.hidden = true;
      return;
    }
    this.el.hidden = false;
    this.el.innerHTML = `<div class="ttitle">${icon('quest')}<span>${title}</span></div>` + steps.map((s) => `<div class="tstep${s.done ? ' ok' : ''}">${s.done ? icon('check') : '<i></i>'}<span>${s.text}</span></div>`).join('');
  }
}
