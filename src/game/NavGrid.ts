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
  /**
   * Regiões conectadas (4-vizinhança, a mesma do A* sem cortar quinas): um pedido de caminho entre
   * regiões diferentes falha na hora, sem varrer a grade inteira (antes travava o jogo ~100 ms por
   * tentativa no celular). Liberar células une regiões (union-find); bloquear só deixa os rótulos
   * conservadores (o A* confirma) e a grade é rerrotulada depois de uma busca que falhou.
   */
  private lab: Int32Array | null = null;
  private parent: number[] = [];
  private splitDirty = false;
  private labT = 0;
  /** células por região (aproximado depois de uniões): bolsão = região pequena */
  private count: number[] = [];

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
        // tabuleiro de ponte: livre e plano sobre a água (célula só com o centro 0,5 m para dentro do
        // guarda-corpo: quem anda nela nunca sai do tabuleiro nem atravessa o corrimão)
        const onBridge = world.bridges.length > 0 && world.bridgeAt(x, z, -0.5) !== null;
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
    for (const k of list) if (k >= 0) this.set(k, delta);
  }

  /** Bloqueia (delta=+1) ou libera (delta=-1) um disco. */
  disc(x: number, z: number, r: number, delta: 1 | -1) {
    const r2 = r * r;
    for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++)
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dz * dz > r2 + 0.25) continue;
        const k = this.idx(x + dx, z + dz);
        if (k < 0) continue;
        this.set(k, delta);
      }
  }

  rect(minX: number, maxX: number, minZ: number, maxZ: number, delta: 1 | -1) {
    for (let z = Math.floor(minZ); z <= Math.ceil(maxZ); z++)
      for (let x = Math.floor(minX); x <= Math.ceil(maxX); x++) {
        const k = this.idx(x, z);
        if (k >= 0) this.set(k, delta);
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
        if (k >= 0) this.set(k, delta);
      }
  }

  private set(k: number, delta: 1 | -1) {
    const was = this.blocked[k];
    this.blocked[k] = Math.max(0, was + delta);
    if (!this.lab) return;
    if (delta > 0) {
      if (!was) this.splitDirty = true;
    } else if (was && !this.blocked[k]) this.freed(k);
  }
  private root(l: number) {
    const P = this.parent;
    while (P[l] !== l) l = P[l] = P[P[l]];
    return l;
  }
  /** célula recém-liberada: entra na região dos vizinhos livres (unindo-as) ou abre uma nova */
  private freed(k: number) {
    const lab = this.lab!, N = this.sx;
    const x = k % N, z = (k - x) / N;
    let r = -1;
    const nb = [x > 0 ? k - 1 : -1, x < N - 1 ? k + 1 : -1, z > 0 ? k - N : -1, z < this.sz - 1 ? k + N : -1];
    for (const q of nb) {
      if (q < 0 || this.blocked[q] || !lab[q]) continue;
      const rq = this.root(lab[q]);
      if (r < 0) r = rq;
      else if (rq !== r) {
        this.parent[rq] = r;
        this.count[r] += this.count[rq];
      }
    }
    if (r < 0) {
      r = this.parent.length;
      this.parent.push(r);
      this.count.push(0);
    }
    lab[k] = r;
    this.count[r]++;
  }
  /** rotula as regiões livres (busca em largura) */
  private relabel() {
    const n = this.sx * this.sz, N = this.sx;
    const lab = (this.lab ??= new Int32Array(n));
    lab.fill(0);
    this.parent = [0];
    this.count = [0];
    const q = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      if (this.blocked[s] || lab[s]) continue;
      const id = this.parent.length;
      this.parent.push(id);
      let h = 0, t = 0;
      q[t++] = s;
      lab[s] = id;
      while (h < t) {
        const k = q[h++];
        const x = k % N;
        if (x > 0 && !this.blocked[k - 1] && !lab[k - 1]) (lab[k - 1] = id), (q[t++] = k - 1);
        if (x < N - 1 && !this.blocked[k + 1] && !lab[k + 1]) (lab[k + 1] = id), (q[t++] = k + 1);
        if (k >= N && !this.blocked[k - N] && !lab[k - N]) (lab[k - N] = id), (q[t++] = k - N);
        if (k + N < n && !this.blocked[k + N] && !lab[k + N]) (lab[k + N] = id), (q[t++] = k + N);
      }
      this.count.push(t);
    }
    this.splitDirty = false;
    this.labT = performance.now();
  }
  /** false = com certeza não há caminho entre as duas células livres */
  private connected(a: number, b: number) {
    if (!this.lab) this.relabel();
    const la = this.lab![a], lb = this.lab![b];
    if (!la || !lb) return true;
    return this.root(la) === this.root(lb);
  }

  /** saída de bolsão: G precisa estar na região de alguma célula livre a até `r` do início */
  private reachableNear(S: number, G: number, r: number) {
    if (!this.lab) this.relabel();
    const lab = this.lab!, lg = lab[G];
    if (!lg) return true;
    // quem está numa região grande e livre não está preso num bolsão: a saída forçada não se aplica
    if (!this.blocked[S] && lab[S] && this.count[this.root(lab[S])] > 600) return false;
    const rg = this.root(lg), N = this.sx, sx = S % N, sz = (S - sx) / N;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const x = sx + dx, z = sz + dz;
        if (x < 0 || z < 0 || x >= N || z >= this.sz) continue;
        const k = z * N + x;
        if (!this.blocked[k] && lab[k] && this.root(lab[k]) === rg) return true;
      }
    return false;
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
    // destino dentro de bloqueio longe da célula livre (água funda, sob o píer, casco): termina na
    // célula livre — antes o último passo ia reto até o ponto pedido e o soldado entrava andando no lago
    const end = !this.isFree(bx, bz) && Math.hypot(bx - g.x, bz - g.y) > 1.8 ? new THREE.Vector2(g.x, g.y) : new THREE.Vector2(bx, bz);
    if (S === G) return [end];
    if (!escape ? !this.connected(S, G) : !this.reachableNear(S, G, escape + 1)) return null;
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
    if (!found) {
      // a busca falhou com rótulos desatualizados por bloqueios: rerrotula (no máximo a cada 8 s)
      if (!escape && this.splitDirty && performance.now() - this.labT > 8000) this.relabel();
      return null;
    }
    const cells: THREE.Vector2[] = [];
    for (let k = G; k !== -1; k = this.from[k]) cells.push(new THREE.Vector2((k % N) + this.x0, Math.floor(k / N) + this.z0));
    cells.reverse();
    cells[cells.length - 1] = end;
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
