import * as T from "three";

const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const pulse = (t, a, b, c) => smooth(a, b, t) * (1 - smooth(b, c, t));

// Varkor do Meshy. Espaço local do GLB em metros, +Z no focinho, origem nas patas.
// A malha original permanece intacta em disco. Cada articulação recebe pesos
// apenas na carga, usando as coordenadas da pose de repouso.
export function rigVarkor(source) {
  const geo = source.geometry.clone().applyMatrix4(source.matrixWorld);
  const body = new T.SkinnedMesh(geo, source.material);
  body.name = "Varkor";
  body.frustumCulled = false;
  body.receiveShadow = true;
  body.castShadow = true;
  const bones = [],
    bind = [];
  function add(name, x, y, z, parent) {
    const b = new T.Bone();
    b.name = name;
    const origin = new T.Vector3(x, y, z);
    b.position.copy(origin);
    if (parent) b.position.sub(bind[parent.index]);
    (parent || body).add(b);
    b.index = bones.push(b) - 1;
    bind.push(origin);
    return b;
  }
  const root = add("Patas", 0, 0, 0);
  const torso = add("Peito", 0, 2.25, 0, root);
  const neck = add("Pescoço", 0, 3.05, 1.35, torso);
  const head = add("Cabeça", 0, 4.95, 2.1, neck);
  const jaw = add("Mandíbula", 0, 4.94, 2.58, head);
  const mouth = add("Sopro", 0, 4.96, 3.55, head);
  const tail = add("Cauda", 0, 2.38, -1.8, torso);
  const tip = add("Ponta", 0, 1, -4.45, tail);
  const wings = [-1, 1].map((sign) => {
    const arm = add("Asa" + sign, 0.76 * sign, 3.53, 0.52, torso);
    return {
      sign,
      arm,
      fan: add("Membrana" + sign, 2.9 * sign, 5.65, 0.74, arm),
    };
  });
  const p = geo.attributes.position,
    indices = new Uint16Array(p.count * 4),
    weights = new Float32Array(p.count * 4);
  const bar = (i, b, w) => {
    indices[i] = b.index;
    weights[i] = w;
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.abs(x),
      j = i * 4;
    const upper = smooth(0.4, 2.7, y);
    if (z < -2.1 && y < 3.25) {
      const influence = smooth(2.15, 3.05, -z);
      const bend = smooth(3.6, 5.4, -z);
      bar(j, root, (1 - influence) * (1 - upper));
      bar(j + 1, torso, (1 - influence) * upper);
      bar(j + 2, tail, influence * (1 - bend));
      bar(j + 3, tip, influence * bend);
    } else if (a > 0.78 && y > 2.95) {
      const { arm, fan } = wings[x < 0 ? 0 : 1];
      const lift = smooth(0.8, 1.68, a) * smooth(2.96, 3.65, y);
      const joint = smooth(2.42, 3.55, a);
      bar(j, torso, 1 - lift);
      bar(j + 1, arm, lift * (1 - joint));
      bar(j + 2, fan, lift * joint);
    } else {
      const turn = smooth(2.94, 4.18, y) * smooth(0, 1.16, z);
      const tilt = smooth(4.18, 4.84, y);
      const hinge = smooth(2.44, 2.94, z) * (1 - smooth(4.89, 5.015, y));
      bar(j, root, 1 - upper);
      bar(j + 1, torso, upper - turn);
      bar(j + 2, neck, turn * (1 - tilt));
      bar(j + 3, head, turn * tilt);
      if (hinge > 0 && turn > 0) {
        bar(j, jaw, turn * tilt * hinge);
        bar(j + 3, head, turn * tilt * (1 - hinge));
      }
    }
  }
  geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
  geo.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  body.bind(new T.Skeleton(bones));
  const material = body.material;
  material.emissive.set(0xff4a0e);
  material.emissiveIntensity = 0;
  const rest = torso.position.y;
  function pose(g, t) {
    const dead = g.hp <= 0;
    const fall = dead ? smooth(0, 0.95, t - g.since) : 0;
    const now = dead ? g.since : t;
    const bite = now - g.bite;
    const recoil = Number.isFinite(bite) ? pulse(bite, 0, 0.18, 0.36) : 0;
    const snap = Number.isFinite(bite) ? pulse(bite, 0.18, 0.5, 0.94) : 0;
    const shot = g.cast || g.blast;
    const fire = shot ? now - shot.at : -5;
    const charge = pulse(fire, -2, -0.52, -0.19);
    const spit = pulse(fire, -0.54, -0.06, 0.7);
    const roar = g.roar == null ? 0 : pulse(now - g.roar, 0, 0.36, 1.03);
    const hurt = g.hurt == null ? 0 : pulse(now - g.hurt, 0, 0.08, 0.23);
    const breath = Math.sin(now * 2.35);
    torso.position.y =
      rest + 0.059 * breath + 0.14 * charge - 0.17 * snap - 1.7 * fall;
    torso.rotation.x = 0.036 * breath - 0.06 * charge + 0.13 * snap;
    torso.rotation.z = 0.34 * fall;
    neck.rotation.x =
      0.047 * Math.cos(now * 2.35) -
      0.19 * recoil +
      0.65 * snap -
      0.31 * charge +
      0.35 * spit -
      0.24 * roar +
      0.72 * fall;
    neck.rotation.y =
      0.038 * Math.sin(now * 1.65) * (1 - spit) * (1 - snap) + 0.42 * fall;
    head.rotation.x =
      0.08 +
      0.16 * snap +
      0.1 * charge +
      0.2 * spit -
      0.22 * roar -
      0.15 * fall;
    jaw.rotation.x =
      0.04 +
      0.03 * breath +
      0.29 * charge +
      0.33 * spit +
      0.3 * roar +
      0.26 * recoil +
      0.17 * fall;
    for (const { sign, arm, fan } of wings) {
      const flap =
        0.081 * Math.sin(now * 2.35 + 0.36) -
        0.08 * snap +
        0.24 * charge +
        0.2 * roar;
      arm.rotation.z = sign * (flap * (1 - fall) - 0.2 * fall);
      arm.rotation.y = sign * (0.11 * snap + 0.24 * fall);
      fan.rotation.z =
        sign * (0.09 * Math.sin(now * 2.35 - 0.55) - 0.22 * spit - 0.15 * fall);
    }
    tail.rotation.y = 0.16 * Math.sin(now * 1.78) * (1 - fall);
    tip.rotation.y = 0.22 * Math.sin(now * 1.78 - 1.3) * (1 - fall);
    tail.rotation.x = 0.4 * fall + 0.035 * Math.sin(now * 1.6);
    material.emissiveIntensity =
      (g.angry ? 0.085 : 0) + charge * 0.17 + hurt * 0.25 + fall * 0.22;
    body.position.y = -7 * smooth(1.08, 1.96, t - (g.since ?? t));
  }
  return { body, mouth, pose };
}

// O jato acompanha a boca articulada até o ponto fixado pelo aviso do sopro.
export function fireStream(scene) {
  const n = 164,
    center = new T.Vector3(),
    end = new T.Vector3();
  const positions = new Float32Array(n * 3),
    data = new Float32Array(n * 3);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setAttribute("heat", new T.BufferAttribute(data, 3));
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { height: { value: 1 } },
    vertexShader: `attribute vec3 heat;
 uniform float height;
 varying vec2 vHeat;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*p;
 gl_PointSize=clamp(heat.x*height*projectionMatrix[1][1]/max(1.,-p.z),1.,120.);
 vHeat=heat.yz;}`,
    fragmentShader: `varying vec2 vHeat;
 void main(){float d=length(gl_PointCoord-.5)*2.;
 float opacity=pow(max(0.,1.-d),1.7)*vHeat.y;
 vec3 flame=mix(vec3(1.,.14,.012),vec3(1.,.88,.29),vHeat.x);
 gl_FragColor=vec4(flame,opacity);}`,
  });
  const cloud = new T.Points(geometry, material);
  cloud.renderOrder = 10;
  cloud.frustumCulled = false;
  cloud.visible = false;
  scene.add(cloud);
  return (mouth, g, t, w) => {
    cloud.visible = false;
    if (!mouth || !g || g.hp <= 0) return;
    const shot = g.cast || g.blast;
    if (!shot || t - shot.at > 0.88) return;
    const age = t - shot.at;
    const grow = smooth(-0.44, 0, age);
    const strength = smooth(-1.65, -0.37, age) * (1 - smooth(0.33, 0.88, age));
    if (!strength) return;
    cloud.visible = true;
    material.uniforms.height.value =
      innerHeight * Math.min(1.6, devicePixelRatio);
    mouth.getWorldPosition(center);
    end.set(shot.x, w.h(shot.x, shot.z) + 0.25, shot.z);
    for (let i = 0; i < n; i++) {
      const frac = (i * 0.61803399 + t * 1.89) % 1,
        impact = i >= 104;
      const k = impact ? grow : frac * grow;
      const phase = i * 2.39996 + 5 * t;
      let width = (0.09 + k * 0.83) * (0.16 + (i % 11) / 11),
        up = 0;
      if (impact) {
        width = shot.r * Math.sqrt(frac) * smooth(-0.05, 0.41, age);
        up = frac * 4 * smooth(-0.03, 0.71, age);
      }
      const j = i * 3;
      positions[j] =
        T.MathUtils.lerp(center.x, end.x, k) + Math.sin(phase) * width;
      positions[j + 1] =
        T.MathUtils.lerp(center.y, end.y, k) +
        up +
        Math.cos(i * 3.4 + t * 6) * width * 0.42;
      positions[j + 2] =
        T.MathUtils.lerp(center.z, end.z, k) + Math.cos(phase) * width;
      data[j] = 0.29 + 0.55 * k + (i % 3) * 0.06;
      data[j + 1] = (1 - frac) * 0.55;
      data[j + 2] =
        strength *
        (impact
          ? smooth(-0.05, 0.1, age)
          : (0.075 + 0.55 * grow) * (1 - smooth(0.08, 0.48, age)));
    }
    geometry.attributes.position.needsUpdate =
      geometry.attributes.heat.needsUpdate = true;
  };
}
