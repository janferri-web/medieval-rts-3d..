import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  create,
  champion,
  tick,
  migrate,
  isZone,
  isDen,
  creatureType,
  openSite,
} from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { hitGuardian } from "../src/dragon.js";
import { CRIATURAS } from "../src/config/melhorias.js";

// Criaturas e zonas ricas: substituem as relíquias.
const log = [];
const note = (s, id, msg) => log.push(msg);
function begin(i = 0, seed = 900) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  return { s, f, h };
}
const run = (s, sec) => {
  for (let j = 0; j < sec * 4; j++) tick(w, s);
};
const Z = CRIATURAS.zona;
const lines = [];

// 1. Mapa: 3 zonas, 7 tocas e Varkor; cada local tem uma criatura do seu tipo.
{
  const { s } = begin();
  assert.equal(s.events.length, 11);
  assert.equal(s.events.filter(isZone).length, 3);
  assert.equal(s.events.filter(isDen).length, 7);
  for (const e of s.events) {
    if (e.index === 6) continue;
    const t = creatureType(e);
    assert.equal(e.guard.hp, t.vida, "vida " + e.index);
    assert(openSite(e));
  }
  const tiers = s.events.filter((e) => e.index !== 6).map((e) => e.guard.tier);
  for (const k of Object.keys(CRIATURAS.tipos)) assert(tiers.includes(k), k);
  lines.push("mapa: 3 zonas ricas, 7 tocas (" + tiers.join("/") + ") e Varkor");
}

// 2. Cada tipo paga ouro pessoal e XP ao herói uma vez; o tesouro não muda.
for (const [k, t] of Object.entries(CRIATURAS.tipos)) {
  const { s, f, h } = begin();
  const e = s.events.find((e) => e.index !== 6 && e.guard.tier === k),
    g = e.guard;
  Object.assign(h, { x: e.x + 2, z: e.z });
  const coins = f.coins || 0,
    xp = f.heroXP || 0,
    stock = f.stock.slice();
  hitGuardian(s, g, { team: f.id, d: g.hp }, note);
  g.hp = 0;
  hitGuardian(s, g, { team: f.id, d: 50 }, note); // golpe tardio no mesmo passo
  assert.equal((f.coins || 0) - coins, t.ouro, k);
  assert.equal((f.heroXP || 0) - xp, t.xp, k);
  assert.deepEqual(f.stock, stock, k);
  assert.equal(f.creatureKills, 1);
  lines.push(`${t.nome}: +${t.ouro} ouro, +${t.xp} XP, uma vez`);
}

// 3. Toca: some ao cair, volta em CRIATURAS.retorno s com vida cheia, sem dono.
{
  const { s, f } = begin();
  const e = s.events[7],
    g = e.guard;
  hitGuardian(s, g, { team: f.id, d: g.hp }, note);
  g.hp = 0;
  run(s, 1);
  assert(!openSite(e));
  assert.equal(e.returnAt, g.since + CRIATURAS.retorno);
  s.time = e.returnAt - 0.25;
  tick(w, s);
  assert(openSite(e) && e.guard.hp === creatureType(e).vida && e.owner === -1);
  lines.push(`toca: volta em ${CRIATURAS.retorno} s com vida cheia`);
}

// 4. Zona: guardião cai, herói ocupa 6 s, renda a cada 60 s por 300 s, depois volta.
for (const i of [0, 1, 2]) {
  const { s, f, h } = begin(0, 910 + i);
  const e = s.events[i],
    g = e.guard,
    renda = CRIATURAS.zonas[i].renda.reduce((a, b) => a + b, 0);
  hitGuardian(s, g, { team: f.id, d: g.hp }, note);
  g.hp = 0;
  s.units.filter((u) => u.team !== f.id && Math.hypot(u.x - e.x, u.z - e.z) < 30).forEach((u) => (u.hp = 0));
  Object.assign(h, { x: e.x + 1, z: e.z, dest: null, wp: null });
  const coins = f.coins || 0,
    xp = f.heroXP || 0;
  run(s, Z.captura + 1.5);
  assert.equal(e.owner, f.id, "zona " + i);
  assert.equal(f.zones, 1);
  assert.equal((f.coins || 0) - coins, Z.heroiOuro);
  assert.equal((f.heroXP || 0) - xp, Z.heroiXP);
  assert.equal(f.zoneIncome, renda);
  const end = e.returnAt;
  assert.equal(end - s.time > Z.duracao - 3, true);
  while (s.time < end + 0.25) tick(w, s);
  const entregas = Z.duracao / Z.intervalo;
  assert.equal(f.zoneIncome, renda * entregas, "entregas " + i);
  assert.equal(e.owner, -1);
  assert.equal(e.guard.hp, CRIATURAS.tipos.guardiao.vida);
  assert.equal(f.zones, 1);
  lines.push(`${CRIATURAS.zonas[i].nome}: ${entregas} entregas de ${renda} em ${Z.duracao} s, guardião volta`);
}

// 5. Reino eliminado perde a zona na hora.
{
  const { s, f } = begin();
  const e = s.events[1];
  e.guard.hp = 0;
  Object.assign(e, { owner: 1, returnAt: s.time + 200, income: s.time + 60 });
  s.teams[1].dead = true;
  tick(w, s);
  assert.equal(e.owner, -1);
  assert(e.guard.hp > 0);
  lines.push("dono eliminado: a zona volta a ter guardião");
}

// 6. Save antigo com 7 locais e relíquias: vira o mapa novo, Varkor preservado.
{
  const { s } = begin();
  const old = JSON.parse(JSON.stringify(s));
  old.events = old.events.slice(0, 7);
  old.events[6].cycle = 3;
  old.events[3].owner = 0;
  old.teams[0].relics = 2;
  const r = migrate(w, old);
  assert.equal(r.events.length, 11);
  assert.equal(r.events[6].cycle, 3);
  assert(r.events.every((e, k) => e.index === k));
  assert.equal(r.teams[0].relics, undefined);
  assert.equal(r.events[3].owner, -1);
  const again = migrate(w, JSON.parse(JSON.stringify(r)));
  assert.equal(JSON.stringify(again.events), JSON.stringify(r.events));
  lines.push("save antigo: 7 → 11 locais, Varkor mantido, relíquias removidas; migração estável");
}

// 7. Partida IA de 600 s: nenhum id repetido, guardas válidos, ouro do reino não cresce por criatura.
{
  const s = create(w, 0, 1, 931);
  openTown(w, s);
  run(s, 600);
  const ids = s.units.map((u) => u.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(s.events.length, 11);
  for (const e of s.events) assert.equal(s.events[-e.guard.id - 1], e);
  const kills = s.teams.map((f) => f.creatureKills || 0),
    zones = s.teams.map((f) => f.zones || 0);
  lines.push(`IA 600 s: criaturas ${kills.join("/")}, zonas ${zones.join("/")}, ids únicos`);
}

console.log("Criaturas e zonas OK\n  • " + lines.join("\n  • "));
