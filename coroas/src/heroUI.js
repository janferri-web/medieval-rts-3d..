import { branches, pairPreview } from "./masteryUI.js";
import { heroFace as portrait } from "./portraits.js";
import { spellTime } from "./mastery.js";
import { pic, skillArt } from "./art.js";
import {
  heroHealth,
  gear,
  refund,
  equipped,
  spells,
  passives,
  cooldown,
} from "./heroes.js";
import { heroes } from "./game.js";
const colors = ["#ffcb64", "#ffad79", "#82dbff"];
const title = (f) => heroes[f.id];
export function skillBar(s, h, f, tool) {
  const rank = h.rank || 0,
    xp = h.xp || 0;
  const buttons = spells[f.id]
    .map(([name, desc, cd, key, dur, r], i) => {
      const seconds = Math.ceil((h.cool?.[i] || 0) - s.time);
      const locked = i === 3 && !rank;
      const label = locked ? "50 XP" : seconds > 0 ? seconds + " s" : name;
      return `<button data-act="cast-${i}" class="rune ${tool === "aim" + i ? "targeting" : ""}" ${locked || seconds > 0 ? "disabled" : ""} title="${name} · ${key === "heal" && f.path === 0 ? "Cura 45 PV" : desc} · ${r} m · ${cooldown(f, i)} s"><i>${i + 1}</i>${pic(skillArt[key])}<span>${label}</span></button>`;
    })
    .join("");
  return `<div class="spellbar" style="--realm:${colors[f.id]}"><button data-act="journal" class="grimoire"><b>${title(f)} · ${rank}</b><span>${Math.ceil(h.hp)} PV</span><meter max="${heroHealth}" value="${h.hp}"></meter><span>${xp} XP</span></button>${buttons}<button data-act="arsenal" class="bag">${pic("eclipse")}Arsenal</button><button data-act="tactics" class="orders">${pic("flag")}Ordens</button><button data-act="close" aria-label="Dispensar">×</button></div>`;
}
export function arsenal(s, f, h, choice, notice) {
  const bag = f.items || [],
    gold = Math.floor(f.stock[2]);
  const cards = gear
    .map(
      (
        [name, cost, role, desc, icon, color],
        i,
      ) => `<button class="relic" style="--hue:${color}" data-act="item-${i}" aria-pressed="${i === choice}">
 <div class="relicArt">${pic(icon)}</div><b>${name}</b>
 <span>${equipped(f, i) ? "✓ Equipado" : pic("gold") + cost}</span></button>`,
    )
    .join("");
  const [name, cost, role, desc, icon, color] = gear[choice],
    own = equipped(f, choice);
  const reason =
    h?.kind !== "hero"
      ? "Herói indisponível"
      : own
        ? ""
        : bag.length >= 4
          ? "Quatro espaços ocupados"
          : gold < cost
            ? "Faltam " + (cost - gold) + " de ouro"
            : "";
  return `<article class="vault" style="--hue:${color}"><div class="vhead">${portrait(f)}<div><small>${title(f)} &nbsp; / &nbsp; ${f.name}</small><h1>Arsenal Real</h1></div><strong>${pic("gold")}${gold} <span>ouro</span></strong><button data-act="returnHero" aria-label="Fechar">×</button></div>
 <div class="vbody"><div class="stockroom">${cards}</div>
 <section class="inspect"><small>${role}</small><h2>${name}</h2><p>${desc}</p>${pairPreview(f, choice, !reason)}
 <div class="receipt" role="status">${reason || notice || (own ? "Equipado nesta partida" : "Disponível nesta partida")}</div>
 <button class="gold" data-act="${own ? "sell" : "buy"}-${choice}" ${reason ? "disabled" : ""}>${own ? "Vender" : "Comprar"} ${pic("gold")}${own ? refund(choice) : cost}</button></section></div>
 <div class="equipped"><b>Equipados &nbsp; ${bag.length}/4</b>${Array.from({ length: 4 }, (_, i) => (bag[i] == null ? `<span>${i + 1}</span>` : `<button data-act="item-${bag[i]}" title="${gear[bag[i]][0]}">${pic(gear[bag[i]][4])}</button>`)).join("")}<small>Revenda por 70% do preço<br>Equipamento válido nesta partida</small></div></article>`;
}
export function journal(s, f, h) {
  const [passive, desc] = passives[f.id];
  return `<article class="vault tome"><div class="vhead">${portrait(f)}<div><small>Habilidades &nbsp; / &nbsp; Grau ${h.rank || 0}</small><h1>${title(f)}</h1></div><strong>${h.xp || 0} XP</strong><button data-act="returnHero" aria-label="Fechar">×</button></div>
 ${branches(f, h)}
 <p><b>${passive} · Passiva</b> &nbsp; ${f.id === 2 && f.path === 1 ? desc.replace("50%", "75%") : desc}</p><div class="scrolls">${spells[f.id].map(([name, text, cd, key, dur, r, area, delay, dmg], i) => `<section>${pic(skillArt[key])}<div><b>${i + 1} · ${name}</b><p>${key === "heal" && f.path === 0 ? "Cura 45 PV" : text}${dur ? " por " + spellTime(f, i, dur) + " s" : ""}${i === 2 && f.id ? " · " + dmg + " de dano" : ""}</p><small>${i < 2 ? "Imediata" : i === 2 ? "Direcional" : "Suprema · 50 XP"} · ${r} m · Recarga ${cooldown(f, i)} s</small></div></section>`).join("")}</div>
 <p>Ganhe XP por abates próximos e pela caça. A cada 50 XP, +8% de dano básico até o grau 3.</p></article>`;
}
