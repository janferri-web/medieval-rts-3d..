import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Champions } from '../heroes/ChampionDef';
import type { Foe } from '../heroes/Champion';
import type { IconName } from '../ui/Icons';
import type { MinimapExtra } from '../ui/Minimap';
import { Arven, ArvenKit } from './Arven';
import { ARVEN } from './ArvenConfig';
import { ArvenHud } from './ArvenHud';
import { VillageAI } from './VillageAI';
import { MissionCove } from './MissionCove';
import { MissionWolf } from './MissionWolf';
import { Colony } from './Colony';
import { Shop } from './Shop';

export type Role = 'king' | 'warrior';

/** ação de proximidade: aparece como botão quando Arven chega perto */
export interface Interaction {
  id: string;
  label: string;
  icon: IconName;
  /** onde fica (null = indisponível agora) */
  pos: () => { x: number; z: number } | null;
  r?: number;
  run: () => void;
}
/** objetivo acompanhado: o mesmo no diário, no minimapa e no mapa grande */
export interface Objective {
  text: string;
  /** instrução curta mostrada ao tocar no marcador do mapa */
  hint: string;
  x: number;
  z: number;
  /** raio da área de busca (m), quando o objetivo é uma região */
  area?: number;
}
export interface Mission {
  id: string;
  title: string;
  brief: string;
  state: 'locked' | 'available' | 'active' | 'done';
  steps(): { text: string; done: boolean; now?: boolean }[];
  objective(): Objective | null;
  /** mostra a mensagem do rei (aceitar e acompanhar) */
  offer(): void;
  update(dt: number): void;
  /** Arven caiu: ponto de retomada desta missão (ou null) */
  onDown(): { x: number; z: number; yaw: number } | null;
  serialize(): unknown;
  load(d: never): void;
}

Champions.register({
  id: 'arven',
  name: 'Arven',
  title: 'Guerreiro do rei',
  variant: 'kael',
  sword: 'sword',
  clips: 'kl',
  stats: ARVEN.stats,
  color: '#c9b27a',
  kit: () => new ArvenKit(),
  create: (def, av, nav, world) => new Arven(def, av, nav, world),
});

const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _f = new THREE.Vector2();
const _ray = new THREE.Raycaster();
const _hits: THREE.Intersection[] = [];

interface AdvSave {
  role: Role;
  time: number;
  tracked: string | null;
  arven: ReturnType<Arven['serializeArven']>;
  steward: ReturnType<VillageAI['serialize']>;
  cove: unknown;
  wolf: unknown;
  colony: unknown;
}

/**
 * Aventura do modo Guerreiro: o papel da partida (rei ou guerreiro), Arven e tudo o que gira em
 * volta dele — terceira pessoa permanente, ações de proximidade, missões do rei, loja do armeiro,
 * Colônia da Enseada, intendente que administra a aldeia, queda e retomada no último ponto seguro,
 * salvamento. No papel de rei nada disto é criado: o jogo é exatamente o de antes.
 */
export class Adventure {
  role: Role = 'king';
  arven: Arven | null = null;
  readonly hud: ArvenHud;
  readonly missions: Mission[] = [];
  tracked: string | null = null;
  readonly interactions: Interaction[] = [];
  steward: VillageAI | null = null;
  cove: MissionCove | null = null;
  wolf: MissionWolf | null = null;
  colony: Colony | null = null;
  shop: Shop | null = null;
  /** tempo de jogo da aventura (s) */
  time = 0;
  /** tela de seleção do personagem (câmera gira em volta de Arven, sem controles) */
  selecting = false;
  /** distância da câmera na seleção (m) */
  selectDist = 3.9;
  private downT = 0;
  private near: Interaction | null = null;
  private offerT = -1;
  /** inimigos por perto (minimapa), atualizado a ~4 Hz */
  private foesNear: { x: number; z: number; boss?: boolean }[] = [];
  private foesT = 0;

  constructor(readonly g: Game) {
    this.hud = new ArvenHud(this);
  }

  get warrior() {
    return this.role === 'warrior';
  }
  /** aviso da aventura (missões, loja, queda): o único tipo que aparece no modo Guerreiro */
  toast(text: string, ic: IconName = 'scroll') {
    this.g.kc.toasts.say(text, ic, true);
  }

  // ================================================================== início
  /**
   * Começa (partida nova) ou retoma (jogo salvo) como Guerreiro. Em partida nova a aldeia inicial
   * é fundada aqui; num jogo salvo os edifícios e trabalhadores já vieram do salvamento.
   */
  beginWarrior(saved?: AdvSave, select = false) {
    if (this.role === 'warrior') return;
    const g = this.g;
    this.role = 'warrior';
    document.body.classList.add('warrior');
    g.kc.toasts.missionOnly = true;
    this.steward = new VillageAI(g);
    if (!saved) this.steward.found();
    else this.steward.load(saved.steward);
    // Arven no Porto, de frente para a aldeia
    const at = saved ? new THREE.Vector3(saved.arven.x, 0, saved.arven.z) : this.portSpot();
    const c = g.heroes.unlock('arven', at) as Arven;
    this.arven = c;
    c.name = 'Arven';
    const hall = g.kc.buildings.hall;
    const face = hall ? Math.atan2(hall.pos.x - c.pos.x, hall.pos.z - c.pos.z) : 0;
    c.place(c.pos.x, c.pos.z, saved ? saved.arven.yaw : face);
    if (saved) c.loadArven(saved.arven);
    c.onDown = () => {
      this.downT = 0;
      this.hud.closePanel();
      this.toast('Arven caiu em combate', 'health');
    };
    c.onRecovered = () => {};
    c.onGear = () => this.hud.setCoins(c.loadout.coins);
    c.inventory.onChange = (id, n) => {
      if (n > 0) g.heroes.hud.pickup(id, n);
    };
    g.naval.onArrowHit = (owner, target, dmg) => {
      if (owner === c) this.cove?.credit(target, dmg);
    };
    c.onHitLanded = (t) => this.cove?.credit(t, 40);
    this.time = saved?.time ?? 0;
    // mundo da aventura
    this.shop = new Shop(this);
    this.colony = new Colony(this);
    this.cove = new MissionCove(this);
    this.wolf = new MissionWolf(this);
    this.missions.push(this.cove, this.wolf);
    this.colony.load((saved?.colony ?? undefined) as never);
    this.cove.load((saved?.cove ?? undefined) as never);
    this.wolf.load((saved?.wolf ?? undefined) as never);
    if (saved) this.tracked = saved.tracked;
    this.wireHud();
    // terceira pessoa permanente
    g.heroes.enterNow(c);
    g.heroes.locked = true;
    g.heroes.hud.setAvailable(false);
    g.heroes.cam.aimCfg = ARVEN.aimCam;
    this.hud.setCoins(c.loadout.coins);
    this.selecting = select;
    document.body.classList.toggle('arven-select', select);
    this.hud.show(!select);
    if (select) g.heroes.cam.yaw = c.yaw + 0.5;
    if (!saved) this.offerT = 5;
    if (g.ready) g.prewarm();
  }

  /** ponto aberto diante do Porto (início e retomada): longe das paredes, para a câmera caber */
  portSpot() {
    const g = this.g, port = g.kc.buildings.port, gate = port.gate;
    const dx = gate.x - port.pos.x, dz = gate.z - port.pos.z, d = Math.hypot(dx, dz) || 1;
    const p = this.findOpen(gate.x + (dx / d) * 9, gate.z + (dz / d) * 9, 3, 24, 0.3);
    return new THREE.Vector3(p.x, 0, p.z);
  }

  /** "Jogar com Arven": sai da seleção e entrega os controles */
  play() {
    if (!this.selecting) return;
    this.selecting = false;
    document.body.classList.remove('arven-select');
    this.hud.show(true);
    const c = this.arven!;
    this.g.heroes.cam.yaw = c.yaw + Math.PI;
  }

  private wireHud() {
    const g = this.g, h = g.heroes.hud, c = this.arven!;
    h.addButton('swap', 'swap', 'ab a1 swap', 'Trocar arma');
    h.addButton('jump', 'hJump', 'mid', 'Pular');
    h.onExtra = (id) => {
      if (id === 'swap') this.swap();
      else if (id === 'jump') this.jump();
    };
    h.onBag = () => this.hud.openInventory();
    g.heroes.onKey = (k) => {
      if (k === 'q') return this.swap(), true;
      if (k === 'f') return this.jump(), true;
      if (k === 'e') return this.interact(), true;
      if (k === 'm') return g.minimap.toggleBig(), true;
      if (k === 'i') return this.hud.openInventory(), true;
      if (k === 'l') return this.hud.openJournal(), true;
      if (k === 'escape' || k === 'tab') return true;
      if (k === 'j' || k === 'enter') return c.attack(), true;
      return false;
    };
  }
  jump() {
    const c = this.arven;
    if (!c || this.selecting) return;
    if (c.carrier || c.transfer) return;
    if (!c.jump() && c.stamina < c.S.staminaCost.jump) this.g.heroes.hud.flash('Sem fôlego');
  }
  swap() {
    const c = this.arven;
    if (!c || this.selecting) return;
    if (c.swap()) this.g.heroes.hud.flash(c.weapon === 'bow' ? 'Arco na mão — mire com a câmera' : 'Espada e escudo');
  }

  // ================================================================== utilidades do mundo
  /** morador com posto fixo (pastora, armeiro, colonos): não entra na conta de trabalhadores nem no salvamento */
  npc(variant: 'worker_m_a' | 'worker_f_a' | 'worker_m_b' | 'worker_f_b', x: number, z: number, yaw: number, name: string, label: string) {
    const g = this.g;
    const f = g.nav.nearestFree(x, z, 6);
    const w = g.units.spawnWorker(variant, f?.x ?? x, f?.y ?? z, null, name);
    g.kc.prepWorker(w);
    w.staff = true;
    const post = new THREE.Vector3(w.pos.x, 0, w.pos.z);
    w.setRole({
      label,
      update: () => {
        if (w.moving || w.action) return;
        if (Math.hypot(w.pos.x - post.x, w.pos.z - post.z) > 2.5) w.moveTo(post.x, post.z, undefined, { clip: 'walk' });
        else w.faceTo(yaw);
      },
      onEvent: () => {},
      dispose: () => {},
    });
    w.place(w.pos.x, w.pos.z, yaw);
    return w;
  }
  /** ponto aberto e plano mais próximo de (x, z): todo o disco de raio `r` livre na navegação */
  findOpen(x: number, z: number, r: number, maxR = 40, slope = 0.22): { x: number; z: number } {
    const g = this.g;
    const ok = (px: number, pz: number) => {
      if (g.world.slopeAt(px, pz) > slope || g.world.waterDepth(px, pz) > 0) return false;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, rr = i % 2 ? r : r * 0.5;
        const qx = px + Math.cos(a) * rr, qz = pz + Math.sin(a) * rr;
        if (!g.nav.isFree(qx, qz) || g.world.waterDepth(qx, qz) > 0) return false;
      }
      return g.nav.isFree(px, pz);
    };
    for (let d = 0; d <= maxR; d += 2)
      for (let i = 0; i < (d ? 16 : 1); i++) {
        const a = (i / 16) * Math.PI * 2;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (ok(px, pz)) return { x: px, z: pz };
      }
    return { x, z };
  }
  /** texturas dos edifícios (para o cenário das missões) */
  get propTex() {
    const t = this.g.tex;
    return { ...t.castle, bark: [t.barkAlbedo, t.barkNormal] } as never;
  }

  // ================================================================== missões
  mission(id: string) {
    return this.missions.find((m) => m.id === id) ?? null;
  }
  track(id: string | null) {
    this.tracked = id;
  }
  /** objetivo acompanhado agora (diário, minimapa e mapa grande leem daqui) */
  objective(): Objective | null {
    const m = this.tracked ? this.mission(this.tracked) : null;
    if (!m || m.state !== 'active') return null;
    return m.objective();
  }
  /** situação da colônia para o diário */
  colonyLine() {
    return this.colony?.line() ?? null;
  }
  /** próxima missão disponível (depois de uma recompensa) */
  nextAvailable() {
    return this.missions.find((m) => m.state === 'available') ?? null;
  }

  // ================================================================== ações de proximidade
  addInteraction(i: Interaction) {
    this.interactions.push(i);
    return i;
  }
  removeInteraction(id: string) {
    const k = this.interactions.findIndex((i) => i.id === id);
    if (k >= 0) this.interactions.splice(k, 1);
  }
  interact() {
    if (this.hud.busy) return;
    this.near?.run();
  }
  private findNear() {
    const c = this.arven!;
    if (!c.alive || c.transfer || this.selecting) return null;
    let best: Interaction | null = null, bd = Infinity;
    for (const i of this.interactions) {
      const p = i.pos();
      if (!p) continue;
      const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      if (d <= (i.r ?? ARVEN.interact) && d < bd) (bd = d), (best = i);
    }
    return best;
  }

  // ================================================================== quadro
  /** antes da simulação: mira do arco e bloqueio dos controles com painéis abertos */
  input(_dt: number) {
    const c = this.arven;
    if (!c || !this.warrior) return;
    const g = this.g, cam = g.heroes.cam;
    const bow = c.weapon === 'bow' && !this.selecting && !c.incapacitated;
    cam.aim = bow;
    // a bordo: a câmera não entra no casco, nos castelos nem nos mastros
    const ship = c.carrier ? (c.carrier.obj as THREE.Object3D) : (c.transfer?.deck ?? null);
    if (ship && cam.limit !== this.deckCam) {
      if (!cam.limit) {
        this.deckShip = ship;
        cam.limit = this.deckCam;
      }
    } else if (!ship && cam.limit === this.deckCam) cam.limit = null;
    if (ship) this.deckShip = ship;
    // a bordo: primeira pessoa com qualquer arma (sai ao desembarcar ou cair)
    cam.fp = !!ship && (!c.transfer || !!c.transfer.deck) && c.alive && !this.hud.busy;
    if (!cam.fpEye) cam.fpEye = (out) => this.eyePoint(out);
    if (bow) {
      cam.forward(_f);
      c.aimYaw = Math.atan2(_f.x, _f.y);
      c.aimAt = this.computeAim(c);
    } else {
      c.aimYaw = null;
      c.aimAt = null;
    }
    if (this.hud.busy || this.selecting) {
      c.input.mx = c.input.mz = 0;
      c.input.block = false;
    }
  }

  private deckShip: THREE.Object3D | null = null;
  /** encurta a órbita até o primeiro sólido do navio entre o olhar e a câmera (velas e cordame não contam) */
  private deckCam = (pos: THREE.Vector3, look: THREE.Vector3) => {
    const s = this.deckShip;
    if (!s) return;
    const d = _p.copy(pos).sub(look);
    const len = d.length();
    if (len < 0.3) return;
    d.divideScalar(len);
    _ray.set(look, d);
    _ray.far = len + 0.3;
    _hits.length = 0;
    _ray.intersectObject(s, true, _hits);
    for (const h of _hits) {
      const m = h.object as THREE.Mesh;
      if (!m.isMesh || !m.visible) continue;
      const g = m.geometry as THREE.BufferGeometry;
      if (g.getAttribute('aSail') || g.getAttribute('aFlag')) continue;
      const mat = m.material as THREE.Material;
      if (mat.transparent) continue;
      const k = Math.max(0.9, h.distance - 0.3);
      if (k < len) pos.copy(look).addScaledVector(d, k);
      return;
    }
  };

  private aimOut = new THREE.Vector3();
  /** ponto de mira: inimigo perto da linha de visada (ajuda discreta), senão o terreno sob a mira */
  private computeAim(c: Arven) {
    const B = ARVEN.bow;
    this.g.heroes.cam.aimRay(_o, _d);
    let best: Foe | null = null, ba = Infinity;
    for (const f of c.foes(B.range)) {
      f.aimPoint(_p);
      const t = _p.clone().sub(_o).dot(_d);
      if (t < 2) continue;
      const off = _p.clone().sub(_o).addScaledVector(_d, -t).length();
      const ang = off / t;
      if ((ang < B.assist || off < 0.8) && ang < ba) (ba = ang), (best = f);
    }
    if (best) {
      best.aimPoint(this.aimOut);
      // antecipa quem está andando (a flecha leva ~1 s a 34 m)
      const u = best as unknown as { yaw?: number; speed?: number };
      if (u.speed && u.yaw !== undefined) {
        const tt = this.aimOut.distanceTo(c.pos) / 34;
        this.aimOut.x += Math.sin(u.yaw) * u.speed * tt;
        this.aimOut.z += Math.cos(u.yaw) * u.speed * tt;
      }
      return this.aimOut;
    }
    const w = this.g.world;
    const start = _p.copy(c.pos).sub(_o).dot(_d) + 1.5;
    for (let t = Math.max(2, start); t < B.range + 12; t += 1.2) {
      const x = _o.x + _d.x * t, y = _o.y + _d.y * t, z = _o.z + _d.z * t;
      if (y <= Math.max(w.heightAt(x, z), 0)) return this.aimOut.set(x, Math.max(w.heightAt(x, z), 0) + 0.2, z);
    }
    const t = B.range;
    return this.aimOut.set(_o.x + _d.x * t, _o.y + _d.y * t, _o.z + _d.z * t);
  }

  /** simulação (também na simulação acelerada dos testes) */
  update(dt: number) {
    if (!this.warrior || !this.arven) return;
    this.time += dt;
    const c = this.arven;
    this.steward?.update(dt);
    this.shop?.update(dt);
    for (const m of this.missions) m.update(dt);
    this.colony?.update(dt);
    if (this.offerT > 0 && !this.selecting) {
      this.offerT -= dt;
      if (this.offerT <= 0 && this.cove?.state === 'available' && !this.hud.busy) this.cove.offer();
      else if (this.offerT <= 0) this.offerT = this.cove?.state === 'available' ? 2 : -1;
    }
    // queda: fica no chão um instante e retoma no último ponto seguro
    if (c.mode === 'down') {
      this.downT += dt;
      if (this.downT > ARVEN.defeat.delay) this.respawn();
    }
  }

  /** retoma depois da queda: ponto da missão em curso ou o Porto */
  respawn() {
    const c = this.arven!;
    let at: { x: number; z: number; yaw: number } | null = null;
    for (const m of this.missions) if (m.state === 'active' && !at) at = m.onDown();
    if (!at) {
      const p = this.portSpot();
      at = { x: p.x, z: p.z, yaw: 0 };
    }
    const f = this.g.nav.nearestFree(at.x, at.z, 12);
    c.revive(f?.x ?? at.x, f?.y ?? at.z, at.yaw);
    c.controlled = true;
    c.setWeapon('sword');
    this.g.heroes.cam.snap(c.pos, c.yaw);
    this.downT = 0;
    this.g.heroes.hud.flash('Arven se recupera e volta à luta');
  }

  /** interface (cada quadro desenhado) */
  /** olhos de Arven (mundo): pouco à frente e acima do osso da cabeça, na direção da mira */
  private eyePoint(out: THREE.Vector3) {
    const c = this.arven!;
    const s = c.avatar.root.scale.y;
    out.setFromMatrixPosition(c.avatar.bone('head').matrixWorld);
    this.g.heroes.cam.forward(_f);
    out.x += _f.x * 0.11 * s;
    out.z += _f.y * 0.11 * s;
    out.y += 0.07 * s;
    return out;
  }
  /** na primeira pessoa a cabeça (cabelo, elmo) some só para a câmera do jogador — sem ver o interior */
  private headHidden = false;
  private hideHead(on: boolean) {
    const c = this.arven;
    if (!c || on === this.headHidden) return;
    this.headHidden = on;
    const h = c.avatar.bone('head');
    h.scale.setScalar(on ? 0.001 : 1);
    h.updateMatrixWorld(true);
  }

  frame(dt: number) {
    if (!this.warrior || !this.arven) return;
    const c = this.arven, g = this.g;
    this.hideHead(g.heroes.cam.fpK > 0.35);
    c.fpReady = g.heroes.cam.fpK > 0.35;
    if (this.headHidden) {
      const h = c.avatar.bone('head');
      if (h.scale.x > 0.01) {
        h.scale.setScalar(0.001);
        h.updateMatrixWorld(true);
      }
    }
    if (this.selecting) {
      g.heroes.cam.yaw += dt * 0.22;
      g.heroes.cam.pitch = 0.16;
      g.heroes.cam.dist = this.selectDist;
      return;
    }
    const o = this.objective();
    this.hud.setObjective(o ? o.text : null, o ? Math.hypot(o.x - c.pos.x, o.z - c.pos.z) : null);
    this.near = this.hud.busy ? null : this.findNear();
    this.hud.setAction(this.near);
    const bow = c.weapon === 'bow';
    this.hud.setAim(bow && c.alive, c.shotT <= 0 && c.mode === 'free');
    const hh = g.heroes.hud;
    hh.setButton('attack', bow ? 'gBow' : 'hAttack', bow ? 'Atirar' : 'Atacar');
    document.body.classList.toggle('arven-bow', bow);
    this.foesT -= dt;
    if (this.foesT <= 0) {
      this.foesT = 0.25;
      this.foesNear.length = 0;
      const fighting = c.calmT < 8 || this.cove?.fighting;
      if (fighting) for (const f of c.foes(130)) this.foesNear.push({ x: f.pos.x, z: f.pos.z, boss: (f as unknown as { boss?: boolean }).boss });
    }
  }

  /** marcadores do minimapa e do mapa grande */
  mapExtra(): MinimapExtra | null {
    if (!this.warrior) return null;
    const o = this.objective();
    return {
      objective: o ? { x: o.x, z: o.z, hint: o.hint, area: o.area } : null,
      enemies: this.foesNear,
      places: this.colony?.place() ? [this.colony.place()!] : [],
    };
  }

  // ================================================================== salvamento
  serialize(): AdvSave | { role: 'king' } {
    if (!this.warrior || !this.arven) return { role: 'king' };
    return {
      role: 'warrior',
      time: this.time,
      tracked: this.tracked,
      // dentro da loja, salva-se a porta do lado de fora (ninguém fica preso no interior)
      arven: { ...this.arven.serializeArven(), ...(this.shop?.safePos() ?? {}) },
      steward: this.steward!.serialize(),
      cove: this.cove!.serialize(),
      wolf: this.wolf!.serialize(),
      colony: this.colony!.serialize(),
    };
  }
  load(d: AdvSave | { role: 'king' } | undefined) {
    if (!d || d.role !== 'warrior') return;
    this.beginWarrior(d as AdvSave);
  }
}
