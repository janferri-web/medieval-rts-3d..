import { icon, IconName } from '../ui/Icons';
import type { Champion } from './Champion';
import type { AbilityId } from './ChampionDef';
import { HERO } from './HeroConfig';
import { ITEMS, type ItemId } from './Inventory';

const el = (tag: string, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

/** botão de ação com anel de recarga (conic-gradient) e indicador de disponibilidade */
interface Btn {
  e: HTMLElement;
  ring: HTMLElement;
  txt: HTMLElement;
  id: string;
}

/**
 * Interface do modo guerreiro (Android, paisagem):
 *  - esquerda: joystick flutuante 360° (intensidade = andar/correr);
 *  - direita: Atacar, Defender (manter), Esquivar e as três habilidades, com recarga e custo;
 *  - arrastar em área livre gira a câmera (pinça aproxima/afasta);
 *  - suprema: segurar e arrastar escolhe a área (indicador no chão); soltar confirma;
 *    soltar sobre o "×" cancela;
 *  - topo: retrato (alterna os modos) e três barras — Vitalidade, Energia Elemental, Resistência.
 * No modo estratégico tudo some, exceto o botão-retrato (só depois de Kael liberado).
 */
export class HeroHud {
  readonly root = el('div', 'hhud');
  readonly toggle = el('button', 'htoggle');
  private layer = el('div', 'hlayer');
  private bars = el('div', 'hbars');
  private stick = el('div', 'hstick');
  private knob = el('div', 'hknob');
  private btns = new Map<string, Btn>();
  private cancel = el('div', 'hcancel', icon('close'));
  private ultInfo = el('div', 'hultinfo');
  private hint = el('div', 'hhint');
  /** bolsa (inventário): botão com contador e painel */
  readonly bag = el('button', 'hbag', `${icon('bag')}<b></b>`);
  /** inventário próprio (modo Guerreiro): substitui o painel simples da bolsa */
  onBag?: () => void;
  /** botões extras (modo Guerreiro) */
  onExtra?: (id: string) => void;
  readonly padEl!: HTMLElement;
  private inv = el('div', 'hinv');
  private champ: Champion | null = null;
  /** joystick: vetor de tela (-1..1, y para cima = frente) */
  readonly joy = { x: 0, y: 0, id: -1, cx: 0, cy: 0 };
  private cam = new Map<number, { x: number; y: number }>();
  private pinch0 = 0;
  blockHeld = false;
  /** mira da suprema em curso: deslocamento de tela desde o toque */
  aiming: { id: number; x0: number; y0: number; dx: number; dy: number; over: boolean } | null = null;
  onToggle?: () => void;
  onAttack?: () => void;
  onDodge?: () => void;
  onAbility?: (id: AbilityId) => void;
  onAimStart?: () => void;
  onAimEnd?: (confirm: boolean) => void;
  onOrbit?: (dx: number, dy: number) => void;
  onZoom?: (k: number) => void;
  private shown = false;

  constructor(portraitUrl: string) {
    this.toggle.innerHTML = `<img src="${portraitUrl}" alt="" onerror="this.remove()">${icon('hero')}<span class="hmode">${icon('sword')}</span>`;
    this.toggle.hidden = true;
    this.toggle.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.toggle.onclick = (e) => {
      e.stopPropagation();
      this.onToggle?.();
    };
    document.body.appendChild(this.toggle);

    this.root.hidden = true;
    this.root.append(this.layer, this.bars, this.stick, this.cancel, this.ultInfo, this.hint, this.bag, this.inv);
    this.inv.hidden = true;
    this.bag.title = 'Inventário';
    this.bag.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.bag.onclick = (e) => {
      e.stopPropagation();
      if (this.onBag) this.onBag();
      else this.showInventory(this.inv.hidden);
    };
    this.inv.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.stick.appendChild(this.knob);
    this.cancel.hidden = true;
    this.ultInfo.hidden = true;
    this.bars.innerHTML = ['hp', 'en', 'st']
      .map((k) => `<div class="hbar ${k}"><i></i><b></b><span>${k === 'hp' ? 'Vitalidade' : k === 'en' ? 'Energia' : 'Resistência'}</span></div>`)
      .join('');
    const pad = el('div', 'hpad');
    const mk = (id: string, ic: IconName, cls: string, label: string) => {
      const e = el('button', 'hbtn ' + cls, `<div class="hring"></div>${icon(ic)}<small class="htxt"></small><em>${label}</em>`);
      e.dataset.id = id;
      pad.appendChild(e);
      const b = { e, ring: e.querySelector('.hring') as HTMLElement, txt: e.querySelector('.htxt') as HTMLElement, id };
      this.btns.set(id, b);
      return e;
    };
    mk('attack', 'hAttack', 'big', 'Atacar');
    mk('block', 'hDefend', 'mid', 'Defender');
    mk('dodge', 'hDodge', 'mid', 'Esquivar');
    mk('blade', 'hBlade', 'ab a1', 'Lâmina');
    mk('dash', 'hDash', 'ab a2', 'Investida');
    mk('ultimate', 'hUlt', 'ab a3 ult', 'Fúria');
    (this as { padEl: HTMLElement }).padEl = pad;
    this.mk = mk;
    this.root.appendChild(pad);
    document.body.appendChild(this.root);
    this.wire(pad);
  }

  private mk!: (id: string, ic: IconName, cls: string, label: string) => HTMLElement;
  /** acrescenta um botão ao painel de ação (id livre → `onExtra`) */
  addButton(id: string, ic: IconName, cls: string, label: string) {
    return this.mk(id, ic, cls, label);
  }
  /** troca o ícone e o rótulo de um botão (ex.: atacar ↔ atirar) */
  setButton(id: string, ic: IconName, label: string) {
    const b = this.btns.get(id);
    if (!b) return;
    if (b.e.dataset.ic === ic) return;
    b.e.dataset.ic = ic;
    b.e.querySelector('svg')?.remove();
    b.ring.insertAdjacentHTML('afterend', icon(ic));
    (b.e.querySelector('em') as HTMLElement).textContent = label;
  }

  private wire(pad: HTMLElement) {
    // botões: ação no toque (sem esperar o "click"), vários dedos ao mesmo tempo
    pad.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest('.hbtn') as HTMLElement | null;
      e.stopPropagation();
      e.preventDefault();
      if (!b) return;
      const id = b.dataset.id!;
      b.classList.add('down');
      b.setPointerCapture(e.pointerId);
      if (id === 'attack') this.onAttack?.();
      else if (id === 'block') this.blockHeld = true;
      else if (id === 'dodge') this.onDodge?.();
      else if (id === 'ultimate') {
        this.aiming = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, over: false };
        this.cancel.hidden = false;
        this.onAimStart?.();
      } else if (id === 'blade' || id === 'dash') this.onAbility?.(id as AbilityId);
      else this.onExtra?.(id);
    });
    pad.addEventListener('pointermove', (e) => {
      const a = this.aiming;
      if (!a || a.id !== e.pointerId) return;
      a.dx = e.clientX - a.x0;
      a.dy = e.clientY - a.y0;
      const r = this.cancel.getBoundingClientRect();
      a.over = e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8;
      this.cancel.classList.toggle('on', a.over);
    });
    const up = (e: PointerEvent) => {
      const b = (e.target as HTMLElement).closest('.hbtn') as HTMLElement | null;
      b?.classList.remove('down');
      if (b?.dataset.id === 'block') this.blockHeld = false;
      const a = this.aiming;
      if (a && a.id === e.pointerId) {
        this.aiming = null;
        this.cancel.hidden = true;
        this.cancel.classList.remove('on');
        this.onAimEnd?.(!a.over && e.type === 'pointerup');
      }
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    // camada livre: joystick (metade esquerda, parte de baixo) ou órbita da câmera
    const L = this.layer;
    L.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      L.setPointerCapture(e.pointerId);
      const W = window.innerWidth, H = window.innerHeight;
      if (this.joy.id < 0 && e.clientX < W * 0.42 && e.clientY > H * 0.3) {
        this.joy.id = e.pointerId;
        this.joy.cx = e.clientX;
        this.joy.cy = e.clientY;
        this.stick.style.left = `${e.clientX}px`;
        this.stick.style.top = `${e.clientY}px`;
        this.stick.classList.add('on');
        this.setKnob(0, 0);
        return;
      }
      this.cam.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.cam.size === 2) {
        const [p, q] = [...this.cam.values()];
        this.pinch0 = Math.hypot(p.x - q.x, p.y - q.y);
      }
    });
    L.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joy.id) {
        const R = 56;
        let dx = e.clientX - this.joy.cx, dy = e.clientY - this.joy.cy;
        const l = Math.hypot(dx, dy);
        if (l > R) {
          dx *= R / l;
          dy *= R / l;
        }
        this.joy.x = dx / R;
        this.joy.y = -dy / R;
        this.setKnob(dx, dy);
        return;
      }
      const c = this.cam.get(e.pointerId);
      if (!c) return;
      if (this.cam.size >= 2) {
        c.x = e.clientX;
        c.y = e.clientY;
        const [p, q] = [...this.cam.values()];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (this.pinch0 > 0 && d > 0) this.onZoom?.(this.pinch0 / d);
        this.pinch0 = d;
        return;
      }
      this.onOrbit?.(e.clientX - c.x, e.clientY - c.y);
      c.x = e.clientX;
      c.y = e.clientY;
    });
    const lup = (e: PointerEvent) => {
      if (e.pointerId === this.joy.id) {
        this.joy.id = -1;
        this.joy.x = this.joy.y = 0;
        this.stick.classList.remove('on');
        this.stick.style.left = '';
        this.stick.style.top = '';
        this.setKnob(0, 0);
      }
      this.cam.delete(e.pointerId);
      this.pinch0 = 0;
    };
    L.addEventListener('pointerup', lup);
    L.addEventListener('pointercancel', lup);
    L.addEventListener('wheel', (e) => this.onZoom?.(e.deltaY > 0 ? 1.08 : 0.93), { passive: true });
    for (const n of [this.bars, this.stick, this.cancel]) n.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  private setKnob(dx: number, dy: number) {
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  /** botão-retrato disponível (Kael liberado) */
  setAvailable(on: boolean) {
    this.toggle.hidden = !on;
  }
  show(on: boolean) {
    this.shown = on;
    this.root.hidden = !on;
    this.toggle.classList.toggle('active', on);
    this.toggle.querySelector('.hmode')!.innerHTML = icon(on ? 'crown' : 'sword');
    if (!on) {
      this.joy.id = -1;
      this.joy.x = this.joy.y = 0;
      this.blockHeld = false;
      this.cam.clear();
      this.aiming = null;
      this.cancel.hidden = true;
    }
  }
  /** aviso curto no centro (energia insuficiente, fora de alcance...) */
  /** abre/fecha o painel do inventário */
  showInventory(on: boolean) {
    this.inv.hidden = !on;
    if (!on) return;
    const c = this.champ;
    const list = c ? c.inventory.list() : [];
    this.inv.innerHTML =
      `<header>${icon('bag')}<span>Inventário${c ? ' · ' + c.name : ''}</span><button class="hinvx">${icon('close')}</button></header>` +
      (list.length
        ? `<div class="hinvgrid">${list.map((it) => `<div class="hitem" title="${it.desc}">${icon(it.icon)}<b>×${it.n}</b><span>${it.name}</span><small>${it.desc}</small></div>`).join('')}</div>`
        : `<p class="hinvempty">${icon('wolf')} Vazio — derrube lobos na floresta para obter couro.</p>`);
    (this.inv.querySelector('.hinvx') as HTMLElement).onclick = (e) => {
      e.stopPropagation();
      this.showInventory(false);
    };
  }
  /** item recebido: aviso no centro e a bolsa pulsa */
  pickup(id: ItemId, n: number) {
    this.flash(`+${n} ${ITEMS[id].name}`);
    this.bag.classList.remove('pulse');
    void this.bag.offsetWidth;
    this.bag.classList.add('pulse');
    if (!this.inv.hidden) this.showInventory(true);
  }

  flash(text: string) {
    this.hint.textContent = text;
    this.hint.classList.remove('on');
    void this.hint.offsetWidth;
    this.hint.classList.add('on');
  }

  /** atualiza barras e botões (cada quadro, só com a interface visível) */
  update(c: Champion) {
    this.champ = c;
    const tot = c.inventory.total;
    const bn = this.bag.querySelector('b') as HTMLElement;
    if (bn.textContent !== (tot ? String(tot) : '')) bn.textContent = tot ? String(tot) : '';
    // retrato: vida em anel (também no modo estratégico)
    const hpK = c.hp / c.maxHp;
    this.toggle.style.setProperty('--hp', `${Math.round(hpK * 100)}%`);
    this.toggle.classList.toggle('down', c.incapacitated);
    if (!this.shown) return;
    const set = (k: string, v: number, max: number) => {
      const b = this.bars.querySelector(`.${k}`) as HTMLElement;
      (b.querySelector('i') as HTMLElement).style.width = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
      (b.querySelector('b') as HTMLElement).textContent = `${Math.ceil(v)}`;
    };
    set('hp', c.hp, c.maxHp);
    set('en', c.energy, c.maxEnergy);
    set('st', c.stamina, c.maxStamina);
    (this.bars.querySelector('.st') as HTMLElement).classList.toggle('low', c.stamina < 20);
    for (const a of c.kit.abilities) {
      const b = this.btns.get(a.id);
      if (!b) continue;
      const cdK = a.cd > 0 ? a.cd / a.cooldown : 0;
      const ready = c.kit.canUse(a.id);
      b.e.classList.toggle('cd', a.cd > 0);
      b.e.classList.toggle('noen', a.cd <= 0 && c.energy < a.energy);
      b.e.classList.toggle('ready', ready);
      b.e.classList.toggle('act', a.activeK > 0);
      b.ring.style.background =
        a.activeK > 0
          ? `conic-gradient(rgba(140,190,255,.85) ${a.activeK * 360}deg, transparent 0)`
          : cdK > 0
            ? `conic-gradient(transparent ${(1 - cdK) * 360}deg, rgba(10,14,24,.72) 0)`
            : 'none';
      b.txt.textContent = a.cd > 0 ? `${Math.ceil(a.cd)}` : `${a.energy}`;
    }
    const dis = (id: string, off: boolean) => this.btns.get(id)!.e.classList.toggle('off', off);
    dis('attack', c.stamina < HERO.kael.staminaCost.attack[0] * 0.5 || !c.free && c.mode !== 'attack');
    dis('dodge', c.stamina < HERO.kael.staminaCost.dodge * 0.5);
    dis('block', c.stamina < 4);
    const k = (c.kit as unknown as { ultCharge?: number }).ultCharge ?? 0;
    this.ultInfo.hidden = k <= 0;
    if (k > 0) this.ultInfo.innerHTML = `${icon('hUlt')}<span>Fúria Celestial</span><i style="width:${Math.round(k * 100)}%"></i>`;
  }
}
