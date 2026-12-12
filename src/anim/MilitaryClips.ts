import { ArmPose, LegPose, Pose, V3, keys } from './Pose';
import { ClipDef, RUN, WALK, relaxedArm } from './ClipLibrary';

const TAU = Math.PI * 2;
const ANKLE = 0.075;
const sin = Math.sin;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const nrm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerpV = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Mão direita segurando a espada: lâmina em `blade`, fio voltado para `edge`. */
export function swordArm(hand: V3, blade: V3, edge: V3, pole: V3 = [-0.8, -0.6, -0.3]): ArmPose {
  const B = nrm(blade);
  let E = nrm(edge);
  const d = E[0] * B[0] + E[1] * B[1] + E[2] * B[2];
  E = nrm([E[0] - B[0] * d, E[1] - B[1] * d, E[2] - B[2] * d]);
  return { hand, pole, fingers: E, palm: cross(B, E), curl: 0.95, thumb: 0.9 };
}
/** Braço do escudo (antebraço atravessado à frente do corpo). */
export function shieldArm(hand: V3, pole: V3 = [1, -0.2, -0.4], guard = false): ArmPose {
  // em guarda o escudo fica de frente (dorso da mão para a frente); em repouso, voltado para fora
  return guard
    ? { hand, pole, curl: 0.9, fingers: [-1, 0.3, 0.05], palm: [0, 0, -1] }
    : { hand, pole, curl: 0.9, fingers: [-0.15, -0.2, 1], palm: [-1, 0, 0] };
}

export function stance(width = 0.2, front = 0.18, back = -0.16, turn = 18): { legL: LegPose; legR: LegPose } {
  return {
    legL: { ankle: [width * 0.85, ANKLE, front], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-width, ANKLE, back], yaw: turn, pole: [-0.35, 0, 1] },
  };
}

// --------------------------------------------------- locomoção armada (reaproveita o ciclo de passos)
export interface G {
  stride: number;
  stance: number;
  lift: number;
  bob: number;
  lean: number;
  armSwing: number;
  armElbow: number;
  armCurl: number;
}
export function gaitLeg(p: number, side: 1 | -1, o: G): LegPose {
  const S = o.stride;
  const half = S * o.stance * 0.5;
  let z: number, y = ANKLE, pitch = 0, toes = 0;
  if (p < o.stance) {
    const q = p / o.stance;
    z = half - q * 2 * half;
    pitch = q < 0.15 ? keys(q, [[0, 12], [0.15, 0]]) : q > 0.7 ? -keys(q, [[0.7, 0], [1, 24]]) : 0;
    if (q > 0.7) {
      y += keys(q, [[0.7, 0], [1, 0.05]]);
      toes = keys(q, [[0.7, 0], [1, 28]]);
    }
  } else {
    const q = (p - o.stance) / (1 - o.stance);
    z = -half + (0.5 - 0.5 * Math.cos(Math.PI * q)) * 2 * half;
    y += o.lift * sin(Math.PI * Math.min(1, q * 1.1));
    pitch = keys(q, [[0, -24], [0.3, -5], [0.75, 6], [1, 12]]);
  }
  return { ankle: [side * 0.1, y, z], pitch, toes, yaw: 6 };
}
export function armedGait(u: number, o: G, armL: (s: number) => ArmPose, armR: (s: number) => ArmPose): Pose {
  const ph = u * TAU;
  const swingL = -Math.cos(ph);
  return {
    hips: { y: -o.bob * 0.5 - o.bob * 0.5 * Math.cos(2 * ph), x: 0.015 * Math.cos(ph), yaw: 5 * swingL, roll: 1.5 * sin(2 * ph), pitch: o.lean * 0.4 },
    spine: { pitch: o.lean * 0.6, yaw: -7 * swingL },
    neck: { pitch: -o.lean * 0.3, yaw: 3 * swingL },
    armL: armL(swingL),
    armR: armR(swingL),
    legL: gaitLeg(u % 1, 1, o),
    legR: gaitLeg((u + 0.5) % 1, -1, o),
  };
}

/** marcha acelerada (passo de trote das tropas): entre o andar e a corrida, com uma fase curta de voo */
const JOG: G = { stride: 1.8, stance: 0.5, lift: 0.15, bob: 0.04, lean: 7, armSwing: 24, armElbow: 45, armCurl: 0.55 };
const JOG_DUR = 0.9;

const swordLow = (s: number) => swordArm([-0.24, 0.9 + 0.02 * s, 0.18 + 0.06 * s], [0.05, 0.35, 1], [0, -1, 0]);
const shieldCarry = (s: number) => shieldArm([0.2, 1.05 + 0.01 * s, 0.25 - 0.03 * s]);
const spearCarryR = (s: number): ArmPose => ({ hand: [-0.22, 1.0 + 0.015 * s, 0.08 - 0.05 * s], pole: [-1, -0.4, -0.3], curl: 0.92 });
const spearCarryL = (s: number): ArmPose => ({ hand: [-0.17, 1.3 + 0.015 * s, 0.24 - 0.05 * s], pole: [0.6, -0.6, -0.4], curl: 0.92 });

export function death(u: number, armL: ArmPose, armR: ArmPose): Pose {
  const k = keys(u, [[0, 0], [0.18, 0.15], [0.55, 0.75], [0.72, 1], [0.8, 0.97], [1, 1]]);
  const knee = keys(u, [[0, 0], [0.2, 0.5], [0.5, 0.2], [1, 0]]);
  return {
    hips: { y: -0.12 * knee - 0.86 * k, pitch: -82 * k, z: -0.25 * k, roll: 6 * k },
    spine: { pitch: -10 * k + 15 * knee, roll: -5 * k },
    neck: { pitch: -12 * k + 20 * knee, yaw: 25 * k },
    head: { yaw: 15 * k },
    armL: { ...armL, hand: undefined, upper: lerpV(armL.upper ?? [0.2, -1, 0.1], [0.9, 0.2, -0.4], k), fore: lerpV([0.1, -1, 0.2], [0.8, 0.5, -0.2], k), curl: 0.4 },
    armR: { ...armR, hand: undefined, upper: lerpV(armR.upper ?? [-0.2, -1, 0.1], [-0.9, 0.1, -0.3], k), fore: lerpV([-0.1, -1, 0.2], [-0.6, -0.2, -0.7], k), curl: 0.6 },
    legL: { ankle: [0.18, ANKLE + 0.02 * k, 0.1 + 0.55 * k], pitch: 30 * k, pole: [0.3, 0.3 * k, 1] },
    legR: { ankle: [-0.2, ANKLE + 0.02 * k, -0.1 + 0.75 * k], pitch: 20 * k, pole: [-0.3, 0.6 * k, 1] },
  };
}

export function hit(u: number, armL: ArmPose, armR: ArmPose): Pose {
  const k = keys(u, [[0, 0], [0.18, 1], [0.6, 0.35], [1, 0]]);
  const st = stance();
  st.legL.ankle = [0.17, ANKLE, 0.18 - 0.12 * keys(u, [[0.1, 0], [0.4, 1], [1, 1]])];
  return {
    hips: { y: -0.05 - 0.06 * k, pitch: -8 * k, z: -0.06 * k, yaw: -8 * k },
    spine: { pitch: -16 * k, yaw: -10 * k, roll: 6 * k },
    neck: { pitch: -10 * k, yaw: 10 * k },
    head: { pitch: -8 * k, roll: -6 * k },
    armL,
    armR,
    ...st,
  };
}

export const MILITARY_CLIPS: Record<string, ClipDef> = {
  // ================================================= espadachim
  swIdle: {
    name: 'swIdle',
    duration: 4.5,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU);
      return {
        hips: { y: -0.025, x: 0.01 * b, roll: -1 * b },
        spine: { pitch: 3 + 0.8 * b },
        neck: { yaw: 4 * sin(u * TAU * 0.5) },
        armL: shieldArm([0.22, 1.05, 0.22]),
        armR: swordLow(0),
        ...stance(0.15, 0.06, -0.06, 14),
      };
    },
  },
  swWalk: { name: 'swWalk', duration: 1.1, loop: true, speed: 1.35 / 1.1, pose: (u) => armedGait(u, { ...WALK, stride: 1.35, lean: 4 }, shieldCarry, swordLow) },
  swRun: {
    name: 'swRun',
    duration: 0.76,
    loop: true,
    speed: 2.5 / 0.76,
    pose: (u) => armedGait(u, { ...RUN, stride: 2.5, lean: 12 }, (s) => shieldArm([0.2, 1.15 + 0.03 * s, 0.25 - 0.08 * s]), (s) => swordArm([-0.24, 1.05, 0.12 + 0.18 * s], [0.1, 0.7, 0.7], [0, -0.3, 1])),
  },
  swJog: { name: 'swJog', duration: JOG_DUR, loop: true, speed: JOG.stride / JOG_DUR, pose: (u) => armedGait(u, JOG, (s) => shieldArm([0.2, 1.08 + 0.02 * s, 0.25 - 0.05 * s]), (s) => swordArm([-0.24, 0.96 + 0.02 * s, 0.16 + 0.1 * s], [0.08, 0.5, 0.85], [0, -0.7, 0.4])) },
  swDraw: {
    name: 'swDraw',
    duration: 1.1,
    loop: false,
    events: [{ name: 'draw', u: 0.38 }],
    pose: (u) => {
      const hand = keys(u, [[0, [-0.2, 0.92, 0.12] as V3], [0.38, [0.1, 0.98, 0.12] as V3], [0.65, [-0.1, 1.35, 0.25] as V3], [1, [-0.24, 0.9, 0.18] as V3]]);
      const blade = keys(u, [[0, [0, -1, 0] as V3], [0.38, [0.1, -0.9, -0.3] as V3], [0.65, [-0.3, 0.9, 0.1] as V3], [1, [0.05, 0.35, 1] as V3]]);
      const reach = keys(u, [[0, 0], [0.38, 1], [1, 0]]);
      return {
        hips: { y: -0.03, yaw: 8 * reach },
        spine: { pitch: 3 + 6 * reach, yaw: 18 * reach },
        neck: { pitch: -10 * reach, yaw: -12 * reach },
        armL: shieldArm([0.24, 1.05, 0.18]),
        armR: swordArm(hand, blade, [0, 0, 1]),
        ...stance(0.15, 0.06, -0.06, 14),
      };
    },
  },
  swAttackH: {
    name: 'swAttackH',
    duration: 1.35,
    loop: false,
    events: [{ name: 'impact', u: 0.5 }],
    pose: (u) => {
      const w = keys(u, [[0, 0], [0.33, 1], [0.46, 0.3], [0.5, 0], [1, 0]]);
      const s = keys(u, [[0.33, 0], [0.5, 1], [0.66, 1.15], [1, 0]]);
      const ready: V3 = [-0.24, 0.95, 0.2];
      const back: V3 = [-0.5, 1.4, -0.05];
      const end: V3 = [0.3, 1.12, 0.42];
      const hand = lerpV(lerpV(ready, back, w), end, s * (1 - w));
      const blade = nrm(lerpV(lerpV([0.05, 0.4, 1], [0.4, 0.5, -0.6], w), [0.95, 0.15, 0.3], s * (1 - w)));
      const edge: V3 = lerpV([0, -1, 0], [0.3, 0, 1], Math.max(w, s));
      const st = stance(0.19, 0.18 + 0.12 * s, -0.17, 18);
      return {
        hips: { y: -0.05 - 0.04 * s, yaw: -16 * w + 18 * s, z: 0.06 * s, x: -0.03 * w + 0.03 * s },
        spine: { pitch: 4 + 8 * s, yaw: -34 * w + 32 * s, roll: -4 * w },
        neck: { yaw: 20 * w - 20 * s, pitch: -4 * s },
        armL: shieldArm(lerpV([0.24, 1.05, 0.22], [0.3, 1.0, 0.05], s)),
        armR: swordArm(hand, blade, edge, [-0.6, -0.8, -0.4]),
        ...st,
      };
    },
  },
  swAttackV: {
    name: 'swAttackV',
    duration: 1.45,
    loop: false,
    events: [{ name: 'impact', u: 0.52 }],
    pose: (u) => {
      const w = keys(u, [[0, 0], [0.36, 1], [0.47, 0.4], [0.52, 0], [1, 0]]);
      const s = keys(u, [[0.36, 0], [0.52, 1], [0.7, 1.05], [1, 0]]);
      const hand = lerpV(lerpV([-0.24, 0.95, 0.2], [-0.12, 1.82, -0.06], w), [-0.06, 0.98, 0.5], s * (1 - w));
      const blade = nrm(lerpV(lerpV([0.05, 0.4, 1], [0.05, 0.3, -1], w), [0.05, -0.35, 1], s * (1 - w)));
      const st = stance(0.18, 0.2 + 0.1 * s, -0.16, 14);
      return {
        hips: { y: -0.04 - 0.08 * s, pitch: 6 * s - 3 * w, z: 0.05 * s },
        spine: { pitch: -8 * w + 22 * s, yaw: -8 * w },
        neck: { pitch: 6 * w - 14 * s },
        armL: shieldArm(lerpV([0.24, 1.05, 0.22], [0.3, 0.95, 0.1], s)),
        armR: swordArm(hand, blade, [0, -1, -0.2], [-0.7, -0.4, -0.5]),
        ...st,
      };
    },
  },
  swBlock: {
    name: 'swBlock',
    duration: 1.6,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU) * 0.01;
      return {
        hips: { y: -0.12, yaw: 10 },
        spine: { pitch: 10, yaw: 14 },
        neck: { pitch: -6, yaw: -12 },
        armL: shieldArm([0.12, 1.3 + b, 0.38], [1, 0.1, -0.2], true),
        armR: swordArm([-0.28, 1.12, 0.0], [0.2, 0.6, 0.8], [0, -0.5, 1]),
        ...stance(0.2, 0.2, -0.18, 20),
      };
    },
  },
  swHit: { name: 'swHit', duration: 0.85, loop: false, pose: (u) => hit(u, shieldArm([0.24, 1.08, 0.2]), swordLow(0)) },
  swRetreat: {
    name: 'swRetreat',
    duration: 1.2,
    loop: true,
    speed: -1.0 / 1.2,
    pose: (u) => {
      const p = armedGait(1 - u, { ...WALK, stride: 1.0, lean: 8 }, () => shieldArm([0.12, 1.26, 0.36], [1, 0.1, -0.2], true), () => swordArm([-0.26, 1.1, 0.12], [0.15, 0.6, 0.8], [0, -0.4, 1]));
      p.hips!.y = (p.hips!.y ?? 0) - 0.08;
      return p;
    },
  },
  swDeath: { name: 'swDeath', duration: 2.0, loop: false, pose: (u) => death(u, shieldArm([0.24, 1.05, 0.22]), swordLow(0)) },

  // ================================================= lanceiro
  spIdle: {
    name: 'spIdle',
    duration: 4.5,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU);
      return {
        hips: { y: -0.015, x: 0.01 * b, roll: -1 * b },
        spine: { pitch: 2 + 0.8 * b },
        neck: { yaw: 4 * sin(u * TAU * 0.5) },
        // lança em pé ao lado direito, ponta para cima (mão esquerda acima)
        armR: { hand: [-0.28, 1.0, 0.12], pole: [-1, -0.4, -0.2], curl: 0.92 },
        armL: { hand: [-0.24, 1.32, 0.16], pole: [0.6, -0.5, -0.4], curl: 0.92 },
        legL: { ankle: [0.13, ANKLE, 0.0], yaw: 8 },
        legR: { ankle: [-0.13, ANKLE, 0.02], yaw: 8 },
      };
    },
  },
  spWalk: { name: 'spWalk', duration: 1.1, loop: true, speed: 1.4 / 1.1, pose: (u) => armedGait(u, { ...WALK, stride: 1.4 }, spearCarryL, spearCarryR) },
  spRun: {
    name: 'spRun',
    duration: 0.76,
    loop: true,
    speed: 2.55 / 0.76,
    pose: (u) =>
      armedGait(
        u,
        { ...RUN, stride: 2.55, lean: 12 },
        (s) => ({ hand: [-0.02, 1.2 + 0.03 * s, 0.42], pole: [0.8, -0.6, -0.2], curl: 0.92 }),
        (s) => ({ hand: [-0.2, 1.05 + 0.02 * s, 0.05], pole: [-1, -0.4, -0.3], curl: 0.92 }),
      ),
  },
  spJog: { name: 'spJog', duration: JOG_DUR, loop: true, speed: JOG.stride / JOG_DUR, pose: (u) => armedGait(u, { ...JOG, lean: 8 }, spearCarryL, spearCarryR) },
  spCombat: {
    name: 'spCombat',
    duration: 2.2,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU) * 0.012;
      return {
        hips: { y: -0.13, yaw: 22 },
        spine: { pitch: 8, yaw: -12 },
        neck: { yaw: -10 },
        armR: { hand: [-0.2, 1.02 + b, -0.06], pole: [-1, -0.5, -0.2], curl: 0.92 },
        armL: { hand: [0.03, 1.08 + b, 0.46], pole: [0.7, -0.7, 0.0], curl: 0.92 },
        ...stance(0.2, 0.26, -0.22, 30),
      };
    },
  },
  spThrust: {
    name: 'spThrust',
    duration: 1.2,
    loop: false,
    events: [{ name: 'impact', u: 0.42 }],
    pose: (u) => {
      const back = keys(u, [[0, 0], [0.25, 1], [0.36, 0], [1, 0]]);
      const k = keys(u, [[0.25, 0], [0.42, 1], [0.55, 1], [1, 0]]);
      const st = stance(0.2, 0.26 + 0.16 * k, -0.22, 30);
      return {
        hips: { y: -0.13 - 0.06 * k, yaw: 22 - 10 * k, z: 0.12 * k - 0.05 * back },
        spine: { pitch: 8 + 12 * k - 4 * back, yaw: -12 + 10 * k },
        neck: { yaw: -10 + 6 * k, pitch: -6 * k },
        armR: { hand: [-0.2 + 0.1 * k, 1.04 + 0.08 * k, -0.06 - 0.12 * back + 0.5 * k], pole: [-1, -0.5, -0.2], curl: 0.94 },
        armL: { hand: [0.03 + 0.03 * k, 1.1 + 0.07 * k, 0.46 - 0.12 * back + 0.42 * k], pole: [0.7, -0.7, 0.0], curl: 0.94 },
        ...st,
      };
    },
  },
  spBlock: {
    name: 'spBlock',
    duration: 1.6,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU) * 0.01;
      return {
        hips: { y: -0.15, yaw: 8 },
        spine: { pitch: 6, yaw: -4 },
        neck: { pitch: -4 },
        // haste na horizontal, alta, atravessada à frente (aparar)
        armR: { hand: [-0.28, 1.42 + b, 0.3], pole: [-1, -0.6, 0], curl: 0.94 },
        armL: { hand: [0.26, 1.5 + b, 0.34], pole: [1, -0.6, 0], curl: 0.94 },
        ...stance(0.21, 0.18, -0.2, 22),
      };
    },
  },
  spHit: {
    name: 'spHit',
    duration: 0.85,
    loop: false,
    pose: (u) => hit(u, { hand: [0.03, 1.08, 0.42], pole: [0.7, -0.7, 0], curl: 0.92 }, { hand: [-0.2, 1.02, -0.06], pole: [-1, -0.5, -0.2], curl: 0.92 }),
  },
  spRetreat: {
    name: 'spRetreat',
    duration: 1.2,
    loop: true,
    speed: -1.0 / 1.2,
    pose: (u) => {
      const p = armedGait(1 - u, { ...WALK, stride: 1.0, lean: 6 }, () => ({ hand: [0.03, 1.1, 0.46], pole: [0.7, -0.7, 0], curl: 0.92 }), () => ({ hand: [-0.2, 1.04, -0.06], pole: [-1, -0.5, -0.2], curl: 0.92 }));
      p.hips!.y = (p.hips!.y ?? 0) - 0.08;
      p.hips!.yaw = (p.hips!.yaw ?? 0) + 15;
      return p;
    },
  },
  spDeath: {
    name: 'spDeath',
    duration: 2.0,
    loop: false,
    events: [{ name: 'drop', u: 0.3 }],
    pose: (u) => death(u, relaxedArm(1, 0), relaxedArm(-1, 0)),
  },
};

// ================================================= arqueiro
const bowLow = (s: number): ArmPose => ({ hand: [0.2, 1.0 + 0.01 * s, 0.22 - 0.03 * s], pole: [1, -0.3, -0.4], curl: 0.92, fingers: [-0.3, 0.2, 1], palm: [-1, 0, 0] });

/** Ciclo de tiro: pegar flecha na aljava, encaixar, tensionar até o rosto, mirar, soltar, recuperar. */
function archerShot(u: number): Pose {
  const side = keys(u, [[0, 0.3], [0.25, 1], [0.95, 1], [1, 0.3]]);
  const rH = keys(u, [
    [0, [-0.22, 1.0, 0.15] as V3],
    [0.14, [-0.14, 1.66, -0.16] as V3],
    [0.3, [0.0, 1.38, 0.36] as V3],
    [0.6, [-0.1, 1.56, 0.06] as V3],
    [0.68, [-0.1, 1.56, 0.05] as V3],
    [0.72, [-0.2, 1.6, -0.06] as V3],
    [1, [-0.22, 1.05, 0.15] as V3],
  ]);
  const lH = keys(u, [
    [0, [0.2, 1.02, 0.26] as V3],
    [0.22, [0.12, 1.25, 0.42] as V3],
    [0.42, [0.03, 1.48, 0.66] as V3],
    [0.72, [0.03, 1.48, 0.68] as V3],
    [0.8, [0.05, 1.44, 0.62] as V3],
    [1, [0.2, 1.02, 0.26] as V3],
  ]);
  return {
    hips: { yaw: -48 * side, y: -0.03 },
    spine: { yaw: -22 * side, pitch: 2, roll: 3 * side },
    neck: { yaw: 38 * side },
    head: { yaw: 22 * side, pitch: -2 },
    armL: { hand: lH, pole: [0.6, -0.8, -0.3], curl: 0.92, fingers: [-0.5, 0.2, 1], palm: [-1, 0, -0.2] },
    armR: { hand: rH, pole: [-1, -0.3, -0.4], curl: keys(u, [[0, 0.4], [0.12, 0.8], [0.7, 0.75], [0.73, 0.1], [1, 0.4]]) },
    legL: { ankle: [0.2, ANKLE, 0.12], yaw: 20, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.18, ANKLE, -0.14], yaw: 40, pole: [-0.2, 0, 1] },
  };
}

export const ARCHER_CLIPS: Record<string, ClipDef> = {
  arIdle: {
    name: 'arIdle',
    duration: 4.5,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU);
      return {
        hips: { y: -0.01, x: 0.01 * b, roll: -1 * b },
        spine: { pitch: 2 + 0.8 * b },
        neck: { yaw: 5 * sin(u * TAU * 0.5) },
        armL: bowLow(0),
        armR: relaxedArm(-1, 3),
        legL: { ankle: [0.13, ANKLE, 0.0], yaw: 8 },
        legR: { ankle: [-0.13, ANKLE, 0.02], yaw: 8 },
      };
    },
  },
  arWalk: { name: 'arWalk', duration: 1.1, loop: true, speed: 1.4 / 1.1, pose: (u) => armedGait(u, { ...WALK, stride: 1.4 }, bowLow, (s) => relaxedArm(-1, 16 * s)) },
  arJog: { name: 'arJog', duration: JOG_DUR, loop: true, speed: JOG.stride / JOG_DUR, pose: (u) => armedGait(u, JOG, (s) => ({ ...bowLow(s), hand: [0.19, 1.06 + 0.01 * s, 0.26 - 0.06 * s] }), (s) => relaxedArm(-1, 24 * s, 45, 0.55)) },
  arRun: { name: 'arRun', duration: 0.74, loop: true, speed: 2.6 / 0.74, pose: (u) => armedGait(u, { ...RUN, stride: 2.6, lean: 11 }, (s) => ({ ...bowLow(s), hand: [0.18, 1.12, 0.3 - 0.1 * s] }), (s) => relaxedArm(-1, 30 * s, 75, 0.7)) },
  arShoot: {
    name: 'arShoot',
    duration: 2.3,
    loop: true,
    events: [{ name: 'nock', u: 0.16 }, { name: 'release', u: 0.7 }],
    pose: archerShot,
  },
  // pronto para atirar (primeira pessoa a bordo): flecha encaixada, arco erguido à frente sem tensionar
  arReady: {
    name: 'arReady',
    duration: 3.6,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU), side = 0.62;
      return {
        hips: { yaw: -48 * side, y: -0.03 + 0.004 * b },
        spine: { yaw: -22 * side, pitch: 2 + 0.6 * b, roll: 3 * side },
        neck: { yaw: 38 * side },
        head: { yaw: 22 * side, pitch: -2 },
        armL: { hand: [0.09, 1.34 + 0.008 * b, 0.54], pole: [0.6, -0.8, -0.3], curl: 0.92, fingers: [-0.5, 0.2, 1], palm: [-1, 0, -0.2] },
        armR: { hand: [-0.05, 1.33 + 0.008 * b, 0.3], pole: [-1, -0.3, -0.4], curl: 0.8 },
        legL: { ankle: [0.2, ANKLE, 0.12], yaw: 20, pole: [0.3, 0, 1] },
        legR: { ankle: [-0.18, ANKLE, -0.14], yaw: 40, pole: [-0.2, 0, 1] },
      };
    },
  },
  arHit: { name: 'arHit', duration: 0.85, loop: false, pose: (u) => hit(u, bowLow(0), relaxedArm(-1, 3)) },
  arDeath: { name: 'arDeath', duration: 2.0, loop: false, pose: (u) => death(u, relaxedArm(1, 0), relaxedArm(-1, 0)) },
};
