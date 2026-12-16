import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  champion,
  command,
  cast,
  tick,
  workers,
  migrate,
} from "../src/game.js";
import { openTown } from "../src/settlement.js";
import { setPilot } from "../src/pilot.js";
import { incoming, magicStep, skillPlan } from "../src/heroes.js";
import { technique, techniquePower } from "../src/seals.js";
import { gemStep, cargo } from "../src/gems.js";
import { gemBonus } from "../src/gemPower.js";
import { hallOf } from "../src/recall.js";
import { milestones } from "../src/legacy.js";
import { dist } from "../src/world.js";
import { GEMAS } from "../src/config/melhorias.js";
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + " vs " + b);
function setup(id, seed = 6) {
  const s = create(w, id, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[id],
    h = champion(s, f);
  return { s, f, h };
}
const resolve = (s) => gemStep(w, s, () => {});
const at = (u, p) => Object.assign(u, { x: p.x, z: p.z, wp: null, dest: null });
// Três rotações de cores. Cada lado parte de sua posição real sem escolta.
const times = [];
for (const seed of [6, 7, 8])
  for (let j = 0; j < 3; j++) {
    const arrivals = [];
    for (const i of [j, (j + 1) % 3]) {
      const { s, f, h } = setup(i, seed);
      const g = s.gems[(j + 9 - seed) % 3];
      assert(w.free(g.x, g.z));
      assert(s.events.every((e) => dist(g, e) > 26));
      command(w, [h], g);
      while (s.time < 30 && g.carrier == null) tick(w, s);
      assert.equal(g.carrier, h.id);
      assert.equal(f.gemMask, 1 << g.i);
      arrivals.push(s.time);
      times.push(s.time);
    }
    assert.equal(arrivals[0], arrivals[1]);
  }
assert.equal(Math.max(...times), Math.min(...times));
console.log("18 rotas equilibradas", times[0], "s");
for (let i = 0; i < 3; i++) {
  const { s, h, f } = setup(i);
  const rival = s.teams[(i + 1) % 3],
    enemy = champion(s, rival),
    soldier = workers(s, f)[0];
  at(h, { x: 0, z: 43 });
  const defense = incoming(s, h, 100),
    normal = incoming(s, soldier, 100);
  const damage = techniquePower(f, 2),
    basic = technique(f, 2);
  for (const g of s.gems) at(g, h);
  resolve(s);
  near(incoming(s, h, 100), defense * 0.9);
  near(incoming(s, soldier, 100), normal);
  near(techniquePower(f, 2), damage * 1.12);
  near(technique(f, 2)[5], basic[5] * 1.1);
  near(technique(f, 2)[6], Math.round(basic[6] * 115) / 100);
  const restored = JSON.parse(JSON.stringify(s));
  delete restored.gemLayout;
  for (const g of restored.gems) g.origin = { x: 3, z: 3 };
  delete restored.teams[i].gemMask;
  migrate(w, restored);
  assert.equal(restored.teams[i].gemMask, 7);
  assert.deepEqual(
    restored.gems.map((g) => g.origin),
    s.gems.map((g) => g.origin),
  );
  const point = { x: h.x, z: h.z };
  h.hp = 0;
  resolve(s);
  assert.equal(f.gemMask, 0);
  at(enemy, point);
  s.time += GEMAS.queda;
  resolve(s);
  assert.equal(rival.gemMask, 7);
  assert.equal(cargo(s, enemy).length, 3);
  for (let n = 1; n <= 4; n++) {
    at(enemy, hallOf(s, rival).gate);
    resolve(s);
    resolve(s);
    assert.equal(rival.gemMask, 0);
    assert.deepEqual(rival.gemDeliveries, [n, n, n]);
    assert.deepEqual(
      [0, 1, 2].map((j) => gemBonus(rival, j)),
      [2, 3, 2].map((a) => a * Math.min(n, 3)),
    );
    assert.equal(gemBonus(rival, 2, true), 4 * Math.min(n, 3));
    if (n < 4) {
      s.time += GEMAS.retorno;
      resolve(s);
      for (const g of s.gems) {
        at(enemy, g);
        resolve(s);
      }
    }
  }
}
// Verifica o impacto efetivo, incluindo o limite da área e fogo amigo.
for (const [id, k] of [
  [0, 2],
  [1, 2],
  [1, 3],
  [2, 2],
  [2, 3],
]) {
  const { s, h, f } = setup(id);
  at(h, { x: 0, z: 43 });
  const foes = workers(s, s.teams[(id + 1) % 3]);
  const [t, edge, out, dodge] = foes,
    ally = workers(s, f)[0];
  const place = (u, x, z = 50) =>
    Object.assign(u, { x, z, hp: 400, kind: "sw" });
  place(t, 0);
  const initial = technique(f, k);
  f.heroXP = milestones[11];
  const leveled = technique(f, k);
  assert(leveled[5] > initial[5] && leveled[6] > initial[6]);
  for (const g of s.gems) at(g, h);
  resolve(s);
  const fx = skillPlan(w, s, h, k, t);
  assert(!fx.error);
  assert(fx.r > leveled[6] && fx.range > leveled[5]);
  place(edge, fx.r - 0.02);
  place(out, fx.r + 0.02);
  place(ally, -1);
  place(dodge, -1.5);
  dodge.roll = { until: 5 };
  assert(cast(s, h, k, t, w));
  const hits = [];
  for (let i = 0; i < 7; i++) {
    s.time += 0.25;
    magicStep(w, s, (u, hit) => hits.push([u.id, hit.d]));
  }
  assert.deepEqual(
    hits.map((a) => a[0]).sort(),
    [t.id, edge.id].sort(),
    fx.key,
  );
  if (fx.key === "mao") {
    near(
      hits.find((a) => a[0] === edge.id)[1] /
        hits.find((a) => a[0] === t.id)[1],
      0.45,
    );
    assert(!edge.pull && !edge.stun);
  }
  if (fx.key === "dragao") {
    f.perks = [0, 0];
    assert.equal(technique(f, 2)[6], 0);
  }
  console.log(
    fx.key,
    "alcance",
    fx.range,
    "raio",
    fx.r,
    "2 inimigos atingidos",
  );
}
console.log(
  "Joias OK • entrega, limite, retomada, defesa, dano, área e migração",
);
