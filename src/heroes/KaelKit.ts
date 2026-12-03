import * as THREE from 'three';
import { StormBlade } from '../storm/StormBlade';
import type { StormFX } from '../storm/StormFX';
import type { Sfx } from '../fx/Sfx';
import type { Champion, Foe } from './Champion';
import type { AbilityId, AbilityState, ChampionKit } from './ChampionDef';
import type { HeroFX } from './HeroFX';
import { HERO } from './HeroConfig';
import { angDiff } from '../units/Unit';

/** contexto global dos efeitos das habilidades (definido pelo sistema de heróis) */
export const HeroCtx: {
  fx: HeroFX | null;
  storm: StormFX | null;
  sfx: Sfx | null;
  heightAt: (x: number, z: number) => number;
  /** tremor da câmera (modo guerreiro) */
  shake: (k: number) => void;
} = { fx: null, storm: null, sfx: null, heightAt: () => 0, shake: () => {} };

const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _s = new THREE.Vector3();
/** identificadores extras de brilho no StormFX (lâmina durante a investida e a suprema) */
const GLOW = 900000;

/**
 * Kit de Kael (raio):
 *  - Lâmina da Tempestade: canaliza (a palma corre a lâmina) e acende a espada por 12 s, +60% de
 *    dano elemental e chance de atordoar;
 *  - Investida Relâmpago: preparo, arrancada em corrida acelerada deixando um rastro elétrico,
 *    golpe final; deslocamento físico que respeita obstáculos e pode ser direcionado;
 *  - Fúria Celestial (suprema): concentração de 3 s, espada ao céu, nuvens escurecem, relâmpagos e
 *    o dragão de raios; o raio cai na área escolhida — dano alto com decaimento, atordoamento,
 *    poeira, ondas de energia — e a tempestade se dissipa. Limite de alvos: não aniquila um exército.
 */
export class KaelKit implements ChampionKit {
  readonly abilities: AbilityState[];
  readonly blade: StormBlade;
  private dash = { phase: 'off' as 'off' | 'prep' | 'run' | 'hit', t: 0, cd: 0, dir: new THREE.Vector2(), dist: 0, done: 0, hits: new Set<Target>(), last: new THREE.Vector3() };
  private ult = { phase: 'off' as 'off' | 'charge' | 'strike' | 'fade', t: 0, cd: 0, at: new THREE.Vector3(), arcT: 0, bolts: 0 };

  constructor(private c: Champion) {
    this.blade = new StormBlade(c, 'kael', false);
    this.blade.channelClip = 'klChannel';
    c.blade = this.blade;
    this.abilities = [
      { id: 'blade', name: 'Lâmina da Tempestade', icon: 'hBlade', energy: HERO.blade.energy, cooldown: HERO.blade.cooldown, cd: 0, activeK: 0, aimed: false },
      { id: 'dash', name: 'Investida Relâmpago', icon: 'hDash', energy: HERO.dash.energy, cooldown: HERO.dash.cooldown, cd: 0, activeK: 0, aimed: false },
      { id: 'ultimate', name: 'Fúria Celestial', icon: 'hUlt', energy: HERO.ultimate.energy, cooldown: HERO.ultimate.cooldown, cd: 0, activeK: 0, aimed: true },
    ];
  }

  get busy() {
    return this.blade.state === 'charging' || this.dash.phase !== 'off' || this.ult.phase === 'charge' || this.ult.phase === 'strike';
  }
  /** a suprema em preparo (interface: barra de concentração) */
  get ultCharge() {
    return this.ult.phase === 'charge' ? Math.min(1, this.ult.t / HERO.ultimate.prepare) : 0;
  }
  get ultPoint() {
    return this.ult.phase !== 'off' ? this.ult.at : null;
  }

  private state(id: AbilityId) {
    return this.abilities.find((a) => a.id === id)!;
  }

  canUse(id: AbilityId): boolean {
    const c = this.c;
    if (c.dead || c.incapacitated || c.stunT > 0 || this.busy || (c.mode !== 'free' && c.mode !== 'block')) return false;
    const a = this.state(id);
    if (c.energy < a.energy) return false;
    if (id === 'blade') return this.blade.ready;
    if (id === 'dash') return this.dash.cd <= 0;
    return this.ult.cd <= 0 && this.ult.phase === 'off';
  }

  use(id: AbilityId, aim?: { x: number; z: number }): boolean {
    if (!this.canUse(id)) return false;
    const c = this.c;
    if (c.mode === 'block') {
      c.mode = 'free';
      c.action = null;
    }
    if (id === 'blade') {
      if (!c.spendEnergy(HERO.blade.energy)) return false;
      if (!this.blade.activate()) {
        c.energy += HERO.blade.energy;
        return false;
      }
      return true;
    }
    if (id === 'dash') return this.startDash(aim);
    if (!aim) return false;
    const U = HERO.ultimate;
    if (Math.hypot(aim.x - c.pos.x, aim.z - c.pos.z) > U.range + 0.5) return false;
    if (!c.spendEnergy(U.energy)) return false;
    this.startUlt(aim);
    return true;
  }

  // ================================================================== Investida Relâmpago
  private startDash(aim?: { x: number; z: number }) {
    const c = this.c, D = HERO.dash;
    if (!c.spendEnergy(D.energy)) return false;
    // direção: alvo pedido (IA), joystick ou rumo atual — com mira assistida ao longo do caminho
    let yaw = c.yaw;
    if (aim) yaw = Math.atan2(aim.x - c.pos.x, aim.z - c.pos.z);
    else if (c.controlled && Math.hypot(c.input.mx, c.input.mz) > 0.3) yaw = Math.atan2(c.input.mx, c.input.mz);
    let dist = D.dist;
    let best: Foe | null = null, bs = Infinity;
    for (const f of c.foes(D.dist + 1)) {
      const d = Math.hypot(f.pos.x - c.pos.x, f.pos.z - c.pos.z);
      const a = Math.abs(angDiff(Math.atan2(f.pos.x - c.pos.x, f.pos.z - c.pos.z), yaw));
      if (a > 0.45 || d < 1.5) continue;
      if (d + a * 6 < bs) {
        bs = d + a * 6;
        best = f;
      }
    }
    if (best) {
      yaw = Math.atan2(best.pos.x - c.pos.x, best.pos.z - c.pos.z);
      dist = Math.min(D.dist, Math.hypot(best.pos.x - c.pos.x, best.pos.z - c.pos.z) - 1.1);
      c.target = best;
    }
    c.setYaw(yaw);
    const d = this.dash;
    d.dir.set(Math.sin(yaw), Math.cos(yaw));
    d.dist = Math.max(2, dist);
    d.done = 0;
    d.t = 0;
    d.phase = 'prep';
    d.cd = D.cooldown;
    d.hits.clear();
    d.last.copy(c.pos);
    c.stop();
    c.playAction('klDashPrep', undefined, 0.08, 0.32 / D.windup);
    HeroCtx.storm?.attach(c.id + GLOW, this.blade.seg, 1.2, true);
    HeroCtx.sfx?.stormCharge(c.pos.x, c.pos.z, 0.7);
    return true;
  }

  private updateDash(dt: number) {
    const c = this.c, d = this.dash, D = HERO.dash;
    d.t += dt;
    if (d.phase === 'prep') {
      if (d.t >= D.windup) {
        d.phase = 'run';
        d.t = 0;
        const cs = c.avatar.clipSpeed('klDashRun') || 8;
        c.playAction('klDashRun', undefined, 0.06, D.speed / cs);
        HeroCtx.sfx?.zap(c.pos.x, c.pos.z, 0.5);
      }
      return;
    }
    if (d.phase === 'run') {
      const step = Math.min(D.speed * dt, d.dist - d.done);
      const ok = c.tryMove(d.dir.x * step, d.dir.y * step);
      c.pos.y = HeroCtx.heightAt(c.pos.x, c.pos.z);
      d.done += step;
      // rastro elétrico atrás de Kael
      const st = HeroCtx.storm;
      if (st && c.pos.distanceTo(d.last) > 0.7) {
        _a.copy(d.last).setY(d.last.y + 0.25 + Math.random() * 0.9);
        _b.copy(c.pos).setY(c.pos.y + 0.25 + Math.random() * 0.9);
        st.arc(_a, _b, 0.35, 7, 0.45, 0.05, true);
        st.arc(_a.setY(d.last.y + 0.05), _b.setY(c.pos.y + 0.05), 0.25, 6, 0.6, 0.035);
        st.sparksAt(_b, 4, 2.5);
        d.last.copy(c.pos);
      }
      // quem fica no caminho é atingido de passagem
      for (const f of c.foes(1.6)) {
        if (d.hits.has(f)) continue;
        d.hits.add(f);
        const p = f.aimPoint(_v);
        f.hit(D.pathDmg, c.pos, { by: c, elemental: D.pathDmg * 0.5, stun: 0.4 });
        HeroCtx.storm?.impact(p.clone(), () => (f.alive ? f.pos : null), 1.6, 0.6);
      }
      // chegou, bateu num obstáculo ou alcançou o alvo: golpe final
      const t = c.target as Foe | null;
      const reached = t?.alive && t.pos && Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z) < 1.7;
      if (!ok || d.done >= d.dist - 0.01 || reached) {
        d.phase = 'hit';
        d.t = 0;
        c.playAction('klDashHit', () => this.endDash(), 0.06);
      }
      c.speed = D.speed;
      return;
    }
    // golpe final: freia deslizando um pouco
    if (d.t < 0.18) c.tryMove(d.dir.x * D.speed * 0.25 * dt, d.dir.y * D.speed * 0.25 * dt);
    c.speed = 0;
  }
  private dashImpact() {
    const c = this.c, D = HERO.dash;
    const cx = c.pos.x + Math.sin(c.yaw) * 1.2, cz = c.pos.z + Math.cos(c.yaw) * 1.2;
    let n = 0;
    for (const f of c.foes(D.radius + 2)) {
      if (Math.hypot(f.pos.x - cx, f.pos.z - cz) - f.radius * 0.6 > D.radius) continue;
      const bonus = this.blade.active ? 1 + HERO.blade.bonus : 1;
      const p = f.aimPoint(_v).clone();
      f.hit(D.dmg * bonus, c.pos, { by: c, elemental: D.dmg * 0.5, stun: D.stun, heavy: true });
      HeroCtx.storm?.impact(p, () => (f.alive ? f.pos : null), 1.8, 1.3);
      n++;
    }
    const tip = _v.set(cx, HeroCtx.heightAt(cx, cz) + 0.2, cz);
    HeroCtx.storm?.flash(tip, 10, 12);
    HeroCtx.storm?.sparksAt(tip, 30, 6);
    HeroCtx.sfx?.zap(cx, cz, 1.2);
    if (n) {
      c.calmT = 0;
      HeroCtx.shake(0.35);
    }
  }
  private endDash() {
    const c = this.c;
    this.dash.phase = 'off';
    if (!this.blade.active) HeroCtx.storm?.detach(c.id + GLOW, 0.5);
    c.action = null;
    c.mode = 'free';
  }

  // ================================================================== Fúria Celestial
  private startUlt(aim: { x: number; z: number }) {
    const c = this.c, u = this.ult;
    u.at.set(aim.x, HeroCtx.heightAt(aim.x, aim.z), aim.z);
    u.phase = 'charge';
    u.t = 0;
    u.arcT = 0;
    u.bolts = 0;
    u.cd = HERO.ultimate.cooldown;
    c.ultOrder = null;
    c.stop();
    c.setYaw(Math.atan2(u.at.x - c.pos.x, u.at.z - c.pos.z));
    c.playAction('klUltCharge', undefined, 0.2, 3 / HERO.ultimate.prepare);
    HeroCtx.fx?.setStorm(1, u.at.clone().lerp(c.pos, 0.5));
    HeroCtx.storm?.attach(c.id + GLOW, this.blade.seg, 2.6, true);
  }

  private updateUlt(dt: number) {
    const c = this.c, u = this.ult, U = HERO.ultimate;
    u.t += dt;
    const st = HeroCtx.storm;
    if (u.phase === 'charge') {
      const k = Math.min(1, u.t / U.prepare);
      // energia sobe do chão pelo corpo até a espada; descargas cada vez mais densas
      u.arcT -= dt;
      if (st && u.arcT <= 0) {
        u.arcT = 0.12 - 0.08 * k;
        const seg = this.blade.seg(_a, _b, _s);
        const ang = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 2.5 * (1 - k * 0.4);
        const g = _v.set(c.pos.x + Math.cos(ang) * r, 0, c.pos.z + Math.sin(ang) * r);
        g.y = HeroCtx.heightAt(g.x, g.z) + 0.05;
        if (seg) st.arc(g, k > 0.4 ? _b : _a, 0.5, 9, 0.12, 0.035 + 0.03 * k, true);
        // em volta do corpo
        const b0 = new THREE.Vector3(c.pos.x + Math.cos(ang) * 0.35, c.pos.y + 0.2 + Math.random() * 1.6, c.pos.z + Math.sin(ang) * 0.35);
        st.arc(b0, b0.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.5, (Math.random() - 0.5) * 0.6)), 0.15, 5, 0.08, 0.02);
        // espada ao céu: raio sobe da ponta às nuvens
        if (k > 0.55 && seg && Math.random() < 0.35) {
          const sky = _b.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 45 + Math.random() * 15, (Math.random() - 0.5) * 8));
          st.arc(_b, sky, 4, 21, 0.1, 0.07 + 0.05 * k, true);
          HeroCtx.fx?.skyFlash(0.3);
        }
      }
      if (u.t >= U.prepare) {
        u.phase = 'strike';
        u.t = 0;
        c.playAction('klUltStrike', () => {
          c.action = null;
          c.mode = 'free';
          if (this.ult.phase === 'strike') this.ult.phase = 'fade';
        }, 0.08);
      }
      return;
    }
    if (u.phase === 'strike' || u.phase === 'fade') {
      // raios secundários depois do principal (cosméticos, dentro da área)
      if (u.bolts > 0 && u.bolts < 4 && u.t > 0.2 + u.bolts * 0.28) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * U.radius * 0.8;
        const p = new THREE.Vector3(u.at.x + Math.cos(a) * r, 0, u.at.z + Math.sin(a) * r);
        p.y = HeroCtx.heightAt(p.x, p.z);
        st?.bolt(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 20, 60, (Math.random() - 0.5) * 20)), p, 0.16, 0.22, 3);
        HeroCtx.fx?.skyFlash(0.6);
        HeroCtx.sfx?.thunder(p.x, p.z, 0.6);
        u.bolts++;
      }
      if (u.phase === 'fade' && u.t > 2.2) {
        u.phase = 'off';
        HeroCtx.fx?.setStorm(0);
      }
    }
  }

  private ultStrike() {
    const c = this.c, u = this.ult, U = HERO.ultimate;
    const p = u.at;
    // o raio principal: do alto das nuvens até o centro, com ramificações; depois a explosão de energia
    HeroCtx.storm?.bolt(new THREE.Vector3(p.x + 6, p.y + 85, p.z - 4), p.clone(), 0.55, 0.45, 8);
    HeroCtx.storm?.bolt(new THREE.Vector3(p.x - 3, p.y + 80, p.z + 5), p.clone().add(new THREE.Vector3(0.6, 0, -0.4)), 0.3, 0.3, 4);
    HeroCtx.fx?.groundBlast(p, U.radius);
    HeroCtx.fx?.skyFlash(1.6);
    HeroCtx.sfx?.thunder(p.x, p.z, 1.8);
    HeroCtx.sfx?.zap(p.x, p.z, 1.6);
    HeroCtx.shake(1);
    // dano com decaimento, atordoamento e limite de alvos (os mais próximos do centro)
    const list = c
      .foes(Math.hypot(p.x - c.pos.x, p.z - c.pos.z) + U.radius + 2)
      .map((f) => ({ f, d: Math.hypot(f.pos.x - p.x, f.pos.z - p.z) }))
      .filter((o) => o.d - o.f.radius * 0.5 < U.radius)
      .sort((a, b) => a.d - b.d)
      .slice(0, U.maxTargets);
    for (const { f, d } of list) {
      const k = Math.min(1, d / U.radius);
      const dmg = U.dmg * (1 - U.falloff * k);
      const point = f.aimPoint(new THREE.Vector3());
      f.hit(dmg, p, { by: c, elemental: dmg * 0.6, stun: U.stun * (1 - 0.4 * k), heavy: true });
      HeroCtx.storm?.impact(point, () => (f.alive ? f.pos : null), 1.8, 1 - k * 0.5);
    }
    if (list.length) c.calmT = 0;
    u.bolts = 1;
    u.t = 0;
  }

  // ================================================================== quadro, eventos, IA
  update(dt: number) {
    const D = this.dash, u = this.ult;
    if (D.cd > 0) D.cd = Math.max(0, D.cd - dt);
    if (u.cd > 0) u.cd = Math.max(0, u.cd - dt);
    if (D.phase !== 'off') this.updateDash(dt);
    if (u.phase !== 'off') this.updateUlt(dt);
    // estado para a interface
    const [b, d, s] = this.abilities;
    b.cd = this.blade.state === 'off' ? this.blade.cd : 0;
    b.activeK = this.blade.state === 'active' ? this.blade.t / HERO.blade.duration : 0;
    d.cd = D.cd;
    d.activeK = D.phase !== 'off' ? 1 : 0;
    s.cd = u.cd;
    s.activeK = u.phase === 'charge' ? this.ultCharge : 0;
  }

  onAnim(name: string, clip: string) {
    if (clip === 'klChannel') {
      this.blade.onEvent(name);
      if (name === 'ignite') HeroCtx.shake(0.15);
    }
    if (clip === 'klDashHit' && name === 'impact') this.dashImpact();
    if (clip === 'klUltCharge') {
      const c = this.c, p = this.ult.at;
      if (name === 'focus') HeroCtx.sfx?.stormCharge(c.pos.x, c.pos.z, 1.6);
      if (name === 'sky') {
        HeroCtx.fx?.skyFlash(0.9);
        HeroCtx.sfx?.thunder(p.x, p.z, 0.9);
      }
      if (name === 'dragon') {
        HeroCtx.fx?.dragon(p, c.pos, 0.95);
        HeroCtx.sfx?.thunder(p.x, p.z, 1.1);
      }
    }
    if (clip === 'klUltStrike' && name === 'strike' && this.ult.phase === 'strike') this.ultStrike();
  }

  strike(base: number) {
    return this.blade.strike(base);
  }

  interrupt() {
    const c = this.c;
    if (this.dash.phase !== 'off') this.endDash();
    if (this.ult.phase === 'charge') {
      // concentração quebrada: devolve parte da energia, recarga curta
      this.ult.phase = 'off';
      c.energy = Math.min(c.maxEnergy, c.energy + HERO.ultimate.energy * 0.5);
      this.ult.cd = HERO.ultimate.cooldown * 0.25;
      HeroCtx.fx?.setStorm(0);
    }
    if (!this.blade.active) HeroCtx.storm?.detach(c.id + GLOW, 0.4);
  }

  /** IA no modo estratégico: Lâmina contra grupos ou alvos fortes, Investida para fechar distância */
  think(_dt: number) {
    const c = this.c, A = HERO.ai;
    // suprema autorizada pelo jogador: aproxima-se até o alcance e lança
    if (c.ultOrder) {
      const o = c.ultOrder;
      const d = Math.hypot(o.x - c.pos.x, o.z - c.pos.z);
      if (this.ult.cd > 0 || c.energy < HERO.ultimate.energy) {
        c.ultOrder = null;
        return;
      }
      if (d > HERO.ultimate.range - 2) {
        if (!c.moving) c.moveTo(o.x, o.z, undefined, { clip: 'klRun', speed: c.runSpeed });
        return;
      }
      c.stop();
      this.use('ultimate', { x: o.x, z: o.z });
      return;
    }
    const t = c.target as Foe | null;
    if (!t || !t.alive || !t.pos) return;
    const d = Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z);
    const crowd = c.foes(10).length;
    if (this.canUse('blade') && d < 12 && (crowd >= 2 || (t as unknown as { maxHp?: number }).maxHp! > 300 || c.hp < c.maxHp * A.bladeHp)) {
      this.use('blade');
      return;
    }
    // reserva energia para a suprema só quando o jogador já pediu; senão usa livremente
    if (this.canUse('dash') && d >= A.dashMin && d <= A.dashMax && c.energy >= HERO.dash.energy) {
      c.stop();
      this.use('dash', { x: t.pos.x, z: t.pos.z });
    }
  }

  serialize() {
    return { blade: this.blade.cd, dash: this.dash.cd, ult: this.ult.cd };
  }
  load(d: Record<string, number>) {
    this.blade.cd = d.blade ?? 0;
    this.dash.cd = d.dash ?? 0;
    this.ult.cd = d.ult ?? 0;
  }
}

type Target = Foe;
