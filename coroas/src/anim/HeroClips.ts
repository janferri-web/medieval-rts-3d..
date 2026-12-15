import { ArmPose, LegPose, Pose, V3, keys } from './Pose';
import { ClipDef, RUN, WALK } from './ClipLibrary';
import { G, gaitLeg, shieldArm, swordArm, lerpV, nrm, death, hit } from './MilitaryClips';
import { MocapCycle, cycleMean, mocapArm, mocapBody, sampleCycle } from './MocapCycle';
import { KAEL_RUN, KAEL_WALK } from './mocap/kaelLoco';

/**
 * Heróis — clipes autorais de Kael (espada de uma mão, mão esquerda livre), prefixo `kl`:
 *  - locomoção direcional: andar para frente/trás/esquerda/direita e correr (o ciclo das pernas é
 *    girado para a direção do passo — os pés nunca se cruzam — e o tronco volta-se para a frente);
 *  - combo de três golpes (corte horizontal, revés ascendente, golpe descendente a duas mãos);
 *  - guarda com a espada (mão esquerda apoiada no dorso da lâmina), impacto na guarda;
 *  - esquivas lateral e para trás, reação ao golpe, atordoamento, queda/incapacitação e recuperação;
 *  - habilidades: canalização da Lâmina (a palma corre a lâmina), Investida (preparo, corrida
 *    baixa, corte), Fúria Celestial (concentração, espada ao céu, descarga apontada ao alvo).
 * Ângulos em graus; posições para o corpo de referência (1,80 m). +Z = frente, +X = esquerda.
 */
const TAU = Math.PI * 2;
const ANKLE = 0.075;
const sin = Math.sin;
const cos = Math.cos;
const D2R = Math.PI / 180;

/** espada baixa em guarda relaxada (ponta à frente e acima) */
const guardR = (s = 0, lift = 0): ArmPose => swordArm([-0.25, 0.93 + lift + 0.02 * s, 0.2 + 0.05 * s], [0.1, 0.42, 1], [0, -1, 0.1], [-0.8, -0.6, -0.3]);
/** mão esquerda livre: semi-fechada, à frente do quadril, balançando com o passo */
/**
 * Braço esquerdo solto (Kael): pende do ombro afastado do corpo — a mão passa por fora do cinto e do
 * tabardo, nunca "apoiada na cintura" (os ombros de Kael são altos para o comprimento do braço) —,
 * ombro levemente caído, cotovelo quase reto atrás e dobrando mais à frente, dedos soltos.
 * `sw` em graus: + à frente, − atrás.
 */
function kaelFreeArm(sw: number): ArmPose {
  const a = sw * D2R;
  const e = (9 + Math.max(0, sw) * 0.75) * D2R;
  return {
    upper: [0.21, -cos(a), sin(a)],
    fore: [0.12, -cos(a + e), sin(a + e)],
    fingers: [0.05, -cos(a + e * 1.2), sin(a + e * 1.2)],
    palm: [-1, 0, 0.3],
    curl: 0.42,
    thumb: 0.3,
    shrug: -4,
  };
}
/** pêndulo do braço esquerdo nos passos (`s` = −cos da fase: + quando a perna DIREITA está à frente) */
const swingL = (amp: number) => (s: number): ArmPose => kaelFreeArm(s > 0 ? amp * s : amp * 0.7 * s);
const freeL = (s = 0, k = 1): ArmPose => ({ hand: [0.26, 0.98 + 0.03 * s * k, 0.14 - 0.1 * s * k], pole: [1, -0.4, -0.4], curl: 0.55, thumb: 0.4 });

/** gira um tornozelo do ciclo de passos para a direção `th` (rad; +90° = esquerda) */
function rotLeg(l: LegPose, th: number, side: 1 | -1): LegPose {
  const [x, y, z] = l.ankle;
  const c = cos(th), s = sin(th);
  // pólo do joelho acompanha parte do giro (o quadril gira metade, o joelho segue a perna)
  const pa = th * 0.6;
  return { ...l, ankle: [x * c + z * s, y, -x * s + z * c], pole: [side * 0.08 * cos(pa) + sin(pa), 0, -side * 0.08 * sin(pa) + cos(pa)], yaw: (l.yaw ?? 6) + (th / D2R) * 0.3 * side };
}

/** passo em qualquer direção (`thDeg`), com o tronco voltado para a frente */
function dirGait(u: number, thDeg: number, o: G, armL: (s: number) => ArmPose, armR: (s: number) => ArmPose, back = false): Pose {
  const th = thDeg * D2R;
  const uu = back ? 1 - u : u;
  const ph = uu * TAU;
  const swing = -cos(ph);
  const lat = Math.abs(sin(th));
  return {
    hips: { y: -o.bob * 0.5 - o.bob * 0.5 * cos(2 * ph) - 0.03 * lat, x: 0.015 * cos(ph), yaw: thDeg * 0.42 + 4 * swing * (1 - lat), roll: 1.5 * sin(2 * ph), pitch: o.lean * 0.4 * (back ? -0.6 : 1) },
    spine: { pitch: o.lean * 0.6 * (back ? -0.4 : 1) + 3, yaw: -thDeg * 0.36 - 6 * swing * (1 - lat) },
    neck: { pitch: -o.lean * 0.3, yaw: -thDeg * 0.06 + 3 * swing },
    armL: armL(swing),
    armR: armR(swing),
    legL: rotLeg(gaitLeg(uu % 1, 1, o), th, 1),
    legR: rotLeg(gaitLeg((uu + 0.5) % 1, -1, o), th, -1),
  };
}

/**
 * Locomoção capturada (CMU, reajustada ao esqueleto de Kael por scripts/anim/mocapToPose.ts):
 * pernas, pelve, coluna, cabeça e o braço livre vêm da captura (transferência de peso, rotação de
 * quadril e ombros, flexões de joelho/tornozelo, contato do pé — tudo do movimento real).
 * Ajustes sobre a captura:
 *  - base dos pés na largura de Kael (couraça e tabardo largos) e abertura natural dos pés;
 *  - braço livre: amplitude do pêndulo, abdução e flexão do cotovelo para a mão passar por fora
 *    do cinto e do tabardo (o braço de Kael é curto para a altura dos ombros);
 *  - braço da espada: camada própria — a guarda baixa recebe o desvio da mão capturada,
 *    amortecido pelo peso da arma (atrasa e oscila menos que a mão livre).
 */
interface LocoStyle {
  width: number; // meia-largura média dos tornozelos (referência)
  yawAdd: number; // abertura extra dos pés (graus)
  swing: number; // amplificação do pêndulo do braço livre
  abduct: number; // abdução do braço livre (graus)
  elbow: number; // flexão extra do cotovelo livre (graus)
  curl: number;
  headPitch: number; // correção do olhar (graus; − = levanta)
  lean: number; // inclinação extra do tronco à frente (graus)
  swordDamp: number; // fração do desvio da mão capturada aplicada à espada
  swordLag: number; // atraso da espada (fração do ciclo)
  sword: (dev: V3) => ArmPose;
}
function mocapLoco(c: MocapCycle, st: LocoStyle): (u: number) => Pose {
  const mArmL = cycleMean(c, 'armL');
  const mHandR = cycleMean(c, 'armR').slice(8, 11);
  const sideMean = (k: 'legL' | 'legR', sg: number) => (cycleMean(c, k)[0] * sg);
  const mL = sideMean('legL', 1), mR = sideMean('legR', -1);
  const ARM = 0.55; // comprimento do braço (referência)
  return (u) => {
    const s = sampleCycle(c, u);
    const p = mocapBody(s);
    p.legL.ankle[0] = st.width + (p.legL.ankle[0] - mL);
    p.legR.ankle[0] = -st.width + (p.legR.ankle[0] + mR);
    p.legL.yaw = (p.legL.yaw ?? 0) + st.yawAdd;
    p.legR.yaw = (p.legR.yaw ?? 0) + st.yawAdd;
    p.head!.pitch = (p.head!.pitch ?? 0) + st.headPitch - st.lean * 0.5;
    p.spine!.pitch = (p.spine!.pitch ?? 0) + st.lean;
    p.neck!.pitch = (p.neck!.pitch ?? 0) - st.lean * 0.3;
    // braço livre: pêndulo ampliado em torno da média do ciclo
    const a = s.armL.slice();
    for (let k = 0; k < 6; k++) a[k] = mArmL[k] + (a[k] - mArmL[k]) * st.swing;
    p.armL = mocapArm(a, 1, { abduct: st.abduct, elbow: st.elbow, curl: st.curl });
    const fo = p.armL.fore!;
    p.armL.fingers = [fo[0] * 0.8 + 0.02, fo[1], fo[2] + 0.12];
    p.armL.palm = [-1, 0, 0.25];
    p.armL.thumb = 0.3;
    // espada: desvio da mão capturada (com atraso), amortecido
    const h = sampleCycle(c, u - st.swordLag).armR;
    const k = st.swordDamp * ARM;
    p.armR = st.sword([(h[8] - mHandR[0]) * k, (h[9] - mHandR[1]) * k, (h[10] - mHandR[2]) * k]);
    return p;
  };
}
const KWALK_STYLE: LocoStyle = {
  width: 0.105,
  yawAdd: 9,
  swing: 1.7,
  abduct: 11,
  elbow: 8,
  curl: 0.38,
  headPitch: -6,
  lean: 1,
  swordDamp: 0.5,
  swordLag: 0.04,
  sword: (d) => swordArm([-0.25 + d[0], 0.94 + d[1], 0.2 + d[2]], [0.1, 0.42 - d[2] * 0.6, 1], [0, -1, 0.1], [-0.8, -0.6, -0.3]),
};
const KRUN_STYLE: LocoStyle = {
  width: 0.09,
  yawAdd: 6,
  swing: 1.0,
  abduct: 8,
  elbow: 0,
  curl: 0.6,
  headPitch: -4,
  lean: 6,
  swordDamp: 0.45,
  swordLag: 0.05,
  sword: (d) => swordArm([-0.27 + d[0], 1.02 + d[1], 0.08 + d[2]], [0.15, 0.25, -1], [0, -1, 0], [-0.8, -0.5, -0.2]),
};
const kaelWalk = mocapLoco(KAEL_WALK, KWALK_STYLE);
const kaelRun = mocapLoco(KAEL_RUN, KRUN_STYLE);
const KSIDE: G = { ...WALK, stride: 1.05, lift: 0.08, lean: 3 };
const KBACK: G = { ...WALK, stride: 1.0, lift: 0.08, lean: 6 };

/** pés afastados, joelhos flexionados (base de combate) */
function base(width = 0.21, front = 0.2, back = -0.17, turn = 20): { legL: LegPose; legR: LegPose } {
  return {
    legL: { ankle: [width * 0.85, ANKLE, front], yaw: 12, pole: [0.3, 0, 1] },
    legR: { ankle: [-width, ANKLE, back], yaw: turn, pole: [-0.35, 0, 1] },
  };
}

/** mão esquerda no punho, logo abaixo da direita (golpe a duas mãos) */
function twoHandL(handR: V3, blade: V3): ArmPose {
  const b = nrm(blade);
  return { hand: [handR[0] - b[0] * 0.1 + 0.01, handR[1] - b[1] * 0.1, handR[2] - b[2] * 0.1], pole: [1, -0.5, -0.4], curl: 0.92, thumb: 0.9 };
}

// ------------------------------------------------------------------ golpes do combo
function slash1(u: number): Pose {
  // corte horizontal da direita para a esquerda, com passo à frente
  const w = keys(u, [[0, 0], [0.3, 1], [0.38, 0.4], [0.42, 0], [1, 0]]);
  const s = keys(u, [[0.3, 0], [0.44, 1], [0.62, 1.1], [1, 0]]);
  const hand = lerpV(lerpV([-0.25, 0.95, 0.2], [-0.52, 1.36, -0.06], w), [0.36, 1.08, 0.42], s * (1 - w));
  const blade = nrm(lerpV(lerpV([0.1, 0.42, 1], [0.35, 0.55, -0.7], w), [0.95, 0.08, 0.25], s * (1 - w)));
  const edge: V3 = lerpV([0, -1, 0], [0.2, -0.1, 1], Math.max(w, s));
  const step = keys(u, [[0.2, 0], [0.45, 1], [1, 0.6]]);
  return {
    hips: { y: -0.06 - 0.05 * s, yaw: -18 * w + 22 * s, z: 0.08 * step, x: -0.03 * w + 0.04 * s },
    spine: { pitch: 5 + 9 * s, yaw: -38 * w + 36 * s, roll: -5 * w + 3 * s },
    neck: { yaw: 22 * w - 22 * s, pitch: -5 * s },
    armL: { hand: lerpV([0.3, 1.02, 0.18], [0.36, 0.98, -0.05], s), pole: [1, -0.3, -0.5], curl: 0.6 },
    armR: swordArm(hand, blade, edge, [-0.6, -0.8, -0.4]),
    ...base(0.2, 0.2 + 0.16 * step, -0.18, 20),
  };
}
function slash2(u: number): Pose {
  // revés diagonal ascendente: da esquerda baixa para a direita alta
  const w = keys(u, [[0, 0], [0.28, 1], [0.36, 0.4], [0.4, 0], [1, 0]]);
  const s = keys(u, [[0.28, 0], [0.42, 1], [0.6, 1.08], [1, 0]]);
  const hand = lerpV(lerpV([-0.25, 0.95, 0.2], [0.32, 0.86, 0.22], w), [-0.42, 1.55, 0.38], s * (1 - w));
  const blade = nrm(lerpV(lerpV([0.1, 0.42, 1], [0.55, -0.35, -0.6], w), [-0.55, 0.75, 0.35], s * (1 - w)));
  const edge: V3 = lerpV([0, -1, 0], [-0.6, 0.6, 0.2], Math.max(w, s));
  const step = keys(u, [[0.15, 0], [0.42, 1], [1, 0.5]]);
  return {
    hips: { y: -0.08 - 0.03 * s + 0.03 * s * s, yaw: 20 * w - 18 * s, z: 0.06 * step },
    spine: { pitch: 9 * w - 4 * s, yaw: 34 * w - 34 * s, roll: 6 * w - 6 * s },
    neck: { yaw: -18 * w + 16 * s, pitch: -4 * s },
    armL: { hand: lerpV([0.3, 1.0, 0.12], [0.34, 1.12, -0.08], w), pole: [1, -0.3, -0.5], curl: 0.6 },
    armR: swordArm(hand, blade, edge, [-0.7, -0.5, -0.5]),
    ...base(0.22, 0.18 + 0.14 * step, -0.2, 24),
  };
}
function slash3(u: number): Pose {
  // golpe descendente pesado a duas mãos, com salto curto e passo largo
  const w = keys(u, [[0, 0], [0.38, 1], [0.46, 0.5], [0.5, 0], [1, 0]]);
  const s = keys(u, [[0.38, 0], [0.5, 1], [0.72, 1.05], [1, 0]]);
  const handR = lerpV(lerpV([-0.25, 0.95, 0.2], [-0.08, 1.9, -0.12], w), [-0.04, 0.78, 0.6], s * (1 - w));
  const blade = nrm(lerpV(lerpV([0.1, 0.42, 1], [0.05, 0.35, -1], w), [0.02, -0.4, 1], s * (1 - w)));
  const two = keys(u, [[0.08, 0], [0.3, 1], [0.8, 1], [1, 0]]);
  const step = keys(u, [[0.25, 0], [0.5, 1], [1, 0.7]]);
  const hop = keys(u, [[0.32, 0], [0.42, 1], [0.5, 0]]);
  const armL: ArmPose = two > 0.5 ? twoHandL(handR, blade) : { hand: lerpV([0.3, 1.0, 0.15], [0.05, 1.6, 0.0], two * 2), pole: [1, -0.5, -0.4], curl: 0.6 };
  return {
    hips: { y: -0.05 - 0.14 * s + 0.05 * hop, pitch: 8 * s - 4 * w, z: 0.14 * step },
    spine: { pitch: -12 * w + 30 * s, yaw: -6 * w + 4 * s },
    neck: { pitch: 10 * w - 20 * s },
    armL,
    armR: swordArm(handR, blade, [0, -1, -0.2], [-0.7, -0.4, -0.5]),
    legL: { ankle: [0.18, ANKLE + 0.06 * hop, 0.2 + 0.34 * step], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.19, ANKLE, -0.2 - 0.06 * step], yaw: 22, pole: [-0.35, 0, 1], pitch: -10 * s, toes: 18 * s },
  };
}

/** esquiva: agacha, impulsiona e aterrissa (o deslocamento é feito pelo código) */
function dodge(u: number, dir: 'L' | 'R' | 'B'): Pose {
  const crouch = keys(u, [[0, 0], [0.18, 1], [0.35, 0.3], [0.7, 0.4], [0.88, 1], [1, 0.2]]);
  const air = keys(u, [[0.2, 0], [0.38, 1], [0.66, 1], [0.8, 0]]);
  const lean = dir === 'B' ? -1 : 0;
  const side = dir === 'L' ? 1 : dir === 'R' ? -1 : 0;
  // pernas: a perna de fora abre no impulso; no ar, as duas recolhem
  const spread = 0.17 + 0.12 * air * Math.abs(side);
  const legL: LegPose = { ankle: [spread + 0.06 * side * air, ANKLE + 0.16 * air * (side >= 0 ? 0.6 : 1), 0.06 + 0.1 * lean * air], pole: [0.3, 0, 1], yaw: 10 };
  const legR: LegPose = { ankle: [-spread + 0.06 * side * air, ANKLE + 0.16 * air * (side <= 0 ? 0.6 : 1), -0.08 + 0.12 * lean * air], pole: [-0.3, 0, 1], yaw: 16 };
  return {
    hips: { y: -0.08 - 0.2 * crouch + 0.06 * air, roll: 14 * side * air, pitch: 10 * crouch + 12 * lean * air, x: 0.05 * side * air },
    spine: { pitch: 14 * crouch - 8 * lean * air, roll: -10 * side * air, yaw: -8 * side * air },
    neck: { pitch: -8 * crouch, roll: 6 * side * air },
    armL: { hand: lerpV([0.3, 1.0, 0.15], [0.5, 1.15, 0.05], air * (side > 0 ? 1 : 0.4)), pole: [1, -0.3, -0.4], curl: 0.5 },
    armR: swordArm(lerpV([-0.25, 0.95, 0.2], [-0.4, 1.12, 0.12], air * (side < 0 ? 1 : 0.4)), [0.15, 0.55, 0.8], [0, -1, 0.2]),
    legL,
    legR,
  };
}

/**
 * Pulo (o deslocamento vertical é feito pelo código; aqui só o corpo):
 *  - impulso: agacha com o tronco à frente e o braço livre atrás, depois estende e sobe nas pontas;
 *  - voo: um joelho sobe à frente, a outra perna fica atrás, braço livre à frente para o equilíbrio;
 *    no fim as pernas estendem-se procurando o chão;
 *  - aterrissagem: os joelhos absorvem o impacto e o corpo volta à base.
 */
function jumpUp(u: number): Pose {
  const c = keys(u, [[0, 0], [0.6, 1], [1, 0.45]]);
  const ext = keys(u, [[0.6, 0], [1, 1]]);
  return {
    hips: { y: -0.04 - 0.2 * c + 0.03 * ext, pitch: 12 * c - 4 * ext },
    spine: { pitch: 4 + 18 * c - 8 * ext },
    neck: { pitch: -10 * c + 4 * ext },
    armL: kaelFreeArm(3 - 38 * c + 70 * ext),
    armR: guardR(0, -0.05 * c + 0.12 * ext),
    legL: { ankle: [0.17, ANKLE + 0.02 * ext, 0.08], yaw: 10, pole: [0.25, 0, 1], toes: 25 * ext, pitch: -12 * ext },
    legR: { ankle: [-0.17, ANKLE + 0.02 * ext, -0.08], yaw: 14, pole: [-0.25, 0, 1], toes: 25 * ext, pitch: -12 * ext },
  };
}
function jumpAir(u: number): Pose {
  const tuck = keys(u, [[0, 0.25], [0.35, 1], [0.72, 0.85], [1, 0.1]]);
  const reach = keys(u, [[0.6, 0], [1, 1]]);
  return {
    hips: { y: -0.02 - 0.06 * tuck, pitch: 6 * tuck },
    spine: { pitch: 6 + 6 * tuck - 4 * reach },
    neck: { pitch: -6 * tuck },
    armL: kaelFreeArm(48 * tuck + 18 * reach),
    armR: guardR(0, 0.12 * tuck),
    legL: { ankle: [0.17, ANKLE + 0.36 * tuck, 0.1 + 0.12 * tuck], yaw: 10, pole: [0.25, 0, 1], pitch: -18 * tuck + 6 * reach },
    legR: { ankle: [-0.17, ANKLE + 0.24 * tuck, -0.08 - 0.14 * tuck], yaw: 14, pole: [-0.25, 0, 1], pitch: -30 * tuck + 10 * reach, toes: -10 * tuck },
  };
}
function jumpLand(u: number): Pose {
  const c = keys(u, [[0, 0.35], [0.28, 1], [1, 0]]);
  return {
    hips: { y: -0.04 - 0.22 * c, pitch: 10 * c },
    spine: { pitch: 4 + 16 * c },
    neck: { pitch: -10 * c },
    armL: kaelFreeArm(3 + 30 * c),
    armR: guardR(0, -0.04 * c),
    legL: { ankle: [0.18, ANKLE, 0.1], yaw: 10, pole: [0.25, 0, 1] },
    legR: { ankle: [-0.18, ANKLE, -0.1], yaw: 14, pole: [-0.25, 0, 1] },
  };
}

/**
 * Escalada de escada (de frente para o costado): o corpo sobe em ritmo constante; cada pé fica
 * apoiado num degrau (desce em relação ao quadril) e depois sobe ao seguinte; as mãos alternam nos
 * degraus acima da cabeça, em oposição aos pés.
 */
function climb(u: number): Pose {
  const step = 0.33;
  // fase 0..1 de cada membro: 0–0,62 apoiado, 0,62–1 subindo ao próximo degrau
  const limb = (ph: number) => {
    const f = ((ph % 1) + 1) % 1;
    if (f < 0.62) return { h: step * (1 - f / 0.62), lift: 0 };
    const k = (f - 0.62) / 0.38;
    return { h: step * k, lift: Math.sin(Math.PI * k) };
  };
  const fL = limb(u), fR = limb(u + 0.5), hL = limb(u + 0.5), hR = limb(u);
  return {
    hips: { y: -0.12, z: -0.06, pitch: 4 },
    spine: { pitch: 8 },
    neck: { pitch: -18 },
    armL: { hand: [0.2, 1.62 + hL.h + 0.06 * hL.lift, 0.36 - 0.06 * hL.lift], pole: [1, -0.6, -0.5], curl: 0.9, thumb: 0.8 },
    armR: { hand: [-0.2, 1.62 + hR.h + 0.06 * hR.lift, 0.36 - 0.06 * hR.lift], pole: [-1, -0.6, -0.5], curl: 0.9, thumb: 0.8 },
    legL: { ankle: [0.13, ANKLE + fL.h + 0.08 * fL.lift, 0.2 - 0.08 * fL.lift], yaw: 4, pole: [0.15, 0, 1], pitch: 10 * fL.lift },
    legR: { ankle: [-0.13, ANKLE + fR.h + 0.08 * fR.lift, 0.2 - 0.08 * fR.lift], yaw: 4, pole: [-0.15, 0, 1], pitch: 10 * fR.lift },
  };
}

/** guarda com a espada atravessada (mão esquerda no dorso da lâmina) */
function blockPose(k: number, jolt = 0): Pose {
  const hand: V3 = [-0.24, 1.3 - 0.04 * jolt, 0.34 - 0.06 * jolt];
  const blade = nrm([1, 0.3, 0.12]);
  const bl: V3 = [hand[0] + blade[0] * 0.42, hand[1] + blade[1] * 0.42, hand[2] + blade[2] * 0.42 - 0.035];
  return {
    hips: { y: -0.13 - 0.03 * jolt, yaw: 10, z: -0.04 * jolt },
    spine: { pitch: 10 - 6 * jolt, yaw: 12 },
    neck: { pitch: -6, yaw: -10 },
    armR: swordArm(lerpV([-0.25, 0.95, 0.2], hand, k), nrm(lerpV([0.1, 0.42, 1], blade, k)), lerpV([0, -1, 0], [0, 0.25, 1], k), [-0.9, -0.4, -0.3]),
    armL: k > 0.6 ? { hand: bl, pole: [1, -0.5, -0.3], curl: 0.2, fingers: [0.1, 1, 0.1], palm: [0, 0.1, 1] } : { hand: lerpV([0.3, 1.0, 0.15], bl, k / 0.6), pole: [1, -0.5, -0.3], curl: 0.4 },
    ...base(0.22, 0.2, -0.2, 22),
  };
}

/** Fúria Celestial: k (0..1) = espada subindo ao céu; bow = concentração (cabeça baixa) */
function skyPose(raise: number, bow: number, tremor: number): Pose {
  const hand: V3 = lerpV([-0.06, 1.25, 0.34], [-0.12, 2.02, 0.12], raise);
  const blade = nrm(lerpV([0.02, 1, 0.08], [0.04, 1, -0.06], raise));
  const t = tremor;
  return {
    hips: { y: -0.12 + 0.06 * raise + 0.008 * t, yaw: 4 },
    spine: { pitch: 8 * bow - 10 * raise, yaw: 4 - 4 * raise, roll: 1.2 * t },
    neck: { pitch: 22 * bow - 26 * raise, yaw: -3 },
    head: { pitch: 8 * bow - 10 * raise },
    armR: swordArm([hand[0] + 0.006 * t, hand[1] + 0.008 * t, hand[2]], blade, [-1, 0, 0.2], [-0.9, -0.2, -0.3]),
    armL:
      raise < 0.5
        ? { hand: [0.02, 1.32, 0.38], pole: [1, -0.4, -0.3], curl: 0.15, fingers: [0, 1, 0.1], palm: [-1, 0, 0] }
        : { hand: lerpV([0.02, 1.32, 0.38], [0.42, 1.25, 0.25], (raise - 0.5) * 2), pole: [1, -0.4, -0.4], curl: 0.1, fingers: [0.7, 0.4, 0.4], palm: [0, -1, 0.2] },
    ...base(0.25, 0.16, -0.2, 18),
  };
}

export const HERO_CLIPS: Record<string, ClipDef> = {
  // ================================================= repouso e locomoção
  klIdle: {
    name: 'klIdle',
    duration: 4.2,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU);
      const look = sin(u * TAU * 0.5);
      return {
        hips: { y: -0.04, x: 0.012 * b, roll: -1.2 * b, yaw: 6 },
        spine: { pitch: 4 + 1.0 * b, yaw: -4 },
        neck: { yaw: 6 * look, pitch: -2 },
        armL: kaelFreeArm(3 + 1.2 * b),
        armR: guardR(0, 0.005 * b),
        ...base(0.17, 0.1, -0.1, 16),
      };
    },
  },
  klWalk: { name: 'klWalk', duration: KAEL_WALK.duration, loop: true, speed: KAEL_WALK.speed, pose: kaelWalk },
  klWalkB: { name: 'klWalkB', duration: 1.08, loop: true, speed: -1.0 / 1.08, pose: (u) => dirGait(u, 0, KBACK, swingL(8), () => guardR(0, 0.08), true) },
  klWalkL: { name: 'klWalkL', duration: 1.08, loop: true, speed: 1.05 / 1.08, pose: (u) => dirGait(u, 90, KSIDE, swingL(6), () => guardR(0, 0.06)) },
  klWalkR: { name: 'klWalkR', duration: 1.08, loop: true, speed: 1.05 / 1.08, pose: (u) => dirGait(u, -90, KSIDE, swingL(6), () => guardR(0, 0.06)) },
  klRun: { name: 'klRun', duration: KAEL_RUN.duration, loop: true, speed: KAEL_RUN.speed, pose: kaelRun },
  // ================================================= combo
  klAtk1: { name: 'klAtk1', duration: 0.78, loop: false, events: [{ name: 'impact', u: 0.43 }, { name: 'chain', u: 0.62 }], pose: slash1 },
  klAtk2: { name: 'klAtk2', duration: 0.74, loop: false, events: [{ name: 'impact', u: 0.41 }, { name: 'chain', u: 0.6 }], pose: slash2 },
  klAtk3: { name: 'klAtk3', duration: 1.02, loop: false, events: [{ name: 'impact', u: 0.5 }], pose: slash3 },
  // ================================================= defesa e esquiva
  klBlockIn: { name: 'klBlockIn', duration: 0.18, loop: false, pose: (u) => blockPose(keys(u, [[0, 0], [1, 1]])) },
  klBlock: {
    name: 'klBlock',
    duration: 1.6,
    loop: true,
    pose: (u) => {
      const p = blockPose(1);
      p.hips!.y = (p.hips!.y ?? 0) + 0.006 * sin(u * TAU);
      return p;
    },
  },
  klBlockHit: { name: 'klBlockHit', duration: 0.38, loop: false, pose: (u) => blockPose(1, keys(u, [[0, 0], [0.2, 1], [1, 0]])) },
  klBlockBreak: {
    name: 'klBlockBreak',
    duration: 0.9,
    loop: false,
    pose: (u) => {
      // sem fôlego: a guarda cede e ele cambaleia para trás
      const k = keys(u, [[0, 0], [0.25, 1], [0.7, 0.6], [1, 0]]);
      const p = blockPose(1 - k * 0.8, k);
      p.spine!.pitch = (p.spine!.pitch ?? 0) - 12 * k;
      p.hips!.z = -0.12 * k;
      p.legL.ankle = [0.18, ANKLE, 0.2 - 0.25 * k];
      return p;
    },
  },
  klDodgeL: { name: 'klDodgeL', duration: 0.55, loop: false, pose: (u) => dodge(u, 'L') },
  klDodgeR: { name: 'klDodgeR', duration: 0.55, loop: false, pose: (u) => dodge(u, 'R') },
  klDodgeB: { name: 'klDodgeB', duration: 0.55, loop: false, pose: (u) => dodge(u, 'B') },
  klClimb: { name: 'klClimb', duration: 1.0, loop: true, speed: 0.66, pose: climb },
  klJumpUp: { name: 'klJumpUp', duration: 0.2, loop: false, pose: jumpUp },
  klJumpAir: { name: 'klJumpAir', duration: 0.59, loop: false, pose: jumpAir },
  klJumpLand: { name: 'klJumpLand', duration: 0.3, loop: false, pose: jumpLand },
  // ================================================= reações
  klHit: { name: 'klHit', duration: 0.6, loop: false, pose: (u) => hit(u, freeL(0), guardR(0)) },
  klStun: {
    name: 'klStun',
    duration: 1.2,
    loop: true,
    pose: (u) => {
      const j = sin(u * TAU * 9) * 0.6 + sin(u * TAU * 13 + 1) * 0.4;
      const j2 = sin(u * TAU * 7 + 2);
      return {
        hips: { y: -0.12 + 0.015 * j, x: 0.01 * j2, pitch: -4 + 2 * j, roll: 2 * j2 },
        spine: { pitch: 14 + 4 * j, roll: 3 * j2, yaw: 3 * j },
        neck: { pitch: 12 + 6 * j2, yaw: 5 * j },
        head: { roll: 6 * j, pitch: 4 * j2 },
        armL: { hand: [0.3 + 0.02 * j, 0.9 + 0.03 * j2, 0.16], pole: [1, -0.3, -0.4], curl: 0.8 },
        armR: swordArm([-0.32 - 0.02 * j2, 0.86 + 0.03 * j, 0.1], [0.2, -0.2, 1], [0, -1, 0], [-1, -0.2, -0.4]),
        legL: { ankle: [0.17, ANKLE, 0.1], pole: [0.4, 0, 1], yaw: 10 },
        legR: { ankle: [-0.17, ANKLE, -0.1], pole: [-0.4, 0, 1], yaw: 14 },
      };
    },
  },
  klDown: { name: 'klDown', duration: 1.9, loop: false, pose: (u) => death(u, freeL(0), guardR(0)) },
  klDownIdle: {
    name: 'klDownIdle',
    duration: 3.2,
    loop: true,
    pose: (u) => {
      // caído, respirando com dificuldade
      const p = death(1, freeL(0), guardR(0));
      const b = sin(u * TAU);
      p.spine!.pitch = (p.spine!.pitch ?? 0) + 2.5 * b;
      p.neck!.pitch = (p.neck!.pitch ?? 0) + 3 * b;
      return p;
    },
  },
  klRise: {
    name: 'klRise',
    duration: 2.2,
    loop: false,
    pose: (u) => {
      // ergue-se apoiando a mão (o inverso da queda, mais lento no começo)
      const k = keys(u, [[0, 1], [0.35, 0.7], [0.75, 0.15], [1, 0]]);
      return death(k * 0.95, freeL(0), guardR(0));
    },
  },
  // ================================================= Lâmina da Tempestade
  klChannel: {
    name: 'klChannel',
    duration: 1.5,
    loop: false,
    events: [{ name: 'charge', u: 0.16 }, { name: 'ignite', u: 0.74 }],
    pose: (u) => {
      // espada em pé diante do rosto; a palma esquerda corre a lâmina da guarda à ponta;
      // depois a lâmina é baixada para o lado, crepitando
      const up = keys(u, [[0, 0], [0.22, 1], [0.78, 1], [1, 0]]);
      const slide = keys(u, [[0.24, 0], [0.72, 1]]);
      const crouch = keys(u, [[0, 0], [0.3, 1], [0.75, 1], [1, 0.3]]);
      const hand: V3 = lerpV([-0.25, 0.93, 0.2], [-0.05, 1.24, 0.36], up);
      const blade = nrm(lerpV([0.1, 0.42, 1], [0.02, 1, 0.05], up));
      const al = 0.1 + 0.74 * slide;
      const palm: V3 = [hand[0] + blade[0] * al + 0.035, hand[1] + blade[1] * al, hand[2] + blade[2] * al];
      return {
        hips: { y: -0.06 - 0.08 * crouch, yaw: 5 * up },
        spine: { pitch: 3 * up + 4 * crouch, yaw: 6 * up },
        neck: { pitch: -6 * up - 10 * slide, yaw: -3 * up },
        armL:
          up > 0.2
            ? { hand: lerpV([0.24, 1.0, 0.18], palm, Math.min(1, up * 1.4)), pole: [1, -0.4, -0.3], curl: 0.12, fingers: [0, 1, 0.1], palm: [-1, 0, 0] }
            : freeL(0),
        armR: swordArm(hand, blade, [-1, 0, 0.2], [-0.9, -0.4, -0.2]),
        ...base(0.21 + 0.03 * crouch, 0.16, -0.18, 18),
      };
    },
  },
  // ================================================= Investida Relâmpago
  klDashPrep: {
    name: 'klDashPrep',
    duration: 0.32,
    loop: false,
    pose: (u) => {
      const k = keys(u, [[0, 0], [1, 1]]);
      return {
        hips: { y: -0.06 - 0.2 * k, pitch: 14 * k, z: -0.05 * k },
        spine: { pitch: 6 + 20 * k, yaw: -10 * k },
        neck: { pitch: -24 * k },
        armL: { hand: lerpV([0.28, 1.0, 0.14], [0.34, 0.82, 0.3], k), pole: [1, -0.3, -0.4], curl: 0.4 },
        armR: swordArm(lerpV([-0.25, 0.93, 0.2], [-0.4, 0.82, -0.2], k), nrm(lerpV([0.1, 0.42, 1], [0.15, 0.1, -1], k)), [0, -1, 0], [-0.8, -0.4, -0.2]),
        legL: { ankle: [0.2, ANKLE, 0.28 * k + 0.1], yaw: 10, pole: [0.25, 0, 1] },
        legR: { ankle: [-0.2, ANKLE, -0.3 * k - 0.12], yaw: 18, pole: [-0.3, 0, 1], pitch: -18 * k, toes: 28 * k },
      };
    },
  },
  klDashRun: {
    name: 'klDashRun',
    duration: 0.42,
    loop: true,
    pose: (u) => {
      // corrida baixa e inclinada, espada arrastada para trás (rastro elétrico)
      const p = dirGait(u, 0, { ...RUN, stride: 2.9, lean: 22, lift: 0.18 }, (s) => ({ hand: [0.3, 1.05 + 0.04 * s, 0.25 - 0.25 * s], pole: [1, -0.5, -0.3], curl: 0.3 }), () => swordArm([-0.42, 0.95, -0.28], [0.2, -0.05, -1], [0, -1, 0], [-0.8, -0.3, -0.2]));
      p.hips!.y = (p.hips!.y ?? 0) - 0.08;
      return p;
    },
  },
  klDashHit: {
    name: 'klDashHit',
    duration: 0.62,
    loop: false,
    events: [{ name: 'impact', u: 0.24 }],
    pose: (u) => {
      const s = keys(u, [[0, 0], [0.26, 1], [0.6, 1.05], [1, 0.3]]);
      const hand = lerpV([-0.42, 0.95, -0.28], [0.42, 1.05, 0.5], s);
      const blade = nrm(lerpV([0.2, -0.05, -1], [0.95, 0.05, 0.3], s));
      return {
        hips: { y: -0.16 + 0.06 * s, yaw: -14 + 30 * s, z: 0.1 * s, pitch: 8 },
        spine: { pitch: 18 - 6 * s, yaw: -30 + 46 * s },
        neck: { yaw: 20 - 26 * s, pitch: -10 },
        armL: { hand: lerpV([0.3, 1.0, 0.2], [0.34, 1.0, -0.12], s), pole: [1, -0.3, -0.5], curl: 0.5 },
        armR: swordArm(hand, blade, [0.2, -0.1, 1], [-0.6, -0.8, -0.4]),
        legL: { ankle: [0.2, ANKLE, 0.42], yaw: 10, pole: [0.25, 0, 1] },
        legR: { ankle: [-0.21, ANKLE, -0.3], yaw: 22, pole: [-0.35, 0, 1], pitch: -12, toes: 20 },
      };
    },
  },
  // ================================================= Fúria Celestial
  klUltCharge: {
    name: 'klUltCharge',
    duration: 3.0,
    loop: false,
    events: [{ name: 'focus', u: 0.02 }, { name: 'raise', u: 0.3 }, { name: 'sky', u: 0.55 }, { name: 'dragon', u: 0.86 }],
    pose: (u) => {
      // 0–0.28: concentração (lâmina diante do rosto, cabeça baixa); 0.28–0.55: ergue a espada ao
      // céu; 0.55–1: sustenta, tremendo sob a energia
      const bow = keys(u, [[0, 0], [0.15, 1], [0.3, 1], [0.45, 0]]);
      const raise = keys(u, [[0.28, 0], [0.55, 1]]);
      const tremor = u > 0.5 ? sin(u * 160) * keys(u, [[0.5, 0], [0.7, 1]]) : 0;
      return skyPose(raise, bow, tremor);
    },
  },
  klUltStrike: {
    name: 'klUltStrike',
    duration: 1.1,
    loop: false,
    events: [{ name: 'strike', u: 0.22 }],
    pose: (u) => {
      // a espada desce apontando o alvo: o raio segue o gesto
      const s = keys(u, [[0, 0], [0.22, 1], [0.7, 1], [1, 0]]);
      const rest = keys(u, [[0.7, 0], [1, 1]]);
      const handA: V3 = [-0.12, 2.02, 0.12];
      const handB: V3 = [-0.18, 1.32, 0.62];
      const hand = lerpV(lerpV(handA, handB, s), [-0.25, 0.93, 0.2], rest);
      const blade = nrm(lerpV(lerpV([0.04, 1, -0.06], [0.05, -0.1, 1], s), [0.1, 0.42, 1], rest));
      return {
        hips: { y: -0.06 - 0.12 * s * (1 - rest), yaw: 6, z: 0.06 * s },
        spine: { pitch: -10 + 26 * s - 14 * rest, yaw: 4 },
        neck: { pitch: -20 + 14 * s },
        armR: swordArm(hand, blade, [-1, 0, 0.2], [-0.9, -0.3, -0.3]),
        armL: { hand: lerpV([0.42, 1.25, 0.25], [0.32, 1.0, 0.12], s), pole: [1, -0.4, -0.4], curl: 0.6 },
        ...base(0.25, 0.22 + 0.1 * s, -0.2, 18),
      };
    },
  },
};

// Variações de uma mão. O braço de apoio mantém o escudo do lado de fora
// durante a rotação e o traz ao peito quando o peso volta à perna de trás.
function guardedCut(index: number, contact: number, motion: (u:number)=>Pose): ClipDef {
  return {
    name: 'crownCut' + index, loop: false, duration: [0, .8, .76, .98][index],
    events: [{name:'impact',u:contact}],
    pose: u => {
      const p = motion(u);
      const swing = keys(u, [[0,0],[contact*.65,.52],[contact,1],[contact+.16,.86],[1,0]]);
      const hand = lerpV([.18,1.18,.32], index === 2 ? [.42,1.19,.05] : [.39,1.02,.02], swing);
      p.armL=shieldArm(hand,[1,-.25,-.42],true);
      return p;
    },
  };
}
// Use a captura do corpo inteiro também com o escudo. Os punhos seguem
// as mãos capturadas com menor amplitude e um pequeno atraso pelo peso.
function royalStride(c: MocapCycle, running: boolean): ClipDef {
  const left = cycleMean(c, 'armL'), right = cycleMean(c, 'armR');
  const basePose = running ? kaelRun : kaelWalk;
  return {
    name: running ? 'crownRun' : 'crownWalk',
    loop: true, speed: c.speed, duration: c.duration,
    pose: u => {
      const p = basePose(u);
      const hands = sampleCycle(c, u - .042);
      const l = hands.armL, r = hands.armR;
      const lift = r[9] - right[9], swing = r[10] - right[10];
      p.armL = shieldArm([
        .265 + .22 * (l[8] - left[8]),
        (running ? 1.13 : 1.04) + .29 * (l[9] - left[9]),
        .23 + .38 * (l[10] - left[10]),
      ]);
      p.armR = swordArm([
        -.275 + .25 * (r[8] - right[8]),
        (running ? 1.015 : .935) + .4 * lift,
        .135 + .52 * swing,
      ], [.14, (running ? .68 : .35) + .48 * swing, 1 - .28 * lift], [0,-1,.14]);
      return p;
    },
  };
}
export const CROWN_CLIPS: Record<string,ClipDef> = {
  crownWalk: royalStride(KAEL_WALK, false),
  crownRun: royalStride(KAEL_RUN, true),
  crownCut1:guardedCut(1,.43,slash1),
  crownCut2:guardedCut(2,.41,slash2),
  crownCut3:guardedCut(3,.50,slash3),
  crownReady:{
    name:'crownReady',duration:1.45,loop:true,
    pose:u=>{
      const breath=sin(u*TAU);
      return {
        hips:{y:-.075+.009*breath,yaw:8,x:.018*breath},
        spine:{pitch:7+breath,yaw:11},neck:{pitch:-5,yaw:-16},
        armL:shieldArm([.19,1.17+.014*breath,.33],[1,-.22,-.38],true),
        armR:swordArm([-.29,1.08,.11],[.08,.62,.82],[0,-.5,1]),
        ...base(.18,.22,-.18,21),
      };
    },
  },
  crownParry:{
    name:'crownParry',duration:.32,loop:false,
    pose:u=>{
      const b=keys(u,[[0,0],[.2,1],[.6,.12],[.8,-.06],[1,0]]);
      return {
        hips:{y:-.12-.04*b,yaw:10-8*b,z:-.08*b},
        spine:{pitch:10-12*b,yaw:14-8*b},neck:{pitch:-6+9*b,yaw:-12},
        armL:shieldArm([.12+.04*b,1.3+.05*b,.38-.13*b],[1,.1,-.2],true),
        armR:swordArm([-.28,1.12-.08*b,-.08*b],[.2,.6,.8],[0,-.5,1]),
        ...base(.2,.2,-.18,20),
      };
    },
  },
};
