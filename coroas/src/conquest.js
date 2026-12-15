import { purse } from "./legacy.js";
export const hallHP = 1750;
import { dist } from "./world.js";
import { gainXP } from "./heroes.js";
import { VARKOR } from "./config/melhorias.js";
export const plaza = { x: 0, z: 0 };
export const warTime = 1500,
  captureTime = 25;
export const escalation = (s) =>
  s.time < warTime ? 0 : Math.min(5, 1 + Math.floor((s.time - warTime) / 120));
export const newFort = () => ({
  owner: -1,
  challenger: -1,
  progress: 0,
  contested: false,
  next: 0,
});
export function reserve(w, s, f, opening) {
  const danger = Object.values(f.intel || {}).some(
    (q) => q.until > s.time && dist(q, w.towns[f.id]) < 46,
  );
  if (danger) return 7;
  if (s.time >= warTime) return 9;
  if (f.stock[1] < 65 || f.plan === 0) return 11;
  if (f.plan === 2) return s.time < opening ? 9 : 8;
  return s.time < opening - 45 ? 10 : 9;
}
export function siegeFactor(s, f) {
  const bonus = Math.max(
    f.heart > s.time ? VARKOR.cercoCoracao : 0,
    s.fort?.owner === f.id ? 0.25 : 0,
  );
  return 1 + bonus + escalation(s) * 0.35;
}
export function advanceFort(s, dt, note, award) {
  const b = s.fort;
  if (b.owner >= 0 && s.teams[b.owner].dead) Object.assign(b, newFort());
  const n = [0, 0, 0];
  for (const u of s.units)
    if (u.hp > 0 && u.kind !== "w" && dist(u, plaza) <= 14) n[u.team]++;
  b.contested = n.filter(Boolean).length > 1;
  const candidate = b.contested ? -1 : n.findIndex((v) => v >= 3);
  if (candidate >= 0) {
    const f = s.teams[candidate];
    f.dom += dt;
    if (f.dom >= 30) award(s, f.id, "Sentinela do centro");
  }
  if (candidate < 0 || candidate === b.owner) {
    b.progress = Math.max(0, b.progress - dt);
    if (!b.progress) b.challenger = -1;
  } else {
    if (candidate !== b.challenger) {
      b.challenger = candidate;
      b.progress = 0;
    }
    b.progress += dt;
    if (b.progress >= captureTime) {
      b.owner = candidate;
      b.progress = 0;
      b.challenger = -1;
      b.next = s.time + 60;
      const f = s.teams[candidate];
      f.captures = (f.captures || 0) + 1;
      const h = s.units.find(
        (u) =>
          u.team === candidate && u.kind === "hero" && dist(u, plaza) <= 14,
      );
      if (h) {
        gainXP(s, h, 20, note);
        purse(f, 30, s, h);
      }
      note(s, -1, f.name + " conquistou a Fortaleza Imperial", plaza);
    }
  }
  if (b.owner >= 0 && s.time >= b.next && !b.contested && b.challenger === -1) {
    const f = s.teams[b.owner];
    f.stock[1] += 25;
    f.stock[2] += 20;
    b.next = s.time + 60;
    note(s, f.id, "Fortaleza • +25 alimentos e +20 ouro", plaza);
  }
}
