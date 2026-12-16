import { combatUnits } from "./pirates.js";
import { dist } from "./world.js";
import { inSight, sources } from "./sight.js";
import { level, heroRules } from "./legacy.js";
import { is } from "./specialization.js";
import { ESPECIALIZACAO as E } from "./config/melhorias.js";

export function freeLanding(w, s, h, q) {
  const g = s.events[6]?.guard;
  return (
    w.free(q.x, q.z) &&
    w.clearLine(h, q) &&
    (!(g?.hp > 0) || dist(g, q) > 4) &&
    !s.units.some((u) => u !== h && u.hp > 0 && dist(u, q) < 1.3)
  );
}
export function tidePoint(w, s, h, point) {
  const angle = Math.atan2(h.x - point.x, h.z - point.z);
  for (const r of [0, 1.8, 2.5, 3.2]) {
    for (let i = 0; i < (r ? 12 : 1); i++) {
      const a = angle + (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI) / 6;
      const p = { x: point.x + r * Math.sin(a), z: point.z + r * Math.cos(a) };
      if (dist(p, h) <= 16.01 && dist(p, h) > 1 && freeLanding(w, s, h, p))
        return p;
    }
  }
}
export function summon(s, h, fx) {
  const f = s.teams[h.team];
  s.tide = {
    id: -15,
    kind: "hero",
    water: true,
    hp: 1,
    team: h.team,
    master: h.id,
    born: s.time,
    until: s.time + (fx.evolved ? 11 : 9) + (is(f, 0, 1) ? E.clonesDuracao : 0),
    angle: h.angle,
    mode: "idle",
    hit: -100,
    hurt: -100,
    next: s.time + 0.25,
    damage:
      fx.damage *
      (1 + 0.025 * (level(f) - 1)) *
      (is(f, 0, 1) ? E.clonesDano : 1),
    ...fx.landing,
  };
}
// A cópia é uma técnica temporária, sem população, visão, conquista ou recompensa própria.
export function tideStep(w, s, move, impact) {
  const u = s.tide;
  if (!u) return;
  const h = s.units.find((t) => t.id === u.master && t.hp > 0);
  if (!h || !heroRules(s.teams[u.team]) || s.time >= u.until) {
    s.splash = { x: u.x, z: u.z, at: s.time };
    delete s.tide;
    return;
  }
  u.prevX = u.x;
  u.prevZ = u.z;
  const lights = sources(s, h.team);
  const targets = combatUnits(s).filter(
    (t) =>
      t.team !== u.team &&
      t.hp > 0 &&
      t.kind !== "w" &&
      dist(h, t) <= 16 &&
      dist(u, t) < 21 &&
      inSight(lights, t),
  );
  if (u.swingAt != null) {
    if (s.time < u.swingAt) return;
    delete u.swingAt;
    const t = targets.find((t) => t.id === u.victim);
    if (t && dist(u, t) < 4 && w.clearLine(u, t))
      impact(t, {
        d: u.damage,
        from: h.id,
        team: u.team,
        target: t.id,
        magic: true,
      });
  }
  u.mode = "idle";
  const target = targets
    .filter((t) => t.hp > 0)
    .sort((a, b) => dist(u, a) - dist(u, b))[0];
  const lead = target || h;
  if (target && dist(u, target) <= 3.1 && w.clearLine(u, target)) {
    u.angle = Math.atan2(target.x - u.x, target.z - u.z);
    if (s.time >= u.next) {
      u.swing = (u.swing || 0) + 1;
      u.hit = s.time;
      u.contact = u.swingAt = s.time + 0.5;
      u.victim = target.id;
      u.next = s.time + 1.5;
      u.mode = "attack";
    }
  } else if (target || dist(u, h) > 4) {
    u.mode = "walk";
    u.wp = null;
    move(w, u, lead, 6.8);
    const g = s.events[6]?.guard;
    if (
      !w.free(u.x, u.z) ||
      !w.clearLine({ x: u.prevX, z: u.prevZ }, u) ||
      (g?.hp > 0 && dist(g, u) < 4)
    ) {
      u.x = u.prevX;
      u.z = u.prevZ;
      u.wp = null;
      u.mode = "idle";
    }
  }
}
