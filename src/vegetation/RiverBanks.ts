import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { AREIAS, MAP } from '../world/MapConfig';
import { River, makeAreiasHeight, type RiverQ, type StreamQ } from '../world/Areias';
import { RNG } from '../utils/random';
import { Simplex2 } from '../utils/noise';
import { smoothstep } from '../utils/math';
import { ChunkGrid, InstancedLayer } from '../render/InstancedLayer';
import { createRockMaterial, type WetLevel } from '../render/Materials';
import { rockGeometry } from './PlantGeometry';

/**
 * Margens do rio das Areias do Norte (Jalapão): pedras roladas, cascalho e blocos de arenito.
 *
 * - cascalho e seixos rolados (arredondados pela corrente, sem quinas) em bancos ao longo das duas
 *   margens, mais densos onde o ruído forma aglomerados e no lado de fora das curvas; na praia só
 *   uma franja de cascalho miúdo na linha d'água;
 * - pedras maiores e blocos de arenito caídos do barranco, alguns dentro d'água;
 * - corredeira: lajes e blocos de arenito atravessando o leito, aflorando entre a espuma;
 * - córregos: seixos esparsos no leito raso.
 *
 * A lista (`riverStones`) é pura, determinística e com sorteios próprios (as sequências aprovadas da
 * vegetação não mudam); o rio (`AreiasWater`) a usa para a espuma/esteira atrás das pedras que
 * afloram e a vegetação para as camadas instanciadas e os bloqueios da navegação.
 */
export interface RiverStone {
  x: number;
  z: number;
  /** base (m) e nível d'água local */
  y: number;
  lvl: number;
  /** meio-tamanho horizontal (m) e escalas */
  r: number;
  sx: number;
  sy: number;
  sz: number;
  yaw: number;
  /** 0 seixo arredondado, 1 bloco/laje de arenito */
  kind: 0 | 1;
  /** tom (multiplica o material) */
  tint: [number, number, number];
  /** direção da corrente (unitária) e velocidade (m/s) — para a esteira */
  fx: number;
  fz: number;
  spd: number;
}

let _cache: { w: WorldMap; stones: RiverStone[] } | null = null;

/** Pedras do rio e dos córregos (calculadas uma vez por mundo). */
export function riverStones(w: WorldMap): RiverStone[] {
  if (_cache && _cache.w === w) return _cache.stones;
  const out: RiverStone[] = [];
  const rng = new RNG(MAP.seed + 977);
  const n = new Simplex2(MAP.seed + 978);
  const { river, streams } = makeAreiasHeight();
  const L = river.line;
  // borda leste antiga: as pedras sorteadas além dela ficariam fora da sequência aprovada
  const B = { ...MAP.bounds, x1: MAP.legacyX1 };
  const [r0, r1] = river.rapidsS;
  // espaçamento: hash espacial de 1 m com o raio de cada pedra
  const hash = new Map<number, RiverStone[]>();
  const key = (ix: number, iz: number) => ix * 73856093 + iz * 19349663;
  const fits = (x: number, z: number, r: number) => {
    const ix = Math.floor(x), iz = Math.floor(z), R = Math.ceil(r + 2.2);
    for (let a = -R; a <= R; a++)
      for (let b = -R; b <= R; b++) {
        const c = hash.get(key(ix + a, iz + b));
        if (c) for (const o of c) if (Math.hypot(o.x - x, o.z - z) < (o.r + r) * 0.82) return false;
      }
    return true;
  };
  const free = (x: number, z: number) =>
    x > B.x0 + 2 && x < B.x1 - 2 && z > B.z0 + 2 && z < B.z1 - 2 && w.areias.sample(x, z) > 0.5 && w.path.sample(x, z) < 0.05 && (!w.bridges.length || w.bridgeAt(x, z) === null) && w.reserved.sample(x, z) < 0.02;
  const tones = {
    // seixos: quartzo leitoso, arenito avermelhado, laterita, cinza
    pebble: [
      [1.0, 0.98, 0.94],
      [0.92, 0.74, 0.6],
      [0.72, 0.5, 0.36],
      [0.78, 0.76, 0.72],
      [0.98, 0.88, 0.72],
    ] as [number, number, number][],
  };
  const put = (s: Omit<RiverStone, 'fx' | 'fz' | 'spd'>, tx: number, tz: number, spd: number) => {
    if (!fits(s.x, s.z, s.r)) return false;
    const st: RiverStone = { ...s, fx: tx, fz: tz, spd };
    out.push(st);
    const k = key(Math.floor(s.x), Math.floor(s.z));
    const c = hash.get(k);
    if (c) c.push(st);
    else hash.set(k, [st]);
    return true;
  };

  const bx = AREIAS.beach.at[0], bz = AREIAS.beach.at[1], br = AREIAS.beach.r;
  const STEP = 0.55;
  for (let s = 2; s < L.length; s += STEP) {
    const p = L.at(s);
    if (p.x > B.x1 - 2) break;
    const a = L.at(Math.max(0, s - 3)), b2 = L.at(Math.min(L.length, s + 3));
    let tx = b2.x - a.x, tz = b2.z - a.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const nx = -tz, nz = tx;
    const { lvl } = river.levelAtS(s);
    const rap = smoothstep(r0 - 10, r0, s) * smoothstep(r1 + 16, r1 + 2, s);
    const slope = Math.max(0, river.levelAtS(Math.max(0, s - 4)).lvl - river.levelAtS(s + 4).lvl) / 8;
    const spd = Math.min(2.8, 0.35 + slope * 32);
    // lado de fora da curva (barranco que a corrente escava): mais pedras grandes
    const c0 = L.at(Math.max(0, s - 12)), c1 = L.at(Math.min(L.length, s + 12));
    const turn = Math.sign((p.x - c0.x) * (c1.z - p.z) - (p.z - c0.z) * (c1.x - p.x));
    for (const side of [-1, 1]) {
      const hw = river.widthAtS(s, side);
      const sx0 = p.x + nx * side * hw, sz0 = p.z + nz * side * hw;
      const beachK = 1 - smoothstep(br * 0.7, br * 1.15, Math.hypot(sx0 - bx, sz0 - bz));
      const outer = side === -turn ? 1 : 0;
      const clump = smoothstep(-0.2, 0.35, n.fbm(s / 16 + side * 37, side * 11, 3)) * 0.85 + 0.15;
      const reach = 0.55 * clump * (1 - beachK * 0.85) * (1 + rap * 0.8);
      // 2 tentativas por passo e por margem (sorteios sempre consumidos: o padrão não "escorrega")
      for (let k = 0; k < 2; k++) {
        const r = rng.next(), u = rng.next(), o = rng.gauss(), q = rng.next(), yaw = rng.next() * Math.PI * 2, tn = rng.int(0, 4), v = rng.next();
        if (r > reach) continue;
        // posição lateral: concentrada na linha d'água, um pouco para dentro e para a margem seca
        const off = hw + o * (0.9 + outer * 0.4) + 0.35 + beachK * 0.6;
        const x = sx0 + nx * side * (off - hw) + tx * (u - 0.5) * STEP, z = sz0 + nz * side * (off - hw) + tz * (u - 0.5) * STEP;
        if (!free(x, z)) continue;
        const g = w.heightAt(x, z);
        const depth = lvl - g;
        if (depth > 0.75 + rap * 0.6) continue;
        // tamanho: seixos, pedras médias, raramente blocos (mais no lado de fora e na corredeira)
        let size: number, kind: 0 | 1 = 0;
        if (beachK > 0.4) size = 0.07 + q * 0.12;
        else if (q < 0.55) size = 0.1 + v * 0.16;
        else if (q < 0.9 - outer * 0.08 - rap * 0.2) size = 0.28 + v * 0.34;
        else {
          size = 0.7 + v * (0.9 + outer * 0.5 + rap * 0.8);
          kind = v > 0.45 ? 1 : 0;
        }
        const flat = kind === 1 ? 0.45 + q * 0.2 : 0.48 + v * 0.22;
        const tint = kind === 1 ? ([0.95 + v * 0.08, 0.9 + v * 0.06, 0.86] as [number, number, number]) : tones.pebble[tn];
        put({ x, z, y: g - size * flat * 0.3, lvl, r: size, sx: size * (1.05 + u * 0.35), sy: size * flat, sz: size, yaw, kind, tint }, tx, tz, spd);
      }
    }
    // dentro do leito: blocos esparsos; na corredeira, lajes atravessadas e blocos aflorando
    {
      const r = rng.next(), o = rng.next() * 2 - 1, q = rng.next(), yaw = rng.next(), v = rng.next();
      const pin = 0.012 + rap * 0.55;
      if (r < pin) {
        const ow = river.widthAtS(s, o < 0 ? -1 : 1) * 0.92;
        const x = p.x + nx * o * ow, z = p.z + nz * o * ow;
        if (free(x, z)) {
          const g = w.heightAt(x, z);
          const size = rap > 0.3 ? 0.55 + q * 1.3 : 0.45 + q * 0.8;
          const kind: 0 | 1 = rap > 0.3 && v < 0.7 ? 1 : v < 0.3 ? 1 : 0;
          // laje: comprida e baixa, deitada atravessando a corrente
          const flat = kind === 1 ? 0.32 + v * 0.25 : 0.55 + v * 0.2;
          const ang = kind === 1 && rap > 0.3 ? Math.atan2(nx, nz) + (yaw - 0.5) * 0.7 : yaw * Math.PI * 2;
          put({ x, z, y: g - size * flat * 0.25, lvl, r: size, sx: size * (kind === 1 ? 1.6 : 1.15), sy: size * flat, sz: size, yaw: ang, kind, tint: kind === 1 ? [0.97, 0.9, 0.84] : tones.pebble[Math.floor(v * 5) % 5] }, tx, tz, spd);
        }
      }
    }
  }
  // degraus: blocos de rocha nas pontas da soleira e caídos no poço logo abaixo (sorteio próprio)
  {
    const rd = new RNG(MAP.seed + 979);
    for (const d of river.drops) {
      const p = L.at(d.s);
      if (p.x > B.x1 - 2) continue;
      const nx = -p.tz, nz = p.tx;
      const n0 = 2 + Math.round(Math.min(1, d.h / 0.4) * 3);
      for (let k = 0; k < n0; k++) {
        const side = rd.next() < 0.5 ? -1 : 1, q = rd.next(), v = rd.next(), yaw = rd.next() * Math.PI * 2;
        const pool = k >= n0 - 1;
        const ss = pool ? d.s + d.len * 0.5 + 2 + q * 6 : d.s - d.len * 0.5 - q * 2.5;
        const hw = river.widthAtS(ss, side);
        const off = pool ? hw * (0.55 + v * 0.4) : hw * (0.72 + v * 0.35);
        const pp = L.at(ss);
        const x = pp.x + nx * side * off, z = pp.z + nz * side * off;
        if (!free(x, z)) continue;
        const g = w.heightAt(x, z);
        const size = 0.55 + q * 0.9;
        const flat = 0.4 + v * 0.25;
        put({ x, z, y: g - size * flat * 0.25, lvl: river.levelAtS(ss).lvl, r: size, sx: size * 1.35, sy: size * flat, sz: size, yaw, kind: 1, tint: [0.9 + v * 0.08, 0.86, 0.82] }, p.tx, p.tz, 1.6);
      }
    }
  }
  // córregos: seixos no leito raso e na margem
  const sq: StreamQ = { d: 0, s: 0, lvl: 0, w: 0 };
  void sq;
  for (const S of streams) {
    for (let s = 6; s < S.length; s += 0.7) {
      const p = S.line.at(s);
      const hw = S.widthAtS(s);
      const lvl = S.levelAtS(s);
      const r = rng.next(), o = rng.gauss(), q = rng.next(), yaw = rng.next() * Math.PI * 2, tn = rng.int(0, 4);
      if (r > 0.3 * (0.4 + 0.6 * smoothstep(-0.2, 0.3, n.fbm(s / 10 + 90, 3, 2)))) continue;
      const nx = -p.tz, nz = p.tx;
      const off = o * (hw + 0.5);
      const x = p.x + nx * off, z = p.z + nz * off;
      if (!free(x, z)) continue;
      const g = w.heightAt(x, z);
      const size = 0.08 + q * q * 0.32;
      put({ x, z, y: g - size * 0.15, lvl, r: size, sx: size * 1.2, sy: size * 0.55, sz: size, yaw, kind: 0, tint: tones.pebble[tn] }, p.tx, p.tz, 0.5);
    }
  }
  _cache = { w, stones: out };
  return out;
}

/** Nível d'água (rio e córregos) numa textura (R8: 12 m + v·20 m; 0 = sem água) para a umidade das pedras. */
export function riverWetLevel(): WetLevel {
  const A = AREIAS;
  const res = 0.5;
  const x0 = A.x0, z0 = A.z0, W = A.x1 - A.x0, D = A.z1 - A.z0;
  const tw = Math.ceil(W * res), th = Math.ceil(D * res);
  const data = new Uint8Array(tw * th);
  const river = new River();
  const { streams } = makeAreiasHeight();
  const rq: RiverQ = { d: 0, s: 0, side: 0, lvl: 0, w: 0, lvlW: 0 };
  const sq: StreamQ = { d: 0, s: 0, lvl: 0, w: 0 };
  for (let j = 0; j < th; j++)
    for (let i = 0; i < tw; i++) {
      const x = x0 + (i + 0.5) / res, z = z0 + (j + 0.5) / res;
      river.query(x, z, rq);
      let lv = rq.d < rq.w + 9 ? rq.lvl : -1;
      let best = rq.d - rq.w;
      for (const S of streams)
        if (S.query(x, z, sq) && sq.d - sq.w < Math.min(best, 4)) {
          best = sq.d - sq.w;
          lv = sq.lvl;
        }
      data[j * tw + i] = lv < 0 ? 0 : Math.max(1, Math.min(255, Math.round(((lv - 12) / 20) * 255)));
    }
  const tex = new THREE.DataTexture(data, tw, th, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, min: new THREE.Vector2(x0, z0), size: new THREE.Vector2(tw / res, th / res) };
}

/** Seixo rolado: elipsoide com ondulações suaves (sem quinas), base levemente achatada. */
function pebbleGeometry(seed: number, detail: number): THREE.BufferGeometry {
  const rng = new RNG(seed);
  const noise = new Simplex2(seed * 5 + 1);
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const sx = rng.range(0.9, 1.2), sz = rng.range(0.8, 1.0);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const k = noise.fbm(v.x * 0.9 + 2, v.y * 0.9 + v.z * 0.7, 3) * 0.14 + noise.noise(v.x * 2.2, v.z * 2.2 + v.y) * 0.03;
    v.multiplyScalar(1 + k);
    v.set(v.x * sx, v.y, v.z * sz);
    if (v.y < -0.55) v.y = -0.55 + (v.y + 0.55) * 0.3;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // oclusão por vértice: base escura (assentada no chão), topo claro
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ao = 0.5 + 0.5 * Math.min(1, Math.max(0, (pos.getY(i) + 0.5) / 1.2));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/**
 * Camadas instanciadas das pedras (seixos sem sombra e com distância curta; pedras/blocos com
 * sombra) e bloqueios da navegação das maiores fora d'água.
 */
export function buildRiverBanks(w: WorldMap, grid: ChunkGrid, tex: GameTextures, q: QualitySettings, out: InstancedLayer[], blockers: { x: number; z: number; r: number }[]) {
  const stones = riverStones(w);
  const wet = riverWetLevel();
  const [d0] = q.treeLodDistances;
  const quartz = createRockMaterial(tex, 0, undefined, { albedo: tex.terrainAlbedo3, normal: tex.terrainNormal3, layer: 2, scale: 1.6 }, wet);
  const sandstone = createRockMaterial(tex, 0.03, undefined, { albedo: tex.terrainAlbedo3, normal: tex.terrainNormal3, layer: 7, scale: 3.5 }, wet);
  const layer = (name: string, geo: (d: number) => THREE.BufferGeometry, mat: THREE.Material, near: number, far: number, shadow: boolean) => {
    const l = new InstancedLayer(
      `areias.rio.${name}`,
      [
        { parts: [{ geometry: geo(3), material: mat }], maxDistance: near },
        { parts: [{ geometry: geo(1), material: mat }], maxDistance: far },
      ],
      grid,
      { castShadow: shadow, useColor: true, shadowLods: 1 },
    );
    out.push(l);
    return l;
  };
  const small = [0, 1, 2].map((v) => layer(`seixo.${v}`, (d) => pebbleGeometry(2100 + v, Math.min(d, 2)), quartz, 45, 140, false));
  const mid = [0, 1].map((v) => layer(`pedra.${v}`, (d) => pebbleGeometry(2150 + v, d), quartz, d0 * 0.6, 320, true));
  const blocks = [0, 1].map((v) => layer(`bloco.${v}`, (d) => rockGeometry(2200 + v, d === 3 ? 4 : 2), sandstone, d0, Infinity, true));
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), qt = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), c = new THREE.Color();
  stones.forEach((st, i) => {
    const nr = w.normalAt(st.x, st.z);
    const tilt = st.kind === 1 ? 0.6 : 0.8;
    e.set(nr.z * tilt + Math.sin(i * 1.7) * 0.06, st.yaw, -nr.x * tilt + Math.cos(i * 2.3) * 0.06, 'YXZ');
    qt.setFromEuler(e);
    p.set(st.x, st.y, st.z);
    s.set(st.sx, st.sy, st.sz);
    m.compose(p, qt, s);
    c.setRGB(st.tint[0], st.tint[1], st.tint[2]);
    const L = st.kind === 1 ? blocks[i % 2] : st.r < 0.27 ? small[i % 3] : mid[i % 2];
    L.add(m, c);
    // as maiores fora d'água bloqueiam a passagem (dentro d'água o leito fundo já bloqueia)
    if (st.r > 0.5 && st.lvl - w.heightAt(st.x, st.z) < 0.5) blockers.push({ x: st.x, z: st.z, r: st.r * 0.75 });
  });
}
