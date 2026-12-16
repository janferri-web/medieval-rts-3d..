// 2.0 • Bateria do Capítulo 2 (Guerra Imperial em Valdória). Motor real, sem
// renderização. O bot só dá ordens que um jogador daria (andar, atacar,
// técnicas, cerco por toque, escolta); o rei e o império decidem o resto.
// Uso: node test/guerra.js [--seeds 7] [--limit 2400] [--out arquivo.json]
import fs from "node:fs";
import { world, dist } from "../src/world.js";
import { valdoriaMap } from "../src/chapter.js";
import * as game from "../src/game.js";
import * as pilot from "../src/pilot.js";
import * as legacy from "../src/legacy.js";
import * as sight from "../src/sight.js";
import { insideCity, warProgress, isWar, setSupport, supportWanted } from "../src/valdoria.js";
import { GUERRA } from "../src/config/melhorias.js";
import { requestCamp, campsOf } from "../src/camps.js";

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf("--" + k);
  return i >= 0 ? args[i + 1] : d;
};
const seeds = Number(opt("seeds", 7)),
  limit = Number(opt("limit", 2400)),
  outFile = opt("out", null);
const read = (n) => fs.readFileSync(new URL("../public/08_Valdoria/" + n, import.meta.url));
const raw = JSON.parse(read("mapa.json")),
  heights = new Float32Array(read("alturas.f32.bin").buffer.slice(0)),
  roads = new Uint8Array(read("estradas.u8.bin"));
const worlds = [0, 1, 2].map((p) => world(valdoriaMap(raw, p), heights.slice(), roads.slice()));

export const plans = ["Seguir as missões", "Proteger a coluna", "Frente com o exército", "Cerco ao portão", "Sem comandos"];
const { create, champion, tick, command, cast, siege, site, owned } = game;

function run(plan, realm, k) {
  const w = worlds[realm];
  const seed = 52000 + k * 41 + realm * 7 + plan;
  const difficulty = (k + realm) % 3;
  const s = create(w, realm, difficulty, seed);
  pilot.setPilot(s, true);
  s.chapter = 2;
  const f = s.teams[s.player],
    e = s.teams.find((t) => t.imperial);
  const out = {
    seed,
    reino: f.name,
    dificuldade: difficulty,
    estrategia: plans[plan],
    resultado: "",
    duracao: 0,
    fase: 1,
    fases: [],
    missoes: 0,
    missoesTipos: "",
    catapultasPerdidas: 0,
    apoioTiros: 0,
    apoioPerdidas: 0,
    acampamentos: 0,
    portoes: "",
    pontos: "",
    nivelInicial: legacy.level(f),
    nivelFinal: 0,
    invasaoAntesDaBrecha: 0,
    erro: "",
  };
  const problems = [];
  try {
    while (!f.dead && s.winner == null && s.time < limit) {
      const h = champion(s, f);
      if (h && s.time % 1 === 0 && plan !== 4) {
        const lvl = legacy.level(f);
        for (const j of ["espada_real", "elmo_real", "couraca_ancestral", "botas_imperiais"]) legacy.trade(s, h, j);
        const lights = sight.sources(s, f.id);
        const foe = s.units
          .filter((u) => u.team !== h.team && u.kind !== "w" && u.hp > 0 && dist(u, h) <= 14 && sight.inSight(lights, u))
          .sort((a, b) => dist(a, h) - dist(b, h))[0];
        if (foe) cast(s, h, lvl >= 5 && !(h.cool?.[3] > s.time) ? 3 : 2, foe, w);
        if (!f.escortRequested && plan !== 3) pilot.requestEscort(w, s, ["sw", "sp", "ar"]);
        const war = s.war;
        // Proteger a coluna e Cerco ao portão pedem duas catapultas de apoio.
        if ((plan === 1 || plan === 3) && war.phase >= 2 && supportWanted(s) !== 2) setSupport(s, 2);
        const lead = war.engines.find((c) => c.hp > 0 && !c.escort);
        // Missão do acampamento: no local, pede ao rei (como o botão do jogador).
        const m = war.mission;
        if (m?.kind === "acampamento" && !m.done && !m.failed && dist(h, m) < 25 && s.time >= (h.campAsk ?? 0)) {
          h.campAsk = s.time + 20;
          if (requestCamp(w, s, f, m).ok) out.acampamentos++;
        }
        const open = war.points.filter((p) => p.owner !== f.id).sort((a, b) => dist(a, h) - dist(b, h))[0];
        const breach = s.sites.find((b) => b.type === "portao" && war.breached.includes(b.portao));
        const palace = site(s, e, "salao");
        const gate = s.sites.find((b) => b.type === "portao" && b.portao === "sul");
        let goal = null;
        // Jogador sensato: recua ao acampamento ferido e volta curado.
        const hurt = h.hp / legacy.life(f);
        if (hurt < 0.35) h.recuo = true;
        else if (hurt > 0.85) h.recuo = false;
        if (h.recuo) {
          const camp = w.towns[f.id];
          if (dist(h, camp) > 10 && (!h.dest || dist(h.dest, camp) > 8)) {
            h.focus = null;
            command(w, [h], w.near(camp) || camp);
          }
          tick(w, s);
          continue;
        }
        if (breach) goal = insideCity(w, h) ? palace.gate : breach.gate;
        else if (plan === 0 && war.mission && !war.mission.done && !war.mission.failed) goal = war.mission;
        else if (plan === 1 && lead) goal = lead;
        else if (plan === 3 && war.phase >= 2 && gate.hp > 0) {
          if (dist(h, gate) < 26 && h.focus !== gate.id) siege(w, s, [h], gate);
          goal = h.focus === gate.id ? null : gate.gate;
        } else goal = open || lead || war.points[0];
        if (breach && dist(h, palace) < 30 && h.focus !== palace.id && !foe) siege(w, s, [h], palace);
        else if (goal && !h.mark && h.focus == null && (!h.dest || dist(h.dest, goal) > 10) && dist(h, goal) > 8)
          command(w, [h], w.near(goal) || goal);
        else if (foe) pilot.attackNearest(w, s);
        if (h.hp < legacy.life(f) * 0.4) pilot.defend(s);
      }
      tick(w, s);
      out.apoioTiros += s.war.shots.filter((p) => p.at === s.time && s.war.engines.some((c) => c.escort && c.id === p.engine)).length;
      // Invariantes.
      if (s.time % 5 === 0) {
        if (!s.war.breached.length) {
          const intruder = s.units.find((u) => u.team === f.id && u.hp > 0 && insideCity(w, u));
          if (intruder) out.invasaoAntesDaBrecha++;
        }
        for (const u of s.units)
          if (!Number.isFinite(u.x) || !Number.isFinite(u.z)) problems.push("posição inválida " + u.kind);
        const ids = new Set();
        for (const u of s.units) {
          if (ids.has(u.id)) problems.push("unidade duplicada " + u.id);
          ids.add(u.id);
        }
        const keys = s.war.done.map((m) => m.key);
        if (new Set(keys).size !== keys.length || keys.some((k) => !k)) problems.push("missão paga duas vezes");
        // A mesma vitória num ponto não pode pagar pela missão e pela captura.
        const spots = s.war.done.filter((m) => m.kind === "vitoria" || m.kind === "povoado").map((m) => Math.round(m.at));
        if (new Set(spots).size !== spots.length) problems.push("ponto pago duas vezes");
        if (s.war.engines.filter((c) => c.hp > 0 && !c.escort).length > GUERRA.cerco.catapultas) problems.push("catapultas demais");
        const sup = s.war.engines.filter((c) => c.hp > 0 && c.escort).length;
        if (sup > Math.min(GUERRA.apoio.max, supportWanted(s))) problems.push("apoio demais");
      }
      if (!out.fases.includes(s.war.phase)) out.fases.push(s.war.phase);
    }
  } catch (err) {
    out.erro = String(err?.stack || err).split("\n").slice(0, 3).join(" | ");
  }
  out.duracao = s.time;
  out.fase = s.war?.phase;
  out.progresso = Math.round(100 * warProgress(s));
  out.missoes = s.war?.done.length || 0;
  out.missoesTipos = [...new Set((s.war?.done || []).map((m) => m.kind))].join("+");
  out.catapultasPerdidas = (s.war?.engines || []).filter((c) => c.hp <= 0 && !c.escort).length;
  out.apoioPerdidas = (s.war?.engines || []).filter((c) => c.hp <= 0 && c.escort).length;
  out.portoes = s.sites.filter((b) => b.type === "portao").map((b) => b.portao + ":" + Math.round(b.hp)).join(" ");
  out.pontos = (s.war?.points || []).map((p) => p.id + ":" + (p.owner === f.id ? "nós" : p.owner < 0 ? "livre" : "império")).join(" ");
  out.nivelFinal = legacy.level(f);
  out.resultado = out.erro ? "erro" : s.winner === f.id ? "vitória" : f.dead || s.winner === game.HERO_DEFEAT ? "derrota" : "tempo limite";
  if (problems.length) out.erro ||= [...new Set(problems)].join("; ");
  out.capitulo2 = isWar(s);
  return out;
}

const results = [];
const t0 = Date.now();
for (let plan = 0; plan < plans.length; plan++)
  for (let realm = 0; realm < 3; realm++)
    for (let k = 0; k < seeds; k++) {
      const r = run(plan, realm, k);
      results.push(r);
      process.stdout.write(r.resultado[0]);
    }
process.stdout.write("\n");
const count = (key, v) => results.filter((r) => r[key] === v).length;
const summary = {
  partidas: results.length,
  vitorias: count("resultado", "vitória"),
  derrotas: count("resultado", "derrota"),
  limite: count("resultado", "tempo limite"),
  erros: count("resultado", "erro"),
  invasoesAntesDaBrecha: results.reduce((a, r) => a + r.invasaoAntesDaBrecha, 0),
  porEstrategia: Object.fromEntries(
    plans.map((p) => {
      const rs = results.filter((r) => r.estrategia === p);
      return [
        p,
        {
          vitorias: rs.filter((r) => r.resultado === "vitória").length,
          derrotas: rs.filter((r) => r.resultado === "derrota").length,
          duracaoMediaVitoria: Math.round(
            rs.filter((r) => r.resultado === "vitória").reduce((a, r) => a + r.duracao, 0) /
              Math.max(1, rs.filter((r) => r.resultado === "vitória").length),
          ),
          missoes: rs.reduce((a, r) => a + r.missoes, 0),
          apoioTiros: rs.reduce((a, r) => a + r.apoioTiros, 0),
          acampamentos: rs.reduce((a, r) => a + r.acampamentos, 0),
          missaoAcampamento: rs.filter((r) => r.missoesTipos.includes("acampamento")).length,
          faseMedia: +(rs.reduce((a, r) => a + r.fase, 0) / rs.length).toFixed(2),
        },
      ];
    }),
  ),
  segundos: Math.round((Date.now() - t0) / 1000),
};
console.log(JSON.stringify(summary, null, 1));
for (const r of results.filter((r) => r.erro).slice(0, 5)) console.log("ERRO", r.seed, r.estrategia, r.erro);
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ summary, results }, null, 1));
if (summary.erros) process.exitCode = 1;
