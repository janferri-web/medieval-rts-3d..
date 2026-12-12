import { loadDraftCart } from '../campaign/CartModel';
import { Horse, loadHorseModels } from '../animals/HorseModel';
import * as THREE from 'three';
import { WorldStreamer } from './WorldStreamer';
import { CrossingTest } from '../naval/Crossing';

/** raio (m) dos setores carregados em terceira pessoa */
const HERO_STREAM_R = 420;
import { loadQuality, QualitySettings } from './Quality';
import { loadGameTextures, GameTextures } from './Assets';
import { generateWorld } from '../world/MapGenerator';
import type { WorldMap } from '../world/WorldMap';
import { MAP, MAP_STATE } from '../world/MapConfig';
import { IN_FALCON } from '../world/Region';
import { reserveSlip } from '../realm/RealmDressing';
import { FalconRealmGame } from '../realm/FalconRealmGame';
import { TerrainSystem } from '../render/Terrain';
import { createEnvironment, createSkyDome, SKY_COLORS } from '../render/Sky';
import { Lighting } from '../render/Lighting';
import { createAreiasWaters } from '../render/AreiasWater';
import { createBridges } from '../buildings/Bridges';
import { Minimap } from '../ui/Minimap';
import { Ambience } from '../fx/Ambience';
import { River, makeAreiasHeight } from '../world/Areias';
import { TerrainType } from '../world/WorldMap';
import { Water } from '../render/Water';
import { createChapadaHorizon, createFarMountains } from '../render/FarMountains';
import { globalUniforms } from '../render/GlobalUniforms';
import { ChunkGrid } from '../render/InstancedLayer';
import { VegetationSystem } from '../vegetation/VegetationSystem';
import { RTSCamera } from '../camera/RTSCamera';
import { InputController } from '../input/InputController';
import { Hud, LoadingScreen } from '../ui/Hud';
import { DepositSystem } from '../resources/Deposits';
import { ANDES_LAKE } from '../world/MapConfig';
import { CharacterAssets, ALL_VARIANTS } from '../units/CharacterAssets';
import { Avatar } from '../units/Avatar';
import { EquipmentMaterials } from '../units/Equipment';
import { NavGrid } from '../game/NavGrid';
import { Particles } from '../fx/Particles';
import { WorkContext } from '../units/WorkContext';
import { UnitManager } from '../units/UnitManager';
import type { Worker } from '../units/Worker';
import { Unit } from '../units/Unit';
import { NavalWorld } from '../naval/NavalWorld';
import { Sfx } from '../fx/Sfx';
import { Music } from '../fx/Music';
import type { Target } from '../combat/Targets';
import { BALANCE } from '../config/balance';
import { CombatSystem } from '../combat/CombatSystem';
import { InvasionScenario } from '../naval/Invasion';
import { FarmSystem } from '../farm/FarmSystem';
import { FarmerBehavior } from '../farm/Farmer';
import { CROP_IDS } from '../farm/CropTypes';
import { SheepRenderer } from '../animals/SheepRenderer';
import { Herd } from '../animals/Herd';
import { ShepherdRole } from '../animals/Shepherd';
import { StoreRef } from '../buildings/Store';
import { KingdomController } from '../game/KingdomController';
import { SaveSystem, saveKey } from '../game/Save';
import { StormArc } from '../storm/StormArc';
import { Campaign } from '../campaign/Campaign';
import { Building } from '../buildings/Building';
import { WindKit } from '../wind/WindKit';
import { fitKitSpecs } from '../naval/KitShips';
import { WindTowns } from '../wind/WindTowns';
import { STATUES, bakeStatue } from '../wind/WindStatues';
import { WindPeople } from '../wind/WindPeople';
import { HeroSystem } from '../heroes/HeroSystem';
import { Adventure } from '../arven/Adventure';
import { TitleScreen } from '../ui/TitleScreen';
import type { Champion } from '../heroes/Champion';
import { ForestWolves } from '../animals/ForestWolves';
import { loadWolfModel } from '../storm/WolfModel';
import type { BuildingSystem } from '../buildings/BuildingSystem';
import { Rivals } from '../rivals/Rivals';
import { CatapultSystem } from '../units/Catapult';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Ponto central do jogo: cria renderizador, mundo, sistemas visuais e o loop.
 * Futuros sistemas (unidades, construções, IA...) devem ser registrados aqui como
 * módulos independentes que leem o WorldMap.
 */
/** barreira naval no estreito (x além da boca da baía) enquanto o Mar do Falcão está fechado */
const STRAIT_GATE = { x0: 300, z0: -256, x1: 306, z1: -170 };

export class Game {
  readonly q: QualitySettings;
  renderer!: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  world!: WorldMap;
  tex!: GameTextures;
  rts!: RTSCamera;
  streamer!: WorldStreamer;
  input!: InputController;
  lighting!: Lighting;
  water!: Water;
  terrain!: TerrainSystem;
  vegetation!: VegetationSystem;
  grid!: ChunkGrid;
  hud!: Hud;
  minimap!: Minimap;
  /** papel da partida (Rei ou Guerreiro) e a aventura de Arven */
  adventure!: Adventure;
  ambience!: Ambience;
  private mmT = 0;
  /** armazém atual (Porto no início; Salão Real depois) */
  readonly store = new StoreRef(null as never);
  deposits!: DepositSystem;
  readonly kingdomColor = new THREE.Color('#2f4f9a');
  characters!: CharacterAssets;
  nav!: NavGrid;
  fx!: Particles;
  work!: WorkContext;
  units!: UnitManager;
  naval!: NavalWorld;
  combat!: CombatSystem;
  private _scenario: InvasionScenario | null = null;
  farm!: FarmSystem;
  sheepRenderer!: SheepRenderer;
  readonly herds: Herd[] = [];
  /** jogo do reino (etapa 5): economia, edifícios, interface */
  kc!: KingdomController;
  /** Reinos Rivais (partida no modo Rei): null fora dela */
  rivals: Rivals | null = null;
  catapults!: CatapultSystem;
  saves!: SaveSystem;
  /** arco 1: Os Senhores da Tempestade (tribo, raio, lobos, conselheiros) */
  storm!: StormArc;
  campaign!: Campaign;
  /** Reino do Falcão (região própria): cenário, maré, expedição */
  realm: FalconRealmGame | null = null;
  /** kit dos modelos da campanha (barcos, bases, carroça, jazidas) */
  rpKit: WindKit | null = null;
  /** País do Vento (Aldeia da Areia, povoados, minas, porto) */
  wind!: WindTowns;
  /** população, produção e transporte do País do Vento */
  windPeople!: WindPeople;
  /** heróis jogáveis (Kael) e o modo guerreiro */
  heroes!: HeroSystem;
  forestWolves!: ForestWolves;
  get economy() {
    return this.kc.economy;
  }
  readonly sfx = new Sfx();
  /** trilha sonora (18 faixas originais, sem repetir) */
  readonly music = new Music();
  /** escala de tempo da simulação (pausa/câmera lenta) */
  timeScale = 1;
  private timer = new THREE.Timer();
  private elapsed = 0;
  private lastCamKey = '';
  ready = false;

  constructor(private container: HTMLElement) {
    // a música começa sozinha; se o aparelho exigir um gesto, qualquer toque a destrava
    const kick = () => this.music.kick();
    window.addEventListener('pointerdown', kick, true);
    window.addEventListener('keydown', kick, true);
    this.q = loadQuality();
    Avatar.lodCfg = { lod: this.q.charLod, anim: this.q.charAnim, shadowLod: this.q.charShadowLod };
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
    // tela inicial (pulada ao carregar um jogo salvo, no modo de teste e com ?papel=rei|guerreiro)
    const papel = new URLSearchParams(location.search).get('papel');
    if (new URLSearchParams(location.search).has('ilha')) this.openFalcon(true, true);
    if (this.realm) return this.realm.afterInit(this.saves.pending);
    if (this.saves.pending || this.kc.sandbox || this.adventure.warrior) return;
    if (new URLSearchParams(location.search).has('travessia')) this.campaign.startCrossing();
    else if (papel === 'guerreiro') this.adventure.beginWarrior();
    else if (new URLSearchParams(location.search).has('rivais')) {
      this.campaign.startFreeFog();
      void this.startRivals((new URLSearchParams(location.search).get('rivais') || 'normal') as never);
    } else if (papel !== 'rei') new TitleScreen(this);
    else if (new URLSearchParams(location.search).has('campanha')) this.campaign.startNew();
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
    scene.fog = new THREE.Fog(IN_FALCON ? new THREE.Color(0.72, 0.71, 0.68) : new THREE.Color(0.62, 0.71, 0.78), 150, 900);
    scene.add(createSkyDome());
    this.terrain = new TerrainSystem(this.world, this.tex, q);
    scene.add(this.terrain.group);
    if (IN_FALCON) {
      // Reino do Falcão: o mar é a única água (reflexo próprio, maré, até o horizonte)
      const B = MAP.bounds;
      this.water = new Water(this.world, this.tex, q, {
        name: 'water.mar',
        dist: this.world.lakeDistance,
        box: { x0: B.x0 + 2, x1: B.x1 - 2, z0: B.z0 + 2, z1: B.z1 - 2 },
        res: 1,
        extent: { x0: -4600, x1: 4600, z0: -4600, z1: 4600 },
        main: true,
        tide: true,
      });
      scene.add(this.water.mesh);
    } else {
      this.water = new Water(this.world, this.tex, q);
      scene.add(this.water.mesh);
      // O Mar do Falcão: mar aberto além da borda leste antiga, até o horizonte (mesmo reflexo do lago)
      scene.add(
        new Water(this.world, this.tex, q, {
          name: 'water.mar',
          dist: this.world.lakeDistance,
          box: { x0: MAP.legacyX1 + 12, x1: MAP.bounds.x1 - 6, z0: -730, z1: MAP.bounds.z1 - 6 },
          res: 1,
          extent: { x0: MAP.legacyX1 + 6, x1: 4200, z0: -736, z1: 4200 },
          reflectWith: this.water,
        }).mesh,
      );
      // lago andino: mesmo material do lago principal
      scene.add(new Water(this.world, this.tex, q, { dist: this.world.lake2Distance, level: this.world.lake2Level, name: 'water.andes' }).mesh);
      // Areias do Norte: rio e córregos (mesmo material) e pontes de madeira das trilhas
      for (const m of createAreiasWaters(this.world, this.tex, q)) scene.add(m);
      scene.add(createBridges(this.world, { ...this.tex.castle, bark: [this.tex.barkAlbedo, this.tex.barkNormal] }));
      scene.add(createFarMountains(this.world));
      scene.add(createChapadaHorizon(this.world));
    }
    this.lighting = new Lighting(scene, q);

    loading.set(0.6, 'Preparando o reino…');
    await nextFrame();
    this.deposits = new DepositSystem(this.world, this.tex, !IN_FALCON);
    scene.add(this.deposits.group);

    loading.set(0.65, 'Plantando a floresta boreal…');
    await nextFrame();
    this.grid = new ChunkGrid((x, z) => this.world.heightAt(x, z));
    this.streamer = new WorldStreamer(this.grid);
    // Reino do Falcão: carreiro da nau em obras reservado antes de plantar (sem árvores sobre ele)
    if (IN_FALCON) reserveSlip(this.world);
    this.vegetation = new VegetationSystem(this.world, this.grid, this.tex, q);
    this.vegetation.build();
    scene.add(this.vegetation.group);

    loading.set(0.78, 'Carregando personagens…');
    this.characters = new CharacterAssets();
    await this.characters.load(ALL_VARIANTS, q.anisotropy, (p) => loading.set(0.78 + p * 0.06, 'Carregando personagens…'));
    // campanha (nova ou salva): Branor e os leais entram já carregados (aliados salvos mantêm a aparência)
    if (wantsCampaign()) await this.characters.load(['branor', 'leal_a', 'leal_b'], q.anisotropy).catch((e) => console.warn('personagens da campanha', e));
    // cavalos com malha importada (cavalaria do reino)
    await loadHorseModels(['horse_lc', 'horse_hc', 'horse_ha', 'horse_draft'], q.anisotropy);
    // carroça de duas rodas do conjunto com o cavalo de tração (sem ela, a carroça do kit)
    await loadDraftCart(q.anisotropy).catch((e) => console.warn('carroça importada indisponível', e));
    // lobo realista (malha importada no esqueleto do lobo do jogo); sem ele, o procedural
    await loadWolfModel('lobo', q.anisotropy).catch((e) => console.warn('lobo importado indisponível', e));
    this.setupGameplay();
    // País do Vento: modelos importados (kits com texture array) montados nos assentamentos
    loading.set(0.835, 'Erguendo o País do Vento…');
    {
      const [kit, rp] = await Promise.all([WindKit.load(q.anisotropy), WindKit.load(q.anisotropy, undefined, './rp/', ['rp'])]);
      this.rpKit = rp;
      Building.rpKit = rp;
      fitKitSpecs(rp);
      this.wind = new WindTowns(kit, this.world, this.grid, this.nav);
      // Reino do Falcão: o País do Vento fica do outro lado do mar (só o kit rp é usado, pelos barcos)
      if (!IN_FALCON) {
        // estátuas da capital: malhas dos guerreiros posadas e assadas (perto: LOD1; longe: LOD2)
        for (const [name, spec] of Object.entries(STATUES)) this.wind.statues.set(name, [bakeStatue(this.units, spec, 1, 1.12), bakeStatue(this.units, spec, 2, 1.12)]);
        this.wind.build();
      }
      for (const l of this.wind.layers) this.vegetation.layers.push(l);
      scene.add(this.wind.group);
    }

    loading.set(0.84, 'Preparando a frota…');
    await nextFrame();
    this.naval = new NavalWorld(this.world, this.tex.castle.wood, this.tex.noise, this.fx, this.sfx, {
      landTargets: () => this.landTargets(),
      buildings: () => this.buildingTargets(),
      onGroundImpact: (p, k) => this.groundImpact(p, k),
    }, q.level === 'low' ? 500 : q.level === 'medium' ? 800 : 1100);
    this.naval.rpKit = this.rpKit;
    // estreito fechado à navegação até o capítulo do contra-ataque (a fuga da escolta e as rotas ficam na baía)
    if (!IN_FALCON) this.naval.nav.barrier(STRAIT_GATE.x0, STRAIT_GATE.z0, STRAIT_GATE.x1, STRAIT_GATE.z1, true);
    this.scene.add(this.naval.group);
    this.combat = new CombatSystem(() => this.units.units, this.naval, this.sfx);
    this.combat.nav = this.nav;
    this.combat.world = this.world;
    this.setupFarm();
    // etapa 5: o jogo começa só com o Porto, oito trabalhadores e o cargueiro
    this.catapults = new CatapultSystem(this);
    this.combat.engineList = () => this.catapults.list;
    this.kc = new KingdomController(this);
    if (IN_FALCON) {
      // Reino do Falcão: a expedição chega pelo mar (sem aldeia, sem Porto do reino)
      this.realm = new FalconRealmGame(this);
      await this.realm.boot();
    } else this.kc.start();
    this.storm = new StormArc(this);
    this.campaign = new Campaign(this);
    this.kc.afterStorm();
    // País do Vento: armazéns, minas, carregadores, lavouras, moradores e exército (neutros ao reino)
    this.windPeople = new WindPeople(this);
    if (!IN_FALCON) this.windPeople.populate();
    // lobos soltos pela floresta e clareiras (caça dos campeões: couro no inventário)
    this.forestWolves = new ForestWolves(this.world, this.nav, () => this.units.units, this.sfx, this.naval.fx);
    this.scene.add(this.forestWolves.group);
    {
      const arc = this.combat.creatures;
      const all: (Target & { pos: THREE.Vector3 })[] = [];
      this.combat.creatures = () => {
        all.length = 0;
        for (const c of arc()) all.push(c);
        for (const w of this.forestWolves.wolves) all.push(w);
        return all;
      };
    }
    this.forestWolves.onKill = (_w, by) => {
      const c = by as Champion | undefined;
      if (!c || !c.isChampion) return;
      c.inventory.add('leather', BALANCE.forestWolves.leather);
      if (this.heroes?.active === c && this.heroes.inHero) this.heroes.hud.pickup('leather', BALANCE.forestWolves.leather);
      else this.kc.toasts.say(`${c.name} obteve couro de lobo (${c.inventory.count('leather')})`, 'wolf');
    };
    this.saves = new SaveSystem(this);
    // passos na água rasa (desembarque, riachos, bofedales): respingos e ondas circulares
    Unit.onWade = (u, d) => {
      const y = u.pos.y + d;
      this.naval.fx.emit('spray', u.pos.x, y, u.pos.z, 2, { vy: 1.2, spread: 0.25, size: 0.6 });
      this.naval.decals.ring(u.pos.x, y + 0.02, u.pos.z, 0.15, 0.9 + d, 1.1, 0.45);
    };

    loading.set(0.85, 'Preparando câmera…');
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this.rts = new RTSCamera(aspect, (x, z) => this.world.heightAt(x, z));
    this.rts.target.copy(this.kc.buildings.port.pos).add(new THREE.Vector3(-4, 0, -6));
    if (this.realm) this.realm.frameStart(this.rts);
    // modo de teste: começa olhando a aldeia já construída
    const hall = this.kc.sandbox ? this.kc.buildings.hall : null;
    if (hall) this.rts.target.set(hall.pos.x - 6, 0, hall.pos.z + 26);
    this.rts.update(0, false);
    this.input = new InputController(renderer.domElement, this.rts);
    this.input.onTap = (ndc) => this.handleTap(ndc);
    this.input.circle = this.kc.army;
    this.heroes = new HeroSystem(this);
    if (this.kc.sandbox) {
      this.heroes.testPanel();
      this.heroes.startArena();
    }
    renderer.domElement.addEventListener('pointerdown', () => this.sfx.unlock(), { once: true });
    // minimapa (canto superior direito) e mapa grande
    this.minimap = new Minimap(this.world);
    this.minimap.fog = this.campaign.fog;
    if (this.realm) this.minimap.labels = this.realm.labels();
    this.minimap.onPick = (x, z) => {
      if (this.heroes?.inHero) return;
      this.rts.target.set(x, this.world.heightAt(x, z), z);
    };
    // sons de ambiente (rio, corredeira, vento nas folhas, passos do campeão)
    {
      const w = this.world;
      const river = new River();
      const rq = { d: 0, s: 0, side: 0, lvl: 0, w: 0, lvlW: 0 };
      const streams = makeAreiasHeight().streams;
      const sq = { d: 0, s: 0, lvl: 0, w: 0 };
      this.ambience = new Ambience({
        water: (x, z) => {
          if (w.areias.sample(x, z) < 0.05) return { d: 1e4, rapids: 0 };
          river.query(x, z, rq);
          const [r0, r1] = river.rapidsS;
          const rap = rq.s > r0 - 20 && rq.s < r1 + 30 ? 1 : 0;
          // córrego: murmúrio mais baixo (distância "aumentada")
          let ds = 1e4;
          for (const c of streams) if (c.query(x, z, sq)) ds = Math.min(ds, Math.max(0, sq.d - sq.w) * 1.6 + 6);
          return { d: Math.min(Math.max(0, rq.d - rq.w), ds), rapids: rap };
        },
        leaves: (x, z) => Math.min(1, Math.max(w.forest.sample(x, z), w.vereda.sample(x, z) * 0.9, w.chapada.sample(x, z) * 0.3, w.areias.sample(x, z) * 0.3)),
        surface: (x, z) => {
          if ((w.bridges.length && w.bridgeAt(x, z) !== null) || (w.platforms.length && w.platformAt(x, z) !== null)) return 'wood';
          const t = w.terrainTypeAt(x, z);
          if (t === TerrainType.Sand) return 'sand';
          if (t === TerrainType.Rock || t === TerrainType.Path || t === TerrainType.Mountain) return 'gravel';
          if (t === TerrainType.Wetland || t === TerrainType.Shore) return 'wet';
          return w.areias.sample(x, z) > 0.5 ? 'sand' : 'grass';
        },
      });
    }
    this.hud = new Hud(q.level);
    this.adventure = new Adventure(this);
    this.hud.onCompass = () => {
      // volta ao norte pelo caminho mais curto
      const y = this.rts.yawGoal;
      this.rts.yawGoal = Math.round(y / (Math.PI * 2)) * Math.PI * 2;
      this.rts.tiltGoal = 0;
    };
    this.hud.onRotate = (dir) => this.rts.rotateBy((dir * Math.PI) / 4);
    this.hud.onRotateStep = (dir) => this.rts.rotateBy(dir * 0.09);
    this.hud.onTilt = (dir) => this.rts.tiltBy(dir * 2.5);
    this.hud.onZoom = (dir) => this.rts.zoomTo(this.rts.zoomGoal + dir * 0.045);
    window.addEventListener('resize', () => this.resize());
    this.resize();

    loading.set(0.92, 'Compilando shaders…');
    await nextFrame();
    this.rts.camera.updateMatrixWorld(true);
    this.terrain.warmup(this.rts.camera);
    this.grid.update(this.rts.camera);
    this.vegetation.update();
    this.lighting.update(this.rts.target, this.rts.viewExtent());
    this.prewarm(this.rts.camera);
    this.prewarmCharacters(this.rts.camera);
    // aguarda as texturas subirem para a GPU (evita travadas no primeiro frame)
    this.renderFrame(0);
    loading.set(1, 'Pronto');
    renderer.setAnimationLoop(() => this.tick());
    this.ready = true;
  }

  /** Navegação, contexto de trabalho e unidades (o reino é montado pelo KingdomController). */
  private setupGameplay() {
    const w = this.world;
    this.nav = new NavGrid(w);
    for (const t of this.vegetation.trees.values()) {
      const p = new THREE.Vector3().setFromMatrixPosition(t.matrix);
      this.nav.disc(p.x, p.z, Math.max(0.5, t.trunkRadius * 2), 1);
    }
    for (const r of w.resources) if (r.kind === 'stone') this.nav.disc(r.x, r.z, r.radius * 0.8, 1);
    for (const b of this.vegetation.blockers) this.nav.disc(b.x, b.z, b.r, 1);
    for (const d of this.deposits.deposits) for (const b of d.blockers) this.nav.disc(b.x, b.z, b.r, 1);
    const eq = new EquipmentMaterials(this.tex.barkAlbedo, this.tex.barkNormal, this.kingdomColor);
    this.fx = new Particles((x, z) => w.heightAt(x, z));
    this.scene.add(this.fx.group);
    this.work = new WorkContext(w, this.nav, this.vegetation, this.store, this.deposits, this.fx, null as never, eq);
    this.scene.add(this.work.group);
    this.units = new UnitManager(this.characters, eq, this.nav, w, this.work, this.kingdomColor);
    this.units.streamer = this.streamer;
    this.scene.add(this.units.group);
  }

  /** Lavouras e rebanhos. */
  private setupFarm() {
    this.farm = new FarmSystem(this.world, this.nav, this.terrain, this.vegetation, this.tex, this.q, this.renderer);
    this.scene.add(this.farm.group);
    this.sheepRenderer = new SheepRenderer();
    this.scene.add(this.sheepRenderer.group);
  }

  addHerd(at: THREE.Vector3, n: number, level = 0) {
    const h = new Herd(this.world, this.sheepRenderer, at, n, 11 + this.herds.length * 7, level);
    // as ovelhas não pastam dentro das lavouras
    h.blocked = (x, z) => this.farm.fieldAt(x, z) !== null;
    this.herds.push(h);
    this.scene.add(h.dungMesh);
    return h;
  }
  removeHerd(h: Herd) {
    const i = this.herds.indexOf(h);
    if (i >= 0) this.herds.splice(i, 1);
    h.dungMesh.removeFromParent();
  }

  /** Atualiza rebanhos (simulação) e envia o estado visual das ovelhas. */
  private updateHerds(dt: number, cam: THREE.Camera) {
    if (!this.herds.length) return;
    const threats = this.units.units
      .filter((u) => !u.dead && !u.carrier)
      .map((u) => ({ x: u.pos.x, z: u.pos.z, speed: u.speed, shepherd: (u as Worker).role instanceof ShepherdRole }));
    for (const h of this.herds) {
      h.shepherds = this.units.units.filter((u) => !u.dead && (u as Worker).role instanceof ShepherdRole && ((u as Worker).role as ShepherdRole).herd === h).length;
      h.update(dt, threats, (cam as THREE.PerspectiveCamera).position);
    }
    this.sheepRenderer.update(this.herds.flatMap((h) => h.sheep), cam);
  }

  prepWorker(w: Worker) {
    if (w.kind !== 'worker') return;
    w.makeFarmerFor = (f) => new FarmerBehavior(w, f, this.farm, this.store, this.economy, this.fx, this.work.group);
  }

  /**
   * Libera o Mar do Falcão (estreito, mar aberto e a Ilha do Falcão): a câmera passa a entrar na
   * área nova. `reveal` descobre a neblina da área inteira (testes: `?ilha`, `__game.openFalcon()`).
   */
  openFalcon(reveal = false, focus = false) {
    // o estreito deixa de ser barreira para os navios (antes do capítulo, ninguém sai da baía)
    if (!MAP_STATE.falconOpen) this.naval.nav.barrier(STRAIT_GATE.x0, STRAIT_GATE.z0, STRAIT_GATE.x1, STRAIT_GATE.z1, false);
    MAP_STATE.falconOpen = true;
    if (reveal && this.campaign.fog.active) {
      for (let z = -680; z <= 260; z += 70) for (let x = 230; x <= 790; x += 70) this.campaign.fog.reveal(x, z, 70);
    }
    if (focus) {
      this.rts.target.set(470, 0, -205);
      this.rts.zoomGoal = this.rts.zoom = 0.75;
    }
  }

  private _crossing: CrossingTest | null = null;
  /** teste da travessia até a Chapada (Playwright/console) */
  get crossing(): CrossingTest {
    if (!this._crossing) this._crossing = new CrossingTest({ naval: this.naval, units: this.units, portPos: this.kc.buildings.port.pos });
    return this._crossing;
  }

  /** cenário de invasão (etapa 3) — preservado para uso futuro; criado só sob demanda (testes) */
  get scenario(): InvasionScenario | null {
    const hall = this.kc?.buildings.hall?.castle;
    if (!this._scenario && hall) this._scenario = new InvasionScenario({ naval: this.naval, units: this.units, combat: this.combat, castle: hall });
    return this._scenario;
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
        const w = this.units.spawnWorker(v, f.cx + f.e.x * (k ? 1 : -1) * (f.R + 2), f.cz + f.e.y * (k ? 1 : -1) * (f.R + 2), null, names[n++ % names.length]);
        this.kc.prepWorker(w);
        w.setRole(w.makeFarmerFor!(f));
      }
    });
    // rebanho no pasto junto ao lago andino, com um pastor
    const pas = this.farm.findSites(1, { x0: -420, x1: -330, z0: 10, z1: 90 })[0] ?? { x: -360, z: 40 };
    const h = this.addHerd(new THREE.Vector3(pas.x, 0, pas.z), 22, 2);
    const shep = this.units.spawnWorker('worker_m_b', pas.x + 8, pas.z + 6, null, 'Pastor Ccama');
    this.kc.prepWorker(shep);
    shep.setRole(new ShepherdRole(shep, h, this.store, this.economy, this.fx, this.work.group));
  }

  /** Alvos terrestres (unidades) para projéteis e flechas. */
  landTargets(): (Target & { pos: THREE.Vector3 })[] {
    const out: (Target & { pos: THREE.Vector3 })[] = this.units.units.filter((u) => !u.dead);
    // criaturas (lobos): flechas e estilhaços também as atingem
    for (const c of this.combat?.creatures() ?? []) if (c.alive) out.push(c);
    // catapultas em terra (flechas e balas também as atingem)
    for (const c of this.catapults?.list ?? []) if (c.alive && !c.busy) out.push(c);
    return out;
  }
  /** começa (ou recarrega) a partida de Reinos Rivais */
  async startRivals(difficulty: import('../rivals/RivalConfig').Difficulty, saved?: ReturnType<Rivals['serialize']>) {
    if (this.rivals) return this.rivals;
    const r = (this.rivals = new Rivals(this));
    if (saved) await r.load(saved);
    else await r.start(difficulty);
    return r;
  }
  /** sistemas de edifícios de todos os reinos (o do jogador primeiro) */
  buildingSystems(): BuildingSystem[] {
    const out: BuildingSystem[] = this.kc?.buildings ? [this.kc.buildings] : [];
    if (this.rivals) for (const r of this.rivals.kingdoms) out.push(r.sys);
    return out;
  }
  allBuildings(): Building[] {
    const sys = this.buildingSystems();
    if (sys.length === 1) return sys[0].buildings;
    const out: Building[] = [];
    for (const s of sys) out.push(...s.buildings);
    return out;
  }
  /** edifícios atingíveis por projéteis (caixas alinhadas que envolvem cada parte) */
  buildingTargets(): { target: Target; minX: number; maxX: number; minZ: number; maxZ: number; top: number }[] {
    const out: { target: Target; minX: number; maxX: number; minZ: number; maxZ: number; top: number }[] = [];
    for (const b of this.allBuildings()) {
      if (!b.alive || (b.state !== 'done' && b.progress < 0.3)) continue;
      if (b.castle) for (const o of b.castle.obstacles) out.push({ target: b, ...o, top: b.pos.y + 15 });
      else {
        const r = Math.hypot(b.spec.w, b.spec.d) / 2;
        out.push({ target: b, minX: b.pos.x - r * 0.7, maxX: b.pos.x + r * 0.7, minZ: b.pos.z - r * 0.7, maxZ: b.pos.z + r * 0.7, top: b.pos.y + b.spec.h * 0.8 });
      }
    }
    return out;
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

  /** Toque no mapa: o controlador do reino decide (seleção, ações contextuais, posicionamento). */
  private handleTap(ndc: THREE.Vector2) {
    if (this.heroes?.tap(ndc)) return;
    this.kc.tap(ndc);
  }

  /** Ponto do terreno sob o toque (marcha ao longo do raio). */
  groundPick(ndc: THREE.Vector2): THREE.Vector3 | null {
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

  /** menu do jogo (engrenagem): qualidade, FPS, salvar/carregar, tela cheia */
  toggleMenu() {
    this.hud.toggleMenu({
      save: () => this.saves.save(),
      load: () => this.saves.load(),
      fresh: () => this.saves.newGame(),
      hasSave: () => this.saves.hasSave(),
      audio: { music: this.music, sfx: this.sfx },
    });
  }

  resize() {
    const r = this.renderer;
    if (!r) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const base = Math.min(window.devicePixelRatio * this.q.renderScale, this.q.maxPixelRatio);
    const pr = Math.max(Math.min(base, 0.75), base * this.dynScale);
    r.setPixelRatio(pr);
    r.setSize(w, h, false);
    if (this.heroes) {
      this.heroes.cam.camera.aspect = w / Math.max(1, h);
      this.heroes.cam.camera.updateProjectionMatrix();
    }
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
    const raw = this.timer.getDelta();
    this.adaptResolution(raw);
    const dt = Math.min(raw, 0.1);
    this.renderFrame(dt);
  }

  /**
   * Resolução dinâmica: mede o tempo real dos quadros em janelas de ~1,5 s. Abaixo de ~45 FPS a
   * resolução de renderização cai um degrau (até 55 % da base do perfil); com folga estável (> 57 FPS
   * em duas janelas seguidas) volta a subir. A interface (HTML) não muda; só o 3D fica menos denso —
   * em telas de celular a diferença quase não se vê, e a GPU (preenchimento, MSAA, sombreador do
   * terreno) é o gargalo típico. Desligada com `?dyn=0`.
   */
  dynScale = 1;
  private dynAcc = 0;
  private dynN = 0;
  private dynGood = 0;
  private dynHold = 3;
  private readonly dynOn = new URLSearchParams(location.search).get('dyn') !== '0';
  private adaptResolution(raw: number) {
    if (!this.dynOn || !this.units || document.hidden) return;
    if (raw > 0.25) return; // aba em segundo plano, carregamento, pausa do sistema
    if (this.dynHold > 0) {
      this.dynHold -= raw;
      return;
    }
    this.dynAcc += raw;
    this.dynN++;
    if (this.dynAcc < 1.5) return;
    const ms = (this.dynAcc / this.dynN) * 1000;
    this.dynAcc = 0;
    this.dynN = 0;
    let next = this.dynScale;
    if (ms > 22) {
      next = Math.max(0.55, this.dynScale * (ms > 33 ? 0.82 : 0.9));
      this.dynGood = 0;
    } else if (ms < 17.6) {
      if (++this.dynGood >= 2) {
        next = Math.min(1, this.dynScale * 1.08);
        this.dynGood = 0;
      }
    } else this.dynGood = 0;
    if (Math.abs(next - this.dynScale) > 0.01) {
      this.dynScale = next;
      this.resize();
      this.dynHold = 1; // o quadro do redimensionamento não conta
    }
  }

  /** cantos do chão visto pela câmera (para o minimapa) */
  private viewQuad(cam: THREE.PerspectiveCamera) {
    const y = this.rts.target.y;
    const out: { x: number; z: number }[] = [];
    const v = new THREE.Vector3();
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
      const t = v.y < -0.02 ? (y - cam.position.y) / v.y : 2000;
      const k = Math.min(t, 1200);
      out.push({ x: cam.position.x + v.x * k, z: cam.position.z + v.z * k });
    }
    return out;
  }

  renderFrame(dt: number) {
    this.elapsed += dt;
    globalUniforms.uTime.value = this.elapsed;
    // vento com rajadas lentas
    globalUniforms.uWind.value.z = 0.9 + 0.35 * Math.sin(this.elapsed * 0.13) + 0.15 * Math.sin(this.elapsed * 0.41);

    this.input.update(dt);
    // modo guerreiro: a câmera estratégica fica congelada (volta exatamente como estava)
    if (!this.heroes?.freezeRts) this.rts.update(dt, this.input.dragging);
    this.heroes?.input(dt);
    this.adventure?.input(dt);
    const cam = this.realm?.camera(dt) ?? this.heroes?.camera(dt) ?? this.rts.camera;
    const focus = this.realm?.focus ?? this.heroes?.focus ?? null;

    // streaming do mundo: setores carregados em volta do foco (câmera estratégica ou herói)
    const streamChanged = this.updateStreaming(dt, cam, focus);
    // culling/LOD só quando a câmera muda
    const key = `${cam.position.x.toFixed(1)},${cam.position.y.toFixed(1)},${cam.position.z.toFixed(1)},${cam.aspect.toFixed(3)}`;
    if (key !== this.lastCamKey || streamChanged) {
      this.lastCamKey = key;
      this.grid.update(cam);
      this.vegPending = this.vegetation.update();
    } else if (this.vegPending) this.vegPending = this.vegetation.update();
    // terreno: LOD/culling por chunk e construção progressiva das malhas que faltam
    this.terrain.update(cam, 2);
    this.lighting.update(focus ?? this.rts.target, focus ? 46 : this.rts.viewExtent());
    this.hud.setHeading(this.rts.yaw);
    if (this.units) {
      const sdt = dt * this.timeScale;
      this.naval.update(sdt);
      this.naval.updateLod(cam.position);
      this._scenario?.update(sdt);
      this._crossing?.update(sdt);
      this.farm.update(sdt, cam, dt);
      this.updateHerds(sdt, cam);
      this.combat.update(sdt);
      this.kc.update(sdt);
      this.rivals?.update(sdt);
      this.catapults.update(sdt);
      this.storm.update(sdt);
      this.campaign.update(sdt);
      this.realm?.update(sdt);
      this.wind.update(sdt);
      this.windPeople.update(sdt);
      this.forestWolves.update(sdt, cam.position);
      this.adventure.update(sdt);
      this.sfx.listener.x = (focus ?? this.rts.target).x;
      this.sfx.listener.z = (focus ?? this.rts.target).z;
      this.sfx.listener.dist = focus ? 22 : this.rts.distance;
      const au = this.sfx.audio;
      if (au) this.ambience.attach(au.ctx, au.out);
      const hc = this.heroes?.inHero ? this.heroes.active : null;
      const ear = focus ?? this.rts.target;
      this.ambience.update(dt, ear, focus ? 1 : 1 - Math.min(1, Math.max(0, (this.rts.distance - 40) / 120)), hc ? { x: hc.pos.x, z: hc.pos.z, running: hc.vel.length() > 3.2 } : null);
      dt = sdt;
      this.units.update(dt, cam);
      this.work.update(dt);
      this.fx.update(dt);
      this.storm.frame(dt);
      this.kc.frame();
    }
    const d = focus ? 20 : this.rts.distance;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = d * 1.4 + 60;
    fog.far = d * 4 + 700;

    this.heroes?.frame(dt);
    this.adventure?.frame(dt);
    // minimapa a ~8 Hz
    this.mmT -= dt;
    if (this.minimap && this.mmT <= 0) {
      this.mmT = 0.12;
      const hc = this.heroes?.inHero ? this.heroes.active : this.heroes?.kael ?? null;
      const f = focus ?? this.rts.target;
      this.minimap.update({ focus: { x: f.x, z: f.z }, view: focus ? undefined : this.viewQuad(cam), hero: hc ? { x: hc.pos.x, z: hc.pos.z, yaw: hc.yaw } : null, port: this.kc?.buildings?.port && !this.realm ? { x: this.kc.buildings.port.pos.x, z: this.kc.buildings.port.pos.z } : null, extra: this.adventure?.mapExtra() ?? undefined });
    }
    // primeira pessoa: câmera nos olhos na pose final deste quadro
    if (this.heroes?.inHero && cam === this.heroes.cam.camera) this.heroes.cam.late();
    this.renderer.shadowMap.needsUpdate = true;
    if (this.q.waterReflection) {
      this.water.renderReflection(this.renderer, this.scene, cam, this.vegetation.layers.filter((l) => l.name.startsWith('ground.')).map((l) => l.group));
      this.renderer.shadowMap.needsUpdate = false;
    }
    this.renderer.render(this.scene, cam);

    this.hud?.update(dt, () => {
      const i = this.renderer.info;
      const st = this.streamStats();
      return `qualidade: ${this.q.level} (resolução ${Math.round(this.renderer.getPixelRatio() * 100)} %)\ndraw calls: ${i.render.calls}\ntriângulos: ${(i.render.triangles / 1000).toFixed(0)}k\nzoom: ${this.rts.zoom.toFixed(2)}\nalvo: ${this.rts.target.x.toFixed(0)}, ${this.rts.target.z.toFixed(0)}\nsetores: ${st.sectors}/${st.total} (r ${st.radius} m)\nGPU veg./terreno: ${st.vegMB} / ${st.terrainMB} MB\ngeometrias: ${i.memory.geometries}, unid. dormentes: ${st.dormant}`;
    });
  }

  /** Estatísticas do streaming (HUD e testes: `__game.streamStats()`). */
  streamStats() {
    const v = this.vegetation.stats();
    const t = this.terrain.stats();
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      sectors: this.streamer.activeCount,
      total: this.grid.active.length,
      radius: Math.round(this.streamer.radius),
      loads: this.streamer.loads,
      unloads: this.streamer.unloads,
      vegMB: (v.gpuBytes / 1048576).toFixed(1),
      terrainMB: (t.gpuBytes / 1048576).toFixed(1),
      terrainMeshes: t.residentMeshes,
      terrainReleased: t.released,
      coverChunks: v.coverChunks,
      coverInstances: v.coverInstances,
      dormant: this.units?.dormantCount ?? 0,
      heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : -1,
    };
  }

  private wasHero = false;
  /** envio de vegetação adiado (orçamento por quadro) */
  private vegPending = false;
  private _fwd = new THREE.Vector3();
  /**
   * Foco do streaming: no modo estratégico, o alvo da câmera (raio pelo zoom, adiantado na direção
   * da vista e da inércia do arrasto); no modo guerreiro, o herói (raio fixo, adiantado pela
   * velocidade). Ao trocar de modo a área nova é pré-carregada de uma vez. Navios em movimento
   * mantêm as margens por onde passam carregadas.
   */
  private updateStreaming(dt: number, cam: THREE.PerspectiveCamera, focus: THREE.Vector3 | null): boolean {
    const st = this.streamer;
    if (!st) return false;
    cam.getWorldDirection(this._fwd);
    const fl = Math.hypot(this._fwd.x, this._fwd.z) || 1;
    const fx = this._fwd.x / fl, fz = this._fwd.z / fl;
    const hero = focus !== null;
    if (this.naval) {
      const pts: { x: number; z: number; r: number }[] = [];
      for (const sh of this.naval.ships) if (sh.alive && Math.abs(sh.speed) > 0.4) pts.push({ x: sh.x, z: sh.z, r: 110 });
      st.setInterests(pts);
    }
    let changed: boolean;
    if (hero) {
      const c = this.heroes?.active ?? this.heroes?.current;
      const vx = c?.vel.x ?? 0, vz = c?.vel.y ?? 0;
      if (!this.wasHero) {
        changed = st.prefetch(focus.x + fx * 90, focus.z + fz * 90, HERO_STREAM_R);
        this.vegetation.prefetchCover(focus.x, focus.z);
      } else changed = st.update(dt, { x: focus.x, z: focus.z, fx, fz, vx, vz, r: HERO_STREAM_R });
    } else {
      const t = this.rts.target;
      const r = THREE.MathUtils.clamp(this.rts.viewExtent() * 2.4 + 200, 340, 640);
      if (this.wasHero) {
        changed = st.prefetch(t.x + fx * r * 0.25, t.z + fz * r * 0.25, r);
        this.vegetation.prefetchCover(t.x, t.z);
      } else changed = st.update(dt, { x: t.x, z: t.z, fx, fz, vx: this.rts.velocity.x, vz: this.rts.velocity.y, r });
    }
    this.wasHero = hero;
    if (changed && this.kc) {
      const b = this.kc.buildings;
      for (const x of b.buildings) x.group.visible = st.isActive(x.pos.x, x.pos.z);
      b.port.group.visible = st.isActive(b.port.pos.x, b.port.pos.z);
    }
    return changed;
  }

  /**
   * Compila de antemão os sombreadores de tudo o que está na cena, inclusive o que ainda está
   * escondido (efeitos do raio, da Fúria, mira, rastros, LODs): `renderer.compile` só percorre o
   * visível, e um material visto pela primeira vez no meio do combate trava o jogo (no celular,
   * de centenas de ms a segundos). Programas já em cache não custam nada — pode ser chamado de novo
   * quando surgem sistemas novos (ex.: Kael liberado).
   */
  prewarm(cam: THREE.Camera = this.camera) {
    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    this.renderer.compile(this.scene, cam);
    for (const o of hidden) o.visible = false;
  }

  /**
   * Um exemplar de cada personagem (todas as variantes, nos 3 LODs), de cada cavalo e da árvore em
   * derrubada é desenhado
   * uma vez diante da câmera, com sombra, e descartado: o sombreador de profundidade das sombras
   * (que `compile` não cobre) e os das variantes que ainda não estão em cena (ondas da arena,
   * primeiro recrutamento de uma classe, cavalaria) ficam prontos antes do jogo começar — sem
   * travadas quando aparecem no meio do combate.
   */
  private prewarmCharacters(cam: THREE.PerspectiveCamera) {
    const g = new THREE.Group();
    const t = this.rts.target;
    const avs: Avatar[] = [];
    ALL_VARIANTS.forEach((v, i) => {
      try {
        const a = this.units.avatarFor(v);
        a.root.position.set(t.x + (i % 6) * 1.6 - 4, this.world.heightAt(t.x, t.z), t.z + Math.floor(i / 6) * 1.6 - 1.6);
        g.add(a.root);
        avs.push(a);
      } catch (e) {
        console.warn('pré-aquecimento: variante', v, e);
      }
    });
    const horses = [
      new Horse(0, { blanket: new THREE.Color('#7a6a52') }),
      new Horse(2, { blanket: new THREE.Color('#7a6a52'), barding: new THREE.Color('#3a4f7a'), heavy: true }),
      new Horse(0, { blanket: new THREE.Color('#7a6a52'), model: 'horse_lc' }),
      new Horse(2, { blanket: new THREE.Color('#7a6a52'), barding: new THREE.Color('#3a4f7a'), heavy: true, model: 'horse_hc' }),
      new Horse(0, { blanket: new THREE.Color('#7a6a52'), model: 'horse_ha' }),
      new Horse(0, { blanket: new THREE.Color('#7a6a52'), model: 'horse_ha_bare' }),
    ];
    horses.forEach((h, i) => {
      h.root.position.set(t.x + i * 3 - 4, this.world.heightAt(t.x, t.z), t.z + 4);
      g.add(h.root);
    });
    // árvore em derrubada (materiais próprios, não instanciados)
    this.work.warmupMeshes().forEach((m, i) => {
      m.position.set(t.x + i * 2 - 2, this.world.heightAt(t.x, t.z), t.z - 4);
      m.scale.setScalar(i === 0 ? 1 : 0.25);
      g.add(m);
    });
    this.scene.add(g);
    for (const d of [0, 50, 100]) {
      for (const a of avs) a.update(0, d);
      for (const h of horses) h.setLod(d * 1.3);
      this.prewarm(cam);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, cam);
    }
    this.scene.remove(g);
  }

  /** câmera em uso (estratégica ou a do modo guerreiro) */
  get camera(): THREE.PerspectiveCamera {
    return this.heroes?.activeCam ?? this.rts.camera;
  }

  /** Avança a simulação sem renderizar (testes automatizados). */
  simulate(seconds: number, dt = 1 / 30) {
    for (let t = 0; t < seconds; t += dt) {
      this.elapsed += dt;
      globalUniforms.uTime.value = this.elapsed;
      this.naval.update(dt);
      this._scenario?.update(dt);
      this._crossing?.update(dt);
      this.farm.update(dt, this.rts.camera);
      this.updateHerds(dt, this.rts.camera);
      this.combat.update(dt);
      this.kc.update(dt);
      this.rivals?.update(dt);
      this.catapults.update(dt);
      this.storm.update(dt);
      this.campaign.update(dt);
      this.realm?.update(dt);
      this.wind.update(dt);
      this.windPeople.update(dt);
      this.forestWolves.update(dt, this.camera.position);
      this.adventure.update(dt);
      this.heroes?.updateArena(dt);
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

/** a partida usa a campanha: ?campanha, ou o jogo salvo a carregar tem a campanha */
function wantsCampaign() {
  if (/[?&](campanha|travessia)\b/.test(location.search)) return true;
  try {
    if (sessionStorage.getItem('rts-medieval.loadOnStart') !== '1') return false;
    const raw = localStorage.getItem(saveKey()) ?? '';
    return raw.includes('"campaign":{');
  } catch {
    return false;
  }
}
