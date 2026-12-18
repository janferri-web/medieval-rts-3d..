import { bagButton, bagSheet, gemMap } from "./gemUI.js";
import { onGround, cargo } from "./gems.js";
import { hallOf } from "./recall.js";
import { GEMAS } from "./config/melhorias.js";
import { combatUnits } from "./pirates.js";
import { meters, selfCast, technique, lower, lockOn } from "./seals.js";
import { shopSheet, setShopSlot } from "./royalShop.js";
import { portrait, heroFace, kingImage } from "./portraits.js";
import { trade, selectTalent, level as heroLevel } from "./legacy.js";
import { sidestep, switchWeapon, techniquePrice, skillPoints } from "./pilot.js";
import { startRecall, cancelRecall } from "./recall.js";
import {
  loadCareer,
  saveCareer,
  careerTitle,
  matchSummary,
  applyMatch,
  unlocked,
  equip,
  matchKey,
  chooseReward,
} from "./career.js";
import { ceremonySheet, rewardSheet, worldMapSheet, imperialSheet } from "./campaign.js";
import { grantGift } from "./legacy.js";
import "./campaign.css";
import { feat, rank } from "./careerArt.js";
import { skillPad, aimFromStick } from "./skillPad.js";
import "./settlement.css";
import {
  openTown,
  design,
  available,
  suggest,
  obstruction,
} from "./settlement.js";
import { notice } from "./notices.js";
import { hallHP } from "./conquest.js";
import { marchFlag, marchCenter, reserveInfo } from "./march.js";
import { status as warStatus, warGuide, warning } from "./warUI.js";
import "./war.css";
import { heroDock, chronicle } from "./masteryUI.js";
import { specialize } from "./mastery.js";
import { fieldsFor } from "./groves.js";
import { brush, setAmbush, leaveBrush, brushAt } from "./ambush.js";
import { setOrder } from "./escort.js";
import { brushMap } from "./brushView";
import { RETORNO, CARREIRA, EQUIPAMENTOS } from "./config/melhorias.js";
import {
  installArt,
  illustrate,
  pic,
  counters,
  costs,
  ledger,
  skillArt,
} from "./art.js";
import { royalUI, sigil, mapIntel } from "./royalUI";
import { threatLayer } from "./miniThreats.js";
import { enact, edicts } from "./court";
import { announced } from "./dragon";
import { isScout, deploy, wardSite, wardCost } from "./sight";
import { dispatch, evade, migrate, signalTarget, signal, varkorWarning, openSite, isZone, creatureType, incomeText } from "./game";
import { CRIATURAS } from "./config/melhorias.js";
import { InputController } from "./input/InputController";
import { crests } from "./heraldry";
import {
  encounters,
  destructible,
  siege,
  champion,
  heroes,
  spells,
  school,
  cast,
  mounted,
} from "./game";
import "./style.css";
import "./hero.css";
import "./mastery.css";
import "./pilot.css";
import "./coroa.css";
import "./heroHUD.css";
import "./gems.css";
import "./bestiary.css";
import { bestiary, denPin } from "./bestiary.js";
import {
  attackNearest,
  defend,
  requestEscort,
  setPilot,
  halt,
  upgrade,
  roster,
  escortSize,
} from "./pilot.js";
import {
  pilotControls,
  portraitHUD,
  skillSheet,
  escortSheet,
} from "./pilotUI.js";
import { gear, exchange, skillPlan, cooldown } from "./heroes.js";
import { useTower, shelter, vacate, garrison } from "./towers.js";
import { requestCamp } from "./camps.js";
import { note as logNote } from "./game.js";
import { TORRES, ACAMPAMENTO, GUERRA } from "./config/melhorias.js";
import { skillBar, arsenal, journal } from "./heroUI.js";
import { terrain, view } from "./view";
import { requestedChapter, requestedKingdom, setChapterRequest } from "./chapter.js";
import { setTribute, isWar, missionInfo, phaseName, warProgress, setSupport, supportWanted } from "./valdoria.js";
import { castLua, luaAim, learnLua } from "./lua.js";
import { feel, chainLabel } from "./laminaFX.js";
import {
  create,
  HERO_DEFEAT,
  advanceFrame,
  tick,
  place,
  gatherTree,
  recruit,
  engage,
  price,
  recruitmentError,
  assign,
  command,
  site,
  owned,
  capacity,
  predict,
  has,
  title,
  affordable,
  upgrades,
  tasks,
  names,
  colors,
} from "./game";
import { dist, edge, N, point } from "./world";
const $ = (id) => document.getElementById(id);
const time = (t) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const progress = (n, t) => {
  $("progress").textContent = t;
  document.querySelector("progress").value = n;
};
async function start() {
  installArt();
  // 2.0 • Capítulo da página: o Capítulo 2 só abre com Valdória desbloqueada,
  // e com um reino que venceu o Capítulo 1.
  const boot = (() => {
    let c = null;
    try {
      c = loadCareer(localStorage);
    } catch {}
    const open = !!c?.campanha?.regioes?.includes("valdoria");
    const asked = requestedChapter();
    const won = c?.campanha?.vencidos || [];
    const kingdom = requestedKingdom();
    const chapter = asked === 2 && open && window.location.hash !== "#treino-piratas" ? 2 : 1;
    if (asked === 2 && chapter === 1) setChapterRequest(1);
    return { chapter, kingdom: chapter === 2 ? (won.includes(kingdom) ? kingdom : won.at(-1) ?? kingdom ?? 0) : 0, won };
  })();
  document.body.classList.toggle("chapter2", boot.chapter === 2);
  const w = await terrain(boot.chapter, boot.kingdom),
    v = await view(w, progress);
  let s = create(w, boot.kingdom),
    selection = new Set(),
    circle = null,
    tool = "",
    manualAmbush = false,
    panel = "",
    speed = 1,
    paused = true,
    modal = "",
    last = performance.now(),
    acc = 0,
    until = 0,
    seen = null;
  const pad = pilotControls((kind) => {
    const r = setOrder(w, s, kind);
    show(r.msg, 1.3);
    if (r.ok) tone(560);
    update();
  });
  let watching = false;
  let follow = true,
    draft = [],
    draftEngines = 0,
    lastHero = null;
  function syncHero() {
    if (!me().heroMode) return;
    const h = champion(s, me());
    if (h?.id !== lastHero) {
      clearSkillTouch();
      lastHero = h?.id;
      tool = "";
      pad.reset();
      follow = true;
      if (h) v.panTo(h);
    }
    if (h) {
      if (selection.size !== 1 || !selection.has(h.id))
        selection = new Set([h.id]);
    } else {
      selection.clear();
      tool = "";
    }
  }
  let layout = null;
  function planAt(p, turn = layout.turn) {
    const f = me(),
      k = layout.kind,
      plot = design(w, s, f, k, p, turn);
    layout = { kind: k, turn, plot, reason: obstruction(w, s, plot) };
  }
  const placing = () => tool === "place" && layout;
  let choice = 0,
    receipt = "",
    aimPoint = null;
  const aiming = () => tool.startsWith("aim");
  const demo = create(w);
  for (const b of demo.sites)
    if (b.type !== "casa" || b.id % 2 === 1) b.ready = true;
  let sound;
  const tone = (hz = 360, delay = 0) => {
    try {
      sound ??= new AudioContext();
      if (sound.state === "suspended") sound.resume();
      const a = sound.createOscillator(),
        g = sound.createGain(),
        t = sound.currentTime + delay;
      a.type = "triangle";
      a.frequency.setValueAtTime(hz, t);
      a.frequency.exponentialRampToValueAtTime(hz * 1.5, t + 0.15);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.045, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);
      a.connect(g).connect(sound.destination);
      a.start(t);
      a.stop(t + 0.25);
    } catch {}
  };
  const me = () => s.teams[s.player],
    units = () => owned(s, me()),
    selected = () => units().filter((u) => selection.has(u.id));
  const workers = () => units().filter((u) => u.kind === "w" && !u.train),
    army = () => units().filter((u) => u.kind !== "w");
  // Atalho opcional no pacote offline. O treino usa dados separados da carreira.
  const training = window.location.hash === "#treino-piratas";
  const suffix = training ? ".treino-piratas" : "";
  // 2.0 • O Capítulo 2 grava num espaço próprio (o save da ilha fica intacto).
  const saveKey = "imperio.coroas.2" + suffix + (boot.chapter === 2 ? ".valdoria" : ""),
    medalsKey = "imperio.coroas.honras" + suffix;
  let location = null;
  let priority = 0,
    lastEvent = "",
    lastEventTime = -Infinity;
  $("toasts").onclick = () => {
    if (location) {
      follow = false;
      v.panTo(location);
      until = 0;
    }
  };
  const show = (msg, seconds = 2.4, point = null, event = null) => {
    location = point;
    priority = event?.priority ?? 1;
    const host = $("toasts");
    // 1.18: o rei fala com retrato e título (Modo Herói). Entrada e saída animadas.
    const king = event?.royal && s.teams[s.player]?.heroMode;
    host.className =
      (point ? "linked " : "") +
      (priority === 3 ? "urgent " : "") +
      (event?.royal ? "royal " : "") +
      (king ? "king" : "");
    host.style.setProperty("--life", seconds + "s");
    const symbol = /ataque|ruínas|rivais/i.test(msg)
      ? "battle"
      : /Obra|constru/i.test(msg)
        ? "hammer"
        : /trabalhador|livres/i.test(msg)
          ? "people"
          : "aim";
    host.innerHTML = king
      ? '<img class="kingFace" alt="" draggable="false" src="' +
        kingImage(s.player) +
        '"><span class="kingSays"><b>Rei de ' +
        names[s.player] +
        "</b><span></span></span>"
      : (event?.icon || pic(symbol)) + "<span></span>";
    (king ? host.querySelector(".kingSays span") : host.lastChild).textContent = msg;
    void host.offsetWidth;
    host.classList.add("enter");
    if (event?.full) host.title = event.full;
    else host.removeAttribute("title");
    if (point) host.insertAdjacentHTML("beforeend", pic("aim", "jump"));
    until = performance.now() + seconds * 1000;
  };
  function report() {
    const fresh = [];
    for (const e of s.log) {
      if (e === seen) break;
      const n = notice(e.msg, wildlifeSeal);
      if (n.priority) fresh.push({ ...n, point: e.point });
    }
    seen = s.log[0];
    record();
    // Mesma prioridade: a fala do rei (resposta a um pedido) passa à frente.
    const item = fresh.sort((a, b) => b.priority - a.priority || Number(!!b.royal) - Number(!!a.royal))[0];
    const now = performance.now();
    if (
      !item ||
      (item.text === lastEvent && now - lastEventTime < 6000) ||
      (item.priority <= priority && now < until) ||
      (item.priority < 3 && (placing() || tool === "circle" || aiming()))
    )
      return;
    lastEvent = item.text;
    lastEventTime = now;
    show(
      item.text,
      item.royal ? 3.5 : item.priority === 3 ? 3 : 1.9,
      item.point,
      item,
    );
    tone(item.priority === 3 ? 250 : 460);
  }
  const readStore = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  function save() {
    try {
      localStorage.setItem(
        saveKey,
        JSON.stringify({ ...s, frameOffset: acc, explored: v.vision.save() }),
      );
      return true;
    } catch {
      return false;
    }
  }
  // Melhoria 10 — carreira local (chave própria, separada do save da partida).
  const store = training ? null : (() => {
    try {
      return localStorage;
    } catch {
      return null;
    }
  })();
  let career = loadCareer(store),
    careerResult = null,
    careerBack = "resume",
    // 1.20 • de onde o mapa foi aberto, e partidas cuja cerimônia já apareceu.
    mapBack = "resume",
    tourStop = 0;
  const ceremonies = new Set();
  const showFrame = () =>
    (document.body.dataset.frame = career.cosmetico || "");
  showFrame();
  function recordCareer() {
    // Relê do disco: outra aba ou um teste pode ter mudado o perfil.
    career = loadCareer(store);
    const sum = matchSummary(s, me());
    const r = applyMatch(career, sum);
    if (r.novo) saveCareer(store, career);
    careerResult = { ...r, sum, id: sum.id };
    return careerResult;
  }
  function careerCard(c) {
    const n = career.contadores[c.conta],
      won = n >= c.meta,
      on = career.cosmetico === c.id;
    return `<div class="featCard ${won ? "won" : "locked"}">${feat(c.id, won ? "" : "dim")}<span><b>${c.nome}</b><small>${c.desc}</small><i><u style="width:${Math.min(100, (100 * n) / c.meta).toFixed(1)}%"></u></i><em>${Math.min(n, c.meta)}/${c.meta}</em></span>${
      won
        ? `<button data-act="${on ? "unequip" : "equip-" + c.id}" aria-pressed="${on}" title="${c.cosmetico}">${on ? "Equipado" : "Equipar"}</button>`
        : `<button disabled title="${c.cosmetico}">${pic("medal")}</button>`
    }</div>`;
  }
  function careerHead() {
    const t = careerTitle(career.pontos);
    return `<div class="careerHead">${rank(t.i)}<span><b>${t.nome}</b><small>${career.pontos} pontos${t.proximo ? " · " + t.proximo + " em " + t.falta : " · título máximo"}</small><i><u style="width:${(t.k * 100).toFixed(1)}%"></u></i></span></div>`;
  }
  function record() {
    const medals = JSON.parse(readStore(medalsKey) || "[]");
    for (const a of s.awards) if (!medals.includes(a)) medals.push(a);
    try {
      localStorage.setItem(medalsKey, JSON.stringify(medals));
    } catch {}
    return medals;
  }
  const seals = [
    "M20 34L13 24L12 15L20 19L28 15L27 24ZM15 17L8 12L6 5M10 13L12 5M25 17L32 12L34 5M30 13L28 5M16 23L18 24M24 23L22 24",
    "M6 5L17 13H23L34 5L32 20L36 23L30 24L31 28L20 35L9 28L10 24L4 23L8 20ZM12 19L17 21M28 19L23 21M17 26H23L20 29Z",
    "M4 12L14 7Q25 5 22 13L17 20Q15 25 34 18Q28 33 14 29Q6 25 15 17L18 12ZM17 29L15 36M22 29L25 36",
    "M3 23Q7 4 23 9Q30 11 32 20L37 25L29 24L25 31L21 25L14 26L10 31L9 24ZM13 11Q10 16 12 24M19 9Q16 19 19 24M25 11Q23 18 26 23",
    "M20 14L24 16L37 6L34 15L30 15L32 18L24 23L26 31L20 28L14 31L16 23L8 18L10 15L6 15L3 6L16 16ZM17 16L20 10L24 11L21 15",
    "M12 12L7 10L13 4L23 6Q36 12 24 21Q17 26 14 22Q9 17 19 16Q5 16 7 26Q11 37 32 29L36 24Q19 32 19 28Q41 20 31 7L27 4M10 13L6 17L3 16M6 17V20",
  ];
  seals.push(sigil);
  const wildlifeSeal = (i) =>
    '<svg class="seal" aria-hidden="true" viewBox="0 0 40 40"><path d="' +
    (seals[i] ?? seals[3 + (i % 3)]) +
    '"/></svg>';
  const btn = (id, text, desc = "", cls = "", disabled = false) =>
    '<button data-act="' +
    id +
    '" class="' +
    cls +
    '" ' +
    (disabled ? "disabled" : "") +
    ">" +
    illustrate(id, text) +
    (desc ? "<small>" + desc + "</small>" : "") +
    "</button>";
  const info = (k) => costs(price(s, me(), k), me().stock);
  const menuBox = (head, content) =>
    '<div class="line"><b>' +
    head +
    "</b>" +
    btn("close", "×") +
    "</div>" +
    content;
  function clear() {
    selection.clear();
    tool = "";
    circle = null;
    panel = "";
    update();
  }
  function select(list) {
    selection = new Set(list.map((u) => u.id));
    tool = "";
    panel = "";
    update();
  }
  // Com vários grupos à espera, o sinal nunca dispara em outro campo
  // quando um grupo específico está selecionado.
  function signalGroup(l) {
    const held = army().filter((u) => u.ambush?.manual && u.ambush.ready);
    const selectedField = l.find((u) => u.ambush?.manual)?.ambush.id;
    if (selectedField != null)
      return held.filter((u) => u.ambush.id === selectedField);
    if (new Set(held.map((u) => u.ambush.id)).size > 1) return [];
    return held;
  }
  function selectedScout(l) {
    return l.find((u) => wardSite(u, s));
  }
  function wardButton(l, f) {
    const u = selectedScout(l);
    if (!u) return "";
    const b = wardSite(u, s),
      wait = Math.ceil((f.nextWard || 0) - s.time);
    return btn(
      "grassWard",
      "Vigia no capim",
      wait > 0
        ? "Aguarde " + wait + " s"
        : Math.ceil(dist(u, b)) + " m · " + wardCost(s, f) + " madeira",
      "",
      wait > 0 || f.stock[0] < wardCost(s, f),
    );
  }
  const troops = ["sp", "sw", "ar", "lc", "hc", "ha"];
  function musterBar(f, l) {
    const more = troops
      .filter((k) => has(s, f, school(k)))
      .map((k) => {
        const reason = recruitmentError(s, f, k);
        const amount = l.filter((u) => u.kind === k).length;
        return (
          '<button class="join" data-act="train-' +
          k +
          '" aria-label="Recrutar ' +
          title[k] +
          '" title="' +
          title[k] +
          (reason ? " · " + reason : "") +
          '" ' +
          (reason ? "disabled" : "") +
          ">" +
          illustrate("train-" + k, '<span class="sr">' + title[k] + "</span>") +
          "<sup>+</sup>" +
          (amount ? "<em>" + amount + "</em>" : "") +
          "</button>"
        );
      })
      .join("");
    return (
      '<div class="muster"><div class="readyGroup"><b>' +
      pic("flag") +
      l.length +
      (l.length === 1 ? " pronto" : " prontos") +
      "</b><small>Toque para mover</small></div>" +
      more +
      btn("tactics", "Ordens", "", "gold") +
      btn("close", "×") +
      "</div>"
    );
  }
  function panelUI() {
    const f = me(),
      l = selected(),
      n = l.filter((u) => u.kind === "w").length;
    if (
      placing() ||
      tool === "ambush" ||
      aiming() ||
      (!panel && l.length === 1 && l[0].kind === "hero")
    )
      return "";
    if (panel === "muster") return l.length ? musterBar(f, l) : "";
    if (panel.startsWith("lot:")) {
      const b = s.sites[+panel.slice(4)];
      if (!b || !v.vision.visible(b)) return "";
      const own = b.team === s.player,
        crew = workers().filter((u) => u.job === b.id);
      const task = tasks.includes(b.type) || b.started;
      const desc =
        b.hp <= 0
          ? "Em ruínas"
          : b.started
            ? "Em obras • " + Math.floor(b.progress * 100) + "%"
            : {
                salao: "Governo, entregas e crescimento da população",
                quartel: "Libera infantaria",
                estabulo: "Libera cavalaria e acelera entregas em 30%",
                casa:
                  "Abriga 4 moradores • " +
                  units().length +
                  "/" +
                  capacity(s, f) +
                  " vagas usadas",
                torre:
                  "Vê " +
                  TORRES.visao +
                  " m • atira a " +
                  TORRES.alcance +
                  " m • abrigados " +
                  garrison(s, b).length +
                  "/" +
                  TORRES.vagas,
                ferreiro: "Todas as tropas causam 20% mais dano",
                acampamento:
                  "Cura tropas ×2 e herói ×1,5 • vigias " +
                  garrison(s, b).length +
                  "/" +
                  ACAMPAMENTO.vigias +
                  " • guarda " +
                  s.units.filter((u) => u.camp === b.id && u.hp > 0).length +
                  "/" +
                  ACAMPAMENTO.guarnicao,
                lavoura: upgrades.lavoura,
                madeira: "20 de madeira por carga",
                ouro: "16 de ouro por carga",
                ferro: "14 de ferro por carga",
              }[b.type];
      const health =
        Math.ceil(b.hp) + " / " + (b.type === "salao" ? b.maxHp || hallHP : b.type === "acampamento" ? ACAMPAMENTO.vida : 450) + " PV";
      return menuBox(
        crests[b.team] + title[b.type] + " · " + names[b.team],
        '<div class="place"><img src="' +
          v.portrait(b) +
          '"><div>' +
          desc +
          "<p>" +
          (destructible(b) ? health : "") +
          (own && task ? " • " + crew.length + " em serviço" : "") +
          '</p></div></div><div class="tiles">' +
          (!own
            ? btn(
                "target-" + b.id,
                "Atacar com o exército",
                "",
                "gold",
                !army().length || !destructible(b),
              )
            : b.hp <= 0
              ? b.type === "acampamento"
                ? btn("camp", "Reerguer (metade do custo)")
                : btn("open-build", "Reconstruir")
              : task
                ? btn(
                    "send-" + b.id,
                    "Enviar livres",
                    "",
                    "gold",
                    !workers().some((u) => u.job == null && !u.bag),
                  ) +
                  btn(
                    "crew-" + b.id,
                    "Selecionar equipe",
                    "",
                    "",
                    !crew.length,
                  ) +
                  btn("return-" + b.id, "Recolher", "", "", !crew.length)
                : b.type === "salao"
                  ? btn("open-king", "Conselho") +
                    btn("idle", "Selecionar livres") +
                    btn("open-hunt", "Caça e zonas")
                  : ["quartel", "estabulo"].includes(b.type)
                    ? btn("open-army", "Recrutar", "", "gold") +
                      btn("allArmy", "Agrupar tropas", "", "", !army().length)
                    : b.type === "casa"
                      ? btn("open-build", "Construir") +
                        btn("open-king", "População")
                      : b.type === "torre" && b.ready
                        ? btn(
                            "garrison-" + b.id,
                            "Abrigar tropas",
                            "Arqueiros e infantaria a até " + TORRES.chamado + " m",
                            "gold",
                            garrison(s, b).length >= TORRES.vagas,
                          ) +
                          btn("vacate-" + b.id, "Esvaziar", "", "", !garrison(s, b).length)
                        : btn("open-army", "Exército") +
                        btn(
                          "defend-" + b.id,
                          "Defender local",
                          "",
                          "",
                          !army().length,
                        )) +
          "</div>",
      );
    }
    if (panel === "stock")
      return menuBox(
        "Recursos e entregas",
        ledger(f, predict(s, f), workers(), s.sites, tasks),
      );
    const royal = royalUI(s, f, v.vision, btn, time, wildlifeSeal);
    if (panel === "laws")
      return menuBox("Conselho Real · Decretos", royal.laws());
    if (panel === "intel")
      return menuBox("Vigias e reconhecimento", royal.intelPanel());
    if (panel === "dragon")
      return menuBox(
        "Varkor, o Dragão da Caldeira",
        royal.dragon(l.filter((u) => u.kind !== "w").length, army().length),
      );
    if (panel === "hunt") {
      const zones = s.events.filter(isZone),
        dens = s.events.filter((e) => e.index > 2 && e.index !== 6);
      const minutes = (e) => Math.max(0, Math.ceil((e.returnAt - s.time) / 60));
      return menuBox(
        "Caça e zonas • " + zones.filter((e) => e.owner === f.id).length + "/3",
        btn(
          "open-dragon",
          wildlifeSeal(6) + "Varkor",
          "Coração do Dragão · 150 ouro",
          "ember",
        ) +
          "<p>" +
          pic("crown") +
          " Cada criatura abatida dá XP e ouro ao herói. Zonas ricas: derrube o guardião e ocupe " +
          CRIATURAS.zona.captura +
          " s.</p><div class='tiles'>" +
          [...zones, ...dens]
            .map((e) => {
              const k = creatureType(e),
                alive = e.guard?.hp > 0;
              return btn(
                "quest-" + e.index,
                wildlifeSeal(e.index) + encounters[e.index][0],
                isZone(e)
                  ? e.owner >= 0
                    ? names[e.owner] + " · " + minutes(e) + " min"
                    : (alive ? k.nome + " · " : "Livre · ") +
                      incomeText(CRIATURAS.zonas[e.index].renda) +
                      "/min"
                  : alive
                    ? k.nome + " · +" + k.xp + " XP · +" + k.ouro + " ouro"
                    : "Volta em " + Math.max(0, Math.ceil((e.returnAt ?? s.time) - s.time)) + " s",
                "",
                !openSite(e),
              );
            })
            .join("") +
          "</div><details><summary>Como funciona</summary><p>Selecione tropas para enviá-las; sem seleção, toque para ver o local.</p><p>O herói precisa estar a até 28 m e ter causado dano para receber XP e ouro. As tocas voltam a ter criaturas em " +
          CRIATURAS.retorno +
          " s. A zona rende a cada minuto ao reino que a libertou, até o guardião voltar.</p></details>",
      );
    }
    if (panel === "build")
      return menuBox(
        pic("hammer") + " Construir",
        '<div class="tiles lots">' +
          ["casa", "lavoura", "quartel", "estabulo", "torre", "ferreiro"]
            .map((k) => {
              const hasRoom = k === "lavoura" || available(s, f, k);
              return btn(
                "build-" + k,
                '<span class="lotTitle"><img src="' +
                  v.portrait(site(s, f, k)) +
                  '">' +
                  (k === "lavoura" ? "Plantação" : title[k]) +
                  "</span>",
                hasRoom ? info(k) : "Limite atingido",
                "",
                !hasRoom || !affordable(f, k),
              );
            })
            .join("") +
          "</div>",
      );
    const hero = champion(s, f);
    const skillButtons = () =>
      spells[f.id]
        .map(([name, desc, cd, key, dur, r], i) => {
          const left = Math.ceil((hero.cool?.[i] || 0) - s.time);
          const locked = i === 3 && !hero.rank;
          return btn(
            "cast-" + i,
            pic(skillArt[key]) + name + (left > 0 ? " · " + left + " s" : ""),
            desc +
              (dur ? " por " + dur + " s" : "") +
              (key !== "scout" ? " • " + r + " m" : "") +
              " • Recarga " +
              cooldown(f, i) +
              " s" +
              (locked ? " • Requer 50 XP" : ""),
            "gold",
            left > 0 || locked,
          );
        })
        .join("");
    if (panel === "army") {
      const trained = hero?.kind === "hero";
      return menuBox(
        pic("helmet") + " Exército • " + army().length,
        '<div class="tiles roster">' +
          btn(
            "findHero",
            heroes[f.id],
            trained ? "Selecionar herói • " + Math.ceil(hero.hp) + " PV" : "Herói caído",
            "gold",
            !trained,
          ) +
          btn(
            "arsenal",
            pic("eclipse") + " Arsenal Real",
            "Equipamentos do herói",
          ) +
          btn(
            "allArmy",
            "Selecionar tropas",
            "Toque no mapa para marchar",
            "",
            !army().length,
          ) +
          btn(
            "ambushArmy",
            "Emboscar",
            "Até 6 tropas no capim alto",
            "",
            !army().length,
          ) +
          troops
            .map((k, i) =>
              btn(
                "train-" + k,
                title[k],
                (has(s, f, school(k))
                  ? [
                      "+50% contra cavalaria",
                      "+25% contra lanceiro",
                      "+25% contra lanceiro",
                      "Explora até 53 m",
                      "Resiste e lidera a carga",
                      "Dispara a 17 m",
                    ][i]
                  : "Requer " + title[school(k)]) +
                  "<br>" +
                  info(k),
                "",
                !!recruitmentError(s, f, k),
              ),
            )
            .join("") +
          "</div>" +
          warning(w, s, f, workers().length),
      );
    }
    if (panel === "king") {
      const q = predict(s, f);
      return menuBox(
        crests[f.id] + "Conselho de " + names[f.id],
        '<div class="cabinet"><div class="tiles commissions">' +
          royal.council +
          royal.intel +
          btn("open-hunt", "Caça e zonas") +
          btn("goals", "Conquistas") +
          '</div><div class="tributes"><div class="taxes">' +
          btn("tax-", "−") +
          "<span>Impostos <b>" +
          f.tax +
          "%</b></span>" +
          btn("tax+", "+") +
          "</div><span>" +
          pic("gold") +
          " +" +
          q.income.toFixed(1).replace(".", ",") +
          "/min</span><span>" +
          pic("food") +
          " −" +
          q.food.toFixed(1).replace(".", ",") +
          "/min</span></div>" +
          '<div class="civilInfo">' +
          pic("people") +
          q.civil +
          " civis · " +
          (q.total - q.civil) +
          " soldados · " +
          q.total +
          "/" +
          q.cap +
          " moradores " +
          pic("mood") +
          Math.round(f.mood) +
          "% → " +
          Math.round(q.target) +
          "%</div><small>" +
          (q.total >= q.cap
            ? "Construa uma casa para crescer."
            : f.stock[1] <= 20
              ? "Faltam alimentos para receber moradores."
              : f.mood < 40
                ? "O povo está descontente."
                : "Imigração em andamento.") +
          '</small><div class="policy"><div class="tiles plans">' +
          ["Economia", "Centro", "Ofensiva"]
            .map((k, i) => btn("plan-" + i, k, "", f.plan === i ? "gold" : ""))
            .join("") +
          '</div><div class="tiles management">' +
          btn("manual", "Manual", "", !f.auto ? "gold" : "") +
          btn("civil", "Aldeia", "", f.auto && f.civilOnly ? "gold" : "") +
          btn("auto", "Tudo", "", f.auto && !f.civilOnly ? "gold" : "") +
          "</div></div><small>" +
          (f.auto
            ? f.civilOnly
              ? "O Conselho gere a aldeia. Você decide decretos e marchas."
              : "O Conselho também decide decretos e marchas."
            : "Controle manual. O plano vale ao delegar a gestão.") +
          "</small></div>",
      );
    }
    if (n)
      return (
        '<div class="workBar"><b>' +
        pic("people") +
        n +
        "</b>" +
        tasks
          .map((k) => btn("task-" + k, title[k], "", "", !has(s, f, k)))
          .join("") +
        btn("recall", "Recolher", "", "gold") +
        btn("close", "×") +
        "</div>"
      );
    if (l.length)
      return menuBox(
        l.length === 1
          ? l[0].kind === "hero"
            ? "♛ " + heroes[f.id] + " • " + Math.ceil(hero.hp) + " PV"
            : title[l[0].kind]
          : l.length + " soldados",
        (l.includes(hero)
          ? "<p>Grau " +
            (hero.rank || 0) +
            " · " +
            (hero.xp || 0) +
            " XP · +" +
            8 * (hero.rank || 0) +
            "% de dano</p>"
          : "") +
          (l.some((u) => u.ambush?.manual)
            ? "<p>Ao meu sinal · pressione F quando houver um rival por perto. Se o grupo sofrer dano, ele reage.</p>"
            : l.some((u) => u.ambush)
              ? "<p>Automático · ataque ao primeiro soldado ou herói rival visível a até 13 m. Trabalhadores e criaturas não ativam a ordem.</p>"
              : l.some((u) => brushAt(u, fieldsFor(s)))
                ? "<p>O capim dá cobertura. Atacar, usar uma habilidade ou erguer vigia expõe a unidade por 3 s.</p>"
                : "<p>Toque no chão ou no minimapa para marchar. As tropas combatem ao se aproximar.</p>") +
          '<div class="tiles">' +
          btn("ambush", "Emboscar · B", "Escolha o capim no mapa") +
          (l.some((u) => u.ambush)
            ? btn(
                "switchMode",
                l.some((u) => u.ambush && !u.ambush.manual)
                  ? "Aguardar sinal"
                  : "Ativar automático",
                l.some((u) => u.ambush && !u.ambush.manual)
                  ? "Atacar com F ou ao sofrer dano"
                  : "Atacar a 13 m",
              ) + btn("release", "Sair da emboscada", "Retomar combate normal")
            : "") +
          (l.includes(hero)
            ? btn("arsenal", pic("eclipse") + " Arsenal Real") +
              btn("journal", "Habilidades") +
              skillButtons()
            : "") +
          (l.some(isScout) ? wardButton(l, f) + royal.watch : "") +
          s.teams
            .filter(
              (a) => a !== f && !a.dead && v.vision.seen(site(s, a, "salao")),
            )
            .map((a) => btn("attack-" + a.id, "Atacar " + names[a.id]))
            .join("") +
          btn("retreat", "Recuar") +
          btn("open-hunt", "Caça e zonas") +
          "</div>",
      );
    return "";
  }
  let triumph;
  function update() {
    const f = me(),
      q = predict(s, f),
      idle = workers().filter(
        (u) => u.job == null && !u.bag && !u.returning && !u.dest,
      ).length;
    const put = (id, str) => {
      if ($(id)._html !== str) {
        $(id).innerHTML = str;
        $(id)._html = str;
      }
    };
    if (!modal) syncHero();
    pad.render(s, f, tool);
    const activeHero = champion(s,f);
    $("heroDock").classList.toggle("healing", !!activeHero?.regenerating);
    put(
      "heroDock",
      (f.heroMode ? portraitHUD(s, f, activeHero) : heroDock(s, f, activeHero)) +
        bagButton(s,activeHero),
    );
    put("realm", crests[f.id] + names[f.id]);
    $("realm").style.color = colors[f.id];
    put("stats", f.heroMode ? "" : counters(f, q));
    put("clock", time(s.time) + "  ·  " + speed + "×");
    $("pause").setAttribute(
      "aria-label",
      paused ? "Retomar partida" : "Pausar partida",
    );
    put("pause", paused ? "▷" : "❚❚");
    put("goal", warStatus(s, btn, time));
    if (tool === "ambush" && !selected().length) tool = "";
    const waiting = army().filter((u) => u.ambush);
    const ready = waiting.length && signalTarget(s, f, signalGroup(selected()));
    $("map").classList.toggle("aiming", tool === "ambush");
    put(
      "royal",
      f.heroMode
        ? ""
        : royalUI(s, f, v.vision, btn, time, wildlifeSeal).status +
            (ready && tool !== "ambush"
              ? btn("signal", "Atacar · F", "Rival ao alcance", "gold")
              : "") +
            (waiting.length && tool !== "ambush"
              ? btn(
                  "waiting",
                  "Emboscada · " + waiting.length,
                  waiting.filter((u) => u.ambush.ready).length + " em posição",
                )
              : ""),
    );
    const solo = selected();
    const personal = solo.length === 1 && solo[0].kind === "hero";
    if (aiming() && !solo.some((u) => u.kind === "hero")) tool = "";
    put(
      "actions",
      f.heroMode
        ? ""
        : placing()
          ? plotButtons()
          : aiming()
            ? btn("cancelAim", "Cancelar mira", "Esc")
            : personal && !tool && !panel
              ? skillBar(s, solo[0], f, tool)
              : tool === "ambush"
                ? btn(
                    "autoMode",
                    "Automático",
                    "1º rival a até 13 m",
                    manualAmbush ? "" : "gold",
                  ) +
                  btn(
                    "manualMode",
                    "Ao meu sinal",
                    "Ataque com F",
                    manualAmbush ? "gold" : "",
                  ) +
                  btn("cancelBrush", "Cancelar")
                : btn(
                    "circle",
                    pic("aim") + "Círculo",
                    "",
                    tool === "circle" ? "gold" : "",
                  ) +
                  btn("idle", pic("people") + "Livres (" + idle + ")") +
                  btn("build", pic("hammer") + "Construir") +
                  btn("army", pic("battle") + "Exército") +
                  btn("king", pic("crown") + "Conselho"),
    );
    document.body.classList.toggle("planning", !!placing());
    const html = f.heroMode ? "" : panelUI();
    $("panel").hidden = !html;
    const panelChanged = $("panel").dataset.page !== panel;
    const expanded = !panelChanged && $("panel").querySelector("details[open]");
    put("panel", html);
    if (expanded && $("panel").querySelector("details"))
      $("panel").querySelector("details").open = true;
    if (panelChanged) {
      $("panel").dataset.page = panel;
      $("panel").scrollTop = 0;
    }
    if (s.log[0] && s.log[0] !== seen) report();
    if (f.triumph && triumph !== f.triumph) {
      triumph = f.triumph;
      if (performance.now() > until || priority < 2)
        show(triumph.event, 2, null, { icon: pic("medal") });
      const base = [392, 330, 440][f.id];
      [1, 1.25, 1.5, 2].forEach((m, i) => tone(base * m, i * 0.1));
    }
    if (performance.now() > until) {
      location = null;
      $("toasts").className = "";
      $("toasts").textContent = placing()
        ? ""
        : aiming()
          ? f.heroMode
            ? "Toque no terreno · até " + meters(technique(f, +tool.slice(3))[5]) + " m"
            : spells[f.id][+tool.slice(3)][0] + " · toque no terreno"
          : tool === "camp"
            ? "Toque no local do acampamento"
            : tool === "ambush"
            ? "Toque no capim"
            : tool
              ? "Circule os trabalhadores"
              : "";
    }
    drawMap();
  }
  function plotButtons() {
    const { plot, kind } = layout;
    const reason =
      obstruction(w, s, plot) ||
      (!affordable(me(), kind) ? "Faltam recursos" : "");
    layout.reason = reason;
    return (
      '<div class="plotState ' +
      (reason ? "bad" : "") +
      '"><img src="' +
      v.portrait(site(s, me(), kind)) +
      '"><div><b>' +
      title[kind] +
      "</b><small>" +
      (reason || "Toque para mover") +
      "</small></div></div>" +
      btn("rotatePlot", "↻ Girar") +
      btn("cancelPlot", "Cancelar") +
      btn("confirmPlot", "✓ Confirmar", "", "gold", !!reason)
    );
  }
  function home() {
    const p = w.towns[s.player];
    v.panTo({ x: p.x + (s.player === 0 ? -10 : 0), z: p.z + 3 });
  }
  function dialog(id) {
    modal = id;
    clearSkillTouch();
    pad.reset();
    document.body.classList.toggle(
      "first",
      id === "first" ||
        (id === "career" && careerBack === "first") ||
        ((id === "worldmap" || id === "rewards") && mapBack === "first"),
    );
    $("modal").hidden = !id;
    document.body.classList.toggle("touring", id === "tour");
    if (!id) return;
    if (id === "shop") {
      $("modal").innerHTML = shopSheet(me());
      // Prévia 3D do herói com o que está equipado (gira devagar; arraste para girar).
      const stage = $("vitrine");
      if (stage) v.showcase(stage, me().id, me().gear).catch(() => {});
      return;
    }
    // 1.20 • Campanha: cerimônia, presente do rei e mapa-múndi.
    if (id === "ceremony") {
      const f = me(),
        r = careerResult;
      $("modal").innerHTML = ceremonySheet({
        realm: s.player,
        hero: heroes[s.player],
        level: heroLevel(f),
        earned: f.earned || 0,
        points: r?.novo ? r.sum.pontos : 0,
        feats: r?.ganhos?.length || 0,
        career,
        terr: s.occupation || null,
      });
      const stage = $("vitrine");
      if (stage) v.showcase(stage, f.id, f.gear, { yaw: 0 }).catch(() => {});
      return;
    }
    if (id === "imperial") {
      const f = me(),
        r = careerResult;
      $("modal").innerHTML = imperialSheet({
        realm: s.player,
        hero: heroes[s.player],
        level: heroLevel(f),
        points: r?.novo ? r.sum.pontos : 0,
        career,
        fresh: !!r?.campanha?.lua,
      });
      const stage = $("vitrine");
      if (stage) v.showcase(stage, f.id, f.gear, { yaw: 0 }).catch(() => {});
      return;
    }
    // Passeio pela ilha ocupada: a câmera visita as antigas capitais rivais.
    if (id === "tour") {
      // Paradas: a antiga capital (base militar) e a mina de ouro de cada reino.
      const stops = [];
      for (const k of s.occupation?.de || []) {
        const base = s.sites.find((b) => b.base && b.ocupadoDe === k);
        stops.push({ at: base || w.towns[k], icon: "tent", title: "Base militar em " + names[k], text: "No lugar do Salão de " + names[k] });
        for (const b of s.sites.filter((b) => b.ocupadoDe === k && (b.type === "ouro" || b.type === "ferro"))) {
          const n = s.units.filter((u) => u.job === b.id && u.team === s.player && u.mode === b.type).length;
          stops.push({ at: b, icon: b.type === "ouro" ? "gold" : "iron", title: (b.type === "ouro" ? "Mina de ouro" : "Mina de ferro") + " de " + names[k], text: n + " trabalhadores nossos" });
        }
      }
      const stop = stops[tourStop % Math.max(1, stops.length)];
      $("modal").innerHTML =
        `<div class="tourBar">${pic(stop?.icon || "tent")}<span><b>${stop ? stop.title : "Ilha ocupada"}</b><small>${stop ? stop.text + " · " + (tourStop % stops.length + 1) + "/" + stops.length : ""}</small></span>` +
        (stops.length > 1 ? '<button data-act="tourNext">Próxima</button>' : "") +
        '<button data-act="summary" class="gold">Voltar</button></div>';
      if (stop) {
        v.rts.zoom = v.rts.zoomGoal = 0.5;
        v.panTo({ x: stop.at.x, z: stop.at.z + 2 });
      }
      // A névoa recalcula com a visão das bases e casas ocupadas.
      v.vision.time = -1;
      v.refresh(s);
      return;
    }
    if (id === "rewards") {
      $("modal").innerHTML = rewardSheet(career);
      return;
    }
    if (id === "worldmap") {
      $("modal").innerHTML = worldMapSheet(career, s.player, {
        backLabel: mapBack === "resume" ? "Voltar ao jogo" : "Voltar",
      });
      // A névoa de Valdória sobe uma vez (a animação fica no CSS).
      if (career.campanha.regioes.includes("valdoria") && !career.campanha.revelada) {
        career.campanha.revelada = true;
        saveCareer(store, career);
      }
      return;
    }
    if (id === "escort" || id === "skills") {
      $("modal").innerHTML =
        id === "escort" ? escortSheet(w, s, me(), draft, draftEngines) : skillSheet(me());
      return;
    }
    if (id === "arsenal" || id === "journal") {
      const f = me(),
        h = champion(s, f);
      $("modal").innerHTML =
        id === "arsenal" ? arsenal(s, f, h, choice, receipt) : journal(s, f, h);
      return;
    }
    let h = "",
      body = "",
      foot = btn("resume", "Voltar ao jogo", "", "gold");
    if (id === "gemBag") {
      h = "Gemas do reino";
      body = bagSheet(s, me(), champion(s,me()), g=>v.vision.visible(g));
    }
    if (id === "bestiary") {
      h = "Criaturas";
      body = bestiary(s, champion(s,me()), w.towns[me().id]);
    }
    if (id === "menu") {
      h = "Império Medieval";
      body =
        "<p>Ilha das Três Coroas • " +
        names[s.player] +
        " • " +
        time(s.time) +
        '</p><div class="tiles">' +
        btn(
          "togglePilot",
          me().heroMode ? "Modo clássico" : "Modo Herói",
          me().heroMode ? "Administrar reino" : "Conselho automático",
          "gold",
        ) +
        btn("save", "Salvar") +
        btn("load", "Carregar", "", "", !readStore(saveKey)) +
        btn("goals", "Objetivos") +
        btn("bestiary", "Criaturas", "Caçar com o herói") +
        btn("career", "Carreira", careerTitle(career.pontos).nome) +
        btn("worldmap", "Campanha", career.campanha.pendente ? "Recompensa pendente" : "Mapa-múndi") +
        btn("help", "Controles") +
        btn("alerts", "Avisos", s.log.length + " registros") +
        btn("new", "Nova partida") +
        "</div>";
    }
    if ((id === "new" || id === "first") && boot.chapter === 2) {
      // 2.0 • Capítulo 2: só o Modo Herói; reino entre os que venceram a ilha.
      h = "Capítulo 2 · Valdória";
      const terr = career.campanha.territorio;
      body =
        `<div class="warBrief"><img alt="" src="${kingImage(s.player)}"><p><b>O rei marcha contra o império.</b> Ajude o exército, cumpra missões e derrube o palácio.</p></div>` +
        '<div class="realms" role="group" aria-label="Reino da campanha">' +
        boot.won
          .map(
            (i) =>
              `<button data-act="realm-${i}" aria-pressed="${s.player === i}" class="realmCard team${i}">${portrait(s.teams[i])}<span><b>${names[i]}</b><small>${heroes[i]} · vencedor da ilha</small></span>${crests[i]}</button>`,
          )
          .join("") +
        '</div><h4>Dificuldade</h4><div class="tiles">' +
        ["Fácil", "Normal", "Difícil"].map((n, i) => btn("level-" + i, n, "", s.difficulty === i ? "gold" : "")).join("") +
        "</div>" +
        `<p class="warTribute">${terr ? `${pic("gold")} Tributo da ilha: ${incomeText(terr.tributo)}` : ""}<button class="mapChip" data-act="worldmap">${pic("compass")}Mapa</button></p>`;
      foot =
        btn("startHero", "Marchar com " + heroes[s.player], "Herói chega no nível 6", "gold") +
        btn("island", "Voltar à ilha", "Capítulo 1") +
        (id === "first" ? (readStore(saveKey) ? btn("load", "Continuar salvo") : "") : btn("cancel", "Cancelar"));
    } else if (id === "new" || id === "first") {
      h = "Três Coroas";
      body =
        '<div class="realms" role="group" aria-label="Escolha seu reino">' +
        names
          .map(
            (n, i) =>
              `<button data-act="realm-${i}" aria-pressed="${s.player === i}" class="realmCard team${i}">${portrait(s.teams[i])}<span><b>${n}</b><small>${heroes[i]} · ${["Água", "Areia", "Tempestade"][i]}</small></span>${crests[i]}</button>`,
          )
          .join("") +
        '</div><h4>Dificuldade</h4><div class="tiles">' +
        ["Fácil", "Normal", "Difícil"]
          .map((n, i) =>
            btn("level-" + i, n, "", s.difficulty === i ? "gold" : ""),
          )
          .join("") +
        "</div><p>Se seu herói ou Salão cair, você perde. Rivais sem herói seguem na guerra.</p>" +
        `<button class="careerLink" data-act="career">${rank(careerTitle(career.pontos).i)}<span><b>Carreira · ${careerTitle(career.pontos).nome}</b><small>${unlocked(career).length}/${CARREIRA.conquistas.length} conquistas</small></span></button>` +
        `<button class="careerLink campaignLink" data-act="worldmap">${pic("compass")}<span><b>Campanha imperial</b><small>${career.campanha.pendente ? "Recompensa do rei pendente" : career.campanha.regioes.includes("valdoria") ? "Valdória revelada" : "Capítulo 1 · As Três Coroas"}</small></span></button>`;
      foot =
        btn(
          "startHero",
          "Jogar com " + heroes[s.player],
          "Modo Herói · Conselho governa",
          "gold",
        ) +
        btn("start", "Clássico") +
        (id === "first"
          ? readStore(saveKey)
            ? btn("load", "Continuar salvo")
            : ""
          : btn("cancel", "Cancelar"));
    }
    if (id === "alerts") {
      h = "Avisos do reino";
      body = s.log.length
        ? s.log
            .map((e, i) =>
              btn(
                "locate-" + i,
                (notice(e.msg, wildlifeSeal).royal && me().heroMode
                  ? '<img class="kingMini" alt="" src="' + kingImage(s.player) + '">'
                  : notice(e.msg, wildlifeSeal).icon) +
                  "<span>" +
                  e.msg +
                  "</span>",
                time(e.time) + (e.point ? "　⌖" : ""),
                "logEntry",
                !e.point,
              ),
            )
            .join("")
        : "<p>Ainda não há avisos nesta partida.</p>";
    }
    if (id === "help") {
      h = "Comandos";
      body = [
        [
          "people",
          "Trabalhadores",
          "Toque em um trabalhador ou use Círculo. Depois toque na árvore, mina ou plantação. Só os selecionados vão até lá. Recolher traz o grupo de volta com a carga.",
        ],
        [
          "hammer",
          "Construir",
          "Escolha o edifício ou Plantação. Toque no terreno para mover, gire e confirme em verde. Os construtores da lavoura passam a colher quando ela fica pronta.",
        ],
        [
          "compass",
          "Câmera",
          "Arraste ou use WASD para mover a câmera. Gire com Q/E ou com dois dedos. A névoa esconde inimigos fora da visão. Use a roda, pinça ou + e − para aproximar. Toque no brasão para voltar à praça.",
        ],
        [
          "battle",
          "Tropas e herói",
          "Em Exército, os reforços aparecem selecionados na praça. Use + para reunir mais e toque no mapa para marchar. Toque em um rival visível para concentrar o ataque. Tropas sem outra ameaça atacam trabalhadores inimigos próximos. Com tropas selecionadas, o minimapa envia uma ordem. Sem tropas selecionadas, ele move a câmera. O herói começa na praça. Se ele cair, você perde. Os rivais seguem com tropas comuns até a queda dos Salões. Toque no retrato ou pressione H para selecioná-lo. O nome abre o livro de habilidades. Com 50 XP, toque na coroa e escolha sua especialização até o fim da partida. Pressione I para abrir o Arsenal e combinar peças. Toque no relógio para acelerar.",
        ],
        [
          "brush",
          "Emboscada",
          "Em Exército, use Emboscar e escolha o capim verde no minimapa. O capim esconde tropas assim que entram, mesmo em marcha. Emboscar posiciona até seis soldados. O modo Automático ataca o primeiro soldado ou herói inimigo visível a até 13 m do centro da faixa. Escolha Ao meu sinal para esperar até tocar em Atacar ou pressionar F. Se sofrerem dano em posição, eles reagem. Consulte Visão do reino para descobrir emboscadas.",
        ],
        [
          "crown",
          "Conselho e dragão",
          "No Conselho Real, decrete uma lei por sessão a partir de 0:30. Heróis e cavaleiros leves instalam vigias. Dispute o losango vermelho no minimapa para conquistar o Coração de Varkor. Use Esquivar ou a tecla X para sair do sopro e das asas.",
        ],
      ]
        .map(
          ([k, label, desc], i) =>
            '<details class="lesson" ' +
            (i === 0 ? "open" : "") +
            "><summary>" +
            pic(k) +
            label +
            "</summary><p>" +
            desc +
            "</p></details>",
        )
        .join("");
    }
    if (id === "help" && me().heroMode) {
      h = "Modo Herói";
      body =
        "<p>Use o analógico ou WASD para andar. Toque no terreno ou no minimapa para caminhar e no retrato para acompanhar o herói. A mordida de Varkor marca o chão: role no fechamento. Retornar (tecla T) leva o herói à praça após 6 s parado; dano, movimento, golpe, técnica ou esquiva interrompem, e a escolta volta andando.</p><p>Segure Atacar para continuar lutando ou arraste em direção a um alvo. Esquiva segue o analógico ou recua. Toque no ouro para abrir a loja. Segure Defesa para erguer o escudo e reduzir o dano em 55%. No instante do impacto, bloqueie 85% e ganhe um contra-ataque. Toque num edifício inimigo para iniciar o cerco. Use Parar para cancelar a ordem. Elara troca entre arco e espada no botão Trocar ou pela tecla E.</p><p>A técnica está disponível desde o início. A suprema abre no nível 5. Toque no golpe e depois no terreno ou arraste a partir do botão. Dragão d'água e Mão do deserto travam no inimigo visível mais próximo do toque; com um alvo em combate, um toque basta. A Investida relâmpago atravessa a linha escolhida. O Duplo é imediato. Toque novamente no botão para cancelar. Toque na coroa para melhorar habilidades.</p><p>Escolta permite escolher até seis soldados. O Conselho envia os livres e treina os demais conforme os recursos. Segure o botão Escolta e arraste para dar uma ordem: Proteger, Focar, Emboscar, Recuar ou Manter; solte no centro para cancelar. Teclas Z, X, C, V e B dão as mesmas ordens. Cada herói tem uma vida. Se o seu cair, a partida termina. Para vencer, derrube os Salões dos rivais, mesmo que eles já tenham perdido seus heróis.</p>";
    }
    if (id === "goals" && isWar(s)) {
      // 2.0 • Guerra de Valdória: as cinco fases com o que falta em cada uma.
      const n = s.war.phase,
        tips = [
          "O exército se organiza no acampamento.",
          "Tome a planície e os povoados.",
          "Escolte as catapultas até um portão.",
          "Entre pela brecha com o exército.",
          "Derrube o palácio imperial.",
        ];
      h = "Guerra de Valdória";
      body =
        '<div class="warPhases">' +
        GUERRA.fases
          .map(
            (f, i) =>
              `<p class="${i < n - 1 ? "done" : i === n - 1 ? "now" : ""}">${pic(["tent", "flag", "catapult", "gate", "eagle"][i])}<b>${f}</b><small>${tips[i]}</small></p>`,
          )
          .join("") +
        "</div>" +
        `<p class="warNote">${Math.round(warProgress(s) * 100)}% da guerra · o rei comanda o exército; o herói ajuda onde quiser.</p>`;
    } else if (id === "goals") {
      const badges = {
        "Coração de Varkor": "Domine a Caldeira após a queda do dragão",
        "Coroa roubada": "Tome o Coração depois do golpe final de outro reino",
        Libertador: "Liberte uma zona rica",
        "As quatro colheitas": "Entregue os quatro recursos",
        "Aldeia próspera": "Alcance 18 moradores e 75% de satisfação",
        "Guarda da Coroa": "Derrote cinco adversários em combate",

        Conquista: "Vença pela queda dos rivais",
      };
      const medals = record().filter((k) => Object.hasOwn(badges, k));
      h = "Conquista militar";
      body =
        warGuide(s, btn, crests, time) +
        "<h4>Conquistas • " +
        medals.length +
        "/" +
        Object.keys(badges).length +
        "</h4>" +
        Object.entries(badges)
          .map(
            ([key, value]) =>
              '<p class="badge ' +
              (medals.includes(key) ? "won" : "") +
              '">' +
              pic("medal") +
              key +
              "<small>" +
              value +
              "</small></p>",
          )
          .join("");
    }
    if (id === "career") {
      h = "Carreira";
      body =
        careerHead() +
        `<p class="careerStats">${career.partidas} partidas · ${career.vitorias} vitórias · ${career.abates} abates</p>` +
        '<div class="feats">' +
        CARREIRA.conquistas.map(careerCard).join("") +
        "</div><p class=\"careerNote\">Títulos e molduras são só visuais: não mudam o combate.</p>";
      foot = btn("careerBack", careerBack === "resume" ? "Voltar ao jogo" : "Voltar", "", "gold");
    }
    if (id === "end") {
      // Uma vez por partida; reabrir o resumo não registra de novo.
      if (careerResult?.id !== matchKey(s)) recordCareer();
      // 1.20 • Vitória do Capítulo 1 com o herói: primeiro a cerimônia do rei.
      if (
        s.winner === s.player &&
        me().heroMode &&
        (s.chapter || 1) === 1 &&
        !ceremonies.has(matchKey(s))
      ) {
        ceremonies.add(matchKey(s));
        mapBack = "end";
        return dialog("ceremony");
      }
      // 2.0 • Vitória em Valdória: o rei entrega a técnica nova.
      if (s.winner === s.player && me().heroMode && s.chapter === 2 && !ceremonies.has(matchKey(s))) {
        ceremonies.add(matchKey(s));
        mapBack = "end";
        // A técnica vale já nesta tela (o painel de técnicas mostra o cartão).
        me().lua = true;
        return dialog("imperial");
      }
      h =
        s.winner === -1
          ? "Empate"
          : s.winner === s.player
            ? "Vitória de " + names[s.player]
            : "Derrota";
      body =
        "<p>" +
        time(s.time) +
        " • " +
        (s.winner === -1
          ? "Todos os Salões caíram."
          : s.winner === HERO_DEFEAT
            ? heroes[s.player] + " caiu em batalha. A morte do seu herói encerra a partida."
          : me().dead
            ? "Seu Salão Real caiu."
            : names[s.winner] + " venceu por " + s.reason + ".") +
        "</p><p>" +
        me()
          .delivered.map(
            (n, i) => n + " " + ["madeira", "alimentos", "ouro", "ferro"][i],
          )
          .join(" · ") +
        "</p><p>" +
        (s.awards.join(" • ") || "Nenhuma insígnia nesta partida.") +
        "</p>";
      body += chronicle(me(), time);
      if (me().heroMode) {
        const win = s.winner === s.player;
        body =
          `<div class="endBanner ${win ? "win" : s.winner === -1 ? "" : "lose"}">${crests[s.player]}${heroFace(me())}<span><b>${win ? "Vitória" : s.winner === -1 ? "Empate" : "Derrota"}</b><small>${heroes[s.player]} · nível ${heroLevel(me())} · ${me().heroXP || 0} XP</small></span></div>` +
          body;
      }
      if (careerResult) {
        const r = careerResult,
          sum = r.sum;
        body +=
          `<section class="careerEnd">${careerHead()}<p>${r.novo ? "+" + sum.pontos + " pontos" : "Partida já registrada"}${r.subiu ? " · novo título!" : ""}</p>` +
          (r.ganhos.length
            ? '<div class="feats">' +
              CARREIRA.conquistas.filter((c) => r.ganhos.includes(c.id)).map(careerCard).join("") +
              "</div>"
            : "") +
          "</section>";
      }
      foot =
        btn(
          me().heroMode ? "startHero" : "start",
          "Jogar novamente",
          "",
          "gold",
        ) +
        (s.occupation && s.winner === s.player ? btn("tour", "Ver a ilha") : "") +
        btn("new", "Mudar reino") + btn("career", "Carreira") + btn("worldmap", "Mapa");
    }
    $("modal").innerHTML =
      (id === "first" || id === "new"
        ? '<article class="realmIntro"><small>ESCOLHA SEU REINO</small><h1>'
        : id === "bestiary" ? '<article class="huntSheet"><h1>' : "<article><small>IMPÉRIO MEDIEVAL</small><h1>") +
      h +
      "</h1>" +
      body +
      "<footer>" +
      foot +
      "</footer></article>";
  }
  let backup;
  function action(id) {
    tone(240);
    const f = me(),
      l = selected(),
      [type, k] = id.split("-");
    if (id === "gemBag") {
      dialog("gemBag");
      return;
    }
    if (id === "bestiary") return dialog(id);
    if (type === "hunt" && modal === "bestiary") {
      const e=s.events[+k], h=champion(s,f);
      if (h?.kind !== "hero" || !e || !dispatch(w,s,[h],e)) return;
      dialog("");
      if (f.auto && !f.heroMode) f.civilOnly = true;
      select([h]); follow=true;
      if (!f.heroMode) v.panTo(e);
      show("A caminho · "+encounters[e.index][0],1.6,e);
      return;
    }
    if (type === "gemPoint" && modal === "gemBag") {
      const g = s.gems[+k], h = champion(s,f);
      const held = h && g?.carrier===h.id;
      const goal = held ? hallOf(s,f)?.gate : g && onGround(g) && (!g.dropped || v.vision.visible(g)) ? g : null;
      if (!goal) return;
      dialog("");
      if (!h || h.kind!=="hero") { v.panTo(goal); return; }
      command(w,[h],goal);
      select([h]);follow=true;
      show(held ? "Rumo ao Salão Real" : "Buscar "+GEMAS.tipos[g.i].nome,1.6,goal);
      return;
    }
    if (id === "togglePilot") {
      setPilot(s, !f.heroMode);
      lastHero = null;
      follow = true;
      layout = null;
      dialog("");
      clear();
      show(f.heroMode ? "Conselho no comando" : "Gestão manual");
      return;
    }
    if (f.heroMode && !["first", "new", "end"].includes(modal)) {
      const hero = champion(s, f);
      if (id === "shop") {
        dialog("shop");
        return;
      }
      if (modal === "shop" && type === "slot") {
        setShopSlot(k);
        dialog("shop");
        return;
      }
      if (modal === "shop" && ["buy", "vend"].includes(type)) {
        if (trade(s, hero, k, type === "vend")) {
          const scroll = $("modal").firstElementChild.scrollTop;
          dialog("shop");
          $("modal").firstElementChild.scrollTop = scroll;
          update();
        }
        return;
      }
      if (type === "perk" && modal === "skills") {
        if (selectTalent(f, hero, +k, +id.split("-")[2])) {
          dialog("skills");
          update();
        }
        return;
      }
      if (id === "swap") {
        if (switchWeapon(s, acc)) {
          tool = "";
          update();
          tone(hero.blade ? 420 : 590);
        }
        return;
      }
      if (id === "lua") {
        // 2.0 • Corte da Lua Cheia: um toque. Vai na direção do analógico,
        // senão no alvo marcado ou no inimigo visível mais próximo.
        const p = hero && luaAim(s, hero, pad.vector(v.rts.yaw), (u) => v.vision.visible(u));
        if (p && castLua(w, s, hero, p)) {
          follow = true;
          tool = "";
          tone(520);
          tone(830, 0.12);
          update();
        } else show(hero?.luaCool > s.time ? "Aguarde a recarga" : "Corte indisponível", 1);
        return;
      }
      if (id === "roll") {
        if (sidestep(w, s, pad.vector(v.rts.yaw), acc)) {
          follow = true;
          tool = "";
          update();
        } else show("Esquiva indisponível", 1);
        return;
      }
      if (["arsenal", "journal", "skills"].includes(id)) {
        dialog("skills");
        return;
      }
      if (id === "escort" && hero) {
        draft = f.squad?.slice() || [];
        draftEngines = supportWanted(s);
        dialog("escort");
        return;
      }
      if (modal === "escort") {
        if ((type === "add" || type === "drop") && k === "catapulta" && isWar(s)) {
          draftEngines = Math.max(0, Math.min(GUERRA.apoio.max, draftEngines + (type === "add" ? 1 : -1)));
          dialog("escort");
          return;
        }
        if (type === "add" || type === "drop") {
          if (!roster.includes(k)) return;
          if (type === "add" && draft.length < escortSize) draft.push(k);
          if (type === "drop" && draft.includes(k))
            draft.splice(draft.indexOf(k), 1);
          dialog("escort");
          return;
        }
        if (id === "sendEscort" || id === "dismiss") {
          const asked = id === "dismiss" ? [] : draft;
          // Só catapultas: o pedido de soldados fica como está.
          if (asked.length || id === "dismiss" || f.escortRequested) requestEscort(w, s, asked);
          if (isWar(s)) setSupport(s, id === "dismiss" ? 0 : draftEngines);
          dialog("");
          update();
          show(
            f.escortRequested || supportWanted(s)
              ? supportWanted(s) && !asked.length
                ? "Catapultas solicitadas"
                : "Escolta solicitada"
              : "Escolta dispensada",
            1.3,
          );
          return;
        }
      }
      if (type === "learn" && modal === "skills") {
        if (+k === 4 ? learnLua(f, techniquePrice(f, 4), skillPoints(f)) : upgrade(f, +k)) {
          tone(625);
          dialog("skills");
          update();
        }
        return;
      }
      if (id === "findHero") {
        follow = true;
        if (hero) v.panTo(hero);
        return;
      }
      // 1.19: pedir ao rei um acampamento; o próximo toque no terreno escolhe o local.
      if (id === "camp") {
        if (!hero) return;
        tool = tool === "camp" ? "" : "camp";
        until = 0;
        update();
        return;
      }
      if (id === "tower") {
        if (!hero) return;
        const r = useTower(w, s, f, hero);
        show(r.msg || "Torre", 1.3, null, { icon: pic("tower") });
        update();
        return;
      }
      if (id === "recall") {
        if (!hero) return;
        if (f.recall) {
          cancelRecall(s, f);
          show("Retorno cancelado", 1.2);
        } else {
          const error = startRecall(s, f, hero);
          if (error) show(error, 1.3);
          else {
            pad.reset();
            follow = true;
            show("Retornando · " + RETORNO.canal + " s parado", 1.4, null, {
              icon: pic("home"),
            });
          }
        }
        tool = "";
        update();
        return;
      }
      if (["strike", "protect", "halt"].includes(id)) {
        if (!hero) return;
        if (id === "halt") {
          cancelRecall(s, f);
          lower(hero);
          if (!aiming()) {
            pad.reset();
            halt(hero);
          }
        }
        if (id === "strike") {
          const msg = attackNearest(w, s);
          if (msg) show(msg, 1.5);
          else follow = true;
        }
        if (id === "protect") defend(s, false, acc);
        tool = "";
        update();
        return;
      }
      if (type === "cast") {
        if (!hero || +k < 2) return;
        if (tool === "aim" + k) return action("cancelAim");
        tool = "";
      }
    }
    if (
      placing() &&
      !modal &&
      !["rotatePlot", "confirmPlot", "cancelPlot"].includes(id)
    ) {
      layout = null;
      tool = "";
    }
    if (type === "path" && modal === "journal") {
      if (specialize(s, f, +k)) {
        tone(494);
        tone(740, 0.13);
        dialog("journal");
        update();
      }
      return;
    }
    if (id === "returnHero") {
      dialog("");
      update();
      return;
    }
    if (id === "arsenal" || id === "journal") {
      if (id === "journal" && champion(s, f)?.kind !== "hero") return;
      receipt = "";
      tool = "";
      dialog(id);
      return;
    }
    if (modal === "arsenal" && ["item", "sell", "buy"].includes(type)) {
      choice = +k;
      receipt = "";
      if (type !== "item") {
        const ok = exchange(s, f, choice, type === "sell");
        receipt = ok
          ? type === "sell"
            ? "Vendido · ouro recebido"
            : "Equipado com sucesso"
          : "Compra indisponível";
        if (ok) {
          tone(type === "sell" ? 355 : 660);
          if (f.auto && !f.heroMode) f.civilOnly = true;
        }
      }
      dialog("arsenal");
      update();
      return;
    }
    if (id === "tactics") {
      panel = "tactics";
      update();
      return;
    }
    if (id === "cancelAim") {
      vectorAim = null;
      tool = "";
      until = 0;
      update();
      return;
    }
    if (type === "realm" || type === "level") {
      if (type === "realm" && boot.chapter === 2) {
        if (+k !== s.player && boot.won.includes(+k)) {
          setChapterRequest(2, +k);
          setTimeout(() => window.location.reload(), 60);
        }
        return;
      }
      if (type === "realm") {
        s.player = +k;
        if (modal === "first")
          v.panTo({ x: w.towns[+k].x - 5, z: w.towns[+k].z + 10 });
      } else s.difficulty = +k;
      dialog(modal);
      return;
    }
    if (id === "career") {
      careerBack = ["first", "end", "menu"].includes(modal) ? modal : "resume";
      career = loadCareer(store);
      dialog("career");
      return;
    }
    if (id === "worldmap" || id === "rewards") {
      if (!["worldmap", "rewards", "ceremony", "imperial"].includes(modal))
        mapBack = ["first", "end", "menu"].includes(modal) ? modal : "resume";
      career = loadCareer(store);
      dialog(id);
      return;
    }
    if (id === "mapBack") {
      dialog(mapBack === "resume" ? "" : mapBack);
      return;
    }
    if (id === "summary") {
      dialog("end");
      return;
    }
    if (id === "tour" || id === "tourNext") {
      tourStop = id === "tour" ? 0 : tourStop + 1;
      dialog("tour");
      return;
    }
    if (type === "gift") {
      // Relê do disco antes: a escolha vale uma vez, mesmo com duas abas abertas.
      career = loadCareer(store);
      if (chooseReward(career, k) && saveCareer(store, career))
        show("Presente do rei: " + EQUIPAMENTOS[k].nome, 4, null, { icon: pic("crown") });
      dialog("worldmap");
      return;
    }
    if (id === "march") {
      // 2.0 • Marcha para Valdória: grava o capítulo e recarrega (um mapa por vez).
      career = loadCareer(store);
      if (!career.campanha.regioes.includes("valdoria")) return;
      const won = career.campanha.vencidos;
      setChapterRequest(2, won.includes(s.player) ? s.player : won.at(-1) ?? s.player);
      document.body.classList.add("marching");
      setTimeout(() => window.location.reload(), 60);
      return;
    }
    if (id === "mission") {
      // 2.0 • A missão mostra o lugar; o herói decide se vai.
      const m = missionInfo(s.war?.mission);
      if (m && !m.done && !m.failed) {
        follow = false;
        v.panTo(m);
        show(m.nome, 2.6, m, { icon: pic(m.icone) });
      }
      return;
    }
    if (id === "island") {
      setChapterRequest(1);
      setTimeout(() => window.location.reload(), 60);
      return;
    }
    if (id === "careerBack") {
      dialog(careerBack === "resume" ? "" : careerBack);
      return;
    }
    if (id === "unequip" || type === "equip") {
      if (equip(career, id === "unequip" ? null : k)) {
        saveCareer(store, career);
        showFrame();
      }
      dialog("career");
      return;
    }
    if (id === "new") {
      backup = [s.player, s.difficulty];
      dialog("new");
      return;
    }
    if (id === "cancel") {
      [s.player, s.difficulty] = backup;
      dialog(s.winner != null || me().dead ? "end" : "menu");
      return;
    }
    if (type === "locate") {
      const e = s.log[+k];
      if (e?.point) {
        follow = false;
        v.panTo(e.point);
        dialog("");
        show(e.msg, 5, e.point);
      }
      return;
    }
    if (id === "help" || id === "goals" || id === "alerts") {
      dialog(id);
      return;
    }
    if (id === "save") {
      show(save() ? "Partida salva" : "Falha ao salvar");
      dialog("");
      return;
    }
    if (id === "start" || id === "startHero" || id === "load") {
      s =
        id === "load"
          ? JSON.parse(readStore(saveKey))
          : create(
              w,
              s.player,
              s.difficulty,
              1 + Math.floor(Math.random() * 9999),
            );
      migrate(w, s);
      openTown(w, s);
      // Identificador da partida para a carreira (vai junto no save).
      if (id !== "load")
        s.matchId =
          Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      if (id === "startHero") {
        setPilot(s, true);
        // 1.20 • Presente do rei já equipado (uma vez por partida, só o jogador).
        s.chapter = boot.chapter;
        career = loadCareer(store);
        if (career.campanha.recompensa) grantGift(s, me(), career.campanha.recompensa);
        // 2.0 • Corte da Lua Cheia: liberado para sempre pela queda de Valdória.
        if (career.campanha.lua) me().lua = true;
        // 2.0 • O tributo da ilha conquistada abastece a guerra.
        if (isWar(s)) setTribute(s, career.campanha.territorio?.tributo);
      }
      lastHero = null;
      follow = true;
      pad.reset();
      layout = null;
      lastEvent = "";
      until = 0;
      v.rts.yaw = v.rts.yawGoal = v.rts.tilt = v.rts.tiltGoal = 0;
      v.rts.zoom = v.rts.zoomGoal = 0.5;
      v.refresh(s);
      paused = false;
      speed = 1;
      acc = s.frameOffset >= 0 && s.frameOffset < 0.25 ? s.frameOffset : 0;
      seen = s.log[0];
      triumph = me().triumph;
      dialog("");
      home();
      clear();
      if (s.winner != null || me().dead) return dialog("end");
      show(
        id === "load"
          ? "Partida recuperada"
          : me().heroMode
            ? "Você controla o herói · Conselho ativo"
            : "Escolha seus trabalhadores",
        me().heroMode ? 2 : 6,
      );
      return;
    }
    if (id === "resume") {
      dialog("");
      return;
    }
    if (
      tool === "ambush" &&
      (type === "open" || id === "dodge" || id === "look" || type === "quest")
    ) {
      tool = "";
      until = 0;
    }
    if (type === "open") {
      panel = k;
      update();
      return;
    }
    if (type === "decree" || id === "ward" || id === "grassWard") {
      if (type === "decree" && enact(s, f, k))
        show("Decreto real • " + edicts[k][0]);
      if (id === "ward" || id === "grassWard") {
        const u = id === "grassWard" ? selectedScout(l) : l.find(isScout);
        const p = id === "grassWard" ? wardSite(u, s) : u;
        if (p && deploy(s, f, u, p))
          show(
            brushAt(p, fieldsFor(s))
              ? "Capim vigiado • 90 s"
              : "Vigia erguida • 90 s",
            4,
            p,
          );
        else show("A vigia precisa ficar a 15 m de outra sua");
      }
      v.vision.time = -1;
      v.refresh(s);
      update();
      return;
    }
    if (type === "beacon") {
      const p = s.wards.filter((p) => p.team === f.id)[+k];
      if (p) v.panTo(p);
      clear();
      return;
    }
    if (id === "signal") {
      if (tool === "ambush") return;
      if (signal(s, f, signalGroup(l))) clear();
      else show("Escolha um grupo à espera com um rival próximo");
      return;
    }
    if (id === "switchMode") {
      const manual = l.some((u) => u.ambush && !u.ambush.manual);
      for (const u of l) if (u.ambush) u.ambush.manual = manual;
      if (f.auto && !f.heroMode) f.civilOnly = true;
      update();
      return;
    }
    if (id === "autoMode" || id === "manualMode") {
      manualAmbush = id === "manualMode";
      update();
      return;
    }
    if (id === "waiting") {
      const ids = [
        ...new Set(
          army()
            .filter((u) => u.ambush)
            .map((u) => u.ambush.id),
        ),
      ];
      const next = ids[(ids.indexOf(l[0]?.ambush?.id) + 1) % ids.length];
      const group = army().filter((u) => u.ambush && u.ambush.id === next);
      if (group.length) {
        select(group);
        v.panTo(brush[next]);
      }
      return;
    }
    if (id === "release") {
      l.forEach(leaveBrush);
      clear();
      show("Ordem de emboscada encerrada");
      return;
    }
    if (id === "cancelBrush") {
      tool = "";
      until = 0;
      update();
      return;
    }
    if (id === "ambushArmy" || id === "ambush") {
      const group = (id === "ambushArmy" ? army() : l).filter(
        (u) => u.kind !== "w",
      );
      if (!group.length) return;
      selection = new Set(group.map((u) => u.id));
      panel = "";
      circle = null;
      manualAmbush = false;
      tool = "ambush";
      until = 0;
      update();
      return;
    }
    if (id === "dodge") {
      const n = evade(w, s, army());
      if (n) show(n + " em evasão", 1);
      update();
      return;
    }
    if (id === "look" || type === "quest") {
      const e = s.events[id === "look" ? 6 : +k];
      if (!e || !announced(s, e)) return;
      v.panTo(e);
      let group = l.filter((u) => u.kind !== "w");
      if (type === "quest") {
        if (e.index === 6 && !group.length)
          group = army()
            .sort((a, b) => dist(a, e) - dist(b, e))
            .slice(0, 6);
        if (dispatch(w, s, group, e)) {
          if (f.auto && !f.heroMode) f.civilOnly = true;
          show(
            "A caminho • " +
              (e.index === 6 ? "Varkor" : encounters[e.index][0]),
          );
        }
      }
      clear();
      return;
    }
    if (type === "garrison" || type === "vacate") {
      const b = s.sites[+k];
      const n =
        type === "vacate"
          ? vacate(w, s, b)
          : shelter(
              w,
              s,
              f,
              b,
              army().filter((u) => dist(u, b) <= TORRES.chamado),
            );
      show(
        type === "vacate"
          ? "Torre esvaziada · " + n
          : n
            ? "Torre · " + n + " a caminho"
            : "Sem infantaria ou arqueiros por perto",
      );
      update();
      return;
    }
    if (["send", "crew", "return", "target", "defend"].includes(type)) {
      const b = s.sites[+k],
        team = workers().filter((u) => u.job === b.id);
      if (type === "crew") {
        select(team);
        return;
      }
      if (type === "target") order(army(), b);
      if (type === "defend") command(w, army(), b.gate);
      if (type === "send" || type === "return") {
        f.auto = false;
        const n =
          type === "send"
            ? assign(
                s,
                workers().filter((u) => u.job == null && !u.bag),
                b,
              )
            : assign(s, team, null);
        show(
          n +
            " trabalhadores • " +
            (type === "send" ? title[b.type] : "Retorno ao Salão"),
        );
      }
      clear();
      return;
    }
    if (id === "close") {
      clear();
      return;
    }
    if (id === "circle") {
      const toggled = tool !== "circle";
      clear();
      tool = toggled ? "circle" : "";
      until = 0;
    }
    if (id === "idle") {
      const ws = workers().filter(
        (u) => u.job == null && !u.bag && !u.returning && !u.dest,
      );
      select(ws);
      if (!ws.length) show("Sem civis livres");
    }
    if (["army", "king", "build"].includes(id)) panel = panel === id ? "" : id;
    if (type === "task" || type === "site" || id === "recall") {
      if (f.auto) {
        f.auto = false;
        show("Comando manual retomado");
      }
      const b =
        id === "recall" ? null : type === "task" ? site(s, f, k) : s.sites[+k];
      const n = assign(s, l, b);
      show(n + (b ? " → " + title[b.type] : " voltando ao Salão"));
      clear();
    }
    if (type === "build" && k) {
      if (!affordable(f, k)) return show("Faltam recursos");
      const plot = suggest(w, s, f, k, v.focus);
      if (!plot) return show("Sem espaço livre");
      layout = { kind: k, plot, turn: 0, reason: "" };
      tool = "place";
      panel = "";
      until = 0;
      circle = null;
      if (!l.every((u) => u.kind === "w")) selection.clear();
      v.panTo(plot);
      update();
      return;
    }
    if (placing() && id === "rotatePlot") {
      planAt(layout.plot, (layout.turn + 1) % 4);
      update();
      return;
    }
    if (placing() && id === "cancelPlot") {
      tool = "";
      layout = null;
      until = 0;
      update();
      return;
    }
    if (placing() && id === "confirmPlot") {
      const { plot, kind, turn } = layout;
      if (!place(w, s, f, kind, plot, turn, l)) {
        show(
          obstruction(w, s, plot) ||
            (!affordable(f, kind) ? "Faltam recursos" : "Sem construtor livre"),
        );
        update();
        return;
      }
      f.auto = false;
      v.vision.time = -1;
      v.refresh(s);
      layout = null;
      clear();
      show(title[kind] + " em construção", 1.8, plot, { icon: pic("hammer") });
      return;
    }
    if (id === "findHero") {
      const h = champion(s, f);
      if (h?.kind === "hero") {
        select([h]);
        v.panTo(h);
      }
    }
    if (type === "cast") {
      const h = champion(s, f);
      if (l.includes(h) && +k >= 2) {
        if (h.cool?.[+k] > s.time || h.casting > s.time)
          return show("Aguarde a recarga");
        if (+k === 3 && !h.rank) return show("Suprema disponível com 50 XP");
        panel = "";
        tool = "aim" + k;
        until = 0;
        if (f.heroMode && selfCast(f, +k)) {
          if (!castAt(h)) tool = "";
          return;
        }
        // Técnica com alvo e inimigo já em combate: um toque lança nele.
        const marked =
          f.heroMode &&
          lockOn(technique(f, +k)[3]) &&
          combatUnits(s).find((u) => u.id === h.mark && u.hp > 0);
        if (marked && v.vision.visible(marked)) {
          if (castAt(marked)) return;
          tool = "aim" + k;
        }
        aimPoint = {
          x: h.x + 8 * Math.sin(h.angle || 0),
          z: h.z + 8 * Math.cos(h.angle || 0),
        };
        if (!v.project(h).visible) v.panTo(h);
        update();
        return;
      }
      if (l.includes(h) && cast(s, h, +k)) {
        tone(570);
        v.vision.time = -1;
        v.refresh(s);
      } else show("Sem alvo válido ou em recarga");
    }
    if (type === "train") {
      const reason = recruitmentError(s, f, k);
      if (reason) return show(reason);
      const unit = recruit(s, f, k, l);
      if (!unit) return show("Abra espaço na praça");
      // Só os reforços desta leva recebem a primeira ordem juntos.
      const batch = panel === "muster" ? l.filter((u) => u.kind !== "w") : [];
      selection = new Set([...batch, unit].map((u) => u.id));
      tool = "";
      circle = null;
      panel = k === "hero" && !batch.length ? "" : "muster";
      if (f.auto && !f.heroMode) f.civilOnly = true;
      v.vision.time = -1;
      v.refresh(s);
      const point = v.project(unit, 1.5);
      if (
        !batch.length ||
        !point.visible ||
        point.z > innerHeight - 130 ||
        point.z < 82
      )
        v.panTo(w.towns[f.id]);
      tone(485, 0.05);
      until = 0;
      update();
      return;
    }
    if (id === "allArmy") select(army());
    if (["attack", "retreat"].includes(type)) {
      command(
        w,
        l,
        type === "attack" ? site(s, s.teams[+k], "salao").gate : w.towns[f.id],
      );
      if (type === "retreat") for (const u of l) u.withdraw = true;
      if (type === "attack") order(l, site(s, s.teams[+k], "salao"));
      clear();
      if (type !== "attack") show("Ordem de marcha recebida");
    }
    if (id === "tax-" || id === "tax+") f.auto = false;
    if (id === "tax-" || id === "tax+")
      f.tax = Math.min(50, Math.max(0, f.tax + (id === "tax+" ? 5 : -5)));
    if (type === "plan") {
      f.plan = +k;
    }
    if (["auto", "civil", "manual"].includes(id)) {
      f.auto = id !== "manual";
      f.civilOnly = id === "civil";
      show(f.auto ? "Conselho no comando" : "Controle manual");
    }
    update();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearSkillTouch();
      pad.reset();
      if (s.time > 0 && !modal) paused = true;
    }
  });
  document.addEventListener("click", (e) => {
    let a = e.target.closest("[data-act]");
    if (a) action(a.dataset.act);
  });
  $("realm").onclick = $("home").onclick = () => {
    follow = false;
    home();
  };
  $("pause").onclick = () => {
    clearSkillTouch();
    paused = !paused;
    pad.reset();
    update();
  };
  $("clock").onclick = () => {
    speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
    update();
  };
  $("menu").onclick = () => dialog("menu");
  $("plus").onclick = () => v.zoomBy(0.8);
  $("minus").onclick = () => v.zoomBy(1.25);
  const mini = $("mini"),
    mc = mini.getContext("2d"),
    base = document.createElement("canvas");
  base.width = base.height = 320;
  let bg = base.getContext("2d"),
    map = bg.createImageData(320, 320);
  for (let z = 0; z < 320; z++)
    for (let x = 0; x < 320; x++) {
      const i = z * 2 * N + x * 2,
        h = w.height[i],
        t = w.road[i] / 255;
      map.data.set(
        h < 0
          ? [37, 78, 94, 255]
          : [
              96 + h * 2 + t * 115,
              122 + h + t * 56,
              75 + h * 1.7 + t * 45,
              255,
            ],
        (x + 320 * z) * 4,
      );
    }
  bg.putImageData(map, 0, 0);
  function drawMap() {
    mc.drawImage(base, 0, 0);
    mc.drawImage(v.overlay, 0, 0);
    if (tool !== "ambush") brushMap(mc, s, v.vision, false);
    for (const b of s.sites) {
      // 1.19: acampamento = pequena tenda na cor do reino (contorno se em obra).
      if (b.type === "acampamento" && (b.ready || b.started) && b.hp > 0 && v.vision.visible(b)) {
        const x = 160 + b.x / 2,
          z = 160 + b.z / 2;
        mc.beginPath();
        mc.moveTo(x, z - 6);
        mc.lineTo(x + 6, z + 5);
        mc.lineTo(x - 6, z + 5);
        mc.closePath();
        mc.fillStyle = colors[b.team];
        mc.strokeStyle = "#111c";
        mc.lineWidth = 1.5;
        if (b.ready) mc.fill();
        mc.stroke();
        if (!b.ready) {
          mc.strokeStyle = colors[b.team];
          mc.stroke();
        }
        continue;
      }
      if (b.ready && v.vision.visible(b)) {
        mc.fillStyle = b.type === "salao" ? colors[b.team] : "#f5e2ae";
        let size = b.type === "salao" ? 16 : 4;
        mc.fillRect(
          160 + b.x / 2 - size / 2,
          160 + b.z / 2 - size / 2,
          size,
          size,
        );
      }
    }
    // Unidades, heróis e ameaças (praça atacada pulsa; a borda do mapa acende).
    const danger = threatLayer(mc, s, me(), w.towns[me().id], colors, (u) => v.vision.visible(u));
    $("map").classList.toggle("alert", danger.home.length > 0);
    mapIntel(mc, s, me(), v.vision);
    for (const e of s.events || []) {
      if (openSite(e) && announced(s, e)) {
        denPin(mc,e);
      }
    }
    gemMap(mc,s,me(),champion(s,me()),v.vision);
    const flag = me().heroMode && marchFlag(s, me());
    if (flag) {
      // Bandeira do rei: destino, soldados e contagem. Só posições próprias.
      const fx = 160 + flag.x / 2,
        fz = 160 + flag.z / 2;
      const column = marchCenter(s, me());
      if (column) {
        mc.strokeStyle = "rgba(255,223,140,.75)";
        mc.setLineDash([5, 4]);
        mc.lineWidth = 2;
        mc.beginPath();
        mc.moveTo(160 + column.x / 2, 160 + column.z / 2);
        mc.lineTo(fx, fz);
        mc.stroke();
        mc.setLineDash([]);
      }
      mc.fillStyle = colors[me().id];
      mc.strokeStyle = "#2a1d0e";
      mc.lineWidth = 2;
      mc.beginPath();
      mc.moveTo(fx, fz);
      mc.lineTo(fx, fz - 22);
      mc.stroke();
      mc.beginPath();
      mc.moveTo(fx, fz - 22);
      mc.lineTo(fx + 15, fz - 17);
      mc.lineTo(fx, fz - 12);
      mc.closePath();
      mc.fill();
      mc.stroke();
      mc.font = "bold 15px system-ui,sans-serif";
      mc.textAlign = "left";
      const label =
        flag.soldiers + (flag.phase === "preparo" ? " · " + flag.countdown + "s" : "");
      mc.lineWidth = 4;
      mc.strokeStyle = "#1c140a";
      mc.strokeText(label, fx + 4, fz + 14);
      mc.fillStyle = flag.phase === "retorno" ? "#ff9a7a" : "#fff3c8";
      mc.fillText(label, fx + 4, fz + 14);
    }
    if (location && performance.now() < until) {
      mc.strokeStyle = "#ff6746";
      mc.lineWidth = 4;
      mc.beginPath();
      mc.arc(
        160 + location.x / 2,
        160 + location.z / 2,
        12 + 4 * Math.sin(s.time * 5),
        0,
        Math.PI * 2,
      );
      mc.stroke();
    }
    mc.strokeStyle = "#ffdc8b";
    mc.lineWidth = 3;
    mc.beginPath();
    mc.arc(160, 160, 8, 0, Math.PI * 2);
    mc.stroke();
    mc.strokeStyle = "white";
    mc.lineWidth = 2;
    let d = v.zoom * 0.6;
    mc.save();
    mc.translate(160 + v.focus.x / 2, 160 + v.focus.z / 2);
    mc.rotate(-v.rts.yaw);
    mc.strokeRect(-d * 0.5, -d * 0.4, d, d * 0.8);
    mc.restore();
    if (tool === "ambush") brushMap(mc, s, v.vision, true);
  }
  function chooseBrush(p, tolerance) {
    const b = fieldsFor(s).reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b));
    if (dist(p, b) > tolerance) {
      show("Toque em um círculo verde no minimapa", 2);
      return;
    }
    const group = selected();
    const n = setAmbush(w, s, me(), group, b, command, false, manualAmbush);
    if (!n) {
      show("Sem novas vagas ou tropas disponíveis", 2);
      return;
    }
    if (me().auto && !me().heroMode) me().civilOnly = true;
    clear();
    v.panTo(b);
    show(
      n +
        (manualAmbush
          ? " em marcha · ao meu sinal"
          : " em marcha · automático a 13 m") +
        (group.length > n ? " • demais mantêm ordens" : ""),
      3,
      b,
    );
  }
  const miniPoint = (e) => {
    const r = mini.getBoundingClientRect();
    return {
      x: ((e.clientX - r.x) / r.width) * 640 - 320,
      z: ((e.clientY - r.y) / r.height) * 640 - 320,
    };
  };
  mini.onclick = (e) => {
    const p = e.direct ? { x: e.x, z: e.z } : miniPoint(e);
    if (me().heroMode) {
      // Toque na bandeira (ou na coluna) da marcha: a câmera acompanha o grupo.
      const flag = marchFlag(s, me()),
        column = marchCenter(s, me());
      if (
        flag &&
        column &&
        (dist(p, flag) < 22 || dist(p, column) < 18) &&
        !aiming()
      ) {
        watching = true;
        follow = false;
        show(
          flag.road + " · " + flag.soldiers + " soldados · mova o analógico para voltar",
          2.2,
        );
        return;
      }
      const hero = champion(s, me());
      if (!hero || aiming()) return;
      const gate = hallOf(s,me())?.gate;
      const targetGem=s.gems.find(g=>onGround(g) && (!g.dropped || v.vision.visible(g)) && dist(p,g)<15);
      if (targetGem || (gate && cargo(s,hero).length && dist(p,gate)<19)) {
        command(w,[hero],targetGem||gate);
        follow = true;
        show(targetGem ? "Buscar "+GEMAS.tipos[targetGem.i].nome : "Rumo ao Salão Real",1.6);
        return;
      }
      const event = s.events.find(
        (e) =>
          openSite(e) &&
          announced(s, e) &&
          dist(p, e) < (e.index === 6 ? 20 : 13),
      );
      if (event) dispatch(w, s, [hero], event);
      else command(w, [hero], p);
      follow = true;
      show("Em marcha", 1);
      return;
    }
    if (placing() || aiming()) {
      v.panTo(p);
      return;
    }
    if (tool === "ambush") return chooseBrush(p, 27);
    if (selected()[0]?.kind !== "w" && selected().length) {
      const e = s.events.find(
        (e) =>
          openSite(e) &&
          announced(s, e) &&
          dist(p, e) < (e.index === 6 ? 20 : 13),
      );
      if (e) dispatch(w, s, selected(), e);
      else command(w, selected(), p);
      if (me().auto && !me().heroMode) me().civilOnly = true;
      clear();
      show("Marchando");
    } else v.panTo(p);
  };
  function order(list, b) {
    if (!siege(w, s, list, b)) return;
    if (me().auto && !me().heroMode) me().civilOnly = true;
    show("Cerco · " + title[b.type], 1.4, b, { icon: pic("battle") });
  }
  const input = new InputController($("scene"), v.rts);
  input.circle = {
    get active() {
      return tool === "circle";
    },
    start(_, x, y) {
      circle = { x, z: y, r: 12 };
    },
    move(_, x, y) {
      if (circle) circle.r = Math.max(12, dist(circle, { x, z: y }));
    },
    cancel() {
      circle = null;
    },
    end() {
      if (!circle) return true;
      const list = workers().filter((u) => {
        const o = v.project(u, 1);
        return o.visible && dist(circle, o) <= circle.r;
      });
      circle = null;
      select(list);
      if (!list.length) show("Nenhum trabalhador dentro do círculo");
      return true;
    },
  };
  $("scene").addEventListener("pointermove", (e) => {
    if (aiming() && !modal && e.pointerType === "mouse") {
      const body = bodyAt({ x: e.clientX, z: e.clientY });
      aimPoint = body ? { x: body.x, z: body.z } : v.pick(e.clientX, e.clientY);
    }
  });
  // 1.18: inimigo visível cujo corpo está sob o ponto da tela (técnicas de alvo).
  function bodyAt(p) {
    const k = +tool.slice(3);
    if (!me().heroMode || !lockOn(technique(me(), k)?.[3])) return null;
    return combatUnits(s)
      .filter((u) => u.team !== s.player && u.hp > 0 && v.vision.visible(u))
      .map((u) => ({ u, pt: v.project(u, mounted(u.kind) ? 3 : 1.75) }))
      .filter((t) => t.pt.visible && dist(t.pt, p) < 22)
      .sort((a, b) => dist(a.pt, p) - dist(b.pt, p))[0]?.u;
  }
  function castAt(target) {
    const l = selected();
    aimPoint = target;
    const plan = preview(),
      h = champion(s, me());
    if (!plan || plan.error) {
      show(plan?.error || "Escolha uma direção", 1.4);
      return;
    }
    if (
      !l.includes(h) ||
      !cast(s, h, +tool.slice(3), target, w, me().heroMode ? acc : 0)
    ) {
      show("Habilidade indisponível", 1.4);
      return;
    }
    if (me().auto && !me().heroMode) me().civilOnly = true;
    tone(plan.line ? 460 : 200);
    tool = "";
    until = 0;
    v.vision.time = -1;
    v.refresh(s);
    update();

    return true;
  }
  let vectorAim = null;
  function clearSkillTouch() {
    stopSkillTouch();
    const h = champion(s, me());
    if (h) delete h.bracing;
    if (vectorAim) tool = "";
    vectorAim = null;
  }
  function dragTarget() {
    const h = champion(s, me());
    if (!h || !vectorAim) return null;
    return aimFromStick(
      h,
      vectorAim,
      technique(me(), +tool.slice(3))[5],
      v.rts.yaw,
    );
  }
  function guardInput(down) {
    const h = champion(s, me());
    if (!h || !me().heroMode) return;
    if (!down) {
      delete h.bracing;
      return;
    }
    if (!modal && defend(s, true, acc)) {
      tool = "";
      vectorAim = null;
      update();
    }
  }
  window.addEventListener("keyup", (e) => {
    if (e.key.toLowerCase() === "g") guardInput(false);
  });
  window.addEventListener("blur", () => guardInput(false));
  const stopSkillTouch = skillPad(
    $("duel"),
    action,
    (i, vec, release) => {
      if (modal || !me().heroMode) return;
      const h = champion(s, me());
      if (!h) return;
      if (!vec) {
        vectorAim = null;
        if (tool === "aim" + i) action("cancelAim");
        return;
      }
      if (h.cool?.[i] > s.time || h.casting > s.time || (i === 3 && !h.rank)) {
        if (release)
          show(
            i === 3 && !h.rank
              ? "Suprema disponível com 50 XP"
              : "Aguarde a recarga",
            1.4,
          );
        return;
      }
      if (selfCast(me(), i)) {
        if (release) action("cast-" + i);
        return;
      }
      const first = tool !== "aim" + i;
      tool = "aim" + i;
      vectorAim = vec;
      follow = true;
      aimPoint = dragTarget();
      if (first) update();
      if (release) {
        vectorAim = null;
        if (!castAt(aimPoint)) action("cancelAim");
      }
    },
    (vec, held) => {
      if (modal || !me().heroMode) return;
      const h = champion(s, me());
      if (!h || h.roll || h.bracing) return;
      if (
        held &&
        h.mark != null &&
        combatUnits(s).some((t) => t.id === h.mark && t.hp > 0)
      ) {
        if (!h.cd) h.strikeUntil = s.time + 0.5;
        return;
      }
      const target = vec
        ? aimFromStick({ x: 0, z: 0 }, vec, 1, v.rts.yaw)
        : null;
      const msg = attackNearest(w, s, target);
      if (!msg) {
        follow = true;
        tool = "";
        update();
      } else if (!held) show(msg, 1.1);
    },
    guardInput,
  );
  function preview() {
    const h = champion(s, me());
    return (
      aiming() &&
      h?.kind === "hero" &&
      skillPlan(w, s, h, +tool.slice(3), vectorAim ? dragTarget() : aimPoint)
    );
  }
  input.onTap = (ndc) => {
    if (modal) return;
    const p = {
      x: ((ndc.x + 1) * innerWidth) / 2,
      z: ((1 - ndc.y) * innerHeight) / 2,
    };
    const target = v.pick(p.x, p.z),
      l = selected();
    if (!target) return;
    if (me().heroMode) {
      if (!champion(s, me())) return;
      follow = true;
    }
    if (placing()) {
      planAt(target);
      until = 0;
      update();
      return;
    }
    if (tool === "camp") {
      // O rei avalia e responde (aviso com retrato); aprovado, o destacamento sai.
      tool = "";
      requestCamp(w, s, me(), target, logNote);
      until = 0;
      update();
      return;
    }
    if (aiming()) {
      // 1.18: toque sobre o corpo de um inimigo = lançamento nele; no chão = no ponto.
      const onBody = bodyAt(p);
      return castAt(onBody ? { x: onBody.x, z: onBody.z } : target);
    }
    if (tool === "ambush") return chooseBrush(target, 11);
    const b =
      s.sites[v.hitSite(p.x, p.z)] ||
      s.sites.find(
        (b) =>
          (b.started || b.ready) && v.vision.visible(b) && edge(b, target) < 1,
      );
    const onDragon =
      s.events[6].guard?.hp > 0 &&
      v.vision.visible(s.events[6]) &&
      v.hitDragon(p.x, p.z);
    if (l.length && l[0].kind !== "w") {
      if (
        me().heroMode &&
        b &&
        b.team !== s.player &&
        destructible(b) &&
        v.vision.visible(b)
      ) {
        order(l, b);
        update();
        return;
      }
      const rival = combatUnits(s)
        .filter((u) => u.team !== s.player && u.hp > 0 && v.vision.visible(u))
        .map((u) => ({ u, pt: v.project(u, mounted(u.kind) ? 3 : 1.75) }))
        .filter((t) => t.pt.visible && dist(t.pt, p) < (b ? 13 : 18))
        .sort((a, b) => dist(a.pt, p) - dist(b.pt, p))[0]?.u;
      if (rival) {
        if (!engage(w, s, me(), l, rival)) return show("Alvo fora de visão");
        show("Alvo · " + (rival.pirate ? "Pirata" : title[rival.kind]), 1.35, null, {
          icon: pic("battle"),
        });
      } else if (b && b.team !== s.player && destructible(b)) order(l, b);
      else {
        const gem = l.some(u => u.kind === "hero") && s.gems.find(g => {
          if (!onGround(g) || !v.vision.visible(g)) return false;
          const pt = v.project(g, 2.15);
          return pt.visible && dist(pt, p) < 18;
        });
        if (gem) {
          command(w, l.filter(u => u.kind === "hero"), gem);
          show("Buscar " + GEMAS.tipos[gem.i].nome, 1.6, gem);
          return;
        }
        const beast = s.events.find(e => {
          if (e.index===6 || !(e.guard?.hp>0) || !v.vision.visible(e.guard)) return false;
          const pt=v.project(e.guard, e.guard.kind==="golem"?2.4:1.5);
          return pt.visible && dist(pt,p)<20;
        });
        const e = onDragon
          ? s.events[6]
          : beast || s.events.find(
              (e) =>
                openSite(e) &&
                announced(s, e) &&
                dist(e, target) < (e.index === 6 ? 5 : 3),
            );
        if (e) dispatch(w, s, l, e);
        else {
          command(w, l, b?.gate || target);
          const fire = varkorWarning(s);
          if (fire)
            for (const u of l) if (dist(u, fire) <= fire.r) u.withdraw = true;
        }
        if (me().auto && !me().heroMode) me().civilOnly = true;
      }
      if (l.length === 1 && l[0].kind === "hero") select(l);
      else clear();
      return;
    }
    if (l.length && l[0].kind === "w") {
      const tree = (!b || b.type === "madeira") && v.hitTree(p, target);
      let count = 0,
        kind;
      if (tree) {
        count = gatherTree(w, s, me(), l, tree);
        kind = "madeira";
      } else if (
        b?.team === s.player &&
        (b.started || (b.ready && tasks.includes(b.type)))
      ) {
        count = assign(s, l, b);
        kind = b.type;
      }
      if (kind) {
        if (!count) return show("Sem acesso");
        me().auto = false;
        clear();
        const glyph = {
          madeira: "wood",
          lavoura: "food",
          ouro: "gold",
          ferro: "iron",
        }[kind];
        show(count + " → " + title[kind], 1.6, null, {
          icon: pic(!tree && b?.started ? "hammer" : glyph),
        });
        return;
      }
    }
    const u = units()
      .filter((u) => !u.train)
      .sort((a, b) => dist(v.project(a, 1), p) - dist(v.project(b, 1), p))[0];
    if (u && dist(v.project(u, 1), p) < 19) {
      select([u]);
      return;
    }
    if (l.length) {
      command(w, l, target);
      clear();
      return;
    }
    clear();
    if (onDragon) {
      panel = "dragon";
      update();
      return;
    }
    if (b) {
      panel = "lot:" + b.id;
      update();
    }
  };
  window.onkeydown = (e) => {
    if (modal === "escort" || modal === "skills" || modal === "shop" || modal === "gemBag") {
      if (e.key === "Escape") action("resume");
      return;
    }
    if (modal === "arsenal" || modal === "journal") {
      if (e.key === "Escape" || e.key.toLowerCase() === "i")
        action("returnHero");
      return;
    }
    if (modal) return;
    if (me().heroMode) {
      const key = e.key.toLowerCase();
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
        ].includes(key)
      ) {
        pad.keys.add(key);
        e.preventDefault();
        return;
      }
      if (e.repeat) return;
      if (key === "g") guardInput(true);
      else if (["1", "2", "3", "4"].includes(key))
        action("cast-" + (2 + ((+key - 1) % 2)));
      else if (key === " ") $("pause").click();
      else {
        const button = {
          i: "skills",
          r: "escort",
          h: "findHero",
          f: "strike",

          q: "roll",
          t: "recall",
          y: "tower",
          u: "camp",
          e: "swap",
          l: "shop",
          escape: "halt",
        }[key];
        const order = { z: "proteger", x: "focar", c: "emboscar", v: "recuar", b: "manter" }[key];
        if (order) {
          const r = setOrder(w, s, order);
          show(r.msg, 1.3);
          update();
          return;
        }
        if (button) action(button);
      }
      return;
    }
    if (e.key === "Escape" && placing()) return action("cancelPlot");
    if (e.key === "Escape" && aiming()) return action("cancelAim");
    if (!e.repeat && e.key.toLowerCase() === "i") return action("arsenal");
    if (e.key === "Escape") clear();
    if (e.key === " ") $("pause").click();
    if (!e.repeat && e.key.toLowerCase() === "b")
      action(tool === "ambush" ? "cancelBrush" : "ambush");
    if (!e.repeat && e.key.toLowerCase() === "f") action("signal");
    if (e.key === "h") action("findHero");
    if (!e.repeat && ["1", "2", "3", "4"].includes(e.key))
      action("cast-" + (+e.key - 1));
    if (e.key === "c") action("circle");
    if (!e.repeat && e.key.toLowerCase() === "x" && varkorWarning(s))
      action("dodge");
  };
  // Antecipação discreta da câmera (bloco A). Ao correr, o enquadramento abre
  // alguns metros à frente; na mira, desliza em direção ao ponto escolhido para
  // que o alcance de 24 m caiba na área útil. O amortecimento exponencial não
  // depende do FPS e ignora oscilações pequenas do analógico.
  const lead = { x: 0, z: 0, hero: null };
  function cameraLead(hero, dt) {
    if (lead.hero !== hero.id || !(dt > 0)) {
      if (lead.hero !== hero.id) lead.x = lead.z = 0;
      lead.hero = hero.id;
      return { x: hero.x + lead.x, z: hero.z + lead.z };
    }
    let gx = 0,
      gz = 0,
      rate = 1.8;
    const stick = pad.vector(v.rts.yaw);
    if (aiming() && aimPoint) {
      const dx = aimPoint.x - hero.x,
        dz = aimPoint.z - hero.z,
        len = Math.hypot(dx, dz);
      const k = len > 0.5 ? (Math.min(len, 24) * 0.4) / len : 0;
      gx = dx * k;
      gz = dz * k;
      rate = 3.2;
    } else if (stick && !(hero.casting > s.time)) {
      const m = Math.hypot(stick.x, stick.z);
      if (m > 0.55) {
        const k = (3.2 * Math.min(1, (m - 0.55) / 0.35)) / m;
        gx = stick.x * k;
        gz = stick.z * k;
      }
    }
    const a = 1 - Math.exp(-rate * dt);
    lead.x += (gx - lead.x) * a;
    lead.z += (gz - lead.z) * a;
    return { x: hero.x + lead.x, z: hero.z + lead.z };
  }
  let still = "",
    hud = 0;
  let lastPaint = 0,
    lastIntro = 0;
  // 2.1 • Contador da série de cortes ("12 golpes · Feroz!").
  const series = document.getElementById("series");
  let seriesKey = "";
  function showSeries() {
    const c = !modal && me().heroMode ? chainLabel(me(), s.time + acc) : null;
    const key = c ? c.n + c.title : "";
    if (key === seriesKey) return;
    seriesKey = key;
    series.hidden = !c;
    if (!c) return;
    series.querySelector("b").textContent = c.n + " golpes";
    series.querySelector("small").textContent = c.title;
    series.classList.toggle("titled", !!c.title);
    series.classList.remove("pop");
    void series.offsetWidth;
    series.classList.add("pop");
  }
  function frame(now) {
    if (modal === "first" && now - lastIntro < 66) {
      requestAnimationFrame(frame);
      return;
    }
    lastIntro = now;
    const dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    if (!paused && !modal && !document.hidden) {
      v.adjustScale(dt, me().heroMode);
      // 2.1 • Pausa de impacto e câmera lenta (só no Modo Herói).
      const pace = me().heroMode ? feel(s, now, champion(s, me())) : 1;
      acc = advanceFrame(
        w,
        s,
        acc,
        dt * speed * pace,
        me().heroMode ? pad.vector(v.rts.yaw) : null,
      );
      if (s.winner != null || me().dead) {
        record();
        dialog("end");
      }
    }
    showSeries();
    input.enabled = !modal;
    // Aviso discreto de pausa no Modo Herói (o CSS só o mostra em body.piloting).
    document.body.classList.toggle(
      "halted",
      paused && !modal && s.time > 0 && s.winner == null,
    );
    if (modal === "arsenal" || modal === "journal") {
      requestAnimationFrame(frame);
      return;
    }
    input.update(dt, !!me().heroMode);
    // Direção visual (bloco A): o Modo Herói usa o enquadramento próprio da câmera.
    if (!modal) v.rts.setProfile(me().heroMode ? "hero" : "rts");
    if (!modal && me().heroMode) {
      syncHero();
      const hero = champion(s, me());
      if (input.dragging) follow = watching = false;
      // O joystick cancela na hora o acompanhamento da marcha.
      if (pad.vector(v.rts.yaw)) {
        follow = true;
        watching = false;
      }
      const column = watching && marchCenter(s, me());
      if (watching && !column) watching = false;
      if (column) {
        v.rts.velocity.set(0, 0);
        const d = 1 - Math.exp(-6 * dt);
        v.focus.x += (column.x - v.focus.x) * d;
        v.focus.z += (column.z - v.focus.z) * d;
      } else if (hero && follow) {
        v.rts.velocity.set(0, 0);
        const goal = cameraLead(hero, dt);
        const d = 1 - Math.exp(-15 * dt);
        v.focus.x += (goal.x - v.focus.x) * d;
        v.focus.z += (goal.z - v.focus.z) * d;
      } else lead.x = lead.z = 0;
    }
    if (!modal) v.rts.update(dt, input.dragging);
    if (!modal) v.refresh(s);
    if (now > hud) {
      update();
      hud = now + 240;
    }
    const key =
      modal && modal !== "first" && modal !== "end"
        ? [modal, s.time, innerWidth, innerHeight].join("|")
        : paused && !modal
          ? [
              s.time,
              v.focus.x,
              v.focus.z,
              v.rts.zoom,
              v.rts.yaw,
              v.rts.tilt,
              s.wards.length,
              me().court?.law,
              tool,
              ...s.units
                .filter((u) => u.team === s.player && u.mark != null)
                .map((u) => "m" + u.mark),
              ...s.units
                .filter((u) => u.ambush)
                .map((u) => u.id + "@" + u.ambush.id + ":" + u.ambush.manual),
              manualAmbush,
              aiming() && aimPoint?.x,
              aiming() && aimPoint?.z,
              ...selection,
              circle?.r,
              placing()?.plot?.x,
              placing()?.plot?.z,
              placing()?.turn,
              placing()?.reason,
              s.layout,
              innerWidth,
              innerHeight,
              s.log[0]?.msg,
            ].join("|")
          : "";
    if (key && key === still && now - lastPaint < 1400) {
      requestAnimationFrame(frame);
      return;
    }
    still = key;
    lastPaint = now;
    v.draw(
      modal === "first" ? demo : s,
      selection,
      circle,
      modal === "first" || modal === "end"
        ? dt
        : paused || modal
          ? 0
          : dt * speed,
      acc,
      tool === "ambush",
      manualAmbush,
      preview(),
      placing() || null,
    );
    requestAnimationFrame(frame);
  }
  v.panTo({ x: -9, z: 221 });
  v.refresh(s);
  update();
  dialog("first");
  $("load").hidden = true;
  if (training) {
    action("startHero");
    // A mesma simulação da partida. Os reis ficam quietos durante o treino.
    for (const f of s.teams) f.auto = false;
    const list = workers();
    for (const [i, k] of ["madeira", "lavoura", "ouro", "ferro"].entries())
      assign(s, list.slice(i * 3, i * 3 + 3), site(s, me(), k));
    for (let i = 0; i < 400 * 4 && !s.raid?.crew; i++) tick(w, s);
    if (s.raid?.crew) {
      const h = champion(s, me());
      const gate = s.sites[s.raid.site].gate;
      Object.assign(h, w.near({ x: gate.x - 5, z: gate.z }));
      for (let i = 0; i < 40; i++) tick(w, s);
      v.panTo(h);
      v.refresh(s);
      seen = s.log[0];
      show("Treino · Intercepte os piratas!", 4, gate, { icon: pic("battle") });
    }
    last = performance.now();
    update();
  }
  requestAnimationFrame(frame);
  if (import.meta.env.DEV)
    window.inspectGame = {
      get state() {
        return s;
      },
      w,
      v,
      action,
      selected,
      follow: (on) => (follow = !!on),
      advance: (n) => {
        for (let i = 0; i < n * 4 && s.winner == null; i++)
          tick(w, s, me().heroMode ? pad.vector(v.rts.yaw) : null);
        update();
      },
    };
}
start().catch((e) => {
  console.error(e);
  progress(0, e.message);
});
