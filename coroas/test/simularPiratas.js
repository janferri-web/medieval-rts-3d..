import { w } from "./map.js";
import { create, assign, tick, site, owned } from "../src/game.js";
import { openTown } from "../src/settlement.js";
import { setPilot } from "../src/pilot.js";
for (let team = 0; team < 3; team++)
  for (let difficulty = 0; difficulty <= 2; difficulty++)
    for (let type = 0; type < 2; type++) {
      let s = create(w, team, difficulty, 5 + team);
      openTown(w, s);
      let f = s.teams[team];
      if (type === 0) {
        let l = owned(s, f).filter((u) => u.kind === "w");
        ["madeira", "lavoura", "ouro", "ferro"].forEach((k, i) =>
          assign(s, l.slice(3 * i, 3 * i + 3), site(s, f, k)),
        );
      } else setPilot(s, true);
      let raids = [];
      for (let i = 0; i < 2400; i++) {
        tick(w, s);
        if (s.raid?.warned === s.time) raids.push([s.time, s.raid.team]);
      }
      console.log(
        f.name,
        difficulty,
        type ? "Herói" : "Economia",
        raids.length ? raids : "sem aviso",
      );
    }
