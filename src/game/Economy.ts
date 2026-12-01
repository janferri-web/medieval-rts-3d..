/** Recursos da economia (contabilizados somente após a entrega física no castelo). */
export type ResourceType = 'wood' | 'gold' | 'iron' | 'clay' | 'food' | 'wool';
export const RESOURCE_TYPES: ResourceType[] = ['wood', 'gold', 'iron', 'clay', 'food', 'wool'];

export class Economy {
  readonly stock: Record<ResourceType, number> = { wood: 0, gold: 0, iron: 0, clay: 0, food: 0, wool: 0 };
  private listeners: ((r: ResourceType, total: number) => void)[] = [];
  onChange(fn: (r: ResourceType, total: number) => void) {
    this.listeners.push(fn);
  }
  deposit(r: ResourceType, amount: number) {
    this.stock[r] += amount;
    for (const l of this.listeners) l(r, this.stock[r]);
  }
}
