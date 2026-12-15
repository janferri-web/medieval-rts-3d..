import { braced, lower } from "./seals.js";
import { leaveBrush as leaveCover } from "./ambush.js";
import {
  level,
  nextUnlock,
  availablePoints,
  initHero,
  life,
  chosen,
} from "./legacy.js";
// Os controles pertencem à partida local. O vetor do joystick nunca vai para o salvamento.
import { dist, edge } from "./world.js";
import {
  champion,
  command,
  destructible,
  dispatch,
  engage,
  mounted,
  owned,
  pace,
  siege,
} from "./game.js";
import { inSight, sources } from "./sight.js";
import { announced } from "./dragon.js";

export const escortSize = 6;
const ranks = [
  [2.2, 3.2],
  [-2.2, 3.2],
  [Math.PI, 5],
  [1.55, 5.4],
  [-1.55, 5.4],
  [Math.PI, 8],
];
export function homeThreat(w, s, f) {
  return Object.values(f.intel || {}).find(
    (p) => p.until > s.time && dist(p, w.towns[f.id]) < 46,
  );
}
// A tela, a convocação e o Conselho usam a mesma lista.
export function candidates(w, s, f) {
  if (homeThreat(w, s, f)) return [];
  return owned(s, f).filter(
    (u) =>
      roster.includes(u.kind) &&
      !u.escort &&
      !u.relief &&
      !u.ambush &&
      u.march == null &&
      u.expedition == null &&
      u.focus == null &&
      u.mark == null &&
      !u.withdraw &&
      !(
        u.evading > s.time ||
        u.stun > s.time ||
        u.mode === "attack" ||
        s.time - u.hurt < 3 ||
        s.time - u.hit < 3
      ),
  );
}
export const isPilot = (f, u) => f.heroMode && u.kind === "hero";
export const guards = (s, f) => owned(s, f).filter((u) => u.escort);
export function halt(h) {
  if (!h) return;
  h.dest = h.wp = h.chase = h.focus = h.expedition = h.evading = null;
  delete h.mark;
  delete h.intercept;
  h.withdraw = false;
  delete h.strikeUntil;
}
export function setPilot(s, on) {
  const f = s.teams[s.player],
    h = champion(s, f);
  if (!!f.heroMode === on) return;
  const max = life(f);
  f.heroMode = on;
  if (h) h.hp = (h.hp * life(f)) / max;
  if (on) initHero(f, h);
  else {
    if (h) {
      lower(h);
      delete s.tide;
      delete h.flash;
      delete h.counterUntil;
      delete h.level;
      delete h.roll;
    }
    for (const u of owned(s, f)) delete u.relief;
  }
  if (on && !h) f.revive ??= s.time + 45;
  f.auto = on;
  f.civilOnly = false;
  f.escortRequested = false;
  f.squad = [];
  halt(h);
  for (const u of guards(s, f)) {
    delete u.escort;
    delete u.rejoin;
    halt(u);
  }
}
export function switchWeapon(s, offset = 0) {
  const f = s.teams[s.player],
    h = champion(s, f),
    now = s.time + offset;
  if (
    !f.heroMode ||
    f.id !== 2 ||
    !h ||
    h.hp <= 0 ||
    h.roll ||
    braced(h, now) ||
    h.stun > now ||
    h.casting > now ||
    h.contact > now ||
    h.swapUntil > now ||
    s.winner != null ||
    f.dead
  )
    return false;
  h.swapAt = now;
  h.swapUntil = now + 0.38;
  h.blade = !h.blade;
  f.blade = h.blade;
  h.cd = Math.max(h.cd || 0, 0.38);
  h.mode = "idle";
  return true;
}
export function defend(s, held = false, offset = 0) {
  const f = s.teams[s.player],
    h = champion(s, f),
    now = s.time + offset;
  if (
    !f.heroMode ||
    !h ||
    f.dead ||
    s.winner != null ||
    h.stun > now ||
    h.casting > now ||
    h.roll ||
    h.bracing ||
    (!held && braced(h, now))
  )
    return false;
  delete h.swapUntil;
  halt(h);
  // Se o ataque já começou, a guarda entra no instante de contato.
  const start = Math.max(now, h.contact || 0);
  h.braceStart = start;
  h.bracing = held;
  h.braceUntil = start + 0.45;
  if (!(h.parryReady > now)) {
    h.parryUntil = start + 0.3;
    h.parryReady = now + 2;
  }
  return true;
}
export const roster = ["sp", "sw", "ar", "lc", "hc", "ha"];
export function outstanding(f, list) {
  const pending = [...(f.squad || [])];
  for (const a of list) {
    const i = pending.indexOf(a.kind);
    if (i >= 0) pending.splice(i, 1);
  }
  return pending;
}
export function requestEscort(w, s, types) {
  const f = s.teams[s.player],
    h = champion(s, f);
  if (
    !f.heroMode ||
    !h ||
    s.winner != null ||
    !Array.isArray(types) ||
    types.length > escortSize ||
    types.some((t) => !roster.includes(t))
  )
    return false;
  const needed = [...types];
  for (const u of guards(s, f)) {
    const i = needed.indexOf(u.kind);
    if (i >= 0) {
      needed.splice(i, 1);
      continue;
    }
    delete u.escort;
    delete u.rejoin;
    halt(u);
  }
  f.squad = types.slice();
  f.escortRequested = !!types.length;
  enlist(w, s, f, h);
  return true;
}
function enlist(w, s, f, h) {
  const remaining = outstanding(f, guards(s, f));
  if (!remaining.length) return;
  const free = candidates(w, s, f);
  free.sort((a, b) => dist(h, a) - dist(h, b));
  for (const kind of remaining) {
    const u = free.find((t) => t.kind === kind && !t.escort);
    if (!u) continue;
    command(w, [u], h);
    u.escort = true;
  }
}
export function formation(w, s, f, list) {
  const h = champion(s, f);
  if (!h || !f.escortRequested) return;
  if (s.time % 1 === 0) enlist(w, s, f, h);
  let n = 0;
  for (const u of list) {
    if (!u.escort) continue;
    const index = n++;
    if (u.evading > s.time) continue;
    const gap = dist(h, u);
    // Os soldados mais distantes conservam a rota por alguns passos.
    if (gap > 12 || (u.rejoin && gap > 5)) {
      if (!u.rejoin || !u.dest || dist(h, u.dest) > 4) {
        command(w, [u], h);
        u.rejoin = true;
      }
      u.withdraw = true;
      continue;
    }
    u.rejoin = false;
    u.withdraw = false;
    if (h.mark != null) u.mark = h.mark;
    else delete u.mark;
    u.expedition = h.expedition;
    const b = s.sites[h.focus];
    if (destructible(b)) {
      if (u.focus !== h.focus) {
        u.wp = null;
        u.focus = h.focus;
        u.dest = b.slots[index + 1] || b.gate;
      }
      continue;
    }
    u.focus = null;
    const [angle, radius] = ranks[index % ranks.length];
    const a = (h.angle || 0) + angle,
      r = radius + (mounted(u.kind) ? 0.75 : 0);
    const slot = w.near({ x: h.x + r * Math.sin(a), z: h.z + r * Math.cos(a) });
    if (!slot) continue;
    if (dist(u, slot) < 1.45) {
      u.dest = u.wp = null;
    } else if (!u.dest || dist(u.dest, slot) > 1.6) {
      u.dest = slot;
      u.wp = null;
    }
  }
}
export function attackNearest(w, s, aim = null) {
  const f = s.teams[s.player],
    h = champion(s, f);
  if (!h || !f.heroMode || s.winner != null) return "Herói indisponível";
  if (h.bracing) return "Solte a defesa";
  lower(h);
  if (!aim && destructible(s.sites[h.focus])) return "";
  const vision = sources(s, f.id),
    rivals = s.units.filter(
      (u) =>
        u.team !== f.id && u.hp > 0 && dist(u, h) <= 27 && inSight(vision, u),
    );
  const score = (u) => {
    if (!aim) return dist(h, u);
    const cosine =
      ((u.x - h.x) * aim.x + (u.z - h.z) * aim.z) /
      (dist(h, u) * Math.hypot(aim.x, aim.z) || 1);
    return cosine < 0.68 ? Infinity : 38 * (1 - cosine) + dist(h, u) * 0.22;
  };
  const closest = (list) =>
    list
      .filter((u) => Number.isFinite(score(u)))
      .sort((a, b) => score(a) - score(b))[0];
  const rival = closest(rivals.filter((u) => u.kind !== "w"));
  const event = closest(
    s.events.filter(
      (e) =>
        e.owner < 0 &&
        e.guard?.hp > 0 &&
        announced(s, e) &&
        dist(h, e.guard) < 28 &&
        inSight(vision, e.guard),
    ),
  );
  if (aim) {
    const targets = [
      ...rivals,
      ...(event ? [event] : []),
      ...s.sites.filter(
        (b) =>
          b.team !== h.team &&
          destructible(b) &&
          edge(b, h) < 26 &&
          inSight(vision, b),
      ),
    ];
    const pick = closest(targets);
    if (!pick) return "Sem alvo nessa direção";
    const ok =
      pick === event
        ? dispatch(w, s, [h], pick)
        : pick.type
          ? siege(w, s, [h], pick)
          : engage(w, s, f, [h], pick);
    if (!ok) return "Alvo indisponível";
    h.strikeUntil = s.time + 0.5;
    return "";
  }
  if (event || rivals.length) h.strikeUntil = s.time + 0.5;
  if (!rival && event && dispatch(w, s, [h], event)) return "";
  const enemy = rival || closest(rivals);
  if (enemy && engage(w, s, f, [h], enemy)) return "";
  const building = closest(
    s.sites.filter(
      (b) =>
        b.team !== f.id &&
        destructible(b) &&
        edge(b, h) < 26 &&
        inSight(vision, b),
    ),
  );
  if (building && siege(w, s, [h], building)) {
    h.strikeUntil = s.time + 0.5;
    return "";
  }
  return "Nenhum alvo próximo";
}
export function steer(w, s, h, stick, dt = 0.25, now = s.time, origin) {
  if (!stick || !Number.isFinite(stick.x + stick.z)) return false;
  const length = Math.hypot(stick.x, stick.z);
  if (length < 0.1 || h.strikeUntil > now) return false;
  if (h.stun > now || h.casting > now || now < (h.contact ?? h.hit + 0.5))
    return true;
  halt(h);
  // Curva radial. A metade externa do curso chega rapidamente à corrida.
  const power = Math.min(1, (length - 0.1) / 0.78);
  const scale =
    (pace(s, h) * dt * (0.15 + 0.85 * power * (1.5 - 0.5 * power))) / length;
  const dx = stick.x * scale,
    dz = stick.z * scale;
  const options = [
    [dx, dz],
    ...(Math.abs(dx) > Math.abs(dz)
      ? [
          [dx, 0],
          [0, dz],
        ]
      : [
          [0, dz],
          [dx, 0],
        ]),
  ];
  for (const [x, z] of options) {
    const q = { x: h.x + x, z: h.z + z };
    if (
      Math.hypot(x, z) > 1e-9 &&
      w.clearLine(h, q) &&
      w.free(q.x, q.z) &&
      (!origin || w.clearLine(origin, q))
    ) {
      h.x = q.x;
      h.z = q.z;
      h.angle = Math.atan2(x, z);
      h.mode = "walk";
      break;
    }
  }
  return true;
}

export function skillPoints(f) {
  return availablePoints(f) - (f.runes || []).reduce((sum, n) => sum + n, 0);
}
export function upgrade(f, i) {
  if (
    !f.heroMode ||
    !Number.isInteger(i) ||
    i < 2 ||
    level(f) < nextUnlock(f, i) ||
    i > 3 ||
    skillPoints(f) < 1
  )
    return false;
  const levels = (f.runes ??= [0, 0, 0, 0]);
  if (levels[i] >= 4) return false;
  levels[i]++;
  return true;
}

// A esquiva usa o vetor do polegar esquerdo. Sem direção, recue.
export function sidestep(w, s, stick, offset = 0) {
  const f = s.teams[s.player],
    h = champion(s, f),
    now = s.time + offset;
  if (
    !f.heroMode ||
    !h ||
    f.dead ||
    s.winner != null ||
    h.stun > now ||
    h.casting > now ||
    h.bracing ||
    h.rollReady > now ||
    h.contact > now
  )
    return false;
  const d = stick || { x: -Math.sin(h.angle), z: -Math.cos(h.angle) },
    len = Math.hypot(d.x, d.z);
  if (!Number.isFinite(len) || len < 0.1) return false;
  const g = s.events[6]?.guard;
  let end;
  for (let r = 0.25; r <= 5; r += 0.25) {
    const q = { x: h.x + (d.x * r) / len, z: h.z + (d.z * r) / len };
    if (
      !w.free(q.x, q.z) ||
      !w.clearLine(h, q) ||
      (g?.hp > 0 && dist(q, g) < 4)
    )
      break;
    end = q;
  }
  if (!end || dist(end, h) < 0.7) return false;
  lower(h);
  halt(h);
  leaveCover(h);
  h.roll = { x: h.x, z: h.z, end, at: now, until: now + 0.32 };
  h.rollReady = now + (h.team === 1 && chosen(f, 1, 1) ? 3 : 5);
  h.angle = Math.atan2(-d.x, -d.z);
  return true;
}
export function rollStep(w, h, time) {
  const r = h.roll;
  if (!r) return false;
  const k = Math.min(1, Math.max(0, (time - r.at) / (r.until - r.at)));
  const f = k * (2 - k);
  const q = { x: r.x + (r.end.x - r.x) * f, z: r.z + (r.end.z - r.z) * f };
  if (w.free(q.x, q.z) && w.clearLine(h, q)) Object.assign(h, q);
  if (k === 1) delete h.roll;
  return true;
}
