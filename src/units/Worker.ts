import * as THREE from 'three';
import { Unit, angDiff } from './Unit';
import type { Avatar } from './Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import type { WorkContext } from './WorkContext';
import type { TreeRef } from '../vegetation/VegetationSystem';
import type { FallingTree, LogPiece } from '../resources/FallingTree';
import type { Deposit, WorkSlot } from '../resources/Deposits';
import type { ToolKind } from './Equipment';
import { BALANCE } from '../config/balance';
import type { FarmerBehavior } from '../farm/Farmer';
import type { Field } from '../farm/Field';

export type Job = 'wood' | 'gold' | 'iron' | 'clay' | 'aeralite' | 'sulfur' | 'sulfur';
export type WorkerState = 'IDLE' | 'BUSCAR' | 'CAMINHAR' | 'POSICIONAR' | 'EXTRAIR' | 'AGUARDAR_QUEDA' | 'RECOLHER' | 'CARREGAR' | 'TRANSPORTAR' | 'DEPOSITAR' | 'RETORNAR';

const TOOL: Record<Job, { tool: ToolKind; grip: 'twoHandHeadR' | 'twoHandLtoR'; container: ToolKind | null }> = {
  wood: { tool: 'axe', grip: 'twoHandHeadR', container: null },
  gold: { tool: 'pickaxe', grip: 'twoHandHeadR', container: 'basket' },
  iron: { tool: 'pickaxe', grip: 'twoHandHeadR', container: 'basket' },
  clay: { tool: 'shovel', grip: 'twoHandLtoR', container: 'bucket' },
  aeralite: { tool: 'pickaxe', grip: 'twoHandHeadR', container: 'basket' },
  sulfur: { tool: 'pickaxe', grip: 'twoHandHeadR', container: 'basket' },
};

const _v = new THREE.Vector3();

/**
 * Trabalhador com máquina de estados do ciclo completo de extração:
 * IDLE → BUSCAR → CAMINHAR → POSICIONAR → EXTRAIR → RECOLHER → CARREGAR → TRANSPORTAR → DEPOSITAR → RETORNAR.
 * Cada etapa física é visível: ferramenta empunhada, golpes sincronizados, material no chão,
 * recolhimento, transporte e entrega na área de recebimento do castelo.
 */
export class Worker extends Unit {
  state: WorkerState = 'IDLE';
  job: Job | null = null;
  load = 0;
  private hits = 0;
  private wait = 0;
  private tree: TreeRef | null = null;
  private ft: FallingTree | null = null;
  private piece: LogPiece | null = null;
  private deposit: Deposit | null = null;
  private slot: WorkSlot | null = null;
  private container: THREE.Object3D | null = null;
  private containerItems: THREE.Mesh[] = [];
  private groundLumps: THREE.Mesh[] = [];
  private held: THREE.Mesh | null = null;
  private preferredTree: TreeRef | null = null;
  private preferredDeposit: Deposit | null = null;
  trips = 0;
  /** lenhador: árvores a cortar nesta designação (null = contínuo) */
  quota: number | null = null;
  treesDone = 0;
  /** recolher: entrega a carga atual e volta ao armazém */
  recalling = false;
  /** reservado para recrutamento/obra (não está disponível) */
  reserved = false;
  /** ponto de reunião (armazém atual) — injetado pelo jogo */
  home: (() => THREE.Vector3) | null = null;
  /** chamado quando o trabalhador volta a ficar disponível */
  onAvailable: ((w: Worker) => void) | null = null;
  /** fixo de um edifício (estivador do Porto): nunca fica disponível */
  staff = false;

  constructor(avatar: Avatar, nav: NavGrid, world: WorldMap, private ctx: WorkContext) {
    super('worker', avatar, nav, world);
    avatar.onEvent = (n, c) => this.onAnimEvent(n, c);
  }

  /** comportamento agrícola (etapa 4) — quando ativo, o Worker delega a ele */
  farmer: FarmerBehavior | null = null;
  /** outros papéis (pastor) — atualizados pelo jogo */
  role: { update(dt: number): void; onEvent(n: string, c: string): void; dispose(): void; label: string } | null = null;

  private clearFarm() {
    this.farmer?.dispose();
    this.farmer = null;
    this.role?.dispose();
    this.role = null;
  }

  /** Disponível para nova função: sem tarefa, parado no ponto de reunião. */
  get available() {
    return !this.dead && !this.staff && !this.reserved && !this.job && !this.farmer && !this.role && !this.fleeing && !this.recalling && (this.state === 'IDLE' || this.state === 'RETORNAR') && !this.transfer && !this.carrier;
  }
  /** mina/jazida onde está trabalhando (ou para onde foi designado) */
  get mine(): Deposit | null {
    return this.job ? this.deposit ?? this.preferredDeposit ?? null : null;
  }
  /** ocupado com alguma função */
  get busy() {
    return !!(this.job || this.farmer || this.role);
  }

  /**
   * Recolher: se carrega algo, termina a entrega no armazém; depois volta ao ponto de reunião e
   * fica disponível.
   */
  recall() {
    if (this.staff) return;
    if (this.job && this.load > 0 && (this.state === 'TRANSPORTAR' || this.state === 'DEPOSITAR' || this.state === 'CARREGAR' || this.state === 'RECOLHER')) {
      this.recalling = true;
      if (this.state === 'RECOLHER' || this.state === 'CARREGAR') return; // termina de recolher e leva
      return;
    }
    // papéis que levam a carga ao armazém antes de voltar (pastor, adubação)
    const rr = this.role as unknown as { recall?: () => void } | null;
    if (rr?.recall) return rr.recall();
    if (this.farmer && (this.farmer as unknown as { load: number }).load > 0) {
      // o agricultor entrega o que colheu antes de voltar
      (this.farmer as unknown as { recall?: () => void }).recall?.();
    }
    this.goHome();
  }

  /** Volta ao ponto de reunião (Salão Real ou Porto) e fica disponível. */
  goHome() {
    this.clearFarm();
    this.cancelWork();
    this.job = null;
    this.quota = null;
    this.recalling = false;
    this.avatar.equip('main', null, 'rightFist');
    this.avatar.equip('back', null, 'back');
    this.avatar.equip('carry', null, 'basket');
    this.container = null;
    this.load = 0;
    const h = this.home?.();
    this.state = 'RETORNAR';
    this.refreshClips();
    const arrive = () => {
      this.state = 'IDLE';
      this.onAvailable?.(this);
    };
    if (!h) return arrive();
    const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 4;
    const ok = this.moveTo(h.x + Math.cos(a) * r, h.z + Math.sin(a) * r, arrive, { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) arrive();
  }

  /** Define um papel externo (lavoura, pastoreio, obra, logística). */
  /** troca o armazém/contexto de trabalho (campanha: colonos da margem norte entregam no armazém da fronteira) */
  setContext(ctx: WorkContext) {
    this.ctx = ctx;
  }
  get context() {
    return this.ctx;
  }
  setRole(r: Worker['role'] | FarmerBehavior) {
    this.cancelWork();
    this.clearFarm();
    this.job = null;
    this.quota = null;
    if (r && (r as FarmerBehavior).field) this.farmer = r as FarmerBehavior;
    else this.role = r as Worker['role'];
  }

  /** Define a atividade (e opcionalmente o recurso específico). `quota`: árvores a cortar (lenhador). */
  assign(job: Job, target?: { tree?: TreeRef; deposit?: Deposit }, quota: number | null = null) {
    this.clearFarm();
    this.cancelWork();
    this.job = job;
    this.quota = job === 'wood' ? quota : null;
    this.treesDone = 0;
    this.recalling = false;
    this.preferredTree = target?.tree ?? null;
    this.preferredDeposit = target?.deposit ?? null;
    const t = TOOL[job];
    this.avatar.equip('main', null, 'rightFist');
    this.avatar.equip('back', t.tool, 'back');
    if (t.container) {
      this.container = this.avatar.equip('carry', t.container, 'basket');
      this.containerItems = [];
    } else {
      this.avatar.equip('carry', null, 'basket');
      this.container = null;
    }
    this.load = 0;
    this.state = 'BUSCAR';
    this.findWork();
  }

  fleeing = false;
  /** destino da fuga atual */
  fleeDest: THREE.Vector3 | null = null;
  private savedJob: Job | null = null;
  private savedDeposit: Deposit | null = null;
  private savedQuota: number | null = null;
  private savedTrees = 0;
  private savedLoad = 0;
  /** Foge para um refúgio (interrompe o trabalho; a carga é largada). */
  flee(refuge: THREE.Vector3, force = false) {
    if (this.fleeing && !force) return;
    if (!this.fleeing) {
      this.savedJob = this.job;
      this.savedDeposit = this.deposit ?? this.preferredDeposit;
      this.savedQuota = this.quota;
      this.savedTrees = this.treesDone;
      // quem já leva carga foge com ela (nada some) e depois a entrega
      this.savedLoad = this.job && this.load > 0 && (this.state === 'TRANSPORTAR' || this.state === 'DEPOSITAR') ? this.load : 0;
      this.savedFarm = this.farmer ? this.farmer.field : null;
      this.clearFarm();
      this.cancelWork();
      if (!this.savedLoad) {
        this.avatar.equip('carry', null, 'basket');
        this.load = 0;
      }
      this.job = null;
    }
    this.fleeDest = refuge.clone();
    this.fleeing = true;
    this.state = 'CAMINHAR';
    const r = refuge.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 6));
    this.moveTo(r.x, r.z, () => (this.state = 'IDLE'), { clip: 'run', speed: 3.2 });
  }
  /** Retoma a atividade anterior após o perigo. */
  resume() {
    this.fleeing = false;
    if (this.savedJob && !this.dead && this.savedLoad > 0) {
      // retoma a entrega interrompida, mantendo a mina/quota designada
      this.job = this.savedJob;
      this.quota = this.savedQuota;
      this.treesDone = this.savedTrees;
      this.preferredDeposit = this.savedDeposit;
      this.deposit = this.savedDeposit;
      this.load = this.savedLoad;
      this.savedLoad = 0;
      this.recalling = false;
      this.avatar.equip('back', TOOL[this.job].tool, 'back');
      this.refreshClips();
      this.carryToCastle();
    } else if (this.savedJob && !this.dead) {
      const q = this.savedQuota, t = this.savedTrees;
      this.assign(this.savedJob, { deposit: this.savedDeposit ?? undefined }, q);
      this.treesDone = t;
    } else if (this.savedFarm && this.makeFarmerFor && !this.dead) this.setRole(this.makeFarmerFor(this.savedFarm));
  }
  private savedFarm: Field | null = null;
  /** fábrica do comportamento agrícola (injetada pelo jogo) */
  makeFarmerFor: ((field: Field) => FarmerBehavior) | null = null;
  hit(damage: number, from: THREE.Vector3) {
    if (this.dead) return;
    super.hit(damage, from);
    if (this.dead) {
      this.cancelWork();
      this.action = 'death';
      this.avatar.play('swDeath', { fade: 0.15, restart: true });
    }
  }

  /** Comando manual de movimento: interrompe o trabalho. */
  commandMove(x: number, z: number) {
    this.clearFarm();
    this.cancelWork();
    this.job = null;
    this.state = 'CAMINHAR';
    this.moveTo(x, z, () => (this.state = 'IDLE'), { clip: this.carryClip(), speed: BALANCE.walkSpeed });
  }

  private cancelWork() {
    if (this.tree && (!this.ft || this.ft.state === 'standing')) this.ctx.releaseTree(this.tree.resourceId);
    if (this.slot) this.slot.occupant = null;
    this.slot = null;
    this.stop();
    this.action = null;
    this.anchored = false;
    if (this.container && this.container.parent !== this.avatar.root) {
      // recolhe o recipiente deixado no chão
      this.container.removeFromParent();
      this.avatar.attachObject('carry', this.container, 'basket');
    }
    for (const l of this.groundLumps) l.removeFromParent();
    this.groundLumps = [];
    this.held?.removeFromParent();
    this.held = null;
  }

  private carryClip() {
    if (this.avatar.getSlot('carry') && this.job === 'wood') return 'carryLog';
    if (this.container && this.container.parent === this.avatar.root) return 'carryBasket';
    return 'walk';
  }

  private refreshClips() {
    const c = this.carryClip();
    this.moveClip = c;
    this.idleClip = c === 'carryLog' ? 'idleLog' : c === 'carryBasket' ? 'idleBasket' : 'idle';
    this.moveSpeed = c === 'walk' ? BALANCE.walkSpeed : BALANCE.carrySpeed;
  }

  // ------------------------------------------------------------------ fluxo
  private findWork(): void {
    if (!this.job) return;
    this.state = 'BUSCAR';
    this.refreshClips();
    if (this.job === 'wood') return this.findWood();
    return this.findDeposit();
  }

  private goTo(p: THREE.Vector3, then: () => void, retry = 0) {
    this.state = this.load > 0 ? 'TRANSPORTAR' : this.trips > 0 && this.state === 'RETORNAR' ? 'RETORNAR' : 'CAMINHAR';
    this.refreshClips();
    const ok = this.moveTo(p.x, p.z, then, { clip: this.moveClip, speed: this.moveSpeed });
    if (!ok) {
      // sem caminho por muito tempo: desiste da designação e volta ao ponto de reunião (fica disponível)
      if (retry >= 8) {
        if (this.slot) this.slot.occupant = null;
        this.slot = null;
        return this.goHome();
      }
      // tenta de novo mais tarde (caminho bloqueado temporariamente)
      this.state = 'IDLE';
      this.wait = 1.5 + retry;
      this.retry = () => this.goTo(p, then, retry + 1);
    }
  }
  private retry: (() => void) | null = null;

  private findWood(): void {
    if (this.ft && !this.ft.exhausted) {
      if (this.ft.state === 'bucked') return this.goPiece();
      this.state = 'AGUARDAR_QUEDA';
      return;
    }
    if (this.ft?.exhausted && this.tree) {
      this.ctx.releaseTree(this.tree.resourceId);
      this.treesDone++;
    }
    this.ft = null;
    // cota cumprida (ex.: três árvores): entrega o que falta e volta ao ponto de reunião
    if (this.quota !== null && this.treesDone >= this.quota) {
      this.tree = null;
      return this.goHome();
    }
    this.tree = this.preferredTree ?? this.ctx.findTree(this.pos, this.id, this.quota !== null);
    this.preferredTree = null;
    if (!this.tree) {
      // sem árvores próximas disponíveis: encerra a designação
      if (this.quota !== null) return this.goHome();
      this.state = 'IDLE';
      this.wait = 3;
      this.retry = () => this.findWork();
      return;
    }
    const tp = new THREE.Vector3().setFromMatrixPosition(this.tree.matrix);
    const dir = _v.subVectors(this.pos, tp).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    const stand = this.freeAround(tp, dir, this.tree.trunkRadius + 1.0);
    this.goTo(stand, () => {
      this.state = 'POSICIONAR';
      this.anchored = true;
      this.faceTo(Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z), () => this.equipTool(() => this.startChop()));
    });
  }

  /** Ponto livre ao redor de um alvo, começando pela direção preferida. */
  private freeAround(center: THREE.Vector3, dir: THREE.Vector3, dist: number): THREE.Vector3 {
    for (let k = 0; k < 12; k++) {
      const a = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
      const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      const p = center.clone().addScaledVector(d, dist);
      if (this.nav.isFree(p.x, p.z)) return p.setY(this.world.heightAt(p.x, p.z));
    }
    return center.clone().addScaledVector(dir, dist);
  }

  private startChop() {
    this.state = 'EXTRAIR';
    this.hits = 0;
    this.playAction('chop', undefined, 0.3, BALANCE.workSpeed);
  }

  private goPiece(): void {
    const ft = this.ft!;
    this.piece = ft.nextPiece();
    if (!this.piece) {
      this.ft = null;
      return this.findWork();
    }
    const pc = this.piece;
    this.goTo(pc.stand, () => {
      this.state = 'POSICIONAR';
      this.anchored = true;
      this.faceTo(pc.facing, () => (pc.cut ? this.pickPiece() : this.equipTool(() => this.startBuck())));
    });
  }

  private startBuck() {
    this.state = 'EXTRAIR';
    this.hits = 0;
    this.playAction('buck', undefined, 0.3, BALANCE.workSpeed);
  }

  private pickPiece() {
    this.state = 'RECOLHER';
    this.playAction('pickup', () => this.carryToCastle());
  }

  private findDeposit(): void {
    const kind = this.job as 'gold' | 'iron' | 'clay' | 'aeralite' | 'sulfur';
    if (!this.deposit || this.deposit.depleted || !this.slot) {
      if (this.slot) this.slot.occupant = null;
      this.deposit = this.preferredDeposit && !this.preferredDeposit.depleted && this.preferredDeposit.freeSlot() ? this.preferredDeposit : this.ctx.findDeposit(kind, this.pos);
      this.preferredDeposit = null;
      this.slot = this.deposit?.freeSlot() ?? null;
      if (!this.deposit || !this.slot) {
        this.state = 'IDLE';
        this.wait = 4;
        this.retry = () => this.findWork();
        return;
      }
      this.slot.occupant = this.id;
    }
    const slot = this.slot;
    this.goTo(slot.pos, () => {
      this.state = 'POSICIONAR';
      this.anchored = true;
      this.faceTo(slot.facing, () => this.placeContainer());
    });
  }

  private placeContainer() {
    this.state = 'POSICIONAR';
    this.playAction('deposit', () => this.equipTool(() => this.startExtract()));
  }

  private startExtract() {
    this.state = 'EXTRAIR';
    this.hits = 0;
    this.playAction(this.job === 'clay' ? 'dig' : 'mine', undefined, 0.3, BALANCE.workSpeed);
  }

  private startGather(): void {
    this.state = 'RECOLHER';
    if (!this.groundLumps.length) return this.lift();
    this.playAction('gather', undefined, 0.3, BALANCE.workSpeed);
  }

  private lift() {
    this.state = 'CARREGAR';
    this.playAction('pickup', () => this.carryToCastle());
  }

  private carryToCastle() {
    this.state = 'TRANSPORTAR';
    this.action = null;
    this.anchored = false;
    if (this.job === 'wood') {
      const logs = this.avatar.getSlot('carry');
      if (logs) this.avatar.attachObject('carry', logs, 'shoulder');
    }
    const dp = this.job ? this.ctx.castle.dropFor(this.job) : undefined;
    // armazém sem pilha para esta carga (ex.: enxofre no Salão) ou função perdida: não inventa entrega
    if (!dp) return this.goHome();
    this.goTo(dp.stand, () => {
      this.state = 'DEPOSITAR';
      this.anchored = true;
      this.faceTo(dp.facing, () => this.playAction(this.job === 'wood' ? 'depositLog' : 'deposit', () => this.afterDeposit()));
    });
  }

  private afterDeposit() {
    this.trips++;
    if (this.recalling) return this.goHome();
    this.state = 'RETORNAR';
    this.action = null;
    this.anchored = false;
    this.refreshClips();
    this.findWork();
    if ((this.state as WorkerState) === 'CAMINHAR') this.state = 'RETORNAR';
  }

  private equipTool(cb: () => void) {
    if (this.avatar.getSlot('main')) return cb();
    this.playAction('equip', cb, 0.2);
    this.pendingEquip = 'equip';
  }
  private stowTool(cb: () => void) {
    if (!this.avatar.getSlot('main')) return cb();
    this.playAction('equip', cb, 0.2);
    this.pendingEquip = 'stow';
  }
  private pendingEquip: 'equip' | 'stow' | null = null;

  // ------------------------------------------------------------------ eventos sincronizados com a animação
  private worldPoint(lx: number, ly: number, lz: number) {
    return new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(this.pos);
  }

  private onAnimEvent(name: string, clip: string) {
    if (this.farmer) return this.farmer.onEvent(name, clip);
    if (this.role) return this.role.onEvent(name, clip);
    const fx = this.ctx.fx;
    const t = TOOL[this.job ?? 'wood'];
    if (clip === 'equip' && name === 'take') {
      if (this.pendingEquip === 'equip') {
        this.avatar.equip('back', null, 'back');
        this.avatar.equip('main', t.tool, t.grip);
      } else {
        this.avatar.equip('main', null, 'rightFist');
        this.avatar.equip('back', t.tool, 'back');
      }
      this.pendingEquip = null;
      return;
    }
    if (clip === 'chop' && name === 'impact' && this.tree) {
      const ft = (this.ft ??= this.ctx.falling(this.tree));
      if (ft.hit(this.pos)) {
        // árvore caindo: guarda o machado e aguarda
        this.state = 'AGUARDAR_QUEDA';
        this.stowTool(() => {
          this.action = null;
        });
      }
      return;
    }
    if (clip === 'buck' && name === 'impact' && this.piece) {
      const hp = this.piece.center.clone();
      fx.burst('woodChip', hp.clone().setY(hp.y + 0.15), new THREE.Vector3(0, 1, 0), 8, 2.6, 0.9);
      if (++this.hits >= BALANCE.chopsPerCut) {
        this.piece.cut = true;
        this.stowTool(() => this.pickPiece());
      }
      return;
    }
    if (clip === 'pickup' && name === 'grab') {
      if (this.job === 'wood' && this.ft && this.piece) {
        this.load = this.ft.takePiece(this.piece);
        this.avatar.equip('carry', 'logs', 'basket');
      } else if (this.container) {
        this.container.removeFromParent();
        this.avatar.attachObject('carry', this.container, 'basket');
      }
      return;
    }
    if ((clip === 'deposit' || clip === 'depositLog') && name === 'release') {
      if (this.state === 'DEPOSITAR' && this.load > 0) {
        this.ctx.castle.addStock(this.job!, this.load);
        this.ctx.economy.deposit(this.job!, this.load);
        if (this.job === 'wood') this.avatar.equip('carry', null, 'basket');
        for (const m of this.containerItems) m.removeFromParent();
        this.containerItems = [];
        this.load = 0;
        const p = this.ctx.castle.dropFor(this.job!).pile;
        fx.burst('dust', p.clone().setY(p.y + 0.3), new THREE.Vector3(0, 0.3, 0), 3, 0.6, 1);
      } else if (this.state === 'POSICIONAR' && this.container) {
        // deixa o recipiente no chão, à frente
        this.avatar.root.updateMatrixWorld(true);
        const wpos = new THREE.Vector3();
        this.container.getWorldPosition(wpos);
        this.container.removeFromParent();
        this.avatar.equip('carry', null, 'basket');
        this.container.position.set(wpos.x, this.world.heightAt(wpos.x, wpos.z) + (this.job === 'clay' ? 0.26 : 0.24), wpos.z);
        this.container.rotation.set(0, this.yaw, 0);
        this.ctx.group.add(this.container);
      }
      return;
    }
    if (clip === 'mine' && name === 'impact' && this.slot && this.deposit) {
      const hp = this.slot.hit;
      const out = _v.subVectors(this.pos, hp).setY(0).normalize().setY(0.7);
      fx.burst('rock', hp, out, 10, 3.2, 0.8);
      fx.burst('dust', hp, out, 2, 0.6, 1);
      if (this.job === 'gold') fx.burst('goldGlint', hp, out, 5, 2.4, 1);
      // fragmento de minério cai no chão à frente
      const lump = this.ctx.items.lump(this.job as 'gold' | 'iron' | 'aeralite' | 'sulfur', 1.6);
      const lp = this.worldPoint(-0.25 + Math.random() * 0.4, 0, 0.65 + Math.random() * 0.25);
      lump.position.set(lp.x, this.world.heightAt(lp.x, lp.z) + 0.04, lp.z);
      this.ctx.items.group.add(lump);
      this.groundLumps.push(lump);
      if (++this.hits >= BALANCE.minePerLoad) {
        this.load = this.deposit.take(BALANCE.carry[this.job as 'gold' | 'iron' | 'aeralite' | 'sulfur']);
        this.stowTool(() => this.startGather());
      }
      return;
    }
    if (clip === 'dig' && this.slot && this.deposit) {
      const blade = this.worldPoint(-0.05, 0, 0.8);
      blade.y = this.world.heightAt(blade.x, blade.z);
      if (name === 'impact') {
        fx.burst('clay', blade, new THREE.Vector3(0, 1, 0), 6, 1.6, 0.7);
        fx.burst('dust', blade, new THREE.Vector3(0, 0.3, 0), 1, 0.5, 1);
      }
      if (name === 'toss' && this.container) {
        const cp = this.container.position.clone();
        fx.burst('clay', cp.clone().setY(cp.y + 0.35), new THREE.Vector3(0, 0.6, 0), 5, 1.2, 0.6);
        this.addToContainer(this.ctx.items.lump('clay', 2.4));
        if (++this.hits >= BALANCE.digPerLoad) {
          this.load = this.deposit.take(BALANCE.carry.clay);
          this.stowTool(() => this.lift());
        }
      }
      return;
    }
    if (clip === 'gather') {
      if (name === 'grab') {
        const l = this.groundLumps.shift();
        if (l) {
          l.removeFromParent();
          l.position.set(0, 0, 0);
          this.avatar.inst.bones.get('grip_R')!.add(l);
          this.held = l;
        }
      } else if (name === 'drop') {
        if (this.held) {
          this.held.removeFromParent();
          this.addToContainer(this.held);
          this.held = null;
        }
        if (!this.groundLumps.length) this.lift();
      }
    }
  }

  private addToContainer(m: THREE.Mesh) {
    if (!this.container) return;
    const n = this.containerItems.length;
    const a = n * 2.4;
    const r = 0.06 + (n % 3) * 0.04;
    m.position.set(Math.cos(a) * r, -0.16 + Math.floor(n / 4) * 0.045, Math.sin(a) * r);
    this.container.add(m);
    this.containerItems.push(m);
  }

  update(dt: number) {
    if (this.dead) {
      super.update(dt);
      return;
    }
    super.update(dt);
    if (this.farmer) return this.farmer.update(dt);
    if (this.role) return this.role.update(dt);
    if (this.state === 'IDLE' && this.retry) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const r = this.retry;
        this.retry = null;
        r();
      }
    }
    if (this.state === 'AGUARDAR_QUEDA' && this.ft && !this.action) {
      // observa a queda e depois vai cortar o tronco
      if (this.ft.state === 'bucked') this.goPiece();
      else {
        const p = this.ft.position;
        const yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
        if (Math.abs(angDiff(yaw, this.yaw)) > 0.4) this.faceTo(yaw);
      }
    }
  }

  get stateLabel(): string {
    if (this.farmer) return this.farmer.label;
    if (this.role) return this.role.label;
    const L: Record<WorkerState, string> = {
      IDLE: 'Ocioso',
      BUSCAR: 'Buscando recurso',
      CAMINHAR: 'Caminhando',
      POSICIONAR: 'Posicionando-se',
      EXTRAIR: this.job === 'wood' ? 'Cortando madeira' : this.job === 'clay' ? 'Escavando argila' : 'Minerando',
      AGUARDAR_QUEDA: 'Aguardando a queda',
      RECOLHER: 'Recolhendo',
      CARREGAR: 'Levantando a carga',
      TRANSPORTAR: 'Transportando',
      DEPOSITAR: 'Depositando',
      RETORNAR: 'Retornando',
    };
    return L[this.state];
  }
}
