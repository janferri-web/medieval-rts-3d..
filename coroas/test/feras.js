import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, migrate, creatureType, expedition } from "../src/game.js";
import { dist } from "../src/world.js";
import { beastStep } from "../src/beasts.js";

const raw = (_s, _u, n) => n;
const open = { clearLine: () => true, free: () => true };
const unit = (id, x, z) => ({ id, team: id % 3, kind: "hero", hp: 300, x, z });
function arena(index, units) {
  const e = expedition(w)[index];
  e.x = e.z = e.guard.z = e.guard.x = 0;
  const s = { time: 0, units, fieldIds: [] };
  const k = creatureType(e);
  function step(count = 1, world = open) {
    for (let i = 0; i < count; i++) {
      s.time += 0.25;
      beastStep(world, s, e, k, raw);
    }
  }
  return { s, e, g: e.guard, step, k };
}
{
  const t = unit(1, 0, 9),
    b = unit(2, 0, 6),
    c = unit(3, 3, 6);
  const { g, step } = arena(3, [t, b, c]);
  step();
  assert.equal(g.action, "charge");
  b.x = 4;
  step(2);
  assert.equal(t.hp, 300);
  step(2);
  assert.equal(b.hp, 300);
  assert.equal(c.hp, 300);
}
{
  const t = unit(1, 0, 9),
    b = unit(2, 0, 11);
  const { g, step } = arena(3, [t, b]);
  step();
  step(4);
  Object.assign(g, JSON.parse(JSON.stringify(g)));
  step(2);
  assert.equal(t.hp, 273);
  assert.equal(b.hp, 300);
  assert(!g.attack);
}
{
  const list = [unit(1, 0, 2), unit(2, 2, 2), unit(3, 0, -3), unit(4, 0, 6)];
  const { g, step } = arena(10, list);
  step(3);
  assert.equal(g.action, "swipe");
  assert.equal(list[0].hp, 300);
  step();
  assert.deepEqual(
    list.map((t) => t.hp),
    [266, 266, 300, 300],
  );
}
{
  const list = [
    unit(1, 0, 2),
    unit(2, 2, 2),
    unit(3, 0, -3),
    unit(4, 0, 6),
    unit(5, 0, 1),
  ];
  list[1].roll = { until: 2 };
  list[4].tower = 0;
  const { g, step } = arena(0, list);
  step(5);
  assert.equal(g.action, "slam");
  assert.deepEqual(
    list.map((t) => t.hp),
    [256, 300, 256, 300, 300],
  );
}
{
  const t = unit(1, 0, 13);
  const { s, g, step } = arena(7, [t]);
  step();
  assert.equal(g.prey, undefined);
  g.attacker = t.id;
  g.hurt = s.time;
  step();
  assert.equal(g.prey, t.id);
  t.z = 30;
  g.hp -= 12;
  g.contrib = [12, 0, 0];
  step(40);
  assert(g.hp === g.max && !g.contrib && g.prey == null);
}
{
  const t = unit(1, 0, 2);
  const { g, step } = arena(7, [t]);
  step(4, { clearLine: () => false, free: () => true });
  assert(!g.prey && !g.attack);
  step();
  assert(g.attack);
  t.z = 6;
  step(2);
  assert.equal(t.hp, 300);
}
{
  const s = create(w);
  delete s.faunaVersion;
  const g = s.events[3].guard;
  Object.assign(g, { kind: "wolf", max: 144, hp: 72 });
  const old = JSON.parse(JSON.stringify(s));
  const data = migrate(w, old);
  const converted = data.events[3].guard;
  assert.equal(converted.kind, "boar");
  assert.equal(converted.hp, 82.5);
  assert.equal(migrate(w, data).events[3].guard.hp, 82.5);
}
{
  const t = unit(1, 0, 2);
  const { g, step } = arena(7, [t]);
  g.weaken = 2;
  step(3);
  assert.equal(t.hp, 294);
}
let n = 0;
for (const seed of [1, 23, 89, 900]) {
  const s = create(w, seed % 3, 1, seed);
  for (const e of s.events) {
    if (e.index === 6) continue;
    const g = e.guard,
      k = creatureType(e);
    const t = unit(1, 0, 0);
    t.kind = "w";
    for (let j = 0; j < 60; j++) {
      t.x = e.x + Math.sin(j * 0.7) * 8;
      t.z = e.z + Math.cos(j * 0.7) * 8;
      if (w.free(t.x, t.z) && w.clearLine(g, t)) break;
    }
    assert(w.clearLine(g, t));
    s.units = [t];
    let struck = false;
    for (let j = 0; j < 100; j++) {
      s.time += 0.25;
      if (j === 22) {
        struck = t.hp < 300;
        t.x = e.x + 40;
        t.z = e.z + 40;
      }
      const prev = { x: g.x, z: g.z };
      beastStep(w, s, e, k, raw);
      assert(w.free(g.x, g.z) && w.clearLine(prev, g));
      assert(dist(g, e) <= k.limite + 0.001);
    }
    assert(struck, `Sem ataque em ${e.index} seed ${seed}`);
    assert(dist(g, e) < 3.5);
    n++;
  }
}
console.log(
  n,
  "caçadas no mapa real. Ataques, desvios, dano em área, colisões, retorno e migração OK.",
);

// A mesma distância da toca deve valer nos dois extremos da patrulha.
for (const i of [7, 3, 10, 0]) {
  for (const off of [-2.5, 2.5]) {
    const t = unit(5, 0, 0);
    const { g, k, step } = arena(i, [t]);
    g.z = off;
    t.z = k.alerta + 0.05;
    step();
    assert.equal(g.prey, undefined);
    assert.equal(g.warning, undefined);
    t.z = k.alerta - 0.05;
    step();
    if (k.aviso) {
      assert.equal(g.warning, t.id);
      assert.equal(g.prey, undefined);
      t.z = k.alerta + 0.05;
      step();
      assert.equal(g.warning, undefined);
      assert.equal(g.prey, undefined);
      t.z = k.alerta - 0.05;
      step(k.aviso * 4);
      assert.equal(g.prey, undefined);
      step();
    }
    assert.equal(g.prey, t.id);
    t.z = k.limite + 0.25;
    step();
    assert.equal(g.prey, undefined);
  }
}
{
  const a = unit(1, 0, 9.5),
    b = unit(2, 0, 15);
  const { g, step } = arena(7, [a, b]);
  step(4);
  a.z = 14;
  b.z = 9.5;
  step(2);
  assert.equal(g.prey, undefined);
  assert.equal(g.warning, b.id);
  b.z = 5;
  step();
  assert.equal(g.prey, b.id);
}
// Atravessar a trilha em um instante de esquiva não causa dano no passo seguinte.
{
  const a = unit(5, 0, 8),
    b = unit(8, 0, 15);
  const { g, s, step } = arena(3, [a, b]);
  step();
  b.z = 4;
  b.roll = { until: 1.25 };
  step(6);
  assert.equal(b.hp, 300);
  assert.equal(a.hp, 273);
  assert.equal(a.beastImpact.action, "charge");
  assert.equal(a.beastImpact.at, a.hurt);
  assert(g.z <= a.z - 3.1);
  assert(g.impact <= s.time);
}
{
  const t = unit(4, 0, 2);
  const { g, step } = arena(10, [t]);
  step(4);
  const first = g.side;
  step(8);
  assert.equal(g.side, -first);
}
// Não premiar mais uma toca que um guardião ou o chefe.
const { VARKOR } = await import("../src/config/melhorias.js");
const ladder = [7, 3, 10, 0]
  .map((index) => creatureType({ index }))
  .concat(VARKOR);
for (let i = 1; i < ladder.length; i++) {
  assert(ladder[i].xp > ladder[i - 1].xp);
  assert(ladder[i].ouro > ladder[i - 1].ouro);
  if (i < 4) assert(ladder[i].dano > ladder[i - 1].dano);
}
console.log(
  "Territórios, avisos independentes, investida, esquiva e recompensas progressivas OK",
);

// A animação não pode empurrar o guerreiro para dentro de uma construção.
{
  const { hitMotion, attackMotion } = await import("../src/animals/Contact.js");
  const { Group } = await import("three");
  const r = new Group();
  const world = { ...open, h: () => 0 };
  const t = unit(3, 0, 2);
  const { g, step, s } = arena(7, [t]);
  step(3);
  assert.equal(t.hp, 288);
  attackMotion(r, g, s.time, world);
  assert(r.position.z > 0 && r.position.z < t.z);
  const blocked = { ...world, clearLine: () => false };
  r.position.set(0, 0, 2);
  hitMotion(r, t, s.time + 0.1, blocked);
  assert.equal(r.position.z, 2);
  hitMotion(r, t, s.time + 0.1, world);
  const kick = r.position.z - 2;
  assert(kick > 0);
  t.beastImpact.block = true;
  r.position.set(0, 0, 2);
  hitMotion(r, t, s.time + 0.1, world);
  assert(r.position.z - 2 < kick * 0.25);
  assert.equal(t.z, 2);
}
// O golpe preparado respeita o limite da toca mesmo que a área o ultrapasse.
{
  const t = unit(2, 0, 25);
  const { g, step } = arena(0, [t]);
  g.z = 23;
  g.prey = t.id;
  step();
  assert(g.attack);
  t.z = 27;
  step(4);
  assert.equal(t.hp, 300);
}
// Salvar no meio da investida mantém o acerto já registrado.
{
  const t = unit(1, 0, 9),
    b = unit(2, 0, 15);
  const a = arena(3, [t, b]);
  a.step();
  b.z = 5.2;
  a.step(4);
  assert.equal(b.hp, 273);
  const restored = JSON.parse(JSON.stringify({ s: a.s, e: a.e }));
  restored.s.time += 0.25;
  beastStep(open, restored.s, restored.e, a.k, raw);
  assert.deepEqual(
    restored.s.units.map((u) => u.hp),
    [273, 273],
  );
}
console.log("Contato, recuo, bloqueio, fuga e retomada após salvar OK.");
