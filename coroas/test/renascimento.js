// Melhoria 9 — renascimento por nível.
// Tabela 1–3 → 15 s, 4–6 → 20 s, 7–9 → 25 s, 10–12 → 35 s, 13–15 → 45 s;
// mantém XP, itens e especialização; libera reservas e repete a escolta
// com um toque; cancela se o reino cai ou a partida termina; a IA segue a
// mesma regra; save/reload e save antigo sem herói duplicado.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, tick, champion, migrate, owned, stats } from "../src/game.js";
import { setPilot, guards, requestEscort } from "../src/pilot.js";
import { level, milestones, life, selectTalent } from "../src/legacy.js";
import { respawnTime, RENASCIMENTO } from "../src/config/melhorias.js";

const out = [];
const ok = (m) => out.push("  • " + m);
const step = (s, n = 0.25) => {
  for (let i = 0; i < Math.round(n * 4); i++) tick(w, s);
};
function scene(seed = 901, lvl = 1) {
  const s = create(w, 0, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[0];
  f.heroXP = milestones[lvl - 1];
  const h = champion(s, f);
  h.xp = f.heroXP;
  Object.assign(h, { x: 0, z: 40, prevX: 0, prevZ: 40, dest: null });
  return { s, f, h };
}
const heroes = (s, f) => s.units.filter((u) => u.team === f.id && u.kind === "hero");
const kill = (s, h) => {
  h.hp = 0;
  tick(w, s);
};
// Passos até o herói voltar.
function wait(s, f, max = 60) {
  let n = 0;
  while (!champion(s, f) && n < max * 4) {
    tick(w, s);
    n++;
  }
  return n / 4;
}

// 1. Tabela da configuração.
{
  const want = [15, 15, 15, 20, 20, 20, 25, 25, 25, 35, 35, 35, 45, 45, 45];
  assert.deepEqual(
    want.map((_, i) => respawnTime(i + 1)),
    want,
  );
  assert.equal(RENASCIMENTO.length, 5);
  ok("tabela: níveis 1–15 → " + want.join("/") + " s");
}

// 2. Cada faixa: tempo exato, mesmo herói, XP, itens e especialização.
const measured = [];
for (const lvl of [1, 3, 4, 6, 7, 9, 10, 12, 13, 15]) {
  const { s, f, h } = scene(901, lvl);
  assert.equal(level(f), lvl);
  if (lvl >= 7) {
    f.perks = [0, -1, -1, -1];
    selectTalent(f, h, 1, 2);
  }
  f.pack = [3];
  f.coins = 77;
  const keep = JSON.stringify([f.heroXP, f.perks, f.specVersion, f.pack, f.coins]);
  kill(s, h);
  assert.equal(f.revive - s.time, respawnTime(lvl));
  const t = wait(s, f);
  const back = champion(s, f);
  assert(back, "voltou");
  assert.equal(heroes(s, f).length, 1, "um herói só");
  assert(Math.abs(t - respawnTime(lvl)) <= 0.25, `nível ${lvl}: ${t} s`);
  assert.equal(back.hp, life(f));
  assert.equal(JSON.stringify([f.heroXP, f.perks, f.specVersion, f.pack, f.coins]), keep, "mantém XP, especialização, itens e ouro pessoal");
  assert.equal(level(f), lvl);
  measured.push(`${lvl}:${t}`);
}
ok("medido (nível:s) " + measured.join(" ") + "; XP, especialização, itens e ouro pessoal mantidos");

// 3. A IA segue a mesma regra.
{
  const { s } = scene(902);
  const g = s.teams[1];
  g.heroXP = milestones[9];
  const r = champion(s, g);
  r.xp = g.heroXP;
  kill(s, r);
  assert.equal(g.revive - s.time, respawnTime(10));
  const t = wait(s, g);
  assert(champion(s, g) && Math.abs(t - 35) <= 0.25, String(t));
  ok("IA (nível 10): renasce em 35 s");
}

// 4. Reservas liberadas; um toque repete a última escolta ao renascer.
for (const again of [false, true]) {
  const { s, f, h } = scene(903, 5);
  const kinds = ["sw", "sw", "ar"];
  owned(s, f)
    .filter((u) => u.kind === "w")
    .slice(0, 3)
    .forEach((u, j) => Object.assign(u, { kind: kinds[j], hp: stats[kinds[j]][0], job: null, mode: "idle" }));
  assert(requestEscort(w, s, kinds));
  step(s, 1);
  assert.equal(guards(s, f).length, 3);
  kill(s, h);
  assert.equal(guards(s, f).length, 0, "reservas liberadas");
  assert.deepEqual(f.squad, []);
  assert.deepEqual(f.lastSquad, kinds);
  if (again) f.reEscort = true;
  wait(s, f);
  assert(champion(s, f));
  if (again) {
    assert(f.escortRequested && f.squad.join() === kinds.join(), "escolta repetida");
    step(s, 1);
    assert.equal(guards(s, f).length, 3, "conforme disponibilidade");
    assert(!f.reEscort);
  } else assert(!f.escortRequested);
  const ids = s.units.map((u) => u.id);
  assert.equal(new Set(ids).size, ids.length);
}
ok("reservas liberadas na queda; 'Escolta' na espera repete o pedido (3/3 livres) e sem toque não pede nada");

// 5. Reino eliminado e partida encerrada cancelam.
{
  const { s, f, h } = scene(904);
  kill(s, h);
  assert(f.revive > s.time);
  s.sites.find((b) => b.team === 0 && b.type === "salao").hp = 0;
  step(s, 1);
  assert(f.dead && f.revive == null);
  step(s, 30);
  assert.equal(heroes(s, f).filter((u) => u.hp > 0).length, 0);
  const b = scene(905);
  kill(b.s, b.h);
  b.s.winner = 1;
  step(b.s, 30);
  assert(!champion(b.s, b.f));
  ok("reino eliminado cancela o renascimento; partida encerrada não traz o herói");
}

// 6. Save/reload durante a espera e save antigo (regra fixa de 45 s).
{
  const { s, f, h } = scene(906, 8);
  kill(s, h);
  step(s, 10);
  const r = migrate(w, JSON.parse(JSON.stringify(s)));
  const f2 = r.teams[0];
  assert.equal(f2.revive - r.time, 15);
  const t = wait(r, f2);
  assert(Math.abs(t + 10 - 25) <= 0.25, String(t));
  assert.equal(heroes(r, f2).length, 1);
  const old = scene(907, 2);
  kill(old.s, old.h);
  old.f.revive = old.s.time + 45;
  delete old.f.reviveTotal;
  const o = migrate(w, JSON.parse(JSON.stringify(old.s)));
  const t2 = wait(o, o.teams[0]);
  assert(Math.abs(t2 - 45) <= 0.25 && heroes(o, o.teams[0]).length === 1);
  ok("save aos 10 s (nível 8): volta aos 25 s, um herói; save antigo mantém os 45 s gravados");
}
console.log("Renascimento por nível OK\n" + out.join("\n"));
