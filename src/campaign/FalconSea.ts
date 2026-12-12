import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Ship } from '../naval/Ship';
import { ShipAI } from '../naval/NavalAI';
import { FALCON_LOOK, SHIP_SPECS, type ShipClass } from '../naval/ShipTypes';
import { Diplomacy } from '../combat/Factions';
import { el, icon, bar, costHtml } from '../ui/KingdomUI';

/** classes de guerra que a frota do reino precisa para o contra-ataque */
export type WarClass = 'caravel' | 'nau' | 'galleon';
export const WAR_CLASSES: WarClass[] = ['caravel', 'nau', 'galleon'];

/** O Mar do Falcão: valores do capítulo (toda a regulagem fica aqui) */
export const SEA = {
  /** Artilharia naval: pólvora com o enxofre da serra (sai da reserva da base avançada) + canhões fundidos */
  powder: { time: 60, sulfur: 20, cost: { iron: 80, coins: 300 } },
  /** frota mínima de guerra para a travessia */
  goal: { caravel: 2, nau: 2, galleon: 1 } as Record<WarClass, number>,
  /** patrulha do falcão: chega este tempo (s de jogo) depois do primeiro navio de guerra lançado */
  patrolDelay: 50,
  patrol: [
    { cls: 'caravel' as ShipClass, name: 'Garra', off: [0, 0] },
    { cls: 'caravel' as ShipClass, name: 'Bico de Ferro', off: [-26, -14] },
    { cls: 'nau' as ShipClass, name: 'Asa Negra', off: [24, -18] },
  ],
  /** entrada da baía (por onde a frota do falcão chegou) */
  start: { x: 226, z: -214 },
  /** navios de guerra do reino parados atacam sozinhos navios inimigos a até esta distância (m) */
  engageR: 170,
  /** reparo no Porto: navios de guerra a até `repairR` m da raiz do píer recuperam esta fração do casco por segundo */
  repairR: 80,
  repairRate: 0.006,
  /** presa da patrulha (moedas, uma única vez) */
  prize: 400,
  /** navio de carga e capitânia nunca afundam na escaramuça (içam a bandeira e ficam à deriva) */
  safeHp: 0.25,
};

export const SEA_TEXT = {
  intro: [
    'A carta da piloto mostra a ilha do falcão cortada por canais. O almirante foi claro: a frota que vocês venceram era só a de desembarque — a de guerra ficou em casa.',
    'Para atravessar o mar e entrar nos canais, o reino precisa de canhões. E canhões precisam de pólvora: o enxofre da serra de Branor, que a ilha não tem.',
  ],
  powderTitle: 'Artilharia Naval',
  powder: [
    'Os mestres da pólvora de Branor e os ferreiros do Porto fundiram os primeiros canhões do reino, com o enxofre da Estrada do Enxofre.',
    'O estaleiro agora lança caravelas, naus e galeões armados.',
  ],
  patrolCome: 'Velas bordô na entrada da baía: uma patrulha de guerra do falcão veio ver o que o reino está construindo',
  patrolTitle: 'Batismo de Fogo',
  patrolWon: [
    'A patrulha do falcão foi vencida na própria baía. Os marinheiros falam dos canhões do reino como se fossem trovões.',
    'Nos destroços, cartas de sinais e pólvora seca: o falcão vai saber que o reino tem dentes.',
  ],
  readyTitle: 'A Frota está Pronta',
  ready: [
    'Caravelas, naus e o galeão esperam junto ao Porto. A capitânia capturada vai à frente, com a piloto ao leme.',
    'Embarque as tropas e os cavalos na capitânia e nos navios de guerra, e dê a ordem de partida.',
  ],
  sail: 'A frota do reino levanta âncora rumo à Ilha do Falcão',
};

/** IA de fogo dos navios do jogador: fogo oportunista, nunca recua sozinha (a ordem é do jogador) */
export function playerShipAI(s: Ship, naval: Game['naval']) {
  if (!s.ai) {
    s.ai = new ShipAI(s, naval);
    s.ai.retreatAt = -1;
  }
  return s.ai;
}

/**
 * "O Mar do Falcão" (depois da Coroa Cativa, quando a piloto revela a rota): o reino monta uma marinha
 * de guerra para o contra-ataque à Ilha do Falcão — pesquisa de Artilharia Naval (enxofre da serra),
 * caravelas/naus/galeões com canhões no estaleiro da campanha, IA de fogo dos navios do reino, uma
 * patrulha de guerra do falcão que testa a baía (primeira batalha naval) e a partida da frota inteira
 * com a capitânia. A Ilha do Falcão (mar aberto e canais) é a etapa seguinte.
 */
export class FalconSea {
  stage: 'idle' | 'powder' | 'fleet' | 'ready' | 'gone' = 'idle';
  powder = false;
  powderT = -1;
  patrolState: 'none' | 'waiting' | 'fight' | 'beaten' = 'none';
  patrolT = 0;
  readonly patrol: Ship[] = [];
  private patrolHp: number[] = [];
  /** navios de guerra que partiram com a capitânia (próxima etapa) */
  voyageFleet: { cls: string; name: string; hp: number; crew: { kind: string; name: string; v?: string }[] }[] = [];
  private checkT = 0;
  private retarget = 0;
  private shown: string[] = [];

  constructor(private g: Game) {}

  private get cc() {
    return this.g.campaign.captive;
  }
  /** capítulo em curso: rota da piloto conhecida e a capitânia ainda no Porto */
  get on() {
    return this.g.campaign.active && this.cc.routeKnown && !this.cc.departed;
  }
  /** navios de guerra do reino (com canhões) */
  warships() {
    return this.g.kc.recruit.fleet.filter((s) => s.alive && s.guns.length > 0 && s.faction === 'kingdom');
  }
  count(cls: WarClass) {
    return this.warships().filter((s) => s.spec.cls === cls).length;
  }
  goalMet() {
    return WAR_CLASSES.every((c) => this.count(c) >= SEA.goal[c]);
  }
  get ready() {
    return this.stage === 'ready';
  }

  // ======================================================================== pesquisa
  canPowder() {
    const L = this.g.campaign.logistics;
    return this.on && !this.powder && this.powderT < 0 && L.sulfurStock >= SEA.powder.sulfur && this.g.kc.economy.canAfford(SEA.powder.cost);
  }
  startPowder() {
    if (!this.canPowder()) return false;
    const e = this.g.kc.economy;
    if (!e.spend(SEA.powder.cost)) return false;
    if (!this.g.campaign.logistics.spendSulfur(SEA.powder.sulfur)) {
      e.refund(SEA.powder.cost);
      return false;
    }
    this.powderT = SEA.powder.time;
    this.g.kc.toasts.say(`${SEA_TEXT.powderTitle}: iniciada`, 'cannon');
    this.g.saves.save();
    return true;
  }
  /** cartão da pesquisa no estaleiro (Porto) */
  renderShipyard(body: HTMLElement) {
    if (!this.on || this.powder) return;
    const L = this.g.campaign.logistics;
    const s = SEA.powder;
    const lack = L.sulfurStock < s.sulfur;
    const c = el('div', 'scard' + (this.powderT >= 0 ? ' srun' : ''), `<div class="sbody"><div class="cname">${icon('cannon')}${SEA_TEXT.powderTitle}</div>
      <div class="sben">Libera caravelas, naus e galeões com canhões</div>
      <div class="sdesc">Pólvora com o enxofre da serra (sai da reserva da base avançada) e canhões fundidos no Porto. Sem ela a frota do reino não enfrenta a marinha do falcão.</div>
      <div class="csub"><span class="cost${lack ? ' lack' : ''}">${icon('sulfur')}${s.sulfur}</span>${costHtml(s.cost, this.g.kc.economy)}<span class="cost">${icon('clock')}${s.time}s</span></div>
      ${this.powderT >= 0 ? bar(1 - this.powderT / s.time, `${Math.round((1 - this.powderT / s.time) * 100)}%`) : ''}
      ${lack && this.powderT < 0 ? `<div class="mpnote">${icon('sulfur')}Enxofre na base avançada: ${Math.floor(L.sulfurStock)} — traga mais pela Estrada do Enxofre</div>` : ''}</div>`);
    if (this.powderT < 0) {
      const b = el('button', 'cbtn', 'Pesquisar') as HTMLButtonElement;
      b.disabled = !this.canPowder();
      b.onclick = (e) => {
        e.stopPropagation();
        this.startPowder();
        this.g.kc.sheet.refresh();
      };
      c.querySelector('.sbody')!.appendChild(b);
    }
    const w = el('div', 'slist');
    w.appendChild(c);
    body.appendChild(w);
  }

  // ======================================================================== quadro
  update(dt: number) {
    if (!this.g.campaign.active) return;
    this.tickWarships(dt);
    if (!this.on) {
      this.tickPatrol(dt);
      return;
    }
    if (this.stage === 'idle') this.stage = this.powder ? 'fleet' : 'powder';
    if (this.powderT >= 0) {
      this.powderT -= dt;
      if (this.powderT < 0) {
        this.powderT = -1;
        this.powder = true;
        this.stage = 'fleet';
        this.card(SEA_TEXT.powderTitle, SEA_TEXT.powder, 'campaign/cc_frota.jpg');
        this.g.kc.sheet.refresh();
        this.g.saves.save();
      }
    }
    // patrulha: depois do primeiro navio de guerra lançado
    if (this.powder && this.patrolState === 'none' && this.warships().length) {
      this.patrolState = 'waiting';
      this.patrolT = SEA.patrolDelay;
    }
    if (this.patrolState === 'waiting' && !this.g.campaign.hasModal) {
      this.patrolT -= dt;
      if (this.patrolT <= 0) this.spawnPatrol();
    }
    this.tickPatrol(dt);
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      if (this.stage === 'fleet' && this.patrolState === 'beaten' && this.goalMet()) {
        this.stage = 'ready';
        this.card(SEA_TEXT.readyTitle, SEA_TEXT.ready, 'campaign/cc_carta_de_bordo.jpg');
        this.g.saves.save();
      }
      this.g.campaign.refreshTracker();
    }
  }

  /**
   * Navios de guerra do reino: fogo oportunista sempre; parados (sem rota do jogador) atacam o navio
   * inimigo mais próximo dentro de `engageR`; sem inimigos voltam a esperar ordens.
   */
  private tickWarships(dt: number) {
    const naval = this.g.naval;
    const hostile = naval.ships.filter((e) => e.alive && !e.struck && Diplomacy.hostile(e.faction, 'kingdom'));
    const fleet = this.g.campaign.fleet;
    for (const s of this.warships()) {
      const ai = playerShipAI(s, naval);
      if (ai.order.kind === 'engage' && (!ai.enemy || !ai.enemy.alive)) {
        ai.enemy = null;
        ai.order = { kind: 'hold' };
        if (!s.navigating) s.holdHeading = null;
      }
      if (ai.manual > 0 && !s.navigating) ai.manual -= dt;
      if (ai.order.kind === 'hold' && ai.manual <= 0 && !s.navigating && hostile.length && !fleet.isBusy(s)) {
        // patrulha do falcão na baía: os navios de guerra parados saem ao encontro dela, a qualquer distância
        let best: Ship | null = null, bd = this.patrolState === 'fight' ? 1e9 : SEA.engageR;
        for (const e of hostile) {
          const d = Math.hypot(e.x - s.x, e.z - s.z);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) {
          ai.enemy = best;
          ai.order = { kind: 'engage' };
        }
      }
      ai.update(dt);
      // reparo junto ao Porto: fora de combate, o estaleiro remenda o casco e apaga o fogo
      if (ai.order.kind !== 'engage' && s.hp < s.spec.hp) {
        const root = this.g.kc.buildings.port.pierRoot();
        if (Math.hypot(s.x - root.x, s.z - root.z) < SEA.repairR) {
          s.hp = Math.min(s.spec.hp, s.hp + s.spec.hp * SEA.repairRate * dt);
          s.fire = Math.max(0, s.fire - dt * 0.2);
        }
      }
    }
  }

  private spawnPatrol(n = SEA.patrol.length) {
    const g = this.g, st = SEA.start;
    this.patrolState = 'fight';
    const toBay = Math.atan2(158 - st.x, -138 - st.z);
    const fx = Math.sin(toBay), fz = Math.cos(toBay);
    SEA.patrol.slice(0, n).forEach((p, i) => {
      const [r, f] = p.off;
      let x = st.x + fz * r + fx * f, z = st.z - fx * r + fz * f;
      const ok = g.naval.nav.nearestOk(x, z, SHIP_SPECS[p.cls], 40);
      if (ok) {
        x = ok.x;
        z = ok.y;
      }
      const s = g.naval.spawn(p.cls, 'invaders', x, z, toBay, p.name, FALCON_LOOK);
      if (this.patrolHp[i] !== undefined) s.hp = s.spec.hp * this.patrolHp[i];
      const ai = new ShipAI(s, g.naval);
      ai.retreatAt = 0.3;
      ai.home.set(st.x, st.z);
      ai.order = { kind: 'engage' };
      s.ai = ai;
      this.patrol.push(s);
    });
    this.patrolHp = [];
    this.protect(true);
    g.kc.toasts.say(SEA_TEXT.patrolCome, 'ship', true);
    g.sfx.chime?.();
  }
  /** capitânia e navio de carga não afundam na escaramuça da baía */
  private protect(on: boolean) {
    const flag = this.cc.fleet.find((f) => f.role === 'flagship')?.ship;
    const trader = this.g.kc.trader.ship;
    for (const s of [flag, trader]) if (s) s.minHp = on ? Math.max(s.minHp, s.spec.hp * SEA.safeHp) : s.minHp;
  }
  private tickPatrol(dt: number) {
    if (this.patrolState !== 'fight') return;
    // alvo da patrulha: os navios de guerra do reino primeiro; os rendidos/protegidos ficam por último
    this.retarget -= dt;
    const war = this.warships();
    for (const s of [...this.patrol]) {
      if (s.alive && s.ai && s.ai.order.kind === 'engage' && this.retarget <= 0) {
        const cands = war.length ? war : this.g.naval.ships.filter((e) => e.alive && e.faction === 'kingdom' && !(e.minHp > 0 && e.hp <= e.minHp + 1));
        let best: Ship | null = null, bd = 1e9;
        for (const e of cands) {
          const d = Math.hypot(e.x - s.x, e.z - s.z);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best && best !== s.ai.enemy) s.ai.enemy = best;
      }
      if (s.alive) s.ai?.update(dt);
      const gone = s.state === 'sunk';
      // em retirada: some na entrada da baía fora da vista da câmera
      const fled = s.alive && s.ai?.order.kind === 'retreat' && Math.hypot(s.x - SEA.start.x, s.z - SEA.start.z) < 40 && !this.onScreen(s);
      if (gone || fled) {
        if (fled) this.g.naval.remove(s);
        this.patrol.splice(this.patrol.indexOf(s), 1);
      }
    }
    if (this.retarget <= 0) this.retarget = 4;
    if (!this.patrol.some((s) => s.alive && !(s.ai?.order.kind === 'retreat'))) {
      // os que fogem não voltam: a baía é do reino
      for (const s of this.patrol) if (s.alive && s.ai) s.ai.order = { kind: 'retreat', x: SEA.start.x, z: SEA.start.z };
      if (!this.patrol.some((s) => s.alive && s.ai?.order.kind !== 'retreat')) this.patrolBeaten();
    }
  }
  private patrolBeaten() {
    if (this.patrolState === 'beaten') return;
    this.patrolState = 'beaten';
    this.protect(false);
    this.g.kc.economy.coins += SEA.prize;
    this.g.kc.economy.changed();
    this.card(SEA_TEXT.patrolTitle, [...SEA_TEXT.patrolWon, `Presa: +${SEA.prize} moedas.`], 'campaign/cc_frota.jpg');
    this.g.saves.save();
  }
  private onScreen(s: Ship) {
    const cam = this.g.rts.camera;
    const v = new THREE.Vector3(s.x, 2, s.z).project(cam);
    return Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && v.z < 1;
  }

  private card(title: string, lines: string[], art: string) {
    if (this.shown.includes(title)) return;
    this.shown.push(title);
    const n = el('div', 'ccard', `<div class="cart"><img src="${art}" alt=""></div><div class="cinfo"><small>O Mar do Falcão</small><h2>${title}</h2>${lines.map((p) => `<p>${p}</p>`).join('')}<div class="cbtns"></div></div>`);
    const close = this.g.campaign.open(n);
    const b = el('button', 'tbtn primary', 'Continuar');
    b.onclick = () => close();
    n.querySelector('.cbtns')!.appendChild(b);
  }

  // ======================================================================== partida
  /** a frota de guerra acompanha a capitânia até a entrada da baía */
  sailAll(st: { x: number; z: number } = SEA.start) {
    this.warships().forEach((s, i) => {
      const a = (i / Math.max(1, this.warships().length)) * Math.PI * 2;
      s.ai && (s.ai.order = { kind: 'hold' });
      s.goTo(st.x + Math.cos(a) * 22, st.z + Math.sin(a) * 22, undefined, 14);
    });
  }
  /** fim do capítulo: navios de guerra e quem está a bordo seguem viagem (guardados para a próxima etapa) */
  departAll() {
    this.voyageFleet = this.warships().map((s) => {
      const crew = s.aboard.map((a) => a.unit as { kind: string; name: string; dead?: boolean; avatar: { variant?: string }; carrier: unknown }).filter((u) => !u.dead).map((u) => ({ kind: u.kind, name: u.name, v: u.avatar.variant }));
      for (const a of s.aboard) {
        const u = a.unit as Parameters<Game['units']['remove']>[0];
        u.carrier = null;
        this.g.units.remove(u);
      }
      s.aboard.length = 0;
      return { cls: s.spec.cls, name: s.name, hp: s.hpFrac, crew };
    });
    for (const s of this.warships()) {
      const f = this.g.kc.recruit.fleet;
      f.splice(f.indexOf(s), 1);
      this.g.naval.remove(s);
    }
    this.stage = 'gone';
  }

  // ======================================================================== rastreador
  steps(): { text: string; done: boolean }[] {
    const out: { text: string; done: boolean }[] = [];
    const L = this.g.campaign.logistics;
    out.push({ text: this.powder ? 'Artilharia naval pesquisada' : this.powderT >= 0 ? `Artilharia naval: ${Math.round((1 - this.powderT / SEA.powder.time) * 100)} %` : `Pesquise a Artilharia naval no estaleiro do Porto (enxofre ${Math.floor(L.sulfurStock)}/${SEA.powder.sulfur})`, done: this.powder });
    const fleet = WAR_CLASSES.map((c) => `${Math.min(this.count(c), SEA.goal[c])}/${SEA.goal[c]} ${SHIP_NAMES[c]}`).join(' · ');
    out.push({ text: `Frota de guerra: ${fleet}`, done: this.goalMet() });
    if (this.patrolState === 'waiting') out.push({ text: `Patrulha do falcão à vista em ${Math.ceil(this.patrolT)} s`, done: false });
    if (this.patrolState === 'fight') out.push({ text: `Vença a patrulha do falcão na baía (${this.patrol.filter((s) => s.alive).length} navios)`, done: false });
    if (this.patrolState === 'beaten') out.push({ text: 'Patrulha do falcão vencida', done: true });
    if (this.ready) out.push({ text: 'Embarque tropas e toque na capitânia para partir', done: false });
    return out;
  }

  // ======================================================================== salvamento
  serialize() {
    if (this.stage === 'idle' && !this.powder && !this.voyageFleet.length) return undefined;
    return {
      stage: this.stage,
      powder: this.powder,
      powderT: this.powderT,
      patrol: this.patrolState,
      patrolT: this.patrolT,
      patrolHp: this.patrolState === 'fight' ? this.patrol.filter((s) => s.alive).map((s) => s.hpFrac) : [],
      voyage: this.voyageFleet,
      shown: this.shown,
    };
  }
  load(d: ReturnType<FalconSea['serialize']>) {
    if (!d) return;
    this.stage = d.stage;
    this.powder = d.powder;
    this.powderT = d.powderT;
    this.patrolT = d.patrolT;
    this.voyageFleet = d.voyage ?? [];
    this.shown = d.shown ?? [];
    this.patrolState = d.patrol;
    // patrulha interrompida: volta à baía com o casco gravado (os afundados não voltam)
    if (d.patrol === 'fight') {
      if (!d.patrolHp.length) this.patrolState = 'beaten';
      else {
        this.patrolHp = d.patrolHp;
        this.spawnPatrol(d.patrolHp.length);
      }
    }
  }
}

const SHIP_NAMES: Record<WarClass, string> = { caravel: 'caravelas', nau: 'naus', galleon: 'galeão' };
