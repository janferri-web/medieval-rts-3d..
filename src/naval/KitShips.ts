import * as THREE from 'three';
import type { WindKit, KitModel } from '../wind/WindKit';
import type { DeckSlot, ShipModel } from './ShipBuilder';
import { SHIP_SPECS, KIT_SHIP_CLASSES, type KitShipClass, type ShipSpec } from './ShipTypes';

/**
 * Barcos da campanha (A Coroa da Serra) montados a partir dos modelos importados do kit `rp`.
 * O adaptador entrega um `ShipModel` como os navios procedurais: postos do convés pelos encaixes
 * `UNIT_*` / `UNIT_ARCHER_*`, embarque pelos `DECK_ACCESS_*`, altura do convés pelos `NAV_DECK_*`,
 * boca do casco por uma tabela (z, y) medida na própria malha (o que bloqueia quem anda fora do
 * convés e onde a escada/prancha encosta). Os modelos foram feitos para humanos de 1,8 m; como os
 * personagens usam `BALANCE.charScale`, o barco inteiro é ampliado pelo mesmo fator.
 */
export const KIT_SHIP_SCALE = 1.22;

export const KIT_SHIP_MODEL: Record<KitShipClass, string> = {
  rp_scout: 'barco_batedor',
  rp_colonist: 'barco_colonos',
  rp_archer: 'barco_arqueiros',
  rp_cargo: 'barco_carga',
  // A Coroa Cativa (kit `cc`): convés pelos encaixes NAV_BB_*, postos TROPA_*, rampas articuladas
  cc_flagship: 'nau_capitania',
  cc_landing: 'navio_desembarque',
  cc_escort: 'navio_escolta',
};

const ZS = 0.25; // passo da tabela de boca em z (m, espaço do modelo)
const _z = new THREE.Vector3(0, 0, 1);
/** rampa recolhida: em pé junto ao costado (ângulo do GLB entregue, ≈ 76°) */
export const GANGWAY_CLOSED = 2 * Math.asin(0.616);
const CLOSED = GANGWAY_CLOSED;
export interface GangwaySide {
  side: 1 | -1;
  obj: THREE.Object3D;
  /** dobradiça (local do navio, escala aplicada) */
  pivot: THREE.Vector3;
  len: number;
  /** acesso interno ao convés junto à rampa (local) */
  access: THREE.Vector3;
  elev: number;
  want: number;
}
export interface GangwayRig {
  sides: GangwaySide[];
  get(side: 1 | -1): GangwaySide | null;
  /** pede um ângulo de elevação (rad); `now` posiciona sem animação (carregar salvamento) */
  set(side: 1 | -1, elev: number, now?: boolean): void;
  /** ponta da rampa (local do navio, topo das tábuas) para uma elevação */
  tip(side: 1 | -1, elev: number, out: THREE.Vector3): THREE.Vector3;
  settled(side: 1 | -1): boolean;
  step(dt: number): void;
}
const YS = 0.2; // passo em y

/** medidas derivadas da malha (espaço do modelo, sem escala) */
interface Hull {
  z0: number;
  y0: number;
  nz: number;
  ny: number;
  /** meia-boca máxima por célula (z, y) */
  hb: Float32Array;
  deck: { z: number; y: number }[];
  masts: number[];
}
const HULLS = new Map<string, Hull>();

function hullOf(m: KitModel): Hull {
  const cached = HULLS.get(m.id);
  if (cached) return cached;
  const box = m.box;
  const z0 = box.min.z, y0 = box.min.y;
  const nz = Math.ceil((box.max.z - z0) / ZS) + 1, ny = Math.ceil((box.max.y - y0) / YS) + 1;
  const hb = new Float32Array(nz * ny).fill(-1);
  // só o casco estático (velas, remos, leme, bandeira e pranchas são partes móveis)
  for (const p of m.parts) {
    if (p.pivot) continue;
    const pos = p.lods[0].getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i)), y = pos.getY(i), z = pos.getZ(i);
      const zi = Math.round((z - z0) / ZS), yi = Math.round((y - y0) / YS);
      if (zi < 0 || zi >= nz || yi < 0 || yi >= ny) continue;
      const k = zi * ny + yi;
      if (x > hb[k]) hb[k] = x;
    }
  }
  // células vazias: o casco é contínuo — herda a célula mais próxima na mesma seção (ou nas vizinhas)
  const out = new Float32Array(hb);
  for (let zi = 0; zi < nz; zi++) {
    for (let yi = 0; yi < ny; yi++) {
      if (hb[zi * ny + yi] >= 0) continue;
      let best = -1;
      for (let r = 1; r < 8 && best < 0; r++) {
        for (const [dz, dy] of [[0, r], [0, -r], [r, 0], [-r, 0], [r, r], [-r, r], [r, -r], [-r, -r]]) {
          const a = zi + dz, b = yi + dy;
          if (a < 0 || a >= nz || b < 0 || b >= ny) continue;
          best = Math.max(best, hb[a * ny + b]);
        }
      }
      out[zi * ny + yi] = Math.max(0, best);
    }
  }
  // o costado acima do convés só termina na borda: abaixo dela a boca nunca é menor que a do topo
  // da amurada da mesma seção (os vértices internos do convés não "afinam" o casco)
  // linha do convés: NAV_DECK_* (kit rp) ou o bordo de bombordo NAV_BB_* (kit cc; a altura é a mesma nos dois bordos)
  const deck = [...m.sockets].filter(([n]) => /^NAV_(DECK|BB)_\d+$/.test(n)).map(([, s]) => ({ z: s.p.z, y: s.p.y })).sort((a, b) => a.z - b.z);
  const masts = m.parts.filter((p) => /^SAIL_\d+_PIVOT$/.test(p.name) && p.pivot).map((p) => new THREE.Vector3().setFromMatrixPosition(p.pivot!).z);
  const h: Hull = { z0, y0, nz, ny, hb: out, deck, masts };
  HULLS.set(m.id, h);
  return h;
}

function deckYm(h: Hull, z: number) {
  const d = h.deck;
  if (!d.length) return 0.8;
  if (z <= d[0].z) return d[0].y;
  for (let i = 1; i < d.length; i++) {
    if (z <= d[i].z) {
      const t = (z - d[i - 1].z) / Math.max(1e-3, d[i].z - d[i - 1].z);
      return d[i - 1].y + (d[i].y - d[i - 1].y) * t;
    }
  }
  return d[d.length - 1].y;
}

function hbM(h: Hull, z: number, y: number) {
  const zi = THREE.MathUtils.clamp(Math.round((z - h.z0) / ZS), 0, h.nz - 1);
  const yi = THREE.MathUtils.clamp(Math.round((y - h.y0) / YS), 0, h.ny - 1);
  return h.hb[zi * h.ny + yi];
}

/** extremos do casco em z (seções com alguma geometria acima do calado) */
function hullExtent(h: Hull) {
  let zMin = Infinity, zMax = -Infinity, beam = 0;
  const yWl = Math.round(-h.y0 / YS);
  for (let zi = 0; zi < h.nz; zi++) {
    for (let yi = yWl; yi < Math.min(h.ny, yWl + 12); yi++) {
      const v = h.hb[zi * h.ny + yi];
      if (v > 0.3) {
        const z = h.z0 + zi * ZS;
        zMin = Math.min(zMin, z);
        zMax = Math.max(zMax, z);
        beam = Math.max(beam, v);
      }
    }
  }
  return { zMin, zMax, beam };
}

/** Mede comprimento, boca, calado e pontal na malha e grava em `SHIP_SPECS` (uma vez, após carregar o kit). */
export function fitKitSpecs(kit: WindKit) {
  const S = KIT_SHIP_SCALE;
  for (const cls of KIT_SHIP_CLASSES) {
    const m = kit.models.get(KIT_SHIP_MODEL[cls]);
    if (!m) continue;
    const h = hullOf(m);
    const e = hullExtent(h);
    const sp = SHIP_SPECS[cls] as ShipSpec;
    sp.length = (e.zMax - e.zMin) * S;
    sp.beam = e.beam * 2 * S;
    sp.draft = Math.max(0.5, -m.box.min.y * S * 0.85);
    sp.depth = sp.draft + deckYm(h, 0) * S;
  }
}

/** Monta o `ShipModel` de um barco da campanha. */
export function buildKitShip(kit: WindKit, spec: ShipSpec): ShipModel {
  const cls = spec.cls as KitShipClass;
  const S = KIT_SHIP_SCALE;
  const km = kit.get(KIT_SHIP_MODEL[cls]);
  const h = hullOf(km);
  const group = new THREE.Group();
  group.name = 'rp.' + cls;
  const body = kit.mesh(km.id);
  body.scale.setScalar(S);
  group.add(body);
  const detail = new THREE.Group();
  group.add(detail);
  const pivots = new Map<string, THREE.Object3D>();
  body.traverse((o) => {
    if (o.name.startsWith('pivot.')) pivots.set(o.name.slice(6), o);
  });
  const rest = new Map<string, THREE.Quaternion>();
  for (const [n, o] of pivots) rest.set(n, o.quaternion.clone());

  const sock = (n: string) => km.sockets.get(n);
  const deckY = (z: number) => deckYm(h, z / S) * S;
  const halfBeamAt = (z: number, y: number) => hbM(h, z / S, y / S) * S;
  const zDeck0 = h.deck.length ? h.deck[0].z - 0.35 : -2;
  const zDeck1 = h.deck.length ? h.deck[h.deck.length - 1].z + 0.35 : 2;
  const deckWalk = (x: number, z: number): number | null => {
    const zm = z / S, xm = Math.abs(x / S);
    if (zm < zDeck0 || zm > zDeck1) return null;
    const dy = deckYm(h, zm);
    // face interna da amurada: boca na altura do corrimão menos a espessura da borda e meio corpo
    const inner = hbM(h, zm, dy + 0.6) - 0.5;
    if (xm > inner) return null;
    for (const mz of h.masts) if (Math.hypot(xm, zm - mz) < 0.32) return null;
    return dy * S;
  };

  // postos: arqueiros nos encaixes próprios (o barco de arqueiros repete os mesmos pontos como UNIT_*)
  const slots: DeckSlot[] = [];
  const archerBoat = [...km.sockets.keys()].some((n) => n.startsWith('UNIT_ARCHER_'));
  const re = archerBoat ? /^UNIT_ARCHER_(PORT|STARBOARD)_\d+$/ : /^(UNIT_(PORT|STARBOARD)|TROPA_(BB|BE))_\d+$/;
  const names = [...km.sockets.keys()].filter((n) => re.test(n)).sort();
  for (const n of names) {
    const s = km.sockets.get(n)!;
    const side = s.p.x >= 0 ? 1 : -1;
    const p = new THREE.Vector3(s.p.x * S, deckYm(h, s.p.z) * S, s.p.z * S);
    const inner = (hbM(h, s.p.z, deckYm(h, s.p.z) + 0.6) - 0.5) * S;
    slots.push({
      pos: p,
      kind: archerBoat ? 'archer' : 'troop',
      yaw: archerBoat ? (side * Math.PI) / 2 : 0,
      clear: Math.max(0.35, inner - Math.abs(p.x) + 0.3),
    });
  }
  const boarding: ShipModel['boarding'] = [];
  for (const [n, side] of [['DECK_ACCESS_PORT', 1], ['DECK_ACCESS_STARBOARD', -1]] as const) {
    const s = sock(n);
    if (s) boarding.push({ side, pos: new THREE.Vector3(s.p.x * S, deckYm(h, s.p.z) * S, s.p.z * S) });
  }
  const zs = h.deck.map((d) => d.z);
  const firePoints = [0.15, 0.5, 0.85].map((t) => {
    const zm = zs.length ? zs[0] + (zs[zs.length - 1] - zs[0]) * t : 0;
    return new THREE.Vector3(0, (deckYm(h, zm) + 0.4) * S, zm * S);
  });

  // materiais "de estado" (as velas e o casco do kit usam o material compartilhado do kit;
  // estes guardam os uniformes que o `Ship` atualiza — enfunar, rasgos, queimado, dano)
  const sailMat = new THREE.MeshStandardMaterial();
  sailMat.userData.u = { uFill: { value: 0.3 }, uTear: { value: 0 }, uBurn: { value: 0 } };
  const hullMat = new THREE.MeshStandardMaterial();
  hullMat.userData.u = { uDamage: { value: 0 } };
  const sails = new THREE.Mesh(new THREE.BufferGeometry(), sailMat);
  sails.visible = false;

  const q = new THREE.Quaternion();
  const ax = new THREE.Vector3();
  let rowPh = Math.random() * 6;
  let flagPh = Math.random() * 6;
  const turn = (name: string, axis: THREE.Vector3, ang: number) => {
    const o = pivots.get(name);
    if (!o) return;
    o.quaternion.copy(rest.get(name)!).multiply(q.setFromAxisAngle(axis, ang));
  };
  const tick: ShipModel['tick'] = (ship, dt, t) => {
    if (!group.visible) return;
    const u = sailMat.userData.u as { uFill: { value: number }; uBurn: { value: number } };
    // leme acompanha a cana
    turn('RUDDER_PIVOT', ax.set(0, 1, 0), -ship.rudder * 0.55);
    // bandeira tremula mais com o barco andando
    flagPh += dt * (2.4 + ship.speed * 0.6);
    turn('FLAG_PIVOT', ax.set(0, 1, 0), Math.sin(flagPh) * 0.18 + Math.sin(flagPh * 2.3) * 0.06);
    // velas: leve oscilação de enfunar
    for (const n of ['SAIL_01_PIVOT', 'SAIL_02_PIVOT', 'SAIL_03_PIVOT']) turn(n, ax.set(0, 1, 0), Math.sin(t * 0.7 + n.length + (n === 'SAIL_03_PIVOT' ? 2 : 0)) * 0.03 * (0.4 + u.uFill.value));
    // rampas articuladas (kit cc): seguem o ângulo pedido, com movimento suave
    if (gangway) gangway.step(dt);
    // remos do batedor: varrem com a velocidade (pá entra na água para trás)
    const row = Math.min(1, ship.speed / 1.2);
    rowPh += dt * (1.2 + ship.speed * 0.45) * row;
    for (const [n, side] of [['OAR_01_PIVOT', 1], ['OAR_02_PIVOT', -1]] as const) {
      const o = pivots.get(n);
      if (!o) continue;
      o.quaternion.copy(rest.get(n)!);
      o.quaternion.multiply(q.setFromAxisAngle(ax.set(0, 1, 0), side * Math.sin(rowPh) * 0.45 * row));
      o.quaternion.multiply(q.setFromAxisAngle(ax.set(0, 0, 1), side * (Math.cos(rowPh) * 0.5 + 0.5) * 0.12 * row));
    }
  };

  // ---------------------------------------------------------------- rampas articuladas (kit cc)
  // GANGWAY_*_PIVOT: dobradiça em z no costado; a malha da rampa aponta para fora (+x bombordo,
  // −x estibordo) com rotação nula = estendida na horizontal. Ângulo de elevação `elev` (rad, +
  // para cima): giro em z de lado·elev. Recolhida = em pé junto ao costado (como no GLB entregue).
  let gangway: GangwayRig | null = null;
  const gw: GangwaySide[] = [];
  for (const [side, nm, acc, emb] of [[1, 'GANGWAY_PORT_PIVOT', 'DECK_ACCESS_PORT', 'EMBARK_PORT_SOCKET'], [-1, 'GANGWAY_STARBOARD_PIVOT', 'DECK_ACCESS_STARBOARD', 'EMBARK_STARBOARD_SOCKET']] as const) {
    const o = pivots.get(nm), part = km.parts.find((p) => p.name === nm), a = sock(acc);
    if (!o || !part?.pivot || !a) continue;
    const pv = new THREE.Vector3().setFromMatrixPosition(part.pivot);
    // comprimento: da dobradiça à ponta (encaixe EMBARK_*, medido no próprio GLB)
    const e = sock(emb);
    const len = e ? Math.hypot(e.p.x - pv.x, e.p.y - pv.y) : 3;
    gw.push({ side, obj: o, pivot: pv.multiplyScalar(S), len: len * S, access: new THREE.Vector3(a.p.x * S, a.p.y * S, a.p.z * S), elev: CLOSED, want: CLOSED });
  }
  if (gw.length) {
    for (const g of gw) g.obj.quaternion.setFromAxisAngle(_z, g.side * g.elev);
    gangway = {
      sides: gw,
      get(side) {
        return gw.find((g) => g.side === side) ?? null;
      },
      set(side, elev, now = false) {
        const g = gw.find((q) => q.side === side);
        if (!g) return;
        g.want = elev;
        if (now) {
          g.elev = elev;
          g.obj.quaternion.setFromAxisAngle(_z, g.side * g.elev);
        }
      },
      tip(side, elev, out) {
        const g = gw.find((q) => q.side === side)!;
        return out.set(g.pivot.x + g.side * Math.cos(elev) * g.len, g.pivot.y + Math.sin(elev) * g.len + 0.04 * S, g.pivot.z);
      },
      settled(side) {
        const g = gw.find((q) => q.side === side);
        return !!g && Math.abs(g.elev - g.want) < 0.01;
      },
      step(dt) {
        for (const g of gw) {
          if (g.elev === g.want) continue;
          const d = g.want - g.elev, mx = dt * 0.55; // ~0,55 rad/s (guincho)
          g.elev = Math.abs(d) <= mx ? g.want : g.elev + Math.sign(d) * mx;
          g.obj.quaternion.setFromAxisAngle(_z, g.side * g.elev);
        }
      },
    };
  }
  // postos de cavalos e de provisões (pontos de partida do layout; a capacidade real é conferida no jogo)
  const pts = (re: RegExp) => [...km.sockets].filter(([n]) => re.test(n)).sort(([a], [b]) => a.localeCompare(b)).map(([, q]) => new THREE.Vector3(q.p.x * S, deckYm(h, q.p.z) * S, q.p.z * S));
  const horseSlots = pts(/^CAVALO_\d+$/);
  const cargoSlots = pts(/^PROVISOES_\d+$/);
  // troca do pano (vela/bandeira) só nesta instância: as partes recebem uma cópia da geometria
  // com a camada da textura remapeada (o material compartilhado do kit não muda)
  const swapCloth = (map: Record<number, number>) => {
    body.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g0 = mesh.geometry as THREE.BufferGeometry;
      const am = g0.getAttribute('aMat') as THREE.BufferAttribute;
      const arr = am.array as Uint8Array;
      let hit = false;
      for (let i = 0; i < arr.length; i += 4) if (map[arr[i]] !== undefined) { hit = true; break; }
      if (!hit) return;
      const g1 = new THREE.BufferGeometry();
      for (const n of Object.keys(g0.attributes)) g1.setAttribute(n, g0.getAttribute(n));
      g1.setIndex(g0.getIndex());
      g1.boundingBox = g0.boundingBox;
      g1.boundingSphere = g0.boundingSphere;
      const a2 = new Uint8Array(arr);
      for (let i = 0; i < a2.length; i += 4) if (map[a2[i]] !== undefined) a2[i] = map[a2[i]];
      g1.setAttribute('aMat', new THREE.BufferAttribute(a2, 4, true));
      mesh.geometry = g1;
    });
  };

  return {
    gangway: gangway ?? undefined,
    horseSlots,
    cargoSlots,
    swapCloth,
    group,
    detail,
    sails,
    sailMat,
    hullMat,
    gunports: [],
    slots,
    stairs: [],
    boarding,
    firePoints,
    boatSpot: null,
    deckY,
    halfBeamAt,
    deckWalk,
    spec,
    tick,
  };
}
