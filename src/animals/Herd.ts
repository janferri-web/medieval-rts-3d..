import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { SheepRenderer, SheepVisual } from './SheepRenderer';
import { BALANCE } from '../config/balance';
import { RNG } from '../utils/random';
import { TerrainType } from '../world/WorldMap';

type SheepState = 'graze' | 'walk' | 'run' | 'rest' | 'drink' | 'alert' | 'look' | 'held' | 'follow';

export interface Sheep extends SheepVisual {
  id: number;
  state: SheepState;
  timer: number;
  speed: number;
  tx: number;
  tz: number;
  age: number; // s desde o nascimento
  mother: Sheep | null;
  woolAmount: number; // 0..1 (lã para tosquia)
  heading: number;
}

const _n = new THREE.Vector3();

/**
 * Rebanho: comportamento coletivo simples e natural (pastam espalhadas, mantêm pequenas
 * distâncias, seguem a vizinhança quando o grupo se desloca, voltam à área de pastoreio,
 * procuram pasto bom, bebem na margem, deitam para ruminar, reagem a pessoas e fogem de
 * movimentos bruscos). Atualização simplificada quando o rebanho está fora de vista.
 */
export class Herd {
  static nextId = 1;
  readonly id = Herd.nextId++;
  readonly sheep: Sheep[] = [];
  /** centro e raio da área de pastoreio */
  pasture = new THREE.Vector3();
  radius = 26;
  /** quando conduzido pelo pastor: o centro vai sendo puxado para o destino */
  lead: THREE.Vector3 | null = null;
  births = 0;
  private birthT = 0;
  private rng: RNG;
  private nextSheep = 1;
  private lowRate = 0;

  constructor(
    private world: WorldMap,
    private renderer: SheepRenderer,
    center: THREE.Vector3,
    count: number,
    seed = 7,
  ) {
    this.rng = new RNG(seed);
    this.pasture.copy(center);
    for (let i = 0; i < count; i++) {
      const a = this.rng.next() * Math.PI * 2, r = Math.sqrt(this.rng.next()) * this.radius * 0.6;
      this.add(center.x + Math.cos(a) * r, center.z + Math.sin(a) * r, this.rng.range(BALANCE.sheep.growUp, BALANCE.sheep.growUp * 4), null);
    }
  }

  /** nova ovelha (adulta ou cordeiro) com variação de raça/tamanho/cor */
  add(x: number, z: number, age: number, mother: Sheep | null) {
    const r = this.rng;
    const k = r.next();
    // lã creme (maioria), branca, acastanhada e algumas escuras
    const tint = k < 0.55 ? new THREE.Color(1, 0.97, 0.9) : k < 0.78 ? new THREE.Color(1.08, 1.06, 1.02) : k < 0.92 ? new THREE.Color(0.82, 0.72, 0.6) : k < 0.97 ? new THREE.Color(0.45, 0.38, 0.32) : new THREE.Color(0.2, 0.18, 0.17);
    tint.multiplyScalar(r.range(0.94, 1.04));
    const s: Sheep = {
      id: this.nextSheep++,
      x, z, y: this.world.heightAt(x, z), yaw: r.next() * Math.PI * 2, heading: 0, pitch: 0, roll: 0,
      scale: 1, clipA: 'graze', timeA: r.next() * 3, clipB: 'graze', timeB: 0, mixB: 0,
      wool: r.range(0.55, 0.9), woolAmount: r.range(0.3, 0.9), tint, darkFace: r.next() < 0.3 ? 1 : 0,
      state: 'graze', timer: r.range(2, 10), speed: 0, tx: x, tz: z, age, mother,
    };
    s.heading = s.yaw;
    this.sheep.push(s);
    return s;
  }

  get center() {
    let x = 0, z = 0;
    for (const s of this.sheep) {
      x += s.x;
      z += s.z;
    }
    const n = Math.max(1, this.sheep.length);
    return new THREE.Vector3(x / n, 0, z / n);
  }
  get woolReady() {
    return this.sheep.filter((s) => s.age > BALANCE.sheep.growUp && s.woolAmount >= 0.95);
  }

  /** passo/qualidade do pasto num ponto (capim > puna > solo) e se é andável para a ovelha */
  private ok(x: number, z: number) {
    const W = this.world;
    if (W.waterDepth(x, z) > 0.12 || W.slopeAt(x, z) > 0.5) return false;
    const t = W.terrainTypeAt(x, z);
    return t !== TerrainType.Rock && t !== TerrainType.Mountain && t !== TerrainType.DeepWater;
  }
  private grass(x: number, z: number) {
    const W = this.world;
    const t = W.terrainTypeAt(x, z);
    return (t === TerrainType.Wetland ? 1 : t === TerrainType.Grass || t === TerrainType.Puna ? 0.75 : 0.25) * (1 - W.path.sample(x, z));
  }

  private setClip(s: Sheep, clip: string) {
    if (s.clipA === clip) return;
    s.clipB = s.clipA;
    s.timeB = s.timeA;
    s.clipA = clip;
    s.timeA = 0;
    s.mixB = 1;
  }

  /** escolhe um destino de pastejo: perto, dentro da área, com bom capim, levemente rumo ao grupo */
  private pickGrazeTarget(s: Sheep, center: THREE.Vector3, range = 6) {
    let best = { x: s.x, z: s.z, v: -1 };
    for (let i = 0; i < 6; i++) {
      const a = this.rng.next() * Math.PI * 2, r = this.rng.range(1.5, range);
      let x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
      const dc = Math.hypot(x - this.pasture.x, z - this.pasture.z);
      if (dc > this.radius) {
        x = s.x + (this.pasture.x - s.x) * 0.3;
        z = s.z + (this.pasture.z - s.z) * 0.3;
      }
      if (!this.ok(x, z)) continue;
      const v = this.grass(x, z) - Math.hypot(x - center.x, z - center.z) * 0.02 + this.rng.next() * 0.2;
      if (v > best.v) best = { x, z, v };
    }
    s.tx = best.x;
    s.tz = best.z;
  }

  /** Ponto de água rasa mais próximo (para beber), ou null. */
  private findWater(s: Sheep): THREE.Vector2 | null {
    for (let r = 4; r <= 30; r += 3)
      for (let a = 0; a < 12; a++) {
        const t = (a / 12) * Math.PI * 2;
        const x = s.x + Math.cos(t) * r, z = s.z + Math.sin(t) * r;
        const d = this.world.waterDepth(x, z);
        if (d > 0.04) {
          // fica na margem, ainda em terra
          for (let k = 1; k < 6; k++) {
            const bx = x - Math.cos(t) * k * 0.6, bz = z - Math.sin(t) * k * 0.6;
            if (this.world.waterDepth(bx, bz) <= 0.01 && this.ok(bx, bz)) return new THREE.Vector2(bx, bz);
          }
        }
      }
    return null;
  }

  update(dt: number, threats: { x: number; z: number; speed: number; shepherd: boolean }[], camPos: THREE.Vector3) {
    // longe da câmera: simulação simplificada a ~4 Hz
    const far = Math.hypot(camPos.x - this.pasture.x, camPos.z - this.pasture.z) > 300;
    if (far) {
      this.lowRate += dt;
      if (this.lowRate < 0.25) return;
      dt = this.lowRate;
      this.lowRate = 0;
    }
    const B = BALANCE.sheep;
    // condução: o centro da área segue o pastor
    if (this.lead) this.pasture.lerp(this.lead, Math.min(1, dt * 0.5));
    const center = this.center;
    // nascimentos (pasto suficiente e rebanho abaixo do máximo)
    this.birthT += dt;
    const adults = this.sheep.filter((s) => s.age > B.growUp);
    if (this.birthT > B.birthInterval && this.sheep.length < B.maxHerd && adults.length >= 2) {
      this.birthT = 0;
      const m = adults[Math.floor(this.rng.next() * adults.length)];
      const lamb = this.add(m.x + 0.5, m.z + 0.3, 0, m);
      lamb.state = 'follow';
      this.births++;
    }
    for (const s of this.sheep) {
      s.age += dt;
      s.scale = s.age < B.growUp ? 0.5 + 0.5 * (s.age / B.growUp) : 1;
      // a lã cresce com o tempo (aparência mais volumosa)
      if (s.age > B.growUp * 0.5) s.woolAmount = Math.min(1, s.woolAmount + B.woolRate * dt);
      s.wool = 0.35 + 0.6 * s.woolAmount;
      s.timer -= dt;
      // ---- reação a pessoas (o pastor é tolerado)
      let threat: { x: number; z: number; d: number; fast: boolean } | null = null;
      for (const t of threats) {
        const d = Math.hypot(t.x - s.x, t.z - s.z);
        if (d < (t.shepherd ? 1.6 : t.speed > 2 ? 9 : 5.5) && (!threat || d < threat.d)) threat = { x: t.x, z: t.z, d, fast: t.speed > 2 };
      }
      if (threat && s.state !== 'held') {
        if (threat.d < 3.2 || threat.fast) {
          if (s.state !== 'run') {
            const a = Math.atan2(s.x - threat.x, s.z - threat.z) + this.rng.gauss() * 0.4;
            s.tx = s.x + Math.sin(a) * this.rng.range(6, 11);
            s.tz = s.z + Math.cos(a) * this.rng.range(6, 11);
            s.state = 'run';
            s.timer = 6;
          }
        } else if (s.state === 'graze' || s.state === 'rest' || s.state === 'look') {
          s.state = 'alert';
          s.timer = this.rng.range(2, 4);
          s.heading = Math.atan2(threat.x - s.x, threat.z - s.z);
        }
      }
      // ---- máquina de estados
      const dCenter = Math.hypot(s.x - this.pasture.x, s.z - this.pasture.z);
      if (s.timer <= 0 || (s.state === 'graze' && dCenter > this.radius + 4)) {
        const r = this.rng.next();
        if (s.mother && s.age < B.growUp && !s.mother.state.startsWith('rest')) {
          s.state = 'follow';
          s.timer = this.rng.range(2, 5);
        } else if (dCenter > this.radius * (this.lead ? 0.5 : 0.95)) {
          s.state = 'walk';
          const a = Math.atan2(this.pasture.z - s.z, this.pasture.x - s.x) + this.rng.gauss() * 0.4;
          const k = this.rng.range(0.3, 0.7) * this.radius * (this.lead ? 0.4 : 1);
          s.tx = this.pasture.x - Math.cos(a) * k;
          s.tz = this.pasture.z - Math.sin(a) * k;
          s.timer = 25;
        } else if (r < 0.06) {
          const w = this.findWater(s);
          if (w) {
            s.state = 'drink';
            s.tx = w.x;
            s.tz = w.y;
            s.timer = 30;
          } else s.state = 'graze';
        } else if (r < 0.14 && !this.lead) {
          s.state = 'rest';
          s.timer = this.rng.range(14, 40);
        } else if (r < 0.22) {
          s.state = 'look';
          s.timer = this.rng.range(2, 4);
        } else if (r < 0.5) {
          s.state = 'walk';
          this.pickGrazeTarget(s, center, 7);
          s.timer = 15;
        } else {
          s.state = 'graze';
          this.pickGrazeTarget(s, center, 2.5);
          s.timer = this.rng.range(5, 14);
        }
      }
      if (s.state === 'follow' && s.mother) {
        s.tx = s.mother.x + Math.sin(s.mother.heading + 2.4) * 0.9;
        s.tz = s.mother.z + Math.cos(s.mother.heading + 2.4) * 0.9;
      }
      // ---- deslocamento
      let want = 0;
      const dx = s.tx - s.x, dz = s.tz - s.z, dist = Math.hypot(dx, dz);
      const moving = s.state === 'walk' || s.state === 'run' || s.state === 'graze' || s.state === 'drink' || s.state === 'follow';
      if (moving && dist > 0.35) {
        s.heading = Math.atan2(dx, dz);
        want = s.state === 'run' ? this.renderer.clipSpeed('run') : s.state === 'graze' ? this.renderer.clipSpeed('graze') : s.state === 'follow' && dist > 3 ? this.renderer.clipSpeed('run') * 0.8 : this.renderer.clipSpeed('walk');
        want = Math.min(want, dist * 1.2);
      } else if (moving && dist <= 0.35) {
        if (s.state === 'drink') {
          s.state = 'held';
          s.timer = this.rng.range(5, 9);
          this.setClip(s, 'drink');
        } else if (s.state === 'walk' || s.state === 'run') {
          s.state = 'graze';
          s.timer = this.rng.range(4, 10);
        }
      }
      if (s.state === 'held' && s.clipA === 'drink' && s.timer <= 0) s.state = 'graze';
      // separação entre vizinhos
      let sx = 0, sz = 0;
      for (const o of this.sheep) {
        if (o === s) continue;
        const ox = s.x - o.x, oz = s.z - o.z, d2 = ox * ox + oz * oz;
        const R = 0.85 * (s.scale + o.scale) * 0.5;
        if (d2 < R * R && d2 > 1e-4) {
          const d = Math.sqrt(d2);
          sx += (ox / d) * (R - d);
          sz += (oz / d) * (R - d);
        }
      }
      s.speed += (want - s.speed) * Math.min(1, dt * (s.state === 'run' ? 3 : 1.6));
      // giro suave
      let err = s.heading - s.yaw;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      s.yaw += Math.max(-dt * 2.2, Math.min(dt * 2.2, err));
      const nx = s.x + Math.sin(s.yaw) * s.speed * dt * Math.max(0, Math.cos(err)) + sx * dt * 2;
      const nz = s.z + Math.cos(s.yaw) * s.speed * dt * Math.max(0, Math.cos(err)) + sz * dt * 2;
      if (this.ok(nx, nz)) {
        s.x = nx;
        s.z = nz;
      } else {
        s.speed *= 0.5;
        s.timer = Math.min(s.timer, 0.5);
      }
      s.y = this.world.heightAt(s.x, s.z);
      // acompanha o terreno (inclina com a encosta)
      this.world.normalAt(s.x, s.z, _n);
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      s.pitch = Math.atan2(-(_n.x * fx + _n.z * fz), _n.y) * 0.8;
      s.roll = Math.atan2(_n.x * fz - _n.z * fx, _n.y) * 0.6;
      // ---- clipe conforme estado e velocidade (a cadência casa com o deslocamento)
      let clip = 'idle';
      if (s.state === 'rest') clip = 'rest';
      else if (s.state === 'alert') clip = 'alert';
      else if (s.state === 'look') clip = 'look';
      else if (s.state === 'held') clip = s.clipA === 'drink' ? 'drink' : 'idle';
      else if (s.speed > 1.2) clip = 'run';
      else if (s.speed > 0.3) clip = 'walk';
      else if (s.state === 'graze') clip = 'graze';
      this.setClip(s, clip);
      const cs = this.renderer.clipSpeed(s.clipA);
      const rate = cs > 0.2 ? Math.max(0.5, s.speed / cs) : 1;
      s.timeA = (s.timeA + dt * rate) % this.renderer.clipDur(s.clipA);
      s.timeB = (s.timeB + dt) % this.renderer.clipDur(s.clipB);
      s.mixB = Math.max(0, s.mixB - dt * 2.5);
    }
  }
}
