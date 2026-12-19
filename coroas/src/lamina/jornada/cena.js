// Jornada — a região no navegador: terreno (malha em blocos com mistura de texturas por inclinação,
// trilha, bioma e margem), céu de floresta com neblina, sol com sombra que acompanha o herói,
// rio, riacho e cachoeira (kit de água), construções (kit de arquitetura, com pisos e colisores
// que entram na simulação), vegetação instanciada com vento (kit de vegetação), folhas caindo,
// capim perto do herói e as luzes das lanternas/fogueiras mais próximas.
import * as T from "three";
import { TRILHAS, ESCADARIA, CONSTRUCOES, RIO, RIACHO_ALTO, CACHOEIRA, PEDRAS_RIO, LIMITES } from "./regioes/floresta.js";
import { maisProximo, superficieRet } from "./terreno.js";
import { criarNavegacao } from "./navegacao.js";
import * as ARQ from "./kit/arquitetura.js";
import { loadWater, createRiver, createWaterfall, setWaterSun, createSplashes } from "./kit/agua.js";
import { loadVegetation, createFlora, createFallingLeaves, createGroundCover, FLORA_KINDS, WIND } from "./kit/vegetacao.js";

const BASE = import.meta.env.BASE_URL;
const asset = (p) => window.assetPath?.(p) ?? p;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------------------- terreno
async function texturas(anisotropy) {
  const tl = new T.TextureLoader();
  const tex = async (name) => {
    const t = await tl.loadAsync(asset(`${BASE}textures/${name}.webp`));
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = anisotropy;
    t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const [grass, forest, path, rock] = await Promise.all(["terrain_grass_albedo", "terrain_forest_albedo", "terrain_path_albedo", "terrain_rock_albedo"].map(tex));
  return { grass, forest, path, rock };
}

/** pesos por vértice: r = chão de floresta, g = trilha/terra, b = rocha, a = margem molhada */
function pesos(R, x, z, ny) {
  const T_ = R.terreno;
  let trilha = 0;
  for (const nos of Object.values(TRILHAS)) {
    const h = maisProximo(nos, x, z, 6);
    if (h) trilha = Math.max(trilha, 1 - smooth(1.1, 2.9, h.d));
  }
  const he = maisProximo(ESCADARIA, x, z, 5);
  if (he) trilha = Math.max(trilha, 0.8 * (1 - smooth(2, 3.6, he.d)));
  const y = T_.chao(x, z);
  const b = R.bioma(x, z, y);
  // floresta fechada (cedros, bambu) = chão de agulhas; clareiras e o alto = capim
  const clareira = 1 - smooth(22, 40, Math.hypot(x - 2, z - 4));
  const aldeia = 1 - smooth(18, 30, Math.hypot(x - 102, z - 32));
  const acamp = 1 - smooth(16, 26, Math.hypot(x - 98, z - 100));
  let floresta = Math.max(b.bam, z < -95 ? 0.85 : 0.55) * (1 - Math.max(clareira, aldeia * 0.8, b.alt * 0.5));
  floresta = Math.max(0, Math.min(1, floresta + (Math.sin(x * 0.07) * Math.cos(z * 0.06)) * 0.25));
  const rocha = smooth(0.82, 0.62, ny);
  const w = R.aguaEm(x, z);
  let margem = 0;
  if (w) margem = 1;
  else {
    const hr = maisProximo(RIO, x, z, 14);
    if (hr) {
      const half = (hr.a.w + (hr.b.w - hr.a.w) * hr.t) / 2;
      margem = 1 - smooth(half, half + 3.5, hr.d);
    }
  }
  trilha = Math.max(trilha, acamp * 0.55, aldeia * 0.3);
  return [floresta, trilha, rocha, margem];
}

function materialTerreno(tx) {
  const m = new T.MeshStandardMaterial({ roughness: 0.95, metalness: 0, vertexColors: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGrass: { value: tx.grass }, tForest: { value: tx.forest }, tPath: { value: tx.path }, tRock: { value: tx.rock } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 peso; varying vec4 vPeso; varying vec3 vWp; varying vec3 vWn;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvPeso = peso; vWp = (modelMatrix*vec4(transformed,1.)).xyz; vWn = normalize(mat3(modelMatrix)*objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D tGrass, tForest, tPath, tRock; varying vec4 vPeso; varying vec3 vWp; varying vec3 vWn;
        float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
        vec3 duas(sampler2D t, vec2 uv){ return mix(texture2D(t, uv).rgb, texture2D(t, uv*0.27+0.31).rgb, 0.35); }`,
      )
      .replace(
        "#include <map_fragment>",
        `vec2 uv = vWp.xz * 0.24;
        float n = vn(vWp.xz*0.08), n2 = vn(vWp.xz*0.55);
        vec3 g = duas(tGrass, uv) * mix(vec3(.82,.92,.72), vec3(1.05,1.0,.86), n);
        vec3 f = duas(tForest, uv*1.1) * vec3(.85,.8,.72);
        vec3 pa = duas(tPath, uv*0.9);
        // rocha triplanar (penhascos sem esticar)
        vec3 an = abs(normalize(vWn)); an /= (an.x+an.y+an.z);
        vec3 r = texture2D(tRock, vWp.zy*0.18).rgb*an.x + texture2D(tRock, vWp.xz*0.18).rgb*an.y + texture2D(tRock, vWp.xy*0.18).rgb*an.z;
        float wf = smoothstep(.2,.8, vPeso.r + (n2-.5)*.5);
        float wp = smoothstep(.25,.75, vPeso.g + (n2-.5)*.35);
        float wr = smoothstep(.3,.7, vPeso.b + (n-.5)*.3);
        vec3 c = mix(g, f, wf);
        c = mix(c, pa, wp);
        c = mix(c, r * vec3(.92,.95,.9), wr);
        // margem: terra molhada e escura
        c = mix(c, pa*vec3(.45,.42,.38), vPeso.a*.75);
        // musgo nas partes baixas da rocha e variação ampla
        c *= .86 + .28*vn(vWp.xz*0.021);
        diffuseColor.rgb *= c;`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(0.95, 0.55, vPeso.a*0.8);");
  };
  return m;
}

function criarMalhaTerreno(R, tx, { passo = 1.5, bloco = 64 } = {}) {
  const T_ = R.terreno, L = LIMITES;
  const mat = materialTerreno(tx);
  const group = new T.Group();
  group.name = "terreno";
  for (let bx = L.x0; bx < L.x1; bx += bloco)
    for (let bz = L.z0; bz < L.z1; bz += bloco) {
      const nx = Math.ceil(Math.min(bloco, L.x1 - bx) / passo), nz = Math.ceil(Math.min(bloco, L.z1 - bz) / passo);
      const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
      const pes = new Float32Array((nx + 1) * (nz + 1) * 4);
      for (let j = 0; j <= nz; j++)
        for (let i = 0; i <= nx; i++) {
          const x = Math.min(L.x1, bx + i * passo), z = Math.min(L.z1, bz + j * passo);
          const k = j * (nx + 1) + i;
          pos[k * 3] = x;
          pos[k * 3 + 1] = T_.chao(x, z);
          pos[k * 3 + 2] = z;
        }
      const idx = [];
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const nrm = geo.attributes.normal.array;
      for (let k = 0; k < pos.length / 3; k++) {
        const w = pesos(R, pos[k * 3], pos[k * 3 + 2], nrm[k * 3 + 1]);
        pes.set(w, k * 4);
      }
      geo.setAttribute("peso", new T.BufferAttribute(pes, 4));
      geo.computeBoundingSphere();
      const mesh = new T.Mesh(geo, mat);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  return group;
}

// ------------------------------------------------------------------------------- céu
function criarCeu() {
  const sky = new T.Mesh(
    new T.SphereGeometry(500, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { sun: { value: new T.Vector3(0.45, 0.5, -0.74).normalize() }, t: { value: 0 } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `varying vec3 vD; uniform vec3 sun; uniform float t;
        float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float h = clamp(vD.y, -0.2, 1.);
          vec3 low = vec3(.74,.79,.76), mid = vec3(.60,.70,.78), top = vec3(.36,.50,.68);
          vec3 c = mix(low, mid, smoothstep(0., .25, h));
          c = mix(c, top, smoothstep(.2, .8, h));
          float s = max(dot(vD, sun), 0.);
          c += vec3(1.,.88,.66) * pow(s, 12.) * .35 + vec3(1.,.95,.85) * pow(s, 600.) * 3.;
          // nuvens altas e finas
          vec2 q = vD.xz/(vD.y+.25)*1.4 + vec2(t*.004, 0.);
          float cl = vn(q*2.)*.6 + vn(q*5.)*.3 + vn(q*11.)*.1;
          c = mix(c, vec3(.92,.93,.92), smoothstep(.48,.8,cl)*smoothstep(.02,.25,h)*.7);
          gl_FragColor = vec4(c, 1.);
        }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/** raios de luz entre as árvores (cones aditivos bem suaves, perto do herói) */
function criarRaios(n = 7) {
  const g = new T.Group();
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { t: { value: 0 } },
    vertexShader: `varying vec2 vU; varying float vY; void main(){ vU = uv; vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vU; uniform float t; void main(){
      float a = (1.-abs(vU.x-.5)*2.); a = a*a; a *= smoothstep(0.,.35,vU.y)*smoothstep(1.,.6,vU.y);
      gl_FragColor = vec4(vec3(1.,.93,.74), a*.075*(0.8+0.2*sin(t*.6+vU.y*3.))); }`,
    side: T.DoubleSide,
  });
  for (let i = 0; i < n; i++) {
    const m = new T.Mesh(new T.PlaneGeometry(2.2 + Math.random() * 2.5, 26), mat);
    m.userData.off = [(Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50];
    g.add(m);
  }
  return { group: g, mat };
}

// ------------------------------------------------------------------------------- construções
const CONSTRUTOR = {
  restShrine: ARQ.restShrine, stoneLantern: ARQ.stoneLantern, archedBridge: ARQ.archedBridge, toriiGate: ARQ.toriiGate,
  stoneStairs: ARQ.stoneStairs, templeHall: ARQ.templeHall, bellTower: ARQ.bellTower, buddhaStatue: ARQ.buddhaStatue,
  smallShrine: ARQ.smallShrine, caveAltar: ARQ.caveAltar, minkaHouse: ARQ.minkaHouse, well: ARQ.well,
  ricePaddyAbandoned: ARQ.ricePaddyAbandoned, woodenFence: ARQ.woodenFence, woodenCart: ARQ.woodenCart, tent: ARQ.tent,
  campfire: ARQ.campfire, weaponRack: ARQ.weaponRack, crateStack: ARQ.crateStack, watchTower: ARQ.watchTower,
  bannerPole: ARQ.bannerPole, dojoGate: ARQ.dojoGate, stoneWall: ARQ.stoneWall, dojo: ARQ.dojo,
  jizo: (p) => ARQ.buddhaStatue({ ...p, kind: "jizo" }),
};

function paraMundo(c, base, lx, lz) {
  const co = Math.cos(c.rot ?? 0), si = Math.sin(c.rot ?? 0);
  return [c.x + lx * co + lz * si, c.z - lx * si + lz * co];
}

/** Monta as construções; troca as pegadas aproximadas pelos colisores do kit e registra os pisos. */
function criarConstrucoes(R, group) {
  const T_ = R.terreno;
  const pecas = [];
  const luzes = [];
  const animadas = [];
  const feitas = new Set();
  const add = (obj, c, base) => {
    obj.position.set(c.x, base, c.z);
    obj.rotation.y = c.rot ?? 0;
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    group.add(obj);
    pecas.push({ obj, x: c.x, z: c.z, r: 30 });
    const u = obj.userData;
    for (const l of u.lights ?? []) {
      const [x, z] = paraMundo(c, base, l.x, l.z);
      luzes.push({ x, y: base + l.y, z, color: l.color, intensity: l.intensity, flicker: l.flicker });
    }
    if (u.update) animadas.push({ obj, update: u.update, x: c.x, z: c.z });
    return obj;
  };
  const colisores = (obj, c, dono) => {
    for (const k of obj.userData.colliders ?? []) {
      if (k.type === "circle") {
        const [x, z] = paraMundo(c, 0, k.x, k.z);
        T_.obstaculos.push({ x, z, r: k.r, kind: c.tipo, dono, kit: true });
      } else {
        const [x1, z1] = paraMundo(c, 0, k.x1, k.z1), [x2, z2] = paraMundo(c, 0, k.x2, k.z2);
        T_.paredes.push({ x1, z1, x2, z2, r: k.r, dono, kit: true });
      }
    }
  };
  const pisos = (obj, c, base) => {
    const u = obj.userData;
    if (!u.heightAt) return;
    const box = new T.Box3().setFromObject(obj);
    const co = Math.cos(c.rot ?? 0), si = Math.sin(c.rot ?? 0);
    T_.addSuperficie({
      caixa: [box.min.x, box.min.z, box.max.x, box.max.z],
      alturaEm(x, z) {
        const dx = x - c.x, dz = z - c.z;
        const lx = dx * co - dz * si, lz = dx * si + dz * co;
        const h = u.heightAt(lx, lz);
        return h === null || h === undefined ? null : base + h;
      },
    });
  };
  for (const c of CONSTRUCOES) {
    const dono = c.id ?? c.tipo;
    if (c.tipo === "palisadeRing") {
      // paliçada em anel: segmentos retos do kit (as paredes aproximadas da simulação ficam)
      const n = 28;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
        const gap = (g) => Math.abs(Math.atan2(Math.sin(am - g), Math.cos(am - g))) < 0.2;
        if (gap(c.portao) || gap(c.brecha)) continue;
        const x = c.x + Math.sin(am) * c.r, z = c.z + Math.cos(am) * c.r;
        const len = 2 * c.r * Math.sin(Math.PI / n) + 0.15;
        const obj = ARQ.palisade({ length: len, seed: 160 + i });
        add(obj, { x, z, rot: am + Math.PI / 2 }, T_.chao(x, z) - 0.1);
      }
      continue;
    }
    const fn = CONSTRUTOR[c.tipo];
    if (!fn) continue;
    let p = c.p ?? {};
    let base = T_.chao(c.x, c.z) - 0.04;
    let cc = c;
    if (c.tipo === "stoneStairs" && c.escada) {
      // escada do caminho até o terraço do templo
      const E = c.escada, dx = E.bx - E.ax, dz = E.bz - E.az, len = Math.hypot(dx, dz);
      const steps = Math.max(2, Math.round((E.y1 - E.y0) / 0.18));
      p = { steps, rise: (E.y1 - E.y0) / steps, run: len / steps, width: E.hw * 2, moss: 0.7 };
      cc = { ...c, x: E.ax, z: E.az, rot: Math.atan2(-dx, -dz) };
      base = E.y0;
    }
    if (c.tipo === "archedBridge") base = 5.05 - 0.22;
    const obj = fn({ seed: Math.abs(Math.round(c.x * 7 + c.z * 13)) % 997, ...p });
    add(obj, cc, base);
    if (c.tipo !== "stoneStairs" && c.tipo !== "archedBridge") pisos(obj, cc, base);
    if (c.tipo !== "archedBridge") {
      feitas.add(dono);
      colisores(obj, cc, dono);
    }
  }
  // lances da Escadaria dos Espíritos (as superfícies já estão na simulação)
  for (let i = 0; i < ESCADARIA.length - 1; i++) {
    const a = ESCADARIA[i], b = ESCADARIA[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    const x0 = a.x + ux * 2, z0 = a.z + uz * 2, l = len - 4;
    const steps = Math.max(2, Math.round((b.y - a.y) / 0.18));
    const obj = ARQ.stoneStairs({ steps, rise: (b.y - a.y) / steps, run: l / steps, width: 3.8, moss: 0.75, seed: 300 + i });
    add(obj, { x: x0, z: z0, rot: Math.atan2(-dx, -dz) }, a.y);
    // patamar de pedra
    const lajes = new T.Mesh(new T.BoxGeometry(4.4, 0.5, 4.4), lajeMat());
    lajes.position.set(a.x, a.y - 0.24, a.z);
    lajes.rotation.y = Math.atan2(dx, dz);
    lajes.receiveShadow = lajes.castShadow = true;
    group.add(lajes);
  }
  const fim = ESCADARIA[ESCADARIA.length - 1];
  const laje = new T.Mesh(new T.BoxGeometry(4.8, 0.5, 4.8), lajeMat());
  laje.position.set(fim.x, fim.y - 0.24, fim.z);
  laje.receiveShadow = true;
  group.add(laje);
  // pegadas aproximadas trocadas pelos colisores do kit
  T_.obstaculos = T_.obstaculos.filter((o) => o.kit || !o.dono || !feitas.has(o.dono));
  T_.paredes = T_.paredes.filter((s) => s.kit || !s.aprox || !feitas.has(s.dono));
  T_.indexar();
  return { pecas, luzes, animadas };
}
let _laje;
function lajeMat() {
  return (_laje ??= new T.MeshStandardMaterial({ color: 0x6f6d66, roughness: 0.95 }));
}

// ------------------------------------------------------------------------------- água
function criarAgua(R, group) {
  const T_ = R.terreno;
  const pts = (lst) => lst.map((p) => ({ x: p.x, z: p.z, w: p.w, y: p.y, depth: p.fundo, flow: p.flow, rapids: p.rapids }));
  const rio = createRiver({ points: pts(RIO), heightAt: (x, z) => T_.chao(x, z), opts: { rocks: PEDRAS_RIO.map(([x, z, r]) => ({ x, z, r })) } });
  const alto = createRiver({ points: pts(RIACHO_ALTO), heightAt: (x, z) => T_.chao(x, z) });
  const C = CACHOEIRA;
  const queda = createWaterfall({ top: C.topo, bottom: C.base, width: C.largura });
  const respingos = createSplashes({ max: 96 });
  group.add(rio.object, alto.object, queda.object, respingos.object);
  return { rio, alto, queda, respingos, aguas: [rio, alto, queda] };
}

// ------------------------------------------------------------------------------- vegetação
// até onde cada espécie é desenhada (m): árvores grandes longe, sub-bosque só perto
const LONGE = { cedar: 230, cedarYoung: 190, pine: 200, maple: 190, bamboo: 170, shrub: 90, mossRock: 105, log: 80, stump: 70, fern: 62, grassTall: 55, flowers: 48, reeds: 60 };
function criarVegetacao(R, group, quality) {
  const V = R.vegetacao;
  const floras = [];
  if (!V) return floras;
  for (const kind of Object.keys(V)) {
    if (kind === "colisores" || !V[kind]?.length || !FLORA_KINDS.includes(kind)) continue;
    let lst = V[kind];
    // celular: menos sub-bosque
    if (!quality && ["fern", "grassTall", "flowers", "shrub", "reeds"].includes(kind)) lst = lst.filter((_, i) => i % 2 === 0);
    const f = createFlora(kind, lst, { cell: kind === "cedar" || kind === "cedarYoung" || kind === "pine" ? 64 : 40, colliders: false, farShadows: false });
    group.add(f.object);
    // corte por distância (a neblina já esconde o longe): só as células perto vão para a GPU
    f.longe = LONGE[kind] ?? 120;
    f.celulas = [];
    f.object.traverse((o) => {
      if (!o.isInstancedMesh) return;
      if (!o.boundingSphere) o.computeBoundingSphere();
      f.celulas.push(o);
    });
    floras.push(f);
  }
  return floras;
}

// ------------------------------------------------------------------------------- montagem
/**
 * Monta a cena da região. `R` = criarFloresta() (a simulação usa o mesmo objeto: os pisos e
 * colisores das construções entram no terreno dela aqui).
 */
export async function criarCena(scene, R, { quality = 1, anisotropy = 4, onProgress = () => {} } = {}) {
  const group = new T.Group();
  group.name = "jornada";
  group.visible = false;
  scene.add(group);
  onProgress("texturas");
  const [tx] = await Promise.all([texturas(anisotropy), loadWater({ anisotropy }), loadVegetation({ anisotropy })]);
  onProgress("terreno");
  const terreno = criarMalhaTerreno(R, tx, { passo: quality ? 1.25 : 2 });
  group.add(terreno);
  const ceu = criarCeu();
  group.add(ceu);
  onProgress("construções");
  const arq = criarConstrucoes(R, group);
  // a navegação precisa dos colisores novos
  R.nav = criarNavegacao(R.terreno);
  onProgress("água");
  const agua = criarAgua(R, group);
  onProgress("vegetação");
  const floras = criarVegetacao(R, group, quality);

  // luz: manhã nublada de floresta (sol baixo e morno, céu frio)
  const hemi = new T.HemisphereLight(0xb8c8d8, 0x7a7658, 1.2);
  group.add(hemi);
  const sun = new T.DirectionalLight(0xffe2b8, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality ? 2048 : 1024, quality ? 2048 : 1024);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -34;
  sc.right = sc.top = 34;
  sc.near = 1;
  sc.far = 160;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  group.add(sun, sun.target);
  const SUN_DIR = new T.Vector3(0.45, 0.5, -0.74).normalize();
  setWaterSun({ direction: SUN_DIR, color: new T.Color(0xffe2b8), intensity: 2.4 });
  const raios = criarRaios(quality ? 8 : 4);
  group.add(raios.group);

  // folhas caindo: bordo vermelho no dojo e na escadaria; folhas secas nos cedros
  const folhas = [
    createFallingLeaves({ center: { x: 22, y: 55, z: 188 }, radius: 30, height: 14, count: quality ? 260 : 120, color: "red" }),
    createFallingLeaves({ center: { x: 16, y: 34, z: 120 }, radius: 26, height: 14, count: quality ? 180 : 80, color: "red" }),
    createFallingLeaves({ center: { x: 64, y: 12, z: -22 }, radius: 24, height: 12, count: quality ? 120 : 60, color: "red" }),
  ];
  for (const f of folhas) group.add(f.object);
  // capim baixo perto do herói (segue a câmera)
  let capim = null;
  try {
    capim = createGroundCover({
      heightAt: (x, z) => R.terreno.chao(x, z),
      maskAt: (x, z) => {
        if (R.aguaEm(x, z) || R.terreno.bloqueado(x, z)) return 0;
        for (const nos of Object.values(TRILHAS)) {
          const h = maisProximo(nos, x, z, 3);
          if (h && h.d < 1.6) return 0;
        }
        return 1;
      },
      density: quality ? 1 : 0.45,
      radius: quality ? 24 : 16,
      kinds: ["grass", "flowers", "fern"],
    });
    group.add(capim.object);
  } catch (e) {
    console.warn("capim", e);
  }

  // luzes pontuais: as 4 mais próximas do herói (lanternas acesas, fogueiras, santuários)
  const pool = [];
  for (let i = 0; i < (quality ? 4 : 2); i++) {
    const l = new T.PointLight(0xffa860, 0, 14, 1.8);
    group.add(l);
    pool.push(l);
  }
  let luzT = 0;

  const fog = new T.FogExp2(0xaab8b4, quality ? 0.0085 : 0.011);
  const bg = new T.Color(0xaab8b4);
  let antes = null;
  const _v = new T.Vector3();

  return {
    group,
    sun,
    agua,
    ativar(on) {
      if (on === group.visible && antes !== null) return;
      group.visible = on;
      if (on) {
        antes = { fog: scene.fog, bg: scene.background };
        // (as vistas da arena mexem na cor da neblina da cena: volta às cores da floresta)
        fog.color.setHex(0xaab8b4);
        bg.setHex(0xaab8b4);
        scene.fog = fog;
        scene.background = bg;
      } else if (antes) {
        scene.fog = antes.fog;
        scene.background = antes.bg;
      }
    },
    /** foco = posição do herói (absoluta) */
    update(t, dt, camera, foco) {
      // sombra acompanha o herói
      sun.position.set(foco.x + SUN_DIR.x * 80, foco.y + SUN_DIR.y * 80, foco.z + SUN_DIR.z * 80);
      sun.target.position.set(foco.x, foco.y, foco.z);
      ceu.position.copy(camera.position);
      ceu.material.uniforms.t.value = t;
      raios.mat.uniforms.t.value = t;
      for (const m of raios.group.children) {
        const [ox, oz] = m.userData.off;
        const x = foco.x + ox, z = foco.z + oz;
        m.position.set(x, R.terreno.chao(x, z) + 11, z);
        m.rotation.set(0.38, Math.atan2(camera.position.x - x, camera.position.z - z), 0.18);
      }
      for (const a of agua.aguas) a.update(t, camera, sun);
      agua.respingos.update(dt);
      const viewer = { x: camera.position.x, z: camera.position.z };
      for (const f of floras) {
        f.update(t, WIND, viewer);
        const L2 = f.longe;
        for (const m of f.celulas) {
          const c = m.boundingSphere.center;
          const d = Math.hypot(c.x - viewer.x, c.z - viewer.z) - m.boundingSphere.radius;
          m.visible = m.count > 0 && d < L2;
        }
      }
      for (const f of folhas) f.update(t, dt, WIND);
      capim?.update(t, WIND, foco.x, foco.z);
      for (const p of arq.pecas) p.obj.visible = (p.x - foco.x) ** 2 + (p.z - foco.z) ** 2 < 230 * 230;
      for (const a of arq.animadas) if ((a.x - foco.x) ** 2 + (a.z - foco.z) ** 2 < 70 * 70) a.update(t);
      if ((luzT -= dt) <= 0) {
        luzT = 0.4;
        const perto = arq.luzes.map((l) => [l, (l.x - foco.x) ** 2 + (l.z - foco.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, pool.length);
        pool.forEach((L, i) => {
          const q = perto[i];
          if (!q || q[1] > 45 * 45) {
            L.intensity = 0;
            L.userData.l = null;
            return;
          }
          L.userData.l = q[0];
          L.position.set(q[0].x, q[0].y, q[0].z);
          L.color.set(q[0].color ?? 0xffa860);
        });
      }
      for (const L of pool) {
        const l = L.userData.l;
        if (!l) continue;
        const base = Math.min(8, (l.intensity ?? 3) * 1.6);
        L.intensity = l.flicker ? base * (0.8 + 0.2 * Math.sin(t * 13 + l.x) * Math.sin(t * 5.3 + l.z)) : base;
      }
      void _v;
    },
    /** respingos ao andar na água rasa */
    pisarAgua(x, z, n = 6) {
      const w = R.aguaEm(x, z);
      if (w) agua.respingos.emit(x, w.y, z, n);
    },
  };
}
