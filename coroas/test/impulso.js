import assert from "node:assert/strict";
import { w } from "./map.js";
import { openTown } from "../src/settlement.js";
import {
  create,
  advanceFrame,
  champion,
  command,
  cast,
  owned,
} from "../src/game.js";
import { setPilot, attackNearest } from "../src/pilot.js";
import { adaptiveScale, attackPhase } from "../src/motion.js";
import { LAMINA } from "../src/config/melhorias.js";
const close = (x, y) => assert(Math.abs(x - y) < 1e-6, x + " ≠ " + y);
const up = { x: 0, z: 1 };
function start(i) {
  const s = create(w, i, 1, 701);
  openTown(w, s);
  setPilot(s, true);
  s.teams.forEach((f) => (f.auto = false));
  const h = champion(s, s.teams[i]);
  Object.assign(h, { x: 0, z: 43 });
  return { s, h };
}
for (let i = 0; i < 3; i++) {
  for (const fps of [20, 30, 60, 90, 120, 144, 0]) {
    const { s, h } = start(i);
    let acc = 0,
      elapsed = 0,
      n = 0;
    while (elapsed < 2 - 1e-8) {
      const dt = Math.min(
        2 - elapsed,
        fps ? 1 / fps : [0.012, 0.08, 0.045, 0.017, 0.009][n++ % 5],
      );
      acc = advanceFrame(w, s, acc, dt, up);
      elapsed += dt;
      close(h.z, 43 + 7.8 * elapsed);
      close(h.x, 0);
      assert.equal(h.mode, "walk");
    }
    acc = advanceFrame(w, s, acc, 0.06);
    close(h.z, 58.6);
    acc = advanceFrame(w, s, acc, 0.1, { x: 0, z: -1 });
    close(h.z, 57.82);
    acc = advanceFrame(w, s, acc, 0.1, { x: 1, z: 0 });
    close(h.x, 0.78);
    acc = advanceFrame(w, s, acc, 0.1, { x: 0, z: 0.05 });
    close(h.x, 0.78);
    close(h.z, 57.82);
    advanceFrame(w, s, acc, 0.1, { x: 0, z: 0.27 });
    assert(h.z > 57.82 && h.z < 58.6);
  }
  {
    const { s, h } = start(i);
    command(w, [h], { x: 0, z: 60 });
    advanceFrame(w, s, 0, 1);
    close(h.z, 50.8);
  }
  for (const offset of [0.01, 0.11, 0.14, 0.22, 0.245]) {
    const { s, h } = start(i);
    s.time = 190;
    // Dragão d'água e Mão do deserto exigem um inimigo visível no ponto.
    const foe = owned(s, s.teams[(i + 1) % 3]).find((u) => u.kind === "w");
    Object.assign(foe, { kind: "sw", hp: 5000, x: 0, z: 51, stun: 500 });
    assert(cast(s, h, 2, { x: 0, z: 51 }, w, offset));
    const fx = s.magic.at(-1);
    close(fx.born, s.time + offset);
    let acc = advanceFrame(w, s, offset, 1 / 60);
    // A Investida só parte depois da carga; as outras não movem o herói.
    close(h.z, 43);
    acc = advanceFrame(w, s, acc, fx.delay - 1 / 60);
    close(h.z, fx.landing.z);
    if (i === 0) {
      assert(fx.launched && !fx.done && fx.at > fx.release);
    } else assert(fx.done);
    advanceFrame(w, s, acc, 1 / 60, up);
    close(h.z, fx.landing.z + 0.13);
  }
  {
    const { s, h } = start(i);
    s.time = 190;
    const u = owned(s, s.teams[(i + 1) % 3]).find((u) => u.kind === "w");
    Object.assign(u, { kind: "sw", hp: 5000, x: 0, z: 45, stun: 500 });
    let acc = advanceFrame(w, s, 0, 0.11);
    assert.equal(attackNearest(w, s), "");
    const hits = [],
      times = [];
    for (let j = 0; j < 220; j++) {
      const hp = u.hp;
      acc = advanceFrame(w, s, acc, 1 / 60);
      if (h.hit != null && h.hit !== times.at(-1)) times.push(h.hit);
      if (hp > u.hp) {
        hits.push(s.time);
        close(h.contact + (i === 2 ? 0.25 : 0), s.time);
        close(
          attackPhase(h.contact - h.hit, h.contact - h.hit, 0.43, 0.39),
          0.43,
        );
      }
    }
    if (i === 2) {
      // Elara no arco segue a cadência antiga.
      assert.equal(hits.length, 3, JSON.stringify({ hits, times }));
      close(times[1] - times[0], 1.25);
      close(times[2] - times[1], 1.25);
    } else {
      // 2.1 • Combate de Lâmina: cadeia 0,55 / 0,55 / 0,85 s (o recuo do corte
      // obriga um passo de arranque antes do seguinte).
      assert(hits.length >= 5, JSON.stringify({ hits, times }));
      for (let k = 1; k < times.length; k++) {
        const gap = times[k] - times[k - 1],
          want = LAMINA.cadencia[(k - 1) % 3];
        assert(gap >= want - 1e-6 && gap <= want + 0.2, k + ": " + gap + " para " + want);
      }
    }
  }
  {
    const { s, h } = start(i);
    let acc = 0;
    for (let j = 0; j < 1100; j++) {
      const p = { x: h.x, z: h.z };
      acc = advanceFrame(w, s, acc, 1 / 30, {
        x: Math.cos(j / 203),
        z: Math.sin(j / 203),
      });
      assert(
        w.free(h.x, h.z) && w.clearLine(p, h),
        JSON.stringify({ i, j, p, x: h.x, z: h.z, free: w.free(h.x, h.z) }),
      );
    }
  }
}
let ratio = 1.35;
const adjust = adaptiveScale({
  getPixelRatio: () => ratio,
  setPixelRatio: (r) => (ratio = r),
});
for (let i = 0; i < 72; i++) adjust(0.05, true);
close(ratio, 1);
for (let i = 0; i < 432; i++) adjust(0.016, true);
close(ratio, 1.35);
console.log(
  "Impulso OK • 3 heróis • 20 a 144 Hz e cadência variável • analógico, toque, colisões, habilidade, 3 impactos e resolução 3D",
);
