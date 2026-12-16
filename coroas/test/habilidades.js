// 1.18 • Alcance e área das técnicas: atributos por grau (1–5), lançamento livre
// no chão (o centro nunca pula para o inimigo mais próximo), lançamento rápido
// no alvo, e os dois inimigos dentro da área são atingidos.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { setPilot } from "../src/pilot.js";
import { create, champion, cast, workers, tick } from "../src/game.js";
import { openTown } from "../src/settlement.js";
import { skillPlan } from "../src/heroes.js";
import { technique, techniquePower, techniques } from "../src/seals.js";
import { GRAUS } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";

const wait = (s, t) => {
  for (let i = 0; i < t * 4; i++) tick(w, s);
};
const lines = [];

function scene(i, seed = 900) {
  const s = create(w, i, 1, seed + i);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[i],
    h = champion(s, f),
    enemy = s.teams[(i + 1) % 3];
  Object.assign(h, { x: 0, z: 43, hp: 3000, mark: null });
  const pool = workers(s, enemy);
  const foe = (x, z) =>
    Object.assign(pool.shift(), { kind: "sw", x, z, hp: 1000, stun: 60, job: null, dest: null, mode: "idle" });
  return { s, f, h, foe };
}

// 1. Graus: alcance, raio e dano crescem do grau 1 ao 5; grau 1 = valores de antes.
for (const [id, list] of techniques.entries())
  for (const [j, base] of list.entries()) {
    const i = j + 2,
      key = base[3],
      f = { id, heroMode: true, sealed: false, runes: [0, 0, 0, 0], heroXP: 0, perks: [] };
    const g = GRAUS[key];
    assert(g, "grau de " + key);
    for (const field of ["alcance", "raio", "dano"]) {
      assert.equal(g[field].length, 5, key + " " + field);
      for (let k = 1; k < 5; k++) assert(g[field][k] >= g[field][k - 1], key + " " + field + " sobe");
    }
    assert.equal(g.alcance[0], base[5], key + ": alcance do grau 1 = antes");
    assert.equal(g.dano[0], base[8], key + ": dano do grau 1 = antes");
    const one = technique(f, i),
      p1 = techniquePower(f, i);
    f.runes[i] = 4;
    const five = technique(f, i),
      p5 = techniquePower(f, i);
    if (base[5]) {
      assert(five[5] > one[5] && five[6] > one[6], key + ": alcance e raio crescem");
      assert(five[1].startsWith("Grau 5"), five[1]);
    }
    assert(p5 > p1, key + ": dano cresce");
    lines.push(`${base[0]}: alcance ${one[5] ?? 0}→${five[5] ?? 0} m · raio ${one[6] ?? 0}→${five[6] ?? 0} m · dano ${Math.round(p1)}→${Math.round(p5)}`);
  }

// 2. Dragão d'água no chão entre dois inimigos: o centro fica no ponto escolhido
//    (não pula para nenhum deles) e os dois são atingidos.
{
  const { s, h, foe } = scene(0);
  const a = foe(-1.6, 55),
    b = foe(1.6, 55),
    far = foe(9, 55);
  const X = { x: 0, z: 55 };
  const plan = skillPlan(w, s, h, 2, X);
  assert(!plan.error, plan.error);
  assert.equal(plan.lock, null, "no chão não trava");
  assert(dist(plan.end, X) < 0.01, "o centro é o ponto tocado");
  const hp = [a.hp, b.hp, far.hp];
  assert(cast(s, h, 2, X, w));
  wait(s, 3);
  assert(a.hp < hp[0] && b.hp < hp[1], "os dois na área: " + [a.hp, b.hp]);
  assert.equal(far.hp, hp[2], "fora da área: intacto");
  lines.push(`Dragão no chão entre dois: ambos −${Math.round(hp[0] - a.hp)} e −${Math.round(hp[1] - b.hp)}, o de fora intacto`);
}

// 3. Lançamento rápido: tocar sobre o inimigo trava e o dragão o persegue.
{
  const { s, h, foe } = scene(0, 950);
  const t = foe(3, 56);
  const plan = skillPlan(w, s, h, 2, { x: t.x, z: t.z });
  assert.equal(plan.lock, t.id, "toque sobre o inimigo trava nele");
  const before = t.hp;
  assert(cast(s, h, 2, { x: t.x, z: t.z }, w));
  t.x += 2.5; // ele se move; o dragão persegue
  wait(s, 3);
  assert(t.hp < before, "alvo perseguido foi atingido");
  lines.push("Dragão no alvo: persegue mesmo se ele se mover");
}

// 4. Mão do deserto no chão: fere todos na área e agarra o mais perto do centro.
{
  const { s, h, foe } = scene(1, 960);
  const near = foe(0.9, 53),
    side = foe(-1.7, 53.5),
    out = foe(6, 53);
  const X = { x: 0, z: 53 };
  const plan = skillPlan(w, s, h, 2, X);
  assert(!plan.error && plan.lock == null, "Mão no chão");
  const hp = [near.hp, side.hp, out.hp];
  assert(cast(s, h, 2, X, w));
  wait(s, 2);
  assert(near.hp < hp[0] && side.hp < hp[1], "área atingida");
  assert.equal(out.hp, hp[2]);
  assert(near.z < 50 && Math.abs(side.z - 53.5) < 0.01, "o mais perto do centro é puxado (e só ele): " + [near.z, side.z]);
  lines.push("Mão no chão: dois feridos, o do centro agarrado, o de fora intacto");
}

// 5. Fora de alcance no chão: recusa sem mover o ponto.
{
  const { s, h } = scene(2, 970);
  const reach = technique(s.teams[2], 3)[5];
  const plan = skillPlan(w, s, h, 3, { x: 0, z: 43 + reach + 3 });
  assert.equal(plan.error, "Fora de alcance");
  const ok = skillPlan(w, s, h, 3, { x: 0, z: 43 + reach - 0.5 });
  assert(!ok.error);
  lines.push(`Raio: até ${reach} m aceito, além disso recusado`);
}

console.log("Habilidades OK •\n  • " + lines.join("\n  • "));
