import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  tick,
  owned,
  assign,
  site,
  command,
  build,
  recruit,
  has,
  predict,
} from "../src/game.js";
import { edge, dist } from "../src/world.js";
const wait = (s, n) => {
  for (let t = 0; t < n * 4; t++) tick(w, s);
};
for (let i = 0; i < 3; i++) {
  const s = create(w, i, 0, 42),
    f = s.teams[i],
    crew = owned(s, f).slice(0, 7),
    wood = site(s, f, "madeira");
  for (const b of s.sites) {
    assert(w.free(b.gate.x, b.gate.z));
    assert(w.next(b.gate, { x: 0, z: 0 }));
  }
  assert.equal(assign(s, crew, wood), 7);
  assert.equal(new Set(crew.map((u) => u.slot)).size, 7);
  for (let n = 0; n < 200 && !crew.every((u) => u.bag); n++) tick(w, s);
  assert(crew.every((u) => u.bag));
  const loaded = JSON.parse(JSON.stringify(s)),
    list = owned(loaded, loaded.teams[i]).slice(0, 7);
  assign(loaded, list, null);
  wait(loaded, 85);
  assert(list.every((u) => !u.bag && !u.returning && u.job === null));
  assert.equal(loaded.teams[i].stock[0], 300);
  assert.equal(loaded.teams[i].delivered[0], 140);
  assign(s, crew, site(s, f, "ferro"));
  wait(s, 105);
  assert.equal(f.delivered[0], 140);
  assert(f.delivered[3] > 0);
  assert(build(s, f, "quartel"));
  wait(s, 42);
  assert(has(s, f, "quartel"));
  assert(recruit(s, f, "sp"));
  wait(s, 44);
  assert(owned(s, f).some((u) => u.kind === "sp"));
  const poor = create(w, i),
    p = poor.teams[i];
  p.stock.fill(0);
  assert(!build(poor, p, "casa"));
  wait(poor, 35);
  assert(p.mood < 40);
  const r = create(w, i),
    king = r.teams[i],
    units = owned(r, king);
  // Trajeto até uma praça vazia. Os ataques à praça são testados em extra.js.
  r.teams.forEach((t) => (t.auto = false));
  r.units = units;
  assign(r, units.slice(0, 3), site(r, king, "ouro"));
  command(w, units.slice(3), w.towns[(i + 1) % 3]);
  wait(r, 130);
  const hall = site(r, r.teams[(i + 1) % 3], "salao");
  assert(
    units
      .slice(3)
      .every((u) =>
        u.kind === "hero"
          ? edge(hall, u) < 4
          : dist(u, w.towns[(i + 1) % 3]) < 7,
      ),
  );
  assert.equal(predict(r, king).total, 15);
  console.log("Reino", i, "OK");
}
