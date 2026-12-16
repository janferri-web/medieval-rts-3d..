import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, tick, champion, pace } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { incoming, bonus, cooldown } from "../src/heroes.js";
import { technique, techniquePower } from "../src/seals.js";
import {
  life,
  trade,
  purse,
  gearStat,
  shopError,
  compare,
  upgradesFor,
  resale,
} from "../src/legacy.js";
import { EQUIPAMENTOS, ESPACOS, RARIDADES } from "../src/config/melhorias.js";

// 1.17 • Auditoria do equipamento: cada atributo da loja muda de fato o jogo
// (para o herói do jogador e para os rivais), sem duplicar ouro nem itens.
const lines = [];
function begin(i = 0, seed = 1717) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i];
  return { s, f, h: champion(s, f) };
}
// Mede uma grandeza antes e depois de equipar um item (com ouro de sobra).
function delta(id, measure, i = 0) {
  const { s, f, h } = begin(i);
  const before = measure(s, f, h);
  purse(f, 999, s, h);
  assert(trade(s, h, id), id);
  return [before, measure(s, f, h)];
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// 0. Catálogo coerente: seis espaços, raridades conhecidas, modelos existentes.
import { existsSync } from "node:fs";
const slots = ESPACOS.map((e) => e.id);
assert.equal(slots.length, 6);
for (const [id, it] of Object.entries(EQUIPAMENTOS)) {
  assert(!id.includes("-"), id);
  assert(slots.includes(it.espaco), id);
  assert(RARIDADES[it.raridade], id);
  assert(it.real ? it.preco === 0 : it.preco > 0 && Number.isInteger(it.preco), id);
  assert(existsSync(new URL("../public/equipamentos/" + it.modelo + ".glb", import.meta.url)), it.modelo);
}
for (const e of slots) assert(Object.values(EQUIPAMENTOS).some((it) => it.espaco === e), e);
lines.push(`${Object.keys(EQUIPAMENTOS).length} itens em 6 espaços, modelos GLB presentes`);

// 1. Arma: ataque básico.
{
  const [a, b] = delta("espada_real", (s, f, h) => bonus(s, h, null, true));
  assert(near(b / a, 1.2));
  lines.push("arma +20% no ataque básico");
}
// 2. Armadura: dano recebido.
{
  const [a, b] = delta("couraca_ancestral", (s, f, h) => incoming(s, h, 100));
  assert(near(b / a, 0.86));
  lines.push("armadura −14% de dano recebido");
}
// 3. Botas: velocidade do herói do jogador e do rival.
{
  const [a, b] = delta("botas_imperiais", (s, f, h) => pace(s, h));
  assert(near(b / a, 1.15));
  const [c, d] = delta("botas_imperiais", (s, f, h) => pace(s, h), 1);
  assert(near(d / c, 1.15), "rival sem bônus de botas");
  lines.push("botas +15% de velocidade (jogador e rival)");
}
// 4. Elmo: vida máxima; a vida atual acompanha a proporção (sem cura).
{
  const { s, f, h } = begin();
  h.hp = life(f) / 2;
  const cap = life(f);
  purse(f, 999, s, h);
  assert(trade(s, h, "elmo_real"));
  assert.equal(life(f), cap + 100);
  assert(near(h.hp, life(f) / 2));
  lines.push("elmo +100 PV, vida atual proporcional");
}
// 5. Amuleto: dano de técnica; escolta.
{
  const [a, b] = delta("amuleto_elemento", (s, f) => techniquePower(f, 2));
  assert(near(b / a, 1.14));
  const { s, f, h } = begin();
  const guard = s.units.find((u) => u.team === f.id && u.kind !== "hero" && u.kind !== "w") || {};
  const e = { ...guard, team: f.id, kind: "sw", escort: true };
  const x = bonus(s, e, null, true);
  purse(f, 999, s, h);
  trade(s, h, "insignia_conquista");
  assert(near(bonus(s, e, null, true) / x, 1.15));
  lines.push("amuleto +14% técnica; insígnia +15% escolta");
}
// 6. Anel: recarga, alcance e raio das técnicas.
{
  const [a, b] = delta("anel_energia", (s, f) => cooldown(f, 3));
  assert(b < a);
  const [r0, r1] = delta("anel_horizonte", (s, f) => technique(f, 2)[5]);
  assert(r1 > r0);
  let q0 = 0,
    q1 = 0;
  for (let i = 0; i < 3 && !q0; i++)
    for (const k of [2, 3])
      if (!q0) [q0, q1] = delta("anel_horizonte", (s, f) => technique(f, k)[6], i);
  assert(q0 > 0 && near(q1 / q0, 1.1, 0.02), q0 + "→" + q1);
  lines.push(`anel: recarga ${a}→${b} s; alcance ${r0}→${r1} m; raio ${q0}→${q1} m`);
}
// 7. Guardado não dá bônus; trocar mantém um item por espaço.
{
  const { s, f, h } = begin();
  purse(f, 999, s, h);
  trade(s, h, "espada_guarda");
  trade(s, h, "espada_real");
  assert.equal(gearStat(f, "dano"), 20);
  assert.equal(shopError(f, "espada_guarda"), "");
  assert.deepEqual(compare(f, "espada_guarda"), { dano: -10 });
  assert.deepEqual(compare(f, "sol_imperial"), { dano: 8, tecnica: 6 });
  lines.push("guardado sem bônus; comparação com o equipado");
}
// 8. Nada duplica: compra sem ouro falha, venda única, revenda 70%.
{
  const { s, f, h } = begin();
  f.coins = EQUIPAMENTOS.anel_sinete.preco - 1;
  assert(!trade(s, h, "anel_sinete"));
  assert.equal(shopError(f, "anel_sinete"), "Falta ouro");
  f.coins += 1;
  assert(trade(s, h, "anel_sinete"));
  assert.equal(f.coins, 0);
  assert(trade(s, h, "anel_sinete", true));
  assert(!trade(s, h, "anel_sinete", true));
  assert.equal(f.coins, resale("anel_sinete"));
  // Herói morto ou partida encerrada não negociam.
  h.hp = 0;
  f.coins = 999;
  assert(!trade(s, h, "bacinete"));
  lines.push("sem ouro não compra; venda única a 70%; morto não negocia");
}
// 9. Modo clássico (sem regras de herói): itens não valem.
{
  const s = create(w, 0, 1, 1717);
  openTown(w, s);
  const f = s.teams[0];
  f.gear = { arma: "sol_imperial" };
  assert.equal(gearStat(f, "dano"), 0);
  assert.equal(upgradesFor(f).length, 0);
  lines.push("modo clássico ignora o equipamento do herói");
}
// 10. Partida automática: os rivais compram pelo plano, ouro nunca negativo,
//     itens únicos e válidos; nada além de um item por espaço.
{
  let buys = 0;
  for (const seed of [1801, 1802, 1803]) {
    const { s } = begin(0, seed);
    s.teams.forEach((t) => (t.auto = true));
    for (let j = 0; j < 4 * 900 && s.winner == null; j++) {
      tick(w, s);
      if (j % 40) continue;
      for (const t of s.teams) {
        assert((t.coins || 0) >= 0);
        if (!t.owned) continue;
        assert.equal(new Set(t.owned).size, t.owned.length);
        for (const [k, id] of Object.entries(t.gear)) {
          assert.equal(EQUIPAMENTOS[id].espaco, k);
          assert(t.owned.includes(id));
        }
      }
    }
    for (const t of s.teams) if (t.id !== s.player) buys += t.owned?.length || 0;
  }
  assert(buys > 0, "os rivais não compraram nada");
  lines.push(`3 partidas automáticas: rivais com ${buys} itens, ouro ≥ 0, sem duplicatas`);
}
console.log("Equipamentos OK •\n  • " + lines.join("\n  • "));
