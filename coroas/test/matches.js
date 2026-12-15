import { w } from "./map.js";
import { openTown, suggest } from "../src/settlement.js";
import { create, tick, owned, site, names, place } from "../src/game.js";
import { writeFileSync } from "node:fs";
const results = [];
const strategies = ["economia", "centro", "ofensiva"];
const count = Number(process.argv[2] || 81);
for (let i = 0; i < count; i++) {
  const seed = Number(process.argv[4] || 703) + i,
    player = (Math.floor(i / 27) + Math.floor(i / 81) + i) % 3,
    difficulty = Math.floor(i / 27) % 3;
  const s = create(w, player, difficulty, seed);
  if (process.argv.includes("--aldeia")) {
    openTown(w, s);
    const f = s.teams[player];
    for (let j = 0; j < Math.floor(i / 3) % 3; j++) {
      const q = suggest(w, s, f, "lavoura");
      if (!q || !place(w, s, f, "lavoura", q))
        throw Error("Falha ao iniciar plantação");
    }
  }
  for (let f of s.teams) {
    f.auto = true;
    f.plan = Math.floor(i / 3 ** f.id) % 3;
  }
  let collisions = 0,
    stops = 0,
    negatives = 0,
    observations = 0,
    previous = new Map(),
    stale = 0;
  const initial = s.teams.map(() => ({
    first: null,
    lowFood: 0,
    firstLoss: null,
  }));
  const casts = [0, 0, 0].map(() => ({ line: 0, ultimate: 0 }));
  const halls = s.teams.map((f) => site(s, f, "salao"));
  const maxHP = halls[0].hp;
  let firstHit = null,
    firstFall = null;
  while (s.winner == null) {
    if (s.time >= 3600)
      throw Error("Partida não terminou em 60 min. Semente " + seed);
    tick(w, s);
    if (firstHit === null && halls.some((b) => b.hp < maxHP)) firstHit = s.time;
    if (firstFall === null && halls.some((b) => b.hp <= 0)) firstFall = s.time;
    for (const f of s.teams) {
      const r = initial[f.id];
      if (
        !r.first &&
        s.units.some(
          (u) => u.team === f.id && u.kind !== "w" && u.kind !== "hero",
        )
      )
        r.first = s.time;
      if (!r.firstLoss && f.workersLost) r.firstLoss = s.time;
      if (s.time <= 300 && f.stock[1] < 20) r.lowFood += 0.25;
      if (s.time === 300) {
        r.at5 = owned(s, f).filter(
          (u) => u.kind !== "w" && u.kind !== "hero",
        ).length;
        r.heroXP5 = f.heroXP || 0;
        r.workers5 = owned(s, f).filter((u) => u.kind === "w").length;
      }
    }
    for (const fx of s.magic || [])
      if (fx.born === s.time) casts[fx.team][fx.line ? "line" : "ultimate"]++;
    for (const f of s.teams)
      if (f.stock.some((n) => !Number.isFinite(n) || n < 0)) negatives++;
    for (let u of s.units) {
      const old = previous.get(u.id);
      if (old) {
        for (let j = 1; j <= 4; j++) {
          const x = old.x + ((u.x - old.x) * j) / 4,
            z = old.z + ((u.z - old.z) * j) / 4;
          if (!w.free(x, z)) collisions++;
          observations++;
        }
        old.idle =
          (u.mode === "walk" || u.mode === "carry") &&
          u.x === old.x &&
          u.z === old.z
            ? old.idle + 1
            : 0;
        if (old.idle === 120) stale++;
        old.x = u.x;
        old.z = u.z;
      } else previous.set(u.id, { x: u.x, z: u.z, idle: 0 });
      if (u.stuck) {
        stops += u.stuck;
        u.stuck = 0;
      }
    }
  }
  results.push({
    seed,
    difficulty,
    player,
    dragon: {
      region: s.events[6].region,
      finisher: s.events[6].guard?.lastTeam,
      awake: !!s.events[6].guard,
      participants:
        s.events[6].guard?.contrib?.filter((n) => n > 0).length || 0,
      gold: s.events[6].gold,
      owner: s.events[6].owner,
      claimed: s.teams.find((f) => f.heart)?.heart - 90 || null,
    },
    orders: s.teams.map((f) => f.ambushOrders || 0),
    intercepts: s.teams.map((f) => f.intercepts || 0),
    seconds: s.time,
    firstHit,
    firstFall,
    winner: names[s.winner],
    outcome: s.reason,
    collisions,
    stops,
    stale,
    observations,
    negatives,
    teams: s.teams.map((f) => ({
      decrees: f.history?.map((c) => c.law),
      strategy: strategies[f.plan],
      kingdom: names[f.id],
      opening: initial[f.id],
      workersLost: f.workersLost || 0,
      heroLosses: f.chronicle?.losses || 0,
      heroCasts: f.chronicle?.casts,
      heroXP: f.heroXP || 0,
      items: f.items || [],
      casts: casts[f.id],
      stock: f.stock.map(Math.floor),
      delivered: f.delivered,
      population: owned(s, f).length,
      hall: Math.max(0, Math.round(site(s, f, "salao").hp)),
      control: f.dom,
    })),
  });
}
const group = (field) =>
  Object.fromEntries(
    [...new Set(results.map((r) => r[field]))].map((k) => [
      k,
      results.filter((r) => r[field] === k).length,
    ]),
  );
const sum = (k) => results.reduce((n, r) => n + r[k], 0);
const summary = {
  count,
  ambushes: results.filter((r) => r.orders.some(Boolean)).length,
  triggered: results.filter((r) => r.intercepts.some(Boolean)).length,
  awakened: results.filter((r) => r.dragon.awake).length,
  disputed: results.filter((r) => r.dragon.participants >= 2).length,
  hearts: results.filter((r) => r.dragon.owner >= 0).length,
  heartWins: results.filter(
    (r) => r.dragon.owner >= 0 && names[r.dragon.owner] === r.winner,
  ).length,
  byKingdom: names.map((kingdom, k) => ({
    kingdom,
    hearts: results.filter((r) => r.dragon.owner === k).length,
  })),
  steals: results.filter(
    (r) => r.dragon.owner >= 0 && r.dragon.finisher !== r.dragon.owner,
  ).length,
  results: group("outcome"),
  wins: group("winner"),
  observations: sum("observations"),
  collisions: sum("collisions"),
  failedPaths: sum("stops"),
  stalled: sum("stale"),
  invalidStocks: sum("negatives"),
  meanSeconds: Math.round(sum("seconds") / count),
};
writeFileSync(
  process.argv[3] || "partidas.json",
  JSON.stringify({ summary, results }, null, 2),
);
console.log(summary);
if (
  summary.failedPaths +
  summary.invalidStocks +
  summary.collisions +
  summary.stalled
)
  process.exitCode = 1;
