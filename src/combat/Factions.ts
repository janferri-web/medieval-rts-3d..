import type { FactionId } from './Targets';

/** Relação do reino com a tribo de Tharok (arco 1, removido: fica sempre neutra). */
export type TribeStance = 'neutral' | 'war' | 'allied';

/**
 * Diplomacia: quem ataca quem automaticamente.
 *  - reino × invasores (etapa 3): sempre hostis;
 *  - reino × tribo: neutros até o reino atacar (guerra); aliados depois da rendição de Tharok;
 *  - lobos ('wild'): hostis a todos (a alcateia só persegue dentro do próprio território).
 */
export const Diplomacy = {
  tribe: 'neutral' as TribeStance,
  /** campanha: assalto à capital de Ravian (reino × País do Vento hostis) */
  windWar: false,
  hostile(a: FactionId, b: FactionId): boolean {
    if (a === b) return false;
    if (a === 'wild' || b === 'wild') return true;
    const pair = (x: FactionId, y: FactionId) => (a === x && b === y) || (a === y && b === x);
    if (pair('kingdom', 'barbarians')) return this.tribe === 'war';
    if (pair('invaders', 'barbarians')) return true;
    // campanha: as forças de Ravian não atacam o próprio povo; o País do Vento só entra em guerra no assalto final
    if (pair('wind', 'ravian')) return false;
    if (pair('kingdom', 'wind')) return this.windWar;
    // País do Vento: neutro com o reino e com a tribo; hostil a invasores e feras
    if (a === 'wind' || b === 'wind') return a === 'invaders' || b === 'invaders';
    return true;
  },
};
