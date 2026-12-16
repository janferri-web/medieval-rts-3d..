// 1.19 • Acampamentos militares: avaliação do rei, destacamento a pé, obra
// sem aparecer pronto, benefícios, guarnição, colisão, destruição,
// reconstrução, rivais, salvamento e nenhuma duplicação.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, champion, tick, migrate, workers, stats, owned, siege } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { sources } from "../src/sight.js";
import {
  campReview,
  requestCamp,
  campsOf,
  campGuards,
  campPrice,
  campParts,
  isCamp,
} from "../src/camps.js";
import { ACAMPAMENTO as A, TORRES, RECUPERACAO } from "../src/config/melhorias.js";
import { dist, edge } from "../src/world.js";

const lines = [];
const run = (s, sec) => {
  for (let j = 0; j < sec * 4; j++) tick(w, s);
};
const notes = [];
const note = (s, team, msg, p) => notes.push(msg);
function begin(i = 0, seed = 1900) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  f.stock = [900, 900, 900, 900];
  return { s, f, h };
}
// Converte trabalhadores em soldados parados perto da aldeia.
function troops(s, f, kinds) {
  const t = w.towns[f.id];
  const list = workers(s, f).slice(0, kinds.length);
  list.forEach((u, i) => {
    Object.assign(u, w.near({ x: t.x + 12 + (i % 4) * 1.6, z: t.z + 12 + Math.floor(i / 4) * 1.6 }), {
      kind: kinds[i],
      hp: stats[kinds[i]][0],
      mode: "idle",
      job: null,
      bag: null,
      dest: null,
      wp: null,
    });
  });
  return list;
}
// Ponto livre a `k` metros da aldeia, rumo ao centro do mapa.
function toward(f, k) {
  const t = w.towns[f.id],
    len = Math.hypot(t.x, t.z);
  return { x: t.x - (t.x / len) * k, z: t.z - (t.z / len) * k };
}
const army = (s, f) => owned(s, f).filter((u) => u.kind !== "w" && u.kind !== "hero").length;
const civil = (s, f) => owned(s, f).filter((u) => u.kind === "w").length;

// 1. Avaliação do rei: cada motivo de recusa.
{
  const { s, f } = begin();
  const p = toward(f, 80);
  assert.equal(campReview(w, s, f, p).error, "Não temos soldados disponíveis.");
  troops(s, f, ["ar", "ar", "sw", "sp", "sw", "sw"]);
  assert.equal(campReview(w, s, f, toward(f, 15)).error, "Perto demais da aldeia.");
  assert.equal(campReview(w, s, f, toward(f, 260)).error, "Longe demais da aldeia.");
  const rival = s.sites.find((b) => b.type === "salao" && b.team === 1);
  assert.equal(campReview(w, s, f, { x: rival.x + 30, z: rival.z }).error?.length > 0, true);
  const poor = f.stock.slice();
  f.stock = [10, 10, 10, 10];
  assert.equal(campReview(w, s, f, p).error, "Faltam recursos.");
  f.stock = poor;
  const ok = campReview(w, s, f, p);
  assert.equal(ok.error, "", "local bom aprovado");
  assert.equal(ok.crew.length, A.destacamento);
  assert.equal(ok.crew.filter((u) => u.kind === "ar").length, 2, "dois arqueiros para a torre");
  // Ameaça à aldeia: o rei não manda ninguém.
  (f.intel ??= {})[999] = { x: w.towns[f.id].x + 5, z: w.towns[f.id].z, until: s.time + 30 };
  assert.equal(campReview(w, s, f, p).error, "A aldeia está sob ataque!");
  delete f.intel[999];
  lines.push("Rei recusa: sem soldados, perto, longe, rival, sem recursos, aldeia atacada");
}

// 2. Aprovado: paga uma vez, o destacamento caminha e constrói; nada surge pronto.
let saved;
{
  const { s, f, h } = begin(0, 1910);
  const crewAll = troops(s, f, ["ar", "ar", "sw", "sp", "sw", "sw", "sp", "sw"]);
  const p = toward(f, 85);
  const before = f.stock.slice(),
    soldiers = army(s, f),
    workers0 = civil(s, f);
  const r = requestCamp(w, s, f, p, note);
  assert(r.ok, r.error);
  const b = r.site;
  assert(isCamp(b) && !b.ready && b.progress === 0, "obra aberta, não pronta");
  assert.deepEqual(
    f.stock,
    before.map((n, i) => n - A.custo[i]),
    "pago uma única vez",
  );
  assert(notes.some((m) => m.startsWith("Rei · Destacamento a caminho")));
  const crew = campGuards(s, b);
  assert.equal(crew.length, A.destacamento);
  assert(crew.every((u) => dist(u, b) > A.raioObra + 10), "o destacamento parte da aldeia");
  // Pedido repetido no mesmo lugar: recusado (já há acampamento perto), sem cobrar.
  const mid = f.stock.slice();
  assert(!requestCamp(w, s, f, p, note).ok);
  assert.deepEqual(f.stock, mid);
  // Enquanto caminham, a obra não anda.
  run(s, 4);
  assert.equal(b.progress, 0, "sem construtor ao lado, sem progresso");
  let arrive = null,
    sawBuild = false;
  for (let t = 0; t < 160 && !b.ready; t += 0.25) {
    tick(w, s);
    if (b.progress > 0 && arrive == null) arrive = s.time;
    if (crew.some((u) => u.mode === "build")) sawBuild = true;
  }
  assert(arrive != null && arrive > 8, "obra começa só quando chegam: " + arrive);
  assert(b.ready, "pronto");
  assert(sawBuild, "gesto de construção durante a obra");
  const took = s.time - arrive;
  assert(took > 10 && took < A.obra + 1, "duração da obra " + took);
  assert.equal(army(s, f), soldiers, "nenhum soldado criado ou perdido");
  lines.push(`Destacamento caminhou ${Math.round(arrive)} s e construiu em ${Math.round(took)} s, pago uma vez`);
  // Vigias na torre e guardas nos postos.
  run(s, 12);
  const up = crew.filter((u) => u.tower === b.id);
  assert.equal(up.length, 2, "dois arqueiros na torre de vigia");
  assert(up.every((u) => u.kind === "ar"));
  const ground = crew.filter((u) => u.tower == null);
  assert(ground.every((u) => dist(u, b) < A.guarda), "guardas no acampamento");
  // Colisão: tendas e paliçadas bloqueiam; ninguém dentro delas; a porta é livre.
  for (const part of campParts(b)) assert(!w.free(Math.round(part.x), Math.round(part.z)), "peça sólida");
  for (const u of ground)
    for (const part of campParts(b)) assert(edge(part, u) > 0.2, "guarda fora das tendas");
  assert(w.free(b.gate.x, b.gate.z), "porta livre");
  // Visão +40% e alcance +35%.
  const eye = sources(s, f.id).find((l) => l.x === b.x && l.z === b.z);
  assert(Math.abs(eye.r - TORRES.visao * A.visaoTorre) < 0.01, "visão " + eye.r);
  const foe = owned(s, s.teams[1]).find((u) => u.kind === "w");
  const ang = Math.atan2(b.x - w.towns[f.id].x, b.z - w.towns[f.id].z);
  Object.assign(foe, w.near({ x: b.x + Math.sin(ang) * 42, z: b.z + Math.cos(ang) * 42 }), {
    kind: "sw",
    hp: 900,
    stun: 1e9,
    job: null,
    dest: null,
    mode: "idle",
  });
  const d = dist(foe, b);
  assert(d > TORRES.arqueiro.alcance + 2 && d < TORRES.arqueiro.alcance * A.alcanceArqueiro, "inimigo a " + d);
  run(s, 6);
  assert(foe.hp < 900, "vigias acertam a " + Math.round(d) + " m (torre comum: " + TORRES.arqueiro.alcance + " m)");
  foe.hp = 0;
  lines.push(`Vigias acertam a ${Math.round(d)} m; visão ${eye.r} m; tendas sólidas, guardas fora delas`);
  saved = { s, f, b, crewIds: crew.map((u) => u.id), h };
}

// 2b. Como no jogo: rei automático ligado. O destacamento não é desviado
//     para expedições, e os civis não constroem o acampamento.
{
  const { s, f } = begin(0, 77);
  f.auto = true;
  troops(s, f, ["ar", "ar", "sw", "sp", "sw", "sw"]);
  const r = requestCamp(w, s, f, toward(f, 80), note);
  assert(r.ok, r.error);
  const ids = r.crew.map((u) => u.id);
  for (let t = 0; t < 90 && !r.site.ready; t++) {
    run(s, 1);
    assert(
      !s.units.some((u) => u.kind === "w" && u.job === r.site.id),
      "civil não trabalha no acampamento",
    );
  }
  assert(r.site.ready, "pronto com o rei automático");
  const crew = s.units.filter((u) => ids.includes(u.id));
  assert(crew.every((u) => u.camp === r.site.id && dist(u, r.site) < A.guarda), "destacamento ficou no acampamento");
  lines.push("Com o rei automático: destacamento não é desviado, civis não constroem");
}

// 3. Recuperação: soldado +100% e herói +50% perto do acampamento.
{
  const { s, f, b, h } = saved;
  const u = campGuards(s, b).find((x) => x.tower == null);
  const far = owned(s, f).find((x) => x.kind === "sw" && x.camp == null);
  const cap = stats.sw[0];
  for (const x of [u, far]) {
    x.hp = cap * 0.4;
    x.calmHp = x.hp;
    x.calmSince = s.time - 100;
  }
  Object.assign(far, w.near(toward(f, 40)), { dest: null, wp: null });
  run(s, 4);
  const gainNear = u.hp - cap * 0.4,
    gainFar = far.hp - cap * 0.4;
  assert(gainFar > 0 && Math.abs(gainNear / gainFar - A.curaTropas) < 0.05, `soldado ${gainNear} × ${gainFar}`);
  // Herói: compara a recuperação perto e longe.
  const cap2 = 1000;
  const heal = (p) => {
    Object.assign(h, w.near(p), { dest: null, wp: null, hp: 300, hurt: s.time - 50, hit: s.time - 50 });
    h.recoverySince = s.time - 50;
    h.motionAt = s.time - 50;
    h.combatAt = s.time - 50;
    const hp0 = h.hp;
    run(s, 2);
    return h.hp - hp0;
  };
  const nearH = heal({ x: b.x + b.c * 0 - b.s * -5, z: b.z + b.s * 0 + b.c * -5 }),
    farH = heal(toward(f, 40));
  assert(farH > 0 && Math.abs(nearH / farH - A.curaHeroi) < 0.06, `herói ${nearH} × ${farH}`);
  lines.push(`Recuperação perto: soldado ×${(gainNear / gainFar).toFixed(2)}, herói ×${(nearH / farH).toFixed(2)}`);
  void cap2;
}

// 4. Guarnição até 6 e reforços saindo do acampamento primeiro.
{
  const { s, f, b } = saved;
  f.auto = true;
  troops(s, f, ["sw", "sw", "sp", "sp", "sw", "sw"]).forEach((u) => (u.x += 0));
  for (let t = 0; t < 40; t++) run(s, 1);
  assert(campGuards(s, b).length <= A.guarnicao, "no máximo 6");
  assert.equal(campGuards(s, b).length, A.guarnicao, "rei completa a guarnição: " + campGuards(s, b).length);
  lines.push("Rei completou a guarnição: 6 (2 na torre, 4 de guarda)");
  f.auto = false;
}

// 4b. Ponto de reunião: com o herói em perigo perto do acampamento, os
//     reforços do rei saem dos guardas (ficam 2), não da aldeia distante.
{
  const { s, f, b, h } = saved;
  const ids = campGuards(s, b).filter((u) => u.tower == null).map((u) => u.id);
  const ang = Math.atan2(b.x - w.towns[f.id].x, b.z - w.towns[f.id].z);
  Object.assign(h, w.near({ x: b.x + Math.sin(ang) * 14, z: b.z + Math.cos(ang) * 14 }), { dest: null, wp: null, hp: 900 });
  const foes = troops(s, s.teams[1], ["sw", "sw", "sw", "sw", "sw"]);
  foes.forEach((u, i) => Object.assign(u, w.near({ x: h.x + Math.sin(ang) * 3 + i, z: h.z + Math.cos(ang) * 3 }), { stun: 1e9, hp: 4000 }));
  f.auto = true;
  let sent = [];
  for (let t = 0; t < 12 && !sent.length; t++) {
    run(s, 1);
    sent = s.units.filter((u) => ids.includes(u.id) && u.relief);
  }
  f.auto = false;
  assert(sent.length >= 1, "reforço saiu do acampamento");
  assert(campGuards(s, b).filter((u) => u.tower == null).length >= A.reforco, "ficam guardas");
  assert(sent.every((u) => u.camp == null), "quem sai deixa de ser guarda");
  lines.push(`Reforço do rei saiu do acampamento (${sent.length} guardas; ficaram ${A.reforco}+)`);
  foes.forEach((u) => (u.hp = 0));
  run(s, 1);
}

// 5. Salvamento e carregamento no meio da obra e depois de pronto.
{
  const { s, f } = begin(0, 1920);
  troops(s, f, ["ar", "ar", "sw", "sp"]);
  const r = requestCamp(w, s, f, toward(f, 80), note);
  assert(r.ok);
  run(s, 30);
  const mid = r.site.progress;
  const copy = JSON.parse(JSON.stringify(s));
  migrate(w, copy);
  const b2 = copy.sites[r.site.id];
  assert(isCamp(b2) && b2.parts.length && b2.progress === mid);
  assert(!w.free(Math.round(b2.parts[0].x), Math.round(b2.parts[0].z)), "colisão restaurada");
  run(copy, 60);
  assert(b2.ready, "obra continua depois de carregar");
  assert.equal(campGuards(copy, b2).length, 4);
  lines.push(`Salvo com obra em ${Math.round(mid * 100)}%, carregado e concluído`);
  migrate(w, s);
}

// 6. Destruição, ruínas, área liberada e reconstrução pela metade.
{
  const { s, f, b } = saved;
  migrate(w, s);
  const guards = campGuards(s, b).map((u) => u.id);
  const enemy = s.teams[1];
  const raiders = troops(s, enemy, ["sw", "sw", "sw", "sw", "sw", "sw"]);
  raiders.forEach((u, i) => Object.assign(u, w.near({ x: b.x - b.s * -8 + i, z: b.z + b.c * -8 }), { hp: 5000 }));
  // ataque real: os rivais cercam o acampamento até ruir
  assert(siege(w, s, raiders, b), "acampamento pode ser atacado");
  for (let t = 0; t < 240 && b.destroyed == null; t++) {
    run(s, 1);
    if (t % 5 === 0) siege(w, s, raiders.filter((u) => u.hp > 0 && u.focus !== b.id), b);
  }
  run(s, 0.5);
  assert(b.destroyed != null && !b.ready, "ruínas");
  assert(
    s.units.filter((u) => guards.includes(u.id) && u.hp > 0).every((u) => u.camp == null && u.tower == null),
    "guardas soltos",
  );
  assert(w.free(Math.round(b.parts[0].x), Math.round(b.parts[0].z)), "área das tendas liberada");
  assert.equal(campsOf(s, f).length, 0);
  // Reconstrução: mesmo lote, metade do custo.
  raiders.forEach((u) => (u.hp = 0));
  run(s, 1);
  troops(s, f, ["ar", "ar", "sw", "sp"]);
  const price = campPrice(s, f, b);
  assert.deepEqual(price, A.custo.map((n) => Math.round(n * A.reconstrucao)));
  const before = f.stock.slice();
  const r = requestCamp(w, s, f, { x: b.x + 3, z: b.z }, note);
  assert(r.ok, r.error);
  assert.equal(r.site, b, "reerguido sobre as ruínas");
  assert.deepEqual(f.stock, before.map((n, i) => n - price[i]));
  lines.push("Destruído vira ruína, solta os guardas e libera a área; reerguido pela metade");
}

// 7. Rivais erguem acampamento com as mesmas regras (pagam e mandam soldados).
{
  const { s } = begin(0, 1930);
  const r = s.teams[1];
  r.auto = true;
  r.stock = [600, 600, 600, 600];
  troops(s, r, ["ar", "ar", "sw", "sp", "sw", "sw", "sp", "sw", "sw", "sp", "ar", "sw", "sp", "sw"]);
  s.time = A.ia.inicio - 1;
  const stock0 = r.stock.slice();
  let made = null;
  for (let t = 0; t < 30 && !made; t++) {
    run(s, 1);
    made = campsOf(s, r)[0];
  }
  assert(made, "rival ergueu acampamento");
  assert(r.stock[0] <= stock0[0] - A.custo[0] + 40, "rival pagou");
  assert(campGuards(s, made).length >= A.minimo, "rival mandou destacamento");
  lines.push("Rival ergueu acampamento pagando e com destacamento");
}

// 8. Limite de 2 por reino.
{
  const { s, f } = begin(0, 1940);
  f.stock = [5000, 5000, 5000, 5000];
  troops(s, f, ["ar", "ar", "sw", "sp", "ar", "ar", "sw", "sp", "ar", "ar", "sw", "sp"]);
  const t = w.towns[f.id],
    len = Math.hypot(t.x, t.z);
  const side = (k, a) => ({
    x: t.x - (t.x / len) * k + (t.z / len) * a,
    z: t.z - (t.z / len) * k - (t.x / len) * a,
  });
  const done = [];
  for (const [k, a] of [
    [80, -40],
    [80, 40],
    [110, 0],
    [60, -60],
    [60, 60],
  ]) {
    const r = requestCamp(w, s, f, side(k, a), note);
    if (r.ok) done.push(r.site);
    if (done.length === 2) break;
  }
  assert.equal(done.length, 2, "dois acampamentos aceitos");
  const r = campReview(w, s, f, side(130, 0));
  assert.equal(r.error, "Já temos 2 acampamentos.");
  lines.push("Limite de 2 acampamentos por reino");
}

// 9. Falas do rei sobre o acampamento: curtas (≤ 34 letras) e todas ditas.
{
  const said = [...notes, ...saved.s.log.map((l) => l.msg)]
    .filter((m) => m.startsWith("Rei · "))
    .map((m) => m.slice(6));
  for (const m of [
    ...said,
    "Perto demais da aldeia.",
    "Longe demais da aldeia.",
    "Perto demais do rival.",
    "Já há um acampamento perto.",
    "Já temos 2 acampamentos.",
    "Terreno ruim para acampar.",
    "Não temos soldados disponíveis.",
    "A aldeia está sob ataque!",
  ])
    assert(m.length <= 34, m);
  assert(said.some((m) => m.startsWith("Acampamento pronto")), "rei avisa quando fica pronto");
  lines.push(`Falas do rei curtas (≤ 34 letras): ${new Set(said).size} distintas nos testes`);
}

console.log("Acampamentos OK •\n  • " + lines.join("\n  • "));
