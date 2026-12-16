import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  tick,
  pace,
  predict,
  dispatch,
  evade,
  migrate,
  assign,
  site,
} from "../src/game.js";
import { dist } from "../src/world.js";
import { dragonHP, announced, nest } from "../src/dragon.js";
import {
  enact,
  agenda,
  councilEnd,
  activeLaw,
  yieldAmount,
} from "../src/court.js";
import { deploy, watch, recordIntel, sources, inSight } from "../src/sight.js";
import { Vision } from "../src/vision.js";
function init() {
  const s = create(w, 0, 1, 174);
  for (const f of s.teams) f.auto = false;
  return s;
}
function step(s, n = 0.25) {
  for (let i = 0; i < n * 4; i++) tick(w, s);
}
function awake() {
  const s = init(),
    e = s.events[6];
  assert(!announced(s, e));
  s.time = e.spawn - 35;
  assert(announced(s, e));
  step(s, 34.75);
  assert(!e.guard);
  step(s);
  assert.equal(e.guard.hp, dragonHP);
  return s;
}
function place(s, i, dx, dz, kind = "hero") {
  const u = s.units[i],
    e = s.events[6];
  Object.assign(u, { kind, hp: 290, x: e.x + dx, z: e.z + dz, cd: 99 });
  return u;
}
function strike(s, team, d, target = -7) {
  s.strikes.push({
    at: s.time + 0.25,
    travel: 0.25,
    from: s.units[team * 10].id,
    team,
    target,
    d,
  });
}
{
  const regions = new Set();
  for (let i = 1; i <= 80; i++) {
    const e = nest(w, i, 180);
    regions.add(e.region);
    for (let x = -8; x <= 8; x++)
      for (let z = -8; z <= 8; z++)
        if (x * x + z * z <= 64) assert(w.free(e.x + x, e.z + z));
  }
  assert.equal(regions.size, 3);
  const s = init();
  s.events.pop();
  delete s.wards;
  const restored = migrate(w, JSON.parse(JSON.stringify(s)));
  assert.equal(restored.events.length, 11);
  assert.equal(restored.wards.length, 0);
}
{
  const s = awake(),
    e = s.events[6],
    hero = place(s, 0, 5, 0),
    rival = place(s, 10, -5, 0);
  strike(s, 0, 630);
  strike(s, 1, 5000);
  strike(s, 2, 5000);
  step(s);
  assert.deepEqual(e.guard.contrib, [630, 210, 0]);
  assert.deepEqual(e.gold, [90, 60, 0]);
  assert.equal(hero.rank, 1);
  assert.equal(rival.xp, 95);
  assert.equal(s.teams[0].heroXP, 95);
  step(s, 7);
  assert.equal(e.claim, 0);
  rival.x += 50;
  step(s, 5);
  assert.equal(e.claim, 5);
  rival.x -= 50;
  step(s);
  assert.equal(e.claim, 0);
  rival.x += 50;
  step(s, 6);
  assert.equal(e.owner, 0);
  assert(s.awards.includes("Coroa roubada"));
  assert.equal(yieldAmount(s, s.teams[0], 0, 20), 25);
  const save = JSON.parse(JSON.stringify(s));
  step(save, 90);
  assert.equal(yieldAmount(save, save.teams[0], 0, 20), 20);
  assert.equal(save.teams[0].heroXP, 95);
}
{
  const s = awake(),
    e = s.events[6],
    u = place(s, 0, 10, 0, "ar");
  step(s, 4);
  assert.equal(e.guard.cast.damage, 38);
  const other = structuredClone(s);
  assert.equal(evade(w, s, [u]), 1);
  step(s, 2);
  step(other, 2);
  assert.equal(u.hp, 290);
  assert.equal(other.units[0].hp, 252);
  strike(s, 0, 525);
  step(s, 0.75);
  assert(e.guard.angry);
  assert.equal(e.guard.cast.damage, 52);
  u.x = e.x + 55;
  u.dest = null;
  u.wp = null;
  step(s, 15);
  assert.equal(e.guard.hp, dragonHP);
  assert(!e.guard.angry);
  assert.deepEqual(e.guard.contrib, [0, 0, 0]);
}
{
  const s = awake(),
    e = s.events[6];
  const archers = [0, 1, 2, 3, 4, 5].map((i) => place(s, i, 17, i - 3, "ar"));
  archers.forEach((u) => (u.cd = 0));
  assert(dispatch(w, s, archers, e));
  step(s, 30);
  assert.equal(e.owner, 0);
  assert.deepEqual(e.gold, [150, 0, 0]);
  // Criaturas não pagam o tesouro do reino; quem acerta ganha ouro pessoal e XP.
  const wolf = s.events[3];
  strike(s, 0, 70, -4);
  strike(s, 2, 100, -4);
  step(s);
  assert(wolf.guard.hp <= 0);
  assert((wolf.gold || []).every((n) => !n));
  assert.equal(wolf.owner, -1);
}
for (const law of ["eyes", "levy", "harvest", "guild", "trade", "march"]) {
  const s = init(),
    f = s.teams[0];
  assert(!enact(s, f, law));
  assert.equal(councilEnd(s), 30);
  s.time = ["guild", "trade", "march"].includes(law) ? 150 : 30;
  const q = predict(s, f),
    speed = pace(s, s.units[0]);
  assert(enact(s, f, law));
  assert(!enact(s, f, agenda(s)[1]));
  assert.equal(f.history.length, 1);
  if (law === "eyes") {
    const u = place(s, 0, 0, 0);
    assert.equal(
      sources(s, 0).find((l) => l.x === u.x && l.z === u.z).r,
      56.25,
    );
    f.stock[0] = 0;
    assert(deploy(s, f, u));
    assert.equal(f.stock[0], 0);
  }
  if (law === "levy") assert.equal(predict(s, f).food, q.food * 1.25);
  if (law === "harvest") {
    assert.equal(yieldAmount(s, f, 1, 22), 31);
    assert(predict(s, f).income < q.income);
    const farm = site(s, f, "lavoura");
    assign(s, [s.units[0]], farm);
    step(s, 70);
    assert(f.delivered[1] > 0 && f.delivered[1] % 31 === 0);
  }
  if (law === "guild") {
    const b = site(s, f, "quartel"),
      u = s.units[0];
    b.started = true;
    assign(s, [u], b);
    Object.assign(u, b.slots[u.slot]);
    step(s);
    assert(Math.abs(b.progress - (0.25 * 1.4) / 20) < 1e-9);
  }
  if (law === "march") assert.equal(pace(s, s.units[0]), speed * 1.15);
  if (law === "trade") {
    assert.equal(yieldAmount(s, f, 2, 16), 22);
    assert.equal(predict(s, f).target, q.target - 8);
  }
  s.time = councilEnd(s);
  assert.equal(activeLaw(s, f), null);
  assert(!enact(s, f, law));
}
{
  const s = init(),
    f = s.teams[0],
    v = new Vision(),
    u = place(s, 0, 0, 0, "lc"),
    p = { x: u.x, z: u.z };
  assert(!deploy(s, f, s.units[1]));
  assert(deploy(s, f, u));
  assert.equal(f.stock[0], 145);
  u.z += 90;
  assert(!deploy(s, f, u));
  v.refresh(s);
  assert(v.visible(p));
  const enemy = place(s, 10, 3, 0, "sw");
  recordIntel(s, f, sources(s, 0));
  const spot = f.intel[enemy.id];
  assert(spot);
  for (let i = 0; i < 16; i++) watch(s, () => {});
  assert(!s.wards.length);
  s.time++;
  v.refresh(s);
  assert(!v.visible(enemy) && v.seen(enemy));
  enemy.x += 8;
  recordIntel(s, f, sources(s, 0));
  assert.notEqual(f.intel[enemy.id].x, enemy.x);
  s.time = 12;
  recordIntel(s, f, sources(s, 0));
  assert(!f.intel[enemy.id]);
  for (let i = 1; i <= 3; i++) {
    s.time = 35 * i;
    u.x += 18;
    assert(deploy(s, f, u));
  }
  assert.equal(s.wards.length, 2);
  assert(inSight(sources(s, 0), u));
  s.time += 90;
  watch(s, () => {});
  assert.equal(s.wards.length, 0);
}
console.log(
  "Caldeiras, sopro, evasão, captura, divisão de prêmios, decretos, vigias e inteligência OK",
);
