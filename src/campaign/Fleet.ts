import { Diplomacy } from '../combat/Factions';
import { playerShipAI } from './FalconSea';
import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Ship } from '../naval/Ship';
import type { Unit } from '../units/Unit';
import type { Worker } from '../units/Worker';
import { Soldier } from '../units/Soldier';
import { BoatEmbark, Gangplank, LandingOp, embarkViaPlank, plankEnd } from '../naval/Transport';
import { isKitShip, isCcShip } from '../naval/ShipTypes';
import type { Target } from '../combat/Targets';
import { chip, actBtn, el, icon } from '../ui/KingdomUI';
import { BALANCE } from '../config/balance';

/** embarque em curso: o barco encosta na margem mais próxima das unidades e arma a prancha */
interface EmbarkOp {
  ship: Ship;
  units: Unit[];
  slots: number[];
  site: { anchor: THREE.Vector2; beach: THREE.Vector2; facing: number };
  phase: 'aproximando' | 'estabilizando' | 'embarcando';
  side: 1 | -1;
  hold: number;
  t: number;
  plank: Gangplank | null;
  /** naus e galeões: embarque pelo bote a remo (não encostam na praia) */
  boat?: BoatEmbark;
  done: number;
  /** última nova tentativa de rota (s de operação) */
  retry?: number;
  /** novas tentativas de aproximação depois de encostar no raso longe do ancoradouro */
  retries?: number;
  /** já trocou de praia uma vez (barco não alcançava a primeira) */
  resited?: boolean;
  /** op.t quando a prancha foi armada */
  loadT?: number;
}

const _r = new THREE.Ray();
const _m = new THREE.Matrix4();
const _b = new THREE.Box3();
const _p = new THREE.Vector3();

/**
 * Frota do jogador na campanha (barcos do kit, sem canhões). Toque num barco abre o painel
 * compacto: Embarcar (tropas selecionadas ou colonos), Navegar (toque na água) e Desembarcar
 * (toque na margem). O espaço no convés é reservado antes de as unidades saírem de terra; o
 * embarque e o desembarque usam a prancha e os postos reais do convés (`LandingOp`,
 * `embarkViaPlank`). Arqueiros embarcados atiram flechas de fogo. Barco perdido: quem estava a
 * bordo nada até a margem mais próxima (ou se perde, se não houver margem por perto).
 */
export class CampaignFleet {
  /** ação pendente à espera de um toque no mapa */
  pending: { kind: 'sail' | 'land'; ship: Ship } | null = null;
  readonly embarks: EmbarkOp[] = [];
  readonly landings: LandingOp[] = [];
  /** colonos desembarcados fora da aldeia (ficam à espera de obra ou base) */
  readonly colonists = new Set<Worker>();
  /** unidades à espera de embarcar enquanto o barco já recebe outro grupo (entram na próxima leva) */
  private readonly queue = new Map<Ship, Unit[]>();
  private rescued = new Set<Ship>();

  /** anel do barco selecionado, destino e rota restante (na superfície da água) */
  private selRing: THREE.Mesh;
  private destMark: THREE.Mesh;
  private route: THREE.Line;
  private pulse = 0;

  constructor(private g: Game) {
    // com teste de profundidade: o casco cobre o anel (nada desenhado por cima do navio)
    const mat = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
    this.selRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), mat(0x74d86a, 0.7));
    this.destMark = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 32).rotateX(-Math.PI / 2), mat(0x9ee88a, 0.8));
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
    this.route = new THREE.Line(lg, new THREE.LineDashedMaterial({ color: 0x9ee88a, dashSize: 2, gapSize: 1.4, transparent: true, opacity: 0.8 }));
    for (const m of [this.selRing, this.destMark, this.route]) {
      // depois da água (transparente), com teste de profundidade só contra o casco
      m.renderOrder = 50;
      m.visible = false;
      m.frustumCulled = false;
      g.scene.add(m);
    }
  }

  /** barco com o painel aberto = barco selecionado (toque na água navega, na margem desembarca) */
  selected(): Ship | null {
    const k = this.g.kc.panel;
    if (!k.isOpen || !k.key.startsWith('ship:')) return null;
    return this.ships().find((s) => 'ship:' + s.name === k.key) ?? null;
  }

  /** barcos de guerra/transporte do jogador (o cargueiro do comércio fica de fora) */
  ships(): Ship[] {
    const out = this.g.kc.recruit.fleet.filter((s) => s.alive);
    for (const e of this.extra) if (e.alive && !out.includes(e)) out.push(e);
    return out;
  }
  /** painel compacto da frota (Reino do Falcão): ordens para vários navios */
  bar: { tap(ray: THREE.Ray, p: THREE.Vector3 | null): boolean } | null = null;
  /** barcos do reino fora do estaleiro (a capitânia capturada na travessia): mesmos comandos */
  readonly extra: Ship[] = [];
  /** passageiros fora dos postos de tropa (cavalos da capitânia) */
  extraAboard: ((s: Ship) => Unit[]) | null = null;
  /** atracação própria (navios com rampa do kit): ancoradouro, praia e pose */
  landHook: ((s: Ship, p: THREE.Vector3) => { site: { anchor: THREE.Vector2; beach: THREE.Vector2; facing: number }; berth: { x: number; z: number; h: number; side: 1 | -1 } } | null) | null = null;
  /** desembarque criado (o dono dos passageiros extras liga a saída deles) */
  onLanding: ((op: LandingOp) => void) | null = null;
  /** alvo em terra sob o toque (torres da corrente): navio de guerra selecionado bombardeia */
  pickLand: ((ray: THREE.Ray) => Target | null) | null = null;
  private load(s: Ship) {
    return s.aboard.length + (this.extraAboard?.(s).length ?? 0);
  }

  /** passageiros + vagas já reservadas */
  private reserved(s: Ship) {
    const set = new Set<number>(s.aboard.map((a) => a.slot));
    for (const op of this.embarks) if (op.ship === s) for (const i of op.slots) set.add(i);
    return set;
  }
  freeSlots(s: Ship) {
    const r = this.reserved(s);
    return s.model.slots.map((_, i) => i).filter((i) => !r.has(i));
  }
  /** embarcando ou desembarcando (a IA de combate não tira o barco do lugar) */
  isBusy(s: Ship) {
    return this.busy(s);
  }
  private busy(s: Ship) {
    return this.embarks.some((o) => o.ship === s) || this.landings.some((o) => o.ship === s && o.phase !== 'concluído');
  }

  // ======================================================================== toque
  /** devolve true quando consumiu o toque */
  tap(ray: THREE.Ray, p: THREE.Vector3 | null): boolean {
    // painel da frota com navios selecionados (ordens para vários navios de uma vez)
    if (this.bar?.tap(ray, p)) return true;
    if (this.pending) {
      const pd = this.pending;
      this.pending = null;
      if (!p || !pd.ship.alive) return true;
      if (pd.kind === 'sail') this.sail(pd.ship, p);
      else this.land(pd.ship, p);
      return true;
    }
    const s = this.pick(ray);
    if (s) {
      this.open(s);
      return true;
    }
    // barco selecionado: toque na água = navegar até lá; na margem com gente a bordo = desembarcar ali
    const sel = this.selected();
    // navio de guerra selecionado + toque num navio inimigo = atacar
    if (sel && sel.guns.length && sel.state === 'ok') {
      const e = this.pickEnemy(ray);
      if (e) {
        this.attack(sel, e);
        return true;
      }
      const t = this.pickLand?.(ray);
      if (t) {
        this.bombard(sel, t);
        return true;
      }
    }
    if (!sel || !p || this.g.kc.army.current().length) return false;
    const water = this.g.naval.nav.depthAt(p.x, p.z) > 0.3;
    if (water) {
      if (sel.state === 'ok') this.sail(sel, p);
      this.g.kc.panel.refresh();
      return true;
    }
    if (this.load(sel) && !this.busy(sel)) {
      this.land(sel, p);
      this.g.kc.panel.refresh();
      return true;
    }
    return false;
  }

  /** navio inimigo sob o toque */
  pickEnemy(ray: THREE.Ray): Ship | null {
    for (const e of this.g.naval.ships) {
      if (!e.alive || !e.root.visible || !Diplomacy.hostile(e.faction, 'kingdom')) continue;
      _m.copy(e.root.matrixWorld).invert();
      _r.copy(ray).applyMatrix4(_m);
      const sp = e.spec;
      _b.min.set(-sp.beam / 2 - 2, -1, -sp.length / 2 - 2);
      _b.max.set(sp.beam / 2 + 2, 14, sp.length / 2 + 2);
      if (_r.intersectBox(_b, _p)) return e;
    }
    return null;
  }
  /** ordem de ataque: o navio vai ao través do inimigo e abre fogo com o costado */
  attack(s: Ship, e: Ship) {
    const ai = playerShipAI(s, this.g.naval);
    ai.enemy = e;
    ai.order = { kind: 'engage' };
    this.goal.delete(s);
    this.g.kc.toasts.say(`${s.name}: atacar ${e.name}`, 'cannon');
    this.g.kc.army.marker(new THREE.Vector3(e.x, 0, e.z));
    this.g.kc.panel.refresh();
  }

  /** ordem de bombardeio: o navio procura posição de tiro e martela o alvo em terra com o costado */
  bombard(s: Ship, t: Target) {
    const ai = playerShipAI(s, this.g.naval);
    ai.enemy = null;
    ai.order = { kind: 'bombard', target: () => (t.alive ? t : null) };
    ai.landFire ??= () => (t.alive ? [t] : []);
    this.goal.delete(s);
    this.g.kc.toasts.say(`${s.name}: bombardear`, 'cannon');
    this.g.kc.army.marker(t.aimPoint(new THREE.Vector3()).setY(0));
    this.g.kc.panel.refresh();
  }

  pick(ray: THREE.Ray): Ship | null {
    let best: Ship | null = null, bd = Infinity;
    for (const s of this.ships()) {
      if (!s.root.visible) continue;
      _m.copy(s.root.matrixWorld).invert();
      _r.copy(ray).applyMatrix4(_m);
      const sp = s.spec;
      _b.min.set(-sp.beam / 2 - 0.6, -1, -sp.length / 2 - 0.6);
      _b.max.set(sp.beam / 2 + 0.6, 6, sp.length / 2 + 0.6);
      if (_r.intersectBox(_b, _p)) {
        const d = _p.applyMatrix4(s.root.matrixWorld).distanceTo(ray.origin);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
    }
    return best;
  }

  // ======================================================================== painel
  open(s: Ship) {
    const k = this.g.kc;
    const thumb = isKitShip(s.spec.cls) ? k.recruit.shipThumb(s.spec.cls as never) : icon('ship');
    k.panel.open('ship:' + s.name, s.name, thumb, 1, 1, s.spec.name, (b) => this.render(s, b));
  }

  private render(s: Ship, body: HTMLElement) {
    const k = this.g.kc;
    const cap = s.model.slots.length;
    const aboard = this.load(s);
    const cc = isCcShip(s.spec.cls);
    const troops = k.army.current().filter((u) => !this.g.kc.recruit.cavalry.isRider(u));
    const free = this.freeSlots(s).length;
    const busy = this.busy(s);
    const chips = el('div', 'mpchips');
    chips.innerHTML =
      chip(icon('health'), `${Math.round(s.hpFrac * 100)}%`, 'Casco', s.hpFrac) +
      chip(icon('people'), `${aboard}/${cap}`, 'A bordo', aboard / Math.max(1, cap)) +
      chip(icon('ship'), s.ai?.order.kind === 'engage' ? 'Em combate' : s.navigating ? 'Navegando' : busy ? 'Manobrando' : 'Parado', 'Estado') +
      (s.guns.length ? chip(icon('cannon'), String(s.guns.length), 'Canhões') : '');
    body.appendChild(chips);
    if (s.guns.length) body.appendChild(el('div', 'mpnote', `${icon('cannon')}Toque num navio inimigo para atacar${this.pickLand ? ' ou numa torre para bombardear' : ''}; parado, o navio abre fogo sozinho em quem se aproximar`));
    if (s.spec.archerSlots) body.appendChild(el('div', 'mpnote', `${icon('arrow')}Arqueiros a bordo lançam flechas de fogo`));
    // colonos: cada toque em "+ Colono" manda o trabalhador livre mais próximo embarcar (o painel fica
    // aberto; tocando de novo até lotar, eles vão embarcando sozinhos)
    const avail = k.available().filter((w) => !CampaignFleet.north(w.pos.z) || !k.available().some((o) => !CampaignFleet.north(o.pos.z))).length;
    const queued = this.queue.get(s)?.length ?? 0;
    const room = free - queued;
    const coming = this.incoming(s);
    const row = el('div', 'mpacts');
    row.appendChild(actBtn(icon('worker'), '+ Colono', coming ? `${coming} a caminho · ${avail} livres` : `${avail} livres`, () => this.addColonist(s), cc || s.state !== 'ok' || room <= 0 || !avail));
    row.appendChild(actBtn(icon('embark'), 'Embarcar', troops.length ? `${troops.length} tropas` : 'selecione tropas', () => this.embark(s, troops), cc || busy || !free || !troops.length));
    if (s.navigating || s.ai?.order.kind === 'engage') row.appendChild(actBtn(icon('anchor'), 'Parar', s.ai?.order.kind === 'engage' ? 'deixa o combate' : 'ancora aqui', () => this.halt(s)));
    else row.appendChild(actBtn(icon('anchor'), 'Navegar', 'toque na água', () => this.ask('sail', s), s.state !== 'ok'));
    // perto da costa: um toque desembarca todos na praia mais próxima; longe, escolhe-se a margem no mapa
    const shore = aboard && !busy && !s.navigating ? this.nearShore(s) : null;
    if (shore) {
      const nT = s.aboard.filter((a) => (a.unit as Unit).kind !== 'worker').length, nC = aboard - nT;
      const who = [nT ? `${nT} tropa${nT > 1 ? 's' : ''}` : '', nC ? `${nC} colono${nC > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
      row.appendChild(actBtn(icon('back'), 'Desembarcar todos', who, () => this.landAll(s)));
    } else row.appendChild(actBtn(icon('back'), 'Desembarcar', aboard && !busy ? 'toque na margem' : 'ninguém a bordo', () => this.ask('land', s), busy || !aboard));
    body.appendChild(row);
    body.appendChild(el('div', 'mpnote', `${icon('anchor')}Com o barco selecionado: toque na água para navegar${aboard ? ', na margem para desembarcar' : ''}`));
  }

  private ask(kind: 'sail' | 'land', s: Ship) {
    this.pending = { kind, ship: s };
    this.g.kc.panel.close();
    this.g.kc.toasts.say(kind === 'sail' ? 'Toque na água para navegar' : 'Toque na margem para desembarcar', kind === 'sail' ? 'anchor' : 'back');
  }

  /** pontos que o ancoradouro deve evitar: o píer do Porto (os barcos não o atravessam) e outros barcos */
  private avoid(self: Ship, ships = true) {
    const port = this.g.kc.buildings.port;
    const a = port.pierRoot(), b = port.pierEnd();
    const pts: THREE.Vector2[] = [];
    for (let t = 0; t <= 1.001; t += 0.125) pts.push(new THREE.Vector2(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
    if (ships) for (const o of this.g.naval.ships) if (o !== self && o.alive && o.root.visible) pts.push(new THREE.Vector2(o.x, o.z));
    return pts;
  }
  /**
   * Praia + ancoradouro perto do ponto: primeiro longe dos outros barcos; se a margem ali estiver tomada
   * (barcos ancorados junto ao Porto), aceita ancorar perto deles (só o píer continua proibido).
   */
  private site(s: Ship, p: THREE.Vector3) {
    const nav = this.g.naval.nav;
    const at = (q: THREE.Vector3) => nav.landingSite(q, s.spec, this.avoid(s)) ?? nav.landingSite(q, s.spec, this.avoid(s, false));
    const r = at(p);
    if (r) return r;
    // toque bem na linha d'água (ou na água rasa): procura a partir de terra firme logo atrás
    for (const d of [6, 10, 15, 22])
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const q = new THREE.Vector3(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d);
        if (nav.depthAt(q.x, q.z) > -0.4) continue;
        const r2 = at(q);
        if (r2) return r2;
      }
    return null;
  }

  // ======================================================================== ordens
  /**
   * Rota até o ancoradouro. Com o destino atrás da proa e pouco espaço (barco recém-saído do estaleiro,
   * proa para o lago), faz a volta primeiro por um ponto de água funda à frente, do lado do destino —
   * girar no lugar junto à margem encostava a proa no raso.
   */
  private approach(s: Ship, x: number, z: number, r: number) {
    if (!s.goTo(x, z, undefined, r)) return false;
    const first = s.path[0];
    if (!first || Math.abs(s.bearingTo(first.x, first.y)) < 1.2) return true;
    const nav = this.g.naval.nav, L = s.spec.length;
    const toSide = Math.sign(s.bearingTo(x, z)) || 1;
    let best: THREE.Vector2 | null = null, bd = 1e9;
    for (const dist of [L * 1.2, L * 1.8, L * 2.5])
      for (const off of [-1.1, -0.7, -0.35, 0.35, 0.7, 1.1]) {
        const a = s.heading + off;
        const px = s.x + Math.sin(a) * dist, pz = s.z + Math.cos(a) * dist;
        if (!nav.okAt(px, pz, s.spec) || nav.clearanceAt(px, pz) < L * 0.7 || !nav.lineOk(s.x, s.z, px, pz, s.spec)) continue;
        const c = dist + (Math.sign(off) === toSide ? 0 : 20) + Math.hypot(px - x, pz - z) * 0.5;
        if (c < bd) {
          bd = c;
          best = new THREE.Vector2(px, pz);
        }
      }
    if (!best) return true;
    const rest = nav.path(best.x, best.y, x, z, s.spec);
    if (!rest) return true;
    s.path = [best, ...rest];
    s.pathIdx = 0;
    return true;
  }

  /** ponto de chegada livre: com fundo para o casco e sem cair em cima de outro barco (parado ou a caminho) */
  private freeSpot(s: Ship, x: number, z: number) {
    const nav = this.g.naval.nav;
    const others = this.g.naval.ships.filter((o) => o !== s && o.alive && o.root.visible);
    const taken = (px: number, pz: number) =>
      others.some((o) => {
        const end = o.navigating ? o.path[o.path.length - 1] : null;
        const r = (o.spec.length + s.spec.length) / 2 * 0.75 + 2;
        return Math.hypot(px - o.x, pz - o.z) < r || (end && Math.hypot(px - end.x, pz - end.y) < r);
      });
    // folga até a água rasa para o casco inteiro girar no ponto de chegada (a proa nunca encalha)
    for (const [need, maxR] of [[s.spec.length * 0.85 + 1, 9], [s.spec.length * 0.55 + 1, 70]])
      for (let r = 0; r <= maxR; r += 3) {
        const n = r ? Math.max(8, Math.round(r * 1.5)) : 1;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          if (nav.okAt(px, pz, s.spec) && nav.clearanceAt(px, pz) >= need && !taken(px, pz)) return new THREE.Vector2(px, pz);
        }
      }
    return nav.nearestOk(x, z, s.spec, 30);
  }

  sail(s: Ship, p: THREE.Vector3) {
    // a ordem do jogador vence a IA de combate (o fogo oportunista continua)
    if (s.ai) {
      s.ai.order = { kind: 'hold' };
      s.ai.enemy = null;
      s.ai.manual = 20;
    }
    const at = this.freeSpot(s, p.x, p.z);
    if (!at || !s.goTo(at.x, at.y, undefined, Math.max(4, s.spec.length * 0.35))) {
      this.g.kc.toasts.say('Sem rota navegável até lá', 'anchor');
      return false;
    }
    this.goal.set(s, new THREE.Vector3(p.x, 0, p.z));
    this.pulse = 1;
    return true;
  }
  /** para o barco onde está */
  halt(s: Ship) {
    if (s.ai) {
      s.ai.order = { kind: 'hold' };
      s.ai.enemy = null;
      s.ai.manual = 20;
      s.holdHeading = null;
    }
    s.stopNav();
    s.throttle = 0;
    this.g.kc.panel.refresh();
  }

  land(s: Ship, p: THREE.Vector3) {
    const g = this.g;
    if (!this.load(s)) return null;
    const hook = this.landHook?.(s, p) ?? null;
    const site = hook?.site ?? this.site(s, p);
    if (!site) {
      g.kc.toasts.say('Nenhuma praia acessível ali', 'back');
      return null;
    }
    s.stopNav();
    const op = new LandingOp(s, site, g.naval, g.naval.mats.wood, (u) => {
      if (u.kind === 'worker') this.settle(u as Worker);
    });
    op.keepPlank = true;
    // ordem do jogador: todos descem, arqueiros também
    op.withArchers = true;
    if (hook) op.berth = hook.berth;
    this.onLanding?.(op);
    this.landings.push(op);
    g.kc.army.marker(new THREE.Vector3(site.beach.x, 0, site.beach.y));
    return op;
  }

  /**
   * Terra firme e andável perto do barco (até 60 m): a costa onde todos podem descer. Entre as margens ao
   * alcance, prefere a do lado para onde o jogador mandou o barco (o ponto tocado ao navegar).
   */
  nearShore(s: Ship): THREE.Vector3 | null {
    const g = this.g, nav = g.naval.nav;
    const goal = this.goal.get(s);
    const useGoal = goal && Math.hypot(goal.x - s.x, goal.z - s.z) < 90;
    let best: THREE.Vector3 | null = null, bs = Infinity;
    for (let r = 4; r <= 60; r += 3) {
      if (best && r > bs) break; // nenhum ponto mais distante pode ganhar
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        if (nav.depthAt(x, z) > -0.3) continue;
        const sc = r + (useGoal ? Math.hypot(x - goal!.x, z - goal!.z) * 0.8 : 0);
        if (sc >= bs) continue;
        const f = g.nav.nearestFree(x, z, 2);
        if (!f) continue;
        bs = sc;
        best = new THREE.Vector3(f.x, g.world.heightAt(f.x, f.y), f.y);
      }
    }
    return best;
  }
  /** Desembarcar todos: tropas e colonos descem na praia mais próxima (prancha ou bote) */
  landAll(s: Ship) {
    const p = this.nearShore(s);
    if (!p) return this.g.kc.toasts.say('Aproxime o barco da costa para desembarcar', 'back');
    const op = this.land(s, p);
    if (op) {
      this.g.kc.toasts.say(`${s.name}: desembarcando todos (${this.load(s)})`, 'back');
      this.g.kc.panel.close();
    }
  }

  /** Embarca tropas (reserva os postos antes de tirá-las de terra). */
  embark(s: Ship, units: Unit[], keepPanel = false) {
    const free = this.freeSlots(s);
    if (!free.length) return null;
    // arqueiros preferem os postos de tiro
    let list = [...units].filter((u) => !u.dead && !u.carrier && !u.transfer);
    // unidades nas duas margens: embarca só as da margem com mais gente (um ponto de embarque por vez)
    const nN = list.filter((u) => CampaignFleet.north(u.pos.z)).length;
    if (nN && nN < list.length) list = list.filter((u) => CampaignFleet.north(u.pos.z) === nN * 2 >= list.length);
    list = list.slice(0, free.length);
    if (!list.length) return null;
    const slots: number[] = [];
    const take = (pref: 'archer' | 'troop') => {
      const i = free.findIndex((n) => s.model.slots[n].kind === pref);
      return free.splice(i >= 0 ? i : 0, 1)[0];
    };
    for (const u of list) slots.push(take(u.kind === 'archer' ? 'archer' : 'troop'));
    const c = new THREE.Vector3();
    for (const u of list) c.add(u.pos);
    c.multiplyScalar(1 / list.length);
    const site = this.site(s, c);
    if (!site) {
      this.g.kc.toasts.say('Nenhuma margem acessível perto das unidades', 'embark');
      return null;
    }
    // tropas embarcando saem da seleção (o painel do barco, quando mantido aberto, continua)
    // (sem deixar uma seleção de tropas vazia, que fecharia no quadro seguinte o painel aberto depois)
    if (!keepPanel) this.g.kc.clearSel();
    for (const u of list) {
      if (u.kind === 'worker') (u as Worker).reserved = true;
      // aguardam junto à margem enquanto o barco encosta
      u.moveTo(site.beach.x + (Math.random() - 0.5) * 3, site.beach.y + (Math.random() - 0.5) * 3, undefined, { clip: u instanceof Soldier && u.prefix ? `${u.prefix}Walk` : 'walk', speed: BALANCE.walkSpeed });
    }
    // já há um embarque em curso neste barco (ainda chegando): os novos entram na mesma operação
    const cur = this.embarks.find((o) => o.ship === s && o.phase !== 'embarcando');
    if (cur) {
      cur.units.push(...list);
      cur.slots.push(...slots);
      for (const u of list) u.moveTo(cur.site.beach.x + (Math.random() - 0.5) * 3, cur.site.beach.y + (Math.random() - 0.5) * 3, undefined, { clip: u instanceof Soldier && u.prefix ? `${u.prefix}Walk` : 'walk', speed: BALANCE.walkSpeed });
      if (!keepPanel) this.g.kc.panel.close();
      return cur;
    }
    s.stopNav();
    // chega perto do ancoradouro (barcos leves giram curto)
    this.approach(s, site.anchor.x, site.anchor.y, Math.max(2.5, s.spec.length * 0.15));
    const op: EmbarkOp = { ship: s, units: list, slots, site, phase: 'aproximando', t: 0, plank: null, done: 0, side: 1, hold: 0 };
    this.embarks.push(op);
    if (!keepPanel) this.g.kc.panel.close();
    return op;
  }

  /** a caminho do barco (embarque em curso + fila) */
  incoming(s: Ship) {
    let n = this.queue.get(s)?.length ?? 0;
    for (const op of this.embarks) if (op.ship === s) n += op.units.filter((u) => !u.dead && !u.carrier).length;
    return n;
  }
  /** "+ Colono": o trabalhador livre mais próximo do barco vai embarcar */
  addColonist(s: Ship) {
    const k = this.g.kc;
    const all = k.available();
    const south = all.filter((w) => !CampaignFleet.north(w.pos.z));
    const w = (south.length ? south : all).sort((a, b) => a.pos.distanceTo(s.root.position) - b.pos.distanceTo(s.root.position))[0];
    if (!w) return k.toasts.say('Nenhum trabalhador livre', 'worker');
    this.board(s, [w]);
    k.panel.refresh();
  }
  /**
   * Embarca estas unidades sem fechar o painel: se o barco já está recebendo outro grupo pela prancha/bote,
   * elas esperam na fila e entram na leva seguinte.
   */
  board(s: Ship, units: Unit[]) {
    const k = this.g.kc;
    const q = this.queue.get(s) ?? [];
    const room = this.freeSlots(s).length - q.length;
    const list = units.filter((u) => !u.dead && !u.carrier && !u.transfer && !q.includes(u)).slice(0, Math.max(0, room));
    if (!list.length) return k.toasts.say(room <= 0 ? `${s.name} está lotado` : 'Ninguém para embarcar', 'embark');
    const loading = this.embarks.some((o) => o.ship === s && o.phase === 'embarcando') || this.landings.some((o) => o.ship === s && o.phase !== 'concluído');
    if (loading || q.length) {
      for (const u of list) if (u.kind === 'worker') (u as Worker).reserved = true;
      q.push(...list);
      this.queue.set(s, q);
      // esperam junto à praia da leva atual
      const op = this.embarks.find((o) => o.ship === s);
      if (op) for (const u of list) u.moveTo(op.site.beach.x + (Math.random() - 0.5) * 4, op.site.beach.y + (Math.random() - 0.5) * 4, undefined, { clip: u instanceof Soldier && u.prefix ? `${u.prefix}Walk` : 'walk', speed: BALANCE.walkSpeed });
    } else this.embark(s, list, true);
    for (const u of list) if (u.kind === 'worker') k.toasts.say(`${u.name} vai embarcar em ${s.name}`, 'embark');
  }
  /** fila: assim que o barco termina a leva atual, o próximo grupo embarca */
  private flushQueue() {
    for (const [s, q] of this.queue) {
      const live = q.filter((u) => !u.dead && !u.carrier);
      if (!s.alive || !live.length) {
        for (const u of live) if (u.kind === 'worker') (u as Worker).reserved = false;
        this.queue.delete(s);
        continue;
      }
      if (this.busy(s)) continue;
      this.queue.delete(s);
      for (const u of live) if (u.kind === 'worker') (u as Worker).reserved = false;
      this.embark(s, live, true);
    }
  }

  embarkWorkers(s: Ship, n: number) {
    const k = this.g.kc;
    // colonos saem da aldeia (margem sul); só sem ninguém livre lá vêm os da margem norte — nunca das duas
    // margens juntas (o ponto de embarque cairia no meio do lago)
    const all = k.available();
    const south = all.filter((w) => !CampaignFleet.north(w.pos.z));
    const ws = (south.length ? south : all).sort((a, b) => a.pos.distanceTo(s.root.position) - b.pos.distanceTo(s.root.position)).slice(0, n);
    return this.embark(s, ws);
  }

  /** colono em terra fora da aldeia: fica disponível com ponto de reunião no posto seguro mais próximo */
  settle(w: Worker) {
    this.colonists.add(w);
    w.reserved = false;
    const at = new THREE.Vector3(w.pos.x, 0, w.pos.z);
    w.home = () => this.rally(at);
  }
  /** ponto de reunião dos colonos: armazém da fronteira, posto seguro ou a própria praia */
  rally(near: THREE.Vector3) {
    const g = this.g;
    const st = g.campaign.frontierStore?.(near);
    if (st) return st;
    const p = g.campaign.frontier.nearestHeld(near.x, near.z);
    return p ? new THREE.Vector3(p.def.x, 0, p.def.z) : near;
  }
  /** mesma margem do lago? (a aldeia fica ao sul; colonos e postos, ao norte) */
  static north(z: number) {
    return z < -118;
  }

  /** anel do barco selecionado, rota tracejada e destino (por quadro) */
  private marks(dt: number) {
    const s = this.selected();
    this.selRing.visible = !!s && s.root.visible;
    this.destMark.visible = this.route.visible = false;
    if (!s || !s.root.visible) return;
    const y = 0.45;
    this.selRing.position.set(s.x, y, s.z);
    this.selRing.rotation.y = s.heading;
    this.selRing.scale.set(s.spec.beam * 0.5 + 2, 1, s.spec.length * 0.5 + 2);
    if (!s.navigating) return;
    const pts = s.path.slice(s.pathIdx);
    const end = pts[pts.length - 1];
    this.pulse = Math.max(0, this.pulse - dt * 1.5);
    this.destMark.visible = true;
    this.destMark.position.set(end.x, y, end.y);
    this.destMark.scale.setScalar(3.5 + this.pulse * 3 + Math.sin(performance.now() / 300) * 0.15);
    const pos = this.route.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = Math.min(64, pts.length + 1);
    pos.setXYZ(0, s.x, y, s.z);
    for (let i = 1; i < n; i++) pos.setXYZ(i, pts[i - 1].x, y, pts[i - 1].y);
    pos.needsUpdate = true;
    this.route.geometry.setDrawRange(0, n);
    this.route.computeLineDistances();
    this.route.visible = true;
  }

  // ======================================================================== simulação
  /** barcos que estavam navegando no passo anterior (chegada = abre o painel perto da costa) */
  private sailing = new Set<Ship>();
  private stall = new Map<Ship, number>();
  /** ponto tocado na última ordem de navegar (a costa preferida para desembarcar) */
  private goal = new Map<Ship, THREE.Vector3>();
  update(dt: number) {
    this.marks(dt);
    for (const s of this.ships()) {
      if (s.navigating) {
        this.sailing.add(s);
        // preso perto do destino (outro barco parado ali, baixio): quase parado por 4 s conta como chegada
        const end = s.path[s.path.length - 1];
        const near = end && Math.hypot(end.x - s.x, end.y - s.z) < Math.max(30, s.spec.length * 2);
        const st = near && s.speed < 0.6 && !this.busy(s) ? (this.stall.get(s) ?? 0) + dt : 0;
        this.stall.set(s, st);
        if (st > 4) {
          this.stall.delete(s);
          s.stopNav();
        } else continue;
      }
      if (!this.sailing.delete(s) || !s.alive || !this.load(s) || this.busy(s)) continue;
      // chegou com gente a bordo junto à costa: mostra o painel com "Desembarcar todos"
      const k = this.g.kc;
      // (não durante a chegada ao Reino do Falcão: a câmera está no convés da capitânia)
      if (this.g.realm && this.g.realm.phase !== 'landed') continue;
      if (this.nearShore(s) && (!k.panel.isOpen || this.selected() === s)) this.open(s);
    }
    for (const op of [...this.embarks]) this.updateEmbark(op, dt);
    for (const op of [...this.landings]) {
      op.update(dt);
      // recolhe a prancha só quando o último já pisou em terra
      if (op.phase === 'concluído' && (op.inTransit <= 0 || !op.ship.alive)) {
        op.dispose();
        this.landings.splice(this.landings.indexOf(op), 1);
      }
    }
    for (const w of [...this.colonists]) if (w.dead) this.colonists.delete(w);
    this.flushQueue();
    // barco perdido com gente a bordo: todos saem para a margem mais próxima
    for (const s of this.g.naval.ships) {
      if (s.faction !== 'kingdom' || s.alive || this.rescued.has(s)) continue;
      this.rescued.add(s);
      this.rescue(s);
    }
  }

  private updateEmbark(op: EmbarkOp, dt: number) {
    const s = op.ship, g = this.g;
    op.t += dt;
    const end = () => {
      op.plank?.mesh.removeFromParent();
      this.embarks.splice(this.embarks.indexOf(op), 1);
      for (const u of op.units) if (u.kind === 'worker' && !u.carrier) (u as Worker).reserved = false;
    };
    if (!s.alive) return end();
    if (op.phase === 'aproximando') {
      const d = Math.hypot(op.site.anchor.x - s.x, op.site.anchor.y - s.z);
      // perto, encalhando na margem ou sem rota: alinha o costado com a praia
      // encalhe e parada só contam perto do destino: o barco que ficou na praia do último desembarque
      // (encalhado) ou que perdeu a rota longe dali tenta navegar de novo
      const near = d < Math.max(14, s.spec.length * 1.3);
      // encostado no raso ainda longe do ancoradouro (fazendo a volta junto à margem): não para ali —
      // dá ciá e tenta de novo (poucas vezes), em vez de armar a prancha onde ela não alcança a praia
      const close = d < Math.max(8, s.spec.length * 0.7);
      // não chegou depois das tentativas: outra praia perto de onde o barco está (o píer ou um baixio no
      // caminho), e as unidades andam até lá
      if (!close && (op.retries ?? 0) >= 3 && !op.resited && (!s.navigating || s.aground > 4)) {
        op.resited = true;
        const alt = this.site(s, new THREE.Vector3(s.x, 0, s.z));
        if (alt && alt.beach.distanceTo(op.site.beach) > 6) {
          op.site = alt;
          op.retries = 0;
          op.retry = op.t;
          for (const u of op.units) if (!u.dead && !u.carrier) u.moveTo(alt.beach.x + (Math.random() - 0.5) * 3, alt.beach.y + (Math.random() - 0.5) * 3, undefined, { clip: u instanceof Soldier && u.prefix ? `${u.prefix}Walk` : 'walk', speed: BALANCE.walkSpeed });
          this.approach(s, alt.anchor.x, alt.anchor.y, Math.max(2.5, s.spec.length * 0.15));
          return;
        }
      }
      if (!close && (op.retries ?? 0) < 3 && op.t < 150 && ((!s.navigating && op.t > 4) || s.aground > 4)) {
        if (op.t - (op.retry ?? 0) > 4) {
          op.retry = op.t;
          op.retries = (op.retries ?? 0) + 1;
          if (!this.approach(s, op.site.anchor.x, op.site.anchor.y, Math.max(2.5, s.spec.length * 0.15))) {
            g.kc.toasts.say('Sem rota navegável até as unidades', 'embark');
            return end();
          }
        }
        return;
      }
      if (!near && !s.navigating && op.t > 4 && op.t < 150) {
        if (op.t - (op.retry ?? 0) > 4) {
          op.retry = op.t;
          if (!this.approach(s, op.site.anchor.x, op.site.anchor.y, Math.max(2.5, s.spec.length * 0.15))) {
            g.kc.toasts.say('Sem rota navegável até as unidades', 'embark');
            return end();
          }
        }
        return;
      }
      if (d < Math.max(3, s.spec.length * 0.2) || ((close || (op.retries ?? 0) >= 3) && s.aground > 1.5) || (!s.navigating && op.t > 4) || op.t > 150) {
        s.stopNav();
        op.phase = 'estabilizando';
        op.hold = 0;
      }
      return;
    }
    if (op.phase === 'estabilizando') {
      const toBeach = Math.atan2(op.site.beach.x - s.x, op.site.beach.y - s.z);
      op.side = s.bearingTo(op.site.beach.x, op.site.beach.y) > 0 ? 1 : -1;
      s.holdHeading = toBeach - op.side * Math.PI / 2;
      s.holdThrottle = 0.12;
      op.hold += dt;
      if (!((s.speed < 0.35 && op.hold > 4) || op.hold > 12)) return;
      s.holdHeading = null;
      s.holdThrottle = 0;
      // naus e galeões ficam ao largo: o bote vai buscar as tropas na praia
      if (s.spec.hasBoat && s.boat) {
        op.phase = 'embarcando';
        const list = op.units.map((u, i) => ({ u, slot: op.slots[i] }));
        op.boat = new BoatEmbark(s, s.boat, op.side, op.site.beach, list, g.naval, (u) => {
          op.done++;
          if (u.kind === 'worker') this.colonists.delete(u as Worker);
        });
        return;
      }
      const pe = plankEnd(g.naval, s, op.side, op.site.beach);
      if (!pe) {
        g.kc.toasts.say('O barco não alcança a margem: aproxime-o de uma praia rasa', 'embark');
        return end();
      }
      op.loadT = op.t;
      op.plank = new Gangplank(s, op.side, pe, g.naval.mats.wood);
      g.naval.group.add(op.plank.mesh);
      op.plank.update();
      op.phase = 'embarcando';
      op.units.forEach((u, i) => {
        if (u.dead) return;
        embarkViaPlank(u, s, op.plank!, op.slots[i], () => {
          op.done++;
          if (u.kind === 'worker') this.colonists.delete(u as Worker);
        });
      });
      return;
    }
    op.plank?.update();
    // segura o barco parado junto à margem enquanto embarcam
    s.throttle = 0;
    s.speed *= Math.max(0, 1 - dt * 2);
    if (op.boat) {
      op.boat.update(dt);
      // várias viagens do bote: tempo limite maior; quem ficou em terra volta a ficar livre
      if (op.boat.done || op.t > 420) {
        op.boat.abort();
        end();
      }
      return;
    }
    const pending = op.units.filter((u) => !u.dead && !u.carrier).length;
    // prazo contado do início da prancha (a aproximação e uma troca de praia não comem o tempo de subir)
    if (!pending || op.t - (op.loadT ?? 0) > 120) {
      // quem não conseguiu subir volta a ficar livre (nada é removido de terra sem vaga)
      end();
    }
  }

  /** náufragos: cada um nada até a margem mais próxima (sem duplicar nem ficar preso no casco) */
  private rescue(s: Ship) {
    const g = this.g;
    const list = s.aboard.splice(0).map((a) => a.unit as Unit);
    for (const u of list) {
      if (u.dead) continue;
      const from = u.pos.clone();
      u.carrier = null;
      const shore = g.nav.nearestFree(from.x, from.z, 40);
      if (!shore) {
        u.die();
        continue;
      }
      const to = new THREE.Vector3(shore.x, g.world.heightAt(shore.x, shore.y), shore.y);
      const dur = Math.max(2, from.distanceTo(to) / 0.9);
      u.transfer = { from: () => from, to: () => to, t: 0, dur, arc: -0.9, clip: u instanceof Soldier && u.prefix ? `${u.prefix}Walk` : 'walk', onDone: () => {
          if (u.kind === 'worker') CampaignFleet.north(to.z) ? this.settle(u as Worker) : ((u as Worker).reserved = false);
        } };
    }
  }

  // ======================================================================== salvamento
  /** quem está a bordo de cada barco (índice na frota → postos) */
  serialize() {
    const fleet = this.g.kc.recruit.fleet.filter((s) => s.alive);
    const u2 = (u: Unit) => ({ n: u.name, x: Math.round(u.pos.x * 10) / 10, z: Math.round(u.pos.z * 10) / 10 });
    return {
      aboard: fleet.map((s) => s.aboard.map((a) => ({ slot: a.slot, ...u2(a.unit as Unit) }))),
      colonists: [...this.colonists].filter((w) => !w.dead).map(u2),
    };
  }

  /** depois que unidades e navios foram recriados: volta cada um ao seu posto no convés */
  restore(d: ReturnType<CampaignFleet['serialize']> | undefined) {
    if (!d) return;
    const g = this.g;
    const fleet = g.kc.recruit.fleet;
    const used = new Set<Unit>();
    const find = (e: { n: string; x: number; z: number }) => {
      let best: Unit | null = null, bd = 3;
      for (const u of g.units.units) {
        if (u.dead || used.has(u) || u.faction !== 'kingdom' || u.name !== e.n) continue;
        const dd = Math.hypot(u.pos.x - e.x, u.pos.z - e.z);
        if (dd < bd) {
          bd = dd;
          best = u;
        }
      }
      if (best) used.add(best);
      return best;
    };
    d.aboard.forEach((list, i) => {
      const s = fleet[i];
      if (!s) return;
      s.root.updateMatrixWorld(true);
      for (const e of list) {
        const u = find(e);
        const sl = s.model.slots[e.slot];
        if (!u || !sl || s.aboard.some((a) => a.slot === e.slot)) continue;
        u.stop?.();
        if (u.kind === 'worker') (u as Worker).reserved = true;
        u.carrier = { obj: s.root, local: sl.pos.clone(), yaw: sl.yaw };
        s.aboard.push({ unit: u, slot: e.slot });
      }
    });
    for (const e of d.colonists) {
      const u = find(e);
      if (u && u.kind === 'worker') this.settle(u as Worker);
    }
  }
}
