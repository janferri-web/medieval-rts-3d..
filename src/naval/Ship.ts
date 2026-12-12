import * as THREE from 'three';
import type { ShipModel } from './ShipBuilder';
import { hullSize, type ShipSpec, type Faction } from './ShipTypes';
import type { NavalNav } from './NavalNav';
import type { Target, FactionId } from '../combat/Targets';
import type { NavalWorld } from './NavalWorld';
import { damp } from '../utils/math';

export interface GunState {
  port: THREE.Vector3;
  side: 1 | -1;
  row: 0 | 1;
  reload: number; // s restantes
  prep: number; // s até disparar (>0 = preparando)
  recoil: number; // 0..1
  target: THREE.Vector3 | null;
}

export type ShipState = 'ok' | 'sinking' | 'sunk';

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();

/**
 * Navio: física simplificada de deslocamento (inércia, aceleração progressiva, raio de curva
 * dependente do tamanho, adernamento nas curvas, balanço das ondas), canhões, dano, incêndio
 * e afundamento.
 */
export class Ship implements Target {
  static nextId = 1;
  readonly id = Ship.nextId++;
  readonly targetKind = 'ship' as const;
  readonly root = new THREE.Group();
  readonly spec: ShipSpec;
  x = 0;
  z = 0;
  heading = 0; // 0 = proa para +Z
  speed = 0;
  omega = 0;
  throttle = 0;
  rudder = 0;
  heel = 0;
  kick = 0;
  /** rasgos nas velas por tiros altos no cordame (0..0,6) */
  rigDamage = 0; // impulso de recuo/impacto no balanço
  private kickV = 0;
  hp: number;
  fire = 0; // 0..1
  state: ShipState = 'ok';
  sinkT = 0;
  private sinkRoll = 0;
  private sinkPitch = 0;
  readonly guns: GunState[];
  path: THREE.Vector2[] = [];
  pathIdx = 0;
  arriveRadius = 6;
  onArrive: (() => void) | null = null;
  /** quando definido, o navio mantém este rumo (ex.: bordada contra o alvo) */
  holdHeading: number | null = null;
  holdThrottle = 0;
  /** passageiros a bordo (tropas, arqueiros) */
  readonly aboard: { unit: unknown; slot: number }[] = [];
  name = '';
  /** tempo bloqueado por baixio (s) */
  aground = 0;
  /** IA do navio (cenário) */
  ai: import('./NavalAI').ShipAI | null = null;
  selected = false;
  lastHitBy: Ship | null = null;
  private wavePhase = Math.random() * 100;
  readonly bob = new THREE.Vector3();
  radius: number;
  /** resistência mínima (0 = pode afundar); ao chegar nela o navio se rende (`struck`) */
  minHp = 0;
  /** veteranos do Almirantado do Falcão: recarga (fator) e velocidade (fator) próprios do navio */
  reloadK = 1;
  speedK = 1;
  struck = false;
  /** bote auxiliar (naus e galeões) */
  boat: import('./Transport').Rowboat | null = null;

  constructor(
    readonly model: ShipModel,
    public factionDef: Faction,
    private nav: NavalNav,
    private world: NavalWorld,
  ) {
    this.spec = model.spec;
    this.hp = this.spec.hp;
    this.radius = this.spec.length * 0.5;
    this.root.add(model.group);
    this.guns = model.gunports.map((p) => ({ port: p.pos.clone(), side: p.side, row: p.row, reload: Math.random() * 2, prep: 0, recoil: 0, target: null }));
  }

  get faction(): FactionId {
    return this.factionDef.id;
  }
  get alive() {
    return this.state === 'ok';
  }
  get hpFrac() {
    return Math.max(0, this.hp / this.spec.hp);
  }
  get damageState(): 'intacto' | 'danificado' | 'crítico' | 'destruído' {
    const f = this.hpFrac;
    return this.state !== 'ok' ? 'destruído' : f > 0.7 ? 'intacto' : f > 0.4 ? 'danificado' : 'crítico';
  }

  place(x: number, z: number, heading: number) {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.syncTransform(0);
  }

  aimPoint(out: THREE.Vector3) {
    return out.set(this.x, 1.5 - this.sinkT * 2, this.z);
  }

  /** Converte ponto local do navio para mundo. */
  toWorld(local: THREE.Vector3, out = new THREE.Vector3()) {
    return out.copy(local).applyMatrix4(this.root.matrixWorld);
  }

  // ------------------------------------------------------------------ navegação
  goTo(x: number, z: number, onArrive?: () => void, radius = 6): boolean {
    const p = this.nav.path(this.x, this.z, x, z, this.spec);
    this.holdHeading = null;
    if (!p) return false;
    this.path = p;
    this.pathIdx = 0;
    this.arriveRadius = radius;
    this.onArrive = onArrive ?? null;
    return true;
  }
  stopNav() {
    this.path = [];
    this.pathIdx = 0;
    this.onArrive = null;
  }
  get navigating() {
    return this.pathIdx < this.path.length;
  }

  /** ângulo relativo entre a proa e um ponto (rad, -π..π, + = à esquerda/bombordo) */
  bearingTo(x: number, z: number) {
    let d = Math.atan2(x - this.x, z - this.z) - this.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  private steer(dt: number) {
    const s = this.spec;
    if (this.state !== 'ok') {
      // sem controle: deriva e para
      this.throttle = 0;
      this.rudder = damp(this.rudder, 0.4, 0.5, dt);
      return;
    }
    if (this.navigating) {
      const wp = this.path[this.pathIdx];
      const dx = wp.x - this.x, dz = wp.y - this.z;
      const dist = Math.hypot(dx, dz);
      const last = this.pathIdx === this.path.length - 1;
      if (dist < (last ? this.arriveRadius : Math.max(8, s.length * 0.6))) {
        this.pathIdx++;
        if (!this.navigating) {
          const cb = this.onArrive;
          this.onArrive = null;
          cb?.();
        }
      } else {
        const err = this.bearingTo(wp.x, wp.y);
        this.rudder = THREE.MathUtils.clamp(err * 2.2, -1, 1);
        // frenagem: distância de parada ~ v²/(2·desaceleração)
        const decel = s.accel * 0.6;
        const remain = last ? dist : dist + 30;
        const vMax = Math.sqrt(2 * decel * Math.max(0, remain - this.arriveRadius * 0.5));
        const turnSlow = Math.abs(err) > 1.4 ? 0.35 : Math.abs(err) > 0.7 ? 0.65 : 1;
        this.throttle = Math.max(0.22, Math.min(1, vMax / s.maxSpeed) * turnSlow);
      }
    } else if (this.holdHeading !== null) {
      let err = this.holdHeading - this.heading;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      this.rudder = THREE.MathUtils.clamp(err * 2.2, -1, 1);
      this.throttle = this.holdThrottle;
    } else {
      this.throttle = 0;
      this.rudder = damp(this.rudder, 0, 2, dt);
    }
  }

  update(dt: number, t: number) {
    const s = this.spec;
    this.steer(dt);
    // velocidade com inércia (avarias e incêndio reduzem a velocidade máxima)
    const dmgK = this.state !== 'ok' ? 0 : 0.45 + 0.55 * Math.min(1, this.hpFrac / 0.4);
    const vT = this.throttle * s.maxSpeed * this.speedK * dmgK * (1 - this.fire * 0.25);
    const a = vT > this.speed ? s.accel : s.accel * 0.55;
    this.speed += THREE.MathUtils.clamp(vT - this.speed, -a * dt, a * dt);
    // curva: precisa de seguimento (velocidade) e tem inércia proporcional ao porte
    const steerK = THREE.MathUtils.clamp(this.speed / (s.maxSpeed * 0.35), 0.12, 1);
    const omT = this.rudder * s.turnRate * steerK;
    const sz = hullSize(s.cls);
    const inertia = sz === 'caravel' ? 0.8 : sz === 'nau' ? 1.5 : 2.4;
    this.omega += (omT - this.omega) * Math.min(1, dt / inertia);
    this.heading += this.omega * dt;
    let nx = this.x + Math.sin(this.heading) * this.speed * dt;
    let nz = this.z + Math.cos(this.heading) * this.speed * dt;
    // não atravessa terreno nem baixios: a proa "sente" o fundo
    // (só bloqueia quando o movimento leva a águas mais rasas; sair do raso é sempre permitido)
    const fx = Math.sin(this.heading) * s.length * 0.45, fz = Math.cos(this.heading) * s.length * 0.45;
    const bowNow = this.nav.depthAt(this.x + fx, this.z + fz), bowNext = this.nav.depthAt(nx + fx, nz + fz);
    const hereNow = this.nav.depthAt(this.x, this.z), hereNext = this.nav.depthAt(nx, nz);
    // barcos leves da campanha (calado < 1,5 m) encostam mais na praia: a proa só sente abaixo de 0,4 m
    const bowMin = s.draft < 1.5 ? 0.4 : 0.7;
    if (this.state === 'ok' && ((bowNext < bowMin && bowNext <= bowNow + 1e-3) || (hereNext < s.draft * 0.6 && hereNext <= hereNow + 1e-3))) {
      this.speed *= Math.max(0, 1 - dt * 3);
      nx = this.x;
      nz = this.z;
      this.aground += dt;
      // encalhe iminente: ciá (marcha a ré lenta) para recuperar o governo
      if (this.aground > 2.5) {
        const bx = this.x - Math.sin(this.heading) * 0.6 * dt, bz = this.z - Math.cos(this.heading) * 0.6 * dt;
        if (this.nav.depthAt(bx - fx, bz - fz) > s.draft * 0.6) {
          nx = bx;
          nz = bz;
        }
        this.omega += this.rudder * s.turnRate * 0.25 * dt;
      }
    } else this.aground = Math.max(0, this.aground - dt);
    this.x = nx;
    this.z = nz;
    // adernamento: para fora da curva, maior nos navios pequenos
    const heelK = sz === 'caravel' ? 0.11 : sz === 'nau' ? 0.07 : 0.05;
    this.heel = damp(this.heel, THREE.MathUtils.clamp(-this.omega * this.speed * heelK * 6, -0.14, 0.14), 1.5, dt);
    // impulsos (recuo de canhões, impactos): mola amortecida
    this.kickV += (-this.kick * 6 - this.kickV * 2.2) * dt;
    this.kick += this.kickV * dt;
    // velas: enfunadas conforme a velocidade e o pano
    const u = this.model.sailMat.userData.u as { uFill: { value: number }; uTear: { value: number }; uBurn: { value: number } };
    u.uFill.value = damp(u.uFill.value, 0.25 + 0.75 * Math.min(1, this.throttle + this.speed / s.maxSpeed) * (this.state === 'ok' ? 1 : 0.2), 1.2, dt);
    this.model.tick?.(this, dt, t);
    // canhões
    for (const g of this.guns) {
      if (g.reload > 0) g.reload -= dt;
      if (g.recoil > 0) g.recoil = Math.max(0, g.recoil - dt * (g.recoil > 0.7 ? 1.2 : 0.45));
      if (g.prep > 0) {
        g.prep -= dt;
        if (g.prep <= 0 && g.target && this.state === 'ok') this.fireGun(g);
      }
    }
    // incêndio: dano contínuo, propaga-se e é combatido pela tripulação
    if (this.fire > 0) {
      this.hp -= this.fire * 8 * dt;
      // navio que não afunda nesta cena: o fogo também para no limite (a tripulação o domina)
      if (this.minHp > 0 && this.hp < this.minHp) {
        this.hp = this.minHp;
        this.struck = true;
        this.fire = Math.min(this.fire, 0.3);
      }
      // a tripulação combate o fogo (navios maiores têm mais homens); acima de ~60% ele se alastra
      const crew = sz === 'caravel' ? 0.035 : sz === 'nau' ? 0.05 : 0.065;
      this.fire = THREE.MathUtils.clamp(this.fire + (this.fire > 0.62 ? 0.02 : -crew) * dt, 0, 1);
      u.uBurn.value = Math.max(u.uBurn.value, this.fire * 0.8);
      if (this.hp <= 0 && this.state === 'ok') this.destroy();
    }
    // estados visuais de dano
    const dm = 1 - this.hpFrac;
    (this.model.hullMat.userData.u as { uDamage: { value: number } }).uDamage.value = damp((this.model.hullMat.userData.u as { uDamage: { value: number } }).uDamage.value, Math.min(1, dm * 1.1), 2, dt);
    u.uTear.value = damp(u.uTear.value, Math.min(0.85, (this.hpFrac < 0.4 ? 0.25 + (0.4 - this.hpFrac) * 1.2 : this.hpFrac < 0.7 ? 0.08 : 0) + this.rigDamage), 1, dt);
    if (this.state === 'sinking') this.updateSinking(dt);
    this.syncTransform(t);
  }

  private syncTransform(t: number) {
    const s = this.spec;
    // ondas: navios pequenos balançam mais e mais rápido
    const sz = hullSize(s.cls);
    const k = sz === 'caravel' ? 1 : sz === 'nau' ? 0.7 : 0.5;
    const tt = t + this.wavePhase;
    const heave = (Math.sin(tt * 0.9 * (1.3 - k * 0.3)) * 0.12 + Math.sin(tt * 1.7 + 1) * 0.05) * k;
    const pitch = (Math.sin(tt * 0.75 + 0.5) * 0.018 + Math.sin(tt * 1.35) * 0.008) * k;
    const roll = (Math.sin(tt * 0.62 + 2.1) * 0.03 + Math.sin(tt * 1.15) * 0.012) * k + this.heel + this.kick * 0.05;
    const sinkY = this.state === 'ok' ? 0 : this.sinkDepth();
    this.bob.set(heave, pitch, roll);
    this.root.position.set(this.x, this.nav.level + heave - sinkY, this.z);
    this.root.rotation.set(pitch + this.sinkPitch, this.heading, roll + this.sinkRoll, 'YXZ');
    this.root.updateMatrixWorld(true);
  }

  // ------------------------------------------------------------------ canhões
  /** Pontos da boca do canhão e direção de tiro (mundo). */
  muzzle(g: GunState, outPos: THREE.Vector3, outDir: THREE.Vector3) {
    outPos.copy(g.port).add(_v.set(g.side * 0.7, 0.02, 0)).applyMatrix4(this.root.matrixWorld);
    outDir.set(g.side, 0, 0).transformDirection(this.root.matrixWorld);
    return outPos;
  }

  /** Arco de tiro: o alvo precisa estar dentro de ±38° da perpendicular do bordo. */
  canBear(side: 1 | -1, x: number, z: number) {
    const b = this.bearingTo(x, z);
    const want = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    return Math.abs(b - want) < 0.66;
  }

  /** Ordena disparos: um canhão (individual) ou todos os carregados do bordo (salva). */
  fireAt(target: THREE.Vector3, salvo = true): number {
    if (this.state !== 'ok') return 0;
    const dist = Math.hypot(target.x - this.x, target.z - this.z);
    if (dist > this.spec.range) return 0;
    let n = 0;
    for (const side of [1, -1] as const) {
      if (!this.canBear(side, target.x, target.z)) continue;
      const ready = this.guns.filter((g) => g.side === side && g.reload <= 0 && g.prep <= 0);
      const list = salvo ? ready : ready.slice(0, 1);
      list.forEach((g, i) => {
        g.target = target.clone();
        g.prep = 0.35 + i * (this.spec.cls === 'galleon' ? 0.16 : 0.22) + Math.random() * 0.08;
        g.reload = this.spec.reload * this.reloadK * (0.9 + Math.random() * 0.25) + g.prep;
        // pavio aceso (faísca) — preparação visual
        this.world.gunSpark(this, g);
        n++;
      });
    }
    return n;
  }

  private fireGun(g: GunState) {
    const pos = new THREE.Vector3(), dir = new THREE.Vector3();
    this.muzzle(g, pos, dir);
    g.recoil = 1;
    this.kickV += g.side * (this.spec.cls === 'galleon' ? 0.35 : this.spec.cls === 'nau' ? 0.5 : 0.7);
    this.world.cannonFired(this, g, pos, dir, g.target!);
    g.target = null;
  }

  // ------------------------------------------------------------------ dano
  hit(damage: number, from: THREE.Vector3, opts: { fire?: boolean; point?: THREE.Vector3; heavy?: boolean } = {}) {
    if (this.state !== 'ok') return;
    const d = damage * (1 - this.spec.armor);
    this.hp -= d;
    // navio que não afunda nesta cena (capitânia do falcão): arria a bandeira em vez de ir a pique
    if (this.minHp > 0 && this.hp < this.minHp) {
      this.hp = this.minHp;
      this.struck = true;
    }
    // balanço pelo impacto (lado atingido)
    const side = Math.sign(this.bearingTo(from.x, from.z)) || 1;
    this.kickV -= side * Math.min(1.2, d / 40);
    if (opts.fire) this.fire = Math.min(1, this.fire + 0.12);
    else if (opts.heavy && Math.random() < 0.18 + (1 - this.hpFrac) * 0.25) this.fire = Math.min(1, this.fire + 0.18);
    if (this.hp <= 0) this.destroy();
  }

  destroy() {
    if (this.state !== 'ok') return;
    this.state = 'sinking';
    this.hp = 0;
    this.sinkT = 0;
    this.fire = Math.max(this.fire, 0.6);
    this.stopNav();
    this.world.shipDestroyed(this);
  }

  private rollDir = Math.random() < 0.5 ? -1 : 1;
  private bowDown = Math.random() < 0.5;
  private sinkDepth() {
    const t = this.sinkT;
    return Math.min(this.spec.depth + 30, t < 6 ? t * 0.25 : 1.5 + Math.pow(t - 6, 1.6) * 0.32);
  }
  private updateSinking(dt: number) {
    this.sinkT += dt;
    const t = this.sinkT;
    // aderna progressivamente e mergulha pela proa ou popa
    this.sinkRoll = damp(this.sinkRoll, this.rollDir * Math.min(0.7, 0.08 + t * 0.03), 0.4, dt);
    this.sinkPitch = damp(this.sinkPitch, (this.bowDown ? 1 : -1) * Math.min(0.3, t * 0.012), 0.3, dt);
    this.world.sinkingFx(this, dt);
    if (this.sinkDepth() > this.spec.depth + 26) {
      this.state = 'sunk';
      this.root.visible = false;
    }
  }

  /** Posição mundial de um posto do convés (acompanha balanço e inclinação). */
  slotWorld(i: number, out = new THREE.Vector3()) {
    return out.copy(this.model.slots[i].pos).applyMatrix4(this.root.matrixWorld);
  }
  get matrix() {
    return this.root.matrixWorld;
  }
}

export const _unusedM = _m;
