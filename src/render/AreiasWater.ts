import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { MAP } from '../world/MapConfig';
import { Polyline, makeAreiasHeight, type RiverQ, type StreamQ } from '../world/Areias';
import { smoothstep } from '../utils/math';
import { Water } from './Water';
import { riverStones } from '../vegetation/RiverBanks';

/**
 * Águas das Areias do Norte, com o mesmo material dos lagos (`Water`), numa única malha:
 * - rio: fita que acompanha o nível do leito (declive real), corrente por mapa de fluxo com
 *   velocidade pelo declive (mais rápida na corredeira, mais lenta junto às margens), espuma na
 *   corredeira; continua além da borda jogável até o horizonte;
 * - córregos: fita estreita da nascente (vereda) à foz, com os mesmos níveis do relevo (`Stream`).
 */
export function createAreiasWaters(world: WorldMap, tex: GameTextures, q: QualitySettings): THREE.Object3D[] {
  const { river, streams } = makeAreiasHeight();
  const rq: RiverQ = { d: 0, s: 0, side: 0, lvl: 0, w: 0, lvlW: 0 };
  const sq: StreamQ = { d: 0, s: 0, lvl: 0, w: 0 };

  const pos: number[] = [], flow: number[] = [], idx: number[] = [];
  /** fita ao longo de uma linha: `at(s)` → centro, nível, meia-largura, velocidade, espuma */
  const ribbon = (len: number, step: number, at: (s: number) => { x: number; z: number; tx: number; tz: number; y: number; hw: number; spd: number; foam: number } | null) => {
    const cols = 5;
    let prev = -1;
    for (let s = 0; s <= len + 1e-3; s += step) {
      const p = at(Math.min(s, len));
      if (!p) {
        prev = -1;
        continue;
      }
      const base = pos.length / 3;
      for (let c = 0; c < cols; c++) {
        const o = (c / (cols - 1)) * 2 - 1;
        const nx = -p.tz, nz = p.tx;
        pos.push(p.x + nx * o * p.hw, p.y, p.z + nz * o * p.hw);
        // mais lenta junto às margens
        const v = p.spd * (1 - 0.55 * o * o);
        flow.push(p.tx * v, p.tz * v, p.foam * (1 - 0.6 * o * o));
      }
      if (prev >= 0)
        for (let c = 0; c < cols - 1; c++) {
          const a = prev + c, b = prev + c + 1, d = base + c, e = base + c + 1;
          // face para cima (normal +Y): prev → próxima fileira no sentido da corrente
          idx.push(a, b, d, b, e, d);
        }
      prev = base;
    }
  };

  // ---- rio: do olho d'água ao horizonte
  const L = river.line;
  // tangente suavizada (as quinas da polilinha não dobram a fita)
  const tangent = (pl: Polyline, s: number) => {
    const a = pl.at(Math.max(0, s - 3)), b = pl.at(Math.min(pl.length, s + 3));
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  const xMax = MAP.bounds.x1 + 520;
  const [r0, r1] = river.rapidsS;
  ribbon(L.length, 1.5, (s) => {
    const { x, z } = L.at(s);
    if (x > xMax) return null;
    const { lvl, w } = river.levelAtS(s);
    const [tx, tz] = tangent(L, s);
    const slope = Math.max(0, river.levelAtS(Math.max(0, s - 4)).lvl - river.levelAtS(s + 4).lvl) / 8;
    const foam = smoothstep(r0 - 6, r0 + 2, s) * smoothstep(r1 + 14, r1 + 2, s);
    return { x, z, tx, tz, y: lvl, hw: w + 2.2, spd: Math.min(2.8, 0.35 + slope * 32), foam };
  });
  // ---- córregos (da nascente à foz; a ponta entra um pouco no rio)
  for (const S of streams) {
    const Ls = S.length;
    ribbon(Ls + 2, 1, (s) => {
      if (s < 5) return null;
      const p = S.line.at(Math.min(s, Ls));
      const [tx, tz] = tangent(S.line, Math.min(s, Ls));
      const ext = Math.max(0, s - Ls);
      const slope = Math.max(0, S.levelAtS(s - 4) - S.levelAtS(s + 4)) / 8;
      return { x: p.x + tx * ext, z: p.z + tz * ext, tx, tz, y: S.levelAtS(s), hw: S.widthAtS(s) + 0.55, spd: Math.min(1.2, 0.3 + slope * 40), foam: 0 };
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const bb = geo.boundingBox!;
  const B = MAP.bounds;
  const box = { x0: Math.max(B.x0, bb.min.x), x1: Math.min(B.x1, bb.max.x), z0: Math.max(B.z0, bb.min.z), z1: Math.min(B.z1, bb.max.z) };
  const levelAt = (x: number, z: number) => {
    river.query(x, z, rq);
    let lv = rq.lvl, best = rq.d - rq.w;
    for (const S of streams) if (S.query(x, z, sq) && sq.d - sq.w < best) {
      best = sq.d - sq.w;
      lv = sq.lvl;
    }
    return lv;
  };
  // espuma das pedras que afloram (ou quase): colarinho + esteira rio abaixo pela corrente local
  const stones = riverStones(world).filter((s) => s.r >= 0.18 && s.y + s.sy * 0.95 > s.lvl - 0.14 && s.y - s.sy * 0.4 < s.lvl);
  const cell = new Map<number, typeof stones>();
  const ck = (ix: number, iz: number) => ix * 92821 + iz;
  for (const s of stones) {
    const ix = Math.floor(s.x / 4), iz = Math.floor(s.z / 4);
    const c = cell.get(ck(ix, iz));
    if (c) c.push(s);
    else cell.set(ck(ix, iz), [s]);
  }
  const foam = (x: number, z: number) => {
    const ix = Math.floor(x / 4), iz = Math.floor(z / 4);
    let f = 0;
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        const c = cell.get(ck(ix + a, iz + b));
        if (!c) continue;
        for (const s of c) {
          const dx = x - s.x, dz = z - s.z;
          const R = Math.max(s.sx, s.sz);
          const dist = Math.hypot(dx, dz) - R * 0.98;
          if (dist > 7) continue;
          const em = smoothstep(-0.14, 0.06, s.y + s.sy * 0.95 - s.lvl);
          const sp = 0.45 + 0.55 * Math.min(1, s.spd / 1.3);
          const ring = dist < 0 ? 0.7 : Math.exp(-dist / (0.22 + 0.1 * sp));
          const along = dx * s.fx + dz * s.fz, lat = Math.abs(-dx * s.fz + dz * s.fx);
          let wake = 0;
          if (along > 0) {
            const wd = R * 0.75 + along * 0.2;
            wake = Math.exp(-along / (1.0 + s.spd * 1.8)) * Math.exp(-(lat * lat) / (wd * wd)) * 0.8;
          }
          f = Math.max(f, Math.max(ring, wake) * em * sp);
        }
      }
    return f;
  };
  const riverW = new Water(world, tex, q, { name: 'water.rio', geometry: geo, levelAt, box, clear: true, foam });
  return [riverW.mesh];
}
