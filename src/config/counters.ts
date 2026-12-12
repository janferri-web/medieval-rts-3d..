import type { Target } from '../combat/Targets';

/**
 * Vantagens e desvantagens entre unidades (Reinos Rivais, etapa 2) — tabela única usada por todo dano
 * de unidade (golpe, flecha, atropelo, pedra de catapulta) e pela escolha de alvos da IA.
 *
 * O dano final = dano base × multiplicador da classe atacante contra a classe do alvo × (1 − armadura do
 * alvo contra o tipo de dano). Valores de partida ajustados pelas simulações 10×10 (ver `CLAUDE.md`).
 */
export type UnitClass = 'lightInf' | 'heavyInf' | 'spear' | 'archer' | 'lightCav' | 'heavyCav' | 'horseArcher' | 'siege' | 'ship' | 'building';
export type DmgType = 'cut' | 'pierce' | 'crush' | 'siege';

export interface ClassInfo {
  name: string;
  /** tipo de dano que causa */
  dmg: DmgType;
  /** armadura (fração do dano absorvida) contra corpo a corpo, projétil e cerco */
  armor: { melee: number; ranged: number; siege: number };
  /** forte contra / fraco contra (interface) */
  strong: UnitClass[];
  weak: UnitClass[];
}

export const CLASSES: Record<UnitClass, ClassInfo> = {
  lightInf: { name: 'Infantaria leve', dmg: 'cut', armor: { melee: 0.05, ranged: 0.05, siege: 0 }, strong: ['archer', 'siege'], weak: ['heavyInf', 'heavyCav'] },
  heavyInf: { name: 'Espadachim', dmg: 'cut', armor: { melee: 0.15, ranged: 0.25, siege: 0 }, strong: ['spear', 'lightInf', 'archer'], weak: ['heavyCav', 'horseArcher'] },
  spear: { name: 'Lanceiro', dmg: 'pierce', armor: { melee: 0.1, ranged: 0.1, siege: 0 }, strong: ['lightCav', 'heavyCav', 'horseArcher'], weak: ['heavyInf', 'archer'] },
  archer: { name: 'Arqueiro', dmg: 'pierce', armor: { melee: 0, ranged: 0.05, siege: 0 }, strong: ['spear', 'heavyInf', 'lightInf'], weak: ['lightCav', 'heavyCav'] },
  lightCav: { name: 'Cavalaria leve', dmg: 'cut', armor: { melee: 0.1, ranged: 0.2, siege: 0 }, strong: ['archer', 'horseArcher', 'siege'], weak: ['spear'] },
  heavyCav: { name: 'Cavalaria pesada', dmg: 'pierce', armor: { melee: 0.25, ranged: 0.35, siege: 0.1 }, strong: ['heavyInf', 'archer', 'siege'], weak: ['spear'] },
  horseArcher: { name: 'Arqueiro a cavalo', dmg: 'pierce', armor: { melee: 0.05, ranged: 0.1, siege: 0 }, strong: ['spear', 'heavyInf'], weak: ['lightCav', 'archer'] },
  siege: { name: 'Catapulta', dmg: 'siege', armor: { melee: 0, ranged: 0.6, siege: 0 }, strong: ['building', 'spear', 'heavyInf'], weak: ['lightCav', 'heavyCav'] },
  ship: { name: 'Navio', dmg: 'siege', armor: { melee: 0.5, ranged: 0.8, siege: 0 }, strong: ['building'], weak: [] },
  building: { name: 'Edifício', dmg: 'crush', armor: { melee: 0.8, ranged: 0.95, siege: 0 }, strong: [], weak: ['siege'] },
};

/** multiplicador da classe atacante (linha) contra a classe do alvo (coluna); ausente = 1 */
export const MULT: Partial<Record<UnitClass, Partial<Record<UnitClass, number>>>> = {
  // lanceiro: a haste longa pune o cavalo; perde para a espada e para quem atira de longe
  spear: { lightCav: 2.6, heavyCav: 2.6, horseArcher: 2.4, heavyInf: 0.75, lightInf: 0.9, siege: 1.2 },
  // espadachim: infantaria contra infantaria; não aguenta o choque da pesada
  heavyInf: { spear: 1.45, lightInf: 1.3, archer: 1.4, heavyCav: 0.6, lightCav: 0.85, horseArcher: 0.8, siege: 1.5 },
  lightInf: { archer: 1.4, siege: 1.6, heavyCav: 0.6 },
  // arqueiro: castiga a infantaria a distância; as flechas resvalam na cavalaria
  archer: { spear: 1.35, heavyInf: 1.15, lightInf: 1.3, lightCav: 0.55, heavyCav: 0.4, horseArcher: 0.85, siege: 0.4, building: 0.08 },
  // cavalaria leve: caça arqueiros e máquinas, quebra-se nas lanças
  lightCav: { archer: 2.2, horseArcher: 1.6, siege: 2.6, lightInf: 1.2, spear: 0.45, heavyCav: 0.8 },
  // cavalaria pesada: choque contra infantaria e arqueiros; lanças firmes a detêm
  heavyCav: { heavyInf: 1.5, lightInf: 1.6, archer: 2.0, siege: 2.2, horseArcher: 1.3, spear: 0.45 },
  // arqueiro a cavalo: atira e recua da infantaria lenta; a ligeira o alcança
  horseArcher: { spear: 1.6, heavyInf: 1.45, lightInf: 1.4, lightCav: 0.55, archer: 0.7, heavyCav: 0.5, siege: 0.5 },
  // catapulta: edifícios e formações cerradas; inútil contra cavalaria que já chegou
  siege: { building: 1, heavyInf: 1.2, spear: 1.2, archer: 1.1, lightCav: 0.5, heavyCav: 0.5, horseArcher: 0.4 },
};

/** dano causado por cada tipo contra o armamento de defesa: corpo a corpo × projétil × cerco */
const ARMOR_KIND: Record<DmgType, 'melee' | 'ranged' | 'siege'> = { cut: 'melee', pierce: 'melee', crush: 'melee', siege: 'siege' };

type Classy = { kind?: string; mkind?: string; targetKind?: string; unitClass?: UnitClass; mounted?: boolean };

/** classe de uma unidade/alvo do jogo */
export function classOf(t: unknown): UnitClass {
  const u = t as Classy;
  if (u.unitClass) return u.unitClass;
  if (u.targetKind === 'ship') return 'ship';
  if (u.targetKind === 'building') return 'building';
  if (u.mkind === 'lightCav' || u.mkind === 'heavyCav' || u.mkind === 'horseArcher') return u.mkind;
  if (u.kind === 'spearman') return 'spear';
  if (u.kind === 'archer') return 'archer';
  if (u.kind === 'swordsman') return 'heavyInf';
  return 'lightInf';
}

/** multiplicador do atacante contra o alvo (vantagem de classe × armadura do alvo) */
export function counterMul(att: unknown, tgt: Target | unknown, ranged = false): number {
  const a = classOf(att), b = classOf(tgt);
  const m = MULT[a]?.[b] ?? 1;
  const kind = ranged ? 'ranged' : ARMOR_KIND[CLASSES[a].dmg];
  return m * (1 - CLASSES[b].armor[kind]);
}

/** só a vantagem de classe (sem armadura): preferência de alvo da IA */
export function preference(att: unknown, tgt: unknown): number {
  return MULT[classOf(att)]?.[classOf(tgt)] ?? 1;
}
