// 5. Visão e reconhecimento: torres de observação neutras e o batedor
// temporário pedido pelo minimapa. Nada aqui revela escondidos de forma
// contínua: só o batedor, no próprio raio, enquanto vive.
import { RECONHECIMENTO as R } from "./config/melhorias.js";
import { lookouts } from "./world.js";
import { dist } from "./world.js";

// ── Torres de observação ────────────────────────────────
export function initLookouts(s) {
  s.lookouts ??= lookouts.map((p, i) => ({
    id: i,
    x: p.x,
    z: p.z,
    owner: -1,
    claimer: -1,
    claim: 0,
    contested: false,
  }));
  return s.lookouts;
}
// Quem fica sozinho perto da torre por `torreCaptura` s a conquista. Com
// dois reinos presentes o progresso congela; sem ninguém, ele se esvai.
export function lookoutStep(s, note, step = 0.25) {
  for (const t of initLookouts(s)) {
    const here = new Set();
    for (const u of s.units)
      if (u.hp > 0 && u.team >= 0 && u.kind !== "w" && !u.batedor && dist(u, t) <= R.torreArea)
        here.add(u.team);
    for (const id of [...here]) if (s.teams[id]?.dead) here.delete(id);
    t.contested = here.size > 1;
    if (t.contested) continue;
    const [team] = here;
    if (team == null || team === t.owner) {
      t.claim = Math.max(0, t.claim - step);
      if (!t.claim) t.claimer = -1;
      continue;
    }
    if (t.claimer !== team) {
      t.claimer = team;
      t.claim = 0;
    }
    t.claim += step;
    if (t.claim >= R.torreCaptura) {
      const old = t.owner;
      t.owner = team;
      t.claim = 0;
      t.claimer = -1;
      t.since = s.time;
      note?.(s, team, "Torre de observação capturada", t);
      if (old >= 0) note?.(s, old, "Torre de observação perdida", t);
    }
  }
}
// Luz das torres próprias (sem revelar o capim).
export function lookoutLights(s, id, k = 1) {
  return (s.lookouts || [])
    .filter((t) => t.owner === id && !s.teams[id]?.dead)
    .map((t) => ({ x: t.x, z: t.z, r: R.torreRaio * k }));
}

// ── Batedor ─────────────────────────────────────────────
export const scouts = (s, f) =>
  s.units.filter((u) => u.team === f.id && u.hp > 0 && u.batedor);
export function scoutError(s, f) {
  if (f.dead || s.winner != null) return "Indisponível";
  if (scouts(s, f).length >= R.batedorAtivos) return "Batedor em campo";
  if (f.nextScout > s.time)
    return "Batedor em " + Math.ceil(f.nextScout - s.time) + " s";
  if (R.batedorCusto.some((n, i) => n > f.stock[i])) return "Faltam recursos";
  return "";
}
// O batedor sai do portão do Salão, anda até o ponto, observa e volta. Pode
// morrer no caminho; morto ou não, a recarga continua e nada é devolvido.
export function requestScout(w, s, f, p, hall) {
  const why = scoutError(s, f);
  if (why) return { ok: false, msg: why };
  if (!p || Math.max(Math.abs(p.x), Math.abs(p.z)) > 316)
    return { ok: false, msg: "Fora do mapa" };
  const from = hall?.gate || hall;
  const goal = w.near(p);
  if (!from || !goal) return { ok: false, msg: "Destino bloqueado" };
  R.batedorCusto.forEach((n, i) => (f.stock[i] -= n));
  f.nextScout = s.time + R.batedorRecarga;
  const u = {
    id: ++s.seq,
    team: f.id,
    x: from.x,
    z: from.z,
    prevX: from.x,
    prevZ: from.z,
    kind: "lc",
    hp: R.batedorVida,
    job: null,
    bag: null,
    work: 0,
    cd: 0,
    angle: Math.atan2(goal.x - from.x, goal.z - from.z),
    mode: "walk",
    batedor: { until: s.time + R.batedorDuracao, goal, home: { x: from.x, z: from.z } },
  };
  s.units.push(u);
  (f.scoutLog ??= []).push(s.time);
  return { ok: true, msg: "Batedor a caminho", unit: u };
}
// Um passo do batedor: não ataca, não entra em exército, marcha nem escolta.
export function scoutStep(w, s, u, move) {
  const b = u.batedor;
  u.dest = null;
  if (s.time >= b.until) b.back = true;
  const goal = b.back ? b.home : b.goal;
  u.mode = "walk";
  if (move(w, u, goal, R.batedorVelocidade)) {
    u.mode = "idle";
    if (b.back) {
      // Chegou ao Salão: o batedor deixa o campo (sem baixa nem recompensa).
      s.units.splice(s.units.indexOf(u), 1);
    }
  }
}
// Luzes do batedor: visão comum e, só no próprio raio, a que revela o capim.
export function scoutLights(u, k = 1) {
  return [
    { x: u.x, z: u.z, r: R.batedorVisao * k },
    { x: u.x, z: u.z, r: R.batedorRaio * k, scout: true },
  ];
}
