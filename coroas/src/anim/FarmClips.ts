import { keys, V3 } from './Pose';
import { ClipDef, relaxedArm, twoHands, gait, WALK } from './ClipLibrary';

/**
 * Animações agrícolas autorais (etapa 4). Mesmo sistema de poses com IK dos clipes de trabalho:
 * coordenadas do corpo de referência (x = esquerda do personagem, y = altura, z = frente).
 */
const TAU = Math.PI * 2;
const ANKLE = 0.075;
const sin = Math.sin;
const legs = (spread = 0.16, turn = 12, lz = 0.14, rz = -0.12) => ({
  legL: { ankle: [spread, ANKLE, lz] as V3, yaw: turn },
  legR: { ankle: [-spread, ANKLE, rz] as V3, yaw: turn },
});
const kneel = (u: number) => {
  const l = legs(0.2, 20, 0.04, -0.06);
  return { legL: { ...l.legL, pole: [0.5, 0, 1] as V3 }, legR: { ...l.legR, pole: [-0.5, 0, 1] as V3 }, b: sin(u * TAU) };
};
const track = (u: number, ks: [number, [V3, V3]][]) => {
  const r = keys(u, ks.map(([t, v]) => [t, v[0]] as [number, V3]));
  const d = keys(u, ks.map(([t, v]) => [t, v[1]] as [number, V3]));
  return { r, d };
};

export const FARM_CLIPS: Record<string, ClipDef> = {
  /** enxada: ergue, crava na terra à frente (impacto u=0,55) e puxa a terra para si */
  hoe: {
    name: 'hoe',
    duration: 1.5,
    loop: true,
    events: [{ name: 'impact', u: 0.55 }],
    pose: (u) => {
      const { r, d } = track(u, [
        // mão esquerda sempre à frente do tronco (z ≥ 0,13): o cabo nunca atravessa o corpo; a lâmina
        // sobe pela frente, passa acima da cabeça e desce num arco até cravar ~1 m à frente dos pés
        [0.0, [[-0.05, 0.88, 0.44], [0.0, 0.8, -0.6]]],
        [0.18, [[-0.06, 1.15, 0.66], [0.03, 0.0, -1.0]]],
        [0.34, [[-0.07, 1.5, 0.32], [0.05, -0.93, 0.36]]],
        [0.46, [[-0.06, 1.15, 0.62], [0.03, 0.25, -0.97]]],
        [0.55, [[-0.03, 0.74, 0.42], [-0.01, 0.8, -0.6]]],
        [0.72, [[-0.04, 0.7, 0.36], [-0.05, 0.86, -0.5]]],
        [1.0, [[-0.05, 0.88, 0.44], [0.0, 0.8, -0.6]]],
      ]);
      const [l, rr] = twoHands(r, d, 0.46);
      const up = keys(u, [[0, 0.1], [0.34, 1], [0.46, 0.5], [0.55, 0], [1, 0.1]]);
      const down = keys(u, [[0.34, 0], [0.55, 1], [0.72, 0.85], [1, 0.15]]);
      return {
        hips: { y: -0.06 - 0.1 * down, pitch: 8 + 12 * down, z: -0.04 * down },
        spine: { pitch: 6 - 6 * up + 26 * down, yaw: -4 * up },
        neck: { pitch: 2 * up - 16 * down },
        armL: { hand: l, pole: [0.8, -0.5, -0.3], curl: 0.92 },
        armR: { hand: rr, pole: [-0.8, -0.6, -0.2], curl: 0.92 },
        ...legs(0.19, 14, 0.2, -0.14),
      };
    },
  },
  /** plantio em cova: agachado, tira a semente da bolsa e a pressiona no solo (evento 'plant') */
  plantSeed: {
    name: 'plantSeed',
    duration: 2.1,
    loop: false,
    events: [{ name: 'plant', u: 0.58 }],
    pose: (u) => {
      const down = keys(u, [[0, 0], [0.28, 1], [0.8, 1], [1, 0]]);
      const k = kneel(u);
      const hand: V3 = keys(u, [[0, [-0.2, 0.92, 0.12] as V3], [0.22, [-0.16, 0.78, 0.0] as V3], [0.42, [-0.1, 0.32, 0.4] as V3], [0.58, [-0.05, 0.1, 0.5] as V3], [0.7, [-0.05, 0.12, 0.48] as V3], [1, [-0.2, 0.92, 0.12] as V3]]);
      return {
        hips: { y: -0.5 * down, pitch: 20 * down, z: -0.12 * down },
        spine: { pitch: 4 + 30 * down },
        neck: { pitch: -24 * down },
        armL: { hand: [0.24, 0.45 + 0.45 * (1 - down), 0.32], pole: [1, 0, 0.2], curl: 0.5 },
        armR: { hand, pole: [-1, -0.2, -0.3], curl: keys(u, [[0, 0.3], [0.2, 0.85], [0.6, 0.85], [0.66, 0.4], [1, 0.3]]) },
        legL: { ...k.legL, ankle: [0.2, ANKLE, 0.04 + 0.08 * down] },
        legR: k.legR,
      };
    },
  },
  /** semeadura a lanço caminhando: a mão direita varre um arco e solta as sementes (evento 'toss') */
  sow: {
    name: 'sow',
    duration: 1.25,
    loop: true,
    speed: 1.2 / 1.25,
    events: [{ name: 'toss', u: 0.42 }],
    pose: (u) => {
      // passo de caminhada (um passo de cada pé por ciclo de braço)
      const ph = u * TAU;
      const step = (p: number, side: 1 | -1): V3 => {
        const q = (p % 1 + 1) % 1;
        const z = q < 0.62 ? 0.3 - (q / 0.62) * 0.6 : -0.3 + ((q - 0.62) / 0.38) * 0.6;
        const y = ANKLE + (q >= 0.62 ? 0.1 * sin(Math.PI * (q - 0.62) / 0.38) : 0);
        return [side * 0.1, y, z];
      };
      const sweep = keys(u, [[0, 0], [0.12, 0], [0.42, 1], [0.62, 1], [1, 0]]);
      const hand: V3 = [0.12 - 0.72 * sweep, 0.98 + 0.25 * sin(Math.PI * sweep), 0.2 + 0.32 * sin(Math.PI * Math.min(1, sweep * 1.2))];
      return {
        hips: { y: -0.02 - 0.012 * Math.cos(2 * ph), yaw: -10 * sweep + 4, pitch: 3 },
        spine: { pitch: 6, yaw: -22 * sweep + 10 },
        neck: { yaw: 12 * sweep - 4, pitch: -6 },
        armL: { hand: [0.2, 0.92, 0.12], pole: [1, -0.4, -0.3], curl: 0.85 },
        armR: { hand, pole: [-1, -0.3, -0.4], curl: keys(u, [[0, 0.85], [0.38, 0.85], [0.45, 0.15], [0.9, 0.2], [1, 0.85]]) },
        legL: { ankle: step(u, 1), yaw: 6 },
        legR: { ankle: step(u + 0.5, -1), yaw: 6 },
      };
    },
  },
  /** cuidar da plantação: agachado, arranca ervas e afofa a terra com as duas mãos */
  tend: {
    name: 'tend',
    duration: 2.6,
    loop: true,
    events: [{ name: 'pull', u: 0.32 }, { name: 'pull', u: 0.82 }],
    pose: (u) => {
      const k = kneel(u);
      const a = keys(u, [[0, 0], [0.25, 1], [0.4, 0.2], [0.5, 0], [1, 0]]);
      const b = keys(u, [[0, 0], [0.5, 0], [0.75, 1], [0.9, 0.2], [1, 0]]);
      return {
        hips: { y: -0.5, pitch: 22, z: -0.12 },
        spine: { pitch: 30 + 4 * k.b, yaw: 6 * a - 6 * b },
        neck: { pitch: -24 },
        armL: { hand: [0.16 - 0.06 * b, 0.12 + 0.18 * b, 0.48 + 0.04 * b], pole: [1, 0, 0.2], curl: 0.3 + 0.6 * b },
        armR: { hand: [-0.14 + 0.06 * a, 0.12 + 0.18 * a, 0.5 + 0.04 * a], pole: [-1, 0, 0.2], curl: 0.3 + 0.6 * a },
        legL: k.legL,
        legR: k.legR,
      };
    },
  },
  /** quinoa: a mão esquerda segura a panícula, a foice corta abaixo (evento 'cut') e a panícula vai ao saco */
  cutPanicle: {
    name: 'cutPanicle',
    duration: 2.2,
    loop: true,
    events: [{ name: 'grab', u: 0.22 }, { name: 'cut', u: 0.48 }, { name: 'drop', u: 0.84 }],
    pose: (u) => {
      const reach = keys(u, [[0, 0], [0.22, 1], [0.55, 1], [0.84, 0], [1, 0]]);
      const toSack = keys(u, [[0.55, 0], [0.84, 1], [0.92, 1], [1, 0]]);
      const cutK = keys(u, [[0.3, 0], [0.42, -0.3], [0.5, 1], [0.6, 0.2], [1, 0]]);
      return {
        hips: { pitch: 6 + 10 * toSack, yaw: 14 * toSack, y: -0.03 - 0.08 * toSack },
        spine: { pitch: 6 + 6 * reach + 20 * toSack, yaw: 4 * reach + 24 * toSack, roll: 8 * toSack },
        neck: { pitch: -10 * reach - 8 * toSack, yaw: 10 * toSack },
        armL: {
          hand: [0.06 + 0.32 * toSack, 1.22 * reach + 0.9 * (1 - reach) - 0.55 * toSack, 0.48 * reach + 0.15 * (1 - reach) - 0.2 * toSack],
          pole: [1, -0.4, -0.3],
          curl: keys(u, [[0, 0.3], [0.2, 0.3], [0.26, 0.95], [0.82, 0.95], [0.88, 0.2], [1, 0.3]]),
        },
        // a foice sobe até logo abaixo da mão que segura a panícula e corta num arco lateral
        armR: { hand: [-0.22 + 0.34 * cutK, 0.98 + 0.14 * reach - 0.1 * toSack, 0.42 + 0.1 * reach], pole: [-1, -0.5, -0.2], curl: 0.92 },
        ...legs(0.15, 10, 0.12, -0.1),
      };
    },
  },
  /** ceifa da cevada: curvado, a esquerda agarra um punhado, a foice varre rente (evento 'cut') */
  reap: {
    name: 'reap',
    duration: 1.7,
    loop: true,
    events: [{ name: 'grab', u: 0.3 }, { name: 'cut', u: 0.56 }],
    pose: (u) => {
      const grab = keys(u, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]);
      const swing = keys(u, [[0.3, 0], [0.42, -0.4], [0.56, 1], [0.66, 1.1], [1, 0]]);
      return {
        hips: { y: -0.22, pitch: 26, z: -0.08, yaw: -6 * swing },
        spine: { pitch: 38, yaw: 8 * grab - 14 * swing },
        neck: { pitch: -30 },
        armL: { hand: [0.1, 0.5 - 0.05 * grab + 0.12 * swing, 0.55], pole: [1, -0.2, -0.2], curl: 0.3 + 0.65 * grab },
        armR: { hand: [-0.3 + 0.4 * swing, 0.36 + 0.06 * Math.abs(swing), 0.5 + 0.06 * swing], pole: [-1, -0.2, -0.1], curl: 0.92 },
        legL: { ankle: [0.2, ANKLE, 0.2], yaw: 16, pole: [0.4, 0, 1] },
        legR: { ankle: [-0.2, ANKLE, -0.16], yaw: 16, pole: [-0.4, 0, 1] },
      };
    },
  },
  /** fava: colhe as vagens com a direita (evento 'pick') e as joga no cesto ao lado (evento 'drop') */
  pickPods: {
    name: 'pickPods',
    duration: 1.8,
    loop: true,
    events: [{ name: 'pick', u: 0.34 }, { name: 'drop', u: 0.76 }],
    pose: (u) => {
      const reach = keys(u, [[0, 0], [0.32, 1], [0.45, 0.8], [0.76, 0], [1, 0]]);
      const toB = keys(u, [[0.4, 0], [0.74, 1], [0.86, 1], [1, 0]]);
      return {
        hips: { y: -0.12 - 0.08 * toB, pitch: 12, yaw: -12 * toB },
        spine: { pitch: 18 + 8 * reach + 14 * toB, yaw: 6 * reach - 22 * toB },
        neck: { pitch: -16, yaw: -10 * toB },
        armL: { hand: [0.12, 0.82, 0.46], pole: [1, -0.4, -0.2], curl: 0.6 },
        armR: {
          hand: [-0.04 - 0.36 * toB, 0.78 + 0.1 * reach - 0.4 * toB, 0.3 + 0.2 * reach - 0.12 * toB],
          pole: [-1, -0.4, -0.2],
          curl: keys(u, [[0, 0.3], [0.3, 0.3], [0.36, 0.9], [0.74, 0.9], [0.8, 0.2], [1, 0.3]]),
        },
        ...legs(0.15, 10, 0.1, -0.1),
      };
    },
  },
  /** pastor em pé apoiado no cajado, observando o rebanho */
  shepherdIdle: {
    name: 'shepherdIdle',
    duration: 6,
    loop: true,
    pose: (u) => {
      const b = sin(u * TAU);
      return {
        hips: { x: 0.015 * b, roll: -1.5 * b },
        spine: { pitch: 4, roll: 1 * b, yaw: 6 * sin(u * TAU * 0.5) },
        neck: { yaw: 18 * sin(u * TAU * 0.5 + 0.6), pitch: -2 },
        head: { yaw: 8 * sin(u * TAU * 0.5 + 1) },
        armL: relaxedArm(1, 4, 14, 0.4),
        armR: { hand: [-0.24, 1.32, 0.22], pole: [-1, -0.6, -0.2], curl: 0.9 },
        legL: { ankle: [0.13, ANKLE, 0.04], yaw: 8 },
        legR: { ankle: [-0.13, ANKLE, -0.02], yaw: 8 },
      };
    },
  },
  /** tosquia: agachado ao lado da ovelha, a direita corta a lã com a tesoura (evento 'shear') */
  shear: {
    name: 'shear',
    duration: 1.4,
    loop: true,
    events: [{ name: 'shear', u: 0.5 }],
    pose: (u) => {
      const k = kneel(u);
      // golpe longo de tesoura rente ao velo (da anca para a paleta), volta erguida; a esquerda
      // abre o velo cortado logo à frente da lâmina
      const s = keys(u, [[0, 0], [0.12, 0], [0.62, 1], [0.78, 1], [1, 0]]);
      const lift = keys(u, [[0, 0.04], [0.12, 0], [0.62, 0], [0.72, 0.08], [0.9, 0.1], [1, 0.04]]);
      const snip = 0.5 + 0.5 * sin(u * TAU * 5);
      return {
        hips: { y: -0.45, pitch: 18, z: -0.1, yaw: -6 + 10 * s },
        spine: { pitch: 26 + 4 * s, yaw: -10 + 18 * s },
        neck: { pitch: -20, yaw: -6 + 10 * s },
        armL: { hand: [0.2 - 0.2 * s, 0.5 + 0.04 * s, 0.48 + 0.04 * s], pole: [1, -0.2, -0.2], curl: 0.55 + 0.3 * s },
        armR: { hand: [0.14 - 0.4 * s, 0.46 + lift + 0.04 * Math.sin(Math.PI * s), 0.5 + 0.08 * Math.sin(Math.PI * s)], pole: [-1, -0.3, -0.2], curl: 0.75 + 0.2 * snip },
        legL: k.legL,
        legR: k.legR,
      };
    },
  },
  /**
   * esterco: pá cravada no monte à frente (evento 'scoop'), ergue a carga e despeja no cesto
   * pousado à direita (evento 'dump'). Mão direita perto da lâmina, esquerda no punho do cabo.
   */
  scoopManure: {
    name: 'scoopManure',
    duration: 2.1,
    loop: true,
    events: [{ name: 'scoop', u: 0.32 }, { name: 'dump', u: 0.72 }],
    pose: (u) => {
      const push = keys(u, [[0, 0.2], [0.18, 0.6], [0.32, 1], [0.42, 0.7], [0.55, 0.1], [1, 0.2]]);
      const lift = keys(u, [[0.32, 0], [0.5, 1], [0.62, 1], [0.8, 0.6], [1, 0]]);
      const turn = keys(u, [[0.42, 0], [0.64, 1], [0.8, 1], [0.95, 0.2], [1, 0]]);
      const tip = keys(u, [[0.62, 0], [0.72, 1], [0.84, 0.3], [1, 0]]);
      const rHand: V3 = [-0.1 - 0.22 * turn, 0.62 - 0.14 * push + 0.2 * lift, 0.44 + 0.12 * push - 0.06 * turn];
      const dir: V3 = [0.04 + 0.22 * turn, 0.5 - 0.12 * push + 0.18 * lift + 0.2 * tip, -0.62 - 0.12 * push + 0.2 * lift + 0.15 * tip];
      const [l, r] = twoHands(rHand, dir, 0.44);
      return {
        hips: { y: -0.1 - 0.14 * push, pitch: 10 + 14 * push, yaw: -16 * turn, z: -0.04 * push },
        spine: { pitch: 10 + 24 * push - 6 * lift, yaw: -22 * turn, roll: -4 * turn },
        neck: { pitch: -14 * push - 6 * turn, yaw: 10 * turn },
        armL: { hand: l, pole: [0.7, -0.5, -0.4], curl: 0.9 },
        armR: { hand: r, pole: [-0.8, -0.6, -0.1], curl: 0.9 },
        legL: { ankle: [0.17, ANKLE, 0.22], yaw: 12 },
        legR: { ankle: [-0.17, ANKLE, -0.12], yaw: 14 },
      };
    },
  },
  /**
   * adubação: tira esterco do cesto pousado à esquerda (evento 'scoop') e o lança em leque sobre a
   * terra à frente e à direita (evento 'toss'), com o giro do tronco acompanhando o arremesso.
   */
  spreadManure: {
    name: 'spreadManure',
    duration: 1.9,
    loop: true,
    events: [{ name: 'scoop', u: 0.28 }, { name: 'toss', u: 0.62 }],
    pose: (u) => {
      const dip = keys(u, [[0, 0.3], [0.2, 1], [0.32, 1], [0.45, 0.2], [1, 0.3]]);
      const swing = keys(u, [[0.3, 0], [0.52, 0.7], [0.62, 1], [0.74, 1.1], [0.9, 0.5], [1, 0]]);
      const left = 1 - swing;
      const rHand: V3 = [0.2 * left - 0.3 * swing, 0.54 - 0.12 * dip + 0.42 * swing, 0.42 + 0.14 * swing];
      const dir: V3 = [-0.2 * left + 0.3 * swing, 0.55 - 0.1 * dip + 0.05 * swing, -0.62 + 0.22 * dip - 0.25 * swing];
      const [l, r] = twoHands(rHand, dir, 0.44);
      return {
        hips: { y: -0.1 - 0.12 * dip, pitch: 10 + 12 * dip - 4 * swing, yaw: 14 * left - 18 * swing },
        spine: { pitch: 12 + 18 * dip - 8 * swing, yaw: 22 * left - 30 * swing, roll: 3 * left - 4 * swing },
        neck: { pitch: -12 * dip + 4 * swing, yaw: -8 * left + 14 * swing },
        armL: { hand: l, pole: [0.7, -0.5, -0.4], curl: 0.9 },
        armR: { hand: r, pole: [-0.8, -0.6, -0.1], curl: 0.9 },
        legL: { ankle: [0.18, ANKLE, 0.18], yaw: 14 },
        legR: { ankle: [-0.18, ANKLE, -0.1], yaw: 16 },
      };
    },
  },
  /**
   * ordenha: ajoelhado atrás da ovelha contida, balde no chão; as mãos espremem as tetas em
   * alternância (eventos 'squirt'), com o tronco inclinado e o olhar baixo.
   */
  milk: {
    name: 'milk',
    duration: 1.2,
    loop: true,
    events: [{ name: 'squirt', u: 0.25 }, { name: 'squirt', u: 0.75 }],
    pose: (u) => {
      const k = kneel(u * 0.25);
      const a = Math.max(0, sin(u * TAU)), b = Math.max(0, -sin(u * TAU));
      return {
        hips: { y: -0.56, pitch: 18, z: -0.12 },
        spine: { pitch: 30 + 1.5 * (a - b), roll: 2 * (a - b) },
        neck: { pitch: -18 },
        armL: { hand: [0.07, 0.31 - 0.11 * b, 0.5 - 0.02 * b], pole: [1, -0.4, 0], curl: 0.35 + 0.6 * b, palm: [-1, 0, 0] },
        armR: { hand: [-0.07, 0.31 - 0.11 * a, 0.5 - 0.02 * a], pole: [-1, -0.4, 0], curl: 0.35 + 0.6 * a, palm: [1, 0, 0] },
        legL: k.legL,
        legR: k.legR,
      };
    },
  },
  /**
   * condução do rebanho: caminhada com o cajado estendido para o lado (direciona as ovelhas) e
   * o braço esquerdo acenando de tempos em tempos.
   */
  herdDrive: {
    name: 'herdDrive',
    duration: 2.2,
    loop: true,
    speed: (WALK.stride * 2) / 2.2,
    pose: (u) => {
      const w = (u * 2) % 1;
      const wave = keys(u, [[0, 0], [0.3, 0], [0.42, 1], [0.54, 0.4], [0.66, 1], [0.8, 0], [1, 0]]);
      const sweep = sin(u * TAU);
      const p = gait(w, WALK, {
        R: { hand: [-0.36 - 0.06 * sweep, 1.08 + 0.04 * sweep, 0.3 + 0.08 * sweep], pole: [-1, -0.6, -0.2], curl: 0.9 },
        L: wave > 0.05 ? { hand: [0.34 + 0.1 * wave, 1.1 + 0.4 * wave, 0.2 + 0.05 * sin(u * TAU * 4)], pole: [1, -0.3, -0.4], curl: 0.2 } : relaxedArm(1, -10 * sin(w * TAU), 14, 0.35),
      });
      p.neck = { ...(p.neck ?? {}), yaw: -14 * sweep + 10 * wave };
      p.spine = { ...(p.spine ?? {}), yaw: -6 * sweep };
      return p;
    },
  },
};
