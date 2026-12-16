// Bateria comparativa do Modo Herói. Roda no motor real, sem renderização.
// Uso: node test/bateria.js [--src DIR] [--seeds 24] [--first 0] [--novel]
//        [--plans 0,1,...] [--out arquivo.json] [--csv arquivo.csv] [--limit 3600]
// --src aponta para a pasta src de outra versão (ex.: a base 1.10.1) para comparar
// com o mesmo roteiro. Nenhum plano força resultado: o bot só dá ordens que um
// jogador daria pela interface e a IA dos reinos decide o resto.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf("--" + k);
  return i >= 0 ? args[i + 1] : d;
};
const root = path.resolve(opt("src", new URL("../src", import.meta.url).pathname));
const mod = (n) => import(pathToFileURL(path.join(root, n)).href);
const [world, game, pilot, legacy, conquest, dragon, sight] = await Promise.all([
  mod("world.js"),
  mod("game.js"),
  mod("pilot.js"),
  mod("legacy.js"),
  mod("conquest.js"),
  mod("dragon.js"),
  mod("sight.js"),
]);
const settlement = await mod("settlement.js");
const optional = async (n) => {
  try {
    return await mod(n);
  } catch {
    return {};
  }
};
const spec = await optional("specialization.js");
const towers = await optional("towers.js");
const career = await optional("career.js");
const data = path.join(root, "../public/06_Mapa_e_dados/");
const read = (n) => fs.readFileSync(path.join(data, n));
const w = world.world(
  JSON.parse(read("mapa.json")),
  new Float32Array(read("alturas.f32.bin").buffer.slice(0)),
  new Uint8Array(read("estradas.u8.bin")),
);
const { create, champion, tick, command, cast, dispatch, siege, site } = game;
const { requestEscort, setPilot, attackNearest, upgrade, defend, guards } =
  pilot;
const { level, trade, selectTalent } = legacy;
const { dist } = world;

export const plans = [
  "Caça seguida de Varkor",
  "Priorizar Varkor",
  "Caça inicial",
  "Escolta de seis",
  "Zonas e torre",
  "Defender e avançar",
  "Sem escolta",
  "Invasão imediata",
  "Sem comandos",
];
const crews = [
  ["ar", "ar", "sp"],
  ["sw", "sp", "ar"],
  ["lc", "ha", "hc"],
  ["sp", "sw", "ha"],
];
const seeds = Number(opt("seeds", 24)),
  first = Number(opt("first", 0)),
  limit = Number(opt("limit", 3600)),
  novel = args.includes("--novel"),
  only = opt("plans", null)?.split(",").map(Number),
  // 1.20 • --presente <id>: o herói do jogador começa com o presente do rei.
  gift = opt("presente", null);

function scenario(plan, realm, k) {
  const seed = (novel ? 61000 : 31000) + k * 37 + realm * 7 + plan;
  return {
    plan,
    realm,
    k,
    seed,
    difficulty: (k + realm) % 3,
    crew: plan === 3 ? [...crews[k % 4], ...crews[(k + 1) % 4]] : crews[k % 4],
    rivalFirst: (realm + 1 + (k % 2)) % 3,
    choice: (k + plan) % 3,
  };
}

function run(sc) {
  const s = create(w, sc.realm, sc.difficulty, sc.seed);
  settlement.openTown(w, s);
  setPilot(s, true);
  const f = s.teams[s.player];
  if (gift && !legacy.grantGift(s, f, gift)) throw new Error("presente inválido: " + gift);
  const out = {
    seed: sc.seed,
    reino: f.name,
    dificuldade: sc.difficulty,
    estrategia: plans[sc.plan],
    plano: sc.plan,
    escolta: sc.plan === 6 || sc.plan === 8 ? "" : sc.crew.join("+"),
    primeiroRival: s.teams[sc.rivalFirst].name,
    especializacao: "",
    resultado: "",
    vencedor: "",
    duracao: 0,
    mortes: 0,
    tempoMorto: 0,
    foraDeCombate: 0,
    primeiraCompra: null,
    nivel5: null,
    nivel10: null,
    marchas: 0,
    reforcos: 0,
    perdasEconomicas: 0,
    zonas: 0,
    criaturas: 0,
    gloria: 0,
    torres: 0,
    acampamentos: "",
    varkorGolpeFinal: "",
    varkorParticipou: 0,
    coracao: "",
    recompensas: 0,
    erro: "",
  };
  let dead = false,
    lastActive = 0,
    hunted = false;
  const opponent = () =>
    [sc.rivalFirst, 3 - sc.realm - sc.rivalFirst]
      .map((i) => s.teams[i])
      .find((t) => !t.dead);
  const goalFor = (h) => {
    const e6 = s.events[6];
    const t = s.time;
    const threat = Object.values(f.intel || {}).find(
      (q) => q.until > t && dist(q, w.towns[f.id]) < 45,
    );
    const rival = opponent();
    const front = rival
      ? f.known?.[rival.id] || w.towns[rival.id]
      : w.towns[f.id];
    const dragonOpen =
      e6.owner < 0 && dragon.announced(s, e6) && !(e6.guard && e6.guard.hp <= 0);
    // Caça: zonas ricas e tocas abertas (na base 1.10.1, as relíquias 0–5).
    const open = game.openSite || ((e) => e.owner < 0);
    const hunt = s.events
      .filter((e) => e.index !== 6 && open(e) && e.owner < 0)
      .sort((a, b) => dist(a, h) - dist(b, h))[0];
    const zone = s.events
      .filter((e) => (game.isZone ? game.isZone(e) : e.index < 3) && open(e) && e.owner < 0)
      .sort((a, b) => dist(a, h) - dist(b, h))[0];
    switch (sc.plan) {
      case 0:
        if (dragonOpen) return { event: e6 };
        if (!hunted && hunt && t < 420) return { event: hunt };
        return threat ? { p: threat } : { p: front };
      case 1:
        if (dragonOpen) return { event: e6 };
        if (threat) return { p: threat };
        return e6.owner < 0 && t < e6.spawn + 200
          ? { p: w.towns[f.id] }
          : { p: front };
      case 2:
        if (hunt && t < 480) return { event: hunt };
        return threat ? { p: threat } : { p: front };
      case 4:
        // Liberta zonas ricas até a Guerra Total e ergue torre no caminho.
        if (threat) return { p: threat };
        if (zone && t < conquest.warTime) return { event: zone };
        return { p: front };
      case 5:
        if (threat || t < 160) return { p: threat || w.towns[f.id] };
        return { p: front };
      case 7:
        return { p: front };
      default:
        return threat ? { p: threat } : { p: t < 160 ? w.towns[f.id] : front };
    }
  };
  try {
    while (!f.dead && s.winner == null && s.time < limit) {
      const h = champion(s, f);
      if (!h) {
        if (!dead) out.mortes++;
        dead = true;
        out.tempoMorto += 0.25;
      } else dead = false;
      if (h && s.time % 1 === 0 && sc.plan !== 8) {
        const lvl = level(f);
        // Nível 7: as três especializações se alternam pelas sementes.
        for (let i = 0; i < 3; i++)
          selectTalent(f, h, i, i === 1 ? sc.k % 3 : (sc.k + i) % 2);
        if (spec.chooseSpecialization && lvl >= 7)
          spec.chooseSpecialization(s, f, sc.choice);
        for (const j of ["espada_real", "elmo_real", "sol_imperial", "anel_energia", "couraca_ancestral", "egide_alvorada", "botas_imperiais", "insignia_conquista", "medalhao_estandarte"]) trade(s, h, j);
        for (const k of [3, 2]) upgrade(f, k);
        const r = s.units
          .filter(
            (u) =>
              u.team !== h.team &&
              u.kind !== "w" &&
              u.hp > 0 &&
              dist(u, h) <= 14 &&
              sight.inSight(sight.sources(s, f.id), u),
          )
          .sort((a, b) => dist(a, h) - dist(b, h))[0];
        const g = s.events[6].guard;
        const foe = r || (g?.hp > 0 && dist(g, h) < 16 ? g : null);
        if (foe)
          cast(s, h, lvl >= 5 && !(h.cool?.[3] > s.time) ? 3 : 2, foe, w);
        if (sc.plan !== 6 && !f.escortRequested) requestEscort(w, s, sc.crew);
        const goal = goalFor(h);
        if (goal.event) {
          if (h.expedition !== goal.event.index)
            dispatch(w, s, [h], goal.event);
        } else if (
          !h.mark &&
          h.focus == null &&
          (!h.dest || dist(h.dest, goal.p) > 14) &&
          dist(h, goal.p) > 12
        )
          command(w, [h], goal.p);
        const rival = opponent();
        const hall = rival && site(s, rival, "salao");
        if (
          hall &&
          dist(h, hall) < 30 &&
          sight.inSight(sight.sources(s, f.id), hall) &&
          h.focus !== hall.id &&
          !r
        )
          siege(w, s, [h], hall);
        else attackNearest(w, s);
        if (h.hp < legacy.life(f) * 0.4) defend(s);
        if (sc.plan === 4 && towers.useTower && s.time >= 300 && s.time % 5 === 0) {
          const a = towers.towerAction(w, s, f, h);
          if (a.kind === "raise") towers.useTower(w, s, f, h);
        }
      }
      tick(w, s);
      if (
        (f.creatureKills || 0) > 0 ||
        (f.zones || 0) > 0 ||
        s.events.slice(0, 6).some((e) => e.owner === f.id && !(game.isDen?.(e)))
      )
        hunted = true;
      if (h && (s.time - (h.hurt ?? -99) < 5 || s.time - (h.hit ?? -99) < 5))
        lastActive = s.time;
      else if (h && s.time - lastActive > 5) out.foraDeCombate += 0.25;
      if (out.primeiraCompra == null && f.owned?.length)
        out.primeiraCompra = s.time;
      if (out.nivel5 == null && level(f) >= 5) out.nivel5 = s.time;
      if (out.nivel10 == null && level(f) >= 10) out.nivel10 = s.time;
      const g = s.events[6].guard;
      if (g && g.hp <= 0 && g.since === s.time) {
        out.varkorGolpeFinal = s.teams[g.lastTeam]?.name || "";
        if ((g.contrib || [])[f.id] > 0) out.varkorParticipou++;
      }
    }
  } catch (e) {
    out.erro = String(e?.stack || e).split("\n").slice(0, 2).join(" | ");
  }
  out.duracao = s.time;
  // Depois da eliminação do jogador, a partida segue sem ordens para registrar o vencedor.
  try {
    while (s.winner == null && s.time < limit) tick(w, s);
  } catch (e) {
    out.erro ||= String(e?.stack || e).split("\n").slice(0, 2).join(" | ");
  }
  out.fim = s.time;
  out.vencedor =
    s.winner != null && s.winner >= 0
      ? s.teams[s.winner].name
      : s.winner === -1
        ? "empate"
        : "";
  out.resultado = out.erro
    ? "erro"
    : s.winner === f.id
      ? "vitória"
      : f.dead || (s.winner != null && s.winner !== f.id)
        ? "derrota"
        : "tempo limite";
  out.especializacao = spec.specializationName?.(f) || "";
  out.marchas = f.marchCount ?? f.waveCount ?? 0;
  out.reforcos = f.supportCount || 0;
  out.perdasEconomicas =
    (f.workersLost || 0) +
    s.sites.filter((b) => b.team === f.id && b.destroyed != null).length;
  // Corações: a versão nova conta cada captura (t.hearts); a base só guarda
  // o fim do último bônus (t.heart), então ali vale "ao menos uma".
  const hearts = (t) => t.hearts ?? (t.heart != null ? 1 : 0);
  out.coracao = s.teams.filter((t) => hearts(t) > 0).map((t) => t.name).join("+");
  out.recompensas = f.bounties || 0;
  out.zonas = f.zones || 0;
  out.criaturas = f.creatureKills || 0;
  out.gloria = f.glory || 0;
  out.torres = f.towersRaised || 0;
  // 1.19: acampamentos por reino ao fim (prontos+em obra/ruínas).
  out.acampamentos = s.teams
    .map((t) => {
      const c = s.sites.filter((b) => b.type === "acampamento" && b.team === t.id);
      return c.filter((b) => b.destroyed == null).length + "+" + c.filter((b) => b.destroyed != null).length;
    })
    .join("/");
  out.capturasCoracao = s.teams.map(hearts).join("/");
  out.quedasVarkor = s.teams.map((t) => t.varkorKills || 0).join("/");
  // Estado final: quem ainda tem Salão e quanto resta de cada um (diagnóstico do limite).
  out.reinosVivos = s.teams.filter((t) => !t.dead).map((t) => t.name).join("+");
  out.saloes = s.teams
    .map((t) => {
      const b = site(s, t, "salao");
      return b && !t.dead ? Math.round((100 * b.hp) / conquest.hallHP) : 0;
    })
    .join("/");
  out.exercitos = s.teams
    .map((t) => s.units.filter((u) => u.team === t.id && u.hp > 0 && u.kind !== "w" && u.kind !== "hero").length)
    .join("/");
  return out;
}

const results = [];
const t0 = Date.now();
for (let plan = 0; plan < 9; plan++) {
  if (only && !only.includes(plan)) continue;
  for (let realm = 0; realm < 3; realm++)
    for (let k = first; k < first + seeds; k++) {
      const r = run(scenario(plan, realm, k));
      results.push(r);
      if (args.includes("--verbose")) console.log(JSON.stringify(r));
    }
  const mine = results.filter((r) => r.plano === plan);
  console.log(
    plans[plan] +
      ": " +
      mine.filter((r) => r.resultado === "vitória").length +
      "/" +
      mine.length +
      " vitórias · " +
      mine.filter((r) => r.resultado === "tempo limite").length +
      " no limite · " +
      mine.filter((r) => r.resultado === "erro").length +
      " erros · " +
      Math.round((Date.now() - t0) / 1000) +
      " s",
  );
}
const out = opt("out", null);
if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1));
const csv = opt("csv", null);
if (csv && results.length) {
  const keys = Object.keys(results[0]);
  const esc = (v) => {
    const t = v == null ? "" : String(v);
    return /[",;\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  fs.writeFileSync(
    csv,
    [keys.join(","), ...results.map((r) => keys.map((k) => esc(r[k])).join(","))].join(
      "\n",
    ),
  );
}
