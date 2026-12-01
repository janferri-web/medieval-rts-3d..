import type { ResourceType } from '../game/Economy';
import type { Unit } from '../units/Unit';
import type { Worker } from '../units/Worker';
import type { Soldier, SoldierDemo } from '../units/Soldier';

const ICONS: Record<ResourceType, string> = {
  wood: '<svg viewBox="0 0 24 24"><ellipse cx="7" cy="12" rx="4" ry="5" fill="#c9a66b"/><ellipse cx="7" cy="12" rx="2" ry="2.6" fill="#a07a44"/><rect x="7" y="7" width="13" height="10" fill="#7a5532"/><path d="M9 9h10M9 12h10M9 15h10" stroke="#5c3e22" stroke-width=".8"/></svg>',
  gold: '<svg viewBox="0 0 24 24"><path d="M3 18l4-8 5 2 4-5 5 11z" fill="#7d776d"/><path d="M8 13l3 1M13 11l2 3M16 9l2 4" stroke="#e8c04a" stroke-width="1.6"/></svg>',
  iron: '<svg viewBox="0 0 24 24"><path d="M3 18l4-9 6 1 3-4 5 12z" fill="#4c4440"/><path d="M7 12l3 2M12 10l3 4" stroke="#a2583a" stroke-width="1.6"/></svg>',
  clay: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="9" ry="4" fill="#8a5a3c"/><ellipse cx="12" cy="13" rx="6" ry="4" fill="#a36b47"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path d="M6 9c0-3 2-5 6-5s6 2 6 5l1 9c0 2-3 3-7 3s-7-1-7-3z" fill="#a08a62"/><path d="M8 6c2 1 6 1 8 0" stroke="#6d5a3a" stroke-width="1.4" fill="none"/><ellipse cx="10" cy="14" rx="2" ry="1.6" fill="#7a5a34"/><ellipse cx="14.5" cy="15.5" rx="1.8" ry="1.4" fill="#8a6a3e"/></svg>',
  wool: '<svg viewBox="0 0 24 24"><circle cx="8" cy="13" r="4.5" fill="#e6dfd0"/><circle cx="14" cy="11" r="5" fill="#f0ebe0"/><circle cx="16" cy="15" r="4" fill="#ddd5c4"/><circle cx="11" cy="16" r="3.5" fill="#e9e2d4"/></svg>',
};
const NAMES: Record<ResourceType, string> = { wood: 'Madeira', gold: 'Ouro', iron: 'Ferro', clay: 'Argila', food: 'Alimento', wool: 'Lã' };

/** Interface do jogo: barra de recursos (topo) e painel da unidade selecionada. */
export class GameUI {
  private values = new Map<ResourceType, HTMLElement>();
  private panel: HTMLDivElement;
  private title: HTMLDivElement;
  private status: HTMLDivElement;
  private actions: HTMLDivElement;
  onDemo?: (a: SoldierDemo) => void;

  constructor() {
    const bar = document.createElement('div');
    bar.className = 'resbar';
    for (const r of ['wood', 'gold', 'iron', 'clay', 'food', 'wool'] as ResourceType[]) {
      const item = document.createElement('div');
      item.className = 'res';
      item.title = NAMES[r];
      item.innerHTML = `${ICONS[r]}<span>0</span>`;
      this.values.set(r, item.querySelector('span')!);
      bar.appendChild(item);
    }
    document.body.appendChild(bar);
    this.panel = document.createElement('div');
    this.panel.className = 'unitpanel';
    this.panel.hidden = true;
    this.title = document.createElement('div');
    this.title.className = 'utitle';
    this.status = document.createElement('div');
    this.status.className = 'ustatus';
    this.actions = document.createElement('div');
    this.actions.className = 'uactions';
    this.panel.append(this.title, this.status, this.actions);
    document.body.appendChild(this.panel);
  }

  setResource(r: ResourceType, v: number) {
    const el = this.values.get(r)!;
    el.textContent = String(v);
    el.parentElement!.classList.remove('pulse');
    void el.parentElement!.offsetWidth;
    el.parentElement!.classList.add('pulse');
  }

  showUnit(u: Unit | null) {
    this.panel.hidden = !u;
    this.actions.innerHTML = '';
    if (!u) return;
    if (u.kind !== 'worker') {
      const demos: [SoldierDemo, string][] =
        u.kind === 'swordsman'
          ? [['draw', 'Sacar'], ['attackH', 'Golpe horizontal'], ['attackV', 'Golpe vertical'], ['block', 'Escudo'], ['hit', 'Impacto'], ['retreat', 'Recuar'], ['death', 'Queda'], ['rise', 'Levantar']]
          : [['combat', 'Guarda'], ['thrust', 'Estocada'], ['block', 'Defesa'], ['hit', 'Impacto'], ['retreat', 'Recuar'], ['death', 'Queda'], ['rise', 'Levantar']];
      for (const [a, label] of demos) {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = (e) => {
          e.stopPropagation();
          this.onDemo?.(a);
        };
        this.actions.appendChild(b);
      }
    }
    this.refresh(u);
  }

  refresh(u: Unit | null) {
    if (!u || this.panel.hidden) return;
    const kind = u.kind === 'worker' ? (u.avatar.variant.includes('_f_') ? 'Trabalhadora' : 'Trabalhador') : u.kind === 'swordsman' ? 'Espadachim' : u.kind === 'archer' ? 'Arqueiro' : 'Lanceiro';
    const side = u.faction === 'invaders' ? ' (invasor)' : '';
    this.title.textContent = `${u.name} — ${kind}${side}`;
    if (u.kind === 'worker') {
      const w = u as Worker;
      const job = w.job ? { wood: 'lenhador(a)', gold: 'mineração de ouro', iron: 'mineração de ferro', clay: 'argila' }[w.job] : 'sem tarefa';
      this.status.textContent = `${w.stateLabel} · ${job}${w.load ? ` · carga ${w.load}` : ''} · viagens ${w.trips}`;
    } else this.status.textContent = (u as Soldier).stateLabel;
  }
}
