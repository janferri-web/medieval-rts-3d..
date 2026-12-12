import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { KingdomController } from '../game/KingdomController';
import { CATAPULT, Catapult } from '../units/Catapult';
import type { Building } from '../buildings/Building';
import type { BuildingSystem } from '../buildings/BuildingSystem';
import type { Worker } from '../units/Worker';
import type { Soldier } from '../units/Soldier';
import type { Ship } from '../naval/Ship';
import type { Target, FactionId } from '../combat/Targets';
import { RubbleRole } from '../units/Rubble';
import { chip, actBtn, el, icon, costHtml } from '../ui/KingdomUI';
import { BALANCE } from '../config/balance';
import { Diplomacy, RIVAL_FACTIONS } from '../combat/Factions';

/** obra de catapulta na oficina do jogador: tripulação a caminho, montagem, pronta */
interface Assembly {
  b: Building;
  crew: Worker[];
  t: number;
  phase: 'gather' | 'build';
  wait: number;
}

/**
 * Lado do jogador nos Reinos Rivais: catapultas (Oficina de Catapultas, painel da catapulta com mover,
 * atacar, embarcar/desembarcar no barco), limpeza de ruínas (próprias ou conquistadas), ataque a
 * edifícios dos rivais com as tropas selecionadas e informação dos edifícios inimigos.
 */
export class SiegeControl {
  private jobs: Assembly[] = [];
  /** ordem pendente da catapulta (toque no mapa) */
  pending: { kind: 'move' | 'attack' | 'land'; c: Catapult } | null = null;
  private clearing = new Map<Building, Set<Worker>>();

  constructor(private g: Game, private k: KingdomController) {}

  mine() {
    return this.g.catapults.list.filter((c) => c.alive && c.faction === 'kingdom');
  }

  // ------------------------------------------------------------------ oficina
  renderWorkshop(body: HTMLElement, b: Building) {
    const e = this.k.economy;
    const avail = this.k.available().length;
    const job = this.jobs.find((j) => j.b === b);
    const chips = el('div', 'mpchips');
    chips.innerHTML =
      chip(icon('catapult'), String(this.mine().length), 'Catapultas') +
      chip(icon('worker'), String(avail), 'Livres') +
      (job ? chip(icon('hammer'), job.phase === 'gather' ? 'Tripulação a caminho' : `${Math.ceil(job.t)} s`, 'Montagem', job.phase === 'build' ? 1 - job.t / CATAPULT.time : 0) : '');
    body.appendChild(chips);
    body.appendChild(el('div', 'mpnote', `${icon('catapult')}Mangonela de torção: arremessa pedras em arco alto (alcance ${CATAPULT.range} m), forte contra edifícios e muralhas, fraca de perto. Precisa de ${CATAPULT.crew} trabalhadores como tripulação. Cruza o lago embarcada num barco do reino.`));
    const row = el('div', 'mpacts');
    const can = !job && e.canAfford(CATAPULT.cost) && avail >= CATAPULT.crew;
    row.appendChild(actBtn(icon('catapult'), 'Construir catapulta', costHtml(CATAPULT.cost, e), () => this.order(b), !can));
    body.appendChild(row);
  }
  private order(b: Building) {
    const k = this.k;
    if (!k.economy.spend(CATAPULT.cost)) return;
    const crew: Worker[] = [];
    for (let i = 0; i < CATAPULT.crew; i++) {
      const w = k.takeAvailable(b.pos);
      if (!w) break;
      w.reserved = true;
      crew.push(w);
    }
    if (crew.length < CATAPULT.crew) {
      for (const w of crew) w.reserved = false;
      k.economy.refund(CATAPULT.cost);
      return k.toasts.say(`Faltam trabalhadores livres (${CATAPULT.crew})`, 'worker');
    }
    const door = b.point('door');
    crew.forEach((w, i) => {
      const f = this.g.nav.nearestFree(door.x + (i - 1) * 1.6, door.z, 6);
      if (f) w.moveTo(f.x, f.y, undefined, { clip: 'walk', speed: BALANCE.walkSpeed });
    });
    this.jobs.push({ b, crew, t: CATAPULT.time, phase: 'gather', wait: 0 });
    k.toasts.say('Catapulta encomendada: a tripulação vai à oficina', 'catapult');
    k.refreshTop();
  }

  // ------------------------------------------------------------------ painel da catapulta
  open(c: Catapult) {
    const k = this.k;
    k.panel.open('cat:' + c.name, c.name, icon('catapult'), 1, 1, c.mode === 'aboard' ? `A bordo de ${c.ship?.name ?? ''}` : 'Máquina de cerco', (b) => this.render(c, b));
  }
  private render(c: Catapult, body: HTMLElement) {
    const crew = c.crew.filter((w) => !w.dead).length;
    const chips = el('div', 'mpchips');
    const state = c.mode === 'aboard' ? 'Embarcada' : c.busy ? 'Manobrando' : c.target ? 'Atirando' : c.speed > 0.05 ? 'Em marcha' : 'Parada';
    chips.innerHTML = chip(icon('health'), `${Math.round((c.hp / c.maxHp) * 100)}%`, 'Estrutura', c.hp / c.maxHp) + chip(icon('worker'), `${crew}/${CATAPULT.crew}`, 'Tripulação', crew / CATAPULT.crew) + chip(icon('catapult'), state, 'Estado');
    body.appendChild(chips);
    const row = el('div', 'mpacts');
    if (c.mode === 'aboard') {
      const ship = c.ship!;
      const shore = this.g.campaign.fleet.nearShore(ship);
      row.appendChild(actBtn(icon('back'), 'Desembarcar', shore ? 'na margem mais próxima' : 'aproxime o barco da costa', () => this.unload(c), !shore || ship.navigating));
    } else {
      row.appendChild(actBtn(icon('aim'), 'Mover', 'toque no terreno', () => this.ask('move', c), c.busy || !crew));
      row.appendChild(actBtn(icon('catapult'), 'Atacar', 'toque num edifício', () => this.ask('attack', c), c.busy || !crew));
      const ship = this.nearShip(c);
      row.appendChild(actBtn(icon('embark'), 'Embarcar', ship ? ship.name : 'nenhum barco perto', () => this.embark(c, ship!), c.busy || !ship || !crew));
      if (c.target || c.speed > 0.05) row.appendChild(actBtn(icon('anchor'), 'Parar', '', () => c.stop()));
      if (crew < CATAPULT.crew) row.appendChild(actBtn(icon('worker'), 'Tripulação', `+1 · ${this.k.available().length} livres`, () => this.recrew(c), !this.k.available().length));
    }
    body.appendChild(row);
    body.appendChild(el('div', 'mpnote', `${icon('catapult')}Alcance ${CATAPULT.range} m · mínimo ${CATAPULT.minRange} m. Sem ordem, atira sozinha no edifício inimigo mais próximo ao alcance.`));
  }
  /** repõe um tripulante: o trabalhador livre mais próximo corre até a catapulta */
  private recrew(c: Catapult) {
    const w = this.k.takeAvailable(c.pos);
    if (!w) return this.k.toasts.say('Nenhum trabalhador disponível', 'worker');
    if (!this.g.catapults.addCrew(c, w)) return;
    this.k.toasts.say(`${c.name}: tripulante a caminho (${c.crewN}/${CATAPULT.crew})`, 'worker');
    this.k.refreshTop();
    this.open(c);
  }
  private ask(kind: 'move' | 'attack', c: Catapult) {
    this.pending = { kind, c };
    this.k.panel.close();
    this.k.toasts.say(kind === 'move' ? 'Toque no terreno para mover a catapulta' : 'Toque num edifício ou tropa inimiga', kind === 'move' ? 'aim' : 'catapult');
  }
  /** barco do reino perto (até 140 m) com a margem ao alcance */
  private nearShip(c: Catapult): Ship | null {
    let best: Ship | null = null, bd = 140;
    for (const s of this.g.campaign.fleet.ships()) {
      if (!s.alive || s.state !== 'ok') continue;
      if (this.mine().some((o) => o !== c && o.ship === s)) continue;
      const d = Math.hypot(s.x - c.pos.x, s.z - c.pos.z);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }
  /** catapultas esperando o barco encostar (a tripulação embarca pela prancha; a máquina é içada junto) */
  private boarding: { c: Catapult; s: Ship; t: number }[] = [];
  embark(c: Catapult, s: Ship) {
    const fl = this.g.campaign.fleet;
    if (!fl.nearShore(s)) return this.k.toasts.say('O barco está longe da costa', 'ship');
    // a tripulação embarca pelo processo normal do barco (que escolhe a praia e encosta); a catapulta
    // vai à mesma praia e é içada quando o barco está atracado
    const crew = c.crew.filter((w) => !w.dead);
    c.stop();
    this.boarding = this.boarding.filter((b) => b.c !== c);
    this.boarding.push({ c, s, t: 0 });
    for (const w of crew) w.reserved = false;
    fl.board(s, crew);
    for (const w of crew) {
      w.reserved = true;
      (w as unknown as { noFlee?: boolean }).noFlee = true;
    }
    this.k.panel.close();
    this.k.toasts.say(`Catapulta embarcando em ${s.name}`, 'embark');
  }
  unload(c: Catapult) {
    const s = c.ship;
    if (!s) return;
    const fl = this.g.campaign.fleet;
    const shore = fl.nearShore(s);
    if (!shore) return this.k.toasts.say('Aproxime o barco da costa', 'back');
    const f = this.g.nav.nearestFree(shore.x, shore.z, 8);
    if (f) shore.set(f.x, 0, f.y);
    c.unload(shore);
    // tripulação desce junto (todos a bordo descem na mesma praia)
    if (c.crew.some((w) => !!w.carrier)) fl.landAll(s);
    this.k.panel.close();
  }

  /** toque no mapa com uma ordem pendente; também abre a catapulta tocada */
  tap(p: THREE.Vector3 | null, troops: Soldier[]): boolean {
    const pend = this.pending;
    if (pend) {
      this.pending = null;
      if (!p) return true;
      if (pend.kind === 'move') {
        if (!pend.c.moveTo(p.x, p.z)) this.k.toasts.say('Sem caminho até lá', 'aim');
        else this.k.army.marker(p);
        return true;
      }
      const t = this.targetAt(p);
      if (!t) {
        this.k.toasts.say('Nenhum alvo inimigo ali', 'catapult');
        return true;
      }
      this.g.rivals?.breakTruce((t as { faction: FactionId }).faction);
      pend.c.attack(t);
      this.k.toasts.say(`Catapulta: atacar ${(t as { spec?: { name: string } }).spec?.name ?? (t as { name?: string }).name ?? 'alvo'}`, 'catapult');
      return true;
    }
    if (!p) return false;
    // catapulta sob o toque
    const c = this.g.catapults.list.find((o) => o.alive && !o.busy && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 2.6);
    if (c) {
      if (c.faction === 'kingdom') this.open(c);
      else if (troops.length) this.attackWith(troops, c);
      else this.k.toasts.say(`${c.name} · selecione tropas para atacar`, 'catapult');
      return true;
    }
    return false;
  }
  private targetAt(p: THREE.Vector3): Target | null {
    // reinos rivais contam mesmo em trégua (o ataque do jogador a rompe)
    const foe = (f: FactionId) => Diplomacy.hostile(f, 'kingdom') || RIVAL_FACTIONS.has(f);
    for (const b of this.g.allBuildings()) if (b.alive && b.state !== 'ruin' && foe(b.faction) && b.edgeDist(p.x, p.z) < 2) return b;
    let best: Target | null = null, bd = 4;
    for (const u of this.g.units.units) {
      if (u.dead || !foe(u.faction)) continue;
      const d = Math.hypot(u.pos.x - p.x, u.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = u;
      }
    }
    return best;
  }

  /** tropas selecionadas atacam um alvo que não é soldado (edifício, catapulta) */
  attackWith(list: Soldier[], t: Target & { pos: THREE.Vector3 }) {
    const b = t as Partial<Building>;
    this.g.rivals?.breakTruce((t as { faction: FactionId }).faction);
    for (const u of list) {
      u.ai = true;
      u.hold = null;
      u.target = t;
      u.ordered = true;
      const ep = b.edgePoint ? b.edgePoint(u.pos.x, u.pos.z) : t.pos.clone();
      u.march = ep;
      if (this.k.recruit.cavalry.isRider(u)) this.k.recruit.cavalry.moveRider(u, ep);
      else u.moveTo(ep.x, ep.z, undefined, { clip: `${u.prefix}Run`, speed: u.runSpeed });
    }
    this.k.toasts.say(`Atacar: ${b.spec?.name ?? (t as { name?: string }).name ?? 'alvo'}`, 'attack');
  }

  // ------------------------------------------------------------------ edifícios dos rivais e ruínas
  /** toque num edifício de outro reino: atacar (com tropas) ou informação; ruína: limpar */
  rivalBuilding(b: Building, sys: BuildingSystem, troops: Soldier[]) {
    const r = this.g.rivals;
    const owner = r?.get(sys.faction)?.def.name ?? 'Outro reino';
    if (b.state === 'ruin') return this.openRuin(b, sys);
    if (troops.length && (Diplomacy.hostile(b.faction, 'kingdom') || RIVAL_FACTIONS.has(b.faction))) return this.attackWith(troops, b);
    const k = this.k;
    k.panel.open('rb' + b.id, b.spec.name, icon('fort'), 1, 1, owner, (body) => {
      const chips = el('div', 'mpchips');
      chips.innerHTML = chip(icon('health'), `${Math.round((b.hp / b.maxHp) * 100)}%`, 'Resistência', b.hp / b.maxHp) + chip(icon(b.done ? 'house' : 'hammer'), b.done ? 'Pronto' : `${Math.round(b.progress * 100)}%`, 'Estado');
      body.appendChild(chips);
      body.appendChild(el('div', 'mpnote', `${icon('sword')}${Diplomacy.hostile(b.faction, 'kingdom') ? 'Selecione tropas e toque no edifício para atacá-lo. Catapultas e tochas causam mais dano; flechas quase nada.' : 'Em trégua com este reino. Tocar nele com tropas selecionadas rompe a trégua.'}`));
    });
  }
  /** ruína (própria ou de outro reino): Limpar entulho manda trabalhadores; limpa, o terreno fica livre */
  openRuin(b: Building, sys: BuildingSystem) {
    const k = this.k;
    const own = sys === k.buildings;
    const r = this.g.rivals;
    const blocked = !own && r?.territory.inEnemy('kingdom', b.pos.x, b.pos.z);
    k.panel.open('ru' + b.id, `${b.spec.name} (ruína)`, icon('ruin'), 1, 1, own ? 'Do reino' : r?.get(sys.faction)?.def.name ?? 'Outro reino', (body) => {
      const n = this.clearing.get(b)?.size ?? 0;
      const chips = el('div', 'mpchips');
      chips.innerHTML = chip(icon('ruin'), `${Math.round(b.rubbleFrac * 100)}%`, 'Entulho', b.rubbleFrac) + chip(icon('worker'), String(n), 'Limpando');
      body.appendChild(chips);
      body.appendChild(el('div', 'mpnote', `${icon('ruin')}${own ? 'Limpe o entulho para reconstruir ou erguer outro edifício no lugar. O material recolhido volta ao estoque.' : blocked ? 'A ruína está no território vivo do inimigo: derrube as torres, o forte ou o salão que o sustentam.' : 'Limpar a ruína inimiga conquista o terreno para o reino (madeira e pedra recolhidas vão ao estoque).'}`));
      const row = el('div', 'mpacts');
      row.appendChild(actBtn(icon('worker'), 'Limpar entulho', `${k.available().length} livres`, () => this.clear(b, sys), !!blocked || !k.available().length));
      body.appendChild(row);
    });
  }
  clear(b: Building, sys: BuildingSystem) {
    const k = this.k;
    const w = k.takeAvailable(b.pos);
    if (!w) return k.toasts.say('Nenhum trabalhador livre', 'worker');
    let set = this.clearing.get(b);
    if (!set) this.clearing.set(b, (set = new Set()));
    set.add(w);
    w.setRole(new RubbleRole(w, b, () => k.store, k.economy, this.g.fx, this.g.nav, (bb) => this.cleared(bb, sys), (ww) => {
      set!.delete(ww);
      ww.setRole(null);
      ww.goHome();
    }));
    k.toasts.say(`${w.name} vai limpar o entulho`, 'ruin');
    k.panel.close();
  }
  private cleared(b: Building, sys: BuildingSystem) {
    this.clearing.delete(b);
    const r = this.g.rivals;
    if (r) r.cleared('kingdom', b, sys);
    else sys.remove(b);
    this.k.toasts.say(`Terreno limpo: ${b.spec.name}`, 'ruin');
  }

  // ------------------------------------------------------------------ passo e salvamento
  /** embarque das catapultas: segue a operação de embarque do barco */
  private updateBoarding(dt: number) {
    const fl = this.g.campaign.fleet;
    for (let i = this.boarding.length - 1; i >= 0; i--) {
      const b = this.boarding[i];
      const { c, s } = b;
      b.t += dt;
      if (!c.alive || !s.alive || c.mode === 'aboard' || c.mode === 'hoist') {
        this.boarding.splice(i, 1);
        continue;
      }
      if (c.mode === 'boarding') continue;
      const op = fl.embarks.find((o) => o.ship === s);
      if (op) {
        const beach = op.site.beach;
        const d = Math.hypot(c.pos.x - beach.x, c.pos.z - beach.y);
        if (op.phase === 'embarcando' && !op.boat) c.embark(s, new THREE.Vector3(beach.x, 0, beach.y));
        else if (d > 6 && !c.speed && (b.t % 3) < dt) c.moveTo(beach.x, beach.y);
      } else if (c.crew.every((w) => w.dead || w.carrier?.obj === s.root)) {
        // tripulação a bordo: a catapulta sobe na margem mais próxima do casco
        const shore = fl.nearShore(s);
        if (shore && !c.embark(s, shore)) shore.set(0, 0, 0);
      }
      if (b.t > 300) {
        this.boarding.splice(i, 1);
        this.k.toasts.say(`${c.name}: o barco não encostou, embarque cancelado`, 'ship');
      }
    }
  }

  update(dt: number) {
    this.updateBoarding(dt);
    for (let i = this.jobs.length - 1; i >= 0; i--) {
      const j = this.jobs[i];
      j.crew = j.crew.filter((w) => !w.dead);
      if (!j.b.alive) {
        for (const w of j.crew) w.reserved = false;
        this.k.economy.refund(CATAPULT.cost);
        this.jobs.splice(i, 1);
        continue;
      }
      if (j.phase === 'gather') {
        j.wait += dt;
        const door = j.b.point('door');
        if (j.crew.every((w) => !w.moving && w.pos.distanceTo(door) < 8) || j.wait > 60) {
          j.phase = 'build';
          j.wait = 0;
        }
        continue;
      }
      j.t -= dt;
      j.wait -= dt;
      if (j.wait <= 0) {
        j.wait = 2.2;
        for (const w of j.crew) if (!w.moving) w.playAction('dig', undefined, 0.3, 1);
      }
      if (j.t > 0) continue;
      this.jobs.splice(i, 1);
      const yard = j.b.point('yard');
      const f = this.g.nav.nearestFree(yard.x, yard.z, 10) ?? new THREE.Vector2(yard.x, yard.z);
      const c = this.g.catapults.spawn(f.x, f.y, j.b.yaw + Math.PI, 'kingdom', j.crew);
      c.name = `Catapulta ${this.mine().length}`;
      this.k.toasts.say(`${c.name} pronta`, 'catapult');
    }
  }
  /** catapulta salva: tripulação tirada dos trabalhadores livres */
  restore(d: { x: number; z: number; yaw: number; hp: number; crew: number }) {
    const crew: Worker[] = [];
    for (let i = 0; i < d.crew; i++) {
      const w = this.k.takeAvailable(new THREE.Vector3(d.x, 0, d.z));
      if (!w) break;
      w.place(d.x + (i - 1) * 1.6, d.z - 1.5, 0);
      crew.push(w);
    }
    const c = this.g.catapults.spawn(d.x, d.z, d.yaw, 'kingdom', crew);
    c.hp = d.hp;
    c.name = `Catapulta ${this.mine().length}`;
  }
}
