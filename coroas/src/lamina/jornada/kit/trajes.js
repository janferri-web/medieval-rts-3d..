// Trajes da jornada (Japão feudal): peças procedurais presas aos ossos dos personagens europeus
// (espadachim, lanceiro, arqueiro, branor, cavaleiros, piratas, trabalhador, Kael) para dar a cada
// inimigo uma identidade Sengoku: chapéus de palha, jingasa de ferro laqueado, kabuto, menpō, dō com
// lames e amarração de seda (odoshi), kusazuri, sode, capuzes, armas (yari, naginata, kanabō, yumi…).
//
// Como as peças acompanham o corpo:
//  - cabeça, tronco, quadril, coxas e braços: `avatar.attachBound` — cada peça é modelada já no espaço
//    da raiz com o personagem em repouso (medido pelos vértices do próprio modelo) e daí segue o osso
//    com a matriz completa (rotação e escala);
//  - armas: `attachObject(slot, arma, 'rightFist' | 'twoHandLtoR')` (+Y ao longo da lâmina, origem no
//    punho), como `createKatana`; o arco usa o próprio `BowRig` do Avatar, com a geometria do yumi;
//  - os elmos europeus que vêm na malha (chapéu de ferro, morrião, penacho) são recortados no shader do
//    personagem (região em coordenadas de repouso) quando a peça japonesa cobre a cabeça.
//
// Tudo em MeshStandardMaterial compartilhado; uma malha por material em cada osso (geometria fundida).
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ARMAS } from "../dados/armas.js";

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const fract = (x) => x - Math.floor(x);
// ruído determinístico barato (desgaste, palha, fiapos)
const hash = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

// ============================================================================ materiais
const MATS = new Map();
const TEX = new Map();
const PALETA = {
  ferro: { color: 0x26262a, metalness: 0.6, roughness: 0.42 }, // ferro laqueado escuro
  ferroGasto: { color: 0x3a3836, metalness: 0.55, roughness: 0.6 },
  laca: { color: 0x141213, metalness: 0.1, roughness: 0.26 }, // laca preta
  lacaVermelha: { color: 0x4f1613, metalness: 0.08, roughness: 0.3 },
  lacaMarrom: { color: 0x2c1a12, metalness: 0.08, roughness: 0.32 },
  couro: { color: 0x3d2b1e, roughness: 0.82 },
  couroEscuro: { color: 0x221913, roughness: 0.78 },
  odoshi: { color: 0x26324d, roughness: 0.9, map: "odoshi" }, // seda índigo
  odoshiVermelho: { color: 0x6e1e1b, roughness: 0.88, map: "odoshi" },
  odoshiVerde: { color: 0x2f3e2c, roughness: 0.9, map: "odoshi" },
  odoshiBranco: { color: 0xb8b2a2, roughness: 0.9, map: "odoshi" },
  ouro: { color: 0xa9843c, metalness: 0.85, roughness: 0.32 },
  latao: { color: 0x7a6331, metalness: 0.75, roughness: 0.45 },
  palha: { color: 0x9a8760, roughness: 0.95, map: "palha" },
  palhaVelha: { color: 0x75684b, roughness: 1, map: "palha" },
  indigo: { color: 0x1f2a3e, roughness: 1, map: "pano" },
  panoEscuro: { color: 0x17181b, roughness: 0.95, map: "pano" },
  panoCinza: { color: 0x3b3934, roughness: 1, map: "pano" },
  panoBranco: { color: 0xc4bdae, roughness: 0.95, map: "pano" },
  kesa: { color: 0x6a5530, roughness: 0.85, map: "kesa" },
  corda: { color: 0x8c7752, roughness: 1, map: "corda" },
  cordaEscura: { color: 0x5a4a33, roughness: 1, map: "corda" },
  madeira: { color: 0x4a3322, roughness: 0.7 },
  madeiraLaca: { color: 0x2a1812, metalness: 0.05, roughness: 0.35 },
  bambu: { color: 0x6d6040, roughness: 0.6 },
  conta: { color: 0x3a2417, roughness: 0.35 },
  cabelo: { color: 0x1a1512, roughness: 0.7 },
  pena: { color: 0xa89e8a, roughness: 0.9, map: "pena" },
  aco: { color: 0xd3d9df, metalness: 0.88, roughness: 0.2 },
  acoGasto: { color: 0x8e9196, metalness: 0.7, roughness: 0.48 },
  tempera: { color: 0xf4f7fa, metalness: 0.4, roughness: 0.35 },
  temperaForte: { color: 0xffffff, metalness: 0.3, roughness: 0.3, emissive: 0x1a1d20 },
  tsukaSame: { color: 0xe8e2d4, roughness: 0.7 },
  monDourado: { color: 0xffffff, metalness: 0.5, roughness: 0.4, map: "mon" },
  bandeira: { color: 0xffffff, roughness: 0.9, map: "bandeira" },
};
// cascas finas (abas, lames, panos): os dois lados
const DUPLOS = new Set(["palha", "palhaVelha", "panoEscuro", "panoCinza", "panoBranco", "kesa", "indigo", "bandeira", "pena", "couro", "couroEscuro", "ferro", "ferroGasto", "laca", "lacaVermelha", "lacaMarrom", "odoshi", "odoshiVermelho", "odoshiVerde", "odoshiBranco", "ouro", "cabelo"]);

/** material compartilhado da paleta (`nome` ou `nome:#rrggbb` para variar a cor) */
export function material(nome) {
  let m = MATS.get(nome);
  if (m) return m;
  const [base, cor] = nome.split(":");
  if (base === "fantasma") m = materialFantasma();
  else {
    const p = PALETA[base] ?? PALETA.ferro;
    const { map, ...rest } = p;
    m = new T.MeshStandardMaterial({ ...rest });
    if (cor) m.color.set(cor);
    if (map) m.map = textura(map);
    if (DUPLOS.has(base)) m.side = T.DoubleSide;
  }
  m.name = "traje:" + nome;
  MATS.set(nome, m);
  return m;
}

function canvasTex(key, w, h, draw, repeat = [1, 1]) {
  let t = TEX.get(key);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  TEX.set(key, t);
  return t;
}

function textura(nome) {
  if (nome === "pano")
    // trama de algodão: ruído fino + fios, quase neutro (multiplica a cor)
    return canvasTex("pano", 64, 64, (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const n = hash(x * 7.1 + y * 13.7) * 0.5 + hash(x * 3.3) * 0.25 + hash(y * 5.9 + 1) * 0.25;
          const v = 205 + n * 50 - (x % 2 === 0 ? 8 : 0) - (y % 3 === 0 ? 6 : 0);
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v);
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    }, [3, 3]);
  if (nome === "odoshi")
    // kebiki odoshi: cordões de seda verticais, cerrados, com o trançado e a sombra entre eles
    return canvasTex("odoshi", 64, 32, (g, w, h) => {
      g.fillStyle = "#3a3a3a";
      g.fillRect(0, 0, w, h);
      const n = 8, cw = w / n;
      for (let i = 0; i < n; i++) {
        const x = i * cw;
        const gr = g.createLinearGradient(x, 0, x + cw, 0);
        gr.addColorStop(0, "#5a5a5a");
        gr.addColorStop(0.2, "#e6e6e6");
        gr.addColorStop(0.55, "#ffffff");
        gr.addColorStop(0.85, "#a8a8a8");
        gr.addColorStop(1, "#4a4a4a");
        g.fillStyle = gr;
        g.fillRect(x + 1, 0, cw - 2, h);
        g.strokeStyle = "rgba(0,0,0,0.18)";
        g.lineWidth = 1;
        for (let y = 2; y < h; y += 4) {
          g.beginPath();
          g.moveTo(x + 1, y);
          g.lineTo(x + cw - 1, y + 2);
          g.stroke();
        }
      }
      // a costura da lame (passagem do cordão) no meio da faixa
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(0, h * 0.48, w, 2);
    });
  if (nome === "palha")
    // fibras radiais (u) com amarrações concêntricas (v): sobre a cor base do material
    return canvasTex("palha", 128, 64, (g, w, h) => {
      g.fillStyle = "#d8d2c4";
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x++) {
        const k = 0.72 + 0.28 * hash(x * 3.1) + 0.08 * Math.sin(x * 0.9);
        g.fillStyle = `rgba(${(255 * k) | 0},${(244 * k) | 0},${(220 * k) | 0},1)`;
        g.fillRect(x, 0, 1, h);
        if (hash(x * 7.7) > 0.8) {
          g.fillStyle = "rgba(60,45,25,.35)";
          g.fillRect(x, 0, 1, h);
        }
      }
      g.fillStyle = "rgba(70,55,35,.45)";
      for (const y of [6, 26, 46]) g.fillRect(0, y, w, 2);
    }, [10, 1]);
  if (nome === "corda")
    return canvasTex("corda", 32, 64, (g, w, h) => {
      g.fillStyle = "#e8e0cf";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(60,45,25,.55)";
      g.lineWidth = 3;
      for (let i = -4; i < 8; i++) {
        g.beginPath();
        g.moveTo(0, i * 12);
        g.lineTo(w, i * 12 + 18);
        g.stroke();
      }
    }, [1, 6]);
  if (nome === "pena")
    return canvasTex("pena", 32, 32, (g, w) => {
      g.fillStyle = "#f2efe8";
      g.fillRect(0, 0, w, w);
      g.fillStyle = "#2a2522";
      g.fillRect(0, 8, w, 5);
      g.fillRect(0, 20, w, 4);
    });
  if (nome === "kesa")
    // retalhos costurados (kesa de monge): blocos de tons terrosos com costuras
    return canvasTex("kesa", 64, 64, (g, w, h) => {
      const tons = ["#c9b48a", "#b39d70", "#d4c29a", "#a88f62"];
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          g.fillStyle = tons[(i * 3 + j) % 4];
          g.fillRect(i * 16, j * 16, 16, 16);
        }
      g.strokeStyle = "rgba(60,40,20,.7)";
      g.lineWidth = 1.5;
      for (let i = 0; i <= 4; i++) {
        g.beginPath();
        g.moveTo(i * 16, 0);
        g.lineTo(i * 16, h);
        g.moveTo(0, i * 16);
        g.lineTo(w, i * 16);
        g.stroke();
      }
    }, [3, 1]);
  if (nome === "mon")
    // brasão do clã (original): anel com três folhas de bambu, dourado sobre a laca
    return canvasTex("mon", 64, 64, (g, w) => {
      g.fillStyle = "#151314";
      g.fillRect(0, 0, w, w);
      g.translate(32, 32);
      g.strokeStyle = "#c9a24e";
      g.fillStyle = "#c9a24e";
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, 0, 25, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 3; i++) {
        g.save();
        g.rotate((i * Math.PI * 2) / 3);
        g.beginPath();
        g.moveTo(0, -3);
        g.quadraticCurveTo(7, -11, 0, -20);
        g.quadraticCurveTo(-7, -11, 0, -3);
        g.fill();
        g.restore();
      }
      g.beginPath();
      g.arc(0, 0, 3, 0, Math.PI * 2);
      g.fill();
    });
  if (nome === "bandeira")
    // sashimono do comandante (original): campo carmim escuro, faixa negra no topo, três picos brancos
    // dentro de um anel (a "montanha do vigia")
    return canvasTex("bandeira", 64, 160, (g, w) => {
      g.fillStyle = "#5c1714";
      g.fillRect(0, 0, w, 160);
      g.fillStyle = "#121012";
      g.fillRect(0, 0, w, 20);
      g.fillStyle = "rgba(0,0,0,.18)";
      for (let i = 0; i < 6; i++) g.fillRect(0, 30 + i * 22, w, 2);
      g.translate(32, 66);
      g.strokeStyle = "#e9e3d4";
      g.fillStyle = "#e9e3d4";
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, 0, 22, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(-15, 9);
      g.lineTo(-7, -4);
      g.lineTo(-2, 3);
      g.lineTo(4, -12);
      g.lineTo(15, 9);
      g.closePath();
      g.fill();
      g.fillRect(-2, 30, 4, 50);
    });
  return null;
}

/**
 * Material fantasma (mestre ancestral): azul pálido translúcido, emissivo, com brilho de recorte
 * (fresnel) e uma ondulação lenta. Serve para as peças e para o corpo inteiro (ver `aplicarFantasma`).
 * `userData.tempo.value` anima a ondulação (o `update` do traje avança).
 */
export function materialFantasma(opts = {}) {
  const m = new T.MeshStandardMaterial({
    color: opts.cor ?? 0x9cc6ea,
    emissive: opts.emissivo ?? 0x3f78b8,
    emissiveIntensity: opts.intensidade ?? 0.75,
    roughness: 0.55,
    metalness: 0,
    transparent: true,
    opacity: opts.opacidade ?? 0.62,
  });
  const tempo = { value: 0 };
  const rim = { value: new T.Color(0, 0, 0) };
  m.userData.tempo = tempo;
  m.userData.rim = rim;
  m.userData.flow = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uFanT = tempo;
    s.uniforms.uRim = rim;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFanT;\nuniform vec3 uRim;").replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
{
  float fac = clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.);
  float edge = pow(1. - fac, 2.2);
  float wv = .5 + .5 * sin(vViewPosition.y * 9. + uFanT * 2.1);
  totalEmissiveRadiance += vec3(.55, .8, 1.) * edge * (1.1 + .5 * wv) + uRim * edge;
  diffuseColor.a *= .55 + .45 * edge + .1 * wv;
}`,
    );
  };
  m.customProgramCacheKey = () => "traje-fantasma-1";
  return m;
}

/** Troca o material de todas as malhas (corpo do avatar, peças, arma) pelo fantasma. */
export function aplicarFantasma(alvo, mat = material("fantasma")) {
  const root = alvo?.inst ? alvo.inst.root : alvo;
  root.traverse((o) => {
    if (o.isMesh) {
      o.material = mat;
      o.castShadow = false;
    }
  });
  if (alvo?.inst) alvo.inst.material = mat;
  return mat;
}

// ============================================================================ geometria
/** grade paramétrica: f(u, v, out) com u, v ∈ [0, 1] */
function grade(nu, nv, f, su = 1, sv = 1) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2);
  const p = V();
  let k = 0;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      f(i / nu, j / nv, p);
      pos[k * 3] = p.x;
      pos[k * 3 + 1] = p.y;
      pos[k * 3 + 2] = p.z;
      uv[k * 2] = (i / nu) * su;
      uv[k * 2 + 1] = (j / nv) * sv;
      k++;
    }
  const idx = [];
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** tubo ao longo de pontos (cordas, bordas, hastes curvas) */
function tubo(pts, r, radial = 6, seg = null) {
  const c = new T.CatmullRomCurve3(pts);
  return new T.TubeGeometry(c, seg ?? Math.max(4, pts.length * 4), r, radial, false);
}

/** corda torcida: tubo com sulcos helicoidais na espessura */
function cordaTorcida(pts, r, voltas = 30) {
  // o torcido é amostrado ~2× por volta (a textura da corda faz o resto): leve para o celular
  const g = tubo(pts, r, 5, Math.round(clamp(voltas * 2.2, 12, Math.max(12, pts.length * 8))));
  const p = g.getAttribute("position"), n = g.getAttribute("normal"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) {
    const k = 0.28 * Math.sin(uv.getX(i) * voltas * Math.PI * 2 + uv.getY(i) * Math.PI * 4);
    p.setXYZ(i, p.getX(i) + n.getX(i) * r * k, p.getY(i) + n.getY(i) * r * k, p.getZ(i) + n.getZ(i) * r * k);
  }
  g.computeVertexNormals();
  return g;
}

function caixa(w, h, d, x = 0, y = 0, z = 0) {
  return new T.BoxGeometry(w, h, d).translate(x, y, z);
}

/** agrupa geometrias por material e funde: uma malha por material */
class Kit {
  constructor() {
    this.parts = new Map();
  }
  add(mat, geo, m4) {
    if (!geo) return this;
    if (m4) geo.applyMatrix4(m4);
    if (!geo.index) {
      const n = geo.getAttribute("position").count;
      geo.setIndex([...Array(n).keys()]);
    }
    for (const k of Object.keys(geo.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") geo.deleteAttribute(k);
    if (!geo.getAttribute("uv")) geo.setAttribute("uv", new T.BufferAttribute(new Float32Array(geo.getAttribute("position").count * 2), 2));
    if (!geo.getAttribute("normal")) geo.computeVertexNormals();
    geo.morphAttributes = {};
    let l = this.parts.get(mat);
    if (!l) this.parts.set(mat, (l = []));
    l.push(geo);
    return this;
  }
  get vazio() {
    return this.parts.size === 0;
  }
  build(nome = "peca", matOverride = null) {
    const g = new T.Group();
    g.name = nome;
    for (const [mat, list] of this.parts) {
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
      geo.computeBoundingSphere();
      const mesh = new T.Mesh(geo, matOverride ?? material(mat));
      mesh.castShadow = true;
      mesh.name = nome + ":" + mat;
      g.add(mesh);
    }
    return g;
  }
}

// ============================================================================ medidas do corpo
const ptsCache = new Map();
/** vértices do modelo (espaço da raiz, repouso) com influência ≥ minWeight dos ossos dados */
export function pontosRepouso(a, bones, minWeight = 0.5) {
  const key = a.variant + "|" + bones.join(",") + "|" + minWeight;
  let hit = ptsCache.get(key);
  if (hit) return hit;
  const mesh = a.inst.lods[0];
  const ossos = matrizesRepouso(a, mesh);
  const g = mesh.geometry;
  const pos = g.getAttribute("position"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight");
  const sk = mesh.skeleton;
  const want = new Set(bones.map((n) => sk.bones.findIndex((b) => b.name === n)).filter((i) => i >= 0));
  const v = V(), acc = V(), t = V();
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (want.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
    if (w < minWeight) continue;
    // skinning de verdade na pose de repouso (algumas malhas foram ligadas numa pose diferente)
    v.fromBufferAttribute(pos, i);
    acc.set(0, 0, 0);
    let wt = 0;
    for (let k = 0; k < 4; k++) {
      const wk = sw.getComponent(i, k);
      if (!wk) continue;
      acc.addScaledVector(t.copy(v).applyMatrix4(ossos[si.getComponent(i, k)]), wk);
      wt += wk;
    }
    acc.multiplyScalar(1 / (wt || 1));
    out.push(acc.x, acc.y, acc.z);
  }
  hit = new Float32Array(out);
  ptsCache.set(key, hit);
  return hit;
}

/** por osso: posição-da-geometria → espaço da raiz em repouso */
function matrizesRepouso(a, mesh) {
  a.root.updateMatrixWorld(true);
  const rootInv = a.root.matrixWorld.clone().invert();
  const sk = mesh.skeleton;
  const geral = matrizRepouso(a, mesh);
  return sk.bones.map((b, i) => {
    const r = a.restMatrix(b.name);
    if (!r) return geral;
    const D = new T.Matrix4().multiplyMatrices(a.root.matrixWorld, r).multiply(sk.boneInverses[i]);
    return rootInv.clone().multiply(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(D).multiply(mesh.bindMatrix);
  });
}

/** matriz posição-da-geometria → espaço da raiz em repouso (como `Avatar.restBox`) */
function matrizRepouso(a, mesh) {
  a.root.updateMatrixWorld(true);
  const rootInv = a.root.matrixWorld.clone().invert();
  const sk = mesh.skeleton;
  const b0 = sk.bones.findIndex((b) => a.restMatrix(b.name));
  const D = new T.Matrix4().multiplyMatrices(a.root.matrixWorld, a.restMatrix(sk.bones[b0].name)).multiply(sk.boneInverses[b0]);
  return rootInv.multiply(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(D).multiply(mesh.bindMatrix);
}

function pct(arr, q) {
  if (!arr.length) return NaN;
  const s = Float32Array.from(arr).sort();
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)))];
}

const medCache = new Map();
/** ajustes por modelo (metros): cabeça deslocada do osso nas malhas importadas */
const AJUSTE = {
  pirata_veterano: { cabY: 0.065, cabZ: -0.06 },
  pirata_capitao: { cabY: 0.05, cabZ: -0.04 },
  pirata_saqueador: { cabY: 0.05, cabZ: -0.04 },
};
/**
 * Medidas do corpo em repouso (espaço da raiz): ossos, crânio (acima da testa), rosto e tronco
 * idealizado. Cada modelo tem roupa/elmo próprios: as peças se ajustam a eles.
 */
const fin0 = (v, d) => (Number.isFinite(v) ? v : d);
export function medidas(a) {
  let M = medCache.get(a.variant);
  if (M) return M;
  const P = (n) => V().setFromMatrixPosition(a.restMatrix(n));
  M = {
    head: P("head"), neck: P("neck"), chest: P("chest"), spineMid: P("spineMid"), spineLow: P("spineLow"), hips: P("hips"),
    uaL: P("upperarm_L"), uaR: P("upperarm_R"), faL: P("forearm_L"), faR: P("forearm_R"), thighL: P("thigh_L"), thighR: P("thigh_R"),
  };
  // escala do esqueleto (o Kael é maior em unidades do modelo)
  M.s = (M.head.y - M.hips.y) / (1.655 - 0.972);
  // âncora da cabeça: o osso, corrigido nas malhas importadas em que a cabeça fica deslocada dele
  const aj = AJUSTE[a.variant] ?? {};
  M.cab = M.head.clone().add(V(0, (aj.cabY ?? 0) * M.s, (aj.cabZ ?? 0) * M.s));
  const hb = M.cab;
  const cab = pontosRepouso(a, ["head", "headTop"]);
  const xs = [], zs = [], ys = [], fz = [], fx = [];
  for (let i = 0; i < cab.length; i += 3) {
    const x = cab[i], y = cab[i + 1], z = cab[i + 2];
    ys.push(y);
    if (y > hb.y + 0.05 * M.s) {
      xs.push(Math.abs(x));
      zs.push(z);
    }
    if (y > hb.y - 0.03 * M.s && y < hb.y + 0.05 * M.s && z > hb.z) {
      fz.push(z);
      fx.push(Math.abs(x));
    }
  }
  M.ptsCab = cab;
  M.cranio = { rx: pct(xs, 0.95), zF: pct(zs, 0.96), zB: pct(zs, 0.04), top: pct(ys, 0.985) };
  M.fatiaCab = (y0, y1) => {
    const hw = [], z = [];
    for (let i = 0; i < cab.length; i += 3)
      if (cab[i + 1] >= y0 && cab[i + 1] < y1) {
        hw.push(Math.abs(cab[i]));
        z.push(cab[i + 2]);
      }
    return { hw: pct(hw, 0.96), zF: pct(z, 0.97), zB: pct(z, 0.03), n: hw.length };
  };
  M.rosto = { zF: pct(fz, 0.97), rx: pct(fx, 0.95) };
  // raio do braço (lado de fora, metade de cima): para as sode encostarem no braço
  M.bracoR = {};
  for (const l of ["L", "R"]) {
    const ua = M["ua" + l], fa = M["fa" + l];
    const dir = fa.clone().sub(ua);
    const Lb = dir.length();
    dir.normalize();
    const pb = pontosRepouso(a, ["upperarm_" + l], 0.5);
    const rs = [];
    const sx = l === "L" ? 1 : -1;
    for (let i = 0; i < pb.length; i += 3) {
      const q = V(pb[i] - ua.x, pb[i + 1] - ua.y, pb[i + 2] - ua.z);
      const t = q.dot(dir);
      if (t < 0.1 * Lb || t > 0.55 * Lb) continue;
      q.addScaledVector(dir, -t);
      if (q.x * sx < 0) continue;
      rs.push(q.length());
    }
    M.bracoR[l] = clamp(fin0(pct(rs, 0.85), 0.065 * M.s), 0.05 * M.s, 0.095 * M.s);
  }
  // ombros, peito e braços (para mantos e capas)
  M.ptsOmbro = pontosRepouso(a, ["neck", "chest", "spineMid", "clavicle_L", "clavicle_R", "upperarm_L", "upperarm_R", "forearm_L", "forearm_R"], 0.3);
  // tronco: fatias (sem braços: os braços pesam nos ossos do braço)
  const tp = pontosRepouso(a, ["chest", "spineMid", "spineLow", "hips", "clavicle_L", "clavicle_R"]);
  M.ptsTronco = tp;
  // perfil da frente (todas as malhas: tabardo, cinto, coxas) por altura, numa faixa central
  const todos = pontosRepouso(a, a.inst.lods[0].skeleton.bones.map((b) => b.name), 0);
  M.frente = (y0, y1, xmax) => {
    let z = -1;
    for (let i = 0; i < todos.length; i += 3) if (todos[i + 1] >= y0 && todos[i + 1] < y1 && Math.abs(todos[i]) < xmax && todos[i + 2] > z) z = todos[i + 2];
    return z;
  };
  M.fatia = (y0, y1) => {
    const hw = [], z = [];
    for (let i = 0; i < tp.length; i += 3)
      if (tp[i + 1] >= y0 && tp[i + 1] < y1) {
        hw.push(Math.abs(tp[i]));
        z.push(tp[i + 2]);
      }
    return { hw: pct(hw, 0.93), zF: pct(z, 0.95), zB: pct(z, 0.07), n: hw.length };
  };
  const s = M.s;
  const fin = (v, d) => (Number.isFinite(v) ? v : d);
  // fatias de 4 cm entre a cintura e o pescoço: frente = maior saliência, costas = a mais funda
  let zF = -1, zB = 1, wC = 0, wW = 0;
  for (let y = M.spineLow.y; y < M.neck.y - 0.06 * s; y += 0.04 * s) {
    const f = M.fatia(y, y + 0.04 * s);
    if (f.n < 12) continue;
    zF = Math.max(zF, fin(f.zF, -1));
    zB = Math.min(zB, fin(f.zB, 1));
    if (y > M.chest.y - 0.05 * s) wC = Math.max(wC, fin(f.hw, 0));
    else wW = Math.max(wW, fin(f.hw, 0));
  }
  const H = M.fatia(M.hips.y - 0.1 * s, M.hips.y + 0.02 * s);
  M.tronco = {
    wC: clamp(wC || 0.17, 0.14 * s, 0.215 * s),
    wW: clamp(wW || 0.16, 0.13 * s, 0.2 * s),
    wH: clamp(fin(H.hw, 0.2), 0.15 * s, 0.24 * s),
    zF: clamp(zF, M.head.z + 0.1 * s, M.head.z + 0.27 * s),
    zB: clamp(zB, M.head.z - 0.2 * s, M.head.z - 0.11 * s),
  };
  medCache.set(a.variant, M);
  return M;
}

// ============================================================================ recorte do elmo europeu
/**
 * Esconde, no shader do personagem, a parte da malha fora de um elipsoide da cabeça acima de `corteY`
 * (abas de chapéu, cristas, penachos) e dentro de até 3 caixas. Coordenadas de repouso da raiz: o
 * recorte acompanha a animação. Usado quando uma peça japonesa cobre a cabeça.
 */
export function ocultarMalha(a, { centro, raios, corteY, inclinacao = 0, caixas = [] }) {
  const mat = a.inst.lods[0].material;
  let U = mat.userData.trajeOculta;
  if (!U) {
    U = {
      uTjM: { value: new T.Matrix4() },
      uTjC: { value: V() },
      uTjR: { value: V(1, 1, 1) },
      uTjY: { value: 1e3 },
      uTjS: { value: 0 },
      uTjB0: { value: [V(1e3, 1e3, 1e3), V(1e3, 1e3, 1e3), V(1e3, 1e3, 1e3)] },
      uTjB1: { value: [V(-1e3, -1e3, -1e3), V(-1e3, -1e3, -1e3), V(-1e3, -1e3, -1e3)] },
    };
    const key0 = mat.customProgramCacheKey();
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (s, r) {
      prev?.call(this, s, r);
      Object.assign(s.uniforms, U);
      s.vertexShader = "uniform mat4 uTjM;\nvarying vec3 vTjP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvTjP = (uTjM * vec4(position, 1.)).xyz;");
      s.fragmentShader =
        "uniform vec3 uTjC;\nuniform vec3 uTjR;\nuniform float uTjY;\nuniform float uTjS;\nuniform vec3 uTjB0[3];\nuniform vec3 uTjB1[3];\nvarying vec3 vTjP;\n" +
        s.fragmentShader.replace(
          "void main() {",
          `void main() {
  { vec3 d = (vTjP - uTjC) / uTjR; if (vTjP.y > uTjY + uTjS * max(0., vTjP.z - uTjC.z) && dot(d, d) > 1.) discard;
    for (int i = 0; i < 3; i++) if (all(greaterThan(vTjP, uTjB0[i])) && all(lessThan(vTjP, uTjB1[i]))) discard; }`,
        );
    };
    mat.customProgramCacheKey = () => key0 + "|traje-oculta-2";
    mat.needsUpdate = true;
    mat.userData.trajeOculta = U;
    // cada LOD tem a sua quantização: a matriz é trocada antes de desenhar cada malha
    for (const mesh of a.inst.lods) {
      const m4 = matrizRepouso(a, mesh);
      const before = mesh.onBeforeRender;
      mesh.onBeforeRender = function (...args) {
        before?.apply(this, args);
        U.uTjM.value.copy(m4);
        this.material.uniformsNeedUpdate = true;
      };
    }
  }
  U.uTjC.value.copy(centro);
  U.uTjR.value.copy(raios);
  U.uTjY.value = corteY;
  U.uTjS.value = inclinacao;
  caixas.slice(0, 3).forEach((c, i) => {
    U.uTjB0.value[i].copy(c.min);
    U.uTjB1.value[i].copy(c.max);
  });
}

/** recorte padrão: mantém só um elipsoide justo do crânio + rosto (o resto fica sob a peça) */
function ocultarElmo(a, M, k = 1, extra = {}) {
  const s = M.s;
  ocultarMalha(a, {
    centro: V(0, M.cab.y + 0.06 * s, M.cab.z + 0.035 * s),
    raios: V(0.1 * s * k, 0.13 * s * k, 0.13 * s * k),
    corteY: M.cab.y + (extra.corte ?? 0.035) * s,
    inclinacao: extra.inclinacao ?? 0.45, // o corte sobe na frente: o rosto (nariz, sobrancelhas) fica
    caixas: extra.caixas,
  });
}

/**
 * Medidas com o crânio "canônico" do recorte: quando o elmo europeu é escondido, as peças se ajustam
 * ao elipsoide que sobra (justo), e não ao elmo que havia na malha.
 */
function cranioCanonico(M, k) {
  const s = M.s;
  const cz = M.cab.z + 0.035 * s, cy = M.cab.y + 0.06 * s;
  const r = 0.13 * s * k;
  return { ...M, cranio: { rx: 0.1 * s * k - 0.006 * s, zF: cz + r - 0.012 * s, zB: cz - r + 0.012 * s, top: cy + r - 0.008 * s }, canonico: true };
}

// ============================================================================ peças: cabeça
// Crânio idealizado coberto pelas peças (largura/fundo medidos com cabelo/capuz, dentro de limites).
function baseCabeca(M, encolher = 0) {
  const s = M.s;
  const cr = M.cranio;
  const rx = clamp(cr.rx + 0.006, 0.085 * s, 0.13 * s - encolher);
  const zF = clamp(cr.zF, M.cab.z + 0.1 * s, M.cab.z + 0.17 * s - encolher);
  const zB = clamp(cr.zB, M.cab.z - 0.15 * s + encolher, M.cab.z - 0.07 * s);
  const top = clamp(cr.top, M.cab.y + 0.15 * s, M.cab.y + 0.24 * s);
  return { s, rx, zF, zB, top, cz: (zF + zB) / 2, rz: (zF - zB) / 2 + 0.006, y0: M.cab.y + 0.06 * s };
}

/** chapéu cônico: sugegasa (palha larga), jingasa (ferro laqueado) ou kasa de bandido */
function chapeuConico(kit, M, o) {
  const B = baseCabeca(M);
  const s = B.s;
  const R = o.raio * s; // raio da aba
  const H = o.altura * s; // altura do cone
  // a copa assenta no topo da cabeça (ou do elmo que ela cobre)
  const assento = Math.max(B.top - 0.02 * s, B.y0 + 0.11 * s) + (o.baixo ? -0.03 * s : 0) + (o.dy ?? 0) * s;
  const yTip = assento + H * (o.copa ?? 0.55);
  const cz = B.cz + (o.dz ?? 0) * s;
  const prof = [];
  const N = 9;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    prof.push([R * t, yTip - H * Math.pow(t, o.curva ?? 1.15)]);
  }
  prof.push([R * 1.005, yTip - H - 0.006 * s]);
  const seg = o.seg ?? 28;
  const desfiado = o.desfiado ?? 0;
  const g = grade(seg, prof.length - 1, (u, v, p) => {
    const th = u * Math.PI * 2;
    const f = v * (prof.length - 1);
    const i = Math.min(prof.length - 2, Math.floor(f));
    const t = f - i;
    let r = lerp(prof[i][0], prof[i + 1][0], t);
    let y = lerp(prof[i][1], prof[i + 1][1], t);
    if (desfiado && v > 0.85) {
      // aba gasta: borda irregular, um pouco caída
      const n = hash((Math.round(u * seg) % seg) * 3.7 + (o.seed ?? 0));
      r *= 1 - desfiado * 0.08 * n;
      y -= desfiado * 0.012 * s * hash((Math.round(u * seg) % seg) * 1.3);
    }
    p.set(Math.sin(th) * r, y, cz + Math.cos(th) * r * (o.oval ?? 1));
  });
  // inclinação (puxado para a frente / caído de lado)
  const m4 = new T.Matrix4().makeTranslation(0, assento, cz).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(o.incl ?? 0, 0, o.lado ?? 0))).multiply(new T.Matrix4().makeTranslation(0, -assento, -cz));
  kit.add(o.mat, g, m4);
  if (o.aro) kit.add(o.aro, new T.TorusGeometry(R * 0.995, 0.005 * s, 4, seg).rotateX(Math.PI / 2).scale(1, 1, o.oval ?? 1).translate(0, yTip - H - 0.004 * s, cz), m4.clone());
  // anel de assento por dentro da copa
  const anel = new T.TorusGeometry(B.rx * 0.9, 0.008 * s, 5, 16).rotateX(Math.PI / 2).scale(1, 1, B.rz / B.rx).translate(0, assento - 0.004 * s, B.cz);
  kit.add(o.anelMat ?? o.mat, anel, m4.clone());
  // laço do queixo
  if (o.cordao) {
    for (const sx of [-1, 1]) {
      const pts = [V(sx * B.rx * 0.88, assento - 0.006 * s, B.cz), V(sx * (B.rx - 0.004 * s), M.cab.y + 0.02 * s, B.cz + 0.015 * s), V(sx * 0.055 * s, M.cab.y - 0.075 * s, M.cab.z + 0.09 * s), V(0, M.cab.y - 0.092 * s, M.cab.z + 0.1 * s)];
      kit.add(o.cordao, tubo(pts, 0.0032 * s, 4, 10), m4.clone());
    }
  }
  return { assento, yTip, m4, cz, R, H };
}

function sugegasa(kit, M, o = {}) {
  return chapeuConico(kit, M, { raio: 0.31, altura: 0.13, mat: o.mat ?? "palha", aro: "bambu", anelMat: "bambu", cordao: "couroEscuro", seg: 32, curva: 1.25, ...o });
}

function jingasaFerro(kit, M, o = {}) {
  const r = chapeuConico(kit, M, { raio: 0.22, altura: 0.085, mat: o.mat ?? "laca", aro: "ferro", anelMat: "couroEscuro", cordao: "corda", seg: 24, curva: 1.6, copa: 0.4, ...o });
  // mon pintado na frente (decalque com a textura do brasão)
  const s = M.s;
  const t = 0.52;
  const y = r.yTip - r.H * Math.pow(t, 1.6);
  const slope = Math.atan2(r.H * 1.6 * Math.pow(t, 0.6), r.R);
  const d = new T.CircleGeometry(0.036 * s, 16).rotateX(-Math.PI / 2 + slope).translate(0, y + 0.003 * s, r.cz + r.R * t);
  kit.add("monDourado", d, r.m4.clone());
  return r;
}

/** contorno polar da cabeça numa altura (raio por ângulo em volta de (0, cz)), suavizado */
function contornoCab(M, y, n, cz, h = 0.012, P = M.ptsCab) {
  const s = M.s;
  const r = new Array(n).fill(0);
  for (let i = 0; i < P.length; i += 3) {
    if (Math.abs(P[i + 1] - y) > h * s) continue;
    const x = P[i], z = P[i + 2] - cz;
    const a = Math.atan2(x, z);
    const k = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n;
    r[k] = Math.max(r[k], Math.hypot(x, z));
  }
  // buracos e suavização
  for (let it = 0; it < 2; it++)
    for (let k = 0; k < n; k++) if (!r[k]) r[k] = Math.max(r[(k + 1) % n], r[(k + n - 1) % n]);
  const out = r.map((v, k) => (v * 2 + r[(k + 1) % n] + r[(k + n - 1) % n]) / 4);
  return (th) => {
    const f = ((th / (Math.PI * 2)) * n + n * 4) % n;
    const k0 = Math.floor(f), t = f - k0;
    return lerp(out[k0 % n], out[(k0 + 1) % n], t);
  };
}

/** hachimaki: faixa amarrada na testa, nó atrás e as pontas caindo */
function hachimaki(kit, M, mat = "panoBranco") {
  const s = M.s;
  // na testa: ~6 cm abaixo do alto do crânio (a âncora da cabeça varia entre as malhas)
  const y = clamp(M.cranio.top - 0.058 * s, M.cab.y + 0.06 * s, M.cab.y + 0.2 * s);
  const B = baseCabeca(M);
  const cz = B.cz;
  const R = contornoCab(M, y, 24, cz);
  const larg = 0.028 * s;
  kit.add(mat, grade(32, 1, (u, v, p) => {
    const th = u * Math.PI * 2;
    const r = R(th) + 0.005 * s;
    p.set(Math.sin(th) * r, y + (v - 0.5) * larg - (1 - Math.cos(th)) * 0.006 * s, cz + Math.cos(th) * r);
  }));
  const zB = cz - R(Math.PI) - 0.004 * s;
  const yn = y - 0.012 * s;
  kit.add(mat, new T.SphereGeometry(0.015 * s, 7, 5).scale(1.25, 0.85, 0.8).translate(0, yn, zB - 0.004 * s));
  for (const sx of [-1, 1])
    kit.add(mat, grade(1, 5, (u, v, p) => {
      p.set(sx * (0.008 + v * 0.03) * s + (u - 0.5) * 0.022 * s, yn - v * 0.13 * s, zB - 0.008 * s - v * 0.03 * s - Math.sin(v * 3) * 0.01 * s);
    }));
}

/**
 * Capuz/máscara de pano (shinobi, sohei, bandido): pano em volta da cabeça com dobras, pico caído
 * atrás e o pescoço; fenda dos olhos ou o rosto aberto. A parte que cai nos ombros é o `manto` (peito).
 */
function capuz(kit, M, o) {
  const s = M.s;
  const B = baseCabeca(M);
  const folga = (o.folga ?? 0.012) * s;
  const rx = Math.max(B.rx, M.rosto.rx + 0.008 * s) + folga;
  const zF = Math.max(B.zF, M.rosto.zF + 0.006 * s) + folga;
  const zB = B.zB - folga - (o.atras ?? 0.01) * s;
  const cz = (zF + zB) / 2, rz = (zF - zB) / 2;
  const top = B.top + folga * 0.7;
  const cy = M.cab.y + 0.045 * s;
  const ry = top - cy;
  const eyeY = M.cab.y + (o.olhos ?? 0.045) * s;
  const fenda = (o.fenda ?? 0.026) * s;
  const pico = o.pico ?? 0.6;
  const dobras = o.dobras ?? 1;
  const nzc = M.neck.z + 0.012 * s;
  const S = (th, ph, p) => {
    const a = ph * Math.PI * 0.84;
    let r = Math.sin(a);
    const y = cy + Math.cos(a) * ry;
    // pescoço: abaixo do queixo o pano fecha num tubo em volta do pescoço
    const pesc = sstep(0.58, 1, ph);
    const back = Math.max(0, -Math.cos(th));
    // pico caído atrás (pano solto) e dobras irregulares
    const bump = pico * Math.exp(-Math.pow((ph - 0.32) / 0.16, 2)) * back * back;
    // dobras: sulcos que descem do alto, mais fundos embaixo; vincos finos cruzados
    const dob = 1 + dobras * (0.055 * Math.pow(Math.abs(Math.sin(th * 4.5 + ph * 2.2)), 3) - 0.02 + 0.022 * Math.sin(th * 11 - ph * 9 + 1.3) + 0.012 * Math.sin(th * 17 + ph * 13)) * sstep(0.1, 0.75, ph);
    const hx = rx * r * dob + bump * 0.012 * s, hz = rz * r * dob + bump * 0.035 * s;
    const nx = 0.072 * s * dob, nz = 0.078 * s * dob;
    let x = Math.sin(th) * lerp(hx, nx, pesc);
    let z = lerp(cz, nzc, pesc) + Math.cos(th) * lerp(hz, nz, pesc);
    const yy = y - pesc * 0.06 * s + bump * 0.012 * s;
    // rosto (nariz, queixo, barba) não atravessa o pano: abaixo da testa, na frente, fica por fora do contorno real
    if (Math.cos(th) > -0.2 && yy < M.cab.y + 0.06 * s && yy > M.cab.y - 0.16 * s) {
      const k = Math.round(ph * 200);
      let R = rosto.get(k);
      if (!R) rosto.set(k, (R = contornoCab(M, yy, 32, cz, 0.01)));
      const rr = Math.hypot(x, z - cz), rmin = R(th) + folga * 0.8 + 0.004 * s;
      if (rr < rmin) {
        x *= rmin / rr;
        z = cz + (z - cz) * (rmin / rr);
      }
    }
    p.set(x, yy, z);
  };
  const rosto = new Map();
  const p = V();
  const aberto = !!o.rostoAberto;
  const nu = 48, nv = 24;
  const pos = [], idx = [], uvs = [];
  const yTopOpen = aberto ? eyeY + (o.testa ?? 0.042) * s : eyeY + fenda * 0.55;
  const yBotOpen = aberto ? M.cab.y - 0.08 * s : eyeY - fenda * 0.45;
  const halfOpen = aberto ? 0.82 : 0.78;
  const keep = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const th = (i / nu - 0.5) * Math.PI * 2 + Math.PI; // costura atrás
      S(th, j / nv, p);
      pos.push(p.x, p.y, p.z);
      uvs.push(i / nu, j / nv);
      const tw = Math.atan2(Math.sin(th), Math.cos(th));
      // abertura do rosto em elipse (cantos arredondados)
      const ey = (p.y - (yTopOpen + yBotOpen) / 2) / ((yTopOpen - yBotOpen) / 2);
      const ex = tw / halfOpen;
      keep.push(!(aberto ? ex * ex + ey * ey * ey * ey < 1 : Math.abs(tw) < halfOpen && Math.abs(ey) < 1));
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      const n = keep[a] + keep[b] + keep[c] + keep[d];
      if (n === 4) idx.push(a, b, c, b, d, c);
      else if (n === 3) {
        const q = [a, b, d, c].filter((x) => keep[x]);
        idx.push(q[0], q[1], q[2]);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  kit.add(o.mat, g);
  // faixa que amarra o pano na testa
  if (o.faixa) {
    const y = yTopOpen + 0.016 * s;
    const a = Math.acos(clamp((y - cy) / ry, -1, 1));
    const r = Math.sin(a);
    kit.add(o.faixa, grade(28, 1, (u, v, q) => {
      const th = u * Math.PI * 2;
      q.set(Math.sin(th) * (rx * r + 0.005 * s), y + (v - 0.5) * 0.02 * s - (1 - Math.cos(th)) * 0.006 * s, cz + Math.cos(th) * (rz * r + 0.005 * s));
    }));
  }
  return { cz, rz, rx, cy, ry, top, eyeY };
}

/**
 * Manto curto preso ao peito: cai do pescoço sobre os ombros (capuz do sohei/bandido, gola do
 * shinobi, mino de palha). `comp` = comprimento atrás; `rasgado` = barra irregular.
 */
function manto(kit, M, o = {}) {
  const s = M.s;
  const y0 = M.neck.y + (o.topo ?? 0.04) * s;
  const comp = (o.comp ?? 0.16) * s;
  const folga = (o.folga ?? 0.022) * s;
  const ini = (o.inicio ?? 0) * s; // começa mais abaixo no caminho (camadas do mino)
  const nu = o.nu ?? 44, nv = o.nv ?? 6;
  const rasg = o.rasgado ?? 0;
  const ab = o.abertoFrente ?? 0; // fenda na frente (rad)
  const r0 = (o.gola ?? 0.068) * s;
  const cache = new Map();
  kit.add(o.mat ?? "panoCinza", grade(nu, nv, (u, v, p) => {
    const th = ab + (u - 0.5) * (Math.PI * 2 - ab * 2) + Math.PI;
    let c = cache.get(u);
    if (!c) cache.set(u, (c = caminhoManto(M, th, folga, y0, r0)));
    const cs = Math.cos(th);
    const front = Math.max(0, cs);
    let len = comp * (1 - 0.35 * front) * (cs > 0 ? o.frente ?? 1 : o.costas ?? 1) * lerp(o.lados ?? 1, 1, Math.abs(cs));
    if (rasg) len *= 1 - rasg * 0.28 * hash((Math.round(u * nu) % nu) * 2.3 + (o.seed ?? 0)) * sstep(0.6, 1, v);
    const q = c.em(ini + v * len);
    const dob = (o.dobras ?? 0.6) * 0.012 * s * Math.sin(th * 9 + (o.seed ?? 0)) * sstep(0, 0.5, (ini + v * len) / (comp + ini));
    const r = q.r + dob + (o.inflar ?? 0) * s * v;
    p.set(Math.sin(th) * r, q.y, M.neck.z + cs * r);
  }));
}

/**
 * Perfil (r, y) de um pano caído do pescoço numa direção θ (em volta do pescoço): o fecho convexo
 * superior dos pontos do corpo (ombros, peito, braços) mais a folga, e depois cai na vertical.
 * Devolve em(sArco) → {r, y}.
 */
function caminhoManto(M, th, folga, y0, r0) {
  const s = M.s;
  const pts = M.ptsOmbro;
  const nb = 30, rmax = 0.36 * s;
  const top = new Array(nb).fill(-Infinity);
  const cz = M.neck.z;
  for (let i = 0; i < pts.length; i += 3) {
    const x = pts[i], y = pts[i + 1], z = pts[i + 2] - cz;
    const r = Math.hypot(x, z);
    if (r <= r0 || r >= rmax) continue;
    if (y > y0 + 0.12 * s || (y > y0 && r < 0.12 * s)) continue; // cabeça
    let d = Math.atan2(x, z) - th;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > 0.2) continue;
    const b = Math.floor((r / rmax) * nb);
    if (y > top[b]) top[b] = y;
  }
  const path = [[r0, y0]];
  let cr = r0, cy = y0;
  for (;;) {
    let best = -1, bs = -Infinity;
    for (let b = 0; b < nb; b++) {
      if (top[b] === -Infinity) continue;
      const r = ((b + 0.5) / nb) * rmax + folga;
      if (r <= cr + 1e-4) continue;
      const sl = (top[b] + folga - cy) / (r - cr);
      if (sl >= bs) {
        bs = sl;
        best = b;
      }
    }
    if (best < 0) break;
    cr = ((best + 0.5) / nb) * rmax + folga;
    cy = top[best] + folga;
    path.push([cr, cy]);
  }
  if (path.length === 1) path.push([r0 + 0.08 * s, y0 - 0.04 * s]);
  // cai na vertical
  const [lr, ly] = path[path.length - 1];
  path.push([lr + 0.01 * s, ly - 2 * s]);
  const acc = [0];
  for (let i = 1; i < path.length; i++) acc.push(acc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return {
    em(sa) {
      let i = 1;
      while (i < path.length - 1 && acc[i] < sa) i++;
      const t = clamp((sa - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]), 0, 1);
      return { r: lerp(path[i - 1][0], path[i][0], t), y: lerp(path[i - 1][1], path[i][1], t) };
    },
  };
}

/** kabuto: hachi com gomos (suji), tehen, mabizashi, fukigaeshi, shikoro em lames e o maedate */
function kabuto(kit, M, o = {}) {
  const s = M.s;
  const B = baseCabeca(M);
  const rx = clamp(B.rx + 0.014 * s, 0.112 * s, 0.135 * s);
  const rz = clamp(B.rz + 0.012 * s, 0.125 * s, 0.15 * s);
  const cz = B.cz + 0.004 * s;
  const yBase = M.cab.y + 0.072 * s; // borda do hachi (logo acima das sobrancelhas)
  const H = clamp(B.top - yBase + 0.03 * s, 0.13 * s, 0.17 * s);
  const ridges = o.gomos ?? 20;
  const mat = o.mat ?? "ferro";
  const metal = o.metal ?? "ouro";
  // suji-bachi: gomos rebitados, a crista de cada placa bem marcada
  const hachi = grade(ridges * 6, 10, (u, v, p) => {
    const th = u * Math.PI * 2;
    const a = v * Math.PI * 0.5;
    const f = fract(u * ridges);
    const rib = 1 + 0.03 * sstep(0.62, 0.95, f) * (1 - sstep(0.95, 1, f)) * (1 - v * 0.7) - 0.006 * Math.sin(f * Math.PI) * (1 - v);
    const r = Math.cos(a) * rib;
    p.set(Math.sin(th) * rx * r, yBase + Math.sin(a) * H * (1 - 0.06 * (1 - Math.cos(a))), cz + Math.cos(th) * rz * r);
  });
  kit.add(mat, hachi);
  // shinodare: três frisos dourados descendo do tehen na frente
  for (const d of [-0.22, 0, 0.22]) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = (0.25 + (i / 8) * 0.68) * Math.PI * 0.5;
      const th = d * (1 - i / 10);
      const r = Math.cos(a) * 1.012;
      pts.push(V(Math.sin(th) * rx * r, yBase + Math.sin(a) * H * (1 - 0.06 * (1 - Math.cos(a))), cz + Math.cos(th) * rz * r));
    }
    pts.reverse();
    kit.add(metal, tubo(pts, 0.0028 * s, 3, 10));
  }
  kit.add(metal, new T.TorusGeometry(0.014 * s, 0.004 * s, 4, 10).rotateX(Math.PI / 2).translate(0, yBase + H + 0.001 * s, cz));
  kit.add(mat, new T.CylinderGeometry(rx * 1.015, rx * 1.03, 0.022 * s, 32, 1, true).scale(1, 1, rz / rx).translate(0, yBase + 0.008 * s, cz));
  // mabizashi: viseira curva na frente
  kit.add(mat, grade(14, 2, (u, v, p) => {
    const th = (u - 0.5) * Math.PI * 0.95;
    const r = 1.02 + v * 0.2;
    p.set(Math.sin(th) * rx * r, yBase + 0.004 * s - v * 0.014 * s, cz + Math.cos(th) * rz * r);
  }));
  // shikoro: lames em leque atrás e dos lados (aberto na frente), com amarração
  const fileiras = o.shikoro ?? 4;
  const ySh = yBase + 0.012 * s;
  const largo = o.largo ?? 1;
  const thA = 0.4 * Math.PI;
  const shR = (j, v) => 1.04 + (j + v) * 0.085 * largo;
  const yL = (j, v) => ySh - (j + v) * 0.036 * s - 0.004 * s * j;
  const shP = (th, j, v, extra, p) => {
    const r = shR(j, v) + extra;
    p.set(Math.sin(th) * rx * r, yL(j, v), cz + Math.cos(th) * rz * r);
  };
  const arco = (Math.PI * 2 - thA * 2) * (rx + rz) * 0.5 * 1.2;
  for (let j = 0; j < fileiras; j++) {
    kit.add(o.odoshi ?? "odoshi", grade(30, 2, (u, v, p) => shP(thA + u * (Math.PI * 2 - thA * 2), j, v, 0, p), arco / (0.09 * s), 1));
    kit.add(o.bordaMat ?? mat, grade(30, 1, (u, v, p) => {
      shP(thA + u * (Math.PI * 2 - thA * 2), j, 1, 0.004, p);
      p.y += v * 0.008 * s;
    }));
  }
  // fukigaeshi: abas que viram para fora dos lados do rosto
  // (a lame de cima do shikoro dobrada para trás na frente, como uma orelha)
  for (const sx of [-1, 1]) {
    const fk = (u, v, extra, p) => {
      const th = sx * (thA - 0.02 + u * 0.5);
      const r = 1.08 + (1 - u) * 0.3 + extra;
      const alt = 0.07 * s * (1 - 0.35 * u * u);
      p.set(Math.sin(th) * rx * r, ySh + 0.006 * s - v * alt, cz + Math.cos(th) * rz * r);
    };
    kit.add(mat, grade(6, 3, (u, v, p) => fk(u, v, 0, p)));
    // fukurin: borda dourada
    const ed = [];
    for (let i = 0; i <= 6; i++) {
      const p = V();
      fk(i / 6, 1, 0.01, p);
      ed.push(p);
    }
    const e2 = [];
    for (let i = 0; i <= 4; i++) {
      const p = V();
      fk(0, i / 4, 0.01, p);
      e2.push(p);
    }
    kit.add(metal, tubo(ed, 0.0028 * s, 3, 8));
    kit.add(metal, tubo(e2, 0.0028 * s, 3, 6));
    const pm = V();
    fk(0.2, 0.45, 0.02, pm);
    kit.add(metal, new T.SphereGeometry(0.009 * s, 6, 4).translate(pm.x, pm.y, pm.z));
  }
  // maedate (crista dourada na frente)
  const yM = yBase + 0.03 * s, zM = cz + rz * 0.97;
  if (o.maedate === "lua") {
    // meia-lua (mikazuki) fina, pontas para cima
    const sh = new T.Shape();
    const R1 = 0.09 * s, R2 = 0.078 * s;
    sh.absarc(0, 0.09 * s, R1, Math.PI * 1.12, Math.PI * 1.88, false);
    sh.absarc(0, 0.105 * s, R2, Math.PI * 1.88, Math.PI * 1.12, true);
    const g = new T.ExtrudeGeometry(sh, { depth: 0.004 * s, bevelEnabled: false, curveSegments: 12 });
    g.rotateX(-0.25).translate(0, yM + 0.005 * s, zM + 0.012 * s);
    kit.add(metal, g);
    kit.add(metal, caixa(0.016 * s, 0.03 * s, 0.01 * s, 0, yM + 0.005 * s, zM + 0.006 * s));
  } else if (o.maedate === "kuwagata") {
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        pts.push(V(sx * (0.014 + t * 0.15 + Math.sin(t * Math.PI) * 0.04) * s, yM + (0.01 + t * 0.25 + Math.sin(t * 1.4) * 0.02) * s, zM + (0.02 + t * 0.035 - t * t * 0.08) * s));
      }
      const c = new T.CatmullRomCurve3(pts);
      const g = new T.TubeGeometry(c, 20, 1, 5, false);
      const p = g.getAttribute("position"), uv = g.getAttribute("uv");
      const q = V();
      for (let i = 0; i < p.count; i++) {
        const t = uv.getX(i);
        c.getPointAt(t, q);
        const w = (0.018 - t * 0.012) * s;
        p.setXYZ(i, q.x + (p.getX(i) - q.x) * w, q.y + (p.getY(i) - q.y) * w, q.z + (p.getZ(i) - q.z) * w * 0.25);
      }
      g.computeVertexNormals();
      kit.add(metal, g);
    }
    kit.add(metal, new T.CylinderGeometry(0.032 * s, 0.032 * s, 0.01 * s, 14).rotateX(Math.PI / 2).translate(0, yM + 0.02 * s, zM + 0.012 * s));
    kit.add("monDourado", new T.CircleGeometry(0.027 * s, 14).translate(0, yM + 0.02 * s, zM + 0.0175 * s));
  }
  return { yBase, rx, rz, cz };
}

/** menpō: máscara de ferro do nariz ao queixo, com bigode e yodarekake (protetor da garganta) */
function menpo(kit, M, o = {}) {
  const s = M.s;
  const B = baseCabeca(M);
  const mat = o.mat ?? "ferro";
  const zF = Math.max(M.rosto.zF, M.cab.z + 0.12 * s) + 0.012 * s;
  const rx = clamp(Math.max(M.rosto.rx, 0.07 * s) + 0.012 * s, 0.085 * s, 0.12 * s);
  const cz = B.cz;
  const rz = zF - cz;
  const yTop = M.cab.y + 0.035 * s;
  const yBot = M.cab.y - 0.085 * s;
  const span = 0.62 * Math.PI;
  kit.add(mat, grade(18, 8, (u, v, p) => {
    const th = (u - 0.5) * span * 2;
    const y = lerp(yBot, yTop, v);
    const k = 0.78 + 0.22 * sstep(0, 0.5, v) + 0.05 * Math.exp(-Math.pow((v - 0.55) * 4, 2)) * Math.abs(Math.sin(th * 1.6));
    const flat = Math.pow(Math.abs(Math.cos(th)), 0.75);
    p.set(Math.sin(th) * rx * k, y, cz + Math.sign(Math.cos(th)) * flat * rz * k);
  }));
  // nariz
  const yN = M.cab.y + 0.02 * s;
  kit.add(mat, new T.ConeGeometry(0.018 * s, 0.05 * s, 4).rotateX(-0.25).scale(1, 1, 0.9).translate(0, yN, zF + 0.008 * s));
  // boca e bigode de pelo
  kit.add("couroEscuro", caixa(0.045 * s, 0.006 * s, 0.006 * s, 0, M.cab.y - 0.025 * s, zF - 0.002 * s));
  kit.add("cabelo", tubo([V(-0.045 * s, M.cab.y - 0.03 * s, zF - 0.014 * s), V(-0.02 * s, M.cab.y - 0.008 * s, zF + 0.002 * s), V(0.02 * s, M.cab.y - 0.008 * s, zF + 0.002 * s), V(0.045 * s, M.cab.y - 0.03 * s, zF - 0.014 * s)], 0.006 * s, 5, 14));
  // yodarekake: três lames penduradas sob o queixo
  for (let j = 0; j < 3; j++) {
    const lp = (th, v, extra, p) => {
      const r = 0.95 + (j + v) * 0.05 + extra;
      p.set(Math.sin(th) * rx * r, yBot - 0.005 * s - (j + v) * 0.026 * s, cz + Math.cos(th) * rz * 0.9 * r - (j + v) * 0.012 * s);
    };
    kit.add(mat, grade(14, 1, (u, v, p) => lp((u - 0.5) * Math.PI * 1.1, v, 0, p)));
    for (let i = 0; i < 6; i++) {
      const th = ((i + 0.5) / 6 - 0.5) * Math.PI * 1.1;
      kit.add(o.odoshi ?? "odoshi", grade(1, 1, (u, v, p) => lp(th + (u - 0.5) * 0.07, v, 0.025, p)));
    }
  }
}

/** coque/cabelo preso (mestre): calota de cabelo, coque no alto, mechas e barba longa */
function cabeloPreso(kit, M, mat) {
  const s = M.s;
  const B = baseCabeca(M, 0.02 * s);
  const top = Math.min(B.top, M.cab.y + 0.2 * s);
  kit.add(mat, new T.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(B.rx * 0.98, top - M.cab.y - 0.05 * s, B.rz * 0.98).translate(0, M.cab.y + 0.055 * s, B.cz));
  kit.add(mat, new T.SphereGeometry(0.03 * s, 10, 6).scale(1, 0.8, 1.2).translate(0, top + 0.012 * s, B.cz - 0.03 * s));
  kit.add(mat, new T.CylinderGeometry(0.012 * s, 0.016 * s, 0.07 * s, 8).rotateX(-1.1).translate(0, top + 0.028 * s, B.cz));
  kit.add(mat, new T.TorusGeometry(0.017 * s, 0.004 * s, 4, 10).rotateX(Math.PI / 2 - 1.1).translate(0, top + 0.018 * s, B.cz - 0.018 * s));
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.03 * s;
    const pts = [V(x, M.cab.y + 0.1 * s, B.zB + 0.01 * s), V(x * 1.2, M.cab.y + 0.02 * s, B.zB - 0.01 * s), V(x * 1.4 + 0.01 * s * Math.sin(i * 2), M.cab.y - 0.07 * s - hash(i) * 0.05 * s, B.zB - 0.004 * s)];
    kit.add(mat, tubo(pts, 0.004 * s, 3, 8));
  }
  kit.add(mat, new T.ConeGeometry(0.03 * s, 0.13 * s, 6).rotateX(Math.PI + 0.25).translate(0, M.cab.y - 0.12 * s, M.rosto.zF - 0.025 * s));
}

// ============================================================================ peças: tronco
/**
 * Superfície do dō (couraça) idealizada sobre as medidas do tronco: S(θ, t, extra, out) com θ = 0 na
 * frente (+X = esquerda do personagem) e t = 0 na base … 1 na borda de cima.
 */
function superficieDo(M, o = {}) {
  const s = M.s;
  const Tr = M.tronco;
  const folga = (o.folga ?? 0.018) * s;
  const yB = M.spineLow.y - 0.015 * s;
  const yF = M.neck.y - 0.075 * s;
  const yS = M.uaL.y - 0.165 * s;
  const yBk = M.neck.y - 0.045 * s;
  const zF = Tr.zF + folga, zB = Tr.zB - folga;
  const zc = (zF + zB) / 2, d = (zF - zB) / 2;
  const wC = Tr.wC + folga, wW = Math.max(Tr.wW + folga, wC * 0.88);
  const yTop = (th) => {
    const c = Math.cos(th);
    return c > 0 ? lerp(yS, yF, sstep(0.15, 0.85, c)) : lerp(yS, yBk, Math.pow(-c, 1.3));
  };
  const lames = o.lames ?? 0;
  const yLames = yS - 0.01 * s;
  const S = (th, t, extra, p) => {
    const y = yB + t * (yTop(th) - yB);
    const k = sstep(yB + 0.06 * s, M.chest.y, y);
    let w = lerp(wW, wC, k) + (o.saia ?? 0.012) * s * Math.pow(Math.max(0, 1 - t), 2);
    let dd = d * (0.94 + 0.06 * k) + 0.008 * s * Math.pow(Math.max(0, 1 - t), 2);
    if (y > yS) w *= 1 - 0.32 * sstep(yS, yF, y); // ombros: fecha para o pescoço
    if (lames && y < yLames && y > yB) {
      const f = fract(((y - yB) / (yLames - yB)) * lames);
      const st = 0.0065 * s * (1 - f);
      w += st;
      dd += st;
    }
    w += extra;
    dd += extra;
    const sn = Math.sin(th), cs = Math.cos(th);
    const cx = Math.sign(sn) * Math.pow(Math.abs(sn), 0.85);
    const cz = Math.sign(cs) * Math.pow(Math.abs(cs), 0.8);
    p.set(cx * w, y, zc + cz * dd);
  };
  // ponto da superfície numa altura y (não t)
  const Sy = (th, y, extra, p) => {
    S(th, (y - yB) / (yTop(th) - yB), extra, p);
    p.y = y;
  };
  return { S, Sy, yB, yF, yS, yBk, yLames, zc, d, wW, wC, zF, zB, lames, yTop };
}

/** dō: casca, bordas, ombreiras (watagami), lames com rebites ou amarração */
function couraca(kit, M, o = {}) {
  const s = M.s;
  const D = superficieDo(M, o);
  const mat = o.mat ?? "laca";
  const nu = 40, nv = Math.max(10, (o.lames ?? 0) * 3 + 6);
  kit.add(mat, grade(nu, nv, (u, v, p) => D.S((u - 0.5) * Math.PI * 2, v, 0, p)));
  const contorno = (t, extra) => {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const p = V();
      D.S((i / 40 - 0.5) * Math.PI * 2, t, extra, p);
      pts.push(p);
    }
    return pts;
  };
  kit.add(o.borda ?? "couroEscuro", tubo(contorno(1, 0.002 * s), 0.007 * s, 4, 80));
  kit.add(o.borda ?? "couroEscuro", tubo(contorno(0, 0.001 * s), 0.006 * s, 4, 80));
  // watagami: alças dos ombros (das costas para o peito)
  for (const sx of [-1, 1]) {
    const pts = [V(sx * D.wC * 0.5, D.yBk - 0.005 * s, D.zB + 0.012 * s), V(sx * D.wC * 0.58, M.neck.y + 0.005 * s, D.zc - 0.05 * s), V(sx * D.wC * 0.58, M.neck.y - 0.005 * s, D.zc + 0.04 * s), V(sx * D.wC * 0.47, D.yF - 0.008 * s, D.zF - 0.03 * s)];
    kit.add(o.borda ?? "couroEscuro", tubo(pts, 0.011 * s, 5, 16));
  }
  if (o.lames) {
    const n = o.lames;
    const circ = 2 * Math.PI * (D.wW + D.d) * 0.5;
    if (o.amarracao) {
      // kebiki odoshi: as lames de baixo cobertas de cordões, com a borda laqueada de cada lame aparecendo
      kit.add(o.odoshi ?? "odoshi", grade(48, n * 3, (u, v, p) => D.Sy((u - 0.5) * Math.PI * 2, lerp(D.yB + 0.004 * s, D.yLames, v), 0.0035 * s, p), circ / 0.09, n));
      for (let j = 0; j <= n; j++) {
        const yj = D.yB + (j / n) * (D.yLames - D.yB);
        kit.add(o.lameBorda ?? mat, grade(48, 1, (u, v, p) => D.Sy((u - 0.5) * Math.PI * 2, yj - 0.004 * s + v * 0.009 * s, 0.0055 * s, p)));
      }
    } else {
      for (let j = 1; j <= n; j++) {
        const yj = D.yB + (j / n) * (D.yLames - D.yB);
        kit.add(o.lameBorda ?? "couroEscuro", grade(48, 1, (u, v, p) => D.Sy((u - 0.5) * Math.PI * 2, yj - 0.006 * s + v * 0.006 * s, 0.0075 * s, p)));
      }
      for (let j = 0; j < n; j++) {
        const yj = D.yB + ((j + 0.5) / n) * (D.yLames - D.yB);
        const hj = (D.yLames - D.yB) / n;
        for (let i = 0; i < 18; i++) {
          const th = ((i + 0.5) / 18 - 0.5) * Math.PI * 2;
          const p = V();
          D.Sy(th, yj - hj * 0.3, 0.004 * s, p);
          kit.add(o.rebite ?? "ferroGasto", new T.OctahedronGeometry(0.0045 * s, 0).translate(p.x, p.y, p.z));
        }
      }
    }
  }
  // friso dourado na placa do peito (munaita)
  if (o.friso) {
    const fr = [];
    for (let i = 0; i <= 24; i++) {
      const p = V();
      D.Sy((i / 24 - 0.5) * Math.PI * 1.1, D.yLames + 0.008 * s, 0.003 * s, p);
      fr.push(p);
    }
    kit.add(o.friso, tubo(fr, 0.0045 * s, 4, 40));
  }
  return D;
}

/** kusazuri: placas da saia penduradas da cintura; cada uma vai a um osso (coxas ou quadril) */
function kusazuri(kitDe, M, D, o = {}) {
  const s = M.s;
  const n = o.n ?? 6;
  const rows = o.rows ?? 4;
  const L = (o.comp ?? 0.27) * s;
  const yT = D.yB + 0.025 * s;
  const mat = o.mat ?? "laca";
  const gap = 0.05;
  for (let k = 0; k < n; k++) {
    const thC = ((k + 0.5) / n) * Math.PI * 2 - Math.PI;
    const th0 = thC - Math.PI / n + gap, th1 = thC + Math.PI / n - gap;
    const sn = Math.sin(thC), cs = Math.cos(thC);
    const bone = cs < -0.45 ? "hips" : sn > 0 ? "thigh_L" : "thigh_R";
    const kit = kitDe(bone);
    const W0 = D.wW + 0.02 * s, Z0 = D.d + 0.02 * s;
    const Sk = (th, yy, extra, p) => {
      const t = clamp((yT - yy) / L, 0, 1);
      const fl = 1 + t * 0.2;
      const r = Math.floor(t * rows - 1e-6);
      const st = clamp(r, 0, rows - 1) * 0.0045 * s + (t * rows - r) * 0.008 * s;
      p.set(Math.sin(th) * (W0 * fl + st + extra), yy, D.zc + Math.cos(th) * (Z0 * fl + st + extra));
    };
    const hang = 0.035 * s;
    const larg = (th1 - th0) * (W0 + Z0) * 0.5 * 1.1;
    const yRow = (r) => yT - hang - (r / rows) * (L - hang);
    if (o.kebiki) {
      // placa toda coberta de cordões (kebiki), bordas das lames laqueadas e o hishinui em X embaixo
      kit.add(o.odoshi ?? "odoshi", grade(8, rows * 3, (u, v, p) => Sk(lerp(th0, th1, u), yT - hang - v * (L - hang), 0, p), larg / 0.09, rows));
      for (let r = 1; r <= rows; r++)
        kit.add(o.lameBorda ?? mat, grade(8, 1, (u, v, p) => Sk(lerp(th0, th1, u), yRow(r) - 0.003 * s + v * 0.009 * s, 0.002 * s, p)));
      const nx = Math.max(2, Math.round(larg / (0.032 * s)));
      const y0 = yRow(rows) + 0.012 * s, y1 = yRow(rows - 1) - 0.012 * s;
      for (let i = 0; i < nx; i++) {
        const a0 = lerp(th0, th1, (i + 0.2) / nx), a1 = lerp(th0, th1, (i + 0.8) / nx);
        for (const [ta, tb] of [[a0, a1], [a1, a0]])
          kit.add(o.hishinui ?? "odoshiVermelho:#7a2620", grade(1, 1, (u, v, p) => Sk(lerp(ta, tb, v) + (u - 0.5) * 0.012, lerp(y0, y1, v), 0.003 * s, p)));
      }
    } else {
      // sugake: placas laqueadas com pares de cordões espaçados
      kit.add(mat, grade(8, rows * 3, (u, v, p) => Sk(lerp(th0, th1, u), yT - hang - v * (L - hang), 0, p)));
      for (let r = 1; r <= rows; r++)
        kit.add(o.borda ?? "ferroGasto", grade(8, 1, (u, v, p) => Sk(lerp(th0, th1, u), yRow(r) - 0.003 * s + v * 0.008 * s, 0.0018 * s, p)));
      for (const f of [0.25, 0.75])
        for (const df of [-0.025, 0.025]) {
          const th = lerp(th0, th1, f) + df * (th1 - th0) * 0.5;
          kit.add(o.odoshi ?? "odoshi", grade(1, 6, (u, v, p) => Sk(th + (u - 0.5) * 0.02, yT - v * L * 0.98, 0.004 * s, p), 0.15, 4));
        }
    }
  }
}

/** sode: placa de ombro em lames, presa ao osso do braço (acompanha o braço) */
function sode(kit, M, lado, o = {}) {
  const s = M.s;
  const sx = lado === "L" ? 1 : -1;
  const ua = lado === "L" ? M.uaL : M.uaR;
  const fa = lado === "L" ? M.faL : M.faR;
  const dir = fa.clone().sub(ua).normalize();
  const rows = o.rows ?? 6;
  const L = (o.comp ?? 0.24) * s;
  const W = (o.larg ?? 0.19) * s;
  // encostada no lado de fora do braço (mede o braço do modelo)
  const R = M.bracoR[lado] + (o.folga ?? 0.022) * s;
  const mat = o.mat ?? "laca";
  // referencial local: eixo do braço = −Y; "para fora" = perpendicular ao braço, no plano do braço com X
  const fora = V(sx, 0, 0).addScaledVector(dir, -dir.x * sx).normalize();
  const fr = V().crossVectors(fora, dir).multiplyScalar(-sx); // frente
  const m4 = new T.Matrix4().makeBasis(fora.clone().multiplyScalar(sx), dir.clone().negate(), fr.clone().multiplyScalar(sx));
  m4.setPosition(ua.clone().addScaledVector(dir, -0.04 * s));
  const span = W / R;
  const Sd = (u, yy, extra, p) => {
    const t = clamp(-yy / L, 0, 1);
    const r = Math.floor(t * rows - 1e-6);
    const st = clamp(r, 0, rows - 1) * 0.003 * s + (t * rows - r) * 0.005 * s;
    const th = (u - 0.5) * span;
    const rr = R + st + extra + t * 0.025 * s;
    p.set(sx * Math.cos(th) * rr, yy, Math.sin(th) * rr);
  };
  const yRow = (r) => 0.02 * s - (r / rows) * (L + 0.02 * s);
  if (o.kebiki ?? true) {
    kit.add(o.odoshi ?? "odoshi", grade(8, rows * 3, (u, v, p) => Sd(u, 0.02 * s - v * (L + 0.02 * s), 0, p), W / (0.09 * s), rows), m4);
    for (let r = 1; r <= rows; r++) kit.add(o.lameBorda ?? mat, grade(8, 1, (u, v, p) => Sd(u, yRow(r) - 0.003 * s + v * 0.009 * s, 0.002 * s, p)), m4.clone());
    // kanmuri-ita: a placa de cima, laqueada, com friso
    kit.add(mat, grade(8, 2, (u, v, p) => Sd(u, 0.035 * s - v * 0.025 * s, 0.001 * s, p)), m4.clone());
    kit.add(o.borda ?? "couroEscuro", grade(8, 1, (u, v, p) => Sd(u, 0.035 * s - v * 0.006 * s, 0.003 * s, p)), m4.clone());
  } else {
    kit.add(mat, grade(8, rows * 3, (u, v, p) => Sd(u, 0.03 * s - v * (L + 0.03 * s), 0, p)), m4);
    for (let r = 1; r <= rows; r++) kit.add(o.borda ?? "ferroGasto", grade(8, 1, (u, v, p) => Sd(u, yRow(r) + v * 0.006 * s, 0.0015 * s, p)), m4.clone());
    for (const f of [0.3, 0.7]) kit.add(o.odoshi ?? "odoshi", grade(1, 6, (u, v, p) => Sd(f + (u - 0.5) * 0.05, 0.02 * s - v * (L + 0.02 * s), 0.0035 * s, p), 0.2, 4), m4.clone());
  }
}

/** forma da cintura (para faixas, cintos) */
function cintura(M, folga) {
  const s = M.s;
  const Tr = M.tronco;
  const zF = Tr.zF + folga * s, zB = Tr.zB - folga * s;
  const zc = (zF + zB) / 2, d = (zF - zB) / 2;
  const w = Math.max(Tr.wW, Tr.wH * 0.92) + folga * s;
  const at = (th, y, p) => {
    const sn = Math.sin(th), cs = Math.cos(th);
    return p.set(Math.sign(sn) * Math.pow(Math.abs(sn), 0.85) * w, y, zc + Math.sign(cs) * Math.pow(Math.abs(cs), 0.8) * d);
  };
  return { zF, zB, zc, d, w, at };
}

/** cintura real (contorno polar dos pontos do tronco, o maior entre as alturas da faixa) */
function cinturaReal(M, y, h, folga) {
  const s = M.s;
  const zc = (M.tronco.zF + M.tronco.zB) / 2;
  const Rs = [-0.5, 0, 0.5].map((k) => contornoCab(M, y + k * h, 32, zc, Math.max(0.012, h * 0.3 / s), M.ptsTronco));
  const R = (th) => Math.max(...Rs.map((f) => f(th))) + folga * s;
  return {
    zc,
    R,
    zF: zc + R(0),
    at: (th, yy, p) => p.set(Math.sin(th) * R(th), yy, zc + Math.cos(th) * R(th)),
  };
}

/** faixa (obi) na cintura: pano largo com nó na frente */
function obi(kit, M, mat, o = {}) {
  const s = M.s;
  const y = o.y ?? M.spineLow.y + 0.02 * s;
  const h = (o.alt ?? 0.07) * s;
  const C = cinturaReal(M, y, h, o.folga ?? 0.012);
  kit.add(mat, grade(32, 2, (u, v, p) => {
    const th = u * Math.PI * 2;
    C.at(th, y + (v - 0.5) * h + 0.004 * s * Math.sin(th * 3), p);
  }));
  if (o.no !== false) {
    const nx = 0.06 * s, nz = C.zF + 0.01 * s;
    kit.add(mat, new T.SphereGeometry(0.024 * s, 7, 5).scale(1.2, 0.8, 0.7).translate(nx, y, nz - 0.006 * s));
    for (const k of [0, 1]) {
      const pts = [V(nx, y, nz), V(nx + (0.02 + k * 0.03) * s, y - 0.08 * s, nz + 0.008 * s), V(nx + (0.015 + k * 0.045) * s, y - (0.16 + k * 0.04) * s, nz)];
      kit.add(mat, tubo(pts, 0.012 * s, 4, 8));
    }
  }
  return C;
}

/** cinto de corda torcida com o nó caindo na frente */
function cintoCorda(kit, M, mat = "corda", o = {}) {
  const s = M.s;
  const y = M.spineLow.y + (o.dy ?? 0.0) * s;
  const C = cinturaReal(M, y, 0.04 * s, 0.014);
  for (const dy of [0.012, -0.014]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const th = (i / 24) * Math.PI * 2;
      pts.push(C.at(th, y + dy * s + 0.006 * s * Math.sin(th * 2), V()));
    }
    kit.add(mat, cordaTorcida(pts, 0.009 * s, 40));
  }
  const nx = -0.05 * s;
  kit.add(mat, new T.SphereGeometry(0.018 * s, 6, 5).translate(nx, y, C.zF + 0.006 * s));
  for (const k of [0, 1]) kit.add(mat, cordaTorcida([V(nx, y, C.zF + 0.01 * s), V(nx + (k ? 0.02 : -0.01) * s, y - 0.1 * s, C.zF + 0.018 * s), V(nx + (k ? 0.03 : -0.015) * s, y - (0.2 + k * 0.05) * s, C.zF + 0.012 * s)], 0.008 * s, 14));
}

/** gola de quimono cruzada (esquerda sobre a direita) e, opcional, haori (aberto na frente) */
function golaQuimono(kit, M, mat, o = {}) {
  const s = M.s;
  const Tr = M.tronco;
  const zF = Tr.zF + 0.008 * s;
  const yN = M.neck.y;
  const yX = M.chest.y - 0.03 * s;
  // eri: esquerda sobre a direita — a gola de cima desce do lado esquerdo do pescoço até o quadril
  // direito; a de baixo some sob ela no meio do peito. Por dentro, a gola branca do juban.
  const gola = (sx, fim, larg, dz, matG) => {
    const pts = [
      V(sx * 0.03 * s, yN + 0.02 * s, M.neck.z - 0.07 * s),
      V(sx * 0.072 * s, yN + 0.002 * s, M.neck.z - 0.008 * s),
      V(sx * 0.07 * s, yN - 0.05 * s, zF - 0.035 * s),
      V(-sx * 0.005 * s, yX + 0.02 * s, zF),
      V(-sx * 0.085 * s, yX - 0.08 * s, zF - 0.006 * s),
    ];
    const c = new T.CatmullRomCurve3(pts);
    kit.add(matG, grade(2, 26, (u, v, p) => {
      const t = v * fim;
      const q = c.getPointAt(t);
      const tg = c.getTangentAt(t);
      const side = V().crossVectors(tg, V(0, 0, 1)).normalize();
      // a gola tem volume: dobrada, mais alta no meio
      p.copy(q).addScaledVector(side, (u / 2 - 0.5) * larg * s).add(V(0, 0, (dz + 0.004 * Math.sin((u / 2) * Math.PI)) * s));
    }));
  };
  gola(-1, 0.66, 0.034, 0.002, mat); // de baixo (lado direito)
  gola(1, 1, 0.036, 0.008, mat); // de cima (lado esquerdo)
  if (o.juban !== false) {
    // juban: a gola branca aparece por dentro, junto do pescoço
    const pts = (sx) => [V(sx * 0.055 * s, yN + 0.012 * s, M.neck.z - 0.02 * s), V(sx * 0.05 * s, yN - 0.035 * s, zF - 0.045 * s), V(sx * 0.012 * s, yX + 0.05 * s, zF - 0.012 * s)];
    for (const sx of [1, -1]) {
      const c = new T.CatmullRomCurve3(pts(sx));
      kit.add(o.jubanMat ?? "panoBranco", grade(1, 10, (u, v, p) => {
        const q = c.getPointAt(v);
        const side = V().crossVectors(c.getTangentAt(v), V(0, 0, 1)).normalize();
        p.copy(q).addScaledVector(side, (u - 0.5) * 0.014 * s).add(V(0, 0, 0.001 * s));
      }));
    }
  }
  if (o.haori) {
    const D = superficieDo(M, { folga: 0.03, saia: 0.03 });
    const yB = D.yB - 0.14 * s;
    kit.add(o.haori, grade(30, 10, (u, v, p) => {
      const th = Math.PI * 0.3 + u * Math.PI * 1.4;
      const y = lerp(yB, D.yTop(th), v);
      D.Sy(th, y, 0.006 * s + Math.max(0, D.yB - y) * 0.25, p);
    }));
  }
}

/**
 * uwagi: o corpo do quimono cobrindo o peito (fechado em V sob a gola), justo no contorno real do
 * tronco — esconde brasões e fivelas europeias do modelo.
 */
function uwagi(kit, M, mat, o = {}) {
  const s = M.s;
  const zc = (M.tronco.zF + M.tronco.zB) / 2;
  const yB = M.spineLow.y + 0.0 * s;
  const yN = M.neck.y - 0.03 * s;
  const yX = M.chest.y - 0.01 * s;
  const A = o.abertura ?? 1.35; // até onde vai para os lados (rad)
  const folga = (o.folga ?? 0.012) * s;
  const cont = new Map();
  const R = (th, y) => {
    const k = Math.round((y - yB) / (0.02 * s));
    let f = cont.get(k);
    if (!f) {
      const yk = yB + k * 0.02 * s;
      const fs = [-0.025, 0, 0.025].map((d) => contornoCab(M, yk + d * s, 32, zc, 0.014, M.ptsTronco));
      cont.set(k, (f = (t) => Math.max(...fs.map((g) => g(t)))));
    }
    return f(th);
  };
  kit.add(mat, grade(28, 16, (u, v, p) => {
    const th = (u - 0.5) * 2 * A;
    const a = Math.abs(th) / A;
    // borda de cima em V: no meio desce até o cruzamento da gola
    const yTop = lerp(yX, yN, Math.pow(a, 0.7));
    const y = lerp(yB, yTop, v);
    const r = R(th, y) + folga + 0.004 * s * Math.sin(th * 7 + v * 5) * v;
    p.set(Math.sin(th) * r, y, zc + Math.cos(th) * r);
  }));
}

/**
 * maedare: avental de pano pendurado do obi na frente (cobre o tabardo do modelo); preso ao quadril.
 */
function maedare(kit, M, mat, o = {}) {
  const s = M.s;
  const y0 = M.spineLow.y - 0.01 * s;
  const L = (o.comp ?? 0.34) * s;
  const W = (o.larg ?? 0.3) * s;
  const prof = [];
  for (let i = 0; i <= 8; i++) {
    const y = y0 - (i / 8) * L;
    prof.push(M.frente(y - 0.03 * s, y + 0.03 * s, W * 0.5));
  }
  // o pano cai reto: não pode recuar ao descer
  for (let i = 1; i <= 8; i++) prof[i] = Math.max(prof[i], prof[i - 1] - 0.004 * s);
  kit.add(mat, grade(10, 8, (u, v, p) => {
    const x = (u - 0.5) * W;
    const z = prof[Math.round(v * 8)] + 0.014 * s + 0.01 * s * v - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.03 * s + 0.003 * s * Math.sin(u * 19);
    p.set(x * (1 + 0.08 * v), y0 - v * L, z);
  }));
}

/** kesa (faixa de monge) em diagonal do ombro esquerdo ao quadril direito, e o juzu (contas) */
function kesa(kit, M, o = {}) {
  const s = M.s;
  const D = superficieDo(M, { folga: 0.022 });
  // a faixa: curva fechada inclinada ao redor do tronco
  const path = (t, extra, p) => {
    const th = 0.9 - t * Math.PI * 2;
    const y = lerp(M.neck.y - 0.01 * s, D.yB - 0.03 * s, 0.5 - 0.5 * Math.cos(t * Math.PI * 2));
    D.Sy(th, y, extra, p);
    if (y > D.yTop(th)) p.y = y; // sobre o ombro
  };
  kit.add(o.mat ?? "kesa", grade(48, 2, (u, v, p) => {
    path(u, 0.01 * s, p);
    p.y += (v - 0.5) * 0.1 * s;
  }));
  const b = V();
  path(0.1, 0.014 * s, b);
  kit.add("latao", new T.TorusGeometry(0.02 * s, 0.004 * s, 5, 12).translate(b.x, b.y, b.z));
  // juzu: contas grandes em volta do pescoço, caindo sobre o peito
  if (o.contas !== false) {
    const n = 28;
    const c = V();
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const th = t * Math.PI * 2;
      const fr = Math.pow(Math.max(0, Math.cos(th)), 2);
      const y = M.neck.y + 0.01 * s - fr * 0.2 * s;
      D.Sy(th, Math.min(y, D.yTop(th) - 0.005 * s), 0.02 * s, c);
      if (y > D.yTop(th)) {
        const k = 0.95;
        c.set(Math.sin(th) * D.wC * 0.55 * k, y, D.zc - 0.02 * s + Math.cos(th) * D.d * 0.7 * k);
      }
      kit.add("conta", new T.SphereGeometry((i === 0 ? 0.017 : 0.012) * s, 6, 4).translate(c.x, c.y, c.z));
    }
    D.Sy(0, M.neck.y - 0.22 * s, 0.024 * s, c);
    kit.add("odoshiBranco", new T.ConeGeometry(0.012 * s, 0.05 * s, 6).translate(c.x, c.y - 0.01 * s, c.z));
  }
}

/** mino: capa de palha nos ombros, em três camadas de franja irregular */
function mino(kit, M, o = {}) {
  const s = M.s;
  for (let i = 0; i < 3; i++)
    manto(kit, M, { mat: o.mat ?? "palhaVelha", topo: 0.05, inicio: i * 0.1, comp: 0.2 + i * 0.06, folga: 0.03 + i * 0.014, rasgado: 1, seed: i * 7, nu: 56, nv: 6, frente: 0.7, costas: 1.25, abertoFrente: 0.35, dobras: 1.6, inflar: 0.03 + i * 0.01 });
  kit.add("corda", cordaTorcida([V(-0.07 * s, M.neck.y - 0.005 * s, M.neck.z + 0.065 * s), V(0, M.neck.y - 0.035 * s, M.neck.z + 0.1 * s), V(0.07 * s, M.neck.y - 0.005 * s, M.neck.z + 0.065 * s)], 0.006 * s, 12));
}

/** colete de couro com cordas cruzadas (brutamontes) */
function coleteCorda(kit, M, o = {}) {
  const s = M.s;
  const D = superficieDo(M, { folga: 0.02, saia: 0.02 });
  kit.add(o.couro ?? "couroEscuro", grade(32, 8, (u, v, p) => {
    const th = Math.PI * 0.2 + u * Math.PI * 1.6;
    D.S(th, v * 0.98, 0.004 * s + 0.003 * s * Math.sin(u * 40) * (1 - v), p);
  }));
  for (const th of [Math.PI * 0.2, Math.PI * 1.8]) {
    for (let i = 0; i < 7; i++) {
      const p = V();
      D.S(th + (th < Math.PI ? 0.06 : -0.06), ((i + 0.5) / 7) * 0.95, 0.008 * s, p);
      kit.add("ferroGasto", new T.OctahedronGeometry(0.006 * s, 0).translate(p.x, p.y, p.z));
    }
  }
  // cordas grossas cruzando o peito e as costas (X) e o shimenawa na cintura
  for (const sx of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const th = lerp(sx * 0.7, -sx * 2.4, t);
      const y = lerp(D.yF - 0.03 * s, M.spineLow.y + 0.03 * s, t);
      const r = contornoCab(M, y, 24, D.zc, 0.03, M.ptsTronco)(th) + 0.02 * s;
      pts.push(V(Math.sin(th) * r, y, D.zc + Math.cos(th) * r));
    }
    kit.add(o.corda ?? "corda", cordaTorcida(pts, 0.012 * s, 40));
  }
  // shimenawa: corda grossa na cintura, justa no corpo de verdade
  const yc = M.spineLow.y + 0.01 * s;
  const R = contornoCab(M, yc, 28, D.zc, 0.03, M.ptsTronco);
  const cin = [];
  for (let i = 0; i <= 28; i++) {
    const th = (i / 28) * Math.PI * 2;
    const r = R(th) + 0.016 * s;
    cin.push(V(Math.sin(th) * r, yc - 0.01 * s * Math.cos(th), D.zc + Math.cos(th) * r));
  }
  kit.add(o.corda ?? "corda", cordaTorcida(cin, 0.019 * s, 50));
  return D;
}

/** yebira: aljava aberta nas costas, flechas com as penas para cima atrás do ombro direito */
function yebira(kit, M, D, o = {}) {
  const s = M.s;
  const zB = (D ? D.zB : M.tronco.zB - 0.018 * s) - 0.004 * s;
  const base = new T.Matrix4().makeTranslation(-0.06 * s, M.spineLow.y - 0.02 * s, zB).multiply(new T.Matrix4().makeRotationZ(0.3));
  const mt = o.mat ?? "lacaMarrom";
  kit.add(mt, caixa(0.15 * s, 0.1 * s, 0.07 * s, 0, 0.05 * s, -0.035 * s), base.clone());
  for (const sx of [-1, 1]) kit.add(mt, caixa(0.014 * s, 0.4 * s, 0.014 * s, sx * 0.065 * s, 0.26 * s, -0.012 * s), base.clone());
  kit.add(mt, caixa(0.15 * s, 0.025 * s, 0.022 * s, 0, 0.36 * s, -0.014 * s), base.clone());
  const n = 12;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n - 0.5;
    const top = 0.66 * s + hash(i * 3) * 0.05 * s;
    const m = base.clone().multiply(new T.Matrix4().makeTranslation(f * 0.12 * s, 0.06 * s, -0.022 * s - hash(i) * 0.03 * s)).multiply(new T.Matrix4().makeRotationZ(-f * 0.3));
    kit.add("bambu", new T.CylinderGeometry(0.0042 * s, 0.0042 * s, top, 4).translate(0, top / 2, 0), m.clone());
    for (let k = 0; k < 3; k++) kit.add("pena", new T.PlaneGeometry(0.015 * s, 0.11 * s).translate(0.0075 * s, top - 0.07 * s, 0).rotateY((k * Math.PI * 2) / 3), m.clone());
  }
  // alça do ombro direito ao quadril esquerdo, passando pela frente
  const S = D ?? superficieDo(M, { folga: 0.03 });
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const p = V();
    S.Sy(lerp(-2.6, 0.9, t), Math.min(lerp(M.neck.y - 0.02 * s, S.yB + 0.03 * s, t), S.yTop(lerp(-2.6, 0.9, t)) + 0.004 * s), 0.008 * s, p);
    pts.push(p);
  }
  kit.add("couroEscuro", tubo(pts, 0.007 * s, 4, 40));
}

/** sashimono: haste nas costas com bandeira vertical (nobori) e brasão original */
function sashimono(kit, M, D, o = {}) {
  const s = M.s;
  const zB = (D ? D.zB : M.tronco.zB) - 0.04 * s;
  const y0 = M.spineLow.y + 0.04 * s;
  const H = (o.alt ?? 1.5) * s;
  kit.add("madeiraLaca", new T.CylinderGeometry(0.018 * s, 0.02 * s, 0.12 * s, 8).translate(0, y0 + 0.06 * s, zB));
  kit.add("madeiraLaca", caixa(0.05 * s, 0.03 * s, 0.05 * s, 0, M.chest.y + 0.1 * s, zB));
  kit.add("bambu", new T.CylinderGeometry(0.011 * s, 0.013 * s, H, 6).translate(0, y0 + H / 2, zB - 0.004 * s));
  const w = (o.larg ?? 0.36) * s;
  const yTop = y0 + H - 0.04 * s;
  kit.add("bambu", new T.CylinderGeometry(0.008 * s, 0.008 * s, w + 0.03 * s, 5).rotateZ(Math.PI / 2).translate(-w / 2, yTop, zB - 0.004 * s));
  kit.add("ouro", new T.SphereGeometry(0.02 * s, 8, 6).translate(0, y0 + H + 0.01 * s, zB - 0.004 * s));
  return { yTop, x0: 0, x1: -w, z: zB - 0.006 * s, comp: (o.comp ?? 0.95) * s };
}

// ============================================================================ armas
function _arma(root, kind, blade, base, tip, len) {
  root.userData.kind = kind;
  if (blade) {
    blade.base = V(0, base, 0);
    blade.tip = V(0, tip, 0);
  }
  // como createKatana: `blade` é o grupo da lâmina; aqui ele também leva `base`/`tip` (pontos locais)
  root.userData.blade = blade ?? { base: V(0, base, 0), tip: V(0, tip, 0) };
  root.userData.bladeBase = V(0, base, 0);
  root.userData.bladeTip = V(0, tip, 0);
  root.userData.len = len;
  root.traverse((o) => o.isMesh && (o.castShadow = true));
  return root;
}

const TSUBAS = {
  redonda: (r) => new T.CylinderGeometry(r, r, 0.008, 18).scale(1, 1, 0.82),
  quadrada: (r) => {
    const sh = new T.Shape();
    const a = r * 0.86, c = r * 0.35;
    sh.moveTo(-a + c, -a);
    sh.lineTo(a - c, -a);
    sh.quadraticCurveTo(a, -a, a, -a + c);
    sh.lineTo(a, a - c);
    sh.quadraticCurveTo(a, a, a - c, a);
    sh.lineTo(-a + c, a);
    sh.quadraticCurveTo(-a, a, -a, a - c);
    sh.lineTo(-a, -a + c);
    sh.quadraticCurveTo(-a, -a, -a + c, -a);
    return new T.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -0.004).rotateX(Math.PI / 2).scale(1, 1, 0.85);
  },
  flor: (r) => {
    // mokkō: quatro lóbulos
    const sh = new T.Shape();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const rr = r * (0.84 + 0.16 * Math.abs(Math.cos(a * 2)));
      i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    return new T.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -0.004).rotateX(Math.PI / 2).scale(1, 1, 0.82);
  },
};

const corHex = (c) => (typeof c === "string" ? c : "#" + new T.Color(c).getHexString());

/**
 * Espada da família katana a partir do `modelo` de dados/armas.js:
 * { lamina (m), curva (sori, m), largura (m), cabo (m), tsuba ('redonda'|'quadrada'|'flor'), fio (cor
 * da lâmina), tsukaCor (trança), sayaCor (laca da bainha), hamon (têmpera marcada), par }.
 * Eixos como `createKatana`: +Y do cabo para a ponta, fio para +X, origem logo abaixo da guarda.
 * `par: true` → [direita, esquerda]. `userData.saya(opts)` cria a bainha correspondente.
 */
export function criarEspadaJornada(modelo = {}) {
  if (modelo.par) {
    const a = criarEspadaJornada({ ...modelo, par: false });
    const b = criarEspadaJornada({ ...modelo, par: false });
    a.userData.par = b;
    return [a, b];
  }
  const L = modelo.lamina ?? 0.72, W = modelo.largura ?? 0.032, SORI = modelo.curva ?? 0.022;
  const GRIP = modelo.cabo ?? 0.25;
  const reta = !!modelo.reta;
  const Y0 = 0.062;
  const esp = 0.0062 * (W / 0.032) * (modelo.grossa ?? 1);
  const kit = new Kit();
  const bladeKit = new Kit();
  const steel = "aco:" + corHex(modelo.fio ?? "#d8dde2");
  const s = new T.Shape();
  const N = 16;
  const off = (t) => -SORI * t * t;
  const kiss = Math.min(0.09, L * 0.1);
  const tipT = 1 - kiss / L;
  const pts = [];
  const gasto = modelo.gasta ?? 0;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * tipT;
    let wd = W * (1 - 0.25 * t);
    if (gasto && i > 1 && i < N) wd *= 1 - gasto * 0.2 * hash(i * 5.3) * (i % 3 === 1 ? 1 : 0.15); // dentes no fio
    pts.push([off(t) + wd, Y0 + t * L]);
  }
  const tw = W * 0.75;
  const tb = off(tipT);
  if (reta) {
    pts.push([tb + tw * 0.45, Y0 + L - kiss * 0.35]);
    pts.push([off(1) + 0.002, Y0 + L]);
  } else {
    pts.push([tb + tw * 0.75, Y0 + L - kiss * 0.45]);
    pts.push([tb + tw * 0.35, Y0 + L - kiss * 0.15]);
    pts.push([off(1) + 0.002, Y0 + L]);
  }
  s.moveTo(0, Y0);
  for (const [x, y] of pts) s.lineTo(x, y);
  for (let i = N; i >= 0; i--) {
    const t = (i / N) * tipT;
    s.lineTo(off(t), Y0 + t * L);
  }
  const blade = new T.ExtrudeGeometry(s, { depth: esp, bevelEnabled: true, bevelThickness: 0.0014, bevelSize: 0.0014, bevelSegments: 1, curveSegments: 3 });
  blade.translate(0, 0, -esp / 2);
  const p = blade.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const t = clamp((p.getY(i) - Y0) / L, 0, 1);
    const xr = (p.getX(i) - off(t)) / (W * (1 - 0.25 * t));
    p.setZ(i, p.getZ(i) * (1 - 0.85 * sstep(0.35, 1, xr)));
  }
  blade.computeVertexNormals();
  bladeKit.add(steel, blade);
  if (!reta) {
    // hamon: faixa clara ondulada junto ao fio (leve; marcada com `hamon`)
    const hs = new T.Shape();
    const Mh = 20;
    for (let i = 0; i <= Mh; i++) {
      const t = (i / Mh) * tipT;
      const x = off(t) + W * (1 - 0.25 * t) * (0.55 + (modelo.hamon ? 0.09 : 0.05) * Math.sin(i * 1.9));
      i === 0 ? hs.moveTo(x, Y0 + 0.01) : hs.lineTo(x, Y0 + t * L);
    }
    for (let i = Mh; i >= 0; i--) {
      const t = (i / Mh) * tipT;
      hs.lineTo(off(t) + W * (1 - 0.25 * t) * 0.93, Y0 + t * L);
    }
    const h1 = new T.ShapeGeometry(hs, 2);
    const h2 = h1.clone().scale(1, 1, -1);
    // a lâmina afina para o fio: o hamon acompanha a superfície (z ≈ metade da espessura × ~0,35)
    h1.translate(0, 0, esp * 0.22 + 0.0012);
    h2.translate(0, 0, -esp * 0.22 - 0.0012);
    const tm = modelo.hamon ? "temperaForte" : "tempera";
    bladeKit.add(tm, h1);
    bladeKit.add(tm, h2);
  }
  // guarda, colar, cabo trançado, pomo
  const tr = (modelo.tsubaR ?? 0.04) * (0.85 + W * 5);
  kit.add(modelo.tsubaMat ?? "ferro", (TSUBAS[modelo.tsuba] ?? TSUBAS.redonda)(tr).translate(0, Y0 - 0.018, 0));
  kit.add("ouro", caixa(W + 0.006, 0.028, esp + 0.0045, W / 2 - 0.002, Y0 + 0.008, 0));
  kit.add("ouro", caixa(0.03, 0.005, 0.024, 0, Y0 - 0.025, 0));
  const tsukaR = 0.0145 * (0.8 + W * 6);
  kit.add("tsukaSame", new T.CylinderGeometry(tsukaR, tsukaR * 1.06, GRIP, 8).scale(1.15, 1, 0.85).translate(0, 0.035 - GRIP / 2, 0));
  const nw = Math.max(5, Math.round(GRIP / 0.03));
  const ito = "odoshi:" + corHex(modelo.tsukaCor ?? "#1c2733");
  for (let i = 0; i < nw; i++) {
    const y = 0.022 - ((i + 0.5) * (GRIP - 0.03)) / nw;
    kit.add(ito, caixa(tsukaR * 2.4, 0.009, tsukaR * 2, 0, 0, 0).rotateY(i % 2 ? 0.6 : -0.6).translate(0, y, 0));
  }
  kit.add("ferro", new T.CylinderGeometry(tsukaR * 1.12, tsukaR * 1.05, 0.02, 10).scale(1.15, 1, 0.85).translate(0, 0.035 - GRIP - 0.006, 0));
  kit.add("ferro", new T.CylinderGeometry(tsukaR * 1.12, tsukaR * 1.12, 0.016, 10).scale(1.15, 1, 0.85).translate(0, 0.033, 0));
  const root = kit.build("espada");
  const bladeG = bladeKit.build("lamina");
  root.add(bladeG);
  root.userData.modelo = { ...modelo };
  root.userData.saya = (o) => criarSayaJornada(modelo, o);
  return _arma(root, reta ? "ninjato" : "katana", bladeG, Y0 + L * 0.35, Y0 + L, Y0 + L);
}

/** bainha da espada (origem na boca; +Y para dentro; com `cabo` o cabo guardado sai para −Y) */
export function criarSayaJornada(modelo = {}, o = {}) {
  const L = modelo.lamina ?? 0.72, W = modelo.largura ?? 0.032, SORI = modelo.curva ?? 0.022;
  const SL = L + 0.03;
  const kit = new Kit();
  const off = (t) => -SORI * t * t;
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push(V(W / 2 + off(i / 10), (i / 10) * SL, 0));
  const lac = "lacaMarrom:" + corHex(modelo.sayaCor ?? "#3a2a20");
  const r = 0.018 + W * 0.2;
  kit.add(lac, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 14, r, 7, false).scale(1, 1, 0.72));
  kit.add("ferro", new T.CylinderGeometry(r * 1.2, r * 1.2, 0.024, 10).scale(1, 1, 0.75).translate(W / 2, 0.011, 0));
  kit.add("ferro", new T.SphereGeometry(r * 1.06, 8, 5).scale(1, 1.4, 0.74).translate(W / 2 + off(1), SL, 0));
  kit.add("odoshi:" + corHex(modelo.tsukaCor ?? "#3a1f1a"), new T.TorusGeometry(0.026, 0.0055, 4, 10).rotateY(Math.PI / 2).translate(W / 2 - 0.02, 0.11, 0));
  const root = kit.build("saya");
  if (o.cabo !== false) {
    const sw = criarEspadaJornada({ ...modelo, par: false });
    sw.children.find((c) => c.name === "lamina").visible = false;
    sw.rotation.z = Math.PI;
    sw.position.set(W / 2, -0.008, 0);
    root.add(sw);
    root.userData.hilt = sw;
  }
  root.userData.kind = "saya";
  root.userData.mouth = V();
  root.userData.len = SL;
  return root;
}

export const criarWakizashi = () => criarEspadaJornada(ARMAS.wakizashi.modelo);
export const criarOdachi = () => criarEspadaJornada({ ...ARMAS.tempestade.modelo });
export const criarNinjato = () => criarEspadaJornada({ lamina: 0.5, curva: 0.0, largura: 0.033, cabo: 0.24, tsuba: "quadrada", tsubaR: 0.045, fio: "#9ea4aa", tsukaCor: "#121214", sayaCor: "#121212", reta: true, grossa: 1.15 });

/** yari: haste longa laqueada, lâmina reta de seção triangular (sankaku), alvado e conteira */
export function criarYari(o = {}) {
  const kit = new Kit();
  const bk = new Kit();
  const butt = -(o.atras ?? 0.62);
  const L = o.comp ?? 2.75;
  const top = butt + L;
  kit.add(o.haste ?? "madeiraLaca", new T.CylinderGeometry(0.0155, 0.0175, L, 8).translate(0, butt + L / 2, 0));
  for (const y of [top - 0.14, top - 0.42, top - 0.7]) kit.add("couroEscuro", new T.CylinderGeometry(0.018, 0.018, 0.035, 8).translate(0, y, 0));
  kit.add("ferro", new T.CylinderGeometry(0.0185, 0.0165, 0.12, 8).translate(0, top - 0.06, 0));
  kit.add("ferro", new T.CylinderGeometry(0.016, 0.011, 0.08, 8).translate(0, butt - 0.04, 0));
  kit.add("ouro", new T.CylinderGeometry(0.019, 0.019, 0.012, 8).translate(0, top + 0.003, 0));
  const BL = o.lamina ?? 0.26;
  const lb = new T.CylinderGeometry(1, 1, 1, 3, 6).translate(0, 0.5, 0);
  const lp = lb.getAttribute("position");
  for (let i = 0; i < lp.count; i++) {
    const y = lp.getY(i);
    const w = 0.022 * Math.pow(Math.max(0, 1 - y), 0.75) * (y < 0.1 ? 0.7 + y * 3 : 1);
    lp.setXYZ(i, lp.getX(i) * w, top + 0.01 + y * BL, lp.getZ(i) * w * 0.55);
  }
  lb.computeVertexNormals();
  bk.add("aco", lb);
  const root = kit.build("yari");
  const bg = bk.build("lamina");
  root.add(bg);
  return _arma(root, "yari", bg, top + 0.02, top + BL, top + BL);
}

/** naginata: haste de 2,2 m e lâmina curva de 0,6 m (fio para +Z, ponta curvando para −Z) */
export function criarNaginata() {
  const kit = new Kit();
  const bk = new Kit();
  const butt = -0.55, pole = 2.2;
  const top = butt + pole;
  kit.add("madeiraLaca", new T.CylinderGeometry(0.0165, 0.0185, pole, 8).translate(0, butt + pole / 2, 0));
  for (let i = 0; i < 6; i++) kit.add("latao", new T.CylinderGeometry(0.019, 0.019, 0.01, 8).translate(0, top - 0.08 - i * 0.022, 0));
  kit.add("couroEscuro", new T.CylinderGeometry(0.0195, 0.0195, 0.3, 8).translate(0, top - 0.42, 0));
  kit.add("ferro", new T.CylinderGeometry(0.019, 0.013, 0.1, 8).translate(0, butt - 0.05, 0));
  kit.add("ferro", new T.CylinderGeometry(0.042, 0.042, 0.008, 12).scale(1, 1, 0.75).translate(0, top + 0.004, 0));
  kit.add("ouro", caixa(0.014, 0.03, 0.045, 0, top + 0.022, 0.006));
  const BL = 0.6, W = 0.04, SORI = 0.09;
  const sh = new T.Shape();
  const off = (t) => -SORI * t * t;
  const N = 16;
  sh.moveTo(0, 0);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = W * (1 + 0.35 * Math.sin(t * Math.PI * 0.9)) * (1 - Math.pow(t, 5));
    sh.lineTo(off(t) + w, t * BL);
  }
  for (let i = N; i >= 0; i--) sh.lineTo(off(i / N), (i / N) * BL);
  const g = new T.ExtrudeGeometry(sh, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1, curveSegments: 3 });
  g.translate(-0.012, 0, -0.0035);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const t = clamp(p.getY(i) / BL, 0, 1);
    const xr = (p.getX(i) + 0.012 - off(t)) / W;
    p.setZ(i, p.getZ(i) * (1 - 0.8 * sstep(0.4, 1.2, xr)));
  }
  g.computeVertexNormals();
  g.rotateY(-Math.PI / 2).translate(0, top + 0.035, 0); // plano X–Y → Y–Z (fio para +Z)
  bk.add("aco", g);
  const root = kit.build("naginata");
  const bg = bk.build("lamina");
  root.add(bg);
  return _arma(root, "naginata", bg, top + 0.1, top + 0.035 + BL, top + BL);
}

/** kanabō: clava de madeira cintada de ferro, octogonal, com cravos; 1,5 m (empunhadura na origem) */
export function criarKanabo(o = {}) {
  const kit = new Kit();
  const hk = new Kit();
  const y0 = -0.13, yH = 0.24, y1 = 1.37;
  kit.add("couroEscuro", new T.CylinderGeometry(0.019, 0.021, yH - y0, 8).translate(0, (y0 + yH) / 2, 0));
  kit.add("ferro", new T.TorusGeometry(0.022, 0.006, 4, 10).rotateX(Math.PI / 2).translate(0, y0 - 0.006, 0));
  kit.add("ferro", new T.CylinderGeometry(0.024, 0.024, 0.02, 8).translate(0, y0 + 0.005, 0));
  hk.add(o.corpo ?? "madeiraLaca", new T.CylinderGeometry(0.068, 0.034, y1 - yH, 8, 1).translate(0, (y1 + yH) / 2, 0));
  hk.add("ferro", new T.CylinderGeometry(0.071, 0.071, 0.04, 8).translate(0, y1 - 0.02, 0));
  hk.add("ferro", new T.ConeGeometry(0.071, 0.05, 8).translate(0, y1 + 0.025, 0));
  hk.add("ferro", new T.CylinderGeometry(0.039, 0.037, 0.04, 8).translate(0, yH + 0.02, 0));
  hk.add("ferro", new T.CylinderGeometry(0.058, 0.058, 0.025, 8).translate(0, lerp(yH, y1, 0.55), 0));
  const rows = 9;
  for (let r = 0; r < rows; r++) {
    const y = lerp(yH + 0.08, y1 - 0.07, r / (rows - 1));
    const rad = lerp(0.034, 0.068, (y - yH) / (y1 - yH)) * Math.cos(Math.PI / 8);
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * Math.PI * 2;
      const g = new T.ConeGeometry(0.011, 0.024, 4).rotateX(Math.PI / 2).rotateY(a);
      hk.add("ferroGasto", g.translate(Math.sin(a) * (rad + 0.008), y, Math.cos(a) * (rad + 0.008)));
    }
  }
  const root = kit.build("kanabo");
  const hg = hk.build("cabeca");
  root.add(hg);
  return _arma(root, "kanabo", hg, yH + 0.2, y1 + 0.05, y1 + 0.05);
}

// -------------------------------------------------------------- yumi (arco longo assimétrico)
const YUMI = { topo: 1.4, base: -0.7, tipZ: -0.11 };
let yumiCache = null;
function yumiGeometria() {
  const { topo, base, tipZ } = YUMI;
  // eixo: empunhadura a 1/3 de baixo; pontas recuadas para o arqueiro e recurvadas
  const pts = [
    [base - 0.03, -0.075], [base, tipZ], [base + 0.16, -0.075], [base + 0.42, -0.025], [-0.1, 0.008], [0, 0.014],
    [0.15, 0.01], [0.5, -0.02], [0.85, -0.058], [1.15, -0.09], [topo, tipZ], [topo + 0.03, -0.1],
  ].map(([y, z]) => V(0, y, z));
  const curve = new T.CatmullRomCurve3(pts);
  const SEG = 56, RAD = 6;
  const tube = new T.TubeGeometry(curve, SEG, 1, RAD);
  const p = tube.getAttribute("position");
  const c = V();
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / (RAD + 1));
    curve.getPointAt(ring / SEG, c);
    const y = c.y;
    const k = y >= 0 ? Math.min(1, y / topo) : Math.min(1, y / base);
    const w = Math.abs(y) < 0.07 ? 0.016 : 0.0145 * (1 - k * 0.5);
    const t = Math.abs(y) < 0.07 ? 0.015 : 0.0115 * (1 - k * 0.4);
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * w, c.y + (p.getY(i) - c.y) * t, c.z + (p.getZ(i) - c.z) * t);
  }
  tube.computeVertexNormals();
  // amarrações de rota (tō) na própria geometria das lâminas: acompanham a tensão do arco
  const amarras = [];
  const tg = V(), q = new T.Quaternion();
  for (const y of [-0.55, -0.35, 0.3, 0.6, 0.95, 1.25]) {
    const t = findT(curve, y);
    curve.getPointAt(t, c);
    curve.getTangentAt(t, tg);
    q.setFromUnitVectors(V(0, 1, 0), tg);
    const k = y >= 0 ? Math.min(1, y / topo) : Math.min(1, y / base);
    const g = new T.CylinderGeometry(1, 1, 0.022, 8, 1, true);
    g.scale(0.0148 * (1 - k * 0.5), 1, 0.0122 * (1 - k * 0.4));
    g.applyQuaternion(q).translate(c.x, c.y, c.z);
    amarras.push(g);
  }
  const limbs = mergeGeometries([tube, mergeGeometries(amarras)], true);
  const grip = new T.CylinderGeometry(0.019, 0.019, 0.14, 8).translate(0, 0, 0.012);
  return { limbs, grip };
}
function findT(curve, y) {
  let best = 0, bd = 1e9;
  const c = V();
  for (let i = 0; i <= 80; i++) {
    curve.getPointAt(i / 80, c);
    const d = Math.abs(c.y - y);
    if (d < bd) {
      bd = d;
      best = i / 80;
    }
  }
  return best;
}

/** yumi estático (exibição): origem na empunhadura, +Y para cima, corda para −Z */
export function criarYumi() {
  yumiCache ??= yumiGeometria();
  const kit = new Kit();
  const lg = yumiCache.limbs;
  for (const [i, nome] of [[0, "laca"], [1, "couroEscuro"]]) {
    const gr = lg.groups[i];
    const sub = new T.BufferGeometry();
    for (const k of ["position", "normal", "uv"]) sub.setAttribute(k, lg.getAttribute(k));
    sub.setIndex(Array.from(lg.index.array.slice(gr.start, gr.start + gr.count)));
    kit.add(nome, sub);
  }
  kit.add("couroEscuro", yumiCache.grip.clone());
  kit.add("cordaEscura", tubo([V(0, YUMI.topo, YUMI.tipZ), V(0, YUMI.base, YUMI.tipZ)], 0.0022, 3, 2));
  const root = kit.build("yumi");
  return _arma(root, "yumi", null, 0, YUMI.topo, YUMI.topo - YUMI.base);
}

/** troca a geometria do `BowRig` do Avatar pela do yumi (corda e flecha seguem a tensão do arco) */
export function adaptarYumi(bow) {
  if (bow.obj.userData.yumi) return bow;
  yumiCache ??= yumiGeometria();
  bow.limbs.geometry = yumiCache.limbs;
  bow.limbs.material = [material("laca"), material("couroEscuro")];
  bow.grip.geometry = yumiCache.grip;
  bow.grip.material = material("couroEscuro");
  // flecha japonesa (ya), mais longa
  bow.arrow.geometry = new T.CylinderGeometry(0.0045, 0.0045, 0.92, 5).rotateX(Math.PI / 2).translate(0, 0, 0.46);
  bow.flame.position.z = 0.92;
  const strA = bow.strA, strB = bow.strB;
  const a = V(), b = V(), d = V(), up = V(0, 1, 0);
  // corda: pontas assimétricas (topo a 1,4 m da mão, base a 0,7 m)
  bow.setString = (tipY, tipZ, nockZ) => {
    const k = tipY / 0.6, kz = tipZ / -0.1;
    const seg = (m, y0) => {
      a.set(0, y0 * k, YUMI.tipZ * kz);
      b.set(0, 0, nockZ);
      d.copy(b).sub(a);
      m.position.copy(a).addScaledVector(d, 0.5);
      const len = d.length();
      m.quaternion.setFromUnitVectors(up, d.normalize());
      m.scale.set(1, len, 1);
    };
    seg(strA, YUMI.topo);
    seg(strB, YUMI.base);
  };
  bow.obj.userData.yumi = true;
  bow.rest();
  return bow;
}

// ============================================================================ trajes
/** tinturas recomendadas do personagem base, por traje */
export const TINTAS = {
  heroi: { primary: "#2a3346", secondary: "#4e3c2c", skin: "#d2a27c", hair: "#1b1511" },
  bandido: { primary: "#4a4034", secondary: "#2c2824", skin: "#c48f6c", hair: "#1d1612" },
  lanceiroBandido: { primary: "#564836", secondary: "#2f2b26", skin: "#c99572", hair: "#1d1612" },
  ashigaru: { primary: "#26304a", secondary: "#3a2e24", skin: "#cf9f7a", hair: "#16120f" },
  arqueiro: { primary: "#2c3850", secondary: "#45372a", skin: "#cf9f7a", hair: "#16120f" },
  shinobi: { primary: "#16171b", secondary: "#1e1f24", skin: "#c99a78", hair: "#0f0d0c" },
  samurai: { primary: "#262b38", secondary: "#4a1a18", skin: "#cf9f7a", hair: "#16120f" },
  ronin: { primary: "#3b3832", secondary: "#28241f", skin: "#c3906d", hair: "#1a1410" },
  sohei: { primary: "#25221f", secondary: "#d4cebf", skin: "#c99a78", hair: "#16120f" },
  mestre: { primary: "#9db8d0", secondary: "#c9d8e6", skin: "#c7d6e4", hair: "#e6edf2" },
  brutamontes: { primary: "#3b2f25", secondary: "#2b2420", skin: "#b98663", hair: "#1a1410" },
  comandante: { primary: "#2a1312", secondary: "#18181b", skin: "#c99a78", hair: "#16120f" },
};

/** modelo base recomendado por traje (variante do personagem) */
export const BASES = {
  heroi: "kael",
  bandido: "espadachim",
  lanceiroBandido: "lanceiro",
  ashigaru: "lanceiro",
  arqueiro: "arqueiro",
  shinobi: "espadachim",
  samurai: "branor",
  ronin: "espadachim",
  sohei: "branor",
  mestre: "espadachim",
  brutamontes: "pirata_veterano",
  comandante: "cav_pesada",
};

const _sm1 = new T.Matrix4(), _sm2 = new T.Matrix4(), _sm3 = new T.Matrix4(), _sq = new T.Quaternion(), _sv = V(), _sv2 = V(), _ss = V();
/**
 * Sode: o movimento do braço relativo ao peito (desde o repouso), só a parte de balanço (o eixo do braço
 * vai para onde foi); a torção em torno do eixo é descartada. Usa as matrizes dos ossos já posadas.
 */
function seguirSode(avatar, rig) {
  const bones = avatar.inst?.bones;
  const rc = avatar.restMatrix("chest");
  if (!bones || !rc) return;
  const chest = bones.get("chest");
  if (!chest) return;
  // Wc⁻¹·Wu = restC · chest⁻¹ · ua · restU⁻¹ (a raiz se cancela)
  _sm1.copy(chest.matrixWorld).invert();
  for (const r of rig) {
    const b = bones.get(r.osso), ru = avatar.restMatrix(r.osso);
    if (!b || !ru) continue;
    _sm2.multiplyMatrices(rc, _sm1).multiply(b.matrixWorld).multiply(_sm3.copy(ru).invert());
    _sm2.decompose(_sv, _sq, _ss);
    r.pivo.position.copy(r.ua).applyMatrix4(_sm2);
    _sv2.copy(r.dir).applyQuaternion(_sq);
    r.pivo.quaternion.setFromUnitVectors(r.dir, _sv2);
  }
}

/** chapéus (o elmo do modelo pode aparecer por baixo) e as bases com elmo saliente */
const CHAPEUS = new Set(["sugegasa", "sugegasaVelha", "kasaPalha", "jingasa"]);
const ELMO_SOB_CHAPEU = { lanceiro: 0.95, cav_leve: 0.95 };

/** partes do elmo dentro do elipsoide mantido (o nasal da celada do lanceiro, à frente do nariz) */
const ELMO_CAIXAS = {
  lanceiro: (M) => {
    const s = M.s, c = M.cab;
    return [
      new T.Box3(V(-0.022 * s, c.y + 0.005 * s, c.z + 0.1705 * s), V(0.022 * s, c.y + 0.095 * s, c.z + 0.3 * s)),
      new T.Box3(V(-0.022 * s, c.y + 0.095 * s, c.z + 0.147 * s), V(0.022 * s, c.y + 0.2 * s, c.z + 0.3 * s)),
    ];
  },
};

/** peças de cabeça que escondem o elmo europeu da malha (escala do crânio mantido) */
const OCULTA = { capuzRasgado: 0.98, shinobi: 0.92, zukin: 1.0, kabuto: 1, kabutoKuwagata: 1, cabeloPreso: 0.9 };

/** composição de cada traje (ids das peças) e o clipe de espera sugerido */
export const PRESETS = {
  heroi: { cabeca: "sugegasa", peito: "quimono", cintura: "obi", avental: "indigo:#1a2233", arma: "katana", arma2: "saya", clipe: "swIdle" },
  bandido: { cabeca: "capuzRasgado", peito: "quimonoGasto", cintura: "cintoCorda", arma: "katanaGasta", arma2: "sayaGasta", clipe: "swIdle" },
  lanceiroBandido: { cabeca: "kasaPalha", peito: "quimonoGasto", cintura: "cintoCorda", avental: "panoCinza:#3e3a33", arma: "yari", clipe: "spIdle" },
  ashigaru: { cabeca: "jingasa", peito: "okegawa", ombros: "sodeLeve", cintura: "kusazuriLeve", avental: "indigo:#222a3a", arma: "yari", clipe: "spIdle" },
  arqueiro: { cabeca: "jingasa", peito: "okegawaLeve", cintura: "kusazuriLeve", costas: "yebira", arma: "yumi", clipe: "arIdle" },
  shinobi: { cabeca: "shinobi", peito: "faixaShinobi", arma: "ninjato", arma2: "sayaNinjato", clipe: "swIdle" },
  samurai: { cabeca: "kabuto", rosto: "menpo", peito: "do", ombros: "sode", cintura: "kusazuri", arma: "katana", arma2: "saya", clipe: "swIdle" },
  ronin: { cabeca: "sugegasaVelha", peito: "mino", cintura: "obiGasto", arma: "katana", arma2: "wakizashiSaya", clipe: "swIdle" },
  sohei: { cabeca: "zukin", peito: "kesa", cintura: "obiBranco", arma: "naginata", clipe: "spIdle" },
  mestre: { cabeca: "cabeloPreso", peito: "quimonoFantasma", cintura: "obiFantasma", arma: "katanaLonga", arma2: "sayaFantasma", clipe: "swIdle", fantasma: true },
  brutamontes: { cabeca: "hachimaki", peito: "coleteCorda", arma: "kanabo", clipe: "swIdle" },
  comandante: { cabeca: "kabutoKuwagata", rosto: "menpoInteiro", peito: "doOrnado", ombros: "sodeOrnado", cintura: "kusazuriOrnado", costas: "sashimono", arma: "odachi", arma2: "saya", clipe: "swIdle" },
};

/**
 * Veste um avatar com um traje.
 * @param avatar  Avatar (units/Avatar.ts), já escalado
 * @param traje   id de PRESETS, ou { cabeca, rosto, peito, ombros, costas, cintura, arma, arma2 } (ids de peça)
 * @param opts    { chapeu: false (sem o chapéu), arma: id (troca a arma do preset: 'katana', 'odachi',
 *                'kanabo', 'yari', 'naginata', 'ninjato', 'wakizashi', 'yumi' ou um `modelo` de armas.js),
 *                ocultar: false (não recorta o elmo europeu da malha) }
 * @returns { pecas: {slot: Object3D}, arma, armaSec, update(dt, {speed}), chapeu(on), clipe }
 */
export function equiparTraje(avatar, traje, opts = {}) {
  const P = typeof traje === "string" ? PRESETS[traje] : traje;
  if (!P) throw new Error("traje inexistente: " + traje);
  const M = medidas(avatar);
  const s = M.s;
  const fantasma = !!(P.fantasma || opts.fantasma);
  const kits = new Map();
  const kitDe = (bone) => {
    let k = kits.get(bone);
    if (!k) kits.set(bone, (k = new Kit()));
    return k;
  };
  const extras = []; // peças animadas (não fundidas): [osso, Object3D]
  const animar = [];
  const sodeRig = [];
  const cab = kitDe("head");
  const peito = kitDe("chest");
  const chap = new Kit(); // o chapéu à parte (pode ser desligado)
  // recorte do elmo europeu (escala do elipsoide mantido) para as peças que cobrem a cabeça
  // chapéus sobre elmos europeus que aparecem por baixo da aba: tira o elmo e põe um pano (tenugui)
  const sobChapeu = CHAPEUS.has(P.cabeca) && ELMO_SOB_CHAPEU[avatar.variant];
  const ocultar = opts.ocultar === false ? null : (OCULTA[P.cabeca] ?? (sobChapeu || null));
  const Mh = ocultar ? cranioCanonico(M, ocultar) : M;
  // -------------------------------------------------------------- cabeça
  if (sobChapeu && ocultar) capuz(cab, Mh, { mat: P.cabeca === "jingasa" ? "indigo:#232a3a" : "panoCinza:#4a453c", folga: 0.004, rostoAberto: true, testa: 0.025, pico: 0.15, dobras: 0.5 });
  switch (P.cabeca) {
    case "sugegasa":
      sugegasa(chap, Mh, {});
      break;
    case "sugegasaVelha":
      sugegasa(chap, Mh, { mat: "palhaVelha", baixo: true, incl: 0.16, lado: -0.05, desfiado: 1, seed: 3, raio: 0.3, altura: 0.12 });
      break;
    case "kasaPalha":
      chapeuConico(chap, Mh, { raio: 0.24, altura: 0.12, mat: "palha", aro: "bambu", anelMat: "bambu", cordao: "corda", seg: 26, curva: 1.05, incl: 0.06, desfiado: 0.6, seed: 7 });
      break;
    case "jingasa":
      jingasaFerro(chap, Mh, {});
      break;
    case "hachimaki":
      hachimaki(cab, Mh, "panoBranco:#a59d8c");
      break;
    case "capuzRasgado":
      capuz(cab, Mh, { mat: "panoCinza", folga: 0.016, rostoAberto: true, dobras: 1.4, pico: 1.2 });
      manto(peito, M, { mat: "panoCinza", comp: 0.3, topo: 0.05, rasgado: 1, dobras: 1.6, seed: 5, frente: 0.85, lados: 0.75, inflar: 0.01 });
      break;
    case "shinobi": {
      const c = capuz(cab, Mh, { mat: "panoEscuro", folga: 0.006, faixa: "panoEscuro:#0e0f11", pico: 0.2, dobras: 0.6 });
      manto(peito, M, { mat: "panoEscuro", comp: 0.08, folga: 0.012, topo: 0.04, dobras: 0.4 });
      extras.push(["head", caudaPano(c, Mh, "panoEscuro", animar)]);
      break;
    }
    case "zukin": {
      const c = capuz(cab, Mh, { mat: "panoBranco", folga: 0.012, dobras: 1.6, olhos: 0.05, fenda: 0.032, pico: 1 });
      manto(peito, M, { mat: "panoBranco", comp: 0.27, topo: 0.05, dobras: 1.6, frente: 0.9, lados: 0.5, inflar: 0.01, seed: 2 });
      extras.push(["head", caudaPano(c, Mh, "panoBranco", animar, { largura: 0.09, comp: 0.3, rigido: 0.6 })]);
      break;
    }
    case "kabuto":
      kabuto(cab, Mh, { maedate: "lua", odoshi: "odoshi" });
      break;
    case "kabutoKuwagata":
      kabuto(cab, Mh, { maedate: "kuwagata", odoshi: "odoshiVermelho", shikoro: 5, largo: 1.25 });
      break;
    case "cabeloPreso":
      cabeloPreso(cab, Mh, "cabelo");
      break;
  }
  if (P.rosto === "menpo") menpo(cab, Mh, { odoshi: "odoshi" });
  if (P.rosto === "menpoInteiro") menpo(cab, Mh, { odoshi: "odoshiVermelho" });
  // -------------------------------------------------------------- tronco
  let D = null;
  switch (P.peito) {
    case "do":
      D = couraca(peito, M, { mat: "laca", lames: 5, amarracao: 22, odoshi: "odoshi", borda: "couroEscuro", friso: "ouro" });
      break;
    case "doOrnado":
      D = couraca(peito, M, { mat: "laca", lames: 5, amarracao: 26, odoshi: "odoshiVermelho", borda: "laca", friso: "ouro", folga: 0.022 });
      break;
    case "okegawa":
      D = couraca(peito, M, { mat: "laca", lames: 5, borda: "couroEscuro" });
      break;
    case "okegawaLeve":
      D = couraca(peito, M, { mat: "lacaMarrom", lames: 4, borda: "couroEscuro" });
      break;
    case "quimono":
      uwagi(peito, M, "indigo:#1d2638");
      golaQuimono(peito, M, "indigo:#1a2233");
      break;
    case "quimonoGasto":
      uwagi(peito, M, "panoCinza:#46413a", { abertura: 1.2 });
      golaQuimono(peito, M, "panoCinza:#3a362f");
      break;
    case "quimonoFantasma":
      golaQuimono(peito, M, "cabelo", { haori: "cabelo" });
      break;
    case "mino":
      mino(peito, M, {});
      break;
    case "kesa":
      kesa(peito, M, {});
      break;
    case "coleteCorda":
      coleteCorda(peito, M, {});
      break;
    case "faixaShinobi":
      uwagi(peito, M, "panoEscuro:#141518", { abertura: 1.5 });
      obi(peito, M, "panoEscuro:#101114", { no: false, alt: 0.06 });
      golaQuimono(peito, M, "panoEscuro:#0f1012", { juban: false });
      break;
  }
  // sode: presas ao ombro (no peito), giram com o braço só no balanço — a torção do braço não as leva
  const sodeOpts = {
    sode: { odoshi: "odoshi", lameBorda: "laca" },
    sodeLeve: { kebiki: false, mat: "laca", rows: 3, comp: 0.15, larg: 0.14, borda: "couroEscuro" },
    sodeOrnado: { mat: "laca", odoshi: "odoshiVermelho", lameBorda: "laca", borda: "ouro", comp: 0.26, larg: 0.21 },
  }[P.ombros];
  if (sodeOpts)
    for (const l of ["L", "R"]) {
      const k = new Kit();
      sode(k, M, l, sodeOpts);
      const ua = M["ua" + l];
      const mesh = k.build("sode" + l);
      mesh.position.copy(ua).negate();
      const pivo = new T.Group();
      pivo.name = "sodePivo" + l;
      pivo.position.copy(ua);
      pivo.add(mesh);
      extras.push(["chest", pivo]);
      sodeRig.push({ pivo, ua: ua.clone(), dir: M["fa" + l].clone().sub(ua).normalize(), osso: "upperarm_" + l });
    }
  switch (P.cintura) {
    case "kusazuri":
      kusazuri(kitDe, M, D ?? superficieDo(M), { mat: "laca", odoshi: "odoshi", rows: 5, n: 6, kebiki: true, lameBorda: "laca" });
      break;
    case "kusazuriLeve":
      kusazuri(kitDe, M, D ?? superficieDo(M), { mat: P.peito === "okegawaLeve" ? "lacaMarrom" : "laca", odoshi: "odoshi", rows: 3, n: 6, comp: 0.24, borda: "couroEscuro" });
      break;
    case "kusazuriOrnado":
      kusazuri(kitDe, M, D ?? superficieDo(M), { mat: "laca", odoshi: "odoshiVermelho", rows: 5, n: 6, comp: 0.3, kebiki: true, lameBorda: "laca", hishinui: "panoBranco" });
      break;
    case "obi":
      obi(kitDe("spineLow"), M, "panoCinza:#5b4a35");
      break;
    case "obiGasto":
      obi(kitDe("spineLow"), M, "panoCinza:#4a4238");
      break;
    case "obiBranco":
      obi(kitDe("spineLow"), M, "panoBranco:#bdb6a6", { alt: 0.09 });
      break;
    case "obiFantasma":
      obi(kitDe("spineLow"), M, "cabelo");
      break;
    case "cintoCorda":
      cintoCorda(kitDe("spineLow"), M, "corda");
      break;
  }
  if (P.avental) maedare(kitDe("hips"), M, P.avental, {});
  switch (P.costas) {
    case "yebira":
      yebira(peito, M, D, {});
      break;
    case "sashimono":
      extras.push(["chest", bandeira(sashimono(peito, M, D, {}), animar)]);
      break;
  }
  // -------------------------------------------------------------- corpo: fantasma e recorte do elmo
  let matF = null;
  if (fantasma) {
    matF = materialFantasma();
    const corpo = materialFantasma();
    corpo.userData.tempo = matF.userData.tempo;
    aplicarFantasma(avatar, corpo);
  }
  if (ocultar != null) ocultarElmo(avatar, M, ocultar, { caixas: ELMO_CAIXAS[avatar.variant]?.(M) });
  // -------------------------------------------------------------- prender as peças aos ossos
  const pecas = {};
  const nomes = { head: "gearHelm", chest: "gearArmor", spineLow: "trajeCintura", hips: "trajeQuadril", thigh_L: "trajeCoxaL", thigh_R: "trajeCoxaR", upperarm_L: "trajeBracoL", upperarm_R: "trajeBracoR" };
  const I = new T.Matrix4();
  const prender = (bone, g) => {
    const slot = nomes[bone] ?? "traje_" + bone;
    avatar.attachBound(slot, g, bone, I);
    pecas[slot] = g;
  };
  for (const [bone, kit] of kits) {
    if (kit.vazio && !extras.some(([b]) => b === bone)) continue;
    const g = kit.build(nomes[bone] ?? bone, matF);
    for (const [b, o] of extras) if (b === bone) g.add(o);
    prender(bone, g);
  }
  let chapeuObj = null;
  if (!chap.vazio) {
    chapeuObj = chap.build("chapeu", matF);
    avatar.attachBound("trajeChapeu", chapeuObj, "head", I);
    pecas.trajeChapeu = chapeuObj;
    // o Avatar reescreve .visible dos slots a cada troca de LOD: liga/desliga os filhos
    if (opts.chapeu === false) for (const c of chapeuObj.children) c.visible = false;
  }
  // -------------------------------------------------------------- armas
  const armaId = opts.arma ?? P.arma;
  let arma = null, armaSec = null;
  const naMao = (obj) => {
    avatar.attachObject("main", obj, "rightFist");
    return obj;
  };
  switch (armaId) {
    case "katana":
      // a espada de jornada (mesmo modelo dos dados), fundida por material: poucas chamadas de desenho
      arma = naMao(criarEspadaJornada(ARMAS.andarilho?.modelo ?? {}));
      break;
    case "katanaGasta":
      arma = naMao(criarEspadaJornada({ lamina: 0.7, curva: 0.02, largura: 0.032, cabo: 0.24, tsuba: "quadrada", fio: "#9a9c9a", tsukaCor: "#3a2c22", gasta: 1, tsubaMat: "ferroGasto" }));
      break;
    case "katanaLonga":
      arma = naMao(criarEspadaJornada({ lamina: 0.9, curva: 0.03, largura: 0.027, cabo: 0.3, tsuba: "redonda", fio: "#eef4f8", tsukaCor: "#d8dde4", hamon: true }));
      break;
    case "odachi":
      arma = naMao(criarOdachi());
      break;
    case "wakizashi":
      arma = naMao(criarWakizashi());
      break;
    case "ninjato":
      arma = naMao(criarNinjato());
      break;
    case "kanabo":
      arma = naMao(criarKanabo());
      break;
    case "yari":
      arma = criarYari();
      avatar.attachObject("main", arma, "twoHandLtoR");
      break;
    case "naginata":
      arma = criarNaginata();
      avatar.attachObject("main", arma, "twoHandLtoR");
      break;
    case "yumi":
      arma = adaptarYumi(avatar.equipBow()).obj;
      break;
    default:
      if (armaId && typeof armaId === "object") {
        const sw = criarEspadaJornada(armaId);
        arma = naMao(Array.isArray(sw) ? sw[0] : sw);
      }
  }
  // bainha na cintura esquerda: boca à frente, ponteira para trás e para baixo, fio para cima
  const presaBainha = (scab, slot, dx = 0, dy = 0, dz = 0, ang = 0) => {
    // a boca da bainha no obi, à frente do quadril esquerdo
    const yb = M.spineLow.y - 0.005 * s;
    const C = cinturaReal(M, yb, 0.06 * s, 0.022);
    const boca = C.at(1.05, yb, V()).add(V(dx * s, dy * s, dz * s));
    const dir = V(0.07, -0.62 - ang, -1).normalize(); // ~32° para baixo, atrás do quadril esquerdo
    const x = V(0, 1, 0).addScaledVector(dir, -dir.y).normalize();
    const m4 = new T.Matrix4().makeBasis(x, dir, V().crossVectors(x, dir)).setPosition(boca);
    avatar.attachBound(slot, scab, "hips", m4);
    pecas[slot] = scab;
    return scab;
  };
  // nas costas, atravessada (ōdachi, ninjatō): cabo sobre o ombro `lado`
  const nasCostas = (scab, slot, lado, ang = 0.55) => {
    const Dz = (D ? D.zB : M.tronco.zB) - 0.045 * s;
    const dir = V(lado * ang, -1, 0).normalize(); // para dentro da bainha: desce para o outro lado
    const z = V(0, 0, -1);
    const x = V().crossVectors(dir, z).normalize();
    const m4 = new T.Matrix4().makeBasis(x, dir, V().crossVectors(x, dir)).setPosition(V(lado * 0.1 * s, M.neck.y + 0.02 * s, Dz));
    avatar.attachBound(slot, scab, "chest", m4);
    pecas[slot] = scab;
    return scab;
  };
  switch (P.arma2) {
    case "saya":
      if (armaId === "odachi") {
        const sc = criarSayaJornada(ARMAS.tempestade.modelo, { cabo: false });
        armaSec = nasCostas(sc, "saya", -1, 0.62);
      } else {
        const sc = criarSayaJornada(ARMAS.andarilho?.modelo ?? {}, { cabo: false });
        armaSec = presaBainha(sc, "saya");
      }
      break;
    case "sayaGasta":
      armaSec = presaBainha(criarSayaJornada({ lamina: 0.7, curva: 0.02, largura: 0.032, sayaCor: "#3b3026", tsukaCor: "#3a2c22" }, { cabo: false }), "saya");
      break;
    case "sayaNinjato":
      armaSec = nasCostas(criarSayaJornada({ lamina: 0.5, curva: 0, largura: 0.033, sayaCor: "#121212", tsukaCor: "#121214" }, { cabo: false }), "saya", -1, 0.8);
      break;
    case "wakizashiSaya": {
      presaBainha(criarSayaJornada(ARMAS.andarilho?.modelo ?? {}, { cabo: false }), "saya");
      armaSec = presaBainha(criarSayaJornada(ARMAS.wakizashi.modelo, { cabo: true }), "wakizashi", -0.015, 0.022, 0.035, -0.1);
      break;
    }
    case "sayaFantasma":
      armaSec = presaBainha(criarSayaJornada({ lamina: 0.9, curva: 0.03, largura: 0.027 }, { cabo: false }), "saya");
      break;
  }
  if (fantasma) {
    for (const o of Object.values(pecas)) aplicarFantasma(o, matF);
    if (arma) aplicarFantasma(arma, matF);
  }
  // -------------------------------------------------------------- animação
  let t = 0;
  const update = (dt, state = {}) => {
    t += dt;
    for (const f of animar) f(dt, t, state);
    if (sodeRig.length) seguirSode(avatar, sodeRig);
    if (matF) matF.userData.tempo.value = t;
  };
  return {
    pecas,
    arma,
    armaSec,
    update,
    clipe: P.clipe,
    chapeu(on) {
      if (chapeuObj) for (const c of chapeuObj.children) c.visible = !!on;
    },
  };
}

/** cauda de pano atrás da cabeça (shinobi, sohei): fitas que ondulam (vértices atualizados) */
function caudaPano(c, M, mat, animar, o = {}) {
  const s = M.s;
  const n = 7;
  const largura = (o.largura ?? 0.05) * s;
  const comp = (o.comp ?? 0.42) * s;
  const tiras = o.tiras ?? 2;
  const g = new T.BufferGeometry();
  const pos = new Float32Array(tiras * (n + 1) * 2 * 3);
  const idx = [];
  for (let k = 0; k < tiras; k++)
    for (let i = 0; i < n; i++) {
      const a = (k * (n + 1) + i) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const ancora = V(0, c.cy + c.ry * 0.1, c.cz - c.rz + 0.004 * s);
  const mesh = new T.Mesh(g, material(mat));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  const no = new T.Mesh(new T.SphereGeometry(0.022 * s, 7, 5).scale(1.3, 0.9, 0.8), material(mat));
  no.position.copy(ancora).add(V(0, 0, -0.006 * s));
  const grp = new T.Group();
  grp.add(mesh, no);
  const rig = o.rigido ?? 0.35;
  const shape = (dt, t, st) => {
    const v = Math.min(1, (st.speed ?? 0) / 6);
    for (let k = 0; k < tiras; k++) {
      const side = tiras > 1 ? (k ? 1 : -1) : 0;
      let y = ancora.y, z = ancora.z - 0.01 * s;
      let ang = 0.3 + v * 0.9 * (1 - rig * 0.5);
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const wave = Math.sin(t * (4 + v * 7) - u * 4.5 + k * 1.3) * (0.12 + 0.35 * v) * u;
        const lat = Math.sin(t * 2.3 + u * 3 + k) * 0.03 * u * s + side * (0.012 + u * 0.03) * s;
        const a = (k * (n + 1) + i) * 6;
        const w = largura * (1 - u * 0.45) * 0.5;
        pos[a] = ancora.x - w + lat;
        pos[a + 1] = y;
        pos[a + 2] = z;
        pos[a + 3] = ancora.x + w + lat;
        pos[a + 4] = y;
        pos[a + 5] = z;
        const sg = comp / n;
        y -= Math.cos(ang + wave) * sg;
        z -= Math.sin(ang + wave) * sg;
        ang += 0.03;
      }
    }
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  };
  shape(0, 0, {});
  animar.push(shape);
  return grp;
}

/** bandeira do sashimono: plano subdividido que tremula (vértices atualizados) */
function bandeira(sm, animar) {
  const W = Math.abs(sm.x1 - sm.x0), H = sm.comp;
  const g = new T.PlaneGeometry(W, H, 6, 10);
  g.translate(-W / 2, -H / 2, 0);
  const base = g.getAttribute("position").array.slice();
  const mat = material("bandeira");
  mat.side = T.DoubleSide;
  const mesh = new T.Mesh(g, mat);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.rotation.y = Math.PI; // a face com o brasão olha para trás
  mesh.position.set(sm.x0, sm.yTop - 0.01, sm.z);
  const grp = new T.Group();
  grp.add(mesh);
  const p = g.getAttribute("position");
  const flap = (dt, t, st) => {
    const v = Math.min(1, (st.speed ?? 0) / 6);
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      const u = -x / W; // 0 na haste … 1 na ponta livre
      const k = Math.min(1, u * 1.2 + 0.15);
      p.setZ(i, Math.sin(t * (2.2 + v * 4) + u * 5 + y * 3) * (0.02 + 0.05 * v) * k + (0.03 + 0.12 * v) * u * u);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  };
  flap(0, 0, {});
  animar.push(flap);
  return grp;
}

// ============================================================================ ícones
/**
 * Ícone 2D de uma espada (vista lateral sobre fundo escuro) para o inventário. `modelo` = o campo
 * `modelo` de dados/armas.js (ou a própria arma). Devolve um dataURL PNG.
 */
export function criarIconeArma(modelo, size = 128) {
  const m = modelo?.modelo ?? modelo ?? {};
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const bg = g.createRadialGradient(size * 0.5, size * 0.45, size * 0.1, size * 0.5, size * 0.5, size * 0.75);
  bg.addColorStop(0, "#2b2a2c");
  bg.addColorStop(1, "#0d0c0e");
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = "rgba(200,170,110,.35)";
  g.lineWidth = Math.max(1, size / 96);
  g.strokeRect(size * 0.03, size * 0.03, size * 0.94, size * 0.94);
  const desenhar = (dx, dy, ang, escala) => {
    const L = m.lamina ?? 0.72, W = m.largura ?? 0.032, SORI = m.curva ?? 0.022, GRIP = m.cabo ?? 0.25;
    const total = L + GRIP + 0.06;
    // escala comum (a ōdachi enche o quadro; a wakizashi fica visivelmente curta)
    const k = (size * 1.22 * escala) / Math.max(1.0, Math.min(1.6, total) * 1.05 + 0.2);
    g.save();
    g.translate(size * 0.5 + dx, size * 0.5 + dy);
    g.rotate(ang);
    g.translate(-(L - GRIP) * 0.5 * k, 0);
    // x ao longo da espada (ponta para +x); fio para cima (−y), dorso curvando para baixo
    const off = (t) => SORI * t * t * k;
    const tr = 0.0145 * (0.8 + W * 6) * k;
    // tsuka: same (pele de raia) com a trança em losangos
    g.fillStyle = "#e9e3d4";
    g.fillRect(-GRIP * k - 0.03 * k, -tr, GRIP * k, tr * 2);
    g.fillStyle = m.tsukaCor ?? "#1c2733";
    const nw = Math.max(5, Math.round(GRIP / 0.03));
    for (let i = 0; i < nw; i++) {
      const x = -0.03 * k - ((i + 0.5) / nw) * GRIP * k;
      const h = (GRIP * k) / nw / 2;
      g.beginPath();
      g.moveTo(x - h * 1.05, -tr);
      g.lineTo(x, -tr * 0.15);
      g.lineTo(x - h * 1.05, tr);
      g.lineTo(x + h * 0.35, tr);
      g.lineTo(x + h * 1.2, 0);
      g.lineTo(x + h * 0.35, -tr);
      g.closePath();
      g.fill();
    }
    g.fillStyle = "#2a2826";
    g.fillRect(-GRIP * k - 0.045 * k, -tr * 1.1, 0.02 * k, tr * 2.2);
    g.fillRect(-0.035 * k, -tr * 1.1, 0.012 * k, tr * 2.2);
    // lâmina
    const N = 20;
    const kiss = Math.min(0.09, L * 0.1);
    const grad = g.createLinearGradient(0, -W * k, 0, W * k * 0.3);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.45, m.fio ?? "#d8dde2");
    grad.addColorStop(1, "#5d646b");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * (1 - kiss / L);
      g.lineTo(t * L * k, off(t) - W * (1 - 0.25 * t) * k);
    }
    g.quadraticCurveTo(L * k, off(1) - W * 0.5 * k, L * k, off(1));
    for (let i = N; i >= 0; i--) {
      const t = (i / N) * (1 - kiss / L);
      g.lineTo(t * L * k, off(t));
    }
    g.closePath();
    g.fill();
    g.strokeStyle = m.hamon ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.45)";
    g.lineWidth = Math.max(0.6, size / (m.hamon ? 110 : 160));
    g.beginPath();
    for (let i = 0; i <= 30; i++) {
      const t = (i / 30) * (1 - kiss / L);
      const y = off(t) - W * (1 - 0.25 * t) * k * (0.55 + 0.12 * Math.sin(i * 1.9));
      i ? g.lineTo(t * L * k, y) : g.moveTo(t * L * k, y);
    }
    g.stroke();
    g.strokeStyle = "rgba(20,22,26,.8)";
    g.lineWidth = Math.max(0.6, size / 160);
    g.beginPath();
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      i ? g.lineTo(t * L * k, off(t)) : g.moveTo(0, 0);
    }
    g.stroke();
    // habaki e tsuba
    g.fillStyle = "#b8923f";
    g.fillRect(-0.004 * k, -W * k * 1.05, 0.026 * k, W * k * 1.15);
    const tsR = 0.04 * (0.85 + W * 5) * k;
    g.fillStyle = "#3b3633";
    g.strokeStyle = "#141212";
    g.lineWidth = Math.max(1, size / 128);
    g.beginPath();
    if (m.tsuba === "quadrada") g.rect(-0.022 * k, -tsR * 0.9, 0.012 * k, tsR * 1.8);
    else if (m.tsuba === "flor") {
      g.ellipse(-0.016 * k, -tsR * 0.48, 0.008 * k, tsR * 0.55, 0, 0, Math.PI * 2);
      g.ellipse(-0.016 * k, tsR * 0.48, 0.008 * k, tsR * 0.55, 0, 0, Math.PI * 2);
    } else g.ellipse(-0.016 * k, 0, 0.007 * k, tsR, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  };
  if (m.par) {
    desenhar(-size * 0.04, size * 0.02, -0.55, 0.85);
    desenhar(size * 0.04, size * 0.02, -Math.PI + 0.55, 0.85);
  } else desenhar(0, 0, -Math.PI / 4, 1);
  return c.toDataURL("image/png");
}

/** modelos das armas da jornada (prévia/ícones) */
export const MODELOS_ARMAS = Object.values(ARMAS).map((a) => ({ id: a.id, ...a.modelo }));
