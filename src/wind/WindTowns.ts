/**
 * País do Vento — montagem física dos assentamentos: edifícios e muralhas instanciados por modelo
 * (`InstancedLayer` com 3 LODs e streaming por setores), colisores simples (prismas da ficha dos
 * módulos), passarelas e escadas como pisos (`WorldMap.platforms`), folhas dos portões móveis,
 * cais e peças procedurais (poço/cisterna, depósito de minério) com o mesmo material do kit.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import { ChunkGrid, InstancedLayer } from '../render/InstancedLayer';
import { WindKit, type KitId } from './WindKit';
import { windPlan, worldRects, WIND_QUAY, type Placement, type TownPlan } from './WindPlan';

/** Distâncias dos LODs (m) por porte do modelo. */
const LOD_DIST: Record<string, [number, number]> = {
  big: [70, 190],
  mid: [55, 150],
  small: [40, 110],
};
const SIZE: Record<string, keyof typeof LOD_DIST> = {
  palacio: 'big',
  portao: 'big',
  casa_torre: 'big',
  torre: 'mid',
  muralha_reta: 'mid',
  muralha_canto: 'mid',
  muralha_escada: 'mid',
  estabulo: 'mid',
  cais: 'mid',
};

interface GateState {
  name: string;
  group: THREE.Group;
  leaves: { piv: THREE.Object3D; base: THREE.Quaternion; sign: number }[];
  x: number;
  z: number;
  yaw: number;
  open: number;
  target: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const Y = new THREE.Vector3(0, 1, 0);

export class WindTowns {
  readonly group = new THREE.Group();
  readonly layers: InstancedLayer[] = [];
  readonly plan: TownPlan;
  readonly gates: GateState[] = [];
  /** colocações com altura resolvida */
  readonly placed: (Placement & { y: number })[] = [];

  constructor(
    readonly kit: WindKit,
    private world: WorldMap,
    private grid: ChunkGrid,
    private nav: NavGrid,
  ) {
    this.group.name = 'pais-do-vento';
    this.plan = windPlan();
  }

  build() {
    const byId = new Map<string, (Placement & { y: number })[]>();
    for (const p of this.plan.placements) {
      const y = p.y ?? this.world.heightAt(p.x, p.z);
      const q = { ...p, y };
      this.placed.push(q);
      if (!byId.has(p.id)) byId.set(p.id, []);
      byId.get(p.id)!.push(q);
    }
    // cais: módulos de 6 m saindo da margem (+Z do modelo = água)
    const quay: (Placement & { y: number })[] = [];
    for (let i = 0; i < WIND_QUAY.modules; i++) quay.push({ id: 'cais', x: WIND_QUAY.x, z: WIND_QUAY.z + i * 6, yaw: 0, y: WIND_QUAY.y, town: 'porto' });
    byId.set('cais', quay);

    for (const [id, list] of byId) {
      const lods = id.startsWith('proc:') ? this.procLods(id) : this.kitLods(id);
      const layer = new InstancedLayer(`pv.${id}`, lods, this.grid, { castShadow: true, receiveShadow: true, shadowLods: 2 });
      for (const p of list) {
        _q.setFromAxisAngle(Y, p.yaw);
        _p.set(p.x, p.y, p.z);
        layer.add(_m.compose(_p, _q, _s));
      }
      layer.finalize();
      this.layers.push(layer);
      this.group.add(layer.group);
    }

    // colisores: prismas simples (o volume interno) + tudo o que a malha visível ocupa na altura do corpo
    for (const p of this.placed) for (const r of worldRects(p)) this.nav.orect(r.cx, r.cz, r.hw, r.hd, r.yaw, 1);
    this.meshCollision(byId);
    // passarelas e escadas
    for (const w of this.plan.walks) this.world.platforms.push({ ...w, owner: 'pv' });
    // cais: piso do tabuleiro (convés do módulo a +1,4 m), da terra à ponta
    {
      const y = WIND_QUAY.y + 1.4;
      this.world.platforms.push({ ax: WIND_QUAY.x, az: WIND_QUAY.z - 0.6, bx: WIND_QUAY.x, bz: WIND_QUAY.z + WIND_QUAY.modules * 6, ha: y, hb: y, hw: 1.45, owner: 'pv' });
    }
    // portões (as folhas abertas também ocupam espaço: colisão na posição aberta)
    for (const g of this.plan.gates) this.addGate(g.x, g.y, g.z, g.yaw, g.name);
    {
      const set = new Set<number>();
      for (const gt of this.gates) {
        gt.group.updateMatrixWorld(true);
        for (const l of gt.leaves)
          l.piv.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            const pts = bodyBandPoints(mesh.geometry, mesh.matrixWorld, 0.25, (x, z) => this.world.groundAt(x, z));
            for (let i = 0; i < pts.length; i += 2) blockAround(this.nav, set, pts[i], pts[i + 1]);
          });
      }
      this.nav.cells(set, 1);
    }
  }

  /**
   * Colisão = malha visível: pontos da superfície (passo 0,25 m) entre 0,12 e 1,95 m acima do chão
   * bloqueiam as células da grade a até 0,5 m (degraus, estacas, bases de estandartes, escadas,
   * molduras, folhas abertas dos portões). Nada do assentamento é atravessável.
   */
  private meshCollision(byId: Map<string, (Placement & { y: number })[]>) {
    const set = new Set<number>();
    const add = (geo: THREE.BufferGeometry, m: THREE.Matrix4) => {
      const pts = bodyBandPoints(geo, m, 0.25, (x, z) => this.world.groundAt(x, z));
      for (let i = 0; i < pts.length; i += 2) {
        const x = pts[i], z = pts[i + 1];
        blockAround(this.nav, set, x, z);
      }
    };
    for (const [id, list] of byId) {
      if (id === 'cais') continue; // piso (plataforma); bordas do cais tratadas pela água
      const geo = id.startsWith('proc:') ? this.procLods(id)[0].parts[0].geometry : this.kit.get(id).parts.find((p) => p.pivot === null)!.lods[0];
      for (const p of list) {
        _q.setFromAxisAngle(Y, p.yaw);
        add(geo, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), _q, _s));
      }
    }
    this.nav.cells(set, 1);
    this.meshBlocked = set.size;
  }
  meshBlocked = 0;

  /** LODs de um modelo do kit (parte estática). */
  private kitLods(id: string) {
    const m = this.kit.get(id);
    const stat = m.parts.find((p) => p.pivot === null)!;
    const [d0, d1] = LOD_DIST[SIZE[id] ?? 'small'];
    const dist = [d0, d1, 1e9];
    return stat.lods.map((g, i) => ({ parts: [{ geometry: g, material: m.material, depthMaterial: m.depth }], maxDistance: dist[Math.min(i, 2)] }));
  }

  /** Portão: folhas móveis em pivôs (dobradiças); parte estática já está na camada. */
  private addGate(x: number, y: number, z: number, yaw: number, name: string) {
    const m = this.kit.get('portao');
    const group = new THREE.Group();
    group.name = 'pv.portao.' + name;
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    const leaves: GateState['leaves'] = [];
    for (const p of m.parts) {
      if (!p.pivot) continue;
      const piv = new THREE.Group();
      p.pivot.decompose(piv.position, piv.quaternion, piv.scale);
      const mesh = new THREE.Mesh(p.lods[0], m.material);
      mesh.customDepthMaterial = m.depth;
      mesh.castShadow = mesh.receiveShadow = true;
      piv.add(mesh);
      group.add(piv);
      // folha esquerda (dobradiça em X < 0) abre para dentro girando +Y; a direita, −Y
      leaves.push({ piv, base: piv.quaternion.clone(), sign: piv.position.x < 0 ? 1 : -1 });
    }
    this.group.add(group);
    this.gates.push({ name, group, leaves, x, z, yaw, open: 1, target: 1 });
    this.applyGate(this.gates[this.gates.length - 1]);
  }

  private applyGate(g: GateState) {
    const a = g.open * 1.75;
    for (const l of g.leaves) l.piv.quaternion.setFromAxisAngle(Y, a * l.sign).multiply(l.base);
  }

  /** Abre/fecha um portão (fechado bloqueia a passagem na navegação). */
  setGate(i: number, open: boolean) {
    const g = this.gates[i];
    const t = open ? 1 : 0;
    if (g.target === t) return;
    g.target = t;
    this.nav.orect(g.x, g.z, 2.0, 0.6, g.yaw, open ? -1 : 1);
  }

  update(dt: number) {
    for (const g of this.gates) {
      if (g.open === g.target) continue;
      const s = dt * 0.35;
      g.open = g.target > g.open ? Math.min(g.target, g.open + s) : Math.max(g.target, g.open - s);
      this.applyGate(g);
    }
  }

  // ------------------------------------------------------------------ peças procedurais
  private procCache = new Map<string, THREE.BufferGeometry>();

  private procLods(id: string) {
    const k: KitId = 'arch';
    const g = this.procGeo(id);
    const mat = this.kit.shared.get(k)!;
    return [
      { parts: [{ geometry: g, material: mat.m, depthMaterial: mat.depth }], maxDistance: 140 },
    ];
  }

  /** Converte uma geometria do three para os atributos do kit (camada, rugosidade, cor). */
  private dress(g: THREE.BufferGeometry, layer: string, rough: number, color: number, uvScale = 1): THREE.BufferGeometry {
    const geo = g.index ? g.toNonIndexed() : g;
    const n = geo.getAttribute('position').count;
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const aUv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      aUv[i * 2] = uv.getX(i) * uvScale;
      aUv[i * 2 + 1] = uv.getY(i) * uvScale;
    }
    const L = this.kit.layer('arch', layer);
    const c = new THREE.Color(color);
    const aMat = new Uint8Array(n * 4), aCol = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      aMat.set([L, Math.round(rough * 255), 0, 0], i * 4);
      aCol.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 0], i * 4);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', geo.getAttribute('position'));
    out.setAttribute('normal', geo.getAttribute('normal'));
    out.setAttribute('aUv', new THREE.BufferAttribute(aUv, 2));
    out.setAttribute('aMat', new THREE.BufferAttribute(aMat, 4, true));
    out.setAttribute('aCol', new THREE.BufferAttribute(aCol, 4, true));
    return out;
  }

  private procGeo(id: string): THREE.BufferGeometry {
    const hit = this.procCache.get(id);
    if (hit) return hit;
    const parts: THREE.BufferGeometry[] = [];
    const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => {
      g.rotateY(ry);
      g.translate(x, y, z);
      return g;
    };
    if (id === 'proc:poco') {
      // cisterna/poço: anel de pedra argamassada, espelho d'água escuro, cavaletes e sarilho
      const ring = new THREE.CylinderGeometry(1.15, 1.25, 0.85, 24, 1, false);
      parts.push(this.dress(at(ring, 0, 0.42, 0), 't_stone', 0.9, 0xd8cbb4, 2));
      const lip = new THREE.RingGeometry(0.92, 1.28, 24, 1);
      lip.rotateX(-Math.PI / 2);
      parts.push(this.dress(at(lip, 0, 0.87, 0), 't_mortar', 0.85, 0xe2d6c0, 1));
      const water = new THREE.CircleGeometry(0.92, 24);
      water.rotateX(-Math.PI / 2);
      parts.push(this.dress(at(water, 0, 0.865, 0), 't_shadow', 0.12, 0x3a4a48, 1));
      for (const sx of [-1, 1]) parts.push(this.dress(at(new THREE.BoxGeometry(0.14, 1.9, 0.14), sx * 1.05, 0.95, 0), 't_wood', 0.8, 0xb59a78, 0.5));
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.09, 0.09, 2.3, 10).rotateZ(Math.PI / 2), 0, 1.75, 0), 't_wood', 0.8, 0x9c8264, 0.5));
      // telhadinho de duas águas (lona teal do País do Vento)
      for (const sz of [-1, 1]) {
        const roof = new THREE.BoxGeometry(2.6, 0.05, 0.95);
        roof.rotateX(sz * 0.55);
        parts.push(this.dress(at(roof, 0, 2.15, sz * 0.4), 't_teal', 0.8, 0xffffff, 1));
      }
    } else if (id === 'proc:minerio') {
      // depósito de minério da mina: estrado de tábuas, caixotes e monte de minério
      parts.push(this.dress(at(new THREE.BoxGeometry(2.6, 0.18, 2.0), 0, 0.09, 0), 't_wood', 0.85, 0xc4aa86, 1));
      parts.push(this.dress(at(new THREE.BoxGeometry(0.75, 0.6, 0.75), -0.8, 0.48, -0.5, 0.2), 't_wood_light', 0.8, 0xffffff, 0.6));
      parts.push(this.dress(at(new THREE.BoxGeometry(0.75, 0.6, 0.75), -0.75, 1.08, -0.45, -0.15), 't_wood_light', 0.8, 0xe8dcc8, 0.6));
      parts.push(this.dress(at(new THREE.BoxGeometry(0.7, 0.55, 0.7), -0.8, 0.46, 0.35, 0.5), 't_wood', 0.8, 0xffffff, 0.6));
      const pile = new THREE.DodecahedronGeometry(0.7, 1);
      pile.scale(1.15, 0.55, 1);
      const pos = pile.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        pos.setY(i, Math.max(0, y) + Math.sin(i * 12.9898) * 0.04);
      }
      pile.computeVertexNormals();
      parts.push(this.dress(at(pile, 0.55, 0.18, 0.1), 't_stone', 0.95, 0x8a8078, 1.5));
    }
    const g = mergeGeometries(parts)!;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    this.procCache.set(id, g);
    return g;
  }
}

/**
 * Pontos (x, z) da superfície de `geo` (transformada por `m`) entre 0,12 e 1,95 m acima do chão
 * local — a faixa ocupada por um corpo humano.
 */
export function bodyBandPoints(geo: THREE.BufferGeometry, m: THREE.Matrix4, step: number, ground: (x: number, z: number) => number): number[] {
  const pos = geo.getAttribute('position');
  const idx = geo.index;
  const n = idx ? idx.count : pos.count;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3();
  const out: number[] = [];
  const get = (i: number, o: THREE.Vector3) => o.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m);
  for (let t = 0; t + 2 < n; t += 3) {
    get(t, A);
    get(t + 1, B);
    get(t + 2, C);
    const gy = ground((A.x + B.x + C.x) / 3, (A.z + B.z + C.z) / 3);
    if (Math.max(A.y, B.y, C.y) < gy - 0.5 || Math.min(A.y, B.y, C.y) > gy + 2.6) continue;
    const nu = Math.max(4, Math.ceil(A.distanceTo(B) / step)), nv = Math.max(4, Math.ceil(A.distanceTo(C) / step));
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv;
        if (u + v > 1.0001) continue;
        P.copy(A).addScaledVector(B.clone().sub(A), u).addScaledVector(C.clone().sub(A), v);
        const h = P.y - ground(P.x, P.z);
        if (h >= 0.06 && h <= 2.0) out.push(P.x, P.z);
      }
  }
  return out;
}

/**
 * Células da grade bloqueadas por um ponto de malha: a que contém o ponto e as vizinhas cujo centro
 * está a até 0,75 m (meia célula + raio do corpo) — andando por células livres, nenhum corpo toca a malha.
 */
export function blockAround(nav: NavGrid, set: Set<number>, x: number, z: number) {
  set.add(nav.idx(x, z));
  const rx = Math.round(x), rz = Math.round(z);
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const lx = rx + dx, lz = rz + dz;
      if (Math.hypot(lx - x, lz - z) <= 0.75) set.add(nav.idx(lx, lz));
    }
}
