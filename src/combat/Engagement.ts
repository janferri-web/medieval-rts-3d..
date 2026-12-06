import * as THREE from 'three';
import type { Target } from './Targets';

/**
 * Parâmetros da organização dos grupos em combate corpo a corpo (ajustáveis):
 * - `maxOnHero` / `maxOnUnit`: quantos atacam ao mesmo tempo o mesmo alvo (campeão / soldado comum);
 * - `ring`: fração do alcance em que os atacantes se posicionam; `waitRing`: distância extra do anel de espera;
 * - `token`: tempo (s) que um atacante mantém a vez antes de dar lugar a quem espera (depois de golpear);
 * - `flank`: quanto o segundo atacante puxa para o lado do alvo (0..1);
 * - `body`: largura de um homem (m) para espaçar os postos; `stuck`: tempo sem avançar até trocar de posto;
 * - `refresh`: intervalo (s) entre recomputações de um grupo.
 */
export const ENGAGE = { maxOnHero: 2, maxOnUnit: 3, ring: 0.82, waitRing: 2.6, token: 3.4, flank: 0.4, body: 0.95, stuck: 1.8, refresh: 0.3 };

export type EngageRole = 'attack' | 'wait';
export interface EngageSlot {
  role: EngageRole;
  /** posto no mundo (y = 0) */
  pos: THREE.Vector3;
}

interface Member {
  slot: EngageSlot;
  last: number;
  /** desde quando ataca (vez) ou espera */
  since: number;
  /** golpes desde que recebeu a vez */
  swings: number;
  /** desvio angular acumulado (obstáculo no caminho) */
  bias: number;
  reach: number;
  pos: THREE.Vector3;
  angle: number;
}
interface Group {
  members: Map<object, Member>;
  next: number;
}

/**
 * Cerco organizado em volta de um alvo: distribui postos de ataque e de espera ao redor dele (pela
 * direção de onde cada um chegou, sem dois no mesmo ponto), limita quantos atacam ao mesmo tempo e
 * faz a vez circular (quem golpeou cede o lugar a quem espera há mais tempo). Quem trava num
 * obstáculo pede outro posto (`nudge`). Barato: cada grupo é recomputado poucas vezes por segundo.
 */
export class Engagement {
  private groups = new Map<Target, Group>();
  private now = 0;

  update(dt: number) {
    this.now += dt;
    for (const [t, g] of this.groups) {
      for (const [k, m] of g.members) if (this.now - m.last > 1.2) g.members.delete(k);
      if (!g.members.size || !t.alive) this.groups.delete(t);
    }
  }

  /** posto de `who` contra `t` (chamado pela IA a cada decisão) */
  request(who: object, pos: THREE.Vector3, t: Target, reach: number, hero: boolean): EngageSlot {
    let g = this.groups.get(t);
    if (!g) this.groups.set(t, (g = { members: new Map(), next: 0 }));
    let m = g.members.get(who);
    if (!m) {
      m = { slot: { role: 'wait', pos: new THREE.Vector3() }, last: this.now, since: this.now, swings: 0, bias: 0, reach, pos: pos.clone(), angle: 0 };
      g.members.set(who, m);
      g.next = 0;
    }
    m.last = this.now;
    m.reach = reach;
    m.pos.copy(pos);
    if (this.now >= g.next) {
      g.next = this.now + ENGAGE.refresh;
      this.solve(t, g, hero);
    }
    return m.slot;
  }
  /** golpe desferido (a vez começa a contar para circular) */
  swung(who: object, t: Target) {
    const m = this.groups.get(t)?.members.get(who);
    if (m) m.swings++;
  }
  /** caminho bloqueado: tenta outro posto em volta do alvo */
  nudge(who: object, t: Target) {
    const g = this.groups.get(t);
    const m = g?.members.get(who);
    if (!g || !m) return;
    m.bias += (m.bias >= 0 ? 1 : -1) * 0.7;
    if (Math.abs(m.bias) > 2.2) m.bias = -Math.sign(m.bias) * 0.7;
    g.next = 0;
  }
  release(who: object) {
    for (const g of this.groups.values()) if (g.members.delete(who)) g.next = 0;
  }
  /** quantos estão atacando `t` agora (testes/HUD) */
  attackers(t: Target) {
    let n = 0;
    for (const m of this.groups.get(t)?.members.values() ?? []) if (m.slot.role === 'attack') n++;
    return n;
  }

  private solve(t: Target, g: Group, hero: boolean) {
    const tp = t.aimPoint(_t);
    const max = hero ? ENGAGE.maxOnHero : ENGAGE.maxOnUnit;
    const list = [...g.members.values()];
    for (const m of list) m.angle = Math.atan2(m.pos.x - tp.x, m.pos.z - tp.z) + m.bias;
    // quem já ataca mantém a vez até golpear e cumprir o tempo (se há quem espere)
    const waiting = list.filter((m) => m.slot.role === 'wait').length;
    const keeps = (m: Member) => m.slot.role === 'attack' && !(waiting > 0 && m.swings > 0 && this.now - m.since > ENGAGE.token);
    list.sort((a, b) => {
      const ka = keeps(a) ? 0 : 1, kb = keeps(b) ? 0 : 1;
      if (ka !== kb) return ka - kb;
      // na fila: quem espera há mais tempo primeiro; empate pela distância
      const wa = a.slot.role === 'wait' ? this.now - a.since : 0, wb = b.slot.role === 'wait' ? this.now - b.since : 0;
      if (Math.abs(wa - wb) > 0.5) return wb - wa;
      return a.pos.distanceToSquared(tp) - b.pos.distanceToSquared(tp);
    });
    const att = list.slice(0, max), wait = list.slice(max);
    for (const m of att) if (m.slot.role !== 'attack') ((m.slot.role = 'attack'), (m.since = this.now), (m.swings = 0));
    for (const m of wait) if (m.slot.role !== 'wait') ((m.slot.role = 'wait'), (m.since = this.now));
    // flanco: com o alvo de frente para um atacante, o seguinte puxa para o lado dele
    const ty = (t as unknown as { yaw?: number }).yaw;
    if (ty !== undefined && att.length > 1) {
      const side = angDiff(att[1].angle, ty) >= 0 ? 1 : -1;
      att[1].angle = lerpAngle(att[1].angle, ty + side * 1.45, ENGAGE.flank);
    }
    const ringA = att.map((m) => Math.max(0.9, m.reach * ENGAGE.ring));
    const ra = ringA.length ? ringA.reduce((a, b) => a + b, 0) / ringA.length : 1.4;
    spread(att, ra);
    att.forEach((m, i) => m.slot.pos.set(tp.x + Math.sin(m.angle) * ringA[i], 0, tp.z + Math.cos(m.angle) * ringA[i]));
    // espera: anel de fora, intercalado em duas fileiras, sem ficar atrás de quem ataca
    const rw = ra + ENGAGE.waitRing;
    spread(wait, rw, att.map((m) => m.angle));
    wait.forEach((m, i) => {
      const r = rw + (i % 2) * 0.9;
      m.slot.pos.set(tp.x + Math.sin(m.angle) * r, 0, tp.z + Math.cos(m.angle) * r);
    });
  }
}

const _t = new THREE.Vector3();
function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function lerpAngle(a: number, b: number, k: number) {
  return a + angDiff(b, a) * k;
}
/**
 * Afasta os ângulos para caber um homem entre postos vizinhos no raio r (relaxação simples); `avoid`
 * são ângulos ocupados por outro anel (quem espera não fica alinhado atrás de quem ataca).
 */
function spread(ms: { angle: number }[], r: number, avoid: number[] = []) {
  if (!ms.length) return;
  const gap = 2 * Math.asin(Math.min(1, (ENGAGE.body * 0.5) / r)) * 1.15;
  for (let it = 0; it < 12; it++) {
    let moved = false;
    for (let i = 0; i < ms.length; i++) {
      for (let j = i + 1; j < ms.length; j++) {
        const d = angDiff(ms[j].angle, ms[i].angle);
        if (Math.abs(d) < gap) {
          const push = (gap - Math.abs(d)) * 0.5 * (d >= 0 ? 1 : -1);
          ms[i].angle -= push;
          ms[j].angle += push;
          moved = true;
        }
      }
      for (const a of avoid) {
        const d = angDiff(ms[i].angle, a);
        if (Math.abs(d) < gap * 0.6) {
          ms[i].angle += (gap * 0.6 - Math.abs(d)) * (d >= 0 ? 1 : -1);
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}
