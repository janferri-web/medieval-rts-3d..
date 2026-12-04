import type { ClipDef } from './ClipLibrary';
import { MILITARY_CLIPS, ARCHER_CLIPS, swordArm } from './MilitaryClips';
import type { Pose, V3, ArmPose } from './Pose';
import { keys } from './Pose';

/**
 * Animações do cavaleiro (etapa 5). O avatar é preso à sela: os quadris ficam no assento e as pernas
 * abraçam o cavalo com os pés nos estribos. Os golpes, a defesa, o tiro com arco e as reações
 * reaproveitam o tronco e os braços dos clipes aprovados da infantaria — só a metade inferior muda.
 * Os nomes são os mesmos dos clipes a pé (swIdle, spThrust, arShoot...), de modo que a mesma IA de
 * combate comanda infantaria e cavalaria.
 * Revisão 2: golpes próprios de quem está montado — corte lateral inclinando-se para fora da sela e
 * corte por cima de pé nos estribos (alvos a pé ficam abaixo do cavaleiro), lança apoiada sob o braço
 * na carga (cruza sobre o pescoço do cavalo) e estocada com choque, reação ao golpe com o tranco
 * puxando as rédeas, e tiro com arco para a frente, para os lados e para trás (tiro parto).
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

/** gira uma pose em torno do eixo vertical do cavaleiro (mãos, cotovelos, dedos); quadril e
 * coluna dividem a torção — usado no tiro para os lados e para trás */
const rotY = (v: V3, deg: number): V3 => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};
function turned(p: Pose, deg: number): Pose {
  const arm = (a?: ArmPose): ArmPose | undefined =>
    a && { ...a, hand: a.hand && rotY(a.hand, deg), pole: a.pole && rotY(a.pole, deg), fingers: a.fingers && rotY(a.fingers, deg), palm: a.palm && rotY(a.palm, deg) };
  return {
    ...p,
    hips: { ...p.hips, yaw: (p.hips?.yaw ?? 0) + deg * 0.3 },
    spine: { ...p.spine, yaw: (p.spine?.yaw ?? 0) + deg * 0.7 },
    neck: { ...p.neck, yaw: (p.neck?.yaw ?? 0) * (Math.abs(deg) > 90 ? 0.6 : 1) },
    armL: arm(p.armL),
    armR: arm(p.armR),
  };
}
const shot = (name: string, deg: number): ClipDef => {
  const c = MOUNTED_SRC.arShoot;
  return { ...c, name, pose: (u) => turned(c.pose(u), deg) };
};

const swordReady = (hand: V3 = [-0.28, 1.08, 0.26]): ArmPose => ({ hand, pole: [-0.8, -0.6, -0.3], curl: 0.95, fingers: [0.05, 0.35, 1], palm: [-1, 0, 0] });
/** lança em pé (descansando): só a direita, punho fechado ao lado da coxa, haste vertical com o conto
 * junto ao estribo (encaixe `lance` do Avatar) — a esquerda fica nas rédeas, diante do arção */
const lanceR = (b = 0): ArmPose => swordArm([-0.27, 1.02 + b, 0.2], [0, 1, 0.1], [0.25, 0, 1], [-1, -0.4, -0.3]);
const lanceL = (b = 0): ArmPose => ({ hand: [0.09, 1.06 + b, 0.33], pole: [0.8, -0.6, -0.3], curl: 0.9, fingers: [-0.4, -0.2, 1], palm: [0, -1, 0] });
/** lança em riste: haste apertada sob o braço direito, junto ao quadril; a esquerda guia à frente
 * e a ponta cruza sobre o pescoço do cavalo, levemente para a esquerda (posição de carga) */
const couchR = (b = 0): ArmPose => ({ hand: [-0.17, 0.98 + b, -0.02], pole: [-1, -0.2, -0.6], curl: 0.95 });
const couchL = (b = 0): ArmPose => ({ hand: [0.0, 1.0 + b * 0.5, 0.42], pole: [0.8, -0.6, 0], curl: 0.92 });
/** rédeas curtas na mão esquerda durante um golpe (puxa levemente) */
const reinsPull = (k: number): ArmPose => ({ hand: [0.08, 1.1 + 0.06 * k, 0.34 - 0.06 * k], pole: [0.8, -0.6, -0.3], curl: 0.9 });
const V = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** corte lateral montado: ergue a espada atrás do ombro, inclina-se para fora da sela e corta para
 * baixo e para a frente na altura de um homem a pé, com o tronco acompanhando */
function mountedCutSide(u: number): Pose {
  const hand = keys(u, [
    [0, [-0.28, 1.1, 0.26] as V3],
    [0.32, [-0.36, 1.78, -0.12] as V3],
    [0.5, [-0.74, 0.98, 0.42] as V3],
    [0.64, [-0.56, 0.86, -0.08] as V3],
    [1, [-0.28, 1.1, 0.26] as V3],
  ]);
  const blade = keys(u, [
    [0, [0.05, 0.4, 1] as V3],
    [0.32, [0.15, 0.45, -0.9] as V3],
    [0.5, [-0.45, -0.35, 0.82] as V3],
    [0.64, [-0.2, -0.7, -0.6] as V3],
    [1, [0.05, 0.4, 1] as V3],
  ]);
  const edge: V3 = u < 0.32 ? [0, 1, 0] : [-0.2, -1, 0.5];
  const w = keys(u, [[0, 0], [0.32, 1], [0.5, 0], [1, 0]]);
  const s = keys(u, [[0.3, 0], [0.5, 1], [0.66, 1], [1, 0]]);
  return {
    hips: { pitch: 6 + 4 * s, roll: -10 * s, yaw: -10 * w + 8 * s, y: 0.02 * s },
    spine: { pitch: 4 + 14 * s - 4 * w, roll: -18 * s + 4 * w, yaw: -26 * w + 22 * s },
    neck: { yaw: 16 * w - 24 * s, pitch: 10 * s, roll: 6 * s },
    armL: reinsPull(s),
    armR: swordArm(hand, blade, edge, [-0.7, -0.5, -0.4]),
    ...SEAT,
  };
}
/** corte por cima: levanta-se nos estribos, arqueia o tronco e desce a espada para a frente e para
 * baixo, à direita do pescoço do cavalo */
function mountedCutOver(u: number): Pose {
  const hand = keys(u, [
    [0, [-0.28, 1.1, 0.26] as V3],
    [0.34, [-0.16, 1.98, -0.08] as V3],
    [0.52, [-0.5, 0.96, 0.7] as V3],
    [0.66, [-0.42, 0.78, 0.4] as V3],
    [1, [-0.28, 1.1, 0.26] as V3],
  ]);
  const blade = keys(u, [
    [0, [0.05, 0.4, 1] as V3],
    [0.34, [0.05, 0.2, -1] as V3],
    [0.52, [-0.15, -0.55, 0.82] as V3],
    [0.66, [-0.1, -0.95, 0.2] as V3],
    [1, [0.05, 0.4, 1] as V3],
  ]);
  const edge: V3 = u < 0.34 ? [0, 1, 0.2] : [0, -0.4, 1];
  const w = keys(u, [[0, 0], [0.34, 1], [0.52, 0], [1, 0]]);
  const s = keys(u, [[0.32, 0], [0.52, 1], [0.7, 1], [1, 0]]);
  const up = keys(u, [[0, 0], [0.3, 1], [0.62, 1], [0.85, 0], [1, 0]]);
  return {
    hips: { pitch: 6 + 10 * s - 4 * w, roll: -5 * s, y: 0.09 * up },
    spine: { pitch: 2 - 12 * w + 24 * s, roll: -10 * s, yaw: -8 * w + 6 * s },
    neck: { pitch: 8 * w - 6 * s, yaw: -12 * s },
    armL: reinsPull(s),
    armR: swordArm(hand, blade, edge, [-0.7, -0.4, -0.5]),
    legL: { ...SEAT.legL, pitch: 12 + 10 * up },
    legR: { ...SEAT.legR, pitch: 12 + 10 * up },
  };
}
/** golpe recebido na sela: tranco para trás e para o lado, a mão das rédeas sobe */
function mountedHit(u: number, armR: ArmPose): Pose {
  const k = keys(u, [[0, 0], [0.15, 1], [0.45, 0.6], [1, 0]]);
  return {
    hips: { pitch: 4 - 6 * k, roll: 6 * k, y: 0.02 * k },
    spine: { pitch: 2 - 14 * k, roll: 8 * k, yaw: 10 * k },
    neck: { pitch: 14 * k, roll: -6 * k },
    armL: { hand: [0.1, 1.1 + 0.16 * k, 0.32 - 0.08 * k], pole: [0.8, -0.6, -0.3], curl: 0.9 },
    armR,
    ...SEAT,
  };
}
const bowHold = (b = 0): ArmPose => ({ hand: [0.22, 1.08 + b, 0.3], pole: [1, -0.3, -0.4], curl: 0.92, fingers: [-0.3, 0.2, 1], palm: [-1, 0, 0] });

const MOUNTED_SRC: Record<string, ClipDef> = {
  // ---- genéricos (sem arma)
  idle: { name: 'idle', duration: 4, loop: true, pose: (u) => ride(u, 1, 0.004, 2, reinsL, reinsR) },
  walk: { name: 'walk', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, 4, reinsL, reinsR) },
  // ---- cavalaria leve (espada; IA usa o prefixo "sw")
  swIdle: { name: 'swIdle', duration: 4, loop: true, pose: (u) => ride(u, 1, 0.004, 2, reinsOnly, () => swordReady()) },
  swWalk: { name: 'swWalk', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, 4, reinsOnly, (b) => swordReady([-0.28, 1.08 + b, 0.26])) },
  swRun: { name: 'swRun', duration: 0.72, loop: true, speed: 7.5, pose: (u) => ride(u, 1, 0.03, 14, reinsOnly, (b) => swordReady([-0.3, 1.18 + b, 0.2])) },
  swAttackH: { name: 'swAttackH', duration: 1.3, loop: false, events: [{ name: 'impact', u: 0.5 }], pose: mountedCutSide },
  swAttackV: { name: 'swAttackV', duration: 1.45, loop: false, events: [{ name: 'impact', u: 0.52 }], pose: mountedCutOver },
  swBlock: from(MILITARY_CLIPS, 'swBlock'),
  swHit: { name: 'swHit', duration: 0.8, loop: false, pose: (u) => mountedHit(u, swordReady([-0.3, 1.16, 0.2])) },
  swDraw: from(MILITARY_CLIPS, 'swDraw'),
  swRetreat: { name: 'swRetreat', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, -2, reinsOnly, () => swordReady([-0.26, 1.12, 0.3])) },
  swDeath: { name: 'swDeath', duration: 2.4, loop: false, pose: fall(MILITARY_CLIPS.swDeath) },
  // ---- cavalaria pesada (lança; IA usa o prefixo "sp")
  spIdle: { name: 'spIdle', duration: 4, loop: true, pose: (u) => ride(u, 1, 0.004, 2, lanceL, lanceR) },
  spWalk: { name: 'spWalk', duration: 1.03, loop: true, speed: 1.6, pose: (u) => ride(u, 2, 0.012, 4, lanceL, lanceR) },
  spRun: { name: 'spRun', duration: 0.72, loop: true, speed: 7.5, pose: (u) => ride(u, 1, 0.028, 16, couchL, couchR) },
  spCombat: { name: 'spCombat', duration: 3, loop: true, pose: (u) => ride(u, 1, 0.006, 8, couchL, couchR) },
  /** estocada montada: a haste recua sob o braço, o cavaleiro se projeta e crava a lança para a frente
   * e para baixo; no choque o tronco trava para trás (absorve o impacto) e a lança volta à guarda */
  spThrust: {
    name: 'spThrust',
    duration: 1.2,
    loop: false,
    events: [{ name: 'impact', u: 0.44 }],
    pose: (u) => {
      const pull = keys(u, [[0, 0], [0.28, 1], [0.4, 0], [1, 0]]);
      const k = keys(u, [[0.28, 0], [0.44, 1], [0.6, 1], [1, 0]]);
      const shock = keys(u, [[0.42, 0], [0.48, 1], [0.7, 0.2], [1, 0]]);
      const r0: V3 = [-0.17, 0.98, -0.02], l0: V3 = [0.0, 1.0, 0.42];
      const rh = V(V(r0, [-0.2, 1.04, -0.2], pull), [-0.15, 1.04, 0.2], k);
      const lh = V(V(l0, [0.0, 1.02, 0.28], pull), [0.03, 0.92, 0.5], k);
      return {
        hips: { pitch: 8 + 10 * k - 8 * shock, y: 0.03 * k },
        spine: { pitch: 6 - 6 * pull + 18 * k - 14 * shock, yaw: -10 * pull + 6 * k },
        neck: { pitch: -10 * k + 8 * shock },
        armL: { hand: lh, pole: [0.8, -0.6, 0], curl: 0.92 },
        armR: { hand: rh, pole: [-1, -0.2, -0.6], curl: 0.95 },
        ...SEAT,
      };
    },
  },
  spBlock: from(MILITARY_CLIPS, 'spBlock'),
  spHit: { name: 'spHit', duration: 0.8, loop: false, pose: (u) => mountedHit(u, couchR()) },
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

/** clipes montados (com as variações de tiro para os lados e para trás) */
export const MOUNTED_CLIPS: Record<string, ClipDef> = {
  ...MOUNTED_SRC,
  arShootL: shot('arShootL', 75),
  arShootR: shot('arShootR', -70),
  arShootB: shot('arShootB', 135),
};
