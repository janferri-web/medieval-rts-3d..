import * as THREE from 'three';
import { MAP, REALM_TIDE } from '../world/MapConfig';
import type { WorldMap } from '../world/WorldMap';
import type { ShipSpec } from './ShipTypes';
import { IN_FALCON } from '../world/Region';

/** altura acima da água (m) que o navio precisa para passar sob uma ponte (mastros) */
export function airDraft(s: ShipSpec) {
  return s.air ?? (s.masts.length ? Math.max(...s.masts.map((m) => m.height)) + s.depth : s.length * 0.9);
}

/**
 * Grade de navegação naval (2 m): profundidade e distância até a margem/obstáculos.
 * Cada navio exige calado + folga e afastamento proporcional à sua boca (largura),
 * de modo que rotas de galeões evitem canais e baixios que caravelas atravessam.
 */
export class NavalNav {
  readonly cell = 2;
  /** canto noroeste e dimensões da grade (lago, baía e o Mar do Falcão a leste) */
  readonly x0: number;
  readonly z0: number;
  readonly nx: number;
  readonly nz: number;
  readonly depth: Float32Array;
  readonly clear: Float32Array; // distância (m) até água rasa (< 0,9 m) ou terra
  /** barreiras móveis (estreito fechado antes do capítulo, corrente das torres): contagem por célula */
  block: Uint8Array;
  private g = new Float32Array(0);
  private from = new Int32Array(0);
  private stamp = new Uint32Array(0);
  private closed = new Uint32Array(0);
  private sid = 1;

  constructor(private world: WorldMap) {
    // o quadrado original (lago e baía) + o Mar do Falcão a leste (estreito, mar aberto, canais)
    const H = MAP.worldHalf;
    const B = MAP.bounds;
    // Reino do Falcão (mapa próprio): a grade cobre o mapa inteiro
    this.x0 = IN_FALCON ? B.x0 + 2 : -H;
    this.z0 = IN_FALCON ? B.z0 + 2 : -740;
    this.nx = Math.floor((B.x1 - 2 - this.x0) / this.cell) + 1;
    this.nz = Math.floor(((IN_FALCON ? B.z1 - 2 : H) - this.z0) / this.cell) + 1;
    const N = this.nx * this.nz;
    this.depth = new Float32Array(N);
    this.clear = new Float32Array(N);
    this.block = new Uint8Array(N);
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const k = j * this.nx + i;
        // Reino do Falcão: fundo medido na maré baixa (navio nunca encalha quando a maré desce)
        this.depth[k] = (IN_FALCON ? REALM_TIDE.low : 0) - world.heightAt(this.cxi(i), this.czj(j));
        this.clear[k] = this.depth[k] < 0.9 ? 0 : 1e9;
      }
    // transformada de distância (chanfro 3-4) em duas passadas
    const n = this.nx, nz = this.nz, c = this.cell, d2 = c * Math.SQRT2;
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        let v = this.clear[k];
        if (i > 0) v = Math.min(v, this.clear[k - 1] + c);
        if (j > 0) v = Math.min(v, this.clear[k - n] + c);
        if (i > 0 && j > 0) v = Math.min(v, this.clear[k - n - 1] + d2);
        if (i < n - 1 && j > 0) v = Math.min(v, this.clear[k - n + 1] + d2);
        this.clear[k] = v;
      }
    for (let j = nz - 1; j >= 0; j--)
      for (let i = n - 1; i >= 0; i--) {
        const k = j * n + i;
        let v = this.clear[k];
        if (i < n - 1) v = Math.min(v, this.clear[k + 1] + c);
        if (j < nz - 1) v = Math.min(v, this.clear[k + n] + c);
        if (i < n - 1 && j < nz - 1) v = Math.min(v, this.clear[k + n + 1] + d2);
        if (i > 0 && j < nz - 1) v = Math.min(v, this.clear[k + n - 1] + d2);
        this.clear[k] = v;
      }
    this.g = new Float32Array(N);
    this.from = new Int32Array(N);
    this.stamp = new Uint32Array(N);
    this.closed = new Uint32Array(N);
  }

  private cxi(i: number) {
    return this.x0 + i * this.cell;
  }
  private czj(j: number) {
    return this.z0 + j * this.cell;
  }
  /** liga/desliga uma barreira retangular (o casco inteiro não passa: folga de `pad` m) */
  barrier(x0: number, z0: number, x1: number, z1: number, on: boolean, pad = 0) {
    const c = this.cell;
    const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - pad - this.x0) / c)), i1 = Math.min(this.nx - 1, Math.ceil((Math.max(x0, x1) + pad - this.x0) / c));
    const j0 = Math.max(0, Math.floor((Math.min(z0, z1) - pad - this.z0) / c)), j1 = Math.min(this.nz - 1, Math.ceil((Math.max(z0, z1) + pad - this.z0) / c));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i;
        this.block[k] = on ? Math.min(255, this.block[k] + 1) : Math.max(0, this.block[k] - 1);
      }
  }
  idx(x: number, z: number) {
    const i = Math.round((x - this.x0) / this.cell), j = Math.round((z - this.z0) / this.cell);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    return j * this.nx + i;
  }
  /** nível atual da água (maré do Reino do Falcão; 0 no reino) */
  level = 0;
  depthAt(x: number, z: number) {
    return this.level - this.world.heightAt(x, z);
  }
  clearanceAt(x: number, z: number) {
    const k = this.idx(x, z);
    return k < 0 ? 0 : this.clear[k];
  }
  /** célula navegável para um navio com este desenho */
  ok(k: number, s: ShipSpec, margin = 1) {
    if (this.block[k] !== 0 || this.depth[k] < s.draft + 0.5 || this.clear[k] < s.beam * 0.5 + 2.5 * margin) return false;
    return !this.ceil || this.ceil[k] - this.level >= airDraft(s);
  }
  /** face de baixo do tabuleiro (m, absoluta) por célula — só onde há ponte; sem ponte = sem limite */
  ceil: Float32Array | null = null;
  /** marca a face de baixo de uma ponte (retângulo orientado do eixo a→b, meia-largura hw); o vão livre é ela menos a maré */
  bridgeCeil(ax: number, az: number, bx: number, bz: number, hw: number, clearance: number) {
    if (!this.ceil) this.ceil = new Float32Array(this.nx * this.nz).fill(1e9);
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const c = this.cell, pad = c;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - pad - this.x0) / c)), i1 = Math.min(this.nx - 1, Math.ceil((Math.max(ax, bx) + hw + pad - this.x0) / c));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - hw - pad - this.z0) / c)), j1 = Math.min(this.nz - 1, Math.ceil((Math.max(az, bz) + hw + pad - this.z0) / c));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = this.cxi(i) - ax, z = this.czj(j) - az;
        const t = x * ux + z * uz, d = Math.abs(-x * uz + z * ux);
        if (t < -pad || t > L + pad || d > hw + pad) continue;
        const k = j * this.nx + i;
        this.ceil[k] = Math.min(this.ceil[k], clearance);
      }
  }
  /**
   * Maré (Reino do Falcão): profundidade = nível − fundo nas células da zona e distância à margem
   * recalculada só no retângulo dela (com folga), sem tocar o resto da grade.
   */
  retide(x0: number, z0: number, x1: number, z1: number, level: number) {
    const c = this.cell, n = this.nx, pad = 24;
    const i0 = Math.max(0, Math.floor((x0 - pad - this.x0) / c)), i1 = Math.min(n - 1, Math.ceil((x1 + pad - this.x0) / c));
    const j0 = Math.max(0, Math.floor((z0 - pad - this.z0) / c)), j1 = Math.min(this.nz - 1, Math.ceil((z1 + pad - this.z0) / c));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * n + i, x = this.cxi(i), z = this.czj(j);
        const inner = x >= x0 && x <= x1 && z >= z0 && z <= z1;
        if (inner) this.depth[k] = level - this.world.heightAt(x, z);
        this.clear[k] = this.depth[k] < 0.9 ? 0 : 1e9;
      }
    // a borda da janela herda a distância de fora (já correta); chanfro só dentro dela
    const d2 = c * Math.SQRT2;
    const edge = (i: number, j: number) => i === i0 || j === j0 || i === i1 || j === j1;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * n + i;
        if (edge(i, j) && this.clear[k] > 0) this.clear[k] = Math.min(this.clear[k], 40);
        let v = this.clear[k];
        if (i > i0) v = Math.min(v, this.clear[k - 1] + c);
        if (j > j0) v = Math.min(v, this.clear[k - n] + c);
        if (i > i0 && j > j0) v = Math.min(v, this.clear[k - n - 1] + d2);
        if (i < i1 && j > j0) v = Math.min(v, this.clear[k - n + 1] + d2);
        this.clear[k] = v;
      }
    for (let j = j1; j >= j0; j--)
      for (let i = i1; i >= i0; i--) {
        const k = j * n + i;
        let v = this.clear[k];
        if (i < i1) v = Math.min(v, this.clear[k + 1] + c);
        if (j < j1) v = Math.min(v, this.clear[k + n] + c);
        if (i < i1 && j < j1) v = Math.min(v, this.clear[k + n + 1] + d2);
        if (i > i0 && j < j1) v = Math.min(v, this.clear[k + n - 1] + d2);
        this.clear[k] = v;
      }
  }
  okAt(x: number, z: number, s: ShipSpec, margin = 1) {
    const k = this.idx(x, z);
    return k >= 0 && this.ok(k, s, margin);
  }

  nearestOk(x: number, z: number, s: ShipSpec, maxR = 80): THREE.Vector2 | null {
    if (this.okAt(x, z, s)) return new THREE.Vector2(x, z);
    for (let r = this.cell; r <= maxR; r += this.cell)
      for (let a = 0; a < 24; a++) {
        const t = (a / 24) * Math.PI * 2;
        const px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r;
        if (this.okAt(px, pz, s)) return new THREE.Vector2(px, pz);
      }
    return null;
  }

  lineOk(ax: number, az: number, bx: number, bz: number, s: ShipSpec) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 1.5);
    for (let i = 1; i < n; i++) if (!this.okAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, s)) return false;
    return true;
  }

  /** A* considerando as dimensões do navio; preferência por águas abertas (custo pela proximidade da margem). */
  path(ax: number, az: number, bx: number, bz: number, s: ShipSpec): THREE.Vector2[] | null {
    const st = this.nearestOk(ax, az, s, 20) ?? new THREE.Vector2(ax, az);
    const go = this.nearestOk(bx, bz, s, 60);
    if (!go) return null;
    if (this.lineOk(st.x, st.y, go.x, go.y, s)) return [go];
    const S = this.idx(st.x, st.y), G = this.idx(go.x, go.y);
    if (S < 0 || G < 0) return null;
    const id = ++this.sid, n = this.nx, nzz = this.nz;
    const heap: [number, number][] = [];
    const push = (k: number, f: number) => {
      heap.push([f, k]);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[i], heap[c]] = [heap[c], heap[i]];
          i = c;
        }
      }
      return top[1];
    };
    const gx = G % n, gz = Math.floor(G / n);
    this.g[S] = 0;
    this.stamp[S] = id;
    this.from[S] = -1;
    push(S, 0);
    let found = false, it = 0;
    while (heap.length) {
      const cur = pop();
      if (this.closed[cur] === id) continue;
      this.closed[cur] = id;
      if (cur === G) {
        found = true;
        break;
      }
      if (++it > 160000) break;
      const cxi = cur % n, czi = Math.floor(cur / n);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cxi + dx, nz = czi + dz;
          if (nx < 0 || nz < 0 || nx >= n || nz >= nzz) continue;
          const nb = nz * n + nx;
          if (!this.ok(nb, s)) continue;
          const shore = Math.max(0, 1 - this.clear[nb] / 25);
          const ng = this.g[cur] + (dx && dz ? 1.414 : 1) * (1 + shore * 1.5);
          if (this.stamp[nb] !== id || ng < this.g[nb]) {
            this.stamp[nb] = id;
            this.g[nb] = ng;
            this.from[nb] = cur;
            push(nb, ng + Math.hypot(nx - gx, nz - gz));
          }
        }
    }
    if (!found) return null;
    const cells: THREE.Vector2[] = [];
    for (let k = G; k !== -1; k = this.from[k]) cells.push(new THREE.Vector2(this.cxi(k % n), this.czj(Math.floor(k / n))));
    cells.reverse();
    cells[0] = st.clone();
    cells[cells.length - 1] = go.clone();
    const out: THREE.Vector2[] = [];
    let i = 0;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !this.lineOk(cells[i].x, cells[i].y, cells[j].x, cells[j].y, s)) j--;
      out.push(cells[j]);
      i = j;
    }
    return out;
  }

  /**
   * Ponto de desembarque: ancoradouro (água suficiente para o navio) e praia firme
   * mais próxima do alvo em terra.
   */
  landingSite(target: THREE.Vector3, s: ShipSpec, avoid: THREE.Vector2[] = []): { anchor: THREE.Vector2; beach: THREE.Vector2; facing: number } | null {
    let best: { anchor: THREE.Vector2; beach: THREE.Vector2; facing: number } | null = null;
    let bd = 1e9;
    for (let a = 0; a < 72; a++) {
      const t = (a / 72) * Math.PI * 2;
      // marcha do alvo em direção à água até encontrar a margem
      for (let r = 4; r < 160; r += 2) {
        const x = target.x + Math.cos(t) * r, z = target.z + Math.sin(t) * r;
        if (this.depthAt(x, z) > 0.15) {
          const beach = new THREE.Vector2(target.x + Math.cos(t) * (r - 4), target.z + Math.sin(t) * (r - 4));
          if (this.depthAt(beach.x, beach.y) > -0.1 || this.world.slopeAt(beach.x, beach.y) > 0.5) break;
          // ancoradouro: continua até ter profundidade/afastamento para o navio
          let anchor: THREE.Vector2 | null = null;
          for (let q = 2; q < 70; q += 2) {
            const ax = x + Math.cos(t) * q, az = z + Math.sin(t) * q;
            if (this.okAt(ax, az, s, 0.6)) {
              anchor = new THREE.Vector2(ax, az);
              break;
            }
          }
          if (!anchor) break;
          if (avoid.some((v) => v.distanceTo(anchor!) < s.length * 0.9)) break;
          const cost = r + anchor.distanceTo(beach) * 0.6;
          if (cost < bd) {
            bd = cost;
            best = { anchor, beach, facing: Math.atan2(beach.x - anchor.x, beach.y - anchor.y) };
          }
          break;
        }
      }
    }
    return best;
  }
}
