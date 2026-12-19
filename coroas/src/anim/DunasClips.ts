import { ArmPose, Pose, V3, keys } from './Pose';
import { ClipDef, WALK } from './ClipLibrary';
import { G, armedGait, lerpV, stance } from './MilitaryClips';

/**
 * Guardião das Dunas — animações provisórias (prefixo `du`), feitas por poses-chave sobre o
 * esqueleto humanoide genérico. Gestos calmos e contidos: quem faz a ação é a areia
 * (src/lamina/dunas/view.js). Um modelo definitivo pode trocar só este arquivo.
 *
 *  - duIdle / duWalk: braços cruzados, postura ereta, passo curto;
 *  - duGlide: pés juntos, imóvel — a areia é que o leva;
 *  - duShield: a mão direita sobe à frente do peito, palma para fora (a parede se ergue);
 *  - duBlast: mão erguida acima do ombro, palma para o alvo, um empurrão curto a cada par;
 *  - duCoffin: braço estendido, mão aberta; no casulo a palma vira para cima e fecha o punho;
 *  - duTsunami: pés plantados, mãos juntas em selo diante do rosto, depois os braços abrem para a frente;
 *  - duConjure: dois dedos erguidos diante do rosto;
 *  - duSurge (ataque normal): a mão desce ao lado e varre para a frente, a onda pequena sai;
 *  - duCloneStrike (clone): braço recolhido atrás e varrido para a frente.
 * As habilidades longas usam u ∈ [0,1] amostrado pela vista conforme o tempo da simulação.
 * Convenções: +Z frente, +X esquerda do personagem, metros, corpo de 1,80 m.
 */
const TAU = Math.PI * 2;
const ANKLE = 0.075;
const sin = Math.sin;

// braços cruzados sobre o peito
const CROSS_L: V3 = [-0.1, 1.2, 0.21];
const CROSS_R: V3 = [0.1, 1.23, 0.23];
const crossL = (s = 0): ArmPose => ({ hand: [CROSS_L[0], CROSS_L[1] + 0.008 * s, CROSS_L[2]], pole: [1, -0.6, 0.1], curl: 0.55, thumb: 0.4, fingers: [-1, 0, 0], palm: [0, 0, -1] });
const crossR = (s = 0): ArmPose => ({ hand: [CROSS_R[0], CROSS_R[1] + 0.008 * s, CROSS_R[2]], pole: [-1, -0.6, 0.1], curl: 0.55, thumb: 0.4, fingers: [1, 0, 0], palm: [0, 0, -1] });
/** mão direita aberta, dedos para cima, palma virada para a frente (gesto de comando) */
const palmR = (hand: V3, curl = 0.1): ArmPose => ({ hand, pole: [-1, -0.7, -0.2], curl, thumb: 0.2, fingers: [0, 1, 0.15], palm: [0, 0, 1] });

function idle(u: number): Pose {
  const b = sin(u * TAU);
  return {
    hips: { y: -0.01 + 0.004 * b },
    spine: { pitch: -2 + 0.8 * b },
    neck: { pitch: 3 },
    armL: crossL(b),
    armR: crossR(b),
    ...stance(0.14, 0.06, -0.06, 8),
  };
}

const WALK_G: G = { ...WALK, stride: 1.0, lean: 0, armSwing: 0, armElbow: 0, armCurl: 0, bob: 0.02 } as G;
const walk = (u: number) => {
  const p = armedGait(u, WALK_G, crossL, crossR);
  return { ...p, spine: { ...p.spine, pitch: -2, yaw: (p.spine?.yaw ?? 0) * 0.3 } } as Pose;
};

/** deslizando sobre a areia: pés juntos, corpo quieto, leve inclinação */
function glide(u: number): Pose {
  const b = sin(u * TAU);
  return {
    hips: { y: -0.01, pitch: 3 },
    spine: { pitch: 2 + 0.5 * b },
    neck: { pitch: -2 },
    armL: crossL(0),
    armR: crossR(0),
    legL: { ankle: [0.1, ANKLE, 0.04], yaw: 4, pole: [0.2, 0, 1] },
    legR: { ankle: [-0.1, ANKLE, -0.04], yaw: 4, pole: [-0.2, 0, 1] },
  };
}

/** escudo: 0–0,25 a mão sobe; segura; 0,8–1 desce de volta */
function shield(u: number): Pose {
  const k = keys(u, [[0, 0], [0.22, 1], [0.8, 1], [1, 0]]);
  return {
    hips: { y: -0.03 * k },
    spine: { pitch: -2 + 3 * k, yaw: 6 * k },
    neck: { pitch: 2 },
    armL: crossL(0),
    armR: k > 0.05 ? palmR(lerpV(CROSS_R, [-0.12, 1.32, 0.42], k), 0.15) : crossR(0),
    ...stance(0.16, 0.08, -0.08, 10),
  };
}

/** rajada: mão sobe acima do ombro (preparação), três empurrões curtos (pares), volta */
function blast(u: number): Pose {
  const k = keys(u, [[0, 0], [0.4, 1], [0.92, 1], [1, 0.3]]);
  // três empurrões: 0,48 · 0,6 · 0,72 do clipe
  let push = 0;
  for (const c of [0.5, 0.62, 0.74]) push = Math.max(push, keys(u, [[c - 0.04, 0], [c, 1], [c + 0.08, 0]]));
  return {
    hips: { y: -0.04 * k, yaw: 10 * k },
    spine: { pitch: -4 * k + 2 * push, yaw: 12 * k },
    neck: { pitch: -4 * k, yaw: -12 * k },
    armL: { hand: lerpV(CROSS_L, [0.18, 1.08, 0.24], k), pole: [1, -0.5, -0.2], curl: 0.7, thumb: 0.5 },
    armR: palmR(lerpV(CROSS_R, [-0.3, 1.62 + 0.03 * push, 0.38 + 0.12 * push], k), 0.05),
    ...stance(0.18, 0.12, -0.1, 14),
  };
}

/**
 * caixão: 0–0,3 o braço estende (mão aberta, palma para baixo); 0,3–0,6 as mãos de areia correm;
 * 0,6–0,8 casulo (palma para cima, dedos abertos); 0,8–0,86 fecha o punho; volta.
 */
function coffin(u: number): Pose {
  const k = keys(u, [[0, 0], [0.25, 1], [0.92, 1], [1, 0]]);
  const up = keys(u, [[0.6, 0], [0.7, 1], [1, 1]]);
  const fist = keys(u, [[0.8, 0], [0.84, 1], [1, 1]]);
  const hand = lerpV(CROSS_R, [-0.12, 1.36 + 0.06 * up - 0.04 * fist, 0.62 - 0.06 * fist], k);
  return {
    hips: { y: -0.03 * k, yaw: 8 * k },
    spine: { pitch: 2 * k - 3 * fist, yaw: 10 * k },
    neck: { pitch: -2 * k, yaw: -8 * k },
    armL: crossL(0),
    armR: k > 0.05 ? { hand, pole: [-1, -0.4, -0.3], curl: 0.05 + 0.95 * fist, thumb: 0.2 + 0.7 * fist, fingers: lerpV([0, -0.1, 1], [0, 0.2, 1], up), palm: lerpV([0, -1, 0], [0, 1, 0], up) } : crossR(0),
    ...stance(0.18, 0.12, -0.12, 12),
  };
}

/** tsunami: pés plantados, mãos juntas diante do peito (tremendo), os braços abrem para a frente */
function tsunami(u: number): Pose {
  const k = keys(u, [[0, 0], [0.2, 1], [1, 1]]);
  const open = keys(u, [[0.68, 0], [0.8, 1], [0.95, 1], [1, 0.6]]);
  const t = sin(u * TAU * 18) * 0.006 * k * (1 - open);
  // mãos juntas em selo diante do rosto (referência do tsunami)
  const midL: V3 = [0.03, 1.48 + t, 0.3];
  const midR: V3 = [-0.03, 1.48 + t, 0.3];
  return {
    hips: { y: -0.08 * k },
    spine: { pitch: 4 * k + 6 * open },
    neck: { pitch: -2 * k },
    armL: { hand: lerpV(lerpV(CROSS_L, midL, k), [0.42, 1.25, 0.55], open), pole: [1, -0.6, -0.2], curl: 0.1, thumb: 0.3, fingers: lerpV([-0.3, 1, 0.1], [0.3, 0.2, 1], open), palm: lerpV([-1, 0, 0], [0, -0.3, 1], open) },
    armR: { hand: lerpV(lerpV(CROSS_R, midR, k), [-0.42, 1.25, 0.55], open), pole: [-1, -0.6, -0.2], curl: 0.1, thumb: 0.3, fingers: lerpV([0.3, 1, 0.1], [-0.3, 0.2, 1], open), palm: lerpV([1, 0, 0], [0, -0.3, 1], open) },
    ...stance(0.3, 0.16, -0.16, 18),
  };
}

/** ataque normal: a mão desce ao lado, palma para baixo, e varre para a frente (a onda sai) */
function surge(u: number): Pose {
  const k = keys(u, [[0, 0], [0.35, 1], [1, 1]]);
  const go = keys(u, [[0.5, 0], [0.62, 1], [0.9, 1], [1, 0.4]]);
  const hand = lerpV(lerpV(CROSS_R, [-0.42, 0.95, 0.05], k), [-0.18, 1.12, 0.62], go);
  return {
    hips: { y: -0.03 * k - 0.03 * go, yaw: -6 * k + 10 * go },
    spine: { pitch: 2 * k + 5 * go, yaw: -8 * k + 14 * go },
    neck: { yaw: 6 * k - 10 * go },
    armL: crossL(0),
    armR: k > 0.05 ? { hand, pole: [-1, -0.5, -0.3], curl: 0.15, thumb: 0.3, fingers: lerpV([0, -0.3, 1], [0, 0.1, 1], go), palm: [0, -1, 0] } : crossR(0),
    ...stance(0.18, 0.1, -0.1, 12),
  };
}

/** conjurar o clone: dois dedos erguidos diante do rosto */
function conjure(u: number): Pose {
  const k = keys(u, [[0, 0], [0.25, 1], [0.85, 1], [1, 0]]);
  return {
    hips: { y: -0.02 * k },
    spine: { pitch: 2 * k },
    neck: { pitch: 6 * k },
    armL: crossL(0),
    armR: k > 0.05 ? { hand: lerpV(CROSS_R, [-0.02, 1.52, 0.3], k), pole: [-1, -0.6, -0.1], curl: 0.6, thumb: 0.8, fingers: [0, 1, 0], palm: [1, 0, 0] } : crossR(0),
    ...stance(0.14, 0.06, -0.06, 8),
  };
}

/** clone: recolhe o braço atrás (preparação visível) e varre para a frente */
function cloneStrike(u: number): Pose {
  const w = keys(u, [[0, 0], [0.45, 1], [0.5, 0.8], [0.62, 0], [1, 0]]);
  const s = keys(u, [[0.46, 0], [0.62, 1], [0.85, 0.8], [1, 0]]);
  const hand = keys(u, [[0, CROSS_R], [0.45, [-0.6, 1.45, -0.25]], [0.55, [-0.05, 1.2, 0.75]], [0.62, [0.45, 1.0, 0.45]], [1, CROSS_R]] as [number, V3][]) as unknown as V3;
  return {
    hips: { y: -0.06 * w - 0.08 * s, yaw: -24 * w + 22 * s, z: 0.1 * s },
    spine: { pitch: 4 * w + 12 * s, yaw: -32 * w + 36 * s },
    neck: { yaw: 20 * w - 20 * s },
    armL: { hand: lerpV([0.25, 1.0, 0.15], [0.35, 1.05, -0.1], s), pole: [1, -0.4, -0.3], curl: 0.6 },
    armR: { hand, pole: [-1, -0.2, -0.6], curl: 0.3 + 0.4 * s, fingers: [0, 0, 1], palm: [1, 0, 0] },
    legL: { ankle: [0.2, ANKLE, 0.2 + 0.25 * s], yaw: 10, pole: [0.3, 0, 1] },
    legR: { ankle: [-0.22, ANKLE, -0.2], yaw: 20, pole: [-0.3, 0, 1] },
  };
}

const once = (name: string, duration: number, pose: (u: number) => Pose): ClipDef => ({ name, duration, loop: false, pose });

export const DUNAS_CLIPS: Record<string, ClipDef> = {
  duIdle: { name: 'duIdle', duration: 3.2, loop: true, pose: idle },
  duWalk: { name: 'duWalk', duration: 1.1, loop: true, speed: 1.0 / 1.1, pose: walk },
  duGlide: { name: 'duGlide', duration: 2.0, loop: true, pose: glide },
  duShield: once('duShield', 2.5, shield),
  duBlast: once('duBlast', 2.4, blast),
  duCoffin: once('duCoffin', 5.0, coffin),
  duTsunami: once('duTsunami', 3.0, tsunami),
  duConjure: once('duConjure', 1.2, conjure),
  duSurge: once('duSurge', 1.0, surge),
  duCloneStrike: { name: 'duCloneStrike', duration: 1.4, loop: false, events: [{ name: 'impact', u: 0.5 }, { name: 'impactEnd', u: 0.6 }], pose: cloneStrike },
};
