// 2.0 • Corte da Lua Cheia (visual): rastro de água no avanço, o cutelo
// gigante girando em meia-lua, a lâmina de água em arco, respingos e o anel
// azul de quem está Encharcado. Poucas malhas, todas reaproveitadas.
import * as T from "three";
import { LUA } from "./config/melhorias.js";

function wakeTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d");
  // Largura: transparente nas bordas, azul no meio. Topo do canvas = início do avanço (fraco).
  for (let y = 0; y < 256; y++) {
    const along = y / 255;
    const row = g.createLinearGradient(0, 0, 64, 0);
    const a = 0.15 + 0.75 * along;
    row.addColorStop(0, "rgba(40,150,210,0)");
    row.addColorStop(0.3, `rgba(60,175,230,${a * 0.7})`);
    row.addColorStop(0.5, `rgba(150,225,250,${a})`);
    row.addColorStop(0.7, `rgba(60,175,230,${a * 0.7})`);
    row.addColorStop(1, "rgba(40,150,210,0)");
    g.fillStyle = row;
    g.fillRect(0, y, 64, 1);
  }
  g.strokeStyle = "rgba(235,252,255,.75)";
  g.lineWidth = 2;
  for (const x of [22, 32, 42]) {
    g.beginPath();
    for (let y = 0; y < 256; y += 8) g.lineTo(x + Math.sin(y * 0.09 + x) * 3, y);
    g.stroke();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function cleaverTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d");
  // Lâmina larga e reta com o furo redondo perto da ponta e o recorte em meia-lua.
  const grad = g.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, "rgba(215,250,255,.95)");
  grad.addColorStop(0.5, "rgba(120,215,245,.85)");
  grad.addColorStop(1, "rgba(40,140,200,.75)");
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(110, 18);
  g.lineTo(490, 18);
  g.quadraticCurveTo(508, 80, 490, 142);
  g.lineTo(110, 142);
  g.closePath();
  g.fill();
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.arc(430, 60, 22, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(300, 142, 26, Math.PI, 0);
  g.fill();
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "rgba(60,40,30,.95)";
  g.fillRect(0, 62, 112, 36);
  g.fillStyle = "rgba(230,200,120,.95)";
  g.fillRect(100, 50, 14, 60);
  g.strokeStyle = "rgba(255,255,255,.9)";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(118, 22);
  g.lineTo(488, 22);
  g.stroke();
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function luaFX(scene, w) {
  const glow = (color, opacity) =>
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    });
  const group = new T.Group();
  group.name = "lua";
  scene.add(group);
  // Rastro: faixa de água rente ao chão, do início até o herói (mais forte
  // perto dele), com bordas suaves e veios de espuma.
  const trail = new T.Mesh(
    new T.PlaneGeometry(LUA.largura, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
    new T.MeshBasicMaterial({ map: wakeTexture(), transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide }),
  );
  // Meia-lua de 120° voltada para +z.
  const third = (Math.PI * 2) / 3;
  const crescent = new T.Mesh(
    new T.RingGeometry(0.55, 1, 40, 1, -Math.PI / 2 - third / 2, third).rotateX(-Math.PI / 2),
    glow(0x9feeff, 0.75),
  );
  const crest = new T.Mesh(
    new T.RingGeometry(0.92, 1.04, 40, 1, -Math.PI / 2 - third / 2, third).rotateX(-Math.PI / 2),
    glow(0xffffff, 0.9),
  );
  // Cutelo: plano com o cabo no eixo de giro.
  const blade = new T.Mesh(
    new T.PlaneGeometry(1, 0.31).translate(0.5, 0, 0).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: cleaverTexture(), transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  for (const m of [trail, crescent, crest, blade]) {
    m.visible = false;
    m.renderOrder = 3;
    group.add(m);
  }
  // Respingos (pool fixo).
  const N = 72,
    pos = new Float32Array(N * 3),
    vel = new Float32Array(N * 3),
    life = new Float32Array(N);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(pos, 3));
  const drops = new T.Points(
    geo,
    new T.PointsMaterial({ color: 0xbff4ff, size: 0.35, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  drops.frustumCulled = false;
  group.add(drops);
  let next = 0;
  const splash = (x, y, z, n = 10) => {
    for (let i = 0; i < n; i++) {
      const k = next++ % N,
        a = Math.random() * Math.PI * 2,
        v = 2 + Math.random() * 4;
      pos.set([x, y, z], k * 3);
      vel.set([Math.cos(a) * v, 3 + Math.random() * 4, Math.sin(a) * v], k * 3);
      life[k] = 0.7;
    }
  };
  // Anéis de Encharcado.
  const ringMax = 48;
  const rings = new T.InstancedMesh(new T.RingGeometry(0.55, 0.78, 24).rotateX(-Math.PI / 2), glow(0x4fc4ff, 0.55), ringMax);
  rings.frustumCulled = false;
  rings.count = 0;
  group.add(rings);
  const m4 = new T.Matrix4();
  const seen = new Set();

  function update(s, t, dt, visible) {
    const fx = (s.magic || []).filter((m) => m.key === "lua").pop();
    trail.visible = crescent.visible = crest.visible = blade.visible = false;
    if (fx && visible(fx.start)) {
      const h = s.units.find((u) => u.id === fx.id);
      const yaw = Math.atan2(fx.dx, fx.dz);
      // Avanço: tubo do ponto de partida até a posição atual.
      if (t >= fx.dash && t <= fx.release + 0.15 && h) {
        const len = Math.hypot(h.x - fx.start.x, h.z - fx.start.z);
        if (len > 0.2) {
          trail.visible = true;
          trail.position.set(fx.start.x, w.h(fx.start.x, fx.start.z) + 0.18, fx.start.z);
          trail.rotation.set(0, yaw, 0);
          trail.scale.set(1, 1, len);
          trail.material.opacity = 0.85 * (1 - Math.max(0, t - fx.release) / 0.15);
        }
      }
      // Corte: o cutelo gira 120° em 0,25 s e a meia-lua cresce e some.
      const center = fx.landing;
      const y = w.h(center.x, center.z) + 1.1;
      const k = (t - (fx.at - LUA.corte)) / LUA.corte;
      if (k >= 0 && k <= 1) {
        blade.visible = true;
        blade.position.set(center.x, y + 0.2, center.z);
        blade.rotation.set(0, yaw - Math.PI / 2 + (Math.PI / 3) * (1 - 2 * k), 0);
        blade.scale.setScalar(fx.r * 1.05);
      }
      const after = t - fx.at;
      if (after >= -0.05 && after < 0.5) {
        const a = Math.max(0, after) / 0.5;
        for (const m of [crescent, crest]) {
          m.visible = true;
          m.position.set(center.x, y, center.z);
          m.rotation.set(0, yaw, 0);
          m.scale.setScalar(fx.r * (0.75 + 0.35 * a));
        }
        crescent.material.opacity = 0.75 * (1 - a);
        crest.material.opacity = 0.9 * (1 - a);
      }
      if (fx.slash && !seen.has(fx)) {
        seen.add(fx);
        if (seen.size > 20) seen.delete(seen.values().next().value);
        for (const id of fx.struck || []) {
          const u = s.units.find((q) => q.id === id);
          if (u) splash(u.x, w.h(u.x, u.z) + 1, u.z, 9);
        }
        splash(center.x, y, center.z, 14);
      }
    }
    // Gotas
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) {
        pos[i * 3 + 1] = -50;
        continue;
      }
      life[i] -= dt;
      vel[i * 3 + 1] -= 18 * dt;
      for (let j = 0; j < 3; j++) pos[i * 3 + j] += vel[i * 3 + j] * dt;
    }
    geo.attributes.position.needsUpdate = true;
    // Encharcados
    let n = 0;
    for (const u of s.units) {
      if (n >= ringMax) break;
      if (!(u.soaked > s.time) || u.hp <= 0 || !visible(u)) continue;
      m4.makeTranslation(u.x, w.h(u.x, u.z) + 0.08, u.z);
      rings.setMatrixAt(n++, m4);
    }
    rings.count = n;
    rings.instanceMatrix.needsUpdate = true;
  }
  return { update };
}
