import * as THREE from 'three';
import { RigInfo } from './Rig';

/**
 * Descrição de pose de alto nível (independente das proporções do esqueleto):
 * - pernas por cinemática inversa (posição do tornozelo, polo do joelho, inclinação do pé);
 * - braços por IK (posição da mão no espaço do modelo) ou por direções (no espaço do peito);
 * - coluna/cabeça por ângulos; dedos por fechamento (curl).
 * Ângulos em graus. Posições para um corpo de referência de 1,80 m (escaladas pelo rig).
 */
export type V3 = [number, number, number];
export interface Euler3 {
  pitch?: number; // + inclina para frente
  yaw?: number; // + gira para a esquerda do personagem
  roll?: number; // + inclina para a esquerda
}
export interface ArmPose {
  hand?: V3; // alvo IK da mão (modelo)
  pole?: V3; // direção preferida do cotovelo
  upper?: V3; // modo direção (espaço do peito)
  fore?: V3;
  /** orientação da mão: direção dos dedos e normal da palma (espaço do modelo); omitido = segue o antebraço */
  fingers?: V3;
  palm?: V3;
  curl?: number; // 0 aberta .. 1 punho fechado
  thumb?: number;
  shrug?: number; // elevação da clavícula (graus)
  reach?: number; // projeção da clavícula para frente (graus)
}
export interface LegPose {
  ankle: V3; // posição do tornozelo (modelo)
  pole?: V3;
  pitch?: number; // + ponta do pé para cima
  yaw?: number; // abertura do pé
  toes?: number; // dobra dos dedos (+ para cima)
}
export interface Pose {
  hips?: Euler3 & { x?: number; y?: number; z?: number };
  /** altura máxima dos quadris é limitada pelo alcance das pernas (aterramento automático) */
  spine?: Euler3;
  neck?: Euler3;
  head?: Euler3;
  armL?: ArmPose;
  armR?: ArmPose;
  legL: LegPose;
  legR: LegPose;
}

const D2R = Math.PI / 180;
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();

function eulerQuat(e: Euler3 | undefined, k = 1, out = new THREE.Quaternion()) {
  if (!e) return out.identity();
  // pitch: rotação em X (+ inclina para frente => +Z desce) ; yaw em Y ; roll em Z
  _e.set((e.pitch ?? 0) * D2R * k, (e.yaw ?? 0) * D2R * k, -(e.roll ?? 0) * D2R * k, 'YXZ');
  return out.setFromEuler(_e);
}

/** Transformação de modelo acumulada durante a resolução. */
interface WT {
  p: THREE.Vector3;
  q: THREE.Quaternion;
}

export interface SolvedPose {
  local: Map<string, THREE.Quaternion>;
  hipsPos: THREE.Vector3;
}

/** Resolve uma pose para rotações locais dos ossos. */
export function solvePose(rig: RigInfo, pose: Pose, scale: number): SolvedPose {
  const local = new Map<string, THREE.Quaternion>();
  const world = new Map<string, WT>();
  const rest = rig.rest;
  const S = (v: V3) => new THREE.Vector3(v[0] * scale, v[1] * scale, v[2] * scale);

  const setLocal = (name: string, q: THREE.Quaternion) => {
    local.set(name, q.clone());
    const parent = rig.parent.get(name);
    const pw = parent ? world.get(parent)! : { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    const off = rest.get(name)!.clone().sub(parent ? rest.get(parent)! : new THREE.Vector3());
    const p = pw.p.clone().add(off.applyQuaternion(pw.q));
    world.set(name, { p, q: pw.q.clone().multiply(q) });
  };
  /** rotação local que leva a direção de repouso do osso para `dirModel` */
  const aim = (name: string, dirModel: THREE.Vector3, extra?: THREE.Quaternion) => {
    const parent = rig.parent.get(name)!;
    const pq = world.get(parent)!.q;
    const want = dirModel.clone().normalize().applyQuaternion(pq.clone().invert());
    const q = new THREE.Quaternion().setFromUnitVectors(rig.dir.get(name)!, want);
    if (extra) q.multiply(extra);
    setLocal(name, q);
  };

  // ---------------- quadris (com aterramento automático)
  const hp = pose.hips ?? {};
  const hq = eulerQuat(hp, 1);
  const hipsRest = rest.get('hips')!;
  let hy = hipsRest.y + (hp.y ?? 0) * scale;
  for (const s of ['_L', '_R'] as const) {
    const leg = s === '_L' ? pose.legL : pose.legR;
    const hj = rest.get('thigh' + s)!.clone().sub(hipsRest).applyQuaternion(hq);
    const target = S(leg.ankle);
    const L = (rig.len.get('thigh' + s)! + rig.len.get('shin' + s)!) * 0.985;
    const dx = target.x - (hipsRest.x + (hp.x ?? 0) * scale + hj.x);
    const dz = target.z - (hipsRest.z + (hp.z ?? 0) * scale + hj.z);
    const h2 = dx * dx + dz * dz;
    if (h2 < L * L) hy = Math.min(hy, target.y + Math.sqrt(L * L - h2) - hj.y);
  }
  const hipsPos = new THREE.Vector3(hipsRest.x + (hp.x ?? 0) * scale, hy, hipsRest.z + (hp.z ?? 0) * scale);
  local.set('hips', hq.clone());
  world.set('hips', { p: hipsPos.clone(), q: hq.clone() });

  // ---------------- coluna, pescoço e cabeça
  setLocal('spineLow', eulerQuat(pose.spine, 0.3));
  setLocal('spineMid', eulerQuat(pose.spine, 0.35));
  setLocal('chest', eulerQuat(pose.spine, 0.35));
  setLocal('neck', eulerQuat(pose.neck, 1));
  setLocal('head', eulerQuat(pose.head, 1));

  // ---------------- braços
  for (const s of ['_L', '_R'] as const) {
    const arm = (s === '_L' ? pose.armL : pose.armR) ?? {};
    const side = s === '_L' ? 1 : -1;
    // clavícula: elevação (em torno do eixo Z) e projeção para frente (em Y)
    _e.set(0, -(arm.reach ?? 0) * D2R * side, (arm.shrug ?? 0) * D2R * side, 'XYZ');
    setLocal('clavicle' + s, new THREE.Quaternion().setFromEuler(_e));
    const chestQ = world.get('chest')!.q;
    const sp = world.get('clavicle' + s)!.p.clone().add(rest.get('upperarm' + s)!.clone().sub(rest.get('clavicle' + s)!).applyQuaternion(world.get('clavicle' + s)!.q));
    let up: THREE.Vector3, fo: THREE.Vector3;
    if (arm.hand) {
      const T = S(arm.hand);
      const l1 = rig.len.get('upperarm' + s)!, l2 = rig.len.get('forearm' + s)!;
      const pole = arm.pole ? new THREE.Vector3(...arm.pole) : new THREE.Vector3(side * 0.4, -0.3, -1);
      [up, fo] = twoBone(sp, T, l1, l2, pole.normalize());
    } else {
      up = new THREE.Vector3(...(arm.upper ?? [side * 0.12, -1, 0.02])).applyQuaternion(chestQ);
      fo = new THREE.Vector3(...(arm.fore ?? [side * 0.05, -1, 0.15])).applyQuaternion(chestQ);
    }
    aim('upperarm' + s, up);
    aim('forearm' + s, fo);
    // mão
    const hr = rig.hand.get('hand' + s)!;
    const fq = world.get('forearm' + s)!.q;
    if (arm.fingers || arm.palm) {
      const f = new THREE.Vector3(...(arm.fingers ?? [0, -1, 0])).normalize();
      let n = new THREE.Vector3(...(arm.palm ?? [-side, 0, 0]));
      n.sub(f.clone().multiplyScalar(n.dot(f))).normalize();
      const restM = new THREE.Matrix4().makeBasis(hr.f, hr.n, new THREE.Vector3().crossVectors(hr.f, hr.n));
      const wantM = new THREE.Matrix4().makeBasis(f, n, new THREE.Vector3().crossVectors(f, n));
      const R = new THREE.Quaternion().setFromRotationMatrix(wantM.multiply(restM.clone().transpose()));
      setLocal('hand' + s, fq.clone().invert().multiply(R));
    } else setLocal('hand' + s, new THREE.Quaternion());
    // dedos
    const curl = arm.curl ?? 0.3;
    for (const fg of ['index', 'middle', 'ring', 'pinky']) {
      const ax = rig.fingerHinge.get(fg + s)!;
      const extraC = fg === 'pinky' ? 1.1 : fg === 'ring' ? 1.05 : 1;
      setLocal(fg + '1' + s, _q.setFromAxisAngle(ax, curl * 75 * D2R * extraC));
      setLocal(fg + '2' + s, _q.setFromAxisAngle(ax, curl * 95 * D2R * extraC));
      setLocal(fg + '3' + s, _q.setFromAxisAngle(ax, curl * 60 * D2R));
    }
    const th = arm.thumb ?? curl * 0.8;
    const tax = rig.fingerHinge.get('thumb' + s)!;
    setLocal('thumb1' + s, _q.setFromAxisAngle(tax, th * 25 * D2R));
    setLocal('thumb2' + s, _q.setFromAxisAngle(tax, th * 35 * D2R));
    setLocal('thumb3' + s, _q.setFromAxisAngle(tax, th * 45 * D2R));
  }

  // ---------------- pernas
  for (const s of ['_L', '_R'] as const) {
    const leg = s === '_L' ? pose.legL : pose.legR;
    const side = s === '_L' ? 1 : -1;
    const hipJ = world.get('hips')!.p.clone().add(rest.get('thigh' + s)!.clone().sub(hipsRest).applyQuaternion(hq));
    const T = S(leg.ankle);
    const pole = new THREE.Vector3(...(leg.pole ?? [side * 0.08, 0, 1])).normalize();
    const [th, sh] = twoBone(hipJ, T, rig.len.get('thigh' + s)!, rig.len.get('shin' + s)!, pole);
    aim('thigh' + s, th);
    aim('shin' + s, sh);
    // pé: direção de repouso girada pela inclinação (eixo lateral) e pela abertura (eixo vertical)
    const fd = rig.dir.get('foot' + s)!.clone();
    const flat = new THREE.Vector3(fd.x, 0, fd.z).normalize();
    const lateral = new THREE.Vector3().crossVectors(flat, new THREE.Vector3(0, 1, 0)).normalize();
    const want = fd.clone().applyAxisAngle(lateral, (leg.pitch ?? 0) * D2R).applyAxisAngle(new THREE.Vector3(0, 1, 0), (leg.yaw ?? 0) * side * D2R);
    aim('foot' + s, want);
    setLocal('toes' + s, _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -(leg.toes ?? 0) * D2R));
  }
  return { local, hipsPos };
}

/** IK analítico de dois ossos: devolve as direções (osso superior, osso inferior). */
export function twoBone(A: THREE.Vector3, T: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const d = _v.subVectors(T, A);
  let dist = d.length();
  const maxD = (l1 + l2) * 0.9995;
  const minD = Math.abs(l1 - l2) * 1.01 + 1e-4;
  dist = Math.min(maxD, Math.max(minD, dist));
  const dir = d.normalize().clone();
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const perp = _v2.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (perp.lengthSq() < 1e-8) perp.set(0, 0, 1).addScaledVector(dir, -dir.z);
  perp.normalize();
  const E = A.clone().addScaledVector(dir, l1 * cosA).addScaledVector(perp, l1 * sinA);
  const Tc = A.clone().addScaledVector(dir, dist);
  return [E.clone().sub(A).normalize(), Tc.sub(E).normalize()];
}

/** Interpolação suave de chaves (tempo normalizado 0..1). */
export function keys<T extends number | V3>(t: number, ks: [number, T][], ease = true): T {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i][0]) {
      const [t0, a] = ks[i - 1];
      const [t1, b] = ks[i];
      let u = (t - t0) / (t1 - t0 || 1);
      if (ease) u = u * u * (3 - 2 * u);
      if (typeof a === 'number') return (a + ((b as number) - a) * u) as T;
      const av = a as V3, bv = b as V3;
      return [av[0] + (bv[0] - av[0]) * u, av[1] + (bv[1] - av[1]) * u, av[2] + (bv[2] - av[2]) * u] as T;
    }
  }
  return ks[ks.length - 1][1];
}
