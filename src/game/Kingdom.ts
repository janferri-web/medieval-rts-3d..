import { BALANCE } from '../config/balance';
import type { Economy, Cost } from './Economy';
import type { Market } from './Market';
import type { IconName } from '../ui/Icons';
import { STORM } from '../storm/StormConfig';

export type ResearchId = 'agronomy' | 'mining' | 'logistics' | 'economics' | 'husbandry' | 'breeding' | 'grazing' | 'sanitary' | 'shearing' | 'administration' | 'stormSecret' | 'windMetallurgy' | 'stormScroll';
export type UpgradeId = 'swords' | 'armor' | 'arrows' | 'tools' | 'artillery';

export interface ResearchSpec {
  id: string;
  name: string;
  benefit: string;
  cost: Cost;
  time: number;
  icon: IconName;
  /** explicação curta de como a pesquisa ajuda o reino */
  desc: string;
  /** pesquisa do arco narrativo: só aparece depois de desbloqueada pelos eventos */
  arc?: boolean;
}

/** Pesquisas da Universidade (efeitos permanentes, uma vez cada). */
export const RESEARCH: Record<ResearchId, ResearchSpec> = {
  agronomy: { id: 'agronomy', name: 'Agronomia', benefit: '+20% produção agrícola', cost: { coins: 150 }, time: 30, icon: 'plow', desc: 'Rotação de culturas, adubo de esterco e sementes escolhidas. Os campos de batata, quinoa, cevada e fava rendem mais a cada colheita — mais comida para crescer e exportar.' },
  mining: { id: 'mining', name: 'Técnicas de mineração', benefit: '+20% extração mineral', cost: { coins: 180 }, time: 30, icon: 'pick', desc: 'Escoramento das galerias, cunhas de ferro e fogo para rachar a rocha. Cada golpe nas minas de ouro, ferro e argila arranca mais minério.' },
  logistics: { id: 'logistics', name: 'Logística', benefit: '+25% capacidade de transporte', cost: { coins: 150 }, time: 25, icon: 'ship', desc: 'Cestos de vime, padiolas e jugos bem ajustados. Lenhadores, mineiros e carregadores levam mais carga por viagem e andam menos.' },
  economics: { id: 'economics', name: 'Economia', benefit: '+15% arrecadação', cost: { coins: 200 }, time: 35, icon: 'tax', desc: 'Livros de contas, pesos aferidos e coletores honestos. A coroa arrecada mais impostos sem precisar subir a taxa.' },
  husbandry: { id: 'husbandry', name: 'Pecuária', benefit: '+20% produção animal', cost: { coins: 120 }, time: 25, icon: 'herd', desc: 'Seleção dos melhores animais, pastos rotativos e cuidados no parto. O rebanho cresce mais rápido e dá mais lã.' },
  breeding: { id: 'breeding', name: 'Seleção de reprodutores', benefit: '+20% reprodução', cost: { coins: 140 }, time: 28, icon: 'lamb', desc: 'Carneiros e ovelhas escolhidos pela robustez e pela lã. Nascem mais cordeiros e o rebanho cresce mais depressa.' },
  grazing: { id: 'grazing', name: 'Técnicas de pastoreio', benefit: '+15% produtividade', cost: { coins: 150 }, time: 28, icon: 'pasture', desc: 'Pastos em rodízio e horários certos para comer e beber. As ovelhas rendem mais lã, leite e esterco.' },
  sanitary: { id: 'sanitary', name: 'Manejo sanitário', benefit: '+saúde animal', cost: { coins: 130 }, time: 26, icon: 'health', desc: 'Banhos contra parasitas, cascos aparados e ervas medicinais. O rebanho adoece menos e fica mais forte.' },
  shearing: { id: 'shearing', name: 'Técnicas de tosquia', benefit: '+25% lã', cost: { coins: 120 }, time: 22, icon: 'shears', desc: 'Tesouras bem afiadas e o velo tirado inteiro, sem cortes. Cada tosquia rende mais lã para vender e vestir o povo.' },
  administration: { id: 'administration', name: 'Administração', benefit: '+10 satisfação', cost: { coins: 200 }, time: 35, icon: 'crown', desc: 'Escrivães, um conselho da aldeia e justiça previsível. O povo confia no governo e fica mais satisfeito, o que atrai imigrantes.' },
  // Arco 1 — Os Senhores da Tempestade (aparecem conforme a história avança)
  stormSecret: { id: 'stormSecret', name: 'O Segredo da Tempestade', benefit: 'Revela a fraqueza do raio', cost: STORM.research.secret.cost, time: STORM.research.secret.time, icon: 'bolt', arc: true, desc: 'Aldren e os mestres estudam os manuscritos antigos guardados na Universidade em busca da origem da energia que corre nas espadas dos bárbaros.' },
  windMetallurgy: { id: 'windMetallurgy', name: 'Metalurgia dos Ventos', benefit: 'Equipamentos de Aeralita no Ferreiro', cost: STORM.research.metallurgy.cost, time: STORM.research.metallurgy.time, icon: 'aeralite', arc: true, desc: 'Fundir a Aeralita ao aço: espadas, escudos e armaduras que dispersam a energia do raio. Requer 20 amostras do mineral trazidas ao Salão.' },
  stormScroll: { id: 'stormScroll', name: 'Pergaminho do Raio', benefit: '+25% de recuperação da energia de Kael', cost: STORM.research.scroll.cost, time: STORM.research.scroll.time, icon: 'stormScroll', arc: true, desc: 'Estudar o Pergaminho do Raio e o Coração da Tempestade, presentes de Tharok. Os escribas decifram as técnicas de respiração dos mestres da tempestade, e Kael recupera a energia elemental mais depressa.' },
};
/** Melhorias do Ferreiro. */
export const UPGRADES: Record<UpgradeId, ResearchSpec> = {
  swords: { id: 'swords', name: 'Espadas reforçadas', benefit: '+15% ataque (espadas)', cost: { iron: 60, coins: 80 }, time: 20, icon: 'sword', desc: 'Aço dobrado e temperado em óleo, gume mais duro. Espadachins e cavaleiros causam mais dano em cada golpe.' },
  armor: { id: 'armor', name: 'Armaduras reforçadas', benefit: '+15% defesa', cost: { iron: 80, coins: 100 }, time: 25, icon: 'shield', desc: 'Cota de malha mais fechada, placas rebitadas e escudos com bordas de ferro. Todas as tropas resistem mais aos golpes e flechas.' },
  arrows: { id: 'arrows', name: 'Pontas de flecha', benefit: '+15% dano (arqueiros)', cost: { iron: 40, coins: 80 }, time: 18, icon: 'arrow', desc: 'Pontas de ferro forjadas (bodkin) que atravessam malha e couro. Arqueiros e arqueiros montados ferem mais a cada disparo.' },
  tools: { id: 'tools', name: 'Ferramentas aprimoradas', benefit: '+20% velocidade de trabalho', cost: { iron: 50, coins: 80 }, time: 20, icon: 'tools', desc: 'Machados, picaretas e enxadas de bom aço, afiados na mó. Todo trabalho — cortar, minerar, plantar e construir — anda mais depressa.' },
  artillery: { id: 'artillery', name: 'Artilharia aprimorada', benefit: '+15% dano dos canhões', cost: { iron: 100, coins: 150 }, time: 30, icon: 'cannon', desc: 'Canos fundidos com mais cuidado, pólvora granulada e balas calibradas. Os canhões dos navios acertam com mais força.' },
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
  /** satisfação extra de edifícios (Igreja, Taverna) */
  buildingBonus = 0;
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
  /** pecuária: reprodução, produtividade, saúde e lã */
  get breedMul() {
    return this.has('breeding') ? 1.2 : 1;
  }
  get grazeMul() {
    return this.has('grazing') ? 1.15 : 1;
  }
  get healthBonus() {
    return this.has('sanitary') ? BALANCE.sheep.health.research : 0;
  }
  get woolMul() {
    return this.has('shearing') ? 1.25 : 1;
  }
  /** alimentos distintos disponíveis para consumo interno (diversidade alimentar) */
  get foodVariety() {
    return this.economy.foodVariety(this.population);
  }
  get diversityBonus() {
    const b = BALANCE.kingdom.diversity.bonus;
    return b[Math.min(b.length - 1, this.foodVariety.length)] ?? 0;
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
    s += this.buildingBonus;
    s += this.diversityBonus;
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
