import { dressHero } from "./heroGear.js";
import { gearStamp } from "./legacy.js";
import {hitMotion,contactFx} from "./animals/Contact.js";
import { gemView } from "./gemView.js";
import { gemMarker } from "./gemUI.js";
import { cargo } from "./gems.js";
import { blackFlag } from "./pirateLivery.js";
import { combatUnits, pirateById, pirateModels, pirateModel } from "./pirates.js";
import { PIRATAS } from "./config/melhorias.js";
import { criarCena } from "./elementFX.js";
import { braced } from "./seals.js";
import { healthCap } from "./legacy.js";
import { gait, attackPhase, adaptiveScale, bodyMotion } from "./motion.js";
import { wheat } from "./wheat.js";
import { plotView, treeAt } from "./plotView.js";
import { bounty } from "./bounty.js";
import { drawRank, heroPose, drawMagic, drawHit } from "./heroFX.js";
import { drawBlade, shake, flash } from "./laminaFX.js";
import { plantBrush } from "./meadow";
import { drawBrush } from "./brushView";
import { lair } from "./lair";
import { debris } from "./debris";
import { RTSCamera } from "./camera/RTSCamera";
import { seeThrough, aimOcclusion, occlusionMode } from "./render/occlusion.js";
import { BALANCE } from "./config/balance";
import { Horse, loadHorseModels } from "./animals/HorseModel";
import { wildlife } from "./wildlife";
import { lance, Reins } from "./units/RiderGear";
import { cloth, trim, flags } from "./heraldry";
import { loadCampKit, campGroup, CAMP_DECK, CAMP_HEIGHT } from "./campModel.js";
import { imperial } from "./imperial";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fog } from "./fog";
import { mounted, heroes, pace } from "./game";
import { plant } from "./forest";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { valdoriaCity } from "./valdoriaView.js";
import { luaFX } from "./luaFX.js";
import { CharacterAssets } from "./units/CharacterAssets";
import { Avatar } from "./units/Avatar";
import { EquipmentMaterials } from "./units/Equipment";
import { world, dist, cell, N, wallDistance } from "./world";
import { FOLDERS, valdoriaMap } from "./chapter.js";
import { colors, tasks, stats, title } from "./game";
const $ = (s) => document.getElementById(s),
  v = (...a) => new T.Vector3(...a);
const folder = ["01_Aurora/aur_", "02_Areia/are_", "03_Falcao/fal_"];
const loadFile = async (path, folder = "06_Mapa_e_dados/") => {
  const r = await fetch(
    window.assetPath?.("./" + folder + path) ?? "./" + folder + path,
  );
  if (!r.ok) throw Error(path);
  return path.endsWith("json") ? r.json() : r.arrayBuffer();
};
// Distância euclidiana exata (Felzenszwalb) do leito (255) até fora dele,
// limitada a 10 m e guardada em 0..250 (25 por metro).
function roadDistance(road) {
  const INF = 1e9,
    f = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) f[i] = road[i] === 255 ? INF : 0;
  const line = new Float64Array(N),
    out = new Float64Array(N),
    v = new Int32Array(N),
    z = new Float64Array(N + 1);
  function pass(get, set) {
    for (let q = 0; q < N; q++) line[q] = get(q);
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < N; q++) {
      let s;
      while (
        (s =
          (line[q] + q * q - (line[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])) <=
        z[k]
      )
        k--;
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < N; q++) {
      while (z[k + 1] < q) k++;
      out[q] = (q - v[k]) ** 2 + line[v[k]];
    }
    for (let q = 0; q < N; q++) set(q, out[q]);
  }
  for (let x = 0; x < N; x++)
    pass(
      (q) => f[x + q * N],
      (q, d) => (f[x + q * N] = d),
    );
  for (let r = 0; r < N; r++)
    pass(
      (q) => f[q + r * N],
      (q, d) => (f[q + r * N] = d),
    );
  const data = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++)
    data[i] = Math.min(250, Math.round(Math.sqrt(f[i]) * 25));
  return data;
}
// 2.0 • Cada capítulo carrega só o próprio mapa (a página recarrega na marcha).
export async function terrain(chapter = 1, player = 0) {
  const folder = FOLDERS[chapter] || FOLDERS[1];
  const [map, h, r] = await Promise.all(
    ["mapa.json", "alturas.f32.bin", "estradas.u8.bin"].map((n) => loadFile(n, folder)),
  );
  return world(valdoriaMap(map, player), new Float32Array(h), new Uint8Array(r));
}
export async function view(w, progress) {
  if (window.assetPath)
    T.DefaultLoadingManager.setURLModifier(window.assetPath);
  const renderer = new T.WebGLRenderer({
    canvas: $("scene"),
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  // Nitidez: até 2× em telas densas; o ajuste adaptativo baixa até 1× se ficar lento.
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const adjustScale = adaptiveScale(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  // 1.19: a obra do acampamento sobe cortada na altura já construída.
  renderer.localClippingEnabled = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.23;
  const scene = new T.Scene(),
    rts = new RTSCamera(innerWidth / innerHeight, (x, z) =>
      Math.max(Math.abs(x), Math.abs(z)) < 319 ? w.h(x, z) : 0,
    ),
    camera = rts.camera,
    focus = rts.target;
  scene.background = new T.Color(0xcfdedf);
  scene.fog = new T.FogExp2(0xc6d6d0, 0.0044);
  const sun = new T.DirectionalLight(0xffe6bd, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, {
    left: -82,
    right: 82,
    top: 82,
    bottom: -82,
    near: 1,
    far: 350,
  });
  sun.shadow.normalBias = 0.08;
  sun.shadow.bias = -0.00025;
  scene.add(new T.HemisphereLight(0xfff7ec, 0xcac6bb, 1.53), sun, sun.target);
  const ray = new T.Raycaster(),
    ctx = $("overlay").getContext("2d"),
    gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
    tl = new T.TextureLoader();
  const assets = new CharacterAssets(),
    models = {},
    actors = new Map(),
    objects = new Map();
  let eq,
    zoom = 70;
  const tex = async (name, space = true) => {
    const t = await tl.loadAsync("./textures/" + name + ".webp");
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    if (space) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const [grass, path, rock, sand, bark, bn, water] = await Promise.all([
    ...["grass", "path", "rock", "beach"].map((t) =>
      tex("terrain_" + t + "_albedo"),
    ),
    tex("bark_albedo"),
    tex("bark_normal", false),
    tex("water_normal", false),
  ]);
  eq = new EquipmentMaterials(bark, bn, new T.Color("#34528f"));
  const geom = new T.PlaneGeometry(640, 640, 640, 640).rotateX(-Math.PI / 2);
  const mask = new Uint8Array(N * N * 4);
  for (let i = 0; i < w.height.length; i++) {
    let h = w.height[i],
      a = i * 4;
    geom.attributes.position.setY(i, h);
    mask[a] = w.road[i];
    mask[a + 1] = Math.max(0, Math.min(255, (h - 12) * 12));
    mask[a + 2] = Math.max(0, Math.min(255, (4 - h) * 118));
    mask[a + 3] = Math.max(
      0,
      Math.min(
        255,
        140 +
          32 * Math.sin((i % N) * 0.09) +
          20 * Math.cos((i / N) * 0.15) +
          26 * Math.sin((i % N) * 0.23 + (i / N) * 0.14),
      ),
    );
  }
  geom.computeVertexNormals();
  const blend = new T.DataTexture(mask, N, N);
  blend.magFilter = blend.minFilter = T.LinearFilter;
  blend.needsUpdate = true;
  // Marcas de roda: distância euclidiana (em m) de cada ponto do leito da
  // estrada até a borda; o shader desenha sulcos a distâncias fixas da borda.
  const ruts = new T.DataTexture(roadDistance(w.road), N, N, T.RedFormat);
  ruts.magFilter = ruts.minFilter = T.LinearFilter;
  ruts.needsUpdate = true;
  const groundMat = new T.MeshStandardMaterial({ roughness: 1, map: grass });
  groundMat.onBeforeCompile = (shader) => {
    for (const [key, value] of Object.entries({ blend, path, rock, sand, ruts }))
      shader.uniforms[key] = { value };
    shader.fragmentShader =
      "uniform sampler2D blend,path,rock,sand,ruts;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
 vec2 uv0=vec2(vMapUv.x,1.-vMapUv.y);
 vec4 m=texture2D(blend,uv0);
 vec3 g=texture2D(map,vMapUv*57.).rgb;
 g=mix(g,g*texture2D(map,vMapUv*17.6).rgb*2.6,.34);
 g*=mix(vec3(.71,.93,.70),vec3(1.28,1.16,.8),m.a);
 vec3 stone=texture2D(rock,vMapUv*33.).rgb;
 vec3 soil=texture2D(path,vMapUv*70.).rgb;
 g=mix(g,stone,smoothstep(.05,.85,m.g));
 g=mix(g,texture2D(sand,vMapUv*42.).rgb,m.b);
 // Sulcos só de perto: de longe ficariam menores que um pixel.
 float metersPerPixel=length(fwidth(vMapUv))*640.;
 if(m.r>.02&&metersPerPixel<.35){
  float worn=soil.g;
  vec3 lowN=texture2D(path,vMapUv*2.3).rgb;
  float rd=texture2D(ruts,uv0).r*10.2+(lowN.r-.5)*.9;
  float fade=mix(.5,1.,smoothstep(.3,.62,lowN.b))*(1.-smoothstep(.22,.35,metersPerPixel));
  float rut=(exp(-pow((rd-2.35)/.3,2.))+exp(-pow((rd-3.95)/.3,2.)))*smoothstep(1.,2.,rd);
  float ridge=exp(-pow((rd-3.15)/.35,2.));
  float lane=smoothstep(1.6,2.2,rd)*(1.-smoothstep(4.4,5.,rd));
  soil*=1.-.14*lane;
  soil*=1.+.08*ridge*fade;
  soil*=mix(vec3(1.),vec3(.5,.52,.56),rut*fade*(.5+.4*smoothstep(.2,.55,worn)));
 }
 diffuseColor.rgb*=mix(g,soil*vec3(1.3,1.1,.9),m.r*.92);`,
      );
  };
  // Divide a grade para descartar os setores fora da câmera.
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const g = new T.PlaneGeometry(80, 80, 80, 80);
      for (let z = 0; z <= 80; z++)
        for (let x = 0; x <= 80; x++) {
          const a = i * 80 + x + (j * 80 + z) * 641,
            b = x + z * 81;
          for (const k of ["position", "normal", "uv"])
            g.attributes[k].copyAt(b, geom.attributes[k], a);
        }
      const ground = new T.Mesh(g, groundMat);
      ground.receiveShadow = true;
      scene.add(ground);
    }
  geom.dispose();
  water.repeat.set(90, 90);
  const ocean = new T.Mesh(
    new T.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({
      color: 0x287c89,
      normalMap: water,
      normalScale: new T.Vector2(0.3, 0.3),
      roughness: 0.34,
    }),
  );
  scene.add(ocean);
  progress(20, "Carregando construções e moradores");
  const stone = await tex("castle_stone_albedo");
  const files = [
    ...folder.flatMap((p) =>
      [
        "casa",
        "quartel",
        "salao",
        "estabulo",
        "ferreiro",
        "torre",
        "lavoura",
      ].map((k) => p + k),
    ),
    "05_Mundo/pinheiro",
    "05_Mundo/ferro",
    "05_Mundo/ouro",
  ];
  let done = 0,
    campKit = null;
  await Promise.all([
    loadCampKit(gl).then((k) => (campKit = k)),
    loadHorseModels(["horse_lc", "horse_hc", "horse_ha"], 4),
    assets.load(
      [
        ...pirateModels,
        "worker_m_a",
        "worker_f_a",
        "lanceiro",
        "espadachim",
        "arqueiro",
        "kael",
        "branor",
        "cc_marinheira",
        "cav_leve",
        "cav_pesada",
        "cav_arqueiro",
      ],
      // Filtragem anisotrópica: texturas de roupa e armadura nítidas em ângulo.
      Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    ),
    ...files.map(async (k) => {
      const model = (await gl.loadAsync("./" + k + ".glb")).scene;
      model.updateMatrixWorld(true);
      let mesh;
      model.traverse((o) => {
        if (o.isMesh) mesh = o;
      });
      const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      g.computeBoundingBox();
      const box = g.boundingBox,
        size = box.getSize(v()),
        mid = box.getCenter(v());
      g.translate(-mid.x, -box.min.y, -mid.z);
      mesh.material.roughness = 1;
      mesh.material.metalness = 0;
      const m = mesh.material;
      if (m.map) m.map.anisotropy = 8;
      if (!k.startsWith("05_") && !k.endsWith("lavoura")) {
        m.onBeforeCompile = (sh) => {
          sh.uniforms.detail = { value: stone };
          sh.vertexShader =
            "varying vec3 vWall;\n" +
            sh.vertexShader.replace(
              "#include <project_vertex>",
              "#include <project_vertex>\nvWall=(modelMatrix*vec4(transformed,1.)).xyz;",
            );
          sh.fragmentShader =
            "varying vec3 vWall;uniform sampler2D detail;\n" +
            sh.fragmentShader.replace(
              "#include <map_fragment>",
              `#include <map_fragment>
          vec3 d=abs(normalize(cross(dFdx(vWall),dFdy(vWall))));
          vec3 a=pow(d,vec3(4.));a/=max(dot(a,vec3(1.)),.001);
          vec3 uv=vWall*.38;
          float grain=(texture2D(detail,uv.zy).g*a.x+texture2D(detail,uv.xz).g*a.y+texture2D(detail,uv.xy).g*a.z);
          diffuseColor.rgb*=clamp(.76+grain*1.35,.8,1.32);`,
            );
        };
      }
      if (!k.endsWith("lavoura")) seeThrough(mesh.material);
      models[k] = { g, m: mesh.material, size };
      progress(
        20 + Math.floor((++done / 24) * 72),
        "Preparando os três reinos",
      );
    }),
  ]);
  const leaves = await tex("foliage_atlas");
  const trees = plant(scene, w, bark, leaves);
  const wind = plantBrush(scene, w, leaves);
  const capital = imperial(scene, w, stone);
  // 2.0 • Valdória: a cidade entra antes da névoa para ser escurecida por ela.
  let city = null;
  // 2.0 • Guerra com muitos soldados: sombra só no detalhe total (a ilha mantém o padrão).
  Avatar.lodCfg = { ...Avatar.lodCfg, shadowLod: w.chapter === 2 ? 0 : 1 };
  if (w.chapter === 2) {
    progress(93, "Erguendo as muralhas de Valdória");
    const [wood, woodNormal] = await Promise.all([tex("castle_wood_albedo"), tex("castle_wood_normal", false)]);
    city = await valdoriaCity(scene, w, gl, { wood, woodNormal, stone }, w.map.roles.empire);
  }
  const moon = luaFX(scene, w);
  const { vision, overlay, refresh } = fog(scene);
  if (city) {
    const poly = w.map.muralha.pontos;
    vision.boost = new Uint8Array(320 * 320);
    for (let j = 0; j < 320; j++)
      for (let i = 0; i < 320; i++)
        if (wallDistance(poly, (i - 160) * 2 + 1, (j - 160) * 2 + 1) < 24) vision.boost[i + 320 * j] = 190;
  }
  const drawPlot = plotView(scene, w, models, folder, ctx, project);
  const ruins = debris(scene, stone);
  const jewels = gemView(w,scene,vision,project,ctx);
  const nature = await wildlife(w, scene, camera, project, ctx, vision, gl);
  const arena = await lair(w, scene, project, ctx, vision, gl);
  const crops = wheat();
  const portraits = new Map();
  // A miniatura não pode limpar o quadro do jogo quando a partida está pausada.
  const portraitTarget = new T.WebGLRenderTarget(160, 160, {
    colorSpace: T.SRGBColorSpace,
    samples: 4,
  });
  const pixels = new Uint8Array(160 * 160 * 4);
  function portrait(b) {
    const k = b.type === "acampamento" ? "camp" + b.team :
      tasks.includes(b.type) && b.type !== "lavoura"
        ? "05_Mundo/" + (b.type === "madeira" ? "pinheiro" : b.type)
        : folder[b.team] + b.type;
    if (!portraits.has(k)) {
      const { g, m, size } = models[k] || models[folder[b.team] + "torre"];
      const preview = new T.Scene(),
        light = new T.DirectionalLight(0xffe8bf, 3);
      preview.background = new T.Color(0x233841);
      light.position.set(-3, 5, 5);
      let body = new T.Mesh(g, m),
        frame = size;
      if (b.type === "torre") {
        body = defenseTower(b.team);
        frame = new T.Box3().setFromObject(body).getSize(v());
      }
      if (b.type === "acampamento") {
        body = campGroup(campKit, b.team, { x: 0, z: 0, yaw: 0, y: 0 }, () => 0, { cloth, flag: flags[b.team], trim });
        body.userData.camp.update(1, true, 0, 0);
        frame = new T.Box3().setFromObject(body).getSize(v()).multiplyScalar(0.8);
      }
      preview.add(new T.HemisphereLight(0xfff7ed, 0xb7b7a9, 1.7), light, body);
      if (b.type === "lavoura") {
        const sheaves = crops();
        sheaves.scale.setScalar(Math.max(size.x, size.z) / 16.65);
        preview.add(sheaves);
      }
      const cam = new T.PerspectiveCamera(32, 1, 0.001, 5000);
      const center = v(0, frame.y * 0.45, 0);
      cam.position
        .copy(center)
        .addScaledVector(v(0.63, 0.62, 1).normalize(), frame.length() * 1.48);
      cam.lookAt(center);
      const c = document.createElement("canvas");
      c.width = c.height = 160;
      const previousTarget = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(portraitTarget);
        renderer.render(preview, cam);
        renderer.readRenderTargetPixels(portraitTarget, 0, 0, 160, 160, pixels);
      } finally {
        renderer.setRenderTarget(previousTarget);
      }
      const ctx2d = c.getContext("2d");
      const image = ctx2d.createImageData(160, 160);
      const stride = 160 * 4;
      for (let row = 0; row < 160; row++)
        image.data.set(
          pixels.subarray(row * stride, (row + 1) * stride),
          (159 - row) * stride,
        );
      ctx2d.putImageData(image, 0, 0);
      portraits.set(k, c.toDataURL("image/webp"));
    }
    return portraits.get(k);
  }
  // 1.17 • Vitrine da loja: o próprio modelo do herói, com as peças equipadas,
  // num palco à parte (o quadro do jogo pausado não é tocado). Gira devagar;
  // arrastar gira à mão. Para quando o canvas sai da página.
  const stages = new Map();
  let stageTarget = null,
    stagePixels = null;
  function stageFor(team) {
    let st = stages.get(team);
    if (st) return st;
    const u = { id: -100 - team, kind: "hero", team, x: 0, z: 0, level: 1, hp: 1 };
    const a = make(u);
    scene.remove(a.root);
    actors.delete(u.id);
    a.root.position.set(0, 0, 0);
    a.honors?.forEach((p) => (p.visible = false));
    const box = new T.Scene();
    const key = new T.DirectionalLight(0xfff0d8, 3.1);
    key.position.set(-2.5, 4, 4);
    const rim = new T.DirectionalLight(0x9cc8ff, 2.4);
    rim.position.set(3, 2.5, -3.5);
    const floor = new T.Mesh(
      new T.CircleGeometry(0.75, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 }),
    );
    box.add(new T.HemisphereLight(0xfff4e6, 0x3a4652, 1.6), key, rim, floor, a.root);
    const archer = team === 2;
    a.play(archer ? "arIdle" : "swIdle", { fade: 0.001 });
    const show = (slot, on) => {
      const o = a.getSlot(slot);
      if (o) o.visible = on;
    };
    a.root.updateMatrixWorld(true);
    const body = new T.Box3().setFromObject(a.inst.lods[0], true);
    st = { a, box, archer, show, yaw: -0.35, last: 0, height: body.max.y - body.min.y, base: body.min.y };
    stages.set(team, st);
    return st;
  }
  function stageFrame(st, canvas, dt) {
    // Mesma densidade do quadro principal (no Android já vem limitada).
    const dpr = renderer.getPixelRatio(),
      W = Math.max(64, Math.round(canvas.clientWidth * dpr)),
      H = Math.max(64, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    if (!stageTarget || stageTarget.width !== W || stageTarget.height !== H) {
      stageTarget?.dispose();
      stageTarget = new T.WebGLRenderTarget(W, H, { colorSpace: T.SRGBColorSpace, samples: 4 });
      stagePixels = new Uint8Array(W * H * 4);
    }
    const { a, box, archer, show } = st;
    a.update(dt, 0, true, true);
    show("main", !archer);
    show("shield", !archer);
    show("scabbard", archer);
    show("sheathed", archer);
    if (a.bow) a.bow.obj.visible = archer;
    a.root.rotation.y = st.yaw;
    // Enquadra o corpo inteiro (ou um detalhe: opts.zoom = [y relativo, altura visível]).
    const [fy, span] = st.zoom || [0.5, 1.12];
    const cam = new T.PerspectiveCamera(30, W / H, 0.02, 50);
    const half = Math.max((st.height * span) / 2, (st.height * span * 0.5 * H) / W / 1.6);
    const cy = st.base + st.height * fy;
    cam.position.set(0, cy + st.height * 0.06, half / Math.tan(T.MathUtils.degToRad(15)));
    cam.lookAt(0, cy, 0);
    const previous = renderer.getRenderTarget(),
      clear = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha();
    try {
      renderer.setRenderTarget(stageTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(box, cam);
      renderer.readRenderTargetPixels(stageTarget, 0, 0, W, H, stagePixels);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(clear, alpha);
    }
    const c2 = canvas.getContext("2d"),
      img = c2.createImageData(W, H),
      stride = W * 4;
    for (let row = 0; row < H; row++)
      img.data.set(stagePixels.subarray(row * stride, (row + 1) * stride), (H - 1 - row) * stride);
    c2.putImageData(img, 0, 0);
  }
  // opts: { clip, at (0–1, pose congelada), yaw, still } — usados também nos testes.
  async function showcase(canvas, team, gear, opts = {}) {
    const st = stageFor(team);
    const key = Object.values(gear || {}).join(",");
    if (st.a.gearKey !== key) {
      st.a.gearKey = key;
      await dressHero(st.a, gear, renderer);
    }
    if (opts.clip) {
      st.a.play(opts.clip, { fade: 0.001, restart: true });
      if (opts.at != null) st.a.sample(opts.at);
    }
    if (opts.yaw != null) st.yaw = opts.yaw;
    st.zoom = opts.zoom || null;
    stageFrame(st, canvas, 0.016);
    if (opts.still || canvas.dataset.spin) return;
    canvas.dataset.spin = "1";
    let drag = null;
    canvas.onpointerdown = (e) => (drag = e.clientX);
    canvas.onpointermove = (e) => {
      if (drag == null) return;
      st.yaw += (e.clientX - drag) * 0.012;
      drag = e.clientX;
    };
    canvas.onpointerup = canvas.onpointercancel = () => (drag = null);
    let last = performance.now();
    const loop = (now) => {
      if (!canvas.isConnected) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (drag == null) st.yaw += dt * 0.45;
      stageFrame(st, canvas, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  // Torre de defesa (redesenho): fuste octogonal de pedra, sem telhado, com
  // mísulas, plataforma de tábuas e ameias. Os abrigados ficam de pé no alto,
  // à vista da câmera. Cores de acabamento por reino.
  const TOWER = { top: 7.35, inner: 2.45 };
  const towerTrim = [0xd6ae56, 0xb0743c, 0xc9ccd4];
  const towerParts = new Map();
  function towerKit(team) {
    if (towerParts.has(team)) return towerParts.get(team);
    const rock = stone.clone();
    rock.wrapS = rock.wrapT = T.RepeatWrapping;
    rock.repeat.set(3, 2.2);
    rock.needsUpdate = true;
    const kit = {
      wall: new T.MeshStandardMaterial({ map: rock, color: 0xd9d2c2, roughness: 0.93 }),
      dark: new T.MeshStandardMaterial({ map: rock, color: 0x9a9284, roughness: 0.95 }),
      wood: new T.MeshStandardMaterial({ color: 0x6e4e33, roughness: 0.9 }),
      plank: new T.MeshStandardMaterial({ color: 0x8a6544, roughness: 0.88 }),
      hole: new T.MeshStandardMaterial({ color: 0x15110e, roughness: 1 }),
      trim: new T.MeshStandardMaterial({ color: towerTrim[team] ?? 0xd6ae56, metalness: 0.5, roughness: 0.45 }),
    };
    towerParts.set(team, kit);
    return kit;
  }
  function defenseTower(team) {
    const k = towerKit(team),
      g = new T.Group(),
      top = TOWER.top;
    const add = (geo, mat, x, y, z, ry = 0) => {
      const o = new T.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.rotation.y = ry;
      o.castShadow = o.receiveShadow = true;
      g.add(o);
      return o;
    };
    const oct = Math.PI / 8;
    add(new T.CylinderGeometry(2.62, 2.85, 0.7, 8), k.dark, 0, 0.35, 0, oct);
    add(new T.CylinderGeometry(2.05, 2.45, top - 1.3, 8), k.wall, 0, 0.7 + (top - 1.3) / 2 - 0.05, 0, oct);
    // Mísulas e cinta: a plataforma avança sobre o fuste.
    add(new T.CylinderGeometry(2.8, 2.05, 0.75, 8), k.dark, 0, top - 0.62, 0, oct);
    add(new T.CylinderGeometry(2.42, 2.42, 0.14, 8), k.trim, 0, 3.0, 0, oct);
    // Piso de tábuas e parapeito baixo com ameias.
    add(new T.CylinderGeometry(2.82, 2.82, 0.22, 8), k.dark, 0, top - 0.14, 0, oct);
    add(new T.CylinderGeometry(2.42, 2.42, 0.06, 8), k.plank, 0, top + 0.0, 0, oct);
    const R = 2.62,
      side = 2 * R * Math.tan(Math.PI / 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      // parede baixa de cada face
      add(new T.BoxGeometry(side + 0.02, 0.5, 0.32), k.wall, Math.sin(a) * R, top + 0.25, Math.cos(a) * R, a);
      // duas ameias por face, deixando a seteira no meio
      for (const s of [-1, 1])
        add(
          new T.BoxGeometry(side * 0.3, 0.62, 0.36),
          k.wall,
          Math.sin(a) * R + Math.cos(a) * s * side * 0.3,
          top + 0.81,
          Math.cos(a) * R - Math.sin(a) * s * side * 0.3,
          a,
        );
      // seteira no fuste
      if (i % 2 === 0)
        add(new T.BoxGeometry(0.16, 0.85, 0.1), k.hole, Math.sin(a) * 2.2, top * 0.55, Math.cos(a) * 2.2, a);
    }
    // Porta de madeira com arco e ferragens.
    add(new T.BoxGeometry(1.15, 1.75, 0.2), k.wood, 0, 1.05, 2.4);
    add(new T.CylinderGeometry(0.58, 0.58, 0.2, 12, 1, false, 0, Math.PI), k.wood, 0, 1.92, 2.4).rotation.set(Math.PI / 2, 0, Math.PI / 2);
    add(new T.BoxGeometry(1.3, 0.08, 0.24), k.trim, 0, 1.45, 2.42);
    // Alçapão e escada de mão no piso (lê como acesso por dentro).
    add(new T.BoxGeometry(0.75, 0.04, 0.75), k.wood, -1.2, top + 0.04, 1.0);
    return g;
  }
  function campSite(b) {
    const y = w.h(b.x, b.z) - 0.13;
    const group = campGroup(campKit, b.team, { x: b.x, z: b.z, yaw: b.yaw, y }, w.h, {
      cloth,
      flag: flags[b.team],
      trim,
    });
    group.position.set(b.x, y, b.z);
    group.rotation.y = -b.yaw;
    group.userData.h = CAMP_HEIGHT;
    group.userData.deck = { ...CAMP_DECK };
    scene.add(group);
    group.userData.site = b;
    objects.set(b.id, group);
    return group;
  }
  function building(b) {
    if (b.type === "acampamento") return campSite(b);
    const monument = city?.site(b);
    if (monument) {
      monument.position.set(b.x, w.h(b.x, b.z) - 0.13, b.z);
      monument.rotation.y = -b.yaw;
      monument.userData.h = monument.userData.cityH;
      monument.userData.site = b;
      scene.add(monument);
      objects.set(b.id, monument);
      return monument;
    }
    const group = new T.Group(),
      res = ["ouro", "ferro", "madeira"].includes(b.type),
      k = res
        ? "05_Mundo/" + (b.type === "madeira" ? "pinheiro" : b.type)
        : folder[b.team] + b.type;
    const { g, m, size } = models[k],
      scale = Math.min((b.w - 0.35) / size.x, (b.d - 0.35) / size.z);
    const mesh = new T.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.scale.setScalar(scale);
    group.position.set(b.x, w.h(b.x, b.z) - 0.13, b.z);
    group.rotation.y = -b.yaw;
    group.add(mesh);
    if (b.type === "lavoura") group.add(crops());
    if (b.type === "madeira") {
      mesh.visible = false;
      mesh.scale.setScalar(10 / size.y);
    }
    if (!res && b.type !== "lavoura") {
      const apronMat = new T.MeshStandardMaterial({
        map: path,
        roughness: 1,
        color: 0xc9b494,
        transparent: true,
        depthWrite: false,
      });
      apronMat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
 vec2 p=abs(vMapUv-.5)*2.;
 vec3 dust=texture2D(map,vMapUv*3.).rgb;
 diffuseColor.rgb*=dust;
 diffuseColor.a*=1.-smoothstep(.65,.99,max(p.x,p.y)+dust.r*.12);
 `,
        );
      };
      const apron = new T.Mesh(
        new T.PlaneGeometry(b.w, b.d).rotateX(-Math.PI / 2),
        apronMat,
      );
      apron.position.y = 0.17;
      apron.receiveShadow = true;
      group.add(apron);
      capital.fortify(group, b, b.type === "torre" ? TOWER.top : 0);
    }
    group.userData.h = b.type === "lavoura" ? 1.7 : size.y * mesh.scale.y;
    if (b.type === "torre") {
      mesh.visible = false;
      group.add(defenseTower(b.team));
      group.userData.h = TOWER.top + 0.9;
      group.userData.deck = { y: TOWER.top + 0.03, r: 1.3 };
    }
    scene.add(group);
    group.userData.site = b;
    objects.set(b.id, group);
    return group;
  }
  const pirateFlag = blackFlag();
  const shieldPaint = [...flags, pirateFlag].map((flag, i) => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = cloth[i] || "#131620";
    ctx.fillRect(0, 0, 256, 256);
    ctx.drawImage(flag, 0, 0, 256, 256);
    const paint = eq.shieldPaint.clone();
    paint.map = new T.CanvasTexture(c);
    paint.map.colorSpace = T.SRGBColorSpace;
    return paint;
  });
  // Bloco A: penacho do elmo com a identidade do reino, legível de cima.
  // Aurora: disco solar azul com aro de ouro. Areia: crista angular
  // terracota com fio de marfim. Falcão: duas penas em asa, vinho e prata.
  // Uma malha por soldado (geometria e material compartilhados).
  const crestMaterial = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.35,
  });
  const crestGeometry = [0, 1, 2].map((team) => {
    const paint = (g, hex) => {
      const c = new T.Color(hex),
        n = g.attributes.position.count;
      g.setAttribute(
        "color",
        new T.Float32BufferAttribute(
          Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]),
          3,
        ),
      );
      return g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g;
    };
    const parts =
      team === 0
        ? [
            paint(new T.CylinderGeometry(0.13, 0.13, 0.03, 14).translate(0, 0.02, 0), "#e8b84a"),
            paint(new T.CylinderGeometry(0.09, 0.09, 0.035, 14).translate(0, 0.04, 0), "#2c4cc0"),
            paint(new T.ConeGeometry(0.035, 0.09, 6).translate(0, 0.1, 0), "#ffd56d"),
          ]
        : team === 1
          ? [
              paint(new T.BoxGeometry(0.1, 0.12, 0.3).translate(0, 0.06, -0.02), "#c25a22"),
              paint(new T.BoxGeometry(0.11, 0.025, 0.31).translate(0, 0.13, -0.02), "#f3e6c8"),
              paint(new T.BoxGeometry(0.16, 0.03, 0.06).translate(0, 0.03, 0.1), "#6f8f74"),
            ]
          : [-1, 1].flatMap((side) => [
              paint(
                new T.BoxGeometry(0.05, 0.22, 0.09)
                  .translate(0, 0.11, 0)
                  .rotateZ(-side * 0.55)
                  .translate(side * 0.04, 0, -0.02),
                "#8b1439",
              ),
              paint(
                new T.BoxGeometry(0.052, 0.06, 0.092)
                  .translate(0, 0.2, 0)
                  .rotateZ(-side * 0.55)
                  .translate(side * 0.04, 0, -0.02),
                "#dfe6ee",
              ),
            ]);
    const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
    g.computeVertexNormals();
    return g;
  });
  function make(u) {
    const kind = u.kind,
      variant = u.pirate ? pirateModel(u) : {
        w: u.id % 3 ? "worker_m_a" : "worker_f_a",
        hero: ["kael", "branor", "cc_marinheira"][u.team],
        lc: "cav_leve",
        hc: "cav_pesada",
        ha: "cav_arqueiro",
        ar: "arqueiro",
        sp: "lanceiro",
        sw: "espadachim",
      }[kind];
    const a = new Avatar(
      assets,
      variant,
      {
        pirate: u.pirate,
        primary: new T.Color(u.pirate ? "#252335" : cloth[u.team]),
        secondary: new T.Color(u.pirate ? "#d3222d" : trim[u.team]),
        skin: new T.Color("#e1b085"),
        hair: new T.Color("#573625"),
      },
      eq,
      mounted(kind),
    );
    a.team = u.team;
    if (kind === "hero") a.root.scale.multiplyScalar(1.15);
    if (kind !== "w" && !mounted(kind)) {
      const badge = new T.Group(),
        map = new T.CanvasTexture(u.pirate ? pirateFlag : flags[u.team]);
      map.colorSpace = T.SRGBColorSpace;
      const tab = new T.Mesh(
        new T.PlaneGeometry(0.25, 0.32),
        new T.MeshStandardMaterial({ map, alphaTest: 0.5, side: T.DoubleSide }),
      );
      tab.position.set(0.02, 0.01, 0.188);
      badge.add(tab);
      if (kind === "hero") {
        a.honors = [-1, 0, 1].map((j) => {
          const pin = new T.Mesh(
            new T.OctahedronGeometry(0.047),
            new T.MeshStandardMaterial({
              color: 0xffd56e,
              emissive: 0x995322,
              metalness: 0.62,
              roughness: 0.25,
            }),
          );
          pin.position.set(
            0.02 + j * 0.098,
            0.155 - Math.abs(j) * 0.035,
            0.205,
          );
          badge.add(pin);
          return pin;
        });
      }
      a.attachObject("arms", badge, "chest");
      a.badge = tab;
      if (kind !== "hero" && !u.pirate) {
        const crest = new T.Mesh(crestGeometry[u.team] || crestGeometry[0], crestMaterial);
        crest.position.y = 0.06;
        crest.scale.setScalar(1.25);
        const holder = new T.Group();
        holder.add(crest);
        a.attachObject("crest", holder, "head");
        a.crest = holder;
      }
    }
    if (mounted(kind)) {
      const team = new T.Color(cloth[u.team]);
      const h = (a.horse = new Horse([0, 2, 5][u.team], {
        blanket: team,
        heavy: kind === "hc",
        model: "horse_" + kind,
      }));
      const skin = h.mesh.material[0].clone();
      skin.onBeforeCompile = (sh) => {
        sh.uniforms.crest = { value: team };
        sh.fragmentShader =
          "uniform vec3 crest;\n" +
          sh.fragmentShader.replace(
            "#include <map_fragment>",
            `#include <map_fragment>
        vec3 al=diffuseColor.rgb;
        float dye=smoothstep(.01,.09,al.r-1.8*al.g)*smoothstep(-.02,.04,al.b-al.g*.46);
        diffuseColor.rgb=mix(al,crest*(al.r*2.9+.11),dye*.94);`,
          );
      };
      h.mesh.material = [skin, ...h.mesh.material.slice(1)];
      a.reins = new Reins();
      h.root.add(a.reins.mesh);
      scene.add(h.root);
      if (kind === "hc") {
        const gear = lance(eq),
          pennant = gear.children.at(-1);
        pennant.material = new T.MeshStandardMaterial({
          map: new T.CanvasTexture(flags[u.team]),
          side: T.DoubleSide,
          alphaTest: 0.4,
        });
        pennant.material.map.colorSpace = T.SRGBColorSpace;
        a.attachObject("main", gear, "lance");
      }
      if (kind === "lc") a.equip("main", "sword", "rightFist");
      if (kind === "ha") a.equipBow();
    }
    if (kind === "sp") a.equip("main", "spear", "twoHandLtoR");
    if (kind === "sw" || kind === "hero") {
      a.equip("main", "sword", "rightFist");
      const shield = a.equip("shield", "shield", "leftArm");
      shield.traverse((o) => {
        if (o.material === eq.shieldPaint) o.material = shieldPaint[u.pirate ? flags.length : u.team];
      });
    }
    if (kind === "hero" && u.team === 2) {
      a.equip("scabbard", "scabbard", "hip");
      a.equip("sheathed", "sword", "sheath");
      a.equipBow();
    }
    if (kind === "ar") {
      a.equipBow();
      a.equip("quiver", "quiver", "back");
    }
    a.kind = kind;
    a.root.position.set(u.x, w.h(u.x, u.z), u.z);
    scene.add(a.root);
    if (u.water) {
      // A cópia é um corpo articulado de água: reflexos frios correndo e espuma
      // nas bordas. O original mantém material opaco e recorte quente.
      const mat = a.inst.material;
      mat.transparent = true;
      mat.opacity = 0.8;
      mat.depthWrite = true;
      mat.emissive.setHex(0x03324a);
      mat.userData.rim?.value.setRGB(0.28, 0.82, 1.15);
      if (mat.userData.flow) mat.userData.flow.value = 1;
      a.root.traverse((obj) => {
        if (obj.isMesh) obj.castShadow = false;
      });
    }
    actors.set(u.id, a);
    return a;
  }
  // Rastro curto calculado nos encaixes reais do personagem, em espaço 3D.
  const ribbon = new T.BufferGeometry(),
    vertices = new Float32Array(12 * 6),
    indices = [];
  for (let i = 0; i < 22; i += 2)
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  ribbon.setIndex(indices);
  ribbon.setAttribute(
    "position",
    new T.BufferAttribute(vertices, 3).setUsage(T.DynamicDrawUsage),
  );
  const trail = new T.Mesh(
    ribbon,
    new T.MeshBasicMaterial({
      color: 0xffe9a8,
      transparent: true,
      opacity: 0.31,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  trail.frustumCulled = false;
  scene.add(trail);
  const trailPoints = [];
  let lastSwing, carrier;
  function trace(a, u, t, offset, swing) {
    const blade = a.getSlot("main");
    if (
      a !== carrier ||
      u.hit !== lastSwing ||
      !swing ||
      !blade?.visible ||
      offset < -0.16 ||
      offset > 0.18
    )
      trailPoints.length = 0;
    carrier = a;
    lastSwing = u.hit;
    if (!swing || !blade?.visible || offset < -0.16 || offset > 0.18) return;
    if (trailPoints.at(-1)?.t !== t) {
      blade.updateWorldMatrix(true, false);
      trailPoints.push({
        t,
        tip: v(0, 0.89, 0).applyMatrix4(blade.matrixWorld),
        base: v(0, 0.36, 0).applyMatrix4(blade.matrixWorld),
      });
    }
    while (trailPoints.length > 12 || t - trailPoints[0].t > 0.095)
      trailPoints.shift();
    if (trailPoints.length < 2) return;
    for (let i = 0; i < trailPoints.length; i++) {
      const pt = trailPoints[i];
      pt.tip.toArray(vertices, i * 6);
      v()
        .lerpVectors(pt.tip, pt.base, 1 - (t - pt.t) / 0.095)
        .toArray(vertices, i * 6 + 3);
    }
    ribbon.attributes.position.needsUpdate = true;
    ribbon.setDrawRange(0, 6 * (trailPoints.length - 1));
    trail.visible = true;
  }
  // 2.0 • Orçamento de detalhe dos soldados na guerra: [detalhe total, média].
  const CROWD_LOD = [12, 30];
  let crowdRank = null;
  function animate(a, u, dt, t, s) {
    const archer =
        u.kind === "hero" && s.teams[u.team].heroMode && u.team === 2,
      elara = archer && !u.blade;
    const prefix = elara
      ? "ar"
      : ({ lc: "sw", hc: "sp", ha: "ar", hero: "sw", w: "" }[u.kind] ?? u.kind);
    const hero = u.kind === "hero",
      local =
        hero && !u.water && s.teams[u.team].heroMode && u.team === s.player;
    a.honors?.forEach((p, i) => (p.visible = local && u.level >= (i + 1) * 5));
    // 1.17: peças equipadas no corpo (jogador e rivais); re-veste quando mudam.
    if (hero && !u.water) {
      const key = gearStamp(s.teams[u.team]);
      if (a.gearKey !== key) {
        a.gearKey = key;
        dressHero(a, s.teams[u.team].gear, renderer);
      }
    }
    const age = t - u.hit,
      ranged = prefix === "ar",
      hurt = t - u.hurt;
    const windup =
      hero && u.contact > u.hit ? u.contact - u.hit : ranged ? 0.75 : 0.5;
    const cut = 1 + (((u.combo || u.swing || 1) - 1) % 3);
    const recovery = [0, 0.39, 0.36, 0.5][cut];
    const striking =
      age >= 0 &&
      age <
        (hero
          ? windup + recovery
          : ranged
            ? 1.09
            : prefix === "sp"
              ? 1.16
              : 1.01) &&
      !(hero && u.mode === "walk" && age >= windup);
    // Uma reação breve nunca deve congelar as pernas durante a corrida.
    const react =
      hurt >= 0 &&
      hurt < (hero ? 0.32 : 0.38) &&
      !(hero && u.mode === "walk") &&
      (!striking || age > windup + 0.045);
    const blocking = local && braced(u, t);
    const m = blocking
      ? "idle"
      : u.mode === "dead"
        ? "dead"
        : react
          ? "hit"
          : striking
            ? "attack"
            : u.mode === "attack"
              ? "idle"
              : u.mode;
    const swap =
      archer && u.swapUntil > t && !u.roll && !(u.casting > t) && m !== "dead";
    const pose = blocking
      ? null
      : u.roll
        ? ["klDodgeB", (t - u.roll.at) / 0.32]
        : swap
          ? [
              "drawWeapon",
              u.blade ? (t - u.swapAt) / 0.38 : 1 - (t - u.swapAt) / 0.38,
            ]
          : heroPose(u, t);
    const guard = hero && u.guard > t;
    const martial =
      hero && !elara && m !== "dead"
        ? m === "attack"
          ? "crownCut" + cut
          : m === "hit" && u.block
            ? "crownParry"
            : m === "idle"
              ? guard
                ? "swBlock"
                : age < 2.2 || hurt < 1.3 || u.mark != null
                  ? "crownReady"
                  : null
              : null
        : null;
    const clip =
      (blocking ? "swBlock" : pose?.[0]) ??
      martial ??
      ({
        dead: (prefix || "ar") + "Death",
        hit: (prefix || "ar") + (u.block && prefix === "sw" ? "Block" : "Hit"),
        walk: prefix
          ? prefix + (a.horse || (u.escort && pace(s, u) > 5.5) ? "Run" : "Jog")
          : "run",
        carry: u.bag?.[0] === 0 ? "carryLog" : "carryBasket",
        madeira: "chop",
        ouro: "mine",
        ferro: "mine",
        lavoura: "reap",
        build: "hammer",
        attack: {
          sp: "spThrust",
          sw: u.swing % 2 ? "swAttackH" : "swAttackV",
          ar: "arShoot",
        }[prefix],
      }[m] ||
        (prefix ? prefix + "Idle" : "idle"));
    if (u.kind === "hero" && u.team === 2) {
      if ((pose || elara) && !a.bow) a.equipBow();
    }
    const changed = a.last !== clip;
    if (changed) {
      if (!prefix) {
        const tool = {
          chop: "axe",
          mine: "pickaxe",
          reap: "sickle",
          hammer: "hammer",
        }[clip];
        a.equip(
          "main",
          tool || null,
          clip === "mine" || clip === "chop" ? "twoHandHeadR" : "rightFist",
        );
        a.equip(
          "carry",
          clip === "carryLog"
            ? "logs"
            : clip === "carryBasket"
              ? "basket"
              : null,
          clip === "carryLog" ? "shoulder" : "basket",
        );
      }
      a.last = clip;
    }
    const restart =
      (m === "attack" && a.hit !== u.hit) || (m === "hit" && a.hurt !== u.hurt);
    const speed = u.pirate
      ? u.leaving ? PIRATAS.fuga : PIRATAS.ida
      : prefix ? pace(s, u) : m === "carry" ? 3.1 : 3.65;
    if (local && m === "walk" && !pose) gait(a, u.runSpeed ?? speed, dt, elara);
    else
      a.play(clip, {
        restart,
        fade: dt
          ? m === "hit"
            ? 0.055
            : hero && m === "attack"
              ? 0.07
              : hero
                ? 0.105
                : 0.12
          : 0.001,
        timeScale: a.clipSpeed(clip) ? speed / a.clipSpeed(clip) : 1,
      });
    if (pose) a.sample(pose[1]);
    else if (m === "attack") {
      const impact = {
        arShoot: 0.7,
        swAttackH: 0.5,
        swAttackV: 0.52,
        spThrust: a.horse ? 0.44 : 0.42,
      }[clip];
      if (hero) {
        const contact = elara ? 0.7 : a.clip(clip).userData.events[0].u;
        a.sample(attackPhase(age, windup, contact, recovery));
      } else a.sample((impact * age) / windup);
      a.hit = u.hit;
    }
    if (!pose && m === "hit") a.sample(hurt / (hero ? 0.32 : 0.4));
    if (m === "dead") a.sample((t - u.since) / a.clipDuration(clip));
    a.nocked = pose
      ? u.team === 2 && !u.roll && pose[0] === "arShoot" && pose[1] < 0.7
      : ranged && m === "attack" && age > windup * 0.18 && age < windup;
    const root = a.horse?.root ?? a.root;
    const dest = v(u.x, w.h(u.x, u.z), u.z);
    if (
      !local &&
      dt &&
      u.prevX != null &&
      (u.prevX !== u.x || u.prevZ !== u.z) &&
      m !== "dead"
    ) {
      const k = Math.min(1, Math.max(0, (t - s.time) * 4));
      dest.x = T.MathUtils.lerp(u.prevX, u.x, k);
      dest.z = T.MathUtils.lerp(u.prevZ, u.z, k);
      dest.y = w.h(dest.x, dest.z);
    }
    // Abrigado na torre: em pé no alto, entre as ameias.
    if (u.tower != null && m !== "dead") {
      const top = objects.get(u.tower),
        deck = top?.userData.deck,
        b = s.sites[u.tower];
      // De pé na plataforma, no lugar marcado pela simulação.
      dest.x = u.x;
      dest.z = u.z;
      dest.y = (top?.position.y ?? w.h(b.x, b.z)) + (deck?.y ?? 7.4);
    }
    root.position.copy(dest);
    if (!a.horse && m !== "dead") hitMotion(root,u,t,w);
    const angle = Math.atan2(
      Math.sin(u.angle - root.rotation.y),
      Math.cos(u.angle - root.rotation.y),
    );
    if (local && !pose && (m === "walk" || m === "idle")) {
      bodyMotion(a, m === "walk" ? (u.runSpeed ?? speed) : 0, angle, dt);
    } else if (u.pirate && u.loading != null && !u.leaving && m === "idle") {
      const lift = 0.5 - 0.5 * Math.cos((t - u.loading) * 5.2);
      a.torso = { pitch: 0.32 * lift, roll: 0, yaw: 0.12 * lift };
    } else if (a.torso) {
      a.torso = undefined;
      a.effort = 0;
    }
    // Limite a rotação de meia-volta sem reduzir a resposta às curvas suaves.
    const turn =
      angle *
      (dt
        ? 1 - Math.exp(-dt * (local ? (striking ? 30 : 19) : 13))
        : local && a.facingSet
          ? 0
          : 1);
    a.facingSet = true;
    root.rotation.y +=
      local && dt && !striking && !pose
        ? Math.max(-22 * dt, Math.min(22 * dt, turn))
        : turn;
    let d = root.position.distanceTo(camera.position);
    // 2.0 • Guerra: orçamento de detalhe. Além dos mais próximos, versão média
    // e depois a silhueta leve (menos triângulos, sombras e animação).
    const rank = crowdRank?.get(u.id);
    if (rank != null) {
      const L = Avatar.lodCfg.lod;
      if (rank >= CROWD_LOD[1]) d = Math.max(d, L[1] + 1);
      else if (rank >= CROWD_LOD[0]) d = Math.max(d, L[0] + 1);
    }
    if (a.horse) {
      const h = a.horse;
      h.dead = m === "dead";
      if (u.hurt !== a.hurt && hurt < 0.4) h.react("flinch");
      h.setLod(d);
      h.update(dt, m === "walk" ? speed : 0, angle * 3, (x, z) => w.h(x, z));
      h.saddle(a.root.position, a.root.quaternion);
      a.root.position.addScaledVector(
        v(0, 1, 0).applyQuaternion(a.root.quaternion),
        -(a.rig.rest.get("hips")?.y ?? 0.95) * 0.98 * BALANCE.charScale,
      );
      if (h.dead) {
        const k = T.MathUtils.smoothstep(t - u.since, 0.48, 1.4);
        a.root.position.lerp(
          dest.add(v(1.5, 0, 0).applyAxisAngle(v(0, 1, 0), u.angle)),
          k,
        );
        a.root.rotation.set(0, u.angle, 0);
      }
    }
    const channel =
      pose &&
      [
        "tideCall",
        "tideDragon",
        "sandLift",
        "sandGrip",
        "sandBind",
        "falconCall",
      ].includes(pose[0]);
    const drawSword =
      archer &&
      (swap
        ? pose?.[1] >= 0.56
        : pose?.[0] === "voltDrive" ||
          pose?.[0] === "voltRush" ||
          (u.blade && pose?.[0] !== "arShoot"));
    if (a.bow && hero && u.team === 2)
      a.bowStowed =
        archer &&
        !!(blocking || channel || drawSword || (swap && pose?.[1] > 0.28));
    a.hurt = u.hurt;
    a.update(!dt && changed ? 0.082 : dt, d, local || !!u.escort, u.kind === "hero" || u.kind === "w");
    // A troca de distância pode redefinir os acessórios. A pose atual decide o que mostrar.
    if (hero) {
      if (archer) {
        a.bow.obj.visible = true;
        const drawn = !!drawSword && !channel;
        a.getSlot("main").visible = drawn;
        a.getSlot("shield").visible = !!blocking;
        a.getSlot("scabbard").visible = true;
        a.getSlot("sheathed").visible = !drawn;
      } else {
        const archery = u.team === 2 && !!pose;
        if (a.bow) a.bow.obj.visible = archery;
        for (const slot of ["main", "shield"]) {
          const part = a.getSlot(slot);
          if (part) part.visible = !channel && !archery;
        }
        if (u.team === 2) {
          a.getSlot("scabbard").visible = false;
          a.getSlot("sheathed").visible = false;
        }
      }
      if (local && ["voltDrive", "voltRush", "tideCut"].includes(pose?.[0]))
        trace(a, u, t, t - u.casting, true);
      else if (local && !elara)
        trace(a, u, t, age - windup, m === "attack" && !pose);
    }
    if (a.horse) {
      const h = a.horse;
      a.reins.mesh.visible = !h.dead;
      const inv = h.root.matrixWorld.clone().invert();
      const hand = a.inst.bones
        .get("grip_L")
        ?.getWorldPosition(v())
        .applyMatrix4(inv);
      if (hand)
        a.reins.update(
          h.bit(v()).applyMatrix4(inv),
          hand,
          hand,
          h.neckTop(v()).applyMatrix4(inv),
        );
    }
  }
  // Marca do herói do jogador (bloco A): sombra de contato curta e um brilho
  // dourado suave no chão. Fica sob os pés, com teste de profundidade, e nunca
  // se desenha sobre o corpo como a elipse 2D anterior.
  const groundTexture = (paint) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    paint(c.getContext("2d"));
    const tx = new T.CanvasTexture(c);
    tx.colorSpace = T.SRGBColorSpace;
    return tx;
  };
  const contactTex = groundTexture((g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(0,0,0,.62)");
    grad.addColorStop(0.45, "rgba(0,0,0,.34)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
  const haloTex = groundTexture((g) => {
    const grad = g.createRadialGradient(64, 64, 30, 64, 64, 63);
    grad.addColorStop(0, "rgba(255,214,120,0)");
    grad.addColorStop(0.62, "rgba(255,214,120,.18)");
    grad.addColorStop(0.8, "rgba(255,226,150,.85)");
    grad.addColorStop(0.9, "rgba(255,206,110,.32)");
    grad.addColorStop(1, "rgba(255,200,100,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
  const decal = (map, size, blending, order) => {
    const m = new T.Mesh(
      new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        blending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        toneMapped: false,
      }),
    );
    m.renderOrder = order;
    m.visible = false;
    scene.add(m);
    return m;
  };
  const contact = decal(contactTex, 2.6, T.NormalBlending, 1),
    halo = decal(haloTex, 3.3, T.AdditiveBlending, 2);
  const rimHero = new T.Color(1.0, 0.74, 0.38).multiplyScalar(0.62),
    rimThreat = new T.Color(1.0, 0.2, 0.1).multiplyScalar(0.55),
    rimNone = new T.Color(0, 0, 0),
    elementRim = {
      dragao: new T.Color(0.25, 0.85, 1.25),
      duplo: new T.Color(0.25, 0.85, 1.25),
      manto: new T.Color(1.15, 0.66, 0.24),
      mao: new T.Color(1.15, 0.66, 0.24),
      sepulcro: new T.Color(1.15, 0.66, 0.24),
      investida: new T.Color(0.6, 0.75, 1.6),
      raio: new T.Color(0.55, 0.55, 1.45),
    },
    haloTint = new T.Color();
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    $("overlay").width = innerWidth;
    $("overlay").height = innerHeight;
  }
  resize();
  window.addEventListener("resize", resize);
  function project(p, lift = 0) {
    const n = v(p.x, w.h(p.x, p.z) + lift, p.z).project(camera);
    return {
      x: (n.x + 1) * innerWidth * 0.5,
      z: (1 - n.y) * innerHeight * 0.5,
      visible:
        n.z < 1 && n.z > 0 && Math.abs(n.x) < 1.05 && Math.abs(n.y) < 1.05,
    };
  }
  function pick(x, y) {
    ray.setFromCamera(
      { x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 },
      camera,
    );
    // Marcha ao longo do raio entre o teto e o piso do relevo e refina por
    // bissecção: em encostas íngremes o toque cai no ponto visível do chão
    // (a iteração por planos oscilava e errava dezenas de metros).
    if (!reliefRange) {
      let lo = Infinity,
        hi = -Infinity;
      for (const k of w.height) {
        if (k < lo) lo = k;
        if (k > hi) hi = k;
      }
      reliefRange = [lo, hi];
    }
    const o = ray.ray.origin,
      d = ray.ray.direction;
    if (d.y > -1e-4) return null;
    const gap = (t) => {
      const x = o.x + d.x * t,
        z = o.z + d.z * t;
      if (Math.max(Math.abs(x), Math.abs(z)) > 319) return NaN;
      return o.y + d.y * t - w.h(x, z);
    };
    let a = Math.max(0, (reliefRange[1] + 0.5 - o.y) / d.y),
      end = (reliefRange[0] - 0.5 - o.y) / d.y;
    for (let t = a + 0.4; t <= end + 0.4; t += 0.4) {
      const g = gap(t);
      if (!(g <= 0)) {
        a = t;
        continue;
      }
      let b = t;
      for (let i = 0; i < 18; i++) {
        const m = (a + b) / 2;
        if (gap(m) > 0) a = m;
        else b = m;
      }
      const t2 = (a + b) / 2;
      return { x: o.x + d.x * t2, z: o.z + d.z * t2 };
    }
    return null;
  }
  let reliefRange = null;
  function hitSite(x, y) {
    ray.setFromCamera(
      { x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 },
      camera,
    );
    let best = Infinity,
      id;
    for (const [key, group] of objects) {
      if (!group.visible || !group.children[0].visible) continue;
      const hit = ray.intersectObject(group.children[0], false)[0];
      if (hit && hit.distance < best) {
        best = hit.distance;
        id = key;
      }
    }
    return id;
  }
  function panTo(p) {
    rts.centerOn(p.x, p.z);
  }
  let currentLayout,
    session,
    endTime = 0;
  const elements = criarCena(
    T,
    scene,
    (x, z) => w.h(x, z),
    // Bloco B: o efeito inimigo só aparece onde a visão alcança; o do
    // próprio reino é sempre desenhado (a decisão fica em elementFX).
    (p) => vision.visible(p),
    (id) => {
      const blade = actors.get(id)?.getSlot("main");
      if (!blade?.visible) return null;
      blade.updateWorldMatrix(true, false);
      return {
        base: v(0, 0.18, 0).applyMatrix4(blade.matrixWorld),
        tip: v(0, 0.89, 0).applyMatrix4(blade.matrixWorld),
      };
    },
    // Pontos do corpo para a reunião do elemento (mãos e ponta da flecha).
    (id) => {
      const a = actors.get(id);
      if (!a?.root.visible) return null;
      const bone = (n) => {
        const b = a.inst.bones.get(n);
        if (!b) return null;
        b.updateWorldMatrix(true, false);
        return v().setFromMatrixPosition(b.matrixWorld);
      };
      return {
        maoE: bone("hand_L"),
        maoD: bone("hand_R"),
        peito: bone("chest"),
        arco: a.bow?.obj.visible ? a.arrowTip(v()) : null,
        escudo: (() => {
          const sh = a.getSlot("shield");
          if (!sh?.visible) return null;
          sh.updateWorldMatrix(true, false);
          return v(0, 0, 0.08).applyMatrix4(sh.matrixWorld);
        })(),
      };
    },
  );
  // O herói local tem vida no retrato. Os demais têm a barra junto aos pés.
  let toned = null;
  const recessHall = new T.Color(0.78, 0.78, 0.8),
    recessBuilding = new T.Color(0.9, 0.9, 0.91);
  const unitColor = (u) => u.pirate ? (u.loot ? "#ffd069" : "#ff7662") : colors[u.team];
  // 1.17: recuperação fora de combate. Só um brilho claro que corre pela
  // parte cheia da barra (sem números, sem partículas sobre o soldado).
  function mendGlint(ctx, u, x, y, filled, h) {
    if (!u.mending || filled < 3) return;
    const k = ((performance.now() / 1100 + (u.id % 7) / 7) % 1) * (filled + 6) - 3;
    const g = ctx.createLinearGradient(x + k - 4, 0, x + k + 4, 0);
    g.addColorStop(0, "#ffffff00");
    g.addColorStop(0.5, "#eafff3b0");
    g.addColorStop(1, "#ffffff00");
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, filled, h);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(x + k - 4, y, 8, h);
    ctx.restore();
  }
  function lifeBar(ctx, u, top, life, ally, threat) {
    const color = unitColor(u);
    ctx.save();
    if (u.kind === "hero") {
      const w = 34,
        x = top.x - w / 2,
        y = top.z - 2;
      ctx.fillStyle = ally ? "#0d1a14e0" : "#2a0b08e8";
      ctx.fillRect(x - 1.5, y - 1.5, w + 3, 8);
      if (!ally) {
        ctx.strokeStyle = threat ? "#ff6a48" : "#a8362a";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x - 1.5, y - 1.5, w + 3, 8);
      }
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w * life, 5);
    } else {
      const w = ally ? 16 : 20,
        x = top.x - w / 2,
        y = top.z - 2;
      ctx.fillStyle = ally ? "#0d1a14c8" : "#2a0b08e0";
      ctx.fillRect(x - 1, y - 1, w + 2, 5);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w * life, 3);
      mendGlint(ctx, u, x, y, w * life, 3);
      if (!ally) {
        // losango do rival: forma além da cor
        ctx.beginPath();
        ctx.moveTo(x - 6, y + 1.5);
        ctx.lineTo(x - 3, y - 2);
        ctx.lineTo(x, y + 1.5);
        ctx.lineTo(x - 3, y + 5);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = threat ? "#ff8a5c" : "#2a0b08";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function draw(
    s,
    selection,
    circle,
    dt,
    acc = 0,
    aiming = false,
    manual = false,
    preview = null,
    placement = null,
  ) {
    const intro = document.body.classList.contains("first");
    if (session !== s) endTime = 0;
    else if (s.winner != null || s.teams[s.player].dead)
      endTime = Math.min(3, endTime + dt);
    trail.visible = false;
    const t = s.time + acc + endTime;
    if (!intro && document.getElementById("modal").hidden) refresh(s, false);
    else if (intro) refresh(s, true);
    if (intro) {
      camera.position.copy(focus).add(v(29, 40, 70));
      camera.lookAt(focus);
    } else {
      rts.apply();
      // 2.1 • Tremor curto no corte final e no aparar.
      const q = shake(performance.now());
      if (q) camera.position.add(v(q.x, q.y, q.z));
    }
    zoom = rts.distance;
    capital.update(dt);
    city?.update(s, dt, camera, (p) => intro || vision.visible(p));
    moon.update(s, t, dt, (p) => intro || p.team === s.player || vision.visible(p));
    wind(t, s);
    camera.updateMatrixWorld();
    sun.position.copy(focus).add(v(-64, 103, 52));
    sun.target.position.copy(focus);
    water.offset.x += dt * 0.009;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.textAlign = "center";
    ctx.font = "bold 12px system-ui";
    ruins.begin();
    if (session !== s || s.layout !== currentLayout) {
      currentLayout = s.layout;
      // 1.20 • Praças das aldeias ocupadas com a cor de quem venceu.
      for (let i = 0; i < 3; i++)
        capital.claim(i, s.occupation?.de?.includes(i) ? s.player : i);
      for (const [id, o] of objects) {
        const old = o.userData.site,
          b = s.sites[id];
        if (
          !b ||
          old.type !== b.type ||
          old.team !== b.team ||
          old.x !== b.x ||
          old.z !== b.z ||
          old.yaw !== b.yaw
        ) {
          scene.remove(o);
          capital.release(o);
          objects.delete(id);
        }
      }
    }
    for (const b of s.sites) {
      let o = objects.get(b.id);
      const ruin = b.destroyed != null && b.hp <= 0,
        age = t - b.destroyed;
      // 2.0 • Os monumentos do império ficam à vista depois de avistados.
      const landmark = city && b.team === city.empire && vision.seen(b);
      if ((!ruin && !b.ready && !b.started) || (!intro && !landmark && !vision.visible(b))) {
        if (o) o.visible = false;
        continue;
      }
      o = o || building(b);
      o.visible = true;
      if (ruin) ruins.show(b, age, w.h(b.x, b.z));
      const fall = ruin ? T.MathUtils.smoothstep(age, 0, 1.8) : 0;
      const camp = o.userData.camp;
      if (camp && !ruin) camp.update(b.progress, b.ready, t, o.position.y);
      o.scale.y = ruin
        ? 1 - 0.952 * fall
        : b.ready || camp
          ? 1
          : 0.08 + 0.92 * b.progress;
      o.rotation.z = ruin ? 0.065 * Math.sin(fall * Math.PI) : 0;
      o.position.z = b.z;
      o.position.x = b.x + (ruin && age < 1.7 ? 0.17 * Math.sin(age * 35) : 0);
      const damaged = t - b.hurt;
      if (!intro && ((ruin && age < 2.6) || damaged < 0.38)) {
        const life = ruin ? age / 2.6 : damaged / 0.38;
        ctx.save();
        for (let j = 0; j < (ruin ? 38 : 8); j++) {
          const r = b.w * (0.27 + life * 0.36),
            a = 2.4 * j;
          const q = project(
            { x: b.x + Math.cos(a) * r, z: b.z + Math.sin(a) * r },
            1 + life * (2 + (j % 7)),
          );
          ctx.globalAlpha = (1 - life) * 0.68;
          ctx.fillStyle = j % 3 === 0 ? "#7b6551" : "#dbc6a1";
          ctx.beginPath();
          ctx.arc(q.x, q.z, (ruin ? 7 : 2) * (1 + life * 3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (ruin) continue;
      const focused =
        s.teams[s.player].heroMode &&
        s.units.some(
          (u) => u.team === s.player && u.kind === "hero" && u.focus === b.id,
        );
      const isHall = b.type === "salao",
        res = tasks.includes(b.type);
      const p = project(b, o.userData.h * o.scale.y + 0.6);
      // 2.0 • Na cidade imperial só o palácio, os portões e o que está ferido.
      const quiet =
        city && b.team === city.empire && !isHall && !focused &&
        b.type !== "portao" && !(b.hp < (b.maxHp || b.hp));
      if (
        !quiet &&
        !document.body.classList.contains("first") &&
        p.visible &&
        (focused ||
          isHall ||
          b.started ||
          b.hp < 450 ||
          (b.team !== s.player && !res) ||
          (res && b.team === s.player))
      ) {
        const label = focused
          ? "◆ " + title[b.type] + " · " + Math.ceil(b.hp) + " PV"
          : b.started
            ? title[b.type] + " " + Math.floor(100 * b.progress) + "%"
            : isHall
              ? "♛ " + s.teams[b.team].name + "   " + Math.ceil(b.hp)
              : title[b.type] +
                (b.hp < 450 || (city && b.team === city.empire && b.hp < b.maxHp)
                  ? " • " + Math.ceil(b.hp) + " PV"
                  : "");
        let width = ctx.measureText(label).width + 20;
        ctx.fillStyle = "#101d22da";
        ctx.beginPath();
        ctx.roundRect(p.x - width / 2, p.z - 12, width, 23, 5);
        ctx.fill();
        if (focused) {
          ctx.strokeStyle = "#ffb24b";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = focused ? "#ffd188" : res ? "#ffe8b7" : colors[b.team];
        ctx.fillText(label, p.x, p.z + 4);
      }
    }

    nature(s, dt, t, intro);
    jewels(s,t,intro);
    arena.draw(s, dt, t, intro);
    const visibleActors = combatUnits(s);
    for (const [id, a] of actors)
      if (
        session !== s ||
        (s.tide?.id !== id &&
          !visibleActors.some((u) => u.id === id && u.kind === a.kind) &&
          !s.fallen.some((u) => u.id === id))
      ) {
        if (a.horse) {
          scene.remove(a.horse.root);
          a.horse.mesh.material[0].dispose();
          a.reins.mesh.geometry.dispose();
          a.horse.mesh.skeleton.dispose();
        }
        scene.remove(a.root);
        if (a.badge) {
          a.honors?.forEach((p) => {
            p.geometry.dispose();
            p.material.dispose();
          });
          a.badge.geometry.dispose();
          a.badge.material.map.dispose();
          a.badge.material.dispose();
        }
        a.inst.material.dispose();
        actors.delete(id);
      }
    session = s;
    for (const u of s.fallen) {
      const a = actors.get(u.id);
      if (a && !vision.visible(u)) {
        a.root.visible = false;
        if (a.horse) a.horse.root.visible = false;
      }
      if (a && a.root.visible) {
        animate(a, { ...u, mode: "dead" }, dt, t, s);
        a.root.position.y -= Math.max(0, s.time - u.since - 1.8) * 0.48;
      }
    }
    for (const arrow of s.strikes) {
      if (!arrow.travel || t < arrow.at - arrow.travel) continue;
      const target = arrow.hall
        ? s.sites[arrow.target]
        : arrow.target < 0
          ? pirateById(s, arrow.target) ?? s.events[-1 - arrow.target]?.guard
          : s.units.find((u) => u.id === arrow.target);
      const f = Math.min(1, 1 - (arrow.at - t) / arrow.travel);
      const path = (k) => {
        const point = {
          x: arrow.x + ((target?.x ?? arrow.tx) - arrow.x) * k,
          z: arrow.z + ((target?.z ?? arrow.tz) - arrow.z) * k,
        };
        const h =
          (arrow.mounted ? 4.25 : 2.48) * (1 - k) +
          k * (arrow.hall ? 5 : mounted(target?.kind) ? 3.3 : 1.77) +
          12 * k * (1 - k);
        return vision.visible(point) ? project(point, h) : null;
      };
      const p = path(f),
        tail = path(Math.max(0, f - 0.13));
      if (!p?.visible || !tail) continue;
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffe4a1";
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.z);
      ctx.lineTo(p.x, p.z);
      ctx.stroke();
    }
    const hits = [],
      occupied = [];
    if (!intro) drawMagic(ctx, project, vision, s, t, preview);
    if (!intro && s.teams[s.player]?.heroMode)
      drawBlade(
        ctx,
        project,
        s,
        t,
        s.units.find(
          (u) => u.kind === "hero" && u.team === s.player && u.hp > 0 && !u.water,
        ),
        (p) => vision.visible(p),
        performance.now(),
      );
    if (s.tide && !intro) {
      const u = s.tide,
        a = actors.get(u.id) || make(u);
      const p = project(u);
      a.root.visible = p.visible;
      if (p.visible) {
        animate(a, u, dt, t, s);
        const k = Math.min(1, (u.until - t) * 2, (t - u.born) * 4);
        a.inst.material.opacity = 0.8 * Math.max(0.1, k);
        if (a.inst.material.userData.flow)
          a.inst.material.userData.flow.value = 1 + t;
      }
    }
    if (!intro) drawBrush(ctx, s, project, vision, aiming, manual);
    const marked = new Set(
      s.units
        .filter((u) => u.team === s.player && u.mark != null)
        .map((u) => u.mark),
    );
    // Leitura do Modo Herói: quem é o herói do jogador e quem o ameaça agora.
    const heroMode = !intro && !!s.teams[s.player]?.heroMode;
    // No Modo Herói as construções recuam um pouco em brilho e saturação para
    // que heróis e soldados liderem a leitura; o Salão Real recua mais.
    if (toned !== heroMode) {
      toned = heroMode;
      occlusionMode(heroMode);
      for (const [k, { m }] of Object.entries(models)) {
        if (!m?.color || k.startsWith("05_")) continue;
        m.userData.base ??= m.color.clone();
        m.color.copy(m.userData.base);
        if (heroMode)
          m.color.multiply(
            k.endsWith("salao") ? recessHall : recessBuilding,
          );
      }
    }
    const mine = heroMode
      ? s.units.find(
          (u) =>
            u.kind === "hero" && u.team === s.player && u.hp > 0 && !u.water,
        )
      : null;
    const threats = new Set();
    // Ameaça imediata: corpo a corpo encostado, arqueiro voltado para o herói
    // dentro do alcance ou herói rival próximo. Usa só unidades já visíveis.
    if (mine)
      for (const u of s.units) {
        if (u.team === s.player || u.team < 0 || u.hp <= 0 || u.kind === "w")
          continue;
        const d = dist(u, mine);
        const ranged = u.kind === "ar" || u.kind === "ha";
        const facing =
          Math.cos(Math.atan2(mine.x - u.x, mine.z - u.z) - (u.angle || 0)) >
          0.82;
        if (
          (u.kind === "hero"
            ? d <= 12
            : ranged
              ? d <= 13 && facing && u.mode !== "walk"
              : d <= 4.6) &&
          vision.visible(u)
        )
          threats.add(u.id);
      }
    contact.visible = halo.visible = false;
    crowdRank = null;
    if (s.war && !intro) {
      const soldiers = visibleActors.filter((u) => u.kind !== "hero" && u.kind !== "w" && !u.escort && u.hp > 0);
      if (soldiers.length > CROWD_LOD[0]) {
        const cx = camera.position.x,
          cz = camera.position.z;
        soldiers.sort((p, q) => (p.x - cx) ** 2 + (p.z - cz) ** 2 - ((q.x - cx) ** 2 + (q.z - cz) ** 2));
        crowdRank = new Map(soldiers.map((u, i) => [u.id, i]));
      }
    }
    for (const u of visibleActors) {
      const p = project(u, 1),
        prev = actors.get(u.id);
      if (!p.visible || (!intro && !vision.visible(u))) {
        if (prev?.horse) prev.horse.root.visible = false;
        if (prev) prev.root.visible = false;
        continue;
      }
      const a = prev || make(u);
      a.root.visible = true;
      if (a.horse) a.horse.root.visible = true;
      animate(a, u, dt, t, s);
      if (a.crest) a.crest.visible = heroMode;
      const isMine = !!mine && u.id === mine.id;
      if (!u.water && a.inst.material.userData.rim) {
        const rim = a.inst.material.userData.rim.value.copy(
          isMine ? rimHero : threats.has(u.id) ? rimThreat : rimNone,
        );
        // Bloco B: durante a carga de uma técnica, o contorno do herói
        // ganha a cor do elemento e cresce até o instante de soltar.
        if (u.kind === "hero" && u.casting > t - 0.25) {
          const m = s.magic?.find(
            (m) => m.id === u.id && m.elemental && !m.done,
          );
          if (m) {
            const k =
              t < m.release
                ? Math.max(0, (t - m.born) / Math.max(0.1, m.release - m.born))
                : Math.max(0, 1 - (t - m.release) / 0.25);
            rim.lerp(elementRim[m.key] || rimNone, Math.min(1, k * k * 1.2));
          }
        } else if (u.sandWard > t && u.sandHP > 0)
          rim.lerp(elementRim.manto, 0.45);
      }
      const sel = selection.has(u.id),
        maxLife = u.pirate ? PIRATAS.vida : healthCap(s, u, stats[u.kind][0]),
        hurt = u.hp < maxLife,
        r = Math.max(5, (innerHeight / zoom) * 1.08);
      const visual = a.horse?.root.position || a.root.position;
      const pos = project(visual);
      if (document.body.classList.contains("first")) continue;
      const effect = braced(u, t)
        ? "guard"
        : ["heal", "guard", "weaken", "power", "haste", "scout"].find(
            (k) => u[k] > t,
          ) || (u.kind !== "w" && s.teams[u.team]?.heart > t ? "heart" : null);
      const glow = {
        heart: "#ffab41",
        heal: "#7bffba",
        guard: "#9eefff",
        weaken: "#df9aff",
        power: "#ff8763",
        haste: "#fff08a",
        scout: "#c1ecff",
      };
      if (u.pulse && t - u.pulse.at < 1) {
        const k = t - u.pulse.at;
        ctx.save();
        ctx.strokeStyle = glow[u.pulse.key];
        ctx.lineWidth = 3;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        for (let j = 0; j <= 48; j++) {
          const theta = (j * Math.PI) / 24,
            rad = k * Math.min(u.pulse.radius, 19);
          const q = project(
            {
              x: u.pulse.x + rad * Math.cos(theta),
              z: u.pulse.z + rad * Math.sin(theta),
            },
            0.22,
          );
          ctx.lineTo(q.x, q.z);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (isMine) {
        const g = a.horse?.root.position || a.root.position;
        contact.position.set(g.x, w.h(g.x, g.z) + 0.05, g.z);
        halo.position.copy(contact.position);
        halo.position.y += 0.01;
        halo.material.color.set(glow[effect] || "#ffffff");
        halo.material.opacity = effect ? 1 : 0.85;
        contact.visible = halo.visible = true;
      } else if (
        sel ||
        effect ||
        u.kind === "hero" ||
        (circle &&
          u.team === s.player &&
          u.kind === "w" &&
          !u.train &&
          dist(p, circle) <= circle.r)
      ) {
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.z, r, r * 0.68, 0, 0, Math.PI * 2);
        ctx.strokeStyle = glow[effect] || "#ffe17d";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const top = project(
        visual,
        BALANCE.charScale *
          (mounted(u.kind) ? 3.25 : u.kind === "hero" ? 2.48 : 2.08),
      );
      if (t - u.parried < 0.7) {
        ctx.save();
        ctx.font = "bold 12px system-ui";
        ctx.fillStyle = "#bafcff";
        ctx.strokeStyle = "#0b2030";
        ctx.lineWidth = 3;
        ctx.strokeText("Perfeito!", top.x, top.z - 24);
        ctx.fillText("Perfeito!", top.x, top.z - 24);
        ctx.restore();
      }
      if (u.damageAt != null && t - u.damageAt < 0.78) hits.push({ u, top });
      if (u.kind === "hero") occupied.push({ x: top.x, y: top.z - 5, w: 33 });
      // No Modo Herói o atordoamento do sepulcro já aparece como areia 3D.
      if (u.sand > t || (u.stun > t && !heroMode) || u.sprint > t) {
        const c = u.stun > t ? "#fff8ac" : u.sand > t ? "#ffb156" : "#92efff";
        ctx.save();
        ctx.strokeStyle = c;
        ctx.lineWidth = 1.8;
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          const a = t * 4 + j * 2.094;
          ctx.ellipse(p.x, p.z, 17, 7, 0, a, a + 1.3);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (u.pirate) {
        const x = Math.round(top.x) - 25, y = Math.round(top.z) - 11;
        ctx.fillStyle = u.loot ? "#ffce57" : "#e46751";
        ctx.fillRect(x - 1, y - 1, 15, 15);
        ctx.drawImage(pirateFlag, x, y, 13, 13);
        if (u.loading != null && !u.leaving) {
          ctx.fillStyle = "#ffce57";
          ctx.fillRect(x, y + 14, 13 * Math.min(1, Math.max(0, (t - u.loading) / PIRATAS.saque)), 2);
        }
      } else if (u.kind !== "w" && u.kind !== "hero" && !heroMode)
        ctx.drawImage(flags[u.team], top.x - 23, top.z - 10, 13, 17);
      if (isMine) {
        // Herói do jogador: sem nome (o retrato já o identifica). Nível e vida
        // ficam numa placa curta acima da cabeça.
        drawRank(ctx, u, t, pos, top, r, false);
        if (t - u.rewardAt < 1.2 || t - u.avoided < 0.65) {
          ctx.save();
          ctx.fillStyle = t - u.avoided < 0.65 ? "#89fff2" : "#ffda75";
          const text =
            t - u.avoided < 0.65 ? "Esquiva" : "+" + u.reward + " ouro";
          ctx.strokeStyle = "#12202e";
          ctx.lineWidth = 3;
          ctx.strokeText(text, top.x, top.z - 22);
          ctx.fillText(text, top.x, top.z - 22);
          ctx.restore();
        }
      } else if (u.kind === "hero" && heroMode) {
        // Modo Herói: o nome não ocupa a área do duelo. Longe, só o texto
        // curto acima da barra; perto (duelo), apenas um selo com o nível
        // colado à barra, na cor do reino.
        ctx.save();
        if (mine && dist(u, mine) < 12) {
          const bx = top.x - 24,
            by = top.z + 1;
          ctx.beginPath();
          ctx.moveTo(bx, by - 6);
          ctx.lineTo(bx + 6, by);
          ctx.lineTo(bx, by + 6);
          ctx.lineTo(bx - 6, by);
          ctx.closePath();
          ctx.fillStyle = "#0b1418";
          ctx.fill();
          ctx.strokeStyle = unitColor(u);
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = "#efe6d0";
          ctx.font = "bold 8px system-ui";
          ctx.fillText(String(u.level || "♛"), bx, by + 3);
        } else {
          ctx.font = "600 10px system-ui";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#0b1418d0";
          const label = (u.level ? u.level + " · " : "") + heroes[u.team];
          ctx.strokeText(label, top.x, top.z - 6);
          ctx.fillStyle = "#efe6d0";
          ctx.fillText(label, top.x, top.z - 6);
        }
        // Melhoria 6: preço discreto pela cabeça do herói rival.
        const head = u.team !== s.player ? bounty(s.teams[u.team]) : 0;
        if (head) {
          const hx = top.x + 34,
            hy = top.z + 1;
          ctx.beginPath();
          ctx.arc(hx - 9, hy - 3, 3.6, 0, 2 * Math.PI);
          ctx.fillStyle = "#ffc737";
          ctx.fill();
          ctx.font = "bold 9px system-ui";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#0b1418d0";
          ctx.strokeText(String(head), hx + 2, hy);
          ctx.fillStyle = "#ffe08a";
          ctx.fillText(String(head), hx + 2, hy);
        }
        ctx.restore();
        if (t - u.rewardAt < 1.2 || t - u.avoided < 0.65) {
          ctx.save();
          ctx.fillStyle = t - u.avoided < 0.65 ? "#89fff2" : "#ffda75";
          const text =
            t - u.avoided < 0.65 ? "Esquiva" : "+" + u.reward + " ouro";
          ctx.strokeStyle = "#12202e";
          ctx.lineWidth = 3;
          ctx.strokeText(text, top.x, top.z - 20);
          ctx.fillText(text, top.x, top.z - 20);
          ctx.restore();
        }
      } else if (u.kind === "hero") {
        ctx.fillStyle = "#171310dc";
        ctx.fillRect(top.x - 33, top.z - 20, 66, 17);
        ctx.fillStyle = "#ffde8c";
        ctx.fillText(
          (u.level ? u.level + " · " : "♛ ") + heroes[u.team],
          top.x,
          top.z - 7,
        );
        drawRank(ctx, u, t, pos, top, r, !heroMode);
        if (t - u.rewardAt < 1.2 || t - u.avoided < 0.65) {
          ctx.save();
          ctx.fillStyle = t - u.avoided < 0.65 ? "#89fff2" : "#ffda75";
          const text =
            t - u.avoided < 0.65 ? "Esquiva" : "+" + u.reward + " ouro";
          ctx.strokeStyle = "#12202e";
          ctx.lineWidth = 3;
          ctx.strokeText(text, top.x, top.z - 26);
          ctx.fillText(text, top.x, top.z - 26);
          ctx.restore();
        }
      }
      if(u.beastImpact && u.beastImpact.at===u.hurt) contactFx(ctx,project,u,t);
      else if (t - u.hurt < 0.27) {
        ctx.save();
        ctx.globalAlpha = 1 - (t - u.hurt) / 0.27;
        ctx.strokeStyle = u.block ? "#98e5ff" : "#ffb659";
        ctx.lineWidth = 2;
        for (let j = 0; j < 6; j++) {
          let d = (j * Math.PI) / 3,
            k = 5 + 50 * (t - u.hurt);
          ctx.beginPath();
          ctx.moveTo(p.x + k * Math.cos(d), p.z + k * Math.sin(d));
          ctx.lineTo(
            p.x + 1.55 * k * Math.cos(d),
            p.z + 1.55 * k * Math.sin(d),
          );
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = unitColor(u);
      if (marked.has(u.id)) {
        ctx.save();
        ctx.strokeStyle = "#ff9378";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.z, 1.28 * r, 0.76 * r, 0, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(top.x - 5, top.z - 11);
        ctx.lineTo(top.x, top.z - 6);
        ctx.lineTo(top.x + 5, top.z - 11);
        ctx.stroke();
        ctx.restore();
      }
      const life = Math.max(
        0,
        Math.min(1, u.hp / maxLife),
      );
      const foot = { x:pos.x, z:pos.z+Math.max(8,r*.82) };
      if (u.kind==="hero" && !u.water) {
        if (u.team === s.player) continue;
        const held=cargo(s,u);
        held.forEach((g,i)=>gemMarker(ctx,g,foot.x+25+11*i,foot.z,5));
      }
      if (heroMode) {
        if (u.kind==="hero" || u.pirate || hurt || marked.has(u.id) || threats.has(u.id)
          || sel || (u.damageAt != null && t-u.damageAt<4)) {
          lifeBar(ctx,u,foot,life,u.team===s.player,threats.has(u.id));
        }
      } else if (hurt || marked.has(u.id) || u.kind !== "w") {
        ctx.fillStyle = "#101922";
        ctx.fillRect(foot.x-10,foot.z-2,20,5);
        ctx.fillStyle = unitColor(u);
        ctx.fillRect(foot.x-9,foot.z-1,18*life,3);
        mendGlint(ctx,u,foot.x-9,foot.z-1,18*life,3);
      } else {
        ctx.beginPath();
        ctx.arc(foot.x,foot.z,2,0,Math.PI*2);
        ctx.fill();
      }
    }
    for (const { u, top } of hits) drawHit(ctx, u, top, t, occupied);
    if (circle) {
      ctx.beginPath();
      ctx.arc(circle.x, circle.z, circle.r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffda631e";
      ctx.fill();
      ctx.strokeStyle = "#ffdc80";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawPlot(placement);
    if (mine) {
      const g = actors.get(mine.id)?.root.position;
      aimOcclusion(
        renderer,
        camera,
        g ? v(g.x, g.y + 1.9, g.z) : null,
        (innerHeight / zoom) * 4.6,
      );
    } else aimOcclusion(renderer, camera, null);
    const glow = !intro && flash(performance.now());
    if (glow) {
      ctx.save();
      ctx.globalAlpha = 0.28 * glow.k;
      ctx.fillStyle = glow.tone;
      ctx.fillRect(0, 0, innerWidth, innerHeight);
      ctx.restore();
    }
    elements.desenhar(intro ? {} : s, t);
    renderer.render(scene, camera);
  }
  return {
    scene, // só leitura (inspeção de desempenho nos testes)
    camera,
    draw,
    adjustScale,
    portrait,
    showcase,
    showcaseActor: (team) => stages.get(team)?.a,
    hitSite,
    trees,
    hitTree: (p, target) => treeAt(trees, vision, project, p, target),
    hitDragon(x, y) {
      ray.setFromCamera(
        { x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 },
        camera,
      );
      return arena.hit(ray);
    },
    rts,
    vision,
    overlay,
    refresh,
    actors,
    project,
    pick,
    panTo,
    focus,
    get zoom() {
      return zoom;
    },
    zoomBy: (k) => rts.zoomTo(rts.zoomGoal + (k < 1 ? -0.5 : 0.5)),
  };
}
