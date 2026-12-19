import * as T from "three";
import { DUNAS } from "./config.js";
import { blastSlot } from "./brain.js";
import { Particles } from "../fx.js";

/**
 * Guardião das Dunas — o visual da areia. A areia faz quase toda a ação: volumes 3D animados
 * (parede curva, esferas, braços e mãos, casulo, onda com crista) e partículas para os grãos e a
 * poeira. Tudo é lido do estado da simulação (src/lamina/dunas/brain.js): o que se vê é o que acerta.
 */
const N = DUNAS;
const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (u) => u * u * (3 - 2 * u);
const SAND = new T.Color(0xcdbb96);
const SAND_DARK = new T.Color(0x9a8664);
/** ruído barato e contínuo (forma da areia ondulando) */
const nz = (x, y, t) => Math.sin(x * 3.1 + t * 2.3) * 0.5 + Math.sin(y * 4.7 - t * 1.7 + x) * 0.3 + Math.sin((x + y) * 7.3 + t * 3.1) * 0.2;
const rgbSand = (k = Math.random()) => [0.72 + 0.16 * k, 0.64 + 0.14 * k, 0.5 + 0.12 * k];

function sandMat(opacity = 1) {
  return new T.MeshStandardMaterial({ color: SAND, roughness: 1, metalness: 0, flatShading: true, side: T.DoubleSide, vertexColors: true, transparent: opacity < 1, opacity });
}
/** cores de vértice com manchas (grãos claros e escuros) */
function speckle(geo, seed = 1) {
  const n = geo.attributes.position.count;
  const c = new Float32Array(n * 3);
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const col = new T.Color();
  for (let i = 0; i < n; i++) {
    col.copy(SAND).lerp(SAND_DARK, r() * 0.55);
    c.set([col.r, col.g, col.b], i * 3);
  }
  geo.setAttribute("color", new T.BufferAttribute(c, 3));
}
function grid(nu, nv) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(new Float32Array((nu + 1) * (nv + 1) * 3), 3).setUsage(T.DynamicDrawUsage));
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  g.setIndex(idx);
  speckle(g, nu * 31 + nv);
  return g;
}
function lumpy(r, detail = 1, seed = 1) {
  const g = new T.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.18 * Math.sin(x * 17 + seed) * Math.sin(y * 13 + seed * 2) * Math.sin(z * 11);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  speckle(g, seed);
  return g;
}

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
      // preparação → 0,45; disparos (0,5 · 0,62 · 0,74) → recuperação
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

export class DunasView {
  constructor({ scene, fx, sound, callout, project }) {
    Object.assign(this, { scene, fx, sound, callout, project });
    this.t = 0;
    // grãos (pontos nítidos, com gravidade) e poeira (nuvem suave)
    this.grains = new Particles(scene, 1800, false);
    this.dust = new Particles(scene, 500, false, { soft: true, alpha: 0.5 });
    this.mat = sandMat();
    this.walls = new Map(); // dono → { mesh, geo, yaw, x, z, dents: [] }
    this.orbs = new Map(); // dono → [mesh × 6]
    this.shots = new Map(); // id → mesh
    this.waves = new Map(); // id → { mesh, geo }
    this.warns = new Map(); // dono → faixa de aviso do tsunami
    this.hands = null; // { arms: InstancedMesh×2, hands: Group×2 }
    this.cocoon = null;
    this.forms = new Map(); // clone id → monte de areia
    this.piles = []; // areia que fica no chão: { mesh, t, life }
    this.later = []; // efeitos com atraso: { t, fn }
    this.shake = 0; // tremor do chão (preparação do tsunami)
    this.orbGeo = lumpy(N.blast.radius, 1, 3);
    this.lumpGeo = lumpy(1, 1, 7);
    this.fingerGeo = new T.CylinderGeometry(0.06, 0.085, 1, 6, 1);
    this.fingerGeo.translate(0, 0.5, 0);
    speckle(this.fingerGeo, 11);
  }

  reset() {
    for (const m of this.walls.values()) this.scene.remove(m.mesh);
    for (const l of this.orbs.values()) for (const m of l) this.scene.remove(m);
    for (const m of this.shots.values()) this.scene.remove(m);
    for (const m of this.waves.values()) this.scene.remove(m.mesh);
    for (const m of this.warns.values()) this.scene.remove(m);
    for (const m of this.forms.values()) this.scene.remove(m);
    for (const p of this.piles) this.scene.remove(p.mesh);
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
    this.shake = 0;
  }

  // ----------------------------------------------------------------------------- partículas
  /** grãos saindo de um ponto (estouro, impacto) */
  burst(x, y, z, n = 30, sp = 3, up = 1.5, size = 0.06) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = sp * (0.2 + Math.random());
      const c = rgbSand();
      this.grains.emit(x, y, z, Math.cos(a) * s, up * (0.3 + Math.random()), Math.sin(a) * s, 0.6 + Math.random() * 0.6, size * (0.6 + Math.random() * 0.8), c[0], c[1], c[2], 1.2, 1);
    }
  }
  /** grãos caindo de uma região (desmoronar) */
  fall(x, y, z, r, n = 20, size = 0.06) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r;
      const c = rgbSand();
      this.grains.emit(x + Math.cos(a) * d, y + (Math.random() - 0.5) * r, z + Math.sin(a) * d, (Math.random() - 0.5) * 0.6, -Math.random() * 0.5, (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.7, size * (0.6 + Math.random() * 0.8), c[0], c[1], c[2], 0.6, 1);
    }
  }
  puff(x, y, z, n = 8, r = 0.6, size = 0.7, up = 0.4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r, s = 0.3 + Math.random() * 0.9;
      const k = 0.75 + Math.random() * 0.15;
      this.dust.emit(x + Math.cos(a) * d, y + Math.random() * 0.3, z + Math.sin(a) * d, Math.cos(a) * s, up * (0.3 + Math.random()), Math.sin(a) * s, 1 + Math.random() * 1.2, size * (0.6 + Math.random() * 0.7), k, k * 0.86, k * 0.68, 1.8, -0.03, 0.4);
    }
  }
  /** monte de areia que fica no chão e some devagar */
  pile(x, z, r = 0.7, life = 7) {
    const m = new T.Mesh(this.lumpGeo, this.mat);
    m.scale.set(r, r * 0.28, r);
    m.position.set(x, -r * 0.05, z);
    m.rotation.y = Math.random() * 6;
    m.receiveShadow = true;
    this.scene.add(m);
    this.piles.push({ mesh: m, t: 0, life, r });
  }

  // ----------------------------------------------------------------------------- eventos
  event(e, w, views) {
    const fx = this.fx;
    const v = e.who !== undefined ? views.get(e.who) : null;
    switch (e.type) {
      case "duIntro":
        for (let i = 0; i < 60; i++) this.later.push({ t: this.t + i * 0.02, fn: () => this.swirl(e.x, e.z, 1.4, 0.2 + i * 0.03) });
        this.puff(e.x, 0.1, e.z, 14, 1.4);
        this.callout(N.name, "#e9c98c");
        return true;
      case "duGlide":
        this.puff(e.x, 0.05, e.z, 6, 0.5);
        return true;
      case "duShieldForm":
        if (v) v.abN = (v.abN ?? 0) + 1;
        this.sound.play("duHiss");
        this.makeWall(e);
        return true;
      case "duShieldHit": {
        const W = this.walls.get(e.who);
        if (W) W.dents.push({ ang: e.dir !== undefined ? e.dir + Math.PI : W.yaw, y: e.y ?? 1.1, t: this.t });
        this.burst(e.x, e.y ?? 1.1, e.z, 26, 2.6, 1.4, 0.07);
        this.puff(e.x, (e.y ?? 1.1) - 0.3, e.z, 4, 0.3, 0.5, 0.2);
        fx.shake(0.12);
        this.sound.play("sand", 0.8);
        return true;
      }
      case "duShieldFall":
        return true;
      case "duShieldEnd": {
        const W = this.walls.get(e.who);
        if (W) {
          this.scene.remove(W.mesh);
          this.walls.delete(e.who);
          // o que sobrou escorre e assenta no chão diante dele
          this.puff(W.x + Math.sin(W.yaw) * N.shield.dist, 0.05, W.z + Math.cos(W.yaw) * N.shield.dist, 8, 1.2);
        }
        return true;
      }
      case "duBlastWind":
        if (v) v.abN = (v.abN ?? 0) + 1;
        this.sound.play("duHiss");
        this.makeOrbs(e.who);
        return true;
      case "duBlastFire":
        this.puff(e.x, e.y, e.z, 2, 0.15, 0.35, 0.1);
        this.sound.play("sand", 0.6);
        return true;
      case "duShotEnd": {
        const m = this.shots.get(e.id);
        if (m) {
          this.scene.remove(m);
          this.shots.delete(e.id);
        }
        // a esfera desmancha: grãos para os lados, poeira, um montinho no chão
        this.burst(e.x, e.y, e.z, 34, 2.4, 1.2, 0.07);
        this.puff(e.x, e.y, e.z, 5, 0.3, 0.6, 0.2);
        if (e.y < 0.6) this.pile(e.x, e.z, 0.35, 4);
        return true;
      }
      case "duBlastCancel":
        this.dropOrbs(e.who, true);
        return true;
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
        this.puff(e.x, 0.1, e.z, 10, 0.8);
        this.tintFn?.("rgba(150,110,50,0.35)", 0.45, 0.4);
        return true;
      case "duFuneral":
        // o punho fecha: compressão — o casulo aperta e racha
        if (this.cocoon) this.cocoon.crushT = this.t;
        this.burst(e.x, 1.2, e.z, 60, 3.2, 1.8, 0.08);
        this.puff(e.x, 0.6, e.z, 14, 0.8, 0.9, 0.6);
        fx.shake(0.6);
        this.sound.play("sand", 1.4);
        this.callout("Funeral de Areia", "#e9c98c");
        return true;
      case "duRelease":
        if (this.cocoon) {
          // racha e solta: pedaços caem, a areia fica no chão
          const c = this.cocoon;
          for (let i = 0; i < 6; i++) this.fall(c.x, 0.3 + i * 0.32, c.z, 0.7, 18, 0.08);
          this.burst(c.x, 1, c.z, 40, 2.6, 1.6, 0.09);
          this.puff(c.x, 0.2, c.z, 12, 1);
          this.pile(c.x, c.z, 1.0, 8);
        }
        this.dropCocoon();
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
      case "duTsunami": {
        this.dropWarn(e.who);
        this.makeWave(e);
        fx.shake(0.45);
        return true;
      }
      case "duTsunamiCancel":
        this.dropWarn(e.who);
        return true;
      case "duTsunamiEnd": {
        const W = this.waves.get(e.id);
        if (W) {
          this.scene.remove(W.mesh);
          this.waves.delete(e.id);
        }
        // a onda espalha: uma nuvem baixa larga e grãos assentando
        const dx = Math.cos(e.yaw), dz = -Math.sin(e.yaw);
        for (let i = -4; i <= 4; i++) {
          const x = e.x + dx * i * e.width / 9, z = e.z + dz * i * e.width / 9;
          this.puff(x, 0.1, z, 3, 0.6, 0.9, 0.3);
          this.fall(x, 0.6, z, 0.6, 10, 0.07);
        }
        return true;
      }
      case "duCloneForm": {
        if (v) v.abN = (v.abN ?? 0) + 1;
        const m = new T.Mesh(this.lumpGeo, this.mat);
        m.position.set(e.x, 0, e.z);
        m.scale.set(0.2, 0.1, 0.2);
        m.castShadow = true;
        this.scene.add(m);
        this.forms.set(e.who, m);
        this.puff(e.x, 0.05, e.z, 8, 0.6);
        this.sound.play("duHiss", 0.8);
        return true;
      }
      case "cloneBurst": {
        if (e.kind !== "sand") return false;
        this.dropForm(e.who);
        // a parte atingida rompe primeiro; o resto desmorona; a areia fica
        const y = e.y ?? 1.1;
        // do lado do golpe (dir = de quem bateu para o clone)
        const hx = e.x - Math.sin(e.dir ?? 0) * 0.25, hz = e.z - Math.cos(e.dir ?? 0) * 0.25;
        this.burst(hx, y, hz, 40, 3, 1.4, 0.08);
        for (let i = 0; i < 6; i++) this.later.push({ t: this.t + 0.06 + i * 0.05, fn: () => this.fall(e.x, 1.7 - i * 0.28, e.z, 0.3, 22, 0.08) });
        this.puff(e.x, 0.2, e.z, 10, 0.6);
        this.later.push({ t: this.t + 0.3, fn: () => this.pile(e.x, e.z, 0.75, 9) });
        this.sound.play("sand", 1);
        return true;
      }
    }
    return false;
  }

  /** acerto no clone: grãos saindo do ponto, sem sangue */
  chip(x, y, z) {
    this.burst(x, y, z, 22, 2.4, 1.2, 0.07);
  }
  swirl(x, z, r, y) {
    const a = this.t * 9;
    for (let i = 0; i < 3; i++) {
      const b = a + (i * Math.PI * 2) / 3;
      const c = rgbSand();
      this.grains.emit(x + Math.sin(b) * r, y, z + Math.cos(b) * r, Math.cos(b) * 2.5, 0.6, -Math.sin(b) * 2.5, 0.5, 0.06, c[0], c[1], c[2], 1.5, 0.15);
    }
  }

  // ----------------------------------------------------------------------------- escudo
  makeWall(e) {
    const geo = grid(26, 12);
    const mesh = new T.Mesh(geo, this.mat);
    mesh.castShadow = true;
    mesh.position.set(e.x, 0, e.z);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const old = this.walls.get(e.who);
    if (old) this.scene.remove(old.mesh);
    this.walls.set(e.who, { mesh, geo, yaw: e.yaw, x: e.x, z: e.z, dents: [] });
  }
  /** a parede: arco de cilindro que se curva para dentro no alto, crescendo de baixo e caindo do topo */
  updateWall(W, s, dt) {
    const S = N.shield;
    const pos = W.geo.attributes.position;
    const nu = 26, nv = 12;
    const arc = S.arc * D2R;
    let top; // altura visível (0..1)
    let reach = 1; // quanto do arco já foi coberto (a areia corre para a frente e abre para os lados)
    if (s.phase === "form") {
      const u = clamp(s.t / S.form, 0, 1);
      reach = smooth(clamp(u * 1.6, 0, 1));
      top = smooth(clamp((u - 0.15) / 0.85, 0, 1));
    } else if (s.phase === "hold") top = 1;
    else top = clamp(s.k, 0, 1);
    const H = S.height * Math.max(0.04, top);
    for (let j = 0; j <= nv; j++) {
      const vv = j / nv;
      for (let i = 0; i <= nu; i++) {
        const uu = i / nu - 0.5;
        const ang = W.yaw + uu * arc * reach;
        const edge = 1 - Math.pow(Math.abs(uu) * 2, 3); // pontas mais baixas
        // topo irregular, em pontas (a areia sobe em jorros, como na referência)
        const spike = Math.pow(Math.abs(Math.sin(uu * 19 + 1.3) * Math.sin(uu * 7.1 + this.t * 0.8)), 2);
        const h = vv * H * (0.55 + 0.45 * edge) * (1 + 0.28 * spike * vv * vv);
        // a parede se curva para dentro no alto, como uma onda parada
        let r = S.dist + 0.35 * (1 - vv) - 0.45 * vv * vv * top + 0.06 * nz(uu * 5, vv * 3, this.t * 0.6);
        // marcas de impacto: amassa e volta
        for (const d of W.dents) {
          const age = this.t - d.t;
          if (age > 0.5) continue;
          let da = ang - d.ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          const g = Math.exp(-(da * da) / 0.05 - ((h - d.y) ** 2) / 0.25);
          r += 0.22 * g * (1 - age / 0.5);
        }
        const y = h + 0.04 * nz(uu * 9, vv * 6, this.t);
        pos.setXYZ(j * (nu + 1) + i, Math.sin(ang) * r, y, Math.cos(ang) * r);
      }
    }
    W.dents = W.dents.filter((d) => this.t - d.t < 0.5);
    pos.needsUpdate = true;
    W.geo.computeVertexNormals();
    // grãos: subindo na formação, escorrendo na espera, caindo do topo no desmoronar
    const rate = s.phase === "form" ? 9 : s.phase === "hold" ? 1.5 : 10;
    for (let i = 0; i < rate; i++) {
      const uu = Math.random() - 0.5;
      const ang = W.yaw + uu * arc * reach;
      const r = S.dist;
      const x = W.x + Math.sin(ang) * r, z = W.z + Math.cos(ang) * r;
      const c = rgbSand();
      if (s.phase === "form") this.grains.emit(x, 0.05, z, 0, 2 + Math.random() * 3, 0, 0.35, 0.05, c[0], c[1], c[2], 1, 0.4);
      else this.grains.emit(x, H * (0.7 + Math.random() * 0.3), z, (Math.random() - 0.5) * 0.4, -0.3, (Math.random() - 0.5) * 0.4, 0.8, 0.05 + Math.random() * 0.04, c[0], c[1], c[2], 0.4, 1);
    }
    // nuvem de poeira subindo junto da parede enquanto ela se ergue
    if (s.phase === "form" && Math.random() < 0.7) {
      const a = W.yaw + (Math.random() - 0.5) * arc * reach;
      this.puff(W.x + Math.sin(a) * S.dist, 0.2 + Math.random() * H, W.z + Math.cos(a) * S.dist, 1, 0.3, 0.9, 0.8);
    }
    if (s.phase === "fall" && Math.random() < 0.3) this.puff(W.x + Math.sin(W.yaw) * S.dist, 0.1, W.z + Math.cos(W.yaw) * S.dist, 1, 0.8, 0.7, 0.2);
    void dt;
  }

  // ----------------------------------------------------------------------------- rajada
  makeOrbs(owner) {
    this.dropOrbs(owner, false);
    const l = [];
    for (let i = 0; i < 6; i++) {
      const m = new T.Mesh(this.orbGeo, this.mat);
      m.castShadow = true;
      m.visible = false;
      this.scene.add(m);
      l.push(m);
    }
    this.orbs.set(owner, l);
  }
  dropOrbs(owner, crumble) {
    const l = this.orbs.get(owner);
    if (!l) return;
    for (const m of l) {
      if (crumble && m.visible) this.fall(m.position.x, m.position.y, m.position.z, 0.25, 16, 0.07);
      this.scene.remove(m);
    }
    this.orbs.delete(owner);
  }
  updateOrbs(w, e, l) {
    const B = N.blast;
    const fired = new Set();
    for (let k = 0; k < (e.blast?.fired ?? 3); k++) fired.add(k).add(5 - k);
    const c = Math.cos(e.yaw), sn = Math.sin(e.yaw);
    const sc = e.F.scale ?? 1;
    for (let i = 0; i < 6; i++) {
      const m = l[i];
      if (fired.has(i) || e.state !== "blast") {
        m.visible = false;
        continue;
      }
      const s = blastSlot(i);
      // a areia sobe pelos ombros: do chão ao lado do pé até a posição em arco atrás dele
      const u = smooth(clamp((e.st - i * 0.05) / (B.wind * 0.7), 0, 1));
      const lx = s.lx * (0.35 + 0.65 * u), ly = s.ly * sc * u + 0.05, lz = s.lz * u + 0.15 * (1 - u);
      const bob = u >= 1 ? 0.03 * Math.sin(this.t * 6 + i) : 0;
      m.position.set(e.x + lx * c + lz * sn, ly + bob, e.z - lx * sn + lz * c);
      m.scale.setScalar(0.3 + 0.7 * u);
      m.rotation.set(this.t * 2 + i, this.t * 1.3, 0);
      m.visible = true;
      if (u < 1 && Math.random() < 0.6) {
        const cc = rgbSand();
        this.grains.emit(m.position.x, m.position.y - 0.1, m.position.z, (Math.random() - 0.5) * 0.4, -0.5, (Math.random() - 0.5) * 0.4, 0.5, 0.05, cc[0], cc[1], cc[2], 0.5, 1);
      }
    }
  }
  syncShots(w) {
    const live = new Set();
    for (const s of w.sand.shots) {
      live.add(s.id);
      let m = this.shots.get(s.id);
      if (!m) {
        m = new T.Mesh(this.orbGeo, this.mat);
        m.castShadow = true;
        this.scene.add(m);
        this.shots.set(s.id, m);
      }
      m.position.set(s.x, s.y, s.z);
      m.rotation.x += 0.3;
      m.rotation.y += 0.2;
      // rastro curto de grãos
      for (let i = 0; i < 3; i++) {
        const c = rgbSand();
        const b = Math.random() * 0.05;
        this.grains.emit(s.x - s.vx * b + (Math.random() - 0.5) * 0.15, s.y - s.vy * b + (Math.random() - 0.5) * 0.15, s.z - s.vz * b + (Math.random() - 0.5) * 0.15, s.vx * 0.05, 0, s.vz * 0.05, 0.25 + Math.random() * 0.15, 0.05, c[0], c[1], c[2], 3, 0.6);
      }
    }
    for (const [id, m] of this.shots) if (!live.has(id)) {
      this.scene.remove(m);
      this.shots.delete(id);
    }
  }

  // ----------------------------------------------------------------------------- caixão
  makeHands() {
    this.dropHands();
    const arms = [], hands = [];
    for (let k = 0; k < 2; k++) {
      const im = new T.InstancedMesh(this.lumpGeo, this.mat, 34);
      im.castShadow = true;
      im.frustumCulled = false;
      this.scene.add(im);
      arms.push(im);
      const g = new T.Group();
      const palm = new T.Mesh(this.lumpGeo, this.mat);
      palm.scale.set(0.3, 0.14, 0.32);
      palm.castShadow = true;
      g.add(palm);
      const fingers = [];
      // quatro dedos à frente e o polegar de lado
      for (let f = 0; f < 5; f++) {
        const base = new T.Group();
        const thumb = f === 4;
        base.position.set(thumb ? 0.26 : -0.18 + f * 0.12, 0, thumb ? -0.05 : 0.26);
        base.rotation.y = thumb ? -0.9 : 0;
        const seg = new T.Mesh(this.fingerGeo, this.mat);
        seg.scale.set(1, thumb ? 0.28 : 0.38, 1);
        seg.rotation.x = Math.PI / 2; // dedo deitado, para a frente
        seg.castShadow = true;
        base.add(seg);
        g.add(base);
        fingers.push({ base, thumb });
      }
      this.scene.add(g);
      hands.push({ g, fingers });
    }
    this.hands = { arms, hands, last: null };
  }
  dropHands() {
    if (!this.hands) return;
    for (const im of this.hands.arms) this.scene.remove(im);
    for (const h of this.hands.hands) this.scene.remove(h.g);
    this.hands = null;
  }
  crumbleHands(miss) {
    const H = this.hands;
    if (H?.last) {
      for (const p of H.last) {
        // a mão fecha no vazio e desmancha; o braço vira um rastro de areia no chão
        this.burst(p.x, 0.5, p.z, miss ? 36 : 18, 2, 1.2, 0.08);
        this.puff(p.x, 0.1, p.z, 6, 0.6);
        for (let i = 0; i < 6; i++) {
          const u = i / 6;
          this.fall(p.sx + (p.x - p.sx) * u, 0.25, p.sz + (p.z - p.sz) * u, 0.3, 6, 0.06);
        }
        if (miss) this.pile(p.x, p.z, 0.45, 5);
      }
    }
    this.dropHands();
  }
  updateHands(w) {
    const S = w.sand.hands;
    const H = this.hands;
    if (!S || !H) return;
    const M = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), ps = new T.Vector3();
    const capK = w.capture ? w.capture.k : 0;
    H.last = S.hands;
    S.hands.forEach((hd, k) => {
      const im = H.arms[k];
      const n = 34;
      const u = hd.u;
      // o braço: montes de areia ao longo da curva (do chefe até a mão), mais grosso perto da mão
      for (let i = 0; i < n; i++) {
        const f = (i / (n - 1)) * u;
        const a = 1 - f;
        const x = a * a * hd.sx + 2 * a * f * hd.mx + f * f * hd.x;
        const z = a * a * hd.sz + 2 * a * f * hd.mz + f * f * hd.z;
        const r = (0.16 + 0.16 * (i / n)) * (1 + 0.15 * Math.sin(i * 1.7 + this.t * 8)) * (1 - capK);
        ps.set(x, r * 0.5, z);
        sc.set(r, r * 0.75, r);
        q.setFromEuler(new T.Euler(i, i * 2.1, 0));
        M.compose(ps, q, sc);
        im.setMatrixAt(i, M);
      }
      im.instanceMatrix.needsUpdate = true;
      // a mão: ergue-se e vira para o alvo, os dedos fecham por cima
      const h = H.hands[k].g;
      const close = S.closed;
      const toT = Math.atan2(S.tx - hd.x, S.tz - hd.z);
      h.position.set(hd.x, 0.3 + 0.7 * close, hd.z);
      h.rotation.set(0, toT, 0);
      h.rotation.z = (k === 0 ? 1 : -1) * close * 1.1; // a palma vira para o alvo
      h.scale.setScalar((1.3 + 0.5 * close) * (1 - capK));
      h.visible = capK < 0.98;
      for (const fg of H.hands[k].fingers) fg.base.rotation.x = -close * (fg.thumb ? 0.8 : 1.5) - 0.15 * Math.sin(this.t * 6);
      // grãos correndo junto ao chão na frente da mão
      if (u < 1 && Math.random() < 0.8) {
        const c = rgbSand();
        this.grains.emit(hd.x, 0.1, hd.z, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 0.4, 0.06, c[0], c[1], c[2], 1, 1);
      }
      if (Math.random() < 0.25) this.puff(hd.x, 0.05, hd.z, 1, 0.3, 0.5, 0.1);
    });
  }

  // ----------------------------------------------------------------------------- casulo
  makeCocoon(x, z) {
    this.dropCocoon();
    const geo = this.cocoonGeo(0.05, 0);
    const mesh = new T.Mesh(geo, this.mat);
    mesh.castShadow = true;
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    this.cocoon = { mesh, x, z, crushT: -1, k: -1 };
  }
  /** casulo com a superfície áspera (camadas de areia enroladas) */
  cocoonGeo(k, sq) {
    const g = new T.LatheGeometry(this.cocoonProfile(k, sq), 22);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(x, z);
      // faixas em espiral (a areia subiu girando) + grão
      const d = 1 + 0.07 * Math.sin(a * 3 + y * 7) + 0.04 * Math.sin(a * 11 - y * 17) + 0.03 * Math.sin(y * 31 + a * 5);
      p.setXYZ(i, x * d, y, z * d);
    }
    g.computeVertexNormals();
    speckle(g, 5);
    return g;
  }
  cocoonProfile(k, squeeze = 0) {
    // ovo em volta do corpo; só existe até a altura k (a areia subindo pelo corpo)
    const pts = [];
    const Hc = 2.15;
    const top = Math.max(0.06, k * Hc);
    for (let i = 0; i <= 14; i++) {
      const y = (i / 14) * top;
      const v = y / Hc;
      let r = (0.62 + 0.12 * Math.sin(v * Math.PI)) * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.45) / 0.58, 2))) + 0.05;
      if (k >= 1 && v > 0.96) r *= 0.3;
      r *= 1 - squeeze * (0.5 + 0.5 * Math.sin(v * Math.PI));
      pts.push(new T.Vector2(Math.max(0.03, r), y));
    }
    if (k >= 1) pts.push(new T.Vector2(0.001, Hc));
    return pts;
  }
  dropCocoon() {
    if (!this.cocoon) return;
    this.scene.remove(this.cocoon.mesh);
    this.cocoon.mesh.geometry.dispose();
    this.cocoon = null;
  }
  updateCocoon(w) {
    const c = this.cocoon, cap = w.capture;
    if (!c || !cap) return;
    const k = cap.phase === "wrap" ? cap.k : 1;
    // aperto: no funeral o casulo comprime (estreita) e treme
    const sq = c.crushT >= 0 ? 0.16 * Math.exp(-(this.t - c.crushT) * 2) * (1 + 0.3 * Math.sin((this.t - c.crushT) * 60)) + 0.08 : 0;
    const keyK = Math.round(k * 40) / 40, keyS = Math.round(sq * 100) / 100;
    if (keyK !== c.k || keyS !== c.sq) {
      c.k = keyK;
      c.sq = keyS;
      c.mesh.geometry.dispose();
      c.mesh.geometry = this.cocoonGeo(keyK, keyS);
    }
    if (cap.phase === "wrap" && Math.random() < 0.9) this.swirl(c.x, c.z, 0.7, 0.1 + k * 1.9);
    if (cap.phase === "pause" && Math.random() < 0.3) this.fall(c.x, 2, c.z, 0.3, 2, 0.05);
  }

  // ----------------------------------------------------------------------------- tsunami
  makeWarn(e) {
    this.dropWarn(e.who);
    const T_ = N.tsunami;
    const g = new T.PlaneGeometry(e.width ?? T_.width, T_.len);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.03, T_.len / 2 + 1.4);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xd8b070, transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(e.x, 0, e.z);
    m.rotation.y = e.yaw;
    this.scene.add(m);
    this.warns.set(e.who, m);
    this.shake = 1;
  }
  dropWarn(who) {
    const m = this.warns.get(who);
    if (m) this.scene.remove(m);
    this.warns.delete(who);
    this.shake = 0;
  }
  makeWave(e) {
    const geo = grid(30, 14);
    const mesh = new T.Mesh(geo, this.mat);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.waves.set(e.id, { mesh, geo });
  }
  /** a onda: parede larga com crista que se enrola para a frente; cresce, avança desabando e espalha */
  updateWave(s, W) {
    const T_ = N.tsunami;
    const pos = W.geo.attributes.position;
    const nu = 30, nv = 14;
    const grow = smooth(clamp(s.t / 0.35, 0, 1));
    const life = s.travel / s.len;
    const fall = smooth(clamp((life - 0.6) / 0.4, 0, 1)); // desaba no fim
    const Hh = s.height * grow * (1 - 0.75 * fall);
    const curl = 0.7 * grow * (1 - fall);
    const depth = T_.depth * (1 + fall);
    const width = s.width * (1 + 0.15 * fall);
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      // perfil: da base de trás sobe até a crista, que se enrola para a frente e cai
      const th = v * Math.PI * (1 + 0.35 * curl);
      let along = -depth * (1 - v) + curl * 0.6 * Math.sin(th) * v;
      let up = Hh * Math.sin(Math.min(Math.PI / 2, th * 0.85));
      if (th > Math.PI / 2) up = Hh * (1 - 0.5 * curl * (th - Math.PI / 2) / Math.PI * 2 * 0.6);
      for (let i = 0; i <= nu; i++) {
        const uu = i / nu - 0.5;
        const lat = uu * width;
        const edge = 1 - Math.pow(Math.abs(uu) * 2, 4); // pontas laterais baixas
        const n1 = nz(uu * 6, v * 3, this.t * 1.5);
        const a2 = along + 0.12 * n1;
        const y = Math.max(0, up * (0.4 + 0.6 * edge) + 0.08 * n1 * v);
        pos.setXYZ(j * (nu + 1) + i, s.x + lat * c + a2 * sn, y, s.z - lat * sn + a2 * c);
      }
    }
    pos.needsUpdate = true;
    W.geo.computeVertexNormals();
    // espirro de grãos na crista e poeira na base
    for (let i = 0; i < 10; i++) {
      const uu = Math.random() - 0.5;
      const lat = uu * width;
      const x = s.x + lat * c + 0.3 * sn, z = s.z - lat * sn + 0.3 * c;
      const cc = rgbSand();
      this.grains.emit(x, Hh * (0.7 + 0.3 * Math.random()), z, sn * s.speed * 0.9, 0.5 + Math.random(), c * 0 + Math.cos(s.yaw) * s.speed * 0.9, 0.5, 0.07, cc[0], cc[1], cc[2], 1.5, 1);
    }
    if (Math.random() < 0.6) {
      const lat = (Math.random() - 0.5) * width;
      this.puff(s.x + lat * c - depth * sn, 0.1, s.z - lat * sn - depth * c, 1, 0.5, 1.0, 0.3);
    }
  }

  dropForm(id) {
    const m = this.forms.get(id);
    if (m) this.scene.remove(m);
    this.forms.delete(id);
  }

  // ----------------------------------------------------------------------------- quadro
  frame(w, dt, views, camera) {
    this.t += dt;
    if (!w) return;
    for (let i = this.later.length - 1; i >= 0; i--) if (this.later[i].t <= this.t) {
      this.later[i].fn();
      this.later.splice(i, 1);
    }
    // habilidade em andamento sem o evento de início visto (forçada fora do passo): cria agora
    for (const e of w.actors) {
      if (e.type !== "dunas" || !e.alive) continue;
      if (e.shield && !this.walls.has(e.id)) this.makeWall({ who: e.id, x: e.x, z: e.z, yaw: e.shield.yaw });
      if (e.state === "blast" && e.blast && !this.orbs.has(e.id)) this.makeOrbs(e.id);
      if (e.state === "tsunami" && e.tsunami && !this.warns.has(e.id)) this.makeWarn({ who: e.id, x: e.x, z: e.z, yaw: e.yaw, width: N.tsunami.width });
    }
    // escudos
    for (const [id, W] of this.walls) {
      const e = w.actors.find((a) => a.id === id);
      if (!e?.shield) {
        this.scene.remove(W.mesh);
        this.walls.delete(id);
        continue;
      }
      this.updateWall(W, e.shield, dt);
    }
    // esferas da rajada
    for (const [id, l] of this.orbs) {
      const e = w.actors.find((a) => a.id === id);
      if (!e || !e.alive || (e.state !== "blast" && e.st > 0.1)) {
        this.dropOrbs(id, !!e && e.alive && e.state !== "recover");
        continue;
      }
      this.updateOrbs(w, e, l);
    }
    this.syncShots(w);
    // mãos e casulo
    if (!w.sand.hands && this.hands) this.dropHands();
    this.updateHands(w);
    if (!w.capture && this.cocoon) this.dropCocoon();
    this.updateCocoon(w);
    // tsunami: aviso no chão e a onda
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
      // o chão vibra: grãos pulando na faixa
      for (let i = 0; i < 6; i++) {
        const lat = (Math.random() - 0.5) * N.tsunami.width, al = 1.4 + Math.random() * 6;
        const c = Math.cos(e.yaw), sn = Math.sin(e.yaw);
        const cc = rgbSand();
        this.grains.emit(e.x + lat * c + al * sn, 0.05, e.z - lat * sn + al * c, 0, 1 + Math.random() * 1.5 * k, 0, 0.3, 0.05, cc[0], cc[1], cc[2], 1, 1);
      }
      if (Math.random() < 0.15) this.fx.shake(0.05 + 0.1 * k);
    }
    const live = new Set();
    for (const s of w.sand.waves) {
      live.add(s.id);
      let W = this.waves.get(s.id);
      if (!W) {
        this.makeWave(s);
        W = this.waves.get(s.id);
      }
      this.updateWave(s, W);
    }
    for (const [id, W] of this.waves) if (!live.has(id)) {
      this.scene.remove(W.mesh);
      this.waves.delete(id);
    }
    // clones se formando: o monte cresce e vira corpo
    for (const [id, m] of this.forms) {
      const e = w.actors.find((a) => a.id === id);
      const v = views.get(id);
      if (!e || !e.alive) {
        this.dropForm(id);
        continue;
      }
      const k = e.state === "form" ? clamp(e.st / N.clone.form, 0, 1) : 1;
      if (v) {
        v.a.root.scale.y = v.baseScale * (0.15 + 0.85 * smooth(clamp((k - 0.25) / 0.75, 0, 1)));
        v.a.root.position.y = 0;
      }
      const mk = k < 0.5 ? k * 2 : 1 - (k - 0.5) * 2;
      m.scale.set(0.3 + 0.5 * mk, 0.15 + 0.5 * mk, 0.3 + 0.5 * mk);
      m.position.set(e.x, 0, e.z);
      if (Math.random() < 0.9) this.swirl(e.x, e.z, 0.45, 0.1 + k * 1.6);
      if (k >= 1) this.dropForm(id);
    }
    // chefe e clone: grãos escorrendo do clone; areia sob os pés deslizando
    for (const e of w.actors) {
      if (e.type !== "dunas" && e.type !== "dunasClone") continue;
      if (!e.alive) continue;
      const v = views.get(e.id);
      if (v && v.baseScale === undefined) v.baseScale = v.a.root.scale.x;
      if (v && e.type === "dunasClone" && e.state !== "form") v.a.root.scale.y = v.baseScale;
      if (e.type === "dunasClone" && Math.random() < 0.35) this.fall(e.x, 0.3 + Math.random() * 1.4, e.z, 0.25, 1, 0.05);
      if (e.type === "dunas" && (e.state === "glide" || e.state === "conjure") && e.speed > 1) {
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          const c = rgbSand();
          this.grains.emit(e.x + Math.cos(a) * 0.4, 0.05, e.z + Math.sin(a) * 0.4, -e.vx * 0.3 + Math.cos(a), 0.6 + Math.random(), -e.vz * 0.3 + Math.sin(a), 0.4, 0.05, c[0], c[1], c[2], 1.5, 1);
        }
        if (Math.random() < 0.4) this.puff(e.x, 0.05, e.z, 1, 0.3, 0.6, 0.2);
      }
    }
    // montes no chão: ficam um tempo e afundam
    for (let i = this.piles.length - 1; i >= 0; i--) {
      const p = this.piles[i];
      p.t += dt;
      const k = clamp((p.life - p.t) / 1.5, 0, 1);
      p.mesh.scale.y = p.r * 0.28 * k;
      if (p.t >= p.life) {
        this.scene.remove(p.mesh);
        this.piles.splice(i, 1);
      }
    }
    this.grains.update(dt);
    this.dust.update(dt);
    void camera;
  }

  /** avisos 2D: o punho prestes a fechar (casulo) e a borda segura do tsunami */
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
