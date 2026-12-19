import * as T from "three";
import { DUNAS } from "./config.js";
import { blastSlot } from "./brain.js";
import { Particles } from "../fx.js";

/**
 * Guardião das Dunas — o visual da areia. A areia faz quase toda a ação, no estilo do anime:
 * massas que escorrem (faixas claras e escuras correndo no sentido do fluxo), bordas que
 * esfarelam em línguas soltas, fitas de areia circulando em volta dele, nuvens de poeira em
 * "couve-flor" nos impactos e grãos soltos. Tudo é lido do estado da simulação
 * (src/lamina/dunas/brain.js): o que se vê é o que acerta.
 */
const N = DUNAS;
const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (u) => u * u * (3 - 2 * u);
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
const rgbSand = (k = Math.random()) => [0.74 + 0.16 * k, 0.56 + 0.14 * k, 0.32 + 0.12 * k];
const TIME = { value: 0 };

// ------------------------------------------------------------------------------- material da areia
const GRAD = (() => {
  const t = new T.DataTexture(new Uint8Array([80, 150, 225]), 3, 1, T.RedFormat);
  t.minFilter = t.magFilter = T.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
/**
 * Areia em cel shading: cor em faixas que correm com o fluxo (uFlow, em uv), grão fino, e bordas
 * que esfarelam (atributo `fray` 0..1 + uDissolve para desmanchar tudo).
 */
function sandMat(o = {}) {
  const m = new T.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD, side: T.DoubleSide });
  const u = {
    uTime: TIME,
    uDissolve: { value: 0 },
    uFlow: { value: new T.Vector2(...(o.flow ?? [0, -0.6])) },
    uStreak: { value: new T.Vector2(...(o.streak ?? [10, 2])) },
    uFray: { value: o.fray ?? 1 },
    // relevo: a superfície ondula em calombos que escorrem (nada de casca lisa)
    uLump: { value: o.lump ?? 0.07 },
    uLumpF: { value: o.lumpF ?? 3.2 },
  };
  m.userData.u = u;
  m.customProgramCacheKey = () => "duSand";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float fray; attribute vec2 suv; varying float vFray; varying vec2 vSUv; varying vec3 vSWp;
uniform float uTime; uniform float uLump; uniform float uLumpF;
float dlH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float dlN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dlH(i), dlH(i + vec3(1,0,0)), f.x), mix(dlH(i + vec3(0,1,0)), dlH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dlH(i + vec3(0,0,1)), dlH(i + vec3(1,0,1)), f.x), mix(dlH(i + vec3(0,1,1)), dlH(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vec3 lw = (modelMatrix * vec4(transformed, 1.0)).xyz * uLumpF + vec3(0.0, -uTime * 1.1, uTime * 0.4);
float ln = 0.6 * dlN(lw) + 0.3 * dlN(lw * 2.3 + 4.1) + 0.1 * dlN(lw * 5.1 + 9.7);
transformed += normalize(objectNormal + 1e-5) * (ln - 0.45) * uLump * (1.0 + fray * 1.5);
vFray = fray;
vSUv = suv;
vSWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uTime; uniform float uDissolve; uniform vec2 uFlow; uniform vec2 uStreak; uniform float uFray;
varying float vFray; varying vec2 vSUv; varying vec3 vSWp;
float dsH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dsN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dsH(i), dsH(i + vec2(1.0, 0.0)), f.x), mix(dsH(i + vec2(0.0, 1.0)), dsH(i + vec2(1.0, 1.0)), f.x), f.y); }
float dsF(vec2 p){ return 0.55 * dsN(p) + 0.3 * dsN(p * 2.13 + 7.1) + 0.15 * dsN(p * 4.7 + 3.3); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  vec2 sq = vSUv * uStreak + uFlow * uTime;
  float st = dsF(sq);
  float big = dsN(vSWp.xz * 0.7 + vSWp.y * 0.5 + uTime * 0.2);
  float band = smoothstep(0.44, 0.56, st + (big - 0.5) * 0.4);
  vec3 sc = mix(vec3(0.46, 0.27, 0.12), vec3(0.8, 0.57, 0.3), band);
  sc = mix(sc, vec3(0.93, 0.75, 0.47), smoothstep(0.76, 0.9, st) * 0.7);
  sc = mix(sc, vec3(0.34, 0.19, 0.08), smoothstep(0.3, 0.16, st) * 0.6);
  sc *= 0.85 + 0.22 * dsH(floor(vSWp.xz * 60.0) + floor(vSWp.y * 60.0) * 7.0);
  diffuseColor.rgb *= sc;
  float er = dsF(vSUv * vec2(9.0, 5.0) + vSWp.xz * 1.1 + uTime * vec2(0.35, 1.1));
  float cut = max(vFray * uFray, uDissolve);
  if (cut > 0.001 && er < cut * 1.12 - 0.04) discard;`,
      );
  };
  return m;
}
/** acrescenta os atributos que o material usa (suv, fray) a uma geometria pronta do three */
function prep(geo, frayFn = null) {
  const uv = geo.attributes.uv;
  const n = geo.attributes.position.count;
  geo.setAttribute("suv", new T.BufferAttribute(uv ? uv.array.slice() : new Float32Array(n * 2), 2));
  const f = new Float32Array(n);
  if (frayFn && uv) for (let i = 0; i < n; i++) f[i] = frayFn(uv.getX(i), uv.getY(i));
  geo.setAttribute("fray", new T.BufferAttribute(f, 1));
  return geo;
}
/** malha em grade (nu × nv) com posição dinâmica; `frayFn(u, v)` diz onde a borda esfarela */
function gridGeo(nu, nv, frayFn, uScale = 1, vScale = 1) {
  const g = new T.BufferGeometry();
  const n = (nu + 1) * (nv + 1);
  g.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
  const suv = new Float32Array(n * 2), fray = new Float32Array(n);
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const k = j * (nu + 1) + i;
      suv[k * 2] = (i / nu) * uScale;
      suv[k * 2 + 1] = (j / nv) * vScale;
      fray[k] = frayFn ? frayFn(i / nu, j / nv) : 0;
    }
  g.setAttribute("suv", new T.BufferAttribute(suv, 2));
  g.setAttribute("fray", new T.BufferAttribute(fray, 1));
  const idx = [];
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  g.setIndex(idx);
  return g;
}
/** ruído contínuo barato (forma ondulando) */
const nz = (x, y, t) => Math.sin(x * 3.1 + t * 2.3) * 0.5 + Math.sin(y * 4.7 - t * 1.7 + x) * 0.3 + Math.sin((x + y) * 7.3 + t * 3.1) * 0.2;

// ------------------------------------------------------------------------------- fita de areia
/**
 * Um fluxo de areia ao longo de uma curva (tubo achatado que pode afinar): os braços do caixão, os
 * dedos, as fitas que circulam em volta dele, a defesa subindo do chão, os rastros.
 */
class SandStream {
  constructor(scene, opts = {}) {
    this.S = opts.S ?? 22;
    this.R = opts.R ?? 8;
    this.mat = sandMat({ flow: opts.flow ?? [0, -1.4], streak: opts.streak ?? [3, 1.2], fray: 1, lump: opts.lump ?? 0.035, lumpF: opts.lumpF ?? 5 });
    const n = (this.S + 1) * (this.R + 1);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute("suv", new T.BufferAttribute(new Float32Array(n * 2), 2).setUsage(T.DynamicDrawUsage));
    g.setAttribute("fray", new T.BufferAttribute(new Float32Array(n), 1).setUsage(T.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < this.S; i++)
      for (let j = 0; j < this.R; j++) {
        const a = i * (this.R + 1) + j, b = a + 1, c = a + this.R + 1, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new T.Mesh(g, this.mat);
    this.mesh.castShadow = opts.shadow ?? true;
    this.mesh.frustumCulled = false;
    this.curve = new T.CatmullRomCurve3([new T.Vector3(), new T.Vector3(0, 1, 0)]);
    this.scene = scene;
    scene.add(this.mesh);
  }
  set visible(v) {
    this.mesh.visible = v;
  }
  set dissolve(v) {
    this.mat.userData.u.uDissolve.value = v;
  }
  /**
   * pts: [[x,y,z], ...] (≥ 2); r(u): raio ao longo (0 = cauda, 1 = ponta); flat: achata o corte
   * (fita no chão); tail/head: trecho que esfarela em cada ponta.
   */
  update(pts, r, o = {}) {
    const P = this.curve.points;
    while (P.length < pts.length) P.push(new T.Vector3());
    P.length = pts.length;
    pts.forEach((p, i) => P[i].set(p[0], p[1], p[2]));
    const flat = o.flat ?? 1, tail = o.tail ?? 0.15, head = o.head ?? 0.2, len = o.len ?? 1;
    const pos = this.geo.attributes.position, suv = this.geo.attributes.suv, fr = this.geo.attributes.fray;
    const p = new T.Vector3(), tg = new T.Vector3(), nm = new T.Vector3(), bn = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    for (let i = 0; i <= this.S; i++) {
      const u = i / this.S;
      this.curve.getPoint(u, p);
      this.curve.getTangent(Math.min(0.999, Math.max(0.001, u)), tg);
      nm.crossVectors(tg, Math.abs(tg.y) > 0.92 ? bn.set(1, 0, 0) : up).normalize();
      bn.crossVectors(nm, tg).normalize();
      const rr = Math.max(0.001, r(u));
      const f = Math.max(tail > 0 ? 1 - u / tail : 0, head > 0 ? (u - (1 - head)) / head : 0, 0);
      for (let j = 0; j <= this.R; j++) {
        const a = (j / this.R) * Math.PI * 2;
        const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr * flat;
        const k = i * (this.R + 1) + j;
        pos.setXYZ(k, p.x + nm.x * ca + bn.x * sa, p.y + nm.y * ca + bn.y * sa, p.z + nm.z * ca + bn.z * sa);
        suv.setXY(k, j / this.R, u * len);
        fr.setX(k, Math.min(1, f));
      }
    }
    pos.needsUpdate = suv.needsUpdate = fr.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
  dispose() {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
  }
}

// ------------------------------------------------------------------------------- nuvens de poeira
function puffTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  // couve-flor: bolas sobrepostas, topo claro, base sombreada
  // nuvem de poeira: bolas macias de tamanhos variados, sem contorno duro
  const balls = [[64, 72, 30], [40, 80, 22], [88, 78, 22], [52, 54, 20], [78, 54, 19], [64, 40, 15], [30, 92, 13], [98, 94, 13], [70, 92, 16]];
  for (const [bx, by, r] of balls) {
    const g = x.createRadialGradient(bx - r * 0.25, by - r * 0.35, r * 0.1, bx, by, r);
    g.addColorStop(0, "rgba(240,214,168,0.9)");
    g.addColorStop(0.6, "rgba(214,178,126,0.7)");
    g.addColorStop(1, "rgba(180,140,92,0)");
    x.fillStyle = g;
    x.beginPath();
    x.arc(bx, by, r, 0, Math.PI * 2);
    x.fill();
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
class Puffs {
  constructor(scene, n = 320) {
    this.n = n;
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.c = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.size = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.fade = new Float32Array(n);
    this.i = 0;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute("color", new T.BufferAttribute(this.c, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute("fade", new T.BufferAttribute(this.fade, 1).setUsage(T.DynamicDrawUsage));
    g.setAttribute("psize", new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage));
    this.geo = g;
    this.mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: puffTexture() }, scale: { value: 420 } },
      vertexShader: `attribute vec3 color; attribute float fade; attribute float psize; uniform float scale; varying vec3 vC; varying float vF;
        void main(){ vC = color; vF = fade; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = fade > 0.0 ? psize * scale / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vF;
        void main(){ vec4 t = texture2D(map, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y)); if (t.a < 0.02) discard;
          gl_FragColor = vec4(t.rgb * vC, t.a * vF); }`,
    });
    this.points = new T.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, size, tone = 1, grow = 0.8) {
    const i = this.i;
    this.i = (i + 1) % this.n;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    // creme claro puxando para o tom de areia
    this.c.set([0.95, 0.84 + 0.06 * tone, 0.68 + 0.1 * tone], i * 3);
    this.life[i] = this.max[i] = life;
    this.size[i] = size;
    this.grow[i] = grow;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        this.fade[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const j = i * 3, k = Math.exp(-2.2 * dt);
      this.v[j] *= k;
      this.v[j + 1] *= k;
      this.v[j + 2] *= k;
      this.p[j] += this.v[j] * dt;
      this.p[j + 1] = Math.max(0.05, this.p[j + 1] + this.v[j + 1] * dt);
      this.p[j + 2] += this.v[j + 2] * dt;
      this.size[i] *= 1 + this.grow[i] * dt;
      const u = this.life[i] / this.max[i];
      this.fade[i] = Math.min(1, u * 2.2) * 0.62;
    }
    for (const a of ["position", "color", "fade", "psize"]) this.geo.attributes[a].needsUpdate = true;
  }
}

// ------------------------------------------------------------------------------- animação do corpo
/** Animação do chefe e do clone (o corpo faz pouco: gestos calmos). */
export function animateDunas(v, actor, w, h) {
  const { sample, play, loco, locoWeights } = h;
  const a = v.a;
  const move = () => {
    if (actor.speed < 0.3) play("duIdle", 0.25);
    else loco(locoWeights(a, actor, { f: "duWalk", b: "duWalk", l: "duWalk", r: "duWalk" }), actor.speed, "duWalk");
  };
  if (actor.F.clone) {
    switch (actor.state) {
      case "form":
        play("duIdle", 0.1);
        return { yaw: 0 };
      case "approach":
        if (actor.speed > 2.2) loco([["swRun", 1]], actor.speed, "swRun");
        else move();
        return { yaw: 0 };
      case "circle":
      case "idle":
      case "recover":
        move();
        return { yaw: 0 };
      case "attack": {
        const m = actor.move;
        if (!m) return null;
        const t = actor.moveT;
        const u = t <= m.hit ? (t / m.hit) * 0.5 : t <= m.hitEnd ? 0.5 + ((t - m.hit) / (m.hitEnd - m.hit)) * 0.1 : 0.6 + ((t - m.hitEnd) / Math.max(1e-3, m.dur - m.hitEnd)) * 0.4;
        sample("duCloneStrike", u, 0.08, "cs" + (v.swingN ?? 0));
        return { yaw: 0 };
      }
    }
    return null;
  }
  switch (actor.state) {
    case "enter":
    case "approach":
    case "circle":
    case "idle":
    case "recover":
    case "feared":
      move();
      return { yaw: 0 };
    case "intro":
      play("duIdle", 0.3);
      return { yaw: 0 };
    case "glide":
      play("duGlide", 0.2);
      return { yaw: 0 };
    case "surge":
      sample("duSurge", Math.min(0.95, (actor.st / N.surge.wind) * 0.6), 0.08, "sg" + (v.abN ?? 0));
      return { yaw: 0 };
    case "conjure":
      sample("duConjure", actor.st / N.clone.form, 0.1, "cj" + (v.abN ?? 0));
      return { yaw: 0 };
    case "shield": {
      const S = N.shield, s = actor.shield;
      const tot = S.form + S.hold + S.fall;
      const t = !s ? 0 : s.phase === "form" ? s.t : s.phase === "hold" ? S.form + s.t : S.form + S.hold + s.t;
      sample("duShield", t / tot, 0.06, "sh" + (v.abN ?? 0));
      return { yaw: 0 };
    }
    case "blast": {
      const B = N.blast;
      const t = actor.st;
      const u = t < B.wind ? (t / B.wind) * 0.48 : 0.48 + ((t - B.wind) / B.gap) * 0.12;
      sample("duBlast", Math.min(0.95, u), 0.08, "bl" + (v.abN ?? 0));
      return { yaw: 0 };
    }
    case "coffin": {
      const C = N.coffin, c = actor.coffin, cap = w.capture;
      let u = 0.3;
      if (!c || c.phase === "wind") u = (actor.st / C.wind) * 0.3;
      else if (c.phase === "travel") u = 0.3 + (c.t / Math.max(0.1, c.dur)) * 0.2;
      else if (c.phase === "close") u = 0.5 + (c.t / C.close) * 0.1;
      else if (cap?.phase === "wrap") u = 0.6 + cap.k * 0.1;
      else if (cap?.phase === "pause") u = 0.7 + (cap.t / C.pause) * 0.1;
      else if (cap?.phase === "crush") u = 0.8 + (cap.t / C.crush) * 0.12;
      sample("duCoffin", u, 0.08, "cf" + (v.abN ?? 0));
      return { yaw: 0 };
    }
    case "tsunami":
      sample("duTsunami", (actor.st / N.tsunami.wind) * 0.8, 0.1, "ts" + (v.abN ?? 0));
      return { yaw: 0 };
  }
  return null;
}

/** Recorte do clone: um brilho de areia discreto (a diferença visual do verdadeiro). */
export function dunasRim(v, actor, w) {
  const rim = v.a.inst.material.userData.rim?.value;
  if (!rim || !actor.F?.clone) return;
  const p = 0.35 + 0.12 * Math.sin(w.t * 4 + actor.id);
  rim.setRGB(0.9 * p, 0.7 * p, 0.35 * p);
}

// ------------------------------------------------------------------------------- vista
export class DunasView {
  constructor({ scene, fx, sound, callout, project }) {
    Object.assign(this, { scene, fx, sound, callout, project });
    this.t = 0;
    this.grains = new Particles(scene, 1400, false);
    this.puffs = new Puffs(scene);
    this.orbit = new Map(); // chefe → fitas circulando (a defesa sempre presente)
    this.guards = []; // areia subindo onde o golpe ia acertar
    this.walls = new Map(); // escudo de areia
    this.orbs = new Map(); // esferas da rajada (antes do disparo)
    this.shots = new Map(); // esferas voando
    this.waves = new Map(); // ondas (tsunami e a onda normal)
    this.warns = new Map(); // faixa de aviso do tsunami
    this.hands = null;
    this.cocoon = null;
    this.forms = new Map(); // clone se formando: monte de areia
    this.piles = []; // areia que fica no chão
    this.later = [];
    this.sphere = new T.SphereGeometry(1, 32, 24);
    prep(this.sphere);
  }

  reset() {
    for (const o of this.orbit.values()) o.streams.forEach((s) => s.dispose());
    for (const g of this.guards) this.dropGuard(g);
    for (const m of this.walls.values()) this.disposeMesh(m.mesh);
    for (const o of this.orbs.values()) this.dropOrbSet(o, false);
    for (const s of this.shots.values()) this.dropShot(s);
    for (const m of this.waves.values()) this.dropWave(m);
    for (const m of this.warns.values()) this.scene.remove(m);
    for (const m of this.forms.values()) this.disposeMesh(m);
    for (const p of this.piles) this.disposeMesh(p.mesh);
    this.orbit.clear();
    this.guards = [];
    this.walls.clear();
    this.orbs.clear();
    this.shots.clear();
    this.waves.clear();
    this.warns.clear();
    this.forms.clear();
    this.piles = [];
    this.later = [];
    this.dropHands();
    this.dropCocoon();
  }
  disposeMesh(m) {
    this.scene.remove(m);
    if (m.geometry !== this.sphere) m.geometry.dispose();
    m.material.dispose?.();
  }
  blob(mat) {
    const m = new T.Mesh(this.sphere, mat ?? sandMat({ flow: [0.4, -0.8], streak: [6, 3], lump: 0.32, lumpF: 5 }));
    m.castShadow = true;
    this.scene.add(m);
    return m;
  }

  // ----------------------------------------------------------------------------- partículas
  burst(x, y, z, n = 30, sp = 3, up = 1.5, size = 0.05) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = sp * (0.2 + Math.random());
      const c = rgbSand();
      this.grains.emit(x, y, z, Math.cos(a) * s, up * (0.3 + Math.random()), Math.sin(a) * s, 0.5 + Math.random() * 0.5, size * (0.6 + Math.random() * 0.8), c[0], c[1], c[2], 1.2, 1);
    }
  }
  fall(x, y, z, r, n = 20, size = 0.05) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r;
      const c = rgbSand();
      this.grains.emit(x + Math.cos(a) * d, y + (Math.random() - 0.5) * r, z + Math.sin(a) * d, (Math.random() - 0.5) * 0.6, -Math.random() * 0.5, (Math.random() - 0.5) * 0.6, 0.7 + Math.random() * 0.6, size * (0.6 + Math.random() * 0.8), c[0], c[1], c[2], 0.6, 1);
    }
  }
  /** nuvem de poeira em couve-flor (anime) */
  puff(x, y, z, n = 6, r = 0.5, size = 0.9, up = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r, s = 0.4 + Math.random() * 1.2;
      this.puffs.emit(x + Math.cos(a) * d, y + Math.random() * 0.25, z + Math.sin(a) * d, Math.cos(a) * s, up * (0.4 + Math.random()), Math.sin(a) * s, 0.7 + Math.random() * 0.6, size * (0.6 + Math.random() * 0.6), Math.random());
    }
  }
  pile(x, z, r = 0.7, life = 7) {
    const m = this.blob(sandMat({ flow: [0, 0], streak: [6, 3], lump: 0.3, lumpF: 3 }));
    m.scale.set(r, r * 0.25, r);
    m.position.set(x, -r * 0.04, z);
    m.rotation.y = Math.random() * 6;
    m.receiveShadow = true;
    this.piles.push({ mesh: m, t: 0, life, r });
  }
  swirl(x, z, r, y) {
    const a = this.t * 9;
    for (let i = 0; i < 3; i++) {
      const b = a + (i * Math.PI * 2) / 3;
      const c = rgbSand();
      this.grains.emit(x + Math.sin(b) * r, y, z + Math.cos(b) * r, Math.cos(b) * 2.5, 0.6, -Math.sin(b) * 2.5, 0.45, 0.05, c[0], c[1], c[2], 1.5, 0.15);
    }
  }
  chip(x, y, z) {
    this.burst(x, y, z, 22, 2.4, 1.2, 0.06);
    this.puff(x, y, z, 3, 0.2, 0.6, 0.3);
  }

  // ----------------------------------------------------------------------------- eventos
  event(e, w, views) {
    const fx = this.fx;
    const v = e.who !== undefined ? views.get(e.who) : null;
    switch (e.type) {
      case "duIntro":
        for (let i = 0; i < 50; i++) this.later.push({ t: this.t + i * 0.025, fn: () => this.swirl(e.x, e.z, 1.3, 0.2 + i * 0.03) });
        this.puff(e.x, 0.1, e.z, 10, 1.2, 1.2, 0.5);
        this.callout(N.name, "#e9c98c");
        return true;
      case "duGlide":
        this.puff(e.x, 0.05, e.z, 4, 0.4, 0.9, 0.3);
        return true;
      case "duAutoGuard":
        this.addGuard(e);
        this.sound.play("sand", 0.7);
        fx.shake(0.06);
        return true;
      case "duGuardBreak": {
        // a areia cansa e cai: as fitas desabam em volta dele
        const o = this.orbit.get(e.who);
        if (o) o.drop = this.t;
        this.puff(e.x, 0.2, e.z, 10, 1.0, 1.1, 0.4);
        this.fall(e.x, 1.0, e.z, 1.0, 50, 0.06);
        this.callout("A areia caiu!", "#e9c98c");
        return true;
      }
      case "duGuardReform":
        this.puff(e.x, 0.05, e.z, 6, 0.8, 0.9, 0.6);
        for (let i = 0; i < 30; i++) this.later.push({ t: this.t + i * 0.02, fn: () => this.swirl(e.x, e.z, 0.9, 0.1 + i * 0.04) });
        return true;
      case "duShieldForm":
        if (v) v.abN = (v.abN ?? 0) + 1;
        this.sound.play("duHiss");
        this.makeWall(e);
        return true;
      case "duShieldHit": {
        const W = this.walls.get(e.who);
        if (W) W.dents.push({ ang: e.dir !== undefined ? e.dir + Math.PI : W.yaw, y: e.y ?? 1.1, t: this.t });
        this.burst(e.x, e.y ?? 1.1, e.z, 24, 2.6, 1.4, 0.06);
        this.puff(e.x, (e.y ?? 1.1) - 0.2, e.z, 3, 0.25, 0.8, 0.3);
        fx.shake(0.12);
        this.sound.play("sand", 0.8);
        return true;
      }
      case "duShieldFall":
        return true;
      case "duShieldEnd": {
        const W = this.walls.get(e.who);
        if (W) {
          this.disposeMesh(W.mesh);
          this.walls.delete(e.who);
          this.puff(W.x + Math.sin(W.yaw) * N.shield.dist, 0.05, W.z + Math.cos(W.yaw) * N.shield.dist, 6, 1.1, 1.0, 0.3);
        }
        return true;
      }
      case "duSurgeWind":
        if (v) v.abN = (v.abN ?? 0) + 1;
        this.sound.play("duHiss", 0.6);
        return true;
      case "duSurge":
        this.makeWave(e, true);
        this.puff(e.x, 0.05, e.z, 4, 0.4, 0.9, 0.4);
        return true;
      case "duSurgeEnd":
      case "duTsunamiEnd": {
        const W = this.waves.get(e.id);
        if (W) {
          this.dropWave(W);
          this.waves.delete(e.id);
        }
        // a onda perde altura e espalha pelo chão
        const dx = Math.cos(e.yaw), dz = -Math.sin(e.yaw);
        const n = e.type === "duSurgeEnd" ? 2 : 4;
        for (let i = -n; i <= n; i++) {
          const x = e.x + (dx * i * e.width) / (2 * n + 1), z = e.z + (dz * i * e.width) / (2 * n + 1);
          this.puff(x, 0.1, z, 2, 0.4, 1.0, 0.3);
          this.fall(x, 0.5, z, 0.5, 8, 0.05);
        }
        return true;
      }
      case "duBlastWind":
        if (v) v.abN = (v.abN ?? 0) + 1;
        this.sound.play("duHiss");
        this.makeOrbs(e.who);
        return true;
      case "duBlastFire":
        this.puff(e.x, e.y, e.z, 2, 0.1, 0.5, 0.1);
        this.sound.play("sand", 0.6);
        return true;
      case "duShotEnd": {
        const s = this.shots.get(e.id);
        if (s) {
          this.dropShot(s);
          this.shots.delete(e.id);
        }
        this.burst(e.x, e.y, e.z, 30, 2.4, 1.2, 0.06);
        this.puff(e.x, e.y, e.z, 4, 0.25, 0.9, 0.3);
        if (e.y < 0.6) this.pile(e.x, e.z, 0.35, 4);
        return true;
      }
      case "duBlastCancel": {
        const o = this.orbs.get(e.who);
        if (o) this.dropOrbSet(o, true);
        this.orbs.delete(e.who);
        return true;
      }
      case "duCoffinWind":
        if (v) v.abN = (v.abN ?? 0) + 1;
        this.sound.play("duHiss");
        return true;
      case "duHands":
        this.makeHands();
        return true;
      case "duHandsClose":
        this.sound.play("sand", 1);
        return true;
      case "duCapture":
        this.makeCocoon(e.x, e.z);
        this.puff(e.x, 0.1, e.z, 8, 0.7, 1.0, 0.5);
        this.tintFn?.("rgba(150,110,50,0.35)", 0.45, 0.4);
        return true;
      case "duFuneral":
        if (this.cocoon) this.cocoon.crushT = this.t;
        this.burst(e.x, 1.2, e.z, 50, 3.2, 1.8, 0.07);
        this.puff(e.x, 0.6, e.z, 12, 0.7, 1.3, 0.7);
        fx.shake(0.6);
        this.sound.play("sand", 1.4);
        this.callout("Funeral de Areia", "#e9c98c");
        return true;
      case "duRelease":
        if (this.cocoon) {
          const c = this.cocoon;
          this.cocoon.release = this.t;
          for (let i = 0; i < 6; i++) this.fall(c.x, 0.3 + i * 0.32, c.z, 0.6, 14, 0.07);
          this.puff(c.x, 0.3, c.z, 10, 0.8, 1.2, 0.4);
          this.pile(c.x, c.z, 1.0, 8);
        }
        return true;
      case "duHandsMiss":
      case "duHandsEnd":
        this.crumbleHands(e.type === "duHandsMiss");
        return true;
      case "duTsunamiWind":
        if (v) v.abN = (v.abN ?? 0) + 1;
        this.sound.play("duRumble");
        this.makeWarn(e);
        return true;
      case "duTsunami":
        this.dropWarn(e.who);
        this.makeWave(e, false);
        fx.shake(0.45);
        return true;
      case "duTsunamiCancel":
        this.dropWarn(e.who);
        return true;
      case "duCloneForm": {
        if (v) v.abN = (v.abN ?? 0) + 1;
        const m = this.blob(sandMat({ flow: [0.3, -1.2], streak: [6, 3], lump: 0.3, lumpF: 3.5 }));
        m.position.set(e.x, 0, e.z);
        m.scale.set(0.2, 0.1, 0.2);
        this.forms.set(e.who, m);
        this.puff(e.x, 0.05, e.z, 6, 0.5, 0.9, 0.4);
        this.sound.play("duHiss", 0.8);
        return true;
      }
      case "cloneBurst": {
        if (e.kind !== "sand") return false;
        const m = this.forms.get(e.who);
        if (m) this.disposeMesh(m);
        this.forms.delete(e.who);
        const y = e.y ?? 1.1;
        const hx = e.x - Math.sin(e.dir ?? 0) * 0.25, hz = e.z - Math.cos(e.dir ?? 0) * 0.25;
        this.burst(hx, y, hz, 36, 3, 1.4, 0.07);
        this.puff(hx, y, hz, 4, 0.2, 0.8, 0.3);
        for (let i = 0; i < 6; i++) this.later.push({ t: this.t + 0.06 + i * 0.05, fn: () => this.fall(e.x, 1.7 - i * 0.28, e.z, 0.3, 18, 0.07) });
        this.later.push({ t: this.t + 0.25, fn: () => this.puff(e.x, 0.2, e.z, 6, 0.5, 1.0, 0.3) });
        this.later.push({ t: this.t + 0.3, fn: () => this.pile(e.x, e.z, 0.75, 9) });
        this.sound.play("sand", 1);
        return true;
      }
    }
    return false;
  }

  // ----------------------------------------------------------------------------- defesa sempre presente
  /** fitas de areia circulando em volta dele, na altura do corpo, e um anel rente ao chão */
  updateOrbit(w, e, dt) {
    let o = this.orbit.get(e.id);
    if (!o) {
      o = { streams: [0, 1, 2, 3].map((i) => new SandStream(this.scene, { S: 26, R: 7, flow: [0, -1.8], streak: [5, 2.2], shadow: i < 3 })), k: 0, drop: -9 };
      o.streams.forEach((s) => s.mat.color.setRGB(0.82, 0.66, 0.5)); // fitas finas pegam muita luz: um tom mais fechado
      this.orbit.set(e.id, o);
    }
    const g = e.du?.guard;
    const want = !e.alive || !g || g.broken > 0 ? 0 : 0.35 + 0.65 * clamp(g.v / N.guard.max, 0, 1);
    o.k += (want - o.k) * (1 - Math.exp(-(want < o.k ? 10 : 2.5) * dt));
    const k = o.k;
    const sc = e.F.scale ?? 1;
    o.streams.forEach((s, i) => {
      if (k < 0.04) {
        s.visible = false;
        return;
      }
      s.visible = true;
      s.dissolve = clamp(1 - k * 1.3, 0, 0.9);
      const ground = i === 3;
      const spd = ground ? 1.3 : [2.1, -1.6, 2.6][i];
      const R = ground ? 0.95 : [0.78, 0.92, 0.7][i];
      const h0 = ground ? 0.06 : [0.55, 1.05, 1.5][i] * sc;
      const span = ground ? 4.6 : 3.4;
      const a0 = this.t * spd + i * 2.1;
      const pts = [];
      for (let j = 0; j < 7; j++) {
        const a = a0 + (j / 6 - 0.5) * span * Math.sign(spd);
        const hh = ground ? h0 : h0 * (0.5 + 0.5 * k) + 0.22 * Math.sin(a * 2 + this.t * 1.3 + i);
        pts.push([e.x + Math.sin(a) * R * (0.85 + 0.15 * k), hh, e.z + Math.cos(a) * R * (0.85 + 0.15 * k)]);
      }
      const thick = ground ? 0.2 : 0.09;
      const tt = this.t;
      s.update(pts, (u) => thick * (0.35 + Math.sin(Math.PI * u)) * (0.4 + 0.6 * k) * (0.7 + 0.3 * Math.sin(u * 17 - tt * 6 + i * 2) + 0.15 * Math.sin(u * 41 + tt * 9)), { flat: ground ? 0.25 : 0.55, tail: 0.3, head: 0.3, len: 3 });
      if (!ground && Math.random() < 0.7 * k) {
        const p = pts[Math.floor(Math.random() * pts.length)];
        const c = rgbSand();
        this.grains.emit(p[0], p[1], p[2], 0, -0.3, 0, 0.6, 0.04, c[0], c[1], c[2], 0.5, 1);
      }
    });
    if (k > 0.2 && Math.random() < 0.06) this.puff(e.x + (Math.random() - 0.5), 0.05, e.z + (Math.random() - 0.5), 1, 0.3, 0.7, 0.2);
  }

  /** a areia sobe do chão onde o golpe ia acertar: uma língua que se abre num remendo curvo */
  addGuard(e) {
    if (this.guards.length >= 4) this.dropGuard(this.guards.shift());
    const geo = gridGeo(10, 9, (u, v) => Math.max(sstep(0.62, 1, v), sstep(0.55, 1, Math.abs(2 * u - 1))), 1, 2);
    const mat = sandMat({ flow: [0, -2.2], streak: [8, 2], lump: 0.12, lumpF: 3 });
    const mesh = new T.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const boss = { x: e.x - Math.sin(e.ang) * 0.85, z: e.z - Math.cos(e.ang) * 0.85 };
    this.guards.push({ mesh, geo, mat, t0: this.t, ang: e.ang, y: clamp(e.y ?? 1.1, 0.4, 1.8), bx: boss.x, bz: boss.z, owner: e.who });
    this.burst(e.x, e.y ?? 1.1, e.z, 18, 2.2, 1.2, 0.055);
    this.puff(e.x, (e.y ?? 1.1) - 0.1, e.z, 3, 0.2, 0.75, 0.3);
  }
  dropGuard(g) {
    this.scene.remove(g.mesh);
    g.geo.dispose();
    g.mat.dispose();
  }
  updateGuards() {
    const nu = 10, nv = 9;
    for (let n = this.guards.length - 1; n >= 0; n--) {
      const g = this.guards[n];
      const age = this.t - g.t0;
      if (age > 0.85) {
        this.dropGuard(g);
        this.guards.splice(n, 1);
        continue;
      }
      const grow = sstep(0, 0.09, age);
      g.mat.userData.u.uDissolve.value = sstep(0.4, 0.85, age);
      const pos = g.geo.attributes.position;
      const top = g.y + 0.55;
      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        // de uma coluna estreita no chão para um leque largo na altura do golpe
        const h = v * top * grow * (1 + 0.15 * v * nz(v * 4, g.ang * 3, this.t * 2));
        const wide = 0.12 + 0.6 * sstep(0.1, 0.75, v);
        const r = 0.75 + 0.18 * v - 0.2 * v * v + 0.05 * nz(v * 3, 0, this.t);
        for (let i = 0; i <= nu; i++) {
          const u = i / nu - 0.5;
          const a = g.ang + u * wide * 2 * (0.4 + 0.6 * grow);
          const rr = r + 0.08 * v * nz(u * 9, v * 4, this.t * 2.5);
          pos.setXYZ(j * (nu + 1) + i, g.bx + Math.sin(a) * rr, h * (1 + 0.18 * v * Math.sin(u * 23 + this.t * 5)) + 0.04 * nz(u * 7, v * 5, this.t * 2), g.bz + Math.cos(a) * rr);
        }
      }
      pos.needsUpdate = true;
      g.geo.computeVertexNormals();
    }
  }

  // ----------------------------------------------------------------------------- escudo
  makeWall(e) {
    const geo = gridGeo(28, 14, (u, v) => Math.max(sstep(0.7, 1, v), sstep(0.8, 1, Math.abs(2 * u - 1))), 3, 2);
    const mesh = new T.Mesh(geo, sandMat({ flow: [0, -1.4], streak: [6, 2.2], lump: 0.17, lumpF: 2.2 }));
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const old = this.walls.get(e.who);
    if (old) this.disposeMesh(old.mesh);
    this.walls.set(e.who, { mesh, geo, yaw: e.yaw, x: e.x, z: e.z, dents: [] });
  }
  /** parede curva: cresce de baixo, o alto se inclina para dentro; desaba do topo */
  updateWall(W, s) {
    const S = N.shield;
    const pos = W.geo.attributes.position;
    const nu = 28, nv = 14;
    const arc = S.arc * D2R;
    let top, reach = 1;
    if (s.phase === "form") {
      const u = clamp(s.t / S.form, 0, 1);
      reach = smooth(clamp(u * 1.6, 0, 1));
      top = smooth(clamp((u - 0.15) / 0.85, 0, 1));
    } else if (s.phase === "hold") top = 1;
    else top = clamp(s.k, 0, 1);
    W.mesh.material.userData.u.uDissolve.value = s.phase === "fall" ? (1 - top) * 0.5 : 0;
    const H = S.height * Math.max(0.04, top);
    for (let j = 0; j <= nv; j++) {
      const vv = j / nv;
      for (let i = 0; i <= nu; i++) {
        const uu = i / nu - 0.5;
        const ang = W.yaw + uu * arc * reach;
        const edge = 1 - Math.pow(Math.abs(uu) * 2, 3);
        const crest = 1 + vv * (0.16 * nz(uu * 6, 0.5, this.t * 0.8) + 0.08 * Math.sin(uu * 31 + this.t * 3));
        const h = vv * H * (0.55 + 0.45 * edge) * crest;
        let r = S.dist + 0.35 * (1 - vv) - 0.45 * vv * vv * top + 0.13 * nz(uu * 5, vv * 3, this.t * 0.7) + 0.06 * nz(uu * 13, vv * 7, this.t * 1.6);
        for (const d of W.dents) {
          const age = this.t - d.t;
          if (age > 0.5) continue;
          let da = ang - d.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          r += 0.22 * Math.exp(-(da * da) / 0.05 - ((h - d.y) ** 2) / 0.25) * (1 - age / 0.5);
        }
        pos.setXYZ(j * (nu + 1) + i, W.x + Math.sin(ang) * r, h + 0.05 * nz(uu * 9, vv * 6, this.t), W.z + Math.cos(ang) * r);
      }
    }
    W.dents = W.dents.filter((d) => this.t - d.t < 0.5);
    pos.needsUpdate = true;
    W.geo.computeVertexNormals();
    const rate = s.phase === "form" ? 6 : s.phase === "hold" ? 1 : 8;
    for (let i = 0; i < rate; i++) {
      const ang = W.yaw + (Math.random() - 0.5) * arc * reach;
      const x = W.x + Math.sin(ang) * S.dist, z = W.z + Math.cos(ang) * S.dist;
      const c = rgbSand();
      if (s.phase === "form") this.grains.emit(x, 0.05, z, 0, 2 + Math.random() * 3, 0, 0.35, 0.045, c[0], c[1], c[2], 1, 0.4);
      else this.grains.emit(x, H * (0.7 + Math.random() * 0.3), z, (Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4, 0.8, 0.045, c[0], c[1], c[2], 0.4, 1);
    }
    if (s.phase === "form" && Math.random() < 0.5) {
      const a = W.yaw + (Math.random() - 0.5) * arc * reach;
      this.puff(W.x + Math.sin(a) * S.dist, 0.1, W.z + Math.cos(a) * S.dist, 1, 0.2, 0.9, 0.6);
    }
    if (s.phase === "fall" && Math.random() < 0.4) this.puff(W.x + Math.sin(W.yaw) * S.dist, 0.1, W.z + Math.cos(W.yaw) * S.dist, 1, 0.8, 1.0, 0.2);
  }

  // ----------------------------------------------------------------------------- rajada
  makeOrbs(owner) {
    const old = this.orbs.get(owner);
    if (old) this.dropOrbSet(old, false);
    const meshes = [];
    for (let i = 0; i < 6; i++) {
      const m = this.blob(sandMat({ flow: [0.6, -1.4], streak: [7, 5], lump: 0.55, lumpF: 9 }));
      m.material.color.setRGB(0.8, 0.64, 0.48);
      m.visible = false;
      meshes.push(m);
    }
    // dois fluxos subindo pelas laterais do corpo até os ombros
    const rise = [0, 1].map(() => new SandStream(this.scene, { S: 18, R: 6, flow: [0, -2.5] }));
    this.orbs.set(owner, { meshes, rise });
  }
  dropOrbSet(o, crumble) {
    for (const m of o.meshes) {
      if (crumble && m.visible) this.fall(m.position.x, m.position.y, m.position.z, 0.25, 14, 0.06);
      this.disposeMesh(m);
    }
    o.rise.forEach((s) => s.dispose());
  }
  updateOrbs(e, o) {
    const B = N.blast;
    const fired = new Set();
    for (let k = 0; k < (e.blast?.fired ?? 3); k++) fired.add(k).add(5 - k);
    const c = Math.cos(e.yaw), sn = Math.sin(e.yaw);
    const sc = e.F.scale ?? 1;
    const W = (lx, ly, lz) => [e.x + lx * c + lz * sn, ly, e.z - lx * sn + lz * c];
    const u0 = smooth(clamp(e.st / (B.wind * 0.7), 0, 1));
    // fluxos laterais: do chão ao lado dos pés, sobem colados ao corpo até o ombro
    o.rise.forEach((s, k) => {
      const sd = k ? -1 : 1;
      const on = e.state === "blast" && u0 < 1;
      s.visible = on;
      if (!on) return;
      const pts = [W(sd * 0.45, 0.05, 0.25), W(sd * 0.42, 0.6 * sc, 0.05), W(sd * 0.36, 1.2 * sc, -0.1), W(sd * 0.55, 1.65 * sc, -0.35)];
      s.update(pts, (u) => 0.11 * (1 - 0.5 * u) * (u < u0 + 0.05 ? 1 : 0.01), { tail: 0.05, head: 0.3, len: 2 });
    });
    for (let i = 0; i < 6; i++) {
      const m = o.meshes[i];
      if (fired.has(i) || e.state !== "blast") {
        m.visible = false;
        continue;
      }
      const s = blastSlot(i);
      const u = smooth(clamp((e.st - i * 0.05) / (B.wind * 0.7), 0, 1));
      const p = W(s.lx * (0.35 + 0.65 * u), s.ly * sc * u + 0.05, s.lz * u + 0.15 * (1 - u));
      const bob = u >= 1 ? 0.03 * Math.sin(this.t * 6 + i) : 0;
      m.position.set(p[0], p[1] + bob, p[2]);
      m.scale.setScalar(B.radius * (0.3 + 0.7 * u));
      m.rotation.set(this.t * 2 + i, this.t * 1.3, 0);
      m.visible = true;
      if (u < 1 && Math.random() < 0.5) {
        const cc = rgbSand();
        this.grains.emit(m.position.x, m.position.y - 0.1, m.position.z, (Math.random() - 0.5) * 0.4, -0.5, (Math.random() - 0.5) * 0.4, 0.5, 0.04, cc[0], cc[1], cc[2], 0.5, 1);
      }
    }
  }
  dropShot(s) {
    this.disposeMesh(s.mesh);
    s.trail.dispose();
  }
  syncShots(w) {
    const live = new Set();
    for (const s of w.sand.shots) {
      live.add(s.id);
      let o = this.shots.get(s.id);
      if (!o) {
        const mesh = this.blob(sandMat({ flow: [0.8, -2], streak: [7, 5], lump: 0.6, lumpF: 9 }));
        mesh.material.color.setRGB(0.8, 0.64, 0.48);
        mesh.scale.setScalar(N.blast.radius);
        o = { mesh, trail: new SandStream(this.scene, { S: 12, R: 6, flow: [0, -3] }), hist: [] };
        this.shots.set(s.id, o);
      }
      o.mesh.position.set(s.x, s.y, s.z);
      o.mesh.rotation.x += 0.3;
      o.mesh.rotation.y += 0.2;
      o.hist.unshift([s.x, s.y, s.z]);
      if (o.hist.length > 7) o.hist.length = 7;
      if (o.hist.length >= 3) {
        // rastro curto que afina e esfarela atrás da esfera
        const pts = o.hist.slice().reverse();
        o.trail.update(pts, (u) => N.blast.radius * 0.75 * u, { tail: 0.6, head: 0, len: 2 });
      }
      if (Math.random() < 0.6) {
        const c = rgbSand();
        this.grains.emit(s.x + (Math.random() - 0.5) * 0.2, s.y + (Math.random() - 0.5) * 0.2, s.z + (Math.random() - 0.5) * 0.2, s.vx * 0.05, 0, s.vz * 0.05, 0.3, 0.04, c[0], c[1], c[2], 3, 0.6);
      }
    }
    for (const [id, o] of this.shots)
      if (!live.has(id)) {
        this.dropShot(o);
        this.shots.delete(id);
      }
  }

  // ----------------------------------------------------------------------------- caixão
  makeHands() {
    this.dropHands();
    const mk = () => ({
      arm: new SandStream(this.scene, { S: 30, R: 8, flow: [0, -3], streak: [3, 1.2], lump: 0.08, lumpF: 3.5 }),
      palm: this.blob(sandMat({ flow: [0.2, -1], streak: [6, 3], lump: 0.35, lumpF: 6 })),
      fingers: [0, 1, 2, 3, 4].map(() => new SandStream(this.scene, { S: 8, R: 6, flow: [0, -2] })),
    });
    this.hands = { list: [mk(), mk()], last: null };
  }
  dropHands() {
    if (!this.hands) return;
    for (const h of this.hands.list) {
      h.arm.dispose();
      this.disposeMesh(h.palm);
      h.fingers.forEach((f) => f.dispose());
    }
    this.hands = null;
  }
  crumbleHands(miss) {
    const H = this.hands;
    if (H?.last) {
      for (const p of H.last) {
        this.burst(p.x, 0.5, p.z, miss ? 30 : 14, 2, 1.2, 0.06);
        this.puff(p.x, 0.15, p.z, miss ? 6 : 3, 0.5, 1.0, 0.4);
        for (let i = 0; i < 6; i++) {
          const u = i / 6;
          this.fall(p.sx + (p.x - p.sx) * u, 0.2, p.sz + (p.z - p.sz) * u, 0.25, 5, 0.05);
        }
        if (miss) this.pile(p.x, p.z, 0.45, 5);
      }
    }
    this.dropHands();
  }
  updateHands(w) {
    const S = w.sand.hands, H = this.hands;
    if (!S || !H) return;
    const capK = w.capture ? w.capture.k : 0;
    H.last = S.hands;
    S.hands.forEach((hd, k) => {
      const h = H.list[k];
      const fade = 1 - capK;
      // braço: fluxo rente ao chão do chefe até a mão, engrossando perto dela
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const f = (i / 8) * hd.u, a = 1 - f;
        pts.push([a * a * hd.sx + 2 * a * f * hd.mx + f * f * hd.x, 0.12 + 0.25 * (i / 8) * S.closed, a * a * hd.sz + 2 * a * f * hd.mz + f * f * hd.z]);
      }
      h.arm.visible = fade > 0.02;
      h.arm.dissolve = capK;
      h.arm.update(pts, (u) => (0.14 + 0.18 * u) * (0.8 + 0.2 * Math.sin(u * 20 - this.t * 12)), { flat: 0.55, tail: 0.08, head: 0, len: 4 });
      // mão: palma virada para o alvo, dedos (fitas) que se curvam por cima e fecham
      const close = S.closed;
      const toT = Math.atan2(S.tx - hd.x, S.tz - hd.z);
      const side = k === 0 ? 1 : -1;
      const sc = 1.15 + 0.4 * close;
      const hy = 0.3 + 0.75 * close;
      h.palm.position.set(hd.x, hy, hd.z);
      h.palm.rotation.set(0, toT, side * close * 1.1);
      h.palm.scale.set(0.3 * sc, 0.12 * sc, 0.34 * sc);
      h.palm.visible = fade > 0.02;
      h.palm.material.userData.u.uDissolve.value = capK;
      const fx = Math.sin(toT), fz = Math.cos(toT), lx = Math.cos(toT), lz = -Math.sin(toT);
      h.fingers.forEach((fs, f) => {
        const thumb = f === 4;
        const spread = thumb ? side * 0.9 : (f - 1.5) * 0.22;
        const L = (thumb ? 0.32 : 0.46) * sc;
        const fp = [];
        let px = hd.x + fx * 0.25 * sc + lx * (thumb ? side * 0.22 : (f - 1.5) * 0.1) * sc, pz = hd.z + fz * 0.25 * sc + lz * (thumb ? side * 0.22 : (f - 1.5) * 0.1) * sc, py = hy;
        let pitch = 0.1;
        const dirx = fx * Math.cos(spread) + lx * Math.sin(spread), dirz = fz * Math.cos(spread) + lz * Math.sin(spread);
        fp.push([px, py, pz]);
        for (let s = 0; s < 3; s++) {
          pitch += close * (thumb ? 0.5 : 0.75) + 0.1 * Math.sin(this.t * 6 + f);
          const seg = L / 3;
          px += dirx * Math.cos(pitch) * seg;
          pz += dirz * Math.cos(pitch) * seg;
          py += Math.sin(pitch) * seg;
          fp.push([px, py, pz]);
        }
        fs.visible = fade > 0.02;
        fs.dissolve = capK;
        fs.update(fp, (u) => (0.075 - 0.035 * u) * sc, { tail: 0, head: 0.35, len: 1 });
      });
      if (hd.u < 1 && Math.random() < 0.7) {
        const c = rgbSand();
        this.grains.emit(hd.x, 0.1, hd.z, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 0.35, 0.05, c[0], c[1], c[2], 1, 1);
      }
      if (Math.random() < 0.2) this.puff(hd.x, 0.05, hd.z, 1, 0.3, 0.7, 0.15);
    });
  }

  // ----------------------------------------------------------------------------- casulo
  makeCocoon(x, z) {
    this.dropCocoon();
    const mesh = new T.Mesh(this.cocoonGeo(0.05, 0), sandMat({ flow: [0.35, -1.0], streak: [9, 3], lump: 0.15, lumpF: 2.6 }));
    mesh.castShadow = true;
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    this.cocoon = { mesh, x, z, crushT: -1, release: -1, k: -1, sq: -1 };
  }
  cocoonGeo(k, sq) {
    const pts = [];
    const Hc = 2.15;
    const top = Math.max(0.06, k * Hc);
    for (let i = 0; i <= 16; i++) {
      const y = (i / 16) * top;
      const v = y / Hc;
      let r = (0.6 + 0.12 * Math.sin(v * Math.PI)) * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.45) / 0.58, 2))) + 0.05;
      if (k >= 1 && v > 0.96) r *= 0.3;
      r *= 1 - sq * (0.5 + 0.5 * Math.sin(v * Math.PI));
      pts.push(new T.Vector2(Math.max(0.03, r), y));
    }
    if (k >= 1) pts.push(new T.Vector2(0.001, Hc));
    const g = new T.LatheGeometry(pts, 26);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(x, z);
      const d = 1 + 0.07 * Math.sin(a * 3 + y * 7) + 0.05 * Math.sin(a * 2 - y * 9 + 1) + 0.04 * Math.sin(a * 7 - y * 13) + 0.05 * Math.max(0, Math.sin(a - y * 4.5)) ** 4;
      p.setXYZ(i, x * d, y, z * d);
    }
    g.computeVertexNormals();
    // a borda de cima, enquanto a areia ainda sobe, esfarela
    return prep(g, (u, v) => (k < 1 ? sstep(0.8, 1, v) : 0));
  }
  dropCocoon() {
    if (!this.cocoon) return;
    this.disposeMesh(this.cocoon.mesh);
    this.cocoon = null;
  }
  updateCocoon(w) {
    const c = this.cocoon;
    if (!c) return;
    const cap = w.capture;
    if (c.release >= 0 || !cap) {
      // racha e desmorona: desmancha em ~0,4 s
      if (c.release < 0) c.release = this.t;
      const u = (this.t - c.release) / 0.4;
      c.mesh.material.userData.u.uDissolve.value = clamp(u, 0, 1);
      if (u >= 1) this.dropCocoon();
      return;
    }
    const k = cap.phase === "wrap" ? cap.k : 1;
    const sq = c.crushT >= 0 ? 0.16 * Math.exp(-(this.t - c.crushT) * 2) * (1 + 0.3 * Math.sin((this.t - c.crushT) * 60)) + 0.08 : 0;
    const keyK = Math.round(k * 40) / 40, keyS = Math.round(sq * 100) / 100;
    if (keyK !== c.k || keyS !== c.sq) {
      c.k = keyK;
      c.sq = keyS;
      c.mesh.geometry.dispose();
      c.mesh.geometry = this.cocoonGeo(keyK, keyS);
    }
    if (cap.phase === "wrap" && Math.random() < 0.9) this.swirl(c.x, c.z, 0.7, 0.1 + k * 1.9);
    if (cap.phase === "pause" && Math.random() < 0.3) this.fall(c.x, 2, c.z, 0.3, 2, 0.04);
  }

  // ----------------------------------------------------------------------------- ondas
  makeWarn(e) {
    this.dropWarn(e.who);
    const g = new T.PlaneGeometry(e.width ?? N.tsunami.width, N.tsunami.len);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.03, N.tsunami.len / 2 + 1.4);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xd8b070, transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(e.x, 0, e.z);
    m.rotation.y = e.yaw;
    this.scene.add(m);
    this.warns.set(e.who, m);
  }
  dropWarn(who) {
    const m = this.warns.get(who);
    if (m) this.scene.remove(m);
    this.warns.delete(who);
  }
  makeWave(e, small) {
    const nu = small ? 14 : 30, nv = 14;
    const geo = gridGeo(nu, nv, (u, v) => Math.max(sstep(0.78, 1, v), sstep(0.82, 1, Math.abs(2 * u - 1))), small ? 2 : 5, 2);
    const mesh = new T.Mesh(geo, sandMat({ flow: [0, -2.4], streak: [7, 2.2], lump: small ? 0.13 : 0.24, lumpF: small ? 2.6 : 1.5 }));
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const W = { mesh, geo, nu, nv, small, trail: small ? new SandStream(this.scene, { S: 20, R: 6, flow: [0, -3], shadow: false }) : null, hist: [] };
    this.waves.set(e.id, W);
    return W;
  }
  dropWave(W) {
    this.disposeMesh(W.mesh);
    W.trail?.dispose();
  }
  /** perfil: base atrás → sobe → crista que se enrola para a frente; avança desabando e espalha */
  updateWave(s, W) {
    const pos = W.geo.attributes.position;
    const nu = W.nu, nv = W.nv;
    const grow = smooth(clamp(s.t / (W.small ? 0.18 : 0.35), 0, 1));
    const life = s.travel / s.len;
    const fall = smooth(clamp((life - 0.65) / 0.35, 0, 1));
    const Hh = s.height * grow * (1 - 0.75 * fall);
    const curl = 0.75 * grow * (1 - fall);
    const depth = (s.depth ?? N.tsunami.depth) * (1 + fall);
    const width = s.width * (1 + 0.15 * fall);
    W.mesh.material.userData.u.uDissolve.value = fall * 0.55;
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const th = v * Math.PI * (1 + 0.4 * curl);
      const along = -depth * (1 - v) + curl * 0.6 * Math.sin(th) * v * (W.small ? 0.7 : 1);
      let up = Hh * Math.sin(Math.min(Math.PI / 2, th * 0.85));
      if (th > Math.PI / 2) up = Hh * (1 - 0.6 * curl * ((th - Math.PI / 2) / Math.PI));
      for (let i = 0; i <= nu; i++) {
        const uu = i / nu - 0.5;
        const lat = uu * width;
        const edge = 1 - Math.pow(Math.abs(uu) * 2, W.small ? 2 : 4);
        const n1 = nz(uu * 6, v * 3, this.t * 1.5);
        const crest = 0.82 + 0.22 * nz(uu * (W.small ? 3 : 5.5), 1.3, this.t * 0.9) + 0.06 * Math.sin(uu * 37 + this.t * 4);
        const y = Math.max(0, up * (0.35 + 0.65 * edge) * (1 + (crest - 1) * v) + 0.1 * n1 * v);
        const a2 = along + (0.12 + 0.22 * v) * n1 - (W.small ? 0.4 * (1 - edge) : 0);
        pos.setXYZ(j * (nu + 1) + i, s.x + lat * c + a2 * sn, y, s.z - lat * sn + a2 * c);
      }
    }
    pos.needsUpdate = true;
    W.geo.computeVertexNormals();
    // rastro: a areia que veio arrastada pelo chão atrás da onda normal
    if (W.trail) {
      W.hist.unshift([s.x - sn * depth * 0.8, 0.06, s.z - c * depth * 0.8]);
      if (W.hist.length > 14) W.hist.length = 14;
      if (W.hist.length >= 3)
        W.trail.update(W.hist.slice().reverse().map((p, i, a) => [p[0], p[1], p[2]]), (u) => width * 0.32 * (0.3 + 0.7 * u), { flat: 0.2, tail: 0.6, head: 0.05, len: 3 });
    }
    const n = W.small ? 4 : 9;
    for (let i = 0; i < n; i++) {
      const lat = (Math.random() - 0.5) * width;
      const x = s.x + lat * c + 0.3 * sn, z = s.z - lat * sn + 0.3 * c;
      const cc = rgbSand();
      this.grains.emit(x, Hh * (0.7 + 0.3 * Math.random()), z, sn * s.speed * 0.9, 0.5 + Math.random(), c * 0 + Math.cos(s.yaw) * s.speed * 0.9, 0.45, 0.055, cc[0], cc[1], cc[2], 1.5, 1);
    }
    if (Math.random() < (W.small ? 0.5 : 0.9)) {
      const lat = (Math.random() - 0.5) * width;
      this.puff(s.x + lat * c + 0.2 * sn, 0.1, s.z - lat * sn + 0.2 * c, 1, 0.3, W.small ? 0.8 : 1.3, 0.6);
    }
  }

  // ----------------------------------------------------------------------------- quadro
  frame(w, dt, views, camera) {
    this.t += dt;
    TIME.value = this.t;
    if (!w) return;
    for (let i = this.later.length - 1; i >= 0; i--)
      if (this.later[i].t <= this.t) {
        this.later[i].fn();
        this.later.splice(i, 1);
      }
    // estado sem o evento de início visto (habilidade forçada fora do passo): cria agora
    for (const e of w.actors) {
      if (e.type !== "dunas") continue;
      if (e.alive) {
        if (e.shield && !this.walls.has(e.id)) this.makeWall({ who: e.id, x: e.x, z: e.z, yaw: e.shield.yaw });
        if (e.state === "blast" && e.blast && !this.orbs.has(e.id)) this.makeOrbs(e.id);
        if (e.state === "tsunami" && e.tsunami && !this.warns.has(e.id)) this.makeWarn({ who: e.id, x: e.x, z: e.z, yaw: e.yaw, width: N.tsunami.width });
      }
      this.updateOrbit(w, e, dt);
    }
    for (const [id, o] of this.orbit)
      if (!w.actors.some((a) => a.id === id)) {
        o.streams.forEach((s) => s.dispose());
        this.orbit.delete(id);
      }
    this.updateGuards();
    for (const [id, W] of this.walls) {
      const e = w.actors.find((a) => a.id === id);
      if (!e?.shield) {
        this.disposeMesh(W.mesh);
        this.walls.delete(id);
        continue;
      }
      this.updateWall(W, e.shield);
    }
    for (const [id, o] of this.orbs) {
      const e = w.actors.find((a) => a.id === id);
      if (!e || !e.alive || (e.state !== "blast" && e.st > 0.1)) {
        this.dropOrbSet(o, !!e && e.alive && e.state !== "recover");
        this.orbs.delete(id);
        continue;
      }
      this.updateOrbs(e, o);
    }
    this.syncShots(w);
    if (!w.sand.hands && this.hands) this.dropHands();
    this.updateHands(w);
    this.updateCocoon(w);
    for (const [id, m] of this.warns) {
      const e = w.actors.find((a) => a.id === id);
      if (!e || e.state !== "tsunami") {
        this.dropWarn(id);
        continue;
      }
      const k = clamp(e.st / N.tsunami.wind, 0, 1);
      m.rotation.y = e.yaw;
      m.position.set(e.x, 0, e.z);
      m.material.opacity = 0.05 + 0.1 * k + 0.03 * Math.sin(this.t * 14);
      // o chão vibra e a areia converge para a faixa
      const c = Math.cos(e.yaw), sn = Math.sin(e.yaw);
      for (let i = 0; i < 5; i++) {
        const lat = (Math.random() - 0.5) * N.tsunami.width, al = 1.4 + Math.random() * 3;
        const cc = rgbSand();
        this.grains.emit(e.x + lat * c + al * sn, 0.05, e.z - lat * sn + al * c, -lat * c * 0.3, 1 + Math.random() * 1.5 * k, lat * sn * 0.3, 0.3, 0.045, cc[0], cc[1], cc[2], 1, 1);
      }
      if (Math.random() < 0.25 * k) this.puff(e.x + (Math.random() - 0.5) * N.tsunami.width * c + 2 * sn, 0.05, e.z - (Math.random() - 0.5) * N.tsunami.width * sn + 2 * c, 1, 0.3, 0.9, 0.4);
      if (Math.random() < 0.15) this.fx.shake(0.05 + 0.1 * k);
    }
    const live = new Set();
    for (const s of w.sand.waves) {
      live.add(s.id);
      const W = this.waves.get(s.id) ?? this.makeWave(s, s.kind === "surge");
      this.updateWave(s, W);
    }
    for (const [id, W] of this.waves)
      if (!live.has(id)) {
        this.dropWave(W);
        this.waves.delete(id);
      }
    for (const [id, m] of this.forms) {
      const e = w.actors.find((a) => a.id === id);
      const v = views.get(id);
      if (!e || !e.alive) {
        this.disposeMesh(m);
        this.forms.delete(id);
        continue;
      }
      const k = e.state === "form" ? clamp(e.st / N.clone.form, 0, 1) : 1;
      if (v) {
        if (v.baseScale === undefined) v.baseScale = v.a.root.scale.x;
        v.a.root.scale.y = v.baseScale * (0.15 + 0.85 * smooth(clamp((k - 0.25) / 0.75, 0, 1)));
      }
      const mk = k < 0.5 ? k * 2 : 1 - (k - 0.5) * 2;
      m.scale.set(0.3 + 0.45 * mk, 0.2 + 0.9 * mk, 0.3 + 0.45 * mk);
      m.position.set(e.x, 0, e.z);
      m.material.userData.u.uDissolve.value = sstep(0.6, 1, k);
      if (Math.random() < 0.9) this.swirl(e.x, e.z, 0.45, 0.1 + k * 1.6);
      if (k >= 1) {
        this.disposeMesh(m);
        this.forms.delete(id);
      }
    }
    for (const e of w.actors) {
      if (e.type !== "dunas" && e.type !== "dunasClone") continue;
      if (!e.alive) continue;
      const v = views.get(e.id);
      if (v && v.baseScale === undefined) v.baseScale = v.a.root.scale.x;
      if (v && e.type === "dunasClone" && e.state !== "form") v.a.root.scale.y = v.baseScale;
      if (e.type === "dunasClone" && Math.random() < 0.3) this.fall(e.x, 0.3 + Math.random() * 1.4, e.z, 0.25, 1, 0.04);
      if (e.type === "dunas" && (e.state === "glide" || e.state === "conjure") && e.speed > 1) {
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const c = rgbSand();
          this.grains.emit(e.x + Math.cos(a) * 0.4, 0.05, e.z + Math.sin(a) * 0.4, -e.vx * 0.3 + Math.cos(a), 0.6 + Math.random(), -e.vz * 0.3 + Math.sin(a), 0.35, 0.045, c[0], c[1], c[2], 1.5, 1);
        }
        if (Math.random() < 0.35) this.puff(e.x, 0.05, e.z, 1, 0.3, 0.8, 0.2);
      }
    }
    for (let i = this.piles.length - 1; i >= 0; i--) {
      const p = this.piles[i];
      p.t += dt;
      p.mesh.material.userData.u.uDissolve.value = sstep(p.life - 1.5, p.life, p.t);
      if (p.t >= p.life) {
        this.disposeMesh(p.mesh);
        this.piles.splice(i, 1);
      }
    }
    this.grains.update(dt);
    this.puffs.update(dt);
    void camera;
  }

  /** avisos 2D: o punho prestes a fechar (casulo) */
  overlay(c, w, views, S) {
    if (!w) return;
    const cap = w.capture;
    if (cap && cap.phase === "pause") {
      const q = this.project(cap.x, 2.4, cap.z);
      if (q) {
        const k = clamp(cap.t / N.coffin.pause, 0, 1);
        c.save();
        c.strokeStyle = `rgba(255,220,150,${0.4 + 0.5 * k})`;
        c.lineWidth = 3 * S;
        c.beginPath();
        c.arc(q.x, q.y, (40 - 26 * k) * S, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    }
    void views;
  }
}
