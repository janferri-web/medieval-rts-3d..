// 1. Marchas militares do rei (Modo Herói).
// O rei escolhe estrada, objetivo e soldados reais da reserva. Cada soldado
// pertence a uma só tarefa: marcha (u.march), escolta (u.escort) ou socorro
// (u.relief). A guarnição fica na praça. Nada aqui recruta ou cria tropas.
import { MARCHA } from "./config/melhorias.js";
import { dist } from "./world.js";
import { hallHP, warTime } from "./conquest.js";
import { announced } from "./dragon.js";
import { inSight, sources } from "./sight.js";

import {
  candidates,
  homeThreat,
  outstanding,
  guards,
  halt,
} from "./pilot.js";
import { command, dispatch, siege } from "./game.js";
import { marchNotice } from "./relief.js";
// Ligações tardias: os módulos se importam em ciclo.
const api = {
  candidates: (...a) => candidates(...a),
  homeThreat: (...a) => homeThreat(...a),
  outstanding: (...a) => outstanding(...a),
  guards: (...a) => guards(...a),
  halt: (...a) => halt(...a),
  command: (...a) => command(...a),
  dispatch: (...a) => dispatch(...a),
  siege: (...a) => siege(...a),
  notice: (...a) => marchNotice(...a),
};

const compass = [
  "Norte",
  "Nordeste",
  "Leste",
  "Sudeste",
  "Sul",
  "Sudoeste",
  "Oeste",
  "Noroeste",
];
export function road(from, to) {
  const a = Math.atan2(to.x - from.x, -(to.z - from.z));
  return compass[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}

export const marching = (s, f, m = f.march) =>
  m
    ? s.units.filter((u) => u.team === f.id && u.hp > 0 && u.march === m.id)
    : [];

// Os que podem sair agora, sem contar escolta, socorro, emboscada e feridos.
export function reserveInfo(w, s, f) {
  const free = candidates(w, s, f);
  const threat = homeThreat(w, s, f);
  const garrison = threat ? MARCHA.guarnicaoAmeaca : MARCHA.guarnicao;
  // Os tipos ainda pedidos para a escolta ficam reservados para ela.
  const owed = f.escortRequested
    ? outstanding(f, guards(s, f)).slice()
    : [];
  const spare = free.filter((u) => {
    const i = owed.indexOf(u.kind);
    if (i >= 0) {
      owed.splice(i, 1);
      return false;
    }
    return true;
  });
  return {
    free: free.length,
    reserved: free.length - spare.length,
    garrison,
    available: Math.max(0, spare.length - garrison),
    spare,
    marching: marching(s, f).length,
  };
}

function objectives(w, s, f) {
  const home = w.towns[f.id];
  const lights = sources(s, f.id);
  const list = [];
  for (const t of s.teams) {
    if (t === f || t.dead) continue;
    const hall = s.sites.find((b) => b.team === t.id && b.type === "salao");
    const seen = hall && inSight(lights, hall);
    const at = f.known?.[t.id] || w.towns[t.id];
    // Só usa o que o reino viu: dano no Salão conta apenas se está à vista.
    const wound = seen ? (hallHP - hall.hp) / hallHP : 0;
    const guards = Object.values(f.intel || {}).filter(
      (p) => p.until > s.time && p.team === t.id && dist(p, at) < 40,
    ).length;
    list.push({
      kind: "salao",
      team: t.id,
      x: at.x,
      z: at.z,
      score: 6 + 6 * wound - guards * 0.8 - dist(home, at) / 60,
      label: "Salão de " + t.name,
    });
  }
  if (s.fort && s.fort.owner !== f.id && s.time < warTime)
    list.push({
      kind: "fortaleza",
      x: 0,
      z: 0,
      score: (s.fort.owner >= 0 ? 6.5 : 5) - dist(home, { x: 0, z: 0 }) / 60,
      label: "Fortaleza",
    });
  const e = s.events[6];
  if (
    e &&
    e.owner < 0 &&
    announced(s, e) &&
    !(e.guard && e.guard.hp <= 0) &&
    s.time < e.spawn + 160
  )
    list.push({
      kind: "varkor",
      x: e.x,
      z: e.z,
      score: 7 - dist(home, e) / 60,
      label: "Varkor",
    });
  return list.sort((a, b) => b.score - a.score);
}

function release(w, s, f, m, toward) {
  for (const u of marching(s, f, m)) {
    delete u.march;
    api.halt(u);
    if (toward) api.command(w, [u], toward);
  }
}

function close(w, s, f, note, phase, text, toward) {
  const m = f.march;
  if (!m) return;
  release(w, s, f, m, toward);
  m.phase = phase;
  m.ended = s.time;
  if (phase === "cancelada") f.marchCancelled = (f.marchCancelled || 0) + 1;
  f.lastMarch = m;
  f.march = null;
  f.nextMarch = s.time + MARCHA.intervalo;
  if (text) api.notice(s, f, note, text, m);
}

// Ameaça que justifica desviar uma marcha já em curso: MARCHA.desvio rivais vistos
// perto da praça, ou o herói rival. Batedores isolados ficam com a guarnição e as
// torres; sem isso, um único soldado rival a cada minuto anulava todas as marchas.
export function seriousThreat(w, s, f) {
  const home = w.towns[f.id];
  const seen = Object.entries(f.intel || {}).filter(
    ([, p]) => p.until > s.time && dist(p, home) < 46,
  );
  return (
    seen.length >= MARCHA.desvio ||
    seen.some(([id]) => s.units.find((u) => u.id === +id)?.kind === "hero")
  );
}

export function royalMarch(w, s, f, note) {
  if (s.time % 1 !== 0 || f.dead || !f.heroMode || !f.auto) return;
  const m = f.march;
  const threat = api.homeThreat(w, s, f);
  if (m) {
    const group = marching(s, f, m);
    if (m.phase === "preparo") {
      if (threat)
        return close(w, s, f, note, "cancelada", "Cancelada · defesa", threat);
      if (group.length < MARCHA.minimo)
        return close(w, s, f, note, "cancelada", "Cancelada · sem tropas");
      if (s.time >= m.departAt) {
        m.phase = "marcha";
        m.count = group.length;
        m.until = s.time + MARCHA.duracao;
        f.marchCount = (f.marchCount || 0) + 1;
        send(w, s, f, m, group);
        api.notice(s, f, note, m.road + " • " + group.length + " soldados • partiu", m);
      } else if (s.time % 5 === 0)
        for (const u of group)
          if (!u.dest && dist(u, m.muster) > 6) api.command(w, [u], m.muster);
      return;
    }
    if (m.phase === "marcha" || m.phase === "retorno") {
      if (!group.length) return close(w, s, f, note, "encerrada", "Perdida", null);
      if (threat && m.phase === "marcha" && seriousThreat(w, s, f)) {
        m.phase = "retorno";
        m.redirected = s.time;
        m.target = { x: threat.x, z: threat.z };
        for (const u of group) {
          api.halt(u);
          api.command(w, [u], threat);
        }
        api.notice(s, f, note, "Redirecionada · praça", threat);
        return;
      }
      if (m.phase === "retorno") {
        if (!threat || s.time - m.redirected > 45)
          close(w, s, f, note, "encerrada", "", null);
        return;
      }
      if (s.time >= m.until || done(s, f, m))
        return close(w, s, f, note, "encerrada", "", w.towns[f.id]);
      // Reconduz quem ficou sem ordem e cerca o Salão quando ele aparece.
      if (s.time % 3 === 0) send(w, s, f, m, group, true);
      return;
    }
  }
  if (threat || s.time < MARCHA.inicio || s.time < (f.nextMarch || 0)) return;
  if (s.time % MARCHA.avaliar !== 0) return;
  if (f.stock[1] < MARCHA.estoqueMinimo) return;
  const info = reserveInfo(w, s, f);
  if (info.available < MARCHA.minimo) return;
  const goal = objectives(w, s, f)[0];
  if (!goal) return;
  const size = Math.min(
    MARCHA.maximo,
    info.available,
    goal.kind === "varkor" ? 6 : MARCHA.maximo,
  );
  if (size < MARCHA.minimo) return;
  const home = w.towns[f.id];
  const chosen = info.spare
    .slice()
    .sort((a, b) => dist(a, goal) - dist(b, goal))
    .slice(0, size);
  const dir = Math.hypot(goal.x - home.x, goal.z - home.z) || 1;
  const muster =
    w.near({
      x: home.x + ((goal.x - home.x) / dir) * 16,
      z: home.z + ((goal.z - home.z) / dir) * 16,
    }) || home;
  const id = (f.marchSerial = (f.marchSerial || 0) + 1);
  f.march = {
    id,
    phase: "preparo",
    road: road(home, goal),
    objective: goal.kind,
    team: goal.team ?? -1,
    label: goal.label,
    x: goal.x,
    z: goal.z,
    target: { x: goal.x, z: goal.z },
    muster: { x: muster.x, z: muster.z },
    count: chosen.length,
    created: s.time,
    departAt: s.time + MARCHA.preparo,
    reserveBefore: info.free,
  };
  f.marchPrepared = (f.marchPrepared || 0) + 1;
  for (const u of chosen) {
    u.march = id;
    api.halt(u);
    api.command(w, [u], muster);
  }
  api.notice(
    s,
    f,
    note,
    f.march.road + " • " + chosen.length + " soldados • " + MARCHA.preparo + " s",
    f.march,
  );
}

function done(s, f, m) {
  if (m.objective === "salao") {
    const t = s.teams[m.team];
    return !t || t.dead;
  }
  if (m.objective === "fortaleza") return s.fort.owner === f.id && !s.fort.contested;
  if (m.objective === "varkor") {
    const e = s.events[6];
    return e.owner >= 0 || (e.guard && e.guard.hp <= 0 && s.time - e.guard.since > 10);
  }
  return false;
}

function send(w, s, f, m, group, refresh = false) {
  if (m.objective === "varkor") {
    const e = s.events[6];
    const idle = group.filter((u) => u.expedition == null);
    if (idle.length && e.owner < 0) api.dispatch(w, s, idle, e);
    return;
  }
  if (m.objective === "salao") {
    const hall = s.sites.find((b) => b.team === m.team && b.type === "salao");
    const lights = sources(s, f.id);
    if (hall && hall.hp > 0 && inSight(lights, hall)) {
      const idle = group.filter((u) => u.focus !== hall.id && !u.mark);
      if (idle.length && group.some((u) => dist(u, hall) < 40))
        api.siege(w, s, idle, hall);
      else if (idle.length && !refresh) api.command(w, idle, hall.gate);
      return;
    }
  }
  const idle = group.filter(
    (u) => !u.dest && u.focus == null && u.mark == null && dist(u, m.target) > MARCHA.chegada,
  );
  if (!refresh) api.command(w, group, m.target);
  else if (idle.length) api.command(w, idle, m.target);
}

// Número que a interface mostra na bandeira do minimapa.
export function marchFlag(s, f) {
  const m = f.march;
  if (!m) return null;
  const n = marching(s, f, m).length;
  return {
    ...m,
    soldiers: n,
    countdown:
      m.phase === "preparo"
        ? Math.max(0, Math.ceil(m.departAt - s.time))
        : m.phase === "marcha"
          ? Math.max(0, Math.ceil(m.until - s.time))
          : 0,
  };
}

export function marchCenter(s, f) {
  const g = marching(s, f);
  if (!g.length) return null;
  return {
    x: g.reduce((a, u) => a + u.x, 0) / g.length,
    z: g.reduce((a, u) => a + u.z, 0) / g.length,
  };
}
