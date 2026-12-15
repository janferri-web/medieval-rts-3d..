import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  owned,
  tick,
  site,
  capacity,
  champion,
  command,
  migrate,
} from "../src/game.js";
import {
  reserve,
  advanceFort,
  siegeFactor,
  escalation,
  hallHP,
} from "../src/conquest.js";
import { sources, inSight } from "../src/sight.js";
import { towers } from "../src/world.js";
function setup() {
  const s = create(w, 0, 1, 7120);
  for (const f of s.teams) {
    f.auto = false;
    const list = owned(s, f);
    assert.equal(list.length, 13);
    assert.equal(list.filter((u) => u.kind === "w").length, 12);
    assert.equal(champion(s, f).xp, 0);
    assert.equal(capacity(s, f), 15);
    assert(list.every((u) => w.free(u.x, u.z)));
    assert.equal(site(s, f, "salao").hp, hallHP);
  }
  return s;
}
const advance = (s, n) => {
  for (let i = 0; i < n * 4; i++) tick(w, s);
};
for (const p of towers) {
  assert(!w.free(p.x, p.z));
  assert(w.next({ x: 0, z: 0 }, w.towns[0]));
}
{
  const s = setup(),
    f = s.teams[0];
  f.plan = 2;
  assert.equal(reserve(w, s, f, 180), 9);
  s.time = 200;
  assert.equal(reserve(w, s, f, 180), 8);
  f.stock[1] = 40;
  assert.equal(reserve(w, s, f, 180), 11);
  f.intel = { 6: { ...w.towns[0], until: 202 } };
  assert.equal(reserve(w, s, f, 180), 7);
}
{
  const s = setup(),
    f = s.teams[0],
    h = champion(s, f);
  function place(f) {
    const h = champion(s, f);
    Object.assign(h, { x: 0, z: -3 });
    owned(s, f)
      .slice(0, 2)
      .forEach((u, i) =>
        Object.assign(u, { x: 4 * i - 2, z: 0, kind: "sw", hp: 155 }),
      );
  }
  place(f);
  advance(s, 24);
  assert.equal(s.fort.owner, -1);
  const rival = champion(s, s.teams[1]);
  const pos = { x: rival.x, z: rival.z };
  Object.assign(rival, { x: 12, z: 0 });
  const fort = (n) =>
    advanceFort(
      s,
      n,
      () => {},
      () => {},
    );
  fort(1);
  assert.equal(s.fort.progress, 23);
  assert(s.fort.contested);
  Object.assign(rival, pos);
  advance(s, 2);
  assert.equal(s.fort.owner, 0);
  assert.equal(h.xp, 20);
  assert.equal(siegeFactor(s, f), 1.25);
  assert(inSight(sources(s, 0), { x: 64, z: 0 }));
  const saved = migrate(w, JSON.parse(JSON.stringify(s)));
  assert.deepEqual(saved.fort, s.fort);
  const gold = f.stock[2];
  s.time += 60;
  fort(0.25);
  assert.equal(f.stock[2], gold + 20);
  for (const u of owned(s, f)) Object.assign(u, w.towns[0]);
  place(s.teams[1]);
  fort(25);
  assert.equal(s.fort.owner, 1);
  assert(!inSight(sources(s, 0), { x: 64, z: 0 }));
  assert.equal(siegeFactor(s, f), 1);
  s.teams[1].dead = true;
  fort(0.25);
  assert.equal(s.fort.owner, -1);
}
{
  const s = setup(),
    f = s.teams[0];
  f.dom = 190;
  f.stock.fill(999);
  f.mood = 90;
  site(s, f, "ferreiro").ready = true;
  s.time = 1499.75;
  advance(s, 0.25);
  assert.equal(s.winner, null);
  assert.equal(escalation(s), 1);
  assert.equal(siegeFactor(s, f), 1.35);
  assert.equal(owned(s, f).length, 14);
  s.time = 2100;
  advance(s, 0.25);
  assert.equal(escalation(s), 5);
  assert.equal(s.winner, null);
  site(s, s.teams[1], "salao").hp = 0;
  advance(s, 1);
  assert(s.teams[1].dead);
  assert.equal(s.winner, null);
  site(s, s.teams[2], "salao").hp = 0;
  advance(s, 0.25);
  assert.equal(s.winner, 0);
  assert.equal(s.reason, "Conquista");
}
{
  const s = setup();
  const e = s.events[6];
  s.time = e.spawn;
  e.guard = {
    id: -7,
    kind: "dragon",
    team: -1,
    x: e.x,
    z: e.z,
    hp: 0,
    lastTeam: 0,
    since: s.time,
  };
  const h = champion(s, s.teams[0]);
  Object.assign(h, { x: e.x + 5, z: e.z, hp: 100 });
  advance(s, 6);
  assert.equal(e.owner, 0);
  assert.equal(h.hp, 140);
  assert.equal(siegeFactor(s, s.teams[0]), 1.6);
  s.time = e.returnAt - 35.25;
  advance(s, 0.25);
  assert.equal(s.events[6].owner, -1);
  assert.equal(s.events[6].cycle, 2);
  s.time = e.returnAt - 0.25;
  advance(s, 0.25);
  assert.equal(s.events[6].guard.hp, 840);
}
{
  const s = setup();
  for (const f of s.teams) site(s, f, "salao").hp = 0;
  tick(w, s);
  assert.equal(s.winner, -1);
}
console.log(
  "Conquista • abertura, reserva, Fortaleza, visão, Guerra Total, Varkor, eliminação e empate OK",
);
