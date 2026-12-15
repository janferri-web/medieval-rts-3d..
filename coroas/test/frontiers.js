import { w } from "./map.js";
import { create, nearbyExpedition, isZone } from "../src/game.js";
import { dist } from "../src/world.js";
import assert from "node:assert/strict";
// A IA dos reinos mira a zona rica livre mais próxima; tocas e Varkor ficam de fora.
const counts = [0, 1, 2].map(() => [0, 0, 0]);
for (let seed = 703; seed < 865; seed++) {
  const s = create(w, 0, 1, seed);
  assert.equal(s.events.length, 11);
  for (const f of s.teams) {
    const t = w.towns[f.id];
    const zones = s.events.filter(isZone);
    const nearest = Math.min(...zones.map((e) => dist(e, t)));
    const pick = nearbyExpedition(w, s, f);
    assert(isZone(pick) && pick.owner < 0);
    assert(dist(pick, t) <= nearest + 2);
    assert.equal(pick, nearbyExpedition(w, s, f));
    assert.equal(pick.index, nearbyExpedition(w, structuredClone(s), f).index);
    counts[f.id][pick.index]++;
  }
  s.events[0].owner = s.events[1].owner = 2;
  assert.equal(nearbyExpedition(w, s, s.teams[0]), s.events[2]);
  s.events[2].owner = 1;
  assert.equal(nearbyExpedition(w, s, s.teams[0]), null);
}
// A rotação por semente varia qual zona fica perto de cada reino.
for (const row of counts) assert(row.filter((n) => n > 0).length >= 2, JSON.stringify(counts));
console.log("Zonas ricas mais próximas OK", counts);
