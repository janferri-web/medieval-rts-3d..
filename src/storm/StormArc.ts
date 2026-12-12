import * as THREE from 'three';
import type { Game } from '../core/Game';
import { StormFX } from './StormFX';
import { StormBlade } from './StormBlade';
import { WolfPack } from './Wolves';
import { Soldier } from '../units/Soldier';
import type { Target } from '../combat/Targets';
import { Advisors } from '../ui/Advisors';

/**
 * Núcleo que restou do antigo Arco 1 ("Os Senhores da Tempestade"). A tribo de Tharok e a
 * narrativa que dependia dela (guerra, segredo, Aeralita, forja dos Ventos, rendição) foram
 * removidas do jogo a pedido do usuário (campanha "A Coroa da Serra"). Ficam aqui os serviços que
 * o resto do jogo usa:
 *  - efeitos do raio (`StormFX`) e reações elétricas — usados pelos golpes de Kael;
 *  - conselheiros (`Advisors`) e os conselhos espontâneos baseados em dados;
 *  - a alcateia da serra a noroeste (fauna; a jazida de Aeralita continua fechada).
 * Salvamentos antigos carregam sem erro: dados da tribo e do arco são ignorados.
 */
export class StormArc {
  readonly fx: StormFX;
  readonly wolves: WolfPack;
  readonly advisors = new Advisors();
  private adviceT = 30;
  private lastRealFrame = performance.now();

  constructor(private g: Game) {
    this.fx = new StormFX(g.q.level);
    g.scene.add(this.fx.group);
    StormBlade.ctx = { fx: this.fx, sfx: g.sfx };
    this.fx.onCrackle = (x, z, k) => g.sfx.crackle(x, z, k);
    // reações elétricas: descarga no impacto e no corpo atordoado (Lâmina de Kael)
    Soldier.onStormHit = (victim, _attacker, point) => {
      const c = () => (victim.alive ? victim.aimPoint(new THREE.Vector3()) : null);
      this.fx.impact(point, c, 1.9, 1);
      g.sfx.zap(point.x, point.z, 1);
    };
    Soldier.onStunned = (s, dur) => this.fx.stun(s.id, () => (s.dead ? null : s.pos), dur, 2.0);
    this.wolves = new WolfPack(g.world, g.nav, () => g.units.units, g.sfx, g.naval.fx);
    g.scene.add(this.wolves.group);
    g.combat.creatures = () => this.wolves.wolves as (Target & { pos: THREE.Vector3 })[];
    // a Aeralita não tem mais uso: a jazida fica fechada
    const dep = g.deposits.deposits.find((d) => d.kind === 'aeralite');
    if (dep) dep.hidden = true;
    this.advisors.onShow = () => g.sfx.chime();
  }

  /** por passo de simulação */
  update(dt: number) {
    this.advisors.update(dt);
    this.wolves.update(dt, this.g.camera.position);
    this.adviceT -= dt;
    if (this.adviceT <= 0) {
      this.adviceT = 20;
      this.dataAdvice();
    }
  }

  /** por quadro (tempo real): efeitos e conselheiros */
  frame(dtSim: number) {
    const now = performance.now();
    const rdt = Math.min(0.1, (now - this.lastRealFrame) / 1000);
    this.lastRealFrame = now;
    this.advisors.frame(rdt);
    this.fx.update(dtSim, this.g.camera);
  }

  // ================================================================== conselhos baseados em dados
  private dataAdvice() {
    const g = this.g, k = g.kc.kingdom, e = g.kc.economy, a = this.advisors;
    // Reino do Falcão: a expedição não é uma aldeia (sem conselhos de celeiro, moradia, impostos)
    if (a.busy || g.kc.region) return;
    const pop = Math.max(1, k.population);
    if (e.food < pop * 6) {
      if (a.advise('aldren', 'food', `Os celeiros estão baixos: ${Math.floor(e.food)} de alimento para ${pop} moradores. Mais lavouras ou menos exportação evitariam a fome.`)) return;
    }
    if (k.satisfaction < 45) {
      if (a.advise('aldren', 'mood', `A satisfação do povo caiu para ${Math.round(k.satisfaction)}%${k.moodTax < 1 ? ' e muitos já deixam de pagar impostos' : ''}. Impostos menores, uma taverna ou uma igreja acalmariam os ânimos.`)) return;
    }
    // material de construção no fim e ninguém produzindo: diz o que falta e onde se obtém
    const jobs = new Set(g.kc.workers().map((w) => w.job));
    const low = (['clay', 'wood', 'iron'] as const).find((r) => e.stock[r] < 40 && !jobs.has(r));
    if (low) {
      const tip = { clay: ['A argila', 'Designe trabalhadores numa jazida de argila: casas, quartel e estábulo dependem dela.'], wood: ['A madeira', 'Mande lenhadores à floresta: quase toda obra começa por ela.'], iron: ['O ferro', 'Abra uma mina de ferro: quartel, barcos e armas pedem ferro.'] }[low];
      if (a.advise('aldren', 'low:' + low, `${tip[0]} está acabando (${Math.floor(e.stock[low])}) e ninguém trabalha nisso. ${tip[1]}`)) return;
    }
    const idle = g.kc.available().length;
    if (idle >= 5) {
      if (a.advise('aldren', 'idle', `Temos ${idle} trabalhadores sem função no ponto de reunião. Madeira, minas ou lavouras poderiam aproveitá-los.`)) return;
    }
    const m = g.kc.market;
    let best: string | null = null, bestK = 1.12;
    for (const r of ['wool', 'gold', 'quinoa', 'milk', 'wood', 'iron'] as const) {
      const base = (m as unknown as { base?: Record<string, number> }).base?.[r];
      const ratio = base ? m.price[r] / base : m.trend(r) > 0 && e.stock[r] > 30 ? 1.13 : 0;
      if (ratio > bestK && e.stock[r] > 20) {
        bestK = ratio;
        best = r;
      }
    }
    if (best) {
      const names: Record<string, string> = { wool: 'da lã', gold: 'do ouro', quinoa: 'da quinoa', milk: 'do leite', wood: 'da madeira', iron: 'do ferro' };
      a.advise('aldren', 'price:' + best, `O preço ${names[best]} está em alta no mercado (${m.price[best as 'wool'].toFixed(1)}). É um bom momento para exportar parte do estoque.`);
    }
  }

  // ================================================================== botão do raio (barra das tropas)
  /** tropas do reino com a Lâmina: não existem mais (o raio é exclusivo dos campeões) */
  trained(_list: Soldier[]): Soldier[] {
    return [];
  }
  activate(_list: Soldier[]) {}
  gauge(_list: Soldier[]): { k: number; state: 'ready' | 'active' | 'cooldown' } {
    return { k: 0, state: 'cooldown' };
  }

  // ================================================================== salvamento
  serialize() {
    return { advisors: this.advisors.serialize(), wolves: this.wolves.serialize() };
  }
  /** aceita também os dados do arco antigo (tribo, diplomacia, recompensas): ignorados */
  load(d: Partial<ReturnType<StormArc['serialize']>>) {
    if (d.advisors) this.advisors.load(d.advisors);
    if (d.wolves) this.wolves.load(d.wolves);
  }
}
