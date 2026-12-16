import { GEMAS as G } from "./config/melhorias.js";
import { hallHP } from "./conquest.js";
import { dist } from "./world.js";
import { hallOf } from "./recall.js";
import { gemLabel, gemRank, gemLimit } from "./gemPower.js";
import { inSight } from "./sight.js";

export const onGround = (g) => g.carrier == null && g.returnAt == null;
export const cargo = (s, h) =>
  h?.kind === "hero" && !h.water
    ? (s.gems || []).filter((g) => g.carrier === h.id)
    : [];
const alive = (s, h) =>
  h.kind === "hero" &&
  h.hp > 0 &&
  !h.water &&
  !h.train &&
  h.tower == null &&
  !s.teams[h.team].dead;

// Uma fronteira por par de aldeias. Pontos calibrados com a malha navegável
// da ilha, fora dos covis e das três caldeiras possíveis. Rodízio por partida.
const passes = [
  { x: -46, z: 27 }, // Aurora e Areia
  { x: 0, z: -67 }, // Areia e Falcão
  { x: 44, z: 26 }, // Falcão e Aurora
];
// 2.0 • O mapa de Valdória traz as próprias passagens (mapa.json: passagens).
const islandPasses = passes.map((p) => ({ ...p }));
export function setPasses(list = islandPasses) {
  if (!Array.isArray(list) || list.length !== 3) list = islandPasses;
  passes.splice(0, 3, ...list.map((p) => ({ x: p.x, z: p.z })));
}
function syncCarriers(s) {
  for (const f of s.teams) f.gemMask = 0;
  for (const g of s.gems)
    if (g.carrier != null && g.owner != null)
      s.teams[g.owner].gemMask |= 1 << g.i;
}
export function seedGems(w, s) {
  if (s.gems && s.gemLayout === 2) return;
  s.gems ??= G.tipos.map((_, i) => ({ i }));
  for (const g of s.gems) {
    const p = passes[(g.i + ((s.seed ?? 0) >>> 0)) % 3];
    g.origin = w.near(p) || { ...p };
    // Preserva carga, quedas, entregas, e o relógio de reaparecimento.
    if (onGround(g) && !g.dropped) Object.assign(g, g.origin);
  }
  s.gemLayout = 2;
  syncCarriers(s);
}

// Os heróis rivais podem buscar as jazidas conhecidas e só perseguem
// pedras derrubadas que realmente veem. Nunca consultam o portador oculto.
export function gemGoal(s, f, h, lights) {
  if (cargo(s, h).length) return hallOf(s, f)?.gate;
  const candidates = s.gems.filter(
    (g) =>
      onGround(g) &&
      (g.dropped
        ? inSight(lights, g)
        : dist(h, g) < 48 || (s.time >= 95 && dist(h, g) < 215)),
  );
  return candidates.sort((a, b) => dist(a, h) - dist(b, h))[0];
}

export function gemStep(w, s, note) {
  const heroes = s.units.filter((u) => alive(s, u));
  for (const g of s.gems) {
    const kind = G.tipos[g.i];
    if (g.returnAt != null) {
      if (s.time < g.returnAt) continue;
      delete g.returnAt;
      Object.assign(g, w.near(g.origin));
    }
    let h = heroes.find((u) => u.id === g.carrier);
    if (g.carrier != null && !h) {
      const fallen = s.units.find((u) => u.id === g.carrier) || g;
      const a = (g.i * Math.PI * 2) / 3;
      const q = w.near({
        x: fallen.x + Math.sin(a) * 1.55,
        z: fallen.z + Math.cos(a) * 1.55,
      });
      const drop =
        q && dist(q, fallen) < 2.5 && w.clearLine(fallen, q)
          ? q
          : w.near(fallen);
      Object.assign(g, drop || g.origin, {
        dropped: true,
        freeAt: s.time + G.queda,
      });
      note(s, g.owner, kind.nome + " caiu no campo", g);
      delete g.owner;
      delete g.carrier;
      continue;
    }
    if (!h) {
      if (s.time < g.freeAt) continue;
      // Resolver a disputa em conjunto evita favorecer o primeiro reino do tick.
      h = heroes
        .filter((u) => dist(u, g) <= G.coleta && w.clearLine(u, g))
        .sort(
          (a, b) =>
            dist(a, g) - dist(b, g) ||
            ((a.team + s.seed + g.i) % 3) - ((b.team + s.seed + g.i) % 3),
        )[0];
      if (!h) continue;
      g.carrier = h.id;
      g.owner = h.team;
      delete g.dropped;
      delete g.freeAt;
      note(
        s,
        h.team,
        kind.nome +
          " · " +
          gemLabel(
            { gemDeliveries: s.teams[h.team].gemDeliveries, gemMask: 1 << g.i },
            g.i,
          ),
        hallOf(s, s.teams[h.team]),
      );
    }
    g.x = h.x;
    g.z = h.z;
    const f = s.teams[h.team],
      hall = hallOf(s, f);
    if (!hall || dist(h, hall.gate) > G.entrega) continue;
    kind.renda.forEach((v, i) => (f.stock[i] += v));
    if (kind.reparo) hall.hp = Math.max(hall.hp, Math.min(hall.maxHp || hallHP, hall.hp + kind.reparo));
    const deliveries = (f.gemDeliveries ??= [0, 0, 0]);
    deliveries[g.i]++;
    delete g.carrier;
    delete g.owner;
    g.returnAt = s.time + G.retorno;
    const rank = gemRank(f, g.i);
    note(
      s,
      h.team,
      kind.nome +
        (deliveries[g.i] <= gemLimit ? " " + rank + "/" + gemLimit : "") +
        " · " +
        kind.bonus,
      hall,
    );
  }
  syncCarriers(s);
}
