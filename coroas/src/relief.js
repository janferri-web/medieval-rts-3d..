import { campRelief, leaveCamp } from "./camps.js";
import { dist } from "./world.js";
import { homeThreat, guards, candidates, outstanding, halt } from "./pilot.js";
import {
  champion,
  workers,
  recruit,
  price,
  command,
  opening,
  stats,
  has,
} from "./game.js";
import { reserve } from "./conquest.js";
import { life } from "./legacy.js";
import { inSight, sources } from "./sight.js";

// Uma fala por vez. Só uma mudança de risco justifica interromper o silêncio.
export function royalNotice(s, f, note, kind, text, point, wait) {
  if (f.id !== s.player || !f.heroMode || f.dead || s.winner != null)
    return false;
  const voice = (f.royalVoice ??= {});
  const correction = kind === "help" && voice.last === "retreat";
  const gap = correction || kind === "home" ? 5 : 18;
  if (
    s.time < (voice.at ?? -Infinity) + gap ||
    (!correction && s.time < (voice[kind] ?? 0))
  )
    return false;
  voice.at = s.time;
  voice.last = kind;
  voice[kind] = s.time + (wait ?? (kind === "help" ? 32 : 60));
  note(s, f.id, "Rei · " + text, point);
  return true;
}

// As marchas planejadas têm fala própria e curta: estrada • soldados • prazo.
export function marchNotice(s, f, note, text, point) {
  if (f.id !== s.player || !f.heroMode || f.dead || s.winner != null)
    return false;
  const voice = (f.royalVoice ??= {});
  voice.at = s.time;
  voice.last = "march";
  note(s, f.id, "Rei · Marcha · " + text, point ? { x: point.x, z: point.z } : null);
  return true;
}
// Reavalia o combate a cada segundo. Os destacamentos são tropas do reino
// com ordens temporárias. Não integram os seis lugares da escolta.
export function royalSupport(w, s, f, note) {
  if (s.time % 1 !== 0 || f.dead || !f.heroMode) return;
  const team = s.units.filter(
    (u) => u.team === f.id && u.hp > 0 && u.kind !== "w",
  );
  const hero = champion(s, f),
    danger = homeThreat(w, s, f);
  const detach = team.filter((u) => u.relief);
  for (const u of detach) {
    const r = u.relief,
      lead = team.find((t) => t.id === r.lead);
    if (danger || !lead || s.time >= r.until || lead.evading > s.time) {
      delete u.relief;
      halt(u);
      if (danger) command(w, [u], danger);
      continue;
    }
    if (u.evading > s.time || u.mode === "attack") continue;
    if (!r.patrol && dist(u, lead) > 8 && (!u.dest || dist(u.dest, lead) > 5))
      command(w, [u], lead);
  }
  if (danger) {
    f.supportState = "Defesa da praça";
    return;
  }
  if (s.time < (f.nextSupport || 0)) return;
  const lights = sources(s, f.id);
  const rivals = s.units.filter(
    (u) => u.team !== f.id && u.kind !== "w" && u.hp > 0 && inSight(lights, u),
  );
  const anchors = [
    hero,
    ...team.filter(
      (u) => u !== hero && !u.relief && !u.ambush && s.time - u.hurt < 6,
    ),
  ].filter(Boolean);
  let best;
  for (const a of anchors) {
    const allies = team.filter((u) => dist(a, u) < 18);
    const enemies = rivals.filter((t) => dist(t, a) < 24);
    if (!enemies.length) continue;
    const wounded = allies.filter(
      (u) =>
        u.hp < 0.73 * (u.kind === "hero" ? life(f) : stats[u.kind][0]) &&
        s.time - u.hurt < 8,
    );
    const active = allies.some(
      (u) =>
        s.time - u.hurt < 6 ||
        s.time - u.hit < 6 ||
        enemies.some((t) => dist(t, u) < 10),
    );
    if (
      !active ||
      (!wounded.length && enemies.length < Math.max(2, allies.length))
    )
      continue;
    if (
      team.some(
        (u) =>
          u.relief &&
          !u.relief.patrol &&
          dist(a, u) > 18 &&
          allies.some((t) => t.id === u.relief.lead),
      )
    )
      continue;
    const score =
      enemies.length -
      allies.length +
      2 * wounded.length +
      (a === hero ? 2 : 0);
    if (!best || score > best.score)
      best = {
        a,
        score,
        need: Math.min(
          5,
          Math.max(2, enemies.length - allies.length + 2 + wounded.length),
        ),
      };
  }
  // As ondas periódicas deram lugar às marchas planejadas (march.js).
  if (!best) return;
  const group = best?.a || hero;
  if (!group) return;
  const missing = outstanding(f, guards(s, f));
  // 1.19: o acampamento é ponto de reunião — seus guardas (menos 2) entram
  // na lista e, por estarem mais perto, saem primeiro.
  const free = [...candidates(w, s, f), ...campRelief(s, f)]
    .filter((u) => {
      const i = missing.indexOf(u.kind);
      if (i >= 0) {
        missing.splice(i, 1);
        return false;
      }
      return dist(u, group) > 18 || dist(u, w.towns[f.id]) < 20;
    })
    .sort((a, b) => dist(a, group) - dist(b, group));
  const limit = best.need;
  // Preserve a guarnição da praça. Uma emergência pode chamar um único reforço.
  const count = Math.max(0, free.length - 1);
  let squad = free.slice(0, Math.min(limit, count));
  if (
    best &&
    squad.length < limit &&
    has(s, f, "quartel") &&
    f.stock[1] > 55 &&
    workers(s, f).length > reserve(w, s, f, opening[s.difficulty])
  ) {
    const u = recruit(s, f, "ar") || recruit(s, f, "sp") || recruit(s, f, "sw");
    if (u) squad.push(u);
  }
  if (!squad.length) {
    if (best) {
      f.supportState = "Sem reserva";
      f.nextSupport = s.time + 5;
      if (hero && dist(hero, group) < 18) {
        const scarce =
          f.stock[1] <= 55 ||
          ["ar", "sp", "sw"].every((k) =>
            price(s, f, k).some((cost, i) => cost > f.stock[i]),
          );
        royalNotice(
          s,
          f,
          note,
          "retreat",
          scarce ? "Poucos recursos. Recue!" : "Sem reservas. Volte à praça!",
        );
      }
    }
    return;
  }
  const target = group;
  command(w, squad, target);
  f.supportCount = (f.supportCount || 0) + 1;
  for (const u of squad) leaveCamp(u);
  for (const u of squad)
    u.relief = {
      lead: group.id,
      until: s.time + 35 + dist(u, target) / 6,
      patrol: false,
    };
  f.nextSupport = s.time + 24;
  f.supportState = "Socorro";
  {
    const close = hero && dist(hero, group) < 18;
    const text = close
      ? squad.length === 1
        ? "Enviei um soldado para ajudar."
        : "Enviei " + squad.length + " soldados para ajudar."
      : "Enviei reforços à frente.";
    royalNotice(s, f, note, "help", text, close ? null : group);
  }
}
