import * as THREE from 'three';
import type { Target, FactionId, HitOpts } from '../combat/Targets';
import type { Platform } from '../world/WorldMap';
import { BUILDINGS, BuildingId, BuildingSpec, KIT_BUILDINGS, KIT_BUILDING_SCALE } from './BuildingTypes';
import type { WindKit } from '../wind/WindKit';
import { buildingKit, Kit, makeBuildingMaterials, BMatKey, BUILD_DEPTH, RAMP, gateLeafKit, type BStyle } from './BuildingModels';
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
let debrisMat: THREE.MeshStandardMaterial | null = null;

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
  /** dono (reino do jogador ou rival); edifícios tomados mudam de dono */
  faction: FactionId = 'kingdom';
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
  /** entulho restante (unidades de trabalho de limpeza) e total ao desabar */
  rubble = 0;
  rubbleTotal = 0;
  /** portão da muralha: folhas, abertura atual (0 fechado … 1 aberto), pedida, e passagem bloqueada */
  readonly leaves: THREE.Group[] = [];
  gateK = 1;
  gateWant = 1;
  passBlocked = false;
  /** a pegada está bloqueada na grade de navegação */
  navBlocked = false;
  /** reconstrução de uma ruína (bloqueia a navegação de novo) */
  onRestart: ((b: Building) => void) | null = null;
  /** chamado uma vez quando o edifício cai (libera a navegação, território, avisos) */
  onRuin: ((b: Building) => void) | null = null;
  /** blocos do desabamento: caem com gravidade e viram o entulho da ruína */
  private debris: THREE.InstancedMesh | null = null;
  private pieces: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: THREE.Vector3; rest: boolean; on: boolean }[] = [];
  /** última vez que um aviso de ataque saiu (s de jogo) */
  lastHitT = -1e9;
  static now = 0;
  static onAttacked?: (b: Building, by: unknown) => void;
  readonly local: { blocks: [number, number, number, number, number?][]; points: Record<string, THREE.Vector3>; smoke: THREE.Vector3[] };

  constructor(
    id: BuildingId,
    pos: THREE.Vector3,
    readonly yaw: number,
    tex: CastleTextures,
    kingdom: THREE.Color,
    opts: { pierLen?: number; style?: BStyle } = {},
  ) {
    this.spec = BUILDINGS[id];
    this.pos = pos.clone();
    this.hp = this.maxHp = this.spec.hp;
    this.radius = Math.max(this.spec.w, this.spec.d) * 0.45;
    if (id === 'hall') {
      this.castle = new Castle(tex, pos.clone(), kingdom, yaw, opts.style ?? 'kingdom');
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
      const key = `${id}|${kingdom.getHexString()}|${opts.pierLen ?? 0}|${opts.style ?? 'kingdom'}`;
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
      // portão da muralha: duas folhas articuladas (mesmos materiais: sobem com a obra)
      if (id === 'gate') {
        for (const side of [-1, 1] as const) {
          const pivot = new THREE.Group();
          pivot.position.set(side * 1.4, 0, 1.5 - 0.42);
          pivot.add(gateLeafKit(side).build(mats, true, depth));
          this.group.add(pivot);
          this.leaves.push(pivot);
        }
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
  /** estrutura de pedra (forte, torre, muralha): o fogo pega pouco */
  get stone() {
    return this.spec.id === 'fort' || this.spec.id === 'tower' || this.spec.id === 'hall';
  }
  /**
   * Dano por tipo (Reinos Rivais, etapa 3): cerco (catapulta, bombarda) derruba; bala de canhão de navio
   * quase tanto; infantaria com tochas causa pouco (golpes lentos com fogo); flechas quase nada, a não
   * ser incendiárias.
   */
  hit(damage: number, from: THREE.Vector3, opts: HitOpts & { siege?: boolean; torch?: boolean; arrow?: boolean } = {}) {
    if (!this.alive) return;
    let k = 0.35, burn = opts.fire ? 0.12 : 0;
    if (opts.siege) k = 1;
    else if (opts.torch) {
      k = 0.3;
      burn = this.stone ? 0.01 : 0.05;
    } else if (opts.arrow) {
      k = opts.fire ? 0.06 : 0.02;
      burn = opts.fire ? (this.stone ? 0.01 : 0.06) : 0;
    } else if (opts.heavy) k = 0.8;
    if (Building.now - this.lastHitT > 20) Building.onAttacked?.(this, opts.by);
    this.lastHitT = Building.now;
    if (this.castle) {
      // o castelo aplica a própria absorção da alvenaria (0,3–0,4): compensa para a mesma escala
      this.castle.hit(damage * k / (opts.heavy || opts.siege ? 0.4 : 0.3), from, { ...opts, fire: burn > 0.03, heavy: opts.heavy || opts.siege });
      this.hp = this.castle.hp;
      if (!this.castle.alive && this.state !== 'ruin') this.ruin();
      return;
    }
    this.hp -= damage * k;
    if (burn) this.fire = Math.min(1, this.fire + burn);
    if (this.hp <= 0) this.ruin();
  }
  /** distância de (x, z) à pegada do edifício (0 dentro dela): alcance de quem ataca o edifício */
  edgeDist(x: number, z: number) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const hw = this.castle ? 15 : this.spec.w / 2, hd = this.castle ? 12 : this.spec.d / 2;
    return Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(lz) - hd));
  }
  /** ponto da borda da pegada mais próximo de (x, z) — para onde caminha quem ataca com tochas */
  edgePoint(x: number, z: number, out = new THREE.Vector3()) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const hw = (this.castle ? 15 : this.spec.w / 2) + 1, hd = (this.castle ? 12 : this.spec.d / 2) + 1;
    let px = Math.max(-hw, Math.min(hw, lx)), pz = Math.max(-hd, Math.min(hd, lz));
    if (Math.abs(px) < hw && Math.abs(pz) < hd) {
      if (hw - Math.abs(px) < hd - Math.abs(pz)) px = Math.sign(px || 1) * hw;
      else pz = Math.sign(pz || 1) * hd;
    }
    return this.toWorld(px, 0, pz, out);
  }
  ruin() {
    if (this.state === 'ruin') return;
    const wasDone = this.state === 'done' || this.progress > 0.2;
    this.state = 'ruin';
    this.hp = 0;
    this.collapseT = 0;
    this.fire = Math.max(this.fire, wasDone ? 0.5 : 0);
    // entulho proporcional ao que estava erguido (custo em madeira/argila); obra no começo quase não deixa nada
    const c = this.spec.cost;
    this.rubbleTotal = this.rubble = Math.max(1, Math.round(((c.wood ?? 0) + (c.clay ?? 0)) * 0.03 * Math.max(0.2, this.progress)));
    if (this.scaffold) this.scaffold.visible = false;
    if (this.sitePile) this.sitePile.count = 0;
    this.onRuin?.(this);
  }
  /** fração do entulho ainda no terreno (1 = recém-caído) */
  get rubbleFrac() {
    return this.rubbleTotal > 0 ? this.rubble / this.rubbleTotal : 0;
  }
  /** retira uma carga de entulho (limpeza): a ruína baixa e os blocos somem aos poucos */
  takeRubble(): boolean {
    if (this.rubble <= 0) return false;
    this.rubble--;
    const f = this.rubbleFrac;
    if (!this.castle) this.cut.value = this.pos.y - 0.6 + (this.spec.h * 0.18 + 0.6) * f;
    if (this.debris) this.debris.count = Math.ceil(this.pieces.length * f);
    if (this.castle?.rubble) this.castle.rubble.count = Math.ceil(this.castle.rubble.instanceMatrix.count * f);
    return true;
  }

  /** blocos de pedra/madeira que caem durante o desabamento e ficam como entulho */
  private makeDebris() {
    const g = new THREE.IcosahedronGeometry(0.5, 0);
    const pp = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) pp.setXYZ(i, pp.getX(i) * (0.8 + ((i * 7) % 5) * 0.1), pp.getY(i) * 0.65, pp.getZ(i) * (0.9 + ((i * 3) % 4) * 0.08));
    g.computeVertexNormals();
    debrisMat ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0x8e8982, roughness: 0.92 }), {}) as THREE.MeshStandardMaterial;
    const N = Math.min(140, Math.round(20 + this.spec.w * this.spec.d * 0.35));
    const im = new THREE.InstancedMesh(g, debrisMat, N);
    im.castShadow = im.receiveShadow = true;
    im.count = 0;
    im.frustumCulled = false;
    let sd = this.id * 97 + 13;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      // nasce numa face da parede (a parte que cai), com um empurrão para fora
      const side = Math.floor(rnd() * 4);
      const u = rnd() * 2 - 1;
      const hw = this.spec.w / 2, hd = this.spec.d / 2;
      const lx = side < 2 ? u * hw : (side === 2 ? 1 : -1) * hw;
      const lz = side < 2 ? (side === 0 ? 1 : -1) * hd : u * hd;
      const w = this.toWorld(lx * 0.9, 0, lz * 0.9);
      const out = new THREE.Vector3(w.x - this.pos.x, 0, w.z - this.pos.z).normalize().multiplyScalar(0.6 + rnd() * 2.2);
      const sc = 0.45 + rnd() * 1.0;
      this.pieces.push({ p: w, v: out.setY(rnd() * 1.5), r: new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3), w: new THREE.Vector3(rnd() * 4 - 2, rnd() * 4 - 2, rnd() * 4 - 2), s: new THREE.Vector3(sc * (0.9 + rnd() * 0.6), sc, sc * (0.9 + rnd() * 0.5)), rest: false, on: false });
    }
    this.debris = im;
    this.group.parent?.add(im);
  }
  private stepDebris(dt: number, t: number, ground: (x: number, z: number) => number) {
    if (!this.debris) this.makeDebris();
    const im = this.debris!;
    const n = this.pieces.length;
    const want = Math.min(n, Math.ceil(n * Math.min(1, t * 1.2)));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    let moving = false;
    for (let i = 0; i < want; i++) {
      const pc = this.pieces[i];
      if (!pc.on) {
        // solta da altura atual do corte (o que está caindo agora)
        pc.on = true;
        pc.p.y = Math.max(this.pos.y + 0.5, this.cut.value - 0.5);
      }
      if (!pc.rest) {
        moving = true;
        pc.v.y -= 9.8 * dt;
        pc.p.addScaledVector(pc.v, dt);
        pc.r.x += pc.w.x * dt;
        pc.r.y += pc.w.y * dt;
        pc.r.z += pc.w.z * dt;
        const gy = ground(pc.p.x, pc.p.z) + pc.s.y * 0.22;
        if (pc.p.y <= gy) {
          // quica pouco e assenta rente ao chão (nunca flutua nem atravessa o terreno)
          pc.p.y = gy;
          if (Math.abs(pc.v.y) > 2.2) {
            pc.v.y *= -0.25;
            pc.v.x *= 0.45;
            pc.v.z *= 0.45;
            pc.w.multiplyScalar(0.5);
          } else {
            pc.rest = true;
            pc.p.y = gy;
          }
        }
      }
      m.compose(pc.p, q.setFromEuler(pc.r), pc.s);
      im.setMatrixAt(i, m);
    }
    im.count = want;
    im.instanceMatrix.needsUpdate = moving || want > 0;
  }

  /** altura do chão (injetada pelo sistema de edifícios): o entulho assenta no relevo */
  ground: ((x: number, z: number) => number) | null = null;
  update(dt: number, fx: Fx) {
    if (this.leaves.length) {
      const want = this.state === 'done' ? this.gateWant : this.state === 'ruin' ? this.gateK : 1;
      this.gateK += THREE.MathUtils.clamp(want - this.gateK, -dt * 0.7, dt * 0.7);
      this.leaves[0].rotation.y = this.gateK * 1.45;
      this.leaves[1].rotation.y = -this.gateK * 1.45;
    }
    if (this.castle) {
      this.castle.update(dt, fx);
      if (this.castle.hp <= 0 && this.state !== 'ruin') this.ruin();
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
    // estados de dano: danificado (fumaça clara nas rachaduras), em chamas (fogo próprio), ruína fumegante
    if (this.state !== 'ruin' && this.hp < this.maxHp * 0.7 && Math.random() < dt * (this.hp < this.maxHp * 0.4 ? 3 : 1)) {
      const p = this.toWorld((Math.random() - 0.5) * this.spec.w * 0.8, this.spec.h * (0.3 + Math.random() * 0.4), (Math.random() - 0.5) * this.spec.d * 0.8);
      fx.emit(this.hp < this.maxHp * 0.4 ? 'darkSmoke' : 'smoke', p.x, p.y, p.z, 1, { spread: 0.8, size: 1.4 });
      if (this.hp < this.maxHp * 0.4 && !this.stone) this.fire = Math.max(this.fire, 0.15);
    }
    if (this.collapseT >= 0 && this.collapseT < 9) {
      this.collapseT += dt;
      const t = Math.min(1, this.collapseT / 5);
      // desmorona em pedaços: o corte desce e os blocos da parte que cai despencam com gravidade
      if (this.rubble > 0 || this.rubbleTotal === 0) this.cut.value = this.pos.y + this.spec.h * (1 - t * 0.82);
      if (this.ground) this.stepDebris(dt, t, this.ground);
      if (Math.random() < dt * 14 && t < 1) {
        const p = this.toWorld((Math.random() - 0.5) * this.spec.w, 0, (Math.random() - 0.5) * this.spec.d);
        fx.emit('dust', p.x, this.cut.value, p.z, 3, { spread: 2, size: 2.6, vy: -0.8 });
        if (Math.random() < 0.4) fx.emit('dust', p.x, this.pos.y + 0.6, p.z, 2, { spread: 2.5, size: 3 });
      }
    } else if (this.state === 'ruin' && this.rubble > 0 && Math.random() < dt * 0.5 && this.collapseT < 120) {
      this.collapseT += dt;
      const p = this.toWorld((Math.random() - 0.5) * this.spec.w * 0.6, 0.5, (Math.random() - 0.5) * this.spec.d * 0.6);
      fx.emit('darkSmoke', p.x, p.y, p.z, 1, { spread: 0.8, size: 1.6 });
    }
  }

  /** tira o edifício (e o entulho) da cena — terreno limpo */
  dispose() {
    this.group.removeFromParent();
    this.debris?.removeFromParent();
    this.sitePile?.removeFromParent();
  }

  /** Reconstrução de um edifício único destruído: volta ao canteiro. */
  restartConstruction() {
    this.onRestart?.(this);
    this.rubble = this.rubbleTotal = 0;
    if (this.debris) {
      this.debris.removeFromParent();
      this.debris = null;
      this.pieces.length = 0;
    }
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

  constructor(pos: THREE.Vector3, yaw: number, tex: CastleTextures, kingdom: THREE.Color, pierLen: number, opts: { owner?: string; built?: boolean; style?: BStyle } = {}) {
    super('port', pos, yaw, tex, kingdom, { pierLen, style: opts.style });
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
