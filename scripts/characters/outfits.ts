/**
 * Vestimentas e pintura de superfície dos personagens. Cada função recebe uma amostra
 * da superfície (posição de repouso em metros, normal, pesos por segmento, coordenada
 * de textura) e devolve cor, rugosidade, metal, classe de tintura, altura (relevo) e
 * deslocamento geométrico (espessura da roupa).
 */
import { Landmarks, SEGS, Seg } from './body';
import { fbm3, vnoise } from './noise3';

export type RGB = [number, number, number];
export interface Sample {
  p: [number, number, number];
  n: [number, number, number];
  seg: Float32Array | number[];
  tx: number; // coordenada do texel (px)
  ty: number;
}
/** Classes de tintura por instância: 0 pele, 1 cabelo, 2 roupa primária, 3 roupa secundária, 4 fixo. */
export interface Surf {
  c: RGB;
  rough: number;
  metal: number;
  cls: number;
  h: number;
  off: number;
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
export const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const blendSurf = (a: Surf, b: Surf, t: number): Surf =>
  t <= 0 ? a : t >= 1 ? b : { c: mix(a.c, b.c, t), rough: lerp(a.rough, b.rough, t), metal: lerp(a.metal, b.metal, t), cls: t > 0.5 ? b.cls : a.cls, h: lerp(a.h, b.h, t), off: lerp(a.off, b.off, t) };

export const segw = (s: Sample, g: Seg) => s.seg[SEGS.indexOf(g)];

// ------------------------------------------------------------------ materiais base
function weave(s: Sample, scale = 1): number {
  // trama de tecido no espaço de textura
  const u = s.tx * 2.2 * scale, v = s.ty * 2.2 * scale;
  return 0.5 + 0.25 * Math.sin(u) * Math.sin(v * 0.5 + (Math.floor(u / Math.PI) % 2) * 1.57);
}
function folds(s: Sample, k = 1): number {
  const [x, y, z] = s.p;
  return fbm3(x * 14 * k, y * 5 * k, z * 14 * k, 3, 7);
}
export function cloth(s: Sample, base: RGB, cls: number, off: number, opts: { rough?: number; wear?: number } = {}): Surf {
  const f = folds(s);
  const w = weave(s);
  const grime = fbm3(s.p[0] * 6, s.p[1] * 6, s.p[2] * 6, 3, 3);
  let c = mul(base, 0.82 + 0.3 * f);
  c = mix(c, mul(c, 0.72), sm(0.55, 0.85, grime) * (opts.wear ?? 0.5) + (s.p[1] < 0.25 ? 0.15 : 0));
  return { c, rough: opts.rough ?? 0.9, metal: 0, cls, h: 0.45 + (f - 0.5) * 0.6 + (w - 0.5) * 0.15, off };
}
export function leather(s: Sample, base: RGB, off: number, cls = 4): Surf {
  const n = fbm3(s.p[0] * 40, s.p[1] * 40, s.p[2] * 40, 3, 11);
  const scuff = sm(0.6, 0.8, fbm3(s.p[0] * 9, s.p[1] * 9, s.p[2] * 9, 3, 5));
  return { c: mix(mul(base, 0.85 + 0.3 * n), mul(base, 1.35), scuff * 0.4), rough: 0.62 + n * 0.15, metal: 0, cls, h: 0.5 + (n - 0.5) * 0.3, off };
}
function quilted(s: Sample, base: RGB, cls: number, off: number, spacing = 0.045): Surf {
  // costuras verticais ao redor do corpo
  const [x, , z] = s.p;
  const ang = Math.atan2(x, z) * 0.16;
  const k = Math.abs(Math.sin((ang / spacing) * Math.PI));
  const ridge = Math.pow(k, 0.45);
  const c = cloth(s, base, cls, off, { wear: 0.4 });
  c.c = mul(c.c, 0.75 + 0.3 * ridge);
  c.h = 0.25 + 0.6 * ridge;
  return c;
}
function mail(s: Sample, off: number): Surf {
  // cota de malha: anéis no espaço de textura
  const r = 2.4;
  const gx = s.tx / r, gy = s.ty / r;
  const row = Math.floor(gy);
  const cx = Math.floor(gx + (row % 2) * 0.5) + 0.5 - (row % 2) * 0.5;
  const cy = row + 0.5;
  const d = Math.hypot(gx - cx, gy - cy);
  const ring = 1 - Math.abs(d - 0.36) / 0.16;
  const rr = Math.max(0, ring);
  const rust = sm(0.62, 0.8, fbm3(s.p[0] * 12, s.p[1] * 12, s.p[2] * 12, 3, 9));
  const base: RGB = mix([0.42, 0.42, 0.43], [0.36, 0.25, 0.16], rust * 0.6);
  return { c: mul(base, 0.35 + 0.75 * rr), rough: lerp(0.65, 0.38, rr), metal: lerp(0.3, 0.95, rr) * (1 - rust * 0.5), cls: 4, h: 0.2 + 0.7 * rr, off };
}

// ------------------------------------------------------------------ pele, rosto, cabelo
export interface Look {
  skin: RGB;
  hair: RGB;
  beard: 'none' | 'stubble' | 'short' | 'full';
  hairStyle: 'short' | 'cropped' | 'covered' | 'bun' | 'long';
  eyebrow: number; // espessura
  female: boolean;
}

function headLocal(p: [number, number, number], lm: Landmarks) {
  return [p[0] - lm.headCenter[0], p[1] - lm.headCenter[1], p[2] - lm.headCenter[2]] as [number, number, number];
}

export function hairMask(s: Sample, lm: Landmarks, look: Look): number {
  if (segw(s, 'head') + segw(s, 'neck') < 0.4) return 0;
  const [x, y] = s.p;
  const q = headLocal(s.p, lm);
  const eyeY = lm.eyeL[1];
  const front = sm(-0.02, 0.075, q[2]);
  let hl = lerp(lm.neckY + 0.045, eyeY + (look.female ? 0.05 : 0.058), front);
  // têmporas um pouco mais altas, costeletas nos homens
  const side = sm(0.045, 0.075, Math.abs(x));
  if (!look.female) hl = lerp(hl, eyeY - 0.005, side * sm(-0.02, 0.0, q[2]) * (1 - sm(0.035, 0.06, q[2])));
  // orelhas livres
  const ear = sm(0.068, 0.08, Math.abs(x)) * (1 - sm(0.025, 0.04, Math.abs(q[2] + 0.005))) * sm(eyeY + 0.03, eyeY - 0.005, y);
  const irregular = (fbm3(x * 90, y * 90, s.p[2] * 90, 2, 3) - 0.5) * 0.008;
  return sm(hl - 0.004, hl + 0.006, y + irregular) * (1 - ear);
}

export function beardMask(s: Sample, lm: Landmarks, look: Look): number {
  if (look.beard === 'none' || segw(s, 'head') + segw(s, 'neck') < 0.5) return 0;
  const [x, y, z] = s.p;
  const q = headLocal(s.p, lm);
  if (q[2] < -0.035) return 0;
  const m = lm.mouth;
  // lábios livres
  const lip = Math.hypot(x / (lm.mouthHalfW * 1.05), (y - m[1]) / 0.011);
  if (lip < 1) return 0;
  const mustache = sm(m[1] + 0.024, m[1] + 0.014, y) * sm(m[1] + 0.004, m[1] + 0.01, y) * sm(lm.mouthHalfW * 1.6, lm.mouthHalfW, Math.abs(x));
  const edgeN = (fbm3(x * 120, y * 120, z * 120, 2, 9) - 0.5) * 0.012;
  const top = lerp(m[1] + 0.012, lm.eyeL[1] - 0.05, sm(0.025, 0.06, Math.abs(x)));
  const jaw = sm(top + 0.004, top - 0.008, y + edgeN) * sm(lm.chinY - 0.05, lm.chinY - 0.025, y) * sm(lm.headCenter[2] - 0.02, lm.headCenter[2] + 0.02, z);
  const cheekFree = 1 - sm(0.0, 1, (y - (m[1] + 0.012)) / 0.03) * sm(0.03, 0.05, Math.abs(x)) * 0;
  let k = Math.max(mustache, jaw) * cheekFree;
  // bochechas: barba rala na transição
  k *= 1 - 0.4 * sm(m[1] + 0.005, m[1] + 0.03, y) * sm(0.03, 0.055, Math.abs(x));
  if (look.beard === 'stubble') k *= 0.55;
  return Math.min(1, k * (0.85 + 0.3 * vnoise(x * 400, y * 400, z * 400)));
}

export function skinSurface(s: Sample, lm: Landmarks, look: Look): Surf {
  const [x, y, z] = s.p;
  const pores = vnoise(x * 900, y * 900, z * 900);
  const blotch = fbm3(x * 30, y * 30, z * 30, 3, 21);
  let c = mul(look.skin, 0.93 + 0.1 * blotch + 0.04 * (pores - 0.5));
  let rough = 0.55 + 0.1 * pores;
  let h = 0.5 + (pores - 0.5) * 0.12;
  const head = segw(s, 'head');
  if (head > 0.3) {
    const m = lm.mouth;
    // bochechas e nariz levemente rosados
    for (const e of [lm.eyeL, lm.eyeR]) {
      const d = Math.hypot((x - e[0] * 1.05) / 0.025, (y - (e[1] - 0.035)) / 0.02);
      c = mix(c, mul(c, 1.0).map((v, i) => v * [1.06, 0.9, 0.88][i]) as RGB, sm(1.2, 0.2, d) * 0.6);
    }
    const nd = Math.hypot((x - lm.noseTip[0]) / 0.012, (y - lm.noseTip[1]) / 0.012, (z - lm.noseTip[2]) / 0.015);
    c = mix(c, [c[0] * 1.05, c[1] * 0.9, c[2] * 0.88], sm(1.3, 0.2, nd) * 0.5);
    // lábios
    const ly = (y - m[1]) / (look.female ? 0.0105 : 0.009);
    const lx = x / lm.mouthHalfW;
    const shape = lx * lx + ly * ly * (1 + 0.5 * lx * lx);
    const lipK = sm(1.05, 0.7, shape) * sm(m[2] - 0.03, m[2] - 0.012, z);
    const lipC: RGB = look.female ? [0.66, 0.36, 0.34] : [0.6, 0.38, 0.34];
    c = mix(c, mul(lipC, 0.95 + 0.1 * blotch), lipK * 0.75);
    // linha entre os lábios
    const line = sm(0.0025, 0.0, Math.abs(y - m[1] + 0.0005)) * sm(1.0, 0.8, Math.abs(lx));
    c = mix(c, [0.25, 0.13, 0.12], line * 0.7 * sm(m[2] - 0.03, m[2] - 0.01, z));
    rough = lerp(rough, 0.4, lipK);
    // interior da boca
    const md = Math.hypot(x / (lm.mouthHalfW * 1.1), (y - m[1]) / 0.02, (z - m[2]) / 0.03);
    if (md < 1 && s.n[2] < 0.35) c = mix(c, [0.22, 0.09, 0.08], sm(0.35, 0.0, s.n[2]) * 0.9);
    // sobrancelhas
    for (const e of [lm.eyeL, lm.eyeR]) {
      const dx = (x - e[0]) / 0.024;
      const by = e[1] + 0.021 + 0.004 * (1 - dx * dx) - (Math.sign(x) * dx < 0 ? 0 : 0.002 * dx * dx);
      const dy = (y - by) / (0.0042 * look.eyebrow);
      const k = sm(1.0, 0.55, dx * dx * 0.9 + dy * dy) * sm(e[2] - 0.02, e[2] - 0.005, z);
      const strand = 0.7 + 0.3 * Math.sin((x * 1600 + y * 400) * (Math.sign(x) || 1));
      if (k > 0) {
        c = mix(c, mul(look.hair, 0.75 * strand), k * 0.9);
        h = lerp(h, 0.7, k);
      }
      // pálpebra / contorno dos olhos (linha dos cílios)
      const er = Math.hypot((x - e[0]) / 0.017, (y - e[1] - 0.001) / 0.0095);
      const upper = y > e[1] - 0.001 ? 1 : 0.5;
      c = mix(c, [0.2, 0.13, 0.11], sm(1.16, 1.0, er) * sm(0.9, 1.0, er) * upper * 0.6 * sm(e[2] - 0.02, e[2] - 0.006, z));
      // sombra suave da órbita
      c = mix(c, mul(c, 0.82), sm(1.9, 1.0, er) * 0.4);
    }
  }
  // unhas
  if (segw(s, 'hand') > 0.6 && s.n[1] < 0.3) {
    /* mantido simples: dorso das mãos ligeiramente mais claro */
  }
  const beard = beardMask(s, lm, look);
  if (beard > 0) {
    const strand = 0.65 + 0.35 * vnoise(x * 700, y * 250, z * 700);
    c = mix(c, mul(look.hair, strand * (look.beard === 'stubble' ? 1.15 : 1)), beard * (look.beard === 'stubble' ? 0.55 : 0.95));
    rough = lerp(rough, 0.8, beard);
    h = lerp(h, 0.4 + 0.5 * strand, beard);
  }
  const off = beard * (look.beard === 'full' ? 0.012 : look.beard === 'short' ? 0.006 : 0.0008);
  return { c, rough, metal: 0, cls: beard > 0.5 ? 1 : 0, h, off };
}

export function hairSurface(s: Sample, lm: Landmarks, look: Look, thickness: number): Surf {
  const [x, y, z] = s.p;
  const q = headLocal(s.p, lm);
  // mechas: direção do topo da cabeça para baixo/trás
  const az = Math.atan2(q[0], q[2]);
  const strands = vnoise(az * 60, y * 8, 0, 4) * 0.6 + vnoise(az * 220, y * 30, 1, 5) * 0.4;
  const clump = fbm3(x * 40, y * 25, z * 40, 3, 13);
  const c = mul(look.hair, 0.6 + 0.55 * strands * (0.7 + 0.5 * clump));
  return { c, rough: 0.55 + 0.25 * (1 - strands), metal: 0, cls: 1, h: 0.3 + 0.6 * strands, off: thickness };
}

// ------------------------------------------------------------------ coordenadas auxiliares
export function armT(s: Sample, lm: Landmarks): number {
  const p = [Math.abs(s.p[0]), s.p[1], s.p[2]];
  const a = lm.shoulderL, b = lm.wristL;
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  return ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l2;
}
const armW = (s: Sample) => segw(s, 'upperarm') + segw(s, 'forearm');
const legW = (s: Sample) => segw(s, 'thigh') + segw(s, 'shin');
const torsoW = (s: Sample) => segw(s, 'torso');

/** Decote: devolve 1 onde a roupa cobre o pescoço/tronco. */
function necklineCover(s: Sample, lm: Landmarks, depth: number, width: number): number {
  const [x, y, z] = s.p;
  const front = sm(-0.02, 0.03, z - (lm.headCenter[2] - 0.03));
  const top = lm.neckY - 0.01;
  const vDepth = depth * front;
  const k = Math.abs(x) / width;
  const edge = top - vDepth * Math.max(0, 1 - k);
  return sm(edge + 0.006, edge - 0.006, y);
}

export interface Outfit {
  name: string;
  look: Look;
  surface(s: Sample, lm: Landmarks): Surf;
  skirt?: SkirtSpec;
  /** mostrar cílios/olhos */
  extras: { bun?: boolean; kerchiefKnot?: boolean };
}
export interface SkirtSpec {
  topY: (lm: Landmarks) => number;
  bottomY: (lm: Landmarks) => number;
  flare: number; // m de abertura extra na barra
  clearance: number;
  surface(u: number, v: number, s: Sample, lm: Landmarks): Surf;
  /** fenda frontal (0..1 da altura a partir da barra) */
  slit?: number;
}

function boots(s: Sample, lm: Landmarks, height: number, base: RGB): Surf | null {
  const foot = segw(s, 'foot');
  const k = Math.max(foot > 0.4 ? 1 : 0, sm(lm.ankleY + height + 0.01, lm.ankleY + height - 0.01, s.p[1]) * (legW(s) + foot > 0.5 ? 1 : 0));
  if (k <= 0) return null;
  const b = leather(s, base, foot > 0.4 ? 0.011 : 0.008);
  if (s.p[1] < 0.022) {
    b.c = mul(b.c, 0.55);
    b.rough = 0.8;
  }
  // dobra no cano
  const top = lm.ankleY + height;
  if (Math.abs(s.p[1] - top + 0.012) < 0.01 && foot < 0.4) b.off = 0.012;
  return { ...b, off: b.off * k };
}

function headAndHands(s: Sample, lm: Landmarks, look: Look, hairOff: number): Surf {
  const skin = skinSurface(s, lm, look);
  const hm = hairMask(s, lm, look);
  if (hm > 0) return blendSurf(skin, hairSurface(s, lm, look, hairOff), hm);
  return skin;
}

function belt(s: Sample, lm: Landmarks, y: number, w: number, base: RGB): Surf | null {
  const d = Math.abs(s.p[1] - y);
  if (d > w || torsoW(s) < 0.4) return null;
  const b = leather(s, base, 0.017);
  b.off = 0.017 * sm(w, w * 0.7, d);
  // fivela
  if (s.p[2] > 0 && Math.abs(s.p[0]) < 0.022 && d < w * 0.8) {
    const ring = Math.abs(Math.max(Math.abs(s.p[0]) / 0.022, d / (w * 0.8)) - 0.75);
    if (ring < 0.2) return { c: [0.55, 0.47, 0.33], rough: 0.35, metal: 0.9, cls: 4, h: 0.8, off: 0.02 };
  }
  // costura na borda
  if (Math.abs(d - w * 0.75) < 0.0015) b.c = mul(b.c, 0.7);
  return b;
}

// ------------------------------------------------------------------ catálogo de roupas
export function workerMale(look: Look): Outfit {
  const tunic: RGB = [0.78, 0.76, 0.72];
  const trousers: RGB = [0.62, 0.6, 0.58];
  return {
    name: 'workerMale',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return headAndHands(s, lm, look, 0);
      const bt = boots(s, lm, 0.06, hex('#5a4030'));
      if (bt) return bt;
      if (segw(s, 'head') + segw(s, 'neck') > 0.5 && necklineCover(s, lm, 0.07, 0.045) < 0.5) return headAndHands(s, lm, look, look.hairStyle === 'short' ? 0.009 : 0.005);
      const bl = belt(s, lm, lm.waistY - 0.02, 0.022, hex('#4a3322'));
      if (bl) return bl;
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t > 0.68) return headAndHands(s, lm, look, 0);
        const sl = cloth(s, tunic, 2, 0.008);
        if (t > 0.6) {
          sl.off = 0.016; // manga arregaçada
          sl.c = mul(sl.c, 0.92);
          sl.h = 0.7;
        }
        return sl;
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY + 0.02) {
        const c = cloth(s, tunic, 2, 0.011);
        // cordão do decote
        if (Math.abs(s.p[0]) < 0.006 && s.p[2] > 0 && s.p[1] > lm.neckY - 0.09) c.c = mul(c.c, 0.6);
        return c;
      }
      if (s.p[1] > lm.crotchY + 0.02) return cloth(s, tunic, 2, 0.011);
      // calças com perneiras enroladas (winingas) abaixo do joelho
      const tr = cloth(s, trousers, 3, 0.006);
      if (s.p[1] < lm.kneeY - 0.03 && s.p[1] > lm.ankleY) {
        const ang = Math.atan2(s.p[0] - Math.sign(s.p[0]) * 0.09, s.p[2]);
        const band = Math.sin((s.p[1] * 70 + ang * 1.2) * Math.PI);
        tr.c = mul(tr.c, 0.85 + 0.15 * band);
        tr.h = 0.5 + 0.35 * band;
        tr.off = 0.01;
      }
      return tr;
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.01,
      bottomY: (lm) => lm.crotchY - 0.13,
      flare: 0.05,
      clearance: 0.012,
      surface: (u, v, s) => {
        const c = cloth(s, tunic, 2, 0);
        if (v > 0.94) {
          c.c = mul(c.c, 0.85);
          c.h = 0.7;
        }
        return c;
      },
      slit: 0.35,
    },
  };
}

export function workerFemale(look: Look): Outfit {
  const dress: RGB = [0.76, 0.74, 0.7];
  const apron: RGB = hex('#c9c0ac');
  return {
    name: 'workerFemale',
    look,
    extras: { bun: look.hairStyle === 'bun', kerchiefKnot: look.hairStyle === 'covered' },
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return headAndHands(s, lm, look, 0);
      const bt = boots(s, lm, 0.05, hex('#4f3a2c'));
      if (bt) return bt;
      if (segw(s, 'head') + segw(s, 'neck') > 0.5 && necklineCover(s, lm, 0.06, 0.06) < 0.5) {
        if (look.hairStyle === 'covered') {
          const hm = hairMask(s, lm, { ...look, female: true });
          const [x, y] = s.p;
          // lenço de linho cobrindo o cabelo, deixando a franja aparecer
          const cover = hm * sm(lm.eyeL[1] + 0.06, lm.eyeL[1] + 0.075, y + Math.abs(x) * 0.15);
          const base = headAndHands(s, lm, look, 0.006);
          if (cover > 0) {
            const k = cloth(s, apron, 4, 0.016);
            k.h = 0.4 + 0.4 * fbm3(s.p[0] * 50, s.p[1] * 30, s.p[2] * 50, 2, 3);
            return blendSurf(base, k, cover);
          }
          return base;
        }
        return headAndHands(s, lm, look, 0.012);
      }
      const bl = belt(s, lm, lm.waistY + 0.01, 0.014, hex('#5a3a28'));
      if (bl) return bl;
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t > 0.9) return headAndHands(s, lm, look, 0);
        const c = cloth(s, dress, 2, 0.007);
        if (t > 0.86) {
          c.off = 0.011;
          c.c = mul(c.c, 0.85);
        }
        return c;
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        const c = cloth(s, dress, 2, 0.009);
        // corpete com laço frontal
        if (s.p[2] > 0 && Math.abs(s.p[0]) < 0.012 && s.p[1] > lm.waistY && s.p[1] < lm.chestY + 0.05) {
          const lace = Math.abs(Math.sin((s.p[1] * 160 + Math.abs(s.p[0]) * 300) * Math.PI));
          c.c = mul(c.c, 0.65 + 0.3 * lace);
        }
        return c;
      }
      if (s.p[1] > lm.crotchY) return cloth(s, dress, 2, 0.009);
      return cloth(s, [0.45, 0.42, 0.4], 3, 0.004);
    },
    skirt: {
      topY: (lm) => lm.waistY + 0.0,
      bottomY: (lm) => lm.ankleY + 0.02,
      flare: 0.16,
      clearance: 0.016,
      surface: (u, v, s) => {
        // avental na frente (u perto de 0/1 = frente)
        const fu = Math.min(u, 1 - u);
        const ap = sm(0.17, 0.15, fu) * (v < 0.82 ? 1 : 0);
        const c = cloth(s, dress, 2, 0);
        if (ap > 0) {
          const a = cloth(s, apron, 4, 0);
          a.c = mul(a.c, 0.95);
          return blendSurf(c, a, ap);
        }
        if (v > 0.96) c.c = mul(c.c, 0.8);
        return c;
      },
    },
  };
}

function emblem(s: Sample, cx: number, cy: number, size: number, frontSign: number): number {
  // pinheiro dourado estilizado (emblema do reino)
  if (Math.sign(s.p[2]) !== frontSign) return 0;
  const x = (s.p[0] - cx) / size;
  const y = (s.p[1] - cy) / size;
  if (y < -1 || y > 1) return 0;
  const trunk = Math.abs(x) < 0.09 && y < -0.55 && y > -0.95 ? 1 : 0;
  const tier = (yy: number, w: number) => (y > yy - 0.42 && y < yy && Math.abs(x) < w * (yy - y) / 0.42 ? 1 : 0);
  const tree = Math.max(tier(0.95, 0.35), tier(0.55, 0.55), tier(0.15, 0.75), tier(-0.25, 0.9));
  return Math.max(trunk, tree);
}

export function swordsman(look: Look): Outfit {
  const surcoat: RGB = [0.85, 0.85, 0.85]; // tingido com a cor do reino
  const gold = hex('#b8943f');
  return {
    name: 'swordsman',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return leather(s, hex('#4b3526'), 0.004);
      const bt = boots(s, lm, 0.3, hex('#3d2c20'));
      if (bt) return bt;
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      if (headNeck > 0.4) {
        // camalha de malha cobrindo cabeça e pescoço, rosto livre
        const [x, y, z] = s.p;
        const q = [x - lm.headCenter[0], y - lm.headCenter[1], z - lm.headCenter[2]];
        const face = Math.hypot(x / 0.058, (y - (lm.eyeL[1] - 0.03)) / 0.068) < 1 && q[2] > 0.02;
        if (face) return skinSurface(s, lm, look);
        const m = mail(s, 0.012);
        return m;
      }
      const bl = belt(s, lm, lm.waistY - 0.03, 0.025, hex('#3b2a1e'));
      if (bl) return bl;
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t < 0.5) return mail(s, 0.02);
        return quilted(s, hex('#b5a481'), 4, 0.016, 0.03);
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        // sobreveste (tabardo) aberta nas laterais mostrando a malha
        const side = Math.abs(s.p[0]) > 0.13 && Math.abs(s.p[2] - 0.0) < 0.08 && s.p[1] < lm.shoulderY - 0.08;
        if (side || s.p[1] > lm.shoulderY - 0.02) return mail(s, 0.022);
        const c = cloth(s, surcoat, 2, 0.03, { wear: 0.3 });
        const e = emblem(s, 0, lm.chestY - 0.02, 0.085, 1);
        if (e) return { ...c, c: mul(gold, 0.9 + 0.2 * folds(s)), cls: 4, rough: 0.7 };
        // debrum dourado
        if (Math.abs(s.p[1] - (lm.shoulderY - 0.02)) < 0.008) return { ...c, c: mul(gold, 0.85), cls: 4 };
        return c;
      }
      if (s.p[1] > lm.crotchY) return mail(s, 0.022);
      return cloth(s, [0.5, 0.48, 0.46], 3, 0.006);
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.02,
      bottomY: (lm) => lm.kneeY + 0.04,
      flare: 0.1,
      clearance: 0.032,
      slit: 0.7,
      surface: (u, v, s) => {
        if (v > 0.86) return mail(s, 0);
        const c = cloth(s, surcoat, 2, 0, { wear: 0.35 });
        if (v > 0.83) return { ...c, c: mul(gold, 0.8), cls: 4 };
        return c;
      },
    },
  };
}

export function spearman(look: Look): Outfit {
  const gamb: RGB = [0.82, 0.8, 0.76];
  const tabard: RGB = [0.85, 0.85, 0.85];
  const gold = hex('#b8943f');
  return {
    name: 'spearman',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return leather(s, hex('#5a4030'), 0.004);
      const bt = boots(s, lm, 0.22, hex('#45332a'));
      if (bt) return bt;
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      if (headNeck > 0.4) {
        // touca acolchoada sob o elmo
        const [x, y, z] = s.p;
        const q = [x - lm.headCenter[0], y - lm.headCenter[1], z - lm.headCenter[2]];
        const face = Math.hypot(x / 0.06, (y - (lm.eyeL[1] - 0.03)) / 0.072) < 1 && q[2] > 0.015;
        if (face) return skinSurface(s, lm, look);
        if (y < lm.neckY + 0.02) return quilted(s, gamb, 3, 0.018, 0.03);
        const c = quilted(s, hex('#a99a7c'), 4, 0.01, 0.025);
        return c;
      }
      const bl = belt(s, lm, lm.waistY - 0.035, 0.022, hex('#3b2a1e'));
      if (bl) return bl;
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t > 0.93) return leather(s, hex('#5a4030'), 0.012);
        return quilted(s, gamb, 3, 0.02, 0.032);
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        // tabardo estreito sobre o gibão acolchoado
        const tab = Math.abs(s.p[0]) < 0.11 && s.p[1] < lm.shoulderY + 0.02;
        if (tab) {
          const c = cloth(s, tabard, 2, 0.03, { wear: 0.35 });
          const e = emblem(s, 0, lm.chestY - 0.03, 0.07, 1);
          if (e) return { ...c, c: mul(gold, 0.9), cls: 4, rough: 0.7 };
          if (Math.abs(Math.abs(s.p[0]) - 0.105) < 0.006) return { ...c, c: mul(gold, 0.8), cls: 4 };
          return c;
        }
        return quilted(s, gamb, 3, 0.026, 0.04);
      }
      if (s.p[1] > lm.crotchY) return quilted(s, gamb, 3, 0.026, 0.04);
      return cloth(s, [0.42, 0.4, 0.38], 4, 0.006);
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.03,
      bottomY: (lm) => lm.crotchY - 0.17,
      flare: 0.07,
      clearance: 0.03,
      slit: 0.6,
      surface: (u, v, s) => {
        const fu = Math.min(u, 1 - u);
        if (fu < 0.09) {
          const c = cloth(s, tabard, 2, 0, { wear: 0.35 });
          if (v > 0.93) return { ...c, c: mul(gold, 0.8), cls: 4 };
          return c;
        }
        const q = quilted(s, gamb, 3, 0, 0.04);
        return q;
      },
    },
  };
}

/** Arqueiro: gibão curto acolchoado, capuz de pano (cor do povo), braçadeira de couro, calças e botas. */
export function archer(look: Look): Outfit {
  const jack: RGB = [0.8, 0.78, 0.72];
  const hood: RGB = [0.86, 0.86, 0.86];
  return {
    name: 'archer',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return segw(s, 'hand') > 0.5 && s.p[0] > 0 ? leather(s, hex('#5a4030'), 0.003) : skinSurface(s, lm, look);
      const bt = boots(s, lm, 0.16, hex('#4a3628'));
      if (bt) return bt;
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      if (headNeck > 0.4) {
        const [x, y, z] = s.p;
        const q = [x - lm.headCenter[0], y - lm.headCenter[1], z - lm.headCenter[2]];
        const face = Math.hypot(x / 0.064, (y - (lm.eyeL[1] - 0.025)) / 0.078) < 1 && q[2] > 0.01;
        if (face) return skinSurface(s, lm, look);
        // capuz com gola até os ombros
        const c = cloth(s, hood, 2, 0.016, { wear: 0.35 });
        if (y < lm.neckY + 0.01) c.off = 0.02;
        return c;
      }
      const bl = belt(s, lm, lm.waistY - 0.03, 0.02, hex('#3b2a1e'));
      if (bl) return bl;
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        // braçadeira de couro no antebraço esquerdo (proteção da corda)
        if (s.p[0] > 0 && t > 0.62 && t < 0.92) return leather(s, hex('#6a4a30'), 0.012);
        return quilted(s, jack, 3, 0.012, 0.028);
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        // capelo do capuz sobre os ombros
        if (s.p[1] > lm.shoulderY - 0.06) return cloth(s, hood, 2, 0.026, { wear: 0.35 });
        return quilted(s, jack, 3, 0.02, 0.04);
      }
      if (s.p[1] > lm.crotchY) return quilted(s, jack, 3, 0.02, 0.04);
      return cloth(s, [0.4, 0.38, 0.34], 4, 0.006);
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.03,
      bottomY: (lm) => lm.crotchY - 0.1,
      flare: 0.06,
      clearance: 0.026,
      slit: 0.6,
      surface: (_u, v, s) => {
        const q = quilted(s, jack, 3, 0, 0.04);
        if (v > 0.92) q.c = mul(q.c, 0.8);
        return q;
      },
    },
  };
}

// ====================================================================== arco 1: tribo de Tharok e conselheiros
/** pelagem: fios grossos caindo para baixo, tufos e pontas mais claras (pele de lobo/urso) */
export function fur(s: Sample, base: RGB, cls: number, off: number, coarse = 1): Surf {
  const [x, y, z] = s.p;
  const az = Math.atan2(x, z);
  const strands = vnoise(az * 90 * coarse, y * 14, z * 3, 7) * 0.55 + vnoise(az * 260 * coarse, y * 40, 1, 8) * 0.45;
  const tuft = fbm3(x * 22 * coarse, y * 12, z * 22 * coarse, 3, 17);
  const tip = sm(0.55, 0.9, strands) * 0.35;
  const c = mix(mul(base, 0.55 + 0.6 * tuft), mul(base, 1.45), tip);
  return { c, rough: 0.97, metal: 0, cls, h: 0.25 + 0.7 * strands, off: off * (0.7 + 0.6 * tuft) };
}
/** pintura de guerra/tatuagem em faixas (anil) */
function woad(s: Sample, k: number): number {
  const [x, y, z] = s.p;
  const band = Math.abs(Math.sin(y * 95 + Math.atan2(x, z) * 2.0));
  const knot = fbm3(x * 60, y * 60, z * 60, 2, 31);
  return sm(0.88, 0.97, band) * sm(0.35, 0.55, knot) * k;
}
/** ferro batido escuro (lamelas, placas rebitadas) */
function ironPlate(s: Sample, off: number, polish = 0.4): Surf {
  const n = fbm3(s.p[0] * 30, s.p[1] * 30, s.p[2] * 30, 3, 41);
  const rust = sm(0.6, 0.82, fbm3(s.p[0] * 9, s.p[1] * 9, s.p[2] * 9, 3, 43));
  const base: RGB = mix([0.4, 0.4, 0.41], [0.33, 0.24, 0.17], rust * 0.5);
  return { c: mul(base, 0.75 + 0.4 * n), rough: lerp(0.55, 0.3, polish) + rust * 0.2, metal: 0.92 - rust * 0.4, cls: 4, h: 0.5 + (n - 0.5) * 0.3, off };
}
/** lamelas de ferro amarradas em fileiras (peitoral bárbaro) */
function lamellar(s: Sample, off: number): Surf {
  const rowH = 0.032, colW = 0.024;
  const [x, y, z] = s.p;
  const row = Math.floor(y / rowH);
  const u = (Math.atan2(x, z) * 0.16) / colW + (row % 2) * 0.5;
  const fu = u - Math.floor(u), fv = y / rowH - row;
  const edge = Math.min(fu, 1 - fu) * 2;
  const p = ironPlate(s, off);
  // borda de cada lâmina mais escura e o cordão de couro entre as fileiras
  if (fv < 0.12) return leather(s, hex('#3a2a1c'), off * 0.9);
  p.c = mul(p.c, 0.55 + 0.5 * sm(0.0, 0.25, edge));
  p.h = 0.3 + 0.6 * sm(0.0, 0.3, edge) * (1 - fv * 0.4);
  if (fv > 0.78 && Math.abs(fu - 0.5) < 0.08) p.c = mul(p.c, 0.5); // rebite
  return p;
}
/** cabelo comprido caindo sobre a nuca e os ombros (costas) */
function longHairBack(s: Sample, lm: Landmarks, look: Look): number {
  if (look.hairStyle !== 'long') return 0;
  const [x, y, z] = s.p;
  if (z > lm.headCenter[2] - 0.025) return 0;
  const w = 0.085 + 0.02 * Math.sin(y * 40);
  const bottom = lm.shoulderY - 0.13 + Math.abs(x) * 0.6;
  return sm(w + 0.01, w - 0.01, Math.abs(x)) * sm(bottom - 0.01, bottom + 0.02, y) * (y < lm.neckY + 0.06 ? 1 : 0);
}

export interface BarbOpts {
  /** 0 couro com placas, 1 lamelas de ferro, 2 malha velha */
  armor: 0 | 1 | 2;
  fur: RGB;
  leather: RGB;
  /** braços nus com pintura de guerra */
  bareArms: boolean;
}

/** Guerreiro da tribo: manto de peles nos ombros, gibão de couro com ferro, braços pintados, saiote de couro, perneiras cruzadas. */
export function barbarianWarrior(look: Look, o: BarbOpts): Outfit {
  const wool: RGB = [0.8, 0.78, 0.74];
  return {
    name: 'barbarianWarrior',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return headAndHands(s, lm, look, 0);
      // botas de couro com perneiras de pele amarradas com tiras cruzadas
      const bt = boots(s, lm, 0.1, hex('#3a2a1e'));
      if (bt) return bt;
      if (legW(s) > 0.5 && s.p[1] < lm.kneeY + 0.02) {
        const f = fur(s, o.fur, 3, 0.014, 1.4);
        const ang = Math.atan2(s.p[0] - Math.sign(s.p[0]) * 0.09, s.p[2]);
        const strap = Math.abs(Math.sin(s.p[1] * 38 + ang * 1.0)) > 0.93 || Math.abs(Math.sin(s.p[1] * 38 - ang * 1.0)) > 0.93;
        if (strap) return leather(s, mul(o.leather, 0.7), 0.017);
        return f;
      }
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      const lh = longHairBack(s, lm, look);
      if (lh > 0.5) return hairSurface(s, lm, look, 0.02);
      // manto de pele sobre os ombros (gola volumosa)
      const mantle = s.p[1] > lm.shoulderY - 0.1 - (s.p[2] < 0 ? 0.08 : 0) && (torsoW(s) + armW(s) * (armT(s, lm) < 0.22 ? 1 : 0) + segw(s, 'neck') * (s.p[1] < lm.neckY + 0.02 ? 1 : 0)) > 0.4;
      if (mantle && headNeck < 0.8) return fur(s, o.fur, 3, 0.04 + 0.012 * Math.sin(Math.atan2(s.p[0], s.p[2]) * 9));
      if (headNeck > 0.5) {
        const hs = headAndHands(s, lm, look, look.hairStyle === 'long' ? 0.012 : 0.006);
        const wd = woad(s, 0.0);
        void wd;
        return hs;
      }
      const bl = belt(s, lm, lm.waistY - 0.025, 0.034, mul(o.leather, 0.8));
      if (bl) return bl;
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        // braçadeiras de couro com tachas no antebraço
        if (t > 0.62 && t < 0.92) {
          const b = leather(s, o.leather, 0.014);
          const stud = vnoise(s.p[0] * 300, s.p[1] * 300, s.p[2] * 300, 12) > 0.82;
          return stud ? ironPlate(s, 0.017) : b;
        }
        if (o.bareArms || t > 0.92) {
          const sk = headAndHands(s, lm, look, 0);
          const w = woad(s, 0.85);
          if (w > 0) sk.c = mix(sk.c, [0.17, 0.24, 0.36], w * 0.7);
          // argola de ferro no braço
          if (Math.abs(t - 0.35) < 0.02) return ironPlate(s, 0.008, 0.6);
          return sk;
        }
        return cloth(s, wool, 2, 0.008, { wear: 0.6 });
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        if (o.armor === 1 && s.p[1] > lm.waistY && s.p[1] < lm.shoulderY - 0.05) return lamellar(s, 0.026);
        if (o.armor === 2) return mail(s, 0.022);
        const j = leather(s, o.leather, 0.022, 4);
        // placas de ferro rebitadas no peito
        if (s.p[2] > 0 && s.p[1] > lm.chestY - 0.07 && s.p[1] < lm.chestY + 0.08 && Math.abs(s.p[0]) < 0.12) {
          const pl = ironPlate(s, 0.028);
          const rv = Math.abs(Math.abs(s.p[0]) - 0.11) < 0.008 || Math.abs(s.p[1] - (lm.chestY - 0.065)) < 0.006;
          if (rv) pl.c = mul(pl.c, 0.6);
          return pl;
        }
        // costuras de couro
        if (Math.abs(Math.sin(s.p[1] * 55)) > 0.97) j.c = mul(j.c, 0.7);
        return j;
      }
      if (s.p[1] > lm.crotchY) return leather(s, o.leather, 0.02, 4);
      return cloth(s, wool, 2, 0.008, { wear: 0.65 });
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.03,
      bottomY: (lm) => lm.kneeY + 0.06,
      flare: 0.09,
      clearance: 0.034,
      slit: 0.75,
      surface: (u, v, s) => {
        // saiote em tiras de couro (pteruges) com borda de pele
        const strip = Math.abs(Math.sin(u * Math.PI * 22)) < 0.12;
        if (v > 0.9) return fur(s, o.fur, 3, 0);
        const l = leather(s, o.leather, 0, 4);
        if (strip) l.c = mul(l.c, 0.45);
        return l;
      },
    },
  };
}

/** Tharok: armadura de lamelas e malha, ombreiras de ferro, grande manto de pele de urso, cabelo longo e barba trançada. */
export function tharok(look: Look): Outfit {
  const furC = hex('#4a3a2c');
  const lea = hex('#3d2b1e');
  return {
    name: 'tharok',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return leather(s, mul(lea, 0.8), 0.005);
      const bt = boots(s, lm, 0.36, hex('#2e2219'));
      if (bt) {
        // grevas de ferro na frente da canela
        if (s.p[2] > 0.02 && s.p[1] > lm.ankleY + 0.05) return ironPlate(s, 0.022, 0.5);
        return bt;
      }
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      const lh = longHairBack(s, lm, look);
      if (lh > 0.5) return hairSurface(s, lm, look, 0.024);
      // manto de pele: ombros e costas inteiras
      const back = s.p[2] < -0.03 && torsoW(s) > 0.4;
      const mantle = (s.p[1] > lm.shoulderY - 0.11 && (torsoW(s) > 0.4 || (armW(s) > 0.4 && armT(s, lm) < 0.25))) || (segw(s, 'neck') > 0.4 && s.p[1] < lm.neckY + 0.025);
      if ((mantle || back) && headNeck < 0.8) return fur(s, furC, 4, 0.05 + (back ? 0.01 : 0.02) * Math.sin(Math.atan2(s.p[0], s.p[2]) * 7), 0.8);
      if (headNeck > 0.5) {
        const hs = headAndHands(s, lm, look, 0.013);
        // cicatriz sobre o olho esquerdo
        const [x, y] = s.p;
        const sc = Math.abs(x - lm.eyeL[0] - (y - lm.eyeL[1]) * 0.35);
        if (sc < 0.0025 && Math.abs(y - lm.eyeL[1]) < 0.035 && s.p[2] > lm.headCenter[2]) hs.c = mix(hs.c, [0.62, 0.4, 0.36], 0.7);
        return hs;
      }
      const bl = belt(s, lm, lm.waistY - 0.025, 0.04, lea);
      if (bl) return bl;
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t < 0.3) return ironPlate(s, 0.035, 0.55); // ombreiras
        if (t > 0.6) {
          // braçais de ferro com bordas de couro
          const p = ironPlate(s, 0.016, 0.55);
          if (t < 0.64 || t > 0.9) return leather(s, lea, 0.017);
          return p;
        }
        return mail(s, 0.018);
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        if (s.p[1] > lm.waistY - 0.02 && s.p[1] < lm.shoulderY - 0.06) return lamellar(s, 0.03);
        return mail(s, 0.024);
      }
      if (s.p[1] > lm.crotchY) return mail(s, 0.024);
      return cloth(s, [0.35, 0.32, 0.3], 4, 0.008);
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.03,
      bottomY: (lm) => lm.kneeY - 0.02,
      flare: 0.12,
      clearance: 0.04,
      slit: 0.8,
      surface: (u, v, s) => {
        // atrás: o manto de pele desce; na frente, malha com aba de couro
        const fu = Math.min(u, 1 - u);
        if (Math.abs(u - 0.5) < 0.22) return fur(s, furC, 4, 0, 0.8);
        if (fu < 0.1) return leather(s, lea, 0, 4);
        if (v > 0.9) return leather(s, lea, 0, 4);
        return mail(s, 0);
      },
    },
  };
}

/**
 * Kael, Herdeiro do Trovão: jovem campeão da tribo. Couraça de couro reforçada com placas de aço
 * escuro e rebites de prata, ombreira e braçais de aço com debrum prateado, manto curto de pele de
 * lobo cinza-escuro, tranças nas costas, marcas tribais azuladas no rosto e nos braços, detalhes em
 * azul-escuro e prata.
 */
export function kael(look: Look): Outfit {
  const furC = hex('#62574c');
  const lea = hex('#2f2219');
  const navy = hex('#1d2a44');
  const silver: RGB = [0.78, 0.8, 0.84];
  const steel = (s: Sample, off: number) => {
    const p = ironPlate(s, off, 0.75);
    p.c = mul(p.c, 0.62); // aço escurecido (oxidado a fogo)
    p.rough = Math.max(0.22, p.rough - 0.1);
    return p;
  };
  const silverTrim = (s: Sample, off: number): Surf => {
    const n = fbm3(s.p[0] * 80, s.p[1] * 80, s.p[2] * 80, 2, 61);
    return { c: mul(silver, 0.82 + 0.25 * n), rough: 0.24, metal: 0.95, cls: 4, h: 0.75, off };
  };
  /** marcas tribais (linhas paralelas com pontas) em azul */
  const marks = (s: Sample, k: number) => {
    const [x, y, z] = s.p;
    const band = Math.abs(Math.sin(y * 120 + Math.atan2(x, z) * 3.0));
    return sm(0.9, 0.97, band) * k;
  };
  return {
    name: 'kael',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) {
        // luvas de couro sem dedos: dorso de couro, dedos à mostra
        const [x, y] = s.p;
        const wristD = Math.hypot(Math.abs(x) - lm.wristL[0], y - lm.wristL[1]);
        if (wristD < 0.08) return leather(s, mul(lea, 0.9), 0.006);
        return headAndHands(s, lm, look, 0);
      }
      const bt = boots(s, lm, 0.34, hex('#241a13'));
      if (bt) {
        // grevas de aço escuro com debrum de prata
        if (s.p[2] > 0.015 && s.p[1] > lm.ankleY + 0.06) {
          if (s.p[1] > lm.ankleY + 0.31) return silverTrim(s, 0.022);
          return steel(s, 0.02);
        }
        return bt;
      }
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      // tranças: duas tranças grossas caindo nas costas
      const lh = longHairBack(s, lm, look);
      if (lh > 0.5) {
        const h = hairSurface(s, lm, look, 0.024);
        const bx = Math.abs(Math.abs(s.p[0]) - 0.035);
        if (bx < 0.022) {
          const ph = (s.p[1] * 70 + (s.p[0] > 0 ? 0.5 : 0)) % 1;
          const lobe = Math.abs(Math.sin((ph + bx * 14) * Math.PI));
          h.c = mul(h.c, 0.6 + 0.6 * lobe);
          h.h = 0.2 + 0.75 * lobe;
          h.off = 0.03;
          // argolas de prata nas pontas das tranças
          if (Math.abs(s.p[1] - (lm.shoulderY - 0.1)) < 0.008) return silverTrim(s, 0.034);
        }
        return h;
      }
      // manto curto de pele de lobo: ombros e alto das costas, preso por fivela de prata
      const backHigh = s.p[2] < -0.03 && torsoW(s) > 0.4 && s.p[1] > lm.chestY - 0.05;
      const mantle = (s.p[1] > lm.shoulderY - 0.08 && (torsoW(s) > 0.4 || (armW(s) > 0.4 && armT(s, lm) < 0.16))) || (segw(s, 'neck') > 0.4 && s.p[1] < lm.neckY + 0.02);
      if ((mantle || backHigh) && headNeck < 0.8) {
        if (s.p[2] > 0.05 && Math.abs(s.p[0] - 0.09) < 0.018 && Math.abs(s.p[1] - (lm.shoulderY - 0.05)) < 0.018) return silverTrim(s, 0.06);
        return fur(s, furC, 3, 0.045 + 0.012 * Math.sin(Math.atan2(s.p[0], s.p[2]) * 8), 0.9);
      }
      if (headNeck > 0.5) {
        const hs = headAndHands(s, lm, look, 0.012);
        if (hs.cls === 0) {
          // marcas tribais: duas linhas sob cada olho e uma linha vertical na testa
          const [x, y, z] = s.p;
          if (z > lm.headCenter[2]) {
            const ex = lm.eyeL[0], ey = lm.eyeL[1];
            const dx = Math.abs(x) - Math.abs(ex), dy = y - ey;
            const cheek = Math.abs(dx) < 0.022 && (Math.abs(dy + 0.022 + dx * 0.5) < 0.0022 || Math.abs(dy + 0.031 + dx * 0.5) < 0.0022);
            const brow = Math.abs(x) < 0.0026 && y > ey + 0.025 && y < ey + 0.055;
            if (cheek || brow) hs.c = mix(hs.c, [0.16, 0.28, 0.48], 0.75);
          }
        }
        return hs;
      }
      // cinturão de couro com fivela de prata
      const bl = belt(s, lm, lm.waistY - 0.025, 0.036, lea);
      if (bl) {
        if (s.p[2] > 0.05 && Math.abs(s.p[0]) < 0.028) return silverTrim(s, 0.024);
        return bl;
      }
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t < 0.26) {
          // ombreira de aço com debrum de prata
          if (t > 0.23) return silverTrim(s, 0.03);
          return steel(s, 0.032);
        }
        if (t > 0.6 && t < 0.92) {
          // braçais de aço sobre couro, com tiras e rebites de prata
          if (t < 0.63 || t > 0.89) return silverTrim(s, 0.019);
          const p = steel(s, 0.017);
          // duas fileiras regulares de rebites (no terço e a dois terços do braçal)
          const ang = Math.atan2(s.p[0] - Math.sign(s.p[0]) * 0.2, s.p[2]);
          const ru = (t - 0.6) / 0.32;
          const rowD = Math.min(Math.abs(ru - 0.33), Math.abs(ru - 0.67));
          const colD = Math.abs(((ang / (Math.PI * 2)) * 10 + 10) % 1 - 0.5);
          return rowD < 0.035 && colD < 0.1 ? silverTrim(s, 0.019) : p;
        }
        if (t >= 0.92) return headAndHands(s, lm, look, 0);
        // braço: pele com marcas tribais azuladas, argola de prata
        const sk = headAndHands(s, lm, look, 0);
        const m = marks(s, 0.9) * sm(0.3, 0.38, t) * sm(0.58, 0.5, t);
        if (m > 0) sk.c = mix(sk.c, [0.16, 0.27, 0.46], m * 0.75);
        if (Math.abs(t - 0.32) < 0.014) return silverTrim(s, 0.008);
        return sk;
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        // couraça de couro com placas de aço escuro no peito e no abdômen
        const [x, y, z] = s.p;
        const j = leather(s, lea, 0.024, 4);
        if (z > 0 && y > lm.waistY + 0.02 && y < lm.shoulderY - 0.07) {
          const plate = Math.abs(x) < 0.14;
          if (plate) {
            const row = Math.floor((y - lm.waistY) / 0.055);
            const fv = (y - lm.waistY) / 0.055 - row;
            const p = steel(s, 0.03);
            if (fv < 0.09) return silverTrim(s, 0.031);
            if (Math.abs(Math.abs(x) - 0.125) < 0.006 && fv > 0.4 && fv < 0.6) return silverTrim(s, 0.033);
            // inscrição de raio gravada no peito (zigue-zague discreto)
            if (row === 3 && Math.abs(x) < 0.04) {
              const zz = Math.abs(((x + 0.04) * 60) % 2 - 1) * 0.02;
              if (Math.abs(fv - 0.3 - zz * 15) < 0.07) p.c = mul(p.c, 1.6);
            }
            return p;
          }
        }
        // faixa azul-escura sob a couraça (lateral) e costuras
        if (Math.abs(x) > 0.15 && y < lm.chestY) return cloth(s, navy, 2, 0.02, { wear: 0.3 });
        if (Math.abs(Math.sin(y * 50)) > 0.975) j.c = mul(j.c, 0.65);
        return j;
      }
      if (s.p[1] > lm.crotchY) return leather(s, lea, 0.02, 4);
      // calças de lã escura com tiras de couro cruzadas
      const c = cloth(s, mul(navy, 1.1), 2, 0.008, { wear: 0.4 });
      const ang = Math.atan2(s.p[0] - Math.sign(s.p[0]) * 0.09, s.p[2]);
      if (s.p[1] < lm.kneeY + 0.05 && (Math.abs(Math.sin(s.p[1] * 34 + ang)) > 0.95 || Math.abs(Math.sin(s.p[1] * 34 - ang)) > 0.95)) return leather(s, mul(lea, 0.8), 0.014);
      return c;
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.03,
      bottomY: (lm) => lm.kneeY + 0.1,
      flare: 0.08,
      clearance: 0.032,
      slit: 0.8,
      surface: (u, v, s) => {
        // aba frontal azul-escura com debrum de prata; tiras de couro com tachas nas laterais
        const fu = Math.abs(u - 0.5);
        if (fu > 0.38) {
          const c = cloth(s, navy, 2, 0, { wear: 0.3 });
          if (v > 0.92 || fu > 0.485) return { ...c, c: mul(silver, 0.8), rough: 0.3, metal: 0.9, cls: 4 };
          return c;
        }
        const l = leather(s, lea, 0, 4);
        if (Math.abs(Math.sin(u * Math.PI * 24)) < 0.1) l.c = mul(l.c, 0.45);
        if (v > 0.9) return { ...l, c: mul(silver, 0.7), rough: 0.3, metal: 0.9 };
        return l;
      },
    },
  };
}

/** Trabalhador(a) da tribo: túnica de lã crua, colete de pele, perneiras e cabelo longo. */
export function barbarianWorker(look: Look, furC: RGB): Outfit {
  const wool: RGB = [0.78, 0.76, 0.72];
  const base = look.female ? workerFemale(look) : workerMale(look);
  return {
    name: 'barbarianWorker',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return headAndHands(s, lm, look, 0);
      const lh = longHairBack(s, lm, look);
      if (lh > 0.5) return hairSurface(s, lm, look, 0.018);
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      if (headNeck > 0.5 && necklineCover(s, lm, 0.06, 0.05) < 0.5) return headAndHands(s, lm, look, look.hairStyle === 'long' ? 0.011 : 0.006);
      // colete de pele sem mangas
      if (torsoW(s) > 0.5 && s.p[1] > lm.waistY - 0.02 && s.p[1] < lm.shoulderY + 0.02 && Math.abs(s.p[0]) > 0.03) return fur(s, furC, 3, 0.026, 1.2);
      if (legW(s) > 0.5 && s.p[1] < lm.kneeY && s.p[1] > lm.ankleY + 0.04) {
        const l = leather(s, hex('#6b5038'), 0.012);
        if (Math.abs(Math.sin(s.p[1] * 60)) > 0.9) l.c = mul(l.c, 0.6);
        return l;
      }
      const r = base.surface(s, lm);
      // tecidos sem tingir (lã crua)
      if (r.cls === 2) r.c = mul(r.c, wool[0] / 0.78);
      return r;
    },
    skirt: base.skirt,
  };
}

/** Aldren, Conselheiro Real: túnica longa de erudito com gola de pele, corrente de ofício, cabelo grisalho. */
export function aldren(look: Look): Outfit {
  const robe: RGB = [0.8, 0.8, 0.8];
  const gold = hex('#b8943f');
  return {
    name: 'aldren',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return headAndHands(s, lm, look, 0);
      const bt = boots(s, lm, 0.06, hex('#3a2a1e'));
      if (bt) return bt;
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      if (headNeck > 0.5 && s.p[1] > lm.neckY + 0.01) return headAndHands(s, lm, look, 0.006);
      // gola de pele clara (arminho) e corrente de ouro
      if (s.p[1] > lm.shoulderY - 0.06 && (torsoW(s) + segw(s, 'neck')) > 0.4) return fur(s, hex('#d9d2c4'), 4, 0.03, 1.6);
      const [x, y, z] = s.p;
      if (z > 0 && torsoW(s) > 0.5) {
        const chainY = lm.chestY + 0.06 - (1 - Math.min(1, Math.abs(x) / 0.12)) * 0.08;
        if (Math.abs(y - chainY) < 0.007 && Math.abs(x) < 0.12) return { c: mul(gold, 0.95 + 0.2 * Math.sin(x * 400)), rough: 0.3, metal: 0.95, cls: 4, h: 0.8, off: 0.03 };
        if (Math.hypot(x, y - (lm.chestY - 0.03)) < 0.022) return { c: mul(gold, 1.05), rough: 0.25, metal: 0.95, cls: 4, h: 0.9, off: 0.034 };
      }
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t > 0.88) return headAndHands(s, lm, look, 0);
        const c = cloth(s, robe, 2, 0.014, { wear: 0.25 });
        if (t > 0.8) return { ...c, c: mul(gold, 0.75), cls: 4, off: 0.018 };
        return c;
      }
      const c = cloth(s, robe, 2, 0.016, { wear: 0.25 });
      if (Math.abs(x) < 0.012 && z > 0) return { ...c, c: mul(gold, 0.7), cls: 4 };
      return c;
    },
    skirt: {
      topY: (lm) => lm.waistY + 0.02,
      bottomY: (lm) => lm.ankleY + 0.015,
      flare: 0.14,
      clearance: 0.02,
      surface: (u, v, s) => {
        const c = cloth(s, robe, 2, 0, { wear: 0.25 });
        if (v > 0.95 || Math.min(u, 1 - u) < 0.012) return { ...c, c: mul(gold, 0.72), cls: 4 };
        return c;
      },
    },
  };
}

/** Valerius, General Real: couraça polida sobre malha, sobreveste do reino, manto nos ombros, cabelo curto grisalho. */
export function valerius(look: Look): Outfit {
  const surcoat: RGB = [0.85, 0.85, 0.85];
  const cape: RGB = hex('#6e1f1b');
  const gold = hex('#b8943f');
  return {
    name: 'valerius',
    look,
    extras: {},
    surface(s, lm) {
      if (segw(s, 'hand') > 0.5) return leather(s, hex('#3b2a1e'), 0.004);
      const bt = boots(s, lm, 0.34, hex('#2e2219'));
      if (bt) return bt;
      const headNeck = segw(s, 'head') + segw(s, 'neck');
      if (headNeck > 0.5 && s.p[1] > lm.neckY) {
        const hs = headAndHands(s, lm, look, 0.004);
        const [x, y] = s.p;
        // cicatriz no queixo
        if (Math.abs(x + 0.02 - (y - lm.chinY) * 0.5) < 0.0022 && y < lm.mouth[1] - 0.012 && y > lm.chinY - 0.01 && s.p[2] > lm.headCenter[2]) hs.c = mix(hs.c, [0.65, 0.42, 0.38], 0.6);
        return hs;
      }
      // manto vermelho nas costas e ombros
      if (s.p[2] < -0.04 && torsoW(s) > 0.4 && s.p[1] > lm.waistY - 0.1) return cloth(s, cape, 4, 0.03, { wear: 0.2 });
      if (armW(s) > 0.5) {
        const t = armT(s, lm);
        if (t < 0.3) return { ...ironPlate(s, 0.03, 0.85), c: [0.62, 0.63, 0.65] }; // ombreiras polidas
        if (t > 0.6) return { ...ironPlate(s, 0.016, 0.85), c: [0.58, 0.59, 0.61] };
        return mail(s, 0.016);
      }
      if (torsoW(s) > 0.5 && s.p[1] > lm.crotchY) {
        // couraça polida com nervura central e debrum dourado
        if (s.p[1] > lm.waistY && s.p[1] < lm.shoulderY - 0.04 && s.p[2] > -0.02) {
          const p = ironPlate(s, 0.03, 0.9);
          p.c = [0.6, 0.61, 0.63];
          if (Math.abs(s.p[0]) < 0.006) p.c = mul(p.c, 1.2);
          if (Math.abs(s.p[1] - (lm.shoulderY - 0.05)) < 0.008) return { ...p, c: mul(gold, 0.9), metal: 0.95 };
          return p;
        }
        const c = cloth(s, surcoat, 2, 0.02, { wear: 0.2 });
        const e = emblem(s, 0, lm.waistY - 0.07, 0.05, 1);
        if (e) return { ...c, c: mul(gold, 0.9), cls: 4 };
        return c;
      }
      if (s.p[1] > lm.crotchY) return mail(s, 0.022);
      return cloth(s, [0.4, 0.38, 0.36], 4, 0.006);
    },
    skirt: {
      topY: (lm) => lm.waistY - 0.03,
      bottomY: (lm) => lm.kneeY + 0.02,
      flare: 0.1,
      clearance: 0.034,
      slit: 0.7,
      surface: (u, v, s) => {
        if (Math.abs(u - 0.5) < 0.2) return cloth(s, cape, 4, 0, { wear: 0.2 });
        const c = cloth(s, surcoat, 2, 0, { wear: 0.25 });
        if (v > 0.9) return { ...c, c: mul(gold, 0.8), cls: 4 };
        return c;
      },
    },
  };
}
