// 1.19 • Acampamento militar em 3D, montado com os modelos do jogo da aldeia
// (public/07_Acampamento) e adaptado ao Três Coroas:
//   • lonas das tendas tingidas com o pano de cada reino;
//   • estandartes com o brasão do reino;
//   • disposição própria por reino (camps.js: campLayout);
//   • a obra sobe peça a peça (paliçada, fogueira, tendas, torre de vigia),
//     cortada na altura da obra — nada aparece pronto;
//   • fogueira com chama animada.
import * as T from "three";
import { campLayout } from "./camps.js";

const FILES = ["tenda", "abrigo", "toldo", "palicada", "provisoes", "estandarte", "vigia", "fogueira"];
// Janela da obra (0–1) em que cada peça sobe.
// Lonas e estandartes são erguidos (sobem dos mastros); madeira e pedra
// sobem cortadas na altura da obra.
const RAISE = new Set(["tenda", "abrigo", "toldo", "estandarte"]);
const STAGE = {
  palicada: [0, 0.3],
  provisoes: [0.02, 0.12],
  fogueira: [0.08, 0.2],
  tenda: [0.18, 0.55],
  abrigo: [0.3, 0.62],
  toldo: [0.5, 0.72],
  vigia: [0.4, 1],
  estandarte: [0.88, 1],
};
// Deck da torre de vigia (SOCKET_POSTO_GUARDA do modelo).
export const CAMP_DECK = { y: 5.69, r: 1.3 };
export const CAMP_HEIGHT = 8.3;

export async function loadCampKit(loader) {
  const kit = {};
  await Promise.all(
    FILES.map(async (k) => {
      const g = (await loader.loadAsync("./07_Acampamento/" + k + ".glb")).scene;
      g.updateMatrixWorld(true);
      // Centro da base no zero (a torre e as tendas já vêm assim; a fogueira não).
      const box = new T.Box3().setFromObject(g),
        mid = box.getCenter(new T.Vector3());
      if (k === "fogueira") g.position.set(-mid.x, -box.min.y, -mid.z);
      else g.position.y -= box.min.y;
      const holder = new T.Group();
      holder.add(g);
      holder.userData.h = box.max.y - box.min.y;
      kit[k] = holder;
    }),
  );
  return kit;
}

// Lona tingida: mantém o relevo da textura e troca a cor pela do reino.
function dye(material, hex, strength = 1) {
  const m = material.clone();
  const tint = new T.Color(hex);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tint = { value: tint };
    sh.fragmentShader =
      "uniform vec3 tint;\n" +
      sh.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float lum = dot(diffuseColor.rgb, vec3(.299,.587,.114));
        diffuseColor.rgb = mix(diffuseColor.rgb, tint * (.55 + 1.9 * lum), ${strength.toFixed(2)});`,
      );
  };
  m.customProgramCacheKey = () => "dye" + hex + strength;
  return m;
}

// Luz da fogueira no chão: degradê radial suave (sem borda).
let glowMap = null;
function glowTexture() {
  if (glowMap) return glowMap;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"),
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,170,80,1)");
  r.addColorStop(0.35, "rgba(255,120,40,.55)");
  r.addColorStop(1, "rgba(255,90,20,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  glowMap = new T.CanvasTexture(c);
  glowMap.colorSpace = T.SRGBColorSpace;
  return glowMap;
}
function flameMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { time: { value: 0 }, seed: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float time; uniform float seed; varying vec2 vUv;
      float n(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float sm(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(n(i),n(i+vec2(1,0)),f.x),mix(n(i+vec2(0,1)),n(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 p=vUv; float t=time*2.3+seed;
        float w=sm(vec2(p.x*4.,p.y*3.-t))*.55+sm(vec2(p.x*9.,p.y*6.-t*1.7))*.45;
        float body=1.-smoothstep(.0,.5,abs(p.x-.5)*(1.3+p.y*1.6)+p.y*.55-w*.38);
        float a=body*smoothstep(1.,.25,p.y);
        vec3 c=mix(vec3(1.,.22,.03),vec3(1.,.82,.36),smoothstep(.15,.85,body*(1.-p.y)));
        gl_FragColor=vec4(c*a*1.25,a);
      }`,
  });
}

// Cria o acampamento de `team`. `ground(x,z)` dá a altura do terreno no mundo;
// `place` = {x, z, yaw, y} do lote. `flag` é o canvas do brasão do reino.
export function campGroup(kit, team, place, ground, { cloth, flag, trim }) {
  const group = new T.Group();
  const pieces = [];
  const flagTex = new T.CanvasTexture(flag);
  flagTex.colorSpace = T.SRGBColorSpace;
  const c = Math.cos(place.yaw),
    s = Math.sin(place.yaw);
  const add = (k, p) => {
    const holder = kit[k].clone(true);
    holder.position.set(p.x || 0, 0, p.z || 0);
    // cada peça assenta no chão onde está
    const wx = place.x + c * (p.x || 0) - s * (p.z || 0),
      wz = place.z + s * (p.x || 0) + c * (p.z || 0);
    holder.position.y = ground(wx, wz) - place.y - 0.04;
    holder.rotation.y = -(p.yaw || 0);
    if (p.scale) holder.scale.setScalar(p.scale);
    const plane = new T.Plane(new T.Vector3(0, -1, 0), 0);
    holder.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      const next = list.map((m) => {
        const name = (m.name || "").toLowerCase();
        let out;
        // lonas das tendas na cor do reino; o toldo de descanso fica em linho
        // natural, só com o friso tingido
        if (/lona/.test(name) && !/bege|refugiados/.test(name)) out = dye(m, cloth[team], 0.85);
        else if (/teal/.test(name)) out = dye(m, cloth[team], 0.75);
        else if (/pano/.test(name)) {
          out = m.clone();
          out.map = flagTex;
          out.color = new T.Color(0xffffff);
          out.side = T.DoubleSide;
        } else if (/bronze/.test(name)) {
          out = m.clone();
          out.color = new T.Color(trim[team]);
        } else out = m.clone();
        out.clippingPlanes = [plane];
        return out;
      });
      o.material = Array.isArray(o.material) ? next : next[0];
    });
    const h = kit[k].userData.h * (p.scale || 1);
    pieces.push({ k, holder, plane, h, s0: p.scale || 1, stage: STAGE[k] || [0, 1] });
    group.add(holder);
    return holder;
  };
  for (const p of campLayout(team)) add(p.k, p);
  add("vigia", { x: 0, z: 0, yaw: 0 });
  // Chama da fogueira: três lâminas cruzadas com fogo procedural.
  const fire = campLayout(team).find((p) => p.k === "fogueira");
  const flames = new T.Group();
  const fm = flameMaterial();
  for (let i = 0; i < 3; i++) {
    const blade = new T.Mesh(new T.PlaneGeometry(0.95, 1.35), fm);
    blade.position.y = 0.72;
    blade.rotation.y = (i * Math.PI) / 3;
    blade.renderOrder = 3;
    flames.add(blade);
  }
  const glow = new T.Mesh(
    new T.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending }),
  );
  glow.position.y = 0.06;
  flames.add(glow);
  const fx = place.x + c * fire.x - s * fire.z,
    fz = place.z + s * fire.x + c * fire.z;
  flames.position.set(fire.x, ground(fx, fz) - place.y + 0.05, fire.z);
  group.add(flames);
  let baseY = place.y;
  // Atualiza a obra (0–1) e a chama. `y`: altura do grupo no mundo.
  function update(progress, ready, t, y = baseY) {
    baseY = y;
    for (const p of pieces) {
      const [a, b] = p.stage,
        k = ready ? 1 : Math.min(1, Math.max(0, (progress - a) / (b - a)));
      p.holder.visible = ready || k > 0;
      if (RAISE.has(p.k)) {
        // erguida: a lona sobe nos mastros (suave no fim)
        const e = 1 - (1 - k) * (1 - k);
        p.holder.scale.y = (p.s0 || 1) * Math.max(0.05, e);
        p.plane.constant = 1e4;
      } else {
        // corte horizontal na altura já construída
        p.plane.constant = ready ? 1e4 : baseY + p.holder.position.y + 0.02 + p.h * k;
      }
    }
    const lit = ready || progress > 0.2;
    flames.visible = lit;
    fm.uniforms.time.value = t;
    const flick = 0.9 + 0.1 * Math.sin(t * 13.1) + 0.06 * Math.sin(t * 7.3);
    for (let i = 0; i < 3; i++) flames.children[i].scale.y = flick * (0.92 + 0.08 * Math.sin(t * 5 + i * 2));
    glow.material.opacity = 0.16 + 0.06 * flick;
  }
  group.userData.camp = { update, pieces };
  return group;
}
