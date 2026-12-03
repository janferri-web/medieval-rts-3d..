import * as THREE from 'three';
import type { RigInfo } from '../anim/Rig';
import { patchMaterial } from '../render/Materials';
import { replaceChunk } from '../render/GlobalUniforms';

/**
 * Armadura de placas da cavalaria pesada (etapa 5, revisão 2): carapaça gerada a partir da própria
 * malha MakeHuman do avatar — os vértices de cada região são empurrados para fora ao longo da
 * normal (espessura por peça) e mantêm os pesos de skinning, de modo que as placas acompanham o
 * corpo sem atravessá-lo. Cada região vira uma peça histórica:
 *  - couraça (peito/costas) lisa com quilha central;
 *  - escarcelas e faldas (cintura/quadril) em lâminas horizontais sobrepostas;
 *  - gorjal (pescoço) em lâminas;
 *  - ombreiras em lâminas com debrum dourado, braçais lisos, cotoveleiras em lâminas;
 *  - coxotes lisos, joelheiras em lâminas, grevas lisas, escarpes em lâminas;
 *  - manoplas em lâminas finas.
 * O relevo das lâminas (degrau, frincha escura, debrum) é desenhado no sombreador a partir de uma
 * coordenada por vértice ao longo do membro (`aBand`, em unidades de lâmina) e do tipo (`aKind`:
 * 0 lisa, 1 lâminas, 2 lâminas com debrum dourado).
 */

interface Region {
  off: number; // afastamento da pele (m)
  kind: 0 | 1 | 2;
  lame: number; // comprimento da lâmina (m)
  /** coordenada ao longo do membro (m) */
  axis: (p: THREE.Vector3) => number;
  /** ajuste fino do afastamento por posição */
  offAt?: (p: THREE.Vector3) => number;
}

const shellCache = new Map<string, THREE.BufferGeometry>();

function classify(rig: RigInfo) {
  const R = (n: string) => rig.rest.get(n) ?? new THREE.Vector3();
  const along = (a: string, b: string) => {
    const A = R(a), B = R(b);
    const d = B.clone().sub(A);
    const L = d.length() || 1;
    d.normalize();
    return { A, d, L, s: (p: THREE.Vector3) => p.clone().sub(A).dot(d) };
  };
  const chestZ = R('chest').z;
  const waistY = R('spineLow').y + 0.03;
  return (bone: string, p: THREE.Vector3): Region | null => {
    const side = bone.endsWith('_L') ? '_L' : bone.endsWith('_R') ? '_R' : '';
    const base = side ? bone.slice(0, -2) : bone;
    if (base === 'chest' || base === 'spineMid' || (base === 'spineLow' && p.y > waistY)) {
      // couraça: quilha central na frente
      return {
        off: 0.024,
        kind: 0,
        lame: 1,
        axis: () => 0.5,
        offAt: (q) => (q.z > chestZ ? 0.012 * Math.max(0, 1 - Math.abs(q.x) / 0.05) : 0),
      };
    }
    if (base === 'spineLow' || base === 'hips') {
      // escarcela e faldas: lâminas de cima para baixo, abrindo como saia sobre as coxas
      return { off: 0.03, kind: 2, lame: 0.05, axis: (q) => waistY - q.y, offAt: (q) => Math.max(0, waistY - q.y) * 0.18 };
    }
    if (base === 'neck') return { off: 0.016, kind: 1, lame: 0.026, axis: (q) => R('head').y - q.y };
    if (base === 'clavicle') {
      const a = along('upperarm' + side, 'forearm' + side);
      return { off: 0.04, kind: 2, lame: 0.045, axis: (q) => a.s(q) + 0.12 };
    }
    if (base === 'upperarm') {
      const a = along('upperarm' + side, 'forearm' + side);
      return {
        off: 0.016,
        kind: 2,
        lame: 0.045,
        axis: (q) => a.s(q) + 0.12,
        // ombreira (terço superior, mais afastada e em lâminas); braçal liso no resto
        offAt: (q) => Math.max(0, 0.024 * (1 - a.s(q) / (a.L * 0.42))),
      };
    }
    if (base === 'forearm') {
      const a = along('forearm' + side, 'hand' + side);
      return { off: 0.014, kind: 1, lame: 0.032, axis: (q) => a.s(q), offAt: (q) => Math.max(0, 0.014 * (1 - a.s(q) / (a.L * 0.25))) };
    }
    if (/^(hand|thumb|index|middle|ring|pinky)/.test(base)) {
      const a = along('hand' + side, 'middle1' + side);
      return { off: 0.006, kind: 1, lame: 0.018, axis: (q) => a.s(q) };
    }
    if (base === 'thigh') {
      const a = along('thigh' + side, 'shin' + side);
      return { off: 0.018, kind: 1, lame: 0.034, axis: (q) => a.s(q) - a.L, offAt: (q) => Math.max(0, 0.012 * (1 - Math.abs(a.s(q) - a.L) / 0.12)) };
    }
    if (base === 'shin') {
      const a = along('shin' + side, 'foot' + side);
      return { off: 0.015, kind: 1, lame: 0.034, axis: (q) => a.s(q), offAt: (q) => Math.max(0, 0.012 * (1 - a.s(q) / 0.12)) };
    }
    if (base === 'foot' || base === 'toes') {
      const F = R('foot' + side);
      return { off: 0.01, kind: 1, lame: 0.028, axis: (q) => q.z - F.z };
    }
    return null;
  };
}

/** lâminas só onde a peça é articulada; no resto a região é lisa (coordenada constante) */
function lameMask(base: string, r: Region, s: number) {
  if (r.kind === 0) return false;
  if (base === 'upperarm') return s < 0.2; // ombreira
  if (base === 'forearm') return s < 0.08; // cotoveleira
  if (base === 'thigh') return s > -0.1; // joelheira (parte de cima)
  if (base === 'shin') return s < 0.1; // joelheira (parte de baixo)
  return true;
}

/**
 * Geometria da carapaça para uma malha de personagem (cacheada por geometria de origem).
 * Atributos: position (mesmo espaço da malha), normal, skinIndex/skinWeight, aBand, aKind.
 */
function shellGeometry(src: THREE.SkinnedMesh, rig: RigInfo, only?: (base: string) => boolean, tag = ''): THREE.BufferGeometry {
  const key = src.geometry.uuid + tag;
  const hit = shellCache.get(key);
  if (hit) return hit;
  const g = src.geometry;
  const bones = src.skeleton.bones;
  const hipsI = bones.findIndex((b) => b.name === 'hips');
  // matriz que leva o espaço (quantizado) da malha ao espaço de repouso do esqueleto
  const D = new THREE.Matrix4().makeTranslation(rig.rest.get('hips')!).multiply(src.skeleton.boneInverses[hipsI]).multiply(src.bindMatrix);
  const Dinv = D.clone().invert();
  const Nm = new THREE.Matrix3().getNormalMatrix(D);
  const P = g.getAttribute('position'), N = g.getAttribute('normal');
  const SI = g.getAttribute('skinIndex'), SW = g.getAttribute('skinWeight');
  const cls = classify(rig);
  const n = P.count;
  const keep = new Int32Array(n).fill(-1);
  const pos: number[] = [], nrm: number[] = [], si: number[] = [], sw: number[] = [], band: number[] = [], kind: number[] = [];
  const p = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let v = 0; v < n; v++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) {
      const w = SW.getComponent(v, k);
      if (w > bw) {
        bw = w;
        best = SI.getComponent(v, k);
      }
    }
    const bone = bones[best]?.name ?? '';
    p.fromBufferAttribute(P, v).applyMatrix4(D);
    if (only && !only(bone.replace(/_[LR]$/, ''))) continue;
    const r = cls(bone, p);
    if (!r) continue;
    nn.fromBufferAttribute(N, v).applyMatrix3(Nm).normalize();
    const base = bone.replace(/_[LR]$/, '');
    const s = r.axis(p);
    const lam = lameMask(base, r, s);
    const off = r.off + (r.offAt ? r.offAt(p) : 0) + (lam ? 0.004 : 0);
    q.copy(p).addScaledVector(nn, off).applyMatrix4(Dinv);
    keep[v] = pos.length / 3;
    pos.push(q.x, q.y, q.z);
    const on = new THREE.Vector3().fromBufferAttribute(N, v);
    nrm.push(on.x, on.y, on.z);
    for (let k = 0; k < 4; k++) {
      si.push(SI.getComponent(v, k));
      sw.push(SW.getComponent(v, k));
    }
    band.push(lam ? s / r.lame : 0.5);
    kind.push(lam ? r.kind : 0);
  }
  const idx: number[] = [];
  const I = g.getIndex()!;
  for (let t = 0; t < I.count; t += 3) {
    const a = keep[I.getX(t)], b = keep[I.getX(t + 1)], c = keep[I.getX(t + 2)];
    if (a < 0 || b < 0 || c < 0) continue;
    idx.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  out.setAttribute('aBand', new THREE.Float32BufferAttribute(band, 1));
  out.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  out.setIndex(idx);
  out.computeBoundingSphere();
  shellCache.set(key, out);
  return out;
}

const MATS = new Map<string, THREE.MeshStandardMaterial>();
/**
 * aço polido com lâminas, frinchas e debrum desenhados no sombreador. `wind` (Armadura dos Ventos):
 * aço mais claro, debrum de prata alternado com filetes de Aeralita (prata esverdeada).
 */
export function plateMaterial(variant: 'gold' | 'wind' = 'gold') {
  const hit = MATS.get(variant);
  if (hit) return hit;
  const wind = variant === 'wind';
  const m = new THREE.MeshStandardMaterial({ color: wind ? 0xd4d9e0 : 0xc4c9d0, metalness: 1, roughness: wind ? 0.24 : 0.3 });
  patchMaterial(
    m,
    {},
    (shader) => {
      shader.vertexShader = replaceChunk(shader.vertexShader, '#include <common>', '#include <common>\nattribute float aBand;\nattribute float aKind;\nvarying float vBand;\nvarying float vKind;\nvarying vec3 vPlateP;');
      shader.vertexShader = replaceChunk(shader.vertexShader, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvBand = aBand; vKind = aKind; vPlateP = position;');
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>
varying float vBand;
varying float vKind;
varying vec3 vPlateP;
float plGold; float plSlope; float plGap;
vec3 perturbPlate(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = normalize(dFdx(surf_pos));
  vec3 vSigmaY = normalize(dFdy(surf_pos));
  vec3 R1 = cross(vSigmaY, surf_norm);
  vec3 R2 = cross(surf_norm, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float lam = smoothstep(0.4, 0.6, vKind);
  float f = fract(vBand);
  // cada lâmina sobrepõe a seguinte: sobe suave e cai num degrau com frincha escura
  plSlope = lam * mix(0.9, -9.0, smoothstep(0.88, 0.94, f));
  plGap = lam * (1.0 - smoothstep(0.0, 0.07, f));
  plGold = smoothstep(1.4, 1.6, vKind) * smoothstep(0.74, 0.8, f) * (1.0 - smoothstep(0.9, 0.93, f));
  ${wind ? 'vec3 trim = mod(floor(vBand), 2.0) < 0.5 ? vec3(0.93, 0.95, 0.98) : vec3(0.62, 0.8, 0.7);' : 'vec3 trim = vec3(0.86, 0.66, 0.26);'}
  diffuseColor.rgb = mix(diffuseColor.rgb, trim, plGold);
  diffuseColor.rgb *= 1.0 - 0.55 * plGap;
  // leve variação de polimento (aço batido à mão)
  float bn = fract(sin(dot(floor(vPlateP * 900.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  diffuseColor.rgb *= 0.97 + 0.04 * bn;
}`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = perturbPlate(-vViewPosition, normal, vec2(dFdx(vBand), dFdy(vBand)) * plSlope * 0.05, faceDirection);`,
      );
      shader.fragmentShader = replaceChunk(
        shader.fragmentShader,
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.36, plGold) + plGap * 0.3;`,
      );
    },
    'plate-v1-' + variant,
  );
  MATS.set(variant, m);
  return m;
}

/**
 * Cria as carapaças (uma por LOD do personagem, exceto o mais distante) presas ao mesmo esqueleto.
 * Devolve a lista na ordem dos LODs; `sync` mantém visível só a do LOD ativo.
 */
export function plateShells(lods: THREE.SkinnedMesh[], rig: RigInfo, opts: { only?: (base: string) => boolean; tag?: string; variant?: 'gold' | 'wind' } = {}) {
  const shells: THREE.SkinnedMesh[] = [];
  lods.forEach((src, i) => {
    if (i > 1) return;
    const geo = shellGeometry(src, rig, opts.only, opts.tag);
    const m = new THREE.SkinnedMesh(geo, plateMaterial(opts.variant));
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = true;
    m.position.copy(src.position);
    m.quaternion.copy(src.quaternion);
    m.scale.copy(src.scale);
    src.parent!.add(m);
    m.bind(src.skeleton, src.bindMatrix);
    shells.push(m);
  });
  return {
    shells,
    dispose() {
      for (const sh of shells) sh.removeFromParent();
    },
    sync() {
      shells.forEach((s, i) => (s.visible = lods[i].visible));
    },
  };
}
