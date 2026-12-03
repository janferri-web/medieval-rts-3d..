import * as THREE from 'three';
import { TRIBE, TRIBE_LAYOUT, TribeBuildingId } from '../world/MapConfig';
import { tribeKit } from './BarbarianModels';
import { makeBuildingMaterials, BUILD_DEPTH } from '../buildings/BuildingModels';
import type { CastleTextures } from '../buildings/Castle';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import type { Store, DropPoint } from '../buildings/Store';
import type { ResourceType } from '../game/Economy';

export interface TribeBuilding {
  id: TribeBuildingId;
  pos: THREE.Vector3;
  yaw: number;
  group: THREE.Group;
  points: Record<string, THREE.Vector3>;
  smoke: THREE.Vector3[];
}

type Fx = { emit: (k: 'fire' | 'darkSmoke' | 'dust' | 'smoke', x: number, y: number, z: number, n: number, o?: { spread?: number; size?: number; vy?: number }) => void };

/**
 * Aldeia da tribo de Tharok na clareira da floresta: edifícios procedurais (salão, casas, forja,
 * campo de treino, torres, fogueiras, lavouras), bloqueio na navegação, pontos de uso pela IA
 * (portas, bancos das fogueiras, bonecos de treino, fileiras das lavouras) e fumaça/fogo.
 */
export class TribeVillage {
  readonly group = new THREE.Group();
  readonly buildings: TribeBuilding[] = [];
  readonly center = new THREE.Vector3(TRIBE.x, 0, TRIBE.z);
  readonly store: TribeStore;

  constructor(world: WorldMap, nav: NavGrid, tex: CastleTextures) {
    this.group.name = 'tribo.aldeia';
    this.center.y = world.heightAt(TRIBE.x, TRIBE.z);
    const cut = { value: 1e6 };
    TRIBE_LAYOUT.forEach((L, i) => {
      const x = TRIBE.x + L.dx, z = TRIBE.z + L.dz;
      // altura: média do terreno sob a planta (o gerador já nivelou os patamares)
      let y = 0, n = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        y += world.heightAt(x + a * L.w * 0.3, z + b * L.d * 0.3);
        n++;
      }
      y /= n;
      if (L.id === 'tribeField' || L.id === 'tribeTraining') y = world.heightAt(x, z) - 0.05;
      const kit = tribeKit(L.id, L.w, L.d, 900 + i * 31);
      const mats = makeBuildingMaterials(tex, cut, y);
      const g = kit.build(mats, L.id !== 'tribeField', BUILD_DEPTH.get(cut));
      g.position.set(x, y, z);
      g.rotation.y = L.yaw;
      g.name = 'tribo.' + L.id;
      g.updateMatrixWorld(true);
      this.group.add(g);
      const c = Math.cos(L.yaw), s = Math.sin(L.yaw);
      const toW = (p: THREE.Vector3) => new THREE.Vector3(x + p.x * c + p.z * s, y + p.y, z - p.x * s + p.z * c);
      const pts: Record<string, THREE.Vector3> = {};
      for (const [k, p] of Object.entries(kit.points)) pts[k] = toW(p);
      for (const [cx, cz, hw, hd] of kit.blocks) {
        const w = toW(new THREE.Vector3(cx, 0, cz));
        nav.orect(w.x, w.z, hw, hd, L.yaw, 1);
      }
      this.buildings.push({ id: L.id, pos: new THREE.Vector3(x, y, z), yaw: L.yaw, group: g, points: pts, smoke: kit.smoke.map(toW) });
    });
    const hall = this.hall;
    this.store = new TribeStore(hall.points.drop ?? hall.points.door, hall.yaw, this.group);
  }

  get hall() {
    return this.buildings.find((b) => b.id === 'tribeHall')!;
  }
  all(id: TribeBuildingId) {
    return this.buildings.filter((b) => b.id === id);
  }

  /** dentro do território da tribo */
  inTerritory(x: number, z: number, r = TRIBE.territory) {
    return Math.hypot(x - TRIBE.x, z - TRIBE.z) < r;
  }

  update(dt: number, fx: Fx) {
    for (const b of this.buildings) {
      for (const s of b.smoke) {
        const fire = b.id === 'tribeFire';
        if (Math.random() < dt * (fire ? 14 : 1.4)) fx.emit(fire ? 'fire' : 'smoke', s.x + (Math.random() - 0.5) * 0.4, s.y + (fire ? 0.1 : 0), s.z + (Math.random() - 0.5) * 0.4, 1, fire ? { spread: 0.3, size: 0.55, vy: 0.6 } : { spread: 0.2, size: 0.9, vy: 0.8 });
        if (fire && Math.random() < dt * 2.5) fx.emit('smoke', s.x, s.y + 1.2, s.z, 1, { spread: 0.3, size: 1.1, vy: 1.0 });
      }
      if (b.id === 'tribeSmithy' && Math.random() < dt * 6) {
        const f = b.points.forge;
        if (f) fx.emit('fire', f.x, f.y + 0.1, f.z, 1, { spread: 0.25, size: 0.45, vy: 0.4 });
      }
    }
  }
}

/**
 * Armazém da tribo: pilhas visíveis ao lado do salão (toras, minério, argila, sacos de comida)
 * que crescem com as entregas físicas dos trabalhadores e com o saque das incursões.
 */
export class TribeStore implements Store {
  readonly stock: Record<string, number> = { wood: 0, gold: 0, iron: 0, clay: 0, barley: 0, aeralite: 0 };
  readonly yardCenter: THREE.Vector3;
  readonly gate: THREE.Vector3;
  private piles = new Map<string, { base: THREE.Vector3; meshes: THREE.Mesh[] }>();
  private drops = new Map<string, DropPoint>();

  constructor(drop: THREE.Vector3, yaw: number, parent: THREE.Group) {
    this.yardCenter = drop.clone();
    this.gate = drop.clone().add(new THREE.Vector3(Math.sin(yaw) * 3, 0, Math.cos(yaw) * 3));
    const kinds = ['wood', 'gold', 'iron', 'clay', 'barley'];
    const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const mats: Record<string, THREE.MeshStandardMaterial> = {
      wood: new THREE.MeshStandardMaterial({ color: 0x6b5238, roughness: 0.9 }),
      gold: new THREE.MeshStandardMaterial({ color: 0x9a8a62, roughness: 0.55, metalness: 0.4 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x5c463a, roughness: 0.75, metalness: 0.25 }),
      clay: new THREE.MeshStandardMaterial({ color: 0x83563a, roughness: 0.6 }),
      barley: new THREE.MeshStandardMaterial({ color: 0xb9a070, roughness: 0.95 }),
    };
    kinds.forEach((k, i) => {
      const base = drop.clone().addScaledVector(side, (i - 2) * 1.8);
      const meshes: THREE.Mesh[] = [];
      for (let j = 0; j < 8; j++) {
        const geo = k === 'wood' ? new THREE.CylinderGeometry(0.13, 0.14, 1.3, 7).rotateZ(Math.PI / 2) : k === 'barley' ? new THREE.SphereGeometry(0.28, 8, 6).scale(1, 1.2, 0.85) : new THREE.DodecahedronGeometry(0.2, 0);
        const m = new THREE.Mesh(geo, mats[k]);
        const row = Math.floor(j / 3), col = j % 3;
        m.position.set(base.x + (col - 1) * 0.34 * side.x, base.y + 0.14 + row * 0.24, base.z + (col - 1) * 0.34 * side.z);
        m.rotation.y = yaw + (k === 'wood' ? Math.PI / 2 : j);
        m.visible = false;
        m.castShadow = true;
        parent.add(m);
        meshes.push(m);
      }
      this.piles.set(k, { base, meshes });
      this.drops.set(k, { stand: base.clone().add(new THREE.Vector3(Math.sin(yaw) * 1.2, 0, Math.cos(yaw) * 1.2)), facing: yaw + Math.PI, pile: base });
    });
  }

  dropFor(r: ResourceType): DropPoint {
    return this.drops.get(r === 'wood' || r === 'gold' || r === 'iron' || r === 'clay' ? r : 'barley')!;
  }
  addStock(r: ResourceType, amount: number) {
    const k = this.stock[r] !== undefined ? r : 'barley';
    this.stock[k] += amount;
    this.refresh(k);
  }
  removeStock(r: ResourceType, amount: number) {
    const k = this.stock[r] !== undefined ? r : 'barley';
    this.stock[k] = Math.max(0, this.stock[k] - amount);
    this.refresh(k);
  }
  private refresh(k: string) {
    const p = this.piles.get(k);
    if (!p) return;
    const n = Math.min(p.meshes.length, Math.ceil(this.stock[k] / 12));
    p.meshes.forEach((m, i) => (m.visible = i < n));
  }
  /** economia "de bolso" usada pelo contexto de trabalho da tribo */
  readonly economy = { deposit: (_r: ResourceType, _n: number) => {} };
}
