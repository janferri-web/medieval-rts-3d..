import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  command,
  tick,
  cast,
  migrate,
  signal,
  signalTarget,
} from "../src/game.js";
import { brush, brushAt, concealment, setAmbush } from "../src/ambush.js";
import {
  inSight,
  sources,
  deploy,
  wardSite,
  recordIntel,
} from "../src/sight.js";
import { Vision } from "../src/vision.js";
import { fieldPoint, contains, fieldsFor, halfWidth } from "../src/groves.js";
import { cell, dist } from "../src/world.js";
function state(n = 1, b = brush[0]) {
  let seed = 734,
    s;
  do {
    s = create(w, 0, 1, seed++);
  } while (!s.fieldIds.includes(b.id) && seed < 834);
  assert(fieldsFor(s).includes(b));
  s.units = s.units.filter((u) => u.kind !== "hero"); // grupo de emboscada isolado
  for (const f of s.teams) f.auto = false;
  s.units
    .slice(0, n)
    .forEach((u, i) =>
      Object.assign(u, { kind: "ar", hp: 85, x: b.x, z: b.z + i * 0.7 }),
    );
  return s;
}
function advance(s, t) {
  for (let i = 0; i < t * 4; i++) tick(w, s);
}
function order(s, b = brush[0]) {
  return setAmbush(w, s, s.teams[0], s.units, b, command);
}
for (const b of brush) {
  const s = state(8, b);
  // A área inteira deve permanecer livre e sem textura de estrada.
  for (let dx = -750; dx <= 750; dx++)
    for (let dz = -750; dz <= 750; dz++) {
      const p = { x: b.x + dx / 100, z: b.z + dz / 100 };
      if (!contains(b, p)) continue;
      assert(w.free(p.x, p.z));
      assert.equal(w.road[cell(p.x, p.z)], 0);
    }
  assert.equal(order(s, b), 6);
  assert.equal(order(s, b), 0);
  advance(s, 6);
  assert.equal(s.units.filter((u) => u.ambush?.ready).length, 6);
  for (const u of s.units.filter((u) => u.ambush))
    assert.equal(brushAt(u, fieldsFor(s)), b);
  for (const u of s.units.filter((u) => concealment(u, s.time, fieldsFor(s)))) {
    assert(w.free(u.x, u.z));
    assert(contains(b, u));
    assert(u.kind !== "w" && u.team === 0);
  }
}
for (const patch of brush) {
  const s = state(6, patch),
    rival = s.units[10];
  order(s, patch);
  advance(s, 5);
  s.time = 181;
  const road = fieldPoint(patch, 12, 0);
  Object.assign(rival, road, { kind: "sw", hp: 155 });
  assert.equal(w.road[cell(road.x, road.z)], 255);
  assert(!brushAt(rival, fieldsFor(s)));
  assert(inSight(sources(s, 0), rival));
  assert(!inSight(sources(s, 1), s.units[0]));
  advance(s, 0.25);
  assert.equal(s.teams[0].intercepts, 1);
  assert(s.strikes.some((a) => a.target === rival.id));
}
const b = brush[0];
{
  const s = state(),
    u = s.units[0],
    e = s.units[10];
  Object.assign(e, { x: b.x + 16, z: b.z, kind: "sw", hp: 155 });
  u.x = b.x + 9;
  assert(!concealment(u, s.time, fieldsFor(s)));
  assert(inSight(sources(s, 1), u));
  recordIntel(s, s.teams[1], sources(s, 1));
  assert(s.teams[1].intel[u.id]);
  u.x = b.x + halfWidth - 0.1;
  assert(concealment(u, s.time, fieldsFor(s)));
  assert(!inSight(sources(s, 1), u));
  e.x = b.x + halfWidth + 0.1;
  assert(!inSight(sources(s, 1), u));
  e.x = b.x - halfWidth + 0.1;
  assert(inSight(sources(s, 1), u));
  e.x = b.x + 16;
  u.x = b.x;
  assert.equal(order(s), 1);
  advance(s, 1);
  const v = new Vision();
  v.refresh(s);
  assert(v.visible(u));
  s.player = 1;
  v.refresh(s);
  assert(!v.visible(u));
  assert(v.visible(b));
  recordIntel(s, s.teams[1], sources(s, 1));
  assert(!s.teams[1].intel[u.id]);
  const saved = JSON.parse(JSON.stringify(s));
  migrate(w, saved);
  assert(concealment(saved.units[0], saved.time, fieldsFor(saved)));
  e.kind = "lc";
  assert(!inSight(sources(s, 1), u));
  e.x = b.x + 26;
  assert(!inSight(sources(s, 1), u));
  assert(deploy(s, s.teams[1], e));
  assert(!inSight(sources(s, 1), u));
  e.x += 25;
  assert(!wardSite(e, s));
  s.time += 36;
  assert(!deploy(s, s.teams[1], e, b));
  e.x = b.x + 22;
  assert.equal(wardSite(e, s), b);
  assert(deploy(s, s.teams[1], e, b));
  assert(dist(s.wards[1], b) > 5 && contains(b, s.wards[1]));
  e.x += 25;
  assert(inSight(sources(s, 1), u));
  assert(!inSight(sources(s, 2), u));
  s.wards[1].until = s.time;
  assert(!inSight(sources(s, 1), u));
  const elara = s.units[20];
  Object.assign(elara, { kind: "hero", hp: 290, x: b.x + 64, z: b.z });
  assert(cast(s, elara, 0));
  assert(inSight(sources(s, 2), u));
  assert(!inSight(sources(s, 1), u));
  Object.assign(e, { x: b.x + 2, kind: "sw" });
  assert(inSight(sources(s, 1), u));
  e.x = b.x + 16;
  advance(s, 0.5);
  assert(!s.strikes.length && concealment(u, s.time, fieldsFor(s)));
  e.x = b.x + 12;
  advance(s, 0.25);
  assert.equal(s.teams[0].intercepts, 1);
  assert(!u.ambush);
  assert(s.strikes.some((a) => a.target === e.id));
  advance(s, 2);
  assert(e.hp < 155);
}
{
  const s = state(2);
  order(s);
  advance(s, 4);
  command(w, [s.units[0]], { x: 0, z: 0 });
  assert(!s.units[0].ambush);
  assert(concealment(s.units[1], s.time, fieldsFor(s)));
  s.units[1].hurt = s.time;
  advance(s, 0.25);
  assert(!s.units[1].ambush);
}
{
  const s = state();
  const h = s.units[0];
  h.kind = "hero";
  order(s);
  advance(s, 4);
  assert(cast(s, h, 1));
  assert(!concealment(h, s.time, fieldsFor(s)));
  assert(!h.ambush);
  order(s);
  advance(s, 4);
  assert(deploy(s, s.teams[0], h));
  assert(!concealment(h, s.time, fieldsFor(s)));
  assert(!h.ambush);
}

{
  const s = state(2),
    [a, c] = s.units,
    e = s.units[10];
  c.kind = "sp";
  Object.assign(e, { x: b.x + 12, z: b.z, kind: "sw", hp: 155 });
  setAmbush(w, s, s.teams[0], s.units, b, command, false, true);
  advance(s, 4);
  assert(signalTarget(s, s.teams[0], [a, c]) === e);
  advance(s, 3);
  assert(!s.strikes.length);
  assert(!inSight(sources(s, 1), a));
  assert(signalTarget(s, s.teams[0], [a, c]) === e);
  assert(signal(s, s.teams[0], [a, c]));
  advance(s, 0.25);
  assert(!a.ambush && !c.ambush);
  assert(inSight(sources(s, 1), a));
  assert(!inSight(sources(s, 1), c)); // o lanceiro ainda não atacou
  assert(s.strikes.some((v) => v.from === a.id));
  e.x = b.x + 32;
  advance(s, 2.75);
  assert(inSight(sources(s, 1), a));
  advance(s, 0.25);
  assert(!inSight(sources(s, 1), a));
  a.x = b.x + halfWidth + 0.1;
  assert(!brushAt(a, fieldsFor(s)) && dist(a, e) < 35);
  assert(inSight(sources(s, 1), a));
}
console.log(
  "Capim natural, visão por campo, vigia interna, sinal imediato, exposição individual e retorno à cobertura OK",
);
