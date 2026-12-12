import * as THREE from 'three';
import type { FactionId } from '../combat/Targets';
import type { BuildingSystem } from '../buildings/BuildingSystem';
import type { WorldMap } from '../world/WorldMap';
import { TERRITORY_R, BuildingId } from '../buildings/BuildingTypes';

export interface TerritorySource {
  x: number;
  z: number;
  r: number;
  faction: FactionId;
}

/**
 * Território dos reinos (Reinos Rivais): círculos em volta do Salão Real, do Porto, dos Fortes e das
 * Torres prontos (raios em `TERRITORY_R`) e áreas conquistadas (ruína inimiga limpa por quem a tomou).
 * Constrói-se dentro do próprio território; Torre e Forte podem avançar até `reach` m além dele; nada se
 * constrói no território vivo de outro reino. Contorno desenhado sobre o relevo durante a construção.
 */
export class Territory {
  /** áreas tomadas (ruína limpa): valem para quem limpou */
  readonly conquered: TerritorySource[] = [];
  readonly group = new THREE.Group();
  /** quanto Torre/Forte podem passar da borda do território */
  reach = 35;
  private lines: THREE.Mesh[] = [];
  private stamp = '';
  private colors: Partial<Record<FactionId, THREE.Color>> = {};

  constructor(
    private world: WorldMap,
    private systems: () => { faction: FactionId; sys: BuildingSystem; color: THREE.Color }[],
  ) {
    this.group.name = 'territorio';
    this.group.visible = false;
  }

  sources(faction?: FactionId): TerritorySource[] {
    const out: TerritorySource[] = [];
    for (const { faction: f, sys } of this.systems()) {
      if (faction && f !== faction) continue;
      for (const b of sys.buildings) {
        const r = TERRITORY_R[b.spec.id];
        if (!r || !b.done || !b.alive) continue;
        out.push({ x: b.pos.x, z: b.pos.z, r, faction: f });
      }
    }
    for (const c of this.conquered) if (!faction || c.faction === faction) out.push(c);
    return out;
  }

  /** dono do ponto (fonte mais "profunda": maior folga até a borda); null = terra de ninguém */
  ownerAt(x: number, z: number): FactionId | null {
    let best: FactionId | null = null, bd = 0;
    for (const s of this.sources()) {
      const k = s.r - Math.hypot(x - s.x, z - s.z);
      if (k > bd) {
        bd = k;
        best = s.faction;
      }
    }
    return best;
  }
  inside(f: FactionId, x: number, z: number, pad = 0) {
    for (const s of this.sources(f)) if (Math.hypot(x - s.x, z - s.z) < s.r + pad) return true;
    return false;
  }
  /** território vivo de outro reino (edifícios inimigos de pé) */
  inEnemy(f: FactionId, x: number, z: number) {
    for (const s of this.sources()) if (s.faction !== f && Math.hypot(x - s.x, z - s.z) < s.r * 0.85) return true;
    return false;
  }
  /** motivo para não construir (null = pode) */
  check(f: FactionId, id: BuildingId, x: number, z: number, hasHall: boolean): string | null {
    if (this.inEnemy(f, x, z)) return 'território inimigo';
    // primeiro Salão: em qualquer lugar fora do território alheio
    if (id === 'hall' && !hasHall) return null;
    const pad = id === 'tower' || id === 'fort' || id === 'hall' ? this.reach : 0;
    if (!this.inside(f, x, z, pad)) return 'fora do território';
    return null;
  }
  /** área tomada ao limpar a ruína de um edifício inimigo */
  conquer(f: FactionId, x: number, z: number, r: number) {
    this.conquered.push({ x, z, r: Math.min(30, Math.max(14, r)), faction: f });
    this.stamp = '';
  }

  setColor(f: FactionId, c: THREE.Color) {
    this.colors[f] = c;
  }

  /** contorno de cada reino sobre o relevo (refeito quando as fontes mudam) */
  show(on: boolean) {
    this.group.visible = on;
    if (on) this.refresh();
  }
  refresh() {
    const src = this.sources();
    const key = src.map((s) => `${s.faction}${s.x | 0},${s.z | 0},${s.r}`).join(';');
    if (key === this.stamp) return;
    this.stamp = key;
    for (const l of this.lines) {
      l.geometry.dispose();
      l.removeFromParent();
    }
    this.lines.length = 0;
    const byF = new Map<FactionId, TerritorySource[]>();
    for (const s of src) {
      if (!byF.has(s.faction)) byF.set(s.faction, []);
      byF.get(s.faction)!.push(s);
    }
    for (const [f, list] of byF) {
      // fita do contorno: só os trechos de cada círculo fora dos outros círculos do mesmo reino
      const pos: number[] = [];
      const W = this.world;
      for (const s of list) {
        const n = Math.max(48, Math.round(s.r * 1.2));
        let prev: [number, number] | null = null;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2;
          const x = s.x + Math.cos(a) * s.r, z = s.z + Math.sin(a) * s.r;
          const covered = list.some((o) => o !== s && Math.hypot(x - o.x, z - o.z) < o.r - 0.5);
          if (covered || !W.isPlayable(x, z)) {
            prev = null;
            continue;
          }
          if (prev) {
            const [px, pz] = prev;
            const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz) || 1;
            const nx = (-dz / l) * 0.45, nz = (dx / l) * 0.45;
            const y0 = Math.max(W.groundAt(px, pz), 0) + 0.35, y1 = Math.max(W.groundAt(x, z), 0) + 0.35;
            pos.push(px - nx, y0, pz - nz, px + nx, y0, pz + nz, x + nx, y1, z + nz, px - nx, y0, pz - nz, x + nx, y1, z + nz, x - nx, y1, z - nz);
          }
          prev = [x, z];
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: this.colors[f] ?? 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 7;
      m.frustumCulled = false;
      this.lines.push(m);
      this.group.add(m);
    }
  }

  serialize() {
    return this.conquered.map((c) => [c.faction, Math.round(c.x), Math.round(c.z), c.r] as const);
  }
  load(d: readonly (readonly [FactionId, number, number, number])[] | undefined) {
    this.conquered.length = 0;
    for (const [faction, x, z, r] of d ?? []) this.conquered.push({ faction, x, z, r });
    this.stamp = '';
  }
}
