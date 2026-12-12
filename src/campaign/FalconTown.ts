/**
 * A Ilha do Falcão — cenário físico do capítulo: o Porto do Falcão (casario em volta da bacia onde os
 * canais se encontram), a fortaleza do rei no topo da colina e as duas torres da corrente na boca do
 * Canal Grande, com a corrente de ferro esticada entre elas (barreira na navegação enquanto as duas
 * torres estiverem de pé). Modelos do kit de arquitetura (`public/pv/`), instanciados com LODs e
 * streaming por setores; colisão pelos prismas da ficha dos módulos (`FOOTPRINT`).
 */
import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Target, HitOpts } from '../combat/Targets';
import { InstancedLayer } from '../render/InstancedLayer';
import { FOOTPRINT } from '../wind/WindPlan';
import { FALCON } from '../world/FalconIsle';
import { MAP } from '../world/MapConfig';
import { RNG } from '../utils/random';
import { patchMaterial } from '../render/Materials';

const Y = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** regulagem do cenário */
export const TOWN = {
  /** torres da corrente (modelo `torre` ampliado) */
  towerScale: 1.75,
  /** casario: anel em volta da bacia do porto */
  cityR: [52, 128] as [number, number],
  /** espaçamento mínimo entre casas (m) */
  houseGap: 13,
  /** fortaleza: palácio + torres nos cantos (afastamento do centro, m) */
  keepTowers: 17,
};

interface Placed {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
}

/** torre da corrente como alvo dos canhões (só balas de canhão contam de verdade) */
export class ChainTower implements Target {
  readonly faction = 'invaders' as const;
  readonly targetKind = 'building' as const;
  radius: number;
  hp: number;
  ruined = false;
  fireT = 2 + Math.random() * 2;
  onRuin: (() => void) | null = null;
  constructor(private g: Game, readonly x: number, readonly z: number, readonly y: number, readonly top: number, public maxHp: number, readonly mesh: THREE.Object3D) {
    this.hp = maxHp;
    this.radius = 2.2 * TOWN.towerScale;
  }
  get alive() {
    return !this.ruined;
  }
  aimPoint(out: THREE.Vector3) {
    return out.set(this.x, this.y + this.top * 0.55, this.z);
  }
  /** boca dos canhões (ameias, um pouco acima do topo para a bala sair do volume da torre) */
  muzzle(toward: THREE.Vector3, out = new THREE.Vector3()) {
    const dx = toward.x - this.x, dz = toward.z - this.z, d = Math.hypot(dx, dz) || 1;
    const r = this.radius + 1.4;
    return out.set(this.x + (dx / d) * r, this.y + this.top * 0.86, this.z + (dz / d) * r);
  }
  hit(damage: number, _from: THREE.Vector3, opts: HitOpts = {}) {
    if (this.ruined) return;
    // pedra sobre pedra: espadas e flechas mal arranham
    if (!opts.heavy) damage *= 0.03;
    this.hp -= damage;
    const p = opts.point ?? this.aimPoint(new THREE.Vector3());
    this.g.naval.fx.emit('dust', p.x, p.y, p.z, 8, { vy: 1, spread: 1.6 });
    if (this.hp <= 0) this.ruin();
  }
  /** desmorona: a torre baixa e se inclina (ruína), poeira e fumaça; a corrente cai */
  ruin(silent = false) {
    if (this.ruined) return;
    this.ruined = true;
    this.hp = 0;
    const m = this.mesh;
    m.scale.y *= 0.42;
    m.rotation.z = 0.12;
    m.rotation.x = -0.07;
    if (!silent) {
      const fx = this.g.naval.fx;
      fx.emit('dust', this.x, this.y + 4, this.z, 40, { vy: 2.4, spread: 4 });
      fx.emit('darkSmoke', this.x, this.y + 6, this.z, 14, { spread: 2.4, size: 1.6 });
      this.g.sfx.crack?.(this.x, this.z, 1.8);
    }
    this.onRuin?.();
  }
}

export class FalconTown {
  readonly group = new THREE.Group();
  readonly layers: InstancedLayer[] = [];
  readonly placed: Placed[] = [];
  readonly towers: ChainTower[] = [];
  /** pontos de guarda (cidade e fortaleza) com chão livre, prontos para a guarnição */
  readonly posts: { city: THREE.Vector3[]; keep: THREE.Vector3[] } = { city: [], keep: [] };
  /** corrente: 1 = esticada na boca do canal, 0 = no fundo */
  chain = 1;
  private chainGoal = 1;
  private chainMesh: THREE.InstancedMesh | null = null;
  private chainPts: THREE.Vector3[] = [];
  private barrierOn = false;
  /** caixa da barreira (navegação) */
  readonly chainBox: { x0: number; z0: number; x1: number; z1: number };

  constructor(private g: Game) {
    this.group.name = 'ilha-do-falcao';
    const [a, b] = FALCON.chainTowers;
    // a boca do canal se alarga num funil atrás das torres: a barreira vai de uma margem à outra
    this.chainBox = { x0: a.x - 3, z0: Math.min(a.z, b.z) - 14, x1: a.x + 26, z1: Math.max(a.z, b.z) + 14 };
  }

  build() {
    const g = this.g, W = g.world;
    const H = FALCON.harbor, F = FALCON.fortress;
    const rng = new RNG(MAP.seed + 1600);
    const flatAt = (x: number, z: number, r: number) => {
      let lo = 1e9, hi = -1e9;
      for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) {
        const h = W.heightAt(x + dx, z + dz);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      return { lo, hi };
    };
    // ---------- fortaleza: palácio no topo, torres nos cantos, estandartes ----------
    const toHarbor = Math.atan2(H.x - F.x, H.z - F.z);
    const keepY = W.heightAt(F.x, F.z);
    this.put('palacio', F.x, F.z, toHarbor, 1, keepY - 0.15);
    for (let k = 0; k < 4; k++) {
      const a = toHarbor + Math.PI / 4 + (k * Math.PI) / 2;
      const x = F.x + Math.sin(a) * TOWN.keepTowers, z = F.z + Math.cos(a) * TOWN.keepTowers;
      this.put('torre', x, z, a, 1.15, flatAt(x, z, 2).lo - 0.2);
    }
    // ---------- casario do porto ----------
    const kinds = ['casa_menor', 'casa_menor', 'casa_torre', 'oficina', 'deposito', 'casa_menor', 'ferreiro', 'oficina_util'];
    const taken: { x: number; z: number }[] = [];
    for (let i = 0; i < 1400 && taken.length < 120; i++) {
      const a = rng.range(0, Math.PI * 2), r = rng.range(TOWN.cityR[0], TOWN.cityR[1]);
      const x = H.x + Math.sin(a) * r, z = H.z + Math.cos(a) * r;
      if (W.reserved.sample(x, z) < 0.6 || W.lakeDistance.sample(x, z) < 9 || Math.hypot(x - F.x, z - F.z) < F.r + 16) continue;
      if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < TOWN.houseGap)) continue;
      const f = flatAt(x, z, 3.5);
      if (f.hi - f.lo > 1.5 || f.lo < 0.8) continue;
      const id = rng.pick(kinds);
      // frente para a bacia (a entrada do modelo fica em +Z)
      const yaw = Math.atan2(H.x - x, H.z - z) + rng.range(-0.25, 0.25);
      this.put(id, x, z, yaw, 1, f.lo - 0.12);
      taken.push({ x, z });
    }
    // ---------- torres da corrente ----------
    for (const t of FALCON.chainTowers) {
      const y = flatAt(t.x, t.z, 3).lo - 0.25;
      const yaw = Math.atan2(FALCON.canals[0].pts[0][0] - t.x, -205 - t.z);
      const m = this.towerMesh(t.x, y, t.z, yaw);
      const top = 8.3 * TOWN.towerScale;
      this.towers.push(new ChainTower(g, t.x, t.z, y, top, 1, m));
      for (const [lx, lz, hw, hd] of FOOTPRINT.torre) {
        const c = Math.cos(yaw), s = Math.sin(yaw), S = TOWN.towerScale;
        g.nav.orect(t.x + (lx * c + lz * s) * S, t.z + (-lx * s + lz * c) * S, hw * S, hd * S, yaw, 1);
      }
    }
    this.buildLayers();
    this.buildChain();
    this.findPosts();
    g.scene.add(this.group);
  }

  private put(id: string, x: number, z: number, yaw: number, s: number, y: number) {
    this.placed.push({ id, x, y, z, yaw, s });
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    for (const [lx, lz, hw, hd] of FOOTPRINT[id] ?? []) this.g.nav.orect(x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s, hw * s, hd * s, yaw, 1);
  }

  private buildLayers() {
    const kit = this.g.wind.kit;
    const byId = new Map<string, Placed[]>();
    for (const p of this.placed) {
      if (!byId.has(p.id)) byId.set(p.id, []);
      byId.get(p.id)!.push(p);
    }
    for (const [id, list] of byId) {
      const m = kit.get(id);
      const stat = m.parts.find((p) => p.pivot === null)!;
      const big = id === 'palacio' || id === 'casa_torre';
      const dist = big ? [80, 220, 1e9] : [55, 150, 1e9];
      const lods = stat.lods.map((geo, i) => ({ parts: [{ geometry: geo, material: m.material, depthMaterial: m.depth }], maxDistance: dist[Math.min(i, 2)] }));
      const layer = new InstancedLayer(`falcao.${id}`, lods, this.g.grid, { castShadow: true, receiveShadow: true, shadowLods: 2 });
      for (const p of list) {
        _q.setFromAxisAngle(Y, p.yaw);
        layer.add(_m.compose(_p.set(p.x, p.y, p.z), _q, _s.setScalar(p.s)));
      }
      layer.finalize();
      this.layers.push(layer);
      this.group.add(layer.group);
    }
    for (const l of this.layers) this.g.vegetation.layers.push(l);
  }

  /** torre da corrente: malha própria (pode desmoronar) com o material do kit */
  private towerMesh(x: number, y: number, z: number, yaw: number) {
    const m = this.g.wind.kit.get('torre');
    const stat = m.parts.find((p) => p.pivot === null)!;
    const lod = new THREE.LOD();
    stat.lods.forEach((geo, i) => {
      const mesh = new THREE.Mesh(geo, m.material);
      mesh.customDepthMaterial = m.depth;
      mesh.castShadow = i < 2;
      mesh.receiveShadow = true;
      lod.addLevel(mesh, [0, 90, 240][i] ?? 240);
    });
    lod.position.set(x, y, z);
    lod.rotation.y = yaw;
    lod.scale.setScalar(TOWN.towerScale);
    lod.name = 'falcao.torre-da-corrente';
    this.group.add(lod);
    return lod;
  }

  // ======================================================================== corrente
  private buildChain() {
    const [a, b] = this.towers;
    const n = 70;
    const link = new THREE.TorusGeometry(0.34, 0.085, 5, 10);
    // ferro forjado escurecido, com reflexo fosco (metal puro sem mapa de ambiente ficava preto chapado)
    const mat = new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 0.62, metalness: 0.35 });
    patchMaterial(mat, {});
    const mesh = new THREE.InstancedMesh(link, mat, n);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.name = 'falcao.corrente';
    this.chainMesh = mesh;
    for (let i = 0; i < n; i++) this.chainPts.push(new THREE.Vector3());
    this.group.add(mesh);
    void a;
    void b;
    this.layChain();
  }
  /** catenária aproximada entre as ameias; abaixada, afunda abaixo da linha d'água */
  private layChain() {
    const mesh = this.chainMesh;
    if (!mesh) return;
    const [a, b] = this.towers;
    const ya = a.y + a.top * 0.55, yb = b.y + b.top * 0.55;
    const n = this.chainPts.length;
    const sag = THREE.MathUtils.lerp(-4.5, 0.25, this.chain);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const base = ya + (yb - ya) * t;
      const mid = Math.min(ya, yb);
      // perfil: desce das ameias até `sag` no meio do canal
      const k = 1 - Math.pow(Math.abs(t - 0.5) * 2, 1.6);
      this.chainPts[i].set(a.x + (b.x - a.x) * t, base + (sag - mid) * k, a.z + (b.z - a.z) * t);
    }
    const dir = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const p = this.chainPts[i];
      dir.copy(this.chainPts[Math.min(n - 1, i + 1)]).sub(this.chainPts[Math.max(0, i - 1)]).normalize();
      _q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      // elos alternados (90° em volta do eixo da corrente)
      if (i % 2) _q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
      mesh.setMatrixAt(i, _m.compose(p, _q, _s.set(1, 1, 1)));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = this.chain > 0.02;
  }
  /** levanta/baixa a corrente (barreira na navegação enquanto esticada) */
  setChain(up: boolean, instant = false) {
    this.chainGoal = up ? 1 : 0;
    if (instant) {
      this.chain = this.chainGoal;
      this.layChain();
    }
    this.syncBarrier();
  }
  private syncBarrier() {
    const on = this.chainGoal > 0.5;
    if (on === this.barrierOn) return;
    this.barrierOn = on;
    const c = this.chainBox;
    this.g.naval.nav.barrier(c.x0, c.z0, c.x1, c.z1, on, 2);
  }
  update(dt: number) {
    if (Math.abs(this.chain - this.chainGoal) > 1e-3) {
      this.chain += Math.sign(this.chainGoal - this.chain) * Math.min(Math.abs(this.chainGoal - this.chain), dt * 0.25);
      this.layChain();
      if (this.chainGoal === 0 && Math.random() < dt * 6) {
        const p = this.chainPts[Math.floor(Math.random() * this.chainPts.length)];
        if (p.y < 0.5) this.g.naval.fx.emit('splash', p.x, 0.1, p.z, 6, { vy: 3, spread: 0.6 });
      }
    }
  }

  // ======================================================================== guarnição
  /** postos de guarda: bairro do castelo (entre a bacia e a fortaleza) e pátio da fortaleza */
  private findPosts() {
    const g = this.g, H = FALCON.harbor, F = FALCON.fortress;
    const nav = g.nav;
    // bairro do castelo: do lado nordeste da bacia (mesma margem da fortaleza)
    for (const [dx, dz] of [[38, -40], [56, -30], [30, -62], [62, -58], [46, -82], [74, -84]]) {
      const q = nav.nearestFree(H.x + dx, H.z + dz, 10);
      if (q) this.posts.city.push(new THREE.Vector3(q.x, g.world.heightAt(q.x, q.y), q.y));
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const q = nav.nearestFree(F.x + Math.sin(a) * 11, F.z + Math.cos(a) * 11, 8);
      if (q) this.posts.keep.push(new THREE.Vector3(q.x, g.world.heightAt(q.x, q.y), q.y));
    }
  }

  /** caixas das torres para os impactos de bala (gancho `buildings` do mundo naval) */
  buildingBoxes(out: { target: Target; minX: number; maxX: number; minZ: number; maxZ: number; top: number }[]) {
    for (const t of this.towers) {
      if (!t.alive) continue;
      const r = t.radius;
      out.push({ target: t, minX: t.x - r, maxX: t.x + r, minZ: t.z - r, maxZ: t.z + r, top: t.y + t.top * 0.95 });
    }
  }
}
