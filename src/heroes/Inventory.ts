import type { IconName } from '../ui/Icons';

/** itens que um campeão carrega consigo (troféus de caça, materiais) */
export type ItemId = 'leather' | 'rareMetal';
export const ITEMS: Record<ItemId, { name: string; desc: string; icon: IconName }> = {
  leather: { name: 'Couro de lobo', desc: 'Pele de lobo tirada na floresta. Grossa e resistente, serve para correias, botas e forro de armaduras.', icon: 'leather' },
  rareMetal: { name: 'Metal raro', desc: 'Lingote de metal claro e leve tomado dos bárbaros. O armeiro saberá o que fazer com ele.', icon: 'aeralite' },
};

/** inventário pessoal do campeão (salvo com ele) */
export class Inventory {
  private items = new Map<ItemId, number>();
  /** avisado a cada mudança (interface) */
  onChange?: (id: ItemId, delta: number) => void;

  add(id: ItemId, n = 1) {
    if (n <= 0) return;
    this.items.set(id, this.count(id) + n);
    this.onChange?.(id, n);
  }
  take(id: ItemId, n = 1) {
    const c = this.count(id);
    if (c < n) return false;
    this.items.set(id, c - n);
    this.onChange?.(id, -n);
    return true;
  }
  count(id: ItemId) {
    return this.items.get(id) ?? 0;
  }
  get total() {
    let t = 0;
    for (const v of this.items.values()) t += v;
    return t;
  }
  /** itens com quantidade > 0, na ordem do catálogo */
  list() {
    return (Object.keys(ITEMS) as ItemId[]).filter((k) => this.count(k) > 0).map((k) => ({ id: k, n: this.count(k), ...ITEMS[k] }));
  }
  serialize() {
    return Object.fromEntries(this.items);
  }
  load(d: Record<string, number> | undefined) {
    this.items.clear();
    if (!d) return;
    for (const [k, v] of Object.entries(d)) if (k in ITEMS && v > 0) this.items.set(k as ItemId, v);
  }
}
