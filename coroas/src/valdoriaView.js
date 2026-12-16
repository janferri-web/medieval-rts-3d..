// 2.0 • Valdória em 3D: muralha de tijolo com sapata de pedra e friso claro
// (Castelo de la Mota), torres redondas com ameias (Bodiam), portões
// monumentais, palácio, torre de menagem, igreja com rosácea e cupulinhas
// (Javier), basílica com grande cúpula e minaretes, mercado, fonte, jardins,
// casas com troca de detalhe pela distância, fumaça e estandartes da águia.
// Tudo entra na cena antes da névoa de guerra, para que ela escureça a cidade.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { catapultFactory } from "./catapult.js";
import { IMPERIO } from "./chapter.js";

const DIR = "./08_Valdoria/";
const NEAR = 95; // m: abaixo disso, modelo detalhado; acima, versão leve.
const CROWD_NEAR = 48; // m do ponto olhado: casas de enfeite detalhadas
const CROWD_MAX = 14; // casas de enfeite detalhadas de cada tipo, no máximo
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const M = (x = 0, y = 0, z = 0, yaw = 0, sx = 1, sy = sx, sz = sx) =>
  new T.Matrix4().compose(
    v3(x, y, z),
    new T.Quaternion().setFromAxisAngle(v3(0, 1, 0), yaw),
    v3(sx, sy, sz),
  );

// ── Texturas pintadas ────────────────────────────────────────────────────────
function canvas(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Águia imperial dourada em campo carmim com orla de ouro.
export function eagleBanner(cloth = IMPERIO.pano, gold = IMPERIO.orla) {
  return canvas(256, 192, (g, w, h) => {
    g.fillStyle = cloth;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = gold;
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = gold;
    g.save();
    g.translate(w / 2, h / 2 + 4);
    // asas abertas em degraus
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, -18);
      g.lineTo(s * 30, -40);
      g.lineTo(s * 78, -54);
      g.lineTo(s * 70, -36);
      g.lineTo(s * 84, -30);
      g.lineTo(s * 70, -16);
      g.lineTo(s * 80, -8);
      g.lineTo(s * 62, 2);
      g.lineTo(s * 66, 12);
      g.lineTo(s * 30, 8);
      g.lineTo(0, 14);
      g.fill();
    }
    // corpo, cauda e cabeça
    g.beginPath();
    g.ellipse(0, 4, 14, 30, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-16, 30);
    g.lineTo(0, 58);
    g.lineTo(16, 30);
    g.fill();
    g.beginPath();
    g.arc(0, -32, 11, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(8, -34);
    g.lineTo(22, -28);
    g.lineTo(8, -26);
    g.fill();
    g.fillStyle = cloth;
    g.beginPath();
    g.arc(3, -34, 2.6, 0, Math.PI * 2);
    g.fill();
    g.restore();
  });
}
// Rosácea: rendilhado radial com vitrais.
function roseWindow() {
  return canvas(256, 256, (g, w) => {
    const c = w / 2;
    g.fillStyle = "#d9c7a1";
    g.fillRect(0, 0, w, w);
    const glass = ["#2a4f8f", "#a8322e", "#d9a33a", "#2f7a5a"];
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2,
        a1 = ((i + 1) / 16) * Math.PI * 2;
      g.fillStyle = glass[i % 4];
      g.beginPath();
      g.moveTo(c, c);
      g.arc(c, c, 112, a0 + 0.03, a1 - 0.03);
      g.fill();
    }
    g.strokeStyle = "#e9dcbc";
    g.lineWidth = 9;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30);
      g.lineTo(c + Math.cos(a) * 114, c + Math.sin(a) * 114);
      g.stroke();
    }
    for (const r of [30, 70, 116]) {
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = "#c69a3a";
    g.beginPath();
    g.arc(c, c, 24, 0, Math.PI * 2);
    g.fill();
  });
}
function stripes(a, b) {
  return canvas(128, 64, (g) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? b : a;
      g.fillRect(i * 16, 0, 16, 64);
    }
    g.fillStyle = "rgba(0,0,0,.18)";
    g.fillRect(0, 52, 128, 12);
  });
}
function puff() {
  const t = canvas(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    r.addColorStop(0, "rgba(235,232,226,.85)");
    r.addColorStop(0.55, "rgba(215,212,206,.35)");
    r.addColorStop(1, "rgba(200,200,200,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

// ── Geometria utilitária ─────────────────────────────────────────────────────
// UV planar pela normal, em metros (s = repetições por metro).
function planarUV(g, s = 1 / 3) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    let u, w;
    if (ax >= ay && ax >= az) (u = p.getZ(i)), (w = p.getY(i));
    else if (ay >= az) (u = p.getX(i)), (w = p.getZ(i));
    else (u = p.getX(i)), (w = p.getY(i));
    uv[i * 2] = u * s;
    uv[i * 2 + 1] = w * s;
  }
  g.setAttribute("uv", new T.BufferAttribute(uv, 2));
  return g;
}
const box = (w, h, d) => planarUV(new T.BoxGeometry(w, h, d).translate(0, h / 2, 0));
function cyl(rt, rb, h, seg = 20, open = false, s = 1 / 3) {
  const g = new T.CylinderGeometry(rt, rb, h, seg, 1, open).translate(0, h / 2, 0);
  const uv = g.attributes.uv,
    around = Math.PI * (rt + rb);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around * s, uv.getY(i) * h * s);
  return g;
}
function dome(r, seg = 20, part = 0.5) {
  const g = new T.SphereGeometry(r, seg, Math.max(4, seg >> 1), 0, Math.PI * 2, 0, Math.PI * part);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 2, uv.getY(i) * r);
  return g;
}
function gable(w, h, d) {
  const s = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)]);
  const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
  g.computeVertexNormals();
  return planarUV(g, 1 / 3);
}
// Junta peças por material e devolve uma malha por material.
class Bag {
  l = {};
  add(key, g, m) {
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.uv) planarUV(g);
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    if (m) g.applyMatrix4(m);
    (this.l[key] ||= []).push(g);
    return this;
  }
  build(mats, shadow = true) {
    const group = new T.Group();
    for (const [k, list] of Object.entries(this.l)) {
      const mesh = new T.Mesh(mergeGeometries(list), mats[k]);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
    this.l = {};
    return group;
  }
}

// ── Modelos GLB (detalhado + longe) ──────────────────────────────────────────
// Os GLB vêm quantizados (inteiros normalizados): transformar direto cortaria
// as posições em ±1. Copia tudo para float antes de mover e escalar.
function floatGeometry(src) {
  const g = new T.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) {
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++)
      for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j);
    g.setAttribute(k, new T.BufferAttribute(f, a.itemSize));
  }
  if (src.index) g.setIndex(src.index.clone());
  return g;
}
async function loadModel(gl, name, banner) {
  const read = async (file) => {
    const scene = (await gl.loadAsync(DIR + file + ".glb")).scene;
    scene.updateMatrixWorld(true);
    const parts = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = floatGeometry(o.geometry).applyMatrix4(o.matrixWorld);
      const m = o.material;
      m.roughness = Math.max(m.roughness ?? 1, 0.8);
      if (!/iron|metal|ferro/i.test(m.name)) m.metalness = 0;
      if (m.map) m.map.anisotropy = 4;
      if (/Estandarte|Banner/i.test(m.name)) {
        m.map = banner;
        m.color?.set(0xffffff);
        m.side = T.DoubleSide;
      }
      parts.push({ g, m });
    });
    return parts;
  };
  const [near, far] = await Promise.all([read(name), read(name + "_longe")]);
  const b = new T.Box3();
  for (const p of near) {
    p.g.computeBoundingBox();
    b.union(p.g.boundingBox);
  }
  const mid = b.getCenter(v3());
  for (const p of [...near, ...far]) p.g.translate(-mid.x, -b.min.y, -mid.z);
  return { near, far, size: b.getSize(v3()) };
}
// Objeto único com dois níveis de detalhe (o renderizador troca sozinho).
function lodOf(model, scale) {
  const lod = new T.LOD();
  for (const [parts, d] of [
    [model.near, 0],
    [model.far, NEAR],
  ]) {
    const g = new T.Group();
    for (const p of parts) {
      const mesh = new T.Mesh(p.g, p.m);
      mesh.castShadow = d === 0;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    g.scale.setScalar(scale);
    lod.addLevel(g, d);
  }
  return lod;
}
// Muitas cópias do mesmo modelo: instâncias, separadas em perto/longe.
function crowd(scene, model, list) {
  const make = (parts, shadow) =>
    parts.map((p) => {
      const m = new T.InstancedMesh(p.g, p.m, list.length);
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.count = 0;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    });
  const near = make(model.near, true),
    far = make(model.far, false);
  let last = null;
  // Detalhe só perto do ponto que a câmera olha, e no máximo CROWD_MAX casas.
  function update(focus) {
    if (last && last.distanceToSquared(focus) < 9) return;
    last = (last || v3()).copy(focus);
    const order = list
      .map((it) => [Math.hypot(it.x - focus.x, it.z - focus.z), it])
      .sort((p, q) => p[0] - q[0]);
    let a = 0,
      b = 0;
    for (const [d, it] of order) {
      const close = d < CROWD_NEAR && a < CROWD_MAX;
      if (close) for (const m of near) m.setMatrixAt(a, it.m);
      else for (const m of far) m.setMatrixAt(b, it.m);
      close ? a++ : b++;
    }
    for (const m of near) (m.count = a), (m.instanceMatrix.needsUpdate = true);
    for (const m of far) (m.count = b), (m.instanceMatrix.needsUpdate = true);
  }
  return { update };
}

// ── Cidade ───────────────────────────────────────────────────────────────────
export async function valdoriaCity(scene, w, gl, tex, empire) {
  const map = w.map,
    wall = map.muralha,
    plato = wall.plato,
    banner = eagleBanner();
  const names = ["portao", "palacio", "casa_menor", "casa_torre", "estabulo", "oficina", "muralha", "carroca"];
  const models = Object.fromEntries(
    await Promise.all(names.map(async (n) => [n, await loadModel(gl, n, banner)])),
  );
  // Materiais da própria família de modelos: o tijolo, o reboco claro e a
  // pedra das casas também vestem a muralha e as torres.
  const pick = (n) => models.muralha.near.find((p) => p.m.name === n)?.m;
  const tint = (m, c) => {
    const k = m.clone();
    k.color.multiply(new T.Color(c));
    return k;
  };
  const brick = pick("earth"),
    mats = {
      brick,
      brickDark: pick("earth_dark") || tint(brick, 0x9a8070),
      plaster: pick("plaster"),
      stone: pick("stone"),
      mortar: pick("mortar") || pick("stone"),
      lime: new T.MeshStandardMaterial({ map: tex.stone, color: 0xf0dfbc, roughness: 0.95 }),
      rose: new T.MeshStandardMaterial({ color: 0xe0a68e, map: brick.map, roughness: 0.92 }),
      lead: new T.MeshStandardMaterial({ color: 0x5f6c78, roughness: 0.5, metalness: 0.35 }),
      gold: new T.MeshStandardMaterial({ color: 0xd8ac4a, roughness: 0.35, metalness: 0.8 }),
      clay: models.casa_menor.near.find((p) => p.m.name === "clay")?.m ||
        new T.MeshStandardMaterial({ color: 0xa4553a, roughness: 0.9 }),
      wood: models.portao.near.find((p) => p.m.name === "wood")?.m ||
        new T.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }),
      shadow: new T.MeshStandardMaterial({ color: 0x241a15, roughness: 1 }),
      iron: new T.MeshStandardMaterial({ color: 0x33363c, roughness: 0.5, metalness: 0.7 }),
      hedge: new T.MeshStandardMaterial({ color: 0x3d6b33, roughness: 1 }),
      cypress: new T.MeshStandardMaterial({ color: 0x2c4f2c, roughness: 1 }),
      water: new T.MeshStandardMaterial({ color: 0x4f9fb0, roughness: 0.12, metalness: 0.2 }),
      glass: new T.MeshStandardMaterial({ map: roseWindow(), roughness: 0.4, emissive: 0x231206 }),
      flowers: new T.MeshStandardMaterial({ color: 0xc8495a, roughness: 1 }),
      flowers2: new T.MeshStandardMaterial({ color: 0xe8c24a, roughness: 1 }),
    };
  for (const k of ["brick", "plaster", "stone", "mortar", "brickDark"]) {
    const m = mats[k];
    if (m?.map) {
      m.map.wrapS = m.map.wrapT = T.RepeatWrapping;
      m.map.needsUpdate = true;
    }
  }
  const root = new T.Group();
  root.name = "valdoria";
  scene.add(root);

  // ── Estandartes ondulantes (uma malha instanciada) ─────────────────────────
  const wave = { value: 0 };
  const flagMat = new T.MeshStandardMaterial({ map: banner, side: T.DoubleSide, roughness: 0.85 });
  flagMat.onBeforeCompile = (sh) => {
    sh.uniforms.wave = wave;
    sh.vertexShader =
      "uniform float wave;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 float f=clamp(position.x/2.6,0.,1.);
 transformed.z+=sin(position.x*2.3-wave*3.1+instanceMatrix[3].x)*.32*f;
 transformed.y-=f*f*.18;`,
      );
  };
  const flags = [],
    poles = new Bag();
  const flag = (x, y, z, size = 1, yaw = 0) => {
    poles.add("wood", cyl(0.07, 0.09, 3.4 * size, 6), M(x, y, z));
    flags.push(M(x, y + 3.3 * size - 1.75 * size, z, yaw, size));
  };

  // ── Torre redonda (la Mota / Bodiam) ───────────────────────────────────────
  function roundTower(bag, x, z, base, top, r) {
    const talus = Math.max(2.5, plato + 1.6 - base);
    bag.add("stone", cyl(r + 0.1, r + 1.2, talus, 22), M(x, base, z));
    bag.add("brick", cyl(r, r, top - base - talus, 22), M(x, base + talus, z));
    bag.add("plaster", cyl(r + 0.22, r + 0.22, 0.45, 22), M(x, base + talus + (top - base - talus) * 0.55, z));
    bag.add("brickDark", cyl(r + 0.55, r + 0.05, 0.9, 22), M(x, top - 0.9, z));
    bag.add("brick", cyl(r + 0.55, r + 0.55, 1.0, 22, true), M(x, top, z));
    bag.add("mortar", cyl(r + 0.3, r + 0.3, 0.25, 22), M(x, top - 0.1, z));
    const n = Math.max(8, Math.round((r + 0.55) * 2.2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      bag.add("brick", box(0.95, 1.1, 0.6), M(x + Math.cos(a) * (r + 0.3), top + 1, z + Math.sin(a) * (r + 0.3), -a + Math.PI / 2));
      bag.add("plaster", box(1.05, 0.16, 0.7), M(x + Math.cos(a) * (r + 0.3), top + 2.1, z + Math.sin(a) * (r + 0.3), -a + Math.PI / 2));
    }
    // seteiras
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      bag.add("shadow", box(0.35, 1.6, 0.3), M(x + Math.cos(a) * (r - 0.05), base + talus + 2.5, z + Math.sin(a) * (r - 0.05), -a + Math.PI / 2));
    }
  }

  // ── Muralha ────────────────────────────────────────────────────────────────
  const P = wall.pontos,
    thick = wall.espessura,
    top = plato + wall.altura - 1;
  const gates = map.portoes;
  const cx = P.reduce((a, p) => a + p[0], 0) / P.length,
    cz = P.reduce((a, p) => a + p[1], 0) / P.length;
  const wallBag = new Bag(),
    merlons = [],
    towerSpots = [];
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i],
      [bx, bz] = P[(i + 1) % P.length],
      L = Math.hypot(bx - ax, bz - az),
      dx = (bx - ax) / L,
      dz = (bz - az) / L;
    // normal para fora
    let nx = dz,
      nz = -dx;
    if (nx * ((ax + bx) / 2 - cx) + nz * ((az + bz) / 2 - cz) < 0) (nx = -nx), (nz = -nz);
    const yaw = -Math.atan2(dz, dx);
    // trechos sem os vãos dos portões
    const cuts = [];
    for (const g of gates) {
      const t = (g.x - ax) * dx + (g.z - az) * dz,
        off = Math.abs((g.x - ax) * nx + (g.z - az) * nz);
      if (off < 3 && t > 0 && t < L) cuts.push([t - g.largura / 2 + 0.6, t + g.largura / 2 - 0.6]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    const spans = [];
    let s0 = 0;
    for (const [c0, c1] of cuts) spans.push([s0, c0]), (s0 = c1);
    spans.push([s0, L]);
    for (const [t0, t1] of spans) {
      const len = t1 - t0;
      if (len < 0.5) continue;
      const tm = (t0 + t1) / 2,
        x = ax + dx * tm,
        z = az + dz * tm;
      let base = plato;
      for (let k = 0; k <= 6; k++) {
        const tt = t0 + (len * k) / 6;
        base = Math.min(base, w.h(ax + dx * tt + nx * 2.6, az + dz * tt + nz * 2.6));
      }
      base -= 0.6;
      const talus = plato + 1.8 - base;
      wallBag.add("stone", box(len, talus, thick + 1.4), M(x + nx * 0.4, base, z + nz * 0.4, yaw));
      wallBag.add("brick", box(len, top - plato - 1.8, thick), M(x, plato + 1.8, z, yaw));
      wallBag.add("plaster", box(len, 0.42, thick + 0.36), M(x, plato + (top - plato) * 0.62, z, yaw));
      wallBag.add("brickDark", box(len, 0.5, thick + 0.8), M(x + nx * 0.2, top - 0.5, z + nz * 0.2, yaw));
      wallBag.add("brick", box(len, 0.9, 0.55), M(x + nx * (thick / 2 + 0.12), top, z + nz * (thick / 2 + 0.12), yaw));
      wallBag.add("brick", box(len, 0.6, 0.45), M(x - nx * (thick / 2 - 0.2), top, z - nz * (thick / 2 - 0.2), yaw));
      wallBag.add("mortar", box(len, 0.12, thick - 0.3), M(x, top - 0.02, z, yaw));
      // ameias para fora
      const n = Math.floor(len / 2.3);
      for (let k = 0; k < n; k++) {
        const tt = t0 + (k + 0.5) * (len / n);
        merlons.push(M(ax + dx * tt + nx * (thick / 2 + 0.12), top + 0.9, az + dz * tt + nz * (thick / 2 + 0.12), yaw));
      }
    }
    // torres: nos vértices e a cada ~38 m, longe dos portões
    towerSpots.push([ax, az]);
    const k = Math.floor(L / 38);
    for (let j = 1; j <= k; j++) {
      const t = (L * j) / (k + 1);
      const tx = ax + dx * t,
        tz = az + dz * t;
      if (gates.some((g) => Math.hypot(g.x - tx, g.z - tz) < 26)) continue;
      towerSpots.push([tx, tz]);
    }
  }
  for (const [x, z] of towerSpots) {
    let base = plato;
    for (let a = 0; a < 6; a++) base = Math.min(base, w.h(x + Math.cos(a) * 5, z + Math.sin(a) * 5));
    roundTower(wallBag, x, z, base - 0.6, top + 3.2, 4.3);
    flag(x, top + 4.2, z, 1);
  }
  const wallGroup = wallBag.build(mats);
  root.add(wallGroup);
  // ameias da muralha: uma instância por dente
  const merlonGeo = mergeGeometries([box(1.05, 1.15, 0.6), box(1.15, 0.16, 0.72).translate(0, 1.15, 0)].map((g) => g.toNonIndexed()));
  const merlonMesh = new T.InstancedMesh(merlonGeo, mats.brick, merlons.length);
  merlons.forEach((m, i) => merlonMesh.setMatrixAt(i, m));
  merlonMesh.castShadow = merlonMesh.receiveShadow = true;
  root.add(merlonMesh);

  // ── Torre de menagem (keep) ────────────────────────────────────────────────
  const landmark = (d, build) => {
    const bag = new Bag();
    const h = w.h(d.x, d.z);
    build(bag, h);
    const g = bag.build(mats);
    root.add(g);
    return g;
  };
  for (const d of map.decor) {
    if (d.tipo === "menagem")
      landmark(d, (bag, h) => {
        const { x, z } = d,
          S = 13,
          H = 34,
          b0 = h - 0.5;
        bag.add("stone", box(S + 3, 4, S + 3), M(x, b0, z));
        bag.add("brick", box(S, H, S), M(x, b0 + 3.5, z));
        for (const f of [0.35, 0.62, 0.86]) bag.add("plaster", box(S + 0.4, 0.45, S + 0.4), M(x, b0 + 3.5 + H * f, z));
        bag.add("brickDark", box(S + 1.2, 1.1, S + 1.2), M(x, b0 + 3.5 + H - 1.1, z));
        // janelas geminadas
        for (let s = 0; s < 4; s++) {
          const a = (s * Math.PI) / 2;
          for (const yy of [0.48, 0.74])
            for (const o of [-1.4, 1.4])
              bag.add("shadow", box(0.9, 2.2, 0.4), M(x + Math.sin(a) * (S / 2) + Math.cos(a) * o, b0 + 3.5 + H * yy, z + Math.cos(a) * (S / 2) - Math.sin(a) * o, a));
        }
        const tt = b0 + 3.5 + H;
        for (let s = 0; s < 4; s++) {
          const a = (s * Math.PI) / 2;
          for (let k = -2; k <= 2; k++)
            bag.add("brick", box(1.2, 1.3, 0.7), M(x + Math.sin(a) * (S / 2 + 0.4) + Math.cos(a) * k * 2.6, tt, z + Math.cos(a) * (S / 2 + 0.4) - Math.sin(a) * k * 2.6, a));
        }
        // garitas nos cantos
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const gx = x + sx * (S / 2 + 0.6),
            gz = z + sz * (S / 2 + 0.6);
          bag.add("brickDark", cyl(1.7, 0.3, 2.6, 14), M(gx, tt - 4.2, gz));
          bag.add("brick", cyl(1.7, 1.7, 4.2, 14), M(gx, tt - 1.6, gz));
          bag.add("plaster", cyl(1.85, 1.85, 0.25, 14), M(gx, tt + 2.6, gz));
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            bag.add("brick", box(0.6, 0.8, 0.35), M(gx + Math.cos(a) * 1.55, tt + 2.85, gz + Math.sin(a) * 1.55, -a + Math.PI / 2));
          }
        }
        bag.add("mortar", box(S - 0.4, 0.2, S - 0.4), M(x, tt - 0.2, z));
        flag(x, tt, z, 1.8);
      });
    else if (d.tipo === "catedral")
      landmark(d, (bag, h) => {
        // Igreja ao modo de Javier: fachada clara, rosácea e duas cupulinhas.
        const yaw = Math.atan2(-d.x, 0),
          b0 = h - 0.4,
          at = (lx, y, lz) => {
            const c = Math.cos(yaw),
              s = Math.sin(yaw);
            return [d.x + lx * c + lz * s, y, d.z - lx * s + lz * c];
          },
          put = (k, g, lx, y, lz, ry = 0) => {
            const [X, Y, Z] = at(lx, y, lz);
            bag.add(k, g, M(X, Y, Z, yaw + ry));
          };
        put("stone", box(15, 1.2, 32), 0, b0, -12);
        put("lime", box(12, 12, 26), 0, b0 + 1, -14);
        put("clay", gable(12.8, 5, 26.4), 0, b0 + 13, -14);
        put("lime", box(15.5, 16, 1.6), 0, b0 + 1, 0);
        put("lime", gable(15.5, 5.5, 1.6), 0, b0 + 17, 0);
        put("plaster", box(16, 0.5, 1.9), 0, b0 + 9, 0);
        put("glass", new T.CircleGeometry(2.6, 24), 0, b0 + 12.4, 0.82);
        put("plaster", new T.RingGeometry(2.6, 3.1, 24), 0, b0 + 12.4, 0.83);
        put("shadow", box(3.4, 5.2, 0.5), 0, b0 + 1, 0.7);
        put("shadow", new T.CircleGeometry(1.7, 16, 0, Math.PI), 0, b0 + 6.2, 0.96);
        put("plaster", box(4.6, 0.4, 0.8), 0, b0 + 6.9, 0.9);
        // abside
        put("lime", cyl(6, 6, 11, 18), 0, b0 + 1, -27);
        put("clay", dome(6.2, 18), 0, b0 + 12, -27);
        // torres gêmeas com cupulinhas
        for (const s of [-1, 1]) {
          put("lime", box(3.6, 18, 3.6), s * 6.4, b0 + 1, 0.4);
          put("plaster", box(4, 0.4, 4), s * 6.4, b0 + 19, 0.4);
          put("lime", cyl(1.6, 1.6, 2.6, 8), s * 6.4, b0 + 19.4, 0.4);
          put("shadow", box(0.6, 1.4, 3.3), s * 6.4, b0 + 20, 0.4);
          put("lead", dome(1.75, 12), s * 6.4, b0 + 22, 0.4);
          put("gold", cyl(0.08, 0.12, 1.6, 6), s * 6.4, b0 + 23.6, 0.4);
          put("gold", box(0.7, 0.1, 0.1), s * 6.4, b0 + 24.6, 0.4);
        }
        // contrafortes
        for (const s of [-1, 1])
          for (let k = 0; k < 4; k++) put("lime", box(1, 9, 1.6), s * 6.4, b0 + 1, -5 - k * 6.5);
        put("gold", cyl(0.1, 0.12, 2.6, 6), 0, b0 + 22.4, 0);
        put("gold", box(1.1, 0.14, 0.14), 0, b0 + 24, 0);
      });
    else if (d.tipo === "basilica")
      landmark(d, (bag, h) => {
        // Grande cúpula sobre tambor, meias-cúpulas e quatro minaretes.
        const yaw = Math.atan2(-d.x, 0),
          b0 = h - 0.4,
          put = (k, g, lx, y, lz, ry = 0) => {
            const c = Math.cos(yaw),
              s = Math.sin(yaw);
            bag.add(k, g, M(d.x + lx * c + lz * s, y, d.z - lx * s + lz * c, yaw + ry));
          };
        put("stone", box(28, 1.2, 28), 0, b0, 0);
        put("rose", box(24, 11, 24), 0, b0 + 1, 0);
        put("plaster", box(24.6, 0.5, 24.6), 0, b0 + 7.5, 0);
        put("plaster", box(25, 0.6, 25), 0, b0 + 12, 0);
        put("rose", cyl(8.6, 9.2, 3, 24), 0, b0 + 12.4, 0);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          put("shadow", box(0.7, 1.4, 0.4), Math.cos(a) * 8.75, b0 + 13.1, Math.sin(a) * 8.75, -a + Math.PI / 2);
        }
        const big = dome(9.4, 28);
        big.scale(1, 0.78, 1);
        put("lead", big, 0, b0 + 15.3, 0);
        put("gold", cyl(0.1, 0.35, 2.2, 8), 0, b0 + 22.4, 0);
        for (const s of [-1, 1]) {
          const half = new T.SphereGeometry(7, 20, 8, 0, Math.PI, 0, Math.PI / 2);
          half.scale(1, 0.75, 1);
          put("lead", half, 0, b0 + 12, s * 6.2, s > 0 ? 0 : Math.PI);
          put("rose", cyl(1.8, 1.8, 3, 10), s * 10, b0 + 12, s * 10);
          put("lead", dome(2, 10), s * 10, b0 + 15, s * 10);
          put("rose", cyl(1.8, 1.8, 3, 10), -s * 10, b0 + 12, s * 10);
          put("lead", dome(2, 10), -s * 10, b0 + 15, s * 10);
        }
        put("shadow", box(4, 5, 0.5), 0, b0 + 1, 12.1);
        put("shadow", new T.CircleGeometry(2, 16, 0, Math.PI), 0, b0 + 6, 12.36);
        // minaretes
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const mx = sx * 16,
            mz = sz * 16;
          put("lime", box(2.6, 3, 2.6), mx, b0, mz);
          put("lime", cyl(0.62, 0.75, 24, 12), mx, b0 + 3, mz);
          for (const y of [15, 22]) put("plaster", cyl(1.15, 0.7, 0.8, 12), mx, b0 + y, mz);
          put("lead", cyl(0.02, 0.72, 5, 12), mx, b0 + 27, mz);
          put("gold", cyl(0.05, 0.08, 1.2, 6), mx, b0 + 31.4, mz);
        }
      });
    else if (d.tipo === "fonte")
      landmark(d, (bag, h) => {
        bag.add("lime", cyl(3.4, 3.6, 0.9, 8), M(d.x, h - 0.2, d.z));
        bag.add("water", cyl(3.05, 3.05, 0.1, 8), M(d.x, h + 0.55, d.z));
        bag.add("lime", cyl(0.45, 0.6, 2.4, 10), M(d.x, h + 0.6, d.z));
        bag.add("lime", cyl(1.4, 0.5, 0.45, 12), M(d.x, h + 3, d.z));
        bag.add("water", cyl(1.2, 1.2, 0.08, 12), M(d.x, h + 3.42, d.z));
        bag.add("gold", cyl(0.1, 0.25, 1.4, 8), M(d.x, h + 3.4, d.z));
      });
    else if (d.tipo === "jardim")
      landmark(d, (bag, h) => {
        const W = 20,
          D = 15;
        for (const s of [-1, 1]) {
          bag.add("hedge", box(W, 0.9, 0.8), M(d.x, h - 0.1, d.z + (s * D) / 2));
          bag.add("hedge", box(0.8, 0.9, D), M(d.x + (s * W) / 2, h - 0.1, d.z));
        }
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          bag.add("hedge", box(6.5, 0.55, 4.4), M(d.x + sx * 4.4, h - 0.1, d.z + sz * 3.2));
          bag.add(sx * sz > 0 ? "flowers" : "flowers2", box(5.4, 0.35, 3.3), M(d.x + sx * 4.4, h + 0.4, d.z + sz * 3.2));
          bag.add("cypress", new T.ConeGeometry(0.9, 5.6, 8).translate(0, 2.8 + 0.6, 0), M(d.x + sx * 8.6, h, d.z + sz * 6));
          bag.add("wood", cyl(0.15, 0.2, 0.7, 6), M(d.x + sx * 8.6, h - 0.1, d.z + sz * 6));
        }
        bag.add("lime", cyl(1, 1.2, 0.7, 8), M(d.x, h - 0.1, d.z));
        bag.add("lime", cyl(0.3, 0.35, 2.2, 8), M(d.x, h + 0.6, d.z));
        bag.add("gold", new T.SphereGeometry(0.45, 10, 8).translate(0, 0.45, 0), M(d.x, h + 2.8, d.z));
      });
    else if (d.tipo === "mercado")
      landmark(d, (bag, h) => {
        // Barracas com toldos listrados ao redor da praça.
        const colors = [["#b8322c", "#f1e2c0"], ["#2d5c94", "#f1e2c0"], ["#3e7a3c", "#efe0b8"], ["#c88a2a", "#f3e6c8"]];
        const awnings = colors.map(([a, b]) => new T.MeshStandardMaterial({ map: stripes(a, b), roughness: 0.9, side: T.DoubleSide }));
        awnings.forEach((m, i) => (mats["toldo" + i] = m));
        let n = 0;
        for (const s of [-1, 1])
          for (let k = -2; k <= 1; k++) {
            const x = d.x + s * (9 + (k % 2 ? 1.5 : 0)),
              z = d.z + k * 7 + 3.5 + (s > 0 ? 1.5 : 0),
              yaw = s > 0 ? -Math.PI / 2 : Math.PI / 2,
              gh = w.h(x, z) - 0.1,
              c = Math.cos(yaw),
              sn = Math.sin(yaw),
              at = (lx, lz) => [x + lx * c + lz * sn, z - lx * sn + lz * c];
            for (const [lx, lz] of [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]]) {
              const [X, Z] = at(lx, lz);
              bag.add("wood", cyl(0.09, 0.1, lz > 0 ? 2.5 : 3.1, 6), M(X, gh, Z));
            }
            const [X, Z] = at(0, 0.4);
            bag.add("wood", box(3.4, 1, 1.2), M(X, gh, Z, yaw));
            const roof = new T.PlaneGeometry(4, 2.9).rotateX(-Math.PI / 2 + 0.28);
            bag.add("toldo" + (n++ % 4), roof, M(x, gh + 2.85, z, yaw));
            const [BX, BZ] = at(1.2 * (k % 2 ? 1 : -1), -1.8);
            bag.add("wood", cyl(0.42, 0.42, 0.9, 10), M(BX, gh, BZ));
          }
      });
  }

  // ── Casas, oficinas e estábulos instanciados ───────────────────────────────
  const KIND = {
    casa_menor: ["casa_menor", 1.25],
    casa_torre: ["casa_torre", 1.2],
    oficina: ["oficina", 1.0],
    estabulo_v: ["estabulo", 0.82],
    carroca: ["carroca", 1.1],
  };
  const groups = {};
  const chimneys = [];
  for (const d of map.decor) {
    const k = KIND[d.tipo];
    if (!k) continue;
    const [model, s] = k;
    const y = w.h(d.x, d.z) - 0.15;
    (groups[model] ||= []).push({ x: d.x, z: d.z, m: M(d.x, y, d.z, -d.yaw, s) });
    if ((d.tipo === "casa_menor" || d.tipo === "casa_torre") && chimneys.length < 16 && (d.povoado || chimneys.length % 2 === 0 || Math.abs(d.x) < 40))
      chimneys.push({ x: d.x + 0.8, y: y + models[model].size.y * s + 0.4, z: d.z - 0.6 });
  }
  const crowds = Object.entries(groups).map(([n, list]) => crowd(root, models[n], list));
  // poços dos povoados
  {
    const bag = new Bag();
    for (const d of map.decor.filter((d) => d.tipo === "poco")) {
      const h = w.h(d.x, d.z) - 0.1;
      bag.add("stone", cyl(1.2, 1.3, 1, 12), M(d.x, h, d.z));
      bag.add("shadow", cyl(0.95, 0.95, 0.05, 12), M(d.x, h + 0.96, d.z));
      for (const s of [-1, 1]) bag.add("wood", box(0.18, 2.4, 0.18), M(d.x + s * 1.05, h + 1, d.z));
      bag.add("clay", gable(2.8, 0.9, 1.6), M(d.x, h + 3.3, d.z, Math.PI / 2));
    }
    root.add(bag.build(mats));
  }

  // ── Fumaça das chaminés (limitada) ─────────────────────────────────────────
  const PER = 7,
    smokeGeo = new T.BufferGeometry(),
    smokePos = new Float32Array(chimneys.length * PER * 3);
  smokeGeo.setAttribute("position", new T.BufferAttribute(smokePos, 3));
  const smoke = new T.Points(
    smokeGeo,
    new T.PointsMaterial({ map: puff(), size: 3.2, transparent: true, opacity: 0.42, depthWrite: false, color: 0xd8d4cc }),
  );
  smoke.frustumCulled = false;
  root.add(smoke);
  for (const c of chimneys) poles.add("brickDark", box(0.7, 1.4, 0.7), M(c.x, c.y - 1, c.z));

  // ── Sítios do império (palácio, portões, torres, quartel...) ───────────────
  const sites = new Map();
  const portcullis = (() => {
    const bag = new Bag();
    for (let i = -3; i <= 3; i++) bag.add("iron", box(0.16, 6.2, 0.16), M(i * 0.8, 0, 0));
    for (let j = 0; j < 6; j++) bag.add("iron", box(5.2, 0.14, 0.16), M(0, 0.6 + j * 1.05, 0));
    for (let i = -3; i <= 3; i++) bag.add("iron", new T.ConeGeometry(0.14, 0.45, 5).rotateX(Math.PI), M(i * 0.8, -0.2, 0));
    return bag.build(mats);
  })();
  function barracks(b) {
    const bag = new Bag(),
      L = b.w - 3,
      D = b.d - 4;
    bag.add("stone", box(L + 1, 1.4, D + 1), M(0, -0.6, 0));
    bag.add("brick", box(L, 7, D), M(0, 0.8, 0));
    bag.add("plaster", box(L + 0.3, 0.35, D + 0.3), M(0, 5, 0));
    bag.add("brickDark", box(L + 0.6, 0.6, D + 0.6), M(0, 7.6, 0));
    bag.add("clay", gable(D, 3.4, L - 1).rotateY(Math.PI / 2), M(0, 8.2, 0));
    for (let k = 0; k < 5; k++) bag.add("shadow", box(1, 2, 0.3), M(-L / 2 + 2 + k * ((L - 4) / 4), 2.5, D / 2));
    bag.add("shadow", box(3, 3.8, 0.4), M(0, 0.8, D / 2));
    for (const s of [-1, 1]) {
      roundTower(bag, (s * L) / 2, D / 2, -0.6, 10, 2.2);
      roundTower(bag, (s * L) / 2, -D / 2, -0.6, 10, 2.2);
    }
    return bag.build(mats);
  }
  function siteGroup(b) {
    const g = new T.Group();
    let h = 8;
    const fit = (model, pad = 0.4) => Math.min((b.w - pad) / model.size.x, (b.d - pad) / model.size.z);
    if (b.type === "salao") {
      const s = fit(models.palacio, 0.6);
      g.add(lodOf(models.palacio, s));
      h = models.palacio.size.y * s;
    } else if (b.type === "portao") {
      const s = 16.4 / models.portao.size.x;
      g.add(lodOf(models.portao, s));
      h = models.portao.size.y * s;
      const p = portcullis.clone();
      p.position.set(0, 0.2, models.portao.size.z * s * 0.5 + 0.1);
      p.scale.set(0.92, 0.95, 1);
      g.add(p);
      g.userData.portcullis = p;
      const deck = new Bag();
      deck.add("stone", box(9, 0.6, 22), M(0, -0.5, 13));
      for (const s2 of [-1, 1]) deck.add("stone", box(0.6, 0.9, 22), M(s2 * 4.5, 0, 13));
      g.add(deck.build(mats));
    } else if (b.type === "torre") {
      const bag = new Bag();
      roundTower(bag, 0, 0, -3.5, 15, 4.6);
      g.add(bag.build(mats));
      const f = new T.Mesh(new T.PlaneGeometry(2.6, 1.7).translate(1.3, 0, 0), flagMat.clone());
      f.material.onBeforeCompile = () => {};
      f.position.set(0, 18.2, 0);
      const pole = new T.Mesh(cyl(0.07, 0.09, 3.4, 6), mats.wood);
      pole.position.set(0, 16, 0);
      g.add(f, pole);
      h = 17;
      g.userData.banner = f;
    } else if (b.type === "quartel") {
      g.add(barracks(b));
      h = 12;
    } else if (b.type === "estabulo") {
      const s = fit(models.estabulo);
      g.add(lodOf(models.estabulo, s));
      h = models.estabulo.size.y * s;
    } else if (b.type === "ferreiro") {
      const s = fit(models.oficina);
      g.add(lodOf(models.oficina, s));
      h = models.oficina.size.y * s;
    } else {
      const m = b.id % 2 ? models.casa_torre : models.casa_menor,
        s = fit(m, 0.8);
      g.add(lodOf(m, s));
      h = m.size.y * s;
    }
    g.traverse((o) => {
      if (o.isMesh) o.receiveShadow = true;
    });
    g.userData.cityH = h;
    return g;
  }
  // Monta todos agora (antes da névoa) e só posiciona quando o jogo pede.
  for (const b of w.sites) if (b.team === empire) sites.set(b.id, siteGroup(b));
  const hidden = new T.Group();
  hidden.visible = false;
  for (const g of sites.values()) hidden.add(g);
  scene.add(hidden);

  // Estandartes e mastros.
  root.add(poles.build(mats, false));
  const flagMesh = new T.InstancedMesh(new T.PlaneGeometry(2.6, 1.7, 8, 1).translate(1.3, 0, 0), flagMat, flags.length);
  flags.forEach((m, i) => flagMesh.setMatrixAt(i, m));
  flagMesh.castShadow = true;
  root.add(flagMesh);

  // ── Catapultas aliadas e pedradas ──────────────────────────────────────────
  const makeCatapult = catapultFactory(tex);
  const engines = new Map();
  const stoneMat = new T.MeshStandardMaterial({ map: tex.stone, color: 0xa69e90, roughness: 0.95 });
  const shotGeo = new T.IcosahedronGeometry(0.45, 1);
  const shots = [];
  for (let i = 0; i < 6; i++) {
    const m = new T.Mesh(shotGeo, stoneMat);
    m.visible = false;
    m.castShadow = true;
    root.add(m);
    shots.push(m);
  }
  const dust = new T.Mesh(
    new T.SphereGeometry(1, 12, 8),
    new T.MeshBasicMaterial({ color: 0xbfae94, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  const dusts = [0, 1, 2].map(() => {
    const d = dust.clone();
    d.material = dust.material.clone();
    d.visible = false;
    root.add(d);
    return d;
  });

  // ── Por quadro ─────────────────────────────────────────────────────────────
  function site(b) {
    const g = sites.get(b.id);
    if (!g) return null;
    g.removeFromParent();
    return g;
  }
  const look = v3(),
    focus = v3();
  function update(s, dt, camera, visible) {
    const t = s.time;
    wave.value = t;
    // Ponto do chão que a câmera olha (o centro da tela).
    camera.getWorldDirection(look);
    const ground = w.h(camera.position.x, camera.position.z);
    const k = look.y < -0.05 ? (camera.position.y - ground) / -look.y : 60;
    focus.set(camera.position.x + look.x * k, 0, camera.position.z + look.z * k);
    for (const c of crowds) c.update(focus);
    // fumaça
    for (let i = 0; i < chimneys.length; i++) {
      const c = chimneys[i];
      for (let k = 0; k < PER; k++) {
        const a = (t * 0.16 + k / PER + i * 0.37) % 1,
          j = (i * PER + k) * 3;
        smokePos[j] = c.x + a * 4.5 + Math.sin(a * 6 + i) * 0.5;
        smokePos[j + 1] = c.y + a * 9;
        smokePos[j + 2] = c.z + a * 2;
      }
    }
    smokeGeo.attributes.position.needsUpdate = true;
    // portões: grade sobe nas saídas da legião
    const war = s.war;
    for (const b of s.sites) {
      if (b.team !== empire) continue;
      const g = sites.get(b.id);
      const p = g?.userData.portcullis;
      if (p) {
        const open = war?.sortie && war.sortie.gate === b.portao && t - war.sortie.at < 7.5 ? 1 : 0;
        p.userData.o = (p.userData.o || 0) + (open - (p.userData.o || 0)) * Math.min(1, dt * 1.6);
        p.position.y = 0.2 + p.userData.o * 6.2;
        p.visible = b.hp > 0;
      }
      if (g?.userData.banner) g.userData.banner.rotation.y = Math.sin(t * 1.3 + b.id) * 0.25;
    }
    // catapultas
    const seen = new Set();
    for (const c of war?.engines || []) {
      seen.add(c.id);
      let e = engines.get(c.id);
      if (!e) {
        e = makeCatapult(c.team);
        e.root.scale.setScalar(1.35);
        root.add(e.root);
        engines.set(c.id, e);
      }
      const dead = c.hp <= 0;
      e.root.visible = visible(c);
      const y = w.h(c.x, c.z);
      if (e.last) e.wheel = (e.wheel || 0) + Math.hypot(c.x - e.last.x, c.z - e.last.z) / 0.6;
      e.last = { x: c.x, z: c.z };
      e.root.position.set(c.x, y + (dead ? -0.4 : 0), c.z);
      e.root.rotation.set(dead ? 0.25 : 0, c.angle + Math.PI, dead ? 0.35 : 0);
      const shot = (war.shots || []).filter((p) => p.engine === c.id).pop();
      const since = shot ? t - shot.at : 99;
      e.pose(dead ? 0 : since < 0.5 ? 1 - since / 0.5 : Math.min(1, (since - 0.5) / 4), e.wheel || 0);
    }
    for (const [id, e] of engines)
      if (!seen.has(id)) {
        root.remove(e.root);
        engines.delete(id);
      }
    // pedradas em arco e poeira no impacto
    let n = 0,
      dn = 0;
    for (const p of war?.shots || []) {
      const a = (t - p.at) / 1.6;
      if (a >= 0 && a < 1 && n < shots.length) {
        const m = shots[n++],
          x = p.from.x + (p.to.x - p.from.x) * a,
          z = p.from.z + (p.to.z - p.from.z) * a,
          base = w.h(p.from.x, p.from.z) * (1 - a) + (w.h(p.to.x, p.to.z) + (p.low ? 0 : 6)) * a;
        m.position.set(x, base + 3 + Math.sin(a * Math.PI) * 22, z);
        m.rotation.x += dt * 6;
        m.visible = visible(p.to) || visible(p.from);
      } else if (a >= 1 && a < 2 && dn < dusts.length) {
        const d = dusts[dn++],
          k = a - 1;
        d.position.set(p.to.x, w.h(p.to.x, p.to.z) + (p.low ? 0.5 : 6), p.to.z);
        d.scale.setScalar(2 + k * 7);
        d.material.opacity = 0.55 * (1 - k);
        d.visible = visible(p.to);
      }
    }
    for (let i = n; i < shots.length; i++) shots[i].visible = false;
    for (let i = dn; i < dusts.length; i++) dusts[i].visible = false;
  }
  return { site, update, root, empire };
}
