import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Kit, makeBuildingMaterials, BUILD_DEPTH } from '../buildings/BuildingModels';
import { tube } from '../buildings/GeoKit';
import type { Target, HitOpts, FactionId } from '../combat/Targets';
import type { Worker } from './Worker';
import type { Ship } from '../naval/Ship';
import type { Building } from '../buildings/Building';
import { Diplomacy } from '../combat/Factions';

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const G = 9.81;

/** regulagem da catapulta (Reinos Rivais) */
export const CATAPULT = {
  cost: { wood: 120, iron: 30, coins: 150 },
  time: 24,
  crew: 3,
  hp: 520,
  speed: 1.5,
  range: 82,
  minRange: 14,
  reload: 7.5,
  /** dano na pedra: edifícios (com o multiplicador de cerco do edifício) e unidades na área */
  dmgBuilding: 150,
  dmgUnit: 48,
  area: 4.2,
  /** dispersão do tiro (m a cada 10 m de distância) */
  spread: 0.32,
};

/**
 * Mangonela de torção (catapulta de braço): base em quadro de vigas sobre quatro rodas maciças, dois
 * montantes com o feixe de cordas torcidas, braço de arremesso com a colher, batente acolchoado e
 * sarilho de armar atrás. O braço volta à posição de tiro com a tripulação girando o sarilho; o disparo
 * solta o braço até o batente e a pedra sai em arco alto.
 */
function catapultKits() {
  const base = new Kit();
  // longarinas e travessas
  for (const sx of [-0.72, 0.72]) base.box('timber', 0.22, 0.26, 4.6, sx, 0.72, 0);
  for (const z of [-2.1, -0.9, 0.6, 2.1]) base.box('timber', 1.66, 0.2, 0.22, 0, 0.74, z);
  // montantes do feixe e travessa superior
  for (const sx of [-0.62, 0.62]) {
    base.box('timber', 0.24, 1.5, 0.3, sx, 1.55, -0.1);
    base.box('timber', 0.16, 0.16, 1.6, sx, 1.25, 0.55, 0, 0.75);
  }
  base.box('timber', 1.5, 0.22, 0.26, 0, 2.28, -0.1);
  // batente com almofada de couro
  base.box('timber', 1.4, 0.26, 0.3, 0, 2.05, 0.92);
  base.box('cloth', 0.6, 0.22, 0.16, 0, 2.06, 0.74);
  // feixe de cordas (eixo do braço) e cubos de ferro com alavancas
  base.add('straw', tube(0.2, 0.2, 1.1, 14, 1, false).rotateZ(Math.PI / 2), M(0, 0.92, -0.1));
  for (const sx of [-0.84, 0.84]) {
    base.add('iron', tube(0.24, 0.24, 0.1, 14, 1, false).rotateZ(Math.PI / 2), M(sx, 0.92, -0.1));
    base.box('iron', 0.06, 0.06, 0.7, sx * 1.06, 0.92, -0.1, 0, 0.5);
  }
  // sarilho atrás (armação)
  for (const sx of [-0.55, 0.55]) base.box('timber', 0.14, 0.6, 0.14, sx, 1.0, -1.85);
  base.add('timber', tube(0.11, 0.11, 1.2, 10, 1, false).rotateZ(Math.PI / 2), M(0, 1.2, -1.85));
  base.box('timber', 0.06, 0.06, 0.9, 0.66, 1.2, -1.85, 0, 0);
  base.box('timber', 0.06, 0.06, 0.9, -0.66, 1.2, -1.85, 0, Math.PI / 2);
  // corda do sarilho ao braço
  base.add('straw', tube(0.025, 0.025, 1.6, 6, 1, false).rotateX(Math.PI / 2 - 0.25), M(0, 1.1, -1.1));
  // eixos e lança de reboque/empurrar
  for (const z of [-1.55, 1.45]) base.add('iron', tube(0.06, 0.06, 1.9, 8, 1, false).rotateZ(Math.PI / 2), M(0, 0.48, z));
  base.box('timber', 0.12, 0.12, 1.4, 0, 0.62, 2.85, 0, -0.1);
  base.box('timber', 0.9, 0.1, 0.1, 0, 0.58, 3.5);
  // pedras de reserva num cesto na traseira
  base.box('wood', 0.6, 0.3, 0.5, 0.35, 0.98, -2.25);
  const stoneG = new THREE.IcosahedronGeometry(0.17, 0);
  for (let i = 0; i < 4; i++) base.add('stone', stoneG.clone(), M(0.22 + (i % 2) * 0.26, 1.2, -2.35 + Math.floor(i / 2) * 0.22, i));
  const wheel = new Kit();
  wheel.add('timber', tube(0.48, 0.48, 0.18, 16, 1, false).rotateZ(Math.PI / 2), M(0, 0, 0));
  wheel.add('iron', tube(0.5, 0.5, 0.19, 16, 1, false).rotateZ(Math.PI / 2), M(0, 0, 0));
  for (let i = 0; i < 3; i++) wheel.box('timber', 0.2, 0.08, 0.9, 0, 0, 0, 0, (i / 3) * Math.PI);
  // braço com colher (pivô no feixe; em repouso de tiro ele fica deitado para trás)
  const arm = new Kit();
  arm.box('timber', 0.2, 0.2, 3.1, 0, 0, 1.45);
  arm.box('iron', 0.24, 0.24, 0.12, 0, 0, 0.6);
  arm.box('iron', 0.24, 0.24, 0.12, 0, 0, 1.8);
  arm.add('wood', new THREE.SphereGeometry(0.32, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(Math.PI), M(0, 0.16, 2.95));
  return { base, wheel, arm, stoneG };
}

/** posto de cada tripulante em volta da catapulta (local: x lateral, z ao longo) */
const CREW_SLOTS: [number, number][] = [
  [-1.4, -1.2],
  [1.4, -1.2],
  [0, -2.9],
  [-1.4, 1.2],
];

type Mode = 'idle' | 'move' | 'boarding' | 'hoist' | 'aboard' | 'unload';

export class Catapult implements Target {
  faction: FactionId;
  readonly targetKind = 'unit' as const;
  radius = 1.8;
  bodyHalf = 1.8;
  bodyR = 1.0;
  readonly root = new THREE.Group();
  private body: THREE.Group;
  private arm: THREE.Group;
  private wheels: THREE.Group[] = [];
  pos: THREE.Vector3;
  yaw: number;
  hp = CATAPULT.hp;
  maxHp = CATAPULT.hp;
  dead = false;
  name = 'Catapulta';
  speed = 0;
  crew: Worker[] = [];
  /** alvo do tiro e ordem atual */
  target: Target | null = null;
  /** a leva de ataque leva a catapulta junto (IA dos rivais) */
  follow = false;
  mode: Mode = 'idle';
  ship: Ship | null = null;
  private path: THREE.Vector2[] = [];
  private pathI = 0;
  private wheelA = 0;
  private reload = 2;
  /** braço: 0 = armado (deitado para trás), 1 = no batente */
  private armK = 0;
  private swing = -1;
  private hoistT = 0;
  private hoistFrom = new THREE.Vector3();
  private hoistTo = new THREE.Vector3();
  private crewT = 0;
  onDestroyed: ((c: Catapult) => void) | null = null;

  constructor(private sys: CatapultSystem, x: number, z: number, yaw: number, faction: FactionId) {
    const g = sys.g;
    this.faction = faction;
    const k = sys.kits;
    const cut = { value: 1e4 };
    const mats = makeBuildingMaterials(g.adventure.propTex, cut, 0);
    this.body = k.base.build(mats, true, BUILD_DEPTH.get(cut));
    this.root.add(this.body);
    for (const sx of [-0.98, 0.98])
      for (const z0 of [-1.55, 1.45]) {
        const w = k.wheel.build(mats, true, BUILD_DEPTH.get(cut));
        w.position.set(sx, 0.48, z0);
        this.body.add(w);
        this.wheels.push(w);
      }
    this.arm = new THREE.Group();
    this.arm.position.set(0, 0.92, -0.1);
    this.arm.add(k.arm.build(mats, true, BUILD_DEPTH.get(cut)));
    this.body.add(this.arm);
    this.root.name = 'catapulta';
    this.pos = new THREE.Vector3(x, g.world.groundAt(x, z), z);
    this.yaw = yaw;
    g.scene.add(this.root);
    this.place(0);
  }

  get alive() {
    return !this.dead;
  }
  /** embarcada ou em manobra de embarque: fora do combate */
  get busy() {
    return this.mode === 'boarding' || this.mode === 'hoist' || this.mode === 'aboard' || this.mode === 'unload';
  }
  /** alguém da tripulação junto à máquina (a bordo do mesmo barco quando embarcada) */
  get manned() {
    return this.crew.some((w) => !w.dead && (w.carrier ? !!this.ship && w.carrier.obj === this.ship.root : !w.transfer && Math.hypot(w.pos.x - this.pos.x, w.pos.z - this.pos.z) < 14));
  }
  aimPoint(out: THREE.Vector3) {
    return out.copy(this.pos).setY(this.pos.y + 1.2);
  }
  hit(damage: number, _from: THREE.Vector3, opts: HitOpts & { siege?: boolean } = {}) {
    if (this.dead || this.mode === 'aboard') return;
    this.hp -= damage * (opts.fire ? 1.6 : 1) * (opts.siege ? 1.5 : 1) * ((opts as { arrow?: boolean }).arrow ? 0.35 : 1);
    this.sys.g.naval.fx.emit('dust', this.pos.x, this.pos.y + 0.8, this.pos.z, 3, { vy: 0.8, spread: 0.8 });
    if (this.hp <= 0) this.destroy();
  }
  private destroy() {
    const g = this.sys.g;
    this.dead = true;
    this.hp = 0;
    const p = this.pos;
    g.naval.fx.emit('darkSmoke', p.x, p.y + 1, p.z, 8, { vy: 1.2, spread: 1.4, size: 1.2 });
    g.naval.fx.emit('dust', p.x, p.y + 0.6, p.z, 14, { vy: 1.5, spread: 1.8 });
    g.sfx.crack?.(p.x, p.z, 1.1);
    // destroços: a base tomba de lado e o braço cai; some depois de alguns segundos de jogo
    this.body.rotation.z = 0.35;
    this.arm.rotation.x = -0.6;
    this.sys.removeLater(this, 12);
    for (const w of this.crew) if (!w.dead) this.sys.releaseCrew(w);
    this.crew = [];
    this.onDestroyed?.(this);
  }
  dispose() {
    this.root.removeFromParent();
  }

  // ------------------------------------------------------------------ ordens
  moveTo(x: number, z: number) {
    if (this.busy || this.dead) return false;
    const g = this.sys.g;
    const a = g.nav.nearestFree(this.pos.x, this.pos.z, 4) ?? new THREE.Vector2(this.pos.x, this.pos.z);
    const b = g.nav.nearestFree(x, z, 10);
    if (!b) return false;
    const p = g.nav.findPath(a.x, a.y, b.x, b.y);
    if (!p) return false;
    const pts: THREE.Vector2[] = [];
    let c = new THREE.Vector2(this.pos.x, this.pos.z);
    for (const q of p) {
      const n = Math.max(1, Math.ceil(c.distanceTo(q) / 2));
      for (let i = 1; i <= n; i++) pts.push(c.clone().lerp(q, i / n));
      c = q;
    }
    this.path = pts;
    this.pathI = 0;
    this.mode = 'move';
    return true;
  }
  /** mira um alvo: anda até ficar ao alcance (ponto a ~75 % do alcance, do lado de cá) e atira */
  attack(t: Target) {
    if (this.busy || this.dead) return;
    this.target = t;
    const ap = t.aimPoint(_v);
    const d = Math.hypot(ap.x - this.pos.x, ap.z - this.pos.z);
    if (d > CATAPULT.range * 0.92 || d < CATAPULT.minRange) {
      const k = (CATAPULT.range * 0.72) / Math.max(1, d);
      this.moveTo(ap.x + (this.pos.x - ap.x) * k, ap.z + (this.pos.z - ap.z) * k);
    }
  }
  goHome(p: THREE.Vector3) {
    this.target = null;
    this.follow = false;
    this.moveTo(p.x, p.z);
  }
  stop() {
    this.path = [];
    this.target = null;
    if (this.mode === 'move') this.mode = 'idle';
  }

  /** embarca no navio: anda até a margem junto ao casco, é içada para o convés; a tripulação sobe pela prancha */
  embark(ship: Ship, shore: THREE.Vector3) {
    if (this.busy || this.dead) return false;
    if (!this.moveTo(shore.x, shore.z)) return false;
    this.mode = 'boarding';
    this.ship = ship;
    this.target = null;
    return true;
  }
  /** desembarca: içada do convés para a margem dada */
  unload(shore: THREE.Vector3) {
    if (this.mode !== 'aboard' || !this.ship) return false;
    const g = this.sys.g;
    this.root.updateMatrixWorld(true);
    this.hoistFrom.setFromMatrixPosition(this.root.matrixWorld);
    g.scene.attach(this.root);
    this.hoistTo.set(shore.x, g.world.groundAt(shore.x, shore.z), shore.z);
    this.hoistT = 0;
    this.mode = 'unload';
    return true;
  }
  /** ponto do convés onde a catapulta viaja (meia-nau, um pouco à ré) */
  private deckSpot(s: Ship) {
    const z = -s.spec.length * 0.12;
    return new THREE.Vector3(0, s.model.deckY(z) + 0.05, z);
  }

  // ------------------------------------------------------------------ passo
  update(dt: number) {
    if (this.dead || dt <= 0) return;
    if (this.mode === 'aboard') {
      if (!this.ship?.alive) {
        // navio perdido com a catapulta a bordo
        this.dead = true;
        this.sys.removeLater(this, 0);
      } else this.pos.set(this.ship.x, this.ship.root.position.y, this.ship.z);
      return;
    }
    if (this.mode === 'hoist' || this.mode === 'unload') {
      this.hoistT += dt / 3.2;
      const k = Math.min(1, this.hoistT);
      const s = k * k * (3 - 2 * k);
      _v.lerpVectors(this.hoistFrom, this.hoistTo, s);
      _v.y += Math.sin(k * Math.PI) * 4.5;
      this.root.position.copy(_v);
      this.pos.copy(_v);
      if (k >= 1) {
        if (this.mode === 'hoist' && this.ship) {
          // assenta no convés: passa a ser filha do navio
          this.ship.root.add(this.root);
          const d = this.deckSpot(this.ship);
          this.root.position.copy(d);
          this.root.quaternion.identity();
          this.mode = 'aboard';
          this.sys.onBoarded?.(this);
        } else {
          this.mode = 'idle';
          this.ship = null;
          this.pos.copy(this.hoistTo);
          this.place(0);
        }
      }
      return;
    }
    // tripulação: sem ninguém para empurrar e armar, a catapulta fica parada
    const crew = this.manned;
    let want = 0;
    if (this.path.length && crew) {
      while (this.pathI < this.path.length - 1 && this.path[this.pathI].distanceTo(new THREE.Vector2(this.pos.x, this.pos.z)) < 3) this.pathI++;
      const t = this.path[this.pathI];
      const dx = t.x - this.pos.x, dz = t.y - this.pos.z, dist = Math.hypot(dx, dz);
      let err = Math.atan2(dx, dz) - this.yaw;
      err = Math.atan2(Math.sin(err), Math.cos(err));
      // tripulação longe: espera por ela
      const lag = this.crew.reduce((m, w) => (w.dead || w.carrier ? m : Math.max(m, w.pos.distanceTo(this.pos))), 0);
      want = CATAPULT.speed * (1 - Math.min(0.7, Math.abs(err))) * (lag > 7 ? 0.2 : 1);
      if (this.pathI === this.path.length - 1) want = Math.min(want, Math.max(0.3, dist * 0.5));
      this.yaw += THREE.MathUtils.clamp(err, -0.45 * dt, 0.45 * dt);
      if (this.pathI === this.path.length - 1 && dist < 1) {
        this.path = [];
        if (this.mode === 'boarding' && this.ship) this.startHoist();
        else if (this.mode === 'move') this.mode = 'idle';
      }
    }
    this.speed += THREE.MathUtils.clamp(want - this.speed, -1.5 * dt, 0.8 * dt);
    if (Math.abs(this.speed) < 0.01 && !want) this.speed = 0;
    this.pos.x += Math.sin(this.yaw) * this.speed * dt;
    this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    this.wheelA += (this.speed * dt) / 0.48;
    // tiro
    this.reload = Math.max(0, this.reload - dt);
    if (this.swing >= 0) {
      this.swing += dt / 0.3;
      this.armK = Math.min(1, this.swing);
      if (this.swing >= 1) this.swing = -1;
    } else if (this.armK > 0 && crew) this.armK = Math.max(0, this.armK - dt / (CATAPULT.reload * 0.8));
    let tg = this.target;
    if (tg && !tg.alive) tg = this.target = null;
    // sem ordem: procura sozinha um alvo ao alcance (edifícios inimigos primeiro, depois tropas)
    if (!tg && !this.path.length && (this.crewT -= dt) <= 0) {
      this.crewT = 2;
      tg = this.target = this.sys.autoTarget(this);
    }
    if (tg && !this.path.length && this.speed < 0.05 && crew) {
      const ap = tg.aimPoint(new THREE.Vector3());
      const d = Math.hypot(ap.x - this.pos.x, ap.z - this.pos.z);
      if (d < CATAPULT.range && d > CATAPULT.minRange) {
        const wantYaw = Math.atan2(ap.x - this.pos.x, ap.z - this.pos.z);
        let err = wantYaw - this.yaw;
        err = Math.atan2(Math.sin(err), Math.cos(err));
        this.yaw += THREE.MathUtils.clamp(err, -0.3 * dt, 0.3 * dt);
        if (Math.abs(err) < 0.05 && this.reload <= 0 && this.armK <= 0) {
          this.reload = CATAPULT.reload;
          this.swing = 0;
          this.sys.launch(this, ap, tg);
          for (const w of this.crew) if (!w.dead && !w.carrier) this.sys.crewWork(w);
        }
      } else if (this.follow === false && !this.sys.isRival(this) && d >= CATAPULT.range) this.target = null;
    }
    this.place(dt);
    this.crewFollow(dt);
  }
  private startHoist() {
    const s = this.ship!;
    this.root.updateMatrixWorld(true);
    this.hoistFrom.copy(this.root.position);
    s.root.updateMatrixWorld(true);
    this.hoistTo.copy(this.deckSpot(s)).applyMatrix4(s.root.matrixWorld);
    this.hoistT = 0;
    this.mode = 'hoist';
    this.sys.g.sfx.thud?.(this.pos.x, this.pos.z, 0.6);
  }
  /** braço do arremesso no mundo (colher) */
  bucket(out = new THREE.Vector3()) {
    this.root.updateWorldMatrix(true, true);
    return out.set(0, 0.16, 2.95).applyMatrix4(this.arm.matrixWorld);
  }
  /** tripulantes vivos */
  get crewN() {
    return this.crew.reduce((n, w) => n + (w.dead ? 0 : 1), 0);
  }
  /** faltam tripulantes (e a máquina está em terra para recebê-los) */
  get needsCrew() {
    return !this.dead && !this.busy && this.crewN < CATAPULT.crew;
  }
  private crewFollow(dt: number) {
    // morto sai da lista: os postos voltam a ser ocupados pelos que restam (e pelos que chegam)
    if (this.crew.some((w) => w.dead)) this.crew = this.crew.filter((w) => !w.dead);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.crew.forEach((w, i) => {
      if (w.dead || w.carrier || w.transfer || this.mode === 'aboard') return;
      const [lx, lz] = CREW_SLOTS[i % CREW_SLOTS.length];
      const x = this.pos.x + lx * c + lz * s, z = this.pos.z - lx * s + lz * c;
      const d = Math.hypot(w.pos.x - x, w.pos.z - z);
      const k = w as unknown as { crewRe?: number };
      k.crewRe = (k.crewRe ?? 0) - dt;
      if (d > 1.6 && k.crewRe <= 0) {
        k.crewRe = 0.8;
        const f = this.sys.g.nav.nearestFree(x, z, 3);
        if (f) w.moveTo(f.x, f.y, () => w.faceTo?.(this.yaw), { clip: d > 6 ? 'run' : 'walk', speed: d > 6 ? 3.6 : Math.max(1.2, this.speed * 1.05 + 0.2) });
      }
    });
  }

  private place(dt: number) {
    const W = this.sys.g.world;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const at = (lx: number, lz: number) => W.groundAt(this.pos.x + lx * c + lz * s, this.pos.z - lx * s + lz * c);
    const hf = at(0, 1.45), hr = at(0, -1.55), hl = at(-0.98, 0), hR = at(0.98, 0);
    this.pos.y = (hf + hr) * 0.5;
    const pitch = Math.atan2(hr - hf, 3);
    this.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.root.quaternion.setFromEuler(new THREE.Euler(pitch, this.yaw, Math.atan2(hR - hl, 1.96), 'YXZ'));
    for (const w of this.wheels) w.rotation.x = this.wheelA;
    // braço: armado deitado para trás (−Z), no batente quase vertical
    this.arm.rotation.x = Math.PI - 0.12 - this.armK * 1.85;
    void dt;
  }
}

/** pedra em voo */
interface Stone {
  mesh: THREE.Mesh;
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  by: Catapult;
  faction: FactionId;
}

/**
 * Todas as catapultas (jogador e rivais): passo, pedras em voo com dano em área, tripulação e
 * remoção dos destroços. Pedra que cai: edifícios inimigos na área recebem dano de cerco, unidades
 * inimigas perto do ponto recebem dano decrescente (fogo amigo não conta).
 */
export class CatapultSystem {
  readonly list: Catapult[] = [];
  readonly kits = catapultKits();
  private stones: Stone[] = [];
  private stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.95 });
  private stoneGeo = new THREE.IcosahedronGeometry(0.24, 1);
  private trash: { c: Catapult; t: number }[] = [];
  onBoarded: ((c: Catapult) => void) | null = null;
  /** facções controladas pelo computador (tiro automático e IA da leva) */
  isRival: (c: Catapult) => boolean = (c) => c.faction !== 'kingdom';

  constructor(readonly g: Game) {}

  /** nova catapulta com a tripulação (trabalhadores já reservados pelo chamador) */
  spawn(x: number, z: number, yaw: number, faction: FactionId, crew: Worker[]) {
    const c = new Catapult(this, x, z, yaw, faction);
    c.crew = crew;
    for (const w of crew) {
      w.reserved = true;
      (w as unknown as { noFlee?: boolean }).noFlee = true;
      w.setRole({ label: 'Tripulação da catapulta', update: () => {}, onEvent: () => {}, dispose: () => {} });
    }
    this.list.push(c);
    return c;
  }
  /** trabalhador livre vira tripulante de uma catapulta que perdeu gente (vai correndo ao posto) */
  addCrew(c: Catapult, w: Worker) {
    if (c.dead || c.crewN >= CATAPULT.crew) return false;
    w.reserved = true;
    (w as unknown as { noFlee?: boolean }).noFlee = true;
    w.setRole({ label: 'Tripulação da catapulta', update: () => {}, onEvent: () => {}, dispose: () => {} });
    c.crew = c.crew.filter((o) => !o.dead);
    c.crew.push(w);
    return true;
  }
  releaseCrew(w: Worker) {
    (w as unknown as { noFlee?: boolean }).noFlee = false;
    w.reserved = false;
    w.setRole(null);
    w.goHome();
  }
  removeLater(c: Catapult, t: number) {
    this.trash.push({ c, t });
  }
  crewWork(w: Worker) {
    if (!w.moving) w.playAction('pickup', undefined, 0.25, 1);
  }

  autoTarget(c: Catapult): Target | null {
    let best: Target | null = null, bd = CATAPULT.range;
    for (const b of this.g.allBuildings()) {
      if (!b.alive || b.state === 'ruin' || !Diplomacy.hostile(b.faction, c.faction)) continue;
      const d = b.edgeDist(c.pos.x, c.pos.z);
      if (d < bd && d > CATAPULT.minRange - 4) {
        bd = d;
        best = b;
      }
    }
    if (best) return best;
    bd = CATAPULT.range * 0.8;
    for (const u of this.g.units.units) {
      if (u.dead || u.kind === 'worker' || u.carrier || !Diplomacy.hostile(u.faction, c.faction)) continue;
      const d = u.pos.distanceTo(c.pos);
      if (d < bd && d > CATAPULT.minRange) {
        bd = d;
        best = u;
      }
    }
    return best;
  }

  launch(c: Catapult, to: THREE.Vector3, _t: Target) {
    const g = this.g;
    const from = c.bucket();
    // dispersão proporcional à distância (determinística pelo número de tiros)
    const n = (this.shots = (this.shots + 1) % 9973);
    const dh0 = Math.hypot(to.x - from.x, to.z - from.z);
    const sp = (dh0 / 10) * CATAPULT.spread;
    const tx = to.x + Math.sin(n * 12.9898) * sp, tz = to.z + Math.cos(n * 78.233) * sp;
    const ty = Math.max(g.world.groundAt(tx, tz), to.y - 0.5);
    // arco alto: velocidade para um ângulo de 50°
    const dx = tx - from.x, dz = tz - from.z, dh = Math.hypot(dx, dz), dy = ty - from.y;
    const ang = (50 * Math.PI) / 180;
    const cosA = Math.cos(ang), tanA = Math.tan(ang);
    const den = 2 * cosA * cosA * (dh * tanA - dy);
    const speed = den > 0 ? Math.sqrt((G * dh * dh) / den) : 30;
    const v = new THREE.Vector3((dx / dh) * cosA * speed, Math.sin(ang) * speed, (dz / dh) * cosA * speed);
    const mesh = new THREE.Mesh(this.stoneGeo, this.stoneMat);
    mesh.castShadow = true;
    mesh.position.copy(from);
    g.scene.add(mesh);
    this.stones.push({ mesh, p: from.clone(), v, t: 0, by: c, faction: c.faction });
    g.naval.fx.emit('dust', from.x, from.y - 1.5, from.z, 4, { vy: 0.6, spread: 1 });
    g.sfx.thud?.(c.pos.x, c.pos.z, 0.9);
  }
  private shots = 0;

  private impact(s: Stone) {
    const g = this.g;
    const p = s.p;
    const y = g.world.groundAt(p.x, p.z);
    let hitB = false;
    for (const b of g.allBuildings()) {
      if (!b.alive || b.state === 'ruin') continue;
      const d = b.edgeDist(p.x, p.z);
      if (d > CATAPULT.area) continue;
      if (!Diplomacy.hostile(b.faction, s.faction)) continue;
      b.hit(CATAPULT.dmgBuilding * (1 - (d / CATAPULT.area) * 0.5), p, { siege: true, heavy: true, by: s.by } as never);
      hitB = true;
    }
    for (const u of g.units.units) {
      if (u.dead || u.carrier) continue;
      const d = Math.hypot(u.pos.x - p.x, u.pos.z - p.z);
      if (d > CATAPULT.area * 0.85 || !Diplomacy.hostile(u.faction, s.faction)) continue;
      u.hit(CATAPULT.dmgUnit * (1 - d / (CATAPULT.area * 0.85)) + 6, p, { heavy: true, by: s.by } as never);
    }
    for (const o of this.list) {
      if (o.dead || o.busy || !Diplomacy.hostile(o.faction, s.faction)) continue;
      if (o.pos.distanceTo(p) < CATAPULT.area) o.hit(CATAPULT.dmgUnit * 1.5, p, { heavy: true });
    }
    g.naval.fx.emit('dust', p.x, y + 0.4, p.z, hitB ? 14 : 9, { vy: 2, spread: 1.6, size: 1.2 });
    g.naval.fx.emit('dirt', p.x, y + 0.2, p.z, 8, { vy: 3, spread: 1 });
    g.sfx.crack?.(p.x, p.z, hitB ? 1 : 0.7);
  }

  update(dt: number) {
    for (const c of this.list) c.update(dt);
    for (let i = this.stones.length - 1; i >= 0; i--) {
      const s = this.stones[i];
      s.t += dt;
      s.v.y -= G * dt;
      s.p.addScaledVector(s.v, dt);
      s.mesh.position.copy(s.p);
      s.mesh.rotation.x += dt * 5;
      const gy = this.g.world.groundAt(s.p.x, s.p.z);
      // edifício no caminho (parede alta) também para a pedra
      let wall = false;
      if (s.v.y < 0 && s.p.y < gy + 9) for (const b of this.g.allBuildings()) if (b.alive && b.state !== 'ruin' && b.edgeDist(s.p.x, s.p.z) < 0.3 && s.p.y < b.pos.y + b.spec.h) wall = true;
      if (s.p.y <= gy || wall || s.t > 12) {
        if (s.t <= 12) this.impact(s);
        s.mesh.removeFromParent();
        this.stones.splice(i, 1);
      }
    }
    for (let i = this.trash.length - 1; i >= 0; i--) {
      const t = this.trash[i];
      if ((t.t -= dt) > 0) continue;
      t.c.dispose();
      this.trash.splice(i, 1);
      const k = this.list.indexOf(t.c);
      if (k >= 0) this.list.splice(k, 1);
    }
  }

  /** catapultas do jogador (salvamento) */
  serialize() {
    return this.list
      .filter((c) => c.alive && c.faction === 'kingdom')
      .map((c) => ({ x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1), yaw: +c.yaw.toFixed(3), hp: Math.round(c.hp), crew: c.crew.filter((w) => !w.dead).length, ship: c.mode === 'aboard' && c.ship ? c.ship.name : null }));
  }
}

export type { Building };
