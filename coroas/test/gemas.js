import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  tick,
  champion,
  owned,
  command,
  pace,
  migrate,
  site,
  stats,
} from "../src/game.js";
import { setPilot, requestEscort, guards } from "../src/pilot.js";
import { dist } from "../src/world.js";
import { life } from "../src/legacy.js";
import { openTown } from "../src/settlement.js";
import { GEMAS, REGENERACAO } from "../src/config/melhorias.js";
import { cargo, gemStep, onGround } from "../src/gems.js";
import { hallOf, startRecall } from "../src/recall.js";
function start(team = 0) {
  const s = create(w, team, 1, 6);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[team];
  return { s, f, h: champion(s, f), hall: hallOf(s, f) };
}
const wait = (s, n) => {
  for (let i = 0; i < n * 4; i++) tick(w, s);
};
const resolve = (s) => gemStep(w, s, () => {});
const at = (u, p) => Object.assign(u, { x: p.x, z: p.z, wp: null, dest: null });
for (let i = 0; i < 3; i++) {
  const { s, f, h, hall } = start(i);
  const g = s.gems[i];
  assert(w.free(g.x, g.z));
  for (const unit of owned(s, f).slice(0, 2)) at(unit, g);
  owned(s, f)[1].kind = "sw";
  s.tide = { ...h, id: -15, water: true, x: g.x, z: g.z };
  resolve(s);
  assert(onGround(g));
  delete s.tide;
  command(w, [h], g);
  wait(s, 26); // As fronteiras neutras ficam a cerca de 195 m da saída.
  assert.equal(cargo(s, h)[0], g);
  const restored = JSON.parse(JSON.stringify(s));
  migrate(w, restored);
  const team = restored.teams[i],
    a = champion(restored, team),
    b = hallOf(restored, team);
  assert.equal(cargo(restored, a)[0].i, i);
  b.hp = 1200;
  at(a, b.gate);
  const before = team.stock.slice();
  resolve(restored);
  resolve(restored);
  assert.deepEqual(
    team.stock,
    before.map((n, k) => n + GEMAS.tipos[i].renda[k]),
  );
  assert.equal(b.hp, i === 2 ? 1450 : 1200);
  assert.equal(team.gemDeliveries[i], 1);
  assert.equal(cargo(restored, a).length, 0);
  restored.time += GEMAS.retorno;
  resolve(restored);
  assert(onGround(restored.gems[i]));
  assert.equal(team.gemDeliveries[i], 1);
}
{
  // Dois rivais caem em sequência. O jogador recolhe as três gemas.
  const { s, h: player, f: home } = start();
  const f = s.teams[2], h = champion(s, f);
  const rival = s.teams[1],
    enemy = champion(s, rival);
  const point = w.near({ x: 0, z: 44 });
  at(h, point);
  for (const g of s.gems) at(g, point);
  resolve(s);
  assert.equal(cargo(s, h).length, 3);
  at(enemy, point);
  s.strikes.push({
    at: s.time + 0.25,
    travel: 0.25,
    d: 1000,
    team: rival.id,
    from: enemy.id,
    target: h.id,
  });
  tick(w, s);
  assert(!champion(s, f));
  assert(s.gems.every((g) => g.dropped && onGround(g)));
  const restored = JSON.parse(JSON.stringify(s));
  migrate(w, restored);
  wait(restored, 1);
  assert.equal(
    cargo(restored, champion(restored, restored.teams[1])).length,
    3,
  );
  wait(s, 1);
  assert.equal(cargo(s, enemy).length, 3);
  // Levar a um Salão alheio não dá bônus a nenhum dos lados.
  at(enemy, hallOf(s, f).gate);
  resolve(s);
  assert(!rival.gemDeliveries && !f.gemDeliveries);
  at(enemy, point);
  wait(s, 16);
  assert(!champion(s, f));
  at(player, point);
  enemy.hp = 0;
  tick(w, s);
  wait(s, 1);
  assert.equal(cargo(s, player).length, 3);
  assert.equal(startRecall(s, home, player), null);
  wait(s, 6);
  assert.deepEqual(home.gemDeliveries, [1, 1, 1]);
  assert(!rival.gemDeliveries);
}
{
  const { s, h } = start();
  delete s.gems;
  migrate(w, s);
  assert.equal(s.gems.length, 3);
  migrate(w, s);
  assert.equal(s.gems.length, 3);
  const g = s.gems[0];
  at(h, g);
  const other = champion(s, s.teams[2]);
  at(other, g);
  resolve(s);
  assert.equal(cargo(s, h).length + cargo(s, other).length, 1);
}
for (let i = 0; i < 3; i++) {
  const { s, h, f } = start(i);
  at(h, { x: 0, z: 43 });
  h.hp = 120;
  h.hurt = 0;
  wait(s, REGENERACAO.espera);
  assert.equal(h.hp, 120);
  wait(s, 1);
  assert.equal(h.hp, 124);
  h.hit = s.time;
  wait(s, REGENERACAO.espera);
  assert.equal(h.hp, 124);
  const rival = s.teams[(i + 1) % 3];
  s.strikes.push({
    at: s.time + 0.25,
    d: 20,
    travel: 0.25,
    target: h.id,
    from: champion(s, rival).id,
    team: rival.id,
  });
  tick(w, s);
  const hurt = h.hp;
  assert(hurt < 124 && !h.regenerating);
  wait(s, 6);
  assert.equal(h.hp, hurt);
  wait(s, 70);
  assert.equal(h.hp, life(f));
}
{
  // A IA precisa encontrar a carga pela própria visão, voltar e depositá-la.
  const { s } = start();
  const rival = s.teams[1],
    enemy = champion(s, rival);
  rival.auto = true;
  rival.civilOnly = false;
  const g = s.gems[1];
  at(enemy, w.near({ x: g.x + 6, z: g.z }));
  g.dropped = true;
  assert(dist(enemy, g) > GEMAS.coleta);
  wait(s, 55);
  assert.equal(rival.gemDeliveries?.[g.i], 1);
  assert(!cargo(s, enemy).length);
}
for (const kinds of [
  ["sw", "sp", "ar", "ar", "lc", "hc"],
  Array(6).fill("lc"),
  Array(6).fill("sw"),
]) {
  const { s, f, h } = start();
  at(h, { x: 0, z: 43 });
  h.angle = 0;
  const group = owned(s, f).slice(0, 6);
  for (const [i, u] of group.entries()) {
    at(u, h);
    u.kind = kinds[i];
    u.hp = stats[u.kind][0];
  }
  assert(requestEscort(w, s, kinds));
  assert.equal(guards(s, f).length, 6);
  for (const u of group) assert(pace(s, u) < pace(s, h));
  wait(s, 6);
  for (const a of group) {
    assert(dist(a, h) > 3, "folga do herói");
    for (const b of group)
      if (a !== b) assert(dist(a, b) > 2, "espaço entre soldados");
  }
  for (let j = 0; j < 60; j++) {
    tick(w, s, { x: j < 30 ? 1 : -1, z: 0 });
    for (const u of group) {
      assert(w.free(u.x, u.z));
      assert(w.clearLine({ x: u.prevX, z: u.prevZ }, u));
      assert(dist(u, { x: u.prevX, z: u.prevZ }) < pace(s, h) * 0.25 + 0.001);
    }
  }
  wait(s, 10);
  for (const u of group) assert(dist(h, u) > 2.7 && dist(h, u) < 22);
}
console.log(
  "Gemas OK • transporte, morte, disputa, recuperação, Salão, IA, salvamento, cura e três formações.",
);
