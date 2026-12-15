import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import {
  advanceFrame,
  create,
  champion,
  owned,
  cast,
  pace,
} from "../src/game.js";
import { attackNearest, setPilot } from "../src/pilot.js";
import { status } from "../src/warUI.js";
import { bodyMotion } from "../src/motion.js";
const clock = (s) => status(s, (id, title, hint) => title + " " + hint, String);
for (let i = 0; i < 3; i++) {
  for (let difficulty = 0; difficulty < 3; difficulty++) {
    const s = create(w, i, difficulty, 700),
      f = s.teams[i];
    openTown(w, s);
    const h = champion(s, f);
    assert.equal(pace(s, h), 4.2);
    setPilot(s, true);
    assert.equal(pace(s, h), 7.8);
    s.teams.forEach((t) => (t.auto = false));
    const target = owned(s, s.teams[(i + 1) % 3]).find((u) => u.kind === "w");
    Object.assign(h, { x: 0, z: 43 });
    Object.assign(target, { kind: "sw", hp: 500, x: 0, z: 45, stun: 400 });
    assert.equal(s.time, 0);
    assert.doesNotMatch(clock(s), /Trégua|bloqueados/);
    assert.equal(attackNearest(w, s), "");
    advanceFrame(w, s, 0, 0.5);
    if (i === 2) {
      assert.equal(target.hp, 500);
      advanceFrame(w, s, 0, 0.25);
    }
    assert(target.hp < 500);
    const before = h.x;
    advanceFrame(w, s, 0, 1 / 60, { x: 1, z: 0 });
    assert(Math.abs(h.x - before - 0.13) < 1e-6);
  }
}
for (const hz of [20, 30, 60, 90, 144]) {
  const a = {};
  for (let n = 0; n < hz; n++) bodyMotion(a, 7.8, Math.PI / 2, 1 / hz);
  assert(a.torso.roll < -0.18 && a.torso.yaw > 0.26);
  const frozen = { ...a.torso };
  bodyMotion(a, 0, 0, 0);
  assert.deepEqual(a.torso, frozen);
  for (let n = 0; n < hz; n++) bodyMotion(a, 7.8, -Math.PI / 2, 1 / hz);
  assert(a.torso.roll > 0.18 && a.torso.yaw < -0.26);
  for (let n = 0; n < hz; n++) bodyMotion(a, 0, 0, 1 / hz);
  assert(Object.values(a.torso).every((x) => Math.abs(x) < 0.0001));
}
console.log(
  "Ginga OK • combate imediato, golpe e saída em 9 combinações de herói e dificuldade • inclinação bilateral e retorno à postura neutra",
);
