// Melhoria 3 — heróis rivais com as mesmas regras do jogador e IA própria.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, champion, tick, owned, cast, stats } from "../src/game.js";
import { setPilot, homeThreat } from "../src/pilot.js";
import { level, life, heroRules, milestones } from "../src/legacy.js";
import { cooldown } from "../src/heroes.js";
import { technique } from "../src/seals.js";
import { HEROI_IA } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";
import { inSight, sources } from "../src/sight.js";

const kit = [
  ["dragao", "duplo"],
  ["mao", "sepulcro"],
  ["investida", "raio"],
];
function start(realm, difficulty, seed) {
  const s = create(w, realm, difficulty, seed);
  openTown(w, s);
  setPilot(s, true);
  return s;
}
const report = [];
// 1. Partidas completas: só técnicas atuais, suprema só a partir do nível 5,
// economia dos rivais intacta e uso real das duas técnicas.
{
  const used = [{}, {}, {}],
    early = [0, 0, 0];
  let matches = 0;
  for (const [realm, diff, seed] of [
    [0, 0, 811], [1, 1, 812], [2, 2, 813], [0, 2, 814], [1, 0, 815], [2, 1, 816],
  ]) {
    const s = start(realm, diff, seed);
    matches++;
    for (const t of s.teams) if (t.id !== realm) assert(heroRules(t) && !t.heroMode && t.auto);
    const seen = new Set();
    for (let k = 0; k < 900 * 4 && s.winner == null; k++) {
      tick(w, s);
      for (const m of s.magic || []) {
        if (seen.has(m)) continue;
        seen.add(m);
        if (m.team === realm) continue;
        const f = s.teams[m.team];
        assert(kit[f.id].includes(m.key), "técnica antiga: " + m.key);
        assert(m.sealMode && m.elemental);
        if (m.key === kit[f.id][1]) assert(level(f) >= 5, "suprema antes do nível 5");
        used[f.id][m.key] = (used[f.id][m.key] || 0) + 1;
      }
      if (k === 4 * 240)
        for (const t of s.teams)
          if (t.id !== realm) {
            // Economia: o rival continua coletando e treinando sozinho.
            assert(owned(s, t).some((u) => u.kind === "w" && u.job != null));
            if (level(t) >= 1) early[t.id]++;
          }
    }
  }
  for (let i = 0; i < 3; i++) {
    assert(used[i][kit[i][0]] > 0, "rival " + i + " não usou a técnica");
    assert(used[i][kit[i][1]] > 0, "rival " + i + " não usou a suprema");
  }
  report.push(
    "técnicas atuais em " + matches + " partidas: " +
      used.map((u) => Object.entries(u).map(([k, n]) => k + " " + n).join(", ")).join(" · "),
  );
}
// 2. Regras iguais às do jogador: recarga, vida e nível vêm da mesma fórmula.
{
  const s = start(0, 1, 820);
  const p = s.teams[0],
    r = s.teams[1];
  p.heroXP = r.heroXP = milestones[6];
  p.runes = [0, 0, 2, 1];
  r.runes = [0, 0, 2, 1];
  assert.equal(level(p), level(r));
  assert.equal(life(p), life(r));
  for (const f of [p, r])
    assert.equal(cooldown(f, 2), Math.ceil(technique(f, 2)[2] * (1 - 2 * 0.06) * 4) / 4);
  // Poderes antigos (índices 0 e 1) recusados para todos.
  assert(!cast(s, champion(s, r), 0) && !cast(s, champion(s, r), 1));
  report.push("mesmas regras de vida, nível e recarga; poderes antigos recusados");
}
// 3. Tempo de reação humano por dificuldade e visão sem privilégio.
{
  const delays = [];
  for (const diff of [0, 2]) {
    const s = start(2, diff, 830 + diff);
    const r = s.teams[0],
      h = champion(s, r);
    s.teams.forEach((t) => (t.auto = t.id === 0));
    const spot = w.near({ x: 0, z: 40 });
    Object.assign(h, spot, { dest: null });
    tick(w, s);
    // Um inimigo surge à vista, a 14 m.
    const foe = s.units.find((u) => u.team === 1 && u.kind === "w");
    Object.assign(foe, w.near({ x: spot.x, z: spot.z + 14 }), { kind: "sw", hp: 900, stun: 9999, job: null });
    const t0 = s.time;
    let fired = null;
    for (let k = 0; k < 40 && fired == null; k++) {
      tick(w, s);
      if (s.magic?.some((m) => m.team === 0 && m.key === "dragao")) fired = s.time - t0;
    }
    assert(fired != null, "Aurel não reagiu");
    assert(fired >= HEROI_IA.reacao[diff] * 0.8 - 1e-9, "reação rápida demais: " + fired);
    delays.push(fired);
  }
  assert(delays[0] > delays[1], "fácil reage mais devagar que difícil: " + delays);
  // Escondido no capim e fora da visão do reino: a IA não percebe.
  const s = start(2, 2, 840);
  s.teams.forEach((t) => (t.auto = t.id === 0));
  const h = champion(s, s.teams[0]);
  Object.assign(h, w.near({ x: 0, z: 40 }));
  const hidden = s.units.find((u) => u.team === 1 && u.kind === "w");
  Object.assign(hidden, w.towns[1], { kind: "sw", hp: 900, stun: 9999, job: null });
  for (let k = 0; k < 12; k++) tick(w, s);
  assert(!inSight(sources(s, 0), hidden));
  assert(!(String(hidden.id) in (h.brain?.seen || {})), "IA viu sem visão");
  report.push("reação " + delays.map((d) => d.toFixed(2) + " s").join(" (fácil) / ") + " (difícil); sem visão privilegiada");
}
// 4. Recuo com pouca vida e esquiva de área anunciada.
{
  const s = start(2, 1, 850);
  s.teams.forEach((t) => (t.auto = t.id === 1));
  const r = s.teams[1],
    h = champion(s, r);
  const spot = w.near({ x: 0, z: 40 });
  Object.assign(h, spot, { hp: life(r) * 0.2, dest: null });
  const foes = s.units.filter((u) => u.team === 0 && u.kind === "w").slice(0, 3);
  foes.forEach((u, j) => Object.assign(u, w.near({ x: spot.x + j * 2 - 2, z: spot.z + 9 }), { kind: "sw", hp: 900, stun: 9999, job: null }));
  for (let k = 0; k < 12; k++) tick(w, s);
  assert.equal(h.brain.mode, "recuo");
  assert(h.withdraw && h.dest, "recua sem lutar");
  // Esquiva: uma área rival anunciada prestes a cair sobre Nadir.
  const s2 = start(2, 2, 851);
  s2.teams.forEach((t) => (t.auto = t.id === 1));
  const n = champion(s2, s2.teams[1]);
  Object.assign(n, w.near({ x: 0, z: 40 }), { rollReady: 0, dest: null });
  tick(w, s2);
  // Elara (nível 5) lança a Espada da tormenta sobre Nadir.
  const e2 = s2.teams[2],
    eh = champion(s2, e2);
  e2.heroXP = milestones[5];
  Object.assign(eh, w.near({ x: n.x, z: n.z - 12 }), { xp: milestones[5], dest: null });
  const before = { x: n.x, z: n.z };
  assert(cast(s2, eh, 3, n, w), "tormenta lançada");
  const strike = s2.magic.at(-1);
  let rolled = null;
  for (let k = 0; k < 10 && rolled == null; k++) {
    tick(w, s2);
    if (n.roll) rolled = s2.time;
  }
  assert(rolled != null && rolled < (strike.at ?? strike.release), "esquiva antes do golpe");
  for (let k = 0; k < 2; k++) tick(w, s2);
  assert(dist(n, before) > 1.5, "esquiva deslocou Nadir");
  report.push("recuo com pouca vida e esquiva de área anunciada");
}
// 5. Caça contestada e ausência de outro rival aproveitada.
{
  let contested = 0,
    pressed = 0,
    runs = 0;
  for (let k = 0; k < 6; k++) {
    const realm = k % 3;
    const s = start(realm, k % 3, 870 + k);
    runs++;
    let hunted = false;
    for (let t = 0; t < 420 * 4; t++) {
      tick(w, s);
      if (!hunted)
        for (const f of s.teams)
          if (f.id !== realm && champion(s, f)?.brain?.goal === "caça") hunted = true;
      if (t === 300 * 4) {
        const ph = champion(s, s.teams[(realm + 1) % 3]);
        if (ph) ph.hp = 0;
      }
      if (t > 300 * 4 && t % 4 === 0)
        for (const f of s.teams)
          if (f.id !== realm && champion(s, f)?.brain?.goal === "pressão") {
            pressed++;
            t = Infinity;
            break;
          }
    }
    if (hunted) contested++;
  }
  assert(contested >= 3, "caça contestada em " + contested + "/" + runs);
  assert(pressed >= 3, "ausência aproveitada em " + pressed + "/" + runs);
  report.push("caça contestada em " + contested + "/" + runs + " · ausência do herói aproveitada em " + pressed + "/" + runs);
}
// Regressão (bateria final): os outros dois Salões caem no mesmo tique, antes
// de a vitória ser registrada. O herói rival do último reino não pode quebrar.
{
  let ran = 0;
  for (const seed of [31794, 31418, 31129, 31456]) {
    const s = start(1, 1, seed);
    for (let k = 0; k < 250 * 4; k++) tick(w, s);
    if (s.winner != null) continue;
    const h = champion(s, s.teams[0]);
    if (!h) continue;
    h.brain = { ...(h.brain || {}), next: 0, at: 0 };
    for (const id of [1, 2]) s.teams[id].dead = true;
    for (const u of s.units) if (u.team !== 0) u.hp = 0;
    // Mantém o tique em que a vitória ainda não foi registrada por 90 s de jogo.
    for (let k = 0; k < 90 * 4; k++) {
      s.winner = null;
      tick(w, s);
    }
    assert.equal(s.winner, 0);
    ran++;
  }
  assert(ran >= 2, "cenário de último reino em " + ran + "/4");
  report.push("último Salão de pé sem rivais: " + ran + "/4 sem erro");
}
console.log("Heróis rivais OK • " + report.join(" · "));
