import { w } from "./map.js";
import {
  create,
  tick,
  owned,
  site,
  assign,
  place,
  recruit,
} from "../src/game.js";
import { openTown, suggest } from "../src/settlement.js";
const rows = [];
for (let i = 0; i < 27; i++) {
  const player = i % 3,
    plan = Math.floor(i / 3) % 3,
    d = Math.floor(i / 9);
  const s = create(w, player, d, 1430 + i),
    f = s.teams[player];
  openTown(w, s);
  s.teams.forEach((t) => (t.auto = false));
  const crew = owned(s, f).filter((u) => u.kind === "w");
  const build = (k) => place(w, s, f, k, suggest(w, s, f, k));
  if (plan === 2) {
    f.plan = 2;
    f.auto = true;
    f.civilOnly = true;
  } else {
    build("quartel");
    const food = 1 + plan;
    for (const [k, n] of [
      ["lavoura", food],
      ["ouro", 5],
      ["ferro", 2],
      ["madeira", 4 - food],
    ]) {
      const ws = crew.filter((u) => u.job == null).slice(0, n);
      assign(s, ws, site(s, f, k));
    }
  }
  const row = { player, d, plan, hungry: 0 },
    order = ["sp", "ar", "sw"];
  let count = 0;
  while (s.time < 300) {
    tick(w, s);
    const units = owned(s, f),
      soldiers = units.filter(
        (u) => u.kind !== "w" && u.kind !== "hero",
      ).length;
    if (soldiers) row.first ??= s.time;
    if (soldiers >= 3) row.third ??= s.time;
    if (f.stock[1] < 20) row.hungry += 0.25;
    if (plan !== 2 && s.time % 2 === 0) {
      if (s.time >= 60 && s.time % 60 === 0 && units.length >= 14)
        build("casa");
      const k = order[count % 3];
      if (recruit(s, f, k)) count++;
    }
    if (s.time === 180) row.at3 = soldiers;
    row.at5 = soldiers;
  }
  row.food = Math.round(f.stock[1]);
  rows.push(row);
}
for (let plan = 0; plan < 3; plan++) {
  const subset = rows.filter((q) => q.plan === plan);
  const median = (k) => subset.map((a) => a[k] ?? 301).sort((a, b) => a - b)[4];
  console.log(
    JSON.stringify({
      plan,
      shortages: subset.filter(q=>q.hungry>0).length,
      ...Object.fromEntries(
        ["first", "third", "at3", "at5", "food", "hungry"].map((k) => [
          k,
          median(k),
        ]),
      ),
    }),
  );
}
