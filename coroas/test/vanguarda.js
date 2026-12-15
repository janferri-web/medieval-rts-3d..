import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { enact } from "../src/court.js";
import {
  create,
  owned,
  site,
  recruit,
  command,
  tick,
  cost,
  price,
  stats,
  champion,
  migrate,
} from "../src/game.js";
import { dist } from "../src/world.js";

for (const id of [0, 1, 2]) {
  const s = create(w, id, 1, 670 + id);
  const f = s.teams[id];
  s.teams.forEach((a) => (a.auto = false));
  f.stock.fill(2000);
  assert.equal(recruit(s, f, "sp"), false);
  site(s, f, "quartel").ready = true;
  assert.equal(recruit(s, f, "lc"), false);
  site(s, f, "estabulo").ready = true;
  openTown(w, s);
  assert.equal(champion(s, f).hp, 320);
  assert.equal(stats.hero[1], 31);
  assert.equal(recruit(s, f, "hero"), false);
  const population = owned(s, f).length;
  const group = [];
  for (const kind of ["lc", "hc", "ha", "sp", "ar", "sw"]) {
    const bill = f.stock.map((n, i) => n - cost[kind][i]);
    const u = recruit(s, f, kind);
    assert.equal(u.kind, kind);
    assert.equal(u.hp, stats[kind][0]);
    assert(!u.train && s.units.includes(u));
    assert.equal(owned(s, f).length, population);
    assert.deepEqual(f.stock, bill);
    assert(w.free(u.x, u.z) && dist(u, w.towns[id]) < 10);
    assert(group.every((v) => dist(v, u) > 1.7));
    group.push(u);
  }
  assert.equal(s.time, 0);
  const before = group.map((u) => ({ x: u.x, z: u.z }));
  command(w, group, { x: 0, z: 0 });
  assert(group.every((u) => u.dest));
  for (let j = 0; j < 16; j++) tick(w, s);
  assert(group.every((u, i) => dist(u, before[i]) > 1 && w.free(u.x, u.z)));
  while (owned(s, f).filter((u) => u.kind === "w").length > 3)
    assert(recruit(s, f, "ar"));
  const money = f.stock.slice();
  assert.equal(recruit(s, f, "sp"), false);
  assert.deepEqual(f.stock, money);
  s.time = 30;
  assert(enact(s, f, "levy"));
  assert.equal(price(s, f, "sp")[2], 21);
  s.time = 150;
  assert(enact(s, f, "guild"));
  assert.equal(price(s, f, "sp")[2], 30);
  s.time = 270;
  assert.equal(price(s, f, "sp")[2], 26);
}
const s = create(w, 1);
const f = s.teams[1];
site(s, f, "quartel").ready = true;
openTown(w, s);
champion(s, f).hp = 145;
delete s.mobilization;
owned(s, f).find((u) => u.kind === "w").train = "ar";
const paid = f.stock.slice();
let save = s;
for (let i = 0; i < 2; i++) {
  save = JSON.parse(JSON.stringify(save));
  migrate(w, save);
  const team = save.teams[1];
  assert.equal(champion(save, team).hp, 160);
  assert.equal(owned(save, team).filter((u) => u.kind === "ar").length, 1);
  assert.deepEqual(team.stock, paid);
}
console.log(
  "Vanguarda • reforços imediatos, marcha, reserva, decretos e migração OK",
);
