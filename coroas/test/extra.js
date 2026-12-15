import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  cast,
  create,
  site,
  tick,
  stats,
  recruit,
  siege,
  champion,
  build,
  owned,
  command,
  assign,
} from "../src/game.js";
import { Vision } from "../src/vision.js";
const init = () => {
  const s = create(w);
  s.units = s.units.filter((u) => u.kind !== "hero"); // cenário de novo recrutamento
  s.teams.forEach((f) => (f.auto = false));
  return s;
};
function advance(s, n) {
  for (let j = 0; j < n * 4; j++) tick(w, s);
}
for (let i = 0; i < 3; i++) {
  const s = init(),
    f = s.teams[i];
  site(s, f, "quartel").ready = true;
  f.stock.fill(500);
  assert(recruit(s, f, "hero"));
  assert(!recruit(s, f, "hero"));
  advance(s, 34);
  const h = champion(s, f);
  assert.equal(h.kind, "hero");
  h.hp = 220;
  s.time = 182;
  const u = s.units.find((u) => u.team !== i);
  u.kind = "sp";
  Object.assign(u, { x: h.x + 3, z: h.z });
  assert(cast(s, h, 0));
  assert(cast(s, h, 1));
  assert(!cast(s, h, 0));
  if (!i) {
    assert.equal(h.hp, 250);
    assert(h.guard > s.time);
  }
  if (i === 1) {
    assert(h.haste > s.time);
    assert(u.weaken > s.time);
  }
  if (i === 2) {
    assert(h.scout > s.time);
    assert(h.power > s.time);
  }
  h.hp = 0;
  advance(s, 0.25);
  assert(!champion(s, f));
  assert(!recruit(s, f, "hero"));
  advance(s, 46);
  assert(recruit(s, f, "hero"));
}
for (const k of ["lc", "hc", "ha"]) {
  const s = init(),
    f = s.teams[0];
  assert(!recruit(s, f, k));
  site(s, f, "estabulo").ready = true;
  assert(recruit(s, f, k));
  advance(s, 45);
  assert(s.units.find((u) => u.kind === k && u.hp === stats[k][0]));
}
for (const kind of [
  "salao",
  "torre",
  "quartel",
  "estabulo",
  "ferreiro",
  "casa",
  "lavoura",
]) {
  const s = init(),
    f = s.teams[1],
    b = site(s, f, kind),
    u = s.units[0];
  b.ready = true;
  u.kind = "hc";
  u.hp = 5000;
  Object.assign(u, b.gate);
  assert(!siege(w, s, [u], site(s, s.teams[0], "salao")));
  assert(siege(w, s, [u], b));
  const hp = b.hp;
  assert.equal(s.time, 0);
  advance(s, 0.5);
  assert.equal(b.hp, hp);
  advance(s, 0.25);
  assert.equal(b.hp, hp - 29);
  advance(s, kind === "salao" ? 96 : 62);
  assert.equal(b.hp, 0);
  assert(!b.ready);
  assert.equal(u.focus, null);
  if (kind !== "salao") {
    Object.assign(u, w.towns[0]);
    u.wp = null;
    u.dest = null;
    assert(build(s, f, kind));
    advance(s, 110);
    assert(
      site(s, f, kind).ready,
      JSON.stringify([kind, b.progress, s.time, f.dead, s.units[10]?.mode]),
    );
    assert.equal(b.hp, 450);
  } else assert(f.dead);
}
// Zonas ricas (0-2): o guardião cai, o herói ocupa e o reino recebe renda.
// Tocas (3-5, 7-10): a criatura cai e volta depois; nada fica com dono.
for (const i of [0, 1, 2, 3, 4, 5, 7, 8, 9, 10]) {
  const s = init(),
    e = s.events[i];
  s.time = 185;
  const h = s.units[0];
  h.kind = "hero";
  h.hp = 290;
  h.x = e.x;
  h.z = e.z + 2;
  const before = s.teams[0].stock.slice();
  advance(s, 22);
  assert(e.guard.hp <= 0, JSON.stringify([i, e.guard.hp, h.hp]));
  if (i < 3) {
    assert.equal(e.owner, 0, "zona " + i);
    assert(s.awards.includes("Libertador"));
    assert(s.teams[0].stock.some((n, k) => n > before[k]));
  } else assert.equal(e.owner, -1, "toca " + i);
  const a = s.teams[0].delivered.slice();
  advance(s, 2);
  assert.deepEqual(a, s.teams[0].delivered);
}
const s = init(),
  v = new Vision(),
  b = site(s, s.teams[2], "salao");
v.refresh(s);
assert(!v.visible(b) && !v.seen(b));
Object.assign(s.units[0], b.gate);
s.time++;
v.refresh(s);
assert(v.visible(b) && v.seen(b));
Object.assign(s.units[0], w.towns[0]);
s.time++;
v.refresh(s);
assert(v.seen(b) && !v.visible(b));
const loaded = new Vision();
loaded.refresh({ ...s, explored: v.save() });
assert(loaded.seen(b) && !loaded.visible(b));
console.log(
  "Heróis, montarias, cerco, reconstrução, expedições, névoa e memória OK",
);
