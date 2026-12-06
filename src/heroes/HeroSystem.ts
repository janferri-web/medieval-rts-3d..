import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Champion, Foe, HeroOrder } from './Champion';
import { Champions, ChampionDef } from './ChampionDef';
import { HERO } from './HeroConfig';
import { KaelKit, HeroCtx } from './KaelKit';
import { HeroCamera } from './HeroCamera';
import { HeroHud } from './HeroHud';
import { HeroFX } from './HeroFX';
import { Diplomacy } from '../combat/Factions';
import type { Soldier } from '../units/Soldier';
import { actBtn, chip, el, icon } from '../ui/KingdomUI';
import { TRIBE } from '../world/MapConfig';

Champions.register({
  id: 'kael',
  name: 'Kael',
  title: 'Mestre da Tempestade',
  variant: 'kael',
  sword: 'kaelSword',
  clips: 'kl',
  stats: HERO.kael,
  color: '#7fb0ff',
  kit: (c) => new KaelKit(c),
});

const PORTRAIT = (id: string) => `${import.meta.env.BASE_URL}ui/portraits/${id}.webp`;
const _v = new THREE.Vector3();
const _f = new THREE.Vector2();

/** ordem pendente que espera um toque no mapa (modo estratégico) */
type Pending = 'patrol' | 'attack' | 'hold' | 'defend' | 'ult' | null;

/**
 * Sistema de heróis: cria e guarda os campeões liberados, alterna entre o modo estratégico e o
 * modo guerreiro (câmera em 3ª pessoa + controles de toque), entrega a entrada do jogador ao
 * campeão, abre o painel de ordens no modo estratégico, mantém o salvamento e a arena de testes.
 * A simulação continua igual nos dois modos — só a câmera e a interface mudam.
 */
export class HeroSystem {
  readonly champions: Champion[] = [];
  /** campeão sob controle direto (modo guerreiro) */
  active: Champion | null = null;
  /** campeão escolhido para o botão de alternância */
  current: Champion | null = null;
  readonly cam: HeroCamera;
  readonly hud: HeroHud;
  readonly fx: HeroFX;
  private pending: Pending = null;
  /** câmera usada para desenhar neste quadro */
  activeCam: THREE.PerspectiveCamera | null = null;
  /** modo guerreiro (inclui as transições) */
  inHero = false;
  private keys = new Set<string>();
  private aimPoint = new THREE.Vector3();
  private aimStart = new THREE.Vector3();
  private arena: Soldier[] = [];
  private panelT = 0;

  constructor(private g: Game) {
    this.fx = new HeroFX(g.storm.fx, g.naval.fx, g.naval.decals, g.sfx);
    g.scene.add(this.fx.group);
    HeroCtx.fx = this.fx;
    HeroCtx.storm = g.storm.fx;
    HeroCtx.sfx = g.sfx;
    HeroCtx.heightAt = (x, z) => g.world.heightAt(x, z);
    HeroCtx.shake = (k) => this.inHero && this.cam.shake(k);
    const cv = g.renderer.domElement;
    const aspect = cv.clientWidth / Math.max(1, cv.clientHeight);
    this.cam = new HeroCamera(aspect, (x, z) => g.world.heightAt(x, z));
    this.cam.onDone = (dir) => {
      if (dir === -1) {
        this.inHero = false;
        this.activeCam = null;
        g.input.enabled = true;
      }
    };
    this.hud = new HeroHud(PORTRAIT('kael'));
    this.wireHud();
    window.addEventListener('keydown', (e) => {
      if (!this.inHero) return;
      const k = e.key.toLowerCase();
      if (this.keys.has(k)) return;
      this.keys.add(k);
      const c = this.active;
      if (!c) return;
      if (this.onKey?.(k)) return;
      if (k === 'j' || k === 'enter') c.attack();
      if (k === ' ') this.dodge();
      if (k === '1') this.ability('blade');
      if (k === '2') this.ability('dash');
      if (k === '3') this.quickUlt();
      if (k === 'escape' || k === 'tab') {
        e.preventDefault();
        this.toggle();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  // ================================================================== liberação e criação
  get kael() {
    return this.champions.find((c) => c.def.id === 'kael') ?? null;
  }
  /** Kael passa a servir ao reino: sai da aldeia de Tharok e caminha até o Salão Real */
  unlock(id = 'kael', at?: THREE.Vector3) {
    if (this.champions.some((c) => c.def.id === id)) return this.champions.find((c) => c.def.id === id)!;
    const def = Champions.get(id);
    const g = this.g;
    const door = at ?? g.storm.tribe.village.hall.points.door;
    const c = this.spawn(def, door.x, door.z);
    c.command({ kind: 'home' });
    this.current = c;
    this.hud.setAvailable(true);
    // lâmina, rastros e efeitos do campeão novo: compila já, não no primeiro golpe
    if (g.ready) g.prewarm();
    return c;
  }
  private spawn(def: ChampionDef, x: number, z: number) {
    const g = this.g;
    const av = g.units.avatarFor(def.variant, true);
    const c = def.create ? def.create(def, av, g.nav, g.world) : new Champion(def, av, g.nav, g.world);
    c.name = def.name;
    c.faction = 'kingdom';
    c.combat = g.combat;
    const f = g.nav.nearestFree(x, z, 10);
    c.place(f?.x ?? x, f?.y ?? z, 0);
    c.home = () => this.homePoint();
    c.foes = (r) => this.foes(c, r);
    c.onDown = () => {
      g.kc.toasts.say(`${def.name} caiu em combate — vai recuperar-se no Salão Real`, 'hero');
      if (this.active === c) this.leave();
    };
    c.onRecovered = () => g.kc.toasts.say(`${def.name} está recuperado`, 'hero');
    g.units.adopt(c);
    this.champions.push(c);
    return c;
  }
  /** porta do Salão Real (ou o Porto, antes do Salão) */
  homePoint() {
    const b = this.g.kc.buildings;
    const h = b.hall;
    const p = h ? h.point('door') : b.port.point('door');
    return p;
  }
  /** inimigos do campeão (unidades hostis e criaturas) num raio */
  private foes(c: Champion, r: number): Foe[] {
    const out: Foe[] = [];
    for (const u of this.g.units.units) {
      if (u.dead || u === c || !Diplomacy.hostile(u.faction, c.faction) || u.avatar.root.userData.hidden || u.carrier) continue;
      if (u.kind === 'worker' && u.faction !== 'invaders') continue;
      if (!u.alive) continue;
      if (Math.abs(u.pos.x - c.pos.x) > r || Math.abs(u.pos.z - c.pos.z) > r) continue;
      if (Math.hypot(u.pos.x - c.pos.x, u.pos.z - c.pos.z) <= r) out.push(u as unknown as Foe);
    }
    for (const w of this.g.combat.creatures()) {
      if (!w.alive || !Diplomacy.hostile(w.faction, c.faction)) continue;
      if (Math.hypot(w.pos.x - c.pos.x, w.pos.z - c.pos.z) <= r) out.push(w as Foe);
    }
    return out;
  }

  // ================================================================== modos
  /** alterna estratégico ↔ guerreiro */
  /** modo Guerreiro (Arven): a terceira pessoa é permanente — sem alternância nem painel de ordens */
  locked = false;
  /** teclas extras do modo guerreiro (troca de arma, ação, mapa...) */
  onKey?: (k: string) => boolean;
  toggle() {
    if (this.locked) return;
    if (this.inHero && this.cam.dir === 1) this.leave();
    else this.enter();
  }
  enter(c = this.current) {
    const g = this.g;
    if (!c) return;
    if (c.incapacitated) {
      g.kc.toasts.say(`${c.name} está se recuperando (${Math.ceil(c.recoverT || HERO.kael.recoverTime)} s)`, 'hero');
      return;
    }
    if (this.inHero && this.cam.dir === 1) return;
    g.kc.clearSel();
    g.kc.army.select([]);
    g.kc.panel.close();
    this.pending = null;
    this.active = c;
    c.controlled = true;
    c.stop();
    c.target = null;
    c.ultOrder = null;
    c.vel.set(0, 0);
    // de volta durante a transição de saída: retoma da pose atual
    if (this.inHero) this.cam.enter(this.cam.camera, c.pos, c.yaw);
    else this.cam.enter(g.rts.camera, c.pos, c.yaw);
    this.inHero = true;
    g.input.enabled = false;
    document.body.classList.add('hero-mode');
    this.hud.show(true);
  }
  /** entra direto em terceira pessoa, sem a transição da câmera estratégica (início como Guerreiro) */
  enterNow(c: Champion) {
    this.current = c;
    this.enter(c);
    this.cam.snap(c.pos, c.yaw);
  }
  leave() {
    const c = this.active;
    if (!this.inHero || this.locked) return;
    if (c) {
      c.controlled = false;
      c.input.mx = c.input.mz = 0;
      c.input.block = false;
      c.setBlock(false);
      // retoma a IA na posição em que está
      if (!c.incapacitated) c.command({ kind: 'defend', at: c.pos.clone() });
    }
    this.active = null;
    this.fx.hideAim();
    this.hud.show(false);
    document.body.classList.remove('hero-mode');
    this.cam.leave();
  }

  // ================================================================== interface do modo guerreiro
  private wireHud() {
    const h = this.hud;
    h.onToggle = () => this.toggle();
    h.onAttack = () => this.active?.attack();
    h.onDodge = () => this.dodge();
    h.onAbility = (id) => this.ability(id);
    h.onOrbit = (dx, dy) => this.cam.orbit(dx, dy);
    h.onZoom = (k) => this.cam.zoomBy(k);
    h.onAimStart = () => {
      const c = this.active;
      if (!c) return;
      if (!c.kit.canUse('ultimate')) {
        const a = c.kit.abilities.find((x) => x.id === 'ultimate')!;
        h.flash(a.cd > 0 ? `Fúria Celestial em recarga (${Math.ceil(a.cd)} s)` : c.energy < a.energy ? `Energia insuficiente (${a.energy})` : 'Indisponível agora');
        h.aiming = null;
        return;
      }
      this.aimStart.copy(this.autoAim(c));
      this.aimPoint.copy(this.aimStart);
    };
    h.onAimEnd = (ok) => {
      const c = this.active;
      this.fx.hideAim();
      if (!c || !ok) return;
      if (!c.kit.use('ultimate', { x: this.aimPoint.x, z: this.aimPoint.z })) h.flash('Fora de alcance');
    };
  }
  private dodge() {
    const c = this.active;
    if (!c) return;
    if (!c.dodge(c.input.mx, c.input.mz)) this.hud.flash('Sem fôlego');
  }
  /** habilidade pedida durante um golpe/esquiva: guardada por um instante e usada assim que possível */
  private queued: { id: 'blade' | 'dash' | 'ultimate'; t: number } | null = null;
  private ability(id: 'blade' | 'dash' | 'ultimate') {
    const c = this.active;
    if (!c) return;
    if (!c.kit.use(id)) {
      const a0 = c.kit.abilities.find((x) => x.id === id)!;
      if (id !== 'ultimate' && a0.cd <= 0 && c.energy >= a0.energy && (c.mode === 'attack' || c.mode === 'dodge' || c.kit.busy)) {
        this.queued = { id, t: 0.9 };
        return;
      }
      const a = c.kit.abilities.find((x) => x.id === id)!;
      this.hud.flash(a.cd > 0 ? `${a.name}: recarga ${Math.ceil(a.cd)} s` : c.energy < a.energy ? `Energia insuficiente (${a.energy})` : `${a.name} indisponível agora`);
    }
  }
  /** teclado: suprema no alvo automático */
  private quickUlt() {
    const c = this.active;
    if (!c) return;
    const p = this.autoAim(c);
    if (c.kit.use('ultimate', { x: p.x, z: p.z })) return;
    const a = c.kit.abilities.find((x) => x.id === 'ultimate')!;
    if (a.cd <= 0 && c.energy >= a.energy && (c.mode === 'attack' || c.mode === 'dodge' || c.kit.busy)) this.queued = { id: 'ultimate', t: 1.2 };
    else this.ability('ultimate');
  }
  /** ponto inicial da mira: o maior grupo de inimigos ao alcance, ou à frente da câmera */
  private autoAim(c: Champion) {
    const U = HERO.ultimate;
    let best: THREE.Vector3 | null = null, bn = 0;
    const foes = c.foes(U.range);
    for (const f of foes) {
      const n = foes.filter((o) => Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z) < U.radius).length;
      if (n > bn) {
        bn = n;
        best = f.pos;
      }
    }
    if (best) return _v.set(best.x, 0, best.z).clone();
    this.cam.forward(_f);
    return new THREE.Vector3(c.pos.x + _f.x * 12, 0, c.pos.z + _f.y * 12);
  }

  /** por quadro, antes da simulação: entrada do jogador → campeão; mira da suprema */
  input(dt: number) {
    const c = this.active;
    if (!c || !this.inHero) return;
    const f = this.cam.forward(_f);
    const rx = -f.y, rz = f.x;
    let jx = this.hud.joy.x, jy = this.hud.joy.y;
    // teclado (PC): WASD corre, com Shift anda
    const k = this.keys;
    const kx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const ky = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    if (kx || ky) {
      const l = Math.hypot(kx, ky) / (k.has('shift') ? 0.5 : 1);
      jx = kx / l;
      jy = ky / l;
    }
    c.input.mx = f.x * jy + rx * jx;
    c.input.mz = f.y * jy + rz * jx;
    c.input.block = this.hud.blockHeld || k.has('k');
    // mira da suprema: o arrasto move a área pelo chão (relativo à câmera), limitada ao alcance
    const a = this.hud.aiming;
    if (a) {
      const s = 0.085;
      const p = this.aimPoint.set(this.aimStart.x + (rx * a.dx - f.x * a.dy) * s, 0, this.aimStart.z + (rz * a.dx - f.y * a.dy) * s);
      const R = HERO.ultimate.range;
      const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      if (d > R) {
        p.x = c.pos.x + ((p.x - c.pos.x) / d) * R;
        p.z = c.pos.z + ((p.z - c.pos.z) / d) * R;
      }
      this.fx.showAim(p.x, p.z, HERO.ultimate.radius, !a.over, (x, z) => this.g.world.heightAt(x, z));
    }
    if (this.queued) {
      this.queued.t -= dt;
      const q = this.queued;
      let ok = false;
      if (q.id === 'ultimate') {
        const p = this.autoAim(c);
        ok = c.kit.use('ultimate', { x: p.x, z: p.z });
      } else ok = c.kit.use(q.id);
      if (ok || q.t <= 0) this.queued = null;
    }
  }

  /** câmera do quadro (null = estratégica) */
  camera(dt: number): THREE.PerspectiveCamera | null {
    if (!this.inHero) return null;
    const c = this.active ?? this.current;
    if (!c) return null;
    this.activeCam = this.cam.update(dt, c.pos, c.yaw, c.speed, this.g.rts.camera);
    return this.activeCam;
  }
  /** a câmera estratégica fica congelada enquanto o modo guerreiro (ou a transição) está ativo */
  get freezeRts() {
    return this.inHero;
  }
  /** foco da luz/sombra e do som no modo guerreiro */
  get focus(): THREE.Vector3 | null {
    if (!this.inHero || this.cam.dir === -1) return null;
    return (this.active ?? this.current)?.pos ?? null;
  }

  /** depois da simulação: efeitos do clima, interface, painel de ordens */
  frame(dt: number) {
    const g = this.g;
    this.fx.apply(dt, g.lighting, g.scene.fog as THREE.Fog, g.scene, g.camera.position);
    this.updateArena(dt);
    const c = this.current;
    if (c) this.hud.update(c);
    this.panelT -= dt;
    if (this.panelT <= 0 && g.kc.panel.key === 'hero' && !g.kc.panel.el.hidden) {
      this.panelT = 0.5;
      g.kc.panel.refresh();
      if (c) g.kc.panel.setSub(c.stateLabel);
    }
  }

  // ================================================================== modo estratégico: ordens
  /** toque no mapa: ordens pendentes e toque no herói. true = tratado */
  tap(ndc: THREE.Vector2): boolean {
    const g = this.g;
    if (this.inHero || this.locked) return true;
    const c = this.current;
    if (!c) return false;
    if (this.pending) {
      const p = g.groundPick(ndc);
      const kind = this.pending;
      this.pending = null;
      if (!p) return true;
      if (kind === 'ult') {
        if (c.energy < HERO.ultimate.energy) g.kc.toasts.say('Energia insuficiente para a Fúria Celestial', 'hUlt');
        else {
          c.ultOrder = p.clone();
          g.kc.toasts.say('Fúria Celestial autorizada', 'hUlt');
        }
      } else if (kind === 'patrol') c.command({ kind: 'patrol', a: c.pos.clone(), b: p.clone(), leg: 1 });
      else if (kind === 'hold') c.command({ kind: 'hold', at: p.clone() });
      else if (kind === 'defend') c.command({ kind: 'defend', at: p.clone() });
      else {
        // atacar: inimigo sob o toque (ou o mais próximo do ponto)
        let t: Foe | null = null, bd = 4;
        for (const f of c.foes(400)) {
          const d = Math.hypot(f.pos.x - p.x, f.pos.z - p.z);
          if (d < bd) {
            bd = d;
            t = f;
          }
        }
        c.command({ kind: 'attack', at: p.clone(), target: t });
      }
      this.fx.hideAim();
      this.openPanel();
      return true;
    }
    const u = g.units.pick(ndc, g.rts.camera, g.rts.camera.aspect);
    if (u && u === c) {
      this.openPanel();
      return true;
    }
    return false;
  }

  /** painel compacto do herói (ordens, atributos, habilidades) */
  openPanel() {
    const c = this.current;
    if (!c) return;
    const g = this.g;
    g.kc.clearSel();
    g.units.select(c);
    g.kc.panel.open('hero', c.name, PORTRAIT(c.def.id), 2, 3, c.stateLabel, (b) => this.renderPanel(b));
    g.kc.panel.onClose = () => {
      this.pending = null;
      g.units.select(null);
    };
  }
  private renderPanel(b: HTMLElement) {
    const c = this.current!;
    const g = this.g;
    const stats = el('div', 'mpchips');
    stats.innerHTML =
      chip(icon('health'), `${Math.ceil(c.hp)}`, 'Vitalidade', c.hp / c.maxHp) +
      chip(icon('bolt'), `${Math.ceil(c.energy)}`, 'Energia', c.energy / c.maxEnergy) +
      chip(icon('hDodge'), `${Math.ceil(c.stamina)}`, 'Resistência', c.stamina / c.maxStamina) +
      // inventário: couro dos lobos da floresta
      chip(icon('leather'), `${c.inventory.count('leather')}`, 'Couro de lobo');
    b.appendChild(stats);
    const down = c.incapacitated;
    b.appendChild(actBtn(icon('sword'), 'Assumir o controle', '3ª pessoa', () => this.enter(c), down));
    const ord = (ic: Parameters<typeof icon>[0], label: string, sub: string, fn: () => void, on = false) => {
      const e = actBtn(icon(ic), label, sub, fn, down);
      if (on) e.classList.add('on');
      b.appendChild(e);
    };
    const k = c.order.kind;
    const ask = (p: Pending, msg: string) => {
      this.pending = p;
      g.kc.toasts.say(msg, 'hero');
    };
    ord('defend', 'Defender a aldeia', 'Salão Real', () => c.command({ kind: 'defend', at: this.homePoint().clone() }), k === 'defend');
    ord('patrol', 'Patrulhar', 'toque o destino', () => ask('patrol', 'Toque no mapa: fim da patrulha'), k === 'patrol');
    ord('follow', 'Acompanhar esquadrão', 'tropas selecionadas', () => {
      const sq = g.kc.troopsAtHand().length ? g.kc.troopsAtHand() : g.kc.recruit.army().filter((s) => Math.hypot(s.pos.x - c.pos.x, s.pos.z - c.pos.z) < 40);
      if (!sq.length) return g.kc.toasts.say('Nenhuma tropa por perto para acompanhar', 'soldier');
      c.command({ kind: 'follow', squad: sq });
    }, k === 'follow');
    ord('attack', 'Atacar', 'toque o alvo', () => ask('attack', 'Toque no inimigo ou na área a atacar'), k === 'attack');
    ord('hold', 'Manter posição', 'toque o local', () => ask('hold', 'Toque no local a manter'), k === 'hold');
    ord('crown', 'Voltar ao Salão Real', '', () => c.command({ kind: 'home' }), k === 'home');
    const U = HERO.ultimate;
    const ua = c.kit.abilities.find((a) => a.id === 'ultimate')!;
    b.appendChild(
      actBtn(icon('hUlt'), 'Autorizar Fúria Celestial', ua.cd > 0 ? `recarga ${Math.ceil(ua.cd)} s` : `${U.energy} energia · toque a área`, () => ask('ult', 'Toque na área da Fúria Celestial'), down || ua.cd > 0 || c.energy < U.energy),
    );
  }

  // ================================================================== salvamento
  serialize() {
    // Arven é salvo pela aventura (modo Guerreiro)
    return { list: this.champions.filter((c) => c.def.id !== 'arven').map((c) => ({ id: c.def.id, d: c.serializeHero() })) };
  }
  load(d: ReturnType<HeroSystem['serialize']> | undefined) {
    if (!d) return;
    for (const e of d.list) {
      const c = this.unlock(e.id, new THREE.Vector3(e.d.x, 0, e.d.z));
      c.loadHero(e.d);
    }
  }

  // ================================================================== arena de testes (modo ?teste)
  /** libera Kael pelo atalho do arco (rendição + recompensas) e o traz para perto da câmera */
  testUnlock() {
    const g = this.g;
    if (!g.storm.f.rewarded) g.storm.skip('scroll');
    const c = this.kael ?? this.unlock();
    const t = g.rts.target;
    const f = g.nav.nearestFree(t.x, t.z, 20);
    if (f && c.pos.distanceTo(_v.set(f.x, c.pos.y, f.y)) > 30) c.place(f.x, f.y, 0);
    c.command({ kind: 'defend', at: c.pos.clone() });
    return c;
  }
  /** cria inimigos (invasores) diante de Kael: classes e quantidades variadas */
  spawnArena(mix: 'swords' | 'mixed' | 'spears' | 'army' | 'wolves', at?: { x: number; z: number; yaw: number }) {
    const g = this.g;
    const c = at ? this.kael! : this.testUnlock();
    this.clearArena();
    const o = at ?? { x: c.pos.x, z: c.pos.z, yaw: c.yaw };
    const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
    const plan: ('swordsman' | 'spearman' | 'archer')[] =
      mix === 'swords' ? ['swordsman', 'swordsman', 'swordsman', 'swordsman'] : mix === 'spears' ? Array(6).fill('spearman') : mix === 'mixed' ? ['swordsman', 'swordsman', 'swordsman', 'spearman', 'spearman', 'archer', 'archer', 'archer'] : mix === 'army' ? [...Array(10).fill('swordsman'), ...Array(6).fill('spearman'), ...Array(6).fill('archer')] : [];
    plan.forEach((k, i) => {
      const row = Math.floor(i / 6), col = (i % 6) - 2.5;
      const d = (k === 'archer' ? 24 : 15) + row * 2.2;
      let x = o.x + fx * d + fz * col * 1.9, z = o.z + fz * d - fx * col * 1.9;
      const f = g.nav.nearestFree(x, z, 8);
      if (f) (x = f.x), (z = f.y);
      this.pendingSpawns.push({ k, x, z, yaw: Math.atan2(-fx, -fz), i });
    });
    this.flushSpawns();
    if (mix === 'wolves') g.kc.toasts.say('Lobos: use "Ver lobos" no painel do Arco 1 e leve Kael até a alcateia', 'wolf');
    g.kc.toasts.say(`Arena: ${plan.length} inimigos`, 'hero');
  }
  // ------------------------------------------------------------------ arena automática (modo ?teste)
  private auto: { site: THREE.Vector3; yaw: number; wave: number; wait: number; started: boolean } | null = null;
  private static WAVES: ('swords' | 'spears' | 'mixed')[] = ['swords', 'spears', 'mixed'];

  /** campo aberto e plano, longe dos edifícios e das tropas da vila (para a luta não ser decidida por elas) */
  private findArenaSite(): THREE.Vector3 {
    const g = this.g;
    const hall = g.kc.buildings.hall?.pos ?? g.kc.buildings.port.pos;
    const builds = g.kc.buildings.buildings.map((b) => b.pos);
    const troops = g.units.units.filter((u) => !u.dead && u.kind !== 'worker' && (u.faction === 'kingdom' || u.faction === 'barbarians') && !(u as Champion).isChampion).map((u) => u.pos);
    // terreno aberto (sem mata, água ou encosta) num raio de ~15 m
    const open = (x: number, z: number) => {
      for (let j = 0; j < 13; j++) {
        const aa = (j / 12) * Math.PI * 2, rr = j === 0 ? 0 : j % 2 ? 8 : 15;
        const px = x + Math.cos(aa) * rr, pz = z + Math.sin(aa) * rr;
        if (!g.world.isPlayable(px, pz) || g.world.waterDepth(px, pz) > 0 || !g.nav.isFree(px, pz) || g.world.slopeAt(px, pz) > 0.25 || g.world.forest.sample(px, pz) > 0.18) return false;
      }
      return true;
    };
    // afasta-se dos edifícios e das tropas da vila; afrouxa as exigências se não houver lugar
    for (const [bc, tc] of [[70, 60], [50, 45], [38, 35], [28, 25]]) {
      let best: THREE.Vector3 | null = null, bestD = Infinity;
      for (let r = 40; r <= 260; r += 10) {
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          const x = hall.x + Math.cos(a) * r, z = hall.z + Math.sin(a) * r;
          if (builds.some((b) => Math.hypot(b.x - x, b.z - z) < bc) || troops.some((t) => Math.hypot(t.x - x, t.z - z) < tc) || !open(x, z)) continue;
          const d = Math.hypot(x - hall.x, z - hall.z);
          if (d < bestD) (bestD = d), (best = new THREE.Vector3(x, 0, z));
        }
        if (best) return best;
      }
    }
    return new THREE.Vector3(hall.x, 0, hall.z + 40);
  }

  /** modo de teste: Kael já liberado numa arena de treino; os inimigos chegam em ondas ao assumir o controle */
  startArena() {
    const g = this.g;
    const c = this.testUnlock();
    g.storm.tribe.rearm();
    const site = this.findArenaSite();
    // de frente para o norte da arena (os inimigos chegam por ali)
    const yaw = Math.PI;
    c.place(site.x, site.z, yaw);
    c.command({ kind: 'hold', at: site.clone() });
    this.auto = { site, yaw, wave: 0, wait: 0, started: false };
    g.setView(site.x, site.z + 10, 0.12);
    g.kc.toasts.say('Arena de treino: toque no retrato de Kael para lutar — os inimigos chegam em ondas', 'hero');
  }

  /**
   * Inimigos da arena a criar: um por quadro — clonar 6 a 8 soldados (esqueleto, materiais,
   * equipamentos) num único quadro trava o jogo no celular.
   */
  private pendingSpawns: { k: 'swordsman' | 'spearman' | 'archer'; x: number; z: number; yaw: number; i: number }[] = [];
  private flushSpawns() {
    const p = this.pendingSpawns.shift();
    if (!p) return;
    const g = this.g;
    const s = g.units.spawnSoldier(p.k, p.x, p.z, `Invasor ${p.i + 1}`, 'invaders');
    s.combat = g.combat;
    s.ai = true;
    s.place(p.x, p.z, p.yaw);
    this.arena.push(s);
  }

  /** ondas da arena automática (chamado no quadro e na simulação acelerada dos testes) */
  updateArena(dt: number) {
    this.flushSpawns();
    const a = this.auto, c = this.kael;
    if (!a || !c) return;
    if (!a.started) {
      if (!this.inHero) return;
      a.started = true;
      a.wait = 2.5;
    }
    // os inimigos da arena lutam contra Kael e não se dispersam pelo mapa
    let alive = 0;
    for (const s of this.arena) {
      if (s.dead) continue;
      alive++;
      if (c.alive && Math.hypot(s.pos.x - c.pos.x, s.pos.z - c.pos.z) < 45) {
        if (s.target !== c) s.target = c;
      } else {
        if (s.target) s.target = null;
        if (!s.moving && Math.hypot(s.pos.x - a.site.x, s.pos.z - a.site.z) > 14) s.moveTo(a.site.x + (s.id % 5) - 2, a.site.z - 12 + (s.id % 3));
      }
    }
    if (alive > 0 || this.pendingSpawns.length) return;
    if (a.wait <= 0) a.wait = this.arena.length ? 6 : 2.5;
    a.wait -= dt;
    if (a.wait > 0.0001 || c.incapacitated) return;
    a.wait = 0;
    const mix = HeroSystem.WAVES[a.wave % HeroSystem.WAVES.length];
    a.wave++;
    // a onda nasce diante de Kael se ele estiver na arena; senão, no centro dela
    const near = Math.hypot(c.pos.x - a.site.x, c.pos.z - a.site.z) < 45;
    const o = near ? { x: c.pos.x, z: c.pos.z, yaw: c.yaw } : { x: a.site.x, z: a.site.z, yaw: a.yaw };
    this.spawnArena(mix, o);
    this.hud.flash(`Onda ${a.wave}: ${mix === 'swords' ? '4 espadachins' : mix === 'spears' ? '6 lanceiros' : '8 mistos (com arqueiros)'}`);
  }

  clearArena() {
    for (const s of this.arena) this.g.units.remove(s);
    this.arena = [];
    this.pendingSpawns.length = 0;
  }
  /** painel de testes dos heróis (só no modo `?teste`) */
  testPanel() {
    const box = el('div', 'stest closed htest');
    const head = el('button', 'stest-h', `${icon('hero')}<span>Heróis</span>`);
    head.onclick = () => box.classList.toggle('closed');
    box.appendChild(head);
    const list = el('div', 'stest-b');
    const btn = (label: string, fn: () => void) => {
      const b = el('button', 'mini', label);
      b.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      list.appendChild(b);
    };
    btn('Liberar Kael', () => {
      const c = this.testUnlock();
      this.g.setView(c.pos.x, c.pos.z + 8, 0.1);
    });
    btn('Modo guerreiro', () => {
      this.testUnlock();
      this.enter();
    });
    btn('Arena: 4 espadachins', () => this.spawnArena('swords'));
    btn('Arena: 6 lanceiros', () => this.spawnArena('spears'));
    btn('Arena: 8 mistos', () => this.spawnArena('mixed'));
    btn('Arena: 22 (exército)', () => this.spawnArena('army'));
    btn('Limpar arena', () => this.clearArena());
    btn('Repor guerreiros da tribo', () => {
      this.g.storm.tribe.rearm();
      this.g.kc.toasts.say('Tribo: guerreiros repostos (reforços prontos)', 'tribe');
    });
    btn('Energia cheia', () => {
      const c = this.kael;
      if (!c) return;
      c.energy = c.maxEnergy;
      c.stamina = c.maxStamina;
      c.hp = c.maxHp;
      const k = c.kit as KaelKit;
      k.load({ blade: 0, dash: 0, ult: 0 });
    });
    box.appendChild(list);
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(box);
    void TRIBE;
  }

  /** ordem rápida do console (testes) */
  order(o: HeroOrder) {
    this.current?.command(o);
  }
}
