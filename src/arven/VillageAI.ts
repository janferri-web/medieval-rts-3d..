import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Worker } from '../units/Worker';
import type { Building } from '../buildings/Building';
import type { BuildingId } from '../buildings/BuildingTypes';
import { BUILDINGS } from '../buildings/BuildingTypes';
import { BuilderRole } from '../units/Builder';
import type { ResourceType } from '../game/Economy';
import { ARVEN } from './ArvenConfig';

/** onde cada obra prevista deve ficar (o ponto válido mais próximo é escolhido na hora) */
const SITES: Record<string, [number, number, number][]> = {
  house: [[-14, 34, 0.2], [-26, 22, -0.4], [-6, 58, 0.5], [18, 62, -0.2], [-40, 64, 0.3], [30, 70, 0.1], [84, 40, -0.6]],
  barracks: [[4, 42, 0.2]],
  market: [[-28, 62, 0.4]],
  tavern: [[-20, 8, 0.5]],
  stable: [[48, 44, -0.3]],
  church: [[96, 66, -0.4]],
  university: [[4, 82, 0.1]],
};

/**
 * Administração automática da aldeia no modo Guerreiro: enquanto o jogador controla só Arven, um
 * intendente distribui os trabalhadores (lenha, minas, lavouras), manda erguer as obras previstas
 * quando há recursos e mantém construtores nelas. Usa as mesmas regras do jogo do rei — paga os
 * custos do estoque, os construtores carregam o material e a obra sobe aos poucos.
 */
export class VillageAI {
  private t = 1.5;
  /** próxima obra do plano */
  planI = 0;
  private houses = 0;

  private fieldRow = 0;
  constructor(private g: Game) {}

  /** aldeia inicial (só em partida nova): Salão Real, ferraria junto ao caminho do Porto, casas e mais gente */
  found() {
    const g = this.g, kc = g.kc;
    const V = ARVEN.village;
    for (const [r, n] of Object.entries(V.stock)) {
      if (r === 'coins') kc.economy.coins += n;
      else kc.economy.stock[r as ResourceType] += n;
    }
    const say = kc.toasts.say;
    kc.toasts.say = () => {};
    kc.foundAt('hall', 30, 4, 0.3, true);
    const port = kc.buildings.port;
    const hall = kc.buildings.hall;
    // ferraria: a meio caminho entre o Porto e o Salão, um pouco fora do eixo
    const hx = hall ? hall.pos.x : 30, hz = hall ? hall.pos.z : 4;
    const mx = (port.gate.x + hx) / 2, mz = (port.gate.z + hz) / 2;
    const dx = hx - port.gate.x, dz = hz - port.gate.z, L = Math.hypot(dx, dz) || 1;
    kc.foundAt('blacksmith', mx - (dz / L) * 13, mz + (dx / L) * 13, 0.6, true, 40);
    for (let i = 0; i < 3; i++) {
      const [x, z, yaw] = SITES.house[i];
      kc.foundAt('house', x, z, yaw, true);
    }
    this.houses = 3;
    const variants = ['worker_m_a', 'worker_f_a', 'worker_m_b', 'worker_f_b'] as const;
    const gate = kc.store.gate;
    for (let i = 0; i < V.extraWorkers; i++) {
      const p = g.nav.nearestFree(gate.x + (i % 4) * 1.7 - 3, gate.z + Math.floor(i / 4) * 1.7 + 4, 10);
      if (!p) continue;
      const w = g.units.spawnWorker(variants[(i + 1) % 4], p.x, p.y, null, kc.nextName());
      kc.prepWorker(w);
    }
    kc.toasts.say = say;
    kc.refreshTop();
  }

  private builders(b: Building) {
    return this.g.kc.workers().filter((w) => w.role instanceof BuilderRole && (w.role as BuilderRole).b === b);
  }
  private take(near: THREE.Vector3): Worker | null {
    const list = this.g.kc.available();
    if (!list.length) return null;
    return list.reduce((a, b) => (a.pos.distanceTo(near) <= b.pos.distanceTo(near) ? a : b));
  }

  update(dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    const V = ARVEN.village;
    this.t = V.tick;
    const g = this.g, kc = g.kc;
    const eco = kc.economy;
    const center = (kc.buildings.hall ?? kc.buildings.port).pos;
    // 1) obras: mantém dois construtores em cada canteiro; abre a próxima obra do plano quando há recursos
    const sites = kc.buildings.buildings.filter((b) => b.state === 'building');
    for (const b of sites) {
      const n = this.builders(b).length;
      if (n < 2) {
        const w = this.take(b.pos);
        if (w) kc.assignBuilder(w, b);
      }
    }
    if (sites.length < V.maxSites && this.planI < V.plan.length) {
      const id = V.plan[this.planI] as BuildingId;
      const spec = BUILDINGS[id];
      if (kc.available().length && eco.canAfford(spec.cost)) {
        const list = SITES[id] ?? [[center.x, center.z + 30, 0]];
        const at = list[(id === 'house' ? this.houses : 0) % list.length];
        const say = kc.toasts.say;
        kc.toasts.say = () => {};
        const b = kc.foundAt(id, at[0], at[1], at[2], false);
        kc.toasts.say = say;
        if (b && eco.spend(spec.cost)) {
          if (id === 'house') this.houses++;
          this.planI++;
          const w = this.take(b.pos);
          if (w) kc.assignBuilder(w, b);
        } else if (b) kc.buildings.cancel(b);
        else this.planI++;
      }
    }
    // 2) lenha e minas: completa as equipes com quem estiver livre
    const ws = kc.workers().filter((w) => !w.staff);
    const count = (job: string) => ws.filter((w) => w.job === job).length;
    if (count('wood') < V.wood) {
      const w = this.take(center);
      if (w) w.assign('wood', undefined, null);
    }
    for (const kind of ['clay', 'iron', 'gold'] as const) {
      if (count(kind) >= V.perDeposit) continue;
      let best = null as (typeof g.deposits.deposits)[number] | null, bd = 260;
      for (const d of g.deposits.deposits) {
        if (d.kind !== kind || !d.freeSlot()) continue;
        const dd = Math.hypot(d.center.x - center.x, d.center.z - center.z);
        if (dd < bd) (bd = dd), (best = d);
      }
      if (!best) continue;
      const w = this.take(best.center);
      if (w) w.assign(kind, { deposit: best });
    }
    // 3) lavouras: duas roças perto da aldeia, com lavradores
    const own = g.farm.fields.filter((f) => !f.foreign);
    if (own.length < 2 && kc.available().length > 1) {
      // procura uma faixa (fileira de 9 m) por vez: a varredura inteira custava dezenas de ms num quadro
      const z = 20 + (this.fieldRow % 13) * 9;
      this.fieldRow++;
      const site = g.farm.findSites(1, { x0: -60, x1: 110, z0: z, z1: z })[0];
      if (site) g.farm.createField(own.length ? 'barley' : 'potato', site.x, site.z);
    }
    for (const f of own) {
      if (f.workers.size >= Math.min(2, f.maxWorkers)) continue;
      const w = this.take(new THREE.Vector3(f.cx, 0, f.cz));
      if (w?.makeFarmerFor) w.setRole(w.makeFarmerFor(f));
    }
  }

  serialize() {
    return { planI: this.planI, houses: this.houses };
  }
  load(d: ReturnType<VillageAI['serialize']> | undefined) {
    if (!d) return;
    this.planI = d.planI ?? 0;
    this.houses = d.houses ?? 0;
  }
}
