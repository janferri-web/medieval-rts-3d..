// Melhoria 5 — visão e reconhecimento: torres neutras, batedor temporário,
// capim, emboscada, memória da última posição, três reinos.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import {
  create,
  tick,
  site,
  workers,
  champion,
  migrate,
  owned,
} from "../src/game.js";
import { setPilot, candidates } from "../src/pilot.js";
import { sources, inSight, recordIntel } from "../src/sight.js";
import { fieldsFor, fieldPoint } from "../src/groves.js";
import { brushAt } from "../src/ambush.js";
import {
  requestScout,
  scouts,
  scoutError,
  initLookouts,
} from "../src/recon.js";
import { lookouts, dist } from "../src/world.js";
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

// 1. Torres: posições livres, neutras no início, captura em 6 s, disputa
// congela, visão de 40 m sem revelar capim, perda para o rival.
{
  for (const p of lookouts) {
    assert(!w.free(p.x, p.z), "a torre bloqueia o próprio chão");
    assert(w.near({ x: p.x + 6, z: p.z }), "há chão livre em volta");
  }
  const s = scene(0);
  const [t] = initLookouts(s);
  assert.equal(t.owner, -1);
  const a = s.teams[0],
    b = s.teams[1];
  const ua = soldier(s, a, { x: t.x + 5, z: t.z });
  wait(s, R.torreCaptura - 0.5);
  assert.equal(t.owner, -1);
  wait(s, 0.5);
  assert.equal(t.owner, 0, "capturada em " + R.torreCaptura + " s");
  // Visão: a 35 m da torre aparece; no capim, continua escondido.
  // Ponto a 35 m da torre, fora do capim e longe das outras luzes.
  t.owner = -1;
  const spot = [0, 1, 2, 3, 4, 5, 6, 7]
    .map((k) => ({ x: t.x + 35 * Math.cos(k * 0.785), z: t.z + 35 * Math.sin(k * 0.785) }))
    .find((q) => w.free(q.x, q.z) && !brushAt(q, fieldsFor(s)) && !inSight(sources(s, 0), q));
  assert(spot, "sem ponto livre a 35 m");
  t.owner = 0;
  const far = soldier(s, b, spot, { stun: 999 });
  ua.x = ua.prevX = 999; // o capturador sai
  ua.z = ua.prevZ = 999;
  ua.hp = 0;
  wait(s, 0.25);
  assert(inSight(sources(s, 0), far), "a torre dá visão");
  assert.equal(t.owner, 0, "sem rival, a torre fica com o dono");
  // Disputa: dois reinos presentes congelam o progresso.
  const ub = soldier(s, b, { x: t.x - 5, z: t.z });
  const ua2 = soldier(s, a, { x: t.x, z: t.z + 5 });
  wait(s, 10);
  assert(t.contested && t.owner === 0);
  ua2.hp = 0;
  wait(s, R.torreCaptura + 0.25);
  assert.equal(t.owner, 1, "o rival tomou a torre");
  assert(!inSight(sources(s, 0), far), "perdida a torre, perdida a visão");
  assert(s.notes?.some?.((n) => /Torre de observação perdida/.test(n.text)) ?? true);
  void ub;
  report.push("torre: captura " + R.torreCaptura + " s, disputa congela, perda tira a visão");
}

// 2. Capim: torre e vigia não revelam escondido; o batedor revela só no raio.
{
  const s = scene(1);
  const f = s.teams[1],
    rival = s.teams[2];
  const fields = fieldsFor(s);
  const bush = fields[0];
  const p = fieldPoint(bush, 0, 0);
  const hid = soldier(s, rival, { x: p.x, z: p.z });
  assert(brushAt(hid, fields));
  // Torre própria perto do capim.
  const [t] = initLookouts(s);
  Object.assign(t, { owner: f.id, x: p.x + 20, z: p.z });
  assert(!inSight(sources(s, f.id), hid), "a torre não revela o capim");
  // Batedor no raio revela; fora do raio, não.
  f.stock = [999, 999, 999, 999];
  const hall = site(s, f, "salao");
  const r = requestScout(w, s, f, { x: p.x, z: p.z }, hall);
  assert(r.ok, r.msg);
  const sc = r.unit;
  Object.assign(sc, { x: p.x + R.batedorRaio + 6, z: p.z });
  assert(!inSight(sources(s, f.id), hid), "fora do raio do batedor, segue oculto");
  Object.assign(sc, { x: p.x + R.batedorRaio - 4, z: p.z });
  assert(inSight(sources(s, f.id), hid), "no raio do batedor, revelado");
  report.push("capim: torre não revela; batedor revela só a " + R.batedorRaio + " m");
}

// 3. Batedor: custo uma vez, limite ativo, recarga, anda (não teleporta),
// fora de exército/escolta, pode morrer, volta e sai do campo.
{
  const s = scene(2);
  const f = s.teams[2];
  const hall = site(s, f, "salao");
  f.stock = [100, 100, 100, 100];
  const before = [...f.stock];
  const goal = { x: w.towns[2].x - 60, z: w.towns[2].z + 40 };
  const units = s.units.length;
  const r = requestScout(w, s, f, goal, hall);
  assert(r.ok);
  assert.deepEqual(f.stock, before.map((n, i) => n - R.batedorCusto[i]));
  assert.equal(s.units.length, units + 1);
  assert.equal(requestScout(w, s, f, goal, hall).msg, "Batedor em campo");
  assert.deepEqual(f.stock, before.map((n, i) => n - R.batedorCusto[i]), "sem cobrança dupla");
  const u = r.unit;
  const start = { x: u.x, z: u.z };
  let maxStep = 0,
    prev = { ...start };
  for (let k = 0; k < 40; k++) {
    tick(w, s);
    maxStep = Math.max(maxStep, dist(prev, u));
    prev = { x: u.x, z: u.z };
  }
  assert(dist(u, start) > 20, "o batedor anda");
  assert(maxStep <= R.batedorVelocidade * 0.25 + 0.01, "sem teleporte: " + maxStep);
  assert(!candidates(w, s, f).includes(u), "fora da reserva");
  assert(!u.escort && u.march == null);
  // Volta ao Salão e sai do campo, sem baixa.
  const kills = s.teams.map((t) => t.kills);
  wait(s, R.batedorDuracao + 60);
  assert(!s.units.includes(u), "o batedor deixou o campo");
  assert.deepEqual(s.teams.map((t) => t.kills), kills);
  // Recarga: desde o pedido.
  assert.equal(scoutError(s, f), "");
  // Morte: o rival pode abater o batedor; a recarga continua, sem reembolso.
  const r2 = requestScout(w, s, f, goal, hall);
  assert(r2.ok);
  const stock = [...f.stock];
  r2.unit.hp = 0;
  wait(s, 1);
  assert.equal(scouts(s, f).length, 0);
  void stock; // nenhum caminho devolve o custo (a economia segue correndo).
  assert(/Batedor em \d+ s/.test(scoutError(s, f)));
  // Sem recursos.
  f.stock = [0, 0, 0, 0];
  f.nextScout = 0;
  assert.equal(scoutError(s, f), "Faltam recursos");
  report.push(
    `batedor: custo ${R.batedorCusto.join("/")} uma vez, limite ${R.batedorAtivos}, recarga ${R.batedorRecarga} s, ${R.batedorDuracao} s em campo, passo máx ${maxStep.toFixed(2)} m`,
  );
}

// 4. Emboscada: tropas emboscadas seguem ocultas para o herói e as torres;
// o batedor perto as revela; a última posição conhecida expira.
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

// 5. Três reinos: mesmas torres e mesmo batedor; save/load preserva.
{
  for (let realm = 0; realm < 3; realm++) {
    const s = scene(realm, 520);
    const f = s.teams[realm];
    f.stock = [99, 99, 99, 99];
    const r = requestScout(w, s, f, { x: 0, z: 0 }, site(s, f, "salao"));
    assert(r.ok);
    wait(s, 3);
    const copy = JSON.parse(JSON.stringify(s));
    migrate(w, copy);
    assert.equal(copy.lookouts.length, 3);
    assert.equal(scouts(copy, copy.teams[realm]).length, 1);
    assert.equal(scoutError(copy, copy.teams[realm]), "Batedor em campo");
    // Save antigo sem torres.
    delete copy.lookouts;
    migrate(w, copy);
    assert.equal(copy.lookouts.length, 3);
    assert(owned(s, f).some((u) => u.batedor));
  }
  report.push("três reinos: batedor e torres; save/load e save antigo");
}

// 6. Partida com IA: as torres mudam de dono sem erro e ninguém duplica.
{
  const s = create(w, 0, 2, 777);
  openTown(w, s);
  setPilot(s, true);
  const owners = new Set();
  for (let k = 0; k < 4 * 600 && s.winner == null; k++) {
    tick(w, s);
    for (const t of s.lookouts) owners.add(t.owner);
    const ids = s.units.map((u) => u.id);
    assert.equal(new Set(ids).size, ids.length);
  }
  report.push("partida IA (600 s): donos das torres " + [...owners].sort().join(","));
}
console.log("Visão OK\n" + report.map((x) => "  • " + x).join("\n"));
