import * as THREE from 'three';
import type { Store } from '../buildings/Store';
import type { Deposit, DepositSystem } from '../resources/Deposits';
import type { Particles } from '../fx/Particles';
import type { Economy } from '../game/Economy';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import type { TreeRef, VegetationSystem } from '../vegetation/VegetationSystem';
import { FallingTree } from '../resources/FallingTree';
import { EquipmentMaterials, lumpGeometry } from './Equipment';
import { patchMaterial } from '../render/Materials';

/** Itens soltos no chão (minério extraído aguardando ser recolhido). */
export class GroundItems {
  readonly group = new THREE.Group();
  private geo = [lumpGeometry(1), lumpGeometry(2), lumpGeometry(3)];
  readonly mats: Record<'gold' | 'iron' | 'clay' | 'aeralite' | 'sulfur', THREE.MeshStandardMaterial>;
  constructor() {
    const mk = (o: THREE.MeshStandardMaterialParameters) => patchMaterial(new THREE.MeshStandardMaterial(o), {}) as THREE.MeshStandardMaterial;
    this.mats = {
      gold: mk({ color: 0x9a8a62, roughness: 0.55, metalness: 0.4, emissive: 0x2a1e05, emissiveIntensity: 0.25 }),
      iron: mk({ color: 0x5c463a, roughness: 0.75, metalness: 0.25 }),
      clay: mk({ color: 0x83563a, roughness: 0.6 }),
      aeralite: mk({ color: 0xa9b8ae, roughness: 0.3, metalness: 0.7 }),
      sulfur: mk({ color: 0xc9b23a, roughness: 0.7 }),
    };
  }
  lump(kind: 'gold' | 'iron' | 'clay' | 'aeralite' | 'sulfur', scale = 1): THREE.Mesh {
    const m = new THREE.Mesh(this.geo[Math.floor(Math.random() * 3)], this.mats[kind]);
    m.scale.setScalar(scale * (0.8 + Math.random() * 0.5));
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    m.castShadow = true;
    return m;
  }
}

/**
 * Acesso compartilhado dos trabalhadores ao mundo: árvores, depósitos, castelo, partículas
 * e economia. Também gerencia reservas para distribuir os trabalhadores.
 */
export class WorkContext {
  readonly fallen = new Map<number, FallingTree>();
  private claimedTrees = new Map<number, number>();
  readonly items = new GroundItems();
  readonly group = new THREE.Group();
  private fallMats: { bark: THREE.Material; foliage: THREE.Material; barkPlain: THREE.Material };

  constructor(
    readonly world: WorldMap,
    readonly nav: NavGrid,
    readonly veg: VegetationSystem,
    readonly castle: Store,
    readonly deposits: DepositSystem,
    readonly fx: Particles,
    public economy: Economy,
    readonly eq: EquipmentMaterials,
  ) {
    const tm = veg.treeMaterials;
    const fol = tm.foliage.clone();
    fol.transparent = true;
    this.fallMats = { bark: tm.bark, foliage: fol, barkPlain: eq.bark };
    this.group.add(this.items.group);
  }

  /**
   * Malhas descartáveis com os materiais da árvore em derrubada (tronco, copa translúcida, toras):
   * desenhadas uma vez no pré-aquecimento para que a primeira árvore derrubada não compile
   * sombreadores no meio do jogo.
   */
  warmupMeshes(): THREE.Mesh[] {
    const ref = this.veg.trees.values().next().value as TreeRef | undefined;
    const out: THREE.Mesh[] = [new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1, 8), this.fallMats.barkPlain)];
    if (ref) out.push(new THREE.Mesh(ref.lod0.bark, this.fallMats.bark), new THREE.Mesh(ref.lod0.foliage, this.fallMats.foliage));
    for (const m of out) m.castShadow = m.receiveShadow = true;
    return out;
  }

  /** Árvore livre mais conveniente (perto do castelo e do trabalhador). */
  findTree(from: THREE.Vector3, workerId: number, near = false): TreeRef | null {
    const drop = this.castle.dropFor('wood').stand;
    let best: TreeRef | null = null;
    let bestScore = 1e9;
    for (const ref of this.veg.trees.values()) {
      if (this.claimedTrees.has(ref.resourceId) || ref.species === 'spruceSapling' || ref.height < 6) continue;
      const p = new THREE.Vector3().setFromMatrixPosition(ref.matrix);
      const dDrop = p.distanceTo(drop);
      const dFrom = p.distanceTo(from);
      // designação por toque: árvores próximas da anterior; contínuo: perto do armazém
      if (near ? dFrom > 45 : dDrop > 120) continue;
      const score = near ? dFrom + dDrop * 0.05 : dDrop + dFrom * 0.5;
      if (score < bestScore && this.world.slopeAt(p.x, p.z) < 0.5) {
        best = ref;
        bestScore = score;
      }
    }
    if (best) this.claimedTrees.set(best.resourceId, workerId);
    return best;
  }

  releaseTree(id: number) {
    this.claimedTrees.delete(id);
  }

  /** Cria (ou obtém) o objeto de árvore em derrubada, substituindo a instância. */
  falling(ref: TreeRef): FallingTree {
    let f = this.fallen.get(ref.resourceId);
    if (!f) {
      f = new FallingTree(ref, this.fallMats, this.world, this.fx);
      ref.layer.hide(ref.instance);
      this.group.add(f.group);
      this.fallen.set(ref.resourceId, f);
      f.onFelled = () => {
        // libera o tronco na navegação
        const p = new THREE.Vector3().setFromMatrixPosition(ref.matrix);
        this.nav.disc(p.x, p.z, 0.6, -1);
      };
    }
    return f;
  }

  /** quem usa este contexto: o reino só procura minas próprias; a tribo, as do seu território */
  owner: 'kingdom' | 'tribe' | 'wind' | 'areia' | 'falcao' = 'kingdom';
  findDeposit(kind: 'gold' | 'iron' | 'clay' | 'aeralite' | 'sulfur', from: THREE.Vector3): Deposit | null {
    let best: Deposit | null = null;
    let bd = 1e9;
    for (const d of this.deposits.deposits) {
      if (d.kind !== kind || d.depleted || !d.freeSlot() || d.owner !== this.owner || d.hidden) continue;
      const dist = d.center.distanceTo(from) + d.center.distanceTo(this.castle.yardCenter) * 0.5;
      if (dist < bd) {
        bd = dist;
        best = d;
      }
    }
    return best;
  }

  update(dt: number) {
    for (const f of this.fallen.values()) f.update(dt);
  }
}
