import { ArmPose, LegPose, Pose, V3, keys } from './Pose';

/**
 * Biblioteca de animações procedurais (autorais). Cada clipe é uma função do tempo
 * normalizado u (0..1) que devolve uma Pose; o ClipBuilder amostra e converte em
 * AnimationClips do three para cada esqueleto.
 */
export interface ClipDef {
  name: string;
  duration: number;
  loop: boolean;
  /** velocidade de deslocamento (m/s) no corpo de referência — para casar passos e movimento */
  speed?: number;
  events?: { name: string; u: number }[];
  pose(u: number): Pose;
}

const TAU = Math.PI * 2;
const ANKLE = 0.075;
const HIPW = 0.1;
const sin = Math.sin;
const cos = Math.cos;

// ------------------------------------------------------------------ braços padrão
export function relaxedArm(side: 1 | -1, swing = 0, elbow = 12, curl = 0.35): ArmPose {
  const a = (swing * Math.PI) / 180;
  const e = ((elbow + Math.max(0, swing) * 0.6) * Math.PI) / 180;
  return {
    upper: [side * 0.13, -cos(a), sin(a)],
    fore: [side * 0.06, -cos(a + e), sin(a + e)],
    curl,
    fingers: [side * 0.02, -cos(a + e * 1.1), sin(a + e * 1.1)],
    palm: [-side, 0, 0.15],
  };
}
const standLegs = (spread = 0.12, turnOut = 8): { legL: LegPose; legR: LegPose } => ({
  legL: { ankle: [spread, ANKLE, 0.0], yaw: turnOut },
  legR: { ankle: [-spread, ANKLE, 0.02], yaw: turnOut },
});

// ------------------------------------------------------------------ locomoção
export interface GaitOpts {
  stride: number; // distância por ciclo (m)
  stance: number; // fração de apoio
  lift: number; // altura do passo
  bob: number;
  lean: number;
  armSwing: number;
  armElbow: number;
  armCurl: number;
  kneeKick?: number;
}

function gaitLeg(p: number, side: 1 | -1, o: GaitOpts): LegPose {
  const S = o.stride;
  const half = S * o.stance * 0.5;
  let z: number, y = ANKLE, pitch = 0, toes = 0;
  if (p < o.stance) {
    const q = p / o.stance;
    z = half - q * 2 * half;
    // contato do calcanhar -> pé plano -> impulso nos dedos
    pitch = q < 0.15 ? keys(q, [[0, 14], [0.15, 0]]) : q > 0.7 ? -keys(q, [[0.7, 0], [1, 26]]) : 0;
    if (q > 0.7) {
      y += keys(q, [[0.7, 0], [1, 0.06]]);
      toes = keys(q, [[0.7, 0], [1, 30]]);
    }
  } else {
    const q = (p - o.stance) / (1 - o.stance);
    z = -half + (0.5 - 0.5 * cos(Math.PI * q)) * 2 * half;
    y += o.lift * sin(Math.PI * Math.min(1, q * 1.1)) + (o.kneeKick ?? 0) * sin(Math.PI * q) * (q < 0.5 ? 1 : 0.3);
    pitch = keys(q, [[0, -26], [0.3, -5], [0.75, 6], [1, 14]]);
  }
  return { ankle: [side * (HIPW * 0.95), y, z], pitch, toes, yaw: 5 };
}

export function gait(u: number, o: GaitOpts, arms?: { L?: ArmPose; R?: ArmPose }): Pose {
  const pL = u % 1;
  const pR = (u + 0.5) % 1;
  const legL = gaitLeg(pL, 1, o);
  const legR = gaitLeg(pR, -1, o);
  const ph = u * TAU;
  // oscilações do tronco: rotação da pelve acompanha a perna em balanço, tórax contrarrotaciona
  const swingL = -cos(ph); // + quando a perna esquerda está à frente
  return {
    hips: {
      y: -o.bob * 0.5 - o.bob * 0.5 * cos(2 * ph),
      x: 0.018 * sin(ph + Math.PI / 2) * 0.8,
      yaw: 5 * swingL,
      roll: 3 * sin(2 * ph) * 0.5,
      pitch: o.lean * 0.4,
    },
    spine: { pitch: o.lean * 0.6 + 1.5 * cos(2 * ph), yaw: -8 * swingL * 0.9 },
    neck: { pitch: -o.lean * 0.3, yaw: 3 * swingL },
    head: { pitch: -o.lean * 0.2 },
    armL: arms?.L ?? relaxedArm(1, -o.armSwing * swingL, o.armElbow, o.armCurl),
    armR: arms?.R ?? relaxedArm(-1, o.armSwing * swingL, o.armElbow, o.armCurl),
    legL,
    legR,
  };
}

export const WALK: GaitOpts = { stride: 1.45, stance: 0.6, lift: 0.1, bob: 0.025, lean: 3, armSwing: 18, armElbow: 14, armCurl: 0.35 };
export const RUN: GaitOpts = { stride: 2.75, stance: 0.36, lift: 0.22, bob: 0.06, lean: 11, armSwing: 32, armElbow: 80, armCurl: 0.75, kneeKick: 0.12 };
const CARRY_WALK: GaitOpts = { ...WALK, stride: 1.25, bob: 0.03, armSwing: 10 };

// ------------------------------------------------------------------ poses de trabalho
/** Mãos em uma reta (cabo da ferramenta): mão direita em `r`, esquerda a `gap` m ao longo de `dir`. */
export function twoHands(r: V3, dir: V3, gap: number): [V3, V3] {
  const l = Math.hypot(dir[0], dir[1], dir[2]);
  return [[r[0] + (dir[0] / l) * gap, r[1] + (dir[1] / l) * gap, r[2] + (dir[2] / l) * gap], r];
}

export const CLIPS: Record<string, ClipDef> = {
  idle: {
    name: 'idle',
    duration: 5,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU * 1.25); // respiração
      const w = sin(u * TAU); // transferência de peso
      const l = standLegs();
      return {
        hips: { x: 0.012 * w, roll: -1.2 * w, y: -0.004 },
        spine: { pitch: 2 + 0.7 * b, roll: 0.8 * w },
        neck: { pitch: -1 - 0.4 * b, yaw: 4 * sin(u * TAU * 0.5) },
        head: { yaw: 3 * sin(u * TAU * 0.5 + 1), pitch: 1 },
        armL: { ...relaxedArm(1, 2, 12, 0.35), shrug: 1.2 * b },
        armR: { ...relaxedArm(-1, 2, 12, 0.35), shrug: 1.2 * b },
        ...l,
      };
    },
  },
  walk: { name: 'walk', duration: 1.1, loop: true, speed: WALK.stride / 1.1, pose: (u) => gait(u, WALK) },
  run: { name: 'run', duration: 0.74, loop: true, speed: RUN.stride / 0.74, pose: (u) => gait(u, RUN) },
  /** caminhada carregando toras sobre o ombro direito */
  carryLog: {
    name: 'carryLog',
    duration: 1.15,
    loop: true,
    speed: CARRY_WALK.stride / 1.15,
    pose: (u) => {
      const p = gait(u, { ...CARRY_WALK, lean: 6 }, {
        R: { hand: [-0.12, 1.58, 0.1], pole: [-0.6, -0.6, 0.2], curl: 0.8, fingers: [0.2, 0.2, 1], palm: [0, -1, 0] },
      });
      p.spine!.roll = -3;
      p.head!.roll = 4;
      return p;
    },
  },
  /** caminhada carregando cesto/balde com as duas mãos */
  carryBasket: {
    name: 'carryBasket',
    duration: 1.15,
    loop: true,
    speed: CARRY_WALK.stride / 1.15,
    pose: (u) => {
      const bob = sin(u * TAU * 2) * 0.012;
      const p = gait(u, { ...CARRY_WALK, lean: -4 }, {
        L: { hand: [0.2, 0.98 + bob, 0.3], pole: [1, -0.5, -0.4], curl: 0.85, fingers: [0, -0.3, 1], palm: [-1, 0, 0] },
        R: { hand: [-0.2, 0.98 + bob, 0.3], pole: [-1, -0.5, -0.4], curl: 0.85, fingers: [0, -0.3, 1], palm: [1, 0, 0] },
      });
      return p;
    },
  },
  idleBasket: {
    name: 'idleBasket',
    duration: 4,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU);
      return {
        spine: { pitch: -3 + 0.6 * b },
        armL: { hand: [0.2, 0.98, 0.3], pole: [1, -0.5, -0.4], curl: 0.85, fingers: [0, -0.3, 1], palm: [-1, 0, 0] },
        armR: { hand: [-0.2, 0.98, 0.3], pole: [-1, -0.5, -0.4], curl: 0.85, fingers: [0, -0.3, 1], palm: [1, 0, 0] },
        ...standLegs(0.13),
      };
    },
  },
  idleLog: {
    name: 'idleLog',
    duration: 4,
    loop: true,
    pose: (u) => ({
      spine: { pitch: 3 + 0.6 * sin(u * TAU), roll: -3 },
      head: { roll: 4 },
      armL: relaxedArm(1, 3),
      armR: { hand: [-0.12, 1.58, 0.1], pole: [-0.6, -0.6, 0.2], curl: 0.8, fingers: [0.2, 0.2, 1], palm: [0, -1, 0] },
      ...standLegs(0.13),
    }),
  },
  /** abaixar-se, pegar com as duas mãos e levantar (cesto, toras) */
  pickup: {
    name: 'pickup',
    duration: 2.1,
    loop: false,
    events: [{ name: 'grab', u: 0.48 }],
    pose: (u) => {
      const down = keys(u, [[0, 0], [0.38, 1], [0.55, 1], [0.92, 0]]);
      const l = standLegs(0.15, 14);
      l.legR.ankle = [-0.15, ANKLE, -0.08];
      const handY = keys(u, [[0, 0.9], [0.38, 0.16], [0.55, 0.16], [0.95, 0.98]]);
      const handZ = keys(u, [[0, 0.25], [0.38, 0.42], [0.55, 0.4], [0.95, 0.3]]);
      const curl = keys(u, [[0, 0.3], [0.42, 0.2], [0.5, 0.85], [1, 0.85]]);
      return {
        hips: { y: -0.48 * down, pitch: 18 * down, z: -0.1 * down },
        spine: { pitch: 2 + 32 * down - 6 * keys(u, [[0.8, 0], [1, 1]]) },
        neck: { pitch: -22 * down },
        head: { pitch: -8 * down },
        armL: { hand: [0.2, handY, handZ], pole: [1, -0.4, -0.5], curl, fingers: [0, -0.4, 1], palm: [-1, 0, 0] },
        armR: { hand: [-0.2, handY, handZ], pole: [-1, -0.4, -0.5], curl, fingers: [0, -0.4, 1], palm: [1, 0, 0] },
        legL: { ...l.legL, pole: [0.35, 0, 1] },
        legR: { ...l.legR, pole: [-0.35, 0, 1] },
      };
    },
  },
  /** abaixar-se e depositar a carga no chão */
  deposit: {
    name: 'deposit',
    duration: 1.9,
    loop: false,
    events: [{ name: 'release', u: 0.5 }],
    pose: (u) => {
      const down = keys(u, [[0, 0], [0.42, 1], [0.58, 1], [0.95, 0]]);
      const l = standLegs(0.15, 14);
      l.legR.ankle = [-0.15, ANKLE, -0.1];
      const handY = keys(u, [[0, 0.98], [0.42, 0.18], [0.58, 0.2], [0.95, 0.95]]);
      const handZ = keys(u, [[0, 0.3], [0.42, 0.45], [0.95, 0.22]]);
      const curl = keys(u, [[0, 0.85], [0.48, 0.85], [0.56, 0.2], [1, 0.3]]);
      const open = keys(u, [[0.5, 0], [0.7, 1]]);
      return {
        hips: { y: -0.46 * down, pitch: 18 * down, z: -0.1 * down },
        spine: { pitch: -3 + 34 * down },
        neck: { pitch: -20 * down },
        armL: { hand: [0.2 + 0.05 * open, handY, handZ], pole: [1, -0.4, -0.5], curl, fingers: [0, -0.4, 1], palm: [-1, 0, 0] },
        armR: { hand: [-0.2 - 0.05 * open, handY, handZ], pole: [-1, -0.4, -0.5], curl, fingers: [0, -0.4, 1], palm: [1, 0, 0] },
        legL: { ...l.legL, pole: [0.35, 0, 1] },
        legR: { ...l.legR, pole: [-0.35, 0, 1] },
      };
    },
  },
  /** soltar toras do ombro na pilha */
  depositLog: {
    name: 'depositLog',
    duration: 1.7,
    loop: false,
    events: [{ name: 'release', u: 0.55 }],
    pose: (u) => {
      const k = keys(u, [[0, 0], [0.45, 1], [0.62, 1], [1, 0]]);
      const l = standLegs(0.15, 10);
      return {
        hips: { y: -0.16 * k, pitch: 8 * k },
        spine: { pitch: 3 + 22 * k, roll: -3 - 10 * k, yaw: -14 * k },
        neck: { pitch: -10 * k },
        armL: relaxedArm(1, 8 * k, 20),
        armR: {
          hand: keys(u, [[0, [-0.12, 1.58, 0.1] as V3], [0.45, [-0.3, 1.2, 0.35] as V3], [0.62, [-0.32, 1.0, 0.3] as V3], [1, [-0.18, 0.95, 0.05] as V3]]),
          pole: [-0.8, -0.4, -0.2],
          curl: keys(u, [[0, 0.8], [0.5, 0.8], [0.62, 0.2], [1, 0.35]]),
        },
        ...l,
      };
    },
  },
  /** corte com machado (golpe diagonal da direita para a esquerda, impacto em u=0.56; tronco a ~0.95 m) */
  chop: {
    name: 'chop',
    duration: 1.35,
    loop: true,
    events: [{ name: 'impact', u: 0.56 }],
    pose: (u) => {
      const ks: [number, [V3, V3]][] = [
        // [mão direita, direção mão direita -> mão esquerda]
        [0.0, [[-0.06, 1.02, 0.4], [-0.05, -0.1, -1]]],
        [0.38, [[-0.3, 1.5, 0.02], [0.35, -0.55, 0.75]]],
        [0.5, [[-0.2, 1.2, 0.3], [0.2, -0.2, -0.3]]],
        [0.56, [[0.02, 1.0, 0.44], [-0.12, -0.04, -1]]],
        [0.68, [[0.12, 0.98, 0.36], [-0.4, -0.05, -0.9]]],
        [1.0, [[-0.06, 1.02, 0.4], [-0.05, -0.1, -1]]],
      ];
      const r = keys(u, ks.map(([t, v]) => [t, v[0]] as [number, V3]));
      const d = keys(u, ks.map(([t, v]) => [t, v[1]] as [number, V3]));
      const [l, rr] = twoHands(r, d, 0.24);
      const wind = keys(u, [[0, 0.1], [0.38, 1], [0.5, 0.35], [0.56, 0], [1, 0.1]]);
      const strike = keys(u, [[0.38, 0], [0.56, 1], [0.7, 0.9], [1, 0.1]]);
      const legs = standLegs(0.17, 12);
      legs.legL.ankle = [0.17, ANKLE, 0.16];
      legs.legR.ankle = [-0.16, ANKLE, -0.14];
      return {
        hips: { yaw: -14 * wind + 8 * strike, x: -0.03 * wind + 0.03 * strike, y: -0.05 - 0.03 * strike, pitch: 5 * strike },
        spine: { yaw: -32 * wind + 18 * strike, pitch: -4 * wind + 12 * strike, roll: -4 * wind + 3 * strike },
        neck: { yaw: 18 * wind - 12 * strike, pitch: -6 * strike },
        head: { yaw: 8 * wind - 6 * strike },
        armL: { hand: l, pole: [0.6, -0.8, -0.3], curl: 0.92, thumb: 0.8 },
        armR: { hand: rr, pole: [-0.8, -0.5, -0.2], curl: 0.92, thumb: 0.8 },
        ...legs,
      };
    },
  },
  /** mineração com picareta: golpe vertical por cima, impacto em u=0.58 (rocha a ~1 m, altura ~0.45 m) */
  mine: {
    name: 'mine',
    duration: 1.55,
    loop: true,
    events: [{ name: 'impact', u: 0.58 }],
    pose: (u) => {
      const ks: [number, [V3, V3]][] = [
        [0.0, [[-0.05, 0.95, 0.36], [0, 0.35, -1]]],
        [0.4, [[-0.08, 1.85, -0.04], [0, -0.6, 0.8]]],
        [0.5, [[-0.06, 1.45, 0.25], [0, -0.1, -1]]],
        [0.58, [[-0.03, 0.88, 0.42], [0, 0.55, -0.84]]],
        [0.75, [[-0.04, 0.9, 0.4], [0, 0.5, -0.86]]],
        [1.0, [[-0.05, 0.95, 0.36], [0, 0.35, -1]]],
      ];
      const r = keys(u, ks.map(([t, v]) => [t, v[0]] as [number, V3]));
      const d = keys(u, ks.map(([t, v]) => [t, v[1]] as [number, V3]));
      const [l, rr] = twoHands(r, d, 0.26);
      const up = keys(u, [[0, 0.1], [0.4, 1], [0.5, 0.6], [0.58, 0], [1, 0.1]]);
      const down = keys(u, [[0.4, 0], [0.58, 1], [0.75, 0.85], [1, 0.1]]);
      const legs = standLegs(0.18, 14);
      legs.legL.ankle = [0.18, ANKLE, 0.18];
      legs.legR.ankle = [-0.16, ANKLE, -0.16];
      return {
        hips: { y: -0.06 - 0.1 * down, pitch: 10 * down - 3 * up, z: -0.03 * down },
        spine: { pitch: -10 * up + 30 * down, yaw: -6 * up + 4 * down },
        neck: { pitch: 4 * up - 18 * down },
        armL: { hand: l, pole: [0.8, -0.6, -0.2], curl: 0.92 },
        armR: { hand: rr, pole: [-0.8, -0.6, -0.2], curl: 0.92 },
        ...legs,
      };
    },
  },
  /** cortar tronco caído em pedaços: golpe descendente de machado sobre a tora no chão */
  buck: {
    name: 'buck',
    duration: 1.25,
    loop: true,
    events: [{ name: 'impact', u: 0.55 }],
    pose: (u) => {
      const ks: [number, [V3, V3]][] = [
        [0.0, [[-0.05, 0.9, 0.34], [0, 0.4, -1]]],
        [0.36, [[-0.12, 1.62, 0.02], [0.05, -0.55, 0.85]]],
        [0.47, [[-0.08, 1.3, 0.25], [0, -0.1, -1]]],
        [0.55, [[-0.03, 0.72, 0.4], [0, 0.72, -0.7]]],
        [0.7, [[-0.04, 0.76, 0.38], [0, 0.65, -0.75]]],
        [1.0, [[-0.05, 0.9, 0.34], [0, 0.4, -1]]],
      ];
      const r = keys(u, ks.map(([t, v]) => [t, v[0]] as [number, V3]));
      const d = keys(u, ks.map(([t, v]) => [t, v[1]] as [number, V3]));
      const [l, rr] = twoHands(r, d, 0.22);
      const up = keys(u, [[0, 0.1], [0.36, 1], [0.47, 0.5], [0.55, 0], [1, 0.1]]);
      const down = keys(u, [[0.36, 0], [0.55, 1], [0.72, 0.8], [1, 0.1]]);
      const legs = standLegs(0.2, 16);
      legs.legL.ankle = [0.2, ANKLE, 0.1];
      legs.legR.ankle = [-0.18, ANKLE, -0.12];
      return {
        hips: { y: -0.1 - 0.14 * down, pitch: 12 * down, z: -0.05 * down, yaw: -6 * up },
        spine: { pitch: -4 * up + 34 * down, yaw: -10 * up + 6 * down },
        neck: { pitch: 2 * up - 20 * down },
        armL: { hand: l, pole: [0.8, -0.6, -0.2], curl: 0.92 },
        armR: { hand: rr, pole: [-0.8, -0.6, -0.2], curl: 0.92 },
        legL: { ...legs.legL, pole: [0.3, 0, 1] },
        legR: { ...legs.legR, pole: [-0.3, 0, 1] },
      };
    },
  },
  /** escavar argila com pá: crava, alavanca, levanta e despeja à direita */
  dig: {
    name: 'dig',
    duration: 2.2,
    loop: true,
    events: [{ name: 'impact', u: 0.22 }, { name: 'scoop', u: 0.45 }, { name: 'toss', u: 0.8 }],
    pose: (u) => {
      const push = keys(u, [[0, 0], [0.22, 1], [0.32, 1], [0.45, 0.6], [0.6, 0], [1, 0]]);
      const lever = keys(u, [[0.25, 0], [0.45, 1], [0.6, 0.4], [1, 0]]);
      const toss = keys(u, [[0.5, 0], [0.75, 1], [0.85, 1], [1, 0]]);
      // mão direita mais baixa (perto da lâmina), esquerda no punho superior do cabo
      const rHand: V3 = [-0.08 - 0.12 * toss, 0.78 - 0.18 * push + 0.12 * lever + 0.25 * toss, 0.42 + 0.06 * push - 0.06 * lever - 0.1 * toss];
      const dir: V3 = [0.05 + 0.25 * toss, 0.62 - 0.3 * lever, -0.55 - 0.25 * push + 0.3 * lever + 0.2 * toss];
      const [l, r] = twoHands(rHand, dir, 0.42);
      const legs = standLegs(0.17, 12);
      legs.legL.ankle = [0.15, ANKLE, 0.2];
      legs.legR.ankle = [-0.17, ANKLE, -0.12];
      return {
        hips: { y: -0.08 - 0.12 * push - 0.05 * lever, pitch: 12 * push + 6 * lever, yaw: -12 * toss },
        spine: { pitch: 8 + 22 * push + 10 * lever - 6 * toss, yaw: -28 * toss, roll: -6 * toss },
        neck: { pitch: -14 * push, yaw: 14 * toss },
        armL: { hand: l, pole: [0.7, -0.5, -0.4], curl: 0.9 },
        armR: { hand: r, pole: [-0.8, -0.6, -0.1], curl: 0.9 },
        ...legs,
      };
    },
  },
  /** agachado: recolhe minério do chão e põe no cesto (à esquerda) */
  gather: {
    name: 'gather',
    duration: 1.8,
    loop: true,
    events: [{ name: 'grab', u: 0.32 }, { name: 'drop', u: 0.7 }],
    pose: (u) => {
      const reach = keys(u, [[0, 0], [0.32, 1], [0.45, 0.6], [0.7, 0], [1, 0]]);
      const toB = keys(u, [[0.35, 0], [0.7, 1], [0.85, 1], [1, 0]]);
      const l = standLegs(0.2, 20);
      return {
        hips: { y: -0.5, pitch: 22, z: -0.12 },
        spine: { pitch: 28 + 8 * reach, yaw: 14 * toB - 6 * reach },
        neck: { pitch: -24, yaw: 10 * toB },
        armL: { hand: [0.28, 0.42, 0.32], pole: [1, 0, 0.2], curl: 0.5 },
        armR: {
          hand: [-0.12 + 0.36 * toB, 0.12 + 0.28 * toB - 0.05 * reach, 0.52 - 0.12 * toB],
          pole: [-1, -0.2, -0.3],
          curl: keys(u, [[0, 0.3], [0.3, 0.3], [0.36, 0.9], [0.68, 0.9], [0.74, 0.2], [1, 0.3]]),
        },
        legL: { ...l.legL, pole: [0.5, 0, 1] },
        legR: { ...l.legR, pole: [-0.5, 0, 1] },
      };
    },
  },
  /** abaixar-se (pose mantida) */
  crouch: {
    name: 'crouch',
    duration: 3,
    loop: true,
    pose: (u) => {
      const l = standLegs(0.2, 20);
      return {
        hips: { y: -0.5, pitch: 20, z: -0.12 },
        spine: { pitch: 22 + 1 * sin(u * TAU) },
        neck: { pitch: -18 },
        armL: { upper: [0.2, -0.6, 0.6], fore: [0.05, -0.3, 1], curl: 0.4 },
        armR: { upper: [-0.2, -0.6, 0.6], fore: [-0.05, -0.3, 1], curl: 0.4 },
        legL: { ...l.legL, pole: [0.5, 0, 1] },
        legR: { ...l.legR, pole: [-0.5, 0, 1] },
      };
    },
  },
  /** empunhar ferramenta (tirar do cinto) */
  equip: {
    name: 'equip',
    duration: 0.9,
    loop: false,
    events: [{ name: 'take', u: 0.45 }],
    pose: (u) => {
      const k = keys(u, [[0, 0], [0.45, 1], [1, 0]]);
      return {
        spine: { pitch: 4 + 8 * k, yaw: -10 * k },
        neck: { pitch: -8 * k, yaw: -10 * k },
        armL: relaxedArm(1, 3),
        armR: { hand: keys(u, [[0, [-0.22, 0.85, 0.08] as V3], [0.45, [-0.2, 0.95, -0.12] as V3], [1, [-0.2, 1.0, 0.3] as V3]]), pole: [-1, -0.5, -0.3], curl: keys(u, [[0.3, 0.3], [0.45, 0.9]]) },
        ...standLegs(),
      };
    },
  },
};
