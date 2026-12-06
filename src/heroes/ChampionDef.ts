import type { CharacterVariant } from '../units/CharacterAssets';
import type { ToolKind } from '../units/Equipment';
import type { Champion } from './Champion';
import type { Avatar } from '../units/Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import { HERO, KaelStats } from './HeroConfig';

/** habilidades possíveis de um campeão (cada campeão usa as suas) */
export type AbilityId = 'blade' | 'dash' | 'ultimate';

/** estado de uma habilidade para a interface e para a IA */
export interface AbilityState {
  id: AbilityId;
  name: string;
  icon: string;
  energy: number;
  cooldown: number;
  /** recarga restante (s) */
  cd: number;
  /** 0..1 da duração restante (efeito ativo) ou 0 */
  activeK: number;
  /** precisa de mira no chão (segurar e arrastar) */
  aimed: boolean;
}

/** conjunto de habilidades de um campeão (o "kit"): cada campeão elemental traz o seu */
export interface ChampionKit {
  readonly abilities: AbilityState[];
  /** usa a habilidade (com ponto de mira, se precisar); falso = recusada */
  use(id: AbilityId, aim?: { x: number; z: number }): boolean;
  /** pode usar agora (energia, recarga, estado do campeão) */
  canUse(id: AbilityId): boolean;
  update(dt: number): void;
  /** eventos de clipe dos clipes das habilidades */
  onAnim(name: string, clip: string): void;
  /** multiplicador de dano dos golpes (efeitos ativos) e golpe elemental */
  strike(base: number): { elemental: number; stun: number } | null;
  /** IA: decide o uso de habilidades (nunca a suprema sem autorização) */
  think(dt: number): void;
  /** cancela o que estiver em curso (atordoado, incapacitado) */
  interrupt(): void;
  /** em uso: bloqueia locomoção e ataques normais */
  readonly busy: boolean;
  serialize(): Record<string, number>;
  load(d: Record<string, number>): void;
}

/**
 * Definição de um campeão elemental: modelo, espada, prefixo dos clipes, atributos e kit.
 * Hoje só Kael (raio); a estrutura aceita outros campeões (ex.: água, fogo) sem mudar o sistema.
 */
export interface ChampionDef {
  id: string;
  name: string;
  title: string;
  variant: CharacterVariant;
  sword: ToolKind;
  /** prefixo dos clipes (klIdle, klWalk, klAtk1...) */
  clips: string;
  stats: KaelStats;
  /** cor do elemento (interface) */
  color: string;
  kit: (c: Champion) => ChampionKit;
  /** classe própria do campeão (padrão: `Champion`) */
  create?: (def: ChampionDef, avatar: Avatar, nav: NavGrid, world: WorldMap) => Champion;
}

const registry = new Map<string, ChampionDef>();
export const Champions = {
  register(d: ChampionDef) {
    registry.set(d.id, d);
  },
  get(id: string) {
    const d = registry.get(id);
    if (!d) throw new Error('campeão inexistente: ' + id);
    return d;
  },
  all() {
    return [...registry.values()];
  },
};

export { HERO };
