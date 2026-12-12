import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { AREIAS, CHAPADA, MAP } from '../world/MapConfig';
import { RNG, hash2 } from '../utils/random';
import { Simplex2 } from '../utils/noise';
import { smoothstep, saturate } from '../utils/math';
const fract = (v: number) => v - Math.floor(v);
import { ChunkGrid, InstancedLayer } from '../render/InstancedLayer';
import { createGroundCoverMaterials, createRockMaterial, patchMaterial } from '../render/Materials';
import { rockGeometry } from './PlantGeometry';
import { tussock } from './AndesVegetation';
import { makeAreiasZones } from '../world/AreiasZones';
import { buildRiverBanks } from './RiverBanks';
import { CCELL, buriti, canelaDeEma, cerradoBush, cerradoRect, cerradoTuft, twistedTree, type CerradoSpecies, type CerradoTreeGeometry, type TwistedKind } from './CerradoModels';

/**
 * Vegetação da Chapada (cerrado de altitude ao norte do lago), em cinco formações decididas por
 * máscaras contínuas do `WorldMap` e manchas de ruído — nunca por linhas retas:
 * - campo limpo: só capim (dourado/verde) e floradas — campos abertos para exércitos e cavalaria;
 * - campo sujo: capim com arbustos nativos e arvoretas esparsas;
 * - cerrado rupestre: árvores tortuosas entre afloramentos nas encostas das colinas e do Morro;
 * - campo rupestre: lajedos de quartzito com canela-de-ema, chuveirinhos e bromélias;
 * - veredas: brejo verde com buritis em fileiras irregulares ao longo do eixo úmido.
 *
 * Árvores, arbustos e pedras são camadas estáticas (instanciadas, com LOD e culling por chunk; o
 * WorldStreamer tira da GPU os setores distantes). A cobertura rasteira (milhares de touceiras por
 * setor) é gerada por chunk ao carregar e descartada ao descarregar (`CerradoCover`).
 */

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** Bloqueio de navegação (tronco). */
export interface NavBlocker {
  x: number;
  z: number;
  r: number;
}

/** Retângulo do mundo coberto pela Chapada (para varreduras). */
const AREA = { x0: CHAPADA.west - 60, x1: MAP.legacyX1 - 2, z0: MAP.legacyZ0 + 2, z1: CHAPADA.south + 36 };

function cerradoMaterials(tex: GameTextures, q: QualitySettings) {
  const foliage = new THREE.MeshStandardMaterial({ map: tex.cerrado, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.84, metalness: 0 });
  foliage.alphaToCoverage = q.antialias;
  patchMaterial(foliage, { wind: true, noBackfaceFlip: true, alphaMipFix: true, translucency: 0.2, nearFade: 9 }, undefined, 'cerrado');
  const foliageDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.cerrado, alphaTest: 0.5, side: THREE.DoubleSide });
  patchMaterial(foliageDepth, { wind: true }, undefined, 'cerrado');
  return { foliage, foliageDepth };
}

export function buildCerradoVegetation(
  w: WorldMap,
  grid: ChunkGrid,
  tex: GameTextures,
  q: QualitySettings,
  bark: { bark: THREE.Material; barkDepth: THREE.Material },
  out: InstancedLayer[],
): { blockers: NavBlocker[]; cover: CerradoCover } {
  const mats = cerradoMaterials(tex, q);
  const [d0, d1] = q.treeLodDistances;
  const blockers: NavBlocker[] = [];

  const treeLayer = (name: string, make: (lod: number) => CerradoTreeGeometry, shadowLods = 1, far = Infinity, foliage: THREE.Material = mats.foliage) => {
    const lods = [0, 1, 2].map((lod) => {
      const g = make(lod);
      return {
        parts: [
          { geometry: g.bark, material: bark.bark, depthMaterial: bark.barkDepth },
          { geometry: g.foliage, material: foliage, depthMaterial: mats.foliageDepth },
        ],
        maxDistance: lod === 0 ? d0 : lod === 1 ? d1 : far,
      };
    });
    const l = new InstancedLayer(`cerrado.${name}`, lods, grid, { castShadow: true, useColor: true, shadowLods });
    out.push(l);
    return l;
  };
  const buritis = [0, 1, 2].map((v) => treeLayer(`buriti.${v}`, (lod) => buriti(1300 + v * 7, lod)));
  const twisted: Record<TwistedKind, InstancedLayer[]> = {
    green: [0, 1].map((v) => treeLayer(`tortuosa.${v}`, (lod) => twistedTree(1400 + v * 11, lod, 'green'))),
    purple: [0].map((v) => treeLayer(`quaresmeira.${v}`, (lod) => twistedTree(1460 + v * 11, lod, 'purple'))),
    pink: [treeLayer('pausanto', (lod) => twistedTree(1490, lod, 'pink'))],
  };
  // ipês floridos (amarelo, roxo, branco): copa só de flores, a cor vem do material (a casca não é tingida)
  const ipeMat = (tint: number) => {
    const m = mats.foliage.clone();
    const u = { value: new THREE.Color(tint) };
    patchMaterial(m, { wind: true, noBackfaceFlip: true, alphaMipFix: true, translucency: 0.25, nearFade: 9 }, (sh) => {
      sh.uniforms.uIpe = u;
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  { float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = uIpe * (0.35 + 1.9 * l); }').replace('void main() {', 'uniform vec3 uIpe;\nvoid main() {');
    }, 'cerrado-ipe');
    m.alphaToCoverage = mats.foliage.alphaToCoverage;
    return m;
  };
  const ipes = {
    amarelo: [0, 1].map((v) => treeLayer(`ipe.amarelo.${v}`, (lod) => twistedTree(1700 + v * 13, lod, 'pink'), 1, Infinity, ipeMat(0xd9a514))),
    roxo: [treeLayer('ipe.roxo', (lod) => twistedTree(1731, lod, 'pink'), 1, Infinity, ipeMat(0xb0508f))],
    branco: [treeLayer('ipe.branco', (lod) => twistedTree(1747, lod, 'pink'), 1, Infinity, ipeMat(0xe6e2d8))],
  };
  // espécies com silhueta própria (folhagem verde); a escolha vem de um hash da posição (não consome sorteios)
  const species: Record<CerradoSpecies, InstancedLayer[]> = {
    tortuosa: twisted.green,
    pauterra: [0, 1].map((v) => treeLayer(`pauterra.${v}`, (lod) => twistedTree(1800 + v * 17, lod, 'green', 'pauterra'))),
    pequi: [treeLayer('pequi', (lod) => twistedTree(1841, lod, 'green', 'pequi'))],
    lixeira: [treeLayer('lixeira', (lod) => twistedTree(1863, lod, 'green', 'lixeira'))],
    barbatimao: [treeLayer('barbatimao', (lod) => twistedTree(1887, lod, 'green', 'barbatimao'))],
  };
  /** espécie pelo hash da posição, com pesos por formação: [pau-terra, pequi, lixeira, barbatimão, tortuosa] */
  const pickSp = (x: number, z: number, wts: number[]): CerradoSpecies => {
    const h = fract(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453);
    const names: CerradoSpecies[] = ['pauterra', 'pequi', 'lixeira', 'barbatimao', 'tortuosa'];
    let acc = 0;
    const tot = wts.reduce((a, b) => a + b, 0);
    for (let i = 0; i < names.length; i++) if (h * tot < (acc += wts[i])) return names[i];
    return 'tortuosa';
  };
  /** fator de escala por espécie (as alturas-base já são próprias de cada uma) */
  const spScale: Record<CerradoSpecies, number> = { tortuosa: 1, pauterra: 0.9, pequi: 0.82, lixeira: 1, barbatimao: 1 };
  const canela = [0, 1].map((v) => treeLayer(`canela.${v}`, (lod) => canelaDeEma(1520 + v * 5, lod), 1, 220));
  const bushLayer = (name: string, cell: number, seed: number, size: number) => {
    const l = new InstancedLayer(
      `cerrado.${name}`,
      [
        { parts: [{ geometry: cerradoBush(cell, seed, 0, size), material: mats.foliage, depthMaterial: mats.foliageDepth }], maxDistance: 70 },
        { parts: [{ geometry: cerradoBush(cell, seed, 1, size), material: mats.foliage, depthMaterial: mats.foliageDepth }], maxDistance: 260 },
      ],
      grid,
      { castShadow: true, useColor: true, shadowLods: 1 },
    );
    out.push(l);
    return l;
  };
  const bushes = [bushLayer('arbusto.0', CCELL.shrubLeaves, 1550, 1.0), bushLayer('arbusto.2', CCELL.broadleaf, 1552, 1.1)];
  const quartz = createRockMaterial(tex, 0.04, undefined, { albedo: tex.terrainAlbedo3, normal: tex.terrainNormal3, layer: 2, scale: 2.6 });
  const rocks = [0, 1, 2].map((v) => {
    const l = new InstancedLayer(
      `cerrado.quartzito.${v}`,
      [
        { parts: [{ geometry: rockGeometry(1600 + v, 4), material: quartz }], maxDistance: d0 * 1.2 },
        { parts: [{ geometry: rockGeometry(1600 + v, 2), material: quartz }], maxDistance: Infinity },
      ],
      grid,
      { castShadow: true, useColor: true, shadowLods: 1 },
    );
    out.push(l);
    return l;
  });

  const rngL = new RNG(MAP.seed + 811);
  // relevo e trilhas atuais (os sorteios usam o mapa anterior às Areias, ver `asLegacy`)
  const liveH = (x: number, z: number) => (w.live ? w.live.height.sample(x, z) : w.heightAt(x, z));
  const onNewTrail = (x: number, z: number) => !!w.live && w.live.pathClear.sample(x, z) > 0.35;
  /** Planta (todos os sorteios acontecem sempre); devolve false se caiu sobre a trilha nova. */
  const put = (layers: InstancedLayer[], x: number, z: number, s: number, sy: number, tint: number, lean = 0.08, sink = 0.15, rng: RNG = rngL): boolean => {
    const h = liveH(x, z);
    const nr = w.normalAt(x, z);
    _e.set(nr.z * lean + rng.gauss() * 0.02, rng.next() * Math.PI * 2, -nr.x * lean + rng.gauss() * 0.02, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x, h - sink * s, z);
    _s.set(s, s * sy, s);
    _m.compose(_p, _q, _s);
    const warm = rng.gauss() * 0.04;
    _c.setRGB(tint * (1 + warm), tint, tint * (1 - warm * 1.4));
    const layer = layers[rng.int(0, layers.length - 1)];
    // trilhas novas e áreas do País do Vento: sorteios consumidos, planta suprimida
    if (onNewTrail(x, z) || w.windOccupied(x, z)) return false;
    layer.add(_m, _c);
    return true;
  };

  // sorteios sobre o mapa anterior às Areias: as plantas aprovadas se repetem exatamente
  w.asLegacy(() => {
    const rng = rngL;
    const n = new Simplex2(MAP.seed + 812);
    const free = (x: number, z: number, r: number) => {
      if (w.chapada.sample(x, z) < 0.45) return false;
      if (w.reserved.sample(x, z) > 0.02 || w.pathClear.sample(x, z) > 0.35 || w.path.sample(x, z) > 0.1) return false;
      if (w.lakeDistance.sample(x, z) < 6 + r) return false;
      if (Math.hypot(x - CHAPADA.landing.x, z - CHAPADA.landing.z) < CHAPADA.landing.r) return false;
      return true;
    };
    // ---------- buritis: veredas (fileiras irregulares ao longo do eixo úmido) ----------
    for (let z = AREA.z0; z < AREA.z1; z += 5) {
      for (let x = AREA.x0; x < AREA.x1; x += 5) {
        const px = x + rng.next() * 5, pz = z + rng.next() * 5;
        const v = w.vereda.sample(px, pz);
        if (v < 0.4) continue;
        const p = smoothstep(0.4, 0.85, v) * (0.3 + 0.5 * smoothstep(-0.3, 0.4, n.fbm(px / 40, pz / 40, 2)));
        if (rng.next() > p || !free(px, pz, 0)) continue;
        if (put(buritis, px, pz, rng.range(0.82, 1.12), 1, rng.range(0.88, 1.06), 0.02, 0.05)) blockers.push({ x: px, z: pz, r: 0.6 });
      }
    }

    // ---------- árvores, arbustos, canela e quartzito ----------
    for (let z = AREA.z0; z < AREA.z1; z += 3) {
      for (let x = AREA.x0; x < AREA.x1; x += 3) {
        const px = x + rng.next() * 3, pz = z + rng.next() * 3;
        const C = w.chapada.sample(px, pz);
        const r0 = rng.next();
        if (C < 0.45) continue;
        const ver = w.vereda.sample(px, pz);
        if (ver > 0.3) continue;
        const rup = w.rupestre.sample(px, pz);
        const slope = w.slopeAt(px, pz);
        // manchas: campo limpo (aberto) × campo sujo × cerradinho
        const sujo = smoothstep(-0.05, 0.35, n.fbm(px / 150 + 3, pz / 150, 3));
        const mata = smoothstep(0.25, 0.55, n.fbm(px / 85 - 7, pz / 85, 3));
        const hill = smoothstep(0.1, 0.5, rup);
        // árvores tortuosas: cerrado rupestre (encostas e tálus) e capões de cerrado
        const pTree = (hill * 0.11 + mata * 0.07 + sujo * 0.008) * (1 - smoothstep(0.75, 1.2, slope));
        // arbustos nativos: campo sujo e bordas dos capões
        const pBush = sujo * 0.05 + mata * 0.05 + hill * 0.03;
        // canela-de-ema: lajedos e solo raso do campo rupestre
        const pCanela = smoothstep(0.3, 0.7, rup) * 0.09;
        // blocos de quartzito
        const pRock = smoothstep(0.35, 0.8, rup) * 0.05 + smoothstep(0.9, 1.3, slope) * rup * 0.08;
        if (r0 < pTree) {
          if (!free(px, pz, 1) || slope > 0.9) continue;
          const k = rng.next();
          const kind: TwistedKind = k < 0.15 ? 'purple' : k < 0.23 ? 'pink' : 'green';
          // capões: pequi e pau-terra; encostas rupestres: pau-terra, barbatimão, lixeira; campo sujo: lixeira, barbatimão
          const sp = kind === 'green' ? pickSp(px, pz, [0.3 * mata + 0.35 * hill + 0.05, 0.45 * mata, 0.2 * hill + 0.35 * (1 - mata), 0.25 * hill + 0.35 * (1 - mata), 0.25]) : 'tortuosa';
          const L = kind === 'green' ? species[sp] : twisted[kind];
          if (put(L, px, pz, rng.range(0.75, 1.2) * spScale[sp], rng.range(0.9, 1.1), rng.range(0.86, 1.06))) blockers.push({ x: px, z: pz, r: sp === 'pequi' ? 0.6 : 0.5 });
        } else if (r0 < pTree + pBush) {
          if (!free(px, pz, 0)) continue;
          put(bushes, px, pz, rng.range(0.55, 1.25), rng.range(0.8, 1.15), rng.range(0.84, 1.06), 0.3, 0.1);
        } else if (r0 < pTree + pBush + pCanela) {
          if (!free(px, pz, 0)) continue;
          put(canela, px, pz, rng.range(0.7, 1.25), 1, rng.range(0.85, 1.05), 0.05, 0.05);
        } else if (r0 < pTree + pBush + pCanela + pRock) {
          if (!free(px, pz, 0)) continue;
          // lajes de quartzito: achatadas, alongadas, deitadas no declive
          const size = rng.next() < 0.18 ? rng.range(1.4, 3.2) : rng.range(0.35, 1.1);
          const h = liveH(px, pz);
          const nr = w.normalAt(px, pz);
          _e.set(nr.z * 0.8 + rng.gauss() * 0.08, rng.next() * Math.PI * 2, -nr.x * 0.8 + rng.gauss() * 0.08, 'YXZ');
          _q.setFromEuler(_e);
          _p.set(px, h - size * 0.18, pz);
          _s.set(size * rng.range(1.1, 1.7), size * rng.range(0.4, 0.65), size);
          _m.compose(_p, _q, _s);
          const b = rng.range(0.82, 1.05);
          _c.setRGB(b, b * 0.98, b * 0.95);
          const rl = rocks[rng.int(0, rocks.length - 1)];
          if (onNewTrail(px, pz) || w.windOccupied(px, pz)) continue;
          rl.add(_m, _c);
          if (size > 1.2) blockers.push({ x: px, z: pz, r: size * 0.8 });
        }
      }
    }
  });

  // ---------- Areias do Norte: buritis nas baixadas, arvoretas tortas e arbustos no campo seco,
  // blocos de arenito no tálus da serra; dunas, praias e cristas ficam abertas ----------
  // sorteios sobre o mapa anterior ao País do Vento (relevo, trilhas e pesos de textura): as
  // plantas aprovadas se repetem; as que caem nos patamares/estradas novas são suprimidas
  w.asPreWind(() => {
  {
    const rngA = new RNG(MAP.seed + 841);
    const nA = new Simplex2(MAP.seed + 842);
    const sandstone = createRockMaterial(tex, 0.04, undefined, { albedo: tex.terrainAlbedo3, normal: tex.terrainNormal3, layer: 7, scale: 4.5 });
    const blocks = [0, 1].map((v) => {
      const l = new InstancedLayer(
        `areias.arenito.${v}`,
        [
          { parts: [{ geometry: rockGeometry(1650 + v, 4), material: sandstone }], maxDistance: d0 * 1.2 },
          { parts: [{ geometry: rockGeometry(1650 + v, 2), material: sandstone }], maxDistance: Infinity },
        ],
        grid,
        { castShadow: true, useColor: true, shadowLods: 1 },
      );
      out.push(l);
      return l;
    });
    const A = AREIAS;
    const zones = makeAreiasZones();
    const freeA = (x: number, z: number) =>
      w.areias.sample(x, z) > 0.6 && w.pathClear.sample(x, z) < 0.35 && w.path.sample(x, z) < 0.1 && w.reserved.sample(x, z) < 0.02 && w.waterDepth(x, z) <= 0;
    for (let z = A.z0 + 2; z < A.z1; z += 4) {
      for (let x = A.x0 + 2; x < Math.min(A.x1, MAP.legacyX1 - 2); x += 4) {
        const px = x + rngA.next() * 4, pz = z + rngA.next() * 4;
        const r = rngA.next();
        if (!freeA(px, pz) || w.splatCAt(px, pz, 2) > 0.14) continue;
        const dune = w.splatDAt(px, pz, 0), beach = w.splatDAt(px, pz, 1), rock = w.splatDAt(px, pz, 3);
        const ver = w.vereda.sample(px, pz);
        const slope = w.slopeAt(px, pz);
        // baixadas úmidas: buritis em grupos ao longo da água
        if (ver > 0.4 && beach < 0.3) {
          const pb = 0.2 * smoothstep(0.4, 0.8, ver) * smoothstep(-0.25, 0.25, nA.fbm(px / 26, pz / 26, 2));
          if (r < pb && put(buritis, px, pz, rngA.range(0.8, 1.15), 1, rngA.range(0.88, 1.06), 0.02, 0.05, rngA)) blockers.push({ x: px, z: pz, r: 0.6 });
          continue;
        }
        if (dune > 0.22 || beach > 0.3) continue;
        // tálus e topo da serra: blocos de arenito caídos (paredões nus)
        if (rock > 0.35) {
          if (r < 0.06 * smoothstep(0.35, 0.7, rock) && slope < 1.4) {
            const size = rngA.next() < 0.25 ? rngA.range(1.3, 3.0) : rngA.range(0.4, 1.1);
            const nr = w.normalAt(px, pz);
            _e.set(nr.z * 0.5 + rngA.gauss() * 0.1, rngA.next() * Math.PI * 2, -nr.x * 0.5 + rngA.gauss() * 0.1, 'YXZ');
            _q.setFromEuler(_e);
            _p.set(px, liveH(px, pz) - size * 0.22, pz);
            _s.set(size * rngA.range(1.0, 1.5), size * rngA.range(0.55, 0.85), size);
            _m.compose(_p, _q, _s);
            const b = rngA.range(0.86, 1.06);
            _c.setRGB(b, b * 0.97, b * 0.93);
            const bl = blocks[rngA.int(0, 1)];
            if (!w.windOccupied(px, pz)) {
              bl.add(_m, _c);
              if (size > 1.2) blockers.push({ x: px, z: pz, r: size * 0.8 });
            }
          }
          continue;
        }
        if (slope > 0.75) continue;
        const Z = zones(px, pz);
        // cerradão: árvores altas e copas quase se tocando, sub-bosque de arbustos, ipês esparsos
        if (Z.cerradao > 0.3) {
          const k = smoothstep(0.3, 0.8, Z.cerradao);
          if (r < 0.42 * k) {
            const ipe = rngA.next();
            if (ipe < 0.06) {
              const c = rngA.next();
              const L = c < 0.62 ? ipes.amarelo : c < 0.86 ? ipes.roxo : ipes.branco;
              if (put(L, px, pz, rngA.range(1.25, 1.55), rngA.range(1.35, 1.6), rngA.range(0.92, 1.05), 0.03, 0.15, rngA)) blockers.push({ x: px, z: pz, r: 0.55 });
            } else {
              const kind: TwistedKind = ipe < 0.9 ? 'green' : 'purple';
              // cerradão: pequis e paus-terra altos dominam
              const sp = kind === 'green' ? pickSp(px, pz, [0.35, 0.35, 0.05, 0.05, 0.2]) : 'tortuosa';
              const f = sp === 'pequi' ? 0.68 : sp === 'pauterra' ? 0.8 : 1;
              if (put(kind === 'green' ? species[sp] : twisted[kind], px, pz, rngA.range(1.1, 1.55) * f, rngA.range(1.25, 1.6) * (0.85 + 0.15 * f), rngA.range(0.78, 0.98), 0.04, 0.15, rngA)) blockers.push({ x: px, z: pz, r: 0.55 });
            }
          } else if (r < 0.42 * k + 0.3 * k) {
            put(bushes, px, pz, rngA.range(0.7, 1.4), rngA.range(0.9, 1.3), rngA.range(0.78, 0.98), 0.3, 0.1, rngA);
          }
          if (Z.cerradao > 0.6) continue;
        }
        // campo seco: manchas de arvoretas tortas e arbustos baixos (campo cerrado ralo)
        const wood = smoothstep(0.0, 0.5, nA.fbm(px / 60 + 7, pz / 60, 3)) * (1 - Z.dourado);
        // ipês isolados no campo (florada que se vê de longe)
        if (r > 0.995 && Z.dourado < 0.3) {
          const c = rngA.next();
          const L = c < 0.6 ? ipes.amarelo : c < 0.85 ? ipes.roxo : ipes.branco;
          if (put(L, px, pz, rngA.range(1.1, 1.45), rngA.range(1.2, 1.5), rngA.range(0.92, 1.05), 0.04, 0.15, rngA)) blockers.push({ x: px, z: pz, r: 0.5 });
          continue;
        }
        if (r < 0.012 + wood * 0.05) {
          const kind: TwistedKind = rngA.next() < 0.88 ? 'green' : 'pink';
          // campo cerrado: lixeiras e barbatimões baixos, alguns paus-terra
          const sp = kind === 'green' ? pickSp(px, pz, [0.15, 0.03, 0.35, 0.35, 0.12]) : 'tortuosa';
          const f = sp === 'lixeira' || sp === 'barbatimao' ? 1.3 : 1;
          if (put(kind === 'green' ? species[sp] : twisted[kind], px, pz, rngA.range(0.55, 0.95) * f, rngA.range(0.8, 1.0), rngA.range(0.86, 1.04), 0.08, 0.15, rngA)) blockers.push({ x: px, z: pz, r: 0.45 });
        } else if (r < 0.04 + wood * 0.11) {
          put(bushes, px, pz, rngA.range(0.5, 1.1), rngA.range(0.75, 1.05), rngA.range(0.84, 1.04), 0.3, 0.1, rngA);
        }
      }
    }
  }
  });

  // ---------- margens do rio das Areias: seixos, cascalho e blocos (sorteios próprios) ----------
  buildRiverBanks(w, grid, tex, q, out, blockers);

  // ---------- cobertura rasteira (gerada por chunk) ----------
  const cover = new CerradoCover(w, grid, tex, q);
  out.push(...cover.layers);
  return { blockers, cover };
}

/**
 * Cobertura rasteira do cerrado gerada sob demanda por chunk (32 m): touceiras douradas e verdes,
 * capim-flechinha com sementes, chuveirinhos, floradas, ciperáceas nas veredas, bromélias e
 * canelinhas nos lajedos. Cada chunk usa sua própria semente — carregar de novo gera o mesmo chão.
 */
export class CerradoCover {
  readonly layers: InstancedLayer[] = [];
  /**
   * Chão das Areias do Norte: dunas e praias quase nuas (tufos raros), capim dourado e ciperáceas
   * nas clareiras úmidas, touceiras douradas ralas no campo de areia (o solo aparece entre elas).
   */
  /**
   * Ilha do Falcão e costa leste: prado de capim verde nos vales e dourado nas encostas secas,
   * flores nas lavouras abandonadas, pouco capim sob a mata e nenhum na cidade.
   */
  private isleTuft(px: number, pz: number, place: (layer: InstancedLayer, x: number, z: number, sx: number, sy: number, tint: [number, number, number], lean?: number) => void, rng: RNG) {
    const w = this.w, n = this.n;
    const d = w.lakeDistance.sample(px, pz);
    if (d < 1.6 || w.reserved.sample(px, pz) > 0.3 || w.path.sample(px, pz) > 0.4) return;
    const m = w.meadow.sample(px, pz), f = w.forest.sample(px, pz), slope = w.slopeAt(px, pz);
    const shore = smoothstep(1.6, 6, d);
    const keep = (0.35 + 0.5 * m) * shore * (1 - 0.65 * smoothstep(0.4, 0.8, f)) * (1 - smoothstep(0.7, 1.1, slope));
    if (rng.next() > keep) return;
    const gp = n.fbm(px / 34 + 70, pz / 34, 3);
    const fp = n.fbm(px / 18 + 140, pz / 18, 2);
    const r2 = rng.next();
    const fl = smoothstep(0.2, 0.5, fp) * m;
    if (r2 < 0.04 + fl * 0.16) {
      place(this.flowers, px, pz, rng.range(0.7, 1.15), rng.range(0.8, 1.2), [1, 1, 1], 0.3);
      return;
    }
    if (r2 < 0.2) {
      place(this.seedGrass, px, pz, rng.range(0.75, 1.2), rng.range(0.85, 1.3), [1, 0.98, 0.92]);
      return;
    }
    const clump = smoothstep(-0.45, 0.35, n.fbm(px / 7 + 33, pz / 7, 2));
    if (rng.next() > 0.3 + 0.7 * clump) return;
    // seco nas encostas e no alto, verde nos vales cultivados
    const goldK = saturate(0.3 + gp * 0.8 + (slope - 0.25) * 0.6 - m * 0.35);
    const s = rng.range(0.6, 1.05);
    const tone = rng.range(0.88, 1.04);
    if (rng.next() < goldK) place(this.gold[0], px, pz, s, rng.range(0.85, 1.15), [tone, tone * 0.98, tone * 0.9]);
    else place(this.green[0], px, pz, s, rng.range(0.85, 1.2), [tone * 0.94, tone, tone * 0.9]);
  }

  private areiasTuft(px: number, pz: number, place: (layer: InstancedLayer, x: number, z: number, sx: number, sy: number, tint: [number, number, number], lean?: number) => void, rng: RNG) {
    const w = this.w, n = this.n;
    if (w.waterDepth(px, pz) > 0.02) return;
    const dune = w.splatDAt(px, pz, 0), beach = w.splatDAt(px, pz, 1), peat = w.splatDAt(px, pz, 2), rock = w.splatDAt(px, pz, 3);
    const ver = w.vereda.sample(px, pz);
    const r2 = rng.next();
    // lajedo do rio: rocha nua, só um tufo raro nas fendas
    const qz = w.splatCAt(px, pz, 2);
    if (qz > 0.12) {
      if (r2 < 0.04 * (1 - smoothstep(0.12, 0.3, qz))) place(this.gold[0], px, pz, rng.range(0.4, 0.65), rng.range(0.8, 1.05), [1.02, 1, 0.92]);
      return;
    }
    if (beach > 0.4) {
      if (r2 < 0.02) place(this.sedge, px, pz, rng.range(0.6, 0.9), rng.range(0.7, 1.0), [0.95, 1, 0.9]);
      return;
    }
    // vereda: ciperáceas no brejo; capim dourado (hastes douradas, capítulos claros) nas clareiras
    if (ver > 0.4 || peat > 0.35) {
      const clearing = smoothstep(0.1, 0.45, n.fbm(px / 9 + 70, pz / 9, 2));
      if (r2 < 0.45 * clearing) place(this.chuveirinho, px, pz, rng.range(0.85, 1.25), rng.range(0.9, 1.3), [1.32, 1.06, 0.42], 0.15);
      else {
        // brejo: ciperáceas em moitas (densidade por manchas), capim verde baixo e solo úmido entre elas
        const moita = smoothstep(-0.15, 0.45, n.fbm(px / 5 + 13, pz / 5, 2)) * (0.35 + 0.65 * smoothstep(0.3, 0.7, Math.max(peat, ver)));
        const t = rng.range(0.82, 1.0);
        if (r2 < 0.45 * clearing + 0.4 * moita) place(this.sedge, px, pz, rng.range(0.55, 1.2), rng.range(0.6, 1.25), [t * 0.95, t, t * 0.8]);
        else if (r2 < 0.45 * clearing + 0.4 * moita + 0.12) place(this.green[0], px, pz, rng.range(0.45, 0.75), rng.range(0.8, 1.1), [0.92, 0.98, 0.78]);
      }
      return;
    }
    // dunas: só tufos isolados na base; cristas limpas
    if (dune > 0.5) {
      if (r2 < 0.012 * (1 - smoothstep(0.5, 0.9, dune))) place(this.gold[0], px, pz, rng.range(0.45, 0.75), rng.range(0.8, 1.1), [1.02, 1, 0.92]);
      return;
    }
    if (rock > 0.5) {
      if (r2 < 0.05) place(this.bromelia, px, pz, rng.range(0.7, 1.1), rng.range(0.8, 1.1), [1, 0.96, 0.9]);
      return;
    }
    // campos de capim dourado: hastes douradas densas com capítulos claros, entre touceiras baixas
    const Z = this.zones(px, pz);
    if (Z.dourado > 0.25 && dune < 0.3) {
      const k = smoothstep(0.25, 0.7, Z.dourado);
      if (r2 < 0.6 * k) {
        place(this.chuveirinho, px, pz, rng.range(0.85, 1.25), rng.range(0.9, 1.35), [1.45, 1.08, 0.3], 0.12);
        return;
      }
      if (r2 < 0.97 * k) {
        // touceiras douradas (palha clara) entre as hastes
        const t = rng.range(0.95, 1.1);
        place(this.gold[0], px, pz, rng.range(0.5, 0.85), rng.range(0.8, 1.1), [t * 1.18, t * 1.0, t * 0.55]);
        return;
      }
      return;
    }
    // cerradão: chão sombreado com folhiço, pouco capim
    if (Z.cerradao > 0.5 && r2 > 0.3) return;
    // campo de areia: touceiras douradas em manchas, chão aparecendo
    const clump = smoothstep(-0.3, 0.4, n.fbm(px / 8 + 31, pz / 8, 2)) * (1 - dune * 1.4);
    if (r2 > 0.55 * clump) return;
    const tone = rng.range(0.9, 1.08);
    if (rng.next() < 0.82) place(this.gold[0], px, pz, rng.range(0.55, 1.0), rng.range(0.8, 1.15), [tone * 1.04, tone, tone * 0.9]);
    else place(this.seedGrass, px, pz, rng.range(0.7, 1.1), rng.range(0.8, 1.2), [1.04, 1, 0.9]);
  }

  private gold: InstancedLayer[];
  private green: InstancedLayer[];
  private seedGrass: InstancedLayer;
  private chuveirinho: InstancedLayer;
  private flowers: InstancedLayer;
  private sedge: InstancedLayer;
  private bromelia: InstancedLayer;
  private n: Simplex2;
  private zones = makeAreiasZones();
  private density: number;
  /** chunks gerados (índice → camadas tocadas) */
  readonly loaded = new Set<number>();
  /** chunks da grade que têm Chapada */
  readonly candidates: Int32Array;
  /** Fileiras de chunks acrescentadas ao norte pelas Areias (semente relativa à borda antiga). */
  private readonly jLegacy = Math.round((MAP.legacyZ0 - MAP.bounds.z0) / MAP.chunkSize);
  /** raio de geração (m) */
  readonly radius: number;

  constructor(
    private w: WorldMap,
    private grid: ChunkGrid,
    tex: GameTextures,
    q: QualitySettings,
  ) {
    const near = createGroundCoverMaterials(tex, q, [62, 85], tex.cerrado);
    const far = createGroundCoverMaterials(tex, q, [110, 150], tex.cerrado);
    this.radius = 160;
    this.density = q.groundCoverDensity;
    this.n = new Simplex2(MAP.seed + 821);
    const mk = (name: string, lods: { g: THREE.BufferGeometry; d: number; far?: boolean }[], shadowLods = 0) => {
      const l = new InstancedLayer(
        `ground.cerrado.${name}`,
        lods.map((L) => ({ parts: [{ geometry: L.g, material: L.far ? far.mat : near.mat, depthMaterial: near.depth }], maxDistance: L.d })),
        grid,
        { castShadow: shadowLods > 0, useColor: true, shadowLods, streamed: true },
      );
      this.layers.push(l);
      return l;
    };
    const tus = (cell: number, top: number, seed: number) =>
      mk(`touceira.${cell}.${seed}`, [
        { g: tussock(cell, top, seed, 0, cerradoRect), d: 38 },
        { g: tussock(cell, top, seed, 1, cerradoRect), d: 85 },
        { g: tussock(cell, top, seed, 2, cerradoRect), d: 150, far: true },
      ]);
    this.gold = [tus(CCELL.grassGold, CCELL.grassTopGold, 1700)];
    this.green = [tus(CCELL.grassGreen, CCELL.grassTopGreen, 1702)];
    this.seedGrass = mk('capimSemente', [{ g: cerradoTuft(CCELL.grassSeed, 0.8, 0.95, 3, 1710, 0.16), d: 70 }]);
    this.chuveirinho = mk('chuveirinho', [{ g: cerradoTuft(CCELL.chuveirinho, 0.55, 0.6, 2, 1711, 0.1), d: 75 }]);
    this.flowers = mk('floradas', [{ g: cerradoTuft(CCELL.fieldFlowers, 0.6, 0.5, 2, 1712), d: 60 }]);
    this.sedge = mk('ciperaceas', [{ g: cerradoTuft(CCELL.veredaSedge, 0.75, 0.9, 3, 1713, 0.12), d: 80 }]);
    this.bromelia = mk('bromelia', [{ g: cerradoTuft(CCELL.bromelia, 0.55, 0.42, 3, 1714, 0.04), d: 55 }]);
    // chunks com Chapada
    const cand: number[] = [];
    for (let j = 0; j < grid.nz; j++)
      for (let i = 0; i < grid.nx; i++) {
        const x0 = grid.x0 + i * grid.size, z0 = grid.z0 + j * grid.size;
        let any = false;
        for (let s = 0; s <= 4 && !any; s++) for (let t = 0; t <= 4 && !any; t++) any = Math.max(w.chapada.sample(x0 + (s / 4) * grid.size, z0 + (t / 4) * grid.size), w.areias.sample(x0 + (s / 4) * grid.size, z0 + (t / 4) * grid.size)) > 0.3;
        // Mar do Falcão: costa leste do continente e a ilha (capim e flores próprios)
        if (x0 >= MAP.legacyX1)
          for (let s = 0; s <= 4 && !any; s++) for (let t = 0; t <= 4 && !any; t++) any = w.lakeDistance.sample(x0 + (s / 4) * grid.size, z0 + (t / 4) * grid.size) > 1.5;
        if (any) cand.push(j * grid.nx + i);
      }
    this.candidates = Int32Array.from(cand);
  }

  /** Gera a cobertura de um chunk (determinística). */
  load(c: number) {
    if (this.loaded.has(c)) return;
    this.loaded.add(c);
    const g = this.grid, w = this.w, n = this.n;
    const i = c % g.nx, j = Math.floor(c / g.nx);
    const x0 = g.x0 + i * g.size, z0 = g.z0 + j * g.size;
    // semente pela fileira relativa à borda norte anterior às Areias (chunks antigos não mudam)
    const rng = new RNG(hash2(i, j - this.jLegacy, MAP.seed + 830) * 4294967296);
    const buf = new Map<InstancedLayer, { m: number[]; c: number[] }>();
    const place = (layer: InstancedLayer, x: number, z: number, sx: number, sy: number, tint: [number, number, number], lean = 0.4) => {
      const h = w.heightAt(x, z);
      const nr = w.normalAt(x, z);
      _e.set(nr.z * lean + rng.gauss() * 0.05, rng.next() * Math.PI * 2, -nr.x * lean + rng.gauss() * 0.05, 'YXZ');
      _q.setFromEuler(_e);
      _p.set(x, h - 0.03, z);
      _s.set(sx, sy, sx * rng.range(0.85, 1.15));
      _m.compose(_p, _q, _s);
      let b = buf.get(layer);
      if (!b) buf.set(layer, (b = { m: [], c: [] }));
      for (let k = 0; k < 16; k++) b.m.push(_m.elements[k]);
      b.c.push(tint[0], tint[1], tint[2]);
    };
    const step = 0.8 / Math.sqrt(this.density);
    for (let z = z0; z < z0 + g.size; z += step) {
      for (let x = x0; x < x0 + g.size; x += step) {
        const px = x + rng.next() * step, pz = z + rng.next() * step;
        const r = rng.next();
        const M = w.areias.sample(px, pz);
        const C = Math.max(w.chapada.sample(px, pz), M);
        if (C < 0.3 && x0 >= MAP.legacyX1) {
          this.isleTuft(px, pz, place, rng);
          continue;
        }
        if (C < 0.3 || r > C) continue;
        if (w.path.sample(px, pz) > 0.4 || w.reserved.sample(px, pz) > 0.3 || w.windOccupied(px, pz, 0.2)) continue;
        if (M > 0.5) {
          this.areiasTuft(px, pz, place, rng);
          continue;
        }
        const d = w.lakeDistance.sample(px, pz);
        if (d < 1.5) continue;
        const ver = w.vereda.sample(px, pz);
        const rup = w.rupestre.sample(px, pz);
        const gp = n.fbm(px / 34, pz / 34, 3);
        const fp = n.fbm(px / 18 + 40, pz / 18, 2);
        const r2 = rng.next();
        // vereda: ciperáceas e capim verde alto no brejo
        if (ver > 0.45) {
          if (r2 < 0.5 * smoothstep(0.45, 0.8, ver)) place(this.sedge, px, pz, rng.range(0.8, 1.3), rng.range(0.9, 1.3), [0.92, 1, 0.9]);
          else if (r2 < 0.75) place(this.green[0], px, pz, rng.range(0.5, 0.8), rng.range(0.9, 1.25), [0.9, 1.02, 0.86]);
          continue;
        }
        // lajedo/campo rupestre: menos capim, bromélias, chuveirinhos
        if (rup > 0.4 && r2 < 0.35) {
          const k = rng.next();
          if (k < 0.3) place(this.bromelia, px, pz, rng.range(0.7, 1.3), rng.range(0.8, 1.2), [1, 1, 1]);
          else if (k < 0.65) place(this.chuveirinho, px, pz, rng.range(0.8, 1.2), rng.range(0.85, 1.2), [1, 1, 1], 0.2);
          continue;
        }
        if (rup > 0.55 && r2 < 0.7) continue;
        // floradas em manchas (sempre-vivas, flores do campo) e chuveirinhos nos campos úmidos
        const fl = smoothstep(0.25, 0.55, fp);
        if (r2 < 0.05 + fl * 0.12) {
          if (rng.next() < 0.6) place(this.flowers, px, pz, rng.range(0.7, 1.15), rng.range(0.8, 1.2), [1, 1, 1], 0.3);
          else place(this.chuveirinho, px, pz, rng.range(0.8, 1.25), rng.range(0.9, 1.25), [1, 1, 1], 0.2);
          continue;
        }
        if (r2 < 0.2 + fl * 0.12) {
          place(this.seedGrass, px, pz, rng.range(0.75, 1.2), rng.range(0.85, 1.3), [1, 1, 1]);
          continue;
        }
        // touceiras: verde e dourado misturados em manchas
        const goldK = saturate(0.55 + gp * 0.9 + (w.slopeAt(px, pz) - 0.3) * 0.3);
        // touceiras agrupadas (moitas e clareiras de capim baixo), nunca em grade
        const clump = smoothstep(-0.45, 0.35, n.fbm(px / 7 + 13, pz / 7, 2));
        // falhas de solo exposto (1,5–4 m) entre as manchas de capim: laterita/areia aparecem
        const bare = smoothstep(0.12, 0.42, n.fbm(px / 3.1 + 91, pz / 3.1 - 17, 2)) * (0.6 + 0.4 * smoothstep(0.2, 0.9, w.slopeAt(px, pz) + rup));
        if (rng.next() > (0.25 + 0.75 * clump) * (1 - 0.9 * bare)) continue;
        const s = rng.range(0.6, 1.1) * (0.85 + 0.3 * smoothstep(-0.3, 0.4, -gp));
        const tone = rng.range(0.88, 1.06);
        if (rng.next() < goldK) place(this.gold[0], px, pz, s, rng.range(0.85, 1.2), [tone, tone, tone * 0.96]);
        else place(this.green[0], px, pz, s, rng.range(0.85, 1.2), [tone * 0.96, tone, tone * 0.94]);
      }
    }
    for (const [layer, b] of buf) layer.setChunk(c, new Float32Array(b.m), new Float32Array(b.c), b.c.length / 3);
  }

  unload(c: number) {
    if (!this.loaded.delete(c)) return;
    for (const l of this.layers) l.clearChunk(c);
  }

  /** Instâncias residentes na CPU (diagnóstico). */
  residentInstances() {
    let k = 0;
    for (const l of this.layers) k += l.streamedCount;
    return k;
  }
}
