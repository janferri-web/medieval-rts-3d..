import * as THREE from 'three';

/** Índices das células do atlas de folhagem (ver scripts/textures/foliage.ts). */
export const CELL = {
  spruceWhite: 0,
  spruceBlack: 1,
  birch: 2,
  aspen: 3,
  grassTall: 4,
  grassSeed: 5,
  fireweed: 6,
  wildflowers: 7,
  fern: 8,
  shrub: 9,
  reeds: 10,
  deadTwig: 11,
  lupine: 12,
  bunchberry: 13,
  spruceYoung: 14,
  birchB: 15,
} as const;

const PAD = 7 / 2048;
export function cellRect(cell: number): [number, number, number, number] {
  const col = cell % 4;
  const row = Math.floor(cell / 4);
  // texturas carregadas com flipY: v=1 é o topo da imagem
  const u0 = col / 4 + PAD;
  const u1 = (col + 1) / 4 - PAD;
  const v1 = 1 - row / 4 - PAD;
  const v0 = 1 - (row + 1) / 4 + PAD;
  return [u0, v0, u1, v1];
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/**
 * Acumulador de geometria com atributos: position, normal, uv, color (AO/tonalidade)
 * e aWind (x: flexibilidade em metros, y: fase local).
 */
export class GeometryBuilder {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  wind: number[] = [];
  idx: number[] = [];

  get vertexCount() {
    return this.pos.length / 3;
  }

  vertex(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, color: [number, number, number], bend: number, phase: number): number {
    this.pos.push(p.x, p.y, p.z);
    this.nrm.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(color[0], color[1], color[2]);
    this.wind.push(bend, phase);
    return this.vertexCount - 1;
  }

  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  /**
   * Card (quad subdividido) com atlas. base: ponto da base; axis: eixo do comprimento (não normalizado = comprimento);
   * side: eixo da largura (normalizado). `rows` subdivisões ao longo do comprimento com curvatura `droop` (m).
   */
  card(opts: {
    base: THREE.Vector3;
    axis: THREE.Vector3;
    side: THREE.Vector3;
    width: number;
    cell: number;
    rows?: number;
    droop?: number;
    normal: (p: THREE.Vector3, cardN: THREE.Vector3) => THREE.Vector3;
    color: (p: THREE.Vector3) => [number, number, number];
    bend: (p: THREE.Vector3) => number;
    phase?: number;
    /** retângulo UV explícito [u na borda s=0, v na base, u na borda s=1, v na ponta] (outros atlas) */
    rect?: [number, number, number, number];
  }) {
    const rows = opts.rows ?? 2;
    const [u0, v0, u1, v1] = opts.rect ?? cellRect(opts.cell);
    const cardN = _c.crossVectors(opts.side, opts.axis).normalize().clone();
    if (cardN.y < 0) cardN.negate();
    const start = this.vertexCount;
    const p = new THREE.Vector3();
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const droop = (opts.droop ?? 0) * t * t;
      for (let s = 0; s <= 1; s++) {
        const k = s - 0.5;
        p.copy(opts.base)
          .addScaledVector(opts.axis, t)
          .addScaledVector(opts.side, k * opts.width);
        p.y -= droop;
        const n = opts.normal(p, cardN);
        this.vertex(p, n, s ? u1 : u0, v0 + (v1 - v0) * t, opts.color(p), opts.bend(p), opts.phase ?? 0);
      }
    }
    for (let r = 0; r < rows; r++) {
      const a = start + r * 2;
      this.tri(a, a + 1, a + 2);
      this.tri(a + 1, a + 3, a + 2);
    }
  }

  /**
   * Tubo ao longo de um caminho (troncos, galhos, toras). uRange: faixa horizontal do atlas de casca;
   * vScale: metros por repetição vertical da textura.
   */
  tube(opts: {
    path: THREE.Vector3[];
    radii: number[];
    sides: number;
    uRange: [number, number];
    vScale: number;
    color: (p: THREE.Vector3, t: number) => [number, number, number];
    bend: (p: THREE.Vector3) => number;
    phase?: number;
    capEnd?: boolean;
  }) {
    const { path, radii, sides } = opts;
    const start = this.vertexCount;
    let vAcc = 0;
    let prevSide = new THREE.Vector3(1, 0, 0);
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < path.length; i++) {
      const tangent =
        i === 0
          ? _a.subVectors(path[1], path[0])
          : i === path.length - 1
            ? _a.subVectors(path[i], path[i - 1])
            : _a.subVectors(path[i + 1], path[i - 1]);
      tangent.normalize();
      // transporte paralelo do referencial
      const side = _b.copy(prevSide).addScaledVector(tangent, -prevSide.dot(tangent));
      if (side.lengthSq() < 1e-6) side.set(0, 0, 1).cross(tangent);
      side.normalize();
      prevSide = side.clone();
      const other = new THREE.Vector3().crossVectors(tangent, side).normalize();
      if (i > 0) vAcc += path[i].distanceTo(path[i - 1]) / opts.vScale;
      const t = i / (path.length - 1);
      for (let s = 0; s <= sides; s++) {
        const ang = (s / sides) * Math.PI * 2;
        n.copy(side).multiplyScalar(Math.cos(ang)).addScaledVector(other, Math.sin(ang));
        p.copy(path[i]).addScaledVector(n, radii[i]);
        const u = opts.uRange[0] + (opts.uRange[1] - opts.uRange[0]) * (s / sides);
        this.vertex(p, n, u, vAcc, opts.color(p, t), opts.bend(p), opts.phase ?? 0);
      }
    }
    const ring = sides + 1;
    for (let i = 0; i < path.length - 1; i++)
      for (let s = 0; s < sides; s++) {
        const a = start + i * ring + s;
        const b = a + ring;
        this.tri(a, b, a + 1);
        this.tri(a + 1, b, b + 1);
      }
    if (opts.capEnd) {
      // tampa simples (toras cortadas/quebradas)
      for (const end of [0, path.length - 1]) {
        const center = path[end];
        const dir = end === 0 ? _a.subVectors(path[0], path[1]).normalize() : _a.subVectors(path[end], path[end - 1]).normalize();
        const c = this.vertex(center, dir, (opts.uRange[0] + opts.uRange[1]) / 2, vAcc * 0.5, opts.color(center, end ? 1 : 0), opts.bend(center), opts.phase ?? 0);
        const ringStart = start + end * ring;
        for (let s = 0; s < sides; s++) {
          if (end === 0) this.tri(c, ringStart + s + 1, ringStart + s);
          else this.tri(c, ringStart + s, ringStart + s + 1);
        }
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aWind', new THREE.Float32BufferAttribute(this.wind, 2));
    g.setIndex(this.vertexCount > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
