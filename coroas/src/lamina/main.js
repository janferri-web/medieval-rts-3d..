// Lâmina — jogo de ação em terceira pessoa com o Kael.
// A simulação (sim.js) decide tudo; aqui ficam a câmera, as animações dos personagens, os efeitos,
// os sons e a interface. As animações de ataque são amostradas pela fase da simulação: o quadro
// do impacto no clipe coincide com o instante do dano.
import * as T from "three";
import "./lamina.css";
import { CharacterAssets } from "../units/CharacterAssets";
import { Avatar } from "../units/Avatar";
import { EquipmentMaterials } from "../units/Equipment";
import { BLADE_KAEL_CLIPS, BLADE_FOE_CLIPS } from "../anim/BladeClips";
import { createWorld, step, emptyInput, TUNING, FOES, actionPhase, groundAt, NEVOA_WAVES, forceNevoa, DUNAS_WAVES, forceDunas, GENERAL_WAVES, forceGeneral, equiparItem } from "./sim.js";
import { NEVOA_CLIPS } from "../anim/NevoaClips";
import { createCleaver } from "./nevoa/cleaver.js";
import { NevoaView, animateNevoa, nevoaRim } from "./nevoa/view.js";
import { DUNAS_CLIPS } from "../anim/DunasClips";
import { DunasView, animateDunas, dunasRim } from "./dunas/view.js";
import { GENERAL_CLIPS } from "../anim/GeneralClips";
import { GeneralView, animateGeneral, generalRim, generalGear, equipGeneral } from "./general/view.js";
import { buildArena } from "./arena.js";
import { Fx, BladeTrail, Sound, TIP_COLOR, FXOFF } from "./fx.js";
import { JornadaVista } from "./jornada/vista.js";
import { equiparTraje, criarEspadaJornada } from "./jornada/kit/trajes.js";
import { ARMAS as ARMAS_J } from "./jornada/dados/armas.js";
import { INIMIGOS } from "./jornada/dados/inimigos.js";
import { criarBotJornada, rotaFloresta } from "./jornada/botJornada.js";
import { Input } from "./input.js";

const $ = (s) => document.querySelector(s);
// ganchos de verificação (robô, congelar num evento): usados pelos testes no navegador
const L = (window.__lamina = { autoplay: null, freezeOn: null, freezeAt: null, freezeAfter: 0.12, seen: [] });
const DT = 1 / 60;
const mobile = matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const QUALITY = mobile ? 0 : 1;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a, b, k) => a + wrap(b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// jornada: altura do chão (relevo) — a simulação guarda a altura relativa ao chão local
let HT = null;
const Hy = (x, z) => (HT ? HT(x, z) : 0);

// ------------------------------------------------------------------------------ renderizador
const canvas = $("#scene");
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(58, 1, 0.1, 600);
const overlay = $("#overlay");
const ctx2d = overlay.getContext("2d");
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // tela estreita (retrato): abre o campo de visão
  camera.fov = camera.aspect < 1 ? 70 : 55;
  camera.updateProjectionMatrix();
  overlay.width = innerWidth * Math.min(devicePixelRatio, 2);
  overlay.height = innerHeight * Math.min(devicePixelRatio, 2);
}
addEventListener("resize", resize);
resize();

const ui = {
  stick: $("#stick"),
  knob: $("#knob"),
  touchArea: $("#touch"),
  buttons: [...document.querySelectorAll("#pad button")],
};
const input = new Input(canvas, ui);
const sound = new Sound();
const fx = new Fx(scene);

// ------------------------------------------------------------------------------ recursos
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
// jornada: os inimigos chutam e giram com os mesmos cortes do herói (chute, giro, estocada)
for (const v of ["espadachim", "lanceiro", "arqueiro", "branor", "pirata_veterano", "cav_pesada"]) {
  const { blKick, blSpin, blThrust, blHeavy, blCutL3, blLeapCleave } = BLADE_KAEL_CLIPS;
  Avatar.extraClips[v] = { ...Object.fromEntries(Object.entries({ blKick, blSpin, blThrust, blHeavy, blCutL3, blLeapCleave }).filter(([, c]) => c)), ...Avatar.extraClips[v] };
}
const assets = new CharacterAssets();
let eq, arena;
// os modelos só da jornada carregam quando ela começa
const VARIANTS = ["kael", ...new Set(Object.entries(FOES).filter(([k]) => !INIMIGOS[k]).map(([, f]) => f.model))];
const VARIANTS_J = [...new Set(Object.values(INIMIGOS).map((f) => f.model))];

async function load() {
  const tl = new T.TextureLoader();
  const tex = async (n, srgb = true) => {
    const t = await tl.loadAsync((window.assetPath?.(`./textures/${n}.webp`)) ?? `./textures/${n}.webp`);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const [bark, bn] = await Promise.all([tex("bark_albedo"), tex("bark_normal", false)]);
  eq = new EquipmentMaterials(bark, bn, new T.Color("#7a1a1a"));
  const [, ar] = await Promise.all([assets.load(VARIANTS, mobile ? 4 : 8), buildArena(scene, createWorld().map, { quality: QUALITY })]);
  arena = ar;
  // aquece: constrói os clipes de cada esqueleto agora (e não quando a onda chega)
  for (const v of VARIANTS) makeAvatar(v);
}

const TINTS = {
  kael: { primary: "#2d3a55", secondary: "#9c2b25" },
  espadachim: { primary: "#5a1f1f", secondary: "#2b2524" },
  lanceiro: { primary: "#6b2a1c", secondary: "#2b2524" },
};
function makeAvatar(variant, foe) {
  const t = foe?.tint ?? TINTS[variant] ?? TINTS.espadachim;
  const a = new Avatar(assets, variant, {
    primary: new T.Color(t.primary),
    secondary: new T.Color(t.secondary),
    skin: new T.Color(t.skin ?? "#d9a57c"),
    hair: new T.Color(t.hair ?? (variant === "kael" ? "#2a1c14" : "#3a2a20")),
  }, eq);
  const H = 1.82 * (foe?.scale ?? 1) * (variant === "kael" ? 1.02 : 1);
  a.root.scale.setScalar(H / a.rig.height);
  return a;
}

// ------------------------------------------------------------------------------ visual dos atores
const views = new Map();
const clipImpact = (a, name) => {
  const c = a.clip(name);
  const ev = c?.userData.events?.find((e) => e.name === "impact");
  return ev ? ev.u : 0.45;
};

function bladeInfo(obj) {
  // eixo da lâmina = +Y local da arma; a ponta é o maior Y da malha
  let maxY = 0;
  obj.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(obj.matrixWorld).invert();
  const v = new T.Vector3();
  obj.traverse((m) => {
    if (!m.isMesh) return;
    const p = m.geometry.attributes.position;
    const M = new T.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    for (let i = 0; i < p.count; i += 7) {
      v.fromBufferAttribute(p, i).applyMatrix4(M);
      maxY = Math.max(maxY, v.y);
    }
  });
  return { tip: maxY * 1.04, base: maxY * 0.5 };
}

function createView(actor) {
  const foe = actor.F;
  const variant = foe ? foe.model : "kael";
  const a = makeAvatar(variant, foe);
  const kind = variant === "kael" ? "kael" : foe?.view === "du" ? "du" : foe?.view === "gn" ? "gn" : foe?.traje ? (foe.view === "sp" ? "sp" : variant === "arqueiro" ? "ar" : "sw") : foe?.brain ? "nv" : actor.type === "lanceiro" ? "sp" : "sw";
  let weapon, gear = null;
  if (foe?.traje) {
    // jornada: cada tipo com o seu traje japonês (chapéu, armadura, arma) sobre o modelo base
    try {
      const tr = equiparTraje(a, foe.traje);
      gear = { traje: tr };
      weapon = tr.arma ?? null;
    } catch (e) {
      console.warn("traje", foe.traje, e);
      weapon = kind === "sp" ? a.equip("main", "spear", "twoHandLtoR") : kind === "ar" ? null : a.equip("main", "sword", "rightFist");
    }
  } else if (kind === "kael") {
    weapon = a.equip("main", "kaelSword", "rightFist");
    // arco e aljava às costas (troca de arma: o arco vem para a mão esquerda)
    a.equip("quiver", "quiver", "back");
    a.equipBow();
    a.bowStowed = true;
    if (world?.jornada) {
      // jornada: o herói veste o traje de andarilho e empunha a arma equipada
      try {
        const tr = equiparTraje(a, "heroi", { arma: { ...(ARMAS_J[world.player.inv?.equip.arma]?.modelo ?? {}), par: false } });
        gear = { traje: tr };
        if (tr.arma) weapon = tr.arma;
      } catch (e) {
        console.warn("traje do herói", e);
      }
    }
  }
  else if (kind === "sp") weapon = a.equip("main", "spear", "twoHandLtoR");
  else if (kind === "du") {
    // guardião das dunas e clone: mãos livres, a areia é a arma
  }
  else if (kind === "gn") {
    // general: espada longa e curva na mão, bainha com o cabo na cintura (alternam no saque)
    gear = equipGeneral(a);
    weapon = gear.sword;
  }
  else if (kind === "nv") {
    // chefe da névoa e clone: cutelo gigante (arma separada, trocável)
    weapon = createCleaver();
    a.attachObject("main", weapon, "rightFist");
  }
  else {
    weapon = a.equip("main", actor.type === "bruto" ? "barbSword" : actor.type === "capitao" ? "longSword" : "sword", "rightFist");
    if (actor.type === "soldado") a.equip("shield", "shield", "leftArm");
  }
  a.root.position.set(actor.x, Hy(actor.x, actor.z), actor.z);
  a.root.rotation.y = actor.yaw;
  scene.add(a.root);
  a.update(0, 5, true);
  const v = {
    a, kind, weapon, gear, blade: weapon && kind !== "sp" && kind !== "ar" ? bladeInfo(Array.isArray(weapon) ? weapon[0] : weapon) : null,
    trail: kind !== "sp" && kind !== "du" && kind !== "ar" && weapon ? new BladeTrail(scene, kind === "kael" ? new T.Color(1, 0.86, 0.7) : kind === "nv" ? new T.Color(0.75, 0.9, 1) : kind === "gn" ? new T.Color(0.95, 0.97, 1) : new T.Color(1, 0.4, 0.3)) : null,
    yaw: actor.yaw, flash: 0, flashColor: new T.Color(), lastKey: "", executedAt: -1, dyingSince: -1, shown: true,
  };
  views.set(actor.id, v);
  return v;
}

const _b = new T.Vector3(), _t = new T.Vector3(), _c = new T.Color();
function locoWeights(a, actor, names, kind) {
  // velocidade relativa à frente do personagem → mistura direcional
  const s = actor.speed;
  const f = Math.sin(actor.yaw) * actor.vx + Math.cos(actor.yaw) * actor.vz;
  const l = Math.cos(actor.yaw) * actor.vx - Math.sin(actor.yaw) * actor.vz; // + = esquerda
  const nf = f / (s || 1), nl = l / (s || 1);
  const out = [];
  if (nf > 0.3) out.push([names.f, nf]);
  if (nf < -0.3) out.push([names.b, -nf]);
  if (nl > 0.3) out.push([names.l, nl]);
  if (nl < -0.3) out.push([names.r, -nl]);
  if (!out.length) out.push([names.f, 1]);
  void kind;
  return out;
}

function natSpeed(a, name) {
  return ((a.clip(name)?.userData.speed ?? 1) * a.root.scale.x) || 1;
}

function animateView(v, actor, w, simDt) {
  const a = v.a;
  const D = TUNING.dodge;
  let rootYawOffset = 0;
  const play = (name, fade = 0.12, restart = false) => {
    if (v.lastKey !== name || restart) a.play(name, { fade, restart: true });
    v.lastKey = name;
  };
  const sample = (name, u, fade = 0.08, key = name) => {
    if (v.lastKey !== key) a.play(name, { fade, restart: true });
    v.lastKey = key;
    a.sample(clamp(u, 0, 0.999));
  };
  const loco = (nodes, speed, refName) => {
    const nat = natSpeed(a, refName);
    const dur = a.clipDuration(refName);
    a.locomote(nodes, (speed / nat) / dur, 0.2);
    v.lastKey = "~loco";
  };
  if (actor.team === "player" && animateBow(v, actor, sample, play, loco)) {
    // arco
  } else if (actor.team === "player") {
    const m = actor.move;
    switch (actor.state) {
      case "idle":
        play("klIdle", 0.18);
        break;
      case "move":
        if (w.lock && !actor.sprinting) loco(locoWeights(a, actor, { f: "klWalk", b: "klWalkB", l: "klWalkL", r: "klWalkR" }), actor.speed, "klWalk");
        else if (actor.speed > 4.6) loco([["blSprint", 1]], actor.speed, "blSprint");
        else if (actor.speed > 2.4) loco([["klRun", 1]], actor.speed, "klRun");
        else loco([["klWalk", 1]], Math.max(0.8, actor.speed), "klWalk");
        break;
      case "block":
        if (v.blockAnim && v.blockAnim.t < v.blockAnim.dur) {
          v.blockAnim.t += simDt;
          sample(v.blockAnim.name, v.blockAnim.t / v.blockAnim.dur, 0.05, v.blockAnim.name + v.blockAnim.n);
        } else if (actor.st < 0.12) sample("klBlockIn", actor.st / 0.12, 0.06);
        else play("klBlock", 0.08);
        break;
      case "charge":
        if (actor.st < 0.4) sample("blChargeIn", actor.st / 0.4, 0.06);
        else play("blCharge", 0.05);
        break;
      case "attack": {
        const key = m.key + ":" + actor.id + ":" + (actor.attackSerial ?? 0);
        // duas espadas: ritmo próprio, aproveitando os cortes da katana
        const clip = a.clip(m.clip) ? m.clip : DUAS_CLIP[m.clip] ?? "blHeavy";
        sample(clip, actionPhase(actor.moveT, m.dur, m.hit, clipImpact(a, clip)), m.key === "L1" || m.key === "K" || m.key === "H" ? 0.08 : 0.05, key);
        if (m.key === "HC") {
          const u = clamp((actor.moveT - 0.05) / 0.4, 0, 1);
          rootYawOffset = -Math.PI * 2 * (1 - (1 - u) ** 2.2);
        } else if (m.key === "JG") {
          // Giro Aéreo: uma volta inteira no ar, terminando de frente antes do pouso
          const u = clamp((actor.moveT - 0.02) / 0.4, 0, 1);
          rootYawOffset = -Math.PI * 2 * (u * u * (3 - 2 * u));
        }
        break;
      }
      case "dodge": {
        const u = actor.st / (actor.dodgeDur ?? D.dur);
        const r = actor.dodgeRel;
        if (Math.abs(r) > 2.3) sample("klDodgeB", u, 0.05, "dB" + v.dodgeN);
        else if (Math.abs(r) < 0.8) {
          // investida para a frente: corpo baixo, em disparada
          sample("blSprint", (u * 1.6) % 1, 0.05, "dF" + v.dodgeN);
        } else sample(r > 0 ? "klDodgeL" : "klDodgeR", u, 0.05, "dS" + v.dodgeN);
        break;
      }
      case "duck":
        sample("blDuck", actor.st / TUNING.duck.dur, 0.04, "dk" + (v.duckN ?? 0));
        break;
      case "issen": {
        // um saque por inimigo: até o 1º impacto arma o golpe; depois de cada impacto, o fim do corte
        const I = TUNING.issen;
        const k = actor.issen ? actor.issen.i : 0;
        const u = k === 0 ? (actor.st / I.first) * 0.3 : 0.3 + ((actor.st - I.first - (k - 1) * I.step) / 0.5) * 0.7;
        sample("blIssen", clamp(u, 0, 1), k <= 1 ? 0.04 : 0.02, "is" + (v.issenN ?? 0) + ":" + k);
        break;
      }
      case "heal":
        sample("blHeal", actor.st / TUNING.heal.dur, 0.12);
        break;
      case "pegar":
        // abaixa, pega do chão e levanta
        sample("blDuck", Math.sin(clamp(actor.st / 0.7, 0, 1) * Math.PI) * 0.55, 0.12, "pegar");
        break;
      case "descanso":
        // ajoelha diante do santuário
        sample("blHeal", clamp(actor.st / 1.8, 0, 1) * 0.6, 0.2, "descanso");
        break;
      case "hit":
        sample("klHit", actor.st / actor.hitDur, 0.04, "hit" + v.hurtN);
        break;
      case "guardBroken":
        sample("klBlockBreak", actor.st / 1.1, 0.05);
        break;
      case "captured":
        // preso no casulo: tenta se soltar (tremendo), quase todo escondido pela areia
        sample("klHit", 0.35 + 0.08 * Math.sin(w.t * 40), 0.06, "cap");
        break;
      case "down":
        sample("klDown", clamp(actor.st / 1.05, 0, 1) * 0.78, 0.05);
        break;
      case "getup":
        sample("klRise", 0.45 + (actor.st / 0.7) * 0.55, 0.15);
        break;
      case "finisher":
        sample("blFinisher", actor.st / TUNING.finisher.dur, 0.06);
        break;
      case "air":
        if (actor.vy > 1.5) sample("klJumpUp", 0.55 + 0.45 * clamp(actor.st / 0.12, 0, 1), 0.06, "jU" + v.jumpN);
        else sample("klJumpAir", clamp((1.5 - actor.vy) / 9, 0, 1), 0.1, "jA" + v.jumpN);
        break;
      case "land":
        sample("klJumpLand", actor.st / (actor.hardLand ? TUNING.jump.landHard : TUNING.jump.land) * 0.8, 0.05, "jL" + v.jumpN);
        break;
      case "vault":
        sample("blVault", actor.st / actor.vaultDur, 0.05, "vt" + v.jumpN);
        break;
      case "plunge": {
        const imp = clipImpact(a, "blPlunge");
        const u = actor.plungeLand >= 0 ? imp + ((actor.st - actor.plungeLand) / TUNING.moves.P.dur) * (1 - imp) : Math.min(imp * 0.97, (actor.st / 0.3) * imp);
        sample("blPlunge", u, 0.05, "pl" + v.jumpN);
        break;
      }
      case "dead":
        sample("klDown", Math.min(1, actor.st / 1.4), 0.08);
        break;
    }
  } else {
    const h = { sample, play, loco, locoWeights };
    const nv = v.kind === "nv" ? animateNevoa(v, actor, w, h) : v.kind === "du" ? animateDunas(v, actor, w, h) : v.kind === "gn" ? animateGeneral(v, actor, w, h) : null;
    if (nv) rootYawOffset = nv.yaw;
    const sw = v.kind !== "sp";
    const ar = v.kind === "ar";
    const P = (s) => (ar ? AR_CLIP[s] : (sw ? "sw" : "sp") + s);
    if (!nv && w.jornada && animJornada(v, actor, w, h, P)) {
      // estados próprios da jornada (dormente, mira, kunai, lâmina fantasma, golpe no chão…)
    } else if (!nv) switch (actor.state) {
      case "enter":
      case "approach":
        if (actor.speed > 2.4) loco([[P("Run"), 1]], actor.speed, P("Run"));
        else loco([[P("Walk"), 1]], Math.max(0.6, actor.speed), P("Walk"));
        break;
      case "idle":
      case "circle":
      case "feared":
      case "recover":
        if (actor.speed < 0.35) play(ar ? "arReady" : sw ? "swGuard" : "spCombat", 0.2);
        else loco(locoWeights(a, actor, { f: P("Walk"), b: P("Retreat"), l: P("StrafeL"), r: P("StrafeR") }), actor.speed, P("Walk"));
        break;
      case "attack": {
        const m = actor.move;
        const clip = a.clip(m.clip) ? m.clip : sw ? "swAttackH" : "spThrust";
        sample(clip, actionPhase(actor.moveT, m.dur, m.hit, clipImpact(a, clip)), 0.1, "atk" + v.swingN);
        break;
      }
      case "guard":
        play(sw ? "swBlock" : "spBlock", 0.06);
        break;
      case "evade":
        // passo para trás em postura: o recuo rápido do ciclo de andar para trás
        sample(P("Retreat"), (actor.st / TUNING.foeEvade.dur) * 0.9, 0.05, "ev" + v.hurtN + ":" + (v.evadeN ?? 0));
        break;
      case "hit":
        sample(P("Hit"), Math.min(1, actor.st / 0.6), 0.04, "hit" + v.hurtN);
        break;
      case "stagger":
        sample("blStagger", actor.st / 0.95, 0.05, "stg" + v.hurtN);
        break;
      case "parried":
        sample("blRecoil", actor.st / 0.95, 0.04);
        break;
      case "shocked":
        // tremendo com o choque
        sample("blStagger", 0.22 + 0.06 * Math.sin(w.t * 55), 0.04, "shk" + v.hurtN);
        break;
      case "frozen":
        // a pose fica onde estava (o gelo pega no meio do movimento): o laço não avança a animação
        break;
      case "broken":
        if (actor.st < 0.5) sample("blBreak", actor.st / 0.5, 0.06);
        else play("blBroken", 0.1);
        break;
      case "executed":
        sample("blExecuted", (w.t - v.executedAt) / (2.0 * TUNING.finisher.dur / 1.3), 0.05);
        break;
      case "dead":
        if (v.executedAt >= 0) sample("blExecuted", (w.t - v.executedAt) / (2.0 * TUNING.finisher.dur / 1.3), 0.05);
        else sample(P("Death"), Math.min(1, actor.st / 1.5), 0.06);
        break;
    }
  }
  // posição e giro (suavizados: o giro instantâneo do ímã de alvo vira um giro rápido)
  a.root.position.set(actor.x, (actor.y ?? 0) + Hy(actor.x, actor.z), actor.z);
  const want = actor.yaw;
  v.yaw = lerpAngle(v.yaw, want, 1 - Math.exp(-28 * Math.max(simDt, 1 / 240)));
  a.root.rotation.y = v.yaw + rootYawOffset;
  // brilho de recorte: vermelho no ataque imbloqueável, branco ao ser atingido
  const rim = a.inst.material.userData.rim?.value;
  if (rim) {
    v.flash = Math.max(0, v.flash - simDt * 6);
    _c.setRGB(0, 0, 0);
    if (actor.red && (actor.state === "attack" || actor.state === "onda" || actor.state === "golpeChao")) {
      const p = 0.6 + 0.4 * Math.sin(w.t * 30);
      _c.setRGB(1.6 * p, 0.05, 0.02);
    } else if (actor.state === "broken") {
      const p = 0.5 + 0.5 * Math.sin(w.t * 9);
      _c.setRGB(0.9 * p, 0.6 * p, 0.1 * p);
    } else if (actor.state === "frozen") _c.setRGB(0.55, 0.9, 1.3);
    else if (actor.state === "shocked") {
      const p = Math.sin(w.t * 70) > 0 ? 1 : 0.25;
      _c.setRGB(0.8 * p, 1.1 * p, 1.6 * p);
    } else if (actor.poison) {
      const p = 0.55 + 0.45 * Math.sin(w.t * 6);
      _c.setRGB(0.15 * p, 0.85 * p, 0.1 * p);
    }
    if (v.flash > 0) _c.lerp(v.flashColor, v.flash);
    rim.copy(_c);
  }
}

const DUAS_CLIP = { dlSlashR: "klAtk1", dlSlashL: "klAtk2", dlCross: "blCutL3", dlSpin: "blSpin", dlTwin: "blHeavy" };
// arqueiro: clipes do arco onde existem; o resto vem do espadachim
const AR_CLIP = { Walk: "arWalk", Run: "arRun", Retreat: "swRetreat", StrafeL: "swStrafeL", StrafeR: "swStrafeR", Hit: "arHit", Death: "arDeath" };
/** animação dos estados da jornada; devolve true se tratou o estado */
function animJornada(v, actor, w, { sample, play, loco }, P) {
  const a = v.a, F = actor.F, st = actor.st, ar = v.kind === "ar", sp = v.kind === "sp";
  const fase = (clip, mira, depois, t) => {
    // preparação até o impacto do clipe, depois o fim do golpe
    const imp = clipImpact(a, clip);
    return t < mira ? (t / mira) * imp : imp + Math.min(1, (t - mira) / depois) * (1 - imp);
  };
  if (actor.dormente && (actor.state === "idle" || actor.state === "approach" || actor.state === "recover")) {
    // em casa, sem ter visto ninguém: postura relaxada, olhando em volta
    if (actor.speed > 0.4) loco([[P("Walk"), 1]], Math.max(0.6, actor.speed), P("Walk"));
    else play(ar ? "arIdle" : sp ? "spIdle" : "swIdle", 0.35);
    return true;
  }
  switch (actor.state) {
    case "mira":
      // puxa a corda (a flecha sai no fim)
      sample("arShoot", 0.1 + 0.6 * clamp(st / (F.tiro?.mira ?? 0.95), 0, 1), 0.12, "mira" + v.hurtN);
      return true;
    case "disparo":
      if (ar) sample("arShoot", 0.7 + 0.3 * clamp(st / 0.4, 0, 1), 0.05, "disp");
      else if (F.onda) sample("blHeavy", fase("blHeavy", 0, 0.5, st + 0.0001), 0.05, "dispO");
      else sample("swAttackH", fase("swAttackH", 0, 0.3, st + 0.0001), 0.05, "dispK");
      return true;
    case "kunai":
      sample("swAttackH", fase("swAttackH", F.kunai?.mira ?? 0.4, 0.3, st), 0.08, "kunai" + v.hurtN);
      return true;
    case "onda":
      sample("blHeavy", fase("blHeavy", F.onda?.mira ?? 0.8, 0.5, st), 0.1, "onda" + v.hurtN);
      return true;
    case "golpeChao":
      sample("blHeavy", fase("blHeavy", F.golpeChao?.mira ?? 1.1, 0.9, st), 0.1, "chao" + v.hurtN);
      return true;
    case "grito":
      if (a.clip("gnPhase")) sample("gnPhase", clamp(st / 1.2, 0, 1), 0.1, "grito");
      else play("swGuard", 0.15);
      return true;
    case "fumaca":
      return true;
  }
  return false;
}

function updateTrail(v, actor) {
  if (!v.trail || !v.blade) return;
  const wpn = v.weapon;
  wpn.updateMatrixWorld(true);
  _b.set(0, v.blade.base, 0).applyMatrix4(wpn.matrixWorld);
  _t.set(0, v.blade.tip, 0).applyMatrix4(wpn.matrixWorld);
  let on = false, color = null, power = 1;
  if (actor.state === "attack" && actor.move) {
    const m = actor.move;
    const t = actor.moveT;
    const pre = m.key === "HC" ? 0.06 : actor.team === "player" ? 0.09 : 0.16;
    on = m.trail ? t > m.trail[0] && t < m.trail[1] : t > m.hit - pre && t < (m.hitEnd ?? m.hit) + (m.key === "HC" ? 0.3 : 0.1);
    if (actor.team === "player") {
      power = m.leap ? 1.7 : m.heavy ? 1.4 : 1;
      // golpes com pulo: meia-lua branca e larga (como nas referências)
      color = m.leap ? _c.setRGB(1, 0.96, 0.9) : m.key === "C" ? _c.setRGB(0.6, 0.85, 1) : m.heavy ? _c.setRGB(1, 0.62, 0.35) : _c.setRGB(1, 0.86, 0.7);
    } else color = m.red ? _c.setRGB(1, 0.12, 0.05) : _c.setRGB(0.9, 0.85, 0.8);
  } else if (v.kind === "gn" && actor.iai && (actor.iai.phase === "dash" || (actor.iai.phase === "after" && actor.st < 0.12))) {
    // saque que atravessa: risco branco longo
    on = true;
    color = _c.setRGB(1, 1, 1);
    power = 1.8;
  } else if (v.kind === "gn" && ((actor.state === "flash" && actor.flash?.fired && actor.st < GENERAL_FLASH_TRAIL) || (actor.state === "leap" && actor.leap && (actor.leap.phase === "cut" ? actor.st < 0.12 : actor.leap.phase === "air" && actor.st > actor.leap.air * 0.8)))) {
    on = true;
    color = _c.setRGB(0.9, 0.95, 1);
    power = 1.5;
  } else if (actor.state === "finisher") {
    on = (actor.st > 0.16 && actor.st < 0.34) || (actor.st > 0.78 && actor.st < 0.95);
    color = _c.setRGB(1, 0.2, 0.12);
    power = 1.5;
  }
  v.trail.push(_b, _t, on, color, power);
}

// ------------------------------------------------------------------------------ arco: animação e equipamento
const BOW_ANIM = new Set(["shoot", "aim", "loose", "flurryCharge", "flurry", "triad", "blast", "swap", "thunderCharge", "poison", "ice"]);
/** direção do passo em relação à frente do herói (F/B/L/R) */
function stepDir(actor) {
  const f = Math.sin(actor.yaw) * actor.vx + Math.cos(actor.yaw) * actor.vz;
  const l = Math.cos(actor.yaw) * actor.vx - Math.sin(actor.yaw) * actor.vz;
  return Math.abs(f) >= Math.abs(l) ? (f >= 0 ? "F" : "B") : l > 0 ? "L" : "R";
}
function animateBow(v, actor, sample, play, loco) {
  const B = TUNING.bow;
  const bow = actor.weapon === "bow";
  const st = actor.st;
  const moving = actor.speed > 0.45;
  const n = v.shotN ?? 0;
  if (!BOW_ANIM.has(actor.state) && !(bow && (actor.state === "idle" || actor.state === "move" || (actor.state === "air" && actor.airShotT >= 0)))) return false;
  const walk = (set) => loco(locoWeights(v.a, actor, { f: set + "F", b: set + "B", l: set + "L", r: set + "R" }), actor.speed, set + "F");
  switch (actor.state) {
    case "idle":
      play(lockOnNow ? "arReady" : "arIdle", 0.2);
      break;
    case "move":
      if (lockOnNow && !actor.sprinting) walk("bwRdyW");
      else if (actor.speed > 3.4) loco([["arRun", 1]], actor.speed, "arRun");
      else if (actor.speed > 2.2) loco([["arJog", 1]], actor.speed, "arJog");
      else loco([["arWalk", 1]], Math.max(0.8, actor.speed), "arWalk");
      break;
    case "shoot": {
      const u = st / B.quick.dur;
      if (moving) {
        const d = stepDir(actor);
        sample("bwShotW" + d, u, 0.08, "bs" + n + d);
      } else sample("bwShot", u, 0.06, "bs" + n);
      break;
    }
    case "aim":
      if (st < B.aim.min) sample("bwDraw", st / B.aim.min, 0.06, "bd" + n);
      else if (moving) walk("bwAimW");
      else play("bwHold", 0.08);
      break;
    case "flurryCharge":
    case "thunderCharge":
      if (moving) walk("bwAimW");
      else play("bwHold", 0.08);
      break;
    case "poison":
      sample("bwShot", actionPhase(st, B.poison.dur, B.poison.release, 0.68), 0.06, "bp" + n);
      break;
    case "ice":
      sample("bwShot", actionPhase(st, B.ice.dur, B.ice.release, 0.68), 0.06, "bi" + n);
      break;
    case "loose":
      sample("bwLoose", st / B.loose.dur, 0.03, "bl" + n);
      break;
    case "flurry":
      sample("bwFlurry", (st / B.flurry.every) % 1, 0.03, "bf" + n);
      break;
    case "triad":
      sample("bwShot", actionPhase(st, B.triad.dur, B.triad.release, 0.68), 0.06, "bt" + n);
      break;
    case "blast":
      sample("bwShot", actionPhase(st, B.blast.dur, B.blast.release, 0.68), 0.06, "bx" + n);
      break;
    case "swap":
      sample("bwSwap", st / B.swap.dur, 0.06, "sw" + (v.swapN ?? 0));
      break;
    case "air":
      if (actor.airFired && actor.airShotT >= 0 && v.lastSky) sample("bwSky", 0.3 + 0.7 * (actor.airShotT / B.air.dur), 0.05, "sky" + n);
      else sample("bwAir", actor.airShotT / B.air.dur, 0.05, "ba" + n);
      break;
  }
  return true;
}
let lockOnNow = false;
/** arco na mão ou às costas, flecha encaixada nas fases certas, espada guardada com o arco */
function kaelGear(v, actor) {
  const a = v.a;
  const B = TUNING.bow;
  const bow = actor.weapon === "bow";
  a.bowStowed = !bow;
  let nock = false;
  if (bow)
    switch (actor.state) {
      case "shoot": {
        const u = actor.st / B.quick.dur;
        nock = u > 0.4 && u < 0.69;
        break;
      }
      case "aim":
        nock = actor.st > 0.16;
        break;
      case "flurryCharge":
      case "flurry":
      case "thunderCharge":
        nock = true;
        break;
      case "poison":
        nock = actor.st > 0.12 && actor.st < B.poison.release;
        break;
      case "ice":
        nock = actor.st > 0.12 && actor.st < B.ice.release;
        break;
      case "triad":
        nock = actor.st > 0.12 && actor.st < B.triad.release;
        break;
      case "blast":
        nock = actor.st > 0.18 && actor.st < B.blast.release;
        break;
      case "air":
        nock = actor.airShotT >= 0.04 && actor.airShotT < B.air.release;
        break;
    }
  a.nocked = nock;
  const el = actor.state === "blast" ? "blast" : actor.state === "thunderCharge" ? "thunder" : actor.state === "poison" ? "poison" : actor.state === "ice" ? "ice" : null;
  a.fireArrow = bow && !!el;
  if (el && a.bow) a.bow.flame.material.color.setHex(TIP_COLOR[el]);
}
const _bowP = new T.Vector3();
/** brilho dourado da carga: rajada carregando e tiro tenso com a carga cheia */
function bowAura(v, actor, simDt) {
  if (simDt <= 0 || actor.weapon !== "bow") return;
  const B = TUNING.bow;
  let k = 0;
  if (actor.state === "thunderCharge") {
    v.a.arrowTip(_bowP);
    fx.aura(_bowP, 0.5 + 0.5 * Math.min(1, actor.st / B.thunder.full), "storm");
    if (Math.random() < 0.15) sound.play("crackle", 0.6);
    return;
  }
  if (actor.state === "flurryCharge") k = 0.4 + 0.6 * Math.min(1, actor.st / B.flurry.full);
  else if (actor.state === "aim" && actor.st >= B.aim.full) k = 1;
  else if (actor.state === "aim" && actor.st > B.aim.min + 0.3) k = 0.25;
  if (!k) return;
  v.a.arrowTip(_bowP);
  fx.aura(_bowP, k, actor.state === "flurryCharge" || actor.st >= B.aim.full);
  if (actor.state === "aim" && actor.st >= B.aim.full && !v.fullCue) {
    v.fullCue = true;
    sound.play("charge");
    fx.ring(actor.x, actor.z, 1.2, 0xffcf55, 0.35, (actor.y ?? 0) + Hy(actor.x, actor.z) + 0.05);
  }
  if (actor.state !== "aim") v.fullCue = false;
}

// bloco de gelo em volta de quem está congelado (cristal facetado, translúcido)
const ICE_GEO = (() => {
  const g = new T.IcosahedronGeometry(1, 1);
  const p = g.getAttribute("position");
  let sd = 7;
  const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < p.count; i++) {
    const k = 0.85 + r() * 0.3;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
})();
const ICE_MAT = new T.MeshStandardMaterial({ color: 0xb8e8ff, emissive: 0x1c4a6a, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.5, flatShading: true, depthWrite: false });
function iceShell(v, actor, simDt) {
  const on = actor.state === "frozen" && actor.alive;
  if (!on && !v.ice) return;
  if (!v.ice) {
    v.ice = new T.Mesh(ICE_GEO, ICE_MAT);
    v.ice.renderOrder = 2;
    scene.add(v.ice);
    v.iceK = 0;
  }
  v.iceK = clamp(v.iceK + (on ? 1 : -1) * simDt * (on ? 9 : 6), 0, 1);
  v.ice.visible = v.iceK > 0.01;
  const sc = actor.F?.scale ?? 1;
  const k = v.iceK;
  v.ice.position.set(actor.x, (actor.y ?? 0) + Hy(actor.x, actor.z) + 0.92 * sc * k, actor.z);
  v.ice.scale.set(0.62 * sc * k, 1.02 * sc * k, 0.62 * sc * k);
  v.ice.rotation.y = actor.id * 1.7;
}

// partículas contínuas: veneno borbulhando, choque estalando, rastro das flechas elementais
const _sf = new T.Vector3();
function statusFx(actor, simDt) {
  if (simDt <= 0 || !actor.alive) return;
  const sc = actor.F?.scale ?? 1;
  FXOFF.y = Hy(actor.x, actor.z);
  if (actor.poison && Math.random() < 0.25 + 0.1 * actor.poison.stacks) {
    _sf.set(actor.x + (Math.random() - 0.5) * 0.5, (actor.y ?? 0) + (0.4 + Math.random() * 1.3) * sc, actor.z + (Math.random() - 0.5) * 0.5);
    fx.burst(_sf, [0.35, 0.95, 0.2], 1, 0.06, 0.3, -0.4);
  }
  if (actor.state === "shocked" && Math.random() < 0.6) {
    _sf.set(actor.x + (Math.random() - 0.5) * 0.7, (actor.y ?? 0) + Math.random() * 1.8 * sc, actor.z + (Math.random() - 0.5) * 0.7);
    fx.burst(_sf, [0.7, 0.88, 1], 3, 0.05, 3, 0);
  }
  FXOFF.y = 0;
}
function arrowFx(w) {
  for (const a of w.arrows) {
    FXOFF.y = a.oy ?? Hy(a.x, a.z);
    if (a.kind === "ice") fx.burst(a, [0.85, 0.96, 1], 2, 0.06, 0.4, 0.2);
    else if (a.kind === "thunder") fx.burst(a, [0.7, 0.88, 1], 3, 0.05, 2.5, 0);
    else if (a.kind === "poison") fx.burst(a, [0.4, 1, 0.25], 1, 0.05, 0.3, 0.8);
  }
  FXOFF.y = 0;
}

// ------------------------------------------------------------------------------ câmera
// Estilo dos jogos de samurai de referência: câmera baixa e próxima, por cima do ombro direito
// (o herói fica à esquerda da tela e o adversário à direita/centro), que se vira sozinha para o
// inimigo com quem se luta, abre quando há vários em volta e faz planos laterais nas execuções.
// No duelo (um adversário perto) a câmera sai para três quartos de lado e enquadra os dois, como
// nos jogos de samurai do PS2; explorando, fica mais perto e baixa; no ar acompanha a altura.
// Câmera mais estável (estilo PS2): um pouco mais alta e afastada, quase centrada no herói,
// segue atrás dele na corrida, não persegue cada passo dos adversários (zona morta larga) e a
// direção do direcional não gira enquanto ele está apertado (`inputYaw`). R1/Mira sem alvo:
// volta para trás do herói.
const CAM = { dist: 4.3, height: 1.55, shoulder: 0.32, pitch: 0.24, crowd: 0.3, crowdMax: 1.4, fov: 55, fovPortrait: 70, explore: -0.5, duelAngle: 0.42, duelDist: 0.7, dead: 0.5 };
const cam = { aim: 0, yaw: Math.PI, pitch: CAM.pitch, dist: CAM.dist, fov: 0, idleLook: 0, cine: 0, cineSide: 1, punch: 0, focus: null, duel: 0, duelSide: 1, y: 0, explore: 0, inputYaw: Math.PI, recenter: 0, px: 0, pz: 0 };
const _p = new T.Vector3(), _f = new T.Vector3(), _s = new T.Vector3(), _look = new T.Vector3(), _fc = new T.Vector3();

/** inimigo em foco: o travado; senão aquele com quem se luta (último alvo, quem ataca, o mais perto) */
function focusEnemy(w) {
  const p = w.player;
  if (w.lock) return w.actors.find((a) => a.id === w.lock) ?? null;
  const live = w.actors.filter((a) => a.team === "enemy" && a.alive && a.state !== "enter");
  const d = (a) => Math.hypot(a.x - p.x, a.z - p.z);
  const last = p.target && live.find((a) => a.id === p.target && d(a) < 7);
  if (last) return last;
  const attacking = live.filter((a) => a.state === "attack" && d(a) < 6).sort((a, b) => d(a) - d(b))[0];
  if (attacking) return attacking;
  return live.filter((a) => d(a) < 6).sort((a, b) => d(a) - d(b))[0] ?? null;
}

/** encurta a câmera se uma coluna, o poço ou os caixotes ficariam entre ela e o herói */
function avoidObstacles(w, px, pz, dist, yaw, pitch) {
  const dx = -Math.sin(yaw) * Math.cos(pitch), dz = -Math.cos(yaw) * Math.cos(pitch);
  let best = dist;
  for (const o of w.map.obstacles) {
    const r = o.r + 0.35;
    const ox = o.x - px, oz = o.z - pz;
    const t = ox * dx + oz * dz;
    if (t < 0.3) continue;
    const cx = ox - dx * t, cz = oz - dz * t;
    const h2 = r * r - (cx * cx + cz * cz);
    if (h2 <= 0) continue;
    const enter = t - Math.sqrt(h2);
    if (enter < best) best = Math.max(1.1, enter);
  }
  return best;
}

/**
 * Jornada: a câmera não entra no morro nem atravessa paredes, rochas grandes e construções
 * (troncos finos não contam: encurtar a cada árvore faria a câmera pular na floresta).
 */
const _cp = { o: [], s: [] };
function avoidJornada(w, pv, dist, yaw, pitch) {
  const T_ = w.map.terreno;
  const dx = -Math.sin(yaw) * Math.cos(pitch), dz = -Math.cos(yaw) * Math.cos(pitch), dy = Math.sin(pitch);
  let best = dist;
  // relevo: anda pelo raio e para antes do chão
  for (let t = 0.5; t <= dist; t += 0.25) {
    const x = pv.x + dx * t, z = pv.z + dz * t, y = pv.y + dy * t;
    if (T_.alturaEm(x, z) + 0.3 > y) {
      best = Math.max(0.9, t - 0.3);
      break;
    }
  }
  T_.perto(pv.x + dx * dist * 0.5, pv.z + dz * dist * 0.5, _cp);
  for (const o of _cp.o) {
    if (o.r < 0.75 || (o.h !== undefined && o.h < 1.6)) continue;
    const r = o.r + 0.25;
    const ox = o.x - pv.x, oz = o.z - pv.z;
    const t = ox * dx + oz * dz;
    if (t < 0.3) continue;
    const cx = ox - dx * t, cz = oz - dz * t;
    const h2 = r * r - (cx * cx + cz * cz);
    if (h2 <= 0) continue;
    const enter = t - Math.sqrt(h2);
    if (enter < best) best = Math.max(0.9, enter);
  }
  // paredes (segmentos): interseção do raio no plano
  const ex = pv.x + dx * best, ez = pv.z + dz * best;
  for (const sg of _cp.s) {
    const ax = sg.x1, az = sg.z1, bx = sg.x2, bz = sg.z2;
    const d1x = ex - pv.x, d1z = ez - pv.z, d2x = bx - ax, d2z = bz - az;
    const den = d1x * d2z - d1z * d2x;
    if (Math.abs(den) < 1e-6) continue;
    const u = ((ax - pv.x) * d2z - (az - pv.z) * d2x) / den;
    const v = ((ax - pv.x) * d1z - (az - pv.z) * d1x) / den;
    if (u > 0 && u < 1 && v >= 0 && v <= 1) best = Math.max(0.9, Math.min(best, u * best - (sg.r ?? 0.2) - 0.2));
  }
  return best;
}

function updateCamera(dt, w, inp) {
  const p = w.player;
  const userLook = Math.abs(inp.lookX) + Math.abs(inp.lookY) > 1e-4;
  cam.yaw -= inp.lookX;
  cam.pitch = clamp(cam.pitch + inp.lookY, -0.08, 0.8);
  cam.idleLook = userLook ? 0 : cam.idleLook + dt;
  const lockT = w.lock ? w.actors.find((a) => a.id === w.lock) : null;
  const focus = (cam.focus = focusEnemy(w));
  const cine = p.state === "finisher" ? 1 : 0;
  cam.cine += (cine - cam.cine) * (1 - Math.exp(-(cine ? 8 : 3) * dt));
  cam.punch = Math.max(0, cam.punch - dt * 2.2);
  const chaoP = Hy(p.x, p.z);
  const alvoY = (p.y ?? 0) + chaoP;
  if (Math.abs(alvoY - cam.y) > 6) cam.y = alvoY; // renasceu / teleporte
  cam.y += (alvoY - cam.y) * (1 - Math.exp(-(p.state === "vault" ? 10 : w.jornada ? 8 : 5) * dt));
  const fd = focus ? Math.hypot(focus.x - p.x, focus.z - p.z) : 99;
  const duel = focus && fd < 6.5 && !cine && p.state !== "air" && p.state !== "plunge" ? 1 : 0;
  cam.duel += (duel - cam.duel) * (1 - Math.exp(-1.6 * dt));
  const anyNear = w.actors.some((a) => a.team === "enemy" && a.alive && Math.hypot(a.x - p.x, a.z - p.z) < 9);
  cam.explore += ((anyNear ? 0 : 1) - cam.explore) * (1 - Math.exp(-1.2 * dt));
  cam.recenter = Math.max(0, cam.recenter - dt);
  const moveYaw = Math.atan2(p.vx, p.vz);
  if (cam.recenter > 0) {
    // R1 sem alvo: volta para trás do herói
    cam.yaw = lerpAngle(cam.yaw, p.yaw, 1 - Math.exp(-9 * dt));
  } else if (focus && !cine && cam.idleLook > (lockT ? 0.2 : 0.8) && (lockT || p.speed < 3.5)) {
    // vira para o adversário: travado = firme; em foco = suave, com zona morta (não fica balançando)
    let want = Math.atan2(focus.x - p.x, focus.z - p.z);
    // duelo: de três quartos, do lado em que a câmera já está (não cruza o eixo)
    const side = wrap(cam.yaw - want);
    if (Math.abs(side) > 0.25) cam.duelSide = Math.sign(side);
    want += cam.duelSide * CAM.duelAngle * cam.duel;
    const diff = wrap(want - cam.yaw);
    const dead = lockT ? 0 : CAM.dead;
    if (Math.abs(diff) > dead) cam.yaw += (diff - Math.sign(diff) * dead) * (1 - Math.exp(-(lockT ? 6 : 1.5) * dt));
  } else if (cam.idleLook > 0.5 && p.speed > 2.2 && Math.abs(wrap(moveYaw - cam.yaw)) < 2.1) {
    // correndo: a câmera vem para trás do herói (devagar; correndo de frente para ela, não gira)
    cam.yaw = lerpAngle(cam.yaw, moveYaw, (1 - Math.exp(-1.8 * dt)) * Math.min(1, p.speed / 5));
  }
  // direção do direcional: segue a câmera devagar enquanto ele está apertado (não muda o rumo de repente)
  cam.inputYaw = userLook || !cam.stickHeld ? cam.yaw : lerpAngle(cam.inputYaw, cam.yaw, 1 - Math.exp(-2.2 * dt));
  if (cam.idleLook > 1.5) cam.pitch += (CAM.pitch - cam.pitch) * (1 - Math.exp(-1.5 * dt));
  // distância: abre com inimigos em volta, com o alvo travado e na corrida
  const near = w.actors.filter((a) => a.team === "enemy" && a.alive && a.state !== "enter" && Math.hypot(a.x - p.x, a.z - p.z) < 7).length;
  const want = CAM.dist + Math.min(CAM.crowdMax, Math.max(0, near - 1) * CAM.crowd) + (lockT ? 0.35 : 0) + (p.sprinting ? 0.5 : 0) - cam.punch * 0.5 + CAM.duelDist * cam.duel + CAM.explore * cam.explore;
  cam.dist += (want - cam.dist) * (1 - Math.exp(-2.5 * dt));

  // mira do arco: por cima do ombro direito, perto e baixa (o herói à esquerda, o alvo no centro)
  const aiming = p.weapon === "bow" && (p.state === "aim" || p.state === "flurryCharge" || p.state === "flurry" || p.state === "thunderCharge") ? 1 : p.weapon === "bow" && (p.state === "shoot" || p.state === "triad" || p.state === "blast" || p.state === "loose" || p.state === "poison" || p.state === "ice") ? 0.35 : 0;
  cam.aim += (aiming - cam.aim) * (1 - Math.exp(-(aiming > cam.aim ? 6 : 3) * dt));
  if (aiming >= 1 && !userLook && (p.target || lockT)) cam.yaw = lerpAngle(cam.yaw, p.yaw, 1 - Math.exp(-7 * dt));
  if (L.camYaw != null) cam.yaw = L.camYaw; // depuração/capturas: câmera fixa num ângulo
  let yaw = cam.yaw, pitch = cam.pitch + 0.04 * cam.duel - 0.05 * cam.explore, dist = cam.dist, height = CAM.height + 0.18 * cam.duel - 0.08 * cam.explore + cam.y, shoulder = CAM.shoulder * (1 - 0.7 * cam.duel);
  if (cam.aim > 0.01) {
    const k = cam.aim;
    dist += (2.15 - dist) * k;
    shoulder += (0.7 - shoulder) * k;
    height += (1.62 + cam.y - height) * k;
    pitch += (Math.min(pitch, 0.14) - pitch) * k;
  }
  if (cam.cine > 0.01) {
    // execução: plano lateral baixo e perto (lado alternado a cada execução)
    yaw = lerpAngle(yaw, p.yaw + cam.cineSide * 1.95, cam.cine);
    pitch += (0.02 - pitch) * cam.cine;
    dist += (2.5 - dist) * cam.cine;
    height += (1.15 + cam.y - height) * cam.cine;
    shoulder *= 1 - cam.cine;
  }
  _f.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  _s.set(-Math.cos(yaw), 0, Math.sin(yaw));
  // o centro acompanha o herói com um pouco de atraso (avanços e recuos não sacodem a câmera)
  const kp = 1 - Math.exp(-(cam.cine > 0.5 ? 20 : 11) * dt);
  if (Math.hypot(cam.px - p.x, cam.pz - p.z) > 4) (cam.px = p.x), (cam.pz = p.z);
  cam.px += (p.x - cam.px) * kp;
  cam.pz += (p.z - cam.pz) * kp;
  const pivot = _p.set(cam.px, height, cam.pz).addScaledVector(_s, shoulder);
  if (w.jornada) {
    // colisão: encurta na hora, volta devagar (sem sacudir quando passa por uma rocha)
    const lim = avoidJornada(w, pivot, dist, yaw, pitch);
    cam.col = lim < (cam.col ?? dist) ? lim : (cam.col ?? dist) + (lim - (cam.col ?? dist)) * (1 - Math.exp(-2.5 * dt));
    dist = Math.min(dist, cam.col);
  } else dist = avoidObstacles(w, pivot.x, pivot.z, dist, yaw, pitch);
  camera.position.copy(pivot).addScaledVector(_f, -dist);
  // não atravessa os muros
  const r = Math.hypot(camera.position.x, camera.position.z), R = w.map.radius + 0.4;
  if (r > R) {
    camera.position.x *= R / r;
    camera.position.z *= R / r;
  }
  camera.position.y = Math.max(0.4 + (w.jornada ? Hy(camera.position.x, camera.position.z) : groundAt(w, camera.position.x, camera.position.z)), camera.position.y);
  _look.copy(pivot).addScaledVector(_f, 4);
  if (focus) {
    // o olhar puxa um pouco para o adversário (enquadra os dois)
    _fc.set(focus.x, 1.2 * (focus.F?.scale ?? 1) + Hy(focus.x, focus.z), focus.z);
    _look.lerp(_fc, (cam.cine > 0.5 ? 0.45 : Math.max(lockT ? 0.25 : 0.12, 0.42 * cam.duel)) * (1 - 0.7 * cam.aim));
  }
  camera.position.add(fx.shakeOffset(_s));
  camera.lookAt(_look);
  // depuração/capturas: câmera presa a um ponto (x, y, z), olhando de `yaw`/`pitch` a `dist` m
  if (L.shot) {
    const S = L.shot;
    _f.set(Math.sin(S.yaw) * Math.cos(S.pitch ?? 0.15), -Math.sin(S.pitch ?? 0.15), Math.cos(S.yaw) * Math.cos(S.pitch ?? 0.15));
    _look.set(S.x, S.y ?? 1, S.z);
    camera.position.copy(_look).addScaledVector(_f, -(S.dist ?? 3));
    camera.lookAt(_look);
  }
  const base = camera.aspect < 1 ? CAM.fovPortrait : CAM.fov;
  const fovWant = base - cam.cine * 8 + (p.sprinting ? 5 : 0) - cam.punch * 7 + cam.fov - 9 * cam.aim * (p.state === "aim" ? Math.min(1, p.st / TUNING.bow.aim.full) : 0.5);
  camera.fov += (fovWant - camera.fov) * (1 - Math.exp(-9 * dt));
  cam.fov *= Math.exp(-6 * dt);
  camera.updateProjectionMatrix();
}

// ------------------------------------------------------------------------------ interface
const hud = {
  root: $("#hud"), hp: $("#vitals .hp b"), hpLag: $("#vitals .hp s"), post: $("#vitals .posture b"), postBar: $("#vitals .posture"),
  focus: [...document.querySelectorAll("#focus i")], combo: $("#combo"), comboN: $("#combo b"), comboWord: $("#combo em"),
  wave: $("#waveInfo b"), waveSub: $("#waveInfo small"), boss: $("#boss"), bossTitle: $("#boss .title"), bossHp: $("#boss .hp b"), bossLag: $("#boss .hp s"), bossPost: $("#boss .posture b"),
  banner: $("#banner"), callout: $("#callout"), tint: $("#tint"), bars: $("#bars"), streaks: $("#streaks"),
};
function callout(text, color = "#fff") {
  hud.callout.textContent = text;
  hud.callout.style.setProperty("--c", color);
  hud.callout.classList.remove("on");
  void hud.callout.offsetWidth;
  hud.callout.classList.add("on");
}
let tintT = 0;
function tint(color, alpha, dur = 0.25) {
  hud.tint.style.background = color;
  hud.tint.style.opacity = alpha;
  tintT = dur;
}
const GRADES = [[40, "Lendário"], [25, "Impiedoso"], [15, "Brutal"], [8, "Afiado"], [4, "Firme"]];
let lastCombo = 0;
/** indicador da arma, munição explosiva e rótulos do controle de toque conforme a arma */
const PAD_LABELS = {
  sword: { heavy: "Forte", block: "Defesa", light: "Ataque", swap: "Arco" },
  bow: { heavy: "Tenso", block: "Expl.·Trovão", light: "Tiro", swap: "Espada" },
};
let shownWeapon = "";
function weaponUi(weapon, p) {
  shownWeapon = weapon;
  const W = $("#weapon");
  if (W) {
    W.classList.toggle("bow", weapon === "bow");
    W.querySelector("b").textContent = weapon === "bow" ? "Arco" : "Espada";
  }
  for (const b of ui.buttons) {
    const t = PAD_LABELS[weapon][b.dataset.act];
    if (!t) continue;
    const sm = b.querySelector("small");
    if (sm) sm.textContent = t;
    else b.textContent = t;
  }
  void p;
}
function updateHud(w) {
  const p = w.player;
  if (p.weapon !== shownWeapon) weaponUi(p.weapon, p);
  // jornada: o nome da arma empunhada
  const nomeArma = p.weapon === "sword" && p.inv ? ARMAS_J[p.inv.equip.arma]?.nome : null;
  const wb = $("#weapon b");
  if (wb && nomeArma && wb.textContent !== nomeArma) wb.textContent = nomeArma;
  else if (wb && !nomeArma && p.weapon === "sword" && wb.textContent !== "Espada") wb.textContent = "Espada";
  const am = $("#weapon small");
  if (am) am.textContent = p.weapon === "bow" ? `explosivas ${p.blastAmmo}` : "";
  hud.hp.style.transform = `scaleX(${p.hp / p.maxHp})`;
  hud.hpLag.style.transform = `scaleX(${p.hp / p.maxHp})`;
  hud.post.style.transform = `scaleX(${p.posture / p.maxPosture})`;
  hud.postBar.classList.toggle("hot", p.posture > p.maxPosture * 0.7);
  hud.focus.forEach((el, i) => {
    const f = clamp(p.focus - i, 0, 1);
    el.style.setProperty("--f", f * 100 + "%");
    el.classList.toggle("full", f >= 1);
  });
  const n = w.combo.n;
  hud.combo.classList.toggle("on", n >= 2);
  if (n !== lastCombo && n >= 2) {
    hud.comboN.textContent = n;
    hud.comboN.classList.remove("pop");
    void hud.comboN.offsetWidth;
    hud.comboN.classList.add("pop");
    hud.comboWord.textContent = GRADES.find(([k]) => n >= k)?.[1] ?? "";
  }
  lastCombo = n;
  const alive = w.actors.filter((a) => a.team === "enemy" && a.alive).length;
  hud.waveSub.textContent = alive ? `${alive} inimigo${alive > 1 ? "s" : ""}` : w.state === "play" ? "prepare-se" : "";
  const boss = w.jornada ? w.actors.find((a) => a.id === w.jornada.chefe && a.alive && !a.dormente) : w.actors.find((a) => a.alive && a.F?.boss && a.state !== "enter");
  hud.boss.hidden = !boss;
  if (boss) {
    hud.bossTitle.textContent = boss.F.name;
    hud.bossHp.style.transform = hud.bossLag.style.transform = `scaleX(${boss.hp / boss.maxHp})`;
    hud.bossPost.style.transform = `scaleX(${Math.min(1, boss.posture / boss.maxPosture)})`;
  }
  // vida baixa: bordas vermelhas pulsando
  if (tintT <= 0) {
    const low = p.alive && p.hp < p.maxHp * 0.3;
    hud.tint.style.background = "radial-gradient(ellipse at center, transparent 55%, rgba(150,0,0,.55))";
    hud.tint.style.opacity = low ? 0.55 + 0.35 * Math.sin(performance.now() / 220) : 0;
  }
}

// barras dos inimigos, avisos e alvo travado (canvas 2D por cima da cena)
const _v = new T.Vector3();
function project(x, y, z) {
  _v.set(x, y, z).project(camera);
  if (_v.z > 1) return null;
  return { x: (_v.x * 0.5 + 0.5) * overlay.width, y: (-_v.y * 0.5 + 0.5) * overlay.height };
}
const glints = new Map();
const nevoaView = new NevoaView({ scene, fx, sound, callout: (t, c) => callout(t, c), tint: (c, a, d) => tint(c, a, d), project });
const dunasView = new DunasView({ scene, fx, sound, callout: (t, c) => callout(t, c), project });
// tinta: no corte do saque a tela perde a cor (preto e branco, contraste alto) até o clique da bainha
let inkNow = -1;
const GENERAL_FLASH_TRAIL = FOES.general.flashTrail ?? 0.95;
const generalView = new GeneralView({
  scene, fx, sound, project,
  callout: (t, c) => callout(t, c),
  tint: (c, a, d) => tint(c, a, d),
  ink: (k) => {
    const q = Math.round(k * 20) / 20;
    if (q === inkNow) return;
    inkNow = q;
    canvas.style.filter = q > 0 ? `grayscale(${q}) contrast(${1 + 0.22 * q}) brightness(${1 + 0.3 * q})` : "";
  },
});
dunasView.tintFn = (c, a, d) => tint(c, a, d);
// falas dos adversários (balão serrilhado sobre a cabeça) e nomes próprios
// jornada: cena da região, projéteis, itens, avisos, minimapa e bolsa
const jv = new JornadaVista({
  scene, fx, sound, input,
  callout: (t, c) => callout(t, c),
  banner: (t) => showBanner(t),
  pausar: (on) => {
    if (!running) return;
    paused = on;
    if (on) document.exitPointerLock?.();
    else if (!input.touchMode) lockPointer(canvas);
  },
  equipar: (id, slot) => equiparJornada(id, slot),
});
/** equipa um item da bolsa e troca a arma na mão do herói */
function equiparJornada(id, slot) {
  const w = world;
  if (!w?.jornada) return false;
  const antes = w.player.inv.equip.arma;
  if (!equiparItem(w, id, slot)) return false;
  const v = views.get(w.player.id);
  const arma = w.player.inv.equip.arma;
  if (v && arma !== antes) {
    const m = criarEspadaJornada(ARMAS_J[arma]?.modelo ?? {});
    const lam = Array.isArray(m) ? m[0] : m;
    v.a.attachObject("main", lam, "rightFist");
    v.weapon = lam;
    v.blade = bladeInfo(lam);
  }
  sound.play("glint");
  return true;
}
const NAMES = ["Vasco", "Nuno", "Egas", "Mendo", "Lopo", "Sancho", "Garcia", "Pero", "Martim", "Fernão", "Gonçalo", "Rodrigo", "Tiago", "Afonso", "Bermudo", "Soeiro", "Telo", "Ramiro"];
const LINES = {
  guard: ["Lento demais!", "Só isso?", "Hah!", "Mais forte!"],
  riposte: ["Minha vez!", "Abriu a guarda!", "Toma!"],
  attack: ["Morra!", "Vou te matar!", "Não foge!", "Agora!"],
  wave: ["Cerquem ele!", "É ele!", "Peguem!"],
};
const taunts = new Map();
// golpes especiais: na primeira vez que sai, aparece o aviso de golpe aprendido (fica salvo)
const MOVE_NAMES = {
  K1: ["Corte e Pisão", "□ □"],
  L4: ["Golpe Final", "□ □ □ □"],
  H2: ["Corte Duplo", "□ △"],
  HC: ["Redemoinho", "□ □ △ ou segure △"],
  C: ["Contra-Relâmpago", "○ na hora certa (ou esquiva perfeita) e □"],
  I: ["Golpe do Clarão", "□ no instante em que a lâmina inimiga vai acertar"],
  U: ["Corte Ascendente", "L1 parado (abaixar) e □"],
  T: ["Estocada Perfurante", "L1 parado (abaixar) e △"],
  R: ["Investida da Lâmina", "correndo + □"],
  P: ["Queda do Falcão", "✕ e no ar □"],
  JF: ["Salto Fendente", "correndo + △ (ou △ com o alvo travado, a meia distância)"],
  JA: ["Salto Ascendente", "✕ logo depois de acertar um corte"],
  JG: ["Giro Aéreo", "✕ e no ar △"],
  X: ["Fim do Duelo", "□ em quem perdeu a postura"],
  bwFull: ["Tiro Tenso", "arco: segure △ até brilhar e solte"],
  bwFlurry: ["Rajada Dourada", "arco: segure □ (gasta foco)"],
  bwTriad: ["Tiro Triplo", "arco: □ □ △"],
  bwBlast: ["Flecha Explosiva", "arco: ○"],
  bwAir: ["Tiro Aéreo", "arco: ✕ e no ar □"],
  bwRain: ["Chuva de Flechas", "arco: ✕ e no ar △ (gasta foco)"],
  bwThunder: ["Flecha do Trovão", "arco: segure ○ (gasta foco)"],
  bwPoison: ["Flecha Venenosa", "arco: □ △"],
  bwIce: ["Flecha de Gelo", "arco: □ ○ (gasta foco)"],
};
// números de dano das flechas (sobem e somem)
const dmgNums = [];
function dmgNum(t, x, y, z, text, color, big = false) {
  dmgNums.push({ x, y: y + Hy(x, z), z, text, color, big, at: t });
  if (dmgNums.length > 40) dmgNums.shift();
}
let learned;
try {
  learned = new Set(JSON.parse(localStorage.getItem("lamina.golpes") || "[]"));
} catch {
  learned = new Set();
}
let newMoveTimer = 0;
function learnMove(key) {
  if (!MOVE_NAMES[key] || learned.has(key)) return;
  learned.add(key);
  try {
    localStorage.setItem("lamina.golpes", JSON.stringify([...learned]));
  } catch {}
  const el = $("#newMove");
  el.querySelector("b").textContent = `«${MOVE_NAMES[key][0]}»`;
  el.querySelector("em").textContent = MOVE_NAMES[key][1];
  el.classList.add("on");
  clearTimeout(newMoveTimer);
  newMoveTimer = setTimeout(() => el.classList.remove("on"), 3200);
}
// nomes inventados de sonoridade japonesa para os guerreiros da jornada
const NOMES_J = ["Goro", "Jubei", "Tetsu", "Hanzo", "Kenta", "Rokuro", "Sukezo", "Denji", "Ichizo", "Matabei", "Kozo", "Genta", "Shichiro", "Tatsuzo", "Heikichi", "Yasuke", "Bunta", "Kanbei"];
const nameOf = (a) => (a.F.boss || a.F.clone ? a.F.name : a.F.traje ? NOMES_J[(a.id * 7) % NOMES_J.length] : `${NAMES[(a.id * 7) % NAMES.length]}`);
function taunt(actor, kind) {
  const prev = taunts.get(actor.id);
  if (prev && performance.now() - prev.at < 2500) return;
  const l = LINES[kind];
  taunts.set(actor.id, { text: l[(Math.random() * l.length) | 0], at: performance.now() });
}
function bubble(c, x, y, text, S, k) {
  c.save();
  c.globalAlpha = k;
  c.font = `bold ${14 * S}px Georgia`;
  const tw = c.measureText(text).width;
  const rx = tw / 2 + 16 * S, ry = 17 * S;
  c.beginPath();
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = i % 2 ? 1 : 1.16;
    const px = x + Math.cos(a) * rx * r, py = y + Math.sin(a) * ry * r;
    i ? c.lineTo(px, py) : c.moveTo(px, py);
  }
  c.closePath();
  c.fillStyle = "#f4efe4";
  c.strokeStyle = "#1b1410";
  c.lineWidth = 2 * S;
  c.fill();
  c.stroke();
  c.fillStyle = "#1b1410";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y + S);
  c.restore();
}
/** placas com nome e vida dos adversários próximos (o do duelo primeiro), em fila no alto */
function targetPlates(c, w, S) {
  const p = w.player;
  const f = cam.focus;
  const near = w.actors
    .filter((a) => a.team === "enemy" && a.alive && a.state !== "enter" && !a.hidden && !a.dormente && !a.F.boss && a !== f && Math.hypot(a.x - p.x, a.z - p.z) < 10)
    .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  const list = (f && f.alive && !f.F.boss ? [f] : []).concat(near).slice(0, innerWidth < 700 ? 2 : 3);
  const W = Math.min(190, (innerWidth - 40) / 3 - 10);
  list.forEach((a, i) => targetPlate(c, a, S, 16 + i * (W + 10), W, i === 0 && a === f));
}
function targetPlate(c, f, S, x0, w0, main) {
  const x = x0 * S, y = ((input.touchMode ? 74 : 92) + (world?.jornada ? 40 : 0)) * S, W = w0 * S, H = 36 * S;
  c.save();
  c.globalAlpha = main ? 1 : 0.78;
  c.fillStyle = "rgba(40,26,18,.82)";
  c.strokeStyle = "#8a6a44";
  c.lineWidth = 1.5 * S;
  c.fillRect(x, y, W, H);
  c.strokeRect(x, y, W, H);
  c.fillStyle = "#f0e4cc";
  c.font = `bold ${14 * S}px Georgia`;
  c.textBaseline = "top";
  c.fillText(nameOf(f), x + 9 * S, y + 4 * S);
  c.fillStyle = "rgba(255,240,220,.55)";
  c.font = `italic ${10 * S}px Georgia`;
  c.textAlign = "right";
  c.fillText(f.F.name, x + W - 8 * S, y + 6 * S);
  c.fillStyle = "#1a1210";
  c.fillRect(x + 8 * S, y + 23 * S, W - 16 * S, 7 * S);
  c.fillStyle = f.poison ? "#5cd83a" : f.state === "frozen" ? "#9fdcff" : "#8a5ad8";
  c.fillRect(x + 8 * S, y + 23 * S, (W - 16 * S) * Math.max(0, f.hp / f.maxHp), 5 * S);
  const status = f.state === "frozen" ? ["congelado", "#bff0ff"] : f.state === "shocked" ? ["paralisado", "#cfe6ff"] : f.poison ? [`envenenado${f.poison.stacks > 1 ? " ×" + f.poison.stacks : ""}`, "#8dff5a"] : null;
  if (status) {
    c.font = `italic ${10 * S}px Georgia`;
    c.textAlign = "right";
    c.fillStyle = status[1];
    c.fillText(status[0], x + W - 8 * S, y + 6 * S + 10 * S);
  }
  c.fillStyle = "#f1c35b";
  c.fillRect(x + 8 * S, y + 28 * S, (W - 16 * S) * Math.min(1, f.posture / f.maxPosture), 2 * S);
  c.restore();
}

function drawOverlay(w) {
  const c = ctx2d;
  const S = overlay.width / innerWidth;
  c.clearRect(0, 0, overlay.width, overlay.height);
  const p = w.player;
  for (const e of w.actors) {
    if (e.team !== "enemy" || !e.alive || e.state === "enter" || e.hidden) continue;
    if (e.dormente && Math.hypot(e.x - p.x, e.z - p.z) > 9) continue;
    const h = 1.95 * (e.F.scale ?? 1);
    const s = project(e.x, h + 0.35 + (e.y ?? 0) + Hy(e.x, e.z), e.z);
    if (!s) continue;
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    // aviso de ataque vermelho: símbolo de perigo
    if (e.red && e.state === "attack") {
      const k = 0.75 + 0.25 * Math.sin(w.t * 26);
      c.save();
      c.translate(s.x, s.y - 26 * S);
      c.rotate(Math.PI / 4);
      c.fillStyle = `rgba(230,20,10,${0.85 * k})`;
      c.shadowColor = "#ff2010";
      c.shadowBlur = 18 * S;
      c.fillRect(-11 * S, -11 * S, 22 * S, 22 * S);
      c.restore();
      c.fillStyle = "#fff";
      c.font = `bold ${15 * S}px Georgia`;
      c.textAlign = "center";
      c.fillText("!", s.x, s.y - 20 * S);
    }
    // brilho no aço antes do golpe comum (hora de aparar)
    const g = glints.get(e.id);
    if (g !== undefined && w.t - g < 0.25) {
      const v = views.get(e.id);
      if (v?.weapon) {
        v.weapon.updateMatrixWorld(true);
        _t.set(0, (v.blade?.tip ?? 1) * 0.7, 0).applyMatrix4(v.weapon.matrixWorld);
        const q = project(_t.x, _t.y, _t.z);
        if (q) {
          const k = 1 - (w.t - g) / 0.25;
          const r = (10 + 26 * k) * S;
          c.save();
          c.globalCompositeOperation = "lighter";
          c.strokeStyle = `rgba(255,245,220,${k})`;
          c.lineWidth = 2 * S;
          c.beginPath();
          c.moveTo(q.x - r, q.y);
          c.lineTo(q.x + r, q.y);
          c.moveTo(q.x, q.y - r);
          c.lineTo(q.x, q.y + r);
          c.stroke();
          c.restore();
        }
      }
    }
    if (e.F.boss || e.F.clone || d > 22) continue;
    const W = 58 * S, x0 = s.x - W / 2;
    c.fillStyle = "rgba(0,0,0,.55)";
    c.fillRect(x0 - S, s.y - S, W + 2 * S, 9 * S);
    c.fillStyle = "#c22a22";
    c.fillRect(x0, s.y, W * (e.hp / e.maxHp), 4 * S);
    const pf = Math.min(1, e.posture / e.maxPosture);
    c.fillStyle = pf > 0.75 ? "#ff8a30" : "#f1c35b";
    c.fillRect(s.x - (W / 2) * pf, s.y + 5 * S, W * pf, 2.5 * S);
  }
  // falas
  for (const [id, tt] of taunts) {
    const e = w.actors.find((a) => a.id === id);
    const age = (performance.now() - tt.at) / 1000;
    if (!e || !e.alive || age > 1.6) {
      taunts.delete(id);
      continue;
    }
    const s = project(e.x, 2.35 * (e.F.scale ?? 1) + Hy(e.x, e.z), e.z);
    if (s) bubble(c, s.x + 40 * S, s.y - 18 * S, tt.text, S, Math.min(1, age * 8, (1.6 - age) * 4));
  }
  for (let i = dmgNums.length - 1; i >= 0; i--) {
    const d = dmgNums[i];
    const age = w.t - d.at;
    if (age > 0.9 || age < 0) {
      dmgNums.splice(i, 1);
      continue;
    }
    const s = project(d.x, d.y, d.z);
    if (!s) continue;
    c.save();
    c.globalAlpha = Math.min(1, (0.9 - age) * 4);
    c.textAlign = "center";
    c.font = `bold ${(d.big ? 22 : 15) * S * (1 + Math.max(0, 0.12 - age) * 3)}px Georgia`;
    c.lineWidth = 3 * S;
    c.strokeStyle = "rgba(0,0,0,.75)";
    c.fillStyle = d.color;
    const y = s.y - age * 46 * S;
    c.strokeText(d.text, s.x, y);
    c.fillText(d.text, s.x, y);
    c.restore();
  }
  targetPlates(c, w, S);
  // execução disponível
  const broken = w.actors.find((e) => e.team === "enemy" && e.alive && e.state === "broken");
  if (broken && p.state !== "finisher") {
    const s = project(broken.x, 1.3 + Hy(broken.x, broken.z), broken.z);
    const near = Math.hypot(broken.x - p.x, broken.z - p.z) < TUNING.finisher.range;
    if (s) {
      c.save();
      c.textAlign = "center";
      c.font = `italic ${(near ? 17 : 13) * S}px Georgia`;
      c.fillStyle = near ? "#ffd27a" : "rgba(255,220,160,.7)";
      c.shadowColor = "#000";
      c.shadowBlur = 4 * S;
      // sem a palavra "executar": só o círculo pulsando mostra que dá para finalizar
      if (!near) c.fillText("postura quebrada", s.x, s.y - 30 * S);
      c.strokeStyle = c.fillStyle;
      c.lineWidth = 2 * S;
      c.beginPath();
      c.arc(s.x, s.y, (14 + 3 * Math.sin(w.t * 8)) * S, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
  }
  // alvo travado
  const lt = w.lock && w.actors.find((a) => a.id === w.lock);
  if (lt) {
    const s = project(lt.x, 1.15 * (lt.F?.scale ?? 1) + (lt.y ?? 0) + Hy(lt.x, lt.z), lt.z);
    if (s) {
      c.save();
      c.translate(s.x, s.y);
      c.rotate(Math.PI / 4 + w.t);
      c.strokeStyle = "rgba(255,230,200,.85)";
      c.lineWidth = 2 * S;
      c.strokeRect(-7 * S, -7 * S, 14 * S, 14 * S);
      c.restore();
    }
  }  // avisos do chefe da névoa (preparação e passos), por cima da névoa
  nevoaView.overlay(c, w, views, S);
  dunasView.overlay(c, w, views, S);
  generalView.overlay(c, w, views, S);
}

// ------------------------------------------------------------------------------ eventos → efeitos
const _d = new T.Vector3(), _hp = new T.Vector3();
function handleEvents(w) {
  for (const e of w.events) {
    L.seen.push(e.type);
    if (L.freezeOn?.includes(e.type) && L.freezeAt === null) L.freezeAt = w.t + (L.freezeAfter ?? 0.12);
    const v = e.who !== undefined ? views.get(e.who) : null;
    const actor = e.who !== undefined ? w.actors.find((a) => a.id === e.who) : null;
    const dir = e.dir !== undefined ? _d.set(Math.sin(e.dir), 0, Math.cos(e.dir)) : _d.set(0, 0, 0);
    // jornada: os efeitos do evento nascem na altura do chão onde ele aconteceu
    if (HT) FXOFF.y = e.x !== undefined ? Hy(e.x, e.z) : actor ? Hy(actor.x, actor.z) : Hy(w.player.x, w.player.z);
    if (jv.ativo && jv.event(e, w, views)) continue;
    if (nevoaView.event(e, w, views)) continue;
    if (dunasView.event(e, w, views)) continue;
    if (generalView.event(e, w, views)) continue;
    // o clone é de água (ou de areia): espirra água / grãos em vez de sangue
    if (actor?.F?.clone && (e.type === "hit" || e.type === "arrowHit")) {
      if (actor.F.cloneKind === "sand") dunasView.chip(e.x, e.y ?? 1.1, e.z);
      else nevoaView.splash(e.x, e.z, 1, (e.y ?? 1.1));
      continue;
    }
    switch (e.type) {
      case "swing": {
        const m = TUNING.moves[e.move];
        if (actor?.team === "player" && m) learnMove(e.move);
        sound.play(m?.heavy || e.heavy ? "heavySwing" : "swing");
        if (v) v.a.attackSerial = (v.a.attackSerial ?? 0) + 1;
        if (actor) actor.attackSerial = (actor.attackSerial ?? 0) + 1;
        break;
      }
      case "charge":
        sound.play("swing", 0.5);
        break;
      case "enemySwing":
        if (v) v.swingN = (v.swingN ?? 0) + 1;
        if (e.red) {
          sound.play("danger");
          if (v) {
            v.flash = 1;
            v.flashColor.setRGB(2, 0.1, 0.05);
          }
        }
        break;
      case "glint":
        glints.set(e.who, w.t);
        sound.play("glint");
        break;
      case "hit": {
        const s = actor?.F?.scale ?? 1;
        _hp.set(e.x, 1.15 * s, e.z);
        fx.bloodAt(_hp, dir, e.heavy ? 40 : 22, e.heavy ? 1.3 : 1);
        fx.sparksAt(_hp, dir, e.heavy ? 10 : 5, 0.6);
        sound.play(e.kick ? "kick" : e.heavy ? "heavyHit" : "hit");
        fx.shake(e.heavy ? 0.42 : 0.22);
        cam.fov -= e.heavy ? 3 : 1.2;
        if (v) {
          v.flash = 1;
          v.flashColor.setRGB(1.4, 1.2, 1.1);
          v.hurtN = (v.hurtN ?? 0) + 1;
        }
        if (e.kick || e.move === "HC" || e.move === "L4" || e.move === "H") fx.ring(e.x, e.z, e.move === "HC" ? 3.6 : 2.2, 0xffcf9a, 0.4);
        break;
      }
      case "deflect":
        _hp.set(e.x, 1.25, e.z);
        fx.sparksAt(_hp, dir, 26, 1.2);
        sound.play("clang");
        fx.shake(0.2);
        break;
      case "postureBreak":
        fx.ring(e.x, e.z, 2.8, 0xffc040, 0.5);
        _hp.set(e.x, 1.4, e.z);
        fx.sparksAt(_hp, dir, 30, 1);
        sound.play("break");
        callout("Postura quebrada", "#ffb020");
        break;
      case "death":
        _hp.set(e.x, 1.1, e.z);
        fx.bloodAt(_hp, dir, 60, 1.2);
        // poça escura que se forma debaixo do corpo depois que ele cai
        fx.pool(e.x + dir.x * 0.9 * (actor?.F?.scale ?? 1), e.z + dir.z * 0.9 * (actor?.F?.scale ?? 1), 1.5 * (actor?.F?.scale ?? 1));
        if (v) v.dyingSince = w.t;
        break;
      case "finisherStart":
        learnMove("X");
        hud.bars.classList.add("on");
        cam.cineSide = -cam.cineSide;
        if (v) v.executedAt = w.t;
        sound.play("heavySwing");
        break;
      case "finisher":
        _hp.set(e.x, 1.25, e.z);
        fx.bloodAt(_hp, dir, 120, 1.6);
        fx.bloodAt(_hp, _d.set(-dir.x, 0, -dir.z), 40, 0.8, false);
        fx.shake(0.7);
        sound.play("finisher");
        tint("rgba(140,0,0,1)", 0.35, 0.18);
        // sem texto na tela: o golpe fala por si
        if (e.survived && v) v.executedAt = -1;
        break;
      case "parry":
        _hp.set(e.x, 1.35, e.z);
        fx.sparksAt(_hp, dir, 60, 1.8);
        fx.ring(e.x, e.z, 2.6, 0xbfe6ff, 0.35, 1.3);
        fx.parryFlash(_hp);
        sound.play("parry");
        fx.shake(0.35);
        tint("rgba(255,255,255,1)", 0.28, 0.08);
        callout("Aparo perfeito", "#9fd8ff");
        cam.punch = 1;
        {
          const pv = views.get(w.player.id);
          if (pv) {
            pv.blockAnim = { name: "blParry", t: 0, dur: 0.32, n: (pv.blockAnim?.n ?? 0) + 1 };
            pv.flash = 1;
            pv.flashColor.setRGB(0.8, 1.4, 2);
          }
        }
        if (v) {
          v.flash = 1;
          v.flashColor.setRGB(0.8, 1.2, 2);
        }
        break;
      case "block": {
        _hp.set(e.x, 1.3, e.z);
        fx.sparksAt(_hp, dir, 18, 1);
        sound.play("clang");
        fx.shake(0.18);
        const pv = views.get(w.player.id);
        if (pv) pv.blockAnim = { name: "klBlockHit", t: 0, dur: 0.3, n: (pv.blockAnim?.n ?? 0) + 1 };
        break;
      }
      case "guardBreak":
        sound.play("break");
        callout("Guarda quebrada", "#ff7030");
        fx.shake(0.4);
        break;
      case "dodge":
        sound.play("dodge");
        if (v) v.dodgeN = (v.dodgeN ?? 0) + 1;
        break;
      case "foeEvade":
        sound.play("dodge", 0.6);
        if (v) v.evadeN = (v.evadeN ?? 0) + 1;
        fx.ring(e.x, e.z, 0.8, 0xc8b090, 0.25);
        break;
      case "foeGuard":
        if (actor && Math.random() < 0.18) taunt(actor, "guard");
        break;
      case "riposte":
        if (actor) taunt(actor, "riposte");
        break;
      case "enemySwing":
        if (actor && !actor.F?.silent && Math.random() < 0.12) taunt(actor, "attack");
        break;
      case "duck":
        if (v) v.duckN = (v.duckN ?? 0) + 1;
        fx.dust(e.x, 0, e.z, 8);
        break;
      case "issen": {
        learnMove("I");
        if (v) v.issenN = (v.issenN ?? 0) + 1;
        callout(e.n > 1 ? `Clarão ×${e.n}` : "Golpe do Clarão", "#ffd27a");
        tint("rgba(255,255,255,1)", 0.55, 0.1);
        cam.punch = 1;
        hud.streaks.classList.remove("on");
        void hud.streaks.offsetWidth;
        hud.streaks.classList.add("on");
        break;
      }
      case "issenHit": {
        const s = actor?.F?.scale ?? 1;
        _hp.set(e.x, 1.15 * s, e.z);
        fx.issen(_hp, e.dir + Math.PI / 2, e.n);
        fx.bloodAt(_hp, dir, e.kill ? 90 : 60, 1.4, false);
        fx.shake(0.45);
        dmgNum(w.t, e.x, 2.0 * s, e.z, String(e.dmg), "#ffd27a", true);
        if (v) {
          v.flash = 1;
          v.flashColor.setRGB(2, 1.7, 1.2);
          v.hurtN = (v.hurtN ?? 0) + 1;
        }
        break;
      }
      case "perfectDodge":
        sound.play("perfect");
        callout(e.duck ? "Abaixou na hora" : "Esquiva perfeita", "#9fd8ff");
        cam.punch = 1;
        tint("rgba(80,120,200,1)", 0.22, 0.5);
        fx.ring(e.x, e.z, 3, 0x9fd8ff, 0.5);
        break;
      case "hurt":
        _hp.set(e.x, 1.2, e.z);
        fx.bloodAt(_hp, dir, e.heavy ? 34 : 18, 1);
        sound.play("hurt");
        fx.shake(e.heavy ? 0.65 : 0.4);
        tint("radial-gradient(ellipse at center, rgba(160,0,0,.15) 40%, rgba(160,0,0,.8))", 0.9, 0.22);
        if (v) {
          v.hurtN = (v.hurtN ?? 0) + 1;
          v.flash = 1;
          v.flashColor.setRGB(1.6, 0.2, 0.1);
        }
        break;
      case "soul":
        sound.play("soul");
        break;
      // ---------------------------------------------------------------- arco
      case "swapStart":
        sound.play("swap");
        if (v) v.swapN = (v.swapN ?? 0) + 1;
        break;
      case "swap":
        weaponUi(e.weapon, w.player);
        callout(e.weapon === "bow" ? "Arco" : "Espada", "#f0e4cc");
        break;
      case "draw":
        if (v) v.shotN = (v.shotN ?? 0) + 1;
        if (v) v.lastSky = false;
        sound.play("draw", e.kind === "aim" ? 1.3 : 0.5);
        if (e.kind === "triad") learnMove("bwTriad");
        else if (e.kind === "blast") learnMove("bwBlast");
        else if (e.kind === "air") learnMove("bwAir");
        break;
      case "arrowFire":
        if (!e.quiet) sound.play("bow", e.kind === "full" ? 1.3 : e.kind === "flurry" ? 0.7 : 1);
        else sound.play("bow", 0.45);
        if (e.kind === "full") {
          learnMove("bwFull");
          cam.fov -= 2.5;
          fx.shake(0.14);
        }
        break;
      case "flurryCharge":
        sound.play("charge");
        break;
      case "flurry":
        learnMove("bwFlurry");
        callout(`Rajada ×${e.n}`, "#ffcf55");
        break;
      case "rain":
        learnMove("bwRain");
        if (v) {
          v.shotN = (v.shotN ?? 0) + 1;
          v.lastSky = true;
        }
        sound.play("bow", 1.3);
        fx.ring(e.x, e.z, TUNING.bow.rain.r, 0xffcf55, 1.1, 0.06);
        break;
      case "arrowHit": {
        _hp.set(e.x, e.y, e.z);
        if (e.kind !== "blast" && !e.noStick) {
          fx.bloodAt(_hp, dir, e.crit ? 18 : e.kind === "full" ? 22 : 7, e.kind === "full" ? 1.1 : 0.6, false);
          sound.play("arrowHit", e.crit || e.kind === "full" ? 1.3 : 0.8);
          if (v) fx.arrows.stick(e.x, e.y, e.z, e.vx, e.vy, e.vz, e.kind, v.a.root, 0.18 + Math.random() * 0.1);
        }
        dmgNum(w.t, e.x, e.y + 0.25, e.z, e.crit ? `${e.dmg}!` : `${e.dmg}`, e.crit ? "#ffd040" : e.kind === "full" || e.kind === "blast" ? "#ffb070" : e.kind === "thunder" ? "#bfe6ff" : e.kind === "ice" ? "#c6f2ff" : e.kind === "poison" ? "#8dff5a" : "#fff", e.crit || e.kind === "full");
        if (e.crit && (e.kind === "full" || e.kind === "heavy")) callout("Crítico", "#ffd040");
        if (e.kind === "full") fx.shake(0.25);
        if (v) {
          v.flash = 1;
          v.flashColor.setRGB(1.4, 1.2, 1.1);
          v.hurtN = (v.hurtN ?? 0) + 1;
        }
        break;
      }
      case "arrowBlock":
        _hp.set(e.x, e.y, e.z);
        fx.sparksAt(_hp, _d.set(0, 0, 0), e.strong ? 22 : 10, e.strong ? 1.2 : 0.8);
        sound.play(e.parry ? "clang" : "tink");
        if (e.strong) fx.shake(0.15);
        if (actor && Math.random() < 0.3) taunt(actor, "guard");
        break;
      case "arrowStick":
        if (!e.wall) {
          fx.arrows.stick(e.x, e.y, e.z, e.vx, e.vy, e.vz, e.kind);
          fx.dust(e.x, e.y, e.z, e.kind === "rain" ? 2 : 5);
        }
        if (e.kind !== "rain" || Math.random() < 0.3) sound.play("arrowStick");
        break;
      case "blast":
        fx.blast(e.x, e.y, e.z, e.r);
        sound.play("blast");
        tint("rgba(255,120,30,1)", 0.18, 0.15);
        if (e.hits >= 2) callout(`Explosão ×${e.hits}`, "#ff9a40");
        break;
      case "noAmmo":
        callout("Sem flechas explosivas", "#c8b090");
        break;
      case "thunderCharge":
        sound.play("charge");
        sound.play("crackle");
        break;
      case "thunder":
        learnMove("bwThunder");
        fx.thunder(e.x, e.y, e.z, e.chain);
        sound.play("thunder");
        tint("rgba(200,230,255,1)", 0.35, 0.12);
        cam.fov -= 3;
        if (e.chain.length >= 2) callout(`Trovão ×${e.chain.length}`, "#bfe6ff");
        break;
      case "poisoned":
        learnMove("bwPoison");
        _hp.set(e.x, 1.2 * (actor?.F?.scale ?? 1), e.z);
        fx.mist(e.x, 0.9, e.z, [0.35, 0.75, 0.2], 10, 0.4, 0.8, 0.5);
        sound.play("poison", 1);
        if (e.stacks === 3) callout("Veneno ×3", "#8dff5a");
        break;
      case "poisonTick":
        dmgNum(w.t, e.x, e.y, e.z, `${e.dmg}`, "#8dff5a");
        _hp.set(e.x, e.y - 0.4, e.z);
        fx.burst(_hp, [0.4, 1, 0.25], 3 + e.stacks * 2, 0.05, 0.8, -0.3);
        break;
      case "poisonKill":
        callout("Envenenado", "#8dff5a");
        break;
      case "freeze":
        learnMove("bwIce");
        if (v) v.iceN = (v.iceN ?? 0) + 1;
        _hp.set(e.x, 1.1, e.z);
        fx.burst(_hp, [0.8, 0.95, 1], 18, 0.07, 3);
        fx.mist(e.x, 0.2, e.z, [0.85, 0.93, 1], 10, 0.6, 0.5, 0.6);
        sound.play("ice");
        break;
      case "frost":
        fx.frost(e.x, e.y, e.z, e.r);
        fx.shake(0.2);
        break;
      case "thaw":
        _hp.set(e.x, 1, e.z);
        fx.burst(_hp, [0.8, 0.95, 1], 12, 0.05, 2);
        sound.play("shatter", 0.5);
        break;
      case "shatter":
        _hp.set(e.x, e.y, e.z);
        fx.burst(_hp, [0.85, 0.97, 1], 50, 0.1, 7, 1);
        sound.play("shatter");
        fx.shake(0.3);
        dmgNum(w.t, e.x, e.y + 0.8, e.z, `${e.dmg}`, "#bff0ff", true);
        callout("Estilhaço", "#bff0ff");
        break;
      case "jump":
        sound.play("dodge");
        if (v) v.jumpN = (v.jumpN ?? 0) + 1;
        break;
      case "vault":
        sound.play("kick");
        if (v) v.jumpN = (v.jumpN ?? 0) + 1;
        break;
      case "land":
        if (v) v.jumpN = (v.jumpN ?? 0) + 1;
        if (e.hard) fx.shake(0.15);
        fx.ring(e.x, e.z, 0.9, 0xc8b090, 0.3, (w.player.y ?? 0) + 0.04);
        break;
      case "leap":
        // impulso: poeira nos pés
        fx.ring(e.x, e.z, 0.8, 0xc8b090, 0.3, (e.y ?? 0) + 0.04);
        if (v) v.jumpN = (v.jumpN ?? 0) + 1;
        sound.play("dodge");
        break;
      case "leapLand":
        fx.shake(e.move === "JF" ? 0.45 : 0.25);
        fx.ring(e.x, e.z, e.move === "JF" ? 2.2 : 1.6, 0xd8c0a0, 0.35, (e.y ?? 0) + 0.05);
        _hp.set(e.x, (e.y ?? 0) + 0.1, e.z);
        fx.sparksAt(_hp, _d.set(0, 0, 0), e.move === "JF" ? 26 : 14, 1);
        break;
      case "plunge":
        fx.shake(0.6);
        fx.ring(e.x, e.z, 3, 0xffd9a0, 0.4, (w.player.y ?? 0) + 0.05);
        _hp.set(e.x, (w.player.y ?? 0) + 0.1, e.z);
        fx.sparksAt(_hp, _d.set(0, 0, 0), 40, 1.2);
        sound.play("heavyHit");
        if (e.hits >= 2) callout("Golpe aéreo", "#ffd9a0");
        break;
      case "heal":
        sound.play("heal");
        fx.ring(w.player.x, w.player.z, 2, 0xffb070, 0.6);
        callout(`+${e.amount}`, "#ffb070");
        break;
      case "healStart":
        break;
      case "wave":
        setTimeout(() => {
          const f = w.actors.find((a) => a.team === "enemy" && a.alive);
          if (f && world === w) taunt(f, "wave");
        }, 1400);
        showBanner(e.name);
        hud.wave.textContent = e.name;
        sound.play("wave");
        break;
      case "win":
        setTimeout(() => showResult(w, true), 1800);
        break;
      case "lose":
        setTimeout(() => showResult(w, false), 2200);
        break;
    }
  }
  FXOFF.y = 0;
}
let bannerTimer;
function showBanner(text) {
  hud.banner.textContent = text;
  hud.banner.classList.add("on");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => hud.banner.classList.remove("on"), 2000);
}

// ------------------------------------------------------------------------------ partida
let world = null, running = false, paused = false, difficulty = "normal";
const COMBOS =
  "<b>Combinações</b>: □ □ corte e chute · □ □ □ □ golpe final · □ △ corte duplo · □ □ △ redemoinho · △ □ forte e revés · segure △ giro · correndo □ investida · ✕ e no ar □ golpe aéreo · ○ na hora certa e □ contra-ataque · <b style='color:#ffd27a'>□ no instante em que a lâmina inimiga vai acertar: Golpe do Clarão</b> (mata o soldado na hora e encadeia em quem mais estiver atacando) · L1 parado abaixa debaixo do golpe, e logo depois □ corte ascendente, △ estocada que atravessa.";
const BOW_HELP =
  "<b>Arco</b> (troca: <kbd>C</kbd> / botão Arco / direcional para baixo): □ tiro rápido · segure △ tiro tenso (atravessa; na cabeça é crítico) · segure □ rajada dourada (foco) · □ □ △ tiro triplo · ○ flecha explosiva · segure ○ <b style='color:#9fd8ff'>trovão</b> (salta entre inimigos e paralisa; foco) · □ △ <b style='color:#86ff4a'>veneno</b> (mata aos poucos; até 3 doses) · □ ○ <b style='color:#c6f2ff'>gelo</b> (congela todos no rumo; foco) · ✕ e no ar □ tiro aéreo, △ chuva de flechas (foco). Escudos defendem de frente: acerte pelas costas.";
const HELP_DESK =
  "<kbd>WASD</kbd> mover · <kbd>Shift</kbd> correr · mouse gira a câmera · <kbd>clique</kbd>/<kbd>J</kbd> = □ ataque · <kbd>botão direito</kbd>/<kbd>K</kbd> = △ forte · <kbd>Q</kbd> = ○ defesa · <kbd>F</kbd> = ✕ pulo · <kbd>Espaço</kbd> esquiva · <kbd>E</kbd> chute · <kbd>R</kbd> cura · <kbd>Tab</kbd> mira (sem alvo: centraliza a câmera) · <kbd>Esc</kbd> pausa<br>" +
  COMBOS +
  "<br>" +
  BOW_HELP +
  "<br>Golpes com brilho <b style='color:#ff4030'>vermelho</b> não se defendem: esquive. Almas <b style='color:#ff4030'>vermelhas</b> curam, <b style='color:#3aa8ff'>azuis</b> enchem o foco.";
const HELP_TOUCH =
  "Direcional à esquerda (até a borda corre) · arraste à direita para girar a câmera · □ ataque · △ forte · ○ defesa (na hora certa apara) · ✕ pulo · L1 esquiva · R1 mira (sem alvo: centraliza a câmera) · Cura gasta foco.<br>" +
  COMBOS +
  "<br>" +
  BOW_HELP +
  "<br>Golpes com brilho <b style='color:#ff4030'>vermelho</b> não se defendem: esquive. Almas <b style='color:#ff4030'>vermelhas</b> curam, <b style='color:#3aa8ff'>azuis</b> enchem o foco.";
function helpHtml() {
  return input.touchMode ? HELP_TOUCH : HELP_DESK;
}

function clearViews() {
  nevoaView.reset();
  dunasView.reset();
  generalView.reset();
  for (const v of views.values()) {
    v.a.root.removeFromParent();
    v.trail?.mesh.removeFromParent();
    v.ice?.removeFromParent();
  }
  views.clear();
}

/** trava do mouse (pode ser recusada dentro de páginas incorporadas: o jogo segue sem ela) */
function lockPointer(el) {
  try {
    el.requestPointerLock?.()?.catch?.(() => {});
  } catch {}
}
/** celular: tela cheia e trava na horizontal quando o navegador deixa */
function landscape() {
  try {
    const d = document.documentElement;
    const fs = document.fullscreenElement ? Promise.resolve() : d.requestFullscreen?.({ navigationUI: "hide" });
    Promise.resolve(fs)
      .then(() => screen.orientation?.lock?.("landscape"))
      .catch(() => {});
  } catch {}
}

// modo: "ondas" (campanha, o Espadachim da Névoa é a última) ou "nevoa" (só o confronto com ele)
let mode = "ondas";
/** jornada: carrega os guerreiros e ergue a floresta (uma vez), depois começa */
async function startJornada() {
  const btn = $("#playJornada"), msg = $("#jCarregando");
  btn.disabled = true;
  sound.unlock();
  try {
    const falta = VARIANTS_J.filter((v) => !assets.variants.has(v));
    if (falta.length) {
      msg.textContent = "Chamando os guerreiros…";
      await assets.load(falta, mobile ? 4 : 8);
      for (const v of falta) makeAvatar(v);
    }
    await jv.preparar(QUALITY, renderer.capabilities.getMaxAnisotropy(), (t) => (msg.textContent = t));
    msg.textContent = "Afiando as lâminas…";
    await aquecerJornada();
    msg.textContent = "";
    btn.disabled = false;
    start("jornada");
  } catch (e) {
    console.error(e);
    msg.textContent = "Erro ao carregar a floresta";
    btn.disabled = false;
  }
}
/**
 * Compila de uma vez os sombreadores de tudo que a jornada usa (trajes de cada inimigo, armas,
 * luzes e neblina da floresta): sem isso, cada guerreiro novo que aparece trava o quadro.
 */
async function aquecerJornada() {
  const R = jv.R, ini = R.inicio;
  const tmp = [];
  const hx = ini.x, hz = ini.z + 6;
  HT = (x, z) => R.terreno.alturaEm(x, z);
  const lista = [["kael", null, "heroi"], ...Object.values(INIMIGOS).map((F) => [F.model, F, F.traje])];
  lista.forEach(([variant, F, traje], i) => {
    const a = makeAvatar(variant, F);
    try {
      if (traje) equiparTraje(a, traje);
    } catch (e) {
      console.warn("aquecer", traje, e);
    }
    const x = hx + (i % 6) * 1.2 - 3, z = hz + Math.floor(i / 6) * 1.2;
    a.root.position.set(x, Hy(x, z), z);
    scene.add(a.root);
    a.update(0, 5, true);
    tmp.push(a);
  });
  const vis = arena.group.visible;
  arena.group.visible = false;
  jv.ativar(true);
  camera.position.set(hx, Hy(hx, hz) + 2, hz - 6);
  camera.lookAt(hx, Hy(hx, hz) + 1, hz);
  try {
    await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
  } catch (e) {
    console.warn("compilar", e);
  }
  for (const a of tmp) a.root.removeFromParent();
  arena.group.visible = vis;
  jv.ativar(false);
  HT = null;
}
function start(m) {
  if (typeof m === "string") mode = m;
  const jornada = mode === "jornada";
  if (jornada && !jv.R) {
    startJornada();
    return;
  }
  sound.unlock();
  clearViews();
  // jornada: a floresta no lugar do pátio; o relevo entra na altura de tudo que se desenha
  jv.ativar(jornada);
  arena.group.visible = !jornada;
  HT = jornada ? (x, z) => jv.R.terreno.alturaEm(x, z) : null;
  FXOFF.relevo = jornada;
  FXOFF.h = jornada ? Hy : () => 0;
  FXOFF.y = 0;
  generalView.h = jornada ? Hy : () => 0;
  world = createWorld({ seed: (Math.random() * 1e9) | 0, difficulty, ...(jornada ? { jornada: jv.R } : mode === "nevoa" ? { waves: NEVOA_WAVES } : mode === "dunas" ? { waves: DUNAS_WAVES } : mode === "general" ? { waves: GENERAL_WAVES } : {}) });
  cam.y = (world.player.y ?? 0) + Hy(world.player.x, world.player.z);
  cam.col = undefined;
  if (jornada) setTimeout(() => world?.jornada && jv.local(world.jornada.regiao.nome), 600);
  cam.yaw = cam.inputYaw = world.player.yaw;
  cam.px = world.player.x;
  cam.pz = world.player.z;
  cam.pitch = CAM.pitch;
  cam.dist = CAM.dist;
  $("#start").hidden = $("#result").hidden = $("#pause").hidden = true;
  hud.root.hidden = false;
  $("#touch").hidden = !input.touchMode;
  input.wantLock = !input.touchMode;
  if (!input.touchMode) lockPointer(canvas);
  else landscape();
  hud.bars.classList.remove("on");
  running = true;
  paused = false;
}
function showResult(w, win) {
  running = false;
  document.exitPointerLock?.();
  const s = w.stats;
  $("#result h2").textContent = win ? "Vitória" : "Derrota";
  $("#result h2").style.color = win ? "#ffd8a8" : "#ff6a5a";
  const rows = [
    ["Ondas vencidas", `${win ? w.waves.length : w.wave} de ${w.waves.length}`],
    ["Tempo", `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, "0")}`],
    ["Inimigos abatidos", s.kills],
    ["Finalizações", s.finishers],
    ["Aparos perfeitos", s.parries],
    ["Esquivas perfeitas", s.perfectDodges],
    ["Maior série", s.bestCombo],
    ["Dano recebido", s.damageTaken],
  ];
  $("#result table").innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("");
  $("#result").hidden = false;
  $("#touch").hidden = true;
}
function setPaused(on) {
  if (!running) return;
  paused = on;
  $("#pause").hidden = !on;
  $("#pause .helpCopy").innerHTML = helpHtml();
  if (on) document.exitPointerLock?.();
  else if (!input.touchMode) lockPointer(canvas);
}
addEventListener("keydown", (e) => {
  if (e.code === "Escape" || e.code === "KeyP") setPaused(!paused);
});
$("#pauseBtn").addEventListener("click", () => setPaused(true));
$("#pauseBtn").addEventListener("touchstart", (e) => {
  e.stopPropagation();
  setPaused(true);
});
$("#resume").addEventListener("click", () => setPaused(false));
$("#restart").addEventListener("click", () => start());
$("#again").addEventListener("click", () => start());
$("#play").addEventListener("click", () => start("ondas"));
$("#playBoss").addEventListener("click", () => start("nevoa"));
$("#playDunas").addEventListener("click", () => start("dunas"));
$("#playGeneral").addEventListener("click", () => start("general"));
$("#playJornada").addEventListener("click", () => start("jornada"));
for (const b of document.querySelectorAll("#diff button"))
  b.addEventListener("click", () => {
    difficulty = b.dataset.d;
    for (const o of document.querySelectorAll("#diff button")) o.classList.toggle("sel", o === b);
  });
input.onAny = () => ($("#help").innerHTML = helpHtml());
$("#help").innerHTML = helpHtml();
// quando publicado como página: uma versão nova recarrega o jogo; a dificuldade escolhida volta
{
  const hot = window.claude?.hot;
  const pick = (d) => document.querySelector(`#diff button[data-d="${d}"]`)?.click();
  hot?.snapshot?.(() => ({ difficulty }));
  hot?.ready?.((d) => d?.difficulty && pick(d.difficulty));
}

// ------------------------------------------------------------------------------ laço
let acc = 0, last = performance.now(), showcase = null;
const EDGES = ["light", "heavy", "dodge", "blockPressed", "kick", "jump", "heal", "lock", "swap", "interact"];
const pendingEdges = Object.fromEntries(EDGES.map((k) => [k, false]));
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!arena) return;
  const raw = input.read();
  // toques/apertos ficam guardados até um passo da simulação usá-los (telas de 90/120 Hz têm
  // quadros sem passo; sem isso o segundo □ de uma combinação podia se perder)
  for (const k of EDGES) pendingEdges[k] = !!(world && running && !paused) && (pendingEdges[k] || !!raw[k]);
  // jornada: bolsa e mapa (pausa o jogo enquanto aberta)
  if (raw.bag && world?.jornada && running) {
    if (jv.invAberto) jv.fecharInv();
    else if (!paused && world.player.alive) jv.abrirInv(world);
  }
  let w = world ?? showcase;
  let simDt = 0;
  if (world && !paused) {
    w = world;
    // entrada relativa à câmera
    cam.stickHeld = Math.hypot(raw.x, raw.y) > 0.2;
    const iy = cam.inputYaw;
    const fwd = { x: Math.sin(iy), z: Math.cos(iy) }, right = { x: -Math.cos(iy), z: Math.sin(iy) };
    const inp = running && L.autoplay
      ? L.autoplay(w)
      : running
      ? {
          ...emptyInput(),
          mx: fwd.x * raw.y + right.x * raw.x,
          mz: fwd.z * raw.y + right.z * raw.x,
          sprint: raw.sprint, heavyHeld: raw.heavyHeld, lightHeld: raw.lightHeld, block: raw.block, aimYaw: cam.yaw,
          ...pendingEdges,
        }
      : emptyInput();
    acc += rdt * (L.speed ?? 1); // L.speed: depuração (o robô atravessa a região mais rápido)
    let first = true;
    const t0 = w.t;
    if (L.freezeAt !== null && w.t >= L.freezeAt) acc = 0;
    const hadLock = w.lock;
    while (acc >= DT && !(L.freezeAt !== null && w.t >= L.freezeAt)) {
      // robô de testes: decide a cada passo (com L.speed alto, vários passos por quadro)
      step(w, DT, L.autoplay && running && !first ? L.autoplay(w) : first ? inp : { ...inp, light: false, heavy: false, dodge: false, blockPressed: false, kick: false, jump: false, heal: false, lock: false, swap: false, interact: false });
      if (first) for (const k of EDGES) pendingEdges[k] = false;
      // Mira sem alvo à vista: câmera volta para trás do herói
      if (first && inp.lock && !w.lock && !hadLock && running && !L.autoplay) cam.recenter = 0.6;
      handleEvents(w);
      first = false;
      acc -= DT;
    }
    simDt = w.t - t0;
  } else if (!world && showcase) simDt = rdt;
  if (!w) return;
  // atores (jornada: só os perto do herói existem na cena; quem some na fumaça fica invisível)
  const J = w.jornada, pl = w.player;
  for (const actor of w.actors) {
    let v = views.get(actor.id);
    if (J && actor !== pl) {
      const d2 = (actor.x - pl.x) ** 2 + (actor.z - pl.z) ** 2;
      if (d2 > 95 * 95) {
        if (v) {
          v.a.root.visible = false;
          if (v.trail) v.trail.mesh.visible = false;
        }
        continue;
      }
    }
    if (!v) v = createView(actor);
    if (J) {
      v.a.root.visible = !actor.hidden;
      if (v.trail) v.trail.mesh.visible = !actor.hidden;
    }
    if (actor.team === "player") {
      lockOnNow = !!w.lock;
      kaelGear(v, actor);
    }
    animateView(v, actor, w, simDt);
    if (v.kind === "du") {
      dunasRim(v, actor, w);
      v.a.root.visible = !actor.gone;
    }
    if (v.kind === "gn") generalRim(v, actor, w);
    if (v.kind === "nv") {
      nevoaRim(v, actor, w);
      // o clone estourado some
      v.a.root.visible = !actor.gone;
      if (v.trail && actor.gone) v.trail.mesh.visible = false;
    }
    const d = camera.position.distanceTo(v.a.root.position);
    v.a.update(actor.state === "frozen" ? 0 : simDt, d, true, true);
    if (v.kind === "gn") generalGear(v, actor);
    v.gear?.traje?.update?.(simDt, actor);
    if (actor.team === "enemy") {
      iceShell(v, actor, simDt);
      statusFx(actor, simDt);
    }
    if (actor.team === "player") {
      if (v.weapon) v.weapon.visible = actor.weapon !== "bow";
      bowAura(v, actor, simDt);
    }
    if (simDt > 0) updateTrail(v, actor);
  }
  const look = running && !paused ? raw : { lookX: 0, lookY: 0 };
  updateCamera(rdt, w, look);
  if (!running && !world) cam.yaw += rdt * 0.08;
  if (simDt > 0) arrowFx(w);
  // (a névoa e as dunas mexem na neblina da arena: fora da jornada)
  if (!w.jornada) {
    nevoaView.frame(w, simDt > 0 ? simDt : 0, views, camera);
    dunasView.frame(w, simDt > 0 ? simDt : 0, views, camera);
  }
  generalView.frame(w, simDt > 0 ? simDt : 0, views, camera);
  fx.update(simDt > 0 ? simDt : rdt * 0.02, w.souls, w.arrows);
  if (w.jornada) jv.frame(w, simDt, rdt, now, camera);
  else arena.update(now / 1000, w.player);
  if (tintT > 0 && (tintT -= rdt) <= 0) hud.tint.style.opacity = 0;
  if (w.player.state !== "finisher") hud.bars.classList.remove("on");
  if (running || world) {
    updateHud(w);
    drawOverlay(w);
  }
  renderer.render(scene, camera);
}

load()
  .then(() => {
    // vitrine: o Kael parado no pátio atrás do menu
    showcase = createWorld({ seed: 1 });
    $("#play").disabled = false;
    $("#play").textContent = "Lutar";
    $("#playBoss").disabled = false;
    $("#playDunas").disabled = false;
    $("#playGeneral").disabled = false;
    $("#playJornada").disabled = false;
    requestAnimationFrame(frame);
  })
  .catch((e) => {
    console.error(e);
    $("#play").textContent = "Erro ao carregar";
  });
Object.defineProperty(L, "world", { get: () => world });
Object.assign(L, { views, cam, start, input, scene, T, emptyInput, forceNevoa, forceDunas, forceGeneral, makeAvatar, assets, jv, renderer, camera, botJornada: (log) => criarBotJornada(world, rotaFloresta(), { log }) });
