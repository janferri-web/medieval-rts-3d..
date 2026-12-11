import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Kit, makeBuildingMaterials, BUILD_DEPTH } from '../buildings/BuildingModels';
import { tube } from '../buildings/GeoKit';
import { Horse } from '../animals/HorseModel';
import type { Building } from '../buildings/Building';
import type { Target, HitOpts } from '../combat/Targets';
import type { Soldier } from '../units/Soldier';
import { SIEGE } from './CampaignConfig';
import { patchMaterial } from '../render/Materials';

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const G = 9.81;

/**
 * Bombarda de campanha (unidade de cerco terrestre fictícia): reparo de madeira com duas rodas
 * raiadas, cano curto cintado de ferro sobre a conteira, puxada por um cavalo atrelado à lança
 * (o cano aponta para trás quando rebocada). Para atirar, vira a boca para o alvo e dispara uma
 * bala de pedra em arco balístico (fumaça de pólvora, sem explosões). Só a Oficina de cerco produz.
 */
function bombardKits() {
  const body = new Kit();
  // conteira (rabo) e flancos do reparo
  body.box('timber', 0.16, 0.2, 2.6, -0.28, 0.55, -0.7, 0, 0.18);
  body.box('timber', 0.16, 0.2, 2.6, 0.28, 0.55, -0.7, 0, 0.18);
  body.box('timber', 0.72, 0.12, 0.3, 0, 0.42, -1.85, 0, 0.18);
  body.box('timber', 0.72, 0.14, 0.4, 0, 0.72, 0.05);
  body.box('timber', 0.62, 0.1, 1.2, 0, 0.88, -0.25);
  // eixo
  body.add('iron', tube(0.05, 0.05, 1.46, 8, 1, false).rotateZ(Math.PI / 2), M(0, 0.62, 0.05));
  // cano: tubo afunilado com cintas e boca reforçada (boca para trás = −Z local)
  body.add('dark', tube(0.24, 0.2, 1.7, 14, 1, false).rotateX(Math.PI / 2), M(0, 1.12, -0.35));
  for (let i = 0; i < 6; i++) body.add('iron', tube(0.255 - i * 0.006, 0.255 - i * 0.006, 0.06, 14, 1, false).rotateX(Math.PI / 2), M(0, 1.12, 0.42 - i * 0.3));
  body.add('iron', tube(0.27, 0.27, 0.1, 14, 1, false).rotateX(Math.PI / 2), M(0, 1.12, -1.18));
  body.add('dark', new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M(0, 1.12, 0.5));
  // lança de tração (para o cavalo, +Z)
  body.box('timber', 0.1, 0.1, 2.2, 0, 0.62, 1.3, 0, -0.08);
  body.box('timber', 0.62, 0.08, 0.08, 0, 0.6, 2.35);
  const wheel = new Kit();
  wheel.add('timber', tube(0.6, 0.6, 0.1, 18, 1, false).rotateZ(Math.PI / 2), M(0, 0, 0));
  wheel.add('iron', tube(0.62, 0.62, 0.11, 18, 1, false).rotateZ(Math.PI / 2), M(0, 0, 0));
  wheel.add('timber', tube(0.12, 0.12, 0.22, 10, 1, false).rotateZ(Math.PI / 2), M(0, 0, 0));
  for (let i = 0; i < 10; i++) wheel.box('timber', 0.05, 1.1, 0.06, 0, 0, 0, 0, (i / 10) * Math.PI);
  return { body, wheel };
}

export class SiegeEngine implements Target {
  readonly faction = 'kingdom' as const;
  readonly targetKind = 'unit' as const;
  radius = 1.4;
  /** corpo alongado (reparo + lança): golpes e separação pela cápsula */
  bodyHalf = 1.4;
  bodyR = 1.0;
  readonly root = new THREE.Group();
  private body: THREE.Group;
  private wheels: THREE.Group[] = [];
  readonly horse: Horse;
  pos: THREE.Vector3;
  yaw: number;
  hp = 900;
  maxHp = 900;
  dead = false;
  name = 'Bombarda de campanha';
  speed = 0;
  private path: THREE.Vector2[] = [];
  private pathI = 0;
  private wheelA = 0;
  private lastYaw = 0;
  /** ordem: ir a um ponto; alvo de tiro (o portão) */
  target: Target | null = null;
  private reload = 0;
  /** de frente para o alvo (girando no lugar devagar: a tripulação vira o reparo) */
  private aiming = false;
  onDestroyed: ((e: SiegeEngine) => void) | null = null;

  constructor(private g: Game, x: number, z: number, yaw: number) {
    const { body, wheel } = bombardKits();
    const tex = g.adventure.propTex;
    const cut = { value: 1e4 };
    const mats = makeBuildingMaterials(tex, cut, 0);
    this.body = body.build(mats, true, BUILD_DEPTH.get(cut));
    this.root.add(this.body);
    for (const sx of [-0.78, 0.78]) {
      const w = wheel.build(mats, true, BUILD_DEPTH.get(cut));
      w.position.set(sx, 0.62, 0.05);
      this.body.add(w);
      this.wheels.push(w);
    }
    this.root.name = 'bombarda';
    this.pos = new THREE.Vector3(x, g.world.groundAt(x, z), z);
    this.yaw = yaw;
    this.horse = new Horse(5, { blanket: new THREE.Color('#5a4a38') });
    g.scene.add(this.root, this.horse.root);
    this.place(0);
  }

  get alive() {
    return !this.dead;
  }
  aimPoint(out: THREE.Vector3) {
    return out.copy(this.pos).setY(this.pos.y + 0.9);
  }
  hit(damage: number, _from: THREE.Vector3, opts: HitOpts = {}) {
    if (this.dead) return;
    this.hp -= damage * (opts.fire ? 1.5 : 1);
    this.g.naval.fx.emit('dust', this.pos.x, this.pos.y + 0.8, this.pos.z, 3, { vy: 0.8, spread: 0.6 });
    if (this.hp <= 0) this.destroy();
  }
  private destroy() {
    this.dead = true;
    this.hp = 0;
    const p = this.pos;
    this.g.naval.fx.emit('darkSmoke', p.x, p.y + 1, p.z, 8, { vy: 1.2, spread: 1.2, size: 1.2 });
    this.g.naval.fx.emit('dust', p.x, p.y + 0.6, p.z, 14, { vy: 1.5, spread: 1.6 });
    this.g.sfx.crack?.(p.x, p.z, 1.2);
    // destroços: o reparo tomba e afunda devagar; some depois
    this.body.rotation.z = 0.5;
    this.horse.root.visible = false;
    setTimeout(() => this.dispose(), 9000);
    this.onDestroyed?.(this);
  }
  dispose() {
    this.root.removeFromParent();
    this.horse.root.removeFromParent();
  }

  /** marcha até um ponto pela grade de navegação (perseguição pura, curvas largas) */
  moveTo(x: number, z: number) {
    const p = this.g.nav.findPath(this.pos.x, this.pos.z, x, z);
    if (!p) return false;
    const pts: THREE.Vector2[] = [];
    let a = new THREE.Vector2(this.pos.x, this.pos.z);
    for (const b of p) {
      const n = Math.max(1, Math.ceil(a.distanceTo(b) / 2));
      for (let i = 1; i <= n; i++) pts.push(a.clone().lerp(b, i / n));
      a = b;
    }
    this.path = pts;
    this.pathI = 0;
    this.aiming = false;
    return true;
  }
  get moving() {
    return this.path.length > 0;
  }

  update(dt: number, fire: (from: THREE.Vector3, to: THREE.Vector3, dmg: number, tgt: Target) => void) {
    if (this.dead || dt <= 0) return;
    let target = 0;
    if (this.path.length) {
      while (this.pathI < this.path.length - 1 && this.path[this.pathI].distanceTo(new THREE.Vector2(this.pos.x, this.pos.z)) < 4.5) this.pathI++;
      const t = this.path[this.pathI];
      const dx = t.x - this.pos.x, dz = t.y - this.pos.z, dist = Math.hypot(dx, dz);
      let err = Math.atan2(dx, dz) - this.yaw;
      err = Math.atan2(Math.sin(err), Math.cos(err));
      target = 2.4 * (1 - Math.min(0.6, Math.abs(err) * 0.9));
      if (this.pathI === this.path.length - 1) target = Math.min(target, Math.max(0.5, dist * 0.6));
      this.yaw += THREE.MathUtils.clamp(err, -(Math.max(this.speed, 0.4) / 5) * dt, (Math.max(this.speed, 0.4) / 5) * dt);
      if (this.pathI === this.path.length - 1 && dist < 1.2) this.path = [];
    }
    this.speed += THREE.MathUtils.clamp(target - this.speed, -2 * dt, 1 * dt);
    if (Math.abs(this.speed) < 0.01 && !target) this.speed = 0;
    this.pos.x += Math.sin(this.yaw) * this.speed * dt;
    this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    this.wheelA += (this.speed * dt) / 0.6;
    // tiro: parada, alvo vivo ao alcance → vira a boca (−Z local) para o alvo e dispara a cada recarga
    this.reload = Math.max(0, this.reload - dt);
    const tg = this.target;
    if (!this.moving && this.speed < 0.05 && tg?.alive) {
      const ap = tg.aimPoint(new THREE.Vector3());
      const d = Math.hypot(ap.x - this.pos.x, ap.z - this.pos.z);
      if (d < SIEGE_RANGE) {
        const want = Math.atan2(this.pos.x - ap.x, this.pos.z - ap.z); // traseira (boca) para o alvo
        let err = want - this.yaw;
        err = Math.atan2(Math.sin(err), Math.cos(err));
        this.aiming = Math.abs(err) > 0.03;
        this.yaw += THREE.MathUtils.clamp(err, -0.35 * dt, 0.35 * dt);
        if (!this.aiming && this.reload <= 0) {
          this.reload = SIEGE_RELOAD;
          const m = this.muzzle();
          fire(m, ap, SIEGE_DMG, tg);
        }
      }
    }
    this.place(dt);
  }
  /** boca do cano no mundo */
  muzzle(out = new THREE.Vector3()) {
    // pais incluídos: sem quadro desenhado (simulação acelerada, setor dormente) a matriz do reparo
    // ainda estaria onde a bombarda nasceu e a bala sairia da oficina
    this.body.updateWorldMatrix(true, false);
    return out.set(0, 1.12, -1.25).applyMatrix4(this.body.matrixWorld);
  }

  private place(dt: number) {
    const W = this.g.world;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const at = (lx: number, lz: number) => W.groundAt(this.pos.x + lx * c + lz * s, this.pos.z - lx * s + lz * c);
    const hf = at(0, 0.05), hr = at(0, -1.9);
    const hl = at(-0.78, 0.05), hR = at(0.78, 0.05);
    this.pos.y = hf;
    const pitch = Math.atan2(hf - hr, 1.95) * 0.6;
    this.root.position.set(this.pos.x, hf, this.pos.z);
    this.root.quaternion.setFromEuler(new THREE.Euler(pitch, this.yaw, Math.atan2(hR - hl, 1.56), 'YXZ'));
    for (const w of this.wheels) w.rotation.x = this.wheelA;
    // cavalo atrelado à frente da lança
    const hx = this.pos.x + s * 4.1, hz = this.pos.z + c * 4.1;
    this.horse.root.position.set(hx, W.groundAt(hx, hz), hz);
    this.horse.root.rotation.y = this.yaw;
    const yawRate = dt > 0 ? Math.atan2(Math.sin(this.yaw - this.lastYaw), Math.cos(this.yaw - this.lastYaw)) / dt : 0;
    this.lastYaw = this.yaw;
    this.horse.update(dt, this.speed, yawRate, (x, z) => W.groundAt(x, z));
    this.horse.setLod(this.g.camera.position.distanceTo(this.horse.root.position));
  }
}

const SIEGE_RANGE = 90;
const SIEGE_RELOAD = 9;
const SIEGE_DMG = 180;

/** bala de pedra em voo (balística simples; impacto só no alvo de cerco, nunca em casas) */
interface Ball {
  mesh: THREE.Mesh;
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  dmg: number;
  tgt: Target;
}

/**
 * Portão do Sol como alvo do cerco: folhas fechadas no assalto, resistência própria; só a bombarda o
 * danifica (aço de espada não rompe o portão). Rompido → folhas arrancadas/abertas e passagem livre.
 */
export class GateTarget implements Target {
  readonly faction = 'ravian' as const;
  readonly targetKind = 'building' as const;
  radius = 3;
  hp: number;
  readonly maxHp: number;
  broken = false;
  onBroken: (() => void) | null = null;
  constructor(private g: Game, readonly index: number, hp: number) {
    this.hp = this.maxHp = hp;
  }
  get gate() {
    return this.g.wind.gates[this.index];
  }
  get alive() {
    return !this.broken;
  }
  aimPoint(out: THREE.Vector3) {
    const gt = this.gate;
    return out.set(gt.x, this.g.world.groundAt(gt.x, gt.z) + 3.2, gt.z);
  }
  hit(damage: number, _from: THREE.Vector3, opts: HitOpts = {}) {
    if (this.broken) return;
    // só tiros de cerco contam (golpes de soldados mal arranham as folhas cintadas)
    if (!(opts as { siege?: boolean }).siege) damage *= 0.04;
    this.hp -= damage;
    const p = this.aimPoint(new THREE.Vector3());
    this.g.naval.fx.emit('dust', p.x, p.y, p.z, 10, { vy: 1.2, spread: 1.4 });
    this.g.naval.fx.emit('dirt', p.x, p.y - 1, p.z, 6, { vy: 2, spread: 1 });
    if (this.hp <= 0) this.breakOpen();
  }
  /** rompido: as folhas se abrem arrebentadas (sem cair dentro da passagem) e a navegação fica livre */
  breakOpen(silent = false) {
    if (this.broken) return;
    this.broken = true;
    this.hp = 0;
    const w = this.g.wind;
    w.setGate(this.index, true);
    const gt = this.gate;
    gt.open = 1;
    gt.target = 1;
    for (const l of gt.leaves) l.piv.rotateZ(0.06 * l.sign);
    if (!silent) {
      const p = this.aimPoint(new THREE.Vector3());
      this.g.naval.fx.emit('dust', p.x, p.y - 1.5, p.z, 30, { vy: 2.2, spread: 3 });
      this.g.sfx.crack?.(p.x, p.z, 1.6);
    }
    this.onBroken?.();
  }
  /** reconstruído (depois da vitória): folhas endireitadas e reforçadas; a passagem segue aberta (cidade aliada) */
  repair() {
    const gt = this.gate;
    if (!gt) return;
    if (this.broken) for (const l of gt.leaves) l.piv.rotateZ(-0.06 * l.sign);
    this.hp = this.maxHp;
  }
}

/**
 * Cerco (etapas 5–6): pesquisa fictícia de cerco (na base avançada, depois da meta de enxofre),
 * Oficina de cerco, produção da bombarda (consome o enxofre do estoque do cerco), aliados de Branor
 * no ponto de reunião quando a PRIMEIRA unidade fica pronta (uma única vez; recriar uma unidade
 * perdida não repete a cena nem dá aliados extras), projéteis do cerco.
 */
export class SiegeSystem {
  researchT = -1;
  researched = false;
  /** produção em curso na oficina (s restantes) */
  buildT = -1;
  /** primeira unidade concluída (dispara os aliados uma vez) */
  firstDone = false;
  alliesGiven = false;
  readonly engines: SiegeEngine[] = [];
  private balls: Ball[] = [];
  private ballGeo = new THREE.SphereGeometry(0.17, 10, 8);
  private ballMat: THREE.MeshStandardMaterial;
  onResearched: (() => void) | null = null;
  onEngine: ((e: SiegeEngine, first: boolean) => void) | null = null;

  constructor(private g: Game) {
    this.ballMat = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.9 });
    patchMaterial(this.ballMat, {});
    // bombardas entram como alvos (as forças de Ravian atacam a unidade de cerco)
    const prev = g.combat.creatures;
    const all: (Target & { pos: THREE.Vector3 })[] = [];
    g.combat.creatures = () => {
      all.length = 0;
      for (const c of prev()) all.push(c);
      for (const e of this.engines) if (e.alive) all.push(e);
      return all;
    };
  }

  /** começa a pesquisa (custo em moedas e madeira) */
  startResearch() {
    if (this.researched || this.researchT >= 0) return false;
    const e = this.g.kc.economy;
    if (!e.spend(SIEGE.research.cost as never)) return false;
    this.researchT = SIEGE.research.time;
    return true;
  }
  /** oficina pronta */
  workshop(): Building | null {
    return this.g.kc.buildings.buildings.find((b) => b.spec.id === 'rp_siege' && b.done) ?? null;
  }
  canBuild() {
    const L = this.g.campaign.logistics;
    return !!this.workshop() && this.buildT < 0 && L.sulfurStock >= SIEGE.unit.sulfur && this.g.kc.economy.canAfford(SIEGE.unit.cost as never);
  }
  /** põe uma bombarda em produção (o enxofre sai do estoque do cerco na hora) */
  startUnit() {
    if (!this.canBuild()) return false;
    const L = this.g.campaign.logistics;
    if (!this.g.kc.economy.spend(SIEGE.unit.cost as never)) return false;
    L.spendSulfur(SIEGE.unit.sulfur);
    this.buildT = SIEGE.unit.time;
    return true;
  }
  private spawnEngine(at?: { x: number; z: number; yaw: number; hp?: number }) {
    const w = this.workshop();
    let x = at?.x, z = at?.z, yaw = at?.yaw ?? 0;
    if (x === undefined || z === undefined) {
      if (!w) return null;
      const p = w.point('saida_unidade');
      const out = p.clone().sub(w.pos).setY(0).normalize();
      const q = p.clone().addScaledVector(out, 4);
      const f = this.g.nav.nearestFree(q.x, q.z, 8);
      x = f?.x ?? q.x;
      z = f?.y ?? q.z;
      yaw = Math.atan2(out.x, out.z);
    }
    const e = new SiegeEngine(this.g, x, z, yaw);
    if (at?.hp) e.hp = at.hp;
    e.onDestroyed = (en) => {
      this.g.kc.toasts.say('Bombarda perdida — a Oficina de cerco pode produzir outra', 'attack', true);
      const i = this.engines.indexOf(en);
      if (i >= 0) setTimeout(() => this.engines.splice(this.engines.indexOf(en), 1), 9000);
    };
    this.engines.push(e);
    return e;
  }

  update(dt: number) {
    if (this.researchT >= 0) {
      this.researchT -= dt;
      if (this.researchT <= 0) {
        this.researchT = -1;
        this.researched = true;
        this.onResearched?.();
      }
    }
    if (this.buildT >= 0) {
      this.buildT -= dt;
      if (this.buildT <= 0) {
        this.buildT = -1;
        const e = this.spawnEngine();
        if (e) {
          const first = !this.firstDone;
          this.firstDone = true;
          this.onEngine?.(e, first);
        }
      }
    }
    for (const e of this.engines) e.update(dt, (from, to, dmg, tgt) => this.fire(from, to, dmg, tgt));
    this.updateBalls(dt);
  }

  /** disparo: bala de pedra em arco (pouca dispersão), fumaça de pólvora para fora da boca */
  private fire(from: THREE.Vector3, to: THREE.Vector3, dmg: number, tgt: Target) {
    const g = this.g;
    const dx = to.x - from.x, dz = to.z - from.z, dh = Math.hypot(dx, dz);
    const speed = 42;
    const dy = to.y - from.y;
    const v2 = speed * speed;
    const disc = v2 * v2 - G * (G * dh * dh + 2 * dy * v2);
    const ang = disc > 0 ? Math.atan((v2 - Math.sqrt(disc)) / (G * dh)) : Math.PI / 4;
    const vel = new THREE.Vector3((dx / dh) * Math.cos(ang) * speed, Math.sin(ang) * speed, (dz / dh) * Math.cos(ang) * speed);
    const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
    mesh.position.copy(from);
    g.scene.add(mesh);
    this.balls.push({ mesh, p: from.clone(), v: vel, t: 0, dmg, tgt });
    const d = vel.clone().setY(0).normalize();
    g.naval.fx.emit('flash', from.x, from.y, from.z, 2, { size: 1.2 });
    g.naval.fx.emit('smoke', from.x + d.x * 1.2, from.y, from.z + d.z * 1.2, 8, { vx: d.x * 4, vy: 0.8, vz: d.z * 4, spread: 0.9, size: 1.4 });
    g.sfx.cannon(from.x, from.z, 1.1);
  }
  private updateBalls(dt: number) {
    const g = this.g;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.t += dt;
      b.v.y -= G * dt;
      b.p.addScaledVector(b.v, dt);
      b.mesh.position.copy(b.p);
      const ap = b.tgt.aimPoint(new THREE.Vector3());
      const hitT = b.tgt.alive && b.p.distanceTo(ap) < 3.2;
      const ground = b.p.y < g.world.groundAt(b.p.x, b.p.z);
      if (hitT || ground || b.t > 8) {
        if (hitT) b.tgt.hit(b.dmg, b.p, { heavy: true, siege: true } as HitOpts);
        else g.naval.fx.emit('dirt', b.p.x, g.world.groundAt(b.p.x, b.p.z) + 0.2, b.p.z, 8, { vy: 2, spread: 0.8 });
        b.mesh.removeFromParent();
        this.balls.splice(i, 1);
      }
    }
  }

  /** aliados de Branor no ponto de reunião (uma única vez) */
  giveAllies(at: THREE.Vector3) {
    if (this.alliesGiven) return [];
    this.alliesGiven = true;
    const g = this.g;
    const list: Soldier[] = [];
    SIEGE.allies.forEach((k, i) => {
      const q = g.nav.nearestFree(at.x + (i % 4) * 1.8 - 2.7, at.z + Math.floor(i / 4) * 2 + 2, 10);
      const v = k === 'archer' ? undefined : g.characters.has(i % 2 ? 'leal_b' : 'leal_a') ? (i % 2 ? 'leal_b' : 'leal_a') : undefined;
      const s = g.units.spawnSoldier(k, q?.x ?? at.x, q?.y ?? at.z, i % 2 ? 'Leal vardana' : 'Leal vardano', 'kingdom', v);
      s.combat = g.combat;
      s.ai = true;
      s.hold = s.pos.clone();
      list.push(s);
    });
    return list;
  }

  serialize() {
    return {
      researchT: this.researchT,
      researched: this.researched,
      buildT: this.buildT,
      firstDone: this.firstDone,
      alliesGiven: this.alliesGiven,
      engines: this.engines.filter((e) => e.alive).map((e) => ({ x: e.pos.x, z: e.pos.z, yaw: e.yaw, hp: e.hp })),
    };
  }
  load(d: ReturnType<SiegeSystem['serialize']> | undefined) {
    if (!d) return;
    this.researchT = d.researchT;
    this.researched = d.researched;
    this.buildT = d.buildT;
    this.firstDone = d.firstDone;
    this.alliesGiven = d.alliesGiven;
    for (const e of d.engines ?? []) this.spawnEngine(e);
  }
}
