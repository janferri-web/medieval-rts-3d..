import type { InvasionScenario } from '../naval/Invasion';

/**
 * Painel de testes temporário da invasão naval (canto superior esquerdo, recolhível).
 * Controles de simulação, acompanhamento de navio e ficha do navio selecionado.
 */
export class NavalPanel {
  readonly el: HTMLDivElement;
  private body: HTMLDivElement;
  private status: HTMLDivElement;
  private ship: HTMLDivElement;
  private log: HTMLDivElement;
  private speedBtns: HTMLButtonElement[] = [];
  private followBtn!: HTMLButtonElement;
  follow = false;
  onSpeed?: (s: number) => void;
  onFollow?: (on: boolean) => void;

  constructor(private sc: InvasionScenario) {
    const el = (this.el = document.createElement('div'));
    el.className = 'navpanel';
    const head = document.createElement('button');
    head.className = 'navtoggle';
    head.textContent = '⚓ Invasão naval';
    this.body = document.createElement('div');
    this.body.className = 'navbody';
    head.onclick = () => {
      this.body.hidden = !this.body.hidden;
      el.classList.toggle('open', !this.body.hidden);
    };
    el.append(head, this.body);
    const row = (...b: HTMLElement[]) => {
      const r = document.createElement('div');
      r.className = 'navrow';
      r.append(...b);
      this.body.appendChild(r);
      return r;
    };
    const btn = (label: string, fn: () => void, title = label) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.title = title;
      b.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      return b;
    };
    row(
      btn('▶ Iniciar invasão naval', () => {
        sc.start();
        this.setSpeed(1);
      }),
      btn('↺ Reiniciar', () => {
        sc.start();
        this.setSpeed(1);
      }),
    );
    const pause = btn('❚❚ Pausar', () => this.setSpeed(0));
    const normal = btn('1× Normal', () => this.setSpeed(1));
    const slow = btn('¼× Câmera lenta', () => this.setSpeed(0.25));
    this.speedBtns = [pause, normal, slow];
    row(pause, normal, slow);
    this.followBtn = btn('◎ Acompanhar navio', () => this.setFollow(true));
    row(this.followBtn, btn('✥ Câmera livre', () => this.setFollow(false)));
    this.status = document.createElement('div');
    this.status.className = 'navstatus';
    this.ship = document.createElement('div');
    this.ship.className = 'navship';
    this.log = document.createElement('div');
    this.log.className = 'navlog';
    this.body.append(this.status, this.ship, this.log);
    document.body.appendChild(el);
    this.body.hidden = false;
    el.classList.add('open');
    this.setSpeed(1);
    this.refresh();
  }

  setSpeed(s: number) {
    this.speedBtns.forEach((b, i) => b.classList.toggle('active', [0, 1, 0.25][i] === s));
    this.onSpeed?.(s);
  }

  setFollow(on: boolean) {
    this.follow = on && !!this.sc.selectedShip;
    this.followBtn.classList.toggle('active', this.follow);
    this.onFollow?.(this.follow);
  }

  refresh() {
    const sc = this.sc;
    const st = sc.stats();
    const t = `${Math.floor(sc.elapsed / 60)}:${String(Math.floor(sc.elapsed % 60)).padStart(2, '0')}`;
    this.status.innerHTML = sc.phase
      ? `<b>Fase:</b> ${sc.phaseName} · ${t}<br><span class="inv">■</span> Invasores: ${st.inv.ships} navios, ${st.inv.land} guerreiros<br><span class="def">■</span> Reino: ${st.def.ships} navios, ${st.def.land} guerreiros · castelo ${st.castle}%`
      : 'Pronto. Toque em <b>Iniciar invasão naval</b>.';
    const s = sc.selectedShip;
    if (s) {
      const i = sc.shipInfo(s);
      this.ship.innerHTML = `<b>${i.title}</b><br>${i.lines.join('<br>')}`;
      this.ship.hidden = false;
    } else {
      this.ship.innerHTML = sc.phase ? '<i>Toque em um navio para ver a ficha.</i>' : '';
    }
    if (this.follow && (!s || s.state === 'sunk')) this.setFollow(false);
    this.log.innerHTML = sc.log.map((l) => `<div>${l}</div>`).join('');
  }
}
