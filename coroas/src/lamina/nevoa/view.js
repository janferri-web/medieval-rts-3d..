import * as T from "three";
import { NEVOA } from "./config.js";

/**
 * Espadachim da Névoa — tudo o que é visual: animação por estado (clipes `nv*`), névoa da arena,
 * dragão/onda de água, trajetória desenhada no chão, clone translúcido azulado, avisos na névoa
 * (passos e preparação) e reações aos eventos. A lógica fica em brain.js.
 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (u) => u * u * (3 - 2 * u);
const WATER = new T.Color(0x5fb4e6);

/** Instante (0..1) de um evento do clipe. */
function clipEvent(a, name, ev, fb) {
  const c = a.clip(name);
  return c?.userData.events?.find((e) => e.name === ev)?.u ?? fb;
}

/** Animação do chefe e do clone. Devolve { yaw } quando cuidou do estado; null = reação comum. */
export function animateNevoa(v, actor, w, h) {
  const { sample, play, loco, locoWeights } = h;
  const a = v.a;
  const walkSet = { f: "nvWalk", b: "nvRetreat", l: "nvStrafeL", r: "nvStrafeR" };
  const move = () => {
    if (actor.speed < 0.35) play("nvIdle", 0.2);
    else if (actor.speed > 3) loco([["nvRun", 1]], actor.speed, "nvRun");
    else loco(locoWeights(a, actor, walkSet), actor.speed, "nvWalk");
  };
  switch (actor.state) {
    case "enter":
    case "approach":
    case "lurk":
    case "circle":
    case "idle":
    case "recover":
    case "feared":
      move();
      return { yaw: 0 };
    case "rise":
      sample("nvSeal", 0.3 + actor.st, 0.1, "rise");
      return { yaw: 0 };
    case "intro":
      play("nvPlanted", 0.25);
      return { yaw: 0 };
    case "seal": {
      const S = actor.seal;
      const roar = S?.kind === "roar";
      sample(roar ? "nvRoar" : "nvSeal", actor.st / (S?.dur ?? 1), 0.1, "seal" + (v.sealN ?? 0));
      return { yaw: 0 };
    }
    case "dash":
      if (actor.dashPhase === "wind") sample("nvDashWind", actor.st / NEVOA.dash.wind, 0.06, "dw" + (v.dashN ?? 0));
      else loco([["nvDash", 1]], Math.max(4, actor.speed), "nvDash");
      return { yaw: 0 };
    case "attack": {
      const m = actor.move;
      if (!m || !a.clip(m.clip)) return null;
      // três trechos: preparação → [impact], janela ativa → [impactEnd], recuperação → fim
      const imp = clipEvent(a, m.clip, "impact", 0.48), end = clipEvent(a, m.clip, "impactEnd", imp + 0.12);
      const hitEnd = m.hitEnd ?? m.hit + 0.1;
      const t = actor.moveT;
      const u = t <= m.hit ? (t / m.hit) * imp : t <= hitEnd ? imp + ((t - m.hit) / (hitEnd - m.hit)) * (end - imp) : end + ((t - hitEnd) / Math.max(1e-3, m.dur - hitEnd)) * (1 - end);
      sample(m.clip, u, 0.08, "atk" + v.swingN);
      let yaw = 0;
      if (m.clip === "nvSpinLow") yaw = -Math.PI * 2 * smooth(clamp((t - m.hit) / (hitEnd - m.hit), 0, 1));
      return { yaw };
    }
  }
  return null;
}

/** Recorte (brilho) do clone: azul-água pulsando. */
export function nevoaRim(v, actor, w) {
  if (!actor.F?.clone) return;
  const rim = v.a.inst.material.userData.rim?.value;
  if (!rim) return;
  const p = 0.55 + 0.25 * Math.sin(w.t * 5 + actor.id);
  rim.setRGB(0.25 * p, 0.75 * p, 1.3 * p);
}

export class NevoaView {
  constructor({ scene, fx, sound, callout, tint, project }) {
    Object.assign(this, { scene, fx, sound, callout, tint, project });
    this.fogBase = null;
    this.mistK = 0;
    this.waters = new Map();
    this.paths = new Map();
    this.windups = new Map(); // quem está preparando golpe na névoa: id → { t0, t1 }
    this.steps = []; // passos recentes: { x, z, t }
    this.t = 0;
    const mat = new T.MeshStandardMaterial({ color: 0x4aa3d8, emissive: 0x1d5e8a, emissiveIntensity: 0.6, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0.1, depthWrite: false });
    this.waterMat = mat;
    this.sphere = new T.SphereGeometry(1, 14, 10);
  }

  reset() {
    for (const m of this.waters.values()) this.scene.remove(m);
    for (const m of this.paths.values()) this.scene.remove(m.mesh);
    this.waters.clear();
    this.paths.clear();
    this.windups.clear();
    this.steps.length = 0;
  }

  // -------------------------------------------------------------------- água em voo
  makeWater(s) {
    const g = new T.Group();
    if (s.kind === "dragon") {
      // corpo em gomos que serpenteiam atrás da cabeça; cabeça com focinho e mandíbula
      for (let i = 0; i < 14; i++) {
        const m = new T.Mesh(this.sphere, this.waterMat);
        const r = i === 0 ? 0.55 : 0.48 - i * 0.022;
        m.scale.setScalar(r);
        g.add(m);
      }
      const snout = new T.Mesh(new T.ConeGeometry(0.32, 0.8, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), this.waterMat);
      g.children[0].add(snout);
      snout.scale.setScalar(1 / 0.55);
    } else {
      const wall = new T.Mesh(new T.CylinderGeometry(s.width * 0.62, s.width * 0.62, s.height + 0.25, 24, 1, true, -0.62, 1.24), this.waterMat);
      wall.rotation.y = Math.PI / 2;
      wall.position.set(0, (s.height + 0.25) / 2, -s.width * 0.5);
      g.add(wall);
    }
    this.scene.add(g);
    return g;
  }

  makePath(e) {
    // faixa no chão mostrando por onde a água vai passar (aparece na preparação)
    const geo = new T.PlaneGeometry(e.width, e.len).rotateX(-Math.PI / 2).translate(0, 0.04, e.len / 2);
    const mat = new T.MeshBasicMaterial({ color: 0x6fc8ff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(e.x, 0, e.z);
    mesh.rotation.y = e.yaw;
    this.scene.add(mesh);
    return { mesh, t: 0, live: true };
  }

  // -------------------------------------------------------------------- eventos
  event(e, w, views) {
    const fx = this.fx;
    const P = (x, y, z) => ({ x, y, z });
    switch (e.type) {
      case "nvIntro":
        fx.mist(e.x, 0.1, e.z, [0.8, 0.86, 0.9], 30, 1.6, 0.4, 1.0);
        this.callout(NEVOA.name, "#bfe4ff");
        return true;
      case "nvPhase2":
        fx.mist(e.x, 0.1, e.z, [0.78, 0.86, 0.92], 50, 2.6, 0.6, 1.3);
        fx.ring(e.x, e.z, 4.5, 0x9fd8ff, 0.7);
        fx.shake(0.5);
        this.tint("rgba(120,170,210,1)", 0.25, 0.4);
        this.callout("A névoa se adensa", "#9fd8ff");
        return true;
      case "nvSeal": {
        const v = views.get(e.who);
        if (v) v.sealN = (v.sealN ?? 0) + 1;
        fx.mist(e.x, 0.05, e.z, [0.7, 0.85, 0.95], 14, 0.9, 0.3, 0.6);
        return true;
      }
      case "nvMist":
        this.sound.play("nvMist");
        return true;
      case "nvMistEnd":
        return true;
      case "nvStep":
        this.steps.push({ x: e.x, z: e.z, t: this.t });
        fx.dust(e.x, 0, e.z, 4);
        fx.ring(e.x, e.z, 0.9, 0xcfe6ff, 0.5);
        this.sound.play("nvStep");
        return true;
      case "nvWindup":
        this.windups.set(e.who, { t0: w.t, t1: w.t + e.t });
        this.sound.play("nvWindup");
        return true;
      case "nvDashWind": {
        const v = views.get(e.who);
        if (v) v.dashN = (v.dashN ?? 0) + 1;
        fx.dust(e.x, 0, e.z, 8);
        this.sound.play("nvWindup", 0.6);
        return true;
      }
      case "nvDash":
        fx.dust(e.x, 0, e.z, 14);
        fx.ring(e.x, e.z, 1.6, 0xe8e8e8, 0.3);
        return true;
      case "nvSlam":
        fx.ring(e.x, e.z, e.r * 2, 0xfff0d0, 0.45);
        fx.ring(e.x, e.z, e.r, 0xffffff, 0.25);
        fx.dust(e.x, 0, e.z, 20);
        fx.glints.add(P(e.x, 0.4, e.z), 1.8);
        fx.shake(0.55);
        this.sound.play("nvSlam");
        return true;
      case "nvClone":
        this.splash(e.x, e.z, 1);
        return true;
      case "cloneBurst":
        if (e.kind === "sand") return false;
        this.splash(e.x, e.z, 1.6);
        fx.mist(e.x, 0.4, e.z, [0.75, 0.88, 1], 18, 0.8, 0.8, 0.7);
        this.windups.delete(e.who);
        return true;
      case "nvWaterAim":
        this.paths.set(e.who, this.makePath(e));
        fx.mist(e.x, 0.05, e.z, [0.5, 0.75, 0.95], 20, 1.0, 1.2, 0.6);
        return true;
      case "nvWater": {
        const path = this.paths.get(e.who);
        if (path) {
          this.paths.delete(e.who);
          path.id = e.id;
          this.paths.set("w" + e.id, path);
        }
        this.splash(e.x, e.z, 1.2);
        this.sound.play("water");
        return true;
      }
      case "nvWaterEnd": {
        this.splash(e.x, e.z, e.kind === "wave" ? 2 : 1.4);
        const path = this.paths.get("w" + e.id);
        if (path) path.live = false;
        return true;
      }
      case "nvWaterHit":
        this.splash(e.x, e.z, 1.3);
        return true;
      case "bossReward":
        this.callout("Recompensa: vida e foco restaurados", "#ffd27a");
        this.tint("rgba(255,210,120,1)", 0.25, 0.5);
        fx.ring(e.x, e.z, 3.5, 0xffd27a, 0.8);
        return true;
    }
    return false;
  }

  /** espirro de água (no lugar do sangue para o clone) */
  splash(x, z, k = 1, y = 0.6) {
    const fx = this.fx;
    fx.burst({ x, y, z }, [0.55, 0.8, 1], Math.round(26 * k), 0.07, 4.5 * k, 1.4);
    fx.burst({ x, y: y + 0.3, z }, [0.85, 0.95, 1], Math.round(12 * k), 0.05, 3 * k, 1.2);
    fx.ring(x, z, 1.2 * k, 0x8fd0ff, 0.4);
  }

  // -------------------------------------------------------------------- quadro
  frame(w, dt, views, camera) {
    this.t += dt;
    const scene = this.scene;
    // névoa: a neblina da arena fecha (perto/longe) e esfria a cor conforme a densidade
    if (scene.fog && !this.fogBase) this.fogBase = { near: scene.fog.near, far: scene.fog.far, color: scene.fog.color.clone() };
    const target = w?.mist?.k ?? 0;
    this.mistK += (target - this.mistK) * Math.min(1, dt * 4);
    if (this.fogBase) {
      const k = this.mistK;
      scene.fog.near = this.fogBase.near + (1.5 - this.fogBase.near) * k;
      scene.fog.far = this.fogBase.far + (11 - this.fogBase.far) * k;
      scene.fog.color.copy(this.fogBase.color).lerp(new T.Color(0xa9b4ba), k);
      if (scene.background?.isColor) {
        if (!this.bgBase) this.bgBase = scene.background.clone();
        scene.background.copy(this.bgBase).lerp(scene.fog.color, k);
      }
    }
    // fiapos de névoa passando em volta do jogador
    if (this.mistK > 0.2 && w?.player && Math.random() < this.mistK * 0.35) {
      const p = w.player, a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
      // bolos macios e translúcidos (mesmo sistema da névoa de sangue, sem borda dura)
      const g = 0.78 + Math.random() * 0.08;
      this.fx.gore.emit(p.x + Math.cos(a) * r, 0.3 + Math.random() * 1.4, p.z + Math.sin(a) * r, (Math.random() - 0.5) * 0.4, 0.02, (Math.random() - 0.5) * 0.4, 1.6 + Math.random(), 0.9 + Math.random() * 0.6, g, g * 1.03, g * 1.06, 0.3, -0.01, 0.4);
    }
    // água em voo
    const seen = new Set();
    for (const s of w?.waters ?? []) {
      seen.add(s.id);
      let g = this.waters.get(s.id);
      if (!g) this.waters.set(s.id, (g = this.makeWater(s)));
      g.position.set(s.x, 0, s.z);
      g.rotation.y = s.yaw;
      if (s.kind === "dragon") {
        g.children.forEach((m, i) => {
          const back = i * 0.42;
          const ph = s.t * 9 - i * 0.6;
          m.position.set(Math.sin(ph) * 0.35 * Math.min(1, i / 3), 1.15 + Math.sin(ph * 0.7) * 0.25 - i * 0.02, -Math.min(back, s.travel));
        });
        if (Math.random() < 0.9) this.fx.burst({ x: s.x, y: 1.1, z: s.z }, [0.6, 0.85, 1], 2, 0.06, 1.8, 1.2);
      } else {
        g.scale.set(1, 0.85 + 0.15 * Math.sin(s.t * 12), 1);
        if (Math.random() < 0.9) {
          const lat = (Math.random() - 0.5) * s.width;
          this.fx.burst({ x: s.x + Math.cos(s.yaw) * lat, y: s.height, z: s.z - Math.sin(s.yaw) * lat }, [0.85, 0.95, 1], 2, 0.06, 2, 1.4);
        }
      }
    }
    for (const [id, g] of this.waters)
      if (!seen.has(id)) {
        this.scene.remove(g);
        this.waters.delete(id);
      }
    // trajetórias no chão: acendem na preparação, pulsam, apagam quando a água acaba
    for (const [key, p] of this.paths) {
      p.t += dt;
      // água que já não existe (ou que nunca saiu: selo interrompido) apaga a faixa
      if (p.live && ((p.id !== undefined && !seen.has(p.id)) || (p.id === undefined && p.t > 2.5))) p.live = false;
      const on = p.live ? Math.min(1, p.t / 0.25) : Math.max(0, 1 - (p.t - (p.deadT ??= p.t)) / 0.3);
      p.mesh.material.opacity = on * (0.11 + 0.06 * Math.sin(p.t * 14));
      if (!p.live && on <= 0) {
        this.scene.remove(p.mesh);
        this.paths.delete(key);
      }
    }
    // preparações que acabaram
    for (const [id, wu] of this.windups) if (!w || w.t > wu.t1 + 0.05) this.windups.delete(id);
    this.steps = this.steps.filter((s) => this.t - s.t < 0.6);
    void views;
    void camera;
  }

  /** avisos desenhados por cima (não somem na névoa): brilho da preparação e marcas dos passos */
  overlay(c, w, views, S) {
    if (!w) return;
    for (const [id, wu] of this.windups) {
      const v = views.get(id);
      const e = w.actors.find((a) => a.id === id);
      if (!v || !e || !e.alive || !v.weapon) continue;
      v.weapon.updateMatrixWorld(true);
      const tip = new T.Vector3(0, 1.1, 0).applyMatrix4(v.weapon.matrixWorld);
      const q = this.project(tip.x, tip.y, tip.z);
      if (!q) continue;
      const k = clamp((w.t - wu.t0) / Math.max(0.05, wu.t1 - wu.t0), 0, 1);
      const r = (14 + 30 * k) * S * (0.85 + 0.15 * Math.sin(w.t * 30));
      c.save();
      c.globalCompositeOperation = "lighter";
      c.strokeStyle = `rgba(220,240,255,${0.5 + 0.5 * k})`;
      c.lineWidth = 2.5 * S;
      c.beginPath();
      c.moveTo(q.x - r, q.y);
      c.lineTo(q.x + r, q.y);
      c.moveTo(q.x, q.y - r * 0.7);
      c.lineTo(q.x, q.y + r * 0.7);
      c.stroke();
      c.restore();
    }
    // passos na névoa: meia-lua fraca onde o pé bateu (ou na borda da tela, apontando)
    for (const s of this.steps) {
      const k = 1 - (this.t - s.t) / 0.6;
      const q = this.project(s.x, 0.1, s.z);
      const W = c.canvas.width, H = c.canvas.height;
      c.save();
      c.strokeStyle = `rgba(210,230,255,${0.55 * k})`;
      c.lineWidth = 2 * S;
      if (q && q.x > 0 && q.x < W && q.y > 0 && q.y < H) {
        c.beginPath();
        c.ellipse(q.x, q.y, 16 * S, 6 * S, 0, 0, Math.PI * 2);
        c.stroke();
      } else {
        // fora da tela: seta na borda na direção do passo (atrás da câmera = embaixo)
        const cx = W / 2, cy = H / 2;
        const ang = q ? Math.atan2(q.y - cy, q.x - cx) : Math.PI / 2;
        const R = Math.min(W, H) * 0.42;
        const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R;
        c.translate(x, y);
        c.rotate(ang);
        c.fillStyle = `rgba(210,230,255,${0.6 * k})`;
        c.beginPath();
        c.moveTo(14 * S, 0);
        c.lineTo(-6 * S, -9 * S);
        c.lineTo(-6 * S, 9 * S);
        c.fill();
      }
      c.restore();
    }
  }
}

export { WATER };
