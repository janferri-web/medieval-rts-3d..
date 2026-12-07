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
  const rq: RiverQ = { d: 0, s: 0, side: 0, lvl: 0, w: 0, lvlW: 0, wc: 0 };
  const sq: StreamQ = { d: 0, s: 0, lvl: 0, w: 0 };

  const pos: number[] = [], flow: number[] = [], idx: number[] = [];
  /** fita ao longo de uma linha: `at(s)` → centro, nível, meia-largura, velocidade, espuma */
  const ribbon = (len: number, step: number, at: (s: number) => { x: number; z: number; tx: number; tz: number; y: number; hw: number; hwL?: number; spd: number; foam: number } | null) => {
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
        const hw = o < 0 && p.hwL !== undefined ? p.hwL : p.hw;
        pos.push(p.x + nx * o * hw, p.y, p.z + nz * o * hw);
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
  /** estado da água na posição s do eixo: velocidade (declive local + estreitamento) e espuma */
  const flowAt = (s: number) => {
    const { lvl, w } = river.levelAtS(s);
    const wL = river.widthAtS(s, -1), wR = river.widthAtS(s, 1);
    const slope = Math.max(0, river.levelAtS(Math.max(0, s - 1.5)).lvl - river.levelAtS(s + 1.5).lvl) / 3;
    const slopeW = Math.max(0, river.levelAtS(Math.max(0, s - 5)).lvl - river.levelAtS(s + 5).lvl) / 10;
    const narrow = Math.min(1.5, (2 * w) / Math.max(1, wL + wR));
    // espuma: corredeira, face de cada degrau e água aerada no poço logo abaixo (decai rio abaixo)
    const dn = river.dropNear(s);
    const fall = Math.min(1, dn.h / 0.3);
    const hl = dn.len * 0.5;
    const cascade = fall * (dn.ds > -hl - 0.4 ? (dn.ds < hl ? 1 : Math.max(0, Math.exp(-(dn.ds - hl) / 1.5) * 1.15 - 0.15)) : 0) * smoothstep(-hl - 0.6, -hl + 0.2, dn.ds);
    const foam = Math.max(smoothstep(r0 - 6, r0 + 2, s) * smoothstep(r1 + 14, r1 + 2, s) * 0.75, Math.min(1, cascade));
    // (o poço logo abaixo da queda não herda a velocidade da face)
    const spd = Math.min(3.2, (0.3 + slopeW * 12 + slope * 9) * narrow);
    return { lvl, wL, wR, spd, foam };
  };
  // dentro do mapa: superfície em grade (0,75 m) com o nível do ponto — nas curvas fechadas a
  // água não dobra sobre si mesma e cada degrau desce exatamente onde o leito desce
  const xCut = MAP.bounds.x1 + 30;
  {
    const G = 0.75;
    let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
    for (let s = 0; s < L.length; s += 2) {
      const p = L.at(s);
      if (p.x > xCut) break;
      bx0 = Math.min(bx0, p.x);
      bx1 = Math.max(bx1, p.x);
      bz0 = Math.min(bz0, p.z);
      bz1 = Math.max(bz1, p.z);
    }
    bx0 -= 22;
    bz0 -= 22;
    bz1 += 22;
    bx1 = Math.min(bx1 + 22, xCut);
    const nx = Math.ceil((bx1 - bx0) / G) + 1, nz = Math.ceil((bz1 - bz0) / G) + 1;
    const inside = new Uint8Array(nx * nz);
    const vid = new Int32Array(nx * nz).fill(-1);
    const lv = new Float32Array(nx * nz), ss = new Float32Array(nx * nz), oo = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = bx0 + i * G, z = bz0 + j * G;
        river.query(x, z, rq);
        const k = j * nx + i;
        if (rq.d < rq.w + 2.6) inside[k] = 1;
        lv[k] = rq.lvl;
        ss[k] = rq.s;
        oo[k] = Math.min(1, rq.d / Math.max(1, rq.w)) * rq.side;
      }
    const fcache = new Map<number, ReturnType<typeof flowAt>>();
    const vert = (k: number) => {
      if (vid[k] >= 0) return vid[k];
      const i = k % nx, j = (k - i) / nx;
      const x = bx0 + i * G, z = bz0 + j * G;
      const sKey = Math.round(ss[k] / 0.3);
      let f = fcache.get(sKey);
      if (!f) fcache.set(sKey, (f = flowAt(sKey * 0.3)));
      const [tx, tz] = tangent(L, ss[k]);
      const o = oo[k];
      vid[k] = pos.length / 3;
      pos.push(x, lv[k], z);
      // mais lenta junto às margens
      const v = f.spd * (1 - 0.55 * o * o);
      flow.push(tx * v, tz * v, f.foam * (1 - 0.6 * o * o));
      return vid[k];
    };
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const k = j * nx + i;
        if (!(inside[k] | inside[k + 1] | inside[k + nx] | inside[k + nx + 1])) continue;
        const a = vert(k), b2 = vert(k + 1), c = vert(k + nx), d = vert(k + nx + 1);
        // normal +Y
        idx.push(a, c, b2, b2, c, d);
      }
  }
  // fora do mapa (até o horizonte): fita ao longo do eixo
  ribbon(L.length, 1.5, (s) => {
    const { x, z } = L.at(s);
    if (x <= xCut || x > xMax) return null;
    const f = flowAt(s);
    const [tx, tz] = tangent(L, s);
    return { x, z, tx, tz, y: f.lvl, hw: f.wR + 2.4, hwL: f.wL + 2.4, spd: f.spd, foam: f.foam };
  });
  // ---- córregos (da nascente à foz; a ponta entra um pouco no rio)
  for (const S of streams) {
    const Ls = S.length;
    ribbon(Ls + 2, 1, (s) => {
      if (s < 5) return null;
      const p = S.line.at(Math.min(s, Ls));
      // a fita do córrego termina na borda do rio (sem lâmina dupla sobre a água do rio)
      if (river.query(p.x, p.z, rq).d < rq.w - 0.3) return null;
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
  let qx = NaN, qz = NaN;
  const levelAt = (x: number, z: number) => {
    river.query(x, z, rq);
    qx = x;
    qz = z;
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
    // rocha do leito à flor d'água (soleiras, lajes, blocos): espuma onde a corrente bate,
    // mais forte perto dos degraus; nunca ao longo de toda a margem
    {
      // a textura de profundidade consulta o nível no mesmo ponto logo antes: reaproveita
      if (x !== qx || z !== qz) river.query(x, z, rq);
      if (rq.d < rq.w + 1) {
        const inner = 1 - smoothstep(0.72, 0.98, rq.d / Math.max(1, rq.w));
        const dn = river.dropNear(rq.s);
        const near = Math.exp(-((dn.ds / 7) ** 2)) * Math.min(1, dn.h / 0.3);
        // só o contorno: ponto ainda sob a água com rocha aflorando a menos de ~0,8 m
        const h0 = world.heightAt(x, z);
        const wet = smoothstep(0.0, 0.06, rq.lvl - h0);
        if (wet > 0) {
          let em = 0;
          for (const [ox, oz] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [0.55, 0.55], [-0.55, -0.55]]) em = Math.max(em, smoothstep(-0.03, 0.05, world.heightAt(x + ox, z + oz) - rq.lvl));
          const rapK = smoothstep(r0 - 10, r0, rq.s) * smoothstep(r1 + 14, r1 + 4, rq.s);
          f = Math.max(f, em * wet * inner * (0.2 + 0.6 * near) * (1 - rapK));
        }
      }
    }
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
