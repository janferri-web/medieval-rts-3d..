// 1.19 • Acampamentos militares.
// O herói pede ao rei um acampamento num ponto do mapa. O rei avalia recursos,
// soldados, distância, terreno, outros acampamentos e a situação da aldeia.
// Aprovado, paga do estoque do reino e manda um destacamento que CAMINHA até o
// local e constrói; nada aparece pronto. Pronto, o acampamento:
//   • acelera a recuperação das tropas (+100%) e do herói (+50%) por perto;
//   • tem uma torre de vigia com 2 arqueiros (+35% de alcance, +40% de visão);
//   • guarda até 6 soldados (os do destacamento ficam de guarda);
//   • serve de ponto de reunião: os reforços do rei saem dele primeiro.
// Pode ser destruído; as ruínas podem ser reerguidas pela metade do custo.
// Os rivais seguem as mesmas regras de custo, soldados e visão.
// Valores em ACAMPAMENTO (config/melhorias.js).
import { ACAMPAMENTO as A, TORRES, GUERRA } from "./config/melhorias.js";
import { dist, edge, wallDistance } from "./world.js";
import { command, owned, stats, has } from "./game.js";
import { homeThreat } from "./pilot.js";
import { militaryActivity } from "./pirates.js";
import { inSight, sources } from "./sight.js";

export const isCamp = (b) => b?.type === "acampamento";
export const campStanding = (b) => isCamp(b) && (b.ready || b.started) && b.hp > 0;
export const campsOf = (s, f) => s.sites.filter((b) => b.team === f.id && campStanding(b));
export const campGuards = (s, b) => s.units.filter((u) => u.camp === b.id && u.hp > 0);
const sentries = (s, b) => s.units.filter((u) => u.tower === b.id && u.hp > 0);
const soldier = (u) => ["sp", "sw", "ar"].includes(u.kind);
// 2.0 • Na Guerra Imperial valem as regras dos acampamentos de guerra.
const atWar = (s) => s.chapter === 2 && !!s.war;
const W = GUERRA.acampamento;

// Peças do conjunto em coordenadas locais (x à direita, z para trás; a frente,
// -z, olha para a aldeia). w/d: retângulo que bloqueia a passagem.
// Cada reino tem a sua disposição (espelhada, tendas trocadas de lado).
export function campLayout(team) {
  const m = team === 1 ? -1 : 1;
  return [
    { k: "tenda", x: -6.0 * m, z: 3.0, w: 6.4, d: 5.2, yaw: team === 2 ? 0.1 : 0 },
    { k: "abrigo", x: 6.2 * m, z: 3.2, w: 5.0, d: 3.9, yaw: Math.PI },
    { k: "toldo", x: 5.6 * m, z: -3.6, yaw: team === 2 ? -0.25 : 0.15, scale: 0.55 },
    { k: "fogueira", x: -3.4 * m, z: -4.2, w: 1.5, d: 1.5, yaw: 0.6 * m },
    { k: "provisoes", x: -7.4 * m, z: -0.9, w: 1.4, d: 1.2, yaw: 0.4 * m },
    { k: "provisoes", x: 2.9 * m, z: 5.2, w: 1.4, d: 1.2, yaw: -0.9 * m },
    { k: "palicada", x: -4.3, z: 7.4, w: 4.3, d: 0.9, yaw: 0 },
    { k: "palicada", x: 0, z: 7.7, w: 4.3, d: 0.9, yaw: 0 },
    { k: "palicada", x: 4.3, z: 7.4, w: 4.3, d: 0.9, yaw: 0 },
    { k: "estandarte", x: -2.6, z: -6.6, yaw: 0 },
    { k: "estandarte", x: 2.6, z: -6.6, yaw: 0 },
  ];
}
const toWorld = (b, x, z) => ({ x: b.x + b.c * x - b.s * z, z: b.z + b.s * x + b.c * z });
// Retângulos (no mundo) que bloqueiam a passagem; o núcleo é o próprio lote.
export function campParts(b) {
  return campLayout(b.team)
    .filter((p) => p.w)
    .map((p) => {
      const q = toWorld(b, p.x, p.z),
        yaw = b.yaw + (p.yaw || 0);
      return { x: q.x, z: q.z, w: p.w, d: p.d, yaw, s: Math.sin(yaw), c: Math.cos(yaw) };
    });
}
// Postos de guarda (em volta da fogueira e da entrada).
const POSTS = [
  [-1.6, -5.6],
  [4.2, -2.8],
  [-5.4, -2.6],
  [6.8, -4.6],
  [0.6, -6.4],
  [-1.0, 5.0],
];
export function campPost(w, b, i) {
  const m = b.team === 1 ? -1 : 1,
    [x, z] = POSTS[i % POSTS.length];
  return w.near(toWorld(b, x * m, z));
}

// Lote do acampamento no ponto p, virado para a aldeia.
function lot(w, s, f, p) {
  const home = w.towns[f.id],
    len = dist(home, p) || 1,
    sn = (home.x - p.x) / len,
    cs = -(home.z - p.z) / len,
    yaw = Math.atan2(sn, cs);
  return {
    team: f.id,
    type: "acampamento",
    id: s.sites.length,
    x: Math.round(p.x),
    z: Math.round(p.z),
    w: 4.6,
    d: 4.6,
    yaw,
    s: Math.sin(yaw),
    c: Math.cos(yaw),
  };
}
// Terreno: toda a área livre (sem água, árvores, rochas ou obras), sem
// desnível forte, longe de eventos e sem cobrir a estrada com o núcleo.
function terrainError(w, s, b) {
  const box = { ...b, w: A.area.w, d: A.area.d };
  const h0 = w.h(b.x, b.z);
  const r = Math.ceil(Math.hypot(box.w, box.d) / 2 + 2);
  for (let x = b.x - r; x <= b.x + r; x++)
    for (let z = b.z - r; z <= b.z + r; z++) {
      const p = { x, z };
      if (edge(box, p) > 1) continue;
      if (!w.free(x, z)) return "Área ocupada";
      if (Math.abs(w.h(x, z) - h0) > A.inclinacao) return "Terreno inclinado";
    }
  for (const a of s.sites) {
    if (a === b || !(a.ready || a.started || a.destroyed != null)) continue;
    if (dist(a, b) < Math.hypot(a.w, a.d) / 2 + Math.hypot(box.w, box.d) / 2 + 2)
      return "Área ocupada";
  }
  if (s.events?.some((e) => dist(b, e) < 20)) return "Área reservada";
  if (s.units.some((u) => u.hp > 0 && u.team !== b.team && edge(box, u) < 1))
    return "Inimigos no local";
  return "";
}
export function campSpot(w, s, f, p) {
  for (let r = 0; r <= 15; r += 3)
    for (let a = 0; a < 2 * Math.PI; a += r ? 3 / r : 7) {
      const b = lot(w, s, f, { x: p.x + r * Math.cos(a), z: p.z + r * Math.sin(a) });
      if (!terrainError(w, s, b)) return b;
    }
  return null;
}
const ruinsNear = (s, f, p) =>
  s.sites.find(
    (b) => isCamp(b) && b.team === f.id && b.destroyed != null && !b.ready && !b.started && dist(b, p) < 15,
  );
export const campPrice = (s, f, p) => {
  const k = p && ruinsNear(s, f, p) ? A.reconstrucao : 1;
  return (atWar(s) ? W.custo : A.custo).map((n) => Math.round(n * k));
};
// Soldados que o rei pode mandar: livres, a pé, sem escolta, torre ou marcha.
export function detachment(w, s, f, p) {
  const home = w.towns[f.id];
  // Na guerra o rei tira da frente os soldados mais perto da obra.
  if (atWar(s))
    return owned(s, f)
      .filter(
        (u) =>
          soldier(u) &&
          u.hp > 0 &&
          !u.escort &&
          u.tower == null &&
          u.toTower == null &&
          u.camp == null &&
          !u.relief &&
          !u.ambush &&
          u.march !== "frente:coluna" &&
          u.march !== "frente:cidade",
      )
      .sort((a, b) => dist(a, p) - dist(b, p) || a.id - b.id)
      .slice(0, A.destacamento);
  return owned(s, f)
    .filter(
      (u) =>
        soldier(u) &&
        u.hp > 0 &&
        !u.train &&
        !u.escort &&
        u.tower == null &&
        u.toTower == null &&
        u.camp == null &&
        !u.relief &&
        !u.ambush &&
        u.march == null &&
        u.expedition == null &&
        u.focus == null &&
        u.mark == null,
    )
    .sort(
      (a, b) =>
        // metade arqueiros (para a torre), depois os mais perto da aldeia
        Number(b.kind === "ar") - Number(a.kind === "ar") || dist(a, home) - dist(b, home) || a.id - b.id,
    )
    .slice(0, A.destacamento);
}

// Avaliação do rei. Devolve o motivo da recusa (frase curta) ou "".
export function campReview(w, s, f, p) {
  if (f.dead || s.winner != null) return { error: "Batalha encerrada" };
  if (!p || !Number.isFinite(p.x + p.z)) return { error: "Escolha o local" };
  if (homeThreat(w, s, f)) return { error: "A aldeia está sob ataque!" };
  if (campsOf(s, f).length >= A.max) return { error: "Já temos " + A.max + " acampamentos." };
  const price = campPrice(s, f, p);
  if (price.some((n, i) => n > f.stock[i])) return { error: "Faltam recursos." };
  const home = w.towns[f.id],
    far = dist(p, home);
  const reach = atWar(s) ? W.distancia : A.distancia;
  if (far < reach.min) return { error: "Perto demais da aldeia." };
  if (far > reach.max) return { error: "Longe demais da aldeia." };
  const wall = atWar(s) && w.map.muralha?.pontos;
  if (wall && wallDistance(wall, p.x, p.z) < W.muralha) return { error: "Perto demais das muralhas." };
  if (s.sites.some((h) => h.type === "salao" && h.team !== f.id && dist(p, h) < A.rival))
    return { error: "Perto demais do rival." };
  if (campsOf(s, f).some((b) => dist(b, p) < A.entre)) return { error: "Já há um acampamento perto." };
  const ruin = ruinsNear(s, f, p);
  const spot = ruin ? { ...ruin } : campSpot(w, s, f, p);
  if (!spot || (ruin && terrainError(w, s, spot) === "Inimigos no local"))
    return { error: "Terreno ruim para acampar." };
  const crew = detachment(w, s, f, spot);
  if (crew.length < A.minimo) return { error: "Não temos soldados disponíveis." };
  return { error: "", spot, crew, price, ruin };
}

// Aprovado: paga, abre a obra e manda o destacamento a pé.
export function requestCamp(w, s, f, p, note) {
  const r = campReview(w, s, f, p);
  if (r.error) {
    if (note) campNotice(s, f, note, r.error, p);
    return { ok: false, error: r.error };
  }
  r.price.forEach((n, i) => (f.stock[i] -= n));
  let b = r.ruin;
  if (b) {
    Object.assign(b, { started: true, ready: false, progress: 0, hp: A.vida, destroyed: null, ruinSeen: false, raisedAt: s.time });
  } else {
    b = Object.assign(r.spot, {
      field: true,
      progress: 0,
      hp: A.vida,
      ready: false,
      started: true,
      destroyed: null,
      raisedAt: s.time,
    });
    b.parts = campParts(b);
    s.sites.push(b);
  }
  s.layout = (s.layout ?? 0) + 1;
  w.sync(s);
  w.access(b);
  f.campsRaised = (f.campsRaised || 0) + 1;
  // O destacamento caminha até a obra (cada um para um ponto em volta do núcleo).
  toWork(w, b, r.crew);
  if (note) campNotice(s, f, note, "Destacamento a caminho · ×" + r.crew.length, b);
  return { ok: true, site: b, crew: r.crew };
}
// O destacamento caminha até a obra (cada um para um ponto em volta do núcleo).
function toWork(w, b, crew) {
  crew.forEach((u, i) => {
    // (na guerra saem da frente: largam as ordens de marcha)
    if (u.march != null || u.focus != null || u.mark != null) Object.assign(u, { march: null, focus: null, mark: null });
    command(w, [u], b.slots[(i * 3) % b.slots.length] || b.gate);
    u.camp = b.id;
    u.campWork = true;
  });
}
// 2.0 • Obra de guerra sem ninguém vivo: o rei manda outro destacamento.
export function recrew(w, s, f, b) {
  if (!atWar(s) || b.ready || !b.started || b.hp <= 0) return 0;
  const crew = detachment(w, s, f, b);
  if (crew.length < A.minimo) return 0;
  toWork(w, b, crew);
  return crew.length;
}
// Respostas do rei ao pedido: sempre ditas (não esperam a vez das outras falas).
export function campNotice(s, f, note, text, point) {
  if (f.id !== s.player || !f.heroMode) return;
  note(s, f.id, "Rei · " + text, point ? { x: point.x, z: point.z } : null);
}

// Passo da simulação para os acampamentos de um reino.
export function campStep(w, s, f, enemies, step, note) {
  for (const b of s.sites) {
    if (b.team !== f.id || !isCamp(b)) continue;
    // Destruído: guardas soltos, a área volta a ser livre (as ruínas ficam).
    if (b.destroyed != null && !b.ruinSeen) {
      b.ruinSeen = true;
      for (const u of s.units)
        if (u.camp === b.id || u.tower === b.id) release(w, b, u);
      s.layout = (s.layout ?? 0) + 1;
      w.sync(s);
      continue;
    }
    if (!(b.ready || b.started) || b.hp <= 0) continue;
    const crew = campGuards(s, b);
    // Obra: só avança com soldados do destacamento ao lado do núcleo.
    if (!b.ready) {
      const at = crew.filter((u) => edge(b, u) < A.raioObra && !u.wp && !(u.mode === "attack"));
      for (const u of crew) u.campWork = true;
      if (at.length) {
        b.progress = Math.min(1, b.progress + (step / A.obra) * (1 + A.ajudante * Math.min(3, at.length - 1)));
        b.builders = at.map((u) => u.id);
        if (b.progress >= 1) {
          b.ready = true;
          b.started = false;
          b.builders = [];
          for (const u of crew) u.campWork = false;
          note(s, f.id, "Obra concluída • Acampamento", b);
          if (f.id === s.player && f.heroMode) campNotice(s, f, note, "Acampamento pronto!", b);
          post(w, s, b);
        }
      } else b.builders = [];
      continue;
    }
    // Vigias: até 2 arqueiros sobem à torre; os outros ficam de guarda.
    post(w, s, b);
    // Tiro dos vigias, com alcance ampliado.
    const reach = TORRES.arqueiro.alcance * A.alcanceArqueiro;
    for (const u of sentries(s, b)) {
      u.hp = Math.min(stats[u.kind][0], u.hp + TORRES.cura * step);
      u.cd = Math.max(0, (u.cd || 0) - step);
      if (u.mode === "attack" && s.time - u.hit >= 0.75) u.mode = "idle";
      if (u.cd > 0) continue;
      let t = null,
        near = reach;
      for (const e of enemies) {
        const d = dist(e, u);
        if (e.hp > 0 && d < near) {
          t = e;
          near = d;
        }
      }
      if (!t) continue;
      u.cd = TORRES.arqueiro.recarga;
      u.angle = Math.atan2(t.x - u.x, t.z - u.z);
      u.mode = "attack";
      u.hit = s.time;
      u.swing = (u.swing || 0) + 1;
      if (!t.pirate) {
        militaryActivity(s, f);
        militaryActivity(s, s.teams[t.team]);
      }
      const travel = Math.max(0.25, Math.ceil(near / 7) * 0.25);
      s.strikes.push({
        at: s.time + 0.75 + travel,
        travel,
        from: u.id,
        team: f.id,
        target: t.id,
        hall: false,
        x: u.x,
        z: u.z,
        tx: t.x,
        tz: t.z,
        tower: true,
        d: stats.ar[1] * TORRES.arqueiro.dano * (has(s, f, "ferreiro") ? 1.2 : 1),
      });
    }
    // Guardas: defendem a área e voltam ao posto quando ela fica calma.
    const danger = enemies.some((e) => e.hp > 0 && dist(e, b) < A.guarda);
    let k = 0;
    for (const u of crew) {
      if (u.tower != null) continue;
      const i = k++;
      if (danger || u.focus != null || u.mark != null) continue;
      if (dist(u, b) > A.guarda + 6 && !u.wp && !u.dest) {
        command(w, [u], campPost(w, b, i));
        continue;
      }
      const spot = campPost(w, b, i);
      if (spot && dist(u, spot) > 1.4 && !u.dest && u.mode !== "attack") u.dest = spot;
    }
  }
}
// Sobe até 2 arqueiros do acampamento para o alto da torre de vigia.
function post(w, s, b) {
  const up = sentries(s, b);
  if (up.length >= A.vigias) return;
  for (const u of campGuards(s, b)) {
    if (up.length >= A.vigias) break;
    if (u.kind !== "ar" || u.tower != null || u.wp || edge(b, u) > 3.5) {
      // Arqueiro do acampamento longe da torre: caminha até a porta.
      if (u.kind === "ar" && u.tower == null && !u.dest && !u.focus && edge(b, u) > 3.5 && dist(u, b) < A.guarda + 8)
        u.dest = b.gate;
      continue;
    }
    const n = up.length,
      ox = (n ? 1 : -1) * 0.9;
    Object.assign(u, {
      tower: b.id,
      x: b.x + b.c * ox,
      z: b.z + b.s * ox,
      dest: null,
      wp: null,
      chase: null,
      focus: null,
      mode: "idle",
    });
    delete u.mark;
    up.push(u);
  }
}
function release(w, b, u) {
  if (u.tower === b.id) {
    const p = w.near(b.gate || b);
    delete u.tower;
    Object.assign(u, p, { prevX: p.x, prevZ: p.z, dest: null, wp: null, mode: "idle" });
  }
  delete u.camp;
  delete u.campWork;
}
// Guardas que podem sair como reforço (ficam ao menos A.reforco no acampamento).
export function campRelief(s, f) {
  const out = [];
  for (const b of campsOf(s, f)) {
    if (!b.ready) continue;
    const ground = campGuards(s, b).filter((u) => u.tower == null && !u.relief);
    out.push(...ground.slice(0, Math.max(0, ground.length - A.reforco)));
  }
  return out;
}
// Quem sai do acampamento como reforço deixa de ser guarda.
export function leaveCamp(u) {
  delete u.camp;
  delete u.campWork;
}
// Recuperação: acampamento pronto e de pé perto do ponto.
export const campRest = (s, f, p, r = A.raio) =>
  s.sites.some((b) => b.team === f.id && isCamp(b) && b.ready && b.hp > 0 && dist(b, p) <= r);
// Visão: torre de vigia com +40%; a obra vê 13 m (como as outras obras).
export const campSight = (b) => (b.ready ? TORRES.visao * A.visaoTorre : 13);

// Rei (IA): completa a guarnição, ergue acampamentos (rivais) e ataca
// acampamentos inimigos que estejam à vista e perto do seu exército.
export function kingCamps(w, s, f, army, note) {
  if (s.time % 5 !== 0 || f.dead) return;
  const idle = (u) =>
    soldier(u) &&
    !u.train &&
    !u.escort &&
    u.tower == null &&
    u.toTower == null &&
    u.camp == null &&
    !u.relief &&
    !u.ambush &&
    u.march == null &&
    u.expedition == null &&
    u.focus == null &&
    u.mark == null;
  // Guarnição: completa até 6 com soldados ociosos da aldeia.
  for (const b of campsOf(s, f)) {
    if (!b.ready) continue;
    const want = A.guarnicao - campGuards(s, b).length;
    if (want <= 0 || homeThreat(w, s, f)) continue;
    const spare = army.filter(idle);
    const keep = 4; // a praça nunca fica vazia
    const send = spare
      .sort((a, c) => Number(c.kind === "ar") - Number(a.kind === "ar") || dist(a, b) - dist(c, b))
      .slice(0, Math.max(0, Math.min(want, spare.length - keep)));
    send.forEach((u, i) => {
      command(w, [u], campPost(w, b, campGuards(s, b).length + i));
      u.camp = b.id;
    });
  }
  // Ataque a acampamento inimigo visível perto do exército (rivais).
  if (f.auto && f.id !== s.player && s.time % 10 === 0) {
    const lights = sources(s, f.id);
    const target = s.sites.find(
      (b) =>
        isCamp(b) &&
        b.team !== f.id &&
        campStanding(b) &&
        inSight(lights, b) &&
        army.filter((u) => idle(u) && dist(u, b) < A.ia.ataque).length >= 4,
    );
    if (target) {
      const group = army.filter((u) => idle(u) && dist(u, target) < A.ia.ataque);
      command(w, group, target.gate);
      for (const [i, u] of group.entries()) {
        u.focus = target.id;
        u.dest = target.slots[i % target.slots.length] || target.gate;
      }
    }
  }
  // Rivais erguem seus próprios acampamentos, com as mesmas regras.
  if (
    f.id === s.player ||
    !f.auto ||
    s.time < A.ia.inicio ||
    campsOf(s, f).length >= A.ia.max[s.difficulty ?? 0] ||
    campsOf(s, f).some((b) => !b.ready) ||
    army.filter(idle).length < A.ia.exercito ||
    f.stock.some((n, i) => n < A.custo[i] + A.ia.folga)
  )
    return;
  const home = w.towns[f.id],
    rivals = s.teams.filter((t) => t !== f && !t.dead);
  if (!rivals.length) return;
  const target = rivals.map((t) => w.towns[t.id]).sort((a, b) => dist(a, home) - dist(b, home))[0];
  const n = campsOf(s, f).length,
    k = A.ia.distancia + n * 30,
    len = dist(target, home) || 1;
  const side = n % 2 ? 0.35 : 0;
  const dx = (target.x - home.x) / len,
    dz = (target.z - home.z) / len;
  requestCamp(w, s, f, {
    x: home.x + dx * k - dz * side * k,
    z: home.z + dz * k + dx * side * k,
  });
}
// Proteção dos vigias no alto: mesma regra das torres.
export const sheltered = (s, u) => u.tower != null && isCamp(s.sites[u.tower]);
