import * as THREE from 'three';

/**
 * Miniaturas dos menus renderizadas a partir dos próprios modelos 3D do jogo (edifícios, unidades,
 * navios, cultivos), com a iluminação do jogo, numa cena separada. Resultado em cache (data URL).
 */
export class Thumbs {
  private cache = new Map<string, string>();
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.05, 400);
  private rt: THREE.WebGLRenderTarget;
  private canvas = document.createElement('canvas');
  private W = 200;
  private H = 150;
  /** alvo maior para o enquadramento pelo conteúdo (recorte posterior sem perder nitidez) */
  private fitRT: THREE.WebGLRenderTarget;
  private FW = 480;
  private FH = 480;
  private src = document.createElement('canvas');

  constructor(private renderer: THREE.WebGLRenderer, env: THREE.Texture | null) {
    this.rt = new THREE.WebGLRenderTarget(this.W, this.H, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.fitRT = new THREE.WebGLRenderTarget(this.FW, this.FH, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.src.width = this.FW;
    this.src.height = this.FH;
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.7;
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.position.set(-4, 7, 5);
    this.scene.add(sun, new THREE.HemisphereLight(0xcfe0ff, 0x4a3c2a, 0.7));
    this.scene.background = null;
  }

  get(key: string) {
    return this.cache.get(key) ?? '';
  }
  has(key: string) {
    return this.cache.has(key);
  }

  /**
   * Renderiza `obj` enquadrado (vista 3/4 de cima, como no jogo) e guarda a imagem.
   * `fit`: enquadra pelos pixels realmente desenhados (personagens com esqueleto, cujas caixas
   * envolventes não acompanham a pose), ignora pontas finas (lança, haste) e centraliza;
   * `square`: imagem quadrada (retratos pequenos).
   */
  render(key: string, obj: THREE.Object3D, opts: { yaw?: number; pitch?: number; fill?: number; bg?: string; lookY?: number; fit?: boolean; square?: boolean; trim?: number } = {}): string {
    if (opts.fit) return this.renderFit(key, obj, opts);
    const prev = obj.parent;
    const pp = obj.position.clone(), pr = obj.rotation.clone();
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, opts.yaw ?? 0.6, 0);
    this.scene.add(obj);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj, true);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    if (opts.lookY !== undefined) c.y = box.min.y + size.y * opts.lookY;
    const r = Math.max(size.x, size.y * 1.1, size.z) * (opts.fill ?? 1);
    const pitch = opts.pitch ?? 0.5;
    const dist = r / Math.tan((this.cam.fov * Math.PI) / 360) * 0.62;
    this.cam.position.set(c.x, c.y + Math.sin(pitch) * dist, c.z + Math.cos(pitch) * dist);
    this.cam.lookAt(c);
    this.cam.near = dist * 0.05;
    this.cam.far = dist * 6;
    this.cam.updateProjectionMatrix();
    const r0 = this.renderer;
    const prevRT = r0.getRenderTarget();
    const prevClear = r0.getClearColor(new THREE.Color());
    const prevAlpha = r0.getClearAlpha();
    const sm = r0.shadowMap.enabled;
    r0.shadowMap.enabled = false;
    r0.setRenderTarget(this.rt);
    r0.setClearColor(new THREE.Color(opts.bg ?? '#2a2219'), 1);
    r0.clear();
    r0.render(this.scene, this.cam);
    const px = new Uint8Array(this.W * this.H * 4);
    r0.readRenderTargetPixels(this.rt, 0, 0, this.W, this.H, px);
    r0.setRenderTarget(prevRT);
    r0.setClearColor(prevClear, prevAlpha);
    r0.shadowMap.enabled = sm;
    this.scene.remove(obj);
    obj.position.copy(pp);
    obj.rotation.copy(pr);
    if (prev) prev.add(obj);
    // vira verticalmente (WebGL lê de baixo para cima)
    const ctx = this.canvas.getContext('2d')!;
    const img = ctx.createImageData(this.W, this.H);
    for (let y = 0; y < this.H; y++) img.data.set(px.subarray((this.H - 1 - y) * this.W * 4, (this.H - y) * this.W * 4), y * this.W * 4);
    ctx.putImageData(img, 0, 0);
    // vinheta suave
    const g = ctx.createRadialGradient(this.W / 2, this.H / 2, this.H * 0.35, this.W / 2, this.H / 2, this.W * 0.7);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.W, this.H);
    const url = this.canvas.toDataURL('image/jpeg', 0.86);
    this.cache.set(key, url);
    return url;
  }

  private renderFit(key: string, obj: THREE.Object3D, opts: { yaw?: number; pitch?: number; bg?: string; square?: boolean; trim?: number }): string {
    const prev = obj.parent;
    const pp = obj.position.clone(), pr = obj.rotation.clone();
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, opts.yaw ?? 0.6, 0);
    this.scene.add(obj);
    obj.updateMatrixWorld(true);
    // enquadramento folgado: tudo cabe na imagem; o recorte vem depois
    const box = new THREE.Box3().setFromObject(obj, true);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z) * 1.9;
    const pitch = opts.pitch ?? 0.3;
    const dist = (r / 2) / Math.tan((this.cam.fov * Math.PI) / 360);
    this.cam.aspect = this.FW / this.FH;
    this.cam.position.set(c.x, c.y + Math.sin(pitch) * dist, c.z + Math.cos(pitch) * dist);
    this.cam.lookAt(c);
    this.cam.near = dist * 0.05;
    this.cam.far = dist * 6;
    this.cam.updateProjectionMatrix();
    const r0 = this.renderer;
    const prevRT = r0.getRenderTarget();
    const prevClear = r0.getClearColor(new THREE.Color());
    const prevAlpha = r0.getClearAlpha();
    const sm = r0.shadowMap.enabled;
    r0.shadowMap.enabled = false;
    r0.setRenderTarget(this.fitRT);
    r0.setClearColor(0x000000, 0);
    r0.clear();
    r0.render(this.scene, this.cam);
    const W = this.FW, H = this.FH;
    const px = new Uint8Array(W * H * 4);
    r0.readRenderTargetPixels(this.fitRT, 0, 0, W, H, px);
    r0.setRenderTarget(prevRT);
    r0.setClearColor(prevClear, prevAlpha);
    r0.shadowMap.enabled = sm;
    this.cam.aspect = 4 / 3;
    this.cam.updateProjectionMatrix();
    this.scene.remove(obj);
    obj.position.copy(pp);
    obj.rotation.copy(pr);
    if (prev) prev.add(obj);
    // imagem com transparência (de cabeça para cima) + contagem de pixels por linha/coluna
    const sctx = this.src.getContext('2d')!;
    const img = sctx.createImageData(W, H);
    const rows = new Uint32Array(H), cols = new Uint32Array(W);
    const on = (x: number, y: number) => px[((H - 1 - y) * W + x) * 4 + 3] > 40;
    for (let y = 0; y < H; y++) {
      const sy = H - 1 - y;
      img.data.set(px.subarray(sy * W * 4, (sy + 1) * W * 4), y * W * 4);
      for (let x = 0; x < W; x++) if (on(x, y)) rows[y]++;
    }
    sctx.putImageData(img, 0, 0);
    // limites do conteúdo: parte do "corpo" (linhas largas) e cresce para cima/baixo enquanto as linhas
    // continuarem com largura mínima (`trim`); pontas finas (haste da lança) interrompem e ficam de fora
    const span = (a: Uint32Array, k: number) => {
      let m = 0;
      for (const v of a) m = Math.max(m, v);
      const core = m * 0.25, th = Math.max(1, m * k);
      let lo = 0, hi = a.length - 1;
      while (lo < hi && a[lo] < core) lo++;
      while (hi > lo && a[hi] < core) hi--;
      while (lo > 0 && a[lo - 1] >= th) lo--;
      while (hi < a.length - 1 && a[hi + 1] >= th) hi++;
      return [lo, hi + 1];
    };
    let [y0, y1] = span(rows, opts.trim ?? 0.06);
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) if (on(x, y)) cols[x]++;
    let [x0, x1] = span(cols, 0.02);
    if (y1 - y0 < 4 || x1 - x0 < 4) [x0, x1, y0, y1] = [0, W, 0, H];
    // margem e proporção da saída, centralizado
    const OW = opts.square ? 160 : this.W, OH = opts.square ? 160 : this.H;
    let cw = (x1 - x0) * 1.12, ch = (y1 - y0) * 1.12;
    if (cw / ch > OW / OH) ch = (cw * OH) / OW;
    else cw = (ch * OW) / OH;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const out = document.createElement('canvas');
    out.width = OW;
    out.height = OH;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = opts.bg ?? '#2a2219';
    ctx.fillRect(0, 0, OW, OH);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.src, cx - cw / 2, cy - ch / 2, cw, ch, 0, 0, OW, OH);
    const g = ctx.createRadialGradient(OW / 2, OH / 2, OH * 0.35, OW / 2, OH / 2, Math.max(OW, OH) * 0.7);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, OW, OH);
    const url = out.toDataURL('image/jpeg', 0.88);
    this.cache.set(key, url);
    return url;
  }
}
