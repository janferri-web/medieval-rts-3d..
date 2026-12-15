import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  openTown,
  design,
  obstruction,
  suggest,
  available,
} from "../src/settlement.js";
import {
  create,
  tick,
  migrate,
  assign,
  gatherTree,
  site,
  owned,
  place,
  capacity,
  command,
} from "../src/game.js";
import { dist } from "../src/world.js";
import { notice } from "../src/notices.js";
const advance = (s, seconds) => {
  for (let i = 0; i < seconds * 4; i++) {
    tick(w, s);
    for (const u of s.units) {
      assert(w.free(u.x, u.z));
      assert(!u.stuck);
      if (u.prevX != null) assert(w.clearLine({ x: u.prevX, z: u.prevZ }, u));
    }
  }
};
function setup(i) {
  const s = create(w, i, 1, 1234);
  openTown(w, s);
  for (const f of s.teams) f.auto = false;
  return s;
}
for (let i = 0; i < 3; i++) {
  const s = setup(i),
    f = s.teams[i],
    crew = owned(s, f).filter((u) => u.kind === "w"),
    hall = site(s, f, "salao");
  assert(w.free(site(s, f, "quartel").x, site(s, f, "quartel").z));
  assert(!place(w, s, f, "torre", hall));
  assert(!place(w, s, f, "casa", w.towns[i]));
  assert(!place(w, s, f, "casa", { x: 0, z: 0 }));
  assert.equal(s.layout, 0);
  assert.deepEqual(f.stock, [160, 155, 120, 40]);
  for (const k of ["ouro", "ferro"]) {
    assert.equal(assign(s, [crew[0]], site(s, f, k)), 1);
    assert(crew.slice(1).every((u) => u.job == null));
    advance(s, 115);
    assert(f.delivered[k === "ouro" ? 2 : 3] > 0);
  }
  const tree = w.trees
    .filter((t) => dist(t, w.towns[i]) < 115)
    .sort((a, b) => dist(a, hall) - dist(b, hall))
    .find((t) => w.free(t.x + 2, t.z));
  const n = 5;
  assert.equal(gatherTree(w, s, f, crew.slice(0, n), tree), n);
  assert(crew.slice(n).every((u) => u.job == null));
  assert(
    new Set(crew.slice(0, n).map((u) => u.treeSpot.x + "/" + u.treeSpot.z))
      .size === n,
  );
  assert(crew.slice(0, n).every((u) => dist(u.treeSpot, tree) < 5));
  advance(s, 170);
  assert(f.delivered[0] >= n * 20);
  assign(s, crew.slice(0, 1), site(s, f, "ouro"));
  assert(!crew[0].treeSpot);
  assign(s, crew.slice(1, n), null);
  assert(crew.every((u) => !u.treeSpot));
  advance(s, 90);
  f.stock.fill(5000);
  const base = capacity(s, f);
  const made = [];
  for (const k of [
    "lavoura",
    "lavoura",
    "quartel",
    "estabulo",
    "ferreiro",
    "casa",
    "torre",
  ]) {
    const q = suggest(w, s, f, k);
    assert(q && !obstruction(w, s, q));
    const index = made.length;
    assert(place(w, s, f, k, q, 0, [crew[index + 1]]));
    const b = s.sites[q.id];
    made.push(b);
    assert(!w.free(b.x, b.z));
    assert(w.free(b.gate.x, b.gate.z));
    assert(b.slots.every((t) => w.free(t.x, t.z)));
    assert.equal(crew[index + 1].job, q.id);
    assert(!place(w, s, f, "lavoura", b));
  }
  const before = JSON.stringify(s);
  advance(s, 180);
  assert(made.every((b) => b.ready));
  assert.equal(capacity(s, f), base + 4);
  assert.equal(
    s.sites.filter((b) => b.team === i && b.type === "lavoura" && b.ready)
      .length,
    3,
  );
  assert.equal(crew[1].job, made[0].id);
  assert.equal(crew[2].job, made[1].id);
  assert(f.delivered[1] >= 34);
  const fresh = setup(i);
  assert(made.every((b) => w.free(b.x, b.z)));
  const restored = migrate(w, JSON.parse(before));
  advance(restored, 180);
  assert.deepEqual(restored.teams[i].delivered, f.delivered);
  assert(made.every((b) => !w.free(b.x, b.z)));
  const spot = suggest(w, restored, restored.teams[i], "casa");
  restored.teams[i].stock.fill(0);
  assert(!place(w, restored, restored.teams[i], "casa", spot));
  assert(w.free(spot.x, spot.z));
  console.log(
    f.name,
    "• seleção, minas, árvore, 7 obras, 3 lavouras, entregas, retomada e caminhos OK",
  );
}
{
  const s = setup(0),
    f = s.teams[0],
    worker = s.units[0];
  const a = design(w, s, f, "casa", { x: 28, z: 220 }, 1);
  assert(place(w, s, f, "casa", a, 1, [worker]));
  assert.equal(s.sites[a.id].yaw, Math.PI / 2);
  const wood = site(s, f, "madeira");
  assign(s, [worker], wood);
  advance(s, 36);
  assert(worker.bag);
  const tree = w.trees.find((t) => Math.hypot(t.x + 49, t.z - 250) < 0.1);
  gatherTree(w, s, f, [worker], tree);
  advance(s, 45);
  assert(f.delivered[0] >= 20);
  assert(worker.treeSpot);
  command(w, [worker], w.towns[0]);
  assert(!worker.treeSpot);
}
assert(notice("Obra concluída • Casa").text === "Casa ✓");
assert(
  notice("Tropas rivais perto da praça!").priority >
    notice("Obra concluída • Casa").priority,
);
console.log("Giro, carga preservada, interrupção e alertas OK");
