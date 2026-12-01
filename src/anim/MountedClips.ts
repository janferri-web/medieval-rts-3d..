import type { ClipDef } from './ClipLibrary';
import { MILITARY_CLIPS, ARCHER_CLIPS } from './MilitaryClips';
import type { Pose, V3, ArmPose } from './Pose';
import { keys } from './Pose';

/**
 * Animações do cavaleiro (etapa 5). O avatar é preso à sela: os quadris ficam no assento e as pernas
 * abraçam o cavalo com os pés nos estribos. Os golpes, a defesa, o tiro com arco e as reações
 * reaproveitam o tronco e os braços dos clipes aprovados da infantaria — só a metade inferior muda.
 * Os nomes são os mesmos dos clipes a pé (swIdle, spThrust, arShoot...), de modo que a mesma IA de
 * combate comanda infantaria e cavalaria.
 */
const TAU = Math.PI * 2;
const sin = Math.sin;

/** pernas montadas: joelhos para frente e para fora, pés nos estribos */
const SEAT = {
  legL: { ankle: [0.32, 0.36, 0.1] as V3, pole: [0.55, 0, 1] as V3, pitch: 12, yaw: 14 },
  legR: { ankle: [-0.32, 0.36, 0.1] as V3, pole: [-0.55, 0, 1] as V3, pitch: 12, yaw: 14 },
};
/** rédeas nas duas mãos, à frente do arção */
const reinsL = (b = 0): ArmPose => ({ hand: [0.1, 1.08 + b, 0.36], pole: [0.8, -0.6, -0.3], curl: 0.9 });
const reinsR = (b = 0): ArmPose => ({ hand: [-0.1, 1.08 + b, 0.36], pole: [-0.8, -0.6, -0.3], curl: 0.9 });
/** só a esquerda segura as rédeas (a direita empunha a arma) */
const reinsOnly = (b = 0): ArmPose => ({ hand: [0.04, 1.1 + b, 0.38], pole: [0.8, -0.6, -0.3], curl: 0.9 });

/** troca a metade inferior de uma pose a pé pela posição montada */
function seated(p: Pose, keepYaw = 0.6): Pose {
  const h = p.hips ?? {};
  return {
    ...p,
    hips: { pitch: (h.pitch ?? 0) * 0.4 + 4, yaw: (h.yaw ?? 0) * keepYaw, roll: (h.roll ?? 0) * 0.5, y: 0, x: 0, z: 0 },
    legL: SEAT.legL,
    legR: SEAT.legR,
  };
}
const from = (src: Record<string, ClipDef>, name: string, rename = name, keepYaw = 0.6): ClipDef => {
  const c = src[name];
  return { ...c, name: rename, speed: undefined, pose: (u) => seated(c.pose(u), keepYaw) };
};

/** postura de montaria com o ritmo do cavalo (passo/galope): leve balanço do tronco */
function ride(u: number, beats: number, amp: number, lean: number, armL: (b: number) => ArmPose, armR: (b: number) => ArmPose): Pose {
  const b = sin(u * TAU * beats) * amp;
  return {
    hips: { pitch: 4 + lean, y: 0, roll: sin(u * TAU) * amp * 20 },
    spine: { pitch: 2 + lean * 0.8 - b * 40 },
    neck: { pitch: -lean * 0.6 + b * 30 },
    armL: armL(b * 0.6),
    armR: armR(b * 0.6),
    ...SEAT,
  };
}

/** queda do cavaleiro: tomba do assento e cai ao chão (o jogo desce o avatar da sela até o solo) */
function fall(src: ClipDef) {
  return (u: number): Pose => {
    if (u < 0.3) {
      const k = u / 0.3;
      return { ...seated(src.pose(0)), hips: { pitch: 4 + 20 * k, roll: 25 * k, y: 0 }, spine: { pitch: 10 + 25 * k, roll: 15 * k } };
    }
    return src.pose((u - 0.3) / 0.7);
  };
}

const swordReady = (hand: V3 = [-0.28, 1.08, 0.26]): ArmPose => ({ hand, pole: [-0.8, -0.6, -0.3], curl: 0.95, fingers: [0.05, 0.35, 1], palm: [-1, 0, 0] });
/** lança em riste (sob o braço direito, apontada à frente pela esquerda do pescoço do cavalo) */
const lanceR = (b = 0): ArmPose => ({ hand: [-0.2, 1.02 + b, 0.12], pole: [-1, -0.4, -0.2], curl: 0.94 });
const lanceL = (b = 0): ArmPose => ({ hand: [0.02, 1.1 + b, 0.5], pole: [0.7, -0.7, 0], curl: 0.92 });
const bowHold = (b = 0): ArmPose => ({ hand: [0.22, 1.08 + b, 0.3], pole: [1, -0.3, -0.4], curl: 0.92, fingers: [-0.3, 0.2, 1], palm: [-1, 0, 0] });

export const MOUNTED_CLIPS: Record<string, ClipDef> = {
  // ---- genéricos (sem arma)
  idle: { name: 'idle', duration: 4, loop: true, pose: (u) => ride(u, 1, 0.004, 2, reinsL, reinsR) },
  walk: { name: 'walk', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, 4, reinsL, reinsR) },
  // ---- cavalaria leve (espada; IA usa o prefixo "sw")
  swIdle: { name: 'swIdle', duration: 4, loop: true, pose: (u) => ride(u, 1, 0.004, 2, reinsOnly, () => swordReady()) },
  swWalk: { name: 'swWalk', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, 4, reinsOnly, (b) => swordReady([-0.28, 1.08 + b, 0.26])) },
  swRun: { name: 'swRun', duration: 0.72, loop: true, speed: 7.5, pose: (u) => ride(u, 1, 0.03, 14, reinsOnly, (b) => swordReady([-0.3, 1.18 + b, 0.2])) },
  swAttackH: from(MILITARY_CLIPS, 'swAttackH', 'swAttackH', 0.9),
  swAttackV: from(MILITARY_CLIPS, 'swAttackV', 'swAttackV', 0.9),
  swBlock: from(MILITARY_CLIPS, 'swBlock'),
  swHit: from(MILITARY_CLIPS, 'swHit'),
  swDraw: from(MILITARY_CLIPS, 'swDraw'),
  swRetreat: { name: 'swRetreat', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, -2, reinsOnly, () => swordReady([-0.26, 1.12, 0.3])) },
  swDeath: { name: 'swDeath', duration: 2.4, loop: false, pose: fall(MILITARY_CLIPS.swDeath) },
  // ---- cavalaria pesada (lança; IA usa o prefixo "sp")
  spIdle: { name: 'spIdle', duration: 4, loop: true, pose: (u) => ride(u, 1, 0.004, 2, lanceL, lanceR) },
  spWalk: { name: 'spWalk', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, 4, lanceL, lanceR) },
  spRun: { name: 'spRun', duration: 0.72, loop: true, speed: 7.5, pose: (u) => ride(u, 1, 0.028, 16, lanceL, lanceR) },
  spCombat: { name: 'spCombat', duration: 3, loop: true, pose: (u) => ride(u, 1, 0.006, 8, lanceL, lanceR) },
  /** investida: a lança avança com o peso do corpo no momento do choque */
  spThrust: {
    name: 'spThrust',
    duration: 1.1,
    loop: false,
    events: [{ name: 'impact', u: 0.42 }],
    pose: (u) => {
      const k = keys(u, [[0, 0], [0.3, -0.3], [0.42, 1], [0.6, 1], [1, 0]]);
      return {
        hips: { pitch: 6 + 8 * k, y: 0 },
        spine: { pitch: 6 + 14 * k, yaw: -6 },
        neck: { pitch: -8 * k },
        armL: { hand: [0.02 - 0.02 * k, 1.1, 0.5 + 0.2 * k], pole: [0.7, -0.7, 0], curl: 0.92 },
        armR: { hand: [-0.2, 1.02, 0.12 + 0.36 * k], pole: [-1, -0.4, -0.2], curl: 0.94 },
        ...SEAT,
      };
    },
  },
  spBlock: from(MILITARY_CLIPS, 'spBlock'),
  spHit: from(MILITARY_CLIPS, 'spHit'),
  spRetreat: { name: 'spRetreat', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, -2, lanceL, lanceR) },
  spDeath: { name: 'spDeath', duration: 2.4, loop: false, events: [{ name: 'drop', u: 0.3 }], pose: fall(MILITARY_CLIPS.spDeath) },
  // ---- arqueiro montado (prefixo "ar"): atira girando o tronco, inclusive em movimento
  arIdle: { name: 'arIdle', duration: 4, loop: true, pose: (u) => ride(u, 1, 0.004, 2, bowHold, reinsR) },
  arWalk: { name: 'arWalk', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, 4, bowHold, reinsR) },
  arRun: { name: 'arRun', duration: 0.72, loop: true, speed: 7.5, pose: (u) => ride(u, 1, 0.028, 12, bowHold, reinsR) },
  arShoot: from(ARCHER_CLIPS, 'arShoot', 'arShoot', 1),
  arHit: from(ARCHER_CLIPS, 'arHit'),
  arRetreat: { name: 'arRetreat', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, -2, bowHold, reinsR) },
  arDeath: { name: 'arDeath', duration: 2.4, loop: false, pose: fall(ARCHER_CLIPS.arDeath) },
  /** montar: pé no estribo esquerdo, impulso e perna direita por cima da garupa */
  mount: {
    name: 'mount',
    duration: 1.6,
    loop: false,
    pose: (u) => {
      const k = keys(u, [[0, 0], [0.35, 0.4], [0.7, 1], [1, 1]]);
      const swing = keys(u, [[0.3, 0], [0.6, 1], [0.85, 1], [1, 1]]);
      return {
        hips: { pitch: 18 * (1 - k) + 4 * k, roll: 10 * swing * (1 - k), y: 0 },
        spine: { pitch: 25 * (1 - k) + 2 },
        armL: { hand: [0.12, 1.2 - 0.12 * k, 0.4], pole: [0.8, -0.6, -0.3], curl: 0.9 },
        armR: { hand: [-0.1, 1.15 - 0.08 * k, 0.2 + 0.16 * k], pole: [-0.8, -0.6, -0.3], curl: 0.9 },
        legL: SEAT.legL,
        legR: { ankle: [-0.12 - 0.2 * swing, 0.2 + 0.5 * (swing * (1 - swing) * 4) * (1 - k * 0.5), -0.25 + 0.35 * swing], pole: [-0.55, 0, 1], pitch: 10 },
      };
    },
  },
};
