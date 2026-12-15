// Melhoria 4 — especializações do nível 7: escolha exclusiva entre três por
// herói, cada uma com vantagem, perda e contra-jogo medidos em cena dirigida.
import assert from "node:assert/strict";
import { w } from "./map.js";
import { setPilot, attackNearest } from "../src/pilot.js";
import {
  create,
  champion,
  cast,
  workers,
  tick,
  migrate,
  stats,
} from "../src/game.js";
import { openTown } from "../src/settlement.js";
import { gainXP, cooldown, skillPlan, incoming, bonus } from "../src/heroes.js";
import { techniquePower } from "../src/seals.js";
import { milestones, selectTalent, level, talents } from "../src/legacy.js";
import {
  spec,
  specs,
  specializationName,
  bowReach,
} from "../src/specialization.js";
import { ESPECIALIZACAO as E } from "../src/config/melhorias.js";
import { dist } from "../src/world.js";

const wait = (s, t) => {
  for (let i = 0; i < t * 4; i++) tick(w, s);
};
const near = (x, y, e = 0.0001) =>
  assert(Math.abs(x - y) < e, x + " vs " + y);
const report = [];

// Herói i no nível 7 com a especialização n (null = sem escolha).
function scene(i, n, seed = 400) {
  const s = create(w, i, 1, seed + i);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[i],
    h = champion(s, f),
    enemy = s.teams[(i + 1) % 3];
  Object.assign(h, { x: 0, z: 43 });
  gainXP(s, h, milestones[6], () => {});
  assert.equal(level(f), 7);
  if (n != null) assert(selectTalent(f, h, 1, n));
  h.hp = 2000;
  const pool = workers(s, enemy);
  const foe = (x, z, extra = {}) =>
    Object.assign(pool.shift(), {
      kind: "sw",
      x,
      z,
      hp: 1000,
      stun: 0,
      job: null,
      dest: null,
      ...extra,
    });
  const allies = workers(s, f);
  const ally = (x, z, extra = {}) =>
    Object.assign(allies.shift(), {
      kind: "sw",
      x,
      z,
      hp: 500,
      job: null,
      dest: null,
      ...extra,
    });
  return { s, f, h, enemy, foe, ally };
}

// 1. Escolha: exclusiva, só no nível 7, três opções, persiste em morte e save.
{
  const { s, f, h } = scene(0, null);
  assert.equal(talents(f)[1].length, 3);
  assert.equal(specs.flat().length, 9);
  assert(!selectTalent(f, h, 1, 3));
  assert(selectTalent(f, h, 1, 2));
  assert(!selectTalent(f, h, 1, 0), "a escolha é exclusiva");
  assert.equal(spec(f), 2);
  assert.equal(specializationName(f), "Guardião das Águas");
  // Morte e renascimento mantêm a escolha.
  h.hp = 0;
  wait(s, 50);
  assert(champion(s, f) && champion(s, f) !== h);
  assert.equal(spec(f), 2);
  // Save e load.
  const copy = JSON.parse(JSON.stringify(s));
  migrate(w, copy);
  assert.equal(spec(copy.teams[0]), 2);
  // Save antigo: o talento de duas opções vira escolha livre.
  const old = JSON.parse(JSON.stringify(s));
  old.teams[0].perks[1] = 1;
  delete old.teams[0].specVersion;
  migrate(w, old);
  assert.equal(old.teams[0].perks[1], undefined);
  assert.equal(spec(old.teams[0]), -1);
  // Abaixo do nível 7 não há escolha.
  const low = scene(1, null);
  low.f.heroXP = low.h.xp = milestones[5];
  assert(!selectTalent(low.f, low.h, 1, 0));
  report.push("escolha exclusiva, persistente em morte/save, save antigo liberado");
}

// 2. Aurel · Assassino das Marés: recarga −30%, +40% no alvo isolado, sem
// respingo nem empurrão. Contra: andar em grupo.
{
  const base = scene(0, null),
    a = scene(0, 0);
  assert.equal(cooldown(base.f, 2), 9);
  assert.equal(cooldown(a.f, 2), Math.ceil(9 * E.assassinoRecarga * 4) / 4);
  const hit = (sc, grouped) => {
    const t = sc.foe(0, 55, { stun: 999 });
    const side = sc.foe(grouped ? 2 : 30, grouped ? 55 : 80, { stun: 999 });
    assert(cast(sc.s, sc.h, 2, t, w));
    wait(sc.s, 1.5);
    return { main: 1000 - t.hp, side: 1000 - side.hp, pushed: t.z > 55.5, z: t.z, x: t.x };
  };
  const b1 = hit(scene(0, null), false),
    a1 = hit(scene(0, 0), false),
    b2 = hit(scene(0, null), true),
    a2 = hit(scene(0, 0), true);
  near(a1.main / b1.main, E.assassinoIsolado, 0.01);
  near(a2.main, b2.main, 0.01); // em grupo, sem bônus
  assert(b2.side > 0 && a2.side === 0, "sem respingo");
  assert(b1.pushed && !a1.pushed, "sem empurrão " + JSON.stringify([b1, a1]));
  report.push(
    `Assassino: recarga ${cooldown(a.f, 2)} s (base 9), isolado ${a1.main.toFixed(1)} vs ${b1.main.toFixed(1)}, em grupo ${a2.main.toFixed(1)} vs ${b2.main.toFixed(1)}, respingo ${a2.side} vs ${b2.side.toFixed(1)}`,
  );
}

// 3. Aurel · Mestre dos Clones: Duplo +3 s, +25%, cura 20; Dragão mais lento.
{
  const run = (n) => {
    const sc = scene(0, n);
    sc.foe(0, 52, { stun: 999 });
    sc.h.hp = 300;
    assert(cast(sc.s, sc.h, 3, { x: 0, z: 50 }, w));
    wait(sc.s, 1);
    return { sc, life: sc.s.tide.until - sc.s.tide.born, dmg: sc.s.tide.damage, hp: sc.h.hp };
  };
  const b = run(null),
    c = run(1);
  near(c.life - b.life, E.clonesDuracao);
  near(c.dmg / b.dmg, E.clonesDano);
  assert(c.hp >= b.hp + E.clonesCura - 0.01);
  assert(cooldown(c.sc.f, 2) > cooldown(b.sc.f, 2));
  report.push(
    `Clones: Duplo ${c.life} s (base ${b.life}), dano ${c.dmg.toFixed(1)} vs ${b.dmg.toFixed(1)}, Dragão ${cooldown(c.sc.f, 2)} s`,
  );
}

// 4. Aurel · Guardião das Águas: aliados a 10 m recebem −12%; básico −15%.
{
  const b = scene(0, null),
    g = scene(0, 2);
  const take = (sc, x) => incoming(sc.s, sc.ally(x, 43), 100);
  const near0 = take(b, 4),
    near1 = take(g, 4),
    far1 = take(g, 40);
  near(near1 / near0, E.guardiaoDefesa);
  near(far1, take(b, 40));
  const t = b.foe(0, 46);
  const t2 = g.foe(0, 46);
  near(bonus(g.s, g.h, t2, true) / bonus(b.s, b.h, t, true), E.guardiaoBasico);
  report.push(`Guardião: aliado perto ${near1.toFixed(1)} vs ${near0.toFixed(1)}; longe sem efeito`);
}

// 5. Nadir · Imperador do Deserto: Sepulcro maior e mais longo; Mão +3 s.
{
  const b = scene(1, null),
    e = scene(1, 0);
  const pb = skillPlan(w, b.s, b.h, 3, { x: 0, z: 55 }),
    pe = skillPlan(w, e.s, e.h, 3, { x: 0, z: 55 });
  near(pe.r - pb.r, E.imperadorRaio);
  near(pe.duration - pb.duration, E.imperadorPrisao);
  near(cooldown(e.f, 2) - cooldown(b.f, 2), E.imperadorRecargaMao);
  // Quem está a 7 m do centro escapa do base e é preso pelo Imperador.
  const caught = (sc) => {
    const t = sc.foe(7, 55);
    assert(cast(sc.s, sc.h, 3, { x: 0, z: 55 }, w));
    wait(sc.s, 1.25);
    return t.stun > sc.s.time;
  };
  assert(!caught(scene(1, null)) && caught(scene(1, 0)));
  report.push(`Imperador: raio ${pe.r} m (base ${pb.r}), prisão ${pe.duration} s, Mão ${cooldown(e.f, 2)} s`);
}

// 6. Nadir · Muralha de Areia: ao agarrar, barreira em Nadir e na escolta a 8 m.
{
  const m = scene(1, 1);
  const g1 = m.ally(2, 42, { escort: true }),
    g2 = m.ally(30, 42, { escort: true });
  const t = m.foe(0, 55);
  assert(cast(m.s, m.h, 2, t, w));
  wait(m.s, 1);
  assert(m.h.sandHP === E.muralhaHeroi && m.h.sandWard > m.s.time);
  assert(g1.sandHP === E.muralhaEscolta && g1.sandWard > m.s.time);
  assert(!(g2.sandHP > 0), "fora do raio não recebe");
  // O efeito de areia acompanha cada protegido.
  const veils = m.s.magic.filter((x) => x.key === "manto").map((x) => x.id);
  assert.deepEqual(veils.sort(), [m.h.id, g1.id].sort());
  const before = g1.hp;
  const left = incoming(m.s, g1, 20);
  assert.equal(left, 0);
  assert.equal(g1.sandHP, E.muralhaEscolta - 20);
  assert.equal(g1.hp, before);
  // Contra-jogo: quem rola na Mão não dá barreira.
  const miss = scene(1, 1);
  const t2 = miss.foe(0, 55);
  assert(cast(miss.s, miss.h, 2, t2, w));
  t2.roll = { until: miss.s.time + 2 };
  wait(miss.s, 1);
  assert(!(miss.h.sandHP > 0));
  const b = scene(1, null),
    tb = b.foe(0, 46),
    tm = miss.foe(0, 46);
  near(bonus(miss.s, miss.h, tm, true) / bonus(b.s, b.h, tb, true), E.muralhaBasico);
  report.push(`Muralha: Nadir ${E.muralhaHeroi} PV, escolta ${E.muralhaEscolta} PV a 8 m; esquiva anula`);
}

// 7. Nadir · Carrasco das Dunas: +30% contra imobilizados, Mão prende mais,
// Sepulcro sem esmagamento.
{
  const b = scene(1, null),
    c = scene(1, 2);
  const free = c.foe(0, 46),
    held = c.foe(1, 46, { stun: 999 });
  near(bonus(c.s, c.h, held, true) / bonus(c.s, c.h, free, true), E.carrascoDano);
  const freeB = b.foe(0, 46),
    heldB = b.foe(1, 46, { stun: 999 });
  near(bonus(b.s, b.h, heldB, true), bonus(b.s, b.h, freeB, true));
  const pm = skillPlan(w, c.s, c.h, 2, { x: 0, z: 46 });
  near(pm.duration - skillPlan(w, b.s, b.h, 2, { x: 0, z: 46 }).duration, E.carrascoPrende);
  const crush = (n) => {
    const sc = scene(1, n);
    const t = sc.foe(0, 60, { stun: 999 });
    assert(cast(sc.s, sc.h, 3, { x: 0, z: 60 }, w));
    wait(sc.s, 1.25);
    const mid = t.hp;
    wait(sc.s, 2);
    return mid - t.hp;
  };
  const crushBase = crush(null),
    crushC = crush(2);
  assert(crushBase > 0 && crushC === 0, "Carrasco perde o esmagamento");
  report.push(`Carrasco: ×${E.carrascoDano} em imobilizado, Mão +${E.carrascoPrende} s, esmagamento ${crushC} vs ${crushBase.toFixed(1)}`);
}

// 8. Elara · Senhora da Tempestade: raios secundários com limite; Investida sem choque.
{
  const run = (n) => {
    const sc = scene(2, n);
    sc.foe(0, 55);
    const out = [6.5, 12, 17.5, 23, 28.5].map((x) => sc.foe(x, 55, { stun: 999 }));
    assert(cast(sc.s, sc.h, 3, { x: 0, z: 55 }, w));
    wait(sc.s, 1.25);
    return out.filter((u) => u.hp < 1000).length;
  };
  const b = run(null),
    t = run(0);
  assert.equal(b, 0);
  assert.equal(t, E.tempestadeAlvos, "secundários com limite");
  const stun = (n) => {
    const sc = scene(2, n);
    const e = sc.foe(0, 50);
    assert(cast(sc.s, sc.h, 2, { x: 0, z: 50 }, w));
    wait(sc.s, 0.75);
    return e.stun > sc.s.time - 0.25;
  };
  assert(stun(null) && !stun(0), "Investida perde o choque");
  report.push(`Tempestade: ${t} raios secundários (limite ${E.tempestadeAlvos}); Investida sem choque`);
}

// 9. Elara · Caçadora Venenosa: flechas envenenam, o veneno salta até 2 vezes
// sem ciclos; dobro em criaturas; arco 12 m.
{
  const v = scene(2, 1);
  assert.equal(bowReach(v.f), E.venenoAlcance);
  assert.equal(bowReach(scene(2, 2).f), E.arcoAlcance);
  const t = v.foe(0, 52, { stun: 999, hp: 40 });
  const a = v.foe(3, 52, { stun: 999 }),
    b = v.foe(6, 52, { stun: 999 }),
    c = v.foe(9, 52, { stun: 999 });
  for (let k = 0; k < 16 && !v.s.poison?.length; k++) {
    attackNearest(w, v.s);
    tick(w, v.s);
  }
  assert(v.s.poison?.some((q) => q.id === t.id), "a flecha envenena");
  v.h.focus = v.h.mark = null;
  Object.assign(v.h, { x: 0, z: 20 }); // Elara se afasta: só o veneno age
  const dose = (u) => v.s.poison?.find((q) => q.id === u.id);
  const fall = (u) => {
    u.hp = 1; // a próxima toxina derruba
    for (let k = 0; k < 8 && u.hp > 0; k++) tick(w, v.s);
    assert(u.hp <= 0);
  };
  fall(t);
  assert.equal(dose(a)?.hops, 1, "1º salto para o vizinho");
  fall(a);
  assert.equal(dose(b)?.hops, 2, "2º salto");
  assert.deepEqual(dose(b).seen, [t.id, a.id, b.id], "sem ciclos");
  fall(b);
  assert(!dose(c) && c.hp === 1000, "limite de 2 saltos");
  const creature = scene(2, 1);
  const ev = creature.s.events.find((e) => e.guard?.hp > 0);
  if (ev) {
    const { poison } = await import("../src/specialization.js");
    poison(creature.s, ev.guard, creature.h);
    const q = creature.s.poison.at(-1);
    near(q.d, E.venenoDano * E.venenoCriaturas);
  }
  report.push(`Venenosa: veneno ${E.venenoDano}/s × ${E.venenoTiques}, salta até ${E.venenoSaltos}, arco ${E.venenoAlcance} m`);
}

// 10. Elara · Espadachim Elétrica: 4 golpes carregam, o 5º descarrega em área;
// flechas −20%.
{
  const sc = scene(2, 2);
  sc.h.blade = sc.f.blade = true;
  const t = sc.foe(0, 45, { stun: 999, hp: 5000 });
  const side = sc.foe(2, 46, { stun: 999, hp: 5000 });
  let fired = false;
  for (let k = 0; k < 80 && !fired; k++) {
    attackNearest(w, sc.s);
    tick(w, sc.s);
    fired = sc.h.discharge != null;
  }
  assert(fired, "a espada descarrega");
  assert(side.hp < 5000, "a descarga atinge em área");
  const bow = scene(2, 2),
    base = scene(2, null);
  const tb = base.foe(0, 50),
    tw = bow.foe(0, 50);
  near(bonus(bow.s, bow.h, tw, true) / bonus(base.s, base.h, tb, true), E.eletricaArco);
  bow.h.blade = true;
  near(bonus(bow.s, bow.h, tw, true), bonus(base.s, base.h, tb, true));
  report.push(`Elétrica: descarga ${E.eletricaDano} em ${E.eletricaRaio} m a cada ${E.eletricaCargas} cargas, arco ×${E.eletricaArco}`);
}

// 11. Os nove estilos não são equivalentes: cada um muda um número diferente.
{
  const sig = (i, n) => {
    const sc = scene(i, n);
    const t = sc.foe(0, 50, { stun: 999 });
    return [
      cooldown(sc.f, 2),
      cooldown(sc.f, 3),
      skillPlan(w, sc.s, sc.h, 3, { x: 0, z: 50 })?.r,
      bonus(sc.s, sc.h, t, true).toFixed(3),
      bowReach(sc.f),
    ].join("|");
  };
  for (let i = 0; i < 3; i++) {
    const set = new Set([0, 1, 2].map((n) => sig(i, n)));
    // Aurel Clones e Assassino mudam recarga; Guardião muda o básico.
    assert(set.size >= 2, "herói " + i + " com estilos iguais");
  }
  // A IA rival escolhe as três especializações conforme a semente.
  const picks = [{}, {}, {}];
  for (let seed = 1; seed <= 24; seed++) {
    const s = create(w, 0, 1, 900 + seed);
    openTown(w, s);
    setPilot(s, true);
    for (const f of s.teams.slice(1)) {
      const h = champion(s, f);
      gainXP(s, h, milestones[6], () => {});
    }
    wait(s, 3);
    for (const f of s.teams.slice(1)) {
      const n = f.perks?.[1];
      picks[f.id][n] = (picks[f.id][n] || 0) + 1;
    }
  }
  for (const i of [1, 2])
    assert.equal(Object.keys(picks[i]).filter((k) => k !== "undefined").length, 3, JSON.stringify(picks[i]));
  report.push("IA rival (24 sementes): Nadir " + JSON.stringify(picks[1]) + " · Elara " + JSON.stringify(picks[2]));
}
console.log("Especializações OK\n" + report.map((x) => "  • " + x).join("\n"));
