import * as THREE from 'three';
import { RigInfo } from './Rig';
import { solvePose } from './Pose';
import { ClipDef } from './ClipLibrary';

const REF_HEIGHT = 1.9; // altura de referência (topo da cabeça + margem do RigInfo)

/**
 * Converte definições de clipe (funções de pose) em AnimationClips amostrados para um esqueleto.
 * Os clipes ficam em cache por esqueleto e são compartilhados por todas as instâncias da variante.
 */
export function buildClip(rig: RigInfo, def: ClipDef, fps = 30): THREE.AnimationClip {
  const scale = rig.height / REF_HEIGHT;
  const n = Math.max(2, Math.round(def.duration * fps) + 1);
  const times = new Float32Array(n);
  const rot = new Map<string, Float32Array>();
  const hipsPos = new Float32Array(n * 3);
  let prev = new Map<string, THREE.Quaternion>();
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    times[i] = u * def.duration;
    const sp = solvePose(rig, def.pose(def.loop ? u % 1 : u), scale);
    for (const [bone, q] of sp.local) {
      let arr = rot.get(bone);
      if (!arr) rot.set(bone, (arr = new Float32Array(n * 4)));
      // mantém o hemisfério contínuo (evita giros de 360° na interpolação)
      const pq = prev.get(bone);
      if (pq && pq.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      arr.set([q.x, q.y, q.z, q.w], i * 4);
    }
    prev = sp.local;
    hipsPos.set([sp.hipsPos.x, sp.hipsPos.y, sp.hipsPos.z], i * 3);
  }
  const tracks: THREE.KeyframeTrack[] = [new THREE.VectorKeyframeTrack('hips.position', times, hipsPos)];
  for (const [bone, arr] of rot) tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, arr));
  const clip = new THREE.AnimationClip(def.name, def.duration, tracks);
  clip.userData = { loop: def.loop, events: def.events ?? [], speed: (def.speed ?? 0) * scale };
  return clip;
}

const cache = new WeakMap<object, Map<string, THREE.AnimationClip>>();

/** Obtém (ou constrói) todos os clipes para um esqueleto, usando `key` como identificador de cache. */
export function clipsFor(key: object, rig: RigInfo, defs: Record<string, ClipDef>): Map<string, THREE.AnimationClip> {
  let m = cache.get(key);
  if (!m) {
    m = new Map();
    for (const [name, def] of Object.entries(defs)) m.set(name, buildClip(rig, def));
    cache.set(key, m);
  }
  return m;
}
