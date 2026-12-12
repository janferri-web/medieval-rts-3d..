import * as THREE from 'three';
import { IN_FALCON } from '../world/Region';
import type { WorldMap } from '../world/WorldMap';
import type { NavGrid } from '../game/NavGrid';
import type { Unit } from '../units/Unit';
import type { Sfx } from '../fx/Sfx';
import type { SpriteFX } from '../fx/SpriteFX';
import type { Target } from '../combat/Targets';
import { Wolf } from '../storm/Wolves';
import type { WolfPose } from '../storm/WolfModel';
import { BALANCE } from '../config/balance';
import { AERALITE_SITE, MAP, TRIBE } from '../world/MapConfig';
import { RNG } from '../utils/random';

const B = BALANCE.forestWolves;

interface Pack {
  home: THREE.Vector3;
  /** clareiras da área (pontos de descanso e de passagem) */
  spots: THREE.Vector3[];
  wolves: Wolf[];
  goal: THREE.Vector3;
  roamT: number;
  /** lobos abatidos aguardando reposição (s restantes) */
  refill: number[];
  /** ângulo de onde a alcateia cerca a presa (null fora da caça) */
  ring: number | null;
}

/**
 * Lobos soltos pela floresta: alcateias pequenas que vivem em áreas da mata fechada, descansam nas
 * clareiras e vagueiam entre elas seguindo a loba-alfa. Ignoram trabalhadores e tropas que passam
 * longe; quando um campeão (Kael) chega perto, ficam alerta, rosnam e atacam em cerco. Um lobo ferido
 * chama a alcateia contra o agressor. Lobos abatidos deixam couro para quem os derrubou
 * (`onKill`) e, depois de um tempo, a alcateia é reposta longe dos olhos do campeão.
 * Mesmo corpo animado e mesmas ações dos lobos do arco (`Wolf`/`Wolf3D`).
 */
export class ForestWolves {
  readonly group = new THREE.Group();
  readonly packs: Pack[] = [];
  private rng = new RNG(MAP.seed + 503);
  private nextId = 1000;
  onKill?: (w: Wolf, by: unknown) => void;

  constructor(
    private world: WorldMap,
    private nav: NavGrid,
    private units: () => Unit[],
    private sfx: Sfx,
    private fx: SpriteFX,
  ) {
    this.group.name = 'lobos da floresta';
    const homes = this.findHomes();
    for (const h of homes) {
      const pack: Pack = { home: h.home, spots: h.spots, wolves: [], goal: h.home.clone(), roamT: this.rng.range(10, 40), refill: [], ring: null };
      const n = this.rng.int(B.size[0], B.size[1]);
      for (let i = 0; i < n; i++) this.spawn(pack, i);
      this.packs.push(pack);
    }
  }

  /** todos os lobos (vivos e corpos) — alvos de combate */
  get wolves() {
    const out: Wolf[] = [];
    for (const p of this.packs) out.push(...p.wolves);
    return out;
  }

  /** áreas das alcateias: miolo da mata, perto de clareiras, longe da aldeia, da tribo e da mina */
  private findHomes() {
    // Reino do Falcão: sem alcateias (nada de confronto nesta etapa)
    if (IN_FALCON) return [];
    const w = this.world;
    const cands: THREE.Vector3[] = [];
    const clear = (x: number, z: number, r: number) => {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (!this.nav.isFree(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false;
      }
      return this.nav.isFree(x, z);
    };
    const b = w.bounds;
    for (let z = MAP.legacyZ0 + 20; z < b.z1 - 20; z += 5)
      for (let x = b.x0 + 20; x < MAP.legacyX1 - 20; x += 5) {
        if (!w.isPlayable(x, z) || w.forest.sample(x, z) < 0.8 || w.andes.sample(x, z) > 0.2 || w.village.sample(x, z) > 0.02) continue;
        if (w.waterDepth(x, z) > 0 || w.slopeAt(x, z) > 0.35 || w.path.sample(x, z) > 0.2) continue;
        if (Math.hypot(x - TRIBE.x, z - TRIBE.z) < TRIBE.territory + 45 || Math.hypot(x - AERALITE_SITE.x, z - AERALITE_SITE.z) < 75) continue;
        if (!clear(x, z, 3)) continue;
        cands.push(new THREE.Vector3(x, w.heightAt(x, z), z));
      }
    // sorteio determinístico, espaçado (≥ 80 m entre alcateias)
    const order = cands.map((c, i) => ({ c, k: this.rng.next() + i * 0 }));
    order.sort((a, b2) => a.k - b2.k);
    const homes: { home: THREE.Vector3; spots: THREE.Vector3[] }[] = [];
    for (const { c } of order) {
      if (homes.length >= B.packs) break;
      if (homes.some((h) => h.home.distanceTo(c) < 80)) continue;
      const spots = cands.filter((o) => o.distanceTo(c) < B.range && o.distanceTo(c) > 10);
      if (spots.length < 4) continue;
      // poucas clareiras afastadas entre si (pontos de descanso)
      const pick: THREE.Vector3[] = [c];
      for (const s of spots) if (pick.length < 5 && pick.every((p) => p.distanceTo(s) > 14)) pick.push(s);
      homes.push({ home: c, spots: pick });
    }
    return homes;
  }

  private spawn(pack: Pack, i: number) {
    const a = (i / 4) * Math.PI * 2 + this.rng.range(0, 1);
    const q = this.nav.nearestFree(pack.home.x + Math.cos(a) * 2.5, pack.home.z + Math.sin(a) * 2.5, 6) ?? new THREE.Vector2(pack.home.x, pack.home.z);
    const w = new Wolf(this.nextId++, this.rng.int(0, 2), q.x, q.y, this.world, this.nav, B.hp);
    w.yaw = this.rng.range(0, Math.PI * 2);
    w.t = this.rng.range(0, 10);
    w.onHurt = (ww, by) => this.alarm(pack, ww, by);
    w.onDeath = (ww, by) => {
      pack.refill.push(B.respawn);
      this.onKill?.(ww, by);
    };
    pack.wolves.push(w);
    this.group.add(w.body.root);
    return w;
  }

  /** um lobo ferido chama a alcateia contra o agressor */
  private alarm(pack: Pack, w: Wolf, by: Unit | null) {
    if (!by || by.dead) return;
    this.sfx.growl(w.pos.x, w.pos.z);
    for (const o of pack.wolves) {
      if (o.dead || o.state === 'stunned') continue;
      if (o.state !== 'chase' || !o.prey || o.prey.dead) {
        o.prey = by;
        o.state = 'chase';
        o.t = 0;
      }
    }
  }

  /** campeão mais próximo da alcateia (os lobos só caçam personagens especiais) */
  private champion(p: THREE.Vector3, r: number): { u: Unit; d: number } | null {
    let best: Unit | null = null, bd = r;
    for (const u of this.units()) {
      if (u.dead || !(u as unknown as { isChampion?: boolean }).isChampion || u.carrier || u.avatar.root.userData.hidden) continue;
      if ((u as unknown as { incapacitated?: boolean }).incapacitated) continue;
      const d = Math.hypot(u.pos.x - p.x, u.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = u;
      }
    }
    return best ? { u: best, d: bd } : null;
  }

  update(dt: number, camPos: THREE.Vector3) {
    for (const pack of this.packs) this.updatePack(pack, dt, camPos);
  }

  private updatePack(pack: Pack, dt: number, camPos: THREE.Vector3) {
    // reposição: um lobo novo volta à área quando nenhum campeão está por perto
    for (let i = pack.refill.length - 1; i >= 0; i--) {
      pack.refill[i] -= dt;
      if (pack.refill[i] > 0 || this.champion(pack.home, 70)) continue;
      pack.refill.splice(i, 1);
      const dead = pack.wolves.findIndex((w) => w.dead);
      if (dead >= 0) {
        this.group.remove(pack.wolves[dead].body.root);
        pack.wolves.splice(dead, 1);
      }
      this.spawn(pack, pack.wolves.length);
    }
    const alpha = pack.wolves.find((w) => !w.dead);
    // vaguear: a alfa vai de clareira em clareira, as outras seguem em leque; pausas para descansar
    pack.roamT -= dt;
    if (pack.roamT <= 0) {
      pack.roamT = this.rng.range(25, 70);
      pack.goal = pack.spots[this.rng.int(0, pack.spots.length - 1)].clone();
    }
    const near = alpha ? this.champion(alpha.pos, B.notice) : null;
    if (!pack.wolves.some((o) => !o.dead && o.state === 'chase')) pack.ring = null;
    for (const w of pack.wolves) {
      if (w.dead) {
        w.step(dt);
        // o corpo afunda devagar no capim e some
        if (w.t > B.corpse) w.body.root.visible = false;
        continue;
      }
      if (w.state === 'stunned') {
        w.stunT -= dt;
        if (w.stunT <= 0) w.state = w.prey ? 'chase' : 'alert';
      }
      // campeão por perto: vigilância → rosnado → ataque
      if (near && (w.state === 'rest' || w.state === 'roam' || w.state === 'return')) {
        w.state = 'alert';
        w.t = 0;
        w.prey = near.u;
        w.halt();
      }
      switch (w.state) {
        case 'rest':
        case 'roam': {
          const off = w === alpha ? 0 : 2.2 + (w.id % 3) * 1.3;
          const a = w.id * 1.7;
          const spot = new THREE.Vector3(pack.goal.x + Math.cos(a) * off, 0, pack.goal.z + Math.sin(a) * off);
          const d = Math.hypot(spot.x - w.pos.x, spot.z - w.pos.z);
          if (d > 3) {
            w.state = 'roam';
            w.go(spot, w === alpha ? B.walk : d > 8 ? B.trot : B.walk);
          } else if (w.arrived) w.state = 'rest';
          break;
        }
        case 'alert': {
          const p = w.prey;
          if (!p || p.dead || p.pos.distanceTo(w.pos) > B.notice + 6) {
            w.state = 'return';
            break;
          }
          w.face(p.pos, dt);
          const d = p.pos.distanceTo(w.pos);
          if (w.t > 0.8 && (d < B.aggro || w.t > 3.5)) {
            w.state = 'growl';
            w.t = 0;
            this.sfx.growl(w.pos.x, w.pos.z);
          }
          break;
        }
        case 'growl': {
          const p = w.prey;
          if (!p || p.dead) {
            w.state = 'return';
            break;
          }
          w.face(p.pos, dt);
          if (p.pos.distanceTo(w.pos) > 6) w.go(p.pos, 0.6);
          else w.halt();
          if (w.t > 1.2) {
            w.state = 'chase';
            w.t = 0;
          }
          break;
        }
        case 'chase': {
          const p = w.prey;
          const inc = p && (p as unknown as { incapacitated?: boolean }).incapacitated;
          if (!p || p.dead || inc || Math.hypot(p.pos.x - pack.home.x, p.pos.z - pack.home.z) > B.range + B.leash) {
            w.state = 'return';
            w.prey = null;
            break;
          }
          const d = Math.hypot(p.pos.x - w.pos.x, p.pos.z - w.pos.z);
          // cerco: cada lobo ocupa um ângulo em volta da presa, a partir do lado de onde a alcateia
          // chegou (fixado no início da caça) — nunca todos à frente da lâmina
          const ring = pack.wolves.filter((o) => !o.dead && o.state === 'chase');
          if (pack.ring === null) pack.ring = Math.atan2(w.pos.x - p.pos.x, w.pos.z - p.pos.z);
          const k = ring.indexOf(w), n = ring.length;
          const a = pack.ring + (k - (n - 1) / 2) * (n > 2 ? Math.min(1.35, 4.4 / (n - 1)) : 1.2);
          const dst = new THREE.Vector3(p.pos.x + Math.sin(a) * 1.15, 0, p.pos.z + Math.cos(a) * 1.15);
          const ds = Math.hypot(dst.x - w.pos.x, dst.z - w.pos.z);
          if (ds > 0.7 && !(d < B.reach + 0.4 && w.biting)) w.go(dst, d > 5 ? B.run : ds > 2 ? B.trot : B.walk * 1.6);
          else w.halt();
          if (d < B.reach + 0.4 && w.speed < 1.2) {
            const off = w.face(p.pos, dt);
            if (w.cd <= 0 && off < 0.5) {
              w.cd = B.cd * this.rng.range(0.85, 1.3);
              w.startBite();
              this.sfx.growl(w.pos.x, w.pos.z);
            }
          }
          if (w.biteReady() && !p.dead && Math.hypot(p.pos.x - w.pos.x, p.pos.z - w.pos.z) < B.reach + 0.8) {
            (p as unknown as Target).hit(B.dmg * this.rng.range(0.8, 1.2), w.pos, { by: w });
            const m = w.body.mouth(new THREE.Vector3());
            this.fx.emit('dust', m.x, m.y, m.z, 3, { spread: 0.2, size: 0.25, vy: 0.4 });
          }
          break;
        }
        case 'return': {
          w.prey = null;
          if (Math.hypot(pack.goal.x - w.pos.x, pack.goal.z - w.pos.z) > 4) w.go(pack.goal, B.trot);
          else {
            w.state = 'rest';
            w.t = 0;
          }
          break;
        }
      }
      w.step(dt);
    }
    // corpos animados só perto da câmera
    for (const w of pack.wolves) {
      if (w.dead && w.t > B.corpse) continue;
      const far = camPos.distanceTo(w.pos) > 200;
      w.body.root.visible = !far;
      if (far) continue;
      const pose: WolfPose = w.state === 'rest' && w.t > 5 ? 'lie' : w.state === 'alert' ? 'alert' : w.state === 'growl' || (w.state === 'chase' && w.speed < 0.5) ? 'growl' : 'stand';
      w.animate(dt, pose, camPos);
    }
  }

  serialize() {
    return this.packs.map((p) => ({ w: p.wolves.map((w) => ({ x: w.pos.x, z: w.pos.z, hp: w.hp, dead: w.dead })), refill: p.refill.slice() }));
  }
  load(d: ReturnType<ForestWolves['serialize']> | undefined) {
    if (!d) return;
    d.forEach((s, i) => {
      const p = this.packs[i];
      if (!p) return;
      s.w.forEach((ws, j) => {
        const w = p.wolves[j];
        if (!w) return;
        w.pos.set(ws.x, this.world.heightAt(ws.x, ws.z), ws.z);
        w.hp = ws.hp;
        if (ws.dead && !w.dead) {
          w.state = 'dead';
          w.t = B.corpse + 1;
          w.body.die();
          w.body.root.visible = false;
        }
      });
      p.refill = s.refill.slice();
    });
  }
}
