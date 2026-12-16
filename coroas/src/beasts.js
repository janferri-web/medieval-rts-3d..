// Encontros neutros. O centro da toca (e) é fixo, o corpo (g) se desloca.
// Todos os relógios ficam na partida, inclusive avisos e golpes em andamento.
import { dist } from "./world.js";
import { concealment } from "./ambush.js";
import { fieldsFor } from "./groves.js";

const dt = 0.25;
const tuskReach = 3.14;
const direction = (p, q) => Math.atan2(q.x - p.x, q.z - p.z);
const ahead = (p, a, r) => ({
  x: p.x + Math.sin(a) * r,
  z: p.z + Math.cos(a) * r,
});
const eligible = (u) => u.hp > 0 && !u.train && u.tower == null && !u.water;

function walk(w, e, g, target, speed, stop, k) {
  const d = dist(g, target);
  if (d <= stop + 0.02) return;
  const p = w.clearLine(g, target) ? target : w.next(g, w.near(target) || e);
  if (!p) return;
  const a = direction(g, p);
  const q = ahead(g, a, Math.min(dist(g, p), speed * dt, d - stop));
  if (
    !w.free(q.x, q.z) ||
    !w.clearLine(g, q) ||
    dist(q, e) > Math.max(k.limite, dist(g, e))
  )
    return;
  g.angle = a;
  g.x = q.x;
  g.z = q.z;
}

function victim(w, s, e, g, k) {
  let fields, warning, watching;
  let t = null,
    best = Infinity;
  for (const u of s.units) {
    if (
      !eligible(u) ||
      Math.abs(u.x - e.x) > k.limite ||
      Math.abs(u.z - e.z) > k.limite
    )
      continue;
    const retaliate = u.id === g.attacker && s.time - g.hurt < 4;
    const keep = u.id === g.prey;
    const d = dist(g, u);
    const radius = dist(e, u);
    if (radius > k.limite || (!retaliate && !keep && radius > k.alerta))
      continue;
    if (
      d > 3 &&
      !retaliate &&
      concealment(u, s.time, (fields ??= fieldsFor(s)))
    )
      continue;
    const score = d - (keep ? 2 : 0) - (retaliate ? 4 : 0);
    if (!w.clearLine(g, u)) continue;
    // O tempo na borda pertence ao intruso. Trocar de alvo não transfere o aviso.
    if (!retaliate && !keep && radius > k.nucleo && k.aviso > 0) {
      const since = g.watch?.[u.id] ?? s.time;
      (watching ??= {})[u.id] = since;
      if (s.time - since < k.aviso) {
        if (!warning || d < dist(g, warning)) warning = u;
        continue;
      }
    }
    if (score >= best) continue;
    t = u;
    best = score;
  }
  g.watch = watching;
  g.warning = t ? undefined : warning?.id;
  if (!t && warning) g.angle = direction(g, warning);
  return t;
}

export function recordContact(s, source, u, n, action) {
  u.hurt = u.damageAt = s.time;
  u.lastDamage = n;
  u.magicHit = false;
  u.beastImpact = {
    at: s.time,
    angle: direction(source, u),
    action,
    block: !!u.block,
  };
}
function hurt(s, g, u, damage, incoming) {
  if (u.roll?.until >= s.time) {
    u.avoided = s.time;
    return;
  }
  u.block = u.guard > s.time;
  const n = incoming(s, u, damage * (g.weaken > s.time ? 0.5 : 1), true);
  u.hp -= n;
  recordContact(s, g, u, n, g.action);
  g.contact = s.time;
  if (u.hp <= 0 && u.kind === "w") {
    const f = s.teams[u.team];
    f.workersLost = (f.workersLost || 0) + 1;
    u.bag = null;
  }
}

function strike(w, s, e, g, k, incoming) {
  const a = g.attack;
  const charge = a.kind === "charge";
  if (charge) {
    const p = ahead(g, a.angle, Math.min(3.5, a.remaining));
    if (dist(e, p) <= k.limite && w.clearLine(g, p) && w.free(p.x, p.z)) {
      a.remaining = Math.max(0, a.remaining - dist(g, p));
      g.x = p.x;
      g.z = p.z;
    } else a.remaining = 0;
  }
  for (const u of s.units) {
    if (
      !eligible(u) ||
      Math.abs(g.x - u.x) > k.alcance + 3 ||
      dist(e, u) > k.limite
    )
      continue;
    const d = dist(g, u);
    if (charge) {
      const along =
        (u.x - g.prevX) * Math.sin(a.angle) +
        (u.z - g.prevZ) * Math.cos(a.angle);
      const perp =
        (u.x - g.prevX) * Math.cos(a.angle) -
        (u.z - g.prevZ) * Math.sin(a.angle);
      if (
        along < -0.1 ||
        along > dist(g, { x: g.prevX, z: g.prevZ }) + tuskReach + 0.01 ||
        Math.abs(perp) > 1.65 ||
        a.hit.includes(u.id)
      )
        continue;
      a.hit.push(u.id);
    } else {
      if (d > k.alcance) continue;
      if (a.kind === "swipe" && Math.cos(direction(g, u) - a.angle) < 0.15)
        continue;
      if (
        a.kind === "bite" &&
        (u.id !== a.target || Math.cos(direction(g, u) - a.angle) < 0)
      )
        continue;
    }
    if (w.clearLine(g, u)) hurt(s, g, u, k.dano * (charge ? 1.5 : 1), incoming);
  }
  if (charge && a.remaining > 0.01) {
    a.tick = s.time;
    return;
  }
  g.impact = s.time;
  g.rest = s.time + (a.kind === "slam" ? 0.75 : 0.5);
  g.next = s.time + k.pausa;
  delete g.attack;
}

export function beastStep(w, s, e, k, incoming) {
  const g = e.guard;
  g.prevX = g.x;
  g.prevZ = g.z;

  if (g.attack) {
    if (s.time >= g.attack.at) strike(w, s, e, g, k, incoming);
    return;
  }
  if (g.rest > s.time) return;
  const t = victim(w, s, e, g, k);
  if (t) {
    g.prey = t.id;
    g.alert = s.time;
    g.angle = direction(g, t);
    const d = dist(g, t);
    const dash =
      k.modelo === "boar" && d >= 6 && d <= 11 && !(g.chargeUntil > s.time);
    if ((dash || d <= k.alcance - 0.4) && !(g.next > s.time)) {
      const kind = dash ? "charge" : k.golpe;
      const delay = dash ? 0.75 : k.preparo;
      g.bite = s.time;
      g.windup = delay;
      g.reach = d;
      g.side = g.side === 1 ? -1 : 1;
      delete g.watch;
      g.attack = { kind, target: t.id, angle: g.angle, at: s.time + delay };
      g.action = kind;
      if (dash) {
        g.chargeUntil = s.time + 6;
        // A ponta das presas faz contato antes do centro do javali.
        g.attack.at += dt;
        g.attack.remaining = Math.max(0, d - tuskReach);
        g.attack.hit = [];
      }
    } else walk(w, e, g, t, k.velocidade, Math.min(2.8, k.alcance - 0.55), k);
    return;
  }
  delete g.prey;
  if (g.warning != null) return;
  const returning = dist(g, e) > 3.5 || s.time - g.alert < 3;
  if (returning) {
    walk(w, e, g, e, k.velocidade * 0.83, 0.25, k);
    return;
  }
  if (g.hp < g.max && !(s.time - g.hurt < 6) && !(s.time - g.alert < 6)) {
    g.hp = Math.min(g.max, g.hp + g.max * 0.025);
    if (g.hp >= g.max) {
      delete g.contrib;
      delete g.attacker;
    }
  }
  // Breves patrulhas com pausas, defasadas por covil.
  const cycle = s.time + e.index * 2.53;
  if (cycle % 8 < 3.25) {
    const p = ahead(e, Math.floor(cycle / 8) * 2.39 + e.index, 2.6);
    if (w.free(p.x, p.z) && w.clearLine(g, p)) walk(w, e, g, p, 1.6, 0.12, k);
  }
}
