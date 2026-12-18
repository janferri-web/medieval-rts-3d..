import { beastStep } from "./beasts.js";
import { recoverTroops } from "./recovery.js";
import { seedGems, gemStep, gemGoal } from "./gems.js";
import { spaceEscort } from "./escort.js";
import { pirateStep, pirates, pirateById, militaryActivity } from "./pirates.js";
import { tideStep } from "./tide.js";
import { braced, lower } from "./seals.js";
import {
  initHero,
  migrateGear,
  life,
  healthCap,
  purse,
  speedBoost,
  heroRules,
} from "./legacy.js";
import { royalSupport, royalNotice } from "./relief.js";
import { rivalHero } from "./rivalHero.js";
import { RETORNO, REGENERACAO, VARKOR, CRIATURAS, TORRES } from "./config/melhorias.js";
import { royalMarch } from "./march.js";
import { gainXP } from "./heroes.js";
import {
  rollStep,
  formation,
  isPilot,
  steer,
  halt,
  outstanding,
  homeThreat,
  candidates,
  guards,
} from "./pilot.js";
import {
  available,
  design,
  obstruction,
  suggest,
  lumberSpots,
} from "./settlement.js";
import {
  hallHP,
  warTime,
  reserve,
  escalation,
  siegeFactor,
} from "./conquest.js";
import {
  history,
  moment,
  specialize,
  spellTime,
  recordHit,
} from "./mastery.js";
import {
  spells,
  heroHealth,
  bonus,
  battleXP,
  incoming,
  cooldown,
  prepareSkill,
  magicStep,
  travelSkill,
  shopAI,
  equipped,
} from "./heroes.js";
import { brushAt } from "./ambush.js";
export { spells };
import {
  brush,
  ambushSlot,
  intercept,
  concealment,
  expose,
  leaveBrush,
  setAmbush,
  updateAmbush,
} from "./ambush.js";
import { drawFields, fieldsFor } from "./groves.js";
import { activeLaw, govern, yieldAmount } from "./court.js";
import {
  sources,
  inSight,
  recordIntel,
  watch,
  deploy,
  wardSite,
  isScout,
} from "./sight.js";
import {
  nest,
  dragonStep,
  hitGuardian,
  announced,
  clearNest,
  scales,
  heartAdvice,
} from "./dragon.js";
import { dist, edge, cell } from "./world.js";
import { recallStep } from "./recall.js";
import { towerStep, kingTowers } from "./towers.js";
import { occupy } from "./occupation.js";
import { setupWar, warStep, warBonus } from "./valdoria.js";
import { applyIdentity } from "./identity.js";
import { campStep, kingCamps, campRest } from "./camps.js";
import { ACAMPAMENTO, LUA, GUERRA, LAMINA } from "./config/melhorias.js";
import { kingAdvice } from "./advice.js";
import { featsStep } from "./feats.js";
import { logHit, heroDown } from "./bounty.js";
import {
  is as specIs,
  migrateSpec,
  bowReach,
  poison,
  spreadPoison,
  swordCharge,
} from "./specialization.js";
export const names = ["Aurora", "Areia", "Falcão"],
  colors = ["#66c6ff", "#ffbc50", "#ff7768"];
export const title = {
  salao: "Salão Real",
  madeira: "Madeira",
  ouro: "Ouro",
  ferro: "Ferro",
  lavoura: "Lavoura",
  quartel: "Quartel",
  estabulo: "Estábulo",
  torre: "Torre",
  acampamento: "Acampamento",
  ferreiro: "Ferreiro",
  casa: "Casa",
  portao: "Portão",
  hero: "Soberano",
  lc: "Cavaleiro leve",
  hc: "Cavaleiro pesado",
  ha: "Arqueiro montado",
  ar: "Arqueiro",
  sp: "Lanceiro",
  sw: "Espadachim",
  w: "Trabalhador",
};
export const tasks = ["madeira", "lavoura", "ouro", "ferro"];
export const foodLoad = 22;
const terrainByMatch = new WeakMap();
export const cost = {
  lavoura: [40, 0, 20, 0],
  casa: [50, 0, 0, 0],
  quartel: [90, 0, 30, 10],
  torre: [75, 0, 50, 20],
  estabulo: [80, 0, 45, 15],
  ferreiro: [100, 0, 70, 40],
  hero: [0, 22, 65, 15],
  lc: [10, 18, 48, 6],
  hc: [0, 24, 70, 24],
  ha: [23, 18, 55, 9],
  ar: [16, 10, 35, 0],
  sp: [5, 8, 26, 5],
  sw: [0, 11, 36, 10],
};
export const stats = {
  w: [70, 0, 0],
  hero: [heroHealth, 31, 3],
  lc: [142, 18, 3.1],
  hc: [218, 29, 4],
  ha: [103, 14, 17],
  ar: [85, 13, 19],
  sp: [132, 18, 2.8],
  sw: [155, 23, 2.15],
};
// Ritmo da reserva civil, das expedições e do dragão. Combate sempre liberado.
export const opening = [270, 180, 120];
export const upgrades = {
  torre: "Vê longe, atira e abriga 4 soldados",
  ferreiro: "Tropas causam +20% de dano",
  estabulo: "Cavalaria e transporte +30%",
  quartel: "Permite treinar soldados",
  casa: "Abre 4 vagas",
  lavoura: foodLoad + " alimentos por carga",
};
export const heroes = ["Aurel", "Nadir", "Elara"];
export const mounted = (k) => ["lc", "hc", "ha"].includes(k);
export const school = (k) => (mounted(k) ? "estabulo" : "quartel");
export function pace(s, u) {
  const f = s.teams[u.team];
  if (u.escort && f.heroMode && u.kind !== "hero") {
    const h = s.units.find(
      (a) => a.team === u.team && a.kind === "hero" && a.hp > 0,
    );
    if (h) {
      // Até a cavalaria e quem ficou para trás respeitam a velocidade do líder.
      const fraction = dist(h, u) > 9 ? 0.985 : mounted(u.kind) ? 0.95 : 0.91;
      return pace(s, h) * fraction * (u.sand > s.time ? 0.65 : 1) * (u.soaked > s.time ? 1 - LUA.lentidao : 1);
    }
  }
  const base = { lc: 7.8, hc: 6, ha: 7 }[u.kind] || 4.2;
  const relief =
    u.relief &&
    !u.relief.patrol &&
    f.heroMode &&
    u.dest &&
    !u.mark &&
    u.focus == null &&
    u.expedition == null;
  return (
    (activeLaw(s, f) === "march" ? 1.15 : 1) *
    (isPilot(f, u)
      ? 7.8 * speedBoost(f)
      : relief
        ? Math.max(base, 7.4)
        : base) *
    (u.haste > s.time ? 1.45 : 1) *
    (u.sand > s.time ? 0.65 : 1) *
    (u.soaked > s.time ? 1 - LUA.lentidao : 1) *
    (u.sprint > s.time ? 1.3 : 1) *
    (u.kind === "hero" && equipped(f, 3) ? 1.2 : 1) *
    // 1.17: botas e talentos também valem para os heróis rivais (IA).
    (u.kind === "hero" && !isPilot(f, u) && heroRules(f) ? speedBoost(f) : 1)
  );
}
export const champion = (s, f) =>
  owned(s, f).find((u) => u.kind === "hero" || u.train === "hero");
export function cast(s, h, i, p, w, offset = 0) {
  if (
    !h ||
    h.kind !== "hero" ||
    h.hp <= 0 ||
    !s.units.includes(h) ||
    s.winner != null ||
    (heroRules(s.teams[h.team]) &&
      (i < 2 || h.bracing || h.swapUntil > s.time + offset)) ||
    h.roll ||
    h.stun > s.time ||
    h.casting > s.time ||
    h.cool?.[i] > s.time
  )
    return false;
  const spec = spells[h.team][i];
  if (!spec) return false;
  if (i >= 2) return prepareSkill(s, h, i, p, w, note, offset);
  const [name, , , key, base, radius] = spec;
  const f = s.teams[h.team],
    duration = spellTime(f, i, base);
  const hostile = key === "weaken";
  const lights = hostile ? sources(s, h.team) : null;
  const targets =
    key === "scout"
      ? [h]
      : s.units.filter(
          (u) =>
            u.hp > 0 &&
            u.kind !== "w" &&
            (u.team !== h.team) === hostile &&
            (!hostile || inSight(lights, u)) &&
            dist(h, u) <= radius &&
            (key !== "heal" || u.hp < healthCap(s, u, stats[u.kind][0])),
        );
  if (hostile) {
    for (const u of pirates(s))
      if (u.hp > 0 && inSight(lights, u) && dist(h, u) <= radius) targets.push(u);
    for (const e of s.events)
      if (e.guard?.hp > 0 && dist(h, e.guard) <= radius) targets.push(e.guard);
  }
  if (!targets.length) return false;
  for (const u of targets) {
    if (key === "heal") {
      u.hp = Math.min(
        healthCap(s, u, stats[u.kind][0]),
        u.hp + (f.path === 0 ? 45 : 30),
      );
      u.heal = s.time + 1;
    } else u[key] = Math.max(u[key] || 0, s.time + duration);
  }
  expose(s, h);
  leaveBrush(h);
  h.cool ??= [0, 0];
  h.cool[i] = s.time + cooldown(s.teams[h.team], i);
  history(f).casts[i]++;
  h.pulse = { at: s.time, key, radius, x: h.x, z: h.z };
  note(
    s,
    h.team,
    name + " • " + targets.length + (targets.length === 1 ? " alvo" : " alvos"),
  );
  return true;
}
function heroAI(w, s, h, enemies) {
  const viable = enemies
    .filter((e) => e.hp > 0)
    .sort((a, b) => dist(h, a) - dist(h, b));
  if (viable.length) {
    const cluster = viable.find(
      (t) =>
        dist(t, h) <= spells[h.team][3][5] &&
        (t.kind === "dragon" ||
          viable.filter((u) => dist(t, u) <= 7).length >= 2),
    );
    if (cluster && cast(s, h, 3, cluster, w)) return;
    const t = viable[0];
    if (
      dist(h, t) < spells[h.team][2][5] &&
      dist(h, t) > 1 &&
      cast(s, h, 2, t, w)
    )
      return;
  }
  const near = enemies.some((e) => dist(h, e) < 18);
  // Habilidades defensivas reagem ao contato, mobilidade e visão acompanham a marcha.
  if (spells[h.team][0][3] === "heal" ? near : h.dest) cast(s, h, 0);
  if (near) cast(s, h, 1);
}
function pick(seed, index, n) {
  let v = (seed + Math.imul(0x9e3779b9, index)) >>> 0;
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) % n;
}
const center = { x: 0, z: 0 },
  step = 0.25;
export { spawn as spawnUnit };
function spawn(s, f, p) {
  const u = {
    id: ++s.seq,
    team: f.id,
    ...p,
    kind: "w",
    hp: 70,
    job: null,
    bag: null,
    work: 0,
    cd: 0,
    angle: Math.PI,
    mode: "idle",
  };
  s.units.push(u);
  return u;
}
// Locais do mapa. 0-2: zonas ricas (guardião; quem ocupa depois de derrubá-lo
// recebe recursos até as criaturas voltarem). 3-5 e 7-10: tocas de animais (o
// abate dá XP e ouro ao herói). 6: Varkor. [nome, tipo da criatura]
export const encounters = [
  ["Vale Fértil", "guardiao"],
  ["Mina Velha", "guardiao"],
  ["Veio de Ferro", "guardiao"],
  ["Toca de Basalto", "javali"],
  ["Toca do Poente", "javali"],
  ["Toca da Crista", "javali"],
  ["Varkor", "dragao"],
  ["Toca da Aurora", "jovem"],
  ["Toca das Areias", "jovem"],
  ["Toca do Falcão", "jovem"],
  ["Covil do Centro", "alfa"],
];
export const isZone = (e) => e.index < 3;
export const isDen = (e) => e.index >= 3 && e.index !== 6;
export const creatureType = (e) => CRIATURAS.tipos[encounters[e.index]?.[1]];
// Há o que fazer no local: criatura viva, zona livre ou Varkor sem dono.
export const openSite = (e) =>
  e.owner < 0 && (e.index === 6 || isZone(e) || e.guard?.hp > 0);
function creature(e) {
  const k = creatureType(e);
  return {
    x: e.x,
    z: e.z,
    team: -1,
    id: -1 - e.index,
    hp: k.vida,
    max: k.vida,
    kind: k.modelo,
    tier: encounters[e.index][1],
    angle: 0,
  };
}
const fixedDens = [
  [7, "vJ"],
  [8, "vA"],
  [9, "vF"],
  [10, "C"],
];
export function expedition(w, seed = 1, difficulty = 1) {
  const list = [];
  for (let i = 0; i < 6; i++) {
    // Rodízio das zonas e das tocas do anel do meio para variar as rotas.
    const sector = (i + pick(seed, i < 3 ? 61 : 62, 3)) % 3;
    const [x, z] = w.map.pontos_xz[(i < 3 ? "r" : "b") + "JAF"[sector]];
    list.push({ ...w.near({ x, z }), index: i, owner: -1, claim: 0, holder: -1 });
  }
  list.push(nest(w, seed, opening[difficulty]));
  for (const [index, key] of fixedDens) {
    const [x, z] = w.map.pontos_xz[key];
    list.push({ ...w.near({ x, z }), index, owner: -1, claim: 0, holder: -1 });
  }
  for (const e of list) if (e.index !== 6) e.guard = creature(e);
  return list;
}
function explore(w, s) {
  const Z = CRIATURAS.zona;
  for (const e of s.events) {
    if (e.index !== 6) {
      // Zona libertada: entrega periódica ao dono enquanto ele estiver de pé.
      if (isZone(e) && e.owner >= 0) {
        const f = s.teams[e.owner];
        if (f.dead) e.returnAt = s.time;
        else if (s.time >= e.income && s.time < e.returnAt) {
          const r = CRIATURAS.zonas[e.index].renda;
          r.forEach((n, k) => (f.stock[k] += n));
          f.zoneIncome = (f.zoneIncome || 0) + r.reduce((a, b) => a + b, 0);
          e.income += Z.intervalo;
          note(s, f.id, encounters[e.index][0] + " • " + incomeText(r), e);
        }
      }
      // Toca vazia: a criatura volta depois de CRIATURAS.retorno.
      if (isDen(e) && e.guard?.hp <= 0 && e.returnAt == null)
        e.returnAt = (e.guard.since ?? s.time) + CRIATURAS.retorno;
      if (e.returnAt != null && s.time >= e.returnAt) {
        if (isZone(e) && e.owner >= 0)
          note(s, e.owner, encounters[e.index][0] + " • o guardião voltou", e);
        e.owner = e.holder = -1;
        e.claim = 0;
        delete e.gold;
        delete e.returnAt;
        delete e.income;
        e.guard = creature(e);
      }
    }
    if (e.owner >= 0) continue;
    if (e.index === 6) {
      dragonStep(s, e, note);
      if (!e.guard || e.guard.hp > 0) continue;
    }
    if(e.guard?.hp>0) {
      beastStep(w,s,e,creatureType(e),incoming);
      continue;
    }
    const near = s.units.filter(
      (u) =>
        u.hp > 0 &&
        u.kind !== "w" &&
        Math.abs(u.x - e.x) < 11 &&
        dist(u, e) < 11,
    );
    // Tocas não têm posse: só zonas e o Coração de Varkor são ocupados.
    if (isDen(e)) continue;
    const party = near.filter(
      (u) => dist(e, u) < (e.index === 6 ? VARKOR.coracaoRaio : Z.raio),
    );
    const team = party[0]?.team;
    if (e.index === 6) heartAdvice(w, s, e, party, note);
    if (team == null || party.some((u) => u.team !== team)) {
      e.claim = 0;
      continue;
    }
    if (team !== e.holder) {
      e.holder = team;
      e.claim = 0;
    }
    e.claim += step;
    if (e.claim < (e.index === 6 ? VARKOR.coracaoTempo : Z.captura)) continue;
    e.owner = team;
    const i = e.index,
      f = s.teams[team];
    const h = party.find((u) => u.kind === "hero");
    if (h && heroRules(f)) {
      purse(f, i === 6 ? 40 : Z.heroiOuro, s, h);
      gainXP(s, h, i === 6 ? 25 : Z.heroiXP, note);
    }
    if (i === 6) {
      f.heart = s.time + VARKOR.bonus;
      e.returnAt = s.time + VARKOR.retorno;
      e.taken = s.time;
      for (const unit of owned(s, f))
        if (unit.kind !== "w") {
          unit.hp = Math.min(
            healthCap(s, unit, stats[unit.kind][0]),
            unit.hp + 40,
          );
          unit.heal = s.time + 1;
        }
      award(s, team, "Coração de Varkor");
      f.hearts = (f.hearts || 0) + 1;
      if (e.guard.lastTeam !== team) {
        award(s, team, "Coroa roubada");
        f.stolenHearts = (f.stolenHearts || 0) + 1;
      }
      // O dono recebe o efeito; os rivais recebem as saídas possíveis.
      note(
        s,
        s.player === team ? team : -1,
        s.player === team
          ? "Coração de Varkor • +" +
            Math.round(VARKOR.cercoCoracao * 100) +
            "% cerco por " +
            VARKOR.bonus +
            " s"
          : names[team] + " tomou o Coração • recue ou pressione o Salão",
        e,
      );
      continue;
    }
    // Zona rica libertada: primeira entrega na hora, depois a cada intervalo.
    e.returnAt = s.time + Z.duracao;
    e.income = s.time;
    f.zones = (f.zones || 0) + 1;
    award(s, team, "Libertador");
    note(
      s,
      s.player === team ? team : -1,
      s.player === team
        ? encounters[i][0] + " libertada • " + incomeText(CRIATURAS.zonas[i].renda) + "/min"
        : names[team] + " libertou " + encounters[i][0],
      e,
    );
  }
}
const resourceNames = ["madeira", "alimento", "ouro", "ferro"];
export const incomeText = (r) =>
  r
    .map((n, k) => (n ? "+" + n + " " + resourceNames[k] : ""))
    .filter(Boolean)
    .join(" ");
export function create(w, player = 0, difficulty = 1, seed = 1) {
  w.sync(null);
  // 2.0 • No Capítulo 2 o mapa já foi montado para o reino do jogador.
  const roles = w.chapter === 2 ? w.map.roles : null;
  if (roles) player = roles.player;
  applyIdentity(roles);
  const s = {
    seq: 0,
    noFort: true,
    singleLife: true,
    mobilization: 1,
    fieldIds: drawFields((i, n) => pick(seed, i, n)),
    events: expedition(w, seed, difficulty),
    wards: [],
    player,
    difficulty,
    seed,
    time: 0,
    units: [],
    teams: [],
    sites: w.sites.map((b) => ({
      ...b,
      progress: 0,
      hp: b.type === "salao" ? hallHP : 450,
      ready: tasks.includes(b.type) || b.type === "salao",
      started: false,
    })),
    groveLayout: 2,
    winner: null,
    reason: "",
    log: [],
    strikes: [],
    fallen: [],
    awards: [],
  };
  terrainByMatch.set(s, w);
  if (roles) s.chapter = 2;
  for (let id = 0; id < 3; id++) {
    const f = {
      id,
      name: names[id],
      stock: [160, 155, 120, 40],
      tax: 15,
      mood: 78,
      growth: 0,

      delivered: [0, 0, 0, 0],
      peaceSince: 0,
      peaceGoods: 0,
      kills: 0,
      dead: false,
      auto: player !== id,
      plan: pick(seed, 1 + id, 3),
      order: pick(seed, 11 + id, 6),
      priority: pick(seed, 21 + id, 3),
    };
    s.teams.push(f);
    // 2.0 • Reino ausente (sem nada no mapa) e império (sem trabalhadores:
    // a cidade vive do tesouro imperial; guarnição em valdoria.js).
    if (roles && id === roles.absent) {
      Object.assign(f, { dead: true, absent: true, auto: false });
      continue;
    }
    if (roles && id === roles.empire) {
      Object.assign(f, { imperial: true, stock: [400, 400, 400, 200] });
      continue;
    }
    for (let i = 0; i < 10; i++)
      spawn(
        s,
        f,
        w.near({
          x: w.towns[id].x + ((i % 5) - 2) * 2,
          z: w.towns[id].z + Math.floor(i / 5) * 2,
        }),
      );
  }
  for (const f of s.teams) {
    if (f.absent) continue;
    const at = w.towns[f.id];
    if (!f.imperial)
      for (const x of [-1, 1])
        spawn(s, f, w.near({ x: at.x + x * 2, z: at.z + 4 }));
    const h = spawn(s, f, w.near({ x: at.x, z: at.z - 3 }));
    Object.assign(h, { kind: "hero", hp: stats.hero[0], rank: 0, xp: 0 });
    moment(s, f, "Entrou em campo");
  }
  seedGems(w,s);
  if (roles) setupWar(w, s);
  return s;
}
export const owned = (s, f) =>
  s.units.filter((u) => u.team === f.id && u.hp > 0);
export const site = (s, f, type) =>
  (type === "lavoura" &&
    s.sites.find((b) => b.team === f.id && b.type === type && b.ready)) ||
  s.sites.find((b) => b.team === f.id && b.type === type);
export const has = (s, f, type) => site(s, f, type)?.ready;
export const capacity = (s, f) =>
  15 +
  s.sites.filter((b) => b.team === f.id && b.type === "casa" && b.ready)
    .length *
    4 +
  // 2.0 • Acampamento de guerra em Valdória: tendas do exército do rei.
  (s.war && !f.imperial ? GUERRA.tendas : 0);
export const affordable = (f, k) => cost[k].every((c, i) => c <= f.stock[i]);
const pay = (f, k) => cost[k].forEach((v, i) => (f.stock[i] -= v));
export const workers = (s, f) =>
  owned(s, f).filter((u) => u.kind === "w" && !u.train);
const freeBuilder = (s, u) =>
  !u.bag && (!u.job || s.sites[u.job]?.ready) && !u.train;
export function note(s, id, msg, location) {
  if (id === s.player || id === -1) {
    s.log.unshift({
      time: s.time,
      msg,
      point: location ? { x: location.x, z: location.z } : null,
    });
    s.log.length = Math.min(s.log.length, 12);
  }
}
function award(s, id, msg) {
  if (id === s.player && !s.awards.includes(msg)) {
    s.awards.push(msg);
    note(s, id, "Conquista • " + msg);
  }
}
export function assign(s, list, target) {
  let n = 0;
  for (const u of list) {
    if (
      u.hp <= 0 ||
      u.train ||
      u.kind !== "w" ||
      (target &&
        (target.team !== u.team ||
          !(target.started || (target.ready && tasks.includes(target.type)))))
    )
      continue;
    const used =
      target &&
      new Set(
        s.units
          .filter((a) => a !== u && a.job === target.id)
          .map((a) => a.slot),
      );
    u.slot = target
      ? Math.max(
          0,
          target.slots.findIndex((_, i) => !used.has(i)),
        )
      : 0;
    u.treeSpot = null;
    u.wp = null;
    u.job = target?.id ?? null;
    u.work = 0;
    u.returning = !target;
    u.dest = null;
    n++;
  }
  return n;
}
export function gatherTree(w, s, f, list, tree) {
  const crew = list.filter(
    (u) => u.team === f.id && u.kind === "w" && !u.train && u.hp > 0,
  );
  if (!crew.length) return 0;
  const spaces = lumberSpots(w, s, tree, crew.length);
  if (!spaces.length) return 0;
  const n = assign(s, crew, site(s, f, "madeira"));
  crew.forEach(
    (u, i) =>
      (u.treeSpot = {
        ...spaces[i % spaces.length],
        treeX: tree.x,
        treeZ: tree.z,
      }),
  );
  return n;
}
export function place(w, s, f, k, p, turn = 0, list = []) {
  if (
    s.layout == null ||
    s.player !== f.id ||
    !Object.hasOwn(upgrades, k) ||
    !affordable(f, k)
  )
    return false;
  const next = design(w, s, f, k, p, turn);
  if (!next || obstruction(w, s, next)) return false;
  return begin(s, f, k, list, next, w);
}
export function build(s, f, k, list = []) {
  return begin(s, f, k, list);
}
function begin(s, f, k, list, planned = null, w = null) {
  const b = planned || available(s, f, k);
  if (!b || !Object.hasOwn(upgrades, k) || !affordable(f, k)) return false;
  const selected = list.filter(
    (u) => u.team === f.id && u.kind === "w" && !u.train && u.hp > 0,
  );
  const crew = selected.length
    ? selected
    : workers(s, f)
        .filter((u) => freeBuilder(s, u))
        .sort(
          (a, b) =>
            Number(a.job != null) - Number(b.job != null) || a.id - b.id,
        )
        .slice(0, 1);
  if (!crew.length || (planned && list.length && !selected.length))
    return false;

  pay(f, k);
  b.hp = 450;
  b.progress = 0;
  b.destroyed = null;
  b.started = true;
  if (planned) {
    s.sites[b.id] = b;
    s.layout++;
    w.sync(s);
    w.access(b);
  }
  assign(s, crew, b);
  return true;
}
export function price(s, f, k) {
  const base = cost[k];
  if (!Object.hasOwn(stats, k) || k === "w") return base;
  const law = activeLaw(s, f);
  if (law !== "levy" && law !== "guild") return base;
  const values = base.slice();
  values[2] = Math.round(base[2] * (law === "levy" ? 0.8 : 1.15));
  return values;
}
export function recruitmentError(s, f, k) {
  if (!Object.hasOwn(stats, k) || k === "w" || f.dead || s.winner != null)
    return "Indisponível";
  if (k === "hero") return "Cada herói tem uma só vida";
  if (!has(s, f, school(k))) return "Requer " + title[school(k)];
  if (price(s, f, k).some((n, i) => n > f.stock[i])) return "Faltam recursos";
  const ws = workers(s, f);
  if (ws.length <= 3) return "Reserva mínima de 3 civis";
  if (!ws.some((u) => !s.sites[u.job]?.started)) return "Civis em obras";
  return "";
}
// Forme as fileiras na praça reservada, mantendo espaço para as montarias.
function musterPoint(s, f, k, worker) {
  const w = terrainByMatch.get(s),
    center = w.towns[f.id];
  const radius = mounted(k) ? 1.32 : 0.86;
  const local = s.units.filter(
    (a) => a !== worker && a.hp > 0 && dist(a, center) < 14,
  );
  for (let r = 0; r <= 9; r++) {
    const count = r === 0 ? 1 : Math.ceil(r * 6.3);
    for (let j = 0; j < count; j++) {
      const theta = (2 * Math.PI * j) / count;
      const x = Math.round(center.x + r * Math.sin(theta)),
        z = Math.round(center.z - r * Math.cos(theta));
      if (
        w.free(x, z) &&
        local.every(
          (a) =>
            Math.hypot(a.x - x, a.z - z) >=
            radius + (mounted(a.kind) ? 1.3 : 0.85),
        )
      )
        return { x, z };
    }
  }
  return site(s, f, school(k)).slots.find((p) =>
    s.units.every(
      (a) =>
        a === worker ||
        a.hp <= 0 ||
        dist(a, p) >= radius + (mounted(a.kind) ? 1.3 : 0.85),
    ),
  );
}
function mobilize(s, f, k, u, p) {
  if (u.bag) (f.freight ??= []).push({ x: u.x, z: u.z, bag: u.bag });
  // Um ID novo separa o reforço de ordens, projéteis e rotas do antigo civil.
  s.units.splice(s.units.indexOf(u), 1);
  u.hp = 0;
  const unit = spawn(s, f, p);
  unit.kind = k;
  unit.hp = stats[k][0];
  unit.angle = Math.atan2(-p.x, -p.z);
  return unit;
}
export function recruit(s, f, k, list = []) {
  if (recruitmentError(s, f, k)) return false;
  const ws = workers(s, f);
  // Preserve a coleta de alimento e a última pessoa de cada recurso.
  // Uma ordem explícita de recrutamento prevalece sobre a preferência.
  const staff = new Map();
  for (const u of ws)
    if (u.job != null) {
      const key = s.sites[u.job]?.type;
      staff.set(key, (staff.get(key) || 0) + 1);
    }
  const priority = (u) => {
    const job = s.sites[u.job]?.type;
    return (
      (list.includes(u) ? -100 : 0) +
      (u.bag ? 3 : 0) +
      (s.time - u.hurt < 8 ? 45 : 0) +
      (!job ? 0 : (job === "lavoura" ? 6 : 2) + (staff.get(job) === 1 ? 8 : 0))
    );
  };
  const u = ws
    .filter((u) => !s.sites[u.job]?.started)
    .sort((a, b) => priority(a) - priority(b))[0];
  if (!u) return false;
  const p = musterPoint(s, f, k, u);
  if (!p) return false;
  price(s, f, k).forEach((n, i) => (f.stock[i] -= n));
  return mobilize(s, f, k, u, p);
}
export function command(w, list, p) {
  const goal = w.near(p);
  if (!goal) return;
  for (const u of list)
    if (!u.train && u.hp > 0 && u.tower == null) {
      leaveBrush(u);
      delete u.toTower;
      const i = list.indexOf(u),
        r = 1.48 * Math.sqrt(i);
      u.focus = null;
      u.chase = null;
      delete u.mark;
      delete u.intercept;
      u.expedition = null;
      u.evading = null;
      u.wp = null;
      u.withdraw = false;
      u.dest = i
        ? w.near({
            x: goal.x + Math.cos(i * 2.4) * r,
            z: goal.z + Math.sin(i * 2.4) * r,
          })
        : goal;
      u.treeSpot = null;
      u.job = null;
      u.returning = false;
      u.work = 0;
    }
}
// A ordem só segue o alvo enquanto ele estiver à vista do reino.
export function engage(w, s, f, list, target) {
  if (
    s.winner != null ||
    f.dead ||
    !target ||
    target.hp <= 0 ||
    target.team === f.id ||
    (target.pirate
      ? !pirates(s).includes(target)
      : !s.teams[target.team] || !s.units.includes(target)) ||
    !inSight(sources(s, f.id), target)
  )
    return false;
  const group = list.filter(
    (u) => u.team === f.id && u.kind !== "w" && u.hp > 0 && s.units.includes(u),
  );
  if (!group.length) return false;
  command(w, group, target);
  for (const u of group) u.mark = target.id;
  if (f.auto && !f.heroMode) f.civilOnly = true;
  return true;
}
export const destructible = (b) =>
  b &&
  !["madeira", "ouro", "ferro"].includes(b.type) &&
  (b.ready || b.started) &&
  b.hp > 0;
export function siege(w, s, list, b) {
  if (!destructible(b)) return false;
  const troops = list.filter(
    (u) => u.hp > 0 && u.kind !== "w" && u.team !== b.team,
  );
  if (!troops.length) return false;
  for (const u of troops) if (isPilot(s.teams[u.team], u)) lower(u);
  command(w, troops, b.gate);
  for (const [i, u] of troops.entries()) {
    u.focus = b.id;
    u.dest = b.slots[i % b.slots.length] || b.gate;
  }
  return true;
}
function collapse(s, b) {
  b.hp = 0;
  b.ready = false;
  b.started = false;
  b.destroyed = s.time;
  b.progress = 0;
  for (const u of s.units) {
    if (u.focus === b.id) {
      u.focus = null;
      u.dest = null;
      u.wp = null;
    }
    if (u.job === b.id) assign(s, [u], null);
  }
  note(s, b.team, title[b.type] + " em ruínas", b);
}
export function dispatch(w, s, list, e) {
  if (!e || !openSite(e) || !announced(s, e)) return false;
  const group = list.filter((u) => u.hp > 0 && u.kind !== "w");
  if (!group.length) return false;
  const visible = e.index !== 6 && e.guard?.hp > 0 &&
    inSight(sources(s, group[0].team), e.guard);
  command(w, group, visible ? e.guard : e);
  group.forEach((u, i) => {
    u.expedition = e.index;
    if (e.index === 6) {
      const theta = Math.atan2(u.z - e.z, u.x - e.x) + ((i % 6) - 2.5) * 0.24;
      u.dest = w.near({
        x: e.x + 5 * Math.cos(theta),
        z: e.z + 5 * Math.sin(theta),
      });
    }
  });
  return true;
}
export function predict(s, f) {
  const law = activeLaw(s, f);

  const all = owned(s, f),
    civil = all.filter((u) => u.kind === "w").length,
    cap = capacity(s, f);
  const target = Math.max(
    0,
    Math.min(
      100,
      97 -
        f.tax * 1.1 -
        (law === "trade" ? 8 : 0) -
        (f.stock[1] < all.length * 2 ? 25 : 0) -
        (f.stock[1] <= 0 ? 42 : 0),
    ),
  );
  return {
    cap,
    civil,
    total: all.length,
    income:
      (law === "harvest" ? 0.8 : law === "march" ? 0.75 : 1) *
      civil *
      f.tax *
      0.11 *
      Math.min(1, f.mood / 60),
    food: all.length * (law === "levy" ? 1.25 : 1),
    target,
  };
}
function move(w, u, p, speed) {
  if (!p) return false;
  const origin = { x: u.x, z: u.z };
  let remaining = speed * step;
  while (remaining > 1e-7) {
    if (!u.wp) {
      if (dist(u, p) < 0.01) return true;
      u.wp = w.next(u, p);
      if (!u.wp) {
        u.stuck = (u.stuck || 0) + 1;
        return false;
      }
    }
    const d = dist(u, u.wp);
    if (d < 1e-6) {
      u.wp = null;
      continue;
    }
    const r = Math.min(1, remaining / d);
    if (
      remaining < speed * step &&
      !w.clearLine(origin, {
        x: u.x + (u.wp.x - u.x) * r,
        z: u.z + (u.wp.z - u.z) * r,
      })
    )
      return false;
    u.angle = Math.atan2(u.wp.x - u.x, u.wp.z - u.z);
    u.x += (u.wp.x - u.x) * r;
    u.z += (u.wp.z - u.z) * r;
    remaining = Math.max(0, remaining - d);
    if (r >= 1) u.wp = null;
  }
  return false;
}
function deposit(s, f, [i, n]) {
  f.stock[i] += n;
  f.delivered[i] += n;
  if (f.delivered.every((v) => v > 0)) award(s, f.id, "As quatro colheitas");
}
function work(w, s, f, u, hall) {
  if (u.shelterUntil > s.time) return;
  const b = s.sites[u.job],
    // Corrige o percurso adicional entre portões em lotes girados.
    factor =
      (u.treeSpot ? 1 : b?.haul || 1) *
      (u.bag && activeLaw(s, f) === "march" ? 1.15 : 1),
    speed = 3.65 * factor;
  if (u.bag || u.returning) {
    u.mode = u.bag ? "carry" : "walk";
    if (
      move(
        w,
        u,
        hall.gate,
        u.bag ? (has(s, f, "estabulo") ? 4.03 : 3.1) * factor : speed,
      )
    ) {
      if (u.bag) {
        deposit(s, f, u.bag);
        u.bag = null;
      }
      u.returning = false;
      if (u.job == null && !u.dest)
        u.dest = w.near({
          ...w.towns[f.id],
          x: w.towns[f.id].x + ((u.id % 7) - 3) * 1.4,
          z: w.towns[f.id].z + (u.id % 4) * 1.3,
        });
    }
    return;
  }
  if (!b) {
    if (u.dest) {
      u.mode = "walk";
      if (move(w, u, u.dest, speed)) u.dest = null;
    }
    return;
  }
  if (!b.started && !tasks.includes(b.type)) {
    assign(s, [u], null);
    return;
  }
  u.mode = "walk";
  if (!move(w, u, u.treeSpot || b.slots[u.slot] || b.gate, speed)) return;
  u.angle = Math.atan2(
    (u.treeSpot?.treeX ?? b.x) - u.x,
    (u.treeSpot?.treeZ ?? b.z) - u.z,
  );
  if (b.started) {
    u.mode = "build";
    b.progress +=
      (step *
        (activeLaw(s, f) === "guild"
          ? 1.4
          : activeLaw(s, f) === "eyes"
            ? 0.8
            : 1)) /
      (b.type === "casa" ? 14 : b.type === "quartel" ? 20 : 26);
    if (b.progress >= 1) {
      b.progress = 1;
      b.ready = true;
      b.started = false;
      note(s, f.id, "Obra concluída • " + title[b.type], b);
      assign(
        s,
        s.units.filter((a) => a.job === b.id),
        b.type === "lavoura" ? b : null,
      );
    }
  } else {
    u.mode = b.type;
    u.work += step;
    if (u.work >= 6) {
      let i = tasks.indexOf(b.type);
      u.bag = [i, yieldAmount(s, f, i, [20, foodLoad, 16, 14][i])];
      u.work = 0;
    }
  }
}
export function planAI(w, s, f) {
  const list = owned(s, f),
    army = list.filter((u) => u.kind !== "w" && u.tower == null),
    p = f.plan;
  let ws = workers(s, f);
  const own = s.sites.filter((b) => b.team === f.id);
  const ready = (k) => has(s, f, k);
  const planBuild = (k) => {
    if (f.id !== s.player || s.layout == null) return build(s, f, k);
    if (!affordable(f, k) || !available(s, f, k)) return false;
    const spot = suggest(w, s, f, k);
    return spot && place(w, s, f, k, spot);
  };
  f.tax = f.stock[1] < 80 ? 10 : p === 0 ? 20 : 23;
  const threat = homeThreat(w, s, f);
  const pending =
    f.heroMode && f.escortRequested && !threat
      ? outstanding(f, [...guards(s, f), ...candidates(w, s, f)])
      : [];
  // 1.19: o acampamento é obra dos soldados do destacamento, não dos civis.
  const start = own.find((b) => b.started && b.type !== "acampamento");
  if (start && !ws.some((u) => u.job === start.id)) {
    const worker = ws.find((u) => freeBuilder(s, u));
    if (worker) assign(s, [worker], start);
  }
  if (!start) {
    const priorities =
      p === 0
        ? ["estabulo", "quartel", "ferreiro", "torre"]
        : p === 1
          ? ["quartel", "torre", "estabulo", "ferreiro"]
          : ["quartel", "ferreiro", "estabulo", "torre"];
    if (list.length >= capacity(s, f) - 1) planBuild("casa");
    else {
      let k =
        threat && !ready("quartel")
          ? "quartel"
          : !ready("lavoura")
            ? "lavoura"
            : pending.map(school).find((k) => !ready(k)) ||
              priorities.find((k) => !ready(k));
      if (k) planBuild(k);
    }
  }
  // 2.0 • Na Guerra Imperial o rei mantém um exército de campanha maior.
  const desired = s.war && !f.imperial ? GUERRA.exercitoRei : p === 0 && s.time < 360 ? 5 : p === 2 ? 17 : 13;
  if (
    (pending.length
      ? pending.some((k) => ready(school(k)))
      : ready("quartel")) &&
    (pending.length ||
      army.length < desired + (f.escortRequested ? f.squad.length : 0)) &&
    ws.length > reserve(w, s, f, opening[s.difficulty]) &&
    f.stock[1] > 30
  ) {
    const i = (army.length + f.order) % 6;
    const k = ["sp", "ar", "sw", "ar", "sp", "sw"][i];
    const arrival = pending.length
      ? recruit(
          s,
          f,
          pending.find((k) => !recruitmentError(s, f, k)) ||
            pending.find((k) => ready(school(k))),
        )
      : (threat && (recruit(s, f, "sp") || recruit(s, f, "ar"))) ||
        (ready("estabulo") &&
          i % 2 === 1 &&
          recruit(s, f, ["lc", "ha", "hc"][(i - 1) / 2])) ||
        recruit(s, f, k);
    if (arrival) {
      army.push(arrival);
      ws = workers(s, f);
    }
  }
  const weights = [
      f.stock[0] < 110 ? 4 : 1,
      f.stock[1] < 95 ? 6 : f.stock[1] < 180 ? 3 : 1,
      f.stock[2] < 130 ? 3 : p === 0 ? 1 : 2,
      f.stock[3] < 45 ? 2 : 1,
    ],
    counts = [0, 0, 0, 0];
  for (const u of ws) {
    const i = tasks.indexOf(s.sites[u.job]?.type);
    if (i >= 0) counts[i]++;
  }
  for (const u of ws) {
    if (u.train || u.bag || s.sites[u.job]?.started) continue;
    const i = tasks.indexOf(s.sites[u.job]?.type);
    if (
      i >= 0 &&
      !(
        counts[i] > 1 &&
        u.mode === "walk" &&
        dist(u, site(s, f, "salao").gate) < 4
      )
    )
      continue;
    if (i >= 0) counts[i]--;
    const j = weights
      .map((n, j) => (ready(tasks[j]) ? n / (counts[j] + 0.5) : 0))
      .reduce((a, b, j, arr) => (b > arr[a] ? j : a), 0);
    counts[j]++;
    if (i !== j) assign(s, [u], site(s, f, tasks[j]));
  }
  if (f.civilOnly) return;
  // 1.19: o destacamento e os guardas do acampamento ficam fora dos planos do exército.
  for (let i = army.length - 1; i >= 0; i--) if (army[i].camp != null) army.splice(i, 1);
  // O herói rival segue a própria IA (rivalHero.js), fora do exército.
  if (!f.heroMode && heroRules(f))
    for (let i = army.length - 1; i >= 0; i--)
      if (army[i].kind === "hero") army.splice(i, 1);
  if (f.heroMode) {
    for (let i = army.length - 1; i >= 0; i--)
      if (
        army[i].kind === "hero" ||
        army[i].escort ||
        army[i].relief ||
        army[i].march != null
      )
        army.splice(i, 1);
    if (!army.length) return;
  } else if (!heroRules(f) && army.some((u) => u.kind === "hero")) shopAI(s, f);
  const enemies = s.teams.filter((e) => e !== f && !e.dead);
  if (!enemies.length) return;
  // Os rivais só usam placares públicos e observações com posição e prazo.
  const lights = sources(s, f.id);
  const power = (e) => {
    const hall = site(s, e, "salao");
    if (inSight(lights, hall)) return 1000 + Math.max(0, hallHP - hall.hp);
    return e.id === (f.id + 1 + pick(s.seed, 88, 2)) % 3 ? 1 : 0;
  };
  const enemy = enemies.sort(
    (a, b) =>
      power(b) - power(a) ||
      ((a.id + f.priority) % 3) - ((b.id + f.priority) % 3),
  )[0];
  const scout = army.find(
    (u) => !u.ambush && isScout(u) && dist(u, w.towns[f.id]) > 74,
  );
  if (scout && f.stock[0] > 55)
    deploy(s, f, scout, wardSite(scout, s) || scout);
  const duel = enemies.length === 1;
  // No Modo Herói, as saídas do rei são planejadas em march.js.
  const march =
    !f.heroMode &&
    (s.time >= 480 || (p === 2 && s.time >= 325) || duel || f.heart > s.time);
  const target =
    threat ||
    (march ? f.known?.[enemy.id] || w.towns[enemy.id] : w.towns[f.id]);
  const ambushers = army.filter((u) => u.ambush);
  const emergency = threat || s.time >= warTime || f.heart > s.time;
  if (emergency) for (const u of ambushers) leaveBrush(u);
  if (army.length >= (threat || s.time >= warTime ? 1 : p === 0 ? 2 : 3)) {
    let patrol = army.filter((u) => !u.ambush && !(u.evading > s.time));
    if (!threat && s.time < warTime && !(f.heart > s.time)) {
      const dragon = s.events[6];
      const call =
        !f.heroMode &&
        dragon.owner < 0 &&
        announced(s, dragon) &&
        s.time < dragon.spawn + 150;
      const closest = nearbyExpedition(w, s, f);
      const objective = call ? dragon : closest;
      if (
        objective &&
        army.length >= (call ? 3 : p === 2 ? 6 : 3) &&
        (call ||
          p === 0 ||
          (dist(objective, w.towns[f.id]) < 210 &&
            s.time < opening[s.difficulty] + 180))
      ) {
        const ranked = [...patrol].sort(
          (a, b) => dist(a, objective) - dist(b, objective),
        );
        const count = call ? Math.min(6, army.length) : 3;
        dispatch(w, s, ranked.slice(0, count), objective);
        patrol = ranked.slice(count);
      }
    }
    // Um destacamento intercepta reforços pelo acesso do rival. A IA
    // escolhe a estrada pelo placar público, sem consultar inimigos ocultos.
    if (
      !emergency &&
      !ambushers.length &&
      p !== 0 &&
      patrol.length >= 6 &&
      s.events[6].owner >= 0 &&
      s.time >= (f.nextAmbush || 0) &&
      Object.values(f.intel || {}).some(
        (pos) =>
          pos.team === enemy.id && pos.until > s.time && dist(pos, center) < 30,
      )
    ) {
      const outer = fieldsFor(s).find(
        (b) => Math.floor((b.id - 15) / 3) === enemy.id,
      );
      const b =
        outer &&
        pick(s.seed, 120 + f.id + (f.ambushOrders || 0) * 3, 2) &&
        patrol.some((u) => u.kind !== "hero" && dist(u, outer) < 75)
          ? outer
          : brush[enemy.id];
      const squad = patrol
        .filter(
          (u) =>
            u.kind !== "hero" &&
            dist(u, b) < 75 &&
            !(s.time - u.hit < 4 || s.time - u.hurt < 4),
        )
        .sort((a, c) => dist(a, b) - dist(c, b))
        .slice(0, 2);
      if (setAmbush(w, s, f, squad, b, command, true)) {
        f.ambushOrders = (f.ambushOrders || 0) + 1;
        f.nextAmbush = s.time + 100;
        patrol = patrol.filter((u) => !u.ambush);
      }
    }
    const hall = site(s, enemy, "salao");
    if (
      march &&
      !threat &&
      patrol.length >= (s.time >= warTime ? 1 : 3) &&
      inSight(lights, hall)
    )
      siege(w, s, patrol, hall);
    else command(w, patrol, target);
  }
}
// A ordem manual só usa alvos que o reino consegue ver. O comando
// não causa dano imediato. A escolha e o tempo do golpe continuam em fight.
export function signalTarget(s, f, list) {
  if (s.winner != null || f.dead) return;
  const waiting = list.filter(
    (u) => u.team === f.id && u.hp > 0 && u.ambush?.manual && u.ambush.ready,
  );
  if (!waiting.length) return;
  const lights = sources(s, f.id);
  return s.units.find(
    (e) =>
      e.hp > 0 &&
      e.team !== f.id &&
      e.kind !== "w" &&
      waiting.some((u) => dist(e, u) < 21) &&
      inSight(lights, e),
  );
}
export function signal(s, f, list) {
  const target = signalTarget(s, f, list);
  if (!target) return false;
  const lead = list.find(
    (u) =>
      u.team === f.id &&
      u.ambush?.manual &&
      u.ambush.ready &&
      dist(u, target) < 21,
  );
  const b = brush[lead.ambush.id];
  for (const u of s.units)
    if (
      u.team === f.id &&
      u.ambush?.id === b.id &&
      u.ambush.ready &&
      u.ambush.manual
    )
      intercept(s, u, target);
  f.intercepts = (f.intercepts || 0) + 1;
  note(s, f.id, "Sinal dado • tropas em combate", b);
  return true;
}

// Área anunciada de Varkor: o sopro ou, no segundo despertar, as asas.
export function varkorWarning(s) {
  const g = s.events[6]?.guard;
  if (!(g?.hp > 0)) return null;
  return g.cast || (g.wing && { x: g.x, z: g.z, r: g.wing.r, at: g.wing.at, wing: true });
}
export function evade(w, s, list) {
  const fire = varkorWarning(s);
  if (!fire) return 0;
  let n = 0;
  for (const u of list)
    if (u.hp > 0 && u.kind !== "w" && dist(u, fire) <= fire.r) {
      const theta =
        dist(u, fire) > 0.05
          ? Math.atan2(u.z - fire.z, u.x - fire.x)
          : Math.atan2(u.z - s.events[6].z, u.x - s.events[6].x);
      for (const a of [0, 0.8, -0.8, 1.6, -1.6, 3.14]) {
        const p = {
          x: fire.x + (fire.r + 1) * Math.cos(theta + a),
          z: fire.z + (fire.r + 1) * Math.sin(theta + a),
        };
        if (!w.clearLine(u, p) || !w.free(p.x, p.z)) continue;
        leaveBrush(u);
        u.dest = p;
        u.withdraw = true;
        delete u.mark;
        u.evading = fire.at;
        u.wp = null;
        u.focus = null;
        n++;
        break;
      }
    }
  return n;
}
function fight(w, s, f, u, enemies, civilians, dt = step, now = s.time) {
  const direct = isPilot(f, u),
    ruled = u.kind === "hero" && heroRules(f);
  u.cd = Math.max(0, u.cd - dt);
  if (u.cd < 1e-8) u.cd = 0;
  if (u.stun > now || (direct ? u.casting > now : u.casting >= now)) {
    u.mode = "idle";
    return;
  }
  const speed = (pace(s, u) * dt) / step;
  let focus = s.sites[u.focus];
  const trip = s.events[u.expedition];
  if (trip && !openSite(trip)) {
    u.expedition = null;
    u.dest = null;
    u.withdraw = false;
  } else if (trip && trip.guard?.hp <= 0 && dist(u, trip) >= 8)
    u.dest = w.near(trip);

  if (focus && !destructible(focus) && (direct || dist(u, focus) < 32)) {
    focus = null;
    u.focus = null;
    u.dest = null;
  }

  if (
    (direct
      ? now < (u.contact ?? u.hit + 0.5)
      : s.time - u.hit < (u.kind === "ar" || u.kind === "ha" ? 0.75 : 0.5)) &&
    !u.withdraw
  ) {
    u.mode = "attack";
    return;
  }
  if (u.ambush && !u.dest) return;
  // Escolta escondida com o herói: só reage se for atingida.
  if (u.quiet && !u.dest && !(s.time - u.hurt < 3)) {
    u.mode = "idle";
    return;
  }
  if (u.evading > s.time && !u.dest) return;
  if (u.withdraw && u.dest) {
    u.mode = "walk";
    if (move(w, u, u.dest, speed)) {
      u.dest = null;
      u.withdraw = false;
    }
    return;
  }
  // No modo direto, o herói só inicia combate por ordem do jogador.

  if (!direct || u.mark != null || focus || trip) {
    let t = null,
      near = 21;
    for (const e of enemies) {
      // Uma ordem de marcha não vira uma caçada só por passar perto da toca.
      if(e.tier && u.dest && !trip && e.prey!==u.id) continue;
      if (e.hp <= 0 || Math.abs(e.x - u.x) > near || Math.abs(e.z - u.z) > near)
        continue;
      if (e.pirate && e.leaving && dist(e, e.end) > 28) continue;
      const d = dist(e, u);
      if (d < near && (d > 4 || w.clearLine(u, e))) {
        t = e;
        near = d;
      }
    }
    // Só priorize o rival que ativou a ordem enquanto ele continuar visível.
    if (u.intercept) {
      const target = enemies.find(
        (e) => e.id === u.intercept.id && e.hp > 0 && (e.team >= 0 || e.pirate),
      );
      if (target && s.time < u.intercept.until && dist(u, target) < 21) {
        t = target;
        near = dist(u, t);
      } else delete u.intercept;
    }
    if (trip?.guard?.hp > 0 && dist(u, trip.guard) < 30 && enemies.includes(trip.guard)) {
      t = trip.guard;
      near = dist(u, t);
    }
    if (focus && dist(u, focus) >= 32 && u.dest) {
      u.mode = "walk";
      move(w, u, u.dest, speed);
      return;
    }
    if (destructible(focus)) {
      t = focus;
      near = edge(t, u);
    }
    // Ordens de cerco e as ameaças militares têm precedência no automático.
    if (!t && !u.ambush && !trip) {
      let closest = 12;
      for (const c of civilians) {
        if (c.hp <= 0) continue;
        const d = dist(u, c);
        if (d < closest) {
          t = c;
          near = closest = d;
        }
      }
    }
    if (u.mark != null) {
      const marked =
        enemies.find((e) => e.id === u.mark && e.hp > 0) ||
        civilians.find((e) => e.id === u.mark && e.hp > 0);
      if (marked) {
        t = marked;
        near = dist(u, t);
      } else {
        delete u.mark;
        u.chase = u.wp = u.dest = null;
        if (direct) return;
      }
    }
    if (!t)
      for (const b of s.sites)
        if (
          b.team !== u.team &&
          b.hp > 0 &&
          (b.type === "salao" || (b.type === "torre" && (b.ready || b.started)))
        ) {
          const d = edge(b, u);
          if (d < near) {
            t = b;
            near = d;
          }
        }
    if (t) {
      const elara = ruled && u.team === 2 && !u.blade;
      const reach = elara
        ? bowReach(f)
        : t.type
          ? Math.max(3.25, stats[u.kind][2])
          : Math.max(t.kind === "dragon" ? 5.6 : 0, stats[u.kind][2]);
      const ranged = elara || u.kind === "ar" || u.kind === "ha";
      const open = (t.kind !== "w" && !t.tier) || ranged || w.clearLine(u, t);
      if (near <= reach && open) {
        u.angle = Math.atan2(t.x - u.x, t.z - u.z);
        u.mode = "attack";
        // 2.1 • Combate de Lâmina: o herói do jogador corta em cadeia rápida.
        const blade = direct && ruled && !ranged;
        if (!u.cd) {
          u.cd = ruled ? 1.25 : 1.5;
          if (blade) {
            u.combo = now - u.hit < LAMINA.cadencia[(u.combo || 1) - 1] + LAMINA.janela ? ((u.combo || 0) % 3) + 1 : 1;
            u.cd = LAMINA.cadencia[u.combo - 1];
          } else if (ruled) u.combo = now - u.hit < 2.1 ? ((u.combo || 0) % 3) + 1 : 1;
          u.swing = (u.swing || 0) + 1;
          u.hit = now;
          // O contato coincide com o passo que resolve o dano, entre 250 e 500 ms.
          // A lâmina acerta no primeiro passo da simulação depois da preparação
          // mínima: animação e dano no mesmo instante.
          if (blade) u.contact = s.time + step * Math.ceil((now + LAMINA.contato[u.combo - 1] - s.time) / step - 1e-9);
          else if (direct) u.contact = s.time + 0.5;
          else delete u.contact;
          expose(s, u);
          let d =
            (elara ? 24 : stats[u.kind][1]) * (has(s, f, "ferreiro") ? 1.2 : 1);
          const counter = direct && u.counterUntil > now;
          if (blade) d *= LAMINA.dano[u.combo - 1];
          if (counter) {
            d *= 1.4;
            delete u.counterUntil;
          }
          if (ruled && u.combo === 3 && u.team !== 2) d *= 1.25;
          if (t.type && ranged) d *= 0.33;
          if (u.kind === "sp" && mounted(t.kind)) d *= 1.5;
          if (t.type) d *= siegeFactor(s, f);
          else if (f.heart > s.time) d *= 1.35;
          if (u.kind === "hero" && !ruled) d *= 1 + 0.08 * (u.rank || 0);
          if (u.power > s.time) d *= 1.45;
          if (u.weaken > s.time) d *= 0.5;
          if (
            (u.kind === "ar" && t.kind === "sp") ||
            (u.kind === "sw" && t.kind === "sp") ||
            (u.kind === "sp" && t.kind === "ar")
          )
            d *= 1.25;

          d *= bonus(s, u, t, true);
          // 2.0 • Fera derrotada: herói e escolta batem mais forte por um tempo.
          if (u.kind === "hero" || u.escort) d *= 1 + warBonus(s, u);
          const travel = ranged
            ? Math.max(0.25, Math.ceil(near / 7) * 0.25)
            : 0;
          s.strikes.push({
            at: blade ? u.contact : s.time + (ranged && !elara ? 0.75 : 0.5) + travel,
            blade: blade ? (u.slashCut = counter ? 4 : u.combo) : 0,
            finisher:
              counter ||
              (ruled && (u.team === 2 ? u.swing % 3 === 0 : u.combo === 3)),
            travel,
            mounted: mounted(u.kind),
            from: u.id,
            team: f.id,
            target: t.id,
            hall: !!t.type,
            x: u.x,
            z: u.z,
            tx: t.x,
            tz: t.z,
            d,
            // Especializações de Elara: flecha venenosa e carga da espada.
            venom: elara && specIs(f, 2, 1),
            sword: ruled && u.team === 2 && !!u.blade && specIs(f, 2, 2),
          });
        }
        return;
      }
      if (t.type) {
        u.mode = "walk";
        move(w, u, t === focus ? u.dest || t.gate : t.gate, speed);
        return;
      }
      const goal = w.near(t);
      u.mode = "walk";
      if (goal) {
        // Alvos móveis só geram um novo caminho quando há uma barreira.
        // 2.1 • Arranque: perto do alvo, o herói do jogador fecha a distância num ímpeto.
        const lunge = direct && ruled && !ranged && !u.cd && near < LAMINA.arranqueAte ? LAMINA.arranque : 1;
        let d = dist(u, goal),
          stride = Math.min(speed * step * lunge, Math.max(0, d - 1.8)),
          q = {
            x: u.x + ((goal.x - u.x) * stride) / (d || 1),
            y: 0,
            z: u.z + ((goal.z - u.z) * stride) / (d || 1),
          };
        if (open && !u.wp && stride > 0 && w.clearLine(u, q)) {
          u.angle = Math.atan2(q.x - u.x, q.z - u.z);
          u.x = q.x;
          u.z = q.z;
        } else {
          if (!u.chase || dist(u.chase, goal) > 3 || dist(u, u.chase) < 1)
            u.chase = goal;
          move(w, u, u.chase, speed);
        }
      }
      return;
    }
  }
  if (u.dest) {
    u.mode = "walk";
    if (move(w, u, u.dest, speed)) u.dest = null;
  }
}
function victory(s, f, why) {
  s.winner = f.id;
  s.reason = why;
  award(s, f.id, why);
}
// Um resultado terminal sem atribuir a vitória a um dos dois rivais.
// -1 continua reservado para empate entre Salões.
export const HERO_DEFEAT = -2;
function loseHero(s, f) {
  f.heroFallen = true;
  f.fellAt = s.time;
  delete f.recall;
  if (s.tide?.team === f.id) delete s.tide;
  f.escortRequested = false;
  f.squad = [];
  delete f.escortOrder;
  for (const soldier of owned(s, f)) {
    if (!soldier.escort) continue;
    delete soldier.escort;
    delete soldier.quiet;
    leaveBrush(soldier);
    halt(soldier);
  }
  if (f.dead) return; // Uma queda do Salão já eliminou o reino.
  if (f.id === s.player) {
    f.dead = true;
    s.winner = HERO_DEFEAT;
    s.reason = "Queda do herói";
  } else {
    note(s, -1, heroes[f.id] + " caiu · " + names[f.id] + " segue sem herói");
  }
}

export function migrate(w, s) {
  w.sync(s);
  if (!terrainByMatch.has(s)) terrainByMatch.set(s, w);
  const player = s.teams[s.player];
  if (!s.singleLife) {
    // Um treino de herói antigo não pode converter outro civil em soberano.
    for (const u of s.units) if (u.train === "hero") delete u.train;
    for (const f of s.teams) {
      delete f.revive;
      delete f.reviveTotal;
      delete f.reEscort;
      delete f.lastSquad;
      if (s.winner == null && !f.dead && !s.units.some(u => u.team === f.id && u.kind === "hero"))
        loseHero(s, f);
    }
    s.singleLife = true;
  }
  if (!s.elementVersion) {
    s.elementVersion = 1;
    if (s.magic) s.magic = s.magic.filter((m) => !m.sealMode || m.elemental);
  }
  // Versão 2: Salto, Manto e Flecha venenosa deram lugar a Dragão d'água,
  // Mão do deserto e Investida relâmpago. Efeitos antigos em voo são descartados.
  if (s.elementVersion < 2) {
    s.elementVersion = 2;
    if (s.magic)
      s.magic = s.magic.filter(
        (m) => !m.sealMode || !["salto", "manto", "veneno"].includes(m.key),
      );
    for (const u of s.units) delete u.flash;
  }
  // Partidas do Modo Herói salvas antes da IA dos rivais: mesmas regras.
  if (player.heroMode)
    for (const t of s.teams)
      if (t !== player && t.sealed == null) t.sealed = true;
  for (const t of s.teams)
    if (heroRules(t) && !t.sealVersion) initHero(t, champion(s, t));
  // 1.17: mochila antiga de seis itens → seis espaços de equipamento.
  for (const t of s.teams) if (Array.isArray(t.pack)) migrateGear(t);
  // Talentos antigos do nível 7 viram uma escolha livre entre três especializações.
  for (const t of s.teams) migrateSpec(t);
  if (!s.mobilization) {
    // Partidas anteriores já pagaram pelos civis em treino.
    for (const u of [...s.units]) {
      if (u.kind === "hero")
        u.hp = Math.min(heroHealth, (u.hp * heroHealth) / 290);
      if (u.train && u.hp > 0) {
        const f = s.teams[u.team];
        const p = musterPoint(s, f, u.train, u) || { x: u.x, z: u.z };
        mobilize(s, f, u.train, u, p);
      }
    }
    s.mobilization = 1;
  }
  s.fieldIds ??= [0, 1, 2, 3, 4, 5, 6, 7, 8];
  // Ordens de uma versão anterior podem apontar para um tronco novo.
  if (!s.groveLayout) {
    for (const u of s.units) {
      if (!w.free(u.x, u.z)) Object.assign(u, w.near(u));
      if (u.dest && !w.free(u.dest.x, u.dest.z)) u.dest = w.near(u.dest);
      u.wp = u.chase = null;
    }
    s.groveLayout = 1;
  }
  // Ao carregar um mapa anterior, vá até a nova margem seguindo a rota normal.
  if (s.groveLayout === 1) {
    for (const u of s.units) {
      const a = u.ambush;
      if (!a || !brush[a.id]) continue;
      const goal = ambushSlot(brush[a.id], a.slot);
      command(w, [u], goal);
      u.ambush = {
        id: a.id,
        slot: a.slot,
        auto: a.auto,
        manual: a.manual,
        ordered: s.time,
      };
      u.withdraw = true;
    }
    s.groveLayout = 2;
  }
  s.events ??= expedition(w, s.seed, s.difficulty);
  s.events[6] ??= nest(w, s.seed, opening[s.difficulty]);
  // Saves com relíquias (7 locais): zonas e tocas novas, Varkor preservado.
  if (s.events.length < encounters.length) {
    const fresh = expedition(w, s.seed, s.difficulty);
    fresh[6] = s.events[6];
    s.events = fresh;
    for (const u of s.units) if (u.expedition != null && u.expedition !== 6) u.expedition = null;
    for (const f of s.teams) delete f.relics;
  }
  if(!s.faunaVersion){
    for(const e of s.events){
      if(e.index===6||!e.guard) continue;
      const g=e.guard,k=creatureType(e);
      if(g.kind!==k.modelo||g.max!==k.vida){
        if(g.hp>0)g.hp=k.vida*g.hp/(g.max||k.vida);
        g.max=k.vida;g.kind=k.modelo;g.tier=encounters[e.index][1];
        delete g.bite;delete g.prey;
      }
    }
    s.faunaVersion=1;
  }
  s.wards ??= [];
  // Saves anteriores à Fortaleza (sem s.fort e sem a marca noFort) ganham o
  // ajuste antigo; a Fortaleza Imperial foi retirada do jogo.
  if (!s.fort && !s.noFort) {
    for (const u of s.units) {
      if (!w.free(u.x, u.z)) Object.assign(u, w.near(u));
      if (u.dest && !w.free(u.dest.x, u.dest.z)) u.dest = w.near(u.dest);
      u.wp = u.chase = null;
    }
    for (const f of s.teams) delete f.pros;
    const e = s.events[6];
    if (e.owner >= 0)
      e.returnAt = Math.max(
        s.time + 35,
        (s.teams[e.owner].heart || s.time) + 330,
      );
  }
  delete s.fort;
  s.noFort = true;
  // Batedores e torres de observação também saíram do jogo.
  delete s.lookouts;
  s.units = s.units.filter((u) => !u.batedor);
  for (const f of s.teams) delete f.dom;
  seedGems(w,s);
  return s;
}
// A aldeia e os impactos mantêm o relógio de 250 ms. O controle local
// consome apenas a fração decorrida de cada quadro, inclusive antes do 1º tick.
function advancePilot(w, s, f, offset, elapsed, stick, origin) {
  const h = champion(s, f);
  if (!h || f.dead) return;
  const now = s.time + offset;
  let enemies = [],
    civilians = [];
  if (h.mark != null || h.expedition != null || h.focus != null) {
    const lights = sources(s, f.id);
    for (const u of s.units)
      if (u.team !== f.id && u.hp > 0 && u.tower == null && inSight(lights, u))
        (u.kind === "w" ? civilians : enemies).push(u);
    for (const u of pirates(s))
      if (u.hp > 0 && inSight(lights, u)) enemies.push(u);
    for (const e of s.events)
      if (e.guard?.hp > 0 && inSight(lights, e.guard)) enemies.push(e.guard);
  }
  const motion =
    h.casting > now &&
    s.magic?.find(
      (e) =>
        e.id === h.id &&
        (e.line || e.elemental) &&
        !e.done &&
        (e.release ?? e.at) === h.casting,
    );
  let left = elapsed;
  while (left > 1e-9) {
    const dt = Math.min(left, 1 / 60),
      clock = now + (elapsed - left);
    const x = h.x,
      z = h.z;
    h.mode = "idle";
    if (braced(h, clock)) {
      h.cd = Math.max(0, h.cd - dt);
    } else if (rollStep(w, h, clock + dt)) {
      h.cd = Math.max(0, h.cd - dt);
    } else if (motion && clock < h.casting) {
      travelSkill(w, s, h, motion, clock + dt);
      h.cd = Math.max(0, h.cd - dt);
    } else if (steer(w, s, h, stick, dt, clock, origin)) {
      h.cd = Math.max(0, h.cd - dt);
    } else fight(w, s, f, h, enemies, civilians, dt, clock);
    h.runSpeed = h.mode === "walk" ? Math.hypot(h.x - x, h.z - z) / dt : 0;
    if (h.mode === "walk" && h.runSpeed < 0.02) h.mode = "idle";
    left -= dt;
  }
}
// 2.1 • Combate de Lâmina: o que acontece quando um golpe corpo a corpo acerta.
// Cortes do herói do jogador empurram, desequilibram e contam na série; quem
// bate na guarda do herói recua, e quem é aparado fica desequilibrado.
function shove(w, u, from, meters) {
  if (!(meters > 0) || u.kind === "dragon" || u.tower != null) return 0;
  const d = dist(u, from) || 1,
    dx = (u.x - from.x) / d,
    dz = (u.z - from.z) / d;
  let moved = 0;
  for (let r = 0.25; r <= meters + 1e-9; r += 0.25) {
    const q = { x: u.x + dx * 0.25, z: u.z + dz * 0.25 };
    if (!w.free(q.x, q.z)) break;
    u.x = q.x;
    u.z = q.z;
    moved = r;
  }
  if (moved) {
    u.wp = null;
    u.shoved = { at: u.hurt ?? 0, m: moved };
  }
  return moved;
}
function bladeImpact(w, s, a, target) {
  const actor = s.units.find((u) => u.id === a.from);
  if (!actor || a.travel || a.magic) return;
  const now = s.time;
  // Só para a tela (faíscas, sangue, choque de lâminas); não altera regras.
  const mark = (kind, cut = 0) => {
    const list = (s.slashes ??= []);
    while (list.length && (list.length > 24 || now - list[0].at > 1.5)) list.shift();
    list.push({ at: now, kind, cut, team: kind === "hit" ? a.team : target.team, x: target.x, z: target.z, ax: actor.x, az: actor.z, hero: target.kind === "hero" });
  };
  if (a.blade) {
    mark("hit", a.blade);
    const f = s.teams[a.team],
      hero = target.kind === "hero",
      cut = Math.min(3, a.blade);
    // Série de acertos (o contador zera depois de um tempo sem acertar).
    const c = (f.chain ??= { n: 0, at: -99, best: 0 });
    c.n = now - c.at <= LAMINA.serie.janela ? c.n + 1 : 1;
    c.at = now;
    c.best = Math.max(c.best, c.n);
    if (target.hp > 0) {
      shove(w, target, actor, LAMINA.recuo[cut - 1] * (hero ? LAMINA.recuoHeroi : 1) * (a.blade === 4 ? 1.3 : 1));
      if (cut === 3 || a.blade === 4) {
        target.stun = Math.max(target.stun || 0, now + (hero ? LAMINA.atordoaHeroi : LAMINA.atordoa));
        target.staggered = now;
      }
    }
    return;
  }
  // Atacante corpo a corpo contra o herói do jogador de guarda erguida.
  if (target.kind !== "hero" || !isPilot(s.teams[target.team], target) || actor.kind === "dragon") return;
  if (target.parried === now) {
    actor.stun = Math.max(actor.stun || 0, now + LAMINA.aparar.atordoa);
    actor.staggered = now;
    shove(w, actor, target, LAMINA.aparar.empurra);
    target.parryClash = now;
    mark("parry");
  } else if (target.block && braced(target, now)) {
    shove(w, actor, target, LAMINA.aparar.escudo);
    mark("block");
  }
}
export function advanceFrame(w, s, acc, elapsed, stick = null) {
  if (!(elapsed > 0 && Number.isFinite(elapsed))) return acc;
  let origin;
  while (elapsed > 1e-9 && s.winner == null && !s.teams[s.player].dead) {
    const dt = Math.min(elapsed, step - acc);
    const f = s.teams[s.player];
    if (f.heroMode) {
      if (stick && !origin) {
        const h = champion(s, f);
        if (h) origin = { x: h.x, z: h.z };
      }
      advancePilot(w, s, f, acc, dt, stick, origin);
    }
    acc += dt;
    elapsed -= dt;
    if (acc >= step - 1e-9) {
      worldTick(w, s);
      acc = 0;
    }
  }
  return acc;
}
export function tick(w, s, stick = null) {
  if (s.winner != null) return;
  const f = s.teams[s.player];
  if (f.heroMode) advancePilot(w, s, f, 0, step, stick);
  worldTick(w, s);
}
// A cura vem depois de todos os impactos, inclusive torres, veneno e feras.
function recoverHeroes(s) {
  for (const h of s.units) {
    if (h.kind !== "hero" || h.hp <= 0 || h.water) continue;
    const f = s.teams[h.team],
      cap = life(f);
    h.regenerating = false;
    if (f.dead || h.hp >= cap) {
      delete h.recoverySince;
      continue;
    }
    // Um salvamento antigo pode conter ferimentos sem data de combate.
    h.recoverySince ??= h.hurt ?? s.time - step;
    if (h.stun > s.time || h.casting > s.time) continue;
    const hall = site(s, f, "salao");
    const home = hall?.hp > 0 && dist(h, hall.gate || hall) < RETORNO.curaRaio;
    const last = Math.max(
      h.recoverySince,
      h.hurt ?? 0,
      h.hit ?? 0,
      h.motionAt ?? 0,
      h.combatAt ?? 0,
    );
    if (s.time - last <= (home ? RETORNO.seguro : REGENERACAO.espera)) continue;
    const rate = home
      ? RETORNO.cura
      : cap * REGENERACAO.taxa * (campRest(s, f, h) ? ACAMPAMENTO.curaHeroi : 1);
    h.hp = Math.min(cap, h.hp + rate * step);
    h.regenerating = h.hp < cap;
  }
}
function worldTick(w, s) {
  if (s.winner != null) return;
  migrate(w, s);
  if (s.winner != null) return;
  s.time += step;
  for (const u of s.units) {
    u.prevX = u.x;
    u.prevZ = u.z;
  }
  const dragon = s.events[6];
  if (dragon.owner >= 0 && s.time >= dragon.returnAt - 35) {
    const next = nest(w, s.seed, opening[s.difficulty], dragon);
    next.spawn = dragon.returnAt;
    s.events[6] = next;
  }
  if (s.chapter !== 2 && s.time === warTime - 60) note(s, -1, "Guerra Total em 1 minuto", center);
  if (s.chapter !== 2 && s.time >= warTime && (s.time - warTime) % 120 === 0) {
    note(
      s,
      -1,
      "Guerra Total • +" + escalation(s) * 35 + "% contra edifícios",
      center,
    );
    for (const f of s.teams)
      if (!f.dead) {
        f.stock[1] += 60;
        f.stock[2] += 50;
        const troops = owned(s, f);
        if (
          troops.filter((u) => u.kind !== "w").length < 5 &&
          troops.length < capacity(s, f)
        ) {
          const u = spawn(s, f, site(s, f, "salao").gate);
          Object.assign(u, { kind: "sw", hp: stats.sw[0] });
        }
      }
  }
  s.fallen = s.fallen.filter((u) => s.time - u.since < 2.5);
  // Os impactos que vencem no mesmo passo são resolvidos antes das próximas ordens.
  const due = s.strikes.filter((a) => a.at <= s.time);
  for (const a of due) {
    const target = a.hall
      ? s.sites[a.target]
      : a.target < 0
        ? pirateById(s, a.target) ?? s.events[-1 - a.target]?.guard
        : s.units.find((x) => x.id === a.target);
    if (!target || target.hp <= 0 || target.team === a.team) continue;
    const actor = s.units.find((u) => u.id === a.from);
    if (
      !a.travel &&
      (!actor ||
        (a.hall
          ? edge(target, actor) > Math.max(3.25, stats[actor.kind][2]) + 0.7
          : dist(actor, target) >
            Math.max(target.kind === "dragon" ? 5.6 : 0, stats[actor.kind][2]) +
              0.7))
    )
      continue;
    deal(target, a);
  }
  magicStep(w, s, deal);
  tideStep(w, s, move, deal);
  function deal(target, a) {
    if (target.roll?.until >= s.time || target.evadeUntil >= s.time) {
      target.avoided = s.time;
      return;
    }

    const attacker = s.units.find(u => u.id === a.from);
    if (attacker?.kind === "hero") attacker.combatAt = s.time;
    target.finisher = !!a.finisher;
    target.block = target.guard > s.time;
    if (a.hall && !(target.warn > s.time)) {
      target.warn = s.time + 12;
      note(s, target.team, title[target.type] + " sob ataque", target);
    }
    if (target.kind === "w") {
      const owner = s.teams[target.team];
      if (!(owner.workAlarm > s.time)) {
        owner.workAlarm = s.time + 12;
        note(s, target.team, "Trabalhadores sob ataque", target);
      }
    }
    target.hurt = s.time;
    if (target.kind === "dragon") a = { ...a, d: a.d * scales(s, target) };
    // Abrigado na torre: a muralha segura a maior parte do golpe.
    if (target.tower != null && !a.hall)
      a = { ...a, d: a.d * (1 - TORRES.protecao) };
    if (target.pirate) {
      target.hp -= a.d;
      target.damageAt = s.time;
      target.lastDamage = a.d;
      target.magicHit = !!a.magic;
      return;
    }
    militaryActivity(s, s.teams[a.team]);
    if (target.team >= 0) militaryActivity(s, s.teams[target.team]);
    if (a.target < 0) {
      if (target.tier) target.attacker = a.from;
      hitGuardian(s, target, a, note);
    }
    const impact = a.hall || a.target < 0 ? a.d : incoming(s, target, a.d);
    recordHit(s, a, target, impact);
    if (!a.hall && a.target >= 0) logHit(s, target, a, Math.min(target.hp, impact));
    target.hp -= impact;
    target.damageAt = s.time;
    target.lastDamage = impact;
    target.magicHit = !!a.magic;
    if (!a.hall && a.target >= 0) bladeImpact(w, s, a, target);
    if (target.hp > 0 && !a.hall && a.target >= 0) {
      if (a.venom) poison(s, target, { id: a.from, team: a.team });
      if (a.sword) {
        const actor = s.units.find((u) => u.id === a.from && u.hp > 0);
        if (actor) swordCharge(s, actor, target, deal);
      }
    }
    if (target.hp <= 0 && !a.hall && a.target >= 0) spreadPoison(s, target);
    if (target.hp <= 0 && target.kind === "hero" && !a.hall && a.target >= 0)
      heroDown(s, target, a, note);

    if (target.hp <= 0) {
      if (a.hall) {
        const team = s.teams[a.team],
          hero = champion(s, team);
        if (heroRules(team) && hero && dist(hero, target) < 34) {
          purse(team, target.type === "salao" ? 90 : 30, s, hero);
          gainXP(s, hero, target.type === "salao" ? 50 : 15, note);
        }
        team.razed = (team.razed || 0) + 1;
        collapse(s, target);
      } else if (a.target < 0) target.since = s.time;
      else if (target.kind === "w") {
        const owner = s.teams[target.team];
        owner.workersLost = (owner.workersLost || 0) + 1;
        target.bag = null;
      } else {
        const k = s.teams[a.team];
        k.kills++;
        if (target.kind === "hero") k.heroKills = (k.heroKills || 0) + 1;
        // Defesa: baixas inimigas a até 30 m do próprio Salão.
        const home = s.sites.find((b) => b.team === k.id && b.type === "salao");
        if (home && dist(target, home) < 30) k.defenseKills = (k.defenseKills || 0) + 1;
        battleXP(s, a.team, target, note, a.from);
      }
    }
  }
  s.strikes = s.strikes.filter(
    (a) =>
      a.at > s.time &&
      (a.at - a.travel <= s.time ||
        s.units.some((u) => u.id === a.from && u.hp > 0)),
  );
  for (const f of s.teams)
    if (!f.dead) {
      if (f.auto && !f.civilOnly) govern(s, f);
      else if (s.time >= 30 && (s.time - 30) % 120 === 0)
        note(s, f.id, "Conselho Real • Escolha um decreto");
    }
  watch(s, note);
  explore(w, s);
  updateAmbush(s, note, (id) => {
    const lights = sources(s, id);
    return (u) => inSight(lights, u);
  });
  // 2.0 • Valdória fica longe do mar: sem piratas. A guerra imperial avança.
  if (s.chapter !== 2) pirateStep(w, s, note, move, incoming);
  else warStep(w, s);
  const guardians = s.events.map((e) => e.guard).filter((g) => g?.hp > 0);
  for (let fi = 0; fi < 3; fi++) {
    const f = s.teams[(fi + s.seed + Math.floor(s.time * 4)) % 3];
    if (f.dead) continue;
    const hall = site(s, f, "salao");
    if (hall.hp <= 0) {
      f.dead = true;
      hall.ready = false;
      for (const u of owned(s, f)) u.hp = 0;
      note(s, -1, names[f.id] + " perdeu o Salão");
      continue;
    }
    if (f.freight?.length) {
      const speed =
        (has(s, f, "estabulo") ? 4.03 : 3.1) *
        (activeLaw(s, f) === "march" ? 1.15 : 1);
      f.freight = f.freight.filter((load) => {
        if (!move(w, load, hall.gate, speed)) return true;
        deposit(s, f, load.bag);
        return false;
      });
    }
    let list = owned(s, f);
    const lights = sources(s, f.id);
    if (s.time % 1 === 0 || s.time === 0.25) {
      recordIntel(s, f, lights);
      for (const hall of s.sites)
        if (
          hall.type === "salao" &&
          hall.team !== f.id &&
          inSight(lights, hall)
        )
          (f.known ??= {})[hall.team] = hall.gate;
    }
    if (
      f.auto &&
      !f.imperial &&
      (s.time === step ||
        s.time % (f.id === s.player ? 5 : [10, 5, 3][s.difficulty]) === 0)
    ) {
      planAI(w, s, f);
      list = owned(s, f);
    }
    // Rei: guarnece torres e ergue torres de campo (towers.js).
    if (f.auto && !f.civilOnly && !f.imperial && s.time % 5 === 0)
      kingTowers(
        w,
        s,
        f,
        list.filter((u) => u.kind !== "w" && u.kind !== "hero" && u.tower == null),
      );
    // Rei: guarnece, ergue e ataca acampamentos (camps.js).
    if (!f.civilOnly && !f.imperial && s.time % 5 === 0)
      kingCamps(
        w,
        s,
        f,
        list.filter((u) => u.kind !== "w" && u.kind !== "hero" && u.tower == null),
        note,
      );
    const fire = varkorWarning(s);
    if (f.auto && !f.civilOnly && fire && fire.at - s.time === (fire.wing ? 1 : 1.5))
      evade(w, s, f.heroMode ? list.filter((u) => u.kind !== "hero") : list);
    if (f.heroMode) {
      formation(w, s, f, list, note);
      if (f.auto && s.time % 1 === 0) {
        royalSupport(w, s, f, note);
        // 2.0 • Em Valdória as frentes do rei são planejadas em valdoria.js.
        if (s.chapter !== 2) royalMarch(w, s, f, note);
        kingAdvice(w, s, f, note);
        list = owned(s, f);
      }
    }
    const q = predict(s, f),
      a = f.stock;
    a[1] = Math.max(0, a[1] - (q.food * step) / 60);
    a[2] += (q.income * step) / 60;
    f.mood += ((q.target - f.mood) * step) / 22;
    // Com o Salão intacto, é possível se recuperar mesmo sem produção.
    if (f.imperial) {
      // O império não cresce por trabalhadores (saídas em valdoria.js).
    } else if (!list.some((u) => u.kind === "w" && !u.train)) {
      f.relief = (f.relief || 0) + step;
      if (f.relief >= 45 && list.length < q.cap) {
        spawn(s, f, hall.gate);
        f.relief = f.growth = 0;
        note(s, f.id, "Novo trabalhador", hall);
      }
    } else f.relief = 0;
    if (
      !f.imperial &&
      list.length < q.cap &&
      a[1] > 20 &&
      f.mood >= 40
    ) {
      f.growth += ((step * f.mood) / 80) * (s.war ? GUERRA.voluntarios : 1);
      if (f.growth >= 32) {
        a[1] -= 7;
        f.growth = 0;
        const u = spawn(s, f, hall.gate);
        command(w, [u], {
          x: w.towns[f.id].x + (u.id % 5) - 2,
          z: w.towns[f.id].z + (u.id % 3),
        });
      }
    }
    const enemies = [],
      civilians = [];
    for (const rival of s.units) {
      if (
        rival.team === f.id ||
        rival.hp <= 0 ||
        rival.tower != null ||
        !inSight(lights, rival)
      )
        continue;
      (rival.kind === "w" ? civilians : enemies).push(rival);
    }
    if (f.id === s.player) {
      for (const u of enemies) {
        const b = concealment(u, s.time, fieldsFor(s));
        if (!b) continue;
        const last = (f.spottedBrush ??= {});
        if (!(last[b.id] > s.time)) {
          note(s, f.id, "Tropas rivais no capim!", b);
          last[b.id] = s.time + 18;
        }
      }
    }
    if (
      f.id === s.player &&
      s.time >= (f.alarm || 0) &&
      enemies.some((u) => dist(u, w.towns[f.id]) < 58)
    ) {
      if (!royalNotice(s, f, note, "home", "Proteja a praça! A aldeia pede socorro.", w.towns[f.id]))
        note(s, f.id, "Tropas rivais perto da praça!", w.towns[f.id]);
      f.alarm = s.time + 35;
    }
    // Torres: obra em campo, tiro, abrigados e entrada (towers.js).
    for (const u of pirates(s))
      if (u.hp > 0 && inSight(lights, u)) enemies.push(u);
    towerStep(w, s, f, enemies, step, note);
    const threats = guardians.length
      ? enemies.concat(guardians.filter((g) => inSight(lights, g)))
      : enemies;

    for (const u of list) {
      if (u.hp <= 0 || u.tower != null) continue;
      if (!isPilot(f, u)) u.mode = "idle";
      if (u.kind === "w") work(w, s, f, u, hall);
      else {
        if (u.kind === "hero") {
          history(f).active += step;
          if (
            f.auto &&
            !heroRules(f) &&
            !f.civilOnly &&
            u.xp >= 50 &&
            f.path == null
          )
            specialize(s, f, f.plan === 2 ? 1 : f.plan === 1 ? 0 : f.order % 2);
        }
        if (u.kind === "hero" && heroRules(f)) {
          if (!u.ambush && f.auto && !f.civilOnly && !f.heroMode) {
            rivalHero(w, s, f, u, threats);
            if (u.roll) {
              rollStep(w, u, s.time + step);
              u.mode = "walk";
              continue;
            }
          }
        } else if (
          !u.ambush &&
          f.auto &&
          !f.civilOnly &&
          !f.heroMode &&
          u.kind === "hero" &&
          s.time % 1 === 0
        )
          heroAI(w, s, u, threats);
        if (u.kind === "hero" && !heroRules(f) && f.auto && !f.civilOnly &&
            !u.ambush && !threats.some(t=>dist(t,u)<21) && s.time%1===0) {
          const goal = gemGoal(s,f,u,lights);
          if (goal && (!u.dest || dist(goal,u.dest)>1)) command(w,[u],goal);
        }
        if (!isPilot(f, u)) fight(w, s, f, u, threats, civilians);
        if (u.team === 1 && u.kind === "hero") {
          const inside = !!brushAt(u, fieldsFor(s));
          if (u.inGrass && !inside) u.sprint = s.time + 3;
          u.inGrass = inside;
        }
      }
    }
    // Acampamentos: obra, vigias, guardas (depois das ordens de combate,
    // para a obra manter o gesto de construção).
    campStep(w, s, f, enemies, step, note);
    for (const u of list)
      if (u.campWork && u.hp > 0 && u.tower == null && !u.dest && !u.wp && u.mode !== "attack") {
        const b = s.sites[u.camp];
        if (b && !b.ready && b.builders?.includes(u.id)) {
          u.mode = "build";
          u.angle = Math.atan2(b.x - u.x, b.z - u.z);
        }
      }
    if (f.mood >= 75 && q.total >= 18) award(s, f.id, "Aldeia próspera");
    if (f.kills >= 5) award(s, f.id, "Guarda da Coroa");
  }
  // Separa as formações que pararam no mesmo ponto, sem empurrá-las por paredes.
  const resting = s.units.filter(
    (u) =>
      u.hp > 0 &&
      u.tower == null &&
      !u.wp &&
      u.job == null &&
      !u.train &&
      (u.mode === "idle" || u.mode === "attack"),
  );
  for (let i = 0; i < resting.length; i++) {
    const u = resting[i];
    for (let j = 0; j < i; j++) {
      const other = resting[j];
      if (
        u.team !== other.team ||
        Math.abs(u.x - other.x) > 2.55 ||
        Math.abs(u.z - other.z) > 2.55
      )
        continue;
      const gap =
        (mounted(u.kind) ? 1.22 : 0.68) + (mounted(other.kind) ? 1.22 : 0.68);
      const d = dist(u, other);
      if (d >= gap) continue;
      const theta =
        d > 0.001 ? Math.atan2(u.z - other.z, u.x - other.x) : i * 2.4;
      const amount = Math.min(0.24, (gap - d) * 0.5);
      for (const who of [u, other]) {
        if (isPilot(s.teams[who.team], who)) continue;
        const dx = amount * (who === u ? 1 : -1);
        const q = {
          x: who.x + dx * Math.cos(theta),
          z: who.z + dx * Math.sin(theta),
        };
        if (
          w.clearLine(who, q) &&
          w.clearLine({ x: who.prevX ?? who.x, z: who.prevZ ?? who.z }, q)
        )
          Object.assign(who, q);
      }
    }
  }
  for (const f of s.teams)
    if (f.heroMode && f.escortRequested) spaceEscort(w,s,f,pace,step);
  clearNest(w, s);
  recallStep(w, s, note);
  gemStep(w, s, note);
  recoverHeroes(s);
  // 1.17: tropas se recuperam fora de combate (recovery.js), dos dois lados.
  recoverTroops(s, (u) => healthCap(s, u, stats[u.kind][0]), step);
  featsStep(s);
  for (const u of s.units)
    if (u.hp <= 0 && (u.kind !== "w" || u.damageAt === s.time))
      s.fallen.push({ ...u, since: s.time });
  for (const u of s.units)
    if (u.kind === "hero" && u.hp <= 0) {
      const f = s.teams[u.team];
      // Mortes fora de golpe (fogo de Varkor, torre, queda do Salão).
      if (!u.bountyPaid) heroDown(s, u, null, note);
      loseHero(s, f);
      history(f).losses++;
      moment(s, f, "Caiu em batalha");
    }
  s.units = s.units.filter((u) => u.hp > 0);
  if (s.winner === HERO_DEFEAT) return;
  const live = s.teams.filter((f) => !f.dead);
  if (!live.length) {
    s.winner = -1;
    s.reason = "Empate";
    return;
  }
  if (live.length === 1) {
    victory(s, live[0], "Conquista");
    // 1.20 • A ilha passa a ser nossa (bases militares, minas com nossos trabalhadores).
    if (live[0].id === s.player && s.chapter !== 2) occupy(w, s);
  }
}

// O arredondamento das coordenadas na grade de 1 m não deve fixar o primeiro confronto.
// Desempate estável por partida e reino, sem consultar ordens ou posições rivais.
// Objetivo da IA dos reinos: a zona rica livre mais próxima (as tocas só
// rendem ao herói, então a tropa do reino não perde tempo com elas).
export function nearbyExpedition(w, s, f) {
  const open = s.events.filter((e) => isZone(e) && openSite(e));
  if (!open.length) return null;
  const town = w.towns[f.id];
  const nearest = Math.min(...open.map((e) => dist(e, town)));
  const tied = open.filter((e) => dist(e, town) <= nearest + 2);
  return tied[pick(s.seed, 70 + f.id, tied.length)];
}
