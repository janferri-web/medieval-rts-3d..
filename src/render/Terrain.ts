import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { createTerrainMaterial } from './TerrainMaterial';

const CHUNK = 128;
/** distâncias (m) da câmera até o chunk para cada LOD */
const LOD_DIST = [170, 340, 620];
/** histerese (m) entre construir e descartar um LOD fino */
const UNLOAD_MARGIN = 96;

interface Chunk {
  x0: number;
  z0: number;
  w: number;
  d: number;
  box: THREE.Box3;
  meshes: (THREE.Mesh | null)[];
  current: number;
}

/**
 * Terreno contínuo em chunks de 128 m com 4 níveis de detalhe (1×, ½, ¼, ⅛ da resolução),
 * saias nas bordas para esconder fissuras entre LODs, culling por frustum e construção
 * progressiva (poucos chunks por frame; o LOD grosso existe desde o início, sem buracos).
 */
export class TerrainSystem {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  readonly fieldTex: THREE.DataTexture;
  readonly fieldData: Uint16Array;
  /** cobertura das lavouras vista de longe (RGB = cor da folhagem em linear, A = cobertura) */
  readonly canopyTex: THREE.DataTexture;
  readonly canopyData: Uint8Array;
  private chunks: Chunk[] = [];
  private frustum = new THREE.Frustum();
  private pm = new THREE.Matrix4();
  private spacing: number;
  private pending: { c: Chunk; lod: number }[] = [];
  /** malhas finas descartadas pelo streaming (diagnóstico) */
  released = 0;

  constructor(
    private world: WorldMap,
    tex: GameTextures,
    q: QualitySettings,
  ) {
    this.group.name = 'terrain';
    // espaçamento do LOD0 conforme a qualidade (o original usava ~1,5 m no perfil médio)
    this.spacing = q.level === 'high' ? 1 : q.level === 'medium' ? 4 / 3 : 2;
    const b = world.bounds;
    const SX = world.sizeX, SZ = world.sizeZ;
    const mkTex = (data: Uint8Array) => {
      const t = new THREE.DataTexture(data, SX, SZ, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      return t;
    };
    // máscara dinâmica dos campos (RGBA half-float): R = terra lavrada, G = coordenada das fileiras (m),
    // B = nível d'água local, A = espaçamento das fileiras
    this.fieldData = new Uint16Array(SX * SZ * 4);
    const half = THREE.DataUtils.toHalfFloat;
    // Areias: o nível d'água continua algumas células além da margem (só para o desenho). Sem isso a
    // interpolação entre o nível do rio e 0 na célula da margem desenha a linha molhada em degraus
    // da grade de 1 m (dentes ao longo do barranco).
    const WL = world.waterLevel.data, AR = world.areias.data;
    const wlDraw = (i: number) => {
      const wl = WL[i];
      if (wl > -100 || AR[i] < 0.02) return wl;
      const ix = i % SX, iz = (i - ix) / SX;
      let best = 1e9, v = wl;
      for (let dz = -4; dz <= 4; dz++) {
        const z = iz + dz;
        if (z < 0 || z >= SZ) continue;
        for (let dx = -4; dx <= 4; dx++) {
          const x = ix + dx;
          if (x < 0 || x >= SX) continue;
          const o = WL[z * SX + x];
          const d = dx * dx + dz * dz;
          if (o > -100 && d < best) {
            best = d;
            v = o;
          }
        }
      }
      return v;
    };
    for (let i = 0; i < SX * SZ; i++) {
      const wl = wlDraw(i);
      this.fieldData[i * 4 + 2] = half(wl > -100 ? wl : 0);
      // A = influência andina (gradiente contínuo de cor grama → puna); negativo = Chapada (cerrado)
      // Areias do Norte contam como Chapada (mesmo sol do cerrado, caminhos de terra arenosa)
      const M = world.areias.data[i];
      this.fieldData[i * 4 + 3] = half(world.andes.data[i] * (1 - M) - Math.max(world.chapada.data[i], M));
    }
    this.fieldTex = new THREE.DataTexture(this.fieldData, SX, SZ, THREE.RGBAFormat, THREE.HalfFloatType);
    this.fieldTex.magFilter = this.fieldTex.minFilter = THREE.LinearFilter;
    this.fieldTex.generateMipmaps = false;
    this.fieldTex.needsUpdate = true;
    this.canopyData = new Uint8Array(SX * SZ * 4);
    // os quatro splats (estáticos) numa só texture array: o sombreador do terreno precisa caber
    // nos 16 amostradores por fragmento dos celulares (senão não compila e o chão fica branco)
    const layer = SX * SZ * 4;
    const sData = new Uint8Array(layer * 4);
    [world.splat, world.splatB, world.splatC, world.splatD].forEach((d, i) => sData.set(d, i * layer));
    const splats = new THREE.DataArrayTexture(sData, SX, SZ, 4);
    splats.format = THREE.RGBAFormat;
    splats.type = THREE.UnsignedByteType;
    splats.magFilter = splats.minFilter = THREE.LinearFilter;
    splats.wrapS = splats.wrapT = THREE.ClampToEdgeWrapping;
    splats.generateMipmaps = false;
    splats.needsUpdate = true;
    this.canopyTex = mkTex(this.canopyData);
    this.material = createTerrainMaterial(tex, splats, this.fieldTex, this.canopyTex, b, q);

    for (let z0 = b.z0; z0 < b.z1 - 1e-3; z0 += CHUNK)
      for (let x0 = b.x0; x0 < b.x1 - 1e-3; x0 += CHUNK) {
        const w = Math.min(CHUNK, b.x1 - x0), d = Math.min(CHUNK, b.z1 - z0);
        let mn = 1e9, mx = -1e9;
        for (let s = 0; s <= 16; s++)
          for (let t = 0; t <= 16; t++) {
            const h = world.heightAt(x0 + (w * s) / 16, z0 + (d * t) / 16);
            mn = Math.min(mn, h);
            mx = Math.max(mx, h);
          }
        const c: Chunk = { x0, z0, w, d, box: new THREE.Box3(new THREE.Vector3(x0, mn - 8, z0), new THREE.Vector3(x0 + w, mx + 2, z0 + d)), meshes: [null, null, null, null], current: -1 };
        // LOD mais grosso imediatamente: o mapa inteiro existe desde o primeiro frame
        this.build(c, 3);
        this.chunks.push(c);
      }
  }

  /** Atualiza visibilidade/LOD e constrói no máximo `budget` malhas por chamada. */
  update(camera: THREE.PerspectiveCamera, budget = 2) {
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    const cp = camera.position;
    this.pending.length = 0;
    for (const c of this.chunks) {
      const vis = this.frustum.intersectsBox(c.box);
      const dist = c.box.distanceToPoint(cp);
      let want = LOD_DIST.findIndex((d) => dist < d);
      if (want < 0) want = 3;
      // usa o melhor LOD disponível até o desejado ficar pronto
      let use = want;
      while (use < 3 && !c.meshes[use]) use++;
      if (use !== want && vis) this.pending.push({ c, lod: want });
      if (use !== c.current) {
        if (c.current >= 0 && c.meshes[c.current]) c.meshes[c.current]!.visible = false;
        c.current = use;
      }
      c.meshes[use]!.visible = vis;
      // streaming: LODs finos de setores que ficaram longe saem da memória (CPU e GPU);
      // o LOD grosso permanece residente (proxy do mapa inteiro, sem buracos)
      for (let l = 0; l < 3; l++) {
        const m = c.meshes[l];
        if (m && l !== use && dist > LOD_DIST[l] + UNLOAD_MARGIN) {
          m.removeFromParent();
          m.geometry.dispose();
          c.meshes[l] = null;
          this.released++;
        }
      }
    }
    // constrói primeiro o que está mais perto (mais detalhado)
    this.pending.sort((a, b) => a.lod - b.lod);
    // orçamento de tempo: no máximo `budget` malhas e, depois da primeira, só enquanto couber em ~3 ms
    const t0 = performance.now();
    for (let i = 0; i < Math.min(budget, this.pending.length); i++) {
      if (i > 0 && performance.now() - t0 > 3) break;
      this.build(this.pending[i].c, this.pending[i].lod);
    }
    return this.pending.length;
  }

  /** Constrói tudo o que falta para a vista atual (carregamento inicial e capturas). */
  warmup(camera: THREE.PerspectiveCamera) {
    for (let i = 0; i < 64 && this.update(camera, 4) > 0; i++);
  }

  private build(c: Chunk, lod: number) {
    if (c.meshes[lod]) return;
    const step = this.spacing * Math.pow(2, lod);
    const nx = Math.max(2, Math.round(c.w / step)), nz = Math.max(2, Math.round(c.d / step));
    const W = this.world;
    const vx = nx + 1, vz = nz + 1;
    const skirt = 2 * (vx + vz);
    const vCount = vx * vz + skirt;
    const pos = new Float32Array(vCount * 3);
    const nrm = new Float32Array(vCount * 3);
    const tmp = new THREE.Vector3();
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const x = c.x0 + (c.w * i) / nx, z = c.z0 + (c.d * j) / nz;
        const k = (j * vx + i) * 3;
        pos[k] = x;
        pos[k + 1] = W.heightAt(x, z);
        pos[k + 2] = z;
        W.normalAt(x, z, tmp);
        nrm[k] = tmp.x;
        nrm[k + 1] = tmp.y;
        nrm[k + 2] = tmp.z;
      }
    const idx: number[] = [];
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * vx + i, b = a + 1, cc = a + vx, d = cc + 1;
        if ((i + j) % 2 === 0) idx.push(a, cc, b, b, cc, d);
        else idx.push(a, cc, d, a, d, b);
      }
    // saias: cópia das bordas rebaixada (profundidade cresce com o espaçamento do LOD)
    const drop = 1.5 + step * 2.5;
    let s = vx * vz;
    const edge = (list: number[], flip: boolean) => {
      const start = s;
      for (const v of list) {
        pos[s * 3] = pos[v * 3];
        pos[s * 3 + 1] = pos[v * 3 + 1] - drop;
        pos[s * 3 + 2] = pos[v * 3 + 2];
        nrm[s * 3] = nrm[v * 3];
        nrm[s * 3 + 1] = nrm[v * 3 + 1];
        nrm[s * 3 + 2] = nrm[v * 3 + 2];
        s++;
      }
      for (let q = 0; q < list.length - 1; q++) {
        const a = list[q], b = list[q + 1], a2 = start + q, b2 = start + q + 1;
        if (flip) idx.push(a, b, a2, b, b2, a2);
        else idx.push(a, a2, b, b, a2, b2);
      }
    };
    const row = (j: number) => Array.from({ length: vx }, (_, i) => j * vx + i);
    const col = (i: number) => Array.from({ length: vz }, (_, j) => j * vx + i);
    edge(row(0), false);
    edge(row(nz), true);
    edge(col(0), true);
    edge(col(nx), false);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setIndex(vCount > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    geo.boundingBox = c.box.clone();
    geo.boundingSphere = c.box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false; // o culling é feito por chunk aqui
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.name = `terrain.${c.x0}.${c.z0}.L${lod}`;
    c.meshes[lod] = mesh;
    this.group.add(mesh);
  }

  /**
   * Refaz as malhas dos chunks que cruzam o retângulo (após nivelar o terreno para uma obra).
   * O LOD grosso é refeito na hora; os finos voltam a ser construídos progressivamente.
   */
  invalidate(minX: number, maxX: number, minZ: number, maxZ: number) {
    for (const c of this.chunks) {
      if (c.x0 > maxX + 2 || c.x0 + c.w < minX - 2 || c.z0 > maxZ + 2 || c.z0 + c.d < minZ - 2) continue;
      for (let l = 0; l < 4; l++) {
        const m = c.meshes[l];
        if (!m) continue;
        m.removeFromParent();
        m.geometry.dispose();
        c.meshes[l] = null;
      }
      c.current = -1;
      this.build(c, 3);
    }
  }

  /** Marca a máscara de campos para reenvio à GPU (após pintar `fieldData`). */
  fieldsChanged() {
    this.fieldTex.needsUpdate = true;
  }

  stats() {
    let vis = 0, tris = 0;
    for (const c of this.chunks) {
      const m = c.current >= 0 ? c.meshes[c.current] : null;
      if (m && m.visible) {
        vis++;
        tris += m.geometry.index!.count / 3;
      }
    }
    let resident = 0, bytes = 0;
    for (const c of this.chunks)
      for (const m of c.meshes)
        if (m) {
          resident++;
          const g = m.geometry;
          bytes += (g.attributes.position.array as Float32Array).byteLength * 2 + (g.index!.array as Uint16Array).byteLength;
        }
    return { chunks: this.chunks.length, visible: vis, triangles: tris, residentMeshes: resident, gpuBytes: bytes, released: this.released };
  }
}
