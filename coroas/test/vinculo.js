import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import {
  create,
  champion,
  owned,
  tick,
  site,
  stats,
  migrate,
  cast,
  advanceFrame,
} from "../src/game.js";
import {
  setPilot,
  guards,
  candidates,
  roster,
  requestEscort,
  outstanding,
  attackNearest,
} from "../src/pilot.js";
import { dist } from "../src/world.js";
import { aimFromStick } from "../src/skillPad.js";
function start(i, level = 1) {
  const s = create(w, i, level, 550 + i);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  return { s, f, h };
}
for (let i = 0; i < 3; i++) {
  const { s, f, h } = start(i);
  const soldiers = owned(s, f)
    .filter((u) => u.kind === "w")
    .slice(0, 6);
  const before = s.units.length;
  f.stock.fill(0);
  assert(requestEscort(w, s, roster));
  assert.equal(guards(s, f).length, 0);
  assert.equal(s.units.length, before);
  assert(!requestEscort(w, s, [...roster, "ar"]));
  assert(!requestEscort(w, s, ["hero"]));
  assert(!requestEscort(w, s, ["w"]));
  assert.deepEqual(f.squad, roster);
  soldiers.forEach((u, j) =>
    Object.assign(u, { kind: roster[j], hp: stats[roster[j]][0] }),
  );
  f.intel = { 1: { ...w.towns[i], until: 6 } };
  assert.equal(candidates(w, s, f).length, 0);
  assert(requestEscort(w, s, roster));
  assert.equal(guards(s, f).length, 0);
  delete f.intel;
  soldiers[0].hurt = s.time;
  soldiers[1].ambush = {};
  soldiers[2].mark = 30;
  assert(requestEscort(w, s, roster));
  assert.equal(guards(s, f).length, 3);
  assert.deepEqual(outstanding(f, guards(s, f)), roster.slice(0, 3));
  delete soldiers[0].hurt;
  delete soldiers[1].ambush;
  delete soldiers[2].mark;
  const enemy = owned(s, s.teams[(i + 1) % 3])[0];
  Object.assign(enemy, { kind: "ar", hp: 85 });
  for (let j = 0; j < 12; j++) tick(w, s);
  assert.equal(guards(s, f).length, 6);
  assert(!enemy.escort);
  assert.equal(new Set(guards(s, f).map((u) => u.id)).size, 6);
  for (let j = 0; j < 24; j++) tick(w, s, { x: i === 0 ? 1 : -1, z: 0 });
  for (let j = 0; j < 36; j++) tick(w, s);
  for (const u of guards(s, f)) {
    assert(w.free(u.x, u.z) && !u.stuck);
    assert(dist(u, h) < 13, JSON.stringify([i, u.kind, dist(u, h)]));
  }
  const saved = JSON.parse(JSON.stringify(s));
  migrate(w, saved);
  assert.equal(guards(saved, saved.teams[i]).length, 6);
  assert(requestEscort(w, s, ["sp", "sw"]));
  assert.equal(guards(s, f).length, 2);
  assert(requestEscort(w, s, []));
  assert.equal(guards(s, f).length, 0);
  const aim = aimFromStick({ x: 0, z: 0 }, { x: 1, z: 0 }, 15, Math.PI / 2);
  assert(Math.abs(aim.x) < 0.001 && aim.z === -15);
  for (let d = 0; d < 3; d++) {
    const { s, h } = start(i, d);
    Object.assign(h, { x: 0, z: 43 });
    // As técnicas de alvo precisam de um inimigo visível no ponto.
    const foe = s.units.find((u) => u.team !== h.team && u.kind === "w");
    Object.assign(foe, { kind: "sw", hp: 5000, x: 0, z: 51, stun: 500 });
    assert(cast(s, h, 2, { x: 0, z: 51 }, w));
    assert.equal(s.magic[0].born, 0);
    const b = start(i, d),
      wolf = b.s.events[3].guard;
    const spot = w.near({ x: wolf.x + 1, z: wolf.z });
    Object.assign(b.h, spot);
    assert.equal(attackNearest(w, b.s), "");
    advanceFrame(w, b.s, 0, 1);
    assert(wolf.hp < 145);
  }
}
console.log(
  "Vínculo OK • seis classes, invasão, vagas, formação, dispensa, salvamento, habilidade e criatura no início",
);
