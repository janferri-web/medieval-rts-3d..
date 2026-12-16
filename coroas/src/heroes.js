import { gemBonus } from "./gemPower.js";
import { combatUnits } from "./pirates.js";
import { tidePoint, summon } from "./tide.js";
import {
  selfCast,
  technique,
  techniquePower,
  guardFactor,
  lower,
  lockOn,
  crush,
  dashCharge,
} from "./seals.js";
import { sources, inSight } from "./sight.js";
import {
  level,
  life,
  armor,
  strength,
  groupPower,
  recharge,
  purse,
  heroRules,
} from "./legacy.js";
import { history, moment, paired } from "./mastery.js";
import { dist } from "./world.js";
import { leaveBrush, expose } from "./ambush.js";
import {
  is as specIs,
  specCooldown,
  specCooldownAdd,
  specDamage,
  isolated,
  guardianShield,
  sandWall,
  chainLightning,
} from "./specialization.js";
import { ESPECIALIZACAO as ESP, PROGRESSAO, gloryLevel, GRAUS, GUERRA } from "./config/melhorias.js";
import { luaStep } from "./lua.js";

export const heroHealth = 320;
export const passives = [
  ["Presença real", "Aliados a até 12 m recebem 8% menos dano."],
  ["Predador das dunas", "Ao sair do capim, ganha 30% de velocidade por 3 s."],
  ["Precisão real", "Cada terceiro ataque básico causa 50% de dano extra."],
];
export const spells = [
  [
    ["Luz da aurora", "Cura 30 PV", 28, "heal", 0, 16],
    ["Égide solar", "−35% de dano recebido", 32, "guard", 4, 16],
    [
      "Investida imperial",
      "Avança, empurra e causa 34 de dano",
      16,
      "rush",
      0,
      11,
      2.8,
      0.5,
      34,
    ],
    [
      "Julgamento do Sol",
      "60 de dano e proteção aos aliados",
      65,
      "sun",
      5,
      21,
      8,
      1.25,
      60,
    ],
  ],
  [
    ["Vento das dunas", "+45% de velocidade", 18, "haste", 8, 18],
    ["Miragem", "Inimigos causam −50% de dano", 24, "weaken", 8, 21],
    [
      "Lâmina do deserto",
      "Corta em linha e avança até 5 m",
      14,
      "blade",
      0,
      19,
      2.4,
      0.5,
      43,
    ],
    [
      "Tempestade de areia",
      "38 de dano, −45% de visão e −35% de marcha",
      60,
      "storm",
      6,
      24,
      10,
      1,
      38,
    ],
  ],
  [
    ["Olhos do falcão", "Revela até 85 m", 22, "scout", 10, 85],
    ["Garras de prata", "+45% de dano", 28, "power", 8, 16],
    [
      "Flecha perfurante",
      "Perfura em linha e recua até 4 m",
      13,
      "arrow",
      0,
      28,
      1.9,
      0.75,
      48,
    ],
    [
      "Chuva de prata",
      "72 de dano em área após 1,5 s",
      65,
      "rain",
      0,
      27,
      8,
      1.5,
      72,
    ],
  ],
];
export const gear = [
  [
    "Coroa dos Conquistadores",
    105,
    "Comando",
    "Tropas aliadas a até 14 m do herói ganham 10% de dano nos ataques básicos.",
    "crown",
    "#f3bf57",
  ],
  [
    "Escudo de Obsidiana",
    85,
    "Defesa",
    "O herói recebe 18% menos dano, inclusive de criaturas e torres.",
    "obsidian",
    "#bc94ff",
  ],
  [
    "Espada do Eclipse",
    95,
    "Ataque",
    "Aumenta o dano dos ataques básicos e das habilidades do herói em 20%.",
    "eclipse",
    "#ff9466",
  ],
  [
    "Botas do Mensageiro",
    55,
    "Mobilidade",
    "Aumentam em 20% a velocidade de marcha do herói.",
    "boots",
    "#78e8ba",
  ],
  [
    "Anel da Eternidade",
    90,
    "Magia",
    "Reduz a recarga das próximas habilidades em 20%, incluindo a suprema.",
    "eternal",
    "#80caff",
  ],
  [
    "Amuleto de Varkor",
    75,
    "Expedição",
    "O herói causa 35% mais dano a criaturas e recebe 30% menos dano delas.",
    "amulet",
    "#ff836c",
  ],
];
export const equipped = (f, i) => !heroRules(f) && !!f.items?.includes(i);
export const refund = (i) => Math.floor((gear[i][1] * 7) / 10);
export function exchange(s, f, i, sell = false) {
  const item = gear[i];
  if (
    !Number.isInteger(i) ||
    !item ||
    !s.teams.includes(f) ||
    f.dead ||
    s.winner != null ||
    !s.units.some((u) => u.team === f.id && u.kind === "hero" && u.hp > 0)
  )
    return false;
  const bag = (f.items ??= []);
  if (sell) {
    if (!bag.includes(i)) return false;
    bag.splice(bag.indexOf(i), 1);
    f.stock[2] += refund(i);
  } else {
    if (bag.includes(i) || bag.length >= 4 || f.stock[2] < item[1])
      return false;
    f.stock[2] -= item[1];
    bag.push(i);
    moment(s, f, gear[i][0]);
  }
  return true;
}
export function shopAI(s, f) {
  const order = [
    [0, 1, 4, 3],
    [3, 2, 5, 1],
    [2, 4, 0, 5],
  ][f.id];
  const next = order.find((i) => !equipped(f, i));
  if (next != null && f.stock[2] >= gear[next][1] + 100) exchange(s, f, next);
}
export function gainXP(s, h, amount, note) {
  const f = s.teams[h.team],
    old = h.rank || 0,
    before = level(f),
    cap = life(f);
  h.xp = (h.xp || 0) + amount;
  f.heroXP = h.xp;
  h.rank = Math.min(3, Math.floor(h.xp / 50));
  if (heroRules(f)) {
    h.level = level(f);
    if (h.level > before) {
      h.hp = Math.min(life(f), h.hp + life(f) - cap);
      h.ascended = s.time;
      const label =
        "Nível " +
        h.level +
        (h.level === 5
          ? " · Suprema"
          : h.level === 7 && before < 7
            ? " · Especialização"
            : h.level === 10
              ? " · Suprema II"
              : h.level === 15
                ? " · Lendário"
                : "");
      moment(s, f, label);
      note(s, h.team, label, h);
    }
    return;
  }
  if (h.rank > old) {
    h.ascended = s.time;
    moment(s, f, "Grau " + h.rank);
  }
  if (h.rank > old)
    note(
      s,
      h.team,
      h.rank === 1 ? "Grau 1 • Suprema liberada" : "Herói • Grau " + h.rank,
      h,
    );
}
export function battleXP(s, team, enemy, note, attacker) {
  const h = s.units.find(
    (u) =>
      u.team === team && u.kind === "hero" && u.hp > 0 && dist(u, enemy) <= 28,
  );
  if (h && attacker !== h.id) history(s.teams[team]).assists++;
  const r = enemy.kind === "hero" ? PROGRESSAO.heroi : PROGRESSAO.soldado,
    f = s.teams[team];
  if (h) purse(f, attacker === h.id ? r.ouro : r.apoio, s, h);
  if (h) gainXP(s, h, r.xp, note);
  // Glória: guerreiros rivais derrubados pelo próprio herói (último golpe).
  if (h && attacker === h.id && heroRules(f)) {
    const before = gloryLevel(f),
      cap = life(f);
    f.glory = (f.glory || 0) + 1;
    if (gloryLevel(f) > before) {
      h.hp = Math.min(life(f), h.hp + life(f) - cap);
      note(
        s,
        team,
        "Glória " +
          gloryLevel(f) +
          " • +" +
          Math.round(gloryLevel(f) * PROGRESSAO.gloria.dano * 100) +
          "% de dano",
        h,
      );
    }
  }
}
export function cooldown(f, i) {
  return (
    Math.ceil(
      (heroRules(f) && i >= 2 ? technique(f, i)[2] : spells[f.id][i][2]) *
        recharge(f) *
        (heroRules(f) ? 1 - (f.runes?.[i] || 0) * 0.06 : 1) *
        (equipped(f, 4) ? 0.8 : 1) *
        (i === 0 && paired(f, 1) ? 0.85 : 1) *
        specCooldown(f, i) *
        4,
    ) /
      4 +
    specCooldownAdd(f, i)
  );
}
export function incoming(s, u, amount, creature = false) {
  // 2.0 • Corpo de água do Corte da Lua Cheia: nada o fere durante o avanço.
  if (u.luaBody > s.time) return 0;
  const f = s.teams[u.team];
  if (
    u.kind !== "hero" &&
    u.kind !== "w" &&
    paired(f, 0) &&
    s.units.some(
      (h) =>
        h.kind === "hero" && h.team === u.team && h.hp > 0 && dist(h, u) <= 14,
    )
  )
    amount *= 0.94;
  let d = amount * guardFactor(u, s.time) * guardianShield(s, u);
  if (u.kind === "hero") {
    if (heroRules(f)) d *= armor(f);
    if (!u.water) d *= 1 - gemBonus(f,0)/100;
    if (equipped(f, 1)) d *= 0.82;
    if (creature && equipped(f, 5)) d *= 0.7;
    // 2.0 • Guerra Imperial: o herói do jogador luta no meio de exércitos.
    if (s.war && u.team === s.player) d *= GUERRA.defesaHeroi;
  }
  if (
    u.team === 0 &&
    s.units.some(
      (h) => h.team === 0 && h.hp > 0 && h.kind === "hero" && dist(h, u) <= 12,
    )
  )
    d *= 0.92;
  if (u.sandWard > s.time && u.sandHP > 0) {
    const absorbed = Math.min(u.sandHP, d);
    u.sandHP -= absorbed;
    d -= absorbed;
    u.block = true;
  }
  return d;
}
export function bonus(s, u, t, attack) {
  const f = s.teams[u.team];
  let k =
    heroRules(f) && u.kind === "hero"
      ? strength(f, attack, t)
      : u.escort
        ? groupPower(f)
        : 1;
  if (
    attack &&
    equipped(f, 0) &&
    s.units.some(
      (h) =>
        h.team === u.team && h.kind === "hero" && h.hp > 0 && dist(h, u) <= 14,
    )
  )
    k *= 1.1;
  if (u.kind === "hero" && heroRules(f)) k *= specDamage(s, f, u, t, attack);
  if (u.kind === "hero") {
    if (equipped(f, 2)) k *= 1.2;
    if (equipped(f, 5) && t.team === -1) k *= 1.35;
    if (attack && u.team === 2 && u.swing % 3 === 0)
      k *= f.path === 1 ? 1.75 : 1.5;
  }
  return k;
}
// Técnicas com alvo: o inimigo visível mais próximo do ponto escolhido. Sem
// ninguém perto do ponto, o mais alinhado à direção, dentro do alcance.
// Trabalhadores só são escolhidos quando não há combatentes em vista.
export function lockTarget(s, h, p, range, near = Infinity) {
  if (!p) return null;
  const lights = sources(s, h.team);
  const pool = combatUnits(s).filter((u) => u.team !== h.team && u.hp > 0 && u !== h);
  for (const e of s.events || []) if (e.guard?.hp > 0) pool.push(e.guard);
  const ok = pool.filter(
    (u) => dist(h, u) <= range + 1e-6 && inSight(lights, u),
  );
  if (!ok.length) return null;
  const extra = (u) => (u.kind === "w" ? 3.5 : 0);
  let best = null,
    score = Infinity;
  for (const u of ok) {
    const d = dist(u, p);
    if (d <= Math.min(4.5, near) && d + extra(u) < score) {
      best = u;
      score = d + extra(u);
    }
  }
  if (best || near < Infinity) return best;
  const len = dist(h, p);
  for (const u of ok) {
    const cos =
      len < 0.35
        ? 1
        : ((u.x - h.x) * (p.x - h.x) + (u.z - h.z) * (p.z - h.z)) /
          ((dist(h, u) || 1) * len);
    if (cos < 0.8) continue;
    const v = 30 * (1 - cos) + dist(h, u) * 0.3 + extra(u);
    if (v < score) {
      best = u;
      score = v;
    }
  }
  return best;
}
// A prévia e a simulação usam o mesmo segmento e as mesmas bordas.
export function skillPlan(w, s, h, i, p) {
  const f = s.teams[h.team],
    sealed = heroRules(f),
    spell = sealed ? technique(f, i) : spells[h.team]?.[i];
  if (sealed && selfCast(f, i)) p = h;
  if (!spell || i < 2 || !Number.isFinite(p?.x) || !Number.isFinite(p?.z))
    return;
  let [name, , , key, duration, range, radius, delay, damage] = spell;
  const evolved = sealed && i === 3 && level(f) >= 10;
  const r = sealed ? radius : radius * (1 + gemBonus(f,2,true)/100);
  if (!sealed) range *= 1+gemBonus(f,2)/100;
  // Especializações do nível 7 que mudam área e prisão.
  if (sealed && key === "sepulcro" && specIs(f, 1, 0)) {
    duration += ESP.imperadorPrisao;
  }
  if (sealed && key === "mao" && specIs(f, 1, 2))
    duration += ESP.carrascoPrende;
  let error = null,
    lock = null;
  // 1.18: só persegue um alvo se o ponto foi tocado em cima de um inimigo
  // (ou é o alvo marcado). Num ponto livre, a técnica vai exatamente ali.
  if (sealed && lockOn(key)) {
    const prey = lockTarget(s, h, p, range, GRAUS.trava);
    if (prey) {
      lock = prey.id;
      p = { x: prey.x, z: prey.z };
    }
  }
  const dash = sealed && key === "investida";
  const len = dist(h, p),
    line = (!sealed && i === 2) || dash,
    dx = (p.x - h.x) / (len || 1),
    dz = (p.z - h.z) / (len || 1);
  if (line && len < 0.35) return;
  // A Investida atravessa o ponto escolhido e termina 2,5 m adiante.
  let distance =
    line && key !== "rush" && !dash
      ? range
      : Math.min(range, len + (dash ? 2.5 : 0));
  let end = { x: h.x + distance * dx, z: h.z + distance * dz };
  if (!line && !lock && len > range + 0.01) error = "Fora de alcance";
  if (Math.max(Math.abs(end.x), Math.abs(end.z)) > 318) error = "Fora do mapa";
  const start = { x: h.x, z: h.z };
  const move = sealed
    ? 0
    : key === "rush"
      ? distance
      : key === "blade"
        ? Math.min(5, len)
        : key === "arrow"
          ? -4
          : 0;
  let landing = start;
  if (key === "duplo" && !error) {
    const q = tidePoint(w, s, h, end);
    if (!q) error = "Destino bloqueado";
    else landing = q;
  }
  // A Investida para antes de paredes e do corpo de Varkor, mas atravessa tropas.
  if (dash && !error) {
    for (let m = 0.25; m <= distance + 1e-6; m += 0.25) {
      const q = { x: h.x + m * dx, z: h.z + m * dz };
      if (!w.free(q.x, q.z) || !safe(w, s, h, q)) break;
      landing = q;
    }
    distance = dist(start, landing);
    end = { x: landing.x, z: landing.z };
    if (distance < 1) error = "Caminho bloqueado";
  }
  // A investida exige trajeto livre. Recuo e passo curto param antes da barreira.
  for (let m = Math.abs(move); m > 0.1; m -= 0.25) {
    const q = {
      x: h.x + Math.sign(move) * m * dx,
      z: h.z + Math.sign(move) * m * dz,
    };
    if (safe(w, s, h, q)) {
      landing = q;
      break;
    }
    if (key === "rush") {
      error = "Caminho bloqueado";
      break;
    }
  }
  return {
    id: h.id,
    team: h.team,
    name,
    key,
    duration,
    range,
    r,
    delay,
    release: s.time + delay,
    evolved,
    elemental: sealed,
    sealMode: sealed,
    damage: sealed ? techniquePower(f, i) : damage * (1+gemBonus(f,1)/100),
    line,
    lock,
    charge: dash ? dashCharge : 0,
    start,
    end,
    landing,
    dx,
    dz,
    distance,
    error,
    at:
      s.time +
      delay +
      (key === "dragao" ? Math.max(0.25, Math.ceil(len / 6) * 0.25) : 0),
    born: s.time,
  };
}
function safe(w, s, a, b) {
  if (!w.clearLine(a, b)) return false;
  const g = s.events[6]?.guard;
  if (!(g?.hp > 0)) return true;
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((g.x - a.x) * dx + (g.z - a.z) * dz) / (dx * dx + dz * dz || 1),
    ),
  );
  return Math.hypot(a.x + t * dx - g.x, a.z + t * dz - g.z) >= 4;
}
export const motions = {
  dragao: "tideDragon",
  duplo: "tideCall",
  mao: "sandGrip",
  sepulcro: "sandBind",
  investida: "voltRush",
  raio: "voltDrive",
};
export function prepareSkill(s, h, i, p, w, note, offset = 0) {
  if (
    !w ||
    h.casting > s.time ||
    (i === 3 &&
      !(heroRules(s.teams[h.team]) ? level(s.teams[h.team]) >= 5 : h.rank >= 1))
  )
    return false;
  const fx = skillPlan(w, s, h, i, p);
  if (!fx || fx.error) return false;
  leaveBrush(h);
  expose(s, h);
  h.dest = h.wp = h.focus = h.expedition = null;
  h.withdraw = false;
  if (fx.distance > 0) h.angle = Math.atan2(fx.dx, fx.dz);
  if (offset > 0 && offset < 0.25) {
    const flight = fx.at - fx.release;
    fx.born += offset;
    fx.release = Math.round((fx.born + fx.delay) * 4) / 4;
    fx.delay = fx.release - fx.born;
    fx.at = fx.release + flight;
  }
  lower(h);
  h.casting = fx.release;
  h.motion = fx.sealMode ? motions[fx.key] || fx.key : fx.key;
  // A Investida concentra o raio na espada: a pose voltRush a empunha só
  // durante o golpe e Elara volta à arma que tinha escolhido.
  if (fx.key === "investida") delete h.swapUntil;
  h.motionAt = fx.born;
  (h.cool ??= [])[i] = s.time + cooldown(s.teams[h.team], i);
  history(s.teams[h.team]).casts[i]++;
  (s.magic ??= []).push(fx);
  if (!fx.sealMode) note(s, h.team, fx.name, h);
  return true;
}
export function inside(fx, u) {
  if (!fx.line) return dist(u, fx.end) <= fx.r;
  const x = u.x - fx.start.x,
    z = u.z - fx.start.z;
  const d = x * fx.dx + z * fx.dz;
  return d >= 0 && d <= fx.distance && Math.abs(x * fx.dz - z * fx.dx) <= fx.r;
}
export function travelSkill(w, s, h, fx, time) {
  // Com antecipação (Investida), o corpo só parte depois da carga.
  const k = fx.charge
    ? Math.max(
        0,
        Math.min(1, (time - fx.born - fx.charge) / (fx.delay - fx.charge)),
      )
    : Math.min(1, (time - fx.born) / fx.delay);
  if (fx.line) {
    const e = fx.charge ? k * k * (3 - 2 * k) : k;
    const q = {
      x: fx.start.x + (fx.landing.x - fx.start.x) * e,
      z: fx.start.z + (fx.landing.z - fx.start.z) * e,
    };
    if (safe(w, s, h, q)) Object.assign(h, q);
  }
}

// Uma dose por alvo e arqueira. A toxina preserva o crédito do lançamento.
function poisonStep(s, impact) {
  if (!s.poison?.length) return;
  const pool = [...combatUnits(s), ...s.events.map((e) => e.guard)];
  const find = (q) =>
    pool.find((u) => u && u.id === q.id && u.team === q.team && u.hp > 0);
  // Copia a lista: uma morte por veneno pode espalhar uma nova dose.
  for (const q of [...s.poison]) {
    const u = find(q);
    if (!u) {
      q.left = 0;
      continue;
    }
    if (s.time >= q.next) {
      q.next++;
      q.left--;
      impact(u, {
        from: q.from,
        team: q.owner,
        target: u.id,
        d: q.d,
        magic: true,
      });
    }
  }
  s.poison = s.poison.filter((q) => q.left > 0 && find(q));
}
// Mão do deserto: o alvo agarrado é arrastado em 0,5 s, sem atravessar paredes.
function pullStep(w, s) {
  for (const u of s.units) {
    const p = u.pull;
    if (!p) continue;
    if (u.hp <= 0) {
      delete u.pull;
      continue;
    }
    const k = Math.min(1, (s.time - p.at) / (p.until - p.at)),
      e = k * (2 - k);
    const q = { x: p.x0 + (p.x1 - p.x0) * e, z: p.z0 + (p.z1 - p.z0) * e };
    if (w.free(q.x, q.z) && w.clearLine(u, q)) {
      u.x = q.x;
      u.z = q.z;
      u.wp = u.chase = null;
    } else delete u.pull;
    if (k >= 1) delete u.pull;
  }
}
const prey = (s, id) =>
  combatUnits(s).find((u) => u.id === id && u.hp > 0) ||
  s.events.map((e) => e.guard).find((g) => g?.id === id && g.hp > 0);
const might = (s, h, t) =>
  bonus(s, h, t, false) *
  (h.power > s.time ? 1.45 : 1) *
  (h.weaken > s.time ? 0.5 : 1);
// Dragão d'água: a cabeça persegue o alvo a 24 m/s por até 1,75 s.
function dragonFlight(w, s, h, fx, impact) {
  const target = prey(s, fx.lock);
  if (target) fx.end = { x: target.x, z: target.z };
  if (!fx.head) {
    fx.head = { x: fx.start.x + fx.dx * 1.2, z: fx.start.z + fx.dz * 1.2 };
    fx.trail = [{ ...fx.head, t: fx.release }];
  }
  const late = s.time >= fx.release + 1.75;
  const gap = dist(fx.head, fx.end);
  if (gap > 6 && !late) {
    fx.head = {
      x: fx.head.x + ((fx.end.x - fx.head.x) / gap) * 6,
      z: fx.head.z + ((fx.end.z - fx.head.z) / gap) * 6,
    };
    fx.trail.push({ ...fx.head, t: s.time });
    if (fx.trail.length > 8) fx.trail.shift();
    fx.at = s.time + 0.25;
    return true;
  }
  const hit = target && !late
    ? { x: target.x, z: target.z }
    : fx.lock == null && !late
      ? { ...fx.end }
      : fx.head;
  const ground = fx.lock == null;
  const from = fx.trail.at(-1);
  const len = dist(from, hit) || 1;
  const kx = (hit.x - from.x) / len || fx.dx,
    kz = (hit.z - from.z) / len || fx.dz;
  fx.head = hit;
  fx.trail.push({ ...hit, t: s.time });
  fx.done = true;
  fx.at = s.time;
  fx.end = hit;
  fx.push = { x: kx, z: kz };
  // Assassino das Marés: só o alvo escolhido, mais forte se estiver isolado.
  const f = s.teams[fx.team];
  const assassin = specIs(f, 0, 0);
  const lone = assassin && target && !late && isolated(s, target);
  fx.focus = assassin;
  // No chão, o Assassino das Marés acerta só o inimigo mais perto do impacto.
  const solo =
    ground && assassin
      ? [...combatUnits(s), ...s.events.map((e) => e.guard)]
          .filter((t) => t && t.hp > 0 && t.team !== fx.team && dist(t, hit) <= 1.6)
          .sort((a, b) => dist(a, hit) - dist(b, hit))[0]
      : null;
  for (const t of [...combatUnits(s), ...s.events.map((e) => e.guard)]) {
    if (!t || t.hp <= 0 || t.team === fx.team) continue;
    const main = (t === target && !late) || t === solo;
    if (!main && (assassin || dist(t, hit) > fx.r)) continue;
    if (t.roll?.until >= s.time) {
      t.avoided = s.time;
      continue;
    }
    impact(t, {
      d:
        fx.damage *
        (ground && !solo ? GRAUS.chao.dragao : main ? 1 : 0.5) *
        (main && lone ? ESP.assassinoIsolado : 1) *
        might(s, h, t),
      from: h.id,
      team: h.team,
      target: t.id,
      magic: true,
    });
    if (main && lone) fx.lone = true;
    if (t.hp <= 0 || t.team < 0 || assassin) continue;
    // O jato empurra 1,8 m na direção do avanço, sem atravessar barreiras.
    const q = { x: t.x + kx * 1.8, z: t.z + kz * 1.8 };
    if (safe(w, s, t, q) && w.free(q.x, q.z)) {
      Object.assign(t, q);
      t.wp = t.chase = null;
    }
    if (main) t.stun = Math.max(t.stun || 0, s.time + 0.25);
  }
  return true;
}
// Mão do deserto: agarra só se o alvo continuar no ponto marcado pela areia.
function grab(w, s, h, fx, impact) {
  if (fx.lock == null) return sandField(w, s, h, fx, impact);
  const target = prey(s, fx.lock);
  if (!target || dist(target, fx.end) > 3) {
    fx.missed = true;
    return true;
  }
  if (target.roll?.until >= s.time) {
    target.avoided = s.time;
    fx.missed = true;
    return true;
  }
  impact(target, {
    d: fx.damage * might(s, h, target),
    from: h.id,
    team: h.team,
    target: target.id,
    magic: true,
  });
  // O impacto espalha areia. Apenas o alvo original é puxado e atordoado.
  for (const t of [...combatUnits(s), ...s.events.map(e=>e.guard)]) {
    if (!t || t===target || t.hp<=0 || t.team===h.team || dist(t,target)>fx.r) continue;
    if (t.roll?.until>=s.time) { t.avoided=s.time;continue; }
    impact(t,{d:fx.damage*.45*might(s,h,t),from:h.id,team:h.team,target:t.id,magic:true});
  }
  fx.grabbed = target.id;
  fx.end = { x: target.x, z: target.z };
  if (target.hp <= 0 || target.team < 0) return true;
  target.stun = Math.max(target.stun || 0, s.time + fx.duration);
  leaveBrush(target);
  target.dest = target.wp = target.chase = null;
  const len = dist(h, target);
  const to =
    len > 2.8 &&
    w.near({
      x: h.x + ((target.x - h.x) / len) * 2.2,
      z: h.z + ((target.z - h.z) / len) * 2.2,
    });
  if (to) {
    target.pull = {
      x0: target.x,
      z0: target.z,
      x1: to.x,
      z1: to.z,
      at: s.time,
      until: s.time + 0.5,
    };
    fx.pullTo = { x: to.x, z: to.z };
    fx.grabbed = s.time;
  }
  if (h) fx.wall = sandWall(s, h).length;
  return true;
}
// 1.18 • Mão do deserto lançada no chão: a areia sobe no ponto escolhido, fere
// todos na área e a mão agarra quem estiver mais perto do centro.
function sandField(w, s, h, fx, impact) {
  const pool = [...combatUnits(s), ...s.events.map((e) => e.guard)].filter(
    (t) => t && t.hp > 0 && t.team !== h.team && dist(t, fx.end) <= fx.r,
  );
  if (!pool.length) {
    fx.missed = true;
    return true;
  }
  let caught = null;
  for (const t of pool) {
    if (t.roll?.until >= s.time) {
      t.avoided = s.time;
      continue;
    }
    impact(t, {
      d: fx.damage * GRAUS.chao.mao * might(s, h, t),
      from: h.id,
      team: h.team,
      target: t.id,
      magic: true,
    });
    if (t.hp > 0 && t.team >= 0 && (!caught || dist(t, fx.end) < dist(caught, fx.end))) caught = t;
  }
  if (!caught) {
    fx.missed = true;
    return true;
  }
  fx.lock = caught.id;
  fx.field = true;
  fx.grabbed = caught.id;
  caught.stun = Math.max(caught.stun || 0, s.time + fx.duration);
  leaveBrush(caught);
  caught.dest = caught.wp = caught.chase = null;
  const len = dist(h, caught);
  const to =
    len > 2.8 &&
    w.near({
      x: h.x + ((caught.x - h.x) / len) * 2.2,
      z: h.z + ((caught.z - h.z) / len) * 2.2,
    });
  if (to) {
    caught.pull = { x0: caught.x, z0: caught.z, x1: to.x, z1: to.z, at: s.time, until: s.time + 0.5 };
    fx.pullTo = { x: to.x, z: to.z };
    fx.grabbed = s.time;
  }
  if (h) fx.wall = sandWall(s, h).length;
  return true;
}
// Sepulcro: quem continuar preso ao fim da prisão é esmagado uma vez.
function crushStep(s, fx, impact) {
  fx.crushed = s.time;
  // Carrasco das Dunas troca o esmagamento por dano contra imobilizados.
  if (specIs(s.teams[fx.team], 1, 2)) return;
  const h = s.units.find((u) => u.id === fx.id) || {
    id: fx.id,
    team: fx.team,
    kind: "hero",
  };
  for (const id of fx.bound || []) {
    const t = s.units.find((u) => u.id === id && u.hp > 0);
    if (!t || dist(t, fx.end) > fx.r + 1) continue;
    impact(t, {
      d: fx.damage * crush * might(s, h, t),
      from: fx.id,
      team: fx.team,
      target: t.id,
      magic: true,
    });
  }
}
export function magicStep(w, s, impact) {
  poisonStep(s, impact);
  pullStep(w, s);
  if (s.arcs?.length) s.arcs = s.arcs.filter((a) => s.time - a.at < 1);
  if (!s.magic?.length) return;
  s.magic = s.magic.filter((fx) => {
    if (fx.done) {
      if (
        fx.key === "sepulcro" &&
        fx.sealMode &&
        !fx.crushed &&
        s.time >= fx.at + fx.duration
      )
        crushStep(s, fx, impact);
      return (
        s.time <
        fx.at +
          Math.max(
            1,
            fx.key === "sepulcro"
              ? fx.duration + 0.6
              : fx.key === "manto"
                ? fx.duration
                : 0,
          )
      );
    }
    let h = s.units.find((u) => u.id === fx.id && u.hp > 0);
    const flies = fx.key === "dragao";
    // Depois de solto, o dragão continua até o alvo mesmo sem o herói.
    if (!(flies && fx.launched)) {
      if (!h) return false;
      if (fx.elemental && h.stun > s.time) {
        h.casting = s.time;
        delete h.motionAt;
        delete h.motion;
        return false;
      }
      if (flies && s.time >= fx.release) fx.launched = true;
    }
    if (!h) h = { id: fx.id, team: fx.team, kind: "hero", ...fx.start };
    // 2.0 • Corte da Lua Cheia: avanço de água e cutelo em meia-lua.
    if (fx.key === "lua") return luaStep(w, s, h, fx, impact);
    if (fx.line) travelSkill(w, s, h, fx, s.time);
    if (flies) return s.time < fx.release || dragonFlight(w, s, h, fx, impact);
    if (s.time < fx.at) return true;
    fx.done = true;
    if (fx.key === "duplo") {
      const q = tidePoint(w, s, h, fx.landing);
      if (!q) {
        h.cool[3] = s.time;
        return false;
      }
      fx.landing = fx.end = q;
      summon(s, h, fx);
      const f = s.teams[h.team];
      if (specIs(f, 0, 1)) {
        h.hp = Math.min(life(f), h.hp + ESP.clonesCura);
        h.heal = s.time + 1;
      }
      return true;
    }
    if (fx.key === "mao") return grab(w, s, h, fx, impact);
    const hits = [];
    const storm = specIs(s.teams[h.team], 2, 0);
    for (const t of [...combatUnits(s), ...s.events.map((e) => e.guard)]) {
      if (
        !t ||
        t.hp <= 0 ||
        (!fx.elemental && t.kind === "w") ||
        !inside(fx, t)
      )
        continue;
      if (t.team === h.team) {
        if (fx.key === "sun")
          t.guard = Math.max(t.guard || 0, s.time + fx.duration);
        continue;
      }
      if (t.roll?.until >= s.time) {
        t.avoided = s.time;
        continue;
      }
      impact(t, {
        d: fx.damage * might(s, h, t),
        from: h.id,
        team: h.team,
        target: t.id,
        magic: true,
      });
      if (t.team >= 0) hits.push(t);
      if (t.hp <= 0 || t.team < 0) continue;
      if (fx.key === "sepulcro") {
        t.stun = Math.max(t.stun || 0, s.time + fx.duration);
        if (fx.sealMode) (fx.bound ??= []).push(t.id);
      }
      if (fx.key === "investida" && !storm)
        t.stun = Math.max(t.stun || 0, s.time + fx.duration);
      if (fx.key === "storm") t.sand = s.time + fx.duration;
      if (fx.key === "rush") {
        const q = { x: t.x + fx.dx * 2.6, z: t.z + fx.dz * 2.6 };
        if (safe(w, s, t, q)) {
          Object.assign(t, q);
          t.wp = null;
        }
        t.stun = s.time + 0.5;
      }
    }
    // Senhora da Tempestade: raios secundários a partir de quem foi atingido.
    if (fx.sealMode && (fx.key === "raio" || fx.key === "investida"))
      fx.chain = chainLightning(s, h, hits, fx.damage, impact).length;
    return true;
  });
  if (s.magicLater) {
    s.magic.push(...s.magicLater);
    delete s.magicLater;
  }
}
