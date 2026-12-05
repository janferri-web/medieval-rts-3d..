import { Simplex2 } from '../utils/noise';
import { smoothstep } from '../utils/math';
import { AREIAS, MAP } from './MapConfig';

/**
 * Formações vegetais das Areias do Norte (funções puras de (x, z), usadas pela vegetação, pela
 * cobertura rasteira e pelo minimapa):
 * - cerradão: manchas de mata seca de árvores altas e copas que quase se tocam, sub-bosque de
 *   arbustos; centros em `AREIAS.cerradao` com borda irregular por ruído;
 * - capim dourado: campos úmidos de areia junto às veredas e ao córrego (`AREIAS.dourado`), com as
 *   hastes douradas densas; manchas menores pelo campo;
 * - fora delas: campo cerrado (capim, arvoretas tortas e arbustos espalhados) e dunas abertas.
 */
export interface AreiasZone {
  cerradao: number;
  dourado: number;
}

export function makeAreiasZones() {
  const n = new Simplex2(MAP.seed + 851);
  const out: AreiasZone = { cerradao: 0, dourado: 0 };
  const blob = (x: number, z: number, at: [number, number], r: number, wob: number) => {
    const d = Math.hypot(x - at[0], z - at[1]) + wob * r * 0.45;
    return 1 - smoothstep(r * 0.62, r * 1.05, d);
  };
  return (x: number, z: number): AreiasZone => {
    const wob = n.fbm(x / 48, z / 48, 3) + n.fbm(x / 15 + 9, z / 15, 2) * 0.3;
    let c = 0;
    for (const C of AREIAS.cerradao) c = Math.max(c, blob(x, z, C.at, C.r, wob));
    // capões pequenos espalhados pelo campo
    c = Math.max(c, smoothstep(0.52, 0.66, n.fbm(x / 70 + 40, z / 70, 3)) * 0.85);
    let g = 0;
    for (const D of AREIAS.dourado) g = Math.max(g, blob(x, z, D.at, D.r, -wob));
    g = Math.max(g, smoothstep(0.5, 0.64, n.fbm(x / 40 - 30, z / 40, 3)) * 0.7);
    out.cerradao = c;
    out.dourado = g * (1 - c);
    return out;
  };
}
