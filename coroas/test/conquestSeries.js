import { w } from "./map.js";
import { create, tick, names } from "../src/game.js";
import fs from "node:fs";
const [, , label = "teste", slot = 0, n = 54, start = 27810] = process.argv;
const out = "verificacao/conquista/" + label + "-" + slot + ".jsonl";
const perms = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];
fs.mkdirSync("verificacao/conquista", { recursive: true });
fs.writeFileSync(out, "");
for (let i = +slot; i < +n; i += 4) {
  const d = i < 54 ? Math.floor(i / 18) % 3 : Math.floor((i - 54) / 27) % 3,
    seed = Number(start) + i;
  const s = create(w, Math.floor(i / 6) % 3, d, seed);
  for (const f of s.teams) {
    f.auto = true;
    f.plan =
      i >= 54 ? Math.floor((i - 54) / 3 ** f.id) % 3 : perms[i % 6][f.id];
  }
  let falls = [],
    points = 0,
    badStock = 0,
    blocked = 0,
    orders = 0,
    firstHeart,
    fort = -1,
    changes = 0;
  while (s.winner == null && s.time < 2700) {
    tick(w, s);
    for (const f of s.teams) {
      if (f.dead && falls[f.id] == null) falls[f.id] = s.time;
      if (f.stock.some((v) => !Number.isFinite(v) || v < 0)) badStock++;
    }
    if (s.fort.owner >= 0 && s.fort.owner !== fort) {
      changes++;
      fort = s.fort.owner;
    }
    if (s.events[6].owner >= 0) firstHeart ??= s.events[6].owner;
    for (const u of s.units) {
      const dx = (u.prevX ?? u.x) - u.x,
        dz = (u.prevZ ?? u.z) - u.z;
      for (let j = 0; j < 4; j++) {
        points++;
        if (!w.free(u.x + (dx * j) / 4, u.z + (dz * j) / 4)) blocked++;
      }
      if (u.stuck) orders++;
    }
  }
  const r = {
    seed,
    d,
    plans: s.teams.map((f) => f.plan),
    winner: s.winner,
    plan: s.teams[s.winner]?.plan,
    reason: s.reason,
    time: s.time,
    falls,
    changes,
    firstHeart,
    events: s.events[6].cycle || 1,
    points,
    badStock,
    blocked,
    orders,
    heroes: s.teams.map((f) => f.heroXP || 0),
    items: s.teams.map((f) => f.items || []),
  };
  fs.appendFileSync(out, JSON.stringify(r) + "\n");
}
