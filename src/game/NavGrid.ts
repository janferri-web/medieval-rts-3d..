import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import { PLAY_BOUNDS } from '../world/MapConfig';
import { TerrainType } from '../world/WorldMap';

/**
 * Grade de navegação (1 m) sobre toda a área jogável (aldeia, floresta e puna): bloqueia água
 * funda, encostas íngremes, troncos, rochas, edificações e depósitos. Caminhos de terra têm custo
 * menor (preferidos); bofedales e água rasa custam mais. A* com 8 vizinhos + linha de visada.
 */
export class NavGrid {
  readonly x0 = PLAY_BOUNDS.x0 - 6;
  readonly z0 = PLAY_BOUNDS.z0 - 6;
  readonly sx: number;
  readonly sz: number;
  /** compatibilidade: largura da grade */
  readonly size: number;
  readonly cost: Float32Array; // custo extra por célula (encosta)
  readonly blocked: Uint8Array; // contagem de bloqueios (0 = livre)
  private gScore: Float32Array;
  private from: Int32Array;
  private stamp: Uint32Array;
  private closed: Uint32Array;
  private searchId = 1;

  constructor(world: WorldMap) {
    this.sx = PLAY_BOUNDS.x1 - PLAY_BOUNDS.x0 + 13;
    this.sz = PLAY_BOUNDS.z1 - PLAY_BOUNDS.z0 + 13;
    this.size = this.sx;
    const n = this.sx * this.sz;
    this.cost = new Float32Array(n);
    this.blocked = new Uint8Array(n);
    this.gScore = new Float32Array(n);
    this.from = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    for (let j = 0; j < this.sz; j++)
      for (let i = 0; i < this.sx; i++) {
        const x = i + this.x0, z = j + this.z0;
        const k = j * this.sx + i;
        const h = world.heightAt(x, z);
        // tabuleiro de ponte: livre e plano sobre a água
        const onBridge = world.bridges.length > 0 && world.bridgeAt(x, z) !== null;
        const wd = onBridge ? 0 : world.waterDepth(x, z);
        if ((!onBridge && h < 0.12) || wd > 0.55 || !world.isPlayable(x, z)) this.blocked[k] = 1;
        const s = onBridge ? 0 : world.slopeAt(x, z);
        if (s > 0.85) this.blocked[k] = 1;
        const t = world.terrainTypeAt(x, z);
        const path = world.path.sample(x, z);
        this.cost[k] = s * 2.5 + (h < 0.4 ? 0.6 : 0) + wd * 3 + (t === TerrainType.Wetland ? 0.5 : 0) - path * 0.45;
      }
  }

  idx(x: number, z: number): number {
    const i = Math.round(x - this.x0), j = Math.round(z - this.z0);
    if (i < 0 || j < 0 || i >= this.sx || j >= this.sz) return -1;
    return j * this.sx + i;
  }

  isFree(x: number, z: number): boolean {
    const k = this.idx(x, z);
    return k >= 0 && this.blocked[k] === 0;
  }

  /** Bloqueia (delta=+1) ou libera (delta=-1) uma lista de células (índices de `idx`). */
  cells(list: Iterable<number>, delta: 1 | -1) {
    for (const k of list) if (k >= 0) this.blocked[k] = Math.max(0, this.blocked[k] + delta);
  }

  /** Bloqueia (delta=+1) ou libera (delta=-1) um disco. */
  disc(x: number, z: number, r: number, delta: 1 | -1) {
    const r2 = r * r;
    for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++)
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dz * dz > r2 + 0.25) continue;
        const k = this.idx(x + dx, z + dz);
        if (k < 0) continue;
        this.blocked[k] = Math.max(0, this.blocked[k] + delta);
      }
  }

  rect(minX: number, maxX: number, minZ: number, maxZ: number, delta: 1 | -1) {
    for (let z = Math.floor(minZ); z <= Math.ceil(maxZ); z++)
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        const k = this.idx(x, z);
        if (k >= 0) this.blocked[k] = Math.max(0, this.blocked[k] + delta);
      }
  }

  /** Retângulo girado (centro, meias-dimensões e rotação em y). */
  orect(cx: number, cz: number, hw: number, hd: number, yaw: number, delta: 1 | -1) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const R = Math.ceil(Math.hypot(hw, hd)) + 1;
    for (let z = Math.floor(cz - R); z <= Math.ceil(cz + R); z++)
      for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        const dx = x - cx, dz = z - cz;
        // para o referencial local (rotação inversa)
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) > hw + 0.35 || Math.abs(lz) > hd + 0.35) continue;
        const k = this.idx(x, z);
        if (k >= 0) this.blocked[k] = Math.max(0, this.blocked[k] + delta);
      }
  }

  /** Recalcula o custo (encosta) numa região após mudanças no relevo (nivelamento de obras). */
  recost(world: WorldMap, minX: number, maxX: number, minZ: number, maxZ: number) {
    for (let z = Math.floor(minZ); z <= Math.ceil(maxZ); z++)
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        const k = this.idx(x, z);
        if (k < 0) continue;
        const s = world.slopeAt(x, z);
        this.cost[k] = s * 2.5 + world.waterDepth(x, z) * 3 - world.path.sample(x, z) * 0.45;
      }
  }

  /** Célula livre mais próxima (busca em espiral). */
  nearestFree(x: number, z: number, maxR = 12): THREE.Vector2 | null {
    if (this.isFree(x, z)) return new THREE.Vector2(Math.round(x), Math.round(z));
    for (let r = 1; r <= maxR; r++)
      for (let a = 0; a < r * 8; a++) {
        const t = (a / (r * 8)) * Math.PI * 2;
        const px = Math.round(x + Math.cos(t) * r), pz = Math.round(z + Math.sin(t) * r);
        if (this.isFree(px, pz)) return new THREE.Vector2(px, pz);
      }
    return null;
  }

  /** Linha de visada entre dois pontos (amostragem a cada 0,4 m). */
  lineFree(ax: number, az: number, bx: number, bz: number): boolean {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 0.4);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!this.isFree(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  /** Caminho de (ax,az) a (bx,bz). Retorna pontos (x,z) suavizados, ou null. */
  /**
   * A* na grade. `escape` (m): células bloqueadas até essa distância da origem contam como livres —
   * usado só quando a busca normal falha, para quem ficou preso num bolsão (empurrado pela separação
   * para um canto ligado ao resto só pela quina) conseguir sair.
   */
  findPath(ax: number, az: number, bx: number, bz: number, escape = 0): THREE.Vector2[] | null {
    const s = escape ? new THREE.Vector2(Math.round(ax), Math.round(az)) : this.nearestFree(ax, az, 6);
    const g = this.nearestFree(bx, bz, 14);
    if (!s || !g) return null;
    const S = this.idx(s.x, s.y), G = this.idx(g.x, g.y);
    if (S === G) return [new THREE.Vector2(bx, bz)];
    const id = ++this.searchId;
    const N = this.size;
    const heap = new BinaryHeap();
    this.gScore[S] = 0;
    this.stamp[S] = id;
    this.from[S] = -1;
    const gx = G % N, gz = Math.floor(G / N);
    const h = (k: number) => {
      const dx = Math.abs((k % N) - gx), dz = Math.abs(Math.floor(k / N) - gz);
      return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
    };
    heap.push(S, h(S));
    const DX = [1, -1, 0, 0, 1, -1, 1, -1];
    const DZ = [0, 0, 1, -1, 1, 1, -1, -1];
    const DC = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
    let expanded = 0;
    let found = false;
    while (heap.size) {
      const cur = heap.pop();
      if (this.closed[cur] === id) continue;
      this.closed[cur] = id;
      if (cur === G) {
        found = true;
        break;
      }
      if (++expanded > 260000) break;
      const cx = cur % N, cz = Math.floor(cur / N);
      for (let d = 0; d < 8; d++) {
        const nx = cx + DX[d], nz = cz + DZ[d];
        if (nx < 0 || nz < 0 || nx >= N || nz >= this.sz) continue;
        const nb = nz * N + nx;
        const sx = S % N, sz = Math.floor(S / N);
        const esc = (k: number) => escape > 0 && Math.hypot((k % N) - sx, Math.floor(k / N) - sz) <= escape;
        if (this.blocked[nb] && !esc(nb)) continue;
        // não corta quinas bloqueadas na diagonal
        if (d >= 4 && ((this.blocked[cz * N + nx] && !esc(cz * N + nx)) || (this.blocked[nz * N + cx] && !esc(nz * N + cx)))) continue;
        const ng = this.gScore[cur] + DC[d] * (1 + this.cost[nb]);
        if (this.stamp[nb] !== id || ng < this.gScore[nb]) {
          this.stamp[nb] = id;
          this.gScore[nb] = ng;
          this.from[nb] = cur;
          heap.push(nb, ng + h(nb));
        }
      }
    }
    if (!found) return null;
    const cells: THREE.Vector2[] = [];
    for (let k = G; k !== -1; k = this.from[k]) cells.push(new THREE.Vector2((k % N) + this.x0, Math.floor(k / N) + this.z0));
    cells.reverse();
    cells[cells.length - 1] = new THREE.Vector2(bx, bz);
    cells[0] = new THREE.Vector2(ax, az);
    // suavização: remove pontos intermediários com linha de visada livre
    const out: THREE.Vector2[] = [cells[0]];
    let i = 0;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !this.lineFree(cells[i].x, cells[i].y, cells[j].x, cells[j].y)) j--;
      out.push(cells[j]);
      i = j;
    }
    return out.slice(1);
  }
}

class BinaryHeap {
  private k: number[] = [];
  private p: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, pri: number) {
    const k = this.k, p = this.p;
    let i = k.length;
    k.push(key);
    p.push(pri);
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (p[par] <= pri) break;
      k[i] = k[par];
      p[i] = p[par];
      i = par;
    }
    k[i] = key;
    p[i] = pri;
  }
  pop(): number {
    const k = this.k, p = this.p;
    const top = k[0];
    const lk = k.pop()!, lp = p.pop()!;
    const n = k.length;
    if (n) {
      let i = 0;
      while (true) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && p[c + 1] < p[c]) c++;
        if (p[c] >= lp) break;
        k[i] = k[c];
        p[i] = p[c];
        i = c;
      }
      k[i] = lk;
      p[i] = lp;
    }
    return top;
  }
}
