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
  /** estátuas assadas (malha dos guerreiros posada): [perto, longe] por nome */
  statues = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();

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
    this.addBanners();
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
    const mat = this.kit.shared.get(k)!;
    const lod = (g: THREE.BufferGeometry, maxDistance: number) => ({ parts: [{ geometry: g, material: mat.m, depthMaterial: mat.depth }], maxDistance });
    // estátuas: malha detalhada de perto, simplificada de longe (monumentos visíveis de toda a cidade)
    if (id === 'proc:chafariz' || id === 'proc:estatua') return [lod(this.procGeo(id, 0), 70), lod(this.procGeo(id, 1), 900)];
    const near = id === 'proc:poco' || id === 'proc:minerio';
    return [lod(this.procGeo(id), near ? 140 : 900)];
  }

  /** Converte uma geometria do three para os atributos do kit (camada, rugosidade, cor). */
  private dress(g: THREE.BufferGeometry, layer: string, rough: number, color: number, uvScale = 1, metal = 0): THREE.BufferGeometry {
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
      aMat.set([L, Math.round(rough * 255), Math.round(metal * 255), 0], i * 4);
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

  private procGeo(id: string, lod = 0): THREE.BufferGeometry {
    const ck = id + '#' + lod;
    const hit = this.procCache.get(ck);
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
    } else if (id.startsWith('proc:') && this.imperial(id, lod, parts, at)) {
      // peças imperiais da capital (praça, chafariz, estátuas, colunas, canteiros, estandartes)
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
    this.procCache.set(ck, g);
    return g;
  }

  // ------------------------------------------------------------------ capital imperial
  /**
   * Peças imperiais (todas com o material do kit): pavimento de lajes com bordas e rosácea de
   * terracota, chafariz octogonal de duas bacias com o imperador em bronze, pedestais com
   * guardiões de mármore e placa do brasão, colunas triunfais com o sol dourado, canteiros das
   * palmeiras-imperiais e estandartes pendentes (bandeira do brasão, haste dourada, rabo de andorinha).
   */
  private imperial(id: string, lod: number, parts: THREE.BufferGeometry[], at: (g: THREE.BufferGeometry, x: number, y: number, z: number, ry?: number) => THREE.BufferGeometry): boolean {
    const GOLD = 0xe0b45e, CREAM = 0xf3ede0, STONE = 0xe8dfcc;
    const flip = (g: THREE.BufferGeometry) => {
      const ng = g.index ? g.toNonIndexed() : g;
      const pos = ng.getAttribute('position') as THREE.BufferAttribute, uv = ng.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 3) {
        for (const a of [pos, uv]) {
          const t = [] as number[];
          for (let j = 0; j < a.itemSize; j++) t.push(a.getComponent(i, j));
          for (let j = 0; j < a.itemSize; j++) a.setComponent(i, j, a.getComponent(i + 2, j));
          for (let j = 0; j < a.itemSize; j++) a.setComponent(i + 2, j, t[j]);
        }
      }
      ng.computeVertexNormals();
      return ng;
    };
    const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
    /** recorte da bandeira do brasão: u0..u1 × v0..v1 */
    const crop = (g: THREE.BufferGeometry, u0: number, u1: number, v0: number, v1: number) => {
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
      return g;
    };
    /** lajes: campo em xadrez diagonal de dois tons, borda de terracota, furo circular opcional */
    const paving = (w: number, d: number, hole: number) => {
      const base = flat(new THREE.PlaneGeometry(w, d));
      parts.push(this.dress(at(base, 0, 0.03, 0), 't_mortar', 0.95, 0xbcae96, w / 3));
      const b = 0.55;
      for (const [cx, cz, bw, bd] of [[0, -d / 2 + b / 2, w, b], [0, d / 2 - b / 2, w, b], [-w / 2 + b / 2, 0, b, d - 2 * b], [w / 2 - b / 2, 0, b, d - 2 * b]] as const)
        parts.push(this.dress(at(new THREE.BoxGeometry(bw - 0.04, 0.06, bd - 0.04), cx, 0.06, cz), 't_stone', 0.9, 0xc8b394, 1));
      const t = 1.0;
      const nx = Math.floor((w - 2 * b) / t), nz = Math.floor((d - 2 * b) / t);
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const x = -((nx - 1) * t) / 2 + i * t, z = -((nz - 1) * t) / 2 + j * t;
          if (hole > 0 && Math.hypot(x, z) < hole + 0.5) continue;
          const dark = (i + j) % 2 === 0;
          const c = dark ? 0xdfd4c0 : 0xeee6d6;
          parts.push(this.dress(at(new THREE.BoxGeometry(t - 0.05, 0.06, t - 0.05), x, 0.06, z), 't_stone', 0.85, c, 0.5));
        }
      if (hole > 0) {
        // rosácea de terracota em volta do chafariz, com raios de pedra clara
        const ring = flat(new THREE.RingGeometry(hole, hole + 1.3, 32, 1));
        parts.push(this.dress(at(ring, 0, 0.085, 0), 't_stone', 0.9, 0xc8b394, 1));
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const ray = new THREE.BoxGeometry(0.12, 0.02, 1.3);
          ray.rotateY(a);
          parts.push(this.dress(at(ray, Math.sin(a) * (hole + 0.65), 0.095, Math.cos(a) * (hole + 0.65)), 't_stone', 0.8, CREAM, 0.3));
        }
      }
    };
    const statue = (name: string, y: number, layer: string, color: number, rough: number, metal: number) => {
      const st = this.statues.get(name);
      if (!st) return;
      parts.push(this.dress(at(st[Math.min(lod, 1)].clone(), 0, y, 0), layer, rough, color, 2.5, metal));
    };
    /** placa com o brasão (frente +Z) */
    const crest = (w: number, h: number, x: number, y: number, z: number) => {
      parts.push(this.dress(at(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.05), x, y, z - 0.01), 'branco', 0.4, GOLD, 1, 0.25));
      parts.push(this.dress(at(crop(new THREE.PlaneGeometry(w, h), 0.27, 0.73, 0.16, 0.84), x, y, z + 0.02), 'pv_bandeira', 0.7, 0xffffff, 1));
    };
    if (id === 'proc:praca') paving(12, 12, 3.3);
    else if (id === 'proc:patio') paving(23, 4.4, 0);
    else if (id === 'proc:chafariz') {
      // degrau octogonal, bacia larga, espelho d'água, coluna com bacia superior dourada e o imperador
      parts.push(this.dress(at(new THREE.CylinderGeometry(3.4, 3.45, 0.14, 8), 0, 0.07, 0, Math.PI / 8), 't_stone', 0.9, 0xc8b394, 2));
      parts.push(this.dress(at(new THREE.CylinderGeometry(3.05, 3.1, 0.62, 8, 1, true), 0, 0.45, 0, Math.PI / 8), 't_stone', 0.85, STONE, 2));
      parts.push(this.dress(at(flip(new THREE.CylinderGeometry(2.7, 2.7, 0.5, 8, 1, true)), 0, 0.51, 0, Math.PI / 8), 't_stone', 0.85, 0xc9bca4, 2));
      parts.push(this.dress(at(flat(new THREE.RingGeometry(2.68, 3.2, 8, 1, Math.PI / 8)), 0, 0.77, 0), 't_mortar', 0.8, CREAM, 1));
      parts.push(this.dress(at(new THREE.CylinderGeometry(3.2, 3.2, 0.1, 8, 1, true), 0, 0.72, 0, Math.PI / 8), 't_mortar', 0.8, CREAM, 1));
      parts.push(this.dress(at(flat(new THREE.CircleGeometry(2.7, 8, Math.PI / 8)), 0, 0.56, 0), 't_shadow', 0.06, 0x4f8c8a, 1, 0.1));
      // carrancas: quatro bicas douradas na borda (bocas de vento)
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        parts.push(this.dress(at(new THREE.SphereGeometry(0.16, 10, 8), Math.sin(a) * 0.95, 1.55, Math.cos(a) * 0.95), 'branco', 0.35, GOLD, 1, 0.25));
      }
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.95, 1.05, 0.9, 8), 0, 0.85, 0, Math.PI / 8), 't_mortar', 0.85, CREAM, 1.5));
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.5, 0.58, 1.1, 16), 0, 1.85, 0), 't_mortar', 0.8, CREAM, 1.5));
      parts.push(this.dress(at(new THREE.CylinderGeometry(1.55, 0.5, 0.38, 24, 1, true), 0, 2.55, 0), 't_stone', 0.8, STONE, 1.5));
      parts.push(this.dress(at(new THREE.TorusGeometry(1.55, 0.07, 6, 32).rotateX(Math.PI / 2), 0, 2.74, 0), 'branco', 0.35, GOLD, 1, 0.25));
      parts.push(this.dress(at(flat(new THREE.CircleGeometry(1.5, 24)), 0, 2.68, 0), 't_shadow', 0.06, 0x4f8c8a, 1, 0.1));
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.55, 0.62, 0.75, 8), 0, 3.05, 0, Math.PI / 8), 't_mortar', 0.85, CREAM, 1));
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.72, 0.72, 0.14, 8), 0, 3.49, 0, Math.PI / 8), 't_stone', 0.85, 0xc8b394, 1));
      statue('imperador', 3.56, 'branco', 0x8c6a40, 0.45, 0.3);
    } else if (id === 'proc:estatua') {
      // pedestal: soco, dado com a placa do brasão, cornija; guardião de mármore em cima
      parts.push(this.dress(at(new THREE.BoxGeometry(1.6, 0.3, 1.6), 0, 0.15, 0), 't_stone', 0.9, 0xcfc2aa, 1));
      parts.push(this.dress(at(new THREE.BoxGeometry(1.15, 1.5, 1.15), 0, 1.05, 0), 't_mortar', 0.85, CREAM, 1));
      parts.push(this.dress(at(new THREE.BoxGeometry(1.4, 0.18, 1.4), 0, 1.89, 0), 't_stone', 0.85, 0xc8b394, 1));
      parts.push(this.dress(at(new THREE.BoxGeometry(1.25, 0.12, 1.25), 0, 0.36, 0), 't_stone', 0.85, 0xc8b394, 1));
      crest(0.72, 0.5, 0, 1.12, 0.6);
      statue('guardiao', 1.98, 'branco', 0xe4ddcf, 0.55, 0);
    } else if (id === 'proc:coluna') {
      // coluna triunfal: soco, pedestal com o brasão, fuste com anéis dourados, capitel e sol dourado
      parts.push(this.dress(at(new THREE.BoxGeometry(1.7, 0.4, 1.7), 0, 0.2, 0), 't_stone', 0.9, 0xcfc2aa, 1));
      parts.push(this.dress(at(new THREE.BoxGeometry(1.25, 1.5, 1.25), 0, 1.15, 0), 't_mortar', 0.85, CREAM, 1));
      parts.push(this.dress(at(new THREE.BoxGeometry(1.45, 0.16, 1.45), 0, 1.98, 0), 't_stone', 0.85, 0xc8b394, 1));
      crest(0.8, 0.55, 0, 1.2, 0.635);
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.36, 0.43, 6.2, 20), 0, 5.16, 0), 't_mortar', 0.8, CREAM, 1.5));
      for (const y of [2.3, 5.2, 8.0]) parts.push(this.dress(at(new THREE.TorusGeometry(0.41, 0.05, 6, 24).rotateX(Math.PI / 2), 0, y, 0), 'branco', 0.35, GOLD, 1, 0.25));
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.62, 0.4, 0.4, 20), 0, 8.45, 0), 't_mortar', 0.8, CREAM, 1));
      parts.push(this.dress(at(new THREE.BoxGeometry(1.05, 0.18, 1.05), 0, 8.74, 0), 't_stone', 0.85, 0xc8b394, 1));
      // sol do brasão: disco dourado com raios
      const sun = new THREE.CylinderGeometry(0.6, 0.6, 0.12, 28).rotateX(Math.PI / 2);
      parts.push(this.dress(at(sun, 0, 9.55, 0), 'branco', 0.3, GOLD, 1, 0.25));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const ray = new THREE.ConeGeometry(0.09, 0.42, 6);
        ray.rotateZ(-a);
        parts.push(this.dress(at(ray, Math.sin(a) * 0.82, 9.55 + Math.cos(a) * 0.82, 0), 'branco', 0.3, GOLD, 1, 0.25));
      }
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.08, 0.12, 0.7, 8), 0, 9.05, 0), 'branco', 0.35, GOLD, 1, 0.25));
    } else if (id === 'proc:canteiro') {
      // canteiro octogonal da palmeira-imperial: guia de pedra, coroamento de terracota, terra escura
      parts.push(this.dress(at(new THREE.CylinderGeometry(1.25, 1.3, 0.45, 8, 1, true), 0, 0.22, 0, Math.PI / 8), 't_mortar', 0.85, CREAM, 1));
      parts.push(this.dress(at(flip(new THREE.CylinderGeometry(1.0, 1.0, 0.45, 8, 1, true)), 0, 0.22, 0, Math.PI / 8), 't_mortar', 0.85, 0xe2d8c4, 1));
      parts.push(this.dress(at(flat(new THREE.RingGeometry(0.98, 1.33, 8, 1, Math.PI / 8)), 0, 0.46, 0), 't_stone', 0.85, 0xc8b394, 1));
      parts.push(this.dress(at(flat(new THREE.CircleGeometry(1.0, 8, Math.PI / 8)), 0, 0.34, 0), 't_earth_dark', 0.95, 0x8a7258, 1));
    } else if (id === 'proc:pendao' || id === 'proc:pendao_t') {
      // estandarte pendente (frente +Z): haste dourada no topo, brasão em cima, campo teal, rabo de andorinha
      const W = id === 'proc:pendao' ? 1.5 : 1.25, H = id === 'proc:pendao' ? 3.8 : 3.0;
      const E = W * 1.05;
      const cloth = (y0: number, y1: number, tail: boolean, u: [number, number, number, number]) => {
        const cols = 6, rows = 6;
        const g = new THREE.PlaneGeometry(W, y1 - y0, cols, rows);
        const pos = g.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          let y = pos.getY(i) + (y0 + y1) / 2;
          if (tail && y < y0 + 1e-3) y = y0 + 0.5 * (1 - Math.abs((2 * x) / W));
          pos.setXYZ(i, x, y, 0.045 * Math.sin((x / W) * Math.PI * 3) + 0.06);
        }
        crop(g, u[0], u[1], u[2], u[3]);
        g.computeVertexNormals();
        return g;
      };
      parts.push(this.dress(cloth(H - E * 0.86, H - 0.08, false, [0.24, 0.76, 0.1, 0.9]), 'pv_bandeira', 0.8, 0xffffff, 1));
      parts.push(this.dress(cloth(0, H - E * 0.86, true, [0.06, 0.1, 0.4, 0.45]), 'pv_bandeira', 0.8, 0xffffff, 1));
      // franja dourada nas bordas
      for (const sx of [-1, 1]) parts.push(this.dress(at(new THREE.BoxGeometry(0.05, H - 0.1, 0.03), (sx * (W - 0.05)) / 2, H / 2 + 0.05, 0.1), 'branco', 0.35, GOLD, 1, 0.25));
      parts.push(this.dress(at(new THREE.CylinderGeometry(0.035, 0.035, W + 0.35, 8).rotateZ(Math.PI / 2), 0, H, 0.1), 'branco', 0.3, GOLD, 1, 0.25));
      for (const sx of [-1, 1]) parts.push(this.dress(at(new THREE.SphereGeometry(0.07, 8, 6), (sx * (W + 0.35)) / 2, H, 0.1), 'branco', 0.3, GOLD, 1, 0.25));
    } else return false;
    return true;
  }

  /**
   * Estandartes pendentes da capital: dois na fachada do palácio (ladeando o arco) e um em cada
   * torre do portão principal (por fora e por dentro), encostados à face medida na própria malha.
   */
  private addBanners() {
    const face = (id: string, lx: number, y0: number, y1: number, side: 1 | -1) => {
      const geo = this.kit.get(id).parts.find((p) => p.pivot === null)!.lods[0];
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      let best = side > 0 ? -1e9 : 1e9;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (Math.abs(x - lx) > 0.35 || y < y0 || y > y1) continue;
        best = side > 0 ? Math.max(best, z) : Math.min(best, z);
      }
      return Math.abs(best) < 1e8 ? best : null;
    };
    const add: Placement[] = [];
    for (const p of this.plan.placements) {
      if (p.town !== 'capital') continue;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const base = p.y ?? this.world.heightAt(p.x, p.z);
      const put = (id: string, lx: number, lz: number, y: number, yaw: number) => add.push({ id, x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, yaw: p.yaw + yaw, y: base + y, town: 'capital' });
      if (p.id === 'palacio') {
        for (const lx of [-4.1, 4.1]) {
          const z = face('palacio', lx, 1.8, 5.2, 1);
          if (z !== null) put('proc:pendao', lx, z + 0.02, 1.35, 0);
        }
      } else if (p.id === 'portao') {
        for (const lx of [-4.15, 4.15]) {
          const zf = face('portao', lx, 3, 6, 1), zb = face('portao', lx, 3, 6, -1);
          if (zf !== null) put('proc:pendao_t', lx, zf + 0.1, 3.0, 0);
          if (zb !== null) put('proc:pendao_t', lx, zb - 0.1, 3.0, Math.PI);
        }
      }
    }
    this.plan.placements.push(...add);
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
