import { RESOURCE_TYPES, ResourceType } from './Economy';

/** Preços base (moedas por unidade) — ajustáveis. */
export const BASE_PRICE: Record<ResourceType, number> = {
  wood: 1.2, iron: 3.2, clay: 1.0, gold: 6.0, potato: 1.4, quinoa: 2.6, barley: 1.6, fava: 1.8, wool: 3.4, milk: 1.9, manure: 0.3, aeralite: 14, millet: 1.5, sorghum: 1.6, dates: 3.0, sulfur: 0,
};

/**
 * Preços dinâmicos: cada recurso tem uma demanda externa que se recupera com o tempo e é
 * deprimida pelo volume exportado (oferta). O preço segue o alvo de forma suave (sem saltos).
 */
export class Market {
  readonly price: Record<ResourceType, number> = { ...BASE_PRICE };
  /** preço de referência há algum tempo (para o indicador de alta/baixa) */
  readonly prev: Record<ResourceType, number> = { ...BASE_PRICE };
  /** saturação do mercado externo por recurso (0 = demanda plena) */
  private glut: Record<ResourceType, number> = Object.fromEntries(RESOURCE_TYPES.map((r) => [r, 0])) as Record<ResourceType, number>;
  private phase: Record<ResourceType, number> = Object.fromEntries(RESOURCE_TYPES.map((r, i) => [r, i * 1.7])) as Record<ResourceType, number>;
  private t = 0;
  private snapT = 0;
  /** comércio aberto com a capital libertada (campanha): compradores pagam mais */
  tradeBonus = 1;

  /** Volume vendido (exportado ou vendido no Mercado): satura a demanda. */
  sold(r: ResourceType, amount: number) {
    this.glut[r] += amount / 400;
  }
  /** Compra no Mercado: aumenta a demanda (preço sobe). */
  bought(r: ResourceType, amount: number) {
    this.glut[r] -= amount / 500;
  }

  update(dt: number) {
    this.t += dt;
    this.snapT += dt;
    if (this.snapT > 30) {
      this.snapT = 0;
      Object.assign(this.prev, this.price);
    }
    for (const r of RESOURCE_TYPES) {
      // a demanda se recupera devagar
      this.glut[r] += (0 - this.glut[r]) * Math.min(1, dt / 240);
      // ciclo lento do comércio internacional (±8%)
      const cyc = 1 + 0.08 * Math.sin(this.t / 170 + this.phase[r]);
      const target = BASE_PRICE[r] * this.tradeBonus * cyc * Math.max(0.45, Math.min(1.6, 1 - this.glut[r] * 0.5));
      this.price[r] += (target - this.price[r]) * Math.min(1, dt / 40);
    }
  }

  /** tendência: +1 alta, -1 baixa, 0 estável */
  trend(r: ResourceType) {
    const d = this.price[r] / this.prev[r] - 1;
    return d > 0.01 ? 1 : d < -0.01 ? -1 : 0;
  }
  buyPrice(r: ResourceType) {
    return this.price[r] * 1.25;
  }

  serialize() {
    return { price: this.price, glut: this.glut, t: this.t };
  }
  load(d: ReturnType<Market['serialize']>) {
    Object.assign(this.price, d.price);
    Object.assign(this.prev, d.price);
    Object.assign(this.glut, d.glut);
    this.t = d.t;
  }
}
