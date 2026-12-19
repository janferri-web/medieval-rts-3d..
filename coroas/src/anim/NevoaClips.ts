import { ArmPose, LegPose, Pose, V3, keys } from './Pose';
import { ClipDef, WALK, RUN } from './ClipLibrary';
import { G, gaitLeg, armedGait, swordArm, lerpV, nrm, stance } from './MilitaryClips';

/**
 * Espadachim da Névoa — animações provisórias (prefixo `nv`), feitas por poses-chave sobre o
 * esqueleto genérico. Separadas da lógica (src/lamina/nevoa/brain.js) e da arma
 * (src/lamina/nevoa/cleaver.js): um modelo definitivo pode trocar só este arquivo.
 *
 * Do vídeo de referência (luta de PS3 com o espadachim do cutelo gigante):
 *  - parado com a espada cravada em pé ao lado, a mão no cabo (nvPlanted, entrada do confronto);
 *  - passo de entrada com corte diagonal de baixo para cima (nvRise);
 *  - corte horizontal na altura da cintura com o braço todo esticado, a outra mão para trás, base
 *    larga de estocada (nvSweepR) e o revés horizontal de volta (nvSweepL);
 *  - espada erguida acima da cabeça com as duas mãos e descida pesada com clarão (nvCrash);
 *  - varredura baixa girando o corpo, a lâmina rente ao chão (nvSpinLow);
 *  - avanço rápido com a espada arrastada atrás, baixa (nvDashWind / nvDash);
 *  - a espada carregada no ombro entre os golpes (nvIdle, nvWalk).
 * Adaptações minhas: selo de mão para névoa/clone/água (nvSeal), rugido da fase 2 (nvRoar),
 * corte amplo depois do avanço (nvDashCut) e os passos laterais armados.
 * Eventos `impact` / `impactEnd`: início e fim da janela ativa (a lâmina varre entre eles); a vista
 * alinha esses instantes aos da simulação.
 * Convenções: +Z frente, +X esquerda do personagem, metros, corpo de 1,80 m. Mão direita no cabo.
 */
const TAU = Math.PI * 2;
const ANKLE = 0.075;
const D2R = Math.PI / 180;
const sin = Math.sin;
const cos = Math.cos;

const kv = (u: number, k: [number, V3][]): V3 => keys(u, k) as unknown as V3;
/** segunda mão no cabo, logo abaixo da direita (cabo longo do cutelo) */
function twoHand(handR: V3, blade: V3): ArmPose {
  const b = nrm(blade);
  return { hand: [handR[0] - b[0] * 0.2 + 0.02, handR[1] - b[1] * 0.2, handR[2] - b[2] * 0.2], pole: [1, -0.5, -0.4], curl: 0.95, thumb: 0.9 };
}
/** fio da lâmina na direção do movimento (corte horizontal: +1 da direita para a esquerda) */
const flatEdge = (b: V3, dir: 1 | -1): V3 => [dir * b[2], 0.05, -dir * b[0]];
/** fio no corte vertical (de cima para baixo, para a frente) */
const chopEdge = (b: V3): V3 => [0, -b[2], b[1]];

// espada no ombro direito, lâmina para trás e para cima (postura entre os golpes)
const SH_HAND: V3 = [-0.24, 1.24, 0.2];
const SH_BLADE: V3 = nrm([-0.22, 0.55, -0.8]);
const shoulderR = (s = 0): ArmPose => swordArm([SH_HAND[0], SH_HAND[1] + 0.015 * s, SH_HAND[2] + 0.02 * s], SH_BLADE, [-1, 0.2, 0], [-0.9, -0.5, -0.2]);
const freeL = (s = 0): ArmPose => ({ hand: [0.27, 0.98 + 0.02 * s, 0.1 - 0.06 * s], pole: [1, -0.4, -0.4], curl: 0.5, thumb: 0.4 });

function idle(u: number): Pose {
  const b = sin(u * TAU);
  return {
    hips: { y: -0.07 + 0.008 * b, yaw: 14 },
    spine: { pitch: 6 + 1.2 * b, yaw: 8 },
    neck: { yaw: -12, pitch: -2 },
    armL: freeL(b),
    armR: shoulderR(b),
    ...stance(0.25, 0.22, -0.2, 26),
  };
}

/** entrada: cutelo cravado em pé ao lado direito, mão no cabo, a outra solta; respira */
function planted(u: number): Pose {
  const b = sin(u * TAU);
  return {
    hips: { y: -0.02 + 0.006 * b, yaw: -6 },
    spine: { pitch: 2 + b, yaw: -4 },
    neck: { pitch: 4, yaw: 6 },
    armL: { hand: [0.24, 0.92, 0.02], pole: [1, -0.4, -0.4], curl: 0.4 },
    armR: swordArm([-0.45, 1.12 + 0.004 * b, 0.12], [-0.04, -1, 0.04], [0, 0, 1], [-1, -0.2, -0.3]),
    ...stance(0.2, 0.1, -0.12, 14),
  };
}

/** selo de mão (névoa, clone, água): cutelo cravado, a mão esquerda em sinal diante do rosto */
function seal(u: number): Pose {
  const k = keys(u, [[0, 0], [0.25, 1], [0.85, 1], [1, 0.6]]);
  const t = sin(u * TAU * 4) * 0.008 * k;
  return {
    hips: { y: -0.12 * k - 0.02, yaw: -10 * k },
    spine: { pitch: 4 + 6 * k, yaw: -8 * k },
    neck: { pitch: 8 * k, yaw: 8 * k },
    armL: { hand: lerpV([0.27, 0.98, 0.1], [0.04, 1.4 + t, 0.32], k), pole: [1, -0.6, -0.2], curl: 0.2 + 0.4 * k, thumb: 0.8, fingers: [0, 1, 0.1], palm: [-1, 0, 0] },
    armR: swordArm(lerpV(SH_HAND, [-0.46, 1.08, 0.18], k), nrm(lerpV(SH_BLADE, [-0.05, -1, 0.06], k)), [0, 0, 1], [-1, -0.3, -0.3]),
    ...stance(0.22 + 0.08 * k, 0.16, -0.18, 20),
  };
}

/** rugido da fase 2: peito aberto, braço livre para trás, cabeça erguida */
function roar(u: number): Pose {
  const k = keys(u, [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]);
  const sh = sin(u * TAU * 7) * 1.5 * k;
  return {
    hips: { y: -0.1 * k, pitch: -6 * k },
    spine: { pitch: -16 * k + sh, yaw: 0 },
    neck: { pitch: -18 * k },
    head: { pitch: -10 * k },
    armL: { hand: lerpV([0.27, 0.98, 0.1], [0.62, 1.15, -0.2], k), pole: [1, 0, -0.6], curl: 0.9 },
    armR: swordArm(lerpV(SH_HAND, [-0.6, 1.25, -0.05], k), nrm(lerpV(SH_BLADE, [-0.6, 0.6, -0.5], k)), [-1, 0.2, 0], [-1, 0, -0.5]),
    ...stance(0.3, 0.2, -0.22, 26),
  };
}

// ------------------------------------------------------------------------------- golpes
type Body = { hipYaw: number; spineYaw: number; pitch: number; drop: number; step: number };
function body(b: Body, extra: Partial<Pose> = {}): Pose {
  return {
    hips: { y: -0.08 - b.drop, yaw: b.hipYaw, pitch: b.pitch * 0.35, z: 0.12 * b.step },
    spine: { pitch: 6 + b.pitch, yaw: b.spineYaw },
    neck: { yaw: -b.spineYaw * 0.6 - b.hipYaw * 0.4, pitch: -b.pitch * 0.4 },
    legL: { ankle: [0.22, ANKLE, 0.22 + 0.4 * b.step], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.26, ANKLE, -0.22 - 0.1 * b.step], yaw: 26, pole: [-0.35, 0, 1], pitch: -10 * b.step, toes: 20 * b.step },
    ...extra,
  } as Pose;
}

/** corte horizontal da direita para a esquerda, braço esticado (do vídeo, 0,9–1,0 s) */
function sweepR(u: number, low = 0): Pose {
  const T: [number, V3][] = [[0, SH_HAND], [0.42, [-0.55, 1.08 - 0.2 * low, -0.16]], [0.48, [-0.52, 1.05 - 0.25 * low, 0.24]], [0.55, [-0.02, 1.04 - 0.25 * low, 0.66]], [0.62, [0.5, 1.06 - 0.22 * low, 0.32]], [0.8, [0.52, 1.1, -0.02]], [1, SH_HAND]];
  const B: [number, V3][] = [[0, SH_BLADE], [0.42, [-0.75, 0.12, -0.65]], [0.48, [-0.96, 0.03, 0.25]], [0.55, [0, 0.02, 1]], [0.62, [0.95, 0.04, 0.3]], [0.8, [0.68, 0.12, -0.72]], [1, SH_BLADE]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0], [0.42, 1], [0.48, 0.8], [0.62, 0], [1, 0]]);
  const s = keys(u, [[0.44, 0], [0.62, 1], [0.82, 0.9], [1, 0]]);
  const one = keys(u, [[0.1, 0], [0.4, 1], [0.82, 1], [1, 0]]);
  const armL: ArmPose = one > 0.5 ? { hand: lerpV([0.27, 0.98, 0.1], [0.5, 1.05, -0.35], s), pole: [1, -0.2, -0.5], curl: 0.6 } : twoHand(hand, blade);
  return body(
    { hipYaw: -32 * w + 30 * s, spineYaw: -42 * w + 44 * s, pitch: 8 * w + 12 * s, drop: 0.08 * w + (0.14 + 0.12 * low) * s, step: keys(u, [[0.3, 0], [0.55, 1], [1, 0.2]]) },
    { armL, armR: swordArm(hand, blade, u < 0.45 ? [-0.1, 0.9, 0.4] : flatEdge(blade, 1), [-0.8, -0.5, -0.2]) },
  );
}

/** revés horizontal da esquerda para a direita (volta do corte anterior) */
function sweepL(u: number): Pose {
  const T: [number, V3][] = [[0, SH_HAND], [0.42, [0.34, 1.14, -0.02]], [0.48, [0.46, 1.06, 0.3]], [0.55, [0.02, 1.04, 0.66]], [0.62, [-0.55, 1.06, 0.26]], [0.8, [-0.56, 1.1, -0.06]], [1, SH_HAND]];
  const B: [number, V3][] = [[0, SH_BLADE], [0.42, [0.8, 0.15, -0.55]], [0.48, [0.95, 0.04, 0.28]], [0.55, [0, 0.02, 1]], [0.62, [-0.95, 0.04, 0.28]], [0.8, [-0.7, 0.12, -0.7]], [1, SH_BLADE]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0], [0.42, 1], [0.48, 0.8], [0.62, 0], [1, 0]]);
  const s = keys(u, [[0.44, 0], [0.62, 1], [0.82, 0.9], [1, 0]]);
  return body(
    { hipYaw: 28 * w - 34 * s, spineYaw: 40 * w - 46 * s, pitch: 6 * w + 10 * s, drop: 0.06 * w + 0.14 * s, step: keys(u, [[0.3, 0.2], [0.55, 0.8], [1, 0]]) },
    { armL: twoHand(hand, blade), armR: swordArm(hand, blade, u < 0.45 ? [0.1, 0.9, 0.4] : flatEdge(blade, -1), [-0.8, -0.6, -0.4]) },
  );
}

/** entrada com corte diagonal de baixo para cima (do vídeo, 0,3–0,5 s) */
function rise(u: number): Pose {
  const T: [number, V3][] = [[0, SH_HAND], [0.44, [-0.46, 0.62, -0.16]], [0.5, [-0.32, 0.74, 0.44]], [0.58, [0.0, 1.22, 0.62]], [0.66, [0.24, 1.66, 0.36]], [0.85, [0.14, 1.6, 0.08]], [1, SH_HAND]];
  const B: [number, V3][] = [[0, SH_BLADE], [0.44, [-0.35, -0.45, -0.82]], [0.5, [-0.45, -0.35, 0.82]], [0.58, [0.15, 0.6, 0.78]], [0.66, [0.45, 0.86, 0.22]], [0.85, [0.3, 0.9, -0.3]], [1, SH_BLADE]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0], [0.44, 1], [0.5, 0.7], [0.62, 0], [1, 0]]);
  const s = keys(u, [[0.46, 0], [0.66, 1], [0.86, 0.8], [1, 0]]);
  return body(
    { hipYaw: -24 * w + 20 * s, spineYaw: -36 * w + 30 * s, pitch: 24 * w - 14 * s, drop: 0.24 * w + 0.02 * s, step: keys(u, [[0.2, 0], [0.5, 1], [1, 0.3]]) },
    { armL: twoHand(hand, blade), armR: swordArm(hand, blade, [0.3, 1, 0.2], [-0.8, -0.6, -0.2]) },
  );
}

/** golpe pesado: ergue acima da cabeça com as duas mãos e desce no chão (do vídeo, 1,5–2,0 s) */
function crash(u: number): Pose {
  const tr = sin(u * TAU * 12) * 0.006 * keys(u, [[0.3, 0], [0.42, 1], [0.47, 0]]);
  const T: [number, V3][] = [[0, SH_HAND], [0.36, [-0.08, 1.96, -0.02]], [0.46, [-0.06, 2.0, 0.0]], [0.5, [-0.04, 1.62, 0.56]], [0.56, [0, 0.82, 0.72]], [0.8, [0, 0.8, 0.7]], [1, SH_HAND]];
  const B: [number, V3][] = [[0, SH_BLADE], [0.36, [0.05, 0.38, -0.92]], [0.46, [0.05, 0.3, -0.95]], [0.5, [0, 0.62, 0.78]], [0.56, [0, -0.5, 0.86]], [0.8, [0, -0.5, 0.86]], [1, SH_BLADE]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  hand[1] += tr;
  const w = keys(u, [[0, 0], [0.36, 1], [0.48, 1], [0.54, 0], [1, 0]]);
  const s = keys(u, [[0.46, 0], [0.56, 1], [0.8, 1], [1, 0]]);
  return body(
    { hipYaw: 0, spineYaw: 6 * w, pitch: -14 * w + 36 * s, drop: -0.02 * w + 0.3 * s, step: keys(u, [[0.3, 0], [0.56, 1], [0.85, 1], [1, 0]]) },
    { armL: twoHand(hand, blade), armR: swordArm(hand, blade, u > 0.44 ? chopEdge(blade) : [0, 0, 1], [-0.8, -0.4, -0.5]) },
  );
}

/** rasteira girando (do vídeo, 2,1–2,25 s): agachado, lâmina rente ao chão do lado esquerdo;
 *  o giro de 360° do corpo é feito pela vista enquanto a janela ativa dura */
function spinLow(u: number): Pose {
  const k = keys(u, [[0, 0], [0.38, 1], [0.8, 1], [1, 0]]);
  const hand = lerpV(SH_HAND, [0.56, 0.5, 0.18], k);
  const blade = nrm(lerpV(SH_BLADE, [0.95, -0.14, -0.12], k));
  return {
    hips: { y: -0.08 - 0.36 * k, yaw: 18 * k, pitch: 12 * k },
    spine: { pitch: 6 + 22 * k, yaw: 30 * k, roll: 8 * k },
    neck: { pitch: -16 * k, yaw: -20 * k },
    armL: { hand: lerpV([0.27, 0.98, 0.1], [-0.2, 0.7, 0.5], k), pole: [1, -0.4, 0.2], curl: 0.4 },
    armR: swordArm(hand, blade, [0, 0.1, 1], [-0.6, -0.6, 0.4]),
    ...stance(0.32 + 0.1 * k, 0.32, -0.3, 30),
  };
}

/** preparação do avanço: inclinado para a frente, cutelo arrastado atrás e baixo */
function dashPose(k: number): Pose {
  const hand = lerpV(SH_HAND, [-0.46, 0.8, -0.3], k);
  const blade = nrm(lerpV(SH_BLADE, [-0.25, -0.35, -0.9], k));
  return {
    hips: { y: -0.08 - 0.22 * k, pitch: 14 * k, yaw: -12 * k },
    spine: { pitch: 6 + 26 * k, yaw: -14 * k },
    neck: { pitch: -24 * k, yaw: 12 * k },
    armL: { hand: lerpV([0.27, 0.98, 0.1], [0.36, 0.9, 0.42], k), pole: [1, -0.4, -0.2], curl: 0.5 },
    armR: swordArm(hand, blade, [-1, 0, 0], [-0.9, -0.3, -0.2]),
    legL: { ankle: [0.22, ANKLE, 0.32 * k + 0.12], yaw: 10, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.24, ANKLE, -0.36 * k - 0.12], yaw: 20, pole: [-0.3, 0, 1], pitch: -18 * k, toes: 30 * k },
  };
}

// ------------------------------------------------------------------------------- locomoção
const CARRY_G: G = { ...WALK, stride: 1.4, lean: 4, armSwing: 0, armElbow: 0, armCurl: 0 } as G;
const RUN_G: G = { ...RUN, stride: 2.6, lean: 16 } as G;
function rotLeg(l: LegPose, th: number, side: 1 | -1): LegPose {
  const [x, y, z] = l.ankle;
  const c = cos(th), s = sin(th);
  const pa = th * 0.6;
  return { ...l, ankle: [x * c + z * s, y, -x * s + z * c], pole: [side * 0.08 * cos(pa) + sin(pa), 0, -side * 0.08 * sin(pa) + cos(pa)], yaw: (l.yaw ?? 6) + (th / D2R) * 0.3 * side };
}
function strafe(u: number, thDeg: number): Pose {
  const th = thDeg * D2R;
  const ph = u * TAU;
  return {
    hips: { y: -0.1 - 0.012 * cos(2 * ph), yaw: thDeg * 0.3, roll: 1.5 * sin(2 * ph), pitch: 3 },
    spine: { pitch: 6, yaw: -thDeg * 0.28 },
    neck: { yaw: -thDeg * 0.05 },
    armL: freeL(0),
    armR: shoulderR(0),
    legL: rotLeg(gaitLeg(u % 1, 1, { ...CARRY_G, stride: 1.0, lift: 0.08 } as G), th, 1),
    legR: rotLeg(gaitLeg((u + 0.5) % 1, -1, { ...CARRY_G, stride: 1.0, lift: 0.08 } as G), th, -1),
  };
}
const walk = (u: number) => armedGait(u, CARRY_G, freeL, shoulderR);
const run = (u: number) => {
  const p = armedGait(u, RUN_G, (s) => ({ hand: [0.26, 1.02 + 0.04 * s, 0.12 - 0.16 * s], pole: [1, -0.4, -0.4], curl: 0.8 }), () => swordArm([-0.42, 0.86, -0.22], nrm([-0.22, -0.3, -0.93]), [-1, 0, 0], [-0.9, -0.3, -0.2]));
  return p;
};

const strike = (name: string, duration: number, pose: (u: number) => Pose, imp = 0.48, end = 0.62): ClipDef => ({
  name, duration, loop: false, events: [{ name: 'impact', u: imp }, { name: 'impactEnd', u: end }], pose,
});

export const NEVOA_CLIPS: Record<string, ClipDef> = {
  nvIdle: { name: 'nvIdle', duration: 2.2, loop: true, pose: idle },
  nvPlanted: { name: 'nvPlanted', duration: 2.6, loop: true, pose: planted },
  nvWalk: { name: 'nvWalk', duration: 1.15, loop: true, speed: 1.4 / 1.15, pose: walk },
  nvRetreat: { name: 'nvRetreat', duration: 1.15, loop: true, speed: 1.4 / 1.15, pose: (u) => walk(1 - u) },
  nvStrafeL: { name: 'nvStrafeL', duration: 1.0, loop: true, speed: 1.0, pose: (u) => strafe(u, 90) },
  nvStrafeR: { name: 'nvStrafeR', duration: 1.0, loop: true, speed: 1.0, pose: (u) => strafe(u, -90) },
  nvRun: { name: 'nvRun', duration: 0.74, loop: true, speed: 2.6 / 0.74, pose: run },
  nvSeal: { name: 'nvSeal', duration: 1.0, loop: false, pose: seal },
  nvRoar: { name: 'nvRoar', duration: 1.0, loop: false, pose: roar },
  nvDashWind: { name: 'nvDashWind', duration: 0.5, loop: false, pose: (u) => dashPose(keys(u, [[0, 0], [0.7, 1], [1, 1]])) },
  nvDash: { name: 'nvDash', duration: 0.5, loop: true, speed: 8, pose: (u) => ({ ...run(u), ...dashPose(1), legL: run(u).legL, legR: run(u).legR }) },
  nvRise: strike('nvRise', 0.8, rise, 0.48, 0.66),
  nvSweepR: strike('nvSweepR', 0.7, sweepR),
  nvSweepL: strike('nvSweepL', 0.7, sweepL),
  nvCrash: strike('nvCrash', 1.6, crash, 0.47, 0.56),
  nvSpinLow: strike('nvSpinLow', 0.9, spinLow, 0.4, 0.8),
  nvDashCut: strike('nvDashCut', 0.8, (u) => sweepR(u, 1)),
};
