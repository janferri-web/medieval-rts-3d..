import { el, icon } from '../ui/KingdomUI';
import type { IconName } from '../ui/Icons';
import { pushBack, dropBack } from '../ui/BackStack';
import { GEAR, GEAR_SLOTS, SLOT_NAME, gearStats, type GearId, type GearSpec, type GearSlot } from './Gear';
import type { Adventure, Interaction } from './Adventure';

interface DlgButton {
  label: string;
  primary?: boolean;
  fn?: () => void;
}

/**
 * Interface do modo Guerreiro por cima dos controles de terceira pessoa: linha do objetivo,
 * ação de proximidade (Conversar, Comprar, Coletar, Embarcar...), mira do arco, botões pequenos
 * de Missões e Inventário, mensagens do rei, diário de missões, inventário e Loja do Armeiro.
 * Painéis fecham pelo X, pelo Esc e pelo Voltar do Android.
 */
export class ArvenHud {
  readonly root = el('div', 'ahud');
  private obj = el('div', 'aobj');
  private act = el('button', 'aact');
  private cross = el('div', 'across', icon('aim'));
  private side = el('div', 'aside');
  private coins = el('div', 'acoins');
  private panel: HTMLElement | null = null;
  private panelClose: (() => void) | null = null;
  private dlg: HTMLElement | null = null;
  private dlgClose: (() => void) | null = null;
  private actFor: Interaction | null = null;
  /** algum painel ou mensagem aberto (os controles de jogo ficam por baixo) */
  get busy() {
    return !!this.panel || !!this.dlg;
  }
  get dialogOpen() {
    return !!this.dlg;
  }

  constructor(private a: Adventure) {
    this.root.hidden = true;
    const sbtn = (ic: IconName, label: string, fn: () => void, cls = '') => {
      const b = el('button', 'asbtn ' + cls, `${icon(ic)}<span>${label}</span>`);
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      this.side.appendChild(b);
      return b;
    };
    sbtn('quest', 'Missões', () => this.openJournal(), 'q');
    sbtn('bag', 'Inventário', () => this.openInventory(), 'i');
    sbtn('menu', 'Menu', () => this.a.g.toggleMenu(), 'm');
    this.act.hidden = true;
    this.act.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.actFor?.run();
    });
    this.cross.hidden = true;
    this.obj.hidden = true;
    this.root.append(this.obj, this.act, this.cross, this.side, this.coins);
    document.body.appendChild(this.root);
  }

  show(on: boolean) {
    this.root.hidden = !on;
  }

  /** objetivo acompanhado e distância até ele (m) */
  setObjective(text: string | null, dist: number | null) {
    this.obj.hidden = !text;
    if (!text) return;
    const html = `<i></i><span>${text}</span>${dist !== null ? `<b>${dist >= 1000 ? (dist / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(dist) + ' m'}</b>` : ''}`;
    if (this.obj.dataset.h !== html) {
      this.obj.dataset.h = html;
      this.obj.innerHTML = html;
    }
  }
  setAction(i: Interaction | null) {
    if (i === this.actFor && (!i || this.act.dataset.l === i.label)) return;
    this.actFor = i;
    this.act.hidden = !i;
    if (!i) return;
    this.act.dataset.l = i.label;
    this.act.innerHTML = `${icon(i.icon)}<span>${i.label}</span>`;
  }
  setAim(on: boolean, ready: boolean) {
    this.cross.hidden = !on;
    this.cross.classList.toggle('wait', !ready);
  }
  setCoins(n: number) {
    const h = `${icon('coins')}<b>${n}</b>`;
    if (this.coins.dataset.h !== h) {
      this.coins.dataset.h = h;
      this.coins.innerHTML = h;
    }
  }
  /** chama a atenção para o botão Missões (missão nova disponível) */
  pulseMissions(on: boolean) {
    this.side.querySelector('.q')!.classList.toggle('pulse', on);
  }

  // ================================================================== mensagens
  /** mensagem em pergaminho (rei, recompensas, avisos) com botões; fecha pelo Voltar = último botão */
  dialog(o: { title: string; who?: string; ic?: IconName; text: string; extra?: string; buttons: DlgButton[]; onBack?: () => void }) {
    this.closeDialog();
    const ov = el('div', 'adlg');
    const box = el('div', 'adbox');
    box.innerHTML = `<header>${icon(o.ic ?? 'crown')}<div><small>${o.who ?? ''}</small><h3>${o.title}</h3></div></header><p>${o.text}</p>${o.extra ?? ''}`;
    const row = el('div', 'adrow');
    const close = () => {
      if (this.dlg !== ov) return;
      ov.remove();
      this.dlg = null;
      this.dlgClose = null;
      dropBack(back);
    };
    const back = () => {
      if (this.dlg !== ov) return;
      ov.remove();
      this.dlg = null;
      this.dlgClose = null;
      (o.onBack ?? o.buttons[o.buttons.length - 1]?.fn)?.();
    };
    for (const b of o.buttons) {
      const e = el('button', 'adbtn' + (b.primary ? ' primary' : ''), b.label);
      e.onclick = (ev) => {
        ev.stopPropagation();
        close();
        b.fn?.();
      };
      row.appendChild(e);
    }
    box.appendChild(row);
    ov.appendChild(box);
    for (const t of ['pointerdown', 'pointerup', 'click']) ov.addEventListener(t, (e) => e.stopPropagation());
    document.body.appendChild(ov);
    this.dlg = ov;
    this.dlgClose = close;
    pushBack(back);
  }
  closeDialog() {
    this.dlgClose?.();
  }

  // ================================================================== painéis
  private openPanel(cls: string, title: string, ic: IconName, render: (body: HTMLElement) => void) {
    this.closePanel();
    const ov = el('div', 'apanel ' + cls);
    const box = el('div', 'apbox');
    const head = el('header', '', `${icon(ic)}<h3>${title}</h3>`);
    const x = el('button', 'apx', icon('close'));
    const close = () => {
      if (this.panel !== ov) return;
      ov.remove();
      this.panel = null;
      this.panelClose = null;
      this.rerender = null;
      dropBack(back);
    };
    const back = () => {
      if (this.panel !== ov) return;
      ov.remove();
      this.panel = null;
      this.panelClose = null;
      this.rerender = null;
    };
    x.onclick = (e) => {
      e.stopPropagation();
      close();
    };
    head.appendChild(x);
    const body = el('div', 'apbody');
    box.append(head, body);
    ov.appendChild(box);
    for (const t of ['pointerdown', 'pointerup', 'click', 'wheel']) ov.addEventListener(t, (e) => e.stopPropagation());
    ov.addEventListener('pointerdown', (e) => {
      if (e.target === ov) close();
    });
    document.body.appendChild(ov);
    this.panel = ov;
    this.panelClose = close;
    this.rerender = () => {
      const st = body.scrollTop;
      body.innerHTML = '';
      render(body);
      body.scrollTop = st;
    };
    render(body);
    pushBack(back);
  }
  private rerender: (() => void) | null = null;
  closePanel() {
    this.panelClose?.();
  }
  /** redesenha o painel aberto (estado mudou) */
  refresh() {
    this.rerender?.();
  }

  // ------------------------------------------------------------------ diário de missões
  openJournal() {
    this.pulseMissions(false);
    this.openPanel('journal', 'Missões do rei', 'quest', (b) => {
      const a = this.a;
      let any = false;
      for (const m of a.missions) {
        if (m.state === 'locked') continue;
        any = true;
        const tracked = a.tracked === m.id;
        const c = el('div', 'amis ' + m.state + (tracked ? ' tracked' : ''));
        const st = m.state === 'done' ? 'Concluída' : m.state === 'available' ? 'Nova' : tracked ? 'Acompanhando' : 'Em andamento';
        c.innerHTML = `<div class="amh"><h4>${m.title}</h4><em>${st}</em></div><p>${m.brief}</p>` + (m.state === 'active' ? `<ul>${m.steps().map((s) => `<li class="${s.done ? 'ok' : s.now ? 'now' : ''}">${s.done ? icon('check') : '<i></i>'}<span>${s.text}</span></li>`).join('')}</ul>` : '');
        if (m.state === 'available') {
          const bt = el('button', 'adbtn primary', 'Ver a mensagem do rei');
          bt.onclick = () => {
            this.closePanel();
            m.offer();
          };
          c.appendChild(bt);
        } else if (m.state === 'active' && !tracked) {
          const bt = el('button', 'adbtn', 'Acompanhar');
          bt.onclick = () => {
            a.track(m.id);
            this.refresh();
          };
          c.appendChild(bt);
        }
        b.appendChild(c);
      }
      if (!any) b.appendChild(el('p', 'aempty', 'Nenhuma missão por enquanto. O rei mandará chamar quando precisar de você.'));
      const col = a.colonyLine();
      if (col) b.appendChild(el('div', 'amis note', `<div class="amh"><h4>Colônia da Enseada</h4></div><p>${col}</p>`));
    });
  }

  // ------------------------------------------------------------------ inventário
  private statsHtml(g: GearSpec, vs?: GearSpec) {
    const mine = vs && vs.id !== g.id ? gearStats(vs) : null;
    return `<div class="agst">${gearStats(g)
      .map((s, i) => {
        let cmp = '';
        if (mine) {
          const d = s.v - mine[i].v;
          const better = s.lowerBetter ? d < -1e-6 : d > 1e-6;
          const worse = s.lowerBetter ? d > 1e-6 : d < -1e-6;
          cmp = better ? `<i class="up">${icon('up')}</i>` : worse ? `<i class="dn">${icon('down')}</i>` : '<i class="eq">=</i>';
        }
        return `<span>${s.label} <b>${s.text}</b>${cmp}</span>`;
      })
      .join('')}</div>`;
  }
  openInventory() {
    this.openPanel('inv', 'Inventário de Arven', 'bag', (b) => {
      const c = this.a.arven;
      if (!c) return;
      const L = c.loadout;
      b.appendChild(el('div', 'apcoins', `${icon('coins')}<b>${L.coins}</b><span>moedas de Arven</span>`));
      for (const slot of GEAR_SLOTS) {
        const sec = el('section', 'agsec');
        sec.appendChild(el('h4', '', slot === 'sword' ? 'Espadas' : slot === 'bow' ? 'Arcos' : slot === 'shield' ? 'Escudos' : 'Armaduras'));
        const eq = L.get(slot);
        for (const g of L.list(slot)) {
          const on = eq.id === g.id;
          const card = el('div', 'agear' + (on ? ' on' : ''), `${icon(g.icon)}<div><b>${g.name}</b><small>${g.desc}</small>${this.statsHtml(g, on ? undefined : eq)}</div>`);
          if (on) card.appendChild(el('em', '', 'Equipado'));
          else {
            const bt = el('button', 'adbtn', 'Equipar');
            bt.onclick = () => {
              L.equip(g.id);
              this.a.toast(`${g.name} equipado`, g.icon);
              this.refresh();
            };
            card.appendChild(bt);
          }
          sec.appendChild(card);
        }
        b.appendChild(sec);
      }
      const sec = el('section', 'agsec');
      sec.appendChild(el('h4', '', 'Materiais'));
      const mats = c.inventory.list();
      if (!mats.length) sec.appendChild(el('p', 'aempty', 'Nenhum material. Couro vem dos lobos da floresta; metais raros, dos espólios.'));
      for (const it of mats) sec.appendChild(el('div', 'agear mat', `${icon(it.icon)}<div><b>${it.name} ×${it.n}</b><small>${it.desc}</small></div>`));
      b.appendChild(sec);
    });
  }

  // ------------------------------------------------------------------ Loja do Armeiro
  private shopTab: GearSlot = 'shield';
  private justBought: GearId | null = null;
  openShop() {
    this.justBought = null;
    this.openPanel('shop', 'Loja do Armeiro', 'anvil', (b) => {
      const c = this.a.arven;
      if (!c) return;
      const L = c.loadout;
      b.appendChild(el('div', 'apcoins', `${icon('coins')}<b>${L.coins}</b><span>seu saldo</span>`));
      const tabs = el('div', 'atabs');
      for (const s of GEAR_SLOTS) {
        const t = el('button', s === this.shopTab ? 'on' : '', `${icon(s === 'sword' ? 'sword' : s === 'bow' ? 'gBow' : s === 'shield' ? 'gShield' : 'gArmor')}<span>${SLOT_NAME[s]}s</span>`);
        t.onclick = () => {
          this.shopTab = s;
          this.refresh();
        };
        tabs.appendChild(t);
      }
      b.appendChild(tabs);
      const eq = L.get(this.shopTab);
      b.appendChild(el('div', 'aeq', `<span>Em uso:</span> ${icon(eq.icon)}<b>${eq.name}</b>${this.statsHtml(eq)}`));
      for (const id of Object.keys(GEAR) as GearId[]) {
        const g = GEAR[id];
        if (g.slot !== this.shopTab || g.price <= 0) continue;
        const owned = L.has(id), on = eq.id === id;
        const card = el('div', 'agear sale' + (on ? ' on' : ''), `${icon(g.icon)}<div><b>${g.name}</b><small>${g.desc}</small>${this.statsHtml(g, eq)}</div>`);
        const right = el('div', 'aprice');
        if (this.justBought === id && !on) {
          right.innerHTML = '<small>Comprado</small>';
          const e1 = el('button', 'adbtn primary', 'Equipar agora');
          e1.onclick = () => {
            L.equip(id);
            this.justBought = null;
            this.a.toast(`${g.name} equipado`, g.icon);
            this.refresh();
          };
          const e2 = el('button', 'adbtn', 'Guardar');
          e2.onclick = () => {
            this.justBought = null;
            this.refresh();
          };
          right.append(e1, e2);
        } else if (owned) {
          right.innerHTML = `<em>${on ? 'Equipado' : 'No inventário'}</em>`;
          if (!on) {
            const e1 = el('button', 'adbtn', 'Equipar');
            e1.onclick = () => {
              L.equip(id);
              this.refresh();
            };
            right.appendChild(e1);
          }
        } else {
          right.innerHTML = `<span class="apr${L.coins < g.price ? ' poor' : ''}">${icon('coins')}<b>${g.price}</b></span>`;
          const bt = el('button', 'adbtn primary', 'Comprar') as HTMLButtonElement;
          bt.disabled = L.coins < g.price;
          bt.onclick = () => {
            const r = L.buy(id);
            if (r === 'ok') {
              this.justBought = id;
              this.a.toast(`Comprado: ${g.name} (−${g.price} moedas)`, 'coins');
            } else if (r === 'poor') this.a.toast('Moedas insuficientes', 'coins');
            this.refresh();
          };
          right.appendChild(bt);
        }
        card.appendChild(right);
        b.appendChild(card);
      }
    });
  }

  /** recompensa do rei: moedas + peça, com "Equipar agora" / "Guardar" */
  reward(o: { title: string; text: string; coins: number; gear: GearId; then: () => void }) {
    const g = GEAR[o.gear];
    const eq = this.a.arven!.loadout.get(g.slot);
    this.dialog({
      title: o.title,
      who: 'Mensagem do rei',
      text: o.text,
      extra: `<div class="arew"><div class="apcoins">${icon('coins')}<b>+${o.coins}</b><span>moedas para Arven</span></div><div class="agear">${icon(g.icon)}<div><b>${g.name}</b><small>${g.desc}</small>${this.statsHtml(g, eq)}</div></div></div>`,
      buttons: [
        {
          label: 'Equipar agora',
          primary: true,
          fn: () => {
            this.a.arven!.loadout.equip(o.gear);
            this.a.toast(`${g.name} equipado`, g.icon);
            o.then();
          },
        },
        { label: 'Guardar', fn: o.then },
      ],
    });
  }
}
