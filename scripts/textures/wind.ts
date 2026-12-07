/**
 * Atlas da vegetação cultivada do País do Vento (4x2, base embaixo, ponta em cima):
 * tamareira (folha pinada viva e seca, cachos de tâmaras), painço (folhas e espiga em vela,
 * folhas maduras palha) e sorgo (folhas largas com nervura clara, panícula compacta).
 * Tons naturais de oásis em areia: verde-acinzentado, palha, castanho-avermelhado.
 */
import { RNG, StrokeCanvas, RGB, hex, mix3, mul3 } from './lib';

type Painter = (sc: StrokeCanvas, rng: RNG) => void;
const P = (n: number, S: number) => (n * S) / 512;

/** curva com "gravidade": a ponta cai (folíolos, folhas longas) */
function droopCurve(x0: number, y0: number, ang: number, len: number, droop: number, segs: number): [number, number][] {
  const pts: [number, number][] = [[x0, y0]];
  let a = ang;
  for (let k = 1; k <= segs; k++) {
    const t = k / segs;
    let d = Math.PI / 2 - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    a += d * droop * t * 0.35;
    const [px, py] = pts[k - 1];
    pts.push([px + Math.cos(a) * (len / segs), py + Math.sin(a) * (len / segs)]);
  }
  return pts;
}

/**
 * Folha pinada da tamareira vista de frente: ráquis do pé ao topo da célula, folíolos rígidos e
 * estreitos em V (dos dois lados), espinhos na base, mais curtos na ponta.
 */
function dateFrond(dry: boolean): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const cols = dry ? [hex('#9a8458'), hex('#a8926a'), hex('#8a7450'), hex('#b29c72')] : [hex('#6c7a50'), hex('#76845a'), hex('#5f6e48'), hex('#808c62'), hex('#6a7452')];
    const rach = dry ? hex('#8a7550') : hex('#8a8a5c');
    // ráquis levemente curva
    const R: [number, number][] = [];
    const bend = rng.gauss() * 0.03;
    for (let k = 0; k <= 24; k++) {
      const t = k / 24;
      R.push([S * 0.5 + Math.sin(t * Math.PI) * S * bend, S * (0.995 - 0.96 * t)]);
    }
    const leaflets: { pts: [number, number][]; c: RGB; z: number; w: number }[] = [];
    for (let k = 3; k < 24; k++) {
      const t = k / 24;
      const [x, y] = R[k];
      for (const side of [-1, 1]) {
        if (rng.next() < 0.08) continue;
        // espinhos na base (folíolos curtos e duros), folíolos longos no meio, curtos na ponta
        const spine = t < 0.2;
        const len = S * (spine ? 0.06 + t * 0.3 : 0.34 * Math.sin(Math.min(1, (t - 0.1) / 0.9) * Math.PI * 0.85 + 0.25)) * rng.range(0.85, 1.1);
        const a = -Math.PI / 2 + side * (spine ? 1.15 : 0.95 + rng.gauss() * 0.07);
        leaflets.push({ pts: droopCurve(x, y, a, len, spine ? 0 : dry ? 0.5 : 0.18, 8), c: rng.pick(cols), z: rng.next(), w: P(spine ? 3.5 : rng.range(7, 9.5), S) });
        // segunda fileira (folíolos em V, inserção dupla)
        if (!spine && rng.next() < 0.7) leaflets.push({ pts: droopCurve(x, y + P(4, S), a + side * 0.25, len * 0.92, dry ? 0.6 : 0.24, 8), c: rng.pick(cols), z: rng.next() * 0.6, w: P(rng.range(6, 8.5), S) });
      }
    }
    leaflets.sort((a, b) => a.z - b.z);
    for (const l of leaflets) {
      const k = 0.7 + 0.38 * l.z;
      sc.polyline(l.pts, l.w, P(1.2, S), (t, a) => {
        const rib = Math.abs(a) < 0.18 ? 1.1 : 1 - 0.2 * a * a;
        const tip = dry ? hex('#c4ae84') : hex('#a49c6a');
        return mul3(mix3(l.c, tip, Math.max(0, t - 0.75) * 2.4), k * rib * (0.85 + 0.2 * t));
      }, (t) => 0.4 + 0.45 * t);
    }
    sc.polyline(R, P(9, S), P(3, S), (t, a) => mul3(rach, (0.85 + 0.15 * t) * (1 - 0.25 * a * a)), () => 0.6);
  };
}

/** Cachos de tâmaras pendentes: pedúnculos alaranjados e frutos ovais (amarelo-âmbar a castanho). */
const dateFruit: Painter = (sc, rng) => {
  const S = sc.w;
  const fruits = [hex('#c48a3a'), hex('#b0702e'), hex('#d29a48'), hex('#8e4e26'), hex('#a65e2c')];
  // o card pende: base (inserção) em cima... a célula é desenhada com o pé embaixo e montada invertida
  for (let s = 0; s < 46; s++) {
    const x0 = S * 0.5 + rng.gauss() * P(10, S);
    const pts = droopCurve(x0, S * 0.99, -Math.PI / 2 + rng.gauss() * 0.45, S * rng.range(0.55, 0.92), rng.range(0.05, 0.3), 10);
    sc.polyline(pts, P(2.6, S), P(1.6, S), () => hex('#c89a4a'), () => 0.7);
    for (let q = 3; q < pts.length; q++) {
      if (rng.next() < 0.35) continue;
      const [x, y] = pts[q];
      const c = rng.pick(fruits);
      sc.ellipse(x + rng.gauss() * P(4, S), y, P(rng.range(6, 8), S), P(rng.range(9, 12), S), rng.gauss() * 0.4, (lx, ly) => mul3(c, 0.78 + 0.32 * (1 - Math.hypot(lx + 0.3, ly + 0.3) * 0.7)), () => 0.75);
    }
  }
};

/** Touceira de folhas de gramínea alta (painço/sorgo): lâminas arqueadas, base mais escura. */
function blades(opts: { n: number; cols: RGB[]; tip: RGB; w: [number, number]; len: [number, number]; spread: number; droop: [number, number]; midrib?: boolean }): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const bl: { pts: [number, number][]; c: RGB; z: number; w: number }[] = [];
    // colmos
    for (let i = 0; i < 5; i++) {
      const x0 = S * 0.5 + rng.gauss() * P(8, S);
      sc.segment(x0, S, x0 + rng.gauss() * P(6, S), S * rng.range(0.15, 0.35), P(6, S), P(4, S), (_t, a) => mul3(mix3(opts.cols[0], hex('#8a8a5a'), 0.3), 0.75 * (1 - 0.2 * a * a)), 0.6);
    }
    for (let i = 0; i < opts.n; i++) {
      const y0 = S * (0.97 - rng.next() * 0.6);
      const side = rng.next() < 0.5 ? -1 : 1;
      const a = -Math.PI / 2 + side * (0.25 + rng.next() * opts.spread);
      bl.push({ pts: droopCurve(S * 0.5 + rng.gauss() * P(6, S), y0, a, S * rng.range(opts.len[0], opts.len[1]) * (0.6 + 0.4 * (y0 / S)), rng.range(opts.droop[0], opts.droop[1]), 12), c: rng.pick(opts.cols), z: rng.next(), w: P(rng.range(opts.w[0], opts.w[1]), S) });
    }
    bl.sort((a, b) => a.z - b.z);
    for (const b of bl) {
      const k = 0.68 + 0.4 * b.z;
      sc.polyline(b.pts, b.w, P(1.4, S), (t, a) => {
        const rib = opts.midrib && Math.abs(a) < 0.14 ? 1.35 : 1 - 0.2 * a * a;
        return mul3(mix3(b.c, opts.tip, Math.max(0, t - 0.7) * 2.2), k * rib * (0.82 + 0.25 * t));
      }, (t) => 0.4 + 0.4 * t);
    }
  };
}

/** Espiga do painço (milheto): vela cilíndrica densa de grãos sobre haste fina. */
const milletHead: Painter = (sc, rng) => {
  const S = sc.w;
  const x = S * 0.5;
  sc.segment(x, S, x, S * 0.45, P(4, S), P(3, S), () => hex('#8c8a5a'), 0.7);
  const cols = [hex('#a8956a'), hex('#9a8660'), hex('#b8a478'), hex('#8c7a58'), hex('#c0ae84')];
  const y0 = S * 0.5, y1 = S * 0.04;
  for (let i = 0; i < 1400; i++) {
    const t = rng.next();
    const y = y0 + (y1 - y0) * t;
    const r = P(15, S) * (0.75 + 0.25 * Math.sin(t * Math.PI)) * (t > 0.92 ? (1 - t) / 0.08 : 1);
    const u = rng.range(-1, 1);
    const c = rng.pick(cols);
    sc.ellipse(x + u * r, y, P(3.2, S), P(2.6, S), 0, mul3(c, 0.7 + 0.35 * (1 - Math.abs(u))), () => 0.8);
  }
};

/** Panícula do sorgo: cacho oval compacto de grãos castanho-avermelhados. */
const sorghumHead: Painter = (sc, rng) => {
  const S = sc.w;
  const x = S * 0.5;
  sc.segment(x, S, x, S * 0.55, P(5, S), P(4, S), () => hex('#8a8656'), 0.7);
  const cols = [hex('#8a3e26'), hex('#a5552e'), hex('#c07a3a'), hex('#7a3420'), hex('#b0663a')];
  // ramos da panícula
  for (let b = 0; b < 70; b++) {
    const t = rng.next();
    const y = S * (0.58 - 0.5 * t);
    const w = P(72, S) * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.9 + 0.2);
    const side = rng.next() < 0.5 ? -1 : 1;
    const ex = x + side * w * rng.range(0.4, 1);
    sc.segment(x, y + P(6, S), ex, y - P(4, S), P(1.8, S), P(1.4, S), () => hex('#9a8a5a'), 0.7);
    for (let g = 0; g < 9; g++) {
      const q = rng.next();
      const c = rng.pick(cols);
      sc.ellipse(x + (ex - x) * q + rng.gauss() * P(3, S), y + P(6, S) * (1 - q) - P(4, S) * q + rng.gauss() * P(3, S), P(4.4, S), P(3.6, S), rng.next(), (lx, ly) => mul3(c, 0.75 + 0.35 * (1 - Math.hypot(lx + 0.35, ly + 0.35) * 0.7)), () => 0.85);
    }
  }
};

export const WIND_CELLS: { name: string; painter: Painter }[] = [
  { name: 'dateFrond', painter: dateFrond(false) },
  { name: 'dateFrondDry', painter: dateFrond(true) },
  { name: 'dateFruit', painter: dateFruit },
  { name: 'milletLeaves', painter: blades({ n: 22, cols: [hex('#5a7438'), hex('#647c3c'), hex('#6e8442'), hex('#58703a')], tip: hex('#a0a060'), w: [9, 13], len: [0.45, 0.7], spread: 0.6, droop: [0.5, 1.1] }) },
  { name: 'milletHead', painter: milletHead },
  { name: 'sorghumLeaves', painter: blades({ n: 16, cols: [hex('#4f6a34'), hex('#587236'), hex('#62783c'), hex('#4c6430')], tip: hex('#8e9256'), w: [15, 20], len: [0.5, 0.75], spread: 0.55, droop: [0.6, 1.2], midrib: true }) },
  { name: 'sorghumHead', painter: sorghumHead },
  { name: 'strawLeaves', painter: blades({ n: 20, cols: [hex('#b49a62'), hex('#a68c58'), hex('#c2a872'), hex('#9a8452')], tip: hex('#d2bc8a'), w: [9, 15], len: [0.45, 0.7], spread: 0.65, droop: [0.7, 1.3] }) },
];
