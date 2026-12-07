import * as THREE from 'three';
import type { Game } from '../core/Game';
import { GeometryBuilder } from '../vegetation/GeometryBuilder';
import { InstancedLayer } from '../render/InstancedLayer';
import { patchMaterial } from '../render/Materials';
import { RNG } from '../utils/random';
import { WCELL, windRect } from './WindAtlas';
import type { Worker } from '../units/Worker';
import type { WindStore, WindEconomy } from './WindPeople';
import { BALANCE } from '../config/balance';

/**
 * Oásis do povoado agrícola: canal de irrigação tomado do córrego, cisterna no fim do canal e
 * tamareiras (Phoenix dactylifera) nas duas margens; um colhedor sobe o olhar às palmas, colhe os
 * cachos e leva as tâmaras ao celeiro do povoado (entrega física).
 */

const UP = new THREE.Vector3(0, 1, 0);
const sat = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Tamareira cultivada: estipe de 7–11 m com as bases das folhas antigas em losango, coroa de
 * folhas pinadas rígidas (as novas eretas, as velhas arqueadas) e cachos de tâmaras pendentes.
 */
export function datePalm(seed: number, lod: number) {
  const rng = new RNG(seed);
  const bark = new GeometryBuilder();
  const fol = new GeometryBuilder();
  const T = rng.range(7, 10.5);
  const segs = lod === 0 ? 12 : lod === 1 ? 6 : 3;
  const lean = new THREE.Vector3(rng.gauss() * 0.035, 0, rng.gauss() * 0.035);
  const path: THREE.Vector3[] = [];
  const radii: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, y = t * T;
    path.push(new THREE.Vector3(lean.x * y + Math.sin(t * 2.1) * 0.06, y, lean.z * y));
    radii.push(0.27 * (1 + 0.32 * Math.exp(-y * 1.6)) * (1 - 0.1 * t));
  }
  const top = path[segs].clone();
  const bendAt = (p: THREE.Vector3) => 0.22 * Math.pow(sat(p.y / T), 2);
  bark.tube({
    path,
    radii,
    sides: lod === 0 ? 9 : lod === 1 ? 6 : 4,
    uRange: [0, 0.5],
    vScale: 2.4,
    // bases das folhas antigas (anéis em losango) e topo mais escuro sob a coroa
    color: (p) => {
      const ring = 0.84 + 0.16 * Math.abs(Math.sin(p.y * 5.2 + Math.atan2(p.z, p.x) * 1.5));
      const k = ring * (1 - 0.25 * sat((p.y - T + 1.2) / 1.2));
      return [1.0 * k, 0.9 * k, 0.76 * k];
    },
    bend: bendAt,
  });
  const tipFlex = (p: THREE.Vector3) => bendAt(top) + 0.1 * Math.hypot(p.x - top.x, p.z - top.z) + 0.04 * Math.max(0, p.y - top.y);
  const crownN = (p: THREE.Vector3, cn: THREE.Vector3) => {
    const v = p.clone().sub(top);
    v.y = v.y * 0.6 + 1.1;
    return v.normalize().multiplyScalar(0.6).addScaledVector(cn, 0.4).normalize();
  };
  const shade = (p: THREE.Vector3): [number, number, number] => {
    const r = Math.hypot(p.x - top.x, p.z - top.z);
    const k = (0.6 + 0.4 * sat(r / 3.5)) * (0.86 + 0.14 * sat((p.y - top.y + 1.5) / 3));
    return [k, k, k];
  };
  // coroa: folhas pinadas em espiral (as de dentro eretas, as de fora arqueadas; algumas secas embaixo)
  const n = lod === 0 ? 26 : lod === 1 ? 16 : 9;
  let az = rng.next() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    az += 2.39996 + rng.gauss() * 0.12;
    const age = i / (n - 1);
    const dry = age > 0.86;
    const elev = dry ? -0.55 + rng.gauss() * 0.15 : 1.25 - 1.15 * age + rng.gauss() * 0.08;
    const d = new THREE.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
    const L = rng.range(3.2, 4.4) * (dry ? 0.85 : 1);
    const base = top.clone().add(new THREE.Vector3(0, -0.25 - age * 0.35, 0));
    const side = new THREE.Vector3().crossVectors(d, UP);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    // folíolos em V: dois planos levemente inclinados em volta da ráquis
    const planes = lod === 0 ? 2 : 1;
    for (let k = 0; k < planes; k++) {
      const sd = side.clone().applyAxisAngle(d, planes === 2 ? (k ? 0.42 : -0.42) : 0);
      fol.card({
        base,
        axis: d.clone().multiplyScalar(L),
        side: sd,
        width: L * 0.62,
        cell: dry ? WCELL.dateFrondDry : WCELL.dateFrond,
        rect: windRect(dry ? WCELL.dateFrondDry : WCELL.dateFrond),
        rows: lod === 0 ? 4 : 2,
        droop: L * (dry ? 0.05 : 0.12 + 0.3 * age),
        normal: crownN,
        color: shade,
        bend: tipFlex,
        phase: rng.next() * 6.28,
      });
    }
  }
  // cachos de tâmaras pendentes sob a coroa
  const nb = lod === 2 ? 2 : rng.int(3, 5);
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + rng.gauss() * 0.4;
    const o = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const attach = top.clone().addScaledVector(o, 0.3).add(new THREE.Vector3(0, -0.4, 0));
    const L = rng.range(0.9, 1.3);
    const dir = new THREE.Vector3(o.x * 0.55, -1, o.z * 0.55).normalize();
    fol.card({
      base: attach,
      axis: dir.multiplyScalar(L),
      side: new THREE.Vector3(-o.z, 0, o.x),
      width: L * 0.8,
      cell: WCELL.dateFruit,
      rect: windRect(WCELL.dateFruit),
      rows: 1,
      normal: (_p, cn) => o.clone().multiplyScalar(0.6).addScaledVector(cn, 0.4).normalize(),
      color: () => [0.9, 0.9, 0.9],
      bend: () => bendAt(top),
      phase: rng.next() * 6.28,
    });
  }
  return { bark: bark.build(), foliage: fol.build() };
}

/** canal: eixo (do córrego para oeste) e cisterna no fim */
const CANAL: [number, number][] = [[-5, -1033.5], [-14, -1031.5], [-26, -1031], [-38, -1030.5], [-44, -1030]];

export class WindOasis {
  readonly group = new THREE.Group();
  readonly layers: InstancedLayer[] = [];
  /** tamareiras (base do estipe), com tempo até o próximo cacho maduro */
  readonly palms: { x: number; z: number; ripe: number }[] = [];
  harvester: Worker | null = null;

  constructor(private g: Game) {
    this.build();
  }

  private build() {
    const g = this.g;
    const q = g.q;
    const foliage = new THREE.MeshStandardMaterial({ map: g.tex.wind, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82 });
    foliage.alphaToCoverage = q.antialias;
    patchMaterial(foliage, { wind: true, noBackfaceFlip: true, alphaMipFix: true, translucency: 0.2, nearFade: 9 }, undefined, 'wind-palm');
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: g.tex.wind, alphaTest: 0.5, side: THREE.DoubleSide });
    patchMaterial(depth, { wind: true }, undefined, 'wind-palm');
    const tm = g.vegetation.treeMaterials;
    const [d0, d1] = q.treeLodDistances;
    const variants = [0, 1, 2].map((v) => {
      const lods = [0, 1, 2].map((lod) => {
        const geo = datePalm(2100 + v * 17, lod);
        return {
          parts: [
            { geometry: geo.bark, material: tm.bark, depthMaterial: tm.barkDepth },
            { geometry: geo.foliage, material: foliage, depthMaterial: depth },
          ],
          maxDistance: lod === 0 ? d0 : lod === 1 ? d1 : Infinity,
        };
      });
      const l = new InstancedLayer(`pv.tamareira.${v}`, lods, g.grid, { castShadow: true, useColor: true, shadowLods: 1 });
      this.layers.push(l);
      this.group.add(l.group);
      return l;
    });
    // tamareiras nas duas margens do canal (fileiras irregulares), espaçamento ~5 m
    const rng = new RNG(4848);
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), c = new THREE.Color();
    const along = this.samples(2.5);
    for (let i = 1; i < along.length - 1; i += 2) {
      const [x, z, tx, tz] = along[i];
      for (const side of [-1, 1]) {
        const off = side * rng.range(3.4, 4.4);
        const px = x - tz * off + rng.gauss() * 0.5, pz = z + tx * off + rng.gauss() * 0.5;
        if (!g.nav.isFree(px, pz) || g.world.isWater(px, pz)) continue;
        const s = rng.range(0.85, 1.12);
        qq.setFromEuler(new THREE.Euler(rng.gauss() * 0.03, rng.next() * 6.28, rng.gauss() * 0.03));
        m.compose(new THREE.Vector3(px, g.world.heightAt(px, pz) - 0.1, pz), qq, new THREE.Vector3(s, s, s));
        const t = rng.range(0.92, 1.06);
        variants[rng.int(0, 2)].add(m, c.setRGB(t, t, t * 0.98));
        this.palms.push({ x: px, z: pz, ripe: rng.range(0, 60) });
        g.nav.disc(px, pz, 0.95, 1);
      }
    }
    for (const l of this.layers) l.finalize();
    this.buildCanal();
  }

  /** pontos do eixo do canal a cada `step` m: [x, z, tangente x, tangente z] */
  private samples(step: number) {
    const out: [number, number, number, number][] = [];
    for (let i = 0; i + 1 < CANAL.length; i++) {
      const [ax, az] = CANAL[i], [bx, bz] = CANAL[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      for (let s = 0; s < L; s += step) out.push([ax + tx * s, az + tz * s, tx, tz]);
    }
    const [lx, lz] = CANAL[CANAL.length - 1];
    const [px, pz] = CANAL[CANAL.length - 2];
    const L = Math.hypot(lx - px, lz - pz);
    out.push([lx, lz, (lx - px) / L, (lz - pz) / L]);
    return out;
  }

  /** canal revestido de adobe (duas guias) com lâmina d'água, pontilhões de tábuas e a cisterna */
  private buildCanal() {
    const g = this.g;
    const w = g.world;
    const pts = this.samples(0.75);
    const curbs: number[] = [], water: number[] = [];
    const W = 0.42, CW = 0.2, CH = 0.16;
    const quad = (arr: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // pontilhões no ponto amostrado (passo 0,75 m) mais próximo de s = 10 e 26 m
    const SPAN = [10, 26].map((b) => Math.round(b / 0.75) * 0.75);
    for (let i = 0; i + 1 < pts.length; i++) {
      const A = pts[i], B = pts[i + 1];
      if (SPAN.some((b) => Math.abs(i * 0.75 + 0.375 - b) < 1.9)) continue;
      const nA = [-A[3], A[2]], nB = [-B[3], B[2]];
      const hA = w.heightAt(A[0], A[1]), hB = w.heightAt(B[0], B[1]);
      for (const sd of [-1, 1]) {
        // guia: topo e face interna
        const o0 = sd * W, o1 = sd * (W + CW);
        const a0 = V(A[0] + nA[0] * o0, hA + CH, A[1] + nA[1] * o0), a1 = V(A[0] + nA[0] * o1, hA + CH, A[1] + nA[1] * o1);
        const b0 = V(B[0] + nB[0] * o0, hB + CH, B[1] + nB[1] * o0), b1 = V(B[0] + nB[0] * o1, hB + CH, B[1] + nB[1] * o1);
        quad(curbs, a0, b0, b1, a1);
        quad(curbs, a1, b1, b1.clone().setY(hB - 0.05), a1.clone().setY(hA - 0.05));
        quad(curbs, a0.clone().setY(hA - 0.05), b0.clone().setY(hB - 0.05), b0, a0);
      }
      quad(water, V(A[0] - nA[0] * W, hA + 0.06, A[1] - nA[1] * W), V(B[0] - nB[0] * W, hB + 0.06, B[1] - nB[1] * W), V(B[0] + nB[0] * W, hB + 0.06, B[1] + nB[1] * W), V(A[0] + nA[0] * W, hA + 0.06, A[1] + nA[1] * W));
    }
    const geo = (arr: number[]) => {
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      gg.computeVertexNormals();
      return gg;
    };
    const adobe = new THREE.MeshStandardMaterial({ color: 0xa08460, roughness: 0.92 });
    const wat = new THREE.MeshStandardMaterial({ color: 0x2f4a40, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide });
    const cm = new THREE.Mesh(geo(curbs), adobe);
    cm.castShadow = cm.receiveShadow = true;
    const wm = new THREE.Mesh(geo(water), wat);
    wm.receiveShadow = true;
    this.group.add(cm, wm);
    // cisterna: anel de adobe, lâmina d'água e balde com sarilho
    const cx = -47.6, cz = -1030;
    const ch = w.heightAt(cx, cz);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.75, 22, 1, true), adobe);
    ring.position.set(cx, ch + 0.3, cz);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.13, 6, 24).rotateX(Math.PI / 2), adobe);
    lip.position.set(cx, ch + 0.68, cz);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24).rotateX(-Math.PI / 2), wat);
    disc.position.set(cx, ch + 0.45, cz);
    for (const o of [ring, lip]) o.castShadow = o.receiveShadow = true;
    this.group.add(ring, lip, disc);
    g.nav.disc(cx, cz, 2.0, 1);
    // pontilhões de tábuas (passagens sobre o canal); o resto do canal bloqueia a passagem
    const plank = new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 0.9 });
    const bridges = SPAN;
    pts.forEach(([x, z], i) => {
      const s = i * 0.75;
      if (bridges.some((b) => Math.abs(s - b) < 1.6)) return;
      // guias (0,62 m do eixo) + corpo: nenhuma célula a menos de ~1 m do eixo fica livre
      g.nav.disc(x, z, 1.0, 1);
    });
    for (const b of bridges) {
      const p = pts[Math.round(b / 0.75)];
      const h = w.heightAt(p[0], p[1]);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 3.6), plank);
      deck.position.set(p[0], h + 0.15, p[1]);
      deck.rotation.y = Math.atan2(p[2], p[3]);
      deck.castShadow = deck.receiveShadow = true;
      this.group.add(deck);
      // o tabuleiro é piso: quem atravessa pisa nas tábuas (não as atravessa)
      const nx = -p[3], nz = p[2];
      g.world.platforms.push({ ax: p[0] - nx * 0.75, az: p[1] - nz * 0.75, bx: p[0] + nx * 0.75, bz: p[1] + nz * 0.75, ha: h + 0.19, hb: h + 0.19, hw: 1.8, owner: 'pv' });
      // rampas de tábuas nas cabeceiras: o pé sobe às tábuas, sem degrau contra a borda
      for (const sd of [-1, 1]) {
        const ex = p[0] + nx * sd * 1.3, ez = p[1] + nz * sd * 1.3;
        const he = w.heightAt(ex, ez);
        const mx = p[0] + nx * sd * 1.02, mz = p[1] + nz * sd * 1.02;
        const rise = h + 0.19 - he;
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, Math.hypot(0.56, rise)), plank);
        ramp.position.set(mx, (he + h + 0.19) / 2 - 0.03, mz);
        ramp.rotation.order = 'YXZ';
        ramp.rotation.y = Math.atan2(nx * sd, nz * sd);
        ramp.rotation.x = Math.atan2(rise, 0.56);
        ramp.castShadow = ramp.receiveShadow = true;
        this.group.add(ramp);
        g.world.platforms.push({ ax: p[0] + nx * sd * 0.74, az: p[1] + nz * sd * 0.74, bx: ex, bz: ez, ha: h + 0.19, hb: he, hw: 1.8, owner: 'pv' });
      }
    }
  }

  /** colhedor de tâmaras: entrega no celeiro do povoado agrícola */
  startHarvester(w: Worker, store: WindStore, econ: WindEconomy) {
    this.harvester = w;
    w.setRole(new DateHarvestRole(w, this, store, econ));
  }

  update(dt: number) {
    for (const p of this.palms) p.ripe = Math.max(0, p.ripe - dt);
  }
}

/** Colhedor: vai de tamareira em tamareira, colhe os cachos maduros e leva o cesto ao celeiro. */
class DateHarvestRole {
  label = 'Colhendo tâmaras';
  private busy = false;
  private wait = 3;
  private load = 0;
  private carrying = 0;
  private looping: { clip: string; ev: string; n: number; max: number; then: () => void } | null = null;
  private rng = new RNG(515);
  constructor(
    private w: Worker,
    private oasis: WindOasis,
    private store: WindStore,
    private econ: WindEconomy,
  ) {
    w.avatar.equip('main', null, 'rightFist');
    w.avatar.equip('carry', 'basket', 'basket');
    void this.econ;
  }
  private next() {
    const w = this.w;
    if (this.load >= 12) return this.deliver();
    const ripe = this.oasis.palms.filter((p) => p.ripe <= 0).sort((a, b) => Math.hypot(a.x - w.pos.x, a.z - w.pos.z) - Math.hypot(b.x - w.pos.x, b.z - w.pos.z));
    if (!ripe.length) {
      if (this.load > 0) return this.deliver();
      this.label = 'Esperando as tâmaras amadurecerem';
      this.wait = 15;
      return;
    }
    const p = ripe[Math.min(ripe.length - 1, this.rng.int(0, 1))];
    p.ripe = 1e9; // reservada
    const a = this.rng.next() * Math.PI * 2;
    this.busy = true;
    this.label = 'Colhendo tâmaras';
    // pé da tamareira numa célula livre (o estipe e o canal bloqueiam)
    let tx = Math.round(p.x + Math.cos(a) * 1.3), tz = Math.round(p.z + Math.sin(a) * 1.3);
    const nav = (w as unknown as { nav: import('../game/NavGrid').NavGrid }).nav;
    if (!nav.isFree(tx, tz)) {
      const f = nav.nearestFree(tx, tz, 3);
      if (!f) {
        p.ripe = 60;
        this.wait = 1;
        return;
      }
      tx = f.x;
      tz = f.y;
    }
    const ok = w.moveTo(tx, tz, () =>
      w.faceTo(Math.atan2(p.x - w.pos.x, p.z - w.pos.z), () =>
        // 'tend' e 'gather' são laços: avança pela contagem dos eventos do clipe
        this.loop('tend', 'pull', 2, () =>
          this.loop('gather', 'drop', 2, () => {
            w.action = null;
            this.load += 4;
            p.ripe = this.rng.range(240, 420);
            this.busy = false;
            this.wait = 0.5;
          }),
        ),
      ),
    { clip: 'walk', speed: BALANCE.walkSpeed });
    if (!ok) {
      p.ripe = 30;
      this.busy = false;
      this.wait = 3;
    }
  }
  /** toca um clipe em laço até `max` eventos `ev` e segue */
  private loop(clip: string, ev: string, max: number, then: () => void) {
    this.looping = { clip, ev, n: 0, max, then };
    this.w.playAction(clip, undefined, 0.3);
  }
  private deliver() {
    const w = this.w;
    const d = this.store.dropFor('dates');
    this.busy = true;
    this.label = 'Levando tâmaras ao celeiro';
    this.carrying = this.load;
    const ok = w.moveTo(d.stand.x, d.stand.z, () =>
      w.faceTo(d.facing, () => w.playAction('deposit', () => {
        w.action = null;
        this.busy = false;
        this.wait = 2;
      })),
    { clip: 'carryBasket', speed: BALANCE.carrySpeed });
    if (!ok) {
      this.busy = false;
      this.wait = 5;
    }
  }
  update(dt: number) {
    if (this.busy || this.w.dead) return;
    this.wait -= dt;
    if (this.wait <= 0) this.next();
  }
  onEvent(name: string, clip: string) {
    const L = this.looping;
    if (L && clip === L.clip && name === L.ev && ++L.n >= L.max) {
      this.looping = null;
      L.then();
      return;
    }
    if (clip === 'deposit' && name === 'release' && this.carrying > 0) {
      this.store.addStock('dates', this.carrying);
      this.load -= this.carrying;
      this.carrying = 0;
    }
  }
  dispose() {
    // tâmaras colhidas e não entregues vão ao celeiro (nada se perde)
    if (this.load > 0) this.store.addStock('dates', this.load);
    this.load = 0;
  }
}
