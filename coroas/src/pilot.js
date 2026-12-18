import { combatUnits } from "./pirates.js";
import { braced, lower } from "./seals.js";
import { leaveBrush as leaveCover } from "./ambush.js";
import {
  level,
  nextUnlock,
  availablePoints,
  initHero,
  life,
  heroRules,
} from "./legacy.js";
import { PROGRESSAO, LAMINA } from "./config/melhorias.js";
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
import { escortStep } from "./escort.js";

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
      u.tower == null &&
      u.toTower == null &&
      u.camp == null &&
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
  // Na partida do Modo Herói, os três reinos seguem as mesmas regras de
  // herói; só o comando muda (jogador ou IA).
  for (const t of s.teams) {
    if (t === f) continue;
    t.sealed = on;
    const rival = champion(s, t);
    if (on) initHero(t, rival);
    else if (rival) lower(rival);
  }
  f.auto = on;
  f.civilOnly = false;
  f.escortRequested = false;
  f.squad = [];
  halt(h);
  delete f.escortOrder;
  for (const u of guards(s, f)) {
    delete u.escort;
    delete u.rejoin;
    delete u.quiet;
    leaveCover(u);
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
    delete u.quiet;
    leaveCover(u);
    halt(u);
  }
  if (!types.length) delete f.escortOrder;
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
export function formation(w, s, f, list, note) {
  const h = champion(s, f);
  if (!h || !f.escortRequested) return;
  if (s.time % 1 === 0) enlist(w, s, f, h);
  escortStep(w, s, f, list, note);
}
export function attackNearest(w, s, aim = null) {
  const f = s.teams[s.player],
    h = champion(s, f);
  if (!h || !f.heroMode || s.winner != null) return "Herói indisponível";
  if (h.bracing) return "Solte a defesa";
  lower(h);
  if (!aim && destructible(s.sites[h.focus])) return "";
  const vision = sources(s, f.id),
    rivals = combatUnits(s).filter(
      (u) =>
        u.team !== f.id && u.hp > 0 && dist(u, h) <= 27 && inSight(vision, u),
    );
  const score = (u) => {
    if (u.guard?.hp > 0 && u.index !== 6) u = u.guard;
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
export const techniquePrice = (f, i) =>
  PROGRESSAO.tecnicaOuro[f.runes?.[i] || 0] ?? Infinity;
export function upgrade(f, i) {
  if (
    !heroRules(f) ||
    !Number.isInteger(i) ||
    i < 2 ||
    level(f) < nextUnlock(f, i) ||
    i > 3 ||
    skillPoints(f) < 1
  )
    return false;
  const levels = (f.runes ??= [0, 0, 0, 0]);
  if (levels[i] >= 4) return false;
  // Cada grau custa 1 ponto (nível) e ouro pessoal (PROGRESSAO.tecnicaOuro).
  const price = techniquePrice(f, i);
  if ((f.coins || 0) < price) return false;
  f.coins -= price;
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
    h.roll?.until > now ||
    h.contact > now
  )
    return false;
  const E = LAMINA.esquiva;
  const d = stick || { x: -Math.sin(h.angle), z: -Math.cos(h.angle) },
    len = Math.hypot(d.x, d.z);
  if (!Number.isFinite(len) || len < 0.1) return false;
  const g = s.events[6]?.guard;
  let end;
  for (let r = 0.25; r <= E.distancia; r += 0.25) {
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
  h.roll = { x: h.x, z: h.z, end, at: now, until: now + E.duracao };
  // 2.1 • Cargas: cada uma recarrega por vez; sem nenhuma, espera a primeira.
  const charges = (h.rollCharges ??= Array(E.cargas).fill(0));
  const i = charges.findIndex((c) => c <= now);
  charges[i] = Math.max(now, ...charges.filter((_, j) => j !== i)) + E.recarga;
  h.rollReady = Math.min(...charges);
  h.angle = Math.atan2(-d.x, -d.z);
  // Esquiva perfeita: um golpe inimigo ia chegar agora. Ele passa em branco e
  // o próximo corte vira contra-golpe.
  const close = s.strikes.some((a) => a.target === h.id && a.team !== h.team && a.at >= now - 0.05 && a.at <= now + E.perfeita);
  if (close) {
    h.evadeUntil = now + E.perfeita;
    h.counterUntil = now + E.duracao + E.contra;
    h.perfectAt = now;
    f.perfectDodges = (f.perfectDodges || 0) + 1;
  }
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
