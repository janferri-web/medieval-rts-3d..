import { BALANCE } from '../config/balance';
import type { Economy, Cost } from './Economy';
import type { Market } from './Market';
import type { IconName } from '../ui/Icons';

export type ResearchId = 'agronomy' | 'mining' | 'logistics' | 'economics' | 'husbandry' | 'administration';
export type UpgradeId = 'swords' | 'armor' | 'arrows' | 'tools' | 'artillery';

export interface ResearchSpec {
  id: string;
  name: string;
  benefit: string;
  cost: Cost;
  time: number;
  icon: IconName;
}

/** Pesquisas da Universidade (efeitos permanentes, uma vez cada). */
export const RESEARCH: Record<ResearchId, ResearchSpec> = {
  agronomy: { id: 'agronomy', name: 'Agronomia', benefit: '+20% produção agrícola', cost: { coins: 150 }, time: 30, icon: 'plow' },
  mining: { id: 'mining', name: 'Técnicas de mineração', benefit: '+20% extração mineral', cost: { coins: 180 }, time: 30, icon: 'pick' },
  logistics: { id: 'logistics', name: 'Logística', benefit: '+25% capacidade de transporte', cost: { coins: 150 }, time: 25, icon: 'ship' },
  economics: { id: 'economics', name: 'Economia', benefit: '+15% arrecadação', cost: { coins: 200 }, time: 35, icon: 'tax' },
  husbandry: { id: 'husbandry', name: 'Pecuária', benefit: '+20% produção animal', cost: { coins: 120 }, time: 25, icon: 'herd' },
  administration: { id: 'administration', name: 'Administração', benefit: '+10 satisfação', cost: { coins: 200 }, time: 35, icon: 'crown' },
};
/** Melhorias do Ferreiro. */
export const UPGRADES: Record<UpgradeId, ResearchSpec> = {
  swords: { id: 'swords', name: 'Espadas reforçadas', benefit: '+15% ataque (espadas)', cost: { iron: 60, coins: 80 }, time: 20, icon: 'sword' },
  armor: { id: 'armor', name: 'Armaduras reforçadas', benefit: '+15% defesa', cost: { iron: 80, coins: 100 }, time: 25, icon: 'shield' },
  arrows: { id: 'arrows', name: 'Pontas de flecha', benefit: '+15% dano (arqueiros)', cost: { iron: 40, coins: 80 }, time: 18, icon: 'arrow' },
  tools: { id: 'tools', name: 'Ferramentas aprimoradas', benefit: '+20% velocidade de trabalho', cost: { iron: 50, coins: 80 }, time: 20, icon: 'tools' },
  artillery: { id: 'artillery', name: 'Artilharia aprimorada', benefit: '+15% dano dos canhões', cost: { iron: 100, coins: 150 }, time: 30, icon: 'cannon' },
};

/** Pesquisa/melhoria em andamento. */
export interface Study {
  kind: 'research' | 'upgrade';
  id: string;
  t: number;
  total: number;
}

/**
 * Administração do reino: população, satisfação, impostos, consumo de alimentos, imigração,
 * pesquisas e melhorias (multiplicadores lidos pelos demais sistemas).
 */
export class Kingdom {
  taxRate = BALANCE.kingdom.tax;
  satisfaction = 62;
  /** fração do consumo de alimentos atendida recentemente (0..1) */
  fed = 1;
  workers = 0;
  soldiers = 0;
  capacity = BALANCE.kingdom.camp;
  /** arrecadação por hora (atual) */
  incomeHour = 0;
  readonly done = new Set<string>();
  study: Study | null = null;
  /** fila do Ferreiro (separada da Universidade) */
  forge: Study | null = null;
  private hourAcc = 0;
  onStudyDone?: (s: Study) => void;

  constructor(
    private economy: Economy,
    private market: Market,
  ) {}

  get population() {
    return this.workers + this.soldiers;
  }

  has(id: ResearchId | UpgradeId) {
    return this.done.has(id);
  }
  // ---- multiplicadores aplicados pelos sistemas
  get farmMul() {
    return this.has('agronomy') ? 1.2 : 1;
  }
  get mineMul() {
    return this.has('mining') ? 1.2 : 1;
  }
  get carryMul() {
    return this.has('logistics') ? 1.25 : 1;
  }
  get taxMul() {
    return this.has('economics') ? 1.15 : 1;
  }
  get animalMul() {
    return this.has('husbandry') ? 1.2 : 1;
  }
  get workMul() {
    return this.has('tools') ? 1.2 : 1;
  }
  get swordMul() {
    return this.has('swords') ? 1.15 : 1;
  }
  get armorMul() {
    return this.has('armor') ? 1.15 : 1;
  }
  get arrowMul() {
    return this.has('arrows') ? 1.15 : 1;
  }
  get cannonMul() {
    return this.has('artillery') ? 1.15 : 1;
  }

  /** satisfação-alvo: impostos, alimentação, moradia e administração */
  targetSatisfaction() {
    const K = BALANCE.kingdom;
    let s = K.satisfactionBase - this.taxRate * K.taxPenalty + 9; // imposto padrão (15%) ≈ neutro
    s -= (1 - this.fed) * K.hungerPenalty;
    const days = this.economy.food / Math.max(1, this.population * K.foodPerPersonHour);
    s += Math.min(8, days * 1.5) - 3;
    if (this.population > this.capacity) s -= K.crowdPenalty * Math.min(1, (this.population - this.capacity) / 4);
    else if (this.capacity - this.population >= 3) s += 3;
    if (this.has('administration')) s += 10;
    return Math.max(0, Math.min(100, s));
  }

  /** ouro por hora com a taxa atual */
  hourlyIncome() {
    return this.workers * BALANCE.kingdom.goldPerWorkerHour * this.taxRate * this.taxMul;
  }

  /**
   * Taxa de imigração (moradores por viagem do cargueiro): depende de espaço, comida e satisfação.
   */
  immigrants(): number {
    const room = this.capacity - this.population;
    if (room <= 0) return 0;
    const foodK = Math.min(1.4, this.economy.food / Math.max(10, this.population * BALANCE.kingdom.foodPerPersonHour * 2));
    const happy = Math.max(0, (this.satisfaction - 25) / 55);
    const n = Math.round(BALANCE.kingdom.immigrantsPerTrip * happy * (0.35 + foodK * 0.65) + (this.satisfaction > 80 ? 1 : 0));
    return Math.max(0, Math.min(room, n));
  }

  update(dt: number) {
    const K = BALANCE.kingdom;
    const h = dt / K.hourSeconds;
    // impostos (proporcionais aos trabalhadores e à taxa)
    this.incomeHour = this.hourlyIncome();
    this.economy.coins += this.incomeHour * h;
    // consumo de alimentos
    const need = this.population * K.foodPerPersonHour * h;
    const got = this.economy.consumeFood(need);
    this.fed += (got - this.fed) * Math.min(1, dt / 30);
    // satisfação evolui devagar em direção ao alvo
    this.satisfaction += (this.targetSatisfaction() - this.satisfaction) * Math.min(1, dt / 25);
    this.economy.mint(dt);
    this.market.update(dt);
    for (const key of ['study', 'forge'] as const) {
      const st = this[key];
      if (!st) continue;
      st.t += dt;
      if (st.t >= st.total) {
        this.done.add(st.id);
        this[key] = null;
        this.onStudyDone?.(st);
      }
    }
    this.hourAcc += dt;
  }

  /** inicia pesquisa (Universidade) ou melhoria (Ferreiro) — custo pago na confirmação */
  start(kind: 'research' | 'upgrade', id: string): boolean {
    const spec = kind === 'research' ? RESEARCH[id as ResearchId] : UPGRADES[id as UpgradeId];
    const slot = kind === 'research' ? 'study' : 'forge';
    if (this[slot] || this.done.has(id)) return false;
    if (!this.economy.spend(spec.cost)) return false;
    this[slot] = { kind, id, t: 0, total: spec.time };
    return true;
  }

  serialize() {
    return { taxRate: this.taxRate, satisfaction: this.satisfaction, fed: this.fed, done: [...this.done], study: this.study, forge: this.forge };
  }
  load(d: ReturnType<Kingdom['serialize']>) {
    this.taxRate = d.taxRate;
    this.satisfaction = d.satisfaction;
    this.fed = d.fed;
    this.done.clear();
    for (const x of d.done) this.done.add(x);
    this.study = d.study;
    this.forge = d.forge;
  }
}
