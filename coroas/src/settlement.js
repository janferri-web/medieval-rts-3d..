import { combatUnits } from "./pirates.js";
import { cell, point, edge, dist } from "./world.js";
import { fieldsFor } from "./groves.js";

// A grade do reino do jogador passa a usar somente obras, estruturas e ruínas.
export function openTown(w, s) {
  s.layout ??= 0;
  w.sync(s);
}
export function available(s, f, k) {
  // Torres de campo destruídas ficam em ruínas; não viram lote da aldeia.
  return s.sites.find(
    (b) => b.team === f.id && b.type === k && !b.started && !b.ready && !b.field,
  );
}
export function design(w, s, f, k, p, turn = 0) {
  const ref = w.sites.find((b) => b.team === f.id && b.type === k);
  if (
    !ref ||
    !["lavoura", "casa", "quartel", "estabulo", "ferreiro", "torre"].includes(k)
  )
    return null;
  const slot = available(s, f, k);
  if (!slot && k !== "lavoura") return null;
  const yaw = ref.yaw + (turn * Math.PI) / 2;
  const b = {
    team: f.id,
    type: k,
    id: slot?.id ?? s.sites.length,
    x: Math.round(p.x),
    z: Math.round(p.z),
    w: ref.w,
    d: ref.d,
    yaw,
    s: Math.sin(yaw),
    c: Math.cos(yaw),
  };
  return b;
}
// `field`: torre erguida em campo aberto (herói ou rei), longe da aldeia.
export function obstruction(w, s, b, field = false) {
  if (!b || !Number.isFinite(b.x + b.z)) return "Escolha o local";
  const town = w.towns[b.team];
  if (!field && dist(b, town) > 112) return "Fora da aldeia";
  if (
    field &&
    s.sites.some(
      (h) => h.type === "salao" && h.team !== b.team && dist(b, h) < field,
    )
  )
    return "Perto do rival";
  if (edge(b, town) < 9.5) return "Praça reservada";
  if (combatUnits(s).some((u) => u.hp > 0 && edge(b, u) < 2))
    return "Unidade no local";
  if (
    s.gems?.some(g=>edge(b,g.origin)<4 || (g.dropped && edge(b,g)<3)) ||
    s.events.some((e) => edge(b, e) < 13) ||
    fieldsFor(s).some((q) => edge(b, q) < 9)
  )
    return "Área reservada";
  // Uma faixa contínua de terreno livre permite contornar a obra de todos os lados.
  const r = Math.ceil(Math.hypot(b.w, b.d) / 2 + 3),
    h = w.h(b.x, b.z);
  for (let x = b.x - r; x <= b.x + r; x++)
    for (let z = b.z - r; z <= b.z + r; z++) {
      const d = edge(b, { x, z });
      if (d >= 3) continue;
      if (!w.free(x, z)) return "Área ocupada";
      if (d < 0.8) {
        const i = cell(x, z);
        if (w.road[i] > 135) return "Deixe a via livre";
        if (Math.abs(w.height[i] - h) > 0.58) return "Terreno inclinado";
      }
    }
  for (const a of s.sites)
    if (
      (a.ready || a.started || a.destroyed != null) &&
      a.slots.some((t) => edge(b, t) < 1.8)
    )
      return "Acesso bloqueado";
  if (s.units.some((u) => u.treeSpot && edge(b, u.treeSpot) < 1.8))
    return "Área de coleta";
  return "";
}
export function suggest(w, s, f, k, focus) {
  const base =
    available(s, f, k) || w.sites.find((b) => b.team === f.id && b.type === k);
  if (!base) return null;
  const origin = w.towns[f.id];
  if (focus && dist(focus, origin) <= 112) {
    for (let r = 0; r <= 32; r += 4)
      for (let a = 0; a < 2 * Math.PI; a += 4 / Math.max(0.5, r)) {
        const b = design(w, s, f, k, {
          x: focus.x + r * Math.cos(a),
          z: focus.z + r * Math.sin(a),
        });
        if (!b || !obstruction(w, s, b)) return b;
      }
  }
  for (const q of [base, origin]) {
    const b = design(w, s, f, k, q);
    if (!b || !obstruction(w, s, b)) return b;
  }
  for (let r = 14; r <= 105; r += 4) {
    for (let a = 0; a < 2 * Math.PI; a += 4 / r) {
      const b = design(w, s, f, k, {
        x: origin.x + r * Math.cos(a),
        z: origin.z + r * Math.sin(a),
      });
      if (!obstruction(w, s, b)) return b;
    }
  }
  return null;
}

// Busque pontos livres junto ao tronco selecionado, sem cortar caminho por outras árvores.
export function lumberSpots(w, s, tree, n) {
  const { x, z } = tree,
    out = [];
  const occupied = s.units.filter((u) => u.treeSpot).map((u) => u.treeSpot);
  const candidates = [];
  const radius = tree.grove ? 12 : 8;
  for (let i = -radius; i <= radius; i++)
    for (let j = -radius; j <= radius; j++) {
      const p = point(cell(x + i, z + j));
      if (w.free(p.x, p.z) && dist(tree, p) <= radius) candidates.push(p);
    }
  candidates.sort((a, b) => dist(a, tree) - dist(b, tree));
  for (const p of candidates) {
    if (
      occupied.some((q) => dist(q, p) < 1.24) ||
      out.some((q) => dist(q, p) < 1.24)
    )
      continue;
    out.push(p);
    if (out.length === n) break;
  }
  return out;
}
