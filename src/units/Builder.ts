import * as THREE from 'three';
import type { Worker } from './Worker';
import type { Building } from '../buildings/Building';
import type { BuildingSystem } from '../buildings/BuildingSystem';
import type { Store } from '../buildings/Store';
import type { Particles } from '../fx/Particles';
import type { NavGrid } from '../game/NavGrid';
import { BALANCE } from '../config/balance';

type Phase = 'fetch' | 'prep' | 'build' | 'done';

/**
 * Construtor: transporta os materiais do armazém até o canteiro (toras no ombro, cestos de argila),
 * prepara e nivela o terreno com a enxada, levanta fundação e paredes martelando ao redor da obra
 * (o edifício surge progressivamente, de baixo para cima) e, ao terminar, volta disponível.
 */
export class BuilderRole {
  label = 'Construindo';
  phase: Phase = 'fetch';
  private carrying: 'wood' | 'clay' | null = null;
  private impacts = 0;
  private spot = 0;
  private lastSpot = -1;
  private spotT = 0;
  private hammering = false;
  private disposed = false;
  /** multiplicador de velocidade (melhorias do Ferreiro) */
  static speedMul: (w?: Worker) => number = () => 1;

  constructor(
    private w: Worker,
    readonly b: Building,
    private sys: BuildingSystem,
    private store: Store,
    private fx: Particles,
    private nav: NavGrid,
    private onDone: (b: Building) => void,
  ) {
    b.builderId = w.id;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('back', 'hammer', 'back');
    w.avatar.equip('carry', null, 'basket');
  }

  private free(p: THREE.Vector3) {
    const f = this.nav.nearestFree(p.x, p.z, 6);
    return f ? new THREE.Vector3(f.x, 0, f.y) : p;
  }

  private next() {
    if (this.disposed) return;
    const b = this.b;
    if (b.state === 'done') return this.finish();
    if (b.delivered < b.spec.trips) return this.fetch();
    if (b.prep < 1) return this.prepare();
    return this.build();
  }

  // ------------------------------------------------------------------ materiais
  private fetch() {
    this.phase = 'fetch';
    const kind: 'wood' | 'clay' = this.b.delivered % 2 === 0 ? 'wood' : 'clay';
    this.label = kind === 'wood' ? 'Buscando madeira para a obra' : 'Buscando argila para a obra';
    const dp = this.store.dropFor(kind);
    const w = this.w;
    w.moveClip = 'walk';
    const ok = w.moveTo(dp.stand.x, dp.stand.z, () => {
      w.faceTo(dp.facing, () => {
        this.carrying = kind;
        w.playAction('pickup', () => this.carryToSite());
      });
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) setTimeout(() => this.next(), 1500);
  }

  private carryToSite() {
    const w = this.w;
    const site = this.free(this.b.sitePoint());
    this.label = 'Levando material ao canteiro';
    const clip = this.carrying === 'wood' ? 'carryLog' : 'carryBasket';
    if (this.carrying === 'wood') {
      const logs = w.avatar.getSlot('carry');
      if (logs) w.avatar.attachObject('carry', logs, 'shoulder');
    }
    w.moveClip = clip;
    w.idleClip = this.carrying === 'wood' ? 'idleLog' : 'idleBasket';
    w.moveTo(site.x, site.z, () => {
      const c = this.b.sitePoint();
      w.faceTo(Math.atan2(c.x - w.pos.x, c.z - w.pos.z) + 0.6, () => w.playAction(this.carrying === 'wood' ? 'depositLog' : 'deposit', () => this.next()));
    }, { clip, speed: BALANCE.walkSpeed });
  }

  // ------------------------------------------------------------------ preparação do terreno
  private prepPoints(): THREE.Vector3[] {
    const s = this.b.spec;
    return [this.b.toWorld(-s.w * 0.2, 0, s.d * 0.15), this.b.toWorld(s.w * 0.2, 0, -s.d * 0.1), this.b.toWorld(0, 0, s.d * 0.3)];
  }
  private prepare() {
    this.phase = 'prep';
    this.label = 'Preparando o terreno';
    const w = this.w;
    w.idleClip = 'idle';
    w.avatar.equip('back', 'hammer', 'back');
    w.avatar.equip('main', 'hoe', 'twoHandHeadR');
    const i = Math.min(2, Math.floor(this.b.prep * 3 + 1e-3));
    const p = this.prepPoints()[i];
    w.moveTo(p.x, p.z, () => {
      this.impacts = 0;
      w.faceTo(Math.atan2(this.b.pos.x - w.pos.x, this.b.pos.z - w.pos.z) + 0.3, () => w.playAction('hoe', undefined, 0.3));
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
  }

  // ------------------------------------------------------------------ obra
  private workSpots(): THREE.Vector3[] {
    const s = this.b.spec;
    const hw = (this.b.castle ? 14.5 : s.w / 2) + 1.1, hd = (this.b.castle ? 11 : s.d / 2) + 1.1, cz = this.b.castle ? -3.5 : 0;
    return [[0, hd], [-hw, 0.2 * hd], [hw, -0.2 * hd], [0.5 * hw, hd], [-0.5 * hw, -hd], [hw, 0.5 * hd]].map(([x, z]) => this.free(this.b.toWorld(x, 0, z + cz)));
  }
  private build() {
    this.phase = 'build';
    const w = this.w;
    w.avatar.equip('main', 'hammer', 'rightFist');
    w.avatar.equip('back', null, 'back');
    const spots = this.workSpots();
    // próximo ponto: o mais perto do atual entre os não visitados recentemente (pouco vaivém)
    let p = spots[this.spot % spots.length];
    let bd = 1e9;
    for (let i = 0; i < spots.length; i++) {
      if (i === this.lastSpot) continue;
      const d = spots[i].distanceTo(this.w.pos);
      if (d < bd && d > 2) {
        bd = d;
        p = spots[i];
        this.spot = i;
      }
    }
    this.lastSpot = this.spot;
    this.hammering = false;
    this.label = this.b.progress < 0.15 ? 'Assentando a fundação' : this.b.progress < 0.8 ? 'Levantando paredes' : 'Finalizando o telhado';
    w.moveTo(p.x, p.z, () => {
      const c = this.b.castle ? this.b.toWorld(0, 0, -3.5) : this.b.pos;
      w.faceTo(Math.atan2(c.x - w.pos.x, c.z - w.pos.z), () => {
        this.hammering = true;
        this.spotT = 10 + Math.random() * 4;
        w.playAction(this.b.progress < 0.15 ? 'hammerLow' : 'hammer', undefined, 0.25, 1);
      });
    }, { clip: 'walk', speed: BALANCE.walkSpeed });
  }

  private finish() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.label = 'Obra concluída';
    this.w.action = null;
    this.w.anchored = false;
    this.b.builderId = null;
    this.onDone(this.b);
    this.w.goHome();
  }

  private started = false;
  update(dt: number) {
    if (this.disposed) return;
    if (!this.started) {
      this.started = true;
      return this.next();
    }
    if (this.phase === 'build' && this.hammering && this.w.action?.startsWith('hammer')) {
      const b = this.b;
      b.setProgress(b.progress + (dt / b.spec.time) * BuilderRole.speedMul(this.w) * BALANCE.build.speed);
      // a fundação termina: muda de golpes rentes ao chão para golpes em pé
      if (b.progress >= 0.15 && this.w.action === 'hammerLow') this.w.playAction('hammer', undefined, 0.3);
      this.spotT -= dt;
      if (b.progress >= 1) {
        b.complete();
        this.fx.burst('dust', b.pos.clone().setY(b.pos.y + 0.5), new THREE.Vector3(0, 1, 0), 8, 1.2, 1.5);
        return this.finish();
      }
      if (this.spotT <= 0) {
        this.w.action = null;
        this.build();
      }
    }
  }

  onEvent(name: string, clip: string) {
    const w = this.w;
    if (clip === 'pickup' && name === 'grab' && this.carrying) {
      if (this.carrying === 'wood') w.avatar.equip('carry', 'logs', 'basket');
      else w.avatar.equip('carry', 'basket', 'basket');
      return;
    }
    if ((clip === 'deposit' || clip === 'depositLog') && name === 'release' && this.carrying) {
      w.avatar.equip('carry', null, 'basket');
      this.carrying = null;
      w.moveClip = 'walk';
      w.idleClip = 'idle';
      this.b.addSiteMaterial();
      const p = this.b.sitePoint();
      this.fx.burst('dust', p.setY(p.y + 0.3), new THREE.Vector3(0, 0.3, 0), 3, 0.6, 1);
      return;
    }
    if (clip === 'hoe' && name === 'impact' && this.phase === 'prep') {
      const p = w.pos.clone().add(new THREE.Vector3(Math.sin(w.yaw) * 0.9, 0.1, Math.cos(w.yaw) * 0.9));
      this.fx.burst('dust', p, new THREE.Vector3(0, 0.6, 0), 4, 0.9, 1.1);
      if (++this.impacts >= BALANCE.build.prepStrikes) {
        // nivelamento progressivo em três etapas
        const before = this.b.prep;
        this.b.prep = Math.min(1, Math.round(before * 3 + 1) / 3);
        this.sys.flatten(this.b, 1 / Math.max(1, 3 - Math.round(before * 3)));
        w.action = null;
        if (this.b.prep >= 1) {
          w.avatar.equip('main', null, 'rightFist');
          this.next();
        } else this.prepare();
      }
      return;
    }
    if ((clip === 'hammer' || clip === 'hammerLow') && name === 'impact') {
      // lascas e poeira no ponto golpeado (altura da obra já erguida)
      const p = w.pos.clone().add(new THREE.Vector3(Math.sin(w.yaw) * 0.7, clip === 'hammerLow' ? 0.15 : 1.0, Math.cos(w.yaw) * 0.7));
      this.fx.burst('woodChip', p, new THREE.Vector3(-Math.sin(w.yaw), 0.8, -Math.cos(w.yaw)), 3, 1.6, 0.6);
      if (Math.random() < 0.4) this.fx.burst('dust', p, new THREE.Vector3(0, 0.4, 0), 1, 0.5, 1);
    }
  }

  dispose() {
    this.disposed = true;
    if (this.b.builderId === this.w.id) this.b.builderId = null;
    this.w.avatar.equip('main', null, 'rightFist');
    this.w.avatar.equip('back', null, 'back');
    this.w.avatar.equip('carry', null, 'basket');
    this.w.moveClip = 'walk';
    this.w.idleClip = 'idle';
  }
}
