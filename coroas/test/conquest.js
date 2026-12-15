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
import { reserve, siegeFactor, escalation, hallHP } from "../src/conquest.js";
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
// Sem a Fortaleza Imperial: o centro do mapa é passagem livre e não há estado s.fort.
assert(w.free(0, 0) && w.free(0, -17) && w.free(15, 9));
assert(w.next({ x: 0, z: 0 }, w.towns[0]));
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
    f = s.teams[0];
  assert.equal(s.fort, undefined);
  assert.equal(siegeFactor(s, f), 1);
  // Save antigo com Fortaleza: o carregamento apaga o estado e as torres.
  const old = JSON.parse(JSON.stringify(s));
  old.fort = { owner: 0, challenger: -1, progress: 0, contested: false, next: 0 };
  old.lookouts = [{ x: 1, z: 1, owner: 0 }];
  delete old.noFort;
  const loaded = migrate(w, old);
  assert.equal(loaded.fort, undefined);
  assert.equal(loaded.lookouts, undefined);
  assert.equal(siegeFactor(loaded, loaded.teams[0]), 1);
}
{
  const s = setup(),
    f = s.teams[0];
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
  "Conquista • abertura, reserva, sem Fortaleza, Guerra Total, Varkor, eliminação e empate OK",
);
