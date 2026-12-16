// Catapulta de cerco (mangonela de torção), trazida do jogo da aldeia e adaptada ao
// Três Coroas: mesmas medidas e mecanismo (quadro de vigas sobre quatro rodas maciças,
// montantes com o feixe de cordas torcidas, braço com colher, batente acolchoado, sarilho
// e cesto de pedras), com os materiais das nossas torres e a identidade do reino —
// almofada no pano do reino, cubos e aros no metal do reino e estandarte com o brasão.
// Só a vista: a regra de cerco da grande guerra (2.0) fica na simulação.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cloth, flags } from "./heraldry.js";

// Metal de acabamento por reino (o mesmo das torres de defesa).
const TRIM = [0xd6ae56, 0xb0743c, 0xc9ccd4];
const TILE = 1.2;
// Ângulo do braço (giro em x a partir de +z): armado deitado para trás; disparado no batente.
const COCKED = Math.PI - 0.12,
  FIRED = 2 * Math.PI - 0.98;
const _q = new T.Quaternion(),
  _e = new T.Euler(),
  ONE = new T.Vector3(1, 1, 1);
const M = (x, y, z, ry = 0, rx = 0, rz = 0) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), ONE);

// Caixa com UV em metros (a textura não estica nas vigas compridas).
function box(w, h, d) {
  const g = new T.BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv"),
    span = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
  for (let f = 0; f < 6; f++)
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * span[f][0]) / TILE, (uv.getY(i) * span[f][1]) / TILE);
    }
  return g;
}
function tube(r, h, seg, open = false) {
  const g = new T.CylinderGeometry(r, r, h, seg, 1, open);
  const uv = g.getAttribute("uv"),
    c = Math.PI * 2 * r;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * c) / TILE, (uv.getY(i) * h) / TILE);
  return g;
}

// Conjunto de geometrias por material (fundidas depois, uma malha por material).
class Kit {
  constructor() {
    this.parts = {};
  }
  add(k, g, m) {
    if (m) g.applyMatrix4(m);
    (this.parts[k] ??= []).push(g.index ? g.toNonIndexed() : g);
  }
  box(k, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
    this.add(k, box(w, h, d), M(x, y, z, ry, rx, rz));
  }
}

function kits() {
  const base = new Kit();
  // longarinas e travessas
  for (const sx of [-0.72, 0.72]) base.box("timber", 0.22, 0.26, 4.6, sx, 0.72, 0);
  for (const z of [-2.1, -0.9, 0.6, 2.1]) base.box("timber", 1.66, 0.2, 0.22, 0, 0.74, z);
  // montantes do feixe, escoras e travessa superior
  for (const sx of [-0.62, 0.62]) {
    base.box("timber", 0.24, 1.5, 0.3, sx, 1.55, -0.1);
    base.box("timber", 0.16, 0.16, 1.6, sx, 1.25, 0.55, 0, 0.75);
    // chapas do reino nas juntas
    base.box("trim", 0.27, 0.07, 0.33, sx, 2.05, -0.1);
    base.box("trim", 0.27, 0.07, 0.33, sx, 1.05, -0.1);
  }
  base.box("timber", 1.5, 0.22, 0.26, 0, 2.28, -0.1);
  // batente com almofada no pano do reino
  base.box("timber", 1.4, 0.26, 0.3, 0, 2.05, 0.92);
  base.box("pad", 0.6, 0.22, 0.16, 0, 2.06, 0.74);
  // feixe de cordas (eixo do braço) e cubos de ferro com alavancas
  base.add("rope", tube(0.2, 1.1, 14).rotateZ(Math.PI / 2), M(0, 0.92, -0.1));
  for (const sx of [-0.84, 0.84]) {
    base.add("trim", tube(0.24, 0.1, 14).rotateZ(Math.PI / 2), M(sx, 0.92, -0.1));
    base.box("iron", 0.06, 0.06, 0.7, sx * 1.06, 0.92, -0.1, 0, 0.5);
  }
  // sarilho atrás (armação)
  for (const sx of [-0.55, 0.55]) base.box("timber", 0.14, 0.6, 0.14, sx, 1.0, -1.85);
  base.add("timber", tube(0.11, 1.2, 10).rotateZ(Math.PI / 2), M(0, 1.2, -1.85));
  base.box("timber", 0.06, 0.06, 0.9, 0.66, 1.2, -1.85);
  base.box("timber", 0.06, 0.06, 0.9, -0.66, 1.2, -1.85, 0, Math.PI / 2);
  // corda do sarilho ao braço
  base.add("rope", tube(0.025, 1.6, 6).rotateX(Math.PI / 2 - 0.25), M(0, 1.1, -1.1));
  // eixos e lança de reboque
  for (const z of [-1.55, 1.45]) base.add("iron", tube(0.06, 1.9, 8).rotateZ(Math.PI / 2), M(0, 0.48, z));
  base.box("timber", 0.12, 0.12, 1.4, 0, 0.62, 2.85, 0, -0.1);
  base.box("timber", 0.9, 0.1, 0.1, 0, 0.58, 3.5);
  // cesto de pedras de reserva na traseira
  base.box("plank", 0.6, 0.3, 0.5, 0.35, 0.98, -2.25);
  for (let i = 0; i < 4; i++)
    base.add(
      "stone",
      new T.IcosahedronGeometry(0.17, 0),
      M(0.22 + (i % 2) * 0.26, 1.2, -2.35 + Math.floor(i / 2) * 0.22, i),
    );
  // mastro do estandarte (o pano é um plano à parte, com o brasão)
  base.add("timber", tube(0.035, 2.6, 6), M(-0.72, 2.05, -2.05));
  base.add("trim", new T.SphereGeometry(0.07, 8, 6), M(-0.72, 3.38, -2.05));

  const wheel = new Kit();
  wheel.add("timber", tube(0.48, 0.18, 16).rotateZ(Math.PI / 2));
  // aro de ferro só na banda de rodagem (a madeira e os raios ficam à vista)
  wheel.add("iron", tube(0.5, 0.19, 16, true).rotateZ(Math.PI / 2));
  for (const sx of [-0.095, 0.095]) wheel.add("iron", new T.RingGeometry(0.46, 0.5, 16).rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2), M(sx, 0, 0));
  for (let i = 0; i < 3; i++) wheel.box("timber", 0.2, 0.08, 0.9, 0, 0, 0, 0, (i / 3) * Math.PI);
  wheel.add("trim", tube(0.13, 0.24, 10).rotateZ(Math.PI / 2));

  // braço com colher (pivô no feixe)
  const arm = new Kit();
  arm.box("timber", 0.2, 0.2, 3.1, 0, 0, 1.45);
  arm.box("iron", 0.24, 0.24, 0.12, 0, 0, 0.6);
  arm.box("iron", 0.24, 0.24, 0.12, 0, 0, 1.8);
  arm.add(
    "plank",
    new T.SphereGeometry(0.32, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(Math.PI),
    M(0, 0.16, 2.95),
  );
  return { base, wheel, arm };
}

/**
 * Fábrica de catapultas. `tex` traz as texturas já carregadas: { wood, woodNormal, stone }.
 * Cada catapulta devolve { root, arm, wheels, pose(armado, giroRodas) }:
 *  armado 1 = braço deitado para trás pronto para o tiro; 0 = no batente (disparou).
 */
export function catapultFactory(tex) {
  const k = kits();
  const wood = tex.wood?.clone();
  if (wood) {
    wood.wrapS = wood.wrapT = T.RepeatWrapping;
    wood.colorSpace = T.SRGBColorSpace;
    wood.needsUpdate = true;
  }
  const woodN = tex.woodNormal?.clone();
  if (woodN) {
    woodN.wrapS = woodN.wrapT = T.RepeatWrapping;
    woodN.needsUpdate = true;
  }
  const shared = {
    timber: new T.MeshStandardMaterial({ map: wood, normalMap: woodN, color: 0xc09a74, roughness: 0.86 }),
    plank: new T.MeshStandardMaterial({ map: wood, normalMap: woodN, color: 0xd2ae86, roughness: 0.84 }),
    iron: new T.MeshStandardMaterial({ color: 0x3e4046, metalness: 0.6, roughness: 0.5 }),
    rope: new T.MeshStandardMaterial({ color: 0xb59c66, roughness: 1 }),
    stone: new T.MeshStandardMaterial({ map: tex.stone, color: 0xb0aa9c, roughness: 0.95, flatShading: true }),
  };
  const byTeam = new Map();
  const mats = (team) => {
    if (!byTeam.has(team)) {
      const flag = new T.CanvasTexture(flags[team] ?? flags[0]);
      flag.colorSpace = T.SRGBColorSpace;
      byTeam.set(team, {
        ...shared,
        trim: new T.MeshStandardMaterial({ color: TRIM[team] ?? TRIM[0], metalness: 0.55, roughness: 0.42 }),
        pad: new T.MeshStandardMaterial({ color: cloth[team] ?? cloth[0], roughness: 0.92 }),
        flag: new T.MeshStandardMaterial({ map: flag, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.9 }),
      });
    }
    return byTeam.get(team);
  };
  // Geometrias fundidas uma vez; cada catapulta só cria as malhas.
  const geo = {};
  for (const [name, kit] of Object.entries(k))
    geo[name] = Object.fromEntries(Object.entries(kit.parts).map(([m, l]) => [m, mergeGeometries(l)]));
  const flagGeo = new T.PlaneGeometry(0.62, 0.81).translate(0.31, 0, 0);
  const build = (name, m) => {
    const g = new T.Group();
    for (const [key, geometry] of Object.entries(geo[name])) {
      const o = new T.Mesh(geometry, m[key]);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    }
    return g;
  };
  return (team) => {
    const m = mats(team),
      root = new T.Group(),
      body = build("base", m);
    root.name = "catapulta";
    root.add(body);
    const wheels = [];
    for (const sx of [-0.98, 0.98])
      for (const z of [-1.55, 1.45]) {
        const w = build("wheel", m);
        w.position.set(sx, 0.48, z);
        body.add(w);
        wheels.push(w);
      }
    const arm = new T.Group();
    arm.position.set(0, 0.92, -0.1);
    arm.add(build("arm", m));
    body.add(arm);
    const banner = new T.Mesh(flagGeo, m.flag);
    banner.position.set(-0.72, 2.9, -2.05);
    banner.rotation.y = Math.PI / 2;
    banner.castShadow = true;
    body.add(banner);
    // Pedra na colher enquanto armada.
    const shot = new T.Mesh(new T.IcosahedronGeometry(0.2, 1), m.stone);
    shot.position.set(0, 0.24, 2.95);
    shot.castShadow = true;
    arm.children[0].add(shot);
    // Armada (1): braço deitado para trás, colher sobre o cesto. Disparada (0): o braço
    // subiu e bate na almofada do batente. (Na aldeia o giro descia; aqui sobe.)
    const pose = (armed = 1, wheelA = 0) => {
      arm.rotation.x = FIRED - armed * (FIRED - COCKED);
      shot.visible = armed > 0.98;
      for (const w of wheels) w.rotation.x = wheelA;
    };
    pose(1);
    return { root, body, arm, wheels, banner, pose };
  };
}
