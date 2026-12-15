import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  owned,
  champion,
  site,
  assign,
  engage,
  command,
  tick,
  recruit,
  predict,
  cost,
  migrate,
  stats,
} from "../src/game.js";
import { dist } from "../src/world.js";
import { openTown } from "../src/settlement.js";
const advance = (s, n) => {
  for (let i = 0; i < n * 4; i++) {
    tick(w, s);
    for (const u of s.units) assert(w.free(u.x, u.z) && !u.stuck);
  }
};
function match(team = 0) {
  const s = create(w, team, 1, 332);
  openTown(w, s);
  for (const f of s.teams) f.auto = false;
  const f = s.teams[team],
    r = s.teams[(team + 1) % 3];
  const miner = owned(s, r)[0],
    mine = site(s, r, "ouro"),
    h = champion(s, f);
  assign(s, [miner], mine);
  Object.assign(miner, mine.gate);
  Object.assign(
    h,
    mine.slots.find((t) => dist(t, miner) > 4 && dist(t, miner) < 8),
  );
  assert(dist(miner, h) < 8);
  return { s, f, r, h, miner, mine };
}
for (let i = 0; i < 3; i++) {
  const { s, f, r, h, miner, mine } = match(i);
  assert(engage(w, s, f, [h], miner));
  assert(!engage(w, s, f, [h], owned(s, f)[0]));
  assert(!engage(w, s, f, [owned(s, f)[0]], miner));
  assert(!engage(w, s, f, [h], owned(s, r)[1]));
  advance(s, 4.75);
  assert(!s.units.includes(miner));
  assert(s.fallen.some((u) => u.id === miner.id));
  assert.equal(r.workersLost, 1);
  assert.equal(f.kills, 0);
  assert.equal(h.xp, 0);
  assert.equal(r.delivered[2], 0);
  assert(mine.ready);
  console.log(f.name, "• ataque imediato e baixa na mina OK");
}
{
  const { s, f, r, h, miner, mine } = match();
  s.time = 181;
  const guard = champion(s, r);
  Object.assign(
    guard,
    mine.slots.find((t) => dist(h, t) > 3 && dist(h, t) < 6),
  );
  tick(w, s);
  assert(!s.strikes.some((a) => a.target === miner.id));
  assert(engage(w, s, f, [h], miner));
  assert.equal(h.mark, miner.id);
  const save = migrate(w, JSON.parse(JSON.stringify(s)));
  assert.equal(champion(save, f).mark, miner.id);
  command(w, [h], w.towns[0]);
  assert(!h.mark);
  assert(engage(w, s, f, [h], miner));
  Object.assign(miner, w.towns[2]);
  advance(s, 1);
  assert(!h.mark);
}
{
  const { s, f, r, h, miner, mine } = match();
  s.player = r.id;
  s.time = 181;
  const u = owned(s, f)[0];
  Object.assign(u, { kind: "ar", hp: 85, ...mine.slots[8] });
  assert(engage(w, s, f, [h, u], miner));
  advance(s, 5);
  assert.equal(
    s.log.filter((e) => e.msg === "Trabalhadores sob ataque").length,
    1,
  );
  assert(!s.units.includes(miner));
  assert.equal(r.workersLost, 1);
  assert.equal(r.kills, 0);
}
{
  const { s, f } = match();
  s.units = s.units.filter((u) => u.team !== f.id || u.kind !== "w");
  f.stock[1] = 0;
  f.mood = 15;
  advance(s, 44);
  assert.equal(predict(s, f).civil, 0);
  advance(s, 1);
  assert.equal(predict(s, f).civil, 1);
}
{
  const { s, f } = match();
  const team = owned(s, f).filter((u) => u.kind === "w");
  const hall = site(s, f, "salao");
  site(s, f, "quartel").ready = true;
  assign(s, team.slice(0, 2), site(s, f, "lavoura"));
  assign(s, team.slice(2), site(s, f, "madeira"));
  for (const u of team) {
    u.bag = [0, 20];
    Object.assign(u, hall.gate);
  }
  assert(recruit(s, f, "sp"));
  assert(recruit(s, f, "ar"));
  assert(recruit(s, f, "sw"));
  assert.equal(owned(s, f).filter((u) => u.kind !== "w").length, 4);
  assert(
    team
      .slice(0, 2)
      .every((u) => u.hp > 0 && u.job === site(s, f, "lavoura").id),
  );
  assert.equal(f.stock[1], 155 - cost.sp[1] - cost.ar[1] - cost.sw[1]);
  advance(s, 0.5);
  assert.equal(f.delivered[0], 240);
  advance(s, 26);
  assert.equal(owned(s, f).filter((u) => u.kind !== "w").length, 4);
}
console.log("Foco, névoa, alerta, socorro e recrutamento com carga OK");
