import * as THREE from 'three';
import type { Game } from '../core/Game';
import type { Soldier } from '../units/Soldier';
import type { WindKit } from '../wind/WindKit';
import { flagMaterial, flagTexture } from '../buildings/Castle';
import { patchMaterial } from '../render/Materials';
import { FACTIONS } from '../naval/ShipTypes';
import { CHAPADA } from '../world/MapConfig';
import { POSTS, type PostDef } from './CampaignConfig';

export type PostState = 'oculto' | 'ocupado' | 'disputado' | 'seguro' | 'bandeira';

const STATE_LABEL: Record<PostState, string> = {
  oculto: 'desconhecido',
  ocupado: 'ocupado por Ravian',
  disputado: 'em disputa',
  seguro: 'seguro',
  bandeira: 'bandeira hasteada',
};

/** estado de um posto da fronteira em jogo */
export class Post {
  state: PostState = 'oculto';
  garrison: Soldier[] = [];
  /** guarda de cada soldado (volta para cá se se afastar demais) */
  homes = new Map<Soldier, THREE.Vector2>();
  props: { obj: THREE.Object3D; block: [number, number, number, number, number] }[] = [];
  flag: THREE.Group | null = null;
  /** estruturas inimigas desmontadas */
  cleared = false;
  /** contra-ataque: 0 = não agendado, >0 = s restantes, -1 = já aconteceu */
  counterT = 0;
  counter: Soldier[] = [];
  /** tempo com o inimigo no centro e ninguém do reino (posto perdido) */
  lostT = 0;
  /** soldados da guarnição salvos (recriados na carga) */
  alive: number;
  constructor(readonly def: PostDef) {
    this.alive = def.garrison.length;
  }
  get held() {
    return this.state === 'seguro' || this.state === 'bandeira';
  }
  get label() {
    return STATE_LABEL[this.state];
  }
}

/**
 * Postos da fronteira (campanha): guarnições das forças de Ravian em pontos da Chapada. Conquista em
 * etapas — ocupado → disputado (tropas do reino na área) → seguro (guarnição derrotada) → bandeira
 * hasteada. Depois da bandeira, um contra-ataque local (uma única vez) vem da direção da capital; se o
 * reino abandona a área e o inimigo fica no centro, o posto volta a ser ocupado. A guarnição não
 * persegue além da área (permite recuar e tentar de novo). Cada posto seguro libera construção num
 * raio (`buildR`), revela o entorno e dá o benefício descrito (`value`).
 */
export class Frontier {
  readonly posts = POSTS.map((d) => new Post(d));
  readonly group = new THREE.Group();
  private checkT = 0;
  private flagMat: THREE.Material | null = null;
  private poleMat: THREE.MeshStandardMaterial | null = null;
  /** chamado quando um posto muda de estado (campanha avança etapas, avisos) */
  onChange: ((p: Post, prev: PostState) => void) | null = null;

  constructor(private g: Game) {
    this.group.name = 'campaign.frontier';
    g.scene.add(this.group);
  }

  get(id: string) {
    return this.posts.find((p) => p.def.id === id)!;
  }

  private kit(): WindKit | null {
    return (this.g as unknown as { wind?: { kit: WindKit } }).wind?.kit ?? null;
  }

  /** ativa os postos de uma etapa: guarnição, estruturas e estandarte de Ravian */
  activate(stage: number) {
    for (const p of this.posts) if (p.state === 'oculto' && p.def.stage <= stage) this.occupy(p, p.alive);
  }

  private occupy(p: Post, n: number) {
    const g = this.g, d = p.def;
    p.state = 'ocupado';
    p.garrison = [];
    p.homes.clear();
    if (!p.cleared && !p.props.length) this.buildProps(p);
    const kinds = d.garrison.slice(0, n);
    kinds.forEach((k, i) => {
      const a = (i / Math.max(1, kinds.length)) * Math.PI * 2 + d.x * 0.01;
      const r = k === 'archer' ? d.r * 0.25 : d.r * 0.45;
      const q = g.nav.nearestFree(d.x + Math.cos(a) * r, d.z + Math.sin(a) * r, 14) ?? new THREE.Vector2(d.x, d.z);
      const s = g.units.spawnSoldier(k, q.x, q.y, `Guarda de Ravian`, 'ravian');
      s.yaw = Math.atan2(CHAPADA.landing.x - q.x, CHAPADA.landing.z - q.y);
      p.garrison.push(s);
      p.homes.set(s, q.clone());
    });
    p.alive = p.garrison.length;
  }

  /** torre de vigia, abrigo e estandarte de Ravian (modelos do País do Vento), com colisão */
  private buildProps(p: Post) {
    const kit = this.kit();
    if (!kit) return;
    const g = this.g, d = p.def;
    for (const pr of d.props) {
      const m = kit.get(pr.model);
      const o = kit.mesh(pr.model);
      const x = d.x + pr.dx, z = d.z + pr.dz;
      o.position.set(x, g.world.heightAt(x, z) - 0.05, z);
      o.rotation.y = pr.yaw;
      o.name = 'post.' + d.id + '.' + pr.model;
      this.group.add(o);
      const hw = (m.box.max.x - m.box.min.x) / 2, hd = (m.box.max.z - m.box.min.z) / 2;
      const cx = (m.box.max.x + m.box.min.x) / 2, cz = (m.box.max.z + m.box.min.z) / 2;
      const c = new THREE.Vector2(cx, cz).rotateAround(new THREE.Vector2(), -pr.yaw);
      const block: [number, number, number, number, number] = [x + c.x, z - c.y, hw, hd, pr.yaw];
      g.nav.orect(block[0], block[1], block[2], block[3], block[4], 1);
      p.props.push({ obj: o, block });
    }
  }

  /** desmonta as estruturas abandonadas (madeira aproveitada); a passagem fica livre */
  clearProps(p: Post) {
    if (p.cleared || !p.held) return 0;
    const g = this.g;
    for (const pr of p.props) {
      g.nav.orect(pr.block[0], pr.block[1], pr.block[2], pr.block[3], pr.block[4], -1);
      g.naval.fx.emit('dust', pr.obj.position.x, pr.obj.position.y + 1, pr.obj.position.z, 18, { vy: 1.5, spread: 2.5 });
      pr.obj.removeFromParent();
    }
    const wood = p.props.length * 25;
    p.props = [];
    p.cleared = true;
    g.kc.economy.stock.wood += wood;
    g.kc.economy.changed();
    return wood;
  }

  /** hasteia a bandeira do reino (precisa de tropas na área) */
  raiseFlag(p: Post) {
    if (p.state !== 'seguro') return false;
    p.state = 'bandeira';
    this.placeFlag(p);
    if (p.def.counter && p.counterT === 0) p.counterT = p.def.counter.delay;
    this.g.campaign.fog.reveal(p.def.x, p.def.z, p.def.r + 40);
    this.onChange?.(p, 'seguro');
    return true;
  }

  private placeFlag(p: Post) {
    if (p.flag) return;
    const g = this.g, d = p.def;
    this.flagMat ??= flagMaterial(flagTexture(new THREE.Color(FACTIONS.kingdom.color)), false);
    if (!this.poleMat) {
      this.poleMat = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8 });
      patchMaterial(this.poleMat, {});
    }
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 7.5, 8).translate(0, 3.75, 0), this.poleMat);
    pole.castShadow = true;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5, 12, 4).translate(1.2, 0, 0), this.flagMat);
    cloth.position.set(0.08, 6.6, 0);
    cloth.castShadow = true;
    grp.add(pole, cloth);
    const q = g.nav.nearestFree(d.x, d.z, 6) ?? new THREE.Vector2(d.x, d.z);
    grp.position.set(q.x, g.world.heightAt(q.x, q.y), q.y);
    grp.name = 'post.' + d.id + '.flag';
    this.group.add(grp);
    g.nav.disc(q.x, q.y, 0.4, 1);
    p.flag = grp;
  }
  private lowerFlag(p: Post) {
    if (!p.flag) return;
    this.g.nav.disc(p.flag.position.x, p.flag.position.z, 0.4, -1);
    p.flag.removeFromParent();
    p.flag = null;
  }

  /** contagem de soldados do reino e de Ravian na área */
  private census(p: Post) {
    const d = p.def;
    let k = 0, h = 0;
    for (const u of this.g.units.units) {
      if (u.dead || u.kind === 'worker' || u.carrier) continue;
      const dd = Math.hypot(u.pos.x - d.x, u.pos.z - d.z);
      if (dd > d.r) continue;
      if (u.faction === 'kingdom') k++;
      else if (u.faction === 'ravian') h++;
    }
    return { k, h };
  }

  update(dt: number) {
    const g = this.g;
    for (const p of this.posts) {
      p.garrison = p.garrison.filter((s) => !s.dead);
      p.counter = p.counter.filter((s) => !s.dead);
      // guarnição não persegue além da área: volta à guarda
      for (const s of p.garrison) {
        const h = p.homes.get(s);
        if (!h || s.transfer) continue;
        const far = Math.hypot(s.pos.x - p.def.x, s.pos.z - p.def.z) > p.def.r + 30;
        if (far) {
          s.target = null;
          if (!s.moving) s.moveTo(h.x, h.y, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
        }
      }
      if (p.counterT > 0 && p.state === 'bandeira') {
        p.counterT -= dt;
        if (p.counterT <= 0) this.counterAttack(p);
      }
    }
    this.checkT -= dt;
    if (this.checkT > 0) return;
    const step = 0.5 - this.checkT;
    this.checkT = 0.5;
    for (const p of this.posts) {
      if (p.state === 'oculto') continue;
      const prev = p.state;
      const { k, h } = this.census(p);
      p.alive = p.garrison.length;
      if (p.state === 'ocupado' && k > 0) p.state = 'disputado';
      else if (p.state === 'disputado') {
        if (h === 0 && !p.garrison.length && k > 0) p.state = 'seguro';
        else if (k === 0) p.state = 'ocupado';
      } else if (p.held) {
        // inimigo no centro e ninguém do reino por perto: o posto cai
        const enemyAt = [...p.counter, ...p.garrison].some((s) => Math.hypot(s.pos.x - p.def.x, s.pos.z - p.def.z) < p.def.r * 0.5);
        p.lostT = enemyAt && k === 0 ? p.lostT + step : 0;
        if (p.lostT > 8) {
          p.lostT = 0;
          this.lowerFlag(p);
          p.state = 'ocupado';
          // os atacantes viram a nova guarnição
          for (const s of p.counter) {
            p.garrison.push(s);
            p.homes.set(s, new THREE.Vector2(s.pos.x, s.pos.z));
          }
          p.counter = [];
        }
      }
      if (p.state !== prev) this.onChange?.(p, prev);
    }
    void g;
  }

  /** contra-ataque local (uma vez): pequena coluna vinda da direção da capital */
  private counterAttack(p: Post) {
    const g = this.g, c = p.def.counter!;
    p.counterT = -1;
    const sx = p.def.x + c.from[0], sz = p.def.z + c.from[1];
    c.kinds.forEach((k, i) => {
      const q = g.nav.nearestFree(sx + (i % 3) * 2.2, sz + Math.floor(i / 3) * 2.2, 20);
      if (!q) return;
      const s = g.units.spawnSoldier(k, q.x, q.y, 'Coluna de Ravian', 'ravian');
      s.moveTo(p.def.x + (i % 3) * 2 - 2, p.def.z + Math.floor(i / 3) * 2, undefined, { clip: `${s.prefix}Run`, speed: s.runSpeed });
      p.counter.push(s);
    });
    g.kc.toasts.say(`Contra-ataque em ${p.def.name}!`, 'attack', true);
  }

  /** construção permitida? (fora da margem inicial só perto de um posto seguro e longe dos ocupados) */
  buildOk(x: number, z: number): string | null {
    if (z > CHAPADA.south + 10) return null;
    for (const p of this.posts) if ((p.state === 'ocupado' || p.state === 'disputado') && Math.hypot(x - p.def.x, z - p.def.z) < p.def.r + 20) return 'zona hostil';
    for (const p of this.posts) if (p.held && Math.hypot(x - p.def.x, z - p.def.z) < p.def.buildR) return null;
    // terreno aliado em volta do refúgio de Branor (depois do encontro)
    if (this.g.campaign.refuge?.allied(x, z)) return null;
    // apoio regional: base militar (40 m) e forte (60 m) concluídos ampliam a área segura
    for (const b of this.g.kc.buildings.buildings) {
      const r = b.spec.id === 'rp_fort' ? 60 : b.spec.id === 'rp_base' ? 40 : 0;
      if (r && b.done && Math.hypot(x - b.pos.x, z - b.pos.z) < r) return null;
    }
    return 'longe de um posto seguro';
  }

  /** posto seguro mais próximo (ponto de reunião dos colonos na fronteira) */
  nearestHeld(x: number, z: number) {
    let best: Post | null = null, bd = Infinity;
    for (const p of this.posts) {
      if (!p.held) continue;
      const d = Math.hypot(x - p.def.x, z - p.def.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  // ======================================================================== salvamento
  serialize() {
    return this.posts.map((p) => ({ id: p.def.id, s: p.state, n: p.garrison.length, c: p.cleared ? 1 : 0, t: p.counterT }));
  }
  load(d: ReturnType<Frontier['serialize']> | undefined) {
    if (!d) return;
    for (const e of d) {
      const p = this.posts.find((x) => x.def.id === e.id);
      if (!p) continue;
      p.cleared = !!e.c;
      p.counterT = e.t;
      p.alive = e.n;
      if (e.s === 'oculto') continue;
      if (e.s === 'ocupado' || e.s === 'disputado') {
        if (e.n > 0) this.occupy(p, e.n);
        else {
          p.state = 'seguro';
          if (!p.cleared) this.buildProps(p);
        }
      } else {
        p.state = e.s;
        if (!p.cleared) this.buildProps(p);
        if (e.s === 'bandeira') this.placeFlag(p);
      }
    }
  }
}
