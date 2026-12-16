// 2.0 • Gera o mapa do Capítulo 2 (Império de Valdória) no mesmo formato da
// ilha: grade 641×641 de 1 m (public/08_Valdoria/{mapa.json, alturas.f32.bin,
// estradas.u8.bin}).
//
// Cenário: ao sul, o acampamento principal do nosso reino numa clareira da
// floresta; no meio, a planície das grandes batalhas; ao norte, a cidade imperial
// murada (muralhas de tijolo com torres redondas, fosso e três portões
// monumentais); dos lados, floresta densa com clareiras, estradas imperiais e
// dois povoados exteriores.
//
// Os papéis (aliado, império, ausente) só viram reinos J/A/F na hora de jogar
// (src/chapter.js: valdoriaMap), conforme o reino do jogador.
//
// Uso: node tools/valdoria-mapa.mjs
import fs from "node:fs";

const N = 641,
  H = 320;
const out = new URL("../public/08_Valdoria/", import.meta.url);
fs.mkdirSync(out, { recursive: true });

// Ruído determinístico (valor com interpolação suave) e fbm.
function hash(x, z, s = 0) {
  let h = (x * 374761393 + z * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x, z, s) {
  const xi = Math.floor(x),
    zi = Math.floor(z),
    fx = x - xi,
    fz = z - zi,
    u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz);
  const a = hash(xi, zi, s),
    b = hash(xi + 1, zi, s),
    c = hash(xi, zi + 1, s),
    d = hash(xi + 1, zi + 1, s);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
const fbm = (x, z, s, oct = 4) => {
  let t = 0,
    amp = 0.5,
    f = 1;
  for (let i = 0; i < oct; i++) {
    t += amp * (noise(x * f, z * f, s + i * 17) - 0.5);
    amp *= 0.5;
    f *= 2.03;
  }
  return t * 2;
};
let seed = 2024;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

// ── Cidade imperial ─────────────────────────────────────────────────────────
// Polígono da muralha (sentido horário visto de cima), centro ~(0, -166).
const WALL = [
  [-70, -80],
  [70, -80],
  [118, -114],
  [118, -218],
  [82, -252],
  [-82, -252],
  [-118, -218],
  [-118, -114],
];
const GATES = [
  { id: "sul", x: 0, z: -80, yaw: 0 },
  { id: "oeste", x: -118, z: -166, yaw: Math.PI / 2 },
  { id: "leste", x: 118, z: -166, yaw: -Math.PI / 2 },
];
const PLATEAU = 7.2;
const MOAT = [6, 15]; // faixa do fosso medida do eixo da muralha para fora
function segDist(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax,
    dz = bz - az,
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
function inside(px, pz, poly = WALL) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j];
    if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// Distância com sinal até a muralha (negativa por dentro).
function wallDist(x, z) {
  let d = Infinity;
  for (let i = 0; i < WALL.length; i++) d = Math.min(d, segDist(x, z, WALL[i], WALL[(i + 1) % WALL.length]));
  return inside(x, z) ? -d : d;
}
// Faixa da ponte (aterro) diante de cada portão.
function onCauseway(x, z) {
  for (const g of GATES) {
    const nx = Math.sin(g.yaw) === 0 ? 0 : -Math.sign(Math.sin(g.yaw)),
      nz = Math.sin(g.yaw) === 0 ? 1 : 0;
    const dx = x - g.x,
      dz = z - g.z,
      along = dx * nx + dz * nz,
      across = Math.abs(dx * nz - dz * nx);
    if (along > -2 && along < MOAT[1] + 6 && across < 5.2) return { along, across };
  }
  return null;
}

// ── Elementos do mapa ───────────────────────────────────────────────────────
const CAMP = { x: 0, z: 232 };
const PLAINS = { x: 0, z: 62, rx: 132, rz: 104 };
const VILLAGES = [
  { id: "oeste", x: -208, z: -150, nome: "Vau dos Salgueiros" },
  { id: "leste", x: 208, z: -150, nome: "Moinho Alto" },
];
// Clareiras da floresta: zonas ricas (r), tocas (b, v), ninhos (m), centro (C).
const CLEARINGS = [
  { k: "r0", x: -150, z: 150, r: 24 },
  { k: "r1", x: 162, z: 166, r: 24 },
  { k: "r2", x: -262, z: -30, r: 22 },
  { k: "b0", x: -238, z: -262, r: 20 },
  { k: "b1", x: 238, z: -262, r: 20 },
  { k: "b2", x: 262, z: 40, r: 20 },
  { k: "v0", x: -282, z: 196, r: 18 },
  { k: "v1", x: 284, z: 200, r: 18 },
  { k: "v2", x: 0, z: -296, r: 18 },
  { k: "m0", x: -176, z: -296, r: 20 },
  { k: "m1", x: 176, z: -296, r: 20 },
  { k: "m2", x: -268, z: 104, r: 20 },
  { k: "C", x: 150, z: 92, r: 22 },
  // Clareiras de passagem (sem função fixa; boas para acampamentos).
  { k: "x0", x: -96, z: 210, r: 16 },
  { k: "x1", x: 104, z: 214, r: 16 },
  { k: "x2", x: -190, z: 40, r: 16 },
  { k: "x3", x: 196, z: 28, r: 16 },
];

// Estradas: polilinhas (largura do leito em metros).
const ROADS = [
  // Estrada imperial: do acampamento ao Portão Sul, sinuosa pela planície.
  { w: 3.4, pts: [[0, 214], [6, 180], [-6, 140], [5, 100], [-4, 50], [4, 0], [0, -40], [0, -96]] },
  // Estrada do oeste: planície → floresta → povoado → Portão Oeste.
  { w: 2.8, pts: [[-4, 112], [-60, 86], [-128, 44], [-178, -10], [-206, -78], [-210, -140], [-176, -166], [-112, -166]] },
  // Estrada do leste.
  { w: 2.8, pts: [[4, 104], [64, 80], [130, 38], [182, -16], [206, -84], [210, -140], [176, -166], [112, -166]] },
  // Caminhos do acampamento às minas e ao bosque.
  { w: 2, pts: [[-14, 226], [-44, 214], [-62, 210]] },
  { w: 2, pts: [[14, 224], [44, 206], [62, 200]] },
  // Ruas da cidade: Portão Sul → palácio e eixo leste-oeste.
  { w: 3, pts: [[0, -86], [0, -186]] },
  { w: 2.6, pts: [[-112, -166], [112, -166]] },
  // Trilhas pelas clareiras.
  { w: 1.6, pts: [[-128, 44], [-150, 150], [-96, 210], [-40, 232]] },
  { w: 1.6, pts: [[130, 38], [162, 166], [104, 214], [40, 232]] },
  { w: 1.6, pts: [[-178, -10], [-262, -30]] },
  { w: 1.6, pts: [[182, -16], [262, 40]] },
];
function roadDist(x, z) {
  let best = Infinity,
    width = 0;
  for (const r of ROADS)
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const d = segDist(x, z, r.pts[i], r.pts[i + 1]) - r.w;
      if (d < best) {
        best = d;
        width = r.w;
      }
    }
  return best;
}

// ── Relevo ──────────────────────────────────────────────────────────────────
const height = new Float32Array(N * N),
  road = new Uint8Array(N * N);
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const x = i - H,
      z = j - H,
      idx = i + j * N;
    // Base ondulada; a floresta tem colinas suaves, a planície é quase plana.
    const pl = Math.hypot((x - PLAINS.x) / PLAINS.rx, (z - PLAINS.z) / PLAINS.rz);
    const hill = fbm(x / 90, z / 90, 3) * 4.2 + fbm(x / 26, z / 26, 9, 3) * 0.9;
    let h = 5.6 + hill * smooth(0.7, 1.25, pl) + fbm(x / 60, z / 60, 21) * 0.8;
    // Borda do mundo: serras arborizadas, íngremes (intransitáveis).
    const rim = Math.max(Math.abs(x), Math.abs(z));
    h += smooth(292, 318, rim) * 26;
    // Acampamento: terreno nivelado.
    const camp = Math.hypot(x - CAMP.x, (z - CAMP.z) * 0.85);
    h = h + (6.1 - h) * (1 - smooth(55, 85, camp));
    // Povoados nivelados.
    for (const v of VILLAGES) {
      const d = Math.hypot(x - v.x, z - v.z);
      h = h + (5.8 - h) * (1 - smooth(26, 44, d));
    }
    // Cidade: platô, fosso e esplanada.
    const d = wallDist(x, z);
    if (d < MOAT[0]) h = PLATEAU + fbm(x / 40, z / 40, 31) * 0.12 * smooth(0, -30, d);
    else if (d < MOAT[1]) {
      // fosso com margens de pedra (cortadas na vertical pela vista)
      const t = smooth(MOAT[0], MOAT[0] + 1.6, d) * (1 - smooth(MOAT[1] - 1.6, MOAT[1], d));
      h = PLATEAU + (-1.4 - PLATEAU) * t;
      if (d > MOAT[1] - 1.6) h = Math.min(h, 4.6);
    } else {
      // esplanada: sobe do fosso para o terreno
      const g = smooth(MOAT[1], MOAT[1] + 34, d);
      h = 4.6 + (h - 4.6) * g;
    }
    // Aterro das pontes sobre o fosso.
    const cw = onCauseway(x, z);
    if (cw) {
      const t = smooth(-2, MOAT[1] + 6, cw.along);
      const ramp = PLATEAU + (4.9 - PLATEAU) * t;
      const keep = 1 - smooth(3.4, 5.2, cw.across);
      h = h + (ramp - h) * keep;
    }
    height[idx] = h;
    // Estradas: 255 no leito, borda suave de 1,5 m.
    const rd = roadDist(x, z);
    road[idx] = rd <= 0 ? 255 : rd < 1.5 ? Math.round(255 * (1 - rd / 1.5)) : 0;
  }
// Suaviza as estradas no relevo (sem rampas de degrau).
for (let pass = 0; pass < 2; pass++)
  for (let j = 1; j < N - 1; j++)
    for (let i = 1; i < N - 1; i++) {
      const idx = i + j * N;
      if (road[idx] < 200 || height[idx] < 3) continue;
      const x = i - H,
        z = j - H;
      if (wallDist(x, z) > MOAT[0] - 1 && wallDist(x, z) < MOAT[1] + 1) continue;
      height[idx] = (height[idx] * 4 + height[idx - 1] + height[idx + 1] + height[idx - N] + height[idx + N]) / 8;
    }

// ── Reinos (papéis) ─────────────────────────────────────────────────────────
// Acampamento aliado: mesmo arranjo do Salão de Aurora na ilha, deslocado.
const dz = CAMP.z - 207.846;
const aliado = [
  ["salao", -26, 219.846, 26, 40],
  ["quartel", 23, 218.846, 20, 16],
  ["estabulo", 20, 238.846, 20, 15],
  ["ferreiro", -52, 199.846, 12, 10],
  ["casa", -12, 246.846, 8, 7],
  ["casa", -24, 246.846, 8, 7],
  ["casa", 17, 203.846, 8, 7],
  ["casa", 41, 215.846, 8, 7],
  ["casa", 40, 226.846, 8, 7],
  ["casa", -45, 208.846, 8, 7],
].map(([t, x, z, w, d]) => ({ id: "ali_" + t, x, z: +(z + dz).toFixed(3), largura: w, profundidade: d, yaw_graus: 0 }));
// Cidade imperial: o Salão do império é o palácio real (objetivo final).
const imperio = [
  ["salao", 0, -206, 34, 27],
  ["quartel", -68, -214, 22, 16],
  ["estabulo", 70, -214, 20, 15],
  ["ferreiro", -78, -128, 14, 12],
  ["casa", -40, -104, 8, 8],
  ["casa", 40, -104, 8, 8],
  ["casa", -88, -186, 8, 8],
  ["casa", 88, -186, 8, 8],
  ["casa", -36, -232, 8, 8],
  ["casa", 36, -232, 8, 8],
  ["casa", 84, -130, 8, 8],
  ["casa", -24, -142, 8, 8],
].map(([t, x, z, w, d]) => ({ id: "imp_" + t, x, z, largura: w, profundidade: d, yaw_graus: 0 }));
// Portões (sítios destrutíveis) e torres de tiro ao lado de cada portão.
const portoes = GATES.map((g) => ({ id: g.id, x: g.x, z: g.z, largura: 16, profundidade: 7, yaw: +g.yaw.toFixed(6) }));
const torres = [
  [-15, -88],
  [15, -88],
  [-110, -151],
  [-110, -181],
  [110, -151],
  [110, -181],
].map(([x, z]) => ({ x, z }));

// Pontos (mesmas chaves da ilha). Papéis: a = aliado, e = império, x = ausente.
const C = (k) => CLEARINGS.find((c) => c.k === k);
const pontos = {
  a: [CAMP.x, CAMP.z],
  e: [0, -168],
  x: [-262, 252],
  C: [C("C").x, C("C").z],
  // recursos do aliado (clareiras perto do acampamento)
  ia: [-66, 210],
  ga: [66, 200],
  fa: [-40, 284],
  wa: [48, 276],
  // recursos imperiais ficam dentro da cidade e não são usados
  ie: [-60, -240],
  ge: [60, -240],
  fe: [-60, -150],
  we: [60, -150],
  ix: [-250, 270],
  gx: [-270, 260],
  fx: [-240, 240],
  wx: [-280, 280],
};
// Zonas e tocas por setor (J, A, F ⇒ 0, 1, 2).
for (let s = 0; s < 3; s++) {
  const k = "JAF"[s];
  pontos["r" + k] = [C("r" + s).x, C("r" + s).z];
  pontos["b" + k] = [C("b" + s).x, C("b" + s).z];
  pontos["v" + k] = [C("v" + s).x, C("v" + s).z];
  pontos["m" + k] = [C("m" + s).x, C("m" + s).z];
  pontos["p" + k] = [[-300, 300, 0][s], 312];
  pontos["d" + k] = [[-300, 300, 0][s], 316];
  pontos["cl" + k] = [[-220, 220, 0][s], 290];
}

// ── Capim alto (emboscadas) ao longo das estradas ───────────────────────────
// Mesmo formato de src/groves.js: [x, z, graus, muda1?, muda2?]. A normal
// (graus) aponta para a estrada. 9 fixos + 6 alternativos + 9 de acesso.
function besideRoad(r, t, side, gap = 9) {
  const [a, b] = [r.pts[Math.floor(t)], r.pts[Math.floor(t) + 1]];
  const f = t - Math.floor(t),
    x = a[0] + (b[0] - a[0]) * f,
    z = a[1] + (b[1] - a[1]) * f;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
    nx = -(b[1] - a[1]) / len,
    nz = (b[0] - a[0]) / len;
  const px = x + nx * side * gap,
    pz = z + nz * side * gap;
  const deg = (Math.atan2(-nz * side, -nx * side) * 180) / Math.PI;
  return [+px.toFixed(2), +pz.toFixed(2), +deg.toFixed(1)];
}
const [main, west, east] = ROADS;
const capim = [
  [...besideRoad(main, 3.5, 1), [0, 0], [0, 0]],
  [...besideRoad(west, 1.5, 1), [0, 0], [0, 0]],
  [...besideRoad(east, 1.5, -1), [0, 0], [0, 0]],
  [...besideRoad(main, 5.4, -1), [0, 0], [0, 0]],
  [...besideRoad(main, 5.4, 1), [0, 0], [0, 0]],
  [...besideRoad(west, 3.4, 1), [0, 0], [0, 0]],
  [...besideRoad(east, 3.4, -1), [0, 0], [0, 0]],
  [...besideRoad(west, 4.6, -1), [0, 0], [0, 0]],
  [...besideRoad(east, 4.6, 1), [0, 0], [0, 0]],
  besideRoad(main, 2.4, 1),
  besideRoad(main, 2.4, -1),
  besideRoad(west, 2.5, -1),
  besideRoad(east, 2.5, 1),
  besideRoad(west, 5.5, 1),
  besideRoad(east, 5.5, -1),
  // acessos: 3 candidatos por papel (aliado ⇒ estrada imperial perto do acampamento)
  besideRoad(main, 0.6, 1),
  besideRoad(main, 1.2, -1),
  besideRoad(main, 1.7, 1),
  besideRoad(main, 6.3, 1),
  besideRoad(main, 6.5, -1),
  besideRoad(west, 6.4, -1),
  besideRoad(east, 6.4, 1),
  besideRoad(west, 6.6, 1),
  besideRoad(east, 6.6, -1),
];
// Mudas fixas: dois pontos ao longo de cada faixa dos 9 primeiros.
for (const c of capim.slice(0, 9)) {
  const a = (c[2] * Math.PI) / 180,
    tx = -Math.sin(a),
    tz = Math.cos(a);
  c[3] = [Math.round(c[0] + tx * 9), Math.round(c[1] + tz * 9)];
  c[4] = [Math.round(c[0] - tx * 9), Math.round(c[1] - tz * 9)];
}
// Joias: uma passagem por par (planície entre o acampamento e cada portão).
const passagens = [
  { x: -70, z: 40 },
  { x: 0, z: -30 },
  { x: 70, z: 40 },
];

// ── Floresta ────────────────────────────────────────────────────────────────
const arvores = [];
const pois = [
  ...Object.values(pontos).map(([x, z]) => ({ x, z, r: 14 })),
  ...CLEARINGS,
  ...VILLAGES.map((v) => ({ ...v, r: 40 })),
  ...capim.map(([x, z]) => ({ x, z, r: 10 })),
  ...passagens.map((p) => ({ ...p, r: 12 })),
];
for (let z = -316; z <= 316; z += 6.6)
  for (let x = -316; x <= 316; x += 6.6) {
    const px = Math.round(x + (rand() - 0.5) * 5),
      pz = Math.round(z + (rand() - 0.5) * 5);
    const idx = px + H + (pz + H) * N;
    if (height[idx] < 2 || Math.max(Math.abs(px), Math.abs(pz)) > 300) continue;
    if (roadDist(px, pz) < 3.5) continue;
    if (wallDist(px, pz) < MOAT[1] + 30 + fbm(px / 20, pz / 20, 41) * 10) continue;
    if (Math.hypot(px - CAMP.x, (pz - CAMP.z) * 0.85) < 78 + fbm(px / 25, pz / 25, 5) * 14) continue;
    const pl = Math.hypot((px - PLAINS.x) / PLAINS.rx, (pz - PLAINS.z) / PLAINS.rz) + fbm(px / 30, pz / 30, 7) * 0.25;
    if (pl < 1 && rand() > 0.025) continue; // planície: árvores esparsas
    if (pois.some((p) => Math.hypot(px - p.x, pz - p.z) < p.r + fbm(px / 9, pz / 9, 11) * 5)) continue;
    // Floresta com manchas mais ralas (bosques e campinas internas).
    if (fbm(px / 45, pz / 45, 77) > 0.42 && rand() > 0.3) continue;
    const type = fbm(px / 70, pz / 70, 13) + (rand() - 0.5) * 0.5 > 0 ? "pinheiro" : "carvalho";
    arvores.push([type, px, pz]);
  }

// ── Decoração (só vista; nada disso bloqueia além do que o mundo reservar) ──
// A cidade recebe casas, catedral, cúpula, torre de menagem, mercado, jardins.
const decor = [
  { tipo: "menagem", x: 0, z: -236, yaw: 0 },
  { tipo: "catedral", x: -46, z: -176, yaw: Math.PI / 2 },
  { tipo: "basilica", x: 50, z: -176, yaw: -Math.PI / 2 },
  { tipo: "mercado", x: 0, z: -122, yaw: 0 },
  { tipo: "fonte", x: 0, z: -150, yaw: 0 },
  { tipo: "jardim", x: -40, z: -206, yaw: 0 },
  { tipo: "jardim", x: 40, z: -206, yaw: 0 },
];
// Quarteirões de casas (casa_menor/casa_torre/oficina), sem cobrir ruas e sítios.
const taken = [...imperio, ...portoes].map((l) => ({ x: l.x, z: l.z, r: Math.hypot(l.largura, l.profundidade) / 2 + 3 }));
for (const d of decor) taken.push({ x: d.x, z: d.z, r: d.tipo === "fonte" ? 6 : d.tipo === "mercado" ? 18 : d.tipo === "jardim" ? 13 : 20 });
const houseKinds = ["casa_menor", "casa_torre", "casa_menor", "oficina", "casa_menor", "casa_torre", "estabulo_v"];
let hk = 0;
for (let z = -244; z <= -88; z += 9)
  for (let x = -110; x <= 110; x += 9) {
    const px = x + (rand() - 0.5) * 2,
      pz = z + (rand() - 0.5) * 2;
    if (wallDist(px, pz) > -9) continue;
    if (roadDist(px, pz) < 4.5) continue;
    if (taken.some((t) => Math.hypot(px - t.x, pz - t.z) < t.r + 4)) continue;
    if (Math.abs(px) < 10 && pz > -150) continue;
    if (rand() < 0.22) continue; // pátios e quintais
    const tipo = houseKinds[hk++ % houseKinds.length];
    // fachada para a rua mais próxima
    const yaw = Math.abs(pz + 166) < Math.abs(px) * 0.6 ? (pz < -166 ? 0 : Math.PI) : px < 0 ? Math.PI / 2 : -Math.PI / 2;
    decor.push({ tipo, x: +px.toFixed(1), z: +pz.toFixed(1), yaw: +yaw.toFixed(4) });
    taken.push({ x: px, z: pz, r: 4.2 });
  }
// Povoados exteriores: casas, oficina, estábulo, carroças.
for (const v of VILLAGES) {
  const ring = [
    ["casa_menor", -14, -10],
    ["casa_menor", 14, -12],
    ["oficina", -16, 12],
    ["casa_torre", 16, 12],
    ["estabulo_v", 0, 22],
    ["casa_menor", 0, -22],
    ["carroca", 6, 2],
    ["poco", -4, -2],
  ];
  for (const [tipo, dx, dz] of ring)
    decor.push({ tipo, x: v.x + dx, z: v.z + dz, yaw: Math.atan2(-dx, -dz), povoado: v.id });
}
// Muralha: trechos de 6 m ao longo do polígono, torres redondas nos cantos e a
// cada ~36 m (como o Castelo de la Mota), e vão nos portões.
const muralha = { pontos: WALL, espessura: 3.6, altura: 10, fosso: MOAT, plato: PLATEAU };

const mapa = {
  versao: 1,
  capitulo: 2,
  nome: "Império de Valdória",
  grade: { lado: N, passo_m: 1, origem_xz: [-H, -H], nivel_mar: 0 },
  papeis: {
    aliado: { lotes: aliado },
    imperio: { lotes: imperio, recursos: false },
    ausente: { lotes: [], recursos: false, ausente: true },
  },
  pontos_xz: pontos,
  muralha,
  portoes,
  torres,
  povoados: VILLAGES,
  clareiras: CLEARINGS,
  capim,
  passagens,
  decor,
  arvores,
  legenda: {
    a: "acampamento aliado",
    e: "cidade imperial",
    x: "reino ausente",
    portoes: "sítios destrutíveis do império",
    decor: "só vista",
  },
};
fs.writeFileSync(new URL("mapa.json", out), JSON.stringify(mapa));
fs.writeFileSync(new URL("alturas.f32.bin", out), Buffer.from(height.buffer));
fs.writeFileSync(new URL("estradas.u8.bin", out), Buffer.from(road.buffer));
console.log(
  "Valdória:",
  arvores.length,
  "árvores,",
  decor.length,
  "peças de decoração,",
  capim.length,
  "faixas de capim",
);
