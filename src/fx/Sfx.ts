/**
 * Efeitos sonoros sintetizados (WebAudio, sem arquivos): disparo de canhão, impacto na água,
 * madeira partindo, flecha, fogo. Ativado no primeiro toque (política de autoplay).
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  enabled = true;
  private last = new Map<string, number>();
  listener = { x: 0, z: 0, dist: 60 };

  unlock() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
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
}
