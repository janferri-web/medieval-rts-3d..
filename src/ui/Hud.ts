import { QUALITY_LEVELS, QualityLevel, saveQuality } from '../core/Quality';
import { icon } from './Icons';
import type { Music } from '../fx/Music';
import type { Sfx } from '../fx/Sfx';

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
  /** giro contínuo (pequenos passos enquanto pressionado) */
  onRotateStep?: (dir: 1 | -1) => void;
  onTilt?: (dir: 1 | -1) => void;
  onZoom?: (dir: 1 | -1) => void;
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

    // controle de câmera (canto inferior direito): girar, inclinar, aproximar/afastar e bússola.
    // Manter pressionado repete o movimento de forma contínua.
    const pad = document.createElement('div');
    pad.className = 'campad';
    const hold = (el: HTMLButtonElement, fn: () => void) => {
      let t: number | null = null;
      const stop = () => {
        if (t !== null) clearInterval(t);
        t = null;
      };
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        fn();
        stop();
        t = window.setInterval(fn, 90);
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, stop);
    };
    const btn = (cls: string, html: string, title: string, fn: () => void) => {
      const x = document.createElement('button');
      x.className = 'cp ' + cls;
      x.innerHTML = html;
      x.title = title;
      hold(x, fn);
      pad.appendChild(x);
      return x;
    };
    const arrow = (rot: number) => `<svg viewBox="0 0 24 24"><path d="M12 5l6 8H6z" fill="#efe2c2" transform="rotate(${rot} 12 12)"/></svg>`;
    const curve = (flip: boolean) => `<svg viewBox="0 0 24 24"${flip ? ' style="transform:scaleX(-1)"' : ''}><path d="M18 9a7 7 0 1 0 1 6" fill="none" stroke="#efe2c2" stroke-width="2.4"/><path d="M20 4v6h-6" fill="none" stroke="#efe2c2" stroke-width="2.4"/></svg>`;
    btn('up', arrow(0), 'Inclinar para frente (mais horizontal)', () => this.onTilt?.(-1));
    btn('down', arrow(180), 'Inclinar para trás (mais de cima)', () => this.onTilt?.(1));
    btn('left', curve(true), 'Girar para a esquerda', () => this.onRotateStep?.(1));
    btn('right', curve(false), 'Girar para a direita', () => this.onRotateStep?.(-1));
    btn('zin', '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="#efe2c2" stroke-width="3"/></svg>', 'Aproximar', () => this.onZoom?.(-1));
    btn('zout', '<svg viewBox="0 0 24 24"><path d="M5 12h14" stroke="#efe2c2" stroke-width="3"/></svg>', 'Afastar', () => this.onZoom?.(1));
    const compass = document.createElement('button');
    compass.className = 'cp compass mid';
    compass.title = 'Voltar ao norte';
    compass.innerHTML = '<span>N</span>';
    compass.onclick = (e) => {
      e.stopPropagation();
      this.onCompass?.();
    };
    compass.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.compassEl = compass;
    pad.appendChild(compass);
    pad.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(pad);
    void icon;

    document.body.appendChild(root);

    const rot = document.createElement('div');
    rot.className = 'rotate';
    rot.textContent = 'Gire o aparelho para a horizontal ↻';
    document.body.appendChild(rot);
  }

  private current: QualityLevel;
  private menu: HTMLDivElement | null = null;
  /** Menu do jogo (engrenagem da barra superior): salvar, carregar, novo jogo, qualidade, FPS e tela cheia. */
  toggleMenu(o: { save: () => void; load: () => void; fresh: () => void; hasSave: () => boolean; audio?: { music: Music; sfx: Sfx } }) {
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
    if (o.audio) this.audioRows(m, o.audio.music, o.audio.sfx);
    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(m);
    this.menu = m;
  }

  /** volume da música e dos efeitos (− / + com barra, passo de 10 %) e faixa atual com "próxima" */
  private audioRows(m: HTMLElement, music: Music, sfx: Sfx) {
    const box = document.createElement('div');
    box.className = 'audiobox';
    const row = (ic: Parameters<typeof icon>[0], name: string, get: () => number, set: (v: number) => void) => {
      const r = document.createElement('div');
      r.className = 'sharerow named';
      r.innerHTML = `${icon(ic)}<b>${name}</b><span class="shctl"><button class="mpbtn">${icon('minus')}</button><span class="shbar"><i></i></span><button class="mpbtn">${icon('plus')}</button></span><em></em>`;
      const [mi, pl] = r.querySelectorAll('button');
      const bar = r.querySelector('.shbar i') as HTMLElement, val = r.querySelector('em') as HTMLElement;
      const show = () => {
        const v = Math.round(get() * 100);
        bar.style.width = `${v}%`;
        val.textContent = v ? `${v}%` : 'mudo';
        mi.disabled = v <= 0;
        pl.disabled = v >= 100;
      };
      const step = (d: number) => (e: Event) => {
        e.stopPropagation();
        set(Math.round((get() + d) * 10) / 10);
        show();
      };
      mi.onclick = step(-0.1);
      pl.onclick = step(0.1);
      show();
      box.appendChild(r);
    };
    row('music', 'Música', () => music.volume, (v) => (music.volume = v));
    row('speaker', 'Efeitos', () => sfx.volume, (v) => (sfx.volume = v));
    const now = document.createElement('div');
    now.className = 'nowplay';
    const nb = document.createElement('button');
    nb.className = 'mpbtn';
    nb.title = 'Próxima música';
    nb.innerHTML = icon('skip');
    const tt = document.createElement('span');
    const show = (t: string) => (tt.textContent = t ? `♪ ${t}` : 'Música começa ao tocar a tela');
    show(music.title);
    music.onChange = (t) => {
      if (tt.isConnected) show(t);
    };
    nb.onclick = (e) => {
      e.stopPropagation();
      music.start();
      music.next();
    };
    now.append(tt, nb);
    box.appendChild(now);
    m.appendChild(box);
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
