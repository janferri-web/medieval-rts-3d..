import * as THREE from 'three';
import type { Adventure } from './Adventure';
import { ARMORY, Prop, armoryInteriorKit, armoryKit, leatherApron } from './QuestModels';
import { GEAR, type GearId } from './Gear';
import { BowRig, createTool, type EquipmentMaterials } from '../units/Equipment';
import type { Worker } from '../units/Worker';

/**
 * Loja do Armeiro: casa ao lado da ferraria, no caminho entre o Porto e o Salão Real. Arven entra
 * pela porta ("Entrar") e passa ao interior em terceira pessoa — a sala fica no mesmo lugar da
 * casa: ao entrar, a fachada some, o interior aparece, o movimento passa a obedecer às paredes
 * (`Champion.bounds`) e a câmera fica presa à sala (`HeroCamera.limit`). No balcão, "Comprar" abre
 * o menu; "Sair" devolve Arven à porta do lado de fora. O salvamento grava sempre o lado de fora.
 */
export class Shop {
  readonly ext: Prop;
  readonly int: Prop;
  keeper: Worker;
  inside = false;
  readonly counter = new THREE.Vector3();
  private doorOut = new THREE.Vector3();
  private doorIn = new THREE.Vector3();
  private fade: HTMLDivElement;
  private busy = false;
  private c: number;
  private s: number;

  constructor(private a: Adventure) {
    const g = a.g, kc = g.kc;
    const smith = kc.buildings.doneOf('blacksmith') ?? kc.buildings.hall ?? kc.buildings.port;
    const port = kc.buildings.port.gate;
    const hall = (kc.buildings.hall ?? kc.buildings.port).pos;
    // ponto livre junto à ferraria, do lado do caminho Porto–Salão
    const seg = (x: number, z: number) => {
      const dx = hall.x - port.x, dz = hall.z - port.z;
      const t = Math.max(0, Math.min(1, ((x - port.x) * dx + (z - port.z) * dz) / (dx * dx + dz * dz)));
      return { x: port.x + dx * t, z: port.z + dz * t };
    };
    const near = seg(smith.pos.x, smith.pos.z);
    const dl = Math.hypot(near.x - smith.pos.x, near.z - smith.pos.z) || 1;
    const R = Math.hypot(smith.spec.w, smith.spec.d) / 2 + 7.5;
    const want = { x: smith.pos.x + ((near.x - smith.pos.x) / dl) * R, z: smith.pos.z + ((near.z - smith.pos.z) / dl) * R };
    const at = a.findOpen(want.x, want.z, 6.2, 34, 0.2);
    const front = seg(at.x, at.z);
    let yaw = Math.atan2(front.x - at.x, front.z - at.z);
    if (Math.hypot(front.x - at.x, front.z - at.z) < 5) yaw = Math.atan2(at.x - smith.pos.x, at.z - smith.pos.z);
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    // terreno nivelado sob a casa (o piso da sala é o próprio chão) e vegetação rasteira removida
    const y = g.world.heightAt(at.x, at.z);
    const lot = { pos: new THREE.Vector3(at.x, y, at.z), yaw, spec: { w: ARMORY.extW, d: ARMORY.extD } };
    const bs = kc.buildings as unknown as { flatten(b: unknown, k: number): void; clearGround(b: unknown): void };
    bs.flatten(lot, 1);
    bs.clearGround(lot);
    const ek = armoryKit();
    this.ext = new Prop(a.propTex, ek, at.x, y, at.z, yaw, 6, g.nav);
    g.scene.add(this.ext.group);
    this.ext.world(ek.points.door.x, 0, ek.points.door.z, this.doorOut);
    const ik = armoryInteriorKit();
    this.int = new Prop(a.propTex, ik, at.x, y, at.z, yaw, 4);
    this.int.group.visible = false;
    // luz de lanterna: o interior não recebe sol (o forro faz sombra), então ganha brilho próprio
    this.int.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m || !m.isMeshStandardMaterial || m.emissiveIntensity > 1) return;
      m.emissive = new THREE.Color(0x8a7458);
      m.emissiveMap = m.map;
      m.emissiveIntensity = m.map ? 0.5 : 0.22;
      m.needsUpdate = true;
    });
    g.scene.add(this.int.group);
    this.int.world(ik.points.counter.x, 0, ik.points.counter.z, this.counter);
    this.int.world(ik.points.door.x, 0, ik.points.door.z, this.doorIn);
    this.display();
    // o armeiro, de avental de couro, atrás do balcão
    const kp = this.int.world(ik.points.keeper.x, 0, ik.points.keeper.z);
    const w = g.units.spawnWorker('worker_m_b', kp.x, kp.z, null, 'Armeiro Duarte');
    kc.prepWorker(w);
    w.staff = true;
    (w as unknown as { quest: boolean }).quest = true;
    w.setRole({ label: 'Armeiro', update: () => {}, onEvent: () => {}, dispose: () => {} });
    w.place(kp.x, kp.z, yaw);
    w.anchored = true;
    w.avatar.attachObject('apron', leatherApron(), 'cloak' as never);
    this.keeper = w;

    this.fade = document.createElement('div');
    this.fade.className = 'afade';
    document.body.appendChild(this.fade);
    a.addInteraction({ id: 'shop-enter', label: 'Entrar', icon: 'door', r: 2.4, pos: () => (this.inside ? null : this.doorOut), run: () => this.go(true) });
    a.addInteraction({ id: 'shop', label: 'Comprar', icon: 'buy', r: 1.7, pos: () => (this.inside ? this.counter : null), run: () => a.hud.openShop() });
    a.addInteraction({ id: 'shop-exit', label: 'Sair', icon: 'door', r: 1.5, pos: () => (this.inside ? this.doorIn : null), run: () => this.go(false) });
  }

  /** armas expostas: os próprios modelos do jogo, nas réguas das paredes */
  private display() {
    const eq = (this.a.g.units as unknown as { eq: EquipmentMaterials }).eq;
    const { w, d } = ARMORY;
    const put = (o: THREE.Object3D, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      o.traverse((m) => ((m as THREE.Mesh).castShadow = false));
      this.int.group.add(o);
    };
    // fundo: espadas de ponta para baixo
    const swords: GearId[] = ['swordSimple', 'swordShort', 'swordGuard', 'swordLong'];
    swords.forEach((id, i) => put(createTool(GEAR[id].model!, eq), -1.5 + i * 1.0, 2.05, -d / 2 + 0.1, 0, 0, Math.PI));
    // esquerda: escudos; direita: arcos
    const shields: GearId[] = ['shieldWood', 'shieldOak', 'shieldIron'];
    shields.forEach((id, i) => put(createTool(GEAR[id].model!, eq), -w / 2 + 0.12, 1.75, -0.9 + i * 1.3, 0, Math.PI / 2, 0));
    const bows: GearId[] = ['bowSimple', 'bowHunter', 'bowPatrol', 'bowLong'];
    bows.forEach((id, i) => {
      const b = new BowRig(eq);
      b.rest();
      b.arrow.visible = false;
      b.flame.visible = false;
      if (GEAR[id].tone !== undefined) b.setTone(GEAR[id].tone!);
      put(b.obj, w / 2 - 0.1, 1.75, -1.1 + i * 0.95, 0, -Math.PI / 2, 0);
    });
  }

  private local(x: number, z: number) {
    const dx = x - this.ext.x, dz = z - this.ext.z;
    return { x: dx * this.c - dz * this.s, z: dx * this.s + dz * this.c };
  }
  /** dentro da sala: paredes e balcão limitam o passo */
  private walk = (x: number, z: number) => {
    const p = this.local(x, z);
    return Math.abs(p.x) < ARMORY.w / 2 - 0.4 && p.z < ARMORY.d / 2 - 0.4 && p.z > ARMORY.counterZ + 0.78;
  };
  /** câmera dentro da sala: encurta a órbita até caber e não sai pelas paredes nem pelo forro */
  private camLimit = (pos: THREE.Vector3, look: THREE.Vector3) => {
    const hw = ARMORY.w / 2 - 0.25, hd = ARMORY.d / 2 - 0.25, y0 = this.ext.y + 0.35, y1 = this.ext.y + ARMORY.h - 0.3;
    const fits = (k: number) => {
      const x = look.x + (pos.x - look.x) * k, y = look.y + (pos.y - look.y) * k, z = look.z + (pos.z - look.z) * k;
      const p = this.local(x, z);
      return Math.abs(p.x) < hw && Math.abs(p.z) < hd && y > y0 && y < y1;
    };
    let k = 1;
    while (k > 0.15 && !fits(k)) k -= 0.05;
    pos.set(look.x + (pos.x - look.x) * k, look.y + (pos.y - look.y) * k, look.z + (pos.z - look.z) * k);
    pos.y = Math.min(y1, Math.max(y0, pos.y));
  };

  /** transição de entrada/saída: escurece, troca fachada ↔ interior e põe Arven do outro lado da porta */
  private go(enter: boolean) {
    const c = this.a.arven;
    if (!c || this.busy || !c.alive) return;
    this.busy = true;
    this.fade.classList.add('on');
    setTimeout(() => {
      this.set(enter);
      setTimeout(() => {
        this.fade.classList.remove('on');
        this.busy = false;
      }, 140);
    }, 260);
  }
  /** troca imediata (testes e transição) */
  set(enter: boolean) {
    const c = this.a.arven!, cam = this.a.g.heroes.cam;
    const yaw = this.ext.yaw;
    this.inside = enter;
    this.ext.group.visible = !enter;
    this.int.group.visible = enter;
    c.bounds = enter ? this.walk : null;
    cam.limit = enter ? this.camLimit : null;
    const p = enter ? this.doorIn : this.doorOut;
    c.vel.set(0, 0);
    c.place(p.x, p.z, enter ? yaw + Math.PI : yaw);
    cam.snap(c.pos, c.yaw);
    document.body.classList.toggle('arven-indoor', enter);
    if (!enter) this.a.hud.closePanel();
  }
  /** posição a salvar quando Arven está dentro da loja */
  safePos() {
    return this.inside ? { x: this.doorOut.x, z: this.doorOut.z, yaw: this.ext.yaw } : null;
  }

  update(_dt: number) {
    // o armeiro só é desenhado com Arven dentro da loja
    this.keeper.avatar.root.visible = this.inside;
  }
}
