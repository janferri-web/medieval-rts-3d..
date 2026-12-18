// Testes da simulação de Lâmina (jogo de ação): tempos, aparo, esquiva, postura, execução,
// colisões e partidas completas jogadas por um robô.
import assert from "node:assert/strict";
import { createWorld, step, emptyInput, TUNING, FOES, WAVES, actionPhase } from "../src/lamina/sim.js";

const DT = 1 / 60;
const log = (...a) => console.log("  " + a.join(" "));

function run(w, secs, inputFn = () => emptyInput()) {
  const n = Math.round(secs / DT);
  const evs = [];
  for (let i = 0; i < n; i++) {
    step(w, DT, inputFn(w, i));
    evs.push(...w.events.map((e) => ({ ...e, t: w.t })));
    if (w.state !== "play") break;
  }
  return evs;
}

/** mundo sem ondas, com inimigos postos à mão */
function sandbox(foes, opts = {}) {
  const w = createWorld({ seed: opts.seed ?? 3, difficulty: opts.difficulty ?? "normal", waves: [{ name: "teste", foes }] });
  // gera a onda já (sem esperar) e coloca os inimigos na frente do jogador
  w.waveT = 0;
  step(w, DT);
  const p = w.player;
  p.x = 0;
  p.z = 0;
  p.yaw = 0;
  w.actors
    .filter((a) => a.team === "enemy")
    .forEach((e, i) => {
      e.x = (i - (foes.length - 1) / 2) * 1.6;
      e.z = opts.dist ?? 2.2;
      e.yaw = Math.PI;
      e.state = "circle";
      e.cooldown = 99;
    });
  return w;
}
const press = (k, extra = {}) => ({ ...emptyInput(), [k]: true, ...extra });

// ---------------------------------------------------------------- 1. combo leve: tempos e cadeia
{
  const w = sandbox(["bruto"]);
  const e = w.actors.find((a) => a.team === "enemy");
  e.hp = e.maxHp = 9999;
  e.maxPosture = 9999;
  const hits = [];
  let i = 0;
  const evs = run(w, 2.2, () => (i++ % 6 === 0 ? press("light") : emptyInput()));
  for (const ev of evs) if (ev.type === "hit") hits.push(ev);
  const moves = hits.map((h) => h.move).join(",");
  assert.ok(moves.startsWith("L1,L2,L3,L4"), "combo de 4 cortes: " + moves);
  const t4 = hits[3].t - hits[0].t;
  log(`combo L1→L4: ${moves.split(",").slice(0, 4).join(" ")} em ${t4.toFixed(2)} s (impacto do 1º em ${(hits[0].t - DT).toFixed(2)} s)`);
  assert.ok(t4 > 0.9 && t4 < 1.6, "cadência do combo");
  assert.ok(hits[0].t < 0.3, "primeiro impacto rápido");
}

// ---------------------------------------------------------------- 2. avanço não atravessa o alvo
{
  const w = sandbox(["soldado"], { dist: 3.0 });
  const e = w.actors.find((a) => a.team === "enemy");
  e.hp = 999;
  e.F = { ...e.F, guard: 0 };
  let minD = 9;
  let i = 0;
  run(w, 3, () => {
    minD = Math.min(minD, Math.hypot(w.player.x - e.x, w.player.z - e.z));
    return i++ % 8 === 0 ? press("light") : emptyInput();
  });
  log(`distância mínima no avanço: ${minD.toFixed(2)} m (raios somados ${(w.player.radius + e.radius).toFixed(2)})`);
  assert.ok(minD >= w.player.radius + e.radius - 0.02, "jogador não atravessa o inimigo");
}

// ---------------------------------------------------------------- 3. aparo perfeito × defesa comum × imbloqueável
function blockCase(lead, red = false) {
  const w = sandbox(["soldado"], { dist: 2.0 });
  const e = w.actors.find((a) => a.team === "enemy");
  const atk = { ...FOES.soldado.attacks[0], chain: 0, red };
  e.F = { ...e.F, attacks: [atk] };
  e.state = "approach";
  e.cooldown = 0;
  let impactAt = null, pressed = false;
  const seen = new Set();
  const evs = run(w, 2.0, (w2) => {
    seen.add(e.state);
    if (e.state === "attack" && impactAt === null) impactAt = w2.t + (e.move.hit - e.moveT);
    const want = impactAt !== null && w2.t >= impactAt - lead;
    const inp = { ...emptyInput(), block: want, blockPressed: want && !pressed };
    if (want) pressed = true;
    return inp;
  });
  return { w, evs, e, seen };
}
{
  const ok = blockCase(0.1);
  assert.ok(ok.evs.some((x) => x.type === "parry"), "aparo a 0,10 s do impacto");
  assert.ok(ok.seen.has("parried") || ok.seen.has("broken"), "atacante desequilibrado");
  const late = blockCase(0.45);
  assert.ok(late.evs.some((x) => x.type === "block") && !late.evs.some((x) => x.type === "parry"), "defesa comum a 0,45 s");
  const chip = late.w.player.maxHp - late.w.player.hp;
  const red = blockCase(0.1, true);
  assert.ok(red.evs.some((x) => x.type === "hurt" && x.red), "vermelho atravessa a guarda");
  log(`aparo: janela ${TUNING.parryWindow} s; defesa comum passa ${chip} de dano; vermelho: ${red.w.player.maxHp - red.w.player.hp} de dano`);
}

// ---------------------------------------------------------------- 4. esquiva: invulnerável, perfeita e contragolpe
{
  const w = sandbox(["soldado"], { dist: 2.0 });
  const e = w.actors.find((a) => a.team === "enemy");
  e.state = "approach";
  e.cooldown = 0;
  let impactAt = null, dodged = false, afterLight = false;
  const evs = run(w, 2.2, (w2) => {
    if (e.state === "attack" && impactAt === null) impactAt = w2.t + (e.move.hit - e.moveT);
    if (impactAt !== null && !dodged && w2.t >= impactAt - 0.08) {
      dodged = true;
      return press("dodge", { mx: 1, mz: 0 });
    }
    if (dodged && !afterLight && w2.player.state === "idle") {
      afterLight = true;
      return press("light");
    }
    return emptyInput();
  });
  const pd = evs.find((x) => x.type === "perfectDodge");
  assert.ok(pd, "esquiva perfeita");
  assert.equal(w.player.hp, w.player.maxHp, "sem dano na esquiva");
  const counter = evs.find((x) => x.type === "hit" && x.move === "C");
  assert.ok(counter, "contragolpe depois da esquiva perfeita");
  const moved = Math.hypot(w.player.x, w.player.z);
  log(`esquiva: ${TUNING.dodge.dist} m em ${TUNING.dodge.dur} s, perfeita detectada, contragolpe de ${counter.dmg}`);
  void moved;
}

// ---------------------------------------------------------------- 5. postura → execução
{
  const w = sandbox(["soldado"]);
  const e = w.actors.find((a) => a.team === "enemy");
  e.hp = e.maxHp = 9999;
  e.F = { ...e.F, guard: 0 };
  let i = 0;
  const evs = run(w, 6, () => (i++ % 9 === 0 ? press(i % 27 === 1 ? "kick" : "light") : emptyInput()));
  const br = evs.find((x) => x.type === "postureBreak");
  assert.ok(br, "postura quebrada");
  const fin = evs.find((x) => x.type === "finisher");
  assert.ok(fin, "execução");
  assert.ok(!e.alive, "executado morre");
  log(`postura quebrada em ${br.t.toFixed(2)} s; execução em ${fin.t.toFixed(2)} s`);
}

// ---------------------------------------------------------------- 6. guarda do soldado e chute
{
  const w = sandbox(["soldado"]);
  const e = w.actors.find((a) => a.team === "enemy");
  e.F = { ...e.F, guard: 1 };
  e.hp = 999;
  let i = 0;
  const evs = run(w, 0.5, () => (i++ === 0 ? press("light") : emptyInput()));
  assert.ok(evs.some((x) => x.type === "deflect"), "soldado defende o corte de frente");
  const w2 = sandbox(["soldado"]);
  const e2 = w2.actors.find((a) => a.team === "enemy");
  e2.F = { ...e2.F, guard: 1 };
  e2.hp = 999;
  i = 0;
  const evs2 = run(w2, 0.7, () => (i++ === 0 ? press("kick") : emptyInput()));
  assert.ok(evs2.some((x) => x.type === "hit" && x.kick), "chute atravessa a guarda");
  log("guarda: corte leve defendido (rebote); chute quebra a guarda");
}

// ---------------------------------------------------------------- 7. golpe forte carregado
{
  const w = sandbox(["soldado", "soldado", "soldado"], { dist: 1.8 });
  for (const e of w.actors) if (e.team === "enemy") e.hp = 999;
  let i = 0;
  const evs = run(w, 1.8, () => {
    i++;
    return { ...emptyInput(), heavy: i === 1, heavyHeld: i < 40 };
  });
  const hc = evs.filter((x) => x.type === "hit" && x.move === "HC");
  assert.ok(hc.length >= 2, "giro carregado acerta vários: " + hc.length);
  log(`giro carregado acertou ${hc.length} inimigos (${hc[0].dmg} cada)`);
}

// ---------------------------------------------------------------- 8. robô joga a campanha
function bot(w) {
  const p = w.player;
  const inp = emptyInput();
  const foes = w.actors.filter((a) => a.team === "enemy" && a.alive && a.state !== "enter");
  if (!foes.length || !p.alive) return inp;
  const near = foes.reduce((b, e) => (Math.hypot(e.x - p.x, e.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? e : b));
  const dN = Math.hypot(near.x - p.x, near.z - p.z);
  // ameaça iminente
  for (const e of foes) {
    if (e.state !== "attack" || e.hitDone.has(-1)) continue;
    const tti = (e.move.hit - e.moveT) / (w.slow.t > 0 ? w.slow.scale : 1);
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if (d > e.move.range + 1.6) continue;
    if (e.move.red) {
      if (tti < 0.2 && p.state !== "dodge") {
        const ax = p.x - e.x, az = p.z - e.z, l = Math.hypot(ax, az) || 1;
        return { ...inp, dodge: true, mx: -az / l, mz: ax / l };
      }
    } else if (tti < 0.13) {
      bot.blocking = bot.blocking ?? false;
      const first = !bot.blocking;
      bot.blocking = true;
      return { ...inp, block: true, blockPressed: first };
    }
  }
  bot.blocking = false;
  const broken = foes.find((e) => e.state === "broken");
  if (broken && Math.hypot(broken.x - p.x, broken.z - p.z) < 2.6) return { ...inp, light: true };
  if (p.hp < p.maxHp * 0.45 && p.focus >= 1 && dN > 3) return { ...inp, heal: true };
  const tgt = broken ?? near;
  const d = Math.hypot(tgt.x - p.x, tgt.z - p.z);
  if (d > 2.4) {
    const l = d || 1;
    return { ...inp, mx: (tgt.x - p.x) / l, mz: (tgt.z - p.z) / l, sprint: d > 7 };
  }
  bot.n = (bot.n ?? 0) + 1;
  if (bot.n % 7) return inp;
  if (tgt.F.armor >= 1) return { ...inp, [bot.n % 21 === 0 ? "kick" : "heavy"]: true };
  return { ...inp, [bot.n % 35 === 0 ? "kick" : "light"]: true };
}

const results = [];
for (const difficulty of ["facil", "normal"]) {
  for (const seed of [1, 2, 3, 4, 5]) {
    const w = createWorld({ seed, difficulty });
    let maxStack = 0, nan = false, outside = 0;
    run(w, 900, (w2) => {
      for (const a of w2.actors) {
        if (!Number.isFinite(a.x) || !Number.isFinite(a.z)) nan = true;
        if (a.state !== "enter" && Math.hypot(a.x, a.z) > w2.map.radius + 0.01) outside++;
      }
      const live = w2.actors.filter((a) => a.alive);
      for (let i = 0; i < live.length; i++)
        for (let j = i + 1; j < live.length; j++) {
          const a = live[i], b = live[j];
          const ov = a.radius + b.radius - Math.hypot(a.x - b.x, a.z - b.z);
          if (ov > maxStack && a.state !== "finisher" && b.state !== "finisher" && a.state !== "executed" && b.state !== "executed" && a.state !== "dodge" && b.state !== "dodge") maxStack = ov;
        }
      return bot(w2);
    });
    assert.ok(!nan, "sem NaN");
    assert.equal(outside, 0, "ninguém sai da arena");
    results.push({ difficulty, seed, state: w.state, wave: w.wave + 1, ...w.stats, hp: w.player.hp, maxStack });
  }
}
console.log("  dificuldade semente resultado onda tempo  golpes aparos esquivasP execuções série dano  hpFinal sobreposição");
for (const r of results)
  console.log(
    `  ${r.difficulty.padEnd(11)} ${String(r.seed).padEnd(7)} ${r.state.padEnd(9)} ${String(r.wave).padEnd(4)} ${r.time.toFixed(0).padStart(4)}s ${String(r.hits).padStart(6)} ${String(r.parries).padStart(6)} ${String(r.perfectDodges).padStart(9)} ${String(r.finishers).padStart(9)} ${String(r.bestCombo).padStart(5)} ${String(r.damageTaken).padStart(5)} ${String(r.hp).padStart(7)} ${r.maxStack.toFixed(3)}`,
  );
const wins = results.filter((r) => r.state === "win").length;
assert.ok(results.filter((r) => r.difficulty === "facil").every((r) => r.state === "win"), "robô vence no fácil");
assert.ok(wins >= 7, "robô vence a maioria das partidas: " + wins);
assert.ok(results.every((r) => r.maxStack < 0.12), "sem corpos empilhados");
assert.ok(results.some((r) => r.parries > 0) && results.some((r) => r.finishers > 0), "aparos e execuções acontecem");

// ---------------------------------------------------------------- 9. sem defesa, o jogador perde
{
  const w = createWorld({ seed: 9, difficulty: "normal" });
  run(w, 400, (w2) => {
    const p = w2.player;
    const e = w2.actors.find((a) => a.team === "enemy" && a.alive);
    if (!e) return emptyInput();
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    return d > 2 ? { ...emptyInput(), mx: (e.x - p.x) / d, mz: (e.z - p.z) / d } : emptyInput();
  });
  assert.equal(w.state, "lose", "parado, o jogador é derrotado");
  log(`parado: derrotado na onda ${w.wave + 1} aos ${w.stats.time.toFixed(0)} s`);
}

// ---------------------------------------------------------------- 10. determinismo e fase das animações
{
  const a = createWorld({ seed: 11 }), b = createWorld({ seed: 11 });
  bot.n = 0;
  bot.blocking = false;
  run(a, 60, bot);
  bot.n = 0;
  bot.blocking = false;
  run(b, 60, bot);
  assert.equal(JSON.stringify(a.stats), JSON.stringify(b.stats), "mesma semente, mesma partida");
  assert.equal(actionPhase(0.15, 0.42, 0.15, 0.43), 0.43);
  assert.ok(Math.abs(actionPhase(0.42, 0.42, 0.15, 0.43) - 1) < 1e-9);
  void WAVES;
}
console.log("Duelo OK");
