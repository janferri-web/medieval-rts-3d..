/** Esqueleto de jogo (52 ossos + pontos de fixação) derivado do esqueleto padrão MakeHuman. */
import { MhSkeleton, jointPos } from './mh';

export interface GameBone {
  name: string;
  parent: string | null;
  /** posição da cabeça do osso (espaço do modelo, metros) */
  head: [number, number, number];
  tail: [number, number, number];
  /** ossos que não deformam a malha (pontos de fixação) */
  attach?: boolean;
}

const FINGER = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/** Mapeia um osso MakeHuman para o osso de jogo correspondente. */
export function mapBone(sk: MhSkeleton, name: string): string {
  // tudo que descende da cabeça (rosto, olhos, mandíbula) -> head
  let p: string | null = name;
  while (p) {
    if (p === 'head') return 'head';
    p = sk.bones[p]?.parent ?? null;
  }
  const side = name.endsWith('.L') ? '.L' : name.endsWith('.R') ? '.R' : '';
  const base = side ? name.slice(0, -2) : name;
  if (base === 'root' || base === 'pelvis') return 'hips';
  if (base === 'spine05' || base === 'spine04') return 'spineLow';
  if (base === 'spine03' || base === 'spine02' || base === 'breast') return 'spineMid';
  if (base === 'spine01') return 'chest';
  if (base.startsWith('neck')) return 'neck';
  if (base === 'clavicle' || base === 'shoulder01') return 'clavicle' + side;
  if (base.startsWith('upperarm')) return 'upperarm' + side;
  if (base.startsWith('lowerarm')) return 'forearm' + side;
  if (base === 'wrist' || base.startsWith('metacarpal')) return 'hand' + side;
  const fm = base.match(/^finger(\d)-(\d)$/);
  if (fm) return `${FINGER[+fm[1] - 1]}${fm[2]}${side}`;
  if (base.startsWith('upperleg')) return 'thigh' + side;
  if (base.startsWith('lowerleg')) return 'shin' + side;
  if (base === 'foot') return 'foot' + side;
  if (base.startsWith('toe')) return 'toes' + side;
  throw new Error('osso não mapeado: ' + name);
}

export function buildRig(sk: MhSkeleton, pos: Float64Array, scale: number, offY: number): GameBone[] {
  const J = (j: string): [number, number, number] => {
    const p = jointPos(sk, pos, j);
    return [p[0] * scale, p[1] * scale + offY, p[2] * scale];
  };
  const H = (b: string) => J(b + '____head');
  const T = (b: string) => J(b + '____tail');
  const avg = (...ps: [number, number, number][]): [number, number, number] => [
    ps.reduce((a, p) => a + p[0], 0) / ps.length,
    ps.reduce((a, p) => a + p[1], 0) / ps.length,
    ps.reduce((a, p) => a + p[2], 0) / ps.length,
  ];
  const bones: GameBone[] = [];
  const add = (name: string, parent: string | null, head: [number, number, number], tail: [number, number, number], attach = false) =>
    bones.push({ name, parent, head, tail, attach });
  add('hips', null, H('root'), T('root'));
  add('spineLow', 'hips', H('spine05'), T('spine04'));
  add('spineMid', 'spineLow', H('spine03'), T('spine02'));
  add('chest', 'spineMid', H('spine01'), T('spine01'));
  add('neck', 'chest', H('neck01'), T('neck03'));
  add('head', 'neck', H('head'), T('head'));
  for (const s of ['.L', '.R']) {
    add('clavicle' + s, 'chest', H('clavicle' + s), T('shoulder01' + s));
    add('upperarm' + s, 'clavicle' + s, H('upperarm01' + s), T('upperarm02' + s));
    add('forearm' + s, 'upperarm' + s, H('lowerarm01' + s), T('lowerarm02' + s));
    add('hand' + s, 'forearm' + s, H('wrist' + s), T('metacarpal3' + s));
    for (let f = 1; f <= 5; f++) {
      for (let k = 1; k <= 3; k++) {
        const mh = `finger${f}-${k}${s}`;
        add(`${FINGER[f - 1]}${k}${s}`, k === 1 ? 'hand' + s : `${FINGER[f - 1]}${k - 1}${s}`, H(mh), T(mh));
      }
    }
    add('thigh' + s, 'hips', H('upperleg01' + s), T('upperleg02' + s));
    add('shin' + s, 'thigh' + s, H('lowerleg01' + s), T('lowerleg02' + s));
    add('foot' + s, 'shin' + s, H('foot' + s), T('foot' + s));
    add('toes' + s, 'foot' + s, avg(H('toe2-1' + s), H('toe3-1' + s), H('toe4-1' + s)), avg(T('toe2-3' + s), T('toe3-3' + s)));
    // pontos de fixação: centro da empunhadura (entre palma e dedos)
    const palm = avg(H('finger2-1' + s), H('finger5-1' + s), H('finger3-1' + s));
    const wrist = H('wrist' + s);
    const grip: [number, number, number] = [palm[0] * 0.8 + wrist[0] * 0.2, palm[1] * 0.8 + wrist[1] * 0.2 - 0.01, palm[2] * 0.8 + wrist[2] * 0.2 + 0.015];
    add('grip' + s, 'hand' + s, grip, grip, true);
  }
  // ombro direito (carga sobre o ombro) e costas
  const sh = H('upperarm01.R');
  const ch = H('spine01');
  add('carryShoulder', 'chest', [sh[0] * 0.55 + ch[0] * 0.45, sh[1] + 0.06, sh[2] - 0.01], [0, 0, 0], true);
  add('back', 'chest', [ch[0], ch[1] - 0.05, ch[2] - 0.14], [0, 0, 0], true);
  add('hipLeft', 'hips', [H('upperleg01.L')[0] + 0.09, H('root')[1] + 0.06, H('root')[2] - 0.02], [0, 0, 0], true);
  add('headTop', 'head', [H('head')[0], H('head')[1], H('head')[2]], [0, 0, 0], true);
  return bones;
}
