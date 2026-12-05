import * as THREE from 'three';
import type { ChunkGrid } from '../render/InstancedLayer';
import { globalUniforms } from '../render/GlobalUniforms';

/** Foco do streaming num quadro. */
export interface StreamFocus {
  /** ponto de interesse principal (alvo da câmera estratégica ou o herói) */
  x: number;
  z: number;
  /** direção horizontal da vista (normalizada) */
  fx: number;
  fz: number;
  /** velocidade do foco (m/s) — a área carregada se adianta ao movimento */
  vx: number;
  vz: number;
  /** raio desejado (m) */
  r: number;
}

/** Ponto que mantém setores carregados (ex.: navio em movimento → margens do rio). */
export interface StreamInterest {
  x: number;
  z: number;
  r: number;
}

/** histerese entre carregar e descarregar um setor (m) */
const HYST = 64;

/**
 * Streaming do mundo por setores (os chunks de 32 m da `ChunkGrid`).
 *
 * - Carregado = a vegetação, as pedras, as unidades e os edifícios do setor são desenhados; os
 *   buffers de instâncias na GPU só contêm setores carregados (as camadas crescem e encolhem com
 *   histerese e liberam a memória de vídeo) e a cobertura rasteira do cerrado é gerada/descartada.
 * - O terreno mantém sempre o LOD grosso (proxy do mapa inteiro); os LODs finos são construídos e
 *   descartados pela distância (TerrainSystem).
 * - Centro = foco + 25 % do raio na direção da vista + 2 s de velocidade; o raio acompanha o zoom
 *   (estratégico) ou é fixo (terceira pessoa). A borda é suave: as instâncias encolhem antes de o
 *   setor sair (`uStreamR`/`uStreamC`).
 * - Setores fora da área continuam simulados de forma simplificada: as unidades seguem a lógica
 *   (trabalho, entregas, combate), só a animação/pose cai para ~4 Hz e nada é desenhado.
 */
export class WorldStreamer {
  readonly center = new THREE.Vector2();
  radius = 480;
  private goalR = 480;
  private interests: StreamInterest[] = [];
  /** estatísticas */
  loads = 0;
  unloads = 0;
  activeCount = 0;
  /** muda quando o conjunto de setores ativos muda */
  version = 0;
  private first = true;

  constructor(private grid: ChunkGrid) {
    this.activeCount = grid.active.length;
  }

  setInterests(list: StreamInterest[]) {
    this.interests = list;
  }

  /** O setor que contém o ponto está carregado? */
  isActive(x: number, z: number): boolean {
    const g = this.grid;
    return g.active[g.chunkIndex(x, z)] === 1;
  }

  /** Pré-carga: centra a área num ponto imediatamente (troca de câmera, teletransporte). */
  prefetch(x: number, z: number, r = this.radius) {
    this.center.set(x, z);
    this.radius = this.goalR = r;
    return this.apply(true);
  }

  /** Atualiza centro/raio e os setores ativos; retorna true se algo mudou. */
  update(dt: number, f: StreamFocus): boolean {
    const look = f.r * 0.25;
    const cx = f.x + f.fx * look + f.vx * 2;
    const cz = f.z + f.fz * look + f.vz * 2;
    this.goalR = f.r;
    if (this.first) {
      this.first = false;
      this.center.set(cx, cz);
      this.radius = f.r;
    } else {
      // segue o foco com suavidade (sem "pulos" de setores a cada quadro)
      const k = 1 - Math.exp(-dt * 3);
      this.center.x += (cx - this.center.x) * k;
      this.center.y += (cz - this.center.y) * k;
      this.radius += (this.goalR - this.radius) * (1 - Math.exp(-dt * 1.5));
    }
    return this.apply(false);
  }

  private apply(force: boolean): boolean {
    const g = this.grid;
    const R = this.radius;
    const C = this.center;
    globalUniforms.uStreamR.value = R;
    globalUniforms.uStreamC.value.copy(C);
    let changed = false;
    let n = 0;
    for (let j = 0; j < g.nz; j++)
      for (let i = 0; i < g.nx; i++) {
        const k = j * g.nx + i;
        const x0 = g.x0 + i * g.size, z0 = g.z0 + j * g.size;
        const d = rectDist(C.x, C.y, x0, z0, g.size);
        let want: number;
        if (d < R) want = 1;
        else if (d > R + HYST) want = 0;
        else want = force ? 1 : g.active[k];
        if (want === 0)
          for (const p of this.interests)
            if (rectDist(p.x, p.z, x0, z0, g.size) < p.r) {
              want = 1;
              break;
            }
        if (want !== g.active[k]) {
          g.active[k] = want;
          changed = true;
          if (want) this.loads++;
          else this.unloads++;
        }
        n += want;
      }
    this.activeCount = n;
    if (changed) {
      g.touch();
      this.version++;
    }
    return changed;
  }
}

/** distância 2D de um ponto a um quadrado [x0, x0+s] × [z0, z0+s] */
function rectDist(x: number, z: number, x0: number, z0: number, s: number) {
  const dx = Math.max(x0 - x, 0, x - (x0 + s));
  const dz = Math.max(z0 - z, 0, z - (z0 + s));
  return Math.hypot(dx, dz);
}
