import * as THREE from 'three';
import type { Avatar } from './Avatar';
import type { NavGrid } from '../game/NavGrid';
import type { WorldMap } from '../world/WorldMap';
import { damp } from '../utils/math';

export type UnitKind = 'worker' | 'swordsman' | 'spearman' | 'archer';
import type { FactionId, Target } from '../combat/Targets';

/** Prende a unidade a um objeto móvel (convés de navio, bote, muralha). */
export interface Carrier {
  obj: THREE.Object3D;
  local: THREE.Vector3;
  yaw: number;
  /** piso andável do convés (local): altura do piso ou null (amurada, mastro, castelo) — permite andar a bordo */
  deck?: (x: number, z: number) => number | null;
}
/** Deslocamento scriptado entre dois pontos que podem se mover (prancha, escada, descida ao bote). */
export interface Transfer {
  from: () => THREE.Vector3;
  to: () => THREE.Vector3;
  t: number;
  dur: number;
  arc: number; // altura do arco (salto/descida)
  clip: string;
  onDone: () => void;
  /** rumo fixo (mundo) durante o deslocamento — ex.: de frente para o costado na escada */
  face?: () => number;
  /** deslocamento sobre o convés deste navio (já a bordo: a câmera trata como convés) */
  deck?: THREE.Object3D;
}

const _v = new THREE.Vector2();

/**
 * Unidade móvel: segue caminhos do A*, gira suavemente (passos no lugar em giros grandes),
 * casa a cadência dos passos com a velocidade real e evita sobrepor outras unidades.
 */
export class Unit implements Target {
  static nextId = 1;
  readonly targetKind = 'unit' as const;
  faction: FactionId = 'kingdom';
  hp = 100;
  maxHp = 100;
  dead = false;
  carrier: Carrier | null = null;
  /** velocidade (m/s) andando sobre o convés em relação ao navio (0 = parado no posto) */
  deckSpeed = 0;
  transfer: Transfer | null = null;
  onDied?: (u: Unit) => void;
  get alive() {
    return !this.dead;
  }
  aimPoint(out: THREE.Vector3) {
    return out.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
  }
  /** dano recebido (implementação base; subclasses reagem com animações) */
  hit(damage: number, _from: THREE.Vector3, _opts?: { fire?: boolean; point?: THREE.Vector3; heavy?: boolean }) {
    if (this.dead) return;
    this.hp -= damage;
    if (this.hp <= 0) this.die();
  }
  die() {
    if (this.dead) return;
    this.dead = true;
    this.hp = 0;
    this.stop();
    this.anchored = true;
    this.onDied?.(this);
  }
  readonly id = Unit.nextId++;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  protected yawGoal = 0;
  path: THREE.Vector2[] = [];
  private pathIdx = 0;
  speed = 0;
  /** clipe de locomoção e de repouso atuais */
  moveClip = 'walk';
  idleClip = 'idle';
  moveSpeed = 1.35;
  /** clipe de ação em execução (trabalho, combate...) — bloqueia a locomoção */
  action: string | null = null;
  private onArrive: (() => void) | null = null;
  private blockT = 0;
  private prevD = Infinity;
  /** a bordo: direção forçada do olhar (mirar um alvo) */
  faceOverride: number | null = null;
  private turnCb: (() => void) | null = null;
  private wadeT = 0;
  /** verificação (s) de água funda sob uma unidade parada */
  private drownT = 1;
  /** efeito de passos na água (respingos/ondas), injetado pelo jogo */
  static onWade?: (u: Unit, depth: number) => void;
  /** girando no lugar até a orientação pedida */
  get turning() {
    return this.turnCb !== null;
  }
  readonly sep = new THREE.Vector2();
  selected = false;
  radius = 0.38;
  /** corpo alongado (cavalo): meia-distância do eixo ao longo do rumo — a separação usa uma cápsula */
  bodyHalf = 0;
  /** raio da cápsula do corpo (0 = usa `radius`) */
  bodyR = 0;
  /** resposta da velocidade (1/s) e frenagem máxima (m/s²): cavalos não param de um galope num instante */
  accel = 8;
  brake = 40;
  /** giro máximo (rad/s) andando e parado */
  turnMax = 4.5;
  turnMaxIdle = 3.2;
  name = '';
  /** quando verdadeiro, outras unidades desviam, mas esta não é empurrada (trabalhando) */
  anchored = false;
  lastPathFail = false;

  constructor(
    readonly kind: UnitKind,
    readonly avatar: Avatar,
    protected nav: NavGrid,
    protected world: WorldMap,
  ) {}

  get moving() {
    return this.pathIdx < this.path.length;
  }

  place(x: number, z: number, yaw = 0) {
    this.pos.set(x, this.world.groundAt(x, z), z);
    this.yaw = this.yawGoal = yaw;
    this.syncAvatar();
  }

  moveTo(x: number, z: number, onArrive?: () => void, opts: { clip?: string; speed?: number } = {}): boolean {
    // preso num bolsão (sem saída pela grade): sai atravessando o bloqueio imediato em volta
    const p = this.nav.findPath(this.pos.x, this.pos.z, x, z) ?? this.nav.findPath(this.pos.x, this.pos.z, x, z, 4);
    this.action = null;
    this.anchored = false;
    if (opts.clip) this.moveClip = opts.clip;
    if (opts.speed) this.moveSpeed = opts.speed;
    if (!p) {
      this.lastPathFail = true;
      this.path = [];
      this.pathIdx = 0;
      return false;
    }
    this.lastPathFail = false;
    this.path = p;
    this.pathIdx = 0;
    this.onArrive = onArrive ?? null;
    return true;
  }

  stop() {
    this.path = [];
    this.pathIdx = 0;
    this.onArrive = null;
  }

  /** Gira até `yaw` (com passos se necessário) e chama `cb`. */
  faceTo(yaw: number, cb?: () => void) {
    this.yawGoal = yaw;
    this.turnCb = cb ?? null;
  }

  /** Executa um clipe de ação; `then` ao terminar (clipes sem repetição). */
  playAction(name: string, then?: () => void, fade = 0.25, timeScale = 1) {
    this.action = name;
    this.avatar.play(name, { fade, restart: true, timeScale });
    this.avatar.onFinished = (clip) => {
      if (clip !== name) return;
      if (then) then();
    };
  }

  /** posição mundial do carregador (convés) */
  private carrierPos(out: THREE.Vector3) {
    return out.copy(this.carrier!.local).applyMatrix4(this.carrier!.obj.matrixWorld);
  }

  update(dt: number) {
    const av = this.avatar;
    // deslocamento scriptado (prancha, escada, bote)
    if (this.transfer) {
      const tr = this.transfer;
      tr.t = Math.min(1, tr.t + dt / tr.dur);
      const a = tr.from(), b = tr.to();
      this.pos.lerpVectors(a, b, tr.t);
      this.pos.y += Math.sin(Math.PI * tr.t) * tr.arc;
      const dx = b.x - a.x, dz = b.z - a.z;
      if (tr.face) this.yaw += angDiff(tr.face(), this.yaw) * Math.min(1, dt * 8);
      else if (Math.hypot(dx, dz) > 0.2) {
        const want = Math.atan2(dx, dz);
        this.yaw += angDiff(want, this.yaw) * Math.min(1, dt * 8);
      }
      if (!this.dead) av.play(tr.clip, { fade: 0.2, timeScale: tr.clip === 'walk' || tr.clip.endsWith('Walk') ? Math.max(0.6, Math.hypot(dx, dz) / tr.dur / (av.clipSpeed(tr.clip) || 1.3)) : 1 });
      this.syncAvatar();
      if (tr.t >= 1) {
        this.transfer = null;
        tr.onDone();
      }
      return;
    }
    // a bordo: acompanha o convés (balanço, adernamento) com os pés no piso
    if (this.carrier) {
      this.carrierPos(this.pos);
      const parentYaw = new THREE.Euler().setFromQuaternion(this.carrier.obj.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
      const want = parentYaw + this.carrier.yaw;
      this.yaw += angDiff(this.faceOverride !== null ? this.faceOverride : want, this.yaw) * Math.min(1, dt * (this.deckSpeed > 0.05 ? 8 : 4));
      if (!this.action && !this.dead) {
        // andando sobre o convés: passo com a cadência da velocidade real em relação ao piso
        if (this.deckSpeed > 0.05) {
          const wc = av.clip('klWalk') ? 'klWalk' : 'walk';
          av.play(wc, { fade: 0.25, timeScale: Math.max(0.5, this.deckSpeed / (av.clipSpeed(wc) || 1.3)) });
        } else av.play(this.idleClip, { fade: 0.35 });
      }
      this.syncAvatar();
      return;
    }
    // parado em água funda fora de qualquer piso (empurrado para fora do píer, salvamento antigo):
    // sai andando até a margem livre mais próxima — nunca fica no fundo do lago
    if (!this.moving && !this.dead && (this.drownT -= dt) <= 0) {
      this.drownT = 2;
      if (this.world.waterAt(this.pos.x, this.pos.z) - this.world.groundAt(this.pos.x, this.pos.z) > 0.9) {
        const q = this.nav.nearestFree(this.pos.x, this.pos.z, 30);
        if (q) {
          this.path = [q];
          this.pathIdx = 0;
          this.onArrive = null;
        }
      }
    }
    let wantSpeed = 0;
    if (this.moving) {
      const t = this.path[this.pathIdx];
      _v.set(t.x - this.pos.x, t.y - this.pos.z);
      const d = _v.length();
      const last = this.pathIdx === this.path.length - 1;
      // chegada bloqueada (alguém parado na vaga final, empurrão da separação): a menos de 1 m e quase
      // parado por mais de 1,2 s conta como chegada — ninguém fica preso para sempre diante do destino
      // (progresso real: a distância quase não cai, por mais que a unidade empurre)
      const stalled = last && d < 1 && this.prevD - d < 0.2 * dt;
      this.prevD = d;
      this.blockT = stalled ? this.blockT + dt : 0;
      if (d < (last ? 0.12 : 0.6) || this.blockT > 1.2) {
        this.blockT = 0;
        this.pathIdx++;
        if (!this.moving) {
          this.speed = 0;
          const cb = this.onArrive;
          this.onArrive = null;
          cb?.();
        }
      } else {
        this.yawGoal = Math.atan2(_v.x, _v.y);
        const turnErr = Math.abs(angDiff(this.yawGoal, this.yaw));
        // desacelera em curvas fechadas e na chegada
        wantSpeed = this.moveSpeed * Math.max(0.15, 1 - turnErr / 1.6) * (last ? Math.min(1, 0.4 + d / 1.5) : 1);
        // distância de frenagem até o fim do caminho (só pesa para quem tem frenagem limitada)
        if (this.brake < 20) {
          const end = this.path[this.path.length - 1];
          const rem = Math.hypot(end.x - this.pos.x, end.y - this.pos.z);
          wantSpeed = Math.min(wantSpeed, Math.sqrt(2 * this.brake * rem) + 0.4);
        }
        // água rasa: passos mais lentos (a cadência acompanha a velocidade real), respingos e ondas
        // profundidade medida dos pés (tabuleiro de ponte, píer e plataformas ficam fora d'água)
        const wd = this.world.waterAt(this.pos.x, this.pos.z) - this.world.groundAt(this.pos.x, this.pos.z);
        if (wd > 0.06) {
          wantSpeed *= Math.max(0.42, 1 - wd * 1.3);
          this.wadeT -= dt;
          if (this.wadeT <= 0 && this.speed > 0.2) {
            this.wadeT = 0.32;
            Unit.onWade?.(this, wd);
          }
        }
      }
    }
    // acelera pela resposta; desacelera no máximo pela frenagem
    if (this.brake < 20) {
      const ns = damp(this.speed, wantSpeed, this.accel * (wantSpeed < this.speed ? 1.6 : 1), dt);
      this.speed = Math.max(ns, this.speed - this.brake * dt);
    } else this.speed = damp(this.speed, wantSpeed, this.accel, dt);
    // giro suave
    const err = angDiff(this.yawGoal, this.yaw);
    const rate = this.moving ? this.turnMax : this.turnMaxIdle;
    this.yaw += Math.sign(err) * Math.min(Math.abs(err), rate * dt);
    if (Math.abs(err) < 0.03 && this.turnCb) {
      const cb = this.turnCb;
      this.turnCb = null;
      cb();
    }
    // deslocamento + separação
    if (this.speed > 0.01) {
      this.pos.x += Math.sin(this.yaw) * this.speed * dt;
      this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    }
    if (!this.anchored && this.sep.lengthSq() > 0) {
      const nx = this.pos.x + this.sep.x * dt, nz = this.pos.z + this.sep.y * dt;
      if (this.nav.isFree(nx, nz)) {
        this.pos.x = nx;
        this.pos.z = nz;
      }
    }
    this.pos.y = this.world.groundAt(this.pos.x, this.pos.z);
    // animação de locomoção
    if (!this.action && !this.dead) {
      const turning = Math.abs(err) > 0.25 && this.speed < 0.2;
      if (this.speed > 0.05 || turning) {
        this.pickMoveClip();
        const cs = av.clipSpeed(this.moveClip) || 1.3;
        av.play(this.moveClip, { fade: 0.3, timeScale: turning && this.speed < 0.2 ? 0.55 : this.locoScale(cs) });
      } else av.play(this.idleClip, { fade: 0.35 });
    }
    this.syncAvatar();
  }

  /** escolha do clipe de locomoção pela velocidade real (cavalaria: passo × galope) */
  protected pickMoveClip() {}
  /** velocidade de reprodução do clipe de locomoção (cadência = velocidade real ÷ velocidade do clipe) */
  protected locoScale(clipSpeed: number) {
    return Math.max(0.35, this.speed / clipSpeed);
  }

  protected syncAvatar() {
    this.avatar.root.position.copy(this.pos);
    // o setter do Euler recalcula o quaternion: só quando o rumo mudou
    if (this.avatar.root.rotation.y !== this.yaw) this.avatar.root.rotation.y = this.yaw;
  }
}

export function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
