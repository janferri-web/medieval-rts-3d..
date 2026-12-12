import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchMaterial } from '../render/Materials';
import { REALM } from '../world/FalconRealm';
import type { Avatar } from '../units/Avatar';
import { BALANCE } from '../config/balance';
import type { Game } from '../core/Game';
import type { CharacterVariant } from '../units/CharacterAssets';

type Pt = readonly [number, number];

/**
 * Barcos locais do Reino do Falcão (cenário, não combatem): chatos e de pouco calado, com um barqueiro
 * em pé que vara/rema e se agacha sob os arcos baixos. Seguem rotas fixas pelos canais; cada trecho
 * só é feito se houver água e vão livre sob as pontes com a maré atual — senão o barco espera.
 *
 * - `canal`: sai do Canal Principal, atravessa a enseada do porto e atraca no cais; depois volta.
 * - `circuito`: barco do estaleiro sobe o Braço Leste até a bacia do mercado e volta pelo Braço Oeste,
 *   contornando a aldeia, e entra de novo pelo Canal dos Estaleiros (circuito navegável).
 * - `aldeia`: canoas do braço secundário (só navegam na maré alta; na baixa ficam pousadas no lodo).
 */
interface Route {
  pts: Pt[];
  loop: boolean;
  /** espera nas pontas (s) */
  dwell: number;
  /** só com a maré alta (braço secundário) */
  tidal?: boolean;
}

/** calado e altura acima da água (barqueiro agachado) */
const DRAFT = 0.35, AIR = 1.15, AIR_STAND = 2.3;

export class LocalBoat {
  readonly root = new THREE.Group();
  readonly man: Avatar;
  /** distância percorrida na rota */
  s = 0;
  dir = 1;
  wait = 0;
  speed = 0;
  private clip = '';
  private len: number;
  private segs: { ax: number; az: number; bx: number; bz: number; L: number; at: number }[] = [];
  x = 0;
  z = 0;
  yaw = 0;
  bob = 0;
  /** parado por falta de água ou de vão */
  blocked = false;

  constructor(
    private g: Game,
    readonly id: string,
    readonly route: Route,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    variant: CharacterVariant,
    readonly cruise: number,
  ) {
    const hull = new THREE.Mesh(geo, mat);
    hull.castShadow = hull.receiveShadow = true;
    this.root.add(hull);
    let acc = 0;
    for (let i = 0; i < route.pts.length - 1 + (route.loop ? 1 : 0); i++) {
      const a = route.pts[i], b = route.pts[(i + 1) % route.pts.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.segs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], L, at: acc });
      acc += L;
    }
    this.len = acc;
    for (let i = 0; i < id.length; i++) this.bob += id.charCodeAt(i) * 0.37;
    this.man = g.units.avatarFor(variant);
    this.man.play('idle', { fade: 0 });
    g.scene.add(this.man.root);
    this.place(0);
  }

  private at(s: number, out: { x: number; z: number; yaw: number }) {
    s = this.route.loop ? ((s % this.len) + this.len) % this.len : Math.max(0, Math.min(this.len, s));
    let sg = this.segs[this.segs.length - 1];
    for (const q of this.segs) if (s <= q.at + q.L) {
      sg = q;
      break;
    }
    const t = sg.L > 0 ? (s - sg.at) / sg.L : 0;
    out.x = sg.ax + (sg.bx - sg.ax) * t;
    out.z = sg.az + (sg.bz - sg.az) * t;
    out.yaw = Math.atan2(sg.bx - sg.ax, sg.bz - sg.az) + (this.dir < 0 ? Math.PI : 0);
    return out;
  }
  private place(s: number) {
    const p = this.at(s, _o);
    this.x = p.x;
    this.z = p.z;
    let dy = p.yaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * 0.08;
  }

  /** o barco cabe aqui com a maré atual? (água e vão sob ponte) */
  private passable(x: number, z: number, crouch: boolean) {
    const W = this.g.world, lvl = this.g.naval.nav.level;
    if (lvl - W.heightAt(x, z) < DRAFT + 0.05) return false;
    const deck = W.bridgeAt(x, z);
    if (deck !== null && deck - 0.55 - lvl < (crouch ? AIR : AIR_STAND)) return false;
    return true;
  }

  update(dt: number, cam: THREE.Vector3) {
    const W = this.g.world, lvl = this.g.naval.nav.level;
    const R = this.route;
    if (R.tidal && lvl < 0.3) {
      // braço secundário seco: pousado no lodo, barqueiro parado
      this.speed = 0;
      this.blocked = true;
    } else if (this.wait > 0) {
      this.wait -= dt;
      this.speed = Math.max(0, this.speed - dt * 0.8);
    } else {
      // olha 4 m à frente: água e vão sob a ponte
      const ahead = this.at(this.s + this.dir * 4, _a);
      this.blocked = !this.passable(ahead.x, ahead.z, true);
      const want = this.blocked ? 0 : this.cruise;
      this.speed += Math.max(-dt * 0.9, Math.min(dt * 0.5, want - this.speed));
      this.s += this.speed * dt * this.dir;
      if (!R.loop && (this.s >= this.len || this.s <= 0)) {
        this.s = Math.max(0, Math.min(this.len, this.s));
        this.dir = -this.dir;
        this.wait = R.dwell;
        this.speed = 0;
      }
    }
    this.place(this.s);
    // altura: na água acompanha a maré e balança; no seco pousa no fundo
    const ground = W.heightAt(this.x, this.z);
    const afloat = lvl - ground > DRAFT;
    this.bob += dt;
    const y = afloat ? lvl + Math.sin(this.bob * 1.3) * 0.04 : ground + 0.12;
    this.root.position.set(this.x, y, this.z);
    this.root.rotation.set(afloat ? Math.sin(this.bob * 0.9) * 0.02 : 0.03, this.yaw, afloat ? Math.sin(this.bob * 1.1) * 0.025 : -0.04);
    // barqueiro: em pé na popa; agacha sob as pontes; vara quando anda
    const under = W.bridgeAt(this.x, this.z) !== null || W.bridgeAt(this.x + Math.sin(this.yaw) * 3, this.z + Math.cos(this.yaw) * 3) !== null;
    const clip = under ? 'crouch' : this.speed > 0.15 ? 'hoe' : 'idle';
    if (clip !== this.clip) {
      this.clip = clip;
      this.man.play(clip, { fade: 0.35 });
    }
    const back = -1.6;
    this.man.root.position.set(this.x + Math.sin(this.yaw) * back, y + 0.18, this.z + Math.cos(this.yaw) * back);
    this.man.root.rotation.set(0, this.yaw, 0);
    this.man.root.scale.setScalar(BALANCE.charScale);
    this.man.update(dt, cam.distanceTo(this.root.position));
  }
}

const _o = { x: 0, z: 0, yaw: 0 };
const _a = { x: 0, z: 0, yaw: 0 };

/** casco chato de tábuas (fundo plano, bordas baixas, proa levantada): ~6,5 × 1,6 m */
function flatBoat(L: number, B: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const H = 0.5;
  // fundo
  parts.push(new THREE.BoxGeometry(B * 0.86, 0.08, L * 0.9).translate(0, -DRAFT + 0.04, 0));
  // costados (levemente abertos)
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(0.06, H, L * 0.92).translate(0, -DRAFT + H / 2, 0);
    g.rotateZ(s * 0.18).translate((s * B) / 2 - s * 0.05, 0, 0);
    parts.push(g);
  }
  // proa e popa (painéis inclinados)
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(B * 0.9, 0.06, 0.9).translate(0, 0, 0.45).rotateX(-s * 0.55);
    g.translate(0, -DRAFT + 0.28, s * L * 0.42);
    if (s < 0) g.rotateY(Math.PI);
    parts.push(g);
  }
  // bancos
  for (const z of [-0.6, 0.9]) parts.push(new THREE.BoxGeometry(B * 0.8, 0.05, 0.28).translate(0, -DRAFT + H * 0.72, z));
  // vara do barqueiro (apoiada ao longo do barco)
  parts.push(new THREE.CylinderGeometry(0.025, 0.025, L * 0.9, 5).rotateX(Math.PI / 2).translate(B * 0.3, -DRAFT + H + 0.05, 0));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  g.computeVertexNormals();
  return g;
}

export class LocalBoats {
  readonly boats: LocalBoat[] = [];

  constructor(g: Game) {
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x4f3f31, roughness: 0.92 }), {});
    const geo = flatBoat(6.5, 1.7), small = flatBoat(5, 1.3);
    const R = REALM;
    const canal = (id: string) => R.canals.find((c) => c.id === id)!.pts as unknown as Pt[];
    const rev = (p: Pt[]) => [...p].reverse();
    // barco local: do Canal Principal, cruzando a enseada até o cais (ponto de atracação a oeste)
    const quayIn: Pt[] = [[-4, -60], [-2, -30], [0, -6], [0, 16], [-8, 30], [-26, 30], [-40, 22]];
    this.boats.push(new LocalBoat(g, 'canal', { pts: quayIn, loop: false, dwell: 40 }, geo, mat, 'worker_m_a', 1.4));
    // circuito do estaleiro: Canal dos Estaleiros → enseada → Braço Leste → bacia → Braço Oeste → baía → estaleiros
    const loop: Pt[] = [
      ...canal('estaleiro').slice(1),
      [204, -40],
      ...canal('leste'),
      [-6, -200],
      ...rev(canal('oeste')),
      [-30, 56],
      [20, 60],
    ];
    this.boats.push(new LocalBoat(g, 'circuito', { pts: loop, loop: true, dwell: 0 }, geo, mat, 'worker_m_b', 1.6));
    // segundo barco no mesmo circuito, em sentido contrário e meio caminho adiante
    const b2 = new LocalBoat(g, 'circuito2', { pts: loop, loop: true, dwell: 0 }, geo, mat, 'worker_f_a', 1.3);
    b2.dir = -1;
    b2.s = 420;
    this.boats.push(b2);
    // canoas da aldeia no braço secundário
    const arm = R.tidalArm.pts as unknown as Pt[];
    this.boats.push(new LocalBoat(g, 'aldeia', { pts: arm, loop: false, dwell: 30, tidal: true }, small, mat, 'worker_f_b', 1.0));
    const c2 = new LocalBoat(g, 'aldeia2', { pts: arm, loop: false, dwell: 50, tidal: true }, small, mat, 'worker_m_a', 0.9);
    c2.s = 120;
    this.boats.push(c2);
    for (const b of this.boats) g.scene.add(b.root);
  }

  update(dt: number, cam: THREE.Vector3) {
    for (const b of this.boats) b.update(dt, cam);
  }

  serialize() {
    return this.boats.map((b) => ({ id: b.id, s: Math.round(b.s * 10) / 10, d: b.dir, w: Math.round(b.wait) }));
  }
  load(d: ReturnType<LocalBoats['serialize']> | undefined) {
    for (const e of d ?? []) {
      const b = this.boats.find((o) => o.id === e.id);
      if (!b) continue;
      b.s = e.s;
      b.dir = e.d;
      b.wait = e.w;
    }
  }
}
