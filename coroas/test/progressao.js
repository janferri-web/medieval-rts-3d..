import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, champion, tick, owned } from "../src/game.js";
import { setPilot, upgrade, skillPoints, techniquePrice } from "../src/pilot.js";
import { openTown } from "../src/settlement.js";
import { battleXP, gainXP } from "../src/heroes.js";
import { life, strength, milestones, trade } from "../src/legacy.js";
import { EQUIPAMENTOS } from "../src/config/melhorias.js";
import { PROGRESSAO, gloryLevel } from "../src/config/melhorias.js";

// Progressão do herói: XP dá nível e pontos; ouro pessoal paga equipamento
// e cada grau de técnica; abates de guerreiros rivais somam Glória.
const lines = [];
const log = [];
const note = (s, id, msg) => log.push(msg);
function begin(i = 0) {
  const s = create(w, i, 1, 1500 + i);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((t) => (t.auto = false));
  const f = s.teams[i],
    h = champion(s, f);
  return { s, f, h };
}
const G = PROGRESSAO.gloria;

// 1. Recompensas por abate vêm da configuração; ajuda paga menos e não dá Glória.
{
  const { s, f, h } = begin();
  const foe = owned(s, s.teams[1]).find((u) => u.kind === "w");
  Object.assign(foe, { kind: "sw", x: h.x + 3, z: h.z });
  let coins = f.coins || 0,
    xp = f.heroXP || 0;
  battleXP(s, 0, foe, note, h.id);
  assert.equal(f.coins - coins, PROGRESSAO.soldado.ouro);
  assert.equal(f.heroXP - xp, PROGRESSAO.soldado.xp);
  assert.equal(f.glory, 1);
  coins = f.coins;
  battleXP(s, 0, foe, note, -99);
  assert.equal(f.coins - coins, PROGRESSAO.soldado.apoio);
  assert.equal(f.glory, 1);
  const rival = champion(s, s.teams[1]);
  Object.assign(rival, { x: h.x + 4, z: h.z });
  coins = f.coins;
  battleXP(s, 0, rival, note, h.id);
  assert.equal(f.coins - coins, PROGRESSAO.heroi.ouro);
  lines.push(
    `abate de soldado: +${PROGRESSAO.soldado.ouro} ouro / +${PROGRESSAO.soldado.xp} XP (ajuda +${PROGRESSAO.soldado.apoio}); herói rival +${PROGRESSAO.heroi.ouro} ouro / +${PROGRESSAO.heroi.xp} XP`,
  );
}

// 2. Glória: a cada 6 guerreiros rivais derrubados pelo herói, +3% de dano e +10 PV.
{
  const { s, f, h } = begin(1);
  const foe = owned(s, s.teams[2]).find((u) => u.kind === "w");
  Object.assign(foe, { kind: "sp", x: h.x + 2, z: h.z });
  const steps = [];
  for (let n = 1; n <= G.passo * (G.max + 2); n++) {
    battleXP(s, 1, foe, note, h.id);
    steps.push(gloryLevel(f));
  }
  assert.equal(steps[G.passo - 2], 0);
  assert.equal(steps[G.passo - 1], 1);
  assert.equal(gloryLevel(f), G.max);
  assert.equal(log.filter((m) => m.startsWith("Glória ")).length, G.max);
  lines.push(`Glória: nível 1 no ${G.passo}º abate, teto ${G.max} (+${Math.round(G.max * G.dano * 100)}% dano, +${G.max * G.vida} PV); ${G.max} avisos, um por nível`);
}

// 3. Glória isolada do nível: mesmo XP, com e sem Glória.
{
  const a = begin(2),
    b = begin(2);
  b.f.glory = G.passo * 3;
  assert.equal(life(b.f) - life(a.f), 3 * G.vida);
  assert(Math.abs(strength(b.f, true) / strength(a.f, true) - (1 + 3 * G.dano)) < 1e-9);
  lines.push(`Glória 3 com o mesmo XP: +${3 * G.vida} PV e ×${(1 + 3 * G.dano).toFixed(2)} de dano`);
}

// 4. Técnica: nível dá o ponto, ouro paga o grau. Sem ouro não evolui; nada some.
{
  const { s, f, h } = begin();
  gainXP(s, h, milestones[milestones.length - 1], note);
  f.coins = 0;
  const points = skillPoints(f);
  assert(points >= 8);
  assert(!upgrade(f, 2));
  assert.equal(skillPoints(f), points);
  let paid = 0;
  for (const price of PROGRESSAO.tecnicaOuro) {
    assert.equal(techniquePrice(f, 2), price);
    f.coins = price - 1;
    assert(!upgrade(f, 2));
    f.coins = price;
    assert(upgrade(f, 2));
    paid += price;
    assert.equal(f.coins, 0);
  }
  assert.equal(f.runes[2], 4);
  assert.equal(skillPoints(f), points - 4);
  // Equipamento continua na loja com o mesmo ouro pessoal.
  f.coins = EQUIPAMENTOS.botas_marcha.preco;
  assert(trade(s, h, "botas_marcha"));
  assert.equal(f.coins, 0);
  lines.push(`técnica do grau 2 ao 5: ${PROGRESSAO.tecnicaOuro.join("/")} ouro + 1 ponto cada (total ${paid}); loja usa o mesmo ouro`);
}

// 5. Partida com heróis rivais (IA): eles também pagam ouro pelos graus.
{
  const s = create(w, 0, 1, 1601);
  openTown(w, s);
  setPilot(s, true);
  for (let i = 0; i < 4 * 900; i++) tick(w, s);
  for (const f of s.teams.slice(1)) {
    const ranks = (f.runes || [0, 0, 0, 0]).slice(2).reduce((a, b) => a + b, 0);
    const spent = PROGRESSAO.tecnicaOuro.slice(0, f.runes?.[2] || 0).reduce((a, b) => a + b, 0) +
      PROGRESSAO.tecnicaOuro.slice(0, f.runes?.[3] || 0).reduce((a, b) => a + b, 0);
    assert((f.earned || 0) >= spent, "rival gastou mais do que ganhou");
    lines.push(`IA ${["Aurora", "Areia", "Falcão"][f.id]} (900 s): graus ${ranks}, ouro ganho ${Math.round(f.earned || 0)}, gasto em graus ${spent}, Glória ${gloryLevel(f)}`);
  }
}
console.log("Progressão OK\n  • " + lines.join("\n  • "));
