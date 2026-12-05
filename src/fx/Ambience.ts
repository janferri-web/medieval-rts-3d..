/**
 * Sons de ambiente sintetizados (WebAudio, sem arquivos): murmúrio do rio e da corredeira, vento nas
 * folhas (buritis e arvoretas) e passos do campeão (areia, cascalho/pedra, terra úmida, tábuas da ponte).
 * Laços de ruído filtrado com volume pela distância do ouvinte às fontes; passos por distância
 * percorrida (meia passada).
 */
export interface AmbienceProbe {
  /** distância (m) à água corrente mais próxima e quanto dela é corredeira (0..1) */
  water(x: number, z: number): { d: number; rapids: number };
  /** densidade de folhagem em volta (0..1) */
  leaves(x: number, z: number): number;
  /** superfície sob os pés */
  surface(x: number, z: number): 'sand' | 'gravel' | 'wet' | 'grass' | 'wood';
}

export class Ambience {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private river: GainNode | null = null;
  private rapids: GainNode | null = null;
  private wind: GainNode | null = null;
  private windF: BiquadFilterNode | null = null;
  private t = 0;
  private stepAcc = 0;
  private lastStep: { x: number; z: number } | null = null;
  private foot = 0;
  enabled = true;

  constructor(private probe: AmbienceProbe) {}

  /** liga ao contexto de áudio (primeiro toque) */
  attach(ctx: AudioContext, dest: AudioNode) {
    if (this.ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    this.out.connect(dest);
    // ruído marrom (grave, contínuo) para o rio; ruído branco para chiado da corredeira e folhas
    const brown = this.loop(4, 'brown');
    const white = this.loop(3, 'white');
    // rio: grave abafado + borbulhar médio
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 0.8;
    this.river = ctx.createGain();
    this.river.gain.value = 0;
    brown.connect(lp).connect(this.river);
    const bub = ctx.createGain();
    bub.gain.value = 0.25;
    white.connect(bp).connect(bub).connect(this.river);
    this.river.connect(this.out);
    // corredeira: chiado largo
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    this.rapids = ctx.createGain();
    this.rapids.gain.value = 0;
    white.connect(hp).connect(this.rapids).connect(this.out);
    // vento nas folhas: faixa aguda que varia com as rajadas
    this.windF = ctx.createBiquadFilter();
    this.windF.type = 'bandpass';
    this.windF.frequency.value = 3200;
    this.windF.Q.value = 0.6;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    white.connect(this.windF).connect(this.wind).connect(this.out);
  }

  private loop(sec: number, kind: 'white' | 'brown') {
    const c = this.ctx!;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * sec), c.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    // emenda suave do laço
    const f = Math.floor(c.sampleRate * 0.05);
    for (let i = 0; i < f; i++) {
      const k = i / f;
      d[i] = d[i] * k + d[d.length - f + i] * (1 - k);
    }
    const s = c.createBufferSource();
    s.buffer = b;
    s.loop = true;
    s.start();
    return s;
  }

  /**
   * Atualiza volumes. `ear` = ouvinte (foco da câmera), `near` = câmera próxima do chão (modo
   * guerreiro ou zoom aproximado), `walker` = campeão controlado (passos) ou null.
   */
  update(dt: number, ear: { x: number; z: number }, near: number, walker: { x: number; z: number; running: boolean } | null) {
    const c = this.ctx;
    if (!c || !this.out) return;
    this.t += dt;
    const now = c.currentTime;
    const on = this.enabled ? 1 : 0;
    const w = this.probe.water(ear.x, ear.z);
    const rv = on * near * Math.exp(-Math.max(0, w.d - 4) / 22) * 0.55;
    this.river!.gain.setTargetAtTime(rv * (1 - w.rapids * 0.4), now, 0.4);
    this.rapids!.gain.setTargetAtTime(rv * w.rapids * 0.5, now, 0.4);
    const gust = 0.55 + 0.45 * Math.sin(this.t * 0.31) * Math.sin(this.t * 0.17 + 1.3);
    const lv = this.probe.leaves(ear.x, ear.z);
    this.wind!.gain.setTargetAtTime(on * near * lv * gust * 0.07, now, 0.6);
    this.windF!.frequency.setTargetAtTime(2600 + gust * 1400, now, 0.8);
    // passos: um a cada meia passada
    if (walker) {
      if (this.lastStep) this.stepAcc += Math.hypot(walker.x - this.lastStep.x, walker.z - this.lastStep.z);
      this.lastStep = { x: walker.x, z: walker.z };
      const half = walker.running ? 1.15 : 0.75;
      if (this.stepAcc > half) {
        this.stepAcc = this.stepAcc > half * 3 ? 0 : this.stepAcc - half;
        if (on) this.step(this.probe.surface(walker.x, walker.z), walker.running);
      }
    } else this.lastStep = null;
  }

  /** um passo: ruído curto filtrado conforme a superfície */
  private step(kind: 'sand' | 'gravel' | 'wet' | 'grass' | 'wood', run: boolean) {
    const c = this.ctx!;
    const now = c.currentTime;
    this.foot ^= 1;
    const dur = kind === 'gravel' ? 0.16 : 0.22;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length;
      // cascalho: estalinhos granulados; areia: chiado macio; úmido: abafado
      const grain = kind === 'gravel' ? (Math.random() < 0.08 ? 1 : 0.25) : 1;
      d[i] = (Math.random() * 2 - 1) * grain * Math.pow(1 - t, kind === 'sand' ? 1.4 : 2.5) * Math.min(1, t * 40);
    }
    const s = c.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = 0.92 + Math.random() * 0.16 + this.foot * 0.04;
    const f = c.createBiquadFilter();
    f.type = kind === 'wet' ? 'lowpass' : 'bandpass';
    f.frequency.value = kind === 'sand' ? 2400 : kind === 'gravel' ? 3200 : kind === 'wet' ? 700 : kind === 'wood' ? 420 : 1600;
    // madeira: batida oca e curta
    if (kind === 'wood') f.Q.value = 2.2;
    if (kind !== 'wood') f.Q.value = 0.7;
    const g = c.createGain();
    g.gain.value = (run ? 0.16 : 0.1) * (kind === 'gravel' ? 1.3 : kind === 'wood' ? 1.8 : 1);
    s.connect(f).connect(g).connect(this.out!);
    s.start(now);
  }
}
