import * as THREE from 'three';
import type { QualitySettings } from '../core/Quality';
import { LATE_AFTERNOON, SUN_DIRECTION } from './Sky';

/** Sol direcional com sombra ajustada dinamicamente à área visível da câmera. */
export class Lighting {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private readonly shadowsEnabled: boolean;
  private lastExtent = -1;

  constructor(
    scene: THREE.Scene,
    private q: QualitySettings,
  ) {
    this.sun = LATE_AFTERNOON
      ? new THREE.DirectionalLight(new THREE.Color(1.0, 0.84, 0.66), 3.1) // fim de tarde (Reino do Falcão)
      : new THREE.DirectionalLight(new THREE.Color(1.0, 0.95, 0.87), 3.3);
    this.shadowsEnabled = q.shadowMapSize > 0;
    if (this.shadowsEnabled) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.04;
      this.sun.shadow.radius = q.softShadows ? 2.5 : 1;
      const cam = this.sun.shadow.camera;
      cam.near = 1;
      cam.far = 600;
    }
    scene.add(this.sun);
    scene.add(this.sun.target);
    // complemento suave do IBL (céu azul / reflexo esverdeado do solo)
    this.hemi = new THREE.HemisphereLight(new THREE.Color(0.8, 0.84, 0.88), new THREE.Color(0.34, 0.33, 0.22), 0.5);
    scene.add(this.hemi);
  }

  /**
   * Centraliza a câmera de sombra no ponto de foco e dimensiona pela área visível.
   * Posições são alinhadas aos texels do shadow map para evitar cintilação.
   */
  update(focus: THREE.Vector3, extent: number) {
    const dist = 300;
    if (!this.shadowsEnabled) {
      this.sun.position.copy(focus).addScaledVector(SUN_DIRECTION, dist);
      this.sun.target.position.copy(focus);
      return;
    }
    const cam = this.sun.shadow.camera;
    // quantiza a extensão para evitar recalcular a projeção continuamente
    const e = Math.ceil(extent / 8) * 8;
    if (e !== this.lastExtent) {
      cam.left = -e;
      cam.right = e;
      cam.top = e;
      cam.bottom = -e;
      cam.updateProjectionMatrix();
      this.lastExtent = e;
    }
    const texel = (2 * e) / this.q.shadowMapSize;
    // base ortonormal do espaço de luz para alinhar ao texel
    const fwd = SUN_DIRECTION.clone().negate();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    const r = Math.round(focus.dot(right) / texel) * texel;
    const u = Math.round(focus.dot(up) / texel) * texel;
    const f = focus.dot(fwd);
    const snapped = new THREE.Vector3().addScaledVector(right, r).addScaledVector(up, u).addScaledVector(fwd, f);
    this.sun.target.position.copy(snapped);
    this.sun.position.copy(snapped).addScaledVector(SUN_DIRECTION, dist);
    this.sun.target.updateMatrixWorld();
  }
}
