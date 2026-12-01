/** Retângulo em coordenadas de mundo (metros). */
export interface Bounds {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/**
 * Grade escalar regular sobre um retângulo do mundo, com amostragem bilinear.
 * Base para altura, máscaras e grades de navegação.
 */
export class ScalarGrid {
  readonly data: Float32Array;
  /** amostras por eixo */
  readonly sizeX: number;
  readonly sizeZ: number;
  readonly x0: number;
  readonly z0: number;
  constructor(
    readonly bounds: Bounds,
    readonly resolution: number,
  ) {
    this.x0 = bounds.x0;
    this.z0 = bounds.z0;
    this.sizeX = Math.round((bounds.x1 - bounds.x0) * resolution) + 1;
    this.sizeZ = Math.round((bounds.z1 - bounds.z0) * resolution) + 1;
    this.data = new Float32Array(this.sizeX * this.sizeZ);
  }
  /** Coordenada de mundo da amostra i (eixo X). */
  coordX(i: number): number {
    return i / this.resolution + this.x0;
  }
  coordZ(j: number): number {
    return j / this.resolution + this.z0;
  }
  index(ix: number, iz: number): number {
    return iz * this.sizeX + ix;
  }
  getCell(ix: number, iz: number): number {
    const sx = this.sizeX - 1, sz = this.sizeZ - 1;
    ix = ix < 0 ? 0 : ix > sx ? sx : ix;
    iz = iz < 0 ? 0 : iz > sz ? sz : iz;
    return this.data[iz * this.sizeX + ix];
  }
  sample(x: number, z: number): number {
    const fx = (x - this.x0) * this.resolution;
    const fz = (z - this.z0) * this.resolution;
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
    for (let iz = 0; iz < this.sizeZ; iz++) {
      const z = this.coordZ(iz);
      for (let ix = 0; ix < this.sizeX; ix++) this.data[iz * this.sizeX + ix] = fn(this.coordX(ix), z);
    }
  }
}
