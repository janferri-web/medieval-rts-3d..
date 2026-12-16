// Deslocamentos visuais curtos. A colisão e os relógios continuam em beasts.js.
const sat = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => sat(t) ** 2 * (3 - 2 * sat(t));
function offset(root, w, angle, amount) {
  const p = root.position;
  const q = {
    x: p.x + Math.sin(angle) * amount,
    z: p.z + Math.cos(angle) * amount,
  };
  if (!w.free(q.x, q.z) || !w.clearLine(p, q)) return;
  p.set(q.x, w.h(q.x, q.z), q.z);
}
export function attackMotion(root, g, t, w) {
  if (g.hp <= 0 || g.windup == null) return;
  const age = t - g.bite;
  if (g.action === "charge") {
    const a = g.attack;
    if (!a || t < a.at - 0.25) return;
    // Antecipar o deslocamento por fração do passo até o instante da colisão.
    const segment = Math.min(3.5, a.remaining);
    const q = {
      x: g.x + Math.sin(a.angle) * segment,
      z: g.z + Math.cos(a.angle) * segment,
    };
    if (w.free(q.x, q.z) && w.clearLine(g, q))
      offset(
        root,
        w,
        a.angle,
        segment * sat((t - (a.tick ?? a.at - 0.25)) * 4),
      );
    return;
  }
  if (age < 0 || age > g.windup + 0.52) return;
  const progress = age / g.windup;
  const hit =
    ease((progress - 0.53) / 0.47) * (1 - ease((age - g.windup) / 0.52));
  const back = ease(progress / 0.45) * (1 - ease((progress - 0.45) / 0.4));
  const wolf = g.kind === "wolf",
    bear = g.kind === "bear";
  const length = wolf ? 1.55 : bear ? 3.05 : g.kind === "boar" ? 2.7 : 2.9;
  const distance = Math.max(0, Math.min(wolf ? 1.27 : 0.93, g.reach - length));
  offset(root, w, g.angle, distance * hit - (wolf ? 0.23 : 0.13) * back);
  if (wolf)
    root.position.y += 0.19 * Math.sin(Math.PI * sat((progress - 0.43) / 0.72));
}
export function hitMotion(root, u, t, w) {
  const h = u.beastImpact;
  if (!h || h.at !== u.hurt || u.hp <= 0 || u.roll || u.tower != null) return;
  const age = t - h.at;
  if (age < 0 || age > 0.45) return;
  const power = h.block ? 0.19 : 1;
  const hit = power * ease(age / 0.095) * (1 - ease((age - 0.095) / 0.355));
  const push =
    { charge: 0.72, slam: 0.58, swipe: 0.48, bite: 0.29, dragon: 0.6 }[
      h.action
    ] ?? 0.28;
  offset(root, w, h.angle, push * hit);
  if (h.action === "slam" || h.action === "charge")
    root.position.y += 0.16 * power * Math.sin(Math.PI * sat(age / 0.31));
}

// Faíscas curtas na face do escudo e poeira nos pés no instante do contato.
export function contactFx(ctx, project, u, t) {
  const h = u.beastImpact;
  if (!h || h.at !== u.hurt) return;
  const age = t - h.at;
  if (age < 0 || age > 0.34) return;
  const f = age / 0.34;
  const x = u.x - 0.48 * Math.sin(h.angle),
    z = u.z - 0.48 * Math.cos(h.angle);
  const height = h.action === "slam" ? 0.24 : h.action === "bite" ? 1.15 : 1.63;
  const p = project({ x, z }, height);
  if (!p.visible) return;
  const q = project(
    { x: x + Math.sin(h.angle), z: z + Math.cos(h.angle) },
    height,
  );
  const heading = Math.atan2(q.z - p.z, q.x - p.x);
  const scale = Math.min(25, Math.max(9, Math.hypot(q.x - p.x, q.z - p.z)));
  ctx.save();
  ctx.translate(p.x, p.z);
  ctx.globalAlpha = 1 - f;
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (let i = 0; i < 10; i++) {
    const a = heading + Math.sin(i * 37 + u.id) * (h.block ? 2.8 : 1.75);
    const r = scale * (0.32 + f * (1.6 + 0.62 * Math.sin(i * 31)));
    const dx = Math.cos(a) * r,
      dy = Math.sin(a) * r + scale * f * (f * 1.8 - 1.2);
    ctx.strokeStyle = h.block
      ? i % 2
        ? "#a7cfff"
        : "#fffadd"
      : i % 3
        ? "#e8a04c"
        : "#fff3bf";
    ctx.lineWidth = 0.9 + (i % 3) * 0.37;
    ctx.beginPath();
    ctx.moveTo(dx * 0.66, dy * 0.66);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }
  ctx.restore();
}
