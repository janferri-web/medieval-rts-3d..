import assert from "node:assert/strict";
import { brush, saplings, contains } from "../src/groves.js";
import { cell, dist } from "../src/world.js";
import { create, migrate, tick } from "../src/game.js";
import { w } from "./map.js";

for (const b of brush) {
  const trees = saplings.filter((p) => p.field === b.id);
  assert.equal(trees.length, b.id < 9 ? 2 : 0);
  for (const tree of trees) {
    assert(!contains(b, tree));
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const x = tree.x + dx,
          z = tree.z + dz;
        assert(!contains(b, { x, z }));
        assert(!w.free(x, z));
        assert(w.road[cell(x, z)] <= 35);
      }
    // A aproximação direta pelo tronco precisa gerar um desvio válido.
    const origin = w.near({ x: 2 * tree.x - b.x, z: 2 * tree.z - b.z });
    assert(!w.clearLine(origin, b));
    let current = origin;
    for (let i = 0; i < 90 && dist(current, b) > 0.01; i++) {
      const next = w.next(current, b);
      assert(next && w.clearLine(current, next));
      current = next;
    }
    assert(dist(current, b) < 0.01);
  }
}
const s = create(w);
delete s.groveLayout;
const u = s.units[0];
Object.assign(u, saplings[0], { wp: saplings[1], dest: saplings[2] });
migrate(w, s);
assert(w.free(u.x, u.z) && w.free(u.dest.x, u.dest.z) && !u.wp);
const old = create(w);
old.groveLayout = 1;
const soldier = old.units[0];
Object.assign(soldier, {
  kind: "ar",
  x: -7,
  z: 43,
  ambush: { id: 0, slot: 0, ready: true, manual: true },
});
migrate(w, old);
assert(soldier.dest && soldier.ambush.manual && !soldier.ambush.ready);
for (let i = 0; i < 32; i++) tick(w, old);
assert(contains(brush[0], soldier) && soldier.ambush.ready);
console.log(
  "18 troncos fora das estradas, 18 desvios e retomada de partida antiga OK",
);
