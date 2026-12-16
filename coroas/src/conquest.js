export const hallHP = 1750;
import { dist } from "./world.js";
import { VARKOR, GUERRA } from "./config/melhorias.js";
export const warTime = 1500;
export const escalation = (s) =>
  s.time < warTime ? 0 : Math.min(5, 1 + Math.floor((s.time - warTime) / 120));
export function reserve(w, s, f, opening) {
  // 2.0 • Acampamento de guerra: a economia sobra, os civis viram tropa.
  if (s.war && !f.imperial) return GUERRA.reservaCivis;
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
  const bonus = f.heart > s.time ? VARKOR.cercoCoracao : 0;
  return 1 + bonus + escalation(s) * 0.35;
}
