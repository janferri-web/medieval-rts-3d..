import { recordContact } from "./beasts.js";
import { purse, life } from "./legacy.js";
import { history, paired, moment } from "./mastery.js";
import { heroHealth, incoming, gainXP } from "./heroes.js";
import { dist } from "./world.js";
import { VARKOR, CRIATURAS } from "./config/melhorias.js";
export const dragonHP = 840;
export const roosts = ["Sudeste", "Sudoeste", "Norte"];
export function nest(w, seed, opening, prev) {
  // Evita associar a clareira ao plano da IA, que depende de seed % 3 nos ensaios.
  let region = ((Math.imul(seed, 2654435761) >>> 0) % 65536) % 3;
  // Os despertares seguintes mudam de caldeira (nunca a mesma da anterior).
  const cycle = prev ? (prev.cycle || 1) + 1 : 1;
  if (prev)
    region =
      (prev.region + 1 + ((Math.imul(seed + 97 * cycle, 2246822519) >>> 0) % 2)) %
      3;
  const [x, z] = w.map.pontos_xz[["mJ", "mA", "mF"][region]];
  return {
    ...w.near({ x, z }),
    index: 6,
    region,
    spawn: opening + 55,
    owner: -1,
    claim: 0,
    holder: -1,
    guard: null,
    cycle,
  };
}
// Segundo despertar em diante: asas e escamas endurecidas.
export const awakened = (e) => (e?.cycle || 1) >= 2;
// Multiplicador do dano recebido por Varkor: escamas endurecidas no segundo
// despertar, abertas por alguns segundos depois da varredura das asas.
export function scales(s, g) {
  const e = s.events[-g.id - 1];
  if (g.kind !== "dragon" || !awakened(e)) return 1;
  return g.exposed > s.time ? VARKOR.segundo.exposto : VARKOR.segundo.escamas;
}
export const announced = (s, e) => e.index !== 6 || s.time >= e.spawn - 35;
export function dragonStep(s, e, note) {
  if (!announced(s, e) || e.owner >= 0) return;
  if (!e.announced) {
    e.announced = true;
    note(
      s,
      -1,
      (awakened(e) ? "Varkor retorna • Caldeira " : "Varkor • Caldeira ") +
        roosts[e.region] +
        " em " +
        Math.max(0, e.spawn - s.time) +
        " s" +
        (awakened(e) ? " • asas" : ""),
      e,
    );
  }
  if (s.time < e.spawn) return;
  if (!e.guard) {
    e.guard = {
      id: -7,
      team: -1,
      kind: "dragon",
      x: e.x,
      z: e.z,
      angle: 0,
      hp: dragonHP,
      next: s.time + 1,
      breath: s.time + 4,
    };
    note(s, -1, "Varkor despertou • " + roosts[e.region], e);
  }
  const g = e.guard;
  if (g.hp <= 0) return;
  const W = VARKOR.segundo,
    soft = g.weaken > s.time ? 0.5 : 1;
  // Varredura das asas: anel de aviso, impacto em área e escamas abertas.
  if (g.wing && s.time >= g.wing.at) {
    for (const u of s.units)
      if (u.kind !== "w" && u.hp > 0 && dist(u, g) <= g.wing.r)
        burn(s, u, W.asaDano * soft, g);
    g.gust = g.wing.at;
    g.exposed = s.time + W.exposto_s;
    delete g.wing;
  }
  const targets = s.units
    .filter((u) => u.kind !== "w" && u.hp > 0 && dist(u, g) <= VARKOR.alerta)
    .sort((a, b) => dist(g, a) - dist(g, b));
  if (g.cast && s.time >= g.cast.at) {
    g.blast = { ...g.cast };
    delete g.cast;
    for (const u of s.units)
      if (u.kind !== "w" && u.hp > 0 && dist(g.blast, u) <= g.blast.r)
        burn(s, u, g.blast.damage * (g.weaken > s.time ? 0.5 : 1), g.blast);
  }
  if (!targets.length) {
    if (g.last != null && s.time - g.last >= 14 && g.hp < dragonHP) {
      g.hp = dragonHP;
      g.contrib = [0, 0, 0];
      g.angry = false;
      g.struck = false;
      g.breath = s.time + 4;
      delete g.wing;
      delete g.exposed;
    }
    return;
  }
  g.last = s.time;
  if (g.hp <= dragonHP * 0.4 && !g.angry) {
    g.angry = true;
    g.breath = Math.min(g.breath, s.time + 0.5);
    g.roar = s.time;
  }
  const target = targets.find((u) => u.hp > 0);
  if (!target) return;
  if (
    awakened(e) &&
    !g.wing &&
    !g.cast &&
    s.time >= (g.wingNext ??= s.time + 6) &&
    targets.some((u) => dist(u, g) <= W.asaRaio)
  ) {
    g.wing = { at: s.time + W.aviso, r: W.asaRaio };
    g.wingNext = s.time + W.asaRecarga;
  }
  if (!g.cast && !g.wing && s.time >= g.breath) {
    const p = targets.filter((u) => u.hp > 0).at(-1);
    g.cast = {
      at: s.time + 2,
      x: p.x,
      z: p.z,
      r: 5.5,
      damage: g.angry ? 52 : 38,
    };
    g.breath = s.time + (g.angry ? 5 : 8);
  }
  const face = g.cast || target;
  g.angle = Math.atan2(face.x - g.x, face.z - g.z);
  if (!g.cast && !g.wing && s.time >= g.next && dist(g, target) < 7) {
    g.bite = s.time;
    g.next = s.time + 2;
    g.prey = target.id;
  }
  // A mordida avisa sob a presa e fecha depois de VARKOR.mordida s: rolar
  // no fechamento ou sair do alcance evita o golpe.
  if (s.time - g.bite === VARKOR.mordida) {
    const prey = targets.find(
      (u) => u.id === g.prey && u.hp > 0 && dist(u, g) < 7.5,
    );
    if (prey) burn(s, prey, 17 * soft, g);
  }
}
function burn(s, u, d, source) {
  if (u.roll?.until >= s.time) {
    u.avoided = s.time;
    return;
  }
  u.hurt = s.time;
  u.block = u.guard > s.time;
  const damage = incoming(s, u, d, true);
  u.hp -= damage;
  recordContact(s, source, u, damage, "dragon");
}
// O dano é creditado uma única vez e limitado aos PV antes do impacto.
export function hitGuardian(s, g, a, note) {
  // Criatura já caída não paga de novo (golpes que chegam no mesmo passo).
  if (!(g.hp > 0)) return;
  const e = s.events[-g.id - 1],
    boss = g.kind === "dragon",
    beast = CRIATURAS.tipos[g.tier] || CRIATURAS.tipos.jovem;
  const ledger = (g.contrib ??= [0, 0, 0]);
  ledger[a.team] += Math.min(a.d, g.hp);
  if (boss && !g.struck) {
    note(s, -1, "Batalha na Caldeira • " + roosts[e.region], e);
    g.struck = true;
  }
  if (g.hp > a.d) return;
  g.since = s.time;
  g.lastTeam = a.team;
  delete g.cast;
  // 80% pelo dano causado e 20% para o último golpe (VARKOR.parteDano).
  // Só Varkor paga o tesouro do reino; as criaturas pagam o herói.
  const pool = boss ? VARKOR.bolsa : 0,
    part = Math.round(pool * VARKOR.parteDano);
  const sum = ledger.reduce((a, b) => a + b, 0) || 1;
  const shares = ledger.map((n) => Math.floor((n * part) / sum));
  const order = [0, 1, 2].sort(
    (a, b) =>
      (ledger[b] * part) / sum -
      shares[b] -
      ((ledger[a] * part) / sum - shares[a]),
  );
  const rest = part - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; i < rest; i++) shares[order[i]]++;
  shares[a.team] += pool - part;
  // Crédito da queda (separado da captura do Coração): uma vez por despertar.
  if (boss && e.slain == null) {
    e.slain = a.team;
    const k = s.teams[a.team];
    k.varkorKills = (k.varkorKills || 0) + 1;
  }
  e.gold = shares;
  for (const f of s.teams) {
    f.stock[2] += shares[f.id];
    if (ledger[f.id] > 0) {
      const hero = s.units.find(
        (u) =>
          u.team === f.id && u.kind === "hero" && u.hp > 0 && dist(u, g) < 28,
      );
      if (hero) {
        history(f).hunts++;
        purse(f, boss ? VARKOR.ouro : beast.ouro, s, hero);
        f.creatureKills = (f.creatureKills || 0) + (boss ? 0 : 1);
        if (boss) moment(s, f, "Participou da queda de Varkor");
        if (paired(f, 2)) {
          hero.hp = Math.min(life(f), hero.hp + 30);
          hero.heal = s.time + 1;
        }
        gainXP(s, hero, boss ? VARKOR.xp : beast.xp, note);
        if(!boss && f.id===s.player && e.index>=3)
          note(s,f.id,beast.nome+" · +"+beast.xp+" XP · +"+beast.ouro+" ouro",g);
      }
    }
  }
  if (boss)
    note(
      s,
      -1,
      "Varkor caiu • " +
        (shares[s.player] ? "+" + shares[s.player] + " ouro • " : "") +
        "Dispute o Coração",
      e,
    );
  else if (e.index < 3 && ledger[s.player] > 0)
    note(s, s.player, "Guardião caiu • ocupe a zona por " + CRIATURAS.zona.captura + " s", e);
}
// A arena é transitável antes e depois do encontro. Durante a luta, contorne o corpo.
export function clearNest(w, s) {
  const e = s.events[6];
  if (!(e.guard?.hp > 0)) return;
  for (const u of s.units) {
    if (u.hp <= 0 || Math.abs(u.x - e.x) > 4 || dist(u, e) >= 4) continue;
    const theta = Math.atan2(u.z - e.z, u.x - e.x);
    const p = { x: e.x + 4 * Math.cos(theta), z: e.z + 4 * Math.sin(theta) };
    if (u.dest && dist(u.dest, e) > 4.5) {
      const side =
        Math.sin(Math.atan2(u.dest.z - e.z, u.dest.x - e.x) - theta) >= 0
          ? 1
          : -1;
      const turn =
        side * Math.min(0.36, Math.hypot(u.x - u.prevX, u.z - u.prevZ) / 4);
      p.x = e.x + 4 * Math.cos(theta + turn);
      p.z = e.z + 4 * Math.sin(theta + turn);
    }
    if (w.clearLine({ x: u.prevX, z: u.prevZ }, p)) {
      u.x = p.x;
      u.z = p.z;
      u.wp = null;
    }
  }
}
// Disputa do Coração (8 m, 6 s sem rivais). O rei avisa o jogador com uma
// frase curta quando um rival começa a tomar o Coração; os exércitos da IA
// que já estão perto (VARKOR.ajudaRei) entram no anel para contestar.
export function heartAdvice(w, s, e, party, note) {
  const teams = [...new Set(party.map((u) => u.team))];
  e.contested = teams.length > 1;
  const holder = teams.length === 1 ? teams[0] : -1;
  const p = s.player,
    me = s.teams[p];
  if (me && !me.dead && holder >= 0 && holder !== p) {
    if (e.warned !== holder || s.time - (e.warnAt ?? -99) >= 15) {
      const hero = s.units.find(
        (u) => u.team === p && u.kind === "hero" && u.hp > 0,
      );
      e.warned = holder;
      e.warnAt = s.time;
      note(
        s,
        p,
        hero && dist(hero, e) <= VARKOR.ajudaRei
          ? "Coração em risco • entre no anel"
          : "Coração em risco • conteste ou pressione o Salão",
        e,
      );
    }
  }
  if (holder < 0) return;
  for (const f of s.teams) {
    if (f.dead || f.id === holder || !f.auto || f.civilOnly || f.heroMode)
      continue;
    if ((e.aiCall?.[f.id] ?? -1) > s.time) continue;
    const list = s.units.filter(
      (u) =>
        u.team === f.id &&
        u.hp > 0 &&
        u.kind !== "w" &&
        u.kind !== "hero" &&
        !u.train &&
        dist(u, e) <= VARKOR.ajudaRei &&
        dist(u, e) >= VARKOR.coracaoRaio - 1.5,
    );
    if (!list.length) continue;
    (e.aiCall ??= {})[f.id] = s.time + 4;
    list.forEach((u, i) => {
      const theta = Math.atan2(u.z - e.z, u.x - e.x) + ((i % 5) - 2) * 0.3;
      const p = w.near({
        x: e.x + 4.5 * Math.cos(theta),
        z: e.z + 4.5 * Math.sin(theta),
      });
      if (!p) return;
      u.dest = p;
      u.wp = u.chase = u.focus = null;
      // Entra no anel sem parar para trocar golpes no caminho.
      u.withdraw = true;
      u.expedition = 6;
    });
  }
}
