import { level, trade, selectTalent } from "../src/legacy.js";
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
const cross = process.argv.includes("--cross");
for (let i = 0; i < (cross ? 36 : 12); i++) {
  const series = Math.floor(i / 3);
  const s = create(
      w,
      i % 3,
      Math.floor(i / 3) % 3,
      cross ? 9052 + series : 9040 + i,
    ),
    f = s.teams[s.player];
  openTown(w, s);
  setPilot(s, true);
  const crew = [
    ["ar", "ar", "sp"],
    ["sw", "sp", "ar"],
    ["lc", "ha", "hc"],
    ["ha", "ha", "lc"],
  ][series % 4];
  if (process.argv.includes("--six")) crew.push("sw", "sp", "ar");
  let complete = 0,
    blocked = 0,
    stuck = 0;
  while (!f.dead && s.winner == null && s.time < 3600) {
    const h = champion(s, f);
    if (h && s.time % 5 === 0) {
      const lvl = level(f);
      for (let k = 0; k < 3; k++)
        selectTalent(f, h, k, (cross ? series : i) % 2);
      for (const j of ["espada_real", "elmo_real", "sol_imperial", "anel_energia", "couraca_ancestral", "egide_alvorada", "botas_imperiais", "insignia_conquista", "medalhao_estandarte"]) trade(s, h, j);
      const r = s.units.find(
        (u) => u.team !== h.team && u.kind !== "w" && dist(u, h) <= 12,
      );
      if (r && h.mark === r.id)
        cast(s, h, lvl >= 5 && (h.cool?.[3] || 0) <= s.time ? 3 : 2, r, w);

      if (!f.escortRequested) requestEscort(w, s, crew);
      if (!complete && guards(s, f).length === crew.length) complete = s.time;
      const siege = process.argv.includes("--siege");
      const target = cross
        ? [1, 2]
            .map((d) => s.teams[(f.id + (series % 2 ? 3 - d : d)) % 3])
            .find((t) => !t.dead)
        : s.teams.find((t) => t !== f && !t.dead);
      const goal = siege
        ? Object.values(f.intel || {}).find(
            (t) => t.until > s.time && dist(t, w.towns[f.id]) < 45,
          ) ||
          (s.time < 160 ? w.towns[f.id] : w.towns[target?.id] || w.towns[f.id])
        : { x: 0, z: 0 };
      if (!h.mark && h.focus == null && !h.dest && dist(h, goal) > 12)
        command(w, [h], goal);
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
        Object.keys(f.gear).length <= 6 &&
        f.coins >= 0 &&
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
    level: level(f),
    supports: f.supportCount || 0,
    waves: f.waveCount || 0,
    earned: f.earned || 0,
    gear: f.gear,
    won: s.winner === f.id,
    ended: f.dead || s.winner != null,
  };
  results.push(out);
  console.log(JSON.stringify(out));
}
writeFileSync(
  process.argv[2] || "verificacao/coroa/partidas.json",
  JSON.stringify(results, null, 2),
);
assert(results.every((r) => r.ended && !r.blocked && !r.stuck));
