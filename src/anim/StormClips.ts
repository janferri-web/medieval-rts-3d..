import { Pose, V3, keys } from './Pose';
import { ClipDef } from './ClipLibrary';
import { swordArm, shieldArm, stance, lerpV, nrm } from './MilitaryClips';

/**
 * Arco 1 — clipes da Lâmina da Tempestade e da rendição (autorais, procedurais):
 *  - swStorm: com escudo — ergue a espada ao céu, concentra a energia e baixa em guarda;
 *  - swStormH: sem escudo (Tharok) — a mão livre desliza pela face da lâmina da guarda à ponta;
 *  - swStunned: atordoado pelo raio (tremores curtos, joelhos cedendo, braços rígidos);
 *  - swKneel / swKneelIdle: rendição — ajoelha sobre o joelho direito, depõe a espada no chão e baixa a cabeça;
 *  - swKneelRise: levanta-se (aliado), sem a espada.
 */
const sin = Math.sin;
const TAU = Math.PI * 2;
const ANKLE = 0.075;

const swordLow = (): ReturnType<typeof swordArm> => swordArm([-0.24, 0.9, 0.18], [0.05, 0.35, 1], [0, -1, 0]);

function kneelPose(k: number, bow: number, arm: (k: number) => Pose['armR'], armL: Pose['armL']): Pose {
  // k: 0 de pé .. 1 ajoelhado (joelho direito no chão, pé esquerdo à frente)
  return {
    hips: { y: -0.47 * k, z: -0.05 * k, pitch: 4 * k, yaw: 6 * k },
    spine: { pitch: 10 * k + 18 * bow, yaw: -4 * k },
    neck: { pitch: 14 * bow },
    head: { pitch: 18 * bow },
    armL,
    armR: arm(k),
    legL: { ankle: [0.15, ANKLE, 0.06 + 0.36 * k], pole: [0.1, 0.2, 1], pitch: 0 },
    legR: { ankle: [-0.13, ANKLE + 0.05 * k, -0.06 - 0.42 * k], pole: [-0.05, -0.7 * k, 1], pitch: -55 * k, toes: 45 * k },
  };
}

export const STORM_CLIPS: Record<string, ClipDef> = {
  swStorm: {
    name: 'swStorm',
    duration: 1.5,
    loop: false,
    events: [{ name: 'charge', u: 0.12 }, { name: 'ignite', u: 0.72 }],
    pose: (u) => {
      const up = keys(u, [[0, 0], [0.3, 1], [0.72, 1], [1, 0]]);
      const shake = keys(u, [[0.3, 0], [0.5, 1], [0.72, 1], [0.8, 0]]) * sin(u * 140) * 0.012;
      const hand: V3 = lerpV([-0.24, 0.92, 0.18], [-0.16, 1.88 + shake, 0.2], up);
      const blade = nrm(lerpV([0.05, 0.35, 1], [0.05, 1, 0.12], up));
      return {
        hips: { y: -0.06 - 0.04 * up, yaw: 6 * up },
        spine: { pitch: -6 * up, yaw: 10 * up },
        neck: { pitch: -22 * up, yaw: -6 * up },
        armL: shieldArm(lerpV([0.22, 1.05, 0.22], [0.3, 1.0, 0.1], up)),
        armR: swordArm(hand, blade, [0, 0, 1], [-0.9, -0.3, -0.2]),
        ...stance(0.2 + 0.04 * up, 0.12, -0.18, 18),
      };
    },
  },
  swStormH: {
    name: 'swStormH',
    duration: 1.6,
    loop: false,
    events: [{ name: 'charge', u: 0.15 }, { name: 'ignite', u: 0.75 }],
    pose: (u) => {
      // espada vertical diante do rosto; a palma esquerda corre a lâmina de baixo para cima
      const up = keys(u, [[0, 0], [0.25, 1], [0.8, 1], [1, 0]]);
      const slide = keys(u, [[0.25, 0], [0.75, 1]]);
      const hand: V3 = lerpV([-0.24, 0.92, 0.18], [-0.05, 1.25, 0.36], up);
      const blade = nrm(lerpV([0.05, 0.35, 1], [0.02, 1, 0.05], up));
      const along: V3 = [hand[0] + blade[0] * (0.1 + 0.72 * slide), hand[1] + blade[1] * (0.1 + 0.72 * slide), hand[2] + blade[2] * (0.1 + 0.72 * slide)];
      const palmHand: V3 = [along[0] + 0.035, along[1], along[2]];
      return {
        hips: { y: -0.05 - 0.05 * up, yaw: 4 * up },
        spine: { pitch: 2 * up, yaw: 6 * up },
        neck: { pitch: -8 * up - 10 * slide, yaw: -3 * up },
        armL:
          up > 0.2
            ? { hand: lerpV([0.22, 1.0, 0.2], palmHand, Math.min(1, up * 1.4)), pole: [1, -0.4, -0.3], curl: 0.15, fingers: [0, 1, 0.1], palm: [-1, 0, 0] }
            : { hand: [0.22, 0.98, 0.12], pole: [1, -0.4, -0.3], curl: 0.4 },
        armR: swordArm(hand, blade, [-1, 0, 0.2], [-0.9, -0.4, -0.2]),
        ...stance(0.2, 0.14, -0.18, 18),
      };
    },
  },
  swStunned: {
    name: 'swStunned',
    duration: 1.2,
    loop: true,
    pose: (u) => {
      // espasmos irregulares (três frequências) e corpo encolhido
      const j = sin(u * TAU * 9) * 0.6 + sin(u * TAU * 13 + 1) * 0.4;
      const j2 = sin(u * TAU * 7 + 2);
      return {
        hips: { y: -0.12 + 0.015 * j, x: 0.01 * j2, pitch: -4 + 2 * j, roll: 2 * j2 },
        spine: { pitch: 14 + 4 * j, roll: 3 * j2, yaw: 3 * j },
        neck: { pitch: 12 + 6 * j2, yaw: 5 * j },
        head: { roll: 6 * j, pitch: 4 * j2 },
        armL: shieldArm([0.3 + 0.02 * j, 0.95 + 0.03 * j2, 0.12]),
        armR: swordArm([-0.34 - 0.02 * j2, 0.86 + 0.03 * j, 0.08], [0.2, -0.2, 1], [0, -1, 0], [-1, -0.2, -0.4]),
        legL: { ankle: [0.17, ANKLE, 0.1], pole: [0.4, 0, 1], yaw: 10 },
        legR: { ankle: [-0.17, ANKLE, -0.1], pole: [-0.4, 0, 1], yaw: 14 },
      };
    },
  },
  swKneel: {
    name: 'swKneel',
    duration: 3.4,
    loop: false,
    events: [{ name: 'lay', u: 0.78 }],
    pose: (u) => {
      const k = keys(u, [[0, 0], [0.45, 1], [1, 1]]);
      const lay = keys(u, [[0.42, 0], [0.75, 1], [0.86, 1], [1, 0.05]]);
      const bow = keys(u, [[0.6, 0], [1, 1]]);
      // a espada desce e é deitada no chão diante do joelho esquerdo
      return kneelPose(k, bow, (kk) => {
        const hand: V3 = lerpV(lerpV([-0.24, 0.9, 0.18], [-0.2, 0.55, 0.3], kk), [-0.05, 0.12, 0.55], lay);
        const blade = nrm(lerpV([0.05, 0.35, 1], [1, 0.02, 0.15], lay));
        return lay > 0.98 || u > 0.86 ? { hand: lerpV([-0.05, 0.2, 0.5], [-0.2, 0.35, 0.36], keys(u, [[0.86, 0], [1, 1]])), pole: [-1, -0.3, -0.2], curl: 0.4 } : swordArm(hand, blade, [0, -1, 0], [-0.8, -0.2, -0.4]);
      }, { hand: lerpV([0.22, 1.0, 0.2], [0.24, 0.66, 0.34], k), pole: [1, -0.3, -0.2], curl: 0.5 });
    },
  },
  swKneelIdle: {
    name: 'swKneelIdle',
    duration: 4,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU);
      const p = kneelPose(1, 1, () => ({ hand: [-0.2, 0.35 + 0.005 * b, 0.36], pole: [-1, -0.3, -0.2], curl: 0.4 }), { hand: [0.24, 0.66 + 0.006 * b, 0.34], pole: [1, -0.3, -0.2], curl: 0.5 });
      p.spine!.pitch = (p.spine!.pitch ?? 0) + 1.2 * b;
      return p;
    },
  },
  swKneelRise: {
    name: 'swKneelRise',
    duration: 1.8,
    loop: false,
    pose: (u) => {
      const k = 1 - keys(u, [[0, 0], [0.8, 1]]);
      return kneelPose(k, k, () => ({ hand: lerpV([-0.24, 0.9, 0.12], [-0.2, 0.35, 0.36], k), pole: [-1, -0.3, -0.2], curl: 0.5 }), { hand: lerpV([0.22, 1.0, 0.18], [0.24, 0.66, 0.34], k), pole: [1, -0.3, -0.2], curl: 0.5 });
    },
  },
};
void swordLow;
