// 1.17 • Veste o herói com as peças equipadas (public/equipamentos/*.glb).
// Cada peça é calibrada uma vez sobre o corpo em repouso, medindo os vértices
// do próprio personagem (cabeça, tronco, pés); depois acompanha o osso em todas
// as animações (Avatar.attachBound). Vale para o jogador e para os rivais.
import * as T from "three";
import { gearModel, gearEnvironment } from "./gearLook.js";
import { EQUIPAMENTOS } from "./config/melhorias.js";

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const place = (x, y, z, sx, sy = sx, sz = sx, yaw = 0, pitch = 0) =>
  new T.Matrix4().compose(v(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, "YXZ")), v(sx, sy, sz));
const restY = (a, bone) => new T.Vector3().setFromMatrixPosition(a.restMatrix(bone)).y;
// Ajustes finos por personagem (cabelo volumoso, gola alta etc.), em metros do modelo.
const AJUSTE = {
  // Topete: elmo um pouco à frente e maior.
  kael: { elmo: 1.07, elmoZ: 0.02, elmoY: 0.004, armadura: 1 },
  branor: { elmo: 1.07, elmoZ: 0.022, elmoY: 0.006, armadura: 1 },
  // Elara usa gorro: elmo maior e um pouco à frente para cobri-lo.
  cc_marinheira: { elmo: 1.16, elmoY: 0.01, elmoZ: 0.018, armadura: 1.07 },
};
// Medidas das peças (metros, espaço do GLB): ver Leia-me do pacote 2.0.
const ELMO = { largura: 0.215, altura: 0.258 };
const ARMADURA = { largura: 0.36, fundo: 0.3, altura: 0.55, frente: 0.169 };
// 1.20 • Peças do rei: medidas próprias de cada GLB.
const MEDIDAS = {
  armadura_guarda_imperial: { largura: 0.38, fundo: 0.29, altura: 0.58, frente: 0.16, giro: 0, profundo: 1.15 },
};
// Coroa do Comandante: aro de 0,226 m de diâmetro e 0,062 m de altura.
const COROA = { largura: 0.226, altura: 0.062 };
const BOTA = { comprimento: 0.28, largura: 0.125, calcanhar: 0.108 };
const ESPADA = { punho: 0.046, escala: 0.94 };

function fitHelmet(a, obj) {
  // A caixa da cabeça inclui cabelo, gorro e pescoço: a escala segue a largura,
  // dentro do tamanho de um crânio com cabelo; o topo do elmo cobre o topo da
  // cabeça e ele vai levemente inclinado para trás: a testa e os olhos aparecem.
  const b = a.restBox(["head"]);
  const c = b.getCenter(v()),
    s = b.getSize(v());
  const adj = AJUSTE[a.variant] || {};
  const k = Math.min(1.1, Math.max(1, s.x / ELMO.largura)) * (adj.elmo || 1);
  return a.attachBound(
    "gearHelm",
    obj,
    "head",
    place(c.x, b.max.y + 0.018 - ELMO.altura * k + (adj.elmoY || 0), c.z - 0.006 + (adj.elmoZ || 0), k, k, k, 0, -0.14),
  );
}
function fitCrown(a, obj) {
  // O aro assenta na cabeça um pouco acima da testa, levemente inclinado para trás.
  const b = a.restBox(["head"]);
  const c = b.getCenter(v()),
    s = b.getSize(v());
  const adj = AJUSTE[a.variant] || {};
  const k = Math.min(1.15, Math.max(0.9, (Math.min(s.x, s.z) * 0.92) / COROA.largura)) * (adj.coroa || 1);
  return a.attachBound(
    "gearHelm",
    obj,
    "head",
    place(c.x, b.max.y - 0.055 - COROA.altura * k * 0.5 + (adj.coroaY || 0), c.z - 0.004 + (adj.elmoZ || 0) * 0.5, k, k, k, 0, -0.12),
  );
}
function fitArmor(a, obj, ARMADURA) {
  // Largura pelo peito (sem manto, capuz ou saia), dentro de limites; a frente
  // da armadura passa 1 cm à frente do corpo. Nas costas o manto pode cobri-la.
  const all = a.restBox(["chest", "spineMid", "spineLow"]),
    chest = a.restBox(["chest"]);
  const cs = chest.getSize(v());
  const adj = AJUSTE[a.variant] || {};
  const k = Math.min(1.25, Math.max(0.98, Math.max(cs.x / ARMADURA.largura, cs.z / ARMADURA.fundo) * 1.06)) * (adj.armadura || 1);
  const x = (chest.min.x + chest.max.x) / 2;
  const z = Math.max(all.getCenter(v()).z, all.max.z + 0.01 - ARMADURA.frente * k);
  const bottom = restY(a, "spineLow") - 0.02,
    top = restY(a, "neck") + 0.03;
  const ky = Math.min(1.2 * k, Math.max(0.85 * k, (top - bottom) / ARMADURA.altura));
  // O GLB da armadura de ferro tem a frente em −Z: meia-volta (giro).
  a.attachBound("gearArmor", obj, "chest", place(x, bottom, z, k, ky, k * (ARMADURA.profundo || 1), ARMADURA.giro ?? Math.PI));
  return z + ARMADURA.frente * k * (ARMADURA.profundo || 1);
}
// Botas: o GLB tem as duas (BOTA_E e BOTA_D); cada uma vai ao pé do mesmo lado.
function fitBoots(a, obj) {
  obj.updateMatrixWorld(true);
  const parts = [];
  obj.traverse((o) => o.isMesh && parts.push(o));
  const halves = [-1, 1].map((sign) => {
    const g = new T.Group();
    for (const m of parts) {
      const p = v().setFromMatrixPosition(m.matrixWorld);
      if (Math.sign(p.x || 1e-6) !== sign) continue;
      const copy = new T.Mesh(m.geometry, m.material);
      copy.castShadow = true;
      copy.applyMatrix4(m.matrixWorld);
      copy.position.x -= sign * 0.15;
      g.add(copy);
    }
    return g;
  });
  for (const side of ["L", "R"]) {
    const b = a.restBox(["foot_" + side, "toes_" + side]);
    if (b.isEmpty()) continue;
    const c = b.getCenter(v()),
      s = b.getSize(v());
    const k = Math.max(s.z / BOTA.comprimento, s.x / BOTA.largura) * 1.03;
    const boot = halves[c.x >= 0 ? 1 : 0].clone();
    a.attachBound("gearBoot" + side, boot, "foot_" + side, place(c.x, b.min.y - 0.006, b.min.z - 0.01 + BOTA.calcanhar * k, k));
  }
}
function fitAmulet(a, obj, front) {
  const neck = restY(a, "neck");
  const z = Math.max(front ?? -Infinity, a.restBox(["chest"]).max.z) + 0.006;
  // Logo abaixo da gola, acima da placa do reino.
  a.attachBound("gearAmulet", obj, "chest", place(0, neck - 0.085, z + 0.012, 1.6));
}
function sword(obj) {
  const g = new T.Group();
  obj.scale.setScalar(ESPADA.escala);
  obj.position.y = -ESPADA.punho * ESPADA.escala;
  g.add(obj);
  return g;
}
// A placa do reino e as insígnias ficam por cima da armadura.
function shiftBadge(a, dz) {
  const badge = a.badge?.parent;
  if (!badge) return;
  for (const o of badge.children) {
    o.userData.z ??= o.position.z;
    o.position.z = o.userData.z + dz;
  }
}
const pending = new WeakMap();
// Veste conforme f.gear. Chamado quando a assinatura muda; descarta resultados
// atrasados (troca rápida na loja) e restaura a espada simples sem arma.
export async function dressHero(a, gear, renderer) {
  if (renderer) gearEnvironment(renderer);
  const ticket = {};
  pending.set(a, ticket);
  const want = {
    arma: gear?.arma,
    armadura: gear?.armadura,
    botas: gear?.botas,
    elmo: gear?.elmo,
    amuleto: gear?.amuleto,
  };
  const models = {};
  await Promise.all(
    Object.entries(want).map(async ([k, id]) => {
      if (EQUIPAMENTOS[id]) models[k] = await gearModel(id);
    }),
  );
  if (pending.get(a) !== ticket) return false;
  for (const s of ["gearHelm", "gearArmor", "gearBootL", "gearBootR", "gearAmulet"]) a.unequip(s);
  let front = null;
  if (models.elmo) (EQUIPAMENTOS[want.elmo].modelo === "coroa_comandante" ? fitCrown : fitHelmet)(a, models.elmo);
  if (models.armadura) front = fitArmor(a, models.armadura, MEDIDAS[EQUIPAMENTOS[want.armadura].modelo] || ARMADURA);
  if (models.botas) fitBoots(a, models.botas);
  if (models.amuleto) fitAmulet(a, models.amuleto, front);
  // A placa fica 1 cm à frente da armadura (posição medida do próprio osso do peito).
  const chestZ = v().setFromMatrixPosition(a.restMatrix("chest")).z;
  const tabZ = a.badge ? chestZ + (a.badge.userData.z ?? a.badge.position.z) : 0;
  shiftBadge(a, front == null || !a.badge ? 0 : Math.max(0, front + 0.01 - tabZ));
  // Arma: a espada detalhada substitui a simples (mão e, na Elara, bainha).
  const main = a.getSlot("main");
  const shown = main?.visible ?? true;
  if (models.arma) {
    a.attachObject("main", sword(models.arma), "rightFist");
    if (a.getSlot("sheathed")) a.attachObject("sheathed", sword(await gearModel(want.arma)), "sheath");
  } else if (main?.userData.gear) {
    a.equip("main", "sword", "rightFist");
    if (a.getSlot("sheathed")) a.equip("sheathed", "sword", "sheath");
  }
  const now = a.getSlot("main");
  if (now) {
    now.userData.gear = !!models.arma;
    now.visible = shown;
  }
  return true;
}
