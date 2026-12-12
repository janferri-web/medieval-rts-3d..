import { CLASSES, type UnitClass } from '../config/counters';
import { icon, type IconName } from './Icons';

/** ícone de cada classe de unidade (vantagens entre unidades) */
export const CLASS_ICON: Record<UnitClass, IconName> = {
  lightInf: 'soldier', heavyInf: 'sword', spear: 'spear', archer: 'arrow', lightCav: 'horse', heavyCav: 'lance', horseArcher: 'horseBow', siege: 'catapult', ship: 'ship', building: 'house',
};

/** "Forte contra / Fraco contra" com ícones e a armadura (corpo a corpo / projétil), sem texto longo */
export function counterRow(c: UnitClass, atk?: number, hp?: number): string {
  const I = CLASSES[c];
  const ic = (l: UnitClass[]) => l.map((x) => `<i title="${CLASSES[x].name}">${icon(CLASS_ICON[x])}</i>`).join('');
  const nums = `${atk !== undefined ? `<span title="Ataque">${icon('attack')}${Math.round(atk)}</span>` : ''}${hp !== undefined ? `<span title="Vida">${icon('health')}${Math.round(hp)}</span>` : ''}<span title="Armadura contra golpes / flechas">${icon('shield')}${Math.round(I.armor.melee * 100)}/${Math.round(I.armor.ranged * 100)}</span>`;
  return `<div class="vsrow"><div class="vsn">${nums}</div><div class="vsg" title="Forte contra">${icon('up')}${ic(I.strong)}</div><div class="vsb" title="Fraco contra">${icon('down')}${ic(I.weak)}</div></div>`;
}
