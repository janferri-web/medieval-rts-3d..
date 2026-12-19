import { ArmPose, LegPose, Pose, V3, keys } from './Pose';
import { ClipDef, WALK } from './ClipLibrary';
import { G, gaitLeg, shieldArm, swordArm, lerpV, nrm, death, hit, stance } from './MilitaryClips';

/**
 * Lâmina (jogo de ação) — clipes novos, prefixo `bl`.
 *  - Kael: terceiro corte (revés horizontal com giro de quadril), golpe forte em diagonal a duas
 *    mãos, carga e giro de 360° (o giro do corpo é do código; aqui o braço varre aberto), chute
 *    frontal que abre a guarda, aparo (estalo da lâmina para fora), cura e execução (estocada,
 *    torção e puxada com o sangue sacudido da lâmina);
 *  - inimigos (qualquer esqueleto do jogo): passos laterais armados, estocada de espada de uma
 *    mão, recuo ao ser aparado, cambaleio, postura quebrada (de joelhos, guarda caída) e a vítima
 *    da execução.
 * Convenções das outras bibliotecas: +Z frente, +X esquerda do personagem, graus, corpo de 1,80 m.
 */
const TAU = Math.PI * 2;
const ANKLE = 0.075;
const sin = Math.sin;
const cos = Math.cos;
const D2R = Math.PI / 180;

const guardR = (lift = 0): ArmPose => swordArm([-0.25, 0.93 + lift, 0.2], [0.1, 0.42, 1], [0, -1, 0.1], [-0.8, -0.6, -0.3]);
const freeL = (k = 0): ArmPose => ({ hand: [0.28, 0.98 + 0.04 * k, 0.14], pole: [1, -0.4, -0.4], curl: 0.55, thumb: 0.4 });

function base(width = 0.21, front = 0.2, back = -0.17, turn = 20): { legL: LegPose; legR: LegPose } {
  return {
    legL: { ankle: [width * 0.85, ANKLE, front], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-width, ANKLE, back], yaw: turn, pole: [-0.35, 0, 1] },
  };
}
function twoHandL(handR: V3, blade: V3): ArmPose {
  const b = nrm(blade);
  return { hand: [handR[0] - b[0] * 0.1 + 0.01, handR[1] - b[1] * 0.1, handR[2] - b[2] * 0.1], pole: [1, -0.5, -0.4], curl: 0.92, thumb: 0.9 };
}

// ------------------------------------------------------------------------------------- Kael
/** 3º corte: revés horizontal da esquerda para a direita, o quadril gira e o pé de trás avança */
function cutL3(u: number): Pose {
  const w = keys(u, [[0, 0], [0.26, 1], [0.33, 0.4], [0.36, 0], [1, 0]]);
  const s = keys(u, [[0.26, 0], [0.36, 1], [0.58, 1.12], [1, 0]]);
  const hand = lerpV(lerpV([-0.25, 0.95, 0.2], [0.34, 1.22, 0.05], w), [-0.5, 1.1, 0.36], s * (1 - w));
  const blade = nrm(lerpV(lerpV([0.1, 0.42, 1], [0.6, 0.45, -0.65], w), [-0.95, 0.12, 0.3], s * (1 - w)));
  const edge: V3 = lerpV([0, -1, 0], [-0.2, -0.1, 1], Math.max(w, s));
  const step = keys(u, [[0.18, 0], [0.4, 1], [1, 0.7]]);
  return {
    hips: { y: -0.08 - 0.05 * s, yaw: 26 * w - 30 * s, z: 0.08 * step },
    spine: { pitch: 6 + 8 * s, yaw: 40 * w - 44 * s, roll: 5 * w - 4 * s },
    neck: { yaw: -24 * w + 26 * s, pitch: -4 * s },
    armL: { hand: lerpV([0.3, 1.02, 0.18], [0.42, 1.1, -0.1], s), pole: [1, -0.3, -0.5], curl: 0.6 },
    armR: swordArm(hand, blade, edge, [-0.7, -0.6, -0.5]),
    legL: { ankle: [0.18, ANKLE, 0.18 + 0.1 * step], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.22 + 0.04 * step, ANKLE, -0.18 + 0.12 * step], yaw: 24 - 14 * step, pole: [-0.35, 0, 1] },
  };
}

/** golpe forte: ergue a espada a duas mãos sobre o ombro direito e corta em diagonal até o chão */
function heavy(u: number): Pose {
  const w = keys(u, [[0, 0], [0.42, 1], [0.47, 0.6], [0.5, 0], [1, 0]]);
  const s = keys(u, [[0.42, 0], [0.5, 1], [0.74, 1.04], [1, 0]]);
  const handR = lerpV(lerpV([-0.25, 0.95, 0.2], [-0.42, 1.78, -0.2], w), [0.34, 0.62, 0.5], s * (1 - w));
  const blade = nrm(lerpV(lerpV([0.1, 0.42, 1], [0.3, 0.55, -0.85], w), [0.55, -0.55, 0.65], s * (1 - w)));
  const two = keys(u, [[0.06, 0], [0.26, 1], [0.82, 1], [1, 0]]);
  const step = keys(u, [[0.3, 0], [0.5, 1], [1, 0.75]]);
  const armL: ArmPose = two > 0.5 ? twoHandL(handR, blade) : { hand: lerpV([0.3, 1.0, 0.15], [-0.2, 1.5, 0.0], two * 2), pole: [1, -0.5, -0.4], curl: 0.6 };
  return {
    hips: { y: -0.06 - 0.17 * s, pitch: 10 * s - 3 * w, yaw: -24 * w + 26 * s, z: 0.16 * step },
    spine: { pitch: -10 * w + 30 * s, yaw: -34 * w + 34 * s, roll: -6 * w + 8 * s },
    neck: { pitch: 8 * w - 18 * s, yaw: 20 * w - 18 * s },
    armL,
    armR: swordArm(handR, blade, lerpV([0, -1, 0], [-0.4, -0.3, 0.8], Math.max(w, s)), [-0.7, -0.3, -0.6]),
    legL: { ankle: [0.2, ANKLE, 0.2 + 0.36 * step], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.21, ANKLE, -0.2 - 0.08 * step], yaw: 24, pole: [-0.35, 0, 1], pitch: -12 * s, toes: 22 * s },
  };
}

/** carga do giro: agachado, espada levada para trás e baixa (o código treme o corpo enquanto carrega) */
function chargePose(k: number, tremor = 0): Pose {
  const hand: V3 = lerpV([-0.25, 0.93, 0.2], [-0.5, 0.86, -0.32], k);
  const blade = nrm(lerpV([0.1, 0.42, 1], [-0.25, -0.05, -1], k));
  return {
    hips: { y: -0.06 - 0.2 * k + 0.006 * tremor, yaw: -28 * k, pitch: 10 * k },
    spine: { pitch: 6 + 14 * k, yaw: -30 * k, roll: 1.5 * tremor },
    neck: { yaw: 34 * k, pitch: -14 * k },
    armL: { hand: lerpV([0.3, 1.0, 0.15], [0.42, 1.06, 0.36], k), pole: [1, -0.3, -0.4], curl: 0.3 },
    armR: swordArm(hand, blade, [0, -1, 0], [-0.8, -0.4, 0.1]),
    ...base(0.25 + 0.04 * k, 0.24, -0.24, 26),
  };
}
/** giro: varredura horizontal com o braço aberto (o corpo gira 360° pelo código) */
function spin(u: number): Pose {
  const s = keys(u, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]);
  const sweep = keys(u, [[0, 0], [0.36, 1]]);
  const hand = lerpV([-0.5, 0.86, -0.32], [-0.62, 1.06, 0.25], sweep);
  const blade = nrm(lerpV([-0.25, -0.05, -1], [-0.95, 0.1, 0.35], sweep));
  const p = chargePose(1 - s * 0.6);
  p.armR = s > 0.05 ? swordArm(lerpV(hand, [-0.25, 0.95, 0.2], 1 - s), nrm(lerpV(blade, [0.1, 0.42, 1], 1 - s)), [0, 0.1, 1], [-0.6, -0.6, 0.2]) : p.armR;
  p.armL = { hand: lerpV([0.42, 1.06, 0.36], [0.6, 1.15, -0.05], s), pole: [1, -0.3, -0.4], curl: 0.2 };
  p.spine = { pitch: 10 * s, yaw: 12 * s, roll: -4 * s };
  p.hips = { y: -0.18 * s - 0.06, yaw: 8 * s };
  return p;
}

/** chute frontal com a sola (perna direita), espada recolhida ao lado */
function kick(u: number): Pose {
  const ch = keys(u, [[0, 0], [0.22, 1], [0.34, 1], [0.38, 0.5], [0.6, 0.2], [1, 0]]);
  const ext = keys(u, [[0.2, 0], [0.38, 1], [0.52, 0.85], [0.75, 0]]);
  const knee = keys(u, [[0, 0], [0.22, 1], [0.38, 0.2], [0.75, 0.6], [1, 0]]);
  return {
    hips: { y: -0.04 - 0.06 * knee, pitch: -14 * ext + 4 * knee, z: -0.1 * ext + 0.04 * ch, yaw: 12 * ext },
    spine: { pitch: 8 * knee - 10 * ext, yaw: -6 * ext, roll: 3 * ext },
    neck: { pitch: 12 * ext - 4 * knee },
    armL: { hand: lerpV([0.3, 1.0, 0.15], [0.42, 1.2, 0.28], ext), pole: [1, -0.4, -0.3], curl: 0.5 },
    armR: swordArm(lerpV([-0.25, 0.93, 0.2], [-0.44, 1.12, -0.08], Math.max(knee, ext)), nrm([0.2, 0.75, 0.6]), [0, -0.4, 1]),
    legL: { ankle: [0.16, ANKLE, 0.06 - 0.08 * ext], yaw: 14, pole: [0.25, 0, 1] },
    legR: {
      ankle: [-0.14, ANKLE + 0.4 * knee * (1 - ext) + 0.62 * ext, -0.12 + 0.32 * knee * (1 - ext) + 0.72 * ext],
      pole: [-0.1, 0.4, 1],
      pitch: 30 * ext,
      toes: -10 * ext,
    },
  };
}

/** aparo: a lâmina estala da guarda para fora e volta (faísca no meio) */
function parry(u: number): Pose {
  const k = keys(u, [[0, 0.2], [0.18, 1], [0.6, 0.8], [1, 0]]);
  const hand: V3 = lerpV([-0.24, 1.3, 0.34], [0.12, 1.38, 0.46], k);
  const blade = nrm(lerpV([1, 0.3, 0.12], [-0.3, 0.85, 0.4], k));
  return {
    hips: { y: -0.12, yaw: 10 - 18 * k, z: -0.05 * k },
    spine: { pitch: 8 - 8 * k, yaw: 12 - 26 * k },
    neck: { pitch: -6, yaw: -10 + 12 * k },
    armR: swordArm(hand, blade, [0.6, 0.1, 0.8], [-0.9, -0.4, -0.3]),
    armL: { hand: lerpV([0.3, 1.1, 0.2], [0.4, 0.95, -0.1], k), pole: [1, -0.4, -0.3], curl: 0.5 },
    ...base(0.22, 0.2, -0.22, 22),
  };
}

/** cura: mão esquerda no peito, cabeça baixa, respira fundo */
function heal(u: number): Pose {
  const k = keys(u, [[0, 0], [0.25, 1], [0.8, 1], [1, 0]]);
  const br = sin(u * TAU * 1.5) * keys(u, [[0.2, 0], [0.4, 1], [0.8, 0]]);
  return {
    hips: { y: -0.06 - 0.06 * k },
    spine: { pitch: 4 + 10 * k + 3 * br },
    neck: { pitch: 16 * k },
    head: { pitch: 8 * k },
    armL: { hand: lerpV([0.28, 0.98, 0.14], [0.06, 1.32, 0.2], k), pole: [1, -0.6, -0.2], curl: 0.3, fingers: [-0.3, 0.6, 0.2], palm: [0, 0, -1] },
    armR: swordArm(lerpV([-0.25, 0.93, 0.2], [-0.3, 0.82, 0.05], k), [0.1, -0.3, 1], [0, -1, 0]),
    ...base(0.19, 0.12, -0.12, 16),
  };
}

/** execução: passo dentro, estocada no tronco a duas mãos, torção, puxada e sacudida da lâmina */
function finisher(u: number): Pose {
  const draw = keys(u, [[0, 0], [0.14, 1], [0.24, 0]]);
  const thrust = keys(u, [[0.14, 0], [0.24, 1], [0.62, 1], [0.7, 0]]);
  const twist = keys(u, [[0.3, 0], [0.45, 1], [0.62, 1], [0.7, 0]]);
  const rip = keys(u, [[0.6, 0], [0.7, 1], [0.84, 1], [0.92, 0]]);
  const flick = keys(u, [[0.82, 0], [0.9, 1], [1, 0]]);
  const ready: V3 = [-0.25, 0.95, 0.2];
  let hand: V3 = lerpV(ready, [-0.3, 1.18, -0.08], draw);
  hand = lerpV(hand, [-0.06, 1.15, 0.52], thrust);
  hand = lerpV(hand, [-0.55, 1.2, 0.3], rip);
  hand = lerpV(hand, [-0.45, 0.8, 0.25], flick);
  let blade: V3 = lerpV([0.1, 0.42, 1], [0.08, 0.1, 1], Math.max(draw, thrust));
  blade = lerpV(blade, [-0.95, 0.25, 0.2], rip);
  blade = lerpV(blade, [-0.4, -0.6, 0.6], flick);
  const edge: V3 = lerpV(lerpV([0, -1, 0], [-1, 0, 0], twist), [0, 0.2, 1], rip);
  const two = thrust > 0.5 && rip < 0.4;
  const step = keys(u, [[0, 0], [0.24, 1], [1, 1]]);
  return {
    hips: { y: -0.08 - 0.14 * thrust + 0.08 * rip, yaw: -10 * draw + 6 * thrust - 24 * rip + 10 * flick, z: 0.12 * step - 0.06 * rip, pitch: 8 * thrust },
    spine: { pitch: 4 + 16 * thrust - 8 * rip, yaw: -16 * draw + 10 * thrust - 30 * rip, roll: 4 * twist },
    neck: { pitch: -8 * thrust + 4 * flick, yaw: 10 * draw + 18 * rip },
    armL: two ? twoHandL(hand, blade) : { hand: lerpV([0.3, 1.0, 0.15], [0.42, 1.02, -0.05], rip), pole: [1, -0.4, -0.4], curl: 0.6 },
    armR: swordArm(hand, nrm(blade), edge, [-0.8, -0.5, -0.3]),
    legL: { ankle: [0.2, ANKLE, 0.16 + 0.3 * step], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.22, ANKLE, -0.24], yaw: 26, pole: [-0.35, 0, 1], pitch: -10 * thrust, toes: 18 * thrust },
  };
}

/** corrida com a espada baixa para trás (arrancada) */
function sprint(u: number): Pose {
  const o: G = { stride: 3.1, stance: 0.34, lift: 0.26, bob: 0.07, lean: 21, armSwing: 34, armElbow: 85, armCurl: 0.8 };
  const ph = u * TAU;
  const sw = -cos(ph);
  return {
    hips: { y: -0.04 - o.bob * 0.5 - o.bob * 0.5 * cos(2 * ph), yaw: 8 * sw, roll: 2 * sin(2 * ph), pitch: o.lean * 0.5 },
    spine: { pitch: o.lean * 0.8, yaw: -10 * sw },
    neck: { pitch: -o.lean * 0.6, yaw: 4 * sw },
    armL: { hand: [0.24, 1.12 + 0.06 * sw, 0.12 + 0.28 * sw], pole: [1, -0.6, -0.4], curl: 0.75 },
    armR: swordArm([-0.36, 0.95 - 0.03 * sw, -0.18 - 0.12 * sw], [0.15, 0.05, -1], [0, -1, 0], [-0.8, -0.3, -0.2]),
    legL: gaitLeg(u % 1, 1, o),
    legR: gaitLeg((u + 0.5) % 1, -1, o),
  };
}

/**
 * Escalada de mão na borda (o código sobe o corpo até o topo e depois o leva para frente): a mão
 * livre bate na borda à frente, o corpo é puxado com os joelhos encolhidos, a perna de trás passa
 * por cima e a espada fica baixa, afastada do corpo.
 */
function vault(u: number): Pose {
  const reach = keys(u, [[0, 0], [0.14, 1], [0.7, 1], [0.86, 0]]);
  const pull = keys(u, [[0.1, 0], [0.55, 1], [1, 1]]);
  const tuck = keys(u, [[0.08, 0], [0.4, 1], [0.7, 0.6], [1, 0]]);
  const fwd = keys(u, [[0.3, 0], [1, 1]]);
  // a mão fica na borda: sobe com o alcance e desce (em relação ao corpo) conforme o corpo sobe
  const handL: V3 = [0.16, 0.95 + 0.15 * reach - 0.95 * pull, 0.48 - 0.5 * fwd];
  return {
    hips: { y: -0.06 - 0.22 * tuck, pitch: 18 * tuck, roll: -6 * tuck, yaw: -10 * tuck },
    spine: { pitch: 10 + 26 * tuck - 6 * fwd, yaw: 10 * tuck, roll: 6 * tuck },
    neck: { pitch: -18 * tuck },
    armL: reach > 0.05 ? { hand: handL, pole: [1, -0.6, -0.4], curl: 0.15, fingers: [0, 0, 1], palm: [0, -1, 0] } : freeL(),
    armR: swordArm(lerpV([-0.3, 0.95, 0.1], [-0.52, 0.86 + 0.2 * tuck, -0.22], reach), nrm(lerpV([0.1, 0.42, 1], [-0.3, -0.1, -1], reach)), [0, -1, 0], [-0.8, -0.3, -0.2]),
    legL: { ankle: [0.17, ANKLE + 0.55 * tuck, 0.06 + 0.3 * tuck * (1 - fwd)], yaw: 10, pole: [0.25, 0, 1], pitch: -20 * tuck },
    legR: { ankle: [-0.17, ANKLE + 0.3 * tuck, -0.18 + 0.24 * fwd], yaw: 14, pole: [-0.25, 0, 1], pitch: -30 * tuck, toes: -10 * tuck },
  };
}

/**
 * Ataque aéreo: no alto ergue a espada a duas mãos com a ponta para baixo, cai e crava a lâmina no
 * chão num agachamento profundo (impacto no pouso), depois arranca a lâmina e volta à guarda.
 */
function plunge(u: number): Pose {
  const up = keys(u, [[0, 0], [0.22, 1], [0.36, 1], [0.4, 0]]);
  const down = keys(u, [[0.34, 0], [0.4, 1], [0.7, 1], [1, 0]]);
  const tuck = keys(u, [[0, 0.3], [0.2, 1], [0.38, 0.6], [0.4, 0]]);
  const handR = lerpV(lerpV([-0.25, 0.95, 0.2], [-0.05, 1.82, 0.22], up), [-0.04, 0.5, 0.52], down);
  const blade = nrm(lerpV(lerpV([0.1, 0.42, 1], [0, -0.82, 0.55], up), [0, -0.96, 0.28], down));
  const two = Math.max(up, down);
  return {
    hips: { y: -0.04 - 0.1 * tuck - 0.36 * down, pitch: 8 * tuck + 16 * down, z: -0.06 * down },
    spine: { pitch: -8 * up + 30 * down, yaw: 6 * up },
    neck: { pitch: 6 * up - 22 * down },
    armL: two > 0.4 ? twoHandL(handR, blade) : freeL(),
    armR: swordArm(handR, blade, [0, 0, 1], [-0.8, -0.2, -0.2]),
    legL: { ankle: [0.18, ANKLE + 0.34 * tuck, 0.12 + 0.12 * tuck + 0.16 * down], yaw: 10, pole: [0.25, 0, 1], pitch: -14 * tuck },
    legR: { ankle: [-0.18, ANKLE + 0.22 * tuck, -0.12 - 0.12 * tuck - 0.2 * down], yaw: 18, pole: [-0.25, 0, 1], pitch: -26 * tuck - 10 * down, toes: 20 * down },
  };
}

// ------------------------------------------------------------------------- golpes com pulo
// (a altura do corpo vem do código; aqui ficam a postura, as pernas encolhidas e a espada)
const GUARD_H: V3 = [-0.25, 0.95, 0.2];
const GUARD_B: V3 = [0.1, 0.42, 1];
/**
 * Salto Fendente (0,86 s; pouso e impacto em u = 0,5): agacha levando a espada para trás do ombro,
 * salta para a frente com as pernas encolhidas e a espada erguida a duas mãos acima da cabeça
 * (corpo arqueado para trás), e no pouso desce o corte em diagonal até embaixo, numa base larga e
 * funda. Depois arranca a lâmina e volta à guarda.
 */
function leapCleave(u: number): Pose {
  const crouch = keys(u, [[0, 0], [0.08, 1], [0.13, 0.25], [0.2, 0]]);
  const back = keys(u, [[0, 0], [0.09, 1], [0.2, 0]]);
  const raise = keys(u, [[0.05, 0], [0.24, 1], [0.42, 1], [0.5, 0]]);
  const strike = keys(u, [[0.42, 0], [0.5, 1], [0.7, 1], [1, 0]]);
  const tuck = keys(u, [[0.1, 0], [0.22, 1], [0.38, 0.75], [0.47, 0]]);
  const land = keys(u, [[0.45, 0], [0.52, 1], [0.72, 0.85], [1, 0]]);
  let hand = lerpV(GUARD_H, [-0.45, 1.12, -0.28], back);
  hand = lerpV(hand, [-0.12, 1.9, -0.1], raise);
  hand = lerpV(hand, [0.24, 0.52, 0.58], strike);
  let blade = nrm(lerpV(GUARD_B, [-0.2, 0.3, -1], back));
  blade = nrm(lerpV(blade, [0.12, 0.3, -0.95], raise));
  blade = nrm(lerpV(blade, [0.42, -0.66, 0.62], strike));
  const two = keys(u, [[0.03, 0], [0.12, 1], [0.8, 1], [0.95, 0]]);
  return {
    hips: { y: -0.04 - 0.24 * crouch - 0.1 * tuck - 0.4 * land, pitch: 14 * crouch + 8 * tuck + 16 * land - 6 * raise, yaw: -16 * back + 18 * strike, z: -0.04 * crouch + 0.06 * land },
    spine: { pitch: 10 * crouch - 16 * raise + 36 * strike, yaw: -22 * back - 6 * raise + 20 * strike, roll: -6 * strike },
    neck: { pitch: -10 * crouch + 12 * raise - 22 * strike, yaw: 14 * back - 14 * strike },
    armL: two > 0.5 ? twoHandL(hand, blade) : freeL(),
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [-0.3, -0.3, 0.9], Math.max(raise, strike)), [-0.7, -0.3, -0.6]),
    legL: { ankle: [0.2 + 0.05 * land, ANKLE + 0.46 * tuck, 0.2 + 0.18 * tuck + 0.28 * land - 0.06 * crouch], yaw: 10, pole: [0.25, 0, 1], pitch: -22 * tuck },
    legR: { ankle: [-0.21 - 0.05 * land, ANKLE + 0.34 * tuck, -0.18 - 0.16 * tuck - 0.28 * land], yaw: 22, pole: [-0.3, 0, 1], pitch: -30 * tuck - 14 * land, toes: 26 * land },
  };
}

/**
 * Salto Ascendente (0,42 s; impacto em u = 0,33): sai baixo, a lâmina sobe de baixo-direita até o alto
 * à esquerda enquanto o corpo se estica e deixa o chão; no topo as pernas encolhem e a espada fica
 * erguida, pronta para a queda ou o giro.
 */
function riseJump(u: number): Pose {
  const low = keys(u, [[0, 0.7], [0.1, 1], [0.26, 0.2], [0.36, 0]]);
  const sw = keys(u, [[0.06, 0], [0.33, 1], [1, 1]]);
  const tuck = keys(u, [[0.3, 0], [0.7, 1], [1, 0.8]]);
  const hold = keys(u, [[0.55, 0], [1, 1]]);
  let hand = lerpV([-0.42, 0.62, 0.16], [0.3, 1.78, 0.32], sw);
  hand = lerpV(hand, [-0.05, 1.5, 0.12], hold);
  let blade = nrm(lerpV([-0.35, -0.3, 0.88], [0.46, 0.84, 0.28], sw));
  blade = nrm(lerpV(blade, [0.1, 0.75, -0.65], hold));
  const stretch = sw * (1 - tuck);
  return {
    hips: { y: -0.06 - 0.3 * low - 0.1 * tuck, pitch: 18 * low + 10 * tuck - 8 * stretch, yaw: -20 * low + 18 * sw, z: 0.04 * sw },
    spine: { pitch: 16 * low - 14 * stretch + 6 * tuck, yaw: -24 * low + 30 * sw * (1 - hold), roll: -10 * stretch },
    neck: { pitch: -18 * low + 14 * stretch, yaw: 16 * low - 16 * sw },
    armL: hold > 0.4 ? twoHandL(hand, blade) : { hand: lerpV([0.3, 0.75, 0.42], [0.5, 1.25, -0.04], sw), pole: [1, -0.3, -0.5], curl: 0.6 },
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [-0.2, 0.5, 0.85], sw * (1 - hold)), [-0.7, -0.6, -0.4]),
    legL: { ankle: [0.21, ANKLE + 0.4 * tuck - 0.02 * stretch, 0.26 * low + 0.18 * tuck], yaw: 12, pole: [0.3, 0, 1], pitch: -20 * tuck + 30 * stretch, toes: 10 * stretch },
    legR: { ankle: [-0.2, ANKLE + 0.3 * tuck - 0.04 * stretch, -0.24 * low - 0.12 * tuck], yaw: 22, pole: [-0.3, 0, 1], pitch: -26 * tuck + 34 * stretch, toes: 24 * stretch },
  };
}

/**
 * Giro Aéreo (0,9 s; 1º impacto u = 0,22, pouso u ≈ 0,49, 2º impacto u ≈ 0,55): no ar, pernas
 * encolhidas, o braço da espada abre para o lado e o corpo dá uma volta inteira (o giro é do código);
 * pousa numa base larga e baixa e emenda um corte horizontal da direita para a esquerda.
 */
function airSpin(u: number): Pose {
  const open = keys(u, [[0, 0], [0.08, 1], [0.44, 1], [0.5, 0.6]]);
  const tuck = keys(u, [[0, 0.4], [0.1, 1], [0.38, 0.8], [0.48, 0]]);
  const land = keys(u, [[0.46, 0], [0.52, 1], [0.74, 0.8], [1, 0]]);
  const cut = keys(u, [[0.48, 0], [0.56, 1], [0.74, 1], [1, 0]]);
  const OUT_H: V3 = [-0.66, 1.18, 0.12];
  const OUT_B: V3 = [-0.96, 0.08, 0.26];
  let hand = lerpV(GUARD_H, OUT_H, open);
  hand = lerpV(hand, [0.5, 0.98, 0.42], cut);
  let blade = nrm(lerpV(GUARD_B, OUT_B, open));
  blade = nrm(lerpV(blade, [0.92, 0.1, 0.4], cut));
  return {
    hips: { y: -0.06 - 0.16 * tuck - 0.38 * land, pitch: 10 * tuck + 12 * land, yaw: 10 * open - 28 * cut, roll: -8 * open * (1 - land) },
    spine: { pitch: 6 * tuck + 20 * land, yaw: -18 * open + 44 * cut, roll: 10 * open * (1 - land) },
    neck: { pitch: -10 * land, yaw: 16 * open - 30 * cut },
    armL: { hand: lerpV(lerpV([0.28, 0.98, 0.14], [0.6, 1.24, -0.04], open), [0.36, 1.02, -0.2], cut), pole: [1, -0.3, -0.4], curl: 0.3 },
    armR: swordArm(hand, blade, lerpV([0, -1, 0], [0, 0.1, 1], Math.max(open, cut)), [-0.7, -0.5, 0.1]),
    legL: { ankle: [0.2 + 0.08 * land, ANKLE + 0.42 * tuck, 0.14 + 0.16 * tuck + 0.26 * land], yaw: 12, pole: [0.3, 0, 1], pitch: -24 * tuck },
    legR: { ankle: [-0.2 - 0.1 * land, ANKLE + 0.36 * tuck, -0.12 - 0.12 * tuck - 0.28 * land], yaw: 24, pole: [-0.3, 0, 1], pitch: -30 * tuck - 12 * land, toes: 24 * land },
  };
}

/**
 * Abaixar (L1 sem direção): afunda o corpo num agachamento largo, tronco à frente, a espada baixa
 * apontada para trás e a mão livre à frente para equilibrar; no fim começa a subir.
 */
const DUCK_HAND: V3 = [-0.4, 0.52, -0.04];
const DUCK_BLADE: V3 = [-0.25, -0.02, -1];
function duckBody(k: number): Pick<Pose, 'hips' | 'spine' | 'neck' | 'legL' | 'legR'> {
  return {
    hips: { y: -0.06 - 0.4 * k, pitch: 26 * k, z: -0.02 * k, yaw: -8 * k },
    spine: { pitch: 4 + 22 * k, yaw: 10 * k },
    neck: { pitch: -30 * k, yaw: -4 * k },
    legL: { ankle: [0.2 + 0.08 * k, ANKLE, 0.2 + 0.22 * k], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.21 - 0.07 * k, ANKLE, -0.18 - 0.26 * k], yaw: 24, pole: [-0.35, 0, 1], pitch: -18 * k, toes: 26 * k },
  };
}
function duck(u: number): Pose {
  const k = keys(u, [[0, 0], [0.18, 1], [0.72, 1], [1, 0.45]]);
  return {
    ...duckBody(k),
    armL: { hand: lerpV([0.28, 0.98, 0.14], [0.3, 0.72, 0.42], k), pole: [1, -0.4, -0.3], curl: 0.45 },
    armR: swordArm(lerpV([-0.25, 0.95, 0.2], DUCK_HAND, k), nrm(lerpV([0.1, 0.42, 1], DUCK_BLADE, k)), [0, -1, 0], [-0.8, -0.3, -0.2]),
  };
}

/** corte ascendente: do agachamento, a lâmina sobe de baixo-direita até o alto à esquerda e o corpo se ergue */
function rise(u: number): Pose {
  const c = keys(u, [[0, 0.7], [0.3, 0.35], [0.45, 0], [1, 0]]);
  const s1 = keys(u, [[0.1, 0], [0.34, 1], [1, 1]]);
  const r = keys(u, [[0.62, 0], [1, 1]]);
  const ready: V3 = [-0.25, 0.95, 0.2];
  const hand = lerpV(lerpV(DUCK_HAND, [0.32, 1.66, 0.34], s1), ready, r);
  const blade = nrm(lerpV(lerpV(DUCK_BLADE, [0.5, 0.82, 0.3], s1), [0.1, 0.42, 1], r));
  const edge: V3 = lerpV(lerpV([0, -1, 0], [-0.2, 0.5, 0.85], s1), [0, -1, 0], r);
  const b = duckBody(c);
  const sw = s1 * (1 - r);
  return {
    ...b,
    hips: { ...b.hips, y: (b.hips!.y ?? 0) + 0.06 * sw, yaw: -18 * (1 - s1) + 22 * sw, z: 0.08 * s1 },
    spine: { pitch: 4 + 22 * c - 8 * sw, yaw: -22 * (1 - s1) + 40 * sw, roll: -10 * sw },
    neck: { pitch: -30 * c - 6 * sw, yaw: 18 * (1 - s1) - 20 * sw },
    armL: { hand: lerpV([0.3, 0.72, 0.42], [0.46, 1.12, -0.06], sw), pole: [1, -0.3, -0.5], curl: 0.6 },
    armR: swordArm(hand, blade, edge, [-0.7, -0.6, -0.4]),
    legL: { ankle: [0.22, ANKLE, 0.24 + 0.2 * c + 0.12 * s1], yaw: 12, pole: [0.3, 0, 1] },
  };
}

/** estocada perfurante: recolhe a lâmina junto ao quadril, investe a duas mãos, crava, torce e arranca de lado */
function pierce(u: number): Pose {
  const back = keys(u, [[0, 0], [0.16, 1], [0.26, 0]]);
  const k = keys(u, [[0.16, 0], [0.3, 1], [0.64, 1], [0.76, 0]]);
  const rip = keys(u, [[0.62, 0], [0.76, 1], [0.88, 1], [1, 0]]);
  const step = keys(u, [[0.1, 0], [0.3, 1], [0.8, 1], [1, 0.4]]);
  let hand: V3 = lerpV([-0.25, 0.95, 0.2], [-0.24, 1.02, -0.14], back);
  hand = lerpV(hand, [-0.04, 1.12, 0.74], k);
  hand = lerpV(hand, [-0.55, 1.16, 0.3], rip);
  let blade: V3 = lerpV([0.1, 0.42, 1], [0.04, 0.08, 1], Math.max(back, k));
  blade = lerpV(blade, [-0.95, 0.2, 0.25], rip);
  const edge: V3 = lerpV(lerpV([0, -1, 0], [-1, 0, 0], k), [0, 0.2, 1], rip);
  const two = k > 0.4 && rip < 0.4;
  const bl = nrm(blade);
  return {
    hips: { y: -0.08 - 0.2 * k - 0.06 * back, yaw: -16 * back + 8 * k - 24 * rip, z: 0.3 * step - 0.06 * rip, pitch: 10 * k },
    spine: { pitch: 6 + 16 * k - 6 * rip, yaw: -24 * back + 8 * k - 28 * rip },
    neck: { pitch: -12 * k, yaw: 18 * back + 16 * rip },
    armL: two ? twoHandL(hand, bl) : { hand: lerpV([0.3, 1.0, 0.16], [0.42, 1.04, -0.08], rip), pole: [1, -0.4, -0.4], curl: 0.6 },
    armR: swordArm(hand, bl, edge, [-0.8, -0.5, -0.3]),
    legL: { ankle: [0.21, ANKLE, 0.2 + 0.55 * step], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.22, ANKLE, -0.22 - 0.2 * step], yaw: 24, pole: [-0.35, 0, 1], pitch: -14 * k, toes: 26 * k },
  };
}

/**
 * Golpe do Clarão: guarda baixa com a lâmina junto ao quadril esquerdo, saque horizontal num
 * relance até o braço estendido à direita, e o corpo fica parado no fim do corte.
 */
function issen(u: number): Pose {
  const a = keys(u, [[0, 0], [0.2, 1], [0.28, 0.2], [0.3, 0]]);
  const s = keys(u, [[0.2, 0], [0.32, 1], [1, 1]]);
  const hand = lerpV(lerpV([-0.25, 0.95, 0.2], [0.14, 0.9, 0.16], a), [-0.66, 1.14, 0.4], s);
  const blade = nrm(lerpV(lerpV([0.1, 0.42, 1], [0.55, -0.1, -0.82], a), [-0.92, 0.06, 0.38], s));
  const edge: V3 = lerpV([0, -1, 0], [-0.3, 0, 1], Math.max(a, s));
  return {
    hips: { y: -0.12 - 0.08 * a - 0.12 * s, yaw: 22 * a - 34 * s, z: 0.16 * s, pitch: 6 * s },
    spine: { pitch: 8 + 10 * s, yaw: 34 * a - 42 * s, roll: -4 * s },
    neck: { yaw: -30 * a + 34 * s, pitch: -8 * s },
    armL: { hand: lerpV(lerpV([0.28, 0.98, 0.14], [0.2, 0.92, 0.08], a), [0.44, 1.0, -0.18], s), pole: [1, -0.3, -0.5], curl: 0.7 },
    armR: swordArm(hand, blade, edge, [-0.7, -0.6, -0.4]),
    legL: { ankle: [0.22, ANKLE, 0.22 + 0.34 * s], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.24, ANKLE, -0.22 - 0.14 * s], yaw: 26, pole: [-0.35, 0, 1], pitch: -12 * s, toes: 22 * s },
  };
}

// --------------------------------------------------------------------------- inimigos (genérico)
/** gira um tornozelo do ciclo de passos para a direção `th` (rad; +90° = esquerda) */
function rotLeg(l: LegPose, th: number, side: 1 | -1): LegPose {
  const [x, y, z] = l.ankle;
  const c = cos(th), s = sin(th);
  const pa = th * 0.6;
  return { ...l, ankle: [x * c + z * s, y, -x * s + z * c], pole: [side * 0.08 * cos(pa) + sin(pa), 0, -side * 0.08 * sin(pa) + cos(pa)], yaw: (l.yaw ?? 6) + (th / D2R) * 0.3 * side };
}
/** passo lateral em guarda (tronco para a frente, pés não cruzam) */
function sideStep(u: number, thDeg: number, armL: ArmPose, armR: ArmPose): Pose {
  const o: G = { ...WALK, stride: 1.0, lift: 0.08, lean: 4 } as G;
  const th = thDeg * D2R;
  const ph = u * TAU;
  const swing = -cos(ph);
  return {
    hips: { y: -0.1 - 0.012 * cos(2 * ph), yaw: thDeg * 0.3, roll: 1.5 * sin(2 * ph), pitch: 3 },
    spine: { pitch: 6, yaw: -thDeg * 0.28 + 2 * swing },
    neck: { yaw: -thDeg * 0.05 },
    armL,
    armR,
    legL: rotLeg(gaitLeg(u % 1, 1, o), th, 1),
    legR: rotLeg(gaitLeg((u + 0.5) % 1, -1, o), th, -1),
  };
}
const swGuardL = shieldArm([0.16, 1.2, 0.34], [1, 0.1, -0.2], true);
const swGuardR = swordArm([-0.27, 1.06, 0.14], [0.12, 0.55, 0.85], [0, -0.5, 1]);
const spGuardR: ArmPose = { hand: [-0.2, 1.02, -0.06], pole: [-1, -0.5, -0.2], curl: 0.92 };
const spGuardL: ArmPose = { hand: [0.03, 1.08, 0.46], pole: [0.7, -0.7, 0.0], curl: 0.92 };

/** estocada de espada de uma mão com investida longa (ataque vermelho do capitão) */
function thrust(u: number): Pose {
  const back = keys(u, [[0, 0], [0.55, 1], [0.66, 0.2], [0.7, 0]]);
  const k = keys(u, [[0.55, 0], [0.68, 1], [0.82, 1], [1, 0]]);
  const hand: V3 = lerpV(lerpV([-0.24, 0.95, 0.2], [-0.36, 1.25, -0.28], back), [-0.08, 1.3, 0.78], k);
  const blade = nrm(lerpV(lerpV([0.05, 0.4, 1], [0.1, 0.1, 1], back), [0.04, 0.05, 1], k));
  return {
    hips: { y: -0.1 - 0.12 * k - 0.06 * back, yaw: -20 * back + 10 * k, z: 0.22 * k - 0.06 * back, pitch: 6 * k },
    spine: { pitch: 6 + 14 * k, yaw: -26 * back + 14 * k },
    neck: { yaw: 20 * back - 10 * k, pitch: -10 * k },
    armL: { hand: lerpV([0.3, 1.05, 0.2], [0.42, 1.1, -0.22], k), pole: [1, -0.3, -0.4], curl: 0.6 },
    armR: swordArm(hand, blade, [0, -1, 0], [-0.7, -0.6, -0.2]),
    legL: { ankle: [0.2, ANKLE, 0.2 + 0.5 * k], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.21, ANKLE, -0.22 - 0.12 * k], yaw: 22, pole: [-0.35, 0, 1], pitch: -14 * k, toes: 24 * k },
  };
}

/** recuo ao ser aparado: braços jogados para cima e para trás, dois passos atrás */
function recoil(u: number): Pose {
  const k = keys(u, [[0, 0], [0.16, 1], [0.6, 0.7], [1, 0]]);
  const st = keys(u, [[0.1, 0], [0.45, 1], [1, 1]]);
  return {
    hips: { y: -0.06 - 0.05 * k, pitch: -14 * k, z: -0.08 * k, yaw: 10 * k },
    spine: { pitch: -22 * k, yaw: 14 * k, roll: -6 * k },
    neck: { pitch: -14 * k },
    head: { pitch: -10 * k },
    armL: { hand: lerpV([0.24, 1.05, 0.2], [0.5, 1.45, 0.0], k), pole: [1, -0.2, -0.4], curl: 0.7 },
    armR: { hand: lerpV([-0.24, 0.95, 0.2], [-0.52, 1.62, -0.12], k), pole: [-1, -0.4, -0.3], curl: 0.9 },
    legL: { ankle: [0.18, ANKLE, 0.18 - 0.34 * st], yaw: 10, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.2, ANKLE, -0.14 - 0.12 * st], yaw: 18, pole: [-0.3, 0, 1] },
  };
}

/** cambaleio forte para trás (golpe pesado, chute) */
function stagger(u: number): Pose {
  const k = keys(u, [[0, 0], [0.14, 1], [0.55, 0.8], [1, 0]]);
  const st = keys(u, [[0.06, 0], [0.3, 1], [0.55, 1.3], [1, 1.3]]);
  const p = hit(Math.min(1, u * 0.7), freeL(0), { hand: [-0.3, 0.9, 0.1], pole: [-1, -0.4, -0.3], curl: 0.9 });
  p.hips = { ...p.hips, pitch: -18 * k, z: -0.1 * k, y: -0.1 * k };
  p.spine = { ...p.spine, pitch: -26 * k };
  p.legL = { ankle: [0.18, ANKLE, 0.18 - 0.32 * st], yaw: 10, pole: [0.3, 0, 1] };
  p.legR = { ankle: [-0.2, ANKLE, -0.16 - 0.2 * st], yaw: 18, pole: [-0.3, 0, 1] };
  return p;
}

/** postura quebrada: cai sobre um joelho, guarda caída, ofegando (alvo da execução) */
function brokenPose(k: number, br: number): Pose {
  return {
    hips: { y: -0.08 - 0.4 * k, pitch: 10 * k, z: -0.06 * k },
    spine: { pitch: 18 * k + 3 * br, roll: 4 * k },
    neck: { pitch: 14 * k + 4 * br },
    head: { pitch: 6 * k },
    armL: { hand: lerpV([0.24, 1.0, 0.2], [0.26, 0.55, 0.32], k), pole: [1, -0.4, -0.2], curl: 0.6 },
    armR: { hand: lerpV([-0.24, 0.95, 0.2], [-0.32, 0.32, 0.22], k), pole: [-1, -0.4, -0.2], curl: 0.9 },
    legL: { ankle: [0.18, ANKLE, 0.26 * k + 0.1], yaw: 10, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.18, ANKLE + 0.05 * k, -0.42 * k - 0.05], yaw: 18, pole: [-0.3, -0.6 * k, 1], pitch: -50 * k, toes: 40 * k },
  };
}

/** vítima da execução: atravessada, curva-se, cai de joelhos e tomba para trás */
function executed(u: number): Pose {
  const imp = keys(u, [[0.16, 0], [0.26, 1], [0.62, 1], [0.7, 0.4]]);
  const fall = keys(u, [[0.6, 0], [1, 1]]);
  if (fall <= 0) {
    const p = brokenPose(keys(u, [[0, 0.6], [0.2, 0.3]]), 0);
    p.spine = { pitch: 10 + 22 * imp };
    p.neck = { pitch: -20 * imp };
    p.head = { pitch: -18 * imp };
    p.armL = { hand: lerpV([0.26, 0.9, 0.3], [0.1, 1.15, 0.36], imp), pole: [1, -0.4, -0.2], curl: 0.4 };
    p.armR = { hand: lerpV([-0.3, 0.6, 0.25], [-0.12, 1.1, 0.38], imp), pole: [-1, -0.4, -0.2], curl: 0.5 };
    return p;
  }
  const d = death(0.3 + 0.7 * fall, freeL(0), { hand: [-0.3, 0.6, 0.2], pole: [-1, -0.4, -0.2], curl: 0.6 });
  return d;
}

// ------------------------------------------------------------------------------------- arco (Kael)
// Ciclo de arqueiro de caça: a mão da corda busca a flecha na aljava por cima do ombro direito,
// encaixa na frente do arco, puxa até o canto da boca (âncora), solta com o estalo da mão para trás
// e já volta à aljava. Corpo de lado (ombro esquerdo para o alvo), arco na mão esquerda.
const B_QUIVER: V3 = [-0.15, 1.68, -0.17];
const B_NOCK: V3 = [0.0, 1.4, 0.36];
const B_ANCHOR: V3 = [-0.1, 1.56, 0.04];
const B_FLICK: V3 = [-0.22, 1.6, -0.08];
const B_FOLLOW: V3 = [-0.19, 1.47, 0.02];
const B_BOW: V3 = [0.03, 1.48, 0.68];
const B_BOW_LOW: V3 = [0.06, 1.42, 0.6];
type Upper = Pick<Pose, 'hips' | 'spine' | 'neck' | 'head' | 'armL' | 'armR'>;
const bowL = (h: V3): ArmPose => ({ hand: h, pole: [0.6, -0.8, -0.3], curl: 0.92, fingers: [-0.5, 0.2, 1], palm: [-1, 0, -0.2] });
const strR = (h: V3, curl: number): ArmPose => ({ hand: h, pole: [-1, -0.3, -0.4], curl });
/** tronco de lado; `side` 0..1 (de frente → de lado), `up` inclina para mirar alto */
function bowTorso(side: number, up = 0, b = 0): Pick<Pose, 'hips' | 'spine' | 'neck' | 'head'> {
  return {
    hips: { yaw: -48 * side, y: -0.03 + 0.004 * b },
    spine: { yaw: -22 * side, pitch: 2 - 16 * up + 0.5 * b, roll: 3 * side },
    neck: { yaw: 38 * side, pitch: -10 * up },
    head: { yaw: 22 * side, pitch: -2 - 12 * up },
  };
}
const BOW_STANCE = (): Pick<Pose, 'legL' | 'legR'> => ({
  legL: { ankle: [0.2, ANKLE, 0.12], yaw: 20, pole: [0.3, 0, 1] },
  legR: { ankle: [-0.18, ANKLE, -0.14], yaw: 40, pole: [-0.2, 0, 1] },
});

/** tiro rápido (0,5 s): soltura em u = 0,68 */
function bowShotUpper(u: number): Upper {
  const rH = keys(u, [[0, B_FOLLOW], [0.2, B_QUIVER], [0.42, B_NOCK], [0.63, B_ANCHOR], [0.68, B_ANCHOR], [0.73, B_FLICK], [1, B_FOLLOW]] as [number, V3][]);
  const lH = keys(u, [[0, B_BOW_LOW], [0.3, [0.04, 1.46, 0.64] as V3], [0.55, B_BOW], [0.8, B_BOW], [1, B_BOW_LOW]] as [number, V3][]);
  const curl = keys(u, [[0, 0.4], [0.15, 0.85], [0.66, 0.78], [0.69, 0.1], [1, 0.4]]);
  return { ...bowTorso(1, 0, sin(u * TAU)), armL: bowL(lH), armR: strR(rH, curl) };
}
/** puxada do tiro tenso: de pé, com o arco baixo, até a âncora (para segurar depois) */
function bowDrawUpper(u: number): Upper {
  const rH = keys(u, [[0, [-0.2, 1.1, 0.15] as V3], [0.3, B_QUIVER], [0.6, B_NOCK], [1, B_ANCHOR]]);
  const lH = keys(u, [[0, [0.2, 1.05, 0.3] as V3], [0.5, [0.05, 1.42, 0.6] as V3], [1, B_BOW]]);
  return { ...bowTorso(keys(u, [[0, 0.4], [0.5, 1]])), armL: bowL(lH), armR: strR(rH, keys(u, [[0, 0.4], [0.25, 0.85], [1, 0.8]])) };
}
/** tensão máxima: a corda vai mais para trás (até a orelha) e o braço treme de leve */
function bowHoldUpper(u: number, k = 1): Upper {
  const tr = sin(u * TAU * 7) * 0.004 * k;
  return {
    ...bowTorso(1, 0, sin(u * TAU)),
    armL: bowL([B_BOW[0], B_BOW[1] + tr, B_BOW[2] + 0.02 * k]),
    armR: strR([B_ANCHOR[0] - 0.03 * k, B_ANCHOR[1] + tr, B_ANCHOR[2] - 0.05 * k], 0.8),
  };
}
function bowLooseUpper(u: number): Upper {
  const rH = keys(u, [[0, [-0.13, 1.56, -0.01] as V3], [0.1, B_FLICK], [1, B_FOLLOW]]);
  const lH = keys(u, [[0, B_BOW], [0.12, [0.04, 1.5, 0.7] as V3], [1, B_BOW_LOW]]);
  return { ...bowTorso(1), armL: bowL(lH), armR: strR(rH, keys(u, [[0, 0.8], [0.04, 0.1], [1, 0.4]])) };
}
/** rajada: sem voltar à aljava — puxa e solta em sequência (a mão pega as flechas junto ao arco) */
function bowFlurryUpper(u: number): Upper {
  const rH = keys(u, [[0, B_ANCHOR], [0.12, B_FLICK], [0.5, [0.0, 1.44, 0.4] as V3], [1, B_ANCHOR]]);
  return { ...bowTorso(1, 0, 0), armL: bowL([B_BOW[0], B_BOW[1] + 0.01 * sin(u * TAU), B_BOW[2]]), armR: strR(rH, keys(u, [[0, 0.8], [0.1, 0.1], [0.45, 0.85], [1, 0.8]])) };
}
/** chuva de flechas: mira para o alto, solta em u = 0,55 */
function bowSkyUpper(u: number): Upper {
  const up = keys(u, [[0, 0.2], [0.35, 1], [0.8, 1], [1, 0.6]]);
  const rH = keys(u, [[0, B_QUIVER], [0.25, [0.0, 1.62, 0.3] as V3], [0.52, [-0.1, 1.68, 0.0] as V3], [0.58, [-0.24, 1.66, -0.14] as V3], [1, B_FOLLOW]]);
  const lH = keys(u, [[0, B_BOW], [0.35, [0.03, 2.02, 0.44] as V3], [0.8, [0.03, 2.02, 0.44] as V3], [1, B_BOW]]);
  return { ...bowTorso(1, up), armL: bowL(lH), armR: strR(rH, keys(u, [[0, 0.85], [0.53, 0.8], [0.56, 0.1], [1, 0.4]])) };
}
/** arco pronto (andando de lado, travado no alvo): arco erguido, flecha na mão */
function bowReadyUpper(u: number): Upper {
  const b = sin(u * TAU);
  return { ...bowTorso(0.62, 0, b), armL: bowL([0.09, 1.34 + 0.008 * b, 0.54]), armR: strR([-0.05, 1.33 + 0.008 * b, 0.3], 0.8) };
}
/** troca de arma: a mão direita vai às costas (guarda a espada / tira o arco) */
function bowSwap(u: number): Pose {
  const r = keys(u, [[0, 0], [0.45, 1], [1, 0]]);
  return {
    hips: { y: -0.02 },
    spine: { yaw: -14 * r, pitch: 4 },
    neck: { yaw: 10 * r },
    armL: { hand: lerpV([0.24, 1.0, 0.16], [0.18, 1.2, 0.36], keys(u, [[0.4, 0], [1, 1]])), pole: [1, -0.5, -0.3], curl: 0.8 },
    armR: { hand: lerpV([-0.24, 1.0, 0.16], [-0.12, 1.62, -0.2], r), pole: [-1, -0.2, -0.4], curl: 0.85 },
    ...BOW_STANCE(),
  };
}

/** pernas andando numa direção qualquer (0 = frente, π/2 = esquerda, π = trás) com o tronco de arqueiro */
function dirLeg(ph: number, side: 1 | -1, o: G, th: number): LegPose {
  const g = gaitLeg(ph, side, o);
  const [x, y, z] = g.ankle as V3;
  return { ...g, ankle: [x + z * sin(th) * 0.8, y, z * cos(th)], yaw: 14 + 10 * side * sin(th) };
}
function walkWith(upper: (u: number) => Upper, th: number, o: G) {
  return (u: number): Pose => {
    const up = upper(u);
    const ph = u * TAU;
    return {
      ...up,
      hips: { ...up.hips, y: (up.hips?.y ?? 0) - o.bob * 0.5 - o.bob * 0.5 * cos(2 * ph) },
      legL: dirLeg(u % 1, 1, o, th),
      legR: dirLeg((u + 0.5) % 1, -1, o, th),
    };
  };
}
const BOW_GAIT: G = { stride: 1.2, stance: 0.58, lift: 0.1, bob: 0.025, lean: 2, armSwing: 0, armElbow: 0, armCurl: 0 };
const DIRS: [string, number][] = [['F', 0], ['L', Math.PI / 2], ['B', Math.PI], ['R', -Math.PI / 2]];

function bowClips(): Record<string, ClipDef> {
  const c: Record<string, ClipDef> = {
    bwShot: { name: 'bwShot', duration: 0.5, loop: false, events: [{ name: 'impact', u: 0.68 }], pose: (u) => ({ ...bowShotUpper(u), ...BOW_STANCE() }) },
    bwAir: {
      name: 'bwAir', duration: 0.36, loop: false, events: [{ name: 'impact', u: 0.44 }],
      pose: (u) => ({ ...bowShotUpper(0.25 + 0.75 * u), legL: { ankle: [0.16, 0.36, 0.16], yaw: 14, pole: [0.3, 0, 1] }, legR: { ankle: [-0.15, 0.24, -0.2], yaw: 24, pole: [-0.2, 0, 1] } }),
    },
    bwDraw: { name: 'bwDraw', duration: 0.3, loop: false, pose: (u) => ({ ...bowDrawUpper(u), ...BOW_STANCE() }) },
    bwHold: { name: 'bwHold', duration: 1.4, loop: true, pose: (u) => ({ ...bowHoldUpper(u), ...BOW_STANCE() }) },
    bwLoose: { name: 'bwLoose', duration: 0.32, loop: false, pose: (u) => ({ ...bowLooseUpper(u), ...BOW_STANCE() }) },
    bwFlurry: { name: 'bwFlurry', duration: 0.075, loop: true, pose: (u) => ({ ...bowFlurryUpper(u), ...BOW_STANCE() }) },
    bwSky: {
      name: 'bwSky', duration: 0.6, loop: false, events: [{ name: 'impact', u: 0.55 }],
      pose: (u) => ({ ...bowSkyUpper(u), legL: { ankle: [0.16, 0.3, 0.14], yaw: 14, pole: [0.3, 0, 1] }, legR: { ankle: [-0.15, 0.2, -0.2], yaw: 24, pole: [-0.2, 0, 1] } }),
    },
    bwSwap: { name: 'bwSwap', duration: 0.34, loop: false, pose: bowSwap },
  };
  // andando enquanto atira (ciclo do tiro = um passo de cada pé), mirando tenso e com o arco pronto
  for (const [n, th] of DIRS) {
    c['bwShotW' + n] = { name: 'bwShotW' + n, duration: 0.5, loop: false, pose: walkWith(bowShotUpper, th, BOW_GAIT) };
    c['bwAimW' + n] = { name: 'bwAimW' + n, duration: 0.75, loop: true, speed: 1.2 / 0.75, pose: walkWith((u) => bowHoldUpper(u, 0.6), th, BOW_GAIT) };
    c['bwRdyW' + n] = { name: 'bwRdyW' + n, duration: 0.62, loop: true, speed: 1.3 / 0.62, pose: walkWith(bowReadyUpper, th, { ...BOW_GAIT, stride: 1.3 }) };
  }
  return c;
}
export const BOW_KAEL_CLIPS = bowClips();

export const BLADE_KAEL_CLIPS: Record<string, ClipDef> = {
  blCutL3: { name: 'blCutL3', duration: 0.74, loop: false, events: [{ name: 'impact', u: 0.36 }], pose: cutL3 },
  blHeavy: { name: 'blHeavy', duration: 1.1, loop: false, events: [{ name: 'impact', u: 0.5 }], pose: heavy },
  blCharge: { name: 'blCharge', duration: 0.6, loop: true, pose: (u) => chargePose(1, sin(u * TAU * 6)) },
  blChargeIn: { name: 'blChargeIn', duration: 0.42, loop: false, pose: (u) => chargePose(keys(u, [[0, 0], [1, 1]])) },
  blSpin: { name: 'blSpin', duration: 0.9, loop: false, events: [{ name: 'impact', u: 0.33 }], pose: spin },
  blKick: { name: 'blKick', duration: 0.62, loop: false, events: [{ name: 'impact', u: 0.38 }], pose: kick },
  blParry: { name: 'blParry', duration: 0.34, loop: false, pose: parry },
  blHeal: { name: 'blHeal', duration: 1.0, loop: false, pose: heal },
  blFinisher: { name: 'blFinisher', duration: 1.3, loop: false, events: [{ name: 'impact', u: 0.24 }, { name: 'rip', u: 0.68 }], pose: finisher },
  blVault: { name: 'blVault', duration: 0.46, loop: false, pose: vault },
  blPlunge: { name: 'blPlunge', duration: 0.9, loop: false, events: [{ name: 'impact', u: 0.4 }], pose: plunge },
  blSprint: { name: 'blSprint', duration: 0.62, loop: true, speed: 3.1 / 0.62, pose: sprint },
  blDuck: { name: 'blDuck', duration: 0.5, loop: false, pose: duck },
  blRise: { name: 'blRise', duration: 0.6, loop: false, events: [{ name: 'impact', u: 0.34 }], pose: rise },
  blPierce: { name: 'blPierce', duration: 0.8, loop: false, events: [{ name: 'impact', u: 0.3 }, { name: 'rip', u: 0.72 }], pose: pierce },
  blIssen: { name: 'blIssen', duration: 0.5, loop: false, events: [{ name: 'impact', u: 0.3 }], pose: issen },
  blLeapCleave: { name: 'blLeapCleave', duration: 0.86, loop: false, events: [{ name: 'impact', u: 0.5 }], pose: leapCleave },
  blRiseJump: { name: 'blRiseJump', duration: 0.42, loop: false, events: [{ name: 'impact', u: 0.33 }], pose: riseJump },
  blAirSpin: { name: 'blAirSpin', duration: 0.9, loop: false, events: [{ name: 'impact', u: 0.22 }], pose: airSpin },
  ...BOW_KAEL_CLIPS,
};

export const BLADE_FOE_CLIPS: Record<string, ClipDef> = {
  swStrafeL: { name: 'swStrafeL', duration: 1.0, loop: true, speed: 1.0, pose: (u) => sideStep(u, 90, swGuardL, swGuardR) },
  swStrafeR: { name: 'swStrafeR', duration: 1.0, loop: true, speed: 1.0, pose: (u) => sideStep(u, -90, swGuardL, swGuardR) },
  spStrafeL: { name: 'spStrafeL', duration: 1.0, loop: true, speed: 1.0, pose: (u) => sideStep(u, 90, spGuardL, spGuardR) },
  spStrafeR: { name: 'spStrafeR', duration: 1.0, loop: true, speed: 1.0, pose: (u) => sideStep(u, -90, spGuardL, spGuardR) },
  swGuard: {
    name: 'swGuard',
    duration: 1.8,
    loop: true,
    pose: (u) => ({ hips: { y: -0.1 + 0.008 * sin(u * TAU), yaw: 8 }, spine: { pitch: 6, yaw: 6 }, neck: { yaw: -6 }, armL: swGuardL, armR: swGuardR, ...stance(0.2, 0.2, -0.18, 20) }),
  },
  blThrust: { name: 'blThrust', duration: 1.25, loop: false, events: [{ name: 'impact', u: 0.68 }], pose: thrust },
  blRecoil: { name: 'blRecoil', duration: 0.95, loop: false, pose: recoil },
  blStagger: { name: 'blStagger', duration: 0.95, loop: false, pose: stagger },
  blBroken: {
    name: 'blBroken',
    duration: 1.4,
    loop: true,
    pose: (u) => brokenPose(1, sin(u * TAU * 2)),
  },
  blBreak: { name: 'blBreak', duration: 0.5, loop: false, pose: (u) => brokenPose(keys(u, [[0, 0], [1, 1]]), 0) },
  blExecuted: { name: 'blExecuted', duration: 2.0, loop: false, pose: executed },
};
