import type { FactionId } from './Targets';

/** Relação do reino com a tribo de Tharok (arco 1, removido: fica sempre neutra). */
export type TribeStance = 'neutral' | 'war' | 'allied';

/**
 * Diplomacia: quem ataca quem automaticamente.
 *  - reino × invasores (etapa 3): sempre hostis;
 *  - reino × tribo: neutros até o reino atacar (guerra); aliados depois da rendição de Tharok;
 *  - lobos ('wild'): hostis a todos (a alcateia só persegue dentro do próprio território).
 */
/** reinos rivais (Reinos Rivais): Aldeia da Areia e Reino do Falcão */
export const RIVAL_FACTIONS = new Set<FactionId>(['areia', 'falcao']);
/** reinos que disputam o mapa (o jogador e os rivais) */
export const REALMS: FactionId[] = ['kingdom', 'areia', 'falcao'];

export const Diplomacy = {
  tribe: 'neutral' as TribeStance,
  /** relógio da partida (s de jogo ativo) e tréguas entre pares de reinos (até o instante dado) */
  now: 0,
  peace: {} as Record<string, number>,
  pairKey(a: FactionId, b: FactionId) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  },
  /** trégua entre dois reinos até `until` (s de jogo) */
  setPeace(a: FactionId, b: FactionId, until: number) {
    this.peace[this.pairKey(a, b)] = until;
  },
  atPeace(a: FactionId, b: FactionId) {
    const t = this.peace[this.pairKey(a, b)];
    return t !== undefined && this.now < t;
  },
  /** campanha: assalto à capital de Ravian (reino × País do Vento hostis) */
  windWar: false,
  hostile(a: FactionId, b: FactionId): boolean {
    if (a === b) return false;
    if (a === 'wild' || b === 'wild') return true;
    // reinos rivais: guerra por padrão (tréguas curtas possíveis); a Areia governa o povo do Vento
    if (RIVAL_FACTIONS.has(a) || RIVAL_FACTIONS.has(b)) {
      if ((a === 'areia' && b === 'wind') || (a === 'wind' && b === 'areia')) return false;
      if (a === 'wind' || b === 'wind') return false;
      return !this.atPeace(a, b);
    }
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
