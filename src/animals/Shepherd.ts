import * as THREE from 'three';
import type { Worker } from '../units/Worker';
import type { Herd, Sheep, DungPile } from './Herd';
import type { Store } from '../buildings/Store';
import type { Economy, ResourceType } from '../game/Economy';
import type { Particles } from '../fx/Particles';
import { BALANCE } from '../config/balance';
import { patchMaterial } from '../render/Materials';
import { lumpGeometry } from '../units/Equipment';

const mk = (c: number, r = 1) => patchMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: r }), {}) as THREE.MeshStandardMaterial;
let MATS: { sack: THREE.MeshStandardMaterial; milk: THREE.MeshStandardMaterial; dung: THREE.MeshStandardMaterial; seed: THREE.MeshStandardMaterial } | null = null;
const mats = () => (MATS ??= { sack: mk(0xe8e1d2), milk: mk(0xf6f2e6, 0.35), dung: mk(0x3b2c20), seed: mk(0x7a6248, 0.9) });

type Product = 'wool' | 'milk' | 'manure';

/**
 * Pastor (pecuária v2). Vários pastores podem cuidar do mesmo rebanho (limite pelo nível): cada um
 * reserva a ovelha ou o monte de esterco em que trabalha. Tarefas, em ordem: conduzir o rebanho,
 * entregar a carga (lã no ombro, leite no balde, esterco no cesto), semear a melhoria da pastagem,
 * tosquiar, ordenhar, recolher esterco com a pá e vigiar o rebanho apoiado no cajado.
 * Toda a produção é física: vai das ovelhas (ou do chão) até as pilhas do Salão Real.
 */
export class ShepherdRole {
  label = 'Pastoreando';
  private busy = false;
  private wait = 0;
  private dest: THREE.Vector3 | null = null;
  private target: Sheep | null = null;
  private pile: DungPile | null = null;
  private load: Record<Product, number> = { wool: 0, milk: 0, manure: 0 };
  private sack: THREE.Group;
  private bucket: THREE.Object3D | null = null;
  private milkSurf: THREE.Mesh | null = null;
  private basket: THREE.Object3D | null = null;
  private dungMound: THREE.Mesh | null = null;
  private onGround: THREE.Object3D | null = null;
  private shears = 0;
  private squirts = 0;
  private delivering: Product | null = null;
  private leaving = false;
  private sowing = false;

  constructor(
    readonly u: Worker,
    readonly herd: Herd,
    private castle: Store,
    private economy: Economy,
    private fx: Particles,
    private scene?: THREE.Object3D,
  ) {
    u.avatar.equip('main', 'staff', 'rightFist');
    u.avatar.equip('back', null, 'back');
    u.avatar.equip('carry', null, 'basket');
    this.sack = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7).scale(1, 1.2, 0.8), mats().sack);
    m.castShadow = true;
    m.position.set(0, -0.12, 0.05);
    this.sack.add(m);
    this.sack.visible = false;
    u.avatar.attachObject('bag', this.sack, 'hip');
    u.idleClip = 'shepherdIdle';
  }

  dispose() {
    this.u.avatar.equip('main', null, 'rightFist');
    this.u.avatar.equip('back', null, 'back');
    this.u.avatar.equip('carry', null, 'basket');
    this.u.avatar.getSlot('bag')?.removeFromParent();
    this.u.avatar.getSlot('carrySack')?.removeFromParent();
    this.onGround?.removeFromParent();
    this.u.idleClip = 'idle';
    if (this.herd.lead && this.dest) this.herd.lead = null;
    this.release();
  }

  private release() {
    if (this.target) {
      if (this.target.claim === this.u.id) {
        this.target.claim = 0;
        if (this.target.state === 'held') {
          this.target.state = 'graze';
          this.target.timer = 1;
        }
      }
      this.target = null;
    }
    if (this.pile && this.pile.claim === this.u.id) this.pile.claim = 0;
    this.pile = null;
    if (this.sowing && this.herd.improvePending > 0) (this.herd as Herd & { sower?: number }).sower = 0;
    this.sowing = false;
  }

  /** recolher (botão −): entrega o que carrega e volta ao ponto de reunião */
  recall() {
    this.leaving = true;
    this.release();
    this.u.action = null;
    this.busy = false;
    this.wait = 0;
  }

  /** conduzir o rebanho até outra área de pastoreio */
  conduct(to: THREE.Vector3) {
    this.dest = to.clone();
    this.release();
    this.u.action = null;
    this.busy = false;
    this.wait = 0;
  }

  get carried() {
    return this.load.wool + this.load.milk + this.load.manure;
  }

  private walk(x: number, z: number, then: () => void, speed = BALANCE.walkSpeed, clip?: string) {
    this.u.action = null;
    this.u.anchored = false;
    const c = clip ?? (this.delivering === 'wool' ? 'carryLog' : this.delivering ? 'carryBasket' : this.bucket || this.basket ? 'carryBasket' : 'walk');
    this.u.moveClip = c;
    this.u.idleClip = c === 'carryBasket' ? 'idleBasket' : c === 'carryLog' ? 'idleLog' : 'shepherdIdle';
    this.busy = this.u.moveTo(x, z, then, { clip: c, speed: c === 'carryBasket' || c === 'carryLog' ? BALANCE.carrySpeed : speed });
    if (!this.busy) this.wait = 1.5;
  }
  private act(clip: string, then?: () => void, fade = 0.25) {
    this.busy = true;
    this.u.anchored = true;
    this.u.playAction(clip, then, fade, BALANCE.workSpeed);
  }
  private staffInHand(on: boolean) {
    if (on) {
      this.u.avatar.equip('back', null, 'back');
      this.u.avatar.equip('main', 'staff', 'rightFist');
    } else {
      this.u.avatar.equip('main', null, 'rightFist');
      this.u.avatar.equip('back', 'staff', 'back');
    }
  }

  // ------------------------------------------------------------------ recipientes (balde e cesto)
  private takeBucket() {
    if (this.bucket) return;
    this.staffInHand(false);
    const b = this.u.avatar.equip('carry', 'bucket', 'basket')!;
    const surf = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14).rotateX(-Math.PI / 2), mats().milk);
    surf.visible = false;
    b.add(surf);
    this.bucket = b;
    this.milkSurf = surf;
    this.updateFill();
  }
  private takeBasket() {
    if (this.basket) return;
    this.staffInHand(false);
    const b = this.u.avatar.equip('carry', 'basket', 'basket')!;
    const mound = new THREE.Mesh(lumpGeometry(17).scale(3.6, 1.6, 3.6), mats().dung);
    mound.visible = false;
    b.add(mound);
    this.basket = b;
    this.dungMound = mound;
    this.updateFill();
  }
  private updateFill() {
    const C = BALANCE.sheep.carry;
    if (this.milkSurf) {
      const f = Math.min(1, this.load.milk / C.milk);
      this.milkSurf.visible = f > 0.02;
      this.milkSurf.position.y = -0.24 + 0.2 * f;
      this.milkSurf.scale.setScalar(0.85 + 0.15 * f);
    }
    if (this.dungMound) {
      const f = Math.min(1, this.load.manure / C.manure);
      this.dungMound.visible = f > 0.02;
      this.dungMound.position.y = -0.22 + 0.2 * f;
      this.dungMound.scale.set(0.7 + 0.3 * f, 0.6 + 0.6 * f, 0.7 + 0.3 * f);
    }
    this.sack.visible = this.load.wool > 0.01 || this.delivering === 'wool';
    if (this.sack.parent && !this.u.avatar.getSlot('carrySack')) this.sack.children[0].scale.setScalar(0.7 + Math.min(1.3, this.load.wool / 6));
  }
  /** pousa o recipiente carregado no chão, à frente e à direita (evento 'release' do 'deposit') */
  private dropContainer() {
    const c = this.bucket ?? this.basket;
    if (!c || !this.scene) return;
    this.u.avatar.root.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    c.getWorldPosition(wp);
    c.removeFromParent();
    this.u.avatar.equip('carry', null, 'basket');
    c.position.set(wp.x, this.herd.world.heightAt(wp.x, wp.z) + 0.25, wp.z);
    c.rotation.set(0, this.u.yaw, 0);
    this.scene.add(c);
    this.onGround = c;
  }
  private pickContainer() {
    const c = this.onGround;
    if (!c) return;
    c.removeFromParent();
    c.position.set(0, 0, 0);
    c.rotation.set(0, 0, 0);
    this.u.avatar.attachObject('carry', c, 'basket');
    this.onGround = null;
  }
  private groundPos() {
    return this.onGround ? this.onGround.position : null;
  }

  // ------------------------------------------------------------------ decisão
  private next() {
    this.busy = false;
    this.u.action = null;
    const h = this.herd;
    const C = BALANCE.sheep.carry;
    // recipiente esquecido no chão: recolhe antes de qualquer coisa
    const gp = this.groundPos();
    if (gp) {
      this.label = 'Pegando o recipiente';
      return this.walk(gp.x - Math.sin(this.u.yaw) * 0.45, gp.z - Math.cos(this.u.yaw) * 0.45, () =>
        this.u.faceTo(Math.atan2(gp.x - this.u.pos.x, gp.z - this.u.pos.z), () => this.act('pickup', () => this.next())),
      );
    }
    // 1) condução para nova área
    if (this.dest && !this.leaving) return this.conductStep();
    // 2) entregas (carga cheia, recipiente com o que não cabe mais no rebanho, ou recolhido)
    const full: Product | null =
      this.load.wool >= C.wool ? 'wool'
      : this.load.milk >= C.milk * 0.95 ? 'milk'
      : this.load.manure >= C.manure * 0.95 ? 'manure'
      : null;
    const partial: Product | null =
      this.bucket && this.load.milk > 0 && !h.milkReady.length ? 'milk'
      : this.basket && this.load.manure > 0 && !h.dung.some((p) => !p.claim) ? 'manure'
      : null;
    const leaveWith: Product | null = this.leaving ? (this.load.wool > 0.5 ? 'wool' : this.load.milk > 0.5 ? 'milk' : this.load.manure > 0.5 ? 'manure' : null) : null;
    let del = full ?? partial ?? leaveWith;
    // o recipiente que está na mão vai primeiro (não se leva balde e fardo juntos)
    if (del && this.bucket && this.load.milk > 0.3) del = 'milk';
    else if (del && this.basket && this.load.manure > 0.3) del = 'manure';
    if (del) return this.deliver(del);
    // recipiente vazio na mão (ovelha fugiu, monte acabou): guarda
    if (this.bucket && this.load.milk <= 0.3 && !h.milkReady.length) {
      this.u.avatar.equip('carry', null, 'basket');
      this.bucket = this.milkSurf = null;
    }
    if (this.basket && this.load.manure <= 0.3 && !h.dung.some((p) => !p.claim)) {
      this.u.avatar.equip('carry', null, 'basket');
      this.basket = this.dungMound = null;
    }
    if (this.leaving) {
      this.u.goHome();
      return;
    }
    // recipiente na mão que não serve à próxima tarefa: guarda (entrega o pouco que há)
    // 3) melhoria da pastagem paga: um pastor semeia trevo e capins a lanço
    const hs = h as Herd & { sower?: number };
    if (h.improvePending > 0 && (!hs.sower || hs.sower === this.u.id) && !this.bucket && !this.basket) {
      hs.sower = this.u.id;
      this.sowing = true;
      return this.sowPasture();
    }
    // 4) ordenha (com o balde já na mão, continua ordenhando)
    const milk = h.milkReady;
    const wool = h.woolReady;
    if (this.bucket && milk.length) return this.milkSheep(this.nearest(milk));
    if (this.basket && h.dung.some((p) => !p.claim)) return this.collectDung();
    // 5) tosquia
    if (wool.length && !this.bucket && !this.basket && this.load.wool < C.wool) return this.shear(this.nearest(wool));
    // 6) ordenha
    if (milk.length && !this.basket) return this.milkSheep(this.nearest(milk));
    // 7) esterco
    if (h.dung.some((p) => !p.claim && p.amount >= 1) && !this.bucket) return this.collectDung();
    // 8) vigiar: circula pela borda do grupo conduzindo as ovelhas, ou fica apoiado no cajado
    this.staffInHand(true);
    this.label = 'Vigiando o rebanho';
    const c = h.center;
    const a = Math.random() * Math.PI * 2;
    const r = Math.min(h.radius, 10) + 3;
    if (Math.random() < 0.5) return this.walk(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, () => (this.wait = 6 + Math.random() * 8), BALANCE.walkSpeed, 'herdDrive');
    this.u.idleClip = 'shepherdIdle';
    this.wait = 5 + Math.random() * 6;
  }

  private nearest<T extends { x: number; z: number }>(list: T[]): T {
    return list.reduce((a, b) => (Math.hypot(a.x - this.u.pos.x, a.z - this.u.pos.z) < Math.hypot(b.x - this.u.pos.x, b.z - this.u.pos.z) ? a : b));
  }

  private conductStep() {
    const h = this.herd;
    const dest = this.dest!;
    const c = h.center;
    const d = Math.hypot(dest.x - this.u.pos.x, dest.z - this.u.pos.z);
    this.staffInHand(true);
    if (d < 6) {
      h.pasture.copy(dest);
      h.lead = null;
      this.dest = null;
      h.refreshQuality();
      this.label = 'Rebanho na nova área de pastoreio';
      this.wait = 2;
      return;
    }
    // anda à frente do rebanho; o centro do pasto acompanha
    const dir = new THREE.Vector2(dest.x - c.x, dest.z - c.z).normalize();
    const step = Math.min(10, d);
    h.lead = new THREE.Vector3(this.u.pos.x + dir.x * 3, 0, this.u.pos.z + dir.y * 3);
    this.label = 'Conduzindo o rebanho';
    this.walk(this.u.pos.x + dir.x * step, this.u.pos.z + dir.y * step, () => (this.wait = 0.8), 0.9, 'herdDrive');
  }

  // ------------------------------------------------------------------ entrega no Salão Real
  private deliver(p: Product) {
    this.release();
    this.delivering = p;
    const r: ResourceType = p;
    if (p === 'wool') {
      this.u.avatar.attachObject('carrySack', this.sack, 'shoulder');
      this.sack.visible = true;
      this.sack.children[0].scale.setScalar(2);
    } else if (p === 'milk') {
      // só o balde vai (o cesto, se houver, segue na outra viagem)
      if (!this.bucket) this.takeBucket();
    } else if (!this.basket) this.takeBasket();
    if (p !== 'wool') this.u.avatar.equip('main', null, 'rightFist');
    const dp = this.castle.dropFor(r);
    this.label = p === 'wool' ? 'Levando a lã ao Salão Real' : p === 'milk' ? 'Levando o leite ao Salão Real' : 'Levando o esterco ao Salão Real';
    this.walk(dp.stand.x, dp.stand.z, () =>
      this.u.faceTo(dp.facing, () => {
        this.act(p === 'wool' ? 'depositLog' : 'deposit', () => {
          this.delivering = null;
          this.u.action = null;
          if (p === 'milk' && this.bucket) {
            this.u.avatar.equip('carry', null, 'basket');
            this.bucket = this.milkSurf = null;
          }
          if (p === 'manure' && this.basket) {
            this.u.avatar.equip('carry', null, 'basket');
            this.basket = this.dungMound = null;
          }
          if (this.leaving) return this.next();
          this.staffInHand(true);
          this.label = 'Voltando ao rebanho';
          const c = this.herd.center;
          this.walk(c.x + 5, c.z + 5, () => (this.wait = 1));
        });
      }),
    );
  }

  // ------------------------------------------------------------------ semeadura da pastagem (melhoria)
  private sowPasture() {
    const h = this.herd;
    this.staffInHand(false);
    this.u.avatar.equip('back', 'staff', 'back');
    if (!this.u.avatar.getSlot('seeds')) {
      const g = new THREE.Group();
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6).scale(1, 1.2, 0.7), mats().seed);
      bag.position.set(0.05, -0.14, 0.06);
      bag.castShadow = true;
      g.add(bag);
      this.u.avatar.attachObject('seeds', g, 'hip');
    }
    this.label = 'Semeando trevo e capins na pastagem';
    const passes = 4;
    let i = 0;
    const pass = () => {
      if (i >= passes) {
        h.improvePending = Math.max(0, h.improvePending - 1);
        h.improve = Math.min(BALANCE.sheep.improve.levels, h.improve + 1);
        (h as Herd & { sower?: number }).sower = 0;
        this.sowing = false;
        this.u.avatar.getSlot('seeds')?.removeFromParent();
        h.refreshQuality();
        this.staffInHand(true);
        this.wait = 1;
        this.busy = false;
        return;
      }
      const a = (i / passes) * Math.PI + 0.4;
      const R = h.radius * 0.75;
      const ax = h.pasture.x + Math.cos(a) * R, az = h.pasture.z + Math.sin(a) * R;
      const bx = h.pasture.x - Math.cos(a) * R, bz = h.pasture.z - Math.sin(a) * R;
      i++;
      this.walk(ax, az, () => this.walk(bx, bz, pass, 0.45, 'sow'));
    };
    pass();
  }

  // ------------------------------------------------------------------ tosquia
  private shear(s: Sheep) {
    this.target = s;
    s.claim = this.u.id;
    this.label = 'Indo tosquiar uma ovelha';
    this.staffInHand(true);
    this.walk(s.x + Math.cos(s.yaw) * 0.85, s.z - Math.sin(s.yaw) * 0.85, () => {
      const t = this.target;
      if (!t) return;
      // a ovelha é contida e fica parada durante a tosquia
      t.state = 'held';
      t.timer = 30;
      t.speed = 0;
      this.u.faceTo(Math.atan2(t.x - this.u.pos.x, t.z - this.u.pos.z), () => {
        this.u.avatar.equip('back', 'staff', 'back');
        this.u.avatar.equip('main', 'shears', 'rightFist');
        this.label = 'Tosquiando';
        this.shears = 0;
        this.act('shear');
      });
    });
  }

  // ------------------------------------------------------------------ ordenha
  private milkSheep(s: Sheep) {
    this.target = s;
    s.claim = this.u.id;
    this.takeBucket();
    this.label = 'Indo ordenhar';
    // atrás da ovelha, de frente para a traseira dela
    const bx = s.x - Math.sin(s.yaw) * 0.95, bz = s.z - Math.cos(s.yaw) * 0.95;
    this.walk(bx, bz, () => {
      const t = this.target;
      if (!t) return;
      t.state = 'held';
      t.timer = 30;
      t.speed = 0;
      this.u.faceTo(Math.atan2(t.x - this.u.pos.x, t.z - this.u.pos.z), () => {
        this.label = 'Ordenhando';
        // pousa o balde sob o úbere e ordenha
        this.act('deposit', () => {
          this.squirts = 0;
          this.act('milk');
        });
      });
    });
  }

  // ------------------------------------------------------------------ esterco
  private collectDung() {
    const h = this.herd;
    const free = h.dung.filter((p) => !p.claim && p.amount >= (this.basket ? 0.5 : 1));
    if (!free.length) {
      this.wait = 1;
      return;
    }
    const p = this.nearest(free);
    this.pile = p;
    p.claim = this.u.id;
    this.takeBasket();
    this.label = 'Recolhendo esterco';
    const a = Math.atan2(this.u.pos.x - p.x, this.u.pos.z - p.z);
    const sx = p.x + Math.sin(a) * 1.0, sz = p.z + Math.cos(a) * 1.0;
    this.walk(sx, sz, () =>
      this.u.faceTo(Math.atan2(p.x - this.u.pos.x, p.z - this.u.pos.z), () =>
        this.act('deposit', () => {
          this.u.avatar.equip('main', 'shovel', 'twoHandLtoR');
          this.act('scoopManure');
        }),
      ),
    );
  }

  // ------------------------------------------------------------------ eventos sincronizados com as animações
  onEvent(name: string, clip: string) {
    const C = BALANCE.sheep.carry;
    if (clip === 'deposit' && name === 'release') {
      if (this.delivering && this.delivering !== 'wool') return this.dropAtHall(this.delivering);
      if (this.target || this.pile) this.dropContainer();
      return;
    }
    if (clip === 'depositLog' && name === 'release' && this.delivering === 'wool') return this.dropAtHall('wool');
    if (clip === 'pickup' && name === 'grab') {
      this.pickContainer();
      return;
    }
    if (clip === 'shear' && name === 'shear' && this.target) {
      const s = this.target;
      s.woolAmount = Math.max(0, s.woolAmount - 0.25);
      this.load.wool += (BALANCE.sheep.woolPerShear * this.herd.mods.wool) / 4;
      this.sack.visible = true;
      this.updateFill();
      this.fx.burst('dust', new THREE.Vector3(s.x, s.y + 0.6, s.z), new THREE.Vector3(0, 0.5, 0), 4, 0.6, 0.8);
      if (++this.shears >= 4) {
        this.release();
        this.u.action = null;
        this.staffInHand(true);
        this.busy = false;
        this.wait = 1;
      }
      return;
    }
    if (clip === 'milk' && name === 'squirt' && this.target) {
      const s = this.target;
      const take = Math.min(s.milk, 1 / 8);
      s.milk -= take;
      this.load.milk += take * BALANCE.sheep.milkPerMilking;
      this.updateFill();
      if (++this.squirts >= 8 || s.milk <= 0.02 || this.load.milk >= C.milk) {
        this.release();
        this.u.action = null;
        // recolhe o balde do chão
        this.act('pickup', () => {
          this.busy = false;
          this.wait = 0.3;
        });
      }
      return;
    }
    if (clip === 'scoopManure' && this.pile) {
      if (name === 'scoop') {
        this.fx.burst('clay', new THREE.Vector3(this.pile.x, this.pile.y + 0.05, this.pile.z), new THREE.Vector3(0, 1, 0), 3, 0.6, 0.5);
      } else if (name === 'dump') {
        const got = this.herd.takeDung(this.pile, 1);
        this.load.manure += got;
        this.updateFill();
        if (this.pile.amount <= 0.01 || this.load.manure >= C.manure) {
          const next = this.herd.dung.filter((p) => !p.claim && p !== this.pile && Math.hypot(p.x - this.pile!.x, p.z - this.pile!.z) < 6);
          this.release();
          this.u.action = null;
          this.u.avatar.equip('main', null, 'rightFist');
          // leva o cesto ao próximo monte ou para entregar
          this.act('pickup', () => {
            this.busy = false;
            this.wait = next.length && this.load.manure < C.manure ? 0.1 : 0.3;
          });
        }
      }
    }
  }

  private dropAtHall(p: Product) {
    const amount = Math.round(this.load[p] * 10) / 10;
    if (amount > 0) {
      this.castle.addStock(p, amount);
      this.economy.deposit(p, amount);
    }
    this.load[p] = 0;
    const dp = this.castle.dropFor(p);
    this.fx.burst('dust', dp.pile.clone().setY(dp.pile.y + 0.3), new THREE.Vector3(0, 0.3, 0), 3, 0.6, 1);
    if (p === 'wool') {
      this.sack.children[0].scale.setScalar(1);
      this.sack.visible = false;
      this.u.avatar.attachObject('bag', this.sack, 'hip');
    }
    this.updateFill();
  }

  update(dt: number) {
    if (this.busy) {
      if (!this.u.moving && !this.u.action && !this.u.transfer && !this.u.turning) {
        this.busy = false;
        this.wait = Math.max(this.wait, 0.3);
      }
      // a ovelha contida se soltou (fugiu de uma ameaça): desiste
      if (this.target && this.target.state !== 'held' && this.u.anchored && this.u.action) {
        this.release();
        this.u.action = null;
        if (this.onGround) this.act('pickup', () => (this.busy = false));
      }
      return;
    }
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }
}
