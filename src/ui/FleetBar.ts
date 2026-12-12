import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Ship } from '../naval/Ship';
import type { Unit } from '../units/Unit';
import { Diplomacy } from '../combat/Factions';
import { playerShipAI } from '../campaign/FalconSea';
import { el } from './KingdomUI';
import { icon } from './Icons';

/**
 * Painel compacto da frota (canto esquerdo): um botão por navio do reino com a resistência do casco e
 * quantos vão a bordo; "Todos" seleciona a frota inteira. Com navios selecionados:
 *  - Atacar: cada navio de guerra vai contra o navio inimigo mais próximo dele (ou, tocando num
 *    navio inimigo, todos atacam aquele);
 *  - Mover: toque na água — os navios seguem em linha, lado a lado, até lá;
 *  - Desembarcar: perto da costa, todos descem na praia mais próxima; longe, toque na margem e cada
 *    navio procura o seu trecho dela;
 *  - Parar.
 * Um navio sozinho continua abrindo o painel completo pelo toque no casco (`CampaignFleet`).
 */
export class FleetBar {
  private root = el('div', 'fbar');
  readonly sel = new Set<Ship>();
  private pending: 'sail' | 'land' | null = null;
  private open = true;
  private sig = '';
  private t = 0;

  constructor(private g: Game) {
    document.body.appendChild(this.root);
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  private get fleet() {
    return this.g.campaign.fleet;
  }
  private ships() {
    return this.fleet.ships();
  }
  private warship(s: Ship) {
    return s.guns.length > 0 && s.state === 'ok';
  }
  private aboard(s: Ship) {
    return s.aboard.length + (this.fleet.extraAboard?.(s).length ?? 0);
  }

  update(dt: number) {
    if ((this.t -= dt) > 0) return;
    this.t = 0.4;
    for (const s of [...this.sel]) if (!s.alive) this.sel.delete(s);
    const list = this.ships();
    const sig = `${this.open}|${this.pending}|` + list.map((s) => `${s.name}:${Math.round(s.hpFrac * 10)}:${this.aboard(s)}:${this.sel.has(s) ? 1 : 0}:${s.ai?.order.kind ?? ''}`).join(',');
    if (sig === this.sig) return;
    this.sig = sig;
    this.render(list);
  }

  private btn(cls: string, html: string, title: string, fn: () => void, disabled = false) {
    const b = el('button', cls, html) as HTMLButtonElement;
    b.title = title;
    b.disabled = disabled;
    b.onclick = (e) => {
      e.stopPropagation();
      fn();
      this.sig = '';
      this.t = 0;
    };
    return b;
  }

  private render(list: Ship[]) {
    const r = this.root;
    r.innerHTML = '';
    r.hidden = list.length === 0;
    if (!list.length) return;
    r.appendChild(this.btn('fhead' + (this.open ? ' on' : ''), `${icon('ship')}<b>${list.length}</b>`, 'Frota', () => (this.open = !this.open)));
    if (!this.open) return;
    const all = list.every((s) => this.sel.has(s));
    r.appendChild(
      this.btn('fship fall' + (all ? ' on' : ''), `<b>Todos</b>`, 'Selecionar a frota inteira', () => {
        if (all) this.sel.clear();
        else for (const s of list) this.sel.add(s);
      }),
    );
    for (const s of list) {
      const n = this.aboard(s);
      const hp = Math.max(0, Math.min(1, s.hpFrac));
      const col = hp > 0.6 ? '#7fc46a' : hp > 0.3 ? '#d8b04a' : '#d0583c';
      const fight = s.ai?.order.kind === 'engage' || s.ai?.order.kind === 'bombard';
      const short = s.name.split(' ').filter((w) => w.length > 2)[0]?.slice(0, 8) ?? s.name.slice(0, 8);
      const b = this.btn(
        'fship' + (this.sel.has(s) ? ' on' : '') + (fight ? ' fight' : ''),
        `<span class="fn">${short}</span>${n ? `<span class="fa">${n}</span>` : ''}<i class="fhp"><i style="width:${Math.round(hp * 100)}%;background:${col}"></i></i>`,
        `${s.name} — ${s.spec.name}`,
        () => {
          if (this.sel.has(s)) this.sel.delete(s);
          else this.sel.add(s);
        },
      );
      r.appendChild(b);
    }
    const sel = [...this.sel];
    if (!sel.length) return;
    const acts = el('div', 'facts');
    const guns = sel.filter((s) => this.warship(s));
    const loaded = sel.filter((s) => this.aboard(s) > 0 && !this.fleet.isBusy(s));
    acts.appendChild(this.btn('fact', icon('cannon') + '<i>Atacar</i>', 'Atacar: cada navio de guerra vai contra o inimigo mais próximo (ou toque num navio inimigo)', () => this.attackNearest(guns), !guns.length));
    acts.appendChild(this.btn('fact' + (this.pending === 'sail' ? ' on' : ''), icon('anchor') + '<i>Mover</i>', 'Mover: toque na água', () => this.ask('sail')));
    acts.appendChild(this.btn('fact' + (this.pending === 'land' ? ' on' : ''), icon('soldier') + '<i>Desemb.</i>', 'Desembarcar as tropas', () => this.landSel(loaded), !loaded.length));
    acts.appendChild(this.btn('fact', icon('hold') + '<i>Parar</i>', 'Parar', () => sel.forEach((s) => this.fleet.halt(s))));
    r.appendChild(acts);
  }

  private ask(kind: 'sail' | 'land') {
    this.pending = this.pending === kind ? null : kind;
    if (this.pending) this.g.kc.toasts.say(kind === 'sail' ? 'Toque na água para levar os navios' : 'Toque na margem para desembarcar', kind === 'sail' ? 'anchor' : 'back');
  }

  private enemies() {
    return this.g.naval.ships.filter((e) => e.alive && !e.struck && e.root.visible && Diplomacy.hostile(e.faction, 'kingdom'));
  }
  private engage(s: Ship, e: Ship) {
    const ai = playerShipAI(s, this.g.naval);
    ai.enemy = e;
    ai.order = { kind: 'engage' };
    ai.manual = 0;
  }
  private attackNearest(list: Ship[]) {
    const foes = this.enemies();
    if (!foes.length) return this.g.kc.toasts.say('Nenhum navio inimigo à vista', 'cannon');
    let n = 0;
    for (const s of list) {
      let best: Ship | null = null, bd = Infinity;
      for (const e of foes) {
        const d = Math.hypot(e.x - s.x, e.z - s.z);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      if (best) {
        this.engage(s, best);
        n++;
      }
    }
    this.g.kc.toasts.say(`${n} navio${n > 1 ? 's' : ''} ao ataque`, 'cannon');
  }

  /** desembarque: perto da costa, cada um na praia mais próxima; senão, pede a margem */
  private landSel(list: Ship[]) {
    // quem já está junto à costa desce logo; os outros esperam o toque na margem
    const far = list.filter((s) => s.navigating || !this.fleet.nearShore(s));
    for (const s of list) if (!far.includes(s)) this.fleet.landAll(s);
    if (!far.length) {
      this.pending = null;
      return;
    }
    this.ask('land');
  }

  /** linha lado a lado, perpendicular ao rumo médio, centrada no ponto */
  private spread(list: Ship[], p: THREE.Vector3, gap: number) {
    let cx = 0, cz = 0;
    for (const s of list) (cx += s.x), (cz += s.z);
    cx /= list.length;
    cz /= list.length;
    const a = Math.atan2(p.x - cx, p.z - cz);
    const rx = Math.cos(a), rz = -Math.sin(a);
    // os mais à direita vão para a direita (sem cruzar rotas)
    const sorted = [...list].sort((s, o) => (s.x - cx) * rx + (s.z - cz) * rz - ((o.x - cx) * rx + (o.z - cz) * rz));
    // até 4 por fileira; as fileiras seguintes ficam atrás (do lado de onde a frota vem)
    const per = Math.min(4, sorted.length), bx = -Math.sin(a), bz = -Math.cos(a);
    return sorted.map((s, i) => {
      const row = Math.floor(i / per), inRow = Math.min(per, sorted.length - row * per);
      const k = (i % per) - (inRow - 1) / 2, back = row * gap * 0.9;
      return { s, q: new THREE.Vector3(p.x + rx * k * gap + bx * back, 0, p.z + rz * k * gap + bz * back) };
    });
  }

  /** toque no mapa enquanto há navios selecionados no painel; true = consumiu */
  tap(ray: THREE.Ray, p: THREE.Vector3 | null): boolean {
    const sel = [...this.sel].filter((s) => s.alive);
    if (!sel.length) {
      this.pending = null;
      return false;
    }
    // navio inimigo tocado: todos os de guerra atacam aquele
    const e = this.fleet.pickEnemy(ray);
    if (e) {
      const guns = sel.filter((s) => this.warship(s));
      for (const s of guns) this.engage(s, e);
      if (guns.length) this.g.kc.toasts.say(`${guns.length} navio${guns.length > 1 ? 's' : ''}: atacar ${e.name}`, 'cannon');
      this.g.kc.army.marker(new THREE.Vector3(e.x, 0, e.z));
      return guns.length > 0;
    }
    if (!this.pending || !p) return false;
    const kind = this.pending;
    this.pending = null;
    this.sig = '';
    if (kind === 'sail') {
      const gap = Math.max(...sel.map((s) => s.spec.length)) * 1.15;
      for (const { s, q } of this.spread(sel.filter((s) => s.state === 'ok'), p, gap)) this.fleet.sail(s, q);
      this.g.kc.army.marker(p);
      return true;
    }
    const loaded = sel.filter((s) => this.aboard(s) > 0 && !this.fleet.isBusy(s));
    // cada navio no seu trecho da margem; se ali não houver praia, tenta o ponto tocado e depois a costa mais perto
    for (const { s, q } of this.spread(loaded, p, 26)) if (!this.fleet.land(s, q) && !this.fleet.land(s, p)) this.fleet.landAll(s);
    if (loaded.length) this.g.kc.toasts.say(`${loaded.length} navio${loaded.length > 1 ? 's' : ''} desembarcando`, 'back');
    return true;
  }
}

/** tropas do reino em terra (para "selecionar todo o exército") */
export function landArmy(g: Game): Unit[] {
  return g.units.units.filter((u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && !u.carrier && !u.transfer && !(u as unknown as { isChampion?: boolean }).isChampion && !(u as unknown as { quest?: boolean }).quest);
}
