// Exporta os personagens do Lâmina (todos os visuais usados pelo jogo) para glTF binário (.glb),
// para o porte em Godot (lamina-godot/assets/personagens/). Página: /exportar-godot.html, guiada por
// lamina-godot/tools/exportar-personagens.cjs (Playwright), que recebe os arquivos e os grava.
//
// Cada visual (look) é montado exatamente como `createView` (src/lamina/main.js) monta o ator:
// variante do modelo, tinta, escala (1,82 m × foe.scale / altura do esqueleto), traje e arma. Depois:
//  - a malha LOD0 sai com o esqueleto; a tinta por classe (canal R do ORM) é assada no albedo;
//  - cada peça de equipamento (traje, arma, bainha, arco, aljava) é presa sob o osso que ela segue,
//    com a matriz local = inverse(osso.matrixWorld) × peça.matrixWorld (repouso);
//  - todos os clipes do Avatar (clipsFor + extraClips da variante) viram animações glTF com os mesmos
//    nomes; peças que não são rígidas em relação ao osso (lança nas duas mãos, sode, arco com corda)
//    ganham trilhas próprias, amostradas do avatar vivo em cada quadro do clipe.
// Nada aqui muda o jogo: só lê os mesmos módulos que main.js usa.
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { CharacterAssets } from "../../units/CharacterAssets";
import { Avatar } from "../../units/Avatar";
import { EquipmentMaterials, BowRig, createTool } from "../../units/Equipment";
import { BLADE_KAEL_CLIPS, BLADE_FOE_CLIPS } from "../../anim/BladeClips";
import { NEVOA_CLIPS } from "../../anim/NevoaClips";
import { DUNAS_CLIPS } from "../../anim/DunasClips";
import { GENERAL_CLIPS } from "../../anim/GeneralClips";
import { FOES } from "../sim.js";
import { createCleaver } from "../nevoa/cleaver.js";
import { equipGeneral } from "../general/view.js";
import { createKatana, createScabbard } from "../general/katana.js";
import {
  equiparTraje, criarEspadaJornada, criarSayaJornada, criarIconeArma, criarYari, criarNaginata, criarKanabo, criarYumi,
  criarOdachi, criarWakizashi, criarNinjato, TINTAS,
} from "../jornada/kit/trajes.js";
import { ARMAS as ARMAS_J } from "../jornada/dados/armas.js";
import { INIMIGOS } from "../jornada/dados/inimigos.js";
import { registrarAnimacoes, levaClipe } from "./animacoes.js";
import { LOOKS_MORTOS } from "./mortos.js";
import { fundirEquipamento } from "./fundir.js";

const log = (...s) => {
  const el = document.getElementById("log");
  if (el) el.textContent += s.join(" ") + "\n";
  console.log(...s);
};

// ------------------------------------------------------------------------------ clipes (igual a main.js)
Avatar.extraClips = {
  kael: BLADE_KAEL_CLIPS,
  espadachim: { ...BLADE_FOE_CLIPS, ...NEVOA_CLIPS },
  lanceiro: BLADE_FOE_CLIPS,
  pirata_saqueador: { ...BLADE_FOE_CLIPS, ...DUNAS_CLIPS },
  pirata_veterano: BLADE_FOE_CLIPS,
  pirata_capitao: BLADE_FOE_CLIPS,
  cav_pesada: { ...BLADE_FOE_CLIPS, ...GENERAL_CLIPS },
  arqueiro: BLADE_FOE_CLIPS,
  branor: BLADE_FOE_CLIPS,
  cav_leve: BLADE_FOE_CLIPS,
};
for (const v of ["espadachim", "lanceiro", "arqueiro", "branor", "pirata_veterano", "cav_pesada"]) {
  const { blKick, blSpin, blThrust, blHeavy, blCutL3, blLeapCleave } = BLADE_KAEL_CLIPS;
  Avatar.extraClips[v] = { ...Object.fromEntries(Object.entries({ blKick, blSpin, blThrust, blHeavy, blCutL3, blLeapCleave }).filter(([, c]) => c)), ...Avatar.extraClips[v] };
}
// clipes novos e exportados do herói (animacoes.js): levaClipe() diz qual visual leva cada um
registrarAnimacoes(Avatar.extraClips);

const TINTS = {
  kael: { primary: "#2d3a55", secondary: "#9c2b25" },
  espadachim: { primary: "#5a1f1f", secondary: "#2b2524" },
  lanceiro: { primary: "#6b2a1c", secondary: "#2b2524" },
};
const tintOf = (variant, foe) => {
  const t = foe?.tint ?? TINTS[variant] ?? TINTS.espadachim;
  return { primary: t.primary, secondary: t.secondary, skin: t.skin ?? "#d9a57c", hair: t.hair ?? (variant === "kael" ? "#2a1c14" : "#3a2a20") };
};

// ------------------------------------------------------------------------------ visuais
/** os visuais que o jogo mostra (heroi = jornada; kael = arena), na ordem dos arquivos */
const ARENA = ["soldado", "lanceiro", "bruto", "capitao", "nevoa", "nevoaClone", "dunas", "dunasClone", "general"];
export const LOOKS = [
  { id: "heroi", variant: "kael", hero: true, jornada: true, nota: "herói da jornada: Kael + traje 'heroi' + katana do andarilho (arma equipada padrão)" },
  { id: "kael", variant: "kael", hero: true, jornada: false, nota: "herói da arena (Lâmina clássico): espada do Kael, aljava e arco" },
  ...Object.entries(INIMIGOS).map(([k, F]) => ({ id: k, variant: F.model, foe: F, type: k, nota: `jornada: ${F.name} (traje '${F.traje}')` })),
  ...ARENA.filter((k) => FOES[k]).map((k) => ({ id: k, variant: FOES[k].model, foe: FOES[k], type: k, nota: `arena/desafio: ${FOES[k].name}` })),
  // Mortos da Mata (mortos.js): humanos de 58 ossos com traje podre e ganchos de montagem/albedo
  ...LOOKS_MORTOS,
];

const assets = new CharacterAssets();
let eq = null;
const texCache = new Map();

async function init() {
  if (eq) return;
  const tl = new T.TextureLoader();
  const tex = async (n, srgb = true) => {
    const t = await tl.loadAsync(`./textures/${n}.webp`);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const [bark, bn] = await Promise.all([tex("bark_albedo"), tex("bark_normal", false)]);
  eq = new EquipmentMaterials(bark, bn, new T.Color("#7a1a1a"));
  const variants = [...new Set(LOOKS.map((l) => l.variant))];
  await assets.load(variants, 1);
  log("variantes carregadas:", variants.join(", "));
}

function makeAvatar(variant, foe) {
  const t = tintOf(variant, foe);
  const a = new Avatar(assets, variant, { primary: new T.Color(t.primary), secondary: new T.Color(t.secondary), skin: new T.Color(t.skin), hair: new T.Color(t.hair) }, eq);
  const H = 1.82 * (foe?.scale ?? 1) * (variant === "kael" ? 1.02 : 1);
  a.root.scale.setScalar(H / a.rig.height);
  return { a, H };
}

/** monta o visual como `createView` (main.js) — devolve o avatar, a arma, o traje e o arco */
function buildLook(look) {
  const foe = look.foe;
  const variant = look.variant;
  const { a, H } = makeAvatar(variant, foe);
  const actor = { F: foe, type: look.type };
  const kind = variant === "kael" ? "kael" : foe?.view === "du" ? "du" : foe?.view === "gn" ? "gn" : foe?.traje ? (foe.view === "sp" ? "sp" : variant === "arqueiro" ? "ar" : "sw") : foe?.brain ? "nv" : actor.type === "lanceiro" ? "sp" : "sw";
  let weapon = null, traje = null, gear = null, bowHand = null;
  if (foe?.traje) {
    traje = equiparTraje(a, foe.traje);
    weapon = traje.arma ?? null;
  } else if (kind === "kael") {
    weapon = a.equip("main", "kaelSword", "rightFist");
    a.equip("quiver", "quiver", "back");
    a.equipBow();
    a.bowStowed = true;
    if (look.jornada) {
      traje = equiparTraje(a, "heroi", { arma: { ...(ARMAS_J.andarilho?.modelo ?? {}), par: false } });
      if (traje.arma) weapon = traje.arma;
    }
    // o arco na mão (troca de arma): segunda cópia, posta entre as mãos como o Avatar faz
    bowHand = new BowRig(eq);
    a.root.add(bowHand.obj);
  } else if (kind === "sp") weapon = a.equip("main", "spear", "twoHandLtoR");
  else if (kind === "du") {
    // sem arma: a areia é a arma
  } else if (kind === "gn") {
    gear = equipGeneral(a);
    weapon = gear.sword;
  } else if (kind === "nv") {
    weapon = createCleaver();
    a.attachObject("main", weapon, "rightFist");
  } else {
    weapon = a.equip("main", actor.type === "bruto" ? "barbSword" : actor.type === "capitao" ? "longSword" : "sword", "rightFist");
    if (actor.type === "soldado") a.equip("shield", "shield", "leftArm");
  }
  a.update(0, 5, true);
  return { a, H, kind, weapon, traje, gear, bowHand, variant };
}

// ------------------------------------------------------------------------------ utilidades
const GRIP_BONE = { rightFist: "grip_R", leftArm: "hand_L", back: "back", backFlat: "back", shoulder: "carryShoulder", head: "head", chest: "chest", cloak: "chest", twoHandHeadR: "grip_R", twoHandLtoR: "grip_R", lance: "grip_R", basket: "grip_R" };
const boneOfSlot = (s) => (s.grip === "bound" ? s.bone : GRIP_BONE[s.grip] ?? "hipLeft");
const safe = (s) => String(s).replace(/[^A-Za-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "") || "no";

function restBones(a) {
  for (const [n, b] of a.inst.bones) {
    const r = a._restTRS.get(n);
    b.position.copy(r.p);
    b.quaternion.copy(r.q);
    b.scale.copy(r.s);
  }
}

/** pose: osso em repouso, trilhas do clipe avaliadas em `t`, depois o Avatar recoloca o equipamento */
function poseAt(L, clip, t) {
  const a = L.a;
  restBones(a);
  if (clip) {
    clip._interp ??= clip.tracks.map((tr) => [tr, tr.createInterpolant()]);
    for (const [tr, ip] of clip._interp) {
      const [name, prop] = tr.name.split(".");
      const b = a.inst.bones.get(name);
      if (!b) continue;
      const v = ip.evaluate(Math.min(t, clip.duration));
      if (prop === "quaternion") b.quaternion.set(v[0], v[1], v[2], v[3]).normalize();
      else if (prop === "position") b.position.set(v[0], v[1], v[2]);
      else if (prop === "scale") b.scale.set(v[0], v[1], v[2]);
    }
  }
  a.inst.root.updateMatrixWorld(true);
  placeAll(L, clip);
}

function placeAll(L, clip) {
  const a = L.a;
  if (a.bow) a.bow.lastTension = 0; // sem a oscilação de soltura (relógio de parede)
  a.update(0, 5, true);
  if (L.bowHand) {
    const back = a.bow;
    a.bow = L.bowHand;
    a.bowStowed = false;
    L.bowHand.lastTension = 0;
    a.placeEquipment();
    a.bow = back;
    a.bowStowed = true;
  }
  a.root.updateMatrixWorld(true);
  if (L.traje?.update) {
    L.traje.update(0, { speed: 0 });
    a.root.updateMatrixWorld(true);
  }
  void clip;
}

const _m1 = new T.Matrix4(), _m2 = new T.Matrix4();
/** peças presas (raiz da peça + osso que ela segue) */
function attachments(L) {
  const a = L.a;
  const out = [];
  for (const [slot, s] of a.slots) out.push({ slot, obj: s.obj, bone: boneOfSlot(s), grip: s.grip });
  if (a.bow) out.push({ slot: L.bowHand ? "arco_costas" : "arco", obj: a.bow.obj, bone: L.bowHand ? "back" : "grip_L", grip: L.bowHand ? "bowBack" : "bow" });
  if (L.bowHand) out.push({ slot: "arco_mao", obj: L.bowHand.obj, bone: "grip_L", grip: "bow" });
  return out;
}

function localOf(L, att) {
  const b = L.a.inst.bones.get(att.bone);
  _m1.copy(b.matrixWorld).invert();
  return _m2.multiplyMatrices(_m1, att.obj.matrixWorld).clone();
}

const trsOf = (m) => {
  const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
  m.decompose(p, q, s);
  return [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
};
const trsOfNode = (o) => [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z];
const differs = (A, B, eps = 2e-5) => {
  // quaternions: q e −q são a mesma rotação
  const dq = Math.abs(A[3] * B[3] + A[4] * B[4] + A[5] * B[5] + A[6] * B[6]);
  if (1 - dq > eps) return true;
  for (const i of [0, 1, 2, 7, 8, 9]) if (Math.abs(A[i] - B[i]) > eps) return true;
  return false;
};

// ------------------------------------------------------------------------------ textura do corpo (tinta assada)
async function imageData(url, size) {
  const img = await createImageBitmap(await (await fetch(url)).blob());
  const c = document.createElement("canvas");
  c.width = c.height = size ?? img.width;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, c.width, c.height);
  return { canvas: c, data: g.getImageData(0, 0, c.width, c.height), w: c.width, h: c.height };
}
const S2L = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const L2S = (x) => {
  x = Math.max(0, Math.min(1, x));
  return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));
};
const sstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// tamanhos das texturas no GLB (APK): normal e ORM 512; albedo 1024 no herói e nos chefes/mini chefes,
// 512 nos inimigos comuns. A tinta é assada sobre as fontes em 1024 e só depois reduzida.
const TEX_SIZE = 1024; // leitura das fontes (e teto do GLTFExporter)
const TEX_NRM_ORM = 512;
const TEX_ALB_COMUM = 512;
const ALBEDO_1024 = new Set(["heroi", "kael", "ronin", "sohei", "mestre", "comandante", "capitao", "nevoa", "dunas", "dunasClone", "general"]);
const albedoSize = (id) => (ALBEDO_1024.has(id) ? TEX_SIZE : TEX_ALB_COMUM);
/** reduz um canvas (filtro de alta qualidade do navegador) */
function shrink(canvas, size) {
  if (canvas.width <= size) return canvas;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(canvas, 0, 0, size, size);
  return c;
}
async function variantTextures(variant) {
  let c = texCache.get(variant);
  if (c) return c;
  const base = `./characters/${variant}`;
  const [alb, orm, nrm] = await Promise.all([imageData(`${base}_albedo.webp`, TEX_SIZE), imageData(`${base}_orm.webp`, TEX_SIZE), imageData(`${base}_normal.webp`, TEX_SIZE)]);
  const mk = (canvas, srgb, name) => {
    const t = new T.CanvasTexture(canvas);
    t.flipY = false;
    t.name = name;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  c = { alb, orm, nrm, ormTex: mk(shrink(orm.canvas, TEX_NRM_ORM), false, `${variant}_orm`), nrmTex: mk(shrink(nrm.canvas, TEX_NRM_ORM), false, `${variant}_normal`), mk };
  texCache.set(variant, c);
  return c;
}

/** albedo com a tinta do personagem (o mesmo cálculo do shader de createCharacterMaterial) */
async function bakedAlbedo(look, L) {
  const V = await variantTextures(L.variant);
  // piratas: albedo sem tinta, compartilhado pela variante (tamanho: 1024 se algum chefe usa a variante)
  if (L.variant.startsWith("pirata_")) {
    const big = LOOKS.some((l) => l.variant === L.variant && ALBEDO_1024.has(l.id));
    return V.mk(shrink(V.alb.canvas, big ? TEX_SIZE : TEX_ALB_COMUM), true, `${L.variant}_albedo`);
  }
  const t = tintOf(L.variant, look.foe);
  const lin = (hex) => new T.Color(hex).toArray(); // Color.set converte sRGB → linear (ColorManagement)
  const tints = [lin(t.skin), lin(t.hair), lin(t.primary), lin(t.secondary), [1, 1, 1]];
  const A = V.alb.data.data, O = V.orm.data.data;
  const c = document.createElement("canvas");
  c.width = V.alb.w;
  c.height = V.alb.h;
  const g = c.getContext("2d");
  const out = g.createImageData(c.width, c.height);
  const D = out.data;
  const prim = tints[2];
  for (let i = 0; i < A.length; i += 4) {
    const ar = S2L[A[i]], ag = S2L[A[i + 1]], ab = S2L[A[i + 2]];
    const ci = Math.min(4, Math.floor((O[i] / 255) * 4 + 0.5));
    const tn = tints[ci];
    const cloth = ci === 4 ? sstep(0.008, 0.055, ar - 2.45 * ag) * sstep(-0.009, 0.015, ab - 0.43 * ag) : 0;
    const k = 0.24 + 3.5 * ar;
    D[i] = L2S(ar * tn[0] * (1 - cloth) + prim[0] * k * cloth);
    D[i + 1] = L2S(ag * tn[1] * (1 - cloth) + prim[1] * k * cloth);
    D[i + 2] = L2S(ab * tn[2] * (1 - cloth) + prim[2] * k * cloth);
    D[i + 3] = 255;
  }
  look.albedo?.(D, c.width, c.height, O); // mortos.js: podridão assada
  g.putImageData(out, 0, 0);
  return V.mk(shrink(c, albedoSize(look.id)), true, `${look.id}_albedo`);
}

// ------------------------------------------------------------------------------ recorte do elmo (assado)
/** posição-da-geometria → espaço da raiz em repouso (como trajes.js `matrizRepouso`) */
function restGeoMatrix(a, mesh) {
  a.root.updateMatrixWorld(true);
  const rootInv = a.root.matrixWorld.clone().invert();
  const sk = mesh.skeleton;
  const b0 = sk.bones.findIndex((b) => a.restMatrix(b.name));
  const D = new T.Matrix4().multiplyMatrices(a.root.matrixWorld, a.restMatrix(sk.bones[b0].name)).multiply(sk.boneInverses[b0]);
  return rootInv.multiply(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(D).multiply(mesh.bindMatrix);
}

/** o shader do traje descarta a parte do elmo europeu sob a peça japonesa: aqui os triângulos saem da malha */
function bakeHelmetCut(a, mesh, U) {
  const g = mesh.geometry;
  const pos = g.getAttribute("position");
  const M = restGeoMatrix(a, mesh);
  const C = U.uTjC.value, R = U.uTjR.value, Y = U.uTjY.value, S = U.uTjS.value;
  const B0 = U.uTjB0.value, B1 = U.uTjB1.value;
  const v = new T.Vector3();
  const drop = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(M);
    const dx = (v.x - C.x) / R.x, dy = (v.y - C.y) / R.y, dz = (v.z - C.z) / R.z;
    let d = v.y > Y + S * Math.max(0, v.z - C.z) && dx * dx + dy * dy + dz * dz > 1;
    for (let k = 0; k < 3 && !d; k++) if (v.x > B0[k].x && v.y > B0[k].y && v.z > B0[k].z && v.x < B1[k].x && v.y < B1[k].y && v.z < B1[k].z) d = true;
    drop[i] = d ? 1 : 0;
  }
  const idx = g.index.array;
  const keep = [];
  let removed = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const n = drop[idx[i]] + drop[idx[i + 1]] + drop[idx[i + 2]];
    if (n >= 2) removed++;
    else keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const ng = new T.BufferGeometry();
  for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at);
  ng.setIndex(keep);
  ng.boundingBox = g.boundingBox;
  ng.boundingSphere = g.boundingSphere;
  mesh.geometry = ng;
  return removed;
}

// ------------------------------------------------------------------------------ malha sem quantização
/**
 * As malhas vêm com KHR_mesh_quantization (posições −1…1, metros nas matrizes inversas de ligação), que o
 * Godot não importa. Aqui a malha passa para metros no espaço do modelo em repouso: p' = G·p com
 * G = M⁻¹·(osso₀·inversa₀)·bind, e cada inversa vira inversaᵢ·bind·G⁻¹ — o skinning fica idêntico
 * (osso·inversa'·p' = osso·inversa·bind·p) mesmo que algum osso tenha sido ligado noutra pose.
 */
function dequantBody(mesh) {
  const sk = mesh.skeleton;
  const B = mesh.bindMatrix.clone();
  const M = mesh.matrixWorld.clone();
  const K0 = new T.Matrix4().multiplyMatrices(sk.bones[0].matrixWorld, sk.boneInverses[0]);
  const G = M.clone().invert().multiply(K0).multiply(B);
  const Gi = G.clone().invert();
  const nm = new T.Matrix3().getNormalMatrix(G);
  const g = mesh.geometry;
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal");
  const P = new Float32Array(pos.count * 3), N = new Float32Array(pos.count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(G).toArray(P, i * 3);
    v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize().toArray(N, i * 3);
  }
  const ng = new T.BufferGeometry();
  ng.setAttribute("position", new T.BufferAttribute(P, 3));
  ng.setAttribute("normal", new T.BufferAttribute(N, 3));
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") ng.setAttribute(k, g.getAttribute(k));
  ng.setIndex(g.index);
  ng.computeBoundingBox();
  ng.computeBoundingSphere();
  mesh.geometry = ng;
  mesh.bind(new T.Skeleton(sk.bones, sk.boneInverses.map((bi) => bi.clone().multiply(B).multiply(Gi))), new T.Matrix4());
}

// ------------------------------------------------------------------------------ exportação de um visual
const FPS = 30;

/** monta a cena de exportação e as animações; devolve { glb (ArrayBuffer), meta } */
export async function exportLook(id, opts = {}) {
  await init();
  const look = LOOKS.find((l) => l.id === id);
  if (!look) throw new Error("visual inexistente: " + id);
  const L = buildLook(look);
  look.antes?.(L); // mortos.js: materiais podres, lança quebrada, trilhas de desmembramento
  const a = L.a;
  // amostragem com a raiz em escala 1: o Avatar tira a rotação da raiz com setFromRotationMatrix de uma
  // matriz com escala (quaternion não unitário → arma levemente distorcida); em escala 1 o encaixe é exato
  const gameScale = a.root.scale.x;
  a.root.scale.setScalar(1);
  a.root.updateMatrixWorld(true);
  // repouso dos ossos (o Avatar não anima nada antes do primeiro clipe)
  a._restTRS = new Map([...a.inst.bones].map(([n, b]) => [n, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }]));
  poseAt(L, null, 0);
  const atts = attachments(L);
  const notes = [];
  // nomes estáveis e únicos para as peças (e para os nós dentro delas)
  const used = new Set([...a.inst.bones.keys()]);
  const uniq = (n) => {
    let s = safe(n), k = 2;
    while (used.has(s)) s = safe(n) + "_" + k++;
    used.add(s);
    return s;
  };
  for (const at of atts) {
    at.name = uniq(at.slot.startsWith("arco") ? at.slot : "slot_" + at.slot);
    at.obj.name = at.name;
    // a flecha encaixada depende do estado do jogo (não do clipe): sai do arco (armas/flecha*.glb)
    if (at.grip === "bow" || at.grip === "bowBack") {
      const bow = at.slot === "arco_mao" ? L.bowHand : a.bow;
      bow.arrow.removeFromParent();
    }
    at.inner = [];
    at.obj.traverse((o) => {
      if (o === at.obj) return;
      o.name = uniq(at.name + "_" + (o.name || o.type));
      at.inner.push(o);
    });
    at.rest = localOf(L, at);
    at.restInner = at.inner.map(trsOfNode);
  }
  // ------------------------------------------------------------ amostragem dos clipes
  // opts.clips: lista exata; opts.manter: nomes que o jogo usa (lista do driver) — fica o que está nela ou
  // nos extraClips do Lâmina para a variante (os golpes próprios do jogo); o resto (clipes do RTS) sai
  const extra = Avatar.extraClips[look.variant] ?? {};
  const keepClip = (n) => (!levaClipe(n, look) ? false : opts.clips ? opts.clips.includes(n) : !opts.manter || opts.manter.includes(n) || n in extra);
  const allClips = [...a.clips.values()];
  const clips = allClips.filter((c) => keepClip(c.name));
  const droppedClips = allClips.filter((c) => !keepClip(c.name)).map((c) => c.name);
  const samples = new Map(); // clip → { times, att: [[trs...]], inner: [[[trs...]]] }
  const varies = atts.map(() => false);
  const variesInner = atts.map((at) => at.inner.map(() => false));
  for (const clip of clips) {
    const times = clip.tracks.find((t) => t.name === "hips.position")?.times ?? Float32Array.from({ length: Math.max(2, Math.round(clip.duration * FPS) + 1) }, (_, i, ) => i);
    const tt = Array.from(times);
    const rec = { times: tt, att: atts.map(() => []), inner: atts.map((at) => at.inner.map(() => [])) };
    for (const t of tt) {
      poseAt(L, clip, t);
      atts.forEach((at, i) => {
        const v = trsOf(localOf(L, at));
        rec.att[i].push(v);
        if (!varies[i] && differs(v, trsOf(at.rest))) varies[i] = true;
        at.inner.forEach((o, j) => {
          const w = trsOfNode(o);
          rec.inner[i][j].push(w);
          if (!variesInner[i][j] && differs(w, at.restInner[j])) variesInner[i][j] = true;
        });
      });
    }
    samples.set(clip, rec);
  }
  // ------------------------------------------------------------ cena de exportação
  restBones(a);
  a.inst.root.updateMatrixWorld(true);
  poseAt(L, null, 0);
  const root = a.root;
  root.scale.setScalar(gameScale);
  root.name = safe(look.id);
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  // só a LOD0
  const body = a.inst.lods[0];
  for (const m of a.inst.lods.slice(1)) m.removeFromParent();
  body.visible = true;
  body.name = "corpo";
  a.inst.root.name = "modelo";
  // recorte do elmo europeu (shader do traje) → triângulos removidos
  const U = body.material.userData?.trajeOculta;
  if (U) {
    const n = bakeHelmetCut(a, body, U);
    notes.push(`recorte do elmo europeu assado na malha (${n} triângulos removidos)`);
  }
  root.updateMatrixWorld(true);
  dequantBody(body);
  // material do corpo
  const fantasma = !!look.foe?.fantasma;
  if (fantasma) {
    const fm = body.material;
    const m = new T.MeshStandardMaterial({ name: "corpo_fantasma", color: fm.color, emissive: fm.emissive, emissiveIntensity: fm.emissiveIntensity, roughness: fm.roughness, metalness: fm.metalness, transparent: true, opacity: fm.opacity, side: T.DoubleSide });
    body.material = m;
    notes.push("FANTASMA (mestre): corpo, peças e arma com material translúcido (alpha 0,62, emissivo azul). No navegador o shader soma um brilho de recorte (fresnel: edge = pow(1 − |N·V|, 2,2); emissão += vec3(.55,.8,1) × edge × (1,1 + .5·onda); alpha × (.55 + .45·edge + .1·onda), onda = .5 + .5·sin(y_view·9 + t·2,1)). No Godot: res://assets/personagens/fantasma.gdshader, aplicado pelo script de pós-importação (importar_personagem.gd).");
  } else {
    const src = body.material;
    const V = await variantTextures(L.variant);
    const m = new T.MeshStandardMaterial({
      name: "corpo_" + safe(look.id), map: await bakedAlbedo(look, L), normalMap: V.nrmTex, normalScale: new T.Vector2(1, -1),
      roughnessMap: V.ormTex, metalnessMap: V.ormTex, roughness: 1, metalness: 1, side: src.side,
    });
    body.material = m;
  }
  // reparentar as peças sob os ossos (repouso)
  const metaAtt = [];
  atts.forEach((at, i) => {
    const bone = a.inst.bones.get(at.bone);
    at.obj.removeFromParent();
    bone.add(at.obj);
    at.obj.matrixAutoUpdate = true;
    at.rest.decompose(at.obj.position, at.obj.quaternion, at.obj.scale);
    at.inner.forEach((o, j) => {
      const r = at.restInner[j];
      o.position.set(r[0], r[1], r[2]);
      o.quaternion.set(r[3], r[4], r[5], r[6]);
      o.scale.set(r[7], r[8], r[9]);
    });
    const tr = trsOf(at.rest);
    metaAtt.push({
      slot: at.slot, no: at.name, osso: at.bone, encaixe: at.grip, animado: varies[i] || variesInner[i].some(Boolean),
      local: { t: tr.slice(0, 3).map(r6), q: tr.slice(3, 7).map(r6), s: tr.slice(7, 10).map(r6) },
      nosAnimados: at.inner.filter((_, j) => variesInner[i][j]).map((o) => o.name),
    });
  });
  root.updateMatrixWorld(true);
  // orçamento do celular (fundir.js): equipamento parado numa malha com pele e arma numa malha, atlas de paleta
  let lodMeta = null;
  if (!fantasma && opts.fundir !== false) {
    const f = await fundirEquipamento({ body, atts, varies, variesInner, root, manterSaya: !!L.gear, id: safe(look.id) });
    atts.forEach((at, i) => at.fundido && (metaAtt[i].fundido = true));
    lodMeta = f.lod;
    notes.push(`fundido (fundir.js): ${f.antes.malhas} malhas/${f.antes.materiais} materiais → ${f.depois.malhas}/${f.depois.materiais} (com corpo_lod1/2); corpo + peças numa malha com pele e um material (atlas_${safe(look.id)}: corpo em cima, ${f.celulas} cores na paleta embaixo); as peças com "fundido": true não têm mais nó próprio${f.uvFora ? `; ${f.uvFora} vértices do corpo com UV fora de 0..1 (presos na borda)` : ""}`);
  }
  // ------------------------------------------------------------ animações
  const outClips = [];
  for (const clip of clips) {
    const rec = samples.get(clip);
    const tracks = clip.tracks.map((t) => t.clone());
    const times = Float32Array.from(rec.times);
    const push = (name, arr) => {
      const P = new Float32Array(arr.length * 3), Q = new Float32Array(arr.length * 4), S = new Float32Array(arr.length * 3);
      let prev = null;
      arr.forEach((v, k) => {
        P.set(v.slice(0, 3), k * 3);
        let q = v.slice(3, 7);
        if (prev && prev[0] * q[0] + prev[1] * q[1] + prev[2] * q[2] + prev[3] * q[3] < 0) q = q.map((x) => -x);
        Q.set(q, k * 4);
        prev = q;
        S.set(v.slice(7, 10), k * 3);
      });
      tracks.push(new T.VectorKeyframeTrack(name + ".position", times, P), new T.QuaternionKeyframeTrack(name + ".quaternion", times, Q));
      // escala autoral do clipe (ex.: slot_main some no desmembramento) vence a amostrada
      if (!tracks.some((t) => t.name === name + ".scale")) tracks.push(new T.VectorKeyframeTrack(name + ".scale", times, S));
    };
    atts.forEach((at, i) => {
      if (at.fundido) return; // peça fundida na malha do corpo: sem nó
      if (varies[i]) push(at.name, rec.att[i]);
      at.inner.forEach((o, j) => variesInner[i][j] && !o.userData.fundido && push(o.name, rec.inner[i][j]));
    });
    outClips.push(new T.AnimationClip(clip.name, clip.duration, tracks));
  }
  // ------------------------------------------------------------ meta
  const scale = root.scale.x;
  const mainAtt = metaAtt.find((m) => m.slot === "main");
  const meta = {
    id: look.id, nota: look.nota, variante: L.variant, tipoVista: L.kind, traje: look.foe?.traje ?? (look.jornada ? "heroi" : null),
    fantasma, escala: r6(scale), altura: r6(L.H), alturaEsqueleto: r6(a.rig.height),
    escalaNota: "a escala do jogo (1,82 m × foe.scale / altura do esqueleto) está no nó raiz do GLB; velocidades em m/s já multiplicadas",
    tinta: look.foe?.tint ?? (look.hero ? tintOf("kael") : null),
    ossos: [...a.inst.bones.keys()],
    anexos: metaAtt,
    main: mainAtt ? { no: mainAtt.no, osso: mainAtt.osso, local: mainAtt.local, animado: mainAtt.animado } : null,
    maoEsquerda: offHand(metaAtt),
    notas: notes,
    clipes: Object.fromEntries(clips.map((c) => [c.name, clipMeta(c, scale)])),
    clipesDescartados: droppedClips,
  };
  if (lodMeta) meta.lod = lodMeta;
  if (L.traje) {
    meta.trajePecas = Object.keys(L.traje.pecas);
    const chap = metaAtt.find((m) => m.slot === "trajeChapeu");
    if (chap) meta.chapeu = { no: chap.no, nota: "sem chapéu: esconda este nó (traje.chapeu(false) no navegador)" };
  }
  if (L.gear?.scab) {
    const hilt = L.gear.scab.userData.hilt;
    meta.general = { espada: metaAtt.find((m) => m.slot === "main")?.no, bainha: metaAtt.find((m) => m.slot === "saya")?.no, caboNaBainha: hilt?.name,
      nota: "generalGear: espada sacada → espada visível e cabo da bainha escondido; guardada → o contrário. O deslizar da lâmina pela bainha no saque/volta (alignPhase/holdHilt) é procedural: não está nos clipes." };
  }
  if (L.bowHand) meta.arco = { costas: "arco_costas", mao: "arco_mao", nota: "kaelGear: arco na mão (actor.weapon === 'bow') → mostra arco_mao, esconde arco_costas e a espada (slot_main); com a espada, o contrário. A flecha encaixada (nocked) é estado do jogo: armas/flecha.glb na origem do arco, z = −puxada." };
  if (L.kind === "ar") meta.arco = { mao: "arco", nota: "arco (yumi) entre as mãos, corda e lâminas assadas por clipe; a flecha (armas/ya.glb) é estado do jogo" };
  const cloth = clothNotes(look);
  if (cloth) notes.push(cloth);
  if (look.type === "nevoaClone") notes.push("clone de água: brilho de recorte azul pulsando (nevoaRim: rgb(.25,.75,1.3)×(.55+.25·sin(5t))) — efeito do Godot (rim/emissão)");
  if (look.type === "dunasClone") notes.push("clone de areia: brilho de recorte de areia (dunasRim) e o corpo se forma da areia (escala y) — efeito do Godot");
  notes.push("brilho de recorte por instância (createCharacterMaterial uRim: vermelho no golpe imbloqueável, branco ao ser atingido, gelo, choque, veneno): rim = (1−N·V)² × (1,2 − ,2·edge) × 1,6 × cor — no Godot, parâmetro de shader/next_pass por instância");
  // ------------------------------------------------------------ GLB
  const exporter = new GLTFExporter();
  // cena com o nome do visual (o Godot usa o nome da cena glTF como nome do nó raiz)
  const scene = new T.Scene();
  scene.name = safe(look.id);
  scene.add(root);
  const glb = await exporter.parseAsync(scene, { binary: true, animations: outClips, onlyVisible: false, trs: true, maxTextureSize: TEX_SIZE });
  return { glb, meta };
}

function offHand(metaAtt) {
  const shield = metaAtt.find((m) => m.slot === "shield");
  if (shield) return { no: shield.no, osso: shield.osso, local: shield.local };
  const bow = metaAtt.find((m) => m.slot === "arco_mao" || m.slot === "arco");
  if (bow) return { no: bow.no, osso: bow.osso, local: bow.local };
  return { no: null, osso: "grip_L" };
}

function clothNotes(look) {
  const P = look.foe?.traje ?? (look.jornada ? "heroi" : null);
  if (!P) return null;
  const n = [];
  if (["shinobi"].includes(P) || look.foe?.traje === "sohei") n.push("cauda de pano atrás da cabeça (caudaPano: vértices ondulando com o tempo e a velocidade)");
  if (P === "comandante") n.push("bandeira do sashimono (vértices tremulando)");
  if (!n.length) return null;
  return "pano animado por vértices no navegador, exportado parado na forma inicial: " + n.join("; ") + " — no Godot: shader de vértice (onda) ou SoftBody";
}

const r6 = (x) => Math.round(x * 1e6) / 1e6;
function clipMeta(c, scale) {
  const u = c.userData ?? {};
  const o = { duracao: r6(c.duration), loop: !!u.loop };
  if (u.speed) {
    o.velocidadeModelo = r6(u.speed);
    o.velocidade = r6(u.speed * scale);
  }
  if (u.events?.length) o.eventos = u.events.map((e) => ({ nome: e.name, u: r6(e.u), t: r6(e.u * c.duration) }));
  const imp = u.events?.find((e) => e.name === "impact");
  o.impacto = imp ? r6(imp.u) : null;
  return o;
}

// ------------------------------------------------------------------------------ armas avulsas
/** armas: as da jornada (ARMAS_J, `criarEspadaJornada(modelo)`) e as dos inimigos/arena */
export const ARMAS_EXPORT = (() => {
  const L = [];
  for (const [id, A] of Object.entries(ARMAS_J)) L.push({ id, fonte: `ARMAS_J.${id} (criarEspadaJornada)`, make: () => one(criarEspadaJornada({ ...A.modelo, par: false })), par: !!A.modelo.par, icone: A.modelo });
  L.push(
    { id: "katanaGasta", fonte: "traje bandido", make: () => criarEspadaJornada({ lamina: 0.7, curva: 0.02, largura: 0.032, cabo: 0.24, tsuba: "quadrada", fio: "#9a9c9a", tsukaCor: "#3a2c22", gasta: 1, tsubaMat: "ferroGasto" }) },
    { id: "katanaLonga", fonte: "traje mestre (sem o material fantasma)", make: () => criarEspadaJornada({ lamina: 0.9, curva: 0.03, largura: 0.027, cabo: 0.3, tsuba: "redonda", fio: "#eef4f8", tsukaCor: "#d8dde4", hamon: true }) },
    { id: "odachi", fonte: "traje comandante (criarOdachi)", make: () => criarOdachi() },
    { id: "ninjato", fonte: "traje shinobi (criarNinjato)", make: () => criarNinjato() },
    { id: "wakizashiTraje", fonte: "criarWakizashi", make: () => criarWakizashi() },
    { id: "yari", fonte: "trajes lanceiroBandido/ashigaru (criarYari) — empunhadura twoHandLtoR", make: () => criarYari() },
    { id: "naginata", fonte: "traje sohei (criarNaginata) — empunhadura twoHandLtoR", make: () => criarNaginata() },
    { id: "kanabo", fonte: "traje brutamontes (criarKanabo)", make: () => criarKanabo() },
    { id: "yumi", fonte: "traje arqueiro (criarYumi: estático, origem na empunhadura)", make: () => criarYumi() },
    { id: "cutelo", fonte: "chefe da névoa (createCleaver)", make: () => createCleaver() },
    { id: "katanaGeneral", fonte: "General Silencioso (createKatana)", make: () => createKatana() },
    { id: "bainhaGeneral", fonte: "General Silencioso (createScabbard, com o cabo guardado)", make: () => createScabbard() },
    { id: "saya", fonte: "bainha da katana do andarilho (criarSayaJornada, sem cabo)", make: () => criarSayaJornada(ARMAS_J.andarilho.modelo, { cabo: false }) },
    { id: "espadaKael", fonte: "arena: createTool('kaelSword')", make: () => createTool("kaelSword", eq) },
    { id: "espada", fonte: "arena: createTool('sword') (soldado)", make: () => createTool("sword", eq) },
    { id: "escudo", fonte: "arena: createTool('shield') (soldado, encaixe leftArm)", make: () => createTool("shield", eq) },
    { id: "lanca", fonte: "arena: createTool('spear') (lanceiro, twoHandLtoR)", make: () => createTool("spear", eq) },
    { id: "espadaBarbara", fonte: "arena: createTool('barbSword') (bruto)", make: () => createTool("barbSword", eq) },
    { id: "espadaLonga", fonte: "arena: createTool('longSword') (capitão)", make: () => createTool("longSword", eq) },
    { id: "aljava", fonte: "arena/herói: createTool('quiver')", make: () => createTool("quiver", eq) },
    { id: "arco", fonte: "herói: BowRig em repouso (sem flecha)", make: () => { const b = new BowRig(eq); b.arrow.removeFromParent(); return b.obj; } },
    { id: "flecha", fonte: "herói: flecha do BowRig (origem no encaixe da corda; +Z = ponta)", make: () => { const b = new BowRig(eq); const f = b.arrow; f.removeFromParent(); f.position.set(0, 0, 0); f.visible = true; for (const c of [...f.children]) c.removeFromParent(); return f; } },
  );
  return L;
})();
const one = (x) => (Array.isArray(x) ? x[0] : x);

export async function exportArma(id) {
  await init();
  const A = ARMAS_EXPORT.find((x) => x.id === id);
  const obj = one(A.make());
  const root = new T.Group();
  root.name = safe(id);
  obj.position.set(0, 0, 0);
  obj.quaternion.identity();
  obj.name = "modelo";
  root.add(obj);
  const used = new Set();
  root.traverse((o) => {
    if (o === root || o === obj) return;
    let n = safe(o.name || o.type), k = 2;
    while (used.has(n)) n = safe(o.name || o.type) + "_" + k++;
    used.add(n);
    o.name = n;
  });
  root.updateMatrixWorld(true);
  const ud = obj.userData ?? {};
  const v3 = (v) => (v ? [r6(v.x), r6(v.y), r6(v.z)] : null);
  const box = new T.Box3().setFromObject(root);
  const meta = {
    id, fonte: A.fonte, par: !!A.par, eixo: "+Y = do cabo para a ponta (lâmina), origem = ponto da empunhadura (mão direita)",
    bladeBase: v3(ud.bladeBase ?? ud.blade?.base), bladeTip: v3(ud.bladeTip ?? ud.blade?.tip), comprimento: ud.len ?? null,
    caixa: { min: v3(box.min), max: v3(box.max) },
  };
  if (A.par) meta.nota = "par de lâminas (garras): o herói mostra uma só (createView usa par:false); a segunda é a mesma malha";
  const scene = new T.Scene();
  scene.name = safe(id);
  scene.add(root);
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false, trs: true, maxTextureSize: 512 });
  return { glb, meta };
}

export function iconesArmas(size = 256) {
  return Object.entries(ARMAS_J).map(([id, A]) => ({ id, png: criarIconeArma(A, size) }));
}

// ------------------------------------------------------------------------------ imagem de referência (navegador)
let R = null;
function refRenderer() {
  if (R) return R;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  document.body.appendChild(canvas);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(640, 360, false);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NoToneMapping;
  const scene = new T.Scene();
  scene.background = new T.Color(0x6a7480);
  const sun = new T.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 5, 4);
  scene.add(sun, new T.HemisphereLight(0xdfe8f0, 0x50463c, 1.1));
  const floor = new T.Mesh(new T.CircleGeometry(3, 48).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x4a4a44, roughness: 1 }));
  scene.add(floor);
  const camera = new T.PerspectiveCamera(32, 640 / 360, 0.05, 50);
  R = { renderer, scene, camera, live: new Map() };
  return R;
}

/** renderiza o visual vivo (não exportado) no clipe/fase pedidos; câmera igual ao script do Godot */
export async function referencia(id, clipName, u, view = "frente") {
  await init();
  const { renderer, scene, camera, live } = refRenderer();
  let L = live.get(id);
  if (!L) {
    L = buildLook(LOOKS.find((l) => l.id === id));
    L.a._restTRS = new Map([...L.a.inst.bones].map(([n, b]) => [n, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }]));
    live.set(id, L);
  }
  for (const o of [...live.values()]) o.a.root.removeFromParent();
  scene.add(L.a.root);
  const clip = clipName ? L.a.clip(clipName) : null;
  poseAt(L, clip, clip ? u * clip.duration : 0);
  const H = L.H;
  const P = CAMS[view](H);
  camera.position.set(...P.pos);
  camera.lookAt(...P.at);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/png");
}
/** câmeras de referência (mesmas no script do Godot) — o personagem olha para +Z */
export const CAMS = {
  frente: (H) => ({ pos: [1.6 * H / 1.82, 1.05 * H, 4.2 * H / 1.82], at: [0, 0.52 * H, 0] }),
  lado: (H) => ({ pos: [4.4 * H / 1.82, 0.95 * H, 0.4], at: [0, 0.52 * H, 0] }),
  costas: (H) => ({ pos: [-1.4 * H / 1.82, 1.1 * H, -4.2 * H / 1.82], at: [0, 0.52 * H, 0] }),
};

export async function clipNames(id) {
  await init();
  const look = LOOKS.find((l) => l.id === id);
  const { a } = makeAvatar(look.variant, look.foe);
  return [...a.clips.values()].map((c) => [c.name, c.duration, c.tracks.length]);
}

window.__exportar = { LOOKS: LOOKS.map(({ id, variant, nota }) => ({ id, variant, nota })), ARMAS: ARMAS_EXPORT.map(({ id, fonte }) => ({ id, fonte })), exportLook, exportArma, iconesArmas, referencia, clipNames, init, TINTAS };
window.__exportarPronto = true;
log("exportador pronto:", LOOKS.length, "visuais,", ARMAS_EXPORT.length, "armas");

/** depuração: a arma da mão no jogo (escala do visual) é rígida? colunas da matriz relativa ao osso */
export async function debugGrip(id, clip = "swAttackH", u = 0.5) {
  await init();
  const L = buildLook(LOOKS.find((l) => l.id === id));
  L.a._restTRS = new Map([...L.a.inst.bones].map(([n, b]) => [n, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }]));
  const c = L.a.clip(clip);
  poseAt(L, c, u * c.duration);
  const s = L.a.slots.get("main");
  const M = new T.Matrix4().copy(L.a.inst.bones.get("grip_R").matrixWorld).invert().multiply(s.obj.matrixWorld);
  const e = M.elements;
  const col = (i) => new T.Vector3(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]);
  const [x, y, z] = [col(0), col(1), col(2)];
  return { escala: L.a.root.scale.x, quatNorm: s.obj.quaternion.length(), len: [x.length(), y.length(), z.length()], dotXY: x.dot(y) / x.length() / y.length(), eixoY: y.normalize().toArray() };
}

/** depuração: diferença máxima por peça entre o repouso e os quadros de alguns clipes */
export async function debugVary(id, names = ["klIdle", "klAtk1", "bwDraw"]) {
  await init();
  const look = LOOKS.find((l) => l.id === id);
  const L = buildLook(look);
  const a = L.a;
  a.root.scale.setScalar(1);
  a._restTRS = new Map([...a.inst.bones].map(([n, b]) => [n, { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }]));
  poseAt(L, null, 0);
  const atts = attachments(L);
  for (const at of atts) at.rest = trsOf(localOf(L, at));
  const out = {};
  for (const n of names) {
    const clip = a.clip(n);
    for (const t of [0, clip.duration * 0.5]) {
      poseAt(L, clip, t);
      for (const at of atts) {
        const v = trsOf(localOf(L, at));
        out[at.slot + "@" + n + "@" + t.toFixed(2)] = v.map((x, i) => +(x - at.rest[i]).toFixed(6)).join(",");
      }
    }
  }
  return out;
}
