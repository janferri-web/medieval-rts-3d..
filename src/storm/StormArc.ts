import * as THREE from 'three';
import type { Game } from '../core/Game';
import { StormFX } from './StormFX';
import { StormBlade } from './StormBlade';
import { Tribe, RaidKind } from './Tribe';
import { WolfPack } from './Wolves';
import { STORM } from './StormConfig';
import { Diplomacy } from '../combat/Factions';
import { Soldier } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { Target } from '../combat/Targets';
import { Advisors, Tracker, portrait } from '../ui/Advisors';
import { icon } from '../ui/Icons';
import { studyArt } from '../ui/StudyArt';
import { TRIBE, AERALITE_SITE } from '../world/MapConfig';
import type { Cost } from '../game/Economy';
import { plateShells } from '../units/PlateShell';
import type { Building } from '../buildings/Building';

/** falas do arco (texto exato pedido) */
const L = {
  discover: 'Majestade, encontramos uma tribo nas profundezas da floresta. Seus guerreiros parecem proteger os recursos daquela região. Recomendo cautela.',
  expel: 'Os bárbaros estão impedindo nossa exploração das minas. Se desejarmos controlar esses recursos, precisaremos enviar tropas.',
  defeatV: 'Sofremos uma grave derrota. Suas espadas carregam o poder do raio. Enviar mais soldados sem compreender essa técnica seria um desperdício de vidas.',
  defeatA: 'Já encontrei referências a esse poder em antigos manuscritos. Permita-me investigar os conhecimentos preservados em nossa Universidade.',
  secret: 'Os manuscritos revelam que o vento enfraquece a energia do raio. Existe um mineral chamado Aeralita que parece possuir essa mesma propriedade.',
  wolves: 'Encontramos o depósito, mas uma alcateia ocupa a região. Precisamos garantir a segurança do local antes de enviar nossos mineiros.',
  cleared: 'Excelente. Envie trabalhadores para extrair a Aeralita. Com algumas amostras, poderemos desenvolver equipamentos resistentes à tempestade.',
  metallurgy: 'Conseguimos! A Aeralita reduz os efeitos da energia elemental do raio. Nossos ferreiros já podem utilizar esse mineral para aprimorar armas e armaduras.',
  squad: 'Agora podemos resistir às suas lâminas. Organize nossa infantaria na frente e mantenha os arqueiros protegidos. Desta vez, teremos condições de vencer.',
  raid1: 'Os bárbaros estão se aproximando de nossas instalações. A derrota parece ter encorajado seus guerreiros.',
  raidLoot: 'Perdemos parte de nossos recursos. Esses ataques começam a comprometer nossa economia.',
  raidVillage: 'Nossos vigias avistaram guerreiros avançando em direção à aldeia. Prepare nossas defesas.',
  surrender1: 'Vocês encontraram uma fraqueza que julgávamos esquecida. Reconheço sua superioridade. Poupe meu povo, e nossas espadas servirão ao seu reino.',
  surrender2: 'Receba o conhecimento de meus antepassados. Ensinarei seus guerreiros a canalizar a força da tempestade.',
  endV: 'Uma grande vitória, Majestade. Conquistamos não apenas um território, mas um conhecimento capaz de transformar nosso exército.',
  endA: 'O pergaminho menciona outras forças da natureza. Parece que ainda temos muito a descobrir.',
};

export type Stage = 'explore' | 'tribe' | 'war' | 'research' | 'aeralite' | 'wolves' | 'mine' | 'metallurgy' | 'forge' | 'conquest' | 'rewards' | 'scroll' | 'done';

interface Flags {
  discovered: boolean;
  expelled: boolean;
  war: boolean;
  defeated: boolean;
  secretDone: boolean;
  siteSeen: boolean;
  wolvesCleared: boolean;
  metallurgyDone: boolean;
  squadReady: boolean;
  surrendered: boolean;
  rewarded: boolean;
  scrollDone: boolean;
  ended: boolean;
  raidLootSaid: boolean;
  raidStage: number;
}

type WindItem = 'windSword' | 'windShield' | 'windArmor';
const WIND_ITEMS: { id: WindItem; name: string; benefit: string; icon: 'windSword' | 'windShield' | 'windArmor' }[] = [
  { id: 'windSword', name: 'Espada dos Ventos', benefit: '+25% de dano contra guerreiros do raio', icon: 'windSword' },
  { id: 'windShield', name: 'Escudo dos Ventos', benefit: '−40% de dano elemental', icon: 'windShield' },
  { id: 'windArmor', name: 'Armadura dos Ventos', benefit: '−50% de atordoamento', icon: 'windArmor' },
];

interface ForgeJob {
  s: Soldier;
  items: WindItem[];
  phase: 'go' | 'in' | 'back';
  t: number;
  back: THREE.Vector3;
}
interface TrainJob {
  s: Soldier;
  phase: 'go' | 'in' | 'back';
  t: number;
  back: THREE.Vector3;
}

const el = (tag: string, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

/**
 * Arco 1 — "Os Senhores da Tempestade": máquina de estados da narrativa (descoberta da tribo,
 * expulsão das minas, guerra e derrota, pesquisas, Aeralita e alcateia, Metalurgia dos Ventos,
 * equipamentos, incursões, rendição de Tharok, recompensas e treino da Lâmina no Quartel). Dono
 * dos efeitos do raio, da tribo, dos lobos, dos conselheiros, do painel de investigação, dos
 * marcadores no mapa e dos menus extras (Conselho, Ventos, Tempestade). Tudo salvo/carregado.
 */
export class StormArc {
  readonly fx: StormFX;
  readonly tribe: Tribe;
  readonly wolves: WolfPack;
  readonly advisors = new Advisors();
  private tracker = new Tracker();
  readonly f: Flags = {
    discovered: false, expelled: false, war: false, defeated: false, secretDone: false, siteSeen: false, wolvesCleared: false,
    metallurgyDone: false, squadReady: false, surrendered: false, rewarded: false, scrollDone: false, ended: false, raidLootSaid: false, raidStage: 0,
  };
  /** pesquisas do arco liberadas */
  private unlockedSet = new Set<string>();
  /** relógio das incursões (após a derrota, enquanto a pesquisa é ignorada) */
  private raidClock = 0;
  private nextPeriodic = 0;
  /** baixas do reino na batalha atual e tempo sem soldados na área */
  private losses = 0;
  private counted = new Set<number>();
  private clearT = 0;
  /** soldados que já atacaram a tribo (batalha em curso) */
  private engaged = false;
  /** soldados do reino que entraram na luta contra a tribo (debandada) */
  private engagedIds = new Set<number>();
  private routed = false;
  private forge: ForgeJob[] = [];
  private training: TrainJob[] = [];
  private shells = new Map<number, ReturnType<typeof plateShells>>();
  /** recompensas recebidas */
  items = { scroll: false, heart: false, amber: false };
  /** soldados do reino com o treino da Lâmina */
  private markers: { e: HTMLElement; p: THREE.Vector3; show: () => boolean }[] = [];
  private adviceT = 30;
  private lastRealFrame = performance.now();
  private modal: HTMLElement | null = null;

  constructor(private g: Game) {
    this.fx = new StormFX(g.q.level);
    g.scene.add(this.fx.group);
    StormBlade.ctx = { fx: this.fx, sfx: g.sfx };
    this.fx.onCrackle = (x, z, k) => g.sfx.crackle(x, z, k);
    // reações elétricas: descarga no impacto e no corpo atordoado
    Soldier.onStormHit = (victim, attacker, point) => {
      const c = () => (victim.alive ? victim.aimPoint(new THREE.Vector3()) : null);
      this.fx.impact(point, c, 1.9, attacker.blade?.owner === 'tharok' ? 1.6 : 1);
      g.sfx.zap(point.x, point.z, 1);
    };
    Soldier.onStunned = (s, dur) => this.fx.stun(s.id, () => (s.dead ? null : s.pos), dur, 2.0);
    Soldier.onAttacked = (victim, by) => this.onAttacked(victim, by);
    this.tribe = new Tribe(g);
    g.combat.raidTarget = this.tribe.raidMayHit;
    this.tribe.onExpel = () => this.onExpel();
    this.tribe.onSurrender = () => this.onSurrender();
    this.tribe.onRaidStart = (r) => this.onRaidStart(r.kind);
    this.tribe.onRaidLoot = (_r, n) => this.onRaidLoot(n);
    this.tribe.onRaidRecovered = (_r, n) => g.kc.toasts.say(`Saque recuperado: +${Math.round(n)} recursos`, 'defend');
    this.tribe.onBurst = (p) => {
      const c = p.clone().setY(p.y + 1);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        this.fx.impact(new THREE.Vector3(p.x + Math.cos(a) * 2.6, p.y + 0.3, p.z + Math.sin(a) * 2.6), () => c, 1.2, 1.4);
      }
      this.fx.flash(c, 10);
      g.sfx.zap(p.x, p.z, 1.4);
    };
    this.wolves = new WolfPack(g.world, g.nav, () => g.units.units, g.sfx, g.naval.fx);
    g.scene.add(this.wolves.group);
    g.combat.creatures = () => this.wolves.wolves as (Target & { pos: THREE.Vector3 })[];
    this.wolves.onIntruder = (u) => this.onWolfIntruder(u);
    // a Aeralita fica fechada até a alcateia sair
    const dep = this.aeraliteDeposit;
    if (dep) dep.hidden = true;
    this.advisors.onShow = () => g.sfx.chime();
    this.buildMarkers();
    const k = g.kc.kingdom;
    const prev = k.onStudyDone;
    k.onStudyDone = (st) => {
      prev?.(st);
      this.onStudyDone(st.id);
    };
    this.refreshTracker();
  }

  get aeraliteDeposit() {
    return this.g.deposits.deposits.find((d) => d.kind === 'aeralite') ?? null;
  }
  unlocked(id: string) {
    return this.unlockedSet.has(id);
  }
  private unlock(id: string) {
    this.unlockedSet.add(id);
  }

  // ================================================================== estágio e painel
  get stage(): Stage {
    const f = this.f;
    if (f.ended) return 'done';
    if (f.scrollDone) return 'done';
    if (f.rewarded) return 'scroll';
    if (f.surrendered) return 'rewards';
    if (f.squadReady) return 'conquest';
    if (f.metallurgyDone) return 'forge';
    if (f.wolvesCleared) return this.g.kc.economy.stock.aeralite >= STORM.research.metallurgy.cost.aeralite! || this.g.kc.kingdom.study?.id === 'windMetallurgy' ? 'metallurgy' : 'mine';
    if (f.siteSeen) return 'wolves';
    if (f.secretDone) return 'aeralite';
    if (f.defeated) return 'research';
    if (f.war) return 'war';
    if (f.discovered) return 'tribe';
    return 'explore';
  }
  private refreshTracker() {
    const f = this.f, st = this.stage;
    if (st === 'explore' || st === 'done') return this.tracker.set('', null);
    const aer = Math.floor(this.g.kc.economy.stock.aeralite);
    const steps: { text: string; done: boolean }[] = [];
    steps.push({ text: 'Tribo descoberta na floresta', done: f.discovered });
    if (f.war || f.defeated) steps.push({ text: 'Enfrentar os guerreiros do raio', done: f.defeated || f.surrendered });
    if (f.defeated) steps.push({ text: 'Pesquisar O Segredo da Tempestade (Universidade)', done: f.secretDone });
    if (f.secretDone) steps.push({ text: 'Encontrar o depósito de Aeralita (serra a noroeste)', done: f.siteSeen || f.wolvesCleared });
    if (f.siteSeen || f.wolvesCleared) steps.push({ text: `Afastar a alcateia (${this.wolves.alive} lobos)`, done: f.wolvesCleared });
    if (f.wolvesCleared) {
      const miners = this.g.units.units.filter((u) => !u.dead && u.faction === 'kingdom' && (u as unknown as { job?: string }).job === 'aeralite').length;
      const need = STORM.research.metallurgy.cost.aeralite ?? 20;
      const got = aer >= need || f.metallurgyDone || this.g.kc.kingdom.study?.id === 'windMetallurgy';
      const how = got ? '' : miners ? ` (${miners} mineiro${miners > 1 ? 's' : ''})` : ' — toque na mina e envie trabalhadores';
      steps.push({ text: got ? 'Extrair Aeralita' : `Extrair Aeralita · ${Math.min(aer, need)}/${need}${how}`, done: got });
    }
    if (f.wolvesCleared) steps.push({ text: 'Metalurgia dos Ventos (Universidade)', done: f.metallurgyDone });
    if (f.metallurgyDone) steps.push({ text: 'Equipar soldados no Ferreiro (aba Ventos)', done: f.squadReady });
    if (f.metallurgyDone || f.defeated) steps.push({ text: 'Derrotar as forças de Tharok', done: f.surrendered });
    if (f.rewarded) steps.push({ text: 'Estudar o Pergaminho do Raio (Universidade)', done: f.scrollDone });
    this.tracker.set('Os Senhores da Tempestade', steps.slice(-4));
  }

  // ================================================================== marcadores no mapa
  private buildMarkers() {
    const add = (p: THREE.Vector3, ic: 'tribe' | 'aeralite' | 'wolf', show: () => boolean) => {
      const e = el('div', 'smark', icon(ic));
      e.hidden = true;
      document.body.appendChild(e);
      this.markers.push({ e, p, show });
    };
    const g = this.g;
    add(new THREE.Vector3(TRIBE.x, g.world.heightAt(TRIBE.x, TRIBE.z) + 16, TRIBE.z), 'tribe', () => this.f.discovered && !this.f.rewarded);
    const den = this.wolves.den;
    add(new THREE.Vector3(AERALITE_SITE.x, g.world.heightAt(AERALITE_SITE.x, AERALITE_SITE.z) + 8, AERALITE_SITE.z), 'aeralite', () => this.f.secretDone && !this.f.metallurgyDone);
    add(new THREE.Vector3(den.x, den.y + 5, den.z), 'wolf', () => this.f.siteSeen && !this.f.wolvesCleared);
  }
  private updateMarkers(cam: THREE.PerspectiveCamera) {
    const w = innerWidth, h = innerHeight;
    for (const m of this.markers) {
      if (!m.show()) {
        m.e.hidden = true;
        continue;
      }
      const v = m.p.clone().project(cam);
      const on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      // fora da tela: fica na borda apontando a direção
      const x = THREE.MathUtils.clamp((v.x * 0.5 + 0.5) * w, 24, w - 24);
      const y = THREE.MathUtils.clamp((-v.y * 0.5 + 0.5) * h, 60, h - 60);
      m.e.hidden = false;
      m.e.classList.toggle('edge', !on);
      m.e.style.transform = `translate(${x - 14}px, ${(v.z >= 1 ? h - 60 : y) - 14}px)`;
    }
  }

  // ================================================================== eventos
  private onAttacked(victim: Soldier, by: Soldier | null) {
    if (!by) return;
    const a = by.faction, b = victim.faction;
    if ((a === 'kingdom' && b === 'barbarians') || (a === 'barbarians' && b === 'kingdom')) {
      if (Diplomacy.tribe === 'neutral') this.declareWar();
      if (a === 'kingdom') this.engaged = true;
      this.engagedIds.add(a === 'kingdom' ? by.id : victim.id);
    }
  }
  private declareWar() {
    if (Diplomacy.tribe !== 'neutral') return;
    Diplomacy.tribe = 'war';
    this.f.war = true;
    if (!this.f.discovered) this.discover();
    this.refreshTracker();
  }
  private discover() {
    if (this.f.discovered) return;
    this.f.discovered = true;
    this.advisors.say('valerius', L.discover, 'discover');
    this.refreshTracker();
  }
  private onExpel() {
    if (!this.f.discovered) this.discover();
    if (this.f.expelled) return;
    this.f.expelled = true;
    this.advisors.say('valerius', L.expel, 'expel');
  }
  private defeat() {
    this.f.defeated = true;
    this.routed = false;
    this.engagedIds.clear();
    this.engaged = false;
    this.losses = 0;
    this.advisors.say('valerius', L.defeatV, 'defeat');
    this.advisors.say('aldren', L.defeatA, 'defeat2');
    this.unlock('stormSecret');
    this.raidClock = 0;
    this.refreshTracker();
  }
  private onStudyDone(id: string) {
    if (id === 'stormSecret') {
      this.f.secretDone = true;
      this.advisors.say('aldren', L.secret, 'secret');
      this.g.kc.toasts.say('Novo destino marcado no mapa: depósito de Aeralita', 'aeralite');
    }
    if (id === 'windMetallurgy') {
      this.f.metallurgyDone = true;
      this.advisors.say('aldren', L.metallurgy, 'metallurgy');
    }
    if (id === 'stormScroll') {
      this.f.scrollDone = true;
      this.g.kc.toasts.say('Quartel: treino da Lâmina da Tempestade disponível', 'bolt');
      this.advisors.say('valerius', L.endV, 'end1');
      this.advisors.say('aldren', L.endA, 'end2');
      this.f.ended = true;
    }
    this.refreshTracker();
    this.g.kc.sheet.refresh();
  }
  private onWolfIntruder(u: Unit) {
    if (u.faction !== 'kingdom' || this.f.siteSeen || this.f.wolvesCleared) return;
    this.f.siteSeen = true;
    this.advisors.say('valerius', L.wolves, 'wolves');
    this.refreshTracker();
  }
  private onRaidStart(kind: RaidKind) {
    if (kind === 'patrol') this.advisors.say('valerius', L.raid1, 'raid1');
    if (kind === 'village') this.advisors.say('valerius', L.raidVillage, 'raid3');
  }
  private onRaidLoot(n: number) {
    if (n <= 0) return;
    this.g.kc.toasts.say(`Saque bárbaro: −${Math.round(n)} recursos`, 'tribe');
    if (!this.f.raidLootSaid) {
      this.f.raidLootSaid = true;
      this.advisors.say('aldren', L.raidLoot, 'raid2');
    }
  }
  private onSurrender() {
    this.f.surrendered = true;
    this.advisors.say('tharok', L.surrender1, 'surrender1');
    this.advisors.say('tharok', L.surrender2, 'surrender2');
    this.refreshTracker();
  }

  /** tela de recompensas; ao fechar, Tharok levanta-se como aliado */
  private showRewards() {
    if (this.modal) return;
    const items = [
      { ic: 'stormScroll' as const, name: 'Pergaminho do Raio', sub: 'Técnicas ancestrais de canalização' },
      { ic: 'bolt' as const, name: 'Coração da Tempestade', sub: 'Cristal que guarda a energia do raio' },
      { ic: 'aeralite' as const, name: 'Âmbar da Tempestade', sub: 'Relíquia dos antepassados de Tharok' },
    ];
    const gains = [
      { ic: 'tribe' as const, t: 'Lealdade de Tharok e de seu povo' },
      { ic: 'quest' as const, t: 'Território e minas da tribo (ouro, ferro, argila)' },
      { ic: 'soldier' as const, t: 'Recrutamento de guerreiros bárbaros no Quartel' },
      { ic: 'bolt' as const, t: 'Treino da Lâmina da Tempestade (após estudar o pergaminho)' },
    ];
    const m = el('div', 'rewards', `<div class="rbox">
      <div class="rhead">${portrait('tharok', 'rportrait')}<div><div class="rtitle">Os Senhores da Tempestade</div><div class="rsub">Conquista concluída</div></div></div>
      <div class="ritems">${items.map((i) => `<div class="ritem">${icon(i.ic)}<b>${i.name}</b><small>${i.sub}</small></div>`).join('')}</div>
      <div class="rgains">${gains.map((x) => `<div>${icon(x.ic)}<span>${x.t}</span></div>`).join('')}</div>
      <button class="cbtn rok">Aceitar a lealdade de Tharok</button></div>`);
    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    m.querySelector('.rok')!.addEventListener('click', () => {
      m.remove();
      this.modal = null;
      this.grantRewards();
    });
    document.body.appendChild(m);
    this.modal = m;
    this.g.sfx.chime();
  }
  private grantRewards() {
    if (this.f.rewarded) return;
    this.f.rewarded = true;
    this.items = { scroll: true, heart: true, amber: true };
    this.tribe.rise();
    for (const d of this.g.deposits.deposits) if (d.owner === 'tribe') d.owner = 'kingdom';
    this.tribe.raids.length = 0;
    this.unlock('stormScroll');
    this.g.kc.toasts.say('Tharok agora serve ao reino', 'tribe');
    this.refreshTracker();
  }

  // ================================================================== por passo de simulação
  update(dt: number) {
    const g = this.g, f = this.f;
    this.advisors.update(dt);
    this.tribe.update(dt);
    this.wolves.update(dt, g.rts.camera.position);
    const units = g.units.units;
    // descoberta: alguém do reino perto da aldeia ou a câmera próxima olhando para ela
    if (!f.discovered) {
      const near = units.some((u) => !u.dead && u.faction === 'kingdom' && Math.hypot(u.pos.x - TRIBE.x, u.pos.z - TRIBE.z) < TRIBE.territory + 14);
      const look = g.rts.distance < 140 && Math.hypot(g.rts.target.x - TRIBE.x, g.rts.target.z - TRIBE.z) < TRIBE.r + 12;
      if (near || look) this.discover();
    }
    // o depósito também pode ser avistado pela câmera depois da pesquisa
    if (f.secretDone && !f.siteSeen && !f.wolvesCleared && g.rts.distance < 120 && Math.hypot(g.rts.target.x - AERALITE_SITE.x, g.rts.target.z - AERALITE_SITE.z) < 40) {
      f.siteSeen = true;
      this.advisors.say('valerius', L.wolves, 'wolves');
      this.refreshTracker();
    }
    // tropas do reino ordenadas a entrar no núcleo da aldeia: ataque declarado
    if (Diplomacy.tribe === 'neutral')
      for (const u of units) {
        const s = u as Soldier;
        const dest = s.march ?? s.hold;
        if (u.dead || u.faction !== 'kingdom' || u.kind === 'worker' || !dest) continue;
        if (Math.hypot(dest.x - TRIBE.x, dest.z - TRIBE.z) < STORM.tribe.coreRadius && Math.hypot(u.pos.x - TRIBE.x, u.pos.z - TRIBE.z) < STORM.tribe.coreRadius + 10) {
          this.declareWar();
          this.engaged = true;
        }
      }
    // derrota: baixas do reino na área e nenhum soldado restante por alguns segundos
    if (Diplomacy.tribe === 'war' && !f.defeated && !this.tribe.kneeling) {
      const D = STORM.defeat;
      for (const u of units) {
        if (!u.dead || u.faction !== 'kingdom' || u.kind === 'worker' || this.counted.has(u.id)) continue;
        this.counted.add(u.id);
        if (Math.hypot(u.pos.x - TRIBE.x, u.pos.z - TRIBE.z) < D.clearRadius) this.losses++;
      }
      // debandada: muitas baixas entre os engajados, tribo ainda forte e sem equipamento dos Ventos
      if (!this.routed && this.engagedIds.size >= 4) {
        const eng = units.filter((u) => this.engagedIds.has(u.id)) as Soldier[];
        const lost = eng.filter((u) => u.dead).length;
        const alive = eng.filter((u) => !u.dead);
        const geared = alive.filter((u) => u.gear?.windSword || u.gear?.windShield || u.gear?.windArmor).length;
        if (lost / eng.length >= D.rout && this.tribe.forcesLeft() >= D.routMinFoes && geared < alive.length * D.gearShare) {
          this.routed = true;
          g.kc.toasts.say('Nossas tropas recuam diante do raio!', 'retreat');
          const home = g.kc.store.gate;
          // retirada correndo, espalhada em volta do ponto de reunião, sem reagir no caminho
          alive.forEach((u, i) => {
            const a = (i / Math.max(1, alive.length)) * Math.PI * 2;
            const f = g.nav.nearestFree(home.x + Math.cos(a) * 5, home.z + Math.sin(a) * 5, 6);
            const p = f ? new THREE.Vector3(f.x, 0, f.y) : home.clone();
            if (g.kc.recruit.cavalry.isRider(u)) {
              u.retreatT = 40;
              g.kc.recruit.cavalry.moveRider(u, p);
            } else u.retreat(p, 60);
          });
          this.engaged = true;
          this.losses = Math.max(this.losses, D.losses);
        }
      }
      const present = units.some((u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && Math.hypot(u.pos.x - TRIBE.x, u.pos.z - TRIBE.z) < D.clearRadius);
      if (this.engaged && this.losses >= D.losses && !present) {
        this.clearT += dt;
        if (this.clearT > D.clearTime) this.defeat();
      } else this.clearT = 0;
    }
    // incursões enquanto o reino não reage (pausam durante as pesquisas do arco)
    if (f.defeated && !this.tribe.kneeling && !f.metallurgyDone) {
      const st = g.kc.kingdom.study;
      const studying = st && (st.id === 'stormSecret' || st.id === 'windMetallurgy');
      if (!studying) this.raidClock += dt;
      const R = STORM.raids;
      const plan: [number, RaidKind][] = [[R.patrol, 'patrol'], [R.mines, 'mines'], [R.workers, 'workers'], [R.village, 'village']];
      if (f.raidStage < plan.length && this.raidClock >= plan[f.raidStage][0]) {
        if (this.tribe.raid(plan[f.raidStage][1])) f.raidStage++;
        if (f.raidStage === plan.length) this.nextPeriodic = this.raidClock + R.periodic;
      } else if (f.raidStage >= plan.length && this.raidClock >= this.nextPeriodic) {
        this.nextPeriodic = this.raidClock + R.periodic;
        this.tribe.raid('periodic');
      }
    }
    // alcateia afastada: a mina se abre
    if (!f.wolvesCleared && this.wolves.cleared) {
      f.wolvesCleared = true;
      f.siteSeen = true;
      const dep = this.aeraliteDeposit;
      if (dep) dep.hidden = false;
      this.unlock('windMetallurgy');
      this.advisors.say('aldren', L.cleared, 'cleared');
      this.refreshTracker();
    }
    // primeiro esquadrão com equipamento dos Ventos
    if (f.metallurgyDone && !f.squadReady) {
      const n = units.filter((u) => !u.dead && u.faction === 'kingdom' && (u as Soldier).gear && ((u as Soldier).gear.windSword || (u as Soldier).gear.windShield || (u as Soldier).gear.windArmor)).length;
      if (n >= 4) {
        f.squadReady = true;
        this.advisors.say('valerius', L.squad, 'squad');
        this.refreshTracker();
      }
    }
    // rendição: depois das duas falas de Tharok, a tela de recompensas
    if (f.surrendered && !f.rewarded && !this.modal && !this.advisors.busy) this.showRewards();
    this.updateForge(dt);
    this.updateTraining(dt);
    this.adviceT -= dt;
    if (this.adviceT <= 0) {
      this.adviceT = 20;
      this.dataAdvice();
    }
  }

  /** por quadro (tempo real): efeitos, conselheiros, marcadores, placas da armadura */
  frame(dtSim: number) {
    const now = performance.now();
    const rdt = Math.min(0.1, (now - this.lastRealFrame) / 1000);
    this.lastRealFrame = now;
    this.advisors.frame(rdt);
    this.fx.update(dtSim, this.g.rts.camera);
    this.updateMarkers(this.g.rts.camera);
    for (const sh of this.shells.values()) sh.sync();
    if (Math.random() < rdt * 2) this.refreshTracker();
  }

  // ================================================================== conselhos baseados em dados
  private dataAdvice() {
    const g = this.g, k = g.kc.kingdom, e = g.kc.economy, a = this.advisors;
    if (a.busy) return;
    const pop = Math.max(1, k.population);
    if (e.food < pop * 6) {
      if (a.advise('aldren', 'food', `Os celeiros estão baixos: ${Math.floor(e.food)} de alimento para ${pop} moradores. Mais lavouras ou menos exportação evitariam a fome.`)) return;
    }
    if (k.satisfaction < 45) {
      if (a.advise('aldren', 'mood', `A satisfação do povo caiu para ${Math.round(k.satisfaction)}%. Impostos menores, uma taverna ou uma igreja acalmariam os ânimos.`)) return;
    }
    const idle = g.kc.available().length;
    if (idle >= 5) {
      if (a.advise('aldren', 'idle', `Temos ${idle} trabalhadores sem função no ponto de reunião. Madeira, minas ou lavouras poderiam aproveitá-los.`)) return;
    }
    const m = g.kc.market;
    let best: string | null = null, bestK = 1.12;
    for (const r of ['wool', 'gold', 'quinoa', 'milk', 'wood', 'iron'] as const) {
      const base = (m as unknown as { base?: Record<string, number> }).base?.[r];
      const ratio = base ? m.price[r] / base : m.trend(r) > 0 && e.stock[r] > 30 ? 1.13 : 0;
      if (ratio > bestK && e.stock[r] > 20) {
        bestK = ratio;
        best = r;
      }
    }
    if (best) {
      const names: Record<string, string> = { wool: 'lã', gold: 'ouro', quinoa: 'quinoa', milk: 'leite', wood: 'madeira', iron: 'ferro' };
      if (a.advise('aldren', 'price:' + best, `O preço da ${names[best]} está em alta no mercado (${m.price[best as 'wool'].toFixed(1)}). É um bom momento para exportar parte do estoque.`)) return;
    }
    if (Diplomacy.tribe === 'war' && !this.tribe.kneeling) {
      const army = g.kc.recruit.army().length;
      const foes = this.tribe.forcesLeft();
      if (army < foes * 1.5 && a.advise('valerius', 'army', `Temos ${army} soldados contra cerca de ${foes} guerreiros da tribo. Precisamos de mais tropas antes de uma nova investida.`)) return;
    }
  }

  // ================================================================== Ferreiro: equipamentos dos Ventos
  private windCost(items: WindItem[]): Cost {
    const c: Cost = {};
    for (const it of items) for (const [k, v] of Object.entries(STORM.wind.cost[it])) c[k as keyof Cost] = (c[k as keyof Cost] ?? 0) + v;
    return c;
  }
  /** soldados do reino a pé que podem receber o equipamento */
  private windCandidates(): Soldier[] {
    const sel = this.g.kc.troopsAtHand().filter((s) => s.kind !== 'archer' && !(s as unknown as { mount?: unknown }).mount);
    if (sel.length) return sel;
    return this.g.kc.recruit.army().filter((s) => s.kind === 'swordsman' || s.kind === 'spearman');
  }
  renderWindForge(body: HTMLElement, smith: Building) {
    if (!this.f.metallurgyDone) {
      body.appendChild(el('div', 'desc', `${icon('aeralite')} Requer a pesquisa <b>Metalurgia dos Ventos</b> na Universidade.`));
      return;
    }
    const e = this.g.kc.economy;
    const cands = this.windCandidates();
    const fromSel = this.g.kc.troopsAtHand().length > 0;
    body.appendChild(el('div', 'stats5', `<div class="st">${icon('aeralite')}<div>${Math.floor(e.stock.aeralite)}<small>Aeralita</small></div></div><div class="st">${icon('soldier')}<div>${cands.length}<small>${fromSel ? 'selecionados' : 'infantes'}</small></div></div><div class="st">${icon('clock')}<div>${STORM.wind.forgeTime}s<small>por soldado</small></div></div>`));
    const grid = el('div', 'slist');
    for (const it of WIND_ITEMS) {
      const need = cands.filter((s) => !s.gear[it.id] && !(it.id === 'windShield' && s.kind === 'spearman'));
      const cost = this.windCost([it.id]);
      const c = el('div', 'scard', `<div class="sart">${studyArt(it.id)}</div><div class="sbody"><div class="cname">${icon(it.icon)}${it.name}</div><div class="sben">${it.benefit}</div>
        <div class="csub">${Object.entries(cost).map(([k, v]) => `<span class="cost">${icon(k === 'coins' ? 'coins' : (k as 'iron'))}${v}</span>`).join('')}<span class="cost">× ${need.length}</span></div></div>`);
      const one = el('button', 'cbtn', 'Forjar') as HTMLButtonElement;
      one.disabled = !need.length;
      one.onclick = (ev) => {
        ev.stopPropagation();
        this.orderForge(need, [it.id], smith);
        this.g.kc.sheet.refresh();
      };
      c.querySelector('.sbody')!.appendChild(one);
      grid.appendChild(c);
    }
    body.appendChild(grid);
    const all = cands.filter((s) => !s.gear.windSword || !s.gear.windArmor || (s.kind === 'swordsman' && !s.gear.windShield));
    const b = el('button', 'cbtn', `${icon('anvil')} Equipar ${fromSel ? 'seleção' : 'infantaria'} completa (${all.length})`) as HTMLButtonElement;
    b.disabled = !all.length;
    b.onclick = (ev) => {
      ev.stopPropagation();
      this.orderForge(all, ['windSword', 'windShield', 'windArmor'], smith);
      this.g.kc.sheet.refresh();
    };
    body.appendChild(b);
    if (this.forge.length) body.appendChild(el('div', 'desc', `${icon('clock')} Na forja: ${this.forge.length} soldado(s)`));
    body.appendChild(el('div', 'desc', 'Dica: selecione um esquadrão antes de abrir o Ferreiro para equipar só ele.'));
  }
  private orderForge(list: Soldier[], items: WindItem[], smith: Building) {
    let n = 0;
    for (const s of list) {
      if (s.dead || this.forge.some((j) => j.s === s)) continue;
      const want = items.filter((i) => !s.gear[i] && !(i === 'windShield' && s.kind !== 'swordsman'));
      if (!want.length) continue;
      if (!this.g.kc.economy.spend(this.windCost(want))) {
        this.g.kc.toasts.say('Recursos insuficientes (Aeralita, ferro ou ouro)', 'aeralite');
        break;
      }
      const back = (s.hold ?? s.pos).clone();
      this.forge.push({ s, items: want, phase: 'go', t: 0, back });
      this.walkIn(s, smith.point('door'));
      n++;
    }
    if (n) this.g.kc.toasts.say(`${n} soldado(s) a caminho do Ferreiro`, 'anvil');
    this.g.kc.refreshTop();
    void smith;
  }
  private walkIn(s: Soldier, door: THREE.Vector3) {
    s.target = null;
    s.march = null;
    s.ai = false;
    s.moveTo(door.x, door.z, undefined, { clip: 'swWalk'.replace('sw', s.prefix), speed: s.walkSpeed });
  }
  private comeOut(s: Soldier, door: THREE.Vector3, back: THREE.Vector3) {
    s.avatar.root.userData.hidden = false;
    s.anchored = false;
    s.place(door.x, door.z, s.yaw);
    s.ai = true;
    s.hold = back.clone();
    s.moveTo(back.x, back.z, undefined, { clip: `${s.prefix}Walk`, speed: s.walkSpeed });
  }
  private updateForge(dt: number) {
    const smith = this.g.kc.buildings.doneOf('blacksmith');
    for (const j of [...this.forge]) {
      const s = j.s;
      if (s.dead || !smith) {
        this.forge.splice(this.forge.indexOf(j), 1);
        if (!s.dead) {
          s.ai = true;
          s.avatar.root.userData.hidden = false;
        }
        continue;
      }
      const door = smith.point('door');
      if (j.phase === 'go') {
        if (!s.moving) {
          if (s.pos.distanceTo(door) < 2.5) {
            j.phase = 'in';
            j.t = 0;
            s.avatar.root.userData.hidden = true;
            s.anchored = true;
            this.g.sfx.clash(door.x, door.z);
          } else this.walkIn(s, door);
        }
      } else if (j.phase === 'in') {
        // só um soldado por vez na bigorna
        if (this.forge.find((x) => x.phase === 'in') !== j) continue;
        j.t += dt;
        if (Math.random() < dt * 3) this.g.naval.fx.emit('fire', door.x, door.y + 1.2, door.z, 1, { spread: 0.3, size: 0.4, vy: 0.5 });
        if (j.t >= STORM.wind.forgeTime * j.items.length * 0.6) {
          for (const it of j.items) this.applyWind(s, it);
          this.comeOut(s, door, j.back);
          this.forge.splice(this.forge.indexOf(j), 1);
        }
      }
    }
  }
  /** troca física do equipamento (malha e atributos) */
  applyWind(s: Soldier, it: WindItem) {
    s.gear[it] = true;
    if (it === 'windSword' && s.kind === 'swordsman') {
      s.swordKind = 'windSword';
      s.avatar.equip('main', 'windSword', 'rightFist');
    }
    if (it === 'windShield' && s.kind === 'swordsman') s.avatar.equip('shield', 'windShield', 'leftArm');
    if (it === 'windArmor' && !this.shells.has(s.id)) {
      const sh = plateShells(s.avatar.inst.lods, s.avatar.rig, { variant: 'wind' });
      this.shells.set(s.id, sh);
    }
  }

  // ================================================================== Quartel: Lâmina da Tempestade e guerreiros bárbaros
  renderBarracks(body: HTMLElement, bar: Building) {
    const e = this.g.kc.economy;
    if (this.f.rewarded) {
      const B = STORM.research.barbarian;
      const c = el('div', 'scard', `<div class="sart">${portrait('tharok', 'sportrait')}</div><div class="sbody"><div class="cname">${icon('tribe')}Guerreiro bárbaro</div><div class="sben">Lâmina da Tempestade · guerreiro aliado de Tharok</div>
        <div class="sdesc">Um guerreiro da tribo deixa a aldeia de Tharok e se apresenta ao Quartel, já armado.</div>
        <div class="csub">${Object.entries(B.cost).map(([k, v]) => `<span class="cost">${icon(k === 'coins' ? 'coins' : (k as 'iron'))}${v}</span>`).join('')}<span class="cost">${icon('clock')}${B.time}s</span></div></div>`);
      const b = el('button', 'cbtn', 'Recrutar') as HTMLButtonElement;
      b.disabled = !e.canAfford(B.cost as Cost);
      b.onclick = (ev) => {
        ev.stopPropagation();
        this.recruitBarbarian(bar);
        this.g.kc.sheet.refresh();
      };
      c.querySelector('.sbody')!.appendChild(b);
      body.appendChild(c);
    }
    if (!this.f.scrollDone) {
      body.appendChild(el('div', 'desc', this.f.rewarded ? `${icon('stormScroll')} Estude o <b>Pergaminho do Raio</b> na Universidade para treinar a Lâmina da Tempestade.` : `${icon('bolt')} Ainda não conhecemos a técnica da tempestade.`));
      return;
    }
    const K = STORM.blade.kingdom, T = STORM.research.training;
    const sel = this.g.kc.troopsAtHand();
    const cands = (sel.length ? sel : this.g.kc.recruit.army()).filter((s) => s.kind === 'swordsman' && !s.blade && !(s as unknown as { mount?: unknown }).mount);
    const trained = this.g.kc.recruit.army().filter((s) => s.blade && s.blade.owner === 'kingdom').length;
    const c = el('div', 'scard', `<div class="sart">${studyArt('stormTraining')}</div><div class="sbody"><div class="cname">${icon('bolt')}Lâmina da Tempestade</div>
      <div class="sben">+${Math.round(K.elemental * 100)}% dano elemental · atordoa ${K.stun}s · dura ${K.duration}s · recarga ${K.cooldown}s</div>
      <div class="sdesc">Tharok ensina os espadachins a canalizar a tempestade. Depois do treino, o botão do raio aparece na barra das tropas selecionadas.</div>
      <div class="csub">${Object.entries(T.cost).map(([k, v]) => `<span class="cost">${icon(k === 'coins' ? 'coins' : (k as 'iron'))}${v}</span>`).join('')}<span class="cost">${icon('clock')}${T.time}s</span><span class="cost">${icon('soldier')}${trained} treinados</span></div></div>`);
    const b = el('button', 'cbtn', `Treinar ${sel.length ? 'seleção' : 'espadachins'} (${cands.length})`) as HTMLButtonElement;
    b.disabled = !cands.length;
    b.onclick = (ev) => {
      ev.stopPropagation();
      this.orderTraining(cands, bar);
      this.g.kc.sheet.refresh();
    };
    c.querySelector('.sbody')!.appendChild(b);
    body.appendChild(c);
    if (this.training.length) body.appendChild(el('div', 'desc', `${icon('clock')} Em treino: ${this.training.length}`));
  }
  private orderTraining(list: Soldier[], bar: Building) {
    let n = 0;
    for (const s of list) {
      if (s.dead || s.blade || this.training.some((j) => j.s === s)) continue;
      if (!this.g.kc.economy.spend(STORM.research.training.cost as Cost)) {
        this.g.kc.toasts.say('Recursos insuficientes', 'coins');
        break;
      }
      this.training.push({ s, phase: 'go', t: 0, back: (s.hold ?? s.pos).clone() });
      this.walkIn(s, bar.point('door'));
      n++;
    }
    if (n) this.g.kc.toasts.say(`${n} espadachim(ns) a caminho do treino`, 'bolt');
    this.g.kc.refreshTop();
  }
  private updateTraining(dt: number) {
    const bar = this.g.kc.buildings.doneOf('barracks');
    for (const j of [...this.training]) {
      const s = j.s;
      if (s.dead || !bar) {
        this.training.splice(this.training.indexOf(j), 1);
        if (!s.dead) {
          s.ai = true;
          s.avatar.root.userData.hidden = false;
        }
        continue;
      }
      const door = bar.point('door');
      if (j.phase === 'go') {
        if (!s.moving) {
          if (s.pos.distanceTo(door) < 2.5) {
            j.phase = 'in';
            s.avatar.root.userData.hidden = true;
            s.anchored = true;
          } else this.walkIn(s, door);
        }
      } else {
        j.t += dt;
        if (j.t >= STORM.research.training.time) {
          s.blade = new StormBlade(s, 'kingdom');
          this.comeOut(s, door, j.back);
          this.training.splice(this.training.indexOf(j), 1);
          // sai do Quartel demonstrando a técnica
          setTimeout(() => s.blade && !s.dead && s.blade.activate(), 1800);
        }
      }
    }
  }
  private recruitBarbarian(bar: Building) {
    const B = STORM.research.barbarian;
    if (!this.g.kc.economy.spend(B.cost as Cost)) return this.g.kc.toasts.say('Recursos insuficientes', 'coins');
    const door = this.tribe.village.hall.points.door;
    const i = this.g.units.units.length;
    const s = this.spawnBarbarianRecruit(door.x, door.z, i);
    const yard = bar.point('yard');
    s.hold = yard.clone();
    s.march = yard.clone();
    s.moveTo(yard.x, yard.z, undefined, { clip: 'swRun', speed: s.runSpeed });
    this.g.kc.toasts.say(`${s.name} deixa a aldeia de Tharok rumo ao Quartel`, 'tribe');
    this.g.kc.refreshTop();
  }
  spawnBarbarianRecruit(x: number, z: number, i: number) {
    const g = this.g;
    const names = ['Brann', 'Hakon', 'Torvald', 'Ulf', 'Eirik', 'Gorm', 'Rurik', 'Halvar', 'Orm', 'Vidar'];
    const s = g.units.spawnSoldier('swordsman', x, z, `${names[i % names.length]} (bárbaro)`, 'kingdom', i % 2 ? 'barb_warrior_b' : 'barb_warrior_a');
    s.avatar.equip('main', 'barbSword', 'rightFist');
    s.swordKind = 'barbSword';
    s.avatar.equip('shield', 'roundShield', 'leftArm');
    s.avatar.equip('helmet', i % 3 ? 'helmetSpangen' : null, 'head');
    s.avatar.equip('scabbard', null, 'hip');
    const W = STORM.tribe.warrior;
    Object.assign(s.stat, { hp: W.hp, dmg: W.dmg, block: W.block });
    s.hp = s.maxHp = W.hp;
    s.blade = new StormBlade(s, 'barbarian', true);
    s.combat = g.combat;
    s.ai = true;
    (s as unknown as { barbarian: boolean }).barbarian = true;
    return s;
  }

  // ================================================================== botão do raio (barra das tropas)
  /** espadachins da lista com a Lâmina treinada (reino) */
  trained(list: Soldier[]) {
    return list.filter((s) => !s.dead && s.blade && s.blade.owner === 'kingdom');
  }
  /** ativa a Lâmina dos selecionados prontos */
  activate(list: Soldier[]) {
    let n = 0;
    for (const s of this.trained(list)) if (s.blade!.activate()) n++;
    if (!n) this.g.kc.toasts.say('Lâmina em recarga', 'bolt');
  }
  /** indicador: 0..1 e estado (ativa/recarga/pronta) */
  gauge(list: Soldier[]): { k: number; state: 'ready' | 'active' | 'cooldown' } {
    const t = this.trained(list);
    if (!t.length) return { k: 0, state: 'cooldown' };
    const act = t.filter((s) => s.blade!.state !== 'off');
    if (act.length) return { k: Math.max(...act.map((s) => s.blade!.gauge)), state: 'active' };
    const ready = t.filter((s) => s.blade!.ready);
    if (ready.length) return { k: 1, state: 'ready' };
    return { k: Math.max(...t.map((s) => s.blade!.gauge)), state: 'cooldown' };
  }

  // ================================================================== modo de teste: atalhos de etapa
  /** avança o arco até uma etapa (testes no modo `?teste` ou pelo console) */
  skip(to: 'war' | 'defeat' | 'secret' | 'wolves' | 'cleared' | 'metallurgy' | 'equip' | 'surrender' | 'scroll') {
    const g = this.g, k = g.kc.kingdom;
    const order = ['war', 'defeat', 'secret', 'wolves', 'cleared', 'metallurgy', 'equip', 'surrender', 'scroll'];
    const lvl = order.indexOf(to);
    const done = (id: string) => {
      k.done.add(id);
      this.onStudyDone(id);
    };
    if (!this.f.discovered) this.discover();
    if (lvl >= 0) this.declareWar();
    if (lvl >= 1 && !this.f.defeated) this.defeat();
    if (lvl >= 2 && !this.f.secretDone) done('stormSecret');
    if (lvl >= 3 && !this.f.siteSeen) {
      this.f.siteSeen = true;
      this.advisors.say('valerius', L.wolves, 'wolves');
    }
    if (lvl >= 4) for (const w of this.wolves.wolves) if (!w.dead) w.hit(9999, w.pos);
    if (lvl >= 5 && !this.f.metallurgyDone) {
      g.kc.economy.stock.aeralite = Math.max(g.kc.economy.stock.aeralite, 20);
      this.unlock('windMetallurgy');
      done('windMetallurgy');
    }
    if (lvl >= 6) {
      const inf = g.kc.recruit.army().filter((s) => s.kind === 'swordsman' || s.kind === 'spearman');
      for (const s of inf) for (const it of ['windSword', 'windShield', 'windArmor'] as WindItem[]) if (!(it === 'windShield' && s.kind !== 'swordsman')) this.applyWind(s, it);
    }
    if (lvl >= 7 && !this.tribe.kneeling) {
      for (const m of this.tribe.warriors) if (!m.s.dead) m.s.hit(99999, m.s.pos);
      this.tribe.tharok.hp = this.tribe.tharok.maxHp * 0.1;
      this.tribe.surrender();
    }
    if (lvl >= 8) {
      if (!this.f.rewarded) {
        this.advisors.dismiss();
        this.modal?.remove();
        this.modal = null;
        this.grantRewards();
      }
      if (!this.f.scrollDone) done('stormScroll');
    }
    this.refreshTracker();
  }
  /** painel de testes do arco (só no modo `?teste`): câmera nos locais e atalhos de etapa */
  testPanel() {
    const box = el('div', 'stest closed');
    const head = el('button', 'stest-h', `${icon('bolt')}<span>Arco 1</span>`);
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
    btn('Ver tribo', () => this.look('tribe'));
    btn('Ver lobos', () => this.look('wolves'));
    btn('Guerra', () => this.skip('war'));
    btn('Derrota', () => this.skip('defeat'));
    btn('Segredo pesquisado', () => this.skip('secret'));
    btn('Lobos afastados', () => this.skip('cleared'));
    btn('Metalurgia', () => this.skip('metallurgy'));
    btn('Equipar infantaria', () => this.skip('equip'));
    btn('Rendição', () => this.skip('surrender'));
    btn('Pergaminho', () => this.skip('scroll'));
    box.appendChild(list);
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.appendChild(box);
  }

  /** câmera nos locais do arco (testes) */
  look(where: 'tribe' | 'aeralite' | 'wolves') {
    const p = where === 'tribe' ? new THREE.Vector3(TRIBE.x, 0, TRIBE.z) : where === 'wolves' ? this.wolves.den : new THREE.Vector3(AERALITE_SITE.x, 0, AERALITE_SITE.z);
    this.g.setView(p.x, p.z + 10, 0.35);
  }

  // ================================================================== salvamento
  soldierExtra(s: Soldier) {
    return { gear: { ...s.gear }, blade: s.blade?.owner === 'kingdom' ? 1 : (s as unknown as { barbarian?: boolean }).barbarian ? 2 : 0 };
  }
  applySoldierExtra(s: Soldier, d: { gear?: Soldier['gear']; blade?: number }) {
    if (d.gear) for (const it of ['windSword', 'windShield', 'windArmor'] as WindItem[]) if (d.gear[it]) this.applyWind(s, it);
    if (d.blade === 1) s.blade = new StormBlade(s, 'kingdom');
  }
  serialize() {
    return {
      f: { ...this.f },
      unlocked: [...this.unlockedSet],
      raidClock: this.raidClock,
      nextPeriodic: this.nextPeriodic,
      items: { ...this.items },
      advisors: this.advisors.serialize(),
      tribe: this.tribe.serialize(),
      wolves: this.wolves.serialize(),
      diplomacy: Diplomacy.tribe,
    };
  }
  load(d: ReturnType<StormArc['serialize']>) {
    Object.assign(this.f, d.f);
    this.unlockedSet = new Set(d.unlocked);
    this.raidClock = d.raidClock;
    this.nextPeriodic = d.nextPeriodic;
    this.items = { ...d.items };
    this.advisors.load(d.advisors);
    this.tribe.load(d.tribe);
    this.wolves.load(d.wolves);
    Diplomacy.tribe = d.diplomacy;
    if (this.f.wolvesCleared) {
      const dep = this.aeraliteDeposit;
      if (dep) dep.hidden = false;
    }
    if (this.f.rewarded) {
      for (const dd of this.g.deposits.deposits) if (dd.owner === 'tribe') dd.owner = 'kingdom';
      this.tribe.surrendered = true;
      const t = this.tribe.tharok;
      t.action = null;
      t.ai = true;
    } else if (this.f.surrendered) {
      // rendição salva antes das recompensas: Tharok ajoelhado de novo
      this.tribe.kneeling = false;
      this.tribe.surrender();
      this.f.surrendered = true;
    }
    this.refreshTracker();
  }
}
