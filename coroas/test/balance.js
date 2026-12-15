// Rodízio de habilidades entre as três praças. Execute um deslocamento por processo.
import { w } from "./map.js";
import { create, tick, spells, opening } from "../src/game.js";
import { writeFileSync } from "node:fs";
const [file, offset = "0", first = "703", n = "162"] = process.argv.slice(2);
const base = spells.slice();
const shift = Number(offset);
if (shift >= 0) for (let i = 0; i < 3; i++) spells[i] = base[(i + shift) % 3];
else for (let i = 0; i < 3; i++) spells[i] = base[0];
const data = [];
for (let i = 0; i < +n; i++) {
  const seed = Number(first) + i;
  const s = create(
    w,
    (Math.floor(i / 27) + Math.floor(i / 81) + i) % 3,
    Math.floor(i / 27) % 3,
    seed,
  );
  const times = [0, 1, 2].map(() => ({}));
  for (let f of s.teams) {
    f.auto = true;
    f.plan = Math.floor(i / 3 ** f.id) % 3;
  }
  while (s.winner == null) {
    tick(w, s);
    if (s.time % 1 === 0 && s.time < 350) {
      const military = [0, 0, 0];
      for (const u of s.units)
        if (u.kind !== "w") {
          const t = times[u.team];
          military[u.team]++;
          t.army ??= s.time;
          if (u.kind === "hero") t.hero ??= s.time;
          if (Math.hypot(u.x, u.z) < 14) t.center ??= s.time;
        }
      if (s.time === opening[s.difficulty])
        for (let j = 0; j < 3; j++) {
          const f = s.teams[j];
          Object.assign(times[j], {
            food: f.delivered[1],
            wood: f.delivered[0],
            gold: f.delivered[2],
            iron: f.delivered[3],
            size: military[j],
          });
        }
    }
  }
  data.push({
    seed,
    shift,
    winner: s.winner,
    reason: s.reason,
    heart: s.events[6].owner,
    times,
  });
}
writeFileSync(file, JSON.stringify(data));
console.log(
  file,
  [0, 1, 2].map((k) => data.filter((r) => r.winner === k).length),
);
