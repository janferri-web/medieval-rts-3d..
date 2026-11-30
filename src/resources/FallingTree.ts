import * as THREE from 'three';
import type { TreeRef } from '../vegetation/VegetationSystem';
import type { WorldMap } from '../world/WorldMap';
import type { Particles } from '../fx/Particles';
import { BALANCE } from '../config/balance';

/** Pedaço de tronco cortado, deixado no chão até ser recolhido. */
export interface LogPiece {
  mesh: THREE.Mesh;
  center: THREE.Vector3;
  stand: THREE.Vector3; // onde o trabalhador fica
  facing: number;
  cut: boolean; // já foi seccionado (pronto para pegar)
  taken: boolean;
}

/**
 * Árvore sendo derrubada: tremor a cada golpe, queda com rotação acelerada pela gravidade,
 * impacto no solo com quique, desgalhamento e divisão do tronco em pedaços transportáveis.
 */
export class FallingTree {
  readonly group = new THREE.Group();
  state: 'standing' | 'falling' | 'settled' | 'bucked' = 'standing';
  hits = 0;
  woodLeft: number;
  readonly pieces: LogPiece[] = [];
  private bark: THREE.Mesh;
  private foliage: THREE.Mesh;
  private base: THREE.Vector3;
  private m0: THREE.Matrix4;
  private angle = 0;
  private angVel = 0;
  private axis = new THREE.Vector3();
  private fallDir = new THREE.Vector3();
  private shake = 0;
  private shakeDir = new THREE.Vector3();
  private bounces = 0;
  private settleTimer = 0;
  private limbTimer = -1;
  onFelled?: () => void;
  onSettled?: () => void;

  constructor(
    readonly ref: TreeRef,
    mats: { bark: THREE.Material; foliage: THREE.Material; barkPlain: THREE.Material },
    private world: WorldMap,
    private fx: Particles,
  ) {
    this.m0 = ref.matrix.clone();
    this.base = new THREE.Vector3().setFromMatrixPosition(this.m0);
    this.bark = new THREE.Mesh(ref.lod0.bark, mats.bark);
    this.foliage = new THREE.Mesh(ref.lod0.foliage, mats.foliage);
    for (const m of [this.bark, this.foliage]) {
      m.matrixAutoUpdate = false;
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
    this.woodLeft = Math.max(20, Math.round(BALANCE.woodPerTree * (ref.height / 15)));
    this.barkPlain = mats.barkPlain;
    this.apply();
  }
  private barkPlain: THREE.Material;

  get position() {
    return this.base;
  }

  /** Golpe de machado vindo da direção `from` (posição do lenhador). */
  hit(from: THREE.Vector3): boolean {
    if (this.state !== 'standing') return false;
    this.hits++;
    this.shakeDir.subVectors(this.base, from).setY(0).normalize();
    this.shake = 1;
    const hp = this.base.clone().addScaledVector(this.shakeDir, -this.ref.trunkRadius).setY(this.base.y + 0.95);
    const out = this.shakeDir.clone().negate();
    this.fx.burst('woodChip', hp, out.clone().setY(0.6), 9, 3.2, 0.7);
    this.fx.burst('bark', hp, out.clone().setY(0.4), 3, 2.2, 0.8);
    if (this.hits >= BALANCE.chopsToFell) {
      this.state = 'falling';
      this.fallDir.copy(this.shakeDir); // cai para longe do lenhador
      this.axis.crossVectors(new THREE.Vector3(0, 1, 0), this.fallDir).normalize();
      this.angVel = 0.06;
      this.onFelled?.();
      return true;
    }
    return false;
  }

  update(dt: number) {
    if (this.state === 'standing' && this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.2);
      this.apply();
    } else if (this.state === 'falling') {
      const L = Math.max(4, this.ref.height * 0.55);
      // pêndulo invertido: aceleração proporcional ao seno do ângulo
      this.angVel += ((3 * 9.8) / (2 * L)) * Math.sin(this.angle + 0.03) * dt;
      this.angle += this.angVel * dt;
      const maxA = this.maxAngle();
      if (this.angle >= maxA) {
        this.angle = maxA;
        if (this.bounces === 0) this.impact();
        this.bounces++;
        this.angVel = -this.angVel * (this.bounces === 1 ? 0.16 : 0.05);
        if (this.bounces >= 3 || Math.abs(this.angVel) < 0.05) {
          this.state = 'settled';
          this.settleTimer = 0;
        }
      }
      this.apply();
    } else if (this.state === 'settled') {
      this.settleTimer += dt;
      // galhos assentando
      if (this.settleTimer < 1) this.apply(Math.sin(this.settleTimer * 24) * 0.012 * (1 - this.settleTimer));
      if (this.settleTimer > 1.2 && this.limbTimer < 0) this.limbTimer = 0;
    }
    if (this.limbTimer >= 0 && this.state !== 'bucked') {
      // desgalhamento: a copa se desfaz em galhos/folhas e o tronco vira pedaços
      this.limbTimer += dt;
      const k = Math.min(1, this.limbTimer / 1.4);
      this.foliage.scale.setScalar(1);
      const s = 1 - k;
      this.foliage.matrix.copy(this.bark.matrix).multiply(new THREE.Matrix4().makeScale(1, 1, 1));
      this.foliage.visible = s > 0.02;
      (this.foliage.material as THREE.Material).opacity = s;
      if (Math.random() < dt * 25) {
        const t = 0.3 + Math.random() * 0.65;
        const p = this.base.clone().addScaledVector(this.fallDir, this.ref.height * t);
        p.y = this.world.heightAt(p.x, p.z) + 0.6;
        this.fx.burst('leaf', p, new THREE.Vector3(0, 1, 0), 2, 1.5, 1);
      }
      if (k >= 1) this.buck();
    }
  }

  private maxAngle() {
    // ângulo até tocar o solo (considera o declive na direção da queda)
    const L = this.ref.height * 0.6;
    const tip = this.base.clone().addScaledVector(this.fallDir, L);
    const dh = this.world.heightAt(tip.x, tip.z) - this.base.y;
    return Math.PI / 2 - Math.atan2(dh + this.ref.trunkRadius * 1.5, L) * 0.9 - 0.02;
  }

  private impact() {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t = 0.2 + (i / n) * 0.8;
      const p = this.base.clone().addScaledVector(this.fallDir, this.ref.height * t);
      p.y = this.world.heightAt(p.x, p.z) + 0.1;
      this.fx.burst('dust', p, new THREE.Vector3(0, 0.3, 0), 3, 1.2, 1);
      this.fx.burst('leaf', p.clone().setY(p.y + 0.6), new THREE.Vector3(0, 1, 0), 3, 2.5, 1);
    }
  }

  private apply(extra = 0) {
    const m = new THREE.Matrix4();
    let rot: THREE.Quaternion;
    if (this.state === 'standing') {
      const ax = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.shakeDir).normalize();
      const a = Math.sin(this.shake * 18) * 0.012 * this.shake;
      rot = ax.lengthSq() > 0 ? new THREE.Quaternion().setFromAxisAngle(ax, a) : new THREE.Quaternion();
    } else rot = new THREE.Quaternion().setFromAxisAngle(this.axis, this.angle + extra);
    m.makeTranslation(this.base.x, this.base.y, this.base.z)
      .multiply(new THREE.Matrix4().makeRotationFromQuaternion(rot))
      .multiply(new THREE.Matrix4().makeTranslation(-this.base.x, -this.base.y, -this.base.z))
      .multiply(this.m0);
    this.bark.matrix.copy(m);
    this.foliage.matrix.copy(m);
    this.bark.matrixWorldNeedsUpdate = true;
    this.foliage.matrixWorldNeedsUpdate = true;
  }

  /** Divide o tronco caído em pedaços. */
  private buck() {
    this.state = 'bucked';
    this.group.remove(this.bark, this.foliage);
    const trips = Math.ceil(this.woodLeft / BALANCE.carry.wood);
    const usable = this.ref.height * 0.78;
    const n = Math.max(1, Math.min(trips, Math.floor(usable / 1.35)));
    const segLen = usable / n;
    const side = new THREE.Vector3(-this.fallDir.z, 0, this.fallDir.x);
    for (let i = 0; i < n; i++) {
      const t0 = 0.4 + i * segLen;
      const c = this.base.clone().addScaledVector(this.fallDir, t0 + segLen / 2);
      const r = Math.max(0.06, this.ref.trunkRadius * (1 - (t0 + segLen / 2) / this.ref.height) * 1.05);
      c.y = this.world.heightAt(c.x, c.z) + r * 0.9;
      const geo = new THREE.CylinderGeometry(r * 0.95, r, segLen - 0.06, 10).rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this.barkPlain);
      mesh.position.copy(c);
      mesh.rotation.y = Math.atan2(this.fallDir.x, this.fallDir.z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      // trabalhador fica ao lado do pedaço, do lado mais livre
      const stand = c.clone().addScaledVector(side, 0.85 + r);
      stand.y = this.world.heightAt(stand.x, stand.z);
      this.pieces.push({ mesh, center: c, stand, facing: Math.atan2(c.x - stand.x, c.z - stand.z), cut: i === 0, taken: false });
    }
    // o tronco que sobra junto ao toco
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(this.ref.trunkRadius * 0.95, this.ref.trunkRadius * 1.1, 0.4, 10), this.barkPlain);
    stump.position.copy(this.base).setY(this.base.y + 0.2);
    stump.castShadow = true;
    this.group.add(stump);
    this.onSettled?.();
  }

  nextPiece(): LogPiece | null {
    return this.pieces.find((p) => !p.taken) ?? null;
  }

  takePiece(p: LogPiece): number {
    p.taken = true;
    this.group.remove(p.mesh);
    const amt = Math.min(BALANCE.carry.wood, this.woodLeft);
    this.woodLeft -= amt;
    if (this.pieces.every((q) => q.taken)) this.woodLeft = 0;
    return amt;
  }

  get exhausted() {
    return this.state === 'bucked' && this.pieces.every((p) => p.taken);
  }
}
