import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { GameTextures } from '../core/Assets';
import { replaceChunk } from './GlobalUniforms';
import { patchMaterial } from './Materials';

/**
 * Águas da puna (lagoas, bofedales, riachos): superfície que segue o nível local da água
 * (inclinada nos riachos), rasa e transparente por profundidade, reflexo do céu (IBL),
 * correnteza discreta ao longo do riacho e bordas suaves contra o terreno.
 * Malha única indexada (1 m) gerada só onde há água — uma chamada de desenho.
 */
export class WetlandWater {
  readonly mesh: THREE.Mesh;

  constructor(world: WorldMap, tex: GameTextures) {
    const W = world.waterLevel;
    const SX = W.sizeX, SZ = W.sizeZ;
    const vIndex = new Int32Array(SX * SZ).fill(-1);
    const pos: number[] = [], depth: number[] = [], flow: number[] = [];
    const idx: number[] = [];
    const level = (i: number, j: number) => {
      // nível no vértice: média dos vizinhos com água definida (borda contínua)
      let s = 0, c = 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const ii = Math.min(SX - 1, Math.max(0, i + di)), jj = Math.min(SZ - 1, Math.max(0, j + dj));
          const v = W.data[jj * SX + ii];
          if (v > -100) {
            s += v;
            c++;
          }
        }
      return c ? s / c : -1e4;
    };
    const vert = (i: number, j: number) => {
      const k = j * SX + i;
      if (vIndex[k] >= 0) return vIndex[k];
      const x = W.coordX(i), z = W.coordZ(j);
      const y = level(i, j);
      const h = world.height.data[k];
      // gradiente do nível = direção e força da correnteza
      const gx = level(Math.min(SX - 1, i + 2), j) - level(Math.max(0, i - 2), j);
      const gz = level(i, Math.min(SZ - 1, j + 2)) - level(i, Math.max(0, j - 2));
      const g = Math.hypot(gx, gz);
      const sp = g > 1e-4 && g < 2 ? Math.min(1, g * 18) : 0;
      vIndex[k] = pos.length / 3;
      pos.push(x, y, z);
      depth.push(y - h);
      flow.push(sp > 0 ? (-gx / g) * sp : 0, sp > 0 ? (-gz / g) * sp : 0);
      return vIndex[k];
    };
    for (let j = 0; j < SZ - 1; j++)
      for (let i = 0; i < SX - 1; i++) {
        const k = j * SX + i;
        // célula com água definida em algum canto e terreno abaixo do nível
        let any = false, wet = false;
        for (const kk of [k, k + 1, k + SX, k + SX + 1]) {
          if (W.data[kk] > -100) {
            any = true;
            if (world.height.data[kk] < W.data[kk] + 0.05) wet = true;
          }
        }
        if (!any || !wet) continue;
        const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
        idx.push(a, c, b, b, c, d);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();

    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.45 });
    const uniforms = { uWaterNormal: { value: tex.waterNormal } };
    patchMaterial(
      mat,
      {},
      (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = replaceChunk(shader.vertexShader, '#include <common>', '#include <common>\nattribute float aDepth;\nattribute vec2 aFlow;\nvarying float vDepth;\nvarying vec2 vFlow;');
        shader.vertexShader = replaceChunk(shader.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nvDepth = aDepth;\nvFlow = aFlow;');
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <common>',
          `#include <common>
uniform sampler2D uWaterNormal;
varying float vDepth;
varying vec2 vFlow;
vec3 wN;`,
        );
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <map_fragment>',
          `{
  vec3 wp = vWorldPosCS;
  float t = uTime;
  float d = max(vDepth, 0.0);
  float fl = length(vFlow);
  // correnteza: as ondulações deslizam ao longo do riacho; águas paradas só tremulam
  vec2 adv = vFlow * t * 0.55;
  vec2 uv1 = wp.xz / 3.2 - adv + vec2(t * 0.012, t * 0.008);
  vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * wp.xz / 8.5 - adv * 0.6 - vec2(t * 0.007, -t * 0.011);
  vec3 n1 = texture2D(uWaterNormal, uv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(uWaterNormal, uv2).xyz * 2.0 - 1.0;
  vec2 nxy = (n1.xy * 0.55 + n2.xy * 0.5) * mix(0.16, 0.42, fl);
  // brisa: áreas calmas espelham o céu (como nas fotos), áreas crespas quebram o reflexo
  float gust = texture2D(uNoise, wp.xz / 60.0 + vec2(t * 0.008, t * 0.004)).g;
  nxy *= mix(0.35, 1.0, smoothstep(0.35, 0.8, gust));
  wN = normalize(vec3(nxy.x, 1.0, nxy.y));
  // cor: muito transparente no raso (fundo visível), azul profundo nas partes fundas
  vec3 shallow = vec3(0.12, 0.2, 0.22);
  vec3 deep = vec3(0.015, 0.05, 0.11);
  vec3 col = mix(shallow, deep, smoothstep(0.1, 1.0, d));
  float alpha = mix(0.12, 0.88, 1.0 - exp(-d * 1.4));
  alpha *= smoothstep(0.0, 0.06, d);
  // espuma leve onde a correnteza bate (riachos rasos)
  float fn = texture2D(uNoise, wp.xz / 1.6 - adv * 1.3).a;
  float foam = fl * smoothstep(0.62, 0.8, fn) * (1.0 - smoothstep(0.1, 0.5, d)) * smoothstep(0.0, 0.05, d);
  col = mix(col, vec3(0.82, 0.85, 0.84), foam * 0.6);
  alpha = max(alpha, foam * 0.5);
  diffuseColor = vec4(col, alpha);
}`,
        );
        shader.fragmentShader = replaceChunk(shader.fragmentShader, '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);');
        shader.fragmentShader = replaceChunk(
          shader.fragmentShader,
          '#include <opaque_fragment>',
          `{
  float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
  diffuseColor.a = clamp(diffuseColor.a + fres * 0.55 * smoothstep(0.0, 0.1, vDepth), 0.0, 1.0);
}
#include <opaque_fragment>`,
        );
      },
      'wetland-water',
    );
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.renderOrder = 10;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'wetland-water';
  }
}
