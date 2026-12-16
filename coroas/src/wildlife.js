import { attackMotion } from "./animals/Contact.js";
import * as T from "three";
import { SheepRenderer } from "./animals/SheepRenderer";
import { Wolf3D, loadWolfModel } from "./animals/WolfModel";
import { encounters, names, isZone, creatureType } from "./game";
import { CRIATURAS } from "./config/melhorias.js";
import { BeastRig, loadHerd } from "./animals/BeastRig.js";
const glyphs = [
  "M-6 -12H6M-4 -12V-4Q-16 7 -6 11H6Q16 7 4 -4V-12M-8 3H8",
  "M-9 -12H9M-9 12H9M-7 -12C-7 0 7 0 7 12H-7C-7 0 7 0 7 -12Z",
  "M-11 7L5 -10L11 -2L-8 11ZM-1 -3L4 2M-5 1L0 6M4 -12L13 -2",
].map((d) => new Path2D(d));
export async function wildlife(w, scene, camera, project, ctx, vision, gl) {
  const [, models] = await Promise.all([
    loadWolfModel("lobo", 3),
    loadHerd(gl),
  ]);
  const sheep = new SheepRenderer(),
    beasts = new Map();
  scene.add(sheep.group);
  const herd = w.sites
    .filter((b) => b.type === "lavoura")
    .flatMap((b) =>
      b.slots
        .filter((p, i) => i >= 4 && i % 4 === 0)
        .slice(0, 5)
        .map((p, i) => ({
          ...p,
          y: w.h(p.x, p.z),
          scale: 1.34,
          yaw: i * 3.6,
          pitch: 0,
          roll: 0,
          clipA: "graze",
          clipB: "look",
          timeA: i,
          timeB: i,
          mixB: 0,
          wool: 1,
          tint: new T.Color(0xfff4dc),
          darkFace: i % 2,
        })),
    );
  let session;
  return (s, dt, t, intro) => {
    if (session !== s) {
      for (const wolf of beasts.values()) {
        scene.remove(wolf.root);
        wolf.mesh.skeleton.dispose();
      }
      beasts.clear();
      session = s;
    }
    for (const [i, h] of herd.entries()) {
      h.timeA += dt;
      h.timeB += dt;
      h.mixB = 0.5 + 0.5 * Math.sin(h.timeA * 0.67 + i);
    }
    sheep.update(
      herd.filter(
        (h) =>
          (intro || vision.visible(h)) &&
          !s.units.some(
            (u) => Math.abs(u.x - h.x) < 1.2 && Math.abs(u.z - h.z) < 1.2,
          ),
      ),
      camera,
    );
    for (const e of s.events || []) {
      if (e.index === 6) continue;
      const g = e.guard,
        k = creatureType(e);
      let rig = beasts.get(e.index);
      if (rig && rig.guard !== g) {
        scene.remove(rig.root);
        rig.mesh.skeleton.dispose();
        beasts.delete(e.index);
        rig = null;
      }
      if (rig) rig.root.visible = false;
      if (intro) continue;
      if (isZone(e) && !(g?.hp > 0) && vision.visible(e)) {
        const p = project(e, 1);
        if (p.visible) zoneLabel(ctx, p, e, s);
      }
      if (!g || !(g.hp > 0 || t - g.since < 1.7) || !vision.visible(g))
        continue;
      const p = project(g, 1.5);
      if (!p.visible) continue;
      const wolf = k.modelo === "wolf";
      if (!rig) {
        rig = wolf
          ? new Wolf3D(0)
          : new BeastRig(models.get(k.modelo), k.modelo);
        rig.guard = g;
        rig.root.scale.multiplyScalar(k.escala);
        rig.root.rotation.y = g.angle;
        scene.add(rig.root);
        beasts.set(e.index, rig);
      }
      const r = rig.root;
      r.visible = true;
      const charging =
        g.action === "charge" &&
        (g.attack ? t >= g.attack.at - 0.25 : g.impact === s.time);
      const alpha =
        g.hp <= 0 || charging ? 1 : T.MathUtils.clamp((t - s.time) * 4, 0, 1);
      const dx = g.x - (g.prevX ?? g.x),
        dz = g.z - (g.prevZ ?? g.z);
      const x = g.x - (1 - alpha) * dx,
        z = g.z - (1 - alpha) * dz;
      r.position.set(x, w.h(x, z), z);
      attackMotion(r, g, t, w);
      const diff = g.angle - r.rotation.y;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      const step = T.MathUtils.clamp(dt, 0, 0.09);
      r.rotation.y += turn * (1 - Math.exp(-step * 15));
      const speed =
        g.hp > 0 ? (charging && g.attack ? 14 : 4 * Math.hypot(dx, dz)) : 0;
      if (wolf) {
        if (g.hp <= 0 && !rig.dead) rig.die();
        const age = t - g.bite;
        if (
          g.bite !== rig.last &&
          age >= k.preparo - Wolf3D.BITE_IMPACT &&
          age < k.preparo
        ) {
          rig.bite();
          rig.last = g.bite;
        }
        if (g.hurt !== rig.hurt && t - g.hurt < 0.3) {
          rig.react();
          rig.hurt = g.hurt;
        }
        rig.pose =
          g.prey != null || g.warning != null
            ? "growl"
            : speed > 0.2
              ? "alert"
              : "stand";
        rig.setLod(r.position.distanceTo(camera.position));
        rig.update(step, speed, turn * 6, w.h);
      } else rig.update(g, t, step, speed, turn * 6, w);
      if (g.hp <= 0) continue;
      signals(ctx, project, g, k, t, r.position);
      const base = project(r.position, 0);
      ctx.save();
      ctx.translate(base.x, base.z + 17);
      ctx.textAlign = "center";
      ctx.font = "bold 11px system-ui";
      ctx.textBaseline = "middle";
      const fight = g.prey != null || t - g.hurt < 3;
      const title = (g.attack ? "!  " : g.warning != null ? "⚠ " : "") + k.nome;
      const width = Math.max(88, ctx.measureText(title).width + 16);
      ctx.fillStyle = "#0b171ceb";
      ctx.beginPath();
      ctx.roundRect(-width / 2, -10, width, 29, 6);
      ctx.fill();
      ctx.fillStyle = g.attack
        ? "#ff9967"
        : g.warning != null
          ? "#ffc35a"
          : "#ffebc6";
      ctx.fillText(title, 0, -2);
      if (fight) {
        ctx.fillStyle = "#602e26";
        ctx.fillRect(-width / 2 + 7, 8, width - 14, 5);
        ctx.fillStyle = t - g.hurt < 0.16 ? "#fff7d2" : "#ff9662";
        ctx.fillRect(-width / 2 + 7, 8, ((width - 14) * g.hp) / g.max, 5);
      } else {
        ctx.fillStyle = "#e8c274";
        ctx.font = "10px system-ui";
        ctx.fillText(
          g.warning != null ? "Em alerta" : k.xp + " XP · " + k.ouro + " ouro",
          0,
          11,
        );
      }
      ctx.restore();
    }
  };
}

function zoneLabel(ctx, p, e, s) {
  ctx.save();
  ctx.translate(p.x, p.z);
  ctx.textAlign = "center";
  ctx.fillStyle = "#0b1c24ed";
  ctx.beginPath();
  ctx.roundRect(-76, -19, 152, 38, 9);
  ctx.fill();
  ctx.save();
  ctx.translate(-55, 0);
  ctx.strokeStyle = "#f5cc73";
  ctx.lineWidth = 1.8;
  ctx.stroke(glyphs[e.index]);
  ctx.restore();
  ctx.font = "bold 12px system-ui";
  ctx.fillStyle = "#ffe7ba";
  ctx.fillText(encounters[e.index][0], 13, -3);
  ctx.fillStyle = "#92e5c2";
  ctx.font = "11px system-ui";
  ctx.fillText(
    e.owner >= 0
      ? names[e.owner] +
          " · " +
          Math.max(0, Math.ceil((e.returnAt - s.time) / 60)) +
          " min"
      : e.claim
        ? "Ocupando · " +
          Math.floor((e.claim * 100) / CRIATURAS.zona.captura) +
          "%"
        : "Livre · ocupe 6 s",
    13,
    12,
  );
  ctx.restore();
}

// Rastros no chão durante o preparo. O rumo da investida já está comprometido.
function signals(ctx, project, g, k, t, pos) {
  const a = g.attack,
    age = t - g.impact;
  const point = (angle, d, side, y) =>
    project(
      {
        x: pos.x + Math.sin(angle) * d + Math.cos(angle) * side,
        z: pos.z + Math.cos(angle) * d - Math.sin(angle) * side,
      },
      y,
    );
  ctx.save();
  if (a?.kind === "charge" && t < a.at - 0.25) {
    ctx.globalAlpha = 0.8 - 0.62 * (a.at - t);
    ctx.strokeStyle = "#ffb86f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const side of [-1.45, 1.45]) {
      for (let d = 2; d < a.remaining + 2.4; d += 1.4) {
        const p = point(a.angle, d, side, 0.22),
          q = point(a.angle, d + 0.85, side, 0.22);
        ctx.moveTo(p.x, p.z);
        ctx.lineTo(q.x, q.z);
      }
    }
    ctx.stroke();
  }
  const slam = g.action === "slam",
    swipe = g.action === "swipe";
  if (age >= 0 && age < 0.42) {
    const f = age / 0.42;
    ctx.globalAlpha = (1 - f) * 0.9;
    if (swipe) {
      ctx.lineCap = "round";
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffdfad";
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const p = point(
            g.angle + (g.side ?? 1) * (0.75 - 1.6 * f - i * 0.105),
            3.5 + j * 0.33,
            0,
            1.8 - 0.7 * f,
          );
          ctx.lineTo(p.x, p.z);
        }
        ctx.stroke();
      }
    }
    for (let i = 0; i < (slam ? 26 : 9); i++) {
      const a = g.angle + (slam ? i * 2.4 : Math.sin(i * 4) * 0.65);
      const p = point(
        a,
        (slam ? k.alcance : 2.8) *
          (0.5 + 0.5 * Math.sin(i * 71) * f + 0.38 * f),
        0,
        0.25 + (1 - f) * f * (i % 6),
      );
      ctx.fillStyle = i % 2 ? "#ffc570" : "#bd9873";
      ctx.beginPath();
      ctx.arc(p.x, p.z, (1 + (i % 3)) * (1 - f * 0.6), 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  if (t - g.hurt < 0.55 && g.lastDamage > 0) {
    const p = project(pos, 3.4 + (t - g.hurt) * 2);
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff1be";
    ctx.font = "bold 14px system-ui";
    ctx.globalAlpha = Math.min(1, (0.55 - (t - g.hurt)) * 4);
    ctx.shadowColor = "#241717";
    ctx.shadowBlur = 3;
    ctx.fillText("−" + Math.round(g.lastDamage), p.x, p.z);
  }
  ctx.restore();
}
