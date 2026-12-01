import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import { Simplex2 } from '../utils/noise';
import { smoothstep } from '../utils/math';
import { RNG } from '../utils/random';
import { CropSpec } from './CropTypes';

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
  stage: FieldStage = 'preparo';
  stageTime = 0;
  readonly x0: number;
  readonly z0: number;
  readonly w: number;
  readonly h: number;
  readonly mask: Float32Array;
  readonly u: Float32Array;
  readonly tilled: Float32Array;
  readonly rows: Row[] = [];
  readonly plants: Plant[] = [];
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
    readonly R = 14,
    readonly r = 9,
  ) {
    const W = world;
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
    let ideal = 0, good = 0, slopeSum = 0, blocked = 0;
    const bad: Record<string, number> = {};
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
        const wob = nF.fbm(x / 9 + this.id, z / 9, 2) * 0.7 + nF.fbm(x / 3, z / 3, 2) * 0.25;
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - cr + wob;
        let m = 1 - smoothstep(-0.9, 0.5, sd);
        const k = j * this.w + i;
        // fileiras retas e paralelas ao lado maior (ao longo das curvas de nível)
        this.u[k] = px * this.d.x + pz * this.d.y;
        if (m <= 0) continue;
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
        else if (W.reserved.sample(x, z) > 0.1) why = 'área reservada';
        else if (others.some((f) => f.maskAt(x, z) > 0.05)) why = 'outro campo';
        if (why) {
          bad[why] = (bad[why] ?? 0) + 1;
          m = 0;
        } else if (m > 0.5) {
          good++;
          slopeSum += slope;
        }
        this.mask[k] = m;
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
    if (blocked > 6) {
      this.valid = false;
      this.reasons.push('árvores ou rochas no local');
    }
    if (meanSlope > 0.22) {
      this.valid = false;
      this.reasons.push('terreno inclinado demais');
    }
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

  private layoutRows() {
    const rng = new RNG(this.id * 977 + 13);
    let umin = 1e9, umax = -1e9;
    for (let k = 0; k < this.mask.length; k++) if (this.mask[k] > 0.5) {
      umin = Math.min(umin, this.u[k]);
      umax = Math.max(umax, this.u[k]);
    }
    const sp = this.crop.rowSpacing;
    let idx = 0;
    for (let uu = umin + sp * 0.5; uu < umax; uu += sp) {
      const row: Row = { idx, u: uu, plants: [], claimed: null, tilled: false, dir: idx % 2 ? -1 : 1 };
      for (let t = -this.R; t <= this.R; t += this.crop.plantSpacing) {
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
        const jt = rng.gauss() * 0.05;
        const x = bx + this.d.x * sv + this.e.x * jt, z = bz + this.d.y * sv + this.e.y * jt;
        if (this.maskAt(x, z) < 0.6) continue;
        // pequenas imperfeições: falhas na fileira
        if (rng.next() < 0.04) continue;
        const p: Plant = {
          x, z, y: this.world.heightAt(x, z), row: idx, yaw: rng.next() * Math.PI * 2, size: rng.range(0.85, 1.12), vari: rng.gauss() * 0.06,
          plantedAt: -1, boost: 0, harvested: false, post: 'none', tint: [rng.range(0.92, 1.06), rng.range(0.95, 1.05), rng.range(0.9, 1.02)],
        };
        row.plants.push(p);
        this.plants.push(p);
      }
      if (row.plants.length >= 3) {
        if (row.dir < 0) row.plants.reverse();
        this.rows.push(row);
        idx++;
      }
    }
  }

  /** crescimento da planta (0..1, ≥1 = madura) */
  growth(p: Plant, now: number, growTime: number) {
    if (p.plantedAt < 0) return -1;
    return (now - p.plantedAt) / growTime + p.vari + p.boost;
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
