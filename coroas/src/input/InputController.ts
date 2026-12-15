import * as THREE from 'three';
import { RTSCamera } from '../camera/RTSCamera';
import { clamp } from '../utils/math';

interface PointerInfo {
  x: number;
  y: number;
}

/**
 * Entrada unificada (toque + mouse + teclado) para a câmera RTS.
 * - 1 dedo / botão do mouse: arrastar o mapa (o ponto agarrado acompanha o dedo).
 * - 2 dedos: pinça (zoom contínuo ancorado no ponto médio) + deslocamento.
 * - Ao soltar a pinça, o zoom encaixa no nível mais próximo com transição suave.
 * - Roda do mouse: passa para o próximo nível, centrado no cursor.
 */
export class InputController {
  private pointers = new Map<number, PointerInfo>();
  private grabWorld = new THREE.Vector3();
  private hasGrab = false;
  private pinchStartDist = 0;
  private pinchStartZoomDist = 0;
  private pinchStartAngle = 0;
  private pinchStartYaw = 0;
  private rotating = false;
  private rotLastX = 0;
  private rotLastY = 0;
  /** gesto de dois dedos: indefinido no início, depois 'tilt' (arrastar junto na vertical) ou 'free' (pinça+giro+mover) */
  private twoMode: 'undecided' | 'tilt' | 'free' = 'undecided';
  private twoStart: { x: number; y: number }[] = [];
  private twoStartMidY = 0;
  private tiltStart = 0;
  private pinchWorld = new THREE.Vector3();
  private lastMid = new THREE.Vector2();
  private velSamples: { t: number; x: number; z: number }[] = [];
  private keys = new Set<string>();
  private wheelAccum = 0;
  private wheelTime = 0;
  dragging = false;
  /** desligado no modo guerreiro (a interface do herói recebe os toques) */
  enabled = true;
  /** toque/clique curto sem arrastar */
  onTap?: (ndc: THREE.Vector2) => void;
  /**
   * Seleção circular (modo ligado por botão): um dedo desenha o círculo em vez de mover a câmera.
   * Um segundo dedo cancela o círculo em andamento e o gesto vira pinça/giro normalmente.
   */
  circle?: {
    active: boolean;
    start(ndc: THREE.Vector2, x: number, y: number): void;
    move(ndc: THREE.Vector2, x: number, y: number): void;
    /** false = foi só um toque (segue como toque normal) */
    end(): boolean;
    cancel(): void;
  };
  private circling = false;
  private downAt = { x: 0, y: 0, t: 0, multi: false };

  constructor(
    private el: HTMLElement,
    private cam: RTSCamera,
  ) {
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('pointerleave', this.onUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private ndc(x: number, y: number, out = new THREE.Vector2()) {
    const r = this.el.getBoundingClientRect();
    return out.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  }

  private pairAngle(): number {
    const ps = [...this.pointers.values()];
    return Math.atan2(ps[1].y - ps[0].y, ps[1].x - ps[0].x);
  }

  private midpoint(): [number, number, number] {
    const ps = [...this.pointers.values()];
    const a = ps[0];
    const b = ps[1];
    return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)];
  }

  private beginSingle(p: PointerInfo) {
    this.hasGrab = this.cam.groundPoint(this.ndc(p.x, p.y), this.grabWorld) !== null;
    this.velSamples = [];
  }

  private beginPinch() {
    const [mx, my, d] = this.midpoint();
    this.pinchStartDist = Math.max(d, 1);
    this.pinchStartZoomDist = this.cam.distance;
    this.pinchStartAngle = this.pairAngle();
    this.pinchStartYaw = this.cam.yawGoal;
    this.twoMode = 'undecided';
    this.twoStart = [...this.pointers.values()].slice(0, 2).map((p) => ({ x: p.x, y: p.y }));
    this.twoStartMidY = my;
    this.tiltStart = this.cam.tiltGoal;
    this.cam.groundPoint(this.ndc(mx, my), this.pinchWorld);
    this.lastMid.set(mx, my);
  }

  private onDown = (e: PointerEvent) => {
    if (!this.enabled) return;
    this.el.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.cam.stopAnimation();
    this.cam.velocity.set(0, 0);
    this.dragging = true;
    if (this.pointers.size === 1) this.downAt = { x: e.clientX, y: e.clientY, t: performance.now(), multi: false };
    else this.downAt.multi = true;
    // botão direito (ou do meio) do mouse: girar a câmera
    if (e.pointerType === 'mouse' && (e.button === 2 || e.button === 1)) {
      this.rotating = true;
      this.rotLastX = e.clientX;
      this.rotLastY = e.clientY;
      return;
    }
    if (this.pointers.size === 1 && this.circle?.active && (e.pointerType !== 'mouse' || e.button === 0)) {
      this.circling = true;
      this.hasGrab = false;
      this.circle.start(this.ndc(e.clientX, e.clientY), e.clientX, e.clientY);
      return;
    }
    if (this.circling && this.pointers.size >= 2) {
      // dois dedos: cancela o círculo ainda não concluído e passa para pinça/giro
      this.circling = false;
      this.circle?.cancel();
    }
    if (this.pointers.size === 1) this.beginSingle(this.pointers.get(e.pointerId)!);
    else if (this.pointers.size === 2) this.beginPinch();
  };

  private onMove = (e: PointerEvent) => {
    if (!this.enabled) return;
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.circling) {
      this.circle?.move(this.ndc(p.x, p.y), p.x, p.y);
      return;
    }
    if (this.rotating) {
      this.cam.rotateBy(-(e.clientX - this.rotLastX) * 0.008);
      this.cam.yaw = this.cam.yawGoal;
      this.cam.tiltBy((e.clientY - this.rotLastY) * 0.25, true);
      this.rotLastX = e.clientX;
      this.rotLastY = e.clientY;
      this.cam.apply();
      return;
    }
    if (this.pointers.size === 1 && this.hasGrab) {
      this.cam.keepUnder(this.grabWorld, this.ndc(p.x, p.y));
      const now = performance.now();
      this.velSamples.push({ t: now, x: this.cam.target.x, z: this.cam.target.z });
      while (this.velSamples.length > 2 && now - this.velSamples[0].t > 100) this.velSamples.shift();
    } else if (this.pointers.size >= 2) {
      const [mx, my, d] = this.midpoint();
      const ps = [...this.pointers.values()];
      if (this.twoMode === 'undecided') {
        const d0 = { x: ps[0].x - this.twoStart[0].x, y: ps[0].y - this.twoStart[0].y };
        const d1 = { x: ps[1].x - this.twoStart[1].x, y: ps[1].y - this.twoStart[1].y };
        const m0 = Math.hypot(d0.x, d0.y), m1 = Math.hypot(d1.x, d1.y);
        if (m0 > 14 && m1 > 14) {
          const vertical = Math.abs(d0.y) > Math.abs(d0.x) * 1.6 && Math.abs(d1.y) > Math.abs(d1.x) * 1.6 && Math.sign(d0.y) === Math.sign(d1.y);
          const spread = Math.abs(d - this.pinchStartDist);
          this.twoMode = vertical && spread < 30 ? 'tilt' : 'free';
          if (this.twoMode === 'free') this.beginPinch(), (this.twoMode = 'free');
        } else return;
      }
      if (this.twoMode === 'tilt') {
        // arrastar dois dedos para cima deixa a câmera mais rasante; para baixo, mais de cima
        this.cam.tiltGoal = this.tiltStart;
        this.cam.tiltBy((my - this.twoStartMidY) * 0.22, true);
        this.cam.apply();
        return;
      }
      const dist = (this.pinchStartZoomDist * this.pinchStartDist) / Math.max(d, 1);
      this.cam.zoom = clamp(this.cam.zoomForDistance(dist), -0.08, 1.08);
      // girar com dois dedos (torção)
      let da = this.pairAngle() - this.pinchStartAngle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      this.cam.yaw = this.cam.yawGoal = this.pinchStartYaw + da;
      this.cam.zoomGoal = this.cam.zoom;
      this.cam.keepUnder(this.pinchWorld, this.ndc(mx, my));
      this.lastMid.set(mx, my);
    }
  };

  private onUp = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    if (this.circling) {
      this.circling = false;
      this.pointers.delete(e.pointerId);
      this.dragging = this.pointers.size > 0;
      if (e.type !== 'pointerup') return this.circle?.cancel();
      if (!this.circle?.end()) {
        this.cam.velocity.set(0, 0);
        this.onTap?.(this.ndc(e.clientX, e.clientY));
      }
      return;
    }
    if (this.rotating) {
      this.rotating = false;
      this.pointers.delete(e.pointerId);
      this.dragging = this.pointers.size > 0;
      return;
    }
    const wasPinch = this.pointers.size >= 2;
    this.pointers.delete(e.pointerId);
    if (wasPinch) {
      // encaixa no nível de zoom mais próximo, ancorado no último ponto médio
      const z = this.cam.zoom;
      const goal = RTSCamera.LEVELS.reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a));
      this.cam.zoomTo(goal, this.ndc(this.lastMid.x, this.lastMid.y));
      if (this.pointers.size === 1) this.beginSingle([...this.pointers.values()][0]);
      this.velSamples = [];
    } else if (this.pointers.size === 0) {
      // inércia
      const s = this.velSamples;
      if (s.length >= 2) {
        const a = s[0];
        const b = s[s.length - 1];
        const dt = (b.t - a.t) / 1000;
        if (dt > 0.01 && performance.now() - b.t < 80) this.cam.velocity.set((b.x - a.x) / dt, (b.z - a.z) / dt);
        const maxV = this.cam.distance * 4;
        if (this.cam.velocity.length() > maxV) this.cam.velocity.setLength(maxV);
      }
    }
    if (this.pointers.size === 0) {
      this.dragging = false;
      this.hasGrab = false;
      const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
      if (e.type === "pointerup" && !this.downAt.multi && moved < 10) {
        this.cam.velocity.set(0, 0);
        this.onTap?.(this.ndc(e.clientX, e.clientY));
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.wheelTime > 250) this.wheelAccum = 0;
    this.wheelTime = now;
    this.wheelAccum += e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    if (Math.abs(this.wheelAccum) < 40) return;
    const dir = Math.sign(this.wheelAccum);
    this.wheelAccum = 0;
    const levels = RTSCamera.LEVELS;
    const cur = this.cam.zoomGoal;
    let goal = cur;
    if (dir > 0) goal = levels.find((l) => l > cur + 0.01) ?? 1;
    else goal = [...levels].reverse().find((l) => l < cur - 0.01) ?? 0;
    this.cam.zoomTo(goal, this.ndc(e.clientX, e.clientY));
  };

  /** Teclado (desenvolvimento no PC): WASD/setas para mover, +/- para zoom. */
  update(dt: number, pilot=false) {
    if (!this.enabled) {
      this.pointers.clear();
      this.dragging = false;
      return;
    }
    let x = 0;
    let z = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) z -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) z += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('q')) this.cam.rotateBy(1.6 * dt);
    if (this.keys.has('e')) this.cam.rotateBy(-1.6 * dt);
    if (!pilot && (x || z)) {
      const speed = this.cam.distance * 1.1;
      const l = Math.hypot(x, z);
      const c = Math.cos(this.cam.yaw), s = Math.sin(this.cam.yaw);
      this.cam.target.x += ((x * c + z * s) / l) * speed * dt;
      this.cam.target.z += ((-x * s + z * c) / l) * speed * dt;
      this.cam.clampTarget();
    }
    for (const [k, d] of [
      ['+', -1],
      ['=', -1],
      ['-', 1],
    ] as const) {
      if (this.keys.has(k)) {
        this.keys.delete(k);
        const levels = RTSCamera.LEVELS;
        const cur = this.cam.zoomGoal;
        const goal = d > 0 ? (levels.find((l) => l > cur + 0.01) ?? 1) : ([...levels].reverse().find((l) => l < cur - 0.01) ?? 0);
        this.cam.zoomTo(goal, new THREE.Vector2(0, 0));
      }
    }
  }
}
