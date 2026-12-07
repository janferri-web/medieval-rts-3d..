import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { CropId } from './CropTypes';
import { Simplex2 } from '../utils/noise';
import { MAP } from '../world/MapConfig';

const nS = new Simplex2(MAP.seed + 9191);
const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Fertilidade por cultura (0..1), a partir das características do terreno:
 * - solo: mistura de manchas (matéria orgânica) — mais rico nas campinas e bordas de floresta;
 * - umidade: proximidade de água (lagos) e máscara úmida;
 * - altitude: relevo absoluto (puna alta × vale);
 * - inclinação e drenagem.
 * Batata: fresco e úmido. Quinoa: campos andinos altos e drenados. Cevada: planícies abertas e frias.
 * Fava: solo fértil com boa umidade.
 */
export function fertility(w: WorldMap, crop: CropId, x: number, z: number): number {
  const h = w.heightAt(x, z);
  const slope = w.slopeAt(x, z);
  const A = w.andes.sample(x, z);
  const forest = w.forest.sample(x, z);
  const meadow = w.meadow.sample(x, z);
  const wet = w.wet.sample(x, z);
  const lake = Math.min(Math.max(0, w.lakeDistance.sample(x, z)), Math.max(0, w.lake2Distance.sample(x, z)));
  const nearWater = 1 - sm(4, 70, lake);
  const moist = Math.min(1, wet * 0.8 + nearWater * 0.7 + forest * 0.25);
  const soil = 0.45 + 0.3 * nS.fbm(x / 60, z / 60, 3) + 0.2 * meadow + 0.15 * (forest > 0.2 && forest < 0.7 ? 1 : 0) - 0.15 * w.rock.sample(x, z);
  const flat = 1 - sm(0.08, 0.3, slope);
  const drained = sm(0.02, 0.12, slope) * (1 - sm(0.25, 0.4, slope));
  const high = sm(6, 22, h);
  let f = 0;
  switch (crop) {
    case 'potato':
      f = 0.2 + 0.45 * moist + 0.3 * soil + 0.15 * (1 - Math.abs(high - 0.5) * 2) - 0.25 * (1 - flat);
      break;
    case 'quinoa':
      f = 0.12 + 0.45 * A * high + 0.25 * drained + 0.2 * (1 - moist) + 0.12 * soil - 0.2 * (1 - flat) * sm(0.3, 0.5, slope);
      break;
    case 'barley':
      f = 0.18 + 0.4 * flat + 0.25 * (A * 0.6 + meadow * 0.5) + 0.2 * soil - 0.25 * moist * moist - 0.2 * forest;
      break;
    case 'fava':
      f = 0.12 + 0.45 * soil + 0.4 * moist - 0.2 * (1 - flat) - 0.15 * A * high;
      break;
    // País do Vento: cereais de sequeiro, toleram areia e pouca água (rendem mais perto do córrego)
    case 'millet':
      f = 0.35 + 0.25 * flat + 0.2 * soil + 0.2 * Math.min(1, wet + nearWater) - 0.1 * forest;
      break;
    case 'sorghum':
      f = 0.3 + 0.25 * flat + 0.25 * soil + 0.25 * Math.min(1, wet + nearWater) - 0.1 * forest;
      break;
  }
  return Math.max(0.05, Math.min(1, f));
}

/** cor da escala: verde-escuro (muito alta) → vermelho (muito baixa) */
export function fertilityColor(f: number, out = new THREE.Color()) {
  const stops: [number, string][] = [[0.0, '#b02a1e'], [0.3, '#d8702a'], [0.5, '#e0c23a'], [0.7, '#7fbf4a'], [0.88, '#1f6e2a']];
  let i = 0;
  while (i < stops.length - 2 && f > stops[i + 1][0]) i++;
  const [a, ca] = stops[i], [b, cb] = stops[i + 1];
  const t = Math.min(1, Math.max(0, (f - a) / (b - a)));
  return out.set(ca).lerp(new THREE.Color(cb), t);
}

/**
 * Camada temporária sobre o terreno durante o posicionamento de lavouras: malha que acompanha o
 * relevo (raio ~70 m em volta do ponto escolhido) colorida pela fertilidade da cultura.
 */
export class FertilityOverlay {
  readonly mesh: THREE.Mesh;
  private crop: CropId | null = null;
  private cx = 1e9;
  private cz = 1e9;
  private N = 64;
  private size = 140;

  constructor(private w: WorldMap) {
    const g = new THREE.PlaneGeometry(this.size, this.size, this.N, this.N).rotateX(-Math.PI / 2);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'fertilidade';
  }

  show(crop: CropId, x: number, z: number) {
    // recalcula só quando a câmera de posicionamento anda bastante
    if (crop === this.crop && Math.hypot(x - this.cx, z - this.cz) < 20) {
      this.mesh.visible = true;
      return;
    }
    this.crop = crop;
    this.cx = Math.round(x / 4) * 4;
    this.cz = Math.round(z / 4) * 4;
    const g = this.mesh.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const col = g.getAttribute('color') as THREE.BufferAttribute;
    const base = new THREE.PlaneGeometry(this.size, this.size, this.N, this.N).rotateX(-Math.PI / 2).getAttribute('position') as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const wx = this.cx + base.getX(i), wz = this.cz + base.getZ(i);
      pos.setXYZ(i, wx, this.w.heightAt(wx, wz) + 0.12, wz);
      const water = this.w.waterDepth(wx, wz) > 0.02 || !this.w.isPlayable(wx, wz);
      if (water) c.setRGB(0, 0, 0);
      else fertilityColor(fertility(this.w, crop, wx, wz), c);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    g.computeBoundingSphere();
    this.mesh.visible = true;
  }
  hide() {
    this.mesh.visible = false;
    this.crop = null;
  }
}
