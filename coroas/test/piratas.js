import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  tick,
  assign,
  champion,
  workers,
  site,
  engage,
  cast,
} from "../src/game.js";
import { attackNearest, setPilot } from "../src/pilot.js";
import { pirates, pirateStep, pirateModels, pirateModel } from "../src/pirates.js";
import { PIRATAS as P } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";
import { openTown } from "../src/settlement.js";

function setup(team = 0, good = 2) {
  const s = create(w, team, 1, 87 + team);
  openTown(w, s);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[team];
  f.delivered[good] = 850;
  f.stock[good] = 1300;
  s.time = P.paz - 0.25;
  return { s, f, h: champion(s, f) };
}
function advance(s, n) {
  for (let i = 0; i < n * 4; i++) {
    tick(w, s);
    for (const u of pirates(s)) {
      assert(w.free(u.x, u.z) && !u.stuck);
      if (u.prevX != null) {
        const prev = { x: u.prevX, z: u.prevZ };
        assert(w.clearLine(prev, u));
        assert(dist(prev, u) <= P.ida * 0.25 + 0.001);
      }
    }
  }
}
const raidStart = (s) => advance(s, 0.25 + P.aviso);
const raided = (s) => s.log.filter((e) => e.msg.startsWith("Piratas"));
for (let team = 0; team < 3; team++) {
  // Simulação de economia desde o zero, sem alterar estoques ou relógio.
  const s = create(w, team, 1, 431);
  openTown(w, s);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[team],
    list = workers(s, f);
  ["madeira", "lavoura", "ouro", "ferro"].forEach((k, i) =>
    assign(s, list.slice(3 * i, 3 * i + 3), site(s, f, k)),
  );
  advance(s, P.paz - 0.25);
  assert(!s.raid);
  tick(w, s);
  assert.equal(s.raid.team, team);
  assert.equal(pirates(s).length, 0);
  advance(s, 90);
  assert(!s.raid && f.safeUntil > s.time);
  assert(list.every((u) => workers(s, f).includes(u)));
  assert(raided(s)[0].msg.includes("−"));
}
for (let team = 0; team < 3; team++)
  for (let good = 0; good < 3; good++) {
    const { s, f } = setup(team, good);
    const hp = s.sites.map((b) => b.hp);
    raidStart(s);
    assert.equal(s.raid.good, good);
    assert.equal(pirates(s).length, 3);
    assert.deepEqual(pirates(s).map(pirateModel), pirateModels);
    const savedCrew = JSON.parse(JSON.stringify(pirates(s)));
    assert.equal(pirateModel(savedCrew.pop()), "pirata_veterano");
    assert.equal(pirateModel({ id: -102 }), "pirata_saqueador");
    const control = structuredClone(s);
    delete control.raid;
    control.teams[team].safeUntil = 999;
    advance(s, 76);
    advance(control, 76);
    assert(!s.raid);
    assert.deepEqual(
      s.sites.map((b) => b.hp),
      hp,
    );
    assert.equal(s.units.length, control.units.length);
    assert.equal(s.winner, null);
    for (const t of s.teams)
      for (let i = 0; i < 4; i++)
        assert(
          Math.abs(
            control.teams[t.id].stock[i] -
              t.stock[i] -
              (t === f && i === good ? P.limite : 0),
          ) < 0.001,
        );
  }
for (const change of [
  ({ f }) => (f.stock[2] = 120),
  ({ f }) => (f.delivered[2] = 0),
  ({ f }) => (f.peaceSince = 50),
  ({ s, f }) => (site(s, f, "salao").hp = 980),
  ({ s }) => (s.time = 1479.75),
  ({ s, f }) => Object.assign(champion(s, s.teams[1]), site(s, f, "ouro").gate),
  ({ h }) => Object.assign(h, w.towns[2]),
  ({ f }) => {
    delete f.peaceSince;
    delete f.peaceGoods;
  },
]) {
  const fixture = setup();
  change(fixture);
  tick(w, fixture.s);
  assert(!fixture.s.raid);
}
{
  const { s, f, h } = setup();
  tick(w, s);
  assert(s.raid);
  const enemy = workers(s, s.teams[1])[0];
  s.strikes.push({
    target: enemy.id,
    team: f.id,
    from: h.id,
    d: 5,
    at: s.time + 0.25,
    travel: 0.25,
  });
  tick(w, s);
  assert(!s.raid && f.peaceSince === s.time);
  assert.equal(s.teams[1].peaceSince, s.time);
  assert.equal(f.safeUntil, s.time + P.intervalo);
}
{
  // Salvar no caminho de volta. Interceptar dois e deixar escapar o terceiro.
  const { s } = setup();
  raidStart(s);
  advance(s, 23);
  assert.equal(s.raid.taken, P.limite);
  const saved = JSON.parse(JSON.stringify(s)),
    f = saved.teams[0];
  for (const u of pirates(saved).slice(0, 2))
    saved.strikes.push({
      target: u.id,
      team: 0,
      from: champion(saved, f).id,
      d: 99,
      at: saved.time + 0.25,
      travel: 0.25,
    });
  advance(saved, 50);
  advance(s, 50);
  assert(!saved.raid && !s.raid);
  assert.equal(f.kills, 0);
  assert(Math.abs(f.stock[2] - s.teams[0].stock[2] - 60) < 0.001);
  assert(raided(saved)[0].msg.includes("−30"));
}
{
  const { s, f } = setup(1, 0);
  raidStart(s);
  f.stock[0] = 125;
  advance(s, 70);
  assert.equal(f.stock[0], P.reserva);
}
{
  // O alvo pode ser outro reino, com o mesmo aviso reservado ao dono.
  const { s } = setup(2);
  s.player = 0;
  raidStart(s);
  assert.equal(s.raid.team, 2);
  assert.equal(raided(s).length, 0);
  s.teams[2].dead = true;
  pirateStep(w, s, () => {});
  assert(!s.raid);
}
for (let team = 0; team < 3; team++) {
  const { s, f, h } = setup(team);
  setPilot(s, true);
  f.auto = false;
  raidStart(s);
  const b = s.sites[s.raid.site];
  Object.assign(h, b.gate);
  advance(s, 14);
  const u = pirates(s)[0];
  assert(engage(w, s, f, [h], u));
  assert.equal(attackNearest(w, s), "");

  assert(cast(s, h, 2, u, w));
  advance(s, 2);
  assert(pirates(s).length < 3 || pirates(s).some((t) => t.hp < P.vida));
  for (let i = 0; i < 40 && s.raid; i++) {
    attackNearest(w, s);
    advance(s, 1);
  }
  assert(!s.raid && f.kills === 0 && h.hp > 0);
}
{
  // Trabalho pausado só no posto atingido, sem baixas ou perda de função.
  const { s, f } = setup();
  raidStart(s);
  advance(s, 12);
  const b = s.sites[s.raid.site],
    u = workers(s, f)[0];
  assign(s, [u], b);
  Object.assign(u, b.gate);
  advance(s, 4);
  assert(u.shelterUntil > s.time);
  const p = { x: u.x, z: u.z };
  advance(s, 1);
  assert.equal(dist(p, u), 0);
  advance(s, 12);
  assert.equal(u.job, b.id);
  assert.equal(u.hp, 70);
  assert(u.shelterUntil < s.time);
}
{
  // Uma torre em alcance é suficiente para ferir os invasores, sem receber dano.
  const { s, f } = setup();
  raidStart(s);
  const b = site(s, f, "torre"),
    g = s.sites[s.raid.site].gate;
  Object.assign(b, { x: g.x - 13, z: g.z, ready: true });
  advance(s, 17);
  assert(b.shot && b.hp === 450);
  assert(pirates(s).length < 3 || pirates(s).some((t) => t.hp < P.vida));
  assert.equal(f.peaceSince, 0);
}
{
  const { s, f, h } = setup();
  setPilot(s, true);
  f.auto = false;
  raidStart(s);
  const g = s.sites[s.raid.site].gate;
  Object.assign(h, g);
  const list = workers(s, f).slice(0, 3);
  for (const u of list)
    Object.assign(u, g, { kind: "sw", hp: 155, escort: true });
  f.escortRequested = true;
  advance(s, 15);
  const t = pirates(s)[0];
  if (t) assert(engage(w, s, f, [h], t));
  advance(s, 10);
  assert(list.some((u) => u.swing > 0));
  assert(list.every((u) => u.hp > 0));
  assert(f.kills === 0);
}
console.log(
  "Piratas OK • três economias reais, nove rotas, proteção, aviso, reserva, salvamento, recuperação, heróis e trabalhadores",
);
