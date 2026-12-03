import * as THREE from 'three';
import type { Soldier } from '../units/Soldier';
import type { StormFX } from './StormFX';
import type { Sfx } from '../fx/Sfx';
import { STORM, BladeOwner } from './StormConfig';

const _o = new THREE.Vector3();

/** comprimento útil da lâmina (m, espaço da arma) por tipo de espada */
const BLADE_LEN: Record<string, number> = { sword: 0.9, barbSword: 0.83, tharokSword: 1.06, windSword: 0.92, kaelSword: 0.98 };

/**
 * Lâmina da Tempestade de um guerreiro: ativação com clipe próprio (carga → ignição), duração,
 * recarga, dano elemental e atordoamento nos golpes. Os efeitos visuais e sonoros ficam no
 * `StormFX` compartilhado e seguem a espada (posição e rotação) em qualquer animação.
 */
export class StormBlade {
  /** contexto global (efeitos e sons), definido pelo jogo */
  static ctx: { fx: StormFX; sfx: Sfx } | null = null;
  state: 'off' | 'charging' | 'active' = 'off';
  /** tempo restante da lâmina acesa */
  t = 0;
  /** recarga restante */
  cd = 0;
  /** ativação automática pela IA (tribo); o reino ativa pelo botão */
  auto: boolean;
  /** clipe de canalização próprio (heróis); padrão: o do espadachim */
  channelClip: string | null = null;

  constructor(
    readonly s: Soldier,
    readonly owner: BladeOwner,
    auto = owner !== 'kingdom',
  ) {
    this.auto = auto;
  }

  /** intensidade visual dos arcos */
  get power() {
    return this.owner === 'tharok' ? 1.8 : this.owner === 'kael' ? 1.6 : 1;
  }
  get cfg() {
    return STORM.blade[this.owner];
  }
  get active() {
    return this.state === 'active';
  }
  get ready() {
    return this.state === 'off' && this.cd <= 0 && !this.s.dead;
  }
  /** 0..1 para os indicadores (duração restante ou recarga) */
  get gauge() {
    if (this.state === 'active') return this.t / this.cfg.duration;
    if (this.cd > 0) return 1 - this.cd / this.cfg.cooldown;
    return 1;
  }

  /** segmento da lâmina no mundo (base, ponta, eixo lateral) — falso se não houver espada */
  seg = (a: THREE.Vector3, b: THREE.Vector3, side: THREE.Vector3): boolean => {
    if (this.s.dead && this.state === 'off') return false;
    const obj = this.s.avatar.getSlot('main');
    if (!obj || !obj.parent) return false;
    const kind = (obj.userData.kind as string) ?? 'sword';
    const len = BLADE_LEN[kind] ?? 0.9;
    obj.updateWorldMatrix(true, false);
    a.set(0, 0.11, 0).applyMatrix4(obj.matrixWorld);
    b.set(0, len, 0).applyMatrix4(obj.matrixWorld);
    _o.setFromMatrixPosition(obj.matrixWorld);
    side.set(1, 0, 0).applyMatrix4(obj.matrixWorld).sub(_o).normalize();
    return true;
  };

  /** começa a ativação (clipe de carga); devolve falso se não puder */
  activate(): boolean {
    if (!this.ready || this.s.stunT > 0 || this.s.transfer || this.s.carrier) return false;
    this.state = 'charging';
    this.s.stop();
    const clip = this.channelClip ?? (this.s.avatar.getSlot('shield') ? 'swStorm' : 'swStormH');
    this.s.playAction(clip, () => {
      this.s.action = null;
      // se a ignição não chegou (interrompida), acende mesmo assim
      if (this.state === 'charging') this.ignite();
    }, 0.2);
    return true;
  }

  /** eventos do clipe de ativação */
  onEvent(name: string) {
    const c = StormBlade.ctx;
    if (name === 'charge' && this.state === 'charging' && c) {
      c.fx.attach(this.s.id, this.seg, this.power, true);
      c.sfx.stormCharge(this.s.pos.x, this.s.pos.z, this.owner === 'tharok' ? 1.3 : 1);
    }
    if (name === 'ignite' && this.state === 'charging') this.ignite();
  }

  private ignite() {
    const c = StormBlade.ctx;
    this.state = 'active';
    this.t = this.cfg.duration;
    if (c) {
      c.fx.attach(this.s.id, this.seg, this.power, false);
      const tip = new THREE.Vector3(), base = new THREE.Vector3(), side = new THREE.Vector3();
      if (this.seg(base, tip, side)) c.fx.flash(tip, this.owner === 'tharok' ? 9 : 6);
      c.sfx.zap(this.s.pos.x, this.s.pos.z, 0.7);
    }
  }

  /** apaga (fim da duração, morte, rendição) com dissipação gradual */
  extinguish(cooldown = true) {
    if (this.state === 'off') return;
    this.state = 'off';
    this.t = 0;
    if (cooldown) this.cd = this.cfg.cooldown;
    StormBlade.ctx?.fx.detach(this.s.id, STORM.blade.fade);
  }

  update(dt: number) {
    if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);
    if (this.state === 'active') {
      this.t -= dt;
      if (this.t <= 0 || this.s.dead) this.extinguish();
    } else if (this.state === 'charging' && (this.s.dead || this.s.stunT > 0)) {
      this.state = 'off';
      this.cd = this.cfg.cooldown * 0.5;
      StormBlade.ctx?.fx.detach(this.s.id, 0.4);
    }
  }

  /** dano elemental e atordoamento de um golpe com a lâmina acesa */
  strike(base: number): { elemental: number; stun: number } | null {
    if (this.state !== 'active') return null;
    const c = this.cfg;
    return { elemental: base * c.elemental, stun: Math.random() < c.chance ? c.stun : 0 };
  }

  serialize() {
    return { owner: this.owner, cd: this.cd };
  }
}
