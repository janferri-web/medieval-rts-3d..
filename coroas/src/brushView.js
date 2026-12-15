import { halfWidth, halfLength, fieldPoint, fieldsFor } from "./groves.js";
import { trigger, brushAt, concealment } from "./ambush.js";

export function drawBrush(ctx, s, project, vision, aiming, manual) {
  ctx.save();
  for (const b of fieldsFor(s)) {
    const p = project(b, 1);
    if (!p.visible) continue;
    const group = s.units.filter(
      (u) => u.team === s.player && u.ambush?.id === b.id,
    );
    const ready = group.filter((u) => u.ambush.ready).length;
    const spotted = s.units.some(
      (u) =>
        u.team !== s.player &&
        concealment(u, s.time, fieldsFor(s)) === b &&
        vision.visible(u),
    );
    const present = s.units.filter(
      (u) =>
        u.team === s.player && u.kind !== "w" && brushAt(u, fieldsFor(s)) === b,
    );
    const exposed = present.filter((u) => u.exposedUntil > s.time);
    const seconds = Math.ceil(
      Math.max(0, ...exposed.map((u) => u.exposedUntil - s.time)),
    );
    const warded = s.wards.some(
      (p) =>
        p.team === s.player &&
        p.until > s.time &&
        brushAt(p, fieldsFor(s)) === b,
    );
    if (!group.length && !aiming && !spotted && !present.length && !warded)
      continue;
    const autoZone = aiming ? !manual : group.some((u) => !u.ambush.manual);
    let bottom = p.z;
    for (const r of autoZone ? [halfLength, trigger] : [halfLength]) {
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const a = (i * Math.PI) / 24,
          q = project(
            r === trigger
              ? { x: b.x + r * Math.cos(a), z: b.z + r * Math.sin(a) }
              : fieldPoint(
                  b,
                  halfWidth * Math.cos(a),
                  halfLength * Math.sin(a),
                ),
            0.22,
          );
        if (r === halfLength) bottom = Math.max(bottom, q.z);
        if (!i) ctx.moveTo(q.x, q.z);
        else ctx.lineTo(q.x, q.z);
      }
      ctx.setLineDash(r === halfLength ? [] : [5, 6]);
      ctx.strokeStyle =
        spotted || seconds
          ? "#ff9b65"
          : r === halfLength
            ? "#b2ef98"
            : "#ffe09ebf";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    const text = spotted
      ? "Rivais no capim"
      : seconds
        ? exposed.length +
          (exposed.length === 1 ? " exposto" : " expostos") +
          " · " +
          seconds +
          " s"
        : ready
          ? ready +
            (group.some((u) => u.ambush.manual)
              ? " aguardando sinal"
              : " · automático")
          : group.length
            ? "A caminho"
            : aiming
              ? manual
                ? "Ao meu sinal"
                : "Emboscar"
              : present.length
                ? present.length + " sob cobertura"
                : "Capim vigiado";
    const tag = {
      x: p.x,
      z: aiming && !group.length && !present.length ? p.z : bottom + 6,
    };
    const width = ctx.measureText(text).width + 20;
    ctx.fillStyle = spotted || seconds ? "#551e12ed" : "#102e23ed";
    ctx.beginPath();
    ctx.roundRect(tag.x - width / 2, tag.z - 12, width, 22, 6);
    ctx.fill();
    ctx.fillStyle = spotted || seconds ? "#ffdbad" : "#d6ffb5";
    ctx.fillText(text, tag.x, tag.z + 4);
  }
  ctx.restore();
}
export function brushMap(mc, s, vision, aiming) {
  mc.save();
  for (const b of fieldsFor(s)) {
    const own = s.units.some(
      (u) => u.team === s.player && u.ambush?.id === b.id,
    );
    if (!aiming && !own && !vision.seen(b)) continue;
    const x = 160 + b.x / 2,
      y = 160 + b.z / 2,
      r = aiming ? 8 : 5;
    mc.strokeStyle = own ? "#ffdc73" : "#b5ef85";
    mc.fillStyle = aiming ? "#274d2c" : "#498451";
    mc.lineWidth = aiming ? 2 : 1.3;
    mc.beginPath();
    if (aiming) mc.arc(x, y, r, 0, Math.PI * 2);
    else
      mc.ellipse(
        x,
        y,
        halfWidth / 2,
        halfLength / 2,
        Math.atan2(b.nz, b.nx),
        0,
        Math.PI * 2,
      );
    mc.fill();
    mc.stroke();
    if (aiming) {
      mc.beginPath();
      for (const i of [-1, 0, 1]) {
        mc.moveTo(x, y + 4);
        mc.lineTo(x + i * 4, y - (i ? 1 : 5));
      }
      mc.stroke();
    }
  }
  mc.restore();
}
