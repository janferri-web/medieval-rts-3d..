import type * as THREE from 'three';
import { BALANCE } from '../config/balance';
import type { Worker } from './Worker';

/**
 * Explorador: o trabalhador deixa a função (setRole já devolveu a carga/vaga), anda até o ponto
 * escolhido no mapa, olha em volta por alguns segundos e volta sozinho ao ponto de reunião
 * (Salão Real ou Porto), ficando disponível. A neblina se abre sozinha pelo caminho:
 * toda unidade do reino é fonte de visão (`Campaign.sources`).
 */
export class ExploreRole {
  label = 'Explorando';
  private arrived = false;
  private retryT = 0;
  /** tempo olhando em volta no destino antes de voltar */
  private watchT = 2.5;
  private done = false;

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
    this.label = 'Explorador · voltando';
  }

  update(dt: number) {
    if (this.done) return;
    if (this.arrived) {
      // chegou: um instante no destino e volta ao ponto de reunião (o explorado fica descoberto)
      if ((this.watchT -= dt) <= 0) {
        this.done = true;
        const w = this.w;
        w.setRole(null);
        w.goHome();
      }
      return;
    }
    if (this.w.moving) return;
    // parou no caminho (desvio bloqueado): tenta de novo de tempos em tempos, senão fica onde está
    if ((this.retryT += dt) > 3) {
      this.retryT = 0;
      if (!this.w.moveTo(this.to.x, this.to.z, () => this.arrive(), { clip: 'walk', speed: BALANCE.walkSpeed * 1.15 })) this.arrive();
    }
  }
  onEvent() {}
  dispose() {}
}
