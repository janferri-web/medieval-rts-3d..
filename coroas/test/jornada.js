import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import {
  create,
  tick,
  champion,
  owned,
  site,
  cast,
  migrate,
  command,
  stats,
  engage,
} from "../src/game.js";
import { incoming, cooldown } from "../src/heroes.js";
import { dist } from "../src/world.js";
import { respawnTime } from "../src/config/melhorias.js";
import { level } from "../src/legacy.js";
import {
  attackNearest,
  defend,
  requestEscort,
  setPilot,
  guards,
  upgrade,
  skillPoints,
  halt,
} from "../src/pilot.js";

function fresh(i = 0, seed = 503) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  const f = s.teams[i],
    h = champion(s, f);
  return { s, f, h };
}
function run(s, secs, input = null) {
  for (let j = 0; j < secs * 4; j++) {
    tick(w, s, input);
    for (const u of s.units)
      assert(
        w.free(u.x, u.z) && !u.stuck,
        JSON.stringify([s.time, u.kind, u.id, u.x, u.z, u.stuck]),
      );
  }
}
for (let i = 0; i < 18; i++) {
  let { s, f, h } = fresh(i % 3, i + 550);
  const q = [
    ["ar", "lc", "sp"],
    ["hc", "hc", "ha"],
    ["sw", "sp", "ar"],
    ["lc", "lc", "lc"],
    ["ar", "ar", "ar"],
    ["ha", "sp", "sw"],
  ][Math.floor(i / 3)];
  assert(!requestEscort(w, s, ["hero"]));
  assert(!requestEscort(w, s, ["w"]));
  assert(!requestEscort(w, s, [...q, ...q, "lc"]));
  // Teste de mobilização isolado de invasões.
  for (const team of s.teams) if (team !== f) team.auto = false;
  assert(requestEscort(w, s, q));
  const origin = { x: h.x, z: h.z };
  run(s, 179);
  assert.deepEqual(
    guards(s, f)
      .map((u) => u.kind)
      .sort(),
    q.slice().sort(),
  );
  assert(
    f.auto &&
      !f.civilOnly &&
      f.history?.length &&
      f.delivered.every((n) => n > 0),
  );
  assert(dist(h, origin) < 2 && !h.dest);
  assert(!h.cool?.some(Boolean) && !f.items?.length);
  for (const team of s.teams) team.auto = team.id === s.player;
  command(w, [h], { x: 0, z: 0 });
  run(s, 7);
  assert(dist(h, origin) > 12);
  assert(guards(s, f).every((u) => dist(u, h) < 17));
  const copy = JSON.parse(JSON.stringify(s));
  migrate(w, copy);
  run(copy, 1);
  const t = copy.teams[s.player];
  assert(t.heroMode && guards(copy, t).length === 3);
  assert(requestEscort(w, copy, [q[0]]));
  assert.deepEqual(
    guards(copy, t).map((u) => u.kind),
    [q[0]],
  );
  assert(requestEscort(w, copy, []));
  assert.equal(guards(copy, t).length, 0);
  setPilot(copy, false);
  assert(!t.heroMode && !t.auto);
}
console.log(
  "18 formações • composição, IA civil e militar, marcha, salvamento e dispensa OK",
);
for (let i = 0; i < 3; i++) {
  const { s, f, h } = fresh(i);
  const start = { x: h.x, z: h.z };
  run(s, 1, { x: 1, z: 0 });
  assert(h.x > start.x + 3);
  const x = h.x;
  run(s, 1);
  assert(Math.abs(x - h.x) < 0.2);
  assert.equal(attackNearest(w, s), "Nenhum alvo próximo");
  assert(defend(s));
  assert(!defend(s));
  assert(incoming(s, h, 100) <= 65);
  const cd = cooldown(f, 2);
  assert(!upgrade(f, 2));
  h.xp = f.heroXP = 50;
  h.rank = 1;
  f.coins = 30 + 55; // dois graus: 1 ponto + ouro cada
  assert(upgrade(f, 2) && upgrade(f, 2) && !upgrade(f, 2) && !upgrade(f, 0));
  assert.equal(f.coins, 0);
  assert(cooldown(f, 2) < cd && skillPoints(f) === 0);
  run(s, 10);
  assert(defend(s));
  assert.equal(f.path, undefined);
  const u = owned(s, s.teams[(i + 1) % 3])[0];
  Object.assign(h, { x: 0, z: 40 });
  Object.assign(u, { x: 0, z: 45, kind: "sw", hp: stats.sw[0], stun: 244 });
  s.time = 185;
  for (const team of s.teams) if (team !== f) team.auto = false;
  run(s, 2);
  assert(!h.swing);
  assert.equal(attackNearest(w, s), "");
  run(s, 3);
  assert(h.swing && u.hp < stats.sw[0] && f.auto && !f.civilOnly);
  halt(h);
  assert(!h.mark);
  assert(cast(s, h, 2, { x: 0, z: 46 }, w));
  run(s, 1);
  h.hp = 0;
  run(s, 0.25);
  assert(!champion(s, f));
  // Melhoria 9: o tempo de volta depende do nível (antes, 45 s fixos).
  const wait = respawnTime(level(f));
  run(s, wait - 0.25);
  assert(!champion(s, f));
  run(s, 0.25);
  const next = champion(s, f);
  assert(next && next.id !== h.id && next.xp === f.heroXP && f.runes[2] === 2);
}
console.log(
  "Três heróis • joystick, controle manual, defesa, XP, habilidades e retorno OK",
);
