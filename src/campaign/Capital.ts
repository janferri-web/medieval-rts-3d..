import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Soldier, SoldierKind } from '../units/Soldier';
import { GateTarget } from './Siege';
import { CAPITAL, EPILOGUE } from './CampaignConfig';

/**
 * Aldeia da Areia ocupada por Ravian (etapa 6). Zona de defesa sinalizada diante do Portão do Sol
 * (estandartes de Ravian). Antes da prontidão (cerco + aliados), tropas do reino na zona recebem um
 * aviso e, se ficam, uma resposta militar forte sai do portão — limitada (no máximo `responses` por
 * janela de tempo, nunca uma cadeia sem fim); quem recua para fora da zona não é perseguido além da
 * margem e a tropa de resposta volta para dentro. No assalto: portão fechado (alvo do cerco),
 * guarda diante do portão, Ravian e a guarda pessoal atrás; reforços limitados enquanto o portão
 * resiste. Ravian derrotado → fim dos reforços, os homens dele se rendem e se recolhem; as casas do
 * País do Vento nunca são alvo (o reino não entra em guerra com os moradores).
 */
export class CapitalFront {
  gateIndex = -1;
  gate: GateTarget | null = null;
  /** assalto final em curso / vencido */
  assault = false;
  won = false;
  private warned = false;
  private warnT = 0;
  private respT: number[] = [];
  private squad: Soldier[] = [];
  private quietT = 0;
  private defenders: Soldier[] = [];
  private waves = 0;
  private waveT = 0;
  ravian: Soldier | null = null;
  private guard: Soldier[] = [];
  private banners: THREE.Object3D[] = [];
  private checkT = 0;
  onWarn: (() => void) | null = null;
  onResponse: (() => void) | null = null;
  onGateBroken: (() => void) | null = null;
  onVictory: (() => void) | null = null;
  /** depois da vitória: reconstrução da Aldeia da Areia (s de jogo ativo restantes; < 0 = não começou) */
  rebuildT = -1;
  rebuilt = false;
  onRebuilt: (() => void) | null = null;
  private workT = 0;

  constructor(private g: Game) {
    const w = g.wind;
    this.gateIndex = w ? w.gates.findIndex((gt) => gt.name === 'Portão do Sol') : -1;
  }

  /** centro da zona de defesa (diante do portão, do lado de fora) */
  get zone() {
    const gt = this.g.wind?.gates[this.gateIndex];
    if (!gt) return null;
    // +Z local do portão = exterior no trecho sul da muralha
    const ox = Math.sin(gt.yaw), oz = Math.cos(gt.yaw);
    return { x: gt.x + ox * CAPITAL.zoneOffset, z: gt.z + oz * CAPITAL.zoneOffset, r: CAPITAL.zoneR, gx: gt.x, gz: gt.z, ox, oz };
  }
  inZone(x: number, z: number, pad = 0) {
    const Z = this.zone;
    return !!Z && Math.hypot(x - Z.x, z - Z.z) < Z.r + pad;
  }

  /** estandartes de Ravian marcando a borda da zona (visíveis só no terreno descoberto) */
  mark() {
    if (this.banners.length) return;
    const Z = this.zone;
    const kit = this.g.wind?.kit;
    if (!Z || !kit) return;
    for (const a of [-0.9, -0.3, 0.3, 0.9]) {
      const ang = Math.atan2(Z.ox, Z.oz) + a;
      const x = Z.x + Math.sin(ang) * Z.r, z = Z.z + Math.cos(ang) * Z.r;
      if (!this.g.world.isPlayable(x, z)) continue;
      const o = kit.mesh('estandarte');
      o.position.set(x, this.g.world.heightAt(x, z) - 0.05, z);
      o.rotation.y = ang;
      o.name = 'capital.zona';
      this.g.scene.add(o);
      this.g.nav.disc(x, z, 0.4, 1);
      this.banners.push(o);
    }
  }

  private intruders() {
    return this.g.units.units.filter((u) => u.faction === 'kingdom' && !u.dead && u.kind !== 'worker' && !u.carrier && this.inZone(u.pos.x, u.pos.z)) as Soldier[];
  }
  private spawn(kind: SoldierKind, x: number, z: number, name = 'Guarda de Ravian') {
    const g = this.g;
    const q = g.nav.nearestFree(x, z, 10) ?? new THREE.Vector2(x, z);
    const s = g.units.spawnSoldier(kind, q.x, q.y, name, 'ravian');
    s.combat = g.combat;
    s.ai = true;
    s.hold = s.pos.clone();
    return s;
  }
  /** ponto logo fora do portão, a `d` metros, com desvio lateral */
  private outside(d: number, lat = 0) {
    const Z = this.zone!;
    return { x: Z.gx + Z.ox * d + Z.oz * lat, z: Z.gz + Z.oz * d - Z.ox * lat };
  }

  update(dt: number, ready: boolean) {
    if (this.won) return this.rebuildTick(dt);
    if (this.gateIndex < 0) return;
    this.checkT -= dt;
    if (this.checkT > 0) return;
    const step = 1 - this.checkT;
    this.checkT = 1;
    if (!this.assault) this.premature(step, ready);
    else this.assaultTick(step);
  }

  // ------------------------------------------------------------ aproximação prematura
  private clock = 0;
  private premature(dt: number, _ready: boolean) {
    const g = this.g;
    // relógio de jogo (não o tempo real: pausa e simulação acelerada não podem mudar a janela)
    this.clock += dt;
    const now = this.clock;
    this.respT = this.respT.filter((t) => now - t < CAPITAL.responseWindow);
    this.squad = this.squad.filter((s) => !s.dead);
    const intr = this.intruders();
    if (intr.length) {
      this.quietT = 0;
      if (!this.warned) {
        this.warned = true;
        this.warnT = CAPITAL.warnGrace;
        this.onWarn?.();
      }
      this.warnT -= dt;
      if (this.warnT <= 0 && !this.squad.length && this.respT.length < CAPITAL.responses) {
        this.respT.push(now);
        CAPITAL.response.forEach((k, i) => {
          const p = this.outside(4 + Math.floor(i / 4) * 2, (i % 4) * 1.8 - 2.7);
          this.squad.push(this.spawn(k, p.x, p.z));
        });
        this.onResponse?.();
      }
      // a resposta persegue só dentro da zona (+ margem): quem recua escapa
      for (const s of this.squad) {
        if (s.target && (s.target as Soldier).pos && !this.inZone((s.target as Soldier).pos.x, (s.target as Soldier).pos.z, CAPITAL.chasePad)) s.target = null;
        if (!s.target) {
          let best: Soldier | null = null, bd = 1e9;
          for (const u of intr) {
            const d = u.pos.distanceTo(s.pos);
            if (d < bd) (bd = d), (best = u);
          }
          if (best) {
            s.target = best;
            s.ordered = true;
            s.moveTo(best.pos.x, best.pos.z, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
          }
        }
      }
    } else {
      this.quietT += dt;
      if (this.quietT > 4) this.warned = false;
      // ninguém na zona: a resposta volta para dentro e se recolhe
      if (this.quietT > 8 && this.squad.length) {
        const home = this.outside(-6);
        for (const s of this.squad) {
          s.target = null;
          s.ordered = false;
          if (Math.hypot(s.pos.x - home.x, s.pos.z - home.z) < 4) {
            g.units.remove(s);
            s.dead = true;
          } else if (!s.moving) s.moveTo(home.x, home.z, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
        }
      }
    }
  }

  // ------------------------------------------------------------ assalto final
  /** prontidão alcançada: portão fechado, guarda diante dele, Ravian atrás */
  startAssault(restore?: { gateHp: number; broken: boolean; ravianDead: boolean; waves: number }) {
    if (this.assault || this.gateIndex < 0) return;
    this.assault = true;
    this.mark();
    // a resposta prematura (se ainda existe) se junta à defesa
    for (const s of this.squad) if (!s.dead) this.defenders.push(s);
    this.squad = [];
    this.gate = new GateTarget(this.g, this.gateIndex, CAPITAL.gateHp);
    this.gate.onBroken = () => this.gateBroken();
    this.waves = restore?.waves ?? 0;
    this.waveT = CAPITAL.waveEvery;
    if (restore?.broken) {
      this.gate.breakOpen(true);
    } else {
      this.g.wind.setGate(this.gateIndex, false);
      if (restore) this.gate.hp = restore.gateHp;
      CAPITAL.front.forEach((k, i) => {
        const p = this.outside(6 + Math.floor(i / 5) * 2.4, (i % 5) * 2 - 4);
        this.defenders.push(this.spawn(k, p.x, p.z));
      });
    }
    if (!restore?.ravianDead) {
      // Ravian e a guarda pessoal: dentro, atrás do portão (saem quando ele cede)
      const p = this.outside(-9);
      this.ravian = this.spawn('swordsman', p.x, p.z, 'Ravian');
      this.ravian.hp = this.ravian.maxHp = CAPITAL.ravianHp;
      this.ravian.stat.dmg *= 1.6;
      this.ravian.stat.block = 0.5;
      CAPITAL.guard.forEach((k, i) => {
        const q = this.outside(-12 - Math.floor(i / 3) * 2, (i % 3) * 2 - 2);
        this.guard.push(this.spawn(k, q.x, q.z, 'Guarda pessoal de Ravian'));
      });
      if (restore?.broken) this.release();
    } else this.finish(true);
  }

  private assaultTick(dt: number) {
    this.defenders = this.defenders.filter((s) => !s.dead);
    // reforços limitados enquanto o portão resiste e Ravian vive
    if (this.gate && !this.gate.broken && this.ravian && !this.ravian.dead && this.waves < CAPITAL.maxWaves) {
      this.waveT -= dt;
      if (this.waveT <= 0 && this.defenders.length < CAPITAL.waveBelow) {
        this.waveT = CAPITAL.waveEvery;
        this.waves++;
        CAPITAL.wave.forEach((k, i) => {
          const p = this.outside(5, (i % 4) * 2 - 3);
          this.defenders.push(this.spawn(k, p.x, p.z));
        });
        this.g.kc.toasts.say('Reforços de Ravian saem pelo portão lateral', 'attack', true);
      }
    }
    if (this.ravian && this.ravian.dead && !this.won) this.finish(false);
  }

  private gateBroken() {
    this.onGateBroken?.();
    this.release();
  }
  /** portão aberto: Ravian e a guarda saem para lutar */
  private release() {
    for (const s of [this.ravian, ...this.guard]) {
      if (!s || s.dead) continue;
      s.hold = null;
      const p = this.outside(8);
      s.moveTo(p.x, p.z, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
    }
  }

  /** Ravian vencido: fim dos reforços; os homens dele largam as armas e se recolhem */
  private finish(silent: boolean) {
    this.won = true;
    const g = this.g;
    const all = g.units.units.filter((u) => u.faction === 'ravian' && !u.dead && this.inZone(u.pos.x, u.pos.z, 120)) as Soldier[];
    const home = this.outside(-14);
    for (const s of all) {
      s.faction = 'wind';
      s.target = null;
      s.ordered = false;
      s.ai = false;
      s.hold = null;
      s.moveTo(home.x, home.z, () => {
        g.units.remove(s);
        s.dead = true;
      }, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
    }
    if (this.gate && !this.gate.broken) this.gate.breakOpen(true);
    if (!silent) this.onVictory?.();
    if (!this.rebuilt && this.rebuildT < 0) this.rebuildT = EPILOGUE.rebuildTime;
  }

  /** progresso da reconstrução (0–1) */
  get rebuildK() {
    return this.rebuilt ? 1 : this.rebuildT < 0 ? 0 : 1 - this.rebuildT / EPILOGUE.rebuildTime;
  }
  /** obra no portão: poeira e marteladas enquanto os moradores reconstroem; no fim, folhas reparadas */
  private rebuildTick(dt: number) {
    if (this.rebuilt || this.rebuildT < 0) return;
    // só jogo ativo (a simulação parada não reconstrói)
    if (this.g.timeScale <= 0) return;
    this.rebuildT -= dt;
    this.workT -= dt;
    const gt = this.gateIndex >= 0 ? this.g.wind.gates[this.gateIndex] : null;
    if (gt && this.workT <= 0) {
      this.workT = 2.5 + Math.random() * 2;
      const y = this.g.world.groundAt(gt.x, gt.z);
      this.g.naval.fx.emit('dust', gt.x + (Math.random() - 0.5) * 4, y + 1 + Math.random() * 3, gt.z, 4, { vy: 0.6, spread: 0.8 });
      this.g.sfx.thud(gt.x, gt.z, 0.35);
    }
    if (this.rebuildT <= 0) this.finishRebuild(false);
  }
  private finishRebuild(silent: boolean) {
    if (this.rebuilt) return;
    this.rebuilt = true;
    this.rebuildT = 0;
    this.gate?.repair();
    if (!silent) this.onRebuilt?.();
  }

  serialize() {
    return { rebuildT: Math.round(this.rebuildT), rebuilt: this.rebuilt, assault: this.assault, won: this.won, gateHp: this.gate?.hp ?? CAPITAL.gateHp, broken: !!this.gate?.broken, ravianDead: this.won || !!this.ravian?.dead, waves: this.waves };
  }
  load(d: ReturnType<CapitalFront['serialize']> | undefined) {
    if (!d) return;
    if (d.won) {
      this.won = true;
      this.assault = true;
      this.gate = new GateTarget(this.g, this.gateIndex, CAPITAL.gateHp);
      if (this.gateIndex >= 0) this.gate.breakOpen(true);
      this.rebuildT = d.rebuildT ?? EPILOGUE.rebuildTime;
      if (d.rebuilt) this.finishRebuild(true);
      return;
    }
    if (d.assault) this.startAssault({ gateHp: d.gateHp, broken: d.broken, ravianDead: d.ravianDead, waves: d.waves });
  }
}
