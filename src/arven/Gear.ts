import type { IconName } from '../ui/Icons';
import type { ToolKind } from '../units/Equipment';

export type GearSlot = 'sword' | 'bow' | 'shield' | 'armor';
export type GearId =
  | 'swordSimple' | 'swordShort' | 'swordGuard' | 'swordLong'
  | 'bowSimple' | 'bowHunter' | 'bowPatrol' | 'bowLong'
  | 'shieldWood' | 'shieldOak' | 'shieldIron'
  | 'armorCloth' | 'armorLeather' | 'armorMail';

export interface GearSpec {
  id: GearId;
  slot: GearSlot;
  name: string;
  desc: string;
  icon: IconName;
  /** preço na Loja do Armeiro (0 = não vendido: inicial ou recompensa) */
  price: number;
  /** espada: dano do primeiro golpe e velocidade dos golpes (1 = normal) */
  dmg?: number;
  speed?: number;
  /** arco: dano por flecha e intervalo entre disparos (s) */
  interval?: number;
  /** escudo: fração do dano bloqueada e resistência (golpes aparados com o fôlego cheio) */
  protect?: number;
  sturdy?: number;
  /** armadura: fração do dano absorvida e peso (kg) */
  defense?: number;
  weight?: number;
  /** modelo 3D (espadas/escudos) e tom do arco */
  model?: ToolKind;
  tone?: number;
}

/** Equipamentos de Arven: iniciais, recompensas do rei e mercadorias do armeiro. Tons sóbrios. */
export const GEAR: Record<GearId, GearSpec> = {
  swordSimple: { id: 'swordSimple', slot: 'sword', name: 'Espada simples', desc: 'Lâmina de ferro da milícia do Porto.', icon: 'sword', price: 0, dmg: 30, speed: 1, model: 'sword' },
  swordShort: { id: 'swordShort', slot: 'sword', name: 'Espada curta de aço', desc: 'Leve e rápida; bate um pouco mais forte que a de ferro.', icon: 'sword', price: 95, dmg: 31, speed: 1.14, model: 'shortSword' },
  swordGuard: { id: 'swordGuard', slot: 'sword', name: 'Espada da Guarda', desc: 'Aço da guarda do rei, entregue por serviços ao reino.', icon: 'gSwordGuard', price: 0, dmg: 33, speed: 1, model: 'guardSword' },
  swordLong: { id: 'swordLong', slot: 'sword', name: 'Espada longa', desc: 'Lâmina comprida e pesada: golpes fortes, um pouco mais lentos.', icon: 'gSwordLong', price: 170, dmg: 36, speed: 0.92, model: 'longSword' },
  bowSimple: { id: 'bowSimple', slot: 'bow', name: 'Arco simples', desc: 'Arco de freixo dos caçadores da aldeia.', icon: 'gBow', price: 0, dmg: 26, interval: 1.45, tone: 0x4a3626 },
  bowHunter: { id: 'bowHunter', slot: 'bow', name: 'Arco de caça', desc: 'Curto e ágil: dispara mais depressa.', icon: 'gBow', price: 110, dmg: 27, interval: 1.15, tone: 0x5c4630 },
  bowPatrol: { id: 'bowPatrol', slot: 'bow', name: 'Arco de Patrulha', desc: 'Arco dos batedores do reino, cerca de 15% mais forte que o simples.', icon: 'gBowPatrol', price: 0, dmg: 30, interval: 1.45, tone: 0x3a3028 },
  bowLong: { id: 'bowLong', slot: 'bow', name: 'Arco longo de teixo', desc: 'Grande alcance e flecha pesada; demora mais a armar.', icon: 'gBowPatrol', price: 185, dmg: 37, interval: 1.75, tone: 0x6a4a2c },
  shieldWood: { id: 'shieldWood', slot: 'shield', name: 'Escudo de madeira', desc: 'Tábuas de pinho com umbo de ferro.', icon: 'gShield', price: 0, protect: 0.7, sturdy: 6, model: 'woodShield' },
  shieldOak: { id: 'shieldOak', slot: 'shield', name: 'Escudo de carvalho ferrado', desc: 'Carvalho grosso com aro e travessas de ferro.', icon: 'gShield', price: 85, protect: 0.84, sturdy: 9, model: 'oakShield' },
  shieldIron: { id: 'shieldIron', slot: 'shield', name: 'Escudo chapeado', desc: 'Madeira coberta de chapa de ferro batido.', icon: 'gShieldIron', price: 195, protect: 0.93, sturdy: 13, model: 'ironShield' },
  armorCloth: { id: 'armorCloth', slot: 'armor', name: 'Roupa de viagem', desc: 'Lã e couro macio: não pesa, quase não protege.', icon: 'gArmor', price: 0, defense: 0, weight: 2 },
  armorLeather: { id: 'armorLeather', slot: 'armor', name: 'Gibão de couro', desc: 'Armadura leve de couro fervido sob a capa.', icon: 'gArmor', price: 90, defense: 0.14, weight: 6 },
  armorMail: { id: 'armorMail', slot: 'armor', name: 'Cota de malha', desc: 'Anéis de ferro rebitados: boa defesa, peso considerável.', icon: 'gArmorMail', price: 240, defense: 0.28, weight: 14 },
};

export const GEAR_SLOTS: GearSlot[] = ['sword', 'bow', 'shield', 'armor'];
export const SLOT_NAME: Record<GearSlot, string> = { sword: 'Espada', bow: 'Arco', shield: 'Escudo', armor: 'Armadura' };

/** linhas de comparação de uma peça (rótulo, valor formatado e valor numérico para a seta) */
export function gearStats(g: GearSpec): { label: string; text: string; v: number; lowerBetter?: boolean }[] {
  switch (g.slot) {
    case 'sword':
      return [
        { label: 'Dano', text: String(g.dmg), v: g.dmg! },
        { label: 'Velocidade', text: `${Math.round(g.speed! * 100)}%`, v: g.speed! },
      ];
    case 'bow':
      return [
        { label: 'Dano', text: String(g.dmg), v: g.dmg! },
        { label: 'Intervalo', text: `${g.interval!.toFixed(2).replace('.', ',')} s`, v: g.interval!, lowerBetter: true },
      ];
    case 'shield':
      return [
        { label: 'Proteção', text: `${Math.round(g.protect! * 100)}%`, v: g.protect! },
        { label: 'Resistência', text: `${g.sturdy} golpes`, v: g.sturdy! },
      ];
    default:
      return [
        { label: 'Defesa', text: `${Math.round(g.defense! * 100)}%`, v: g.defense! },
        { label: 'Peso', text: `${g.weight} kg`, v: g.weight!, lowerBetter: true },
      ];
  }
}

/**
 * Bens pessoais de Arven: moedas (separadas do tesouro do reino), peças possuídas e a peça
 * equipada em cada espaço. Trocar uma peça não mexe nas outras.
 */
export class Loadout {
  coins = 0;
  readonly owned = new Set<GearId>(['swordSimple', 'bowSimple', 'shieldWood', 'armorCloth']);
  readonly equipped: Record<GearSlot, GearId> = { sword: 'swordSimple', bow: 'bowSimple', shield: 'shieldWood', armor: 'armorCloth' };
  /** avisado quando o equipamento ou as moedas mudam */
  onChange?: () => void;

  get(slot: GearSlot) {
    return GEAR[this.equipped[slot]];
  }
  has(id: GearId) {
    return this.owned.has(id);
  }
  /** acrescenta ao inventário (recompensa ou compra); falso se já possuía */
  add(id: GearId) {
    if (this.owned.has(id)) return false;
    this.owned.add(id);
    this.onChange?.();
    return true;
  }
  equip(id: GearId) {
    if (!this.owned.has(id)) return false;
    this.equipped[GEAR[id].slot] = id;
    this.onChange?.();
    return true;
  }
  earn(n: number) {
    this.coins += Math.max(0, Math.round(n));
    this.onChange?.();
  }
  /** compra: desconta uma única vez e põe a peça no inventário */
  buy(id: GearId): 'ok' | 'owned' | 'poor' | 'unsold' {
    const g = GEAR[id];
    if (g.price <= 0) return 'unsold';
    if (this.owned.has(id)) return 'owned';
    if (this.coins < g.price) return 'poor';
    this.coins -= g.price;
    this.owned.add(id);
    this.onChange?.();
    return 'ok';
  }
  list(slot: GearSlot) {
    return (Object.keys(GEAR) as GearId[]).filter((k) => GEAR[k].slot === slot && this.owned.has(k)).map((k) => GEAR[k]);
  }
  serialize() {
    return { coins: this.coins, owned: [...this.owned], eq: { ...this.equipped } };
  }
  load(d: ReturnType<Loadout['serialize']> | undefined) {
    if (!d) return;
    this.coins = d.coins ?? 0;
    for (const k of d.owned ?? []) if (k in GEAR) this.owned.add(k);
    for (const s of GEAR_SLOTS) {
      const id = d.eq?.[s];
      if (id && id in GEAR && this.owned.has(id) && GEAR[id].slot === s) this.equipped[s] = id;
    }
    this.onChange?.();
  }
}
