import * as THREE from 'three';
import type { Worker } from '../units/Worker';
import type { FarmSystem } from './FarmSystem';
import type { Field, Plant, Row } from './Field';
import type { Store } from '../buildings/Store';
import type { Economy } from '../game/Economy';
import type { Particles } from '../fx/Particles';
import { BALANCE } from '../config/balance';
import { patchMaterial } from '../render/Materials';
import { lumpGeometry } from '../units/Equipment';

const mk = (o: THREE.MeshStandardMaterialParameters) => patchMaterial(new THREE.MeshStandardMaterial(o), {}) as THREE.MeshStandardMaterial;
let MATS: Record<'tuber' | 'pod' | 'jute' | 'straw' | 'panicle' | 'seedbag', THREE.MeshStandardMaterial> | null = null;
function mats() {
  return (MATS ??= {
    tuber: mk({ color: 0x9a7448, roughness: 0.85 }),
    pod: mk({ color: 0x6e9446, roughness: 0.6 }),
    jute: mk({ color: 0xa08a62, roughness: 0.95 }),
    straw: mk({ color: 0xd2b26a, roughness: 0.9 }),
    panicle: mk({ color: 0xb2553a, roughness: 0.85 }),
    seedbag: mk({ color: 0x7a6248, roughness: 0.9 }),
  });
}
const GEO = {
  tuber: lumpGeometry(7).scale(0.55, 0.45, 0.5),
  pod: new THREE.CapsuleGeometry(0.018, 0.09, 3, 6).rotateZ(Math.PI / 2),
  panicle: new THREE.ConeGeometry(0.06, 0.28, 7).translate(0, -0.1, 0),
  sack: (() => {
    const g = new THREE.SphereGeometry(0.22, 10, 8);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setXYZ(i, p.getX(i) * (1 + 0.1 * Math.sin(i * 2.3)), y * 1.25 + (y > 0.12 ? (y - 0.12) * -0.6 : 0), p.getZ(i) * 0.8);
    }
    g.computeVertexNormals();
    return g;
  })(),
  sheaf: (() => {
    // feixe de cevada: colmos amarrados (ao longo de X para ir ao ombro), espigas numa ponta
    const stalks = new THREE.CylinderGeometry(0.09, 0.06, 0.9, 9, 1, false).rotateZ(Math.PI / 2);
    const heads = new THREE.ConeGeometry(0.13, 0.3, 9).rotateZ(-Math.PI / 2).translate(0.58, 0, 0);
    return [stalks, heads];
  })(),
  seedbag: new THREE.SphereGeometry(0.09, 8, 6).scale(1, 1.2, 0.7),
};

function lastOf<T>(a: T[], ok: (v: T) => boolean): T | undefined {
  for (let i = a.length - 1; i >= 0; i--) if (ok(a[i])) return a[i];
  return undefined;
}
type Container = { obj: THREE.Object3D; items: THREE.Mesh[]; onGround: boolean; kind: 'basket' | 'sack' | 'sheaf'; hip?: boolean };

/**
 * Comportamento agrícola de um trabalhador (o Worker delega a ele quando está numa lavoura).
 * Preparo: enxada ao longo das fileiras (terra lavrada aparece onde a lâmina bate).
 * Plantio: em covas (batata, fava) ou a lanço caminhando (cevada, quinoa).
 * Crescimento: cuida das plantas (capina). Colheita: cada cultura com gesto e recipiente próprios;
 * o produto fica visível do pé até a entrega no castelo.
 */
export class FarmerBehavior {
  /** produtividade: fertilidade do campo × pesquisas (Agronomia) — injetado pelo jogo */
  static yieldMul: (f: Field) => number = () => 1;
  /** recolher: entrega o que carrega e encerra */
  recall() {
    if (this.load > 0) this.dropAtCastle();
  }
  label = 'Indo para a lavoura';
  private busy = false;
  private wait = 0;
  private row: Row | null = null;
  private rowIdx = 0;
  private strikes = 0;
  private plant: Plant | null = null;
  private container: Container | null = null;
  load = 0;
  private held: THREE.Mesh | null = null;
  private ground: THREE.Mesh[] = [];
  private pullCount = 0;
  private sowRow: Row | null = null;
  /** fileiras cobertas pela passada atual do lanço */
  private sowRows: Row[] = [];
  /** tarefa atual (os eventos dos clipes dependem dela) */
  private task: 'till' | 'tillSpot' | 'plant' | 'sow' | 'tend' | 'harvest' | 'freshPlant' | null = null;
  private spot: Plant | null = null;
  /** colheita no sentido inverso da fileira (`rev`) e fileira em que foi decidido */
  private rev = false;
  private harvesting = false;
  private revRow: Row | null = null;
  /** levando a carga ao castelo (passo de carregador) */
  private hauling = false;

  constructor(
    readonly u: Worker,
    readonly field: Field,
    private sys: FarmSystem,
    private castle: Store,
    private economy: Economy,
    private fx: Particles,
    private scene: THREE.Object3D,
  ) {
    field.workers.add(u.id);
    u.avatar.equip('main', null, 'rightFist');
    u.avatar.equip('back', null, 'back');
    u.avatar.equip('carry', null, 'basket');
    this.next();
  }

  dispose() {
    this.field.workers.delete(this.u.id);
    this.releaseSpot();
    this.sys.releaseRows(this.field, this.u.id);
    this.held?.removeFromParent();
    for (const g of this.ground) g.removeFromParent();
    if (this.container?.onGround) this.container.obj.removeFromParent();
    this.u.avatar.equip('main', null, 'rightFist');
    this.u.avatar.equip('carry', null, 'basket');
    this.u.avatar.equip('bag', null, 'hip');
    this.u.avatar.getSlot('bag')?.removeFromParent();
  }

  // ------------------------------------------------------------------ utilidades
  private yawTo(x: number, z: number) {
    return Math.atan2(x - this.u.pos.x, z - this.u.pos.z);
  }
  private walk(x: number, z: number, then: () => void, clip?: string, speed?: number) {
    this.u.action = null;
    this.u.anchored = false;
    // carregando: cesto nos braços ou a carga cheia a caminho do castelo (feixe/saco pequenos não pesam na colheita)
    const carrying = this.container && !this.container.onGround && !this.container.hip && (this.container.kind === 'basket' || this.hauling);
    const c = clip ?? (carrying ? (this.container!.kind === 'basket' ? 'carryBasket' : 'carryLog') : 'walk');
    this.u.moveClip = c;
    this.u.idleClip = carrying ? (this.container!.kind === 'basket' ? 'idleBasket' : 'idleLog') : 'idle';
    const ok = this.u.moveTo(x, z, then, { clip: c, speed: speed ?? (carrying ? BALANCE.carrySpeed : BALANCE.walkSpeed) * BALANCE.farm.walkMul });
    if (!ok) {
      this.busy = false;
      this.wait = 1.5;
    } else this.busy = true;
  }
  private tool(kind: 'hoe' | 'sickle' | null) {
    if (kind === 'hoe') this.u.avatar.equip('main', 'hoe', 'twoHandHeadR');
    else if (kind === 'sickle') this.u.avatar.equip('main', 'sickle', 'rightFist');
    else this.u.avatar.equip('main', null, 'rightFist');
  }
  private act(clip: string, then?: () => void) {
    this.busy = true;
    this.u.anchored = true;
    this.u.playAction(clip, then, 0.25, BALANCE.workSpeed);
  }
  private rowDir(row: Row): THREE.Vector2 {
    const a = row.plants[0], b = row.plants[row.plants.length - 1];
    const d = new THREE.Vector2(b.x - a.x, b.z - a.z).normalize();
    // colheita começa pela ponta da fileira mais próxima do trabalhador (sem atravessar a lavoura antes)
    return this.task === 'harvest' || this.harvesting ? (this.rev ? d.negate() : d) : d;
  }

  /**
   * Faixa de trabalho: a fileira `r` e as seguintes até `BALANCE.farm.band` m de largura (o gesto
   * cobre várias fileiras estreitas de uma vez — ciclo curto). `off`: deslocamento lateral de cada uma.
   */
  private band(r: Row, width = BALANCE.farm.band): { row: Row; off: THREE.Vector2 }[] {
    const f = this.field, i = f.rows.indexOf(r), d = this.rowDir(r);
    const perp = new THREE.Vector2(-d.y, d.x);
    const out = [{ row: r, off: new THREE.Vector2() }];
    // a faixa nunca passa da parte de cada um (uma faixa por trabalhador): ninguém fica parado
    const share = Math.max(1, Math.ceil(f.rows.length / Math.max(1, f.workers.size)));
    const k = Math.max(0, Math.min(share, Math.round(width / f.crop.rowSpacing)) - 1);
    const a = r.plants[0];
    for (let n = 1; n <= k; n++) {
      const q = f.rows[i + n];
      if (!q || !a || !q.plants[0]) break;
      const t = (q.plants[0].x - a.x) * perp.x + (q.plants[0].z - a.z) * perp.y;
      out.push({ row: q, off: perp.clone().multiplyScalar(t) });
    }
    return out;
  }

  /** reserva as fileiras livres da faixa (os colegas pegam a faixa seguinte, sem trabalho repetido) */
  private claimBand(r: Row, width?: number) {
    for (const b of this.band(r, width)) if (b.row.claimed === null) b.row.claimed = this.u.id;
  }

  // ------------------------------------------------------------------ decisão
  next(): void {
    this.busy = false;
    this.u.action = null;
    this.task = null;
    this.harvesting = false;
    this.releaseSpot();
    const f = this.field;
    const cap = BALANCE.farm.carry;
    if (this.load >= cap || (this.load > 0 && f.stage !== 'colheita')) return this.deliver();
    // área da expansão: prepara a terra (qualquer estágio) e planta durante o crescimento
    if (f.stage === 'crescimento' || f.stage === 'pousio') {
      const fr = this.freshWork();
      if (fr) return fr();
    }
    switch (f.stage) {
      case 'preparo': {
        const r = this.sys.claimRow(f, this.u.id, (r) => !r.tilled);
        if (!r) return this.idleNear('Aguardando (preparo do solo)');
        return this.till(r);
      }
      case 'plantio': {
        const r = this.sys.claimRow(f, this.u.id, (r) => r.plants.some((p) => p.plantedAt < 0));
        if (!r) return this.idleNear('Aguardando (plantio)');
        return f.crop.sowing === 'broadcast' ? this.broadcast(r) : this.plantRow(r);
      }
      case 'crescimento':
        return this.tend();
      case 'colheita': {
        const r = this.sys.claimRow(f, this.u.id, (r) => r.plants.some((p) => !p.harvested && p.plantedAt >= 0 && !p.fresh));
        if (!r) {
          if (this.load > 0) return this.deliver();
          const fr = this.freshWork();
          return fr ? fr() : this.idleNear('Aguardando (colheita)');
        }
        return this.harvest(r);
      }
      default:
        return this.idleNear('Descanso do solo (novo ciclo em breve)');
    }
  }

  private releaseSpot() {
    if (this.spot && (this.spot as Plant & { claim?: number }).claim === this.u.id) (this.spot as Plant & { claim?: number }).claim = undefined;
    this.spot = null;
  }
  /** próxima planta da expansão a preparar (terra) ou plantar — a mais próxima ainda livre */
  private freshWork(): (() => void) | null {
    const f = this.field;
    let best: Plant | null = null, bd = 1e9;
    const canPlant = f.stage === 'crescimento';
    for (const p of f.plants) {
      if (!p.fresh || p.plantedAt >= 0) continue;
      const c = (p as Plant & { claim?: number }).claim;
      if (c !== undefined && c !== this.u.id) continue;
      const tilled = f.tilledAt(p.x, p.z) > 0.5;
      if (tilled && !canPlant) continue;
      const d = Math.hypot(p.x - this.u.pos.x, p.z - this.u.pos.z) + (tilled ? 0 : 0.5);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return null;
    const p = best;
    this.spot = p;
    (p as Plant & { claim?: number }).claim = this.u.id;
    const d = this.rowDir(f.rows[p.row] ?? f.rows[0]);
    if (f.tilledAt(p.x, p.z) <= 0.5)
      return () => {
        this.label = 'Preparando a área nova';
        this.task = 'tillSpot';
        this.walk(p.x - d.x * 0.85, p.z - d.y * 0.85, () => {
          this.tool('hoe');
          this.u.faceTo(Math.atan2(d.x, d.y), () => {
            this.task = 'tillSpot';
            this.strikes = 0;
            this.act('hoe');
          });
        });
      };
    return () => {
      this.label = 'Plantando na área nova';
      this.tool(null);
      this.ensureSeedBag();
      this.task = 'freshPlant';
      this.walk(p.x - d.x * 0.5, p.z - d.y * 0.5, () => {
        this.task = 'freshPlant';
        this.u.faceTo(this.yawTo(p.x, p.z), () => this.act('plantSeed', () => this.next()));
      });
    };
  }

  private idleNear(label: string): void {
    this.label = label;
    this.tool(null);
    const d = Math.hypot(this.u.pos.x - this.field.cx, this.u.pos.z - this.field.cz);
    if (d > this.field.R + 4) {
      const a = Math.atan2(this.u.pos.z - this.field.cz, this.u.pos.x - this.field.cx);
      return this.walk(this.field.cx + Math.cos(a) * (this.field.R + 2), this.field.cz + Math.sin(a) * (this.field.R + 2), () => this.next());
    }
    this.wait = 3;
  }

  // ------------------------------------------------------------------ preparo do solo
  private till(r: Row): void {
    this.label = 'Preparando a terra com a enxada';
    this.row = r;
    this.claimBand(r);
    if (this.rowIdx >= r.plants.length) this.rowIdx = 0;
    const p = r.plants[Math.min(this.rowIdx, r.plants.length - 1)];
    const d = this.rowDir(r);
    // posição atrás do ponto (a lâmina cai ~0,8 m à frente)
    const sx = p.x - d.x * 0.85, sz = p.z - d.y * 0.85;
    this.walk(sx, sz, () => {
      this.tool('hoe');
      this.u.faceTo(Math.atan2(d.x, d.y), () => {
        this.strikes = 0;
        this.task = 'till';
        this.act('hoe');
      });
    });
  }

  // ------------------------------------------------------------------ plantio
  private ensureSeedBag() {
    if (this.u.avatar.getSlot('bag')) return;
    const bag = new THREE.Mesh(GEO.seedbag, mats().seedbag);
    bag.castShadow = true;
    const g = new THREE.Group();
    bag.position.set(0, -0.12, 0.05);
    g.add(bag);
    this.u.avatar.attachObject('bag', g, 'hip');
  }
  private plantRow(r: Row): void {
    this.label = this.field.crop.id === 'potato' ? 'Plantando batata-semente' : this.field.crop.id === 'sorghum' ? 'Plantando sementes de sorgo' : 'Plantando sementes de fava';
    this.tool(null);
    this.ensureSeedBag();
    this.row = r;
    this.claimBand(r, BALANCE.farm.plantBand);
    const p = r.plants.find((q) => q.plantedAt < 0);
    if (!p) return this.next();
    this.plant = p;
    const d = this.rowDir(r);
    this.walk(p.x - d.x * 0.5, p.z - d.y * 0.5, () => {
      this.task = 'plant';
      this.u.faceTo(this.yawTo(p.x, p.z), () => this.act('plantSeed', () => this.next()));
    });
  }
  private broadcast(r: Row): void {
    this.label = `Semeando ${this.field.crop.name.toLowerCase()} a lanço`;
    this.tool(null);
    this.ensureSeedBag();
    this.sowRow = r;
    // o lanço cobre uma faixa: as duas fileiras seguintes (se ninguém as pegou) são semeadas na mesma passada
    const f = this.field, i = f.rows.indexOf(r);
    this.sowRows = [r];
    // faixa do lanço: no máximo `sowBand` m, dividida por igual entre os agricultores (ninguém parado)
    const share = Math.ceil(f.rows.length / Math.max(1, f.workers.size)) - 1;
    const k = Math.max(2, Math.min(Math.round(BALANCE.farm.sowBand / f.crop.rowSpacing) - 1, share));
    for (let n = i + 1; n <= i + k; n++) {
      const q = f.rows[n];
      if (!q || (q.claimed !== null && q.claimed !== this.u.id) || !q.plants.some((p) => p.plantedAt < 0)) break;
      q.claimed = this.u.id;
      this.sowRows.push(q);
    }
    let a = r.plants[0], b = r.plants[r.plants.length - 1];
    // a passada começa pela ponta mais próxima
    if (Math.hypot(b.x - this.u.pos.x, b.z - this.u.pos.z) < Math.hypot(a.x - this.u.pos.x, a.z - this.u.pos.z)) [a, b] = [b, a];
    const go = () =>
      this.walk(b.x, b.z, () => {
        for (const q of this.sowRows) for (const p of q.plants) if (p.plantedAt < 0) p.plantedAt = this.sys.now;
        this.sowRow = null;
        this.sowRows = [];
        this.next();
      }, 'sow', BALANCE.farm.sowSpeed);
    if (Math.hypot(this.u.pos.x - a.x, this.u.pos.z - a.z) > 1.2) this.walk(a.x, a.z, go);
    else go();
  }

  // ------------------------------------------------------------------ cuidados
  private tend(): void {
    this.label = 'Cuidando da plantação (capina)';
    this.tool(null);
    const ps = this.field.plants.filter((p) => p.plantedAt >= 0 && !p.harvested);
    if (!ps.length) return this.idleNear('Aguardando');
    const p = ps[Math.floor(Math.random() * ps.length)];
    this.plant = p;
    this.pullCount = 0;
    const a = Math.random() * Math.PI * 2;
    this.walk(p.x + Math.cos(a) * 0.55, p.z + Math.sin(a) * 0.55, () => this.u.faceTo(this.yawTo(p.x, p.z), () => this.act('tend')));
  }

  // ------------------------------------------------------------------ colheita
  private ensureContainer() {
    if (this.container) return;
    const kind = this.field.crop.container;
    if (kind === 'basket') {
      // o cesto fica preso à cintura enquanto colhe (sem pousar e voltar a buscá-lo); vai aos braços na entrega
      const obj = this.u.avatar.equip('bag', 'basket', 'hip')!;
      obj.scale.setScalar(0.8);
      this.container = { obj, items: [], onGround: false, kind, hip: true };
    } else if (kind === 'sack') {
      const g = new THREE.Group();
      const m = new THREE.Mesh(GEO.sack, mats().jute);
      m.castShadow = true;
      m.scale.setScalar(0.45);
      g.add(m);
      this.u.avatar.attachObject('bag', g, 'hip');
      this.container = { obj: g, items: [], onGround: false, kind };
    } else {
      const g = new THREE.Group();
      for (const geo of GEO.sheaf) {
        const m = new THREE.Mesh(geo, mats().straw);
        m.castShadow = true;
        g.add(m);
      }
      g.scale.setScalar(0.05);
      g.visible = false;
      this.u.avatar.attachObject('sheaf', g, 'shoulder');
      this.container = { obj: g, items: [], onGround: false, kind };
    }
  }
  /** cesto no chão, ao lado do trabalhador (à direita) */
  private putBasketDown(then: () => void) {
    const c = this.container!;
    if (c.kind !== 'basket' || c.onGround || c.hip) return then();
    this.act('deposit', () => then());
    this.pendingBasketDown = true;
  }
  private pendingBasketDown = false;

  private harvest(r: Row): void {
    const crop = this.field.crop;
    this.row = r;
    this.claimBand(r, BALANCE.farm.harvestBand);
    this.ensureContainer();
    const ok = (q: Plant) => !q.harvested && q.plantedAt >= 0 && !q.fresh;
    if (this.revRow !== r) {
      // sentido decidido uma vez por fileira: a ponta pendente mais próxima
      this.revRow = r;
      const a = r.plants.find(ok), b = lastOf(r.plants, ok);
      this.rev = !!a && !!b && Math.hypot(b.x - this.u.pos.x, b.z - this.u.pos.z) < Math.hypot(a.x - this.u.pos.x, a.z - this.u.pos.z);
    }
    this.harvesting = true;
    const p = this.rev ? lastOf(r.plants, ok) : r.plants.find(ok);
    if (!p) return this.next();
    this.plant = p;
    const d = this.rowDir(r);
    const c = this.container!;
    // cesto longe demais: recolhe e leva junto
    if (c.kind === 'basket' && c.onGround && c.obj.position.distanceTo(new THREE.Vector3(p.x, c.obj.position.y, p.z)) > 14) {
      this.label = 'Levantando o cesto';
      return this.walk(c.obj.position.x - Math.sin(this.u.yaw) * 0.45, c.obj.position.z - Math.cos(this.u.yaw) * 0.45, () => {
        this.u.faceTo(this.yawTo(c.obj.position.x, c.obj.position.z), () => this.act('pickup', () => this.next()));
      });
    }
    const label: Record<string, string> = { dig: 'Colhendo batatas', cutPanicle: `Colhendo ${this.field.crop.id === 'quinoa' ? 'panículas de quinoa' : this.field.crop.id === 'millet' ? 'espigas de painço' : 'panículas de sorgo'}`, reap: 'Ceifando cevada', pick: 'Recolhendo vagens de fava' };
    this.label = label[crop.harvest];
    if (crop.harvest === 'dig') {
      this.walk(p.x - d.x * 0.85, p.z - d.y * 0.85, () =>
        this.putBasketDown(() => {
          this.tool('hoe');
          this.u.faceTo(Math.atan2(d.x, d.y), () => {
            this.strikes = 0;
            this.task = 'harvest';
            this.act('hoe');
          });
        }),
      );
    } else if (crop.harvest === 'pick') {
      this.walk(p.x - d.x * 0.45 + d.y * 0.25, p.z - d.y * 0.45 - d.x * 0.25, () =>
        this.putBasketDown(() => this.u.faceTo(this.yawTo(p.x, p.z), () => this.act('pickPods'))),
      );
    } else {
      this.tool('sickle');
      this.walk(p.x - d.x * 0.5, p.z - d.y * 0.5, () => this.u.faceTo(this.yawTo(p.x, p.z), () => this.act(crop.harvest === 'reap' ? 'reap' : 'cutPanicle')));
    }
  }

  /**
   * As vizinhas da mesma fileira ao alcance da mão saem no mesmo gesto (o colhedor junta o que está
   * ao lado): marca como colhidas e devolve o rendimento somado. `k`: rendimento de uma planta em
   * relação a yieldPerPlant (batata desenterrada ≈ 2,8 com os tubérculos recolhidos).
   */
  private reapNeighbors(p0: Plant, post: Plant['post'], k = 1) {
    const f = this.field, R = BALANCE.farm.harvestReach;
    let y = 0;
    if (!this.row) return 0;
    const d = this.rowDir(this.row);
    const near: Plant[] = [];
    for (const b of this.band(this.row, BALANCE.farm.harvestBand))
      for (const q of b.row.plants) {
        const along = (q.x - p0.x) * d.x + (q.z - p0.z) * d.y;
        if (along >= -0.6 && along <= 2 * R) near.push(q);
      }
    for (const q of near) {
      if (q === p0 || q.harvested || q.plantedAt < 0 || q.fresh) continue;
      q.harvested = true;
      q.post = post;
      if (f.crop.harvest === 'dig') this.sys.tillAt(f, q.x, q.z, 0.6);
      y += f.crop.yieldPerPlant * FarmerBehavior.yieldMul(f) * k;
    }
    return y;
  }

  private addToBasket(m: THREE.Mesh) {
    const c = this.container!;
    const n = c.items.length;
    const a = n * 2.4, r = 0.05 + (n % 3) * 0.04;
    m.position.set(Math.cos(a) * r, -0.17 + Math.floor(n / 5) * 0.035, Math.sin(a) * r);
    m.rotation.set(n, n * 2, 0);
    c.obj.add(m);
    c.items.push(m);
  }

  // ------------------------------------------------------------------ entrega
  private deliver(): void {
    const c = this.container;
    this.hauling = true;
    this.tool(null);
    this.sys.releaseRows(this.field, this.u.id);
    if (c && c.kind === 'basket' && c.onGround) {
      this.label = 'Levantando o cesto';
      return this.walk(c.obj.position.x - Math.sin(this.u.yaw) * 0.45, c.obj.position.z - Math.cos(this.u.yaw) * 0.45, () => {
        this.u.faceTo(this.yawTo(c.obj.position.x, c.obj.position.z), () => this.act('pickup', () => this.deliver()));
      });
    }
    if (c && c.hip) {
      // cesto cheio sai da cintura para os braços
      this.u.avatar.equip('bag', null, 'hip');
      c.obj.scale.setScalar(1);
      this.u.avatar.attachObject('carry', c.obj, 'basket');
      c.hip = false;
    }
    if (c && c.kind === 'sack') {
      // saco cheio vai para o ombro
      this.u.avatar.attachObject('carrySack', c.obj, 'shoulder');
      c.obj.children[0].scale.setScalar(1);
      c.obj.children[0].rotation.set(0, 0, Math.PI / 2);
    }
    if (c && c.kind === 'sheaf') c.obj.scale.setScalar(1);
    const dp = this.castle.dropFor(this.field.crop.id);
    this.label = 'Levando a colheita ao castelo';
    this.walk(dp.stand.x, dp.stand.z, () => {
      this.u.faceTo(dp.facing, () => this.act(c && c.kind !== 'basket' ? 'depositLog' : 'deposit', () => this.afterDeliver()));
    });
  }
  private afterDeliver(): void {
    this.hauling = false;
    this.label = 'Voltando à lavoura';
    this.walk(this.field.cx, this.field.cz, () => this.next());
  }

  // ------------------------------------------------------------------ eventos sincronizados com as animações
  onEvent(name: string, clip: string) {
    const f = this.field;
    if (clip === 'hoe' && name === 'impact') {
      const blade = new THREE.Vector3(Math.sin(this.u.yaw) * 0.85, 0, Math.cos(this.u.yaw) * 0.85).add(this.u.pos);
      blade.y = this.sys.world.heightAt(blade.x, blade.z);
      this.fx.burst('clay', blade.clone().setY(blade.y + 0.05), new THREE.Vector3(0, 1, 0), 6, 1.4, 0.6);
      this.fx.burst('dust', blade, new THREE.Vector3(0, 0.3, 0), 1, 0.4, 1);
      if (this.task === 'tillSpot' && this.spot) {
        this.sys.tillAt(f, blade.x, blade.z);
        this.sys.tillAt(f, this.spot.x, this.spot.z, 0.9);
        if (++this.strikes >= 2) {
          this.u.action = null;
          this.next();
        }
      } else if (this.task === 'till' && f.stage === 'preparo' && this.row) {
        // a lâmina puxa a terra por todo o passo à frente, em toda a faixa de fileiras
        const step = BALANCE.farm.tillStride, d = this.rowDir(this.row);
        const band = this.band(this.row);
        for (const b of band)
          for (let s = 0; s <= Math.ceil(step); s++) {
            const t = Math.min(step, s);
            this.sys.tillAt(f, blade.x + b.off.x + d.x * t, blade.z + b.off.y + d.y * t);
          }
        if (++this.strikes >= BALANCE.farm.hoeStrikes) {
          // avança um passo de enxada pela fileira
          this.rowIdx += Math.max(1, Math.round(step / f.crop.plantSpacing));
          if (this.rowIdx >= this.row.plants.length) {
            this.row.tilled = true;
            this.row.claimed = null;
            this.rowIdx = 0;
            // a faixa revolvida cobre as fileiras vizinhas livres
            for (const b of band)
              if (!b.row.tilled && (b.row.claimed === null || b.row.claimed === this.u.id)) {
                // fileira vizinha mais comprida que a do trabalhador: a ponta que passou da enxada é lavrada também
                for (const q of b.row.plants) if (f.tilledAt(q.x, q.z) < 0.5) this.sys.tillAt(f, q.x, q.z);
                b.row.tilled = true;
                b.row.claimed = null;
              }
          }
          this.u.action = null;
          this.next();
        }
      } else if (this.task === 'harvest' && f.stage === 'colheita' && this.plant && f.crop.harvest === 'dig') {
        // desenterra os tubérculos: a moita sai e as batatas ficam à vista no chão
        const p = this.plant;
        p.harvested = true;
        p.post = 'none';
        this.sys.tillAt(f, p.x, p.z, 0.6);
        this.load += this.reapNeighbors(p, 'none', 2.8);
        const n = 1 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) {
          const t = new THREE.Mesh(GEO.tuber, mats().tuber);
          t.castShadow = true;
          const a = Math.random() * Math.PI * 2, rr = 0.1 + Math.random() * 0.25;
          t.position.set(p.x + Math.cos(a) * rr, this.sys.world.heightAt(p.x, p.z) + 0.03, p.z + Math.sin(a) * rr);
          t.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
          this.scene.add(t);
          this.ground.push(t);
        }
        this.u.action = null;
        this.tool(null);
        // recolhe as batatas uma a uma no cesto
        this.act('gather');
      } else {
        // o estágio mudou no meio do gesto (outro terminou o preparo, lavoura ampliada...): decide de novo
        this.u.action = null;
        this.next();
      }
      return;
    }
    if (clip === 'gather') {
      if (name === 'grab') {
        const t = this.ground.shift();
        if (t) {
          t.removeFromParent();
          t.position.set(0, 0, 0);
          this.u.avatar.inst.bones.get('grip_R')!.add(t);
          this.held = t;
        }
      } else if (name === 'drop') {
        if (this.held) {
          this.held.removeFromParent();
          this.addToBasket(this.held);
          this.held = null;
          this.load += f.crop.yieldPerPlant * FarmerBehavior.yieldMul(this.field) * 0.7;
        }
        if (!this.ground.length) {
          this.u.action = null;
          this.next();
        }
      }
      return;
    }
    if (clip === 'plantSeed' && name === 'plant' && this.task === 'freshPlant' && this.spot) {
      // planta a cova e as vizinhas já preparadas da área nova
      const s0 = this.spot;
      for (const p of f.plants) if (p.fresh && p.plantedAt < 0 && Math.hypot(p.x - s0.x, p.z - s0.z) < 1.1 && f.tilledAt(p.x, p.z) > 0.5) p.plantedAt = this.sys.now;
      this.fx.burst('dust', new THREE.Vector3(s0.x, s0.y + 0.03, s0.z), new THREE.Vector3(0, 0.2, 0), 1, 0.3, 0.8);
      return;
    }
    if (clip === 'plantSeed' && name === 'plant' && this.plant) {
      // a cova e as vizinhas da mesma fileira ao alcance da mão (batata-semente/fava caem em sequência)
      const p0 = this.plant;
      this.plant.plantedAt = this.sys.now;
      // planta ao longo do alcance em toda a faixa de fileiras (covas em sequência, sem falhas)
      if (this.row) {
        const d = this.rowDir(this.row), R = BALANCE.farm.plantReach;
        for (const b of this.band(this.row, BALANCE.farm.plantBand))
          for (const q of b.row.plants) {
            if (q.plantedAt >= 0) continue;
            // janela à frente: o próximo gesto começa onde este terminou
            const along = (q.x - p0.x) * d.x + (q.z - p0.z) * d.y;
            if (along >= -0.6 && along <= 2 * R) q.plantedAt = this.sys.now;
          }
      }
      this.fx.burst('dust', new THREE.Vector3(this.plant.x, this.plant.y + 0.03, this.plant.z), new THREE.Vector3(0, 0.2, 0), 1, 0.3, 0.8);
      return;
    }
    if (clip === 'sow' && name === 'toss' && this.sowRow) {
      // sementes caem à frente e à direita; as plantas ali passam a existir (mudas)
      const fwd = new THREE.Vector2(Math.sin(this.u.yaw), Math.cos(this.u.yaw));
      const hit = new THREE.Vector2(this.u.pos.x + fwd.x * 1.0 - fwd.y * 0.4, this.u.pos.z + fwd.y * 1.0 + fwd.x * 0.4);
      for (const q of this.sowRows) for (const p of q.plants) if (p.plantedAt < 0 && Math.abs((p.x - hit.x) * fwd.x + (p.z - hit.y) * fwd.y) < 1.7) p.plantedAt = this.sys.now;
      this.fx.burst('dust', new THREE.Vector3(hit.x, this.u.pos.y + 0.9, hit.y), new THREE.Vector3(-fwd.y, -0.4, fwd.x), 4, 1.4, 0.35);
      return;
    }
    if (clip === 'tend' && name === 'pull' && this.plant) {
      this.fx.burst('clay', new THREE.Vector3(this.plant.x, this.plant.y + 0.05, this.plant.z), new THREE.Vector3(0, 1, 0), 3, 0.8, 0.5);
      this.plant.boost += 0.02;
      if (++this.pullCount >= 2) {
        this.u.action = null;
        this.wait = 0.6;
        this.busy = false;
      }
      return;
    }
    if ((clip === 'deposit') && name === 'release') {
      const c = this.container;
      if (this.pendingBasketDown && c) {
        // cesto no chão, à frente e à direita
        this.pendingBasketDown = false;
        this.u.avatar.root.updateMatrixWorld(true);
        const wp = new THREE.Vector3();
        c.obj.getWorldPosition(wp);
        c.obj.removeFromParent();
        this.u.avatar.equip('carry', null, 'basket');
        c.obj.position.set(wp.x, this.sys.world.heightAt(wp.x, wp.z) + 0.24, wp.z);
        c.obj.rotation.set(0, this.u.yaw, 0);
        this.scene.add(c.obj);
        c.onGround = true;
      } else if (this.load > 0) this.dropAtCastle();
      return;
    }
    if (clip === 'depositLog' && name === 'release' && this.load > 0) return this.dropAtCastle();
    if (clip === 'pickup' && name === 'grab') {
      const c = this.container;
      if (c && c.onGround) {
        c.obj.removeFromParent();
        this.u.avatar.attachObject('carry', c.obj, 'basket');
        c.onGround = false;
      }
      return;
    }
    if (clip === 'pickPods' && this.plant) {
      if (name === 'pick') {
        const pod = new THREE.Mesh(GEO.pod, mats().pod);
        pod.castShadow = true;
        this.u.avatar.inst.bones.get('grip_R')!.add(pod);
        this.held = pod;
      } else if (name === 'drop' && this.held) {
        this.held.removeFromParent();
        this.addToBasket(this.held);
        this.held = null;
        this.load += f.crop.yieldPerPlant * FarmerBehavior.yieldMul(this.field);
        this.plant.harvested = true;
        this.plant.post = 'leaves';
        this.load += this.reapNeighbors(this.plant, 'leaves');
        this.u.action = null;
        this.next();
      }
      return;
    }
    if (clip === 'cutPanicle' && this.plant) {
      if (name === 'grab') {
        const pn = new THREE.Mesh(GEO.panicle, mats().panicle);
        pn.castShadow = true;
        this.u.avatar.inst.bones.get('grip_L')!.add(pn);
        this.held = pn;
        pn.visible = false;
      } else if (name === 'cut') {
        this.plant.harvested = true;
        this.plant.post = 'leaves';
        this.load += this.reapNeighbors(this.plant, 'leaves');
        if (this.held) this.held.visible = true;
        this.fx.burst('dust', new THREE.Vector3(this.plant.x, this.plant.y + 1.1, this.plant.z), new THREE.Vector3(0, 0.2, 0), 2, 0.4, 0.4);
      } else if (name === 'drop' && this.held) {
        // panícula entra no saco (que vai enchendo)
        this.held.removeFromParent();
        this.held = null;
        this.load += f.crop.yieldPerPlant * FarmerBehavior.yieldMul(this.field);
        const c = this.container!;
        c.obj.children[0].scale.setScalar(0.45 + 0.55 * Math.min(1, this.load / BALANCE.farm.carry));
        this.u.action = null;
        this.next();
      }
      return;
    }
    if (clip === 'reap' && this.plant && name === 'cut') {
      this.plant.harvested = true;
      this.plant.post = 'stubble';
      this.load += this.reapNeighbors(this.plant, 'stubble');
      this.load += f.crop.yieldPerPlant * FarmerBehavior.yieldMul(this.field);
      const c = this.container!;
      // o feixe vai crescendo e é levado no ombro
      c.obj.visible = true;
      c.obj.scale.setScalar(0.35 + 0.65 * Math.min(1, this.load / BALANCE.farm.carry));
      this.fx.burst('dust', new THREE.Vector3(this.plant.x, this.plant.y + 0.3, this.plant.z), new THREE.Vector3(0, 0.3, 0), 2, 0.5, 0.5);
      this.u.action = null;
      this.next();
    }
  }

  private dropAtCastle() {
    const amount = Math.round(this.load);
    this.castle.addStock(this.field.crop.id, amount);
    this.economy.deposit(this.field.crop.id, amount);
    this.field.harvestedFood += amount;
    this.load = 0;
    const c = this.container;
    if (c) {
      for (const m of c.items) m.removeFromParent();
      c.items = [];
      if (c.kind === 'basket' && !c.onGround) {
        // cesto vazio volta à cintura
        this.u.avatar.equip('carry', null, 'basket');
        c.obj.scale.setScalar(0.8);
        this.u.avatar.attachObject('bag', c.obj, 'hip');
        c.hip = true;
      }
      if (c.kind === 'sack') {
        c.obj.children[0].scale.setScalar(0.45);
        c.obj.children[0].rotation.set(0, 0, 0);
        this.u.avatar.attachObject('bag', c.obj, 'hip');
      }
      if (c.kind === 'sheaf') {
        c.obj.visible = false;
        c.obj.scale.setScalar(0.05);
      }
    }
    const p = this.castle.dropFor(this.field.crop.id).pile;
    this.fx.burst('dust', p.clone().setY(p.y + 0.3), new THREE.Vector3(0, 0.3, 0), 3, 0.6, 1);
  }

  update(dt: number) {
    if (this.busy) {
      // ação/movimento terminou sem callback (clipes em laço tratam por eventos)
      if (!this.u.moving && !this.u.action && !this.u.transfer && !this.u.turning) {
        this.busy = false;
        this.wait = Math.max(this.wait, 0.2);
      }
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }
}
