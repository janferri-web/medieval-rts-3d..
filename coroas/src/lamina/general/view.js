import * as T from "three";
import { GENERAL } from "./config.js";
import { createKatana, createScabbard } from "./katana.js";

/**
 * General Silencioso — tudo o que é visual: animação por estado (clipes `gn*`), a espada que alterna
 * entre a mão e a bainha (saque e volta à bainha deslizando pelo eixo da bainha), a zona da postura
 * de saque desenhada no chão, o risco da travessia, o corte que fica "marcado" no adversário até o
 * clique da bainha (a tela fica em tinta preto e branco), o arco de ar do corte à distância, faíscas
 * do aparo e as flechas cortadas no ar. A lógica fica em brain.js.
 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (u) => u * u * (3 - 2 * u);
const SHEATH_ALIGN = 0.42; // GN_SHEATH_ALIGN (src/anim/GeneralClips.ts)
const _m = new T.Matrix4(), _m2 = new T.Matrix4(), _v = new T.Vector3(), _a = new T.Vector3(), _q = new T.Quaternion(), _s = new T.Vector3();

function clipEvent(a, name, ev, fb) {
  const c = a.clip(name);
  return c?.userData.events?.find((e) => e.name === ev)?.u ?? fb;
}

/** Equipa o general: espada na mão (direita) e bainha com o cabo na cintura esquerda. */
export function equipGeneral(a) {
  const sword = createKatana();
  a.attachObject("main", sword, "rightFist");
  const holder = new T.Group();
  const scab = createScabbard();
  // a bainha atravessa a cintura: boca à frente (lado esquerdo), ponteira para trás e para baixo
  scab.rotation.set(-1.614, 0.3, -0.38);
  scab.position.set(-0.065, -0.11, 0.231);
  holder.add(scab);
  a.attachObject("saya", holder, "hip");
  return { sword, holder, scab };
}

/** a espada está fora da bainha agora? */
function drawn(actor) {
  switch (actor.state) {
    case "attack":
    case "deflect":
    case "parried":
    case "issenHeld":
      return true;
    case "sheath":
      return !actor.clicked;
    case "iai":
    case "final": {
      const k = actor.iai;
      if (!k) return false;
      if (k.phase === "wind") return false;
      if (k.phase === "sheath") return actor.st < (k.final ? GENERAL.final.sheath : GENERAL.iai.sheath) * 0.98;
      return true;
    }
    case "flash":
      return !!actor.flash?.fired || actor.st >= GENERAL.flash.wind * 0.9;
    case "leap":
      return actor.leap?.phase === "cut" || (actor.leap?.phase === "air" && actor.st > actor.leap.air * 0.15);
    default:
      return false;
  }
}

/** quanto da animação de saque/volta acompanha o eixo da bainha (lâmina deslizando) */
function alignPhase(v, actor) {
  if (actor.state === "sheath") return clamp(actor.st / Math.max(0.05, actor.sheathT ?? GENERAL.sheath.dur), 0, 1) >= SHEATH_ALIGN;
  if ((actor.state === "iai" || actor.state === "final") && actor.iai?.phase === "sheath") {
    const dur = actor.iai.final ? GENERAL.final.sheath : GENERAL.iai.sheath;
    return actor.st / dur >= SHEATH_ALIGN;
  }
  if (actor.state === "attack" && actor.move?.clip === "gnDraw") return actor.moveT < actor.move.hit * 0.62;
  if (actor.state === "flash") return actor.st < GENERAL.flash.wind * 0.97;
  return false;
}

/**
 * Com a espada guardada e a mão direita perto do cabo, a bainha (presa ao quadril) desliza alguns
 * centímetros para que o cabo fique exatamente no punho: o quadril e a mão seguem clipes diferentes.
 */
const HILT_C = -0.09; // ponto do cabo onde o punho fecha, perto da guarda (katana.js: cabo em y −0.05)
function holdHilt(g, k) {
  const sc = g.scab;
  const base = (sc.userData.base ??= sc.position.clone());
  sc.position.copy(base);
  if (k <= 0) return;
  g.holder.updateMatrix();
  sc.updateMatrix();
  _m.multiplyMatrices(g.holder.matrix, sc.matrix);
  const tsuka = _v.set(0, HILT_C, 0).applyMatrix4(_m);
  const d = _a.subVectors(g.sword.position, tsuka);
  const len = d.length();
  const w = k * (len < 0.12 ? 1 : len > 0.24 ? 0 : smooth(1 - (len - 0.12) / 0.12));
  if (w <= 0) return;
  _q.copy(g.holder.quaternion).invert();
  sc.position.addScaledVector(d.applyQuaternion(_q), w);
}

/** Depois de `a.update`: qual espada aparece e, no saque/volta, a lâmina correndo pela bainha. */
export function generalGear(v, actor) {
  const g = v.gear;
  if (!g) return;
  const out = drawn(actor) && actor.alive;
  g.sword.visible = out;
  g.scab.userData.hilt.visible = !out;
  holdHilt(g, out ? 0 : 1);
  if (!out || !alignPhase(v, actor)) return;
  // a lâmina segue o eixo da bainha, com a mão fora da boca
  g.holder.updateMatrix();
  g.scab.updateMatrix();
  _m.multiplyMatrices(g.holder.matrix, g.scab.matrix);
  const mouth = _v.setFromMatrixPosition(_m);
  _m.decompose(_a, _q, _s);
  const axis = _a.set(0, 1, 0).applyQuaternion(_q);
  const hand = g.sword.position;
  const t = Math.min(-0.06, (hand.x - mouth.x) * axis.x + (hand.y - mouth.y) * axis.y + (hand.z - mouth.z) * axis.z);
  g.sword.position.set(mouth.x + axis.x * t, mouth.y + axis.y * t, mouth.z + axis.z * t);
  g.sword.quaternion.copy(_q);
  void _m2;
}

/** Animação por estado. Devolve { yaw } quando cuidou do estado; null = reação comum. */
export function animateGeneral(v, actor, w, h) {
  const { sample, play, loco, locoWeights } = h;
  const a = v.a;
  const N = GENERAL;
  const walkSet = { f: "gnWalk", b: "gnRetreat", l: "gnStrafeL", r: "gnStrafeR" };
  const move = () => {
    if (actor.speed < 0.3) play("gnIdle", 0.25);
    else if (actor.speed > 3.2) loco([["gnRun", 1]], actor.speed, "gnRun");
    else loco(locoWeights(a, actor, walkSet), actor.speed, "gnWalk");
  };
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
      play("gnIntro", 0.3);
      return { yaw: 0 };
    case "stance":
      play("gnStance", 0.16);
      return { yaw: 0 };
    case "phase":
      sample("gnPhase", actor.st / N.phase2.pose, 0.15);
      return { yaw: 0 };
    case "attack": {
      const m = actor.move;
      if (!m || !a.clip(m.clip)) return null;
      const imp = clipEvent(a, m.clip, "impact", 0.42), end = clipEvent(a, m.clip, "impactEnd", imp + 0.12);
      const hitEnd = m.hitEnd ?? m.hit + 0.1;
      const t = actor.moveT;
      const u = t <= m.hit ? (t / m.hit) * imp : t <= hitEnd ? imp + ((t - m.hit) / (hitEnd - m.hit)) * (end - imp) : end + ((t - hitEnd) / Math.max(1e-3, m.dur - hitEnd)) * (1 - end);
      sample(m.clip, u, 0.07, "atk" + v.swingN);
      return { yaw: 0 };
    }
    case "sheath":
      sample("gnSheath", actor.st / Math.max(0.05, actor.sheathT ?? N.sheath.dur), 0.08, "sh" + (v.sheathN ?? 0));
      return { yaw: 0 };
    case "deflect":
      sample("gnDeflect", actor.st / N.guard.dur, 0.04, "df" + (v.deflectN ?? 0));
      return { yaw: 0 };
    case "iai":
    case "final": {
      const k = actor.iai;
      if (!k) return { yaw: 0 };
      if (k.phase === "wind") sample("gnIaiWind", actor.st / k.windT, 0.1, "iw" + (v.iaiN ?? 0));
      else if (k.phase === "turn") sample("gnIaiWind", 0.85, 0.05, "it" + k.i);
      else if (k.phase === "dash") play("gnIaiDash", 0.03);
      else if (k.phase === "after") play("gnZanshin", 0.06);
      else sample("gnSheath", actor.st / (k.final ? N.final.sheath : N.iai.sheath), 0.1, "is" + (v.iaiN ?? 0));
      return { yaw: 0 };
    }
    case "flash": {
      const F = N.flash;
      const imp = clipEvent(a, "gnFlash", "impact", 0.47);
      const wind = F.wind * (actor.gn?.phase === 2 ? N.phase2.speed : 1);
      const t = actor.st;
      const u = t <= wind ? (t / wind) * imp : imp + ((t - wind) / F.recover) * (1 - imp);
      sample("gnFlash", u, 0.08, "fl" + (v.flashN ?? 0));
      return { yaw: 0 };
    }
    case "leap":
    case "backleap": {
      const k = actor.leap;
      if (!k) return { yaw: 0 };
      if (k.back) sample("gnBackflip", actor.st / k.air, 0.06, "bf" + (v.leapN ?? 0));
      else if (k.phase === "wind") sample("gnLeapWind", actor.st / N.leap.wind, 0.08, "lw" + (v.leapN ?? 0));
      else if (k.phase === "air") sample("gnLeap", actor.st / k.air, 0.05, "la" + (v.leapN ?? 0));
      else sample("gnLeapCut", actor.st / N.leap.recover, 0.04, "lc" + (v.leapN ?? 0));
      return { yaw: 0 };
    }
    case "hit":
      sample("gnHurt", actor.st / (actor.hitHeavy ? 0.6 : 0.42), 0.04, "hit" + v.hurtN);
      return { yaw: 0 };
    case "stagger":
      sample("gnStagger", actor.st / 0.95, 0.05, "stg" + v.hurtN);
      return { yaw: 0 };
    case "parried":
      sample("gnParried", actor.st / (actor.F.parriedT ?? 0.95), 0.04, "pr" + v.hurtN);
      return { yaw: 0 };
    case "broken":
      if (actor.st < 0.5) sample("gnBreak", actor.st / 0.5, 0.06);
      else play("gnBroken", 0.1);
      return { yaw: 0 };
    case "dead":
      if (v.executedAt >= 0) return null;
      sample("gnDeath", Math.min(1, actor.st / 2.2), 0.08);
      return { yaw: 0 };
  }
  return null;
}

/** Recorte: brilho vermelho na preparação do saque que atravessa; branco frio na travessia. */
export function generalRim(v, actor, w) {
  const rim = v.a.inst.material.userData.rim?.value;
  if (!rim) return;
  const k = actor.iai;
  if ((actor.state === "iai" || actor.state === "final") && k) {
    if (k.phase === "wind" || k.phase === "turn") {
      const p = 0.6 + 0.4 * Math.sin(w.t * 34);
      rim.setRGB(1.6 * p, 0.06, 0.03);
    } else if (k.phase === "dash") rim.setRGB(1.4, 1.4, 1.5);
  } else if (actor.state === "stance") {
    const p = 0.12 + 0.06 * Math.sin(w.t * 3);
    rim.setRGB(p, p, p * 1.1);
  }
}

export class GeneralView {
  constructor({ scene, fx, sound, callout, tint, project, ink }) {
    Object.assign(this, { scene, fx, sound, callout, tint, project, ink });
    // altura do chão (jornada: relevo; arenas: 0)
    this.h = () => 0;
    this.waves = new Map();
    this.zones = new Map(); // anel da postura de saque por ator
    this.streaks = []; // riscos das travessias
    this.marks = new Map(); // cortes marcados no adversário (esperando o clique)
    this.inkT = 0;
    this.inkK = 0;
    this.t = 0;
    this.waveMat = new T.MeshBasicMaterial({ color: 0xeaf4ff, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false });
    this.streakMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false });
    this.markMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, side: T.DoubleSide, depthWrite: false, fog: false });
  }

  reset() {
    for (const m of this.waves.values()) this.scene.remove(m);
    for (const z of this.zones.values()) this.scene.remove(z.mesh);
    for (const s of this.streaks) this.scene.remove(s.mesh);
    for (const m of this.marks.values()) this.scene.remove(m.mesh);
    this.waves.clear();
    this.zones.clear();
    this.marks.clear();
    this.streaks.length = 0;
    this.inkT = this.inkK = 0;
    this.ink?.(0);
  }

  // -------------------------------------------------------------------- peças
  makeWave(s) {
    // meia-lua fina deitada (o arco de ar), mais larga que alta, com uma segunda lâmina mais fraca atrás
    const g = new T.Group();
    const geo = new T.RingGeometry(s.width * 0.5 - 0.06, s.width * 0.5, 28, 1, Math.PI * 0.12, Math.PI * 0.76);
    geo.rotateX(-Math.PI / 2);
    const m1 = new T.Mesh(geo, this.waveMat);
    m1.position.set(0, 1.12, -s.width * 0.5 + 0.2);
    m1.scale.set(1, 1, 0.55);
    m1.rotation.z = 0.06;
    g.add(m1);
    const m2 = new T.Mesh(geo, this.waveMat.clone());
    m2.material.opacity = 0.35;
    m2.position.set(0, 1.08, -s.width * 0.5 - 0.15);
    m2.scale.set(0.92, 1, 0.5);
    g.add(m2);
    this.scene.add(g);
    return g;
  }

  makeZone(r) {
    const geo = new T.RingGeometry(r - 0.035, r, 64);
    geo.rotateX(-Math.PI / 2);
    const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const mesh = new T.Mesh(geo, mat);
    this.scene.add(mesh);
    return { mesh, k: 0 };
  }

  makeStreak(x, z, yaw) {
    // risco branco na altura do quadril, do ponto de partida até onde ele estiver
    const geo = new T.PlaneGeometry(1, 0.16);
    geo.translate(0.5, 0, 0);
    const mesh = new T.Mesh(geo, this.streakMat.clone());
    mesh.position.set(x, 1.0 + this.h(x, z), z);
    mesh.rotation.set(0, yaw - Math.PI / 2, 0);
    this.scene.add(mesh);
    return { mesh, x, z, yaw, t: 0, live: true };
  }

  makeMark(x, z, yaw) {
    // risco do corte atravessado no corpo do adversário (diagonal), esperando o clique
    const geo = new T.PlaneGeometry(1.3, 0.045);
    const mesh = new T.Mesh(geo, this.markMat.clone());
    mesh.position.set(x, 1.1 + this.h(x, z), z);
    mesh.rotation.set(0, yaw + Math.PI / 2, 0.45);
    mesh.renderOrder = 10;
    mesh.material.depthTest = false;
    this.scene.add(mesh);
    return { mesh, t: 0 };
  }

  // -------------------------------------------------------------------- eventos
  event(e, w, views) {
    const fx = this.fx;
    const P = (x, y, z) => ({ x, y, z });
    const bump = (who, k) => {
      const v = views.get(who);
      if (v) v[k] = (v[k] ?? 0) + 1;
    };
    switch (e.type) {
      case "gnIntro":
        fx.dust(e.x, 0, e.z, 10);
        this.callout(GENERAL.name, "#e8e2d4");
        return true;
      case "gnStance":
        fx.dust(e.x, 0, e.z, 6);
        return true;
      case "gnCounter": {
        const v = views.get(e.who);
        fx.glints.add(P(e.x, 1.0, e.z), 1.3);
        if (v) v.counterAt = w.t;
        return true;
      }
      case "gnDeflect": {
        bump(e.who, "deflectN");
        fx.sparksAt(P(e.x, e.y, e.z), e.dir + Math.PI, e.heavy ? 26 : 16, 1.2);
        fx.glints.add(P(e.x, e.y, e.z), e.heavy ? 1.2 : 0.8);
        this.sound.play("clang", e.heavy ? 1.2 : 0.9);
        return true;
      }
      case "gnArrowCut": {
        bump(e.who, "deflectN");
        fx.sparksAt(P(e.x, e.y, e.z), e.dir + Math.PI, 10, 1);
        // as duas metades caem girando
        fx.burst(P(e.x, e.y, e.z), [0.55, 0.42, 0.3], 4, 0.05, 2.2, 1.6);
        fx.glints.add(P(e.x, e.y, e.z), 0.7);
        return true;
      }
      case "gnGuardKicked":
        fx.dust(e.x, 0, e.z, 8);
        return true;
      case "gnRead":
        this.callout("O General leu seus golpes", "#c9c4b8");
        return true;
      case "gnSheath":
        bump(e.who, "sheathN");
        return true;
      case "gnClick": {
        const v = views.get(e.who);
        if (v?.gear) {
          v.gear.holder.updateMatrixWorld(true);
          const q = new T.Vector3().setFromMatrixPosition(v.gear.scab.matrixWorld);
          fx.glints.add(q, e.marks ? 1.1 : 0.45);
        }
        if (!e.marks) this.inkT = Math.min(this.inkT, 0.25);
        return true;
      }
      case "gnIaiWind":
      case "gnFinalWind":
        bump(e.who, "iaiN");
        fx.dust(e.x, 0, e.z, 8);
        if (e.type === "gnFinalWind") {
          this.inkT = e.t + 2.4;
          this.callout("Saque Final", "#ffffff");
        }
        return true;
      case "gnDash":
        this.streaks.push(this.makeStreak(e.x, e.z, e.yaw));
        this.streaks[this.streaks.length - 1].who = e.who;
        fx.dust(e.x, 0, e.z, 12);
        fx.ring(e.x, e.z, 1.4, 0xffffff, 0.25);
        return true;
      case "gnPassEnd":
        fx.dust(e.x, 0, e.z, 10);
        for (const s of this.streaks) if (s.who === e.who) s.live = false;
        return true;
      case "gnMarked": {
        // o tempo parece parar: a tela vira tinta (preto e branco) até o clique
        const old = this.marks.get(e.who + ":" + e.n);
        if (old) this.scene.remove(old.mesh);
        this.marks.set(e.who + ":" + e.n, this.makeMark(e.x, e.z, e.yaw + (e.n % 2 ? 0 : 0.6)));
        this.inkT = Math.max(this.inkT, 1.4);
        fx.glints.add(P(e.x, 1.1, e.z), 1.5);
        return true;
      }
      case "gnCutLands": {
        for (const m of this.marks.values()) this.scene.remove(m.mesh);
        this.marks.clear();
        const p = P(e.x, 1.1, e.z);
        fx.bloodAt(p, 0, e.final ? 40 : 28, 1.3, true);
        fx.burst(p, [0.05, 0.05, 0.06], e.final ? 40 : 24, 0.09, 5, 0.9);
        fx.shake(e.final ? 0.8 : 0.55);
        this.tint("rgba(160,20,20,1)", 0.28, 0.4);
        this.inkT = 0.3;
        return true;
      }
      case "gnFlashWind":
        bump(e.who, "flashN");
        fx.dust(e.x, 0, e.z, 6);
        return true;
      case "gnFlash":
        fx.glints.add(P(e.x, 1.1, e.z), 1.2);
        fx.mist(e.x, 1.0, e.z, [0.92, 0.95, 1], 10, 0.6, 0.2, 0.4);
        return true;
      case "gnFlashHit":
        fx.sparksAt(P(e.x, 1.2, e.z), e.dir, 12, 0.8);
        fx.shake(0.25);
        return true;
      case "gnFlashEnd":
        fx.mist(e.x, 1.1, e.z, [0.9, 0.94, 1], 12, 0.8, 0.3, 0.5);
        return true;
      case "gnLeapWind":
      case "gnBackleap":
        bump(e.who, "leapN");
        fx.dust(e.x, 0, e.z, 10);
        return true;
      case "gnLeap":
        fx.dust(e.x, 0, e.z, 14);
        fx.ring(e.x, e.z, 1.2, 0xe8dcc8, 0.3);
        return true;
      case "gnLand":
        fx.dust(e.x, 0, e.z, e.back ? 8 : 12);
        return true;
      case "gnLeapCut":
        fx.ring(e.x, e.z, e.r * 1.4, 0xfff4e0, 0.4);
        fx.dust(e.x, 0, e.z, 22);
        fx.glints.add(P(e.x, 0.4, e.z), 1.4);
        fx.shake(0.45);
        return true;
      case "gnPhase2":
        this.inkT = 1.3;
        fx.ring(e.x, e.z, 4, 0xffffff, 0.7);
        fx.dust(e.x, 0, e.z, 20);
        fx.shake(0.35);
        this.callout("O General fica sério", "#e8e2d4");
        return true;
    }
    return false;
  }

  // -------------------------------------------------------------------- quadro
  frame(w, dt, views, camera) {
    this.t += dt;
    const N = GENERAL;
    // tinta (preto e branco): entra rápido, sai devagar
    if (this.inkT > 0) this.inkT -= dt;
    const want = this.inkT > 0 ? 1 : 0;
    this.inkK += (want - this.inkK) * Math.min(1, dt * (want ? 14 : 3.5));
    if (this.inkK < 0.01 && !want) this.inkK = 0;
    this.ink?.(this.inkK);
    // anéis da postura de saque
    const seen = new Set();
    for (const a of w?.actors ?? []) {
      if (a.F?.brain !== "general") continue;
      seen.add(a.id);
      let z = this.zones.get(a.id);
      if (!z) this.zones.set(a.id, (z = this.makeZone(N.stance.zone + a.radius + 0.42)));
      const on = a.alive && a.state === "stance" ? 1 : 0;
      z.k += (on - z.k) * Math.min(1, dt * (on ? 6 : 10));
      z.mesh.position.set(a.x, 0.04 + this.h(a.x, a.z), a.z);
      z.mesh.material.opacity = z.k * (0.16 + 0.05 * Math.sin(this.t * 4));
      z.mesh.visible = z.k > 0.01;
    }
    for (const [id, z] of this.zones)
      if (!seen.has(id)) {
        this.scene.remove(z.mesh);
        this.zones.delete(id);
      }
    // riscos das travessias: esticam até o general enquanto ele corre; depois somem
    for (let i = this.streaks.length - 1; i >= 0; i--) {
      const s = this.streaks[i];
      const a = w?.actors.find((x) => x.id === s.who);
      if (s.live && a) {
        const len = Math.hypot(a.x - s.x, a.z - s.z);
        s.mesh.scale.set(Math.max(0.01, len), 1, 1);
      } else {
        s.t += dt;
        s.mesh.material.opacity = 0.9 * Math.max(0, 1 - s.t / 0.45);
        s.mesh.scale.y = 1 + s.t * 2;
        if (s.t > 0.45) {
          this.scene.remove(s.mesh);
          this.streaks.splice(i, 1);
        }
      }
    }
    // cortes marcados: brilham, presos ao adversário
    const p = w?.player;
    for (const m of this.marks.values()) {
      m.t += dt;
      if (p) m.mesh.position.set(p.x, 1.1 + (p.y ?? 0) + this.h(p.x, p.z), p.z);
      m.mesh.material.opacity = 0.75 + 0.25 * Math.sin(m.t * 30);
      m.mesh.scale.x = Math.min(1, m.t / 0.08);
    }
    // arcos de ar em voo
    const live = new Set();
    for (const s of w?.gnWaves ?? []) {
      live.add(s.id);
      let g = this.waves.get(s.id);
      if (!g) this.waves.set(s.id, (g = this.makeWave(s)));
      g.position.set(s.x, this.h(s.x, s.z), s.z);
      g.rotation.y = s.yaw;
      const k = Math.min(1, s.t / 0.08);
      g.scale.set(0.6 + 0.4 * k, 1, 1);
      if (Math.random() < 0.6) this.fx.burst({ x: s.x, y: 1.1 + this.h(s.x, s.z), z: s.z }, [0.9, 0.95, 1], 1, 0.04, 1.2, 0.2);
    }
    for (const [id, g] of this.waves)
      if (!live.has(id)) {
        this.scene.remove(g);
        this.waves.delete(id);
      }
    void views;
    void camera;
  }

  /** avisos por cima: brilho no cabo durante a preparação do saque que atravessa */
  overlay(c, w, views, S) {
    if (!w) return;
    for (const e of w.actors) {
      if (e.F?.brain !== "general" || !e.alive) continue;
      const k = e.iai;
      const v = views.get(e.id);
      if (!v?.gear) continue;
      let amt = 0;
      if (k && (k.phase === "wind" || k.phase === "turn")) amt = k.phase === "turn" ? 1 : clamp(e.st / k.windT, 0, 1);
      else if (e.state === "flash" && !e.flash?.fired) amt = clamp(e.st / GENERAL.flash.wind, 0, 1) * 0.7;
      if (amt <= 0) continue;
      v.gear.scab.updateMatrixWorld(true);
      const q0 = new T.Vector3().setFromMatrixPosition(v.gear.scab.matrixWorld);
      const q = this.project(q0.x, q0.y, q0.z);
      if (!q) continue;
      const r = (10 + 28 * smooth(amt)) * S * (0.85 + 0.15 * Math.sin(w.t * 30));
      c.save();
      c.globalCompositeOperation = "lighter";
      const red = k ? 1 : 0;
      c.strokeStyle = red ? `rgba(255,${80 - 60 * amt},${60 - 50 * amt},${0.5 + 0.5 * amt})` : `rgba(230,240,255,${0.5 + 0.5 * amt})`;
      c.lineWidth = 2.5 * S;
      c.beginPath();
      c.moveTo(q.x - r, q.y);
      c.lineTo(q.x + r, q.y);
      c.moveTo(q.x, q.y - r * 0.6);
      c.lineTo(q.x, q.y + r * 0.6);
      c.stroke();
      c.restore();
    }
  }
}
