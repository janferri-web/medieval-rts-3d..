import { ArmPose, LegPose, Pose, V3 } from './Pose';

/**
 * Ciclo de locomoção vindo de captura de movimento (gerado por scripts/anim/mocapToPose.ts),
 * já no formato de pose de alto nível e nas proporções do esqueleto de destino.
 * Canais por amostra (u = 0: contato do calcanhar esquerdo):
 *  hips[x,y,z,pitch,yaw,roll] spine/neck/head[pitch,yaw,roll]
 *  legL/legR[tornozelo xyz, polo xyz, inclinação do pé, dedos, abertura]
 *  armL/armR[braço xyz, antebraço xyz (espaço do peito), elevação, projeção, mão−ombro xyz (÷ braço)]
 */
export interface MocapCycle {
  duration: number;
  speed: number;
  n: number;
  ch: Record<string, number[]>;
}

/** amostra cíclica com Catmull-Rom (contínua em posição e velocidade no laço) */
export function sampleCycle(c: MocapCycle, u: number): Record<string, number[]> {
  const n = c.n;
  const x = (((u % 1) + 1) % 1) * n;
  const i1 = Math.floor(x) % n;
  const t = x - Math.floor(x);
  const i0 = (i1 + n - 1) % n, i2 = (i1 + 1) % n, i3 = (i1 + 2) % n;
  const t2 = t * t, t3 = t2 * t;
  const out: Record<string, number[]> = {};
  for (const key in c.ch) {
    const a = c.ch[key];
    const w = a.length / n;
    const o = new Array(w);
    for (let k = 0; k < w; k++) {
      const p0 = a[i0 * w + k], p1 = a[i1 * w + k], p2 = a[i2 * w + k], p3 = a[i3 * w + k];
      o[k] = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }
    out[key] = o;
  }
  return out;
}

/** média de um canal ao longo do ciclo */
export function cycleMean(c: MocapCycle, key: string): number[] {
  const a = c.ch[key];
  const w = a.length / c.n;
  const m = new Array(w).fill(0);
  for (let i = 0; i < c.n; i++) for (let k = 0; k < w; k++) m[k] += a[i * w + k] / c.n;
  return m;
}

const v3 = (a: number[], o = 0): V3 => [a[o], a[o + 1], a[o + 2]];

export function mocapLeg(a: number[]): LegPose {
  return { ankle: v3(a, 0), pole: v3(a, 3), pitch: a[6], toes: a[7], yaw: a[8] };
}

/** gira uma direção do espaço do peito em torno do eixo frontal (abdução, graus; + = para fora no lado `side`) */
export function abduct(d: V3, deg: number, side: 1 | -1): V3 {
  const r = deg * side * (Math.PI / 180);
  const c = Math.cos(r), s = Math.sin(r);
  return [d[0] * c - d[1] * s, d[0] * s + d[1] * c, d[2]];
}

/** braço capturado por direções (com ajuste de abdução e de flexão do cotovelo) */
export function mocapArm(a: number[], side: 1 | -1, o: { abduct?: number; elbow?: number; curl?: number; shrug?: number } = {}): ArmPose {
  const up = abduct(v3(a, 0), o.abduct ?? 0, side);
  let fo = abduct(v3(a, 3), (o.abduct ?? 0) * 0.6, side);
  if (o.elbow) {
    // flexão extra do cotovelo no plano braço–antebraço (rumo à frente)
    const r = (o.elbow * Math.PI) / 180;
    const fwd: V3 = [0, 0, 1];
    const k = Math.cos(r), s = Math.sin(r);
    fo = [fo[0] * k + fwd[0] * s, fo[1] * k + fwd[1] * s, fo[2] * k + fwd[2] * s];
  }
  return { upper: up, fore: fo, shrug: a[6] + (o.shrug ?? 0), reach: a[7], curl: o.curl ?? 0.4 };
}

/** pose base (tronco, pernas) de um ciclo capturado; os braços ficam a cargo do chamador */
export function mocapBody(s: Record<string, number[]>): Pose {
  const h = s.hips;
  return {
    hips: { x: h[0], y: h[1], z: h[2], pitch: h[3], yaw: h[4], roll: h[5] },
    spine: { pitch: s.spine[0], yaw: s.spine[1], roll: s.spine[2] },
    neck: { pitch: s.neck[0], yaw: s.neck[1], roll: s.neck[2] },
    head: { pitch: s.head[0], yaw: s.head[1], roll: s.head[2] },
    legL: mocapLeg(s.legL),
    legR: mocapLeg(s.legR),
  };
}
