/** Leitura dos formatos MakeHuman (obj hm08, .target, .mhskel, .mhw). Assets CC0. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const MH_DIR = join(process.cwd(), '.cache', 'makehuman');
const rd = (f: string) => readFileSync(join(MH_DIR, f), 'utf8');

export interface Face {
  v: number[];
  t: number[];
}
export interface BaseMesh {
  pos: Float64Array;
  uv: Float64Array; // v já invertido para convenção glTF (origem no topo)
  groups: Map<string, Face[]>;
  nVerts: number;
}

export function loadBase(): BaseMesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const groups = new Map<string, Face[]>();
  let g = 'default';
  for (const line of rd('3dobjs/base.obj').split('\n')) {
    if (line.startsWith('v ')) {
      const p = line.split(/\s+/);
      pos.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith('vt ')) {
      const p = line.split(/\s+/);
      uv.push(+p[1], 1 - +p[2]);
    } else if (line.startsWith('g ')) g = line.slice(2).trim();
    else if (line.startsWith('f ')) {
      const parts = line.trim().split(/\s+/).slice(1);
      const f: Face = { v: [], t: [] };
      for (const s of parts) {
        const [a, b] = s.split('/');
        f.v.push(+a - 1);
        f.t.push(b ? +b - 1 : -1);
      }
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g)!.push(f);
    }
  }
  return { pos: new Float64Array(pos), uv: new Float64Array(uv), groups, nVerts: pos.length / 3 };
}

/** Aplica um target (deltas por vértice) com peso. */
export function applyTarget(pos: Float64Array, file: string, weight: number) {
  if (!weight) return;
  for (const line of rd(file).split('\n')) {
    if (!line || line[0] === '#') continue;
    const p = line.trim().split(/\s+/);
    if (p.length < 4) continue;
    const i = +p[0] * 3;
    pos[i] += +p[1] * weight;
    pos[i + 1] += +p[2] * weight;
    pos[i + 2] += +p[3] * weight;
  }
}

export interface MhSkeleton {
  bones: Record<string, { head: string; tail: string; parent: string | null }>;
  joints: Record<string, number[]>;
}
export const loadSkeleton = (): MhSkeleton => JSON.parse(rd('rigs/default.mhskel'));
export const loadWeights = (): Record<string, [number, number][]> => JSON.parse(rd('rigs/default_weights.mhw')).weights;

export function jointPos(sk: MhSkeleton, pos: Float64Array, joint: string): [number, number, number] {
  const idx = sk.joints[joint];
  let x = 0, y = 0, z = 0;
  for (const i of idx) {
    x += pos[i * 3];
    y += pos[i * 3 + 1];
    z += pos[i * 3 + 2];
  }
  return [x / idx.length, y / idx.length, z / idx.length];
}
