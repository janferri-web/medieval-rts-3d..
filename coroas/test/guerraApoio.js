// 2.0 • Apoio na Guerra Imperial: catapultas de apoio pedidas na escolta
// (seguem o herói, atiram, dano em área ao cair, sem duplicar, dispensa,
// reposição só depois do prazo) e acampamentos de guerra (regras da frente,
// destacamento tirado da frente, obra, missão, base avançada, sem cobrar duas
// vezes). Motor real, sem renderização.
import assert from "node:assert/strict";
import fs from "node:fs";
import { world, dist } from "../src/world.js";
import { valdoriaMap } from "../src/chapter.js";
import { create, tick, champion, spawnUnit, stats, command } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { incoming } from "../src/heroes.js";
import { setSupport, supportWanted, supportEngines, forwardCamp, campSpotFor, isWar } from "../src/valdoria.js";
import { campReview, requestCamp, campsOf } from "../src/camps.js";
import { GUERRA } from "../src/config/melhorias.js";

const read = (n) => fs.readFileSync(new URL("../public/08_Valdoria/" + n, import.meta.url));
const raw = JSON.parse(read("mapa.json"));
const fresh = () =>
  world(valdoriaMap(raw, 0), new Float32Array(read("alturas.f32.bin").buffer.slice(0)), new Uint8Array(read("estradas.u8.bin")));
const A = GUERRA.apoio;

function begin(seed = 9100) {
  const w = fresh();
  const s = create(w, 0, 1, seed);
  setPilot(s, true);
  s.chapter = 2;
  const f = s.teams[s.player];
  const e = s.teams.find((t) => t.imperial);
  tick(w, s);
  const h = champion(s, f);
  // O herói não morre nestes testes (não é o que se mede aqui).
  const run = (sec, each) => {
    for (let i = 0; i < sec * 4; i++) {
      if (h.hp > 0) h.hp = Math.max(h.hp, 300);
      tick(w, s);
      each?.();
    }
  };
  return { w, s, f, e, h, run };
}
const lines = [];

// ── Catapultas de apoio ──────────────────────────────────────────────────────
{
  // Fora da guerra (Capítulo 1) não há apoio.
  const { w } = await import("./map.js");
  const s = create(w, 0, 1, 5);
  assert.equal(isWar(s), false);
  assert.equal(setSupport(s, 2), false);
  assert.equal(supportWanted(s), 0);
}
{
  const { w, s, f, e, h, run } = begin();
  const home = w.towns[f.id];
  const hold = w.near({ x: home.x, z: home.z - 70 });
  const keep = () => {
    if (dist(h, hold) > 4 && !h.dest) command(w, [h], hold);
  };
  assert.equal(setSupport(s, 9), true);
  assert.equal(supportWanted(s), A.max, "limita ao máximo");
  assert.equal(setSupport(s, -3), true);
  assert.equal(supportWanted(s), 0);
  const engines0 = s.war.nextEngine;
  setSupport(s, 2);
  run(40, keep);
  let sup = supportEngines(s);
  assert.equal(sup.length, 2, "duas catapultas de apoio");
  assert.ok(sup.every((c) => c.escort && c.team === f.id));
  assert.equal(s.war.nextEngine, engines0, "não mexem na coluna de cerco do rei");
  // Muitos segundos depois continuam só duas (sem duplicar).
  run(30, keep);
  assert.equal(supportEngines(s).length, 2);
  assert.equal(s.war.engines.filter((c) => c.escort).length, 2);
  // Seguem o herói.
  for (const c of supportEngines(s)) assert.ok(dist(c, h) < 18, "longe do herói: " + dist(c, h).toFixed(1));
  lines.push("apoio: 2 seguem o herói a " + supportEngines(s).map((c) => dist(c, h).toFixed(0) + " m").join(", "));

  // Grupo imperial diante do herói: a pedra cai em área.
  const ahead = { x: h.x, z: h.z - 22 };
  for (const u of s.units) if (u !== h && u.hp > 0 && dist(u, ahead) < 30 && !(u.team === f.id && u.kind === "w")) u.x += 140;
  const foe = (x, z) => {
    const u = spawnUnit(s, e, w.near({ x, z }));
    Object.assign(u, { kind: "sw", hp: stats.sw[0], stun: 99, dest: null, wp: null });
    return u;
  };
  const pack = [foe(ahead.x, ahead.z), foe(ahead.x + 1, ahead.z), foe(ahead.x, ahead.z + 1)];
  const alone = foe(ahead.x + 12, ahead.z + 6);
  h.stun = 99; // o herói fica parado para não lutar no lugar da catapulta
  const hp0 = pack.map((u) => u.hp),
    alone0 = alone.hp;
  const shotsBefore = s.war.shots.length;
  let landed = null;
  for (let i = 0; i < 4 * 12 && !landed; i++) {
    tick(w, s);
    h.hp = Math.max(h.hp, 300);
    const due = (s.war.impacts || []).length;
    if (s.war.shots.length > shotsBefore && !landed) {
      const shot = s.war.shots[s.war.shots.length - 1];
      if (s.time >= shot.at + A.voo) landed = shot;
    }
    void due;
  }
  assert.ok(landed, "atirou e a pedra caiu");
  assert.equal(landed.low, true, "tiro em soldados (rasante)");
  assert.ok(supportEngines(s).some((c) => c.id === landed.engine), "foi uma catapulta de apoio");
  const hits = pack.filter((u, i) => u.hp < hp0[i]).length;
  assert.ok(hits >= 3, "acertou o grupo: " + hits);
  // As duas catapultas carregam juntas: cada pedra que caiu tira o dano de uma.
  const stones = s.war.shots.filter((p) => p.at === landed.at && supportEngines(s).some((c) => c.id === p.engine)).length;
  const expect = incoming(s, pack[0], A.danoTropa);
  assert.ok(Math.abs(hp0[0] - pack[0].hp - stones * expect) < 1e-6, "dano: " + (hp0[0] - pack[0].hp) + " para " + stones + " pedra(s)");
  assert.equal(alone.hp, alone0, "fora do raio não sofre");
  lines.push("apoio: " + stones + " pedra(s) acertaram " + hits + " no raio, " + Math.round(hp0[0] - pack[0].hp) + " de dano cada; fora do raio, nada");
  h.stun = 0;
  for (const u of [...pack, alone]) u.hp = 0;

  // Edifício: sem soldados por perto, a pedra cai no edifício imperial ao
  // alcance (torre antes do portão).
  const gate = s.sites.find((b) => b.team === e.id && b.type === "portao" && b.portao === "sul");
  const c0 = supportEngines(s)[0];
  const at = w.near({ x: gate.x, z: gate.z + 30 });
  Object.assign(h, { x: gate.x + 3, z: gate.z + 22, dest: null, wp: null, stun: 99 });
  const near = s.sites.filter((b) => b.team === e.id && b.hp > 0 && dist(b, at) < 60);
  const before = new Map(near.map((b) => [b, b.hp]));
  let hit = null,
    tries = 0;
  while (!hit && tries++ < 4 * 14) {
    Object.assign(c0, at);
    for (const u of s.units) if (u.team === e.id && u.hp > 0 && u.tower == null && dist(u, at) < 50) u.x += 160;
    h.hp = Math.max(h.hp, 300);
    tick(w, s);
    hit = near.find((b) => b.hp < before.get(b));
  }
  assert.ok(hit, "pedra num edifício imperial");
  const lost = before.get(hit) - hit.hp;
  assert.ok(lost >= A.danoEdificio * (hit.type === "salao" ? GUERRA.cerco.palacio : 1) - 1e-6, "dano " + lost);
  assert.ok(["torre", "portao"].includes(hit.type), "alvo junto ao portão: " + hit.type);
  lines.push("apoio: " + hit.type + " perdeu " + Math.round(lost) + " com uma pedra");
  h.stun = 0;

  // Dispensa uma: sai do campo sem deixar destroço.
  setSupport(s, 1);
  run(1);
  assert.equal(supportEngines(s).length, 1);
  assert.equal(s.war.engines.filter((c) => c.escort).length, 1, "dispensada some");

  // Perdida em combate: só volta depois da reposição.
  const c = supportEngines(s)[0];
  const killers = [0, 1, 2, 3, 4, 5].map((i) => {
    const u = spawnUnit(s, e, w.near({ x: c.x + (i % 2), z: c.z + 1 }));
    Object.assign(u, { kind: "hc", hp: stats.hc[0] * 5, dest: null, wp: null, stun: 99 });
    return u;
  });
  let lostAt = null;
  for (let i = 0; i < 4 * 60 && lostAt == null; i++) {
    for (const u of killers) Object.assign(u, { x: c.x + 0.5, z: c.z + 0.5 });
    h.hp = Math.max(h.hp, 300);
    tick(w, s);
    if (c.hp <= 0) lostAt = s.time;
  }
  assert.ok(lostAt != null, "a catapulta pode ser destruída");
  for (const u of killers) u.hp = 0;
  run(A.reposicao - 10);
  assert.equal(supportEngines(s).length, 0, "não volta antes da reposição");
  run(25);
  assert.equal(supportEngines(s).length, 1, "volta depois da reposição");
  lines.push("apoio: perdida em " + lostAt + " s, nova só após " + A.reposicao + " s");
  setSupport(s, 0);
  run(1);
  assert.equal(s.war.engines.filter((c) => c.escort && c.hp > 0).length, 0, "dispensa total");
}

// ── Acampamentos de guerra ───────────────────────────────────────────────────
{
  const { w, s, f, e, run } = begin(9200);
  run(130);
  f.stock = [500, 500, 500, 500];
  const home = w.towns[f.id];
  const spot = campSpotFor(w, s, f);
  assert.ok(spot, "o rei sabe onde quer a base");
  // Na guerra vale mais longe que o limite comum (175 m), até perto da muralha.
  const deep = w.near({ x: home.x, z: home.z - 240 });
  const deepErr = campReview(w, s, f, deep).error;
  assert.ok(deepErr !== "Longe demais da aldeia." && deepErr !== "Perto demais das muralhas.", "240 m: " + deepErr);
  // Regras da frente.
  const wall = s.sites.find((b) => b.team === e.id && b.type === "portao");
  assert.equal(campReview(w, s, f, { x: wall.x, z: wall.z + 20 }).error, "Perto demais das muralhas.");
  const far = { x: home.x, z: home.z - GUERRA.acampamento.distancia.max - 30 };
  assert.equal(campReview(w, s, f, far).error, "Longe demais da aldeia.");
  const review = campReview(w, s, f, spot);
  assert.equal(review.error, "", "aprovado: " + review.error);
  // Destacamento: os soldados mais perto da obra, largando as ordens da frente.
  const stock0 = [...f.stock];
  const r = requestCamp(w, s, f, spot);
  assert.ok(r.ok);
  assert.deepEqual(
    f.stock,
    stock0.map((n, i) => n - GUERRA.acampamento.custo[i]),
    "paga o preço de guerra uma vez",
  );
  assert.ok(r.crew.length >= 3);
  assert.ok(r.crew.every((u) => u.camp === r.site.id && u.march == null && u.focus == null));
  // Segundo pedido no mesmo lugar: recusado, sem cobrar.
  const stock1 = [...f.stock];
  assert.equal(requestCamp(w, s, f, spot).ok, false);
  assert.deepEqual(f.stock, stock1);
  // Obra concluída pelos soldados.
  let t = 0;
  while (!r.site.ready && t++ < 4 * 180) run(0.25);
  assert.ok(r.site.ready, "acampamento de guerra pronto");
  lines.push("acampamento de guerra: pronto em " + Math.round(s.time - r.site.raisedAt) + " s, " + dist(r.site, home).toFixed(0) + " m da aldeia");
  assert.equal(forwardCamp(w, s, f)?.id, r.site.id, "vira base avançada");
  assert.equal(campsOf(s, f).filter((b) => b.ready).length, 1);
  // Catapultas de apoio e reforços partem da base avançada.
  setSupport(s, 1);
  run(2);
  const c = supportEngines(s)[0];
  assert.ok(c && dist(c, r.site) < 30, "apoio sai da base avançada");
  s.war.nextConvoy = s.time;
  s.war.phase = Math.max(2, s.war.phase);
  run(1.5);
  const conv = s.units.filter((u) => s.war.convoy?.ids.includes(u.id));
  assert.ok(conv.length > 0, "veio um comboio");
  const dests = conv.filter((u) => u.dest).map((u) => dist(u.dest, r.site));
  assert.ok(dests.length && dests.every((d) => d < 25), "reforços vão à base avançada");
  lines.push("base avançada: apoio e " + conv.length + " reforços se reúnem lá");
}

// Missão "Erguer acampamento": oferecida no lugar da base e concluída.
{
  const { w, s, f, h, run } = begin(9300);
  let m = null;
  for (let i = 0; i < 900 && !(m?.kind === "acampamento"); i++) {
    run(1);
    // O herói fica perto da base e ignora outras missões (que expiram).
    m = s.war.mission;
  }
  assert.equal(m?.kind, "acampamento", "o rei pede o acampamento");
  f.stock = f.stock.map((n) => Math.max(n, 300));
  Object.assign(h, { x: m.x, z: m.z + 8, dest: null, wp: null });
  const r = requestCamp(w, s, f, m);
  assert.ok(r.ok, "pedido no local da missão: " + r.error);
  let k = 0;
  while (!m.done && !m.failed && k++ < 240) run(1);
  assert.ok(m.done, "missão do acampamento concluída");
  const paid = s.war.done.filter((x) => x.kind === "acampamento").length;
  run(30);
  assert.equal(s.war.done.filter((x) => x.kind === "acampamento").length, paid, "paga uma vez");
  lines.push("missão do acampamento: concluída em " + Math.round(s.time) + " s, paga " + paid + " vez");
}

console.log(lines.join("\n"));
console.log("guerraApoio: OK");
