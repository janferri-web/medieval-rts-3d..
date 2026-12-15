import * as T from "three";

// A prévia usa a mesma malha e o mesmo tamanho da construção final.
export function plotView(scene, w, models, folder, ctx, project) {
  const root = new T.Group();
  scene.add(root);
  const paint = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.57,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const ghost = new T.Mesh(new T.BufferGeometry(), paint);
  ghost.renderOrder = 5;
  root.add(ghost);
  return (choice) => {
    const b = choice?.plot;
    root.visible = !!b;
    if (!b) return;
    const ok = !choice.reason,
      tint = ok ? "#58ffd2" : "#ff705a";
    const { g, size, m } = models[folder[b.team] + b.type];
    ghost.geometry = g;
    if (paint.map !== m.map) {
      paint.map = m.map;
      paint.needsUpdate = true;
    }
    paint.color.set(ok ? 0x98ffcc : 0xff7267);
    ghost.scale.setScalar(
      Math.min((b.w - 0.35) / size.x, (b.d - 0.35) / size.z),
    );
    root.position.set(b.x, w.h(b.x, b.z) + 0.23, b.z);
    root.rotation.y = -b.yaw;
    const at = (x, z) =>
      project({ x: b.x + b.c * x - b.s * z, z: b.z + b.s * x + b.c * z }, 0.18);
    const pts = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, z]) => at((x * b.w) / 2, (z * b.d) / 2));
    ctx.save();
    ctx.beginPath();
    for (const p of pts) ctx.lineTo(p.x, p.z);
    ctx.closePath();
    ctx.fillStyle = tint + "25";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#06181eb0";
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = tint;
    ctx.stroke();
    ctx.fillStyle = tint;
    for (const p of pts) ctx.fillRect(p.x - 3, p.z - 3, 6, 6);
    const c = at(0, b.d / 2);
    ctx.beginPath();
    ctx.arc(c.x, c.z, 11, 0, Math.PI * 2);
    ctx.fillStyle = "#0a2129";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tint;
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ok ? "✓" : "×", c.x, c.z + 5);
    ctx.restore();
  };
}

// Seleciona o tronco ou a copa projetada na tela, inclusive com a câmera inclinada.
export function treeAt(trees, vision, project, p, target) {
  let best,
    score = Infinity;
  for (const t of trees) {
    if (
      Math.abs(t.x - target.x) > 44 ||
      Math.abs(t.z - target.z) > 44 ||
      !vision.seen(t)
    )
      continue;
    const a = project(t),
      b = project(t, t.height);
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const r = Math.max(
      0,
      Math.min(
        1,
        ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1),
      ),
    );
    const radius = Math.max(7, Math.hypot(dx, dz) * (r < 0.2 ? 0.13 : 0.34));
    const d = Math.hypot(p.x - a.x - r * dx, p.z - a.z - r * dz);
    const value = d + Math.abs(r - 0.52) * 3;
    if (d <= radius && value < score) {
      score = value;
      best = t;
    }
  }
  return best;
}
