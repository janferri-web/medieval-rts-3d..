import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import { Simplex2 } from '../utils/noise';
import { smoothstep } from '../utils/math';
import { RNG } from '../utils/random';
import { CropSpec } from './CropTypes';
import { BALANCE } from '../config/balance';

export type FieldStage = 'preparo' | 'plantio' | 'crescimento' | 'colheita' | 'pousio';
export const STAGE_LABEL: Record<FieldStage, string> = {
  preparo: 'Preparo do solo',
  plantio: 'Semeadura / plantio',
  crescimento: 'Crescimento',
  colheita: 'Colheita',
  pousio: 'Preparação de novo ciclo',
};

export interface Plant {
  x: number;
  y: number;
  z: number;
  row: number;
  yaw: number;
  size: number;
  /** variação individual do ritmo de crescimento */
  vari: number;
  plantedAt: number; // < 0 = não plantada
  boost: number;
  harvested: boolean;
  post: 'none' | 'stubble' | 'leaves';
  tint: [number, number, number];
  /** chave estável na grade do campo (fileira:posição) — preserva o estado ao expandir */
  key: string;
  /** planta da área de expansão ainda fora do ciclo: a terra é preparada e ela é plantada aos poucos */
  fresh?: boolean;
}
export interface Row {
  idx: number;
  u: number;
  plants: Plant[];
  claimed: number | null;
  tilled: boolean;
  /** direção de percurso (fileiras em zigue-zague) */
  dir: 1 | -1;
}

/** hash inteiro determinístico (estado das plantas independe da extensão do campo) */
const hash = (a: number, b: number, c: number) => {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};

const nF = new Simplex2(7171);

/**
 * Campo de cultivo retangular (referência: lavouras do Tropico 5): bloco com cantos levemente
 * arredondados, orientado com as fileiras ao longo das curvas de nível, fileiras retas e paralelas
 * com plantas em grade. O campo cobre o relevo (sem plataforma): solo pintado na textura e cada planta
 * na altura real do terreno. Células inválidas (encosta, água, caminhos, árvores, rochas) são recortadas.
 */
export class Field {
  static nextId = 1;
  readonly id = Field.nextId++;
  /** lavoura de outro povo (País do Vento): fora do salvamento, dos menus e da administração do reino */
  foreign = false;
  stage: FieldStage = 'preparo';
  stageTime = 0;
  x0 = 0;
  z0 = 0;
  w = 0;
  h = 0;
  mask!: Float32Array;
  u!: Float32Array;
  tilled!: Float32Array;
  /** células do lote recortadas (obstáculo, água, encosta, caminho) — para a pré-visualização */
  cut!: Uint8Array;
  rows: Row[] = [];
  plants: Plant[] = [];
  /** nível (0..2): tamanho do lote e capacidade de trabalhadores */
  level: number;
  R: number;
  r: number;
  /** semente da forma do contorno (a mesma em todas as expansões) */
  readonly shapeSeed: number;
  /** fertilidade natural média do solo cultivado (0..1) e bônus temporário da adubação */
  baseFertility = 0.6;
  fertBoost = 0;
  /** adubações já realizadas e pedido em andamento */
  manured = 0;
  manurePending = false;
  readonly e = new THREE.Vector2();
  readonly d = new THREE.Vector2();
  valid = true;
  reasons: string[] = [];
  area = 0;
  /** área do lote sem recortes (m²) */
  idealArea = 0;
  /** quem trabalha aqui */
  workers = new Set<number>();
  harvestedFood = 0;
  cycles = 0;
  /** assimetria do lote (um lado um pouco mais largo que o outro) */
  private skew = 0;

  constructor(
    readonly crop: CropSpec,
    readonly cx: number,
    readonly cz: number,
    private world: WorldMap,
    nav: NavGrid,
    others: Field[],
    level = 0,
    shapeSeed?: number,
  ) {
    this.level = level;
    const L = BALANCE.farm.levels[Math.min(level, BALANCE.farm.levels.length - 1)];
    this.R = L.R;
    this.r = L.r;
    this.shapeSeed = shapeSeed ?? this.id;
    this.build(nav, others);
  }

  /** fertilidade efetiva (solo + adubo), limitada a 100% */
  get fertility() {
    return Math.min(1, this.baseFertility + this.fertBoost);
  }
  /** capacidade de trabalhadores do nível atual */
  get maxWorkers() {
    return BALANCE.farm.levels[this.level].workers;
  }

  private build(nav: NavGrid, others: Field[]) {
    const { cx, cz, R, r } = this;
    const W = this.world;
    // direção morro abaixo média
    const s = 6;
    const gx = (W.heightAt(cx + s, cz) - W.heightAt(cx - s, cz)) / (2 * s);
    const gz = (W.heightAt(cx, cz + s) - W.heightAt(cx, cz - s)) / (2 * s);
    const gm = Math.hypot(gx, gz);
    if (gm > 0.012) this.d.set(-gx / gm, -gz / gm);
    else {
      const a = nF.noise(cx / 50, cz / 50) * Math.PI;
      this.d.set(Math.cos(a), Math.sin(a));
    }
    this.e.set(-this.d.y, this.d.x);
    this.skew = nF.noise(cx / 13 + 3, cz / 13) * 2;
    const ext = Math.ceil(Math.hypot(R, r) + 3);
    this.x0 = Math.floor(cx - ext);
    this.z0 = Math.floor(cz - ext);
    this.w = this.h = ext * 2 + 1;
    const N = this.w * this.h;
    this.mask = new Float32Array(N);
    this.u = new Float32Array(N);
    this.tilled = new Float32Array(N);
    this.cut = new Uint8Array(N);
    let ideal = 0, good = 0, slopeSum = 0, blocked = 0;
    const bad: Record<string, number> = {};
    // forma ideal (antes dos recortes) e células recortadas só pela declividade
    const shape = new Float32Array(N);
    const steep = new Uint8Array(N);
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const x = this.x0 + i, z = this.z0 + j;
        const px = x - cx, pz = z - cz;
        // retângulo de cantos arredondados (distância com sinal), borda levemente irregular
        // (lados levemente desiguais e ondulados, como um lote demarcado a mão — nunca uma régua)
        const pa = px * this.e.x + pz * this.e.y, pb = px * this.d.x + pz * this.d.y;
        const taper = 1 + 0.06 * (pa / R) * this.skew;
        const a = Math.abs(pa), b = Math.abs(pb) / taper;
        const cr = 2.2;
        const qx = a - (R - cr), qz = b - (r - cr);
        const wob = nF.fbm(x / 9 + this.shapeSeed, z / 9, 2) * 0.7 + nF.fbm(x / 3, z / 3, 2) * 0.25;
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - cr + wob;
        let m = 1 - smoothstep(-0.9, 0.5, sd);
        const k = j * this.w + i;
        // fileiras retas e paralelas ao lado maior (ao longo das curvas de nível)
        this.u[k] = px * this.d.x + pz * this.d.y;
        if (m <= 0) continue;
        shape[k] = m;
        ideal += m > 0.5 ? 1 : 0;
        const slope = W.slopeAt(x, z);
        let why = '';
        if (slope > 0.32) why = 'encosta íngreme';
        else if (W.waterDepth(x, z) > 0.01) why = 'água';
        else if (W.wet.sample(x, z) > 0.55) why = 'solo encharcado';
        else if (W.path.sample(x, z) > 0.3) why = 'caminho';
        else if (!nav.isFree(x, z)) {
          why = 'obstáculos (árvores, rochas, edificações)';
          if (m > 0.5) blocked++;
        }
        else if (others.some((f) => f !== this && f.maskAt(x, z) > 0.05)) why = 'outro campo';
        if (why) {
          bad[why] = (bad[why] ?? 0) + 1;
          if (why === 'encosta íngreme') steep[k] = 1;
          if (m > 0.5) this.cut[k] = 1;
          m = 0;
        } else if (m > 0.5) {
          good++;
          slopeSum += slope;
        }
        this.mask[k] = m;
      }
    // declives curtos cercados pela própria lavoura são cultivados (senão viram um "buraco" de capim
    // no meio do campo); só a borda externa é aparada. Água, caminhos e obstáculos seguem recortados.
    {
      const W2 = this.w, H2 = this.h;
      const out = new Uint8Array(N);
      const stack: number[] = [];
      // fora da forma ideal = exterior; a inundação atravessa só células de declive recortadas
      for (let k = 0; k < N; k++)
        if (shape[k] <= 0.5) {
          out[k] = 1;
          stack.push(k);
        }
      while (stack.length) {
        const k = stack.pop()!;
        const i = k % W2, j = (k - i) / W2;
        const nb = [i > 0 ? k - 1 : -1, i < W2 - 1 ? k + 1 : -1, j > 0 ? k - W2 : -1, j < H2 - 1 ? k + W2 : -1];
        for (const q of nb)
          if (q >= 0 && !out[q] && steep[q] && this.mask[q] <= 0) {
            out[q] = 1;
            stack.push(q);
          }
      }
      for (let k = 0; k < N; k++) {
        if (!steep[k] || out[k]) continue;
        this.mask[k] = shape[k];
        if (shape[k] > 0.5) {
          this.cut[k] = 0;
          good++;
          const i = k % this.w;
          slopeSum += W.slopeAt(this.x0 + i, this.z0 + (k - i) / this.w);
        }
      }
    }
    // suaviza a borda recortada (transição gradual entre solo cultivado e vegetação)
    const tmp = this.mask.slice();
    for (let j = 1; j < this.h - 1; j++)
      for (let i = 1; i < this.w - 1; i++) {
        const k = j * this.w + i;
        if (tmp[k] <= 0) continue;
        const mn = Math.min(tmp[k - 1], tmp[k + 1], tmp[k - this.w], tmp[k + this.w]);
        this.mask[k] = Math.min(tmp[k], mn + 0.45);
      }
    this.area = good;
    this.idealArea = ideal;
    const meanSlope = good ? slopeSum / good : 1;
    if (good < ideal * 0.6) {
      this.valid = false;
      const worst = Object.entries(bad).sort((p, q) => q[1] - p[1])[0];
      this.reasons.push(`área insuficiente${worst ? ` (${worst[0]})` : ''}`);
    }
    // nas expansões, árvores e rochas isoladas ficam de fora do lote (recortadas) sem invalidá-lo
    if (blocked > 6 + this.level * 40) {
      this.valid = false;
      this.reasons.push('árvores ou rochas no local');
    }
    if (meanSlope > 0.22) {
      this.valid = false;
      this.reasons.push('terreno inclinado demais');
    }
    const crop = this.crop;
    if (crop.needsWaterWithin > 0 && !this.waterNear(crop.needsWaterWithin)) {
      this.valid = false;
      this.reasons.push(`${crop.name.toLowerCase()} precisa de água a menos de ${crop.needsWaterWithin} m`);
    }
    if (this.valid) this.layoutRows();
  }

  private waterNear(dist: number) {
    for (let r = 4; r <= dist; r += 4)
      for (let a = 0; a < 24; a++) {
        const t = (a / 24) * Math.PI * 2;
        if (this.world.waterDepth(this.cx + Math.cos(t) * r, this.cz + Math.sin(t) * r) > 0.05) return true;
      }
    return false;
  }

  maskAt(x: number, z: number) {
    const i = Math.round(x - this.x0), j = Math.round(z - this.z0);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return 0;
    return this.mask[j * this.w + i];
  }
  /** coordenada das fileiras (bilinear) */
  uAt(x: number, z: number) {
    const fx = Math.max(0, Math.min(this.w - 1.001, x - this.x0)), fz = Math.max(0, Math.min(this.h - 1.001, z - this.z0));
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const k = j * this.w + i, U = this.u;
    return (U[k] * (1 - tx) + U[k + 1] * tx) * (1 - tz) + (U[k + this.w] * (1 - tx) + U[k + this.w + 1] * tx) * tz;
  }

  /**
   * Fileiras numa grade fixa do campo (u = k·espaçamento, posição na fileira = j·espaçamento): as
   * plantas de um lote expandido coincidem com as do lote anterior, que mantêm o seu estado.
   */
  private layoutRows() {
    let umin = 1e9, umax = -1e9;
    for (let k = 0; k < this.mask.length; k++) if (this.mask[k] > 0.5) {
      umin = Math.min(umin, this.u[k]);
      umax = Math.max(umax, this.u[k]);
    }
    const sp = this.crop.rowSpacing, ps = this.crop.plantSpacing;
    const seed = this.shapeSeed * 977 + 13;
    let idx = 0;
    for (let rk = Math.ceil(umin / sp - 0.5); (rk + 0.5) * sp < umax; rk++) {
      const uu = (rk + 0.5) * sp;
      const row: Row = { idx, u: uu, plants: [], claimed: null, tilled: false, dir: rk % 2 ? -1 : 1 };
      const j0 = Math.ceil(-this.R / ps), j1 = Math.floor(this.R / ps);
      for (let jj = j0; jj <= j1; jj++) {
        const t = jj * ps;
        // encontra, ao longo de d, o ponto onde u = uu (bisseção)
        const bx = this.cx + this.e.x * t, bz = this.cz + this.e.y * t;
        let lo = -this.r * 1.6, hi = this.r * 1.6;
        const f = (sv: number) => this.uAt(bx + this.d.x * sv, bz + this.d.y * sv) - uu;
        if (f(lo) * f(hi) > 0) continue;
        for (let it = 0; it < 14; it++) {
          const mid = (lo + hi) / 2;
          if (f(lo) * f(mid) <= 0) hi = mid;
          else lo = mid;
        }
        const sv = (lo + hi) / 2;
        const rng = new RNG(hash(rk, jj, seed));
        const jt = rng.gauss() * 0.05;
        const x = bx + this.d.x * sv + this.e.x * jt, z = bz + this.d.y * sv + this.e.y * jt;
        // pequenas imperfeições: falhas na fileira
        if (rng.next() < 0.04) continue;
        if (this.maskAt(x, z) < 0.6) continue;
        const p: Plant = {
          x, z, y: this.world.heightAt(x, z), row: idx, yaw: rng.next() * Math.PI * 2, size: rng.range(0.85, 1.12), vari: rng.gauss() * 0.06,
          plantedAt: -1, boost: 0, harvested: false, post: 'none', tint: [rng.range(0.92, 1.06), rng.range(0.95, 1.05), rng.range(0.9, 1.02)],
          key: `${rk}:${jj}`,
        };
        row.plants.push(p);
      }
      if (row.plants.length >= 3) {
        if (row.dir < 0) row.plants.reverse();
        for (const p of row.plants) this.plants.push(p);
        this.rows.push(row);
        idx++;
      }
    }
  }

  /**
   * Expansão: adota a geometria do lote maior `n` (mesmo centro, orientação e contorno) mantendo o
   * estado das plantas, da terra lavrada e das fileiras já existentes. Fileiras novas entram como
   * `fresh` quando o ciclo já passou do plantio (são preparadas e plantadas aos poucos).
   */
  adopt(n: Field) {
    const old = new Map<string, Plant>();
    for (const p of this.plants) old.set(p.key, p);
    const oldRows = new Map<number, Row>();
    for (const r of this.rows) oldRows.set(Math.round(r.u * 1000), r);
    // terra lavrada (coordenadas de mundo)
    const tilled = new Float32Array(n.w * n.h);
    for (let j = 0; j < n.h; j++)
      for (let i = 0; i < n.w; i++) {
        const oi = n.x0 + i - this.x0, oj = n.z0 + j - this.z0;
        if (oi >= 0 && oj >= 0 && oi < this.w && oj < this.h) tilled[j * n.w + i] = this.tilled[oj * this.w + oi];
      }
    const late = this.stage !== 'preparo' && this.stage !== 'plantio';
    for (const p of n.plants) {
      const o = old.get(p.key);
      if (o) {
        p.plantedAt = o.plantedAt;
        p.boost = o.boost;
        p.harvested = o.harvested;
        p.post = o.post;
      } else if (late) p.fresh = true;
    }
    for (const r of n.rows) {
      const o = oldRows.get(Math.round(r.u * 1000));
      r.tilled = !!o && o.tilled && r.plants.every((p) => old.has(p.key));
    }
    this.level = n.level;
    this.R = n.R;
    this.r = n.r;
    this.x0 = n.x0;
    this.z0 = n.z0;
    this.w = n.w;
    this.h = n.h;
    this.mask = n.mask;
    this.u = n.u;
    this.tilled = tilled;
    this.cut = n.cut;
    this.rows = n.rows;
    this.plants = n.plants;
    this.area = n.area;
    this.idealArea = n.idealArea;
  }

  /** crescimento da planta (0..1, ≥1 = madura) */
  growth(p: Plant, now: number, growTime: number) {
    if (p.plantedAt < 0) return -1;
    return (now - p.plantedAt) / growTime + p.vari + p.boost;
  }

  /** a terra no ponto já foi lavrada? */
  tilledAt(x: number, z: number) {
    const i = Math.round(x - this.x0), j = Math.round(z - this.z0);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return 0;
    return this.tilled[j * this.w + i];
  }
  /** plantas da expansão ainda por preparar/plantar */
  get freshPlants() {
    return this.plants.filter((p) => p.fresh);
  }

  /** contorno aproximado (para a pré-visualização) — células com máscara > 0 */
  cells() {
    const out: { x: number; z: number; m: number }[] = [];
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const m = this.mask[j * this.w + i];
      if (m > 0.02) out.push({ x: this.x0 + i, z: this.z0 + j, m });
    }
    return out;
  }
}
