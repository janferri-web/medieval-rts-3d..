import assert from "node:assert/strict";
import { w } from "./map.js";
import { create, tick, command, migrate } from "../src/game.js";
import { setAmbush, brushAt, updateAmbush } from "../src/ambush.js";
import { brush, fieldsFor, fieldPoint } from "../src/groves.js";
import { dist } from "../src/world.js";
import { wardSite, sources, inSight } from "../src/sight.js";
const maps = new Set(),
  used = new Set();
for (let seed = 1; seed <= 300; seed++) {
  const s = create(w, 0, 1, seed),
    fields = fieldsFor(s);
  const key = s.fieldIds.join(",");
  maps.add(key);
  assert.equal(new Set(fields).size, 12);
  assert.deepEqual(s.fieldIds.slice(0, 3), [0, 1, 2]);
  for (let i = 0; i < 6; i++)
    assert([3 + i, 9 + i].includes(s.fieldIds[3 + i]));
  for (let i = 0; i < 3; i++)
    assert.equal(Math.floor((s.fieldIds[9 + i] - 15) / 3), i);
  assert.equal(create(w, 2, 2, seed).fieldIds.join(","), key);
  const saved = JSON.parse(JSON.stringify(s));
  migrate(w, saved);
  assert.deepEqual(fieldsFor(saved), fields);
  for (const b of brush) {
    if (fields.includes(b)) {
      used.add(b.id);
      assert.equal(brushAt(b, fields), b);
      assert(!fields.some((c) => c !== b && dist(c, b) < 26));
    } else {
      assert(!brushAt(b, fields));
      assert.notEqual(wardSite({ ...b, kind: "lc" }, s), b);
      assert.equal(setAmbush(w, s, s.teams[0], s.units, b, command), 0);
    }
  }
}
assert.equal(used.size, 24);
assert(maps.size > 200);
console.log(
  maps.size,
  "mapas em 300 sementes. As 24 margens aparecem e as partidas salvas mantêm as 12 faixas.",
);
function prepare(b, n = 3) {
  let s;
  for (let seed = 1; seed <= 100; seed++) {
    s = create(w, 0, 1, seed);
    if (s.fieldIds.includes(b.id)) break;
  }
  for (const f of s.teams) f.auto = false;
  const archers = s.units.slice(0, n);
  for (const u of archers)
    Object.assign(u, { x: b.x, z: b.z, kind: "ar", hp: 85 });
  assert.equal(setAmbush(w, s, s.teams[0], archers, b, command), n);
  for (let i = 0; i < 20; i++) tick(w, s);
  assert(archers.every((u) => u.ambush?.ready && !u.ambush.manual));
  s.time = 181;
  return { s, archers, rival: s.units[10] };
}
for (const b of brush)
  for (const dir of [-1, 1]) {
    const { s, archers, rival } = prepare(b);
    Object.assign(rival, fieldPoint(b, 11.5, 14 * dir), {
      kind: "lc",
      hp: 142,
    });
    command(w, [rival], fieldPoint(b, 11.5, -14 * dir));
    let fired = false;
    for (let i = 0; i < 40; i++) {
      const d = dist(b, rival);
      assert(!inSight(sources(s, 1), archers[0]));
      tick(w, s);
      if (!s.teams[0].intercepts) {
        assert(d > 13);
        continue;
      }
      assert(d <= 13);
      assert.equal(s.teams[0].intercepts, 1);
      assert(archers.every((u) => u.intercept?.id === rival.id && !u.ambush));
      assert(s.strikes.some((a) => a.target === rival.id));
      for (let j = 0; j < 8; j++) tick(w, s);
      assert(rival.hp < 142);
      fired = true;
      break;
    }
    assert(fired, "Passagem sem ataque no campo " + b.id + " direção " + dir);
  }
console.log(
  "48 passagens de cavalaria nos dois sentidos. Reação automática a até 13 m e dano confirmado.",
);
{
  const b = brush[0],
    { s, archers, rival } = prepare(b);
  Object.assign(rival, fieldPoint(b, 10, 0));
  const neutral = s.events[3].guard;
  Object.assign(neutral, fieldPoint(b, 5, 0));
  tick(w, s);
  assert(!s.teams[0].intercepts && archers.every((u) => u.ambush));
  rival.kind = "hero";
  rival.hp = 290;
  tick(w, s);
  assert(
    archers.every((u) =>
      s.strikes.some((a) => a.from === u.id && a.target === rival.id),
    ),
  );
  command(w, archers, b);
  assert(archers.every((u) => !u.intercept));
}
console.log(
  "Trabalhador e criatura ignorados. Herói em passagem priorizado apesar da criatura mais próxima.",
);
{
  const b = brush[0],
    { s, archers, rival } = prepare(b);
  Object.assign(rival, fieldPoint(b, 13, 0), { kind: "sw", hp: 155 });
  // Visão negada na fronteira e depois restaurada no mesmo lugar.
  updateAmbush(
    s,
    () => {},
    () => () => false,
  );
  assert(archers.every((u) => u.ambush?.ready));
  const second = s.units[20];
  Object.assign(second, fieldPoint(b, 12, 0), { kind: "sw", hp: 155 });
  updateAmbush(
    s,
    () => {},
    () => (u) => u === rival,
  );
  assert(archers.every((u) => u.intercept?.id === rival.id));
}
console.log("A 13 m, só o adversário visível ativa a ordem.");
