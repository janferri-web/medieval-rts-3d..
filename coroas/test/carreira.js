// Melhoria 10 — carreira permanente.
// Perfil local versionado e separado do save; títulos; seis conquistas com
// contadores reais; cosméticos só visuais; uma partida conta uma vez
// (inclusive após reload); fechar/reabrir; perfil antigo/incompleto/
// corrompido; armazenamento indisponível (offline/privado). Os testes usam
// um armazenamento falso: o perfil real do jogador nunca é tocado.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, tick, champion, migrate } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import {
  blankCareer,
  loadCareer,
  saveCareer,
  careerTitle,
  matchSummary,
  applyMatch,
  unlocked,
  equip,
  normalizeCareer,
} from "../src/career.js";
import { featsStep } from "../src/feats.js";
import { CARREIRA as C } from "../src/config/melhorias.js";

const out = [];
const ok = (m) => out.push("  • " + m);
function memory(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    m,
  };
}

// 1. Títulos.
{
  const names = C.titulos.map(([n]) => n);
  assert.deepEqual(names, ["Escudeiro", "Cavaleiro", "Capitão", "General", "Marechal", "Senhor da Guerra", "Lenda Imperial"]);
  for (const [n, min] of C.titulos) {
    assert.equal(careerTitle(min).nome, n);
    if (min) assert.notEqual(careerTitle(min - 1).nome, n);
  }
  assert.equal(careerTitle(99999).proximo, null);
  ok("sete títulos nos limiares " + C.titulos.map(([, m]) => m).join("/"));
}

// 2. Partida real: resumo, aplicação única, reload do save não conta de novo.
let real;
{
  const s = create(w, 0, 1, 1001);
  openTown(w, s);
  setPilot(s, true);
  s.matchId = "teste-1001";
  for (let k = 0; k < 4 * 900 && s.winner == null; k++) tick(w, s);
  const f = s.teams[0];
  const before = JSON.stringify(s);
  const sum = matchSummary(s, f);
  assert.equal(JSON.stringify(s), before, "o resumo não altera a partida");
  assert.equal(sum.id, "teste-1001");
  assert(sum.pontos > 0);
  const store = memory();
  const p = loadCareer(store);
  const r = applyMatch(p, sum);
  assert(r.novo);
  saveCareer(store, p);
  // Fecha e reabre o jogo.
  const again = loadCareer(store);
  assert.deepEqual(again, p);
  // Recarrega o save da partida terminada e tenta registrar de novo.
  const reloaded = migrate(w, JSON.parse(before));
  const r2 = applyMatch(again, matchSummary(reloaded, reloaded.teams[0]));
  assert(!r2.novo);
  assert.equal(again.partidas, 1);
  assert.equal(again.pontos, sum.pontos);
  real = sum;
  ok(`partida de 900 s: +${sum.pontos} pontos (${Object.entries(sum.partes).filter(([, v]) => v).map(([k, v]) => k + " " + v).join(", ")}); registrada uma vez, mesmo após reload`);
}

// 3. Emboscada com início e fim definidos.
{
  const f = { intercepts: 0, kills: 0 };
  const s = { time: 0, teams: [f] };
  featsStep(s);
  f.intercepts = 1;
  featsStep(s);
  assert(f.ambushOpen);
  f.intercepts = 2; // segundo disparo dentro da janela não abre outra
  s.time = 5;
  featsStep(s);
  f.kills = 1;
  featsStep(s);
  assert.equal(f.ambushWins, 1);
  assert(!f.ambushOpen);
  f.intercepts = 3;
  featsStep(s);
  s.time = 5 + C.emboscadaJanela;
  featsStep(s);
  assert(!f.ambushOpen);
  f.kills = 2;
  featsStep(s);
  assert.equal(f.ambushWins, 1, "baixa depois da janela não conta");
  ok(`emboscada: abre no disparo, conta na primeira baixa em até ${C.emboscadaJanela} s, fecha sem contar depois`);
}

// 4. Conquistas: contadores, ganhos, cosméticos só desbloqueados.
{
  const p = blankCareer();
  const sum = (c, res = "vitoria", id) => ({ id, resultado: res, pontos: 10, abates: 0, contadores: c, partes: {} });
  assert(!equip(p, "dragao"));
  let r = applyMatch(p, sum({ varkor: 9, roubos: 0, emboscadas: 19, defesas: 0, invicto: 2, edificios: 49 }, "vitoria", "a"));
  assert.deepEqual(r.ganhos, []);
  r = applyMatch(p, sum({ varkor: 1, roubos: 5, emboscadas: 1, defesas: 40, invicto: 1, edificios: 1 }, "derrota", "b"));
  assert.deepEqual(r.ganhos.sort(), ["conquista", "coroa", "dragao", "invicto", "muralha", "sombra"]);
  assert.deepEqual(unlocked(p).sort(), r.ganhos.sort());
  assert(equip(p, "dragao") && p.cosmetico === "dragao");
  assert(equip(p, null) && p.cosmetico === null);
  assert.equal(p.vitorias, 1);
  assert.equal(p.derrotas, 1);
  // Sem efeito de combate: nenhum módulo da simulação importa a carreira.
  for (const file of ["game.js", "heroes.js", "pilot.js", "legacy.js", "rivalHero.js", "dragon.js"]) {
    const src = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
    assert(!/career/.test(src), file);
  }
  ok("6 conquistas (" + C.conquistas.map((c) => c.nome + " " + c.meta).join(", ") + "); molduras só quando desbloqueadas; simulação não lê a carreira");
}

// 5. Perfil antigo, incompleto, corrompido e armazenamento indisponível.
{
  const old = memory({ [C.chave]: JSON.stringify({ pontos: 650, partidas: 3, contadores: { varkor: 2 } }) });
  const p = loadCareer(old);
  assert.equal(p.pontos, 650);
  assert.equal(p.contadores.varkor, 2);
  assert.equal(p.contadores.edificios, 0);
  assert.equal(p.versao, C.versao);
  assert.equal(careerTitle(p.pontos).nome, "Cavaleiro");
  const junk = normalizeCareer({ pontos: -5, partidas: "x", contadores: { varkor: NaN }, cosmetico: "dragao", processadas: [1, "ok"] });
  assert.equal(junk.pontos, 0);
  assert.equal(junk.partidas, 0);
  assert.equal(junk.contadores.varkor, 0);
  assert.equal(junk.cosmetico, null, "moldura não desbloqueada é descartada");
  assert.deepEqual(junk.processadas, ["ok"]);
  const broken = memory({ [C.chave]: "{quebrado" });
  const b = loadCareer(broken);
  assert.deepEqual(b, blankCareer());
  assert.equal(broken.m.get(C.chave + ".corrompido"), "{quebrado", "texto corrompido guardado à parte");
  const offline = {
    getItem() {
      throw new Error("indisponível");
    },
    setItem() {
      throw new Error("indisponível");
    },
  };
  const o = loadCareer(offline);
  assert.deepEqual(o, blankCareer());
  assert.equal(saveCareer(offline, o), false);
  assert.deepEqual(loadCareer(null), blankCareer());
  ok("perfil antigo (650 pontos → Cavaleiro), campos inválidos zerados, JSON quebrado guardado à parte, armazenamento indisponível sem erro");
}

// 6. Partidas da IA: contadores reais e coerentes.
{
  const rows = [];
  for (const seed of [1101, 1102, 1103]) {
    const s = create(w, seed % 3, 1, seed);
    openTown(w, s);
    setPilot(s, true);
    s.matchId = "ia-" + seed;
    let razed = 0;
    const sites = () => s.sites.filter((b) => b.team !== s.player && b.hp > 0 && (b.ready || b.started)).length;
    for (let k = 0; k < 4 * 1500 && s.winner == null; k++) {
      const n = sites();
      tick(w, s);
      razed += Math.max(0, n - sites());
    }
    const f = s.teams[s.player];
    const sum = matchSummary(s, f);
    assert(sum.contadores.edificios <= razed + 0, `${sum.contadores.edificios} > ${razed}`);
    assert(sum.contadores.emboscadas <= (f.intercepts || 0));
    assert(sum.contadores.varkor <= 4);
    assert(sum.contadores.invicto <= 1);
    rows.push(`${seed}: ${sum.resultado}, ${sum.pontos} pts, ${JSON.stringify(sum.contadores)}`);
  }
  ok("partidas IA — " + rows.join("; "));
}
console.log("Carreira OK\n" + out.join("\n"));
