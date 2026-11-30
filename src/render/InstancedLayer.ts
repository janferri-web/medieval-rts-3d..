import * as THREE from 'three';
import { MAP } from '../world/MapConfig';

/**
 * Grade de chunks compartilhada: a cada frame calcula visibilidade (frustum) e
 * distância de cada chunk até a câmera. As camadas instanciadas usam esse resultado.
 */
export class ChunkGrid {
  readonly n: number;
  readonly size = MAP.chunkSize;
  readonly half = MAP.worldHalf;
  readonly visible: Uint8Array;
  readonly distance: Float32Array;
  readonly minY: Float32Array;
  readonly maxY: Float32Array;
  private frustum = new THREE.Frustum();
  private mat = new THREE.Matrix4();
  private box = new THREE.Box3();
  version = 0;

  constructor(heightAt: (x: number, z: number) => number) {
    this.n = Math.ceil((this.half * 2) / this.size);
    const c = this.n * this.n;
    this.visible = new Uint8Array(c);
    this.distance = new Float32Array(c);
    this.minY = new Float32Array(c);
    this.maxY = new Float32Array(c);
    for (let j = 0; j < this.n; j++)
      for (let i = 0; i < this.n; i++) {
        let mn = 1e9;
        let mx = -1e9;
        for (let s = 0; s <= 8; s++)
          for (let t = 0; t <= 8; t++) {
            const h = heightAt(-this.half + (i + s / 8) * this.size, -this.half + (j + t / 8) * this.size);
            mn = Math.min(mn, h);
            mx = Math.max(mx, h);
          }
        this.minY[j * this.n + i] = mn - 2;
        this.maxY[j * this.n + i] = mx + 26; // margem para a altura das árvores
      }
  }

  chunkIndex(x: number, z: number): number {
    const i = Math.min(this.n - 1, Math.max(0, Math.floor((x + this.half) / this.size)));
    const j = Math.min(this.n - 1, Math.max(0, Math.floor((z + this.half) / this.size)));
    return j * this.n + i;
  }

  update(camera: THREE.PerspectiveCamera) {
    this.mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.mat);
    const cp = camera.position;
    for (let j = 0; j < this.n; j++)
      for (let i = 0; i < this.n; i++) {
        const k = j * this.n + i;
        const x0 = -this.half + i * this.size;
        const z0 = -this.half + j * this.size;
        this.box.min.set(x0, this.minY[k], z0);
        this.box.max.set(x0 + this.size, this.maxY[k], z0 + this.size);
        this.visible[k] = this.frustum.intersectsBox(this.box) ? 1 : 0;
        this.distance[k] = this.box.distanceToPoint(cp);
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

/**
 * Camada de objetos instanciados (uma variante de árvore, um tipo de planta, rocha...)
 * com culling por chunk, seleção de LOD por distância e atualização incremental dos buffers.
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
  private lastSignature = -1;
  private lastVersion = -1;
  count = 0;

  constructor(
    readonly name: string,
    private lods: LodSpec[],
    private grid: ChunkGrid,
    private opts: { castShadow: boolean; receiveShadow?: boolean; useColor?: boolean },
  ) {
    this.group.name = name;
  }

  /** Adiciona uma instância; retorna seu identificador (ordem de inserção). */
  add(m: THREE.Matrix4, color?: THREE.Color): number {
    const e = m.elements;
    for (let i = 0; i < 16; i++) this.matrices.push(e[i]);
    if (this.opts.useColor) this.colors.push(color?.r ?? 1, color?.g ?? 1, color?.b ?? 1);
    this.chunkOf.push(this.grid.chunkIndex(e[12], e[14]));
    return this.count++;
  }

  private sortedIndex!: Int32Array;
  /** Remove visualmente uma instância (ex.: árvore derrubada). */
  hide(id: number) {
    const k = this.sortedIndex[id];
    this.sortedM.fill(0, k * 16, k * 16 + 16);
    this.lastSignature = -1;
    this.lastVersion = -1;
  }

  /** Ordena instâncias por chunk e cria as malhas. Chamar após adicionar todas as instâncias. */
  finalize() {
    const n = this.count;
    const nChunks = this.grid.n * this.grid.n;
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
    for (const lod of this.lods) {
      const meshes: THREE.InstancedMesh[] = [];
      let sharedMatrix: THREE.InstancedBufferAttribute | null = null;
      let sharedColor: THREE.InstancedBufferAttribute | null = null;
      for (const part of lod.parts) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, n);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (sharedMatrix) mesh.instanceMatrix = sharedMatrix;
        else sharedMatrix = mesh.instanceMatrix;
        if (this.opts.useColor) {
          if (!sharedColor) {
            sharedColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
            sharedColor.setUsage(THREE.DynamicDrawUsage);
          }
          mesh.instanceColor = sharedColor;
        }
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = this.opts.castShadow;
        mesh.receiveShadow = this.opts.receiveShadow ?? true;
        if (part.depthMaterial) mesh.customDepthMaterial = part.depthMaterial;
        mesh.name = `${this.name}.lod${this.lodMeshes.length}`;
        meshes.push(mesh);
        this.group.add(mesh);
      }
      this.lodMeshes.push(meshes);
    }
  }

  /** Atualiza buffers conforme visibilidade/LOD dos chunks. Retorna nº de instâncias desenhadas. */
  update(): number {
    if (this.count === 0) return 0;
    const g = this.grid;
    if (g.version === this.lastVersion) return -1;
    const forced = this.lastVersion === -1;
    this.lastVersion = g.version;
    const nChunks = g.n * g.n;
    const nL = this.lods.length;
    // assinatura do estado (chunk visível + LOD) para evitar reenvio desnecessário
    let sig = 0;
    const lodOf = new Int8Array(nChunks).fill(-1);
    for (let c = 0; c < nChunks; c++) {
      if (!this.chunkCount[c] || !g.visible[c]) continue;
      const d = g.distance[c];
      let l = -1;
      for (let k = 0; k < nL; k++)
        if (d <= this.lods[k].maxDistance) {
          l = k;
          break;
        }
      lodOf[c] = l;
      if (l >= 0) sig = (Math.imul(sig, 31) + c * 4 + l + 1) | 0;
    }
    if (sig === this.lastSignature && !forced) return -1;
    this.lastSignature = sig;
    let total = 0;
    for (let l = 0; l < nL; l++) {
      const meshes = this.lodMeshes[l];
      const mArr = meshes[0].instanceMatrix.array as Float32Array;
      const cArr = meshes[0].instanceColor?.array as Float32Array | undefined;
      let off = 0;
      for (let c = 0; c < nChunks; c++) {
        if (lodOf[c] !== l) continue;
        const s = this.chunkStart[c];
        const cnt = this.chunkCount[c];
        mArr.set(this.sortedM.subarray(s * 16, (s + cnt) * 16), off * 16);
        if (cArr) cArr.set(this.sortedC.subarray(s * 3, (s + cnt) * 3), off * 3);
        off += cnt;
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
      total += off;
    }
    return total;
  }

  /** Estatística: triângulos desenhados (aprox.). */
  triangles(): number {
    let t = 0;
    for (const meshes of this.lodMeshes)
      for (const m of meshes) t += ((m.geometry.index?.count ?? 0) / 3) * m.count;
    return t;
  }
}
