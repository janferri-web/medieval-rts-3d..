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
class Particles {
  constructor(scene, n, additive) {
    this.n = n;
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.c = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.size = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.grav = new Float32Array(n);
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
      uniforms: { scale: { value: 400 } },
      vertexShader: `attribute vec3 color; attribute float fade; attribute float psize; uniform float scale; varying vec3 vC; varying float vF;
        void main(){ vC = color; vF = fade; vec4 mv = modelViewMatrix*vec4(position,1.);
          gl_PointSize = fade > 0. ? psize*scale/-mv.z : 0.; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vF; void main(){ float d = length(gl_PointCoord-.5);
        float a = smoothstep(.5, ${additive ? ".0" : ".32"}, d); gl_FragColor = vec4(vC, a*vF); }`,
    });
    this.points = new T.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, drag = 1, grav = 1) {
    const i = this.i;
    this.i = (this.i + 1) % this.n;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.c.set([r, g, b], i * 3);
    this.life[i] = this.max[i] = life;
    this.size[i] = size;
    this.drag[i] = drag;
    this.grav[i] = grav;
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
      if (this.p[j + 1] < 0.02) {
        if (onLand && this.grav[i] > 0.5) onLand(this.p[j], this.p[j + 2], this.size[i]);
        this.life[i] = 0;
      }
      this.fade[i] = Math.max(0, Math.min(1, this.life[i] / this.max[i] * 2));
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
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
class Decals {
  constructor(scene, n = 90) {
    this.n = n;
    this.i = 0;
    this.mesh = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0x2c0303, alphaMap: splatTexture(), transparent: true, depthWrite: false, roughness: 0.35, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }),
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
  }
  add(x, z, size, now) {
    if (now - this.last < 0.02) return;
    this.last = now;
    const s = size;
    this.q.setFromAxisAngle(this.up, Math.random() * 6.28);
    this.m.compose(new T.Vector3(x, 0.015 + (this.i % 7) * 0.0015, z), this.q, new T.Vector3(s, 1, s * (0.7 + Math.random() * 0.6)));
    this.mesh.setMatrixAt(this.i, this.m);
    this.i = (this.i + 1) % this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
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
    it.m.position.set(x, y, z);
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

/** Almas: esferas vermelhas que saem do corpo e voam até o herói. */
class Souls {
  constructor(scene, n = 40) {
    this.items = [];
    const geo = new T.SphereGeometry(0.07, 8, 6);
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xff3030, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
      const halo = new T.Mesh(geo, m.material.clone());
      halo.scale.setScalar(3.2);
      halo.material.opacity = 0.25;
      m.add(halo);
      m.visible = false;
      scene.add(m);
      this.items.push({ m, t: 0, v: new T.Vector3() });
    }
    this.i = 0;
  }
  spawn(x, z, count) {
    for (let k = 0; k < count; k++) {
      const it = this.items[this.i];
      this.i = (this.i + 1) % this.items.length;
      it.m.position.set(x, 1.1, z);
      it.v.set((Math.random() - 0.5) * 4, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 4);
      it.t = 0;
      it.m.visible = true;
    }
  }
  update(dt, target, onArrive) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt;
      if (it.t > 0.55) {
        const d = target.clone().sub(it.m.position);
        const l = d.length();
        if (l < 0.35) {
          it.m.visible = false;
          onArrive?.();
          continue;
        }
        it.v.lerp(d.multiplyScalar(14 / l), Math.min(1, dt * 6));
      } else it.v.multiplyScalar(Math.exp(-3 * dt));
      it.m.position.addScaledVector(it.v, dt);
      const s = 0.8 + 0.3 * Math.sin(it.t * 20);
      it.m.scale.setScalar(s);
    }
  }
}

/** Sons sintetizados. */
export class Sound {
  constructor() {
    this.ctx = null;
    this.vol = 0.8;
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
    if (!this.ctx) return;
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
    }
  }
}

export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new Particles(scene, 500, true);
    this.blood = new Particles(scene, 700, false);
    this.decals = new Decals(scene);
    this.rings = new Rings(scene);
    this.souls = new Souls(scene);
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
  bloodAt(p, dir, n = 26, force = 1) {
    for (let i = 0; i < n; i++) {
      const sp = (2 + Math.random() * 4.5) * force;
      const sx = (Math.random() - 0.5) * 2.2, sz = (Math.random() - 0.5) * 2.2;
      const dk = 0.3 + Math.random() * 0.35;
      this.blood.emit(p.x, p.y, p.z, dir.x * sp + sx, 1.2 + Math.random() * 3 * force, dir.z * sp + sz, 1.2, 0.06 + Math.random() * 0.09, dk, 0.01, 0.015, 0.6, 1);
    }
    // névoa vermelha no ponto do corte
    for (let i = 0; i < 6; i++)
      this.blood.emit(p.x, p.y, p.z, dir.x * 1.5 + (Math.random() - 0.5), 0.4 + Math.random(), dir.z * 1.5 + (Math.random() - 0.5), 0.35, 0.3 + Math.random() * 0.2, 0.55, 0.02, 0.02, 4, 0.05);
  }
  ring(x, z, r1, color = 0xffd9a0, dur = 0.45, y = 0.05) {
    this.rings.add(x, y, z, 0.3, r1, dur, color);
  }
  update(dt, soulTarget, onSoul) {
    this.now += dt;
    this.shakeT += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.sparks.update(dt);
    this.blood.update(dt, (x, z, s) => {
      if (Math.random() < 0.35) this.decals.add(x, z, 0.25 + s * 5 + Math.random() * 0.35, this.now);
    });
    this.rings.update(dt);
    this.souls.update(dt, soulTarget, onSoul);
  }
}
