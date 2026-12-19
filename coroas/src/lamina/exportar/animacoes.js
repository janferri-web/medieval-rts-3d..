// Lâmina — clipes novos do herói (Haruki) para o porte em Godot. Este arquivo só é lido pelo
// exportador (personagens.js → exportar-godot.html); o jogo web não muda.
//
// Fontes de tempo: design/gdd/golpes-combos.md §2.2/§2.4/§2.5 e design/gdd/estilos-luta.md §2.7/§2.8.
// Mesmo estilo de coroas/src/anim/BladeClips.ts: funções de pose (u = 0..1) com quadros-chave;
// IK nas pernas e braços; +Z frente, +X esquerda do personagem, graus, corpo de 1,80 m.
// Regras de acabamento deste arquivo:
//  - antecipação legível (o corpo enrola para o lado oposto ao corte antes de soltar);
//  - a lâmina percorre um ARCO (mão e direção da lâmina parametrizadas por ângulo), não uma reta;
//  - o quadril chega antes da mão (as chaves do quadril estão adiantadas ~0,03–0,05 em u);
//  - o peso aparece na recuperação: o corpo fica no fim do golpe e só depois volta à guarda;
//  - tudo no lugar (in place): o deslocamento é da simulação; aqui só passos curtos de base.
// Evento `impact` = quadro do golpe (vira `impacto` em clipes.json). Golpes com dois cortes têm
// `impact` (o primeiro) e `impact2`; os chutes que abrem a guarda têm `kick`.
import { keys } from "../../anim/Pose";
import { swordArm, lerpV, nrm, death, MILITARY_CLIPS } from "../../anim/MilitaryClips";
import { NEVOA_CLIPS } from "../../anim/NevoaClips";
import { GENERAL_CLIPS } from "../../anim/GeneralClips";
import { BLADE_FOE_CLIPS } from "../../anim/BladeClips";

const ANKLE = 0.075;
const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
const sin = Math.sin;
const cos = Math.cos;

const GUARD_H = [-0.25, 0.95, 0.2];
const GUARD_B = [0.1, 0.42, 1];
const FREE_L = [0.28, 0.98, 0.14];

const clamp01 = (x) => Math.max(0, Math.min(1, x));
/** 0..1 suave entre a e b */
const seg = (u, a, b) => {
  const x = clamp01((u - a) / (b - a || 1));
  return x * x * (3 - 2 * x);
};
/** 0..1 que acelera (corte: sai devagar e chega rápido no impacto) e desacelera no fim */
const whip = (u, a, b) => {
  const x = clamp01((u - a) / (b - a || 1));
  return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
};
const lerp = (a, b, t) => a + (b - a) * t;
/** mão num arco horizontal em volta do peito (ângulo: 0 = frente, +90 = esquerda) */
const arcH = (deg, r, y, z0 = 0.08) => [r * sin(deg * D2R), y, z0 + r * cos(deg * D2R)];
/** direção radial horizontal (lâmina para fora do arco), com inclinação vertical */
const radH = (deg, tilt = 0) => nrm([sin(deg * D2R), tilt, cos(deg * D2R)]);
/** mão num arco vertical (plano sagital) em volta do ombro: 0 = em cima, +90 = frente */
const arcV = (deg, r, c = [-0.06, 1.3, 0.08]) => [c[0], c[1] + r * cos(deg * D2R), c[2] + r * sin(deg * D2R)];
const radV = (deg, side = 0) => nrm([side, cos(deg * D2R), sin(deg * D2R)]);
/** fio da lâmina na frente do movimento (dir = +1 corte da direita para a esquerda) */
const flatEdge = (b, dir) => [dir * b[2], 0.05, -dir * b[0]];
/** fio no corte vertical (de cima para baixo e para a frente) */
const chopEdge = (b) => [0, -b[2], b[1]];
const vslerp = (a, b, t) => nrm(lerpV(a, b, t));

function twoHandL(handR, blade, gap = 0.1, edge = null) {
  const b = nrm(blade);
  const r = { hand: [handR[0] - b[0] * gap + 0.01, handR[1] - b[1] * gap, handR[2] - b[2] * gap], pole: [1, -0.5, -0.4], curl: 0.92, thumb: 0.9 };
  if (!edge) return r;
  // empunhadura fechada: a mão esquerda orientada como a direita (dedos no fio, palma no mesmo lado),
  // o punho fecha em volta do mesmo eixo (cabo da katana / haste da lança dos Mortos)
  const d = edge[0] * b[0] + edge[1] * b[1] + edge[2] * b[2];
  const E = nrm([edge[0] - b[0] * d, edge[1] - b[1] * d, edge[2] - b[2] * d]);
  const P = [b[1] * E[2] - b[2] * E[1], b[2] * E[0] - b[0] * E[2], b[0] * E[1] - b[1] * E[0]];
  return { ...r, fingers: E, palm: P.map((v) => SINAL_PALMA_E * v), curl: 0.95 };
}
const SINAL_PALMA_E = 1;
const freeL = (h = FREE_L, curl = 0.55) => ({ hand: h, pole: [1, -0.4, -0.4], curl, thumb: 0.4 });
function base(width = 0.21, front = 0.2, back = -0.17, turn = 20) {
  return {
    legL: { ankle: [width * 0.85, ANKLE, front], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-width, ANKLE, back], yaw: turn, pole: [-0.35, 0, 1] },
  };
}
/** de joelho direito no chão (k = 0 base, 1 ajoelhado); o pé esquerdo à frente */
function kneelLegs(k, front = 0.3) {
  return {
    legL: { ankle: [0.2, ANKLE, 0.2 + (front - 0.2) * k], yaw: 10, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.2, ANKLE + 0.04 * k, -0.17 - 0.3 * k], yaw: 20, pole: [-0.3, -0.6 * k, 1], pitch: -45 * k, toes: 38 * k },
  };
}
/** pernas encolhidas no ar (a altura vem da simulação) */
function airLegs(t, open = 0) {
  return {
    legL: { ankle: [0.18, ANKLE + 0.42 * t, 0.12 + 0.16 * t + 0.1 * open], yaw: 10, pole: [0.25, 0, 1], pitch: -22 * t },
    legR: { ankle: [-0.18, ANKLE + 0.32 * t, -0.14 - 0.14 * t - 0.12 * open], yaw: 18, pole: [-0.25, 0, 1], pitch: -30 * t, toes: -8 * t },
  };
}

// ==================================================================== golpes-combos.md §2.2
/**
 * Presa do Tigre (`RH`, 0,78 s; impacto u = 0,34 = 16 q de 47): sai da investida, finca o pé da
 * frente, enrola o corpo para a esquerda com a lâmina atrás do ombro esquerdo e solta um corte
 * horizontal de 200° da esquerda para a direita; o pé de trás gira no chão. Fica aberto no fim.
 */
function tigerTurn(u) {
  const coil = seg(u, 0, 0.22) * (1 - seg(u, 0.24, 0.42));
  const s = whip(u, 0.22, 0.46);
  const rec = seg(u, 0.62, 1);
  const hipsLead = whip(u, 0.19, 0.42); // o quadril chega antes da mão
  const th = lerp(125, -100, s);
  let hand = u < 0.22 ? lerpV(GUARD_H, arcH(125, 0.52, 1.12), seg(u, 0, 0.22)) : arcH(th, 0.56, 1.08 - 0.08 * sin(Math.PI * s));
  let blade = u < 0.22 ? vslerp(GUARD_B, radH(150, 0.1), seg(u, 0, 0.22)) : radH(th + 25 * (1 - s), 0.06);
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const edge = lerpV([0, -1, 0], flatEdge(blade, -1), (u >= 0.2 ? 1 : 0) * (1 - rec));
  const low = Math.max(coil, s) * (1 - rec);
  return {
    hips: { y: -0.08 - 0.12 * low, yaw: lerp(34 * seg(u, 0, 0.2), -46, hipsLead) * (1 - rec), z: 0.04 * low, pitch: 6 * low },
    spine: { pitch: 6 + 10 * low, yaw: lerp(40 * seg(u, 0, 0.22), -52, s) * (1 - rec), roll: -6 * s * (1 - rec) },
    neck: { yaw: (-20 * coil + 30 * s) * (1 - rec), pitch: -6 * low },
    armL: freeL(lerpV(lerpV(FREE_L, [0.12, 1.2, 0.36], coil), [0.56, 1.14, -0.12], s * (1 - rec))),
    armR: swordArm(hand, blade, edge, [-0.7, -0.6, -0.4]),
    legL: { ankle: [0.2, ANKLE, 0.26], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.24 + 0.06 * s * (1 - rec), ANKLE, -0.22 + 0.1 * s * (1 - rec)], yaw: 20 + 30 * s * (1 - rec), pole: [-0.35, 0, 1], pitch: -10 * low, toes: 16 * low },
  };
}

/**
 * Dupla Montanha (`H3`, 0,95 s; impacto u = 0,44 = 25 q de 57): ergue a espada a duas mãos acima
 * e atrás da cabeça, sobe nas pontas e arqueia o tronco (antecipação longa, golpe imbloqueável),
 * e despenca num corte vertical até o chão com passo largo e o joelho de trás quase no chão.
 */
function mountain(u) {
  const raise = seg(u, 0, 0.34);
  const s = whip(u, 0.37, 0.46);
  const hold = 1 - seg(u, 0.66, 1);
  const lag = lerp(95, 0, s);
  const ph = lerp(-28 * raise, 128, s);
  let hand = arcV(ph, 0.62);
  let blade = radV(ph - lag * raise);
  if (u < 0.37) {
    hand = lerpV(GUARD_H, arcV(-28, 0.62), raise);
    blade = vslerp(GUARD_B, radV(-28 - 95), raise);
  }
  hand = lerpV(GUARD_H, hand, hold);
  blade = vslerp(GUARD_B, blade, hold);
  const step = seg(u, 0.3, 0.46) * hold;
  const hipsDown = seg(u, 0.36, 0.45) * hold;
  return {
    hips: { y: -0.05 + 0.03 * raise * (1 - s) - 0.3 * hipsDown, pitch: -4 * raise * (1 - s) + 14 * hipsDown, z: 0.12 * step },
    spine: { pitch: -16 * raise * (1 - s) + 34 * s * hold, yaw: -6 * raise * (1 - s) },
    neck: { pitch: 12 * raise * (1 - s) - 26 * s * hold },
    armL: raise > 0.25 || s > 0 ? twoHandL(hand, blade) : freeL(lerpV(FREE_L, [0.05, 1.3, 0.2], raise * 4)),
    armR: swordArm(hand, blade, lerpV([0, -1, 0], chopEdge(blade), Math.max(raise, s) * hold), [-0.7, -0.3, -0.6]),
    legL: { ankle: [0.2, ANKLE, 0.2 + 0.4 * step], yaw: 10, pole: [0.25, 0, 1], pitch: 10 * raise * (1 - s) },
    legR: { ankle: [-0.21, ANKLE + 0.03 * hipsDown, -0.2 - 0.14 * step], yaw: 22, pole: [-0.3, -0.3 * hipsDown, 1], pitch: -16 * raise * (1 - s) - 30 * hipsDown, toes: 20 * raise * (1 - s) + 30 * hipsDown },
  };
}

/**
 * Martelo do Rio (`KH`, 0,8 s; impacto u = 0,375 = 18 q de 48): emenda do chute; o pé desce à frente,
 * a espada sobe por cima do ombro ESQUERDO (corpo enrolado para a esquerda) e desce em diagonal
 * até embaixo à direita, a duas mãos, como uma marreta.
 */
function hammer(u) {
  const w = seg(u, 0, 0.28);
  const s = whip(u, 0.29, 0.4);
  const rec = seg(u, 0.6, 1);
  const H0 = [0.26, 1.72, -0.04], H1 = [0.0, 1.78, 0.42], H2 = [-0.4, 0.62, 0.52];
  const B0 = [0.42, 0.46, -0.78], B1 = [0.12, 0.95, 0.3], B2 = [-0.55, -0.55, 0.62];
  let hand, blade;
  if (u < 0.29) {
    hand = lerpV(GUARD_H, H0, w);
    blade = vslerp(GUARD_B, B0, w);
  } else {
    hand = s < 0.5 ? lerpV(H0, H1, s * 2) : lerpV(H1, H2, (s - 0.5) * 2);
    blade = s < 0.5 ? vslerp(B0, B1, s * 2) : vslerp(B1, B2, (s - 0.5) * 2);
  }
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const lead = whip(u, 0.26, 0.38);
  const kickDown = seg(u, 0, 0.2); // o pé do chute (direito) desce à frente
  const low = s * (1 - rec);
  return {
    hips: { y: -0.06 - 0.2 * low, yaw: (30 * w - 58 * lead) * (1 - rec), pitch: -4 * w + 14 * low, z: 0.06 * low },
    spine: { pitch: -8 * w * (1 - s) + 28 * low, yaw: (36 * w - 70 * s) * (1 - rec), roll: (6 * w - 10 * s) * (1 - rec) },
    neck: { pitch: 8 * w * (1 - s) - 20 * low, yaw: (-16 * w + 30 * s) * (1 - rec) },
    armL: w > 0.3 ? twoHandL(hand, blade) : freeL(lerpV(FREE_L, [0.2, 1.4, 0.1], w * 3)),
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [-0.6, 0.2, -0.5], s * (1 - rec)), [-0.6, -0.4, -0.6]),
    legL: { ankle: [0.21, ANKLE, -0.16 + 0.08 * low], yaw: 18, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.2, ANKLE + 0.22 * (1 - kickDown), lerp(0.3, 0.26, kickDown) + 0.08 * low], yaw: 10, pole: [-0.3, 0, 1], pitch: 10 * (1 - kickDown) },
  };
}

/**
 * Esquiva para a frente (0,55 s, mesma duração de klDodgeL/R/B): não é corrida. O corpo afunda e
 * mergulha para a frente por baixo do golpe, ombro direito baixo, a espada recolhida atrás do
 * quadril; o pé esquerdo vai longe, a perna de trás estica, e o corpo volta à base no fim.
 */
function dodgeFwd(u) {
  const crouch = keys(u, [[0, 0], [0.12, 1], [0.32, 0.85], [0.72, 0.6], [1, 0]]);
  const dive = keys(u, [[0.06, 0], [0.3, 1], [0.6, 0.85], [0.92, 0]]);
  const tuck = keys(u, [[0, 0], [0.14, 1], [0.8, 1], [1, 0]]);
  return {
    hips: { y: -0.08 - 0.16 * crouch - 0.18 * dive, pitch: 10 * crouch + 26 * dive, roll: -8 * dive, z: 0.06 * dive },
    spine: { pitch: 8 * crouch + 26 * dive, roll: -10 * dive, yaw: 8 * dive },
    neck: { pitch: -10 * crouch - 26 * dive, roll: 6 * dive },
    armL: freeL(lerpV(FREE_L, [0.32, 0.82, 0.46], dive), 0.4),
    armR: swordArm(lerpV(GUARD_H, [-0.4, 0.86, -0.16], tuck), vslerp(GUARD_B, [0.12, -0.08, -1], tuck), [0, -1, 0], [-0.8, -0.3, -0.2]),
    legL: { ankle: [0.2, ANKLE + 0.1 * seg(u, 0.05, 0.18) * (1 - seg(u, 0.18, 0.3)), 0.18 + 0.34 * dive], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.2, ANKLE, -0.18 - 0.34 * dive], yaw: 20, pole: [-0.35, 0, 1], pitch: -26 * dive, toes: 32 * dive },
  };
}

// ==================================================================== finalizações (§2.4)
/** joelhos dobrados, tronco caído: a pose de quem está quebrado */
function kneelBody(k) {
  return {
    hips: { y: -0.08 - 0.4 * k, pitch: 10 * k, z: -0.06 * k },
    legL: { ankle: [0.18, ANKLE, 0.26 * k + 0.1], yaw: 10, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.18, ANKLE + 0.05 * k, -0.42 * k - 0.05], yaw: 18, pole: [-0.3, -0.6 * k, 1], pitch: -50 * k, toes: 40 * k },
  };
}
/**
 * Vítima da Sombra Atrás (`FC`, 1,8 s; golpe u = 0,19 = 0,34 s): ajoelhada, de costas para o herói;
 * a estocada nas costas arqueia o corpo para trás (peito para a frente, cabeça jogada para trás,
 * braços abertos), a lâmina sai (u ≈ 0,32), o corpo amolece e tomba de cara no chão.
 */
function executedBack(u) {
  const arch = keys(u, [[0.15, 0], [0.2, 1], [0.32, 0.9], [0.4, 0.2], [1, 0]]);
  const slump = keys(u, [[0.32, 0], [0.5, 1], [1, 1]]);
  const fall = keys(u, [[0.52, 0], [0.82, 1], [1, 1]]);
  const twitch = u > 0.82 ? 0.6 * sin(u * 60) * (1 - seg(u, 0.85, 1)) : 0;
  const b = kneelBody(1);
  return {
    hips: { y: -0.48 - 0.24 * fall, pitch: 10 - 14 * arch + 10 * slump + 48 * fall, z: -0.06 + 0.16 * fall, roll: 6 * fall },
    spine: { pitch: 18 - 40 * arch + 20 * slump + 26 * fall + twitch, roll: 4 + 8 * slump },
    neck: { pitch: 14 - 34 * arch + 18 * slump - 30 * fall },
    head: { pitch: 6 - 20 * arch + 10 * slump, yaw: 30 * fall },
    armL: { hand: lerpV(lerpV(lerpV([0.26, 0.6, 0.3], [0.56, 1.06, 0.06], arch), [0.24, 0.42, 0.2], slump), [0.38, 0.3, 0.72], fall), pole: [1, -0.4, -0.2], curl: 0.5 - 0.3 * arch },
    armR: { hand: lerpV(lerpV(lerpV([-0.32, 0.36, 0.22], [-0.56, 1.0, 0.04], arch), [-0.26, 0.4, 0.18], slump), [-0.4, 0.28, 0.66], fall), pole: [-1, -0.4, -0.2], curl: 0.7 - 0.4 * arch },
    legL: { ankle: [0.18, ANKLE + 0.02 * fall, lerp(0.36, -0.36, fall)], yaw: 10, pole: [0.3, -0.7 * fall, 1], pitch: -40 * fall, toes: 20 * fall },
    legR: b.legR,
  };
}

/**
 * Garra do Céu (`FA`, 0,9 s; impacto no pouso u = 0,4): vem do alto com a espada erguida a duas mãos
 * e a ponta para baixo, crava a lâmina num alvo caído a 0,6 m (agachamento fundo), torce,
 * arranca para o lado e sacode o sangue da lâmina.
 */
function plungeStab(u) {
  const up = keys(u, [[0, 0.6], [0.2, 1], [0.34, 1], [0.4, 0]]);
  const down = keys(u, [[0.33, 0], [0.4, 1], [0.64, 1], [0.76, 0]]);
  const twist = keys(u, [[0.44, 0], [0.56, 1], [0.64, 1], [0.72, 0]]);
  const rip = keys(u, [[0.62, 0], [0.74, 1], [0.82, 1], [0.9, 0]]);
  const flick = keys(u, [[0.82, 0], [0.88, 1], [1, 0]]);
  const tuck = keys(u, [[0, 0.8], [0.2, 1], [0.36, 0.5], [0.4, 0]]);
  let hand = lerpV(lerpV(GUARD_H, [-0.04, 1.84, 0.24], up), [-0.04, 0.66, 0.56], down);
  hand = lerpV(hand, [-0.52, 1.18, 0.32], rip);
  hand = lerpV(hand, [-0.44, 0.82, 0.26], flick);
  let blade = vslerp(vslerp(GUARD_B, [0, -0.85, 0.52], up), [0, -0.84, 0.54], down);
  blade = vslerp(blade, [-0.95, 0.25, 0.2], rip);
  blade = vslerp(blade, [-0.4, -0.6, 0.6], flick);
  const two = Math.max(up, down) > 0.4 && rip < 0.4;
  const land = Math.max(down, 0.5 * rip);
  const air = airLegs(tuck);
  return {
    hips: { y: -0.04 - 0.1 * tuck - 0.4 * land, pitch: 8 * tuck + 22 * down, z: -0.04 * down, yaw: -16 * rip + 8 * flick },
    spine: { pitch: -8 * up + 30 * down - 6 * rip, yaw: 4 * twist - 28 * rip, roll: 6 * twist },
    neck: { pitch: 6 * up - 26 * down, yaw: 16 * rip },
    armL: two ? twoHandL(hand, blade) : freeL(lerpV(FREE_L, [0.42, 1.02, -0.06], rip)),
    armR: swordArm(hand, blade, lerpV(lerpV([0, 0, 1], [-1, 0, 0], twist), [0, 0.2, 1], rip), [-0.8, -0.2, -0.2]),
    legL: { ...air.legL, ankle: [0.2, air.legL.ankle[1], air.legL.ankle[2] + 0.18 * land] },
    legR: { ...air.legR, ankle: [-0.2, air.legR.ankle[1], air.legR.ankle[2] - 0.2 * land], pitch: (air.legR.pitch ?? 0) - 18 * land, toes: 28 * land },
  };
}

/**
 * Prego da Terra (`FD`, 0,8 s; impacto u = 0,375 = 0,30 s): o alvo está deitado a 0,8 m. Passo
 * dentro, ergue a espada a duas mãos com a ponta para baixo, cai de joelho e crava; torce, arranca
 * para cima e se levanta.
 */
function groundStab(u) {
  const raise = seg(u, 0, 0.26);
  const st = whip(u, 0.28, 0.375);
  const twist = keys(u, [[0.42, 0], [0.52, 1], [0.6, 1], [0.66, 0]]);
  const pull = seg(u, 0.6, 0.74);
  const rec = seg(u, 0.74, 1);
  let hand = lerpV(lerpV(GUARD_H, [-0.06, 1.6, 0.36], raise), [-0.04, 0.58, 0.66], st);
  let blade = vslerp(vslerp(GUARD_B, [0, -0.98, 0.18], raise), [0, -0.9, 0.44], st);
  hand = lerpV(hand, [-0.12, 1.32, 0.42], pull);
  blade = vslerp(blade, [0.05, -0.6, 0.8], pull);
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const kneel = Math.max(st, 0) * (1 - 0.8 * pull) * (1 - rec);
  const k = kneelLegs(kneel, 0.36);
  return {
    hips: { y: -0.06 + 0.02 * raise * (1 - st) - 0.4 * kneel, pitch: -4 * raise * (1 - st) + 16 * kneel, z: 0.06 * kneel },
    spine: { pitch: -10 * raise * (1 - st) + 34 * kneel + 6 * pull * (1 - rec), roll: 5 * twist },
    neck: { pitch: 10 * raise * (1 - st) - 28 * kneel },
    armL: raise > 0.3 && rec < 0.5 ? twoHandL(hand, blade) : freeL(),
    armR: swordArm(hand, blade, lerpV(lerpV([0, -1, 0], [0, 0, 1], Math.max(raise, st)), [-1, 0, 0], twist), [-0.8, -0.3, -0.2]),
    legL: { ...k.legL, ankle: [0.2, ANKLE, 0.2 + 0.18 * seg(u, 0, 0.2) * (1 - rec)] },
    legR: k.legR,
  };
}

/**
 * Escudo Partido (`FE`, 1,1 s; chute u = 0,23; corte mortal u = 0,5 = 0,55 s): chute com a sola
 * direita no escudo (o alvo abre a guarda), o pé desce à frente e, sem pausa, um corte diagonal a
 * duas mãos do alto à direita até embaixo à esquerda. Fica no fim do corte e só então volta.
 */
function shieldKick(u) {
  const knee = keys(u, [[0, 0], [0.15, 1], [0.24, 0.2], [0.3, 0.4], [0.36, 0]]);
  const ext = keys(u, [[0.13, 0], [0.23, 1], [0.29, 0.7], [0.36, 0]]);
  const plant = seg(u, 0.3, 0.38);
  const w = seg(u, 0.3, 0.42);
  const s = whip(u, 0.42, 0.52);
  const rec = seg(u, 0.72, 1);
  const H0 = [-0.42, 1.74, -0.04], H1 = [-0.1, 1.5, 0.52], H2 = [0.32, 0.64, 0.5];
  const B0 = [-0.32, 0.55, -0.77], B1 = [-0.1, 0.65, 0.75], B2 = [0.55, -0.55, 0.62];
  let hand = lerpV(lerpV(GUARD_H, [-0.44, 1.12, -0.06], Math.max(knee, ext) * (1 - w)), H0, w);
  let blade = vslerp(vslerp(GUARD_B, [0.2, 0.75, 0.6], Math.max(knee, ext) * (1 - w)), B0, w);
  if (u >= 0.42) {
    hand = s < 0.5 ? lerpV(H0, H1, s * 2) : lerpV(H1, H2, (s - 0.5) * 2);
    blade = s < 0.5 ? vslerp(B0, B1, s * 2) : vslerp(B1, B2, (s - 0.5) * 2);
  }
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const low = s * (1 - rec);
  const fz = lerp(-0.12, 0.3, plant) * (1 - rec) + -0.17 * rec;
  return {
    hips: { y: -0.04 - 0.06 * knee - 0.18 * low, pitch: -16 * ext + 4 * knee + 12 * low, yaw: 12 * ext + (-24 * w + 30 * s) * (1 - rec), z: -0.1 * ext + 0.08 * low },
    spine: { pitch: 8 * knee - 12 * ext + (-6 * w + 28 * s) * (1 - rec), yaw: (-30 * w + 50 * s) * (1 - rec), roll: 3 * ext },
    neck: { pitch: 12 * ext - 18 * low, yaw: (18 * w - 24 * s) * (1 - rec) },
    armL: w > 0.4 && rec < 0.5 ? twoHandL(hand, blade) : freeL(lerpV(FREE_L, [0.42, 1.2, 0.28], ext)),
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [0.5, 0.2, -0.6], s * (1 - rec)), [-0.7, -0.3, -0.6]),
    legL: { ankle: [0.18, ANKLE, 0.08 - 0.1 * ext - 0.18 * plant * (1 - rec) + 0.12 * rec], yaw: 14, pole: [0.25, 0, 1] },
    legR: {
      ankle: [-0.15, ANKLE + (0.42 * knee * (1 - ext) + 0.66 * ext) * (1 - plant), u < 0.3 ? -0.12 + 0.34 * knee * (1 - ext) + 0.78 * ext : fz],
      pole: [-0.1, 0.4 * (1 - plant), 1],
      pitch: 30 * ext,
      yaw: 14 * plant,
      toes: -10 * ext,
    },
  };
}

// ==================================================================== golpes aéreos (§2.5)
/**
 * Asa Cortante (`JX`, 0,4 s parado no ar; cortes u = 0,2 e u = 0,55 = 0,08 e 0,22 s): pernas
 * encolhidas, um corte horizontal da direita para a esquerda e o revés subindo da esquerda para a
 * direita. Termina com a espada alta à direita, pronta para a Queda do Falcão.
 */
function airSlash(u) {
  const s1 = whip(u, 0.06, 0.32);
  const s2 = whip(u, 0.4, 0.7);
  const w = seg(u, 0, 0.08);
  let th, y, edgeDir;
  if (u < 0.36) {
    th = lerp(-95, 85, s1);
    y = 1.12;
    edgeDir = 1;
  } else {
    th = lerp(85, -100, s2);
    y = lerp(1.12, 1.42, s2);
    edgeDir = -1;
  }
  const hand = lerpV(GUARD_H, arcH(th, 0.56, y), w);
  const blade = vslerp(GUARD_B, radH(th + (edgeDir > 0 ? -20 : 20) * (1 - (u < 0.36 ? s1 : s2)), edgeDir > 0 ? 0.04 : 0.2), w);
  const yawB = u < 0.36 ? lerp(-26, 30, whip(u, 0.04, 0.28)) : lerp(30, -34, whip(u, 0.38, 0.64));
  return {
    hips: { y: -0.16, pitch: 10, yaw: yawB * w, roll: -4 * (u < 0.36 ? s1 : -s2) },
    spine: { pitch: 8, yaw: 1.3 * yawB * w, roll: (u < 0.36 ? 6 : -6) * w },
    neck: { yaw: -0.6 * yawB * w, pitch: -6 },
    armL: freeL(lerpV([0.5, 1.2, 0.1], [0.4, 1.14, -0.16], u < 0.36 ? s1 : 1 - s2)),
    armR: swordArm(hand, blade, flatEdge(blade, edgeDir), [-0.7, -0.5, 0.1]),
    ...airLegs(1),
  };
}

/**
 * Garra Descendente (`JD`, 0,7 s; impacto no chão u = 0,5): no alto, recolhe a espada a duas mãos
 * junto ao ombro direito com a ponta para a frente e para baixo; mergulha em diagonal com o corpo
 * esticado e as pernas para trás, crava à frente numa base funda; arranca e levanta.
 */
function diveThrust(u) {
  const gather = seg(u, 0, 0.26);
  const dive = whip(u, 0.28, 0.5);
  const hold = 1 - seg(u, 0.66, 0.86);
  const rec = seg(u, 0.8, 1);
  let hand = lerpV(lerpV(GUARD_H, [-0.3, 1.36, -0.2], gather), [-0.02, 0.62, 0.86], dive);
  let blade = vslerp(vslerp(GUARD_B, [0.05, -0.42, 0.9], gather), [0.0, -0.55, 0.84], dive);
  hand = lerpV(lerpV(hand, [-0.2, 1.0, 0.4], 1 - hold), GUARD_H, rec);
  blade = vslerp(vslerp(blade, [0.1, -0.1, 1], 1 - hold), GUARD_B, rec);
  const tuck = gather * (1 - dive);
  const land = dive * hold;
  return {
    hips: { y: -0.08 - 0.12 * tuck - 0.36 * land, pitch: 10 * tuck + 26 * dive * (1 - rec) - 8 * land, z: 0.08 * land },
    spine: { pitch: -6 * tuck + 30 * dive * (1 - rec), yaw: -18 * tuck + 8 * dive },
    neck: { pitch: 6 * tuck - 30 * dive * (1 - rec) },
    armL: gather > 0.3 && rec < 0.5 ? twoHandL(hand, blade) : freeL(),
    armR: swordArm(hand, blade, [0, 0, 1], [-0.8, -0.3, -0.2]),
    legL: { ankle: [0.2, ANKLE + 0.4 * tuck + 0.1 * dive * (1 - land), 0.14 + 0.16 * tuck + 0.34 * land * (1 - rec)], yaw: 10, pole: [0.25, 0, 1], pitch: -22 * tuck },
    legR: { ankle: [-0.2, ANKLE + 0.3 * tuck + 0.36 * dive * (1 - land), -0.14 - 0.1 * tuck - 0.36 * dive * (1 - rec)], yaw: 20, pole: [-0.25, 0, 1], pitch: -30 * tuck - 24 * dive * (1 - rec), toes: 30 * land },
  };
}

// ==================================================================== Arsenal (estilos-luta §2.7)
// mão no cabo junto ao quadril esquerdo; a lâmina dentro da bainha aponta para trás e para baixo
const IAI_H = [0.13, 0.98, 0.22];
const IAI_B = nrm([0.28, -0.32, -0.9]);
const sayaL = (k = 0) => ({ hand: [0.2, 0.9 + 0.02 * k, 0.1], pole: [1, -0.6, -0.2], curl: 0.85, thumb: 0.6, fingers: [0.1, -0.3, 1], palm: [-1, 0, 0] });
/** guarda de saque: corpo baixo e enrolado para a esquerda, mão direita no cabo (k = 0 guarda comum, 1 saque) */
function iaiReady(k, br = 0) {
  return {
    hips: { y: -0.08 - 0.1 * k + 0.006 * br, yaw: 16 * k, pitch: 6 * k },
    spine: { pitch: 6 + 8 * k + 1.2 * br, yaw: 18 * k },
    neck: { yaw: -26 * k, pitch: -6 * k },
    armL: k > 0.5 ? sayaL(br) : freeL(),
    armR: swordArm(lerpV(GUARD_H, IAI_H, k), vslerp(GUARD_B, IAI_B, k), lerpV([0, -1, 0], [0, 1, 0], k), [-0.9, -0.5, 0.2]),
    ...base(0.24, 0.22, -0.2, 24),
  };
}
/**
 * Saque (iai): `t0` = início do saque, `t1` = fim da varredura. A mão puxa o cabo para a frente com
 * a lâmina ainda deitada para trás (a ponta sai da bainha), depois a lâmina chicoteia num arco
 * horizontal da esquerda para a direita, à frente do peito; o pé direito avança. Zanshin no fim.
 */
function iaiCut(u, t0, t1, startK = 0) {
  const ready = startK > 0 ? 1 : seg(u, 0, t0 * 0.9);
  const pull = seg(u, t0, t0 + (t1 - t0) * 0.25);
  const s = whip(u, t0 + (t1 - t0) * 0.18, t1);
  const rec = seg(u, 0.62, 1);
  const lead = whip(u, t0 + (t1 - t0) * 0.08, t1 - 0.04);
  const th = lerp(62, -98, s);
  const lag = lerp(110, 0, Math.min(1, s * 1.6));
  let hand = lerpV(lerpV(GUARD_H, IAI_H, ready), [0.06, 1.08, 0.46], pull);
  let blade = IAI_B;
  if (s > 0) {
    hand = arcH(th, 0.58, 1.12 + 0.04 * sin(Math.PI * s));
    blade = radH(th + lag, 0.05);
  } else blade = vslerp(GUARD_B, IAI_B, ready);
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const r0 = iaiReady(ready);
  const step = seg(u, t0, t1) * (1 - rec);
  return {
    hips: { y: -0.18 * ready * (1 - rec) - 0.08 * step - 0.08 + 0.08 * rec * 0, yaw: lerp(16 * ready, -32, lead) * (1 - rec), pitch: 6 * ready * (1 - rec), z: 0.1 * step },
    spine: { pitch: (6 + 8 * ready) * (1 - rec) + 6 * rec, yaw: lerp(18 * ready, -40, s) * (1 - rec), roll: -4 * s * (1 - rec) },
    neck: { yaw: lerp(-26 * ready, 30, s) * (1 - rec), pitch: -8 * ready * (1 - rec) },
    armL: s > 0.1 ? freeL(lerpV([0.2, 0.92, 0.1], [0.36, 0.98, -0.16], s * (1 - rec)), 0.8) : r0.armL,
    armR: swordArm(hand, blade, s > 0 ? lerpV(flatEdge(blade, -1), [0, -1, 0], rec) : lerpV([0, -1, 0], [0, 1, 0], ready), [-0.7, -0.6, -0.3]),
    legL: { ankle: [0.21, ANKLE, 0.22 - 0.36 * step], yaw: 12, pole: [0.3, 0, 1], toes: 18 * step, pitch: -10 * step },
    legR: { ankle: [-0.22, ANKLE, -0.2 + 0.56 * step], yaw: 24 - 14 * step, pole: [-0.35, 0, 1] },
  };
}

/**
 * Lâmina Invertida (`LI`, 0,49 s; impacto u = 0,29): sem virar o corpo, a mão gira a espada com a
 * ponta para trás e estoca por baixo do braço, ao lado do quadril direito; a cabeça olha por cima do
 * ombro e o pé direito recua meio passo para dar peso.
 * (Pegada invertida de verdade pediria uma trilha que vire a arma na mão; aqui é a mão girada com a
 * ponta para trás, que de fora lê como a estocada invertida.)
 */
function reverseStab(u) {
  const flip = seg(u, 0, 0.2);
  const s = whip(u, 0.2, 0.3);
  const rec = seg(u, 0.58, 1);
  let hand = lerpV(lerpV(GUARD_H, [-0.3, 1.1, 0.14], flip), [-0.34, 0.96, -0.36], s);
  let blade = flip < 0.5 ? vslerp(GUARD_B, [-0.25, 0.95, 0.15], flip * 2) : vslerp([-0.25, 0.95, 0.15], [-0.12, -0.1, -1], (flip - 0.5) * 2);
  if (s > 0) blade = vslerp([-0.12, -0.1, -1], [-0.06, -0.04, -1], s);
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const look = seg(u, 0, 0.18) * (1 - rec);
  const st = s * (1 - rec);
  return {
    hips: { y: -0.1 - 0.08 * st, yaw: -12 * look - 6 * st, z: -0.06 * st, pitch: -4 * st },
    spine: { pitch: 6 - 8 * st, yaw: -14 * look - 8 * st, roll: 6 * st },
    neck: { yaw: -46 * look, pitch: -4 * look },
    head: { yaw: -20 * look },
    armL: freeL(lerpV(FREE_L, [0.34, 1.12, 0.36], look), 0.5),
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [0, 1, 0], flip * (1 - rec)), [-1, 0.1, 0.4]),
    legL: { ankle: [0.18, ANKLE, 0.2], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.22, ANKLE, -0.18 - 0.2 * st], yaw: 26, pole: [-0.35, 0, 1], pitch: -10 * st, toes: 18 * st },
  };
}

// ------------------------------------------------- finalizações de criatura (estilos-luta S3 / N16)
/**
 * Lobo (0,7 s; golpe mortal u = 0,6): a mão esquerda agarra o lobo pelo pescoço e o prende no chão,
 * o herói cai de joelho, ergue a espada com a ponta para baixo e crava.
 */
function finWolf(u) {
  const grab = seg(u, 0.05, 0.3);
  const raise = seg(u, 0.3, 0.5);
  const st = whip(u, 0.5, 0.6);
  const pull = seg(u, 0.74, 0.86);
  const rec = seg(u, 0.84, 1);
  const kneel = grab * (1 - rec);
  let hand = lerpV(lerpV(GUARD_H, [-0.16, 1.4, 0.38], raise), [-0.06, 0.36, 0.64], st);
  let blade = vslerp(vslerp(GUARD_B, [0.02, -0.96, 0.25], raise), [0.0, -0.95, 0.3], st);
  hand = lerpV(lerpV(hand, [-0.2, 1.0, 0.42], pull), GUARD_H, rec);
  blade = vslerp(vslerp(blade, [0.1, -0.3, 1], pull), GUARD_B, rec);
  const k = kneelLegs(kneel, 0.32);
  return {
    hips: { y: -0.08 - 0.4 * kneel, pitch: 18 * kneel, z: 0.04 * kneel },
    spine: { pitch: 10 + 26 * kneel - 8 * raise * (1 - st), roll: -4 * raise },
    neck: { pitch: -26 * kneel },
    armL: { hand: lerpV(FREE_L, [0.1, 0.4, 0.66], grab * (1 - pull)), pole: [1, -0.2, -0.3], curl: 0.4 + 0.5 * grab, fingers: grab > 0.5 ? [0, -0.3, 1] : undefined, palm: grab > 0.5 ? [0, -1, 0] : undefined },
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [0, 0, 1], Math.max(raise, st) * (1 - rec)), [-0.9, -0.2, -0.2]),
    ...k,
  };
}
/**
 * Aranha de costas (0,6 s; golpe mortal u = 0,6): passo, espada erguida a duas mãos e um corte
 * vertical de cima até o chão, partindo a aranha ao meio; desce de joelho.
 */
function finSpider(u) {
  const raise = seg(u, 0, 0.46);
  const s = whip(u, 0.48, 0.6);
  const rec = seg(u, 0.8, 1);
  const lag = lerp(80, 0, s);
  let hand = u < 0.48 ? lerpV(GUARD_H, arcV(-14, 0.6), raise) : arcV(lerp(-14, 138, s), 0.6);
  let blade = u < 0.48 ? vslerp(GUARD_B, radV(-94), raise) : radV(lerp(-14, 138, s) - lag);
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const down = s * (1 - rec);
  const k = kneelLegs(down, 0.4);
  return {
    hips: { y: -0.06 - 0.38 * down, pitch: -4 * raise * (1 - s) + 18 * down, z: 0.06 * down },
    spine: { pitch: -12 * raise * (1 - s) + 34 * down },
    neck: { pitch: 10 * raise * (1 - s) - 26 * down },
    armL: raise > 0.25 && rec < 0.5 ? twoHandL(hand, blade) : freeL(),
    armR: swordArm(hand, blade, lerpV([0, -1, 0], chopEdge(blade), Math.max(raise, s) * (1 - rec)), [-0.7, -0.3, -0.6]),
    legL: { ...k.legL, ankle: [0.2, ANKLE, 0.2 + 0.2 * seg(u, 0, 0.4) * (1 - rec)] },
    legR: k.legR,
  };
}
/**
 * Javali atordoado (0,9 s; golpe mortal u = 0,6): firma a mão esquerda no lombo, ergue a espada e
 * crava a lâmina atrás da orelha, inclinada, a duas mãos; torce e arranca.
 */
function finBoar(u) {
  const brace = seg(u, 0, 0.3);
  const raise = seg(u, 0.22, 0.5);
  const st = whip(u, 0.5, 0.6);
  const twist = keys(u, [[0.62, 0], [0.7, 1], [0.76, 0]]);
  const pull = seg(u, 0.74, 0.86);
  const rec = seg(u, 0.84, 1);
  let hand = lerpV(lerpV(GUARD_H, [-0.22, 1.5, 0.12], raise), [-0.04, 0.78, 0.6], st);
  let blade = vslerp(vslerp(GUARD_B, [0.12, -0.55, 0.82], raise), [0.16, -0.62, 0.77], st);
  hand = lerpV(lerpV(hand, [-0.3, 1.2, 0.3], pull), GUARD_H, rec);
  blade = vslerp(vslerp(blade, [-0.6, 0.2, 0.8], pull), GUARD_B, rec);
  const low = Math.max(brace * 0.4, st) * (1 - rec);
  const two = st > 0.3 && pull < 0.5;
  return {
    hips: { y: -0.08 - 0.22 * low, pitch: 10 * low, yaw: -10 * raise * (1 - st) + 8 * st - 14 * pull * (1 - rec), z: 0.08 * low },
    spine: { pitch: 8 + 24 * low - 10 * raise * (1 - st), yaw: -18 * raise * (1 - st) + 10 * st, roll: 6 * twist },
    neck: { pitch: -24 * low },
    armL: two ? twoHandL(hand, blade) : { hand: lerpV(FREE_L, [0.26, 0.72, 0.62], brace * (1 - rec)), pole: [1, -0.3, -0.2], curl: 0.2, fingers: [0, -0.2, 1], palm: [0, -1, 0] },
    armR: swordArm(hand, blade, lerpV(lerpV([0, -1, 0], [0, 0, 1], st), [-1, 0, 0], twist), [-0.8, -0.4, -0.3]),
    legL: { ankle: [0.21, ANKLE, 0.2 + 0.24 * low], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.22, ANKLE, -0.2 - 0.16 * low], yaw: 24, pole: [-0.35, 0, 1], pitch: -14 * low, toes: 24 * low },
  };
}
/**
 * Urso quebrado em pé (1,1 s; golpe mortal u = 0,6): o herói se encolhe por baixo das patas com a
 * espada baixa a duas mãos, a ponta para cima, e explode para cima numa estocada na garganta
 * (1,9 m); fica nas pontas, puxa a lâmina para baixo e recua meio passo.
 */
function finBear(u) {
  const duck = seg(u, 0, 0.36) * (1 - seg(u, 0.46, 0.6));
  const st = whip(u, 0.48, 0.6);
  const hold = 1 - seg(u, 0.72, 0.86);
  const rec = seg(u, 0.84, 1);
  let hand = lerpV(lerpV(GUARD_H, [-0.08, 0.78, 0.28], seg(u, 0, 0.36)), [-0.03, 1.72, 0.5], st);
  let blade = vslerp(vslerp(GUARD_B, [0.0, 0.62, 0.78], seg(u, 0, 0.36)), [0.0, 0.74, 0.67], st);
  hand = lerpV(lerpV(hand, [-0.18, 0.98, 0.36], 1 - hold), GUARD_H, rec);
  blade = vslerp(vslerp(blade, [0.1, -0.4, 0.9], 1 - hold), GUARD_B, rec);
  const up = st * hold;
  return {
    hips: { y: -0.08 - 0.32 * duck + 0.04 * up, pitch: 22 * duck - 8 * up, z: 0.06 * up },
    spine: { pitch: 10 + 22 * duck - 22 * up, yaw: 8 * duck },
    neck: { pitch: -30 * duck - 22 * up },
    head: { pitch: -10 * up },
    armL: seg(u, 0, 0.36) > 0.3 && rec < 0.5 ? twoHandL(hand, blade) : freeL(),
    armR: swordArm(hand, blade, [0, 0, 1], [-0.8, -0.6, -0.2]),
    legL: { ankle: [0.21, ANKLE, 0.22 + 0.16 * duck + 0.14 * up], yaw: 10, pole: [0.25, 0, 1], pitch: 0 },
    legR: { ankle: [-0.22, ANKLE, -0.22 - 0.12 * duck - 0.1 * up], yaw: 22, pole: [-0.35, 0, 1], pitch: -18 * duck - 26 * up, toes: 24 * duck + 36 * up },
  };
}
/**
 * Centopeia de barriga para cima (1,2 s; cortes nas juntas u = 0,35 e u = 0,6 — o 2.º é o mortal):
 * base funda e larga; corte diagonal do alto à direita até embaixo à esquerda, volta por cima e o
 * segundo do alto à esquerda até embaixo à direita. Fica embaixo, pesado, e levanta.
 */
function finCentipede(u) {
  const w1 = seg(u, 0, 0.24);
  const s1 = whip(u, 0.26, 0.36);
  const w2 = seg(u, 0.4, 0.5);
  const s2 = whip(u, 0.5, 0.61);
  const rec = seg(u, 0.78, 1);
  const A0 = [-0.44, 1.72, 0.0], A1 = [0.34, 0.42, 0.62];
  const C0 = [0.3, 1.74, 0.02], C1 = [-0.4, 0.42, 0.62];
  const BA0 = [-0.3, 0.55, -0.78], BA1 = [0.5, -0.62, 0.6];
  const BC0 = [0.36, 0.5, -0.78], BC1 = [-0.5, -0.62, 0.6];
  let hand, blade;
  if (u < 0.26) { hand = lerpV(GUARD_H, A0, w1); blade = vslerp(GUARD_B, BA0, w1); }
  else if (u < 0.4) { hand = lerpV(lerpV(A0, [-0.1, 1.5, 0.56], Math.min(1, s1 * 2)), A1, Math.max(0, s1 * 2 - 1)); blade = vslerp(vslerp(BA0, [-0.1, 0.7, 0.7], Math.min(1, s1 * 2)), BA1, Math.max(0, s1 * 2 - 1)); }
  else if (u < 0.5) { hand = lerpV(A1, C0, w2); blade = vslerp(BA1, BC0, w2); }
  else { hand = lerpV(lerpV(C0, [0.04, 1.5, 0.56], Math.min(1, s2 * 2)), C1, Math.max(0, s2 * 2 - 1)); blade = vslerp(vslerp(BC0, [0.1, 0.7, 0.7], Math.min(1, s2 * 2)), BC1, Math.max(0, s2 * 2 - 1)); }
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const low = Math.max(s1 * (1 - w2) , s2) * (1 - rec);
  const yaw = (u < 0.4 ? lerp(-26 * w1, 28, whip(u, 0.24, 0.34)) : lerp(28 - 52 * w2, -28, whip(u, 0.48, 0.59))) * (1 - rec);
  return {
    hips: { y: -0.12 - 0.26 * low, pitch: 16 * low, yaw, z: 0.04 * low },
    spine: { pitch: 4 + 30 * low - 8 * Math.max(w1 * (1 - s1), w2 * (1 - s2)), yaw: 1.3 * yaw, roll: 0.2 * yaw },
    neck: { pitch: -26 * low, yaw: -0.6 * yaw },
    armL: w1 > 0.3 && rec < 0.5 ? twoHandL(hand, blade) : freeL(),
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [0, -0.3, 0.9], Math.max(s1, s2) * (1 - rec)), [-0.7, -0.4, -0.6]),
    ...base(0.28, 0.26 + 0.14 * low, -0.24 - 0.08 * low, 26),
  };
}

// ==================================================================== lote 2 (estilos-luta §2.9.3 e §2.9.5)
/**
 * Cravar no Caído (`CC`, 0,75 s = 0,20 / 0,10 / 0,45; impacto u = 0,267): a mesma ação do Prego da
 * Terra, mais curta: o herói já está em cima do caído, ajoelha sobre ele e crava.
 */
const hrGroundStabPose = (u) => groundStab(u < 0.2 / 0.75 ? (u / (0.2 / 0.75)) * 0.375 : 0.375 + ((u - 0.2 / 0.75) / (1 - 0.2 / 0.75)) * 0.625);

/**
 * Investida de Ombro (`IO`, 0,54 s = 0,16 / 0,08 / 0,30; impacto u = 0,3): o corpo vira de lado
 * (ombro esquerdo à frente), afunda, e o ombro entra com o peso das pernas; a espada fica baixa atrás
 * na mão direita. O deslocamento de 2,5 m é da simulação.
 */
function shoulderCharge(u) {
  const turn = seg(u, 0, 0.16);
  const hitK = keys(u, [[0.14, 0], [0.3, 1], [0.44, 0.8], [1, 0]]);
  const rec = seg(u, 0.5, 1);
  const k = turn * (1 - rec);
  return {
    hips: { y: -0.1 - 0.14 * k, yaw: -62 * k, pitch: 10 * k + 8 * hitK, roll: 6 * hitK, z: 0.08 * hitK },
    spine: { pitch: 10 * k + 10 * hitK, yaw: -14 * k, roll: 10 * hitK },
    neck: { yaw: 66 * k, pitch: -14 * k },
    armL: { hand: lerpV(FREE_L, [0.18, 1.12, 0.08], k), pole: [1, 0.2, -0.6], curl: 0.9, thumb: 0.8 },
    armR: swordArm(lerpV(GUARD_H, [-0.34, 0.8, -0.3], k), vslerp(GUARD_B, [0.1, -0.2, -1], k), [0, -1, 0], [-0.8, -0.3, -0.2]),
    legL: { ankle: [0.24 + 0.12 * k, ANKLE, 0.18 + 0.12 * hitK], yaw: 40 * k + 10, pole: [0.5, 0, 1] },
    legR: { ankle: [-0.22 - 0.1 * k, ANKLE, -0.2 - 0.16 * hitK], yaw: 50 * k + 20, pole: [-0.35, 0, 1], pitch: -14 * hitK, toes: 26 * hitK },
  };
}

// genéricos (prefixo xx): braço direito com a arma que o visual tiver (a arma segue a mão)
/** braço da arma nos genéricos: a arma (qualquer uma) segue `blade`, como em swordArm */
const armaR = (h, blade = [0.1, -0.35, 1], edge = [0, -1, 0]) => swordArm(h, blade, edge, [-1, -0.4, -0.3]);
/**
 * Fúria (0,8 s; rugido u = 0,36): encolhe e junta os braços (o corpo carrega), explode com o peito
 * para cima, braços abertos para baixo e punhos fechados, cabeça para trás; treme e fica numa base
 * tensa, inclinado para a frente.
 */
function enrage(u) {
  const g = keys(u, [[0, 0], [0.24, 1], [0.34, 0]]);
  const r = keys(u, [[0.26, 0], [0.36, 1], [0.72, 0.9], [1, 0.25]]);
  const tr = u > 0.36 && u < 0.8 ? sin(u * 140) * (1 - seg(u, 0.6, 0.8)) : 0;
  return {
    hips: { y: -0.08 - 0.12 * g - 0.08 * r + 0.004 * tr, pitch: 12 * g - 6 * r },
    spine: { pitch: 26 * g - 16 * r + 1.5 * tr, roll: 1.2 * tr },
    neck: { pitch: 16 * g - 22 * r },
    head: { pitch: 8 * g - 14 * r + tr },
    armL: { hand: lerpV(lerpV([0.24, 1.0, 0.2], [0.1, 1.08, 0.3], g), [0.72, 0.98, 0.26], r), pole: [0.6, -1, -0.2], curl: 0.95, thumb: 0.9 },
    armR: armaR(lerpV(lerpV([-0.24, 0.95, 0.2], [-0.12, 1.05, 0.3], g), [-0.72, 0.98, 0.26], r), vslerp([0.1, 0.42, 1], [-0.5, -0.55, 0.55], Math.max(g, r))),
    ...base(0.24 + 0.06 * r, 0.2 + 0.04 * r, -0.2, 24),
  };
}

/** lado de cima da pélvis num ângulo de giro para trás (para os pés acompanharem o rolamento) */
const HIPS_Y0 = 0.98;
function rotX(v, deg, c) {
  const t = deg * D2R;
  return [c[0] + v[0], c[1] + v[1] * cos(t) - v[2] * sin(t), c[2] + v[1] * sin(t) + v[2] * cos(t)];
}
/**
 * Arremessado (1,0 s; pouso u = 0,45): o corpo sai do chão arqueado para trás, braços e pernas soltos
 * (a altura e os 2–4 m são da simulação); cai de costas (`land`), e o embalo o faz rolar para trás
 * sobre os ombros até terminar agachado sobre um joelho, de frente para quem o jogou.
 */
function launchLand(u) {
  if (u < 0.45) {
    const a = seg(u, 0, 0.2);
    const flail = sin(u * 30) * a;
    return {
      hips: { y: -0.12 * a, pitch: -34 * a, z: -0.06 * a },
      spine: { pitch: -24 * a, roll: 4 * flail },
      neck: { pitch: 24 * a },
      head: { pitch: 14 * a },
      armL: { upper: lerpV([0.15, -1, 0.1], [0.8, 0.3 + 0.2 * flail, 0.4], a), fore: lerpV([0.1, -0.6, 0.7], [0.5, 0.7, 0.3], a), curl: 0.4 },
      armR: { upper: lerpV([-0.15, -1, 0.1], [-0.8, 0.3 - 0.2 * flail, 0.4], a), fore: lerpV([-0.1, -0.6, 0.7], [-0.5, 0.7, 0.3], a), curl: 0.92 },
      legL: { ankle: [0.18, ANKLE + 0.3 * a, 0.12 + 0.32 * a], pitch: 30 * a, pole: [0.3, 0.3, 1] },
      legR: { ankle: [-0.2, ANKLE + 0.18 * a, 0.04 + 0.2 * a], pitch: 20 * a, pole: [-0.3, 0.3, 1] },
    };
  }
  if (u < 0.58) {
    const d = death(1, { curl: 0.4 }, { curl: 0.92 });
    const b = seg(u, 0.45, 0.5) * (1 - seg(u, 0.5, 0.58)); // o quique do pouso
    d.hips.y += 0.04 * b;
    d.spine.pitch += 10 * b;
    return d;
  }
  // rolamento para trás: a pélvis gira de -82° (deitado) até +12° (agachado), os joelhos no peito
  const r = whip(u, 0.58, 0.9);
  const end = seg(u, 0.86, 1);
  const pitch = lerp(-82, -348, r);
  const hy = -0.86 + 0.2 * sin(Math.PI * r) * 0 + 0.36 * r * 0 + lerp(0, 0.42, end);
  const c = [0, HIPS_Y0 + hy, -0.25 * (1 - r)];
  const tuck = sin(Math.PI * Math.min(1, r * 1.1));
  const ankle = (x) => {
    const p = rotX([x, -0.3 + 0.08 * tuck, 0.32 * tuck + 0.06], pitch, c);
    return [p[0], Math.max(ANKLE, p[1]), p[2]];
  };
  const k = kneelBody(1);
  const fin = end;
  const roll = {
    hips: { y: hy - 0.02, pitch, z: c[2] },
    spine: { pitch: 30 * tuck + 10 * fin },
    neck: { pitch: 30 * tuck - 10 * fin },
    armL: { upper: [0.5, -0.2, 0.6], fore: [0.1, 0.6, 0.5], curl: 0.5 },
    armR: { upper: [-0.5, -0.2, 0.6], fore: [-0.1, 0.6, 0.5], curl: 0.92 },
    legL: { ankle: ankle(0.18), pole: [0.3, 0, 1], pitch: -20 * tuck },
    legR: { ankle: ankle(-0.18), pole: [-0.3, 0, 1], pitch: -20 * tuck },
  };
  if (fin <= 0) return roll;
  return {
    ...roll,
    hips: { y: lerp(roll.hips.y, -0.48, fin), pitch: lerp(roll.hips.pitch + 360, 12, fin), z: lerp(roll.hips.z, -0.06, fin) },
    legL: { ...k.legL, ankle: lerpV(roll.legL.ankle, k.legL.ankle, fin) },
    legR: { ...k.legR, ankle: lerpV(roll.legR.ankle, k.legR.ankle, fin) },
    armL: { hand: lerpV([0.3, 0.5, 0.3], [0.3, 0.3, 0.42], fin), pole: [1, -0.4, -0.2], curl: 0.3 },
    armR: armaR(lerpV([-0.3, 0.5, 0.3], [-0.32, 0.45, 0.25], fin), [0.1, -0.45, 0.9]),
  };
}
/** levantar (0,6 s): do agachado sobre um joelho (fim de xxLaunchLand) até a base em pé */
function getUp(u) {
  const k = 1 - whip(u, 0.08, 0.8);
  const push = keys(u, [[0, 0], [0.2, 1], [0.5, 0]]);
  const kb = kneelBody(k);
  return {
    hips: { ...kb.hips, pitch: 12 * k + 10 * push, y: kb.hips.y + 0.02 },
    spine: { pitch: 18 * k + 12 * push },
    neck: { pitch: -6 * k },
    armL: { hand: lerpV([0.24, 1.0, 0.2], [0.3, 0.3 + 0.3 * push, 0.42], k), pole: [1, -0.4, -0.2], curl: 0.3 + 0.3 * (1 - k) },
    armR: armaR(lerpV([-0.24, 0.95, 0.2], [-0.32, 0.45, 0.25], k), vslerp([0.1, 0.42, 1], [0.1, -0.45, 0.9], k)),
    legL: { ...kb.legL, ankle: lerpV([0.18, ANKLE, 0.18], kb.legL.ankle, k) },
    legR: { ...kb.legR, ankle: lerpV([-0.2, ANKLE, -0.17], kb.legR.ankle, k) },
  };
}

/**
 * Rendição (1,6 s; a arma cai em `solta` u = 0,34): baixa a guarda, abre a mão (a cena solta a arma no
 * evento), cai sobre os dois joelhos, mãos nas coxas e cabeça baixa. `xxKneelYieldIdle` é o laço.
 */
function yieldPose(k, br = 0, open = 1) {
  return {
    hips: { y: -0.08 - 0.5 * k + 0.006 * br, pitch: 4 * k, z: -0.1 * k },
    spine: { pitch: 6 + 20 * k + 2 * br },
    neck: { pitch: 24 * k + 3 * br },
    head: { pitch: 14 * k },
    armL: { hand: lerpV([0.24, 1.0, 0.2], [0.18, 0.44, 0.26], k), pole: [1, -0.2, -0.2], curl: 0.2 },
    armR: { hand: lerpV([-0.24, 0.95, 0.2], [-0.18, 0.44, 0.26], k), pole: [-1, -0.2, -0.2], curl: 0.92 * (1 - open) + 0.15 * open, thumb: 0.3 },
    legL: { ankle: [0.16, ANKLE + 0.04 * k, 0.1 - 0.5 * k], yaw: 6, pole: [0.25, -0.7 * k, 1], pitch: -50 * k, toes: 40 * k },
    legR: { ankle: [-0.16, ANKLE + 0.04 * k, -0.08 - 0.42 * k], yaw: 6, pole: [-0.25, -0.7 * k, 1], pitch: -50 * k, toes: 40 * k },
  };
}
const kneelYield = (u) => yieldPose(whip(u, 0.38, 0.82), 0, seg(u, 0.28, 0.36));

/**
 * Lâmina presa (1,2 s; solta em u = 0,86): o golpe de cima errou e a lâmina está cravada no chão à
 * frente; curvado, as duas mãos no cabo, dá dois puxões (u ≈ 0,3 e 0,62) e arranca a lâmina no fim,
 * caindo meio passo para trás. É a janela de punição.
 */
function stuckBlade(u) {
  const tug = keys(u, [[0, 0], [0.22, 0], [0.3, 1], [0.4, 0.2], [0.54, 0.1], [0.62, 1], [0.72, 0.3], [0.8, 0.5], [0.86, 1]]);
  const free = seg(u, 0.84, 1);
  const handR = lerpV([-0.04, 0.5 + 0.04 * tug, 0.62 - 0.04 * tug], [-0.2, 1.1, 0.2], free);
  const blade = vslerp([0.0, -0.72, 0.69], [0.1, 0.42, 1], free);
  const L = twoHandL(handR, blade, 0.18);
  return {
    hips: { y: -0.28 + 0.2 * free, pitch: 26 * (1 - free) - 6 * tug, z: -0.04 * tug - 0.1 * free },
    spine: { pitch: 30 * (1 - free) - 10 * tug, yaw: 4 * tug },
    neck: { pitch: -24 * (1 - free) },
    armL: free < 0.6 ? L : { hand: lerpV(L.hand, [0.24, 1.0, 0.2], (free - 0.6) / 0.4), pole: [1, -0.4, -0.3], curl: 0.6 },
    armR: swordArm(handR, blade, [0, 0, 1], [-1, -0.3, -0.3]),
    legL: { ankle: [0.24, ANKLE, 0.32 - 0.2 * free], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.24, ANKLE, -0.3 - 0.06 * tug - 0.06 * free], yaw: 24, pole: [-0.35, 0, 1], pitch: -10 * tug, toes: 16 * tug },
  };
}

/**
 * Ajoelha depois do aparo perfeito (1,4 s): o tranco joga os braços para cima e o tronco para trás,
 * e o peso o derruba sobre um joelho, a arma baixa ao lado; ofega no fim (a cena encadeia o quebrado).
 */
function kneelParried(u) {
  const j = keys(u, [[0, 0], [0.12, 1], [0.3, 0.4], [0.45, 0]]);
  const k = whip(u, 0.2, 0.52);
  const br = u > 0.55 ? sin(u * TAU * 3) : 0;
  const kb = kneelBody(k);
  return {
    hips: { ...kb.hips, pitch: kb.hips.pitch - 14 * j, z: kb.hips.z - 0.06 * j },
    spine: { pitch: -22 * j + 20 * k + 3 * br, roll: 5 * k },
    neck: { pitch: -14 * j + 16 * k + 3 * br },
    head: { pitch: -8 * j + 6 * k },
    armL: { hand: lerpV(lerpV([0.24, 1.0, 0.2], [0.5, 1.45, 0.0], j), [0.26, 0.55, 0.32], k), pole: [1, -0.3, -0.3], curl: 0.6 },
    armR: armaR(lerpV(lerpV([-0.24, 0.95, 0.2], [-0.52, 1.6, -0.12], j), [-0.34, 0.4, 0.22], k), vslerp(vslerp([0.1, 0.42, 1], [0.2, 0.9, -0.3], j), [0.05, -0.5, 0.86], k)),
    legL: kb.legL,
    legR: kb.legR,
  };
}

/**
 * Redemoinho de folhas da Mizuchi (0,8 s; some em u = 0,55): agacha, a mão esquerda sobe num selo
 * diante do rosto (as folhas começam a girar, 0,4 s antes), o corpo gira uma volta inteira subindo
 * e some no topo do giro. Tocado ao contrário, serve para reaparecer.
 */
function leafVanish(u) {
  const c = keys(u, [[0, 0], [0.16, 1], [0.4, 0.8], [0.55, 0]]);
  const seal = seg(u, 0.05, 0.25);
  const spin = whip(u, 0.25, 0.6);
  const up = seg(u, 0.4, 0.6);
  return {
    hips: { y: -0.08 - 0.22 * c + 0.03 * up, yaw: 360 * spin, pitch: 10 * c },
    spine: { pitch: 12 * c - 6 * up, yaw: 20 * spin },
    neck: { pitch: -10 * c },
    armL: { hand: lerpV(FREE_L, [0.02, 1.4, 0.34], seal), pole: [1, -0.5, -0.3], curl: 0.2, fingers: seal > 0.5 ? [0, 1, 0.1] : undefined, palm: seal > 0.5 ? [-1, 0, 0] : undefined },
    armR: armaR(lerpV([-0.24, 0.95, 0.2], [-0.42, 0.92, -0.12], Math.max(seal, up)), vslerp([0.1, 0.42, 1], [0.1, -0.3, -1], Math.max(seal, up))),
    legL: { ankle: [0.2, ANKLE + 0.06 * up, 0.16], yaw: 14, pole: [0.3, 0, 1], toes: 20 * up, pitch: -16 * up },
    legR: { ankle: [-0.2, ANKLE + 0.06 * up, -0.16], yaw: 18, pole: [-0.3, 0, 1], toes: 20 * up, pitch: -16 * up },
  };
}

// ==================================================================== golpes-assinatura dos rivais (M1, §2.9.6)
/**
 * Daigo — «Corte do Pé» (`dgLowSweep`, D3, 2,1 s = 1,10 / 0,16 / 0,85; impacto u = 0,52): o machado
 * desce a duas mãos até o chão ATRÁS dele (aviso longo, vermelho), o corpo enrola para a direita, e a
 * varredura sai rente ao chão por 210°, da direita para a esquerda; fica baixo e pesado no fim.
 */
function dgLowSweep(u) {
  const w = seg(u, 0, 0.44);
  const s = whip(u, 0.47, 0.57);
  const rec = seg(u, 0.72, 1);
  const th = lerp(-125, 85, s);
  let hand = u < 0.47 ? lerpV(GUARD_H, [-0.42, 0.52, -0.42], w) : arcH(th, 0.62, 0.42 + 0.06 * sin(Math.PI * s), 0.04);
  let blade = u < 0.47 ? vslerp(GUARD_B, [-0.3, -0.45, -0.85], w) : radH(th - 20 * (1 - s), -0.35);
  hand = lerpV(hand, GUARD_H, rec);
  blade = vslerp(blade, GUARD_B, rec);
  const low = Math.max(w, s) * (1 - rec);
  const yaw = (u < 0.47 ? -34 * w : lerp(-34, 26, whip(u, 0.45, 0.56))) * (1 - rec);
  return {
    hips: { y: -0.08 - 0.3 * low, pitch: 18 * low, yaw, z: 0.02 * low },
    spine: { pitch: 6 + 30 * low, yaw: 0.9 * yaw, roll: 0.15 * yaw },
    neck: { pitch: -26 * low, yaw: -0.8 * yaw },
    armL: low > 0.2 ? twoHandL(hand, blade, 0.18) : freeL(),
    armR: swordArm(hand, blade, u < 0.47 ? [0, -1, 0] : lerpV(flatEdge(blade, 1), [0, -1, 0], rec), [-0.7, -0.6, -0.3]),
    ...base(0.3, 0.26 + 0.06 * low, -0.26 - 0.06 * low, 28),
  };
}
/**
 * Tetsu — «Varre-Campo» (`ttLowSweep`, T2, 1,0 s = 0,50 / 0,12 / 0,40; impacto u = 0,5): a lança, a
 * duas mãos, recua para a direita e desce; varre rente ao chão (âmbar: pular) da direita para a
 * esquerda à frente dos pés, com o corpo baixo, e volta à guarda alta da lança.
 */
function ttLowSweep(u) {
  const w = seg(u, 0, 0.42);
  const s = whip(u, 0.44, 0.58);
  const rec = seg(u, 0.66, 1);
  const th = lerp(-70, 60, s);
  // mão direita atrás no cabo, a esquerda à frente: a lança vai da direita para a esquerda
  let R = lerpV([-0.2, 1.02, -0.06], [-0.36, 0.8, -0.12], w);
  let L = lerpV([0.03, 1.08, 0.46], [-0.3, 0.6, 0.4], w);
  if (u >= 0.44) {
    R = lerpV([-0.36, 0.8, -0.12], [0.1, 0.78, -0.06], s);
    L = arcH(th, 0.52, 0.5, 0.02);
  }
  R = lerpV(R, [-0.2, 1.02, -0.06], rec);
  L = lerpV(L, [0.03, 1.08, 0.46], rec);
  const low = Math.max(w, s) * (1 - rec);
  const yaw = (u < 0.44 ? -26 * w : lerp(-26, 34, s)) * (1 - rec);
  return {
    hips: { y: -0.13 - 0.22 * low, pitch: 12 * low, yaw: 22 * (1 - low) + yaw },
    spine: { pitch: 8 + 20 * low, yaw: -12 * (1 - low) + 1.2 * yaw },
    neck: { pitch: -18 * low, yaw: -0.7 * yaw },
    armR: { hand: R, pole: [-1, -0.5, -0.2], curl: 0.94 },
    armL: { hand: L, pole: [0.7, -0.7, 0.0], curl: 0.94 },
    ...base(0.28, 0.28, -0.26, 30),
  };
}
/**
 * Gorou — «Maré Batendo», empurrão (`grShieldBash`, G1, 0,65 s; impacto u = 0,69): o ombro baixa atrás
 * do escudo (braço esquerdo atravessado à frente), o corpo recua e empurra com o peso das pernas; a
 * maça fica erguida atrás, pronta para o segundo golpe da cadeia.
 */
function grShieldBash(u) {
  const crouch = seg(u, 0, 0.5) * (1 - seg(u, 0.62, 0.7));
  const push = whip(u, 0.55, 0.7);
  const rec = seg(u, 0.82, 1);
  const k = push * (1 - rec);
  return {
    hips: { y: -0.1 - 0.14 * crouch - 0.06 * k, yaw: 16 * crouch - 8 * k, pitch: 8 * crouch + 10 * k, z: -0.06 * crouch + 0.12 * k },
    spine: { pitch: 10 * crouch + 14 * k, yaw: 22 * crouch - 10 * k },
    neck: { yaw: -20 * crouch + 8 * k, pitch: -10 * (crouch + k) },
    armL: { hand: lerpV(lerpV([0.16, 1.2, 0.34], [0.1, 1.18, 0.24], crouch), [0.08, 1.2, 0.6], k), pole: [1, -0.2, -0.4], curl: 0.9, fingers: [-1, 0.3, 0.05], palm: [0, 0, -1] },
    armR: swordArm(lerpV([-0.27, 1.06, 0.14], [-0.42, 1.5, -0.12], Math.max(crouch, k)), vslerp([0.12, 0.55, 0.85], [0.1, 0.8, -0.6], Math.max(crouch, k)), [0, 0, 1]),
    legL: { ankle: [0.21, ANKLE, 0.22 + 0.14 * k], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.22, ANKLE, -0.22 - 0.1 * k], yaw: 24, pole: [-0.35, 0, 1], pitch: -14 * k, toes: 22 * k },
  };
}
/**
 * Jun — «Salto da Gaivota» (`junGullDive`, J5, 1,45 s = 0,75 / 0,10 / 0,60; impacto u = 0,52): agacha
 * fundo com as duas lâminas abertas para trás como asas (aviso longo), salta (a altura e os 4–6 m são
 * da simulação), no ar as lâminas sobem e, na queda, cruzam para baixo à frente; pousa agachado e
 * fica 0,6 s embaixo (a janela de punição).
 */
function junGullDive(u) {
  const crouch = keys(u, [[0, 0], [0.24, 1], [0.34, 0.6], [0.4, 0]]);
  const wings = seg(u, 0.05, 0.3);
  const air = keys(u, [[0.34, 0], [0.42, 1], [0.5, 0.8], [0.53, 0]]);
  const cut = whip(u, 0.46, 0.53);
  const land = keys(u, [[0.5, 0], [0.54, 1], [0.9, 0.9], [1, 0]]);
  const rec = seg(u, 0.9, 1);
  const handR = lerpV(lerpV(lerpV(GUARD_H, [-0.62, 1.05, -0.3], wings), [-0.5, 1.6, 0.1], air), [0.12, 0.6, 0.55], cut * (1 - rec));
  const handL = lerpV(lerpV(lerpV(FREE_L, [0.62, 1.05, -0.3], wings), [0.5, 1.6, 0.1], air), [-0.12, 0.62, 0.55], cut * (1 - rec));
  const blade = vslerp(vslerp(vslerp(GUARD_B, [-0.5, 0.1, -0.86], wings), [-0.3, 0.8, 0.5], air), [0.6, -0.5, 0.62], cut * (1 - rec));
  const bladeL = vslerp(vslerp([0.5, 0.1, -0.86], [0.3, 0.8, 0.5], air), [-0.6, -0.5, 0.62], cut * (1 - rec));
  const air2 = airLegs(air);
  const low = Math.max(crouch, land);
  return {
    hips: { y: -0.08 - 0.34 * low - 0.08 * air, pitch: 22 * crouch + 18 * land - 6 * air },
    spine: { pitch: 18 * crouch - 12 * air + 26 * land },
    neck: { pitch: -18 * low + 8 * air },
    armL: wings > 0.2 || air > 0 || land > 0 ? { hand: handL, pole: [1, -0.5, -0.3], curl: 0.95, thumb: 0.9, fingers: nrm([-bladeL[1], bladeL[0], 0.3]), palm: nrm([-bladeL[0], -bladeL[1], -bladeL[2]]) } : freeL(),
    armR: swordArm(handR, blade, [0, -1, 0.2], [-0.8, -0.5, -0.2]),
    legL: air > 0.05 ? air2.legL : { ankle: [0.24, ANKLE, 0.24 + 0.06 * land], yaw: 14, pole: [0.3, 0, 1] },
    legR: air > 0.05 ? air2.legR : { ankle: [-0.24, ANKLE, -0.24 - 0.06 * land], yaw: 24, pole: [-0.35, 0, 1], pitch: -18 * low, toes: 26 * low },
  };
}

// ==================================================================== registro
const strike = (name, duration, pose, impact, extra = []) => ({ name, duration, loop: false, events: [{ name: "impact", u: impact }, ...extra], pose });

// ==================================================================== variedade do □ (estilos-luta §2.9.7)
/**
 * Gerador de cortes (variantes visuais da cadeia do herói). Os tempos vêm do clipe original do passo
 * (mesma duração e mesmo `impacto`; a cena ainda amostra pela fase da sim). O caminho da mão é uma
 * curva de Bézier que passa por H0 (preparo) → H1 (impacto, em u = imp) → H2 (fim do corte); a lâmina
 * aponta do centro do corpo para a mão e, antes do impacto, fica atrasada (o arco "chicoteia"); o fio
 * segue a tangente do caminho. O quadril chega ~0,04 antes da mão; o corpo segura o fim do corte e só
 * depois volta à guarda (peso).
 * o: { H: [H0, H1, H2], B?: [B0, B1, B2] (lâmina fixa), yaw: [preparo, fim], pitch?, roll?, duas?,
 *      passo: base|frente|larga|cruza|recua|pivo, baixo?, estoca?, olha?, edge?, piv?, d? }
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function corte(imp, o) {
  // altura: as mãos dos números acima ficam na altura do peito real (+0,1); cortes baixos marcam `rente`
  const dy = o.rente ? 0 : 0.1;
  const [H0, H1, H2] = o.H.map((h) => [h[0], h[1] + dy, h[2]]);
  const C = o.estoca ? mul(add(H0, H2), 0.5) : sub(mul(H1, 2), mul(add(H0, H2), 0.5));
  const P = (s) => add(add(mul(H0, (1 - s) * (1 - s)), mul(C, 2 * s * (1 - s))), mul(H2, s * s));
  const Tg = (s) => nrm(add(mul(sub(C, H0), 2 * (1 - s)), mul(sub(H2, C), 2 * s)));
  const piv = o.piv ?? [0, 1.15, -0.08];
  const lag = o.lag ?? 0.5;
  const bladeAt = (s) => {
    if (o.B) return s < 0.5 ? vslerp(o.B[0], o.B[1], s * 2) : vslerp(o.B[1], o.B[2], (s - 0.5) * 2);
    return nrm(add(nrm(sub(P(s), piv)), mul(Tg(s), -lag * (1 - Math.min(1, s * 2)))));
  };
  const d = o.d ?? Math.min(0.11, imp * 0.42);
  const a = imp - d, b = imp + d;
  const hold = Math.min(0.92, b + (o.segura ?? 0.14));
  // giro: mão à esquerda (+X) = corpo enrolado para a esquerda (+yaw), como em tigerTurn
  const [y0, y1] = (o.yaw ?? [25, -30]).map((v) => -v);
  const [p0, p1] = o.pitch ?? [0, 10];
  const [r0, r1] = o.roll ?? [0, 0];
  return (u) => {
    const k = seg(u, 0, a);
    const s = whip(u, a, b);
    const hs = whip(u, a - 0.04, b - 0.04);
    const rec = seg(u, hold, 1);
    let hand = u < a ? lerpV(GUARD_H, H0, k) : P(s);
    let blade = u < a ? vslerp(GUARD_B, bladeAt(0), k) : bladeAt(s);
    hand = lerpV(hand, GUARD_H, rec);
    blade = vslerp(blade, GUARD_B, rec);
    const edge = o.edge ?? lerpV([0, -1, 0], u < a ? Tg(0) : Tg(s), (u < a ? k : 1) * (1 - rec));
    const on = (u < a ? 0.5 * k : 0.5 + 0.5 * s) * (1 - rec);
    const low = (o.baixo ?? 0.3) * Math.max(k * 0.6, s) * (1 - rec);
    const st = seg(u, Math.max(0, a - 0.08), imp) * (1 - rec);
    const lift = 0.07 * sin(Math.PI * seg(u, Math.max(0, a - 0.08), imp)) * (u < imp ? 1 : 0);
    const yawH = lerp(y0 * k, y1, hs) * (1 - rec);
    const yawS = lerp(y0 * k, y1, s) * (1 - rec);
    const pit = lerp(p0 * k, p1, s) * (1 - rec);
    let legL = { ankle: [0.18, ANKLE, 0.2], yaw: 12, pole: [0.3, 0, 1] };
    let legR = { ankle: [-0.21, ANKLE, -0.17], yaw: 20, pole: [-0.35, 0, 1] };
    let hz = 0;
    switch (o.passo) {
      case "frente":
        legL.ankle = [0.19, ANKLE + lift, 0.2 + 0.2 * st];
        hz = 0.05 * st;
        break;
      case "larga":
        legL.ankle = [0.22, ANKLE + lift, 0.2 + 0.34 * st];
        legR = { ...legR, ankle: [-0.22, ANKLE, -0.17 - 0.14 * st], pitch: -16 * st, toes: 26 * st };
        hz = 0.1 * st;
        break;
      case "cruza":
        legR = { ...legR, ankle: [lerp(-0.21, -0.14, st), ANKLE + lift, lerp(-0.17, 0.32, st)], yaw: lerp(20, 6, st) };
        legL = { ...legL, ankle: [0.18, ANKLE, 0.2 - 0.36 * st], pitch: -12 * st, toes: 22 * st };
        hz = 0.06 * st;
        break;
      case "recua":
        legL.ankle = [0.18, ANKLE + lift, 0.2 - 0.32 * st];
        legR = { ...legR, ankle: [-0.21, ANKLE, -0.17 - 0.16 * st], pitch: -10 * st, toes: 16 * st };
        hz = -0.12 * st;
        break;
      case "pivo":
        legR = { ...legR, ankle: [-0.21 - 0.1 * st, ANKLE, -0.17 + 0.08 * st], yaw: 20 + 40 * st, pitch: -12 * st, toes: 18 * st };
        legL.ankle = [0.2, ANKLE, 0.24];
        break;
      default:
    }
    const look = o.olha ? seg(u, 0, a) * (1 - rec) : 0;
    const armL = o.duas && (k > 0.35 || u >= a) && rec < 0.6
      ? twoHandL(hand, blade, o.duas === true ? (o.empunha ? 0.13 : 0.1) : o.duas, o.empunha ? edge : null)
      : freeL(lerpV(lerpV(FREE_L, o.L0 ?? [0.18, 1.22, 0.42], k * (1 - s)), o.L2 ?? [0.46, 1.02, -0.14], s * (1 - rec)));
    return {
      hips: { y: -0.08 - 0.16 * low, yaw: 0.55 * yawH, pitch: 4 * on + 8 * low, z: hz, roll: 0.5 * lerp(r0 * k, r1, s) * (1 - rec) },
      spine: { pitch: 4 + pit + 6 * low, yaw: 0.6 * yawS, roll: lerp(r0 * k, r1, s) * (1 - rec) },
      neck: { yaw: -0.5 * yawS - (o.olha ?? 0) * look, pitch: -0.5 * pit - 4 * low },
      head: { yaw: -0.4 * (o.olha ?? 0) * look },
      armL,
      armR: swordArm(hand, blade, edge, o.pole ?? [-0.75, -0.55, -0.35]),
      legL,
      legR,
    };
  };
}

/** variantes dos passos da cadeia (3 por passo). Coordenadas: +X esquerda, +Z frente. */
const VARIANTES = {
  L1: [
    // a: kesa alto da direita para baixo à esquerda, passo à frente
    { H: [[-0.46, 1.62, 0.02], [-0.02, 1.18, 0.56], [0.4, 0.74, 0.26]], yaw: [32, -34], pitch: [-6, 16], roll: [6, -8], passo: "frente" },
    // b: revés horizontal da esquerda para a direita, troca de base
    { H: [[0.4, 1.28, 0.06], [-0.04, 1.14, 0.58], [-0.56, 1.08, 0.06]], yaw: [-38, 36], pitch: [0, 6], passo: "cruza", L0: [0.3, 1.1, 0.3], L2: [0.42, 1.02, 0.1] },
    // c: ascendente (de baixo à direita para o alto à esquerda), agachado e subindo
    { H: [[-0.42, 0.66, 0.12], [0.0, 1.2, 0.56], [0.36, 1.66, 0.14]], yaw: [28, -30], pitch: [14, -8], baixo: 0.9, passo: "larga" },
  ],
  L2: [
    { H: [[-0.56, 1.06, 0.06], [0.0, 1.04, 0.6], [0.52, 1.04, 0.02]], yaw: [40, -42], pitch: [4, 8], passo: "pivo" },
    { H: [[0.36, 0.74, 0.2], [0.0, 1.2, 0.58], [-0.46, 1.62, 0.04]], yaw: [-30, 34], pitch: [12, -6], baixo: 0.6, passo: "frente", L0: [0.32, 0.96, 0.3] },
    { H: [[-0.3, 1.08, -0.06], [-0.06, 1.2, 0.62], [0.16, 1.0, 0.54]], yaw: [22, -14], pitch: [0, 12], passo: "larga", lag: 0.2, d: 0.08 },
  ],
  L3: [
    { H: [[0.42, 1.56, 0.0], [0.0, 1.34, 0.56], [-0.5, 1.08, 0.1]], yaw: [-40, 36], pitch: [-4, 8], roll: [-6, 6], passo: "cruza", L0: [0.32, 1.2, 0.3] },
    { H: [[0.46, 0.84, 0.06], [0.0, 0.76, 0.56], [-0.5, 0.8, 0.12]], yaw: [-36, 40], pitch: [16, 22], baixo: 1, rente: true, passo: "larga", L0: [0.3, 0.9, 0.3] },
    { H: [[0.3, 1.72, 0.0], [0.0, 1.16, 0.52], [-0.36, 0.7, 0.3]], yaw: [-30, 30], pitch: [-8, 18], duas: true, passo: "frente" },
  ],
  L4: [
    { H: [[-0.04, 1.8, -0.06], [-0.02, 1.24, 0.6], [-0.04, 0.6, 0.48]], piv: [-0.06, 1.35, -0.1], yaw: [6, -6], pitch: [-14, 28], duas: true, baixo: 1, passo: "larga" },
    { H: [[-0.6, 1.2, -0.14], [0.0, 1.1, 0.62], [0.56, 1.08, -0.1]], yaw: [62, -70], pitch: [2, 8], duas: true, baixo: 0.6, passo: "pivo" },
    { H: [[-0.4, 0.6, 0.16], [0.0, 1.24, 0.6], [0.3, 1.82, 0.0]], yaw: [32, -30], pitch: [20, -12], duas: true, baixo: 1, passo: "frente" },
  ],
  H: [
    { H: [[-0.34, 1.82, -0.1], [0.0, 1.24, 0.6], [0.36, 0.56, 0.34]], piv: [-0.06, 1.35, -0.1], yaw: [34, -36], pitch: [-14, 26], duas: true, baixo: 1, passo: "larga" },
    { H: [[-0.16, 1.04, -0.16], [-0.02, 1.2, 0.66], [0.0, 1.2, 0.72]], B: [[0.04, 0.06, 1], [0.0, 0.0, 1], [0.0, -0.02, 1]], estoca: true, edge: [0, -1, 0], yaw: [26, -10], pitch: [0, 14], duas: 0.12, baixo: 0.7, passo: "larga" },
    { H: [[0.56, 1.3, -0.1], [0.0, 1.14, 0.62], [-0.6, 1.1, 0.0]], yaw: [-56, 60], pitch: [0, 8], duas: true, baixo: 0.6, passo: "pivo" },
  ],
};
/** manuseio por situação, gerado com os tempos de cada passo (§2.9.7) */
const SITUACAO = {
  Inv: { H: [[-0.3, 1.12, 0.16], [-0.34, 0.98, -0.32], [-0.34, 0.96, -0.42]], B: [[-0.25, 0.95, 0.15], [-0.1, -0.08, -1], [-0.06, -0.04, -1]], estoca: true, edge: [0, 1, 0], yaw: [12, 18], pitch: [0, -6], olha: 46, rente: true, passo: "recua", pole: [-1, 0.1, 0.4] },
  Duas: { H: [[-0.06, 1.82, -0.1], [-0.02, 1.24, 0.6], [-0.04, 0.58, 0.46]], piv: [-0.06, 1.35, -0.1], yaw: [8, -8], pitch: [-16, 30], duas: true, baixo: 1, passo: "larga" },
  Puxa: { H: [[0.22, 1.2, 0.56], [-0.18, 1.12, 0.42], [-0.5, 1.02, -0.16]], B: [[0.28, 0.02, 1], [0.12, 0.0, 1], [-0.1, 0.06, 1]], edge: [-1, 0, -0.2], yaw: [-24, 34], pitch: [6, -4], passo: "recua", L2: [0.3, 1.1, 0.3] },
  Esto: { H: [[-0.26, 1.04, -0.1], [-0.08, 1.26, 0.68], [-0.06, 1.26, 0.74]], B: [[0.04, 0.08, 1], [0.0, 0.02, 1], [0.0, 0.0, 1]], estoca: true, edge: [0, -1, 0], yaw: [30, -24], pitch: [0, 16], baixo: 0.8, passo: "larga", L2: [0.5, 1.2, -0.3] },
};
/** passo da cadeia → clipe original (duração e impacto copiados dele) */
const PASSOS = { L1: ["klAtk1", 0.78, 0.43, [{ name: "chain", u: 0.62 }]], L2: ["klAtk2", 0.74, 0.41, [{ name: "chain", u: 0.6 }]], L3: ["blCutL3", 0.74, 0.36, []], L4: ["klAtk3", 1.02, 0.5, []], H: ["blHeavy", 1.1, 0.5, []] };

/** chute (variantes do K1/K; 0,62 s, impacto 0,38 como blKick): frente (empurrão), lado, baixo */
function chute(tipo) {
  return (u) => {
    const ch = keys(u, [[0, 0], [0.24, 1], [0.38, 1], [0.6, 1], [0.8, 0]]);
    const ex = keys(u, [[0.24, 0], [0.38, 1], [0.5, 0.8], [0.62, 0]]);
    const rec = seg(u, 0.7, 1);
    let ankle, yaw = 0, roll = 0, sp = 0, pitch = 0, footP = 0;
    if (tipo === "frente") {
      ankle = lerpV(lerpV([-0.2, ANKLE, -0.17], [-0.14, 0.62, 0.22], ch), [-0.1, 0.98, 0.76], ex);
      pitch = -12 * ex; sp = -10 * ex; footP = 40 * ex;
    } else if (tipo === "lado") {
      ankle = lerpV(lerpV([-0.2, ANKLE, -0.17], [-0.06, 0.66, 0.16], ch), [-0.04, 1.02, 0.84], ex);
      yaw = 38 * Math.max(ch, ex); roll = 12 * ex; sp = -6 * ex; footP = 10 * ex;
    } else {
      const sw = whip(u, 0.18, 0.42);
      ankle = lerpV(lerpV([-0.2, ANKLE, -0.17], [-0.5, 0.36, -0.06], ch * (1 - sw)), [0.18, 0.44, 0.62], sw * (1 - seg(u, 0.5, 0.75)));
      yaw = lerp(14 * ch, 52, sw) * (1 - rec); roll = 10 * sw * (1 - rec); footP = 20 * sw;
    }
    ankle = lerpV(ankle, [-0.2, ANKLE, -0.17], rec);
    const k = Math.max(ch, ex) * (1 - rec);
    return {
      hips: { y: -0.04 - 0.04 * k, yaw: 0.8 * yaw, pitch, roll: 0.5 * roll, z: -0.04 * ex },
      spine: { pitch: sp + 4, yaw: 0.4 * yaw, roll },
      neck: { yaw: -0.9 * yaw, pitch: -0.4 * sp },
      armL: freeL(lerpV(FREE_L, [0.36, 1.2, 0.3], k), 0.9),
      armR: swordArm(lerpV(GUARD_H, [-0.42, 1.12, -0.12], k), vslerp(GUARD_B, [-0.1, 0.9, 0.3], k), [0, 0, 1]),
      legL: { ankle: [0.18, ANKLE, 0.16], yaw: 12 + 0.6 * yaw, pole: [0.3, 0, 1] },
      legR: { ankle, yaw: 20, pole: [-0.2, tipo === "lado" ? 0.8 : 0, 1], pitch: footP },
    };
  };
}

function gerarVariantes() {
  const out = {};
  for (const [passo, lista] of Object.entries(VARIANTES)) {
    const [, dur, imp, ev] = PASSOS[passo];
    lista.forEach((o, i) => {
      const n = `hv${passo}${"abc"[i]}`;
      out[n] = strike(n, dur, corte(imp, o), imp, ev);
    });
  }
  for (const [sit, o] of Object.entries(SITUACAO))
    for (const passo of ["L1", "L2", "L3", "L4"]) {
      const [, dur, imp, ev] = PASSOS[passo];
      const n = `hs${sit}${passo}`;
      out[n] = strike(n, dur, corte(imp, o), imp, ev);
    }
  for (const [n, t] of [["hvK1a", "frente"], ["hvK1b", "lado"], ["hvK1c", "baixo"]]) out[n] = strike(n, 0.62, chute(t), 0.38);
  return out;
}

// ==================================================================== reações de todos (§2.9.7)
const HANG_B = [0.15, -0.6, 0.78];
/** acerto leve de frente (0,5 s): cabeça e peito vão para trás, meio passo atrás com o pé de trás */
function hitFront(u) {
  const k = keys(u, [[0, 0], [0.14, 1], [0.5, 0.35], [1, 0]]);
  const st = keys(u, [[0.06, 0], [0.3, 1], [0.8, 1], [1, 0]]);
  return {
    hips: { y: -0.06 - 0.06 * k, pitch: -8 * k, z: -0.05 * k, yaw: -6 * k },
    spine: { pitch: -16 * k, yaw: -8 * k, roll: 5 * k },
    neck: { pitch: -12 * k, yaw: 8 * k },
    head: { pitch: -10 * k, roll: -6 * k },
    armL: { hand: lerpV([0.24, 1.0, 0.2], [0.42, 1.2, 0.16], k), pole: [1, -0.4, -0.2], curl: 0.5 },
    armR: armaR(lerpV(GUARD_H, [-0.44, 1.18, 0.08], k), vslerp(GUARD_B, [-0.2, 0.9, 0.3], k)),
    legL: { ankle: [0.18, ANKLE, 0.18 - 0.08 * st], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.21, ANKLE + 0.04 * sin(Math.PI * seg(u, 0.06, 0.3)), -0.17 - 0.16 * st], yaw: 20, pole: [-0.35, 0, 1] },
  };
}
/** acerto leve de costas (0,5 s): o golpe empurra o quadril para a frente, o peito arqueia, tropeça à frente */
function hitBack(u) {
  const k = keys(u, [[0, 0], [0.14, 1], [0.5, 0.35], [1, 0]]);
  const st = keys(u, [[0.08, 0], [0.32, 1], [0.8, 1], [1, 0]]);
  return {
    hips: { y: -0.06 - 0.08 * k, pitch: -10 * k, z: 0.08 * k },
    spine: { pitch: -14 * k + 14 * st * (1 - k), roll: -4 * k },
    neck: { pitch: -18 * k },
    head: { pitch: -8 * k },
    armL: { hand: lerpV([0.24, 1.0, 0.2], [0.46, 0.9, -0.12], k), pole: [1, -0.4, -0.2], curl: 0.3 },
    armR: armaR(lerpV(GUARD_H, [-0.48, 0.92, -0.12], k), vslerp(GUARD_B, HANG_B, k)),
    legL: { ankle: [0.18, ANKLE + 0.05 * sin(Math.PI * seg(u, 0.08, 0.32)), 0.18 + 0.18 * st], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.21, ANKLE, -0.17], yaw: 20, pole: [-0.35, 0, 1], pitch: -12 * st, toes: 16 * st },
  };
}
/** acerto pesado (0,8 s): dobra no estômago e cambaleia dois passos para trás (a sim empurra 1 m) */
function hitHeavy(u) {
  const k = keys(u, [[0, 0], [0.12, 1], [0.6, 0.7], [1, 0]]);
  const s1 = keys(u, [[0.08, 0], [0.28, 1], [0.85, 1], [1, 0]]);
  const s2 = keys(u, [[0.26, 0], [0.46, 1], [0.85, 1], [1, 0]]);
  return {
    hips: { y: -0.08 - 0.12 * k, pitch: 10 * k, z: -0.12 * k },
    spine: { pitch: 26 * k, roll: 6 * k * sin(u * 9) },
    neck: { pitch: 10 * k - 20 * keys(u, [[0, 0], [0.1, 1], [0.3, 0]]) },
    head: { pitch: 6 * k },
    armL: { hand: lerpV([0.24, 1.0, 0.2], [0.22, 1.06, 0.3], k), pole: [1, -0.4, -0.2], curl: 0.7 },
    armR: armaR(lerpV(GUARD_H, [-0.42, 0.82, 0.06], k), vslerp(GUARD_B, HANG_B, k)),
    legL: { ankle: [0.19, ANKLE + 0.06 * sin(Math.PI * seg(u, 0.26, 0.46)), 0.18 - 0.3 * s2], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.21, ANKLE + 0.06 * sin(Math.PI * seg(u, 0.08, 0.28)), -0.17 - 0.24 * s1], yaw: 20, pole: [-0.35, 0, 1] },
  };
}
/** postura quebrada (1,2 s): a guarda abre (braços baixos e para fora), joelhos cedem, o corpo balança */
function brokenGuard(u) {
  const o = keys(u, [[0, 0], [0.12, 1], [0.85, 1], [1, 0]]);
  const sw = sin(u * TAU * 1.5) * o;
  const kn = keys(u, [[0, 0], [0.2, 1], [0.5, 0.6], [0.7, 1], [1, 0]]);
  return {
    hips: { y: -0.08 - 0.14 * kn, pitch: -4 * o + 6 * kn, roll: 5 * sw, x: 0.03 * sw, z: -0.05 * o },
    spine: { pitch: -10 * o + 14 * kn, roll: 7 * sw, yaw: 8 * sw },
    neck: { pitch: -8 * o + 18 * kn, roll: -8 * sw },
    head: { pitch: 6 * kn, roll: -6 * sw },
    armL: { hand: lerpV([0.24, 1.0, 0.2], [0.56, 0.82, -0.02 + 0.06 * sw], o), pole: [1, -0.5, -0.2], curl: 0.2 },
    armR: armaR(lerpV(GUARD_H, [-0.56, 0.78, 0.0 - 0.06 * sw], o), vslerp(GUARD_B, [-0.3, -0.75, 0.5], o)),
    legL: { ankle: [0.22, ANKLE, 0.18 - 0.04 * sw], yaw: 16, pole: [0.4, 0, 1] },
    legR: { ankle: [-0.24, ANKLE, -0.2 + 0.04 * sw], yaw: 24, pole: [-0.4, 0, 1] },
  };
}
/** deitado de bruços (de cara no chão), k = 0 em pé .. 1 deitado */
function faceDown(k) {
  return {
    hips: { y: -0.84 * k, pitch: 84 * k, z: 0.3 * k, roll: -4 * k },
    spine: { pitch: 4 * k },
    neck: { pitch: -24 * k, yaw: 30 * k },
    head: { yaw: 20 * k },
    armL: { upper: lerpV([0.2, -1, 0.1], [0.5, -0.4, 0.8], k), fore: lerpV([0.1, -1, 0.2], [0.6, -0.2, 0.7], k), curl: 0.3 },
    armR: { upper: lerpV([-0.2, -1, 0.1], [-0.5, -0.4, 0.8], k), fore: lerpV([-0.1, -1, 0.2], [-0.4, -0.3, 0.8], k), curl: 0.8 },
    legL: { ankle: [0.2, ANKLE + 0.04 * k, 0.18 - 0.74 * k], pole: [0.3, -0.8 * k, 1], pitch: -60 * k, toes: 30 * k },
    legR: { ankle: [-0.2, ANKLE + 0.04 * k, -0.17 - 0.56 * k], pole: [-0.3, -0.8 * k, 1], pitch: -60 * k, toes: 30 * k },
  };
}
/** morte de frente (1,6 s): o golpe joga para trás, os joelhos cedem e cai de costas */
function deathFront(u) {
  const j = keys(u, [[0, 0], [0.1, 1], [0.3, 0.6], [0.4, 0]]);
  const d = death(seg(u, 0.12, 1), { curl: 0.4 }, { curl: 0.85 });
  d.spine.pitch -= 16 * j;
  d.neck.pitch -= 18 * j;
  d.hips.z -= 0.06 * j;
  return d;
}
/** morte de costas (1,6 s): golpe nas costas, arqueia, tropeça à frente e cai de cara */
function deathBack(u) {
  const arch = keys(u, [[0, 0], [0.12, 1], [0.32, 0.6], [0.5, 0]]);
  const st = keys(u, [[0.1, 0], [0.34, 1], [1, 1]]);
  const f = whip(u, 0.32, 0.72);
  const b = keys(u, [[0.72, 0], [0.78, 1], [0.86, 0]]);
  const p = faceDown(f);
  p.hips.y += 0.03 * b - 0.06 * arch;
  p.hips.pitch += -12 * arch;
  p.hips.z += 0.08 * st * (1 - f);
  p.spine.pitch += -26 * arch + 4 * b;
  p.neck.pitch += -20 * arch;
  if (f < 0.05) p.legL.ankle = [0.19, ANKLE + 0.05 * sin(Math.PI * seg(u, 0.1, 0.34)), 0.18 + 0.2 * st];
  return p;
}
/** morte ajoelhando (2,0 s; a arma cai em `solta` u = 0,3): cai sobre os joelhos, fica, e tomba de lado */
function deathKneel(u) {
  const k = whip(u, 0.05, 0.36);
  const fall = whip(u, 0.56, 0.84);
  const b = keys(u, [[0.84, 0], [0.88, 1], [0.94, 0]]);
  const y = yieldPose(k, 0, seg(u, 0.24, 0.32));
  if (fall <= 0) return y;
  // tomba para a frente a partir dos joelhos (os joelhos ficam onde estão)
  const f = faceDown(1);
  const m = (a, c) => lerp(a ?? 0, c ?? 0, fall);
  return {
    hips: { y: m(y.hips.y, f.hips.y) + 0.03 * b, pitch: m(y.hips.pitch, f.hips.pitch), z: m(y.hips.z, f.hips.z), roll: -8 * fall },
    spine: { pitch: m(y.spine.pitch, 6) + 4 * b, roll: -8 * fall },
    neck: { pitch: m(y.neck.pitch, -20), yaw: 34 * fall },
    head: { pitch: m(y.head.pitch, 0), yaw: 16 * fall },
    armL: fall > 0.3 ? f.armL : y.armL,
    armR: fall > 0.3 ? f.armR : y.armR,
    legL: { ...y.legL, ankle: lerpV(y.legL.ankle, f.legL.ankle, fall), pitch: lerp(-50, -70, fall) },
    legR: { ...y.legR, ankle: lerpV(y.legR.ankle, f.legR.ankle, fall), pitch: lerp(-50, -70, fall) },
  };
}
/** cair (1,0 s) até ficar deitado de costas; xxDownIdle (laço) respira deitado; xxDownRise levanta */
const downFall = (u) => death(Math.min(1, u * 1.15), { curl: 0.4 }, { curl: 0.9 });
function downIdle(u) {
  const d = death(1, { curl: 0.4 }, { curl: 0.9 });
  const b = sin(u * TAU);
  d.spine.pitch += 1.5 * b;
  d.neck.pitch += 2 * b;
  d.hips.y += 0.004 * b;
  return d;
}
/** levantar do chão (1,1 s): senta, apoia a mão esquerda, sobe num joelho e fica em pé */
function downRise(u) {
  const sit = whip(u, 0, 0.35);
  const kn = whip(u, 0.3, 0.62);
  const up = whip(u, 0.6, 0.95);
  const d = death(1, { curl: 0.4 }, { curl: 0.9 });
  if (u < 0.32) {
    return {
      ...d,
      hips: { ...d.hips, pitch: lerp(-82, -30, sit), y: lerp(-0.86, -0.74, sit), z: lerp(-0.25, -0.3, sit) },
      spine: { pitch: lerp(d.spine.pitch, 30, sit) },
      neck: { pitch: lerp(d.neck.pitch, 10, sit) },
      armL: { hand: lerpV([0.5, 0.15, -0.3], [0.36, 0.1, -0.36], sit), pole: [1, -0.4, -0.2], curl: 0.2 },
      armR: armaR([-0.42, 0.3, 0.1], [0.2, -0.2, 0.95]),
      legL: { ankle: lerpV(d.legL.ankle, [0.2, ANKLE, 0.2], sit), pole: [0.3, 0.6, 1] },
      legR: { ankle: lerpV(d.legR.ankle, [-0.2, ANKLE, 0.32], sit), pole: [-0.3, 0.6, 1] },
    };
  }
  const kb = kneelBody(1 - up);
  return {
    hips: { y: lerp(-0.74, kb.hips.y, kn), pitch: lerp(-30, kb.hips.pitch + 14 * (1 - up), kn), z: lerp(-0.3, kb.hips.z, kn) },
    spine: { pitch: lerp(30, 24, kn) * (1 - up) + 4 * up },
    neck: { pitch: -6 * (1 - up) },
    armL: { hand: lerpV(lerpV([0.36, 0.1, -0.36], [0.3, 0.3, 0.42], kn), [0.24, 1.0, 0.2], up), pole: [1, -0.4, -0.2], curl: 0.4 },
    armR: armaR(lerpV([-0.36, 0.45, 0.25], GUARD_H, up), vslerp([0.1, -0.45, 0.9], GUARD_B, up)),
    legL: { ...kb.legL, ankle: lerpV([0.2, ANKLE, 0.2], kb.legL.ankle, kn) },
    legR: { ...kb.legR, ankle: lerpV([-0.2, ANKLE, 0.32], kb.legR.ankle, kn) },
  };
}
/** reações genéricas: todos os humanos (vítimas) e o herói */
export const REACOES = {
  xxHitFront: { name: "xxHitFront", duration: 0.5, loop: false, pose: hitFront },
  xxHitBack: { name: "xxHitBack", duration: 0.5, loop: false, pose: hitBack },
  xxHitHeavy: { name: "xxHitHeavy", duration: 0.8, loop: false, pose: hitHeavy },
  xxBroken: { name: "xxBroken", duration: 1.2, loop: false, pose: brokenGuard },
  xxDown: { name: "xxDown", duration: 1.0, loop: false, events: [{ name: "chao", u: 0.72 }], pose: downFall },
  xxDownIdle: { name: "xxDownIdle", duration: 2.0, loop: true, pose: downIdle },
  xxDownRise: { name: "xxDownRise", duration: 1.1, loop: false, pose: downRise },
  xxDeathFront: { name: "xxDeathFront", duration: 1.6, loop: false, events: [{ name: "chao", u: 0.72 }], pose: deathFront },
  xxDeathBack: { name: "xxDeathBack", duration: 1.6, loop: false, events: [{ name: "chao", u: 0.72 }], pose: deathBack },
  xxDeathKneel: { name: "xxDeathKneel", duration: 2.0, loop: false, events: [{ name: "solta", u: 0.3 }, { name: "chao", u: 0.84 }], pose: deathKneel },
};


// ==================================================================== Mortos da Mata (estilos-luta §2.9.7)
// Samurais sombrios: aparência de morto (curvados, cabeça torta), mas lutam como espadachins de verdade,
// na velocidade normal. Tempos da sim: MONSTROS.morto em sim/jornada/cerebros_prova.gd.
/** curvatura do morto: costas arqueadas, ombros caídos, cabeça inclinada para o lado */
function curvar(p, k = 1) {
  return {
    ...p,
    hips: { ...p.hips, y: (p.hips?.y ?? 0) - 0.04 * k },
    spine: { ...p.spine, pitch: (p.spine?.pitch ?? 0) + 14 * k, roll: (p.spine?.roll ?? 0) + 4 * k },
    neck: { ...p.neck, pitch: (p.neck?.pitch ?? 0) - 12 * k, roll: (p.neck?.roll ?? 0) - 6 * k },
    head: { ...p.head, roll: (p.head?.roll ?? 0) + 10 * k },
  };
}
const MT_LOW_H = [-0.3, 0.86, 0.26];
const MT_LOW_B = [0.05, -0.72, 0.68];
/** parado no posto (4 s, laço): estátua curvada, lâmina apontada para o chão, balanço lento e um tique */
function mtIdle(u) {
  const b = sin(u * TAU);
  const tic = keys(u, [[0.58, 0], [0.6, 1], [0.63, 0], [0.66, 0.6], [0.7, 0]]);
  return curvar({
    hips: { y: -0.04 + 0.006 * b, roll: 1.2 * b, x: 0.008 * b },
    spine: { pitch: 4 + 1.2 * b, roll: -1.5 * b },
    neck: { yaw: 8 * tic, pitch: 2 * b },
    head: { roll: 6 * tic },
    armL: { hand: [0.26, 0.86, 0.12], pole: [1, -0.4, -0.2], curl: 0.6 },
    armR: armaR(MT_LOW_H, MT_LOW_B),
    ...base(0.23, 0.18, -0.2, 26),
  });
}
const MT_GUARD_H = [-0.08, 1.1, 0.34];
const MT_GUARD_B = [0.04, 0.56, 0.83];
/** guarda (1,8 s, laço): katana a duas mãos à frente, ponta no rosto do herói, tremor leve */
function mtGuard(u) {
  const b = sin(u * TAU);
  const tr = 0.004 * sin(u * TAU * 7);
  const h = [MT_GUARD_H[0], MT_GUARD_H[1] + 0.01 * b + tr, MT_GUARD_H[2]];
  return curvar({
    hips: { y: -0.1 + 0.008 * b, yaw: 14 },
    spine: { pitch: 6 + b, yaw: -10 },
    neck: { yaw: -6 },
    armL: twoHandL(h, MT_GUARD_B, 0.13, [0, -1, 0.2]),
    armR: armaR(h, MT_GUARD_B, [0, -1, 0.2]),
    ...base(0.24, 0.24, -0.24, 26),
  }, 0.8);
}
/** passos de quem arrasta a perna esquerda: a ponta do pé esquerdo mal sai do chão */
function arrastar(p) {
  const L = p.legL;
  return { ...p, legL: { ...L, ankle: [L.ankle[0], ANKLE + (L.ankle[1] - ANKLE) * 0.35, L.ankle[2]], pitch: (L.pitch ?? 0) * 0.4, toes: -10 } };
}
const BF = BLADE_FOE_CLIPS;
/** corrida arrastada (3,3 m/s, a mesma passada do swRun) */
const mtWalk = (u) => {
  const p = arrastar(MILITARY_CLIPS.swRun.pose(u));
  return curvar({ ...p, armR: armaR([-0.36, 0.92, -0.04], [0.1, -0.5, -0.86], [0, -1, 0]), armL: freeL([0.3, 0.92 + 0.02 * sin(u * TAU), 0.18], 0.6) }, 1.1);
};
/** volta ao posto (andando, lâmina baixa à frente) */
const mtReturn = (u) => {
  const p = arrastar(MILITARY_CLIPS.swWalk.pose(u));
  return curvar({ ...p, armR: armaR(MT_LOW_H, MT_LOW_B), armL: freeL([0.27, 0.88, 0.1], 0.6) });
};
/** pausa sinistra: o preparo chega ao topo, fica parado (com um tique da cabeça) e só então solta */
function comPausa(pose, aIn, impIn, p0, p1, impOut) {
  const k = (impIn - aIn) / (impOut - p1);
  return (u) => {
    const ui = u < p0 ? (aIn * u) / p0 : u < p1 ? aIn : Math.min(1, aIn + (u - p1) * k);
    const r = pose(ui);
    if (u >= p0 && u < p1) {
      const t = (u - p0) / (p1 - p0);
      const tic = keys(t, [[0.3, 0], [0.36, 1], [0.42, 0], [0.7, 0], [0.76, 0.7], [0.82, 0]]);
      r.neck = { ...r.neck, roll: (r.neck?.roll ?? 0) + 14 * tic, yaw: (r.neck?.yaw ?? 0) - 10 * tic };
      r.head = { ...r.head, roll: (r.head?.roll ?? 0) - 10 * tic };
    }
    return r;
  };
}
const mtCut1 = corte(0.5 / 0.95, { H: [[-0.44, 1.66, 0.0], [-0.02, 1.16, 0.56], [0.38, 0.7, 0.3]], yaw: [30, -30], pitch: [-6, 18], duas: true, empunha: true, baixo: 0.6, passo: "frente" });
const mtCut2 = corte(0.48 / 0.9, { H: [[0.4, 0.74, 0.2], [0.0, 1.18, 0.56], [-0.42, 1.6, 0.06]], yaw: [-28, 30], pitch: [14, -6], duas: true, empunha: true, baixo: 0.8, passo: "cruza" });
const mtCut3Base = corte(0.5, { H: [[-0.06, 1.84, -0.08], [-0.02, 1.2, 0.6], [-0.04, 0.58, 0.46]], piv: [-0.06, 1.35, -0.1], yaw: [8, -8], pitch: [-16, 30], duas: true, empunha: true, baixo: 1, passo: "larga", d: 0.11 });
const mtCut3 = comPausa(mtCut3Base, 0.39, 0.5, 0.3, 0.62, 0.92 / 1.35);
/** golpe vermelho (não dá para aparar): recua o corpo com a lâmina para trás na altura do quadril e estoca longe */
const mtRed = corte(0.85 / 1.3, {
  H: [[-0.34, 1.0, -0.3], [-0.06, 1.2, 0.66], [-0.04, 1.2, 0.72]],
  B: [[0.08, 0.1, 1], [0.0, 0.0, 1], [0.0, -0.02, 1]],
  estoca: true, edge: [0, -1, 0], yaw: [34, -14], pitch: [-4, 18], duas: 0.13, empunha: true, baixo: 1, passo: "larga", d: 0.07,
});
/** agarrão: braços abertos desde t = 0 (o aviso é a forma), bote em u = 0,5 e segura até o fim */
function mtGrab(u) {
  // leitura: NÃO é corte. A katana desce e vai para trás do quadril (fica fora do caminho), a mão livre
  // sobe aberta e estendida à frente desde t = 0 (a forma do aviso), o corpo se abaixa e dá o bote, e a
  // mão fecha no pescoço/gola do herói; segura e sacode.
  const open = seg(u, 0, 0.1);
  const lunge = whip(u, 0.38, 0.5);
  const hold = u > 0.5 ? 1 : 0;
  const sh = hold * 0.014 * sin(u * 90);
  const L0 = [0.24, 0.86, 0.12];
  const Lreach = [0.3, 1.4, 0.46]; // aberta, alta e à frente (garra)
  const Lgrab = [0.06, 1.36 + sh, 0.78];
  const Lh = lerpV(lerpV(L0, Lreach, open), Lgrab, lunge);
  const R = lerpV(lerpV(MT_LOW_H, [-0.38, 0.84, -0.22], open), [-0.34, 0.9, -0.3], lunge);
  const Rb = vslerp(MT_LOW_B, [-0.1, -0.55, -0.83], open);
  const st = seg(u, 0.36, 0.5);
  const crouch = seg(u, 0.04, 0.3) * (1 - lunge);
  return curvar({
    hips: { y: -0.1 - 0.1 * crouch - 0.06 * lunge, pitch: 8 * crouch + 18 * lunge, z: 0.16 * lunge, yaw: -14 * open },
    spine: { pitch: 6 * crouch + 18 * lunge + 2 * sh * 50, yaw: -18 * open * (1 - 0.5 * lunge) + 2 * sin(u * 40) * hold, roll: -4 * open },
    neck: { pitch: -18 * open - 6 * lunge, yaw: 14 * open },
    head: { pitch: -6 * open },
    armL: { hand: Lh, pole: [1, -0.2, -0.6], curl: lerp(0.05, 0.98, lunge), thumb: lerp(0.1, 0.9, lunge), fingers: lunge < 0.5 ? [0.1, 0.3, 1] : undefined, palm: lunge < 0.5 ? [-0.3, -0.2, 0.2] : undefined },
    armR: armaR(R, Rb, [0, 0, 1]),
    legL: { ankle: [0.22, ANKLE + 0.07 * sin(Math.PI * st), 0.2 + 0.42 * st], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.22, ANKLE, -0.2 - 0.16 * st], yaw: 24, pole: [-0.35, 0, 1], pitch: -18 * st, toes: 26 * st },
  }, 1 - 0.5 * lunge);
}
const mtGrabHold = (u) => mtGrab(0.62 + 0.38 * (0.5 + 0.5 * sin(u * TAU)));
/**
 * morte (2,0 s): o golpe final arranca a cabeça (`cabeca`, u = 0,18: a escala do osso `head` vai a 0 e a cena
 * solta a cabeça, pó escuro e fumaça cinza-esverdeada), o corpo fica de pé um instante, cai de joelhos e de
 * cara no chão; `mortoFim` no fim (fica morto). `mtDeathArm`: o mesmo com o braço direito (`braco`).
 */
function mtDeathPose(u, braco) {
  const jolt = keys(u, [[0, 0], [0.16, 1], [0.3, 0.4], [0.4, 0]]);
  const k = whip(u, 0.32, 0.56);
  const fall = whip(u, 0.64, 0.86);
  const bq = keys(u, [[0.86, 0], [0.9, 1], [0.95, 0]]);
  const y = yieldPose(k, 0, 1);
  const f = faceDown(1);
  const m = (a, c) => lerp(a ?? 0, c ?? 0, fall);
  const p = {
    hips: { y: m(y.hips.y, f.hips.y) + 0.03 * bq, pitch: m(y.hips.pitch - 8 * jolt, f.hips.pitch), z: m(y.hips.z, f.hips.z), roll: -8 * fall },
    spine: { pitch: m(y.spine.pitch - 14 * jolt, 6) + 4 * bq, roll: (braco ? -14 : 4) * jolt },
    neck: { pitch: m(y.neck.pitch, -20), yaw: 30 * fall },
    head: { yaw: 14 * fall },
    armL: braco && fall < 0.3 ? { hand: lerpV([0.24, 1.0, 0.2], [-0.12, 1.36, 0.08], seg(u, 0.18, 0.3)), pole: [1, -0.4, -0.2], curl: 0.8 } : fall > 0.3 ? f.armL : y.armL,
    armR: fall > 0.3 ? f.armR : braco ? { upper: [-0.4, -0.9, 0.1], fore: [-0.1, -1, 0.1], curl: 0.3 } : armaR(lerpV(MT_LOW_H, [-0.5, 0.7, 0.1], jolt), MT_LOW_B),
    legL: { ...y.legL, ankle: lerpV(y.legL.ankle, f.legL.ankle, fall), pitch: lerp(-50 * k, -70, fall) },
    legR: { ...y.legR, ankle: lerpV(y.legR.ankle, f.legR.ankle, fall), pitch: lerp(-50 * k, -70, fall) },
  };
  return curvar(p, 1 - k);
}
/** clipes dos Mortos da Mata (variante `branor`, só os visuais morto*) */
export const CLIPES_MORTO = {
  mtIdle: { name: "mtIdle", duration: 4.0, loop: true, pose: mtIdle },
  mtGuard: { name: "mtGuard", duration: 1.8, loop: true, pose: mtGuard },
  mtWalk: { name: "mtWalk", duration: 0.76, loop: true, speed: 2.5 / 0.76, pose: mtWalk },
  mtReturn: { name: "mtReturn", duration: 1.1, loop: true, speed: 1.35 / 1.1, pose: mtReturn },
  mtCut1: strike("mtCut1", 0.95, mtCut1, 0.5 / 0.95),
  mtCut2: strike("mtCut2", 0.9, mtCut2, 0.48 / 0.9),
  mtCut3: strike("mtCut3", 1.35, mtCut3, 0.92 / 1.35, [{ name: "pausa", u: 0.3 }]),
  mtRed: strike("mtRed", 1.3, mtRed, 0.85 / 1.3, [{ name: "vermelho", u: 0.0 }]),
  mtGrab: strike("mtGrab", 1.2, mtGrab, 0.5, [{ name: "agarraoAviso", u: 0.0 }]),
  mtGrabHold: { name: "mtGrabHold", duration: 1.0, loop: true, pose: mtGrabHold },
  mtDeath: { name: "mtDeath", duration: 2.0, loop: false, events: [{ name: "cabeca", u: 0.18 }, { name: "chao", u: 0.86 }, { name: "mortoFim", u: 0.98 }], pose: (u) => mtDeathPose(u, false) },
  mtDeathArm: { name: "mtDeathArm", duration: 2.0, loop: false, events: [{ name: "braco", u: 0.18 }, { name: "chao", u: 0.86 }, { name: "mortoFim", u: 0.98 }], pose: (u) => mtDeathPose(u, true) },
};
/** osso que some em cada morte (a escala vai a ~0 no evento; a cena solta a peça) */
export const MORTO_DESMEMBRA = { mtDeath: [["head", 0.18]], mtDeathArm: [["upperarm_R", 0.18], ["slot_main", 0.18]] };
export const VISUAIS_MORTO = ["morto", "mortoSemElmo", "mortoLanca"];

/** clipes novos do herói (esqueleto de 58 ossos; variante `kael`, só o visual `heroi`) */
export const CLIPES_NOVOS = {
  // golpes-combos.md
  blDodgeFwd: { name: "blDodgeFwd", duration: 0.55, loop: false, pose: dodgeFwd },
  blTigerTurn: strike("blTigerTurn", 47 / 60, tigerTurn, 16 / 47),
  blMountain: strike("blMountain", 57 / 60, mountain, 25 / 57),
  blHammer: strike("blHammer", 48 / 60, hammer, 18 / 48),
  blPlungeStab: strike("blPlungeStab", 0.9, plungeStab, 0.4, [{ name: "rip", u: 0.72 }]),
  blGroundStab: strike("blGroundStab", 0.8, groundStab, 0.375, [{ name: "rip", u: 0.68 }]),
  blShieldKick: strike("blShieldKick", 1.1, shieldKick, 0.5, [{ name: "kick", u: 0.23 }]),
  blAirSlash: strike("blAirSlash", 0.4, airSlash, 0.2, [{ name: "impact2", u: 0.55 }]),
  blDiveThrust: strike("blDiveThrust", 0.7, diveThrust, 0.5),
  // estilos-luta.md §2.7 (P1 pedidos pela direção)
  hrIaiDraw: strike("hrIaiDraw", 0.47, (u) => iaiCut(u, 0.12, 0.34), 0.26),
  hrIaiHold: { name: "hrIaiHold", duration: 1.2, loop: true, pose: (u) => iaiReady(1, sin(u * TAU)) },
  hrIaiRelease: strike("hrIaiRelease", 0.58, (u) => iaiCut(u, 0.02, 0.2, 1), 0.14),
  hrReverseStab: strike("hrReverseStab", 0.49, reverseStab, 0.29),
  hrFinWolf: strike("hrFinWolf", 0.7, finWolf, 0.6),
  hrFinSpider: strike("hrFinSpider", 0.6, finSpider, 0.6),
  hrFinBoar: strike("hrFinBoar", 0.9, finBoar, 0.6, [{ name: "rip", u: 0.8 }]),
  hrFinBear: strike("hrFinBear", 1.1, finBear, 0.6),
  hrFinCentipede: strike("hrFinCentipede", 1.2, finCentipede, 0.6, [{ name: "impact1", u: 0.35 }]),
  // estilos-luta.md §2.9.3
  hrGroundStab: strike("hrGroundStab", 0.75, hrGroundStabPose, 0.2 / 0.75, [{ name: "rip", u: 0.6 }]),
  hrShoulderCharge: strike("hrShoulderCharge", 0.54, shoulderCharge, 0.3),
  // estilos-luta.md §2.9.7: variantes do □/△ (hvL1a…hvHc, hvK1a–c) e manuseio por situação (hs<Inv|Duas|Puxa|Esto><passo>)
  ...gerarVariantes(),
};

/** clipes novos das vítimas (inimigos humanos da Missão 1; variantes e visuais abaixo) */
export const CLIPES_VITIMA = {
  blExecutedBack: strike("blExecutedBack", 1.8, executedBack, 0.34 / 1.8, [{ name: "rip", u: 0.32 }]),
  // estilos-luta.md §2.9.3 e §2.9.5 (genéricos dos humanos)
  xxEnrage: { name: "xxEnrage", duration: 0.8, loop: false, events: [{ name: "rugido", u: 0.36 }], pose: enrage },
  xxLaunchLand: { name: "xxLaunchLand", duration: 1.0, loop: false, events: [{ name: "land", u: 0.45 }], pose: launchLand },
  xxGetUp: { name: "xxGetUp", duration: 0.6, loop: false, pose: getUp },
  xxKneelYield: { name: "xxKneelYield", duration: 1.6, loop: false, events: [{ name: "solta", u: 0.34 }], pose: kneelYield },
  xxKneelYieldIdle: { name: "xxKneelYieldIdle", duration: 2.0, loop: true, pose: (u) => yieldPose(1, sin(u * TAU)) },
  xxStuckBlade: { name: "xxStuckBlade", duration: 1.2, loop: false, events: [{ name: "solta", u: 0.86 }], pose: stuckBlade },
  xxKneelParried: { name: "xxKneelParried", duration: 1.4, loop: false, pose: kneelParried },
};
/** golpes-assinatura: [variante, visual] de cada um */
const CLIPES_RIVAL = {
  dgLowSweep: [{ name: "dgLowSweep", duration: 2.1, loop: false, events: [{ name: "impact", u: 0.52 }], pose: dgLowSweep }, "pirata_veterano", "brutamontes"],
  ttLowSweep: [{ name: "ttLowSweep", duration: 1.0, loop: false, events: [{ name: "impact", u: 0.5 }], pose: ttLowSweep }, "lanceiro", "lanceiro"],
  grShieldBash: [{ name: "grShieldBash", duration: 0.65, loop: false, events: [{ name: "impact", u: 0.69 }], pose: grShieldBash }, "branor", "samurai"],
  junGullDive: [{ name: "junGullDive", duration: 1.45, loop: false, events: [{ name: "salto", u: 0.36 }, { name: "impact", u: 0.52 }], pose: junGullDive }, "espadachim", "shinobi"],
};
/** só a Mizuchi (visual `shinobi`) */
export const CLIPES_SHINOBI = {
  mzLeafVanish: { name: "mzLeafVanish", duration: 0.8, loop: false, events: [{ name: "folhas", u: 0.0 }, { name: "some", u: 0.55 }], pose: leafVanish },
};
const VARIANTES_VITIMA = ["espadachim", "lanceiro", "arqueiro", "pirata_veterano", "branor"];
const VISUAIS_VITIMA = ["bandido", "lanceiroBandido", "ashigaru", "arqueiro", "shinobi", "brutamontes", "samurai", "ronin", "sohei", "soldado", "lanceiro", "bruto"];

/** clipes de outros visuais que o herói passa a ter (mesmo esqueleto, mesmos nomes) */
const EXPORTADOS = {
  nvDashCut: NEVOA_CLIPS.nvDashCut,
  nvSpinLow: NEVOA_CLIPS.nvSpinLow,
  nvSweepR: NEVOA_CLIPS.nvSweepR,
  nvDash: NEVOA_CLIPS.nvDash,
  gnIaiDash: GENERAL_CLIPS.gnIaiDash,
  gnFlash: GENERAL_CLIPS.gnFlash,
  swStrafeL: BLADE_FOE_CLIPS.swStrafeL,
  swStrafeR: BLADE_FOE_CLIPS.swStrafeR,
  swGuard: BLADE_FOE_CLIPS.swGuard,
};

/**
 * Quem leva cada clipe deste arquivo: nas variantes listadas, só os visuais listados (o visual `kael`
 * da arena, por exemplo, não leva os clipes do herói da jornada). Em outras variantes a regra não vale
 * (o `bandido` continua com os seus nv*).
 */
export const CLIPES_POR_VISUAL = {
  ...Object.fromEntries([...Object.keys(CLIPES_NOVOS), ...Object.keys(EXPORTADOS)].map((n) => [n, { variantes: ["kael"], visuais: ["heroi"] }])),
  ...Object.fromEntries(Object.keys(CLIPES_VITIMA).map((n) => [n, { variantes: VARIANTES_VITIMA, visuais: [...VISUAIS_VITIMA, ...VISUAIS_MORTO] }])),
  ...Object.fromEntries(Object.keys(REACOES).map((n) => [n, { variantes: [...VARIANTES_VITIMA, "kael"], visuais: [...VISUAIS_VITIMA, ...VISUAIS_MORTO, "heroi"] }])),
  ...Object.fromEntries(Object.keys(CLIPES_MORTO).map((n) => [n, { variantes: ["branor"], visuais: VISUAIS_MORTO }])),
  ...Object.fromEntries(Object.keys(CLIPES_SHINOBI).map((n) => [n, { variantes: ["espadachim"], visuais: ["shinobi"] }])),
  ...Object.fromEntries(Object.entries(CLIPES_RIVAL).map(([n, [, v, l]]) => [n, { variantes: [v], visuais: [l] }])),
};
/** false = este visual não leva o clipe; true = a regra não se opõe */
export const levaClipe = (nome, look) => {
  const r = CLIPES_POR_VISUAL[nome];
  return !r || !r.variantes.includes(look.variant) || r.visuais.includes(look.id);
};

/** põe os clipes nos extraClips da variante `kael` sem sobrescrever nenhum clipe que ela já tem */
export function registrarAnimacoes(extraClips) {
  const k = (extraClips.kael ??= {});
  for (const [n, c] of Object.entries({ ...EXPORTADOS, ...CLIPES_NOVOS })) if (!(n in k)) k[n] = c;
  for (const v of VARIANTES_VITIMA) {
    const e = (extraClips[v] ??= {});
    for (const [n, c] of Object.entries(CLIPES_VITIMA)) if (!(n in e)) e[n] = c;
  }
  for (const v of [...VARIANTES_VITIMA, "kael"]) {
    const e = (extraClips[v] ??= {});
    for (const [n, c] of Object.entries(REACOES)) if (!(n in e)) e[n] = c;
  }
  for (const [n, c] of Object.entries(CLIPES_MORTO)) if (!(n in extraClips.branor)) extraClips.branor[n] = c;
  for (const [n, c] of Object.entries(CLIPES_SHINOBI)) if (!(n in extraClips.espadachim)) extraClips.espadachim[n] = c;
  for (const [n, [c, v]] of Object.entries(CLIPES_RIVAL)) {
    const e = (extraClips[v] ??= {});
    if (!(n in e)) e[n] = c;
  }
}
