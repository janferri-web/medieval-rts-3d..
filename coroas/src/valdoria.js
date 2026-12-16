// 2.0 • Capítulo 2: a Guerra Imperial (Etapas 7–9).
//
// O jogador controla só o herói. O rei conduz o nosso exército (economia em
// planAI; frentes de batalha aqui) e o império de Valdória reage:
//   • legiões saem pelos portões e disputam os pontos exteriores;
//   • a guarnição defende a cidade; torres da muralha atiram;
//   • quando o reino ganha terreno, o rei manda a coluna de cerco (catapultas
//     de videogame, só da IA) que bombardeia um portão até ele ruir;
//   • com o portão em ruínas a batalha entra na cidade; a queda do palácio
//     real (o Salão imperial) encerra o capítulo.
// Tudo é determinístico (tick de 0,25 s) e fica em s.war, gravado com a partida.
// Nada aqui duplica tropas: soldados só nascem das saídas imperiais, dos
// reforços do rei (com limite) e das regras já existentes.
import { GUERRA as G } from "./config/melhorias.js";
import { dist, edge, wallDistance } from "./world.js";
import { command, siege, note, owned, site, spawnUnit, stats } from "./game.js";
import { candidates, homeThreat } from "./pilot.js";
import { level, purse, life as lifeOf } from "./legacy.js";
import { gainXP, incoming } from "./heroes.js";
import { royalNotice } from "./relief.js";
import { recrew } from "./camps.js";

export const isWar = (s) => s?.chapter === 2 && !!s.war;
const empireOf = (s) => s.teams.find((f) => f.imperial);
const alive = (u) => u && u.hp > 0;
const soldier = (u) => u.kind !== "w" && u.tower == null && u.hp > 0;
const wallOf = (w) => w.map.muralha?.pontos;
// Dentro das muralhas (com folga da espessura).
export const insideCity = (w, p) => !!wallOf(w) && wallDistance(wallOf(w), p.x, p.z) < -3;

export const phaseName = (s) => G.fases[(s.war?.phase || 1) - 1];

// ── Preparação ──────────────────────────────────────────────────────────────
// A cidade se vê de longe: muralhas, estrada principal e planície já
// aparecem como exploradas na chegada (máscara de 320×320 células de 2 m).
function seedExplored(w, s) {
  const poly = wallOf(w);
  if (!poly) return;
  const bytes = new Uint8Array((320 * 320) / 8);
  for (let j = 0; j < 320; j++)
    for (let i = 0; i < 320; i++) {
      const x = (i - 160) * 2 + 1,
        z = (j - 160) * 2 + 1;
      const road = Math.abs(x) < 16 && z > -90 && z < 250,
        plain = ((x / 140) ** 2 + ((z - 62) / 110) ** 2) < 1;
      if (road || plain || wallDistance(poly, x, z) < 40) {
        const n = i + 320 * j;
        bytes[n >> 3] |= 1 << (n % 8);
      }
    }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 4096) bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
  s.explored = btoa(bin);
}
export function setupWar(w, s) {
  const e = empireOf(s),
    me = s.teams[s.player];
  seedExplored(w, s);
  // Cidade estabelecida: tudo pronto e reforçado.
  for (const b of s.sites)
    if (b.team === e.id) {
      b.ready = true;
      b.hp = G.vida[b.type] ?? b.hp;
      b.maxHp = b.hp;
    }
  const villages = w.map.povoados || [];
  const points = [
    { id: "planicie", nome: "Planície", x: 0, z: 30 },
    ...villages.map((v) => ({ id: v.id, nome: v.nome, x: v.x, z: v.z + 6, povoado: true })),
  ].map((p) => ({ ...p, ...(w.near(p) || p), owner: p.povoado ? e.id : -1, hold: 0, holder: -1 }));
  s.war = {
    phase: 1,
    phaseAt: 0,
    points,
    engines: [],
    shots: [],
    seq: 0,
    breached: [],
    legions: 0,
    nextLegion: G.chegada,
    nextGarrison: G.reforcoGuarnicao.intervalo,
    nextConvoy: G.reforcos.intervalo,
    nextEngine: 0,
    sortie: null,
    mission: null,
    offered: 0,
    done: [],
    kills: 0,
    buff: null,
    liberated: [],
  };
  // Guarnição imperial dentro da cidade, ao redor do palácio.
  const palace = site(s, e, "salao");
  for (let i = 0; i < G.guarnicao; i++) {
    const kind = ["sw", "sp", "ar", "sw", "hc", "ar", "sp", "sw", "ar", "sp"][i % 10];
    const p = w.near({ x: palace.gate.x + ((i % 8) - 3.5) * 3, z: palace.gate.z + 4 + Math.floor(i / 8) * 3 });
    const u = spawnUnit(s, e, p);
    Object.assign(u, { kind, hp: stats[kind][0], garrison: true, home: { x: p.x, z: p.z } });
  }
  // Guardas dos povoados exteriores.
  for (const pt of points.filter((p) => p.povoado))
    for (let i = 0; i < G.guardasPovoado; i++) {
      const kind = ["sp", "ar", "sw", "ar"][i % 4];
      const p = w.near({ x: pt.x + ((i % 2) * 2 - 1) * 3, z: pt.z + (i < 2 ? -3 : 3) });
      const u = spawnUnit(s, e, p);
      Object.assign(u, { kind, hp: stats[kind][0], post: pt.id, home: { x: p.x, z: p.z } });
    }
  // O grande exército do rei chega com o herói, em formação diante do acampamento.
  const camp = w.towns[me.id];
  G.exercito.forEach((kind, i) => {
    const p = w.near({ x: camp.x + ((i % 8) - 3.5) * 2.4, z: camp.z - 30 - Math.floor(i / 8) * 2.6 });
    const u = spawnUnit(s, me, p);
    Object.assign(u, { kind, hp: stats[kind][0], angle: Math.PI });
  });
  // Herói imperial (Marechal) diante do palácio.
  const h = owned(s, e).find((u) => u.kind === "hero");
  if (h) Object.assign(h, w.near({ x: palace.gate.x, z: palace.gate.z + 2 }), { garrison: true });
  // O herói do jogador chega com experiência intermediária (Etapa 10).
  const mine = owned(s, me).find((u) => u.kind === "hero");
  if (mine && (mine.xp || 0) < G.heroi.xpInicial) gainXP(s, mine, G.heroi.xpInicial - (mine.xp || 0), () => {});
  me.chapterLevel = level(me);
}

// Tributo da ilha conquistada: [madeira, alimento, ouro, ferro] por minuto.
export function setTribute(s, tributo) {
  if (!isWar(s) || !Array.isArray(tributo)) return;
  s.war.tribute = tributo.slice(0, 4).map((n) => Math.max(0, Math.min(60, +n || 0)));
}

// ── Passo da guerra (uma vez por tick) ──────────────────────────────────────
export function warStep(w, s) {
  if (!isWar(s) || s.winner != null) return;
  const war = s.war,
    e = empireOf(s),
    me = s.teams[s.player];
  if (!e || e.dead) return;
  const t = s.time;
  // Tributo por minuto (contínuo, só para o jogador).
  if (war.tribute)
    for (let i = 0; i < 4; i++) me.stock[i] += (war.tribute[i] * 0.25) / 60;
  war.shots = war.shots.filter((p) => t - p.at < 3);
  if (war.sortie && t - war.sortie.at > 8) war.sortie = null;
  breaches(w, s);
  engines(w, s, e, me);
  if (t % 1 !== 0) return;
  retreatWarning(w, s, e, me);
  points(s, e, me);
  phases(w, s, e, me);
  imperial(w, s, e, me);
  if (t % 2 === 0) allied(w, s, e, me);
  convoy(w, s, e, me);
  warCamps(w, s, me);
  missions(w, s, e, me);
}

// O rei avisa quando o herói está apanhando das torres da muralha.
function retreatWarning(w, s, e, me) {
  const h = owned(s, me).find((u) => u.kind === "hero" && u.hp > 0);
  if (!h || s.time - (h.hurt ?? -99) > 1 || s.war.recue > s.time) return;
  if (h.hp <= lifeOf(me) * G.ferido) {
    s.war.recue = s.time + 40;
    announce(s, "Recue e se cure!", h);
    return;
  }
  if (h.hp > lifeOf(me) * G.recue) return;
  const tower = s.sites.find((b) => b.team === e.id && b.hp > 0 && b.ready !== false && b.type === "torre" && b.shot?.at > s.time - 2 && dist(b, h) < 34);
  if (!tower) return;
  s.war.recue = s.time + 40;
  announce(s, "Recue! As torres te alcançam.", h);
}

function announce(s, msg, where) {
  const me = s.teams[s.player];
  if (!royalNotice(s, me, note, "guerra", msg, where)) note(s, s.player, msg, where);
}

// Portões caídos liberam a passagem (a grade de navegação é refeita).
function breaches(w, s) {
  for (const b of s.sites)
    if (b.type === "portao" && (b.hp <= 0 || b.destroyed != null) && !s.war.breached.includes(b.portao)) {
      b.hp = 0;
      b.ready = false;
      b.destroyed ??= s.time;
      s.war.breached.push(b.portao);
      s.layout = (s.layout ?? 0) + 1;
      w.sync(s);
      for (const u of s.units) u.wp = null;
      announce(s, "O portão " + b.portao + " caiu! Para dentro!", b);
    }
}

// ── Pontos de controle ──────────────────────────────────────────────────────
function points(s, e, me) {
  for (const p of s.war.points) {
    const near = s.units.filter((u) => soldier(u) && u.team >= 0 && dist(u, p) < G.pontos.raio);
    const teams = [...new Set(near.map((u) => u.team))];
    if (teams.length !== 1) {
      p.hold = Math.max(0, p.hold - 1);
      continue;
    }
    const team = teams[0];
    if (team === p.owner) {
      p.hold = 0;
      continue;
    }
    if (p.holder !== team) {
      p.holder = team;
      p.hold = 0;
    }
    p.hold += 1;
    if (p.hold >= G.pontos.posse) {
      p.owner = team;
      p.hold = 0;
      p.takenAt = s.time;
      if (team === me.id) {
        announce(s, p.povoado ? p.nome + " libertado!" : "A " + p.nome + " é nossa!", p);
        if (p.povoado && !s.war.liberated.includes(p.id)) {
          s.war.liberated.push(p.id);
          G.missoes.povoado.recursos.forEach((n, i) => (me.stock[i] += n));
        }
        // Recompensa única: a missão deste ponto paga ao concluir; sem missão,
        // a vitória paga aqui se o herói participou.
        const m = s.war.mission;
        const owed = !(m && !m.done && !m.failed && m.point === p.id);
        if (owed && hero(s, me, near)) reward(s, me, "vitoria", p, "ponto:" + p.id + ":" + s.time);
      } else note(s, me.id, "Valdória tomou " + p.nome, p);
    }
  }
}
const hero = (s, f, list) => list.find((u) => u.team === f.id && u.kind === "hero");

// ── Fases ───────────────────────────────────────────────────────────────────
function phases(w, s, e, me) {
  const war = s.war,
    held = war.points.filter((p) => p.owner === me.id).length;
  const go = (n, msg, where) => {
    war.phase = n;
    war.phaseAt = s.time;
    announce(s, msg, where);
  };
  if (war.phase === 1 && s.time >= G.chegada)
    go(2, "Às armas! Tomem os campos.", war.points[0]);
  else if (war.phase === 2 && (held >= G.avanco.pontos || s.time >= G.avanco.tempo))
    go(3, "Chegam as catapultas. Proteja-as!", w.towns[me.id]);
  else if (war.phase === 3 && war.breached.length) {
    const gate = s.sites.find((b) => b.type === "portao" && b.portao === war.breached[0]);
    go(4, "A cidade está aberta. Avante!", gate);
  } else if (war.phase === 4) {
    const palace = site(s, e, "salao");
    if (palace.hp < (palace.maxHp || palace.hp) || s.units.some((u) => u.team === me.id && soldier(u) && dist(u, palace) < 40))
      go(5, "Ao palácio! Derrubem o trono!", palace);
  }
}
// Progresso ilustrado (0–1) para o indicador da guerra.
export function warProgress(s) {
  const war = s.war;
  if (!war) return 0;
  const me = s.teams[s.player];
  const held = war.points.filter((p) => p.owner === me.id).length / Math.max(1, war.points.length);
  const gate = Math.max(0, ...s.sites.filter((b) => b.type === "portao").map((b) => 1 - b.hp / (b.maxHp || 1)));
  const palace = s.sites.find((b) => b.type === "salao" && s.teams[b.team]?.imperial);
  const throne = palace ? 1 - palace.hp / (palace.maxHp || 1) : 0;
  const within = [Math.min(1, s.time / G.chegada), held, gate, 0.5, throne][war.phase - 1] || 0;
  return Math.min(1, (war.phase - 1 + within) / 5);
}

// ── Império ─────────────────────────────────────────────────────────────────
function gates(s, open = true) {
  return s.sites.filter((b) => b.type === "portao" && (open ? b.hp > 0 : true));
}
function imperial(w, s, e, me) {
  const war = s.war,
    d = s.difficulty ?? 1,
    L = G.legiao,
    list = owned(s, e).filter(soldier);
  const field = list.filter((u) => u.legion != null);
  // Saída de uma legião por um portão (o portão se abre por instantes).
  // Cidade invadida: as legiões voltam para defender o palácio (sem saídas).
  if (war.breached.length && field.length) {
    const palace = site(s, e, "salao");
    for (const u of field) {
      delete u.legion;
      u.garrison = true;
      u.home = w.near({ x: palace.gate.x + ((u.id % 8) - 3.5) * 3, z: palace.gate.z + 4 + (u.id % 3) * 3 }) || palace.gate;
      command(w, [u], u.home);
    }
    if (!war.recall) {
      war.recall = true;
      note(s, me.id, "As legiões recuam para o palácio", palace);
    }
  }
  if (war.phase >= 2 && !war.breached.length && s.time >= war.nextLegion && field.length < L.limite[d]) {
    war.nextLegion = s.time + L.intervalo[d];
    const target = legionTarget(s, e, me);
    // Portão sob o fogo das catapultas não se abre para saídas.
    const open = gates(s).filter((g) => !war.engines.some((c) => c.hp > 0 && c.state === "arma" && dist(c, g) < G.cerco.alcance + 6));
    let from = open.sort((a, b) => dist(a.gate, target) - dist(b.gate, target))[0];
    const size = L.tamanho[d] + (war.phase >= 3 ? 1 : 0);
    const id = ++war.legions;
    for (let i = 0; i < size; i++) {
      const kind = L.tipos[(i + id) % L.tipos.length];
      const at = from
        ? w.near({ x: from.gate.x + ((i % 3) - 1) * 2.2, z: from.gate.z + Math.floor(i / 3) * 2.2 * (from.portao === "sul" ? 1 : 0) + (from.portao !== "sul" ? ((i % 2) * 2 - 1) * Math.floor(i / 3) * 2 : 0) })
        : w.near(site(s, e, "quartel")?.gate || w.towns[e.id]);
      if (!at) continue;
      const u = spawnUnit(s, e, at);
      Object.assign(u, { kind, hp: stats[kind][0], legion: id });
    }
    if (from) {
      war.sortie = { gate: from.portao, at: s.time };
      note(s, me.id, "Legião sai pelo portão " + from.portao, from.gate);
    }
  }
  // Reforço da guarnição (dentro da cidade, até o máximo).
  if (s.time >= war.nextGarrison) {
    war.nextGarrison = s.time + G.reforcoGuarnicao.intervalo * (war.breached.length ? G.reforcoGuarnicao.brecha : 1);
    const inner = list.filter((u) => u.garrison && u.kind !== "hero");
    const q = site(s, e, "quartel");
    if (inner.length < G.reforcoGuarnicao.maximo && q?.hp > 0) {
      const kind = ["sw", "ar", "sp"][inner.length % 3];
      const u = spawnUnit(s, e, w.near(q.gate));
      Object.assign(u, { kind, hp: stats[kind][0], garrison: true, home: w.near(q.gate) });
    }
  }
  if (s.time % 3 !== 0) return;
  // Invasores: soldados nossos e catapultas dentro das muralhas.
  const intruders = [
    ...s.units.filter((u) => u.team === me.id && u.hp > 0 && insideCity(w, u)),
    ...s.war.engines.filter((c) => c.hp > 0 && insideCity(w, c)),
  ];
  const palace = site(s, e, "salao");
  for (const u of list) {
    if (u.kind === "hero" && !u.garrison) continue;
    if (u.legion != null) {
      // Prioridade: catapultas por perto, depois o alvo da campanha.
      const engine = s.war.engines.find((c) => c.hp > 0 && dist(c, u) < 70);
      const goal = engine || legionTarget(s, e, me, u);
      if (!u.dest || dist(u.dest, goal) > 6) command(w, [u], goal);
      continue;
    }
    if (u.post) {
      const p = s.war.points.find((q) => q.id === u.post);
      if (p && p.owner !== e.id) delete u.post; // povoado perdido: vira legião sem rumo
      else if (u.home && !u.dest && u.mode !== "attack") command(w, [u], roam(w, s, u, p || u.home, 10));
      if (!u.post) u.legion = 0;
      continue;
    }
    if (u.garrison) {
      // A guarnição só sai do posto quando há invasores dentro das muralhas.
      const foe = intruders.sort((a, b) => dist(a, palace) - dist(b, palace))[0];
      if (foe && dist(foe, u) < 90) {
        if (!u.dest || dist(u.dest, foe) > 5) command(w, [u], { x: foe.x, z: foe.z });
      } else if (!u.dest && u.mode !== "attack") {
        // Sem invasores: rondas pelas ruas, portões e em volta do palácio.
        const route = patrolRoute(w, s, e);
        if (route.length) {
          u.beat = ((u.beat ?? u.id) + 1) % route.length;
          command(w, [u], route[u.id % 2 ? u.beat % 4 : u.beat]);
        }
      }
    }
  }
}
// Ronda da guarnição: 4 cantos do palácio primeiro (metade fica neles), depois
// o lado de dentro de cada portão de pé e o pátio do quartel.
function patrolRoute(w, s, e) {
  const war = s.war;
  if (war.route && war.routeLayout === s.layout) return war.route;
  const palace = site(s, e, "salao");
  const ring = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => w.near({ x: palace.x + a * 20, z: palace.z + b * 20 }));
  const inner = gates(s).map((g) => {
    const dx = palace.x - g.x,
      dz = palace.z - g.z,
      n = Math.hypot(dx, dz) || 1;
    return w.near({ x: g.x + (dx / n) * 16, z: g.z + (dz / n) * 16 });
  });
  const q = site(s, e, "quartel");
  war.route = [...ring, ...inner, q && w.near(q.gate)].filter(Boolean);
  war.routeLayout = s.layout;
  return war.route;
}
// Um ponto qualquer (determinístico) a até r metros do centro.
function roam(w, s, u, c, r) {
  const a = (u.id * 2.399 + s.time * 0.37) % (Math.PI * 2),
    d = r * (0.35 + 0.65 * (((u.id * 7 + Math.floor(s.time)) % 10) / 10));
  return w.near({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d }) || c;
}

// Alvo de uma legião: ponto em disputa ou nosso, coluna de cerco, acampamento.
function legionTarget(s, e, me, u) {
  const war = s.war;
  const ours = war.points.filter((p) => p.owner !== e.id);
  const engine = column(war).find((c) => c.hp > 0);
  // Metade das legiões caça a coluna de cerco; a outra disputa os campos.
  if (engine && war.phase === 3 && (!u || u.legion % 2 === 1)) return engine;
  if (ours.length) {
    const from = u || { x: 0, z: -80 };
    return ours.sort((a, b) => dist(a, from) - dist(b, from))[0];
  }
  return war.points[0];
}

// ── Nosso exército (o rei) ──────────────────────────────────────────────────
// Soldados livres para as frentes (a lista comum sem o bloqueio de ameaça).
function warFree(w, s, me) {
  return owned(s, me).filter(
    (u) =>
      soldier(u) &&
      u.kind !== "hero" &&
      !u.escort &&
      u.toTower == null &&
      u.camp == null &&
      !u.relief &&
      !u.ambush &&
      u.march == null &&
      u.expedition == null &&
      u.focus == null &&
      u.mark == null &&
      !u.withdraw,
  );
}
function allied(w, s, e, me) {
  const war = s.war;
  if (war.phase < 2) return;
  const front = owned(s, me).filter((u) => soldier(u) && typeof u.march === "string" && u.march.startsWith("frente"));
  // Com ameaça perto do acampamento a lista comum fica vazia; na guerra o rei
  // deixa uma guarda maior e manda o resto à frente mesmo assim.
  const threat = !!homeThreat(w, s, me);
  const camp = w.towns[me.id];
  const free = warFree(w, s, me).sort((a, b) => dist(a, camp) - dist(b, camp));
  const keep = threat ? G.guarda : 3; // guarnição do acampamento
  const pool = free.slice(keep);
  // Formação: cada soldado tem o seu lugar em fileiras de 8 ao redor do
  // objetivo (nada de todos no mesmo ponto).
  const slot = (u, p) => {
    if (!p) return p;
    const i = u.id % 40;
    return w.near({ x: p.x + ((i % 8) - 3.5) * 2.4, z: p.z + (Math.floor(i / 8) - 2) * 2.4 }) || p;
  };
  const assign = (list, tag, goal) => {
    for (const u of list) {
      u.march = "frente:" + tag;
      command(w, [u], slot(u, goal));
    }
  };
  // Objetivo por fase.
  const breach = s.sites.find((b) => b.type === "portao" && war.breached.includes(b.portao));
  const palace = site(s, e, "salao");
  let goal = null,
    tag = "";
  const lead = column(war).find((c) => c.hp > 0);
  if (war.phase >= 4 && breach) {
    tag = "cidade";
    goal = palace;
  } else if (war.phase === 3 && lead) {
    // O grosso do exército marcha com as catapultas e cobre o cerco.
    tag = "cerco";
    goal = w.near({ x: lead.x, z: lead.z + 10 }) || lead;
  } else {
    const open = war.points.filter((p) => p.owner !== me.id);
    const p = open.sort((a, b) => dist(a, w.towns[me.id]) - dist(b, w.towns[me.id]))[0];
    if (p) {
      tag = p.id;
      goal = p;
    } else {
      tag = "planicie";
      goal = war.points[0];
    }
  }
  // Coluna de cerco: uma escolta de até 6 acompanha a catapulta da frente.
  const escort = front.filter((u) => u.march === "frente:coluna");
  if (lead && escort.length < 6) assign(pool.splice(0, 6 - escort.length), "coluna", lead);
  for (const u of escort) {
    if (!lead) {
      u.march = null;
      continue;
    }
    const spot = { x: lead.x + ((u.id % 3) - 1) * 3, z: lead.z + 4 };
    if (!u.dest || dist(u.dest, spot) > 6) command(w, [u], w.near(spot) || spot);
  }
  if (goal && pool.length >= (tag === "cerco" || tag === "cidade" ? 1 : 3)) assign(pool, tag, goal);
  // Onda: junta diante da brecha; entra quando há gente bastante (ou depois de
  // esperar); se a onda se desfaz, volta a juntar.
  if (tag === "cidade") {
    const O = G.onda,
      out = { x: breach.gate.x - breach.x, z: breach.gate.z - breach.z },
      n = Math.hypot(out.x, out.z) || 1;
    war.rally = w.near({ x: breach.gate.x + (out.x / n) * 12, z: breach.gate.z + (out.z / n) * 12 }) || breach.gate;
    const wave = owned(s, me).filter((u) => soldier(u) && u.march === "frente:cidade");
    const ready = wave.filter((u) => dist(u, war.rally) < O.raio).length;
    if (!war.assault) {
      war.rallyAt ??= s.time;
      if (ready >= O.minimo || (ready >= O.recuo + 1 && s.time - war.rallyAt >= O.espera)) {
        war.assault = true;
        war.rallyAt = null;
        announce(s, "Todos juntos: ao palácio!", breach);
      }
    } else if (wave.length < O.recuo) war.assault = false;
  }
  for (const u of front) {
    if (u.march === "frente:coluna") continue;
    if (u.march !== "frente:" + tag) u.march = "frente:" + tag;
    if (tag === "cidade" && !war.assault) {
      const spot = slot(u, war.rally);
      if (u.focus == null && (!u.dest || dist(u.dest, spot) > 4) && dist(u, spot) > 3) command(w, [u], spot);
    } else if (tag === "cidade") {
      // Cerco: primeiro o portão aberto, depois o palácio.
      if (u.focus == null && dist(u, palace) < 60) siege(w, s, [u], palace);
      else if (u.focus == null && !insideCity(w, u) && dist(u, breach.gate) > 6 && (!u.dest || dist(u.dest, breach.gate) > 4))
        command(w, [u], breach.gate);
      else if (u.focus == null && (insideCity(w, u) || dist(u, breach.gate) <= 6) && (!u.dest || dist(u.dest, palace.gate) > 6))
        command(w, [u], palace.gate);
    } else if (goal) {
      const spot = slot(u, goal);
      if ((!u.dest || dist(u.dest, spot) > 4) && dist(u, spot) > 3) command(w, [u], spot);
    }
  }
}

// ── Coluna de cerco (catapultas de videogame, só da IA) ─────────────────────
function engines(w, s, e, me) {
  const war = s.war,
    C = G.cerco,
    step = 0.25;
  if (war.phase >= 3 && s.time >= war.nextEngine) {
    const live = column(war).filter((c) => c.hp > 0).length;
    if (live < C.catapultas) {
      const camp = w.towns[me.id];
      const at = w.near({ x: camp.x + (live - 1) * 4, z: camp.z - 22 });
      war.engines.push({ id: ++war.seq, team: me.id, ...at, hp: C.vida, max: C.vida, angle: Math.PI, state: "marcha", load: 0 });
      const col = column(war);
      war.nextEngine = s.time + (col.length <= C.catapultas ? 6 : C.reposicao);
      if (col.length === 1) offer(s, "coluna", col[0]);
    } else war.nextEngine = s.time + 4;
  }
  support(w, s, me);
  impacts(s, e);
  if (war.engines.length > 8) war.engines = war.engines.filter((c) => c.hp > 0 || s.time - c.lost < 20);
  for (const c of war.engines) {
    if (c.hp <= 0) continue;
    // Dano dos imperiais colados na catapulta.
    const foes = s.units.filter((u) => u.team === e.id && u.hp > 0 && u.kind !== "w" && dist(u, c) < 3.2);
    if (foes.length) {
      c.hp -= foes.length * C.ataque * step;
      c.hurt = s.time;
      for (const u of foes) {
        u.mode = "attack";
        u.angle = Math.atan2(c.x - u.x, c.z - u.z);
      }
      if (c.hp <= 0) {
        c.hp = 0;
        c.lost = s.time;
        if (c.escort) war.nextSupport = Math.max(war.nextSupport ?? 0, s.time + G.apoio.reposicao);
        else war.nextEngine = Math.max(war.nextEngine, s.time + C.reposicao);
        note(s, me.id, "Perdemos uma catapulta!", c);
        continue;
      }
    }
    if (c.escort) {
      supportStep(w, s, e, me, c, step);
      continue;
    }
    const target = engineTarget(s, e, c);
    if (!target) {
      c.state = "espera";
      continue;
    }
    // Diante do palácio só com a onda dentro; antes, esperam na brecha.
    if (target.type === "salao" && !war.assault && war.rally && !insideCity(w, c)) {
      if (dist(c, war.rally) > 10) {
        const q = w.next(c, war.rally);
        if (q) {
          const d = dist(c, q),
            r = Math.min(1, (C.velocidade * step) / Math.max(d, 1e-6));
          c.angle = Math.atan2(q.x - c.x, q.z - c.z);
          c.x += (q.x - c.x) * r;
          c.z += (q.z - c.z) * r;
        }
        c.state = "marcha";
      } else c.state = "espera";
      continue;
    }
    const spot = c.spot && c.spotFor === target.id ? c.spot : (c.spot = siegeSpot(w, s, target, c), (c.spotFor = target.id), c.spot);
    if (dist(c, spot) > 1) {
      // A coluna só parte com escolta por perto (ou depois de esperar demais).
      c.born ??= s.time;
      const guard = s.units.filter((u) => u.team === me.id && soldier(u) && u.kind !== "hero" && dist(u, c) < 16).length;
      if (!c.left && guard < G.escoltaMinima && s.time - c.born < G.esperaEscolta) {
        c.state = "espera";
        continue;
      }
      c.left = true;
      c.state = "marcha";
      const q = w.next(c, spot);
      if (q) {
        const d = dist(c, q),
          r = Math.min(1, (C.velocidade * step) / Math.max(d, 1e-6));
        c.angle = Math.atan2(q.x - c.x, q.z - c.z);
        c.x += (q.x - c.x) * r;
        c.z += (q.z - c.z) * r;
      }
      continue;
    }
    c.state = "arma";
    c.angle = Math.atan2(target.x - c.x, target.z - c.z);
    c.load += step;
    if (c.load >= C.cadencia) {
      c.load = 0;
      const dmg = target.type === "portao" ? C.dano : target.type === "salao" ? C.dano * C.palacio : C.dano * 0.6;
      war.shots.push({ from: { x: c.x, z: c.z }, to: { x: target.x, z: target.z }, at: s.time, engine: c.id });
      target.hp = Math.max(0, target.hp - dmg);
      if (!(target.warn > s.time)) {
        target.warn = s.time + 12;
        note(s, e.id, target.type === "salao" ? "Catapultas no palácio" : "Catapultas no portão", target);
      }
      if (target.hp <= 0 && target.type !== "portao") {
        target.ready = false;
        target.destroyed = s.time;
      }
    }
  }
  if (war.mission?.kind === "coluna" && column(war).every((c) => c.hp <= 0)) war.mission.failed = true;
}
// Coluna de cerco do rei (as catapultas de apoio do herói ficam de fora).
const column = (war) => war.engines.filter((c) => !c.escort);

// ── Catapultas de apoio (pedidas na escolta do herói) ───────────────────────
export const supportWanted = (s) => (isWar(s) ? s.war.support || 0 : 0);
export const supportEngines = (s) => (isWar(s) ? s.war.engines.filter((c) => c.escort && c.hp > 0) : []);
export function setSupport(s, n) {
  if (!isWar(s) || s.winner != null) return false;
  s.war.support = Math.max(0, Math.min(G.apoio.max, Math.floor(n) || 0));
  return true;
}
// O rei manda as que faltam (uma perdida volta depois da reposição); as que
// sobram voltam ao acampamento e saem do campo.
function support(w, s, me) {
  const war = s.war,
    A = G.apoio,
    want = war.support || 0,
    live = war.engines.filter((c) => c.escort && c.hp > 0);
  if (live.length > want) {
    const gone = new Set(live.slice(want));
    war.engines = war.engines.filter((c) => !gone.has(c));
    return;
  }
  if (live.length >= want || s.time < (war.nextSupport ?? 0)) return;
  const fwd = forwardCamp(w, s, me),
    camp = fwd || w.towns[me.id];
  const at = fwd ? w.near(fwd.gate || fwd) : w.near({ x: camp.x + (live.length ? 3 : -3), z: camp.z - 14 });
  if (!at) return;
  war.engines.push({ id: ++war.seq, team: me.id, ...at, hp: A.vida, max: A.vida, angle: Math.PI, state: "segue", load: A.cadencia - 1, escort: true });
  war.nextSupport = s.time + 4;
  if (!live.length) note(s, me.id, "Catapultas de apoio a caminho", at);
}
function supportStep(w, s, e, me, c, step) {
  const A = G.apoio,
    war = s.war;
  const h = owned(s, me).find((u) => u.kind === "hero" && u.hp > 0);
  // Alvo: inimigos agrupados perto do herói; senão, o edifício imperial ao alcance.
  let target = null;
  const foes = s.units.filter((u) => u.team === e.id && u.hp > 0 && u.kind !== "w" && u.tower == null && dist(u, c) < A.alcance && dist(u, c) > 6);
  if (foes.length && h) {
    let best = -1;
    for (const u of foes) {
      if (dist(u, h) > 26) continue;
      const n = foes.filter((q) => dist(q, u) < A.raio).length;
      if (n > best) (best = n), (target = u);
    }
  }
  if (!target) {
    const order = ["torre", "portao", "quartel", "estabulo", "ferreiro", "salao", "casa"];
    target =
      s.sites
        .filter((b) => b.team === e.id && b.hp > 0 && edge(b, c) < A.alcance)
        .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || dist(a, c) - dist(b, c))[0] || null;
  }
  // Lugar: atrás do herói, lado a lado.
  let spot = null;
  if (h) {
    const k = c.id % 2 ? 1 : -1;
    const bx = -Math.sin(h.angle || 0),
      bz = -Math.cos(h.angle || 0);
    spot = w.near({ x: h.x + bx * A.distancia - bz * k * 3, z: h.z + bz * A.distancia + bx * k * 3 }) || h;
  }
  const far = spot && dist(c, spot) > (target ? 22 : 5);
  if (far) {
    c.state = "marcha";
    const q = w.next(c, spot);
    if (q) {
      const d = dist(c, q),
        r = Math.min(1, (A.velocidade * step) / Math.max(d, 1e-6));
      c.angle = Math.atan2(q.x - c.x, q.z - c.z);
      c.x += (q.x - c.x) * r;
      c.z += (q.z - c.z) * r;
    }
  }
  c.load = Math.min(A.cadencia, c.load + step);
  if (!target || far) {
    if (!far) c.state = "segue";
    return;
  }
  c.state = "arma";
  c.angle = Math.atan2(target.x - c.x, target.z - c.z);
  if (c.load < A.cadencia) return;
  c.load = 0;
  const to = { x: target.x, z: target.z };
  war.shots.push({ from: { x: c.x, z: c.z }, to, at: s.time, engine: c.id, low: !target.type });
  (war.impacts ??= []).push({ at: s.time + A.voo, ...to, site: target.type ? target.id : null });
}
// A pedra cai depois do voo: dano em área nos soldados ou no edifício.
function impacts(s, e) {
  const war = s.war,
    A = G.apoio;
  if (!war.impacts?.length) return;
  const due = war.impacts.filter((p) => p.at <= s.time);
  if (!due.length) return;
  war.impacts = war.impacts.filter((p) => p.at > s.time);
  for (const p of due) {
    if (p.site != null) {
      const b = s.sites[p.site];
      if (!b || b.hp <= 0 || b.team !== e.id) continue;
      b.hp = Math.max(0, b.hp - A.danoEdificio * (b.type === "salao" ? G.cerco.palacio : 1));
      if (b.hp <= 0 && b.type !== "portao") {
        b.ready = false;
        b.destroyed = s.time;
      }
      continue;
    }
    for (const u of s.units)
      if (u.team === e.id && u.hp > 0 && u.kind !== "w" && dist(u, p) < A.raio) {
        u.hp -= incoming(s, u, A.danoTropa);
        u.hurt = s.time;
      }
  }
}

// Portão-alvo: o de pé mais perto da catapulta (o sul primeiro, pela estrada).
function engineTarget(s, e, c) {
  const open = gates(s);
  if (open.length && !s.war.breached.length)
    return open.sort((a, b) => (a.portao === "sul" ? -1 : 0) - (b.portao === "sul" ? -1 : 0) || dist(a, c) - dist(b, c))[0];
  // Depois da brecha: torres da muralha ao alcance; depois, o palácio (as
  // catapultas entram pela brecha e armam diante dele).
  return (
    s.sites.find((b) => b.team === e.id && b.type === "torre" && b.hp > 0 && dist(b, c) < G.cerco.alcance + 8) ||
    s.sites.find((b) => b.team === e.id && b.type === "salao" && b.hp > 0) ||
    null
  );
}
function siegeSpot(w, s, b, c) {
  const C = G.cerco;
  // Fora do fosso, na linha do portão (pela ponte), a ~36 m.
  // Palácio: armam na rua que vem do portão aberto (dentro da cidade).
  const out =
    b.type === "portao" ? { x: b.gate.x - b.x, z: b.gate.z - b.z } : b.type === "salao" ? { x: 0, z: 1 } : { x: c.x - b.x, z: c.z - b.z };
  const n = Math.hypot(out.x, out.z) || 1;
  const k = (c.id % 3) - 1;
  const p = {
    x: b.x + (out.x / n) * C.distancia - (out.z / n) * k * 6,
    z: b.z + (out.z / n) * C.distancia + (out.x / n) * k * 6,
  };
  return w.near(p) || p;
}

// ── Reforços do rei ─────────────────────────────────────────────────────────
// Base avançada: o acampamento de guerra pronto mais à frente (ou nenhum).
export function forwardCamp(w, s, me) {
  const home = w.towns[me.id];
  return (
    s.sites
      .filter((b) => b.type === "acampamento" && b.team === me.id && b.ready && b.hp > 0 && dist(b, home) > 90)
      .sort((a, b) => dist(b, home) - dist(a, home))[0] || null
  );
}
// Onde o rei sugere erguer a base: na estrada, a caminho do portão mais perto.
export function campSpotFor(w, s, me) {
  const home = w.towns[me.id];
  const gate = gates(s).sort((a, b) => dist(a, home) - dist(b, home))[0];
  if (!gate) return null;
  const d = Math.max(dist(gate, home), 1),
    k = Math.min(1, G.acampamento.ponto / d),
    side = G.acampamento.lado;
  // Ao lado da estrada (perpendicular ao caminho aldeia → portão).
  const x = gate.x + (home.x - gate.x) * k - ((home.z - gate.z) / d) * side,
    z = gate.z + (home.z - gate.z) * k + ((home.x - gate.x) / d) * side;
  return w.near({ x: Math.round(x), z: Math.round(z) });
}
// Obra de guerra abandonada (destacamento morto): o rei manda outro.
function warCamps(w, s, me) {
  for (const b of s.sites) {
    if (b.type !== "acampamento" || b.team !== me.id || b.ready || !b.started || b.hp <= 0) continue;
    if (s.units.some((u) => u.camp === b.id && u.hp > 0)) {
      b.empty = null;
      continue;
    }
    b.empty ??= s.time;
    if (s.time - b.empty < G.acampamento.reenvio) continue;
    const n = recrew(w, s, me, b);
    if (n) {
      b.empty = null;
      note(s, me.id, "Novo destacamento à obra · ×" + n, b);
    }
  }
}
function convoy(w, s, e, me) {
  const war = s.war,
    R = G.reforcos;
  if (war.phase < 2 || s.time < war.nextConvoy) return;
  const siege = war.phase >= 3;
  war.nextConvoy = s.time + (siege ? R.cerco.intervalo : R.intervalo);
  const army = owned(s, me).filter(soldier).length;
  if (army >= R.limite) return; // o rei não manda mais do que o acampamento sustenta
  const from = w.near(w.map.clareiras?.find((c) => c.k === "x0") || { x: -96, z: 210 });
  // Com base avançada, os reforços se reúnem lá.
  const fwd = forwardCamp(w, s, me);
  const base = fwd ? w.near(fwd.gate || fwd) || w.towns[me.id] : w.towns[me.id];
  const ids = [];
  for (let i = 0; i < (siege ? R.cerco.tamanho : R.tamanho); i++) {
    const kind = R.tipos[(i + war.legions) % R.tipos.length];
    const u = spawnUnit(s, me, w.near({ x: from.x + (i % 2) * 2, z: from.z + Math.floor(i / 2) * 2 }));
    Object.assign(u, { kind, hp: stats[kind][0], convoy: true });
    command(w, [u], base);
    ids.push(u.id);
  }
  war.convoy = { ids, at: s.time, x: from.x, z: from.z };
  // Uma patrulha imperial tenta emboscar a chegada.
  if (war.phase >= 2) offer(s, "reforcos", from);
}

// ── Missões dinâmicas (Etapa 9) ─────────────────────────────────────────────
// Uma por vez, oferecida pelo rei a partir do estado real; pode ser ignorada.
const MISSOES = {
  socorro: { nome: "Salvar soldados", curto: "Socorro", icone: "shield" },
  acampamento: { nome: "Erguer acampamento", curto: "Acampamento", icone: "tent" },
  reforcos: { nome: "Proteger reforços", curto: "Reforços", icone: "horn" },
  povoado: { nome: "Libertar povoado", curto: "Povoado", icone: "home" },
  criatura: { nome: "Derrotar a fera", curto: "Fera", icone: "claw" },
  joia: { nome: "Joia imperial", curto: "Joia", icone: "gem" },
  vitoria: { nome: "Tomar a frente", curto: "Frente", icone: "flag" },
  coluna: { nome: "Proteger as catapultas", curto: "Catapultas", icone: "catapult" },
};
export const missionInfo = (m) => (m ? { ...MISSOES[m.kind], ...m } : null);

function offer(s, kind, where, extra = {}) {
  const war = s.war;
  if (war.mission && !war.mission.done && !war.mission.failed) {
    // A coluna tem prioridade sobre ofertas menores.
    if (kind !== "coluna" || war.mission.kind === "coluna") return false;
  }
  war.mission = { id: ++war.seq, kind, x: where.x, z: where.z, at: s.time, until: s.time + G.missoes.prazo, ...extra };
  war.offered = s.time;
  const text = {
    socorro: "Nossos soldados cercados! Ajude!",
    acampamento: "Erga um acampamento na frente.",
    reforcos: "Reforços chegando. Proteja-os!",
    povoado: "Liberte o povoado ocupado.",
    criatura: "Fera na floresta. Derrote-a!",
    joia: "Uma joia imperial está solta.",
    vitoria: "Ajude a tomar a " + (extra.nome || "frente") + ".",
    coluna: "Chegam as catapultas. Proteja-as!",
  }[kind];
  announce(s, text, where);
  return true;
}
function reward(s, f, kind, where, key) {
  const R = G.missoes[kind];
  if (!R) return;
  // Cada recompensa tem uma chave; a mesma chave nunca paga duas vezes.
  if (s.war.done.some((d) => d.key === key)) return;
  const h = owned(s, f).find((u) => u.kind === "hero");
  if (h) {
    purse(f, R.ouro || 0, s, h);
    gainXP(s, h, R.xp || 0, note);
  }
  f.prestige = (f.prestige || 0) + 1;
  s.war.done.push({ kind, at: s.time, key });
  note(s, f.id, "Missão cumprida · +" + (R.ouro || 0) + " ouro", where);
}
function missions(w, s, e, me) {
  const war = s.war,
    m = war.mission,
    h = owned(s, me).find((u) => u.kind === "hero");
  if (!h) return;
  // Andamento da missão atual.
  if (m && !m.done && !m.failed) {
    if (s.time > m.until) m.failed = true;
    else if (check(w, s, e, me, m, h)) {
      m.done = s.time;
      if (m.kind === "criatura") war.buff = { until: s.time + G.missoes.criatura.duracao, dano: G.missoes.criatura.bonus };
      reward(s, me, m.kind, m, "missao:" + m.id);
    }
  }
  if (m && (m.done || m.failed) && s.time - (m.done || m.until) > 6) war.mission = null;
  if (war.mission || s.time - war.offered < G.missoes.intervalo || war.phase < 2) return;
  // Nova oferta, só se fizer sentido agora (nada resolvido nem impossível).
  const ours = owned(s, me).filter(soldier);
  const foes = s.units.filter((u) => u.team === e.id && soldier(u));
  // 1) Aliados cercados longe do herói.
  for (const u of ours) {
    if (u.kind === "hero" || dist(u, h) < 35) continue;
    const enemies = foes.filter((f) => dist(f, u) < 14).length,
      friends = ours.filter((f) => dist(f, u) < 14).length;
    if (enemies >= 3 && enemies >= friends * 2) return offer(s, "socorro", { x: u.x, z: u.z }, { anchor: u.id });
  }
  // 2) Povoado ainda ocupado.
  const village = war.points.find((p) => p.povoado && p.owner === e.id);
  if (village && war.phase >= 2 && !war.done.some((d) => d.kind === "povoado" && s.time - d.at < 60))
    if (dist(h, village) < 170) return offer(s, "povoado", village, { point: village.id });
  // 3) Ponto exterior em disputa.
  const contested = war.points.find((p) => p.owner !== me.id && p.holder === me.id && p.hold > 3);
  if (contested) return offer(s, "vitoria", contested, { point: contested.id, nome: contested.nome });
  // 4) Joia no chão.
  const gem = (s.gems || []).find((g) => g.carrier == null && g.returnAt == null && g.x != null);
  if (gem && dist(gem, h) < 140) return offer(s, "joia", gem, { gem: gem.i });
  // 5) Criatura territorial perto.
  const beast = s.events.find((ev) => ev.index !== 6 && ev.guard?.hp > 0 && dist(ev, h) < 110);
  if (beast) return offer(s, "criatura", beast, { event: s.events.indexOf(beast) });
  // 6) Acampamento na frente (se ainda não houver um nosso fora da base).
  const camp = s.sites.some((b) => b.type === "acampamento" && b.team === me.id && (b.ready || b.started) && dist(b, w.towns[me.id]) > 90);
  if (!camp && war.phase >= 2 && s.time > 120) {
    const spot = campSpotFor(w, s, me);
    if (spot) return offer(s, "acampamento", spot);
  }
}
function check(w, s, e, me, m, h) {
  const near = (p, r) => s.units.filter((u) => u.team === e.id && soldier(u) && dist(u, p) < r).length;
  switch (m.kind) {
    case "socorro": {
      const u = s.units.find((x) => x.id === m.anchor);
      if (!alive(u)) return !!(m.failed = true);
      return dist(h, u) < 20 && near(u, 16) === 0;
    }
    case "reforcos": {
      const list = s.units.filter((u) => s.war.convoy?.ids.includes(u.id));
      if (!list.length) return !!(m.failed = true);
      const home = w.towns[me.id];
      return list.some((u) => dist(u, home) < 40) && list.every((u) => near(u, 20) === 0);
    }
    case "povoado":
    case "vitoria": {
      const p = s.war.points.find((q) => q.id === m.point);
      return p?.owner === me.id && dist(h, p) < 45;
    }
    case "criatura": {
      const ev = s.events[m.event];
      return !ev || !(ev.guard?.hp > 0);
    }
    case "joia":
      return (s.gems || []).some((g) => g.i === m.gem && g.carrier === h.id);
    case "acampamento":
      return s.sites.some((b) => b.type === "acampamento" && b.team === me.id && b.ready && dist(b, m) < 40);
    case "coluna":
      return s.war.breached.length > 0 && column(s.war).some((c) => c.hp > 0);
  }
  return false;
}
// Bônus temporário da criatura (dano do herói e da escolta).
export const warBonus = (s, u) =>
  isWar(s) && s.war.buff?.until > s.time && u.team === s.player ? s.war.buff.dano : 0;
