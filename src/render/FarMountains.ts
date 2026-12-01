import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import { makePunaHeight } from '../world/MapGenerator';
import { MAP } from '../world/MapConfig';
import { smoothstep } from '../utils/math';
import { replaceChunk } from './GlobalUniforms';
import { patchMaterial } from './Materials';
import { Simplex2 } from '../utils/noise';

/**
 * Cordilheira distante (fora dos dados de 1 m): malha de baixa resolução (~14 m) com a mesma
 * função de relevo da puna, maciços maiores ao longe, cores por vértice (capim seco, rocha,
 * cascalho, neve só nos cumes) e perspectiva atmosférica própria — mantém a silhueta legível
 * sem custo de detalhe. Dentro da área de dados fica escondida sob o terreno real.
 */
export function createFarMountains(world: WorldMap): THREE.Mesh {
  const H = makePunaHeight();
  const nC = new Simplex2(MAP.seed + 505);
  const b = MAP.bounds;
  const X0 = -2100, X1 = -520, Z0 = -1500, Z1 = 1500, step = 14;
  const nx = Math.round((X1 - X0) / step), nz = Math.round((Z1 - Z0) / step);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const col = new Float32Array((nx + 1) * (nz + 1) * 3);
  const inside = (x: number, z: number) => x > b.x0 + 6 && x < b.x1 && z > b.z0 + 6 && z < b.z1 - 6;
  // maciços maiores à medida que se afasta da área jogável (oeste, norte e sul)
  const grandAt = (x: number, z: number) => Math.max(smoothstep(-760, -1150, x), smoothstep(320, 700, Math.abs(z)) * smoothstep(-560, -700, x));
  const height = (x: number, z: number) => (inside(x, z) ? world.heightAt(x, z) - 6 : H(x, z, grandAt(x, z)));
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = X0 + i * step, z = Z0 + j * step;
      const k = (j * (nx + 1) + i) * 3;
      const h = height(x, z);
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
      const hx = height(x + step, z) - height(x - step, z), hz = height(x, z + step) - height(x, z - step);
      const slope = Math.hypot(hx, hz) / (2 * step);
      const nb = nC.fbm(x / 90, z / 90, 3);
      // cores: capim dourado nos sopés, solo/cascalho ocre, rocha cinza-violácea, neve nos cumes
      const grass = [0.55, 0.5, 0.33], soil = [0.5, 0.42, 0.33], rock = [0.4, 0.38, 0.38], snow = [0.93, 0.95, 0.98];
      let c = grass;
      const tRock = smoothstep(0.35, 0.75, slope + nb * 0.2) * 0.8 + smoothstep(60, 180, h) * 0.5;
      const tSoil = smoothstep(30, 90, h + nb * 30);
      c = c.map((v, q) => v + (soil[q] - v) * tSoil);
      c = c.map((v, q) => v + (rock[q] - v) * Math.min(1, tRock));
      const snowLine = 230 + nb * 40;
      const tSnow = smoothstep(snowLine, snowLine + 50, h) * (1 - smoothstep(0.9, 1.5, slope));
      c = c.map((v, q) => v + (snow[q] - v) * tSnow);
      const var1 = 0.88 + nC.fbm(x / 40 + 5, z / 40, 2) * 0.12;
      col[k] = c[0] * var1;
      col[k + 1] = c[1] * var1;
      col[k + 2] = c[2] * var1;
    }
  const idx: number[] = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, bb = a + 1, c = a + nx + 1, d = c + 1;
      // pula quads totalmente escondidos sob o terreno real
      const cx = X0 + (i + 0.5) * step, cz = Z0 + (j + 0.5) * step;
      if (inside(cx - step, cz - step) && inside(cx + step, cz + step) && cx > b.x0 + 40) continue;
      idx.push(a, c, bb, bb, c, d);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  patchMaterial(
    mat,
    {},
    (shader) => {
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // detalhe de rocha/estrias por ruído em escala de encosta
  vec4 nz = texture2D(uNoise, vWorldPosCS.xz / 55.0 + vWorldPosCS.y / 140.0);
  vec4 nz2 = texture2D(uNoise, vWorldPosCS.xz / 13.0);
  diffuseColor.rgb *= 0.82 + 0.3 * nz.r * (0.7 + 0.3 * nz2.g);
}`,
      );
      // perspectiva atmosférica própria: azula e clareia com a distância sem apagar a silhueta
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <fog_fragment>',
        `#ifdef USE_FOG
{
  // mesma neblina da cena (continuidade com o terreno real), limitada para a silhueta nunca sumir
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  float k = min(fogFactor, 0.72) + (1.0 - exp(-vFogDepth / 2600.0)) * 0.12;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, k);
}
#endif`,
      );
    },
    'far-mountains',
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'far-mountains';
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
