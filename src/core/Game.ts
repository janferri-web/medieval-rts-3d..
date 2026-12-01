import * as THREE from 'three';
import { loadQuality, QualitySettings } from './Quality';
import { loadGameTextures, GameTextures } from './Assets';
import { generateWorld } from '../world/MapGenerator';
import type { WorldMap } from '../world/WorldMap';
import { MAP } from '../world/MapConfig';
import { TerrainSystem } from '../render/Terrain';
import { createEnvironment, createSkyDome, SKY_COLORS } from '../render/Sky';
import { Lighting } from '../render/Lighting';
import { Water } from '../render/Water';
import { createFarMountains } from '../render/FarMountains';
import { globalUniforms } from '../render/GlobalUniforms';
import { ChunkGrid } from '../render/InstancedLayer';
import { VegetationSystem } from '../vegetation/VegetationSystem';
import { RTSCamera } from '../camera/RTSCamera';
import { InputController } from '../input/InputController';
import { Hud, LoadingScreen } from '../ui/Hud';
import { Castle } from '../buildings/Castle';
import { DepositSystem } from '../resources/Deposits';
import { ANDES_LAKE, CASTLE_SITE } from '../world/MapConfig';
import { CharacterAssets, ALL_VARIANTS } from '../units/CharacterAssets';
import { EquipmentMaterials } from '../units/Equipment';
import { NavGrid } from '../game/NavGrid';
import { Particles } from '../fx/Particles';
import { Economy, RESOURCE_TYPES } from '../game/Economy';
import { WorkContext } from '../units/WorkContext';
import { UnitManager } from '../units/UnitManager';
import { GameUI } from '../ui/GameUI';
import type { Worker } from '../units/Worker';
import { Unit } from '../units/Unit';
import type { Soldier } from '../units/Soldier';
import { NavalWorld } from '../naval/NavalWorld';
import { Sfx } from '../fx/Sfx';
import type { Target } from '../combat/Targets';
import { CombatSystem } from '../combat/CombatSystem';
import { InvasionScenario } from '../naval/Invasion';
import { NavalPanel } from '../ui/NavalPanel';
import { FarmSystem } from '../farm/FarmSystem';
import { FarmerBehavior } from '../farm/Farmer';
import { FarmPanel } from '../ui/FarmPanel';
import type { Field } from '../farm/Field';
import { CROP_IDS } from '../farm/CropTypes';
import { SheepRenderer } from '../animals/SheepRenderer';
import { Herd } from '../animals/Herd';
import { ShepherdRole } from '../animals/Shepherd';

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
  terrain!: TerrainSystem;
  vegetation!: VegetationSystem;
  grid!: ChunkGrid;
  hud!: Hud;
  castle!: Castle;
  deposits!: DepositSystem;
  readonly kingdomColor = new THREE.Color('#2f4f9a');
  characters!: CharacterAssets;
  nav!: NavGrid;
  fx!: Particles;
  economy = new Economy();
  work!: WorkContext;
  units!: UnitManager;
  ui!: GameUI;
  private uiTimer = 0;
  naval!: NavalWorld;
  combat!: CombatSystem;
  scenario!: InvasionScenario;
  navPanel!: NavalPanel;
  farm!: FarmSystem;
  farmPanel!: FarmPanel;
  private selectedField: Field | null = null;
  sheepRenderer!: SheepRenderer;
  readonly herds: Herd[] = [];
  private pastureRing!: THREE.LineLoop;
  readonly sfx = new Sfx();
  /** escala de tempo da simulação (pausa/câmera lenta) */
  timeScale = 1;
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
    this.terrain = new TerrainSystem(this.world, this.tex, q);
    scene.add(this.terrain.group);
    this.water = new Water(this.world, this.tex, q);
    scene.add(this.water.mesh);
    // lago andino: mesmo material do lago principal
    scene.add(new Water(this.world, this.tex, q, { dist: this.world.lake2Distance, level: this.world.lake2Level, name: 'water.andes' }).mesh);
    scene.add(createFarMountains(this.world));
    this.lighting = new Lighting(scene, q);

    loading.set(0.6, 'Erguendo o Castelo Real…');
    await nextFrame();
    this.castle = new Castle(
      { ...this.tex.castle, bark: [this.tex.barkAlbedo, this.tex.barkNormal] },
      new THREE.Vector3(CASTLE_SITE.x, this.world.padHeights[0], CASTLE_SITE.z),
      this.kingdomColor,
    );
    scene.add(this.castle.group);
    this.deposits = new DepositSystem(this.world, this.tex);
    scene.add(this.deposits.group);

    loading.set(0.65, 'Plantando a floresta boreal…');
    await nextFrame();
    this.grid = new ChunkGrid((x, z) => this.world.heightAt(x, z));
    this.vegetation = new VegetationSystem(this.world, this.grid, this.tex, q);
    this.vegetation.build();
    scene.add(this.vegetation.group);

    loading.set(0.78, 'Carregando personagens…');
    this.characters = new CharacterAssets();
    await this.characters.load(ALL_VARIANTS, q.anisotropy, (p) => loading.set(0.78 + p * 0.06, 'Carregando personagens…'));
    this.setupGameplay();

    loading.set(0.84, 'Preparando a frota…');
    await nextFrame();
    this.naval = new NavalWorld(this.world, this.tex.castle.wood, this.tex.noise, this.fx, this.sfx, {
      landTargets: () => this.landTargets(),
      buildings: () => this.buildingTargets(),
      onGroundImpact: (p, k) => this.groundImpact(p, k),
    }, q.level === 'low' ? 500 : q.level === 'medium' ? 800 : 1100);
    this.scene.add(this.naval.group);
    this.combat = new CombatSystem(() => this.units.units, this.naval, this.sfx);
    this.combat.buildings = [this.castle];
    this.castle.onHitFx = (p) => this.naval.fx.emit('dust', p.x, p.y, p.z, 3, { spread: 1 });
    this.scenario = new InvasionScenario({ naval: this.naval, units: this.units, combat: this.combat, castle: this.castle });
    this.navPanel = new NavalPanel(this.scenario);
    this.navPanel.onSpeed = (s) => (this.timeScale = s);
    this.setupFarm();
    // passos na água rasa (desembarque, riachos, bofedales): respingos e ondas circulares
    Unit.onWade = (u, d) => {
      const y = u.pos.y + d;
      this.naval.fx.emit('spray', u.pos.x, y, u.pos.z, 2, { vy: 1.2, spread: 0.25, size: 0.6 });
      this.naval.decals.ring(u.pos.x, y + 0.02, u.pos.z, 0.15, 0.9 + d, 1.1, 0.45);
    };

    loading.set(0.85, 'Preparando câmera…');
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this.rts = new RTSCamera(aspect, (x, z) => this.world.heightAt(x, z));
    this.rts.target.set(CASTLE_SITE.x + 6, 0, CASTLE_SITE.z + 10);
    this.rts.update(0, false);
    this.input = new InputController(renderer.domElement, this.rts);
    this.input.onTap = (ndc) => this.handleTap(ndc);
    renderer.domElement.addEventListener('pointerdown', () => this.sfx.unlock(), { once: true });
    this.hud = new Hud(q.level);
    this.hud.onCompass = () => {
      // volta ao norte pelo caminho mais curto
      const y = this.rts.yawGoal;
      this.rts.yawGoal = Math.round(y / (Math.PI * 2)) * Math.PI * 2;
      this.rts.tiltGoal = 0;
    };
    this.hud.onRotate = (dir) => this.rts.rotateBy((dir * Math.PI) / 4);
    window.addEventListener('resize', () => this.resize());
    this.resize();

    loading.set(0.92, 'Compilando shaders…');
    await nextFrame();
    this.rts.camera.updateMatrixWorld(true);
    this.terrain.warmup(this.rts.camera);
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

  /** Navegação, economia, trabalhadores e guerreiros. */
  private setupGameplay() {
    const w = this.world;
    this.nav = new NavGrid(w);
    for (const t of this.vegetation.trees.values()) {
      const p = new THREE.Vector3().setFromMatrixPosition(t.matrix);
      this.nav.disc(p.x, p.z, Math.max(0.5, t.trunkRadius * 2), 1);
    }
    for (const r of w.resources) if (r.kind === 'stone') this.nav.disc(r.x, r.z, r.radius * 0.8, 1);
    for (const o of this.castle.obstacles) this.nav.rect(o.minX, o.maxX, o.minZ, o.maxZ, 1);
    for (const d of this.deposits.deposits) for (const b of d.blockers) this.nav.disc(b.x, b.z, b.r, 1);
    const eq = new EquipmentMaterials(this.tex.barkAlbedo, this.tex.barkNormal, this.kingdomColor);
    this.fx = new Particles((x, z) => w.heightAt(x, z));
    this.scene.add(this.fx.group);
    this.work = new WorkContext(w, this.nav, this.vegetation, this.castle, this.deposits, this.fx, this.economy, eq);
    this.scene.add(this.work.group);
    this.units = new UnitManager(this.characters, eq, this.nav, w, this.work, this.kingdomColor);
    this.scene.add(this.units.group);
    this.ui = new GameUI();
    this.economy.onChange((r, v) => this.ui.setResource(r, v));
    for (const r of RESOURCE_TYPES) this.ui.setResource(r, 0);
    this.units.onSelect = (u) => this.ui.showUnit(u);
    this.ui.onDemo = (a) => {
      const u = this.units.selected;
      if (u && u.kind !== 'worker') (u as Soldier).demo(a);
    };
    // demonstração inicial: 2 trabalhadores por recurso + 2 espadachins + 2 lanceiros
    const c = CASTLE_SITE;
    const spawn: [Parameters<UnitManager['spawnWorker']>[0], number, number, 'wood' | 'gold' | 'iron' | 'clay', string][] = [
      ['worker_m_a', c.x + 16, c.z + 10, 'wood', 'Bjorn'],
      ['worker_m_b', c.x + 18, c.z + 11, 'wood', 'Aleksei'],
      ['worker_f_a', c.x + 14, c.z + 12, 'gold', 'Ingrid'],
      ['worker_m_a', c.x + 20, c.z + 12, 'gold', 'Tobias'],
      ['worker_m_b', c.x + 12, c.z + 11, 'iron', 'Matvei'],
      ['worker_f_b', c.x + 22, c.z + 10, 'iron', 'Sigrid'],
      ['worker_f_a', c.x + 16, c.z + 14, 'clay', 'Marta'],
      ['worker_f_b', c.x + 19, c.z + 15, 'clay', 'Yara'],
    ];
    for (const [v, x, z, job, name] of spawn) this.units.spawnWorker(v, x, z, job, name);
    this.units.spawnSoldier('swordsman', c.x - 3, c.z + 13, 'Rurik');
    this.units.spawnSoldier('swordsman', c.x - 1, c.z + 14.5, 'Haldor');
    this.units.spawnSoldier('spearman', c.x + 2.5, c.z + 13, 'Erland');
    this.units.spawnSoldier('spearman', c.x + 4.5, c.z + 14.5, 'Vidar');
  }

  /** Lavouras: sistema, painel e fábrica do comportamento agrícola dos trabalhadores. */
  private setupFarm() {
    this.farm = new FarmSystem(this.world, this.nav, this.terrain, this.vegetation, this.tex, this.q, this.renderer);
    this.scene.add(this.farm.group);
    for (const u of this.units.units) this.prepWorker(u as Worker);
    const p = (this.farmPanel = new FarmPanel());
    p.onSpeed = (s) => (this.timeScale = s);
    p.onCancel = () => this.farm.hidePreview();
    p.onConfirm = () => {
      const m = p.mode;
      const f = this.farm.previewField;
      if (m?.kind === 'crop' && f) {
        const nf = f.valid ? this.farm.createField(m.crop, f.cx, f.cz) : null;
        if (nf) {
          p.setStatus(`Campo de ${nf.crop.name.toLowerCase()} criado. Selecione um trabalhador e toque no campo para enviá-lo.`);
          this.selectedField = nf;
          p.mode = null;
        } else p.setStatus(`<span style="color:#f19a80">Área inválida:</span> ${f.reasons.join(', ')}`);
      }
    };
    p.onDemo = () => this.farmDemo();
    // rebanhos
    this.sheepRenderer = new SheepRenderer();
    this.scene.add(this.sheepRenderer.group);
    const rg = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, () => new THREE.Vector3()));
    this.pastureRing = new THREE.LineLoop(rg, new THREE.LineBasicMaterial({ color: 0xbfe08a, transparent: true, opacity: 0.85, depthTest: false }));
    this.pastureRing.visible = false;
    this.pastureRing.renderOrder = 7;
    this.pastureRing.frustumCulled = false;
    this.scene.add(this.pastureRing);
    p.onMode = () => (this.pastureRing.visible = false);
    this.onPastureTap = (pt) => {
      this.showPasture(pt, 26);
      const sel = this.units.selected;
      // rebanho existente: o pastor (ou o trabalhador selecionado) conduz o rebanho até lá
      const h = this.herds.reduce<Herd | null>((a, b) => (!a || b.center.distanceTo(pt) < a.center.distanceTo(pt) ? b : a), null);
      if (h) {
        let shep = this.units.units.find((u) => (u as Worker).role instanceof ShepherdRole && ((u as Worker).role as ShepherdRole).herd === h) as Worker | undefined;
        if (!shep && sel && sel.kind === 'worker') {
          shep = sel as Worker;
          shep.setRole(new ShepherdRole(shep, h, this.castle, this.economy, this.fx));
        }
        if (shep) {
          (shep.role as ShepherdRole).conduct(pt);
          p.setStatus('O pastor conduz o rebanho para a nova área de pastoreio.');
        } else {
          h.pasture.copy(pt);
          p.setStatus('Área de pastoreio definida. Selecione um trabalhador para ser o pastor.');
        }
      } else {
        const nh = this.addHerd(pt, 16);
        if (sel && sel.kind === 'worker') (sel as Worker).setRole(new ShepherdRole(sel as Worker, nh, this.castle, this.economy, this.fx));
        p.setStatus('Novo rebanho de ovelhas na área de pastoreio.');
      }
      p.mode = null;
    };
  }

  addHerd(at: THREE.Vector3, n: number) {
    const h = new Herd(this.world, this.sheepRenderer, at, n, 11 + this.herds.length * 7);
    this.herds.push(h);
    return h;
  }

  private showPasture(c: THREE.Vector3, r: number) {
    const pos = this.pastureRing.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      pos.setXYZ(i, x, this.world.heightAt(x, z) + 0.15, z);
    }
    pos.needsUpdate = true;
    this.pastureRing.visible = true;
  }

  /** Atualiza rebanhos (simulação) e envia o estado visual das ovelhas. */
  private updateHerds(dt: number, cam: THREE.Camera) {
    if (!this.herds.length) return;
    const threats = this.units.units
      .filter((u) => !u.dead && !u.carrier)
      .map((u) => ({ x: u.pos.x, z: u.pos.z, speed: u.speed, shepherd: (u as Worker).role instanceof ShepherdRole }));
    for (const h of this.herds) h.update(dt, threats, (cam as THREE.PerspectiveCamera).position);
    this.sheepRenderer.update(this.herds.flatMap((h) => h.sheep), cam);
  }

  prepWorker(w: Worker) {
    if (w.kind !== 'worker') return;
    w.makeFarmerFor = (f) => new FarmerBehavior(w, f, this.farm, this.castle, this.economy, this.fx, this.work.group);
  }

  /** Demonstração: quatro campos (um por cultura) em estágios diferentes e trabalhadores em cada um. */
  farmDemo() {
    const sites = this.farm.findSites(7, { x0: -440, x1: -262, z0: -90, z1: 150 });
    const variants = ['worker_m_a', 'worker_f_a', 'worker_m_b', 'worker_f_b'] as const;
    const names = ['Quispe', 'Mamani', 'Huanca', 'Condori', 'Ticona', 'Apaza', 'Choque', 'Yupanqui'];
    let n = 0;
    CROP_IDS.forEach((crop, i) => {
      // a fava precisa de água por perto: tenta primeiro os locais mais próximos do lago andino
      const order = crop === 'fava' ? [...sites].sort((a, b) => Math.hypot(a.x - ANDES_LAKE.x, a.z - ANDES_LAKE.z) - Math.hypot(b.x - ANDES_LAKE.x, b.z - ANDES_LAKE.z)) : sites;
      let f: ReturnType<FarmSystem['createField']> = null;
      for (const s of order) {
        f = this.farm.createField(crop, s.x, s.z);
        if (f) {
          sites.splice(sites.indexOf(s), 1);
          break;
        }
      }
      if (!f) return;
      // estágios variados para ver todo o ciclo de uma vez
      if (crop === 'quinoa') this.farm.fastForward(f, 0.82);
      if (crop === 'barley') this.farm.fastForward(f, 1.08);
      if (crop === 'fava') this.farm.fastForward(f, 0.45);
      for (let k = 0; k < 2; k++) {
        const v = variants[(i * 2 + k) % 4];
        const w = this.units.spawnWorker(v, f.cx + f.e.x * (k ? 1 : -1) * (f.R + 2), f.cz + f.e.y * (k ? 1 : -1) * (f.R + 2), 'wood', names[n++ % names.length]);
        this.prepWorker(w);
        w.setRole(w.makeFarmerFor!(f));
      }
    });
    this.selectedField = this.farm.fields[0] ?? null;
    // rebanho no pasto junto ao lago andino, com um pastor
    const pas = this.farm.findSites(1, { x0: -420, x1: -330, z0: 10, z1: 90 })[0] ?? { x: -360, z: 40 };
    const h = this.addHerd(new THREE.Vector3(pas.x, 0, pas.z), 22);
    const shep = this.units.spawnWorker('worker_m_b', pas.x + 8, pas.z + 6, 'wood', 'Pastor Ccama');
    this.prepWorker(shep);
    shep.setRole(new ShepherdRole(shep, h, this.castle, this.economy, this.fx));
    this.farmPanel.setStatus(`Demonstração: ${this.farm.fields.length} campos, ${n} agricultores e um rebanho de ${h.sheep.length} ovelhas com pastor.`);
  }

  /** Alvos terrestres (unidades) para projéteis e flechas. */
  landTargets(): (Target & { pos: THREE.Vector3 })[] {
    return this.units.units.filter((u) => !u.dead);
  }
  private bTargets: { target: Target; minX: number; maxX: number; minZ: number; maxZ: number; top: number }[] | null = null;
  buildingTargets(): { target: Target; minX: number; maxX: number; minZ: number; maxZ: number; top: number }[] {
    if (!this.bTargets) {
      const base = this.castle.group.position.y;
      this.bTargets = this.castle.obstacles.map((o) => ({ target: this.castle, ...o, top: base + 15 }));
    }
    return this.castle.alive ? this.bTargets : [];
  }
  /** Impacto de bala no solo: pode derrubar árvores próximas. */
  private groundImpact(p: THREE.Vector3, k: number) {
    if (k < 0.9 || Math.random() > 0.5) return;
    for (const t of this.vegetation.trees.values()) {
      const tp = new THREE.Vector3().setFromMatrixPosition(t.matrix);
      if (Math.hypot(tp.x - p.x, tp.z - p.z) < 1.6 + k && !this.work.fallen.has(t.resourceId)) {
        const ft = this.work.falling(t);
        for (let i = 0; i < 20 && ft.state === 'standing'; i++) ft.hit(p);
        break;
      }
    }
  }

  /** Toque: seleciona unidade; com unidade selecionada, indica destino ou recurso. */
  private handleTap(ndc: THREE.Vector2) {
    const cam = this.rts.camera;
    // modo de posicionamento de campo / pasto
    const mode = this.farmPanel?.mode;
    if (mode) {
      const p = this.groundPick(ndc);
      if (!p) return;
      if (mode.kind === 'crop') {
        const f = this.farm.showPreview(mode.crop, p.x, p.z);
        this.farmPanel.setStatus(f.valid ? `Área válida (${f.area} m², ${f.plants.length} plantas). Toque em <b>Confirmar</b>.` : `<span style="color:#f19a80">Inválida:</span> ${f.reasons.join(', ')}`);
      } else this.onPastureTap?.(p);
      return;
    }
    const hit = this.units.pick(ndc, cam, cam.aspect);
    const ship = hit ? null : this.scenario.pickShip(ndc, cam, cam.aspect);
    if (ship) {
      this.units.select(null);
      this.scenario.select(ship === this.scenario.selectedShip ? null : ship);
      this.navPanel.refresh();
      return;
    }
    if (hit) this.scenario.select(null);
    if (hit) {
      this.units.select(hit === this.units.selected ? null : hit);
      return;
    }
    const sel = this.units.selected;
    if (!sel) return;
    const p = this.groundPick(ndc);
    if (!p) return;
    if (sel.kind === 'worker') {
      const wk = sel as Worker;
      // campo tocado: o trabalhador vai cultivá-lo
      const fld = this.farm.fieldAt(p.x, p.z);
      if (fld && wk.makeFarmerFor) {
        this.selectedField = fld;
        return wk.setRole(wk.makeFarmerFor(fld));
      }
      // recurso tocado?
      for (const d of this.deposits.deposits) {
        if (d.center.distanceTo(p) < (d.kind === 'clay' ? 6 : 4.5) && !d.depleted) return wk.assign(d.kind, { deposit: d });
      }
      let bestT = null as null | ReturnType<typeof this.vegetation.trees.get>;
      let bd = 2.5;
      for (const t of this.vegetation.trees.values()) {
        const tp = new THREE.Vector3().setFromMatrixPosition(t.matrix);
        const d = Math.hypot(tp.x - p.x, tp.z - p.z);
        if (d < bd && t.height > 5) {
          bd = d;
          bestT = t;
        }
      }
      if (bestT) return wk.assign('wood', { tree: bestT });
      if (this.castle.yardCenter.distanceTo(p) < 8 && wk.job) return;
      wk.commandMove(p.x, p.z);
    } else (sel as Soldier).commandMove(p.x, p.z);
  }

  /** Ponto do terreno sob o toque (marcha ao longo do raio). */
  private groundPick(ndc: THREE.Vector2): THREE.Vector3 | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.rts.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let prev = o.clone();
    for (let t = 1; t < 600; t += 0.5) {
      const p = o.clone().addScaledVector(d, t);
      if (p.y <= this.world.heightAt(p.x, p.z)) {
        for (let k = 0; k < 6; k++) {
          const m = prev.clone().lerp(p, 0.5);
          if (m.y <= this.world.heightAt(m.x, m.z)) p.copy(m);
          else prev.copy(m);
        }
        return p;
      }
      prev = p;
    }
    return null;
  }

  /** texto extra do painel (rebanhos) */
  farmExtra(): string {
    return this.herds
      .map((h, i) => `🐑 Rebanho ${i + 1}: ${h.sheep.length} ovelhas (${h.sheep.filter((s) => s.age < 220).length} cordeiros) · lã pronta ${h.woolReady.length} · nascimentos ${h.births}`)
      .join('<br>');
  }
  onPastureTap?: (p: THREE.Vector3) => void;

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
    this.fx?.setViewportHeight(h * pr);
    this.naval?.fx.setViewportHeight(h * pr);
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
    // terreno: LOD/culling por chunk e construção progressiva das malhas que faltam
    this.terrain.update(cam, 2);
    this.lighting.update(this.rts.target, this.rts.viewExtent());
    this.hud.setHeading(this.rts.yaw);
    if (this.units) {
      const sdt = dt * this.timeScale;
      this.uiTimer += dt;
      this.naval.update(sdt);
      this.naval.updateLod(cam.position);
      this.scenario.update(sdt);
      this.farm.update(sdt, cam, dt);
      this.updateHerds(sdt, cam);
      this.combat.update(sdt);
      this.castle.update(sdt, this.naval.fx);
      // acompanhar o navio selecionado
      const fs = this.navPanel.follow ? this.scenario.selectedShip : null;
      if (fs) {
        const k = 1 - Math.exp(-dt * 3);
        this.rts.target.x += (fs.x - this.rts.target.x) * k;
        this.rts.target.z += (fs.z - this.rts.target.z) * k;
      }
      this.sfx.listener.x = this.rts.target.x;
      this.sfx.listener.z = this.rts.target.z;
      this.sfx.listener.dist = this.rts.distance;
      dt = sdt;
      this.units.update(dt, cam);
      this.work.update(dt);
      this.fx.update(dt);
      if (this.uiTimer > 0.25) {
        this.uiTimer = 0;
        this.ui.refresh(this.units.selected);
        this.navPanel.refresh();
        if (!this.farmPanel.el.querySelector('.navbody')!.hasAttribute('hidden')) this.farmPanel.showField(this.selectedField, this.farmExtra());
      }
    }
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

  /** Avança a simulação sem renderizar (testes automatizados). */
  simulate(seconds: number, dt = 1 / 30) {
    for (let t = 0; t < seconds; t += dt) {
      this.elapsed += dt;
      globalUniforms.uTime.value = this.elapsed;
      this.naval.update(dt);
      this.scenario.update(dt);
      this.farm.update(dt, this.rts.camera);
      this.updateHerds(dt, this.rts.camera);
      this.combat.update(dt);
      this.castle.update(dt, this.naval.fx);
      this.units.update(dt, this.rts.camera);
      this.work.update(dt);
      this.fx.update(dt);
    }
  }

  /** Utilitário para testes/screenshots automatizados. */
  setView(x: number, z: number, zoom: number) {
    this.rts.target.set(x, this.rts.target.y, z);
    this.rts.zoom = this.rts.zoomGoal = zoom;
    this.rts.velocity.set(0, 0);
    for (let i = 0; i < 60; i++) this.rts.update(1 / 30, false);
    this.rts.camera.updateMatrixWorld(true);
    this.terrain.warmup(this.rts.camera);
  }
}

export { MAP };
