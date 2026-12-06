/**
 * Heróis jogáveis — todo o balanceamento (atributos, custos, durações, recargas, câmera, IA e
 * reforços da tribo aliada). Valores em segundos, metros e pontos.
 */
export const HERO = {
  kael: {
    /** atributos-base */
    vitality: 620,
    energy: 100,
    stamina: 100,
    /** recuperação por segundo (dentro / fora de combate) */
    regen: {
      vitality: [0.8, 6],
      energy: [1.2, 4.5],
      stamina: [9, 22],
      /** segundos sem receber nem causar dano para contar como "fora de combate" */
      calm: 5,
    },
    /** custos de resistência física */
    staminaCost: { attack: [9, 10, 16], dodge: 22, jump: 10, sprintPerSec: 7, blockPerHit: 14, blockPerSec: 2.5 },
    /** velocidades (m/s); sem resistência a guarda quebra (cambaleia) e a corrida vira trote */
    walkSpeed: 1.98,
    runSpeed: 4.6,
    /** combo de três golpes: dano, alcance (m), arco (rad, metade), janela para encadear (s) */
    combo: [
      { dmg: 46, reach: 2.35, arc: 1.15, stun: 0 },
      { dmg: 52, reach: 2.35, arc: 1.2, stun: 0 },
      { dmg: 84, reach: 2.6, arc: 1.35, stun: 0.6, heavy: true },
    ],
    comboWindow: 0.45,
    /** bloqueio: arco frontal protegido (rad, metade) e fração do dano que passa */
    blockArc: 1.2,
    blockLeak: 0.12,
    /** esquiva: distância (m), duração (s) e invulnerabilidade (s, a partir do início) */
    dodge: { dist: 3.4, dur: 0.55, iframes: 0.34 },
    /** pulo: preparo (agacha, s), velocidade vertical de saída (m/s), gravidade (m/s²), controle no ar
     *  (resposta da direção), fração do impulso horizontal mantida e aterrissagem (s) */
    jump: { prep: 0.13, vy: 4.4, g: 15, airCtl: 2.2, carry: 0.95, land: 0.3 },
    /** reação a golpes: dano mínimo para cambalear; atordoamento recebido é reduzido */
    flinchDamage: 30,
    stunResist: 0.6,
    /** incapacitação: fica caído, depois recupera-se no Salão Real */
    downTime: 6,
    recoverTime: 45,
    /** mira assistida: raio e cone (rad, metade) em que o golpe corrige a direção para o inimigo */
    assist: { range: 4.2, cone: 0.9, turn: 0.55 },
  },
  /** Lâmina da Tempestade (Kael) */
  blade: { duration: 12, bonus: 0.6, energy: 20, cooldown: 30, stun: 1.1, chance: 0.5 },
  /** Investida Relâmpago */
  dash: { energy: 15, cooldown: 20, dist: 11, speed: 12, windup: 0.32, dmg: 95, radius: 2.2, stun: 0.9, pathDmg: 30 },
  /** Fúria Celestial (habilidade suprema) */
  ultimate: { energy: 60, cooldown: 120, prepare: 3, range: 30, radius: 7.5, dmg: 190, falloff: 0.6, stun: 3.2, maxTargets: 14 },
  /** câmera em terceira pessoa */
  camera: { dist: 5.2, height: 1.75, pitch: 14, minPitch: -12, maxPitch: 55, fov: 52, transition: 1.25, sensitivity: 0.0062 },
  /** primeira pessoa (arco a bordo): campo de visão, sensibilidade relativa, limites de inclinação (graus; negativo = para cima), suavização do olhar */
  firstPerson: { fov: 62, sensitivity: 0.72, minPitch: -40, maxPitch: 45, blend: 6, eyeSmooth: 14, near: 0.05 },
  /** IA no modo estratégico */
  ai: { aggro: 26, guardRadius: 38, patrol: 22, follow: 4.5, bladeHp: 0.85, dashMin: 6, dashMax: 11, retreatHp: 0.18 },
  /** Pergaminho do Raio (Universidade): bônus na recuperação da energia de Kael */
  scrollEnergy: 0.25,
  /** reforços da tribo aliada quando o reino é atacado */
  allies: { squad: 6, detect: 70, cooldown: 90, minThreat: 2, returnAfter: 20 },
};

export type KaelStats = typeof HERO.kael;
