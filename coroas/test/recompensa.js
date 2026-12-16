// Melhoria 6 — recompensa pela cabeça do herói.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, tick, champion, workers, migrate } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { bounty, price, heroDown } from "../src/bounty.js";
import { RECOMPENSA as R } from "../src/config/melhorias.js";

const report = [];
function scene(seed = 600) {
  const s = create(w, 0, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const heroes = s.teams.map((f) => champion(s, f));
  heroes.forEach((h, i) => Object.assign(h, { x: i * 4, z: 40, hp: 300, stun: 999, dest: null }));
  return { s, heroes };
}
// Um golpe real, resolvido pela simulação no próximo tique.
function hit(s, from, target, d) {
  s.strikes.push({ at: s.time + 0.25, travel: 0.25, from: from.id, team: from.team, target: target.id, d });
}
// Só a recompensa (os abates comuns também pagam ouro pessoal).
const coins = (s) => s.teams.map((f) => f.bounties || 0);

// 1. Faixas: só a mais alta é paga.
assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 12].map(price), [0, 50, 50, 50, 50, 100, 100, 150, 150]);

// 2. Sequência: só heróis contam; abate real aumenta; o mesmo herói não conta
// de novo dentro de `repeticao`; a morte zera.
{
  const { s, heroes } = scene();
  const [a, b, c] = heroes;
  const f = s.teams;
  // Soldado e trabalhador não contam.
  const soldier = Object.assign(workers(s, f[1])[0], { kind: "sw", hp: 5, x: 2, z: 41, stun: 999 });
  const worker = Object.assign(workers(s, f[2])[0], { hp: 5, x: 3, z: 41 });
  hit(s, a, soldier, 50);
  hit(s, a, worker, 50);
  tick(w, s);
  assert.equal(f[0].streak || 0, 0, "soldados e trabalhadores não contam");
  hit(s, a, b, 999);
  tick(w, s);
  assert.equal(f[0].streak, 1);
  assert.equal(bounty(f[0]), 50);
  // O mesmo herói rival logo depois não conta (sem fazenda de mortes).
  const b2 = { ...b, id: 9001, hp: 300, bountyPaid: false, hits: [] };
  s.units.push(b2);
  hit(s, a, b2, 999);
  tick(w, s);
  assert.equal(f[0].streak, 1, "repetição dentro de " + R.repeticao + " s");
  hit(s, a, c, 999);
  tick(w, s);
  assert.equal(f[0].streak, 2);
  // A morte zera a sequência.
  hit(s, soldier.hp > 0 ? soldier : c, a, 999);
  s.strikes.at(-1).team = 1;
  s.strikes.at(-1).from = -77;
  tick(w, s);
  assert.equal(f[0].streak, 0);
  report.push("sequência: só heróis, repetição ignorada, morte zera");
}

// 3. Pagamento: 60% ao último golpe, 40% pelo dano recente (escolta inclusa);
// soma exata, uma vez.
{
  const { s, heroes } = scene(601);
  const [a, b, c] = heroes;
  s.teams[1].streak = 5; // cabeça de Nadir vale 100
  assert.equal(bounty(s.teams[1]), 100);
  const before = coins(s);
  // Elara (2) causa 200 de dano; a escolta de Aurel (0) dá o último golpe.
  const guard = Object.assign(workers(s, s.teams[0])[0], { kind: "sp", hp: 200, escort: true, x: 4, z: 42 });
  hit(s, c, b, 200);
  tick(w, s);
  hit(s, guard, b, 999);
  tick(w, s);
  const got = coins(s).map((n, i) => n - before[i]);
  assert.equal(got[0] + got[2], 100, "soma exata: " + got);
  assert(got[0] >= 60 && got[2] > 0, "último golpe e participação: " + got);
  assert.equal(got[1], 0);
  assert.equal(s.teams[1].streak, 0);
  // Não paga de novo (corpo já resolvido).
  const again = heroDown(s, b, { team: 0 }, null);
  assert.deepEqual(again, {});
  report.push(`pagamento 100: escolta de Aurel (último golpe) ${got[0]}, Elara (dano) ${got[2]}`);
}

// 4. Morte ambiental: sem golpe de reino, paga quem mais causou dano; sem
// dano recente, ninguém recebe.
{
  const { s, heroes } = scene(602);
  const [a, b] = heroes;
  s.teams[1].streak = 3;
  const before = coins(s);
  hit(s, a, b, 120);
  tick(w, s);
  b.hp = 0; // fogo de Varkor (fora de golpe)
  tick(w, s);
  const got = coins(s).map((n, i) => n - before[i]);
  assert.equal(got[0], 50);
  const fresh = scene(603);
  fresh.s.teams[2].streak = 7;
  const b0 = coins(fresh.s);
  fresh.heroes[2].hp = 0;
  tick(w, fresh.s);
  assert.deepEqual(coins(fresh.s), b0, "sem participação, sem pagamento");
  assert.equal(fresh.s.teams[2].streak, 0);
  report.push("morte ambiental: paga quem causou dano (50); sem dano, ninguém");
}

// 5. Mortes simultâneas: dois heróis se derrubam no mesmo tique.
{
  const { s, heroes } = scene(604);
  const [a, b] = heroes;
  s.teams[0].streak = 3;
  s.teams[1].streak = 5;
  const before = coins(s);
  hit(s, a, b, 999);
  hit(s, b, a, 999);
  tick(w, s);
  const got = coins(s).map((n, i) => n - before[i]);
  assert.equal(got[0], 100, "Aurel recebe a cabeça de Nadir");
  assert.equal(got[1], 50, "Nadir recebe a cabeça de Aurel");
  assert.equal(s.teams[0].streak, 0);
  assert.equal(s.teams[1].streak, 0);
  report.push("mortes simultâneas: cada cabeça paga uma vez (100 e 50)");
}

// 6. Save e reload: a sequência continua; sem pagamento duplicado.
{
  const { s, heroes } = scene(605);
  s.teams[0].streak = 4;
  const copy = JSON.parse(JSON.stringify(s));
  migrate(w, copy);
  assert.equal(bounty(copy.teams[0]), 50);
  const ca = champion(copy, copy.teams[0]),
    cb = champion(copy, copy.teams[1]);
  const before = coins(copy);
  hit(copy, cb, ca, 999);
  tick(w, copy);
  const after = coins(copy);
  assert.equal(after[1] - before[1], 50);
  const again = JSON.parse(JSON.stringify(copy));
  migrate(w, again);
  tick(w, again);
  assert.deepEqual(coins(again), after, "nada pago de novo após recarregar");
  void heroes;
  report.push("save/reload: sequência mantida, sem pagamento duplicado");
}

// 7. Partidas completas com três reinos: soma paga = soma das cabeças cobradas.
{
  let paid = 0,
    heads = 0,
    deaths = 0;
  for (const seed of [611, 612, 613]) {
    const s = create(w, seed % 3, 2, seed);
    openTown(w, s);
    setPilot(s, true);
    for (let k = 0; k < 4 * 900 && s.winner == null; k++) {
      const streaks = s.teams.map((f) => bounty(f));
      const alive = s.teams.map((f) => !!champion(s, f));
      tick(w, s);
      s.teams.forEach((f, i) => {
        if (alive[i] && !champion(s, f)) {
          deaths++;
          heads += streaks[i];
        }
      });
    }
    paid += s.teams.reduce((n, f) => n + (f.bounties || 0), 0);
  }
  assert(paid <= heads, `pago ${paid} > cabeças ${heads}`);
  report.push(`3 partidas IA: ${deaths} quedas de herói, cabeças ${heads}, pago ${paid}`);
}
console.log("Recompensa OK\n" + report.map((x) => "  • " + x).join("\n"));
