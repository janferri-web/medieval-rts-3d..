import { ICON, icon, IconName } from './Icons';
import type { Cost, Economy, ResourceType } from '../game/Economy';

const RES_ICON: Record<ResourceType | 'coins', IconName> = {
  wood: 'wood', iron: 'iron', clay: 'clay', gold: 'gold', potato: 'potato', quinoa: 'quinoa', barley: 'barley', fava: 'fava', wool: 'wool', milk: 'milk', manure: 'manure', aeralite: 'aeralite', millet: 'millet', sorghum: 'sorghum', dates: 'dates', sulfur: 'sulfur', coins: 'coins',
};
export const resIcon = (r: ResourceType | 'coins') => icon(RES_ICON[r]);

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
export const fmt = (v: number) => (v >= 10000 ? `${(v / 1000).toFixed(0)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.floor(v)));

/** Custo com ícones (vermelho quando falta). */
export function costHtml(c: Cost, eco: Economy | null) {
  return Object.entries(c)
    .filter(([, v]) => v)
    .map(([k, v]) => {
      const have = !eco ? true : k === 'coins' ? eco.coins >= v! : eco.stock[k as ResourceType] >= v!;
      return `<span class="cost${have ? '' : ' lack'}">${resIcon(k as ResourceType | 'coins')}${v}</span>`;
    })
    .join('');
}

// ====================================================================== barra superior
export class TopBar {
  readonly el = el('div', 'topbar');
  private vals = new Map<string, HTMLElement>();
  private moodIcon: HTMLElement;
  onMenu?: () => void;

  constructor() {
    const item = (key: string, ic: string, title: string) => {
      const d = el('div', 'tb', `${ic}<span>0</span>`);
      d.title = title;
      this.vals.set(key, d.querySelector('span')!);
      this.el.appendChild(d);
      return d;
    };
    item('wood', icon('wood'), 'Madeira');
    item('iron', icon('iron'), 'Ferro');
    item('clay', icon('clay'), 'Argila');
    item('coins', icon('coins'), 'Ouro (caixa)');
    item('food', icon('food'), 'Alimentos');
    item('pop', icon('people'), 'População / capacidade');
    const m = item('mood', ICON.mood(60), 'Satisfação');
    this.moodIcon = m;
    const menu = el('button', 'tbmenu', icon('gear'));
    menu.title = 'Menu';
    menu.onclick = (e) => {
      e.stopPropagation();
      this.onMenu?.();
    };
    this.el.appendChild(menu);
    document.body.appendChild(this.el);
  }

  set(key: string, v: string) {
    const s = this.vals.get(key);
    if (s && s.textContent !== v) s.textContent = v;
  }
  setMood(v: number) {
    this.set('mood', `${Math.round(v)}%`);
    const svg = this.moodIcon.querySelector('svg');
    const want = v >= 65 ? 'g' : v >= 40 ? 'y' : 'r';
    if (svg && svg.dataset.k !== want) {
      svg.outerHTML = ICON.mood(v).replace('<svg ', `<svg data-k="${want}" `);
    }
  }
}

// ====================================================================== bolha de ações (contextual)
export interface Action {
  icon: IconName;
  label: string;
  fn: () => void;
  disabled?: boolean;
  badge?: string;
}
/** Botões de ação junto ao objeto tocado (aparece só na seleção). */
export class ActionBubble {
  readonly el = el('div', 'bubble');
  private anchor: (() => { x: number; y: number } | null) | null = null;
  constructor() {
    this.el.hidden = true;
    document.body.appendChild(this.el);
  }
  show(anchor: () => { x: number; y: number } | null, actions: Action[], title = '') {
    this.anchor = anchor;
    this.el.innerHTML = title ? `<div class="btitle">${title}</div>` : '';
    const row = el('div', 'brow');
    for (const a of actions) {
      const b = el('button', 'bbtn', `${icon(a.icon)}<span>${a.label}</span>${a.badge ? `<i>${a.badge}</i>` : ''}`);
      b.disabled = !!a.disabled;
      b.onclick = (e) => {
        e.stopPropagation();
        a.fn();
      };
      row.appendChild(b);
    }
    this.el.appendChild(row);
    this.el.hidden = false;
    this.update();
  }
  hide() {
    this.el.hidden = true;
    this.anchor = null;
  }
  get visible() {
    return !this.el.hidden;
  }
  update() {
    if (this.el.hidden || !this.anchor) return;
    const p = this.anchor();
    if (!p) return this.hide();
    const w = this.el.offsetWidth, h = this.el.offsetHeight;
    const x = Math.max(8, Math.min(innerWidth - w - 8, p.x - w / 2));
    const y = Math.max(46, Math.min(innerHeight - h - 8, p.y - h - 18));
    this.el.style.transform = `translate(${x}px, ${y}px)`;
  }
}

// ====================================================================== painel com abas
export interface Tab {
  id: string;
  label: string;
  icon: IconName;
  render: (body: HTMLElement) => void;
}
/** Painel compacto (pergaminho escuro) com abas horizontais. Fecha e devolve o mapa inteiro. */
export class Sheet {
  readonly el = el('div', 'sheet');
  private head = el('div', 'shead');
  private tabsEl = el('div', 'stabs');
  readonly body = el('div', 'sbody');
  private tabs: Tab[] = [];
  current = '';
  onClose?: () => void;
  key = '';
  constructor() {
    this.el.hidden = true;
    const close = el('button', 'sclose', icon('close'));
    close.onclick = (e) => {
      e.stopPropagation();
      this.close();
    };
    this.el.append(this.head, close, this.tabsEl, this.body);
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.touching = true;
      this.touchT = performance.now();
    });
    const up = () => {
      if (!this.touching) return;
      this.touching = false;
      this.touchT = performance.now();
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.el.addEventListener('scroll', () => (this.touchT = performance.now()), true);
    this.el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(this.el);
  }
  private touching = false;
  private touchT = -1e9;
  /**
   * Atualização periódica (números ao vivo): nunca redesenha enquanto o jogador toca, rola ou acabou
   * de mexer no painel — redesenhar no meio do toque trocava os controles e o valor "mudava sozinho".
   */
  refreshAuto() {
    if (this.touching || performance.now() - this.touchT < 2500) return;
    this.refresh();
  }
  open(key: string, title: string, img: string, tabs: Tab[], tab?: string) {
    this.key = key;
    this.head.innerHTML = `${img ? `<img src="${img}" alt="">` : ''}<span>${title}</span>`;
    this.tabs = tabs;
    this.tabsEl.innerHTML = '';
    this.tabsEl.hidden = tabs.length < 2;
    for (const t of tabs) {
      const b = el('button', 'stab', `${icon(t.icon)}<span>${t.label}</span>`);
      b.dataset.id = t.id;
      b.onclick = (e) => {
        e.stopPropagation();
        this.select(t.id);
      };
      this.tabsEl.appendChild(b);
    }
    this.el.hidden = false;
    this.select(tab && tabs.some((t) => t.id === tab) ? tab : tabs[0].id);
  }
  select(id: string) {
    this.current = id;
    for (const b of this.tabsEl.children) (b as HTMLElement).classList.toggle('on', (b as HTMLElement).dataset.id === id);
    this.refresh();
  }
  refresh() {
    const t = this.tabs.find((t) => t.id === this.current);
    if (!t || this.el.hidden) return;
    const st = this.body.scrollTop;
    this.body.innerHTML = '';
    t.render(this.body);
    this.body.scrollTop = st;
  }
  close() {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.key = '';
    this.onClose?.();
  }
  get isOpen() {
    return !this.el.hidden;
  }
}

// ====================================================================== painel compacto (lavoura, rebanho)
/**
 * Menu pequeno e ilustrado ao lado do mapa (lavouras e rebanhos): imagem, números grandes com
 * ícones, botões −/+ e ações com custo. Atualizado periodicamente enquanto aberto.
 */
export class MiniPanel {
  readonly el = el('div', 'mp');
  private head = el('div', 'mphead');
  readonly body = el('div', 'mpbody');
  private render: ((b: HTMLElement) => void) | null = null;
  key = '';
  onClose?: () => void;
  constructor() {
    this.el.hidden = true;
    const close = el('button', 'sclose', icon('close'));
    close.onclick = (e) => {
      e.stopPropagation();
      this.close();
    };
    this.el.append(this.head, close, this.body);
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.touchT = performance.now();
    });
    this.el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(this.el);
  }
  /** `img`: URL (miniatura renderizada) ou SVG; `level`: 0..2 (estrelas) */
  open(key: string, title: string, img: string, level: number, maxLevel: number, sub: string, render: (b: HTMLElement) => void) {
    this.key = key;
    this.render = render;
    const pic = img.startsWith('<svg') ? `<div class="mpimg">${img}</div>` : `<img class="mpimg" src="${img}" alt="">`;
    const stars = Array.from({ length: maxLevel }, (_, i) => `<span class="${i <= level ? 'on' : ''}">${icon('star')}</span>`).join('');
    this.head.innerHTML = `${pic}<div class="mpt"><b>${title}</b><div class="mplv">${stars}<small>Nv ${level + 1}</small></div><div class="mpsub">${sub}</div></div>`;
    this.el.hidden = false;
    this.refresh();
  }
  private touchT = -1e9;
  /** atualização periódica: espera o jogador terminar de tocar no painel (o botão não troca sob o dedo) */
  refreshAuto() {
    if (performance.now() - this.touchT < 1200) return;
    this.refresh();
  }
  setSub(html: string) {
    const s = this.head.querySelector('.mpsub');
    if (s && s.innerHTML !== html) s.innerHTML = html;
  }
  refresh() {
    if (this.el.hidden || !this.render) return;
    this.body.innerHTML = '';
    this.render(this.body);
  }
  close() {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.key = '';
    this.onClose?.();
  }
  hide() {
    this.el.hidden = true;
  }
  get isOpen() {
    return !this.el.hidden;
  }
}
/** número grande com ícone e rótulo curto (opcional: barra 0..1 e realce) */
export function chip(ic: string, value: string, label: string, frac?: number, extra = '') {
  const b = frac === undefined ? '' : `<i class="mpbar"><i style="width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%"></i>${extra}</i>`;
  return `<div class="mpc">${ic}<div><b>${value}</b><small>${label}</small>${b}</div></div>`;
}
/** linha de trabalhadores: − n/máx + */
export function stepper(ic: string, n: number, max: number, onMinus: () => void, onPlus: () => void, canPlus = true) {
  const row = el('div', 'mpstep', `${ic}`);
  const minus = el('button', 'mpbtn', icon('minus')) as HTMLButtonElement;
  const plus = el('button', 'mpbtn', icon('plus')) as HTMLButtonElement;
  const val = el('div', 'mpval', `<b>${n}</b><small>/${max}</small>`);
  minus.disabled = n <= 0;
  plus.disabled = n >= max || !canPlus;
  minus.onclick = (e) => {
    e.stopPropagation();
    onMinus();
  };
  plus.onclick = (e) => {
    e.stopPropagation();
    onPlus();
  };
  row.append(minus, val, plus);
  return row;
}
/** botão de ação compacto: ícone grande, rótulo e custo */
export function actBtn(ic: string, label: string, sub: string, fn: () => void, disabled = false) {
  const b = el('button', 'mpact', `${ic}<span>${label}</span><small>${sub}</small>`) as HTMLButtonElement;
  b.disabled = disabled;
  b.onclick = (e) => {
    e.stopPropagation();
    fn();
  };
  return b;
}

// ====================================================================== barra de posicionamento
/** Confirmar / Cancelar / Girar durante o posicionamento de edifícios e lavouras. */
export class PlaceBar {
  readonly el = el('div', 'placebar');
  private info = el('div', 'pinfo');
  private confirmBtn: HTMLButtonElement;
  onConfirm?: () => void;
  onCancel?: () => void;
  onRotate?: (dir: 1 | -1) => void;
  constructor() {
    this.el.hidden = true;
    const b = (ic: IconName, label: string, fn: () => void, cls = '') => {
      const x = el('button', 'pbtn ' + cls, `${icon(ic)}<span>${label}</span>`);
      x.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      return x;
    };
    const rl = b('rotate', '', () => this.onRotate?.(1), 'rot flip');
    const rr = b('rotate', '', () => this.onRotate?.(-1), 'rot');
    this.confirmBtn = b('check', 'Confirmar', () => this.onConfirm?.(), 'ok');
    this.el.append(this.info, rl, rr, b('close', 'Cancelar', () => this.onCancel?.(), 'no'), this.confirmBtn);
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(this.el);
  }
  show(rotate: boolean) {
    this.el.hidden = false;
    for (const r of this.el.querySelectorAll('.rot')) (r as HTMLElement).hidden = !rotate;
  }
  hide() {
    this.el.hidden = true;
  }
  setInfo(html: string, ok: boolean) {
    this.info.innerHTML = html;
    this.confirmBtn.disabled = !ok;
  }
}

// ====================================================================== avisos breves
export class Toasts {
  private el = el('div', 'toasts');
  constructor() {
    document.body.appendChild(this.el);
  }
  /** modo Guerreiro: só os avisos das missões aparecem (o resto do reino corre em silêncio) */
  missionOnly = false;
  say(html: string, ic: IconName = 'scroll', mission = false) {
    if (this.missionOnly && !mission) return;
    const t = el('div', 'toast', `${icon(ic)}<span>${html}</span>`);
    this.el.prepend(t);
    while (this.el.children.length > 3) this.el.lastChild!.remove();
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3800);
  }
}

// ====================================================================== utilitários de conteúdo
export function card(img: string, name: string, sub: string, btn: { label: string; fn: () => void; disabled?: boolean } | null, extra = '') {
  const c = el('div', 'card', `${img ? `<img src="${img}" alt="">` : ''}<div class="cname">${name}</div><div class="csub">${sub}</div>${extra}`);
  if (btn) {
    const b = el('button', 'cbtn', btn.label);
    b.disabled = !!btn.disabled;
    b.onclick = (e) => {
      e.stopPropagation();
      btn.fn();
    };
    c.appendChild(b);
  }
  return c;
}
export function bar(frac: number, label = '') {
  return `<div class="pbar"><div style="width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%"></div>${label ? `<span>${label}</span>` : ''}</div>`;
}
export { el, icon };
