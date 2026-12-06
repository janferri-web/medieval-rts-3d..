import * as THREE from 'three';
import type { Adventure, Mission, Objective } from './Adventure';
import { ARVEN } from './ArvenConfig';
import { Prop, penKit, tracksKit } from './QuestModels';
import { Wolf } from '../storm/Wolves';
import type { Worker } from '../units/Worker';
import type { Herd } from '../animals/Herd';
import type { Target } from '../combat/Targets';

type Stage = 'offer' | 'talk' | 'fence' | 'search' | 'fight' | 'report' | 'done';
type WMode = 'lurk' | 'home' | 'circle' | 'crouch' | 'leap' | 'recover' | 'bite';

const KING_OFFER = 'Arven, os pastores perderam mais ovelhas esta noite. Um lobo feroz voltou a rondar os currais. Procure a pastora na estrada oeste. Ela conhece o rastro.';
const KING_WIN = 'Os pastores voltaram a abrir o curral. Receba esta espada da minha guarda pelo serviço prestado ao reino.';
const _v = new THREE.Vector3();

/**
 * Missão 2 — O Lobo dos Pastores. A oeste do Salão Real, na orla da floresta: a pastora mostra a
 * cerca arrombada (lã na madeira, pegadas), o rastro leva a uma clareira e o lobo — um animal só,
 * separado da alcateia da Aeralita e das alcateias da floresta — ronda em círculos e avisa o bote
 * antes de saltar. Depois da vitória o curral é reaberto e as ovelhas pastam fora da cerca.
 */
export class MissionWolf implements Mission {
  readonly id = 'wolf';
  readonly title = 'O Lobo dos Pastores';
  readonly brief = 'Um lobo feroz ronda os currais a oeste do Salão Real. A pastora conhece o rastro.';
  state: Mission['state'] = 'locked';
  stage: Stage = 'offer';
  private pen: Prop | null = null;
  private tracks: Prop | null = null;
  private penAt = new THREE.Vector3();
  private clearing = new THREE.Vector3();
  private gap = new THREE.Vector3();
  private lady: Worker | null = null;
  private herd: Herd | null = null;
  wolf: Wolf | null = null;
  private mode: WMode = 'lurk';
  private mt = 0;
  private ang = 0;
  private dir = 1;
  private leapCd = 2.5;
  private leapDir = new THREE.Vector2();
  private leapHit = false;
  private warned = 0;
  private rewarded = false;

  constructor(private a: Adventure) {
    const W = ARVEN.wolf;
    const p = a.findOpen(W.pen.x, W.pen.z, 8, 30, 0.2);
    this.penAt.set(p.x, a.g.world.heightAt(p.x, p.z), p.z);
    const c = a.findOpen(W.clearing.x, W.clearing.z, 5, 30, 0.3);
    this.clearing.set(c.x, a.g.world.heightAt(c.x, c.z), c.z);
  }
  private get g() {
    return this.a.g;
  }

  steps() {
    const order: Stage[] = ['talk', 'fence', 'search', 'fight', 'report', 'done'];
    const i = order.indexOf(this.stage);
    const st = (text: string, from: number, to: number) => ({ text, done: i > to, now: i >= from && i <= to });
    return [st('Fale com a pastora na estrada oeste', 0, 0), st('Examine a cerca arrombada do curral', 1, 1), st('Siga o rastro até a clareira', 2, 2), st('Derrote o lobo', 3, 3), st('Volte à pastora', 4, 4)];
  }
  objective(): Objective | null {
    const l = this.lady;
    switch (this.stage) {
      case 'talk':
        return l ? { text: 'Fale com a pastora na estrada oeste', hint: 'Converse com a pastora', x: l.pos.x, z: l.pos.z } : null;
      case 'fence':
        return { text: 'Examine a cerca arrombada do curral', hint: 'Examine a cerca arrombada', x: this.gap.x, z: this.gap.z };
      case 'search':
        return { text: 'Procure o lobo na clareira', hint: 'Procure o lobo nesta área', x: this.clearing.x, z: this.clearing.z, area: ARVEN.wolf.searchRadius };
      case 'fight':
        return this.wolf ? { text: 'Derrote o lobo', hint: 'Defenda ou recue quando ele armar o bote', x: this.wolf.pos.x, z: this.wolf.pos.z } : null;
      case 'report':
        return l ? { text: 'Volte à pastora', hint: 'Conte à pastora que o lobo caiu', x: l.pos.x, z: l.pos.z } : null;
      default:
        return null;
    }
  }

  offer() {
    if (this.state !== 'available') return;
    this.a.hud.dialog({
      title: this.title,
      who: 'Mensagem do rei',
      text: KING_OFFER,
      buttons: [
        { label: 'Aceitar e acompanhar', primary: true, fn: () => this.accept() },
        { label: 'Depois', fn: () => this.a.hud.pulseMissions(true) },
      ],
    });
  }
  accept() {
    if (this.state !== 'available') return;
    this.state = 'active';
    this.stage = 'talk';
    this.a.track(this.id);
    this.a.toast('Missão aceita: procure a pastora na estrada oeste', 'quest');
  }

  // ================================================================== mundo
  private build() {
    const g = this.g, W = ARVEN.wolf, a = this.a;
    const done = this.state === 'done';
    this.setPen(!done);
    // rebanho do curral (figurante: fora do salvamento e da economia)
    const h = g.addHerd(this.penAt.clone(), W.sheep, 0);
    (h as unknown as { quest: boolean }).quest = true;
    this.herd = h;
    this.placeHerd(done);
    this.lady = a.npc('worker_f_a', W.shepherdess.x, W.shepherdess.z, Math.PI * 0.5, 'Pastora Inês', 'Pastora');
    this.lady.avatar.equip('main', 'staff', 'rightFist');
    a.addInteraction({
      id: 'wolf-talk',
      label: 'Conversar',
      icon: 'talk',
      r: 3.4,
      pos: () => (this.lady && (this.stage === 'talk' || this.stage === 'report') && this.state === 'active' ? this.lady.pos : null),
      run: () => this.talk(),
    });
    a.addInteraction({
      id: 'wolf-fence',
      label: 'Examinar',
      icon: 'collect',
      r: 3.2,
      pos: () => (this.stage === 'fence' ? this.gap : null),
      run: () => this.examine(),
    });
    if (!done) this.spawnWolf();
  }
  private setPen(broken: boolean) {
    const g = this.g;
    this.pen?.dispose();
    this.tracks?.dispose();
    this.tracks = null;
    this.pen = new Prop(this.a.propTex, penKit(6.5, broken), this.penAt.x, this.penAt.y, this.penAt.z, 0, 1.6, g.nav);
    g.scene.add(this.pen.group);
    this.gap.copy(this.pen.world(-8.2, 0, 0));
    if (!broken) return;
    // pegadas do vão arrombado em direção à clareira
    const dx = this.clearing.x - this.gap.x, dz = this.clearing.z - this.gap.z;
    const yaw = Math.atan2(dx, dz);
    const steps: [number, number, number][] = [];
    for (let i = 0; i < 16; i++) steps.push([(i % 2 ? 0.14 : -0.14) + Math.sin(i * 0.7) * 0.25, i * 0.85, 0]);
    this.tracks = new Prop(this.a.propTex, tracksKit(steps), this.gap.x, g.world.heightAt(this.gap.x, this.gap.z), this.gap.z, yaw, 0.2);
    // as pegadas acompanham o relevo
    this.tracks.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const p = m.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        this.tracks!.world(p.getX(i), 0, p.getZ(i), _v);
        p.setY(i, g.world.heightAt(_v.x, _v.z) - this.tracks!.y + 0.035);
      }
      p.needsUpdate = true;
    });
    g.scene.add(this.tracks.group);
  }
  /** ovelhas presas no curral (missão em aberto) ou pastando fora da cerca (lobo derrotado) */
  private placeHerd(free: boolean) {
    const h = this.herd!;
    if (free) {
      h.pasture.set(this.penAt.x + 17, 0, this.penAt.z + 4);
      h.radius = 13;
    } else {
      h.pasture.copy(this.penAt);
      h.radius = 4.2;
    }
    h.sheep.forEach((s, i) => {
      const a = i * 2.4, r = (free ? 7 : 2.2) * (0.4 + ((i * 37) % 10) / 16);
      s.x = h.pasture.x + Math.cos(a) * r;
      s.z = h.pasture.z + Math.sin(a) * r;
      s.tx = s.x;
      s.tz = s.z;
    });
  }
  private spawnWolf() {
    const g = this.g, W = ARVEN.wolf;
    const w = new Wolf(9001, 2, this.clearing.x, this.clearing.z, g.world, g.nav, W.hp);
    w.body.root.scale.setScalar(W.scale);
    w.radius = 0.9;
    w.yaw = 1.1;
    (w as unknown as { boss: boolean }).boss = true;
    g.scene.add(w.body.root);
    this.wolf = w;
    this.mode = 'lurk';
    const prev = g.combat.creatures;
    const all: (Target & { pos: THREE.Vector3 })[] = [];
    g.combat.creatures = () => {
      all.length = 0;
      for (const c of prev()) all.push(c);
      if (this.wolf && !this.wolf.dead) all.push(this.wolf);
      return all;
    };
    w.onDeath = () => this.wolfDown();
  }

  // ================================================================== conversa e pistas
  private talk() {
    const hud = this.a.hud;
    if (this.stage === 'talk') {
      hud.dialog({
        title: 'Pastora Inês',
        who: 'Pastora',
        ic: 'talk',
        text: 'Graças aos céus, o rei mandou alguém. Ele veio de novo esta noite e arrombou a cerca do curral. Deixou lã na madeira e pegadas na terra — venha ver, o rastro segue para a mata.',
        buttons: [
          {
            label: 'Mostre-me a cerca',
            primary: true,
            fn: () => {
              this.stage = 'fence';
            },
          },
        ],
      });
    } else if (this.stage === 'report') this.reward();
  }
  private examine() {
    if (this.stage !== 'fence') return;
    this.a.hud.dialog({
      title: 'Cerca arrombada',
      who: 'Diário de Arven',
      ic: 'collect',
      text: 'Varas partidas de fora para dentro, tufos de lã presos na madeira lascada. As pegadas são de um lobo grande e seguem para oeste, até uma clareira na orla da floresta.',
      buttons: [
        {
          label: 'Seguir o rastro',
          primary: true,
          fn: () => {
            this.stage = 'search';
          },
        },
      ],
    });
  }

  // ================================================================== o lobo
  update(dt: number) {
    const w = this.wolf, c = this.a.arven!;
    if (!w) return;
    const cam = this.g.camera.position;
    if (w.dead) {
      w.step(dt);
      w.animate(dt, 'stand', cam);
      this.mt += dt;
      if (this.mt > 40) {
        w.body.root.removeFromParent();
        this.wolf = null;
      }
      return;
    }
    const W = ARVEN.wolf;
    const d = Math.hypot(c.pos.x - w.pos.x, c.pos.z - w.pos.z);
    this.mt += dt;
    let pose: 'stand' | 'alert' | 'growl' | 'lie' = 'stand';
    let lift = 0, pitch = 0;
    if (this.mode === 'lurk') {
      w.state = 'rest';
      pose = d < W.notice * 2.2 ? 'alert' : 'lie';
      // repara em Arven (ou é ferido de longe): começa a rondar
      if (c.alive && (d < W.notice || w.hp < w.maxHp)) {
        this.setMode('circle');
        this.ang = Math.atan2(w.pos.z - c.pos.z, w.pos.x - c.pos.x);
        this.leapCd = 2.2;
        if (this.state === 'active' && this.stage !== 'fight') this.stage = 'fight';
        else if (this.state === 'available') {
          // encontrado por acaso, antes da mensagem do rei
          this.state = 'active';
          this.stage = 'fight';
          this.a.track(this.id);
        }
        this.g.heroes.hud.flash('O lobo! Defenda ou recue quando ele armar o bote');
      }
    } else if (!c.alive || this.mode === 'home' || d > W.giveUp || Math.hypot(w.pos.x - this.clearing.x, w.pos.z - this.clearing.z) > W.leash) {
      // presa caída ou fugiu para longe: volta para a clareira (não persegue pelo mapa todo)
      if (this.mode !== 'home') this.setMode('home');
      w.state = 'return';
      w.go(this.clearing, 3);
      if (Math.hypot(w.pos.x - this.clearing.x, w.pos.z - this.clearing.z) < 3) {
        w.halt();
        this.setMode('lurk');
        if (!c.alive) w.hp = Math.min(w.maxHp, w.hp + w.maxHp * 0.25);
      }
    } else if (this.mode === 'circle') {
      w.state = 'chase';
      // ronda em círculo, invertendo o sentido de vez em quando
      this.ang += (this.dir * W.circleSpeed * dt) / W.circleR;
      if (Math.sin(this.mt * 0.9 + 1) > 0.985) this.dir = -this.dir;
      const r = d > W.circleR * 2.2 ? W.circleR * 0.6 : W.circleR;
      _v.set(c.pos.x + Math.cos(this.ang) * r, 0, c.pos.z + Math.sin(this.ang) * r);
      if (!this.g.nav.isFree(_v.x, _v.z)) this.dir = -this.dir;
      w.go(_v, d > W.circleR * 1.8 ? 7.5 : W.circleSpeed);
      pose = 'growl';
      this.leapCd -= dt;
      if (this.leapCd <= 0 && d < W.circleR * 1.5 && d > 2.6) {
        w.halt();
        this.setMode('crouch');
        if (this.warned++ < 3) this.g.heroes.hud.flash('O lobo arma o bote!');
      } else if (d < 2.2 && w.cd <= 0) {
        w.halt();
        w.startBite();
        this.setMode('bite');
      }
    } else if (this.mode === 'crouch') {
      // aviso do bote: encara, agacha e rosna
      w.speed *= Math.max(0, 1 - dt * 8);
      w.face(c.pos, dt * 2);
      pose = 'growl';
      const k = Math.min(1, this.mt / W.crouch);
      lift = -0.2 * W.scale * Math.sin(k * Math.PI * 0.5);
      pitch = 0.14 * k;
      if (this.mt >= W.crouch) {
        this.leapDir.set(c.pos.x - w.pos.x, c.pos.z - w.pos.z).normalize();
        w.yaw = Math.atan2(this.leapDir.x, this.leapDir.y);
        this.leapHit = false;
        this.setMode('leap');
        this.g.sfx.growl(w.pos.x, w.pos.z, true);
      }
    } else if (this.mode === 'leap') {
      const u = Math.min(1, this.mt / W.leap);
      const nx = w.pos.x + this.leapDir.x * W.leapSpeed * dt, nz = w.pos.z + this.leapDir.y * W.leapSpeed * dt;
      if (this.g.nav.isFree(nx, nz)) w.pos.set(nx, this.g.world.heightAt(nx, nz), nz);
      w.speed = 0;
      lift = Math.sin(u * Math.PI) * 1.05;
      pitch = -0.5 * Math.cos(u * Math.PI);
      if (!this.leapHit && Math.hypot(c.pos.x - w.pos.x, c.pos.z - w.pos.z) < 1.5) {
        this.leapHit = true;
        c.hit(W.leapDmg, w.pos, { by: w, heavy: true });
      }
      if (u >= 1) {
        this.setMode('recover');
        const [a, b] = W.leapCd;
        this.leapCd = a + (b - a) * (0.5 + 0.5 * Math.sin(this.ang * 7.3));
      }
    } else if (this.mode === 'recover') {
      // depois do bote fica um instante exposto
      w.face(c.pos, dt * 0.5);
      pose = 'alert';
      if (this.mt >= W.recover) this.setMode('circle');
    } else if (this.mode === 'bite') {
      w.face(c.pos, dt);
      pose = 'growl';
      if (w.biteReady() && Math.hypot(c.pos.x - w.pos.x, c.pos.z - w.pos.z) < 2.5) c.hit(W.biteDmg, w.pos, { by: w });
      if (!w.biting && this.mt > 0.5) {
        w.cd = 2.2;
        this.setMode('circle');
      }
    }
    if (this.mode !== 'leap') w.step(dt);
    w.animate(dt, pose, cam);
    w.body.root.position.y += lift;
    w.body.root.rotation.x = pitch;
  }
  private setMode(m: WMode) {
    this.mode = m;
    this.mt = 0;
  }
  private wolfDown() {
    this.mt = 0;
    if (this.state === 'locked' || this.state === 'available') {
      this.state = 'active';
      this.a.track(this.id);
    }
    this.stage = 'report';
    this.a.arven!.inventory.add('leather', 1);
    this.g.heroes.hud.flash('O lobo caiu — volte à pastora');
  }

  private reward() {
    if (this.rewarded) return;
    const a = this.a, L = a.arven!.loadout, R = ARVEN.wolf.reward;
    this.rewarded = true;
    L.earn(R.coins);
    L.add(R.gear);
    this.state = 'done';
    this.stage = 'done';
    // o curral reabre: cerca consertada, ovelhas pastando fora
    this.setPen(false);
    this.placeHerd(true);
    a.hud.reward({
      title: 'O curral reabre',
      text: KING_WIN,
      coins: R.coins,
      gear: R.gear,
      then: () => a.hud.pulseMissions(!!a.nextAvailable()),
    });
  }

  onDown() {
    if (this.stage !== 'fight') return null;
    // retoma junto ao curral; o lobo volta para a clareira e recupera parte das forças
    return { x: this.gap.x - 2, z: this.gap.z + 3, yaw: -Math.PI / 2 };
  }

  serialize() {
    return { state: this.state, stage: this.stage === 'fight' ? 'search' : this.stage, rewarded: this.rewarded };
  }
  load(d: ReturnType<MissionWolf['serialize']> | undefined) {
    if (d) {
      this.state = d.state;
      this.stage = d.stage as Stage;
      this.rewarded = !!d.rewarded;
    }
    this.build();
    // lobo já abatido, falta só avisar a pastora
    if (this.stage === 'report' && this.wolf) {
      this.wolf.body.root.removeFromParent();
      this.wolf.state = 'dead';
      this.wolf = null;
    }
  }
}
