/** Culturas disponíveis (etapa 4): batata, quinoa, cevada e fava. */
export type CropId = 'potato' | 'quinoa' | 'barley' | 'fava';
export const CROP_IDS: CropId[] = ['potato', 'quinoa', 'barley', 'fava'];

export interface CropSpec {
  id: CropId;
  name: string;
  /** espaçamento entre fileiras e entre plantas na fileira (m) */
  rowSpacing: number;
  plantSpacing: number;
  /** tempo (s de jogo) de semente a maduro — multiplicado por BALANCE.farm.growthScale */
  growTime: number;
  /** alimento por planta colhida */
  yieldPerPlant: number;
  /** como planta: em covas (agachado) ou a lanço */
  sowing: 'plant' | 'broadcast';
  /** como colhe */
  harvest: 'dig' | 'cutPanicle' | 'reap' | 'pick';
  /** recipiente da colheita */
  container: 'basket' | 'sack' | 'sheaf';
  /** precisa de água por perto (m), 0 = não */
  needsWaterWithin: number;
  color: string;
}

export const CROPS: Record<CropId, CropSpec> = {
  potato: { id: 'potato', name: 'Batata', rowSpacing: 0.8, plantSpacing: 0.4, growTime: 260, yieldPerPlant: 0.5, sowing: 'plant', harvest: 'dig', container: 'basket', needsWaterWithin: 0, color: '#6f8a3e' },
  quinoa: { id: 'quinoa', name: 'Quinoa', rowSpacing: 0.65, plantSpacing: 0.42, growTime: 300, yieldPerPlant: 0.4, sowing: 'broadcast', harvest: 'cutPanicle', container: 'sack', needsWaterWithin: 0, color: '#b0533a' },
  barley: { id: 'barley', name: 'Cevada', rowSpacing: 0.5, plantSpacing: 0.36, growTime: 240, yieldPerPlant: 0.35, sowing: 'broadcast', harvest: 'reap', container: 'sheaf', needsWaterWithin: 0, color: '#c9a95e' },
  fava: { id: 'fava', name: 'Fava', rowSpacing: 0.7, plantSpacing: 0.34, growTime: 280, yieldPerPlant: 0.45, sowing: 'plant', harvest: 'pick', container: 'basket', needsWaterWithin: 90, color: '#62825c' },
};

/** Estágios visuais da planta conforme o crescimento g (0..1, ≥1 = madura/colheita). */
export type PlantStage = 0 | 1 | 2 | 3 | 4; // muda, jovem, intermediária, adulta, madura
export function stageOf(g: number): PlantStage {
  return g < 0.16 ? 0 : g < 0.4 ? 1 : g < 0.7 ? 2 : g < 1 ? 3 : 4;
}
