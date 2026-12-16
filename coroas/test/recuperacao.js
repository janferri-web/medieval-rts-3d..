import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, tick, workers, stats } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { RECUPERACAO } from "../src/config/melhorias.js";
import { restSpots } from "../src/recovery.js";

// 1.17 • Recuperação espontânea das tropas: espera sem dano, taxa por tipo,
// dano interrompe, Salão acelera, mortos não voltam, nunca passa do máximo,
// rivais seguem a mesma regra, torre não soma e o estado sobrevive ao salvamento.
const lines = [];
const run = (s, sec) => {
  for (let j = 0; j < sec * 4; j++) tick(w, s);
};
function begin(i = 0, seed = 1700) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  return s;
}
// Soldado parado num ponto livre entre a aldeia e o centro (longe do Salão).
function soldier(s, team, kind, k = 0.55, off = 0) {
  const f = s.teams[team],
    t = w.towns[team],
    u = workers(s, f)[off];
  Object.assign(u, w.near({ x: t.x * k + off * 2, z: t.z * k }), {
    kind,
    hp: stats[kind][0] / 2,
    mode: "idle",
    job: null,
    bag: null,
    dest: null,
    wp: null,
  });
  u.prevX = u.x;
  u.prevZ = u.z;
  delete u.calmHp;
  delete u.calmSince;
  u.hurt = s.time; // acabou de sair do combate
  return u;
}
const far = (s, u) => restSpots(s, s.teams[u.team]).every((p) => Math.hypot(u.x - p.x, u.z - p.z) > p.r);

// 1. Cada tipo: nada antes da espera; depois, a taxa exata por segundo.
for (const kind of ["sw", "sp", "ar", "lc", "ha", "hc"]) {
  const s = begin(),
    u = soldier(s, 0, kind),
    rule = RECUPERACAO[kind],
    cap = stats[kind][0];
  assert.ok(far(s, u), kind + " longe do Salão");
  run(s, rule.espera - 1);
  assert.equal(u.hp, cap / 2, kind + ": recuperou antes da espera");
  run(s, 2);
  const a = u.hp;
  run(s, 10);
  const perSec = (u.hp - a) / 10 / cap;
  assert.ok(Math.abs(perSec - rule.taxa) < 1e-9, kind + " taxa " + perSec);
  lines.push(`${kind}: espera ${rule.espera} s, ${(rule.taxa * 100).toFixed(1)}%/s`);
}

// 2. Qualquer perda de vida interrompe e reinicia a espera (inclusive dano
// "cru", como veneno ou fera, sem passar pelo golpe comum).
{
  const s = begin(),
    u = soldier(s, 0, "sp");
  run(s, 14);
  assert.ok(u.mending, "deveria estar se recuperando");
  u.hp -= 10; // dano de fonte qualquer
  run(s, 0.25);
  const after = u.hp;
  assert.ok(!u.mending, "dano não interrompeu");
  run(s, 11);
  assert.equal(u.hp, after, "voltou a curar antes de 12 s");
  run(s, 2);
  assert.ok(u.hp > after, "não retomou após a espera");
  lines.push("dano reinicia a espera de 12 s; retoma depois");
}

// 3. Perto do próprio Salão: o dobro.
{
  const s = begin(),
    u = soldier(s, 0, "sw"),
    v = soldier(s, 0, "sw", 0.55, 1),
    hall = restSpots(s, s.teams[0])[0];
  Object.assign(v, w.near({ x: hall.x + 4, z: hall.z + 4 }));
  v.prevX = v.x;
  v.prevZ = v.z;
  run(s, 13);
  const a = u.hp,
    b = v.hp;
  run(s, 10);
  const ratio = (v.hp - b) / (u.hp - a);
  assert.ok(Math.abs(ratio - RECUPERACAO.salao.fator) < 1e-6, "Salão " + ratio);
  lines.push(`perto do Salão (${RECUPERACAO.salao.raio} m): ×${ratio}`);
}

// 4. Nunca passa do máximo; 5. mortos não voltam; 6. rivais seguem a regra.
{
  const s = begin(),
    u = soldier(s, 0, "ar"),
    d = soldier(s, 0, "sp", 0.55, 1),
    r = soldier(s, 1, "sw");
  u.hp = stats.ar[0] - 0.1;
  d.hp = 0;
  run(s, 20);
  assert.equal(u.hp, stats.ar[0], "passou do máximo");
  assert.ok(!(d.hp > 0), "morto recuperou");
  assert.ok(r.hp > stats.sw[0] / 2, "rival não recuperou");
  run(s, 300);
  assert.equal(r.hp, stats.sw[0], "rival não chegou ao máximo");
  assert.ok(!r.mending, "marca de cura ficou acesa no máximo");
  lines.push("teto respeitado, mortos não voltam, rivais com a mesma regra");
}

// 7. Abrigado na torre: só a cura da torre (não soma as duas).
{
  const s = begin(),
    u = soldier(s, 0, "ar");
  u.tower = 999;
  run(s, 14);
  assert.ok(!u.mending, "torre e recuperação somaram");
  lines.push("abrigado na torre: sem soma com a cura da torre");
}

// 8. Salvamento no meio da espera: continua de onde parou, sem reiniciar.
{
  const s = begin(),
    u = soldier(s, 0, "sw");
  run(s, 8);
  const copy = JSON.parse(JSON.stringify(s)),
    v = copy.units.find((x) => x.id === u.id);
  run(copy, 4.5);
  assert.ok(v.hp > stats.sw[0] / 2, "salvamento perdeu a espera");
  // Salvamento antigo (sem os campos): a espera começa no carregamento.
  const old = JSON.parse(JSON.stringify(s)),
    o = old.units.find((x) => x.id === u.id);
  delete o.calmHp;
  delete o.calmSince;
  const hp0 = o.hp;
  run(old, 11);
  assert.equal(o.hp, hp0, "salvamento antigo curou antes da espera");
  run(old, 2);
  assert.ok(o.hp > hp0, "salvamento antigo não migrou");
  lines.push("salvar/carregar mantém a espera; salvamento antigo migra");
}

// 9. Partida automática: ninguém se cura apanhando; a vida nunca passa do máximo.
{
  const s = create(w, 0, 1, 1717);
  openTown(w, s);
  let mendingHit = 0,
    over = 0,
    mended = 0;
  const before = new Map();
  for (let j = 0; j < 900 * 4 && s.winner == null; j++) {
    for (const u of s.units) before.set(u.id, u.hp);
    tick(w, s);
    for (const u of s.units) {
      if (!RECUPERACAO[u.kind] || u.pirate) continue;
      if (u.hp > stats[u.kind][0] + 1e-6) over++;
      if (u.mending) {
        mended++;
        if (s.time - (u.hurt ?? -1e9) < RECUPERACAO[u.kind].espera) mendingHit++;
      }
    }
  }
  assert.equal(over, 0, "vida acima do máximo");
  assert.equal(mendingHit, 0, "curou dentro da espera após dano");
  assert.ok(mended > 0, "ninguém se recuperou numa partida de 15 min");
  lines.push(`partida automática de ${Math.round(s.time)} s: ${mended} passos de recuperação, 0 durante combate`);
}

console.log("Recuperação das tropas OK\n  • " + lines.join("\n  • "));
