// Lâmina — o mapa: pátio de uma fortaleza em ruínas ao entardecer.
// Chão de terra batida com grama nas bordas, muralha baixa com quatro portões, colunas (algumas
// quebradas), poço, caixotes, tochas, árvores de outono e pinheiros fora dos muros, montanhas no
// horizonte. Os obstáculos com colisão vêm de `arenaLayout()` (sim.js).
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadEmbeddedGltf } from "../units/EmbeddedGltf";

const BASE = import.meta.env.BASE_URL;
const asset = (p) => window.assetPath?.(p) ?? p;

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export async function buildArena(scene, layout, { anisotropy = 4, quality = 1 } = {}) {
  const tl = new T.TextureLoader();
  const tex = async (name, srgb = true, rep = 1) => {
    const t = await tl.loadAsync(asset(`${BASE}textures/${name}.webp`));
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = anisotropy;
    t.repeat.set(rep, rep);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const [grass, path, rock, stone, wood, woodN, bark] = await Promise.all([
    tex("terrain_grass_albedo"),
    tex("terrain_path_albedo"),
    tex("terrain_rock_albedo"),
    tex("castle_stone_albedo"),
    tex("castle_wood_albedo"),
    tex("castle_wood_normal", false),
    tex("bark_albedo"),
  ]);
  const rnd = seeded(97);
  const group = new T.Group();
  scene.add(group);
  const torches = [];

  // ------------------------------------------------------------------ céu e luz
  const sky = new T.Mesh(
    new T.SphereGeometry(400, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { sun: { value: new T.Vector3(-0.55, 0.16, -0.82).normalize() } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vD; uniform vec3 sun;
        void main(){
          float h = clamp(vD.y, -0.2, 1.);
          vec3 top = vec3(.10,.12,.22), mid = vec3(.55,.30,.28), low = vec3(1.,.55,.28);
          vec3 c = mix(low, mid, smoothstep(0., .18, h));
          c = mix(c, top, smoothstep(.12, .65, h));
          float s = max(dot(vD, sun), 0.);
          c += vec3(1.,.62,.3) * pow(s, 24.) * .9 + vec3(1.,.85,.6) * pow(s, 900.) * 4.;
          // nuvens em faixas
          float band = sin(vD.x*9.+vD.z*3.)*.5+.5;
          c = mix(c, c*vec3(.72,.55,.6), smoothstep(.05,.25,h)*(1.-smoothstep(.25,.5,h))*band*.45);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  group.add(sky);
  scene.fog = new T.Fog(0x8a5a52, 26, 120);
  scene.background = new T.Color(0x6b4a4e);

  const hemi = new T.HemisphereLight(0x9fb4e0, 0x4a3226, 0.85);
  group.add(hemi);
  const sun = new T.DirectionalLight(0xffb27a, 2.6);
  sun.position.set(-22, 14, -32);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality > 0 ? 2048 : 1024, quality > 0 ? 2048 : 1024);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -24;
  sc.right = sc.top = 24;
  sc.near = 1;
  sc.far = 90;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  group.add(sun, sun.target);
  const fill = new T.DirectionalLight(0x6f86c8, 0.45);
  fill.position.set(20, 10, 18);
  group.add(fill);

  // ------------------------------------------------------------------ chão
  path.repeat.set(1, 1);
  const groundMat = new T.MeshStandardMaterial({ map: path, roughness: 0.95, metalness: 0 });
  groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.tGrass = { value: grass };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform sampler2D tGrass;\nfloat hn(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}\nfloat vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hn(i),hn(i+vec2(1,0)),f.x),mix(hn(i+vec2(0,1)),hn(i+vec2(1,1)),f.x),f.y);}")
      .replace(
        "#include <map_fragment>",
        `vec2 guv = vW.xz/5.5;
        vec3 dirt = texture2D(map, vW.xz/4.2).rgb;
        vec3 gr = texture2D(tGrass, guv).rgb;
        float r = length(vW.xz);
        float n = vn(vW.xz*.35)*.6 + vn(vW.xz*1.3)*.4;
        float g = smoothstep(13.5, 18.5, r + (n-.5)*6.);
        // tufos de grama dentro do pátio e terra mais escura no centro (pisoteada)
        g = max(g, smoothstep(.78,.9,n)*.7*smoothstep(4.,9.,r));
        vec3 col = mix(dirt*vec3(.95,.86,.78), gr*vec3(.8,.85,.6), g);
        col *= .82 + .3*vn(vW.xz*.6);
        diffuseColor.rgb *= col;`,
      );
  };
  const ground = new T.Mesh(new T.CircleGeometry(90, 72).rotateX(-Math.PI / 2), groundMat);
  ground.receiveShadow = true;
  group.add(ground);

  // ------------------------------------------------------------------ muralha com portões
  const stoneMat = new T.MeshStandardMaterial({ map: stone, roughness: 0.9, color: 0xc9b9a8 });
  const stoneMatDark = new T.MeshStandardMaterial({ map: stone, roughness: 0.95, color: 0x8f8278 });
  const woodMat = new T.MeshStandardMaterial({ map: wood, normalMap: woodN, roughness: 0.85, color: 0xb59a80 });
  const R = layout.radius + 1.15;
  const gateA = layout.gates.map((g) => Math.atan2(g.x, g.z));
  const segs = 48;
  for (let i = 0; i < segs; i++) {
    const a = ((i + 0.5) / segs) * Math.PI * 2;
    const nearGate = gateA.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < 0.09);
    if (nearGate) continue;
    const ruin = rnd();
    const h = ruin < 0.18 ? 0.8 + rnd() * 0.7 : 2.2 + rnd() * 0.9;
    const w = ((Math.PI * 2 * R) / segs) * 1.02;
    const m = new T.Mesh(new T.BoxGeometry(w, h, 1.1), i % 3 ? stoneMat : stoneMatDark);
    m.position.set(Math.sin(a) * R, h / 2, Math.cos(a) * R);
    m.rotation.y = a;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    // ameias
    if (h > 2 && rnd() < 0.7) {
      const c = new T.Mesh(new T.BoxGeometry(w * 0.45, 0.5, 1.12), stoneMat);
      c.position.set(Math.sin(a) * R, h + 0.25, Math.cos(a) * R);
      c.rotation.y = a;
      c.castShadow = true;
      group.add(c);
    }
    // entulho no chão das partes ruídas
    if (ruin < 0.18)
      for (let k = 0; k < 4; k++) {
        const s = 0.25 + rnd() * 0.4;
        const b = new T.Mesh(new T.DodecahedronGeometry(s, 0), stoneMatDark);
        const rr = R - 0.9 - rnd() * 1.2;
        const aa = a + (rnd() - 0.5) * 0.1;
        b.position.set(Math.sin(aa) * rr, s * 0.5, Math.cos(aa) * rr);
        b.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        b.castShadow = b.receiveShadow = true;
        group.add(b);
      }
  }
  // portões: dois postes de pedra, viga de madeira e estandarte vermelho
  const bannerMat = new T.MeshStandardMaterial({ color: 0x8e1b1b, roughness: 0.8, side: T.DoubleSide });
  for (const ga of gateA) {
    const g = new T.Group();
    g.position.set(Math.sin(ga) * R, 0, Math.cos(ga) * R);
    g.rotation.y = ga;
    for (const s of [-1, 1]) {
      const post = new T.Mesh(new T.BoxGeometry(1.0, 4.2, 1.3), stoneMat);
      post.position.set(s * 2.0, 2.1, 0);
      post.castShadow = true;
      g.add(post);
      const torch = makeTorch(woodMat);
      torch.position.set(s * 2.0, 3.0, -0.75);
      g.add(torch);
      torches.push(torch);
    }
    const beam = new T.Mesh(new T.BoxGeometry(5.2, 0.45, 0.6), woodMat);
    beam.position.set(0, 4.15, 0);
    beam.castShadow = true;
    g.add(beam);
    const banner = new T.Mesh(new T.PlaneGeometry(1.3, 2.2, 1, 6), bannerMat);
    banner.position.set(0, 2.85, -0.32);
    g.add(banner);
    group.add(g);
  }

  // ------------------------------------------------------------------ obstáculos
  for (const o of layout.obstacles) {
    if (o.kind === "pillar" || o.kind === "broken") {
      const h = o.kind === "broken" ? 1.4 + rnd() * 0.8 : 5.2;
      const p = new T.Group();
      const shaft = new T.Mesh(new T.CylinderGeometry(o.r * 0.78, o.r * 0.85, h, 12), stoneMat);
      shaft.position.y = h / 2;
      const base = new T.Mesh(new T.BoxGeometry(o.r * 2.1, 0.45, o.r * 2.1), stoneMatDark);
      base.position.y = 0.22;
      p.add(shaft, base);
      if (o.kind === "pillar") {
        const cap = new T.Mesh(new T.BoxGeometry(o.r * 2.2, 0.5, o.r * 2.2), stoneMatDark);
        cap.position.y = h + 0.2;
        p.add(cap);
      } else {
        // entulho junto à base (dentro do raio de colisão)
        for (let k = 0; k < 5; k++) {
          const sz = 0.18 + rnd() * 0.22;
          const st = new T.Mesh(new T.DodecahedronGeometry(sz, 0), stoneMatDark);
          const a = rnd() * Math.PI * 2, rr = o.r * (0.7 + rnd() * 0.35);
          st.position.set(Math.sin(a) * rr, sz * 0.6, Math.cos(a) * rr);
          st.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
          p.add(st);
        }
      }
      p.traverse((m) => (m.castShadow = m.receiveShadow = true));
      p.position.set(o.x, 0, o.z);
      group.add(p);
    } else if (o.kind === "well") {
      const w = new T.Group();
      const ring = new T.Mesh(new T.CylinderGeometry(o.r, o.r * 1.05, 0.95, 20, 1, true), stoneMat);
      ring.position.y = 0.47;
      const rim = new T.Mesh(new T.TorusGeometry(o.r, 0.14, 6, 20).rotateX(Math.PI / 2), stoneMatDark);
      rim.position.y = 0.95;
      const water = new T.Mesh(new T.CircleGeometry(o.r * 0.95, 20).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x0b1416, roughness: 0.1, metalness: 0.3 }));
      water.position.y = 0.5;
      w.add(ring, rim, water);
      for (const s of [-1, 1]) {
        const post = new T.Mesh(new T.BoxGeometry(0.16, 2.3, 0.16), woodMat);
        post.position.set(s * o.r * 0.95, 1.15, 0);
        w.add(post);
      }
      const roof = new T.Mesh(new T.CylinderGeometry(0.01, o.r * 1.5, 0.9, 4, 1).rotateY(Math.PI / 4), woodMat);
      roof.position.y = 2.6;
      roof.scale.z = 0.7;
      w.add(roof);
      w.traverse((m) => (m.castShadow = m.receiveShadow = true));
      w.position.set(o.x, 0, o.z);
      group.add(w);
    } else if (o.kind === "crates") {
      // pilha com o topo plano na altura `h` (dá para subir)
      const sz = o.h;
      for (const [dx, dz, ry] of [[-0.42, -0.1, 0.12], [0.44, 0.12, -0.08]]) {
        const c = new T.Mesh(new T.BoxGeometry(sz * 0.92, sz, sz * 0.92), woodMat);
        c.position.set(o.x + dx, sz / 2, o.z + dz);
        c.rotation.y = ry;
        c.castShadow = c.receiveShadow = true;
        group.add(c);
      }
      const sm = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), woodMat);
      sm.position.set(o.x + 0.1, o.h + 0.25, o.z - 0.05);
      sm.rotation.y = 0.5;
      sm.castShadow = sm.receiveShadow = true;
      group.add(sm);
    } else if (o.kind === "rock") {
      const r = new T.Mesh(new T.DodecahedronGeometry(o.r * 1.1, 1), new T.MeshStandardMaterial({ map: rock, roughness: 0.95, color: 0x9a8d85 }));
      r.scale.y = 0.7;
      r.position.set(o.x, o.h - o.r * 1.1 * 0.7 + 0.04, o.z);
      r.castShadow = r.receiveShadow = true;
      group.add(r);
    } else if (o.kind === "dais") {
      // estrado de pedra octogonal (sobe-se com a mão na borda)
      const d = new T.Group();
      const body = new T.Mesh(new T.CylinderGeometry(o.r, o.r * 1.06, o.h - 0.12, 8), stoneMatDark);
      body.position.y = (o.h - 0.12) / 2;
      const cap = new T.Mesh(new T.CylinderGeometry(o.r + 0.08, o.r + 0.08, 0.12, 8), stoneMat);
      cap.position.y = o.h - 0.06;
      d.add(body, cap);
      // blocos soltos e um pedestal com estandarte rasgado em cima
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4, rr = o.r + 0.25;
        const st = new T.Mesh(new T.BoxGeometry(0.45 + rnd() * 0.3, 0.3, 0.35), stoneMatDark);
        st.position.set(Math.sin(a) * rr, 0.15, Math.cos(a) * rr);
        st.rotation.y = a + rnd();
        d.add(st);
      }
      const pole = new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 3.2, 6), woodMat);
      pole.position.set(-o.r * 0.55, o.h + 1.6, -o.r * 0.45);
      pole.rotation.z = 0.08;
      const flag = new T.Mesh(new T.PlaneGeometry(0.9, 1.5, 1, 4), new T.MeshStandardMaterial({ color: 0x6a1010, side: T.DoubleSide, roughness: 0.9 }));
      flag.position.set(-o.r * 0.55 + 0.47, o.h + 2.35, -o.r * 0.45);
      d.add(pole, flag);
      d.traverse((m) => (m.castShadow = m.receiveShadow = true));
      d.position.set(o.x, 0, o.z);
      group.add(d);
    }
  }
  // tochas dentro do pátio (perto das colunas)
  for (let i = 0; i < 6; i += 2) {
    const o = layout.obstacles[i];
    const t = makeTorch(woodMat, true);
    t.position.set(o.x * 1.12, 0, o.z * 1.12);
    group.add(t);
    torches.push(t);
  }
  // luzes: poucas (o celular paga cada uma por pixel)
  const lights = [];
  const nLights = quality > 0 ? 4 : 2;
  for (let i = 0; i < nLights; i++) {
    const l = new T.PointLight(0xff8a3c, 18, 14, 1.6);
    lights.push(l);
    group.add(l);
  }
  const lightAnchors = torches.filter((t) => t.userData.stand).concat(torches.filter((t) => !t.userData.stand)).slice(0, nLights);
  lightAnchors.forEach((t, i) => {
    t.updateWorldMatrix(true, false);
    t.userData.flame.getWorldPosition(lights[i].position);
    lights[i].position.y += 0.2;
  });

  // ------------------------------------------------------------------ fora dos muros
  const leafCols = [0xb8361e, 0xd2581e, 0x9c2a22, 0xe08a2a];
  const trunkMat = new T.MeshStandardMaterial({ map: bark, color: 0x6b5446, roughness: 0.95 });
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 22 + rnd() * 14;
    const tr = new T.Group();
    const h = 3 + rnd() * 2.5;
    const trunk = new T.Mesh(new T.CylinderGeometry(0.18, 0.35, h, 7), trunkMat);
    trunk.position.y = h / 2;
    trunk.rotation.z = (rnd() - 0.5) * 0.25;
    tr.add(trunk);
    const leafMat = new T.MeshStandardMaterial({ color: leafCols[i % leafCols.length], roughness: 0.9, flatShading: true });
    for (let k = 0; k < 6; k++) {
      const s = 1.2 + rnd() * 1.1;
      const f = new T.Mesh(new T.IcosahedronGeometry(s, 0), leafMat);
      f.position.set((rnd() - 0.5) * 2.6, h + (rnd() - 0.2) * 1.6, (rnd() - 0.5) * 2.6);
      f.scale.y = 0.75;
      tr.add(f);
    }
    tr.traverse((m) => (m.castShadow = true));
    tr.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    tr.scale.setScalar(1 + rnd() * 0.5);
    group.add(tr);
  }
  try {
    const gl = new GLTFLoader();
    // glTF com o binário embutido (serve em qualquer hospedeiro, inclusive artefatos, sem URLs data:)
    const pine = (await loadEmbeddedGltf(gl, `${BASE}05_Mundo/pinheiro.gltf.json`)).scene;
    // normaliza: base no chão, centro no eixo, 1 m de altura
    const box = new T.Box3().setFromObject(pine);
    const size = box.getSize(new T.Vector3());
    const unit = new T.Group();
    pine.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    unit.add(pine);
    unit.scale.setScalar(1 / size.y);
    for (let i = 0; i < 34; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 24 + rnd() * 42;
      const h = 8 + rnd() * 9;
      const p = new T.Group();
      p.add(unit.clone());
      p.scale.setScalar(h);
      p.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      p.rotation.y = rnd() * 6;
      p.traverse((m) => {
        if (m.isMesh) m.castShadow = r < 34;
      });
      group.add(p);
    }
  } catch (e) {
    console.warn("pinheiros indisponíveis", e);
  }
  // montanhas no horizonte
  const mountMats = [0x3e2a38, 0x4a3240, 0x33232f].map((c) => new T.MeshBasicMaterial({ color: c, fog: false }));
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd() * 0.15;
    const h = 14 + rnd() * 20;
    const d = 160 + rnd() * 40;
    const m = new T.Mesh(new T.ConeGeometry(28 + rnd() * 26, h, 5), mountMats[i % 3]);
    m.position.set(Math.sin(a) * d, h / 2 - 2, Math.cos(a) * d);
    m.rotation.y = rnd() * 3;
    group.add(m);
  }

  // folhas e brasas no ar
  const motes = makeMotes(quality > 0 ? 140 : 70, rnd);
  group.add(motes.points);

  return {
    group,
    sun,
    update(t, focus) {
      // a sombra acompanha o jogador
      sun.position.set(focus.x - 22, 14, focus.z - 32);
      sun.target.position.set(focus.x, 0, focus.z);
      for (const tc of torches) {
        const f = tc.userData.flame;
        const k = 0.85 + 0.15 * Math.sin(t * 17 + tc.id) * Math.sin(t * 7.3 + tc.id * 2);
        f.scale.set(k, 0.9 + 0.25 * Math.sin(t * 11 + tc.id), k);
      }
      lights.forEach((l, i) => (l.intensity = 16 + 4 * Math.sin(t * 13 + i * 2) * Math.sin(t * 5.1 + i)));
      motes.update(t);
    },
  };
}

function makeTorch(woodMat, stand = false) {
  const g = new T.Group();
  g.userData.stand = stand;
  if (stand) {
    const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 2.1, 6), woodMat);
    pole.position.y = 1.05;
    pole.castShadow = true;
    g.add(pole);
  }
  const bowl = new T.Mesh(new T.CylinderGeometry(0.18, 0.1, 0.22, 8), new T.MeshStandardMaterial({ color: 0x2a2420, metalness: 0.6, roughness: 0.5 }));
  bowl.position.y = stand ? 2.15 : 0;
  g.add(bowl);
  const flame = new T.Mesh(
    new T.ConeGeometry(0.16, 0.6, 8, 1, true),
    new T.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }),
  );
  flame.position.y = bowl.position.y + 0.38;
  const core = new T.Mesh(new T.ConeGeometry(0.08, 0.36, 6, 1, true), new T.MeshBasicMaterial({ color: 0xfff0b0, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
  core.position.y = -0.08;
  flame.add(core);
  g.add(flame);
  g.userData.flame = flame;
  return g;
}

function makeMotes(n, rnd) {
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * 50;
    pos[i * 3 + 1] = rnd() * 9;
    pos[i * 3 + 2] = (rnd() - 0.5) * 50;
    seed[i] = rnd();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(pos, 3));
  geo.setAttribute("seed", new T.BufferAttribute(seed, 1));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: { value: 0 } },
    vertexShader: `attribute float seed; uniform float t; varying float vS;
      void main(){ vS = seed; vec3 p = position;
        p.y = mod(p.y - t*(.25+seed*.35), 9.);
        p.x += sin(t*.7+seed*20.)*1.2 + t*.4; p.z += cos(t*.5+seed*13.)*1.2;
        p.x = mod(p.x+25., 50.)-25.;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_PointSize = (seed>.8?2.2:1.6) * (60./-mv.z);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vS; void main(){ vec2 d = gl_PointCoord-.5; float a = smoothstep(.5,.2,length(d));
      vec3 c = vS>.8 ? vec3(1.,.55,.2) : mix(vec3(.75,.2,.1), vec3(.9,.45,.15), vS);
      gl_FragColor = vec4(c, a*(vS>.8?.9:.7)); }`,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  return { points, update: (t) => (mat.uniforms.t.value = t) };
}
