import { Simplex2 } from '../utils/noise';
import { hash2 } from '../utils/random';
import { smoothstep } from '../utils/math';

/**
 * Raleamento leve e localizado da mata fechada, para que Kael caminhe entre os troncos e lute em
 * terceira pessoa sem perder a sensação de floresta densa. Decide, árvore a árvore e na ordem de
 * geração, quais candidatas não são plantadas — as que ficam não mudam de lugar (a decisão vem
 * depois de todos os sorteios da árvore, a sequência aleatória é a mesma).
 *
 * - maciços (ruído de baixa frequência): grupos densos preservados;
 * - passagens: curvas de nível de dois ruídos (sinuosas, nunca retas), largura variável; a maioria
 *   dos troncos sai, alguns ficam no meio para a trilha contorná-los;
 * - clareiras pequenas (raio ≈ 3,8–5,6 m, borda irregular) assentadas sobre as passagens;
 * - barreiras: fora dos maciços, troncos colados a outro já plantado são retirados em parte.
 * Só atua no miolo da floresta (máscara alta); bordas, aldeia, puna e demais regiões ficam iguais.
 */
export class ForestThinning {
  private n: Simplex2;
  /** troncos já plantados no miolo (hash espacial de 2 m) para o espaçamento mínimo */
  private cells = new Map<number, number[]>();
  removed = 0;
  kept = 0;

  constructor(private seed: number) {
    this.n = new Simplex2(seed);
  }

  /** peso do miolo da floresta (0 = borda/fora, 1 = mata fechada) */
  static interior(f: number) {
    return smoothstep(0.4, 0.65, f);
  }

  /** maciço denso preservado (0..1) */
  cluster(x: number, z: number) {
    return smoothstep(0.12, 0.32, this.n.fbm(x / 17 + 310, z / 17 - 70, 2));
  }

  /** 0..1: quanto o ponto está dentro de uma passagem sinuosa */
  passage(x: number, z: number) {
    const w = 0.04 + 0.025 * this.n.fbm(x / 11 + 90, z / 11 + 40, 2);
    const a = Math.abs(this.n.fbm(x / 27 + 500, z / 27 - 200, 3));
    const b = Math.abs(this.n.fbm(x / 41 - 800, z / 41 + 650, 3));
    return Math.max(1 - smoothstep(w * 0.6, w, a), 1 - smoothstep(w * 0.6, w * 1.1, b));
  }

  /** 0..1: núcleo de clareira (1 no centro, borda irregular) */
  glade(x: number, z: number) {
    const C = 30;
    const ci = Math.floor(x / C), cj = Math.floor(z / C);
    let best = 0;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const i = ci + di, j = cj + dj;
        if (hash2(i, j, this.seed + 3) > 0.62) continue;
        // centro sorteado na célula e puxado para a passagem mais próxima (clareira ligada à trilha)
        let cx = (i + 0.2 + hash2(i, j, this.seed + 5) * 0.6) * C, cz = (j + 0.2 + hash2(i, j, this.seed + 7) * 0.6) * C;
        let bp = this.passage(cx, cz), bx = cx, bz = cz;
        for (let k = 0; k < 16 && bp < 0.9; k++) {
          const a = (k / 16) * Math.PI * 2, r = 3 + (k % 4) * 2.5;
          const px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r, pv = this.passage(px, pz);
          if (pv > bp) (bp = pv), (bx = px), (bz = pz);
        }
        cx = bx;
        cz = bz;
        const R = 3.8 + hash2(i, j, this.seed + 11) * 1.8;
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d > R * 1.35) continue;
        const ang = Math.atan2(dz, dx);
        const edge = R * (1 + 0.22 * Math.sin(ang * 3 + i * 1.7) + 0.12 * Math.sin(ang * 5 + j * 2.3));
        best = Math.max(best, 1 - smoothstep(edge * 0.8, edge, d));
      }
    return best;
  }

  private key(x: number, z: number) {
    return (Math.floor(x / 2) + 4096) * 8192 + (Math.floor(z / 2) + 4096);
  }

  private nearest(x: number, z: number, r: number) {
    let d2 = r * r;
    const i0 = Math.floor(x / 2), j0 = Math.floor(z / 2);
    for (let j = j0 - 1; j <= j0 + 1; j++)
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const c = this.cells.get((i + 4096) * 8192 + (j + 4096));
        if (!c) continue;
        for (let k = 0; k < c.length; k += 2) d2 = Math.min(d2, (c[k] - x) ** 2 + (c[k + 1] - z) ** 2);
      }
    return Math.sqrt(d2);
  }

  /** Substitui os troncos registrados com z > zMin pelos pontos dados (retomada de uma sequência gravada). */
  replaceBand(zMin: number, pts: readonly [number, number][]) {
    for (const [k, c] of this.cells) {
      const keep: number[] = [];
      for (let i = 0; i < c.length; i += 2) if (c[i + 1] <= zMin) keep.push(c[i], c[i + 1]);
      if (keep.length) this.cells.set(k, keep);
      else this.cells.delete(k);
    }
    for (const [x, z] of pts) {
      const k = this.key(x, z);
      const c = this.cells.get(k);
      if (c) c.push(x, z);
      else this.cells.set(k, [x, z]);
    }
  }

  /**
   * Decide se a árvore candidata é plantada. `f` = máscara da floresta no ponto; `roll` = sorteio
   * determinístico próprio (não consome o RNG da vegetação); `blocks` = o tronco bloqueia a passagem.
   */
  keep(x: number, z: number, f: number, roll: number, blocks = true): boolean {
    const wI = ForestThinning.interior(f);
    if (wI <= 0) return true;
    const cl = this.cluster(x, z);
    const gl = this.glade(x, z);
    const pa = this.passage(x, z);
    // probabilidade de retirar: clareira > passagem > barreira; maciços resistem
    let pr = Math.max(gl, pa * 0.9 * (1 - 0.5 * cl));
    if (blocks && pr < 0.3) {
      const near = this.nearest(x, z, 1.5);
      if (near < 1.5) pr = Math.max(pr, (1 - smoothstep(1.0, 1.5, near)) * 0.4 * (1 - cl));
    }
    pr *= wI;
    if (roll < pr) {
      this.removed++;
      return false;
    }
    this.kept++;
    if (blocks) {
      const k = this.key(x, z);
      const c = this.cells.get(k);
      if (c) c.push(x, z);
      else this.cells.set(k, [x, z]);
    }
    return true;
  }
}
