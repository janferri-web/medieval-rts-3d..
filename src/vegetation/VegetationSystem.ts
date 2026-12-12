import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { MAP } from '../world/MapConfig';
import { RNG, hash2 } from '../utils/random';
import { ForestThinning } from './ForestThinning';
import { LEGACY_RESUME } from './LegacyForest';
import { IN_FALCON } from '../world/Region';
import { buildCerradoVegetation, CerradoCover, type NavBlocker } from './CerradoVegetation';
import { Simplex2 } from '../utils/noise';
import { smoothstep, saturate, lerp } from '../utils/math';
import { ChunkGrid, InstancedLayer } from '../render/InstancedLayer';
import { createGroundCoverMaterials, createRockMaterial, createTreeMaterials } from '../render/Materials';
import { SPECIES, SpeciesId } from './TreeGenerator';
import { CELL } from './GeometryBuilder';
import { crossTuft, fernRosette, flatPatch, logGeometry, rockGeometry, shrubDome } from './PlantGeometry';
import { buildAndesVegetation, CoverLayers } from './AndesVegetation';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function compose(x: number, y: number, z: number, yaw: number, tiltX: number, tiltZ: number, sx: number, sy: number, sz: number) {
  _e.set(tiltX, yaw, tiltZ, 'YXZ');
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return _m.compose(_p, _q, _s);
}

/**
 * Distribui e renderiza toda a vegetação, rochas e troncos caídos.
 * As árvores e rochas também são registradas como recursos no WorldMap.
 */
/** Referência de uma árvore instanciada (para derrubada). */
export interface TreeRef {
  resourceId: number;
  species: SpeciesId;
  layer: InstancedLayer;
  instance: number;
  matrix: THREE.Matrix4;
  color: THREE.Color;
  lod0: { bark: THREE.BufferGeometry; foliage: THREE.BufferGeometry };
  height: number;
  trunkRadius: number;
}

export class VegetationSystem {
  readonly group = new THREE.Group();
  readonly layers: InstancedLayer[] = [];
  readonly trees = new Map<number, TreeRef>();
  treeMaterials!: ReturnType<typeof createTreeMaterials>;

  constructor(
    private world: WorldMap,
    readonly grid: ChunkGrid,
    private tex: GameTextures,
    private q: QualitySettings,
  ) {
    this.group.name = 'vegetation';
  }

  build() {
    // todos os sorteios veem o mapa anterior ao País do Vento (patamares/estradas mudam relevo,
    // trilhas e pesos de textura); o que cai nas áreas ocupadas é suprimido depois dos sorteios
    this.world.asPreWind(() => this.buildAll());
    this.world.dropLegacy();
    for (const l of this.layers) {
      l.finalize();
      this.group.add(l.group);
    }
  }

  private buildAll() {
    // ordem e sementes da região aprovada preservadas (mesmas árvores, pedras e ids de recurso)
    const plant = this.buildTrees();
    this.buildGroundCover();
    this.buildRocksAndLogs();
    // Reino do Falcão: mapa próprio — só árvores, cobertura, pedras e troncos (sorteios próprios)
    if (IN_FALCON) return;

    // etapa 4: floresta de transição a oeste e vegetação da puna
    const far = createGroundCoverMaterials(this.tex, this.q, [110, 150], this.tex.andes, 0.25);
    const near = createGroundCoverMaterials(this.tex, this.q, [62, 85], this.tex.andes, 0.25);
    buildAndesVegetation(this.world, this.grid, { andes: near.mat, andesDepth: near.depth, andesFar: far.mat, rock: createRockMaterial(this.tex, 0.12) }, this.q.groundCoverDensity, this.cover!, this.layers);
    // Chapada (expansão norte): sorteios e ids de recurso próprios, depois de toda a região aprovada
    this.world.asLegacy(() => this.northIds(() => plant(2)));
    this.world.legacyForest = null;
    const ch = buildCerradoVegetation(this.world, this.grid, this.tex, this.q, this.treeMats!, this.layers);
    this.blockers = ch.blockers;
    this.cerradoCover = ch.cover;
    // Mar do Falcão: depois de toda a vegetação anterior, com faixa de ids própria
    this.islandIds(() => plant(3));
  }

  /** Recursos do Mar do Falcão: faixa de ids própria (não desloca os da Chapada/Areias). */
  private islandCursor = 2_000_000;
  private islandIds<T>(fn: () => T): T {
    const w = this.world;
    const keep = w.resourceIdCursor;
    w.resourceIdCursor = this.islandCursor;
    try {
      return fn();
    } finally {
      this.islandCursor = w.resourceIdCursor;
      w.resourceIdCursor = keep;
    }
  }

  /** troncos sem recurso de madeira (cerrado) que bloqueiam a navegação */
  blockers: NavBlocker[] = [];
  cerradoCover?: CerradoCover;

  /**
   * Reenvio dos buffers com orçamento por quadro (instâncias): as camadas adiadas vão primeiro no
   * quadro seguinte. Retorna true se ainda há trabalho pendente (o jogo chama de novo no próximo quadro
   * mesmo com a câmera parada).
   */
  update(): boolean {
    this.streamCover();
    const budget = { n: this.q.uploadBudget };
    let pending = false;
    for (const l of this.layers) if (l.pending) l.update(budget);
    for (const l of this.layers) if (!l.pending) l.update(budget);
    for (const l of this.layers) pending ||= l.pending;
    return pending || this.coverBusy;
  }

  /**
   * Cobertura rasteira do cerrado: gera os chunks dentro do raio (mais próximos primeiro, com
   * orçamento de tempo por quadro) e descarta os que saíram do raio + histerese ou do setor ativo.
   */
  private coverBusy = false;
  private streamCover(budgetMs = 3) {
    const cv = this.cerradoCover;
    if (!cv) return;
    const g = this.grid;
    const R = cv.radius;
    let best = -1;
    let bestD = 1e9;
    for (const c of cv.candidates) {
      const d = g.distance[c];
      const on = g.active[c] === 1;
      if (cv.loaded.has(c)) {
        if (d > R + 48 || !on) cv.unload(c);
      } else if (on && d < R && d < bestD) {
        bestD = d;
        best = c;
      }
    }
    const t0 = performance.now();
    this.coverBusy = false;
    while (best >= 0) {
      cv.load(best);
      if (performance.now() - t0 > budgetMs) {
        this.coverBusy = true;
        break;
      }
      best = -1;
      bestD = 1e9;
      for (const c of cv.candidates) {
        const d = g.distance[c];
        if (!cv.loaded.has(c) && g.active[c] === 1 && d < R && d < bestD) (bestD = d), (best = c);
      }
    }
  }

  /** Gera de uma vez a cobertura em volta do ponto (pré-carga ao trocar de câmera ou teleportar). */
  prefetchCover(x: number, z: number, r = 120) {
    const cv = this.cerradoCover;
    if (!cv) return;
    const g = this.grid;
    for (const c of cv.candidates) {
      const cx = g.x0 + ((c % g.nx) + 0.5) * g.size, cz = g.z0 + (Math.floor(c / g.nx) + 0.5) * g.size;
      if (Math.hypot(cx - x, cz - z) < r) cv.load(c);
    }
  }

  stats() {
    let tris = 0, gpu = 0;
    for (const l of this.layers) {
      tris += l.triangles();
      gpu += l.gpuBytes();
    }
    return { triangles: tris, gpuBytes: gpu, coverChunks: this.cerradoCover?.loaded.size ?? 0, coverInstances: this.cerradoCover?.residentInstances() ?? 0 };
  }

  /** Recursos da expansão norte usam uma faixa de ids própria (não desloca os ids salvos). */
  private northCursor = 1_000_000;
  private northIds<T>(fn: () => T): T {
    const w = this.world;
    const keep = w.resourceIdCursor;
    w.resourceIdCursor = this.northCursor;
    try {
      return fn();
    } finally {
      this.northCursor = w.resourceIdCursor;
      w.resourceIdCursor = keep;
    }
  }

  // ------------------------------------------------------------------ árvores
  private treeMats?: ReturnType<typeof createTreeMaterials>;
  private cover?: CoverLayers;

  private buildTrees(): (pass: number) => void {
    const mats = (this.treeMats = this.treeMaterials = createTreeMaterials(this.tex, this.q));
    const lod0Of = new Map<InstancedLayer, { bark: THREE.BufferGeometry; foliage: THREE.BufferGeometry }>();
    const [d0, d1] = this.q.treeLodDistances;
    const layersBySpecies = new Map<SpeciesId, InstancedLayer[]>();
    let seed = 100;
    for (const sp of SPECIES) {
      const arr: InstancedLayer[] = [];
      for (let v = 0; v < sp.variants; v++) {
        seed += 17;
        const lods = [0, 1, 2].map((lod) => {
          const g = sp.build(seed, lod);
          return {
            parts: [
              { geometry: g.bark, material: mats.bark, depthMaterial: mats.barkDepth },
              { geometry: g.foliage, material: mats.foliage, depthMaterial: mats.foliageDepth },
            ],
            maxDistance: lod === 0 ? d0 : lod === 1 ? d1 : Infinity,
          };
        });
        const layer = new InstancedLayer(`tree.${sp.id}.${v}`, lods, this.grid, { castShadow: true, useColor: true, shadowLods: 2 });
        lod0Of.set(layer, { bark: lods[0].parts[0].geometry, foliage: lods[0].parts[1].geometry });
        arr.push(layer);
        this.layers.push(layer);
      }
      layersBySpecies.set(sp.id, arr);
    }

    const w = this.world;
    const nSp = new Simplex2(MAP.seed + 77);
    const cell = 3.0;
    const H = MAP.worldHalf - 2;
    // passe 1: quadrado original (mesma semente); passe 2: floresta de transição e puna a oeste
    const passes: { rng: RNG; x0: number; x1: number; z0: number; z1: number }[] = IN_FALCON ? [
      // Reino do Falcão: um passe sobre o mapa inteiro, semente própria
      { rng: new RNG(MAP.seed + 2101), x0: w.bounds.x0 + 2, x1: w.bounds.x1 - 2, z0: w.bounds.z0 + 2, z1: w.bounds.z1 - 2 },
    ] : [
      { rng: new RNG(MAP.seed + 9), x0: -H, x1: H, z0: -H, z1: H },
      // faixa original (z ±286): mesma sequência aleatória de antes da expansão norte
      { rng: new RNG(MAP.seed + 19), x0: w.bounds.x0 + 2, x1: -H, z0: -286, z1: w.bounds.z1 - 2 },
      // expansão norte (Chapada): só a floresta boreal remanescente e as encostas a oeste
      { rng: new RNG(MAP.seed + 29), x0: w.bounds.x0 + 2, x1: MAP.legacyX1 - 2, z0: MAP.legacyZ0 + 2, z1: -286 },
      // Mar do Falcão (faixa leste): costa do continente e a Ilha do Falcão, sorteio próprio
      { rng: new RNG(MAP.seed + 1503), x0: MAP.legacyX1 + 1, x1: w.bounds.x1 - 2, z0: -720, z1: w.bounds.z1 - 2 },
    ];
    // raleamento do miolo da mata (passagens sinuosas e clareiras pequenas para o combate em 3ª pessoa)
    const thin = new ForestThinning(MAP.seed + 61);
    const plant = (pi: number) => {
    const pass = passes[pi];
    const rng = pass.rng;
    let resumed = pi !== 0 || IN_FALCON;
    for (let z = pass.z0; z < pass.z1; z += cell) {
      // a partir da margem norte do lago a floresta aprovada é idêntica: retoma a sequência gravada
      // (estado do gerador e próximo id de recurso no início da fileira z = -55 do passe original)
      if (!resumed && z >= LEGACY_RESUME.zRow) {
        resumed = true;
        rng.state = LEGACY_RESUME.tree.state;
        w.resourceIdCursor = LEGACY_RESUME.tree.nextId;
        thin.replaceBand(LEGACY_RESUME.thinZ, LEGACY_RESUME.thin);
      }
      for (let x = pass.x0; x < pass.x1; x += cell) {
        const px = x + rng.next() * cell;
        const pz = z + rng.next() * cell;
        const f = w.forest.sample(px, pz);
        const meadow = w.meadow.sample(px, pz);
        const lakeD = w.lakeDistance.sample(px, pz);
        if (lakeD < 1.5 || w.reserved.sample(px, pz) > 0.05 || w.isNearDeposit(px, pz, 2)) continue;
        if (w.pathClear.sample(px, pz) > 0.5 || w.wet.sample(px, pz) > 0.3) continue;
        const A = w.andes.sample(px, pz);
        const V = w.village.sample(px, pz);
        // floresta + árvores esparsas no campo (borda e indivíduos isolados)
        let p = Math.pow(f, 1.3) * 0.85;
        const edge = smoothstep(0.15, 0.5, f) * (1 - smoothstep(0.5, 0.9, f));
        p += meadow * 0.004;
        // aldeia: pequenos bosques naturais afastados do castelo
        const dCastle = Math.hypot(px - 30, pz - 4);
        if (V > 0.2 && dCastle > 34) p += V * smoothstep(0.5, 0.72, nSp.fbm(px / 34 + 100, pz / 34, 3)) * 0.32;
        // transição e puna: árvores isoladas, cada vez mais raras (pouquíssimas no altiplano)
        if (A > 0.05) p += (1 - smoothstep(0.1, 0.75, A)) * 0.012 + smoothstep(0.75, 1, A) * 0.0007 * smoothstep(20, 13, w.heightAt(px, pz));
        if (p < rng.next()) continue;
        const slope = w.slopeAt(px, pz);
        if (slope > 1.1) continue;
        const h = w.heightAt(px, pz);
        if (A > 0.6 && (slope > 0.45 || h > 24)) continue;
        // composição de espécies por manchas
        const birchPatch = smoothstep(0.0, 0.45, nSp.fbm(px / 70, pz / 70, 3));
        const blackPatch = smoothstep(0.05, 0.5, nSp.fbm(px / 60 + 40, pz / 60, 3)) + (1 - smoothstep(4, 30, lakeD)) * 0.8;
        const wts = [
          1.0, // whiteSpruce
          0.25 + blackPatch * 1.6, // blackSpruce
          0.12 + edge * 1.2 + meadow * 2, // sapling
          0.25 + birchPatch * 1.5 + edge * 0.8, // birch
          0.12 + birchPatch * 0.6 + edge * 0.4, // aspen
        ];
        if (A > 0.55) {
          // altiplano: só arvoretas caducifólias isoladas (sem espruces)
          wts[0] = wts[1] = 0;
          wts[3] *= 0.3;
        }
        if (IN_FALCON) {
          // costa atlântica: mais caducifólias (bétulas, álamos), espruces só no miolo da mata
          wts[0] *= 0.35 + 0.65 * smoothstep(20, 70, lakeD);
          wts[1] *= 0.3;
          wts[3] *= 1.6;
          wts[4] *= 1.8;
        }
        const sp = rng.weighted(SPECIES, wts);
        const layers = layersBySpecies.get(sp.id)!;
        const layer = layers[rng.int(0, layers.length - 1)];
        // árvores menores (mais jovens) perto da borda da floresta
        const youth = lerp(0.82, 1, smoothstep(0.25, 0.75, f));
        const s = lerp(sp.scaleRange[0], sp.scaleRange[1], Math.pow(rng.next(), 0.8)) * youth;
        const aniso = rng.range(0.92, 1.08);
        const n = w.normalAt(px, pz);
        // relevo atual (a trilha das Areias rebaixa um pouco o terreno perto dela)
        const hy = w.live ? w.live.height.sample(px, pz) : h;
        // Reino do Falcão: árvores da costa curvadas pelo vento do sudoeste (copa para nordeste)
        const lean = IN_FALCON ? 0.16 * (1 - smoothstep(6, 70, lakeD)) * (0.6 + 0.4 * smoothstep(-0.3, 0.3, nSp.fbm(px / 40, pz / 40, 2))) : 0;
        compose(px, hy - 0.12 * s, pz, rng.next() * Math.PI * 2, n.z * 0.15 + rng.gauss() * 0.02 - lean * 0.7, -n.x * 0.15 + rng.gauss() * 0.02 - lean * 0.7, s * aniso, s, s / aniso);
        // variação de tonalidade por instância
        const bright = rng.range(0.86, 1.1);
        const warm = rng.gauss() * 0.04 + (sp.id === 'birch' || sp.id === 'aspen' ? 0.03 : 0);
        _c.setRGB(bright * (1 + warm), bright, bright * (1 - warm * 1.5));
        // espruces: compensa o tom frio da luz ambiente do céu
        if (sp.id !== 'birch' && sp.id !== 'aspen') _c.multiply(new THREE.Color(1.04, 1.03, 0.86));
        // decidido depois de todos os sorteios: as árvores que ficam não mudam
        const playable = w.isPlayable(px, pz);
        if (playable && A < 0.3 && V < 0.2 && !thin.keep(px, pz, f, hash2(Math.round(px * 64), Math.round(pz * 64), MAP.seed + 67))) continue;
        // sobre a trilha das Areias: não planta, mas consome o id (os ids seguintes não mudam)
        if ((w.live && w.live.pathClear.sample(px, pz) > 0.5) || w.windOccupied(px, pz)) {
          if (playable) w.resourceIdCursor++;
          continue;
        }
        const inst = layer.add(_m, _c);
        if (playable) {
          // fileiras ao norte da retomada (Chapada): ids da faixa própria da expansão
          const res = { kind: 'wood' as const, variant: sp.id, x: px, y: hy, z: pz, radius: 0.5 * s, amount: Math.round(80 + 120 * s * (sp.baseHeight / 15)) };
          const node = resumed ? w.addResource(res) : this.northIds(() => w.addResource(res));
          this.trees.set(node.id, {
            resourceId: node.id,
            species: sp.id,
            layer,
            instance: inst,
            matrix: _m.clone(),
            color: _c.clone(),
            lod0: lod0Of.get(layer)!,
            height: sp.baseHeight * s,
            trunkRadius: (sp.id === 'whiteSpruce' ? 0.24 : sp.id === 'blackSpruce' ? 0.1 : sp.id === 'spruceSapling' ? 0.05 : sp.id === 'birch' ? 0.16 : 0.14) * s,
          });
        }
      }
    }
    };
    plant(0);
    if (!IN_FALCON) plant(1);
    return plant;
  }


  // ------------------------------------------------------------------ vegetação rasteira
  private buildGroundCover() {
    const dist = this.q.groundCoverDistance;
    const { mat, depth } = createGroundCoverMaterials(this.tex, this.q, [dist * 0.55, dist]);
    const mk = (name: string, geos: THREE.BufferGeometry[], castShadow: boolean) =>
      geos.map((g, i) => {
        const l = new InstancedLayer(`ground.${name}.${i}`, [{ parts: [{ geometry: g, material: mat, depthMaterial: depth }], maxDistance: dist + 10 }], this.grid, {
          castShadow,
          useColor: true,
        });
        this.layers.push(l);
        return l;
      });

    const grassA = mk('grassTall', [crossTuft(CELL.grassTall, 0.75, 0.55, 3, 1), crossTuft(CELL.grassTall, 0.9, 0.7, 3, 2)], false);
    const grassB = mk('grassSeed', [crossTuft(CELL.grassSeed, 0.8, 0.75, 3, 3)], false);
    const flowers = mk('wildflowers', [crossTuft(CELL.wildflowers, 0.65, 0.65, 2, 4)], false);
    const fireweed = mk('fireweed', [crossTuft(CELL.fireweed, 0.8, 1.25, 2, 5, 0.08)], false);
    const lupine = mk('lupine', [crossTuft(CELL.lupine, 0.6, 0.7, 2, 6)], false);
    const reeds = mk('reeds', [crossTuft(CELL.reeds, 0.8, 1.15, 3, 7, 0.1)], false);
    const ferns = mk('fern', [fernRosette(8, 0.85), fernRosette(9, 0.65)], true);
    const bunch = mk('bunchberry', [flatPatch(10)], false);
    const shrubs = mk('shrub', [shrubDome(11, 0.75, 12), shrubDome(12, 0.55, 9)], true);
    this.cover = { grassA, grassB, shrubs, ferns, flowers };

    const w = this.world;
    const rng = new RNG(MAP.seed + 31);
    const n = new Simplex2(MAP.seed + 55);
    const dens = this.q.groundCoverDensity;
    const H = MAP.playHalf + 40;

    const place = (layers: InstancedLayer[], x: number, z: number, scale: number, tint: number, sink = 0.02) => {
      const h = w.heightAt(x, z);
      const nr = w.normalAt(x, z);
      compose(x, h - sink, z, rng.next() * Math.PI * 2, nr.z * 0.5, -nr.x * 0.5, scale, scale * rng.range(0.85, 1.15), scale);
      _c.setRGB(tint * rng.range(0.95, 1.05), tint, tint * rng.range(0.9, 1.0));
      layers[rng.int(0, layers.length - 1)].add(_m, _c);
    };

    // Reino do Falcão: a ilha inteira, um pouco menos densa (área ~3× a da aldeia)
    const step = 0.62 / Math.sqrt(dens) * (IN_FALCON ? 1.2 : 1);
    const GB = IN_FALCON ? { x0: -390, x1: 390, z0: -500, z1: 230 } : { x0: -H, x1: H, z0: -H, z1: H };
    // retomada da sequência gravada na fileira z ≥ -56 (a Chapada mudou as fileiras ao norte)
    const RESUME = LEGACY_RESUME.ground;
    let resumed = IN_FALCON;
    for (let z = GB.z0; z < GB.z1; z += step) {
      if (!resumed && z >= LEGACY_RESUME.zRow) {
        resumed = true;
        const r = RESUME.find(([rz]) => Math.abs(rz - z) < 1e-6);
        if (r) rng.state = r[1];
        else console.warn('[vegetação] densidade sem ponto de retomada gravado', z);
      }
      for (let x = GB.x0; x < GB.x1; x += step) {
        const px = x + rng.next() * step;
        const pz = z + rng.next() * step;
        // o cerrado tem cobertura própria (CerradoCover)
        if (pz < -60 && w.chapada.sample(px, pz) > 0.3) continue;
        // a puna e a transição a oeste têm vegetação própria (AndesVegetation)
        if (px < -150 && w.andes.sample(px, pz) > 0.12) continue;
        if (w.path.sample(px, pz) > 0.45) continue;
        const d = w.lakeDistance.sample(px, pz);
        const f = w.forest.sample(px, pz);
        const rock = w.rock.sample(px, pz);
        const r = rng.next();
        if (w.reserved.sample(px, pz) > 0.3 || w.isNearDeposit(px, pz, -1.5)) continue;
        // margem: juncos e ciperáceas na água rasa e na beira
        if (d < 2.5) {
          if (d > -2.2 && d < 0.9 && r < 0.55 * smoothstep(-2.2, -0.3, d) * (0.4 + 0.6 * smoothstep(-0.2, 0.3, n.fbm(px / 18, pz / 18, 2))))
            place(reeds, px, pz, rng.range(0.7, 1.2), 1, 0.05);
          continue;
        }
        if (rock > 0.5 && r < 0.7) continue;
        const patchA = n.fbm(px / 25, pz / 25, 3);
        const patchB = n.fbm(px / 14 + 30, pz / 14, 3);
        const open = saturate(1 - f * 1.4);
        // campo aberto
        if (open > 0.05) {
          const pg = open * (0.18 + 0.8 * smoothstep(-0.35, 0.35, patchA));
          if (r < pg) {
            const k = rng.next();
            if (k < 0.04 + smoothstep(0.25, 0.5, patchB) * 0.25) place(flowers, px, pz, rng.range(0.7, 1.1), 1);
            else if (k < 0.07 && patchA > 0.25) place(lupine, px, pz, rng.range(0.7, 1.1), 1);
            else if (k < 0.3 + smoothstep(0, 0.5, patchA) * 0.3) place(grassB, px, pz, rng.range(0.6, 1.1), rng.range(1.0, 1.15));
            else place(grassA, px, pz, rng.range(0.55, 1.15), rng.range(1.0, 1.2));
            continue;
          }
          // epilóbio (fireweed) em manchas na transição campo/floresta e clareiras
          const fw = smoothstep(0.3, 0.55, patchB) * (0.35 + 0.65 * smoothstep(0.05, 0.4, f)) * 0.5;
          if (r < pg + fw) {
            place(fireweed, px, pz, rng.range(0.75, 1.2), 1);
            continue;
          }
        }
        // sub-bosque da floresta
        if (f > 0.25) {
          const fern = f * smoothstep(-0.1, 0.45, patchA) * 0.11;
          const bb = f * smoothstep(-0.2, 0.3, patchB) * 0.06;
          const shrub = (0.02 + smoothstep(0.2, 0.5, f) * (1 - smoothstep(0.5, 0.9, f)) * 0.05) * (0.5 + 0.5 * smoothstep(-0.2, 0.3, -patchA));
          const grass = f < 0.7 ? 0.08 * (1 - f) : 0.01;
          const rr = (r * 0.72) / (step * step * dens);
          if (rr < fern) place(ferns, px, pz, rng.range(0.7, 1.25), rng.range(0.9, 1.05));
          else if (rr < fern + bb) place(bunch, px, pz, rng.range(0.8, 1.2), 1);
          else if (rr < fern + bb + shrub) place(shrubs, px, pz, rng.range(0.7, 1.3), rng.range(0.85, 1.05));
          else if (rr < fern + bb + shrub + grass) place(grassA, px, pz, rng.range(0.5, 0.9), 0.85);
        }
        // arbustos ao longo da margem do lago
        if (d < 9 && r < 0.03 * (1 - smoothstep(2, 9, d))) place(shrubs, px, pz, rng.range(0.8, 1.4), 1);
      }
    }
  }

  // ------------------------------------------------------------------ rochas e troncos
  private buildRocksAndLogs() {
    const w = this.world;
    const rng = new RNG(MAP.seed + 61);
    const n = new Simplex2(MAP.seed + 99);
    const rockShoreMat = createRockMaterial(this.tex, 0.25);
    const rockForestMat = createRockMaterial(this.tex, 0.9);
    const [d0] = this.q.treeLodDistances;
    const variants = [0, 1, 2, 3].map((v) => ({ lod0: rockGeometry(500 + v, 4), lod1: rockGeometry(500 + v, 2) }));
    const mkRocks = (name: string, mat: THREE.Material) =>
      variants.map((v, i) => {
        const l = new InstancedLayer(
          `rock.${name}.${i}`,
          [
            { parts: [{ geometry: v.lod0, material: mat }], maxDistance: d0 * 1.2 },
            { parts: [{ geometry: v.lod1, material: mat }], maxDistance: Infinity },
          ],
          this.grid,
          { castShadow: true, useColor: true, shadowLods: 1 },
        );
        this.layers.push(l);
        return l;
      });
    const shore = mkRocks('shore', rockShoreMat);
    const forest = mkRocks('forest', rockForestMat);

    // floresta e áreas jogáveis como eram antes da Chapada: os sorteios abaixo percorrem o mapa todo
    // e precisam consumir o gerador e os ids exatamente como antes ("seco" = sorteia sem colocar)
    const fOld = w.legacyForest ?? w.forest;
    const dryAt = (x: number, z: number) => z < -60 && w.chapada.sample(x, z) > 0.05;
    const register = (x: number, z: number, dry: boolean, res: Parameters<WorldMap['addResource']>[0]) => {
      if (w.isPlayableLegacy(x, z)) {
        if (dry) w.resourceIdCursor++;
        else w.addResource(res);
      } else if (!dry && w.isPlayable(x, z)) this.northIds(() => w.addResource(res));
    };
    const addRock = (layers: InstancedLayer[], x: number, z: number, size: number, reg: boolean, dry = false) => {
      if (w.reserved.sample(x, z) > 0.02 || w.isNearDeposit(x, z, 3 + size)) return;
      const h = w.heightAt(x, z);
      compose(x, h - size * 0.22, z, rng.next() * Math.PI * 2, rng.gauss() * 0.12, rng.gauss() * 0.12, size, size * rng.range(0.8, 1.2), size);
      const b = rng.range(0.85, 1.1);
      _c.setRGB(b, b * rng.range(0.97, 1.02), b * rng.range(0.94, 1.0));
      const layer = layers[rng.int(0, layers.length - 1)];
      if (!dry) layer.add(_m, _c);
      if (reg && size > 0.9) register(x, z, dry, { kind: 'stone', variant: 'granite', x, y: h, z, radius: size, amount: Math.round(size * 150) });
    };

    // caixas dos sorteios (no Reino do Falcão, a ilha; no reino, as mesmas de sempre)
    const WH = MAP.worldHalf;
    const RB = IN_FALCON ? { x0: -400, x1: 400, z0: -510, z1: 240 } : { x0: -WH + 5, x1: WH - 5, z0: -WH + 5, z1: WH - 5 };
    const LB = IN_FALCON ? RB : { x0: -WH + 10, x1: WH - 10, z0: -WH + 10, z1: WH - 10 };
    const PH = IN_FALCON ? 360 : MAP.playHalf;
    const kN = IN_FALCON ? 1.9 : 1;
    // margem do lago (inclusive parcialmente submersas)
    for (let i = 0; i < 9000 * kN; i++) {
      const x = rng.range(RB.x0, RB.x1);
      const z = rng.range(RB.z0, RB.z1);
      const d = w.lakeDistance.sample(x, z);
      if (d < -5 || d > 5) continue;
      const cluster = smoothstep(-0.1, 0.45, n.fbm(x / 22, z / 22, 3));
      if (rng.next() > 0.25 + cluster * 0.75) continue;
      const big = rng.next() < 0.06;
      const size = big ? rng.range(1.2, 2.4) : Math.pow(rng.next(), 2.2) * 0.9 + 0.18;
      addRock(shore, x, z, size, big);
    }
    // blocos erráticos no campo
    for (let i = 0; i < 900 * kN; i++) {
      const x = rng.range(-PH, PH);
      const z = rng.range(-PH, PH);
      const m = w.meadow.sample(x, z);
      if (m < 0.5 || w.lakeDistance.sample(x, z) < 6) continue;
      if (rng.next() > 0.14) continue;
      const size = rng.next() < 0.3 ? rng.range(1.0, 2.0) : rng.range(0.25, 0.7);
      addRock(shore, x, z, size, true);
      // pedrinhas em volta
      const k = rng.int(1, 4);
      for (let j = 0; j < k; j++) addRock(shore, x + rng.gauss() * size * 1.5, z + rng.gauss() * size * 1.5, rng.range(0.12, 0.35), false);
    }
    // floresta: pedras musgosas e afloramentos
    for (let i = 0; i < 14000 * kN; i++) {
      const x = rng.range(RB.x0, RB.x1);
      const z = rng.range(RB.z0, RB.z1);
      const f = fOld.sample(x, z);
      const r = w.rock.sample(x, z);
      if (w.lakeDistance.sample(x, z) < 5) continue;
      const dry = dryAt(x, z);
      if (r > 0.3) {
        if (rng.next() < 0.5) addRock(forest, x, z, rng.range(0.8, 3.6) * (0.6 + r * 0.6), true, dry);
        continue;
      }
      if (f < 0.4 || rng.next() > 0.12) continue;
      addRock(forest, x, z, Math.pow(rng.next(), 2) * 1.1 + 0.2, true, dry);
    }

    // troncos caídos
    const barkMat = this.treeMats ?? createTreeMaterials(this.tex, this.q);
    const logLayers = [0, 1].map((v) => {
      const L = v ? 8 : 5.5;
      const R = v ? 0.24 : 0.17;
      const l = new InstancedLayer(
        `log.${v}`,
        [
          { parts: [{ geometry: logGeometry(700 + v, L, R, 0), material: barkMat.bark, depthMaterial: barkMat.barkDepth }], maxDistance: d0 },
          { parts: [{ geometry: logGeometry(700 + v, L, R, 1), material: barkMat.bark, depthMaterial: barkMat.barkDepth }], maxDistance: Infinity },
        ],
        this.grid,
        { castShadow: true, useColor: true, shadowLods: 1 },
      );
      this.layers.push(l);
      return { l, L, R };
    });
    for (let i = 0; i < 2600 * kN; i++) {
      const x = rng.range(LB.x0, LB.x1);
      const z = rng.range(LB.z0, LB.z1);
      const f = fOld.sample(x, z);
      if (f < 0.45 || rng.next() > 0.35 || w.lakeDistance.sample(x, z) < 4 || w.reserved.sample(x, z) > 0.02) continue;
      const dry = dryAt(x, z);
      const { l, L, R } = rng.pick(logLayers);
      const yaw = rng.next() * Math.PI * 2;
      const dx = Math.cos(yaw) * L * 0.5;
      const dz = -Math.sin(yaw) * L * 0.5;
      const h1 = w.heightAt(x + dx, z + dz);
      const h2 = w.heightAt(x - dx, z - dz);
      const pitch = Math.atan2(h1 - h2, L);
      const s = rng.range(0.8, 1.15);
      _e.set(0, yaw, pitch, 'YZX');
      _q.setFromEuler(_e);
      _p.set(x, Math.min(h1, h2) * 0.5 + Math.max(h1, h2) * 0.5 + R * s * 0.55, z);
      _s.set(s, s, s);
      _m.compose(_p, _q, _s);
      const b = rng.range(0.8, 1.05);
      _c.setRGB(b, b, b);
      if (!dry) l.add(_m, _c);
      register(x, z, dry, { kind: 'wood', variant: 'deadwood', x, y: _p.y, z, radius: L * 0.5 * s, amount: 40 });
    }
  }
}
