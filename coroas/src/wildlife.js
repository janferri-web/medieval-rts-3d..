import { relics } from "./relics.js";
import * as T from "three";
import { SheepRenderer } from "./animals/SheepRenderer";
import { Wolf3D, loadWolfModel } from "./animals/WolfModel";
import { encounters, colors } from "./game";
const glyphs = [
  "M-6 -12H6M-4 -12V-4Q-16 7 -6 11H6Q16 7 4 -4V-12M-8 3H8",
  "M-9 -12H9M-9 12H9M-7 -12C-7 0 7 0 7 12H-7C-7 0 7 0 7 -12Z",
  "M-11 7L5 -10L11 -2L-8 11ZM-1 -3L4 2M-5 1L0 6M4 -12L13 -2",
  "M0 -12L11 -6V6L0 12L-11 6V-6ZM0 -6L5 0L0 6L-5 0Z",
  "M-11 0A11 11 0 1 0 11 0A11 11 0 1 0 -11 0M6 -9L3 3L-6 9L-3 -3Z",
  "M-12 -8Q-4 5 9 -8L12 6Q-4 13 -12 -8ZM5 -4L8 7",
].map((d) => new Path2D(d));
export async function wildlife(w, scene, camera, project, ctx, vision, gl) {
  await loadWolfModel("lobo", 3);
  const sheep = new SheepRenderer(),
    wolves = new Map();
  scene.add(sheep.group);
  const herd = w.sites
    .filter((b) => b.type === "lavoura")
    .flatMap((b) =>
      b.slots
        .filter((p, i) => i >= 4 && i % 4 === 0)
        .slice(0, 5)
        .map((p, i) => ({
          ...p,
          y: w.h(p.x, p.z),
          scale: 1.34,
          yaw: i * 3.6,
          pitch: 0,
          roll: 0,
          clipA: "graze",
          clipB: "look",
          timeA: i,
          timeB: i,
          mixB: 0,
          wool: 1,
          tint: new T.Color(0xfff4dc),
          darkFace: i % 2,
        })),
    );
  const updateRelics = relics(scene, w);
  const extras = new Map();
  for (const [path, url] of Object.entries(
    import.meta.glob(["./encounters/*.glb", "!./encounters/varkor.glb"], {
      eager: true,
      query: "?url&inline",
      import: "default",
    }),
  )) {
    const key = path.split("/").pop().split(".")[0];
    try {
      const model = (await gl.loadAsync(url)).scene;
      const box = new T.Box3().setFromObject(model),
        g = new T.Group();
      model.position.sub(box.getCenter(new T.Vector3()));
      model.position.y += (box.max.y - box.min.y) / 2;
      g.add(model);
      g.scale.setScalar(
        (encounters.some((e) => e[3] === key) ? 3.4 : 1.3) /
          Math.max(...box.getSize(new T.Vector3()).toArray()),
      );
      scene.add(g);
      g.visible = false;
      extras.set(key, g);
    } catch (err) {
      console.warn("Modelo indisponível", key, err);
    }
  }
  let session;
  return (s, dt, t, intro) => {
    if (session !== s) {
      for (const wolf of wolves.values()) {
        scene.remove(wolf.root);
        wolf.mesh.skeleton.dispose();
      }
      wolves.clear();
      session = s;
    }
    for (const [i, h] of herd.entries()) {
      h.timeA += dt;
      h.timeB += dt;
      h.mixB = 0.5 + 0.5 * Math.sin(h.timeA * 0.67 + i);
    }
    sheep.update(
      herd.filter(
        (h) =>
          (intro || vision.visible(h)) &&
          !s.units.some(
            (u) => Math.abs(u.x - h.x) < 1.2 && Math.abs(u.z - h.z) < 1.2,
          ),
      ),
      camera,
    );
    updateRelics(s, t, intro, vision);
    for (const o of extras.values()) o.visible = false;
    for (const e of s.events || []) {
      if (e.index === 6) continue;
      const g = e.guard,
        p = project(e, 4.2);
      let wolf = wolves.get(e.index);
      if (wolf && wolf.guard !== g) {
        scene.remove(wolf.root);
        wolf.mesh.skeleton.dispose();
        wolves.delete(e.index);
        wolf = null;
      }
      if (wolf) wolf.root.visible = false;
      if (intro || e.owner >= 0 || !p.visible || !vision.visible(e)) continue;
      const [name, relic, , animal, item] = encounters[e.index];
      for (const key of [animal, item]) {
        const o = extras.get(key);
        if (o) {
          o.visible = true;
          o.position.set(
            e.x + (key === item ? 2 : -2),
            w.h(e.x, e.z) + 0.12,
            e.z,
          );
        }
      }
      if (g && (g.hp > 0 || t - g.since < 2)) {
        if (!wolf) {
          wolf = new Wolf3D(0);
          wolf.guard = g;
          wolf.root.scale.multiplyScalar(1.17);
          scene.add(wolf.root);
          wolves.set(e.index, wolf);
        }
        wolf.root.visible = true;
        wolf.root.position.set(g.x, w.h(g.x, g.z), g.z);
        wolf.root.rotation.y = g.angle;
        if (g.hp <= 0 && !wolf.dead) wolf.die();
        if (g.bite !== wolf.last) {
          wolf.bite();
          wolf.last = g.bite;
        }
        if (g.hurt !== wolf.hurt) {
          wolf.react();
          wolf.hurt = g.hurt;
        }
        wolf.pose = t - g.bite < 3 ? "growl" : "alert";
        wolf.setLod(wolf.root.position.distanceTo(camera.position));
        wolf.update(dt, 0, 0, w.h);
      }
      ctx.save();
      ctx.translate(p.x, p.z);
      ctx.fillStyle = "#0b1c24ed";
      ctx.strokeStyle = "#f5cc73";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-85, -23, 170, 46, 10);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(-64, 0);
      ctx.stroke(glyphs[e.index]);
      ctx.restore();
      ctx.fillStyle = "#ffe7ba";
      ctx.fillText(name, 14, -3);
      ctx.fillStyle = g?.hp > 0 ? "#ffac85" : "#92e5c2";
      ctx.font = "11px system-ui";
      ctx.fillText(
        g?.hp > 0
          ? ["Proteção", "Velocidade", "Dano"][e.index - 3] +
              " · " +
              Math.ceil(g.hp) +
              " PV"
          : e.claim
            ? "Coleta · " + Math.floor((e.claim * 100) / 6) + "%"
            : relic,
        14,
        13,
      );
      ctx.restore();
    }
  };
}
