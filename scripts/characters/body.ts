/** Construção do corpo: morph, pesos do rig de jogo, segmentos corporais e marcos anatômicos. */
import { BaseMesh, MhSkeleton, applyTarget, jointPos, loadWeights } from './mh';
import { GameBone, buildRig, mapBone } from './rig';

export type Seg = 'head' | 'neck' | 'torso' | 'upperarm' | 'forearm' | 'hand' | 'thigh' | 'shin' | 'foot';
export const SEGS: Seg[] = ['head', 'neck', 'torso', 'upperarm', 'forearm', 'hand', 'thigh', 'shin', 'foot'];

export function segOf(bone: string): Seg {
  const b = bone.replace(/\.(L|R)$/, '');
  if (b === 'head') return 'head';
  if (b === 'neck') return 'neck';
  if (['hips', 'spineLow', 'spineMid', 'chest', 'clavicle'].includes(b)) return 'torso';
  if (b === 'upperarm') return 'upperarm';
  if (b === 'forearm') return 'forearm';
  if (b === 'thigh') return 'thigh';
  if (b === 'shin') return 'shin';
  if (b === 'foot' || b === 'toes') return 'foot';
  return 'hand';
}

export interface BodySpec {
  female: boolean;
  /** pesos dos targets */
  muscle: number; // 0..1 (universal maxmuscle)
  thin: number; // 0..1 (minweight)
  height: number; // -1..1
  asian: number;
  african: number;
}

export interface Landmarks {
  H: number;
  ankleY: number;
  kneeY: number;
  crotchY: number;
  hipY: number;
  waistY: number;
  chestY: number;
  shoulderY: number;
  neckY: number;
  chinY: number;
  eyeL: [number, number, number];
  eyeR: [number, number, number];
  mouth: [number, number, number];
  mouthHalfW: number;
  noseTip: [number, number, number];
  headCenter: [number, number, number];
  headTopY: number;
  wristL: [number, number, number];
  shoulderL: [number, number, number];
  elbowL: [number, number, number];
}

export interface Body {
  pos: Float64Array; // todos os vértices (m), pés em y=0
  bones: GameBone[];
  boneIndex: Map<string, number>;
  /** pesos de pele (4 por vértice) */
  jIdx: Uint16Array;
  jW: Float32Array;
  /** pesos por segmento corporal (9 por vértice) */
  segW: Float32Array;
  lm: Landmarks;
  spec: BodySpec;
}

const T = 'targets/macrodetails/';

export function buildBody(base: BaseMesh, sk: MhSkeleton, spec: BodySpec): Body {
  const pos = new Float64Array(base.pos);
  const g = spec.female ? 'female' : 'male';
  const eth = 1 - spec.asian - spec.african;
  applyTarget(pos, `${T}caucasian-${g}-young.target`, eth);
  if (spec.asian) applyTarget(pos, `${T}asian-${g}-young.target`, spec.asian);
  if (spec.african) applyTarget(pos, `${T}african-male-young.target`, spec.african * (spec.female ? 0.5 : 1));
  applyTarget(pos, `${T}universal-${g}-young-maxmuscle-averageweight.target`, spec.muscle);
  applyTarget(pos, `${T}universal-${g}-young-averagemuscle-minweight.target`, spec.thin);
  applyTarget(pos, `${T}proportions/${g}-young-averagemuscle-averageweight-idealproportions.target`, 0.5);
  if (spec.height > 0) applyTarget(pos, `${T}height/${g}-young-averagemuscle-averageweight-maxheight.target`, spec.height);
  if (spec.height < 0) applyTarget(pos, `${T}height/${g}-young-averagemuscle-averageweight-minheight.target`, -spec.height);

  // escala decímetros -> metros, pés no chão (apenas grupo body)
  const scale = 0.1;
  let minY = 1e9;
  for (const f of base.groups.get('body')!) for (const v of f.v) minY = Math.min(minY, pos[v * 3 + 1]);
  const offY = -minY * scale;
  const bones = buildRig(sk, pos, scale, offY);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] *= scale;
    pos[i + 1] = pos[i + 1] * scale + offY;
    pos[i + 2] *= scale;
  }
  const boneIndex = new Map(bones.map((b, i) => [b.name, i]));
  // posições já em metros (pos foi escalado acima)
  const lmRaw = (j: string) => jointPos(sk, pos, j) as [number, number, number];

  // pesos
  const W = loadWeights();
  const n = base.nVerts;
  const acc: Map<number, number>[] = Array.from({ length: n }, () => new Map());
  for (const [mhBone, list] of Object.entries(W)) {
    const gb = boneIndex.get(mapBone(sk, mhBone))!;
    for (const [vi, w] of list) acc[vi].set(gb, (acc[vi].get(gb) ?? 0) + w);
  }
  const jIdx = new Uint16Array(n * 4);
  const jW = new Float32Array(n * 4);
  const segW = new Float32Array(n * SEGS.length);
  for (let v = 0; v < n; v++) {
    const arr = [...acc[v].entries()].sort((a, b) => b[1] - a[1]);
    let tot = 0;
    for (const [, w] of arr) tot += w;
    for (const [b, w] of arr) segW[v * SEGS.length + SEGS.indexOf(segOf(bones[b].name))] += w / (tot || 1);
    const top = arr.slice(0, 4);
    let s = 0;
    for (const [, w] of top) s += w;
    top.forEach(([b, w], k) => {
      jIdx[v * 4 + k] = b;
      jW[v * 4 + k] = w / (s || 1);
    });
    if (!top.length) {
      jIdx[v * 4] = 0;
      jW[v * 4] = 1;
    }
  }

  const B = (name: string) => bones[boneIndex.get(name)!];
  let headTop = 0;
  let nose: [number, number, number] = [0, 0, -1];
  for (const f of base.groups.get('body')!)
    for (const v of f.v) {
      const y = pos[v * 3 + 1];
      if (y > headTop) headTop = y;
      if (y > B('neck').head[1] + 0.05 && pos[v * 3 + 2] > nose[2] && Math.abs(pos[v * 3]) < 0.01) nose = [pos[v * 3], y, pos[v * 3 + 2]];
    }
  const oris = ['oris01', 'oris02', 'oris05', 'oris06', 'oris03.L', 'oris03.R'].map((b) => lmRaw(b + '____tail'));
  const mouth: [number, number, number] = [0, oris.reduce((a, p) => a + p[1], 0) / oris.length, Math.max(...oris.map((p) => p[2]))];
  const cornerL = lmRaw('risorius03.L____tail');
  const lm: Landmarks = {
    H: headTop,
    ankleY: B('foot.L').head[1],
    kneeY: B('shin.L').head[1],
    crotchY: B('thigh.L').head[1] - 0.06,
    hipY: B('thigh.L').head[1],
    waistY: B('spineMid').head[1],
    chestY: B('chest').head[1],
    shoulderY: B('upperarm.L').head[1],
    neckY: B('neck').head[1],
    chinY: lmRaw('jaw____tail')[1],
    eyeL: lmRaw('eye.L____head'),
    eyeR: lmRaw('eye.R____head'),
    mouth,
    mouthHalfW: Math.min(0.027, Math.max(0.021, Math.abs(cornerL[0]) * 0.55)),
    noseTip: nose,
    headCenter: [0, (B('head').head[1] + headTop) / 2, B('head').head[2] + 0.01],
    headTopY: headTop,
    wristL: B('hand.L').head,
    shoulderL: B('upperarm.L').head,
    elbowL: B('forearm.L').head,
  };
  return { pos, bones, boneIndex, jIdx, jW, segW, lm, spec };
}
