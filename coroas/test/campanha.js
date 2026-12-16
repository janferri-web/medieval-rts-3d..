import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, tick, champion } from "../src/game.js";
import { setPilot } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import {
  blankCareer,
  normalizeCareer,
  loadCareer,
  saveCareer,
  applyMatch,
  matchSummary,
  chooseReward,
  regionOpen,
} from "../src/career.js";
import {
  grantGift,
  trade,
  purse,
  life,
  armor,
  groupPower,
  techniqueGear,
  shopError,
  upgradesFor,
  gearStat,
} from "../src/legacy.js";
import { CAMPANHA, EQUIPAMENTOS, CARREIRA, OCUPACAO } from "../src/config/melhorias.js";
import { occupy } from "../src/occupation.js";

// 1.20 • Campanha: vitória do Capítulo 1 com o herói abre Valdória (uma vez),
// a escolha do presente do rei é única, persiste e nunca duplica nada.
const lines = [];
const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};
const sum = (id, reino, resultado = "vitoria", heroi = true, capitulo = 1) => ({
  id, reino, resultado, heroi, capitulo, pontos: 50, contadores: {}, abates: 0,
});
function begin(i = 0, seed = 2020) {
  const s = create(w, i, 1, seed);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i];
  return { s, f, h: champion(s, f) };
}

// 0. Presentes no catálogo: três, de espaços diferentes, preço 0, modelos e ícones.
import { existsSync } from "node:fs";
{
  const ids = CAMPANHA.recompensas;
  assert.deepEqual(ids, ["guarda_imperial", "amuleto_conquistadores", "coroa_comandante"]);
  assert.equal(new Set(ids.map((id) => EQUIPAMENTOS[id].espaco)).size, 3);
  for (const id of ids) {
    const it = EQUIPAMENTOS[id];
    assert(it.real && it.preco === 0 && it.raridade === "real", id);
    assert(existsSync(new URL("../public/equipamentos/" + it.modelo + ".glb", import.meta.url)), it.modelo);
    assert(existsSync(new URL("../public/equipamentos/icones/" + id + ".webp", import.meta.url)), id);
  }
  lines.push("3 presentes (armadura, amuleto, coroa) com modelo e ícone próprios");
}

// 1. Vitória com cada um dos três reinos; desbloqueio uma vez só.
{
  for (const reino of [0, 1, 2]) {
    const p = blankCareer();
    assert(!regionOpen(p, "valdoria"));
    const r = applyMatch(p, sum("v" + reino, reino));
    assert(r.novo && r.campanha.primeira && r.campanha.novoReino);
    assert(regionOpen(p, "valdoria") && p.campanha.pendente);
    assert.deepEqual(p.campanha.vencidos, [reino]);
  }
  const p = blankCareer();
  applyMatch(p, sum("a", 0));
  const r2 = applyMatch(p, sum("b", 2));
  assert(!r2.campanha.primeira && r2.campanha.novoReino);
  const r3 = applyMatch(p, sum("b", 2));
  assert(!r3.novo, "a mesma partida contou duas vezes");
  const r4 = applyMatch(p, sum("c", 2));
  assert(!r4.campanha.primeira && !r4.campanha.novoReino);
  assert.deepEqual(p.campanha.regioes, ["coroas", "valdoria"]);
  assert.deepEqual(p.campanha.vencidos, [0, 2]);
  lines.push("vitória com Aurora, Areia e Falcão abre Valdória; a mesma partida não conta 2 vezes");
}

// 2. Modo clássico, derrota e empate não abrem; derrota não apaga.
{
  const p = blankCareer();
  applyMatch(p, sum("x1", 0, "vitoria", false));
  applyMatch(p, sum("x2", 0, "derrota"));
  applyMatch(p, sum("x3", 1, "empate"));
  assert(!regionOpen(p, "valdoria") && !p.campanha.pendente);
  applyMatch(p, sum("x4", 1));
  applyMatch(p, sum("x5", 1, "derrota"));
  applyMatch(p, sum("x6", 1, "derrota", true, 2));
  assert(regionOpen(p, "valdoria"));
  assert.equal(p.campanha.historico.length, 6);
  lines.push("clássico/derrota/empate não abrem; derrotas depois (inclusive no Capítulo 2) não apagam");
}

// 3. Escolha única do presente.
{
  const p = blankCareer();
  assert(!chooseReward(p, "coroa_comandante"), "escolheu antes de vencer");
  applyMatch(p, sum("w", 0));
  assert(!chooseReward(p, "espada_real"), "aceitou item da loja");
  assert(!chooseReward(p, "nada"));
  assert(chooseReward(p, "amuleto_conquistadores"));
  assert(!chooseReward(p, "coroa_comandante"), "trocou o presente");
  assert(!chooseReward(p, "amuleto_conquistadores"), "escolheu duas vezes");
  assert.equal(p.campanha.recompensa, "amuleto_conquistadores");
  assert(!p.campanha.pendente);
  applyMatch(p, sum("w2", 1));
  assert(!p.campanha.pendente, "nova vitória abriu outra escolha");
  lines.push("presente escolhido uma vez; item da loja, troca e segunda escolha recusados");
}

// 4. Persistência e salvamentos antigos.
{
  const st = store();
  const p = blankCareer();
  applyMatch(p, sum("s1", 2));
  chooseReward(p, "guarda_imperial");
  saveCareer(st, p);
  const q = loadCareer(st);
  assert.equal(q.campanha.recompensa, "guarda_imperial");
  assert(regionOpen(q, "valdoria") && !q.campanha.pendente);
  // Perfil anterior à 1.20: quem já venceu não precisa vencer de novo.
  const old = normalizeCareer({ versao: 1, pontos: 400, partidas: 5, vitorias: 2 });
  assert(regionOpen(old, "valdoria") && old.campanha.pendente && !old.campanha.recompensa);
  const fresh = normalizeCareer({ versao: 1, pontos: 40, partidas: 3, vitorias: 0 });
  assert(!regionOpen(fresh, "valdoria") && !fresh.campanha.pendente);
  // Dados estranhos: região inventada, presente que não é do rei, reino inválido.
  const bad = normalizeCareer({
    vitorias: 1,
    campanha: { regioes: ["coroas", "atlantida", "valdoria", "valdoria"], vencidos: [0, 7, 0, "x"], recompensa: "sol_imperial", historico: "x" },
  });
  assert.deepEqual(bad.campanha.regioes, ["coroas", "valdoria"]);
  assert.deepEqual(bad.campanha.vencidos, [0]);
  assert.equal(bad.campanha.recompensa, null);
  assert(bad.campanha.pendente);
  assert.deepEqual(bad.campanha.historico, []);
  // Texto corrompido: perfil novo, original guardado à parte.
  st.setItem(CARREIRA.chave, "{oops");
  assert.equal(loadCareer(st).campanha.regioes.length, 1);
  assert.equal(st.getItem(CARREIRA.chave + ".corrompido"), "{oops");
  lines.push("persiste; perfis antigos com vitória já abrem Valdória; dados inválidos limpos");
}

// 5. Presente no início da partida: uma vez, no espaço certo, só para o jogador.
{
  const { s, f, h } = begin(0);
  const base = { life: life(f), armor: armor(f), group: groupPower(f) };
  assert.equal(shopError(f, "coroa_comandante"), "Presente do rei");
  purse(f, 999, s, h);
  assert(!trade(s, h, "coroa_comandante"), "comprou um presente do rei");
  assert(!upgradesFor(f).some((id) => EQUIPAMENTOS[id].real));
  f.coins = 0;
  assert(grantGift(s, f, "coroa_comandante"));
  assert(!grantGift(s, f, "coroa_comandante"), "entregou duas vezes");
  assert.equal(f.owned.filter((id) => id === "coroa_comandante").length, 1);
  assert.equal(f.gear.elmo, "coroa_comandante");
  assert.equal(life(f), base.life + EQUIPAMENTOS.coroa_comandante.vida);
  assert(Math.abs(groupPower(f) - base.group * (1 + EQUIPAMENTOS.coroa_comandante.escolta / 100)) < 1e-9);
  assert(!trade(s, h, "coroa_comandante", true), "vendeu o presente");
  assert.equal(f.coins, 0);
  // Troca por um elmo comprado e volta: o presente fica guardado, sem duplicar.
  purse(f, 40, s, h);
  assert(trade(s, h, "bacinete"));
  assert.equal(f.gear.elmo, "bacinete");
  assert(trade(s, h, "coroa_comandante"));
  assert.equal(f.gear.elmo, "coroa_comandante");
  assert.equal(new Set(f.owned).size, f.owned.length);
  // Rival não recebe; modo clássico não recebe; item da loja não é presente.
  assert(!grantGift(s, s.teams[1], "coroa_comandante"));
  assert(!grantGift(s, f, "sol_imperial"));
  const c = create(w, 0, 1, 7);
  openTown(w, c);
  assert(!grantGift(c, c.teams[0], "guarda_imperial"));
  lines.push("presente entra uma vez, equipado; não se compra, não se vende; rival e clássico não recebem");
}

// 6. Efeito de cada presente.
{
  let { s, f, h } = begin(1);
  const a0 = armor(f),
    l0 = life(f),
    g0 = groupPower(f);
  grantGift(s, f, "guarda_imperial");
  const A = EQUIPAMENTOS.guarda_imperial;
  assert(Math.abs(armor(f) / a0 - (1 - A.defesa / 100)) < 1e-9);
  assert.equal(life(f), l0 + A.vida);
  assert(Math.abs(groupPower(f) / g0 - (1 + A.escolta / 100)) < 1e-9);
  ({ s, f, h } = begin(2));
  const t0 = techniqueGear(f);
  grantGift(s, f, "amuleto_conquistadores");
  const M = EQUIPAMENTOS.amuleto_conquistadores;
  assert(Math.abs(techniqueGear(f) / t0 - (1 + M.tecnica / 100)) < 1e-9);
  const c0 = f.coins || 0;
  purse(f, 50, s, h);
  assert.equal(f.coins - c0, Math.floor(50 * (1 + M.ouro / 100)));
  purse(f, 7, s, h);
  assert.equal(f.coins - c0, Math.floor(50 * (1 + M.ouro / 100)) + Math.floor(7 * (1 + M.ouro / 100)), "ouro arredondado para baixo");
  assert.equal(gearStat(f, "ouro"), M.ouro);
  lines.push(`armadura −${A.defesa}% dano/+${A.vida} PV/+${A.escolta}% escolta; amuleto +${M.tecnica}% técnica e +${M.ouro}% ouro (inteiro)`);
}

// 7. Partida com o presente: salva/carrega e joga 10 min sem duplicar nada.
{
  const { s, f } = begin(0, 2121);
  grantGift(s, f, "guarda_imperial");
  const t = JSON.parse(JSON.stringify(s));
  assert.equal(t.teams[0].gear.armadura, "guarda_imperial");
  s.teams.forEach((x) => (x.auto = true));
  for (let j = 0; j < 4 * 600 && s.winner == null; j++) tick(w, s);
  for (const x of s.teams) {
    if (!x.owned) continue;
    assert.equal(new Set(x.owned).size, x.owned.length);
    if (x.id !== 0) assert(!x.owned.some((id) => EQUIPAMENTOS[id].real), "rival com presente do rei");
  }
  assert.equal(s.teams[0].owned.filter((id) => id === "guarda_imperial").length, 1);
  lines.push("partida de 10 min com o presente: rivais sem presente, nada duplicado; save mantém o item");
}

// 8. Resumo da partida leva capítulo, reino e modo.
{
  const { s, f } = begin(2);
  s.winner = 2;
  const m = matchSummary(s, f);
  assert.equal(m.capitulo, 1);
  assert.equal(m.reino, 2);
  assert.equal(m.heroi, true);
  assert.equal(m.resultado, "vitoria");
  const p = blankCareer();
  applyMatch(p, m);
  assert(regionOpen(p, "valdoria"));
  lines.push("resumo da partida real (Falcão, herói) abre Valdória");
}

// 9. Ocupação da ilha: vitória real (os dois rivais caem) → bases militares no
//    lugar do Salão e do quartel, aldeias nossas, nossos trabalhadores nas minas.
{
  for (const realm of [0, 1, 2]) {
    const { s, f } = begin(realm, 2200 + realm);
    s.teams.forEach((x) => (x.auto = true));
    for (let j = 0; j < 4 * 120; j++) tick(w, s);
    const mine = s.units.filter((u) => u.team === realm);
    const ids = new Set(mine.map((u) => u.id));
    s.teams.forEach((x, i) => i !== realm && (x.dead = true));
    tick(w, s);
    assert.equal(s.winner, realm);
    const o = s.occupation;
    assert(o, "sem ocupação");
    assert.equal(o.bases, 4);
    assert.deepEqual([...o.de].sort(), [0, 1, 2].filter((i) => i !== realm));
    assert(!s.sites.some((b) => b.team !== realm), "sobrou edifício rival");
    const bases = s.sites.filter((b) => b.base);
    assert(bases.every((b) => b.type === "acampamento" && b.ready && b.team === realm && b.parts?.length));
    assert(!s.sites.some((b) => b.type === "salao" && b.team === realm && b.ocupadoDe != null));
    // Nenhuma unidade criada; rivais rendidos saem da ilha.
    assert(s.units.every((u) => u.team === realm || u.team > 2), "rival ficou na ilha");
    assert(s.units.filter((u) => u.team === realm).every((u) => ids.has(u.id)), "unidade criada");
    const crew = s.units.filter((u) => u.team === realm && u.kind === "w" && s.sites[u.job]?.ocupadoDe != null);
    assert.equal(crew.length, o.trabalhadores);
    for (const b of s.sites.filter((b) => (b.type === "ouro" || b.type === "ferro") && b.ocupadoDe != null)) {
      const n = crew.filter((u) => u.job === b.id).length;
      assert(n <= OCUPACAO.porMina);
      if (o.trabalhadores >= 2 * 4) assert(n >= 1, "mina sem trabalhador");
    }
    assert.equal(o.tributo[2], crew.some((u) => s.sites[u.job].type === "ouro") ? OCUPACAO.tributo.ouro[2] * new Set(crew.filter((u) => s.sites[u.job].type === "ouro").map((u) => u.job)).size : 0);
    // Uma vez só.
    const again = occupy(w, s);
    assert.equal(again, o);
    assert.equal(s.sites.filter((b) => b.base).length, 4);
    // Resumo e carreira guardam o território (tributo para o Capítulo 2).
    const sum = matchSummary(s, s.teams[realm]);
    const p = blankCareer();
    applyMatch(p, sum);
    assert.deepEqual(p.campanha.territorio.tributo, o.tributo);
    assert.equal(p.campanha.territorio.bases, 4);
    const st = store();
    saveCareer(st, p);
    assert.deepEqual(loadCareer(st).campanha.territorio, p.campanha.territorio);
    // Salvar/carregar a partida ocupada mantém tudo.
    const back = JSON.parse(JSON.stringify(s));
    assert.equal(back.sites.filter((b) => b.base).length, 4);
    assert.equal(back.occupation.trabalhadores, o.trabalhadores);
  }
  // Derrota: nada é ocupado.
  const { s } = begin(0, 2300);
  s.teams[0].dead = true;
  s.teams[2].dead = true;
  tick(w, s);
  assert.equal(s.winner, 1);
  assert.equal(s.occupation, undefined);
  assert.equal(occupy(w, s), null);
  lines.push("vitória real com os 3 reinos: 4 bases militares, aldeias e minas nossas, trabalhadores nas minas, nenhum soldado criado, rivais rendidos, tributo guardado");
}

console.log("Campanha OK •\n  • " + lines.join("\n  • "));
