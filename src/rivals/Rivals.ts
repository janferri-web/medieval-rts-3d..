import * as THREE from 'three';
import type { Game } from '../core/Game';
import { RivalKingdom } from './RivalKingdom';
import { RIVALS, DIFFICULTY, DEFENSE, DIFF_NAME, RIVAL_DEF, Difficulty, RivalId } from './RivalConfig';
import { Territory } from '../game/Territory';
import { Building, Port } from '../buildings/Building';
import type { BuildingSystem } from '../buildings/BuildingSystem';
import { Diplomacy } from '../combat/Factions';
import type { FactionId } from '../combat/Targets';
import type { Unit } from '../units/Unit';
import type { Catapult } from '../units/Catapult';
import { CATAPULT } from '../units/Catapult';
import { Soldier } from '../units/Soldier';
import { RESEARCH, UPGRADES } from '../game/Kingdom';

/** multiplicadores do reino do jogador (antes de os rivais entrarem na conta) */
let BASE_MUL: { atk: (s: Soldier) => number; def: (s: Soldier) => number } | null = null;
import type { CharacterVariant } from '../units/CharacterAssets';
import { el, icon } from '../ui/KingdomUI';

const _v = new THREE.Vector3();

/**
 * Reinos Rivais: o jogador e dois reinos controlados pelo computador (Aldeia da Areia ao norte,
 * Reino do Falcão na baía nordeste da Chapada) disputam o mapa. Cada rival tem economia, edifícios,
 * território e exército próprios (`RivalKingdom`). Trégua inicial com o jogador (`grace` da
 * dificuldade) e entre os rivais (`RIVALS.rivalWar`); depois, levas de ataque cada vez maiores.
 * Torres, Fortes e Salões de todos os reinos atiram flechas nos inimigos ao alcance.
 */
export class Rivals {
  difficulty: Difficulty = 'normal';
  /** relógio da partida (s de jogo ativo) */
  time = 0;
  readonly kingdoms: RivalKingdom[] = [];
  readonly territory: Territory;
  readonly riders: Unit[] = [];
  outcome: 'won' | 'lost' | null = null;
  private defT = new Map<number, number>();
  private rings: THREE.InstancedMesh;
  private ringColor = new THREE.Color();
  private uiT = 0;
  private chip: HTMLElement | null = null;
  private warned = new Set<string>();
  private lostT = 0;
  /** registro (para a simulação de teste): eventos com o instante */
  readonly log: string[] = [];

  constructor(private g: Game) {
    this.territory = new Territory(g.world, () => this.realms());
    g.scene.add(this.territory.group);
    const geo = new THREE.RingGeometry(0.62, 0.8, 24).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false });
    this.rings = new THREE.InstancedMesh(geo, mat, 320);
    this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(320 * 3), 3);
    this.rings.count = 0;
    this.rings.frustumCulled = false;
    this.rings.renderOrder = 3;
    g.scene.add(this.rings);
    // melhorias do Ferreiro de cada reino rival (as do jogador continuam com o reino do jogador)
    const base = (BASE_MUL ??= { atk: Soldier.atkMul, def: Soldier.defMul });
    Soldier.atkMul = (s) => this.get(s.faction)?.atkMul(s) ?? base.atk(s);
    Soldier.defMul = (s) => this.get(s.faction)?.defMul() ?? base.def(s);
  }

  get active() {
    return this.kingdoms.length > 0;
  }
  get diff() {
    return DIFFICULTY[this.difficulty];
  }
  /** todos os reinos com o próprio sistema de edifícios */
  realms(): { faction: FactionId; sys: BuildingSystem; color: THREE.Color }[] {
    const out: { faction: FactionId; sys: BuildingSystem; color: THREE.Color }[] = [{ faction: 'kingdom', sys: this.g.kc.buildings, color: this.g.kingdomColor }];
    for (const k of this.kingdoms) out.push({ faction: k.faction, sys: k.sys, color: k.color });
    return out;
  }
  get(id: FactionId) {
    return this.kingdoms.find((k) => k.id === id) ?? null;
  }

  // ------------------------------------------------------------------ início
  /** começa a partida: carrega os personagens do falcão, funda os dois reinos e define as tréguas */
  async start(difficulty: Difficulty, fresh = true) {
    const g = this.g;
    this.difficulty = difficulty;
    // infantaria e marinheiras do falcão (e o escudo do kit cc)
    try {
      await g.campaign.captive.ensure();
    } catch (e) {
      console.warn('Reinos Rivais: kit do falcão', e);
    }
    for (const id of ['areia', 'falcao'] as RivalId[]) {
      const k = new RivalKingdom(g, id, this);
      if (!k.found(fresh)) {
        k.sys.group.removeFromParent();
        continue;
      }
      this.kingdoms.push(k);
      this.territory.setColor(id, new THREE.Color(RIVAL_DEF[id].ring));
    }
    this.territory.setColor('kingdom', g.kingdomColor);
    g.combat.rivalsOn = true;
    this.setPeace();
    this.territory.refresh();
    this.makeChip();
    if (fresh) {
      const m = Math.round(this.diff.grace / 60);
      this.say('valerius', `Majestade, dois reinos disputam estas terras: a Aldeia da Areia, ao norte, e o Reino do Falcão, na baía da Chapada. Temos cerca de ${m} minutos antes que nos ataquem. Erga o Salão, o Quartel e as torres.`, 'rivals.start');
    }
    this.note('início', `${this.kingdoms.map((k) => k.def.name).join(', ')} · ${DIFF_NAME[difficulty]}`);
  }
  private setPeace() {
    Diplomacy.now = this.time;
    Diplomacy.setPeace('kingdom', 'areia', this.diff.grace);
    Diplomacy.setPeace('kingdom', 'falcao', this.diff.grace + 90);
    Diplomacy.setPeace('areia', 'falcao', RIVALS.rivalWar);
  }

  // ------------------------------------------------------------------ passo
  update(dt: number) {
    if (!this.active) return;
    this.time += dt;
    Diplomacy.now = this.time;
    Building.now = this.time;
    for (const k of this.kingdoms) k.update(dt);
    for (const s of this.kingdoms) s.sys.update(dt, this.g.naval.fx);
    this.defenses(dt);
    // fim da trégua: aviso uma vez
    if (this.time > this.diff.grace && !this.warned.has('grace')) {
      this.warned.add('grace');
      this.say('valerius', 'A trégua acabou. Os reinos rivais podem marchar contra nós a qualquer momento.', 'rivals.grace');
      this.note('trégua', 'fim da trégua com o jogador');
    }
    if (this.time > RIVALS.rivalWar && !this.warned.has('rivalWar')) {
      this.warned.add('rivalWar');
      this.g.kc.toasts.say('A Areia e o Falcão estão em guerra entre si', 'sword');
      this.note('guerra', 'Areia × Falcão');
    }
    const cam = this.g.camera.position;
    for (let i = this.riders.length - 1; i >= 0; i--) {
      const r = this.riders[i] as unknown as { dead: boolean; horse: { setLod(d: number): void; root: THREE.Object3D } };
      if (r.dead) {
        this.riders.splice(i, 1);
        continue;
      }
      r.horse.setLod(cam.distanceTo(r.horse.root.position));
    }
    this.checkOutcome(dt);
    this.updateRings();
    if ((this.uiT -= dt) <= 0) {
      this.uiT = 1;
      this.refreshChip();
    }
  }

  /** anéis coloridos sob as unidades dos rivais (leitura de quem é quem) */
  private updateRings() {
    const m = new THREE.Matrix4();
    let n = 0;
    const units = this.g.units.units;
    for (const u of units) {
      if (n >= 320) break;
      if (u.dead || (u.faction !== 'areia' && u.faction !== 'falcao') || u.carrier) continue;
      if (!u.avatar.root.visible) continue;
      const k = this.get(u.faction);
      if (!k) continue;
      const mounted = (u as unknown as { mounted?: boolean }).mounted;
      const s = mounted ? 1.9 : u.kind === 'worker' ? 0.75 : 1;
      m.makeScale(s, 1, s).setPosition(u.pos.x, this.g.world.groundAt(u.pos.x, u.pos.z) + 0.06, u.pos.z);
      this.rings.setMatrixAt(n, m);
      this.rings.setColorAt(n, this.ringColor.set(k.def.ring));
      n++;
    }
    this.rings.count = n;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------ defesas
  /** torres, fortes e salões de todos os reinos atiram flechas nos inimigos ao alcance */
  private defenses(dt: number) {
    const g = this.g;
    for (const { faction, sys } of this.realms()) {
      for (const b of sys.buildings) {
        const d = DEFENSE[b.spec.id as keyof typeof DEFENSE];
        if (!d || !b.alive || !b.done) continue;
        let t = (this.defT.get(b.id) ?? Math.random() * d.every) - dt;
        if (t > 0) {
          this.defT.set(b.id, t);
          continue;
        }
        t = d.every;
        this.defT.set(b.id, t);
        const top = b.point('top', _v.set(0, 0, 0));
        if (!b.local.points.top) top.set(b.pos.x, b.pos.y + b.spec.h * 0.75, b.pos.z);
        let best: Unit | null = null, bd = d.range;
        for (const u of g.units.units) {
          if (u.dead || u.carrier || !Diplomacy.hostile(u.faction, faction)) continue;
          // trabalhadores só em guerra declarada entre reinos (nunca civis de outras facções)
          if (u.kind === 'worker' && !(u.faction === 'kingdom' || u.faction === 'areia' || u.faction === 'falcao')) continue;
          const dd = Math.hypot(u.pos.x - b.pos.x, u.pos.z - b.pos.z);
          if (dd < bd) {
            bd = dd;
            best = u;
          }
        }
        if (!best) continue;
        for (let i = 0; i < d.arrows; i++) {
          const from = top.clone().add(new THREE.Vector3((i - 1) * 1.2, 0, (i % 2) * 0.8));
          const aim = best.pos.clone().setY(best.pos.y + 1.1);
          g.naval.launchArrow(from, aim, b, faction, d.dmg, false, 0.035);
        }
      }
    }
  }

  // ------------------------------------------------------------------ apoio à IA
  /** direção (unitária) do vizinho mais próximo, para posicionar torres e forte */
  threatDir(k: RivalKingdom) {
    let best: THREE.Vector3 | null = null, bd = 1e9;
    for (const o of this.centers()) {
      if (o.faction === k.faction) continue;
      const d = Math.hypot(o.p.x - k.def.center.x, o.p.z - k.def.center.z);
      if (d < bd) {
        bd = d;
        best = o.p;
      }
    }
    const v = new THREE.Vector3((best?.x ?? 0) - k.def.center.x, 0, (best?.z ?? 0) - k.def.center.z);
    return v.lengthSq() ? v.normalize() : v.set(1, 0, 0);
  }
  /** centro de cada reino vivo (Salão, senão Porto, senão Forte) */
  centers(): { faction: FactionId; p: THREE.Vector3 }[] {
    const out: { faction: FactionId; p: THREE.Vector3 }[] = [];
    const kc = this.g.kc;
    const ph = kc.buildings.hall;
    const pb = ph?.alive ? ph : kc.buildings.port?.alive ? kc.buildings.port : kc.buildings.buildings.find((b) => b.alive && b.done);
    if (pb) out.push({ faction: 'kingdom', p: pb.pos });
    for (const k of this.kingdoms) {
      if (k.eliminated) continue;
      const b = k.hall?.alive ? k.hall : k.port?.alive ? k.port : k.sys.buildings.find((x) => x.alive && x.done);
      out.push({ faction: k.faction, p: b ? b.pos : new THREE.Vector3(k.def.center.x, 0, k.def.center.z) });
    }
    return out;
  }
  /** força aproximada de um reino (soldados) */
  strength(f: FactionId) {
    let n = 0;
    for (const u of this.g.units.units) if (!u.dead && u.faction === f && u.kind !== 'worker') n++;
    return n;
  }
  /** alvo da próxima leva: um reino hostil agora (fora da trégua), preferindo o mais perto e o mais fraco */
  pickTarget(k: RivalKingdom): FactionId | null {
    let best: FactionId | null = null, bs = 1e9;
    const me = k.def.center;
    for (const o of this.centers()) {
      if (o.faction === k.faction || !Diplomacy.hostile(o.faction, k.faction)) continue;
      const d = Math.hypot(o.p.x - me.x, o.p.z - me.z);
      // alterna os alvos pela distância e pela vez (sem preferir o mais fraco: ninguém é esmagado sempre);
      // reino já atacado por outra leva pesa menos
      const busy = this.kingdoms.some((o2) => o2 !== k && o2.wave?.target === o.faction) ? 90 : 0;
      const s = d * 0.6 + ((k.waves + (o.faction === 'kingdom' ? 0 : 1)) % 2) * 160 + busy;
      if (s < bs) {
        bs = s;
        best = o.faction;
      }
    }
    return best;
  }
  /** destino da leva: o edifício inimigo mais próximo do atacante (marcha pela borda do reino) */
  targetPoint(k: RivalKingdom, f: FactionId): THREE.Vector3 | null {
    const c = this.centers().find((o) => o.faction === f);
    if (!c) return null;
    const from = k.rally;
    let best: Building | null = null, bd = 1e9;
    for (const b of this.systemOf(f)?.buildings ?? []) {
      if (!b.alive) continue;
      const d = Math.hypot(b.pos.x - from.x, b.pos.z - from.z) * 0.6 + Math.hypot(b.pos.x - c.p.x, b.pos.z - c.p.z) * 0.4;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    const p = best ? best.edgePoint(from.x, from.z) : c.p.clone();
    // ponto de reunião a ~18 m da parede, do lado de quem chega
    const dx = from.x - p.x, dz = from.z - p.z, L = Math.hypot(dx, dz) || 1;
    return new THREE.Vector3(p.x + (dx / L) * 18, 0, p.z + (dz / L) * 18);
  }
  systemOf(f: FactionId): BuildingSystem | null {
    if (f === 'kingdom') return this.g.kc.buildings;
    return this.get(f)?.sys ?? null;
  }
  nearestEnemyBuilding(f: FactionId, c: THREE.Vector3, r: number, prefer: FactionId): Building | null {
    let best: Building | null = null, bd = r;
    for (const b of this.g.allBuildings()) {
      if (!b.alive || b.state === 'ruin' || !Diplomacy.hostile(b.faction, f)) continue;
      const d = b.edgeDist(c.x, c.z) * (b.faction === prefer ? 1 : 1.4);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  /** catapulta de um rival: tripulação tirada dos trabalhadores livres, nasce no pátio da oficina */
  buildCatapult(k: RivalKingdom, ws: Building | null, at?: THREE.Vector3): Catapult | null {
    const g = this.g;
    const cat = g.catapults;
    const free = k.workers.filter((w) => w.available && !w.dead);
    if (free.length < CATAPULT.crew || k.workers.length - CATAPULT.crew < 4) return null;
    const crew = free.slice(0, CATAPULT.crew);
    const p = at ?? (ws ? ws.point('yard') : k.rally);
    const f = g.nav.nearestFree(p.x, p.z, 10);
    if (!f) return null;
    for (const w of crew) k.workers.splice(k.workers.indexOf(w), 1);
    const c = cat.spawn(f.x, f.y, ws ? ws.yaw : 0, k.faction, crew);
    c.name = `Catapulta (${k.def.short})`;
    return c;
  }

  /** pilhas visíveis do armazém do rival seguem o estoque */
  refreshPiles(k: RivalKingdom) {
    const e = k.economy;
    const food = e.stock.potato + e.stock.quinoa + e.stock.barley + e.stock.fava + e.stock.milk + e.stock.millet + e.stock.sorghum + e.stock.dates;
    const hall = k.hall?.alive && k.hall.done ? k.hall.castle : null;
    if (hall) {
      hall.setPile('wood', e.stock.wood);
      hall.setPile('gold', e.stock.gold);
      hall.setPile('iron', e.stock.iron);
      hall.setPile('clay', e.stock.clay);
      hall.setPile('food', food);
      if (k.port?.alive) k.port.refreshPiles({ wood: 0, gold: 0, iron: 0, clay: 0, food: 0, wool: 0, manure: 0 });
    } else if (k.port?.alive) k.port.refreshPiles({ wood: e.stock.wood, gold: e.stock.gold, iron: e.stock.iron, clay: e.stock.clay, food, wool: 0, manure: 0 });
  }

  // ------------------------------------------------------------------ eventos
  /** ruína limpa: some do mapa; ruína inimiga limpa por um reino vira território dele */
  cleared(by: FactionId, b: Building, sys: BuildingSystem) {
    sys.remove(b);
    if (sys.faction !== by) {
      this.territory.conquer(by, b.pos.x, b.pos.z, Math.max(18, Math.hypot(b.spec.w, b.spec.d) * 1.2));
      if (by === 'kingdom') this.g.kc.toasts.say(`Terreno conquistado: ${b.spec.name}`, 'territory');
      this.note('conquista', `${by} limpou ${b.spec.name} de ${sys.faction}`);
    }
    this.territory.refresh();
  }
  onBuildingLost(f: FactionId, b: Building) {
    this.note('ruína', `${f} perdeu ${b.spec.name}`);
    this.territory.refresh();
    const k = this.get(f);
    if (k && (b.spec.id === 'hall' || b instanceof Port)) this.g.kc.toasts.say(`${k.def.name}: ${b.spec.name} destruído`, 'ruin');
  }
  /** edifício do jogador caiu (chamado pelo controlador) */
  playerLost(b: Building) {
    this.note('ruína', `kingdom perdeu ${b.spec.name}`);
    this.territory.refresh();
    if (b.spec.id === 'hall') this.say('valerius', 'O Salão Real caiu! Reúna os trabalhadores para limpar o entulho e reerguê-lo, ou perderemos o reino.', 'rivals.hall');
  }
  onWave(k: RivalKingdom, target: FactionId, n: number) {
    this.note('leva', `${k.id} → ${target} (${n})`);
    if (target === 'kingdom') this.say('valerius', `${k.def.name} marcha contra nós com ${n} ${n > 1 ? 'homens' : 'homem'}. Prepare as defesas!`, 'rivals.wave');
    else this.g.kc.toasts.say(`${k.def.name} ataca ${this.get(target)?.def.name ?? 'um rival'} (${n})`, 'sword');
  }
  /** o jogador ataca um reino em trégua: a trégua acaba (com aviso) */
  breakTruce(f: FactionId) {
    const k = this.get(f);
    if (!k || !Diplomacy.atPeace('kingdom', f)) return;
    Diplomacy.setPeace('kingdom', f, 0);
    this.note('trégua', `rompida pelo reino com ${f}`);
    this.g.kc.toasts.say(`Trégua com ${k.def.name} rompida`, 'sword');
  }
  onRetreat(k: RivalKingdom) {
    this.note('recuo', k.id);
    this.g.kc.toasts.say(`${k.def.name} recua`, 'back');
  }
  onEliminated(k: RivalKingdom) {
    this.note('eliminado', k.id);
    this.say('aldren', `${k.def.name} caiu. Suas terras estão abertas para quem as tomar.`, 'rivals.fall');
  }

  private checkOutcome(dt: number) {
    if (this.outcome) return;
    if (this.kingdoms.length && this.kingdoms.every((k) => k.eliminated)) return this.finish('won');
    const kc = this.g.kc;
    const base = kc.buildings.buildings.some((b) => b.alive && b.done && (b.spec.id === 'hall' || b.spec.id === 'fort' || b instanceof Port));
    // sem Salão, Forte nem Porto de pé (e nenhum Salão/Forte em obra) por 45 s: o reino caiu
    const rebuilding = kc.buildings.buildings.some((b) => b.alive && b.state === 'building' && (b.spec.id === 'hall' || b.spec.id === 'fort'));
    this.lostT = !base && !rebuilding ? this.lostT + dt : 0;
    if (this.lostT > 45) this.finish('lost');
  }
  private finish(o: 'won' | 'lost') {
    this.outcome = o;
    this.note('fim', o);
    const kc = this.g.kc;
    const won = o === 'won';
    kc.panel.open('rivals:end', won ? 'Vitória' : 'Derrota', icon(won ? 'crown' : 'ruin'), 1, 1, won ? 'Os reinos rivais caíram' : 'O reino caiu', (b) => {
      b.appendChild(el('div', 'mpnote', won ? `${icon('crown')}A Aldeia da Areia e o Reino do Falcão foram derrotados. As terras são do Reino.` : `${icon('ruin')}Sem Salão, Porto nem Forte de pé, o reino não resiste.`));
      b.appendChild(el('div', 'mpnote', `${icon('clock')}${fmtTime(this.time)} de jogo · ${DIFF_NAME[this.difficulty]}`));
    });
  }

  private say(who: 'aldren' | 'valerius', text: string, topic: string) {
    this.g.storm?.advisors.say(who, text, topic);
  }
  /** registro de eventos para depuração e para a simulação */
  note(kind: string, text: string) {
    this.log.push(`${fmtTime(this.time)} ${kind}: ${text}`);
    if (this.log.length > 400) this.log.shift();
  }

  // ------------------------------------------------------------------ interface
  private makeChip() {
    if (this.chip || typeof document === 'undefined') return;
    const c = document.createElement('button');
    c.className = 'rrchip';
    c.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openPanel();
    });
    document.getElementById('hud')?.appendChild(c) ?? document.body.appendChild(c);
    this.chip = c;
  }
  private refreshChip() {
    const c = this.chip;
    if (!c) return;
    const parts: string[] = [];
    for (const k of this.kingdoms) {
      const st = k.eliminated ? 'caído' : Diplomacy.hostile('kingdom', k.faction) ? `${k.soldiers().length}` : fmtTime(Math.max(0, (Diplomacy.peace[Diplomacy.pairKey('kingdom', k.faction)] ?? 0) - this.time));
      parts.push(`<span class="rrk${k.eliminated ? ' dead' : ''}" style="--c:${k.def.ring}">${icon(k.eliminated ? 'ruin' : Diplomacy.hostile('kingdom', k.faction) ? 'sword' : 'clock')}${st}</span>`);
    }
    const html = parts.join('');
    if (c.innerHTML !== html) c.innerHTML = html;
  }
  openPanel() {
    const kc = this.g.kc;
    kc.panel.open('rivals', 'Reinos Rivais', icon('territory'), 1, 1, DIFF_NAME[this.difficulty], (b) => {
      for (const k of this.kingdoms) {
        const row = el('div', 'rrrow');
        const peace = Diplomacy.peace[Diplomacy.pairKey('kingdom', k.faction)] ?? 0;
        const state = k.eliminated ? 'Derrotado' : Diplomacy.hostile('kingdom', k.faction) ? (k.wave?.target === 'kingdom' ? 'Marchando contra nós' : k.wave ? `Atacando ${this.get(k.wave.target)?.def.short ?? ''}` : 'Em guerra') : `Trégua: ${fmtTime(Math.max(0, peace - this.time))}`;
        const studied = [...k.done].map((id) => (RESEARCH as Record<string, { name: string }>)[id]?.name ?? (UPGRADES as Record<string, { name: string }>)[id]?.name ?? id);
        row.innerHTML = `<b style="color:${k.def.ring}">${k.def.name}</b><span>${state}</span><span>${icon('people')}${k.population()} ${icon('sword')}${k.soldiers().length} ${icon('house')}${k.sys.buildings.filter((x) => x.alive).length} ${icon('catapult')}${k.siege.length} ${icon('crown')}${Math.round(k.satisfaction())}%</span>${studied.length ? `<small>${studied.join(' · ')}</small>` : ''}`;
        b.appendChild(row);
      }
      const t = el('div', 'mpacts');
      const btn = el('button', 'mpbtn', `${icon('territory')}Mostrar território`);
      btn.addEventListener('click', () => {
        this.territory.show(!this.territory.group.visible);
        this.territory.refresh();
      });
      t.appendChild(btn);
      b.appendChild(t);
    });
  }

  // ------------------------------------------------------------------ salvamento
  serialize() {
    return {
      difficulty: this.difficulty,
      time: Math.round(this.time),
      outcome: this.outcome,
      warned: [...this.warned],
      territory: this.territory.serialize(),
      kingdoms: this.kingdoms.map((k) => k.serialize()),
    };
  }
  async load(d: ReturnType<Rivals['serialize']>) {
    this.time = d.time;
    await this.start(d.difficulty, false);
    this.outcome = d.outcome;
    for (const w of d.warned) this.warned.add(w);
    for (const kd of d.kingdoms) this.get(kd.id)?.load(kd);
    this.territory.load(d.territory);
    this.setPeace();
    Diplomacy.now = this.time;
    this.territory.refresh();
  }

  /** variantes usadas pelos rivais (pré-carga) */
  static variants(): CharacterVariant[] {
    return ['espadachim', 'lanceiro', 'arqueiro', 'cc_infantaria', 'cc_marinheira'];
  }
}

export function fmtTime(s: number) {
  s = Math.max(0, Math.round(s));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
