// 2.0 • Identidade dos reinos por capítulo. No Capítulo 2 o império de
// Valdória ocupa um índice de reino (src/chapter.js: roles): nome, cor, pano,
// orla e herói passam a ser os imperiais. Sem papéis, tudo volta ao original.
import { names, colors, heroes } from "./game.js";
import { IMPERIO } from "./chapter.js";

let original = null;
export let empireId = null;
export function applyIdentity(roles) {
  original ??= {
    names: names.slice(),
    colors: colors.slice(),
    heroes: heroes.slice(),
  };
  names.splice(0, 3, ...original.names);
  colors.splice(0, 3, ...original.colors);
  heroes.splice(0, 3, ...original.heroes);
  empireId = roles ? roles.empire : null;
  if (!roles) return;
  const e = roles.empire;
  names[e] = IMPERIO.nome;
  colors[e] = IMPERIO.cor;
  heroes[e] = IMPERIO.heroi;
}
// Pano e orla (heraldry.js) só na vista: chamado por view.js.
export function dressHeraldry(cloth, trim, saved = dressHeraldry.saved) {
  dressHeraldry.saved = saved ??= { cloth: cloth.slice(), trim: trim.slice() };
  cloth.splice(0, 3, ...saved.cloth);
  trim.splice(0, 3, ...saved.trim);
  if (empireId == null) return;
  cloth[empireId] = IMPERIO.pano;
  trim[empireId] = IMPERIO.orla;
}
