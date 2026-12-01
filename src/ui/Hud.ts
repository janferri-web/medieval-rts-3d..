import { QUALITY_LEVELS, QualityLevel, saveQuality } from '../core/Quality';
import { icon } from './Icons';

const LABEL: Record<QualityLevel, string> = { low: 'Baixa', medium: 'Média', high: 'Alta' };

/** Interface mínima: FPS/estatísticas, seletor de qualidade e tela cheia. */
export class Hud {
  private stats: HTMLDivElement;
  private detailed = false;
  private frames = 0;
  private acc = 0;
  fps = 0;
  onCompass?: () => void;
  onRotate?: (dir: 1 | -1) => void;
  private compassEl?: HTMLButtonElement;
  setHeading(yaw: number) {
    if (this.compassEl) (this.compassEl.firstChild as HTMLElement).style.transform = `rotate(${yaw}rad)`;
  }

  constructor(current: QualityLevel) {
    const root = document.createElement('div');
    root.className = 'hud';
    this.stats = document.createElement('div');
    this.stats.className = 'stats off';
    this.stats.title = 'Toque para detalhes';
    this.stats.onclick = () => (this.detailed = !this.detailed);
    this.current = current;
    root.appendChild(this.stats);

    const group = document.createElement('div');
    group.className = 'group';
    for (const q of QUALITY_LEVELS) {
      const b = document.createElement('button');
      b.textContent = LABEL[q];
      if (q === current) b.classList.add('active');
      b.onclick = () => {
        if (q === current) return;
        saveQuality(q);
        const url = new URL(location.href);
        url.searchParams.delete('q');
        location.href = url.toString();
      };
      group.appendChild(b);
    }
    root.appendChild(group);

    // bússola: mostra o norte e volta a câmera para a orientação padrão
    const compass = document.createElement('button');
    compass.className = 'compass';
    compass.title = 'Voltar ao norte (girar: dois dedos / botão direito / Q-E)';
    compass.innerHTML = '<span>N</span>';
    compass.onclick = () => this.onCompass?.();
    this.compassEl = compass;
    const rotL = document.createElement('button');
    rotL.textContent = '⟲';
    rotL.title = 'Girar para a esquerda';
    rotL.onclick = () => this.onRotate?.(1);
    const rotR = document.createElement('button');
    rotR.textContent = '⟳';
    rotR.title = 'Girar para a direita';
    rotR.onclick = () => this.onRotate?.(-1);
    root.append(rotL, compass, rotR);

    document.body.appendChild(root);

    const rot = document.createElement('div');
    rot.className = 'rotate';
    rot.textContent = 'Gire o aparelho para a horizontal ↻';
    document.body.appendChild(rot);
  }

  private current: QualityLevel;
  private menu: HTMLDivElement | null = null;
  /** Menu do jogo (engrenagem da barra superior): salvar, carregar, novo jogo, qualidade, FPS e tela cheia. */
  toggleMenu(o: { save: () => void; load: () => void; fresh: () => void; hasSave: () => boolean }) {
    if (this.menu) {
      this.menu.remove();
      this.menu = null;
      return;
    }
    const m = document.createElement('div');
    m.className = 'menupop';
    const b = (ic: Parameters<typeof icon>[0], label: string, fn: () => void, on = false, disabled = false) => {
      const x = document.createElement('button');
      x.className = 'bbtn';
      x.innerHTML = `${icon(ic)}<span>${label}</span>`;
      if (on) x.style.borderColor = '#e2c27a';
      x.disabled = disabled;
      x.onclick = (e) => {
        e.stopPropagation();
        fn();
        this.menu?.remove();
        this.menu = null;
      };
      m.appendChild(x);
    };
    b('save', 'Salvar', o.save);
    b('load', 'Carregar', o.load, false, !o.hasSave());
    b('scroll', 'Novo jogo', o.fresh);
    for (const q of QUALITY_LEVELS)
      b('gear', `Gráficos: ${LABEL[q]}`, () => {
        if (q === this.current) return;
        saveQuality(q);
        const url = new URL(location.href);
        url.searchParams.delete('q');
        location.href = url.toString();
      }, q === this.current);
    b('clock', this.stats.classList.contains('off') ? 'Mostrar FPS' : 'Ocultar FPS', () => this.stats.classList.toggle('off'));
    if (document.fullscreenEnabled)
      b('menu', 'Tela cheia', async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else {
            await document.documentElement.requestFullscreen();
            const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
            await so.lock?.('landscape').catch(() => undefined);
          }
        } catch {
          /* ignora */
        }
      });
    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(m);
    this.menu = m;
  }

  update(dt: number, info: () => string) {
    this.frames++;
    this.acc += dt;
    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc;
      this.frames = 0;
      this.acc = 0;
      this.stats.textContent = `${this.fps.toFixed(0)} FPS` + (this.detailed ? '\n' + info() : '');
    }
  }
}

export class LoadingScreen {
  private el: HTMLDivElement;
  private bar: HTMLDivElement;
  private msg: HTMLDivElement;
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'loading';
    this.el.innerHTML = '<h1>ALASCA · VERÃO</h1><div class="bar"><div></div></div><div class="msg">Carregando…</div>';
    this.bar = this.el.querySelector('.bar > div')!;
    this.msg = this.el.querySelector('.msg')!;
    document.body.appendChild(this.el);
  }
  set(progress: number, msg: string) {
    this.bar.style.width = `${Math.round(progress * 100)}%`;
    this.msg.textContent = msg;
  }
  error(msg: string) {
    this.msg.className = 'error';
    this.msg.textContent = msg;
  }
  hide() {
    this.el.style.opacity = '0';
    setTimeout(() => this.el.remove(), 700);
  }
}
