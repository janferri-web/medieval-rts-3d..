/**
 * Atlas da vegetação do cerrado de altitude (4x4, base embaixo, ponta em cima).
 * Referências: fotos do Jardim de Maytrea, Morro da Baleia e veredas (Chapada dos Veadeiros).
 * Tons naturais, sem saturação exagerada: verdes-oliva e dourados de fim de chuvas.
 */
import { RNG, StrokeCanvas, RGB, hex, mix3, mul3, lerp } from './lib';

type Painter = (sc: StrokeCanvas, rng: RNG) => void;
const P = (n: number, S: number) => (n * S) / 512;

function curve(x0: number, y0: number, ang: number, len: number, bend: number, segs: number): [number, number][] {
  const pts: [number, number][] = [[x0, y0]];
  for (let k = 1; k <= segs; k++) {
    const a = ang + (bend * k) / segs;
    const [px, py] = pts[k - 1];
    pts.push([px + Math.cos(a) * (len / segs), py + Math.sin(a) * (len / segs)]);
  }
  return pts;
}

/** curva com "gravidade": a ponta cai (folíolos de palmeira, folhas longas) */
function droopCurve(x0: number, y0: number, ang: number, len: number, droop: number, segs: number): [number, number][] {
  const pts: [number, number][] = [[x0, y0]];
  let a = ang;
  for (let k = 1; k <= segs; k++) {
    const t = k / segs;
    // gira a direção em direção a "baixo" (+y na imagem) proporcionalmente ao avanço
    const down = Math.PI / 2;
    let d = down - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    a += d * droop * t * 0.35;
    const [px, py] = pts[k - 1];
    pts.push([px + Math.cos(a) * (len / segs), py + Math.sin(a) * (len / segs)]);
  }
  return pts;
}

function leaf(sc: StrokeCanvas, x: number, y: number, ang: number, len: number, wid: number, col: RGB, point: number, under?: RGB) {
  sc.ellipse(
    x + Math.cos(ang) * len,
    y + Math.sin(ang) * len,
    len,
    wid,
    ang,
    (lx, ly) => {
      const fold = ly > 0 ? 1.05 : 0.86;
      const rib = Math.abs(ly) < 0.07 ? 0.82 : 1;
      const vein = Math.abs(Math.sin((lx - Math.abs(ly) * 0.9) * 9)) < 0.1 ? 0.92 : 1;
      const c = under && ly > 0.35 ? mix3(col, under, 0.5) : col;
      return mul3(c, fold * rib * vein * (0.9 + 0.12 * (1 - Math.abs(lx))));
    },
    () => 0.6,
    1,
    point,
    'over',
  );
}

/** Touceira de capim do cerrado (lâminas finas, base verde, pontas verde-douradas). */
function grass(opts: { n: number; base: RGB[]; tip: RGB[]; spread: number; lenR: [number, number]; seeds?: number; seedCol?: RGB }): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const bl: { pts: [number, number][]; c: RGB; t: RGB; w: number; z: number }[] = [];
    for (let i = 0; i < opts.n; i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.08;
      const lean = rng.gauss() * opts.spread;
      const len = S * rng.range(opts.lenR[0], opts.lenR[1]);
      bl.push({ pts: curve(x0, S * 0.997, -Math.PI / 2 + lean, len, lean * rng.range(0.5, 1.6) + rng.gauss() * 0.15, 9), c: rng.pick(opts.base), t: rng.pick(opts.tip), w: P(rng.range(2.2, 3.8), S), z: rng.next() });
    }
    bl.sort((a, b) => a.z - b.z);
    for (const b of bl) {
      const k = lerp(0.6, 1.1, b.z);
      sc.polyline(b.pts, b.w, P(0.7, S), (t, a) => mul3(mix3(b.c, b.t, Math.pow(t, 0.9)), k * (0.5 + 0.6 * t) * (1 - 0.16 * Math.max(0, a))), (t) => t);
    }
    // hastes com espiguetas (capim-flecha / capim-dourado em semente)
    for (let i = 0; i < (opts.seeds ?? 0); i++) {
      const x0 = S * 0.5 + rng.gauss() * S * 0.06;
      const pts = curve(x0, S * 0.997, -Math.PI / 2 + rng.gauss() * opts.spread * 0.6, S * rng.range(0.8, 0.97), rng.gauss() * 0.25, 9);
      sc.polyline(pts, P(1.6, S), P(1, S), () => hex('#a89462'), () => 0.85);
      const col = opts.seedCol ?? hex('#c8a878');
      for (let q = 0; q < 16; q++) {
        const t = rng.range(0.6, 1);
        const kk = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
        const [x, y] = pts[kk];
        const a = -Math.PI / 2 + (q % 2 ? 0.5 : -0.5) + rng.gauss() * 0.2;
        const l = P(rng.range(7, 14), S);
        sc.segment(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, P(2.6, S), P(0.8, S), mul3(col, rng.range(0.82, 1.1)), 0.9);
      }
    }
  };
}

/** Touceira vista de cima (domo radial). */
function grassTop(base: RGB[], tip: RGB[]): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const cx = S / 2, cy = S / 2;
    const bl: { pts: [number, number][]; c: RGB; t: RGB; w: number; z: number }[] = [];
    for (let i = 0; i < 480; i++) {
      const a = rng.next() * Math.PI * 2;
      const r0 = Math.abs(rng.gauss()) * S * 0.05;
      bl.push({ pts: curve(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, a, S * rng.range(0.16, 0.47), rng.gauss() * 0.35, 6), c: rng.pick(base), t: rng.pick(tip), w: P(rng.range(2.2, 3.6), S), z: rng.next() });
    }
    bl.sort((a, b) => a.z - b.z);
    for (const b of bl) {
      const k = lerp(0.75, 1.08, b.z);
      sc.polyline(b.pts, b.w, P(0.7, S), (t, a) => mul3(mix3(b.c, b.t, Math.pow(t, 0.45)), k * (0.78 + 0.3 * t) * (1 - 0.1 * Math.max(0, a))), (t) => 0.4 + t * 0.4);
    }
  };
}

/**
 * Folha de buriti (costapalmada): leque quase circular de folíolos longos e estreitos saindo de
 * um ponto (a ráquis curta fica na base da célula), pontas caindo. `dead` = folha seca pendente.
 */
function palmFan(dead: boolean): Painter {
  return (sc, rng) => {
    const S = sc.w;
    // o pecíolo entra pela base da célula; o leque se abre em volta do ponto de inserção
    const ox = S * 0.5, oy = S * (dead ? 0.3 : 0.66);
    const greens = dead ? [hex('#7d6a4c'), hex('#8e7a58'), hex('#6c5a40'), hex('#9a8862')] : [hex('#4f6b2f'), hex('#5c7836'), hex('#46622a'), hex('#66803e'), hex('#58703a')];
    const n = dead ? 40 : 70;
    const segs: { pts: [number, number][]; c: RGB; z: number; w: number }[] = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      let a: number, len: number, droop: number;
      if (dead) {
        // folha seca: folíolos colapsados, pendentes para baixo (o card é montado de cabeça para baixo)
        a = Math.PI / 2 + (u - 0.5) * 1.2 + rng.gauss() * 0.08;
        len = S * rng.range(0.5, 0.66);
        droop = rng.range(0.1, 0.4);
      } else {
        // leque de ~300° (vista frontal), folíolos mais longos no alto
        a = -Math.PI / 2 + (u - 0.5) * 5.2 + rng.gauss() * 0.03;
        const up = Math.max(0, -Math.sin(a));
        len = S * (0.24 + 0.2 * up) * rng.range(0.92, 1.05);
        droop = 0.18 + (1 - up) * 0.35;
      }
      segs.push({ pts: droopCurve(ox, oy, a, len, droop, 12), c: rng.pick(greens), z: rng.next(), w: P(rng.range(7, 10), S) });
    }
    segs.sort((a, b) => a.z - b.z);
    if (dead) sc.segment(ox, S * 0.0, ox, oy + S * 0.02, P(12, S), P(10, S), (_t, a) => mul3(hex('#6a5a40'), 1 - 0.3 * a * a), 0.5);
    else sc.segment(ox, S, ox, oy + S * 0.02, P(14, S), P(11, S), (_t, a) => mul3(hex('#5a6a38'), 1 - 0.3 * a * a), 0.5);
    // lâmina central inteira (onde os folíolos se fundem)
    if (!dead) sc.ellipse(ox, oy - S * 0.02, S * 0.12, S * 0.09, 0, (lx, ly) => mul3(hex('#4f6a30'), 0.8 + 0.2 * (1 - Math.abs(lx)) - (ly > 0 ? 0.08 : 0)), () => 0.5);
    for (const s of segs) {
      const k = 0.72 + 0.4 * s.z;
      const tipC = dead ? hex('#a8956c') : mix3(s.c, hex('#8a8a50'), 0.35);
      sc.polyline(s.pts, s.w, P(1.6, S), (t, a) => {
        // nervura central clara, bordas mais escuras, pontas secas
        const rib = Math.abs(a) < 0.15 ? 1.12 : 1 - 0.18 * a * a;
        return mul3(mix3(s.c, tipC, Math.max(0, t - 0.7) * 2.5), k * rib * (0.82 + 0.22 * t));
      }, (t) => 0.4 + 0.4 * t);
    }
  };
}

/** Canela-de-ema (Vellozia): roseta de folhas lineares rígidas cinza-esverdeadas, arqueadas, com algumas flores lilases. */
const vellozia: Painter = (sc, rng) => {
  const S = sc.w;
  const cols = [hex('#6a7a5c'), hex('#768566'), hex('#5e6e52'), hex('#84906e'), hex('#6e7458')];
  const lv: { pts: [number, number][]; c: RGB; z: number }[] = [];
  for (let i = 0; i < 90; i++) {
    const a = -Math.PI / 2 + rng.gauss() * 0.75;
    lv.push({ pts: droopCurve(S * 0.5 + rng.gauss() * P(6, S), S * 0.97, a, S * rng.range(0.35, 0.62), rng.range(0.4, 1.1), 8), c: rng.pick(cols), z: rng.next() });
  }
  lv.sort((a, b) => a.z - b.z);
  for (const l of lv) sc.polyline(l.pts, P(5.5, S), P(1.2, S), (t, a) => mul3(mix3(l.c, hex('#9a8e6a'), Math.max(0, t - 0.8) * 3), (0.6 + 0.4 * l.z) * (0.65 + 0.45 * t) * (1 - 0.18 * a * a)), (t) => 0.4 + 0.5 * t);
  // flores (pedicelos longos, pétalas lilás-violáceas, discretas)
  for (let f = 0; f < 4; f++) {
    const pts = curve(S * 0.5 + rng.gauss() * P(20, S), S * 0.95, -Math.PI / 2 + rng.gauss() * 0.35, S * rng.range(0.55, 0.85), rng.gauss() * 0.2, 6);
    sc.polyline(pts, P(2.4, S), P(1.6, S), () => hex('#6a6a48'), () => 0.7);
    const [x, y] = pts[pts.length - 1];
    const c = mix3(hex('#8a6ea8'), hex('#a690b8'), rng.next());
    for (let q = 0; q < 6; q++) {
      const a = (q / 6) * Math.PI * 2 + rng.next() * 0.3;
      sc.ellipse(x + Math.cos(a) * P(9, S), y + Math.sin(a) * P(9, S), P(11, S), P(4.5, S), a, (lx) => mul3(c, 0.8 + 0.25 * (1 - Math.abs(lx))), () => 0.9, 1, 0.5);
    }
    sc.ellipse(x, y, P(4, S), P(4, S), 0, hex('#d8c070'), () => 0.95);
  }
};

/** Chuveirinho (Paepalanthus): hastes finas em umbela, cada uma com um capítulo branco globoso. */
const chuveirinho: Painter = (sc, rng) => {
  const S = sc.w;
  // roseta basal
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + rng.gauss() * 1.0;
    sc.polyline(curve(S * 0.5, S * 0.985, a, S * rng.range(0.08, 0.16), rng.gauss() * 0.4, 4), P(4, S), P(1, S), (t) => mul3(hex('#6a7a48'), 0.6 + 0.5 * t), (t) => 0.3 + t * 0.2);
  }
  // escapo central e raios da umbela
  const top: [number, number] = [S * 0.5 + rng.gauss() * P(6, S), S * 0.45];
  sc.segment(S * 0.5, S * 0.98, top[0], top[1], P(3.4, S), P(2.4, S), (_t, a) => mul3(hex('#9a9a62'), 1 - 0.25 * a * a), 0.6);
  const heads: [number, number][] = [];
  for (let i = 0; i < 44; i++) {
    const a = -Math.PI / 2 + (rng.next() * 2 - 1) * 1.35;
    const L = S * rng.range(0.22, 0.42);
    const pts = curve(top[0], top[1], a, L, rng.gauss() * 0.12 + (a + Math.PI / 2) * 0.25, 6);
    sc.polyline(pts, P(1.8, S), P(1.3, S), () => mul3(hex('#a8a46c'), rng.range(0.85, 1.1)), () => 0.65);
    heads.push(pts[pts.length - 1]);
  }
  for (const [x, y] of heads) {
    const r = P(rng.range(6.5, 9), S);
    sc.ellipse(x, y, r, r, 0, (lx, ly) => mul3(hex('#ece8dc'), 0.78 + 0.3 * (1 - (lx * 0.5 + ly * 0.8 + 1) * 0.5)), (lx, ly) => 0.8 + 0.15 * Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly)));
  }
};

/** Ramagem de folhas coriáceas largas (pequi, lobeira, pau-terra) — copa das árvores tortuosas. */
function broadleaf(opts: { leaf: RGB[]; under: RGB; flowers?: RGB[]; flowerN?: number; leafN?: number; size?: [number, number] }): Painter {
  return (sc, rng) => {
    const S = sc.w;
    const twigs: [number, number][][] = [];
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (rng.next() * 2 - 1) * 1.25;
      twigs.push(curve(S * 0.5 + rng.gauss() * P(10, S), S * 0.99, a, S * rng.range(0.4, 0.8), rng.gauss() * 0.6, 8));
    }
    for (const t of twigs) sc.polyline(t, P(7, S), P(2, S), (_t, a) => mul3(hex('#5a4634'), 1 - 0.3 * a * a), () => 0.35);
    const [s0, s1] = opts.size ?? [22, 40];
    for (let i = 0; i < (opts.leafN ?? 150); i++) {
      const tw = rng.pick(twigs);
      const t = rng.range(0.35, 1);
      const kk = Math.min(tw.length - 1, Math.floor(t * (tw.length - 1)));
      const [x, y] = tw[kk];
      const a = rng.next() * Math.PI * 2;
      const L = P(rng.range(s0, s1), S) * 0.5;
      // folhas de cima mais claras (luz), de baixo mais escuras
      const shade = 0.72 + 0.4 * (1 - y / S) + rng.gauss() * 0.06;
      const c = rng.next() < 0.06 ? hex('#a69a52') : rng.pick(opts.leaf);
      leaf(sc, x, y, a, L, L * rng.range(0.45, 0.62), mul3(c, shade), 0.25, opts.under);
    }
    if (opts.flowers)
      for (let i = 0; i < (opts.flowerN ?? 60); i++) {
        const tw = rng.pick(twigs);
        const [x, y] = tw[Math.min(tw.length - 1, Math.floor(rng.range(0.55, 1) * (tw.length - 1)))];
        const fx = x + rng.gauss() * P(16, S), fy = y + rng.gauss() * P(16, S);
        const c = rng.pick(opts.flowers);
        const r = P(rng.range(6, 10), S);
        for (let q = 0; q < 5; q++) {
          const a = (q / 5) * Math.PI * 2 + rng.next();
          sc.ellipse(fx + Math.cos(a) * r * 0.7, fy + Math.sin(a) * r * 0.7, r, r * 0.6, a, (lx) => mul3(c, 0.82 + 0.25 * (1 - Math.abs(lx))), () => 0.85, 1, 0.3);
        }
        sc.ellipse(fx, fy, r * 0.3, r * 0.3, 0, hex('#d8c070'), () => 0.9);
      }
  };
}

/** Arbusto nativo de folhas pequenas e densas (murici, canela-de-perdiz) com flores amarelas discretas. */
const shrubLeaves: Painter = (sc, rng) => {
  const S = sc.w;
  const twigs: [number, number][][] = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + (rng.next() * 2 - 1) * 1.1;
    twigs.push(curve(S * 0.5 + rng.gauss() * P(14, S), S * 0.995, a, S * rng.range(0.45, 0.85), rng.gauss() * 0.5, 9));
  }
  for (const t of twigs) sc.polyline(t, P(5, S), P(1.4, S), (_t, a) => mul3(hex('#5c4a38'), 1 - 0.3 * a * a), () => 0.3);
  const cols = [hex('#56693a'), hex('#61743e'), hex('#4b5e34'), hex('#6f7e46'), hex('#5a6a3c')];
  for (let i = 0; i < 1300; i++) {
    const tw = rng.pick(twigs);
    const t = rng.range(0.25, 1);
    const [x, y] = tw[Math.min(tw.length - 1, Math.floor(t * (tw.length - 1)))];
    const a = rng.next() * Math.PI * 2;
    const off = P(rng.range(0, 18), S) * t;
    const L = P(rng.range(6, 12), S);
    leaf(sc, x + Math.cos(a) * off, y + Math.sin(a) * off, rng.next() * Math.PI * 2, L * 0.5, L * 0.28, mul3(rng.pick(cols), rng.range(0.7, 1.15) * (0.8 + 0.3 * (1 - y / S))), 0.3);
  }
  for (let i = 0; i < 40; i++) {
    const tw = rng.pick(twigs);
    const [x, y] = tw[tw.length - 1 - rng.int(0, 2)];
    sc.ellipse(x + rng.gauss() * P(8, S), y + rng.gauss() * P(8, S), P(4, S), P(4, S), 0, hex('#c9a83e'), () => 0.85);
  }
};

/** Flores do campo rupestre: amarelas, brancas e lilases em hastes finas. */
const fieldFlowers: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 40; i++) {
    const pts = curve(S * 0.5 + rng.gauss() * S * 0.15, S * 0.997, -Math.PI / 2 + rng.gauss() * 0.3, S * rng.range(0.25, 0.7), rng.gauss() * 0.3, 6);
    sc.polyline(pts, P(3.4, S), P(1.4, S), (t) => mul3(hex('#647040'), 0.6 + 0.5 * t), (t) => t);
  }
  const cols = [hex('#d4b440'), hex('#e6e0d0'), hex('#9a80b8'), hex('#c8a040'), hex('#e0d4e2')];
  for (let i = 0; i < 24; i++) {
    const x = S * 0.5 + rng.gauss() * S * 0.17, y = S * rng.range(0.3, 0.75);
    const c = rng.pick(cols);
    for (let q = 0; q < 6; q++) {
      const a = (q / 6) * Math.PI * 2;
      sc.ellipse(x + Math.cos(a) * P(6, S), y + Math.sin(a) * P(6, S), P(7, S), P(3.4, S), a, mul3(c, rng.range(0.85, 1.05)), () => 0.8, 1, 0.4);
    }
    sc.ellipse(x, y, P(3, S), P(3, S), 0, hex('#b08a30'), () => 0.85);
  }
};

/** Vegetação da vereda: ciperáceas e capins altos verde-vivos, algumas samambaias. */
const veredaSedge: Painter = (sc, rng) => {
  const S = sc.w;
  for (let i = 0; i < 80; i++) {
    const x0 = S * 0.5 + rng.gauss() * S * 0.11;
    const pts = curve(x0, S * 0.997, -Math.PI / 2 + rng.gauss() * 0.18, S * rng.range(0.5, 0.97), rng.gauss() * 0.35, 8);
    const c = mul3(rng.pick([hex('#46672e'), hex('#527436'), hex('#3c5c28'), hex('#5e7e3c')]), rng.range(0.85, 1.15));
    sc.polyline(pts, P(5, S), P(1, S), (t, a) => mul3(mix3(c, hex('#8a8048'), Math.max(0, t - 0.85) * 4), (0.6 + 0.5 * t) * (1 - 0.15 * a * a)), (t) => t);
  }
  // panículas escuras das ciperáceas
  for (let i = 0; i < 12; i++) {
    const x = S * 0.5 + rng.gauss() * S * 0.1, y = S * rng.range(0.05, 0.25);
    sc.ellipse(x, y, P(5, S), P(12, S), rng.gauss() * 0.3, hex('#5a4a30'), () => 0.9);
  }
};

/** Bromélia rupícola (Dyckia): roseta baixa de folhas rígidas e serrilhadas, verde-avermelhada. */
const bromelia: Painter = (sc, rng) => {
  const S = sc.w;
  const cols = [hex('#6e6a3a'), hex('#7a5a3a'), hex('#5e6a38'), hex('#86603e')];
  const lv: { pts: [number, number][]; c: RGB; z: number }[] = [];
  for (let i = 0; i < 52; i++) {
    const a = -Math.PI / 2 + rng.gauss() * 0.8;
    lv.push({ pts: droopCurve(S * 0.5 + rng.gauss() * P(5, S), S * 0.98, a, S * rng.range(0.22, 0.4), rng.range(0.2, 0.7), 7), c: rng.pick(cols), z: rng.next() });
  }
  lv.sort((a, b) => a.z - b.z);
  for (const l of lv)
    sc.polyline(l.pts, P(14, S), P(1, S), (t, a) => {
      const serr = Math.abs(a) > 0.8 && Math.sin(t * 60) > 0.6 ? 0.75 : 1;
      return mul3(l.c, (0.6 + 0.45 * l.z) * (0.75 + 0.35 * t) * serr * (1 - 0.2 * a * a));
    }, (t) => 0.4 + 0.4 * t);
  // haste floral com flores alaranjadas
  const pts = curve(S * 0.5, S * 0.9, -Math.PI / 2 + rng.gauss() * 0.15, S * 0.75, rng.gauss() * 0.1, 6);
  sc.polyline(pts, P(3, S), P(2, S), () => hex('#7a5a3a'), () => 0.8);
  for (let q = 2; q < pts.length; q++) sc.ellipse(pts[q][0] + P(5, S), pts[q][1], P(6, S), P(4, S), 0.3, hex('#c08a40'), () => 0.9);
};

const G_BASE = [hex('#5f7036'), hex('#6a7a3c'), hex('#74843f'), hex('#5a6a34')];
export const CERRADO_CELLS: { name: string; painter: Painter }[] = [
  { name: 'grassGold', painter: grass({ n: 200, base: G_BASE, tip: [hex('#c8ac66'), hex('#d4ba78'), hex('#bc9c5a'), hex('#a89a58')], spread: 0.34, lenR: [0.5, 0.95], seeds: 4, seedCol: hex('#d2b884') }) },
  { name: 'grassGreen', painter: grass({ n: 190, base: [hex('#4e6630'), hex('#5a7034'), hex('#64783a')], tip: [hex('#8a9a4c'), hex('#9aa252'), hex('#7e9046')], spread: 0.3, lenR: [0.5, 0.92] }) },
  { name: 'grassSeed', painter: grass({ n: 90, base: G_BASE, tip: [hex('#a89a5a'), hex('#b8a464')], spread: 0.22, lenR: [0.3, 0.6], seeds: 14, seedCol: hex('#b08a6a') }) },
  { name: 'grassTopGold', painter: grassTop([hex('#948a4c'), hex('#a09450'), hex('#8a8846')], [hex('#c8ac66'), hex('#d4ba78'), hex('#bc9c5a'), hex('#8a9a4c')]) },
  { name: 'palmFan', painter: palmFan(false) },
  { name: 'palmDead', painter: palmFan(true) },
  { name: 'vellozia', painter: vellozia },
  { name: 'chuveirinho', painter: chuveirinho },
  { name: 'broadleaf', painter: broadleaf({ leaf: [hex('#3f5a2a'), hex('#4a6630'), hex('#55703a'), hex('#46602c')], under: hex('#8a9a6a'), leafN: 280 }) },
  { name: 'purpleFlower', painter: broadleaf({ leaf: [hex('#3f5a2e'), hex('#4a6432')], under: hex('#7a8a60'), flowers: [hex('#7a4e8e'), hex('#8a5c9c'), hex('#6e4682'), hex('#9a70aa')], flowerN: 150, leafN: 170, size: [16, 30] }) },
  { name: 'pinkFlower', painter: broadleaf({ leaf: [hex('#4a6230'), hex('#566c38')], under: hex('#8a9a6a'), flowers: [hex('#e4d6d0'), hex('#d8bcb4'), hex('#ece4dc')], flowerN: 90, leafN: 220, size: [20, 34] }) },
  { name: 'shrubLeaves', painter: shrubLeaves },
  { name: 'fieldFlowers', painter: fieldFlowers },
  { name: 'veredaSedge', painter: veredaSedge },
  { name: 'grassTopGreen', painter: grassTop([hex('#5e7438'), hex('#687c3c')], [hex('#8a9a4c'), hex('#9aa252'), hex('#a4a45a')]) },
  { name: 'bromelia', painter: bromelia },
];
