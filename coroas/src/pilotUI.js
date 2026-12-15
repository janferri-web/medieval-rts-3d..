import { bounty } from "./bounty.js";
import { technique, techniquePower, braced } from "./seals.js";
import { nextUnlock, level as heroLevel, life, stages } from "./legacy.js";
import { talentsUI } from "./royalShop.js";
import { pic } from "./art.js";
import { champion } from "./game.js";
import { escortSize, guards, techniquePrice } from "./pilot.js";
import { dist } from "./world.js";
import { reserveInfo } from "./march.js";
import { ESCOLTA, gloryLevel } from "./config/melhorias.js";
import { orders, orderLabel, orderIcon, escortOrder } from "./escort.js";
import { towerAction } from "./towers.js";
import { cost } from "./game.js";

export function pilotControls(onOrder = () => {}) {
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
 <button data-act="halt" aria-label="Parar ou cancelar mira">■ <span>Parar</span></button>
 <button class="tower" data-act="tower" aria-label="Torre de defesa">${pic("tower")}<span>Erguer</span></button>
 <button class="recall" data-act="recall" aria-label="Retornar à praça">${pic("home")}<span>Retornar</span></button></div>
 <div id="returning"></div>
 <div id="radial" hidden role="menu" aria-label="Ordens da escolta">${orders
   .map((k) => `<span role="menuitem" data-order="${k}">${pic(orderIcon[k])}<small>${orderLabel[k]}</small></span>`)
   .join("")}<i></i></div>`;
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
  // Menu radial: segurar o botão Escolta abre as cinco ordens; arrastar
  // escolhe, soltar confirma e voltar ao centro cancela. Toque curto continua
  // abrindo a ficha de tropas.
  const radial = root.querySelector("#radial"),
    items = [...radial.querySelectorAll("[data-order]")];
  const R = 92;
  let press = null,
    timer = 0,
    swallow = false,
    picked = null,
    ambushReady = false;
  function openRadial() {
    const r = squad.getBoundingClientRect();
    const cx = Math.max(R + 40, Math.min(innerWidth - R - 40, r.left + r.width / 2)),
      cy = Math.max(R + 36, Math.min(innerHeight - 40, r.top - 26));
    radial.style.left = cx + "px";
    radial.style.top = cy + "px";
    items.forEach((el, i) => {
      // Semicírculo acima do botão: nada cobre a escolta nem o analógico.
      const a = -Math.PI + (i * Math.PI) / 4;
      el.style.transform = `translate(${Math.cos(a) * R}px,${Math.sin(a) * R}px)`;
      el.dataset.angle = a;
    });
    items[2].querySelector("small").textContent = ambushReady ? "Disparar" : orderLabel.emboscar;
    radial.hidden = false;
    swallow = true;
    pick(null);
  }
  function pick(k) {
    picked = k;
    items.forEach((el) => el.classList.toggle("chosen", el.dataset.order === k));
    radial.classList.toggle("cancel", !k);
  }
  function closeRadial(apply) {
    clearTimeout(timer);
    timer = 0;
    const was = !radial.hidden;
    radial.hidden = true;
    press = null;
    if (was && apply && picked) onOrder(picked);
    picked = null;
  }
  squad.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || press != null) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    swallow = false;
    squad.setPointerCapture?.(e.pointerId);
    timer = setTimeout(openRadial, ESCOLTA.segurar * 1000);
  });
  squad.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id || radial.hidden) return;
    const r = radial.getBoundingClientRect();
    const dx = e.clientX - r.left,
      dy = e.clientY - r.top,
      d = Math.hypot(dx, dy);
    if (d < R * ESCOLTA.centro * 1.6) return pick(null);
    const a = Math.atan2(dy, dx);
    let best = null,
      gap = Infinity;
    for (const el of items) {
      const b = +el.dataset.angle,
        g = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      if (g < gap) {
        gap = g;
        best = el.dataset.order;
      }
    }
    pick(best);
  });
  const finish = (apply) => (e) => {
    if (!press || e.pointerId !== press.id) return;
    closeRadial(apply);
  };
  squad.addEventListener("pointerup", finish(true));
  squad.addEventListener("pointercancel", finish(false));
  squad.addEventListener("lostpointercapture", finish(true));
  // O clique que encerra um toque longo não abre a ficha.
  squad.addEventListener(
    "click",
    (e) => {
      if (!swallow) return;
      swallow = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
  // Melhoria 9 — espera do renascimento: contagem e barra, observar aliados
  // (a câmera respeita a visão do reino) e repetir a última escolta ao voltar.
  function waiting(s, f) {
    const total = f.reviveTotal || 45,
      left = Math.max(0, Math.ceil((f.revive || 0) - s.time)),
      k = f.revive ? Math.min(1, Math.max(0, 1 - (f.revive - s.time) / total)) : 0;
    const over = f.dead || s.winner != null || f.revive == null;
    const key = [left, Math.round(k * 50), !!f.reEscort, f.lastSquad?.length, over].join();
    if (status.dataset.key === key) return;
    status.dataset.key = key;
    status.innerHTML = over
      ? `<b>${f.dead ? "Reino eliminado" : "Batalha encerrada"}</b>`
      : `<b>${pic("helmet")}<span>Renasce em ${left} s</span></b><i><u style="width:${(k * 100).toFixed(1)}%"></u></i>
 <span class="watch"><button data-act="watch-prev" aria-label="Aliado anterior">◀</button><small>Aliados</small><button data-act="watch-next" aria-label="Próximo aliado">▶</button></span>${
   f.lastSquad?.length
     ? `<button class="again" data-act="reEscort" aria-pressed="${!!f.reEscort}" title="Repetir o último pedido de escolta ao renascer">${pic("flag")}<span>${f.reEscort ? "Escolta ✓" : "Escolta ×" + f.lastSquad.length}</span></button>`
     : ""
 }`;
  }
  function render(s, f, tool) {
    const active = !!f.heroMode;
    document.body.classList.toggle("piloting", active);
    if (!active) return;
    const h = champion(s, f),
      group = guards(s, f),
      count = h ? group.filter((u) => dist(u, h) <= 12).length : 0;
    root.classList.toggle("down", !h);
    if (!h) {
      waiting(s, f);
      return;
    }
    status.dataset.key = "";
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
    const order = escortOrder(f);
    ambushReady = order === "emboscar" && group.some((u) => u.ambush);
    squad.dataset.order = f.escortRequested ? order : "";
    const icon = f.escortRequested ? orderIcon[order] : "flag";
    if (squad.dataset.icon !== icon) {
      squad.dataset.icon = icon;
      squad.querySelector(".art").outerHTML = pic(icon);
    }
    squad.querySelector("span").textContent = !f.escortRequested
      ? "Pedir escolta"
      : group.length === 0
        ? "Aguardando"
        : order !== "proteger" || count >= f.squad.length
          ? orderLabel[order]
          : "A caminho";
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
    if (f.escortRequested) squad.title += " · segure para dar ordens";
    const aiming = tool.startsWith("aim");
    root.querySelector("[data-act=halt] span").textContent = aiming
      ? "Cancelar"
      : "Parar";
    attack.classList.toggle(
      "chosen",
      h.mark != null || h.focus != null || h.expedition != null,
    );
    // Torre: erguer à frente, abrigar soldados ou esvaziar (tecla Y).
    const tw = root.querySelector(".tower"),
      act = towerAction(null, s, f, h);
    tw.querySelector("span").textContent = act.label;
    tw.disabled = !act.kind;
    tw.title =
      act.kind === "raise"
        ? "Erguer torre à frente · " + cost.torre[0] + " madeira, " + cost.torre[2] + " ouro, " + cost.torre[3] + " ferro (Y)"
        : act.kind === "shelter"
          ? "Abrigar escolta e soldados próximos (Y)"
          : act.kind === "vacate"
            ? "Tirar os soldados da torre (Y)"
            : act.error || "";
    // Retornar: o anel enche durante o canal; toque de novo cancela.
    const back = root.querySelector(".recall"),
      r = f.recall;
    back.classList.toggle("channel", !!r);
    back.style.setProperty(
      "--progress",
      r ? Math.min(1, (s.time - r.at) / (r.until - r.at)) * 360 + "deg" : "0deg",
    );
    back.querySelector("span").textContent = r
      ? Math.max(0, Math.ceil(r.until - s.time)) + " s"
      : "Retornar";
    back.title = r ? "Cancelar retorno" : "Retornar à praça · 6 s parado (T)";
    back.setAttribute("aria-pressed", !!r);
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
      // Bloco C: seis estados legíveis — pronto, pressionado (:active),
      // mirando (chosen), bloqueado por nível (locked, mostra o nível),
      // indisponível agora (atordoado ou em outra técnica) e recarga.
      const blocked =
        !locked && delay <= 0 && (h.stun > s.time || h.casting > s.time) && tool !== "aim" + i;
      b.classList.toggle("blocked", blocked);
      b.classList.toggle("ready", !locked && delay <= 0 && !blocked);
      b.classList.toggle("cooling", delay > 0);
    });
    root.dataset.realm = f.id;
    showRealm = f.id;
  }
  return { reset, keys, vector, render, closeRadial };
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
  // Mostra a reserva real e o efeito do pedido sobre as marchas do rei.
  const info = reserveInfo(w, s, f);
  const taking = draft.length - current.length;
  const left = Math.max(0, info.free + current.length - draft.length - info.garrison);
  const reserveLine =
    "Reserva " +
    info.free +
    " livres · guarnição " +
    info.garrison +
    (info.marching ? " · " + info.marching + " em marcha" : "") +
    " · após confirmar: " +
    left +
    " para o rei" +
    (taking > 0 ? " (−" + taking + ")" : taking < 0 ? " (+" + -taking + ")" : "");
  return `<article class="heroSheet"><div class="headHero">${pic("flag")}<h1>Escolta</h1><b>${draft.length} / ${escortSize}</b><button data-act="resume" aria-label="Fechar">×</button></div>
 <p>${summary}</p>
 <p class="reserve" data-reserve="${left}">${reserveLine}</p>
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
  const head = bounty(f);
  return `<button class="face" data-act="findHero" aria-label="Seguir herói">${portrait(f)}<i>${lvl}</i>${head ? `<em class="bounty" title="Sua cabeça vale ${head} de ouro">${head}</em>` : ""}</button>
 <button class="vitals" data-act="skills"><b>${heroes[f.id]}<span>${h ? Math.ceil(h.hp) + " PV" : f.revive > s.time ? Math.ceil(f.revive - s.time) + " s" : "0 PV"}</span></b>
 <i><u style="width:${(100 * (h?.hp || 0)) / life(f)}%"></u></i><small>${xp} XP${gloryLevel(f) ? " · ⚔" + gloryLevel(f) : ""} · ${choose ? "Talento +" : points > 0 ? "Evoluir +" + points : "Poderes"}</small></button>
 <button class="learn ${points > 0 || choose ? "available" : ""}" data-act="skills" aria-label="Evoluir habilidades">${pic("crown")}</button>
 <button data-act="shop" aria-label="Loja do herói" class="wallet">${pic("gold")}<small>${f.coins || 0}</small></button>`;
}
// Bloco C, Cena B: cada técnica mostra o grau atual, o que o próximo grau
// rende, o nível em que ele libera e o custo. Pontos livres no cabeçalho,
// próximo desbloqueio do herói em uma linha. "Voltar" fica discreto, mas o
// × do cabeçalho e o botão do rodapé estão sempre à vista.
export function skillSheet(f) {
  const points = skillPoints(f),
    lvl = heroLevel(f);
  const awakening = ["clone por 11 s", "mais 1,5 m de raio", "descarga reforçada"][f.id];
  const unlocksAhead = [
    lvl < 5 && [5, "Suprema"],
    ...stages.map((n, j) => f.perks?.[j] == null && lvl < n && [n, ["Passiva", "Especialização", "Talento"][j]]),
    lvl < 10 && [10, "Suprema II · " + awakening],
  ]
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0]);
  const ahead = unlocksAhead[0];
  const cards = [2, 3]
    .map((i) => {
      const [name, description, , key] = technique(f, i);
      const rank = f.runes?.[i] || 0,
        locked = i === 3 && lvl < 5;
      const scale = 1 + 0.025 * (lvl - 1);
      const damage = Math.round(techniquePower(f, i) * scale);
      const unit = key === "duplo" ? " por golpe" : " de dano";
      const desc0 = lvl >= 10 && key === "sepulcro" ? description.replace("Raio 6 m", "Raio 7,5 m") : description;
      const desc = lvl >= 10 && f.id === 0 ? desc0.replace("9 s", "11 s") : desc0;
      const required = nextUnlock(f, i),
        maxed = rank >= 4,
        ready = lvl >= required;
      const next = { ...f, runes: Object.assign([], f.runes || [], { [i]: rank + 1 }) };
      const gain = maxed
        ? "Grau máximo"
        : "Próximo grau: +" +
          (Math.round(techniquePower(next, i) * scale) - damage) +
          unit +
          " · −" +
          String(Math.round((cooldown(f, i) - cooldown(next, i)) * 100) / 100).replace(".", ",") +
          " s de recarga";
      const action = locked
        ? "Libera no nível 5"
        : maxed
          ? "Completa"
          : !ready
            ? "Nível " + required
            : points <= 0
              ? "Sem pontos"
              : (f.coins || 0) < techniquePrice(f, i)
                ? "Falta ouro · " + techniquePrice(f, i)
                : "Evoluir · 1 ponto + " + techniquePrice(f, i) + " ouro";
      const pips = [0, 1, 2, 3, 4]
        .map((n) => `<i class="${!locked && n <= rank ? "on" : ""}"></i>`)
        .join("");
      return `<section class="art-card ${locked ? "locked" : ""}">
   <div class="cardHead">${pic(key)}<div><b>${name}</b><span class="pips" aria-label="Grau ${locked ? 0 : rank + 1} de 5">${pips}</span></div><em>${i === 2 ? "Técnica" : "Suprema"} · equipada</em></div>
   <small>${desc}</small>
   <p class="now">${locked ? "—" : damage + unit + " · " + String(cooldown(f, i)).replace(".", ",") + " s"}</p>
   <p class="gain">${locked ? "Grau 1 ao chegar ao nível 5" : gain}</p>
   <button data-act="learn-${i}" ${points > 0 && ready && !locked && !maxed && (f.coins || 0) >= techniquePrice(f, i) ? "" : "disabled"}>${action}</button>
  </section>`;
    })
    .join("");
  return `<article class="heroSheet arts-sheet"><div class="headHero">${portrait(f)}<h1>${heroes[f.id]}</h1><b class="free ${points ? "has" : ""}">${points} ${points === 1 ? "ponto livre" : "pontos livres"} · ${pic("gold")} ${Math.floor(f.coins || 0)}${gloryLevel(f) ? " · Glória " + gloryLevel(f) : ""}</b><button data-act="resume" aria-label="Voltar ao jogo">×</button></div>
 ${talentsUI(f)}
 <div class="arts-grid arts">${cards}</div>
 <p class="ahead">${ahead ? "Próximo desbloqueio · nível " + ahead[0] + " · " + ahead[1] : "Tudo desbloqueado"} · cada grau: +12% de dano base e −6% de recarga · nível dá o ponto, a caça e a guerra dão o ouro</p>
 <footer><button data-act="shop">Loja</button><button data-act="resume" class="back">Voltar</button></footer></article>`;
}
