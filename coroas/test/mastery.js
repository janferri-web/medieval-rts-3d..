import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  cast,
  tick,
  recruit,
  champion,
  site,
  migrate,
} from "../src/game.js";
import { gainXP, cooldown, exchange, bonus, incoming } from "../src/heroes.js";
import { specialize, paired } from "../src/mastery.js";
import { hitGuardian } from "../src/dragon.js";
import { pairPreview, heroDock } from "../src/masteryUI.js";
function stage(team) {
  const s = create(w, team, 1);
  s.units = s.units.filter((u) => u.kind !== "hero"); // heróis posicionados manualmente
  s.time = 210;
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[team],
    h = s.units[team * 10],
    target = s.units[((team + 1) % 3) * 10];
  f.stock.fill(800);
  Object.assign(h, { kind: "hero", x: 0, z: 43, hp: 190, xp: 0, rank: 0 });
  Object.assign(target, { kind: "sw", x: 0, z: 47, hp: 5, stun: 220 });
  return { s, f, h, target };
}
for (let k = 0; k < 6; k++) {
  const team = Math.floor(k / 2),
    path = k % 2;
  const { s, f, h, target } = stage(team);
  assert(!specialize(s, f, path));
  gainXP(s, h, 50, () => {});
  assert(!specialize(s, f, 2));
  assert(specialize(s, f, path));
  assert(!specialize(s, f, 1 - path));
  if (k !== 5) {
    assert(cast(s, h, path));
    assert.equal(f.chronicle.casts[path], 1);
  }
  if (k === 0) assert.equal(h.hp, 235);
  if (k === 1) assert.equal(h.guard, 216);
  if (k === 2) assert.equal(h.haste, 221);
  if (k === 3) assert.equal(target.weaken, 221);
  if (k === 4) assert.equal(h.scout, 226);
  if (k === 5) {
    h.swing = 3;
    assert.equal(bonus(s, h, target, true), 1.75);
  }
  const reload = migrate(w, JSON.parse(JSON.stringify(s)));
  assert.equal(reload.teams[team].path, path);
  assert(!specialize(reload, reload.teams[team], 1 - path));
}
{
  const { s, f, h } = stage(1);
  const ally = s.units[11];
  Object.assign(ally, { x: 1, z: 43, kind: "sw" });
  assert(exchange(s, f, 0));
  assert(exchange(s, f, 1));
  assert(paired(f, 0));
  assert.equal(incoming(s, ally, 100), 94);
  ally.x = 50;
  assert.equal(incoming(s, ally, 100), 100);
  assert(exchange(s, f, 0, true));
  assert(!paired(f, 0));
  assert(exchange(s, f, 3));
  assert(exchange(s, f, 4));
  assert.equal(cooldown(f, 0), 12.25);
  assert(cast(s, h, 0));
  assert(exchange(s, f, 4, true));
  assert.equal(h.cool[0], 222.25);
  assert.equal(cooldown(f, 0), 18);
  assert(exchange(s, f, 2));
  assert(exchange(s, f, 5));
  assert(!exchange(s, f, 0));
  assert(paired(f, 2));
  const g = { id: -1, hp: 1, team: -1, kind: "wolf", x: h.x, z: h.z };
  hitGuardian(s, g, { d: 20, team: 1 }, () => {});
  assert.equal(h.hp, 220);
  assert.equal(f.chronicle.hunts, 1);
  assert(exchange(s, f, 5, true));
  f.stock[2] = 150;
  assert(pairPreview(f, 0, true).includes("Pouco ouro"));
  assert(heroDock(s, f, h).includes("25 XP"));
}
{
  const { s, f, h, target } = stage(2);
  target.kind = "hero";
  assert(cast(s, h, 2, target, w));
  for (let i = 0; i < 3; i++) tick(w, s);
  assert.equal(f.chronicle.damage, 5);
  assert.equal(f.chronicle.kills, 1);
  assert.equal(f.chronicle.assists, 0);
  assert.equal(f.chronicle.casts[2], 1);
  assert.equal(f.triumph.at, s.time);
  gainXP(s, h, 25, () => {});
  assert(specialize(s, f, 1));
  h.hp = 0;
  for (let i = 0; i < 184; i++) tick(w, s);
  assert.equal(f.chronicle.losses, 1);
  site(s, f, "quartel").ready = true;
  assert(!recruit(s, f, "hero"));
  for (let i = 0; i < 136; i++) tick(w, s);
  assert(!champion(s, f));
  assert.equal(f.heroXP, 55);
  assert.equal(f.path, 1);
  assert(!specialize(s, f, 0));
  assert.equal(f.chronicle.kills, 1);
}
console.log(
  "Maestria • seis escolhas, três pares, venda, abates, morte definitiva e salvamento OK",
);
