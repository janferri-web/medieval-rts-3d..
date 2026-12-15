// O polegar direito tem captura independente do analógico de movimento.
export function skillPad(panel, onButton, onAim, onAttack, onGuard) {
  let touch = null;
  function end() {
    if (touch?.action === "protect") onGuard(false);
    clearTimeout(touch?.timer);
    touch?.button.classList.remove("dragAim", "cancelAim", "holding");
    touch = null;
  }
  panel.addEventListener("pointerdown", (e) => {
    const button = e.target.closest("button");
    if (!button || touch || button.disabled || e.button !== 0) return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    const rect = button.getBoundingClientRect();
    touch = {
      id: e.pointerId,
      button,
      action: button.dataset.act,
      x: e.clientX,
      y: e.clientY,
      radius: Math.max(38, Math.min(62, rect.width * 0.88)),
      drag: false,
      vector: null,
    };
    if (touch.action === "protect") onGuard(true);
    if (touch.action === "strike") {
      const pressed = touch;
      function repeat() {
        if (touch !== pressed || pressed.drag) return;
        pressed.held = true;
        pressed.button.classList.add("holding");
        onAttack(null, true);
        if (touch === pressed) pressed.timer = setTimeout(repeat, 210);
      }
      pressed.timer = setTimeout(repeat, 240);
    }
  });
  function move(e) {
    const t = touch;
    if (
      !t ||
      t.id !== e.pointerId ||
      !["cast-2", "cast-3", "strike"].includes(t.action)
    )
      return;
    const x = e.clientX - t.x,
      z = e.clientY - t.y,
      d = Math.hypot(x, z);
    if (!t.drag && d < 11) return;
    t.drag = true;
    const length = Math.max(t.radius, d);
    t.vector = d < 10 ? null : { x: x / length, z: z / length };
    t.button.classList.toggle("cancelAim", !t.vector);
    t.button.classList.add("dragAim");
    t.button.style.setProperty("--dx", (x / length) * 32 + "%");
    t.button.style.setProperty("--dy", (z / length) * 32 + "%");
    if (t.action !== "strike") onAim(+t.action.slice(5), t.vector, false);
  }
  panel.addEventListener("pointermove", move);
  panel.addEventListener("pointerup", (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    move(e);
    const t = touch;
    end();
    if (t.action === "protect") return;
    if (t.action === "strike" && (t.held || t.drag)) {
      if (t.drag && t.vector) onAttack(t.vector, false);
      return;
    }
    if (t.drag) onAim(+t.action.slice(5), t.vector, true);
    else if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < t.radius)
      onButton(t.action);
  });
  function cancel() {
    const t = touch;
    end();
    if (t?.drag && t.action !== "strike") onAim(+t.action.slice(5), null, true);
  }
  for (const name of ["pointercancel", "lostpointercapture"])
    panel.addEventListener(name, (e) => {
      if (e.pointerId === touch?.id) cancel();
    });
  panel.addEventListener("click", (e) => {
    if (e.detail > 0) e.stopPropagation();
  });
  window.addEventListener("blur", cancel);
  return end;
}
export function aimFromStick(h, vector, range, yaw) {
  const c = Math.cos(yaw),
    d = Math.sin(yaw);
  return {
    x: h.x + range * (vector.x * c + vector.z * d),
    z: h.z + range * (-vector.x * d + vector.z * c),
  };
}
