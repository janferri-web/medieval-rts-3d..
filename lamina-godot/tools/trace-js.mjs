// Resumo de resultados da simulação JS (coroas/src/lamina) para comparar com o porte GDScript
// (lamina-godot/tests/). Compara resultados (quem vence, duração, contagens), não passos exatos.
//
//   node lamina-godot/tools/trace-js.mjs arena 1        # cenário e semente
//   node lamina-godot/tools/trace-js.mjs todos          # tudo, JSON numa linha por cenário
//   node lamina-godot/tools/trace-js.mjs esperado       # tudo, gravado em lamina-godot/tests/esperado_js.json
//
// Cenários: arena (ondas comuns, 120 s), nevoa, dunas, general (chefes, 300 s), jornada (floresta, bot).
import { createWorld, step, emptyInput, NEVOA_WAVES, DUNAS_WAVES, GENERAL_WAVES } from "../../coroas/src/lamina/sim.js";
import { bot } from "../../coroas/src/lamina/bot.js";

const DT = 1 / 60;
const CONTA = ["hit", "hurt", "parry", "block", "death", "finisher", "postureBreak", "dodge", "perfectDodge", "wave", "riposte"];

export function resumo(w, n, ev, extra = {}) {
  const foes = w.actors.filter((a) => a.team === "enemy");
  const out = { passos: n, t: +w.t.toFixed(2), estado: w.state, onda: w.wave, hp: +w.player.hp.toFixed(1), vivo: w.player.alive, inimigosVivos: foes.filter((a) => a.alive).length };
  for (const k of CONTA) out[k] = ev[k] ?? 0;
  return { ...out, ...extra };
}

export function rodarCombate(cena, seed) {
  bot.n = 0;
  bot.blocking = false;
  const waves = { nevoa: NEVOA_WAVES, dunas: DUNAS_WAVES, general: GENERAL_WAVES }[cena];
  const w = createWorld(waves ? { seed, waves } : { seed });
  const secs = cena === "arena" ? 120 : 300;
  const ev = {};
  let n = 0;
  for (let i = 0; i < Math.round(secs / DT); i++) {
    step(w, DT, bot(w));
    n++;
    for (const e of w.events) ev[e.type] = (ev[e.type] ?? 0) + 1;
    if (w.state !== "play") break;
  }
  const chefe = w.actors.find((a) => a.F?.boss);
  return resumo(w, n, ev, { cena, seed, chefeVivo: chefe ? chefe.alive : null, chefeHp: chefe ? +chefe.hp.toFixed(0) : null });
}

/**
 * Arredonda a região como o exportador (exportar.js: 4 casas) para o JS usar os mesmos números que o
 * Godot lê de data/floresta-node. Sem isso, um roçar num tronco diverge por 1e-5 m e a partida se afasta.
 */
function arredondar(R) {
  const r4 = (o) => {
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === 'number' && Number.isFinite(v)) o[k] = +v.toFixed(4);
      else if (Array.isArray(v) || (v && typeof v === 'object' && !(v instanceof Set) && !(v instanceof Map) && !ArrayBuffer.isView(v))) r4(v);
    }
  };
  const T = R.terreno;
  for (const o of T.obstaculos) r4(o);
  for (const p of T.paredes) r4(p);
  for (const k of ['locais', 'encontros', 'itens', 'santuarios', 'inicio']) r4(R[k]);
  T.indexar();
}

async function rodarJornada(seed) {
  const { criarFloresta } = await import("../../coroas/src/lamina/jornada/regioes/floresta.js");
  const { criarBotJornada, rotaFloresta } = await import("../../coroas/src/lamina/jornada/botJornada.js");
  bot.n = 0;
  bot.blocking = false;
  const R = criarFloresta();
  arredondar(R);
  const w = createWorld({ seed, jornada: R });
  const b = criarBotJornada(w, rotaFloresta());
  const ev = {};
  let n = 0;
  const J = w.jornada;
  for (let i = 0; i < 1200 * 60; i++) {
    step(w, DT, b());
    n++;
    for (const e of w.events) ev[e.type] = (ev[e.type] ?? 0) + 1;
    if (J.itens.find((it) => it.id === "rec_dojo")?.pego) break;
  }
  return resumo(w, n, ev, {
    cena: "jornada", seed,
    vencidos: J.encontros.filter((e) => e.vencido).length, encontros: J.encontros.length,
    descobertos: J.descobertos.size, tecnicas: w.player.inv.tecnicas.size, mortes: J.mortes,
    itensPegos: J.itens.filter((i) => i.pego).length,
  });
}

const [cena = "todos", s] = process.argv.slice(2);
const seed = s ? +s : 1;
const TODOS = [["arena", 1], ["arena", 2], ["nevoa", 1], ["dunas", 1], ["general", 1], ["jornada", 2], ["jornada", 5]];
const lista = cena === "todos" || cena === "esperado" ? TODOS : [[cena, seed]];
const saida = [];
for (const [c, sd] of lista) {
  const r = c === "jornada" ? await rodarJornada(sd) : rodarCombate(c, sd);
  saida.push(r);
  console.log(JSON.stringify(r));
}
if (cena === "esperado") {
  const { writeFileSync } = await import("node:fs");
  const destino = new URL("../tests/esperado_js.json", import.meta.url);
  writeFileSync(destino, JSON.stringify({ gerado: "lamina-godot/tools/trace-js.mjs esperado", cenas: saida }, null, 1) + "\n");
  console.log("gravado", destino.pathname);
}
