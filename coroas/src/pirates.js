// A Companhia Negra é neutra. Seus integrantes são alvos de combate,
// mas nunca contam como população, exército, guardiões ou um quarto reino.
import { PIRATAS as P } from "./config/melhorias.js";
import { hallHP, warTime } from "./conquest.js";
import { dist } from "./world.js";

export const pirateModels = ["pirata_capitao", "pirata_saqueador", "pirata_veterano"];
// Preserve o uniforme mesmo depois que um companheiro sair ou for derrotado.
// Em partidas salvas antes da Companhia, os IDs eram negativos e consecutivos.
export const pirateModel = (u) =>
  pirateModels[(u.crewSlot ?? Math.abs(u.id + 101)) % pirateModels.length];

const goods = ["madeira", "lavoura", "ouro"];
const place = ["madeireira", "lavoura", "mina de ouro"];
const names = ["madeira", "alimento", "ouro"];
const produced = (f) => f.delivered.reduce((a, b) => a + b, 0);
export const pirates = (s) => s.raid?.crew ?? [];
export const combatUnits = (s) =>
  s.raid?.crew ? s.units.concat(s.raid.crew) : s.units;
export const pirateById = (s, id) => pirates(s).find((u) => u.id === id);
export function militaryActivity(s, f) {
  if (!f) return;
  f.peaceSince = s.time;
  f.peaceGoods = produced(f);
}

// Inclui as saídas autônomas do rei, expedições e incursões ainda sem golpe.
// Um clique no terreno ou o recrutamento de uma sentinela não é uma ofensiva.
function active(w, s, f) {
  if (f.march?.phase === "marcha") return true;
  const town = w.towns[f.id];
  return s.units.some((u) => {
    if (u.hp <= 0 || u.kind === "w" || u.tower != null) return false;
    if (u.team !== f.id) return dist(u, town) < 100;
    // Perseguir a própria carga não pode cancelar a fuga dos demais.
    if (s.raid?.crew && s.raid.team === f.id) return false;
    return dist(u, town) > 115 || (u.expedition != null && dist(u, town) > 45);
  });
}

function eligible(s, f) {
  if (
    f.dead ||
    s.time + P.prazo + P.aviso >= warTime ||
    s.time - f.peaceSince < P.paz ||
    f.safeUntil > s.time ||
    produced(f) - f.peaceGoods < P.producao
  )
    return false;
  const hall = s.sites.find((b) => b.team === f.id && b.type === "salao");
  return (
    hall?.hp >= hallHP * 0.85 &&
    s.units.filter(
      (u) => u.team === f.id && u.hp > 0 && u.kind === "w" && !u.train,
    ).length >= 8
  );
}
function target(s, f) {
  return s.sites
    .filter(
      (b) =>
        b.team === f.id &&
        b.ready &&
        b.hp > 0 &&
        b.gate &&
        f.stock[goods.indexOf(b.type)] >= P.estoque,
    )
    .sort(
      (a, b) => f.stock[goods.indexOf(b.type)] - f.stock[goods.indexOf(a.type)],
    )[0];
}

// Aproximação pelo lado externo do posto. Cada homem tem rota de ida e volta
// própria, na mesma grade usada pelos soldados e pelas construções livres.
function landing(w, f, b) {
  const town = w.towns[f.id],
    g = b.gate,
    theta = Math.atan2(g.z - town.z, g.x - town.x);
  for (const turn of [0, 0.7, -0.7, 1.3, -1.3]) {
    const x = Math.cos(theta + turn),
      z = Math.sin(theta + turn);
    const lanes = [];
    for (const j of [0, -1, 1]) {
      const point = (d, offset) =>
        w.near({ x: g.x + x * d - z * offset, z: g.z + z * d + x * offset });
      const start = point(58 + Math.abs(j) * 3, j * 4),
        end = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]
          .map((turn) => point(3 * Math.cos(j + turn), 3 * Math.sin(j + turn)))
          .find(
            (p) =>
              p &&
              dist(p, g) >= 2 &&
              dist(p, g) <= 4 &&
              w.clearLine(p, g) &&
              lanes.every((l) => dist(p, l.end) >= 2),
          );
      if (
        !start ||
        !end ||
        dist(start, g) < 42 ||
        dist(end, g) > 5 ||
        dist(start, town) < 90 ||
        !w.next(start, end) ||
        !w.next(end, start)
      )
        break;
      lanes.push({ start, end });
    }
    if (lanes.length === 3) return lanes;
  }
}

function finish(s, f, note) {
  const r = s.raid;
  f.safeUntil = s.time + P.intervalo;
  f.peaceGoods = produced(f);
  const msg = r.lost
    ? "−" + r.lost + " de " + names[r.good]
    : r.taken
      ? "Carga recuperada"
      : "Aldeia a salvo";
  note(s, f.id, "Piratas · " + msg, s.sites[r.site]);
  delete s.raid;
}

function retreat(u) {
  u.leaving = true;
  u.wp = null;
  u.mode = "walk";
  delete u.riposte;
}

function run(w, s, f, b, note, move, incoming) {
  const r = s.raid;
  // Se começar outra batalha, os saqueadores abandonam o posto.
  const abort =
    f.dead ||
    !b.ready ||
    b.hp <= 0 ||
    s.time >= r.arrival + P.prazo ||
    !s.sites.some((t) => t.team === f.id && t.type === "salao" && t.hp > 0);
  for (const u of r.crew) {
    if (u.hp <= 0 || abort) {
      f.stock[r.good] += u.loot;
      if (u.hp <= 0) s.fallen.push({ ...u, since: s.time });
      u.done = true;
      continue;
    }
    u.prevX = u.x;
    u.prevZ = u.z;
    // Um confronto entre reinos interrompe o saque. Quem já está com
    // carga ainda precisa escapar, e pode ser interceptado no caminho.
    if (!u.leaving && f.peaceSince > r.warned) retreat(u);
    if (u.wp && !w.clearLine(u, u.wp)) u.wp = null;
    if (u.stun > s.time || s.time - u.hurt < 0.4) continue;
    if (u.leaving) {
      if (move(w, u, u.start, P.fuga)) {
        r.lost += u.loot;
        u.done = true;
      }
      continue;
    }
    // Uma única resposta curta por saqueador. Não persegue, nem finaliza.
    if (u.riposte != null) {
      if (s.time - u.hit < 0.5) continue;
      const t = s.units.find((t) => t.id === u.riposte && t.hp > 1);
      if (
        t &&
        dist(t, u) < 3 &&
        w.clearLine(t, u) &&
        !(t.roll?.until >= s.time)
      ) {
        t.block = t.guard > s.time;
        t.hp = Math.max(1, t.hp - incoming(s, t, P.dano));
        t.hurt = s.time;
      }
      delete u.riposte;
      u.mode = u.loading == null ? "walk" : "idle";
    }
    if (!u.swing && u.hurt != null) {
      const t = s.units.find(
        (t) =>
          t.team === f.id &&
          t.kind !== "w" &&
          t.hp > 1 &&
          t.tower == null &&
          dist(t, u) < 2.4 &&
          w.clearLine(t, u),
      );
      if (t) {
        u.angle = Math.atan2(t.x - u.x, t.z - u.z);
        u.riposte = t.id;
        u.swing = 1;
        u.hit = s.time;
        u.mode = "attack";
        continue;
      }
    }
    if (u.loading == null) {
      if (!move(w, u, u.end, P.ida)) continue;
      u.mode = "idle";
      u.angle = Math.atan2(b.x - u.x, b.z - u.z);
      u.loading = s.time;
      if (!r.interrupted) {
        r.interrupted = true;
        for (const t of s.units)
          if (
            t.team === f.id &&
            t.kind === "w" &&
            !t.train &&
            t.job === b.id &&
            dist(t, b.gate) < 12
          )
            t.shelterUntil = s.time + P.pausa;
      }
    }
    if (s.time - u.loading >= P.saque) {
      // As três cotas partem de um único teto. Gastos durante a invasão
      // têm precedência e nunca se retira a reserva básica.
      u.loot = Math.min(
        r.share,
        Math.max(0, Math.floor(f.stock[r.good] - P.reserva)),
        Math.max(
          0,
          Math.floor((f.stock[r.good] + r.taken) * P.fracao) - r.taken,
        ),
      );
      f.stock[r.good] -= u.loot;
      if (!r.taken && u.loot) note(s, f.id, "Piratas · Intercepte a carga!", b);
      r.taken += u.loot;
      retreat(u);
    }
  }
  r.crew = r.crew.filter((u) => !u.done);
  if (!r.crew.length) finish(s, f, note);
}

export function pirateStep(w, s, note, move, incoming) {
  for (const f of s.teams) {
    if (f.dead) continue;
    if (f.peaceSince == null || (s.time % 1 === 0 && active(w, s, f)))
      militaryActivity(s, f);
  }
  if (!s.raid && s.time % 5 === 0) {
    for (const f of s.teams
      .filter((f) => eligible(s, f))
      .sort(
        (a, b) =>
          a.peaceSince - b.peaceSince ||
          produced(b) - produced(a) ||
          ((a.id + s.seed) % 3) - ((b.id + s.seed) % 3),
      )) {
      const b = target(s, f);
      if (!b || !landing(w, f, b)) continue;
      const good = goods.indexOf(b.type);
      s.raid = {
        team: f.id,
        site: b.id,
        good,
        warned: s.time,
        arrival: s.time + P.aviso,
      };
      note(s, f.id, "Piratas · " + place[good] + " em " + P.aviso + " s", b);
      break;
    }
  }
  const r = s.raid;
  if (!r) return;
  const f = s.teams[r.team],
    b = s.sites[r.site];
  if (r.crew) return run(w, s, f, b, note, move, incoming);
  if (eligible(s, f) && b.ready && b.hp > 0 && f.stock[r.good] >= P.estoque) {
    if (s.time < r.arrival) return;
    const routes = landing(w, f, b);
    if (routes) {
      r.share = Math.floor(
        Math.min(P.limite, f.stock[r.good] * P.fracao) / routes.length,
      );
      r.lost = r.taken = 0;
      r.crew = routes.map((route, crewSlot) => ({
        crewSlot,
        ...route,
        ...route.start,
        team: -1,
        id: -100 - (s.raidSerial = (s.raidSerial || 0) + 1),
        kind: "sw",
        pirate: true,
        mode: "walk",
        angle: 0,
        hp: P.vida,
        loot: 0,
      }));
      note(s, f.id, "Piratas · Defenda a " + place[r.good] + "!", b);
      return;
    }
  }
  finish(s, f, note);
}
