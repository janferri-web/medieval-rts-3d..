import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { createTerrainMaterial } from './TerrainMaterial';

/** Malha contínua do terreno gerada a partir do heightfield do WorldMap. */
export function createTerrain(world: WorldMap, tex: GameTextures, q: QualitySettings): THREE.Mesh {
  const seg = q.terrainSegments;
  const size = world.half * 2;
  const geo = new THREE.BufferGeometry();
  const vCount = (seg + 1) * (seg + 1);
  const pos = new Float32Array(vCount * 3);
  const nrm = new Float32Array(vCount * 3);
  const tmp = new THREE.Vector3();
  for (let j = 0; j <= seg; j++) {
    const z = -world.half + (j / seg) * size;
    for (let i = 0; i <= seg; i++) {
      const x = -world.half + (i / seg) * size;
      const k = (j * (seg + 1) + i) * 3;
      pos[k] = x;
      pos[k + 1] = world.heightAt(x, z);
      pos[k + 2] = z;
      world.normalAt(x, z, tmp);
      nrm[k] = tmp.x;
      nrm[k + 1] = tmp.y;
      nrm[k + 2] = tmp.z;
    }
  }
  const idx = new Uint32Array(seg * seg * 6);
  let p = 0;
  for (let j = 0; j < seg; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i;
      const b = a + 1;
      const c = a + seg + 1;
      const d = c + 1;
      // alterna diagonal para evitar artefatos direcionais
      if ((i + j) % 2 === 0) {
        idx[p++] = a; idx[p++] = c; idx[p++] = b;
        idx[p++] = b; idx[p++] = c; idx[p++] = d;
      } else {
        idx[p++] = a; idx[p++] = c; idx[p++] = d;
        idx[p++] = a; idx[p++] = d; idx[p++] = b;
      }
    }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  const splat = new THREE.DataTexture(world.splat, world.size, world.size, THREE.RGBAFormat, THREE.UnsignedByteType);
  splat.magFilter = THREE.LinearFilter;
  splat.minFilter = THREE.LinearFilter;
  splat.wrapS = splat.wrapT = THREE.ClampToEdgeWrapping;
  splat.generateMipmaps = false;
  splat.needsUpdate = true;

  const mesh = new THREE.Mesh(geo, createTerrainMaterial(tex, splat, world.size / world.resolution, q));
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'terrain';
  return mesh;
}
