import { BALANCE } from '../config/balance';

/**
 * Recursos físicos do reino (contabilizados somente após a entrega física).
 * O caixa monetário (`coins`) é separado do ouro extraído (`gold`, mercadoria exportável).
 */
export type ResourceType = 'wood' | 'iron' | 'clay' | 'gold' | 'potato' | 'quinoa' | 'barley' | 'fava' | 'wool' | 'milk' | 'manure' | 'aeralite' | 'millet' | 'sorghum' | 'dates' | 'sulfur';
export const RESOURCE_TYPES: ResourceType[] = ['wood', 'iron', 'clay', 'gold', 'potato', 'quinoa', 'barley', 'fava', 'milk', 'wool', 'manure', 'aeralite'];
/** produtos do País do Vento (só nos estoques do Vento; o reino não os recebe) */
export const WIND_RESOURCES: ResourceType[] = ['millet', 'sorghum', 'dates'];
export const CROP_RESOURCES: ResourceType[] = ['potato', 'quinoa', 'barley', 'fava'];
/** alimentos da população (cultivos + leite) */
export const FOOD_RESOURCES: ResourceType[] = ['potato', 'quinoa', 'barley', 'fava', 'milk'];
/** mercadorias negociáveis no Porto e no Mercado (o esterco é só para adubação) */
export const TRADE_TYPES: ResourceType[] = RESOURCE_TYPES.filter((r) => r !== 'manure' && r !== 'aeralite');
/** recursos especiais: nunca infinitos no modo de teste (a missão exige extraí-los) */
export const SPECIAL_RESOURCES: ResourceType[] = ['aeralite'];
export const RES_NAMES: Record<ResourceType, string> = {
  wood: 'Madeira', iron: 'Ferro', clay: 'Argila', gold: 'Ouro bruto', potato: 'Batata', quinoa: 'Quinoa', barley: 'Cevada', fava: 'Fava', wool: 'Lã', milk: 'Leite', manure: 'Esterco', aeralite: 'Aeralita', millet: 'Painço', sorghum: 'Sorgo', dates: 'Tâmaras', sulfur: 'Enxofre',
};
export const isFood = (r: ResourceType) => FOOD_RESOURCES.includes(r);

/** custo; `food` = alimento genérico (tirado das culturas proporcionalmente ao estoque) */
export type Cost = Partial<Record<ResourceType | 'coins' | 'food', number>>;
export const emptyStock = (): Record<ResourceType, number> => ({ wood: 0, iron: 0, clay: 0, gold: 0, potato: 0, quinoa: 0, barley: 0, fava: 0, wool: 0, milk: 0, manure: 0, aeralite: 0, millet: 0, sorghum: 0, dates: 0, sulfur: 0 });

/**
 * Economia do reino:
 * - `stock`: estoque do reino (Salão Real/Armazém; antes do Salão, a área de armazenamento do Porto) —
 *   tudo o que foi entregue conta aqui na hora, inclusive a parcela que ainda vai ser exportada;
 * - `exportQueue`: reserva DENTRO de `stock` (parcela destinada à exportação). Só sai do estoque quando
 *   um carregador a leva ao Porto (ou, antes do Salão, quando o estivador a recolhe para o navio);
 * - `portStock`: mercadorias no armazém do Porto (ainda não vendidas);
 * - `shipCargo`: carga já embarcada no cargueiro (vendida somente na partida).
 * Nenhum recurso existe em dois lugares ao mesmo tempo: cada transferência tira de um e põe no outro.
 */
export class Economy {
  readonly stock = emptyStock();
  /** desvio das entregas (aldeia ocupada); null = normal */
  divert: ((r: ResourceType, amount: number) => void) | null = null;
  readonly exportQueue = emptyStock();
  readonly portStock = emptyStock();
  readonly shipCargo = emptyStock();
  /** quantidade em trânsito (nas mãos de carregadores entre o Salão e o Porto, ou do armazém ao navio) */
  readonly inTransit = emptyStock();
  coins = 0;
  /** fração de cada recurso destinada à exportação (o resto fica para consumo interno) */
  readonly exportShare: Record<ResourceType, number> = { wood: 0, iron: 0, clay: 0, gold: 0.5, potato: 0, quinoa: 0.2, barley: 0, fava: 0, wool: 0.6, milk: 0, manure: 0, aeralite: 0, millet: 0, sorghum: 0, dates: 0, sulfur: 0 };
  /** o armazém atual é o próprio Porto (antes do Salão Real): exportação vai direto ao armazém do Porto */
  storeIsPort = true;
  private listeners: (() => void)[] = [];
  onChange(fn: () => void) {
    this.listeners.push(fn);
  }
  changed() {
    for (const l of this.listeners) l();
  }

  /** Entrega física no armazém: tudo entra no estoque; a parcela de exportação fica reservada nele. */
  deposit(r: ResourceType, amount: number) {
    if (amount <= 0) return;
    // aldeia ocupada (Coroa Cativa): o que se entrega vai para o ocupante, não para o estoque
    if (this.divert) return this.divert(r, amount);
    this.stock[r] += amount;
    this.exportQueue[r] += amount * this.exportShare[r];
    this.changed();
  }

  /** reserva de exportação ainda disponível no estoque (gastos podem consumir a reserva) */
  reserved(r: ResourceType) {
    return Math.max(0, Math.min(this.exportQueue[r], this.stock[r]));
  }
  /** parte livre para consumo interno */
  free(r: ResourceType) {
    return Math.max(0, this.stock[r] - this.exportQueue[r]);
  }
  /** a reserva nunca passa do estoque (um gasto do jogador tira dela) */
  private clampReserve() {
    for (const r of RESOURCE_TYPES) if (this.exportQueue[r] > this.stock[r]) this.exportQueue[r] = Math.max(0, this.stock[r]);
  }
  /** carregador pega um lote da reserva de exportação: sai do estoque e vai para as mãos dele */
  takeExport(r: ResourceType, max: number) {
    const n = Math.min(this.reserved(r), max);
    if (n <= 0) return 0;
    this.stock[r] -= n;
    this.exportQueue[r] -= n;
    this.inTransit[r] += n;
    this.changed();
    return n;
  }
  /** lote devolvido (carregador dispensado): volta ao estoque e à reserva */
  returnExport(r: ResourceType, n: number) {
    this.inTransit[r] -= n;
    this.stock[r] += n;
    this.exportQueue[r] += n;
    this.changed();
  }
  /**
   * Antes do Salão Real o Porto é o armazém: a reserva de exportação sai do estoque e passa ao armazém
   * do Porto quando o estivador vai embarcar (ou quando o Salão fica pronto).
   */
  releaseToPort() {
    let moved = false;
    for (const r of RESOURCE_TYPES) {
      const n = this.reserved(r);
      this.exportQueue[r] = 0;
      if (n <= 0) continue;
      this.stock[r] -= n;
      this.portStock[r] += n;
      moved = true;
    }
    if (moved) this.changed();
  }

  get food() {
    let f = 0;
    for (const r of FOOD_RESOURCES) f += this.stock[r];
    return f;
  }

  canAfford(c: Cost) {
    for (const [k, v] of Object.entries(c)) {
      if (!v) continue;
      if (k === 'coins' ? this.coins < v : k === 'food' ? this.food < v : this.stock[k as ResourceType] < v) return false;
    }
    return true;
  }
  /** Debita o custo (reserva no momento da confirmação). */
  spend(c: Cost): boolean {
    if (!this.canAfford(c)) return false;
    for (const [k, v] of Object.entries(c)) {
      if (!v) continue;
      if (k === 'coins') this.coins -= v;
      else if (k === 'food') this.takeFood(v);
      else this.stock[k as ResourceType] -= v;
    }
    this.clampReserve();
    this.changed();
    return true;
  }
  refund(c: Cost) {
    for (const [k, v] of Object.entries(c)) {
      if (!v) continue;
      if (k === 'coins') this.coins += v;
      else if (k === 'food') this.stock.potato += v;
      else this.stock[k as ResourceType] += v;
    }
    this.changed();
  }

  /** Alimentos disponíveis para consumo interno em quantidade suficiente (diversidade alimentar). */
  foodVariety(population: number) {
    const min = Math.max(1, population * BALANCE.kingdom.diversity.minPerPerson);
    return FOOD_RESOURCES.filter((r) => this.stock[r] >= min);
  }

  private takeFood(n: number) {
    const total = this.food;
    if (total <= 0) return;
    for (const r of FOOD_RESOURCES) this.stock[r] -= (this.stock[r] / total) * Math.min(n, total);
    this.clampReserve();
  }

  /** Consumo de alimentos: tira de cada cultura proporcionalmente ao estoque. Retorna a fração atendida (0..1). */
  consumeFood(amount: number): number {
    if (amount <= 0) return 1;
    // a população come a parte livre; a reserva de exportação só é tocada se faltar comida
    let freeTotal = 0;
    for (const r of FOOD_RESOURCES) freeTotal += this.free(r);
    const total = this.food;
    if (total <= 0) return 0;
    const take = Math.min(total, amount);
    const a = Math.min(take, freeTotal);
    if (a > 0) for (const r of FOOD_RESOURCES) this.stock[r] -= (this.free(r) / freeTotal) * a;
    const rest = take - a;
    if (rest > 0) {
      const left = this.food;
      if (left > 0) for (const r of FOOD_RESOURCES) this.stock[r] -= (this.stock[r] / left) * rest;
      this.clampReserve();
    }
    this.changed();
    return take / amount;
  }

  /** Quanto falta transportar ao Porto (fila de exportação no Salão). */
  get exportPending() {
    let s = 0;
    for (const r of RESOURCE_TYPES) s += this.reserved(r);
    return s;
  }

  setExportShare(r: ResourceType, share: number) {
    this.exportShare[r] = Math.max(0, Math.min(1, share));
    // sem porcentagem de exportação nada desse produto vai ao Porto: a reserva volta a ser livre
    if (this.exportShare[r] <= 0) this.exportQueue[r] = 0;
    this.changed();
  }

  /** Ouro bruto destinado ao consumo interno é cunhado aos poucos no caixa (moedas). */
  mint(dt: number) {
    const g = this.free('gold');
    if (g <= 0) return;
    const n = Math.min(g, dt * BALANCE.kingdom.mintPerSecond);
    this.stock.gold -= n;
    this.coins += n * BALANCE.kingdom.mintRate;
  }

  serialize() {
    return { stock: this.stock, exportQueue: this.exportQueue, portStock: this.portStock, shipCargo: this.shipCargo, coins: this.coins, exportShare: this.exportShare, storeIsPort: this.storeIsPort, reserveInStock: true as boolean | undefined };
  }
  load(d: ReturnType<Economy['serialize']>) {
    Object.assign(this.stock, d.stock);
    Object.assign(this.exportQueue, d.exportQueue);
    Object.assign(this.portStock, d.portStock);
    Object.assign(this.shipCargo, d.shipCargo);
    Object.assign(this.exportShare, d.exportShare);
    this.coins = d.coins;
    this.storeIsPort = d.storeIsPort;
    // salvamentos antigos: a fila de exportação ficava fora do estoque — passa a contar nele
    if (!d.reserveInStock) for (const r of RESOURCE_TYPES) this.stock[r] += this.exportQueue[r];
    this.changed();
  }
}
