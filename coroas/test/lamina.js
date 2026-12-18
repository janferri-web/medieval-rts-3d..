// 2.1 • Combate de Lâmina (herói controlado pelo jogador): cadeia rápida de 3
// cortes, dano por segundo só um pouco maior, recuo do golpe sem atravessar
// obstáculos, desequilíbrio no 3º corte, série de acertos, esquiva com 2
// cargas, esquiva perfeita com contra-golpe, aparar que desequilibra o
// atacante, recuo ao bater na guarda, e rivais/soldados com as regras antigas.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import { create, advanceFrame, champion, owned, tick, stats } from "../src/game.js";
import { setPilot, attackNearest, sidestep, defend } from "../src/pilot.js";
import { braced } from "../src/seals.js";
import { LAMINA as L } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";

const lines = [];
function arena(i = 0, seed = 2101) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  Object.assign(h, { x: 0, z: 43, hp: 5000 });
  const foe = (x, z, hp = 100000, kind = "sw") => {
    const u = owned(s, s.teams[(i + 1) % 3]).find((q) => q.kind === "w" && q.hp > 0 && !q.used);
    Object.assign(u, { kind, hp, x, z, stun: 0, used: true, dest: null, wp: null, cd: 99 });
    return u;
  };
  return { s, f, h, foe };
}
// O relógio do jogo é s.time (passos de 0,25 s) + a fração acumulada.
const run = (s, sec, stick = null) => {
  for (let k = 0; k < Math.round(sec * 60); k++) s.acc = advanceFrame(w, s, s.acc || 0, 1 / 60, stick);
};
const now = (s) => s.time + (s.acc || 0);
const dodge = (s, stick) => sidestep(w, s, stick, s.acc || 0);

// 1) Cadeia, dano por segundo e recuo.
for (const i of [0, 1]) {
  const { s, f, h, foe } = arena(i);
  const t = foe(0, 45);
  t.stun = 999; // boneco parado
  assert.equal(attackNearest(w, s), "");
  const hits = [];
  let acc = 0,
    hp = t.hp,
    pushed = 0;
  for (let k = 0; k < 600; k++) {
    const z = t.z;
    acc = advanceFrame(w, s, acc, 1 / 60);
    if (t.hp < hp) {
      hits.push({ at: s.time, d: hp - t.hp, z: t.z - z, cut: h.combo });
      hp = t.hp;
    }
    pushed = Math.max(pushed, t.z - 45);
  }
  // 10 s: o combate antigo dava 8 golpes (1 + 1 + 1,25 + 1 + 1 + 1,25 + 1 + 1 = 8,5 golpes-base).
  const base = hits[0].d / L.dano[0];
  const total = hits.reduce((a, x) => a + x.d, 0) / base;
  const ratio = total / 8.5;
  lines.push(`herói ${i}: ${hits.length} cortes em 10 s (antes 8); dano ${total.toFixed(2)} golpes-base = ${(ratio * 100).toFixed(0)}% do antigo; recuo total ${pushed.toFixed(1)} m`);
  assert(hits.length >= 14, "cadeia rápida: " + hits.length);
  assert(ratio > 1.05 && ratio < 1.45, "dano por segundo controlado: " + ratio);
  // O 3º corte (a cada três) empurra mais longe que os dois primeiros.
  const third = hits.filter((x, k) => k % 3 === 2),
    light = hits.filter((x, k) => k % 3 !== 2);
  assert(Math.max(...third.map((x) => x.z)) > Math.max(...light.map((x) => x.z)) + 0.5, "3º corte empurra mais");
  assert(t.staggered > 0, "3º corte desequilibra");
  // Série de acertos.
  assert.equal(f.chain.n, hits.length);
  assert.equal(f.chain.best, hits.length);
  s.teams.forEach((q) => (q.auto = false));
  delete h.mark;
  t.hp = 0;
  run(s, L.serie.janela + 0.5);
  const t2 = foe(h.x, h.z + 2);
  t2.stun = 999;
  attackNearest(w, s);
  run(s, 0.6);
  assert.equal(f.chain.n, 1, "série zera depois da janela");
}

// 2) Recuo não atravessa obstáculo nem sai do mapa livre.
{
  const { s, h, foe } = arena(0, 2102);
  const t = foe(0, 45);
  t.stun = 999;
  attackNearest(w, s);
  let bad = 0;
  let acc = 0;
  for (let k = 0; k < 900; k++) {
    acc = advanceFrame(w, s, acc, 1 / 60);
    if (!w.free(Math.round(t.x), Math.round(t.z)) && !w.free(t.x, t.z)) bad++;
  }
  assert.equal(bad, 0, "inimigo empurrado para dentro de obstáculo");
  lines.push(`recuo: 15 s empurrando sem atravessar obstáculo (alvo a ${dist(t, h).toFixed(1)} m do herói)`);
}

// 3) Rivais e soldados seguem as regras antigas (1,25 s / 1,5 s, sem recuo).
{
  const { s, foe } = arena(0, 2103);
  const rival = champion(s, s.teams[1]);
  Object.assign(rival, { x: 60, z: 60, hp: 5000, mark: null });
  const t = foe(60, 62);
  t.team = 2;
  t.stun = 999;
  const z0 = t.z;
  const swings = [];
  for (let k = 0; k < 40; k++) {
    tick(w, s);
    if (rival.hit != null && rival.hit !== swings.at(-1)) swings.push(rival.hit);
  }
  if (swings.length >= 2) assert(swings[1] - swings[0] >= 1.25 - 1e-6, "rival na cadência antiga");
  assert(!s.strikes.some((a) => a.from === rival.id && a.blade));
  assert(Math.abs(t.z - z0) < 1e-9 || t.hp === 100000, "rival não empurra");
  lines.push(`rival: ${swings.length} golpes em 10 s, sem lâmina nem recuo`);
}

// 4) Esquiva: 2 cargas seguidas, depois espera a recarga.
{
  const { s, h } = arena(0, 2104);
  assert(dodge(s, { x: 1, z: 0 }));
  assert(!dodge(s, { x: -1, z: 0 }), "não esquiva no meio da esquiva");
  run(s, L.esquiva.duracao + 0.02);
  const x1 = h.x;
  assert(Math.abs(x1 - L.esquiva.distancia) < 0.26, "distância " + x1);
  assert(dodge(s, { x: -1, z: 0 }), "segunda carga");
  run(s, L.esquiva.duracao + 0.02);
  assert(!dodge(s, { x: 1, z: 0 }), "sem cargas");
  const wait0 = h.rollReady - now(s);
  assert(wait0 > 0 && wait0 <= L.esquiva.recarga + 1e-6, "espera " + wait0);
  run(s, wait0 + 0.02);
  assert(dodge(s, { x: 1, z: 0 }), "carga recarregada");
  lines.push(`esquiva: 2 cargas, ${L.esquiva.distancia} m em ${L.esquiva.duracao} s; terceira só após ${wait0.toFixed(2)} s`);
}

// 5) Esquiva perfeita: golpe a caminho passa em branco e o próximo corte é contra-golpe.
{
  const { s, f, h, foe } = arena(0, 2105);
  const t = foe(0, 45);
  t.stun = 999;
  // Sem golpe a caminho: esquiva comum, sem contra-golpe.
  assert(dodge(s, { x: 1, z: 0 }));
  assert(!(h.counterUntil > s.time) && !h.perfectAt);
  run(s, 0.5);
  Object.assign(h, { x: 0, z: 43 });
  const hp = h.hp;
  s.strikes.push({ target: h.id, from: t.id, team: t.team, d: 300, travel: 0, at: s.time + 0.25, x: t.x, z: t.z, tx: h.x, tz: h.z });
  assert(dodge(s, { x: -1, z: 0 }));
  assert(h.perfectAt === now(s) && h.counterUntil > s.time && f.perfectDodges === 1);
  run(s, 0.5);
  assert.equal(h.hp, hp, "golpe passou em branco");
  attackNearest(w, s);
  let counter = null;
  let acc = 0;
  for (let k = 0; k < 120 && !counter; k++) {
    acc = advanceFrame(w, s, acc, 1 / 60);
    counter = s.strikes.find((a) => a.from === h.id && a.blade === 4);
  }
  assert(counter && counter.finisher, "contra-golpe depois da esquiva perfeita");
  run(s, 0.6);
  assert(t.staggered > 0, "contra-golpe desequilibra");
  lines.push("esquiva perfeita: golpe de 300 em branco, contra-golpe com desequilíbrio");
}

// 6) Aparar no instante: o atacante fica desequilibrado e recua; guarda comum: só recua.
{
  const { s, h, foe } = arena(0, 2106);
  const t = foe(0, 45.2);
  t.cd = 0;
  // Aparar: guarda erguida no instante do golpe.
  s.strikes.push({ target: h.id, from: t.id, team: t.team, d: 100, travel: 0, at: s.time + 0.25, x: t.x, z: t.z, tx: h.x, tz: h.z });
  assert(defend(s, true));
  const d0 = dist(t, h);
  tick(w, s);
  assert(h.parryClash === s.time, "aparou");
  assert(t.stun >= s.time + L.aparar.atordoa - 1e-9, "atacante desequilibrado");
  const d1 = dist(t, h);
  assert(d1 - d0 > L.aparar.empurra - 0.3, "atacante recuou " + (d1 - d0));
  // Guarda comum (depois da janela de aparar): o atacante só recua um pouco.
  Object.assign(t, { x: 0, z: 45.2, stun: 0 });
  for (let k = 0; k < 4; k++) tick(w, s);
  assert(braced(h, s.time));
  s.strikes.push({ target: h.id, from: t.id, team: t.team, d: 100, travel: 0, at: s.time + 0.25, x: t.x, z: t.z, tx: h.x, tz: h.z });
  const d2 = dist(t, h);
  t.stun = s.time + 5; // fica parado: mede só o recuo
  tick(w, s);
  const d3 = dist(t, h);
  assert(h.parryClash !== s.time);
  assert(d3 - d2 > L.aparar.escudo - 0.3 && d3 - d2 < L.aparar.empurra, "recuo no escudo " + (d3 - d2));
  lines.push(`aparar: atacante desequilibrado ${L.aparar.atordoa} s e empurrado ${(d1 - d0).toFixed(2)} m; guarda comum ${(d3 - d2).toFixed(2)} m`);
}

console.log(lines.join("\n"));
console.log("Lâmina OK");
