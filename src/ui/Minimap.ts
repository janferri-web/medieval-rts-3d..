import type { WorldMap } from '../world/WorldMap';
import { TerrainType } from '../world/WorldMap';
import { AREIAS, CHAPADA, MAP, TRIBE, VILLAGE, WHALE } from '../world/MapConfig';
import { makeAreiasZones } from '../world/AreiasZones';

/**
 * Minimapa (canto superior direito) e mapa grande do reino, gerados do próprio `WorldMap`:
 * relevo sombreado com as cores dos biomas, águas, trilhas; escala em metros (norte para cima,
 * −Z = norte). Marcadores: campeão controlado (seta pelo rumo), área vista pela câmera, Porto.
 * Toque no minimapa abre o mapa grande com nomes dos lugares e barra de escala; toque no mapa
 * grande centraliza a câmera estratégica ali.
 */
export interface MinimapState {
  /** centro da vista (foco da câmera) */
  focus: { x: number; z: number };
  /** cantos do chão visto pela câmera (opcional) */
  view?: { x: number; z: number }[];
  /** campeão (posição e rumo `Unit.yaw`) */
  hero?: { x: number; z: number; yaw: number } | null;
  port?: { x: number; z: number } | null;
}

const PX = 0.5; // pixels da imagem-base por metro

export class Minimap {
  readonly el: HTMLDivElement;
  private small: HTMLCanvasElement;
  private base: HTMLCanvasElement;
  private big: HTMLDivElement | null = null;
  private bigCanvas: HTMLCanvasElement | null = null;
  /** raio (m) mostrado no minimapa */
  radius = 260;
  private last: MinimapState | null = null;
  onPick: ((x: number, z: number) => void) | null = null;

  constructor(private world: WorldMap) {
    this.base = this.renderBase();
    this.el = document.createElement('div');
    this.el.className = 'minimap';
    this.small = document.createElement('canvas');
    this.small.width = this.small.height = 256;
    this.el.appendChild(this.small);
    const scale = document.createElement('span');
    scale.className = 'mmscale';
    scale.textContent = '100 m';
    this.el.appendChild(scale);
    this.el.title = 'Mapa';
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.openBig();
    });
    document.body.appendChild(this.el);
  }

  /** imagem-base: cor do bioma × relevo sombreado (luz de oés-noroeste) */
  private renderBase(): HTMLCanvasElement {
    const w = this.world;
    const b = MAP.bounds;
    const W = Math.round((b.x1 - b.x0) * PX), H = Math.round((b.z1 - b.z0) * PX);
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const lx = -0.62, lz = -0.35, ly = 0.7;
    const zones = makeAreiasZones();
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const x = b.x0 + (i + 0.5) / PX, z = b.z0 + (j + 0.5) / PX;
        const h = w.heightAt(x, z);
        const hx = w.heightAt(x + 2, z) - w.heightAt(x - 2, z);
        const hz = w.heightAt(x, z + 2) - w.heightAt(x, z - 2);
        const nl = Math.hypot(hx, 4, hz);
        const shade = Math.max(0.35, Math.min(1.25, ((-hx * lx * 1 + 4 * ly - hz * lz) / nl) * 1.25));
        let r = 0.42, g = 0.48, bl = 0.27;
        const t = w.terrainTypeAt(x, z);
        const A = w.areias.sample(x, z), C = w.chapada.sample(x, z), An = w.andes.sample(x, z);
        if (t === TerrainType.Forest) [r, g, bl] = [0.2, 0.3, 0.17];
        else if (t === TerrainType.Rock || t === TerrainType.Mountain) [r, g, bl] = A > 0.5 ? [0.62, 0.44, 0.3] : [0.5, 0.48, 0.44];
        else if (t === TerrainType.Wetland) [r, g, bl] = [0.3, 0.36, 0.2];
        else if (t === TerrainType.Sand) [r, g, bl] = w.splatDAt(x, z, 0) > 0.4 ? [0.78, 0.5, 0.3] : [0.82, 0.74, 0.58];
        else if (t === TerrainType.Path) [r, g, bl] = [0.6, 0.5, 0.36];
        else if (A > 0.5) {
          // formações das Areias: cerradão verde-escuro, capim dourado, campo cerrado
          const Z = zones(x, z);
          [r, g, bl] = [0.66, 0.58, 0.38];
          if (Z.cerradao > 0.45) [r, g, bl] = [0.3, 0.37, 0.2];
          else if (Z.dourado > 0.45) [r, g, bl] = [0.8, 0.66, 0.3];
        }
        else if (C > 0.5) [r, g, bl] = [0.55, 0.52, 0.3];
        else if (An > 0.5) [r, g, bl] = [0.55, 0.52, 0.34];
        if (h > 60 && An > 0.5) [r, g, bl] = [0.85, 0.85, 0.88];
        const wd = w.waterDepth(x, z);
        let k = shade;
        if (wd > 0.02) {
          const dk = Math.min(1, wd / 5);
          r = 0.2 - dk * 0.1;
          g = 0.38 - dk * 0.14;
          bl = 0.45 - dk * 0.1;
          k = 1;
        }
        if (w.path.sample(x, z) > 0.5 && wd <= 0) [r, g, bl, k] = [0.72, 0.6, 0.42, Math.min(1.1, shade)];
        // fora das áreas jogáveis: esmaecido
        if (!w.isPlayable(x, z)) k *= 0.62;
        const p = (j * W + i) * 4;
        d[p] = Math.min(255, r * k * 255);
        d[p + 1] = Math.min(255, g * k * 255);
        d[p + 2] = Math.min(255, bl * k * 255);
        d[p + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    // pontes: tabuleiro de madeira sobre a água
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineCap = 'butt';
    for (const br of w.bridges) {
      ctx.lineWidth = Math.max(2, br.hw * 2 * PX + 1);
      ctx.beginPath();
      ctx.moveTo((br.ax - b.x0) * PX, (br.az - b.z0) * PX);
      ctx.lineTo((br.bx - b.x0) * PX, (br.bz - b.z0) * PX);
      ctx.stroke();
    }
    return cv;
  }

  /** mundo → pixel da imagem-base */
  private bx(x: number) {
    return (x - MAP.bounds.x0) * PX;
  }
  private bz(z: number) {
    return (z - MAP.bounds.z0) * PX;
  }

  update(s: MinimapState) {
    this.last = s;
    const c = this.small.getContext('2d')!;
    const S = this.small.width;
    const R = this.radius;
    const k = S / (2 * R); // px por metro no minimapa
    c.fillStyle = '#2a2418';
    c.fillRect(0, 0, S, S);
    c.imageSmoothingEnabled = true;
    c.drawImage(this.base, this.bx(s.focus.x - R), this.bz(s.focus.z - R), 2 * R * PX, 2 * R * PX, 0, 0, S, S);
    const tx = (x: number) => (x - s.focus.x) * k + S / 2;
    const tz = (z: number) => (z - s.focus.z) * k + S / 2;
    this.marks(c, tx, tz, s, 1);
    if (this.big && this.bigCanvas) this.drawBig();
  }

  private marks(c: CanvasRenderingContext2D, tx: (x: number) => number, tz: (z: number) => number, s: MinimapState, sc: number) {
    if (s.view && s.view.length === 4) {
      c.beginPath();
      s.view.forEach((p, i) => (i ? c.lineTo(tx(p.x), tz(p.z)) : c.moveTo(tx(p.x), tz(p.z))));
      c.closePath();
      c.strokeStyle = '#fff3dccc';
      c.lineWidth = 1.5 * sc;
      c.stroke();
    }
    if (s.port) {
      c.fillStyle = '#6b3a1a';
      c.strokeStyle = '#fff3dc';
      c.lineWidth = 1.5 * sc;
      c.beginPath();
      c.arc(tx(s.port.x), tz(s.port.z), 4.5 * sc, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    if (s.hero) {
      const x = tx(s.hero.x), z = tz(s.hero.z);
      c.save();
      c.translate(x, z);
      // rumo: yaw = atan2(vx, vz) (yaw 0 → +Z, para baixo na tela)
      c.rotate(Math.PI - s.hero.yaw);
      c.beginPath();
      c.moveTo(0, -9 * sc);
      c.lineTo(6 * sc, 6 * sc);
      c.lineTo(0, 3 * sc);
      c.lineTo(-6 * sc, 6 * sc);
      c.closePath();
      c.fillStyle = '#e8c45a';
      c.strokeStyle = '#2a1c10';
      c.lineWidth = 1.6 * sc;
      c.fill();
      c.stroke();
      c.restore();
    }
  }

  // ---------------------------------------------------------------- mapa grande
  private openBig() {
    if (this.big) return this.closeBig();
    const ov = document.createElement('div');
    ov.className = 'bigmap';
    const cv = document.createElement('canvas');
    ov.appendChild(cv);
    const x = document.createElement('button');
    x.className = 'bmclose';
    x.textContent = '×';
    x.onclick = (e) => {
      e.stopPropagation();
      this.closeBig();
    };
    ov.appendChild(x);
    ov.addEventListener('pointerdown', (e) => {
      if (e.target !== cv) return;
      const r = cv.getBoundingClientRect();
      const b = MAP.bounds;
      const wx = b.x0 + ((e.clientX - r.left) / r.width) * (b.x1 - b.x0);
      const wz = b.z0 + ((e.clientY - r.top) / r.height) * (b.z1 - b.z0);
      this.onPick?.(wx, wz);
      this.closeBig();
    });
    document.body.appendChild(ov);
    this.big = ov;
    this.bigCanvas = cv;
    this.drawBig();
  }
  closeBig() {
    this.big?.remove();
    this.big = this.bigCanvas = null;
  }
  get bigOpen() {
    return !!this.big;
  }

  private drawBig() {
    const cv = this.bigCanvas!;
    const b = MAP.bounds;
    const aspect = (b.x1 - b.x0) / (b.z1 - b.z0);
    const maxH = window.innerHeight * 0.92, maxW = window.innerWidth * 0.92;
    let h = maxH, w = h * aspect;
    if (w > maxW) [w, h] = [maxW, maxW / aspect];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
    }
    const c = cv.getContext('2d')!;
    const k = cv.width / (b.x1 - b.x0);
    c.drawImage(this.base, 0, 0, cv.width, cv.height);
    const tx = (x: number) => (x - b.x0) * k, tz = (z: number) => (z - b.z0) * k;
    const sc = dpr;
    // nomes dos lugares
    const A = AREIAS;
    const P = (e: number, n: number): [number, number] => [-312 + e, -736 - n];
    const labels: [string, number, number, number?][] = [
      ['Aldeia', VILLAGE.x, VILLAGE.z - 30],
      ['Lago', 40, -150],
      ['Tharok', TRIBE.x, TRIBE.z + 52],
      ['Andes', -520, 40],
      ['Chapada', CHAPADA.landing.x - 60, CHAPADA.landing.z - 70],
      ['Morro da Baleia', (WHALE.ax + WHALE.bx) / 2, (WHALE.az + WHALE.bz) / 2 + 40],
      ['Areias do Norte', A.pass[0] - 20, A.pass[1] - 30, 1],
      ['Dunas de Cobre', ...P(190, 185)],
      ['Mirante', ...P(150, 345)],
      ['Córrego das Dunas', ...P(250, 296)],
      ['Cerradão', ...P(66, 150)],
      ['Capim dourado', ...P(300, 64)],
      ['Rio', ...P(500, 120)],
    ];
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [t, x, z, em] of labels) {
      c.font = `${em ? 'italic 700' : '700'} ${Math.round((em ? 14 : 12) * sc)}px Georgia, serif`;
      c.lineWidth = 3 * sc;
      c.strokeStyle = '#1b140cdd';
      c.strokeText(t, tx(x), tz(z));
      c.fillStyle = '#f6ead0';
      c.fillText(t, tx(x), tz(z));
    }
    // barra de escala (200 m) e norte
    const bar = 200 * k;
    const y0 = cv.height - 18 * sc, x0 = 16 * sc;
    c.fillStyle = '#1b140ccc';
    c.fillRect(x0 - 6 * sc, y0 - 16 * sc, bar + 52 * sc, 26 * sc);
    c.fillStyle = '#f6ead0';
    c.fillRect(x0, y0, bar, 3 * sc);
    c.fillRect(x0, y0 - 5 * sc, 2 * sc, 8 * sc);
    c.fillRect(x0 + bar - 2 * sc, y0 - 5 * sc, 2 * sc, 8 * sc);
    c.font = `700 ${Math.round(11 * sc)}px Georgia, serif`;
    c.textAlign = 'left';
    c.fillText('200 m', x0 + bar + 6 * sc, y0);
    c.textAlign = 'center';
    c.fillText('N ↑', cv.width - 24 * sc, 18 * sc);
    if (this.last) this.marks(c, tx, tz, this.last, sc);
  }
}
