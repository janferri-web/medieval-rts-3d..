import * as T from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

const tau = 2 * Math.PI;
const sat = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => sat(x) ** 2 * (3 - 2 * sat(x));
const pulse = (x, width) => Math.sin(Math.PI * sat(x / width));
const mix = T.MathUtils.lerp;

// Cada malha e material é compartilhado, cada esqueleto é independente.
export async function loadHerd(loader) {
  const models = new Map();
  await Promise.all(
    ["bear", "boar", "golem"].map(async (type) => {
      const url = "./feras/" + type + ".glb";
      const scene = (await loader.loadAsync(globalThis.assetPath?.(url) ?? url))
        .scene;
      scene.traverse((obj) => {
        if (!obj.isSkinnedMesh) return;
        obj.castShadow = obj.receiveShadow = true;
        obj.frustumCulled = false;
        const mat = obj.material;
        mat.roughness = 0.88;
        if (type === "golem") {
          mat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <emissivemap_fragment>",
              `#include <emissivemap_fragment>
            float amber=smoothstep(.28,.58,diffuseColor.r-diffuseColor.b);
            totalEmissiveRadiance+=amber*vec3(1.08,.32,.025);`,
            );
          };
        }
      });
      models.set(type, scene);
    }),
  );
  return models;
}

// Cinemática das patas no plano sagital. O contato segue a velocidade do
// corpo e a altura da ilha sob cada pata. A fase aérea recolhe o joelho.
function foot(b, leg, phase, amount, stride, dy, reach) {
  const top = b[leg],
    knee = b[leg + "K"],
    paw = b[leg + "P"];
  const k = knee.position,
    p = paw.position;
  const first = Math.hypot(k.y, k.z),
    second = Math.hypot(p.y, p.z);
  const t = phase % 1,
    plant = 0.58,
    travel = (t - plant) / (1 - plant);
  const step = t < plant ? 0.5 - t / plant : ease(travel) - 0.5;
  const lift = t < plant ? 0 : Math.sin(Math.PI * travel) ** 2;
  const z = k.z + p.z + amount * step * stride - reach;
  const y = -(k.y + p.y + dy + amount * lift * 0.22);
  const d = Math.min(first + second - 0.001, Math.max(0.22, Math.hypot(z, y)));
  const a = Math.atan2(z, y),
    sign = leg[0] === "f" ? -1 : 1;
  const acos = (x) => Math.acos(Math.min(1, Math.max(-1, x)));
  const beta =
    a +
    sign * acos((first * first + d * d - second * second) / (2 * d * first));
  const gamma =
    a -
    sign * acos((second * second + d * d - first * first) / (2 * d * second));
  top.rotation.x = Math.atan2(k.z, -k.y) - beta;
  knee.rotation.x = Math.atan2(p.z, -p.y) - gamma - top.rotation.x;
  paw.rotation.x = -top.rotation.x - knee.rotation.x + 0.18 * lift * amount;
}

export class BeastRig {
  constructor(model, type) {
    this.type = type;
    this.root = clone(model);
    this.b = {};
    this.root.traverse((o) => {
      if (o.isBone) this.b[o.name] = o;
      if (o.isSkinnedMesh) this.mesh = o;
    });
    this.base = this.b.body.position.clone();
    this.phase = 0;
    this.blend = 0;
    this.turn = 0;
  }
  update(g, t, dt, speed, turn, w) {
    const b = this.b,
      root = this.root;
    const scale = root.scale.x;
    const stone = this.type === "golem",
      bear = this.type === "bear";
    const age = t - (g.bite ?? -10),
      hit = t - (g.hurt ?? -10);
    const death = g.hp <= 0 ? ease((t - g.since) / 0.89) : 0;
    const live = 1 - death;
    const recoil = pulse(hit, 0.36) * live;
    const prep =
      g.windup ??
      ({ swipe: 0.75, slam: 1, charge: 0.75, bite: 0.5 }[g.action] || 0.5);
    const anticipation =
      ease(age / (prep * 0.7)) * (1 - ease((age - prep * 0.7) / (prep * 0.3)));
    const blow =
      ease((age - prep * 0.72) / (prep * 0.28)) *
      (1 - ease((age - prep) / 0.48));
    const hand = g.side ?? 1;
    const follow = g.action === "swipe" ? pulse(age - prep, 0.42) * live : 0;
    const wind = live * anticipation,
      strike = blow * live;
    const dash =
      g.action === "charge"
        ? ease(age / 0.47) *
          (1 - ease((t - (g.attack ? t : (g.impact ?? g.bite + 1.3))) / 0.38))
        : 0;
    const stomp = stone ? pulse(age - prep, 0.22) * live : 0;
    const clock = t + g.id * 1.6;
    const resting = g.prey == null && speed < 0.2 ? 1 : 0;
    const stride = stone ? 1.12 : bear ? 1.38 : 1.25;
    this.blend = mix(this.blend, sat(speed / 1.5), 1 - Math.exp(-dt * 14));
    this.turn = mix(
      this.turn,
      T.MathUtils.clamp(turn, -3, 3),
      1 - Math.exp(-dt * 7),
    );
    this.phase =
      (this.phase + dt * Math.min(3.5, speed / (scale * stride))) % 1;
    const m = this.blend * live,
      step = this.phase * tau;
    const bob = -0.046 * Math.cos(step * 2) * m + Math.sin(clock * 2.3) * 0.018;
    const shift = stone
      ? 0.055 * wind - 0.54 * strike
      : bear
        ? 0.14 * wind - 0.012 * strike
        : -0.075 * wind + 0.04 * strike;
    const reach = (bear ? 0.19 : 0.28) * strike - 0.06 * wind - 0.105 * recoil;
    const yshift = bob + shift;
    b.body.position.set(
      0,
      mix(this.base.y + yshift, stone ? 0.27 : 0.39, death),
      reach,
    );
    b.body.rotation.set(
      stone ? 0.39 * strike + 0.035 * stomp : bear ? -0.14 * wind : 0,
      0.06 * m * Math.sin(step) +
        (bear ? hand * (0.12 * wind - 0.19 * strike - 0.15 * follow) : 0),
      1.46 * death +
        live *
          (0.045 * m * Math.sin(step) - this.turn * 0.026 * m + 0.11 * recoil),
    );
    b.neck.rotation.set(
      (stone
        ? -0.29 * wind + 0.63 * strike
        : bear
          ? -0.39 * wind + 0.19 * strike
          : 0.16 * wind - 0.12 * strike + 0.24 * dash) -
        0.14 * recoil,
      (bear ? hand * (0.18 * wind - 0.27 * strike) : 0) +
        0.055 * Math.sin(clock) * resting,
      0,
    );
    b.head.rotation.set(
      0.07 * m * Math.cos(step * 2) +
        0.065 * Math.sin(clock * 1.6) +
        (stone ? -0.19 * strike : 0.08 * wind) -
        0.18 * recoil,
      0.26 * Math.sin(clock * 0.8) * resting - 0.1 * this.turn * m,
      0.13 * recoil + 0.3 * death,
    );
    if (b.jaw)
      b.jaw.rotation.x = 0.04 + 0.41 * wind + 0.16 * strike + 0.15 * death;
    if (b.tail) b.tail.rotation.y = 0.42 * Math.sin(4 * clock);
    const pos = root.position,
      yaw = root.rotation.y,
      si = Math.sin(yaw),
      co = Math.cos(yaw);
    for (const [leg, offset] of [
      ["fL", 0],
      ["fR", 0.5],
      ["hL", 0.5],
      ["hR", 0],
    ]) {
      const front = leg[0] === "f",
        side = leg[1] === "L" ? -1 : 1;
      const x =
          (b[leg].position.x +
            b[leg + "K"].position.x +
            b[leg + "P"].position.x) *
          scale,
        z =
          (b[leg].position.z +
            b[leg + "K"].position.z +
            b[leg + "P"].position.z) *
          scale;
      const terrain =
        (w.h(pos.x + x * co + si * z, pos.z + z * co - si * x) - pos.y) / scale;
      const top = b[leg],
        mid = b[leg + "K"],
        paw = b[leg + "P"];
      top.rotation.set(0, 0, 0);
      mid.rotation.set(0, 0, 0);
      paw.rotation.set(0, 0, 0);
      if (front && stone) {
        top.rotation.x =
          0.26 * side * m * Math.sin(step) - 1.95 * wind - 0.94 * strike;
        top.rotation.z = side * (-0.36 + 0.16 * wind - 0.21 * strike);
        mid.rotation.x = -0.23 - 0.29 * wind + 0.17 * strike;
        paw.rotation.x = 0.26 * wind;
      } else {
        foot(
          b,
          leg,
          this.phase + offset,
          m,
          stride * 0.58,
          terrain - yshift,
          reach,
        );
        if (bear && front) {
          const leading = side === hand;
          const k = sat(wind + strike);
          top.rotation.x = mix(
            top.rotation.x,
            leading ? -1.15 - 0.29 * wind : -0.6 - 0.05 * wind,
            k,
          );
          top.rotation.z =
            side *
            (leading
              ? 0.44 * wind - 0.27 * strike - 0.28 * follow
              : 0.1 * wind);
          mid.rotation.x = mix(
            mid.rotation.x,
            leading ? -0.22 + 0.47 * strike : 0.26,
            k,
          );
          paw.rotation.x += 0.34 * k;
        }
      }
      top.rotation.x = mix(top.rotation.x, front ? -0.64 : 0.62, death);
      mid.rotation.x = mix(mid.rotation.x, 0.35, death);
    }
  }
}
