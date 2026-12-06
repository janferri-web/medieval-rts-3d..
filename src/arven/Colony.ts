import * as THREE from 'three';
import type { Adventure } from './Adventure';
import { ARVEN } from './ArvenConfig';
import { BannerCloth, DOCK_RAMP, Prop, campfireKit, depotKit, dockKit, poleKit, shelterKit, suppliesKit, tentKit } from './QuestModels';
import type { Soldier } from '../units/Soldier';
import type { Worker } from '../units/Worker';
import type { Ship } from '../naval/Ship';
import { LandingOp } from '../naval/Transport';
import { SHIP_SPECS } from '../naval/ShipTypes';
import { MAP } from '../world/MapConfig';
import { BALANCE } from '../config/balance';

const DOCK_LEN = 13, DOCK_Y = 0.7;
export type ColonyStage = 'none' | 'banner' | 'garrison' | 'voyage' | 'unload' | 'depot' | 'shelters' | 'dock' | 'done';
const ORDER: ColonyStage[] = ['none', 'banner', 'garrison', 'voyage', 'unload', 'depot', 'shelters', 'dock', 'done'];
const LINES: Record<ColonyStage, string> = {
  none: '',
  banner: 'O estandarte do reino sobe na enseada.',
  garrison: 'A guarda monta as tendas e vigia a margem.',
  voyage: 'Um navio foi buscar trabalhadores e mantimentos no Porto.',
  unload: 'Os colonos descarregam os mantimentos na praia.',
  depot: 'Os colonos erguem o depósito.',
  shelters: 'Os colonos erguem os abrigos.',
  dock: 'Os colonos constroem a doca.',
  done: 'A colônia está de pé: depósito, abrigos e doca prontos.',
};

/**
 * Colônia da Enseada: o acampamento conquistado na missão 1 cresce sozinho, com ou sem Arven por
 * perto — guarda e tendas → navio com trabalhadores e mantimentos → descarga → depósito → abrigos
 * → doca. O estágio e o andamento são salvos; ao carregar, o que já existia é remontado (nada
 * se duplica: colonos e guarda são figurantes fora da população do reino).
 */
export class Colony {
  stage: ColonyStage = 'none';
  /** andamento do estágio atual (s ou viagens) */
  private t = 0;
  private hauled = 0;
  private center = new THREE.Vector3();
  private toBeach = 0;
  private pole: Prop | null = null;
  private cloth: BannerCloth | null = null;
  private clothK = 0;
  private fire: Prop | null = null;
  private tents: Prop[] = [];
  private pile: Prop | null = null;
  private pileN = -1;
  private depot: Prop | null = null;
  private shelters: Prop[] = [];
  private dock: Prop | null = null;
  private guards: Soldier[] = [];
  private workers: Worker[] = [];
  private ship: Ship | null = null;
  private escort: Ship | null = null;
  private op: LandingOp | null = null;
  private leg: 'out' | 'load' | 'back' | 'land' = 'out';
  private legT = 0;
  private clock = 0;

  constructor(private a: Adventure) {}

  private get g() {
    return this.a.g;
  }
  private get cove() {
    return this.a.cove!;
  }
  private at(ang: number, r: number) {
    const a = this.toBeach + ang;
    return { x: this.center.x + Math.sin(a) * r, z: this.center.z + Math.cos(a) * r, yaw: a };
  }
  private prop(kit: ConstructorParameters<typeof Prop>[1], x: number, z: number, yaw: number, h: number, y?: number) {
    const g = this.g;
    const p = new Prop(this.a.propTex, kit, x, y ?? g.world.heightAt(x, z), z, yaw, h, g.nav);
    g.scene.add(p.group);
    return p;
  }
  private layout() {
    const c = this.cove;
    this.center.copy(c.camp);
    this.toBeach = Math.atan2(c.site.beach.x - c.camp.x, c.site.beach.y - c.camp.z);
  }

  place() {
    return this.stage === 'none' ? null : { x: this.center.x, z: this.center.z, name: 'Colônia da Enseada' };
  }
  line() {
    return this.stage === 'none' ? null : `Colônia da Enseada — ${LINES[this.stage]}`;
  }
  private reached(s: ColonyStage) {
    return ORDER.indexOf(this.stage) >= ORDER.indexOf(s);
  }

  // ================================================================== peças
  private ensurePole(k: number) {
    if (!this.pole) {
      const p = this.at(Math.PI * 0.5, 3);
      this.pole = this.prop(poleKit(), p.x, p.z, this.toBeach, 6.4);
      this.cloth = new BannerCloth();
      this.pole.group.add(this.cloth.mesh);
    }
    this.clothK = k;
    // o pano sobe pelo mastro
    this.cloth!.mesh.position.set(0, 2.4 + (6.2 - 0.25 - 2.4) * k, 0);
  }
  private ensureFire() {
    if (this.fire) return;
    this.fire = this.prop(campfireKit(), this.center.x, this.center.z, 0, 1);
  }
  private ensureTents() {
    if (this.tents.length) return;
    for (const [a, r] of [[2.2, 7.5], [3.6, 7], [4.9, 7.8]]) {
      const p = this.at(a, r);
      this.tents.push(this.prop(tentKit(false, 1), p.x, p.z, p.yaw + Math.PI, 2.6));
    }
  }
  private setPile(n: number) {
    n = Math.max(0, Math.min(10, Math.round(n)));
    if (n === this.pileN) return;
    this.pileN = n;
    this.pile?.dispose();
    this.pile = null;
    if (!n) return;
    const p = this.pilePos();
    this.pile = this.prop(suppliesKit(n), p.x, p.z, this.toBeach + 0.4, 1.6);
  }
  private pilePos() {
    return this.at(0.25, 5.5);
  }
  private site(i: number) {
    // depósito e abrigos atrás do acampamento, em terreno aberto
    const want = [this.at(Math.PI, 15), this.at(Math.PI - 0.95, 17), this.at(Math.PI + 0.95, 17)][i];
    return this.a.findOpen(want.x, want.z, 4.5, 26, 0.24);
  }
  private ensureDepot(k: number) {
    if (!this.depot) {
      const p = this.site(0);
      this.depot = this.prop(depotKit(), p.x, p.z, Math.atan2(this.center.x - p.x, this.center.z - p.z), 4.8);
    }
    this.depot.reveal(k);
  }
  private ensureShelters(k: number) {
    if (!this.shelters.length)
      for (const i of [1, 2]) {
        const p = this.site(i);
        this.shelters.push(this.prop(shelterKit(), p.x, p.z, Math.atan2(this.center.x - p.x, this.center.z - p.z), 4.5));
      }
    this.shelters[0].reveal(Math.min(1, k * 2));
    this.shelters[1].reveal(Math.max(0, k * 2 - 1));
  }
  private dockPos() {
    // ao lado da praia do desembarque, entrando na água
    const s = this.cove.site;
    const dir = new THREE.Vector2(s.anchor.x - s.beach.x, s.anchor.y - s.beach.y).normalize();
    const side = new THREE.Vector2(-dir.y, dir.x);
    let x = s.beach.x + side.x * 9, z = s.beach.y + side.y * 9;
    // recua até a linha d'água
    for (let i = 0; i < 30 && this.g.world.waterDepth(x, z) > 0.05; i++) (x -= dir.x * 0.5), (z -= dir.y * 0.5);
    for (let i = 0; i < 30 && this.g.world.waterDepth(x, z) <= 0; i++) (x += dir.x * 0.5), (z += dir.y * 0.5);
    return { x, z, yaw: Math.atan2(dir.x, dir.y) };
  }
  private ensureDock(k: number) {
    if (!this.dock) {
      const p = this.dockPos();
      this.dock = this.prop(dockKit(DOCK_LEN, DOCK_Y, 3.2), p.x, p.z, p.yaw, 1.8, MAP.waterLevel);
    }
    this.dock.reveal(k);
    if (k >= 1 && !this.dockFloor) this.dockAsFloor(this.dock);
  }
  private dockFloor = false;
  /** doca pronta = piso de verdade: sobe-se pela rampa, anda-se no tabuleiro, ninguém passa por baixo */
  private dockAsFloor(d: Prop) {
    this.dockFloor = true;
    const w = this.g.world, top = d.y + DOCK_Y + 0.035;
    const foot = d.world(0, 0, -DOCK_RAMP), edge = d.world(0, 0, 0.1), end = d.world(0, 0, DOCK_LEN - 0.1);
    const holes: [number, number, number][] = [[0.7, DOCK_LEN - 1.4, 0.55], [-0.7, 2.2, 0.6]].map(([x, z, r]) => {
      const p = d.world(x, 0, z);
      return [p.x, p.z, r];
    });
    w.platforms.push(
      // rampa igual ao modelo (onde a margem é mais alta, o próprio terreno vale: `groundAt` usa o maior)
      { ax: foot.x, az: foot.z, bx: edge.x, bz: edge.z, ha: d.y, hb: top, hw: 0.55, owner: 'colonyDock' },
      { ax: edge.x, az: edge.z, bx: end.x, bz: end.z, ha: top, hb: top, hw: 1.0, owner: 'colonyDock', holes },
    );
    const c = d.world(0, 0, DOCK_LEN / 2);
    this.g.nav.orect(c.x, c.z, 1.4, DOCK_LEN / 2, d.yaw, 1);
  }

  // ================================================================== gente
  private spawnGuards(from: Soldier[]) {
    const n = ARVEN.colony.guards;
    const keep = from.filter((u) => !u.dead);
    // quem ficou no barco de apoio volta com ele; a guarda em terra fica
    for (const u of keep) {
      if (u.carrier || u.transfer || this.guards.length >= n) this.g.units.remove(u);
      else this.guards.push(u);
    }
    for (let i = this.guards.length; i < n; i++) {
      const p = this.at(i * 2.1, 9.5);
      const f = this.g.nav.nearestFree(p.x, p.z, 8);
      const u = this.g.units.spawnSoldier(i === 1 ? 'spearman' : 'swordsman', f?.x ?? p.x, f?.y ?? p.z, `Guarda ${this.g.kc.nextName()}`, 'kingdom');
      u.combat = this.g.combat;
      u.ai = true;
      (u as unknown as { quest: boolean }).quest = true;
      this.guards.push(u);
    }
    this.guards.forEach((u, i) => {
      const p = this.at(-0.9 + i * 0.9, 10.5);
      const f = this.g.nav.nearestFree(p.x, p.z, 8);
      u.target = null;
      u.hold = new THREE.Vector3(f?.x ?? p.x, 0, f?.y ?? p.z);
      u.moveTo(u.hold.x, u.hold.z, undefined, { clip: `${u.prefix}Walk`, speed: BALANCE.walkSpeed });
    });
  }
  private mkWorker(i: number, x: number, z: number) {
    const g = this.g;
    const v = (['worker_m_a', 'worker_f_a', 'worker_m_b', 'worker_f_b'] as const)[i % 4];
    const w = g.units.spawnWorker(v, x, z, null, `Colono ${g.kc.nextName()}`);
    g.kc.prepWorker(w);
    w.staff = true;
    (w as unknown as { quest: boolean }).quest = true;
    w.setRole({ label: 'Colono da enseada', update: () => {}, onEvent: () => {}, dispose: () => {} });
    this.workers.push(w);
    return w;
  }
  private spawnWorkersAshore() {
    for (let i = this.workers.length; i < ARVEN.colony.workers; i++) {
      const p = this.at(i * 1.6 + 0.4, 6);
      const f = this.g.nav.nearestFree(p.x, p.z, 8);
      this.mkWorker(i, f?.x ?? p.x, f?.y ?? p.z);
    }
  }
  private anchorShip() {
    if (this.ship) return;
    const s = this.cove.site;
    this.ship = this.g.naval.spawn('caravel', 'kingdom', s.anchor.x, s.anchor.y, s.facing + Math.PI / 2, 'Andorinha');
  }

  // ================================================================== marcos
  /** vitória na enseada: o estandarte começa a subir */
  raiseBanner() {
    if (this.stage !== 'none') return;
    this.layout();
    this.stage = 'banner';
    this.t = 0;
    this.ensurePole(0);
  }
  /** a missão terminou: a guarda fica, um barco vai buscar colonos */
  begin(garrison: Soldier[], ships: Ship[]) {
    this.layout();
    this.ensurePole(Math.max(this.clothK, 0.6));
    this.ensureFire();
    this.stage = 'garrison';
    this.t = 0;
    this.ship = ships[0] ?? null;
    this.escort = ships[1] ?? null;
    this.spawnGuards(garrison);
    // o barco dos arqueiros volta para o Porto e sai de cena
    if (this.escort) {
      const port = this.g.kc.buildings.port;
      const q = this.g.naval.nav.nearestOk(port.pierEnd().x, port.pierEnd().z, SHIP_SPECS.caravel, 60);
      const e = this.escort;
      for (const a of e.aboard) this.g.units.remove(a.unit as Soldier);
      e.aboard.length = 0;
      if (!q || !e.goTo(q.x, q.y, () => this.dropEscort(), 26)) this.dropEscort();
    }
  }
  private dropEscort() {
    if (this.escort) this.g.naval.remove(this.escort);
    this.escort = null;
  }

  // ================================================================== quadro
  update(dt: number) {
    if (this.stage === 'none') return;
    const C = ARVEN.colony;
    this.clock += dt;
    this.cloth?.update(this.clock);
    this.t += dt;
    switch (this.stage) {
      case 'banner':
        this.ensurePole(Math.min(1, this.t / 7));
        break;
      case 'garrison':
        if (this.clothK < 1) this.ensurePole(Math.min(1, this.clothK + dt / 7));
        if (this.t > 6) this.ensureTents();
        if (this.t > C.garrison) this.startVoyage();
        break;
      case 'voyage':
        this.updateVoyage(dt);
        break;
      case 'unload':
        this.op?.update(dt);
        this.updateHaul();
        break;
      case 'depot':
        this.ensureDepot(Math.min(1, this.t / C.depot));
        this.hammerAt(this.depot!);
        if (this.t >= C.depot) this.next('shelters');
        break;
      case 'shelters':
        this.ensureShelters(Math.min(1, this.t / C.shelter));
        this.hammerAt(this.shelters[this.t / C.shelter < 0.5 ? 0 : 1]);
        if (this.t >= C.shelter) this.next('dock');
        break;
      case 'dock':
        this.ensureDock(Math.min(1, this.t / C.dock));
        this.hammerAt(this.dock!, true);
        if (this.t >= C.dock) {
          this.next('done');
          this.settle();
          this.a.toast('Colônia da Enseada: depósito, abrigos e doca prontos', 'banner');
        }
        break;
      default:
        break;
    }
  }
  private next(s: ColonyStage) {
    this.stage = s;
    this.t = 0;
    for (const w of this.workers) {
      w.action = null;
      w.avatar.equip('main', null, 'rightFist');
    }
  }

  private startVoyage() {
    this.stage = 'voyage';
    this.t = 0;
    this.leg = 'out';
    this.legT = 0;
    if (!this.ship) this.anchorShip();
    const s = this.ship!;
    for (const a of s.aboard) this.g.units.remove(a.unit as Soldier);
    s.aboard.length = 0;
    const port = this.g.kc.buildings.port;
    const q = this.g.naval.nav.nearestOk(port.pierEnd().x, port.pierEnd().z, SHIP_SPECS.caravel, 60);
    if (!q || !s.goTo(q.x, q.y, () => this.toLoad(), 22)) this.toLoad();
  }
  private toLoad() {
    if (this.leg !== 'out') return;
    this.leg = 'load';
    this.legT = 0;
  }
  private updateVoyage(dt: number) {
    const C = ARVEN.colony, s = this.ship!;
    this.legT += dt;
    if (this.leg === 'out' && this.legT > C.voyageMax * 0.5) this.toLoad();
    if (this.leg === 'load' && this.legT > 10) {
      // colonos e mantimentos a bordo
      this.leg = 'back';
      this.legT = 0;
      s.root.updateMatrixWorld(true);
      const slots = s.model.slots.map((sl, i) => ({ sl, i })).filter((o) => o.sl.kind === 'troop');
      for (let i = 0; i < C.workers; i++) {
        const slot = slots[i % slots.length];
        const w = this.mkWorker(i, s.x, s.z);
        w.carrier = { obj: s.root, local: slot.sl.pos.clone(), yaw: slot.sl.yaw };
        s.aboard.push({ unit: w, slot: slot.i });
      }
      this.leg = 'land';
      this.op = new LandingOp(s, this.cove.site, this.g.naval, this.g.naval.mats.wood, () => {});
      this.op.keepPlank = true;
    }
    if (this.leg === 'land') {
      this.op!.update(dt);
      const ashore = this.workers.filter((w) => !w.carrier && !w.transfer).length;
      if (ashore >= this.workers.length || this.legT > C.voyageMax) {
        // quem não desceu a tempo é posto na praia
        for (const w of this.workers) {
          if (!w.carrier && !w.transfer) continue;
          w.carrier = null;
          w.transfer = null;
          const p = this.at(0.2, 8);
          const f = this.g.nav.nearestFree(p.x, p.z, 8);
          w.place(f?.x ?? p.x, f?.y ?? p.z, 0);
        }
        s.aboard.length = 0;
        this.stage = 'unload';
        this.t = 0;
        this.hauled = 0;
        this.a.toast('Um navio chegou à enseada com colonos e mantimentos', 'banner');
      }
    }
  }

  /** descarga: cada colono busca um volume na praia e leva até a pilha do acampamento */
  private updateHaul() {
    const C = ARVEN.colony;
    const b = this.cove.site.beach;
    const pile = this.pilePos();
    const total = C.trips * this.workers.length;
    for (const w of this.workers) {
      if (w.moving || w.action || w.transfer || w.carrier) continue;
      const st = w as unknown as { haul?: 'toBeach' | 'toPile' };
      const loaded = !!w.avatar.getSlot('carry');
      if (loaded) {
        // chegou à pilha: larga o volume
        if (Math.hypot(w.pos.x - pile.x, w.pos.z - pile.z) < 3.4) {
          w.avatar.equip('carry', null, 'basket');
          this.hauled++;
          this.setPile((this.hauled / total) * 10);
          st.haul = 'toBeach';
        } else w.moveTo(pile.x + 1.6, pile.z + 1.6, undefined, { clip: 'carryBasket', speed: BALANCE.carrySpeed });
        continue;
      }
      if (this.hauled >= total) continue;
      if (Math.hypot(w.pos.x - b.x, w.pos.z - b.y) < 9) {
        w.playAction('pickup', () => {
          // volume nas mãos: a ação termina e o colono segue para a pilha
          w.avatar.equip('carry', 'basket', 'basket');
          w.action = null;
        });
      } else {
        const f = this.g.nav.nearestFree(b.x + (this.pilePos().x - b.x) * 0.12, b.y + (this.pilePos().z - b.y) * 0.12, 8);
        if (!f || !w.moveTo(f.x, f.y, undefined, { clip: 'walk', speed: BALANCE.walkSpeed })) {
          // sem caminho: conta a viagem para a obra não travar
          this.hauled++;
          this.setPile((this.hauled / total) * 10);
        }
      }
    }
    if (this.hauled >= total || this.t > total * C.haul * 2) {
      this.setPile(10);
      for (const w of this.workers) w.avatar.equip('carry', null, 'basket');
      this.next('depot');
    }
  }

  /** colonos em volta da obra, martelando */
  private hammerAt(p: Prop, shore = false) {
    this.workers.forEach((w, i) => {
      if (w.moving || w.transfer || w.carrier) return;
      const a = p.yaw + (shore ? Math.PI : 0) + (i - (this.workers.length - 1) / 2) * (shore ? 0.5 : 0.9);
      const r = shore ? 2.2 : 4.6;
      const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (Math.hypot(w.pos.x - x, w.pos.z - z) > 2.2) {
        const f = this.g.nav.nearestFree(x, z, 6);
        w.action = null;
        if (f) w.moveTo(f.x, f.y, undefined, { clip: 'walk', speed: BALANCE.walkSpeed });
        return;
      }
      if (w.action) return;
      w.avatar.equip('main', 'hammer', 'rightFist');
      w.faceTo(Math.atan2(p.x - w.pos.x, p.z - w.pos.z), () => w.playAction('hammer', undefined, 0.3));
    });
  }
  /** colônia pronta: os colonos ficam pelos seus postos */
  private settle() {
    const spots = [this.depot, this.shelters[0], this.shelters[1], this.dock];
    this.workers.forEach((w, i) => {
      const p = spots[i % spots.length];
      if (!p) return;
      const d = i % spots.length === 3 ? p.world(0, 0, -2.5) : p.world(1.4, 0, 4.2);
      const f = this.g.nav.nearestFree(d.x, d.z, 8);
      w.action = null;
      w.avatar.equip('main', null, 'rightFist');
      if (f) w.moveTo(f.x, f.y, undefined, { clip: 'walk', speed: BALANCE.walkSpeed });
    });
  }

  // ================================================================== salvamento
  serialize() {
    return { stage: this.stage, t: this.t, hauled: this.hauled };
  }
  load(d: ReturnType<Colony['serialize']> | undefined) {
    if (!d || d.stage === 'none') return;
    this.layout();
    // a viagem do navio e a descarga recomeçam do início do estágio
    this.stage = d.stage === 'banner' ? 'garrison' : d.stage;
    this.t = d.stage === 'voyage' || d.stage === 'unload' || d.stage === 'banner' ? 0 : d.t;
    this.hauled = 0;
    this.ensurePole(1);
    this.ensureFire();
    if (this.stage !== 'garrison' || this.t > 6) this.ensureTents();
    this.spawnGuards([]);
    if (this.stage === 'garrison') {
      this.anchorShip();
      return;
    }
    this.anchorShip();
    if (this.stage === 'voyage') {
      this.t = 0;
      this.stage = 'garrison';
      this.t = ARVEN.colony.garrison;
      return;
    }
    this.spawnWorkersAshore();
    if (this.reached('depot')) this.setPile(10);
    if (this.reached('depot')) this.ensureDepot(this.stage === 'depot' ? this.t / ARVEN.colony.depot : 1);
    if (this.reached('shelters')) this.ensureShelters(this.stage === 'shelters' ? this.t / ARVEN.colony.shelter : 1);
    if (this.reached('dock')) this.ensureDock(this.stage === 'dock' ? this.t / ARVEN.colony.dock : 1);
    if (this.stage === 'done') this.settle();
  }
}
