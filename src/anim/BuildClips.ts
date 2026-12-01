import { keys, V3 } from './Pose';
import type { ClipDef } from './ClipLibrary';

/**
 * Animações de construção e ofícios (etapa 5) — mesmo sistema de poses com IK.
 * Coordenadas do corpo de referência: x = esquerda do personagem, y = altura, z = frente.
 */
const TAU = Math.PI * 2;
const ANKLE = 0.075;
const sin = Math.sin;

export const BUILD_CLIPS: Record<string, ClipDef> = {
  /**
   * martelar em pé (paredes, estrutura, bigorna): a mão esquerda segura a peça/prego, a direita ergue o
   * martelo acima do ombro e golpeia à altura do peito/cintura (evento 'impact' em u=0,52)
   */
  hammer: {
    name: 'hammer',
    duration: 0.95,
    loop: true,
    events: [{ name: 'impact', u: 0.52 }],
    pose: (u) => {
      const up = keys(u, [[0, 0.15], [0.32, 1], [0.44, 0.85], [0.52, 0], [0.62, 0.05], [1, 0.15]]);
      const hit = keys(u, [[0.44, 0], [0.52, 1], [0.6, 0.6], [0.8, 0]]);
      const hand: V3 = [-0.16 - 0.04 * up, 1.0 + 0.55 * up, 0.5 - 0.22 * up];
      return {
        hips: { y: -0.03 - 0.015 * hit, pitch: 4 + 3 * hit, yaw: 6 },
        spine: { pitch: 6 - 4 * up + 7 * hit, yaw: -8 * up + 4 },
        neck: { pitch: -12, yaw: 6 },
        armL: { hand: [0.12, 0.98, 0.5], pole: [1, -0.5, -0.3], curl: 0.85 },
        armR: { hand, pole: [-1, -0.6, -0.4], curl: 0.95 },
        legL: { ankle: [0.17, ANKLE, 0.14], yaw: 10 },
        legR: { ankle: [-0.17, ANKLE, -0.14], yaw: 10 },
      };
    },
  },
  /** martelar ajoelhado (fundação, piso): golpes rentes ao chão */
  hammerLow: {
    name: 'hammerLow',
    duration: 1.05,
    loop: true,
    events: [{ name: 'impact', u: 0.55 }],
    pose: (u) => {
      const up = keys(u, [[0, 0.1], [0.34, 1], [0.46, 0.8], [0.55, 0], [0.66, 0.05], [1, 0.1]]);
      const hit = keys(u, [[0.46, 0], [0.55, 1], [0.64, 0.5], [0.85, 0]]);
      return {
        hips: { y: -0.5, pitch: 18 + 3 * hit, z: -0.1 },
        spine: { pitch: 28 - 8 * up + 6 * hit, yaw: -6 * up },
        neck: { pitch: -22 },
        armL: { hand: [0.12, 0.2, 0.52], pole: [1, 0, 0.2], curl: 0.8 },
        armR: { hand: [-0.14, 0.24 + 0.62 * up, 0.55 - 0.15 * up], pole: [-1, -0.4, -0.3], curl: 0.95 },
        legL: { ankle: [0.2, ANKLE, 0.04 + 0.08], yaw: 20, pole: [0.5, 0, 1] },
        legR: { ankle: [-0.2, ANKLE, -0.06], yaw: 20, pole: [-0.5, 0, 1] },
      };
    },
  },
  /** ferreiro na bigorna: martelo pesado com as duas fases (ergue alto, golpeia) e pausa para virar a peça */
  smith: {
    name: 'smith',
    duration: 2.4,
    loop: true,
    events: [{ name: 'impact', u: 0.26 }, { name: 'impact', u: 0.62 }],
    pose: (u) => {
      const a = keys(u, [[0, 0.1], [0.16, 1], [0.26, 0], [0.33, 0.1], [0.52, 1], [0.62, 0], [0.7, 0.1], [0.85, 0.2], [1, 0.1]]);
      const turn = keys(u, [[0.7, 0], [0.8, 1], [0.92, 1], [1, 0]]);
      return {
        hips: { y: -0.04, pitch: 6, yaw: 4 },
        spine: { pitch: 10 - 5 * a, yaw: -6 * a + 6 * turn },
        neck: { pitch: -18 },
        armL: { hand: [0.14 - 0.05 * turn, 0.9 + 0.06 * turn, 0.48], pole: [1, -0.5, -0.2], curl: 0.9 },
        armR: { hand: [-0.17, 0.92 + 0.62 * a, 0.5 - 0.25 * a], pole: [-1, -0.6, -0.4], curl: 0.95 },
        legL: { ankle: [0.18, ANKLE, 0.12], yaw: 8 },
        legR: { ankle: [-0.18, ANKLE, -0.15], yaw: 8 },
      };
    },
  },
  /** estivador: ergue a carga do chão até o ombro (evento 'grab'), parado */
  liftCrate: {
    name: 'liftCrate',
    duration: 1.4,
    loop: false,
    events: [{ name: 'grab', u: 0.4 }],
    pose: (u) => {
      const down = keys(u, [[0, 0], [0.38, 1], [0.5, 0.9], [1, 0]]);
      const b = sin(u * TAU) * 0;
      return {
        hips: { y: -0.32 * down + b, pitch: 20 * down, z: -0.08 * down },
        spine: { pitch: 4 + 26 * down },
        neck: { pitch: -10 * down },
        armL: { hand: [0.2, 1.02 - 0.7 * down, 0.3 + 0.15 * down], pole: [1, 0, 0.2], curl: 0.8 },
        armR: { hand: [-0.2, 1.02 - 0.7 * down, 0.3 + 0.15 * down], pole: [-1, 0, 0.2], curl: 0.8 },
        legL: { ankle: [0.18, ANKLE, 0.08], yaw: 12, pole: [0.4, 0, 1] },
        legR: { ankle: [-0.18, ANKLE, -0.06], yaw: 12, pole: [-0.4, 0, 1] },
      };
    },
  },
};
