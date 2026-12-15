// Melhoria 7 — Varkor e a disputa pelo Coração.
// Créditos (80% dano / 20% último golpe), queda separada da captura,
// anel de 8 m e 6 s sem rivais, bônus de 90 s sem somar com a Fortaleza,
// aviso do rei, contestação da IA, sinais com janela real de esquiva,
// segundo despertar (outra caldeira, asas, escamas e abertura), três disputas,
// save/reload sem pagamento ou crédito duplicado.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, tick, migrate } from "../src/game.js";
import { dist } from "../src/world.js";
import { dragonHP, nest, scales, awakened } from "../src/dragon.js";
import { siegeFactor } from "../src/conquest.js";
import { VARKOR } from "../src/config/melhorias.js";

const out = [];
const ok = (m) => out.push("  • " + m);
function init(seed = 174) {
  const s = create(w, 0, 1, seed);
  for (const f of s.teams) f.auto = false;
  return s;
}
const step = (s, n = 0.25) => {
  for (let i = 0; i < Math.round(n * 4); i++) tick(w, s);
};
function awake(seed) {
  const s = init(seed),
    e = s.events[6];
  s.time = e.spawn - 35;
  step(s, 35);
  assert.equal(e.guard.hp, dragonHP);
  return s;
}
// Coloca a unidade i (do time do índice) perto da caldeira, parada.
function place(s, i, dx, dz, kind = "sw") {
  const u = s.units[i],
    e = s.events[6];
  Object.assign(u, {
    kind,
    hp: 290,
    x: e.x + dx,
    z: e.z + dz,
    cd: 99,
    dest: null,
    wp: null,
    chase: null,
    focus: null,
  });
  u.prevX = u.x;
  u.prevZ = u.z;
  return u;
}
function strike(s, team, d) {
  s.strikes.push({
    at: s.time + 0.25,
    travel: 0.25,
    from: s.units[team * 10].id,
    team,
    target: -7,
    d,
  });
}
const far = (s, u) => {
  u.x = s.events[6].x + 60;
  u.prevX = u.x;
};
const gold = (s) => s.teams.map((f) => f.stock[2]);
// Ouro pago por um trecho, descontada a economia: compara com um clone que
// corre o mesmo trecho sem os golpes em Varkor (o clone não tem as strikes).
function paidBy(s, run) {
  const ctrl = structuredClone(s);
  const g0 = gold(s);
  run(s);
  ctrl.strikes = ctrl.strikes.filter((a) => a.target !== -7);
  run(ctrl, true);
  return gold(s).map((g, i) => Math.round((g - g0[i] - (gold(ctrl)[i] - g0[i])) * 1000) / 1000);
}

// 1. Créditos: 80% pelo dano, 20% ao último golpe; soma exata da bolsa.
{
  const s = awake(),
    e = s.events[6];
  place(s, 0, 30, 0);
  place(s, 10, -30, 0);
  place(s, 20, 0, 30);
  const got = paidBy(s, (x, ctrl) => {
    if (!ctrl) {
      strike(x, 0, 420);
      strike(x, 1, 210);
    }
    step(x);
    if (!ctrl) strike(x, 2, 5000);
    step(x);
  });
  assert.equal(got.reduce((a, b) => a + b, 0), VARKOR.bolsa);
  // 420/840 de 120 = 60; 210/840 = 30; último golpe 210/840 = 30 + 30.
  assert.deepEqual(e.gold, [60, 30, 60]);
  assert.deepEqual(got, [60, 30, 60]);
  assert.equal(e.slain, 2);
  assert.equal(s.teams[2].varkorKills, 1);
  const again = paidBy(s, (x, ctrl) => {
    if (!ctrl) strike(x, 0, 100);
    step(x);
  });
  assert.deepEqual(again, [0, 0, 0]);
  assert.equal(s.teams[2].varkorKills, 1);
  ok("créditos 80/20: [60, 30, 60] = 150; queda creditada uma vez (último golpe: Falcão)");
}

// 2. Coração: 8 m, 6 s sem rivais, contestação zera, bônus 90 s sem somar.
{
  const s = awake(),
    e = s.events[6];
  for (const u of s.units) if (u.kind !== "w") far(s, u);
  const a = place(s, 0, VARKOR.coracaoRaio + 0.6, 0);
  strike(s, 0, 5000);
  step(s);
  step(s, 8);
  assert.equal(e.claim, 0, "fora do anel não toma");
  a.x = e.x + VARKOR.coracaoRaio - 1;
  a.prevX = a.x;
  step(s, 3);
  assert.equal(e.claim, 3);
  const b = place(s, 10, -3, 0);
  step(s);
  assert.equal(e.claim, 0);
  assert(e.contested);
  far(s, b);
  step(s, VARKOR.coracaoTempo - 0.25);
  assert.equal(e.owner, -1);
  step(s);
  assert.equal(e.owner, 0);
  const f = s.teams[0];
  assert.equal(f.heart, s.time + VARKOR.bonus);
  assert.equal(siegeFactor(s, f), 1 + VARKOR.cercoCoracao);
  s.fort.owner = 0;
  assert.equal(siegeFactor(s, f), 1 + VARKOR.cercoCoracao, "não soma com a Fortaleza");
  s.fort.owner = -1;
  step(s, VARKOR.bonus);
  assert(!(f.heart > s.time));
  assert.equal(siegeFactor(s, f), 1);
  ok("Coração: 8 m, 6 s, contestação zera; +60% por 90 s, expira, não soma com a Fortaleza");
}

// 3. Aviso do rei e contestação pela IA.
{
  const s = awake(),
    e = s.events[6];
  for (const u of s.units) if (u.kind !== "w") far(s, u);
  s.player = 0;
  s.teams[2].auto = true;
  s.teams[2].civilOnly = false;
  strike(s, 1, 5000);
  step(s);
  place(s, 10, 2, 0);
  const ai = [21, 22, 23].map((i, k) => place(s, i, 15 + k, 6));
  const logs = s.log.length;
  step(s, 2);
  const msgs = s.log.slice(0, s.log.length - logs + 12).map((l) => l.msg);
  assert(msgs.some((m) => m.startsWith("Coração em risco")), msgs.join(" | "));
  assert.equal(msgs.filter((m) => m.startsWith("Coração em risco")).length, 1);
  assert(ai.every((u) => u.dest && dist(u.dest, e) < VARKOR.coracaoRaio));
  step(s, 3);
  assert(e.contested || e.claim === 0, "a IA entrou no anel");
  assert.equal(e.owner, -1);
  ok("rei avisa uma vez ('Coração em risco'); IA a até 24 m entra no anel e contesta");
}

// 4. Sinais legíveis: mordida avisa 0,75 s e a esquiva no fechamento evita.
{
  const s = awake(),
    e = s.events[6],
    g = e.guard;
  for (const u of s.units) if (u.kind !== "w") far(s, u);
  const u = place(s, 0, 5, 0, "hero");
  g.breath = s.time + 99;
  for (let i = 0; i < 12 && g.bite == null; i++) step(s);
  assert.equal(g.prey, u.id);
  assert.equal(g.bite, s.time);
  const at = g.bite;
  step(s, VARKOR.mordida - 0.25);
  assert.equal(u.hp, 290, "sem dano durante o aviso");
  u.roll = { x: u.x, z: u.z, end: u, at: s.time, until: s.time + 0.32 };
  step(s);
  assert.equal(u.hp, 290);
  assert.equal(u.avoided, at + VARKOR.mordida);
  delete u.roll;
  step(s, 2 - VARKOR.mordida);
  step(s, VARKOR.mordida);
  assert(u.hp < 290, "sem esquiva a mordida acerta");
  ok("mordida: aviso de " + VARKOR.mordida + " s, rolar no fechamento evita, sem rolar acerta");
}

// 5. Segundo despertar: outra caldeira, asas com aviso e escamas/abertura.
{
  const regions = [];
  for (let seed = 1; seed <= 30; seed++) {
    const a = nest(w, seed, 180),
      b = nest(w, seed, 180, a),
      c = nest(w, seed, 180, b);
    assert.notEqual(b.region, a.region);
    assert.notEqual(c.region, b.region);
    assert.equal(b.cycle, 2);
    assert(awakened(b) && !awakened(a));
    regions.push(b.region);
  }
  assert.equal(new Set(regions).size, 3);
  const s = init(),
    first = s.events[6];
  first.owner = 1;
  first.returnAt = s.time + 40;
  step(s, 5.25);
  const e = s.events[6];
  assert.notEqual(e, first);
  assert.notEqual(e.region, first.region);
  assert(s.log.some((l) => l.msg.includes("Varkor retorna") && l.msg.includes("asas")));
  step(s, e.spawn - s.time);
  const g = e.guard;
  for (const u of s.units) if (u.kind !== "w") far(s, u);
  g.breath = s.time + 99;
  g.next = s.time + 99;
  const a = place(s, 0, 6, 0, "hero"),
    b = place(s, 1, -7, 2, "sw"),
    c = place(s, 2, 0, VARKOR.segundo.asaRaio + 2, "sw");
  // Parados no lugar (atordoados) para medir o raio exato.
  for (const u of [b, c]) u.stun = s.time + 10;
  g.wingNext = s.time;
  step(s);
  assert(g.wing, "asas anunciadas");
  assert.equal(g.wing.at - s.time, VARKOR.segundo.aviso);
  step(s, VARKOR.segundo.aviso - 0.25);
  assert.equal(a.hp, 290, "sem dano durante o aviso");
  a.roll = { x: a.x, z: a.z, end: { x: a.x, z: a.z }, at: s.time, until: s.time + 0.32 };
  step(s);
  assert(!g.wing);
  assert.equal(a.hp, 290, "esquiva evita as asas");
  assert(b.hp < 290, "dentro do raio sofre");
  assert(dist(c, g) > VARKOR.segundo.asaRaio);
  assert.equal(c.hp, 290, "fora do raio não sofre");
  assert.equal(scales(s, g), VARKOR.segundo.exposto);
  const hp = g.hp;
  strike(s, 0, 100);
  step(s);
  assert.equal(hp - g.hp, 100 * VARKOR.segundo.exposto);
  step(s, VARKOR.segundo.exposto_s);
  assert.equal(scales(s, g), VARKOR.segundo.escamas);
  const hp2 = g.hp;
  strike(s, 0, 100);
  step(s);
  assert.equal(hp2 - g.hp, 100 * VARKOR.segundo.escamas);
  ok(
    "segundo despertar: outra caldeira (3 regiões), aviso 'asas', anel " +
      VARKOR.segundo.aviso +
      " s, esquiva evita, escamas ×" +
      VARKOR.segundo.escamas +
      " e abertura ×" +
      VARKOR.segundo.exposto,
  );
}

// 6. Três disputas completas com save/reload: queda, captura, duração,
// expiração, novo despertar e nenhum pagamento duplicado.
const disputes = [
  { name: "mesmo reino abate e toma", kill: 0, take: 0 },
  { name: "Coroa roubada (abate Aurora, toma Areia)", kill: 0, take: 1 },
  { name: "três reinos no anel, Falcão resiste", kill: 1, take: 2, crowd: true },
];
for (const d of disputes) {
  let s = awake(),
    e = s.events[6];
  for (const u of s.units) if (u.kind !== "w") far(s, u);
  s.player = d.take;
  const paid = paidBy(s, (x, ctrl) => {
    if (!ctrl) strike(x, d.kill, 5000);
    step(x);
  });
  assert.equal(paid.reduce((a, b) => a + b, 0), VARKOR.bolsa);
  assert.equal(e.slain, d.kill);
  // Salva e recarrega com o Coração ainda em disputa.
  s = migrate(w, JSON.parse(JSON.stringify(s)));
  e = s.events[6];
  const reload = paidBy(s, (x, ctrl) => {
    if (!ctrl) strike(x, d.kill, 5000);
    step(x);
  });
  assert.deepEqual(reload, [0, 0, 0], "sem pagamento após reload");
  const taker = place(s, d.take * 10, 2, 0);
  if (d.crowd) {
    const others = [0, 1].map((t) => place(s, t * 10 + 1, -2, t));
    step(s, 3);
    assert.equal(e.claim, 0);
    assert(e.contested);
    others.forEach((u) => far(s, u));
  }
  step(s, VARKOR.coracaoTempo + 0.25);
  assert.equal(e.owner, d.take);
  const f = s.teams[d.take];
  assert(f.heart > s.time);
  assert.equal(s.teams[d.kill].varkorKills, 1);
  if (d.take !== d.kill) assert(s.awards.includes("Coroa roubada"));
  far(s, taker);
  s = migrate(w, JSON.parse(JSON.stringify(s)));
  step(s, VARKOR.bonus);
  assert(!(s.teams[d.take].heart > s.time), "bônus expira");
  step(s, VARKOR.retorno - VARKOR.bonus - VARKOR.aviso);
  const next = s.events[6];
  assert.equal(next.cycle, 2);
  assert.notEqual(next.region, e.region, "outra caldeira");
  assert.equal(next.owner, -1);
  assert(next.spawn > s.time);
  assert.equal(s.teams[d.kill].varkorKills, 1, "sem crédito duplicado");
  // A economia corre; a bolsa de Varkor não volta a ser paga.
  assert(!s.events.some((x) => x !== e && x.slain != null));
  step(s, next.spawn - s.time + 0.25);
  assert.equal(next.guard.hp, dragonHP);
  ok(
    d.name +
      ": bolsa " +
      paid.join("/") +
      ", Coração " +
      ["Aurora", "Areia", "Falcão"][d.take] +
      " 90 s, expira, novo despertar ciclo 2 de " +
      ["Sudeste", "Sudoeste", "Norte"][e.region] +
      " para " +
      ["Sudeste", "Sudoeste", "Norte"][next.region] +
      "",
  );
}

// 7. Arena transitável: com Varkor morto, o centro da caldeira fica livre.
{
  for (let seed = 1; seed <= 12; seed++) {
    const e = nest(w, seed, 180),
      e2 = nest(w, seed, 180, e);
    for (const n of [e, e2])
      for (let a = 0; a < 6.28; a += 0.5)
        assert(w.clearLine({ x: n.x + 12 * Math.cos(a), z: n.z + 12 * Math.sin(a) }, n));
  }
  ok("arena: o centro é alcançável em linha reta de 12 m por todos os lados (24 caldeiras)");
}
// 8. Partidas completas da IA (três reinos): quedas, capturas, despertares.
{
  const rows = [];
  for (const seed of [711, 712, 713]) {
    const s = create(w, seed % 3, 1, seed);
    let kills = 0,
      hearts = 0,
      cycles = 1,
      cur = s.events[6],
      owned = false,
      stolen = 0;
    for (let k = 0; k < 4 * 1500 && s.winner == null; k++) {
      tick(w, s);
      const e = s.events[6];
      if (e !== cur) {
        assert.notEqual(e.region, cur.region);
        cycles = e.cycle;
        cur = e;
        owned = false;
      }
      if (e.owner >= 0 && !owned) {
        owned = true;
        hearts++;
        if (e.slain !== e.owner) stolen++;
        assert(s.teams[e.owner].heart > s.time);
      }
    }
    kills = s.teams.reduce((n, f) => n + (f.varkorKills || 0), 0);
    // Cada despertar abatido credita uma queda; nenhum a mais.
    assert(kills <= cycles && hearts <= kills, `${kills} quedas, ${hearts} corações, ${cycles} ciclos`);
    rows.push(`semente ${seed}: ${kills} quedas, ${hearts} Corações (${stolen} roubados), ${cycles} despertares, ${s.winner != null ? "vencedor " + s.winner : "sem vencedor"} em ${s.time} s`);
  }
  ok("partidas IA — " + rows.join("; "));
}
console.log("Varkor e o Coração OK\n" + out.join("\n"));
