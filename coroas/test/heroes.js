import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  tick,
  cast,
  command,
  migrate,
  pace,
  spells,
  recruit,
  champion,
  site,
} from "../src/game.js";
import {
  gear,
  bonus,
  incoming,
  exchange,
  skillPlan,
  passives,
  inside,
} from "../src/heroes.js";
import { sources } from "../src/sight.js";
import { brush, saplings } from "../src/groves.js";
function createCase(team = 0) {
  const s = create(w, team),
    f = s.teams[team];
  s.units = s.units.filter((u) => u.kind !== "hero"); // heróis posicionados manualmente
  s.time = 185;
  s.teams.forEach((k) => (k.auto = false));
  f.stock.fill(1000);
  const unit = (id, x, z, kind = "sw") =>
    Object.assign(s.units[id], {
      kind,
      hp: kind === "hero" ? 290 : 155,
      x,
      z,
      angle: 0,
    });
  const h = unit(team * 10, 0, 43, "hero"),
    enemy = unit(((team + 1) % 3) * 10, 0, 53);
  h.rank = 1;
  h.xp = f.heroXP = 50;
  enemy.stun = s.time + 5;
  return { s, h, f, enemy };
}
function advance(s, n) {
  for (let i = 0; i < n * 4; i++) tick(w, s);
}
for (let team = 0; team < 3; team++) {
  const { s, h, enemy } = createCase(team);
  assert.equal(spells[team].length, 4);
  assert(passives[team]);
  s.time = 0;
  assert.equal(s.time, 0);
  assert(!cast(s, h, 3, { x: 40, z: 140 }, w));
  h.rank = 0;
  assert(!cast(s, h, 3, enemy, w));
  h.rank = 1;
  const aim = skillPlan(w, s, h, 2, enemy);
  assert(inside(aim, enemy));
  assert(!inside(aim, { x: 4, z: 52 }));
  assert(cast(s, h, 2, enemy, w));
  assert(!cast(s, h, 2, enemy, w));
  advance(s, 0.25);
  assert.equal(enemy.hp, 155);
  advance(s, aim.delay - 0.25);
  assert.equal(enemy.hp, 155 - aim.damage);
  assert.equal(h.z, [53, 48, 39][team]);
  if (team === 0) assert(enemy.z > 53);
  assert(!cast(s, h, 2, enemy, w));
  const a = createCase(team);
  assert(cast(a.s, a.h, 3, a.enemy, w));
  advance(a.s, 0.25);
  const save = JSON.parse(JSON.stringify(a.s));
  migrate(w, save);
  const delay = spells[team][3][7];
  advance(save, delay - 0.25);
  const victim = save.units.find((u) => u.id === a.enemy.id);
  assert.equal(victim.hp, 155 - spells[team][3][8]);
  if (team === 1) {
    assert.equal(pace(save, victim), 4.2 * 0.65);
    assert(sources(save, victim.team).some((l) => l.r === 35 * 0.55));
  }
  a.enemy.x = 25;
  advance(a.s, delay - 0.25);
  assert.equal(a.enemy.hp, 155);
  const c = createCase(team);
  assert(cast(c.s, c.h, 3, c.enemy, w));
  c.h.hp = 0;
  advance(c.s, 2);
  assert.equal(c.enemy.hp, 155);
}
{
  const { s, h } = createCase();
  const tree = saplings[0];
  Object.assign(h, { x: tree.x, z: tree.z - 5 });
  assert(w.free(h.x, h.z));
  assert(!cast(s, h, 2, { x: tree.x, z: tree.z + 4 }, w));
  assert(!h.cool && !s.magic);
}
{
  const { s, h, f, enemy } = createCase();
  const old = f.stock[2];
  assert(!exchange(s, f, 7));
  assert(!exchange(s, f, 1, true));
  for (let i = 0; i < 4; i++) assert(exchange(s, f, i));
  assert(!exchange(s, f, 0));
  assert(!exchange(s, f, 4));
  assert.equal(
    f.stock[2],
    old - gear.slice(0, 4).reduce((n, i) => n + i[1], 0),
  );
  assert.equal(pace(s, h), 4.2 * 1.2);
  assert.equal(incoming(s, h, 100), 100 * 0.82 * 0.92);
  assert.equal(bonus(s, h, enemy, true), 1.1 * 1.2);
  assert(exchange(s, f, 0, true));
  assert(exchange(s, f, 4));
  assert(cast(s, h, 1));
  assert(h.cool[1] - s.time <= 26);
  const balance = f.stock[2];
  assert(exchange(s, f, 4, true));
  assert.equal(f.stock[2], balance + 63);
  assert(exchange(s, f, 4));
  assert(exchange(s, f, 2, true));
  assert(exchange(s, f, 5));
  assert.equal(bonus(s, h, { team: -1 }, false), 1.35);
  assert(
    Math.abs(incoming(s, h, 100, true) - 100 * 0.65 * 0.82 * 0.7 * 0.92) <
      0.001,
  );
  f.stock[2] = 0;
  assert(exchange(s, f, 3, true));
  assert.equal(f.stock[2], 38);
  assert(!exchange(s, f, 3));
  f.stock[2] = 500;
  h.hp = 0;
  advance(s, 46);
  assert(!exchange(s, f, 3));
  site(s, f, "quartel").ready = true;
  assert(recruit(s, f, "hero"));
  advance(s, 34);
  const returned = champion(s, f);
  assert.equal(returned.kind, "hero");
  assert.deepEqual(f.items, [1, 4, 5]);
  assert.equal(returned.xp, 50);
}
{
  const { s, h, enemy, f } = createCase(2);
  h.xp = f.heroXP = 135;
  h.rank = 2;
  h.swing = 3;
  assert.equal(bonus(s, h, enemy, true), 1.5);
  enemy.hp = 12;
  assert(cast(s, h, 2, enemy, w));
  advance(s, 0.75);
  assert.equal(f.kills, 1);
  assert.equal(h.rank, 3);
  assert.equal(f.heroXP, 150);
}
{
  const { s, h, enemy } = createCase(1);
  enemy.hp = 0;
  Object.assign(h, { x: brush[0].x, z: brush[0].z });
  advance(s, 0.25);
  command(w, [h], { x: 0, z: 43 });
  advance(s, 1.25);
  assert(h.sprint > s.time);
}
console.log(
  "Heróis • direção, bloqueios, esquiva, recargas, supremas, passivas, progressão, compra, revenda, retorno e salvamento OK",
);
