/**
 * Efeitos sonoros sintetizados (WebAudio, sem arquivos): disparo de canhão, impacto na água,
 * madeira partindo, flecha, fogo. Ativado no primeiro toque (política de autoplay).
 */
export function readVol(key: string, def: number) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? def : Math.max(0, Math.min(1, Number(v)));
  } catch {
    return def;
  }
}
export function writeVol(key: string, v: number) {
  try {
    localStorage.setItem(key, String(Math.round(v * 100) / 100));
  } catch {
    /* sem armazenamento */
  }
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = true;
  private last = new Map<string, number>();
  listener = { x: 0, z: 0, dist: 60 };
  /** volume dos efeitos e do ambiente (0..1), escolhido no menu e guardado no aparelho */
  private level = readVol('sfxVol', 1);

  get volume() {
    return this.level;
  }
  set volume(v: number) {
    this.level = Math.max(0, Math.min(1, v));
    writeVol('sfxVol', this.level);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(0.5 * this.level, this.ctx.currentTime, 0.05);
  }

  unlock() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5 * this.level;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  /** contexto e saída principal (sons de ambiente), depois do primeiro toque */
  get audio(): { ctx: AudioContext; out: GainNode } | null {
    return this.ctx && this.master ? { ctx: this.ctx, out: this.master } : null;
  }

  private noise(dur: number) {
    const c = this.ctx!;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    s.buffer = b;
    return s;
  }

  /** volume pela distância ao ponto de foco da câmera */
  private vol(x: number, z: number, base: number) {
    const d = Math.hypot(x - this.listener.x, z - this.listener.z);
    return base * Math.max(0, 1 - d / (this.listener.dist * 3.2)) * (0.4 + 0.6 * Math.exp(-d / 60));
  }

  private gate(key: string, minGap: number) {
    const now = performance.now();
    if ((this.last.get(key) ?? 0) + minGap > now) return false;
    this.last.set(key, now);
    return true;
  }

  cannon(x: number, z: number, power = 1) {
    if (!this.ctx || !this.enabled || !this.gate('cannon', 40)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.9 * power);
    if (v < 0.01) return;
    const n = this.noise(1.6);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900 * power, t);
    lp.frequency.exponentialRampToValueAtTime(80, t + 1.2);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    n.connect(lp).connect(g).connect(this.master!);
    n.start(t);
    const o = c.createOscillator();
    o.frequency.setValueAtTime(70 * (1.3 - power * 0.3), t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const og = c.createGain();
    og.gain.setValueAtTime(v * 0.9, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    o.connect(og).connect(this.master!);
    o.start(t);
    o.stop(t + 0.7);
  }

  splash(x: number, z: number, power = 1) {
    if (!this.ctx || !this.enabled || !this.gate('splash', 60)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.4 * power);
    if (v < 0.01) return;
    const n = this.noise(0.8);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    n.connect(bp).connect(g).connect(this.master!);
    n.start(t);
  }

  crack(x: number, z: number, power = 1) {
    if (!this.ctx || !this.enabled || !this.gate('crack', 50)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.5 * power);
    if (v < 0.01) return;
    const n = this.noise(0.4);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 400;
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    n.connect(hp).connect(g).connect(this.master!);
    n.start(t);
  }

  thud(x: number, z: number, power = 1) {
    if (!this.ctx || !this.enabled || !this.gate('thud', 50)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.6 * power);
    if (v < 0.01) return;
    const n = this.noise(0.9);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    n.connect(lp).connect(g).connect(this.master!);
    n.start(t);
  }

  arrow(x: number, z: number) {
    if (!this.ctx || !this.enabled || !this.gate('arrow', 90)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.12);
    if (v < 0.01) return;
    const n = this.noise(0.25);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2500, t);
    bp.frequency.exponentialRampToValueAtTime(900, t + 0.2);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    n.connect(bp).connect(g).connect(this.master!);
    n.start(t);
  }

  clash(x: number, z: number) {
    if (!this.ctx || !this.enabled || !this.gate('clash', 120)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.18);
    if (v < 0.01) return;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1800 + Math.random() * 600, t);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.3);
  }

  // ------------------------------------------------------------------ arco 1: tempestade e lobos
  /** estalo elétrico curto (arcos na lâmina, descargas no corpo) */
  crackle(x: number, z: number, k = 1) {
    if (!this.ctx || !this.enabled || !this.gate('crackle', 45)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.16 * k);
    if (v < 0.01) return;
    const n = this.noise(0.12);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600 + Math.random() * 1800;
    const g = c.createGain();
    // várias microdescargas: envelope serrilhado
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 4; i++) {
      const ti = t + i * (0.012 + Math.random() * 0.02);
      g.gain.setValueAtTime(v * (0.4 + Math.random() * 0.6), ti);
      g.gain.exponentialRampToValueAtTime(0.0005, ti + 0.012);
    }
    n.connect(hp).connect(g).connect(this.master!);
    n.start(t);
  }
  /** ativação: zumbido que cresce e termina num estalo */
  stormCharge(x: number, z: number, k = 1) {
    if (!this.ctx || !this.enabled || !this.gate('stormCharge', 300)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.3 * k);
    if (v < 0.01) return;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(55, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 1.1);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + 1.15);
    bp.Q.value = 3;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * 0.6, t + 1.0);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 1.35);
    o.connect(bp).connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 1.4);
    const n = this.noise(0.35);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1500;
    const g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, t + 1.15);
    g2.gain.exponentialRampToValueAtTime(v, t + 1.18);
    g2.gain.exponentialRampToValueAtTime(0.0005, t + 1.45);
    n.connect(hp).connect(g2).connect(this.master!);
    n.start(t + 1.1);
  }
  /** impacto elétrico: estalo seco + trovão curto e grave */
  zap(x: number, z: number, k = 1) {
    if (!this.ctx || !this.enabled || !this.gate('zap', 70)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, 0.42 * k);
    if (v < 0.01) return;
    const n = this.noise(0.6);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3000, t);
    hp.frequency.exponentialRampToValueAtTime(500, t + 0.25);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
    n.connect(hp).connect(g).connect(this.master!);
    n.start(t);
    const n2 = this.noise(0.9);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, t + 0.02);
    g2.gain.exponentialRampToValueAtTime(v * 0.7, t + 0.06);
    g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.8);
    n2.connect(lp).connect(g2).connect(this.master!);
    n2.start(t);
  }
  /** rosnado / uivo curto de lobo */
  growl(x: number, z: number, howl = false) {
    if (!this.ctx || !this.enabled || !this.gate(howl ? 'howl' : 'growl', howl ? 2500 : 400)) return;
    const c = this.ctx, t = c.currentTime;
    const v = this.vol(x, z, howl ? 0.25 : 0.2);
    if (v < 0.01) return;
    const o = c.createOscillator();
    o.type = howl ? 'sine' : 'sawtooth';
    const f0 = howl ? 420 : 90 + Math.random() * 30;
    o.frequency.setValueAtTime(f0, t);
    if (howl) {
      o.frequency.linearRampToValueAtTime(640, t + 0.6);
      o.frequency.linearRampToValueAtTime(560, t + 1.6);
      o.frequency.linearRampToValueAtTime(380, t + 2.2);
    } else o.frequency.linearRampToValueAtTime(f0 * 0.8, t + 0.6);
    const lfo = c.createOscillator();
    lfo.frequency.value = howl ? 5 : 22;
    const lg = c.createGain();
    lg.gain.value = howl ? 8 : 25;
    lfo.connect(lg).connect(o.frequency);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = howl ? 1800 : 500;
    const g = c.createGain();
    const dur = howl ? 2.3 : 0.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (howl ? 0.3 : 0.08));
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(lp).connect(g).connect(this.master!);
    o.start(t);
    lfo.start(t);
    o.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
  }
  /**
   * sino de bronze do campanário (maré virando): parciais inarmônicas de sino — prima, terça menor,
   * quinta, oitava, nominal — batidas `n` vezes, com decaimento longo e um pouco de batimento
   */
  bell(x: number, z: number, n = 3) {
    if (!this.ctx || !this.enabled || !this.gate('bell', 1500)) return;
    const c = this.ctx, t0 = c.currentTime;
    const v = Math.max(0.05, this.vol(x, z, 0.16));
    const f0 = 196;
    const parts: [number, number, number][] = [[0.5, 0.5, 5], [1, 1, 3.6], [1.183, 0.45, 2.8], [1.506, 0.35, 2.2], [2.0, 0.4, 1.8], [2.51, 0.16, 1.2], [2.98, 0.1, 0.9]];
    for (let k = 0; k < n; k++) {
      const t = t0 + k * 2.1;
      for (const [r, a, d] of parts) {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = f0 * r * (1 + (k % 2) * 0.0015);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(v * a, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(this.master!);
        o.start(t);
        o.stop(t + d + 0.05);
      }
    }
  }
  /** sino de alerta (notificação dos conselheiros) */
  chime() {
    if (!this.ctx || !this.enabled || !this.gate('chime', 800)) return;
    const c = this.ctx, t = c.currentTime;
    for (const [f, d] of [[880, 0], [1320, 0.09]] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.07, t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0005, t + d + 0.7);
      o.connect(g).connect(this.master!);
      o.start(t + d);
      o.stop(t + d + 0.75);
    }
  }
  /** trovão: estalo inicial, ribombo grave que rola e se perde (k = potência; atraso pela distância) */
  thunder(x: number, z: number, k = 1) {
    if (!this.ctx || !this.enabled || !this.gate('thunder', 250)) return;
    const c = this.ctx;
    const d = Math.hypot(x - this.listener.x, z - this.listener.z);
    const t = c.currentTime + Math.min(1.2, d / 340);
    const v = Math.min(0.9, 0.75 * k * (0.35 + 0.65 * Math.exp(-d / 220)));
    if (v < 0.01) return;
    const crack = this.noise(0.4);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = c.createGain();
    g.gain.setValueAtTime(v * 0.8 * Math.exp(-d / 120), t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.25);
    crack.connect(hp).connect(g).connect(this.master!);
    crack.start(t);
    const dur = 2.6 + k * 1.4;
    const rumble = this.noise(dur);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(70, t + dur);
    const g2 = c.createGain();
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(v, t + 0.08);
    // ondulação do ribombo (ecos)
    for (let i = 1; i < 6; i++) g2.gain.exponentialRampToValueAtTime(v * (0.35 + 0.5 * Math.random()) * (1 - i / 7), t + i * dur * 0.14);
    g2.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    rumble.connect(lp).connect(g2).connect(this.master!);
    rumble.start(t);
  }
}
