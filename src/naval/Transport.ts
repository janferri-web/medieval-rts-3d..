import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Ship } from './Ship';
import type { NavalWorld } from './NavalWorld';
import type { Unit } from '../units/Unit';
import type { Soldier } from '../units/Soldier';
import { HullShape } from './ShipBuilder';
import type { ShipModel, Stair } from './ShipBuilder';
import type { ShipSpec } from './ShipTypes';
import { GANGWAY_CLOSED } from './KitShips';
import { BALANCE } from '../config/balance';
import { damp } from '../utils/math';

const _v = new THREE.Vector3();

/** Especificação do bote auxiliar (escaler). */
const BOAT: ShipSpec = {
  cls: 'caravel', name: 'Bote', length: 6.4, beam: 1.9, depth: 0.85, draft: 0.3, sheerBow: 0.35, sheerStern: 0.25, tumblehome: 0, bowSharp: 1.4, sternWidth: 0.55,
  forecastle: null, aftcastle: { len: 0.01, levels: 0 }, masts: [], bowsprit: 0, guns: [0, 0], gunCaliber: 0, hp: 60, maxSpeed: 1.8, accel: 0.6, turnRate: 0.6,
  capacity: 6, archerSlots: 0, range: 0, reload: 0, damage: 0, armor: 0, hasBoat: false,
};

/** Bote a remo: leva até 6 guerreiros do navio à praia; remos animados conforme a velocidade. */
export class Rowboat {
  readonly group = new THREE.Group();
  readonly seats: THREE.Vector3[] = [];
  readonly occupants: (Unit | null)[] = [];
  private oars: THREE.Object3D[] = [];
  x = 0;
  z = 0;
  heading = 0;
  speed = 0;
  state: 'stowed' | 'lowering' | 'hoisting' | 'afloat' = 'stowed';
  private lowerT = 0;
  private dest: THREE.Vector2 | null = null;
  private onArrive: (() => void) | null = null;
  private stroke = 0;

  constructor(readonly ship: Ship, wood: THREE.Material) {
    const H = new HullShape(BOAT);
    const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    const NS = 14, NV = 5, ring = NV * 2 + 1;
    for (let i = 0; i <= NS; i++) {
      const t = i / NS;
      for (let k = -NV; k <= NV; k++) {
        const v = 1 - Math.abs(k) / NV;
        const [x, y] = H.section(t, v);
        pos.push(k < 0 ? -x : x, y, H.z(t));
        uv.push(k * 0.15, H.z(t) / 2);
        const c = y > H.top(t) - 0.12 ? [0.2, 0.15, 0.1] : [0.6, 0.47, 0.34];
        col.push(...c);
      }
    }
    for (let i = 0; i < NS; i++)
      for (let k = 0; k < ring - 1; k++) {
        const a = i * ring + k, b = a + ring;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const hullG = g.index ? g.toNonIndexed() : g;
    hullG.deleteAttribute('uv');
    const hull = new THREE.Mesh(hullG, wood);
    hull.castShadow = hull.receiveShadow = true;
    this.group.add(hull);
    // bancos (tostes), painel de popa, remos
    const seats: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const z = -1.5 + i * 1.5;
      const sg = new THREE.BoxGeometry(1.7, 0.06, 0.28).toNonIndexed().translate(0, H.deck(H.t(z)) + 0.05, z);
      sg.deleteAttribute('uv');
      const sc = new Float32Array(sg.getAttribute('position').count * 3).fill(0.5);
      sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
      seats.push(sg);
      for (const side of [-0.45, 0.45]) {
        this.seats.push(new THREE.Vector3(side, H.deck(H.t(z)) - 0.25, z + 0.15));
        this.occupants.push(null);
      }
    }
    // bancos fundidos ao casco (uma chamada de desenho)
    hull.geometry = mergeGeometries([hullG, ...seats])!;
    const oarGeo = mergeGeometries([new THREE.CylinderGeometry(0.03, 0.03, 3.2, 5).rotateZ(Math.PI / 2).translate(1.4, 0, 0).toNonIndexed(), new THREE.BoxGeometry(0.6, 0.02, 0.16).translate(2.85, 0, 0).toNonIndexed()].map((q) => {
      q.deleteAttribute('uv');
      q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count * 3).fill(0.55), 3));
      return q;
    }))!;
    for (const z of [-0.6, 0.9])
      for (const side of [1, -1]) {
        const pivot = new THREE.Object3D();
        pivot.position.set(side * 0.85, H.top(H.t(z)) - 0.05, z);
        pivot.scale.x = side;
        const o = new THREE.Mesh(oarGeo, wood);
        o.castShadow = true;
        pivot.add(o);
        pivot.visible = false;
        this.group.add(pivot);
        this.oars.push(pivot);
      }
  }

  get free() {
    return this.occupants.filter((o) => !o).length;
  }

  /** posição/orientação do ponto de estiva no convés do navio */
  private stowMatrix(out: THREE.Matrix4) {
    const spot = this.ship.model.boatSpot ?? new THREE.Vector3();
    return out.compose(spot, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)).premultiply(this.ship.root.matrixWorld);
  }

  /** ponto na água ao lado do navio (bordo de desembarque) */
  sidePoint(side: 1 | -1) {
    const b = this.ship.model.boarding.find((p) => p.side === side)!.pos;
    const w = this.ship.toWorld(new THREE.Vector3(b.x + side * 2.2, 0, b.z), new THREE.Vector3());
    return new THREE.Vector2(w.x, w.z);
  }

  lower(side: 1 | -1, then: () => void) {
    this.state = 'lowering';
    this.lowerT = 0;
    this.lowerSide = side;
    this.onLowered = then;
  }
  /** iça o bote de volta ao convés (o inverso de `lower`) */
  hoist() {
    if (this.state !== 'afloat') return;
    this.state = 'hoisting';
    this.lowerT = 1;
    this.dest = null;
    this.onArrive = null;
  }
  private lowerSide: 1 | -1 = 1;
  private onLowered: (() => void) | null = null;

  rowTo(x: number, z: number, then: () => void) {
    this.dest = new THREE.Vector2(x, z);
    this.onArrive = then;
  }

  update(dt: number, t: number) {
    for (const o of this.oars) o.visible = this.state === 'afloat';
    if (this.state === 'stowed') {
      this.stowMatrix(this.group.matrix);
      this.group.matrix.decompose(this.group.position, this.group.quaternion, this.group.scale);
      return;
    }
    if (this.state === 'lowering' || this.state === 'hoisting') {
      // içado pelos turcos/talhas: sobe, passa pela borda e desce até a água (ou o caminho inverso)
      const up = this.state === 'hoisting';
      this.lowerT = up ? Math.max(0, this.lowerT - dt / 3.2) : Math.min(1, this.lowerT + dt / 3.2);
      if (up && this.lowerT <= 0) {
        this.state = 'stowed';
        return;
      }
      const m = this.stowMatrix(new THREE.Matrix4());
      const a = new THREE.Vector3().setFromMatrixPosition(m);
      const sp = this.sidePoint(this.lowerSide);
      const b = new THREE.Vector3(sp.x, 0.05, sp.y);
      const k = this.lowerT;
      this.group.position.lerpVectors(a, b, THREE.MathUtils.smoothstep(k, 0.15, 0.8)).setY(a.y + (b.y - a.y) * THREE.MathUtils.smoothstep(k, 0.35, 1) + Math.sin(Math.PI * Math.min(1, k * 1.6)) * 1.2);
      this.group.quaternion.setFromEuler(new THREE.Euler(0, this.ship.heading, Math.sin(k * Math.PI) * 0.12 * this.lowerSide));
      if (!up && k >= 1) {
        this.state = 'afloat';
        this.x = b.x;
        this.z = b.z;
        this.heading = this.ship.heading;
        const cb = this.onLowered;
        this.onLowered = null;
        cb?.();
      }
      return;
    }
    // a flutuar: rema até o destino
    let target = 0;
    if (this.dest) {
      const dx = this.dest.x - this.x, dz = this.dest.y - this.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.8) {
        this.dest = null;
        this.speed = 0;
        const cb = this.onArrive;
        this.onArrive = null;
        cb?.();
      } else {
        const want = Math.atan2(dx, dz);
        let e = want - this.heading;
        while (e > Math.PI) e -= Math.PI * 2;
        while (e < -Math.PI) e += Math.PI * 2;
        this.heading += THREE.MathUtils.clamp(e, -0.9 * dt, 0.9 * dt);
        target = Math.min(BOAT.maxSpeed, d * 0.6) * (Math.abs(e) > 1 ? 0.3 : 1);
      }
    }
    this.speed = damp(this.speed, target, 1.2, dt);
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z += Math.cos(this.heading) * this.speed * dt;
    // remadas sincronizadas com a velocidade
    if (this.speed > 0.05 || target > 0) this.stroke += dt * 2.4;
    const ph = this.stroke * Math.PI * 2;
    for (const o of this.oars) o.rotation.set(0, Math.sin(ph) * 0.45 * Math.sign(o.scale.x), Math.max(0, Math.cos(ph)) * 0.18 - 0.08);
    const bob = Math.sin(t * 1.6 + this.x) * 0.05;
    this.group.position.set(this.x, bob - 0.02, this.z);
    this.group.rotation.set(Math.sin(t * 1.3) * 0.025 - Math.sin(ph) * 0.01, this.heading, Math.sin(t * 1.1 + 1) * 0.03, 'YXZ');
    this.group.updateMatrixWorld(true);
  }
}

/** Ponto de água rasa/margem mais próximo do costado na direção da praia (fim da prancha). */
export function plankEnd(naval: NavalWorld, ship: Ship, side: 1 | -1, beach: THREE.Vector2): THREE.Vector3 | null {
  const board = ship.toWorld(ship.model.boarding.find((p) => p.side === side)!.pos, new THREE.Vector3());
  const dx = beach.x - board.x, dz = beach.y - board.z;
  const L = Math.hypot(dx, dz) || 1;
  for (let r = 2; r < 12; r += 0.5) {
    const x = board.x + (dx / L) * r, z = board.z + (dz / L) * r;
    if (naval.nav.depthAt(x, z) < 0.45) return new THREE.Vector3(x, Math.max(-0.35, naval.world.heightAt(x, z)), z);
  }
  return null;
}

/** Prancha entre o costado e a margem (caravelas, perto da praia). */
export class Gangplank {
  readonly mesh: THREE.Mesh;
  constructor(private ship: Ship, readonly side: 1 | -1, readonly end: THREE.Vector3, wood: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 1), wood);
    this.mesh.castShadow = true;
  }
  start(out = new THREE.Vector3()) {
    const b = this.ship.model.boarding.find((p) => p.side === this.side)!.pos;
    // apoiada por fora da amurada, um pouco abaixo do corrimão
    const y = b.y + 0.9;
    return this.ship.toWorld(new THREE.Vector3(this.side * (this.ship.model.halfBeamAt(b.z, y) + 0.45), y, b.z), out);
  }
  update() {
    const a = this.start(_v);
    const d = this.end.clone().sub(a);
    this.mesh.position.copy(a).addScaledVector(d, 0.5);
    this.mesh.scale.set(1, 1, d.length());
    this.mesh.lookAt(this.end);
  }
}

/**
 * Rampa articulada do modelo (kit cc, `ShipModel.gangway`): procura a elevação em que a ponta apoia
 * no chão (terra, água rasa < 0,45 m ou piso construído como o píer). Só uma rampa aberta e apoiada
 * vira caminho; se a ponta ficaria sobre água funda, a rampa desce até rente à água e uma prancha
 * curta liga a ponta à margem (`ext`). `null` = nem assim alcança (o barco precisa chegar mais perto).
 */
export function rampSupport(naval: NavalWorld, ship: Ship, side: 1 | -1, beach?: THREE.Vector2): { elev: number; tip: THREE.Vector3; ext: THREE.Vector3 | null } | null {
  const gw = ship.model.gangway;
  if (!gw?.get(side)) return null;
  ship.root.updateMatrixWorld(true);
  const W = naval.world;
  const tl = new THREE.Vector3(), tw = new THREE.Vector3();
  let lastDry: { elev: number; tip: THREE.Vector3 } | null = null;
  for (let e = 0.25; e >= -1.05; e -= 0.01) {
    gw.tip(side, e, tl);
    ship.toWorld(tl, tw);
    const ground = W.groundAt(tw.x, tw.z);
    const surf = W.waterAt(tw.x, tw.z);
    const depth = Math.max(0, surf - W.heightAt(tw.x, tw.z));
    const plat = ground > W.heightAt(tw.x, tw.z) + 0.05;
    if (!plat && surf > -100 && tw.y < surf + 0.12) {
      // a ponta chegaria à água antes de tocar o fundo raso: rampa rente à água + prancha
      if (!lastDry) return null;
      const dx = (beach?.x ?? tw.x) - lastDry.tip.x, dz = (beach?.y ?? tw.z) - lastDry.tip.z;
      const L = Math.hypot(dx, dz) || 1;
      // direção da prancha: para fora do costado (rumo da rampa), puxada para a praia
      const out = ship.toWorld(new THREE.Vector3(side, 0, 0), new THREE.Vector3()).sub(ship.toWorld(new THREE.Vector3(), new THREE.Vector3())).setY(0).normalize();
      const dir = new THREE.Vector3(dx / L, 0, dz / L).add(out).normalize();
      for (let r = 0.5; r < 9; r += 0.25) {
        const x = lastDry.tip.x + dir.x * r, z = lastDry.tip.z + dir.z * r;
        if (W.waterDepth(x, z) < 0.45) return { elev: lastDry.elev, tip: lastDry.tip, ext: new THREE.Vector3(x, Math.max(W.groundAt(x, z), W.waterAt(x, z) - 0.35), z) };
      }
      return null;
    }
    lastDry = { elev: e, tip: tw.clone() };
    if (tw.y <= ground + 0.03) {
      if (!plat && depth > 0.45) return null;
      // rampa muito íngreme não é caminho
      if (e < -0.72) return null;
      return { elev: e, tip: tw.clone(), ext: null };
    }
  }
  return null;
}

/** Caminho de saída pela rampa do modelo: convés → acesso → dobradiça → ponta (→ prancha). */
export class RampExit {
  plank: Gangplank | null = null;
  constructor(readonly ship: Ship, readonly side: 1 | -1, readonly elev: number, readonly ext: THREE.Vector3 | null, wood: THREE.Material, group: THREE.Object3D) {
    ship.model.gangway!.set(side, elev);
    if (ext) {
      const p = new Gangplank(ship, side, ext, wood);
      p.start = (out = new THREE.Vector3()) => this.tip(out);
      this.plank = p;
      group.add(p.mesh);
    }
  }
  get ready() {
    return this.ship.model.gangway!.settled(this.side);
  }
  get g() {
    return this.ship.model.gangway!.get(this.side)!;
  }
  /** acesso interno ao convés (local) */
  access(out = new THREE.Vector3()) {
    const a = this.g.access;
    return out.set(a.x, this.ship.model.deckY(a.z), a.z);
  }
  /** topo da rampa junto à dobradiça (local) */
  hingeL(out = new THREE.Vector3()) {
    const p = this.g.pivot;
    return out.set(p.x, p.y + 0.04, p.z);
  }
  tip(out = new THREE.Vector3()) {
    return this.ship.toWorld(this.ship.model.gangway!.tip(this.side, this.elev, out), out);
  }
  /** fim em terra (ponta ou fim da prancha) */
  end(out = new THREE.Vector3()) {
    return this.ext ? out.copy(this.ext) : this.tip(out);
  }
  update() {
    this.plank?.update();
  }
  /** desce: do posto até a terra */
  down(u: Unit, fromLocal: THREE.Vector3, then: () => void) {
    const s = this.ship, clip = walkClip(u);
    const acc = this.access(), hinge = this.hingeL();
    shipWalk(u, s, fromLocal, acc, 1.3, () => {
      u.transfer = {
        from: () => s.toWorld(acc, new THREE.Vector3()), to: () => s.toWorld(hinge, new THREE.Vector3()), t: 0, dur: Math.max(0.4, acc.distanceTo(hinge) / 1.1), arc: 0, clip, deck: s.root,
        onDone: () => (u.transfer = {
          from: () => s.toWorld(hinge, new THREE.Vector3()), to: () => this.tip(new THREE.Vector3()), t: 0, dur: Math.max(1.2, this.g.len / 1.0), arc: 0, clip,
          onDone: () => {
            if (!this.ext) return then();
            const ext = this.ext;
            u.transfer = { from: () => this.tip(new THREE.Vector3()), to: () => ext.clone(), t: 0, dur: Math.max(0.8, this.tip(new THREE.Vector3()).distanceTo(ext) / 1.1), arc: 0, clip, onDone: then };
          },
        }),
      };
    });
  }
  /** sobe: da terra (fim da rampa/prancha) até um posto do convés */
  up(u: Unit, toLocal: THREE.Vector3, then: () => void) {
    const s = this.ship, clip = walkClip(u);
    const acc = this.access(), hinge = this.hingeL();
    const climb = () => (u.transfer = {
      from: () => this.tip(new THREE.Vector3()), to: () => s.toWorld(hinge, new THREE.Vector3()), t: 0, dur: Math.max(1.2, this.g.len / 1.0), arc: 0, clip,
      onDone: () => (u.transfer = {
        from: () => s.toWorld(hinge, new THREE.Vector3()), to: () => s.toWorld(acc, new THREE.Vector3()), t: 0, dur: Math.max(0.4, acc.distanceTo(hinge) / 1.1), arc: 0, clip, deck: s.root,
        onDone: () => shipWalk(u, s, acc, toLocal, 1.3, then),
      }),
    });
    if (!this.ext) return climb();
    const ext = this.ext;
    u.transfer = { from: () => ext.clone(), to: () => this.tip(new THREE.Vector3()), t: 0, dur: Math.max(0.8, this.tip(new THREE.Vector3()).distanceTo(ext) / 1.1), arc: 0, clip, onDone: climb };
  }
  close() {
    this.ship.model.gangway!.set(this.side, GANGWAY_CLOSED);
    this.plank?.mesh.removeFromParent();
    this.plank = null;
  }
}

/**
 * Controla o embarque/desembarque de um navio: aproximação, estabilização, prancha ou bote,
 * fila de saída pelo convés, travessia, chegada à praia e reunião em formação.
 */
export class LandingOp {
  phase: 'aproximando' | 'estabilizando' | 'atracando' | 'desembarcando' | 'concluído' = 'aproximando';
  private slowT = 0;
  /** manobra final dos navios com rampa: o costado encosta onde a rampa apoia */
  private moor: { fx: number; fz: number; tx: number; tz: number; h: number; h1: number; t: number; dur: number } | null = null;
  /** ponto de atracação calculado antes (casco com fundo e rampa apoiada em terra): substitui a busca lateral */
  berth: { x: number; z: number; h: number; side: 1 | -1 } | null = null;
  private boat: Rowboat | null = null;
  private plank: Gangplank | null = null;
  /** rampa articulada do modelo (kit cc), quando apoiada */
  ramp: RampExit | null = null;
  private queue: Unit[] = [];
  private busy = false;
  private timer = 0;
  readonly landed: Unit[] = [];
  private side: 1 | -1 = 1;
  /** mantém a prancha depois da tropa (o jogador desembarca quando quiser) */
  keepPlank = false;
  /** arqueiros também desembarcam (padrão: ficam a bordo dando cobertura) */
  withArchers = false;
  /** passageiros fora dos postos de tropa (cavalos da capitânia): saem pela rampa depois da tropa */
  extra: Unit[] = [];
  /** chamado quando cada um deixa o posto (o dono dos postos extras os libera) */
  onRelease: ((u: Unit) => void) | null = null;
  /** já saíram do posto mas ainda não pisaram em terra (convés, amurada, prancha ou bote) */
  inTransit = 0;
  private rampGap = 0;
  /** prancha armada (só depois da âncora) */
  get exitPlank() {
    return this.plank;
  }
  /** ponto do convés junto à prancha */
  boardPoint(out = new THREE.Vector3()) {
    return this.ship.toWorld(this.ship.model.boarding.find((p) => p.side === this.side)!.pos, out);
  }
  private boatTrip: 'loading' | 'toBeach' | 'unloading' | 'toShip' | 'idle' = 'idle';

  constructor(
    readonly ship: Ship,
    readonly site: { anchor: THREE.Vector2; beach: THREE.Vector2; facing: number },
    private naval: NavalWorld,
    private wood: THREE.Material,
    private onUnitLanded: (u: Unit, op: LandingOp) => void,
  ) {
    ship.goTo(site.anchor.x, site.anchor.y, () => (this.phase = 'estabilizando'), this.arrive);
  }
  /** raio de chegada compatível com o raio de giro do navio */
  private get arrive() {
    return Math.max(6, this.ship.spec.length * 0.4);
  }
  private approachT = 0;

  /** ponto de formação em terra, recuado da praia */
  rally(i: number, out = new THREE.Vector3()) {
    const dir = new THREE.Vector2(this.site.beach.x - this.site.anchor.x, this.site.beach.y - this.site.anchor.y).normalize();
    const side = new THREE.Vector2(-dir.y, dir.x);
    const row = Math.floor(i / 4), col = (i % 4) - 1.5;
    const x = this.site.beach.x + dir.x * (7 + row * 1.7) + side.x * col * 1.7;
    const z = this.site.beach.y + dir.y * (7 + row * 1.7) + side.y * col * 1.7;
    return out.set(x, this.naval.world.heightAt(x, z), z);
  }

  update(dt: number) {
    const s = this.ship;
    this.plank?.update();
    if (!s.alive) {
      // navio perdido: quem está a bordo afunda junto
      for (const u of this.queue) if (!u.dead && u.carrier) u.die();
      this.phase = 'concluído';
      return;
    }
    if (this.phase === 'aproximando') {
      this.approachT += dt;
      const d = Math.hypot(this.site.anchor.x - s.x, this.site.anchor.y - s.z);
      // em águas estreitas (canais) o casco grande não consegue girar: preso devagar perto do destino, fica ali
      this.slowT = s.speed < 0.5 ? this.slowT + dt : 0;
      if (d < this.arrive * 1.2 || (this.approachT > 80 && d < 30) || (this.slowT > 10 && d < 70)) {
        // perto o bastante: não insiste em manobras finas (navios grandes giram largo)
        s.stopNav();
        this.phase = 'estabilizando';
        this.timer = 0;
      } else if (!s.navigating) {
        // rota interrompida: tenta de novo
        this.timer += dt;
        if (this.timer > 3) {
          this.timer = 0;
          s.goTo(this.site.anchor.x, this.site.anchor.y, () => (this.phase = 'estabilizando'), this.arrive);
        }
      }
    }
    if (this.phase === 'estabilizando') {
      // reduz a velocidade e alinha o costado com a praia antes de lançar âncora
      const toBeach = Math.atan2(this.site.beach.x - s.x, this.site.beach.y - s.z);
      const b = s.bearingTo(this.site.beach.x, this.site.beach.y);
      this.side = b > 0 ? 1 : -1;
      s.holdHeading = this.berth ? this.berth.h : toBeach - this.side * Math.PI / 2;
      s.holdThrottle = 0.12;
      this.timer += dt;
      if ((s.speed < 0.35 && this.timer > 4) || this.timer > 12) {
        s.holdHeading = null;
        s.holdThrottle = 0;
        // âncora largada
        const bow = s.toWorld(new THREE.Vector3(0, 0, s.spec.length * 0.42), new THREE.Vector3());
        this.naval.fx.emit('splash', bow.x, 0.1, bow.z, 8, { vy: 3, spread: 0.6 });
        this.naval.decals.ring(bow.x, 0.03, bow.z, 0.3, 3, 2.5, 0.6);
        this.timer = 0;
        this.queue = (s.aboard.map((a) => a.unit as Unit) as Unit[]).filter((u) => !u.dead && (this.withArchers || u.kind !== 'archer'));
        // cavalos só pela rampa do modelo (prancha e bote não os levam)
        if (s.model.gangway) this.queue.push(...this.extra.filter((u) => !u.dead));
        const bt = this.berth;
        const pose = bt ? { x: bt.x, z: bt.z, side: bt.side } : s.model.gangway ? this.moorPose() : null;
        if (pose && Math.hypot(pose.x - s.x, pose.z - s.z) > 0.3) {
          this.side = pose.side;
          let dh = bt ? bt.h - s.heading : 0;
          dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          const dur = Math.max(6, Math.hypot(pose.x - s.x, pose.z - s.z) / 0.45, Math.abs(dh) / 0.06);
          this.moor = { fx: s.x, fz: s.z, tx: pose.x, tz: pose.z, h: s.heading, h1: s.heading + dh, t: 0, dur };
          this.phase = 'atracando';
        } else {
          this.phase = 'desembarcando';
          this.setupExit();
        }
      }
    }
    if (this.phase === 'atracando') {
      // desliza de lado até o costado (como a atracação do cargueiro), sem tocar o fundo
      const m = this.moor!;
      m.t += dt / m.dur;
      const k = Math.min(1, m.t), e = k * k * (3 - 2 * k);
      s.x = m.fx + (m.tx - m.fx) * e;
      s.z = m.fz + (m.tz - m.fz) * e;
      s.heading = m.h + (m.h1 - m.h) * e;
      s.speed = 0;
      s.throttle = 0;
      if (k >= 1) {
        this.phase = 'desembarcando';
        this.setupExit();
      }
    }
    if (this.phase === 'desembarcando') {
      if (this.rampGap > 0) this.rampGap -= dt;
      else this.unload(dt);
    }
  }

  /**
   * Pose de atracação na praia para navios com rampa: o casco se desloca de lado (rumo mantido) até a
   * rampa apoiar em terra ou na água rasa, sem que o casco chegue ao raso (profundidade ≥ metade do calado).
   */
  private moorPose(): { x: number; z: number; side: 1 | -1 } | null {
    const s = this.ship, W = this.naval.world;
    const x0 = s.x, z0 = s.z, h = s.heading;
    const rx = Math.cos(h), rz = -Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
    const half = s.spec.beam * 0.45, L2 = s.spec.length * 0.42, need = s.spec.draft * 0.55;
    let best: { x: number; z: number; side: 1 | -1; ext: boolean } | null = null;
    for (const side of [this.side, -this.side as 1 | -1]) {
      for (let d = 0; d <= 34; d += 0.5) {
        const cx = x0 + rx * side * d, cz = z0 + rz * side * d;
        let wet = true;
        for (const lz of [-L2, 0, L2])
          for (const lx of [-half, half]) {
            const px = cx + rx * lx + fx * lz, pz = cz + rz * lx + fz * lz;
            if (W.waterDepth(px, pz) < need) wet = false;
          }
        if (!wet) break;
        s.place(cx, cz, h);
        s.root.updateMatrixWorld(true);
        const r = rampSupport(this.naval, s, side, this.site.beach);
        if (r && !r.ext) {
          best = { x: cx, z: cz, side, ext: false };
          break;
        }
        if (r && !best) best = { x: cx, z: cz, side, ext: true };
      }
      if (best && !best.ext) break;
    }
    s.place(x0, z0, h);
    s.root.updateMatrixWorld(true);
    return best;
  }

  private setupExit() {
    const s = this.ship;
    if (s.model.gangway) {
      // navios com rampa: a rampa do lado da praia (ou a do outro lado, se só ela apoia)
      for (const side of [this.side, -this.side as 1 | -1]) {
        const r = rampSupport(this.naval, s, side, this.site.beach);
        if (!r) continue;
        this.side = side;
        this.ramp = new RampExit(s, side, r.elev, r.ext, this.wood, this.naval.group);
        return;
      }
    }
    const end = plankEnd(this.naval, s, this.side, this.site.beach);
    // sem bote a bordo (nunca deveria faltar), a prancha serve de saída
    if (end && (!s.spec.hasBoat || !s.boat)) {
      this.plank = new Gangplank(s, this.side, end, this.wood);
      this.naval.group.add(this.plank.mesh);
    } else {
      this.boat = s.boat ?? null;
      if (this.boat) {
        this.boat.lower(this.side, () => (this.boatTrip = 'loading'));
        this.boatTrip = 'idle';
      }
    }
  }

  private release(u: Unit) {
    this.inTransit++;
    const sAboard = this.ship.aboard;
    const i = sAboard.findIndex((a) => a.unit === u);
    if (i >= 0) sAboard.splice(i, 1);
    this.onRelease?.(u);
  }

  private unload(dt: number) {
    const s = this.ship;
    if (this.ramp) {
      // ancorado no ponto de atracação enquanto a rampa está baixada
      if (this.moor) {
        s.x = this.moor.tx;
        s.z = this.moor.tz;
        s.heading = this.moor.h1;
      }
      s.speed = 0;
      s.throttle = 0;
      this.ramp.update();
      if (!this.ramp.ready || this.busy) return;
      if (!this.queue.length) return this.finish();
      const u = this.queue.shift()!;
      if (u.dead) return;
      this.release(u);
      const fromLocal = u.pos.clone().applyMatrix4(s.root.matrixWorld.clone().invert());
      u.carrier = null;
      // um por vez na rampa: o próximo sai do posto com um intervalo
      this.ramp.down(u, fromLocal, () => this.ashore(u));
      this.rampGap = 1.4;
      return;
    }
    const boardLocal = s.model.boarding.find((p) => p.side === this.side)!.pos;
    const boardW = () => s.toWorld(boardLocal, new THREE.Vector3());
    if (this.plank) {
      if (this.busy || !this.queue.length) {
        if (!this.queue.length && !this.busy) this.finish();
        return;
      }
      const u = this.queue.shift()!;
      if (u.dead) return;
      this.busy = true;
      this.release(u);
      const from = u.pos.clone();
      u.carrier = null;
      const fromLocal = from.clone().applyMatrix4(s.root.matrixWorld.clone().invert());
      // anda pelo convés até a saída, contornando mastros, escotilhas e canhões
      shipWalk(u, s, fromLocal, boardLocal, 1.3, () => {
          this.busy = false; // o próximo já pode começar a andar
          // passa por cima da amurada até a cabeça da prancha e desce por ela
          const plank = this.plank!;
          railHop(u, s, boardW, () => plank.start(new THREE.Vector3()), () => (u.transfer = {
            from: () => plank.start(new THREE.Vector3()),
            to: () => plank.end.clone(),
            t: 0,
            dur: Math.max(1.2, plank.start(new THREE.Vector3()).distanceTo(plank.end) / 1.1),
            arc: 0,
            clip: walkClip(u),
            onDone: () => this.ashore(u),
          }));
      });
      return;
    }
    if (!this.boat) {
      this.finish();
      return;
    }
    const boat = this.boat;
    if (this.boatTrip === 'loading') {
      if (this.busy) return;
      const seat = boat.occupants.findIndex((o) => !o);
      if (seat < 0 || !this.queue.length) {
        if (boat.occupants.some((o) => o)) {
          this.boatTrip = 'toBeach';
          const tgt = this.beachLanding(boat);
          boat.rowTo(tgt.x, tgt.y, () => (this.boatTrip = 'unloading'));
        } else if (!this.queue.length) this.finish();
        return;
      }
      const u = this.queue.shift()!;
      if (u.dead) return;
      this.busy = true;
      this.release(u);
      const fromLocal = u.pos.clone().applyMatrix4(s.root.matrixWorld.clone().invert());
      u.carrier = null;
      boat.occupants[seat] = u;
      // pelo convés até a escada, por cima da amurada, desce a escada do costado e passa ao bote
      // (nunca uma reta do convés ao bote atravessando o casco)
      const side = this.side, topY = boardLocal.y + 0.94;
      const seatW = () => boat.seats[seat].clone().applyMatrix4(boat.group.matrixWorld);
      const ladAt = (y: number) => s.toWorld(new THREE.Vector3(side * (s.model.halfBeamAt(boardLocal.z, y) + LADDER_OFF), y, boardLocal.z), new THREE.Vector3());
      const ladTop = () => ladAt(topY);
      const ladLow = () => ladAt(Math.max(0.3, s.root.worldToLocal(seatW()).y + 0.35));
      const faceHull = () => {
        const a = s.toWorld(new THREE.Vector3(side, 0, 0), new THREE.Vector3()), b = s.toWorld(new THREE.Vector3(0, 0, 0), new THREE.Vector3());
        return Math.atan2(b.x - a.x, b.z - a.z);
      };
      const climb = u.avatar.clip('klClimb') ? 'klClimb' : walkClip(u);
      shipWalk(u, s, fromLocal, boardLocal, 1.3, () => {
        this.busy = false;
        railHop(u, s, boardW, ladTop, () => {
          u.transfer = {
            from: ladTop,
            to: ladLow,
            t: 0,
            dur: Math.max(0.8, (topY - s.root.worldToLocal(ladLow()).y) / 0.65),
            arc: 0,
            clip: climb,
            face: faceHull,
            onDone: () => {
              u.transfer = {
                from: ladLow,
                to: seatW,
                t: 0,
                dur: 0.9,
                arc: 0.15,
                clip: 'crouch',
                onDone: () => {
                  u.carrier = { obj: boat.group, local: boat.seats[seat].clone(), yaw: 0 };
                  u.idleClip = 'crouch';
                },
              };
            },
          };
        });
      });
      return;
    }
    if (this.boatTrip === 'unloading') {
      // desembarcam um a um pela proa do bote
      if (this.busy) return;
      const k = boat.occupants.findIndex((o) => o && o.carrier);
      if (k < 0) {
        if (boat.occupants.every((o) => !o)) {
          this.boatTrip = 'toShip';
          const sp = boat.sidePoint(this.side);
          boat.rowTo(sp.x, sp.y, () => (this.boatTrip = 'loading'));
        }
        return;
      }
      const u = boat.occupants[k]!;
      boat.occupants[k] = null;
      this.busy = true;
      const seatLocal = u.carrier!.local.clone();
      u.carrier = null;
      const bowLocal = new THREE.Vector3(0, 0.3, 3.0);
      u.transfer = {
        from: () => seatLocal.clone().applyMatrix4(boat.group.matrixWorld),
        to: () => {
          const p = bowLocal.clone().applyMatrix4(boat.group.matrixWorld);
          const dir = new THREE.Vector3(Math.sin(boat.heading), 0, Math.cos(boat.heading));
          p.addScaledVector(dir, 1.2);
          p.y = this.naval.world.heightAt(p.x, p.z);
          return p;
        },
        t: 0,
        dur: 1.6,
        arc: 0.35,
        clip: walkClip(u),
        onDone: () => {
          this.busy = false;
          this.ashore(u);
        },
      };
      return;
    }
    void dt;
  }

  /** ponto de encalhe suave do bote, perto da praia */
  private beachLanding(boat: Rowboat): THREE.Vector2 {
    const a = new THREE.Vector2(boat.x, boat.z), b = this.site.beach;
    let last = a.clone();
    for (let t = 0; t <= 1; t += 0.02) {
      const p = a.clone().lerp(b, t);
      if (this.naval.nav.depthAt(p.x, p.y) < 0.35) break;
      last = p;
    }
    return last;
  }

  private ashore(u: Unit) {
    this.inTransit = Math.max(0, this.inTransit - 1);
    u.idleClip = (u as Soldier).prefix ? `${(u as Soldier).prefix}Idle` : 'idle';
    const n = this.landed.length;
    this.landed.push(u);
    const r = this.rally(n);
    u.moveTo(r.x, r.z, undefined, { clip: walkClip(u), speed: BALANCE.walkSpeed });
    this.onUnitLanded(u, this);
  }

  private finish() {
    this.phase = 'concluído';
    // bote vazio de volta ao lado do navio: sobe para o convés
    if (this.boat && this.boat.occupants.every((o) => !o)) this.boat.hoist();
    if (this.ramp && !this.keepPlank) {
      this.ramp.close();
      this.ramp = null;
    }
    if (this.plank && !this.keepPlank) {
      this.plank.mesh.removeFromParent();
      this.plank = null;
    }
  }

  dispose() {
    this.plank?.mesh.removeFromParent();
    this.plank = null;
    this.ramp?.close();
    this.ramp = null;
  }
}

/**
 * Embarque pelo bote (naus e galeões, que não encostam na praia): o processo inverso do desembarque.
 * O bote desce pelo costado, rema até a praia, as tropas entram pela proa uma a uma, o bote volta ao
 * costado e cada um sobe a escada (de frente para o casco), passa por cima da amurada e anda pelo
 * convés até o posto reservado. Repete até não restar ninguém em terra.
 */
export class BoatEmbark {
  private trip: 'lowering' | 'toBeach' | 'loading' | 'toShip' | 'unloading' | 'done' = 'lowering';
  private busy = false;
  private queue: { u: Unit; slot: number }[];
  private wait = 0;
  /** saíram do bote e ainda sobem a escada / andam no convés */
  private climbing = 0;
  done = false;
  constructor(
    private ship: Ship,
    private boat: Rowboat,
    private side: 1 | -1,
    private beach: THREE.Vector2,
    list: { u: Unit; slot: number }[],
    private naval: NavalWorld,
    private onBoard: (u: Unit) => void,
  ) {
    this.queue = list.filter((e) => !e.u.dead);
    if (boat.state === 'stowed') boat.lower(side, () => this.toBeach());
    else if (boat.state === 'afloat') this.toBeach();
  }
  private toBeach() {
    this.trip = 'toBeach';
    const a = new THREE.Vector2(this.boat.x, this.boat.z), b = this.beach;
    let last = a.clone();
    for (let t = 0; t <= 1; t += 0.02) {
      const p = a.clone().lerp(b, t);
      if (this.naval.nav.depthAt(p.x, p.y) < 0.35) break;
      last = p;
    }
    this.boat.rowTo(last.x, last.y, () => {
      this.trip = 'loading';
      this.wait = 0;
    });
  }
  /** ponto em terra diante da proa do bote encalhado */
  private bowShore(out = new THREE.Vector3()) {
    const b = this.boat;
    out.set(0, 0.3, 3.0).applyMatrix4(b.group.matrixWorld);
    out.x += Math.sin(b.heading) * 1.2;
    out.z += Math.cos(b.heading) * 1.2;
    out.y = this.naval.world.heightAt(out.x, out.z);
    return out;
  }
  /** passageiros a bordo do bote (já sentados ou entrando) */
  private get seated() {
    return this.boat.occupants.filter((o) => o).length;
  }
  update(dt: number) {
    const s = this.ship, boat = this.boat;
    if (this.done) return;
    if (!s.alive) {
      this.done = true;
      return;
    }
    // bote ainda sendo içado de uma viagem anterior: espera chegar ao convés e desce de novo
    if (this.trip === 'lowering') {
      if (boat.state === 'stowed') boat.lower(this.side, () => this.toBeach());
      return;
    }
    for (let i = 0; i < boat.occupants.length; i++) if (boat.occupants[i]?.dead) boat.occupants[i] = null;
    if (this.trip === 'loading') {
      this.wait += dt;
      // todos sentados (ninguém mais vindo) ou bote cheio: volta ao navio
      const coming = boat.occupants.some((o) => o && !o.carrier);
      if (!coming && this.seated && (!this.queue.length || boat.free === 0 || this.wait > 90)) {
        this.trip = 'toShip';
        const sp = boat.sidePoint(this.side);
        boat.rowTo(sp.x, sp.y, () => (this.trip = 'unloading'));
        return;
      }
      if (!this.queue.length) {
        if (!this.seated && !coming) this.finish();
        return;
      }
      if (this.busy || boat.free === 0) return;
      const e = this.queue.shift()!;
      if (e.u.dead) return;
      const seat = boat.occupants.findIndex((o) => !o);
      boat.occupants[seat] = e.u;
      (e.u as Unit & { _slot?: number })._slot = e.slot;
      this.busy = true;
      const u = e.u, shore = this.bowShore();
      const step = () => {
        this.busy = false;
        const seatW = () => boat.seats[seat].clone().applyMatrix4(boat.group.matrixWorld);
        u.transfer = {
          from: () => this.bowShore(),
          to: seatW,
          t: 0,
          dur: 1.6,
          arc: 0.35,
          clip: walkClip(u),
          onDone: () => {
            u.carrier = { obj: boat.group, local: boat.seats[seat].clone(), yaw: 0 };
            u.idleClip = 'crouch';
          },
        };
      };
      // anda até a proa do bote; se não houver rota (água rasa), vai direto
      if (u.pos.distanceTo(shore) < 1.2 || !u.moveTo(shore.x, shore.z, step, { clip: walkClip(u), speed: BALANCE.walkSpeed })) step();
      return;
    }
    if (this.trip === 'done') {
      if (this.climbing <= 0) this.done = true;
      return;
    }
    if (this.trip === 'unloading') {
      if (this.busy) return;
      const k = boat.occupants.findIndex((o) => o && o.carrier);
      if (k < 0) {
        if (boat.occupants.every((o) => !o)) {
          if (this.queue.length) this.toBeach();
          else this.finish();
        }
        return;
      }
      const u = boat.occupants[k]!;
      const slot = (u as Unit & { _slot?: number })._slot ?? 0;
      this.busy = true;
      const seatLocal = u.carrier!.local.clone();
      u.carrier = null;
      const side = this.side;
      const boardLocal = s.model.boarding.find((p) => p.side === side)!.pos;
      const boardW = () => s.toWorld(boardLocal, new THREE.Vector3());
      const topY = boardLocal.y + 0.94;
      const seatW = () => seatLocal.clone().applyMatrix4(boat.group.matrixWorld);
      const ladAt = (y: number) => s.toWorld(new THREE.Vector3(side * (s.model.halfBeamAt(boardLocal.z, y) + LADDER_OFF), y, boardLocal.z), new THREE.Vector3());
      const ladLow = () => ladAt(Math.max(0.3, s.root.worldToLocal(seatW()).y + 0.35));
      const ladTop = () => ladAt(topY);
      const faceHull = () => {
        const a = s.toWorld(new THREE.Vector3(side, 0, 0), new THREE.Vector3()), b = s.toWorld(new THREE.Vector3(0, 0, 0), new THREE.Vector3());
        return Math.atan2(b.x - a.x, b.z - a.z);
      };
      const climb = u.avatar.clip('klClimb') ? 'klClimb' : walkClip(u);
      this.climbing++;
      u.transfer = {
        from: seatW,
        to: ladLow,
        t: 0,
        dur: 0.9,
        arc: 0.15,
        clip: walkClip(u),
        onDone: () => {
          boat.occupants[k] = null;
          // o próximo já pode deixar o banco quando este começa a subir
          this.busy = false;
          u.idleClip = (u as Soldier).prefix ? `${(u as Soldier).prefix}Idle` : 'idle';
          u.transfer = {
            from: ladLow,
            to: ladTop,
            t: 0,
            dur: Math.max(0.8, (topY - s.root.worldToLocal(ladLow()).y) / 0.65),
            arc: 0,
            clip: climb,
            face: faceHull,
            onDone: () =>
              railHop(u, s, ladTop, boardW, () =>
                shipWalk(u, s, boardLocal, s.model.slots[slot].pos, 1.2, () => {
                  u.carrier = { obj: s.root, local: s.model.slots[slot].pos.clone(), yaw: s.model.slots[slot].yaw };
                  s.aboard.push({ unit: u, slot });
                  this.climbing--;
                  this.onBoard(u);
                }),
              ),
          };
        },
      };
      return;
    }
    void dt;
  }
  /** quem ainda não subiu (fila ou bote) */
  get pending() {
    return this.queue.length + this.boat.occupants.filter((o) => o).length;
  }
  private finish() {
    this.trip = 'done';
    this.boat.hoist();
  }
  /** cancela: quem estava na fila fica em terra */
  abort() {
    this.queue.length = 0;
  }
}

function walkClip(u: Unit) {
  const p = (u as Soldier).prefix;
  return p ? `${p}Walk` : 'walk';
}

const _ia = new THREE.Vector3(), _ib = new THREE.Vector3(), _im = new THREE.Matrix4();
/**
 * Arco (m) de um deslocamento entre dois pontos (mundo) para que os pés passem por cima da amurada
 * onde a reta cruza o costado (sem atravessar a madeira).
 */
/** distância do centro do corpo ao costado na escada do navio (canelas fora dos degraus) */
const LADDER_OFF = 0.7;

export function hopArc(ship: Ship, a: THREE.Vector3, b: THREE.Vector3) {
  _im.copy(ship.root.matrixWorld).invert();
  const la = _ia.copy(a).applyMatrix4(_im), lb = _ib.copy(b).applyMatrix4(_im);
  let arc = 0.2;
  for (let i = 1; i < 24; i++) {
    const t = i / 24;
    const x = la.x + (lb.x - la.x) * t, y = la.y + (lb.y - la.y) * t, z = la.z + (lb.z - la.z) * t;
    const rail = ship.model.deckY(z) + 1.05;
    const hb = ship.model.halfBeamAt(z, rail);
    // só sobre a própria amurada (a cabeça da prancha fica por fora do costado)
    if (Math.abs(x) > hb - 0.22 && Math.abs(x) < hb + 0.22) arc = Math.max(arc, (rail + 0.15 - y) / Math.sin(Math.PI * t));
  }
  return Math.min(arc, 1.3);
}
/** clipe do salto sobre a amurada: o pulo dos campeões, senão o passo */
export function hopClip(u: Unit) {
  return u.avatar.clip('klJumpAir') ? 'klJumpAir' : walkClip(u);
}
/** salta a amurada entre dois pontos (mundo, funções porque o navio balança) */
export function railHop(u: Unit, ship: Ship, from: () => THREE.Vector3, to: () => THREE.Vector3, then: () => void) {
  const arc = hopArc(ship, from(), to());
  u.transfer = { from, to, t: 0, dur: 0.75 + arc * 0.15, arc, clip: hopClip(u), onDone: then };
}

/** Embarque (processo inverso): a unidade caminha até a prancha, sobe e ocupa um posto no convés. */
export function embarkViaPlank(u: Unit, ship: Ship, plank: Gangplank, slot: number, then?: () => void) {
  const end = plank.end.clone();
  u.moveTo(end.x, end.z, () => {
    u.transfer = {
      from: () => end.clone(),
      to: () => plank.start(new THREE.Vector3()),
      t: 0,
      dur: Math.max(1.2, plank.start(new THREE.Vector3()).distanceTo(end) / 1.0),
      arc: 0,
      clip: walkClip(u),
      onDone: () => {
        const local = ship.model.slots[slot].pos;
        const b = ship.model.boarding.find((p) => p.side === plank.side)!.pos;
        const board = () => ship.toWorld(b, new THREE.Vector3());
        // salta a amurada para dentro e anda pelo convés (e escadas dos castelos) até o posto
        railHop(u, ship, () => plank.start(new THREE.Vector3()), board, () =>
          shipWalk(u, ship, b, local, 1.2, () => {
            u.carrier = { obj: ship.root, local: local.clone(), yaw: ship.model.slots[slot].yaw };
            ship.aboard.push({ unit: u, slot });
            then?.();
          }),
        );
      },
    };
  }, { clip: walkClip(u), speed: BALANCE.walkSpeed });
}

/**
 * Rota sobre o convés (coordenadas locais) desviando de mastros, escotilhas e carga: Dijkstra
 * numa grade de 0,3 m sobre `ShipModel.deckWalk`; devolve os pontos de virada (sem o inicial). Se a
 * origem ou o destino estão fora do piso andável (junto à amurada), liga-se ao ponto andável mais próximo.
 */
export function deckRoute(ship: Ship, a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
  const m = ship.model, S = 0.3;
  const snap = (p: THREE.Vector3) => {
    for (let r = 0; r <= 6; r++)
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const x = Math.round(p.x / S) + i, z = Math.round(p.z / S) + j;
          if (m.deckWalk(x * S, z * S) !== null) return [x, z] as const;
        }
    return null;
  };
  const A = snap(a), B = snap(b);
  if (!A || !B) return [b.clone()];
  const key = (x: number, z: number) => (x + 500) * 2000 + (z + 1000);
  const ok = (x: number, z: number) => m.deckWalk(x * S, z * S) !== null;
  // custo maior junto de mastros, escotilhas, canhões e amuradas: a rota passa pelo meio do espaço
  // livre (braços e pés balançando não roçam a madeira), não colada à folga mínima
  const near = (x: number, z: number) => {
    let n = 0;
    for (const [i, j] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 2], [2, -2], [-2, 2], [-2, -2]]) if (!ok(x + i, z + j)) n++;
    return n;
  };
  const prev = new Map<number, number>([[key(A[0], A[1]), -1]]);
  const cost = new Map<number, number>([[key(A[0], A[1]), 0]]);
  // fila de prioridade (heap binário): a lista aberta acumula entradas obsoletas; limite generoso
  const open: [number, number, number][] = [];
  const push = (e: [number, number, number]) => {
    let i = open.push(e) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (open[p][0] <= open[i][0]) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = open[0], last = open.pop()!;
    if (open.length) {
      open[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < open.length && open[l][0] < open[m][0]) m = l;
        if (r < open.length && open[r][0] < open[m][0]) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };
  push([0, A[0], A[1]]);
  let found = false;
  for (let it = 0; open.length && it < 40000; it++) {
    const [c0, x, z] = pop();
    if (c0 > (cost.get(key(x, z)) ?? Infinity)) continue;
    if (x === B[0] && z === B[1]) {
      found = true;
      break;
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, nz = z + dz, k = key(nx, nz);
      if (!ok(nx, nz)) continue;
      // diagonal: o ponto médio tem de ser andável (a amostra contínua decide; entre duas quinas a
      // passagem existe quando o piso livre — que já desconta a folga do corpo — continua pelo meio)
      if (dx && dz && m.deckWalk((x + dx / 2) * S, (z + dz / 2) * S) === null) continue;
      const nc = c0 + (dx && dz ? 1.414 : 1) + near(nx, nz) * 0.6;
      if (nc >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k, nc);
      prev.set(k, key(x, z));
      push([nc, nx, nz]);
    }
  }
  // sem caminho completo: vai até a célula alcançada mais próxima do destino (nunca uma reta cega
  // atravessando mastros); dali segue para o destino
  let end = key(B[0], B[1]);
  if (!found) {
    let bd = Infinity;
    for (const k of prev.keys()) {
      const d = Math.hypot(Math.floor(k / 2000) - 500 - B[0], (k % 2000) - 1000 - B[1]);
      if (d < bd) (bd = d), (end = k);
    }
  }
  const cells: [number, number][] = [];
  for (let k = end; k !== -1; k = prev.get(k)!) cells.push([Math.floor(k / 2000) - 500, (k % 2000) - 1000]);
  cells.reverse();
  // simplifica: mantém só onde a direção muda
  const out: THREE.Vector3[] = [];
  for (let i = 1; i < cells.length; i++) {
    const last = i === cells.length - 1;
    const d0 = [cells[i][0] - cells[i - 1][0], cells[i][1] - cells[i - 1][1]];
    const d1 = last ? d0 : [cells[i + 1][0] - cells[i][0], cells[i + 1][1] - cells[i][1]];
    if (last || d0[0] !== d1[0] || d0[1] !== d1[1]) {
      const x = cells[i][0] * S, z = cells[i][1] * S;
      out.push(new THREE.Vector3(x, m.deckWalk(x, z)!, z));
    }
  }
  out.push(b.clone());
  return out;
}

/**
 * Encaixe da linha de subida nos degraus: recuo (m, para longe da escada) e folga vertical do
 * corpo; `walk` usa o clipe de andar (pés sob o corpo) em vez da escalada.
 */
export const STAIR_FIT = { back: 0.25, up: 0, walk: false };

/** escadas a subir, do convés principal até o piso do ponto `p` (local); vazio no convés principal */
function stairChain(m: ShipModel, p: THREE.Vector3): Stair[] {
  if (p.y - m.deckY(p.z) < 0.8) return [];
  // castelo de popa (escadas sobem para −z) ou de proa (sobem para +z): o do lado em que o ponto está
  const aft = m.stairs.filter((s) => s.land.z < s.foot.z), fore = m.stairs.filter((s) => s.land.z > s.foot.z);
  const grp = aft.length && p.z < (aft[0]?.foot.z ?? -1e9) ? aft : fore.length && p.z > (fore[0]?.foot.z ?? 1e9) ? fore : aft.length ? aft : fore;
  return grp.filter((s) => s.upper <= p.y + 0.4).sort((a, b) => a.lower - b.lower);
}

/**
 * Anda a bordo de `from` a `to` (locais), por qualquer piso: rota do convés principal desviando dos
 * obstáculos (`deckRoute`) e escadas dos castelos degrau a degrau (sobe/desce de frente para a escada),
 * nunca uma reta atravessando anteparas, degraus ou mastros.
 */
export function shipWalk(u: Unit, ship: Ship, from: THREE.Vector3, to: THREE.Vector3, speed: number, then: () => void) {
  const m = ship.model;
  const a0 = stairChain(m, from), b0 = stairChain(m, to);
  const common = a0.filter((s) => b0.includes(s));
  const down = a0.filter((s) => !common.includes(s)).reverse();
  const up = b0.filter((s) => !common.includes(s));
  type Leg = { a: THREE.Vector3; b: THREE.Vector3; climb?: Stair };
  const legs: Leg[] = [];
  let cur = from.clone();
  const walk = (b: THREE.Vector3) => {
    if (cur.distanceTo(b) > 0.05) legs.push({ a: cur, b: b.clone() });
    cur = b.clone();
  };
  const onMain = (p: THREE.Vector3) => p.y - m.deckY(p.z) < 0.8;
  // linha de subida deslocada (recuo/folga), ligada ao pé e ao topo por passos curtos
  const fit = (st: Stair, p: THREE.Vector3) => {
    const d = new THREE.Vector3(st.top.x - st.foot.x, 0, st.top.z - st.foot.z).normalize();
    return p.clone().addScaledVector(d, -STAIR_FIT.back).add(new THREE.Vector3(0, STAIR_FIT.up, 0));
  };
  for (const st of down) {
    walk(st.land);
    walk(st.top);
    const a = fit(st, st.top), b = fit(st, st.foot);
    walk(a);
    legs.push({ a, b, climb: st });
    cur = b;
    walk(st.foot);
    if (st.via) walk(st.via);
  }
  const mid = up[0] ? up[0].via ?? up[0].foot : to;
  if (onMain(cur) && onMain(mid)) for (const p of deckRoute(ship, cur, mid)) walk(p);
  else walk(mid);
  for (const st of up) {
    if (st.via) walk(st.via);
    walk(st.foot);
    const a = fit(st, st.foot), b = fit(st, st.top);
    walk(a);
    legs.push({ a, b, climb: st });
    cur = b;
    walk(st.top);
    walk(st.land);
  }
  walk(to);
  const clip = walkClip(u), climbClip = !STAIR_FIT.walk && u.avatar?.clip('klClimb') ? 'klClimb' : clip;
  const go = (i: number) => {
    if (i >= legs.length) return then();
    const L = legs[i];
    const st = L.climb;
    // de frente para os degraus (rumo do pé para o topo), subindo ou descendo
    const face = st ? () => {
      const p = ship.toWorld(st.foot, new THREE.Vector3()), q = ship.toWorld(st.top, new THREE.Vector3());
      return Math.atan2(q.x - p.x, q.z - p.z);
    } : undefined;
    const dur = st ? Math.max(0.8, Math.abs(L.b.y - L.a.y) / 0.65) : Math.max(0.25, L.a.distanceTo(L.b) / speed);
    u.transfer = { from: () => ship.toWorld(L.a, new THREE.Vector3()), to: () => ship.toWorld(L.b, new THREE.Vector3()), t: 0, dur, arc: 0, clip: st ? climbClip : clip, face, deck: ship.root, onDone: () => go(i + 1) };
  };
  go(0);
}

/** anda por uma rota no convés (pontos locais que seguem o navio) e chama `then` no fim */
export function walkDeck(u: Unit, ship: Ship, from: THREE.Vector3, route: THREE.Vector3[], speed: number, then: () => void) {
  const clip = walkClip(u);
  const go = (i: number, a: THREE.Vector3) => {
    if (i >= route.length) return then();
    const b = route[i];
    u.transfer = { from: () => ship.toWorld(a, new THREE.Vector3()), to: () => ship.toWorld(b, new THREE.Vector3()), t: 0, dur: Math.max(0.25, a.distanceTo(b) / speed), arc: 0, clip, deck: ship.root, onDone: () => go(i + 1, b) };
  };
  go(0, from.clone());
}
