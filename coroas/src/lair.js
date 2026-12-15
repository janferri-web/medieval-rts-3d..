import { rigVarkor, fireStream } from "./varkor.js";
import * as T from "three";
import { dragonHP, announced, awakened } from "./dragon.js";
import { VARKOR } from "./config/melhorias.js";
import { colors, names } from "./game.js";
import { sigil } from "./royalUI.js";

// O brasão marca o perímetro da arena e cobre falhas de carregamento.
function mosaic() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 768;
  const c = canvas.getContext("2d");
  c.translate(384, 384);
  const glow = c.createRadialGradient(0, 0, 32, 0, 0, 384);
  for (const [r, color] of [
    [0, "#872c0a"],
    [0.42, "#321418"],
    [0.73, "#210f12de"],
    [0.97, "#ab492672"],
    [1, "#ff600000"],
  ])
    glow.addColorStop(r, color);
  c.fillStyle = glow;
  c.fillRect(-384, -384, 768, 768);
  for (let i = 0; i < 48; i++) {
    c.rotate(Math.PI / 24);
    const len = i % 3 ? 16 : 45;
    c.strokeStyle = i % 3 ? "#bd6b34" : "#ffd991";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, 342);
    c.lineTo(-10, 342 - len);
    c.lineTo(0, 337 - len);
    c.lineTo(10, 342 - len);
    c.closePath();
    c.stroke();
    if (i % 4 === 0) {
      c.strokeStyle = "#ff7229";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, 117);
      c.lineTo(20, 230);
      c.lineTo(6, 212);
      c.lineTo(0, 293);
      c.stroke();
    }
  }
  c.shadowColor = "#ff711a";
  c.shadowBlur = 15;
  for (const r of [237, 255, 318, 360]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = "#ffbc65";
    c.lineWidth = r === 360 ? 7 : 3;
    c.stroke();
  }
  c.scale(11, 11);
  c.translate(-20, -20);
  c.lineJoin = "round";
  c.fillStyle = "#491514";
  c.strokeStyle = "#ffde91";
  c.lineWidth = 1.4;
  const dragon = new Path2D(sigil);
  c.fill(dragon);
  c.stroke(dragon);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
async function loadDragon(gl, group) {
  const file = Object.values(
    import.meta.glob("./encounters/varkor.glb", {
      eager: true,
      query: "?url",
      import: "default",
    }),
  )[0];
  if (!file) return;
  try {
    const { scene, animations } = await gl.loadAsync(
      window.assetPath?.(file) ?? file,
    );
    const box = new T.Box3().setFromObject(scene),
      size = box.getSize(new T.Vector3());
    const span = Math.max(size.x, size.z);
    if (!Number.isFinite(span) || span <= 0) throw Error("Dimensões inválidas");
    const mesh = scene.getObjectByName("Varkor");
    if (!animations.length && mesh?.isMesh && !mesh.isSkinnedMesh) {
      const rig = rigVarkor(mesh);
      group.add(rig.body);
      group.scale.setScalar(12 / span);
      group.userData.mouth = rig.mouth;
      return rig.pose;
    }
    const center = box.getCenter(new T.Vector3());
    scene.position.sub(new T.Vector3(center.x, box.min.y, center.z));
    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    group.scale.setScalar(12 / span);
    group.add(scene);
    const mixer = new T.AnimationMixer(scene);
    let current, event;
    return (g, t, dt) => {
      const pose =
        g.hp <= 0
          ? "Death"
          : t - g.blast?.at < 0.95
            ? "Breath"
            : t - g.bite >= VARKOR.mordida - 0.5 &&
                t - g.bite < VARKOR.mordida + 0.36
              ? "Bite"
              : t - g.roar < 1.25 || g.wing
                ? "Roar"
                : "Idle";
      const clip =
        animations.find((c) =>
          c.name.toLowerCase().includes(pose.toLowerCase()),
        ) || animations.find((c) => /idle/i.test(c.name));
      const key =
        pose === "Death"
          ? g.since
          : pose === "Breath"
            ? g.blast.at
            : pose === "Bite"
              ? g.bite
              : pose === "Roar"
                ? (g.wing?.at ?? g.roar)
                : 0;
      if (clip && (current?.getClip() !== clip || event !== key)) {
        current?.fadeOut(0.13);
        current = mixer.clipAction(clip).reset().fadeIn(0.13);
        if (!/idle/i.test(clip.name)) {
          current.setLoop(T.LoopOnce, 1);
          current.clampWhenFinished = true;
          current.setDuration(
            pose === "Death" ? 2 : pose === "Roar" ? 1.2 : 0.9,
          );
        }
        current.play();
        event = key;
      }
      mixer.update(dt);
    };
  } catch (error) {
    console.warn("Varkor • falha no GLB", error);
  }
}
export async function lair(w, scene, project, ctx, vision, gl) {
  const base = new T.Group(),
    body = new T.Group();
  scene.add(base);
  base.add(body);
  const animate = await loadDragon(gl, body);
  const stream = fireStream(scene);
  let last,
    angle = 0;
  const emblem = new T.Mesh(
    new T.PlaneGeometry(17, 17),
    new T.MeshBasicMaterial({
      map: mosaic(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  emblem.rotation.x = -Math.PI / 2;
  emblem.position.y = 0.13;
  base.add(emblem);
  const gold = new T.MeshStandardMaterial({
    color: 0xc38947,
    metalness: 0.5,
    roughness: 0.65,
  });
  const stone = new T.MeshStandardMaterial({
    color: 0x433535,
    flatShading: true,
  });
  const flame = new T.MeshBasicMaterial({ color: 0xffad39 });
  const add = (parent, geo, mat, x, y, z) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const basalt = new T.DodecahedronGeometry(1),
    gem = new T.OctahedronGeometry(0.34);
  const gems = [],
    gemMeshes = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      x = 7.8 * Math.cos(a),
      z = 7.8 * Math.sin(a);
    const rock = add(base, basalt, stone, x, 0, z);
    rock.scale.set(0.54, i % 2 ? 0.42 : 0.84, 0.53);
    rock.rotation.y = a;
    if (i % 2 === 0) {
      const m = flame.clone();
      gems.push(m);
      gemMeshes.push(add(base, gem, m, x, 0.9, z));
      gemMeshes.at(-1).scale.y = 1.6;
    }
  }
  const heartMat = new T.MeshStandardMaterial({
    color: 0xffb324,
    emissive: 0xff4f04,
    flatShading: true,
  });
  const heart = add(
    base,
    new T.OctahedronGeometry(1.05),
    heartMat,
    0,
    2.4,
    0,
  );
  const posts = Array.from({ length: 6 }, () => {
    const root = new T.Group();
    scene.add(root);
    add(root, new T.CylinderGeometry(0.17, 0.32, 3.4, 6), stone, 0, 1.7, 0);
    add(root, new T.CylinderGeometry(0.6, 0.29, 0.51, 6), gold, 0, 3.38, 0);
    const light = add(
      root,
      new T.OctahedronGeometry(0.53),
      new T.MeshBasicMaterial(),
      0,
      4.1,
      0,
    );
    return { root, light };
  });
  function ring(p, r) {
    ctx.beginPath();
    for (let i = 0; i <= 56; i++) {
      const a = (i * Math.PI) / 28,
        q = project(
          { x: p.x + r * Math.cos(a), z: p.z + r * Math.sin(a) },
          0.18,
        );
      if (!i) ctx.moveTo(q.x, q.z);
      else ctx.lineTo(q.x, q.z);
    }
    ctx.closePath();
  }
  function burn(g, fire, t, hero) {
    const left = fire.at - t,
      q = project(fire, 0.4);
    if (!q.visible || left < -0.85) return;
    ctx.save();
    ring(fire, fire.r);
    if (hero) {
      // Modo Herói (bloco B): a área já aparece como brasa no chão (3D).
      // Fica só a borda fina, que pulsa mais rápido perto do sopro.
      if (left <= 0) {
        ctx.restore();
        return;
      }
      const beat = 0.5 + 0.5 * Math.sin(t * (6 + 14 * (1 - left / 2)));
      ctx.strokeStyle = "#ffb070";
      ctx.globalAlpha = 0.35 + 0.35 * beat;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([9, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = "#ffd49f";
      ctx.lineWidth = 2.5;
      ctx.fillStyle = left > 0 ? "#ef310858" : "#ff941a66";
      ctx.fill();
      ctx.stroke();
    }
    if (left > 0) {
      if (!hero) {
        ring(fire, Math.max(0.01, fire.r * (1 - left / 2)));
        ctx.strokeStyle = "#ff6a32";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.fillStyle = "#fff3bd";
      ctx.shadowColor = "#370500";
      ctx.shadowBlur = 4;
      ctx.fillText("FOGO · " + left.toFixed(1) + " s", q.x, q.z);
    } else if (!body.userData.mouth) {
      ctx.globalAlpha = Math.min(1, (0.85 + left) * 3);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 64; i++) {
        const k = Math.min(1, -left * 4 + (i % 11) / 12),
          a = i * 2.4,
          r = (k * k * fire.r * (i % 7)) / 7;
        const p = project(
          {
            x: g.x + (fire.x - g.x) * k + r * Math.cos(a),
            z: g.z + (fire.z - g.z) * k + r * Math.sin(a),
          },
          3.5 - 3 * k - left * (i % 5),
        );
        ctx.fillStyle = i % 3 ? "#ff461298" : "#ffb51ac9";
        ctx.beginPath();
        ctx.arc(p.x, p.z, 2 + (i % 6), 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  function hit(ray) {
    if (!base.visible || !body.visible || !animate) return false;
    return ray.intersectObject(body, true).length > 0;
  }
  const header = document.querySelector("header"),
    notice = document.getElementById("toasts"),
    minimap = document.getElementById("map");
  function draw(s, dt, t, intro) {
    base.visible = false;
    stream(null);
    for (const [i, { root, light }] of posts.entries()) {
      const p = s.wards[i];
      root.visible = !!p && !intro && vision.visible(p);
      if (!root.visible) continue;
      root.position.set(p.x, w.h(p.x, p.z), p.z);
      light.material.color.set(colors[p.team]);
      light.rotation.y = t;
      light.position.y = 4.2 + 0.14 * Math.sin(3 * t);
      const q = project(p, 5.6);
      if (q.visible) {
        ctx.fillStyle = "#0d1b20de";
        ctx.fillRect(q.x - 32, q.z - 11, 64, 18);
        ctx.fillStyle = p.loss ? "#ff8d70" : colors[p.team];
        ctx.fillText(
          p.loss
            ? "⚠ " + Math.ceil(4 - p.loss) + " s"
            : "◈ " + Math.ceil(p.until - s.time) + " s",
          q.x,
          q.z + 2,
        );
      }
    }
    const e = s.events[6],
      g = e?.guard;
    if (intro || !e || e.owner >= 0 || !announced(s, e)) return;
    const alive = g?.hp > 0,
      seen = vision.visible(e);
    if (!seen) return;
    base.visible = true;
    base.position.set(e.x, w.h(e.x, e.z), e.z);
    emblem.material.opacity = alive ? (animate ? 0.55 : 0.94) : 0.68;
    flame.color.set(g?.angry ? 0xff381a : 0xffb837);
    body.visible = !!g && (alive || t - g.since < 2);
    if (body.visible) {
      const fire = g.cast || (t - g.blast?.at < 0.48 ? g.blast : null);
      const facing = fire ? Math.atan2(fire.x - e.x, fire.z - e.z) : g.angle;
      const delta = facing - angle;
      if (last !== g || !dt) angle = facing;
      else if (alive)
        angle += T.MathUtils.clamp(
          Math.atan2(Math.sin(delta), Math.cos(delta)),
          -dt * 6.8,
          dt * 6.8,
        );
      last = g;
      body.rotation.y = angle;
      animate?.(g, t, dt);
      stream(body.userData.mouth, g, t, w);
    }
    heart.visible = !!g && !alive && (!animate || t - g.since >= 1.1);
    heart.position.y = 2.4 + 0.28 * Math.sin(t * 3);
    heart.rotation.y = t * 1.6;
    // Disputa do Coração: as gemas do anel (8 m, o raio da regra) acendem na
    // cor de quem domina, na proporção do tempo de domínio. Com rivais
    // visíveis dentro do anel elas alternam as duas cores e o coração pisca.
    let rivals = null;
    const owner = !alive && g && e.claim > 0 ? e.holder : null;
    if (!alive && g) {
      const inside = new Set();
      for (const u of s.units)
        if (
          u.hp > 0 &&
          u.kind !== "w" &&
          Math.hypot(u.x - e.x, u.z - e.z) < 8 &&
          vision.visible(u)
        )
          inside.add(u.team);
      if (inside.size > 1) rivals = [...inside];
    }
    const lit = owner != null ? (e.claim / VARKOR.coracaoTempo) * gems.length : 0,
      beat = Math.floor(t * 6) % 2;
    gems.forEach((m, j) => {
      if (alive || !g) m.color.copy(flame.color);
      else if (rivals) m.color.set(colors[rivals[(j + beat) % 2]]);
      else if (j < lit) m.color.set(colors[owner]);
      else m.color.set(0x5e3f24);
      const on = !alive && g && (rivals || j < lit);
      gemMeshes[j].scale.set(on ? 1.35 : 1, on ? 2.3 : 1.6, on ? 1.35 : 1);
    });
    heartMat.color.set(owner != null && !rivals ? colors[owner] : 0xffb324);
    heartMat.emissive.set(
      rivals
        ? Math.sin(t * 14) > 0
          ? 0xfff2d8
          : 0xff4f04
        : owner != null
          ? colors[owner]
          : 0xff4f04,
    );
    if (owner != null && !rivals) heartMat.emissive.multiplyScalar(0.42);
    heart.scale.setScalar(
      1 +
        (rivals
          ? 0.1 * Math.sin(t * 14)
          : owner != null
            ? 0.12 * Math.sin(t * (4 + e.claim))
            : 0),
    );
    const q = project(e, animate && alive ? 8.25 : 6);
    if (q.visible || project(e, 2).visible) {
      const ceiling = header.getBoundingClientRect().bottom + 22;
      q.z = Math.max(q.z, ceiling);
      q.x = T.MathUtils.clamp(q.x, 78, innerWidth - 78);
      // Não cobre o minimapa: desloca o rótulo para a direita dele.
      const mm = minimap?.getBoundingClientRect();
      if (mm?.width && q.z - 16 < mm.bottom && q.x - 78 < mm.right)
        q.x = Math.max(q.x, mm.right + 80);
      if (notice.textContent) {
        const area = notice.getBoundingClientRect();
        if (
          q.z - 16 < area.bottom &&
          q.z + 15 > area.top &&
          q.x + 71 > area.left &&
          q.x - 71 < area.right
        ) {
          if (area.right + 156 < innerWidth) q.x = area.right + 82;
          else q.z = area.bottom + 19;
        }
      }
      const text = !g
        ? "VARKOR  ·  " + Math.ceil(e.spawn - s.time) + " s"
        : alive
          ? (g.exposed > s.time
              ? "EXPOSTO"
              : g.wing
                ? "ASAS!"
                : g.angry
                  ? "FÚRIA"
                  : awakened(e)
                    ? "VARKOR II"
                    : "VARKOR") +
            "  ·  " +
            Math.ceil(g.hp) +
            " PV"
          : rivals
            ? "DISPUTA  ·  " + names[rivals[0]] + " × " + names[rivals[1]]
            : e.claim
              ? names[e.holder] +
                " toma · " +
                Math.ceil(VARKOR.coracaoTempo - e.claim) +
                " s"
              : "CORAÇÃO  ·  " + VARKOR.coracaoTempo + " s";
      ctx.save();
      const half = Math.max(69, ctx.measureText(text).width / 2 + 10);
      ctx.fillStyle = "#1f1011ef";
      ctx.beginPath();
      ctx.roundRect(q.x - half, q.z - 14, 2 * half, 26, 6);
      ctx.fill();
      if (rivals || owner != null) {
        ctx.strokeStyle = rivals ? (beat ? "#fff2d8" : "#ff7a4a") : colors[owner];
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = "#ffdd95";
      ctx.fillText(text, q.x, q.z + 2);
      ctx.fillStyle = alive
        ? "#ff6333"
        : owner != null
          ? colors[owner]
          : "#ffc053";
      ctx.fillRect(
        q.x - 64,
        q.z + 6,
        128 * (alive ? g.hp / dragonHP : g ? e.claim / 6 : 1),
        3,
      );
      ctx.restore();
    }
    const hero = !!s.teams[s.player]?.heroMode;
    if (alive && g.cast) burn(g, g.cast, t, hero);
    if (alive && g.blast && t - g.blast.at < 0.85) burn(g, g.blast, t, hero);
  }
  return { hit, draw };
}
