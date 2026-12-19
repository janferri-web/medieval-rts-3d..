// Lâmina — controles: teclado e mouse, controle (gamepad) e toque.
//
// Teclado/mouse: WASD move, mouse gira a câmera (clique trava o ponteiro), botão esquerdo = corte,
// direito = forte (segurar carrega o giro), Espaço = esquiva, Q ou Ctrl = defesa (segurar; apertar
// na hora certa apara), E = chute, R = cura, Shift = correr, Tab ou botão do meio = travar alvo.
// Toque: direcional à esquerda (empurrado até a borda corre), arrastar à direita gira a câmera,
// à direita um controle no estilo PS2: □ ataque, △ forte, ○ defesa, ✕ pulo, L1 esquiva, R1 mira.
// Controle (gamepad): ✕/A pulo, ○/B defesa, □/X ataque, △/Y forte, L1 esquiva, R1 mira, L2 chute, R2 cura,
// direcional para baixo ou Select = trocar espada/arco (teclado: C ou X).
// Jornada: G (ou direcional para a esquerda) = pegar / descansar; I, B ou M (direcional para a direita) = bolsa e mapa.
export class Input {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.keys = new Set();
    this.edges = new Set();
    this.held = new Set();
    this.look = { x: 0, y: 0 };
    this.stick = { x: 0, y: 0, active: false };
    this.touchMode = matchMedia("(pointer: coarse)").matches;
    this.onAny = null;
    const ACT = {
      KeyJ: "light", KeyK: "heavy", Space: "dodge", KeyQ: "block", ControlLeft: "block", KeyE: "kick", KeyF: "jump", KeyR: "heal", KeyC: "swap", KeyX: "swap", Tab: "lock", ShiftLeft: "sprint", ShiftRight: "sprint", KeyL: "dodge", KeyG: "interact", KeyI: "bag", KeyB: "bag", KeyM: "bag",
    };
    addEventListener("keydown", (e) => {
      if (e.code === "Tab" || e.code === "Space") e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const a = ACT[e.code];
      if (a) this.press(a);
      this.onAny?.();
    });
    addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      const a = ACT[e.code];
      if (a) this.release(a);
    });
    addEventListener("blur", () => {
      this.keys.clear();
      this.held.clear();
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("mousedown", (e) => {
      if (this.touchMode) return;
      if (document.pointerLockElement !== canvas && this.wantLock) {
        try {
          canvas.requestPointerLock?.()?.catch?.(() => {});
        } catch {}
      }
      const a = ["light", "lock", "heavy"][e.button];
      if (a) this.press(a);
      this.onAny?.();
    });
    addEventListener("mouseup", (e) => {
      const a = ["light", "lock", "heavy"][e.button];
      if (a) this.release(a);
    });
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement === canvas) {
        this.look.x += e.movementX * 0.0032;
        this.look.y += e.movementY * 0.0026;
      } else if (e.buttons & 4) {
        this.look.x += e.movementX * 0.005;
        this.look.y += e.movementY * 0.004;
      }
    });
    this.setupTouch(ui);
  }
  press(a) {
    this.edges.add(a);
    this.held.add(a);
  }
  release(a) {
    this.held.delete(a);
  }

  setupTouch(ui) {
    const stickEl = ui.stick, knob = ui.knob;
    let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0;
    const R = 62;
    const area = ui.touchArea;
    area.addEventListener("touchstart", (e) => {
      this.touchMode = true;
      this.onAny?.();
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.42 && stickId === null) {
          stickId = t.identifier;
          sx = t.clientX;
          sy = t.clientY;
          stickEl.style.left = sx + "px";
          stickEl.style.top = sy + "px";
          stickEl.classList.add("on");
          knob.style.transform = "translate(-50%,-50%)";
        } else if (lookId === null) {
          lookId = t.identifier;
          lx = t.clientX;
          ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    area.addEventListener("touchmove", (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          let dx = t.clientX - sx, dy = t.clientY - sy;
          const l = Math.hypot(dx, dy);
          // além da borda, a base acompanha o dedo (corrida contínua)
          if (l > R * 1.35) {
            sx += (dx / l) * (l - R * 1.35);
            sy += (dy / l) * (l - R * 1.35);
            stickEl.style.left = sx + "px";
            stickEl.style.top = sy + "px";
            dx = t.clientX - sx;
            dy = t.clientY - sy;
          }
          const ll = Math.hypot(dx, dy);
          this.stick.x = dx / R;
          this.stick.y = -dy / R;
          this.stick.run = ll > R * 1.15;
          const k = Math.min(1, R / Math.max(1, ll));
          knob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
        } else if (t.identifier === lookId) {
          this.look.x += (t.clientX - lx) * 0.0065;
          this.look.y += (t.clientY - ly) * 0.005;
          lx = t.clientX;
          ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          stickId = null;
          this.stick.x = this.stick.y = 0;
          this.stick.run = false;
          stickEl.classList.remove("on");
        } else if (t.identifier === lookId) lookId = null;
      }
    };
    area.addEventListener("touchend", end);
    area.addEventListener("touchcancel", end);
    // botões: tocar = aperta; soltar = solta (defesa e forte são de segurar)
    for (const b of ui.buttons) {
      const a = b.dataset.act;
      let id = null;
      b.addEventListener("touchstart", (e) => {
        this.touchMode = true;
        this.onAny?.();
        id = e.changedTouches[0].identifier;
        this.press(a);
        b.classList.add("down");
        e.preventDefault();
        e.stopPropagation();
      }, { passive: false });
      const up = (e) => {
        for (const t of e.changedTouches)
          if (t.identifier === id) {
            this.release(a);
            b.classList.remove("down");
            id = null;
          }
        e.preventDefault();
      };
      b.addEventListener("touchend", up, { passive: false });
      b.addEventListener("touchcancel", up, { passive: false });
      // botões clicáveis com o mouse também (teste no computador)
      b.addEventListener("mousedown", (e) => {
        this.press(a);
        b.classList.add("down");
        e.stopPropagation();
        const off = () => {
          this.release(a);
          b.classList.remove("down");
          removeEventListener("mouseup", off);
        };
        addEventListener("mouseup", off);
      });
    }
  }

  /** Lê o estado do quadro (e limpa as bordas). */
  read() {
    const k = this.keys;
    let x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    let y = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    let sprint = this.held.has("sprint");
    if (this.stick.x || this.stick.y) {
      x = this.stick.x;
      y = this.stick.y;
      sprint = sprint || this.stick.run;
    }
    // controle
    const pads = navigator.getGamepads?.() ?? [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      const ax = dz(gp.axes[0]), ay = dz(gp.axes[1]);
      if (ax || ay) {
        x = ax;
        y = -ay;
      }
      this.look.x += dz(gp.axes[2] ?? 0) * 0.05;
      this.look.y += dz(gp.axes[3] ?? 0) * 0.035;
      const B = (i) => !!gp.buttons[i]?.pressed;
      const map = [[0, "jump"], [1, "block"], [2, "light"], [3, "heavy"], [4, "dodge"], [6, "kick"], [5, "lock"], [7, "heal"], [11, "lock"], [12, "heal"], [10, "sprint"], [13, "swap"], [8, "swap"], [14, "interact"], [15, "bag"]];
      this.padPrev ??= {};
      for (const [i, a] of map) {
        const now = B(i), was = this.padPrev[i];
        if (now && !was) this.press(a);
        if (!now && was) this.release(a);
        this.padPrev[i] = now;
      }
      if (Math.hypot(ax, ay) > 0.95 && B(10)) sprint = true;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    const e = this.edges;
    const out = {
      x, y,
      sprint: sprint || this.held.has("sprint"),
      light: e.has("light"),
      heavy: e.has("heavy"),
      heavyHeld: this.held.has("heavy"),
      lightHeld: this.held.has("light"),
      swap: e.has("swap"),
      dodge: e.has("dodge"),
      block: this.held.has("block"),
      blockPressed: e.has("block"),
      kick: e.has("kick"),
      jump: e.has("jump"),
      heal: e.has("heal"),
      interact: e.has("interact"),
      bag: e.has("bag"),
      lock: e.has("lock"),
      lookX: this.look.x,
      lookY: this.look.y,
    };
    this.edges.clear();
    this.look.x = this.look.y = 0;
    return out;
  }
}
