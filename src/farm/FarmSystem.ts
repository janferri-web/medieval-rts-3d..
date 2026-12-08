import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import type { TerrainSystem } from '../render/Terrain';
import type { VegetationSystem } from '../vegetation/VegetationSystem';
import type { GameTextures } from '../core/Assets';
import type { QualitySettings } from '../core/Quality';
import { createGroundCoverMaterials } from '../render/Materials';
import { BALANCE } from '../config/balance';
import { CROPS, CROP_IDS, CropId, stageOf } from './CropTypes';
import { cropGeometry } from './CropModels';
import { Field, Plant, Row } from './Field';
import { fertility, fertilityColor } from './Fertility';
import { lumpGeometry } from '../units/Equipment';
import { patchMaterial } from '../render/Materials';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
/** espiga do painço (cinza-palha a castanho) e panícula do sorgo (castanho-avermelhado a ocre) */
const MILLET_HEAD: [number, number, number][] = [[1.0, 0.96, 0.86], [0.92, 0.86, 0.74], [1.05, 1.0, 0.9]];
const SORGHUM_HEAD: [number, number, number][] = [[1.0, 0.92, 0.88], [1.1, 0.9, 0.72], [0.9, 0.82, 0.8]];
const PANICLE: [number, number, number][] = [
  [0.95, 0.32, 0.26], // vermelha
  [1.0, 0.58, 0.22], // laranja
  [0.62, 0.3, 0.55], // roxa
  [1.0, 0.86, 0.42], // amarela
  [0.9, 0.72, 0.6], // creme
];

type ModelKey = 0 | 1 | 2 | 3 | 4 | 'stubble' | 'panicle';

/**
 * Sistema agrícola: campos, crescimento (acelerado e configurável em BALANCE.farm.growthScale),
 * renderização instanciada por cultura/estágio, pintura progressiva da terra lavrada na textura de
 * campos do terreno (envio parcial à GPU) e remoção da vegetação natural onde a enxada passa.
 */
export class FarmSystem {
  readonly group = new THREE.Group();
  readonly fields: Field[] = [];
  /** relógio da lavoura (s de jogo, respeita pausa/câmera lenta) */
  now = 100000;
  private meshes = new Map<string, THREE.InstancedMesh>();
  private geos = new Map<string, THREE.BufferGeometry>();
  private mat: THREE.Material;
  private depth: THREE.Material;
  /** folhagem do País do Vento (painço, sorgo) */
  private windMat: THREE.Material;
  private windDepth: THREE.Material;
  private rebuildT = 0;
  private dirty: { x0: number; z0: number; x1: number; z1: number } | null = null;
  private uploadT = 0;
  private canopyT = 0;
  private canopyI = 0;
  private scanT = 0;
  private preview: THREE.Mesh;
  previewField: Field | null = null;
  private frustum = new THREE.Frustum();

  constructor(
    readonly world: WorldMap,
    readonly nav: NavGrid,
    readonly terrain: TerrainSystem,
    readonly veg: VegetationSystem,
    tex: GameTextures,
    q: QualitySettings,
    private renderer: THREE.WebGLRenderer,
  ) {
    this.group.name = 'lavouras';
    const m = createGroundCoverMaterials(tex, q, [190, 250], tex.andes);
    this.mat = m.mat;
    this.depth = m.depth;
    const wm = createGroundCoverMaterials(tex, q, [190, 250], tex.wind);
    this.windMat = wm.mat;
    this.windDepth = wm.depth;
    const pm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.preview = new THREE.Mesh(new THREE.BufferGeometry(), pm);
    this.preview.renderOrder = 6;
    this.preview.visible = false;
    this.preview.frustumCulled = false;
    this.group.add(this.preview);
  }

  private mesh(crop: CropId, key: ModelKey): THREE.InstancedMesh {
    const name = `${crop}.${key}`;
    let im = this.meshes.get(name);
    if (!im) {
      let g = this.geos.get(name);
      if (!g) this.geos.set(name, (g = cropGeometry(crop, key, crop.length * 31 + (typeof key === 'number' ? key : key.length) * 7)));
      const wind = crop === 'millet' || crop === 'sorghum';
      im = new THREE.InstancedMesh(g, wind ? this.windMat : this.mat, 512);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(512 * 3), 3);
      im.customDepthMaterial = wind ? this.windDepth : this.depth;
      im.castShadow = key !== 0 && key !== 'stubble';
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      im.name = `farm.${name}`;
      this.meshes.set(name, im);
      this.group.add(im);
    }
    return im;
  }

  // ------------------------------------------------------------------ campos
  /** Pré-visualização discreta do campo (verde = válido, vermelho = inválido, com o motivo). */
  showPreview(crop: CropId, x: number, z: number): Field {
    const f = new Field(CROPS[crop], x, z, this.world, this.nav, this.fields);
    this.previewField = f;
    const c = f.valid ? [0.55, 0.85, 0.35] : [0.95, 0.35, 0.25];
    this.previewMesh(f.cells().map((cell) => ({ ...cell, c })));
    return f;
  }

  /**
   * Pré-visualização da expansão: só a faixa nova do lote, colorida pela fertilidade do solo
   * (verde = fértil, amarelo = médio, vermelho = pobre); células recortadas por obstáculos,
   * água, encosta ou caminho aparecem em vermelho-escuro.
   */
  previewExpand(f: Field): Field {
    const n = new Field(f.crop, f.cx, f.cz, this.world, this.nav, this.fields.filter((o) => o !== f), f.level + 1, f.shapeSeed);
    this.previewField = n;
    n.baseFertility = this.meanFertility(n);
    const cells: { x: number; z: number; m: number; c: number[] }[] = [];
    const col = new THREE.Color();
    for (let j = 0; j < n.h; j++)
      for (let i = 0; i < n.w; i++) {
        const k = j * n.w + i, x = n.x0 + i, z = n.z0 + j;
        const inOld = f.maskAt(x, z) > 0.3;
        if (n.cut[k] && !inOld) {
          cells.push({ x, z, m: 1, c: [0.55, 0.12, 0.08] });
          continue;
        }
        const m = n.mask[k];
        if (m <= 0.02) continue;
        if (inOld) {
          cells.push({ x, z, m: m * 0.35, c: [0.9, 0.85, 0.6] });
          continue;
        }
        fertilityColor(fertility(this.world, f.crop.id, x, z), col);
        cells.push({ x, z, m, c: n.valid ? [col.r, col.g, col.b] : [0.95, 0.35, 0.25] });
      }
    this.previewMesh(cells);
    return n;
  }

  private previewMesh(cells: { x: number; z: number; m: number; c: number[] }[]) {
    const pos: number[] = [], col: number[] = [];
    for (const cell of cells) {
      const c = cell.c;
      const y = (a: number, b: number) => this.world.heightAt(a, b) + 0.06;
      const x0 = cell.x - 0.5, x1 = cell.x + 0.5, z0 = cell.z - 0.5, z1 = cell.z + 0.5;
      const k = Math.min(1, cell.m * 1.4);
      pos.push(x0, y(x0, z0), z0, x0, y(x0, z1), z1, x1, y(x1, z0), z0, x1, y(x1, z0), z0, x0, y(x0, z1), z1, x1, y(x1, z1), z1);
      for (let i = 0; i < 6; i++) col.push(c[0] * k, c[1] * k, c[2] * k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.preview.geometry.dispose();
    this.preview.geometry = g;
    this.preview.visible = true;
  }
  hidePreview() {
    this.preview.visible = false;
    this.previewField = null;
  }

  /** Cria um campo (se válido) e grava a coordenada das fileiras na textura de campos. */
  createField(crop: CropId, x: number, z: number): Field | null {
    const f = new Field(CROPS[crop], x, z, this.world, this.nav, this.fields);
    if (!f.valid) return null;
    f.baseFertility = this.meanFertility(f);
    this.fields.push(f);
    this.hidePreview();
    this.writeField(f, false);
    return f;
  }

  /** fertilidade natural média sob as plantas do lote */
  meanFertility(f: Field) {
    let s = 0;
    for (const p of f.plants) s += fertility(this.world, f.crop.id, p.x, p.z);
    return f.plants.length ? s / f.plants.length : fertility(this.world, f.crop.id, f.cx, f.cz);
  }

  /**
   * Expande o campo para o lote `n` (de previewExpand): mesma forma, maior. A fertilidade passa a
   * considerar toda a superfície cultivada; a faixa nova é preparada e plantada pelos trabalhadores.
   */
  expandField(f: Field, n: Field) {
    if (!n.valid || n.level !== f.level + 1) return false;
    f.adopt(n);
    f.baseFertility = n.baseFertility;
    for (const r of f.rows) r.claimed = null;
    this.writeField(f, false);
    this.hidePreview();
    this.rebuildT = 0;
    return true;
  }

  /**
   * Produção estimada (alimento por hora de jogo) com `workers` trabalhadores: rendimento de um ciclo
   * (plantas × rendimento × fertilidade × pesquisas) sobre o tempo do ciclo (crescimento + pousio +
   * trabalho, que diminui com mais gente até a capacidade do campo).
   */
  productivity(f: Field, workers: number, yieldMul: number) {
    const w = Math.min(workers, f.maxWorkers);
    if (w <= 0 || !f.plants.length) return 0;
    const F = BALANCE.farm;
    const perCycle = f.plants.length * f.crop.yieldPerPlant * yieldMul * (f.crop.harvest === 'dig' ? 0.7 * 4 : 1);
    const cycle = f.crop.growTime * F.growthScale + F.fallowTime + (f.plants.length * F.laborPerPlant) / w;
    return (perCycle / cycle) * BALANCE.kingdom.hourSeconds;
  }

  // ------------------------------------------------------------------ esterco espalhado (visível até ser incorporado ao solo)
  private dung: { x: number; y: number; z: number; s: number; r: number; t: number }[] = [];
  private dungMesh: THREE.InstancedMesh | null = null;
  private dungDirty = false;
  /** um punhado de esterco cai no chão em volta de (x, z) */
  scatterManure(x: number, z: number, n = 6, spread = 1.1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      this.dung.push({ x: px, y: this.world.heightAt(px, pz), z: pz, s: 0.6 + Math.random() * 0.7, r: Math.random() * 6, t: 0 });
    }
    if (this.dung.length > 1800) this.dung.splice(0, this.dung.length - 1800);
    this.dungDirty = true;
  }
  private updateDung(dt: number) {
    if (!this.dung.length && !this.dungMesh?.count) return;
    if (!this.dungMesh) {
      const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 1 }), {});
      this.dungMesh = new THREE.InstancedMesh(lumpGeometry(21).scale(0.11, 0.06, 0.11), mat, 1800);
      this.dungMesh.receiveShadow = true;
      this.dungMesh.frustumCulled = false;
      this.dungMesh.name = 'farm.manure';
      this.group.add(this.dungMesh);
    }
    // o esterco se desfaz devagar no solo (≈ 4 min)
    let changed = this.dungDirty;
    for (let i = this.dung.length - 1; i >= 0; i--) {
      const d = this.dung[i];
      const was = d.t;
      d.t += dt / 240;
      if (d.t >= 1) {
        this.dung.splice(i, 1);
        changed = true;
      } else if (Math.floor(was * 8) !== Math.floor(d.t * 8)) changed = true;
    }
    if (!changed) return;
    this.dungDirty = false;
    const im = this.dungMesh;
    this.dung.forEach((d, i) => {
      const k = d.s * (1 - d.t * 0.7);
      _e.set(0, d.r, 0);
      _q.setFromEuler(_e);
      _p.set(d.x, d.y + 0.01, d.z);
      _s.set(k, k * (1 - d.t * 0.5), k);
      _m.compose(_p, _q, _s);
      im.setMatrixAt(i, _m);
    });
    im.count = this.dung.length;
    im.instanceMatrix.needsUpdate = true;
  }
  /** a enxada incorpora o esterco à terra */
  private buryDung(x: number, z: number, r: number) {
    const n = this.dung.length;
    this.dung = this.dung.filter((d) => Math.hypot(d.x - x, d.z - z) > r);
    if (this.dung.length !== n) this.dungDirty = true;
  }

  fieldAt(x: number, z: number): Field | null {
    for (const f of this.fields) if (f.maskAt(x, z) > 0.3) return f;
    return null;
  }

  /** escreve u (fileiras) e o grau de lavra na textura half-float do terreno */
  private writeField(f: Field, tilledOnly: boolean, rx0 = 0, rz0 = 0, rx1 = f.w - 1, rz1 = f.h - 1) {
    const W = this.world, T = this.terrain.fieldData, half = THREE.DataUtils.toHalfFloat;
    const SX = W.sizeX;
    for (let j = rz0; j <= rz1; j++)
      for (let i = rx0; i <= rx1; i++) {
        const k = j * f.w + i;
        const wx = f.x0 + i - W.bounds.x0, wz = f.z0 + j - W.bounds.z0;
        if (wx < 0 || wz < 0 || wx >= SX || wz >= W.sizeZ) continue;
        const ti = (wz * SX + wx) * 4;
        // solo lavrado só onde há fileiras (+ ~0,5 m): sem faixa nua em volta do plantio
        T[ti] = half(Math.min(1, Math.max(0, (f.mask[k] - 0.4) / 0.32)) * f.tilled[k]);
        if (!tilledOnly) T[ti + 1] = half(f.u[k]);
      }
    this.markDirty(f.x0 + rx0, f.z0 + rz0, f.x0 + rx1, f.z0 + rz1);
  }

  private markDirty(x0: number, z0: number, x1: number, z1: number) {
    const d = this.dirty;
    if (!d) this.dirty = { x0, z0, x1, z1 };
    else {
      d.x0 = Math.min(d.x0, x0);
      d.z0 = Math.min(d.z0, z0);
      d.x1 = Math.max(d.x1, x1);
      d.z1 = Math.max(d.z1, z1);
    }
  }

  /**
   * Cobertura de folhagem por célula (cor + fração), lida pelo terreno à distância:
   * plantas pequenas demais para a tela continuam visíveis como manchas sobre as leiras.
   */
  private writeCanopy(fields: Field[] = this.fields) {
    const W = this.world, C = this.terrain.canopyData, SX = W.sizeX;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    const acc = new Float32Array(4);
    for (const f of fields) {
      const cw = f.w, ch = f.h;
      const buf = new Float32Array(cw * ch * 4);
      const T = f.crop.growTime * BALANCE.farm.growthScale;
      for (const p of f.plants) {
        let cov = 0;
        acc.fill(0);
        if (p.plantedAt >= 0 && !p.harvested) {
          const g = f.growth(p, this.now, T);
          const c = canopyColor(f.crop.id, g);
          cov = smooth(0.08, 0.75, g) * CANOPY_COVER[f.crop.id];
          acc[0] = c[0]; acc[1] = c[1]; acc[2] = c[2];
        } else if (p.post === 'stubble') {
          cov = 0.35;
          acc[0] = 0.42; acc[1] = 0.33; acc[2] = 0.15;
        }
        if (cov <= 0) continue;
        const r = 0.9;
        const ci0 = Math.max(0, Math.floor(p.x - r - f.x0)), ci1 = Math.min(cw - 1, Math.ceil(p.x + r - f.x0));
        const cj0 = Math.max(0, Math.floor(p.z - r - f.z0)), cj1 = Math.min(ch - 1, Math.ceil(p.z + r - f.z0));
        for (let j = cj0; j <= cj1; j++)
          for (let i = ci0; i <= ci1; i++) {
            const wgt = Math.max(0, 1 - Math.hypot(f.x0 + i - p.x, f.z0 + j - p.z) / r) * cov;
            const k = (j * cw + i) * 4;
            buf[k] += acc[0] * wgt; buf[k + 1] += acc[1] * wgt; buf[k + 2] += acc[2] * wgt; buf[k + 3] += wgt;
          }
      }
      for (let j = 0; j < ch; j++)
        for (let i = 0; i < cw; i++) {
          const wx = f.x0 + i - W.bounds.x0, wz = f.z0 + j - W.bounds.z0;
          if (wx < 0 || wz < 0 || wx >= SX || wz >= W.sizeZ) continue;
          const k = (j * cw + i) * 4, t = (wz * SX + wx) * 4, a = buf[k + 3];
          // a cobertura acompanha a terra lavrada (sem contornos duros fora do campo)
          const m = Math.min(1, Math.max(0, (f.mask[j * cw + i] - 0.4) / 0.32));
          C[t] = a > 0 ? Math.round(Math.min(1, buf[k] / a) * 255) : 0;
          C[t + 1] = a > 0 ? Math.round(Math.min(1, buf[k + 1] / a) * 255) : 0;
          C[t + 2] = a > 0 ? Math.round(Math.min(1, buf[k + 2] / a) * 255) : 0;
          C[t + 3] = Math.round(Math.min(1, a * 0.9) * m * 255);
        }
      x0 = Math.min(x0, f.x0); z0 = Math.min(z0, f.z0); x1 = Math.max(x1, f.x0 + cw - 1); z1 = Math.max(z1, f.z0 + ch - 1);
    }
    if (x1 < x0) return;
    const bx0 = Math.max(0, x0 - W.bounds.x0), bz0 = Math.max(0, z0 - W.bounds.z0);
    const bx1 = Math.min(SX - 1, x1 - W.bounds.x0), bz1 = Math.min(W.sizeZ - 1, z1 - W.bounds.z0);
    const w = bx1 - bx0 + 1, h = bz1 - bz0 + 1;
    if (w <= 0 || h <= 0) return;
    const sub = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) sub.set(C.subarray(((bz0 + j) * SX + bx0) * 4, ((bz0 + j) * SX + bx0 + w) * 4), j * w * 4);
    const t = new THREE.DataTexture(sub, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.needsUpdate = true;
    try {
      this.renderer.copyTextureToTexture(t, this.terrain.canopyTex, null, new THREE.Vector2(bx0, bz0));
    } catch {
      this.terrain.canopyTex.needsUpdate = true;
    }
    t.dispose();
  }

  /** envia à GPU só o retângulo alterado da textura de campos */
  private upload() {
    const d = this.dirty;
    if (!d) return;
    this.dirty = null;
    const W = this.world;
    const x0 = Math.max(0, d.x0 - W.bounds.x0), z0 = Math.max(0, d.z0 - W.bounds.z0);
    const x1 = Math.min(W.sizeX - 1, d.x1 - W.bounds.x0), z1 = Math.min(W.sizeZ - 1, d.z1 - W.bounds.z0);
    const w = x1 - x0 + 1, h = z1 - z0 + 1;
    if (w <= 0 || h <= 0) return;
    const sub = new Uint16Array(w * h * 4);
    for (let j = 0; j < h; j++) sub.set(this.terrain.fieldData.subarray(((z0 + j) * W.sizeX + x0) * 4, ((z0 + j) * W.sizeX + x0 + w) * 4), j * w * 4);
    const t = new THREE.DataTexture(sub, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.needsUpdate = true;
    try {
      this.renderer.copyTextureToTexture(t, this.terrain.fieldTex, null, new THREE.Vector2(x0, z0));
    } catch {
      this.terrain.fieldsChanged();
    }
    t.dispose();
  }

  /** golpe de enxada: lavra a terra em volta e remove a vegetação natural (tufos, capim) dali */
  tillAt(f: Field, x: number, z: number, radius = 1.05) {
    const i0 = Math.max(0, Math.floor(x - radius - f.x0)), i1 = Math.min(f.w - 1, Math.ceil(x + radius - f.x0));
    const j0 = Math.max(0, Math.floor(z - radius - f.z0)), j1 = Math.min(f.h - 1, Math.ceil(z + radius - f.z0));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(f.x0 + i - x, f.z0 + j - z);
        const k = j * f.w + i;
        f.tilled[k] = Math.max(f.tilled[k], 1 - Math.max(0, d - radius * 0.55) / (radius * 0.6));
      }
    this.writeField(f, true, i0, j0, i1, j1);
    for (const l of this.veg.layers) if (l.name.startsWith('andes.') || l.name.startsWith('ground.')) l.hideWhere((px, pz) => Math.hypot(px - x, pz - z) < radius + 0.3 && f.maskAt(px, pz) > 0.15, x - 2, x + 2, z - 2, z + 2);
    this.buryDung(x, z, radius);
    // restos da colheita anterior são incorporados ao solo
    for (const p of f.plants) if (p.post !== 'none' && Math.hypot(p.x - x, p.z - z) < radius + 0.2) p.post = 'none';
    this.rebuildT = 0;
  }

  growthOf(f: Field, p: Plant) {
    return f.growth(p, this.now, f.crop.growTime * BALANCE.farm.growthScale);
  }

  /** reserva uma fileira para um trabalhador conforme o estágio do campo */
  claimRow(f: Field, worker: number, need: (r: Row) => boolean, near?: { x: number; z: number }): Row | null {
    for (const r of f.rows) if (r.claimed === worker && need(r)) return r;
    let best: Row | null = null, bd = 1e9;
    // a fileira livre mais próxima do trabalhador (sem atravessar a lavoura inteira); sem posição, a primeira
    for (const r of f.rows) if (r.claimed === null && need(r)) {
      if (!near) {
        best = r;
        break;
      }
      const m = r.plants[r.plants.length >> 1];
      const d = m ? Math.hypot(m.x - near.x, m.z - near.z) : 1e9;
      if (d < bd) (bd = d), (best = r);
    }
    if (best) best.claimed = worker;
    return best;
  }
  releaseRows(f: Field, worker: number) {
    for (const r of f.rows) if (r.claimed === worker) r.claimed = null;
  }

  private setStage(f: Field, s: Field['stage']) {
    f.stage = s;
    f.stageTime = 0;
    for (const r of f.rows) r.claimed = null;
  }

  private lastCam = new THREE.Vector3(1e9, 0, 0);
  /** `dt` = tempo de jogo (respeita pausa/aceleração); `realDt` = tempo real (atualização visual) */
  update(dt: number, camera: THREE.Camera, realDt = dt) {
    this.now += dt;
    // mudanças de etapa verificadas 2× por segundo (varrer milhares de plantas a cada passo pesava)
    const scan = (this.scanT -= dt) <= 0;
    if (scan) this.scanT = 0.5;
    for (const f of this.fields) {
      f.stageTime += dt;
      if (!scan && f.stage !== 'pousio') continue;
      switch (f.stage) {
        case 'preparo':
          if (f.rows.every((r) => r.tilled)) this.setStage(f, 'plantio');
          break;
        case 'plantio':
          if (f.plants.every((p) => p.plantedAt >= 0)) this.setStage(f, 'crescimento');
          break;
        case 'crescimento': {
          // plantas da expansão entram no ciclo quando são plantadas
          let ripe = 0, n = 0;
          for (const p of f.plants) {
            if (p.fresh && p.plantedAt >= 0) p.fresh = false;
            if (p.fresh) continue;
            n++;
            if (this.growthOf(f, p) >= 1) ripe++;
          }
          if (n && ripe >= n * 0.92) this.setStage(f, 'colheita');
          break;
        }
        case 'colheita':
          if (f.plants.every((p) => p.harvested || p.fresh || p.plantedAt < 0)) this.setStage(f, 'pousio');
          break;
        case 'pousio':
          if (f.stageTime > BALANCE.farm.fallowTime) {
            // novo ciclo: o solo assenta e precisa ser lavrado de novo
            for (let k = 0; k < f.tilled.length; k++) f.tilled[k] *= 0.35;
            this.writeField(f, true);
            for (const r of f.rows) r.tilled = false;
            for (const p of f.plants) {
              p.plantedAt = -1;
              p.harvested = false;
              p.boost = 0;
              p.fresh = false;
            }
            f.cycles++;
            // o adubo vai sendo consumido a cada ciclo
            f.fertBoost = Math.max(0, f.fertBoost - BALANCE.farm.manure.decayPerCycle);
            this.setStage(f, 'preparo');
          }
          break;
      }
    }
    this.updateDung(dt);
    this.canopyT -= realDt;
    if (this.canopyT <= 0 && this.fields.length) {
      // uma lavoura por vez (cada uma renovada a cada ~1,2 s): com muitas lavouras, refazer todas
      // de uma vez travava um quadro inteiro
      const n = this.fields.length;
      this.canopyT = 1.2 / n;
      this.canopyI = (this.canopyI + 1) % n;
      this.writeCanopy([this.fields[this.canopyI]]);
    }
    this.uploadT -= dt;
    if (this.dirty && this.uploadT <= 0) {
      this.uploadT = 0.25;
      this.upload();
    }
    this.rebuildT -= realDt;
    const cp = (camera as THREE.PerspectiveCamera).position;
    if (this.rebuildT <= 0 || cp.distanceToSquared(this.lastCam) > 64) {
      this.rebuildT = 0.4;
      this.lastCam.copy(cp);
      this.rebuild(camera);
    }
  }

  /** Remonta os buffers instanciados (só campos visíveis e próximos). */
  private rebuild(camera: THREE.Camera) {
    const cam = camera as THREE.PerspectiveCamera;
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const counts = new Map<THREE.InstancedMesh, number>();
    const put = (im: THREE.InstancedMesh, m: THREE.Matrix4, c: [number, number, number]) => {
      let n = counts.get(im) ?? 0;
      if (n >= im.instanceMatrix.count) this.grow(im);
      im.setMatrixAt(n, m);
      _c.setRGB(c[0], c[1], c[2]);
      im.setColorAt(n, _c);
      counts.set(im, n + 1);
    };
    const sphere = new THREE.Sphere();
    for (const f of this.fields) {
      sphere.center.set(f.cx, this.world.heightAt(f.cx, f.cz), f.cz);
      sphere.radius = Math.hypot(f.R, f.r) + 3;
      if (!this.frustum.intersectsSphere(sphere) || sphere.center.distanceTo(cam.position) > 320) continue;
      const crop = f.crop.id;
      for (const p of f.plants) {
        let key: ModelKey | null = null;
        let sc = p.size;
        let tint = p.tint;
        let g = -1;
        if (p.harvested || p.plantedAt < 0) {
          if (p.post === 'stubble') key = 'stubble';
          else if (p.post === 'leaves') {
            key = 2;
            tint = [p.tint[0] * 1.05, p.tint[1] * 0.95, p.tint[2] * 0.7];
          }
        } else {
          g = this.growthOf(f, p);
          const st = stageOf(g);
          key = st;
          const lo = [0, 0.16, 0.4, 0.7, 1][st], hi = [0.16, 0.4, 0.7, 1, 1.4][st];
          sc *= 0.7 + 0.3 * Math.min(1, (g - lo) / (hi - lo));
          // amadurecimento: folhas amarelam (quinoa e batata), cevada doura pelo próprio modelo
          if (st === 4 && (crop === 'quinoa' || crop === 'potato')) tint = [p.tint[0] * 1.12, p.tint[1] * 1.02, p.tint[2] * 0.62];
        }
        if (key === null) continue;
        _e.set((Math.sin(p.yaw * 3) * 0.05), p.yaw, Math.cos(p.yaw * 5) * 0.05, 'YXZ');
        _q.setFromEuler(_e);
        _p.set(p.x, p.y - 0.02, p.z);
        _s.set(sc, sc * (0.92 + 0.16 * ((p.yaw * 7) % 1)), sc);
        _m.compose(_p, _q, _s);
        put(this.mesh(crop, key), _m, tint);
        if ((crop === 'quinoa' || crop === 'millet' || crop === 'sorghum') && !p.harvested && g >= 0.7) {
          // panícula: aparece e ganha cor ao amadurecer
          const pal = crop === 'quinoa' ? PANICLE : crop === 'millet' ? MILLET_HEAD : SORGHUM_HEAD;
          const col = pal[Math.floor(Math.abs(p.yaw * 1000)) % pal.length];
          const ripe = Math.min(1, (g - 0.7) / 0.35);
          const c: [number, number, number] = [0.75 + (col[0] - 0.75) * ripe, 0.85 + (col[1] - 0.85) * ripe, 0.6 + (col[2] - 0.6) * ripe];
          const k = (crop === 'quinoa' ? 1.5 : 1) * sc;
          _s.set(sc, k * (0.95 + 0.1 * ripe), sc);
          _m.compose(_p, _q, _s);
          put(this.mesh(crop, 'panicle'), _m, c);
        }
      }
    }
    for (const im of this.meshes.values()) {
      const n = counts.get(im) ?? 0;
      im.count = n;
      im.visible = n > 0;
      if (n) {
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    }
  }

  private grow(im: THREE.InstancedMesh) {
    const n = im.instanceMatrix.count * 2;
    const m = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
    m.set(im.instanceMatrix.array as Float32Array);
    m.setUsage(THREE.DynamicDrawUsage);
    im.instanceMatrix = m;
    const c = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    c.set(im.instanceColor!.array as Float32Array);
    im.instanceColor = c;
    (im as unknown as { count: number }).count = n;
  }

  /** Procura locais válidos para campos dentro de um retângulo (demonstração/testes). */
  findSites(n: number, r: { x0: number; x1: number; z0: number; z1: number }) {
    const out: { x: number; z: number }[] = [];
    const tmp: Field[] = [...this.fields];
    for (let z = r.z0; z <= r.z1 && out.length < n; z += 9)
      for (let x = r.x0; x <= r.x1 && out.length < n; x += 9) {
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 34)) continue;
        const f = new Field(CROPS.barley, x, z, this.world, this.nav, tmp);
        // lotes inteiros (sem recortes de pedras, água ou caminhos), como blocos de lavoura bem demarcados
        if (!f.valid || f.area < 200 || f.area < f.idealArea * 0.97) continue;
        out.push({ x, z });
        tmp.push(f);
      }
    return out;
  }

  /** Avança um campo (testes): solo lavrado, tudo plantado e crescimento g (0..1+). */
  fastForward(f: Field, g: number) {
    f.tilled.fill(1);
    for (const r of f.rows) r.tilled = true;
    const T = f.crop.growTime * BALANCE.farm.growthScale;
    for (const p of f.plants) p.plantedAt = this.now - (g - p.vari) * T;
    f.stage = g >= 1 ? 'colheita' : 'crescimento';
    f.stageTime = 0;
    this.writeField(f, false);
    for (const l of this.veg.layers) if (l.name.startsWith('andes.') || l.name.startsWith('ground.')) l.hideWhere((px, pz) => f.maskAt(px, pz) > 0.15, f.x0, f.x0 + f.w, f.z0, f.z0 + f.h);
    this.rebuildT = 0;
  }

  /**
   * Salvamento de lavoura em plantio (terra já lavrada, parte das covas plantada): refaz a lavra e
   * planta as primeiras `frac` das covas na ordem das fileiras, com o crescimento médio `g`.
   */
  restorePlanting(f: Field, frac: number, g: number) {
    f.tilled.fill(1);
    for (const r of f.rows) r.tilled = true;
    const T = f.crop.growTime * BALANCE.farm.growthScale;
    let n = Math.round(f.plants.length * frac);
    for (const r of f.rows)
      for (const p of r.plants) {
        if (n <= 0) break;
        p.plantedAt = this.now - Math.max(0, g - p.vari) * T;
        n--;
      }
    f.stage = 'plantio';
    f.stageTime = 0;
    this.writeField(f, false);
    for (const l of this.veg.layers) if (l.name.startsWith('andes.') || l.name.startsWith('ground.')) l.hideWhere((px, pz) => f.maskAt(px, pz) > 0.15, f.x0, f.x0 + f.w, f.z0, f.z0 + f.h);
    this.rebuildT = 0;
  }

  stats() {
    let plants = 0;
    for (const f of this.fields) plants += f.plants.length;
    return { fields: this.fields.length, plants };
  }

  static readonly crops = CROP_IDS;
}

/** fração do solo coberta pela folhagem adulta de cada cultura */
const CANOPY_COVER: Record<string, number> = { potato: 0.95, quinoa: 0.75, barley: 1, fava: 0.85, millet: 0.8, sorghum: 0.85 };
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lin = (h: number): [number, number, number] => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
// cores de folhagem (sRGB → linear): jovem e madura
const CANOPY_COLORS: Record<string, [[number, number, number], [number, number, number]]> = {
  potato: [lin(0x55703a), lin(0x465f2e)],
  quinoa: [lin(0x62773a), lin(0x7a4c36)],
  barley: [lin(0x67803a), lin(0xa99256)],
  fava: [lin(0x58744a), lin(0x4f6440)],
  millet: [lin(0x62783a), lin(0xb09a62)],
  sorghum: [lin(0x56703a), lin(0x9a6a40)],
};
function canopyColor(id: string, g: number): [number, number, number] {
  const [a, b] = CANOPY_COLORS[id];
  const k = smooth(0.7, 1.0, g);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
