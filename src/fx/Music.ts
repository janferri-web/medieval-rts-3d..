import { readVol, writeVol } from './Sfx';

/**
 * Trilha sonora: as faixas do usuário em `public/music/` (lista em `index.json`)
 * tocadas em ordem aleatória sem repetir — um "saco" embaralhado com todas as faixas; só
 * reembaralha quando todas tocaram, e o saco novo nunca começa pela última que tocou.
 * O saco e a posição ficam guardados no aparelho, então a sequência continua entre sessões.
 * Toca por <audio> (streaming, sem decodificar a faixa inteira na memória). Tenta começar sozinha
 * ao abrir o jogo; se o aparelho exigir um gesto (política de autoplay), a reprodução recusada fica
 * pendente e volta no próximo toque (`kick`) — nunca para de vez. Pausa com o app em segundo plano.
 */
interface Track { file: string; title: string; dur: number }

const BAG = 'musicBag';
const GAP = [4, 9]; // silêncio entre faixas (s)
const FADE = 1.2; // saída suave ao pular faixa (s)

export class Music {
  private tracks: Track[] = [];
  private el: HTMLAudioElement | null = null;
  private vol = readVol('musicVol', 0.5);
  private bag: number[] = [];
  private pos = 0;
  /** o aparelho recusou o play (sem gesto ainda): tenta de novo no próximo toque */
  private blocked = false;
  private hidden = false;
  private gapT: number | null = null;
  private fadeK = 1;
  private fadeTo = 1;
  private onFaded: (() => void) | null = null;
  private raf = 0;
  /** chamado quando a faixa muda (nome no menu) */
  onChange: ((title: string) => void) | null = null;

  constructor(private base = 'music/') {
    fetch(base + 'index.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { tracks: Track[] } | null) => {
        this.tracks = j?.tracks ?? [];
        this.loadBag();
        if (this.tracks.length) this.play();
      })
      .catch(() => undefined);
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.hidden;
      if (!this.el) return;
      if (this.hidden) this.el.pause();
      else if (!this.gapT && this.vol > 0) this.tryPlay(this.el);
    });
  }

  get volume() {
    return this.vol;
  }
  set volume(v: number) {
    this.vol = Math.max(0, Math.min(1, v));
    writeVol('musicVol', this.vol);
    this.apply();
    if (this.vol > 0 && this.el?.paused && !this.gapT && !this.hidden) this.tryPlay(this.el);
    if (this.vol > 0 && !this.el && !this.gapT) this.play();
  }

  /** título da faixa atual (vazio antes de começar) */
  get title() {
    const i = this.bag[this.pos];
    return this.el && i !== undefined ? this.tracks[i]?.title ?? '' : '';
  }

  /** compatibilidade: a música já começa sozinha; um gesto só destrava o play recusado */
  start() {
    this.kick();
  }

  /** gesto do jogador: retoma a faixa se o aparelho recusou tocar sem gesto */
  kick() {
    if (!this.blocked || !this.el || this.hidden || this.vol <= 0 || this.gapT) return;
    this.tryPlay(this.el);
  }

  private tryPlay(el: HTMLAudioElement) {
    void el.play().then(
      () => {
        if (el === this.el) this.blocked = false;
      },
      () => {
        if (el === this.el) this.blocked = true;
      },
    );
  }

  /** pula para a próxima faixa (saída suave) */
  next() {
    if (!this.tracks.length) return;
    if (this.gapT) {
      // na pausa entre faixas a próxima já foi escolhida: só antecipa (não pula nenhuma)
      clearTimeout(this.gapT);
      this.gapT = null;
      this.play();
      return;
    }
    if (!this.el || this.el.paused) {
      this.advance();
      this.play();
      return;
    }
    this.fade(0, () => {
      this.stopEl();
      this.advance();
      this.play();
    });
  }

  private loadBag() {
    const n = this.tracks.length;
    try {
      const s = JSON.parse(localStorage.getItem(BAG) ?? 'null') as { bag: number[]; pos: number } | null;
      if (s && s.bag.length === n && new Set(s.bag).size === n && s.bag.every((i) => i >= 0 && i < n)) {
        this.bag = s.bag;
        // a faixa interrompida na sessão anterior conta como tocada
        this.pos = s.pos + 1;
        if (this.pos >= n) this.reshuffle(this.bag[n - 1]);
        this.saveBag();
        return;
      }
    } catch {
      /* saco inválido: refaz */
    }
    this.reshuffle(-1);
  }
  private reshuffle(last: number) {
    const n = this.tracks.length;
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (n > 1 && a[0] === last) [a[0], a[n - 1]] = [a[n - 1], a[0]];
    this.bag = a;
    this.pos = 0;
    this.saveBag();
  }
  private saveBag() {
    try {
      localStorage.setItem(BAG, JSON.stringify({ bag: this.bag, pos: this.pos }));
    } catch {
      /* sem armazenamento */
    }
  }
  private advance() {
    this.pos++;
    if (this.pos >= this.bag.length) this.reshuffle(this.bag[this.bag.length - 1]);
    else this.saveBag();
  }

  private play() {
    if (!this.tracks.length || this.gapT) return;
    this.stopEl();
    const t = this.tracks[this.bag[this.pos]];
    const el = new Audio(this.base + t.file);
    el.preload = 'auto';
    this.el = el;
    this.fadeK = 1;
    this.fadeTo = 1;
    this.apply();
    el.addEventListener('ended', () => this.ended());
    el.addEventListener('error', () => this.ended());
    this.onChange?.(t.title);
    if (!this.hidden && this.vol > 0) this.tryPlay(el);
  }
  private ended() {
    this.stopEl();
    this.advance();
    const g = (GAP[0] + Math.random() * (GAP[1] - GAP[0])) * 1000;
    this.gapT = window.setTimeout(() => {
      this.gapT = null;
      this.play();
    }, g);
  }
  private stopEl() {
    if (!this.el) return;
    this.el.pause();
    this.el.removeAttribute('src');
    this.el.load();
    this.el = null;
  }
  private apply() {
    // curva perceptiva: o volume do menu é sentido de forma mais linear ao quadrado
    if (this.el) this.el.volume = Math.max(0, Math.min(1, this.vol * this.vol * this.fadeK));
  }
  private fade(to: number, done: () => void) {
    this.fadeTo = to;
    this.onFaded = done;
    let last = performance.now();
    cancelAnimationFrame(this.raf);
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const d = dt / FADE;
      this.fadeK = this.fadeK > this.fadeTo ? Math.max(this.fadeTo, this.fadeK - d) : Math.min(this.fadeTo, this.fadeK + d);
      this.apply();
      if (this.fadeK === this.fadeTo || document.hidden) {
        const f = this.onFaded;
        this.onFaded = null;
        f?.();
      } else this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}
