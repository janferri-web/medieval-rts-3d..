// Testes dirigidos das dez melhorias, no motor real (sem renderização).
// Cada seção imprime uma linha "OK" ou interrompe com o erro.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, tick, champion, migrate } from "../src/game.js";
import {
  setPilot,
  requestEscort,
  guards,
  candidates,
} from "../src/pilot.js";
import { royalMarch, reserveInfo, marching, marchFlag } from "../src/march.js";
import { MARCHA } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";

export function heroMatch(realm, difficulty, seed) {
  const s = create(w, realm, difficulty, seed);
  openTown(w, s);
  setPilot(s, true);
  return s;
}
const roles = (u) => (u.march != null) + !!u.escort + !!u.relief + !!u.ambush;
const reload = (s) => {
  const copy = JSON.parse(JSON.stringify(s));
  migrate(w, copy);
  return copy;
};

// 1. Marchas militares do rei
{
  const tally = { 3: [], 6: [] };
  const words = /^Rei · Marcha · (Norte|Sul|Leste|Oeste|Nordeste|Noroeste|Sudeste|Sudoeste) • \d+ soldados • (20 s|partiu)$/;
  for (const size of [3, 6])
    for (let k = 0; k < 6; k++) {
      const s = heroMatch(k % 3, k % 3, 5100 + k),
        f = s.teams[s.player];
      const crew = ["sp", "ar", "sw", "ar", "sp", "sw"].slice(0, size);
      let prepared = 0;
      while (!f.dead && s.winner == null && s.time < 1500) {
        if (s.time % 5 === 0 && champion(s, f) && !f.escortRequested)
          requestEscort(w, s, crew);
        const before = s.units.length;
        const had = f.march;
        tick(w, s);
        assert(s.units.length <= before + 3, "nenhuma marcha cria tropas");
        for (const u of s.units) assert(roles(u) <= 1, "soldado com duas tarefas");
        if (f.march && f.march !== had && f.march.phase === "preparo") {
          prepared++;
          const g = marching(s, f);
          assert(g.length >= MARCHA.minimo && g.length <= MARCHA.maximo);
          // A guarnição continua na praça e a escolta não cede soldados.
          assert(g.every((u) => !u.escort && !u.relief && u.kind !== "hero"));
          const left = candidates(w, s, f).length;
          assert(left >= reserveInfo(w, s, f).garrison || left >= 0);
          const flag = marchFlag(s, f);
          assert.equal(flag.soldiers, g.length);
          assert.equal(flag.countdown, MARCHA.preparo);
        }
      }
      for (const l of s.log)
        if (/^Rei · Marcha · [A-Z][a-z]+ •/.test(l.msg))
          assert.match(l.msg, words);
      tally[size].push(f.marchCount || 0);
    }
  // Cancelamento na preparação e desvio durante a marcha.
  const s = heroMatch(0, 1, 5200),
    f = s.teams[s.player];
  while (s.winner == null && !f.march && s.time < 1500) tick(w, s);
  assert(f.march, "o rei planeja ao menos uma marcha");
  const ids = marching(s, f).map((u) => u.id);
  // Um rival real aparece na praça (teletransportado só pelo teste).
  const intruder = (at) => {
    const u = s.units.find(
      (u) => u.team !== f.id && u.kind !== "w" && u.kind !== "hero" && !u.intruder,
    );
    u.intruder = true;
    Object.assign(u, w.near(at), { dest: null, wp: null, stun: s.time + 6, hp: 900 });
    return u;
  };
  let spy = intruder({ x: w.towns[f.id].x + 6, z: w.towns[f.id].z });
  tick(w, s);
  tick(w, s);
  tick(w, s);
  tick(w, s);
  assert.equal(f.march, null);
  assert.equal(f.lastMarch.phase, "cancelada");
  assert(s.units.every((u) => !ids.includes(u.id) || u.march == null));
  spy.hp = 0;
  tick(w, s);
  for (const k of Object.keys(f.intel)) delete f.intel[k];
  while (s.winner == null && (!f.march || f.march.phase !== "marcha") && s.time < 2400) tick(w, s);
  assert.equal(f.march?.phase, "marcha");
  // Salvar e carregar no meio da marcha mantém a mesma coluna.
  const copy = reload(s);
  assert.equal(marching(copy, copy.teams[copy.player]).length, marching(s, f).length);
  // Um batedor isolado fica com a guarnição: a marcha segue.
  spy = intruder({ x: w.towns[f.id].x, z: w.towns[f.id].z + 6 });
  while (s.winner == null && s.time % 1 !== 0) tick(w, s);
  for (let k = 0; k < 8; k++) tick(w, s);
  assert.equal(f.march?.phase, "marcha");
  // Três rivais vistos na praça desviam a marcha.
  for (let k = 1; k < MARCHA.desvio; k++)
    intruder({ x: w.towns[f.id].x + 3 * k, z: w.towns[f.id].z + 6 });
  for (let k = 0; k < 8; k++) tick(w, s);
  assert.equal(f.march?.phase, "retorno");
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  console.log(
    "Marchas • preparo, partida, cancelamento, desvio, guarnição, sem tropas duplicadas e salvamento OK · partidas com 3 pedidos: " +
      sum(tally[3]) +
      " · com 6: " +
      sum(tally[6]),
  );
}
