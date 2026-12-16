import { saplings, setFields } from "./groves.js";
import { setPasses } from "./gems.js";
// Todos os pontos usam metros e o eixo Z do mapa do Drive.
export const keys = ["J", "A", "F"],
  N = 641;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const cell = (x, z) => Math.round(x) + 320 + (Math.round(z) + 320) * N;
export const point = (i) => ({ x: (i % N) - 320, z: Math.floor(i / N) - 320 });
export const pair = ([x, z]) => ({ x, z });
export const dirs = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1];
export function local(b, x, z) {
  const dx = x - b.x,
    dz = z - b.z;
  return [dx * b.c + dz * b.s, dz * b.c - dx * b.s];
}
export function edge(b, u) {
  const [x, z] = local(b, u.x, u.z);
  return Math.hypot(
    Math.max(0, Math.abs(x) - b.w / 2),
    Math.max(0, Math.abs(z) - b.d / 2),
  );
}
// 2.0 • Distância com sinal até a muralha (negativa por dentro).
export function wallDistance(poly, x, z) {
  let d = Infinity,
    inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j],
      [bx, bz] = poly[i],
      dx = bx - ax,
      dz = bz - az,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz));
    if (bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) inside = !inside;
  }
  return inside ? -d : d;
}
export function world(map, height, road) {
  // 2.0 • Capim e passagens das joias seguem o mapa carregado.
  setFields(map.capim);
  setPasses(map.passagens);
  const chapter = map.capitulo || 1;
  const blocked = new Uint8Array(N * N),
    sites = [],
    trees = [],
    towns = [];
  for (let i = 0; i < height.length; i++)
    blocked[i] =
      height[i] < 1 ||
      Math.max(
        Math.abs(height[i] - height[i - 1]),
        Math.abs(height[i] - height[i - N]),
      ) > 1.15
        ? 1
        : 0;
  function site(team, type, x, z, w, d, yaw = 0) {
    const b = {
      id: sites.length,
      team,
      type,
      x,
      z,
      w,
      d,
      yaw,
      c: Math.cos(yaw),
      s: Math.sin(yaw),
    };
    sites.push(b);
  }
  function reserve(b) {
    // 2.0 • Portão em ruínas libera a passagem.
    if (b.type === "portao" && b.destroyed != null) return;
    const { x, z, w, d } = b;
    const r = Math.ceil(Math.hypot(w, d) / 2 + 2);
    for (let a = -r; a <= r; a++)
      for (let t = -r; t <= r; t++) {
        const i = cell(x + a, z + t);
        if (edge(b, point(i)) < 1.23) blocked[i] = 1;
      }
    // 1.19: tendas e paliçadas do acampamento (as ruínas liberam a área).
    if (b.parts && b.destroyed == null) for (const p of b.parts) reserve(p);
  }
  keys.forEach((k, f) => {
    const p = (id) => pair(map.pontos_xz[id + k]),
      a = (-map.reinos[k].rotacao_graus * Math.PI) / 180,
      realm = map.reinos[k];
    towns.push(p(""));
    if (realm.ausente) return;
    for (const lot of map.lotes[k]) {
      const type = lot.id.slice(4);
      if (["casa", "salao", "quartel", "estabulo", "ferreiro"].includes(type))
        site(f, type, lot.x, lot.z, lot.largura, lot.profundidade, a);
    }
    // 2.0 • A cidade imperial não tem minas nem torre de campo: portões e
    // torres da muralha vêm do mapa.
    if (realm.papel === "imperio") {
      for (const g of map.portoes || []) {
        site(f, "portao", g.x, g.z, g.largura, g.profundidade, g.yaw);
        sites.at(-1).portao = g.id;
      }
      for (const t of map.torres || []) site(f, "torre", t.x, t.z, 6, 6, 0);
      return;
    }
    if (realm.recursos === false) return;
    for (const [id, type, w] of [
      ["i", "ferro", 8],
      ["g", "ouro", 8],
      ["f", "lavoura", 17],
      ["w", "madeira", 10],
    ]) {
      const v = p(id);
      site(f, type, v.x, v.z, w, w, a);
    }
    const v = p("");
    site(
      f,
      "torre",
      v.x + 18 * Math.sin(a) - 6 * Math.cos(a),
      v.z - 18 * Math.cos(a) - 6 * Math.sin(a),
      6,
      6,
      a,
    );
  });
  for (const [type, x, z] of map.arvores) {
    if (
      sites.some((b) => edge(b, { x, z }) < 3 && b.type !== "madeira") ||
      height[cell(x, z)] < 1
    )
      continue;
    trees.push({ x, z, type });
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) blocked[cell(x + a, z + b)] = 1;
  }
  for (const { x, z } of saplings) {
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) blocked[cell(x + a, z + b)] = 1;
  }
  // 2.0 • Muralha da cidade imperial: corpo de pedra intransponível. Os vãos dos
  // portões ficam com o próprio sítio (bloqueado enquanto o portão estiver de pé).
  const wall = map.muralha;
  if (wall?.pontos) {
    const half = (wall.espessura || 3.6) / 2 + 0.6;
    const gates = (map.portoes || []).map((g) => ({ ...g, c: Math.cos(g.yaw), s: Math.sin(g.yaw) }));
    for (let i = 0; i < N * N; i++) {
      const { x, z } = point(i);
      if (Math.abs(x) > 140 || z > -60 || z < -275) continue;
      const d = wallDistance(wall.pontos, x, z);
      if (Math.abs(d) > half) continue;
      if (gates.some((g) => Math.abs((x - g.x) * g.c + (z - g.z) * g.s) < g.largura / 2 && Math.abs((z - g.z) * g.c - (x - g.x) * g.s) < 6)) continue;
      blocked[i] = 1;
    }
  }
  // Os terrenos sugeridos só ficam reservados nas aldeias controladas pelo simulador.
  const natural = blocked.slice();
  for (const b of sites) reserve(b);
  // Exclui bolsões desconectados antes de escolher portas, pontos de coleta e destinos.
  const queue = new Int32Array(N * N);
  // 2.0 • A cidade murada é um bolsão fechado enquanto os portões resistem:
  // a enchente também parte da praça imperial, para o interior continuar
  // navegável (e alcançável assim que um portão cair).
  const seeds = [{ x: 0, z: 0 }];
  if (map.muralha) seeds.push(pair(map.pontos_xz.e || [0, -168]));
  function flood() {
    let tail = 0;
    for (const p of seeds) {
      const i = cell(p.x, p.z);
      if (blocked[i] === 0) {
        blocked[i] = 2;
        queue[tail++] = i;
      }
    }
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      for (const d of [N, -N, 1, -1])
        if (blocked[i + d] === 0) {
          blocked[i + d] = 2;
          queue[tail++] = i + d;
        }
    }
    for (let i = 0; i < blocked.length; i++)
      blocked[i] = Number(blocked[i] !== 2);
  }
  flood();
  const fixed = blocked.slice();
  const free = (x, z) =>
    Math.abs(x) < 319 && Math.abs(z) < 319 && !blocked[cell(x, z)];
  function near(p) {
    for (let r = 0; r < 46; r++)
      for (let x = -r; x <= r; x++)
        for (let z = -r; z <= r; z++) {
          if (Math.max(Math.abs(x), Math.abs(z)) !== r) continue;
          if (Math.abs(p.x + x) > 319 || Math.abs(p.z + z) > 319) continue;
          const i = cell(p.x + x, p.z + z);
          if (!blocked[i] && free(point(i).x, point(i).z)) return point(i);
        }
    return null;
  }
  // A* com memória de trabalho compartilhada. O caminho de cada unidade só
  // guarda os próximos pontos e pode ser reconstruído a partir da posição salva.
  const scores = new Float32Array(N * N),
    prev = new Int32Array(N * N),
    stamp = new Int32Array(N * N);
  let paths = new WeakMap();
  let epoch = 0;
  function route(from, to) {
    const heap = [],
      goal = point(to);
    epoch++;
    function push(i, score) {
      const n = { i, score };
      let j = heap.length;
      while (j > 0) {
        const p = (j - 1) >> 1;
        if (heap[p].score <= score) break;
        heap[j] = heap[p];
        j = p;
      }
      heap[j] = n;
    }
    function pop() {
      const root = heap[0].i,
        last = heap.pop();
      if (heap.length) {
        let i = 0;
        while (i * 2 + 1 < heap.length) {
          let j = i * 2 + 1;
          if (j + 1 < heap.length && heap[j + 1].score < heap[j].score) j++;
          if (heap[j].score >= last.score) break;
          heap[i] = heap[j];
          i = j;
        }
        heap[i] = last;
      }
      return root;
    }
    scores[from] = 0;
    stamp[from] = epoch;
    push(from, 0);
    while (heap.length) {
      const i = pop();
      if (i === to) {
        const list = [];
        for (let j = i; j !== from; j = prev[j]) list.push(j);
        return list;
      }
      if (stamp[i] === -epoch) continue;
      stamp[i] = -epoch;
      for (const d of dirs) {
        const j = i + d,
          diag = Math.abs(d) !== 1 && Math.abs(d) !== N;
        if (blocked[j] || stamp[j] === -epoch) continue;
        if (
          diag &&
          (blocked[i + Math.sign(d) * N] || blocked[i + d - Math.sign(d) * N])
        )
          continue;
        const g = scores[i] + (diag ? 14 : 10);
        if (stamp[j] === epoch && scores[j] <= g) continue;
        stamp[j] = epoch;
        prev[j] = i;
        scores[j] = g;
        const dx = Math.abs((j % N) - 320 - goal.x),
          dz = Math.abs(Math.floor(j / N) - 320 - goal.z);
        push(j, g + 10.1 * Math.max(dx, dz) + 4.1 * Math.min(dx, dz));
      }
    }
    return [];
  }
  // Percorre todos os quadrados cortados pelo segmento, inclusive os dois
  // vizinhos quando cruza um canto. Retira os degraus artificiais das diagonais.
  function clearLine(a, b) {
    let x = Math.round(a.x),
      z = Math.round(a.z);
    const dx = b.x - a.x,
      dz = b.z - a.z,
      sx = Math.sign(dx),
      sz = Math.sign(dz);
    let tx = dx ? (x + sx * 0.5 - a.x) / dx : Infinity,
      tz = dz ? (z + sz * 0.5 - a.z) / dz : Infinity;
    if (!free(x, z)) return false;
    while (Math.min(tx, tz) < 1) {
      if (Math.abs(tx - tz) < 1e-9) {
        if (!free(x + sx, z) || !free(x, z + sz)) return false;
        x += sx;
        z += sz;
        tx += 1 / Math.abs(dx);
        tz += 1 / Math.abs(dz);
      } else if (tx < tz) {
        x += sx;
        tx += 1 / Math.abs(dx);
      } else {
        z += sz;
        tz += 1 / Math.abs(dz);
      }
      if (!free(x, z)) return false;
    }
    return free(b.x, b.z);
  }
  function next(p, goal) {
    const i = cell(p.x, p.z),
      g = cell(goal.x, goal.z);
    if (i === g) return goal;
    if (blocked[i] || blocked[g]) return null;
    // Em uma estrada livre, a grade diagonal desviava a marcha até a
    // margem oposta. Mantenha a linha de passagem se não houver obstáculo.
    if (road[i] === 255 && road[g] === 255 && clearLine(p, goal)) return goal;
    let cache = paths.get(p);
    if (!cache || cache.g !== g || cache.i !== i) {
      cache = { i, g, path: route(i, g) };
      paths.set(p, cache);
    }
    if (!cache.path.length) return null;
    const path = cache.path;
    for (let skip = Math.min(8, path.length); skip > 1; skip--) {
      if (clearLine(p, point(path[path.length - skip]))) {
        path.length -= skip - 1;
        break;
      }
    }
    cache.i = cache.path.pop();
    return point(cache.i);
  }
  for (const b of sites) access(b);
  function access(b) {
    const town = towns[b.team];
    let [x, z] = local(b, town.x, town.z);
    // 2.0 • O cerco a um portão acontece pelo lado de fora (oposto à cidade).
    if (b.type === "portao") [x, z] = [-x, -z];
    let ux = 0,
      uz = 0;
    if (Math.abs(x) > Math.abs(z)) ux = Math.sign(x) * (b.w / 2 + 1.8);
    else uz = Math.sign(z) * (b.d / 2 + 1.8);
    b.gate = near({
      x: b.x + b.c * ux - b.s * uz,
      z: b.z + b.s * ux + b.c * uz,
    });
    b.slots = [b.gate];
    for (let r = 1; r <= 14; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = b.gate.x + dx,
            z = b.gate.z + dz;
          if (
            free(x, z) &&
            edge(b, { x, z }) < 3.2 &&
            b.slots.every((t) => dist(t, { x, z }) >= 1.36) &&
            b.slots.length < 36
          )
            b.slots.push({ x, z });
        }
  }
  // A mesma rota pode ser maior nos lotes girados por causa da grade de navegação.
  for (const kind of ["lavoura", "madeira", "ouro", "ferro"]) {
    const targets = sites.filter((b) => b.type === kind);
    const lengths = targets.map((b) => {
      const p = {
        ...sites.find((h) => h.team === b.team && h.type === "salao").gate,
      };
      let length = 0;
      for (let n = 0; n < 160 && dist(p, b.gate) > 0.01; n++) {
        const q = next(p, b.gate);
        if (!q) break;
        length += dist(p, q);
        Object.assign(p, q);
      }
      return length;
    });
    const shortest = Math.min(...lengths);
    if (shortest > 0)
      targets.forEach(
        (b, i) => (b.haul = Math.min(1.08, lengths[i] / shortest)),
      );
  }
  const h = (x, z) => {
    const i = cell(Math.floor(x), Math.floor(z)),
      fx = x - Math.floor(x),
      fz = z - Math.floor(z);
    return (
      (height[i] * (1 - fx) + height[i + 1] * fx) * (1 - fz) +
      (height[i + N] * (1 - fx) + height[i + N + 1] * fx) * fz
    );
  };
  let active = null,
    revision = -1;
  function sync(s) {
    if (s?.layout == null) {
      if (active !== null) {
        blocked.set(fixed);
        active = null;
        revision = -1;
        paths = new WeakMap();
      }
      return;
    }
    if (active === s && revision === s.layout) return;
    active = s;
    revision = s.layout;
    blocked.set(natural);
    for (const b of s.sites)
      if (b.team !== s.player || b.started || b.ready || b.destroyed != null)
        reserve(b);
    flood();
    paths = new WeakMap();
    for (const f of s.teams)
      for (const load of f.freight || []) {
        load.wp = null;
        if (!free(load.x, load.z)) Object.assign(load, near(load));
      }
    for (const u of s.units) {
      u.wp = u.chase = null;
      if (u.dest && !free(u.dest.x, u.dest.z)) u.dest = near(u.dest);
    }
  }
  return {
    chapter,
    sync,
    access,
    sites,
    trees,
    towns,
    free,
    clearLine,
    next,
    near,
    height,
    h,
    road,
    blocked,
    map,
  };
}
