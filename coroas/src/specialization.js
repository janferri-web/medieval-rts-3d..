// Especializações do nível 7: uma escolha exclusiva por herói, guardada em
// f.perks[1] (0, 1 ou 2). Vale para o herói do jogador e para os rivais.
// Cada uma muda uma decisão prática e tem um contra-jogo explícito.
import { ESPECIALIZACAO as E } from "./config/melhorias.js";
import { heroRules, level } from "./legacy.js";
import { dist } from "./world.js";

// Nome, ícone, vantagem, o que perde e o contra-jogo (para a interface e o registro).
export const specs = [
  [
    [
      "Assassino das Marés",
      "aim",
      "Dragão recarrega 30% mais rápido e causa +40% no alvo isolado",
      "Sem respingo nem empurrão",
      "Andar em grupo",
    ],
    [
      "Mestre dos Clones",
      "duplo",
      "Duplo dura +3 s, bate +25% e cura 20 PV ao surgir",
      "Dragão recarrega 20% mais devagar",
      "Afastar-se de Aurel",
    ],
    [
      "Guardião das Águas",
      "shield",
      "Aliados a 10 m recebem −12% de dano",
      "−15% nos ataques básicos",
      "Separar Aurel do exército",
    ],
  ],
  [
    [
      "Imperador do Deserto",
      "crown",
      "Sepulcro +1,5 m de raio e prende +0,3 s",
      "Mão recarrega +3 s",
      "Espalhar-se no aviso",
    ],
    [
      "Muralha de Areia",
      "manto",
      "Ao agarrar, Nadir e a escolta a 8 m ganham barreira",
      "−10% nos ataques básicos",
      "Esquivar da Mão",
    ],
    [
      "Carrasco das Dunas",
      "battle",
      "+30% contra imobilizados e Mão prende +0,4 s",
      "Sepulcro sem esmagamento",
      "Rolar ao ser preso",
    ],
  ],
  [
    [
      "Senhora da Tempestade",
      "storm",
      "Técnicas saltam em raios para até 3 inimigos",
      "Investida sem choque",
      "Manter distância",
    ],
    [
      "Caçadora Venenosa",
      "veneno",
      "Flechas envenenam; o veneno salta 2 vezes; dobro em criaturas",
      "Arco com 12 m de alcance",
      "Espaçar a tropa",
    ],
    [
      "Espadachim Elétrica",
      "blade",
      "4 espadadas carregam; a 5ª descarrega em área e atordoa",
      "−20% nas flechas",
      "Fugir das cargas",
    ],
  ],
];

// Índice da especialização ativa (0, 1 ou 2) ou -1.
export const spec = (f) =>
  heroRules(f) && level(f) >= E.nivel && [0, 1, 2].includes(f?.perks?.[1])
    ? f.perks[1]
    : -1;
export const is = (f, hero, n) => f?.id === hero && spec(f) === n;
export const specializationName = (f) => {
  const n = spec(f);
  return n < 0 ? "" : specs[f.id][n][0];
};
// Saves antigos guardavam no nível 7 um talento de duas opções com outro sentido.
// A escolha volta a ficar livre (sem herdar efeitos antigos).
export function migrateSpec(f) {
  if (!f || f.specVersion >= 1) return;
  if (f.perks?.[1] != null) delete f.perks[1];
  f.specVersion = 1;
}

// ── Aurel ──────────────────────────────────────────────
// Multiplicador da recarga das técnicas (índice 2 ou 3).
export function specCooldown(f, i) {
  if (i === 2 && is(f, 0, 0)) return E.assassinoRecarga;
  if (i === 2 && is(f, 0, 1)) return E.clonesRecargaDragao;
  return 1;
}
export const specCooldownAdd = (f, i) =>
  i === 2 && is(f, 1, 0) ? E.imperadorRecargaMao : 0;
export function isolated(s, t) {
  return !s.units.some(
    (u) =>
      u !== t &&
      u.hp > 0 &&
      u.team === t.team &&
      u.kind !== "w" &&
      dist(u, t) <= E.isoladoRaio,
  );
}
// Aliados (não heróis) perto de Aurel Guardião recebem menos dano.
export function guardianShield(s, u) {
  if (u.kind === "hero" || u.kind === "w") return 1;
  const f = s.teams[u.team];
  if (!is(f, 0, 2)) return 1;
  return s.units.some(
    (h) =>
      h.kind === "hero" &&
      h.team === u.team &&
      h.hp > 0 &&
      dist(h, u) <= E.guardiaoRaio,
  )
    ? E.guardiaoDefesa
    : 1;
}

// ── Multiplicadores gerais de dano do herói ─────────────
// attack: ataque básico. t: alvo. Usado por bonus() e might().
export function specDamage(s, f, u, t, attack) {
  if (u.kind !== "hero") return 1;
  let k = 1;
  if (attack && is(f, 0, 2)) k *= E.guardiaoBasico;
  if (attack && is(f, 1, 1)) k *= E.muralhaBasico;
  if (is(f, 1, 2) && t && t.stun > s.time) k *= E.carrascoDano;
  if (attack && is(f, 2, 2) && !u.blade) k *= E.eletricaArco;
  return k;
}
export const bowReach = (f) => (is(f, 2, 1) ? E.venenoAlcance : E.arcoAlcance);

// ── Nadir ──────────────────────────────────────────────
// Barreira de areia repartida com a escolta quando a Mão agarra.
export function sandWall(s, h) {
  const f = s.teams[h.team];
  if (!is(f, 1, 1)) return [];
  const until = s.time + E.muralhaDuracao;
  const list = [h];
  const guards = s.units
    .filter(
      (u) =>
        u !== h &&
        u.hp > 0 &&
        u.team === h.team &&
        u.escort &&
        dist(u, h) <= E.muralhaRaio,
    )
    .sort((a, b) => dist(a, h) - dist(b, h))
    .slice(0, E.muralhaAlvos);
  list.push(...guards);
  for (const u of list) {
    const hp = u === h ? E.muralhaHeroi : E.muralhaEscolta;
    u.sandWard = until;
    u.sandHP = Math.max(u.sandHP > 0 && u.sandWard > s.time ? u.sandHP : 0, hp);
    // Entra na lista ao fim do passo: a Mão é resolvida enquanto s.magic é filtrada.
    (s.magicLater ??= []).push({
      key: "manto",
      elemental: true,
      sealMode: true,
      done: true,
      id: u.id,
      team: u.team,
      born: s.time,
      release: s.time,
      at: s.time,
      duration: E.muralhaDuracao,
      damage: hp,
      start: { x: u.x, z: u.z },
      end: { x: u.x, z: u.z },
      r: 1,
    });
  }
  return list;
}

// ── Elara ──────────────────────────────────────────────
// Raios secundários: a partir de quem foi atingido, salta para inimigos fora
// da área, um por vez, até o limite. Nunca repete alvo.
export function chainLightning(s, h, hits, base, impact) {
  if (!is(s.teams[h.team], 2, 0) || !hits.length) return [];
  const done = new Set(hits.map((t) => t.id));
  const out = [];
  let from = hits;
  while (out.length < E.tempestadeAlvos) {
    let best = null,
      src = null,
      d = E.tempestadeRaio;
    for (const a of from)
      for (const t of s.units) {
        if (t.hp <= 0 || t.team === h.team || t.team < 0 || done.has(t.id))
          continue;
        if (t.kind === "w") continue;
        const k = dist(a, t);
        if (k <= d) {
          d = k;
          best = t;
          src = a;
        }
      }
    if (!best) break;
    done.add(best.id);
    out.push({ from: { x: src.x, z: src.z }, to: best.id });
    if (!(best.roll?.until >= s.time))
      impact(best, {
        d: base * E.tempestadeDano,
        from: h.id,
        team: h.team,
        target: best.id,
        magic: true,
      });
    else best.avoided = s.time;
    from = [best];
  }
  if (out.length)
    (s.arcs ??= []).push({ at: s.time, team: h.team, links: out });
  return out;
}
// Veneno: uma dose por alvo; renova em vez de acumular. `seen` guarda a
// cadeia já visitada para impedir ciclos.
export function poison(s, t, hero, seen = [], hops = 0) {
  const creature = t.team < 0 || t.kind === "dragon";
  const d = E.venenoDano * (creature ? E.venenoCriaturas : 1);
  const list = (s.poison ??= []);
  const old = list.find((q) => q.id === t.id && q.owner === hero.team);
  const entry = {
    id: t.id,
    team: t.team,
    owner: hero.team,
    from: hero.id,
    d,
    next: s.time + 1,
    left: E.venenoTiques,
    seen: [...seen, t.id],
    hops,
  };
  if (old) Object.assign(old, { ...entry, seen: old.seen, hops: old.hops });
  else list.push(entry);
}
// Quando um envenenado cai, o veneno salta para o inimigo mais próximo não
// visitado nessa cadeia, até o limite de saltos.
export function spreadPoison(s, dead) {
  const q = s.poison?.find((p) => p.id === dead.id && p.team === dead.team);
  if (!q || q.hops >= E.venenoSaltos) return null;
  let best = null,
    d = E.venenoRaio;
  for (const t of s.units) {
    if (t.hp <= 0 || t.team !== dead.team || q.seen.includes(t.id)) continue;
    if (s.poison.some((p) => p.id === t.id && p.owner === q.owner)) continue;
    const k = dist(t, dead);
    if (k <= d) {
      d = k;
      best = t;
    }
  }
  if (!best) return null;
  poison(s, best, { id: q.from, team: q.owner }, q.seen, q.hops + 1);
  (s.arcs ??= []).push({
    at: s.time,
    team: q.owner,
    venom: true,
    links: [{ from: { x: dead.x, z: dead.z }, to: best.id }],
  });
  return best;
}
// Espadachim Elétrica: cada golpe de espada acumula uma carga; com o máximo,
// o golpe seguinte descarrega em área e prende por um instante.
export function swordCharge(s, h, t, impact) {
  const f = s.teams[h.team];
  if (!is(f, 2, 2) || !h.blade) return false;
  h.charge = (h.charge || 0) + 1;
  if (h.charge <= E.eletricaCargas) return false;
  h.charge = 0;
  h.discharge = s.time;
  const center = { x: t.x, z: t.z };
  for (const e of [...s.units]) {
    if (e.hp <= 0 || e.team === h.team || dist(e, center) > E.eletricaRaio)
      continue;
    if (e.roll?.until >= s.time) {
      e.avoided = s.time;
      continue;
    }
    impact(e, {
      d: E.eletricaDano,
      from: h.id,
      team: h.team,
      target: e.id,
      magic: true,
    });
    if (e.hp > 0) e.stun = Math.max(e.stun || 0, s.time + E.eletricaChoque);
  }
  (s.arcs ??= []).push({ at: s.time, team: h.team, burst: center });
  return true;
}
