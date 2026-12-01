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

  constructor(private renderer: THREE.WebGLRenderer, env: THREE.Texture | null) {
    this.rt = new THREE.WebGLRenderTarget(this.W, this.H, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.canvas.width = this.W;
    this.canvas.height = this.H;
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

  /** Renderiza `obj` enquadrado (vista 3/4 de cima, como no jogo) e guarda a imagem. */
  render(key: string, obj: THREE.Object3D, opts: { yaw?: number; pitch?: number; fill?: number; bg?: string; lookY?: number } = {}): string {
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
}
