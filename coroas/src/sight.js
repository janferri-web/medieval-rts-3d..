import { fieldPoint, fieldsFor } from "./groves.js";
import { brushAt, concealment, expose, leaveBrush } from "./ambush.js";
import { activeLaw } from "./court.js";
import { dist } from "./world.js";
import { RECONHECIMENTO as R, TORRES, ACAMPAMENTO } from "./config/melhorias.js";
const campSight = (b) => (b.ready ? TORRES.visao * ACAMPAMENTO.visaoTorre : 13);
export const isScout = (u) => u.kind === "lc" || u.kind === "hero";
export function wardCost(s, f) {
  return activeLaw(s, f) === "eyes" ? 0 : 15;
}
export function wardSite(u, s) {
  // Os campos ficam separados. Havendo mais de um, a prévia e a
  // construção sempre escolhem o mesmo destino mais próximo.
  if (!u || !isScout(u)) return;
  return fieldsFor(s)
    .filter((b) => dist(u, b) <= 22)
    .sort((a, b) => dist(a, u) - dist(b, u))[0];
}
export function deploy(s, f, u, site = u) {
  if (
    s.winner != null ||
    f.dead ||
    !u ||
    !site ||
    (site !== u && site !== wardSite(u, s)) ||
    !s.units.includes(u) ||
    !isScout(u) ||
    u.hp <= 0 ||
    u.team !== f.id ||
    f.nextWard > s.time ||
    f.stock[0] < wardCost(s, f)
  )
    return false;
  // As extremidades ficam livres de tropas e do leito da estrada.
  if (site !== u) {
    const side = (u.z - site.z) * site.nx - (u.x - site.x) * site.nz;
    site = fieldPoint(site, 0, side < 0 ? -6 : 6);
  }
  const list = (s.wards ??= []);
  if (list.some((p) => p.team === f.id && dist(site, p) < 15)) return false;
  const own = list.filter((p) => p.team === f.id);
  if (own.length >= 2) list.splice(list.indexOf(own[0]), 1);
  leaveBrush(u);
  expose(s, u);
  f.stock[0] -= wardCost(s, f);
  list.push({ team: f.id, x: site.x, z: site.z, until: s.time + 90, loss: 0 });
  f.nextWard = s.time + 35;
  return true;
}
export function watch(s, note) {
  s.wards = (s.wards || []).filter((p) => {
    if (s.teams[p.team].dead || s.time >= p.until) return false;
    let rival = false,
      ally = false;
    for (const u of s.units)
      if (u.hp > 0 && u.kind !== "w" && dist(p, u) <= 6) {
        if (u.team === p.team) ally = true;
        else rival = true;
      }
    p.loss = rival && !ally ? p.loss + 0.25 : 0;
    if (p.loss >= 4) {
      note(s, p.team, "Uma vigia foi derrubada", p);
      return false;
    }
    return true;
  });
}
const fixed = {
  salao: 69,
  madeira: 14,
  ouro: 10,
  ferro: 10,
  torre: TORRES.visao,
  estabulo: 26,
  quartel: 26,
  casa: 18,
  ferreiro: 19,
  lavoura: 18,
};
export function sources(s, id) {
  const result = [],
    k = activeLaw(s, s.teams[id]) === "eyes" ? 1.25 : 1;
  result.time = s.time;
  result.fields = fieldsFor(s);
  for (const b of s.sites)
    if (b.team === id && (b.ready || b.started) && b.hp > 0 && b.type === "acampamento")
      result.push({ x: b.x, z: b.z, r: campSight(b) * k });
    else if (b.team === id && (b.ready || b.started) && fixed[b.type])
      result.push({ x: b.x, z: b.z, r: (b.started ? 13 : fixed[b.type]) * k });
  for (const u of s.units)
    if (u.team === id && u.hp > 0)
      result.push({
        x: u.x,
        z: u.z,
        scout: u.scout > s.time,
        r:
          k *
          (u.sand > s.time ? 0.55 : 1) *
          (u.scout > s.time
            ? 85
            : { w: 23, lc: 53, hero: 45, ha: 43 }[u.kind] || 35),
      });
  for (const p of s.wards || [])
    if (p.team === id && s.time < p.until)
      result.push({ x: p.x, z: p.z, r: k * 55 });
  return result;
}
export function inSight(lights, p) {
  if (!lights.length) return false;
  const hidden = concealment(p, lights.time, lights.fields);
  for (const l of lights) {
    const dx = p.x - l.x,
      dz = p.z - l.z;
    if (dx * dx + dz * dz > l.r * l.r) continue;
    if (!hidden || l.scout || brushAt(l, lights.fields) === hidden) return true;
  }
  return false;
}
export function recordIntel(s, f, lights) {
  const old = (f.intel ??= {});
  for (const [id, pos] of Object.entries(old))
    if (pos.until <= s.time || inSight(lights, pos)) delete old[id];
  for (const u of s.units)
    if (u.hp > 0 && u.kind !== "w" && u.team !== f.id && inSight(lights, u))
      old[u.id] = { x: u.x, z: u.z, team: u.team, until: s.time + R.memoria };
}
