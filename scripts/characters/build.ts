/**
 * Gera os personagens (GLB com rig + LODs, e texturas) a partir da malha base MakeHuman (CC0).
 * Uso: npx tsx scripts/characters/build.ts [nomes...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO, Node as GNode } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { loadBase, loadSkeleton, BaseMesh, MhSkeleton } from './mh';
import { Body, BodySpec, SEGS, buildBody } from './body';
import { Outfit, Sample, Surf, workerMale, workerFemale, swordsman, spearman, archer, hex, hairSurface, RGB, barbarianWarrior, barbarianWorker, tharok, aldren, valerius, kael } from './outfits';

const OUT = join(process.cwd(), 'public', 'characters');
mkdirSync(OUT, { recursive: true });
const TW = 1024;
const TH = 1280;
const BODY_V = 1024 / TH; // fração vertical ocupada pela UV do corpo

interface Variant {
  id: string;
  body: BodySpec;
  outfit: Outfit;
}

const SKIN_LIGHT: RGB = hex('#c99b80');
const SKIN_MED: RGB = hex('#b98a6c');
const VARIANTS: Variant[] = [
  {
    id: 'worker_m_a',
    body: { female: false, muscle: 0.35, thin: 0.15, height: 0.1, asian: 0.0, african: 0 },
    outfit: workerMale({ skin: SKIN_LIGHT, hair: hex('#4a3423'), beard: 'short', hairStyle: 'short', eyebrow: 1.1, female: false }),
  },
  {
    id: 'worker_m_b',
    body: { female: false, muscle: 0.25, thin: 0.25, height: -0.15, asian: 0.25, african: 0 },
    outfit: workerMale({ skin: SKIN_MED, hair: hex('#2a2019'), beard: 'stubble', hairStyle: 'short', eyebrow: 1.2, female: false }),
  },
  {
    id: 'worker_f_a',
    body: { female: true, muscle: 0.2, thin: 0.2, height: 0.0, asian: 0.0, african: 0 },
    outfit: workerFemale({ skin: hex('#cfa088'), hair: hex('#6b4a2e'), beard: 'none', hairStyle: 'covered', eyebrow: 0.9, female: true }),
  },
  {
    id: 'worker_f_b',
    body: { female: true, muscle: 0.15, thin: 0.3, height: -0.2, asian: 0.3, african: 0 },
    outfit: workerFemale({ skin: hex('#c3957a'), hair: hex('#3a281b'), beard: 'none', hairStyle: 'bun', eyebrow: 1.0, female: true }),
  },
  {
    id: 'swordsman',
    body: { female: false, muscle: 0.7, thin: 0.0, height: 0.3, asian: 0.0, african: 0 },
    outfit: swordsman({ skin: SKIN_LIGHT, hair: hex('#5a4030'), beard: 'full', hairStyle: 'cropped', eyebrow: 1.2, female: false }),
  },
  {
    id: 'spearman',
    body: { female: false, muscle: 0.55, thin: 0.1, height: 0.15, asian: 0.1, african: 0 },
    outfit: spearman({ skin: SKIN_MED, hair: hex('#3a2a1e'), beard: 'stubble', hairStyle: 'cropped', eyebrow: 1.1, female: false }),
  },
  {
    id: 'archer',
    body: { female: false, muscle: 0.45, thin: 0.2, height: 0.05, asian: 0.15, african: 0 },
    outfit: archer({ skin: SKIN_LIGHT, hair: hex('#4a3423'), beard: 'short', hairStyle: 'cropped', eyebrow: 1.1, female: false }),
  },
  // ---- arco 1: tribo de Tharok (pele, couro, ferro) e conselheiros do reino
  {
    id: 'barb_warrior_a',
    body: { female: false, muscle: 0.9, thin: 0.0, height: 0.25, asian: 0.0, african: 0 },
    outfit: barbarianWarrior({ skin: hex('#c79a7e'), hair: hex('#8a6a48'), beard: 'full', hairStyle: 'long', eyebrow: 1.4, female: false }, { armor: 0, fur: hex('#6a5640'), leather: hex('#6b4a30'), bareArms: true }),
  },
  {
    id: 'barb_warrior_b',
    body: { female: false, muscle: 0.8, thin: 0.05, height: 0.3, asian: 0.0, african: 0 },
    outfit: barbarianWarrior({ skin: hex('#b98d70'), hair: hex('#3a2a1e'), beard: 'full', hairStyle: 'cropped', eyebrow: 1.35, female: false }, { armor: 1, fur: hex('#7d7468'), leather: hex('#4e3826'), bareArms: false }),
  },
  {
    id: 'barb_worker_m',
    body: { female: false, muscle: 0.5, thin: 0.15, height: 0.15, asian: 0.0, african: 0 },
    outfit: barbarianWorker({ skin: hex('#c49a7c'), hair: hex('#6a4a30'), beard: 'full', hairStyle: 'long', eyebrow: 1.2, female: false }, hex('#7a6450')),
  },
  {
    id: 'barb_worker_f',
    body: { female: true, muscle: 0.3, thin: 0.2, height: 0.1, asian: 0.0, african: 0 },
    outfit: barbarianWorker({ skin: hex('#cda088'), hair: hex('#8a5a32'), beard: 'none', hairStyle: 'long', eyebrow: 1.0, female: true }, hex('#8d8479')),
  },
  {
    id: 'tharok',
    body: { female: false, muscle: 1.0, thin: 0.0, height: 0.5, asian: 0.0, african: 0 },
    outfit: tharok({ skin: hex('#bf9175'), hair: hex('#2e2620'), beard: 'full', hairStyle: 'long', eyebrow: 1.5, female: false }),
  },
  {
    // a variante de jogo 'kael' agora vem da malha importada (importMesh.ts); esta é a referência
    // de proporções usada para o ajuste do esqueleto e a transferência de pesos
    id: 'kael_mh',
    body: { female: false, muscle: 0.82, thin: 0.12, height: 0.26, asian: 0.0, african: 0 },
    outfit: kael({ skin: hex('#c49478'), hair: hex('#141210'), beard: 'short', hairStyle: 'long', eyebrow: 1.3, female: false }),
  },
  {
    id: 'aldren',
    body: { female: false, muscle: 0.15, thin: 0.35, height: 0.1, asian: 0.0, african: 0 },
    outfit: aldren({ skin: hex('#d0a690'), hair: hex('#b8b2a8'), beard: 'short', hairStyle: 'short', eyebrow: 1.0, female: false }),
  },
  {
    id: 'valerius',
    body: { female: false, muscle: 0.75, thin: 0.05, height: 0.35, asian: 0.0, african: 0 },
    outfit: valerius({ skin: hex('#c09276'), hair: hex('#8e877e'), beard: 'stubble', hairStyle: 'cropped', eyebrow: 1.3, female: false }),
  },
];

// ------------------------------------------------------------------ utilidades
type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function vertexNormals(pos: Float64Array, tris: number[][], n: number): Float64Array {
  const out = new Float64Array(n * 3);
  for (const [a, b, c] of tris) {
    const pa: V3 = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]];
    const pb: V3 = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]];
    const pc: V3 = [pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]];
    const fn = cross(sub(pb, pa), sub(pc, pa));
    for (const v of [a, b, c]) {
      out[v * 3] += fn[0];
      out[v * 3 + 1] += fn[1];
      out[v * 3 + 2] += fn[2];
    }
  }
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]) || 1;
    out[i * 3] /= l;
    out[i * 3 + 1] /= l;
    out[i * 3 + 2] /= l;
  }
  return out;
}

/** Malha de saída (vértices divididos por costura de UV). */
class OutMesh {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  ji: number[] = [];
  jw: number[] = [];
  idx: number[] = [];
  get count() {
    return this.pos.length / 3;
  }
  add(p: V3, n: V3, uv: [number, number], ji: number[], jw: number[]) {
    this.pos.push(...p);
    this.nrm.push(...n);
    this.uv.push(...uv);
    this.ji.push(...ji);
    this.jw.push(...jw);
    return this.count - 1;
  }
}

// ------------------------------------------------------------------ textura
class Tex {
  c = new Float32Array(TW * TH * 3);
  rough = new Float32Array(TW * TH);
  metal = new Float32Array(TW * TH);
  cls = new Float32Array(TW * TH);
  h = new Float32Array(TW * TH).fill(0.5);
  filled = new Uint8Array(TW * TH);
  put(x: number, y: number, s: Surf) {
    const i = y * TW + x;
    this.c[i * 3] = s.c[0];
    this.c[i * 3 + 1] = s.c[1];
    this.c[i * 3 + 2] = s.c[2];
    this.rough[i] = s.rough;
    this.metal[i] = s.metal;
    this.cls[i] = s.cls;
    this.h[i] = s.h;
    this.filled[i] = 1;
  }
  dilate(passes: number) {
    for (let p = 0; p < passes; p++) {
      const nf = this.filled.slice();
      for (let y = 0; y < TH; y++)
        for (let x = 0; x < TW; x++) {
          const i = y * TW + x;
          if (this.filled[i]) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= TW || yy >= TH) continue;
            const j = yy * TW + xx;
            if (!this.filled[j]) continue;
            this.c[i * 3] = this.c[j * 3];
            this.c[i * 3 + 1] = this.c[j * 3 + 1];
            this.c[i * 3 + 2] = this.c[j * 3 + 2];
            this.rough[i] = this.rough[j];
            this.metal[i] = this.metal[j];
            this.cls[i] = this.cls[j];
            this.h[i] = this.h[j];
            nf[i] = 1;
            break;
          }
        }
      this.filled = nf;
    }
  }
}

/** Rasteriza um triângulo em espaço de textura, interpolando atributos por baricêntricas. */
function rasterTri(
  uv: [number, number][],
  fn: (x: number, y: number, w: [number, number, number]) => void,
) {
  const [a, b, c] = uv;
  const minx = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
  const maxx = Math.min(TW - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const miny = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
  const maxy = Math.min(TH - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (Math.abs(den) < 1e-12) return;
  for (let y = miny; y <= maxy; y++)
    for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den;
      const w1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den;
      const w2 = 1 - w0 - w1;
      const e = -0.02;
      if (w0 < e || w1 < e || w2 < e) continue;
      fn(x, y, [w0, w1, w2]);
    }
}

// ------------------------------------------------------------------ saia
interface Skirt {
  rings: number;
  segs: number;
  pos: V3[][]; // [ring][seg]
  weights: { j: number[]; w: number[] }[][];
}

function buildSkirt(body: Body, base: BaseMesh, o: Outfit): Skirt | null {
  const sp = o.skirt;
  if (!sp) return null;
  const lm = body.lm;
  const top = sp.topY(lm);
  const bot = sp.bottomY(lm);
  const rings = 14;
  const segs = 48;
  // centro do tronco
  let cx = 0, cz = 0, cn = 0;
  const torso = SEGS.indexOf('torso');
  const thigh = SEGS.indexOf('thigh');
  const shin = SEGS.indexOf('shin');
  const verts: number[] = [];
  for (const f of base.groups.get('body')!) for (const v of f.v) verts.push(v);
  const uniq = [...new Set(verts)];
  for (const v of uniq) {
    const y = body.pos[v * 3 + 1];
    if (Math.abs(y - top) < 0.03 && body.segW[v * 9 + torso] > 0.5) {
      cx += body.pos[v * 3];
      cz += body.pos[v * 3 + 2];
      cn++;
    }
  }
  cx /= cn;
  cz /= cn;
  const pos: V3[][] = [];
  const weights: Skirt['weights'] = [];
  let prev: number[] | null = null;
  const bi = (n: string) => body.boneIndex.get(n)!;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const y = top + (bot - top) * t;
    const rad = new Array(segs).fill(0);
    for (const v of uniq) {
      const vy = body.pos[v * 3 + 1];
      if (Math.abs(vy - y) > 0.025) continue;
      const sw = body.segW.subarray(v * 9, v * 9 + 9);
      if (sw[torso] + sw[thigh] + sw[shin] < 0.6) continue;
      const dx = body.pos[v * 3] - cx;
      const dz = body.pos[v * 3 + 2] - cz;
      const a = Math.atan2(dx, dz);
      const k = Math.floor(((a / (Math.PI * 2) + 1) % 1) * segs) % segs;
      rad[k] = Math.max(rad[k], Math.hypot(dx, dz));
    }
    // preenche lacunas (entre as pernas) com o envelope
    for (let pass = 0; pass < 3; pass++)
      for (let k = 0; k < segs; k++) if (!rad[k]) rad[k] = Math.max(rad[(k + 1) % segs], rad[(k + segs - 1) % segs]) * 0.98;
    // envoltória convexa simples: suaviza e não deixa reentrâncias
    const sm2 = rad.map((_, k) => Math.max(rad[k], (rad[(k + 1) % segs] + rad[(k + segs - 1) % segs]) / 2, (rad[(k + 2) % segs] + rad[(k + segs - 2) % segs]) / 2));
    let rr = sm2.map((v) => v + sp.clearance + sp.flare * t * t);
    if (prev) rr = rr.map((v, k) => Math.max(v, prev![k] + 0.002));
    prev = rr;
    const ring: V3[] = [];
    const wr: Skirt['weights'][0] = [];
    for (let k = 0; k <= segs; k++) {
      const a = ((k % segs) / segs) * Math.PI * 2;
      const rk = rr[k % segs];
      const x = cx + Math.sin(a) * rk;
      const z = cz + Math.cos(a) * rk;
      ring.push([x, y, z]);
      // pesos: quadril no topo, coxas mais abaixo (frente/trás divididas pelo lado)
      const legK = 0.85 * Math.min(1, Math.max(0, (y - top) / (lm.crotchY - 0.05 - top))) * (0.55 + 0.45 * t);
      const side = Math.min(1, Math.max(0, 0.5 + x / 0.12));
      const j = [bi('hips'), bi('thigh.L'), bi('thigh.R'), bi('spineLow')];
      const topK = Math.max(0, 1 - t * 4) * 0.3;
      const w = [Math.max(0, 1 - legK - topK), legK * side, legK * (1 - side), topK];
      const s = w.reduce((p, q) => p + q, 0);
      wr.push({ j, w: w.map((q) => q / s) });
    }
    pos.push(ring);
    weights.push(wr);
  }
  return { rings, segs, pos, weights };
}

// ------------------------------------------------------------------ construção principal
async function buildVariant(base: BaseMesh, sk: MhSkeleton, vr: Variant) {
  const t0 = Date.now();
  const body = buildBody(base, sk, vr.body);
  const lm = body.lm;
  const o = vr.outfit;
  const n = base.nVerts;
  const bodyFaces = base.groups.get('body')!;
  const tris: number[][] = [];
  for (const f of bodyFaces) {
    tris.push([f.v[0], f.v[1], f.v[2]]);
    tris.push([f.v[0], f.v[2], f.v[3]]);
  }
  const restN = vertexNormals(body.pos, tris, n);
  // amostra de superfície por vértice (usando sua UV)
  const vUV = new Float64Array(n * 2).fill(-1);
  for (const f of bodyFaces)
    f.v.forEach((v, k) => {
      if (vUV[v * 2] < 0) {
        vUV[v * 2] = base.uv[f.t[k] * 2];
        vUV[v * 2 + 1] = base.uv[f.t[k] * 2 + 1];
      }
    });
  const sampleAt = (v: number): Sample => ({
    p: [body.pos[v * 3], body.pos[v * 3 + 1], body.pos[v * 3 + 2]],
    n: [restN[v * 3], restN[v * 3 + 1], restN[v * 3 + 2]],
    seg: body.segW.subarray(v * 9, v * 9 + 9),
    tx: vUV[v * 2] * TW,
    ty: vUV[v * 2 + 1] * TW,
  });
  // deslocamento das roupas
  const dpos = new Float64Array(body.pos);
  const used = new Set<number>();
  for (const f of bodyFaces) for (const v of f.v) used.add(v);
  for (const v of used) {
    const s = o.surface(sampleAt(v), lm);
    for (let k = 0; k < 3; k++) dpos[v * 3 + k] += restN[v * 3 + k] * s.off;
  }
  // sapatos: suavização laplaciana dos pés (une os dedos num calçado contínuo)
  const footSeg = SEGS.indexOf('foot');
  const nb: Set<number>[] = [];
  for (const [a, b, c] of tris)
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      (nb[p] ??= new Set()).add(q);
      (nb[q] ??= new Set()).add(p);
    }
  const feet = [...used].filter((v) => body.segW[v * 9 + footSeg] > 0.3);
  for (let it = 0; it < 8; it++) {
    const next = new Map<number, V3>();
    for (const v of feet) {
      const ns = [...(nb[v] ?? [])];
      const avg: V3 = [0, 0, 0];
      for (const q of ns) for (let k = 0; k < 3; k++) avg[k] += dpos[q * 3 + k] / ns.length;
      const k = Math.min(1, body.segW[v * 9 + footSeg]) * 0.6;
      next.set(v, [dpos[v * 3] + (avg[0] - dpos[v * 3]) * k, Math.max(0, dpos[v * 3 + 1] + (avg[1] - dpos[v * 3 + 1]) * k), dpos[v * 3 + 2] + (avg[2] - dpos[v * 3 + 2]) * k]);
    }
    for (const [v, p] of next) for (let k = 0; k < 3; k++) dpos[v * 3 + k] = p[k];
  }
  const dN = vertexNormals(dpos, tris, n);

  const mesh = new OutMesh();
  const key = new Map<string, number>();
  const ji = (v: number) => Array.from(body.jIdx.subarray(v * 4, v * 4 + 4));
  const jw = (v: number) => Array.from(body.jW.subarray(v * 4, v * 4 + 4));
  const outIdx = (v: number, t: number, uvOverride?: [number, number]) => {
    const k = `${v}/${t}`;
    let i = key.get(k);
    if (i === undefined) {
      const uv: [number, number] = uvOverride ?? [base.uv[t * 2], base.uv[t * 2 + 1] * BODY_V];
      i = mesh.add([dpos[v * 3], dpos[v * 3 + 1], dpos[v * 3 + 2]], [dN[v * 3], dN[v * 3 + 1], dN[v * 3 + 2]], uv, ji(v), jw(v));
      key.set(k, i);
    }
    return i;
  };
  for (const f of bodyFaces) {
    const q = f.v.map((v, k) => outIdx(v, f.t[k]));
    mesh.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  // cílios (helpers) — região escura da textura
  const darkUV: [number, number] = [(896 + 64) / TW, (1024 + 64) / TH];
  for (const g of ['helper-l-eyelashes-1', 'helper-l-eyelashes-2', 'helper-r-eyelashes-1', 'helper-r-eyelashes-2']) {
    for (const f of base.groups.get(g) ?? []) {
      const q = f.v.map((v) => outIdx(v, -1 - v, darkUV));
      if (q.length === 4) mesh.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else mesh.idx.push(q[0], q[1], q[2]);
    }
  }
  const headBone = body.boneIndex.get('head')!;
  const rigid = (bone: number) => ({ j: [bone, 0, 0, 0], w: [1, 0, 0, 0] });
  // olhos: esferas na posição dos helpers
  const eyeRegion = { x0: 768, y0: 1024, s: 128 };
  for (const g of ['helper-l-eye', 'helper-r-eye']) {
    const vs = [...new Set((base.groups.get(g) ?? []).flatMap((f) => f.v))];
    let c: V3 = [0, 0, 0];
    for (const v of vs) for (let k = 0; k < 3; k++) c[k] += body.pos[v * 3 + k] / vs.length;
    let r = 0;
    for (const v of vs) r += Math.hypot(body.pos[v * 3] - c[0], body.pos[v * 3 + 1] - c[1], body.pos[v * 3 + 2] - c[2]) / vs.length;
    r *= 0.97;
    const rw = rigid(headBone);
    const W = 16, Hh = 12;
    const start = mesh.count;
    for (let i = 0; i <= Hh; i++)
      for (let j = 0; j <= W; j++) {
        const th = (i / Hh) * Math.PI, ph = (j / W) * Math.PI * 2;
        const d: V3 = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
        const u = eyeRegion.x0 + (0.5 + d[0] * 0.5) * eyeRegion.s;
        const vv = eyeRegion.y0 + (0.5 - d[1] * 0.5) * eyeRegion.s;
        mesh.add([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], d, [u / TW, d[2] > 0 ? vv / TH : (eyeRegion.y0 + 2) / TH], rw.j, rw.w);
      }
    for (let i = 0; i < Hh; i++)
      for (let j = 0; j < W; j++) {
        const a = start + i * (W + 1) + j;
        mesh.idx.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2);
      }
  }
  // coque / nó do lenço (rígidos na cabeça)
  const blob = (center: V3, rad: V3, uvRegion: [number, number, number, number]) => {
    const W = 14, Hh = 10;
    const start = mesh.count;
    const rw = rigid(headBone);
    for (let i = 0; i <= Hh; i++)
      for (let j = 0; j <= W; j++) {
        const th = (i / Hh) * Math.PI, ph = (j / W) * Math.PI * 2;
        const wob = 1 + 0.08 * Math.sin(ph * 3 + th * 2);
        const d: V3 = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
        mesh.add(
          [center[0] + d[0] * rad[0] * wob, center[1] + d[1] * rad[1] * wob, center[2] + d[2] * rad[2] * wob],
          d,
          [(uvRegion[0] + (j / W) * uvRegion[2]) / TW, (uvRegion[1] + (i / Hh) * uvRegion[3]) / TH],
          rw.j,
          rw.w,
        );
      }
    for (let i = 0; i < Hh; i++)
      for (let j = 0; j < W; j++) {
        const a = start + i * (W + 1) + j;
        mesh.idx.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2);
      }
  };
  let backZ = 1e9;
  for (const v of used) {
    const y = body.pos[v * 3 + 1];
    if (Math.abs(body.pos[v * 3]) < 0.02 && Math.abs(y - lm.eyeL[1]) < 0.02 && body.segW[v * 9] > 0.8) backZ = Math.min(backZ, body.pos[v * 3 + 2]);
  }
  if (o.extras.bun) blob([0, lm.eyeL[1] - 0.012, backZ + 0.004], [0.046, 0.038, 0.034], [640, 1024, 128, 128]);
  if (o.extras.kerchiefKnot) {
    blob([0.012, lm.neckY + 0.075, backZ + 0.03], [0.03, 0.022, 0.02], [640, 1152, 128, 128]);
    blob([-0.016, lm.neckY + 0.07, backZ + 0.032], [0.026, 0.02, 0.018], [640, 1152, 128, 128]);
  }

  // saia
  const skirt = buildSkirt(body, base, o);
  if (skirt) {
    const { rings, segs } = skirt;
    const grid: number[][] = [];
    const sideSign = [1, -1];
    for (const side of sideSign) {
      const rowIdx: number[][] = [];
      for (let r = 0; r <= rings; r++) {
        const row: number[] = [];
        for (let k = 0; k <= segs; k++) {
          const p = skirt.pos[r][k];
          const u = k / segs, v = r / rings;
          // normal aproximada (radial)
          const prevR = skirt.pos[Math.max(0, r - 1)][k], nextR = skirt.pos[Math.min(rings, r + 1)][k];
          const tang: V3 = norm(sub(nextR, prevR));
          const around = norm(sub(skirt.pos[r][(k + 1) % (segs + 1)] ?? p, skirt.pos[r][Math.max(0, k - 1)]));
          let nn = norm(cross(around, tang));
          if (nn[0] * Math.sin((u * Math.PI * 2)) + nn[2] * Math.cos(u * Math.PI * 2) < 0) nn = [-nn[0], -nn[1], -nn[2]];
          if (side < 0) nn = [-nn[0], -nn[1], -nn[2]];
          const inset = side < 0 ? -0.003 : 0;
          const pp: V3 = [p[0] + nn[0] * -inset, p[1], p[2] + nn[2] * -inset];
          const w = skirt.weights[r][k];
          row.push(mesh.add(side < 0 ? [p[0] - nn[0] * 0.003 * -1, p[1], p[2] - nn[2] * 0.003 * -1] : pp, nn, [(u * 640) / TW, (1024 + v * 255) / TH], w.j, w.w));
        }
        rowIdx.push(row);
      }
      const slit = o.skirt!.slit ?? 0;
      for (let r = 0; r < rings; r++)
        for (let k = 0; k < segs; k++) {
          const v = (r + 0.5) / rings;
          const u = (k + 0.5) / segs;
          // fendas frente/trás (para o passo)
          if (slit && v > 1 - slit) {
            const fu = Math.min(u, 1 - u);
            const bu = Math.abs(u - 0.5);
            if (fu < 0.5 / segs + 0.003 || bu < 0.5 / segs + 0.003) continue;
          }
          const a = rowIdx[r][k], b = rowIdx[r][k + 1], c = rowIdx[r + 1][k], d = rowIdx[r + 1][k + 1];
          if (side > 0) mesh.idx.push(a, c, b, b, c, d);
          else mesh.idx.push(a, b, c, b, d, c);
        }
      grid.push(...rowIdx);
    }
  }

  // ---------------- textura
  const tex = new Tex();
  for (const f of bodyFaces) {
    for (const tri of [[0, 1, 2], [0, 2, 3]]) {
      const vs = tri.map((k) => f.v[k]);
      const uvs = tri.map((k) => [base.uv[f.t[k] * 2] * TW, base.uv[f.t[k] * 2 + 1] * TW] as [number, number]);
      rasterTri(uvs, (x, y, w) => {
        const p: V3 = [0, 0, 0], nn: V3 = [0, 0, 0];
        const seg = new Array(9).fill(0);
        for (let k = 0; k < 3; k++) {
          const v = vs[k];
          for (let c = 0; c < 3; c++) {
            p[c] += body.pos[v * 3 + c] * w[k];
            nn[c] += restN[v * 3 + c] * w[k];
          }
          for (let s = 0; s < 9; s++) seg[s] += body.segW[v * 9 + s] * w[k];
        }
        tex.put(x, y, o.surface({ p, n: norm(nn), seg, tx: x, ty: y }, lm));
      });
    }
  }
  if (skirt) {
    for (let y = 1024; y < 1280; y++)
      for (let x = 0; x < 640; x++) {
        const u = x / 640, v = (y - 1024) / 255;
        const r = Math.min(skirt.rings - 1e-6, v * skirt.rings), k = Math.min(skirt.segs - 1e-6, u * skirt.segs);
        const ri = Math.floor(r), ki = Math.floor(k);
        const p = skirt.pos[ri][ki];
        tex.put(x, y, o.skirt!.surface(u, v, { p: [p[0], p[1] + (r - ri) * (skirt.pos[ri + 1][ki][1] - p[1]), p[2]], n: [0, 0, 1], seg: new Array(9).fill(0), tx: x, ty: y }, lm));
      }
  }
  // cabelo (coque), linho (nó), olho, escuro
  for (let y = 1024; y < 1152; y++)
    for (let x = 640; x < 768; x++) {
      const u = (x - 640) / 128, v = (y - 1024) / 128;
      const hs = hairSurface({ p: [Math.sin(u * 6.28) * 0.05, lm.eyeL[1] + v * 0.05, Math.cos(u * 6.28) * 0.05 + lm.headCenter[2]], n: [0, 0, 1], seg: [1, 0, 0, 0, 0, 0, 0, 0, 0], tx: x, ty: y }, lm, o.look, 0);
      // tranças enroladas
      hs.c = hs.c.map((c) => c * (0.75 + 0.25 * Math.abs(Math.sin(u * 40 + v * 12)))) as RGB;
      tex.put(x, y, hs);
    }
  for (let y = 1152; y < 1280; y++)
    for (let x = 640; x < 768; x++) {
      const f = 0.9 + 0.1 * Math.sin(x * 0.7) * Math.sin(y * 0.5);
      tex.put(x, y, { c: [0.79 * f, 0.75 * f, 0.67 * f], rough: 0.9, metal: 0, cls: 4, h: 0.5, off: 0 });
    }
  const iris: RGB = o.look.female ? hex('#5b4632') : vr.id.endsWith('_b') ? hex('#3f3226') : hex('#4d6070');
  for (let y = 1024; y < 1152; y++)
    for (let x = 768; x < 896; x++) {
      const dx = (x - 832 + 0.5) / 64, dy = (y - 1088 + 0.5) / 64;
      const r = Math.hypot(dx, dy);
      let c: RGB = [0.86, 0.84, 0.8];
      if (r < 0.34) {
        const fib = 0.75 + 0.25 * Math.sin(Math.atan2(dy, dx) * 30 + r * 40);
        c = iris.map((v) => v * fib * (r > 0.28 ? 0.6 : 1)) as RGB;
      }
      if (r < 0.14) c = [0.03, 0.03, 0.03];
      if (r > 0.75) c = [0.78, 0.7, 0.66];
      tex.put(x, y, { c, rough: 0.12, metal: 0, cls: 4, h: 0.5, off: 0 });
    }
  for (let y = 1024; y < 1152; y++) for (let x = 896; x < 1024; x++) tex.put(x, y, { c: [0.06, 0.05, 0.045], rough: 0.7, metal: 0, cls: 4, h: 0.5, off: 0 });
  tex.dilate(10);

  // imagens
  const alb = Buffer.alloc(TW * TH * 3);
  const orm = Buffer.alloc(TW * TH * 3);
  const nrm = Buffer.alloc(TW * TH * 3);
  const toS = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let i = 0; i < TW * TH; i++) {
    alb[i * 3] = toS(tex.c[i * 3]);
    alb[i * 3 + 1] = toS(tex.c[i * 3 + 1]);
    alb[i * 3 + 2] = toS(tex.c[i * 3 + 2]);
    orm[i * 3] = toS(tex.cls[i] / 4);
    orm[i * 3 + 1] = toS(tex.rough[i]);
    orm[i * 3 + 2] = toS(tex.metal[i]);
  }
  const hAt = (x: number, y: number) => tex.h[Math.min(TH - 1, Math.max(0, y)) * TW + Math.min(TW - 1, Math.max(0, x))];
  for (let y = 0; y < TH; y++)
    for (let x = 0; x < TW; x++) {
      const dx = (hAt(x + 1, y) - hAt(x - 1, y)) * 2.2;
      const dy = (hAt(x, y + 1) - hAt(x, y - 1)) * 2.2;
      const v = norm([-dx, dy, 1]);
      const i = (y * TW + x) * 3;
      nrm[i] = toS(v[0] * 0.5 + 0.5);
      nrm[i + 1] = toS(v[1] * 0.5 + 0.5);
      nrm[i + 2] = toS(v[2] * 0.5 + 0.5);
    }
  const raw = { width: TW, height: TH, channels: 3 as const };
  await sharp(alb, { raw }).webp({ quality: 90 }).toFile(join(OUT, `${vr.id}_albedo.webp`));
  await sharp(orm, { raw }).webp({ quality: 95, smartSubsample: true }).toFile(join(OUT, `${vr.id}_orm.webp`));
  await sharp(nrm, { raw }).webp({ quality: 92 }).toFile(join(OUT, `${vr.id}_normal.webp`));

  // ---------------- LODs
  await MeshoptSimplifier.ready;
  const posF = new Float32Array(mesh.pos);
  const baseIdx = new Uint32Array(mesh.idx);
  const lods: Uint32Array[] = [];
  for (const target of [0.42, 0.13, 0.045]) {
    const [ix] = MeshoptSimplifier.simplify(baseIdx, posF, 3, Math.floor((baseIdx.length * target) / 3) * 3, 0.02, []);
    lods.push(ix);
  }

  // ---------------- exportação glTF
  const doc = new Document();
  const buf = doc.createBuffer();
  const acc = (arr: ArrayLike<number>, type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR' | 'MAT4', Ctor: typeof Float32Array | typeof Uint16Array | typeof Uint32Array) =>
    doc.createAccessor().setType(type).setArray(new Ctor(arr as number[]) as Float32Array).setBuffer(buf);
  const aPos = acc(posF, 'VEC3', Float32Array);
  const aNrm = acc(mesh.nrm, 'VEC3', Float32Array);
  const aUv = acc(mesh.uv, 'VEC2', Float32Array);
  const aJ = acc(mesh.ji, 'VEC4', Uint16Array);
  const aW = acc(mesh.jw, 'VEC4', Float32Array);
  const mat = doc.createMaterial('body');
  // ossos
  const nodes: GNode[] = body.bones.map((b) => doc.createNode(b.name.replace('.', '_')));
  body.bones.forEach((b, i) => {
    const ph = b.parent ? body.bones[body.boneIndex.get(b.parent)!].head : [0, 0, 0];
    nodes[i].setTranslation([b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]]);
    if (b.parent) nodes[body.boneIndex.get(b.parent)!].addChild(nodes[i]);
  });
  const ibm: number[] = [];
  for (const b of body.bones) ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.head[0], -b.head[1], -b.head[2], 1);
  const skin = doc.createSkin('skin').setInverseBindMatrices(acc(ibm, 'MAT4', Float32Array));
  nodes.forEach((nd) => skin.addJoint(nd));
  skin.setSkeleton(nodes[0]);
  const root = doc.createNode(vr.id);
  root.addChild(nodes[0]);
  lods.forEach((ix, l) => {
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', aPos)
      .setAttribute('NORMAL', aNrm)
      .setAttribute('TEXCOORD_0', aUv)
      .setAttribute('JOINTS_0', aJ)
      .setAttribute('WEIGHTS_0', aW)
      .setIndices(acc(ix, 'SCALAR', Uint32Array))
      .setMaterial(mat);
    const m = doc.createMesh(`LOD${l}`).addPrimitive(prim);
    const nd = doc.createNode(`LOD${l}`).setMesh(m).setSkin(skin);
    root.addChild(nd);
  });
  doc.createScene(vr.id).addChild(root);
  // quantização (KHR_mesh_quantization): reduz o tamanho sem decodificador WebAssembly
  await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  // glTF JSON com buffers embutidos (servível como .json em qualquer hospedagem estática)
  const jd = await io.writeJSON(doc);
  for (const b of jd.json.buffers ?? []) {
    if (!b.uri) continue;
    const data = jd.resources[b.uri];
    b.uri = 'data:application/octet-stream;base64,' + Buffer.from(data).toString('base64');
  }
  writeFileSync(join(OUT, `${vr.id}.gltf.json`), JSON.stringify(jd.json));
  console.log(`${vr.id}: ${mesh.count} vértices, tris LOD ${lods.map((l) => l.length / 3).join('/')} — altura ${lm.H.toFixed(2)} m (${Date.now() - t0} ms)`);
}

(async () => {
  const base = loadBase();
  const sk = loadSkeleton();
  const only = process.argv.slice(2);
  for (const v of VARIANTS) if (!only.length || only.includes(v.id)) await buildVariant(base, sk, v);
})();
