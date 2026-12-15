import { w } from "./map.js";
import { dist } from "../src/world.js";
for (let f = 0; f < 3; f++) {
  const ls = w.sites.filter((b) => b.team === f),
    gate = ls[0].gate;
  function length(b, g) {
    let a = { ...b },
      l = 0;
    while (dist(a, g) > 0.01 && l < 800) {
      const t = w.next(a, g);
      l += dist(a, t);
      Object.assign(a, t);
    }
    return l.toFixed(2);
  }
  console.log(
    f,
    ls
      .filter((b) =>
        ["ouro", "ferro", "lavoura", "madeira", "quartel"].includes(b.type),
      )
      .map((b) => [b.type, length(gate, b.gate)]),
    length(ls[1].gate, { x: 0, z: 0 }),
  );
}
