import { purse, life } from "./legacy.js";
import { history, paired, moment } from "./mastery.js";
import { heroHealth, incoming, gainXP } from "./heroes.js";
import { dist } from "./world.js";
export const dragonHP = 840;
export const roosts = ["Sudeste", "Sudoeste", "Norte"];
export function nest(w, seed, opening) {
  // Evita associar a clareira ao plano da IA, que depende de seed % 3 nos ensaios.
  const region = ((Math.imul(seed, 2654435761) >>> 0) % 65536) % 3;
  const [x, z] = w.map.pontos_xz[["mJ", "mA", "mF"][region]];
  return {
    ...w.near({ x, z }),
    index: 6,
    region,
    spawn: opening + 55,
    owner: -1,
    claim: 0,
    holder: -1,
    guard: null,
  };
}
export const announced = (s, e) => e.index !== 6 || s.time >= e.spawn - 35;
export function dragonStep(s, e, note) {
  if (!announced(s, e) || e.owner >= 0) return;
  if (!e.announced) {
    e.announced = true;
    note(
      s,
      -1,
      "Varkor • Caldeira " +
        roosts[e.region] +
        " em " +
        Math.max(0, e.spawn - s.time) +
        " s",
      e,
    );
  }
  if (s.time < e.spawn) return;
  if (!e.guard) {
    e.guard = {
      id: -7,
      team: -1,
      kind: "dragon",
      x: e.x,
      z: e.z,
      angle: 0,
      hp: dragonHP,
      next: s.time + 1,
      breath: s.time + 4,
    };
    note(s, -1, "Varkor despertou • " + roosts[e.region], e);
  }
  const g = e.guard;
  if (g.hp <= 0) return;
  const targets = s.units
    .filter((u) => u.kind !== "w" && u.hp > 0 && dist(u, g) <= 23)
    .sort((a, b) => dist(g, a) - dist(g, b));
  if (g.cast && s.time >= g.cast.at) {
    g.blast = { ...g.cast };
    delete g.cast;
    for (const u of s.units)
      if (u.kind !== "w" && u.hp > 0 && dist(g.blast, u) <= g.blast.r)
        burn(s, u, g.blast.damage * (g.weaken > s.time ? 0.5 : 1));
  }
  if (!targets.length) {
    if (g.last != null && s.time - g.last >= 14 && g.hp < dragonHP) {
      g.hp = dragonHP;
      g.contrib = [0, 0, 0];
      g.angry = false;
      g.struck = false;
      g.breath = s.time + 4;
    }
    return;
  }
  g.last = s.time;
  if (g.hp <= dragonHP * 0.4 && !g.angry) {
    g.angry = true;
    g.breath = Math.min(g.breath, s.time + 0.5);
    g.roar = s.time;
  }
  const target = targets.find((u) => u.hp > 0);
  if (!target) return;
  if (!g.cast && s.time >= g.breath) {
    const p = targets.filter((u) => u.hp > 0).at(-1);
    g.cast = {
      at: s.time + 2,
      x: p.x,
      z: p.z,
      r: 5.5,
      damage: g.angry ? 52 : 38,
    };
    g.breath = s.time + (g.angry ? 5 : 8);
  }
  const face = g.cast || target;
  g.angle = Math.atan2(face.x - g.x, face.z - g.z);
  if (!g.cast && s.time >= g.next && dist(g, target) < 7) {
    g.bite = s.time;
    g.next = s.time + 2;
    g.prey = target.id;
  }
  if (g.bite === s.time - 0.5) {
    const prey = targets.find(
      (u) => u.id === g.prey && u.hp > 0 && dist(u, g) < 7.5,
    );
    if (prey) burn(s, prey, 17 * (g.weaken > s.time ? 0.5 : 1));
  }
}
function burn(s, u, d) {
  if (u.roll?.until >= s.time) {
    u.avoided = s.time;
    return;
  }
  u.hurt = s.time;
  u.block = u.guard > s.time;
  u.hp -= incoming(s, u, d, true);
}
// O dano é creditado uma única vez e limitado aos PV antes do impacto.
export function hitGuardian(s, g, a, note) {
  const e = s.events[-g.id - 1],
    boss = g.kind === "dragon";
  const ledger = (g.contrib ??= [0, 0, 0]);
  ledger[a.team] += Math.min(a.d, g.hp);
  if (boss && !g.struck) {
    note(s, -1, "Batalha na Caldeira • " + roosts[e.region], e);
    g.struck = true;
  }
  if (g.hp > a.d) return;
  g.since = s.time;
  g.lastTeam = a.team;
  delete g.cast;
  const pool = boss ? 150 : 35;
  const sum = ledger.reduce((a, b) => a + b, 0);
  const shares = ledger.map((n) => Math.floor((n * pool * 0.8) / sum));
  const order = [0, 1, 2].sort(
    (a, b) =>
      (ledger[b] * pool * 0.8) / sum -
      shares[b] -
      ((ledger[a] * pool * 0.8) / sum - shares[a]),
  );
  const rest = pool * 0.8 - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; i < rest; i++) shares[order[i]]++;
  shares[a.team] += pool * 0.2;
  e.gold = shares;
  for (const f of s.teams) {
    f.stock[2] += shares[f.id];
    if (ledger[f.id] > 0) {
      const hero = s.units.find(
        (u) =>
          u.team === f.id && u.kind === "hero" && u.hp > 0 && dist(u, g) < 28,
      );
      if (hero) {
        history(f).hunts++;
        purse(f, boss ? 75 : 24, s, hero);
        if (boss) moment(s, f, "Participou da queda de Varkor");
        if (paired(f, 2)) {
          hero.hp = Math.min(life(f), hero.hp + 30);
          hero.heal = s.time + 1;
        }
        gainXP(s, hero, boss ? 60 : 25, note);
      }
    }
  }
  if (boss)
    note(
      s,
      -1,
      "Varkor caiu • " +
        (shares[s.player] ? "+" + shares[s.player] + " ouro • " : "") +
        "Dispute o Coração",
      e,
    );
  else if (shares[s.player])
    note(s, s.player, "Guardião derrotado • +" + shares[s.player] + " ouro", e);
}
// A arena é transitável antes e depois do encontro. Durante a luta, contorne o corpo.
export function clearNest(w, s) {
  const e = s.events[6];
  if (!(e.guard?.hp > 0)) return;
  for (const u of s.units) {
    if (u.hp <= 0 || Math.abs(u.x - e.x) > 4 || dist(u, e) >= 4) continue;
    const theta = Math.atan2(u.z - e.z, u.x - e.x);
    const p = { x: e.x + 4 * Math.cos(theta), z: e.z + 4 * Math.sin(theta) };
    if (u.dest && dist(u.dest, e) > 4.5) {
      const side =
        Math.sin(Math.atan2(u.dest.z - e.z, u.dest.x - e.x) - theta) >= 0
          ? 1
          : -1;
      const turn =
        side * Math.min(0.36, Math.hypot(u.x - u.prevX, u.z - u.prevZ) / 4);
      p.x = e.x + 4 * Math.cos(theta + turn);
      p.z = e.z + 4 * Math.sin(theta + turn);
    }
    if (w.clearLine({ x: u.prevX, z: u.prevZ }, p)) {
      u.x = p.x;
      u.z = p.z;
      u.wp = null;
    }
  }
}
