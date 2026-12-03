import * as THREE from 'three';
import { clamp, damp } from '../utils/math';
import { HERO } from './HeroConfig';
import { MAP } from '../world/MapConfig';

const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
const _q1 = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/**
 * Câmera de terceira pessoa (modo guerreiro): atrás do herói, corpo inteiro visível, órbita livre
 * por arrasto, acompanhamento suave (posição amortecida), nunca atravessa o relevo e tremor curto
 * nos impactos. Transição suave de/para a câmera estratégica, interpolando posição, orientação e
 * campo de visão a partir da pose real de cada uma — a câmera estratégica não é alterada.
 */
export class HeroCamera {
  readonly camera: THREE.PerspectiveCamera;
  /** órbita (rad): yaw 0 = olhando para +Z (atrás do herói que olha para +Z) */
  yaw = 0;
  pitch = THREE.MathUtils.degToRad(HERO.camera.pitch);
  dist = HERO.camera.dist;
  private focus = new THREE.Vector3();
  private shakeK = 0;
  /** transição: 0..1 e sentido (1 = entrando no modo guerreiro) */
  t = 1;
  dir: 1 | -1 = 1;
  private from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 38 };
  /** tempo desde o último arrasto manual (o acompanhamento automático só volta depois) */
  private sinceDrag = 99;
  onDone?: (dir: 1 | -1) => void;

  constructor(
    aspect: number,
    private heightAt: (x: number, z: number) => number,
  ) {
    this.camera = new THREE.PerspectiveCamera(HERO.camera.fov, aspect, 0.2, 2200);
  }

  get transitioning() {
    return this.t < 1;
  }

  /** começa a entrar no modo guerreiro a partir da pose da câmera estratégica */
  enter(from: THREE.PerspectiveCamera, heroPos: THREE.Vector3, heroYaw: number) {
    this.from.pos.copy(from.position);
    this.from.quat.copy(from.quaternion);
    this.from.fov = from.fov;
    this.focus.copy(heroPos);
    this.yaw = heroYaw + Math.PI;
    this.pitch = THREE.MathUtils.degToRad(HERO.camera.pitch);
    this.dist = HERO.camera.dist;
    this.t = 0;
    this.dir = 1;
    this.sinceDrag = 99;
  }
  /** começa a voltar para a câmera estratégica (a pose de destino é lida a cada quadro) */
  leave() {
    this.from.pos.copy(this.camera.position);
    this.from.quat.copy(this.camera.quaternion);
    this.from.fov = this.camera.fov;
    this.t = 0;
    this.dir = -1;
  }

  /** arrasto num ponto livre da tela: gira a órbita */
  orbit(dx: number, dy: number) {
    const s = HERO.camera.sensitivity;
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch + dy * s * 0.8, THREE.MathUtils.degToRad(HERO.camera.minPitch), THREE.MathUtils.degToRad(HERO.camera.maxPitch));
    this.sinceDrag = 0;
  }
  zoomBy(k: number) {
    this.dist = clamp(this.dist * k, 3.2, 9);
  }
  shake(k: number) {
    this.shakeK = Math.max(this.shakeK, k);
  }

  /** direção "para frente" da câmera no chão (o joystick é relativo a ela) */
  forward(out = new THREE.Vector2()) {
    return out.set(-Math.sin(this.yaw), -Math.cos(this.yaw));
  }

  /** pose desejada atrás do herói */
  private pose(hero: THREE.Vector3, heroYaw: number, moving: number, dt: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
    // acompanha o herói: posição suavizada (sem tremer com os passos)
    this.focus.x = damp(this.focus.x, hero.x, 14, dt);
    this.focus.z = damp(this.focus.z, hero.z, 14, dt);
    this.focus.y = damp(this.focus.y, hero.y, 9, dt);
    // acompanhamento automático: com o herói correndo e sem arrasto recente, a câmera volta devagar para trás dele
    this.sinceDrag += dt;
    if (moving > 2.5 && this.sinceDrag > 1.5) {
      let d = heroYaw + Math.PI - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * 0.9);
    }
    const H = HERO.camera.height;
    outLook.set(this.focus.x, this.focus.y + H * 0.82, this.focus.z);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let dist = this.dist;
    // não atravessa o relevo: encurta a órbita se o terreno estiver no caminho
    for (let i = 1; i <= 8; i++) {
      const k = i / 8;
      const x = outLook.x + Math.sin(this.yaw) * cp * dist * k, z = outLook.z + Math.cos(this.yaw) * cp * dist * k;
      const y = outLook.y + sp * dist * k;
      const g = Math.max(this.heightAt(x, z), MAP.waterLevel) + 0.45;
      if (y < g) {
        dist = Math.max(1.6, dist * k * 0.95);
        break;
      }
    }
    outPos.set(outLook.x + Math.sin(this.yaw) * cp * dist, outLook.y + sp * dist, outLook.z + Math.cos(this.yaw) * cp * dist);
    const g = Math.max(this.heightAt(outPos.x, outPos.z), MAP.waterLevel) + 0.45;
    if (outPos.y < g) outPos.y = g;
    // tremor curto (impactos)
    if (this.shakeK > 0.001) {
      const s = this.shakeK * 0.12;
      outPos.x += (Math.random() - 0.5) * s;
      outPos.y += (Math.random() - 0.5) * s;
      outLook.x += (Math.random() - 0.5) * s * 0.5;
      outLook.y += (Math.random() - 0.5) * s * 0.5;
      this.shakeK = Math.max(0, this.shakeK - dt * 2.8);
    }
  }

  /**
   * Atualiza a câmera. `rts` = câmera estratégica (pose de origem/destino nas transições).
   * Devolve a câmera que deve ser usada para desenhar neste quadro.
   */
  update(dt: number, hero: THREE.Vector3, heroYaw: number, heroSpeed: number, rts: THREE.PerspectiveCamera): THREE.PerspectiveCamera {
    const cam = this.camera;
    this.pose(hero, heroYaw, heroSpeed, dt, _p, _t);
    _m.lookAt(_p, _t, UP);
    _q1.setFromRotationMatrix(_m);
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / HERO.camera.transition);
      const u = ease(this.t);
      if (this.dir === 1) {
        // da câmera estratégica até atrás do herói: arco que desce (sem atravessar o chão)
        cam.position.lerpVectors(this.from.pos, _p, u);
        cam.position.y += Math.sin(u * Math.PI) * 4;
        _q0.copy(this.from.quat).slerp(_q1, ease(Math.min(1, u * 1.25)));
        cam.quaternion.copy(_q0);
        cam.fov = THREE.MathUtils.lerp(this.from.fov, HERO.camera.fov, u);
      } else {
        cam.position.lerpVectors(this.from.pos, rts.position, u);
        cam.position.y += Math.sin(u * Math.PI) * 4;
        cam.quaternion.copy(this.from.quat).slerp(rts.quaternion, ease(Math.min(1, u * 1.15)));
        cam.fov = THREE.MathUtils.lerp(this.from.fov, rts.fov, u);
      }
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      if (this.t >= 1) this.onDone?.(this.dir);
      return cam;
    }
    if (this.dir === -1) return rts;
    cam.position.copy(_p);
    cam.quaternion.copy(_q1);
    if (cam.fov !== HERO.camera.fov) {
      cam.fov = HERO.camera.fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld(true);
    return cam;
  }
}
