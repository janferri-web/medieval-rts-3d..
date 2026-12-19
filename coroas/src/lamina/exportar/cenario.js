// Exportador do cenário da jornada (A Floresta dos Antigos) para o jogo em Godot (lamina-godot/).
//
// Monta a região exatamente como o jogo no navegador (criarFloresta + criarCena, qualidade alta) e,
// a partir desse estado vivo, exporta:
//  - a região que a simulação vê DEPOIS de o kit instalar os colisores das construções
//    (regiao.json, altura.f32, bloqueio.u8, agua.f32), com as superfícies do kit serializadas;
//  - cenario.json: peças (GLB), colocações únicas (construções, água) e instâncias (vegetação),
//    lidas das próprias InstancedMesh da cena (posição já com o "sink", giro, escala e tons);
//  - ambiente.json: sol, céu, neblina, vento, água, LOD e distâncias de corte;
//  - GLB de cada peça (GLTFExporter binário), com materiais "assados" (saturação/brilho do kit);
//  - mapas do terreno (pesos por metro, ruídos, controle e cor do Terrain3D) com a MESMA conta do
//    shader do terreno em cena.js;
//  - capturas de tela de pontos de referência (para comparar com o Godot).
// Quem dirige: lamina-godot/tools/exportar-cenario.cjs (Playwright). Os arquivos saem por
// window.__salvar(caminho, base64, pedaço) — o Node grava e pós-processa (texturas externas, PNG).
// Formatos: lamina-godot/docs/FORMATO-DADOS.md; shaders: lamina-godot/docs/SHADERS-WEB.md.
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { criarFloresta, TRILHAS, ESCADARIA, CONSTRUCOES, RIO, ITENS, ENCONTROS, SANTUARIOS, INICIO } from "../jornada/regioes/floresta.js";
import { criarCena } from "../jornada/cena.js";
import { serializarRegiao } from "../jornada/exportar.js";
import { maisProximo } from "../jornada/terreno.js";
import { createFlora, floraTriangles, FLORA_KINDS, WIND } from "../jornada/kit/vegetacao.js";
import { WATER_STYLE } from "../jornada/kit/agua.js";

const info = document.querySelector("#info");
const log = (...a) => {
  console.log("[exportar]", ...a);
  info.textContent = a.join(" ");
};
const r3 = (v) => Math.round(v * 1000) / 1000;
const r4 = (v) => Math.round(v * 10000) / 10000;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hex = (c) => "#" + c.getHexString(); // cor sRGB (como no código: 0xRRGGBB)
const lin = (c) => [r4(c.r), r4(c.g), r4(c.b)]; // valores lineares (espaço de trabalho do three)

// ------------------------------------------------------------------------------- envio
function b64(u8) {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}
async function salvar(caminho, dados) {
  let u8;
  if (typeof dados === "string") u8 = new TextEncoder().encode(dados);
  else if (dados instanceof ArrayBuffer) u8 = new Uint8Array(dados);
  else u8 = new Uint8Array(dados.buffer, dados.byteOffset, dados.byteLength);
  if (!window.__salvar) throw new Error("sem window.__salvar (rode pelo exportar-cenario.cjs)");
  const CH = 16 << 20; // pedaços (o canal do Playwright não gosta de strings enormes)
  for (let i = 0, k = 0; i < u8.length || k === 0; i += CH, k++) await window.__salvar(caminho, b64(u8.subarray(i, i + CH)), k);
}
const salvarJSON = (caminho, o) => salvar(caminho, JSON.stringify(o));

// ------------------------------------------------------------------------------- cena
const canvas = document.querySelector("#scene");
const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(55, 16 / 9, 0.1, 600);

/** espera as texturas carregadas por arquivo (o kit usa TextureLoader.load assíncrono) */
async function esperarTexturas(root) {
  const pend = () => {
    let n = 0;
    root.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms)
        for (const k of ["map", "normalMap", "emissiveMap", "roughnessMap", "alphaMap"]) {
          const im = m[k]?.image;
          if (!im) continue;
          if (im instanceof HTMLImageElement && !(im.complete && im.naturalWidth)) n++;
          else if (im instanceof HTMLCanvasElement && im.width <= 4) n++;
        }
    });
    return n;
  };
  for (let i = 0; i < 600; i++) {
    if (!pend()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("texturas não carregaram");
}

// ------------------------------------------------------------------------------- materiais
const TEX_CAP_KIT = 512; // texturas do kit de arquitetura (celular)
const materiais = {}; // nome do material exportado → { map, normal, emissao, extras } (nomes das texturas)
const brutas = new Map(); // nome da textura → { w, h, data } (RGBA sem pré-multiplicar, p/ DataTexture)
const _mcache = new Map();
const _rcache = new Map();
const nomeTex = new Map(); // textura original → nome

function imagemCanvas(img, cap) {
  const w0 = img.width, h0 = img.height;
  const k = Math.min(1, cap / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (img.data) {
    // DataTexture: copia as linhas como estão (flipY = false no three)
    const t = document.createElement("canvas");
    t.width = w0;
    t.height = h0;
    const id = new ImageData(new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, w0 * h0 * 4), w0, h0);
    t.getContext("2d").putImageData(id, 0, 0);
    ctx.drawImage(t, 0, 0, w, h);
  } else ctx.drawImage(img, 0, 0, w, h);
  return c;
}
const s2l = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const l2s = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const LUT = new Float32Array(256).map((_, i) => s2l(i / 255));

/**
 * "Assa" cor × textura e a dessaturação do kit (std({ sat, bright }) em arquitetura.js):
 * diffuse = desat(cor × textura, sat) em linear, antes da cor por vértice. O resultado vai para a
 * textura (e a cor do material fica branca).
 */
function assar(tex, color, sat, cap, nome) {
  const c = imagemCanvas(tex.image, cap);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const id = ctx.getImageData(0, 0, c.width, c.height);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = LUT[d[i]] * color.r, g = LUT[d[i + 1]] * color.g, b = LUT[d[i + 2]] * color.b;
    if (sat !== 1) {
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      r = l + (r - l) * sat;
      g = l + (g - l) * sat;
      b = l + (b - l) * sat;
    }
    d[i] = Math.round(l2s(Math.min(1, Math.max(0, r))) * 255);
    d[i + 1] = Math.round(l2s(Math.min(1, Math.max(0, g))) * 255);
    d[i + 2] = Math.round(l2s(Math.min(1, Math.max(0, b))) * 255);
  }
  ctx.putImageData(id, 0, 0);
  const t = new T.CanvasTexture(c);
  t.flipY = tex.flipY;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.name = nome;
  return t;
}
function nomear(t, nome) {
  if (!t) return null;
  if (!nomeTex.has(t)) {
    nomeTex.set(t, nome);
    t.name = nome;
    if (t.image?.data) brutas.set(nome, { w: t.image.width, h: t.image.height, data: t.image.data });
  }
  return nomeTex.get(t);
}
/** redução (para o celular) de uma textura não assada; devolve a original se já couber */
function reduzida(t, cap, nome) {
  if (!t?.image || t.image.data || Math.max(t.image.width, t.image.height) <= cap) return t;
  const key = t.uuid + ":" + cap;
  if (_rcache.has(key)) return _rcache.get(key);
  const n = new T.CanvasTexture(imagemCanvas(t.image, cap));
  n.flipY = t.flipY;
  n.wrapS = t.wrapS;
  n.wrapT = t.wrapT;
  n.colorSpace = t.colorSpace;
  _rcache.set(key, n);
  nomear(n, nome);
  return n;
}

/** material do kit/vegetação → material simples exportável (sem onBeforeCompile) */
// materiais DoubleSide no kit cuja geometria é sempre fechada (caixas): exportados com um lado só.
// No Compatibility do Godot o shoji dupla-face atravessava a sombra do beiral (fica aceso por dentro).
const SO_FRENTE = new Set(["shoji"]);
function matExport(m, prefixo) {
  const key = m.uuid + prefixo;
  if (_mcache.has(key)) return _mcache.get(key);
  let base = (m.name || "").replace(/^kit:/, "").replace(/[^A-Za-z0-9_]/g, "_");
  if (!base) {
    // materiais compartilhados da vegetação não têm nome: procura na biblioteca
    base = "mat" + _mcache.size;
  }
  const nome = `${prefixo}_${base}`;
  let out;
  const reg = {};
  const extras = { origem: m.name || base };
  if (m.isMeshBasicMaterial) {
    // efeitos do kit (fogo, fumaça, halo): sem luz; a mistura aditiva não existe no glTF → extras
    out = new T.MeshBasicMaterial({ name: nome, map: m.map, color: m.color, transparent: true, opacity: m.opacity, side: m.side, vertexColors: m.vertexColors, depthWrite: false });
    extras.mistura = m.blending === T.AdditiveBlending ? "aditiva" : "normal";
    if (m.map) reg.map = nomear(m.map, `${nome}_cor`);
  } else {
    let sat = 1;
    const ck = m.customProgramCacheKey?.();
    if (typeof ck === "string" && ck.startsWith("kitsat")) sat = parseFloat(ck.slice(6));
    let map = m.map, color = m.color.clone();
    const cap = prefixo === "kit" ? TEX_CAP_KIT : 2048;
    if (map && (sat !== 1 || Math.abs(color.r - 1) + Math.abs(color.g - 1) + Math.abs(color.b - 1) > 1e-4)) {
      map = assar(map, color, sat, cap, `${nome}_cor`);
      color = new T.Color(1, 1, 1);
      extras.assado = { sat, cor_lin: lin(m.color) };
      reg.map = map.name;
    } else if (map) {
      map = reduzida(map, cap, `${nome}_cor`);
      reg.map = nomear(map, `${nome}_cor`);
    }
    const nm = m.normalMap ? reduzida(m.normalMap, cap, `${nome}_normal`) : null;
    const em = m.emissiveMap ? reduzida(m.emissiveMap, cap, `${nome}_emissao`) : null;
    if (nm) reg.normal = nomear(nm, `${nome}_normal`);
    if (em) reg.emissao = nomear(em, `${nome}_emissao`);
    out = new T.MeshStandardMaterial({
      name: nome, map, color, roughness: m.roughness, metalness: m.metalness,
      normalMap: nm, normalScale: m.normalScale?.clone(),
      emissive: m.emissive?.clone(), emissiveIntensity: m.emissiveIntensity, emissiveMap: em,
      vertexColors: true, side: SO_FRENTE.has(base) ? T.FrontSide : m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest,
    });
    if (m.userData?.veg) extras.veg = JSON.parse(JSON.stringify(m.userData.veg, (k, v) => (k === "map" ? undefined : v?.isTexture ? undefined : v)));
    if (SO_FRENTE.has(base) && m.side === T.DoubleSide) extras.ladoNoNavegador = "duplo (geometria fechada: exportado com um lado)";
    if (m.polygonOffset) extras.polygonOffset = [m.polygonOffsetFactor, m.polygonOffsetUnits];
  }
  out.userData = extras;
  materiais[nome] = { ...reg, extras };
  _mcache.set(key, out);
  return out;
}

// ------------------------------------------------------------------------------- geometria
const ATTR_KIT = ["position", "normal", "uv", "color"];
/** cópia com só os atributos pedidos (cria os que faltam: uv 0, cor 1); `aWind` → uv1 */
function geoLimpa(g, extra = []) {
  const n = g.attributes.position.count;
  const out = new T.BufferGeometry();
  for (const k of [...ATTR_KIT, ...extra]) {
    let a = g.attributes[k];
    if (k === "uv1" && !a && g.attributes.aWind) a = g.attributes.aWind;
    if (!a) {
      if (k === "normal") continue;
      const size = k === "color" ? 3 : 2;
      a = new T.BufferAttribute(new Float32Array(n * size).fill(k === "color" ? 1 : 0), size);
    }
    out.setAttribute(k, a.clone());
  }
  out.setIndex(g.index ? g.index.clone() : [...Array(n).keys()]);
  if (!g.attributes.normal) out.computeVertexNormals();
  return out;
}

/**
 * Funde as malhas estáticas (lista de { mesh, matrix, mat? }) numa só malha com um grupo por
 * material (→ um mesh glTF com uma primitiva por material: uma draw call por material, um nó só).
 */
function fundir(itens, prefixo, extra = []) {
  const porMat = new Map();
  for (const { mesh, matrix } of itens) {
    const g = geoLimpa(mesh.geometry, extra);
    g.applyMatrix4(matrix);
    // matriz com determinante negativo inverteria as faces
    if (matrix.determinant() < 0) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    }
    const em = matExport(mesh.material, prefixo);
    if (!porMat.has(em)) porMat.set(em, []);
    porMat.get(em).push(g);
  }
  const mats = [...porMat.keys()];
  const geos = mats.map((m) => (porMat.get(m).length === 1 ? porMat.get(m)[0] : mergeGeometries(porMat.get(m), false)));
  if (geos.some((g) => !g)) throw new Error("falha ao fundir geometrias");
  const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, true);
  geo.computeBoundingSphere();
  return new T.Mesh(geo, mats.length === 1 ? mats[0] : mats);
}

const exporter = new GLTFExporter();
const glb = (obj) => exporter.parseAsync(obj, { binary: true, onlyVisible: false });

// ------------------------------------------------------------------------------- região
/** superfícies do kit (closures) → pisos retangulares + grade amostrada (ver FORMATO-DADOS.md) */
function superficiesKit(obj, base, rot, cx, cz) {
  const u = obj.userData;
  const co = Math.cos(rot), si = Math.sin(rot);
  const mundo = (lx, lz) => [cx + lx * co + lz * si, cz - lx * si + lz * co];
  const out = [];
  for (const f of u.floors ?? []) {
    const [x, z] = mundo(f.x, f.z);
    const R = Math.hypot(f.w, f.d) / 2 + 1;
    out.push({ tipo: "piso", x: r4(x), z: r4(z), w: f.w, d: f.d, rot: r4((f.rot || 0) + rot), h: r4(base + f.h), arco: 0, eixo: "z", caixa: [r3(x - R), r3(z - R), r3(x + R), r3(z + R)] });
  }
  const soPisos = (lx, lz) => {
    let best = null;
    for (const f of u.floors ?? []) {
      const c = Math.cos(f.rot || 0), s = Math.sin(f.rot || 0);
      const dx = lx - f.x, dz = lz - f.z;
      const a = dx * c - dz * s, b = dx * s + dz * c;
      if (Math.abs(a) <= f.w / 2 && Math.abs(b) <= f.d / 2 && (best == null || f.h > best)) best = f.h;
    }
    return best;
  };
  // caixa local da peça (as malhas filhas estão em coordenadas locais)
  const box = new T.Box3();
  for (const ch of obj.children)
    if (ch.geometry) {
      ch.geometry.computeBoundingBox();
      box.union(ch.geometry.boundingBox.clone().applyMatrix4(ch.matrix));
    }
  const CELL = 0.1;
  const i0 = Math.floor(box.min.x / CELL) - 2, i1 = Math.ceil(box.max.x / CELL) + 2;
  const j0 = Math.floor(box.min.z / CELL) - 2, j1 = Math.ceil(box.max.z / CELL) + 2;
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  const vals = new Map();
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const lx = (i + 0.5) * CELL, lz = (j + 0.5) * CELL;
      const h = u.heightAt(lx, lz);
      if (h == null) continue;
      const p = soPisos(lx, lz);
      if (p != null && h <= p + 1e-5) continue;
      vals.set(`${i},${j}`, h);
      a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, j); b1 = Math.max(b1, j);
    }
  if (vals.size) {
    const nx = a1 - a0 + 1, nz = b1 - b0 + 1;
    const h = new Array(nx * nz).fill(null);
    for (const [k, v] of vals) {
      const [i, j] = k.split(",").map(Number);
      h[(j - b0) * nx + (i - a0)] = r3(v);
    }
    const cs = [[a0, b0], [a1 + 1, b0], [a0, b1 + 1], [a1 + 1, b1 + 1]].map(([i, j]) => mundo(i * CELL, j * CELL));
    const xs = cs.map((c) => c[0]), zs = cs.map((c) => c[1]);
    out.push({ tipo: "grade", x: r4(cx), z: r4(cz), rot: r4(rot), y0: r4(base), lx0: r4(a0 * CELL), lz0: r4(b0 * CELL), cell: CELL, nx, nz, h, caixa: [r3(Math.min(...xs) - 0.5), r3(Math.min(...zs) - 0.5), r3(Math.max(...xs) + 0.5), r3(Math.max(...zs) + 0.5)] });
  }
  return out;
}
/** altura de uma superfície serializada (mesmas regras que o Godot deve usar) */
function alturaSup(s, px, pz) {
  const c = Math.cos(s.rot ?? 0), sn = Math.sin(s.rot ?? 0);
  const dx = px - s.x, dz = pz - s.z;
  const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
  if (s.tipo === "piso") {
    if (Math.abs(lx) > s.w / 2 || Math.abs(lz) > s.d / 2) return null;
    return s.h;
  }
  const i = Math.floor((lx - s.lx0) / s.cell), j = Math.floor((lz - s.lz0) / s.cell);
  if (i < 0 || j < 0 || i >= s.nx || j >= s.nz) return null;
  const v = s.h[j * s.nx + i];
  return v == null ? null : s.y0 + v;
}

/** alcançável a partir do início andando pelas células livres (0) da grade de bloqueio */
function alcance(G, T_) {
  const { B, bx, bz, cell } = G;
  const seen = new Uint8Array(bx * bz);
  const i0 = Math.floor((INICIO.x - T_.x0) / cell), j0 = Math.floor((INICIO.z - T_.z0) / cell);
  const q = [j0 * bx + i0];
  seen[q[0]] = 1;
  while (q.length) {
    const k = q.pop();
    const i = k % bx, j = (k / bx) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= bx || b >= bz) continue;
      const kk = b * bx + a;
      if (seen[kk] || B[kk] !== 0) continue;
      seen[kk] = 1;
      q.push(kk);
    }
  }
  return (x, z) => {
    for (let dj = -3; dj <= 3; dj++)
      for (let di = -3; di <= 3; di++) {
        const a = Math.floor((x - T_.x0) / cell) + di, b = Math.floor((z - T_.z0) / cell) + dj;
        if (a >= 0 && b >= 0 && a < bx && b < bz && seen[b * bx + a]) return true;
      }
    return false;
  };
}

async function exportarRegiao(R, objs) {
  const T_ = R.terreno;
  // superfícies: as do kit são closures → converte, na ordem em que cena.js as registrou
  const kitSup = T_.superficies.filter((s) => !s.tipo);
  const comPiso = objs.filter((o) => o.obj && o.obj.userData.heightAt && o.c.tipo !== "stoneStairs" && o.c.tipo !== "archedBridge");
  if (kitSup.length !== comPiso.length) throw new Error(`superfícies do kit: ${kitSup.length} na sim × ${comPiso.length} peças`);
  const conv = new Map();
  comPiso.forEach((o, i) => conv.set(kitSup[i], superficiesKit(o.obj, o.obj.position.y, o.obj.rotation.y, o.obj.position.x, o.obj.position.z)));
  // conferência: as superfícies convertidas dão a mesma altura que as closures (amostras aleatórias)
  let maxErr = 0, nAm = 0, nDif = 0;
  for (const [s, lst] of conv) {
    const [xa, za, xb, zb] = s.caixa;
    for (let k = 0; k < 2000; k++) {
      const x = xa + Math.random() * (xb - xa), z = za + Math.random() * (zb - za);
      const a = s.alturaEm(x, z);
      let b = null;
      for (const q of lst) {
        const h = alturaSup(q, x, z);
        if (h != null && (b == null || h > b)) b = h;
      }
      if ((a == null) !== (b == null)) { nDif++; continue; }
      if (a != null) {
        const e = Math.abs(a - b);
        if (e > 0.02) nDif++;
        maxErr = Math.max(maxErr, e);
        nAm++;
      }
    }
  }
  // bloqueio: o navegador NÃO recalcula depois do kit; recalculamos com os pisos do kit e
  // conferimos que tudo continua alcançável (relatório em exportacao.json)
  const G = T_.bloqueioGrade;
  const B0 = G.B.slice();
  const alc0 = alcance(G, T_);
  T_.calcularBloqueio();
  const alc1 = alcance(G, T_);
  let dif = 0;
  for (let i = 0; i < B0.length; i++) if (B0[i] !== G.B[i]) dif++;
  const alvos = [...ITENS.map((i) => ["item:" + i.id, i.x, i.z]), ...ENCONTROS.map((e) => ["encontro:" + e.id, e.x, e.z]), ...SANTUARIOS.map((s) => ["santuario:" + s.id, s.x, s.z])];
  const perdidos = alvos.filter(([, x, z]) => alc0(x, z) && !alc1(x, z)).map((a) => a[0]);
  const ganhos = alvos.filter(([, x, z]) => !alc0(x, z) && alc1(x, z)).map((a) => a[0]);
  const inalc0 = alvos.filter(([, x, z]) => !alc0(x, z)).map((a) => a[0]);
  const usarNovo = perdidos.length === 0;
  if (!usarNovo) G.B.set(B0);
  const { json, altura, bloqueio } = serializarRegiao(R);
  const ser = [];
  T_.superficies.forEach((s, i) => (s.tipo ? ser.push(json.terreno.superficies[i]) : ser.push(...conv.get(s))));
  json.terreno.superficies = ser;
  json.terreno.agua = "agua.f32";
  json.terreno.bloqueioRecalculado = usarNovo;
  const agua = new Float32Array(T_.nx * T_.nz).fill(NaN);
  for (let j = 0; j < T_.nz; j++)
    for (let i = 0; i < T_.nx; i++) {
      const w = R.aguaEm(T_.x0 + i, T_.z0 + j);
      if (w) agua[j * T_.nx + i] = w.y;
    }
  await salvarJSON("data/floresta/regiao.json", json);
  await salvar("data/floresta/altura.f32", altura);
  await salvar("data/floresta/bloqueio.u8", bloqueio);
  await salvar("data/floresta/agua.f32", agua);
  if (usarNovo) await salvar("extra/bloqueio-navegador.u8", B0);
  return {
    superficies: { total: ser.length, kitClosures: kitSup.length, convertidas: [...conv.values()].reduce((a, l) => a + l.length, 0), grades: ser.filter((s) => s.tipo === "grade").length, erroMax: r4(maxErr), amostras: nAm, amostrasDiferentes: nDif },
    obstaculos: json.terreno.obstaculos.length, paredes: json.terreno.paredes.length,
    obstaculosKit: T_.obstaculos.filter((o) => o.kit).length, paredesKit: T_.paredes.filter((o) => o.kit).length,
    bloqueio: { recalculado: usarNovo, celulasDiferentes: dif, livres0: B0.filter((v) => v === 0).length, livres1: bloqueio.filter((v) => v === 0).length, perdidosSeRecalcular: perdidos, ganhosAoRecalcular: ganhos, inalcancaveisNoNavegador: inalc0 },
  };
}

// ------------------------------------------------------------------------------- construções
/** casa os filhos da cena (na ordem de criarConstrucoes) com CONSTRUCOES */
function listarConstrucoes(group) {
  const kids = group.children.filter((o) => o.userData.kit || (o.isMesh && o.geometry?.type === "BoxGeometry" && o.material?.color?.getHex() === 0x6f6d66));
  const objs = [];
  let k = 0;
  const conta = {};
  const nome = (c) => {
    if (c.id) return c.id;
    conta[c.tipo] = (conta[c.tipo] ?? 0) + 1;
    return `${c.tipo}_${String(conta[c.tipo]).padStart(2, "0")}`;
  };
  for (const c of CONSTRUCOES) {
    if (c.tipo === "palisadeRing") {
      const n = 28, segs = [];
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
        const gap = (g) => Math.abs(Math.atan2(Math.sin(am - g), Math.cos(am - g))) < 0.2;
        if (gap(c.portao) || gap(c.brecha)) continue;
        segs.push(kids[k++]);
      }
      if (segs.some((s) => s.userData.kit !== "palisade")) throw new Error("ordem: paliçada");
      const y = Math.min(...segs.map((s) => s.position.y));
      objs.push({ c, nome: nome(c), grupo: segs, ancora: [c.x, y, c.z] });
      continue;
    }
    const o = kids[k++];
    if (!o?.userData.kit) throw new Error("ordem: esperava peça do kit para " + c.tipo);
    objs.push({ c, nome: nome(c), obj: o });
  }
  // escadaria dos espíritos: lances + patamares numa peça só
  const resto = kids.slice(k);
  if (resto.length !== (ESCADARIA.length - 1) * 2 + 1) throw new Error("ordem: escadaria " + resto.length);
  const a = ESCADARIA[0];
  objs.push({ c: { tipo: "escadaria", id: "escadaria" }, nome: "escadaria", grupo: resto, ancora: [a.x, a.y, a.z] });
  return objs;
}

const noLocal = (o, inv) => new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
function descreverDyn(d) {
  let kit = null, mat = null;
  d.traverse((o) => {
    if (o.userData.kit && !kit) kit = o.userData.kit;
    if (o.isMesh && !mat) mat = o.material?.name;
  });
  if (kit === "bell") return "anim_sino";
  if (kit === "shumoku") return "anim_badalo";
  if (mat === "kit:fire") return "fx_fogo";
  if (mat === "kit:smokeAdd" || mat === "kit:smoke") return "fx_fumaca";
  if (mat === "kit:halo") return "fx_halo";
  if (mat === "kit:nobori") return "anim_estandarte";
  return "dyn_" + String(kit ?? mat ?? "obj").replace(/[^A-Za-z0-9_]/g, "_");
}

/**
 * Chamas (flameMesh do kit): cartões de 6 vértices sem índice, na ordem P0 P1 P2 P0 P2 P3 (P0/P1 na base).
 * O updater do navegador anima cada vértice em torno do pivô da fonte e com uma fase por cartão; o
 * glTF não guarda isso, então vai em atributos: uv1 = (px, pz) → UV2 no Godot; uv2 = (py, fase) e
 * uv3 = (0, 0) → CUSTOM0.xy. px/pz = meio da aresta de baixo do cartão (no kit é a fonte deslocada de
 * até 12% da largura nos cartões secundários), py = altura da base, fase = índice do cartão.
 * Exportado antes de qualquer update: as posições são as de repouso.
 */
function pivosChama(g) {
  const p = g.attributes.position.array, n = g.attributes.position.count;
  if (n % 6) return;
  // geoLimpa põe um índice identidade: só serve se a ordem dos vértices não mudou
  if (g.index && g.index.array.some((v, i) => v !== i)) return;
  const a = new Float32Array(n * 2), b = new Float32Array(n * 2), z = new Float32Array(n * 2);
  for (let c = 0; c < n / 6; c++) {
    const i0 = c * 18, i1 = i0 + 3;
    const px = (p[i0] + p[i1]) / 2, py = Math.min(p[i0 + 1], p[i1 + 1]), pz = (p[i0 + 2] + p[i1 + 2]) / 2;
    for (let v = c * 6; v < c * 6 + 6; v++) a.set([px, pz], v * 2), b.set([py, c], v * 2);
  }
  g.setAttribute("uv1", new T.BufferAttribute(a, 2));
  g.setAttribute("uv2", new T.BufferAttribute(b, 2));
  g.setAttribute("uv3", new T.BufferAttribute(z, 2));
}

async function exportarConstrucoes(objs, cen) {
  const unicas = [], pecas = {}, luzes = [], animadas = {};
  for (const o of objs) {
    const lista = o.grupo ?? [o.obj];
    const anc = o.ancora ? new T.Matrix4().makeTranslation(o.ancora[0], o.ancora[1], o.ancora[2]) : o.obj.matrixWorld.clone();
    const inv = anc.clone().invert();
    const estat = [], dyn = [];
    for (const it of lista) {
      if (it.isMesh) {
        estat.push({ mesh: it, matrix: noLocal(it, inv) });
        continue;
      }
      for (const ch of it.children) {
        if (ch.isMesh && ch.name.startsWith(it.userData.kit + ":")) estat.push({ mesh: ch, matrix: noLocal(ch, inv) });
        else dyn.push(ch);
      }
      for (const l of it.userData.lights ?? []) {
        const p = new T.Vector3(l.x, l.y, l.z).applyMatrix4(it.matrixWorld);
        luzes.push({ x: r3(p.x), y: r3(p.y), z: r3(p.z), cor: "#" + new T.Color(l.color ?? 0xffa860).getHexString(), intensidade: l.intensity ?? 3, tremula: !!l.flicker, dono: o.nome });
      }
    }
    const root = new T.Group();
    root.name = o.nome;
    const m = fundir(estat, "kit");
    m.name = "estatico";
    root.add(m);
    const usados = {};
    for (const d of dyn) {
      let nm = descreverDyn(d);
      usados[nm] = (usados[nm] ?? 0) + 1;
      if (usados[nm] > 1) nm += "_" + usados[nm];
      (animadas[o.nome] ??= []).push(nm);
      if (nm.startsWith("fx_fumaca")) continue; // partículas refeitas a cada quadro (ver SHADERS-WEB.md)
      // nó dinâmico com o pivô no lugar (as malhas dentro dele fundidas por material)
      const node = new T.Group();
      node.name = nm;
      noLocal(d, inv).decompose(node.position, node.quaternion, node.scale);
      const dinv = d.matrixWorld.clone().invert();
      const its = [];
      d.traverse((x) => x.isMesh && its.push({ mesh: x, matrix: noLocal(x, dinv) }));
      if (its.length) {
        const dm = fundir(its, "kit");
        dm.name = nm + "_malha";
        if (nm.startsWith("fx_fogo")) pivosChama(dm.geometry);
        node.add(dm);
      }
      root.add(node);
    }
    const buf = await glb(root);
    await salvar(`assets/cenario/construcoes/${o.nome}.glb`, buf);
    pecas[o.nome] = `res://assets/cenario/construcoes/${o.nome}.glb`;
    const p = new T.Vector3().setFromMatrixPosition(anc);
    const yaw = o.ancora ? 0 : o.obj.rotation.y;
    unicas.push({ peca: o.nome, x: r4(p.x), y: r4(p.y), z: r4(p.z), yaw: r4(yaw), escala: 1, tipo: o.c.tipo, ...(o.c.id ? { id: o.c.id } : {}) });
    cen.stats.push({ peca: o.nome, bytes: buf.byteLength, tris: (m.geometry.index.count / 3) | 0, superficies: Array.isArray(m.material) ? m.material.length : 1, dyn: root.children.length - 1 });
  }
  return { unicas, pecas, luzes, animadas };
}

// ------------------------------------------------------------------------------- vegetação
const LONGE = { cedar: 230, cedarYoung: 190, pine: 200, maple: 190, bamboo: 170, shrub: 90, mossRock: 105, log: 80, stump: 70, fern: 62, grassTall: 55, flowers: 48, reeds: 60 }; // cena.js
const LOD_DIST = { cedar: 55, cedarYoung: 40, maple: 50, pine: 60, bamboo: 30 }; // KINDS[k].lodDist (vegetacao.js)
const CELULA = (k) => (k === "cedar" || k === "cedarYoung" || k === "pine" ? 64 : 40); // cena.js criarVegetacao
const SUB_BOSQUE = ["fern", "grassTall", "flowers", "shrub", "reeds"]; // celular: só os de índice par
const MAT_VEG = ["foliage", "ground", "barkSugi", "barkPine", "barkMaple", "bamboo", "rock", "wood", "mossMound", "decal", "atlas"];

async function exportarVegetacao(R, group, cen, lib) {
  // nomes dos materiais compartilhados da vegetação (não têm .name no kit)
  for (const k of MAT_VEG) if (lib.M[k] && !lib.M[k].name) lib.M[k].name = k;
  const pecas = {}, instancias = {};
  const geoInfo = new Map(); // geometria → { kind, vi, k, lod }
  const partes = {};
  for (const kind of FLORA_KINDS) {
    const nVar = floraTriangles(kind).length;
    for (let vi = 0; vi < nVar; vi++) {
      const f = createFlora(kind, [{ x: 0, y: 0, z: 0, s: 1, r: 0, v: (vi + 0.5) / nVar }], { colliders: false });
      const near = [], far = [];
      for (const m of f.object.children) (m.name.endsWith(":lod") ? far : near).push(m);
      near.forEach((m, k) => geoInfo.set(m.geometry, { kind, vi, k, lod: false }));
      far.forEach((m, k) => geoInfo.set(m.geometry, { kind, vi, k, lod: true }));
      partes[kind] = near.map((m) => m.material.name);
      for (const [lst, suf] of [[near, ""], [far, "_lod"]]) {
        if (!lst.length) continue;
        const nome = `${kind}_${vi}${suf}`;
        const mesh = fundir(lst.map((m) => ({ mesh: m, matrix: new T.Matrix4() })), "veg", ["uv1"]);
        mesh.name = nome;
        const buf = await glb(mesh);
        await salvar(`assets/cenario/vegetacao/${nome}.glb`, buf);
        pecas[nome] = `res://assets/cenario/vegetacao/${nome}.glb`;
        cen.stats.push({ peca: nome, bytes: buf.byteLength, tris: (mesh.geometry.index.count / 3) | 0, partes: lst.map((m) => m.material.name) });
      }
      f.dispose();
    }
  }
  // leitura das instâncias vivas da cena (matriz com sink/escala e tons por parte)
  const V = R.vegetacao;
  for (const root of group.children.filter((o) => o.name?.startsWith("flora:"))) {
    const kind = root.name.slice(6);
    const porChave = new Map();
    for (const m of root.children) {
      if (!m.isInstancedMesh || m.name.endsWith(":lod")) continue;
      const gi = geoInfo.get(m.geometry);
      if (!gi) throw new Error("geometria desconhecida em " + m.name);
      const M = new T.Matrix4();
      for (let i = 0; i < m.count; i++) {
        M.fromArray(m.instanceMatrix.array, i * 16);
        const e = M.elements;
        const key = `${e[12].toFixed(3)},${e[14].toFixed(3)}`;
        let rec = porChave.get(key);
        if (!rec) porChave.set(key, (rec = { vi: gi.vi, M: M.clone(), cores: [] }));
        rec.cores[gi.k] = [m.instanceColor.array[i * 3], m.instanceColor.array[i * 3 + 1], m.instanceColor.array[i * 3 + 2]];
      }
    }
    const lst = V[kind];
    const nVar = floraTriangles(kind).length;
    const nPartes = partes[kind].length;
    const naoUniforme = kind === "mossRock";
    const campos = ["x", "y", "z", "yaw", ...(naoUniforme ? ["sx", "sy", "sz"] : ["s"])];
    for (let k = 0; k < nPartes; k++) campos.push(`r${k}`, `g${k}`, `b${k}`);
    const sub = SUB_BOSQUE.includes(kind);
    if (sub) campos.push("baixa");
    const grupos = {};
    const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    let perdidas = 0, tilt = 0;
    lst.forEach((inst, idx) => {
      const key = `${Math.fround(inst.x).toFixed(3)},${Math.fround(inst.z).toFixed(3)}`;
      const rec = porChave.get(key);
      if (!rec) { perdidas++; return; }
      rec.M.decompose(p, q, s);
      if (Math.abs(q.x) > 1e-5 || Math.abs(q.z) > 1e-5) tilt++;
      const yaw = 2 * Math.atan2(q.y, q.w);
      const row = [r3(p.x), r3(p.y), r3(p.z), r4(Math.atan2(Math.sin(yaw), Math.cos(yaw)))];
      if (naoUniforme) row.push(r3(s.x), r3(s.y), r3(s.z));
      else row.push(r3(s.x));
      for (let k = 0; k < nPartes; k++) row.push(...(rec.cores[k] ?? [1, 1, 1]).map(r3));
      if (sub) row.push(idx % 2 === 0 ? 1 : 0);
      (grupos[`${kind}_${rec.vi}`] ??= []).push(row);
    });
    if (perdidas) throw new Error(`${kind}: ${perdidas} instâncias sem par na cena`);
    if (tilt) throw new Error(`${kind}: ${tilt} instâncias inclinadas (o formato só tem yaw)`);
    for (let vi = 0; vi < nVar; vi++) {
      const pk = `${kind}_${vi}`;
      if (!grupos[pk]) continue;
      instancias[pk] = {
        especie: kind, variante: vi, partes: partes[kind].map((n) => `veg_${n}`), lod: pecas[`${pk}_lod`] ? `${pk}_lod` : null, lodDist: LOD_DIST[kind] ?? null,
        longe: LONGE[kind] ?? 120, celula: CELULA(kind),
        campos, n: grupos[pk].length, dados: grupos[pk],
      };
    }
  }
  return { pecas, instancias };
}

// ------------------------------------------------------------------------------- água
function geoAgua(src, tipo) {
  const g = new T.BufferGeometry();
  const A = src.attributes;
  const n = A.position.count;
  g.setAttribute("position", A.position.clone());
  if (A.normal) g.setAttribute("normal", A.normal.clone());
  if (tipo === "rio") {
    g.setAttribute("uv", A.aCoord.clone());
    g.setAttribute("uv1", A.aInfo2.clone());
    const i2 = new Float32Array(n * 2), i3 = new Float32Array(n * 2), tg = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      i2[i * 2] = A.aInfo.getX(i); i2[i * 2 + 1] = A.aInfo.getY(i);
      i3[i * 2] = A.aInfo.getZ(i); i3[i * 2 + 1] = A.aInfo.getW(i);
      tg.set([A.aTan.getX(i), A.aTan.getY(i), A.aTan.getZ(i), 1], i * 4);
    }
    g.setAttribute("uv2", new T.BufferAttribute(i2, 2));
    g.setAttribute("uv3", new T.BufferAttribute(i3, 2));
    g.setAttribute("tangent", new T.BufferAttribute(tg, 4));
  } else if (tipo === "cortina") {
    const a = new Float32Array(n * 2), b = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      a[i * 2] = A.aFall.getX(i); a[i * 2 + 1] = A.aFall.getY(i);
      b[i * 2] = A.aFall.getZ(i); b[i * 2 + 1] = A.aFall.getW(i);
    }
    g.setAttribute("uv", new T.BufferAttribute(a, 2));
    g.setAttribute("uv1", new T.BufferAttribute(b, 2));
  } else g.setAttribute("uv", A.uv.clone());
  g.setIndex(src.index.clone());
  if (!A.normal) g.computeVertexNormals();
  return g;
}
const vec = (v) => (v?.isVector2 || v?.isVector3 || v?.isVector4 ? v.toArray().map(r4) : v?.isColor ? lin(v) : typeof v === "number" ? r4(v) : Array.isArray(v) ? v.map(vec) : v);

async function exportarAgua(group, cen) {
  const rios = group.children.filter((o) => o.name === "rio");
  const queda = group.children.find((o) => o.name === "cachoeira");
  const root = new T.Group();
  root.name = "agua";
  const mk = (name, color, opacity, rough) => {
    const m = new T.MeshStandardMaterial({ name, color, transparent: true, opacity, roughness: rough, side: T.DoubleSide, depthWrite: false });
    m.userData = { shader: name };
    materiais[name] = { extras: m.userData };
    return m;
  };
  const mats = { agua: mk("agua_rio", 0x1d4f4a, 0.9, 0.12), cortina: mk("agua_cachoeira", 0xeef4f3, 0.8, 0.3), espuma: mk("agua_espuma", 0xf4f8f6, 0.8, 1) };
  const pedacos = [];
  rios.forEach((rg, ri) => {
    const pref = ri === 0 ? "rio" : "riacho";
    rg.children.forEach((m, k) => {
      const mesh = new T.Mesh(geoAgua(m.geometry, "rio"), mats.agua);
      mesh.name = `${pref}_${k}`;
      root.add(mesh);
      const U = m.material.uniforms;
      pedacos.push({ malha: mesh.name, pedras: (U.uRocks?.value ?? []).map((v) => v.toArray().map(r4)), shoreFoam: r4(U.uShoreFoam.value), rapidsFoam: r4(U.uRapidsFoam.value), wake: !!m.material.defines.WAKE });
    });
  });
  const cach = {};
  const PULAR = ["uNoise", "uNormal", "fogColor", "fogNear", "fogFar", "fogDensity", "uTimeV", "uT4", "uSunDir", "uSunColor", "uAmbient", "uFoamColor", "uFallColor", "uFallTint"];
  for (const m of queda.children) {
    const un = {};
    for (const [k, v] of Object.entries(m.material.uniforms)) if (!PULAR.includes(k)) un[k] = vec(v.value);
    cach[m.name] = { uniforms: un, defines: { ...m.material.defines }, instancias: m.geometry.instanceCount ?? null, renderOrder: m.renderOrder };
    if (m.name === "cachoeira-cortina" || m.name === "cachoeira-espuma") {
      const cort = m.name === "cachoeira-cortina";
      const mesh = new T.Mesh(geoAgua(m.geometry, cort ? "cortina" : "espuma"), cort ? mats.cortina : mats.espuma);
      mesh.name = m.name.replace("-", "_");
      root.add(mesh);
    }
  }
  // ruído procedural partilhado (makeNoise de agua.js): o instalador grava assets/cenario/agua/ruido.png
  const ruido = rios[0].children[0].material.uniforms.uNoise.value.image;
  await salvar(`agua/ruido.${ruido.width}x${ruido.height}.rgba`, new Uint8Array(ruido.data));
  const buf = await glb(root);
  await salvar("assets/cenario/agua/agua.glb", buf);
  cen.stats.push({ peca: "agua", bytes: buf.byteLength, malhas: root.children.length });
  return { pedacos, cachoeira: cach };
}

// ------------------------------------------------------------------------------- terreno
// mesma conta de cena.js (pesos por vértice) e do shader (ruídos), por metro
function pesos(R, x, z, ny) {
  const T_ = R.terreno;
  let trilha = 0;
  for (const nos of Object.values(TRILHAS)) {
    const h = maisProximo(nos, x, z, 6);
    if (h) trilha = Math.max(trilha, 1 - smooth(1.1, 2.9, h.d));
  }
  const he = maisProximo(ESCADARIA, x, z, 5);
  if (he) trilha = Math.max(trilha, 0.8 * (1 - smooth(2, 3.6, he.d)));
  const y = T_.chao(x, z);
  const b = R.bioma(x, z, y);
  const clareira = 1 - smooth(22, 40, Math.hypot(x - 2, z - 4));
  const aldeia = 1 - smooth(18, 30, Math.hypot(x - 102, z - 32));
  const acamp = 1 - smooth(16, 26, Math.hypot(x - 98, z - 100));
  let floresta = Math.max(b.bam, z < -95 ? 0.85 : 0.55) * (1 - Math.max(clareira, aldeia * 0.8, b.alt * 0.5));
  floresta = Math.max(0, Math.min(1, floresta + Math.sin(x * 0.07) * Math.cos(z * 0.06) * 0.25));
  const rocha = smooth(0.82, 0.62, ny);
  const w = R.aguaEm(x, z);
  let margem = 0;
  if (w) margem = 1;
  else {
    const hr = maisProximo(RIO, x, z, 14);
    if (hr) {
      const half = (hr.a.w + (hr.b.w - hr.a.w) * hr.t) / 2;
      margem = 1 - smooth(half, half + 3.5, hr.d);
    }
  }
  trilha = Math.max(trilha, acamp * 0.55, aldeia * 0.3);
  return [floresta, trilha, rocha, margem];
}
// ruído de valor do shader do terreno (hsh / vn), em precisão dupla
const fract = (v) => v - Math.floor(v);
const hsh = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
function vn(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hsh(ix, iy), b = hsh(ix + 1, iy), c = hsh(ix, iy + 1), d = hsh(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

async function exportarTerreno(R) {
  const T_ = R.terreno;
  const { nx, nz, x0, z0 } = T_;
  const H = (i, j) => T_.H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  const P = new Uint8Array(nx * nz * 4); // pesos crus (entrada do shader do navegador)
  const W = new Float32Array(nx * nz * 5); // pesos efetivos das 5 camadas
  const C = new Float32Array(nx * nz * 3); // multiplicador de cor (linear)
  const Rg = new Float32Array(nx * nz); // rugosidade
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i, z = z0 + j;
      const gx = (H(i + 1, j) - H(i - 1, j)) / 2, gz = (H(i, j + 1) - H(i, j - 1)) / 2;
      const ny = 1 / Math.hypot(gx, 1, gz);
      const p = pesos(R, x, z, ny);
      const k = j * nx + i;
      for (let c = 0; c < 4; c++) P[k * 4 + c] = Math.round(Math.max(0, Math.min(1, p[c])) * 255);
      const n = vn(x * 0.08, z * 0.08), n2 = vn(x * 0.55, z * 0.55), nl = vn(x * 0.021, z * 0.021);
      const wf = smooth(0.2, 0.8, p[0] + (n2 - 0.5) * 0.5);
      const wp = smooth(0.25, 0.75, p[1] + (n2 - 0.5) * 0.35);
      const wr = smooth(0.3, 0.7, p[2] + (n - 0.5) * 0.3);
      const m = p[3] * 0.75;
      const wG = (1 - wf) * (1 - wp) * (1 - wr) * (1 - m), wF = wf * (1 - wp) * (1 - wr) * (1 - m), wP = wp * (1 - wr) * (1 - m), wR = wr * (1 - m), wM = m;
      W.set([wG, wF, wP, wR, wM], k * 5);
      // cor: capim tingido pelo ruído n; as outras tintas são constantes por camada (albedo_color)
      const tg = [0.82 + (1.05 - 0.82) * n, 0.92 + (1.0 - 0.92) * n, 0.72 + (0.86 - 0.72) * n];
      const larga = 0.86 + 0.28 * nl;
      for (let c = 0; c < 3; c++) C[k * 3 + c] = (wG * tg[c] + (1 - wG)) * larga;
      Rg[k] = 0.95 + (0.55 - 0.95) * p[3] * 0.8;
    }
  await salvar("terreno/pesos.rgba", P);
  // ruídos do shader numa grade de 0,5 m (n, n2, n larga)
  const rx = (nx - 1) * 2 + 1, rz = (nz - 1) * 2 + 1;
  const N = new Uint8Array(rx * rz * 4);
  for (let j = 0; j < rz; j++)
    for (let i = 0; i < rx; i++) {
      const x = x0 + i * 0.5, z = z0 + j * 0.5, k = (j * rx + i) * 4;
      N[k] = Math.round(vn(x * 0.08, z * 0.08) * 255);
      N[k + 1] = Math.round(vn(x * 0.55, z * 0.55) * 255);
      N[k + 2] = Math.round(vn(x * 0.021, z * 0.021) * 255);
      N[k + 3] = 255;
    }
  await salvar("terreno/ruido.rgba", N);
  // Terrain3D: grade alinhada às regiões (256 m), bordas estendidas (como game/terreno.gd)
  const RS = 256;
  const ax = Math.floor(x0 / RS) * RS, az = Math.floor(z0 / RS) * RS;
  const bxx = Math.ceil((x0 + nx - 1) / RS) * RS, bzz = Math.ceil((z0 + nz - 1) / RS) * RS;
  const w = bxx - ax, h = bzz - az;
  const CTL = new Uint32Array(w * h), COR = new Uint8Array(w * h * 4);
  const ox = x0 - ax, oz = z0 - az;
  const hist = [0, 0, 0, 0, 0];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const ii = Math.min(nx - 1, Math.max(0, i - ox)), jj = Math.min(nz - 1, Math.max(0, j - oz));
      const k = jj * nx + ii;
      const ws = [...W.subarray(k * 5, k * 5 + 5)];
      const ord = [0, 1, 2, 3, 4].sort((a, b) => ws[b] - ws[a]);
      const base = ord[0], over = ord[1];
      const sum = ws[base] + ws[over];
      const blend = sum > 0 ? ws[over] / sum : 0;
      hist[base]++;
      CTL[j * w + i] = (((base & 0x1f) << 27) | ((over & 0x1f) << 22) | ((Math.round(blend * 255) & 0xff) << 14)) >>> 0;
      const o = (j * w + i) * 4;
      for (let c = 0; c < 3; c++) COR[o + c] = Math.round(Math.min(1, C[k * 3 + c] / 1.25) * 255);
      COR[o + 3] = Math.round(Math.max(0, Math.min(1, 0.5 + (Rg[k] - 0.95))) * 255);
    }
  await salvar("terreno/t3d_controle.u32", CTL);
  await salvar("terreno/t3d_cor.rgba", COR);
  return { grade: { x0, z0, nx, nz }, ruido: { x0, z0, nx: rx, nz: rz, cell: 0.5 }, t3d: { x0: ax, z0: az, w, h }, camadaBase: hist };
}

// ------------------------------------------------------------------------------- ambiente
function ambiente(cena, group, agua) {
  const hemi = group.children.find((o) => o.isHemisphereLight);
  const sun = cena.sun;
  const SUN_DIR = new T.Vector3(0.45, 0.5, -0.74).normalize(); // cena.js (posição do sol = foco + SUN_DIR·80)
  const fog = scene.fog;
  const ceu = group.children.find((o) => o.material?.uniforms?.sun);
  const PI = Math.PI;
  const srgb = (a) => "#" + new T.Color().setRGB(a[0], a[1], a[2], T.LinearSRGBColorSpace).getHexString();
  return {
    formato: 1,
    fonte: "coroas/src/lamina/jornada/cena.js, kit/agua.js, kit/vegetacao.js, lamina/main.js",
    render: { toneMapping: "ACESFilmic", exposicao: 1.05, espacoSaida: "sRGB", fov: 55, fovRetrato: 70, perto: 0.1, longe: 600, sombra: "PCF (main.js pede PCFSoft, que o three 0.187 troca por PCF)", nota: "fov vertical em graus (o Camera3D do Godot também mede na vertical)" },
    nota_intensidades: "three r155+ (luzes físicas): irradiância = cor × intensidade e o difuso Lambert divide por π. No Godot a luz direcional já entra multiplicada por π e a ambiente não divide → energia_godot ≈ intensidade_three / π (energiaGodot abaixo).",
    sol: {
      direcao_para_o_sol: SUN_DIR.toArray().map(r4), direcao_da_luz: SUN_DIR.clone().negate().toArray().map(r4),
      cor: hex(sun.color), intensidade: sun.intensity, energiaGodot: r4(sun.intensity / PI),
      sombra: { mapa: sun.shadow.mapSize.x, mapaCelular: 1024, meiaCaixa: 34, perto: sun.shadow.camera.near, longe: sun.shadow.camera.far, bias: sun.shadow.bias, normalBias: sun.shadow.normalBias, distanciaSol: 80, segueHeroi: true, godot: { shadow_bias: 0.03, shadow_normal_bias: 0.3, directional_shadow_max_distance: 80, nota: "com os padrões do Godot (bias 0,1 · normal 2,0) os painéis finos (shoji, papel) atravessam a sombra do beiral" } },
    },
    hemisferio: { ceu: hex(hemi.color), chao: hex(hemi.groundColor), intensidade: hemi.intensity, energiaGodot: r4(hemi.intensity / PI), nota: "irradiância = mix(chão, céu, 0,5 + 0,5·normal.y) × intensidade (cores sRGB → lineares)" },
    neblina: { tipo: "exp2", cor: hex(fog.color), densidade: fog.density, densidadeCelular: 0.011, fundo: hex(scene.background), nota: "three FogExp2: fator = 1 − exp(−(densidade·d)²), d = distância à câmera (view z); o céu não leva neblina", godot: { modo: "FOG_MODE_DEPTH", densidade: 1, inicio: 0, fim: 225, fimCelular: 175, curva: 0.8, nota: "ajuste de mínimos quadrados de pow(smoothstep(0, fim, d), curva) à curva exp2 em 0–400 m (erro máx. ≈ 0,04); a neblina exponencial do Godot (1 − exp(−k·d)) é densa demais perto" } },
    ceu: { baixo: srgb([0.74, 0.79, 0.76]), meio: srgb([0.6, 0.7, 0.78]), topo: srgb([0.36, 0.5, 0.68]), baixo_lin: [0.74, 0.79, 0.76], meio_lin: [0.6, 0.7, 0.78], topo_lin: [0.36, 0.5, 0.68], nuvem_lin: [0.92, 0.93, 0.92], sol: ceu?.material.uniforms.sun.value.toArray().map(r4), nota: "fórmula em SHADERS-WEB.md (céu)" },
    raiosDeLuz: { quantidade: 8, quantidadeCelular: 4, cor_lin: [1, 0.93, 0.74], alpha: 0.075, largura: [2.2, 4.7], altura: 26, alturaSobreChao: 11, espalhamento: 50, inclinacao: [0.38, 0.18] },
    luzesPontuais: { maximo: 4, maximoCelular: 2, alcance: 14, decaimento: 1.8, raioAtivacao: 45, intervalo: 0.4, corPadrao: "#ffa860", energia: "min(8, intensidade × 1,6)", tremor: "× (0,8 + 0,2·sin(13t + x)·sin(5,3t + z))", nota: "posições em cenario.json → luzes" },
    vento: { dir: WIND.dir, forca: WIND.strength },
    vegetacao: { longe: LONGE, lodDist: LOD_DIST, celulas: { cedar: 64, cedarYoung: 64, pine: 64, outros: 40 }, subBosqueCelular: SUB_BOSQUE, construcoesLonge: 230, animadasPerto: 70 },
    folhasCaindo: [
      { centro: [22, 55, 188], raio: 30, altura: 14, quantidade: 260, quantidadeCelular: 120, cor: "red", tamanho: 0.11 },
      { centro: [16, 34, 120], raio: 26, altura: 14, quantidade: 180, quantidadeCelular: 80, cor: "red", tamanho: 0.11 },
      { centro: [64, 12, -22], raio: 24, altura: 12, quantidade: 120, quantidadeCelular: 60, cor: "red", tamanho: 0.11 },
    ],
    capim: { especies: ["grass", "flowers", "fern"], densidade: 1, densidadeCelular: 0.45, raio: 24, raioCelular: 16, densidadePorM2: { grass: 3.5, flowers: 0.25, fern: 0.12 }, escala: [0.7, 1.3], mascara: "0 na água, onde bloqueado e a menos de 1,6 m das trilhas" },
    agua: { texturas: { normal: "res://assets/cenario/agua/normal.png", ruido: "res://assets/cenario/agua/ruido.png", nota: "as duas lineares (não sRGB), repetição, mipmaps; ruido: R = fbm(período 4, 5 oitavas), G = Voronoi F2−F1 (9 células), B = fbm(16, 3 oitavas), A = 1 − F1 Voronoi (22 células), cada canal normalizado 0..1" }, estilo: { ...WATER_STYLE }, pedacos: agua.pedacos, cachoeira: agua.cachoeira, respingosPassos: { maximo: 96 } },
  };
}

// ------------------------------------------------------------------------------- capturas
const PONTOS = [
  { nome: "inicio", x: 0, z: -180, yaw: 0, pitch: 0.12, dist: 7 },
  { nome: "ponte", x: 0, z: -80, yaw: 0, pitch: 0.12, dist: 7 },
  { nome: "templo", x: 46, z: -34, yaw: 0.9, pitch: 0.12, dist: 7 },
  { nome: "dojo", x: 22, z: 184, yaw: 0, pitch: 0.12, dist: 8 },
  { nome: "alto", x: 10, z: -40, yaw: 0.3, pitch: 0.45, dist: 70 },
];
function posicionar(R, p) {
  const fy = R.terreno.alturaEm(p.x, p.z) + 1.6;
  const f = new T.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
  const alvo = new T.Vector3(p.x, fy, p.z);
  camera.position.copy(alvo).addScaledVector(f, -p.dist);
  camera.position.y = Math.max(camera.position.y, R.terreno.chao(camera.position.x, camera.position.z) + 0.6);
  camera.lookAt(alvo);
  return { foco: { x: p.x, y: fy - 1.6, z: p.z }, camera: camera.position.toArray().map(r3), alvo: alvo.toArray().map(r3) };
}
async function capturas(R, cena, w, h) {
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const out = [];
  for (const p of PONTOS) {
    const pos = posicionar(R, p);
    for (let i = 0; i < 3; i++) cena.update(10 + i * 0.016, 0.016, camera, pos.foco);
    renderer.render(scene, camera);
    await window.__salvar(`capturas/web_${p.nome}.png`, canvas.toDataURL("image/png").split(",")[1], 0);
    out.push({ ...p, ...pos });
  }
  return out;
}

// ------------------------------------------------------------------------------- principal
window.__exportar = async ({ capturar = true, w = 640, h = 360 } = {}) => {
  const t0 = performance.now();
  log("criarFloresta…");
  const R = criarFloresta();
  log("criarCena…");
  const cena = await criarCena(scene, R, { quality: 1, anisotropy: 4 });
  cena.ativar(true);
  const group = cena.group;
  scene.updateMatrixWorld(true);
  await esperarTexturas(group);
  const { vegetationLibrary } = await import("../jornada/kit/vegetacao.js");
  const cen = { stats: [] };
  log("região…");
  const objs = listarConstrucoes(group);
  const regiao = await exportarRegiao(R, objs);
  log("construções…");
  const arq = await exportarConstrucoes(objs, cen);
  log("vegetação…");
  const veg = await exportarVegetacao(R, group, cen, vegetationLibrary());
  log("água…");
  const agua = await exportarAgua(group, cen);
  arq.unicas.push({ peca: "agua", x: 0, y: 0, z: 0, yaw: 0, escala: 1, tipo: "agua" });
  log("terreno…");
  const terreno = await exportarTerreno(R);
  const cenario = {
    formato: 1,
    regiao: "A Floresta dos Antigos",
    pecas: { ...arq.pecas, agua: "res://assets/cenario/agua/agua.glb", ...veg.pecas },
    unicas: arq.unicas,
    instancias: veg.instancias,
    luzes: arq.luzes,
    animadas: arq.animadas,
    materiais,
  };
  await salvarJSON("data/floresta/cenario.json", cenario);
  await salvarJSON("data/floresta/ambiente.json", ambiente(cena, group, agua));
  const rel = { regiao, terreno, stats: cen.stats, brutas: [...brutas.keys()], contagem: Object.fromEntries(Object.entries(veg.instancias).map(([k, v]) => [k, v.n])) };
  // texturas que eram DataTexture: RGBA cru (o Node troca o PNG do GLB por este, sem pré-multiplicar)
  for (const [nome, b] of brutas) await salvar(`brutas/${nome}.${b.w}x${b.h}.rgba`, b.data);
  if (capturar) {
    log("capturas…");
    rel.capturas = await capturas(R, cena, w, h);
  }
  rel.tempo = Math.round(performance.now() - t0);
  await salvarJSON("exportacao.json", rel);
  log("pronto em", rel.tempo, "ms");
  return { ok: true, tempo: rel.tempo };
};
window.__pronto = true;
log("pronto para exportar (window.__exportar)");
