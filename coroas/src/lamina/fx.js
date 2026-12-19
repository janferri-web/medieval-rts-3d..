// Lâmina — efeitos: rastro da lâmina, faíscas, sangue (gotas e manchas no chão), onda de choque,
// almas que voam até o herói, tremor de câmera e sons sintetizados (WebAudio, sem arquivos).
import * as T from "three";

const G = 9.8;

/** Rastro em fita entre o punho e a ponta da lâmina (últimas N amostras). */
export class BladeTrail {
  constructor(scene, color = new T.Color(1, 0.9, 0.75), n = 16) {
    this.n = n;
    this.base = [];
    this.tip = [];
    this.age = [];
    const pos = new Float32Array(n * 2 * 3);
    const alpha = new Float32Array(n * 2);
    const idx = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo = new T.BufferGeometry();
    this.geo.setAttribute("position", new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
    this.geo.setAttribute("alpha", new T.BufferAttribute(alpha, 1).setUsage(T.DynamicDrawUsage));
    this.geo.setAttribute("edge", new T.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => i % 2), 1));
    this.geo.setIndex(idx);
    this.mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { color: { value: color.clone() }, power: { value: 1 } },
      vertexShader: `attribute float alpha; attribute float edge; varying float vA; varying float vEdge;
        void main(){ vA = alpha; vEdge = edge; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 color; uniform float power; varying float vA; varying float vEdge;
        void main(){ float e = pow(vEdge, 2.2); gl_FragColor = vec4(color*power*(.2+1.3*e), vA*(.03+.97*e*e)); }`,
    });
    this.mesh = new T.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.on = false;
  }
  push(base, tip, active, color, power = 1) {
    if (active) {
      this.base.unshift(base.clone());
      this.tip.unshift(tip.clone());
      this.age.unshift(0);
      if (color) this.mat.uniforms.color.value.copy(color);
      this.mat.uniforms.power.value = power;
    }
    for (let i = 0; i < this.age.length; i++) this.age[i] += 1;
    while (this.base.length > this.n || (this.age.length && this.age[this.age.length - 1] > (active ? 9 : 5))) {
      this.base.pop();
      this.tip.pop();
      this.age.pop();
    }
    const m = this.base.length;
    this.mesh.visible = m >= 2;
    if (m < 2) return;
    const P = this.geo.attributes.position.array, A = this.geo.attributes.alpha.array;
    for (let i = 0; i < this.n; i++) {
      const k = Math.min(i, m - 1);
      const b = this.base[k], t = this.tip[k];
      P.set([b.x, b.y, b.z, t.x, t.y, t.z], i * 6);
      const f = i < m ? (1 - i / m) * Math.max(0, 1 - this.age[k] / 9) : 0;
      A[i * 2] = A[i * 2 + 1] = f;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
  }
}

/** Partículas pontuais (faíscas aditivas ou gotas de sangue). */
export class Particles {
  constructor(scene, n, additive, opt = {}) {
    this.n = n;
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.c = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.size = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.i = 0;
    this.geo = new T.BufferGeometry();
    this.geo.setAttribute("position", new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage));
    this.geo.setAttribute("color", new T.BufferAttribute(this.c, 3).setUsage(T.DynamicDrawUsage));
    this.fade = new Float32Array(n);
    this.geo.setAttribute("fade", new T.BufferAttribute(this.fade, 1).setUsage(T.DynamicDrawUsage));
    this.geo.setAttribute("psize", new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage));
    this.mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      uniforms: { scale: { value: 400 }, alpha: { value: opt.alpha ?? 1 } },
      vertexShader: `attribute vec3 color; attribute float fade; attribute float psize; uniform float scale; varying vec3 vC; varying float vF;
        void main(){ vC = color; vF = fade; vec4 mv = modelViewMatrix*vec4(position,1.);
          gl_PointSize = fade > 0. ? psize*scale/-mv.z : 0.; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float alpha; varying vec3 vC; varying float vF; void main(){ float d = length(gl_PointCoord-.5);
        float a = smoothstep(.5, ${additive || opt.soft ? ".0" : ".32"}, d); gl_FragColor = vec4(vC, a*vF*alpha); }`,
    });
    this.points = new T.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, drag = 1, grav = 1, grow = 0) {
    const i = this.i;
    this.i = (this.i + 1) % this.n;
    this.p.set([x, y + FXOFF.y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.c.set([r, g, b], i * 3);
    this.life[i] = this.max[i] = life;
    this.size[i] = size;
    this.drag[i] = drag;
    this.grav[i] = grav;
    this.grow[i] = grow;
  }
  update(dt, onLand) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        this.fade[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const k = Math.exp(-this.drag[i] * dt);
      const j = i * 3;
      this.v[j] *= k;
      this.v[j + 2] *= k;
      this.v[j + 1] = this.v[j + 1] * k - G * this.grav[i] * dt;
      this.p[j] += this.v[j] * dt;
      this.p[j + 1] += this.v[j + 1] * dt;
      this.p[j + 2] += this.v[j + 2] * dt;
      if (this.p[j + 1] < 0.02 + (FXOFF.relevo ? FXOFF.h(this.p[j], this.p[j + 2]) : 0)) {
        if (onLand && this.grav[i] > 0.5) onLand(this.p[j], this.p[j + 2], this.size[i]);
        this.life[i] = 0;
      }
      this.fade[i] = Math.max(0, Math.min(1, this.life[i] / this.max[i] * 2));
      if (this.grow[i]) this.size[i] *= 1 + this.grow[i] * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.attributes.psize.needsUpdate = true;
    this.geo.attributes.fade.needsUpdate = true;
    this.geo.attributes.psize.needsUpdate = true;
  }
}

function splatTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  let s = 5;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = "#fff";
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2, d = r() * 34, rr = 6 + r() * 20;
    x.globalAlpha = 0.55 + r() * 0.45;
    x.beginPath();
    x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rr * (1 - d / 60), 0, Math.PI * 2);
    x.fill();
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = 30 + r() * 30;
    x.beginPath();
    x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1 + r() * 3.5, 0, Math.PI * 2);
    x.fill();
  }
  const t = new T.CanvasTexture(c);
  return t;
}

/** Manchas de sangue no chão (pool fixo, as mais velhas são reaproveitadas). */
/**
 * Altura do chão para os efeitos. Na arena é zero. Na jornada (terreno com relevo) a simulação
 * trabalha com a altura relativa ao chão local: `y` = deslocamento do evento em tratamento (o
 * jogo ajusta antes de cada evento) e `h(x, z)` = altura do chão (almas, flechas, gotas no chão).
 */
export const FXOFF = { y: 0, h: (x, z) => 0 };

class Decals {
  constructor(scene, n = 90) {
    this.n = n;
    this.i = 0;
    this.mesh = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0x4a0505, alphaMap: splatTexture(), transparent: true, depthWrite: false, roughness: 0.35, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }),
      n,
    );
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    this.m = new T.Matrix4();
    this.hidden = new T.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, this.hidden);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.q = new T.Quaternion();
    this.up = new T.Vector3(0, 1, 0);
    this.last = 0;
    this.grows = [];
  }
  add(x, z, size, now) {
    if (now - this.last < 0.02) return;
    this.last = now;
    const s = size;
    this.q.setFromAxisAngle(this.up, Math.random() * 6.28);
    this.m.compose(new T.Vector3(x, 0.015 + (this.i % 7) * 0.0015 + FXOFF.h(x, z), z), this.q, new T.Vector3(s, 1, s * (0.7 + Math.random() * 0.6)));
    this.mesh.setMatrixAt(this.i, this.m);
    this.i = (this.i + 1) % this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    return this.i === 0 ? this.n - 1 : this.i - 1;
  }
  /** poça que se espalha devagar debaixo do corpo caído */
  pool(x, z, size, now, dur = 2.2, delay = 0) {
    this.last = -1;
    const i = this.add(x, z, 0.01, now);
    this.grows.push({ i, x, z, size, t: -delay, dur, rot: Math.random() * 6.28, sq: 0.75 + Math.random() * 0.4, y: 0.016 + (i % 7) * 0.0015 + FXOFF.h(x, z) });
  }
  update(dt) {
    for (let j = this.grows.length - 1; j >= 0; j--) {
      const g = this.grows[j];
      g.t += dt;
      const k = Math.max(0, Math.min(1, g.t / g.dur)), e = 1 - (1 - k) * (1 - k);
      const s = 0.01 + g.size * e;
      this.q.setFromAxisAngle(this.up, g.rot);
      this.m.compose(new T.Vector3(g.x, g.y, g.z), this.q, new T.Vector3(s, 1, s * g.sq));
      this.mesh.setMatrixAt(g.i, this.m);
      this.mesh.instanceMatrix.needsUpdate = true;
      if (k >= 1) this.grows.splice(j, 1);
    }
  }
}

/** Brilho branco em estrela de quatro pontas no ponto do corte (como nos jogos de samurai do PS2). */
function starTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const ray = (ang, len, w) => {
    g.save();
    g.translate(64, 64);
    g.rotate(ang);
    const gr = g.createLinearGradient(-len, 0, len, 0);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(0.5, "rgba(255,255,255,1)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-len, 0);
    g.lineTo(0, -w);
    g.lineTo(len, 0);
    g.lineTo(0, w);
    g.closePath();
    g.fill();
    g.restore();
  };
  ray(0, 62, 3.2);
  ray(Math.PI / 2, 62, 3.2);
  ray(Math.PI / 4, 30, 2);
  ray(-Math.PI / 4, 30, 2);
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 18);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

class Glints {
  constructor(scene, n = 8) {
    const tex = starTexture();
    this.items = [];
    for (let i = 0; i < n; i++) {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, opacity: 0 }));
      sp.visible = false;
      sp.renderOrder = 5;
      scene.add(sp);
      this.items.push({ sp, t: 1, dur: 0.2, s: 1 });
    }
    this.i = 0;
  }
  add(p, s = 1) {
    const it = this.items[this.i];
    this.i = (this.i + 1) % this.items.length;
    it.sp.position.set(p.x, p.y + FXOFF.y, p.z);
    it.sp.material.rotation = (Math.random() - 0.5) * 0.5;
    it.t = 0;
    it.dur = 0.16 + 0.06 * s;
    it.s = s;
    it.sp.visible = true;
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.sp.visible) continue;
      it.t += dt;
      const k = it.t / it.dur;
      if (k >= 1) {
        it.sp.visible = false;
        continue;
      }
      const sc = it.s * (0.55 + 0.6 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5));
      it.sp.scale.set(sc, sc, 1);
      it.sp.material.opacity = k < 0.25 ? 1 : 1 - (k - 0.25) / 0.75;
    }
  }
}

/** Anéis no chão (onda de choque) e clarões. */
class Rings {
  constructor(scene, n = 8) {
    this.items = [];
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(
        new T.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2),
        new T.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
      );
      m.visible = false;
      scene.add(m);
      this.items.push({ m, t: 1, dur: 1, r0: 1, r1: 3 });
    }
    this.i = 0;
  }
  add(x, y, z, r0, r1, dur, color) {
    const it = this.items[this.i];
    this.i = (this.i + 1) % this.items.length;
    it.m.position.set(x, y + FXOFF.y, z);
    it.m.material.color.set(color);
    Object.assign(it, { t: 0, dur, r0, r1 });
    it.m.visible = true;
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt;
      const u = it.t / it.dur;
      if (u >= 1) {
        it.m.visible = false;
        continue;
      }
      const e = 1 - (1 - u) ** 3;
      it.m.scale.setScalar(it.r0 + (it.r1 - it.r0) * e);
      it.m.material.opacity = (1 - u) * (1 - u) * 0.5;
    }
  }
}

/** Almas: esferas vermelhas (vida) e azuis (foco) — as posições vêm da simulação (`w.souls`). */
class Souls {
  constructor(scene, n = 60) {
    this.items = [];
    const geo = new T.SphereGeometry(0.06, 8, 6);
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xff3030, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
      const halo = new T.Mesh(geo, m.material.clone());
      halo.scale.setScalar(2.3);
      halo.material.opacity = 0.2;
      m.add(halo);
      m.visible = false;
      scene.add(m);
      this.items.push(m);
    }
    this.t = 0;
  }
  /** desenha as almas do mundo; cada uma com um rastro curto na direção do voo */
  sync(souls, dt) {
    this.t += dt;
    for (let i = 0; i < this.items.length; i++) {
      const m = this.items[i];
      const s = souls[i];
      m.visible = !!s;
      if (!s) continue;
      m.position.set(s.x, s.y + FXOFF.h(s.x, s.z), s.z);
      const c = s.kind === "red" ? 0xff2a20 : 0x3aa8ff;
      m.material.color.setHex(c);
      m.children[0].material.color.setHex(c);
      const sp = Math.hypot(s.vx, s.vy, s.vz);
      m.scale.setScalar(0.8 + 0.2 * Math.sin(this.t * 18 + i) + Math.min(0.3, sp * 0.015));
    }
  }
}

/** Sons sintetizados. */
export class Sound {
  static CUES = new Set(["nvStep", "nvWindup", "duRumble", "duHiss"]);
  constructor() {
    this.ctx = null;
    this.vol = 0.8;
    // sons de combate desligados por enquanto (a pedido); o vento ao fundo continua
    this.muted = true;
  }
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.vol;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // vento ao fundo
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const wf = this.ctx.createBiquadFilter();
    wf.type = "lowpass";
    wf.frequency.value = 380;
    const wg = this.ctx.createGain();
    wg.gain.value = 0.05;
    wind.connect(wf).connect(wg).connect(this.master);
    wind.start();
  }
  _noise(t0, dur, f0, f1, q, gain, type = "bandpass") {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t0, Math.random() * 0.5);
    s.stop(t0 + dur + 0.05);
  }
  _tone(t0, dur, freq, gain, type = "sine", f1) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }
  play(kind, k = 1) {
    // com o som de combate desligado, só os avisos do chefe da névoa (passos e preparação)
    // continuam tocando: é por eles que dá para reagir quando a névoa tira a visão
    if (!this.ctx || (this.muted && !Sound.CUES.has(kind))) return;
    const t = this.ctx.currentTime + 0.005;
    switch (kind) {
      case "swing":
        this._noise(t, 0.2 * k, 600, 3200, 1.4, 0.35);
        break;
      case "heavySwing":
        this._noise(t, 0.34, 300, 1800, 1.2, 0.5);
        break;
      case "hit":
        this._noise(t, 0.14, 1800, 400, 0.9, 0.7 * k);
        this._tone(t, 0.12, 120, 0.5 * k, "sine", 60);
        break;
      case "heavyHit":
        this._noise(t, 0.26, 1400, 200, 0.7, 0.9);
        this._tone(t, 0.25, 90, 0.8, "sine", 40);
        break;
      case "clang":
        for (const f of [1320, 2090, 3170]) this._tone(t, 0.35, f * (0.95 + Math.random() * 0.1), 0.12, "triangle");
        this._noise(t, 0.08, 5000, 2500, 1, 0.4);
        break;
      case "parry":
        for (const f of [880, 1760, 2637, 3520]) this._tone(t, 0.9, f, 0.14, "triangle");
        this._noise(t, 0.12, 7000, 3000, 0.8, 0.6);
        this._tone(t, 0.5, 220, 0.25, "sine", 110);
        break;
      case "kick":
        this._tone(t, 0.18, 140, 0.8, "sine", 50);
        this._noise(t, 0.1, 900, 200, 0.7, 0.5);
        break;
      case "dodge":
        this._noise(t, 0.22, 400, 1200, 0.8, 0.25);
        break;
      case "perfect":
        this._tone(t, 0.7, 660, 0.18, "sine", 1320);
        this._noise(t, 0.4, 3000, 800, 1, 0.2);
        break;
      case "finisher":
        this._tone(t, 0.6, 70, 1.0, "sine", 35);
        this._noise(t, 0.5, 900, 120, 0.6, 1.0);
        for (const f of [1046, 1568]) this._tone(t + 0.02, 1.2, f, 0.1, "triangle");
        break;
      case "hurt":
        this._tone(t, 0.25, 160, 0.6, "sawtooth", 70);
        this._noise(t, 0.18, 1200, 300, 0.8, 0.5);
        break;
      case "break":
        this._noise(t, 0.4, 2500, 300, 0.7, 0.7);
        this._tone(t, 0.5, 300, 0.3, "square", 80);
        break;
      case "danger":
        this._tone(t, 0.32, 520, 0.18, "square", 500);
        this._tone(t + 0.1, 0.3, 520, 0.14, "square", 500);
        break;
      // chefe da névoa
      case "nvStep":
        this._tone(t, 0.16, 85 * k, 0.5, "sine", 50);
        this._noise(t, 0.12, 700, 180, 0.8, 0.35 * k);
        break;
      case "nvWindup":
        this._noise(t, 0.75, 1200, 5200, 4, 0.22 * k);
        this._tone(t + 0.05, 0.7, 1500, 0.06 * k, "triangle", 3400);
        break;
      case "nvMist":
        this._noise(t, 1.6, 300, 1400, 0.6, 0.35, "lowpass");
        break;
      case "nvSlam":
        this._tone(t, 0.5, 70, 0.9, "sine", 30);
        this._noise(t, 0.4, 900, 150, 0.6, 0.8);
        break;
      case "water":
        this._noise(t, 0.6, 2400, 500, 0.7, 0.4);
        break;
      // areia: chiado de grãos correndo (aviso de preparação) e o ronco do chão antes do tsunami
      case "duHiss":
        this._noise(t, 0.7 * k, 3000, 1400, 0.9, 0.16);
        break;
      case "duRumble":
        this._tone(t, 1.6, 42, 0.45, "sine", 36);
        this._noise(t, 1.7, 160, 90, 0.5, 0.3, "lowpass");
        break;
      case "sand":
        this._noise(t, 0.45 * k, 900, 300, 0.8, 0.35);
        break;
      case "glint":
        this._tone(t, 0.25, 2800, 0.05, "sine", 3600);
        break;
      case "heal":
        for (const f of [523, 659, 784]) this._tone(t, 0.8, f, 0.08, "sine");
        break;
      case "wave":
        this._tone(t, 1.4, 98, 0.6, "sawtooth", 92);
        this._tone(t, 1.4, 147, 0.3, "sawtooth", 140);
        this._noise(t, 1.2, 200, 80, 0.5, 0.4, "lowpass");
        break;
      case "soul":
        this._tone(t, 0.15, 900 + Math.random() * 300, 0.04, "sine", 1600);
        break;
      // arco: estalo da corda, assobio da flecha, impacto seco, ranger da puxada, estouro
      case "bow":
        this._tone(t, 0.16, 150 * (0.95 + Math.random() * 0.1), 0.35 * k, "triangle", 85);
        this._noise(t, 0.09, 2600, 900, 1.2, 0.3 * k);
        this._noise(t + 0.02, 0.22, 5200, 2600, 2.5, 0.12 * k);
        break;
      case "draw":
        this._noise(t, 0.32 * k, 260, 620, 3, 0.1);
        break;
      case "arrowHit":
        this._noise(t, 0.08, 1400, 300, 1, 0.55 * k);
        this._tone(t, 0.09, 190, 0.35 * k, "sine", 90);
        break;
      case "arrowStick":
        this._noise(t, 0.05, 900, 400, 1.4, 0.18);
        break;
      case "tink":
        for (const f of [2300, 3400]) this._tone(t, 0.18, f * (0.95 + Math.random() * 0.1), 0.07, "triangle");
        this._noise(t, 0.04, 6000, 3000, 1, 0.25);
        break;
      case "charge":
        this._tone(t, 0.9, 330, 0.07, "sine", 990);
        this._tone(t, 0.9, 495, 0.04, "triangle", 1485);
        break;
      case "blast":
        this._noise(t, 0.7, 1200, 60, 0.5, 1.0);
        this._tone(t, 0.6, 80, 0.9, "sine", 30);
        this._noise(t, 0.25, 4000, 800, 0.8, 0.4);
        break;
      case "thunder":
        this._noise(t, 0.12, 6000, 2000, 0.6, 0.9);
        this._noise(t + 0.03, 1.4, 900, 40, 0.4, 1.0, "lowpass");
        this._tone(t + 0.02, 1.0, 60, 0.8, "sawtooth", 28);
        break;
      case "crackle":
        for (let i = 0; i < 4; i++) this._noise(t + i * 0.05 * Math.random(), 0.04, 5000, 3000, 2, 0.12 * k);
        break;
      case "ice":
        for (const f of [1568, 2349, 3136]) this._tone(t, 0.5, f * (0.97 + Math.random() * 0.06), 0.06, "sine");
        this._noise(t, 0.18, 3000, 800, 1, 0.35);
        break;
      case "shatter":
        for (const f of [2093, 2794, 3729, 4699]) this._tone(t + Math.random() * 0.04, 0.3, f, 0.05, "triangle");
        this._noise(t, 0.3, 7000, 1500, 0.7, 0.6);
        break;
      case "poison":
        for (let i = 0; i < 3; i++) this._tone(t + i * 0.06, 0.08, 300 + Math.random() * 200, 0.06 * k, "sine", 700);
        break;
      case "swap":
        this._noise(t, 0.16, 1800, 4200, 2, 0.12);
        this._tone(t + 0.1, 0.1, 700, 0.05, "triangle", 500);
        break;
    }
  }
}

/**
 * Flechas: haste, ponta de ferro e penas; em voo levam um rastro claro (dourado nos tiros
 * carregados, alaranjado na explosiva, com chama na ponta). Ao cravar no chão ou num inimigo
 * ficam presas (no inimigo acompanham o corpo) e somem depois de alguns segundos.
 */
const STREAK = { quick: [0xfff1d6, 0.32], heavy: [0xffd27a, 0.6], full: [0xffc23a, 0.95], flurry: [0xffcf55, 0.6], triad: [0xbfe2ff, 0.55], blast: [0xff7a24, 0.85], rain: [0xe2ecff, 0.32], sky: [0xffcf55, 0.8], thunder: [0xbfe6ff, 1], poison: [0x86ff4a, 0.65], ice: [0xc6f2ff, 0.9] };
/** brilho na ponta das flechas especiais */
export const TIP_COLOR = { blast: 0xffa040, thunder: 0xcfeeff, poison: 0x7dff4a, ice: 0xbff0ff };
const _az = new T.Vector3(0, 0, 1), _av = new T.Vector3(), _ap = new T.Vector3();
export class Arrows {
  constructor(scene) {
    this.scene = scene;
    this.shaftG = new T.CylinderGeometry(0.0065, 0.0065, 0.76, 5).rotateX(Math.PI / 2);
    this.headG = new T.ConeGeometry(0.017, 0.07, 5).rotateX(Math.PI / 2).translate(0, 0, 0.41);
    const f1 = new T.PlaneGeometry(0.04, 0.13).rotateY(Math.PI / 2).translate(0, 0, -0.3);
    const f2 = f1.clone().rotateZ(Math.PI / 2);
    this.flG = [f1, f2];
    this.streakG = new T.CylinderGeometry(0.016, 0.002, 1, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.wood = new T.MeshStandardMaterial({ color: 0x7d5c3a, roughness: 0.8 });
    this.iron = new T.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.7, roughness: 0.35 });
    this.feather = new T.MeshStandardMaterial({ color: 0xe6dfcf, roughness: 0.9, side: T.DoubleSide });
    this.redFeather = new T.MeshStandardMaterial({ color: 0xb8402c, roughness: 0.9, side: T.DoubleSide });
    this.streakM = {};
    for (const [k, [c, o]] of Object.entries(STREAK)) this.streakM[k] = new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false });
    this.flameM = {};
    for (const [k, c] of Object.entries(TIP_COLOR)) this.flameM[k] = new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false });
    this.flameG = new T.SphereGeometry(0.05, 8, 6);
    this.live = new Map();
    this.stuck = [];
    this.pool = [];
  }
  make(red = false) {
    const g = new T.Group();
    const sh = new T.Mesh(this.shaftG, this.wood);
    sh.castShadow = true;
    g.add(sh, new T.Mesh(this.headG, this.iron));
    for (const f of this.flG) g.add(new T.Mesh(f, red ? this.redFeather : this.feather));
    return g;
  }
  take(kind) {
    const red = kind === "blast";
    let g = this.pool.find((x) => x.userData.red === red);
    if (g) this.pool.splice(this.pool.indexOf(g), 1);
    else {
      g = this.make(red);
      g.userData.red = red;
      g.userData.streak = new T.Mesh(this.streakG, this.streakM.quick);
      g.userData.streak.frustumCulled = false;
      g.add(g.userData.streak);
      g.userData.flame = new T.Mesh(this.flameG, this.flameM.blast);
      g.userData.flame.position.z = 0.44;
      g.add(g.userData.flame);
    }
    g.userData.streak.material = this.streakM[kind] ?? this.streakM.quick;
    g.userData.streak.visible = true;
    g.userData.flame.visible = !!TIP_COLOR[kind];
    if (TIP_COLOR[kind]) g.userData.flame.material = this.flameM[kind];
    g.scale.setScalar(1);
    g.visible = true;
    this.scene.add(g);
    return g;
  }
  sync(arrows, dt) {
    const seen = new Set();
    for (const a of arrows) {
      seen.add(a.id);
      let g = this.live.get(a.id);
      if (!g) this.live.set(a.id, (g = this.take(a.kind)));
      g.position.set(a.x, a.y + (a.oy ?? (a.oy = FXOFF.h(a.x, a.z))), a.z);
      _av.set(a.vx, a.vy, a.vz);
      const sp = _av.length();
      g.quaternion.setFromUnitVectors(_az, _av.multiplyScalar(1 / (sp || 1)));
      const len = Math.min(a.kind === "full" ? 3.2 : 2.2, sp * 0.045) * Math.min(1, a.t / 0.04 + 0.2);
      const wide = a.kind === "full" || a.kind === "thunder" || a.kind === "ice" ? 1.9 : 1;
      g.userData.streak.scale.set(wide, wide, len * (a.kind === "ice" ? 1.4 : 1));
      if (TIP_COLOR[a.kind]) g.userData.flame.scale.setScalar((a.kind === "thunder" ? 1.3 : 0.8) + 0.4 * Math.random());
    }
    for (const [id, g] of this.live)
      if (!seen.has(id)) {
        this.live.delete(id);
        g.removeFromParent();
        this.pool.push(g);
      }
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      const s = this.stuck[i];
      s.t += dt;
      if (s.t > 7) {
        const k = 1 - (s.t - 7) / 0.6;
        if (k <= 0) {
          s.g.removeFromParent();
          this.stuck.splice(i, 1);
        } else s.g.scale.setScalar(k);
      }
    }
  }
  /** flecha cravada: no chão (parent = cena) ou presa a um inimigo (parent = raiz dele) */
  stick(x, y, z, vx, vy, vz, kind, parent = null, depth = 0.24) {
    const g = this.make(kind === "blast");
    _av.set(vx, vy, vz).normalize();
    _ap.set(x, y + FXOFF.y, z).addScaledVector(_av, depth - 0.41);
    g.position.copy(_ap);
    g.quaternion.setFromUnitVectors(_az, _av);
    this.scene.add(g);
    if (parent) {
      parent.updateWorldMatrix(true, false);
      parent.attach(g);
    }
    this.stuck.push({ g, t: parent ? 2 : 0 });
    if (this.stuck.length > 70) this.stuck.shift().g.removeFromParent();
    return g;
  }
}

/** Raios: tubo em zigue-zague (núcleo branco e halo azul), piscando e sumindo em ~0,4 s. */
class Bolts {
  constructor(scene) {
    this.scene = scene;
    this.core = new T.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
    this.glow = new T.MeshBasicMaterial({ color: 0x5fb4ff, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false });
    this.list = [];
    this.light = new T.PointLight(0x9fd0ff, 0, 18, 1.6);
    scene.add(this.light);
  }
  bolt(a, b, jag = 0.5, seg = 9) {
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const p = new T.Vector3().lerpVectors(a, b, u);
      p.y += FXOFF.y;
      if (i && i < seg) p.add(new T.Vector3((Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag * 0.6, (Math.random() - 0.5) * jag));
      pts.push(p);
    }
    const curve = new T.CatmullRomCurve3(pts, false, "catmullrom", 0.1);
    const g1 = new T.TubeGeometry(curve, seg * 3, 0.035, 5);
    const g2 = new T.TubeGeometry(curve, seg * 3, 0.14, 6);
    const m1 = new T.Mesh(g1, this.core.clone()), m2 = new T.Mesh(g2, this.glow.clone());
    m1.frustumCulled = m2.frustumCulled = false;
    this.scene.add(m1, m2);
    this.list.push({ m: [m1, m2], t: 0 });
  }
  flash(x, y, z, k = 1) {
    this.light.position.set(x, y + 1.5 + FXOFF.y, z);
    this.light.intensity = 60 * k;
  }
  update(dt) {
    this.light.intensity *= Math.exp(-dt * 12);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.t += dt;
      const k = b.t > 0.42 ? 0 : (1 - b.t / 0.42) * (Math.sin(b.t * 90) > -0.3 ? 1 : 0.25);
      b.m[0].material.opacity = k;
      b.m[1].material.opacity = k * 0.5;
      if (b.t > 0.42) {
        for (const m of b.m) {
          m.removeFromParent();
          m.geometry.dispose();
          m.material.dispose();
        }
        this.list.splice(i, 1);
      }
    }
  }
}

/**
 * Meia-lua de luz dourada em volta de quem leva o Golpe do Clarão (o arco largo e brilhante que
 * fecha o golpe nos vídeos): uma faixa curva que se abre, gira um pouco e some.
 */
class Arcs {
  constructor(scene, n = 6) {
    const tex = (() => {
      // brilho mais forte no meio da faixa e nas pontas apagando
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 32;
      const g = c.getContext("2d");
      const gx = g.createLinearGradient(0, 0, 256, 0);
      gx.addColorStop(0, "rgba(255,255,255,0)");
      gx.addColorStop(0.25, "rgba(255,255,255,1)");
      gx.addColorStop(0.75, "rgba(255,255,255,1)");
      gx.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gx;
      g.fillRect(0, 0, 256, 32);
      g.globalCompositeOperation = "destination-in";
      const gy = g.createLinearGradient(0, 0, 0, 32);
      gy.addColorStop(0, "rgba(0,0,0,0)");
      gy.addColorStop(0.55, "rgba(0,0,0,1)");
      gy.addColorStop(1, "rgba(0,0,0,0.2)");
      g.fillStyle = gy;
      g.fillRect(0, 0, 256, 32);
      return new T.CanvasTexture(c);
    })();
    this.items = [];
    for (let i = 0; i < n; i++) {
      // faixa curva: RingGeometry com UV refeito ao longo do ângulo
      const geo = new T.RingGeometry(0.78, 1, 64, 1, 0, Math.PI * 1.25);
      const uv = geo.attributes.uv, pos = geo.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j), y = pos.getY(j);
        const ang = Math.atan2(y, x);
        const r = Math.hypot(x, y);
        uv.setXY(j, ((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 1.25), (r - 0.78) / 0.22);
      }
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, color: 0xffc860, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.items.push({ m, t: 1, dur: 0.45, s: 1, spin: 0 });
    }
    this.i = 0;
  }
  add(p, yaw, s = 1.3, tilt = 0) {
    const it = this.items[this.i];
    this.i = (this.i + 1) % this.items.length;
    it.m.position.set(p.x, p.y + FXOFF.y, p.z);
    it.m.rotation.set(0, 0, 0);
    // de pé, de frente para quem golpeia, inclinada como o corte
    it.m.rotation.order = "YXZ";
    it.m.rotation.y = yaw;
    it.m.rotation.z = tilt - Math.PI * 0.15;
    it.base = it.m.rotation.z;
    it.t = 0;
    it.s = s;
    it.m.visible = true;
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt;
      const k = it.t / it.dur;
      if (k >= 1) {
        it.m.visible = false;
        continue;
      }
      const sc = it.s * (0.7 + 0.5 * (1 - (1 - k) ** 3));
      it.m.scale.set(sc, sc, sc);
      it.m.rotation.z = it.base - 0.9 * (1 - (1 - k) ** 2);
      it.m.material.opacity = k < 0.15 ? k / 0.15 : (1 - k) / 0.85;
    }
  }
}

export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new Particles(scene, 500, true);
    this.blood = new Particles(scene, 300, false);
    // névoa de sangue: nuvem vermelho-escura e translúcida colada ao corpo no corte (estilo PS2)
    this.gore = new Particles(scene, 420, false, { soft: true, alpha: 0.72 });
    this.glints = new Glints(scene);
    this.arcs = new Arcs(scene);
    this.decals = new Decals(scene);
    this.rings = new Rings(scene);
    this.souls = new Souls(scene);
    this.smoke = new Particles(scene, 260, false);
    this.bolts = new Bolts(scene);
    this.arrows = new Arrows(scene);
    this.trauma = 0;
    this.shakeT = 0;
    this.now = 0;
  }
  shake(a) {
    this.trauma = Math.min(1, this.trauma + a);
  }
  /** deslocamento da câmera neste quadro */
  shakeOffset(out) {
    const s = this.trauma * this.trauma;
    const t = this.shakeT;
    out.set(Math.sin(t * 61) * 0.18 * s, Math.sin(t * 47 + 1.3) * 0.14 * s, Math.sin(t * 53 + 2.1) * 0.18 * s);
    return out;
  }
  sparksAt(p, dir, n = 18, hot = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.3) * 1.4;
      const sp = 3 + Math.random() * 7 * hot;
      const vx = Math.cos(a) * Math.cos(b) * sp + dir.x * 3, vz = Math.sin(a) * Math.cos(b) * sp + dir.z * 3;
      const w = Math.random();
      this.sparks.emit(p.x, p.y, p.z, vx, Math.sin(b) * sp + 2, vz, 0.18 + Math.random() * 0.35, 0.05 + Math.random() * 0.05, 1, 0.75 + 0.25 * w, 0.35 + 0.5 * w, 2.5, 0.6);
    }
  }
  /**
   * Sangue no corte, como nos jogos de samurai do PS2 dos vídeos: em vez de jorros de gotas,
   * uma nuvem vermelho-escura e translúcida que aparece colada ao corpo, ao longo do corte,
   * se espalha um pouco no sentido do golpe e some em meio segundo; um brilho branco em estrela
   * no ponto de contato da lâmina; só os golpes fortes soltam umas poucas gotas.
   * `n` e `force` mantêm a escala antiga (n≈20 golpe leve, 40 forte, 60 morte, 120 execução).
   */
  bloodAt(p, dir, n = 26, force = 1, glint = true) {
    const k = Math.max(0.25, Math.min(2, n / 30));
    const px = -dir.z, pz = dir.x; // linha do corte, de lado em relação ao golpe
    // 1) nuvem: bolos grandes e macios, vermelho-sangue, que se abrem e derivam no sentido do golpe
    const m = Math.round(6 + 6 * k);
    const span = 0.28 + 0.2 * k;
    for (let i = 0; i < m; i++) {
      const s = (Math.random() - 0.5) * 2 * span;
      const y = p.y + (Math.random() - 0.4) * 0.45 - Math.abs(s) * 0.2;
      const sp = (0.45 + Math.random() * 0.9) * force;
      const side = (Math.random() - 0.5) * 0.6;
      const r = 0.38 + Math.random() * 0.2, gg = 0.02 + Math.random() * 0.03;
      this.gore.emit(p.x + px * s + dir.x * 0.12, y, p.z + pz * s + dir.z * 0.12, dir.x * sp + px * side, 0.05 + Math.random() * 0.3, dir.z * sp + pz * side, 0.55 + Math.random() * 0.35 * k, 0.26 + Math.random() * 0.22, r, gg, gg * 1.1, 2.2, 0.04, 1.1);
    }
    // 2) borrifo fino ao longo do corte: grãos pequenos que saem na linha da lâmina e somem rápido
    const f = Math.round(6 + 6 * k);
    for (let i = 0; i < f; i++) {
      const s = (Math.random() - 0.5) * 2 * span;
      const sp = (1.4 + Math.random() * 2.2) * force;
      this.gore.emit(p.x + px * s, p.y + (Math.random() - 0.5) * 0.3, p.z + pz * s, dir.x * sp + px * (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.8, dir.z * sp + pz * (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.2, 0.07 + Math.random() * 0.07, 0.5, 0.03, 0.035, 3.5, 0.35, 0.6);
    }
    // poucas gotas pequenas e escuras, só nos golpes fortes, mortes e execuções
    const d = k > 1.1 ? Math.round(2 + 3 * (k - 1)) : 0;
    for (let i = 0; i < d; i++) {
      const sp = 1 + Math.random() * 1.8 * force, sx = (Math.random() - 0.5) * 1.2, sz = (Math.random() - 0.5) * 1.2;
      this.blood.emit(p.x, p.y, p.z, dir.x * sp + sx, 0.6 + Math.random() * 1.4, dir.z * sp + sz, 0.9, 0.035 + Math.random() * 0.03, 0.26, 0.01, 0.012, 0.8, 1);
    }
    if (glint) this.glints.add(p, 0.55 + 0.3 * Math.min(k, 1.6));
  }
  /** Golpe do Clarão: estrela grande, meia-lua dourada e faíscas douradas no corpo atingido */
  issen(p, yaw, n = 1) {
    this.glints.add(p, 1.6);
    this.arcs.add(p, yaw, 1.25 + 0.1 * n, (n % 2 ? 1 : -1) * 0.35);
    this.burst(p, [1, 0.82, 0.4], 26, 0.06, 5, 0.4);
    this.shake(0.5);
  }
  /** clarão branco-dourado do aparo perfeito */
  parryFlash(p) {
    this.glints.add(p, 1.4);
    this.burst(p, [1, 0.9, 0.6], 18, 0.05, 6, 0.5);
  }
  /** poça de sangue que se espalha debaixo de quem caiu morto */
  pool(x, z, size = 1.1, delay = 0.55) {
    this.decals.pool(x, z, size * (0.85 + Math.random() * 0.3), this.now, 2.4, delay);
  }
  ring(x, z, r1, color = 0xffd9a0, dur = 0.45, y = 0.05) {
    this.rings.add(x, y, z, 0.3, r1, dur, color);
  }
  /** estouro da flecha explosiva: bola de fogo, brasas, fumaça e poeira, anel no chão */
  blast(x, y, z, r) {
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 1.3, sp = 2 + Math.random() * 9;
      const w = Math.random();
      this.sparks.emit(x, y, z, Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 1.5, Math.sin(a) * Math.cos(b) * sp, 0.25 + Math.random() * 0.5, 0.12 + Math.random() * 0.22, 1, 0.45 + 0.4 * w, 0.1 + 0.2 * w, 3, 0.3);
    }
    // bola de fogo: miolo claro e grande que se abre e some rápido
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 1.2, sp = 1 + Math.random() * 4.5;
      const w = Math.random();
      this.sparks.emit(x, y, z, Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 1.2, Math.sin(a) * Math.cos(b) * sp, 0.22 + Math.random() * 0.22, 0.9 + Math.random() * 1.1, 1, 0.55 + 0.35 * w, 0.15 + 0.25 * w, 4, -0.1);
    }
    // fumaça escura e poeira subindo
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 3.6, d = 0.18 + Math.random() * 0.28;
      this.smoke.emit(x + Math.cos(a) * 0.3, Math.max(0.2, y - 0.2), z + Math.sin(a) * 0.3, Math.cos(a) * sp, 0.8 + Math.random() * 2.6, Math.sin(a) * sp, 1.4 + Math.random() * 1.4, 0.9 + Math.random() * 1.0, d, d * 0.9, d * 0.82, 1.6, -0.08);
    }
    this.rings.add(x, 0.06, z, 0.4, r, 0.45, 0xff9040);
    this.rings.add(x, 0.08, z, 0.2, r * 0.6, 0.3, 0xffe0a0);
    this.shake(0.55);
  }
  /** raio do céu até o primeiro alvo e arcos saltando entre os seguintes */
  thunder(x, y, z, chain) {
    const A = new T.Vector3(), B = new T.Vector3();
    const first = chain[0] ?? { x, y, z };
    A.set(first.x + (Math.random() - 0.5) * 3, first.y + 13, first.z + (Math.random() - 0.5) * 3);
    B.set(first.x, first.y, first.z);
    this.bolts.bolt(A, B, 1.6, 14);
    this.bolts.bolt(A, B, 2.2, 12);
    for (let i = 1; i < chain.length; i++) {
      A.set(chain[i - 1].x, chain[i - 1].y, chain[i - 1].z);
      B.set(chain[i].x, chain[i].y, chain[i].z);
      this.bolts.bolt(A, B, 0.7, 8);
    }
    for (const c of chain) this.burst(c, [0.75, 0.9, 1], 22, 0.08, 6);
    this.bolts.flash(first.x, first.y, first.z, 1);
    this.rings.add(first.x, 0.06, first.z, 0.3, 2.4, 0.35, 0x9fd8ff);
    this.shake(0.5);
  }
  /** faíscas/estilhaços coloridos saindo de um ponto */
  burst(p, rgb, n = 14, size = 0.06, speed = 4, grav = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.2) * 1.4, sp = speed * (0.3 + Math.random());
      this.sparks.emit(p.x, p.y, p.z, Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 1, Math.sin(a) * Math.cos(b) * sp, 0.25 + Math.random() * 0.35, size * (0.6 + Math.random()), rgb[0], rgb[1], rgb[2], 2.5, grav);
    }
  }
  /** névoa (normal, não aditiva): geada branca, gás do veneno */
  mist(x, y, z, rgb, n = 20, r = 1, up = 0.6, size = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r, sp = 0.3 + Math.random() * 1.2;
      this.smoke.emit(x + Math.cos(a) * d, y + Math.random() * 0.3, z + Math.sin(a) * d, Math.cos(a) * sp, up * (0.4 + Math.random()), Math.sin(a) * sp, 0.8 + Math.random() * 0.8, size * (0.6 + Math.random() * 0.7), rgb[0], rgb[1], rgb[2], 2, -0.05);
    }
  }
  /** explosão de geada onde a flecha de gelo cai */
  frost(x, y, z, r) {
    this.burst({ x, y: y + 0.3, z }, [0.8, 0.95, 1], 40, 0.09, 6);
    this.mist(x, y, z, [0.86, 0.94, 1], 30, r * 0.7, 0.5, 0.8);
    this.rings.add(x, 0.06, z, 0.3, r, 0.5, 0xc6f2ff);
  }
  /** poeira de flecha cravando no chão */
  dust(x, y, z, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.4 + Math.random() * 1.2, d = 0.45 + Math.random() * 0.15;
      this.smoke.emit(x, y + 0.03, z, Math.cos(a) * sp, 0.4 + Math.random() * 0.8, Math.sin(a) * sp, 0.5 + Math.random() * 0.4, 0.12 + Math.random() * 0.12, d, d * 0.88, d * 0.75, 3, 0.2);
    }
  }
  /** aura dourada da carga (rajada / tiro tenso cheio): faíscas subindo em volta do arco */
  aura(p, k = 1, gold = true) {
    const n = Math.random() < k ? 2 : 1;
    // gold: true = dourado; false = branco; "storm" = azul elétrico
    const storm = gold === "storm";
    for (let i = 0; i < n + (storm ? 1 : 0); i++) {
      const a = Math.random() * Math.PI * 2, r = 0.12 + Math.random() * 0.3;
      const w = Math.random();
      const c = storm ? [0.55 + 0.45 * w, 0.8 + 0.2 * w, 1] : gold ? [1, 0.78 + 0.2 * w, 0.25 + 0.3 * w] : [1, 0.9, 0.9];
      const v = storm ? 3 : 0.4;
      this.sparks.emit(p.x + Math.cos(a) * r, p.y - 0.15 + Math.random() * 0.3, p.z + Math.sin(a) * r, Math.cos(a) * v * (Math.random() - 0.3), storm ? (Math.random() - 0.5) * 3 : 0.8 + Math.random() * 1.4, Math.sin(a) * v * (Math.random() - 0.3), storm ? 0.08 + Math.random() * 0.12 : 0.35 + Math.random() * 0.3, 0.04 + 0.05 * k * Math.random(), c[0], c[1], c[2], 1.5, -0.2);
    }
  }
  update(dt, souls, arrows) {
    this.now += dt;
    this.shakeT += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.sparks.update(dt);
    this.smoke.update(dt);
    this.arrows.sync(arrows ?? [], dt);
    this.bolts.update(dt);
    this.gore.update(dt);
    this.glints.update(dt);
    this.arcs.update(dt);
    this.decals.update(dt);
    this.blood.update(dt, (x, z, s) => {
      if (Math.random() < 0.5) this.decals.add(x, z, 0.12 + s * 3 + Math.random() * 0.12, this.now);
    });
    this.rings.update(dt);
    this.souls.sync(souls ?? [], dt);
  }
}
