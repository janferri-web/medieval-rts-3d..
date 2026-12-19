// Monstros da Missão 1 («A Prova da Floresta»): Lobo Cinzento (`mo.lobo`), Javali de Musgo (`mo.javali`),
// Aranha da Névoa (`mo.aranha`), Centopeia Gigante (`mo.centopeia`),
// Urso de Cicatriz (`mo.urso`) e Víbora do Capim (`mo.cobra`).
// Procedurais e low-poly (facetados): uma malha com esqueleto por monstro e uma textura-paleta pequena.
// Exportados para glTF binário por lamina-godot/tools/exportar-personagens.cjs --monstros, que grava
// lamina-godot/assets/personagens/monstros/<id>.glb e monstros/clipes.json.
//
// Convenções (iguais às dos personagens): metros, +Y para cima, o monstro olha para +Z, origem no chão
// entre as patas. Ossos com rotação de repouso identidade: cada clipe é uma rotação local por osso
// (Euler XYZ) mais o deslocamento de `root`/`hips`. Clipes no lugar (sem deslocamento líquido): a
// simulação move o ator; `velocidadeModelo` diz a velocidade que casa com a passada do clipe.
// Pele rígida por peça (um osso), com mistura entre dois ou três ossos no tronco, pescoço e cauda.
//
// Orçamento: lobo e javali ≤ 3 000 triângulos, urso ≤ 4 000, cobra ≤ 1 000, aranha ≤ 2 500, centopeia ≤ 5 000; paleta de 256 px (8 × 8 células).
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

const V = (x, y, z) => new T.Vector3(x, y, z);
const TAU = Math.PI * 2;
const sat = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => sat(x) * sat(x) * (3 - 2 * sat(x));
/** janela suave 0→1→0 entre a e b */
const bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin((Math.PI * (u - a)) / (b - a)));
/** sobe de 0 a 1 entre a e b */
const rise = (u, a, b) => ease((u - a) / (b - a));
const FPS = 30;

// ------------------------------------------------------------------------------ primitivas (triângulos)
/** tubo facetado por anéis: rings = [{c:Vector3, rx, ry}], n lados, tampas nas pontas */
function loft(rings, n = 6, { capA = true, capB = true } = {}) {
  const tris = [];
  const pts = rings.map((r, i) => {
    const prev = rings[Math.max(0, i - 1)].c, next = rings[Math.min(rings.length - 1, i + 1)].c;
    const dir = next.clone().sub(prev).normalize();
    const ref = Math.abs(dir.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0);
    const side = new T.Vector3().crossVectors(ref, dir).normalize();
    const up = new T.Vector3().crossVectors(dir, side).normalize();
    const ring = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + Math.PI / n;
      ring.push(r.c.clone().addScaledVector(side, Math.cos(a) * r.rx).addScaledVector(up, Math.sin(a) * r.ry));
    }
    return ring;
  });
  for (let i = 0; i + 1 < pts.length; i++) {
    const A = pts[i], B = pts[i + 1];
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      tris.push([A[k], A[k2], B[k2]], [A[k], B[k2], B[k]]);
    }
  }
  const out = [];
  const cap = (R, c) => {
    for (let k = 0; k < n; k++) out.push([c, R[k], R[(k + 1) % n]]);
  };
  const L = rings.length - 1;
  if (capA) cap(pts[0], rings[0].c.clone().addScaledVector(rings[0].c.clone().sub(rings[1].c).normalize(), Math.min(rings[0].rx, rings[0].ry) * 0.35));
  if (capB) cap(pts[L], rings[L].c.clone().addScaledVector(rings[L].c.clone().sub(rings[L - 1].c).normalize(), Math.min(rings[L].rx, rings[L].ry) * 0.35));
  // orientação: faces do tubo para fora do eixo; tampas para fora da ponta
  const body = tris.map((t, j) => {
    const i = Math.floor(j / (2 * n));
    const axis = rings[i].c.clone().lerp(rings[i + 1].c, 0.5);
    return orient(t, axis);
  });
  const caps = out.map((t, j) => orient(t, j < (capA ? n : 0) ? rings[0].c.clone().lerp(rings[1].c, 0.5) : rings[L].c.clone().lerp(rings[L - 1].c, 0.5)));
  return body.concat(caps);
}
const _e1 = new T.Vector3(), _e2 = new T.Vector3(), _n = new T.Vector3(), _m = new T.Vector3();
/** vira a face para fora do ponto `center` */
function orient(t, center) {
  _e1.subVectors(t[1], t[0]);
  _e2.subVectors(t[2], t[0]);
  _n.crossVectors(_e1, _e2);
  _m.copy(t[0]).add(t[1]).add(t[2]).multiplyScalar(1 / 3).sub(center);
  return _n.dot(_m) < 0 ? [t[0], t[2], t[1]] : t;
}
/** cone facetado da base (centro a, raio r) à ponta b */
function cone(a, b, r, n = 4, ry = r) {
  return loft([{ c: a, rx: r, ry }, { c: a.clone().lerp(b, 0.999), rx: 0.0005, ry: 0.0005 }], n, { capB: false });
}
/** icosaedro achatado (musgo, nariz, olhos) */
function blob(c, rx, ry = rx, rz = rx, detail = 0) {
  const g = new T.IcosahedronGeometry(1, detail).toNonIndexed();
  const p = g.attributes.position;
  const tris = [];
  for (let i = 0; i < p.count; i += 3) {
    const t = [];
    for (let j = 0; j < 3; j++) t.push(V(p.getX(i + j) * rx + c.x, p.getY(i + j) * ry + c.y, p.getZ(i + j) * rz + c.z));
    tris.push(orient(t, c));
  }
  return tris;
}
/** chapéu de cogumelo: cúpula baixa de n lados com tampa de baixo */
function capDome(c, r, h, n = 7) {
  const tris = [];
  const top = c.clone().add(V(0, h, 0));
  const ring = [], ring2 = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    ring.push(c.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r)));
    ring2.push(c.clone().add(V(Math.cos(a) * r * 0.7, h * 0.7, Math.sin(a) * r * 0.7)));
  }
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    tris.push([ring[k], ring2[k2], ring2[k]], [ring[k], ring[k2], ring2[k2]], [ring2[k], ring2[k2], top], [ring[k], c, ring[k2]]);
  }
  const cc = c.clone().add(V(0, h * 0.3, 0));
  return tris.map((t) => orient(t, cc));
}
const centroidOf = (ps) => ps.reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / ps.length);

// ------------------------------------------------------------------------------ paleta (textura)
const CELL = 32, GRID = 8, TEX = CELL * GRID; // 256 px
function hash(x, y, s = 0) {
  const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
/** paleta: [{cor, ruido, riscas (pelo: traços), escuro, manchas, manchaCor, listras (cicatriz), losangos (cobra)}] */
function paleta(nome, cells) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = TEX;
  const g = cv.getContext("2d");
  const img = g.createImageData(TEX, TEX);
  const col = (h) => new T.Color(h);
  cells.forEach((c, i) => {
    const cx = (i % GRID) * CELL, cy = Math.floor(i / GRID) * CELL;
    const base = col(c.cor), esc = c.escuro ? col(c.escuro) : base.clone().multiplyScalar(0.7);
    for (let y = 0; y < CELL; y++)
      for (let x = 0; x < CELL; x++) {
        const k = 1 + (hash(cx + x, cy + y, i) - 0.5) * (c.ruido ?? 0.12);
        const cc = base.clone().multiplyScalar(k);
        if (c.riscas) {
          const s = hash(cx + x, 7, i);
          if ((y + Math.floor(s * 32)) % 9 < 4 && s > 0.45) cc.lerp(esc, c.riscas);
        }
        if (c.manchas) {
          const m = hash(Math.floor((cx + x) / 4), Math.floor((cy + y) / 4), i + 3);
          if (m > 0.72) cc.lerp(col(c.manchaCor), c.manchas);
        }
        if (c.listras) {
          // três riscos diagonais claros (cicatriz de garra)
          const d = (x + y * 0.8) % 11;
          if (d < 2.2 && y > 3 && y < CELL - 3) cc.lerp(col(c.listraCor), c.listras);
        }
        if (c.losangos) {
          const dx = Math.abs(((x + 8) % 16) - 8), dy = Math.abs(((y + 8) % 16) - 8);
          const r = dx + dy;
          if (r > 4 && r < 8) cc.lerp(col(c.losangoCor), c.losangos);
        }
        const o = ((cy + y) * TEX + cx + x) * 4;
        img.data[o] = Math.min(255, cc.r * 255);
        img.data[o + 1] = Math.min(255, cc.g * 255);
        img.data[o + 2] = Math.min(255, cc.b * 255);
        img.data[o + 3] = 255;
      }
  });
  g.putImageData(img, 0, 0);
  const tex = new T.Texture(cv);
  tex.name = nome;
  tex.flipY = false; // UV do glTF: v = 0 no topo (linha 0 do canvas)
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------------------ montagem da malha com pele
/**
 * esqueleto: [[nome, pai, posição absoluta de repouso]]; peças: [{tris, osso | pele(p)→[[osso,w]…], cel | cel(n,c)}]
 * devolve { grupo, ossos(Map), malha, tris, abs }
 */
function montar(id, esqueleto, pecas, tex) {
  const bones = new Map(), abs = new Map(), order = [];
  for (const [n, pai, p] of esqueleto) {
    const b = new T.Bone();
    b.name = n;
    const ap = V(...p);
    abs.set(n, ap);
    b.position.copy(pai ? ap.clone().sub(abs.get(pai)) : ap);
    if (pai) bones.get(pai).add(b);
    bones.set(n, b);
    order.push(b);
  }
  const idx = new Map(order.map((b, i) => [b.name, i]));
  const pos = [], nor = [], uv = [], si = [], sw = [];
  const e1 = new T.Vector3(), e2 = new T.Vector3(), nn = new T.Vector3();
  let nt = 0;
  for (const P of pecas) {
    for (const t of P.tris) {
      e1.subVectors(t[1], t[0]);
      e2.subVectors(t[2], t[0]);
      nn.crossVectors(e1, e2);
      if (nn.lengthSq() < 1e-14) continue;
      nn.normalize();
      const c = centroidOf(t.map((v) => v.clone()));
      const cel = typeof P.cel === "function" ? P.cel(nn, c) : P.cel;
      const cu = (cel % GRID) + 0.5, cvv = Math.floor(cel / GRID) + 0.5;
      for (const v of t) {
        pos.push(v.x, v.y, v.z);
        nor.push(nn.x, nn.y, nn.z);
        // UV contínua dentro da célula (função suave da posição): vértices iguais têm a mesma UV, e o
        // pelo/escama da paleta corre pelo corpo sem a colcha de retalhos de uma UV por face
        const ou = 0.36 * Math.sin(v.x * 9.1 + v.z * 3.3 + v.y * 1.7), ov = 0.36 * Math.sin(v.y * 7.3 + v.z * 11.9 - v.x * 2.3);
        uv.push((cu + ou) / GRID, (cvv + ov) / GRID);
        let w = typeof P.pele === "function" ? P.pele(v) : [[P.osso, 1]];
        w = w.filter((x) => x[1] > 1e-4).slice(0, 4);
        const s = w.reduce((q, x) => q + x[1], 0);
        for (let k = 0; k < 4; k++) {
          if (w[k] && !idx.has(w[k][0])) throw new Error(`${id}: osso desconhecido ${w[k][0]}`);
          si.push(w[k] ? idx.get(w[k][0]) : 0);
          sw.push(w[k] ? w[k][1] / s : 0);
        }
      }
      nt++;
    }
  }
  suavizarNormais(pos, nor);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(si, 4));
  g.setAttribute("skinWeight", new T.Float32BufferAttribute(sw, 4));
  const mat = new T.MeshStandardMaterial({ name: id + "_pelo", map: tex, roughness: 0.92, metalness: 0 });
  const mesh = new T.SkinnedMesh(g, mat);
  mesh.name = "corpo";
  const grupo = new T.Group();
  grupo.name = id;
  grupo.add(order[0]);
  grupo.add(mesh);
  grupo.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(order));
  return { grupo, ossos: bones, malha: mesh, tris: nt, abs };
}

/**
 * Normais suaves (como as dos humanos): cada vértice soma as normais das faces que tocam a mesma
 * posição, menos as que dobram mais que `vinco` graus (olho, dente e quinas fortes continuam nítidos).
 */
function suavizarNormais(pos, nor, vinco = 68) {
  const lim = Math.cos((vinco * Math.PI) / 180);
  const grupos = new Map();
  const n = pos.length / 3;
  const chave = (i) => `${Math.round(pos[i * 3] * 2000)},${Math.round(pos[i * 3 + 1] * 2000)},${Math.round(pos[i * 3 + 2] * 2000)}`;
  for (let i = 0; i < n; i++) {
    const k = chave(i);
    let g = grupos.get(k);
    if (!g) grupos.set(k, (g = []));
    g.push(i);
  }
  const face = nor.slice();
  for (const g of grupos.values()) {
    for (const i of g) {
      let x = 0, y = 0, z = 0;
      for (const j of g) {
        const d = face[i * 3] * face[j * 3] + face[i * 3 + 1] * face[j * 3 + 1] + face[i * 3 + 2] * face[j * 3 + 2];
        if (d >= lim) {
          x += face[j * 3];
          y += face[j * 3 + 1];
          z += face[j * 3 + 2];
        }
      }
      const l = Math.hypot(x, y, z) || 1;
      nor[i * 3] = x / l;
      nor[i * 3 + 1] = y / l;
      nor[i * 3 + 2] = z / l;
    }
  }
}

/** pele misturada ao longo de uma coordenada: pts = [[valor, osso]…] crescente */
function ao(eixo, pts) {
  return (v) => {
    const x = v[eixo];
    if (x <= pts[0][0]) return [[pts[0][1], 1]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, A] = pts[i], [b, B] = pts[i + 1];
      if (x <= b) {
        const k = ease((x - a) / (b - a));
        return [[A, 1 - k], [B, k]];
      }
    }
    return [[pts[pts.length - 1][1], 1]];
  };
}

// ------------------------------------------------------------------------------ clipes
/**
 * pose(u) → { osso: { r:[x,y,z] (rad, local), p:[dx,dy,dz] (só root/hips) } }; amostrada a 30 qps.
 * laço: o último quadro repete o primeiro (funções periódicas em u).
 */
function clipe(nome, dur, loop, pose, ossos, extra = {}) {
  const n = Math.max(2, Math.round(dur * FPS) + 1);
  const times = [], tracks = new Map();
  const q = new T.Quaternion(), e = new T.Euler();
  for (let i = 0; i < n; i++) {
    times.push((i / (n - 1)) * dur);
    const P = pose(i / (n - 1));
    for (const [bn, b] of ossos) {
      const o = P[bn] ?? {};
      const r = o.r ?? [0, 0, 0];
      e.set(r[0], r[1], r[2], "XYZ");
      q.setFromEuler(e);
      if (o.q) q.premultiply(o.q); // rotação extra em eixo qualquer (patas da aranha), aplicada depois
      if (!tracks.has(bn + ".q")) tracks.set(bn + ".q", []);
      tracks.get(bn + ".q").push(q.x, q.y, q.z, q.w);
      if (bn === "root" || bn === "hips" || bn === "fio") {
        const d = o.p ?? [0, 0, 0];
        if (!tracks.has(bn + ".p")) tracks.set(bn + ".p", []);
        tracks.get(bn + ".p").push(b.position.x + d[0], b.position.y + d[1], b.position.z + d[2]);
      }
    }
  }
  const T3 = [];
  for (const [k, v] of tracks) {
    const [bn, kind] = k.split(".");
    T3.push(kind === "q" ? new T.QuaternionKeyframeTrack(bn + ".quaternion", times, v) : new T.VectorKeyframeTrack(bn + ".position", times, v));
  }
  const c = new T.AnimationClip(nome, dur, T3);
  c.userData = { loop, ...extra };
  return c;
}

/**
 * passada de uma pata: fase φ (0..1), A = amplitude do balanço (rad), B = dobra na fase aérea.
 * rx > 0 leva o pé para trás (rotação em X com a pata pendurada em −Y).
 */
function pata(front, phi, A, B, lat = 0) {
  const s = Math.sin(TAU * phi);
  const lift = Math.max(0, Math.cos(TAU * phi)) ** 1.5;
  if (front) return { U: [-A * s, 0, lat], M: [B * lift, 0, 0], L: [B * 0.6 * lift, 0, 0] };
  return { U: [-A * s - 0.1 * lift, 0, lat], M: [-B * 0.7 * lift, 0, 0], L: [B * lift, 0, 0] };
}
/** fases na ordem fl, fr, hl, hr */
function patas(out, fases, A, B) {
  [["fl", true], ["fr", true], ["hl", false], ["hr", false]].forEach(([n, f], i) => {
    const p = pata(f, fases[i], A, B);
    soma(out, n + "U", p.U);
    soma(out, n + "M", p.M);
    soma(out, n + "L", p.L);
  });
  return out;
}
const add = (a, b) => (a ? [a[0] + b[0], a[1] + b[1], a[2] + b[2]] : [...b]);
/** soma uma rotação (e um deslocamento) a um osso numa pose */
function soma(P, osso, r = [0, 0, 0], p = null) {
  P[osso] = P[osso] ?? {};
  P[osso].r = add(P[osso].r, r);
  if (p) P[osso].p = add(P[osso].p, p);
  return P;
}
/** soma uma rotação de `ang` rad no eixo `eixo` (espaço do pai, ossos em repouso identidade) */
function gira(P, osso, eixo, ang) {
  P[osso] = P[osso] ?? {};
  const q = new T.Quaternion().setFromAxisAngle(eixo, ang);
  P[osso].q = P[osso].q ? q.multiply(P[osso].q) : q;
  return P;
}
/** velocidade da passada (m/s) para amplitude A, comprimento da pata L, ciclo dur (k: ganho do galope) */
const passo = (A, L, dur, k = 1) => (2 * L * Math.sin(A) * k) / dur;
/** cor pela normal: dorso em cima, ventre embaixo */
const pelo = (top, mid, bot, ky = 0.45, kb = -0.35) => (n) => (n.y > ky ? top : n.y < kb ? bot : mid);

// ============================================================================== LOBO CINZENTO
const LOBO_OSSOS = [
  ["root", null, [0, 0, 0]],
  ["hips", "root", [0, 0.72, -0.3]],
  ["spine", "hips", [0, 0.73, -0.02]],
  ["chest", "spine", [0, 0.74, 0.24]],
  ["neck", "chest", [0, 0.8, 0.4]],
  ["head", "neck", [0, 0.94, 0.55]],
  ["jaw", "head", [0, 0.9, 0.6]],
  ["tail1", "hips", [0, 0.75, -0.46]],
  ["tail2", "tail1", [0, 0.68, -0.62]],
  ["tail3", "tail2", [0, 0.57, -0.74]],
  ["flU", "chest", [0.1, 0.64, 0.3]],
  ["flM", "flU", [0.1, 0.38, 0.27]],
  ["flL", "flM", [0.1, 0.14, 0.31]],
  ["frU", "chest", [-0.1, 0.64, 0.3]],
  ["frM", "frU", [-0.1, 0.38, 0.27]],
  ["frL", "frM", [-0.1, 0.14, 0.31]],
  ["hlU", "hips", [0.1, 0.66, -0.32]],
  ["hlM", "hlU", [0.1, 0.42, -0.22]],
  ["hlL", "hlM", [0.1, 0.19, -0.37]],
  ["hrU", "hips", [-0.1, 0.66, -0.32]],
  ["hrM", "hrU", [-0.1, 0.42, -0.22]],
  ["hrL", "hrM", [-0.1, 0.19, -0.37]],
];
const LC = { dorso: 0, flanco: 1, ventre: 2, escuro: 3, olho: 4, dente: 5, colar: 6, orelha: 7, pata: 8, boca: 9 };
const LOBO_PALETA = [
  { cor: "#4f5257", ruido: 0.16, riscas: 0.45, escuro: "#2c2e31" }, // dorso (sela escura)
  { cor: "#86847e", ruido: 0.14, riscas: 0.35, escuro: "#5d5b56" }, // flanco
  { cor: "#c8bfab", ruido: 0.1, riscas: 0.2, escuro: "#a39a87" }, // ventre/bochecha
  { cor: "#1c1c1e", ruido: 0.08 }, // nariz, lábios
  { cor: "#f0c23a", ruido: 0.04 }, // olho
  { cor: "#ece6d6", ruido: 0.05 }, // dentes
  { cor: "#64625e", ruido: 0.18, riscas: 0.5, escuro: "#3a3937" }, // colar de pelos
  { cor: "#7c605a", ruido: 0.08 }, // dentro da orelha
  { cor: "#a29e95", ruido: 0.12, riscas: 0.25, escuro: "#7a766e" }, // patas
  { cor: "#5a2a2a", ruido: 0.08 }, // boca
];

function loboPecas() {
  const P = [];
  P.push({
    tris: loft([
      { c: V(0, 0.72, -0.52), rx: 0.07, ry: 0.08 },
      { c: V(0, 0.71, -0.4), rx: 0.125, ry: 0.13 },
      { c: V(0, 0.69, -0.14), rx: 0.11, ry: 0.12 },
      { c: V(0, 0.68, 0.12), rx: 0.135, ry: 0.17 },
      { c: V(0, 0.69, 0.3), rx: 0.13, ry: 0.18 },
      { c: V(0, 0.74, 0.44), rx: 0.09, ry: 0.12 },
    ], 8),
    pele: ao("z", [[-0.36, "hips"], [-0.02, "spine"], [0.26, "chest"]]),
    cel: pelo(LC.dorso, LC.flanco, LC.ventre),
  });
  P.push({
    tris: loft([
      { c: V(0, 0.77, 0.36), rx: 0.1, ry: 0.12 },
      { c: V(0, 0.86, 0.47), rx: 0.085, ry: 0.1 },
      { c: V(0, 0.94, 0.55), rx: 0.07, ry: 0.075 },
    ], 6),
    pele: ao("z", [[0.37, "chest"], [0.45, "neck"], [0.55, "head"]]),
    cel: pelo(LC.dorso, LC.colar, LC.ventre, 0.3, -0.4),
  });
  // colar de pelos (tufos para trás)
  for (let i = 0; i < 7; i++) {
    const a = -0.35 + (i / 6) * (Math.PI + 0.7);
    const dx = Math.cos(a), dy = Math.sin(a);
    P.push({ tris: cone(V(dx * 0.09, 0.86 + dy * 0.1, 0.46), V(dx * 0.15, 0.84 + dy * 0.15, 0.33), 0.045, 4, 0.03), osso: "neck", cel: dy > 0.3 ? LC.dorso : LC.colar });
  }
  // crânio e focinho
  P.push({
    tris: loft([
      { c: V(0, 0.96, 0.5), rx: 0.065, ry: 0.065 },
      { c: V(0, 0.975, 0.56), rx: 0.085, ry: 0.075 },
      { c: V(0, 0.965, 0.625), rx: 0.068, ry: 0.06 },
      { c: V(0, 0.945, 0.7), rx: 0.042, ry: 0.04 },
      { c: V(0, 0.935, 0.775), rx: 0.03, ry: 0.03 },
    ], 6),
    osso: "head",
    cel: (n, c) => (c.z > 0.74 && n.y > -0.2 ? LC.escuro : n.y > 0.4 ? LC.dorso : n.y < -0.3 ? LC.ventre : LC.flanco),
  });
  P.push({ tris: blob(V(0, 0.945, 0.785), 0.018, 0.014, 0.012), osso: "head", cel: LC.escuro });
  for (const s of [1, -1]) {
    P.push({ tris: cone(V(s * 0.07, 0.93, 0.57), V(s * 0.11, 0.9, 0.52), 0.03, 4), osso: "head", cel: LC.ventre });
    P.push({ tris: blob(V(s * 0.052, 0.99, 0.625), 0.014, 0.01, 0.012), osso: "head", cel: LC.olho });
    P.push({ tris: cone(V(s * 0.045, 1.015, 0.535), V(s * 0.062, 1.12, 0.515), 0.032, 4, 0.016), osso: "head", cel: LC.dorso });
    P.push({ tris: cone(V(s * 0.045, 1.02, 0.548), V(s * 0.06, 1.09, 0.532), 0.018, 3, 0.006), osso: "head", cel: LC.orelha });
    P.push({ tris: cone(V(s * 0.02, 0.925, 0.755), V(s * 0.02, 0.895, 0.758), 0.006, 3), osso: "head", cel: LC.dente });
  }
  P.push({
    tris: loft([
      { c: V(0, 0.905, 0.6), rx: 0.045, ry: 0.025 },
      { c: V(0, 0.9, 0.69), rx: 0.034, ry: 0.02 },
      { c: V(0, 0.905, 0.765), rx: 0.022, ry: 0.014 },
    ], 5),
    osso: "jaw",
    cel: (n) => (n.y > 0.5 ? LC.boca : LC.ventre),
  });
  for (const s of [1, -1]) P.push({ tris: cone(V(s * 0.016, 0.912, 0.75), V(s * 0.016, 0.94, 0.752), 0.005, 3), osso: "jaw", cel: LC.dente });
  P.push({
    tris: loft([
      { c: V(0, 0.75, -0.46), rx: 0.035, ry: 0.035 },
      { c: V(0, 0.69, -0.6), rx: 0.06, ry: 0.065 },
      { c: V(0, 0.58, -0.72), rx: 0.06, ry: 0.06 },
      { c: V(0, 0.46, -0.8), rx: 0.035, ry: 0.035 },
      { c: V(0, 0.38, -0.83), rx: 0.012, ry: 0.012 },
    ], 6),
    pele: ao("y", [[0.47, "tail3"], [0.62, "tail2"], [0.72, "tail1"]]),
    cel: (n, c) => (c.y < 0.45 ? LC.escuro : n.y > 0.2 ? LC.dorso : LC.flanco),
  });
  const perna = (s) => {
    const L = s > 0 ? "l" : "r";
    const x = s * 0.1;
    return [
      { tris: loft([{ c: V(x, 0.7, 0.3), rx: 0.05, ry: 0.07 }, { c: V(x, 0.52, 0.29), rx: 0.045, ry: 0.055 }, { c: V(x, 0.38, 0.27), rx: 0.03, ry: 0.035 }], 5), osso: "f" + L + "U", cel: LC.flanco },
      { tris: loft([{ c: V(x, 0.38, 0.27), rx: 0.028, ry: 0.03 }, { c: V(x, 0.14, 0.31), rx: 0.022, ry: 0.024 }], 5), osso: "f" + L + "M", cel: LC.pata },
      { tris: loft([{ c: V(x, 0.14, 0.31), rx: 0.022, ry: 0.024 }, { c: V(x, 0.04, 0.33), rx: 0.024, ry: 0.024 }], 5), osso: "f" + L + "L", cel: LC.pata },
      { tris: blob(V(x, 0.025, 0.35), 0.03, 0.022, 0.042), osso: "f" + L + "L", cel: (n, c) => (c.z > 0.37 && n.y < 0.3 ? LC.escuro : LC.pata) },
      { tris: loft([{ c: V(x * 1.05, 0.72, -0.3), rx: 0.06, ry: 0.1 }, { c: V(x, 0.56, -0.26), rx: 0.055, ry: 0.075 }, { c: V(x, 0.42, -0.22), rx: 0.035, ry: 0.04 }], 5), osso: "h" + L + "U", cel: pelo(LC.dorso, LC.flanco, LC.ventre, 0.5, -0.5) },
      { tris: loft([{ c: V(x, 0.42, -0.22), rx: 0.032, ry: 0.035 }, { c: V(x, 0.19, -0.37), rx: 0.022, ry: 0.025 }], 5), osso: "h" + L + "M", cel: LC.flanco },
      { tris: loft([{ c: V(x, 0.19, -0.37), rx: 0.022, ry: 0.024 }, { c: V(x, 0.04, -0.34), rx: 0.024, ry: 0.024 }], 5), osso: "h" + L + "L", cel: LC.pata },
      { tris: blob(V(x, 0.025, -0.32), 0.03, 0.022, 0.042), osso: "h" + L + "L", cel: (n, c) => (c.z > -0.3 && n.y < 0.3 ? LC.escuro : LC.pata) },
    ];
  };
  P.push(...perna(1), ...perna(-1));
  return P;
}

/** deitado de lado (gira em Z sobre o flanco), patas dobradas — k = 0..1 */
function deitado(P, k, alt = 0.6, ergue = 0.12) {
  soma(P, "root", [0, 0, -1.45 * k], [alt * k, ergue * k, 0]);
  soma(P, "neck", [-0.2 * k, 0, 0.3 * k]);
  soma(P, "head", [0.1 * k, 0, 0.3 * k]);
  for (const n of ["fl", "fr"]) soma(P, n + "U", [-0.4 * k, 0, 0]), soma(P, n + "M", [0.8 * k, 0, 0]);
  for (const n of ["hl", "hr"]) soma(P, n + "U", [-0.5 * k, 0, 0]), soma(P, n + "M", [-0.5 * k, 0, 0]), soma(P, n + "L", [0.9 * k, 0, 0]);
  soma(P, "tail1", [0.2 * k, 0, 0]);
}

function loboClipes(o) {
  const C = [];
  const LEG = 0.62;
  C.push(clipe("loIdle", 2.4, true, (u) => {
    const P = {};
    const s = Math.sin(TAU * u), s2 = Math.sin(TAU * 2 * u);
    soma(P, "spine", [0.02 * s2, 0, 0]);
    soma(P, "chest", [-0.02 * s2, 0, 0]);
    soma(P, "hips", [0, 0, 0], [0, 0.006 * s2, 0]);
    soma(P, "neck", [0.05 + 0.04 * s, 0.12 * Math.sin(TAU * u + 1), 0]);
    soma(P, "head", [-0.05 * s, 0.1 * Math.sin(TAU * u + 1.4), 0.04 * s]);
    soma(P, "jaw", [0.03 + 0.03 * Math.max(0, s2), 0, 0]);
    soma(P, "tail1", [0.35, 0.15 * s, 0]);
    soma(P, "tail2", [0.1, 0.18 * Math.sin(TAU * u - 0.6), 0]);
    soma(P, "tail3", [0.05, 0.2 * Math.sin(TAU * u - 1.2), 0]);
    return P;
  }, o));
  {
    const A = 0.42, dur = 0.8;
    C.push(clipe("loWalk", dur, true, (u) => {
      const P = patas({}, [u, u + 0.5, u + 0.5, u], A, 0.7);
      const b = Math.cos(TAU * 2 * u);
      soma(P, "hips", [0, 0.04 * Math.sin(TAU * u), 0], [0, 0.012 * b, 0]);
      soma(P, "chest", [0, -0.04 * Math.sin(TAU * u), 0.02 * Math.sin(TAU * u)]);
      soma(P, "neck", [0.08 + 0.03 * b, 0, 0]);
      soma(P, "head", [-0.06, 0.03 * Math.sin(TAU * u), 0]);
      soma(P, "tail1", [0.3, 0.12 * Math.sin(TAU * u), 0]);
      soma(P, "tail2", [0.1, 0.12 * Math.sin(TAU * u - 0.8), 0]);
      return P;
    }, o, { speed: passo(A, LEG, dur) }));
  }
  {
    const A = 0.75, dur = 0.5;
    C.push(clipe("loRun", dur, true, (u) => {
      const P = patas({}, [u + 0.1, u, u + 0.55, u + 0.45], A, 1.1);
      const f = Math.sin(TAU * u);
      soma(P, "hips", [0.16 * f, 0, 0], [0, 0.05 * Math.sin(TAU * u + 1.2), 0]);
      soma(P, "spine", [-0.12 * f, 0, 0]);
      soma(P, "chest", [-0.1 * f, 0, 0]);
      soma(P, "neck", [0.2 + 0.12 * f, 0, 0]);
      soma(P, "head", [-0.15 - 0.08 * f, 0, 0]);
      soma(P, "jaw", [0.12, 0, 0]);
      soma(P, "tail1", [0.05 + 0.1 * f, 0, 0]);
      soma(P, "tail2", [-0.1, 0, 0]);
      return P;
    }, o, { speed: passo(A, LEG, dur, 1.9) }));
  }
  // rondar de lado: olha para o alvo (+Z), anda de lado, baixo, rosnando
  for (const [nome, s] of [["loStrafeL", 1], ["loStrafeR", -1]]) {
    C.push(clipe(nome, 1.0, true, (u) => {
      const P = {};
      const fases = [u, u + 0.5, u + 0.5, u];
      ["fl", "fr", "hl", "hr"].forEach((n, i) => {
        const sw = Math.sin(TAU * fases[i]), lift = Math.max(0, Math.cos(TAU * fases[i])) ** 1.5;
        soma(P, n + "U", [0.05 * lift, 0, -s * 0.22 * sw]);
        soma(P, n + "M", [(n[0] === "f" ? 0.5 : -0.35) * lift, 0, 0]);
        soma(P, n + "L", [0.3 * lift, 0, 0]);
      });
      soma(P, "root", [0, 0, 0], [0, -0.05 + 0.01 * Math.cos(TAU * 2 * u), 0]);
      soma(P, "hips", [0.08, 0, s * 0.03 * Math.sin(TAU * u)]);
      soma(P, "chest", [-0.06, 0, 0]);
      soma(P, "neck", [0.28, 0, 0]);
      soma(P, "head", [-0.18, 0, 0]);
      soma(P, "jaw", [0.18 + 0.04 * Math.sin(TAU * 4 * u), 0, 0]);
      soma(P, "tail1", [0.55, 0, 0]);
      soma(P, "tail2", [0.2, 0.06 * Math.sin(TAU * u), 0]);
      return P;
    }, o, { speed: 1.1, lateral: s, nota: "anda de lado para " + (s > 0 ? "+X (esquerda do lobo)" : "−X (direita do lobo)") + " olhando para +Z" }));
  }
  // morder: agacha (0–0,3), bote (0,3–0,5, impacto 0,5), recolhe
  C.push(clipe("loBite", 0.75, false, (u) => {
    const P = {};
    const crouch = rise(u, 0, 0.28) * (1 - rise(u, 0.3, 0.42));
    const lunge = rise(u, 0.3, 0.48) * (1 - rise(u, 0.62, 1));
    const open = rise(u, 0.15, 0.4) * (1 - rise(u, 0.46, 0.52));
    soma(P, "root", [0, 0, 0], [0, -0.1 * crouch + 0.05 * bump(u, 0.3, 0.55), -0.08 * crouch + 0.42 * lunge]);
    soma(P, "hips", [0.12 * crouch - 0.08 * lunge, 0, 0]);
    soma(P, "chest", [0.1 * crouch - 0.12 * lunge, 0, 0]);
    soma(P, "neck", [0.25 * crouch - 0.25 * lunge, 0, 0]);
    soma(P, "head", [-0.15 * crouch + 0.2 * lunge, 0, 0]);
    soma(P, "jaw", [0.55 * open + 0.04, 0, 0]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [-0.3 * crouch + 0.45 * lunge, 0, 0]), soma(P, n + "M", [-0.4 * crouch, 0, 0]), soma(P, n + "L", [0.5 * crouch - 0.2 * lunge, 0, 0]);
    for (const n of ["fl", "fr"]) soma(P, n + "U", [0.2 * crouch - 0.6 * lunge, 0, 0]), soma(P, n + "M", [0.5 * crouch + 0.2 * bump(u, 0.3, 0.45), 0, 0]);
    soma(P, "tail1", [0.4 - 0.5 * lunge, 0, 0]);
    return P;
  }, o, { events: [{ name: "impact", u: 0.5 }], alcance: 0.42, nota: "avanço curto: o corpo vai 0,42 m à frente e volta (sem deslocamento líquido)" }));
  {
    const A = 0.3, dur = 0.7;
    C.push(clipe("loRetreat", dur, true, (u) => {
      const P = patas({}, [-u, -u + 0.5, -u + 0.5, -u], A, 0.6);
      soma(P, "root", [0, 0, 0], [0, -0.04 + 0.01 * Math.cos(TAU * 2 * u), 0]);
      soma(P, "hips", [0.06, 0, 0]);
      soma(P, "neck", [0.25, 0, 0]);
      soma(P, "head", [-0.15, 0, 0]);
      soma(P, "jaw", [0.2, 0, 0]);
      soma(P, "tail1", [0.65, 0, 0]);
      return P;
    }, o, { speed: -passo(A, LEG, dur), nota: "recuo: anda para trás (−Z) de frente para o alvo" }));
  }
  C.push(clipe("loHit", 0.42, false, (u) => {
    const P = {};
    const k = bump(u, 0, 0.9) * (1 - u * 0.3);
    soma(P, "root", [0, 0, 0], [0.03 * k, -0.03 * k, -0.08 * k]);
    soma(P, "hips", [-0.06 * k, 0, 0.12 * k]);
    soma(P, "chest", [-0.1 * k, 0.15 * k, -0.15 * k]);
    soma(P, "neck", [-0.3 * k, 0.25 * k, 0]);
    soma(P, "head", [-0.2 * k, 0.15 * k, 0.2 * k]);
    soma(P, "jaw", [0.35 * k, 0, 0]);
    soma(P, "flU", [-0.2 * k, 0, 0.1 * k]);
    soma(P, "frU", [-0.15 * k, 0, 0.05 * k]);
    soma(P, "tail1", [0.6 * k, 0, 0]);
    return P;
  }, o));
  C.push(clipe("loFall", 1.6, false, (u) => {
    const P = {};
    deitado(P, rise(u, 0, 0.25) * (1 - rise(u, 0.6, 0.95)), 0.55, 0.1);
    soma(P, "jaw", [0.3 * bump(u, 0.05, 0.4), 0, 0]);
    soma(P, "root", [0, 0, 0], [0, 0.06 * bump(u, 0, 0.22), -0.15 * rise(u, 0, 0.3) * (1 - rise(u, 0.6, 1))]);
    return P;
  }, o, { events: [{ name: "chao", u: 0.22 }, { name: "levanta", u: 0.6 }], nota: "derrubado e levanta" }));
  C.push(clipe("loDeath", 1.5, false, (u) => {
    const P = {};
    const buckle = bump(u, 0, 0.35);
    soma(P, "root", [0, 0, 0], [0, -0.12 * buckle, 0]);
    for (const n of ["fl", "fr"]) soma(P, n + "M", [0.7 * buckle, 0, 0]);
    deitado(P, rise(u, 0.12, 0.5), 0.55, 0.1);
    soma(P, "neck", [0.35 * rise(u, 0.45, 0.8), 0, 0.2 * rise(u, 0.45, 0.8)]);
    soma(P, "head", [0.3 * rise(u, 0.5, 0.9), 0, 0]);
    soma(P, "jaw", [0.4 * bump(u, 0, 0.5) + 0.15 * rise(u, 0.6, 1), 0, 0]);
    return P;
  }, o, { events: [{ name: "chao", u: 0.5 }] }));
  return C;
}

// ============================================================================== JAVALI DE MUSGO
const JAVALI_OSSOS = [
  ["root", null, [0, 0, 0]],
  ["hips", "root", [0, 0.86, -0.55]],
  ["spine", "hips", [0, 0.92, -0.12]],
  ["chest", "spine", [0, 0.95, 0.3]],
  ["neck", "chest", [0, 0.9, 0.56]],
  ["head", "neck", [0, 0.82, 0.76]],
  ["jaw", "head", [0, 0.66, 0.84]],
  ["tail1", "hips", [0, 0.9, -0.82]],
  ["tail2", "tail1", [0, 0.78, -0.88]],
  ["flU", "chest", [0.18, 0.74, 0.4]],
  ["flM", "flU", [0.18, 0.42, 0.42]],
  ["flL", "flM", [0.18, 0.16, 0.43]],
  ["frU", "chest", [-0.18, 0.74, 0.4]],
  ["frM", "frU", [-0.18, 0.42, 0.42]],
  ["frL", "frM", [-0.18, 0.16, 0.43]],
  ["hlU", "hips", [0.17, 0.8, -0.55]],
  ["hlM", "hlU", [0.17, 0.47, -0.45]],
  ["hlL", "hlM", [0.17, 0.2, -0.58]],
  ["hrU", "hips", [-0.17, 0.8, -0.55]],
  ["hrM", "hrU", [-0.17, 0.47, -0.45]],
  ["hrL", "hrM", [-0.17, 0.2, -0.58]],
];
const JC = { dorso: 0, flanco: 1, ventre: 2, cerda: 3, musgo: 4, musgo2: 5, chapeu: 6, chapeu2: 7, haste: 8, presa: 9, casco: 10, focinho: 11, olho: 12, boca: 13 };
const JAVALI_PALETA = [
  { cor: "#55402f", ruido: 0.18, riscas: 0.5, escuro: "#33261b" }, // dorso
  { cor: "#755a44", ruido: 0.16, riscas: 0.4, escuro: "#4e3a2b" }, // flanco
  { cor: "#8c765f", ruido: 0.12, riscas: 0.25, escuro: "#6c5a48" }, // ventre
  { cor: "#1f1712", ruido: 0.1 }, // cerdas da crina
  { cor: "#4f6e28", ruido: 0.3, manchas: 0.5, manchaCor: "#7c9a3a" }, // musgo
  { cor: "#6f8f33", ruido: 0.25, manchas: 0.4, manchaCor: "#3f5a1e" }, // musgo claro
  { cor: "#b3442a", ruido: 0.1, manchas: 0.8, manchaCor: "#ead9b6" }, // chapéu vermelho com pintas
  { cor: "#c98b3c", ruido: 0.12 }, // chapéu ocre
  { cor: "#e0d4b4", ruido: 0.06 }, // haste
  { cor: "#f0e7cf", ruido: 0.05 }, // presas (claras)
  { cor: "#18120e", ruido: 0.06 }, // cascos
  { cor: "#7c534a", ruido: 0.08 }, // disco do focinho
  { cor: "#e0742a", ruido: 0.04 }, // olho
  { cor: "#4a2020", ruido: 0.06 }, // boca
];
const ossoDorso = (z) => (z > 0.1 ? "chest" : z > -0.35 ? "spine" : "hips");

function javaliPecas() {
  const P = [];
  P.push({
    tris: loft([
      { c: V(0, 0.84, -0.86), rx: 0.12, ry: 0.13 },
      { c: V(0, 0.83, -0.72), rx: 0.24, ry: 0.27 },
      { c: V(0, 0.84, -0.4), rx: 0.3, ry: 0.32 },
      { c: V(0, 0.88, -0.05), rx: 0.33, ry: 0.37 },
      { c: V(0, 0.91, 0.26), rx: 0.34, ry: 0.41 },
      { c: V(0, 0.88, 0.5), rx: 0.29, ry: 0.35 },
      { c: V(0, 0.86, 0.64), rx: 0.22, ry: 0.27 },
    ], 9),
    pele: ao("z", [[-0.55, "hips"], [-0.12, "spine"], [0.3, "chest"], [0.62, "neck"]]),
    cel: pelo(JC.dorso, JC.flanco, JC.ventre, 0.55, -0.45),
  });
  P.push({
    tris: loft([
      { c: V(0, 0.86, 0.6), rx: 0.2, ry: 0.24 },
      { c: V(0, 0.8, 0.8), rx: 0.16, ry: 0.18 },
      { c: V(0, 0.72, 0.98), rx: 0.095, ry: 0.1 },
      { c: V(0, 0.69, 1.07), rx: 0.08, ry: 0.075 },
    ], 7, { capB: false }),
    pele: ao("z", [[0.6, "neck"], [0.76, "head"]]),
    cel: (n, c) => (c.z > 0.95 && n.y < 0.5 ? JC.focinho : n.y > 0.4 ? JC.dorso : JC.flanco),
  });
  P.push({ tris: loft([{ c: V(0, 0.69, 1.065), rx: 0.08, ry: 0.075 }, { c: V(0, 0.69, 1.09), rx: 0.075, ry: 0.07 }], 7, { capA: false }), osso: "head", cel: JC.focinho });
  P.push({ tris: loft([{ c: V(0, 0.68, 0.76), rx: 0.11, ry: 0.06 }, { c: V(0, 0.63, 0.92), rx: 0.075, ry: 0.04 }, { c: V(0, 0.63, 1.0), rx: 0.05, ry: 0.025 }], 6), osso: "jaw", cel: (n) => (n.y > 0.5 ? JC.boca : JC.ventre) });
  for (const s of [1, -1]) {
    // presas curvas e claras (de baixo, grandes; de cima, menores)
    P.push({ tris: loft([{ c: V(s * 0.07, 0.65, 0.95), rx: 0.024, ry: 0.024 }, { c: V(s * 0.115, 0.7, 1.0), rx: 0.019, ry: 0.019 }, { c: V(s * 0.14, 0.79, 0.99), rx: 0.01, ry: 0.01 }, { c: V(s * 0.13, 0.85, 0.95), rx: 0.002, ry: 0.002 }], 4), osso: "jaw", cel: JC.presa });
    P.push({ tris: cone(V(s * 0.06, 0.7, 1.0), V(s * 0.1, 0.73, 1.04), 0.012, 3), osso: "head", cel: JC.presa });
    P.push({ tris: blob(V(s * 0.12, 0.86, 0.84), 0.018, 0.014, 0.016), osso: "head", cel: JC.olho });
    P.push({ tris: cone(V(s * 0.12, 0.98, 0.68), V(s * 0.2, 1.1, 0.6), 0.05, 4, 0.025), osso: "head", cel: JC.dorso });
    P.push({ tris: blob(V(s * 0.03, 0.7, 1.092), 0.013, 0.016, 0.006), osso: "head", cel: JC.casco });
  }
  // crina de cerdas ao longo do dorso
  for (let i = 0; i < 9; i++) {
    const z = 0.6 - i * 0.16;
    const y = (z > 0.2 ? 1.3 - (z - 0.2) * 0.9 : 1.3 - (0.2 - z) * 0.35) - 0.02;
    const bone = z > 0.5 ? "neck" : ossoDorso(z);
    P.push({ tris: cone(V(0, y - 0.05, z), V(0, y + 0.12 - i * 0.006, z - 0.12), 0.06, 4, 0.025), osso: bone, cel: JC.cerda });
  }
  // placas de musgo sobre o dorso
  const musgos = [[0.12, 1.2, 0.2, 0.16], [-0.14, 1.19, 0.05, 0.15], [0.17, 1.15, -0.2, 0.15], [-0.15, 1.14, -0.38, 0.14], [0.09, 1.1, -0.6, 0.13], [-0.06, 1.24, 0.38, 0.12], [0.2, 1.08, 0.42, 0.11], [-0.22, 1.06, 0.25, 0.1]];
  musgos.forEach(([x, y, z, r], i) => P.push({ tris: blob(V(x, y - 0.03, z), r, r * 0.35, r * 1.2, 0), osso: ossoDorso(z), cel: i % 2 ? JC.musgo2 : JC.musgo }));
  // cogumelos: haste + chapéu
  const cogus = [[0.1, 1.24, 0.12, 0.07, JC.chapeu], [0.15, 1.2, -0.08, 0.05, JC.chapeu2], [-0.12, 1.22, -0.25, 0.06, JC.chapeu], [-0.05, 1.27, 0.3, 0.04, JC.chapeu2], [0.06, 1.14, -0.55, 0.045, JC.chapeu]];
  for (const [x, y, z, r, cel] of cogus) {
    const h = r * 1.6;
    P.push({ tris: loft([{ c: V(x, y - 0.02, z), rx: r * 0.28, ry: r * 0.28 }, { c: V(x, y + h, z), rx: r * 0.22, ry: r * 0.22 }], 4), osso: ossoDorso(z), cel: JC.haste });
    P.push({ tris: capDome(V(x, y + h, z), r, r * 0.7, 7), osso: ossoDorso(z), cel: (n) => (n.y < -0.5 ? JC.haste : cel) });
  }
  for (const [x, z, a] of [[0.05, 0.25, 0.3], [-0.18, 0.0, -0.4], [0.2, -0.3, 0.5], [-0.1, -0.5, -0.2]]) {
    const y = z > 0.2 ? 1.22 : 1.15;
    P.push({ tris: cone(V(x, y, z), V(x + Math.sin(a) * 0.08, y + 0.2, z - 0.05), 0.02, 3, 0.006), osso: ossoDorso(z), cel: JC.musgo2 });
  }
  P.push({ tris: loft([{ c: V(0, 0.9, -0.84), rx: 0.022, ry: 0.022 }, { c: V(0, 0.8, -0.9), rx: 0.016, ry: 0.016 }, { c: V(0, 0.68, -0.9), rx: 0.03, ry: 0.03 }, { c: V(0, 0.6, -0.88), rx: 0.005, ry: 0.005 }], 4), pele: ao("y", [[0.75, "tail2"], [0.88, "tail1"]]), cel: JC.cerda });
  const perna = (s) => {
    const L = s > 0 ? "l" : "r";
    const x = s * 0.18, xh = s * 0.17;
    const casco = (n, c) => (c.y < 0.08 ? JC.casco : JC.dorso);
    return [
      { tris: loft([{ c: V(x * 1.1, 0.86, 0.38), rx: 0.1, ry: 0.15 }, { c: V(x, 0.6, 0.41), rx: 0.08, ry: 0.09 }, { c: V(x, 0.42, 0.42), rx: 0.06, ry: 0.06 }], 6), osso: "f" + L + "U", cel: JC.flanco },
      { tris: loft([{ c: V(x, 0.42, 0.42), rx: 0.055, ry: 0.055 }, { c: V(x, 0.16, 0.43), rx: 0.042, ry: 0.042 }], 6), osso: "f" + L + "M", cel: JC.dorso },
      { tris: loft([{ c: V(x, 0.16, 0.43), rx: 0.042, ry: 0.042 }, { c: V(x, 0.07, 0.44), rx: 0.045, ry: 0.045 }, { c: V(x, 0.0, 0.47), rx: 0.05, ry: 0.04 }], 6), osso: "f" + L + "L", cel: casco },
      { tris: loft([{ c: V(xh * 1.1, 0.88, -0.55), rx: 0.12, ry: 0.18 }, { c: V(xh, 0.62, -0.5), rx: 0.1, ry: 0.11 }, { c: V(xh, 0.47, -0.45), rx: 0.065, ry: 0.065 }], 6), osso: "h" + L + "U", cel: pelo(JC.dorso, JC.flanco, JC.ventre, 0.5, -0.5) },
      { tris: loft([{ c: V(xh, 0.47, -0.45), rx: 0.06, ry: 0.06 }, { c: V(xh, 0.2, -0.58), rx: 0.042, ry: 0.042 }], 6), osso: "h" + L + "M", cel: JC.flanco },
      { tris: loft([{ c: V(xh, 0.2, -0.58), rx: 0.042, ry: 0.042 }, { c: V(xh, 0.07, -0.55), rx: 0.045, ry: 0.045 }, { c: V(xh, 0.0, -0.52), rx: 0.05, ry: 0.04 }], 6), osso: "h" + L + "L", cel: casco },
    ];
  };
  P.push(...perna(1), ...perna(-1));
  return P;
}

function javaliClipes(o) {
  const C = [];
  const LEG = 0.78;
  C.push(clipe("jvIdle", 3.0, true, (u) => {
    const P = {};
    const s = Math.sin(TAU * u), s2 = Math.sin(TAU * 2 * u), s3 = Math.sin(TAU * 3 * u);
    soma(P, "spine", [0.012 * s3, 0, 0]);
    soma(P, "chest", [-0.015 * s3, 0, 0]);
    soma(P, "neck", [0.12 + 0.08 * Math.max(0, s), 0.08 * Math.sin(TAU * u + 0.8), 0]); // fuça o chão
    soma(P, "head", [0.06 * Math.max(0, s) + 0.03 * Math.sin(TAU * 6 * u) * Math.max(0, s), 0.06 * Math.sin(TAU * u + 1.2), 0]);
    soma(P, "jaw", [0.04 * Math.max(0, s2), 0, 0]);
    soma(P, "tail1", [0.1, 0.5 * Math.sin(TAU * 4 * u) * bump(u, 0.55, 0.8), 0]);
    return P;
  }, o));
  {
    const A = 0.36, dur = 1.0;
    C.push(clipe("jvWalk", dur, true, (u) => {
      const P = patas({}, [u, u + 0.5, u + 0.5, u], A, 0.6);
      const b = Math.cos(TAU * 2 * u);
      soma(P, "hips", [0, 0.03 * Math.sin(TAU * u), 0.02 * Math.sin(TAU * u)], [0, 0.015 * b, 0]);
      soma(P, "chest", [0, -0.03 * Math.sin(TAU * u), -0.03 * Math.sin(TAU * u)]);
      soma(P, "neck", [0.1 + 0.03 * b, 0.04 * Math.sin(TAU * u), 0]);
      soma(P, "tail1", [0, 0.2 * Math.sin(TAU * 2 * u), 0]);
      return P;
    }, o, { speed: passo(A, LEG, dur) }));
  }
  // preparar investida: cabeça baixa, corpo para trás, pata dianteira direita raspa o chão 2× por ciclo
  C.push(clipe("jvChargePrep", 1.2, true, (u) => {
    const P = {};
    const sc = Math.sin(TAU * 2 * u);
    const lift = Math.max(0, Math.cos(TAU * 2 * u)) ** 2;
    soma(P, "root", [0, 0, 0], [0, -0.06, -0.06 + 0.015 * sc]);
    soma(P, "hips", [0.1, 0, 0]);
    soma(P, "chest", [0.06, 0, 0.03 * sc]);
    soma(P, "neck", [0.32 + 0.05 * Math.sin(TAU * 4 * u), 0, 0]);
    soma(P, "head", [0.18, 0.05 * Math.sin(TAU * 2 * u), 0]);
    soma(P, "jaw", [0.06 + 0.1 * bump((u * 2) % 1, 0.0, 0.25), 0, 0]);
    soma(P, "frU", [0.35 * sc - 0.15, 0, 0]);
    soma(P, "frM", [0.6 * lift + 0.15, 0, 0]);
    soma(P, "frL", [0.3 * lift, 0, 0]);
    soma(P, "flU", [-0.12, 0, 0]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [-0.25, 0, 0]), soma(P, n + "M", [-0.35, 0, 0]), soma(P, n + "L", [0.45, 0, 0]);
    soma(P, "tail1", [-0.6, 0.3 * Math.sin(TAU * 6 * u), 0]);
    return P;
  }, o, { events: [{ name: "raspa", u: 0.2 }, { name: "raspa", u: 0.7 }], nota: "aviso da investida (telegrafia): patas raspando e bufadas" }));
  {
    const A = 0.7, dur = 0.46;
    C.push(clipe("jvCharge", dur, true, (u) => {
      const P = patas({}, [u + 0.08, u, u + 0.55, u + 0.47], A, 1.0);
      const f = Math.sin(TAU * u);
      soma(P, "root", [0, 0, 0], [0, -0.03 + 0.06 * Math.max(0, Math.sin(TAU * u + 1.0)), 0]);
      soma(P, "hips", [0.12 * f, 0, 0]);
      soma(P, "spine", [-0.08 * f, 0, 0]);
      soma(P, "chest", [-0.08 * f, 0, 0]);
      soma(P, "neck", [0.35 + 0.06 * f, 0, 0]);
      soma(P, "head", [0.12, 0, 0]);
      soma(P, "jaw", [0.08, 0, 0]);
      soma(P, "tail1", [-0.9, 0, 0]);
      return P;
    }, o, { speed: passo(A, LEG, dur, 2.4), nota: "investida em linha, cabeça baixa e presas à frente" }));
  }
  const tonto = (P, u, k) => {
    const w = Math.sin(TAU * u);
    soma(P, "root", [0, 0, 0.05 * w * k], [0.04 * w * k, -0.05 * k, 0]);
    soma(P, "chest", [0, 0.1 * w * k, 0.05 * w * k]);
    soma(P, "neck", [0.4 * k, 0.15 * Math.sin(TAU * u + 1) * k, 0.1 * w * k]);
    soma(P, "head", [0.15 * k, 0.25 * Math.sin(TAU * 2 * u) * k, 0.2 * Math.sin(TAU * u + 2) * k]);
    soma(P, "jaw", [0.18 * k, 0, 0]);
    for (const n of ["fl", "fr"]) soma(P, n + "U", [-0.15 * k, 0, (n === "fl" ? 0.18 : -0.18) * k]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [0.05 * k, 0, (n === "hl" ? 0.12 : -0.12) * k]);
    soma(P, "tail1", [0.5 * k, 0, 0]);
    return P;
  };
  // bater: parada brusca contra o obstáculo (impacto 0,12), tranco para trás; termina na pose de jvStun
  C.push(clipe("jvCrash", 0.7, false, (u) => {
    const P = {};
    const hit = bump(u, 0.05, 0.4);
    soma(P, "root", [-0.25 * hit, 0, 0], [0, 0.1 * hit, 0.12 * bump(u, 0, 0.12) - 0.25 * rise(u, 0.1, 0.45)]);
    soma(P, "neck", [0.35 * (1 - rise(u, 0.08, 0.2)) - 0.45 * hit, 0, 0]);
    soma(P, "head", [-0.3 * hit, 0, 0]);
    soma(P, "jaw", [0.4 * hit, 0, 0]);
    for (const n of ["fl", "fr"]) soma(P, n + "U", [-0.5 * hit, 0, 0]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [0.3 * hit, 0, 0]);
    tonto(P, 0, rise(u, 0.45, 1));
    return P;
  }, o, { events: [{ name: "impact", u: 0.12 }], nota: "termina na pose de jvStun (u=0); recua 0,25 m no tranco" }));
  C.push(clipe("jvStun", 1.8, true, (u) => tonto({}, u, 1), o, { nota: "atordoado (janela de golpes livres); estrelas/aves são efeito da cena" }));
  C.push(clipe("jvHit", 0.45, false, (u) => {
    const P = {};
    const k = bump(u, 0, 0.85) * (1 - u * 0.3);
    soma(P, "root", [0, 0, 0], [0.02 * k, -0.03 * k, -0.06 * k]);
    soma(P, "chest", [-0.06 * k, 0.1 * k, -0.08 * k]);
    soma(P, "neck", [-0.2 * k, 0.2 * k, 0]);
    soma(P, "head", [-0.15 * k, 0.1 * k, 0.15 * k]);
    soma(P, "jaw", [0.3 * k, 0, 0]);
    soma(P, "tail1", [-0.5 * k, 0, 0]);
    return P;
  }, o));
  C.push(clipe("jvDeath", 2.0, false, (u) => {
    const P = {};
    const kneel = rise(u, 0.05, 0.35);
    const fall = rise(u, 0.35, 0.7);
    soma(P, "root", [0.12 * kneel * (1 - fall), 0, -1.4 * fall], [0.75 * fall, -0.18 * kneel * (1 - fall) + 0.18 * fall, 0]);
    for (const n of ["fl", "fr"]) soma(P, n + "U", [-0.3 * kneel, 0, 0]), soma(P, n + "M", [1.2 * kneel * (1 - fall * 0.5), 0, 0]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [-0.3 * fall, 0, 0]), soma(P, n + "M", [-0.4 * fall, 0, 0]), soma(P, n + "L", [0.5 * fall, 0, 0]);
    soma(P, "neck", [0.25 * kneel - 0.25 * fall, 0, 0.25 * fall]);
    soma(P, "head", [0.1 * rise(u, 0.7, 1), 0, 0.2 * fall]);
    soma(P, "jaw", [0.3 * bump(u, 0.0, 0.6) + 0.1 * rise(u, 0.7, 1), 0, 0]);
    soma(P, "tail1", [0.3 * fall, 0, 0]);
    return P;
  }, o, { events: [{ name: "chao", u: 0.7 }] }));
  return C;
}

// ============================================================================== URSO DE CICATRIZ
const URSO_OSSOS = [
  ["root", null, [0, 0, 0]],
  ["hips", "root", [0, 0.98, -0.55]],
  ["spine", "hips", [0, 1.05, -0.12]],
  ["chest", "spine", [0, 1.08, 0.3]],
  ["neck", "chest", [0, 1.04, 0.6]],
  ["head", "neck", [0, 1.0, 0.8]],
  ["jaw", "head", [0, 0.9, 0.9]],
  ["tail1", "hips", [0, 1.0, -0.86]],
  ["flU", "chest", [0.25, 0.9, 0.38]],
  ["flM", "flU", [0.25, 0.48, 0.4]],
  ["flL", "flM", [0.25, 0.13, 0.42]],
  ["frU", "chest", [-0.25, 0.9, 0.38]],
  ["frM", "frU", [-0.25, 0.48, 0.4]],
  ["frL", "frM", [-0.25, 0.13, 0.42]],
  ["hlU", "hips", [0.23, 0.92, -0.55]],
  ["hlM", "hlU", [0.23, 0.52, -0.45]],
  ["hlL", "hlM", [0.23, 0.18, -0.58]],
  ["hrU", "hips", [-0.23, 0.92, -0.55]],
  ["hrM", "hrU", [-0.23, 0.52, -0.45]],
  ["hrL", "hrM", [-0.23, 0.18, -0.58]],
];
const UC = { dorso: 0, flanco: 1, ventre: 2, focinho: 3, nariz: 4, olho: 5, garra: 6, cicatriz: 7, boca: 8, dente: 9, olhoCego: 10 };
const URSO_PALETA = [
  { cor: "#5a3e2a", ruido: 0.2, riscas: 0.5, escuro: "#3a281b" }, // dorso
  { cor: "#6e4c33", ruido: 0.18, riscas: 0.45, escuro: "#4a3222" }, // flanco
  { cor: "#7e5c40", ruido: 0.14, riscas: 0.3, escuro: "#5a4230" }, // ventre e patas
  { cor: "#8a6a4a", ruido: 0.1, riscas: 0.2, escuro: "#6a5038" }, // focinho claro
  { cor: "#141010", ruido: 0.05 }, // nariz
  { cor: "#d89a2e", ruido: 0.04 }, // olho
  { cor: "#d8ccb0", ruido: 0.05 }, // garras
  { cor: "#6e4c33", ruido: 0.16, riscas: 0.35, escuro: "#4a3222", listras: 0.85, listraCor: "#c9978a" }, // cicatriz (3 riscos claros)
  { cor: "#5a2424", ruido: 0.06 }, // boca
  { cor: "#ebe4d2", ruido: 0.05 }, // dentes
  { cor: "#9aa0a0", ruido: 0.05 }, // olho cego (cicatriz)
];

function ursoPecas() {
  const P = [];
  // cicatriz no ombro esquerdo (+X) e na face esquerda
  const corpoCel = (n, c) => (n.x > 0.45 && c.z > 0.05 && c.z < 0.5 && c.y > 0.95 ? UC.cicatriz : n.y > 0.5 ? UC.dorso : n.y < -0.4 ? UC.ventre : UC.flanco);
  P.push({
    tris: loft([
      { c: V(0, 0.96, -0.9), rx: 0.16, ry: 0.16 },
      { c: V(0, 0.95, -0.76), rx: 0.3, ry: 0.32 },
      { c: V(0, 0.97, -0.45), rx: 0.37, ry: 0.38 },
      { c: V(0, 1.0, -0.1), rx: 0.38, ry: 0.4 },
      { c: V(0, 1.06, 0.22), rx: 0.4, ry: 0.45 }, // corcova
      { c: V(0, 1.04, 0.46), rx: 0.35, ry: 0.4 },
      { c: V(0, 1.02, 0.62), rx: 0.25, ry: 0.28 },
    ], 10),
    pele: ao("z", [[-0.55, "hips"], [-0.12, "spine"], [0.3, "chest"], [0.62, "neck"]]),
    cel: corpoCel,
  });
  // tufos de pelo na corcova e no pescoço
  for (let i = 0; i < 8; i++) {
    const a = 0.3 + (i / 7) * (Math.PI - 0.6);
    const dx = Math.cos(a), dy = Math.sin(a);
    const z = 0.32 + (i % 2) * 0.12;
    P.push({ tris: cone(V(dx * 0.33, 1.06 + dy * 0.4, z), V(dx * 0.42, 1.06 + dy * 0.48, z - 0.14), 0.08, 4, 0.05), osso: "chest", cel: dy > 0.6 ? UC.dorso : UC.flanco });
  }
  // cabeça redonda e focinho curto
  P.push({
    tris: loft([
      { c: V(0, 1.03, 0.62), rx: 0.2, ry: 0.22 },
      { c: V(0, 1.03, 0.76), rx: 0.22, ry: 0.21 },
      { c: V(0, 1.0, 0.88), rx: 0.17, ry: 0.16 },
      { c: V(0, 0.95, 0.98), rx: 0.1, ry: 0.09 },
      { c: V(0, 0.94, 1.06), rx: 0.07, ry: 0.065 },
    ], 8),
    pele: ao("z", [[0.64, "neck"], [0.78, "head"]]),
    cel: (n, c) => (c.z > 0.92 && n.y < 0.75 ? UC.focinho : n.x > 0.5 && c.z > 0.8 && c.z < 0.92 && c.y > 0.98 ? UC.cicatriz : n.y > 0.4 ? UC.dorso : UC.flanco),
  });
  P.push({ tris: blob(V(0, 0.96, 1.07), 0.04, 0.03, 0.025), osso: "head", cel: UC.nariz });
  P.push({ tris: blob(V(0.1, 1.06, 0.9), 0.022, 0.012, 0.016), osso: "head", cel: UC.olhoCego }); // olho esquerdo cego
  P.push({ tris: blob(V(-0.1, 1.06, 0.9), 0.022, 0.018, 0.016), osso: "head", cel: UC.olho });
  for (const s of [1, -1]) {
    P.push({ tris: loft([{ c: V(s * 0.15, 1.17, 0.72), rx: 0.06, ry: 0.025 }, { c: V(s * 0.17, 1.24, 0.71), rx: 0.05, ry: 0.02 }, { c: V(s * 0.18, 1.27, 0.71), rx: 0.02, ry: 0.01 }], 5), osso: "head", cel: UC.dorso });
    P.push({ tris: cone(V(s * 0.045, 0.92, 1.02), V(s * 0.045, 0.875, 1.025), 0.012, 3), osso: "head", cel: UC.dente });
    P.push({ tris: cone(V(s * 0.04, 0.89, 0.99), V(s * 0.04, 0.93, 0.995), 0.01, 3), osso: "jaw", cel: UC.dente });
  }
  P.push({ tris: loft([{ c: V(0, 0.9, 0.82), rx: 0.12, ry: 0.06 }, { c: V(0, 0.875, 0.96), rx: 0.08, ry: 0.035 }, { c: V(0, 0.88, 1.03), rx: 0.05, ry: 0.02 }], 6), osso: "jaw", cel: (n) => (n.y > 0.5 ? UC.boca : UC.ventre) });
  P.push({ tris: blob(V(0, 0.98, -0.9), 0.06, 0.05, 0.05), osso: "tail1", cel: UC.dorso });
  const perna = (s) => {
    const L = s > 0 ? "l" : "r";
    const x = s * 0.25, xh = s * 0.23;
    const garras = (z0, bone) => {
      const R = [];
      for (let k = -1; k <= 1; k++) R.push({ tris: cone(V(x + k * 0.04, 0.03, z0), V(x + k * 0.045, 0.0, z0 + 0.08), 0.015, 3), osso: bone, cel: UC.garra });
      return R;
    };
    return [
      { tris: loft([{ c: V(x * 1.05, 1.0, 0.36), rx: 0.13, ry: 0.2 }, { c: V(x, 0.66, 0.39), rx: 0.11, ry: 0.12 }, { c: V(x, 0.48, 0.4), rx: 0.09, ry: 0.09 }], 7), osso: "f" + L + "U", cel: s > 0 ? (n, c) => (n.x > 0.5 && c.y > 0.75 ? UC.cicatriz : UC.flanco) : UC.flanco },
      { tris: loft([{ c: V(x, 0.48, 0.4), rx: 0.085, ry: 0.085 }, { c: V(x, 0.13, 0.42), rx: 0.075, ry: 0.075 }], 7), osso: "f" + L + "M", cel: UC.ventre },
      { tris: loft([{ c: V(x, 0.14, 0.4), rx: 0.08, ry: 0.07 }, { c: V(x, 0.05, 0.46), rx: 0.085, ry: 0.05 }, { c: V(x, 0.03, 0.52), rx: 0.07, ry: 0.035 }], 7), osso: "f" + L + "L", cel: UC.ventre },
      ...garras(0.52, "f" + L + "L"),
      { tris: loft([{ c: V(xh * 1.05, 1.0, -0.55), rx: 0.15, ry: 0.22 }, { c: V(xh, 0.7, -0.5), rx: 0.12, ry: 0.13 }, { c: V(xh, 0.52, -0.45), rx: 0.09, ry: 0.09 }], 7), osso: "h" + L + "U", cel: pelo(UC.dorso, UC.flanco, UC.ventre, 0.5, -0.5) },
      { tris: loft([{ c: V(xh, 0.52, -0.45), rx: 0.085, ry: 0.085 }, { c: V(xh, 0.18, -0.58), rx: 0.07, ry: 0.07 }], 7), osso: "h" + L + "M", cel: UC.flanco },
      { tris: loft([{ c: V(xh, 0.18, -0.6), rx: 0.075, ry: 0.07 }, { c: V(xh, 0.05, -0.5), rx: 0.085, ry: 0.05 }, { c: V(xh, 0.03, -0.4), rx: 0.07, ry: 0.035 }], 7), osso: "h" + L + "L", cel: UC.ventre },
    ];
  };
  P.push(...perna(1), ...perna(-1));
  return P;
}

function ursoClipes(o) {
  const C = [];
  const LEG = 0.9;
  C.push(clipe("urIdle", 3.2, true, (u) => {
    const P = {};
    const s = Math.sin(TAU * u), s2 = Math.sin(TAU * 2 * u);
    soma(P, "spine", [0.015 * s2, 0, 0]);
    soma(P, "chest", [-0.02 * s2, 0, 0.015 * s]);
    soma(P, "hips", [0, 0, 0], [0, 0.008 * s2, 0]);
    soma(P, "neck", [0.1 + 0.05 * s, 0.15 * Math.sin(TAU * u + 1), 0]);
    soma(P, "head", [-0.08 * s, 0.1 * Math.sin(TAU * u + 1.5), 0.05 * s]);
    soma(P, "jaw", [0.04 * Math.max(0, s2), 0, 0]);
    return P;
  }, o));
  {
    const A = 0.32, dur = 1.2;
    C.push(clipe("urWalk", dur, true, (u) => {
      const P = patas({}, [u, u + 0.5, u + 0.5, u], A, 0.5);
      const b = Math.cos(TAU * 2 * u);
      soma(P, "hips", [0, 0.05 * Math.sin(TAU * u), 0.04 * Math.sin(TAU * u)], [0, 0.015 * b, 0]);
      soma(P, "chest", [0, -0.05 * Math.sin(TAU * u), -0.05 * Math.sin(TAU * u)]);
      soma(P, "neck", [0.15 + 0.03 * b, 0.06 * Math.sin(TAU * u), 0]);
      soma(P, "head", [-0.05, 0.04 * Math.sin(TAU * u + 0.5), 0]);
      return P;
    }, o, { speed: passo(A, LEG, dur) }));
  }
  {
    const A = 0.6, dur = 0.6;
    C.push(clipe("urRun", dur, true, (u) => {
      const P = patas({}, [u + 0.1, u, u + 0.55, u + 0.45], A, 0.9);
      const f = Math.sin(TAU * u);
      soma(P, "root", [0, 0, 0], [0, 0.04 * Math.max(0, Math.sin(TAU * u + 1)), 0]);
      soma(P, "hips", [0.12 * f, 0, 0]);
      soma(P, "spine", [-0.1 * f, 0, 0]);
      soma(P, "chest", [-0.08 * f, 0, 0]);
      soma(P, "neck", [0.15 + 0.1 * f, 0, 0]);
      soma(P, "head", [-0.1, 0, 0]);
      soma(P, "jaw", [0.1, 0, 0]);
      return P;
    }, o, { speed: passo(A, LEG, dur, 2.0) }));
  }
  // golpe de pata (direita, −X): ergue o tronco, arma (0–0,35), varre da direita para dentro (impacto 0,48), volta
  C.push(clipe("urSwipe", 1.1, false, (u) => {
    const P = {};
    const up = rise(u, 0, 0.3) * (1 - rise(u, 0.65, 1));
    const sw = rise(u, 0.36, 0.52);
    const arm = bump(u, 0, 0.75);
    soma(P, "hips", [-0.22 * up, 0, 0], [0, 0, -0.05 * up]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [0.22 * up, 0, 0]);
    soma(P, "chest", [0.05 * up, -0.35 * up + 0.7 * sw * up, 0.1 * up]);
    soma(P, "frU", [-1.3 * arm, 0.2 * arm, -0.7 * arm * (1 - sw) + 0.5 * arm * sw]);
    soma(P, "frM", [0.5 * arm * (1 - sw), 0, 0]);
    soma(P, "frL", [-0.3 * arm, 0, 0]);
    soma(P, "flU", [-0.25 * up, 0, 0]);
    soma(P, "neck", [-0.1 * up, 0.25 * up - 0.4 * sw * up, 0]);
    soma(P, "head", [0, 0.1 * up, 0]);
    soma(P, "jaw", [0.35 * bump(u, 0.25, 0.6), 0, 0]);
    return P;
  }, o, { events: [{ name: "impact", u: 0.48 }], nota: "pata direita varre da direita para a frente; derruba (efeito da sim)" }));
  // erguer-se e rugir: fica em pé nas patas de trás (0–0,35), ruge (0,4–0,8, evento rugido = atordoa), volta
  C.push(clipe("urRoar", 2.2, false, (u) => {
    const P = {};
    const up = rise(u, 0.02, 0.32) * (1 - rise(u, 0.82, 1));
    const roar = rise(u, 0.36, 0.42) * (1 - rise(u, 0.78, 0.84));
    const tr = Math.sin(TAU * 12 * u) * roar;
    soma(P, "hips", [-1.15 * up, 0, 0], [0, 0.04 * up, -0.1 * up]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [1.0 * up, 0, 0]), soma(P, n + "M", [-0.2 * up, 0, 0]), soma(P, n + "L", [0.25 * up, 0, 0]);
    soma(P, "spine", [-0.1 * up, 0, 0]);
    soma(P, "chest", [0.1 * up + 0.08 * roar, 0, 0.02 * tr]);
    for (const [n, s] of [["fl", 1], ["fr", -1]]) soma(P, n + "U", [0.3 * up - 0.5 * roar, 0, s * (0.4 * up + 0.3 * roar)]), soma(P, n + "M", [0.6 * up, 0, 0]), soma(P, n + "L", [0.6 * up, 0, 0]);
    soma(P, "neck", [0.75 * up - 0.4 * roar, 0, 0]);
    soma(P, "head", [0.2 * up - 0.3 * roar + 0.03 * tr, 0.03 * tr, 0]);
    soma(P, "jaw", [0.7 * roar + 0.05 * tr, 0, 0]);
    return P;
  }, o, { events: [{ name: "rugido", u: 0.42 }, { name: "chao", u: 0.98 }], nota: "em pé (≈ 2,3 m) e ruge; o evento rugido atordoa quem estiver perto (sim)" }));
  C.push(clipe("urHit", 0.5, false, (u) => {
    const P = {};
    const k = bump(u, 0, 0.85) * (1 - u * 0.3);
    soma(P, "root", [0, 0, 0], [0.02 * k, -0.03 * k, -0.06 * k]);
    soma(P, "chest", [-0.06 * k, -0.12 * k, 0.08 * k]);
    soma(P, "neck", [-0.25 * k, -0.25 * k, 0]);
    soma(P, "head", [-0.15 * k, -0.1 * k, -0.12 * k]);
    soma(P, "jaw", [0.35 * k, 0, 0]);
    return P;
  }, o));
  C.push(clipe("urDeath", 2.4, false, (u) => {
    const P = {};
    const up = bump(u, 0, 0.35); // ergue-se um pouco num último rugido
    const fall = rise(u, 0.3, 0.7);
    soma(P, "hips", [-0.5 * up, 0, 0]);
    for (const n of ["hl", "hr"]) soma(P, n + "U", [0.45 * up, 0, 0]);
    soma(P, "jaw", [0.6 * up + 0.15 * rise(u, 0.75, 1), 0, 0]);
    soma(P, "neck", [-0.3 * up, 0, 0]);
    deitado(P, fall, 0.85, 0.22);
    soma(P, "head", [0.25 * rise(u, 0.65, 1), 0, 0]);
    return P;
  }, o, { events: [{ name: "chao", u: 0.66 }] }));
  return C;
}

// ============================================================================== VÍBORA DO CAPIM
const COBRA_N = 10, COBRA_PASSO = 0.12, COBRA_Z0 = -0.56, COBRA_Y = 0.035;
const COBRA_OSSOS = (() => {
  const L = [["root", null, [0, 0, 0]]];
  for (let i = 0; i < COBRA_N; i++) L.push(["c" + i, i ? "c" + (i - 1) : "root", [0, COBRA_Y, COBRA_Z0 + i * COBRA_PASSO]]);
  L.push(["head", "c" + (COBRA_N - 1), [0, COBRA_Y, COBRA_Z0 + COBRA_N * COBRA_PASSO]]);
  L.push(["jaw", "head", [0, COBRA_Y - 0.01, COBRA_Z0 + COBRA_N * COBRA_PASSO + 0.01]]);
  return L;
})();
const CC = { dorso: 0, ventre: 1, cabeca: 2, olho: 3, boca: 4, presa: 5 };
const COBRA_PALETA = [
  { cor: "#5f7d2c", ruido: 0.14, losangos: 0.8, losangoCor: "#2b3a14" }, // dorso com losangos escuros
  { cor: "#cfc27c", ruido: 0.08 }, // ventre
  { cor: "#46601f", ruido: 0.12, manchas: 0.5, manchaCor: "#2b3a14" }, // cabeça
  { cor: "#f0d23a", ruido: 0.04 }, // olho
  { cor: "#b55a5e", ruido: 0.05 }, // boca
  { cor: "#f2ecdc", ruido: 0.04 }, // presas
];

function cobraPecas() {
  const P = [];
  const head0 = COBRA_Z0 + COBRA_N * COBRA_PASSO;
  const rings = [];
  for (let i = 0; i <= COBRA_N * 2; i++) {
    const z = COBRA_Z0 - 0.08 + i * (COBRA_PASSO / 2) + 0.02;
    const t = i / (COBRA_N * 2);
    const r = 0.006 + 0.03 * Math.min(1, t * 1.8) ** 0.6 * (t > 0.92 ? 0.8 : 1); // cauda fina → pescoço
    rings.push({ c: V(0, COBRA_Y, Math.min(z, head0 - 0.01)), rx: r * 1.1, ry: r * 0.85 });
  }
  const pts = [[COBRA_Z0, "c0"]];
  for (let i = 1; i < COBRA_N; i++) pts.push([COBRA_Z0 + i * COBRA_PASSO, "c" + i]);
  pts.push([head0, "head"]);
  P.push({ tris: loft(rings, 6), pele: ao("z", pts), cel: (n) => (n.y < -0.45 ? CC.ventre : CC.dorso) });
  // cabeça triangular (víbora)
  P.push({ tris: loft([{ c: V(0, COBRA_Y + 0.005, head0 - 0.01), rx: 0.03, ry: 0.024 }, { c: V(0, COBRA_Y + 0.008, head0 + 0.03), rx: 0.05, ry: 0.024 }, { c: V(0, COBRA_Y + 0.004, head0 + 0.075), rx: 0.03, ry: 0.016 }, { c: V(0, COBRA_Y, head0 + 0.095), rx: 0.012, ry: 0.01 }], 6), osso: "head", cel: (n) => (n.y < -0.5 ? CC.boca : CC.cabeca) });
  for (const s of [1, -1]) {
    P.push({ tris: blob(V(s * 0.036, COBRA_Y + 0.02, head0 + 0.04), 0.009, 0.008, 0.009), osso: "head", cel: CC.olho });
    P.push({ tris: cone(V(s * 0.012, COBRA_Y - 0.008, head0 + 0.08), V(s * 0.012, COBRA_Y - 0.025, head0 + 0.075), 0.004, 3), osso: "head", cel: CC.presa });
  }
  P.push({ tris: loft([{ c: V(0, COBRA_Y - 0.014, head0 + 0.0), rx: 0.025, ry: 0.007 }, { c: V(0, COBRA_Y - 0.014, head0 + 0.085), rx: 0.012, ry: 0.005 }], 5), osso: "jaw", cel: (n) => (n.y > 0.5 ? CC.boca : CC.ventre) });
  return P;
}

function cobraClipes(o) {
  const C = [];
  /** enrolada: cada segmento gira em Y (espiral), a parte da frente ergue-se em S pronta para o bote */
  const enrolada = (P, k, resp = 0) => {
    for (let i = 0; i < COBRA_N; i++) {
      const front = i >= COBRA_N - 3;
      soma(P, "c" + i, front ? [(i === COBRA_N - 3 ? -0.9 : 0.35) * k, (0.3 + resp * 0.05) * k, 0] : [0, (0.72 + 0.02 * resp) * k, -0.04 * k]);
    }
    soma(P, "head", [0.5 * k, -0.2 * k, 0]);
    soma(P, "root", [0, 0, 0], [0.18 * k, 0, 0.35 * k]);
  };
  C.push(clipe("cbHidden", 2.0, true, (u) => {
    const P = {};
    enrolada(P, 1, Math.sin(TAU * u));
    soma(P, "head", [0.03 * Math.sin(TAU * 2 * u), 0.08 * Math.sin(TAU * u), 0]);
    soma(P, "jaw", [0.12 * bump(u, 0.4, 0.5), 0, 0]); // língua/boca: pisca
    return P;
  }, o, { nota: "enrolada e quase imóvel no capim alto (escondida)" }));
  C.push(clipe("cbStrike", 0.8, false, (u) => {
    const P = {};
    const wind = rise(u, 0, 0.25) * (1 - rise(u, 0.28, 0.36));
    const out = rise(u, 0.28, 0.4) * (1 - rise(u, 0.55, 0.95));
    enrolada(P, 1 - out * 0.9);
    soma(P, "c" + (COBRA_N - 3), [-0.3 * wind + 0.7 * out, 0, 0]);
    soma(P, "c" + (COBRA_N - 2), [0.25 * wind, 0, 0]);
    soma(P, "root", [0, 0, 0], [0, 0, -0.05 * wind + 0.45 * out]);
    soma(P, "head", [-0.3 * out, 0, 0]);
    soma(P, "jaw", [0.9 * rise(u, 0.2, 0.36) * (1 - rise(u, 0.42, 0.5)), 0, 0]);
    return P;
  }, o, { events: [{ name: "impact", u: 0.4 }], alcance: 0.6, nota: "bote a partir de cbHidden: a cabeça avança ≈ 0,6 m; mordida envenena (sim)" }));
  C.push(clipe("cbSlither", 1.0, true, (u) => {
    const P = {};
    for (let i = 0; i < COBRA_N; i++) soma(P, "c" + i, [0, 0.45 * Math.sin(TAU * (u - i / 6)) * (i ? 1 : 0.5), 0]);
    soma(P, "head", [-0.1, -0.25 * Math.sin(TAU * (u - COBRA_N / 6)), 0]);
    return P;
  }, o, { speed: 1.4, nota: "ondulação lateral; a onda corre da cabeça para a cauda" }));
  C.push(clipe("cbDeath", 1.4, false, (u) => {
    const P = {};
    const w = 1 - rise(u, 0.3, 0.8);
    for (let i = 0; i < COBRA_N; i++) soma(P, "c" + i, [0, 0.7 * w * Math.sin(TAU * (2 * u - i / 4)), 0]);
    soma(P, "root", [0, 0, Math.PI * rise(u, 0.35, 0.6)], [0, 0.06 * rise(u, 0.35, 0.6), 0]); // de barriga para cima
    soma(P, "jaw", [0.6 * rise(u, 0.2, 0.5), 0, 0]);
    return P;
  }, o, { events: [{ name: "chao", u: 0.6 }] }));
  return C;
}

// ============================================================================== ARANHA DA NÉVOA
// 8 patas em leque (3 ossos cada); o fio de seda vai do fiandeiro ao osso `fio` (filho de root):
// em repouso fica dentro do abdômen; em ahHang/ahDescend o `fio` sobe e o fio estica.
const AH_ANG = [52, 18, -16, -50].map((g) => (g * Math.PI) / 180); // da lateral para a frente
const AH_CORPO = V(0, 0.78, 0.05), AH_ABD = V(0, 0.86, -0.42);
const ahPata = (i, s) => {
  const a = AH_ANG[i];
  const d = V(s * Math.cos(a), 0, Math.sin(a)); // direção horizontal para fora
  const base = AH_CORPO.clone().add(V(s * 0.17, -0.02, 0.1 - i * 0.07));
  const joelho = base.clone().addScaledVector(d, 0.42 + (i === 0 || i === 3 ? 0.06 : 0)).add(V(0, 0.42, 0));
  const tornozelo = base.clone().addScaledVector(d, 0.95 + (i === 0 || i === 3 ? 0.12 : 0)).add(V(0, 0.18, 0));
  const ponta = base.clone().addScaledVector(d, 1.22 + (i === 0 || i === 3 ? 0.16 : 0)).setY(0.01);
  return { d, base, joelho, tornozelo, ponta };
};
const ARANHA_OSSOS = (() => {
  const L = [["root", null, [0, 0, 0]], ["hips", "root", AH_CORPO.toArray()], ["abdomen", "hips", AH_ABD.toArray()], ["presas", "hips", [0, 0.72, 0.3]], ["fio", "root", [0, 1.02, -0.42]]];
  for (let i = 0; i < 4; i++)
    for (const s of [1, -1]) {
      const n = `p${i}${s > 0 ? "l" : "r"}`, P = ahPata(i, s);
      L.push([n + "a", "hips", P.base.toArray()], [n + "b", n + "a", P.joelho.toArray()], [n + "c", n + "b", P.tornozelo.toArray()]);
    }
  return L;
})();
const AC = { corpo: 0, abd: 1, faixa: 2, pata: 3, junta: 4, olho: 5, presa: 6, seda: 7, ventre: 8 };
const ARANHA_PALETA = [
  { cor: "#b9bdbd", ruido: 0.14, riscas: 0.25, escuro: "#8d9292" }, // cefalotórax
  { cor: "#c6c9c6", ruido: 0.16, manchas: 0.5, manchaCor: "#7d8380" }, // abdômen pálido com manchas
  { cor: "#5d6262", ruido: 0.1 }, // faixas escuras
  { cor: "#a8acab", ruido: 0.12, riscas: 0.3, escuro: "#6d7271" }, // patas
  { cor: "#4a4e4f", ruido: 0.08 }, // juntas
  { cor: "#c0202a", ruido: 0.05 }, // olhos
  { cor: "#2a1a1a", ruido: 0.05 }, // presas
  { cor: "#f2f4f4", ruido: 0.03 }, // seda
  { cor: "#7b8080", ruido: 0.1 }, // ventre
];
function aranhaPecas() {
  const P = [];
  const c = AH_CORPO, a = AH_ABD;
  P.push({ tris: loft([{ c: c.clone().add(V(0, 0, -0.2)), rx: 0.14, ry: 0.1 }, { c: c.clone().add(V(0, 0.03, -0.05)), rx: 0.22, ry: 0.15 }, { c: c.clone().add(V(0, 0.02, 0.15)), rx: 0.18, ry: 0.13 }, { c: c.clone().add(V(0, -0.02, 0.27)), rx: 0.1, ry: 0.08 }], 8), osso: "hips", cel: (n) => (n.y < -0.4 ? AC.ventre : AC.corpo) });
  // abdômen grande com faixas (anéis alternados)
  const zs = [-0.02, 0.12, 0.24, 0.3, 0.27, 0.18, 0.04];
  P.push({ tris: loft(zs.map((r, i) => ({ c: a.clone().add(V(0, 0.04 + Math.sin(i * 0.5) * 0.06, 0.24 - i * 0.12)), rx: r * 1.1 + 0.02, ry: r + 0.02 })), 10), osso: "abdomen", cel: (n, p) => (n.y < -0.5 ? AC.ventre : Math.floor((a.z + 0.3 - p.z) / 0.12) % 3 === 1 && n.y > 0.2 ? AC.faixa : AC.abd) });
  // olhos em dois arcos
  for (const [x, y, z, r] of [[0.045, 0.9, 0.3, 0.03], [-0.045, 0.9, 0.3, 0.03], [0.1, 0.88, 0.27, 0.022], [-0.1, 0.88, 0.27, 0.022], [0.07, 0.94, 0.25, 0.018], [-0.07, 0.94, 0.25, 0.018], [0.13, 0.85, 0.22, 0.016], [-0.13, 0.85, 0.22, 0.016]]) P.push({ tris: blob(V(x, y - 0.06, z), r), osso: "hips", cel: AC.olho });
  for (const s of [1, -1]) P.push({ tris: loft([{ c: V(s * 0.05, 0.74, 0.3), rx: 0.035, ry: 0.035 }, { c: V(s * 0.055, 0.64, 0.36), rx: 0.025, ry: 0.025 }, { c: V(s * 0.03, 0.56, 0.38), rx: 0.004, ry: 0.004 }], 4), osso: "presas", cel: AC.presa });
  for (let i = 0; i < 4; i++)
    for (const s of [1, -1]) {
      const n = `p${i}${s > 0 ? "l" : "r"}`, Q = ahPata(i, s);
      P.push({ tris: loft([{ c: Q.base, rx: 0.045, ry: 0.045 }, { c: Q.joelho, rx: 0.035, ry: 0.035 }], 5), osso: n + "a", cel: AC.pata });
      P.push({ tris: blob(Q.joelho, 0.042), osso: n + "b", cel: AC.junta });
      P.push({ tris: loft([{ c: Q.joelho, rx: 0.032, ry: 0.032 }, { c: Q.tornozelo, rx: 0.022, ry: 0.022 }], 5), osso: n + "b", cel: AC.pata });
      P.push({ tris: loft([{ c: Q.tornozelo, rx: 0.02, ry: 0.02 }, { c: Q.ponta, rx: 0.004, ry: 0.004 }], 4, { capB: false }), osso: n + "c", cel: (nn, p) => (p.y < 0.08 ? AC.junta : AC.pata) });
    }
  // fio de seda (dentro do abdômen em repouso)
  P.push({ tris: loft([{ c: V(0, 0.9, -0.42), rx: 0.008, ry: 0.008 }, { c: V(0, 1.02, -0.42), rx: 0.008, ry: 0.008 }], 3), pele: (v) => (v.y > 0.96 ? [["fio", 1]] : [["abdomen", 1]]), cel: AC.seda });
  return P;
}
/** pata da aranha: balanço (yaw, rad) e erguida (rad, ponta para cima) */
function ahPose(P, i, s, yaw, lift, dobra = 0) {
  const n = `p${i}${s > 0 ? "l" : "r"}`, Q = ahPata(i, s);
  soma(P, n + "a", [0, yaw, 0]);
  const eixo = new T.Vector3().crossVectors(Q.d, V(0, 1, 0)).normalize();
  gira(P, n + "a", eixo, lift);
  gira(P, n + "b", eixo, -dobra);
  gira(P, n + "c", eixo, -dobra * 0.6);
  return P;
}
function aranhaClipes(o) {
  const C = [];
  const TODAS = [];
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) TODAS.push([i, s]);
  const recolhe = (P, k) => TODAS.forEach(([i, s]) => ahPose(P, i, s, -s * 0.25 * k * (i < 2 ? 1 : -1), 0.55 * k, 0.9 * k));
  // pendurada: parada no fio a 3 m, girando devagar
  const ALT = 3.0;
  C.push(clipe("ahHang", 3.0, true, (u) => {
    const P = {};
    recolhe(P, 1);
    soma(P, "root", [0, 0.25 * Math.sin(TAU * u), 0], [0, ALT + 0.05 * Math.sin(TAU * 2 * u), 0]);
    soma(P, "fio", [0, 0, 0], [0, 2.4, 0]);
    soma(P, "presas", [0.15 * Math.max(0, Math.sin(TAU * 3 * u)), 0, 0]);
    return P;
  }, o, { nota: "parada no fio a 3 m (o fio sobe até 6,4 m); a cena pode baixar o ator inteiro" }));
  C.push(clipe("ahDescend", 2.2, false, (u) => {
    const P = {};
    const desce = rise(u, 0, 0.75);
    recolhe(P, 1 - rise(u, 0.55, 0.85));
    soma(P, "root", [0, 0, 0], [0, ALT * (1 - desce) + 0.06 * bump(u, 0.72, 0.9), 0]);
    soma(P, "fio", [0, 0, 0], [0, 2.4 + ALT * desce, 0]);
    soma(P, "hips", [0, 0, 0], [0, -0.1 * bump(u, 0.74, 0.95), 0]);
    return P;
  }, o, { events: [{ name: "chao", u: 0.78 }], nota: "desce do fio (3 m) e pousa; o fio continua preso no alto" }));
  {
    const dur = 0.9, A = 0.28;
    C.push(clipe("ahWalk", dur, true, (u) => {
      const P = {};
      TODAS.forEach(([i, s]) => {
        const grupo = (i + (s > 0 ? 0 : 1)) % 2; // tetrápode alternado
        const ph = u + grupo * 0.5;
        ahPose(P, i, s, -s * A * Math.sin(TAU * ph), 0.28 * Math.max(0, Math.cos(TAU * ph)) ** 1.5, 0.2 * Math.max(0, Math.cos(TAU * ph)));
      });
      soma(P, "hips", [0, 0.04 * Math.sin(TAU * 2 * u), 0], [0, 0.02 * Math.cos(TAU * 2 * u), 0]);
      soma(P, "abdomen", [0.05 * Math.sin(TAU * 2 * u), 0.05 * Math.sin(TAU * u), 0]);
      return P;
    }, o, { speed: (2 * 1.1 * Math.sin(A)) / dur }));
  }
  // bote: recua e ergue as patas da frente (0–0,35), salta à frente (impacto 0,5), volta
  C.push(clipe("ahLunge", 0.9, false, (u) => {
    const P = {};
    const arma = rise(u, 0, 0.32) * (1 - rise(u, 0.36, 0.48));
    const salta = rise(u, 0.36, 0.5) * (1 - rise(u, 0.65, 1));
    soma(P, "root", [0, 0, 0], [0, 0.12 * bump(u, 0.36, 0.56), -0.15 * arma + 0.8 * salta]);
    soma(P, "hips", [-0.35 * arma + 0.15 * salta, 0, 0]);
    soma(P, "abdomen", [0.3 * arma, 0, 0]);
    soma(P, "presas", [0.5 * rise(u, 0.2, 0.42) * (1 - rise(u, 0.5, 0.56)), 0, 0]);
    for (const s of [1, -1]) ahPose(P, 0, s, -s * 0.3 * arma, 0.9 * arma - 0.2 * salta, 0.3 * arma), ahPose(P, 1, s, -s * 0.2 * arma, 0.5 * arma, 0);
    for (const s of [1, -1]) ahPose(P, 3, s, 0, -0.15 * arma, 0.3 * arma);
    return P;
  }, o, { events: [{ name: "impact", u: 0.5 }], alcance: 0.8 }));
  // cuspir teia: ergue a frente, abre as presas; evento "teia" (a cena lança o projétil de seda)
  C.push(clipe("ahSpit", 1.1, false, (u) => {
    const P = {};
    const ergue = rise(u, 0, 0.35) * (1 - rise(u, 0.7, 1));
    const cospe = bump(u, 0.38, 0.55);
    soma(P, "hips", [-0.4 * ergue + 0.15 * cospe, 0, 0], [0, 0.08 * ergue, -0.05 * ergue]);
    soma(P, "abdomen", [0.35 * ergue, 0, 0]);
    soma(P, "presas", [0.7 * ergue, 0, 0]);
    for (const s of [1, -1]) ahPose(P, 0, s, -s * 0.4 * ergue, 0.7 * ergue, 0.2 * ergue), ahPose(P, 1, s, -s * 0.15 * ergue, 0.25 * ergue, 0);
    return P;
  }, o, { events: [{ name: "teia", u: 0.45 }], nota: "a teia sai das presas no evento teia (prende 2 s, efeito da sim)" }));
  C.push(clipe("ahHit", 0.45, false, (u) => {
    const P = {};
    const k = bump(u, 0, 0.85) * (1 - u * 0.3);
    soma(P, "root", [0, 0, 0], [0, 0, -0.08 * k]);
    soma(P, "hips", [-0.2 * k, 0, 0.15 * k]);
    soma(P, "abdomen", [0.25 * k, 0.2 * k, 0]);
    TODAS.forEach(([i, s]) => ahPose(P, i, s, 0, 0.2 * k, 0.15 * k));
    return P;
  }, o));
  C.push(clipe("ahDeath", 1.6, false, (u) => {
    const P = {};
    const vira = rise(u, 0.2, 0.55);
    soma(P, "root", [0, 0, Math.PI * vira], [0, 0.55 * vira * 1.0 + 0.2 * bump(u, 0.15, 0.45), 0]);
    TODAS.forEach(([i, s]) => ahPose(P, i, s, 0.15 * Math.sin(TAU * 3 * u + i) * (1 - rise(u, 0.5, 0.9)), 0.8 * rise(u, 0.1, 0.6), 1.3 * rise(u, 0.3, 0.9)));
    return P;
  }, o, { events: [{ name: "chao", u: 0.55 }], nota: "vira de costas e encolhe as patas" }));
  return C;
}

// ============================================================================== CENTOPEIA GIGANTE
// corrente de 14 segmentos (c0 = cauda … c13), cabeça e mandíbulas; um par de patas por segmento
// (osso por pata: as patas ondulam em onda). ≈ 4 m de comprimento, do porte do urso.
const CP_N = 14, CP_L = 0.27, CP_Z0 = -2.0, CP_Y = 0.34;
const cpRaio = (i) => 0.17 + 0.1 * Math.sin((Math.PI * (i + 1.5)) / (CP_N + 1)); // mais grossa no meio
const CENTOPEIA_OSSOS = (() => {
  const L = [["root", null, [0, 0, 0]]];
  for (let i = 0; i < CP_N; i++) {
    const z = CP_Z0 + i * CP_L;
    L.push(["c" + i, i ? "c" + (i - 1) : "root", [0, CP_Y, z]]);
    for (const s of [1, -1]) L.push([`k${i}${s > 0 ? "l" : "r"}`, "c" + i, [s * cpRaio(i) * 0.95, CP_Y - 0.06, z + CP_L * 0.5]]);
  }
  const zh = CP_Z0 + CP_N * CP_L;
  L.push(["head", "c" + (CP_N - 1), [0, CP_Y, zh]]);
  for (const s of [1, -1]) L.push([`mand${s > 0 ? "L" : "R"}`, "head", [s * 0.1, CP_Y - 0.06, zh + 0.18]]);
  return L;
})();
const KC = { placa: 0, flanco: 1, ventre: 2, pata: 3, cabeca: 4, mand: 5, olho: 6, antena: 7 };
const CENTOPEIA_PALETA = [
  { cor: "#5e1a14", ruido: 0.14, manchas: 0.35, manchaCor: "#38100c" }, // placas do dorso
  { cor: "#7a2418", ruido: 0.12 }, // flanco
  { cor: "#b0603a", ruido: 0.1 }, // ventre
  { cor: "#d0782e", ruido: 0.1, riscas: 0.3, escuro: "#8a4a1e" }, // patas
  { cor: "#2a0f0c", ruido: 0.1 }, // cabeça
  { cor: "#d9a640", ruido: 0.06 }, // mandíbulas (âmbar)
  { cor: "#e8d060", ruido: 0.04 }, // olhos
  { cor: "#c46a30", ruido: 0.08 }, // antenas
];
function centopeiaPecas() {
  const P = [];
  for (let i = 0; i < CP_N; i++) {
    const z = CP_Z0 + i * CP_L, r = cpRaio(i);
    const bone = "c" + i;
    // segmento: anel achatado com placa dorsal um pouco maior (lê os segmentos de longe)
    P.push({ tris: loft([{ c: V(0, CP_Y, z - 0.01), rx: r * 0.8, ry: r * 0.55 }, { c: V(0, CP_Y, z + CP_L * 0.45), rx: r, ry: r * 0.7 }, { c: V(0, CP_Y, z + CP_L + 0.02), rx: r * 0.82, ry: r * 0.58 }], 8), osso: bone, cel: (n) => (n.y > 0.55 ? KC.placa : n.y < -0.4 ? KC.ventre : KC.flanco) });
    P.push({ tris: loft([{ c: V(0, CP_Y + r * 0.35, z + 0.03), rx: r * 1.05, ry: r * 0.32 }, { c: V(0, CP_Y + r * 0.42, z + CP_L * 0.55), rx: r * 1.12, ry: r * 0.36 }, { c: V(0, CP_Y + r * 0.35, z + CP_L - 0.02), rx: r * 0.95, ry: r * 0.3 }], 6), osso: bone, cel: KC.placa });
    for (const s of [1, -1]) {
      const k = `k${i}${s > 0 ? "l" : "r"}`;
      const b = V(s * r * 0.95, CP_Y - 0.06, z + CP_L * 0.5);
      const joelho = b.clone().add(V(s * 0.24, 0.1, 0.03));
      const ponta = b.clone().add(V(s * 0.42, -CP_Y + 0.07, 0.08));
      P.push({ tris: loft([{ c: b, rx: 0.028, ry: 0.028 }, { c: joelho, rx: 0.022, ry: 0.022 }, { c: ponta, rx: 0.004, ry: 0.004 }], 4, { capB: false }), osso: k, cel: KC.pata });
    }
  }
  // cauda: dois espinhos
  for (const s of [1, -1]) P.push({ tris: cone(V(s * 0.06, CP_Y, CP_Z0 + 0.02), V(s * 0.16, CP_Y + 0.02, CP_Z0 - 0.4), 0.035, 4), osso: "c0", cel: KC.pata });
  const zh = CP_Z0 + CP_N * CP_L;
  P.push({ tris: loft([{ c: V(0, CP_Y, zh - 0.02), rx: 0.2, ry: 0.13 }, { c: V(0, CP_Y + 0.01, zh + 0.1), rx: 0.22, ry: 0.13 }, { c: V(0, CP_Y - 0.01, zh + 0.22), rx: 0.15, ry: 0.09 }], 8), osso: "head", cel: KC.cabeca });
  for (const s of [1, -1]) {
    const m = s > 0 ? "mandL" : "mandR";
    P.push({ tris: loft([{ c: V(s * 0.1, CP_Y - 0.06, zh + 0.18), rx: 0.035, ry: 0.03 }, { c: V(s * 0.15, CP_Y - 0.07, zh + 0.32), rx: 0.025, ry: 0.022 }, { c: V(s * 0.08, CP_Y - 0.08, zh + 0.42), rx: 0.004, ry: 0.004 }], 4, { capB: false }), osso: m, cel: KC.mand });
    P.push({ tris: blob(V(s * 0.13, CP_Y + 0.07, zh + 0.15), 0.025, 0.02, 0.025), osso: "head", cel: KC.olho });
    P.push({ tris: loft([{ c: V(s * 0.08, CP_Y + 0.08, zh + 0.2), rx: 0.014, ry: 0.014 }, { c: V(s * 0.25, CP_Y + 0.3, zh + 0.45), rx: 0.01, ry: 0.01 }, { c: V(s * 0.4, CP_Y + 0.38, zh + 0.6), rx: 0.002, ry: 0.002 }], 3, { capB: false }), osso: "head", cel: KC.antena });
  }
  return P;
}
function centopeiaClipes(o) {
  const C = [];
  /** onda lateral (cabeça → cauda) e patas em onda; amp em rad por segmento, k ondas no corpo */
  const onda = (P, u, amp, k = 1.2, curva = 0, patas = 0.35, freq = 1) => {
    for (let i = 0; i < CP_N; i++) {
      const ph = TAU * (freq * u + (k * (CP_N - i)) / CP_N);
      soma(P, "c" + i, [0, (i ? amp : amp * 0.5) * Math.sin(ph) + curva, 0]);
      for (const s of [1, -1]) {
        const lp = TAU * (freq * 2 * u + i / 3.5) + (s > 0 ? 0 : Math.PI);
        soma(P, `k${i}${s > 0 ? "l" : "r"}`, [0, -s * patas * Math.sin(lp), s * 0.25 * Math.max(0, Math.cos(lp))]);
      }
    }
  };
  /** frente erguida: n segmentos da frente sobem `alt` rad e a cabeça volta a olhar à frente */
  const ergue = (P, k, n = 5) => {
    for (let i = CP_N - n; i < CP_N; i++) soma(P, "c" + i, [(i === CP_N - n ? -0.75 : i === CP_N - n + 1 ? -0.45 : 0.12) * k, 0, 0]);
    soma(P, "head", [0.55 * k, 0, 0]);
  };
  const mand = (P, a) => {
    soma(P, "mandL", [0, a, 0]);
    soma(P, "mandR", [0, -a, 0]);
  };
  C.push(clipe("cpIdle", 2.6, true, (u) => {
    const P = {};
    onda(P, u, 0.03, 0.8, 0, 0.05);
    soma(P, "head", [0.05 * Math.sin(TAU * u), 0.1 * Math.sin(TAU * u + 1), 0]);
    mand(P, 0.15 * Math.max(0, Math.sin(TAU * 3 * u)));
    return P;
  }, o));
  C.push(clipe("cpSlither", 1.0, true, (u) => {
    const P = {};
    onda(P, u, 0.12, 1.3, 0, 0.45);
    mand(P, 0.1);
    return P;
  }, o, { speed: 2.4 }));
  C.push(clipe("cpRear", 1.8, false, (u) => {
    const P = {};
    const k = rise(u, 0, 0.3) * (1 - rise(u, 0.82, 1));
    onda(P, u * 2, 0.04 * k, 1, 0, 0.1);
    ergue(P, k);
    soma(P, "head", [0.06 * Math.sin(TAU * 3 * u) * k, 0.12 * Math.sin(TAU * 2 * u) * k, 0]);
    mand(P, 0.45 * k);
    for (let i = CP_N - 5; i < CP_N; i++) for (const s of [1, -1]) soma(P, `k${i}${s > 0 ? "l" : "r"}`, [0, -s * 0.35 * k * Math.sin(TAU * 4 * u + i), s * 0.5 * k]);
    return P;
  }, o, { events: [{ name: "ameaca", u: 0.35 }], nota: "ergue a frente (≈ 1,6 m), patas da frente agitando; aviso antes da investida" }));
  C.push(clipe("cpCharge", 0.6, true, (u) => {
    const P = {};
    onda(P, u, 0.08, 1.2, 0.07, 0.6, 1);
    soma(P, "head", [0.08, -0.3, 0]);
    mand(P, 0.4);
    return P;
  }, o, { speed: 7.0, nota: "investida em curva: corpo arqueado para a esquerda (+X); a cena faz a trajetória em arco" }));
  C.push(clipe("cpBite", 0.8, false, (u) => {
    const P = {};
    const sobe = rise(u, 0, 0.3) * (1 - rise(u, 0.32, 0.45));
    const bote = rise(u, 0.3, 0.45) * (1 - rise(u, 0.6, 1));
    ergue(P, 0.6 * sobe - 0.1 * bote, 4);
    soma(P, "root", [0, 0, 0], [0, 0, 0.5 * bote]);
    soma(P, "head", [0.4 * bote, 0, 0]);
    mand(P, 0.6 * rise(u, 0.1, 0.35) * (1 - rise(u, 0.42, 0.48)));
    return P;
  }, o, { events: [{ name: "impact", u: 0.45 }], alcance: 0.5 }));
  C.push(clipe("cpHit", 0.5, false, (u) => {
    const P = {};
    const k = bump(u, 0, 0.85) * (1 - u * 0.3);
    for (let i = 0; i < CP_N; i++) soma(P, "c" + i, [0, 0.12 * k * Math.sin((i / CP_N) * Math.PI * 2), 0.05 * k]);
    soma(P, "head", [-0.3 * k, 0.2 * k, 0]);
    mand(P, 0.5 * k);
    return P;
  }, o));
  C.push(clipe("cpDeath", 2.0, false, (u) => {
    const P = {};
    const w = 1 - rise(u, 0.3, 0.85);
    onda(P, u * 3, 0.25 * w, 1.5, 0, 0.6 * w, 1);
    const vira = rise(u, 0.4, 0.7);
    soma(P, "root", [0, 0, Math.PI * vira], [0, 2 * CP_Y * vira, 0]);
    for (let i = 0; i < CP_N; i++) for (const s of [1, -1]) soma(P, `k${i}${s > 0 ? "l" : "r"}`, [0, 0, -s * 0.8 * rise(u, 0.6, 1)]);
    mand(P, 0.5 * rise(u, 0.5, 1));
    return P;
  }, o, { events: [{ name: "chao", u: 0.7 }], nota: "se contorce e vira de barriga para cima, patas encolhidas" }));
  return C;
}

// ------------------------------------------------------------------------------ exportação
export const MONSTROS = [
  { id: "lobo", mo: "mo.lobo", nome: "Lobo Cinzento", prefixo: "lo", ossos: LOBO_OSSOS, pecas: loboPecas, clipes: loboClipes, paleta: LOBO_PALETA, teto: 3000, ombro: { alvo: 0.8, z: [0.1, 0.3] }, nota: "matilha de 3–5; cerca (loStrafeL/R), morde (loBite) e recua (loRetreat)" },
  { id: "javali", mo: "mo.javali", nome: "Javali de Musgo", prefixo: "jv", ossos: JAVALI_OSSOS, pecas: javaliPecas, clipes: javaliClipes, paleta: JAVALI_PALETA, teto: 3000, nota: "mini-chefe: prepara (jvChargePrep), investe em linha (jvCharge), bate (jvCrash) e fica atordoado (jvStun)" },
  { id: "urso", mo: "mo.urso", nome: "Urso de Cicatriz", prefixo: "ur", ossos: URSO_OSSOS, pecas: ursoPecas, clipes: ursoClipes, paleta: URSO_PALETA, teto: 4000, nota: "2º mini-chefe: golpe de pata que derruba (urSwipe), em pé ruge e atordoa (urRoar); cicatriz de garra no ombro e no olho esquerdos" },
  { id: "aranha", mo: "mo.aranha", nome: "Aranha da Névoa", prefixo: "ah", ossos: ARANHA_OSSOS, pecas: aranhaPecas, clipes: aranhaClipes, paleta: ARANHA_PALETA, teto: 2500, nota: "desce do fio (ahDescend), bote (ahLunge), cospe teia (ahSpit, evento teia)" },
  { id: "centopeia", mo: "mo.centopeia", nome: "Centopeia Gigante", prefixo: "cp", ossos: CENTOPEIA_OSSOS, pecas: centopeiaPecas, clipes: centopeiaClipes, paleta: CENTOPEIA_PALETA, teto: 5000, nota: "corrente de 14 segmentos; ergue-se (cpRear), investe em curva (cpCharge), morde (cpBite)" },
  { id: "cobra", mo: "mo.cobra", nome: "Víbora do Capim", prefixo: "cb", ossos: COBRA_OSSOS, pecas: cobraPecas, clipes: cobraClipes, paleta: COBRA_PALETA, teto: 1000, nota: "escondida no capim alto (cbHidden), bote (cbStrike) envenena, rasteja (cbSlither)" },
];

const r6 = (x) => Math.round(x * 1e6) / 1e6;
function clipMeta(c) {
  const u = c.userData ?? {};
  const o = { duracao: r6(c.duration), loop: !!u.loop };
  if (u.speed) o.velocidadeModelo = o.velocidade = r6(u.speed);
  if (u.lateral) o.lateral = u.lateral;
  if (u.alcance) o.alcance = u.alcance;
  if (u.events?.length) o.eventos = u.events.map((e) => ({ nome: e.name, u: r6(e.u), t: r6(e.u * c.duration) }));
  const imp = u.events?.find((e) => e.name === "impact");
  o.impacto = imp ? r6(imp.u) : null;
  if (u.nota) o.nota = u.nota;
  return o;
}

/** monta o monstro (malha + esqueleto + clipes), sem exportar */
export function montarMonstro(id) {
  const M = MONSTROS.find((m) => m.id === id);
  const tex = paleta(id + "_paleta", M.paleta);
  const m = montar(id, M.ossos, M.pecas(), tex);
  if (m.tris > M.teto) throw new Error(`${id}: ${m.tris} triângulos (teto ${M.teto})`);
  // escala pela altura da cernelha (topo do corpo entre as patas da frente), no nó do grupo: malha,
  // ossos e trilhas de posição escalam juntos
  let escala = 1, ombro = null;
  if (M.ombro) {
    const p = m.malha.geometry.attributes.position;
    let top = 0;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) >= M.ombro.z[0] && p.getZ(i) <= M.ombro.z[1] && Math.abs(p.getX(i)) < 0.12) top = Math.max(top, p.getY(i));
    escala = M.ombro.alvo / top;
    ombro = { antes: r6(top), alvo: M.ombro.alvo };
    m.grupo.scale.setScalar(escala);
    m.grupo.updateMatrixWorld(true);
  }
  return { M, ...m, clipes: M.clipes(m.ossos), tex, escala, ombro };
}

export async function exportarMonstro(id) {
  const m = montarMonstro(id);
  const scene = new T.Scene();
  scene.name = id;
  scene.add(m.grupo);
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: m.clipes, onlyVisible: false, trs: true, maxTextureSize: 512 });
  const box = new T.Box3().setFromObject(m.malha);
  const meta = {
    id, mo: m.M.mo, nome: m.M.nome, prefixo: m.M.prefixo, nota: m.M.nota,
    fonte: "coroas/src/lamina/exportar/monstros.js",
    escala: r6(m.escala), ombro: m.ombro, altura: r6(box.max.y), comprimento: r6(box.max.z - box.min.z), largura: r6(box.max.x - box.min.x),
    triangulos: m.tris, tetoTriangulos: m.M.teto,
    textura: { arquivo: `res://assets/personagens/monstros/texturas/${id}_paleta.png`, tamanho: TEX, celulas: GRID * GRID },
    material: id + "_pelo",
    ossos: [...m.ossos.keys()],
    clipes: Object.fromEntries(m.clipes.map((c) => [c.name, clipMeta(c)])),
  };
  return { glb, meta };
}

window.__monstros = { MONSTROS: MONSTROS.map(({ id, nome }) => ({ id, nome })), exportarMonstro, montarMonstro };
window.__monstrosPronto = true;
