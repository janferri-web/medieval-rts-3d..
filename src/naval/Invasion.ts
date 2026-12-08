import * as THREE from 'three';
import type { NavalWorld } from './NavalWorld';
import type { Ship } from './Ship';
import { ShipAI } from './NavalAI';
import { LandingOp, Rowboat, Gangplank, plankEnd, embarkViaPlank } from './Transport';
import type { ShipClass } from './ShipTypes';
import type { UnitManager } from '../units/UnitManager';
import type { Soldier, SoldierKind } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { CombatSystem } from '../combat/CombatSystem';
import type { Castle } from '../buildings/Castle';
import type { Target, FactionId } from '../combat/Targets';
import { BALANCE } from '../config/balance';

export interface ScenarioHost {
  naval: NavalWorld;
  units: UnitManager;
  combat: CombatSystem;
  castle: Castle;
}

export const PHASES = ['Preparação', 'Aproximação da frota', 'Batalha naval', 'Bombardeio da aldeia', 'Desembarque', 'Invasão terrestre', 'Fim'] as const;

/** Frota invasora: classe, nome, posição na formação (direita, frente) e tropas a bordo. */
const INVADER_FLEET: { cls: ShipClass; name: string; off: [number, number]; troops: SoldierKind[]; archers: number }[] = [
  { cls: 'caravel', name: 'Gaivota', off: [0, 34], troops: ['swordsman', 'spearman'], archers: 2 },
  { cls: 'caravel', name: 'Falcão', off: [-30, 20], troops: ['swordsman', 'swordsman'], archers: 2 },
  { cls: 'caravel', name: 'Andorinha', off: [30, 20], troops: ['spearman', 'swordsman'], archers: 2 },
  { cls: 'nau', name: 'Santa Brígida', off: [-22, -6], troops: ['swordsman', 'swordsman', 'spearman', 'spearman'], archers: 3 },
  { cls: 'nau', name: 'Estrela do Sul', off: [22, -6], troops: ['spearman', 'swordsman', 'spearman', 'swordsman'], archers: 3 },
  { cls: 'galleon', name: 'Leão Rubro', off: [0, -34], troops: ['swordsman', 'spearman', 'swordsman', 'spearman', 'swordsman'], archers: 4 },
];

/** Ponto de partida da frota invasora (extremo nordeste da baía) e ponto de reunião. */
const FLEET_START = new THREE.Vector2(226, -214);
const FLEET_RALLY = new THREE.Vector2(158, -138);

/**
 * Cenário reproduzível de invasão naval: aproximação em formação, batalha naval, bombardeio,
 * desembarque (prancha nas caravelas, botes nas naus/galeão) e invasão terrestre com apoio
 * naval. O resultado não é predeterminado: depende de alcance, recarga, manobra, incêndios e combate.
 */
export class InvasionScenario {
  phase = 0;
  running = false;
  elapsed = 0;
  phaseTime = 0;
  outcome = '';
  readonly log: string[] = [];
  private ais: ShipAI[] = [];
  private spawned: Unit[] = [];
  private ops: LandingOp[] = [];
  private boats: Rowboat[] = [];
  private marched = new Set<LandingOp>();
  private landingStarted = new Set<Ship>();
  private usedAnchors: THREE.Vector2[] = [];
  private beaches: THREE.Vector2[] = [];
  private formed = false;

  /**
   * Formação defensiva: a infantaria do Reino forma uma linha em duas fileiras entre a praia de
   * desembarque e a aldeia (de frente para a praia); arqueiros 6 m atrás, em linha aberta.
   * Os guerreiros mantêm a posição e só avançam contra quem chega ao alcance.
   */
  private formDefense() {
    const b = this.beaches[0];
    if (!b) return;
    const gate = this.h.castle.gate;
    const dir = new THREE.Vector2(gate.x - b.x, gate.z - b.y).normalize(); // praia → aldeia
    const side = new THREE.Vector2(-dir.y, dir.x);
    const front = new THREE.Vector2(b.x + dir.x * 20, b.y + dir.y * 20);
    const defenders = this.h.units.units.filter((u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && !u.carrier) as Soldier[];
    const melee = defenders.filter((u) => u.kind !== 'archer');
    const archers = defenders.filter((u) => u.kind === 'archer');
    const perRow = Math.ceil(melee.length / 2);
    melee.forEach((u, i) => {
      const row = Math.floor(i / perRow), col = (i % perRow) - (perRow - 1) / 2;
      const x = front.x + side.x * col * 1.5 - dir.x * row * 1.6, z = front.y + side.y * col * 1.5 - dir.y * row * 1.6;
      u.target = null;
      u.march = new THREE.Vector3(x, 0, z);
      u.moveTo(x, z, () => u.faceTo(Math.atan2(-dir.x, -dir.y)), { clip: `${u.prefix}Run`, speed: BALANCE.runSpeed });
    });
    archers.forEach((u, i) => {
      const col = i - (archers.length - 1) / 2;
      const x = front.x - dir.x * 6 + side.x * col * 2.4, z = front.y - dir.y * 6 + side.y * col * 2.4;
      u.march = new THREE.Vector3(x, 0, z);
      u.moveTo(x, z, () => u.faceTo(Math.atan2(-dir.x, -dir.y)), { clip: 'arRun', speed: BALANCE.runSpeed });
    });
    this.say('O Reino forma a linha de defesa diante da praia.');
  }
  private embark: { ship: Ship; plank: Gangplank; pending: number } | null = null;
  private veterans: { u: Soldier; x: number; z: number }[] = [];
  private ring: THREE.Mesh;
  selectedShip: Ship | null = null;

  constructor(private h: ScenarioHost) {
    const g = new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf2d27a, transparent: true, opacity: 0.75, depthWrite: false }));
    this.ring.renderOrder = 12;
    this.ring.visible = false;
    h.naval.group.add(this.ring);
    // quem está a bordo de um navio perdido cai/afunda com ele
    h.naval.onShipDestroyed = (s) => {
      if (!this.running) return;
      this.say(`${s.name} foi a pique.`);
      for (const a of s.aboard) {
        const u = a.unit as Unit;
        this.after(0.4 + Math.random() * 3, () => u.die());
      }
    };
  }

  get phaseName() {
    return PHASES[this.phase];
  }

  private say(msg: string) {
    const m = Math.floor(this.elapsed / 60), s = Math.floor(this.elapsed % 60);
    this.log.unshift(`${m}:${String(s).padStart(2, '0')} ${msg}`);
    if (this.log.length > 6) this.log.pop();
  }

  // ------------------------------------------------------------------ montagem
  reset() {
    const { naval, units, castle } = this.h;
    for (const op of this.ops) op.dispose();
    this.embark?.plank.mesh.removeFromParent();
    this.embark = null;
    for (const b of this.boats) b.group.removeFromParent();
    for (const u of this.spawned) units.remove(u);
    naval.clear();
    castle.restore();
    for (const v of this.veterans) {
      v.u.demo('rise');
      v.u.ai = false;
      v.u.target = null;
      v.u.march = null;
      v.u.transfer = null;
      v.u.carrier = null;
      v.u.place(v.x, v.z, 0);
    }
    this.ais = [];
    this.timers.length = 0;
    this.spawned = [];
    this.ops = [];
    this.boats = [];
    this.marched.clear();
    this.landingStarted.clear();
    this.usedAnchors = [];
    this.beaches = [];
    this.formed = false;
    this.phase = 0;
    this.elapsed = this.phaseTime = 0;
    this.outcome = '';
    this.log.length = 0;
    this.running = false;
    this.select(null);
  }

  start() {
    this.reset();
    const { naval, units, combat, castle } = this.h;
    // veteranos já existentes no mapa passam a defender a aldeia
    if (!this.veterans.length)
      for (const u of units.units) if (u.kind !== 'worker') this.veterans.push({ u: u as Soldier, x: u.pos.x, z: u.pos.z });
    for (const v of this.veterans) this.arm(v.u);

    // ---- frota invasora em formação
    const head = Math.atan2(FLEET_RALLY.x - FLEET_START.x, FLEET_RALLY.y - FLEET_START.y);
    const fwd = new THREE.Vector2(Math.sin(head), Math.cos(head));
    const right = new THREE.Vector2(-fwd.y, fwd.x);
    let n = 0;
    for (const f of INVADER_FLEET) {
      const spec = { x: FLEET_START.x + right.x * f.off[0] + fwd.x * f.off[1], z: FLEET_START.y + right.y * f.off[0] + fwd.y * f.off[1] };
      const ship = this.spawnShip(f.cls, 'invaders', spec.x, spec.z, head, f.name);
      const ai = ship.ai!;
      ai.home.set(FLEET_START.x + 10, FLEET_START.y - 10);
      ai.order = { kind: 'move', x: FLEET_RALLY.x + right.x * f.off[0] + fwd.x * f.off[1], z: FLEET_RALLY.y + right.y * f.off[0] + fwd.y * f.off[1] };
      // tropas no convés e arqueiros nos castelos/amuradas
      const troopSlots = ship.model.slots.map((s, i) => ({ s, i })).filter((o) => o.s.kind === 'troop');
      const archerSlots = ship.model.slots.map((s, i) => ({ s, i })).filter((o) => o.s.kind === 'archer');
      f.troops.forEach((k, i) => this.aboard(ship, troopSlots[i].i, k, `${ship.name} ${++n}`));
      for (let i = 0; i < f.archers && i < archerSlots.length; i++) this.aboard(ship, archerSlots[i].i, 'archer', `Arqueiro ${++n}`, true);
    }

    // ---- frota defensora
    const nau = this.spawnShip('nau', 'kingdom', 96, -66, -2.2, 'Pinheiro Real');
    const garca = this.spawnShip('caravel', 'kingdom', 118, -96, -2.4, 'Garça');
    for (const [s, k] of [[nau, 3], [garca, 2]] as [Ship, number][]) {
      const ar = s.model.slots.map((x, i) => ({ x, i })).filter((o) => o.x.kind === 'archer');
      for (let i = 0; i < k; i++) this.aboard(s, ar[i].i, 'archer', `Arqueiro real ${i + 1}`, true);
    }
    // caravela atracada junto à aldeia: arqueiros embarcam pela prancha (processo inverso)
    const site = naval.nav.landingSite(castle.yardCenter, (garca.spec), [])!;
    const lontra = this.spawnShip('caravel', 'kingdom', site.anchor.x, site.anchor.y, site.facing - Math.PI / 2, 'Lontra');
    lontra.root.updateMatrixWorld(true);
    const side: 1 | -1 = lontra.bearingTo(site.beach.x, site.beach.y) > 0 ? 1 : -1;
    const end = plankEnd(naval, lontra, side, site.beach);
    if (end) {
      const plank = new Gangplank(lontra, side, end, naval.mats.wood);
      naval.group.add(plank.mesh);
      plank.update();
      this.embark = { ship: lontra, plank, pending: 0 };
      const ar = lontra.model.slots.map((x, i) => ({ x, i })).filter((o) => o.x.kind === 'archer');
      for (let i = 0; i < 2; i++) {
        const u = this.spawnLand('archer', castle.gate.x + 3 + i * 1.5, castle.gate.z - 3, `Arqueiro da Lontra ${i + 1}`, 'kingdom');
        u.ai = false;
        this.embark.pending++;
        const slot = ar[i].i;
        setTimeoutSim(this, 1 + i * 2.5, () =>
          embarkViaPlank(u, lontra, plank, slot, () => {
            this.arm(u);
            this.embark!.pending--;
          }),
        );
      }
    }
    // ---- defensores em terra: arqueiros na margem e infantaria junto ao castelo
    const shore = [[52, -6], [57, -9], [62, -8], [47, -4], [44, 2], [50, 2], [56, 0], [60, 3]];
    shore.forEach(([x, z], i) => this.arm(this.spawnLand('archer', x, z, `Arqueiro ${['Ivar', 'Leif', 'Sven', 'Ragna', 'Bodil', 'Toke', 'Alrik', 'Signe'][i]}`, 'kingdom')));
    const guard: [SoldierKind, number, number, string][] = [
      ['swordsman', 40, -2, 'Gunnar'], ['spearman', 42, 0, 'Asbjorn'], ['swordsman', 44, -3, 'Torvald'], ['spearman', 46, -1, 'Hakon'],
      ['swordsman', 38, 0, 'Eirik'], ['spearman', 36, -2, 'Ulf'],
    ];
    for (const [k, x, z, nm] of guard) this.arm(this.spawnLand(k, x, z, nm, 'kingdom'));
    combat.buildings = [castle];
    combat.refuge.set(castle.yardCenter.x - 18, 0, castle.yardCenter.z + 22);
    this.running = true;
    this.phase = 1;
    this.say('Frota invasora avistada a nordeste.');
  }

  private spawnShip(cls: ShipClass, f: FactionId, x: number, z: number, heading: number, name: string) {
    const { naval } = this.h;
    const p = naval.nav.okAt(x, z, { ...naval_spec(cls) }, 1) ? new THREE.Vector2(x, z) : naval.nav.nearestOk(x, z, naval_spec(cls)) ?? new THREE.Vector2(x, z);
    const s = naval.spawn(cls, f as "kingdom" | "invaders", p.x, p.y, heading, name);
    s.ai = new ShipAI(s, naval);
    this.ais.push(s.ai);
    s.ai.landFire = () => this.landTargetsFor(s.faction);
    if (s.spec.hasBoat) {
      const b = new Rowboat(s, naval.mats.wood);
      s.boat = b;
      naval.group.add(b.group);
      this.boats.push(b);
    }
    s.root.updateMatrixWorld(true);
    return s;
  }

  private spawnLand(k: SoldierKind, x: number, z: number, name: string, f: FactionId) {
    const u = this.h.units.spawnSoldier(k, x, z, name, f);
    this.spawned.push(u);
    return u;
  }

  private aboard(ship: Ship, slot: number, k: SoldierKind, name: string, armed = false) {
    const sl = ship.model.slots[slot];
    const u = this.spawnLand(k, ship.x, ship.z, name, ship.faction);
    u.carrier = { obj: ship.root, local: sl.pos.clone(), yaw: sl.yaw };
    ship.aboard.push({ unit: u, slot });
    if (armed) this.arm(u);
    return u;
  }

  private arm(u: Soldier) {
    u.ai = true;
    u.combat = this.h.combat;
  }

  /** alvos em terra para o fogo naval de uma facção (evita atingir as próprias tropas) */
  private landTargetsFor(f: FactionId): Target[] {
    const us = this.h.units.units;
    const friends = us.filter((u) => !u.dead && u.faction === f && !u.carrier);
    const out: Target[] = [];
    const clear = (x: number, z: number, r: number) => !friends.some((o) => Math.hypot(o.pos.x - x, o.pos.z - z) < r);
    if (f === 'invaders' && this.h.castle.alive && clear(this.h.castle.yardCenter.x, this.h.castle.yardCenter.z, 16)) out.push(this.h.castle);
    for (const u of us) if (!u.dead && u.faction !== f && !u.carrier && !u.transfer && u.kind !== 'worker' && clear(u.pos.x, u.pos.z, 8)) out.push(u);
    return out;
  }

  // ------------------------------------------------------------------ simulação
  private timers: { t: number; fn: () => void }[] = [];
  after(t: number, fn: () => void) {
    this.timers.push({ t: this.elapsed + t, fn });
  }

  update(dt: number) {
    for (const b of this.boats) b.update(dt, this.h.naval.t);
    this.embark?.plank.update();
    this.updateRing();
    if (!this.running) return;
    this.elapsed += dt;
    this.phaseTime += dt;
    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i].t <= this.elapsed) {
        const t = this.timers[i];
        this.timers.splice(i, 1);
        t.fn();
      }
    for (const a of this.ais) a.update(dt);
    for (const s of this.h.naval.ships) if (s.state === 'sunk') for (const a of s.aboard) (a.unit as Unit).avatar.root.userData.hidden = true;
    for (const op of this.ops) op.update(dt);

    const ships = this.h.naval.ships;
    const inv = ships.filter((s) => s.alive && s.faction === 'invaders');
    const def = ships.filter((s) => s.alive && s.faction === 'kingdom');

    // caravela Lontra larga quando os arqueiros embarcam
    if (this.embark && this.embark.pending <= 0) {
      this.embark.plank.mesh.removeFromParent();
      this.say('Lontra: arqueiros a bordo, largando amarras.');
      this.embark.ship.ai!.order = { kind: 'engage' };
      this.embark = null;
    }

    switch (this.phase) {
      case 1: {
        let dmin = 1e9;
        for (const a of inv) for (const b of def) dmin = Math.min(dmin, Math.hypot(a.x - b.x, a.z - b.z));
        if (dmin < 175 || this.phaseTime > 70) {
          this.setPhase(2, 'Combate naval iniciado.');
          for (const s of [...inv, ...def]) {
            if (s === this.embark?.ship) continue;
            // as naus de transporte ficam na reserva, fora do alcance, protegendo as tropas
            if (s.faction === 'invaders' && s.spec.cls === 'nau') continue;
            s.ai!.order = { kind: 'engage' };
          }
        }
        break;
      }
      case 2:
        if (!def.length || this.phaseTime > 150) {
          this.setPhase(3, def.length ? 'Galeão inicia o bombardeio enquanto a batalha continua.' : 'Frota defensora derrotada. Bombardeio da aldeia.');
          for (const s of inv) {
            if (def.length && s.spec.cls === 'caravel') continue;
            s.ai!.order = { kind: 'bombard', target: () => (this.h.castle.alive ? this.h.castle : null) };
          }
          this.after(24, () => this.beginLanding());
        }
        break;
      case 3:
      case 4:
        // caravelas livres que ainda combatem voltam ao bombardeio/desembarque quando acaba a batalha naval
        if (!def.length) for (const s of inv) if (s.ai!.order.kind === 'engage') s.ai!.order = { kind: 'bombard', target: () => (this.h.castle.alive ? this.h.castle : null) };
        break;
    }
    if (this.phase >= 4) {
      // desembarques concluídos: os grupos marcham em formação para a aldeia
      for (const op of this.ops) {
        if (op.phase !== 'concluído' || this.marched.has(op)) continue;
        if (op.landed.some((u) => !u.dead && (u.moving || u.transfer))) continue;
        this.marched.add(op);
        const gate = this.h.castle.gate;
        op.landed.forEach((u, i) => {
          if (u.dead) return;
          const s = u as Soldier;
          s.march = new THREE.Vector3(gate.x + ((i % 4) - 1.5) * 1.8, 0, gate.z - 6 - Math.floor(i / 4) * 1.8);
          s.moveTo(s.march.x, s.march.z, undefined, { clip: `${s.prefix}Walk`, speed: BALANCE.walkSpeed });
        });
        if (this.phase < 5) this.setPhase(5, 'Tropas em terra avançam sobre a aldeia.');
        // navio volta a apoiar com a artilharia
        if (op.ship.alive) op.ship.ai!.order = { kind: 'bombard', target: () => (this.h.castle.alive ? this.h.castle : null) };
      }
    }
    this.checkOutcome(inv);
  }

  private setPhase(p: number, msg: string) {
    this.phase = p;
    this.phaseTime = 0;
    this.say(msg);
  }

  /** escolhe pontos de desembarque distintos e inicia as operações dos navios com tropas */
  private beginLanding() {
    if (this.phase >= 6) return;
    const { naval, castle } = this.h;
    const used = this.usedAnchors;
    const transports = naval.ships.filter((s) => s.alive && s.faction === 'invaders' && !this.landingStarted.has(s) && s.aboard.some((a) => (a.unit as Unit).kind !== 'archer'));
    // naus primeiro, depois caravelas; o galeão mantém o bombardeio e desembarca por último
    transports.sort((a, b) => order(a) - order(b));
    let delay = 0;
    for (const s of transports) {
      if (s.spec.cls === 'galleon' && transports.length > 1) {
        this.after(45, () => this.beginLanding());
        continue;
      }
      // ponto de desembarque alcançável por este navio (descarta lagoas isoladas)
      let site = null as ReturnType<typeof naval.nav.landingSite>;
      const avoid = [...used];
      for (let k = 0; k < 6; k++) {
        const c = naval.nav.landingSite(castle.yardCenter, s.spec, avoid);
        if (!c) break;
        if (naval.nav.path(s.x, s.z, c.anchor.x, c.anchor.y, s.spec)) {
          site = c;
          break;
        }
        avoid.push(c.anchor);
      }
      if (!site) continue;
      used.push(site.anchor);
      this.landingStarted.add(s);
      this.beaches.push(site.beach.clone());
      if (!this.formed) {
        this.formed = true;
        this.formDefense();
      }
      this.after(delay, () => {
        if (!s.alive) return;
        s.ai!.order = { kind: 'land' };
        s.stopNav();
        this.ops.push(new LandingOp(s, site, naval, naval.mats.wood, (u) => {
          const so = u as Soldier;
          so.ai = true;
          so.combat = this.h.combat;
        }));
        if (this.phase < 4) this.setPhase(4, `${s.name} manobra para desembarcar tropas.`);
        else this.say(`${s.name} aproxima-se da margem.`);
      });
      delay += 6;
    }
  }

  private checkOutcome(inv: Ship[]) {
    if (this.phase >= 6) return;
    const us = this.h.units.units;
    const invLand = us.filter((u) => !u.dead && u.faction === 'invaders' && !u.carrier).length;
    const invAboard = inv.reduce((n, s) => n + s.aboard.filter((a) => !(a.unit as Unit).dead && (a.unit as Unit).kind !== 'archer').length, 0);
    const defMil = us.filter((u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && !u.carrier).length;
    const fighting = inv.filter((s) => s.ai!.order.kind !== 'retreat').length;
    if (!this.h.castle.alive) this.end('O Castelo Real caiu. Vitória dos invasores.');
    else if (this.phase >= 5 && defMil === 0 && invLand > 0) this.end('Defensores derrotados: a aldeia foi tomada.');
    else if (this.phase >= 2 && invLand === 0 && (invAboard === 0 || fighting === 0)) this.end('Invasão repelida. Vitória do Reino.');
  }

  private end(msg: string) {
    this.outcome = msg;
    this.setPhase(6, msg);
  }

  // ------------------------------------------------------------------ seleção
  select(s: Ship | null) {
    if (this.selectedShip) this.selectedShip.selected = false;
    this.selectedShip = s;
    if (s) s.selected = true;
  }
  private updateRing() {
    const s = this.selectedShip;
    if (!s || s.state === 'sunk') {
      this.ring.visible = false;
      return;
    }
    this.ring.visible = true;
    this.ring.position.set(s.x, 0.08, s.z);
    this.ring.scale.setScalar(s.spec.length * 0.62);
  }

  /** navio mais próximo do toque na tela */
  pickShip(ndc: THREE.Vector2, cam: THREE.Camera, aspect: number): Ship | null {
    let best: Ship | null = null;
    let bd = 0.12;
    const p = new THREE.Vector3();
    for (const s of this.h.naval.ships) {
      if (s.state === 'sunk') continue;
      for (const h of [1, 6]) {
        p.set(s.x, h, s.z).project(cam);
        if (p.z > 1) continue;
        const d = Math.hypot((p.x - ndc.x) * aspect, p.y - ndc.y);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
    }
    return best;
  }

  shipInfo(s: Ship) {
    const troops = s.aboard.filter((a) => !(a.unit as Unit).dead);
    const arch = troops.filter((a) => (a.unit as Unit).kind === 'archer').length;
    const cls = ({ caravel: 'Caravela de guerra', nau: 'Nau de guerra', galleon: 'Galeão pesado', cargo: 'Nau mercante' } as Record<string, string>)[s.spec.cls] ?? s.spec.name;
    return {
      title: `${s.name} — ${cls}`,
      lines: [
        `${s.faction === 'invaders' ? 'Invasores' : 'Reino'} · ${s.damageState} · ${s.ai?.label ?? ''}`,
        `Resistência ${Math.max(0, Math.round(s.hp))}/${s.spec.hp} · blindagem ${Math.round(s.spec.armor * 100)}%`,
        `Tropas ${troops.length - arch}/${s.spec.capacity} · arqueiros ${arch}/${s.spec.archerSlots}`,
        `Canhões ${s.guns.length} · alcance ${s.spec.range} m · recarga ${s.spec.reload}s`,
        `Velocidade ${(s.speed * 1.94).toFixed(1)} nós (máx. ${(s.spec.maxSpeed * 1.94).toFixed(1)})${s.fire > 0.05 ? ' · em chamas' : ''}`,
      ],
    };
  }

  stats() {
    const us = this.h.units.units;
    const ships = this.h.naval.ships;
    const c = (f: FactionId) => ({
      ships: ships.filter((s) => s.alive && s.faction === f).length,
      land: us.filter((u) => !u.dead && u.faction === f && u.kind !== 'worker').length,
    });
    return { inv: c('invaders'), def: c('kingdom'), castle: Math.round((this.h.castle.hp / this.h.castle.maxHp) * 100) };
  }
}

function order(s: Ship) {
  return s.spec.cls === 'nau' ? 0 : s.spec.cls === 'caravel' ? 1 : 2;
}

import { SHIP_SPECS } from './ShipTypes';
function naval_spec(c: ShipClass) {
  return SHIP_SPECS[c];
}

function setTimeoutSim(sc: InvasionScenario, t: number, fn: () => void) {
  sc.after(t, fn);
}
