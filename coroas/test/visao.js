// Visão depois do redesenho: sem batedor e sem torres de observação.
// Capim, emboscada, memória da última posição, saves antigos e partida IA.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, tick, workers, champion, migrate } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { sources, inSight, recordIntel } from "../src/sight.js";
import { fieldsFor, fieldPoint } from "../src/groves.js";
import { RECONHECIMENTO as R } from "../src/config/melhorias.js";

const wait = (s, t) => {
  for (let i = 0; i < t * 4; i++) tick(w, s);
};
const report = [];
function scene(realm, seed = 500) {
  const s = create(w, realm, 1, seed + realm);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  return s;
}
const soldier = (s, f, p, extra = {}) =>
  Object.assign(workers(s, f)[0], {
    kind: "sw",
    hp: 500,
    job: null,
    dest: null,
    stun: 999,
    ...p,
    prevX: p.x,
    prevZ: p.z,
    ...extra,
  });

// 1. Emboscada: tropas emboscadas seguem ocultas para o herói; a última
// posição conhecida expira.
{
  const s = scene(0);
  const f = s.teams[0],
    rival = s.teams[1];
  const bush = fieldsFor(s)[1];
  const p = fieldPoint(bush, 0, 0);
  const amb = soldier(s, rival, { x: p.x, z: p.z }, { ambush: true });
  const h = champion(s, f);
  Object.assign(h, { x: p.x + 12, z: p.z });
  assert(!inSight(sources(s, 0), amb), "emboscada oculta para o herói fora do capim");
  // Visto uma vez (fora do capim), a lembrança dura `memoria` s.
  const walker = soldier(s, rival, { x: h.x + 10, z: h.z });
  recordIntel(s, f, sources(s, 0));
  assert(f.intel[walker.id]);
  // O herói se afasta: o ponto sai da visão e a lembrança fica no mapa.
  Object.assign(walker, { x: 300, z: 300 });
  Object.assign(h, { x: w.towns[0].x, z: w.towns[0].z });
  s.time += R.memoria - 1;
  recordIntel(s, f, sources(s, 0));
  assert(f.intel[walker.id], "ainda lembrado");
  s.time += 2;
  recordIntel(s, f, sources(s, 0));
  assert(!f.intel[walker.id], "a última posição expira");
  report.push("emboscada oculta; última posição expira em " + R.memoria + " s");
}

// 2. Save antigo com batedor e torres: o carregamento remove os dois.
{
  const s = scene(1, 520);
  const f = s.teams[1];
  const old = JSON.parse(JSON.stringify(s));
  old.lookouts = [{ x: -45, z: 36, owner: 1 }];
  const scout = { ...workers(old, old.teams[1])[0], id: 9999, kind: "lc", batedor: { until: 99 } };
  old.units.push(scout);
  delete old.noFort;
  const copy = migrate(w, old);
  assert.equal(copy.lookouts, undefined);
  assert(!copy.units.some((u) => u.batedor));
  assert(inSight(sources(copy, f.id), workers(copy, copy.teams[1])[0]));
  report.push("save antigo: batedor e torres removidos");
}

// 3. Partida com IA (600 s): sem torres nem batedores, ninguém duplica.
{
  const s = create(w, 0, 2, 777);
  openTown(w, s);
  setPilot(s, true);
  for (let k = 0; k < 4 * 600 && s.winner == null; k++) {
    tick(w, s);
    const ids = s.units.map((u) => u.id);
    assert.equal(new Set(ids).size, ids.length);
    assert(!s.units.some((u) => u.batedor));
  }
  assert.equal(s.lookouts, undefined);
  report.push("partida IA 600 s sem torres, sem batedores e sem ids duplicados");
}
console.log("Visão OK\n" + report.map((x) => "  • " + x).join("\n"));
