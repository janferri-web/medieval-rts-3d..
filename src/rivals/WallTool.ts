import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { KingdomController } from '../game/KingdomController';
import { BUILDINGS, BuildingId } from '../buildings/BuildingTypes';
import type { Building } from '../buildings/Building';
import type { Cost } from '../game/Economy';
import { costHtml, icon } from '../ui/KingdomUI';

/** comprimento de cada lanço (os modelos têm 6,1 m: 0,1 m de sobreposição escondida pelo pilar) */
export const WALL_STEP = 6;
const MAX_SEGS = 24;

interface Seg {
  id: BuildingId;
  x: number;
  z: number;
  y: number;
  ok: boolean;
  why: string;
}

/**
 * Ferramenta de muralha: toque no início e no fim (ou arraste os dois pontos com toques seguidos);
 * a linha vira lanços de 6 m, cada um um edifício próprio (vida, dano e ruína por lanço), com um portão
 * no lanço escolhido (setas da barra de colocação movem o portão; sem portão = posição −1). Lanços
 * sobre obstáculo ou água ficam vermelhos e são pulados. Os construtores seguem de lanço em lanço.
 */
export class WallTool {
  a: THREE.Vector3 | null = null;
  b: THREE.Vector3 | null = null;
  segs: Seg[] = [];
  yaw = 0;
  /** índice do lanço que vira portão (−1 = nenhum) */
  gate = -1;
  private ghosts = new THREE.Group();
  private pool = new Map<string, THREE.Object3D[]>();
  private mark: THREE.Mesh;

  constructor(private g: Game, private k: KingdomController) {
    this.ghosts.name = 'muralha.previa';
    g.scene.add(this.ghosts);
    this.mark = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 6, 12), new THREE.MeshBasicMaterial({ color: 0xe6c25a, transparent: true, opacity: 0.6, depthWrite: false }));
    this.mark.visible = false;
    g.scene.add(this.mark);
  }

  get active() {
    return this.k.mode?.kind === 'wall';
  }
  begin() {
    this.a = this.b = null;
    this.segs = [];
    this.gate = -1;
    this.clearGhosts();
  }
  tap(p: THREE.Vector3) {
    if (!this.a || (this.a && this.b && this.segs.length)) {
      // primeiro toque (ou recomeço depois de uma linha pronta e não confirmada): ponto inicial
      if (this.a && this.b) {
        this.a = this.b;
        this.b = null;
      } else this.a = p.clone();
      this.segs = [];
      this.clearGhosts();
      this.mark.position.set(this.a.x, this.g.world.groundAt(this.a.x, this.a.z) + 3, this.a.z);
      this.mark.visible = true;
      this.info();
      return;
    }
    this.b = p.clone();
    this.layout();
  }
  /** move o portão ao longo da linha (setas da barra) */
  shiftGate(d: 1 | -1) {
    if (!this.segs.length) return;
    const n = this.segs.length;
    this.gate = this.gate < 0 ? (d > 0 ? Math.floor(n / 2) : -1) : this.gate + d;
    if (this.gate >= n) this.gate = -1;
    if (this.gate < -1) this.gate = n - 1;
    this.layout();
  }

  private layout() {
    const a = this.a!, b = this.b!;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    const n = Math.max(1, Math.min(MAX_SEGS, Math.round(L / WALL_STEP)));
    const ux = L > 0.01 ? dx / L : 1, uz = L > 0.01 ? dz / L : 0;
    // eixo local X do modelo ao longo da linha; +Z local (fora) à esquerda de quem vai de a para b
    this.yaw = Math.atan2(-uz, ux);
    if (this.gate >= n) this.gate = -1;
    const sys = this.k.buildings;
    this.segs = [];
    for (let i = 0; i < n; i++) {
      const x = a.x + ux * WALL_STEP * (i + 0.5), z = a.z + uz * WALL_STEP * (i + 0.5);
      const id: BuildingId = i === this.gate ? 'gate' : 'wall';
      const c = sys.check(id, x, z, this.yaw, { access: null, wall: true });
      this.segs.push({ id, x, z, y: c.y, ok: c.ok, why: c.reasons[0] ?? '' });
    }
    this.mark.visible = false;
    this.drawGhosts();
    this.info();
  }
  cost(): Cost {
    const out: Cost = {};
    for (const s of this.segs) {
      if (!s.ok) continue;
      for (const [r, v] of Object.entries(BUILDINGS[s.id].cost)) out[r as keyof Cost] = (out[r as keyof Cost] ?? 0) + (v ?? 0);
    }
    return out;
  }
  get ok() {
    return this.segs.some((s) => s.ok) && this.k.economy.canAfford(this.cost());
  }
  info() {
    const pb = this.k.placeBar;
    if (!this.a) return pb.setInfo(`<b>Muralha</b> toque no início`, false);
    if (!this.segs.length) return pb.setInfo(`<b>Muralha</b> toque no fim`, false);
    const okN = this.segs.filter((s) => s.ok).length;
    const bad = this.segs.length - okN;
    const why = bad ? `<span class="bad">${bad} lanço${bad > 1 ? 's' : ''} pulado${bad > 1 ? 's' : ''}: ${this.segs.find((s) => !s.ok)!.why}</span>` : '';
    const gate = this.gate >= 0 ? ` ${icon('door')}portão` : '';
    pb.setInfo(`<b>Muralha</b> ${okN}×${WALL_STEP} m${gate} ${costHtml(this.cost(), this.k.economy)} ${why}`, this.ok);
  }

  private ghost(id: BuildingId, i: number) {
    const key = id;
    let list = this.pool.get(key);
    if (!list) this.pool.set(key, (list = []));
    while (list.length <= i) {
      const o = this.k.buildings.ghostObject(id).clone();
      list.push(o);
    }
    return list[i];
  }
  private drawGhosts() {
    this.clearGhosts();
    const used = new Map<string, number>();
    for (const s of this.segs) {
      const n = used.get(s.id) ?? 0;
      used.set(s.id, n + 1);
      const o = this.ghost(s.id, n);
      o.position.set(s.x, s.y, s.z);
      o.rotation.y = this.yaw;
      o.traverse((m) => {
        const mesh = m as THREE.Mesh;
        if (mesh.isMesh) mesh.material = s.ok ? this.k.buildings.ghostOk : this.k.buildings.ghostBad;
      });
      this.ghosts.add(o);
    }
  }
  private clearGhosts() {
    while (this.ghosts.children.length) this.ghosts.remove(this.ghosts.children[0]);
  }
  cancel() {
    this.clearGhosts();
    this.mark.visible = false;
    this.a = this.b = null;
    this.segs = [];
  }

  /** confirma: paga os lanços válidos, abre as obras e manda até 3 construtores */
  confirm(): boolean {
    if (!this.ok) return false;
    const cost = this.cost();
    if (!this.k.economy.spend(cost)) return false;
    const placed: Building[] = [];
    for (const s of this.segs) {
      if (!s.ok) continue;
      const b = this.k.buildings.place(s.id, s.x, s.z, this.yaw, s.y);
      b.paid = { ...BUILDINGS[s.id].cost };
      placed.push(b);
    }
    for (let i = 0; i < 3 && i < placed.length; i++) {
      const target = placed[Math.floor((i * placed.length) / 3)];
      const w = this.k.takeAvailable(target.pos);
      if (w) this.k.assignBuilder(w, target);
    }
    this.k.toasts.say(`Muralha: ${placed.length} lanço${placed.length > 1 ? 's' : ''} em obra`, 'wall');
    this.cancel();
    return true;
  }

  /** construtor terminou um lanço: segue para o lanço sem construtor mais próximo */
  next(done: Building, w: import('../units/Worker').Worker | null) {
    if (!w || w.dead) return;
    let best: Building | null = null, bd = 60;
    for (const b of this.k.buildings.buildings) {
      if ((b.spec.id !== 'wall' && b.spec.id !== 'gate') || b.state !== 'building' || b.builderId !== null) continue;
      const d = b.pos.distanceTo(done.pos);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    if (best && w.available) this.k.assignBuilder(w, best);
  }
}
