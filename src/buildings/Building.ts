import * as THREE from 'three';
import type { Target } from '../combat/Targets';
import type { Platform } from '../world/WorldMap';
import { BUILDINGS, BuildingId, BuildingSpec, KIT_BUILDINGS, KIT_BUILDING_SCALE } from './BuildingTypes';
import type { WindKit } from '../wind/WindKit';
import { buildingKit, Kit, makeBuildingMaterials, BMatKey, BUILD_DEPTH, RAMP } from './BuildingModels';
import type { CastleTextures } from './Castle';
import { Castle, PileKind } from './Castle';
import type { Cost, ResourceType } from '../game/Economy';
import type { DropPoint, Store } from './Store';
import { lumpGeometry } from '../units/Equipment';
import { patchMaterial } from '../render/Materials';

export type BuildingState = 'building' | 'done' | 'ruin';
type Fx = { emit: (k: 'fire' | 'darkSmoke' | 'dust' | 'smoke', x: number, y: number, z: number, n: number, o?: { spread?: number; size?: number; vy?: number }) => void };

let scaffoldMat: THREE.MeshStandardMaterial | null = null;
let pileMats: { log: THREE.Material; stone: THREE.Material } | null = null;

/**
 * Edifício do reino: modelo procedural com revelação progressiva (construção de baixo para cima,
 * andaimes e materiais no canteiro), alvo de combate (dano, incêndio, ruína e reconstrução).
 * O Salão Real usa o modelo do castelo aprovado.
 */
/** modelos procedurais por tipo (kit + geometrias), compartilhados entre edifícios iguais */
const MODEL_CACHE = new Map<string, { kit: Kit; parts: { geometry: THREE.BufferGeometry; lead: BMatKey; cast: boolean }[] }>();

/**
 * Pontos e bloqueios (referencial local, já escalados) de um edifício do kit `rp`. Bloqueio por
 * elemento, não por caixa única: a geometria real (partes estáticas, LOD0) é rasterizada numa grade
 * de 0,5 m e só o que fica entre 0,25 m e 2,0 m de altura (paredes, pilares, paliçadas, cochos,
 * bancadas) bloqueia — pisos, pátios e vãos de portão ficam livres; coberturas não contam.
 */
const KIT_LOCAL = new Map<string, { points: Record<string, THREE.Vector3>; blocks: [number, number, number, number][] }>();
export function kitLocal(kit: WindKit, id: BuildingId) {
  return kitShape(kit, KIT_BUILDINGS[id]!, KIT_BUILDING_SCALE);
}
/**
 * Forma ocupada por um modelo do kit (qualquer adereço de campanha também): triângulos do LOD0 entre
 * 0,25 e 2 m de altura rasterizados numa grade de 0,5 m → retângulos por fileira (nunca uma caixa
 * única); encaixes viram pontos locais (escalados).
 */
export function kitShape(kit: WindKit, model: string, S: number) {
  const key0 = model + '@' + S;
  const hit = KIT_LOCAL.get(key0);
  if (hit) return hit;
  const m = kit.get(model);
  const points: Record<string, THREE.Vector3> = {};
  for (const [n, sk] of m.sockets) {
    const key = n === 'SOCKET_ENTRADA' ? 'door' : n.replace(/^SOCKET_/, '').toLowerCase();
    points[key] = sk.p.clone().multiplyScalar(S);
  }
  const C = 0.5, b = m.box;
  const x0 = b.min.x * S - 1, z0 = b.min.z * S - 1;
  const nx = Math.ceil((b.max.x - b.min.x) * S / C) + 4, nz = Math.ceil((b.max.z - b.min.z) * S / C) + 4;
  const occ = new Uint8Array(nx * nz);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3();
  for (const part of m.parts) {
    if (part.pivot) continue;
    const g = part.lods[0], pos = g.getAttribute('position'), ix = g.index!;
    for (let t = 0; t < ix.count; t += 3) {
      A.fromBufferAttribute(pos, ix.getX(t)).multiplyScalar(S);
      B.fromBufferAttribute(pos, ix.getX(t + 1)).multiplyScalar(S);
      P.fromBufferAttribute(pos, ix.getX(t + 2)).multiplyScalar(S);
      const lo = Math.min(A.y, B.y, P.y), hi = Math.max(A.y, B.y, P.y);
      if (hi < 0.25 || lo > 2.0) continue;
      // amostras baricêntricas a cada ~0,2 m
      const L = Math.max(A.distanceTo(B), B.distanceTo(P), P.distanceTo(A));
      const n = Math.min(60, Math.ceil(L / 0.2));
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const u = i / n, v = j / n;
          Q.copy(A).multiplyScalar(1 - u - v).addScaledVector(B, u).addScaledVector(P, v);
          if (Q.y < 0.25 || Q.y > 2.0) continue;
          const cx = Math.floor((Q.x - x0) / C), cz = Math.floor((Q.z - z0) / C);
          if (cx >= 0 && cz >= 0 && cx < nx && cz < nz) occ[cz * nx + cx] = 1;
        }
    }
  }
  // fileiras de células contíguas viram retângulos
  const blocks: [number, number, number, number][] = [];
  for (let cz = 0; cz < nz; cz++) {
    let cx = 0;
    while (cx < nx) {
      if (!occ[cz * nx + cx]) {
        cx++;
        continue;
      }
      const a = cx;
      while (cx < nx && occ[cz * nx + cx]) cx++;
      blocks.push([x0 + ((a + cx) / 2) * C, z0 + (cz + 0.5) * C, ((cx - a) / 2) * C, C / 2]);
    }
  }
  const r = { points, blocks };
  KIT_LOCAL.set(key0, r);
  return r;
}

export class Building implements Target {
  static nextId = 1;
  /** kit `rp` (campanha): edifícios da fronteira */
  static rpKit: WindKit | null = null;
  readonly id = Building.nextId++;
  readonly faction = 'kingdom' as const;
  readonly targetKind = 'building' as const;
  readonly spec: BuildingSpec;
  readonly group = new THREE.Group();
  readonly pos: THREE.Vector3;
  state: BuildingState = 'building';
  progress = 0;
  hp: number;
  readonly maxHp: number;
  radius: number;
  fire = 0;
  /** custo pago (reembolso parcial ao cancelar) */
  paid: Cost = {};
  /** trabalhador construindo */
  builderId: number | null = null;
  /** viagens de material já entregues no canteiro */
  delivered = 0;
  /** etapa da preparação do terreno (0..1) */
  prep = 0;
  readonly castle: Castle | null = null;
  protected kit: Kit | null = null;
  private cut = { value: -999 };
  private scaffold: THREE.Group | null = null;
  private sitePile: THREE.InstancedMesh | null = null;
  private collapseT = -1;
  readonly local: { blocks: [number, number, number, number, number?][]; points: Record<string, THREE.Vector3>; smoke: THREE.Vector3[] };

  constructor(
    id: BuildingId,
    pos: THREE.Vector3,
    readonly yaw: number,
    tex: CastleTextures,
    kingdom: THREE.Color,
    opts: { pierLen?: number } = {},
  ) {
    this.spec = BUILDINGS[id];
    this.pos = pos.clone();
    this.hp = this.maxHp = this.spec.hp;
    this.radius = Math.max(this.spec.w, this.spec.d) * 0.45;
    if (id === 'hall') {
      this.castle = new Castle(tex, pos.clone(), kingdom, yaw);
      this.group.add(this.castle.group);
      this.castle.group.position.set(0, 0, 0);
      this.castle.group.rotation.y = 0;
      this.group.position.copy(pos);
      this.group.rotation.y = yaw;
      this.local = { blocks: [], points: { door: new THREE.Vector3(0, 0, 11) }, smoke: [] };
    } else if (KIT_BUILDINGS[id]) {
      // fronteira: modelo do kit com material próprio de obra (corte de baixo para cima)
      const kit = Building.rpKit!;
      this.group.add(kit.cutMesh(KIT_BUILDINGS[id]!, this.cut, KIT_BUILDING_SCALE));
      this.group.position.copy(pos);
      this.group.rotation.y = yaw;
      const L = kitLocal(kit, id);
      this.local = { blocks: L.blocks, points: L.points, smoke: [] };
    } else {
      // modelo por tipo gerado uma vez (geometria compartilhada); cada edifício tem os próprios
      // materiais (corte da obra) — erguer a 2ª casa não refaz a geometria (sem travadas)
      const key = `${id}|${kingdom.getHexString()}|${opts.pierLen ?? 0}`;
      let tpl = MODEL_CACHE.get(key);
      const mats = makeBuildingMaterials(tex, this.cut, pos.y);
      const depth = BUILD_DEPTH.get(this.cut);
      if (!tpl) {
        const kit = buildingKit(id, kingdom, opts);
        const grp = kit.build(mats, true, depth);
        tpl = { kit, parts: grp.children.map((m) => ({ geometry: (m as THREE.Mesh).geometry, lead: m.userData.lead as BMatKey, cast: m.castShadow })) };
        MODEL_CACHE.set(key, tpl);
        this.group.add(grp);
      } else {
        const grp = new THREE.Group();
        for (const p of tpl.parts) {
          const mesh = new THREE.Mesh(p.geometry, mats[p.lead]);
          mesh.userData.lead = p.lead;
          mesh.castShadow = p.cast;
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          if (depth) mesh.customDepthMaterial = depth;
          grp.add(mesh);
        }
        this.group.add(grp);
      }
      const kit = tpl.kit;
      this.kit = kit;
      this.group.position.copy(pos);
      this.group.rotation.y = yaw;
      this.local = { blocks: kit.blocks, points: kit.points, smoke: kit.smoke };
    }
    this.group.name = `edificio.${id}`;
    this.group.updateMatrixWorld(true);
  }

  get alive() {
    return this.state !== 'ruin';
  }
  get done() {
    return this.state === 'done';
  }

  toWorld(x: number, y: number, z: number, out = new THREE.Vector3()) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return out.set(this.pos.x + x * c + z * s, this.pos.y + y, this.pos.z - x * s + z * c);
  }
  point(name: string, out = new THREE.Vector3()) {
    const p = this.local.points[name] ?? this.local.points.door ?? new THREE.Vector3(0, 0, this.spec.d / 2 + 1.5);
    return this.toWorld(p.x, p.y, p.z, out);
  }
  /** retângulos ocupados no mundo: [cx, cz, hw, hd] (rotação = yaw) */
  worldBlocks(): [number, number, number, number][] {
    if (this.castle) return this.castle.oboxes;
    return this.local.blocks.map(([x, z, hw, hd]) => {
      const p = this.toWorld(x, 0, z);
      return [p.x, p.z, hw, hd];
    });
  }

  aimPoint(out: THREE.Vector3) {
    return this.toWorld(0, Math.min(6, this.spec.h * 0.45), 0, out);
  }

  // ------------------------------------------------------------------ construção
  /** Progresso visível (0..1): fundação → paredes → telhado; andaimes durante a obra. */
  setProgress(p: number) {
    this.progress = Math.max(0, Math.min(1, p));
    if (this.castle) {
      this.castle.setBuildProgress(this.progress);
    } else {
      this.cut.value = this.progress >= 1 ? 999 : this.pos.y - 0.6 + this.progress * (this.spec.h + 0.8);
    }
    const showScaffold = this.progress > 0.04 && this.progress < 0.985 && this.state === 'building';
    if (showScaffold && !this.scaffold) this.buildScaffold();
    if (this.scaffold) {
      this.scaffold.visible = showScaffold;
      // os andaimes sobem junto com as paredes
      const H = this.scaffold.userData.H as number;
      this.scaffold.scale.y = Math.min(1, Math.max(0.15, (this.progress * this.spec.h * (this.castle ? 0.75 : 1) + 1.8) / H));
    }
    if (this.sitePile) {
      // os materiais do canteiro são consumidos conforme a obra avança
      const avail = this.delivered / Math.max(1, this.spec.trips);
      const n = Math.round(this.sitePile.instanceMatrix.count * Math.max(0, avail - this.progress * 0.95));
      this.sitePile.count = Math.max(0, n);
    }
  }

  complete() {
    this.state = 'done';
    this.hp = this.maxHp;
    this.setProgress(1);
    if (this.scaffold) {
      this.scaffold.removeFromParent();
      this.scaffold = null;
    }
    if (this.sitePile) {
      this.sitePile.removeFromParent();
      this.sitePile = null;
    }
  }

  /** material entregue no canteiro (pilha visível de toras e blocos) */
  addSiteMaterial() {
    this.delivered++;
    if (!this.sitePile) {
      pileMats ??= {
        log: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.9 }), {}),
        stone: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.85 }), {}),
      };
      const g = new THREE.CylinderGeometry(0.14, 0.15, 2.4, 8).rotateZ(Math.PI / 2);
      const im = new THREE.InstancedMesh(g, pileMats.log, 24);
      const m = new THREE.Matrix4();
      const site = this.sitePoint();
      for (let i = 0; i < 24; i++) {
        const layer = i < 10 ? 0 : i < 18 ? 1 : 2;
        const k = layer === 0 ? i : layer === 1 ? i - 10 : i - 18;
        m.compose(new THREE.Vector3(0, 0.15 + layer * 0.26, (k - (layer === 0 ? 4.5 : layer === 1 ? 3.5 : 2.5)) * 0.29), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
        im.setMatrixAt(i, m);
      }
      im.position.copy(site);
      im.rotation.y = this.yaw;
      im.castShadow = im.receiveShadow = true;
      im.count = 0;
      this.sitePile = im;
      this.group.parent?.add(im);
    }
    this.setProgress(this.progress);
  }
  /** canteiro: ponto junto à frente do edifício onde o material é descarregado */
  sitePoint(out = new THREE.Vector3()) {
    const p = this.castle ? this.toWorld(-10, 0, 10.5, out) : this.toWorld(-this.spec.w * 0.3, 0, this.spec.d * 0.5 + 1.4, out);
    p.y = this.pos.y;
    return p;
  }

  private buildScaffold() {
    scaffoldMat ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 0.9 }), {}) as THREE.MeshStandardMaterial;
    const pole = new THREE.CylinderGeometry(0.06, 0.07, 1, 5);
    const plank = new THREE.BoxGeometry(1, 0.05, 0.5);
    const mats: THREE.Matrix4[] = [], planks: THREE.Matrix4[] = [];
    const W = this.castle ? 28 : this.spec.w * 0.92, D = this.castle ? 22 : this.spec.d * 0.75;
    const cz = this.castle ? -3.5 : this.local.blocks[0]?.[1] ?? 0, cx = this.castle ? 0 : this.local.blocks[0]?.[0] ?? 0;
    const H = Math.min(this.spec.h * 0.8, this.castle ? 16 : this.spec.h);
    const q = new THREE.Quaternion();
    const per = 3.2;
    const ring: [number, number][] = [];
    for (let x = -W / 2; x <= W / 2 + 0.01; x += per) ring.push([x, -D / 2 - 0.7], [x, D / 2 + 0.7]);
    for (let z = -D / 2 + per; z < D / 2; z += per) ring.push([-W / 2 - 0.7, z], [W / 2 + 0.7, z]);
    for (const [x, z] of ring) mats.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + x, H / 2, cz + z), q, new THREE.Vector3(1, H, 1)));
    for (let y = 2; y < H; y += 2.6) {
      for (const s of [1, -1]) {
        planks.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, y, cz + s * (D / 2 + 0.7)), q, new THREE.Vector3(W + 1, 1, 1)));
        planks.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + s * (W / 2 + 0.7), y, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(D + 1, 1, 1)));
      }
    }
    const g = new THREE.Group();
    const a = new THREE.InstancedMesh(pole, scaffoldMat, mats.length);
    mats.forEach((m, i) => a.setMatrixAt(i, m));
    const b = new THREE.InstancedMesh(plank, scaffoldMat, planks.length);
    planks.forEach((m, i) => b.setMatrixAt(i, m));
    a.castShadow = b.castShadow = true;
    g.add(a, b);
    g.userData.H = H;
    this.scaffold = g;
    this.group.add(g);
  }

  // ------------------------------------------------------------------ combate e ruína
  hit(damage: number, from: THREE.Vector3, opts: { fire?: boolean; point?: THREE.Vector3; heavy?: boolean } = {}) {
    if (!this.alive) return;
    if (this.castle) {
      this.castle.hit(damage, from, opts);
      this.hp = this.castle.hp;
      if (!this.castle.alive) this.state = 'ruin';
      return;
    }
    this.hp -= damage * (opts.heavy ? 0.45 : 0.35);
    if (opts.fire) this.fire = Math.min(1, this.fire + 0.2);
    if (this.hp <= 0) this.ruin();
  }
  ruin() {
    this.state = 'ruin';
    this.hp = 0;
    this.collapseT = 0;
  }

  update(dt: number, fx: Fx) {
    if (this.castle) {
      this.castle.update(dt, fx);
      if (this.castle.hp <= 0 && this.state !== 'ruin') this.state = 'ruin';
      return;
    }
    // chaminés acesas (casas habitadas, forja)
    if (this.state === 'done') {
      for (const s of this.local.smoke) {
        if (Math.random() > dt * 1.6) continue;
        const w = this.toWorld(s.x, s.y, s.z);
        fx.emit('smoke', w.x, w.y, w.z, 1, { spread: 0.2, size: 0.9, vy: 0.8 });
      }
      if (this.spec.id === 'blacksmith' && Math.random() < dt * 6) {
        const f = this.point('forge');
        fx.emit('fire', f.x, f.y + 0.1, f.z, 1, { spread: 0.25, size: 0.45, vy: 0.4 });
      }
    }
    if (this.fire > 0) {
      this.fire = Math.max(0, this.fire - dt * 0.02);
      this.hp -= this.fire * 5 * dt;
      if (Math.random() < dt * 8 * this.fire) {
        const p = this.toWorld((Math.random() - 0.5) * this.spec.w * 0.7, this.spec.h * (0.4 + Math.random() * 0.5), (Math.random() - 0.5) * this.spec.d * 0.6);
        fx.emit('fire', p.x, p.y, p.z, 2, { spread: 1, size: 1.3 });
        fx.emit('darkSmoke', p.x, p.y + 1.5, p.z, 1, { spread: 0.8, size: 1.6 });
      }
      if (this.hp <= 0 && this.state !== 'ruin') this.ruin();
    }
    if (this.collapseT >= 0 && this.collapseT < 6) {
      this.collapseT += dt;
      const t = Math.min(1, this.collapseT / 5);
      this.cut.value = this.pos.y + this.spec.h * (1 - t * 0.82);
      if (Math.random() < dt * 14 && t < 1) {
        const p = this.toWorld((Math.random() - 0.5) * this.spec.w, 0, (Math.random() - 0.5) * this.spec.d);
        fx.emit('dust', p.x, this.cut.value, p.z, 3, { spread: 2, size: 2.6, vy: -0.8 });
      }
    }
  }

  /** Reconstrução de um edifício único destruído: volta ao canteiro. */
  restartConstruction() {
    this.state = 'building';
    this.hp = this.maxHp;
    this.fire = 0;
    this.collapseT = -1;
    this.delivered = 0;
    this.prep = 1;
    this.setProgress(0);
    if (this.castle) this.castle.restore();
  }

  /** Raio de seleção por toque: caixa do edifício. */
  rayHit(ray: THREE.Ray): number | null {
    const hw = this.spec.w / 2, hd = this.spec.d / 2;
    // raio no referencial local
    const o = ray.origin.clone().sub(this.pos).applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.yaw);
    const d = ray.direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.yaw);
    const box = new THREE.Box3(new THREE.Vector3(-hw, -1, -hd), new THREE.Vector3(hw, Math.max(4, this.spec.h * 0.7), hd));
    const hit = new THREE.Ray(o, d).intersectBox(box, new THREE.Vector3());
    return hit ? hit.distanceTo(o) : null;
  }
}

// ====================================================================== Porto
const PILE_KEYS: PileKind[] = ['wood', 'gold', 'iron', 'clay', 'food', 'wool', 'manure'];

/**
 * Porto: único edifício inicial. Armazém provisório (antes do Salão Real), área de armazenamento das
 * mercadorias de exportação (pilhas visíveis: toras, minério, argila, sacos, fardos, caixas),
 * píer com ponto de atracação do cargueiro.
 */
/** altura do tabuleiro do píer e onde a rampa o encontra (z local), conforme o modelo do porto */
const PIER_DECK = RAMP.top, RAMP_TOP_Z = RAMP.z1, RAMP_FOOT_Z = RAMP.z1 - RAMP.run;

export class Port extends Building implements Store {
  readonly drop: Record<PileKind, DropPoint>;
  readonly gate: THREE.Vector3;
  readonly yardCenter: THREE.Vector3;
  private piles: Partial<Record<PileKind, THREE.InstancedMesh>> = {};
  private slots: Partial<Record<PileKind, THREE.Matrix4[]>> = {};
  readonly pierLen: number;
  /** dono dos pisos (rampa/tabuleiro) no `WorldMap.platforms` — 'port' (aldeia) ou 'port.n' (fronteira) */
  readonly owner: string;

  constructor(pos: THREE.Vector3, yaw: number, tex: CastleTextures, kingdom: THREE.Color, pierLen: number, opts: { owner?: string; built?: boolean } = {}) {
    super('port', pos, yaw, tex, kingdom, { pierLen });
    this.pierLen = pierLen;
    this.owner = opts.owner ?? 'port';
    if (opts.built !== false) {
      this.state = 'done';
      this.setProgress(1);
    }
    const st = this.local.points.storage;
    const W = (x: number, z: number) => this.toWorld(st.x + x, 0, st.z + z);
    // pontos de entrega ao redor do estrado (o trabalhador fica de frente para a pilha)
    const f = (lx: number, lz: number) => Math.atan2(lx, lz) + this.yaw;
    this.drop = {
      wood: { stand: W(-1.2, 3.4), facing: f(0, -1), pile: W(-1.6, 1.4) },
      gold: { stand: W(1.0, 3.4), facing: f(0, -1), pile: W(0.6, 1.5) },
      iron: { stand: W(2.6, 3.4), facing: f(0, -1), pile: W(2.2, 1.5) },
      clay: { stand: W(4.6, 0.8), facing: f(-1, 0), pile: W(2.6, 0.0) },
      food: { stand: W(4.6, -1.0), facing: f(-1, 0), pile: W(2.4, -1.4) },
      wool: { stand: W(-0.2, 3.4), facing: f(0, -1), pile: W(-0.4, 0.4) },
      manure: { stand: W(-3.6, -1.6), facing: f(1, 0), pile: W(-1.8, -1.6) },
    };
    this.gate = this.point('camp');
    this.yardCenter = W(0, 3);
    this.buildPiles();
  }

  dropFor(r: ResourceType): DropPoint {
    const k: PileKind = r === 'potato' || r === 'quinoa' || r === 'barley' || r === 'fava' || r === 'milk' ? 'food' : r === 'aeralite' ? 'gold' : (r as PileKind);
    // recurso sem pilha própria no Porto: entrega no estrado de mantimentos (nunca sem destino)
    return this.drop[k] ?? this.drop.food;
  }
  addStock() {
    /* as pilhas seguem o estoque real (refreshPiles) */
  }

  /** pé da rampa do píer, em terra firme (onde as pessoas começam a subir) */
  pierFoot(out = new THREE.Vector3()) {
    this.point('pierFoot', out);
    out.y = this.pos.y;
    return out;
  }
  /**
   * Pisos do porto (mundo): a rampa (do pé, em terra, até encontrar o tabuleiro) e o tabuleiro do
   * píer. Alturas = superfície de cima das tábuas do modelo (`buildingKit` 'port').
   */
  platforms(): Platform[] {
    const P = (lz: number) => this.toWorld(0, 0, lz);
    const L = this.pierLen, y0 = this.pos.y;
    const q1 = P(L);
    // patamar de terra batida diante da rampa (a área do porto é bloqueada na grade de navegação):
    // liga as células livres da grade (z ≤ −7,5) ao pé da rampa, entre a parede do armazém (x −0,5)
    // e o estrado do armazenamento (x 1,6), descontado o raio do corpo
    const a0 = this.toWorld(0.6, 0, -8.2), a1 = this.toWorld(0.6, 0, RAMP_FOOT_Z);
    const r0 = this.toWorld(RAMP.x, 0, RAMP_FOOT_Z), r1 = this.toWorld(RAMP.x, 0, RAMP_TOP_Z), d0 = P(RAMP_TOP_Z);
    // no tabuleiro: os cabeços (x ±1,7) ficam fora da faixa útil; o guindaste é obstáculo
    const crane = ([[-2.5, 1.0], [-3.4, 0.7], [-1.6, 0.7]] as const).map(([dz, r]): [number, number, number] => {
      const w = this.toWorld(-1.2, 0, L + dz);
      return [w.x, w.z, r];
    });
    return [
      { ax: a0.x, az: a0.z, bx: a1.x, bz: a1.z, ha: y0, hb: y0, hw: 0.8, owner: this.owner },
      { ax: r0.x, az: r0.z, bx: r1.x, bz: r1.z, ha: y0 + PIER_DECK - RAMP.rise, hb: y0 + PIER_DECK, hw: RAMP.w / 2 - 0.2, owner: this.owner },
      { ax: d0.x, az: d0.z, bx: q1.x, bz: q1.z, ha: y0 + PIER_DECK, hb: y0 + PIER_DECK, hw: 1.3, owner: this.owner, holes: crane },
    ];
  }
  /** sobe/desce a rampa entre o pé (terra) e o tabuleiro do píer, pisando nas tábuas da rampa */
  rampTransfer(u: { transfer: unknown }, up: boolean, clip: string, then: () => void) {
    const pts = [
      () => this.pierFoot(new THREE.Vector3()),
      () => this.toWorld(RAMP.x, PIER_DECK - RAMP.rise / 2, RAMP_TOP_Z - RAMP.run / 2),
      () => this.toWorld(RAMP.x, PIER_DECK, RAMP_TOP_Z),
      () => this.pierRoot(new THREE.Vector3()),
    ];
    if (!up) pts.reverse();
    const legs = [0.95, 0.9, 1.0];
    const go = (i: number) => {
      if (i >= 3) return then();
      u.transfer = { from: pts[i], to: pts[i + 1], t: 0, dur: legs[up ? i : 2 - i], arc: 0, clip, onDone: () => go(i + 1) };
    };
    go(0);
  }
  pierRoot(out = new THREE.Vector3()) {
    return this.point('pierRoot', out);
  }
  pierEnd(out = new THREE.Vector3()) {
    return this.point('pierEnd', out);
  }
  /** pose de atracação do cargueiro: ao lado da ponta do píer, proa ao longo do píer */
  berth(beam: number) {
    const L = this.pierLen;
    const p = this.toWorld(1.8 + beam / 2 + 0.5, 0, L - 7);
    return { x: p.x, z: p.z, heading: this.yaw };
  }

  private buildPiles() {
    const mats = {
      wood: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.9 }), {}),
      gold: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8a7a55, roughness: 0.6, metalness: 0.35 }), {}),
      iron: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x5a4438, roughness: 0.8, metalness: 0.2 }), {}),
      clay: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.95 }), {}),
      food: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xa08a62, roughness: 0.95 }), {}),
      wool: patchMaterial(new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 1 }), {}),
      manure: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x3e2f22, roughness: 1 }), {}),
    };
    const geos: Record<PileKind, THREE.BufferGeometry> = {
      wood: new THREE.CylinderGeometry(0.13, 0.14, 2.2, 8).rotateZ(Math.PI / 2),
      gold: new THREE.BoxGeometry(0.5, 0.4, 0.4),
      iron: new THREE.BoxGeometry(0.55, 0.42, 0.42),
      clay: lumpGeometry(5).scale(5, 4, 5),
      food: new THREE.SphereGeometry(0.28, 8, 6).scale(1, 0.85, 0.82),
      wool: new THREE.SphereGeometry(0.3, 10, 7).scale(1.3, 0.8, 1),
      manure: lumpGeometry(9).scale(4.4, 3, 4.4),
    };
    const st = this.local.points.storage;
    const centers: Record<PileKind, [number, number]> = { wood: [-1.6, 1.4], gold: [0.6, 1.5], iron: [2.2, 1.5], clay: [2.6, 0.0], food: [2.4, -1.4], wool: [-0.4, 0.4], manure: [-1.8, -1.6] };
    let sd = 11;
    const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (const k of PILE_KEYS) {
      const N = 30;
      const im = new THREE.InstancedMesh(geos[k], mats[k], N);
      const slots: THREE.Matrix4[] = [];
      for (let i = 0; i < N; i++) {
        const layer = i < 12 ? 0 : i < 21 ? 1 : i < 27 ? 2 : 3;
        const kk = layer === 0 ? i : layer === 1 ? i - 12 : layer === 2 ? i - 21 : i - 27;
        const cols = k === 'wood' ? 6 - layer : 4 - Math.min(layer, 2);
        const [cx, cz] = centers[k];
        const x = k === 'wood' ? cx : cx + ((kk % cols) - (cols - 1) / 2) * 0.5;
        const z = k === 'wood' ? cz + (kk - (cols - 1) / 2) * 0.28 : cz + (Math.floor(kk / cols) - 1) * 0.45;
        const y = 0.12 + (k === 'wood' ? 0.13 + layer * 0.24 : 0.2 + layer * 0.38);
        const lp = new THREE.Vector3(st.x + x + (rr() - 0.5) * 0.05, y, st.z + z);
        slots.push(new THREE.Matrix4().compose(lp, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, k === 'wood' ? 0 : rr() * 0.6, 0)), new THREE.Vector3(1, 1, 1)));
      }
      im.count = 0;
      im.castShadow = im.receiveShadow = true;
      this.piles[k] = im;
      this.slots[k] = slots;
      this.group.add(im);
    }
  }
  /** pilhas visíveis conforme o que está fisicamente no armazém do porto */
  refreshPiles(amount: Record<PileKind, number>) {
    for (const k of PILE_KEYS) {
      const im = this.piles[k]!;
      const s = this.slots[k]!;
      const n = Math.min(s.length, Math.ceil(amount[k] / (k === 'wood' ? 5 : 4)));
      if (n === im.count) continue;
      for (let i = 0; i < n; i++) im.setMatrixAt(i, s[i]);
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    }
  }
}

export type { BMatKey };
