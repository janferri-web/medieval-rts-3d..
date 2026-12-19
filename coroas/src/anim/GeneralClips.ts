import { ArmPose, LegPose, Pose, V3, keys } from './Pose';
import { ClipDef, WALK, RUN } from './ClipLibrary';
import { G, gaitLeg, armedGait, swordArm, lerpV, nrm } from './MilitaryClips';

/**
 * General Silencioso — clipes do mestre do saque (prefixo `gn`), poses-chave sobre o esqueleto
 * genérico. Separados da lógica (src/lamina/general/brain.js) e da espada/bainha
 * (src/lamina/general/katana.js).
 *
 * Do material de referência (anime e jogos de luta ninja, com nome e golpes próprios):
 *  - de pé, calmo, a mão esquerda na boca da bainha (polegar na guarda) e a direita pousada no cabo;
 *  - postura de saque: base baixa e larga, pé direito à frente, tronco inclinado, olhar fixo
 *    (gnStance); o saque sai de baixo, da cintura, num corte horizontal (gnDraw);
 *  - cortes curtos e secos a uma ou duas mãos (gnBack, gnRise, gnDown, gnThrust) e a volta à
 *    bainha com a sacudida da lâmina (gnSheath: o "clique" no fim);
 *  - o saque que atravessa: agacha fundo (gnIaiWind), passa num risco (gnIaiDash) e fica parado de
 *    costas com a lâmina estendida (gnZanshin) antes de guardá-la;
 *  - aparo curto com a lâmina na vertical (gnDeflect); saltos altos e encolhidos (gnLeap,
 *    gnBackflip); ao levar golpes recua deslizando com a mão no cabo (gnHurt), apoia um joelho no
 *    chão quando a postura quebra (gnBroken) e morre ajoelhado (gnDeath).
 * Convenções: +Z frente, +X esquerda do personagem, metros, corpo de 1,80 m. Mão direita no cabo.
 * Eventos `impact` / `impactEnd`: início e fim da janela ativa (a vista alinha à simulação).
 */
const TAU = Math.PI * 2;
const ANKLE = 0.075;
const sin = Math.sin;
const cos = Math.cos;
const D2R = Math.PI / 180;
const kv = (u: number, k: [number, V3][]): V3 => keys(u, k) as unknown as V3;

// espada guardada: a mão no cabo (que sai da bainha na cintura esquerda, apontando para a frente)
export const GN_HILT: V3 = [0.135, 1.06, 0.255];
/** direção da lâmina guardada (da mão para dentro da bainha) */
export const GN_SAYA: V3 = nrm([0.32, -0.26, -0.91]);
/** guarda com a espada fora: a duas mãos, à frente do corpo, ponta na altura dos olhos */
const READY_H: V3 = [-0.04, 1.08, 0.4];
const READY_B: V3 = nrm([0.02, 0.6, 0.8]);

/** mão esquerda segurando a boca da bainha (polegar na guarda) */
const sayaL = (dy = 0, dz = 0, dx = 0): ArmPose => ({ hand: [0.17 + dx, 1.0 + dy, 0.075 + dz], pole: [1, -0.5, -0.3], curl: 0.85, thumb: 0.2, fingers: [-0.3, -0.2, 1], palm: [-1, 0, 0] });
/** mão direita no cabo guardado */
const hiltR = (o: V3 = [0, 0, 0]): ArmPose => ({ hand: [GN_HILT[0] + o[0], GN_HILT[1] + o[1], GN_HILT[2] + o[2]], pole: [-1, -0.6, -0.2], curl: 0.8, thumb: 0.7, fingers: [0.4, -0.3, 0.85], palm: [0, -1, 0] });
/** segunda mão no cabo longo, abaixo da direita */
function twoHand(handR: V3, blade: V3): ArmPose {
  const b = nrm(blade);
  return { hand: [handR[0] - b[0] * 0.13 + 0.01, handR[1] - b[1] * 0.13, handR[2] - b[2] * 0.13], pole: [1, -0.5, -0.4], curl: 0.92, thumb: 0.9 };
}
const chopEdge = (b: V3): V3 => [0, -b[2], b[1]];
/** fio no corte horizontal: dir = +1 da esquerda para a direita dele */
const flatEdge = (b: V3, dir: 1 | -1): V3 => [-dir * b[2], 0.05, dir * b[0]];

function legs(front: number, back: number, width = 0.2, rightFwd = true, bend = 0): { legL: LegPose; legR: LegPose } {
  // pé direito à frente (base do saque) ou base comum
  return {
    legL: { ankle: [width * 0.9, ANKLE, rightFwd ? back : front], yaw: rightFwd ? 28 : 10, pole: [0.3, 0, 1], pitch: rightFwd ? -6 * bend : 0 },
    legR: { ankle: [-width, ANKLE, rightFwd ? front : back], yaw: rightFwd ? 6 : 24, pole: [-0.3, 0, 1], pitch: rightFwd ? 0 : -6 * bend },
  };
}

// ------------------------------------------------------------------------------- de pé e postura
function idle(u: number): Pose {
  const b = sin(u * TAU);
  return {
    hips: { y: -0.05 + 0.006 * b, yaw: 6 },
    spine: { pitch: 4 + 1 * b, yaw: 4 },
    neck: { pitch: 2, yaw: -6 },
    armL: sayaL(0.004 * b),
    armR: hiltR([0, 0.004 * b, 0]),
    ...legs(0.14, -0.12, 0.17, true),
  };
}

/** entrada: de pé, olhos baixos (cabeça inclinada), mãos na bainha e no cabo, respira devagar */
function intro(u: number): Pose {
  const b = sin(u * TAU);
  return {
    hips: { y: -0.02 + 0.005 * b },
    spine: { pitch: 2 + 1.5 * b },
    neck: { pitch: 16 },
    head: { pitch: 10 },
    armL: sayaL(0.003 * b),
    armR: hiltR([0.01, 0.003 * b, -0.02]),
    ...legs(0.06, -0.06, 0.15, false),
  };
}

/** postura de saque: baixo, pé direito à frente, tronco inclinado, mão no cabo (respira) */
function stancePose(k: number, b = 0): Pose {
  return {
    hips: { y: -0.05 - 0.24 * k + 0.006 * b, yaw: 22 * k, pitch: 10 * k, z: -0.04 * k },
    spine: { pitch: 4 + 16 * k + 1.2 * b, yaw: -10 * k },
    neck: { pitch: -14 * k, yaw: -14 * k },
    head: { pitch: -6 * k },
    armL: sayaL(-0.25 * k, -0.12 * k, 0.09 * k),
    armR: hiltR([0.06 * k, -0.22 * k, -0.1 * k]),
    ...legs(0.14 + 0.24 * k, -0.12 - 0.22 * k, 0.17 + 0.07 * k, true, k),
  };
}
const stance = (u: number) => stancePose(1, sin(u * TAU));

// ------------------------------------------------------------------------------- golpes
type Body = { hipYaw: number; spineYaw: number; pitch: number; drop: number; step: number };
function body(b: Body, extra: Partial<Pose>): Pose {
  return {
    hips: { y: -0.07 - b.drop, yaw: b.hipYaw, pitch: b.pitch * 0.35, z: 0.1 * b.step },
    spine: { pitch: 6 + b.pitch, yaw: b.spineYaw },
    neck: { yaw: -b.spineYaw * 0.7 - b.hipYaw * 0.5, pitch: -b.pitch * 0.5 },
    legR: { ankle: [-0.22, ANKLE, 0.2 + 0.36 * b.step], yaw: 6, pole: [-0.3, 0, 1] },
    legL: { ankle: [0.24, ANKLE, -0.24 - 0.12 * b.step], yaw: 28, pole: [0.35, 0, 1], pitch: -10 * b.step, toes: 18 * b.step },
    ...extra,
  } as Pose;
}

/** saque horizontal: a lâmina sai da cintura e corta da esquerda para a direita dele */
function draw(u: number): Pose {
  const T: [number, V3][] = [[0, [GN_HILT[0] + 0.02, GN_HILT[1] - 0.18, GN_HILT[2] + 0.1]], [0.3, [-0.02, 0.98, 0.6]], [0.42, [0.12, 1.06, 0.62]], [0.48, [-0.08, 1.1, 0.7]], [0.55, [-0.44, 1.12, 0.48]], [0.72, [-0.58, 1.16, 0.14]], [1, READY_H]];
  const B: [number, V3][] = [[0, GN_SAYA], [0.3, GN_SAYA], [0.42, [0.75, 0.02, 0.66]], [0.48, [0, 0.02, 1]], [0.55, [-0.9, 0.05, 0.42]], [0.72, [-0.8, 0.14, -0.55]], [1, READY_B]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 1], [0.3, 0.7], [0.45, 0], [1, 0]]);
  const s = keys(u, [[0.36, 0], [0.56, 1], [0.8, 0.9], [1, 0]]);
  const two = keys(u, [[0.78, 0], [0.95, 1]]);
  const armL: ArmPose = two > 0.5 ? twoHand(hand, blade) : { ...sayaL(-0.12 * w, 0.04), hand: lerpV([0.17, 0.83, 0.21], [0.28, 0.9, -0.05], s) };
  return body(
    { hipYaw: 22 * w - 26 * s, spineYaw: -10 * w - 30 * s + 18 * w, pitch: 18 * w + 8 * s, drop: 0.22 * w + 0.12 * s, step: keys(u, [[0.25, 0], [0.5, 1], [1, 0.6]]) },
    { armL, armR: swordArm(hand, blade, u < 0.36 ? [0, 1, 0] : flatEdge(blade, -1), [-0.8, -0.6, -0.2]) },
  );
}

/** revés: da direita para a esquerda, braço estendido (volta do saque) */
function back(u: number): Pose {
  const T: [number, V3][] = [[0, READY_H], [0.36, [-0.42, 1.3, 0.08]], [0.42, [-0.44, 1.12, 0.42]], [0.48, [-0.02, 1.1, 0.68]], [0.55, [0.4, 1.1, 0.44]], [0.72, [0.44, 1.16, 0.14]], [1, READY_H]];
  const B: [number, V3][] = [[0, READY_B], [0.36, [-0.75, 0.35, -0.55]], [0.42, [-0.92, 0.02, 0.4]], [0.48, [0, 0.02, 1]], [0.55, [0.92, 0.04, 0.38]], [0.72, [0.75, 0.15, -0.6]], [1, READY_B]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0], [0.36, 1], [0.44, 0.6], [0.52, 0], [1, 0]]);
  const s = keys(u, [[0.42, 0], [0.56, 1], [0.78, 0.9], [1, 0]]);
  const one = keys(u, [[0.12, 0], [0.3, 1], [0.8, 1], [0.95, 0]]);
  const armL: ArmPose = one > 0.5 ? { hand: lerpV([0.24, 1.0, 0.16], [0.36, 1.05, -0.1], s), pole: [1, -0.3, -0.4], curl: 0.6 } : twoHand(hand, blade);
  return body(
    { hipYaw: -24 * w + 26 * s, spineYaw: -36 * w + 40 * s, pitch: 6 * w + 10 * s, drop: 0.08 * w + 0.12 * s, step: keys(u, [[0.3, 0.2], [0.55, 0.9], [1, 0.4]]) },
    { armL, armR: swordArm(hand, blade, u < 0.4 ? [0, 0.9, 0.4] : flatEdge(blade, 1), [-0.8, -0.6, -0.4]) },
  );
}

/** corte ascendente: de baixo à esquerda para cima à direita, a duas mãos */
function rise(u: number): Pose {
  const T: [number, V3][] = [[0, READY_H], [0.38, [0.28, 0.72, 0.36]], [0.45, [0.18, 0.86, 0.58]], [0.52, [-0.24, 1.38, 0.52]], [0.7, [-0.34, 1.6, 0.24]], [1, READY_H]];
  const B: [number, V3][] = [[0, READY_B], [0.38, [0.45, -0.5, 0.74]], [0.45, [0.5, -0.2, 0.84]], [0.52, [-0.45, 0.6, 0.66]], [0.7, [-0.4, 0.85, -0.2]], [1, READY_B]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0], [0.38, 1], [0.46, 0.5], [0.54, 0], [1, 0]]);
  const s = keys(u, [[0.44, 0], [0.56, 1], [0.8, 0.8], [1, 0]]);
  return body(
    { hipYaw: 20 * w - 18 * s, spineYaw: 26 * w - 28 * s, pitch: 26 * w - 10 * s, drop: 0.2 * w - 0.02 * s, step: keys(u, [[0.25, 0], [0.5, 1], [1, 0.4]]) },
    { armL: twoHand(hand, blade), armR: swordArm(hand, blade, [-0.3, 1, 0.2], [-0.8, -0.6, -0.2]) },
  );
}

/** golpe de cima: ergue a duas mãos sobre a cabeça e desce reto, num passo fundo */
function down(u: number): Pose {
  const T: [number, V3][] = [[0, READY_H], [0.4, [-0.05, 1.92, 0.08]], [0.48, [0, 1.56, 0.5]], [0.56, [0, 0.96, 0.64]], [0.8, [0, 0.92, 0.62]], [1, READY_H]];
  const B: [number, V3][] = [[0, READY_B], [0.4, [0, 0.35, -0.94]], [0.48, [0, 0.75, 0.66]], [0.56, [0, -0.45, 0.89]], [0.8, [0, -0.42, 0.9]], [1, READY_B]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0], [0.4, 1], [0.48, 0.6], [0.54, 0], [1, 0]]);
  const s = keys(u, [[0.46, 0], [0.56, 1], [0.82, 1], [1, 0]]);
  return body(
    { hipYaw: 0, spineYaw: 4 * w, pitch: -12 * w + 30 * s, drop: -0.02 * w + 0.24 * s, step: keys(u, [[0.3, 0], [0.56, 1], [0.86, 1], [1, 0.3]]) },
    { armL: twoHand(hand, blade), armR: swordArm(hand, blade, u > 0.44 ? chopEdge(blade) : [0, 0, 1], [-0.8, -0.4, -0.5]) },
  );
}

/** estocada a duas mãos com o corpo todo (passo longo) */
function thrust(u: number): Pose {
  const T: [number, V3][] = [[0, READY_H], [0.45, [-0.2, 1.12, -0.02]], [0.5, [-0.06, 1.18, 0.5]], [0.58, [0, 1.2, 0.86]], [0.8, [0, 1.2, 0.84]], [1, READY_H]];
  const B: [number, V3][] = [[0, READY_B], [0.45, [0.05, 0.06, 1]], [0.5, [0.02, 0.03, 1]], [0.58, [0, 0.02, 1]], [0.8, [0, 0.02, 1]], [1, READY_B]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0], [0.45, 1], [0.5, 0.4], [0.56, 0], [1, 0]]);
  const s = keys(u, [[0.48, 0], [0.58, 1], [0.84, 1], [1, 0]]);
  return body(
    { hipYaw: -14 * w, spineYaw: -16 * w, pitch: 4 * w + 18 * s, drop: 0.14 * w + 0.22 * s, step: keys(u, [[0.42, 0], [0.58, 1.4], [0.86, 1.4], [1, 0.4]]) },
    { armL: twoHand(hand, blade), armR: swordArm(hand, blade, [-1, 0, 0], [-0.8, -0.6, -0.3]) },
  );
}

/** volta à bainha: sacode a lâmina (para baixo e à direita) e a guarda devagar; clique no fim (0,8) */
export const GN_SHEATH_ALIGN = 0.42;
function sheath(u: number): Pose {
  const T: [number, V3][] = [[0, READY_H], [0.22, [-0.5, 0.98, 0.44]], [0.42, [-0.16, 1.06, 0.7]], [0.8, GN_HILT], [1, GN_HILT]];
  const B: [number, V3][] = [[0, READY_B], [0.22, [-0.55, -0.35, 0.75]], [0.42, GN_SAYA], [1, GN_SAYA]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const f = keys(u, [[0.1, 0], [0.22, 1], [0.4, 0]]);
  const two = keys(u, [[0, 1], [0.12, 0]]);
  const armL: ArmPose = two > 0.5 ? twoHand(hand, blade) : sayaL(0, 0.03 * keys(u, [[0.4, 0], [0.7, 1], [1, 0]]));
  return {
    hips: { y: -0.07 - 0.05 * f, yaw: -8 * f + 6 * keys(u, [[0.4, 0], [1, 1]]) },
    spine: { pitch: 6 + 6 * f, yaw: -14 * f + 4 * keys(u, [[0.4, 0], [1, 1]]) },
    neck: { pitch: 4, yaw: 8 * f - 4 },
    armL,
    armR: swordArm(hand, blade, u < 0.4 ? [-0.3, -0.2, -1] : [0, 1, 0], [-0.9, -0.5, -0.2]),
    ...legs(0.16, -0.14, 0.18, true),
  };
}

/** saque relâmpago: preparação — agachado fundo, quase ajoelhado, a mão no cabo */
function iaiWind(u: number): Pose {
  const k = keys(u, [[0, 0.6], [0.5, 1], [1, 1]]);
  const tr = sin(u * TAU * 9) * 0.004 * keys(u, [[0.6, 0], [0.9, 1]]);
  const p = stancePose(1);
  p.hips = { ...p.hips, y: -0.29 - 0.08 * k + tr, pitch: 16 * k };
  p.spine = { pitch: 26 * k, yaw: -14 * k };
  p.neck = { pitch: -24 * k, yaw: -10 };
  p.armR = hiltR([0.03, -0.3 * k, 0.12]);
  p.armL = sayaL(-0.28 * k, 0.08);
  p.legR = { ankle: [-0.2, ANKLE, 0.44], yaw: 6, pole: [-0.3, 0, 1] };
  p.legL = { ankle: [0.24, ANKLE, -0.42], yaw: 30, pole: [0.35, 0, 1], pitch: -18, toes: 28 };
  return p;
}

/** a travessia: corpo baixo em disparada, a lâmina já fora, estendida para trás à direita */
function iaiDash(u: number): Pose {
  const g: G = { ...RUN, stride: 3.2, lift: 0.18, lean: 30 } as G;
  const hand: V3 = [-0.56, 0.98, -0.12];
  const blade = nrm([-0.82, 0.02, -0.56]);
  return {
    hips: { y: -0.22, pitch: 22, yaw: -18 },
    spine: { pitch: 26, yaw: -20 },
    neck: { pitch: -30, yaw: 16 },
    armL: { hand: [0.3, 0.86, -0.1], pole: [1, -0.4, -0.3], curl: 0.85 },
    armR: swordArm(hand, blade, [0, 0, -1], [-0.8, -0.3, -0.4]),
    legL: gaitLeg((u + 0.0) % 1, 1, g),
    legR: gaitLeg((u + 0.5) % 1, -1, g),
  };
}

/** resíduo do corte: parado de costas, a lâmina baixa e estendida ao lado, o olhar à frente */
function zanshin(u: number): Pose {
  const b = sin(u * TAU) * 0.004;
  return {
    hips: { y: -0.16 + b, yaw: -16, pitch: 8 },
    spine: { pitch: 10, yaw: -14 },
    neck: { pitch: -6, yaw: 10 },
    armL: { hand: [0.3, 0.88, 0.0], pole: [1, -0.4, -0.3], curl: 0.85 },
    armR: swordArm([-0.62, 1.04, 0.22], nrm([-0.68, -0.32, 0.66]), [0, -1, 0.2], [-0.8, -0.5, -0.2]),
    legR: { ankle: [-0.2, ANKLE, 0.36], yaw: 8, pole: [-0.3, 0, 1] },
    legL: { ankle: [0.26, ANKLE, -0.34], yaw: 30, pole: [0.35, 0, 1], pitch: -14, toes: 24 },
  };
}

/** corte à distância: carrega no saque (agachado) e solta um corte horizontal largo, com avanço */
function flash(u: number): Pose {
  // u 0..0,48 = preparação (agacha); 0,48 = saque; resto = o braço aberto depois do corte
  const T: [number, V3][] = [[0, [GN_HILT[0], GN_HILT[1] - 0.16, GN_HILT[2] + 0.08]], [0.4, [GN_HILT[0] + 0.03, GN_HILT[1] - 0.3, GN_HILT[2] + 0.12]], [0.46, [0.16, 1.0, 0.6]], [0.52, [-0.14, 1.16, 0.76]], [0.6, [-0.62, 1.2, 0.36]], [0.85, [-0.66, 1.22, 0.24]], [1, [-0.6, 1.2, 0.26]]];
  const B: [number, V3][] = [[0, GN_SAYA], [0.42, GN_SAYA], [0.47, [0.8, 0.05, 0.6]], [0.52, [0, 0.05, 1]], [0.6, [-0.95, 0.1, 0.3]], [0.85, [-0.9, 0.18, -0.2]], [1, [-0.88, 0.2, -0.25]]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  const w = keys(u, [[0, 0.6], [0.4, 1], [0.48, 0], [1, 0]]);
  const s = keys(u, [[0.44, 0], [0.6, 1], [1, 0.9]]);
  return body(
    { hipYaw: 26 * w - 30 * s, spineYaw: -12 * w - 34 * s, pitch: 22 * w + 6 * s, drop: 0.3 * w + 0.16 * s, step: keys(u, [[0.42, 0], [0.56, 1.2], [1, 1.1]]) },
    { armL: { ...sayaL(-0.25 * w, 0.06), hand: lerpV([0.17, 0.72, 0.23], [0.34, 0.95, -0.12], s) }, armR: swordArm(hand, blade, u < 0.44 ? [0, 1, 0] : flatEdge(blade, -1), [-0.8, -0.6, -0.2]) },
  );
}

/** salto do general: encolhido no ar, a espada sai e sobe a duas mãos; o corte desce no pouso (u=1) */
function leap(u: number): Pose {
  const tuck = keys(u, [[0, 0.3], [0.25, 1], [0.75, 0.9], [1, 0.2]]);
  const T: [number, V3][] = [[0, GN_HILT], [0.15, [0.02, 1.2, 0.5]], [0.5, [-0.08, 1.92, 0.04]], [0.86, [-0.04, 1.86, 0.1]], [1, [0, 1.2, 0.66]]];
  const B: [number, V3][] = [[0, GN_SAYA], [0.15, [0.3, 0.7, 0.65]], [0.5, [0.05, 0.3, -0.95]], [0.86, [0, 0.45, -0.89]], [1, [0, -0.2, 0.98]]];
  const hand = kv(u, T), blade = nrm(kv(u, B));
  return {
    hips: { y: -0.1 - 0.1 * tuck, pitch: 10 * tuck },
    spine: { pitch: 4 + 12 * tuck - 10 * keys(u, [[0.4, 0], [0.86, 1], [1, 0]]) + 26 * keys(u, [[0.86, 0], [1, 1]]) },
    neck: { pitch: -10 },
    armL: u > 0.15 ? twoHand(hand, blade) : sayaL(),
    armR: swordArm(hand, blade, u > 0.86 ? chopEdge(blade) : [0, 0, 1], [-0.8, -0.4, -0.5]),
    legL: { ankle: [0.18, ANKLE + 0.34 * tuck, 0.16 + 0.06 * tuck], yaw: 10, pole: [0.3, 0, 1], pitch: -20 * tuck },
    legR: { ankle: [-0.18, ANKLE + 0.3 * tuck, -0.02 - 0.12 * tuck], yaw: 14, pole: [-0.3, 0, 1], pitch: -30 * tuck, toes: 20 * tuck },
  };
}

/** preparação do salto: agacha com a mão no cabo */
function leapWind(u: number): Pose {
  const k = keys(u, [[0, 0], [0.7, 1], [1, 1]]);
  const p = stancePose(0.3 + 0.7 * k);
  p.hips = { ...p.hips, y: -0.08 - 0.3 * k };
  p.spine = { pitch: 10 + 18 * k };
  return p;
}

/** depois do pouso com corte: base baixa, lâmina rente ao chão à frente, e volta à guarda */
function leapCut(u: number): Pose {
  const k = keys(u, [[0, 1], [0.6, 1], [1, 0]]);
  const hand = lerpV(READY_H, [0, 0.82, 0.66], k);
  const blade = nrm(lerpV(READY_B, [0, -0.3, 0.95], k));
  return body(
    { hipYaw: 0, spineYaw: 0, pitch: 4 + 26 * k, drop: 0.08 + 0.3 * k, step: 0.4 + 0.8 * k },
    { armL: twoHand(hand, blade), armR: swordArm(hand, blade, chopEdge(blade), [-0.8, -0.4, -0.5]) },
  );
}

/** salto para trás: encolhido, corpo para trás, a mão no cabo (a espada guardada) */
function backflip(u: number): Pose {
  const tuck = keys(u, [[0, 0.4], [0.3, 1], [0.75, 0.9], [1, 0.3]]);
  return {
    hips: { y: -0.12 - 0.12 * tuck, pitch: -14 * tuck },
    spine: { pitch: 18 * tuck },
    neck: { pitch: -16 * tuck },
    armL: sayaL(0.02, 0.02),
    armR: hiltR([0, 0.02, 0.02]),
    legL: { ankle: [0.18, ANKLE + 0.36 * tuck, 0.18 + 0.12 * tuck], yaw: 10, pole: [0.3, 0, 1], pitch: -20 * tuck },
    legR: { ankle: [-0.18, ANKLE + 0.34 * tuck, 0.1 + 0.1 * tuck], yaw: 14, pole: [-0.3, 0, 1], pitch: -20 * tuck },
  };
}

/** aparo: a lâmina sai um palmo e fica na vertical diante do corpo (choque), e volta */
function deflect(u: number): Pose {
  const k = keys(u, [[0, 0.3], [0.2, 1], [0.7, 0.9], [1, 0.4]]);
  const hand = lerpV([0.0, 1.02, 0.46], [-0.02, 1.16, 0.5], k);
  const blade = nrm(lerpV([0.5, 0.4, 0.75], [0.3, 0.88, 0.36], k));
  return {
    hips: { y: -0.12 - 0.04 * k, yaw: 12, z: -0.06 * k },
    spine: { pitch: 4 - 6 * k, yaw: 6 },
    neck: { pitch: -4, yaw: -8 },
    armL: { ...sayaL(-0.04, 0.04) },
    armR: swordArm(hand, blade, [0, 0.1, 1], [-0.9, -0.4, -0.3]),
    ...legs(0.18, -0.2 - 0.06 * k, 0.2, true),
  };
}

/** aparado: a lâmina é jogada para fora, ele recua um passo e recompõe a guarda */
function parried(u: number): Pose {
  const k = keys(u, [[0, 0], [0.15, 1], [0.6, 0.7], [1, 0]]);
  const st = keys(u, [[0.1, 0], [0.45, 1], [1, 1]]);
  const hand = lerpV(READY_H, [-0.5, 1.5, -0.05], k);
  const blade = nrm(lerpV(READY_B, [-0.6, 0.7, -0.4], k));
  return {
    hips: { y: -0.08, pitch: -10 * k, z: -0.06 * k, yaw: 12 * k },
    spine: { pitch: -16 * k, yaw: 12 * k },
    neck: { pitch: -10 * k },
    armL: sayaL(0, 0),
    armR: swordArm(hand, blade, [0, 0.2, 1], [-1, -0.3, -0.4]),
    legR: { ankle: [-0.2, ANKLE, 0.2 - 0.3 * st], yaw: 8, pole: [-0.3, 0, 1] },
    legL: { ankle: [0.24, ANKLE, -0.2 - 0.14 * st], yaw: 26, pole: [0.3, 0, 1] },
  };
}

/** ao levar um golpe: desliza para trás nos calcanhares, o tronco cede, a mão não sai do cabo */
function hurt(u: number): Pose {
  const k = keys(u, [[0, 0], [0.15, 1], [0.6, 0.4], [1, 0]]);
  const st = keys(u, [[0.05, 0], [0.4, 1], [1, 1]]);
  return {
    hips: { y: -0.1 - 0.06 * k, pitch: -6 * k, yaw: -10 * k },
    spine: { pitch: 8 - 18 * k, yaw: -10 * k, roll: 5 * k },
    neck: { pitch: -8 * k, yaw: 10 * k },
    head: { pitch: -6 * k },
    armL: sayaL(-0.04 * k, 0),
    armR: hiltR([0, -0.02 * k, 0.02]),
    legR: { ankle: [-0.2, ANKLE, 0.2 - 0.1 * st], yaw: 6, pole: [-0.3, 0, 1] },
    legL: { ankle: [0.22, ANKLE, -0.2 - 0.1 * st], yaw: 26, pole: [0.3, 0, 1] },
  };
}

/** cambaleio: cai num joelho e se segura, a mão firme no cabo; levanta */
function stagger(u: number): Pose {
  const k = keys(u, [[0, 0], [0.2, 1], [0.6, 0.9], [1, 0]]);
  return {
    hips: { y: -0.1 - 0.34 * k, pitch: 8 * k, z: -0.1 * k, yaw: 6 * k },
    spine: { pitch: 4 + 18 * k, roll: 6 * k },
    neck: { pitch: -10 * k },
    armL: { hand: lerpV([0.17, 0.95, 0.17], [0.3, 0.5, 0.36], k), pole: [1, -0.4, -0.2], curl: 0.5 },
    armR: hiltR([0, -0.3 * k, 0.06 * k]),
    legR: { ankle: [-0.2, ANKLE, 0.24 * k + 0.12], yaw: 6, pole: [-0.3, 0, 1] },
    legL: { ankle: [0.2, ANKLE + 0.05 * k, -0.4 * k - 0.1], yaw: 24, pole: [0.3, -0.6 * k, 1], pitch: -50 * k, toes: 40 * k },
  };
}

/** postura quebrada: um joelho no chão, a cabeça baixa, as mãos na bainha e no cabo (ofegando) */
function brokenPose(k: number, br: number): Pose {
  return {
    hips: { y: -0.08 - 0.42 * k, pitch: 10 * k, z: -0.08 * k },
    spine: { pitch: 16 * k + 3 * br, roll: 3 * k },
    neck: { pitch: 18 * k + 4 * br },
    head: { pitch: 8 * k },
    armL: { hand: lerpV([0.17, 0.95, 0.17], [0.22, 0.56, 0.36], k), pole: [1, -0.4, -0.2], curl: 0.6 },
    armR: hiltR([0.02, -0.4 * k, 0.04]),
    legR: { ankle: [-0.18, ANKLE, 0.28 * k + 0.1], yaw: 6, pole: [-0.3, 0, 1] },
    legL: { ankle: [0.2, ANKLE + 0.05 * k, -0.42 * k - 0.05], yaw: 22, pole: [0.3, -0.6 * k, 1], pitch: -50 * k, toes: 40 * k },
  };
}

/** a morte: cai de joelhos, fica um instante, e tomba para a frente devagar */
function dying(u: number): Pose {
  if (u < 0.5) {
    const p = brokenPose(keys(u, [[0, 0], [0.25, 1], [0.5, 1]]), 0);
    p.neck = { pitch: 26 * keys(u, [[0.2, 0], [0.5, 1]]) };
    return p;
  }
  const f = keys(u, [[0.5, 0], [1, 1]]);
  const p = brokenPose(1, 0);
  p.hips = { y: -0.5 - 0.32 * f, pitch: 10 + 70 * f, z: 0.1 * f };
  p.spine = { pitch: 16 + 20 * f };
  p.neck = { pitch: 26 - 10 * f, yaw: 20 * f };
  p.armL = { hand: lerpV([0.22, 0.56, 0.36], [0.3, 0.1, 0.62], f), pole: [1, -0.4, -0.2], curl: 0.3 };
  p.armR = { hand: lerpV([GN_HILT[0], GN_HILT[1] - 0.4, GN_HILT[2]], [-0.32, 0.1, 0.56], f), pole: [-1, -0.4, -0.2], curl: 0.4 };
  return p;
}

/** fase 2: endireita o corpo, respira fundo e firma a postura de saque */
function phase(u: number): Pose {
  const up = keys(u, [[0, 0], [0.3, 1], [0.6, 1], [1, 0]]);
  const k = keys(u, [[0.5, 0], [1, 1]]);
  const p = stancePose(k);
  p.spine = { pitch: 4 + 16 * k - 10 * up };
  p.neck = { pitch: -14 * k - 14 * up };
  p.head = { pitch: -6 * k - 6 * up };
  return p;
}

// ------------------------------------------------------------------------------- locomoção
const CALM: G = { ...WALK, stride: 1.25, lean: 3, armSwing: 0, armElbow: 0, armCurl: 0 } as G;
const RUN_G: G = { ...RUN, stride: 2.4, lean: 20 } as G;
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
    hips: { y: -0.1 - 0.01 * cos(2 * ph), yaw: thDeg * 0.25, roll: 1.2 * sin(2 * ph), pitch: 4 },
    spine: { pitch: 6, yaw: -thDeg * 0.24 },
    neck: { yaw: -thDeg * 0.05 },
    armL: sayaL(-0.04),
    armR: hiltR([0, -0.04, 0]),
    legL: rotLeg(gaitLeg(u % 1, 1, { ...CALM, stride: 0.9, lift: 0.06 } as G), th, 1),
    legR: rotLeg(gaitLeg((u + 0.5) % 1, -1, { ...CALM, stride: 0.9, lift: 0.06 } as G), th, -1),
  };
}
const walk = (u: number) => armedGait(u, CALM, (s) => sayaL(0.004 * s), (s) => hiltR([0, 0.004 * s, 0]));
/** corrida baixa: a esquerda segura a bainha, a direita no cabo (para não balançar) */
const run = (u: number) => armedGait(u, RUN_G, () => sayaL(-0.04, 0.04), () => hiltR([0.02, -0.06, 0.08]));

const strike = (name: string, duration: number, pose: (u: number) => Pose, imp = 0.42, end = 0.55): ClipDef => ({
  name, duration, loop: false, events: [{ name: 'impact', u: imp }, { name: 'impactEnd', u: end }], pose,
});

export const GENERAL_CLIPS: Record<string, ClipDef> = {
  gnIdle: { name: 'gnIdle', duration: 2.4, loop: true, pose: idle },
  gnIntro: { name: 'gnIntro', duration: 3.0, loop: true, pose: intro },
  gnStance: { name: 'gnStance', duration: 2.0, loop: true, pose: stance },
  gnWalk: { name: 'gnWalk', duration: 1.15, loop: true, speed: 1.25 / 1.15, pose: walk },
  gnRetreat: { name: 'gnRetreat', duration: 1.15, loop: true, speed: 1.25 / 1.15, pose: (u) => walk(1 - u) },
  gnStrafeL: { name: 'gnStrafeL', duration: 1.0, loop: true, speed: 0.9, pose: (u) => strafe(u, 90) },
  gnStrafeR: { name: 'gnStrafeR', duration: 1.0, loop: true, speed: 0.9, pose: (u) => strafe(u, -90) },
  gnRun: { name: 'gnRun', duration: 0.72, loop: true, speed: 2.4 / 0.72, pose: run },
  gnDraw: strike('gnDraw', 0.6, draw, 0.42, 0.55),
  gnBack: strike('gnBack', 0.55, back, 0.42, 0.55),
  gnRise: strike('gnRise', 0.6, rise, 0.45, 0.52),
  gnDown: strike('gnDown', 0.8, down, 0.48, 0.56),
  gnThrust: strike('gnThrust', 0.85, thrust, 0.5, 0.58),
  gnSheath: { name: 'gnSheath', duration: 0.62, loop: false, events: [{ name: 'click', u: 0.8 }], pose: sheath },
  gnIaiWind: { name: 'gnIaiWind', duration: 0.6, loop: false, pose: iaiWind },
  gnIaiDash: { name: 'gnIaiDash', duration: 0.4, loop: true, speed: 9, pose: iaiDash },
  gnZanshin: { name: 'gnZanshin', duration: 1.6, loop: true, pose: zanshin },
  gnFlash: strike('gnFlash', 1.05, flash, 0.47, 0.6),
  gnLeapWind: { name: 'gnLeapWind', duration: 0.26, loop: false, pose: leapWind },
  gnLeap: { name: 'gnLeap', duration: 0.62, loop: false, pose: leap },
  gnLeapCut: { name: 'gnLeapCut', duration: 0.7, loop: false, pose: leapCut },
  gnBackflip: { name: 'gnBackflip', duration: 0.5, loop: false, pose: backflip },
  gnDeflect: { name: 'gnDeflect', duration: 0.3, loop: false, pose: deflect },
  gnParried: { name: 'gnParried', duration: 0.7, loop: false, pose: parried },
  gnHurt: { name: 'gnHurt', duration: 0.5, loop: false, pose: hurt },
  gnStagger: { name: 'gnStagger', duration: 0.95, loop: false, pose: stagger },
  gnBreak: { name: 'gnBreak', duration: 0.5, loop: false, pose: (u) => brokenPose(keys(u, [[0, 0], [1, 1]]), 0) },
  gnBroken: { name: 'gnBroken', duration: 1.6, loop: true, pose: (u) => brokenPose(1, sin(u * TAU)) },
  gnDeath: { name: 'gnDeath', duration: 2.2, loop: false, pose: dying },
  gnPhase: { name: 'gnPhase', duration: 1.4, loop: false, pose: phase },
};
