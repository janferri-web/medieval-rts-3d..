import { keys, type Pose, type V3 } from "./Pose";
import type { ClipDef } from "./ClipLibrary";
import { stance, shieldArm, swordArm } from "./MilitaryClips";

// Poses em metros no esqueleto de referência. A antecipação carrega o pé de
// trás. O apoio dianteiro freia o corpo. O contato é comum à simulação e ao mixer.
type Frame = [number, number, number, number, number, V3, V3, V3];
type Hand = "seal" | "sword" | "guard";
function technique(
  name: string,
  duration: number,
  hand: Hand,
  frames: Frame[],
): ClipDef {
  return {
    name,
    duration,
    loop: false,
    events: [{ name: "impact", u: 0.72 }],
    pose(u): Pose {
      // Hermite monotônica preserva a velocidade entre poses sem ultrapassar
      // os limites das articulações. Quadril inicia o giro antes do punho.
      function track(c: number, time: number, axis = 0) {
        const at = (j: number) => {
          const value = frames[j][c];
          return typeof value === "number" ? value : value[axis];
        };
        const end = frames.length - 1;
        if (time <= 0) return at(0);
        if (time >= 1) return at(end);
        let i = 0;
        while (i < end - 1 && time > frames[i + 1][0]) i++;
        const d = (j: number) =>
          (at(j + 1) - at(j)) / (frames[j + 1][0] - frames[j][0]);
        const slope = (j: number) => {
          if (j === 0 || j === end) return 0;
          const a = d(j - 1),
            b = d(j);
          return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
        };
        const duration = frames[i + 1][0] - frames[i][0];
        const a = (time - frames[i][0]) / duration,
          b = 1 - a;
        return (
          (1 + 2 * a) * b * b * at(i) +
          (3 - 2 * a) * a * a * at(i + 1) +
          duration * a * b * (b * slope(i) - a * slope(i + 1))
        );
      }
      const lead = Math.sin(Math.PI * u) * 0.046;
      const v = (c: number, dt = 0): V3 => [
        track(c, u + dt, 0),
        track(c, u + dt, 1),
        track(c, u + dt, 2),
      ];
      const shift = track(1, u + lead),
        bend = track(2, u + lead * 0.7),
        turn = track(3, u + lead * 0.42),
        lean = track(4, u);
      const left = v(5, lead * 0.18),
        right = v(6),
        blade = v(7, -lead * 0.49);
      const flex =
        name === "sandGrip"
          ? keys(u, [
              [0, 0.35],
              [0.3, 0.05],
              [0.64, 0.08],
              [0.72, 0.98],
              [0.9, 0.95],
              [1, 0.4],
            ])
          : name === "tideDragon"
            ? keys(u, [
                [0, 0.38],
                [0.16, 0.7],
                [0.3, 0.2],
                [0.44, 0.75],
                [0.6, 0.55],
                [0.72, 0.04],
                [0.88, 0.1],
                [1, 0.4],
              ])
            : name === "sandBind"
          ? keys(u, [
              [0, 0.33],
              [0.48, 0.06],
              [0.66, 0.41],
              [0.72, 0.95],
              [0.84, 0.9],
              [1, 0.38],
            ])
          : keys(u, [
              [0, 0.38],
              [0.45, 0.78],
              [0.7, 0.12],
              [0.82, 0.2],
              [1, 0.42],
            ]);
      const stanceWidth = hand === "seal" ? 0.23 : 0.19;
      return {
        ...stance(stanceWidth, 0.29, -0.26, 22),
        hips: {
          y: -bend,
          z: shift,
          yaw: track(3, u + lead) * 0.34,
          roll: turn * 0.045,
        },
        spine: { pitch: lean, yaw: turn * 0.66, roll: shift * 13 },
        neck: { yaw: -turn * 0.62, pitch: -lean * 0.63 },
        head: { yaw: -turn * 0.18, pitch: -lean * 0.13 },
        armL:
          hand === "guard"
            ? shieldArm(left, [1, -0.3, -0.3], true)
            : {
                hand: left,
                pole: [1, -0.35, -0.25],
                palm: [-0.72, -0.25, 0.4],
                fingers: [0.08, 0.92, 0.38],
                curl: flex,
              },
        armR:
          hand === "seal"
            ? {
                hand: right,
                pole: [-1, -0.4, -0.3],
                palm: [0.72, -0.25, 0.4],
                fingers: [-0.08, 0.92, 0.38],
                curl: flex,
              }
            : swordArm(right, blade, [0, -1, 0.07], [-1, -0.4, -0.25]),
      };
    },
  };
}
const ready: Frame = [
  0,
  0,
  0.06,
  6,
  6,
  [0.23, 1.11, 0.27],
  [-0.28, 1, 0.2],
  [0.12, 0.44, 1],
];
const rest: Frame = [1, ...ready.slice(1)] as Frame;
const empty: V3 = [0, 0, 1];
export const SEAL_CLIPS: Record<string, ClipDef> = {
  // Aurel abaixa o centro de gravidade, some e reaparece terminando o arco.
  drawWeapon: technique("drawWeapon", 0.38, "sword", [
    ready,
    [0.25, -0.02, 0.08, 10, 3, [0.36, 1.66, 0.05], [-0.14, 1.12, 0.31], empty],
    [
      0.55,
      0.02,
      0.1,
      -19,
      8,
      [0.33, 1.7, -0.08],
      [0.16, 1.03, 0.19],
      [0, -0.8, -0.35],
    ],
    [
      0.76,
      0.03,
      0.09,
      -9,
      7,
      [0.32, 1.31, 0.12],
      [-0.11, 1.35, 0.43],
      [0.46, -0.49, 0.6],
    ],
    rest,
  ]),
  tideCut: technique("tideCut", 0.76, "guard", [
    ready,
    [
      0.35,
      -0.11,
      0.19,
      40,
      15,
      [0.17, 1.19, 0.37],
      [-0.49, 1.23, -0.08],
      [-1, 0.22, -0.17],
    ],
    [
      0.56,
      -0.04,
      0.23,
      27,
      20,
      [0.33, 1.06, 0.26],
      [-0.6, 1.21, 0.03],
      [-0.86, 0.27, 0.46],
    ],
    [
      0.72,
      0.16,
      0.18,
      -22,
      17,
      [0.42, 1.17, -0.06],
      [-0.08, 1.19, 0.76],
      [0.34, 0.04, 1],
    ],
    [
      0.84,
      0.13,
      0.14,
      -39,
      14,
      [0.45, 1.09, -0.08],
      [0.22, 1.07, 0.57],
      [0.98, -0.18, 0.28],
    ],
    rest,
  ]),
  // A invocação nasce de mãos unidas e acompanha a abertura dos braços.
  tideCall: technique("tideCall", 1.53, "seal", [
    ready,
    [0.24, -0.06, 0.13, 0, 12, [0.11, 1.18, 0.43], [-0.11, 1.18, 0.43], empty],
    [0.55, -0.08, 0.19, 0, 7, [0.065, 1.43, 0.37], [-0.065, 1.43, 0.37], empty],
    [0.72, 0.08, 0.07, 0, 4, [0.51, 1.4, 0.48], [-0.51, 1.4, 0.48], empty],
    [0.83, 0.09, 0.07, 0, 2, [0.68, 1.32, 0.26], [-0.68, 1.32, 0.26], empty],
    rest,
  ]),
  // Dragão d'água: três selos rápidos diante do peito, mãos recolhidas
  // ao quadril e as duas palmas lançadas à frente no instante do jato.
  tideDragon: technique("tideDragon", 0.8, "seal", [
    ready,
    [0.16, -0.02, 0.1, 4, 8, [0.06, 1.3, 0.33], [-0.06, 1.3, 0.33], empty],
    [0.3, -0.03, 0.12, -6, 9, [0.03, 1.43, 0.3], [-0.09, 1.37, 0.35], empty],
    [0.44, -0.04, 0.16, 6, 10, [0.08, 1.2, 0.37], [-0.06, 1.23, 0.33], empty],
    [0.6, -0.11, 0.2, 36, 13, [-0.04, 1.06, -0.03], [-0.26, 1.0, -0.02], empty],
    [0.72, 0.19, 0.1, -9, -6, [0.14, 1.36, 0.73], [-0.14, 1.36, 0.73], empty],
    [0.86, 0.15, 0.11, -6, -3, [0.16, 1.32, 0.67], [-0.16, 1.32, 0.67], empty],
    rest,
  ]),
  // Mão do deserto: a palma aberta sobe e se estende; no impacto o punho
  // fecha e o braço arranca o alvo de volta para junto de Nadir.
  sandGrip: technique("sandGrip", 0.86, "seal", [
    ready,
    [0.25, 0.02, 0.1, 12, 6, [0.22, 1.14, 0.28], [-0.2, 1.56, 0.6], empty],
    [0.5, 0.08, 0.14, 6, 12, [0.26, 1.05, 0.2], [-0.15, 1.42, 0.8], empty],
    [0.72, 0.06, 0.16, 2, 14, [0.25, 1.06, 0.2], [-0.16, 1.3, 0.75], empty],
    [0.86, -0.14, 0.12, 26, -5, [0.27, 1.1, 0.24], [-0.3, 1.12, -0.04], empty],
    rest,
  ]),
  // Investida relâmpago: Elara afunda, leva a lâmina para trás e dispara
  // num corte baixo que atravessa a linha e termina do outro lado do corpo.
  voltRush: technique("voltRush", 0.72, "sword", [
    ready,
    [
      0.3,
      -0.1,
      0.22,
      40,
      22,
      [0.3, 1.15, 0.36],
      [-0.38, 0.95, -0.34],
      [0.05, -0.2, -1],
    ],
    [
      0.56,
      -0.13,
      0.27,
      44,
      26,
      [0.32, 1.12, 0.38],
      [-0.4, 0.92, -0.38],
      [0.08, -0.25, -1],
    ],
    [
      0.64,
      0.06,
      0.24,
      18,
      30,
      [0.26, 1.08, 0.2],
      [-0.3, 1.0, 0.3],
      [0.3, 0, 1],
    ],
    [
      0.72,
      0.2,
      0.2,
      -34,
      24,
      [0.12, 1.12, -0.1],
      [0.25, 1.15, 0.7],
      [1, 0.05, 0.3],
    ],
    [
      0.86,
      0.16,
      0.16,
      -40,
      14,
      [0.1, 1.1, -0.12],
      [0.4, 1.2, 0.4],
      [0.9, 0.1, -0.3],
    ],
    rest,
  ]),
  // Nadir ergue a areia com as palmas e fecha o punho na segunda pulsação.
  sandLift: technique("sandLift", 0.76, "seal", [
    ready,
    [0.33, -0.08, 0.24, 15, 23, [0.42, 0.75, 0.33], [-0.38, 0.79, 0.34], empty],
    [0.57, 0.04, 0.17, 5, 14, [0.37, 1.06, 0.55], [-0.36, 1.05, 0.56], empty],
    [0.72, 0.09, 0.07, -4, 1, [0.22, 1.57, 0.47], [-0.24, 1.54, 0.51], empty],
    [0.86, 0.07, 0.1, -7, 5, [0.13, 1.42, 0.45], [-0.13, 1.39, 0.45], empty],
    rest,
  ]),
  sandBind: technique("sandBind", 1.26, "seal", [
    ready,
    [0.27, -0.08, 0.16, 27, 9, [0.52, 1.38, 0.28], [-0.51, 1.02, 0.04], empty],
    [
      0.53,
      -0.03,
      0.09,
      -12,
      -4,
      [0.64, 1.68, 0.24],
      [-0.62, 1.65, 0.27],
      empty,
    ],
    [0.72, 0.13, 0.22, -6, 21, [0.11, 1.07, 0.63], [-0.11, 1.07, 0.63], empty],
    [0.86, 0.12, 0.23, 0, 22, [0.09, 0.97, 0.57], [-0.09, 0.97, 0.57], empty],
    rest,
  ]),
  // Elara recolhe o cotovelo, transfere o peso e estende a espada à frente.
  voltDrive: technique("voltDrive", 1.01, "sword", [
    ready,
    [
      0.27,
      -0.12,
      0.18,
      36,
      14,
      [0.23, 1.18, 0.44],
      [-0.38, 0.93, -0.13],
      [0.08, 0.14, 1],
    ],
    [
      0.46,
      -0.06,
      0.1,
      27,
      -8,
      [0.38, 1.37, 0.37],
      [-0.35, 1.86, 0.04],
      [0.05, 1, -0.37],
    ],
    [
      0.59,
      0.03,
      0.065,
      5,
      4,
      [0.47, 1.4, 0.2],
      [-0.22, 1.98, 0.33],
      [0.12, 0.96, 0.31],
    ],
    [
      0.72,
      0.19,
      0.19,
      -30,
      25,
      [0.45, 1.08, -0.24],
      [-0.14, 1.19, 0.81],
      [0.04, 0.01, 1],
    ],
    [
      0.82,
      0.16,
      0.18,
      -26,
      19,
      [0.44, 1.06, -0.16],
      [-0.18, 1.15, 0.73],
      [0.07, -0.03, 1],
    ],
    rest,
  ]),
  falconCall: technique("falconCall", 1.51, "seal", [
    ready,
    [0.25, -0.06, 0.13, 20, 6, [0.14, 1.19, 0.35], [-0.13, 1.18, 0.35], empty],
    [0.5, -0.08, 0.04, 13, -12, [0.56, 1.28, 0.19], [-0.22, 2.01, 0.11], empty],
    [0.64, 0.04, 0.09, -5, 1, [0.48, 1.19, 0.11], [-0.24, 1.83, 0.46], empty],
    [0.72, 0.14, 0.2, -21, 22, [0.42, 1, -0.06], [-0.1, 1.15, 0.79], empty],
    [0.82, 0.14, 0.21, -24, 21, [0.4, 0.96, -0.1], [-0.12, 0.97, 0.74], empty],
    rest,
  ]),
};
