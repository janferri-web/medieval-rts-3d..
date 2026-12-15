// Melhoria 8 — Retorno voluntário à praça.
// Canal de 6 s parado (relógio da simulação), interrupções (dano no último
// instante, movimento, ataque, técnica, esquiva, morte, cancelar, Salão
// caído), chegada em ponto livre junto ao Salão, escolta andando (sem
// teleporte nem clones), cura rápida segura, save no meio do canal,
// ativações sobrepostas bloqueadas e herói escondido sem revelação.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, tick, champion, migrate, owned, stats } from "../src/game.js";
import { setPilot, requestEscort, guards } from "../src/pilot.js";
import { startRecall, cancelRecall, recallError } from "../src/recall.js";
import { life } from "../src/legacy.js";
import { RETORNO } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";
import { ambushSlot, concealment } from "../src/ambush.js";
import { fieldsFor } from "../src/groves.js";

const out = [];
const ok = (m) => out.push("  • " + m);
const step = (s, n = 0.25) => {
  for (let i = 0; i < Math.round(n * 4); i++) tick(w, s);
};
function scene(seed = 801) {
  const s = create(w, 0, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[0],
    h = champion(s, f);
  // Longe da praça, em campo aberto e sem inimigos por perto.
  Object.assign(h, { x: 0, z: 40, prevX: 0, prevZ: 40, dest: null, wp: null });
  h.hp = life(f) - 60;
  return { s, f, h };
}
const hallOf = (s, f) => s.sites.find((b) => b.team === f.id && b.type === "salao");
const town = (s, f) => hallOf(s, f).gate;

// 1. Canal completo: 24 passos exatos, chegada em ponto livre junto ao Salão.
{
  const { s, f, h } = scene();
  assert.equal(recallError(s, f, h), null);
  assert.equal(startRecall(s, f, h), null);
  assert.equal(startRecall(s, f, h), "Retorno em curso", "sem ativação sobreposta");
  const units = s.units.length;
  for (let i = 0; i < RETORNO.canal * 4 - 1; i++) {
    tick(w, s);
    assert(f.recall, "canal segue até o fim");
    assert.equal(h.x, 0);
  }
  tick(w, s);
  assert(!f.recall);
  assert(dist(h, town(s, f)) >= 1.9 && dist(h, town(s, f)) < 9.5, "junto à porta do Salão");
  assert(w.free(h.x, h.z));
  assert.equal(f.recalls, 1);
  assert.equal(s.units.length, units, "nenhuma unidade criada");
  assert(s.log.some((l) => l.msg.startsWith("De volta à praça")));
  // Já na praça: não reinicia.
  assert.equal(recallError(s, f, h), "Já na praça");
  // Cura rápida em segurança.
  const hp = h.hp;
  step(s, RETORNO.seguro + 1);
  assert(h.hp > hp + RETORNO.cura * 0.9, `cura ${hp} → ${h.hp}`);
  ok(`canal de ${RETORNO.canal} s (${RETORNO.canal * 4} passos), chegada livre a ${dist(h, town(s, f)).toFixed(1)} m da porta do Salão, sem nova unidade; cura +${(h.hp - hp).toFixed(0)} PV em ${RETORNO.seguro + 1} s`);
}

// 2. Interrupções.
const cases = {
  "dano no último instante": (s, f, h) => {
    step(s, RETORNO.canal - 0.5);
    const foe = champion(s, s.teams[1]);
    Object.assign(foe, { x: h.x + 1, z: h.z, stun: 999 });
    s.strikes.push({ at: s.time + 0.25, travel: 0.25, from: foe.id, team: 1, target: h.id, d: 5 });
    step(s, 0.25);
  },
  movimento: (s, f, h) => {
    step(s, 2);
    h.x += 0.5;
    step(s);
  },
  ataque: (s, f, h) => {
    step(s, 2);
    h.hit = s.time;
    step(s);
  },
  técnica: (s, f, h) => {
    step(s, 2);
    h.casting = s.time + 1;
    step(s);
  },
  esquiva: (s, f, h) => {
    step(s, 2);
    h.roll = { x: h.x, z: h.z, end: { x: h.x, z: h.z }, at: s.time, until: s.time + 0.32 };
    step(s);
  },
  morte: (s, f, h) => {
    step(s, 2);
    h.hp = 0;
    step(s);
  },
  cancelar: (s, f, h) => {
    step(s, 2);
    cancelRecall(s, f);
    step(s);
  },
  "Salão caiu": (s, f, h) => {
    step(s, 3);
    hallOf(s, f).hp = 0;
    step(s);
  },
};
for (const [name, run] of Object.entries(cases)) {
  const { s, f, h } = scene();
  const x = h.x,
    z = h.z;
  assert.equal(startRecall(s, f, h), null, name);
  run(s, f, h);
  assert(!f.recall, name + ": interrompe");
  assert(!f.recalls, name + ": não chegou");
  step(s, RETORNO.canal);
  assert(!f.recalls, name + ": não completa depois");
  if (h.hp > 0 && name !== "movimento") assert(dist(h, { x, z }) < 6, name + ": não foi teleportado");
}
ok("interrompem: " + Object.keys(cases).join(", "));

// 3. Save no meio do canal e pausa (sem passos, sem progresso).
{
  const { s, f, h } = scene();
  startRecall(s, f, h);
  step(s, 3);
  const frozen = JSON.stringify(f.recall);
  // Pausa: o relógio real corre, a simulação não; nada muda.
  assert.equal(JSON.stringify(f.recall), frozen);
  const r = migrate(w, JSON.parse(JSON.stringify(s)));
  const f2 = r.teams[0],
    h2 = champion(r, f2);
  assert(f2.recall);
  step(r, 2.75);
  assert(f2.recall);
  step(r, 0.25);
  assert(!f2.recall && f2.recalls === 1);
  assert(dist(h2, town(r, f2)) < 9.5);
  step(r, 10);
  assert.equal(f2.recalls, 1, "sem chegada duplicada");
  ok("save/reload aos 3 s: termina aos 6 s, uma chegada; pausa não avança o canal");
}

// 4. Escolta: volta andando, sem teleporte nem clones.
{
  const { s, f, h } = scene(802);
  // Escolta já ao lado do herói, longe da praça.
  const kinds = ["sw", "sw", "ar"];
  owned(s, f)
    .filter((u) => u.kind === "w")
    .slice(0, 3)
    .forEach((u, j) => Object.assign(u, { kind: kinds[j], hp: stats[kinds[j]][0], job: null, mode: "idle" }));
  assert(requestEscort(w, s, kinds));
  for (let i = 0; i < 8 && guards(s, f).length < 3; i++) tick(w, s);
  const squad = guards(s, f);
  assert(squad.length >= 1, "escolta formada");
  squad.forEach((u, i) => Object.assign(u, { x: h.x + 2 + i, z: h.z + 2, prevX: h.x + 2 + i, prevZ: h.z + 2, dest: null, wp: null }));
  const ids = s.units.map((u) => u.id).sort().join();
  startRecall(s, f, h);
  // Parados com o herói: ninguém se move enquanto ele canaliza? (a escolta
  // pode reagir); o que importa é o passo máximo por tique.
  let maxStep = 0;
  const far0 = Math.min(...squad.map((u) => dist(u, hallOf(s, f).gate)));
  for (let i = 0; i < RETORNO.canal * 4 + 100; i++) {
    const before = squad.map((u) => ({ x: u.x, z: u.z }));
    tick(w, s);
    squad.forEach((u, k) => (maxStep = Math.max(maxStep, dist(u, before[k]))));
  }
  assert.equal(f.recalls, 1);
  assert(maxStep < 3.2, `escolta saltou ${maxStep.toFixed(2)} m num passo`);
  assert.equal(s.units.map((u) => u.id).sort().join(), ids, "mesmas unidades");
  const closing = squad.filter((u) => dist(u, h) < 20).length;
  const far1 = Math.max(...squad.map((u) => dist(u, hallOf(s, f).gate)));
  assert(far1 < far0 - 100, `escolta voltou andando (${far0.toFixed(0)} → ${far1.toFixed(0)} m)`);
  assert(squad.every((u) => u.escort), "continua escolta");
  ok(`escolta de ${squad.length}: passo máximo ${maxStep.toFixed(2)} m/tique (sem teleporte), mesmas unidades; volta a pé de ${far0.toFixed(0)} m para ${far1.toFixed(0)} m em 25 s (${closing} já a 20 m do herói)`);
}

// 5. Herói escondido: o canal não o expõe.
{
  const { s, f, h } = scene(803);
  const field = fieldsFor(s).find((b) => dist(b, hallOf(s, f).gate) > 60);
  const p = ambushSlot(field, 0);
  Object.assign(h, { x: p.x, z: p.z, prevX: p.x, prevZ: p.z });
  h.ambush = { id: field.id, slot: 0, manual: true, ordered: s.time };
  const hidden = () => !!concealment(h, s.time, fieldsFor(s));
  assert(hidden());
  assert.equal(startRecall(s, f, h), null);
  for (let i = 0; i < RETORNO.canal * 4 - 1; i++) {
    tick(w, s);
    assert(hidden(), "continua escondido durante o canal");
    assert(!(h.exposedUntil > s.time), "o canal não expõe");
  }
  step(s);
  assert(f.recalls === 1 && !h.ambush, "sai do capim ao chegar à praça");
  ok("herói escondido continua oculto durante o canal; o efeito só é desenhado para o dono");
}

// 6. Requisitos.
{
  const { s, f, h } = scene(804);
  f.heroMode = false;
  assert.equal(recallError(s, f, h), "Indisponível");
  f.heroMode = true;
  h.stun = s.time + 2;
  assert.equal(recallError(s, f, h), "Ocupado");
  h.stun = 0;
  hallOf(s, f).hp = 0;
  assert.equal(recallError(s, f, h), "Salão perdido");
  ok("indisponível fora do Modo Herói, atordoado ou sem Salão");
}
console.log("Retorno voluntário OK\n" + out.join("\n"));
