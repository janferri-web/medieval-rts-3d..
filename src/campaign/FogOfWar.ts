import * as THREE from 'three';
import { MAP } from '../world/MapConfig';
import { globalUniforms } from '../render/GlobalUniforms';

/**
 * Neblina negra da campanha (exploração permanente). Grade de 4 m sobre `MAP.bounds`, um byte por
 * célula (0 = desconhecido, 255 = descoberto). Só a margem sul do lago (aldeia, floresta, Andes) é
 * conhecida num jogo novo; o resto é preto opaco no 3D (todos os materiais de `patchMaterial` e o
 * terreno escurecem pela textura `uFow`), no minimapa e no mapa grande. O que foi visto nunca
 * volta a ficar preto: a máscara é gravada no salvamento (RLE em base64).
 *
 * Independente do streaming: a neblina só escurece; carregar/descarregar setores segue igual.
 */
export const FOW = {
  cell: 4,
  /** borda norte da região conhecida no início (z): a margem sul do lago */
  knownZ: -128,
  /** a oeste de westX (Andes) a borda conhecida sobe até westZ */
  westX: -150,
  westZ: -250,
  /** largura (m) da transição suave nas bordas */
  soft: 10,
  /** raio de visão (m) */
  sight: { worker: 22, soldier: 30, cavalry: 36, hero: 34, ship: 46, building: 28 },
  /** intervalo (s) entre as marcações */
  step: 0.35,
};

export interface FowSource {
  x: number;
  z: number;
  r: number;
}

export class FogOfWar {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  readonly tex: THREE.DataTexture;
  active = false;
  /** muda a cada alteração da máscara (minimapa refaz a camada) */
  version = 0;
  private t = 0;
  private dirty = false;

  constructor() {
    const b = MAP.bounds;
    this.w = Math.round((b.x1 - b.x0) / FOW.cell);
    this.h = Math.round((b.z1 - b.z0) / FOW.cell);
    this.data = new Uint8Array(this.w * this.h);
    this.tex = new THREE.DataTexture(this.data, this.w, this.h, THREE.RedFormat, THREE.UnsignedByteType);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;
  }

  /** liga a neblina; `fresh` = jogo novo (só a margem sul conhecida) */
  enable(fresh: boolean) {
    this.active = true;
    if (fresh) this.initKnown();
    const b = MAP.bounds;
    globalUniforms.uFow.value = this.tex;
    globalUniforms.uFowB.value.set(b.x0, b.z0, 1 / (b.x1 - b.x0), 1 / (b.z1 - b.z0));
    globalUniforms.uFowOn.value = 1;
    this.touch();
  }
  disable() {
    this.active = false;
    globalUniforms.uFowOn.value = 0;
  }

  private initKnown() {
    const b = MAP.bounds, C = FOW.cell;
    for (let j = 0; j < this.h; j++) {
      const z = b.z0 + (j + 0.5) * C;
      for (let i = 0; i < this.w; i++) {
        const x = b.x0 + (i + 0.5) * C;
        // borda ondulada (sem linha reta): duas senoides baixas
        // a oeste da floresta (Andes, do nosso lado do lago) a região conhecida vai mais ao norte
        const west = Math.min(1, Math.max(0, (FOW.westX - x) / 60));
        const edge = FOW.knownZ + (FOW.westZ - FOW.knownZ) * west * west * (3 - 2 * west) + 9 * Math.sin(x * 0.021 + 1.3) + 5 * Math.sin(x * 0.057 + 0.4);
        const k = Math.min(1, Math.max(0, (z - edge) / FOW.soft + 0.5));
        this.data[j * this.w + i] = Math.round(k * 255);
      }
    }
  }

  /** descobre um círculo (borda suave); nunca escurece o que já foi visto */
  reveal(x: number, z: number, r: number) {
    const b = MAP.bounds, C = FOW.cell, s = FOW.soft;
    const i0 = Math.max(0, Math.floor((x - r - b.x0) / C)), i1 = Math.min(this.w - 1, Math.ceil((x + r - b.x0) / C));
    const j0 = Math.max(0, Math.floor((z - r - b.z0) / C)), j1 = Math.min(this.h - 1, Math.ceil((z + r - b.z0) / C));
    let ch = false;
    for (let j = j0; j <= j1; j++) {
      const cz = b.z0 + (j + 0.5) * C - z;
      for (let i = i0; i <= i1; i++) {
        const cx = b.x0 + (i + 0.5) * C - x;
        const d = Math.hypot(cx, cz);
        if (d >= r) continue;
        const v = Math.round(Math.min(1, (r - d) / s) * 255);
        const p = j * this.w + i;
        if (v > this.data[p]) {
          this.data[p] = v;
          ch = true;
        }
      }
    }
    if (ch) this.dirty = true;
  }

  /** 0..1: quanto o ponto já foi descoberto */
  known(x: number, z: number) {
    if (!this.active) return 1;
    const b = MAP.bounds, C = FOW.cell;
    const i = Math.floor((x - b.x0) / C), j = Math.floor((z - b.z0) / C);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return 0;
    return this.data[j * this.w + i] / 255;
  }

  update(dt: number, sources: () => FowSource[]) {
    if (!this.active) return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = FOW.step;
    this.sight = sources();
    for (const s of this.sight) this.reveal(s.x, s.z, s.r);
    if (this.dirty) this.touch();
  }

  /** visão atual (não a exploração gravada): unidades hostis só aparecem dentro dela */
  sight: FowSource[] = [];
  seesNow(x: number, z: number) {
    if (!this.active) return true;
    for (const s of this.sight) if ((s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) < s.r * s.r) return true;
    return false;
  }

  private touch() {
    this.dirty = false;
    this.tex.needsUpdate = true;
    this.version++;
  }

  /** fração descoberta do mapa (testes) */
  coverage() {
    let n = 0;
    for (let p = 0; p < this.data.length; p++) if (this.data[p] >= 128) n++;
    return n / this.data.length;
  }

  /** RLE (valor, repetições ≤ 255) em base64 */
  serialize(): string {
    const out: number[] = [];
    const d = this.data;
    for (let p = 0; p < d.length; ) {
      const v = d[p];
      let n = 1;
      while (p + n < d.length && d[p + n] === v && n < 255) n++;
      out.push(v, n);
      p += n;
    }
    let s = '';
    const u = Uint8Array.from(out);
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  load(s: string) {
    const bin = atob(s);
    let p = 0;
    for (let i = 0; i + 1 < bin.length && p < this.data.length; i += 2) {
      const v = bin.charCodeAt(i), n = bin.charCodeAt(i + 1);
      this.data.fill(v, p, Math.min(this.data.length, p + n));
      p += n;
    }
    this.touch();
  }
}
