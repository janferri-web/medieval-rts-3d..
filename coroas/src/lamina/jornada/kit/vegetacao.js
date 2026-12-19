// Lâmina · Jornada — kit de vegetação (floresta do Japão feudal fictício).
//
// Tudo o que se repete é InstancedMesh. Cada espécie é construída uma vez por variante (geometria
// procedural leve, com cor de vértice como oclusão) e reaproveitada por todas as instâncias.
// Folhagem = cartões com alpha-test agrupados em tufos com normais "esféricas" (volume na luz) e um
// pouco de translucidez contra o sol. O vento é feito no vertex shader (MeshStandardMaterial via
// onBeforeCompile; a sombra usa um MeshDepthMaterial com o mesmo patch, então a sombra balança junto).
//
// Texturas: casca de sugi/pinheiro/bordo, colmo de bambu, musgo e o atlas de folhagem (4×4 células)
// são geradas em canvas na carga; a rocha usa terrain_rock_albedo (triplanar) e o atlas pronto
// foliage_atlas fornece algumas flores silvestres.
//
// API: loadVegetation, createFlora, createFallingLeaves, createGroundCover, WIND, FLORA_KINDS.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = import.meta.env?.BASE_URL ?? './';
const asset = (p) => (typeof window !== 'undefined' && window.assetPath?.(p)) || p;

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const UP = new V3(0, 1, 0);

/** Vento padrão: direção (x, z) e intensidade (1 = brisa de floresta; 2–3 = ventania). */
export const WIND = { dir: [0.8, 0.6], strength: 1 };

// ---------------------------------------------------------------------------------------- ruído
function mulberry(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hi(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const hash2 = (x, z, s = 0) => hi(Math.floor(x * 7.31) | 0, Math.floor(z * 5.17) | 0, s + 11);
const sm = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** ruído de valor 2D periódico (px, py) — para texturas que repetem sem emenda */
function vnoise(x, y, px, py, s) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = sm(x - ix), fy = sm(y - iy);
  const x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py;
  const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  return lerp(lerp(hi(x0, y0, s), hi(x1, y0, s), fx), lerp(hi(x0, y1, s), hi(x1, y1, s), fx), fy);
}
function fbm(x, y, px, py, s, oct = 4) {
  let a = 0.5, sum = 0, n = 0;
  for (let o = 0; o < oct; o++) {
    sum += a * vnoise(x, y, px, py, s + o * 31);
    n += a;
    x *= 2; y *= 2; px *= 2; py *= 2; a *= 0.5;
  }
  return sum / n;
}
function vnoise3(x, y, z, s) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = sm(x - ix), fy = sm(y - iy), fz = sm(z - iz);
  const h = (a, b, c) => hi(a + Math.imul(c, 19349663), b, s);
  const l = (zz) => lerp(lerp(h(ix, iy, zz), h(ix + 1, iy, zz), fx), lerp(h(ix, iy + 1, zz), h(ix + 1, iy + 1, zz), fx), fy);
  return lerp(l(iz), l(iz + 1), fz);
}
const fbm3 = (x, y, z, s, oct = 3) => {
  let a = 0.5, sum = 0, n = 0;
  for (let o = 0; o < oct; o++) { sum += a * vnoise3(x, y, z, s + o * 7); n += a; x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return sum / n;
};
function randUnit(R, out = new V3()) {
  const z = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - z * z);
  return out.set(r * Math.cos(a), z, r * Math.sin(a));
}

// ---------------------------------------------------------------------------------- geometria
/** Acumulador de vértices: posição, normal, uv, cor (oclusão/tom) e aWind (curvatura, tremor). */
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.w = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(p, n, u, v, c, w) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.c.push(c[0], c[1], c[2]);
    this.w.push(w[0], w[1]);
    return this.count - 1;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(this.w, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
const ONE = [1, 1, 1], NOWIND = [0, 0];

/**
 * Tubo afinado ao longo de uma polilinha (troncos, raízes, galhos, colmos, toras).
 * path: [{ p: V3, r }]; o: { radial, uRep, vLen (m por repetição v), rfn(t, ang, p) multiplica o
 * raio, col(p, t, ang) -> rgb, wind(p, t) -> [curvatura, tremor], cap }
 */
function tube(G, path, o) {
  const radial = o.radial ?? 6, n = path.length;
  const T = [], N = [], B = [];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)].p, b = path[Math.min(n - 1, i + 1)].p;
    T.push(new V3().subVectors(b, a).normalize());
  }
  const ref = Math.abs(T[0].y) < 0.9 ? new V3(0, 1, 0) : new V3(1, 0, 0);
  N[0] = new V3().crossVectors(ref, T[0]).normalize();
  B[0] = new V3().crossVectors(T[0], N[0]);
  for (let i = 1; i < n; i++) {
    const nn = N[i - 1].clone().addScaledVector(T[i], -N[i - 1].dot(T[i]));
    if (nn.lengthSq() < 1e-8) nn.copy(N[i - 1]);
    N[i] = nn.normalize();
    B[i] = new V3().crossVectors(T[i], N[i]);
  }
  const start = G.count;
  let s = 0;
  const dir = new V3(), pos = new V3(), nor = new V3();
  for (let i = 0; i < n; i++) {
    if (i) s += path[i].p.distanceTo(path[i - 1].p);
    const t = i / (n - 1);
    const pr = path[Math.max(0, i - 1)], nx = path[Math.min(n - 1, i + 1)];
    const ds = pr.p.distanceTo(nx.p) || 1;
    const slope = (pr.r - nx.r) / ds;
    const w = o.wind ? o.wind(path[i].p, t) : NOWIND;
    for (let k = 0; k <= radial; k++) {
      const ang = (k / radial) * TAU;
      dir.copy(N[i]).multiplyScalar(Math.cos(ang)).addScaledVector(B[i], Math.sin(ang));
      const rr = path[i].r * (o.rfn ? o.rfn(t, ang, path[i].p) : 1);
      pos.copy(path[i].p).addScaledVector(dir, rr);
      nor.copy(dir).addScaledVector(T[i], slope).normalize();
      G.v(pos, nor, (k / radial) * (o.uRep ?? 1), s / (o.vLen ?? 1), o.col ? o.col(pos, t, ang) : ONE, w);
    }
  }
  const row = radial + 1;
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < radial; k++) {
      const a = start + i * row + k, b = a + row;
      G.i.push(a, a + 1, b, a + 1, b + 1, b); // faces para fora
    }
  if (o.cap) {
    const last = path[n - 1];
    const c = G.v(last.p, T[n - 1], 0.5, s / (o.vLen ?? 1), o.capCol ?? (o.col ? o.col(last.p, 1, 0) : ONE), o.wind ? o.wind(last.p, 1) : NOWIND);
    for (let k = 0; k < radial; k++) {
      const a = start + (n - 1) * row + k;
      G.i.push(a, a + 1, c);
    }
  }
}

/**
 * Cartão (quad, opcionalmente subdividido e curvado).
 * o: { c, ax, ay (unitários), w, h, rect [u0,v0,u1,v1], bottom (âncora na base), segs, curl (V3
 *      somado × f²), nrm(pos, fy) -> V3, col(pos, fx, fy) -> rgb, wind(pos, fy) -> [b, f] }
 */
const _cp = new V3(), _cn = new V3();
function card(G, o) {
  const segs = o.segs ?? 1, start = G.count;
  const [u0, v0, u1, v1] = o.rect;
  for (let r = 0; r <= segs; r++) {
    const f = r / segs, y = o.bottom ? f : f - 0.5;
    for (let k = 0; k < 2; k++) {
      const x = k - 0.5;
      _cp.copy(o.c).addScaledVector(o.ax, x * o.w).addScaledVector(o.ay, y * o.h);
      if (o.curl) _cp.addScaledVector(o.curl, f * f);
      const nn = o.nrm ? o.nrm(_cp, f) : _cn.crossVectors(o.ax, o.ay).normalize();
      G.v(_cp, nn, k ? u1 : u0, lerp(v0, v1, f), o.col ? o.col(_cp, k, f) : ONE, o.wind ? o.wind(_cp, f) : NOWIND);
    }
  }
  for (let r = 0; r < segs; r++) {
    const a = start + r * 2;
    G.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
}

/**
 * Tufo de folhagem: n cartões centrados em c, orientações aleatórias puxadas para cima por `flat`,
 * normais esféricas (c → vértice) misturadas com `out` (direção para fora da copa).
 */
function clump(G, R, o) {
  const { c, size } = o;
  const out = o.out ?? UP;
  const ax = new V3(), ay = new V3(), nd = new V3(), off = new V3(), tmp = new V3();
  const base = o.shade ?? 1;
  for (let k = 0; k < o.n; k++) {
    randUnit(R, nd);
    nd.y = Math.abs(nd.y);
    nd.lerp(UP, o.flat ?? 0.3).normalize();
    tmp.set(R() - 0.5, R() - 0.5, R() - 0.5);
    ax.crossVectors(nd, tmp).normalize();
    if (ax.lengthSq() < 0.1) ax.set(1, 0, 0);
    ay.crossVectors(nd, ax).normalize();
    const cc = c.clone().add(randUnit(R, off).multiplyScalar(size * (o.spread ?? 0.2)));
    const sz = size * (0.8 + R() * 0.35);
    const rect = typeof o.rect === 'function' ? o.rect(R) : o.rect;
    const wb = o.bend ?? 0;
    card(G, {
      c: cc, ax, ay, w: sz, h: sz * (o.aspect ?? 1), rect,
      nrm: (p) => {
        tmp.subVectors(p, c).divideScalar(size).multiplyScalar(0.9).addScaledVector(out, 0.55).addScaledVector(UP, 0.35);
        return tmp.normalize();
      },
      col: (p) => {
        // oclusão: fundo do tufo e miolo mais escuros
        const dy = (p.y - c.y) / size;
        const a = base * clamp01(0.72 + dy * 0.45 + (o.aoOut ? o.aoOut(p) : 0));
        return [a, a, a * 0.97];
      },
      wind: (p) => [wb + (o.bendSlope ?? 0) * p.distanceTo(c), 1],
    });
  }
}

// ---------------------------------------------------------------------------------- texturas
const S = 512; // célula do atlas procedural
const CELLS = {
  sugi: [0, 0], pine: [1, 0], broad: [2, 0], bamboo: [3, 0],
  mapleG: [0, 1], mapleR: [1, 1], mapleY: [2, 1], fern: [3, 1],
  grass: [0, 2], susuki: [1, 2], rice: [2, 2], leaves: [3, 2],
  azalea: [0, 3], flowers: [1, 3], reeds: [2, 3], mossPatch: [3, 3],
};
/** retângulo UV de uma célula; sub = [x0, y0, x1, y1] em frações da célula (y de cima para baixo) */
function cellRect(name, sub = [0, 0, 1, 1]) {
  const [i, j] = CELLS[name];
  const px = 1.5 / (S * 4);
  const u0 = (i + sub[0]) / 4 + px, u1 = (i + sub[2]) / 4 - px;
  const vTop = 1 - (j + sub[1]) / 4 - px, vBot = 1 - (j + sub[3]) / 4 + px;
  return [u0, vBot, u1, vTop];
}
const rgb = (c, k = 1) => `rgb(${Math.round(Math.min(255, c[0] * k))},${Math.round(Math.min(255, c[1] * k))},${Math.round(Math.min(255, c[2] * k))})`;
const jit = (R, c, a = 0.12) => {
  const k = 1 + (R() - 0.5) * 2 * a;
  return [c[0] * k * (1 + (R() - 0.5) * a * 0.5), c[1] * k, c[2] * k * (1 + (R() - 0.5) * a * 0.5)];
};
const pickc = (R, arr) => arr[Math.floor(R() * arr.length)];
function makeCanvas(w, h) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// --- desenhos de folhagem (cada um numa célula S×S, origem no canto superior esquerdo)
function drawSugi(ctx, R) {
  // sugi: massa granulada de raminhos curtos (cordões de agulhas em espiral), sem estrutura radial;
  // pontas mais claras em cima, miolo escuro embaixo, borda rasgada
  const cx = S / 2, cy = S / 2;
  const tones = [[22, 34, 18], [30, 46, 23], [40, 58, 28], [52, 72, 34], [72, 90, 44]];
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 5; pass++) {
    const n = [120, 160, 170, 140, 70][pass];
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, rr = Math.pow(R(), 0.6) * S * (0.42 - pass * 0.015);
      let x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.9 - pass * 4;
      let d = a + (R() - 0.5) * 2.6;
      const len = S * (0.04 + R() * 0.07), steps = 6, curve = (R() - 0.5) * 0.4;
      const lit = clamp01(pass / 4 * 0.7 + (cy - y) / S * 0.6 + 0.15);
      const col = jit(R, tones[Math.min(4, Math.floor(lit * 5))], 0.14);
      ctx.strokeStyle = rgb(col, 0.75);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y);
      const pts = [];
      for (let k = 0; k < steps; k++) {
        x += (Math.cos(d) * len) / steps; y += (Math.sin(d) * len) / steps; d += curve;
        if (Math.hypot(x - cx, (y - cy) / 0.9) > S * 0.47) break;
        ctx.lineTo(x, y); pts.push([x, y, d, k / steps]);
      }
      ctx.stroke();
      ctx.strokeStyle = rgb(col);
      for (const [px, py, pd, f] of pts) {
        const nl = (6 + R() * 5) * (1 - f * 0.4);
        ctx.lineWidth = 2.2 - f;
        for (const side of [-1, 1]) {
          const aa = pd + side * (0.7 + R() * 0.4);
          ctx.beginPath(); ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px + Math.cos(aa) * nl * 0.6, py + Math.sin(aa) * nl * 0.6, px + Math.cos(aa + 0.35 * side) * nl, py + Math.sin(aa + 0.35 * side) * nl);
          ctx.stroke();
        }
      }
    }
  }
}
function drawPine(ctx, R) {
  const cx = S / 2, cy = S / 2;
  ctx.lineCap = 'round';
  const tones = [[26, 40, 26], [38, 56, 34], [52, 72, 42], [70, 90, 52]];
  for (let pass = 0; pass < 4; pass++) {
    const n = [26, 32, 30, 18][pass];
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, rr = Math.sqrt(R()) * S * 0.3;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.75 + (3 - pass) * 8;
      // galhinho
      ctx.strokeStyle = 'rgb(70,52,38)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y + 18); ctx.lineTo(x + (cx - x) * 0.25, y + 30); ctx.stroke();
      const up = -Math.PI / 2 + (R() - 0.5) * 0.9;
      const col = jit(R, tones[pass], 0.12);
      ctx.strokeStyle = rgb(col); ctx.lineWidth = 1.7;
      for (let k = 0; k < 34; k++) {
        const aa = up + (R() - 0.5) * 2.6;
        const l = 38 + R() * 42;
        ctx.beginPath(); ctx.moveTo(x, y + 14);
        ctx.quadraticCurveTo(x + Math.cos(aa) * l * 0.5, y + 14 + Math.sin(aa) * l * 0.5, x + Math.cos(aa + 0.15) * l, y + 14 + Math.sin(aa + 0.15) * l);
        ctx.stroke();
      }
    }
  }
}
function leafEllipse(ctx, x, y, a, l, w, fill, rib) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(w, l * 0.45, 0, l);
  ctx.quadraticCurveTo(-w, l * 0.45, 0, 0);
  ctx.fill();
  if (rib) { ctx.strokeStyle = rib; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(0, l * 0.85); ctx.stroke(); }
  ctx.restore();
}
function drawBroad(ctx, R, small = false, flowers = null) {
  const cx = S / 2, cy = S / 2;
  const tones = [[30, 44, 22], [40, 58, 28], [52, 72, 34], [66, 86, 42]];
  ctx.strokeStyle = 'rgb(60,46,34)'; ctx.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    const a = R() * TAU; ctx.beginPath(); ctx.moveTo(cx, cy + 20);
    ctx.lineTo(cx + Math.cos(a) * S * 0.35, cy + Math.sin(a) * S * 0.3); ctx.stroke();
  }
  const n = small ? 520 : 300;
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const a = R() * TAU, rr = Math.pow(R(), 0.6) * S * 0.43;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.85;
    const lit = clamp01(f * 0.8 + (cy - y) / S * 0.5 + 0.2);
    const tone = tones[Math.min(3, Math.floor(lit * 4))];
    const l = small ? 18 + R() * 12 : 28 + R() * 18;
    leafEllipse(ctx, x, y, R() * TAU, l, l * 0.42, rgb(jit(R, tone, 0.12)), small ? null : rgb(tone, 1.5));
  }
  if (flowers) {
    for (let i = 0; i < 90; i++) {
      const a = R() * TAU, rr = Math.pow(R(), 0.5) * S * 0.4;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.85;
      const c = jit(R, pickc(R, flowers), 0.1);
      const r = 9 + R() * 7, rot = R() * TAU;
      for (let p = 0; p < 5; p++) {
        const pa = rot + (p / 5) * TAU;
        ctx.fillStyle = rgb(c, 0.9 + R() * 0.2);
        ctx.beginPath(); ctx.ellipse(x + Math.cos(pa) * r * 0.55, y + Math.sin(pa) * r * 0.55, r * 0.55, r * 0.38, pa, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = rgb(c, 0.6); ctx.beginPath(); ctx.arc(x, y, 2.5, 0, TAU); ctx.fill();
    }
  }
}
function drawBamboo(ctx, R) {
  // ramos que pendem do topo da célula com leques de folhas lanceoladas
  const ox = S / 2, oy = S * 0.05;
  ctx.lineCap = 'round';
  const tones = [[58, 80, 34], [74, 96, 42], [92, 112, 52], [110, 124, 62]];
  for (let tw = 0; tw < 7; tw++) {
    const a = Math.PI / 2 + (tw / 6 - 0.5) * 2.1 + (R() - 0.5) * 0.2;
    const L = S * (0.3 + R() * 0.25);
    let x = ox, y = oy;
    ctx.strokeStyle = 'rgb(96,98,60)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(x, y);
    const pts = [];
    for (let s = 1; s <= 6; s++) {
      const f = s / 6;
      x = ox + Math.cos(a) * L * f; y = oy + Math.sin(a) * L * f + f * f * 30;
      ctx.lineTo(x, y); pts.push([x, y, f]);
    }
    ctx.stroke();
    for (const [px, py, f] of pts) {
      if (f < 0.3) continue;
      const nl = 3 + Math.floor(R() * 4);
      for (let k = 0; k < nl; k++) {
        const la = a - Math.PI / 2 + (R() - 0.5) * 1.6 + 0.2;
        const l = 70 + R() * 55, w = 9 + R() * 6;
        const tone = jit(R, pickc(R, tones), 0.12);
        ctx.save(); ctx.translate(px, py); ctx.rotate(la);
        ctx.fillStyle = rgb(tone);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(w, l * 0.25, w * 0.6, l * 0.7, 0, l);
        ctx.bezierCurveTo(-w * 0.5, l * 0.7, -w, l * 0.25, 0, 0);
        ctx.fill();
        ctx.strokeStyle = rgb(tone, 1.35); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, l * 0.9); ctx.stroke();
        if (R() < 0.2) { ctx.fillStyle = 'rgb(150,138,84)'; ctx.beginPath(); ctx.moveTo(-2, l * 0.82); ctx.lineTo(2, l * 0.82); ctx.lineTo(0, l); ctx.fill(); }
        ctx.restore();
      }
    }
  }
}
/** folha palmada de bordo japonês (5–7 lóbulos pontudos) com pecíolo; desenhada em (0,0) */
function maplePath(ctx, size, lobes = 7) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const half = (lobes - 1) / 2;
  for (let i = 0; i < lobes; i++) {
    const a = -0.82 * Math.PI + (1.64 * Math.PI * i) / (lobes - 1);
    const L = size * (0.5 + 0.5 * Math.pow(1 - Math.abs(i - half) / half, 0.6));
    const sa = a - (0.82 * Math.PI) / (lobes - 1);
    if (i) ctx.lineTo(Math.sin(sa) * size * 0.3, -Math.cos(sa) * size * 0.3);
    ctx.lineTo(Math.sin(a - 0.24) * L * 0.6, -Math.cos(a - 0.24) * L * 0.6);
    ctx.lineTo(Math.sin(a) * L, -Math.cos(a) * L);
    ctx.lineTo(Math.sin(a + 0.24) * L * 0.6, -Math.cos(a + 0.24) * L * 0.6);
  }
  ctx.closePath();
}
function drawMaple(ctx, R, palette) {
  const cx = S / 2, cy = S / 2;
  ctx.strokeStyle = 'rgb(58,40,32)'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 12; i++) {
    const a = R() * TAU; ctx.beginPath(); ctx.moveTo(cx, cy + 30);
    ctx.quadraticCurveTo(cx + Math.cos(a) * S * 0.15, cy + Math.sin(a) * S * 0.1, cx + Math.cos(a) * S * 0.38, cy + Math.sin(a) * S * 0.3); ctx.stroke();
  }
  const n = 1100;
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const a = R() * TAU, rr = Math.pow(R(), 0.6) * S * 0.44;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.8;
    if (R() < 0.12 && rr > S * 0.33) continue; // bordas recortadas
    const shade = 0.55 + 0.5 * f + (cy - y) / S * 0.3;
    const c = jit(R, pickc(R, palette), 0.1);
    ctx.save(); ctx.translate(x, y); ctx.rotate(R() * TAU);
    ctx.fillStyle = rgb(c, shade);
    maplePath(ctx, 10 + R() * 7, R() < 0.3 ? 5 : 7); ctx.fill();
    ctx.restore();
  }
}
function drawFern(ctx, R) {
  // fronde pinada, base no meio do rodapé da célula, ápice no topo
  const tones = [[58, 84, 34], [72, 98, 40], [88, 112, 46], [104, 122, 54]];
  const x0 = S / 2, y0 = S - 4, top = S * 0.03;
  const n = 30;
  const bend = (R() - 0.5) * 20;
  const at = (f) => [x0 + Math.sin(f * Math.PI) * bend, y0 - (y0 - top) * f];
  ctx.lineCap = 'round';
  for (let i = 2; i < n; i++) {
    const f = i / n;
    const [x, y] = at(f);
    const len = S * 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.95)), 0.8) * (1 - f * 0.35);
    for (const side of [-1, 1]) {
      const a = side * (Math.PI / 2 - 0.35 - f * 0.25);
      const tone = jit(R, tones[Math.min(3, Math.floor(R() * 2 + f * 2))], 0.08);
      // pínulas ao longo da pina
      const np = Math.max(3, Math.floor(len / 9));
      for (let k = 0; k < np; k++) {
        const g = k / np;
        const px = x + Math.sin(a) * len * g, py = y - Math.cos(a) * len * g + g * g * 10;
        const pl = (12 - g * 7) * (1 - f * 0.4) + 3;
        for (const s2 of [-1, 1]) leafEllipse(ctx, px, py, a + s2 * 1.25 + Math.PI, pl, pl * 0.4, rgb(tone));
      }
      ctx.strokeStyle = rgb(tone, 0.8); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len + 10); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgb(88,92,46)'; ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) { const [x, y] = at(i / n); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke();
}
function blade(ctx, x, y, a, len, w, droop, fill) {
  // folha de capim: base em (x,y), cresce no ângulo a (0 = para cima), ponta cai `droop`
  const tx = x + Math.sin(a) * len + Math.sign(a || 1) * droop * 0.6, ty = y - Math.cos(a) * len + droop;
  const mx = x + Math.sin(a) * len * 0.55, my = y - Math.cos(a) * len * 0.6;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(mx - w * 0.35, my, tx, ty);
  ctx.quadraticCurveTo(mx + w * 0.35, my, x + w / 2, y);
  ctx.fill();
}
function drawGrass(ctx, R) {
  const tones = [[74, 96, 42], [88, 112, 48], [102, 122, 56], [118, 130, 64], [148, 140, 90]];
  for (let i = 0; i < 80; i++) {
    const x = S / 2 + (R() - 0.5) * S * 0.5, a = (R() - 0.5) * 1.3;
    const len = S * (0.45 + R() * 0.5);
    const tone = R() < 0.12 ? tones[4] : tones[Math.floor(R() * 4)];
    blade(ctx, x, S, a, len, 6 + R() * 5, Math.abs(a) * len * 0.35, rgb(jit(R, tone, 0.1), 0.85 + i / 80 * 0.3));
  }
}
function drawSusuki(ctx, R) {
  const tones = [[70, 88, 42], [88, 100, 50], [112, 112, 64], [138, 128, 82]];
  for (let i = 0; i < 46; i++) {
    const x = S / 2 + (R() - 0.5) * S * 0.18, a = (R() - 0.5) * 1.5;
    const len = S * (0.45 + R() * 0.4);
    blade(ctx, x, S, a, len, 7 + R() * 4, Math.abs(a) * len * 0.6 + 20, rgb(jit(R, pickc(R, tones), 0.1), 0.8 + (i / 46) * 0.3));
  }
  ctx.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const bx = S / 2 + (R() - 0.5) * S * 0.12, a = (R() - 0.5) * 0.7;
    const len = S * (0.78 + R() * 0.18);
    const tx = bx + Math.sin(a) * len, ty = S - Math.cos(a) * len;
    ctx.strokeStyle = 'rgb(140,128,92)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, S); ctx.quadraticCurveTo(bx + Math.sin(a) * len * 0.5, S - len * 0.55, tx, ty); ctx.stroke();
    // pluma: espiguetas finas e sedosas que pendem do topo
    const side = a >= 0 ? 1 : -1;
    for (let h = 0; h < 16; h++) {
      const sa = side * (0.15 + R() * 0.9);
      const l = 45 + R() * 45;
      const c = R() < 0.35 ? [138, 116, 106] : [150, 140, 122];
      ctx.strokeStyle = rgb(jit(R, c, 0.06)); ctx.lineWidth = 1.6;
      const sx = tx, sy = ty + R() * 12;
      const ex = sx + Math.sin(sa) * l * 0.55, ey = sy + l;
      ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + Math.sin(sa) * l * 0.5, sy + l * 0.2, ex, ey); ctx.stroke();
      ctx.fillStyle = rgb(c, 1.05);
      for (let q = 0; q < 6; q++) { const f = 0.3 + q * 0.12; ctx.beginPath(); ctx.arc(lerp(sx, ex, f) + (R() - 0.5) * 4, lerp(sy, ey, f), 1.8, 0, TAU); ctx.fill(); }
    }
  }
}
function drawRice(ctx, R) {
  const tones = [[184, 160, 103], [154, 131, 80], [201, 180, 126], [124, 106, 64], [140, 128, 78]];
  for (let i = 0; i < 60; i++) {
    const x = S / 2 + (R() - 0.5) * S * 0.2, a = (R() - 0.5) * 1.3;
    const len = S * (0.25 + R() * 0.55);
    blade(ctx, x, S, a, len, 5 + R() * 4, Math.abs(a) * len * 0.8 + (R() < 0.3 ? 60 : 0), rgb(jit(R, pickc(R, tones), 0.08)));
  }
  for (let k = 0; k < 5; k++) {
    const bx = S / 2 + (R() - 0.5) * 60, side = R() < 0.5 ? -1 : 1;
    const tx = bx + side * (20 + R() * 30), ty = S * (0.32 + R() * 0.2);
    ctx.strokeStyle = 'rgb(150,128,78)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, S); ctx.quadraticCurveTo(bx, ty, tx, ty); ctx.stroke();
    // panícula curvada para baixo
    for (let g = 0; g < 14; g++) {
      const f = g / 13, x = tx + side * Math.sin(f * 1.4) * 55, y = ty + (1 - Math.cos(f * 1.4)) * 70;
      ctx.fillStyle = rgb(jit(R, [180, 154, 96], 0.08));
      ctx.beginPath(); ctx.ellipse(x + (R() - 0.5) * 6, y, 3, 5.5, side * (0.3 + f), 0, TAU); ctx.fill();
    }
  }
}
function drawLeafSprites(ctx, R) {
  const pals = [[[150, 30, 22], [170, 44, 26]], [[196, 92, 30], [210, 110, 36]], [[214, 168, 52], [200, 150, 40]], [[74, 104, 40], [90, 118, 46]]];
  for (let q = 0; q < 4; q++) {
    const x = (q % 2) * (S / 2) + S / 4, y = Math.floor(q / 2) * (S / 2) + S / 4;
    ctx.save(); ctx.translate(x, y + S * 0.08);
    ctx.fillStyle = rgb(pickc(R, pals[q]));
    maplePath(ctx, S * 0.2, 7); ctx.fill();
    ctx.strokeStyle = rgb(pals[q][0], 0.7); ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const a = -0.82 * Math.PI + (1.64 * Math.PI * i) / 6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(a) * S * 0.15, -Math.cos(a) * S * 0.15); ctx.stroke();
    }
    ctx.restore();
  }
}
function drawFlowers(ctx, R) {
  // três colunas: brancas (margaridas), roxas (kikyō), amarelas (ominaeshi)
  const cols = [{ c: [232, 228, 220], eye: [210, 170, 50], r: 7 }, { c: [104, 82, 156], eye: [70, 60, 120], r: 9 }, { c: [214, 182, 58], eye: [180, 150, 40], r: 3 }];
  for (let k = 0; k < 3; k++) {
    const x0 = (k + 0.5) * (S / 3);
    for (let i = 0; i < 9; i++) {
      const bx = x0 + (R() - 0.5) * 50, a = (R() - 0.5) * 0.5, len = S * (0.45 + R() * 0.45);
      const tx = bx + Math.sin(a) * len, ty = S - Math.cos(a) * len;
      ctx.strokeStyle = 'rgb(70,94,40)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(bx, S); ctx.quadraticCurveTo(bx, S - len * 0.5, tx, ty); ctx.stroke();
      for (let l = 0; l < 4; l++) {
        const f = 0.2 + l * 0.17;
        leafEllipse(ctx, lerp(bx, tx, f), lerp(S, ty, f), (l % 2 ? 1 : -1) * 2.1, 22, 7, 'rgb(64,88,38)');
      }
      const { c, eye, r } = cols[k];
      if (k === 2) {
        for (let d = 0; d < 26; d++) {
          ctx.fillStyle = rgb(jit(R, c, 0.1));
          ctx.beginPath(); ctx.arc(tx + (R() - 0.5) * 30, ty + (R() - 0.5) * 12, r + R() * 2, 0, TAU); ctx.fill();
        }
      } else {
        const np = k ? 5 : 12;
        for (let p = 0; p < np; p++) {
          const pa = (p / np) * TAU;
          ctx.fillStyle = rgb(jit(R, c, 0.06));
          ctx.beginPath(); ctx.ellipse(tx + Math.cos(pa) * r, ty + Math.sin(pa) * r * 0.8, r * (k ? 0.9 : 0.8), r * 0.38, pa, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = rgb(eye); ctx.beginPath(); ctx.arc(tx, ty, r * 0.45, 0, TAU); ctx.fill();
      }
    }
  }
}
function drawReeds(ctx, R) {
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const bx = S / 2 + (R() - 0.5) * S * 0.3, a = (R() - 0.5) * 0.25, len = S * (0.7 + R() * 0.27);
    const tx = bx + Math.sin(a) * len, ty = S - Math.cos(a) * len;
    ctx.strokeStyle = rgb(jit(R, [110, 112, 66], 0.12)); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(bx, S); ctx.lineTo(tx, ty); ctx.stroke();
    for (let l = 0; l < 4; l++) {
      const f = 0.2 + l * 0.17, side = l % 2 ? 1 : -1;
      const sx = lerp(bx, tx, f), sy = lerp(S, ty, f);
      blade(ctx, sx, sy, side * (0.6 + R() * 0.5), 90 + R() * 60, 7, 30 + R() * 30, rgb(jit(R, [92, 108, 54], 0.15)));
    }
    if (R() < 0.7) {
      for (let h = 0; h < 16; h++) {
        ctx.strokeStyle = rgb(jit(R, [112, 86, 72], 0.1)); ctx.lineWidth = 2;
        const f = h / 16;
        ctx.beginPath(); ctx.moveTo(tx, ty + f * 50); ctx.lineTo(tx + 12 + R() * 10, ty + f * 50 + 18); ctx.stroke();
      }
    }
  }
}
function mossColor(n, sp) {
  // n: ruído baixo (manchas), sp: grão
  const a = [38, 54, 20], b = [96, 112, 40], c = [122, 128, 58];
  const t = clamp01(n * 1.3 - 0.15);
  let r = lerp(a[0], b[0], t), g = lerp(a[1], b[1], t), bb = lerp(a[2], b[2], t);
  const k = 0.72 + sp * 0.5;
  if (sp > 0.82) { r = lerp(r, c[0], 0.6); g = lerp(g, c[1], 0.6); bb = lerp(bb, c[2], 0.6); }
  return [r * k, g * k, bb * k];
}
function drawMossPatch(ctx, ox, oy) {
  const img = ctx.getImageData(ox, oy, S, S), d = img.data;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const nx = x / S - 0.5, ny = y / S - 0.5, r = Math.hypot(nx, ny) / 0.47;
      const n = fbm(x / 64, y / 64, 64, 64, 77, 4);
      const keep = n - r * r * 0.75 > 0.12;
      const i = (y * S + x) * 4;
      if (!keep) { d[i + 3] = 0; continue; }
      const c = mossColor(fbm(x / 40, y / 40, 64, 64, 9, 3), hi(x, y, 3));
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  ctx.putImageData(img, ox, oy);
}

/**
 * Preenche a cor dos texels transparentes com a cor média dos vizinhos opacos (push-pull por
 * célula). Sem isso o mipmap mistura o preto dos texels vazios e capim/folhas ficam escuros de longe.
 * Devolve RGBA com as linhas invertidas (pronto para DataTexture sem flipY).
 */
function bleedAtlas(canvas, cell) {
  const W = canvas.width, Hh = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, W, Hh).data;
  const out = new Uint8Array(W * Hh * 4);
  for (let cy = 0; cy < Hh; cy += cell)
    for (let cx = 0; cx < W; cx += cell) {
      // pirâmide de somas pré-multiplicadas a partir da meia resolução
      const levels = [];
      let n = cell >> 1;
      let L = new Float32Array(n * n * 4);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const o = (y * n + x) * 4;
          for (let dy = 0; dy < 2; dy++)
            for (let dx = 0; dx < 2; dx++) {
              const i = ((cy + y * 2 + dy) * W + cx + x * 2 + dx) * 4, a = src[i + 3] / 255;
              L[o] += src[i] * a; L[o + 1] += src[i + 1] * a; L[o + 2] += src[i + 2] * a; L[o + 3] += a;
            }
        }
      levels.push([L, n]);
      while (n > 1) {
        const m = n >> 1, P = new Float32Array(m * m * 4);
        for (let y = 0; y < m; y++)
          for (let x = 0; x < m; x++)
            for (let dy = 0; dy < 2; dy++)
              for (let dx = 0; dx < 2; dx++) {
                const i = ((y * 2 + dy) * n + x * 2 + dx) * 4, o = (y * m + x) * 4;
                P[o] += L[i]; P[o + 1] += L[i + 1]; P[o + 2] += L[i + 2]; P[o + 3] += L[i + 3];
              }
        levels.push([P, m]);
        L = P; n = m;
      }
      // de cima para baixo: cor normalizada, herdando do pai onde não há cobertura
      let parent = null, pn = 0;
      for (let k = levels.length - 1; k >= 0; k--) {
        const [A, m] = levels[k];
        for (let y = 0; y < m; y++)
          for (let x = 0; x < m; x++) {
            const o = (y * m + x) * 4;
            if (A[o + 3] > 0.01) { A[o] /= A[o + 3]; A[o + 1] /= A[o + 3]; A[o + 2] /= A[o + 3]; }
            else if (parent) { const q = ((y >> 1) * pn + (x >> 1)) * 4; A[o] = parent[q]; A[o + 1] = parent[q + 1]; A[o + 2] = parent[q + 2]; }
          }
        parent = A; pn = m;
      }
      const [F, fn] = levels[0];
      for (let y = 0; y < cell; y++)
        for (let x = 0; x < cell; x++) {
          const i = ((cy + y) * W + cx + x) * 4;
          const o = ((Hh - 1 - (cy + y)) * W + cx + x) * 4;
          if (src[i + 3] > 0) { out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; }
          else { const q = ((y >> 1) * fn + (x >> 1)) * 4; out[o] = F[q]; out[o + 1] = F[q + 1]; out[o + 2] = F[q + 2]; }
          out[o + 3] = src[i + 3];
        }
    }
  return out;
}

function foliageAtlas() {
  const c = makeCanvas(S * 4, S * 4);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const R = mulberry(20261219);
  const draw = (name, fn) => {
    const [i, j] = CELLS[name];
    ctx.save(); ctx.translate(i * S, j * S);
    ctx.beginPath(); ctx.rect(0, 0, S, S); ctx.clip();
    fn(ctx, R);
    ctx.restore();
  };
  draw('sugi', drawSugi);
  draw('pine', drawPine);
  draw('broad', (x, r) => drawBroad(x, r));
  draw('bamboo', drawBamboo);
  draw('mapleG', (x, r) => drawMaple(x, r, [[52, 84, 34], [64, 96, 38], [78, 106, 42], [58, 90, 32], [90, 112, 46]]));
  draw('mapleR', (x, r) => drawMaple(x, r, [[128, 30, 22], [146, 38, 24], [112, 26, 20], [160, 56, 30], [138, 44, 26], [96, 24, 20], [170, 80, 36]]));
  draw('mapleY', (x, r) => drawMaple(x, r, [[178, 100, 32], [190, 124, 40], [170, 138, 56], [160, 80, 28], [148, 56, 24], [186, 150, 70]]));
  draw('fern', drawFern);
  draw('grass', drawGrass);
  draw('susuki', drawSusuki);
  draw('rice', drawRice);
  draw('leaves', drawLeafSprites);
  draw('azalea', (x, r) => drawBroad(x, r, true, [[196, 84, 118], [214, 106, 140], [182, 62, 104], [226, 214, 214]]));
  draw('flowers', drawFlowers);
  draw('reeds', drawReeds);
  drawMossPatch(ctx, CELLS.mossPatch[0] * S, CELLS.mossPatch[1] * S);
  return c;
}

/** campo de altura → canvas de cor + canvas de normal (repetem sem emenda) */
function bakeBark(w, h, heightFn, colorFn, strength = 2) {
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = heightFn(x, y);
  const cc = makeCanvas(w, h), nc = makeCanvas(w, h);
  const cx = cc.getContext('2d'), nx = nc.getContext('2d');
  const ci = cx.createImageData(w, h), ni = nx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x, o = i * 4;
      const c = colorFn(H[i], x, y);
      ci.data[o] = c[0]; ci.data[o + 1] = c[1]; ci.data[o + 2] = c[2]; ci.data[o + 3] = 255;
      const l = H[y * w + ((x - 1 + w) % w)], r = H[y * w + ((x + 1) % w)];
      const u = H[((y - 1 + h) % h) * w + x], d = H[((y + 1) % h) * w + x];
      let ddx = (r - l) * strength, ddy = (u - d) * strength;
      const len = Math.hypot(ddx, ddy, 1);
      ni.data[o] = ((-ddx / len) * 0.5 + 0.5) * 255;
      ni.data[o + 1] = ((-ddy / len) * 0.5 + 0.5) * 255;
      ni.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      ni.data[o + 3] = 255;
    }
  cx.putImageData(ci, 0, 0); nx.putImageData(ni, 0, 0);
  return [cc, nc];
}
function sugiBark() {
  // fibras longas e verticais, sulcos profundos, faixas descascadas avermelhadas e líquen acinzentado
  const w = 256, h = 512;
  return bakeBark(w, h,
    (x, y) => {
      const n1 = fbm(x / 8 + fbm(x / 64, y / 128, 4, 4, 5, 2) * 3, y / 128, w / 8, h / 128, 1, 3);
      const ridge = 1 - Math.abs(n1 * 2 - 1);
      const fine = vnoise(x / 2, y / 32, w / 2, h / 32, 7);
      return Math.pow(ridge, 1.6) * 0.8 + fine * 0.2;
    },
    (v, x, y) => {
      const patch = fbm(x / 32, y / 64, w / 32, h / 64, 13, 3);
      const peel = fbm(x / 8, y / 128, w / 8, h / 128, 21, 2);
      let c = [lerp(26, 96, v), lerp(18, 60, v), lerp(14, 44, v)];
      if (peel > 0.64) c = [lerp(c[0], 118, 0.45), lerp(c[1], 68, 0.45), lerp(c[2], 46, 0.45)];
      const g = clamp01((patch - 0.5) * 2.5) * v; // líquen/cinza
      c = [lerp(c[0], 100, g * 0.6), lerp(c[1], 96, g * 0.6), lerp(c[2], 86, g * 0.6)];
      return c;
    }, 3);
}
function pineBark() {
  // placas (Voronoi alongado) com rachaduras escuras
  const w = 256, h = 256, cells = 7;
  const pts = [];
  const R = mulberry(77);
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + R()) / cells, (j + R()) / cells]);
  const vor = (x, y) => {
    const u = x / w, v = y / h;
    let d1 = 9, d2 = 9, id = 0;
    for (let k = 0; k < pts.length; k++)
      for (let ox = -1; ox <= 1; ox++)
        for (let oy = -1; oy <= 1; oy++) {
          const dx = (pts[k][0] + ox - u) * 1.6, dy = (pts[k][1] + oy - v) * 0.8;
          const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d;
        }
    return [Math.sqrt(d2) - Math.sqrt(d1), id];
  };
  const ids = new Float32Array(w * h);
  return bakeBark(w, h,
    (x, y) => {
      const [e, id] = vor(x, y);
      ids[y * w + x] = hi(id, 3, 5);
      return sm(clamp01(e / 0.05)) * (0.75 + 0.25 * fbm(x / 16, y / 16, w / 16, h / 16, 3, 3));
    },
    (v, x, y) => {
      const t = ids[y * w + x];
      const plate = [lerp(96, 128, t), lerp(78, 92, t), lerp(64, 70, t)];
      return [lerp(30, plate[0], v), lerp(22, plate[1], v), lerp(18, plate[2], v)];
    }, 4);
}
function mapleBark() {
  const w = 128, h = 256;
  return bakeBark(w, h,
    (x, y) => fbm(x / 8, y / 32, w / 8, h / 32, 31, 3) * 0.6 + vnoise(x / 4, y / 4, w / 4, h / 4, 9) * 0.1,
    (v, x, y) => {
      const m = fbm(x / 32, y / 32, w / 32, h / 32, 44, 2);
      const k = 0.75 + v * 0.4;
      return [lerp(92, 128, m) * k, lerp(88, 120, m) * k, lerp(80, 108, m) * k];
    }, 1.2);
}
function bambooCulm() {
  // uma entrenó por repetição vertical: anel do nó embaixo, faixa cerosa logo abaixo do nó de cima
  const w = 64, h = 256;
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = 1 - y / h; // 0 embaixo, 1 em cima
      const streak = vnoise(x / 2, y / 60, w / 2, h / 60, 4) * 0.08 + vnoise(x / 8, y / 100, w / 8, h / 100, 8) * 0.08;
      let k = 0.86 + streak;
      let col = [226, 230, 200];
      const node = Math.min(v, 1 - v) * h; // px até o nó
      if (node < 3) { k *= 0.62; }
      else if (node < 6) { k *= 1.08; }
      if (v > 0.86 && v < 0.985) { const f = (v - 0.86) / 0.125; col = [lerp(226, 236, f), lerp(230, 236, f), lerp(200, 228, f)]; k *= 1.05; }
      const i = (y * w + x) * 4;
      d[i] = Math.min(255, col[0] * k); d[i + 1] = Math.min(255, col[1] * k); d[i + 2] = Math.min(255, col[2] * k); d[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}
function mossTile() {
  const w = 256;
  const c = makeCanvas(w, w), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, w), d = img.data;
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 32, y / 32, w / 32, w / 32, 5, 4);
      const sp = vnoise(x / 1.6, y / 1.6, w / 1.6, w / 1.6, 3);
      const c3 = mossColor(n, sp);
      const i = (y * w + x) * 4;
      d[i] = c3[0]; d[i + 1] = c3[1]; d[i + 2] = c3[2]; d[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

// --------------------------------------------------------------------------------- materiais
const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.8, 0.6, 1) },
};
function setWind(t, wind = WIND) {
  U.uTime.value = t;
  const [dx, dz] = wind.dir ?? WIND.dir;
  const l = Math.hypot(dx, dz) || 1;
  U.uWind.value.set(dx / l, dz / l, wind.strength ?? 1);
}

const WIND_PARS = /* glsl */ `
attribute vec2 aWind;
uniform float uTime;
uniform vec3 uWind;
#ifdef VEG_FADE
uniform vec3 uFade;
#endif
`;
const WIND_VERT = /* glsl */ `
vec3 transformed = vec3( position );
{
#ifdef USE_INSTANCING
  mat3 vgM = mat3( instanceMatrix );
  vec3 vgP = instanceMatrix[3].xyz;
#else
  mat3 vgM = mat3( 1.0 );
  vec3 vgP = vec3( 0.0 );
#endif
#ifdef VEG_FADE
  float vgF = smoothstep( uFade.z, uFade.z * 0.7, distance( vgP.xz, uFade.xy ) );
  transformed *= vgF;
#endif
  float vgPh = dot( vgP.xz, vec2( 0.173, 0.291 ) );
  vec2 vgD = uWind.xy;
  float vgS = uWind.z;
  float vgGust = 0.62 + 0.38 * sin( uTime * 0.61 - dot( vgP.xz, vgD ) * 0.08 ) * sin( uTime * 0.23 + vgPh );
  float vgSw = sin( uTime * 1.17 + vgPh ) * 0.5 + sin( uTime * 1.93 + vgPh * 1.7 ) * 0.22;
  float vgB = aWind.x * vgS;
  vec3 vgO = vec3( vgD.x, 0.0, vgD.y ) * vgB * ( vgGust * 0.85 + vgSw * 0.5 )
           + vec3( -vgD.y, 0.0, vgD.x ) * vgB * 0.22 * sin( uTime * 0.91 + vgPh * 2.7 );
  float vgFp = dot( position, vec3( 2.3, 1.7, 2.9 ) ) + vgPh * 3.0;
  vgO += aWind.y * vgS * ( 0.45 + vgGust * 0.55 ) * 0.05 *
         vec3( sin( uTime * 5.3 + vgFp ), 0.6 * sin( uTime * 6.7 + vgFp * 1.3 ), cos( uTime * 4.9 + vgFp * 0.7 ) );
  float vgSc = length( vgM[1] );
  transformed += inverse( vgM ) * ( vgO * vgSc );
}
`;
const MOSS_PARS_V = /* glsl */ `
varying vec3 vVegPos;
varying vec3 vVegN;
varying float vVegH;
`;
const MOSS_VERT = /* glsl */ `
{
  vec4 vgW = vec4( transformed, 1.0 );
  vec3 vgN = objectNormal;
  float vgY0 = 0.0;
#ifdef USE_INSTANCING
  vgW = instanceMatrix * vgW;
  vgN = mat3( instanceMatrix ) * vgN;
  vgY0 = instanceMatrix[3].y;
#endif
  vVegH = vgW.y - vgY0;
  vgW = modelMatrix * vgW;
  vVegPos = vgW.xyz;
  vVegN = normalize( mat3( modelMatrix ) * vgN );
}
`;
const MOSS_PARS_F = /* glsl */ `
varying vec3 vVegPos;
varying vec3 vVegN;
varying float vVegH;
uniform sampler2D uMossMap;
uniform vec4 uMoss;     // limiar baixo/alto (normal.y), altura da faixa de musgo na base, força da base
uniform vec3 uMossTint;
uniform float uTriScale;
float vegMoss = 0.0;
`;
const MOSS_FRAG = /* glsl */ `
{
  vec3 vgN = normalize( vVegN );
#ifdef VEG_TRI
  vec3 vgBw = pow( abs( vgN ), vec3( 4.0 ) );
  vgBw /= ( vgBw.x + vgBw.y + vgBw.z );
  vec3 vgP = vVegPos * uTriScale;
  vec4 vgBase = texture2D( map, vgP.zy ) * vgBw.x + texture2D( map, vgP.xz ) * vgBw.y + texture2D( map, vgP.xy ) * vgBw.z;
#else
  vec4 vgBase = texture2D( map, vMapUv );
#endif
  vec3 vgMt = texture2D( uMossMap, vVegPos.xz * 0.55 ).rgb;
  vec3 vgMs = texture2D( uMossMap, vec2( vVegPos.x + vVegPos.z, vVegPos.y ) * 0.55 ).rgb;
  vec3 vgMoss = mix( vgMs, vgMt, smoothstep( 0.2, 0.7, abs( vgN.y ) ) );
  float vgNz = dot( texture2D( uMossMap, vVegPos.xz * 0.06 + vVegPos.y * 0.05 ).rgb, vec3( 1.3 ) ) - 0.45;
  vegMoss = smoothstep( uMoss.x, uMoss.y, vgN.y + vgNz * 0.6 );
  vegMoss = max( vegMoss, smoothstep( uMoss.z, uMoss.z * 0.2, vVegH - vgNz * uMoss.z * 0.8 ) * uMoss.w );
  diffuseColor.rgb *= mix( vgBase.rgb, vgMoss * uMossTint, vegMoss );
}
`;
const TRANS_FRAG = /* glsl */ `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 vgL = directionalLights[ 0 ].direction;
  vec3 vgV = normalize( vViewPosition );
  float vgT = pow( max( dot( -vgV, vgL ), 0.0 ), 4.0 ) * 0.7 + 0.15 * max( -dot( normal, vgL ), 0.0 );
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * vgT * uTranslucency;
}
#endif
`;

/** injeta vento / musgo / folhagem num material padrão (ou num MeshDepthMaterial para a sombra) */
function patch(mat, f) {
  const key = JSON.stringify(f, (k, v) => (k === 'map' ? undefined : k === 'fade' ? 1 : v));
  mat.userData.veg = f;
  mat.userData.uniforms = {};
  if (f.moss) {
    mat.userData.uniforms.uMossMap = { value: f.moss.map };
    mat.userData.uniforms.uMoss = { value: new THREE.Vector4(...f.moss.v) };
    mat.userData.uniforms.uMossTint = { value: new THREE.Color(...(f.moss.tint ?? [1, 1, 1])) };
    mat.userData.uniforms.uTriScale = { value: f.moss.tri ?? 0.5 };
  }
  if (f.foliage) mat.userData.uniforms.uTranslucency = { value: f.foliage.trans ?? 0.35 };
  if (f.fade) mat.userData.uniforms.uFade = f.fade;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.uniforms);
    // casca, pedra e folhas quase não têm brilho especular: corta o Fresnel rasante (evita o
    // "véu" esbranquiçado contra o sol)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.3;\nmaterial.specularColorBlended *= 0.6;');
    if (f.wind) {
      sh.uniforms.uTime = U.uTime;
      sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${f.fade ? '#define VEG_FADE\n' : ''}${WIND_PARS}`)
        .replace('#include <begin_vertex>', WIND_VERT);
    }
    if (f.moss) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${MOSS_PARS_V}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${MOSS_VERT}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${f.moss.tri ? '#define VEG_TRI\n' : ''}${MOSS_PARS_F}`)
        .replace('#include <map_fragment>', MOSS_FRAG)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 1.0, vegMoss );');
    }
    if (f.foliage) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTranslucency;')
        .replace('normal *= faceDirection;', '')
        // cartões vistos de lado vão sendo recortados (evita as "riscas" de folhagem de perfil)
        .replace('#include <alphatest_fragment>', `{
  vec3 vgFn = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
  float vgEd = abs( dot( vgFn, normalize( vViewPosition ) ) );
  diffuseColor.a *= mix( 0.35, 1.0, smoothstep( 0.06, 0.32, vgEd ) );
}
#include <alphatest_fragment>`)
        .replace('#include <lights_fragment_end>', TRANS_FRAG);
    }
  };
  mat.customProgramCacheKey = () => 'veg:' + key;
  return mat;
}

let LIB = null; // texturas e materiais compartilhados
let loading = null;

/**
 * Carrega/gera texturas e materiais compartilhados (uma vez). opts: { anisotropy = 4 }.
 * Devolve a biblioteca (texturas, materiais) — útil para depuração.
 */
export function loadVegetation(opts = {}) {
  if (loading) return loading;
  loading = (async () => {
    const aniso = opts.anisotropy ?? 4;
    const tl = new THREE.TextureLoader();
    const load = async (name, srgb = true) => {
      const t = await tl.loadAsync(asset(`${BASE}textures/${name}.webp`));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const canvasTex = (c, srgb = true, wrap = true, an = aniso) => {
      const t = new THREE.CanvasTexture(c);
      if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = an;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    };
    const [rock, atlasFile] = await Promise.all([load('terrain_rock_albedo'), load('foliage_atlas').catch(() => null)]);
    const [sugiC, sugiN] = sugiBark();
    const [pineC, pineN] = pineBark();
    const [mapC, mapN] = mapleBark();
    const fc = foliageAtlas();
    const foliage = new THREE.DataTexture(bleedAtlas(fc, S), fc.width, fc.height, THREE.RGBAFormat);
    foliage.colorSpace = THREE.SRGBColorSpace;
    foliage.generateMipmaps = true;
    foliage.minFilter = THREE.LinearMipmapLinearFilter;
    foliage.magFilter = THREE.LinearFilter;
    foliage.anisotropy = 2;
    foliage.needsUpdate = true;
    foliage.image.canvas = fc; // para depuração
    const T = {
      foliage,
      sugi: canvasTex(sugiC), sugiN: canvasTex(sugiN, false),
      pine: canvasTex(pineC), pineN: canvasTex(pineN, false),
      maple: canvasTex(mapC), mapleN: canvasTex(mapN, false),
      bamboo: canvasTex(bambooCulm()),
      moss: canvasTex(mossTile()),
      rock, atlas: atlasFile,
    };
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true, ...o });
    const fol = (trans = 0.35, extra = {}) =>
      patch(std({ map: T.foliage, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.82, ...extra }), { wind: 1, foliage: { trans } });
    const M = {
      foliage: fol(0.4),
      ground: fol(0.12), // plantas rasteiras (sem sombra própria)
      barkSugi: patch(std({ map: T.sugi, normalMap: T.sugiN, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.95 }),
        { wind: 1, moss: { map: T.moss, v: [0.5, 0.85, 2.2, 0.85], tint: [0.95, 1, 0.9] } }),
      barkPine: patch(std({ map: T.pine, normalMap: T.pineN, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.95 }),
        { wind: 1, moss: { map: T.moss, v: [0.75, 1.0, 0.8, 0.4] } }),
      barkMaple: patch(std({ map: T.maple, normalMap: T.mapleN, roughness: 0.85 }), { wind: 1, moss: { map: T.moss, v: [0.7, 1.0, 0.9, 0.5] } }),
      bamboo: patch(std({ map: T.bamboo, roughness: 0.55 }), { wind: 1 }),
      rock: patch(std({ map: T.rock, roughness: 0.92 }), { moss: { map: T.moss, v: [0.35, 0.72, 0.35, 0.5], tri: 0.42 } }),
      wood: patch(std({ map: T.sugi, normalMap: T.sugiN, roughness: 0.95 }), { moss: { map: T.moss, v: [0.15, 0.6, 0.25, 0.7] } }),
      mossMound: patch(std({ map: T.moss, roughness: 1 }), { moss: { map: T.moss, v: [-3, -2, 0.1, 0], tri: 0.5 } }),
      decal: std({ map: T.foliage, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1 }),
      atlas: T.atlas ? patch(std({ map: T.atlas, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }), { wind: 1, foliage: { trans: 0.2 } }) : null,
    };
    // sombras que balançam junto com o vento (e respeitam o recorte dos cartões)
    const depth = (src) => patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: src.map, alphaTest: src.alphaTest, side: src.side }), { wind: 1 });
    const D = {};
    for (const k of ['foliage', 'ground', 'barkSugi', 'barkPine', 'barkMaple', 'bamboo', 'atlas']) if (M[k]) D[k] = depth(M[k]);
    LIB = { T, M, D, cache: new Map() };
    return LIB;
  })();
  return loading;
}

// --------------------------------------------------------------------------- espécies (geometria)
/** tons por instância (multiplicam a textura) */
const tintGreen = (h, k = 1) => new THREE.Color().setRGB(lerp(0.82, 1.05, h) * k, lerp(0.9, 1.05, (h * 7.3) % 1) * k, lerp(0.78, 0.95, (h * 3.1) % 1) * k);
const tintBark = (h) => { const k = lerp(0.82, 1.08, h); return new THREE.Color().setRGB(k * lerp(0.96, 1.04, (h * 5.7) % 1), k, k * lerp(0.92, 1.02, (h * 2.3) % 1)); };
const tintNeutral = (h, a = 0.15) => { const k = 1 - a + 2 * a * h; return new THREE.Color().setRGB(k, k, k); };

/** sugi (e a versão jovem): tronco reto com contrafortes, raízes expostas, tocos secos, copa em camadas */
function buildConifer(P, R) {
  const bark = new Geo(), fol = new Geo();
  const H = P.H;
  const lph = R() * TAU;
  const lx = Math.cos(lph) * P.lean, lz = Math.sin(lph) * P.lean;
  const w1 = R() * TAU;
  const axis = (h) => new V3(lx * h + Math.sin(h * 0.31 + w1) * P.r0 * 0.12, h, lz * h + Math.cos(h * 0.27 + w1) * P.r0 * 0.12);
  const radius = (h) => Math.max(0.035, P.r0 * Math.pow(Math.max(0, 1 - h / (H * 1.02)), 0.9)) * (1 + P.flare * 0.8 * Math.exp(-h / 1.2));
  const top = P.snag ? H * 0.9 : H;
  const lobPh = R() * TAU;
  const lobes = P.lobes;
  const trunkWind = (p) => [Math.pow(p.y / H, 2) * 0.012 * H, 0];
  // tronco
  const NR = P.rings ?? 14;
  const path = [];
  for (let i = 0; i <= NR; i++) {
    const h = top * Math.pow(i / NR, 1.55);
    path.push({ p: axis(h), r: i === NR && !P.snag ? 0.02 : radius(h) * (i === NR ? 0.8 : 1) });
  }
  tube(bark, path, {
    radial: P.radial ?? 12, uRep: Math.max(1, Math.round(P.r0 * 5)), vLen: 2.6 * Math.max(0.5, P.r0 / 0.62),
    rfn: (t, ang, p) => {
      const e = Math.exp(-p.y / 1.0) * P.flare;
      const l = Math.pow(0.5 + 0.5 * Math.cos(lobes * ang + lobPh + 0.5 * Math.sin(3 * ang + lobPh)), 2.2);
      return 1 + e * (0.75 * l - 0.25) + 0.04 * Math.sin(5 * ang + p.y * 0.9) + 0.025 * Math.sin(11 * ang + p.y * 2.1);
    },
    col: (p) => { const a = 0.62 + 0.38 * clamp01(p.y / 4); return [a, a * 0.97, a * 0.95]; },
    wind: trunkWind, cap: P.snag,
  });
  if (P.snag) {
    // ponta quebrada: lascas secas acima da copa
    for (let k = 0; k < 3; k++) {
      const a = R() * TAU, h0 = top * 0.97, b = axis(h0);
      const d = new V3(Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25).normalize();
      tube(bark, [{ p: b, r: radius(h0) * 0.35 }, { p: b.clone().addScaledVector(d, 1.2 + R() * 1.6), r: 0.02 }], { radial: 4, vLen: 2.6, col: () => [0.85, 0.83, 0.8], wind: trunkWind });
    }
  }
  // raízes expostas, alinhadas aos contrafortes
  for (let i = 0; i < P.roots; i++) {
    const k = i % lobes;
    const ang = (TAU * k - lobPh) / lobes + (i >= lobes ? Math.PI / lobes : 0) + (R() - 0.5) * 0.25;
    const L = lerp(P.rootLen[0], P.rootLen[1], R()) * (i >= lobes ? 0.6 : 1);
    const rr0 = P.r0 * P.rootR * (0.8 + R() * 0.4) * (i >= lobes ? 0.6 : 1);
    const y0 = (0.35 + R() * 0.6) * P.flare * P.r0 + rr0 * 0.3;
    const hump = R() < 0.3 ? 0.08 + R() * 0.2 : 0;
    const pts = [];
    const r0 = radius(0) * 0.45;
    const NP = 7;
    const ph = R() * TAU;
    for (let s = 0; s <= NP; s++) {
      const t = s / NP;
      const a = ang + 0.22 * Math.sin(t * 4 + ph) * t;
      const d = r0 + t * L;
      const rr = rr0 * (1 - 0.85 * Math.pow(t, 0.7));
      const y = rr * 0.2 + (y0 - rr0 * 0.2) * Math.pow(1 - t, 2.8) + hump * Math.sin(Math.PI * t) * (1 - t) - 0.2 * t * t * t;
      pts.push({ p: new V3(Math.sin(a) * d, y, Math.cos(a) * d), r: rr });
    }
    // seção achatada: raízes largas e baixas, coladas ao chão
    tube(bark, pts, { radial: P.rootRadial ?? 6, uRep: 1, vLen: 1.6, rfn: (t, a) => 0.8 + 0.55 * Math.cos(a) ** 2 + 0.05 * Math.sin(5 * a + t * 7), col: (p) => { const a = 0.55 + 0.45 * clamp01(p.y / 0.6); return [a, a, a]; } });
    if (i < lobes && R() < P.forks) {
      // bifurcação lateral
      const t0 = 0.35 + R() * 0.2, j = Math.round(t0 * NP);
      const b = pts[j].p, side = R() < 0.5 ? -1 : 1;
      const a2 = ang + side * (0.5 + R() * 0.4), L2 = L * (0.4 + R() * 0.25);
      const q = [];
      for (let s = 0; s <= 4; s++) {
        const t = s / 4;
        const p = b.clone().add(new V3(Math.sin(a2) * L2 * t, 0, Math.cos(a2) * L2 * t));
        p.y = lerp(b.y, -0.12, Math.pow(t, 1.4));
        q.push({ p, r: pts[j].r * 0.65 * (1 - 0.8 * t) });
      }
      tube(bark, q, { radial: 5, vLen: 1.6, col: () => [0.7, 0.7, 0.7] });
    }
  }
  // tocos de galhos mortos no fuste
  for (let k = 0; k < P.stubs; k++) {
    const h = 2.2 + R() * Math.max(0.5, P.crown0 * H - 2.6);
    const a = R() * TAU, el = -0.35 + R() * 0.45;
    const d = new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    const b = axis(h).addScaledVector(new V3(d.x, 0, d.z).normalize(), radius(h) * 0.7);
    const L = (0.12 + R() * R() * 0.6) * Math.min(1, P.r0 / 0.4 + 0.3), r = (0.04 + R() * 0.05) * Math.min(1.2, P.r0 / 0.5 + 0.4);
    tube(bark, [{ p: b, r: r * 1.3 }, { p: b.clone().addScaledVector(d, L * 0.6), r: r * 0.85 }, { p: b.clone().addScaledVector(d, L), r: r * 0.55 }],
      { radial: 4, vLen: 2.6, col: () => [0.6, 0.58, 0.56], wind: trunkWind, cap: true, capCol: [0.42, 0.36, 0.3] });
  }
  // galhos vivos + tufos de folhagem em camadas
  const c0 = P.crown0 * H, cTop = top * (P.snag ? 0.94 : 0.97);
  const nb = P.branches;
  const rect = (r) => cellRect(P.cell ?? 'sugi', r() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1]);
  for (let k = 0; k < nb; k++) {
    const f = Math.min(1, (k + R() * 0.7) / nb);
    const h = c0 + f * (cTop - c0);
    const az = k * 2.39996 + (R() - 0.5) * 0.9;
    const prof = P.profile(f, R) * (0.75 + R() * 0.45);
    if (prof < 0.05) continue;
    const L = P.crownW * prof + 0.4;
    const el = P.el + R() * 0.3 - f * 0.12;
    const d = new V3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const out = new V3(d.x, 0, d.z).normalize();
    const s0 = axis(h);
    const mid = s0.clone().addScaledVector(d, L * 0.5);
    mid.y -= L * 0.06;
    const end = s0.clone().addScaledVector(d, L);
    end.y -= L * P.droop;
    const bw = (p) => [Math.pow(p.y / H, 2) * 0.012 * H + p.distanceTo(s0) * 0.025, 0.1];
    if (!P.low) tube(bark, [{ p: s0.clone().addScaledVector(out, radius(h) * 0.5), r: 0.03 + 0.035 * L }, { p: mid, r: 0.02 + 0.02 * L }, { p: end, r: 0.012 }],
      { radial: 4, vLen: 2.6, col: () => [0.62, 0.6, 0.58], wind: bw });
    const shade = 0.62 + 0.38 * f;
    const ts = L > 2 ? [0.45, 0.75, 1] : L > 1 ? [0.6, 1] : [1];
    for (const t of ts) {
      const c = (t < 0.5 ? s0.clone().lerp(mid, t / 0.5) : mid.clone().lerp(end, (t - 0.5) / 0.5)).add(new V3(0, P.clump * 0.12, 0));
      const size = P.clump * (0.7 + 0.35 * t) * (0.75 + 0.35 * Math.min(1, prof));
      clump(fol, R, { c, size, n: P.cards, rect, out, flat: P.flat, shade: shade * (0.8 + 0.2 * t), bend: bw(c)[0], spread: 0.22 });
    }
  }
  // ponta (líder) e enchimento junto ao tronco
  if (!P.snag) {
    for (let j = 0; j < 3; j++) {
      const h = H - P.clump * (0.35 + j * 0.45);
      clump(fol, R, { c: axis(h), size: P.clump * (0.55 + j * 0.2), n: P.cards - 1, rect, flat: 0.1, shade: 1, bend: 0.012 * H });
    }
  }
  for (let k = 0; k < P.fill; k++) {
    const f = 0.15 + R() * 0.75, h = lerp(c0, cTop, f);
    const a = R() * TAU, rr = P.crownW * P.profile(f, R) * 0.35;
    const c = axis(h).add(new V3(Math.cos(a) * rr, 0, Math.sin(a) * rr));
    clump(fol, R, { c, size: P.clump * 0.9, n: P.cards - 1, rect, out: new V3(Math.cos(a), 0, Math.sin(a)), flat: P.flat, shade: 0.55 + 0.3 * f, bend: 0.012 * H * f * f });
  }
  return { bark: bark.build(), fol: fol.build(), r: P.r0 * (1 + P.flare * 0.35) };
}

/** versão de longe (LOD): sem galhos/tocos, poucas raízes, menos cartões e maiores */
const lowConifer = (P) => ({ ...P, low: true, radial: 6, rings: 7, roots: Math.min(P.roots, 3), rootRadial: 4, forks: 0, stubs: 0, branches: Math.round(P.branches * 0.55), cards: 3, clump: P.clump * 1.3, fill: Math.round(P.fill * 0.4) });
const lowBroad = (P) => ({ ...P, cards: 3, clump: P.clump * 1.2, subs: Math.min(P.subs, 2), topFill: Math.ceil(P.topFill / 2) });

const CEDARS = [
  // clássico: alto e reto, copa a partir de ~45%
  { H: 25, r0: 0.6, crown0: 0.46, lean: 0.012, flare: 1.1, lobes: 6, roots: 9, rootLen: [2.2, 4.0], rootR: 0.55, forks: 0.5, stubs: 14, branches: 32, crownW: 2.9, el: 0.12, droop: 0.12, clump: 2.5, cards: 6, flat: 0.25, fill: 12, profile: (f) => Math.pow(1 - f, 0.7) * 0.9 + 0.1 },
  // ancião (estilo Yakushima): tronco grosso e nodoso, contrafortes fortes, muitas raízes, topo quebrado
  { H: 22, r0: 0.85, crown0: 0.4, lean: 0.03, flare: 1.6, lobes: 7, roots: 12, rootLen: [2.8, 5.5], rootR: 0.6, forks: 0.8, stubs: 16, branches: 28, crownW: 4.0, el: 0.2, droop: 0.2, clump: 2.9, cards: 6, flat: 0.35, fill: 12, snag: true, profile: (f, R) => (0.5 + 0.5 * Math.sin(Math.PI * (0.2 + 0.8 * f))) * (R() < 0.15 ? 0.4 : 1) },
  // esguio e inclinado, copa alta e densa
  { H: 27, r0: 0.5, crown0: 0.55, lean: 0.035, flare: 0.9, lobes: 5, roots: 7, rootLen: [1.8, 3.2], rootR: 0.55, forks: 0.4, stubs: 18, branches: 30, crownW: 2.5, el: 0.15, droop: 0.1, clump: 2.3, cards: 6, flat: 0.25, fill: 10, profile: (f) => Math.pow(1 - f, 0.55) * 0.85 + 0.12 },
];
const YOUNG = [
  { H: 9, r0: 0.15, crown0: 0.18, lean: 0.02, flare: 0.5, lobes: 4, roots: 0, rootLen: [0.5, 1], rootR: 0.3, forks: 0, stubs: 4, branches: 18, crownW: 1.9, el: 0.1, droop: 0.12, clump: 1.25, cards: 4, flat: 0.2, fill: 3, rings: 8, radial: 7, profile: (f) => Math.pow(1 - f, 0.9) * 0.95 + 0.05 },
  { H: 12, r0: 0.2, crown0: 0.3, lean: 0.04, flare: 0.6, lobes: 4, roots: 3, rootLen: [0.6, 1.2], rootR: 0.35, forks: 0, stubs: 7, branches: 18, crownW: 2.1, el: 0.12, droop: 0.14, clump: 1.45, cards: 4, flat: 0.22, fill: 3, rings: 9, radial: 7, rootRadial: 4, profile: (f) => Math.pow(1 - f, 0.8) * 0.9 + 0.08 },
];

/** árvore de folhosa genérica: tronco que se divide em pernadas, tufos achatados nas pontas */
function buildBroadleaf(P, R) {
  const bark = new Geo(), fol = new Geo();
  const lph = R() * TAU;
  const hf = P.fork;
  const tw = (p) => [Math.pow(Math.max(0, p.y) / P.H, 2) * P.sway, 0.05];
  const trunk = [];
  for (let i = 0; i <= 5; i++) {
    const h = (hf * i) / 5;
    trunk.push({ p: new V3(Math.cos(lph) * P.lean * h * h * 0.3 + Math.sin(h * 1.7) * 0.04, h, Math.sin(lph) * P.lean * h * h * 0.3), r: P.r0 * (1 - 0.25 * (i / 5)) * (1 + 0.6 * Math.exp(-h / 0.35)) });
  }
  tube(bark, trunk, { radial: 8, uRep: 1, vLen: 1.6, rfn: (t, a) => 1 + 0.06 * Math.sin(3 * a + t * 4), col: (p) => { const a = 0.7 + 0.3 * clamp01(p.y / 2); return [a, a, a]; }, wind: tw });
  const fork = trunk[trunk.length - 1].p;
  const rect = typeof P.rect === 'function' ? P.rect : () => P.rect;
  const az0 = R() * TAU;
  const limb = (from, az, el, L, r, depth) => {
    const pts = [];
    let p = from.clone();
    const n = 4;
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const e = el - P.arch * t;
      if (s) p = p.clone().add(new V3(Math.cos(az + Math.sin(t * 3 + az) * 0.2) * Math.cos(e), Math.sin(e), Math.sin(az + Math.sin(t * 3 + az) * 0.2) * Math.cos(e)).multiplyScalar(L / n));
      pts.push({ p, r: r * (1 - 0.65 * t) });
    }
    tube(bark, pts, { radial: depth ? 4 : 6, vLen: 1.6, col: () => [1.1, 1.1, 1.1], wind: tw });
    const tip = pts[n].p, out = new V3(Math.cos(az), 0, Math.sin(az));
    const cl = (c, size) => clump(fol, R, { c, size, n: P.cards, rect, out, flat: P.flat, shade: 0.7 + 0.3 * clamp01((c.y - hf) / (P.H - hf)), bend: tw(c)[0] + 0.05, spread: 0.25, bendSlope: 0.02 });
    cl(tip.clone().add(new V3(0, P.clump * 0.15, 0)), P.clump * (depth ? 0.9 : 1.05));
    cl(pts[2].p.clone().add(new V3(0, P.clump * 0.2, 0)), P.clump * 0.75);
    if (!depth) {
      cl(pts[3].p.clone().add(new V3(0, P.clump * 0.25, 0)), P.clump * 0.85);
      for (let k = 0; k < P.subs; k++) {
        const t = 0.4 + R() * 0.4, j = Math.round(t * n);
        limb(pts[j].p, az + (k % 2 ? 1 : -1) * (0.5 + R() * 0.5), el * 0.6 + R() * 0.2, L * (0.45 + R() * 0.3), pts[j].r * 0.7, 1);
      }
    }
  };
  for (let i = 0; i < P.limbs; i++) {
    const az = az0 + (i / P.limbs) * TAU + (R() - 0.5) * 0.7;
    limb(fork.clone().add(new V3(Math.cos(az) * P.r0 * 0.4, -R() * 0.4, Math.sin(az) * P.r0 * 0.4)), az, P.el + (R() - 0.5) * 0.3, P.L * (0.75 + R() * 0.4), P.r0 * 0.55, 0);
  }
  // topo da copa
  for (let k = 0; k < P.topFill; k++) {
    const a = R() * TAU, rr = R() * P.L * 0.5;
    clump(fol, R, { c: fork.clone().add(new V3(Math.cos(a) * rr, P.L * 0.55 + R() * P.L * 0.3, Math.sin(a) * rr)), size: P.clump, n: P.cards, rect, flat: P.flat, shade: 0.95, bend: P.sway * 0.7, spread: 0.25 });
  }
  return { bark: bark.build(), fol: fol.build(), r: P.r0 };
}

/** pinheiros: negro (inclinado pelo vento), vermelho (fuste alto) e conífera alpina cônica */
function buildPine(vi, R, low = false) {
  if (vi === 2) {
    // abeto alpino: cônico, galhos baixos e pendentes, verde-azulado (tingido por instância)
    const P = { H: 10, r0: 0.22, crown0: 0.1, lean: 0.01, flare: 0.5, lobes: 4, roots: 0, rootLen: [0.5, 1], rootR: 0.3, forks: 0, stubs: 3, branches: 22, crownW: 2.2, el: -0.05, droop: 0.25, clump: 1.35, cards: 4, flat: 0.45, fill: 3, rings: 8, radial: 7, cell: 'pine', profile: (f) => Math.pow(1 - f, 1.05) + 0.04 };
    return buildConifer(low ? lowConifer(P) : P, R);
  }
  const bark = new Geo(), fol = new Geo();
  const black = vi === 0;
  const H = black ? 11 : 16;
  const lean = black ? 0.45 : 0.1; // inclinação para +x (o vento dominante "esculpiu" a árvore)
  const axis = (h) => {
    const t = h / H;
    return new V3(Math.sin(t * Math.PI * 0.8) * lean * H * 0.45 + (black ? -Math.sin(t * 5) * 0.25 : Math.sin(t * 4) * 0.2), h, Math.sin(t * 3.3) * 0.25);
  };
  const r0 = black ? 0.3 : 0.26;
  const radius = (h) => r0 * (1 - 0.8 * (h / H)) * (1 + 0.5 * Math.exp(-h / 0.6));
  const tw = (p) => [Math.pow(p.y / H, 2) * 0.012 * H, 0];
  const path = [];
  for (let i = 0; i <= 10; i++) { const h = (H * 0.92 * i) / 10; path.push({ p: axis(h), r: radius(h) }); }
  tube(bark, path, {
    radial: 9, uRep: 2, vLen: 1.4, rfn: (t, a, p) => 1 + 0.07 * Math.sin(3 * a + p.y) + Math.exp(-p.y / 0.5) * 0.2 * Math.cos(4 * a),
    // pinheiro-vermelho: casca alaranjada no alto
    col: (p) => { const k = clamp01((p.y - H * 0.4) / (H * 0.4)) * (black ? 0.15 : 1); const a = 0.7 + 0.3 * clamp01(p.y / 3); return [a * (1 + 0.45 * k), a * (1 + 0.1 * k), a * (1 - 0.1 * k)]; },
    wind: tw,
  });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + R(), L = 1 + R();
    tube(bark, [{ p: new V3(0, 0.35, 0), r: r0 * 0.4 }, { p: new V3(Math.cos(a) * L * 0.5, 0.12, Math.sin(a) * L * 0.5), r: r0 * 0.25 }, { p: new V3(Math.cos(a) * L, -0.15, Math.sin(a) * L), r: 0.03 }], { radial: 5, vLen: 1.4, col: () => [0.6, 0.6, 0.6] });
  }
  const rect = (r) => cellRect('pine', r() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1]);
  const nb = black ? 9 : 8;
  const hStart = black ? H * 0.32 : H * 0.6;
  for (let k = 0; k < nb; k++) {
    const f = k / (nb - 1);
    const h = lerp(hStart, H * 0.9, f);
    // ramos preferem o lado de sotavento (+x)
    let az = (R() - 0.5) * (black ? 2.6 : TAU);
    if (black && R() < 0.25) az += Math.PI;
    const L = (black ? 3.6 : 3.2) * (1 - f * 0.5) * (0.7 + R() * 0.5);
    const el = black ? -0.05 + R() * 0.2 : 0.25 + R() * 0.3;
    const s0 = axis(h);
    const d = new V3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const mid = s0.clone().addScaledVector(d, L * 0.5).add(new V3(0, -0.15 * L * (black ? 1 : 0.3), 0));
    const end = s0.clone().addScaledVector(d, L).add(new V3(0, black ? -0.1 * L : 0.1 * L, 0));
    const bw = (p) => [Math.pow(p.y / H, 2) * 0.012 * H + p.distanceTo(s0) * 0.03, 0.1];
    tube(bark, [{ p: s0, r: 0.05 + 0.03 * L }, { p: mid, r: 0.04 + 0.01 * L }, { p: end, r: 0.015 }], { radial: 5, vLen: 1.4, col: () => [0.75, 0.75, 0.75], wind: bw });
    const out = new V3(d.x, 0, d.z).normalize();
    // almofadas planas de agulhas (nuvens)
    for (const [t, sz] of [[1, 1.0], [0.6, 0.75]]) {
      const c = (t === 1 ? end : mid).clone().add(new V3(0, 0.25, 0));
      if (low && t !== 1) continue;
      clump(fol, R, { c, size: 2.0 * sz * (low ? 1.25 : 1), n: low ? 3 : 7, rect, out, flat: 0.58, shade: 0.75 + 0.25 * f, bend: bw(c)[0], spread: 0.3, aspect: 0.75 });
    }
  }
  clump(fol, R, { c: axis(H * 0.95), size: 2.0, n: 6, rect, flat: 0.7, shade: 1, bend: 0.012 * H, spread: 0.3, aspect: 0.75 });
  return { bark: bark.build(), fol: fol.build(), r: r0 * 1.1 };
}

/** bambu: um colmo por instância (altura canônica 12 m, Ø 10 cm), anéis de nó na textura */
function buildBamboo(vi, R, low = false) {
  const G = new Geo(), F = new Geo();
  const H = [12, 11, 13][vi], r0 = [0.05, 0.045, 0.055][vi];
  const lean = [0.02, 0.05, 0.035][vi], arch = [0.5, 0.9, 0.7][vi];
  const az = R() * TAU;
  const axis = (y) => { const t = y / H; const off = lean * y + arch * Math.pow(t, 3); return new V3(Math.cos(az) * off, y, Math.sin(az) * off); };
  const bend = (p) => [Math.pow(clamp01(p.y / H), 1.8) * 0.55, 0];
  const path = [];
  for (let i = 0; i <= 10; i++) { const y = (H * i) / 10; path.push({ p: axis(y), r: r0 * (1 - 0.55 * Math.pow(i / 10, 1.3)) }); }
  if (low) for (let i = path.length - 2; i > 0; i -= 2) path.splice(i, 1);
  tube(G, path, { radial: low ? 3 : 6, uRep: 1, vLen: 0.34 + vi * 0.03, col: (p) => { const a = 0.78 + 0.22 * clamp01(p.y / 3); return [a, a, a]; }, wind: bend });
  // folhagem: ramos alternados nos nós do terço superior, leques pendentes
  const rect = (r) => cellRect('bamboo', r() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1]);
  const n = low ? 5 : 9;
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1);
    const y = lerp(H * 0.5, H * 0.97, f);
    const s0 = axis(y);
    const a = k * 2.6 + R() * 0.6;
    const L = (0.5 + 0.9 * Math.sin(Math.PI * (0.15 + 0.7 * f))) * (0.8 + R() * 0.4);
    const d = new V3(Math.cos(a), 0.5 + R() * 0.4, Math.sin(a)).normalize();
    const tip = s0.clone().addScaledVector(d, L);
    for (let j = low ? 1 : 0; j < 2; j++) {
      const c = s0.clone().lerp(tip, j ? 1 : 0.45);
      const sz = (0.95 + R() * 0.45) * (j ? 1 : 0.8) * (low ? 1.35 : 1);
      // cartão pendurado: topo no ramo, desce para fora
      const ax = new V3(-d.z, 0, d.x).normalize().applyAxisAngle(UP, (R() - 0.5) * 1.2);
      const ay = new V3(d.x * 0.5, -1, d.z * 0.5).normalize();
      const w0 = bend(c)[0];
      card(F, {
        c: c.clone().addScaledVector(ay, sz * 0.5), ax, ay: ay.clone().negate(), w: sz, h: sz, rect: rect(R),
        nrm: (p) => _cn.subVectors(p, s0).setY(0.3).normalize().lerp(UP, 0.3).normalize(),
        col: (p, x, fy) => { const v = 0.65 + 0.35 * f; return [v * (0.8 + 0.2 * fy), v * (0.8 + 0.2 * fy), v * 0.8]; },
        wind: (p, fy) => [w0 + 0.05 * (1 - fy), 1],
      });
    }
  }
  // tufo no ápice
  clump(F, R, { c: axis(H * 0.99).add(new V3(0, -0.3, 0)), size: 1.2, n: low ? 1 : 3, rect, flat: 0.1, shade: 1, bend: 0.55, spread: 0.2 });
  return { culm: G.build(), fol: F.build(), r: r0 };
}

/** planta rasteira de cartões cruzados ancorados na base (capim, susuki, juncos, flores, arroz) */
function buildTuft({ rect, n = 3, h = 0.5, w = 0.6, segs = 1, curl = 0.1, bendTop = 0.08, tilt = 0.15, spread = 0.05 }, R) {
  const G = new Geo();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI + R() * 0.4;
    const ax = new V3(Math.cos(a), 0, Math.sin(a));
    const lean = new V3(-ax.z, 0, ax.x).multiplyScalar((R() - 0.5) * 2 * tilt);
    const ay = new V3(lean.x, 1, lean.z).normalize();
    const c = new V3((R() - 0.5) * spread, 0, (R() - 0.5) * spread);
    const cdir = new V3(-ax.z, 0, ax.x).multiplyScalar((R() < 0.5 ? -1 : 1) * curl * h);
    const sz = 0.85 + R() * 0.3;
    card(G, {
      c, ax, ay, w: w * sz, h: h * sz, rect: typeof rect === 'function' ? rect(R) : rect, bottom: true, segs, curl: cdir,
      nrm: (p, f) => _cn.set(p.x * 0.6, 1.2, p.z * 0.6).normalize(),
      col: (p, x, f) => { const a = 0.85 + 0.25 * f; return [a, a, a]; },
      wind: (p, f) => [f * f * bendTop, f * 0.6],
    });
  }
  return G.build();
}
function buildFern(vi, R) {
  const G = new Geo();
  const n = [13, 16, 10][vi], L = [1.1, 1.3, 0.9][vi], up = [1.15, 1.0, 1.3][vi];
  const rect = cellRect('fern');
  for (let k = 0; k < n; k++) {
    const az = (k / n) * TAU + R() * 0.5;
    const out = new V3(Math.cos(az), 0, Math.sin(az));
    const side = new V3(-out.z, 0, out.x);
    const len = L * (0.75 + R() * 0.4), wid = len * 0.55;
    const e0 = up + (R() - 0.5) * 0.3;
    const segs = 4, start = G.count;
    let p = new V3().addScaledVector(out, 0.04);
    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      const e = e0 - f * f * 1.5;
      if (s) p = p.clone().add(new V3(out.x * Math.cos(e), Math.sin(e), out.z * Math.cos(e)).multiplyScalar(len / segs));
      const tang = new V3(out.x * Math.cos(e), Math.sin(e), out.z * Math.cos(e));
      const nn = new V3().crossVectors(side, tang).normalize();
      if (nn.y < 0) nn.negate();
      nn.lerp(UP, 0.4).normalize();
      const a = 0.72 + 0.4 * f;
      for (const x of [-0.5, 0.5]) {
        const q = p.clone().addScaledVector(side, x * wid).add(new V3(0, -Math.abs(x) * wid * 0.25 * f, 0));
        G.v(q, nn, cellRect('fern')[x < 0 ? 0 : 2], lerp(rect[1], rect[3], f), [a, a, a], [f * f * 0.06, f * 0.7]);
      }
    }
    for (let s = 0; s < segs; s++) { const a = start + s * 2; G.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return G.build();
}
function buildShrub(vi, R) {
  const bark = new Geo(), fol = new Geo();
  const W = [0.8, 0.7, 0.95][vi], H = [1.0, 0.85, 1.3][vi];
  const rect = vi === 0 ? cellRect('broad') : cellRect('azalea');
  for (let k = 0; k < 4; k++) {
    const a = R() * TAU;
    tube(bark, [{ p: new V3(0, 0, 0), r: 0.025 }, { p: new V3(Math.cos(a) * W * 0.3, H * 0.35, Math.sin(a) * W * 0.3), r: 0.01 }], { radial: 3, col: () => [0.6, 0.6, 0.6] });
  }
  // monte arredondado que encosta no chão
  const n = vi === 2 ? 9 : 8;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + R(), e = k < n / 2 ? R() * 0.3 : 0.4 + R() * 0.6;
    const c = new V3(Math.cos(a) * W * 0.55 * Math.cos(e), H * (0.24 + 0.5 * Math.sin(e)), Math.sin(a) * W * 0.55 * Math.cos(e));
    clump(fol, R, { c, size: W * 0.85, n: 2, rect, out: new V3(Math.cos(a), 0, Math.sin(a)), flat: 0.3, shade: 0.7 + 0.3 * (c.y / H), bend: 0.03, spread: 0.1 });
  }
  clump(fol, R, { c: new V3(0, H * 0.85, 0), size: W * 1.05, n: 2, rect, flat: 0.7, shade: 1, bend: 0.04 });
  return { bark: bark.build(), fol: fol.build() };
}
/** pedra: icosaedro deformado por ruído + cortes planos (faces de fratura), base enterrada */
function buildRock(vi, R, detail = 3) {
  const g0 = new THREE.IcosahedronGeometry(1, detail);
  g0.deleteAttribute('normal'); g0.deleteAttribute('uv');
  const g = mergeVertices(g0);
  const P = [
    { sx: 1.1, sy: 0.75, sz: 1, cuts: 3, n: 0.28 }, // pedregulho arredondado
    { sx: 1.5, sy: 0.5, sz: 1.1, cuts: 4, n: 0.2 }, // laje
    { sx: 1, sy: 0.9, sz: 0.85, cuts: 7, n: 0.22 }, // angular
    { sx: 0.9, sy: 1.2, sz: 0.8, cuts: 5, n: 0.25 }, // alto
  ][vi];
  const planes = [];
  for (let k = 0; k < P.cuts; k++) {
    const n = randUnit(R); n.y = n.y * 0.6 + (R() < 0.4 ? 0.5 : 0);
    planes.push([n.normalize(), 0.65 + R() * 0.25]);
  }
  const pos = g.attributes.position, p = new V3();
  const col = [];
  const seed = Math.floor(R() * 1000);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = fbm3(p.x * 1.3 + 7, p.y * 1.3, p.z * 1.3, seed, 4);
    p.multiplyScalar(1 + (n - 0.5) * 2 * P.n + (vnoise3(p.x * 5, p.y * 5, p.z * 5, seed + 3) - 0.5) * 0.06);
    for (const [pn, d] of planes) { const e = p.dot(pn) - d; if (e > 0) p.addScaledVector(pn, -e * 0.9); }
    p.set(p.x * P.sx, p.y * P.sy, p.z * P.sz);
    if (p.y < -0.25) p.y = -0.25 - (p.y + 0.25) * 0.15;
    pos.setXYZ(i, p.x, p.y, p.z);
    const a = 0.65 + 0.45 * n;
    col.push(a, a, a * 0.98);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2));
  g.setAttribute('aWind', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return { geo: g, r: Math.max(P.sx, P.sz) * 0.85 };
}
function buildMossMound(vi, R) {
  const g = buildRock(vi === 0 ? 0 : 1, R, 1).geo;
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) * 0.22 - 0.03);
  g.computeVertexNormals();
  return g;
}
function buildMossPatch(R) {
  const G = new Geo();
  const rect = cellRect('mossPatch');
  for (let k = 0; k < 2; k++) {
    const a = R() * TAU;
    card(G, { c: new V3((R() - 0.5) * 0.3, 0.02 + k * 0.01, (R() - 0.5) * 0.3), ax: new V3(Math.cos(a), 0, Math.sin(a)), ay: new V3(-Math.sin(a), 0, Math.cos(a)), w: 1.6 - k * 0.5, h: 1.6 - k * 0.5, rect, nrm: () => UP });
  }
  // o cartão deitado tem normal (ax × ay) = para baixo → inverte a ordem dos triângulos
  for (let i = 0; i < G.i.length; i += 3) { const t = G.i[i]; G.i[i] = G.i[i + 1]; G.i[i + 1] = t; }
  return G.build();
}
function buildLog(vi, R) {
  const G = new Geo();
  const L = [4.5, 6.5, 8.5][vi], r0 = [0.3, 0.38, 0.5][vi];
  const pts = [];
  const bow = (R() - 0.5) * 0.4;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, x = (t - 0.5) * L;
    pts.push({ p: new V3(x, r0 * 0.75 + Math.sin(t * Math.PI) * 0.05, Math.sin(t * Math.PI) * bow), r: r0 * (1 - 0.2 * t) * (1 + 0.15 * Math.exp(-t * 8)) });
  }
  const wood = [0.72, 0.6, 0.48];
  tube(G, pts, { radial: 9, uRep: 2, vLen: 2.4, rfn: (t, a) => 1 + 0.06 * Math.sin(3 * a + t * 9) + 0.04 * Math.sin(7 * a), col: () => [0.75, 0.75, 0.75], cap: true, capCol: wood });
  // tampa da outra ponta (lascada)
  const rev = pts.slice(0, 2).reverse().map((q) => ({ p: q.p.clone(), r: q.r }));
  rev[1].p.x -= 0.15;
  tube(G, rev, { radial: 9, uRep: 2, vLen: 2.4, col: () => [0.75, 0.75, 0.75], cap: true, capCol: wood });
  for (let k = 0; k < 3; k++) {
    const t = 0.2 + R() * 0.6, b = pts[Math.round(t * 8)];
    const a = R() * TAU;
    const d = new V3(0.3 * (R() - 0.5), Math.sin(a), Math.cos(a)).normalize();
    tube(G, [{ p: b.p.clone().addScaledVector(d, b.r * 0.8), r: 0.08 }, { p: b.p.clone().addScaledVector(d, b.r + 0.12 + R() * 0.25), r: 0.05 }], { radial: 4, vLen: 2.4, col: () => [0.7, 0.7, 0.7], cap: true, capCol: [0.5, 0.42, 0.32] });
  }
  return { geo: G.build(), L, r: r0 };
}
function buildStump(vi, R) {
  const G = new Geo();
  const r0 = [0.45, 0.6, 1.4][vi], H = [0.7, 1.1, 2.2][vi];
  const pts = [];
  for (let i = 0; i <= 4; i++) { const h = (H * i) / 4; pts.push({ p: new V3(0, h, 0), r: r0 * (1 + 0.6 * Math.exp(-h / (0.25 * r0 + 0.1))) }); }
  const ph = R() * TAU;
  tube(G, pts, {
    radial: vi === 2 ? 14 : 10, uRep: Math.max(1, Math.round(r0 * 4)), vLen: 2.4,
    rfn: (t, a, p) => 1 + Math.exp(-p.y / 0.4) * 0.3 * Math.pow(0.5 + 0.5 * Math.cos(5 * a + ph), 2) + 0.05 * Math.sin(7 * a),
    col: (p) => { const a = 0.6 + 0.4 * clamp01(p.y / 1); return [a, a, a]; }, cap: true, capCol: [0.58, 0.46, 0.34],
  });
  // borda irregular: lascas acima do corte
  const top = pts[4];
  const nsh = vi === 2 ? 12 : 7;
  for (let k = 0; k < nsh; k++) {
    const a = (k / nsh) * TAU + R() * 0.3, rr = top.r * 0.86;
    const b = new V3(Math.cos(a) * rr, H - 0.06, Math.sin(a) * rr);
    const sh = new V3(Math.cos(a) * 0.03, 0.06 + R() * R() * (vi === 2 ? 0.7 : 0.25), Math.sin(a) * 0.03);
    tube(G, [{ p: b, r: top.r * 0.2 }, { p: b.clone().add(sh), r: top.r * 0.05 }], { radial: 4, vLen: 2.4, col: () => [0.8, 0.75, 0.7], cap: true, capCol: [0.5, 0.42, 0.32] });
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + ph, L = r0 * (1.4 + R());
    tube(G, [{ p: new V3(0, 0.2, 0), r: r0 * 0.3 }, { p: new V3(Math.cos(a) * L * 0.6, 0.1, Math.sin(a) * L * 0.6), r: r0 * 0.18 }, { p: new V3(Math.cos(a) * L, -0.12, Math.sin(a) * L), r: 0.02 }], { radial: 5, vLen: 1.6, col: () => [0.6, 0.6, 0.6] });
  }
  return { geo: G.build(), r: r0 * 1.05 };
}

// ------------------------------------------------------------------------------- catálogo
// Cada espécie: nVar, parts(vi, R, opts) -> [{ geo, mat, cast, tint(h) }], colliders(inst, vi, parts)
const geoCache = new Map();
function cached(key, fn) {
  if (!geoCache.has(key)) geoCache.set(key, fn());
  return geoCache.get(key);
}
const KINDS = {
  cedar: {
    nVar: 3, sink: 0.05, lodDist: 55,
    parts: (vi, opts, low) => cached(`cedar${vi}${low ? 'L' : ''}`, () => {
      const t = buildConifer(low ? lowConifer(CEDARS[vi]) : CEDARS[vi], mulberry(101 + vi * 17));
      return [
        { geo: t.bark, mat: 'barkSugi', cast: true, tint: tintBark, r: t.r },
        { geo: t.fol, mat: 'foliage', cast: true, tint: (h) => tintGreen(h, 0.95) },
      ];
    }),
    collider: (inst, parts) => [{ x: inst.x, z: inst.z, r: parts[0].r * (inst.s ?? 1) }],
  },
  cedarYoung: {
    nVar: 3, sink: 0.03, lodDist: 40,
    parts: (vi, opts, low) => cached(`young${vi}${low ? 'L' : ''}`, () => {
      const R = mulberry(303 + vi * 13);
      const BP = { H: 6.5, fork: 1.6, r0: 0.13, lean: 0.05, limbs: 3, subs: 1, el: 0.95, arch: 0.6, L: 2.4, clump: 1.7, cards: 5, flat: 0.3, topFill: 3, sway: 0.12, rect: cellRect('broad') };
      const t = vi < 2 ? buildConifer(low ? lowConifer(YOUNG[vi]) : YOUNG[vi], R) : buildBroadleaf(low ? lowBroad(BP) : BP, R);
      return [
        { geo: t.bark, mat: vi < 2 ? 'barkSugi' : 'barkMaple', cast: true, tint: tintBark, r: t.r },
        { geo: t.fol, mat: 'foliage', cast: true, tint: (h) => tintGreen(h) },
      ];
    }),
    collider: (inst, parts) => [{ x: inst.x, z: inst.z, r: Math.max(0.15, parts[0].r * (inst.s ?? 1)) }],
  },
  maple: {
    nVar: 3, sink: 0.03, lodDist: 50,
    parts: (vi, opts, low) => {
      const season = opts.season === 'green' ? 'green' : 'autumn';
      return cached(`maple${vi}${season}${low ? 'L' : ''}`, () => {
        const R = mulberry(505 + vi * 29);
        const autumn = season === 'autumn';
        // tons por variante: 0 = vermelho profundo, 1 = mistura vermelho/laranja, 2 = laranja/amarelo
        const mix = [[0.85, 0.12], [0.55, 0.1], [0.25, 0.05]][vi];
        const rect = autumn
          ? (r) => { const x = r(); return cellRect(x < mix[0] ? 'mapleR' : x < 1 - mix[1] ? 'mapleY' : 'mapleG', r() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1]); }
          : (r) => cellRect('mapleG', r() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1]);
        const P = [
          { H: 7, fork: 1.4, r0: 0.15, lean: 0.06, limbs: 5, subs: 3, el: 0.95, arch: 0.4, L: 2.6, clump: 1.6, cards: 5, flat: 0.45, topFill: 5, sway: 0.18 },
          { H: 6, fork: 1.0, r0: 0.13, lean: 0.12, limbs: 5, subs: 3, el: 0.8, arch: 0.45, L: 2.4, clump: 1.5, cards: 5, flat: 0.5, topFill: 4, sway: 0.2 },
          { H: 8, fork: 1.9, r0: 0.17, lean: 0.03, limbs: 4, subs: 3, el: 1.05, arch: 0.35, L: 2.6, clump: 1.7, cards: 5, flat: 0.42, topFill: 6, sway: 0.16 },
        ][vi];
        const t = buildBroadleaf(low ? lowBroad({ ...P, rect }) : { ...P, rect }, R);
        return [
          { geo: t.bark, mat: 'barkMaple', cast: true, tint: tintBark, r: t.r },
          { geo: t.fol, mat: 'foliage', cast: true, tint: autumn ? (h) => new THREE.Color().setRGB(lerp(0.9, 1.1, h), lerp(0.85, 1.05, (h * 5.3) % 1), lerp(0.85, 1, (h * 3.7) % 1)) : (h) => tintGreen(h) },
        ];
      });
    },
    collider: (inst, parts) => [{ x: inst.x, z: inst.z, r: parts[0].r * 1.2 * (inst.s ?? 1) }],
  },
  pine: {
    nVar: 3, sink: 0.03, lodDist: 60,
    parts: (vi, opts, low) => cached(`pine${vi}${low ? 'L' : ''}`, () => {
      const t = buildPine(vi, mulberry(707 + vi * 31), low);
      return [
        { geo: t.bark, mat: vi === 2 ? 'barkSugi' : 'barkPine', cast: true, tint: tintBark, r: t.r },
        { geo: t.fol, mat: 'foliage', cast: true, tint: vi === 2 ? (h) => new THREE.Color().setRGB(lerp(0.7, 0.8, h), lerp(0.85, 0.92, h), lerp(0.9, 1.0, h)) : (h) => tintGreen(h, 0.95) },
      ];
    }),
    collider: (inst, parts) => [{ x: inst.x, z: inst.z, r: parts[0].r * (inst.s ?? 1) }],
  },
  bamboo: {
    nVar: 3, sink: 0.02, lodDist: 30,
    parts: (vi, opts, low) => cached(`bamboo${vi}${low ? 'L' : ''}`, () => {
      const t = buildBamboo(vi, mulberry(909 + vi * 7), low);
      return [
        {
          geo: t.culm, mat: 'bamboo', cast: true, r: t.r,
          // verde, verde-amarelado e colmos velhos verde-acinzentados
          tint: (h) => {
            const x = (h * 13.7) % 1;
            const c = x < 0.55 ? [0.5, 0.66, 0.3] : x < 0.82 ? [0.66, 0.7, 0.33] : [0.5, 0.55, 0.42];
            const k = 0.9 + 0.2 * h;
            return new THREE.Color().setRGB(c[0] * k, c[1] * k, c[2] * k);
          },
        },
        { geo: t.fol, mat: 'foliage', cast: true, tint: (h) => tintGreen(h, 1.0) },
      ];
    }),
    collider: (inst, parts) => [{ x: inst.x, z: inst.z, r: 0.1 * (inst.s ?? 1) }],
  },
  fern: {
    nVar: 3,
    parts: (vi) => cached(`fern${vi}`, () => [{ geo: buildFern(vi, mulberry(1111 + vi)), mat: 'ground', cast: false, tint: (h) => tintGreen(h, 0.95) }]),
  },
  grass: {
    nVar: 2,
    parts: (vi) => cached(`grass${vi}`, () => [{ geo: buildTuft({ rect: cellRect('grass'), n: 3, h: [0.36, 0.26][vi], w: [0.75, 0.6][vi], segs: 1, curl: 0.12, bendTop: 0.06 }, mulberry(1201 + vi)), mat: 'ground', cast: false, tint: (h) => { const c = tintGreen(h); if (h > 0.85) c.setRGB(1.05, 1.0, 0.8); return c; } }]),
  },
  grassTall: {
    nVar: 2,
    parts: (vi) => cached(`susuki${vi}`, () => [{ geo: buildTuft({ rect: (r) => cellRect('susuki', r() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1]), n: 4, h: [1.6, 1.25][vi], w: 1.3, segs: 3, curl: 0.18, bendTop: 0.22, tilt: 0.2 }, mulberry(1301 + vi)), mat: 'ground', cast: true, tint: (h) => tintNeutral(h, 0.1) }]),
  },
  flowers: {
    nVar: 4,
    parts: (vi) => cached(`flowers${vi}`, () => {
      if (vi === 3 && LIB.M.atlas) {
        // flores do atlas pronto (espigas roxas / amarelas e brancas)
        const R = mulberry(1409);
        const rect = (r) => { const c = r() < 0.5 ? [2, 1] : [3, 1]; return [c[0] / 4, 1 - (c[1] + 1) / 4, (c[0] + 1) / 4, 1 - c[1] / 4]; };
        return [{ geo: buildTuft({ rect, n: 2, h: 0.55, w: 0.5, segs: 1, bendTop: 0.06 }, R), mat: 'atlas', cast: false, tint: (h) => tintNeutral(h, 0.1).multiply(new THREE.Color(0.85, 0.85, 0.85)) }];
      }
      const sub = [[0, 0, 1 / 3, 1], [1 / 3, 0, 2 / 3, 1], [2 / 3, 0, 1, 1], [0, 0, 1 / 3, 1]][vi];
      return [{ geo: buildTuft({ rect: cellRect('flowers', sub), n: 2, h: 0.5, w: 0.3, segs: 1, bendTop: 0.05 }, mulberry(1401 + vi)), mat: 'ground', cast: false, tint: (h) => tintNeutral(h, 0.08) }];
    }),
  },
  shrub: {
    nVar: 3,
    parts: (vi) => cached(`shrub${vi}`, () => {
      const t = buildShrub(vi, mulberry(1501 + vi));
      return [
        { geo: t.bark, mat: 'barkMaple', cast: false, tint: tintBark },
        { geo: t.fol, mat: 'foliage', cast: true, tint: vi === 2 ? (h) => new THREE.Color().setRGB(1.05, 0.95, 1.0) : (h) => tintGreen(h) },
      ];
    }),
  },
  moss: {
    nVar: 3,
    parts: (vi) => cached(`moss${vi}`, () => vi < 2
      ? [{ geo: buildMossMound(vi, mulberry(1601 + vi)), mat: 'mossMound', cast: false, tint: (h) => tintGreen(h, 0.95) }]
      : [{ geo: buildMossPatch(mulberry(1603)), mat: 'decal', cast: false, tint: (h) => tintGreen(h, 0.9) }]),
  },
  mossRock: {
    nVar: 4, sink: 0.05,
    parts: (vi) => cached(`rock${vi}`, () => {
      const t = buildRock(vi, mulberry(1701 + vi * 3));
      return [{ geo: t.geo, mat: 'rock', cast: true, r: t.r, tint: (h) => { const k = lerp(0.62, 0.85, h); return new THREE.Color().setRGB(k * 1.02, k, k * 0.95); } }];
    }),
    scale: (inst, h) => [1 + (h - 0.5) * 0.3, 1 + ((h * 7.1) % 1 - 0.5) * 0.4, 1],
    collider: (inst, parts, sc) => {
      const r = parts[0].r * (inst.s ?? 1) * Math.max(sc[0], sc[2]);
      return r >= 0.45 ? [{ x: inst.x, z: inst.z, r }] : [];
    },
  },
  log: {
    nVar: 3, sink: 0.12,
    parts: (vi) => cached(`log${vi}`, () => { const t = buildLog(vi, mulberry(1801 + vi)); return [{ geo: t.geo, mat: 'wood', cast: true, tint: tintBark, L: t.L, r: t.r }]; }),
    collider: (inst, parts) => {
      const s = inst.s ?? 1, L = parts[0].L * s, r = parts[0].r * s;
      const n = Math.max(2, Math.round(L));
      const c = Math.cos(inst.r ?? 0), sn = Math.sin(inst.r ?? 0);
      const out = [];
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * L;
        // rotação em torno de y: (x, 0) → (x cos, -x sin)
        out.push({ x: inst.x + x * c, z: inst.z - x * sn, r });
      }
      return out;
    },
  },
  stump: {
    nVar: 3, sink: 0.05,
    parts: (vi) => cached(`stump${vi}`, () => { const t = buildStump(vi, mulberry(1901 + vi)); return [{ geo: t.geo, mat: 'wood', cast: true, tint: tintBark, r: t.r }]; }),
    collider: (inst, parts) => [{ x: inst.x, z: inst.z, r: parts[0].r * (inst.s ?? 1) }],
  },
  riceTuft: {
    nVar: 2,
    parts: (vi) => cached(`rice${vi}`, () => [{ geo: buildTuft({ rect: cellRect('rice'), n: 3, h: [0.5, 0.28][vi], w: [0.45, 0.4][vi], segs: 1, bendTop: 0.04, spread: 0.12 }, mulberry(2001 + vi)), mat: 'ground', cast: false, tint: (h) => tintNeutral(h, 0.12) }]),
  },
  reeds: {
    nVar: 2,
    parts: (vi) => cached(`reeds${vi}`, () => [{ geo: buildTuft({ rect: (r) => cellRect('reeds', r() < 0.5 ? [0, 0, 1, 1] : [1, 0, 0, 1]), n: 4, h: [2.1, 1.6][vi], w: 1.1, segs: 3, curl: 0.06, bendTop: 0.25, tilt: 0.08, spread: 0.25 }, mulberry(2101 + vi)), mat: 'ground', cast: true, tint: (h) => tintNeutral(h, 0.1) }]),
  },
};
export const FLORA_KINDS = Object.keys(KINDS);
/** biblioteca carregada (texturas/materiais) — para depuração e ajustes finos */
export const vegetationLibrary = () => LIB;

function needLib() {
  if (!LIB) throw new Error('vegetacao: chame await loadVegetation() antes de criar plantas');
  return LIB;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _p = new V3(), _e = new THREE.Euler();

/**
 * Cria um conjunto instanciado de uma espécie.
 * instances: [{ x, y, z, s, r, v }] (y = altura do chão no ponto; v escolhe a variante e o tom).
 * opts: { season: 'autumn' | 'green' (bordo), castShadow, receiveShadow, colliders (default true),
 *        cell (m: divide em blocos para o frustum culling), lod (default true), lodDistance (m),
 *        farShadows (default false: a versão de longe não projeta sombra) }
 * Retorna { object, update(t, wind, viewer?), colliders, stats }.
 * LOD: árvores e bambus têm uma versão leve de longe. Ela só entra em ação quando `update` recebe
 * `viewer` ({ x, z }, p. ex. a câmera); sem isso tudo fica no detalhe total.
 */
export function createFlora(kind, instances, opts = {}) {
  const lib = needLib();
  const def = KINDS[kind];
  if (!def) throw new Error(`vegetacao: espécie desconhecida "${kind}"`);
  const root = new THREE.Group();
  root.name = `flora:${kind}`;
  const groups = new Map();
  const colliders = [];
  const cell = opts.cell ?? 0;
  const lodable = !!def.lodDist && opts.lod !== false;
  const lod2 = (opts.lodDistance ?? def.lodDist ?? 0) ** 2;
  for (const inst of instances) {
    const v = inst.v ?? hash2(inst.x, inst.z);
    const vi = Math.min(def.nVar - 1, Math.floor(clamp01(v) * def.nVar));
    const key = cell ? `${vi}|${Math.floor(inst.x / cell)}|${Math.floor(inst.z / cell)}` : `${vi}`;
    if (!groups.has(key)) groups.set(key, { vi, list: [] });
    groups.get(key).list.push(inst);
  }
  let tris = 0, trisFar = 0, calls = 0;
  const recs = [];
  const mkMeshes = (parts, n, tag) =>
    parts.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geo, lib.M[part.mat], n);
      mesh.castShadow = opts.castShadow ?? part.cast;
      mesh.receiveShadow = opts.receiveShadow ?? true;
      if (lib.D[part.mat]) mesh.customDepthMaterial = lib.D[part.mat];
      mesh.name = `${kind}:${part.mat}${tag}`;
      root.add(mesh);
      return mesh;
    });
  const triCount = (g) => (g.index ? g.index.count / 3 : g.attributes.position.count / 3);
  for (const { vi, list } of groups.values()) {
    const n = list.length;
    const parts = def.parts(vi, opts, false);
    const far = lodable ? def.parts(vi, opts, true) : null;
    const meshes = mkMeshes(parts, n, '');
    const farMeshes = far ? mkMeshes(far, n, ':lod') : [];
    // de longe não projeta sombra (normalmente já está fora do alcance do mapa de sombra)
    if (!opts.farShadows) for (const m of farMeshes) m.castShadow = false;
    calls += meshes.length + farMeshes.length;
    tris += parts.reduce((a, p) => a + triCount(p.geo), 0) * n;
    if (far) trisFar += far.reduce((a, p) => a + triCount(p.geo), 0) * n;
    const mats = new Float32Array(n * 16);
    const cols = parts.map(() => new Float32Array(n * 3));
    const col = new THREE.Color();
    list.forEach((inst, i) => {
      const h = hash2(inst.x * 1.7, inst.z * 1.3, 5);
      const s = inst.s ?? 1;
      const sc = def.scale ? def.scale(inst, h) : [1, 1, 1];
      _p.set(inst.x, (inst.y ?? 0) - (def.sink ?? 0) * s, inst.z);
      _q.setFromEuler(_e.set(0, inst.r ?? 0, 0));
      _s.set(s * sc[0], s * sc[1], s * sc[2]);
      _m.compose(_p, _q, _s);
      _m.toArray(mats, i * 16);
      parts.forEach((part, k) => {
        if (part.tint) col.copy(part.tint(h)); else col.setRGB(1, 1, 1);
        col.toArray(cols[k], i * 3);
      });
      if (def.collider && opts.colliders !== false) colliders.push(...def.collider(inst, parts, sc));
    });
    const all = [...meshes, ...farMeshes];
    for (const mesh of all) {
      const k = all.indexOf(mesh) % meshes.length;
      mesh.instanceMatrix.array.set(mats);
      mesh.setColorAt(0, col); // cria instanceColor
      mesh.instanceColor.array.set(cols[k]);
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere(); // com todas as instâncias: continua válido quando `count` diminui
    }
    for (const m of farMeshes) m.count = 0;
    recs.push({ list, meshes, farMeshes, mats, cols });
  }
  let lastX = Infinity, lastZ = Infinity, nearNow = instances.length;
  function relod(vx, vz) {
    nearNow = 0;
    for (const r of recs) {
      let a = 0, b = 0;
      r.list.forEach((inst, i) => {
        const near = (inst.x - vx) ** 2 + (inst.z - vz) ** 2 < lod2;
        const ms = near ? r.meshes : r.farMeshes, j = near ? a++ : b++;
        ms.forEach((m, k) => {
          m.instanceMatrix.array.set(r.mats.subarray(i * 16, i * 16 + 16), j * 16);
          m.instanceColor.array.set(r.cols[k].subarray(i * 3, i * 3 + 3), j * 3);
        });
      });
      for (const m of r.meshes) { m.count = a; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
      for (const m of r.farMeshes) { m.count = b; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
      nearNow += a;
    }
  }
  const stats = { instances: instances.length, triangles: tris, trianglesLod: trisFar, drawCalls: calls };
  return {
    object: root,
    colliders,
    stats,
    /** t em segundos; wind = { dir: [x, z], strength }; viewer = { x, z } liga o LOD */
    update(t, wind = WIND, viewer) {
      setWind(t, wind);
      if (lodable && viewer && (viewer.x - lastX) ** 2 + (viewer.z - lastZ) ** 2 > 9) {
        lastX = viewer.x; lastZ = viewer.z;
        relod(viewer.x, viewer.z);
        stats.near = nearNow;
      }
    },
    dispose() { root.traverse((o) => o.isInstancedMesh && o.dispose()); },
  };
}

/** triângulos por instância de cada variante (para orçamento) */
export function floraTriangles(kind, opts = {}) {
  needLib();
  const def = KINDS[kind];
  const out = [];
  for (let vi = 0; vi < def.nVar; vi++)
    out.push(def.parts(vi, opts, !!opts.low).reduce((a, p) => a + (p.geo.index ? p.geo.index.count / 3 : p.geo.attributes.position.count / 3), 0));
  return out;
}

// ------------------------------------------------------------------------ folhas caindo
/**
 * Folhas que giram e descem num cilindro (centro, raio, altura) e renascem no alto.
 * Todo o movimento é no vertex shader: 1 draw call, zero custo de CPU por folha.
 */
export function createFallingLeaves({ center = { x: 0, y: 0, z: 0 }, radius = 20, height = 12, count = 150, color = 'red', size = 0.11 } = {}) {
  const lib = needLib();
  const c = Array.isArray(center) ? { x: center[0], y: center[1], z: center[2] } : center;
  const plane = new THREE.PlaneGeometry(size, size);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  geo.setAttribute('normal', plane.attributes.normal);
  geo.setAttribute('uv', plane.attributes.uv);
  geo.instanceCount = count;
  const seeds = new Float32Array(count * 4), uvo = new Float32Array(count * 2);
  const R = mulberry(4242 + count);
  // quadrantes da célula "leaves": 0 vermelho, 1 laranja, 2 amarelo, 3 verde
  const choice = { red: [0, 0, 1], green: [3], yellow: [2, 2, 1], orange: [1, 1, 0, 2] }[color] ?? [0, 1];
  for (let i = 0; i < count; i++) {
    seeds.set([R(), R(), R(), R()], i * 4);
    const q = choice[Math.floor(R() * choice.length)];
    uvo.set([q % 2, Math.floor(q / 2)], i * 2);
  }
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.setAttribute('aQuad', new THREE.InstancedBufferAttribute(uvo, 2));
  const [i0, j0] = CELLS.leaves;
  const uniforms = {
    uLT: { value: 0 },
    uCenter: { value: new V3(c.x, c.y ?? 0, c.z) },
    uBox: { value: new THREE.Vector2(radius, height) },
    uCell: { value: new THREE.Vector4(i0 / 4, 1 - (j0 + 1) / 4, 1 / 8, 1 / 8) },
    uLWind: { value: new V3(0.8, 0.6, 1) },
  };
  const mat = new THREE.MeshStandardMaterial({ map: lib.T.foliage, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aSeed; attribute vec2 aQuad;
uniform float uLT; uniform vec3 uCenter; uniform vec2 uBox; uniform vec4 uCell; uniform vec3 uLWind;
mat3 lfRot( vec3 a, float ang ) { float s = sin( ang ), c = cos( ang ), o = 1.0 - c;
  return mat3( a.x*a.x*o + c, a.y*a.x*o + a.z*s, a.z*a.x*o - a.y*s,
               a.x*a.y*o - a.z*s, a.y*a.y*o + c, a.z*a.y*o + a.x*s,
               a.x*a.z*o + a.y*s, a.y*a.z*o - a.x*s, a.z*a.z*o + c ); }
float lfH( float n ) { return fract( sin( n ) * 43758.5453 ); }`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
  vMapUv = uCell.xy + ( vec2( aQuad.x, 1.0 - aQuad.y ) + uv ) * uCell.zw;
#endif`)
      .replace('#include <beginnormal_vertex>', `
  float lfSp = 0.55 + aSeed.z * 0.5;
  float lfTt = uLT * lfSp / uBox.y + aSeed.y;
  float lfCy = floor( lfTt ), lfF = fract( lfTt );
  vec3 lfAx = normalize( vec3( lfH( aSeed.x * 91.0 ) - 0.5, lfH( aSeed.w * 37.0 ) - 0.5 + 0.3, lfH( aSeed.z * 53.0 ) - 0.5 ) );
  mat3 lfR = lfRot( lfAx, uLT * ( 1.5 + aSeed.w * 3.0 ) + aSeed.x * 6.28 );
  vec3 objectNormal = lfR * normal;`)
      .replace('#include <begin_vertex>', `
  float lfA = lfH( aSeed.x * 17.0 + lfCy * 1.7 ) * 6.2832, lfRr = sqrt( lfH( aSeed.y * 29.0 + lfCy * 3.1 ) ) * uBox.x;
  vec3 lfBase = uCenter + vec3( cos( lfA ) * lfRr, uBox.y * ( 1.0 - lfF ), sin( lfA ) * lfRr );
  float lfDrift = lfF * uBox.y * 0.35 * uLWind.z;
  lfBase.xz += uLWind.xy * lfDrift + vec2( sin( uLT * 1.3 + aSeed.w * 20.0 ), cos( uLT * 1.1 + aSeed.x * 20.0 ) ) * 0.5;
  float lfK = smoothstep( 0.0, 0.04, lfF ) * smoothstep( 1.0, 0.96, lfF );
  vec3 transformed = lfR * position * lfK + lfBase;`);
  };
  mat.customProgramCacheKey = () => 'veg-leaves';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'fallingLeaves';
  return {
    object: mesh,
    update(t, dt, wind = WIND) {
      uniforms.uLT.value = t;
      const [dx, dz] = wind.dir ?? WIND.dir, l = Math.hypot(dx, dz) || 1;
      uniforms.uLWind.value.set(dx / l, dz / l, wind.strength ?? 1);
    },
    setCenter(x, y, z) { uniforms.uCenter.value.set(x, y, z); },
  };
}

// ------------------------------------------------------------------- cobertura do chão
/**
 * Mancha de plantas rasteiras que acompanha um ponto (câmera/jogador). Cada espécie tem uma grade
 * toroidal fixa no mundo: ao andar, só as linhas/colunas que saíram da janela são reposicionadas,
 * e a borda some suavemente no shader (sem "pop").
 * { heightAt(x, z), maskAt(x, z) -> 0..1, density = 1 (multiplicador), radius = 22,
 *   kinds = [{ kind, density (por m²), scale: [min, max] } | 'grass'], seed }
 * update(t, wind, centerX, centerZ)
 */
export function createGroundCover({ heightAt = () => 0, maskAt = null, density = 1, kinds, radius = 22, seed = 7, season } = {}) {
  const lib = needLib();
  const DEF = { grass: 3.5, flowers: 0.25, fern: 0.12, grassTall: 0.06, moss: 0.15, riceTuft: 1.5, reeds: 0.6, shrub: 0.03 };
  kinds = (kinds ?? ['grass', 'flowers']).map((k) => (typeof k === 'string' ? { kind: k } : k));
  const fade = { value: new V3(0, 0, radius) };
  const root = new THREE.Group();
  root.name = 'groundCover';
  const layers = [];
  const matCache = new Map();
  const fadeMat = (name) => {
    if (matCache.has(name)) return matCache.get(name);
    const src = lib.M[name];
    const isFol = name === 'ground' || name === 'foliage' || name === 'atlas';
    const m = new THREE.MeshStandardMaterial({ map: src.map, alphaTest: src.alphaTest, side: src.side, roughness: src.roughness, vertexColors: true, polygonOffset: src.polygonOffset, polygonOffsetFactor: src.polygonOffsetFactor, polygonOffsetUnits: src.polygonOffsetUnits });
    const f = { ...(src.userData.veg ?? {}), wind: 1, fade };
    if (!isFol) delete f.foliage;
    patch(m, f);
    matCache.set(name, m);
    return m;
  };
  let tris = 0;
  kinds.forEach((kd, ki) => {
    const def = KINDS[kd.kind];
    const dens = (kd.density ?? DEF[kd.kind] ?? 0.5) * density;
    for (let vi = 0; vi < def.nVar; vi++) {
      const parts = def.parts(vi, { season });
      const d = 1 / Math.sqrt(dens / def.nVar);
      const N = Math.min(160, Math.ceil((2 * radius) / d) + 1);
      const sc = kd.scale ?? [0.7, 1.3];
      const meshes = parts.map((part) => {
        const mesh = new THREE.InstancedMesh(part.geo, fadeMat(part.mat), N * N);
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.name = `cover:${kd.kind}${vi}`;
        root.add(mesh);
        tris += (part.geo.index.count / 3) * N * N;
        return mesh;
      });
      layers.push({ def, parts, meshes, d, N, sc, salt: seed * 131 + ki * 17 + vi * 7, ci: new Int32Array(N).fill(-1e9), cj: new Int32Array(N).fill(-1e9), first: true });
    }
  });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const col = new THREE.Color();
  function place(L, a, b, i, j) {
    const idx = a * L.N + b;
    const h = hi(i, j, L.salt);
    const x = (i + hi(i, j, L.salt + 1)) * L.d, z = (j + hi(i, j, L.salt + 2)) * L.d;
    let keep = h < 0.92;
    if (keep && maskAt) keep = hi(i, j, L.salt + 3) < maskAt(x, z);
    if (!keep) { for (const m of L.meshes) m.setMatrixAt(idx, zero); return; }
    const s = lerp(L.sc[0], L.sc[1], hi(i, j, L.salt + 4));
    _p.set(x, heightAt(x, z) - 0.02, z);
    _q.setFromEuler(_e.set(0, h * TAU * 7, 0));
    _s.set(s, s, s);
    _m.compose(_p, _q, _s);
    L.meshes.forEach((m, k) => {
      m.setMatrixAt(idx, _m);
      if (L.first) { col.copy(L.parts[k].tint ? L.parts[k].tint(hi(i, j, L.salt + 5)) : col.setRGB(1, 1, 1)); m.setColorAt(idx, col); }
    });
  }
  const colChanged = new Uint8Array(160), rowChanged = new Uint8Array(160);
  function recenter(cx, cz) {
    for (const L of layers) {
      const N = L.N;
      const i0 = Math.floor(cx / L.d) - (N >> 1), j0 = Math.floor(cz / L.d) - (N >> 1);
      let any = false;
      for (let a = 0; a < N; a++) {
        const i = i0 + ((((a - i0) % N) + N) % N);
        colChanged[a] = i !== L.ci[a] ? 1 : 0;
        if (colChanged[a]) { L.ci[a] = i; any = true; }
        const j = j0 + ((((a - j0) % N) + N) % N);
        rowChanged[a] = j !== L.cj[a] ? 1 : 0;
        if (rowChanged[a]) { L.cj[a] = j; any = true; }
      }
      if (!any) continue;
      // cores por instância não dependem da posição na janela: pintadas uma vez (variação vem do hash da 1ª célula)
      for (let a = 0; a < N; a++)
        for (let b = 0; b < N; b++)
          if (L.first || colChanged[a] || rowChanged[b]) place(L, a, b, L.ci[a], L.cj[b]);
      for (const m of L.meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (L.first && m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      L.first = false;
    }
  }
  return {
    object: root,
    stats: { triangles: tris, drawCalls: layers.reduce((a, L) => a + L.meshes.length, 0), instances: layers.reduce((a, L) => a + L.N * L.N, 0) },
    update(t, wind = WIND, centerX = 0, centerZ = 0) {
      setWind(t, wind);
      fade.value.set(centerX, centerZ, radius);
      recenter(centerX, centerZ);
    },
  };
}
