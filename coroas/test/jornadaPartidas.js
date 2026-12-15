import { writeFileSync } from "node:fs";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, champion, tick, command, cast } from "../src/game.js";
import {
  requestEscort,
  setPilot,
  attackNearest,
  upgrade,
  defend,
  guards,
} from "../src/pilot.js";
import { dist } from "../src/world.js";
import assert from "node:assert/strict";
const results = [];
for (let i = 0; i < 12; i++) {
  const s = create(w, i % 3, Math.floor(i / 3) % 3, 9040 + i),
    f = s.teams[s.player];
  openTown(w, s);
  setPilot(s, true);
  const crew = [
    ["ar", "ar", "sp"],
    ["sw", "sp", "ar"],
    ["lc", "ha", "hc"],
    ["ha", "ha", "lc"],
  ][Math.floor(i / 3)];
  if (process.argv.includes("--six")) crew.push("sw", "sp", "ar");
  let complete = 0,
    blocked = 0,
    stuck = 0;
  while (!f.dead && s.winner == null && s.time < 3600) {
    const h = champion(s, f);
    if (h && s.time % 5 === 0) {
      if (!f.escortRequested) requestEscort(w, s, crew);
      if (!complete && guards(s, f).length === crew.length) complete = s.time;
      if (!h.mark && !h.dest && dist(h, { x: 0, z: 0 }) > 12)
        command(w, [h], { x: 0, z: 0 });
      attackNearest(w, s);
      if (h.hp < 200) {
        defend(s);
        cast(s, h, 0);
      }
      if (h.mark != null) cast(s, h, 1);
      for (let k of [2, 3, 1, 0]) upgrade(f, k);
    }
    tick(w, s);
    assert(
      f.heroMode &&
        f.auto &&
        !f.civilOnly &&
        !f.items?.length &&
        f.path == null,
    );
    for (const u of s.units) {
      if (!w.free(u.x, u.z)) blocked++;
      if (u.stuck) {
        stuck += u.stuck;
        u.stuck = 0;
      }
    }
    assert(
      s.teams.every((t) => t.stock.every((n) => n >= 0 && Number.isFinite(n))),
    );
  }
  const out = {
    seed: s.seed,
    realm: f.name,
    seconds: s.time,
    crew,
    complete,
    heroLosses: f.chronicle.losses,
    blocked,
    stuck,
    won: s.winner === f.id,
    ended: f.dead || s.winner != null,
  };
  results.push(out);
  console.log(JSON.stringify(out));
}
writeFileSync(
  process.argv[2] || "verificacao/jornada/partidas.json",
  JSON.stringify(results, null, 2),
);
assert(results.every((r) => r.ended && !r.blocked && !r.stuck));
