/**
 * Valores de balanceamento da economia e do trabalho.
 * Ajuste aqui (sem mexer na lógica) para calibrar a jogabilidade.
 */
export const BALANCE = {
  /** capacidade de transporte por viagem */
  carry: { wood: 10, gold: 8, iron: 8, clay: 10 },
  /** quantidade inicial em cada depósito */
  deposit: { gold: 1200, iron: 1500, clay: 2000 },
  /** madeira por árvore (multiplicada pela escala da árvore) */
  woodPerTree: 60,
  /** golpes de machado para derrubar uma árvore */
  chopsToFell: 7,
  /** golpes para cortar um trecho do tronco caído */
  chopsPerCut: 3,
  /** golpes de picareta por carga */
  minePerLoad: 4,
  /** pazadas por carga de argila */
  digPerLoad: 3,
  /** multiplicador global de velocidade de extração (animações) */
  workSpeed: 1.0,
  /** velocidades de deslocamento (m/s) */
  walkSpeed: 1.35,
  carrySpeed: 1.1,
  runSpeed: 3.6,
  /** raio de colisão dos personagens */
  unitRadius: 0.38,
} as const;
