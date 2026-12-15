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
    assert(h.swing === 1);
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
    near(skillPlan(w, s, h, 2, t).damage, base * 1.12);
    assert(cooldown(f, 2) < cd);
    gainXP(s, h, 175, () => {});
    assert(upgrade(f, 3));
    near(techniquePower(f, 3), [15, 86, 94][i] * 1.12 * 1.3);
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
    if (i !== 1) assert(t.hp < 1000);
    if (i === 0) {
      assert(h.flash && h.z > 44 && dist(h, t) < 3 && w.free(h.x, h.z));
      assert.equal(h.cool[2], 8);
      assert(!cast(s, h, 2, { x: 0, z: 55 }, w));
      wait(s, 7.25);
      assert(cast(s, h, 2, { x: 0, z: 55 }, w));
    }
    if (i === 1) {
      assert.equal(h.sandHP, 65);
      assert.equal(t.hp, 1000);
      s.strikes.push({
        target: h.id,
        from: t.id,
        d: 50,
        travel: 0.25,
        at: s.time + 0.25,
        team: t.team,
      });
      wait(s, 0.25);
      near(h.hp, 320);
      near(h.sandHP, 15);
      s.strikes.push({
        target: h.id,
        from: t.id,
        d: 20,
        travel: 0.25,
        at: s.time + 0.25,
        team: t.team,
      });
      wait(s, 0.25);
      near(h.hp, 315);
      near(h.sandHP, 0);
    }
    if (i === 2) {
      near(t.hp, 978);
      near(h.z, 43);
      assert.equal(s.poison[0].left, 4);
      t.z = 65;
      wait(s, 1);
      near(t.hp, 970.3);
      const save = JSON.parse(JSON.stringify(s));
      migrate(w, save);
      wait(save, 4);
      near(save.units.find((u) => u.id === t.id).hp, 947.2);
      assert(!save.poison.length);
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
      if (i === 1) near(t.stun, s.time + 0.75);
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
      if (i === 1) near(fx.r, 7.5);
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
  assert(!switchWeapon(s));
  assert(s.strikes.some((q) => q.from === h.id && !q.travel));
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
  const { s, h, t } = setup(2);
  assert(cast(s, h, 2, t, w));
  wait(s, 0.5);
  assert(s.magic[0].launched);
  h.hp = 0;
  wait(s, 0.25);
  near(t.hp, 978);
  assert.equal(s.poison.length, 1);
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
