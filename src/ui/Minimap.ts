import type { WorldMap } from '../world/WorldMap';
import { TerrainType } from '../world/WorldMap';
import { AREIAS, CHAPADA, MAP, VILLAGE, WHALE } from '../world/MapConfig';
import { makeAreiasZones } from '../world/AreiasZones';
import { pushBack, dropBack } from './BackStack';
import { FOW, type FogOfWar } from '../campaign/FogOfWar';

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
  /** modo Guerreiro: objetivo acompanhado, inimigos em combate e lugares nomeados */
  extra?: MinimapExtra | null;
}
export interface MinimapExtra {
  objective: { x: number; z: number; hint: string; area?: number } | null;
  enemies: { x: number; z: number; boss?: boolean }[];
  places: { x: number; z: number; name: string }[];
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
  /** neblina negra da campanha (o desconhecido sai preto, sem marcas nem nomes) */
  fog: FogOfWar | null = null;
  private fogCv: HTMLCanvasElement | null = null;
  private fogVer = -1;
  private fogAt = 0;
  private baseDim = true;

  /** nomes dos lugares de outra região (Reino do Falcão); null = os do reino */
  labels: [string, number, number, number?][] | null = null;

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
      this.toggleBig();
    });
    document.body.appendChild(this.el);
  }

  /** imagem-base: cor do bioma × relevo sombreado (luz de oés-noroeste) */
  private renderBase(dim = true): HTMLCanvasElement {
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
        if (dim && !w.isPlayable(x, z)) k *= 0.62;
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

  /** camada preta da neblina (1 px por célula), refeita só quando a máscara muda */
  private fogLayer(): HTMLCanvasElement | null {
    const f = this.fog;
    if (!f?.active) return null;
    if (this.baseDim) {
      // campanha: sem o esmaecimento fora das áreas jogáveis (não entrega o contorno do território)
      this.baseDim = false;
      this.base = this.renderBase(false);
    }
    const now = performance.now();
    if (!this.fogCv || (this.fogVer !== f.exVersion && now - this.fogAt > 600)) {
      this.fogVer = f.exVersion;
      this.fogAt = now;
      const cv = (this.fogCv ??= document.createElement('canvas'));
      cv.width = f.w;
      cv.height = f.h;
      const ctx = cv.getContext('2d')!;
      const img = ctx.createImageData(f.w, f.h);
      // preto só no inexplorado; o que já foi descoberto fica limpo
      for (let p = 0, N = f.w * f.h; p < N; p++) img.data[p * 4 + 3] = 255 - f.data[p * 2];
      ctx.putImageData(img, 0, 0);
    }
    return this.fogCv;
  }
  private fbox: { x0: number; x1: number; z0: number; z1: number } | null = null;
  private fboxVer = -1;
  /** área do mapa grande: o mundo todo, ou (com neblina) só o que já foi descoberto + margem — o mapa não entrega o tamanho do mundo */
  private frame() {
    const f = this.fog, M = MAP.bounds;
    if (!f?.active) return M;
    if (!this.fbox || this.fboxVer !== f.exVersion) {
      this.fboxVer = f.exVersion;
      let i0 = f.w, i1 = -1, j0 = f.h, j1 = -1;
      for (let j = 0; j < f.h; j++)
        for (let i = 0; i < f.w; i++)
          if (f.data[(j * f.w + i) * 2] >= 128) {
            if (i < i0) i0 = i;
            if (i > i1) i1 = i;
            if (j < j0) j0 = j;
            if (j > j1) j1 = j;
          }
      const C = FOW.cell, pad = 60;
      this.fbox = i1 < 0 ? M : { x0: Math.max(M.x0, M.x0 + i0 * C - pad), x1: Math.min(M.x1, M.x0 + (i1 + 1) * C + pad), z0: Math.max(M.z0, M.z0 + j0 * C - pad), z1: Math.min(M.z1, M.z0 + (j1 + 1) * C + pad) };
    }
    return this.fbox;
  }
  private seen(x: number, z: number) {
    return !this.fog || this.fog.known(x, z) > 0.5;
  }

  update(s: MinimapState) {
    this.last = s;
    const c = this.small.getContext('2d')!;
    const S = this.small.width;
    const R = this.radius;
    const k = S / (2 * R); // px por metro no minimapa
    const fl = this.fogLayer();
    c.fillStyle = fl ? '#000' : '#2a2418';
    c.fillRect(0, 0, S, S);
    c.imageSmoothingEnabled = true;
    c.drawImage(this.base, this.bx(s.focus.x - R), this.bz(s.focus.z - R), 2 * R * PX, 2 * R * PX, 0, 0, S, S);
    if (fl) {
      const q = 1 / (FOW.cell * PX);
      c.drawImage(fl, this.bx(s.focus.x - R) * q, this.bz(s.focus.z - R) * q, 2 * R * PX * q, 2 * R * PX * q, 0, 0, S, S);
    }
    const tx = (x: number) => (x - s.focus.x) * k + S / 2;
    const tz = (z: number) => (z - s.focus.z) * k + S / 2;
    this.marks(c, tx, tz, s, 1);
    this.edge(c, s, S, R);
    if (this.big && this.bigCanvas) this.drawBig();
  }

  /** objetivo fora do alcance do minimapa: seta amarela na borda, na direção dele, com a distância em metros */
  private edge(c: CanvasRenderingContext2D, s: MinimapState, S: number, R: number) {
    const o = s.extra?.objective;
    if (!o) return;
    const from = s.hero ?? s.focus;
    const dx = o.x - s.focus.x, dz = o.z - s.focus.z;
    if (Math.max(Math.abs(dx), Math.abs(dz)) <= R * 0.94) return;
    const a = Math.atan2(dz, dx);
    // ponto na borda do quadrado
    const m = S / 2 - 15;
    const k = m / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const x = S / 2 + Math.cos(a) * k, y = S / 2 + Math.sin(a) * k;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(13, 0);
    c.lineTo(-7, -11);
    c.lineTo(-2, 0);
    c.lineTo(-7, 11);
    c.closePath();
    c.fillStyle = '#f2c531';
    c.strokeStyle = '#1b140c';
    c.lineWidth = 3.5;
    c.stroke();
    c.fill();
    c.restore();
    const dist = Math.round(Math.hypot(o.x - from.x, o.z - from.z));
    const txt = `${dist} m`;
    c.font = '700 25px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const tx = Math.min(S - 46, Math.max(46, x - Math.cos(a) * 44)), ty = Math.min(S - 20, Math.max(20, y - Math.sin(a) * 30));
    c.lineWidth = 6;
    c.strokeStyle = '#1b140c';
    c.strokeText(txt, tx, ty);
    c.fillStyle = '#ffe07a';
    c.fillText(txt, tx, ty);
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
    const ex = s.extra;
    if (ex) {
      // lugares nomeados (colônia): casinha clara
      for (const p of ex.places) {
        if (!this.seen(p.x, p.z)) continue;
        const x = tx(p.x), z = tz(p.z);
        c.fillStyle = '#e8dcc0';
        c.strokeStyle = '#1b140c';
        c.lineWidth = 1.6 * sc;
        c.beginPath();
        c.moveTo(x, z - 7 * sc);
        c.lineTo(x + 6 * sc, z - 1 * sc);
        c.lineTo(x + 6 * sc, z + 5 * sc);
        c.lineTo(x - 6 * sc, z + 5 * sc);
        c.lineTo(x - 6 * sc, z - 1 * sc);
        c.closePath();
        c.fill();
        c.stroke();
      }
      // objetivo: ponto amarelo com contorno escuro (e a área de busca, se houver)
      const o = ex.objective;
      if (o) {
        const x = tx(o.x), z = tz(o.z);
        if (o.area) {
          const r = Math.abs(tx(o.x + o.area) - x);
          c.beginPath();
          c.arc(x, z, r, 0, Math.PI * 2);
          c.fillStyle = '#f2c53133';
          c.fill();
          c.strokeStyle = '#f2c531';
          c.lineWidth = 2 * sc;
          c.setLineDash([6 * sc, 4 * sc]);
          c.stroke();
          c.setLineDash([]);
        }
        c.beginPath();
        c.arc(x, z, 7 * sc, 0, Math.PI * 2);
        c.fillStyle = '#f2c531';
        c.strokeStyle = '#1b140c';
        c.lineWidth = 3 * sc;
        c.stroke();
        c.fill();
      }
      // inimigos em combate: losango vermelho (chefe: maior, com miolo escuro)
      for (const e of ex.enemies) {
        if (!this.seen(e.x, e.z)) continue;
        const x = tx(e.x), z = tz(e.z), r = (e.boss ? 8 : 5.5) * sc;
        c.beginPath();
        c.moveTo(x, z - r);
        c.lineTo(x + r, z);
        c.lineTo(x, z + r);
        c.lineTo(x - r, z);
        c.closePath();
        c.fillStyle = '#d23a2a';
        c.strokeStyle = '#1b140c';
        c.lineWidth = 1.6 * sc;
        c.fill();
        c.stroke();
        if (e.boss) {
          c.fillStyle = '#1b140c';
          c.fillRect(x - 2 * sc, z - 2 * sc, 4 * sc, 4 * sc);
        }
      }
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
      // com a aventura (modo Guerreiro) a seta é clara: o amarelo fica para o objetivo
      c.fillStyle = s.extra ? '#f7f3e8' : '#e8c45a';
      c.strokeStyle = '#2a1c10';
      c.lineWidth = (s.extra ? 2.2 : 1.6) * sc;
      c.stroke();
      c.fill();
      c.restore();
    }
  }

  // ---------------------------------------------------------------- mapa grande
  /** vista do mapa grande: centro (mundo) e zoom relativo ao enquadramento do mapa inteiro */
  private bv = { cx: 0, cz: 0, zoom: 1 };
  /** o toque no mapa grande centraliza a câmera estratégica (jogo do rei); no modo Guerreiro, não */
  pickEnabled = true;
  toggleBig() {
    if (this.big) this.closeBig();
    else this.openBig();
  }
  private backFn = () => this.closeBig(true);
  openBig() {
    if (this.big) return;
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
    x.addEventListener('pointerdown', (e) => e.stopPropagation());
    ov.appendChild(x);
    const hint = document.createElement('div');
    hint.className = 'bmhint';
    hint.hidden = true;
    ov.appendChild(hint);
    // vista inicial: mapa inteiro no jogo do rei; no modo Guerreiro, aproximado em Arven
    const b = this.frame();
    const s = this.last;
    if (s?.extra && s.hero) this.bv = { cx: s.hero.x, cz: s.hero.z, zoom: 2.6 };
    else this.bv = { cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, zoom: 1 };
    // arrastar move, dois dedos (ou a roda) aproximam; toque curto = escolher/consultar
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0;
    ov.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target !== cv) return;
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) moved = 0;
      if (pts.size === 2) {
        const [p, q] = [...pts.values()];
        pinch = Math.hypot(p.x - q.x, p.y - q.y);
        moved = 99;
      }
    });
    ov.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const k = this.bigScale();
      if (pts.size >= 2) {
        p.x = e.clientX;
        p.y = e.clientY;
        const [a, q] = [...pts.values()];
        const d = Math.hypot(a.x - q.x, a.y - q.y);
        if (pinch > 0 && d > 0) this.bv.zoom = Math.min(9, Math.max(1, (this.bv.zoom * d) / pinch));
        pinch = d;
      } else {
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        moved += Math.abs(dx) + Math.abs(dy);
        this.bv.cx -= dx / k;
        this.bv.cz -= dy / k;
        p.x = e.clientX;
        p.y = e.clientY;
      }
      this.drawBig();
    });
    const up = (e: PointerEvent) => {
      const had = pts.delete(e.pointerId);
      pinch = 0;
      if (!had || pts.size || moved > 8 || e.type !== 'pointerup') return;
      const r = cv.getBoundingClientRect();
      const k = this.bigScale();
      const wx = this.bv.cx + (e.clientX - r.left - r.width / 2) / k, wz = this.bv.cz + (e.clientY - r.top - r.height / 2) / k;
      // toque no marcador amarelo: instrução da etapa
      const o = this.last?.extra?.objective;
      if (o && Math.hypot(o.x - wx, o.z - wz) * k < 26) {
        hint.textContent = o.hint;
        hint.hidden = false;
        hint.style.left = `${Math.min(r.right - 120, Math.max(r.left + 120, r.left + r.width / 2 + (o.x - this.bv.cx) * k))}px`;
        hint.style.top = `${Math.max(r.top + 34, r.top + r.height / 2 + (o.z - this.bv.cz) * k - 22)}px`;
        return;
      }
      if (!hint.hidden) {
        hint.hidden = true;
        return;
      }
      if (this.pickEnabled && this.onPick) {
        this.onPick(wx, wz);
        this.closeBig();
      }
    };
    ov.addEventListener('pointerup', up);
    ov.addEventListener('pointercancel', up);
    ov.addEventListener('wheel', (e) => {
      e.stopPropagation();
      this.bv.zoom = Math.min(9, Math.max(1, this.bv.zoom * (e.deltaY > 0 ? 0.87 : 1.15)));
      this.drawBig();
    }, { passive: true });
    document.body.appendChild(ov);
    this.big = ov;
    this.bigCanvas = cv;
    this.drawBig();
    pushBack(this.backFn);
  }
  /** `fromBack`: fechado pelo Voltar/Esc (a entrada do histórico já saiu) */
  closeBig(fromBack = false) {
    if (!this.big) return;
    this.big.remove();
    this.big = this.bigCanvas = null;
    if (!fromBack) dropBack(this.backFn);
  }
  get bigOpen() {
    return !!this.big;
  }
  /** px (CSS) por metro no mapa grande */
  private bigScale() {
    const b = this.frame();
    const W = window.innerWidth * 0.94, H = window.innerHeight * 0.9;
    return Math.min(W / (b.x1 - b.x0), H / (b.z1 - b.z0)) * this.bv.zoom;
  }

  private drawBig() {
    const cv = this.bigCanvas!;
    const b = this.frame(), M = MAP.bounds;
    const k0 = this.bigScale();
    // tela: o mapa inteiro quando cabe; aproximado, ocupa toda a área útil
    const w = Math.min(window.innerWidth * 0.94, (b.x1 - b.x0) * k0), h = Math.min(window.innerHeight * 0.9, (b.z1 - b.z0) * k0);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
    }
    // limites do deslocamento: a vista não sai do mapa
    const hw = w / 2 / k0, hh = h / 2 / k0;
    this.bv.cx = Math.min(b.x1 - hw, Math.max(b.x0 + hw, this.bv.cx));
    this.bv.cz = Math.min(b.z1 - hh, Math.max(b.z0 + hh, this.bv.cz));
    const c = cv.getContext('2d')!;
    const k = k0 * dpr;
    const tx = (x: number) => (x - this.bv.cx) * k + cv.width / 2, tz = (z: number) => (z - this.bv.cz) * k + cv.height / 2;
    const fl = this.fogLayer();
    c.fillStyle = fl ? '#000' : '#2a2418';
    c.fillRect(0, 0, cv.width, cv.height);
    c.imageSmoothingEnabled = true;
    c.drawImage(this.base, tx(M.x0), tz(M.z0), (M.x1 - M.x0) * k, (M.z1 - M.z0) * k);
    if (fl) c.drawImage(fl, tx(M.x0), tz(M.z0), (M.x1 - M.x0) * k, (M.z1 - M.z0) * k);
    const sc = dpr;
    // nomes dos lugares
    const A = AREIAS;
    const P = (e: number, n: number): [number, number] => [-312 + e, -736 - n];
    const labels: [string, number, number, number?][] = this.labels ? [...this.labels] : [
      ['Aldeia', VILLAGE.x, VILLAGE.z - 30],
      ['Lago', 40, -150],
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
    if (this.last?.port) labels.push(['Porto', this.last.port.x, this.last.port.z + 16]);
    for (const p of this.last?.extra?.places ?? []) labels.push([p.name, p.x, p.z - 16]);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [t, x, z, em] of labels) {
      if (!this.seen(x, z)) continue;
      c.font = `${em ? 'italic 700' : '700'} ${Math.round((em ? 14 : 12) * sc)}px Georgia, serif`;
      c.lineWidth = 3 * sc;
      c.strokeStyle = '#1b140cdd';
      c.strokeText(t, tx(x), tz(z));
      c.fillStyle = '#f6ead0';
      c.fillText(t, tx(x), tz(z));
    }
    // barra de escala (comprimento redondo conforme o zoom) e norte
    const want = 150 / k0;
    const len = [25, 50, 100, 200, 500].reduce((a, v) => (Math.abs(v - want) < Math.abs(a - want) ? v : a), 200);
    const bar = len * k;
    const y0 = cv.height - 18 * sc, x0 = 16 * sc;
    c.fillStyle = '#1b140ccc';
    c.fillRect(x0 - 6 * sc, y0 - 16 * sc, bar + 58 * sc, 26 * sc);
    c.fillStyle = '#f6ead0';
    c.fillRect(x0, y0, bar, 3 * sc);
    c.fillRect(x0, y0 - 5 * sc, 2 * sc, 8 * sc);
    c.fillRect(x0 + bar - 2 * sc, y0 - 5 * sc, 2 * sc, 8 * sc);
    c.font = `700 ${Math.round(11 * sc)}px Georgia, serif`;
    c.textAlign = 'left';
    c.fillText(`${len} m`, x0 + bar + 6 * sc, y0);
    c.textAlign = 'center';
    c.fillText('N ↑', cv.width - 24 * sc, 18 * sc);
    if (this.last) this.marks(c, tx, tz, this.last, sc * 1.15);
  }
}
