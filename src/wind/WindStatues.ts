/**
 * Estátuas do País do Vento: as próprias malhas realistas dos guerreiros (rig + skinning) posadas
 * por um clipe do jogo e "assadas" numa geometria estática (corpo deformado + armas) — esculturas
 * com anatomia real, nunca figuras geométricas. A pedra/bronze vem do material do kit (`WindTowns`).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { UnitManager } from '../units/UnitManager';
import type { CharacterVariant } from '../units/CharacterAssets';
import type { ToolKind } from '../units/Equipment';
import type { Avatar } from '../units/Avatar';

type Grip = Parameters<Avatar['equip']>[2];

export interface StatueSpec {
  variant: CharacterVariant;
  tools: [slot: string, kind: ToolKind, grip: Grip][];
  clip: string;
  /** instante do clipe (s) */
  t: number;
  /** ajuste da pose depois do clipe (ossos em espaço local) */
  tweak?: (bone: (n: string) => THREE.Bone | undefined) => void;
}

/** Poses das estátuas: imperador de espada erguida (chafariz) e guardiões de lança (pátio). */
export const STATUES: Record<'imperador' | 'guardiao', StatueSpec> = {
  imperador: {
    variant: 'espadachim',
    tools: [
      ['main', 'sword', 'rightFist'],
      ['shield', 'shield', 'leftArm'],
      ['scabbard', 'scabbard', 'hip'],
    ],
    clip: 'swIdle',
    t: 0.4,
    tweak: (b) => {
      // braço direito erguido, espada apontando o céu (o vento); frente = +Z, direita = −X
      aim(b('upperarm_R'), b('forearm_R'), new THREE.Vector3(-0.32, 1, 0.12));
      aim(b('forearm_R'), b('hand_R'), new THREE.Vector3(-0.12, 1, 0.22));
    },
  },
  guardiao: {
    variant: 'lanceiro',
    tools: [['main', 'spear', 'twoHandLtoR']],
    clip: 'spIdle',
    t: 0.5,
  },
};

const _v = new THREE.Vector3();

/** gira `bone` para que o segmento até `child` aponte `dir` (espaço do avatar ≈ mundo na origem) */
function aim(bone: THREE.Bone | undefined, child: THREE.Bone | undefined, dir: THREE.Vector3) {
  if (!bone || !child || !bone.parent) return;
  bone.updateMatrixWorld(true);
  const a = bone.getWorldPosition(new THREE.Vector3()), c = child.getWorldPosition(new THREE.Vector3());
  const qw = new THREE.Quaternion().setFromUnitVectors(c.sub(a).normalize(), dir.clone().normalize());
  const qp = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const ql = qp.clone().invert().multiply(qw).multiply(qp);
  bone.quaternion.premultiply(ql);
  bone.updateMatrixWorld(true);
}
const _n = new THREE.Vector3();

/**
 * Assa a pose num `BufferGeometry` não indexado (position, normal, uv) com os pés em y = 0,
 * no espaço do avatar (já com a escala dos personagens) × `scale`.
 */
export function bakeStatue(units: UnitManager, spec: StatueSpec, lod: number, scale = 1): THREE.BufferGeometry {
  const av = units.avatarFor(spec.variant);
  for (const [slot, kind, grip] of spec.tools) av.equip(slot, kind, grip);
  av.play(spec.clip, { fade: 0, restart: true });
  av.update(spec.t, 0);
  spec.tweak?.((n) => av.inst.bones.get(n));
  av.root.updateMatrixWorld(true);
  // ferramentas acompanham as mãos depois do ajuste da pose
  (av as unknown as { placeEquipment(): void }).placeEquipment();
  av.inst.setLod(lod);
  av.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(av.root.matrixWorld).invert();
  const parts: THREE.BufferGeometry[] = [];
  // corpo: vértices deformados pelo esqueleto
  const sk = av.inst.lods[lod] ?? av.inst.lods[0];
  {
    const src = sk.geometry;
    const idx = src.index;
    const n = idx ? idx.count : src.getAttribute('position').count;
    const uvA = src.getAttribute('uv');
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    const m = new THREE.Matrix4().multiplyMatrices(inv, sk.matrixWorld);
    const cache = new Map<number, [number, number, number]>();
    for (let i = 0; i < n; i++) {
      const vi = idx ? idx.getX(i) : i;
      let p = cache.get(vi);
      if (!p) {
        sk.getVertexPosition(vi, _v);
        _v.applyMatrix4(m);
        p = [_v.x, _v.y, _v.z];
        cache.set(vi, p);
      }
      pos.set(p, i * 3);
      if (uvA) uv.set([uvA.getX(vi), uvA.getY(vi)], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    parts.push(smoothNormals(g));
  }
  // armas e equipamentos (malhas rígidas presas aos encaixes)
  av.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || !mesh.visible) return;
    let vis = true;
    for (let q: THREE.Object3D | null = mesh; q; q = q.parent) if (!q.visible) vis = false;
    if (!vis) return;
    let g = mesh.geometry.clone();
    g = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
    parts.push(g);
  });
  const out = mergeGeometries(parts.map((p) => toFloat(p)))!;
  // pés no chão
  out.computeBoundingBox();
  out.translate(0, -out.boundingBox!.min.y, 0);
  out.scale(scale, scale, scale);
  out.computeBoundingBox();
  av.root.removeFromParent();
  return out;
}

/** normais suaves por posição (soldando as costuras de UV), num geometry não indexado */
function smoothNormals(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const n = pos.count;
  const acc = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    _n.subVectors(c, b).cross(a.clone().sub(b));
    for (let k = 0; k < 3; k++) {
      const s = key(i + k);
      const v = acc.get(s);
      if (v) v.add(_n);
      else acc.set(s, _n.clone());
    }
  }
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = acc.get(key(i))!.clone().normalize();
    nor.set([v.x, v.y, v.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

/** atributos em Float32 (as malhas do jogo vêm quantizadas) */
function toFloat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const a = g.getAttribute(k) as THREE.BufferAttribute;
    const arr = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) arr[i * a.itemSize + j] = a.getComponent(i, j);
    out.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize));
  }
  return out;
}
