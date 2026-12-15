import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, champion, tick, owned, stats } from "../src/game.js";
import { setPilot, requestEscort } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { kingAdvice } from "../src/advice.js";
import { notice } from "../src/notices.js";
import { gainXP } from "../src/heroes.js";
import { milestones, life } from "../src/legacy.js";
import { hallHP } from "../src/conquest.js";

// Conselhos do rei: uma fala curta por assunto, só para o jogador no Modo
// Herói, com intervalo global e espera própria por assunto.
const lines = [];
function begin(seed = 1700) {
  const s = create(w, 0, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = t.id === 0));
  const f = s.teams[0],
    h = champion(s, f);
  const said = [];
  const note = (s2, id, msg) => said.push(msg);
  const ask = () => {
    s.time = Math.floor(s.time) + 1;
    kingAdvice(w, s, f, note);
    return said.at(-1);
  };
  return { s, f, h, said, note, ask };
}
const quiet = (s, f) => {
  // Sem rivais por perto nem zonas: só o assunto testado fala.
  for (const e of s.events) if (e.index !== 6) e.owner = 1;
  f.coins = 0;
};
const toast = (m) => notice(m, () => "").text;

// 1. Herói ferido em luta: recue e cure-se.
{
  const { s, f, h, ask } = begin();
  quiet(s, f);
  const foe = owned(s, s.teams[1]).find((u) => u.kind === "w");
  Object.assign(foe, { kind: "sw", hp: stats.sw[0], x: h.x + 6, z: h.z });
  h.hp = life(f) * 0.2;
  const m = ask();
  assert.equal(m, "Rei · Recue! Volte à praça para se curar (T).");
  assert.equal(toast(m), "Recue e cure-se (T)");
  lines.push("herói ferido com rival a 6 m → “" + toast(m) + "”");
}

// 2. Escolta pedida sem recursos: recue enquanto o reino junta mais.
{
  const { s, f, h, said, ask } = begin(1701);
  quiet(s, f);
  f.stock = [0, 0, 0, 0];
  assert(requestEscort(w, s, ["sw", "sw", "ar"]));
  for (let i = 0; i < 3; i++) ask();
  assert(!said.some((m) => m.includes("escolta")), "espera 4 s");
  ask();
  const m = said.at(-1);
  assert.equal(m, "Rei · Sem recursos para a escolta. Recue enquanto o reino junta mais.");
  assert.equal(toast(m), "Escolta sem recursos. Recue!");
  lines.push("escolta sem recursos por 4 s → “" + toast(m) + "”");
}

// 3. Zona rica livre por perto.
{
  const { s, f, h, ask } = begin(1702);
  f.coins = 0;
  const zone = s.events[1];
  Object.assign(h, w.near({ x: zone.x + 40, z: zone.z }));
  const m = ask();
  assert(m?.startsWith("Rei · Liberte "), m);
  lines.push("zona livre a 40 m → “" + toast(m) + "”");
}

// 4. Varkor desperto (herói nível 3+).
{
  const { s, f, h, ask } = begin(1703);
  quiet(s, f);
  gainXP(s, h, milestones[2], () => {});
  const e = s.events[6];
  s.time = e.spawn + 1;
  for (let i = 0; i < 8; i++) tick(w, s);
  assert(e.guard.hp > 0);
  assert(s.log.some((l) => l.msg.startsWith("Rei · Varkor despertou")), "durante a partida");
  f.royalVoice = {};
  const m = ask();
  assert(m?.startsWith("Rei · Varkor despertou"), m);
  assert.equal(toast(m), "Derrote Varkor!");
  lines.push("Varkor desperto → “" + toast(m) + "” (+60% contra edifícios no histórico)");
}

// 5. Salão rival fraco e conhecido.
{
  const { s, f, ask } = begin(1704);
  quiet(s, f);
  const hall = s.sites.find((b) => b.type === "salao" && b.team === 2);
  hall.hp = hallHP * 0.3;
  (f.known ??= {})[2] = hall.gate;
  const m = ask();
  assert.equal(m, "Rei · O Salão de Falcão está fraco. Ataque agora!");
  assert.equal(toast(m), "Salão de Falcão fraco!");
  lines.push("Salão rival a 30% → “" + toast(m) + "”");
}

// 6. Ouro e ponto: fortalecer técnica.
{
  const { s, f, h, ask } = begin(1705);
  quiet(s, f);
  gainXP(s, h, milestones[3], () => {});
  f.coins = 30;
  const m = ask();
  assert.equal(toast(m), "Fortaleça uma técnica (I)");
  lines.push("1 ponto + 30 ouro → “" + toast(m) + "”");
}

// 7. Ritmo: no máximo uma fala a cada 18 s e cada assunto espera a sua vez.
{
  const s = create(w, 0, 1, 1710);
  openTown(w, s);
  setPilot(s, true);
  const said = [],
    seen = new Set();
  for (let i = 0; i < 4 * 900; i++) {
    tick(w, s);
    for (const l of s.log)
      if (!seen.has(l)) {
        seen.add(l);
        if (l.msg.startsWith("Rei · ")) said.push(l);
      }
  }
  said.sort((a, b) => a.time - b.time);
  // As marchas têm fala própria (marchNotice); os conselhos seguem o ritmo.
  const tips = said.filter((m) => !m.msg.startsWith("Rei · Marcha"));
  const gaps = tips.slice(1).map((m, i) => m.time - tips[i].time);
  assert(said.length >= 3, "o rei fala ao longo da partida: " + said.length);
  const kinds = new Set(said.map((m) => toast(m.msg)));
  for (const m of said) assert(toast(m.msg).length <= 34, m.msg);
  // Socorro na praça pode interromper após 5 s; o resto espera 18 s.
  tips.forEach((m, i) => {
    if (!i) return;
    const g = m.time - tips[i - 1].time;
    assert(g >= (m.msg.includes("Proteja") || m.msg.includes("Enviei") ? 5 : 18), m.msg + " após " + g + " s");
  });
  lines.push(
    `partida de 900 s: ${tips.length} conselhos/alertas + ${said.length - tips.length} falas de marcha, ${kinds.size} assuntos, intervalo mínimo ${Math.min(...gaps)} s, avisos com até 34 letras`,
  );
}

// 8. Rivais e modo reino não recebem conselho.
{
  const { s, f, said, note } = begin(1720);
  f.heroMode = false;
  s.time = 61;
  kingAdvice(w, s, f, note);
  kingAdvice(w, s, s.teams[1], note);
  assert.equal(said.length, 0);
  lines.push("fora do Modo Herói e para rivais: silêncio");
}
console.log("Conselhos do rei OK\n  • " + lines.join("\n  • "));
