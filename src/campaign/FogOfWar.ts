import * as THREE from 'three';
import { IN_FALCON } from '../world/Region';
import { MAP } from '../world/MapConfig';
import { globalUniforms } from '../render/GlobalUniforms';

/**
 * Neblina de guerra (campanha e jogo livre), no estilo dos RTS clássicos. Grade de 4 m sobre
 * `MAP.bounds`, dois bytes por célula: R = explorado (permanente), G = visão atual das unidades,
 * navios e edifícios do reino. Num jogo novo só um círculo em volta do Porto é conhecido; o resto é
 * preto opaco no 3D (todos os materiais de `patchMaterial` e o terreno escurecem pela textura
 * `uFow`), no minimapa e no mapa grande. O que já foi explorado nunca volta a ficar preto, mas fora
 * da visão atual fica escurecido e dessaturado (e unidades estrangeiras somem). Só o canal R é
 * gravado no salvamento (RLE em base64).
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
  /** raio (m) conhecido em volta do Porto num jogo novo */
  start: 90,
  /** quanto a visão atual se apaga a cada marcação (0..255) depois que as unidades saem */
  fade: 90,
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
  /** muda só quando a área explorada cresce (enquadramento do mapa grande) */
  exVersion = 0;
  private exDirty = false;
  private t = 0;
  private dirty = false;

  constructor() {
    const b = MAP.bounds;
    this.w = Math.round((b.x1 - b.x0) / FOW.cell);
    this.h = Math.round((b.z1 - b.z0) / FOW.cell);
    this.data = new Uint8Array(this.w * this.h * 2);
    this.tex = new THREE.DataTexture(this.data, this.w, this.h, THREE.RGFormat, THREE.UnsignedByteType);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;
  }

  /** liga a neblina; `fresh` = jogo novo (tudo desconhecido: quem chama revela o começo com `reveal`) */
  enable(fresh: boolean) {
    this.active = true;
    if (fresh) this.data.fill(0);
    const b = MAP.bounds;
    globalUniforms.uFow.value = this.tex;
    globalUniforms.uFowB.value.set(b.x0, b.z0, 1 / (b.x1 - b.x0), 1 / (b.z1 - b.z0));
    // Reino do Falcão (2): fora do mapa é mar aberto, sempre à vista
    globalUniforms.uFowOn.value = IN_FALCON ? 2 : 1;
    this.touch();
  }
  disable() {
    this.active = false;
    globalUniforms.uFowOn.value = 0;
  }

  /** descobre um círculo (borda suave) e o põe na visão atual; nunca escurece o que já foi explorado */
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
        const p = (j * this.w + i) * 2;
        if (v > this.data[p]) {
          this.data[p] = v;
          this.exDirty = true;
          ch = true;
        }
        if (v > this.data[p + 1]) {
          this.data[p + 1] = v;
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
    return this.data[(j * this.w + i) * 2] / 255;
  }

  update(dt: number, sources: () => FowSource[]) {
    if (!this.active) return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = FOW.step;
    this.sight = sources();
    // a visão atual se apaga aos poucos onde não há mais ninguém (o explorado fica)
    const d = this.data, F = FOW.fade;
    for (let p = 1; p < d.length; p += 2)
      if (d[p]) {
        d[p] = d[p] > F ? d[p] - F : 0;
        this.dirty = true;
      }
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
    if (this.exDirty) {
      this.exDirty = false;
      this.exVersion++;
    }
  }

  /** fração descoberta do mapa (testes) */
  coverage() {
    let n = 0;
    for (let p = 0; p < this.data.length; p += 2) if (this.data[p] >= 128) n++;
    return n / (this.data.length / 2);
  }

  /** RLE (valor, repetições ≤ 255) em base64 */
  serialize(): string {
    const out: number[] = [];
    const d = this.explored();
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
    // largura da grade no prefixo: o mapa cresceu a leste (Mar do Falcão) — salvamentos antigos
    // (sem prefixo) têm a largura da borda antiga
    return 'w' + this.w + ':' + btoa(s);
  }
  load(s: string) {
    let w = Math.round((MAP.legacyX1 - MAP.bounds.x0) / FOW.cell);
    const m = /^w(\d+):/.exec(s);
    if (m) {
      w = +m[1];
      s = s.slice(m[0].length);
    }
    const bin = atob(s);
    const N = this.w * this.h, d = this.data;
    d.fill(0);
    let p = 0;
    const M = w * this.h;
    for (let i = 0; i + 1 < bin.length && p < M; i += 2) {
      const v = bin.charCodeAt(i), n = bin.charCodeAt(i + 1);
      for (const e = Math.min(M, p + n); p < e; p++) {
        const x = p % w, y = (p - x) / w;
        if (x < this.w) d[(y * this.w + x) * 2] = v;
      }
    }
    void N;
    this.exDirty = true;
    this.touch();
  }
  /** canal explorado (1 byte por célula) */
  explored() {
    const N = this.w * this.h, o = new Uint8Array(N);
    for (let p = 0; p < N; p++) o[p] = this.data[p * 2];
    return o;
  }
  /** 0..255 da célula (i, j): explorado e visão atual */
  cell(p: number) {
    return { ex: this.data[p * 2], vis: this.data[p * 2 + 1] };
  }
}
