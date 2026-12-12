import * as THREE from 'three';
import { Diplomacy } from '../combat/Factions';
import { Ship, GunState } from './Ship';
import { NavalNav } from './NavalNav';
import { buildShip, createShipMaterials, ShipMaterials } from './ShipBuilder';
import { buildKitShip } from './KitShips';
import { Rowboat } from './Transport';
import type { WindKit } from '../wind/WindKit';
import { SHIP_SPECS, ShipClass, FACTIONS, Faction, isKitShip } from './ShipTypes';
import type { WorldMap } from '../world/WorldMap';
import type { Target, FactionId } from '../combat/Targets';
import { SpriteFX } from '../fx/SpriteFX';
import { WaterDecals } from '../fx/WaterDecals';
import type { Particles } from '../fx/Particles';
import type { Sfx } from '../fx/Sfx';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';

interface Ball {
  p: THREE.Vector3;
  v: THREE.Vector3;
  owner: Ship | null;
  dmg: number;
  cal: number;
  t: number;
  /** já atravessou o cordame */
  rig?: boolean;
  atShip?: boolean;
}
export interface Arrow {
  p: THREE.Vector3;
  v: THREE.Vector3;
  owner: Target | null;
  faction: string;
  dmg: number;
  fire: boolean;
  t: number;
  stuck: number; // >0: cravada (tempo restante)
  stuckTo: { ship: Ship; local: THREE.Vector3 } | null;
  /** mirada pelo jogador: teste de acerto também no meio do passo */
  precise?: boolean;
}
interface Debris {
  p: THREE.Vector3;
  v: THREE.Vector3;
  rot: number;
  spin: number;
  life: number;
  s: number;
}
interface Wake {
  ship: Ship;
  pts: { x: number; z: number; age: number; k: number; w: number }[];
  slot: number;
  acc: number;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const G = 9.8;

export interface NavalHooks {
  /** unidades terrestres atingíveis */
  landTargets: () => (Target & { pos: THREE.Vector3 })[];
  /** edifícios: alvo + retângulo e altura */
  buildings: () => { target: Target; minX: number; maxX: number; minZ: number; maxZ: number; top: number }[];
  /** impacto no solo (derrubar árvores, etc.) */
  onGroundImpact?: (p: THREE.Vector3, power: number) => void;
}

/**
 * Mundo naval: navios, canhões (instanciados), projéteis e flechas (pools), colisões,
 * rastros e espuma, destroços flutuantes e todos os efeitos de impacto por superfície.
 */
export class NavalWorld {
  readonly group = new THREE.Group();
  readonly ships: Ship[] = [];
  readonly nav: NavalNav;
  readonly fx: SpriteFX;
  readonly decals: WaterDecals;
  readonly mats: ShipMaterials;
  /** kit dos barcos da campanha (modelos importados) */
  rpKit: WindKit | null = null;
  /** kit da campanha A Coroa Cativa (carregado só quando o capítulo começa) */
  ccKit: WindKit | null = null;
  private barrels: THREE.InstancedMesh;
  private carriages: THREE.InstancedMesh;
  private ballsMesh: THREE.InstancedMesh;
  private arrowsMesh: THREE.InstancedMesh;
  private debrisMesh: THREE.InstancedMesh;
  private balls: Ball[] = [];
  readonly arrows: Arrow[] = [];
  /** flecha acertou um alvo em terra (dono, alvo, dano) — contribuição de Arven nas missões */
  onArrowHit?: (owner: Target | null, target: Target, dmg: number) => void;
  private debris: Debris[] = [];
  private wakes: Wake[] = [];
  /** todas as esteiras numa malha só (uma chamada de desenho) */
  private wakeMesh: THREE.Mesh | null = null;
  private wakeSlots: boolean[] = new Array(24).fill(false);
  private wakeMat: THREE.ShaderMaterial;
  t = 0;
  onShipDestroyed?: (s: Ship) => void;
  stats = { shots: 0, hits: 0, navalShots: 0, navalHits: 0 };

  constructor(
    readonly world: WorldMap,
    planks: [THREE.Texture, THREE.Texture],
    noise: THREE.Texture,
    readonly chips: Particles,
    readonly sfx: Sfx,
    readonly hooks: NavalHooks,
    fxCap = 900,
  ) {
    // contorno de cada casco como obstáculo para quem anda fora do convés
    world.hullAt = (x, z) => {
      for (const sh of this.ships) {
        if (sh.state === 'sunk') continue;
        const L = sh.spec.length, B = sh.spec.beam, dx = x - sh.x, dz = z - sh.z;
        if (dx * dx + dz * dz > L * L * 0.26) continue;
        const sn = Math.sin(sh.heading), cs = Math.cos(sh.heading);
        const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
        const u = (2 * lz) / L;
        if (Math.abs(u) < 1 && Math.abs(lx) < (B / 2) * Math.sqrt(1 - u ** 4)) return true;
      }
      return false;
    };
    this.group.name = 'naval';
    this.nav = new NavalNav(world);
    this.mats = createShipMaterials(planks[0], planks[1]);
    this.fx = new SpriteFX(fxCap, noise);
    this.decals = new WaterDecals(160, noise);
    this.group.add(this.fx.group, this.decals.mesh);
    // canhões: cano de ferro fundido com reforços e boca; reparo de madeira com rodas
    const prof: THREE.Vector2[] = [];
    const pr = [[0, 0.0], [0.11, 0.0], [0.12, 0.05], [0.1, 0.12], [0.105, 0.16], [0.095, 0.2], [0.085, 0.75], [0.095, 0.8], [0.08, 0.85], [0.075, 1.38], [0.095, 1.42], [0.095, 1.5], [0.06, 1.5], [0.06, 1.3]];
    for (const [r, y] of pr) prof.push(new THREE.Vector2(r, y));
    const barrel = new THREE.LatheGeometry(prof, 14).rotateX(Math.PI / 2).translate(0, 0, -0.6);
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.45, metalness: 0.75 });
    patchMaterial(ironMat, {});
    this.barrels = new THREE.InstancedMesh(barrel, ironMat, 160);
    const car = new THREE.BoxGeometry(0.42, 0.24, 1.0).translate(0, -0.18, -0.15);
    const wheels: THREE.BufferGeometry[] = [car];
    for (const z of [0.2, -0.45]) for (const x of [-0.24, 0.24]) wheels.push(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10).rotateZ(Math.PI / 2).translate(x, -0.26, z));
    const carGeo = mergeAll(wheels);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a3f2a, roughness: 0.85 });
    patchMaterial(woodMat, {});
    this.carriages = new THREE.InstancedMesh(carGeo, woodMat, 160);
    for (const m of [this.barrels, this.carriages]) {
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = true;
      this.group.add(m);
    }
    // projéteis
    const ballMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.4, metalness: 0.6 });
    patchMaterial(ballMat, {});
    this.ballsMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), ballMat, 120);
    const shaft = new THREE.CylinderGeometry(0.008, 0.008, 0.78, 4).rotateX(Math.PI / 2);
    const head = new THREE.ConeGeometry(0.02, 0.07, 4).rotateX(Math.PI / 2).translate(0, 0, 0.42);
    const fletch = new THREE.BoxGeometry(0.06, 0.002, 0.12).translate(0, 0, -0.34);
    const arrowMat = new THREE.MeshStandardMaterial({ color: 0x6b5638, roughness: 0.8 });
    patchMaterial(arrowMat, {});
    this.arrowsMesh = new THREE.InstancedMesh(mergeAll([shaft, head, fletch]), arrowMat, 400);
    const plank = new THREE.BoxGeometry(1.4, 0.08, 0.28);
    const debMat = new THREE.MeshStandardMaterial({ color: 0x5a4532, roughness: 0.9 });
    patchMaterial(debMat, {});
    this.debrisMesh = new THREE.InstancedMesh(plank, debMat, 200);
    for (const m of [this.ballsMesh, this.arrowsMesh, this.debrisMesh]) {
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.ballsMesh.castShadow = true;
    // rastro (esteira) com espuma procedural
    this.wakeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      uniforms: { uNoise: { value: noise }, uTime: { value: 0 } },
      vertexShader: `attribute float aAge; attribute float aSide; varying float vAge; varying float vSide; varying vec3 vW;
        void main(){ vAge = aAge; vSide = aSide; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying float vAge; varying float vSide; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime;
        void main(){
          float n = texture2D(uNoise, vW.xz * 0.12 + vec2(uTime * 0.01, 0.0)).g * 0.6 + texture2D(uNoise, vW.xz * 0.45).r * 0.4;
          float edge = 1.0 - abs(vSide);
          float center = smoothstep(0.0, 0.5, edge) * 0.6 + smoothstep(0.75, 0.95, 1.0 - edge) * 0.8;
          float a = smoothstep(0.45, 0.75, n + center * 0.3) * (1.0 - vAge) * 0.5;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(0.93, 0.96, 0.97), a);
          #include <colorspace_fragment>
        }`,
    });
  }

  /** `look`: identidade visual própria (ex.: marinha do falcão) com a mesma facção de jogo */
  spawn(cls: ShipClass, faction: Faction['id'], x: number, z: number, heading: number, name: string, look?: Faction): Ship {
    const kit = isKitShip(cls) ? (cls.startsWith('cc_') ? this.ccKit : this.rpKit) : null;
    if (isKitShip(cls) && !kit) throw new Error('barco da campanha sem o kit: ' + cls);
    const model = isKitShip(cls) ? buildKitShip(kit!, SHIP_SPECS[cls]) : buildShip(SHIP_SPECS[cls], look ?? FACTIONS[faction as 'kingdom'], this.mats);
    const s = new Ship(model, look ?? FACTIONS[faction as 'kingdom'], this.nav, this);
    s.name = name;
    s.place(x, z, heading);
    this.group.add(s.root);
    this.ships.push(s);
    // naus e galeões levam o bote de desembarque estivado no convés (qualquer facção, qualquer origem)
    if (s.spec.hasBoat && !isKitShip(cls)) {
      s.boat = new Rowboat(s, this.mats.wood);
      this.group.add(s.boat.group);
    }
    // esteira (faixa reservada na malha compartilhada)
    if (!this.wakeMesh) {
      const g = new THREE.BufferGeometry();
      const N = 48, SL = this.wakeSlots.length;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SL * N * 2 * 3).fill(-5), 3));
      g.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(SL * N * 2).fill(1), 1));
      const side = new Float32Array(SL * N * 2);
      for (let i = 0; i < SL * N; i++) side.set([-1, 1], i * 2);
      g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
      const idx: number[] = [];
      for (let k = 0; k < SL; k++) for (let i = 0; i < N - 1; i++) {
        const b = k * N * 2 + i * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
      g.setIndex(idx);
      this.wakeMesh = new THREE.Mesh(g, this.wakeMat);
      this.wakeMesh.frustumCulled = false;
      this.wakeMesh.renderOrder = 11;
      this.group.add(this.wakeMesh);
    }
    const slot = Math.max(0, this.wakeSlots.indexOf(false));
    this.wakeSlots[slot] = true;
    this.wakes.push({ ship: s, pts: [], slot, acc: 0 });
    return s;
  }

  remove(s: Ship) {
    s.root.removeFromParent();
    const w = this.wakes.find((w) => w.ship === s);
    if (w) {
      this.wakeSlots[w.slot] = false;
      this.collapseWake(w.slot);
      this.wakes.splice(this.wakes.indexOf(w), 1);
    }
    this.ships.splice(this.ships.indexOf(s), 1);
    s.boat?.group.removeFromParent();
  }

  clear() {
    for (const s of [...this.ships]) this.remove(s);
    this.balls.length = 0;
    this.arrows.length = 0;
    this.debris.length = 0;
  }

  // ------------------------------------------------------------------ eventos dos navios
  gunSpark(s: Ship, g: GunState) {
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    s.muzzle(g, p, d);
    p.addScaledVector(d, -0.9).y += 0.15;
    this.fx.emit('spark', p.x, p.y, p.z, 3, { vy: 1, spread: 0.3 });
  }

  cannonFired(s: Ship, _g: GunState, pos: THREE.Vector3, dir: THREE.Vector3, target: THREE.Vector3) {
    const cal = s.spec.gunCaliber;
    const big = cal / 0.08;
    // velocidade de saída e elevação para atingir o alvo (trajetória baixa)
    const speed = 46 + big * 8;
    const dx = target.x - pos.x, dz = target.z - pos.z;
    const dh = Math.hypot(dx, dz);
    // dispersão realista: erro de pontaria lateral (~1,6°), de alcance (carga/pólvora) e de elevação
    // (o balanço do navio faz tiros passarem altos pelo cordame ou caírem curtos na água)
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
    // rolagem do navio no instante do disparo (ondas ±3°) desalinha a bateria
    const roll = s.heel + s.kick * 0.1 + 0.052 * Math.sin(this.t * 1.15 + s.id * 2.3) + gauss() * 0.02;
    const lat = gauss() * dh * 0.035;
    const lon = gauss() * dh * 0.09;
    target.y += gauss() * 1.6 + roll * dh;
    const dy = target.y - pos.y;
    const ux = dx / (dh || 1), uz = dz / (dh || 1);
    const tx = dx + ux * lon - uz * lat, tz = dz + uz * lon + ux * lat;
    const d2 = Math.hypot(tx, tz);
    const v2 = speed * speed;
    const disc = v2 * v2 - G * (G * d2 * d2 + 2 * dy * v2);
    const ang = disc > 0 ? Math.atan((v2 - Math.sqrt(disc)) / (G * d2)) : Math.PI / 4;
    const vel = new THREE.Vector3((tx / d2) * Math.cos(ang) * speed, Math.sin(ang) * speed, (tz / d2) * Math.cos(ang) * speed);
    const atShip = this.ships.some((o) => o !== s && o.alive && Math.hypot(o.x - target.x, o.z - target.z) < o.spec.length * 0.6);
    if (atShip) this.stats.navalShots++;
    this.balls.push({ p: pos.clone(), v: vel, owner: s, dmg: s.spec.damage * (0.85 + Math.random() * 0.3), cal, t: 0, atShip });
    this.stats.shots++;
    // clarão, fumaça expelida para fora do bordo
    this.fx.emit('flash', pos.x, pos.y, pos.z, 2, { size: big });
    this.fx.emit('spark', pos.x, pos.y, pos.z, 6, { vx: dir.x * 8, vy: 1, vz: dir.z * 8, spread: 1.5 });
    this.fx.emit('smoke', pos.x + dir.x * 1.2, pos.y, pos.z + dir.z * 1.2, Math.round(5 * big), { vx: dir.x * 5, vy: 0.8, vz: dir.z * 5, spread: 0.8, size: 0.8 + big * 0.5 });
    this.decals.ring(pos.x + dir.x * 3, 0.03, pos.z + dir.z * 3, 0.5, 4 * big, 1.6, 0.35);
    this.sfx.cannon(pos.x, pos.z, Math.min(1.4, big));
  }

  /**
   * Canhão de terra (torres da corrente): bala balística da boca `pos` ao alvo, com a mesma dispersão de
   * pontaria dos navios (sem o balanço do convés), clarão, fumaça e estampido.
   */
  shoreCannon(pos: THREE.Vector3, target: THREE.Vector3, dmg: number, cal: number) {
    const big = cal / 0.08, speed = 46 + big * 8;
    const dx = target.x - pos.x, dz = target.z - pos.z, dh = Math.hypot(dx, dz) || 1;
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
    const lat = gauss() * dh * 0.03, lon = gauss() * dh * 0.07;
    const ty = target.y + gauss() * 1.2;
    const ux = dx / dh, uz = dz / dh;
    const tx = dx + ux * lon - uz * lat, tz = dz + uz * lon + ux * lat;
    const d2 = Math.hypot(tx, tz), dy = ty - pos.y, v2 = speed * speed;
    const disc = v2 * v2 - G * (G * d2 * d2 + 2 * dy * v2);
    const ang = disc > 0 ? Math.atan((v2 - Math.sqrt(disc)) / (G * d2)) : Math.PI / 4;
    const vel = new THREE.Vector3((tx / d2) * Math.cos(ang) * speed, Math.sin(ang) * speed, (tz / d2) * Math.cos(ang) * speed);
    this.balls.push({ p: pos.clone(), v: vel, owner: null, dmg: dmg * (0.85 + Math.random() * 0.3), cal, t: 0, atShip: true });
    this.stats.shots++;
    this.fx.emit('flash', pos.x, pos.y, pos.z, 2, { size: big });
    this.fx.emit('spark', pos.x, pos.y, pos.z, 6, { vx: ux * 8, vy: 1, vz: uz * 8, spread: 1.5 });
    this.fx.emit('smoke', pos.x + ux * 1.2, pos.y, pos.z + uz * 1.2, Math.round(6 * big), { vx: ux * 4, vy: 0.9, vz: uz * 4, spread: 0.9, size: 0.9 + big * 0.5 });
    this.sfx.cannon(pos.x, pos.z, Math.min(1.4, big));
  }

  shipDestroyed(s: Ship) {
    const p = s.root.position;
    this.fx.emit('darkSmoke', p.x, 3, p.z, 10, { spread: 2, size: 1.5 });
    this.sfx.crack(p.x, p.z, 1.5);
    this.onShipDestroyed?.(s);
  }

  sinkingFx(s: Ship, dt: number) {
    const p = s.root.position;
    const L = s.spec.length;
    if (Math.random() < dt * 6) {
      const along = (Math.random() - 0.5) * L;
      const x = p.x + Math.sin(s.heading) * along, z = p.z + Math.cos(s.heading) * along;
      this.decals.foam(x, 0.03, z, 1, 4, 3, 0.7);
      this.fx.emit('spray', x, 0.2, z, 4, { vy: 2, spread: 1.2 });
    }
    if (Math.random() < dt * 3) this.decals.ring(p.x + (Math.random() - 0.5) * 6, 0.03, p.z + (Math.random() - 0.5) * 6, 2, 10, 4, 0.5);
    // destroços flutuantes
    if (Math.random() < dt * 4 && this.debris.length < 200) {
      const along = (Math.random() - 0.5) * L;
      this.debris.push({
        p: new THREE.Vector3(p.x + Math.sin(s.heading) * along + (Math.random() - 0.5) * 4, 0.04, p.z + Math.cos(s.heading) * along + (Math.random() - 0.5) * 4),
        v: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4),
        rot: Math.random() * 6,
        spin: (Math.random() - 0.5) * 0.3,
        life: 30 + Math.random() * 20,
        s: 0.6 + Math.random() * 0.8,
      });
    }
    if (s.sinkT > 2 && s.sinkT < 12 && Math.random() < dt * 2) this.fx.emit('steam', p.x, 0.5, p.z, 2, { spread: 2 });
  }

  // ------------------------------------------------------------------ flechas (arqueiros)
  launchArrow(from: THREE.Vector3, target: THREE.Vector3, owner: Target | null, faction: string, dmg: number, fire: boolean, jitter = 0.03, precise = false) {
    const speed = 34;
    const dx = target.x - from.x, dz = target.z - from.z, dy = target.y - from.y;
    const d = Math.hypot(dx, dz) || 1;
    const v2 = speed * speed;
    const disc = v2 * v2 - G * (G * d * d + 2 * dy * v2);
    // tiro mirado pelo jogador segue a balística exata (o acréscimo dos arqueiros da IA passaria por cima do alvo)
    const ang = disc > 0 ? Math.atan((v2 - Math.sqrt(disc)) / (G * d)) + (precise ? 0 : 0.04) : Math.PI / 4;
    const dirx = dx / d + (Math.random() - 0.5) * jitter, dirz = dz / d + (Math.random() - 0.5) * jitter;
    this.arrows.push({ p: from.clone(), v: new THREE.Vector3(dirx * Math.cos(ang) * speed, Math.sin(ang) * speed, dirz * Math.cos(ang) * speed), owner, faction, dmg, fire, t: 0, stuck: 0, stuckTo: null, precise });
    this.sfx.arrow(from.x, from.z);
  }

  /** flecha que bate na madeira logo ao sair (amurada, mastro): fica cravada no navio */
  stickArrow(p: THREE.Vector3, dir: THREE.Vector3, ship: Ship) {
    _inv.copy(ship.root.matrixWorld).invert();
    this.arrows.push({ p: p.clone(), v: dir.clone().multiplyScalar(34), owner: null, faction: ship.faction, dmg: 0, fire: false, t: 0, stuck: 6, stuckTo: { ship, local: p.clone().applyMatrix4(_inv) }, precise: true });
    this.fx.emit('dust', p.x, p.y, p.z, 2, { size: 0.12, spread: 0.06 });
    this.sfx.arrow(p.x, p.z);
  }

  // ------------------------------------------------------------------ atualização
  update(dt: number) {
    this.t += dt;
    for (const s of this.ships) if (s.state !== 'sunk' || s.root.visible) s.update(dt, this.t);
    for (const s of this.ships) {
      if (!s.boat) continue;
      if (s.boat.state === 'stowed') s.boat.group.visible = s.root.visible;
      if (s.boat.state !== 'stowed' || s.root.visible) s.boat.update(dt, this.t);
    }
    this.resolveShipCollisions();
    this.updateBalls(dt);
    this.updateArrows(dt);
    this.updateCannons();
    this.updateWakes(dt);
    this.updateShipFx(dt);
    this.updateDebris(dt);
    this.fx.update(dt);
    this.decals.update(dt);
    this.wakeMat.uniforms.uTime.value = this.t;
  }

  private resolveShipCollisions() {
    const S = this.ships.filter((s) => s.state !== 'sunk');
    for (let i = 0; i < S.length; i++)
      for (let j = i + 1; j < S.length; j++) {
        const a = S[i], b = S[j];
        if (Math.hypot(a.x - b.x, a.z - b.z) > (a.spec.length + b.spec.length) * 0.6) continue;
        // cada casco como 5 círculos ao longo do comprimento (raio = meia-boca local: proa e popa mais finas)
        const T = [-0.4, -0.2, 0, 0.2, 0.4], RK = [0.62, 0.92, 1, 0.9, 0.55];
        for (let ia = 0; ia < 5; ia++)
          for (let ib = 0; ib < 5; ib++) {
            const ta = T[ia], tb = T[ib];
            const ax = a.x + Math.sin(a.heading) * ta * a.spec.length, az = a.z + Math.cos(a.heading) * ta * a.spec.length;
            const bx = b.x + Math.sin(b.heading) * tb * b.spec.length, bz = b.z + Math.cos(b.heading) * tb * b.spec.length;
            const r = a.spec.beam * 0.5 * RK[ia] + b.spec.beam * 0.5 * RK[ib] + 0.4;
            const dx = bx - ax, dz = bz - az;
            const d = Math.hypot(dx, dz);
            if (d < r && d > 1e-3) {
              const push = (r - d) * 0.5;
              const ma = a.spec.hp, mb = b.spec.hp;
              const ka = mb / (ma + mb), kb = ma / (ma + mb);
              const nx = dx / d, nz = dz / d;
              a.x -= nx * push * ka;
              a.z -= nz * push * ka;
              b.x += nx * push * kb;
              b.z += nz * push * kb;
              // perde seguimento e gira (torque do toque fora do centro): cascos não se atravessam
              a.speed *= 0.95;
              b.speed *= 0.95;
              const fa = Math.sin(a.heading) * nz - Math.cos(a.heading) * nx, fb = Math.sin(b.heading) * nz - Math.cos(b.heading) * nx;
              a.omega -= ta * fa * push * ka * 0.08;
              b.omega += tb * fb * push * kb * 0.08;
              if (push > 0.05 && Math.random() < 0.15) this.chips.burst('woodChip', new THREE.Vector3((ax + bx) / 2, 1.2, (az + bz) / 2), new THREE.Vector3(0, 1, 0), 3, 1.5, 0.8);
            }
          }
      }
  }

  /** Testa se um ponto está dentro do casco de algum navio. */
  shipAt(p: THREE.Vector3, exclude: Ship | null): Ship | null {
    for (const s of this.ships) {
      if (s === exclude || s.state === 'sunk') continue;
      if (Math.abs(p.x - s.x) > s.spec.length * 0.6 || Math.abs(p.z - s.z) > s.spec.length * 0.6) continue;
      _inv.copy(s.root.matrixWorld).invert();
      const l = _a.copy(p).applyMatrix4(_inv);
      if (Math.abs(l.z) > s.spec.length / 2) continue;
      const deck = s.model.deckY(l.z);
      if (l.y < -s.spec.draft || l.y > deck + 3.5) continue;
      if (Math.abs(l.x) < s.model.halfBeamAt(l.z, Math.min(l.y, deck)) + 0.25) return s;
    }
    return null;
  }

  private updateBalls(dt: number) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.t += dt;
      const steps = 3;
      let dead = false;
      for (let k = 0; k < steps && !dead; k++) {
        const h = dt / steps;
        b.v.y -= G * h;
        b.p.addScaledVector(b.v, h);
        dead = this.ballImpact(b);
      }
      if (dead || b.t > 10) this.balls.splice(i, 1);
    }
    let n = 0;
    for (const b of this.balls) {
      const r = Math.max(0.11, b.cal * 1.5);
      _m.compose(b.p, _q.identity(), _s.set(r, r, r));
      this.ballsMesh.setMatrixAt(n++, _m);
    }
    this.ballsMesh.count = n;
    this.ballsMesh.instanceMatrix.needsUpdate = true;
  }

  private ballImpact(b: Ball): boolean {
    const p = b.p;
    const big = b.cal / 0.08;
    // navio
    const ship = this.shipAt(p, b.owner);
    if (ship) {
      // tiro alto: atravessa o cordame e rasga velas (pouco dano ao casco), segue o voo
      _inv.copy(ship.root.matrixWorld).invert();
      const lp = _a.copy(p).applyMatrix4(_inv);
      if (lp.y > ship.model.deckY(lp.z) + 1.3) {
        if (!b.rig) {
          b.rig = true;
          ship.rigDamage = Math.min(0.6, ship.rigDamage + 0.05 * big);
          ship.hit(b.dmg * 0.15, p, { point: p.clone() });
          this.chips.burst('woodChip', p, new THREE.Vector3(0, 0.5, 0), Math.round(4 * big), 2.5, 0.8);
        }
        return false;
      }
      ship.hit(b.dmg, b.owner ? new THREE.Vector3(b.owner.x, 0, b.owner.z) : p, { heavy: true, point: p.clone() });
      if (b.owner) ship.lastHitBy = b.owner;
      this.stats.hits++;
      if (b.atShip) this.stats.navalHits++;
      const out = b.v.clone().normalize().multiplyScalar(-1);
      this.chips.burst('woodChip', p, out.clone().setY(0.6), Math.round(14 * big), 5, 1);
      this.chips.burst('bark', p, out.clone().setY(0.4), Math.round(6 * big), 3.5, 1);
      this.fx.emit('smoke', p.x, p.y, p.z, Math.round(4 * big), { spread: 0.8, size: 0.7 });
      this.fx.emit('dust', p.x, p.y, p.z, 2, { spread: 0.6 });
      this.sfx.crack(p.x, p.z, big);
      return true;
    }
    // edifícios
    for (const bd of this.hooks.buildings()) {
      if (p.x > bd.minX && p.x < bd.maxX && p.z > bd.minZ && p.z < bd.maxZ && p.y < bd.top && bd.target.alive) {
        // bala do próprio lado não fere (navio do reino atirando por cima da própria aldeia)
        if (!b.owner || Diplomacy.hostile(b.owner.faction as FactionId, bd.target.faction)) bd.target.hit(b.dmg, p, { heavy: true, point: p.clone(), by: b.owner ?? undefined });
        this.stats.hits++;
        this.chips.burst('rock', p, b.v.clone().normalize().negate().setY(0.5), Math.round(14 * big), 4.5, 1);
        this.chips.burst('woodChip', p, new THREE.Vector3(0, 1, 0), Math.round(4 * big), 3, 1);
        this.fx.emit('dust', p.x, p.y, p.z, Math.round(5 * big), { spread: 1.2, size: 1.2 });
        this.fx.emit('smoke', p.x, p.y, p.z, 2, { spread: 0.8 });
        this.sfx.thud(p.x, p.z, big);
        return true;
      }
    }
    const ground = this.world.heightAt(p.x, p.z);
    if (p.y <= Math.max(ground, 0)) {
      if (ground < -0.15) {
        // água: coluna d'água, espuma e ondas circulares
        const k = big;
        this.fx.emit('splash', p.x, 0.1, p.z, Math.round(16 * k), { vy: 7 * Math.sqrt(k), spread: 0.9, speed: 1.1 });
        this.fx.emit('spray', p.x, 0.2, p.z, Math.round(8 * k), { vy: 3, spread: 2 });
        this.decals.ring(p.x, 0.03, p.z, 0.4, 5 * k, 2.6, 0.8);
        this.decals.ring(p.x, 0.03, p.z, 0.2, 2.6 * k, 1.8, 0.6);
        this.decals.foam(p.x, 0.03, p.z, 0.8 * k, 2.2 * k, 4, 0.7);
        this.sfx.splash(p.x, p.z, k);
      } else {
        // solo: terra, pedras, poeira, cratera e dano em área
        const k = big;
        this.chips.burst('rock', p, new THREE.Vector3(0, 1, 0), Math.round(10 * k), 4.5, 1.1);
        this.fx.emit('dirt', p.x, ground + 0.2, p.z, Math.round(14 * k), { vy: 5, spread: 1.6 });
        this.fx.emit('dust', p.x, ground + 0.4, p.z, Math.round(5 * k), { spread: 1.4, size: 1.3 * k });
        this.decals.crater(p.x, ground + 0.06, p.z, 1.1 * k);
        this.sfx.thud(p.x, p.z, k);
        const R = 2.4 * k;
        for (const u of this.hooks.landTargets()) {
          if (!u.alive) continue;
          const d = Math.hypot(u.pos.x - p.x, u.pos.z - p.z);
          if (d < R) u.hit(b.dmg * (1 - d / R) * 0.6, p, { heavy: true, point: p.clone() });
        }
        this.hooks.onGroundImpact?.(p.clone(), k);
      }
      return true;
    }
    return false;
  }

  private updateArrows(dt: number) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      if (a.stuck > 0) {
        a.stuck -= dt;
        if (a.stuckTo) a.p.copy(a.stuckTo.local).applyMatrix4(a.stuckTo.ship.root.matrixWorld);
        if (a.fire && Math.random() < dt * 8) this.fx.emit('fire', a.p.x, a.p.y, a.p.z, 1, { size: 0.5, spread: 0.1 });
        if (a.stuck <= 0) this.arrows.splice(i, 1);
        continue;
      }
      a.t += dt;
      a.v.y -= G * dt;
      a.p.addScaledVector(a.v, dt);
      if (a.fire) {
        if (Math.random() < dt * 40) this.fx.emit('fire', a.p.x, a.p.y, a.p.z, 1, { size: 0.45, spread: 0.05 });
        if (Math.random() < dt * 10) this.fx.emit('smoke', a.p.x, a.p.y, a.p.z, 1, { size: 0.15, spread: 0.05 });
      }
      let hit = false;
      // navios
      const ship = this.shipAt(a.p, a.owner instanceof Ship ? a.owner : null);
      if (ship && ship.faction !== a.faction) {
        ship.hit(a.dmg * 0.35, a.p, { fire: a.fire && Math.random() < 0.55 });
        if (a.fire) this.fx.emit('fire', a.p.x, a.p.y, a.p.z, 3, { size: 0.6 });
        _inv.copy(ship.root.matrixWorld).invert();
        a.stuckTo = { ship, local: a.p.clone().applyMatrix4(_inv) };
        a.stuck = a.fire ? 6 : 4;
        hit = true;
      }
      if (!hit) {
        for (const u of this.hooks.landTargets()) {
          if (!u.alive || !Diplomacy.hostile(u.faction, a.faction as FactionId)) continue;
          let inside = Math.abs(u.pos.x - a.p.x) < 0.45 && Math.abs(u.pos.z - a.p.z) < 0.45 && a.p.y > u.pos.y && a.p.y < u.pos.y + 1.9;
          // flecha mirada pelo jogador: confere também o meio do trecho percorrido (não atravessa o alvo entre dois quadros)
          if (!inside && a.precise) {
            for (let k = 1; k < 6 && !inside; k++) {
              const f = (dt * k) / 6;
              const mx = a.p.x - a.v.x * f, my = a.p.y - a.v.y * f, mz = a.p.z - a.v.z * f;
              inside = Math.abs(u.pos.x - mx) < 0.5 && Math.abs(u.pos.z - mz) < 0.5 && my > u.pos.y - 0.1 && my < u.pos.y + 2;
            }
          }
          if (inside) {
            u.hit(a.dmg, a.p, { fire: a.fire });
            this.onArrowHit?.(a.owner, u, a.dmg);
            a.stuck = 0.01;
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        // edifícios: a flecha crava na parede; só fere edifício inimigo (incendiária pega fogo)
        for (const bd of this.hooks.buildings()) {
          if (a.p.x > bd.minX && a.p.x < bd.maxX && a.p.z > bd.minZ && a.p.z < bd.maxZ && a.p.y < bd.top && a.p.y > bd.top - 18 && bd.target.alive) {
            if (Diplomacy.hostile(bd.target.faction, a.faction as FactionId)) (bd.target as Target & { hit: (d: number, f: THREE.Vector3, o: object) => void }).hit(a.dmg, a.p, { arrow: true, fire: a.fire, by: a.owner ?? undefined });
            if (a.fire) this.fx.emit('fire', a.p.x, a.p.y, a.p.z, 2, { size: 0.5 });
            a.stuck = a.fire ? 5 : 6;
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        const g = this.world.heightAt(a.p.x, a.p.z);
        if (a.p.y <= Math.max(0, g)) {
          if (g < -0.1) {
            this.fx.emit('spray', a.p.x, 0.05, a.p.z, 2, { vy: 1.5, spread: 0.3 });
            this.decals.ring(a.p.x, 0.03, a.p.z, 0.1, 0.8, 1.2, 0.5);
            if (a.fire) this.fx.emit('steam', a.p.x, 0.1, a.p.z, 1, { size: 0.4 });
            a.stuck = 0.01;
          } else {
            a.p.y = g + 0.05;
            a.stuck = a.fire ? 4 : 8;
          }
          hit = true;
        }
      }
      if (!hit && a.t > 8) this.arrows.splice(i, 1);
    }
    let n = 0;
    for (const a of this.arrows) {
      if (n >= 400) break;
      const dir = a.stuck > 0 ? _b.copy(a.v).normalize() : _b.copy(a.v).normalize();
      _q.setFromUnitVectors(_a.set(0, 0, 1), dir);
      _m.compose(a.p, _q, _s.set(1, 1, 1));
      this.arrowsMesh.setMatrixAt(n++, _m);
    }
    this.arrowsMesh.count = n;
    this.arrowsMesh.instanceMatrix.needsUpdate = true;
  }

  private updateCannons() {
    let n = 0;
    for (const s of this.ships) {
      if (s.state === 'sunk' || !s.root.visible) continue;
      const scale = s.spec.gunCaliber / 0.08;
      for (const g of s.guns) {
        if (n >= 160) break;
        const rec = g.recoil > 0.7 ? (1 - g.recoil) / 0.3 : g.recoil / 0.7; // recua rápido, volta devagar
        const inward = 0.15 + rec * 0.75;
        _a.copy(g.port).add(_b.set(-g.side * inward, -0.05, 0));
        _q.setFromEuler(new THREE.Euler(g.prep > 0 ? -0.06 : -0.02, (g.side * Math.PI) / 2, 0));
        _m.compose(_a, _q, _s.set(scale, scale, scale));
        _m.premultiply(s.root.matrixWorld);
        this.barrels.setMatrixAt(n, _m);
        this.carriages.setMatrixAt(n, _m);
        n++;
      }
    }
    this.barrels.count = this.carriages.count = n;
    this.barrels.instanceMatrix.needsUpdate = true;
    this.carriages.instanceMatrix.needsUpdate = true;
  }

  private updateWakes(dt: number) {
    for (const w of this.wakes) {
      const s = w.ship;
      w.acc += dt;
      for (const p of w.pts) p.age += dt / 7;
      w.pts = w.pts.filter((p) => p.age < 1);
      if (w.acc > 0.25 && s.state !== 'sunk') {
        w.acc = 0;
        const sternX = s.x - Math.sin(s.heading) * s.spec.length * 0.45, sternZ = s.z - Math.cos(s.heading) * s.spec.length * 0.45;
        const k = Math.min(1, s.speed / (s.spec.maxSpeed * 0.6));
        if (k > 0.05) w.pts.unshift({ x: sternX, z: sternZ, age: 0, k, w: s.spec.beam * 0.4 });
        if (w.pts.length > 48) w.pts.length = 48;
      }
      if (w.pts.length <= 1) {
        this.collapseWake(w.slot);
        continue;
      }
      const geo = this.wakeMesh!.geometry;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const age = geo.getAttribute('aAge') as THREE.BufferAttribute;
      const B = w.slot * 96;
      for (let i = 0; i < 48; i++) {
        const p = w.pts[Math.min(i, w.pts.length - 1)];
        if (!p) {
          pos.setXYZ(B + i * 2, s.x, -5, s.z);
          pos.setXYZ(B + i * 2 + 1, s.x, -5, s.z);
          continue;
        }
        const q = w.pts[Math.min(i + 1, w.pts.length - 1)] ?? p;
        let dx = p.x - q.x, dz = p.z - q.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l;
        dz /= l;
        const width = p.w * (1 + p.age * 2.2);
        // opacidade: intensidade (velocidade ao nascer) e idade; a cabeça nasce estreita
        const a = i >= w.pts.length ? 1 : 1 - p.k * Math.pow(1 - p.age, 1.4) * Math.min(1, i / 3);
        pos.setXYZ(B + i * 2, p.x - dz * width, 0.035, p.z + dx * width);
        pos.setXYZ(B + i * 2 + 1, p.x + dz * width, 0.035, p.z - dx * width);
        age.setX(B + i * 2, a);
        age.setX(B + i * 2 + 1, a);
      }
      pos.needsUpdate = age.needsUpdate = true;
    }
  }

  private collapseWake(slot: number) {
    if (!this.wakeMesh) return;
    const pos = this.wakeMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const age = this.wakeMesh.geometry.getAttribute('aAge') as THREE.BufferAttribute;
    if (age.getX(slot * 96) === 1 && pos.getY(slot * 96) === -5) return;
    for (let i = 0; i < 96; i++) {
      pos.setXYZ(slot * 96 + i, 0, -5, 0);
      age.setX(slot * 96 + i, 1);
    }
    pos.needsUpdate = age.needsUpdate = true;
  }

  private updateShipFx(dt: number) {
    for (const s of this.ships) {
      if (s.state === 'sunk') continue;
      const v = s.speed / s.spec.maxSpeed;
      // espuma na proa e ondas laterais (proporcionais à velocidade e ao porte)
      if (v > 0.15 && s.state === 'ok') {
        const bx = s.x + Math.sin(s.heading) * s.spec.length * 0.47, bz = s.z + Math.cos(s.heading) * s.spec.length * 0.47;
        if (Math.random() < dt * 14 * v) {
          for (const side of [1, -1]) {
            const ox = Math.cos(s.heading) * side, oz = -Math.sin(s.heading) * side;
            this.fx.emit('spray', bx + ox * 0.6, 0.25, bz + oz * 0.6, 1, { vx: ox * 1.5, vy: 1.2 * v, vz: oz * 1.5, spread: 0.3 });
          }
        }
        if (Math.random() < dt * 3 * v) {
          for (const side of [1, -1]) {
            const ox = Math.cos(s.heading) * side, oz = -Math.sin(s.heading) * side;
            this.decals.foam(bx + ox * s.spec.beam * 0.35, 0.03, bz + oz * s.spec.beam * 0.35, s.spec.beam * 0.2, s.spec.beam * 0.6, 3.5, 0.55 * v);
          }
        }
        if (Math.random() < dt * 1.2 * v) this.decals.ring(s.x, 0.03, s.z, s.spec.beam * 0.6, s.spec.beam * 1.8, 3.5, 0.18);
      }
      // fumaça e fogo conforme o estado de dano
      const crit = s.hpFrac < 0.4 || s.state === 'sinking';
      if (crit || s.fire > 0.05) {
        for (const fp of s.model.firePoints) {
          if (Math.random() > dt * (2 + s.fire * 10)) continue;
          const w = s.toWorld(fp, _a);
          if (w.y < 0.2) continue;
          if (s.fire > 0.05) this.fx.emit('fire', w.x, w.y, w.z, 1 + Math.round(s.fire * 2), { spread: 0.5, size: 0.8 + s.fire });
          this.fx.emit('darkSmoke', w.x, w.y + 0.5, w.z, 1, { spread: 0.4 });
        }
      } else if (s.hpFrac < 0.7 && Math.random() < dt * 0.8) {
        const w = s.toWorld(s.model.firePoints[s.model.firePoints.length - 1], _a);
        this.fx.emit('smoke', w.x, w.y, w.z, 1, { spread: 0.3, size: 0.6 });
      }
    }
  }

  private updateDebris(dt: number) {
    let n = 0;
    this.debris = this.debris.filter((d) => (d.life -= dt) > 0);
    for (const d of this.debris) {
      d.p.addScaledVector(d.v, dt);
      d.v.multiplyScalar(1 - dt * 0.05);
      d.rot += d.spin * dt;
      const bob = Math.sin(this.t * 1.3 + d.p.x) * 0.03;
      const sink = d.life < 4 ? (4 - d.life) * 0.05 : 0;
      _q.setFromEuler(new THREE.Euler(Math.sin(this.t + d.p.z) * 0.08, d.rot, 0));
      _m.compose(_a.set(d.p.x, 0.02 + bob - sink, d.p.z), _q, _s.set(d.s, 1, 1));
      this.debrisMesh.setMatrixAt(n++, _m);
    }
    this.debrisMesh.count = n;
    this.debrisMesh.instanceMatrix.needsUpdate = true;
  }

  /** LOD: cordame/miudezas só de perto; velas e casco sempre. */
  updateLod(cam: THREE.Vector3) {
    for (const s of this.ships) {
      const d = s.root.position.distanceTo(cam);
      s.model.detail.visible = d < 140;
      // longe: sem sombras dos navios (o casco ainda recebe sombra)
      const sh = d < 170;
      if (s.root.userData.sh !== sh) {
        s.root.userData.sh = sh;
        s.root.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && m.userData.cast === undefined) m.userData.cast = m.castShadow;
          if (m.isMesh) m.castShadow = sh && m.userData.cast;
        });
      }
    }
  }
}

function mergeAll(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ps: number[] = [], ns: number[] = [];
  for (const g of gs) {
    const ng = g.index ? g.toNonIndexed() : g;
    ng.computeVertexNormals();
    ps.push(...(ng.getAttribute('position').array as Float32Array));
    ns.push(...(ng.getAttribute('normal').array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(ns, 3));
  return out;
}

export const _unused = [replaceChunk];
