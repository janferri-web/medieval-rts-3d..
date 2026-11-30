import * as THREE from 'three';
import { loadQuality, QualitySettings } from './Quality';
import { loadGameTextures, GameTextures } from './Assets';
import { generateWorld } from '../world/MapGenerator';
import type { WorldMap } from '../world/WorldMap';
import { MAP } from '../world/MapConfig';
import { createTerrain } from '../render/Terrain';
import { createEnvironment, createSkyDome, SKY_COLORS } from '../render/Sky';
import { Lighting } from '../render/Lighting';
import { Water } from '../render/Water';
import { globalUniforms } from '../render/GlobalUniforms';
import { ChunkGrid } from '../render/InstancedLayer';
import { VegetationSystem } from '../vegetation/VegetationSystem';
import { RTSCamera } from '../camera/RTSCamera';
import { InputController } from '../input/InputController';
import { Hud, LoadingScreen } from '../ui/Hud';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Ponto central do jogo: cria renderizador, mundo, sistemas visuais e o loop.
 * Futuros sistemas (unidades, construções, IA...) devem ser registrados aqui como
 * módulos independentes que leem o WorldMap.
 */
export class Game {
  readonly q: QualitySettings;
  renderer!: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  world!: WorldMap;
  tex!: GameTextures;
  rts!: RTSCamera;
  input!: InputController;
  lighting!: Lighting;
  water!: Water;
  vegetation!: VegetationSystem;
  grid!: ChunkGrid;
  hud!: Hud;
  private timer = new THREE.Timer();
  private elapsed = 0;
  private lastCamKey = '';
  ready = false;

  constructor(private container: HTMLElement) {
    this.q = loadQuality();
  }

  async init() {
    const loading = new LoadingScreen();
    try {
      await this.setup(loading);
    } catch (e) {
      console.error(e);
      loading.error(`Erro ao iniciar: ${(e as Error).message}`);
      throw e;
    }
    loading.hide();
  }

  private async setup(loading: LoadingScreen) {
    const q = this.q;
    loading.set(0.02, 'Iniciando renderizador…');
    const renderer = new THREE.WebGLRenderer({ antialias: q.antialias, powerPreference: 'high-performance', stencil: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = q.shadowMapSize > 0;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.container.appendChild(renderer.domElement);
    // alpha-to-coverage só faz sentido com MSAA efetivo; sem ele vira pontilhado
    const gl = renderer.getContext();
    const samples = gl.getParameter(gl.SAMPLES) as number;
    if (!samples) q.antialias = false;
    console.info(`[render] WebGL2, MSAA ${samples}x, qualidade ${q.level}`);
    this.renderer = renderer;
    this.resize();

    loading.set(0.05, 'Carregando texturas…');
    this.tex = await loadGameTextures(q, (p) => loading.set(0.05 + p * 0.35, 'Carregando texturas…'));
    globalUniforms.uNoise.value = this.tex.noise;

    loading.set(0.42, 'Gerando relevo…');
    await nextFrame();
    this.world = generateWorld();

    loading.set(0.55, 'Modelando terreno e lago…');
    await nextFrame();
    const scene = this.scene;
    scene.background = SKY_COLORS.horizon.clone();
    scene.environment = createEnvironment(renderer);
    scene.environmentIntensity = 0.55;
    scene.fog = new THREE.Fog(new THREE.Color(0.62, 0.71, 0.78), 150, 900);
    scene.add(createSkyDome());
    scene.add(createTerrain(this.world, this.tex, q));
    this.water = new Water(this.world, this.tex, q);
    scene.add(this.water.mesh);
    this.lighting = new Lighting(scene, q);

    loading.set(0.65, 'Plantando a floresta boreal…');
    await nextFrame();
    this.grid = new ChunkGrid((x, z) => this.world.heightAt(x, z));
    this.vegetation = new VegetationSystem(this.world, this.grid, this.tex, q);
    this.vegetation.build();
    scene.add(this.vegetation.group);

    loading.set(0.85, 'Preparando câmera…');
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this.rts = new RTSCamera(aspect, (x, z) => this.world.heightAt(x, z));
    this.rts.target.set(-20, 0, 30);
    this.rts.update(0, false);
    this.input = new InputController(renderer.domElement, this.rts);
    this.hud = new Hud(q.level);
    window.addEventListener('resize', () => this.resize());
    this.resize();

    loading.set(0.92, 'Compilando shaders…');
    await nextFrame();
    this.grid.update(this.rts.camera);
    this.vegetation.update();
    this.lighting.update(this.rts.target, this.rts.viewExtent());
    renderer.compile(scene, this.rts.camera);
    // aguarda as texturas subirem para a GPU (evita travadas no primeiro frame)
    this.renderFrame(0);
    loading.set(1, 'Pronto');
    renderer.setAnimationLoop(() => this.tick());
    this.ready = true;
  }

  resize() {
    const r = this.renderer;
    if (!r) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const pr = Math.min(window.devicePixelRatio * this.q.renderScale, this.q.maxPixelRatio);
    r.setPixelRatio(pr);
    r.setSize(w, h, false);
    if (this.rts) {
      this.rts.camera.aspect = w / Math.max(1, h);
      this.rts.camera.updateProjectionMatrix();
    }
    this.water?.setSize(w * pr, h * pr);
  }

  private tick() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.renderFrame(dt);
  }

  renderFrame(dt: number) {
    this.elapsed += dt;
    globalUniforms.uTime.value = this.elapsed;
    // vento com rajadas lentas
    globalUniforms.uWind.value.z = 0.9 + 0.35 * Math.sin(this.elapsed * 0.13) + 0.15 * Math.sin(this.elapsed * 0.41);

    this.input.update(dt);
    this.rts.update(dt, this.input.dragging);
    const cam = this.rts.camera;

    // culling/LOD só quando a câmera muda
    const key = `${cam.position.x.toFixed(1)},${cam.position.y.toFixed(1)},${cam.position.z.toFixed(1)},${cam.aspect.toFixed(3)}`;
    if (key !== this.lastCamKey) {
      this.lastCamKey = key;
      this.grid.update(cam);
      this.vegetation.update();
    }
    this.lighting.update(this.rts.target, this.rts.viewExtent());
    const d = this.rts.distance;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = d * 1.4 + 60;
    fog.far = d * 4 + 700;

    this.renderer.shadowMap.needsUpdate = true;
    if (this.q.waterReflection) {
      this.water.renderReflection(this.renderer, this.scene, cam, this.vegetation.layers.filter((l) => l.name.startsWith('ground.')).map((l) => l.group));
      this.renderer.shadowMap.needsUpdate = false;
    }
    this.renderer.render(this.scene, cam);

    this.hud?.update(dt, () => {
      const i = this.renderer.info;
      return `qualidade: ${this.q.level}\ndraw calls: ${i.render.calls}\ntriângulos: ${(i.render.triangles / 1000).toFixed(0)}k\nzoom: ${this.rts.zoom.toFixed(2)}\nalvo: ${this.rts.target.x.toFixed(0)}, ${this.rts.target.z.toFixed(0)}`;
    });
  }

  /** Utilitário para testes/screenshots automatizados. */
  setView(x: number, z: number, zoom: number) {
    this.rts.target.set(x, this.rts.target.y, z);
    this.rts.zoom = this.rts.zoomGoal = zoom;
    this.rts.velocity.set(0, 0);
    for (let i = 0; i < 60; i++) this.rts.update(1 / 30, false);
  }
}

export { MAP };
