import type { WorldStreamer } from '../core/WorldStreamer';
import * as THREE from 'three';
import { Unit } from './Unit';
import { Worker, Job } from './Worker';
import { Soldier, SoldierKind } from './Soldier';
import type { FactionId } from '../combat/Targets';
import { FACTIONS } from '../naval/ShipTypes';
import { Avatar } from './Avatar';
import type { CharacterAssets, CharacterVariant } from './CharacterAssets';
import type { EquipmentMaterials } from './Equipment';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import type { WorkContext } from './WorkContext';
import { RNG } from '../utils/random';

const _p = new THREE.Vector3();
const _frustum = new THREE.Frustum();
const _pm = new THREE.Matrix4();
const _sphere = new THREE.Sphere();

/** Cria, atualiza e seleciona as unidades; aplica separação entre elas. */
export class UnitManager {
  readonly group = new THREE.Group();
  readonly units: Unit[] = [];
  selected: Unit | null = null;
  private ring: THREE.Mesh;
  private rng = new RNG(4242);
  onSelect?: (u: Unit | null) => void;

  constructor(
    private assets: CharacterAssets,
    private eq: EquipmentMaterials,
    private nav: NavGrid,
    private world: WorldMap,
    private ctx: WorkContext,
    private kingdom: THREE.Color,
  ) {
    this.group.name = 'unidades';
    const rg = new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xf2d27a, transparent: true, opacity: 0.9, depthWrite: false }));
    this.ring.renderOrder = 5;
    this.ring.visible = false;
    this.group.add(this.ring);
  }

  tints(v: CharacterVariant, faction: FactionId = 'kingdom') {
    const r = this.rng;
    if (faction === 'barbarians' || v.startsWith('barb') || v === 'tharok') {
      // tribo: lã crua, peles variadas, cabelos do loiro ao negro
      const k = r.range(0.9, 1.05);
      const hair = ['#ffffff', '#e8c9a0', '#b07850', '#6a4a35', '#3a3030', '#c9b8a6', '#9a6a40'];
      return {
        skin: new THREE.Color(k, k * r.range(0.96, 1.0), k * r.range(0.93, 1.0)),
        hair: new THREE.Color(r.pick(hair)),
        primary: new THREE.Color(r.pick(['#a39278', '#8c826e', '#9a8466', '#7d7466', '#a08c6c', '#6f6a5c'])),
        secondary: new THREE.Color(r.pick(['#ffffff', '#c8b8a4', '#9a8a78', '#e0d6c8', '#7a6a5a', '#b8a898'])),
      };
    }
    if (faction === 'wind' || faction === 'ravian') {
      // País do Vento: pele morena, cabelos escuros; azul-petróleo, ocre, marfim e areia
      const k = r.range(0.62, 0.86);
      return {
        skin: new THREE.Color(k * 1.0, k * r.range(0.84, 0.9), k * r.range(0.7, 0.8)),
        hair: new THREE.Color(r.pick(['#3a3030', '#2a2422', '#4a3a30', '#5a4636'])),
        primary: new THREE.Color(v.startsWith('worker') ? r.pick(['#c8b48a', '#d8ccb0', '#b89a6a', '#e0d6c0', '#a88a5a']) : r.pick(['#1f5a5a', '#246262', '#1c5050'])),
        secondary: new THREE.Color(r.pick(['#b8862e', '#c49a4a', '#e8dcc0', '#9a7a40'])),
      };
    }
    if (faction === 'invaders' && v.startsWith('worker')) {
      // povo do falcão: linho, ocre, anil e bordô (o bordô do falcão só nos lenços e cintas)
      const k = r.range(0.86, 1.04);
      return {
        skin: new THREE.Color(k, k * r.range(0.93, 0.98), k * r.range(0.86, 0.95)),
        hair: new THREE.Color(r.pick(['#3a3030', '#4a3a30', '#2a2422', '#6a5040', '#8a7a70'])),
        primary: new THREE.Color(r.pick(['#d8cdb4', '#c9a868', '#5a6a86', '#b8ad94', '#8c4a3a', '#e0d8c4', '#6f7a5c'])),
        secondary: new THREE.Color(r.pick(['#6a1a24', '#7a5a3a', '#3c4a60', '#5e5446', '#8a2a2e'])),
      };
    }
    const skinK = r.range(0.92, 1.06);
    const hairs = ['#ffffff', '#c9b8a6', '#8a7a70', '#f0d8b0', '#6f5a4a'];
    const worker = ['#b9a98a', '#9aa08a', '#a9967a', '#8f9aa1', '#a68e78', '#b5ab90', '#8d8a6e'];
    const secondary = ['#7a6a58', '#6d6658', '#5e5a55', '#7d705e', '#585e55'];
    return {
      skin: new THREE.Color(skinK, skinK * r.range(0.97, 1.0), skinK * r.range(0.95, 1.0)),
      hair: new THREE.Color(r.pick(hairs)),
      primary: v.startsWith('worker') ? new THREE.Color(r.pick(worker)) : faction === 'invaders' ? new THREE.Color(FACTIONS.invaders.color).multiplyScalar(r.range(0.9, 1.08)) : this.kingdom.clone(),
      secondary: v.startsWith('worker')
        ? new THREE.Color(r.pick(secondary))
        : faction === 'invaders'
          ? new THREE.Color(r.pick(['#d8cfb8', '#cbbf9f', '#bfb49a']))
          : new THREE.Color(v === 'spearman' ? r.pick(['#c2ae8a', '#b39a72', '#a8946e']) : v === 'archer' ? r.pick(['#6b6a52', '#5f5a48']) : '#6a6258'),
    };
  }

  spawnWorker(v: CharacterVariant, x: number, z: number, job: Job | null, name: string): Worker {
    const av = new Avatar(this.assets, v, this.tints(v), this.eq);
    const w = new Worker(av, this.nav, this.world, this.ctx);
    w.name = name;
    w.place(x, z, Math.PI);
    this.group.add(av.root);
    this.units.push(w);
    if (job) w.assign(job);
    return w;
  }

  /** trabalhador com contexto de trabalho próprio (a tribo tem o seu armazém e as suas minas) */
  spawnWorkerIn(v: CharacterVariant, x: number, z: number, name: string, ctx: WorkContext, faction: FactionId): Worker {
    const av = new Avatar(this.assets, v, this.tints(v, faction), this.eq);
    const w = new Worker(av, this.nav, this.world, ctx);
    w.name = name;
    w.faction = faction;
    w.place(x, z, Math.PI);
    this.group.add(av.root);
    this.units.push(w);
    return w;
  }

  /** neblina de guerra (campanha): true = unidade fora da visão atual, não é desenhada */
  veil: ((u: Unit) => boolean) | null = null;

  spawnSoldier(kind: SoldierKind, x: number, z: number, name: string, faction: FactionId = 'kingdom', variant?: CharacterVariant): Soldier {
    // espadachins, lanceiros e arqueiros de todas as facções usam as malhas realistas importadas (elmo e uniforme
    // já na textura); os modelos antigos (MakeHuman com cota e túnica) foram aposentados
    const v = variant ?? (kind === 'spearman' ? 'lanceiro' : kind === 'swordsman' ? 'espadachim' : 'arqueiro');
    const av = new Avatar(this.assets, v, this.tints(v, faction), this.eq);
    const s = new Soldier(kind, av, this.nav, this.world);
    s.name = name;
    s.faction = faction;
    s.place(x, z, 0);
    this.group.add(av.root);
    this.units.push(s);
    return s;
  }

  /** cria o avatar de uma variante (heróis: tinturas neutras, a textura já traz as cores) */
  avatarFor(v: CharacterVariant, neutral = false) {
    const t = neutral ? { skin: new THREE.Color(1, 1, 1), hair: new THREE.Color(1, 1, 1), primary: new THREE.Color(1, 1, 1), secondary: new THREE.Color(1, 1, 1) } : this.tints(v);
    return new Avatar(this.assets, v, t, this.eq);
  }
  /** adota uma unidade criada fora (heróis) */
  adopt(u: Unit) {
    this.group.add(u.avatar.root);
    this.units.push(u);
  }

  /** remove a unidade da cena (reinício do cenário) */
  remove(u: Unit) {
    u.avatar.root.removeFromParent();
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
    if (this.selected === u) this.select(null);
  }

  /** streaming do mundo (unidades em setores descarregados ficam dormentes) */
  streamer: WorldStreamer | null = null;
  /** unidades dormentes no último quadro (diagnóstico) */
  get dormantCount() {
    let n = 0;
    for (const u of this.units) if (u.avatar.dormant) n++;
    return n;
  }

  update(dt: number, camera: THREE.Camera) {
    // separação: unidades em movimento desviam das demais. Grade espacial de 4 m (alcance máximo
    // de um par = 4 m entre cavalos): só os vizinhos das células ao redor são comparados — antes
    // eram todos os pares (n²), o que pesava com centenas de moradores.
    const L = this.sepList;
    L.length = 0;
    for (const u of this.units) {
      u.sep.set(0, 0);
      if (u.carrier || u.transfer || u.dead || u.avatar.root.userData.hidden) continue;
      L.push(u);
    }
    const H = this.sepHash;
    H.clear();
    const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
    for (let i = 0; i < L.length; i++) {
      const k = key(Math.floor(L[i].pos.x / 4), Math.floor(L[i].pos.z / 4));
      let arr = H.get(k);
      if (!arr) H.set(k, (arr = []));
      arr.push(i);
    }
    for (let i = 0; i < L.length; i++) {
      const cx = Math.floor(L[i].pos.x / 4), cz = Math.floor(L[i].pos.z / 4);
      for (let ox = -1; ox <= 1; ox++)
        for (let oz = -1; oz <= 1; oz++) {
          const arr = H.get(key(cx + ox, cz + oz));
          if (arr) for (const j of arr) if (j > i) this.separate(L[i], L[j]);
        }
    }
    // culling manual (malhas com skinning não usam o culling automático): a animação e os eventos continuam
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pm);
    const st = this.streamer;
    let seen = 0;
    for (const u of this.units) {
      u.update(dt);
      // streaming: fora dos setores carregados a unidade segue simulada, sem desenho e com pose reduzida
      const dormant = st ? !st.isActive(u.pos.x, u.pos.z) && !u.carrier : false;
      u.avatar.dormant = dormant;
      _sphere.center.copy(u.pos).setY(u.pos.y + 1);
      _sphere.radius = 2.2;
      u.avatar.root.visible = !dormant && _frustum.intersectsSphere(_sphere) && u.avatar.root.userData.hidden !== true && !(this.veil && this.veil(u));
      const dist = dormant ? 1e4 : _p.copy(u.pos).distanceTo((camera as THREE.PerspectiveCamera).position);
      u.avatar.update(dt, dist);
      if (u.avatar.root.visible) seen++;
    }
    // muitos na tela (aldeia grande, exército): animação dos médios/distantes mais espaçada
    Avatar.crowdK = seen > 200 ? 2 : seen > 110 ? 1.5 : 1;
    if (this.selected) {
      this.ring.visible = true;
      this.ring.position.copy(this.selected.pos).setY(this.selected.pos.y + 0.06);
    } else this.ring.visible = false;
  }

  private sepList: Unit[] = [];
  private sepHash = new Map<number, number[]>();
  /** empurrão de separação entre duas unidades próximas */
  private separate(a: Unit, b: Unit) {
    let dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z;
    // corpos: cavalos são cápsulas ao longo do rumo (pessoas, círculos) — mede entre os pontos
    // mais próximos dos eixos, para ninguém ficar dentro do pescoço ou da garupa de um cavalo
    const long = a.bodyHalf > 0 || b.bodyHalf > 0;
    let R = (a.radius + b.radius) * 1.1;
    if (long) {
      if (dx * dx + dz * dz > 16) return;
      closestAxes(a, b, _ca, _cb);
      dx = _ca.x - _cb.x;
      dz = _ca.y - _cb.y;
      R = ((a.bodyR || a.radius) + (b.bodyR || b.radius)) * 1.1;
    }
    const d2 = dx * dx + dz * dz;
    if (d2 > R * R) return;
    if (d2 < 1e-6) (dx = a.id < b.id ? 0.01 : -0.01), (dz = 0.01);
    const d = Math.sqrt(dx * dx + dz * dz);
    const push = ((R - d) / R) * (long ? 4.5 : 2.2);
    const nx = dx / d, nz = dz / d;
    // sobreposição funda (cavalos a galope): correção direta de posição, não só de velocidade
    if (long && d < R * 0.75) {
      const c = (R * 0.75 - d) * 0.5;
      const wa0 = a.anchored ? 0 : b.anchored ? 1 : 0.5, wb0 = 1 - wa0;
      const ax = a.pos.x + nx * c * wa0 * 2, az = a.pos.z + nz * c * wa0 * 2;
      const bx = b.pos.x - nx * c * wb0 * 2, bz = b.pos.z - nz * c * wb0 * 2;
      if (wa0 > 0 && this.nav.isFree(ax, az)) (a.pos.x = ax), (a.pos.z = az);
      if (wb0 > 0 && this.nav.isFree(bx, bz)) (b.pos.x = bx), (b.pos.z = bz);
    }
    const wa = a.anchored ? 0 : b.anchored ? 1 : 0.5;
    const wb = b.anchored ? 0 : a.anchored ? 1 : 0.5;
    a.sep.x += nx * push * wa * 2;
    a.sep.y += nz * push * wa * 2;
    b.sep.x -= nx * push * wb * 2;
    b.sep.y -= nz * push * wb * 2;
    // desvio lateral para quem está andando contra alguém parado
    if (a.moving && !b.moving) {
      a.sep.x += -nz * 0.6;
      a.sep.y += nx * 0.6;
    } else if (b.moving && !a.moving) {
      b.sep.x += nz * 0.6;
      b.sep.y -= nx * 0.6;
    }
  }

  /** Seleção por toque: unidade mais próxima na tela (tolerante ao dedo). */
  pick(ndc: THREE.Vector2, camera: THREE.Camera, aspect: number): Unit | null {
    let best: Unit | null = null;
    let bd = 0.09;
    for (const u of this.units) {
      for (const h of [0.2, 0.9, 1.6]) {
        _p.copy(u.pos).setY(u.pos.y + h).project(camera);
        if (_p.z > 1) continue;
        const d = Math.hypot((_p.x - ndc.x) * aspect, _p.y - ndc.y);
        if (d < bd) {
          bd = d;
          best = u;
        }
      }
    }
    return best;
  }

  select(u: Unit | null) {
    if (this.selected) this.selected.selected = false;
    this.selected = u;
    if (u) u.selected = true;
    this.onSelect?.(u);
  }
}

const _ca = new THREE.Vector2();
const _cb = new THREE.Vector2();
/** pontos mais próximos entre os eixos dos corpos de duas unidades (segmentos ao longo do rumo) */
function closestAxes(a: Unit, b: Unit, pa: THREE.Vector2, pb: THREE.Vector2) {
  const ax = Math.sin(a.yaw) * a.bodyHalf, az = Math.cos(a.yaw) * a.bodyHalf;
  const bx = Math.sin(b.yaw) * b.bodyHalf, bz = Math.cos(b.yaw) * b.bodyHalf;
  // segmentos P(s) = A + s·u, Q(t) = B + t·v, s,t ∈ [-1, 1]
  const rx = a.pos.x - b.pos.x, rz = a.pos.z - b.pos.z;
  const uu = ax * ax + az * az, vv = bx * bx + bz * bz, uv = ax * bx + az * bz;
  const ur = ax * rx + az * rz, vr = bx * rx + bz * rz;
  const cl = (x: number) => Math.max(-1, Math.min(1, x));
  let s = 0, t = 0;
  const den = uu * vv - uv * uv;
  if (uu < 1e-9 && vv < 1e-9) s = t = 0;
  else if (uu < 1e-9) t = cl(vr / vv);
  else if (vv < 1e-9) s = cl(-ur / uu);
  else {
    s = den > 1e-9 ? cl((uv * vr - vv * ur) / den) : 0;
    t = cl((uv * s + vr) / vv);
    s = cl((uv * t - ur) / uu);
  }
  pa.set(a.pos.x + ax * s, a.pos.z + az * s);
  pb.set(b.pos.x + bx * t, b.pos.z + bz * t);
}
