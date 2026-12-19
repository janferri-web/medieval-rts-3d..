// Testes da jornada de Lâmina (Floresta dos Antigos): terreno, armas e carga, fôlego, técnicas,
// encontros (acordar, desistir, assassinato), projéteis, mini chefes, recompensas, santuários,
// morte e retorno, e a travessia completa da região feita por um robô.
import assert from "node:assert/strict";
import { createWorld, step, emptyInput, equiparItem } from "../src/lamina/sim.js";
import { criarFloresta, LOCAIS, ENCONTROS } from "../src/lamina/jornada/regioes/floresta.js";
import { teleportar, golpesDe } from "../src/lamina/jornada/mundo.js";
import { armaDerivada, golpeComArma, novoInventario, guardar, carga, mobilidade, comparar } from "../src/lamina/jornada/equipamento.js";
import { ARMAS } from "../src/lamina/jornada/dados/armas.js";
import { INIMIGOS } from "../src/lamina/jornada/dados/inimigos.js";
import { criarBotJornada } from "../src/lamina/jornada/botJornada.js";
import { TUNING } from "../src/lamina/sim.js";

const DT = 1 / 60;
const log = (...a) => console.log("  " + a.join(" "));
const R = criarFloresta();
const T = R.terreno;

function run(w, secs, fn = () => emptyInput()) {
  const evs = [];
  for (let i = 0; i < Math.round(secs / DT); i++) {
    step(w, DT, fn(w, i));
    for (const e of w.events) evs.push({ ...e, t: w.t });
  }
  return evs;
}
const novo = (seed = 7) => createWorld({ seed, jornada: R });
const so = (w, enc) => {
  // deixa vivo só o encontro pedido
  for (const a of w.actors) if (a.team === "enemy" && a.enc !== enc) a.alive = false;
};

console.log("Jornada — região");
{
  assert.equal(LOCAIS.length, 12, "12 locais na Floresta dos Antigos");
  for (const L of LOCAIS) {
    const h = T.alturaEm(L.x, L.z);
    assert.ok(Number.isFinite(h), L.nome);
  }
  // caminhos entre todos os encontros e o início
  const w = novo();
  const nav = w.jornada.nav;
  for (const E of ENCONTROS) {
    const c = nav.caminho(R.inicio.x, R.inicio.z, E.x, E.z);
    assert.ok(c && c.length, "caminho até " + E.id);
  }
  log("caminho do início até cada um dos", ENCONTROS.length, "encontros");
  assert.equal(w.actors.filter((a) => a.team === "enemy").length, ENCONTROS.reduce((s, e) => s + e.inimigos.length, 0));
  for (const t of Object.keys(INIMIGOS)) assert.ok(INIMIGOS[t].tint && INIMIGOS[t].traje, "visual próprio: " + t);
  log("inimigos dormindo nos encontros:", w.actors.filter((a) => a.dormente).length);
}

console.log("Jornada — armas, carga e fôlego");
{
  const a = armaDerivada("andarilho"), o = armaDerivada("tempestade"), wk = armaDerivada("wakizashi");
  const L = TUNING.moves.L1;
  const gA = golpeComArma(a, "L1", L), gO = golpeComArma(o, "L1", L), gW = golpeComArma(wk, "L1", L);
  assert.ok(gO.hit > gA.hit && gA.hit > gW.hit, "mais pesada = preparo mais longo");
  assert.ok(gO.range > gA.range && gA.range > gW.range, "mais longa = mais alcance");
  assert.ok(gO.folego > gA.folego && gA.folego > gW.folego, "mais pesada = mais fôlego");
  for (const id of Object.keys(ARMAS)) {
    const d = armaDerivada(id);
    assert.ok(d.inercia > 0 && Number.isFinite(d.preparo), id);
  }
  const inv = novoInventario();
  const m0 = mobilidade(inv);
  guardar(inv, "placas");
  inv.equip.armadura = "placas";
  guardar(inv, "tempestade");
  inv.equip.arma = "tempestade";
  const m1 = mobilidade(inv);
  assert.ok(carga(inv).total > 10 && m1.corrida < m0.corrida && m1.esquiva < m0.esquiva, "carga pesada deixa mais lento");
  assert.ok(m1.corrida > 0.75, "redução moderada");
  assert.equal(comparar("andarilho", "tempestade").length > 5, true);
  log(`carga ${carga(inv).total.toFixed(1)} kg → corrida ×${m1.corrida.toFixed(2)}, esquiva ×${m1.esquiva.toFixed(2)}`);

  // fôlego: atacar gasta, zerar impede de esquivar, recupera parado
  const w = novo();
  so(w, "nenhum");
  const p = w.player;
  const s0 = p.stamina;
  run(w, 0.1, (w, i) => ({ ...emptyInput(), light: i === 0 }));
  assert.ok(p.stamina < s0, "golpe gasta fôlego");
  p.stamina = 0;
  p.folegoT = 0;
  const ev = run(w, 0.2, (w, i) => ({ ...emptyInput(), dodge: i === 2, mx: 1 }));
  assert.ok(ev.some((e) => e.type === "semFolego") && p.state !== "dodge", "sem fôlego não esquiva");
  run(w, 3);
  assert.ok(p.stamina > 80, "recupera parado");
  // trocar de arma muda o golpe
  guardar(p.inv, "quebraElmos");
  assert.ok(equiparItem(w, "quebraElmos"));
  assert.equal(p.arma.arma.id, "quebraElmos");
}

console.log("Jornada — técnicas por pergaminho");
{
  const w = novo();
  so(w, "nenhum");
  const p = w.player;
  assert.ok(!golpesDe(p.inv).has("HC"), "Redemoinho ainda não aprendido");
  let ev = run(w, 1.2, () => ({ ...emptyInput(), heavyHeld: true, heavy: false }));
  ev = run(w, 1.2, (w, i) => ({ ...emptyInput(), heavy: i === 0, heavyHeld: i < 50 }));
  assert.ok(!ev.some((e) => e.type === "swing" && e.move === "HC"), "sem o pergaminho, segurar △ não gira");
  guardar(p.inv, "redemoinho");
  ev = run(w, 1.5, (w, i) => ({ ...emptyInput(), heavy: i === 0, heavyHeld: i < 50 }));
  assert.ok(ev.some((e) => e.type === "swing" && e.move === "HC"), "com o pergaminho, Redemoinho");
  log("Redemoinho liberado ao ler o pergaminho");
}

console.log("Jornada — encontros");
{
  // acordar: o grupo inteiro
  const w = novo();
  so(w, "riacho");
  const E = ENCONTROS.find((e) => e.id === "riacho");
  teleportar(w, E.x, E.z - E.r - 6, 0);
  run(w, 0.5);
  assert.ok(w.actors.filter((a) => a.enc === "riacho").every((a) => a.dormente), "longe: dormem");
  teleportar(w, E.x, E.z - E.r * 0.7, 0);
  // correndo na direção deles: alguém vê (ou ouve) e acorda o grupo
  const ev = run(w, 3, (w) => {
    const p = w.player, l = Math.hypot(E.x - p.x, E.z - p.z) || 1;
    return { ...emptyInput(), mx: (E.x - p.x) / l, mz: (E.z - p.z) / l };
  });
  assert.ok(ev.some((e) => e.type === "encontro" && e.id === "riacho"));
  assert.ok(w.actors.filter((a) => a.enc === "riacho").every((a) => !a.dormente), "acordam juntos");
  // fugir para longe: desistem, voltam e recuperam a vida
  const a0 = w.actors.find((a) => a.enc === "riacho");
  a0.hp = 10;
  teleportar(w, E.x + 70, E.z - 40, 0);
  const ev2 = run(w, 25);
  assert.ok(ev2.some((e) => e.type === "desistem"));
  assert.ok(a0.dormente && a0.hp === a0.maxHp, "voltou para casa curado");
  log("acordam em grupo, desistem quando o jogador foge e voltam curados");
}
{
  // assassinato pelas costas de quem dorme
  const w = novo();
  so(w, "lobosCedros");
  const e = w.actors.find((a) => a.enc === "lobosCedros");
  for (const a of w.actors) if (a.enc === "lobosCedros" && a !== e) a.alive = false;
  e.yaw = 0; // olhando para +z
  teleportar(w, e.x, e.z - 1.6, 0);
  w.player.yaw = 0;
  // perto demais acorda — o teste dá o golpe já no primeiro quadro
  const ev = run(w, 0.6, (w, i) => ({ ...emptyInput(), light: i === 0 }));
  assert.ok(ev.some((x) => x.type === "assassinato"), "assassinato furtivo");
  assert.ok(!e.alive);
  log("golpe pelas costas em quem dorme = assassinato");
}

console.log("Jornada — projéteis e mecânicas dos inimigos");
{
  // arqueiro: flecha acerta parado; defendida com a guarda
  const w = novo();
  so(w, "aldeia");
  for (const a of w.actors) if (a.enc === "aldeia" && a.type !== "arqueiro") a.alive = false;
  const ar = w.actors.find((a) => a.type === "arqueiro" && a.alive);
  teleportar(w, ar.x, ar.z - 11, 0);
  let ev = run(w, 8);
  assert.ok(ev.some((e) => e.type === "projetil" && e.tipo === "flecha"), "arqueiro atira");
  assert.ok(ev.some((e) => e.type === "projetilAcerta" && !e.defendido), "flecha acerta quem fica parado");
  const p = w.player;
  p.hp = p.maxHp;
  run(w, 1.5);
  p.hp = p.maxHp;
  w.lock = ar.id;
  ev = run(w, 8, () => ({ ...emptyInput(), block: true }));
  const acertos = ev.filter((e) => e.type === "projetilAcerta");
  assert.ok(acertos.length && acertos.every((e) => e.defendido), "guarda erguida (de frente) defende a flecha");
  log("flechas: acertam parado,", acertos.length, "defendidas com a guarda");
}
{
  // shinobi: kunai e fumaça
  const w = novo(11);
  so(w, "bambu");
  const E = ENCONTROS.find((e) => e.id === "bambu");
  teleportar(w, E.x, E.z - 12, 0);
  const ev = run(w, 30, () => ({ ...emptyInput(), block: true }));
  assert.ok(ev.some((e) => e.type === "projetil" && e.tipo === "kunai"), "kunai");
  assert.ok(ev.some((e) => e.type === "fumaca") && ev.some((e) => e.type === "reaparece"), "some na fumaça e reaparece");
  log("shinobi: kunai", ev.filter((e) => e.type === "projetil").length, "· fumaça", ev.filter((e) => e.type === "fumaca").length);
}
{
  // mestre: lâmina fantasma (vermelha) atravessa a guarda
  const w = novo(5);
  so(w, "gruta");
  const m = w.actors.find((a) => a.type === "mestre");
  teleportar(w, m.x + 7, m.z, -Math.PI / 2);
  const ev = run(w, 20, () => ({ ...emptyInput(), block: true }));
  assert.ok(ev.some((e) => e.type === "projetil" && e.tipo === "onda"), "lâmina fantasma");
  assert.ok(ev.some((e) => e.type === "chefe" && e.mini), "anúncio do mini chefe");
  log("mestre: lâmina fantasma", ev.filter((e) => e.tipo === "onda" && e.type === "projetil").length);
}
{
  // comandante: golpe no chão em área e reforços abaixo da metade
  const w = novo(3);
  so(w, "acampamento");
  for (const a of w.actors) if (a.enc === "acampamento" && a.type !== "comandante") a.alive = false;
  const c = w.actors.find((a) => a.type === "comandante");
  teleportar(w, c.x, c.z - 3.2, 0);
  let ev = run(w, 14);
  assert.ok(ev.some((e) => e.type === "golpeChao"), "golpe no chão");
  c.hp = c.maxHp * 0.4;
  ev = run(w, 3);
  assert.ok(ev.some((e) => e.type === "grito") && ev.filter((e) => e.type === "reforco").length === 2, "chama reforços");
  log("comandante: golpe no chão e 2 reforços");
}

console.log("Jornada — recompensa, santuário, morte");
{
  const w = novo(9);
  so(w, "ronin");
  const p = w.player;
  const r = w.actors.find((a) => a.type === "ronin");
  teleportar(w, r.x, r.z - 4, 0);
  run(w, 0.3);
  r.hp = 1;
  r.posture = 0;
  let ev = [];
  for (let k = 0; k < 40 && r.alive; k++) ev.push(...run(w, 0.5, (w, i) => ({ ...emptyInput(), light: i === 0 })));
  assert.ok(!r.alive, "ronin vencido");
  ev.push(...run(w, 0.5));
  const rec = ev.find((e) => e.type === "recompensa");
  assert.equal(rec?.item, "salgueiro", "recompensa no chão");
  assert.ok(!p.inv.itens.some((i) => i.id === "salgueiro"), "não vai sozinha para o inventário");
  teleportar(w, rec.x, rec.z, 0);
  ev = run(w, 0.3, (w, i) => ({ ...emptyInput(), interact: i === 2 }));
  assert.ok(ev.some((e) => e.type === "pegou" && e.item === "salgueiro"), "pega à mão");
  assert.ok(p.inv.itens.some((i) => i.id === "salgueiro"));
  log("ronin vencido → Katana do Salgueiro no chão → pegou");

  // santuário: acende, cura e vira ponto de retorno
  const s = w.jornada.santuarios.find((k) => k.id === "santuarioPonte");
  run(w, 1); // termina de se abaixar
  teleportar(w, s.x + 1.2, s.z, 0);
  p.hp = 40;
  ev = run(w, 0.3, (w, i) => ({ ...emptyInput(), interact: i === 2 }));
  assert.ok(ev.some((e) => e.type === "descanso" && e.novo));
  assert.equal(p.hp, p.maxHp);
  assert.equal(w.jornada.checkpoint, "santuarioPonte");

}
{
  // morte → volta ao último santuário; o encontro não vencido volta ao lugar, o vencido não
  const w = novo(9);
  const p = w.player;
  for (const a of w.actors) if (a.enc === "ronin") a.alive = false;
  run(w, 0.2);
  const s = w.jornada.santuarios.find((k) => k.id === "santuarioPonte");
  teleportar(w, s.x + 1.2, s.z, 0);
  let ev = run(w, 0.3, (w, i) => ({ ...emptyInput(), interact: i === 2 }));
  assert.equal(w.jornada.checkpoint, "santuarioPonte");
  const E = ENCONTROS.find((e) => e.id === "clareira");
  teleportar(w, E.x, E.z, 0);
  w.actors.find((a) => a.enc === "clareira").hp -= 1; // ferido: acorda o grupo
  run(w, 1);
  const vivoAntes = w.actors.filter((a) => a.enc === "clareira" && a.alive).length;
  p.hp = 1;
  ev = run(w, 12);
  if (!ev.some((e) => e.type === "morte")) console.log(ev.filter((e) => !["foeStep", "glint"].includes(e.type)).map((e) => e.type).join(","), p.hp, p.state, w.actors.filter((a) => a.enc === "clareira").map((a) => a.state + (a.dormente ? "z" : "")).join(" "));
  assert.ok(ev.some((e) => e.type === "morte") && ev.some((e) => e.type === "renascer"), "morre e renasce");
  assert.ok(p.alive && p.hp === p.maxHp);
  assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 4, "no santuário da ponte");
  assert.equal(w.jornada.encontros.find((k) => k.def.id === "ronin").vencido, true, "o vencido continua vencido");
  const repostos = w.actors.filter((a) => a.enc === "clareira" && a.alive && a.dormente).length;
  assert.equal(repostos, E.inimigos.length, "o encontro da clareira volta inteiro, dormindo");
  log("morte → santuário da ponte; clareira reposta (" + vivoAntes + " → " + repostos + ")");
}

console.log("Jornada — travessia completa (robô)");
for (const seed of [2, 5]) {
  const w = novo(seed);
  const b = criarBotJornada(w);
  const fim = () => w.jornada.itens.find((i) => i.id === "rec_dojo")?.pego;
  for (let i = 0; i < 1200 * 60 && !fim(); i++) step(w, DT, b());
  const J = w.jornada;
  assert.equal(J.vencidos.length, ENCONTROS.length, "todos os encontros vencidos (seed " + seed + "): " + J.vencidos.join(","));
  assert.ok(fim(), "pegou a Lâmina do Silêncio");
  assert.equal(J.descobertos.size, 12, "descobriu os 12 locais");
  assert.ok(w.player.inv.tecnicas.size >= 5, "aprendeu as técnicas");
  log(`seed ${seed}: ${w.t.toFixed(0)} s de jogo, mortes ${J.mortes}, abates ${w.stats.kills}, aparos ${w.stats.parries}, itens ${w.player.inv.itens.length}`);
}
console.log("Jornada OK");
