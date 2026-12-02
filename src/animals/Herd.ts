import * as THREE from 'three';
import type { WorldMap } from '../world/WorldMap';
import type { SheepRenderer, SheepVisual } from './SheepRenderer';
import { BALANCE } from '../config/balance';
import { RNG } from '../utils/random';
import { TerrainType } from '../world/WorldMap';
import { lumpGeometry } from '../units/Equipment';
import { patchMaterial } from '../render/Materials';

type SheepState = 'graze' | 'walk' | 'run' | 'rest' | 'drink' | 'alert' | 'look' | 'held' | 'follow' | 'suckle' | 'gambol';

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
  /** leite acumulado (0..1) — só ovelhas adultas (as fêmeas) */
  milk: number;
  ewe: boolean;
  heading: number;
  /** transição deitar/levantar em curso e se está deitada */
  trans: 'lieDown' | 'getUp' | null;
  transT: number;
  lying: boolean;
  /** reservada por um pastor (tosquia/ordenha) */
  claim: number;
}

/** monte de esterco no pasto (recolhido pelos pastores e levado ao Salão Real) */
export interface DungPile {
  x: number;
  y: number;
  z: number;
  amount: number;
  claim: number;
  rot: number;
}

/** modificadores do reino (pesquisas) — injetados pelo jogo */
export interface HerdMods {
  breed: number;
  graze: number;
  health: number;
  wool: number;
  animal: number;
}

const _n = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
let DUNG_GEO: THREE.BufferGeometry | null = null;
let DUNG_MAT: THREE.Material | null = null;

/**
 * Rebanho: comportamento coletivo simples e natural (pastam espalhadas, mantêm pequenas
 * distâncias, seguem a vizinhança quando o grupo se desloca, voltam à área de pastoreio,
 * procuram pasto bom, bebem na margem, deitam para ruminar, reagem a pessoas e fogem de
 * movimentos bruscos). Pecuária v2: níveis (ovelhas, pastores e raio da pastagem), qualidade da
 * pastagem, saúde, reprodução conforme espaço/alimento/saúde, leite, esterco no pasto e compra
 * de ovelhas. Atualização simplificada quando o rebanho está fora de vista.
 */
export class Herd {
  static nextId = 1;
  readonly id = Herd.nextId++;
  readonly sheep: Sheep[] = [];
  /** centro e raio da área de pastoreio */
  pasture = new THREE.Vector3();
  radius = 22;
  /** nível (0..2) e melhorias da pastagem (0..3) */
  level = 0;
  improve = 0;
  /** melhoria paga aguardando a semeadura pelo pastor */
  improvePending = 0;
  /** saúde média (0..1) e qualidade da pastagem (0..1) */
  health = 0.75;
  quality = 0.7;
  /** pastores ativos (contados pelo jogo a cada quadro) */
  shepherds = 0;
  mods: HerdMods = { breed: 1, graze: 1, health: 0, wool: 1, animal: 1 };
  /** quando conduzido pelo pastor: o centro vai sendo puxado para o destino */
  lead: THREE.Vector3 | null = null;
  /** células proibidas ao pastejo (lavouras) — injetado pelo jogo */
  blocked: ((x: number, z: number) => boolean) | null = null;
  readonly dung: DungPile[] = [];
  readonly dungMesh: THREE.InstancedMesh;
  births = 0;
  private birthT = 0;
  private dungAcc = 0;
  private qualityT = 0;
  private baseGrass = 0.7;
  private okFrac = 1;
  private dungDirty = true;
  private rng: RNG;
  private nextSheep = 1;
  private lowRate = 0;

  constructor(
    readonly world: WorldMap,
    private renderer: SheepRenderer,
    center: THREE.Vector3,
    count: number,
    seed = 7,
    level = 0,
  ) {
    this.rng = new RNG(seed);
    this.level = level;
    this.radius = BALANCE.sheep.levels[level].radius;
    this.pasture.copy(center);
    for (let i = 0; i < count; i++) {
      const a = this.rng.next() * Math.PI * 2, r = Math.sqrt(this.rng.next()) * this.radius * 0.6;
      this.add(center.x + Math.cos(a) * r, center.z + Math.sin(a) * r, this.rng.range(BALANCE.sheep.growUp, BALANCE.sheep.growUp * 4), null);
    }
    DUNG_GEO ??= lumpGeometry(31).scale(2.4, 1.1, 2.4);
    DUNG_MAT ??= patchMaterial(new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 1 }), {});
    this.dungMesh = new THREE.InstancedMesh(DUNG_GEO, DUNG_MAT, BALANCE.sheep.maxPiles * 3);
    this.dungMesh.count = 0;
    this.dungMesh.receiveShadow = true;
    this.dungMesh.frustumCulled = false;
    this.dungMesh.name = 'herd.dung';
    this.refreshQuality();
  }

  // ------------------------------------------------------------------ níveis e capacidades
  get spec() {
    return BALANCE.sheep.levels[this.level];
  }
  get maxSheep() {
    return this.spec.sheep;
  }
  get maxShepherds() {
    return this.spec.shepherds;
  }
  get adults() {
    return this.sheep.filter((s) => s.age > BALANCE.sheep.growUp);
  }
  get lambs() {
    return this.sheep.length - this.adults.length;
  }
  /** área de pastoreio (m²) */
  get area() {
    return Math.PI * this.radius * this.radius * this.okFrac;
  }
  /** lotação: ovelhas / capacidade de suporte do pasto */
  get density() {
    return this.sheep.length / Math.max(1, this.area / BALANCE.sheep.areaPerSheep);
  }
  /** fração do rendimento pleno garantida pelos pastores (sem pastor, nada é recolhido) */
  get shepherdFactor() {
    const need = Math.max(1, Math.ceil(this.adults.length / BALANCE.sheep.sheepPerShepherd));
    return Math.min(1, this.shepherds / need);
  }
  /** fator de produção por saúde, pasto e pesquisas */
  get prodFactor() {
    return (0.4 + 0.6 * this.health) * (0.5 + 0.5 * this.quality) * this.mods.graze * this.mods.animal;
  }
  /** produção potencial por hora de jogo (lã, leite, esterco) com os pastores atuais */
  rates() {
    const B = BALANCE.sheep, H = BALANCE.kingdom.hourSeconds;
    const ad = this.adults, ewes = ad.filter((s) => s.ewe).length;
    const k = this.prodFactor * this.shepherdFactor;
    return {
      wool: ad.length * B.woolRate * B.woolPerShear * this.mods.wool * k * H,
      milk: ewes * B.milkRate * B.milkPerMilking * k * H,
      manure: ad.length * B.manureRate * (0.6 + 0.4 * this.health) * this.shepherdFactor * H,
    };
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
      milk: r.range(0, 0.6), ewe: r.next() < 0.82, trans: null, transT: 0, lying: false, claim: 0,
    };
    s.heading = s.yaw;
    this.sheep.push(s);
    return s;
  }

  /**
   * Compra: as ovelhas chegam caminhando pela trilha da serra (a oeste) e entram na pastagem —
   * nada aparece de repente no meio do rebanho.
   */
  arrive(n: number) {
    const out: Sheep[] = [];
    for (let i = 0; i < n; i++) {
      let px = this.pasture.x, pz = this.pasture.z;
      for (let tries = 0; tries < 16; tries++) {
        const a = Math.PI + this.rng.gauss() * 0.6;
        const r = this.radius + this.rng.range(18, 30);
        const x = this.pasture.x + Math.cos(a) * r, z = this.pasture.z + Math.sin(a) * r;
        if (this.ok(x, z)) {
          px = x;
          pz = z;
          break;
        }
      }
      const s = this.add(px + this.rng.gauss(), pz + this.rng.gauss(), BALANCE.sheep.growUp * this.rng.range(1.1, 2), null);
      s.state = 'walk';
      s.tx = this.pasture.x + this.rng.gauss() * this.radius * 0.3;
      s.tz = this.pasture.z + this.rng.gauss() * this.radius * 0.3;
      s.timer = 120;
      out.push(s);
    }
    return out;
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
    return this.sheep.filter((s) => s.age > BALANCE.sheep.growUp && s.woolAmount >= 0.95 && !s.claim && !s.lying && !s.trans);
  }
  get milkReady() {
    return this.sheep.filter((s) => s.ewe && s.age > BALANCE.sheep.growUp && s.milk >= 0.9 && !s.claim && !s.lying && !s.trans);
  }

  /** passo/qualidade do pasto num ponto (capim > puna > solo) e se é andável para a ovelha */
  ok(x: number, z: number) {
    return Herd.okAt(this.world, this.blocked, x, z);
  }
  grass(x: number, z: number) {
    return Herd.grassAt(this.world, x, z);
  }
  /** amostra o pasto num disco: capim médio e fração andável */
  survey(cx: number, cz: number, radius: number) {
    return Herd.surveyAt(this.world, this.blocked, cx, cz, radius);
  }

  // versões estáticas: usadas também para escolher o local de um rebanho novo
  static okAt(W: WorldMap, blocked: ((x: number, z: number) => boolean) | null, x: number, z: number) {
    if (W.waterDepth(x, z) > 0.12 || W.slopeAt(x, z) > 0.5) return false;
    if (blocked?.(x, z)) return false;
    const t = W.terrainTypeAt(x, z);
    return t !== TerrainType.Rock && t !== TerrainType.Mountain && t !== TerrainType.DeepWater;
  }
  static grassAt(W: WorldMap, x: number, z: number) {
    const t = W.terrainTypeAt(x, z);
    return (t === TerrainType.Wetland ? 1 : t === TerrainType.Grass || t === TerrainType.Puna ? 0.75 : 0.25) * (1 - W.path.sample(x, z));
  }
  static surveyAt(W: WorldMap, blocked: ((x: number, z: number) => boolean) | null, cx: number, cz: number, radius: number) {
    let g = 0, n = 0, ok = 0;
    for (let z = -radius; z <= radius; z += 4)
      for (let x = -radius; x <= radius; x += 4) {
        if (x * x + z * z > radius * radius) continue;
        n++;
        if (!Herd.okAt(W, blocked, cx + x, cz + z)) continue;
        ok++;
        g += Herd.grassAt(W, cx + x, cz + z);
      }
    return { grass: ok ? g / ok : 0, okFrac: n ? ok / n : 0 };
  }

  /** qualidade da pastagem: capim natural + melhorias, reduzida pelo sobrepastoreio; esterco não recolhido aduba um pouco */
  refreshQuality() {
    const sv = this.survey(this.pasture.x, this.pasture.z, this.radius);
    this.baseGrass = sv.grass;
    this.okFrac = sv.okFrac;
    let q = Math.min(1, this.baseGrass / 0.8) + this.improve * BALANCE.sheep.improve.gain;
    const d = this.density;
    if (d > 1) q /= Math.sqrt(d);
    q += 0.04 * Math.min(1, this.dung.length / 20);
    this.quality = Math.max(0.05, Math.min(1, q));
  }

  /** passa ao nível seguinte: a pastagem cresce (mesmo centro) */
  setLevel(l: number) {
    this.level = Math.max(0, Math.min(BALANCE.sheep.levels.length - 1, l));
    this.radius = this.spec.radius;
    this.refreshQuality();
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

  // ------------------------------------------------------------------ esterco no pasto
  private dropDung(s: Sheep) {
    const B = BALANCE.sheep;
    // junta ao monte mais próximo (se perto e com espaço) ou começa outro
    let best: DungPile | null = null, bd = 3;
    for (const p of this.dung) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < bd && p.amount < B.pileSize) {
        bd = d;
        best = p;
      }
    }
    if (best) best.amount = Math.min(B.pileSize, best.amount + 1);
    else if (this.dung.length < B.maxPiles) {
      const x = s.x - Math.sin(s.yaw) * 0.6, z = s.z - Math.cos(s.yaw) * 0.6;
      this.dung.push({ x, y: this.world.heightAt(x, z), z, amount: 1, claim: 0, rot: this.rng.next() * 6 });
    }
    this.dungDirty = true;
  }
  /** retira esterco de um monte (pá do pastor); devolve o que tirou */
  takeDung(p: DungPile, amount: number) {
    const t = Math.min(p.amount, amount);
    p.amount -= t;
    if (p.amount <= 0.01) {
      const i = this.dung.indexOf(p);
      if (i >= 0) this.dung.splice(i, 1);
    }
    this.dungDirty = true;
    return t;
  }
  private refreshDung() {
    if (!this.dungDirty) return;
    this.dungDirty = false;
    let n = 0;
    for (const p of this.dung) {
      // cada monte = até 3 bolos sobrepostos, crescendo com a quantidade
      const parts = Math.min(3, Math.ceil(p.amount));
      for (let k = 0; k < parts; k++) {
        const a = p.rot + k * 2.1, r = k ? 0.09 : 0;
        _e.set(0, p.rot + k, 0);
        _q.setFromEuler(_e);
        _p.set(p.x + Math.cos(a) * r, p.y + 0.01, p.z + Math.sin(a) * r);
        const sc = 0.8 + 0.2 * Math.min(1, p.amount - k);
        _s.set(sc, sc, sc);
        _m.compose(_p, _q, _s);
        this.dungMesh.setMatrixAt(n++, _m);
      }
    }
    this.dungMesh.count = n;
    this.dungMesh.instanceMatrix.needsUpdate = true;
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
    const hours = dt / BALANCE.kingdom.hourSeconds;
    // condução: o centro da área segue o pastor
    if (this.lead) this.pasture.lerp(this.lead, Math.min(1, dt * 0.5));
    const center = this.center;
    // qualidade da pastagem (amostragem periódica) e saúde (evolui devagar)
    this.qualityT -= dt;
    if (this.qualityT <= 0) {
      this.qualityT = 5;
      this.refreshQuality();
    }
    const H = B.health;
    const care = this.shepherds > 0 ? Math.min(1, this.shepherdFactor) : 0;
    const target = Math.max(0.15, Math.min(1, H.base + H.quality * this.quality + H.care * care + this.mods.health - H.crowd * Math.max(0, this.density - 1)));
    this.health += (target - this.health) * Math.min(1, H.rate * hours * 4);
    // nascimentos: espaço (nível e lotação), alimento (pasto) e saúde
    const adults = this.adults;
    this.birthT += dt * this.mods.breed * this.mods.animal * (0.3 + 0.7 * this.health) * (0.4 + 0.6 * this.quality);
    if (this.birthT > B.birthInterval && adults.length >= 2) {
      this.birthT = 0;
      if (this.sheep.length < this.maxSheep && this.density < 1.15) {
        const moms = adults.filter((s) => s.ewe);
        const m = moms[Math.floor(this.rng.next() * moms.length)];
        if (m) {
          const lamb = this.add(m.x + 0.5, m.z + 0.3, 0, m);
          lamb.state = 'follow';
          lamb.ewe = this.rng.next() < 0.6;
          lamb.milk = 0;
          lamb.woolAmount = 0.1;
          this.births++;
        }
      }
    }
    // esterco: proporcional aos adultos e à saúde
    this.dungAcc += adults.length * B.manureRate * (0.6 + 0.4 * this.health) * dt;
    while (this.dungAcc >= 1 && adults.length) {
      this.dungAcc -= 1;
      this.dropDung(adults[Math.floor(this.rng.next() * adults.length)]);
    }
    if (this.dungAcc > 5) this.dungAcc = 5;
    this.refreshDung();
    const k = this.prodFactor;
    for (const s of this.sheep) {
      s.age += dt;
      s.scale = s.age < B.growUp ? 0.5 + 0.5 * (s.age / B.growUp) : 1;
      // a lã cresce com o tempo (aparência mais volumosa); o leite acumula nas ovelhas adultas
      if (s.age > B.growUp * 0.5) s.woolAmount = Math.min(1, s.woolAmount + B.woolRate * k * dt);
      if (s.ewe && s.age > B.growUp) s.milk = Math.min(1, s.milk + B.milkRate * k * dt);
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
      const lamb = s.mother && s.age < B.growUp && this.sheep.includes(s.mother);
      if (s.state !== 'held' && (s.timer <= 0 || (s.state === 'graze' && dCenter > this.radius + 4))) {
        const r = this.rng.next();
        if (lamb) {
          // cordeiro: segue a mãe, mama quando ela está parada e às vezes sai em pinotes
          const m = s.mother!;
          const close = Math.hypot(m.x - s.x, m.z - s.z) < 2.2;
          if (close && (m.state === 'graze' || m.state === 'rest' || m.state === 'look') && !m.lying && r < 0.35) {
            s.state = 'suckle';
            s.timer = this.rng.range(5, 9);
          } else if (r > 0.82 && s.age > B.growUp * 0.15) {
            s.state = 'gambol';
            const a = this.rng.next() * Math.PI * 2;
            s.tx = m.x + Math.cos(a) * this.rng.range(2, 4.5);
            s.tz = m.z + Math.sin(a) * this.rng.range(2, 4.5);
            s.timer = this.rng.range(2.5, 4.5);
          } else {
            s.state = 'follow';
            s.timer = this.rng.range(2, 5);
          }
        } else if (dCenter > this.radius * (this.lead ? 0.5 : 0.95)) {
          s.state = 'walk';
          const a = Math.atan2(this.pasture.z - s.z, this.pasture.x - s.x) + this.rng.gauss() * 0.4;
          const kk = this.rng.range(0.3, 0.7) * this.radius * (this.lead ? 0.4 : 1);
          s.tx = this.pasture.x - Math.cos(a) * kk;
          s.tz = this.pasture.z - Math.sin(a) * kk;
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
      if (s.state === 'suckle' && s.mother) {
        // sob o flanco da mãe, de frente para a traseira dela
        const m = s.mother;
        s.tx = m.x + Math.sin(m.yaw + Math.PI / 2) * 0.32 - Math.sin(m.yaw) * 0.12;
        s.tz = m.z + Math.cos(m.yaw + Math.PI / 2) * 0.32 - Math.cos(m.yaw) * 0.12;
        if (m.state === 'walk' || m.state === 'run' || m.lying) s.timer = 0;
      }
      // ---- deitar / levantar (transições animadas)
      if (s.state === 'rest' && !s.lying && !s.trans) {
        s.trans = 'lieDown';
        s.transT = 0;
      } else if (s.state !== 'rest' && s.lying && !s.trans) {
        s.trans = 'getUp';
        s.transT = 0;
      }
      const frozen = !!s.trans || (s.lying && s.state === 'rest');
      // ---- deslocamento
      let want = 0;
      const dx = s.tx - s.x, dz = s.tz - s.z, dist = Math.hypot(dx, dz);
      const moving = !frozen && (s.state === 'walk' || s.state === 'run' || s.state === 'graze' || s.state === 'drink' || s.state === 'follow' || s.state === 'suckle' || s.state === 'gambol');
      if (moving && dist > 0.35) {
        s.heading = Math.atan2(dx, dz);
        want =
          s.state === 'run' ? this.renderer.clipSpeed('run')
          : s.state === 'gambol' ? this.renderer.clipSpeed('gambol')
          : s.state === 'graze' ? this.renderer.clipSpeed('graze')
          : (s.state === 'follow' || s.state === 'suckle') && dist > 3 ? this.renderer.clipSpeed('run') * 0.8
          : this.renderer.clipSpeed('walk');
        want = Math.min(want, dist * 1.2);
      } else if (moving && dist <= 0.35) {
        if (s.state === 'drink') {
          s.state = 'held';
          s.timer = this.rng.range(5, 9);
          this.setClip(s, 'drink');
        } else if (s.state === 'walk' || s.state === 'run' || s.state === 'gambol') {
          s.state = lamb ? 'follow' : 'graze';
          s.timer = this.rng.range(lamb ? 1 : 4, lamb ? 3 : 10);
        } else if (s.state === 'suckle' && s.mother) s.heading = s.mother.yaw + Math.PI * 0.82;
      }
      if (s.state === 'held' && s.clipA === 'drink' && s.timer <= 0) s.state = 'graze';
      if (s.state === 'held' && s.claim === 0 && s.clipA !== 'drink' && s.timer <= 0) s.state = 'graze';
      // separação entre vizinhos (o cordeiro mamando encosta na mãe)
      let sx = 0, sz = 0;
      if (!frozen)
        for (const o of this.sheep) {
          if (o === s || (s.state === 'suckle' && o === s.mother)) continue;
          const ox = s.x - o.x, oz = s.z - o.z, d2 = ox * ox + oz * oz;
          const R = 0.85 * (s.scale + o.scale) * 0.5;
          if (d2 < R * R && d2 > 1e-4) {
            const d = Math.sqrt(d2);
            sx += (ox / d) * (R - d);
            sz += (oz / d) * (R - d);
          }
        }
      s.speed += (want - s.speed) * Math.min(1, dt * (s.state === 'run' || s.state === 'gambol' ? 3 : 1.6));
      // giro suave
      let err = s.heading - s.yaw;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      if (!frozen) s.yaw += Math.max(-dt * 2.2, Math.min(dt * 2.2, err));
      const nx = s.x + Math.sin(s.yaw) * s.speed * dt * Math.max(0, Math.cos(err)) + sx * dt * 2;
      const nz = s.z + Math.cos(s.yaw) * s.speed * dt * Math.max(0, Math.cos(err)) + sz * dt * 2;
      if (this.ok(nx, nz) || !this.ok(s.x, s.z)) {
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
      if (s.trans) {
        clip = s.trans;
        s.transT += dt;
        const dur = this.renderer.clipDur(s.trans);
        if (s.transT >= dur) {
          s.lying = s.trans === 'lieDown';
          s.trans = null;
          clip = s.lying ? 'rest' : 'idle';
        }
      } else if (s.state === 'rest') clip = 'rest';
      else if (s.state === 'alert') clip = 'alert';
      else if (s.state === 'look') clip = 'look';
      else if (s.state === 'held') clip = s.clipA === 'drink' ? 'drink' : 'idle';
      else if (s.state === 'suckle' && s.speed < 0.25 && dist < 0.6) clip = 'suckle';
      else if (s.state === 'gambol' && s.speed > 0.3) clip = 'gambol';
      else if (s.speed > 1.2) clip = 'run';
      else if (s.speed > 0.3) clip = 'walk';
      else if (s.state === 'graze') clip = 'graze';
      this.setClip(s, clip);
      const cs = this.renderer.clipSpeed(s.clipA);
      const rate = cs > 0.2 ? Math.max(0.5, s.speed / cs) : 1;
      if (s.clipA === 'lieDown' || s.clipA === 'getUp') s.timeA = Math.min(s.transT, this.renderer.clipDur(s.clipA) - 0.02);
      else s.timeA = (s.timeA + dt * rate) % this.renderer.clipDur(s.clipA);
      s.timeB = (s.timeB + dt) % this.renderer.clipDur(s.clipB);
      s.mixB = Math.max(0, s.mixB - dt * 2.5);
    }
  }

  serialize() {
    return { x: this.pasture.x, z: this.pasture.z, n: this.sheep.length, level: this.level, improve: this.improve, health: this.health, dung: this.dung.reduce((a, p) => a + p.amount, 0) };
  }
}
