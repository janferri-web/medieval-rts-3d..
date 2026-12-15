// Índices estáveis. O reino guarda as escolhas entre duas vidas do herói.
export const paths = [
  [
    ["Hospitalário", "Luz da aurora cura 45 PV em vez de 30.", "heal"],
    [
      "Guardião solar",
      "Égide solar protege a formação por 6 s em vez de 4.",
      "guard",
    ],
  ],
  [
    [
      "Batedor das dunas",
      "Vento das dunas acelera a marcha por 11 s em vez de 8.",
      "haste",
    ],
    [
      "Tecelão de miragens",
      "Miragem enfraquece os inimigos por 11 s em vez de 8.",
      "weaken",
    ],
  ],
  [
    [
      "Sentinela",
      "Olhos do falcão mantém a revelação por 16 s em vez de 10.",
      "scout",
    ],
    [
      "Atiradora real",
      "Cada terceiro ataque básico de Elara causa +75% de dano em vez de +50%.",
      "arrow",
    ],
  ],
];
export const pairs = [
  [
    [0, 1],
    "Guarda da Coroa",
    "Tropas a até 14 m do herói recebem 6% menos dano.",
  ],
  [
    [3, 4],
    "Passo eterno",
    "A primeira habilidade recarrega 15% mais rápido, além do bônus do anel.",
  ],
  [
    [2, 5],
    "Caça ao eclipse",
    "O herói recupera até 30 PV ao ganhar XP de uma criatura.",
  ],
];
export const paired = (f, i) => !f.heroMode && pairs[i][0].every((k) => f.items?.includes(k));
export function history(f) {
  return (f.chronicle ??= {
    active: 0,
    kills: 0,
    assists: 0,
    losses: 0,
    damage: 0,
    casts: [0, 0, 0, 0],
    hunts: 0,
    events: [],
  });
}
export function moment(s, f, label) {
  const list = history(f).events;
  list.push([s.time, label]);
  if (list.length > 40) list.shift();
}
export function specialize(s, f, i) {
  if (
    !Number.isInteger(i) ||
    !paths[f.id]?.[i] ||
    f.path != null ||
    s.winner != null ||
    f.dead ||
    s.teams[f.id] !== f
  )
    return false;
  const h = s.units.find(
    (u) => u.team === f.id && u.kind === "hero" && u.hp > 0,
  );
  if (!h || !(h.xp >= 50)) return false;
  f.path = i;
  h.ascended = s.time;
  moment(s, f, paths[f.id][i][0]);
  return true;
}
export function spellTime(f, i, base) {
  if (i !== f.path) return base;
  return (
    [
      [0, 6],
      [11, 11],
      [16, 8],
    ][f.id][i] ?? base
  );
}
export function recordHit(s, a, target, amount) {
  if (a.hall || target.kind === "w") return;
  const f = s.teams[a.team];
  const h = s.units.find((u) => u.id === a.from && u.kind === "hero");
  if (!h) return;
  const r = history(f);
  r.damage += Math.min(target.hp, amount);
  if (target.hp > amount) return;
  if (target.team >= 0) r.kills++;
  if (target.kind === "hero" || target.kind === "dragon") {
    const event =
      target.kind === "dragon"
        ? "Golpe final em Varkor"
        : "Herói rival abatido";
    h.triumph = s.time;
    f.triumph = { at: s.time, event };
    moment(s, f, event);
  }
}
