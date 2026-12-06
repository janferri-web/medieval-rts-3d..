import * as THREE from 'three';
import { MAP } from '../world/MapConfig';

/**
 * Grade de chunks compartilhada: a cada frame calcula visibilidade (frustum) e
 * distância de cada chunk até a câmera. As camadas instanciadas usam esse resultado.
 */
/** histerese (m) na troca de LOD de um chunk */
const LOD_HYST = 6;
/** margem (m) do teste de visibilidade: girar um pouco a câmera não muda o conjunto de chunks */
const CULL_MARGIN = 10;

export class ChunkGrid {
  readonly nx: number;
  readonly nz: number;
  readonly size = MAP.chunkSize;
  readonly x0 = MAP.bounds.x0;
  readonly z0 = MAP.bounds.z0;
  readonly visible: Uint8Array;
  readonly distance: Float32Array;
  readonly minY: Float32Array;
  readonly maxY: Float32Array;
  /**
   * Streaming do mundo: 1 = setor carregado (a vegetação deste chunk pode ir para a GPU),
   * 0 = descarregado (não desenhado e fora dos buffers). Escrito pelo WorldStreamer.
   */
  readonly active: Uint8Array;
  private frustum = new THREE.Frustum();
  private mat = new THREE.Matrix4();
  private box = new THREE.Box3();
  version = 0;

  constructor(heightAt: (x: number, z: number) => number) {
    this.nx = Math.ceil((MAP.bounds.x1 - MAP.bounds.x0) / this.size);
    this.nz = Math.ceil((MAP.bounds.z1 - MAP.bounds.z0) / this.size);
    const c = this.nx * this.nz;
    this.visible = new Uint8Array(c);
    this.distance = new Float32Array(c);
    this.minY = new Float32Array(c);
    this.maxY = new Float32Array(c);
    this.active = new Uint8Array(c).fill(1);
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        let mn = 1e9;
        let mx = -1e9;
        for (let s = 0; s <= 8; s++)
          for (let t = 0; t <= 8; t++) {
            const h = heightAt(this.x0 + (i + s / 8) * this.size, this.z0 + (j + t / 8) * this.size);
            mn = Math.min(mn, h);
            mx = Math.max(mx, h);
          }
        this.minY[j * this.nx + i] = mn - 2;
        this.maxY[j * this.nx + i] = mx + 26; // margem para a altura das árvores
      }
  }

  chunkIndex(x: number, z: number): number {
    const i = Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.x0) / this.size)));
    const j = Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.z0) / this.size)));
    return j * this.nx + i;
  }

  /** Marca mudança no conjunto de chunks ativos (as camadas reenviam os buffers). */
  touch() {
    this.version++;
  }

  update(camera: THREE.PerspectiveCamera) {
    this.mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.mat);
    const cp = camera.position;
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const k = j * this.nx + i;
        const x0 = this.x0 + i * this.size;
        const z0 = this.z0 + j * this.size;
        this.box.min.set(x0, this.minY[k], z0);
        this.box.max.set(x0 + this.size, this.maxY[k], z0 + this.size);
        this.distance[k] = this.box.distanceToPoint(cp);
        this.box.min.x -= CULL_MARGIN;
        this.box.min.z -= CULL_MARGIN;
        this.box.max.x += CULL_MARGIN;
        this.box.max.z += CULL_MARGIN;
        this.visible[k] = this.frustum.intersectsBox(this.box) ? 1 : 0;
      }
    this.version++;
  }
}

export interface LodSpec {
  /** Pares geometria/material desenhados juntos neste LOD (ex.: casca + folhagem). */
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material; depthMaterial?: THREE.Material }[];
  /** Distância máxima (m) para usar este LOD. */
  maxDistance: number;
}

/** Instâncias de um chunk em camadas com streaming (geradas ao carregar, descartadas ao descarregar). */
interface StreamChunk {
  m: Float32Array;
  c: Float32Array | null;
  n: number;
}

/**
 * Camada de objetos instanciados (uma variante de árvore, um tipo de planta, rocha...)
 * com culling por chunk, seleção de LOD por distância e atualização incremental dos buffers.
 *
 * Streaming: só os chunks ativos (setores carregados) entram nos buffers, e os buffers de
 * instâncias na GPU têm a capacidade do que está carregado (crescem e encolhem com histerese,
 * liberando a memória de vídeo dos setores distantes). Em modo `streamed` as instâncias de cada
 * chunk são fornecidas sob demanda (`setChunk`) e descartadas ao descarregar (`clearChunk`).
 */
export class InstancedLayer {
  readonly group = new THREE.Group();
  private matrices: number[] = [];
  private colors: number[] = [];
  private chunkOf: number[] = [];
  private sortedM!: Float32Array;
  private sortedC!: Float32Array;
  private chunkStart!: Int32Array;
  private chunkCount!: Int32Array;
  private lodMeshes: THREE.InstancedMesh[][] = [];
  private caps: number[] = [];
  private lastVersion = -1;
  /** assinatura por LOD do último envio (só reenvia o LOD cujo conjunto de chunks mudou) */
  private lodSig: number[] = [];
  /** LOD de cada chunk no último envio (histerese na fronteira entre LODs) */
  private prevLod = new Int8Array(0);
  /** envio adiado por falta de orçamento neste quadro */
  pending = false;
  private stream: Map<number, StreamChunk> | null = null;
  private finalized = false;
  count = 0;

  constructor(
    readonly name: string,
    private lods: LodSpec[],
    private grid: ChunkGrid,
    private opts: { castShadow: boolean; receiveShadow?: boolean; useColor?: boolean; /** só os LODs < n projetam sombra */ shadowLods?: number; /** instâncias fornecidas por chunk sob demanda */ streamed?: boolean },
  ) {
    this.group.name = name;
    if (opts.streamed) this.stream = new Map();
  }

  /** Adiciona uma instância; retorna seu identificador (ordem de inserção). */
  add(m: THREE.Matrix4, color?: THREE.Color): number {
    const e = m.elements;
    for (let i = 0; i < 16; i++) this.matrices.push(e[i]);
    if (this.opts.useColor) this.colors.push(color?.r ?? 1, color?.g ?? 1, color?.b ?? 1);
    this.chunkOf.push(this.grid.chunkIndex(e[12], e[14]));
    return this.count++;
  }

  /** Streaming: define as instâncias de um chunk (matrizes 16 floats, cores 3 floats). */
  setChunk(c: number, m: Float32Array, col: Float32Array | null, n: number) {
    if (!this.stream) throw new Error(`${this.name}: camada sem streaming`);
    if (n === 0) this.stream.delete(c);
    else this.stream.set(c, { m, c: col, n });
    if (this.lastVersion !== -1) this.lastVersion = -2;
    this.lastVersion = -1;
  }
  clearChunk(c: number) {
    if (this.stream?.delete(c)) this.lastVersion = -2;
  }
  /** instâncias residentes na CPU (streaming) */
  get streamedCount() {
    let n = 0;
    if (this.stream) for (const v of this.stream.values()) n += v.n;
    return n;
  }

  private sortedIndex!: Int32Array;
  /** Remove visualmente uma instância (ex.: árvore derrubada). */
  hide(id: number) {
    const k = this.sortedIndex[id];
    this.sortedM.fill(0, k * 16, k * 16 + 16);
    this.lastVersion = -1;
  }

  /** Remove visualmente as instâncias cuja posição satisfaz `fn` (ex.: área de um campo cultivado). */
  hideWhere(fn: (x: number, z: number) => boolean, x0: number, x1: number, z0: number, z1: number): number {
    let n = 0;
    const c0 = this.grid.chunkIndex(x0, z0), c1 = this.grid.chunkIndex(x1, z1);
    const i0 = c0 % this.grid.nx, j0 = Math.floor(c0 / this.grid.nx), i1 = c1 % this.grid.nx, j1 = Math.floor(c1 / this.grid.nx);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c = j * this.grid.nx + i;
        let arr: Float32Array, s: number, e: number;
        if (this.stream) {
          const sc = this.stream.get(c);
          if (!sc) continue;
          (arr = sc.m), (s = 0), (e = sc.n);
        } else {
          if (!this.sortedM) return 0;
          (arr = this.sortedM), (s = this.chunkStart[c]), (e = s + this.chunkCount[c]);
        }
        for (let k = s; k < e; k++) {
          const x = arr[k * 16 + 12], z = arr[k * 16 + 14];
          if (arr[k * 16 + 15] === 0) continue;
          if (fn(x, z)) {
            arr.fill(0, k * 16, k * 16 + 16);
            n++;
          }
        }
      }
    if (n) {
        this.lastVersion = -1;
    }
    return n;
  }

  /** Ordena instâncias por chunk e prepara as malhas. Chamar após adicionar todas as instâncias. */
  finalize() {
    this.finalized = true;
    if (this.stream) {
      for (let l = 0; l < this.lods.length; l++) this.buildLod(l, 64);
      return;
    }
    const n = this.count;
    const nChunks = this.grid.nx * this.grid.nz;
    this.chunkCount = new Int32Array(nChunks);
    this.chunkStart = new Int32Array(nChunks);
    for (const c of this.chunkOf) this.chunkCount[c]++;
    let acc = 0;
    for (let c = 0; c < nChunks; c++) {
      this.chunkStart[c] = acc;
      acc += this.chunkCount[c];
    }
    const fill = new Int32Array(nChunks);
    this.sortedM = new Float32Array(n * 16);
    this.sortedC = new Float32Array(n * 3);
    this.sortedIndex = new Int32Array(n);
    // embaralhamento determinístico dentro do chunk já vem da ordem de geração aleatória
    for (let i = 0; i < n; i++) {
      const c = this.chunkOf[i];
      const dst = this.chunkStart[c] + fill[c]++;
      this.sortedIndex[i] = dst;
      for (let k = 0; k < 16; k++) this.sortedM[dst * 16 + k] = this.matrices[i * 16 + k];
      if (this.opts.useColor) for (let k = 0; k < 3; k++) this.sortedC[dst * 3 + k] = this.colors[i * 3 + k];
    }
    this.matrices = [];
    this.colors = [];
    this.chunkOf = [];
    if (n === 0) return;
    // capacidade inicial pequena: cresce conforme o que está carregado e no campo de visão
    for (let l = 0; l < this.lods.length; l++) this.buildLod(l, Math.min(n, 256));
  }

  /** (Re)cria as malhas de um LOD com `cap` instâncias de capacidade (libera os buffers antigos da GPU). */
  private buildLod(l: number, cap: number) {
    const old = this.lodMeshes[l];
    if (old)
      for (const m of old) {
        m.removeFromParent();
        // libera instanceMatrix/instanceColor na GPU (a geometria e o material são compartilhados)
        m.dispose();
      }
    const lod = this.lods[l];
    const meshes: THREE.InstancedMesh[] = [];
    let sharedMatrix: THREE.InstancedBufferAttribute | null = null;
    let sharedColor: THREE.InstancedBufferAttribute | null = null;
    for (const part of lod.parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (sharedMatrix) mesh.instanceMatrix = sharedMatrix;
      else sharedMatrix = mesh.instanceMatrix;
      if (this.opts.useColor) {
        if (!sharedColor) {
          sharedColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
          sharedColor.setUsage(THREE.DynamicDrawUsage);
        }
        mesh.instanceColor = sharedColor;
      }
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = this.opts.castShadow && (this.opts.shadowLods === undefined || l < this.opts.shadowLods);
      mesh.receiveShadow = this.opts.receiveShadow ?? true;
      if (part.depthMaterial) mesh.customDepthMaterial = part.depthMaterial;
      mesh.name = `${this.name}.lod${l}`;
      meshes.push(mesh);
      this.group.add(mesh);
    }
    this.lodMeshes[l] = meshes;
    this.caps[l] = cap;
  }

  private lodOf = new Int8Array(0);
  private need: number[] = [];

  /**
   * Atualiza buffers conforme visibilidade/LOD dos chunks. Retorna nº de instâncias desenhadas (-1 =
   * nada mudou). Só o LOD cujo conjunto de chunks mudou é recopiado e reenviado à GPU; a fronteira
   * entre LODs tem histerese (±`LOD_HYST` m) para um chunk não alternar a cada passo. Com `budget`
   * (instâncias por quadro), a camada que não cabe no orçamento fica `pending` e é enviada no quadro
   * seguinte (os buffers antigos continuam desenhados) — sem picos quando muitos chunks mudam juntos.
   */
  update(budget?: { n: number }): number {
    if (!this.finalized || (this.count === 0 && !this.stream)) return 0;
    const g = this.grid;
    if (g.version === this.lastVersion && !this.pending) return -1;
    // -1: conteúdo alterado no lugar (hide/hideWhere) → reenvia todos os LODs
    const forced = this.lastVersion === -1;
    if (budget && budget.n <= 0 && !forced && this.lodSig.length) {
      this.pending = true;
      return -1;
    }
    const nChunks = g.nx * g.nz;
    const nL = this.lods.length;
    if (this.lodOf.length !== nChunks) {
      this.lodOf = new Int8Array(nChunks);
      this.prevLod = new Int8Array(nChunks).fill(-1);
    }
    const lodOf = this.lodOf.fill(-1);
    const prev = this.prevLod;
    const need = this.need;
    const sigL = this.sigL;
    for (let l = 0; l < nL; l++) (need[l] = 0), (sigL[l] = 0);
    const consider = (c: number, cnt: number) => {
      if (!cnt || !g.visible[c] || !g.active[c]) return;
      const d = g.distance[c];
      let l = -1;
      for (let k = 0; k < nL; k++)
        if (d <= this.lods[k].maxDistance) {
          l = k;
          break;
        }
      // histerese: mantém o LOD anterior enquanto a distância estiver perto da fronteira
      const p = prev[c];
      if (p >= 0 && p !== l) {
        const lo = p > 0 ? this.lods[p - 1].maxDistance - LOD_HYST : -Infinity;
        const hi = this.lods[p].maxDistance + LOD_HYST;
        if (d > lo && d <= hi) l = p;
      }
      lodOf[c] = l;
      if (l >= 0) {
        need[l] += cnt;
        sigL[l] = (Math.imul(sigL[l], 31) + c * 4 + l + 1) | 0;
      }
    };
    if (this.stream) for (const [c, sc] of this.stream) consider(c, sc.n);
    else for (let c = 0; c < nChunks; c++) consider(c, this.chunkCount[c]);
    this.lastVersion = g.version;
    this.pending = false;
    let total = 0, changed = false;
    for (let l = 0; l < nL; l++) {
      if (!forced && this.lodSig[l] === sigL[l]) {
        total += this.lodMeshes[l][0].count;
        continue;
      }
      changed = true;
      this.lodSig[l] = sigL[l];
      // capacidade da GPU acompanha o que está carregado (histerese: cresce 1,4×, encolhe abaixo de 30%)
      const cap = this.caps[l];
      if (need[l] > cap) this.buildLod(l, Math.ceil(need[l] * 1.4) + 16);
      else if (cap > 1024 && need[l] < cap * 0.3) this.buildLod(l, Math.max(256, Math.ceil(need[l] * 1.4)));
      const meshes = this.lodMeshes[l];
      const mArr = meshes[0].instanceMatrix.array as Float32Array;
      const cArr = meshes[0].instanceColor?.array as Float32Array | undefined;
      let off = 0;
      const put = (m: Float32Array, col: Float32Array | null, s: number, cnt: number) => {
        mArr.set(m.subarray(s * 16, (s + cnt) * 16), off * 16);
        if (cArr && col) cArr.set(col.subarray(s * 3, (s + cnt) * 3), off * 3);
        off += cnt;
      };
      if (this.stream) {
        for (const [c, sc] of this.stream) if (lodOf[c] === l) put(sc.m, sc.c, 0, sc.n);
      } else
        for (let c = 0; c < nChunks; c++) {
          if (lodOf[c] !== l) continue;
          put(this.sortedM, this.sortedC, this.chunkStart[c], this.chunkCount[c]);
        }
      for (const m of meshes) m.count = off;
      const im = meshes[0].instanceMatrix;
      im.clearUpdateRanges();
      im.addUpdateRange(0, off * 16);
      im.needsUpdate = true;
      const ic = meshes[0].instanceColor;
      if (ic) {
        ic.clearUpdateRanges();
        ic.addUpdateRange(0, off * 3);
        ic.needsUpdate = true;
      }
      if (budget) budget.n -= off;
      total += off;
    }
    prev.set(lodOf);
    return changed ? total : -1;
  }
  private sigL: number[] = [];

  /** Estatística: triângulos desenhados (aprox.). */
  triangles(): number {
    let t = 0;
    for (const meshes of this.lodMeshes)
      for (const m of meshes) t += ((m.geometry.index?.count ?? 0) / 3) * m.count;
    return t;
  }

  /** Estatística: bytes dos buffers de instâncias residentes na GPU. */
  gpuBytes(): number {
    let b = 0;
    for (let l = 0; l < this.caps.length; l++) b += (this.caps[l] ?? 0) * (64 + (this.opts.useColor ? 12 : 0));
    return b;
  }
}
