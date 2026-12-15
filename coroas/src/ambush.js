import { dist } from "./world.js";

import { brush, fieldPoint, contains, fieldsFor } from "./groves.js";
export { brush };
export const trigger = 13,
  exposedSeconds = 3;

// Duas fileiras paralelas à estrada, com espaço para montarias.
const slots = [
  [-1.6, 0],
  [1.6, 0],
  [-1.6, -3.4],
  [1.6, -3.4],
  [-1.6, 3.4],
  [1.6, 3.4],
];
export function brushAt(p, fields) {
  for (const b of fields) if (contains(b, p)) return b;
}
export function ambushSlot(b, slot) {
  return fieldPoint(b, ...slots[slot]);
}
export function concealment(u, time, fields) {
  if (
    !(u.team >= 0) ||
    !u.kind ||
    u.kind === "w" ||
    u.hp <= 0 ||
    u.exposedUntil > time
  )
    return;
  return brushAt(u, fields);
}
export function expose(s, u) {
  u.exposedUntil = s.time + exposedSeconds;
}
export function leaveBrush(u) {
  if (!u.ambush) return;
  delete u.ambush;
  u.withdraw = false;
  u.dest = u.wp = null;
}
export function setAmbush(
  w,
  s,
  f,
  list,
  b,
  command,
  auto = false,
  manual = false,
) {
  if (!b || !fieldsFor(s).includes(b) || f.dead || s.winner != null) return 0;
  const chosen = new Set(list);
  const used = new Set(
    s.units
      .filter((u) => u.hp > 0 && u.team === f.id && u.ambush?.id === b.id)
      .map((u) => u.ambush.slot),
  );
  const group = s.units
    .filter(
      (u) =>
        chosen.has(u) &&
        u.team === f.id &&
        u.hp > 0 &&
        !u.train &&
        u.kind !== "w" &&
        u.ambush?.id !== b.id,
    )
    .sort((a, c) => dist(a, b) - dist(c, b));
  let count = 0;
  for (let slot = 0; slot < slots.length && count < group.length; slot++) {
    if (used.has(slot)) continue;
    const u = group[count++];
    command(w, [u], ambushSlot(b, slot));
    u.withdraw = true;
    u.ambush = { id: b.id, slot, auto, manual, ordered: s.time };
  }
  return count;
}

// Processa os grupos antes das decisões dos três reinos. Um batedor pode
// descobrir a posição antes do disparo, sem dar visão aos outros rivais.
export function intercept(s, u, target) {
  leaveBrush(u);
  if (target) u.intercept = { id: target.id, until: s.time + 3 };
}
export function updateAmbush(s, note, visionFor) {
  const groups = new Map();
  for (const u of s.units) {
    const a = u.ambush;
    if (!a || u.hp <= 0) continue;
    const b = brush[a.id];
    if (
      !b ||
      !s.fieldIds.includes(b.id) ||
      (a.auto && (s.time - a.ordered > 75 || s.time - a.arrived > 26))
    ) {
      leaveBrush(u);
      continue;
    }
    if (u.dest) continue;
    if (!contains(b, u)) {
      leaveBrush(u);
      continue;
    }
    a.arrived ??= s.time;
    const key = u.team * brush.length + a.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(u);
    a.ready = true;
  }
  for (const group of groups.values()) {
    const first = group[0],
      b = brush[first.ambush.id],
      f = s.teams[first.team];
    const hit = group.some((u) => u.hurt >= u.ambush.arrived);
    const automatic = group.filter((u) => !u.ambush.manual);
    let nearby;
    if (automatic.length) {
      const visible = visionFor(f.id);
      let nearest = Infinity;
      for (const u of s.units) {
        if (u.team === f.id || u.hp <= 0 || u.kind === "w") continue;
        const d = dist(u, b);
        if (d <= trigger && d < nearest && visible(u)) {
          nearest = d;
          nearby = u;
        }
      }
    }
    if (!hit && !nearby) {
      if (!group.some((u) => u.ambush.reported))
        note(s, f.id, "Emboscada pronta • ver local", b);
      for (const u of group) u.ambush.reported = true;
      continue;
    }
    for (const u of hit ? group : automatic) intercept(s, u, nearby);
    if (nearby) {
      f.intercepts = (f.intercepts || 0) + 1;
      note(s, f.id, "Emboscada iniciada!", b);
      note(s, nearby.team, "Tropas em emboscada!", b);
    } else note(s, f.id, "Posição sob ataque • tropas em combate", b);
  }
}
