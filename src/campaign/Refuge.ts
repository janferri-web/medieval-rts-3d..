import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Building, kitShape } from '../buildings/Building';
import { Prop, campfireKit, tracksKit } from '../arven/QuestModels';
import type { Worker } from '../units/Worker';
import type { CharacterVariant } from '../units/CharacterAssets';
import type { Deposit } from '../resources/Deposits';
import { REFUGE } from './CampaignConfig';

const S = 1.22; // escala dos modelos do kit (= BALANCE.charScale)

/**
 * Refúgio de Branor (etapa 3 · O Rei Perdido): acampamento do kit (`acampamento_branor`) num recuo da
 * serra a oeste, longe da vista da margem e da capital, com a horta em terraço ao lado. Nada aparece
 * antes da etapa 3; nenhum marcador no ponto exato — o jogador segue as pistas (marcas, fogueira,
 * rastros), cada uma achada por uma unidade do reino perto dela, e cada achado descobre a área da
 * seguinte. Chegar ao acampamento (com ou sem todas as pistas) dispara o encontro uma única vez:
 * Branor e os dois leais, terreno aliado, jazidas de enxofre e o plano do cerco.
 */
export class Refuge {
  /** encontro com Branor já aconteceu (dispara uma vez) */
  found = false;
  /** pistas achadas (índices de REFUGE.clues) */
  clues = new Set<number>();
  /** posição final do acampamento (escolhida uma vez e salva) */
  site: { x: number; z: number; yaw: number } | null = null;
  readonly sulfur: Deposit[] = [];
  private built = false;
  private props: Prop[] = [];
  private objs: THREE.Object3D[] = [];
  private blocks: [number, number, number, number, number][] = [];
  private npcs: Worker[] = [];
  private checkT = 0;
  private loading: Promise<void> | null = null;
  onClue: ((i: number) => void) | null = null;
  onFound: (() => void) | null = null;

  constructor(private g: Game) {}

  private get kit() {
    return Building.rpKit;
  }

  /** jazidas de enxofre: criadas sempre na mesma ordem (índices salvos dos mineiros), ocultas até o encontro */
  ensureDeposits() {
    if (this.sulfur.length) return;
    const g = this.g;
    for (const d of REFUGE.sulfur) {
      const dep = g.deposits.add(g.world, { kind: 'sulfur', x: d.x, z: d.z, seed: d.seed });
      dep.hidden = true;
      dep.group.visible = false;
      this.sulfur.push(dep);
    }
  }
  /** encontro: as jazidas aparecem e passam a bloquear a passagem (rochas reais) */
  private revealDeposits() {
    for (const d of this.sulfur) {
      if (!d.hidden) continue;
      d.hidden = false;
      d.group.visible = true;
      for (const b of d.blockers) this.g.nav.disc(b.x, b.z, b.r, 1);
      this.g.campaign.fog.reveal(d.center.x, d.center.z, 26);
    }
  }

  /** lugar plano e livre para o acampamento perto do alvo (determinístico; salvo depois de escolhido) */
  private chooseSite() {
    if (this.site) return this.site;
    const g = this.g, T = REFUGE.camp;
    const shape = kitShape(this.kit!, 'acampamento_branor', S);
    let best: { x: number; z: number; yaw: number; s: number } | null = null;
    for (let r = 0; r <= 36; r += 3)
      for (let a = 0; a < (r ? 16 : 1); a++) {
        const x = T.x + Math.cos((a / 16) * Math.PI * 2) * r, z = T.z + Math.sin((a / 16) * Math.PI * 2) * r;
        let ok = true, hmin = 1e9, hmax = -1e9;
        const c = Math.cos(T.yaw), s = Math.sin(T.yaw);
        for (let lx = -7; lx <= 7 && ok; lx += 1.75)
          for (let lz = -5.5; lz <= 5.5 && ok; lz += 1.375) {
            const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
            if (!g.world.isPlayable(px, pz) || g.world.waterDepth(px, pz) > 0 || !g.nav.isFree(px, pz)) ok = false;
            const h = g.world.heightAt(px, pz);
            hmin = Math.min(hmin, h);
            hmax = Math.max(hmax, h);
          }
        if (!ok || hmax - hmin > 1.6) continue;
        const score = hmax - hmin + r * 0.03;
        if (!best || score < best.s) best = { x, z, yaw: T.yaw, s: score };
      }
    void shape;
    this.site = best ? { x: best.x, z: best.z, yaw: best.yaw } : { x: T.x, z: T.z, yaw: T.yaw };
    return this.site;
  }

  /** monta o cenário (etapa ≥ 3): acampamento, horta, pistas e os três personagens */
  build() {
    if (this.built || !this.kit) return;
    this.built = true;
    const g = this.g, kit = this.kit;
    const site = this.chooseSite();
    const y = this.siteY(site.x, site.z, site.yaw);
    const place = (id: string, x: number, z: number, yaw: number, yy: number) => {
      const o = kit.mesh(id, 0);
      o.scale.setScalar(S);
      o.position.set(x, yy, z);
      o.rotation.y = yaw;
      o.name = 'refugio.' + id;
      g.scene.add(o);
      this.objs.push(o);
      // colisão: forma real do modelo (muretas por segmento, tendas, bancos, caixotes), vãos abertos
      const sh = kitShape(kit, id, S);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const [bx, bz, hw, hd] of sh.blocks) {
        const wx = x + bx * c + bz * s, wz = z - bx * s + bz * c;
        g.nav.orect(wx, wz, hw, hd, yaw, 1);
        this.blocks.push([wx, wz, hw, hd, yaw]);
      }
      return sh;
    };
    const camp = place('acampamento_branor', site.x, site.z, site.yaw, y);
    // horta em terraço ao lado (encaixe do acampamento)
    const hr = camp.points.horta_referencia ?? new THREE.Vector3(7.65 * S, 0, 0);
    const hp = this.local(site, hr.x, hr.z);
    place('horta_refugio', hp.x, hp.z, site.yaw, g.world.heightAt(hp.x, hp.z) - 0.04);
    // pistas (adereços procedurais com a forma real ocupada)
    const tex = this.g.adventure.propTex;
    REFUGE.clues.forEach((cl, i) => {
      const kitc = cl.kind === 'fire' ? campfireKit() : tracksKit(cl.steps ?? [[0, 0, cl.yaw], [0.35, 0.7, cl.yaw], [-0.05, 1.4, cl.yaw], [0.3, 2.1, cl.yaw], [-0.1, 2.8, cl.yaw]]);
      const p = new Prop(tex, kitc, cl.x, g.world.heightAt(cl.x, cl.z), cl.z, cl.yaw, 1, cl.kind === 'fire' ? g.nav : undefined);
      p.group.name = 'refugio.pista' + i;
      g.scene.add(p.group);
      this.props.push(p);
    });
    void this.spawnNpcs(site, camp.points);
  }

  /** altura do acampamento: média do chão sob a planta (o modelo não tem piso) */
  private siteY(x: number, z: number, yaw: number) {
    const W = this.g.world;
    let s = 0, n = 0;
    const c = Math.cos(yaw), si = Math.sin(yaw);
    for (let lx = -5; lx <= 5; lx += 2.5)
      for (let lz = -3.5; lz <= 3.5; lz += 1.75) {
        s += W.heightAt(x + lx * c + lz * si, z - lx * si + lz * c);
        n++;
      }
    return s / n - 0.05;
  }
  private local(site: { x: number; z: number; yaw: number }, lx: number, lz: number) {
    const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
    return new THREE.Vector3(site.x + lx * c + lz * s, 0, site.z - lx * s + lz * c);
  }

  /** Branor e os leais (malhas importadas, carregadas só na campanha): postos fixos dos encaixes */
  private async spawnNpcs(site: { x: number; z: number; yaw: number }, pts: Record<string, THREE.Vector3>) {
    const g = this.g;
    const want: CharacterVariant[] = ['branor', 'leal_a', 'leal_b'];
    const chars = g.characters as unknown as { has?(v: CharacterVariant): boolean };
    this.loading ??= g.characters.load(want.filter((v) => !chars.has?.(v)), g.q.anisotropy);
    try {
      await this.loading;
    } catch (e) {
      console.warn('refúgio: personagens indisponíveis', e);
      return;
    }
    const spots: [CharacterVariant, string, string, string][] = [
      ['branor', 'branor_dialogo', 'Branor', 'Rei dos Vardanos'],
      ['leal_a', 'leal_a', 'Leal vardano', 'Guarda do refúgio'],
      ['leal_b', 'leal_b', 'Leal vardana', 'Guarda do refúgio'],
    ];
    for (const [v, key, name, label] of spots) {
      const lp = pts[key] ?? new THREE.Vector3();
      const p = this.local(site, lp.x, lp.z);
      const f = g.nav.nearestFree(p.x, p.z, 3);
      const w = g.units.spawnWorkerIn(v, f?.x ?? p.x, f?.y ?? p.z, name, g.work, 'wind');
      (w as unknown as { quest: boolean }).quest = true;
      w.staff = true;
      const post = new THREE.Vector3(w.pos.x, 0, w.pos.z);
      // de frente para a trilha de acesso (+Z local do acampamento)
      const yaw = site.yaw;
      w.setRole({
        label,
        update: () => {
          if (w.moving || w.action) return;
          if (Math.hypot(w.pos.x - post.x, w.pos.z - post.z) > 2) w.moveTo(post.x, post.z, undefined, { clip: 'walk' });
          else w.faceTo(yaw);
        },
        onEvent: () => {},
        dispose: () => {},
      });
      w.place(w.pos.x, w.pos.z, yaw);
      this.npcs.push(w);
    }
  }

  get branor() {
    return this.npcs[0] ?? null;
  }
  get center() {
    const s = this.chooseSite();
    return new THREE.Vector3(s.x, 0, s.z);
  }

  /** área aliada do refúgio: construir e minerar livres */
  allied(x: number, z: number) {
    if (!this.found || !this.site) return false;
    return Math.hypot(x - this.site.x, z - this.site.z) < REFUGE.alliedR;
  }

  update(dt: number) {
    if (!this.built) return;
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = 0.5;
    const g = this.g;
    const near = (x: number, z: number, r: number) =>
      g.units.units.some((u) => u.faction === 'kingdom' && !u.dead && !u.carrier && Math.hypot(u.pos.x - x, u.pos.z - z) < r);
    if (!this.found) {
      REFUGE.clues.forEach((cl, i) => {
        if (this.clues.has(i) || !near(cl.x, cl.z, 9)) return;
        this.clues.add(i);
        // a próxima pista (ou o recuo da serra) fica descoberta: o rastro continua visível
        const nx = REFUGE.clues[i + 1] ?? null;
        if (nx) g.campaign.fog.reveal(nx.x, nx.z, 14);
        this.onClue?.(i);
      });
      const c = this.center;
      if (near(c.x, c.z, 16)) this.encounter();
    }
  }

  private encounter() {
    if (this.found) return;
    this.found = true;
    const c = this.center;
    this.g.campaign.fog.reveal(c.x, c.z, REFUGE.alliedR);
    this.revealDeposits();
    this.onFound?.();
  }

  serialize() {
    return { found: this.found, clues: [...this.clues], site: this.site };
  }
  load(d: ReturnType<Refuge['serialize']> | undefined) {
    if (!d) return;
    this.site = d.site ?? null;
    this.clues = new Set(d.clues ?? []);
    if (d.found) {
      this.found = true;
      this.revealDeposits();
    }
  }
}
