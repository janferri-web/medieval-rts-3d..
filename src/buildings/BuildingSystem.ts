import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import type { TerrainSystem } from '../render/Terrain';
import type { VegetationSystem } from '../vegetation/VegetationSystem';
import type { FarmSystem } from '../farm/FarmSystem';
import type { CastleTextures } from './Castle';
import { Castle } from './Castle';
import { Building, Port, kitLocal } from './Building';
import { BUILDINGS, BuildingId, KIT_BUILDINGS, KIT_BUILDING_SCALE } from './BuildingTypes';
import { buildingKit, BMAT_KEYS, type BStyle } from './BuildingModels';
import { CASTLE_SITE } from '../world/MapConfig';
import { BALANCE } from '../config/balance';
import type { NavalNav } from '../naval/NavalNav';
import type { ShipSpec } from '../naval/ShipTypes';
import type { FactionId } from '../combat/Targets';

export interface PlaceCheck {
  ok: boolean;
  reasons: string[];
  y: number;
}

/**
 * Edifícios do reino: criação do Porto inicial, posicionamento (pré-visualização 3D girável, verde
 * para posição válida e vermelho para inválida), validação (inclinação, colisões, água, lavouras,
 * acesso, edifícios únicos), nivelamento do terreno da obra e seleção por toque.
 */
export class BuildingSystem {
  readonly group = new THREE.Group();
  readonly buildings: Building[] = [];
  port!: Port;
  private ghost: THREE.Group | null = null;
  private ghostId: BuildingId | null = null;
  /** fantasmas da ferramenta de muralha (vários lanços de uma vez) */
  readonly ghostOk = new THREE.MeshStandardMaterial({ color: 0x6fc46a, transparent: true, opacity: 0.5, roughness: 0.8, depthWrite: false });
  readonly ghostBad = new THREE.MeshStandardMaterial({ color: 0xd65a4a, transparent: true, opacity: 0.5, roughness: 0.8, depthWrite: false });
  ghostObject(id: BuildingId) {
    return this.makeGhost(id);
  }
  /** estilo arquitetônico dos edifícios deste reino (mesmas plantas e capacidades) */
  readonly style: BStyle;
  /** portões: há inimigo perto (fecha) ou gente do reino na passagem (fica aberto) */
  gateSense: ((b: Building) => { foe: boolean; friend: boolean }) | null = null;
  private gateT = 0;
  private ghostMat = new THREE.MeshStandardMaterial({ color: 0x6fc46a, transparent: true, opacity: 0.55, roughness: 0.8, depthWrite: false });
  private ghostRing: THREE.Mesh;

  constructor(
    private world: WorldMap,
    private nav: NavGrid,
    private terrain: TerrainSystem,
    private veg: VegetationSystem,
    private farm: FarmSystem | null,
    private tex: CastleTextures,
    private kingdom: THREE.Color,
    /** dono dos edifícios deste sistema (reino do jogador ou rival) */
    readonly faction: FactionId = 'kingdom',
  ) {
    this.style = faction === 'areia' || faction === 'falcao' ? faction : 'kingdom';
    this.group.name = 'edificios';
    const rg = new THREE.RingGeometry(0.96, 1, 48).rotateX(-Math.PI / 2);
    this.ghostRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x6fc46a, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
    this.ghostRing.renderOrder = 8;
    this.ghostRing.visible = false;
    this.group.add(this.ghostRing);
  }

  /** regra de território (Reinos Rivais): motivo para recusar a obra, ou null */
  territory: ((id: BuildingId, x: number, z: number) => string | null) | null = null;
  /** outros sistemas de edifícios (reinos rivais): pegadas também contam na sobreposição */
  others: () => BuildingSystem[] = () => [];

  setFarm(f: FarmSystem) {
    this.farm = f;
  }

  /** edifício vivo (não arruinado) deste tipo */
  get(id: BuildingId): Building | null {
    return this.buildings.find((b) => b.spec.id === id && b.state !== 'ruin') ?? null;
  }
  ruinOf(id: BuildingId): Building | null {
    return this.buildings.find((b) => b.spec.id === id && b.state === 'ruin') ?? null;
  }
  doneOf(id: BuildingId): Building | null {
    return this.buildings.find((b) => b.spec.id === id && b.state === 'done') ?? null;
  }
  get hall() {
    return this.doneOf('hall');
  }
  /** capacidade de moradia */
  /** abrigo do acampamento inicial (a campanha aumenta) */
  campCap = BALANCE.kingdom.camp;
  capacity() {
    let c = this.campCap;
    for (const b of this.buildings) if (b.done) c += b.spec.id === 'house' ? BALANCE.kingdom.houseCapacity : b.spec.id === 'hall' ? BALANCE.kingdom.hallCapacity : 0;
    return c;
  }
  count(id: BuildingId) {
    return this.buildings.filter((b) => b.spec.id === id && b.state !== 'ruin').length;
  }

  // ------------------------------------------------------------------ Porto inicial
  /** Escolhe a margem do lago próxima à aldeia com profundidade para o cargueiro e ergue o Porto. */
  /** margem com profundidade para o cargueiro, terreno do armazém plano; `dist` = distância desejada até `target` */
  findPortSite(naval: NavalNav, cargo: ShipSpec, box: { x0: number; x1: number; z0: number; z1: number }, target: { x: number; z: number }, dist: number, flatMax = 3.2) {
    const W = this.world;
    let best: { x: number; z: number; yaw: number; score: number; L: number } | null = null;
    for (let z = box.z0; z <= box.z1; z += 2)
      for (let x = box.x0; x <= box.x1; x += 2) {
        const d = W.lakeDistance.sample(x, z);
        if (d < 0.5 || d > 3.5) continue;
        const h = W.heightAt(x, z);
        if (h < 0.25 || h > 1.6) continue;
        // direção para a água (gradiente da distância à margem)
        const gx = W.lakeDistance.sample(x + 2, z) - W.lakeDistance.sample(x - 2, z);
        const gz = W.lakeDistance.sample(x, z + 2) - W.lakeDistance.sample(x, z - 2);
        const gl = Math.hypot(gx, gz);
        if (gl < 1e-3) continue;
        const dx = -gx / gl, dz = -gz / gl;
        const yaw = Math.atan2(dx, dz);
        // comprimento do píer até a água ter profundidade para o cargueiro
        let L = 0;
        for (let l = 8; l <= 24; l += 1) {
          if (-W.heightAt(x + dx * l, z + dz * l) >= cargo.draft + 0.9) {
            L = l + 2;
            break;
          }
        }
        if (!L) continue;
        // atracadouro ao lado da ponta: navegável e com folga
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const bl = 1.8 + cargo.beam / 2 + 0.5, bz = L - 7;
        const bx = x + bl * c + bz * s, bzW = z - bl * s + bz * c;
        if (!naval.okAt(bx, bzW, cargo, 0.6)) continue;
        // terreno do armazém (atrás da margem) razoavelmente plano e livre
        let hmin = 99, hmax = -99, blocked = 0;
        for (let lz = -10; lz <= -1; lz += 1.5)
          for (let lx = -9; lx <= 9; lx += 1.5) {
            const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
            const hh = W.heightAt(wx, wz);
            hmin = Math.min(hmin, hh);
            hmax = Math.max(hmax, hh);
            if (!this.nav.isFree(wx, wz) && W.waterDepth(wx, wz) <= 0) blocked++;
          }
        if (hmin < 0.15 || hmax - hmin > flatMax) continue;
        const dCastle = Math.hypot(x - target.x, z - target.z);
        const score = Math.abs(dCastle - dist) + (hmax - hmin) * 6 + blocked * 3 + L * 0.6;
        if (!best || score < best.score) best = { x, z, yaw, score, L };
      }
    return best;
  }

  createPort(naval: NavalNav, cargo: ShipSpec): Port {
    const W = this.world;
    const best = this.findPortSite(naval, cargo, { x0: -10, x1: 100, z0: -70, z1: -6 }, { x: CASTLE_SITE.x, z: CASTLE_SITE.z + 10 }, 55);
    const site = best ?? { x: 44, z: -30, yaw: Math.PI, L: 16, score: 0 };
    const y = Math.max(0.35, W.heightAt(site.x, site.z));
    const port = new Port(new THREE.Vector3(site.x, y, site.z), site.yaw, this.tex, this.kingdom, site.L);
    this.flatten(port, 1, true);
    this.clearGround(port);
    this.clearTrees(port, 3);
    this.blockNav(port, 1);
    this.adoptBuilding(port);
    // píer e rampa contam como chão para quem anda (herói, carregadores)
    for (let i = this.world.platforms.length - 1; i >= 0; i--) if (this.world.platforms[i].owner === 'port') this.world.platforms.splice(i, 1);
    this.world.platforms.push(...port.platforms());
    this.buildings.push(port);
    this.group.add(port.group);
    this.port = port;
    return port;
  }

  /**
   * Cais da fronteira (campanha): o mesmo modelo do Porto numa margem do norte; nasce como obra
   * (o construtor ergue) e os pisos do píer só entram quando concluído (`addPlatforms`).
   */
  createFrontierPort(naval: NavalNav, cargo: ShipSpec, box: { x0: number; x1: number; z0: number; z1: number }, target: { x: number; z: number }): Port | null {
    const site = this.findPortSite(naval, cargo, box, target, 0);
    if (!site) return null;
    const y = Math.max(0.35, this.world.heightAt(site.x, site.z));
    const port = new Port(new THREE.Vector3(site.x, y, site.z), site.yaw, this.tex, this.kingdom, site.L, { owner: 'port.n', built: false });
    port.setProgress(0);
    this.clearGround(port);
    this.clearTrees(port, 3);
    this.blockNav(port, 1);
    this.adoptBuilding(port);
    this.buildings.push(port);
    this.group.add(port.group);
    return port;
  }
  /** Porto de um reino rival: pronto, numa margem da caixa dada, com pisos próprios (`owner`) */
  createRivalPort(naval: NavalNav, cargo: ShipSpec, box: { x0: number; x1: number; z0: number; z1: number }, target: { x: number; z: number }, owner: string): Port | null {
    // margem íngreme: aceita um armazém em encosta (o aterro nivela)
    const site = this.findPortSite(naval, cargo, box, target, 0) ?? this.findPortSite(naval, cargo, box, target, 0, 6);
    if (!site) return null;
    const y = Math.max(0.35, this.world.heightAt(site.x, site.z));
    const port = new Port(new THREE.Vector3(site.x, y, site.z), site.yaw, this.tex, this.kingdom, site.L, { owner, style: this.style });
    this.flatten(port, 1, true);
    this.clearGround(port);
    this.clearTrees(port, 3);
    this.blockNav(port, 1);
    this.adoptBuilding(port);
    this.buildings.push(port);
    this.group.add(port.group);
    this.port = port;
    this.addPlatforms(port);
    return port;
  }
  addPlatforms(port: Port) {
    for (let i = this.world.platforms.length - 1; i >= 0; i--) if (this.world.platforms[i].owner === port.owner) this.world.platforms.splice(i, 1);
    this.world.platforms.push(...port.platforms());
  }

  // ------------------------------------------------------------------ posicionamento
  check(id: BuildingId, x: number, z: number, yaw: number, opts: { access?: THREE.Vector3 | null; ignoreUnique?: boolean; wall?: boolean } = {}): PlaceCheck {
    const spec = BUILDINGS[id];
    const reasons: string[] = [];
    const W = this.world;
    if (!opts.ignoreUnique && spec.unique && this.get(id)) reasons.push('já existe');
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let hmin = 1e9, hmax = -1e9, sum = 0, n = 0;
    let blocked = 0, water = 0, field = 0, out = 0;
    const hw = spec.w / 2 + 0.5, hd = spec.d / 2 + 0.5;
    for (let lz = -hd; lz <= hd; lz += 1)
      for (let lx = -hw; lx <= hw; lx += 1) {
        const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
        if (!W.isPlayable(wx, wz)) out++;
        const h = W.heightAt(wx, wz);
        hmin = Math.min(hmin, h);
        hmax = Math.max(hmax, h);
        sum += h;
        n++;
        if (W.waterDepth(wx, wz) > 0.02 || h < 0.3) water++;
        else if (!this.nav.isFree(wx, wz)) blocked++;
        if (this.farm?.fieldAt(wx, wz)) field++;
        for (const b of this.allBuildings()) {
          if (b.state === 'ruin' && b.rubble <= 0) continue;
          // lanços de muralha se encostam (a linha nova pode partir da ponta de outra)
          if (opts.wall && (b.spec.id === 'wall' || b.spec.id === 'gate')) continue;
          if (Math.hypot(b.pos.x - wx, b.pos.z - wz) > Math.hypot(b.spec.w, b.spec.d) / 2 + 1) continue;
          const lx2 = (wx - b.pos.x) * Math.cos(b.yaw) - (wz - b.pos.z) * Math.sin(b.yaw);
          const lz2 = (wx - b.pos.x) * Math.sin(b.yaw) + (wz - b.pos.z) * Math.cos(b.yaw);
          if (Math.abs(lx2) < b.spec.w / 2 && Math.abs(lz2) < b.spec.d / 2) blocked++;
        }
      }
    if (out) reasons.push('fora do reino');
    if (water) reasons.push('água');
    if (blocked > (id === 'hall' ? 4 : 1)) reasons.push('obstáculos');
    if (field) reasons.push('lavoura');
    const terr = this.territory?.(id, x, z);
    if (terr) reasons.push(terr);
    const maxDiff = id === 'hall' ? 5.5 : 2.8;
    if (hmax - hmin > maxDiff) reasons.push('terreno inclinado');
    // acesso: a porta precisa ser alcançável a partir do armazém
    if (!reasons.length && opts.access) {
      const door = this.localPoint(id, 'door', x, z, yaw);
      const fd = this.nav.nearestFree(door.x, door.z, 4);
      const path = fd ? this.nav.findPath(opts.access.x, opts.access.z, fd.x, fd.y) : null;
      if (!path) reasons.push('sem acesso');
    }
    return { ok: reasons.length === 0, reasons, y: n ? sum / n : W.heightAt(x, z) };
  }

  private localPoint(id: BuildingId, name: string, x: number, z: number, yaw: number) {
    const p = id === 'hall' ? new THREE.Vector3(0, 0, 11) : (this.kitPoints(id)[name] ?? new THREE.Vector3(0, 0, BUILDINGS[id].d / 2 + 1));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return new THREE.Vector3(x + p.x * c + p.z * s, 0, z - p.x * s + p.z * c);
  }
  private kitCache = new Map<BuildingId, Record<string, THREE.Vector3>>();
  private kitPoints(id: BuildingId) {
    let p = this.kitCache.get(id);
    if (!p) {
      p = KIT_BUILDINGS[id] ? kitLocal(Building.rpKit!, id).points : buildingKit(id, this.kingdom).points;
      this.kitCache.set(id, p);
    }
    return p;
  }

  /** Pré-visualização 3D (fantasma) com indicador de validade. */
  showGhost(id: BuildingId, x: number, z: number, yaw: number, ok: boolean, y: number) {
    if (this.ghostId !== id) {
      this.hideGhost();
      this.ghost = this.makeGhost(id);
      this.ghostId = id;
      this.group.add(this.ghost);
    }
    const g = this.ghost!;
    g.visible = true;
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    this.ghostMat.color.set(ok ? 0x6fc46a : 0xd65a4a);
    const r = this.ghostRing;
    r.visible = true;
    r.position.set(x, y + 0.2, z);
    r.scale.setScalar(Math.hypot(BUILDINGS[id].w, BUILDINGS[id].d) / 2 + 0.5);
    (r.material as THREE.MeshBasicMaterial).color.set(ok ? 0x6fc46a : 0xd65a4a);
  }
  hideGhost() {
    if (this.ghost) this.ghost.visible = false;
    this.ghostRing.visible = false;
  }
  private ghosts = new Map<BuildingId, THREE.Group>();
  private makeGhost(id: BuildingId): THREE.Group {
    const cached = this.ghosts.get(id);
    if (cached) return cached;
    let g: THREE.Group;
    if (id === 'hall') {
      const c = new Castle(this.tex, new THREE.Vector3(), this.kingdom, 0);
      g = c.group;
    } else if (KIT_BUILDINGS[id]) {
      g = new THREE.Group();
      g.add(Building.rpKit!.mesh(KIT_BUILDINGS[id]!, 1));
      g.children[0].scale.setScalar(KIT_BUILDING_SCALE);
    } else {
      const kit = buildingKit(id, this.kingdom);
      const m = this.ghostMat;
      g = kit.build(Object.fromEntries(BMAT_KEYS.map((k) => [k, m])) as never, false);
    }
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.material = this.ghostMat;
        mesh.castShadow = false;
        mesh.renderOrder = 6;
      }
    });
    this.ghosts.set(id, g);
    return g;
  }

  /** edifícios deste sistema e dos outros reinos */
  allBuildings(): Building[] {
    const o = this.others();
    if (!o.length) return this.buildings;
    const out = [...this.buildings];
    for (const s of o) if (s !== this) out.push(...s.buildings);
    return out;
  }

  /** Inicia a obra: cria o edifício no estado de canteiro (sem nivelar ainda: o construtor prepara o terreno). */
  place(id: BuildingId, x: number, z: number, yaw: number, y: number): Building {
    const b = new Building(id, new THREE.Vector3(x, y, z), yaw, this.tex, this.kingdom, { style: this.style });
    this.adoptBuilding(b);
    b.setProgress(0);
    this.buildings.push(b);
    this.group.add(b.group);
    this.clearGround(b);
    this.blockNav(b, 1);
    return b;
  }
  /** liga o edifício ao sistema: dono, chão do entulho, navegação liberada na ruína e de volta na reconstrução */
  adoptBuilding(b: Building) {
    b.faction = this.faction;
    b.ground = (x, z) => this.world.groundAt(x, z);
    b.onRuin = (bb) => {
      this.blockNav(bb, -1);
      if (bb.passBlocked) {
        bb.passBlocked = false;
        this.nav.orect(bb.pos.x, bb.pos.z, 1.45, 2.2, bb.yaw, -1);
      }
      if (bb instanceof Port) for (let i = this.world.platforms.length - 1; i >= 0; i--) if (this.world.platforms[i].owner === bb.owner) this.world.platforms.splice(i, 1);
      this.onRuin?.(bb);
    };
    b.onRestart = (bb) => this.blockNav(bb, 1);
  }
  /** aviso de edifício caído (Reinos Rivais: território, avisos) */
  onRuin: ((b: Building) => void) | null = null;

  /** Remove uma obra cancelada (o chamador reembolsa). */
  cancel(b: Building) {
    this.blockNav(b, -1);
    b.group.removeFromParent();
    const i = this.buildings.indexOf(b);
    if (i >= 0) this.buildings.splice(i, 1);
  }
  /** tira do mapa uma ruína já limpa (o terreno fica livre para outra obra) */
  remove(b: Building) {
    if (b.state !== 'ruin') this.blockNav(b, -1);
    if (b.passBlocked) {
      b.passBlocked = false;
      this.nav.orect(b.pos.x, b.pos.z, 1.45, 2.2, b.yaw, -1);
    }
    b.dispose();
    const i = this.buildings.indexOf(b);
    if (i >= 0) this.buildings.splice(i, 1);
  }

  /** Nivelamento progressivo do terreno da obra (k = 0..1 do nivelamento completo). */
  flatten(b: Building, k: number, landOnly = false) {
    if (b instanceof Port) landOnly = true;
    const W = this.world;
    const g = W.height;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const hw = b.spec.w / 2 + 0.8, hd = b.spec.d / 2 + 0.8, fall = 3.5;
    const R = Math.hypot(hw, hd) + fall + 1;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let wz = Math.floor(b.pos.z - R); wz <= Math.ceil(b.pos.z + R); wz++)
      for (let wx = Math.floor(b.pos.x - R); wx <= Math.ceil(b.pos.x + R); wx++) {
        const dx = wx - b.pos.x, dz = wz - b.pos.z;
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (landOnly && lz > -1.2) continue;
        const ex = Math.max(0, Math.abs(lx) - hw), ez = Math.max(0, Math.abs(lz) - hd);
        const e = Math.hypot(ex, ez);
        if (e > fall) continue;
        const i = Math.round(wx - g.x0), j = Math.round(wz - g.z0);
        if (i < 0 || j < 0 || i >= g.sizeX || j >= g.sizeZ) continue;
        const idx = j * g.sizeX + i;
        const w = (1 - smooth(0, fall, e)) * k;
        g.data[idx] += (b.pos.y - g.data[idx]) * w;
        minX = Math.min(minX, wx); maxX = Math.max(maxX, wx); minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz);
      }
    if (minX > maxX) return;
    this.terrain.invalidate(minX, maxX, minZ, maxZ);
    this.nav.recost(W, minX, maxX, minZ, maxZ);
    this.veg.grid.version++;
  }

  /** Remove a vegetação rasteira, pedrinhas e troncos caídos sob a obra. */
  private clearGround(b: Building) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    // pegada + faixa de transição do nivelamento (onde o relevo muda)
    const hw = b.spec.w / 2 + 3.5, hd = b.spec.d / 2 + 3.5;
    const inside = (x: number, z: number) => {
      const dx = x - b.pos.x, dz = z - b.pos.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      return Math.abs(lx) < hw && Math.abs(lz) < hd;
    };
    const R = Math.hypot(hw, hd);
    for (const l of this.veg.layers)
      if (l.name.startsWith('ground.') || l.name.startsWith('andes.') || l.name.startsWith('rock.') || l.name.startsWith('log.')) l.hideWhere(inside, b.pos.x - R, b.pos.x + R, b.pos.z - R, b.pos.z + R);
  }

  /** remove as árvores sob o edifício (Porto inicial) */
  clearTrees(b: Building, margin: number) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    for (const [id, t] of this.veg.trees) {
      const p = new THREE.Vector3().setFromMatrixPosition(t.matrix);
      const dx = p.x - b.pos.x, dz = p.z - b.pos.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) > b.spec.w / 2 + margin || Math.abs(lz) > b.spec.d / 2 + margin + 4) continue;
      t.layer.hide(t.instance);
      this.nav.disc(p.x, p.z, Math.max(0.5, t.trunkRadius * 2), -1);
      this.veg.trees.delete(id);
    }
  }

  private blockNav(b: Building, delta: 1 | -1) {
    // conta uma vez só (ruína libera, reconstrução bloqueia de novo)
    if ((delta > 0) === b.navBlocked) return;
    b.navBlocked = delta > 0;
    for (const [cx, cz, hw, hd] of b.worldBlocks()) this.nav.orect(cx, cz, hw, hd, b.yaw, delta);
  }

  /**
   * Portões: abertos por padrão; fecham (passagem bloqueada na navegação) com inimigos a menos de 18 m
   * e ninguém do reino no vão; reabrem quando o perigo passa. Na ruína a passagem fica livre.
   */
  private updateGates() {
    for (const b of this.buildings) {
      if (b.spec.id !== 'gate') continue;
      let shut = false;
      if (b.state === 'done' && this.gateSense) {
        const s = this.gateSense(b);
        shut = s.foe && !s.friend;
      }
      b.gateWant = shut ? 0 : 1;
      if (shut !== b.passBlocked) {
        b.passBlocked = shut;
        this.nav.orect(b.pos.x, b.pos.z, 1.45, 2.2, b.yaw, shut ? 1 : -1);
      }
    }
  }

  /** Edifício sob o toque. */
  pick(ray: THREE.Ray): Building | null {
    let best: Building | null = null;
    let bd = 1e9;
    for (const b of this.buildings) {
      const d = b.rayHit(ray);
      if (d !== null && d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  update(dt: number, fx: Parameters<Building['update']>[1]) {
    for (const b of this.buildings) b.update(dt, fx);
    if ((this.gateT -= dt) <= 0) {
      this.gateT = 0.5;
      this.updateGates();
    }
  }
}

function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
