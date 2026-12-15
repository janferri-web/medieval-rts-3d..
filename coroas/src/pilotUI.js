import { technique, techniquePower, braced } from "./seals.js";
import { nextUnlock, level as heroLevel, life, stages } from "./legacy.js";
import { talentsUI } from "./royalShop.js";
import { pic } from "./art.js";
import { champion } from "./game.js";
import { escortSize, guards } from "./pilot.js";
import { dist } from "./world.js";

export function pilotControls() {
  const root = document.createElement("div");
  root.id = "pilot";
  document.body.insertBefore(root, document.getElementById("modal"));
  root.innerHTML = `<div id="stick" role="group" aria-label="Mover o herói"><span></span><b></b></div>
 <div id="duel">
 <button class="orb swap" data-act="swap" aria-label="Trocar entre espada e arco" hidden><b></b><span>Trocar</span></button>
 <button class="orb evade" data-act="roll" aria-label="Esquivar">${pic("boots")}<span>Esquiva</span></button>
 <button class="orb strike" data-act="strike" aria-label="Atacar alvo próximo">${pic("battle")}<span>Atacar</span></button>
 <button class="orb protect" data-act="protect" aria-label="Defender">${pic("shield")}<span>Defesa</span></button>
 ${[2, 3].map((i) => '<button class="orb cast c' + i + '" data-act="cast-' + i + '"><b></b><span></span></button>').join("")}
 </div>
 <div id="squad"><strong id="aid"></strong><button data-act="escort">${pic("flag")}<span>Escolta</span><b></b></button>
 <button data-act="halt" aria-label="Parar ou cancelar mira">■ <span>Parar</span></button></div>
 <div id="returning"></div>`;
  const stick = root.querySelector("#stick"),
    ball = stick.querySelector("b"),
    squad = root.querySelector("[data-act=escort]"),
    attack = root.querySelector(".strike"),
    guard = root.querySelector(".protect"),
    spellsUI = [...root.querySelectorAll(".cast")],
    status = root.querySelector("#returning");
  const keys = new Set();
  let pointer = null,
    x = 0,
    z = 0,
    showRealm = -1;
  function reset() {
    pointer = null;
    x = z = 0;
    ball.style.transform = "";
    stick.classList.remove("held");
    keys.clear();
  }
  function turn(e) {
    if (pointer !== e.pointerId) return;
    const b = stick.getBoundingClientRect(),
      r = b.width * 0.34,
      dx = e.clientX - b.left - b.width / 2,
      dz = e.clientY - b.top - b.height / 2,
      l = Math.max(r, Math.hypot(dx, dz));
    x = dx / l;
    z = dz / l;
    ball.style.transform = "translate(" + x * r + "px," + z * r + "px)";
  }
  stick.onpointerdown = (e) => {
    if (pointer != null || e.button !== 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    stick.setPointerCapture(pointer);
    stick.classList.add("held");
    turn(e);
  };
  stick.onpointermove = turn;
  stick.onlostpointercapture =
    stick.onpointerup =
    stick.onpointercancel =
      (e) => {
        if (e.pointerId === pointer) reset();
      };
  window.addEventListener("blur", reset);
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  function vector(yaw) {
    const key = (a, b) => +(keys.has(a) || keys.has(b));
    const a = x + key("d", "arrowright") - key("a", "arrowleft"),
      b = z + key("s", "arrowdown") - key("w", "arrowup");
    if (Math.hypot(a, b) < 0.11) return null;
    const c = Math.cos(yaw),
      d = Math.sin(yaw);
    return { x: a * c + b * d, z: -a * d + b * c };
  }
  function render(s, f, tool) {
    const active = !!f.heroMode;
    document.body.classList.toggle("piloting", active);
    if (!active) return;
    const h = champion(s, f),
      group = guards(s, f),
      count = h ? group.filter((u) => dist(u, h) <= 12).length : 0;
    root.classList.toggle("down", !h);
    status.textContent = !h
      ? "Retorno à praça em " +
        Math.max(0, Math.ceil((f.revive || 0) - s.time)) +
        " s"
      : "";
    if (!h) return;
    const moving = s.units.filter(
      (u) =>
        u.team === f.id &&
        u.hp > 0 &&
        u.relief &&
        !u.relief.patrol &&
        u.relief.lead === h.id &&
        dist(h, u) > 18,
    ).length;
    root.querySelector("#aid").textContent = moving
      ? "A caminho · " + moving
      : "";
    squad.setAttribute("aria-pressed", !!f.escortRequested);
    squad.querySelector("span").textContent = !f.escortRequested
      ? "Pedir escolta"
      : group.length === 0
        ? "Aguardando"
        : count < f.squad.length
          ? "A caminho"
          : "Escolta";
    squad.querySelector("b").textContent = f.escortRequested
      ? count + "/" + f.squad.length
      : "×" + escortSize;
    squad.title = f.escortRequested
      ? "Editar escolta · " +
        count +
        " por perto, " +
        (group.length - count) +
        " a caminho"
      : "Solicitar até seis soldados";
    const aiming = tool.startsWith("aim");
    root.querySelector("[data-act=halt] span").textContent = aiming
      ? "Cancelar"
      : "Parar";
    attack.classList.toggle(
      "chosen",
      h.mark != null || h.focus != null || h.expedition != null,
    );
    const roll = root.querySelector(".evade"),
      left = Math.ceil((h.rollReady || 0) - s.time);
    roll.disabled = left > 0;
    roll.querySelector("span").textContent = left > 0 ? left + " s" : "Esquiva";
    const defending = braced(h, s.time),
      counter = h.counterUntil > s.time;
    const swap = root.querySelector(".swap");
    swap.hidden = f.id !== 2;
    const weapon = f.id === 2 && !h.blade ? "arrow" : "battle";
    if (attack.dataset.weapon !== weapon) {
      attack.dataset.weapon = weapon;
      attack.querySelector(".art").outerHTML = pic(weapon);
      swap.querySelector("b").innerHTML = pic(h.blade ? "arrow" : "battle");
      swap.title = h.blade ? "Usar arco" : "Usar espada";
    }
    swap.disabled = !!(
      h.bracing ||
      h.roll ||
      h.casting > s.time ||
      h.contact > s.time ||
      h.swapUntil > s.time
    );
    guard.querySelector("span").textContent = defending ? "Guarda" : "Defesa";
    guard.classList.toggle("chosen", !!defending);
    guard.setAttribute("aria-pressed", !!defending);
    attack.classList.toggle("counter", counter);
    attack.querySelector("span").textContent = counter
      ? "Revidar"
      : h.focus != null
        ? "Cerco"
        : "Atacar";
    spellsUI.forEach((b) => {
      const i = Number(b.dataset.act.slice(5));
      const [name, desc, , key] = technique(f, i);
      if (showRealm !== f.id) {
        b.querySelector("b").innerHTML = pic(key);
        b.title =
          name +
          " · " +
          desc +
          (technique(f, i)[5] ? " · Toque no terreno" : "");
        b.setAttribute("aria-label", name);
      }
      const delay = Math.ceil((h.cool?.[i] || 0) - s.time),
        locked = i === 3 && heroLevel(f) < 5;
      b.querySelector("span").textContent = locked
        ? "Nv. 5"
        : delay > 0
          ? delay + " s"
          : technique(f, i)[9];
      b.disabled = delay > 0;
      b.setAttribute("aria-pressed", tool === "aim" + i);
      b.style.setProperty(
        "--remaining",
        Math.max(
          0,
          Math.min(1, ((h.cool?.[i] || 0) - s.time) / cooldown(f, i)),
        ) *
          360 +
          "deg",
      );
      b.classList.toggle("locked", locked);
      b.classList.toggle("chosen", tool === "aim" + i);
    });
    showRealm = f.id;
  }
  return { reset, keys, vector, render };
}
import {
  roster,
  skillPoints,
  homeThreat,
  candidates,
  outstanding,
} from "./pilot.js";
import { title } from "./game.js";
import { cooldown } from "./heroes.js";
import { illustrate } from "./art.js";
import { portrait } from "./portraits.js";
import { heroes } from "./game.js";

export function escortSheet(w, s, f, draft) {
  const current = guards(s, f),
    free = candidates(w, s, f),
    troops = [...current, ...free];
  const waiting = outstanding({ squad: draft }, troops).length;
  const held = homeThreat(w, s, f);
  const summary = held
    ? "Defesa do reino em curso. Novos pedidos aguardam."
    : draft.length
      ? draft.length -
        waiting +
        " disponíveis · " +
        waiting +
        " aguardando reforços"
      : "O Conselho envia os livres e recruta se houver recursos.";
  return `<article class="heroSheet"><div class="headHero">${pic("flag")}<h1>Escolta</h1><b>${draft.length} / ${escortSize}</b><button data-act="resume" aria-label="Fechar">×</button></div>
 <p>${summary}</p>
 <div class="roster">${roster
   .map((kind) => {
     const count = draft.filter((k) => k === kind).length;
     const assigned = current.filter((u) => u.kind === kind).length,
       spare = free.filter((u) => u.kind === kind).length;
     const ready = assigned + spare;
     return `<div><strong>${illustrate("train-" + kind, title[kind])}</strong><small>${assigned ? assigned + " na escolta · " : ""}${spare} livres${count > ready ? " · faltam " + (count - ready) : ""}</small>
  <section><button aria-label="Remover ${title[kind]}" data-act="drop-${kind}" ${count ? "" : "disabled"}>−</button><b>${count}</b><button aria-label="Adicionar ${title[kind]}" data-act="add-${kind}" ${draft.length === escortSize ? "disabled" : ""}>+</button></section></div>`;
   })
   .join(
     "",
   )}</div><footer><button data-act="dismiss" ${f.escortRequested ? "" : "disabled"}>Dispensar</button><button data-act="sendEscort" class="gold" ${draft.length ? "" : "disabled"}>Confirmar escolta</button></footer></article>`;
}
export function portraitHUD(s, f, h) {
  const points = skillPoints(f),
    xp = f.heroXP || 0,
    lvl = heroLevel(f),
    choose = stages.some((n, i) => lvl >= n && f.perks?.[i] == null);
  return `<button class="face" data-act="findHero" aria-label="Seguir herói">${portrait(f)}<i>${lvl}</i></button>
 <button class="vitals" data-act="skills"><b>${heroes[f.id]}<span>${Math.ceil(h?.hp || 0)} PV</span></b>
 <i><u style="width:${(100 * (h?.hp || 0)) / life(f)}%"></u></i><small>${xp} XP · ${choose ? "Talento +" : points > 0 ? "Evoluir +" + points : "Poderes"}</small></button>
 <button class="learn ${points > 0 || choose ? "available" : ""}" data-act="skills" aria-label="Evoluir habilidades">${pic("crown")}</button>
 <button data-act="shop" aria-label="Loja do herói" class="wallet">${pic("gold")}<small>${f.coins || 0}</small></button>`;
}
export function skillSheet(f) {
  const points = skillPoints(f);
  return `<article class="heroSheet"><div class="headHero">${portrait(f)}<h1>${heroes[f.id]}</h1><b>${points} pt · ${f.heroXP || 0} XP</b><button data-act="resume" aria-label="Fechar">×</button></div>
 ${talentsUI(f)}
 <p>Por ponto · +12% de dano base e −6% de recarga.</p>
 <p class="awakening">${heroLevel(f) >= 10 ? "Suprema II" : "Nível 10"} · +30% de dano · ${["clone por 11 s", "mais 1,5 m de raio", "descarga reforçada"][f.id]}.</p>
 <div class="talents arts">${[2, 3]
   .map((i) => {
     const [name, description, , key] = technique(f, i);
     const rank = f.runes?.[i] || 0,
       locked = i === 3 && heroLevel(f) < 5;
     const damage = Math.round(
       techniquePower(f, i) *
         (key === "manto" ? 1 : 1 + 0.025 * (heroLevel(f) - 1)),
     );
     const unit =
       key === "manto" ? " proteção" : key === "duplo" ? " por golpe" : " dano";
     const desc =
       heroLevel(f) >= 10 && key === "sepulcro"
         ? description.replace("Raio 6 m", "Raio 7,5 m")
         : description;
     const required = nextUnlock(f, i),
       ready = heroLevel(f) >= required;
     return `<button data-act="learn-${i}" ${points > 0 && ready ? "" : "disabled"}>${pic(key)}<div><b>${name}${locked ? "" : " · " + (rank + 1) + "/5"}</b><small>${heroLevel(f) >= 10 && f.id === 0 ? desc.replace("9 s", "11 s") : desc}</small>
   <small>${locked ? "Libera no nível 5" : damage + unit + " · " + cooldown(f, i) + " s" + (!ready && rank < 4 ? " · Próx. nv. " + required : "")}</small></div><strong>${rank === 4 ? "✓" : !ready ? "" : "+"}</strong></button>`;
   })
   .join(
     "",
   )}</div><footer><button data-act="shop">Loja</button><button data-act="resume" class="gold">Voltar ao jogo</button></footer></article>`;
}
