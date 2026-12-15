import { w } from "./map.js";
import { create, nearbyExpedition } from "../src/game.js";
import { dist } from "../src/world.js";
import assert from "node:assert/strict";
const directions = ["Norte", "Sudeste", "Sudoeste"];
const counts = [0, 1, 2].map(() => [0, 0, 0]);
const rivals = [0, 0, 0],
  oldRivals = [0, 0, 0];
for (let seed = 703; seed < 865; seed++) {
  const s = create(w, 0, 1, seed);
  const old = [],
    current = [];
  for (const f of s.teams) {
    const t = w.towns[f.id];
    const original = s.events
      .slice(0, 6)
      .sort((a, b) => dist(a, t) - dist(b, t))[0];
    const pick = nearbyExpedition(w, s, f);
    assert(pick.index < 6 && pick.owner < 0);
    assert(dist(pick, t) <= dist(original, t) + 2);
    assert.equal(pick, nearbyExpedition(w, s, f));
    assert.equal(pick.index, nearbyExpedition(w, structuredClone(s), f).index);
    old.push(original.index);
    current.push(pick.index);
    counts[f.id][pick.z < 0 ? 0 : pick.x > 0 ? 1 : 2]++;
  }
  for (let j = 0; j < 3; j++) {
    if (current.filter((v) => v === current[j]).length > 1) rivals[j]++;
    if (old.filter((v) => v === old[j]).length > 1) oldRivals[j]++;
  }
  for (let i = 0; i < 5; i++) s.events[i].owner = 2;
  assert.equal(nearbyExpedition(w, s, s.teams[0]), s.events[5]);
  s.events[5].owner = 1;
  assert.equal(nearbyExpedition(w, s, s.teams[0]), null);
}
for (const row of counts)
  assert.equal(row.filter((n) => n >= 50 && n <= 112).length, 2);
for (const n of rivals) assert(n >= 50 && n <= 112);
console.log({ directions, counts, oldRivals, rivals });
