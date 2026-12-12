import * as THREE from 'three';
import { clamp, damp, lerp } from '../utils/math';
import { FALCON_AREA, FALCON_STRAIT, MAP, MAP_STATE, PLAY_AREAS } from '../world/MapConfig';
import { IN_FALCON } from '../world/Region';

export interface RTSCameraConfig {
  /** Distâncias (m) do alvo nos três níveis de zoom: próximo, médio, distante. */
  distances: [number, number, number];
  /** Inclinação (graus acima do horizonte) em cada nível. */
  pitches: [number, number, number];
  fov: number;
  /** Limite do alvo (meia-largura em m). */
  bounds: number;
}

const DEFAULT: RTSCameraConfig = {
  distances: [32, 62, 125],
  pitches: [44, 51, 58],
  fov: 38,
  bounds: MAP.playHalf - 8,
};

/**
 * Câmera de estratégia: perspectiva inclinada com orientação fixa (olhando para o norte),
 * zoom contínuo entre 3 níveis com encaixe suave, ancorado no ponto do gesto.
 */
export class RTSCamera {
  readonly camera: THREE.PerspectiveCamera;
  readonly cfg: RTSCameraConfig;
  /** Ponto de foco no chão. */
  readonly target = new THREE.Vector3(0, 0, 0);
  /** Zoom contínuo: 0 = próximo, 0.5 = médio, 1 = distante. */
  zoom = 0.5;
  /** giro horizontal da câmera (rad); 0 = olhando para o norte */
  yaw = 0;
  yawGoal = 0;
  /** inclinação extra escolhida pelo jogador (graus; negativo = mais rasante) */
  tilt = 0;
  tiltGoal = 0;
  zoomGoal = 0.5;
  /** Âncora do zoom animado (coordenadas normalizadas de tela). */
  private anchorNdc: THREE.Vector2 | null = null;
  private anchorWorld = new THREE.Vector3();
  readonly velocity = new THREE.Vector2();
  private smoothY = 0;
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(
    aspect: number,
    private heightAt: (x: number, z: number) => number,
    cfg: Partial<RTSCameraConfig> = {},
  ) {
    this.cfg = { ...DEFAULT, ...cfg };
    this.camera = new THREE.PerspectiveCamera(this.cfg.fov, aspect, 1, 2500);
    this.smoothY = this.groundHeight(0, 0);
    this.target.y = this.smoothY;
    this.apply();
  }

  static readonly LEVELS = [0, 0.5, 1];

  distanceFor(z: number): number {
    const [a, b, c] = this.cfg.distances;
    // interpolação geométrica por trecho (zoom perceptualmente uniforme)
    if (z <= 0.5) return a * Math.pow(b / a, clamp(z, -0.2, 0.5) / 0.5);
    return b * Math.pow(c / b, (clamp(z, 0.5, 1.2) - 0.5) / 0.5);
  }

  zoomForDistance(d: number): number {
    const [a, b, c] = this.cfg.distances;
    if (d <= b) return (Math.log(d / a) / Math.log(b / a)) * 0.5;
    return 0.5 + (Math.log(d / b) / Math.log(c / b)) * 0.5;
  }

  pitchFor(z: number): number {
    const [a, b, c] = this.cfg.pitches;
    const zz = clamp(z, 0, 1);
    const base = zz <= 0.5 ? lerp(a, b, zz / 0.5) : lerp(b, c, (zz - 0.5) / 0.5);
    return THREE.MathUtils.degToRad(clamp(base + this.tilt, 16, 86));
  }

  get distance() {
    return this.distanceFor(this.zoom);
  }

  /** Altura de referência do chão (a água conta como chão). */
  private groundHeight(x: number, z: number) {
    return Math.max(this.heightAt(x, z), MAP.waterLevel);
  }

  /** Posiciona a câmera a partir do estado atual (alvo + zoom). */
  apply() {
    const d = this.distanceFor(this.zoom);
    const pitch = this.pitchFor(this.zoom);
    const cam = this.camera;
    const hd = Math.cos(pitch) * d;
    cam.position.set(this.target.x + Math.sin(this.yaw) * hd, this.target.y + Math.sin(pitch) * d, this.target.z + Math.cos(this.yaw) * hd);
    // nunca atravessar o terreno: folga mínima acima do relevo sob/à volta da câmera
    let hMax = -1e9;
    for (let i = 0; i < 5; i++) {
      const ox = i === 1 ? 6 : i === 2 ? -6 : 0;
      const oz = i === 3 ? 6 : i === 4 ? -6 : 0;
      hMax = Math.max(hMax, this.groundHeight(cam.position.x + ox, cam.position.z + oz));
    }
    const minY = hMax + 6;
    if (cam.position.y < minY) cam.position.y = minY;
    cam.lookAt(this.target);
    cam.updateMatrixWorld(true);
  }

  /** Ponto do chão (plano na altura do alvo) sob uma coordenada NDC. */
  groundPoint(ndc: THREE.Vector2, out = new THREE.Vector3()): THREE.Vector3 | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    this.plane.constant = -this.target.y;
    return this.raycaster.ray.intersectPlane(this.plane, out);
  }

  /** Mantém o alvo dentro da união das áreas jogáveis (aldeia/lago, baía naval e território andino). */
  clampTarget() {
    const m = 8;
    const areas = IN_FALCON ? [...PLAY_AREAS] : [...PLAY_AREAS, { x0: 100, x1: 248, z0: -240, z1: -40 }];
    // Mar do Falcão: só depois de liberado (estreito + mar e ilha)
    if (IN_FALCON) void 0;
    else if (MAP_STATE.falconOpen) areas.push(FALCON_STRAIT);
    else areas.splice(FALCON_AREA, 1);
    let best = 1e18, bx = this.target.x, bz = this.target.z;
    for (const a of areas) {
      const x = clamp(this.target.x, a.x0 + m, a.x1 - m), z = clamp(this.target.z, a.z0 + m, a.z1 - m);
      const d = (x - this.target.x) ** 2 + (z - this.target.z) ** 2;
      if (d < best) {
        best = d;
        bx = x;
        bz = z;
      }
    }
    this.target.x = bx;
    this.target.z = bz;
  }

  /** Inicia uma transição de zoom ancorada em um ponto da tela. */
  zoomTo(goal: number, anchorNdc?: THREE.Vector2) {
    this.zoomGoal = clamp(goal, 0, 1);
    if (anchorNdc) {
      const p = this.groundPoint(anchorNdc, this.anchorWorld);
      this.anchorNdc = p ? anchorNdc.clone() : null;
    } else this.anchorNdc = null;
  }

  /** Mantém `world` sob `ndc` deslocando o alvo (usado por arrastar/pinçar). */
  keepUnder(world: THREE.Vector3, ndc: THREE.Vector2) {
    this.apply();
    const p = this.groundPoint(ndc, _tmp);
    if (!p) return;
    this.target.x += world.x - p.x;
    this.target.z += world.z - p.z;
    this.clampTarget();
    this.apply();
  }

  stopAnimation() {
    this.anchorNdc = null;
    this.zoomGoal = this.zoom;
  }

  /** Inclina a câmera (graus), limitada entre quase rasante e vista de cima. */
  tiltBy(deg: number, immediate = false) {
    this.tiltGoal = clamp(this.tiltGoal + deg, -32, 34);
    if (immediate) this.tilt = this.tiltGoal;
  }

  /** Gira em torno do ponto de foco (animado até `yawGoal`). */
  rotateBy(delta: number) {
    this.yawGoal += delta;
  }

  update(dt: number, dragging: boolean) {
    if (Math.abs(this.yawGoal - this.yaw) > 1e-4) this.yaw = damp(this.yaw, this.yawGoal, 10, dt);
    if (Math.abs(this.tiltGoal - this.tilt) > 1e-3) this.tilt = damp(this.tilt, this.tiltGoal, 10, dt);
    // inércia do deslocamento
    if (!dragging && this.velocity.lengthSq() > 1e-4) {
      this.target.x += this.velocity.x * dt;
      this.target.z += this.velocity.y * dt;
      this.velocity.multiplyScalar(Math.exp(-5.5 * dt));
    }
    // animação de zoom
    if (Math.abs(this.zoom - this.zoomGoal) > 1e-4) {
      this.zoom = damp(this.zoom, this.zoomGoal, 9, dt);
      if (Math.abs(this.zoom - this.zoomGoal) < 1e-4) this.zoom = this.zoomGoal;
      if (this.anchorNdc) this.keepUnder(this.anchorWorld, this.anchorNdc);
    } else this.anchorNdc = null;
    this.clampTarget();
    // altura do alvo suavizada (média local do relevo)
    const t = this.target;
    const r = 10;
    const h =
      (this.groundHeight(t.x, t.z) * 2 + this.groundHeight(t.x + r, t.z) + this.groundHeight(t.x - r, t.z) + this.groundHeight(t.x, t.z + r) + this.groundHeight(t.x, t.z - r)) /
      6;
    this.smoothY = damp(this.smoothY, h, 4, dt);
    this.target.y = this.smoothY;
    this.apply();
  }

  /** Meia-extensão aproximada da área visível no chão (para sombras). */
  viewExtent(): number {
    const d = this.distanceFor(this.zoom);
    return d * 0.95 + 18;
  }
}

const _tmp = new THREE.Vector3();
