import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import { grandAt as grandAtW, makeChapadaHeight, makeNorthBase, makePunaHeight } from '../world/MapGenerator';
import { makeAreiasHeight, makeAreiasMask } from '../world/Areias';
import { makeFalconSea } from '../world/FalconIsle';
import { MAP } from '../world/MapConfig';
import { lerp, smoothstep } from '../utils/math';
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
  const mesh = new THREE.Mesh(geo, farMaterial());
  mesh.name = 'far-mountains';
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

let _farMat: THREE.MeshStandardMaterial | null = null;
/** Material das malhas do horizonte (cor por vértice, detalhe por ruído, perspectiva atmosférica). */
function farMaterial() {
  if (_farMat) return _farMat;
  const mat = (_farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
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
  return mat;
}

/**
 * Horizonte norte (além dos dados da Chapada): mesmo relevo da Chapada (planície, colinas, serras
 * das bordas) continuando para fora e chapadões tabulares com escarpas ao longe — malha de ~16 m,
 * cores por vértice (capim do cerrado verde-dourado, solo avermelhado, paredões de quartzito
 * cinza). A oeste se funde ao relevo da puna (mesma regra da cordilheira distante). Dentro da área
 * de dados fica escondida sob o terreno real.
 */
export function createChapadaHorizon(world: WorldMap): THREE.Mesh {
  const chap = makeChapadaHeight();
  const puna = makePunaHeight();
  const nC = new Simplex2(MAP.seed + 515);
  const nM = new Simplex2(MAP.seed + 516);
  const b = MAP.bounds;
  const X0 = -600, X1 = 1500, Z0 = -2300, Z1 = -240, step = 16;
  const nx = Math.round((X1 - X0) / step), nz = Math.round((Z1 - Z0) / step);
  const inside = (x: number, z: number) => x > b.x0 + 6 && x < b.x1 - 6 && z > b.z0 + 6 && z < b.z1 - 6;
  // chapadões ao longe: platôs com borda irregular (escarpa) acima da planície
  const far = (x: number, z: number) => {
    const out = Math.max(smoothstep(-760, -1000, z), smoothstep(300, 560, x));
    if (out <= 0) return 0;
    const e = nM.fbm(x / 420, z / 420, 4) + 0.35 * nM.fbm(x / 120 + 7, z / 120, 3);
    const plateau = smoothstep(-0.05, 0.08, e);
    const level = 60 + 70 * smoothstep(-900, -1900, z) + 40 * smoothstep(500, 1300, x);
    return out * (plateau * level + nM.ridged(x / 160, z / 160, 3) * 10 * out);
  };
  // Areias do Norte: o relevo do módulo continua além da borda (vale do rio, serra de arenito)
  const north = makeNorthBase();
  const aMask = makeAreiasMask();
  const ar = makeAreiasHeight();
  const LZ0 = MAP.legacyZ0;
  /** peso das Areias no vértice (para as cores) */
  let lastM = 0;
  // Mar do Falcão: a leste da borda antiga e ao sul da costa norte, o horizonte é fundo de mar
  const fsea = makeFalconSea();
  const height = (x: number, z: number) => {
    lastM = 0;
    if (inside(x, z)) return world.heightAt(x, z) - 6;
    const hc0 = chap.H(x, z) + far(x, z);
    // oeste: funde-se ao relevo andino/boreal distante
    const w = smoothstep(-380, -560, x);
    let hc = w > 0 ? hc0 + (puna(x, z, grandAtW(x, z)) - hc0) * w : hc0;
    if (z < LZ0) hc = lerp(hc, north(x, z), smoothstep(0, 64, LZ0 - z));
    const M = aMask(x, z);
    if (M > 0.001) {
      hc = lerp(hc, ar.H(x, z), M);
      lastM = M;
    }
    if (x > MAP.legacyX1) {
      const sw = smoothstep(-8, 10, z - fsea.coastZ(x)) * smoothstep(MAP.legacyX1, MAP.legacyX1 + 40, x);
      if (sw > 0) hc = lerp(hc, -16, sw);
    }
    return hc;
  };
  const vx = nx + 1;
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const col = new Float32Array((nx + 1) * (nz + 1) * 3);
  const hs = new Float32Array((nx + 1) * (nz + 1));
  const ms = new Float32Array((nx + 1) * (nz + 1));
  const ts = new Float32Array((nx + 1) * (nz + 1) * 3);
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * vx + i;
      hs[k] = height(X0 + i * step, Z0 + j * step);
      ms[k] = lastM;
      if (lastM > 0) {
        ts[k * 3] = Math.min(1, ar.terms.dune / 8);
        ts[k * 3 + 1] = Math.max(ar.terms.cliff, ar.terms.plateau * 0.6);
        ts[k * 3 + 2] = Math.max(ar.terms.wet, ar.terms.water > -100 ? 1 : 0);
      }
    }
  const hAt = (i: number, j: number) => hs[Math.min(nz, Math.max(0, j)) * vx + Math.min(nx, Math.max(0, i))];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = X0 + i * step, z = Z0 + j * step;
      const k = (j * vx + i) * 3;
      const h = hAt(i, j);
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
      const slope = Math.hypot(hAt(i + 1, j) - hAt(i - 1, j), hAt(i, j + 1) - hAt(i, j - 1)) / (2 * step);
      const nb = nC.fbm(x / 80, z / 80, 3);
      const grass = [0.46, 0.45, 0.26], gold = [0.56, 0.5, 0.3], soil = [0.52, 0.36, 0.26], rock = [0.43, 0.41, 0.38];
      const tg = smoothstep(-0.2, 0.4, nb);
      let c = grass.map((v, q) => v + (gold[q] - v) * tg);
      c = c.map((v, q) => v + (soil[q] - v) * smoothstep(0.35, 0.7, slope + nb * 0.1) * 0.6);
      c = c.map((v, q) => v + (rock[q] - v) * smoothstep(0.6, 1.1, slope + nb * 0.2));
      // Areias: campo de areia dourado, dunas laranja, arenito ocre em faixas, baixadas verdes
      const M = ms[j * vx + i];
      if (M > 0.01) {
        const kk = (j * vx + i) * 3;
        const sandC = [0.62, 0.5, 0.34], duneC = [0.7, 0.44, 0.27], stoneC = [0.6, 0.44, 0.32], wetC = [0.3, 0.34, 0.18];
        let a = sandC.map((v, q) => v + (gold[q] - v) * 0.35 * tg);
        a = a.map((v, q) => v + (duneC[q] - v) * ts[kk]);
        const band = 0.92 + 0.1 * Math.sin(h * 1.3);
        a = a.map((v, q) => v + (stoneC[q] * band - v) * Math.max(ts[kk + 1], smoothstep(0.5, 1.0, slope)));
        a = a.map((v, q) => v + (wetC[q] - v) * ts[kk + 2] * 0.8);
        c = c.map((v, q) => v + (a[q] - v) * M);
      }
      const var1 = 0.86 + nC.fbm(x / 35 + 5, z / 35, 2) * 0.12;
      col[k] = c[0] * var1;
      col[k + 1] = c[1] * var1;
      col[k + 2] = c[2] * var1;
    }
  const idx: number[] = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * vx + i, bb = a + 1, c = a + vx, d = c + 1;
      const cx = X0 + (i + 0.5) * step, cz = Z0 + (j + 0.5) * step;
      if (inside(cx - step, cz - step) && inside(cx + step, cz + step)) continue;
      idx.push(a, c, bb, bb, c, d);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, farMaterial());
  mesh.name = 'chapada-horizon';
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
