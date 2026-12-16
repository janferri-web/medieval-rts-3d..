import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, tick, spawnUnit, stats } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { castLua, luaAim, luaStats, luaOpen, learnLua, luaGrade, luaCooldown } from "../src/lua.js";
import { blankCareer, normalizeCareer, applyMatch } from "../src/career.js";
import { life } from "../src/legacy.js";
import { LUA, CAMPANHA } from "../src/config/melhorias.js";

// 2.0 • Corte da Lua Cheia: avanço de água, corte em meia-lua, Encharcado,
// cura limitada, sem acerto duplo, recarga, grau e liberação só pela vitória
// imperial (uma vez por partida).
const X = 40, Z = 90;
function arena(seed = 11) {
  const s = create(w, 0, 1, seed);
  setPilot(s, true);
  for (const f of s.teams) f.auto = false;
  const f = s.teams[0];
  const h = s.units.find((u) => u.team === 0 && u.kind === "hero");
  // Ninguém mais por perto.
  for (const u of s.units) if (u !== h && u.team !== 0 && Math.hypot(u.x - X, u.z - Z) < 40) u.x += 120;
  Object.assign(h, { x: X, z: Z, prevX: X, prevZ: Z, dest: null, wp: null, hp: 200, angle: Math.PI / 2 });
  const foe = (x, z, kind = "sw") => {
    const u = spawnUnit(s, s.teams[1], { x, z });
    Object.assign(u, { kind, hp: stats[kind][0], stun: 99, dest: null, wp: null });
    return u;
  };
  return { s, f, h, foe };
}

// Fechado sem a vitória imperial.
{
  const { s, f, h, foe } = arena();
  foe(X + 4, Z);
  assert.equal(luaOpen(f), false);
  assert.equal(castLua(w, s, h, luaAim(s, h)), false, "lança sem liberar");
}

// Golpe completo.
{
  const { s, f, h, foe } = arena();
  f.lua = true;
  assert.ok(luaOpen(f));
  const line = [0, 1, 2, 3, 4].map((i) => foe(X + 3 + i * 1.6, Z + (i % 2) * 0.8));
  const far = foe(X + 30, Z, "sp");
  const all = [...line, far];
  const before = all.map((u) => u.hp);
  const p = luaAim(s, h);
  assert.ok(p, "mira automática no inimigo visível");
  const t0 = s.time;
  assert.equal(castLua(w, s, h, p), true);
  assert.equal(castLua(w, s, h, p), false, "segundo corte na recarga");
  const fx = s.magic.find((m) => m.key === "lua");
  const st = luaStats(f);
  // O herói não leva dano enquanto é água.
  let tookDamage = false;
  const hits = new Map();
  for (let i = 0; i < 12; i++) {
    const hp = h.hp;
    const prev = all.map((u) => u.hp);
    tick(w, s);
    all.forEach((u, k) => {
      if (u.hp < prev[k]) hits.set(u.id, (hits.get(u.id) || 0) + 1);
    });
    if (h.hp < hp && h.luaBody > s.time - 0.25) tookDamage = true;
  }
  assert.equal(tookDamage, false, "dano durante o avanço");
  assert.equal(far.hp, before[5], "inimigo distante não foi atingido");
  const struck = line.filter((u, k) => u.hp < before[k]);
  assert.ok(struck.length >= 3, "corte pegou a linha: " + struck.length);
  // Cada inimigo: no máximo um dano da travessia e um do corte.
  for (const [id, n] of hits) assert.ok(n <= 2, `acerto duplicado em ${id}: ${n}`);
  const soaked = line.filter((u) => u.soaked > s.time - 2.5).length;
  assert.ok(soaked >= 3, "Encharcado: " + soaked);
  // Empurrão para longe do herói.
  const pushed = struck.filter((u) => Math.hypot(u.x - h.x, u.z - h.z) > 2.5).length;
  assert.ok(pushed >= 2, "empurrão: " + pushed);
  // Cura por acerto, com teto.
  const healed = h.hp - 200;
  assert.ok(healed > 0, "cura por acerto");
  assert.ok(healed <= LUA.curaMax * Math.max(...LUA.cura) + 1e-6, "cura acima do teto: " + healed);
  assert.ok(h.hp <= life(f), "cura passou da vida máxima");
  // Avanço dentro do alcance; recarga do grau.
  assert.ok(Math.hypot(fx.landing.x - X, fx.landing.z - Z) <= st.alcance + 1e-6);
  assert.equal(Math.round((h.luaCool - t0) * 10) / 10, luaCooldown(f));
  lines("golpe", { atingidos: struck.length, encharcados: soaked, cura: healed, empurrados: pushed });
}

// Grau: precisa de nível, ponto e ouro; nunca passa do máximo.
{
  const { f } = arena();
  f.lua = true;
  f.coins = 0;
  assert.equal(learnLua(f, 30, 1), false, "evolui sem ouro");
  f.coins = 10000;
  assert.equal(learnLua(f, 30, 0), false, "evolui sem ponto");
  const g = luaGrade(f);
  if (learnLua(f, 30, 1)) assert.equal(luaGrade(f), g + 1);
  f.runes = [0, 0, 0, 0, 4];
  assert.equal(learnLua(f, 30, 9), false, "passa do grau máximo");
}

// Carreira: só a vitória do herói no Capítulo 2 libera; paga uma vez por id.
{
  const p = normalizeCareer(blankCareer());
  const sum = (id, resultado, capitulo, heroi = true) => ({
    id, reino: 0, resultado, heroi, capitulo, pontos: capitulo === 2 && resultado === "vitoria" ? CAMPANHA.vitoriaImperial : 20, contadores: {}, abates: 0,
  });
  applyMatch(p, sum("a", "derrota", 2));
  assert.equal(p.campanha.lua, false, "derrota liberou");
  applyMatch(p, sum("b", "vitoria", 1));
  assert.equal(p.campanha.lua, false, "capítulo 1 liberou");
  applyMatch(p, sum("c", "vitoria", 2, false));
  assert.equal(p.campanha.lua, false, "vitória sem herói liberou");
  const r = applyMatch(p, sum("d", "vitoria", 2));
  assert.ok(r.campanha.lua && p.campanha.lua && p.campanha.imperio);
  const pts = p.pontos;
  const again = applyMatch(p, sum("d", "vitoria", 2));
  assert.equal(again.novo, false, "mesma partida paga duas vezes");
  assert.equal(p.pontos, pts);
  const later = applyMatch(p, sum("e", "vitoria", 2));
  assert.ok(!later.campanha.lua, "técnica liberada de novo");
  applyMatch(p, sum("f", "derrota", 2));
  assert.ok(p.campanha.lua && p.campanha.imperio && p.campanha.regioes.includes("coroas"), "derrota apagou progresso");
  const back = normalizeCareer(JSON.parse(JSON.stringify(p)));
  assert.ok(back.campanha.lua && back.campanha.imperio, "salvamento perdeu a técnica");
  lines("carreira", { pontos: p.pontos, lua: back.campanha.lua });
}

function lines(k, v) {
  console.log(k, JSON.stringify(v));
}
console.log("Corte da Lua Cheia ok");
