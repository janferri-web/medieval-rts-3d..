import { combatUnits } from "./pirates.js";
// Escolta tática (melhoria 2): cinco ordens simples, formação por função e
// adaptação a passagens estreitas. A escolha vem do menu radial do botão
// "Escolta"; a simulação só guarda `f.escortOrder` e as marcas nas tropas.
import { ESCOLTA } from "./config/melhorias.js";
import { dist } from "./world.js";
import { champion, command, destructible, siege } from "./game.js";
import { inSight, sources } from "./sight.js";
import {
  setAmbush,
  leaveBrush,
  intercept,
  concealment,
  ambushSlot,
} from "./ambush.js";
import { fieldsFor } from "./groves.js";
import { announced } from "./dragon.js";

export const orders = ["proteger", "focar", "emboscar", "recuar", "manter"];
export const orderLabel = {
  proteger: "Proteger",
  focar: "Focar",
  emboscar: "Emboscar",
  recuar: "Recuar",
  manter: "Manter",
};
export const orderIcon = {
  proteger: "shield",
  focar: "aim",
  emboscar: "brush",
  recuar: "boots",
  manter: "flag",
};
const role = (k) =>
  k === "ar" ? "rear" : k === "lc" || k === "hc" || k === "ha" ? "flank" : "front";
// Infantaria à frente, arqueiros atrás, cavalaria nos flancos.
// Deslocamento lateral e longitudinal em metros. Duas fileiras desencontradas.
const slots = {
  front: [
    [-2.1, 4.6],
    [2.1, 4.6],
    [0, 7.5],
    [-4.2, 7.5],
    [4.2, 7.5],
    [0, 10.5],
  ],
  rear: [
    [-2.3, -5.6],
    [2.3, -5.6],
    [0, -8.6],
    [-4.5, -8.6],
    [4.5, -8.6],
    [0, -11.5],
  ],
  flank: [
    [-6.6, 0],
    [6.6, 0],
    [-7.2, -4.7],
    [7.2, -4.7],
    [-7.2, 4.7],
    [7.2, 4.7],
  ],
};
export const escortOrder = (f) => f.escortOrder?.kind || "proteger";
export const escorts = (s, f) =>
  s.units.filter((u) => u.team === f.id && u.hp > 0 && u.escort);

// Rumo da formação: segue o deslocamento do herói com giro limitado, para
// que uma curva fechada não faça a escolta inteira trocar de lado de uma vez.
function heading(f, h) {
  const last = f.escortTrack;
  let goal = f.escortHeading ?? h.angle ?? 0;
  if (last && dist(last, h) > 0.3) goal = Math.atan2(h.x - last.x, h.z - last.z);
  if (!last || dist(last, h) > 0.3) f.escortTrack = { x: h.x, z: h.z };
  const cur = f.escortHeading ?? goal;
  const d = Math.atan2(Math.sin(goal - cur), Math.cos(goal - cur));
  const turn = Math.max(-ESCOLTA.giro, Math.min(ESCOLTA.giro, d));
  f.escortHeading = cur + turn;
  return f.escortHeading;
}
// Posições da formação em volta de `c`. Se alguma posição cair em parede,
// água ou atrás de obstáculo (ponte, mata, desfiladeiro), a escolta passa a
// andar em coluna atrás do centro.
export function formationSlots(w, c, angle, group) {
  const ordered = [...group].sort(
    (a, b) =>
      ["front", "rear", "flank"].indexOf(role(a.kind)) -
        ["front", "rear", "flank"].indexOf(role(b.kind)) || a.id - b.id,
  );
  const used = { front: 0, rear: 0, flank: 0 };
  const out = new Map();
  let narrow = false;
  for (const u of ordered) {
    const r = role(u.kind),
      [side, ahead] = slots[r][used[r]++ % 6];
    const q = {
      x: c.x + side * Math.cos(angle) + ahead * Math.sin(angle),
      z: c.z - side * Math.sin(angle) + ahead * Math.cos(angle),
    };
    if (!w.free(q.x, q.z) || !w.clearLine(c, q)) narrow = true;
    out.set(u, q);
  }
  if (narrow)
    ordered.forEach((u, k) => {
      const rad = 4 + 3.3 * k;
      out.set(u, {
        x: c.x - rad * Math.sin(angle),
        z: c.z - rad * Math.cos(angle),
      });
    });
  const placed = [];
  for (const [u, q] of out) {
    let point = w.near(q);
    const fits = (p) =>
      p && dist(p, c) >= 3.5 && placed.every((a) => dist(p, a) >= 2.7);
    if (!fits(point)) {
      for (let i = 0; i < 18 && !fits(point); i++) {
        const a = 2.4 * i,
          r = 2 + Math.floor(i / 6) * 2;
        point = w.near({ x: q.x + Math.sin(a) * r, z: q.z + Math.cos(a) * r });
      }
    }
    if (point) placed.push(point);
    out.set(u, point);
  }
  out.narrow = narrow;
  return out;
}

const visibleTo = (s, f) => {
  const lights = sources(s, f.id);
  return (p) => inSight(lights, p);
};
// Alvo do "Focar": o marcado pelo herói ou o hostil visível mais próximo à
// frente dele (unidade, criatura anunciada ou edifício).
export function focusTarget(s, f, h) {
  const seen = visibleTo(s, f);
  const range = ESCOLTA.focoAlcance;
  const facing = h.angle ?? 0;
  const score = (p, d) => {
    const a = Math.atan2(p.x - h.x, p.z - h.z);
    const off = Math.abs(Math.atan2(Math.sin(a - facing), Math.cos(a - facing)));
    return d + off * 4;
  };
  if (h.mark != null) {
    const u = combatUnits(s).find((u) => u.id === h.mark && u.hp > 0 && u.team !== f.id);
    if (u && seen(u)) return { unit: u.id, title: "inimigo", p: u };
  }
  let best = null,
    bestScore = Infinity;
  for (const u of combatUnits(s)) {
    if (u.team === f.id || u.hp <= 0) continue;
    const d = dist(u, h);
    if (d > range || !seen(u)) continue;
    const sc = score(u, d) + (u.kind === "w" ? 12 : 0);
    if (sc < bestScore) {
      bestScore = sc;
      best = { unit: u.id, title: u.kind === "hero" ? "herói" : "inimigo", p: u };
    }
  }
  for (const e of s.events || []) {
    const g = e.guard;
    if (!g || g.hp <= 0 || !announced(s, e) || e.owner >= 0) continue;
    const d = dist(g, h);
    if (d > range || !seen(g)) continue;
    const sc = score(g, d);
    if (sc < bestScore) {
      bestScore = sc;
      best = { event: e.index, title: "criatura", p: g };
    }
  }
  for (const b of s.sites) {
    if (b.team === f.id || b.team < 0 || !destructible(b)) continue;
    const d = dist(b, h);
    if (d > range || !seen(b)) continue;
    const sc = score(b, d) + 6;
    if (sc < bestScore) {
      bestScore = sc;
      best = { site: b.id, title: "edifício", p: b };
    }
  }
  return best;
}
// Ponto aliado seguro: edifício próprio mais próximo sem rival visível perto.
export function safePoint(w, s, f, from) {
  const seen = visibleTo(s, f);
  const enemies = s.units.filter(
    (u) => u.team !== f.id && u.hp > 0 && u.kind !== "w" && seen(u),
  );
  const danger = (p) =>
    enemies.some((e) => dist(e, p) < ESCOLTA.recuoSeguro) ? 1 : 0;
  let best = null,
    bestScore = Infinity;
  for (const b of s.sites) {
    if (b.team !== f.id || b.hp <= 0 || !(b.ready || b.type === "salao")) continue;
    const sc = dist(from, b) + danger(b) * 400;
    if (sc < bestScore) {
      bestScore = sc;
      best = b.gate || b;
    }
  }
  return best ? w.near(best) : w.near(w.towns[f.id]);
}
function clearUnit(u) {
  leaveBrush(u);
  delete u.quiet;
  delete u.hold;
  delete u.mark;
  u.focus = null;
  u.expedition = null;
}
// Troca a ordem ativa. Devolve o texto do aviso (ou um motivo da recusa).
export function setOrder(w, s, kind, f = s.teams[s.player]) {
  const h = champion(s, f);
  if (!f.heroMode || !h || s.winner != null) return { ok: false, msg: "Herói indisponível" };
  const group = escorts(s, f);
  if (!orders.includes(kind)) return { ok: false, msg: "Ordem inválida" };
  if (!group.length) return { ok: false, msg: "Sem escolta" };
  const current = escortOrder(f);
  // Emboscada armada: escolher "Emboscar" de novo dispara o ataque.
  if (kind === "emboscar" && current === "emboscar" && group.some((u) => u.ambush)) {
    const seen = visibleTo(s, f);
    let target = null,
      near = ESCOLTA.disparo;
    for (const e of combatUnits(s)) {
      if (e.team === f.id || e.hp <= 0 || e.kind === "w" || !seen(e)) continue;
      for (const u of group) {
        const d = dist(u, e);
        if (d < near) {
          near = d;
          target = e;
        }
      }
    }
    for (const u of group) if (u.ambush) intercept(s, u, target);
    f.escortOrder = { kind: "proteger", since: s.time };
    f.intercepts = (f.intercepts || 0) + (target ? 1 : 0);
    return { ok: true, msg: target ? "Emboscada iniciada!" : "Emboscada desfeita · Proteger" };
  }
  let order = { kind, since: s.time },
    msg;
  if (kind === "focar") {
    const t = focusTarget(s, f, h);
    if (!t) return { ok: false, msg: "Sem alvo visível" };
    order = { ...order, unit: t.unit, site: t.site, event: t.event };
    msg = "Focar · " + t.title;
  } else if (kind === "emboscar") {
    let b = null,
      near = ESCOLTA.emboscadaBusca;
    const seen = visibleTo(s, f);
    const foes = s.units.filter((u) => u.team !== f.id && u.hp > 0 && u.kind !== "w" && seen(u));
    for (const c of fieldsFor(s)) {
      const d = dist(c, h);
      if (d < near && !foes.some((e) => dist(e, c) < 9)) {
        near = d;
        b = c;
      }
    }
    if (!b) return { ok: false, msg: "Sem capim por perto" };
    for (const u of group) clearUnit(u);
    const n = setAmbush(w, s, f, group, b, command, false, false);
    if (!n) return { ok: false, msg: "Capim ocupado" };
    order.brush = b.id;
    msg = "Emboscar · " + n + " no capim";
  } else if (kind === "recuar") {
    const c = centroid(group);
    const p = safePoint(w, s, f, c);
    if (!p) return { ok: false, msg: "Sem posição segura" };
    order.point = { x: p.x, z: p.z };
    msg = "Recuar";
  } else if (kind === "manter") {
    order.point = { x: h.x, z: h.z };
    order.angle = f.escortHeading ?? h.angle ?? 0;
    msg = "Manter posição";
  } else msg = "Proteger";
  if (kind !== "emboscar") for (const u of group) clearUnit(u);
  if (kind === "recuar")
    group.forEach((u, i) => {
      const r = 1.5 * Math.sqrt(i);
      command(w, [u], { x: order.point.x + Math.cos(i * 2.4) * r, z: order.point.z + Math.sin(i * 2.4) * r });
      u.withdraw = true;
    });
  f.escortOrder = order;
  (f.orderCount ??= {})[kind] = (f.orderCount[kind] || 0) + 1;
  return { ok: true, msg };
}
const centroid = (g) => ({
  x: g.reduce((a, u) => a + u.x, 0) / g.length,
  z: g.reduce((a, u) => a + u.z, 0) / g.length,
});
function place(u, q) {
  if (!q) return;
  if (dist(u, q) < .65) u.dest = u.wp = null;
  else if (!u.dest || dist(u.dest, q) > .9) {
    u.dest = q;
    u.wp = null;
  }
}
// Volta à ordem segura (Proteger) com um aviso curto.
function fallback(s, f, note, text, at) {
  f.escortOrder = { kind: "proteger", since: s.time };
  for (const u of escorts(s, f)) clearUnit(u);
  if (note) note(s, f.id, "Escolta · " + text + " · Proteger", at);
}
// Um passo da escolta (a cada tique da simulação).
export function escortStep(w, s, f, list, note) {
  const h = champion(s, f);
  if (!h || !f.escortRequested) return;
  const group = list.filter((u) => u.escort && u.hp > 0);
  if (!group.length) return;
  const order = f.escortOrder || { kind: "proteger" };
  const seen = visibleTo(s, f);
  if (order.kind === "focar") {
    let t = null;
    if (order.unit != null) t = combatUnits(s).find((u) => u.id === order.unit && u.hp > 0);
    else if (order.site != null) t = destructible(s.sites[order.site]) ? s.sites[order.site] : null;
    else if (order.event != null) {
      const e = s.events[order.event];
      t = e?.guard?.hp > 0 && e.owner < 0 ? e.guard : null;
    }
    if (!t) return fallback(s, f, note, "Alvo abatido", h);
    if (!seen(t)) return fallback(s, f, note, "Alvo perdido", h);
    for (const [i, u] of group.entries()) {
      if (u.evading > s.time) continue;
      if (order.unit != null) {
        if (u.mark !== t.id) {
          u.mark = t.id;
          u.focus = null;
          u.withdraw = false;
          u.dest = u.wp = null;
        }
      } else if (order.site != null) {
        if (u.focus !== t.id) siege(w, s, [u], t);
      } else if (u.expedition !== order.event) {
        command(w, [u], t);
        u.expedition = order.event;
        u.dest = w.near({ x: t.x + Math.sin(i * 1.05) * 4.5, z: t.z + Math.cos(i * 1.05) * 4.5 });
      }
    }
    return;
  }
  if (order.kind === "emboscar") {
    const b = fieldsFor(s).find((c) => c.id === order.brush);
    if (!b) return fallback(s, f, note, "Capim perdido", h);
    const hidden = group.filter((u) => u.ambush);
    // Recrutas que chegam depois também entram no capim, se houver vaga.
    const late = group.filter((u) => !u.ambush && !u.intercept && !(s.time - u.hit < 3));
    if (late.length && hidden.length && s.time % 1 === 0)
      setAmbush(w, s, f, late, b, command, false, false);
    if (!group.some((u) => u.ambush)) {
      // Disparada (ou desfeita): a escolta volta a proteger o herói.
      f.escortOrder = { kind: "proteger", since: s.time };
    }
    return;
  }
  if (order.kind === "recuar") {
    if (group.every((u) => !u.dest || dist(u, order.point) < ESCOLTA.manter)) {
      f.escortOrder = {
        kind: "manter",
        since: s.time,
        point: order.point,
        angle: Math.atan2(order.point.x - h.x, order.point.z - h.z),
      };
      if (note) note(s, f.id, "Escolta · Recuo concluído · Manter", order.point);
    } else
      for (const u of group)
        if (!u.dest && dist(u, order.point) > 3.5) {
          command(w, [u], order.point);
          u.withdraw = true;
        }
    return;
  }
  if (order.kind === "manter") {
    const at = formationSlots(w, order.point, order.angle || 0, group);
    for (const u of group) {
      if (u.evading > s.time) continue;
      if (dist(u, order.point) > ESCOLTA.manter + 5) {
        if (!u.withdraw || !u.dest) command(w, [u], at.get(u) || order.point);
        u.withdraw = true;
        continue;
      }
      u.withdraw = false;
      u.hold = order.point;
      // Fica na área: só sai do lugar para combater quem entrar nela.
      const threat = combatUnits(s).some(
        (e) =>
          e.team !== f.id && e.hp > 0 && dist(e, order.point) < ESCOLTA.manter && seen(e),
      );
      if (!threat) place(u, at.get(u));
      else u.dest = u.wp = null;
    }
    return;
  }
  // Proteger.
  const angle = heading(f, h);
  const cover = concealment(h, s.time, fieldsFor(s));
  const at = cover ? null : formationSlots(w, h, angle, group);
  f.escortNarrow = !!at?.narrow;
  // Ameaça mais próxima do herói: a escolta intercepta, sem passar da coleira.
  let threat = null,
    near = ESCOLTA.interceptar;
  if (!cover)
    for (const e of combatUnits(s)) {
      if (e.team === f.id || e.hp <= 0 || e.kind === "w") continue;
      const d = dist(e, h);
      if (d < near && seen(e)) {
        near = d;
        threat = e;
      }
    }
  group.forEach((u, index) => {
    if (u.evading > s.time) return;
    const gap = dist(h, u);
    const slot = cover ? w.near(ambushSlot(cover, index % 6)) : at.get(u);
    if (slot && gap > ESCOLTA.coleira && dist(u,slot)>3) {
      if (!u.rejoin || !u.dest || dist(slot, u.dest) > 2) {
        command(w, [u], slot);
        u.rejoin = true;
      }
      u.withdraw = true;
      delete u.intercept;
      return;
    }
    u.rejoin = false;
    u.withdraw = false;
    // Herói escondido no capim: a escolta entra no mesmo capim e fica quieta,
    // para não denunciar a posição antes da hora.
    if (cover) {
      u.quiet = true;
      delete u.mark;
      delete u.intercept;
      place(u, w.near(ambushSlot(cover, index % 6)));
      return;
    }
    delete u.quiet;
    if (h.mark != null) u.mark = h.mark;
    else delete u.mark;
    u.expedition = h.expedition;
    const b = s.sites[h.focus];
    if (destructible(b)) {
      if (u.focus !== h.focus) {
        u.wp = null;
        u.focus = h.focus;
        u.dest = b.slots[index + 1] || b.gate;
      }
      return;
    }
    u.focus = null;
    if (threat && !u.intercept && h.mark == null) {
      u.intercept = { id: threat.id, until: s.time + 3 };
      u.dest = u.wp = null;
      return;
    }
    if (u.intercept) return;
    place(u, at.get(u));
  });
}

// Desvia da posição atual do líder e dos companheiros no caminho até as vagas.
// Só a escolta corrige a trajetória, sem empurrar o herói ou exceder o passo.
export function spaceEscort(w, s, f, pace, step) {
  const h = champion(s, f);
  if (!h) return;
  const group = escorts(s, f);
  for (const u of group) {
    if (u.withdraw && !u.rejoin) continue;
    if (
      u.ambush ||
      u.quiet ||
      u.tower != null ||
      u.stun > s.time ||
      u.prevX == null
    )
      continue;
    const prev = { x: u.prevX, z: u.prevZ };
    const horse = role(u.kind) === "flank";
    const gap = (other) =>
      other === h
        ? horse
          ? 3.8
          : 3.1
        : 2.2 + (horse ? 0.65 : 0) + (role(other.kind) === "flank" ? 0.65 : 0);
    const near = [h, ...group].filter(
      (a) => a !== u && dist(u, a) < gap(a) + 0.3,
    );
    if (!near.length) continue;
    const max = pace(s, u) * step;
    const score = (p) => {
      let value = dist(p, u) * 0.5 + (u.dest ? dist(p, u.dest) * 0.28 : 0);
      for (const a of near) {
        const lost = Math.max(0, gap(a) - dist(p, a));
        value += lost * lost * (a === h ? 12 : 3);
      }
      return value;
    };
    let best = dist(prev, u) <= max + 0.001 ? u : prev;
    let cost = score(best);
    if (near.every((a) => dist(u, a) >= gap(a)) && best === u) continue;
    const angle = Math.atan2(u.z - prev.z, u.x - prev.x);
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const theta = angle + (k * Math.PI) / 6;
      for (const r of [max, max * 0.5]) {
        const p = {
          x: prev.x + r * Math.cos(theta),
          z: prev.z + r * Math.sin(theta),
        };
        const v = score(p);
        if (v < cost && w.clearLine(prev, p)) {
          best = p;
          cost = v;
        }
      }
    }
    if (best !== u) {
      if (u.mode !== "attack" && dist(prev, best) > 0.05) {
        u.mode = "walk";
        u.angle = Math.atan2(best.x - prev.x, best.z - prev.z);
      }
      Object.assign(u, best);
      u.wp = null;
    }
  }
}
