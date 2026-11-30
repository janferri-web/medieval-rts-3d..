/** Casca de árvores, normais da água e texturas de ruído utilitárias. */
import { Img, PeriodicNoise, RNG, StrokeCanvas, hex, mix3, mul3, clamp, smooth, worley } from './lib';

export function spruceBark(W: number, H: number, seed: number) {
  const n = new PeriodicNoise(seed);
  const sc = new StrokeCanvas(W, H, true);
  const c1 = hex('#4e4136');
  const c2 = hex('#6b5d4f');
  const c3 = hex('#2a221c');
  const lich = hex('#8f957c');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const v = (y + 0.5) / H;
      // placas escamosas: worley em coordenadas esticadas
      const [f1, f2, id] = worley(u, v, 7, seed);
      const edge = smooth(0.0, 0.12, f2 - f1);
      const plate = n.fbm(u, v, 8, 4) * 0.5 + 0.5;
      const fine = n.fbm(u, v, 64, 3) * 0.5 + 0.5;
      let c = mix3(c1, c2, id * 0.6 + plate * 0.4);
      c = mul3(c, 0.85 + fine * 0.3);
      const lm = smooth(0.25, 0.45, n.fbm(u + 0.3, v + 0.6, 4, 4));
      c = mix3(c, lich, lm * 0.55 * edge);
      c = mix3(c3, c, edge);
      const i = (y * W + x) * 4;
      sc.color.data[i] = c[0];
      sc.color.data[i + 1] = c[1];
      sc.color.data[i + 2] = c[2];
      sc.color.data[i + 3] = 1;
      sc.height.data[y * W + x] = edge * (0.6 + 0.4 * plate) + fine * 0.08;
    }
  return sc;
}

export function birchBark(W: number, H: number, seed: number) {
  const n = new PeriodicNoise(seed);
  const rng = new RNG(seed);
  const sc = new StrokeCanvas(W, H, true);
  const white = hex('#dcd8cd');
  const grey = hex('#a9a59c');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const v = (y + 0.5) / H;
      const f = n.fbm(u, v, 6, 5) * 0.5 + 0.5;
      const streak = n.fbm(u * 0.25, v * 4, 4, 3) * 0.5 + 0.5;
      let c = mix3(grey, white, smooth(0.25, 0.75, f * 0.6 + streak * 0.4));
      const dark = smooth(0.32, 0.4, n.fbm(u + 0.5, v * 0.5, 3, 5));
      c = mix3(c, hex('#2a2724'), dark * 0.9);
      const i = (y * W + x) * 4;
      sc.color.data[i] = c[0];
      sc.color.data[i + 1] = c[1];
      sc.color.data[i + 2] = c[2];
      sc.color.data[i + 3] = 1;
      sc.height.data[y * W + x] = 0.5 + f * 0.05 - dark * 0.15;
    }
  // lenticelas horizontais
  for (let k = 0; k < 900; k++) {
    const x = rng.next() * W;
    const y = rng.next() * H;
    const l = rng.range(6, 34);
    sc.segment(x, y, x + l, y + rng.gauss() * 1.2, rng.range(1.6, 3.2), rng.range(1.0, 2.0), mul3(hex('#3d3732'), rng.range(0.8, 1.3)), 0.35, 0.85, 'over');
  }
  // tiras descascando
  for (let k = 0; k < 40; k++) {
    const x = rng.next() * W;
    const y = rng.next() * H;
    const l = rng.range(20, 70);
    sc.segment(x, y, x + l, y, rng.range(4, 9), rng.range(3, 6), (_t, a) => mul3(hex('#c9a68e'), 1 - 0.25 * a), 0.65, 0.8, 'over');
  }
  return sc;
}

export function waterNormalHeight(S: number, seed: number): Img {
  const n = new PeriodicNoise(seed);
  const h = new Img(S, S, 1);
  h.forEach((_x, _y, u, v, i) => {
    const a = n.fbm(u, v, 4, 6, 0.5);
    const b = n.fbm(u * 1 + 0.3, v + 0.1, 12, 3, 0.45);
    h.data[i] = (a * 0.7 + b * 0.3) * 0.5 + 0.5;
  });
  return h;
}

export function noiseTex(S: number, seed: number): Img {
  const n = new PeriodicNoise(seed);
  const n2 = new PeriodicNoise(seed + 11);
  const img = new Img(S, S, 4);
  img.forEach((_x, _y, u, v, i) => {
    img.data[i] = n.fbm(u, v, 4, 6) * 0.5 + 0.5;
    img.data[i + 1] = n2.fbm(u, v, 8, 5) * 0.5 + 0.5;
    img.data[i + 2] = clamp(n.fbm(u + 0.37, v + 0.71, 3, 7, 0.55) * 0.8 + 0.5);
    img.data[i + 3] = clamp(n2.ridged(u, v, 6, 5) * 1.4);
  });
  return img;
}
