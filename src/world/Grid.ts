/** Grade escalar regular sobre o mundo, com amostragem bilinear. Base para altura, máscaras e futuras grades de navegação. */
export class ScalarGrid {
  readonly data: Float32Array;
  readonly size: number; // amostras por lado
  constructor(
    readonly half: number,
    readonly resolution: number,
  ) {
    this.size = Math.round(half * 2 * resolution) + 1;
    this.data = new Float32Array(this.size * this.size);
  }
  /** Coordenada de mundo da amostra i. */
  coord(i: number): number {
    return i / this.resolution - this.half;
  }
  index(ix: number, iz: number): number {
    return iz * this.size + ix;
  }
  getCell(ix: number, iz: number): number {
    const s = this.size - 1;
    ix = ix < 0 ? 0 : ix > s ? s : ix;
    iz = iz < 0 ? 0 : iz > s ? s : iz;
    return this.data[iz * this.size + ix];
  }
  sample(x: number, z: number): number {
    const fx = (x + this.half) * this.resolution;
    const fz = (z + this.half) * this.resolution;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const a = this.getCell(ix, iz);
    const b = this.getCell(ix + 1, iz);
    const c = this.getCell(ix, iz + 1);
    const d = this.getCell(ix + 1, iz + 1);
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }
  fill(fn: (x: number, z: number) => number) {
    for (let iz = 0; iz < this.size; iz++) {
      const z = this.coord(iz);
      for (let ix = 0; ix < this.size; ix++) this.data[iz * this.size + ix] = fn(this.coord(ix), z);
    }
  }
}
