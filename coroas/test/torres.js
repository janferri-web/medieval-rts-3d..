import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, champion, tick, migrate, workers, stats } from "../src/game.js";
import { setPilot, requestEscort } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { sources } from "../src/sight.js";
import {
  towersOf,
  garrison,
  useTower,
  towerAction,
  raiseTower,
  shelter,
  towerError,
} from "../src/towers.js";
import { TORRES } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";

// Torres de defesa: erguidas pelo herói e pelo rei, abrigam soldados,
// ampliam a visão e dão alcance longo aos arqueiros.
const lines = [];
const run = (s, sec) => {
  for (let j = 0; j < sec * 4; j++) tick(w, s);
};
function begin(i = 0, seed = 1200) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  f.stock = [900, 900, 900, 900];
  return { s, f, h };
}
// Põe o herói num ponto livre entre a aldeia e o centro.
function field(s, h, k = 0.55) {
  const t = w.towns[h.team];
  Object.assign(h, w.near({ x: t.x * k, z: t.z * k }), { angle: 0, dest: null, wp: null });
  h.prevX = h.x;
  h.prevZ = h.z;
}
function troops(s, f, kinds, at) {
  const list = workers(s, f).slice(0, kinds.length);
  list.forEach((u, i) => {
    Object.assign(u, w.near({ x: at.x + 3 + i, z: at.z + 3 }), {
      kind: kinds[i],
      hp: stats[kinds[i]][0],
      mode: "idle",
      job: null,
      bag: null,
      dest: null,
      wp: null,
    });
  });
  return list;
}

// 1. Herói ergue: paga o custo, constrói só com alguém por perto, fica pronta em ~18 s.
let built;
{
  const { s, f, h } = begin();
  field(s, h);
  const stock = f.stock.slice();
  assert.equal(towerAction(w, s, f, h).kind, "raise");
  const r = useTower(w, s, f, h);
  assert(r.ok, r.msg);
  const b = r.site;
  assert.deepEqual(
    f.stock,
    stock.map((n, i) => n - [75, 0, 50, 20][i]),
  );
  assert(b.field && b.started && !b.ready);
  assert(dist(b, h) < 22);
  // Herói longe: a obra não anda.
  const back = { x: h.x, z: h.z };
  Object.assign(h, w.near(w.towns[f.id]));
  run(s, 5);
  assert.equal(b.progress, 0);
  Object.assign(h, w.near(b.gate), { dest: null, wp: null });
  let t = 0;
  while (!b.ready && t < 40) {
    run(s, 0.25);
    t += 0.25;
  }
  assert(b.ready, "pronta");
  assert(t >= TORRES.obra - 0.5 && t <= TORRES.obra + 0.5, "tempo " + t);
  lines.push(`herói ergue a torre: −75 madeira −50 ouro −20 ferro; parada sem construtor; pronta em ${t} s`);
  // Visão: luz de TORRES.visao no lugar da torre.
  const light = sources(s, f.id).find((l) => l.x === b.x && l.z === b.z);
  assert.equal(light.r, TORRES.visao);
  lines.push(`visão da torre: ${TORRES.visao} m (herói: 45 m)`);
  built = { s, f, h, b, back };
}

// 2. Abrigar: escolta e soldados livres entram; cavalaria não sobe; máximo 4.
{
  const { s, f, h, b } = built;
  const list = troops(s, f, ["ar", "ar", "sw", "sp", "lc", "ar"], b.gate);
  list[0].escort = list[1].escort = true;
  f.squad = ["ar", "ar"];
  f.escortRequested = true;
  assert.equal(towerAction(w, s, f, h).kind, "shelter");
  const r = useTower(w, s, f, h);
  assert(r.ok, r.msg);
  run(s, 12);
  const inside = garrison(s, b);
  assert.equal(inside.length, TORRES.vagas);
  assert(!inside.some((u) => u.kind === "lc"));
  assert.equal(inside.filter((u) => u.kind === "ar").length, 3);
  assert(!inside.some((u) => u.escort));
  assert.equal(f.squad.length, 0);
  assert.equal(f.escortRequested, false);
  for (const u of inside) assert(dist(u, b) < 2);
  lines.push("abrigar: 4 vagas (3 arqueiros + 1 infantaria), cavalaria fica fora; escolta abrigada sai do pedido (sem pagar substituto)");
  built.list = list;
}

// 3. Arqueiro abrigado acerta a 30 m (fora dos 19 m normais); abrigados quase não sofrem dano.
{
  const { s, f, b } = built;
  const rivals = s.teams[1];
  const foe = s.units.find((u) => u.team === 1 && u.kind === "w");
  const dir = { x: b.x - w.towns[f.id].x, z: b.z - w.towns[f.id].z },
    len = Math.hypot(dir.x, dir.z);
  const spot = w.near({ x: b.x + (dir.x / len) * 31, z: b.z + (dir.z / len) * 31 });
  Object.assign(foe, spot, { kind: "sw", hp: 900, job: null, bag: null, dest: null, wp: null, mode: "idle", prevX: spot.x, prevZ: spot.z });
  const d = dist(foe, b);
  assert(d > stats.ar[2] + 2 && d < TORRES.arqueiro.alcance, "distância " + d);
  rivals.auto = false;
  const hp = foe.hp;
  run(s, 6);
  assert(foe.hp < hp - 40, "arqueiros da torre " + foe.hp);
  lines.push(`arqueiros abrigados acertam a ${d.toFixed(1)} m (alcance normal ${stats.ar[2]} m): −${Math.round(hp - foe.hp)} PV em 6 s`);
  // Golpe direto num abrigado: só 25% passa.
  const u = garrison(s, b)[0];
  u.hp = 50;
  s.strikes.push({ at: s.time + 0.25, travel: 0.25, from: foe.id, team: 1, target: u.id, d: 40 });
  tick(w, s);
  assert(u.hp >= 50 - 40 * (1 - TORRES.protecao) - 0.01);
  lines.push(`abrigado recebe ${Math.round((1 - TORRES.protecao) * 100)}% do dano e recupera ${TORRES.cura} PV/s`);
  foe.hp = 0;
  run(s, 1);
}

// 4. Save/load com torre guarnecida.
{
  const { s, b } = built;
  const copy = migrate(w, JSON.parse(JSON.stringify(s)));
  assert.equal(copy.sites[b.id].field, true);
  assert.equal(copy.units.filter((u) => u.tower === b.id).length, TORRES.vagas);
  run(copy, 2);
  assert.equal(copy.units.filter((u) => u.tower === b.id).length, TORRES.vagas);
  lines.push("save/reload: torre de campo e 4 abrigados preservados");
}

// 5. Esvaziar e destruição: todos voltam ao chão, em células livres.
{
  const { s, f, h, b } = built;
  assert.equal(towerAction(w, s, f, h).kind, "vacate");
  const r = useTower(w, s, f, h);
  assert(r.ok);
  assert.equal(garrison(s, b).length, 0);
  for (const u of built.list) if (u.hp > 0) assert(w.free(u.x, u.z) || u.kind === "lc");
  // Abriga de novo e derruba a torre.
  shelter(w, s, f, b, built.list);
  run(s, 10);
  const n = garrison(s, b).length;
  assert(n > 0);
  b.hp = 0;
  b.ready = false;
  b.destroyed = s.time;
  run(s, 0.5);
  assert.equal(garrison(s, b).length, 0);
  assert(built.list.filter((u) => u.hp > 0 && u.tower == null).length >= n);
  lines.push(`esvaziar e queda da torre: ${n} soldados devolvidos ao chão, vivos`);
}

// 6. Limite por reino e falta de recursos.
{
  const { s, f, h } = begin(1, 1300);
  let made = 0;
  for (let k = 0; k < 8; k++) {
    field(s, h, 0.3 + k * 0.08);
    if (raiseTower(w, s, f, h)) made++;
  }
  const own = towersOf(s, f).length;
  assert(own <= TORRES.max);
  assert.equal(towerError(s, f), "Limite de " + TORRES.max + " torres");
  const g = begin(2, 1301);
  g.f.stock = [10, 0, 10, 0];
  field(g.s, g.h);
  assert.equal(towerAction(w, g.s, g.f, g.h).error, "Faltam recursos");
  lines.push(`limite de ${TORRES.max} torres por reino (a da aldeia conta); sem recursos o botão avisa`);
}

// 7. Rei (IA): partidas de 900 s erguem e guarnecem torres; nada duplicado.
for (const seed of [1401, 1402]) {
  const s = create(w, 0, 1, seed);
  openTown(w, s);
  run(s, 900);
  const ids = s.units.map((u) => u.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const u of s.units)
    if (u.tower != null) {
      const b = s.sites[u.tower];
      assert(b.ready && b.hp > 0 && b.team === u.team);
    }
  for (const b of s.sites.filter((b) => b.type === "torre"))
    assert(s.units.filter((u) => u.tower === b.id).length <= TORRES.vagas);
  const fields = s.teams.map((f) => s.sites.filter((b) => b.field && b.team === f.id).length);
  const held = s.teams.map((f) => s.units.filter((u) => u.team === f.id && u.tower != null).length);
  lines.push(`IA ${seed} (900 s): torres de campo ${fields.join("/")}, abrigados ${held.join("/")}, ids únicos, vencedor ${s.winner ?? "—"}`);
}

console.log("Torres OK\n  • " + lines.join("\n  • "));
