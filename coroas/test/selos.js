import assert from "node:assert/strict";
import { w } from "./map.js";
import {
  setPilot,
  defend,
  attackNearest,
  upgrade,
  skillPoints,
} from "../src/pilot.js";
import {
  site,
  create,
  champion,
  cast,
  workers,
  stats,
  tick,
  migrate,
  siege,
  command,
} from "../src/game.js";
import { openTown } from "../src/settlement.js";
import { gainXP, cooldown, skillPlan } from "../src/heroes.js";
import { braced, techniquePower, lower } from "../src/seals.js";
import { dist } from "../src/world.js";
const wait = (s, t) => {
  for (let i = 0; i < t * 4; i++) tick(w, s);
};
const near = (x, y) => assert(Math.abs(x - y) < 0.0001, x + " vs " + y);
function setup(i) {
  let s = create(w, i, 1, 234 + i);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const f = s.teams[i],
    h = champion(s, f),
    enemy = s.teams[(i + 1) % 3];
  const t = workers(s, enemy)[0];
  Object.assign(h, { x: 0, z: 43 });
  Object.assign(t, { x: 0, z: 48, kind: "sw", stun: 999, hp: 1000 });
  // Graus de técnica custam ouro (PROGRESSAO); aqui o teste é sobre os selos.
  f.coins = 9999;
  return { s, f, h, enemy, t };
}
for (let i = 0; i < 3; i++) {
  {
    const { s, h, t } = setup(i);
    const strike = () =>
      s.strikes.push({
        target: h.id,
        from: t.id,
        d: 100,
        travel: 0.25,
        at: s.time + 0.25,
        team: t.team,
      });
    assert(defend(s, true));
    strike();
    wait(s, 0.25);
    near(h.hp, 320 - 15 * (i === 0 ? 0.92 : 1));
    assert(h.counterUntil > s.time);
    const hp = h.hp;
    strike();
    wait(s, 0.5);
    near(hp - h.hp, 45 * (i === 0 ? 0.92 : 1));
    assert(!cast(s, h, 2, t, w));
    assert(braced(h, s.time));
    assert(!h.swing);
    delete h.bracing;
    assert(!braced(h, s.time));
    assert.equal(attackNearest(w, s), "");
    wait(s, 0.75);
    assert(h.swing >= 1); // 2.1: a cadeia rápida pode já ter emendado o 2º corte
    assert(!h.counterUntil);
    const blow = s.strikes.find((x) => x.from === h.id);
    assert(blow?.finisher || t.finisher);
    assert(defend(s, true));
    assert(!(h.parryUntil > s.time));
    lower(h);
  }
  {
    const { s, f, h, t } = setup(i);
    const base = techniquePower(f, 2),
      cd = cooldown(f, 2);
    assert(!cast(s, h, 0) && !cast(s, h, 1));
    assert(!cast(s, h, 3, t, w));
    gainXP(s, h, 10, () => {});
    assert(!upgrade(f, 3));
    assert(upgrade(f, 2));
    near(skillPlan(w, s, h, 2, t).damage, (base * [50, 34, 47][i]) / [44, 30, 42][i]); // grau 2 da tabela
    assert(cooldown(f, 2) < cd);
    gainXP(s, h, 175, () => {});
    assert(upgrade(f, 3));
    near(techniquePower(f, 3), [17, 96, 105][i] * 1.3); // grau 2 da tabela
    f.runes = [1, 2, 1, 1];
    delete f.sealVersion;
    const before = skillPoints(f);
    migrate(w, s);
    assert.equal(skillPoints(f), before + 3);
    assert.deepEqual(f.runes, [0, 0, 1, 1]);
  }
  {
    const { s, f, h, t } = setup(i);
    assert(cast(s, h, 2, t, w));
    wait(s, 0.75);
    assert(t.hp < 1000);
    if (i === 0) {
      // Dragão d'água: alcança o alvo escolhido e o empurra 1,8 m.
      assert.equal(h.cool[2], 9);
      near(h.z, 43);
      assert(t.z > 49 && w.free(t.x, t.z));
      assert(!cast(s, h, 2, t, w));
      wait(s, 8.25);
      assert(cast(s, h, 2, t, w));
      // 1.18: sem inimigo perto do ponto, a técnica cai no chão escolhido.
      wait(s, 9.25);
      assert(cast(s, h, 2, { x: 0, z: 30 }, w));
    }
    if (i === 1) {
      // Mão do deserto: agarra e arrasta o alvo até a frente de Nadir.
      wait(s, 0.5);
      assert(dist(h, t) < 3 && w.free(t.x, t.z));
      near(h.z, 43);
      assert.equal(h.cool[2], 11);
    }
    if (i === 2) {
      // Investida relâmpago: atravessa o alvo e para 2,5 m adiante; a espada
      // só aparece na pose e Elara mantém a arma escolhida.
      assert(h.z > 49 && w.free(h.x, h.z));
      assert(!h.blade && !f.blade);
      assert.equal(h.cool[2], 10);
    }
  }
  {
    const { s, h, f, t } = setup(i);
    gainXP(s, h, 50, () => {});
    const center = { x: 0, z: 51 };
    const friend = workers(s, f)[0];
    Object.assign(friend, { kind: "sw", hp: 30, x: 1, z: 49, stun: 999 });
    if (i > 0) {
      assert(!cast(s, h, 3, { x: 0, z: 70 }, w));
      assert(!h.cool?.[3]);
    }
    const hp = t.hp;
    assert(cast(s, h, 3, center, w));
    wait(s, 1.5);
    assert.equal(friend.hp, 30);
    if (i === 0) {
      assert(s.tide && s.tide.until === 9.5);
      wait(s, 1);
      assert(t.hp < hp && s.tide.swing > 0);
      assert(w.free(s.tide.x, s.tide.z));
      const extra = workers(s, s.teams[t.team])[0];
      Object.assign(extra, { kind: "sw", hp: 290, x: 0, z: 52, stun: 99 });
      t.hp = 0;
      wait(s, 2);
      assert(extra.hp < 290);
      extra.x = 200;
      extra.z = 140;
      const previous = extra.hp;
      wait(s, 4.75);
      assert(s.tide && extra.hp === previous);
      wait(s, 0.25);
      assert(!s.tide && s.splash);
    }
    if (i === 1) {
      assert(t.hp < hp);
      near(dist(center, t), 3);
      assert(w.free(t.x, t.z));
    }
    if (i === 2) near(t.lastDamage, 94 * 1.1);
  }
  {
    const { s, h, f, t } = setup(i);
    gainXP(s, h, 50, () => {});
    if (i > 0) {
      const x = 0,
        z = 55;
      const enemies = workers(s, s.teams[t.team]).slice(0, 3);
      enemies.forEach((u, j) =>
        Object.assign(u, {
          kind: "sw",
          x: [6, 6.01, 0][j],
          z,
          stun: 999,
          hp: 500,
        }),
      );
      t.stun = 0;
      t.z = 55;
      t.hp = 500;
      assert(cast(s, h, 3, { x, z }, w));
      wait(s, 0.5);
      enemies[2].z = 66;
      assert(enemies.every((u) => u.hp === 500));
      wait(s, 0.5);
      assert(
        enemies[0].hp < 500 && enemies[1].hp === 500 && enemies[2].hp === 500,
      );
      if (i === 1) near(t.stun, s.time + 1.2);
    }
  }
  {
    const { s, f, h, enemy } = setup(i);
    const own = site(s, f, "salao"),
      building = site(s, enemy, "salao");
    assert(!siege(w, s, [h], own));
    assert(!siege(w, s, [h], site(s, enemy, "ouro")));
    Object.assign(h, { x: building.gate.x, z: building.gate.z });
    const hp = building.hp;
    assert(siege(w, s, [h], building));
    assert.equal(attackNearest(w, s), "");
    assert.equal(h.focus, building.id);
    wait(s, 3);
    assert(building.hp < hp);
    assert(w.free(h.x, h.z));
    command(w, [h], { x: 0, z: 43 });
    assert.equal(h.focus, null);
  }
}
console.log(
  "Selos • três heróis, defesa mantida, bloqueio perfeito, revide, progressão, migração, seis técnicas, cerco e interrupção OK",
);
import { switchWeapon } from "../src/pilot.js";
import { heroPose } from "../src/heroFX.js";
import { milestones, unlocks } from "../src/legacy.js";
for (const i of [0, 1, 2]) {
  for (const k of [2, 3]) {
    const { s, f, h, t } = setup(i);
    let delay;
    for (const [idx, xp] of milestones.entries()) {
      if (idx) gainXP(s, h, xp - milestones[idx - 1], () => {});
      const lvl = idx + 1;
      assert.equal(upgrade(f, k), unlocks[k].slice(1).includes(lvl));
      assert(!upgrade(f, k));
      if (lvl === 14) delay = cooldown(f, k);
      if (lvl === 15) assert(cooldown(f, k) < delay);
    }
    assert.equal(f.runes[k], 4);
    assert(cast(s, h, k, t, w));
    for (const fps of [30, 60, 120]) {
      let last = -1;
      for (let frame = 0; frame / fps < h.casting + 0.26; frame++) {
        const [name, u] = heroPose(h, frame / fps);
        assert.equal(name, h.motion);
        assert(u >= last && u <= 1);
        last = u;
      }
      near(heroPose(h, h.casting)[1], 0.72);
      assert(!heroPose(h, h.casting + 0.27));
    }
    if (k === 3) {
      const fx = s.magic.at(-1);
      assert(fx.evolved);
      if (i === 1) near(fx.r, 9); // grau 5 (7,5 m) + evolução do nível 10 (+1,5 m)
      wait(s, 1.5);
      if (i === 0) near(s.tide.until, fx.at + 11);
    }
  }
}
{
  const { s, f, h, t } = setup(2);
  assert(switchWeapon(s) && f.blade && h.blade);
  assert(!switchWeapon(s));
  t.z = 45;
  wait(s, 0.5);
  assert.equal(attackNearest(w, s), "");
  wait(s, 0.25);
  // 2.1: o corte da lâmina é curto; com um corte ainda no ar a troca segue bloqueada.
  assert(s.strikes.some((q) => q.from === h.id && !q.travel) || t.hp < 1000);
  h.contact = Math.max(h.contact || 0, s.time + 0.1);
  assert(!switchWeapon(s));
  wait(s, 0.5);
  assert(t.hp < 1000);
  const old = h.cd;
  assert(switchWeapon(s) && !h.blade && !f.blade);
  assert(h.cd >= old);
  t.z = 55;
  wait(s, 0.5);
  assert.equal(attackNearest(w, s), "");
  wait(s, 0.25);
  assert(s.strikes.some((q) => q.from === h.id && q.travel > 0));
}
console.log(
  "15 níveis, seis animações a 30/60/120 Hz, alternância de armas e impactos OK",
);

// Exercita a geometria instanciada real da versão móvel, sem renderizador.
import * as T from "three";
import { criarCena } from "../src/elementFX.js";
let frames = 0;
for (const i of [0, 1, 2])
  for (const k of [2, 3]) {
    const { s, f, h, t } = setup(i);
    gainXP(s, h, 185, () => {});
    const world = new T.Scene(),
      scene = criarCena(T, world, (x, z) => w.h(x, z));
    assert(cast(s, h, k, t, w));
    let max = 0;
    for (let n = 0; n < 20; n++) {
      for (const rate of [30, 60, 120])
        for (let r = 0; r < rate / 4; r++) {
          scene.desenhar(s, s.time + r / rate);
          for (const l of world.children) {
            max = Math.max(max, l.count);
            assert(l.count < l.instanceMatrix.count);
            if (l.count > 0)
              assert(
                l.instanceMatrix.array
                  .subarray(0, l.count * 16)
                  .every(Number.isFinite),
              );
          }
          frames++;
        }
      wait(s, 0.25);
    }
    assert(max > 0);
    scene.dispose();
    assert(!world.children.length);
  }
console.log(
  frames,
  "amostras de matrizes 3D válidas, seis técnicas, três frequências.",
);
{
  // Depois de solto, o dragão segue até o alvo mesmo se Aurel cair.
  // Aurel é rival. A morte do jogador encerraria a simulação.
  const { s, h, t } = setup(0);
  t.z = 60;
  assert(cast(s, h, 2, t, w));
  wait(s, 0.75);
  assert(s.magic[0].launched && !s.magic[0].done);
  s.player = 1;
  s.teams[0].heroMode = false;
  s.teams[0].sealed = true;
  h.hp = 0;
  wait(s, 1);
  assert(t.hp < 1000);
}
{
  // A esquiva no instante certo escapa da mão; quem se afasta 3 m também.
  const { s, h, t } = setup(1);
  assert(cast(s, h, 2, t, w));
  t.z = 52;
  wait(s, 1);
  assert.equal(t.hp, 1000);
  assert(s.magic.at(-1)?.missed);
}
{
  // O Sepulcro esmaga quem continuar preso ao fim da prisão.
  const { s, h, t } = setup(1);
  gainXP(s, h, 50, () => {});
  t.stun = 0;
  assert(cast(s, h, 3, t, w));
  wait(s, 1.25);
  const after = t.hp;
  assert(after < 1000);
  wait(s, 1.5);
  assert(t.hp < after);
}
{
  const { s, h, t, f } = setup(1);
  gainXP(s, h, 50, () => {});
  assert(cast(s, h, 3, t, w));
  h.stun = 3;
  wait(s, 1.25);
  assert.equal(t.hp, 1000);
  assert.equal(s.magic.length, 0);
}
