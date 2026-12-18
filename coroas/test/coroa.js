import { royalMarch } from "../src/march.js";
import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, champion, site, workers, tick, migrate } from "../src/game.js";
import {
  setPilot,
  attackNearest,
  sidestep,
  skillPoints,
  upgrade,
} from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { gainXP, cooldown } from "../src/heroes.js";
import { royalSupport } from "../src/relief.js";
import { hitGuardian } from "../src/dragon.js";
import {
  level,
  life,
  milestones,
  selectTalent,
  purse,
  trade,
} from "../src/legacy.js";
import { dist } from "../src/world.js";
import { PROGRESSAO, EQUIPAMENTOS, LAMINA } from "../src/config/melhorias.js";
const note = () => {};
function begin(i = 0) {
  const s = create(w, i, 1, 550 + i);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  return { s, f, h };
}
function troops(s, f, n) {
  const list = workers(s, f).slice(0, n);
  for (const u of list) Object.assign(u, { kind: "sw", hp: 155, mode: "idle" });
  return list;
}
for (let i = 0; i < 3; i++) {
  const { s, f, h } = begin(i),
    stock = f.stock.slice();
  const base = cooldown(f, 2);
  assert(!selectTalent(f, h, 0, 1));
  assert(!upgrade(f, 1));
  for (const [j, n] of milestones.entries()) {
    gainXP(s, h, n - (h.xp || 0), note);
    assert.equal(level(f), j + 1);
    assert.equal(h.level, j + 1);
    assert.equal(h.hp, life(f));
    if (j === 4) assert.equal(h.rank, 1);
  }
  assert.equal(skillPoints(f), 8);
  for (let j = 0; j < 3; j++) {
    assert(selectTalent(f, h, j, 1));
    assert(!selectTalent(f, h, j, 0));
  }
  assert(!upgrade(f, 0) && !upgrade(f, 1));
  // Cada grau: 1 ponto + ouro pessoal (30, 55, 85, 120). Sem ouro, não evolui.
  f.coins = 0;
  assert(!upgrade(f, 2));
  assert.equal(skillPoints(f), 8);
  for (let k of [2, 3]) {
    for (let i = 0; i < 4; i++) {
      purse(f, PROGRESSAO.tecnicaOuro[i], s, h);
      assert(upgrade(f, k));
      assert.equal(f.coins, 0);
    }
    purse(f, 999, s, h);
    assert(!upgrade(f, k));
    f.coins = 0;
  }
  assert.equal(skillPoints(f), 0);
  // 1.17: seis espaços, um item ativo por espaço; guardados não dão bônus.
  assert(!trade(s, h, "espada_real"));
  purse(f, 2000, s, h);
  assert(!trade(s, h, "inexistente") && !trade(s, h, "__proto__"));
  const six = ["espada_real", "couraca_ancestral", "botas_imperiais", "elmo_real", "amuleto_elemento", "anel_energia"];
  for (const id of six) {
    assert(trade(s, h, id));
    assert(!trade(s, h, id));
  }
  assert.equal(Object.keys(f.gear).length, 6);
  const paid = 2000 - f.coins;
  assert.equal(paid, six.reduce((n, id) => n + EQUIPAMENTOS[id].preco, 0));
  for (const id of ["sol_imperial", "egide_alvorada", "medalhao_estandarte"]) assert(trade(s, h, id));
  assert.equal(f.gear.arma, "sol_imperial");
  assert(f.owned.includes("espada_real") && Object.keys(f.gear).length === 6);
  assert(cooldown(f, 2) < base);
  // Reequipar um item guardado é gratuito e não duplica nada.
  const purse0 = f.coins,
    owned0 = f.owned.length;
  assert(trade(s, h, "espada_real") && trade(s, h, "sol_imperial"));
  assert.equal(f.coins, purse0);
  assert.equal(f.owned.length, owned0);
  // Vender: 70% do preço, uma única vez; a vida acompanha a proporção.
  h.hp = life(f) / 2;
  assert(trade(s, h, "egide_alvorada", true));
  assert(!trade(s, h, "egide_alvorada", true));
  assert(Math.abs(h.hp - life(f) / 2) < 1e-9);
  assert.equal(f.coins, purse0 + Math.floor(0.7 * EQUIPAMENTOS.egide_alvorada.preco));
  assert(f.gear.armadura == null);
  assert.deepEqual(stock, f.stock);
  const save = JSON.parse(JSON.stringify(s));
  migrate(w, save);
  assert.deepEqual(save.teams[i].gear, f.gear);
  assert.deepEqual(save.teams[i].owned, f.owned);
  // Salvamento antigo (mochila de seis) migra para os espaços sem perder itens.
  const old = JSON.parse(JSON.stringify(s));
  old.teams[i].pack = [6, 7, 8];
  delete old.teams[i].gear;
  delete old.teams[i].owned;
  migrate(w, old);
  assert.deepEqual(old.teams[i].gear, {
    arma: "sol_imperial",
    elmo: "elmo_real",
    armadura: "egide_alvorada",
    anel: "anel_energia",
    botas: "botas_imperiais",
    amuleto: "medalhao_estandarte",
  });
  assert(old.teams[i].pack === undefined);
  h.hp = life(f);
  setPilot(s, false);
  assert.equal(h.hp, 320);
  setPilot(s, true);
  assert.equal(h.hp, life(f));
  h.hp = 0;
  for (let j = 0; j < 184; j++) tick(w, s);
  assert(!champion(s, f) && f.dead);
  assert.equal(h.level, 15);
}
function fight(n = 3, army = 4) {
  const { s, f, h } = begin();
  s.time = 10;
  Object.assign(h, { x: 0, z: 43 });
  const rivals = troops(s, s.teams[1], n);
  rivals.forEach((u, j) => Object.assign(u, { x: j, z: 47, stun: 500 }));
  return { s, f, h, army: troops(s, f, army) };
}
{
  const { s, f, h, army } = fight();
  const size = s.units.length;
  royalSupport(w, s, f, note);
  assert.equal(s.units.length, size);
  assert.equal(f.supportCount, 1);
  const aid = army.filter((u) => u.relief);
  assert.equal(aid.length, 3);
  assert(aid.every((u) => u.dest && u.relief.lead === h.id));
  s.time += 1;
  royalSupport(w, s, f, note);
  assert.equal(f.supportCount, 1);
  for (let j = 0; j < 130; j++) {
    tick(w, s);
    royalSupport(w, s, f, note);
  }
  assert(army.some((u) => dist(u, h) < 18));
  f.intel = { 1: { ...w.towns[0], until: 90 } };
  s.time = 46;
  royalSupport(w, s, f, note);
  assert(!army.some((u) => u.relief));
}
{
  const { s, f, h } = fight(1, 0);
  f.stock.fill(0);
  royalSupport(w, s, f, note);
  assert(!f.supportCount);
  h.hp = 110;
  h.hurt = s.time;
  royalSupport(w, s, f, note);
  assert.equal(f.supportState, "Sem reserva");
  s.time += 5;
  site(s, f, "quartel").ready = true;
  f.stock.fill(500);
  royalSupport(w, s, f, note);
  assert.equal(f.supportCount, 1);
  assert.equal(workers(s, f).length, 11);
  assert(f.stock.some((x) => x < 500));
}
{
  const { s, f } = begin(),
    army = troops(s, f, 6);
  // As ondas de 45 s deram lugar às marchas planejadas (melhoria 1).
  s.time = 45;
  royalSupport(w, s, f, note);
  assert(!army.some((u) => u.relief));
  s.time = 210;
  f.auto = true;
  royalMarch(w, s, f, note);
  assert.equal(f.march?.phase, "preparo");
  assert.equal(army.filter((u) => u.march === f.march.id).length, 3);
}
{
  const { s, f, h } = begin(2);
  Object.assign(h, { x: 0, z: 43 });
  const [a, b] = troops(s, s.teams[0], 2);
  Object.assign(a, { x: 0, z: 55, hp: 1500, stun: 500 });
  Object.assign(b, { x: 4, z: 43, stun: 500 });
  assert.equal(attackNearest(w, s, { x: 0, z: 1 }), "");
  assert.equal(h.mark, a.id);
  tick(w, s);
  assert(s.strikes.some((q) => q.from === h.id && q.travel > 0));
  assert.equal(a.hp, 1500);
  for (let i = 0; i < 20 && !a.finisher; i++) tick(w, s);
  assert(a.finisher && a.hp < 1500);
}
{
  const { s, h } = begin();
  Object.assign(h, { x: 0, z: 43 });
  assert(sidestep(w, s, { x: 0, z: 1 }));
  assert(!sidestep(w, s, { x: 0, z: 1 }));
  s.strikes.push({
    target: h.id,
    from: -1,
    team: 2,
    d: 100,
    travel: 1,
    at: 0.25,
  });
  tick(w, s);
  assert.equal(h.hp, 320);
  tick(w, s);
  assert(!h.roll && w.free(h.x, h.z) && h.z === 43 + LAMINA.esquiva.distancia);
  // 2.1 • Segunda carga: logo depois da primeira esquiva; a terceira espera a recarga.
  assert(sidestep(w, s, { x: 0, z: -1 }));
  tick(w, s);
  tick(w, s);
  assert(!sidestep(w, s, { x: 0, z: 1 }));
  assert(h.rollReady > s.time);
}
{
  const { s, h, f } = begin(),
    e = s.events[3],
    g = e.guard;
  Object.assign(h, { x: e.x, z: e.z });
  hitGuardian(s, g, { team: f.id, d: 100 }, note);
  g.hp -= 100;
  hitGuardian(s, g, { team: 1, d: 80 }, note);
  g.hp = 0;
  // Toca: o javali paga ouro pessoal e XP ao herói, nada ao tesouro, e volta depois.
  assert((e.gold || []).every((n) => !n));
  assert.equal(f.coins, 32);
  assert.equal(f.heroXP, 35);
  for (let j = 0; j < 24; j++) tick(w, s);
  assert.equal(e.owner, -1);
  assert.equal(f.coins, 32);
  assert.equal(f.heroXP, 35);
  assert(e.returnAt > s.time);
  s.time = e.returnAt - 0.25;
  tick(w, s);
  assert.equal(e.owner, -1);
  assert.equal(e.guard.hp, 165);
}
console.log(
  "Coroa OK • evolução, bolsa, retorno, socorro, reserva, marcha, mira, flecha, sequência, esquiva e lobos.",
);
{
  const { s, f, h } = fight(2, 0),
    messages = [];
  const listen = (s, id, msg) => messages.push(msg);
  f.stock.fill(0);
  for (let i = 10; i < 55; i += 5) {
    s.time = i;
    royalSupport(w, s, f, listen);
  }
  assert.deepEqual(messages, ["Rei · Poucos recursos. Recue!"]);
  f.stock.fill(500);
  site(s, f, "quartel").ready = true;
  s.time = 55;
  royalSupport(w, s, f, listen);
  assert.equal(messages[1], "Rei · Enviei um soldado para ajudar.");
  assert(s.units.some((u) => u.relief?.lead === h.id));
}
{
  const { s, f } = fight(3, 4),
    messages = [];
  royalSupport(w, s, f, (s, id, msg) => messages.push(msg));
  assert.deepEqual(messages, ["Rei · Enviei 3 soldados para ajudar."]);
}
{
  const { s, f } = fight(3, 0),
    messages = [];
  f.stock.fill(500);
  site(s, f, "quartel").ready = false;
  royalSupport(w, s, f, (s, id, msg) => messages.push(msg));
  assert.deepEqual(messages, ["Rei · Sem reservas. Volte à praça!"]);
}
