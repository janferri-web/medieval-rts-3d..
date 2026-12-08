import type * as THREE from 'three';
import { BALANCE } from '../config/balance';
import type { Worker } from './Worker';

/**
 * Explorador: o trabalhador deixa a função (setRole já devolveu a carga/vaga), anda até o ponto
 * escolhido no mapa e fica ali de vigia até nova ordem. A neblina se abre sozinha pelo caminho:
 * toda unidade do reino é fonte de visão (`Campaign.sources`).
 */
export class ExploreRole {
  label = 'Explorando';
  private arrived = false;
  private retryT = 0;

  constructor(
    private w: Worker,
    private to: THREE.Vector3,
  ) {}

  /** começa a caminhada; false se não há caminho por terra */
  start() {
    const w = this.w;
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', null, 'basket');
    w.state = 'CAMINHAR';
    return w.moveTo(this.to.x, this.to.z, () => this.arrive(), { clip: 'walk', speed: BALANCE.walkSpeed * 1.15 });
  }
  private arrive() {
    this.arrived = true;
    this.w.state = 'IDLE';
    this.label = 'Explorador · de vigia';
  }

  update(dt: number) {
    if (this.arrived || this.w.moving) return;
    // parou no caminho (desvio bloqueado): tenta de novo de tempos em tempos, senão fica onde está
    if ((this.retryT += dt) > 3) {
      this.retryT = 0;
      if (!this.w.moveTo(this.to.x, this.to.z, () => this.arrive(), { clip: 'walk', speed: BALANCE.walkSpeed * 1.15 })) this.arrive();
    }
  }
  onEvent() {}
  dispose() {}
}
