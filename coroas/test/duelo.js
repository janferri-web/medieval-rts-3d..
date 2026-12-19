// Testes da simulação de Lâmina (jogo de ação): tempos, aparo, esquiva, postura, execução,
// colisões e partidas completas jogadas por um robô.
import assert from "node:assert/strict";
import { createWorld, step, emptyInput, TUNING, FOES, WAVES, actionPhase, groundAt, NEVOA_WAVES, forceNevoa, DUNAS_WAVES, forceDunas, GENERAL_WAVES, forceGeneral } from "../src/lamina/sim.js";
import { GENERAL } from "../src/lamina/general/config.js";
import { NEVOA } from "../src/lamina/nevoa/config.js";
import { DUNAS } from "../src/lamina/dunas/config.js";
import { bot } from "../src/lamina/bot.js";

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
  assert.ok(moves.startsWith("L1,K1,L3,L4"), "□□□□ = corte, chute, revés, golpe final: " + moves);
  const t4 = hits[3].t - hits[0].t;
  log(`combo □□□□: ${moves.split(",").slice(0, 4).join(" ")} em ${t4.toFixed(2)} s (impacto do 1º em ${(hits[0].t - DT).toFixed(2)} s)`);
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
// ---------------------------------------------------------------- 11. pulo, escalada e queda das bordas
{
  const w = sandbox(["soldado"], {});
  const p = w.player;
  // inimigo parado longe (só para a onda não acabar)
  w.actors.filter((a) => a.team === "enemy").forEach((e) => ((e.x = 14), (e.z = 0), (e.state = "executed")));
  // pulo parado: altura e tempo no ar
  let top = 0, air = 0;
  let i = 0;
  const evs = run(w, 1.2, () => {
    top = Math.max(top, p.y);
    if (p.state === "air") air += DT;
    return i++ === 0 ? press("jump") : emptyInput();
  });
  log(`pulo: altura ${top.toFixed(2)} m, ${air.toFixed(2)} s no ar, pouso: ${evs.some((e) => e.type === "land")}`);
  assert.ok(top > 0.95 && top < 1.25, "altura do pulo");
  assert.ok(air > 0.5 && air < 0.75, "tempo no ar");
  assert.equal(p.y, 0);

  // subir no estrado com a mão na borda (apertando pulo de frente para ele)
  const dais = w.map.obstacles.find((o) => o.kind === "dais");
  const ang = Math.atan2(-dais.x, -dais.z);
  p.x = dais.x + Math.sin(ang) * (dais.r + p.radius + 0.2);
  p.z = dais.z + Math.cos(ang) * (dais.r + p.radius + 0.2);
  p.yaw = ang + Math.PI;
  p.state = "idle";
  i = 0;
  const ev2 = run(w, 0.8, () => (i++ === 0 ? press("jump") : emptyInput()));
  const v = ev2.find((e) => e.type === "vault");
  log(`escalada: ${v ? "sim" : "não"}, em cima a ${p.y.toFixed(2)} m (estrado ${dais.h} m), estado ${p.state}`);
  assert.ok(v && Math.abs(p.y - dais.h) < 1e-6, "subiu no estrado");
  assert.ok(groundAt(w, p.x, p.z) === dais.h);

  // andar para fora: cai e pousa no chão
  const out = { mx: Math.sin(ang), mz: Math.cos(ang) };
  const ev3 = run(w, 1.4, () => ({ ...emptyInput(), ...out }));
  log(`queda da borda: pouso ${ev3.some((e) => e.type === "land")}, altura final ${p.y.toFixed(2)}`);
  assert.equal(p.y, 0);
  assert.ok(Math.hypot(p.x - dais.x, p.z - dais.z) > dais.r, "saiu do estrado");

  // correndo e pulando contra os caixotes: agarra a borda no ar
  const cr = w.map.obstacles.find((o) => o.kind === "crates");
  p.x = cr.x - 3.2;
  p.z = cr.z;
  p.yaw = Math.PI / 2;
  p.state = "idle";
  p.vx = p.vz = 0;
  i = 0;
  let onTop = 0;
  const ev4 = run(w, 1.3, () => {
    if (Math.abs(p.y - cr.h) < 1e-6) onTop++;
    return { ...emptyInput(), mx: i < 30 ? 1 : 0, mz: 0, jump: i++ === 4 };
  });
  const v4 = ev4.find((e) => e.type === "vault");
  log(`pulo correndo nos caixotes: ${v4 ? (v4.air ? "agarrou a borda no ar" : "subiu do chão") : "não subiu"}, em cima ${p.y.toFixed(2)} m`);
  assert.ok(v4?.air && onTop > 0 && Math.abs(p.y - cr.h) < 1e-6, "agarra a borda no ar e fica em cima");
}

// ---------------------------------------------------------------- 12. ataque aéreo e pulo sobre a varredura baixa
{
  const w = sandbox(["soldado", "soldado"], { dist: 2.6 });
  const foes = w.actors.filter((a) => a.team === "enemy");
  foes.forEach((e) => ((e.F = { ...e.F, guard: 0 }), (e.hp = 999)));
  let i = 0;
  const evs = run(w, 1.4, () => (i === 0 ? (i++, press("jump")) : i++ === 14 ? press("light") : emptyInput()));
  const pl = evs.find((e) => e.type === "plunge");
  const hits = evs.filter((e) => e.type === "hit" && e.move === "P");
  log(`ataque aéreo: pousou com ${pl?.hits ?? 0} acerto(s), dano ${hits.map((h) => h.dmg).join("/")}`);
  assert.ok(pl && hits.length >= 1 && hits[0].dmg === TUNING.moves.P.dmg, "ataque aéreo acerta no pouso");

  // varredura vermelha baixa do bruto: pulando por cima, não acerta
  const w2 = sandbox(["bruto"], { dist: 2.4 });
  const b = w2.actors.find((a) => a.team === "enemy");
  const atk = FOES.bruto.attacks.find((a) => a.low);
  b.cooldown = 0;
  b.F = { ...b.F, attacks: [atk] };
  b.state = "approach";
  let jumped = false;
  const ev2 = run(w2, 2.5, () => {
    const tti = b.state === "attack" ? b.move.hit - b.moveT : 9;
    if (!jumped && tti < 0.3) {
      jumped = true;
      return press("jump");
    }
    return emptyInput();
  });
  const wh = ev2.find((e) => e.type === "enemyWhiff");
  log(`pulo sobre a varredura vermelha: ${wh?.jumped ? "passou por cima" : "atingido"} (vida ${w2.player.hp})`);
  assert.ok(wh?.jumped && w2.player.hp === w2.player.maxHp, "pular a varredura baixa");
}

// ---------------------------------------------------------------- 13. almas vermelhas e azuis
{
  const w = sandbox(["soldado"], { dist: 2.0 });
  const p = w.player;
  const e = w.actors.find((a) => a.team === "enemy");
  p.hp = 100;
  p.focus = 0;
  e.hp = 1;
  e.F = { ...e.F, guard: 0 };
  w.waves = [{ name: "t", foes: ["soldado"] }, { name: "t2", foes: ["soldado"] }];
  const evs = run(w, 0.4, (_, i) => (i === 0 ? press("light") : emptyInput()));
  const n = w.souls.length;
  assert.ok(evs.some((x) => x.type === "death") && n >= 2, "almas soltas");
  const hp0 = p.hp;
  const ev2 = run(w, 2.6);
  const got = ev2.filter((x) => x.type === "soul");
  const red = got.filter((x) => x.kind === "red").length, blue = got.length - red;
  log(`almas: ${red} vermelhas (+${p.hp - hp0} vida), ${blue} azuis (foco ${p.focus.toFixed(2)})`);
  assert.equal(got.length, n);
  assert.equal(w.souls.length, 0);
  assert.ok(p.hp > hp0);
  assert.ok(Math.abs(p.focus - (TUNING.player.focusPerHit + blue * TUNING.souls.blue)) < 1e-6);
}

// ---------------------------------------------------------------- 14. adversários: guarda por reação, passo atrás e riposta
{
  // guarda: o soldado vê o corte e levanta a guarda antes do impacto
  const w = sandbox(["soldado"], { dist: 2.0 });
  const e = w.actors.find((a) => a.team === "enemy");
  e.F = { ...e.F, guard: 1, evade: 0, riposte: 0 };
  const evs = run(w, 0.4, (_, i) => (i === 0 ? press("light") : emptyInput()));
  const g = evs.find((x) => x.type === "foeGuard"), d = evs.find((x) => x.type === "deflect");
  log(`guarda por reação: levantou ${g ? (d.t - g.t).toFixed(2) + " s antes do impacto" : "não"}; dano ${e.maxHp - e.hp}`);
  assert.ok(g && d && g.t < d.t && e.hp === e.maxHp, "defendeu de frente");
  // pelas costas não defende
  const w2 = sandbox(["soldado"], { dist: 2.0 });
  const e2 = w2.actors.find((a) => a.team === "enemy");
  e2.F = { ...e2.F, guard: 1, evade: 0, riposte: 0 };
  e2.yaw = 0;
  run(w2, 0.4, (_, i) => (i === 0 ? press("light") : emptyInput()));
  assert.ok(e2.hp < e2.maxHp, "de costas toma o golpe");

  // passo atrás: o lanceiro sai do alcance e o corte erra; depois devolve com a lança
  const w3 = sandbox(["lanceiro"], { dist: 2.0 });
  const e3 = w3.actors.find((a) => a.team === "enemy");
  e3.F = { ...e3.F, guard: 0, evade: 1, riposte: 1 };
  const ev3 = run(w3, 1.6, (_, i) => (i === 0 ? press("light") : emptyInput()));
  const ev = ev3.find((x) => x.type === "foeEvade");
  log(`passo atrás: ${ev ? "sim" : "não"}, corte ${ev3.some((x) => x.type === "whiff") ? "errou" : "acertou"}, riposta ${ev3.some((x) => x.type === "riposte") ? "sim" : "não"}`);
  assert.ok(ev && ev3.some((x) => x.type === "whiff") && e3.hp === e3.maxHp, "esquivou para trás");
  assert.ok(ev3.some((x) => x.type === "riposte" ) && ev3.some((x) => x.type === "enemySwing"), "devolveu o ataque");

  // golpe pesado não se defende: quebra a guarda erguida
  const w4 = sandbox(["soldado"], { dist: 2.0 });
  const e4 = w4.actors.find((a) => a.team === "enemy");
  e4.F = { ...e4.F, guard: 1, evade: 0, riposte: 0 };
  run(w4, 1.2, (_, i) => (i === 0 ? press("heavy") : emptyInput()));
  assert.ok(e4.hp < e4.maxHp, "forte passa pela guarda");
}

// ---------------------------------------------------------------- 15. investida (correndo + corte)
{
  const w = sandbox(["soldado"], { dist: 9 });
  const e = w.actors.find((a) => a.team === "enemy");
  e.F = { ...e.F, guard: 1, evade: 0, riposte: 0 };
  e.hp = 999;
  let done = false;
  const evs = run(w, 1.6, () => {
    const d = Math.hypot(e.x - w.player.x, e.z - w.player.z);
    if (!done && d < 4.2) {
      done = true;
      return press("light", { mz: 1, sprint: true });
    }
    return { ...emptyInput(), mz: done ? 0 : 1, sprint: !done };
  });
  const h = evs.find((x) => x.type === "hit");
  log(`investida: ${h ? h.move + " " + h.dmg + " de dano, atravessou a guarda" : "não acertou"}`);
  assert.ok(h && h.move === "R" && h.dmg === TUNING.moves.R.dmg, "investida acerta de longe e passa pela guarda");
}

// ---------------------------------------------------------------- 16. combinações □/△
{
  const seq = (keys, gap = 16) => {
    const w = sandbox(["bruto"]);
    const e = w.actors.find((a) => a.team === "enemy");
    e.hp = e.maxHp = 9999;
    e.maxPosture = 9999;
    let i = 0;
    const evs = run(w, 3, () => {
      const k = keys[Math.floor(i / gap)];
      const edge = i++ % gap === 0 && k;
      return edge ? press(k === "□" ? "light" : "heavy", { heavyHeld: k === "△" }) : emptyInput();
    });
    return evs.filter((x) => x.type === "swing").map((x) => x.move).join(",");
  };
  const got = { "□△": seq(["□", "△"]), "□□△": seq(["□", "□", "△"]), "△□": seq(["△", "□"], 34) };
  log(`combinações: □△ = ${got["□△"]}; □□△ = ${got["□□△"]}; △□ = ${got["△□"]}`);
  assert.equal(got["□△"], "L1,H2");
  assert.equal(got["□□△"], "L1,K1,HC");
  assert.ok(got["△□"].endsWith("H,L3"), "forte seguido de revés: " + got["△□"]);
}


// ---------------------------------------------------------------- 17. arco: troca, tiro rápido, tenso, rajada, triplo, explosiva, chuva
function bowBox(foes, dist, opts = {}) {
  const w = sandbox(foes, { dist, ...opts });
  for (const e of w.actors.filter((a) => a.team === "enemy")) {
    e.hp = e.maxHp = 9999;
    e.maxPosture = 9999;
    e.F = { ...e.F, guard: opts.guard ?? 0, evade: opts.evade ?? 0, walk: opts.walk ?? 0, run: opts.run ?? 0 };
    e.stepT = 99;
  }
  const p = w.player;
  p.weapon = "bow";
  return w;
}
const ofType = (evs, type) => evs.filter((e) => e.type === type);
{
  // troca de arma
  const w = sandbox(["soldado"], { dist: 9 });
  run(w, 0.5, (_, i) => (i === 0 ? press("swap") : emptyInput()));
  assert.equal(w.player.weapon, "bow", "□ troca para o arco");
  run(w, 0.5, (_, i) => (i === 0 ? press("swap") : emptyInput()));
  assert.equal(w.player.weapon, "sword", "e volta para a espada");
}
{
  // tiro rápido: cadência de ~0,5 s, flecha voa reta e acerta a 10 m
  const w = bowBox(["lanceiro"], 10);
  const evs = run(w, 2.6, (_, i) => (i % 30 === 0 ? press("light") : emptyInput()));
  const fires = ofType(evs, "arrowFire"), hits = ofType(evs, "arrowHit");
  log(`tiro rápido: ${fires.length} flechas em 2,6 s, ${hits.length} acertos, voo ${(hits[0].t - fires[0].t).toFixed(2)} s`);
  assert.ok(fires.length >= 4 && hits.length >= 4, "□ repetido = tiros rápidos que acertam");
  assert.ok(hits[0].t - fires[0].t < 0.35, "flecha rápida");
  assert.ok(fires[1].t - fires[0].t > 0.45 && fires[1].t - fires[0].t < 0.6, "ciclo aljava → soltar ≈ 0,5 s");
}
{
  // tiro tenso (segurar △): mira na cabeça, crítico e atravessa dois em fila
  const w = bowBox(["lanceiro", "lanceiro"], 7);
  const [a, b] = w.actors.filter((x) => x.team === "enemy");
  a.x = 0; a.z = 6; b.x = 0; b.z = 10;
  w.lock = a.id;
  const evs = run(w, 1.8, (_, i) => (i < 70 ? { ...emptyInput(), heavy: i === 0, heavyHeld: true } : emptyInput()));
  const hits = ofType(evs, "arrowHit");
  log(`tiro tenso: ${hits.map((h) => `${h.kind} ${h.dmg}${h.crit ? " crítico" : ""}`).join(", ")}`);
  assert.ok(hits.length === 2 && hits[0].kind === "full", "carga cheia atravessa os dois");
  assert.ok(hits[0].crit && hits[0].dmg >= 60, "na cabeça vale mais");
  assert.ok(["stagger", "hit"].includes(a.state) || a.st < 1.2, "cambaleia");
  // soltar cedo: fraco, não atravessa
  const w2 = bowBox(["lanceiro", "lanceiro"], 7);
  const [c, d] = w2.actors.filter((x) => x.team === "enemy");
  c.x = 0; c.z = 6; d.x = 0; d.z = 10;
  w2.lock = c.id;
  const h2 = ofType(run(w2, 1.2, (_, i) => ({ ...emptyInput(), heavy: i === 0, heavyHeld: i < 4 })), "arrowHit");
  assert.ok(h2.length === 1 && h2[0].dmg < 30, "toque rápido em △ = tiro fraco");
}
{
  // rajada (segurar □ com foco): até 10 flechas seguidas
  const w = bowBox(["bruto"], 8);
  w.player.focus = 2;
  const evs = run(w, 3, (_, i) => ({ ...emptyInput(), light: i === 0, lightHeld: i < 100 }));
  const fl = ofType(evs, "flurry")[0];
  const hits = ofType(evs, "arrowHit").filter((h) => h.kind === "flurry");
  log(`rajada: ${fl?.n} flechas, ${hits.length} acertos, foco ${w.player.focus.toFixed(2)}`);
  assert.equal(fl?.n, 10, "carga cheia = 10 flechas");
  assert.ok(hits.length >= 8, "a rajada acerta");
  assert.ok(w.player.focus < 1.6, "gasta foco");
  // sem foco: segurar □ só dá o tiro rápido
  const w2 = bowBox(["bruto"], 8);
  w2.player.focus = 0.2;
  const e2 = run(w2, 1.5, (_, i) => ({ ...emptyInput(), light: i === 0, lightHeld: i < 80 }));
  assert.ok(!ofType(e2, "flurry").length && ofType(e2, "arrowFire").length === 1, "sem foco não carrega");
}
{
  // □□△ = tiro triplo em três alvos
  const w = bowBox(["lanceiro", "lanceiro", "lanceiro"], 8);
  const evs = run(w, 2, (_, i) => (i === 0 || i === 26 ? press("light") : i === 52 ? press("heavy") : emptyInput()));
  const tri = ofType(evs, "arrowHit").filter((h) => h.kind === "triad");
  log(`tiro triplo: ${tri.length} acertos em ${new Set(tri.map((h) => h.who)).size} alvos`);
  assert.ok(tri.length >= 2 && new Set(tri.map((h) => h.who)).size >= 2, "□□△ espalha em vários alvos");
}
{
  // ○ com o arco = flecha explosiva (área, munição contada)
  const w = bowBox(["soldado", "soldado"], 9);
  w.player.blastAmmo = 1;
  const evs = run(w, 1.6, (_, i) => (i === 0 ? press("blockPressed") : i === 60 ? press("blockPressed") : emptyInput()));
  const bl = ofType(evs, "blast")[0];
  log(`explosiva: ${bl?.hits} atingidos, munição ${w.player.blastAmmo}`);
  assert.ok(bl && bl.hits === 2, "estouro pega os dois");
  assert.ok(ofType(evs, "noAmmo").length === 1, "sem munição avisa");
  assert.ok(w.actors.filter((a) => a.team === "enemy").every((e) => e.state === "stagger" || e.state === "circle"), "derruba");
}
{
  // escudo: o soldado ergue o escudo ao ver o arco tenso e defende de frente; pelas costas entra
  const w = bowBox(["soldado"], 9, { guard: 1, walk: 1.7 });
  const e = w.actors.find((a) => a.team === "enemy");
  const evs = run(w, 1.6, (_, i) => ({ ...emptyInput(), heavy: i === 0, heavyHeld: i < 40 }));
  assert.ok(ofType(evs, "foeGuard").length >= 1 && ofType(evs, "arrowBlock").length === 1, "escudo defende a flecha");
  assert.ok(e.z < 9, "avança atrás do escudo");
  e.yaw = 0; // de costas (cambaleando, sem virar)
  e.state = "stagger";
  e.st = -1;
  e.F = { ...e.F, guard: 0 };
  const h = ofType(run(w, 1, (_, i) => (i === 0 ? press("light") : emptyInput())), "arrowHit");
  assert.ok(h.length === 1 && h[0].back, "pelas costas acerta (e vale mais)");
}
{
  // lanceiro desvia de lado do tiro tenso
  const w = bowBox(["lanceiro"], 9, { evade: 1 });
  const evs = run(w, 1.6, (_, i) => ({ ...emptyInput(), heavy: i === 0, heavyHeld: i < 50 }));
  assert.ok(ofType(evs, "foeEvade").length === 1, "passo de lado ao ver a flecha sair");
}
{
  // no ar: □ = tiro aéreo que segura a queda; △ = chuva de flechas (gasta foco)
  const w = bowBox(["soldado", "soldado"], 7);
  w.player.focus = 1.5;
  let peak = 0;
  const evs = run(w, 3.2, (_, i) => {
    peak = Math.max(peak, w.player.y);
    return i === 0 ? press("jump") : i === 12 ? press("light") : i === 30 ? press("heavy") : emptyInput();
  });
  const air = ofType(evs, "arrowFire").filter((f) => f.kind === "quick");
  const rain = ofType(evs, "arrowHit").filter((h) => h.kind === "rain");
  const airT = ofType(evs, "land")[0]?.t ?? 9;
  log(`aéreo: ${air.length} tiro, altura máx ${peak.toFixed(2)} m, ${airT.toFixed(2)} s no ar (pulo normal 0,6 s); chuva: ${rain.length} acertos`);
  assert.ok(air.length === 1, "tiro aéreo");
  assert.ok(airT > 0.85, "os disparos seguram no ar");
  assert.ok(ofType(evs, "rain").length === 1 && rain.length >= 4, "chuva cai sobre os alvos");
  assert.ok(w.player.focus < 1, "chuva gasta foco");
}

{
  // campanha com o arco: arqueiro que esquiva só 60% dos golpes ganha, mas é pressionado (leva dano)
  const bowBot = (seed) => {
    let r = seed * 9301 + 49297;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const will = new Map();
    return (w, n) => {
      const p = w.player, inp = emptyInput();
      if (p.weapon !== "bow") return { ...inp, swap: p.state !== "swap" };
      const foes = w.actors.filter((a) => a.team === "enemy" && a.alive && a.state !== "enter");
      if (!foes.length) return inp;
      for (const e of foes) {
        if (e.state !== "attack" || e.hitDone.has(-1)) continue;
        const k = e.id + ":" + Math.round((w.t - e.moveT) * 10);
        if (!will.has(k)) will.set(k, rnd() < 0.6);
        if (will.get(k) && e.move.hit - e.moveT < 0.2 && Math.hypot(e.x - p.x, e.z - p.z) < e.move.range + 1.6) {
          const ax = p.x - e.x, az = p.z - e.z, l = Math.hypot(ax, az) || 1;
          return { ...inp, dodge: true, mx: ax / l, mz: az / l };
        }
      }
      const near = foes.reduce((a, e) => (Math.hypot(e.x - p.x, e.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? e : a));
      const d = Math.hypot(near.x - p.x, near.z - p.z);
      w.lock = near.id;
      if (p.hp < p.maxHp * 0.45 && p.focus >= 1 && d > 4) return { ...inp, heal: true };
      if (foes.filter((e) => Math.hypot(e.x - near.x, e.z - near.z) < 2.5).length >= 2 && p.blastAmmo > 0 && d > 4 && n % 20 === 0) return { ...inp, blockPressed: true };
      if (p.state === "aim") return { ...inp, heavyHeld: p.st < 1.1 };
      if (d < 3 && n % 90 < 50) return { ...inp, mx: (p.x - near.x) / d, mz: (p.z - near.z) / d, sprint: true };
      if (n % 3 === 0) return d > 7 && n % 4 === 0 ? { ...inp, heavy: true, heavyHeld: true } : { ...inp, light: true };
      return inp;
    };
  };
  const res = [1, 2, 3].map((seed) => {
    const w = createWorld({ seed, difficulty: "normal" });
    const b = bowBot(seed);
    let n = 0;
    while (w.state === "play" && w.t < 400) step(w, DT, b(w, n++));
    return { win: w.state === "win", taken: w.stats.damageTaken, t: w.t };
  });
  log(`campanha com o arco (normal): ${res.map((r) => `${r.win ? "vitória" : "derrota"} ${r.t.toFixed(0)} s, ${r.taken} de dano`).join("; ")}`);
  assert.ok(res.filter((r) => r.win).length >= 2, "dá para vencer com o arco");
  assert.ok(res.every((r) => r.taken > 150), "os inimigos pressionam o arqueiro");
}

// ---------------------------------------------------------------- 18. flechas elementais: veneno, trovão, gelo
{
  // □ △ = veneno: dano aos poucos, acumula até 3 doses, mata sozinho
  const w = bowBox(["lanceiro"], 8);
  const e = w.actors.find((a) => a.team === "enemy");
  e.hp = e.maxHp = 60;
  const evs = run(w, 9, (_, i) => (i === 0 || i === 60 || i === 120 ? press("light") : i === 26 || i === 86 || i === 146 ? press("heavy") : emptyInput()));
  const ticks = ofType(evs, "poisonTick");
  const doses = Math.max(...ofType(evs, "poisoned").map((p) => p.stacks));
  log(`veneno: ${doses} doses, ${ticks.length} pulsos (${ticks.reduce((s, t) => s + t.dmg, 0)} de dano), morreu: ${!e.alive}`);
  assert.equal(doses, 3, "□△ três vezes = três doses");
  assert.ok(ticks.length >= 5 && !e.alive && ofType(evs, "poisonKill").length === 1, "o veneno mata aos poucos");
}
{
  // segurar ○ = trovão: o raio salta para os vizinhos, paralisa e passa pelo escudo
  const w = bowBox(["soldado", "soldado", "soldado"], 8, { guard: 1 });
  const foes = w.actors.filter((a) => a.team === "enemy");
  foes.forEach((e, i) => { e.x = (i - 1) * 2.2; e.z = 8; e.state = "guard"; e.guardT = 99; });
  w.lock = foes[1].id;
  w.player.focus = 1.5;
  const evs = run(w, 1.4, (_, i) => ({ ...emptyInput(), blockPressed: i === 0, block: i < 50 }));
  const th = ofType(evs, "thunder")[0];
  log(`trovão: raio em ${th?.chain.length} soldados (escudo erguido), estados ${foes.map((e) => e.state).join("/")}`);
  assert.ok(th && th.chain.length === 3, "o raio salta para os vizinhos");
  assert.ok(foes.every((e) => e.state === "shocked"), "todos paralisados, mesmo de escudo");
  assert.ok(w.player.focus < 1, "gasta foco");
  // sem segurar: continua a explosiva
  const w2 = bowBox(["soldado"], 8);
  w2.player.focus = 2;
  const e2 = run(w2, 1.4, (_, i) => ({ ...emptyInput(), blockPressed: i === 0, block: i < 4 }));
  assert.ok(ofType(e2, "blast").length === 1 && !ofType(e2, "thunder").length, "toque em ○ = explosiva");
}
{
  // □ ○ = gelo: congela todos no rumo da flecha e em volta de onde ela cai
  const w = bowBox(["soldado", "lanceiro", "soldado", "soldado"], 6);
  const foes = w.actors.filter((a) => a.team === "enemy");
  // três em fila (um deles meio de lado) e um longe, fora do caminho
  [[0, 5], [0.7, 8], [-0.5, 11], [6, 8]].forEach(([x, z], i) => { foes[i].x = x; foes[i].z = z; });
  w.lock = foes[0].id;
  w.player.focus = 1.2;
  const evs = run(w, 1.2, (_, i) => (i === 0 ? press("light") : i === 26 ? press("blockPressed") : emptyInput()));
  const frozen = foes.filter((e) => e.state === "frozen");
  log(`gelo: ${frozen.length} congelados (${frozen.map((e) => e.type).join(", ")}), dano ${ofType(evs, "arrowHit").filter((h) => h.kind === "ice").map((h) => h.dmg).join("/")}`);
  assert.ok(frozen.length === 3 && foes[3].state !== "frozen", "congela quem está no rumo, não o de fora");
  // congelado não ataca; o tempo acaba e ele volta
  frozen[0].cooldown = 0;
  run(w, 2.5);
  assert.ok(frozen.every((e) => e.state === "frozen"), "fica paralisado ~3 s");
  run(w, 1.5);
  assert.ok(frozen.every((e) => e.state !== "frozen"), "descongela");
  // golpe pesado num congelado estilhaça o gelo
  const w3 = sandbox(["soldado"], { dist: 2.0 });
  const e3 = w3.actors.find((a) => a.team === "enemy");
  e3.hp = 999;
  e3.state = "frozen"; e3.st = 0; e3.frozenT = 5;
  const sh = run(w3, 1.2, (_, i) => ({ ...emptyInput(), heavy: i === 0, heavyHeld: i < 3 }));
  assert.ok(ofType(sh, "shatter").length === 1 && e3.state !== "frozen", "forte estilhaça o gelo");
}

// ---------------------------------------------------------------- 19. Golpe do Clarão, abaixar, corte ascendente e estocada
/** põe o inimigo no meio de um golpe, a `left` s do impacto */
function forceSwing(e, left, idx = 0) {
  const atk = e.F.attacks[idx];
  e.state = "attack";
  e.st = 0;
  e.move = { ...atk, lungeT: [0, 0.001] };
  e.moveT = atk.hit - left;
  e.hitDone = new Set();
  e.chain = 0;
  e.red = !!atk.red;
  e.glint = true;
}
{
  // □ no instante do impacto: mata o primeiro e encadeia nos outros dois que estavam atacando
  const w = sandbox(["soldado", "soldado", "soldado"], { dist: 1.9 });
  const foes = w.actors.filter((a) => a.team === "enemy");
  forceSwing(foes[1], 0.1);
  forceSwing(foes[0], 0.4);
  forceSwing(foes[2], 0.5);
  const hp0 = w.player.hp;
  const evs = run(w, 1.6, (_, i) => (i === 0 ? press("light") : emptyInput()));
  const iss = ofType(evs, "issen");
  const hits = ofType(evs, "issenHit");
  log(`clarão: ${iss.length ? iss[0].n : 0} inimigos encadeados, mortos ${foes.filter((e) => !e.alive).length}, vida ${hp0}→${w.player.hp}`);
  assert.equal(iss.length, 1, "Golpe do Clarão sai");
  assert.equal(iss[0].by, foes[1].id, "o primeiro é quem estava para acertar");
  assert.ok(hits.length === 3 && foes.every((e) => !e.alive), "encadeia e mata os três soldados");
  assert.equal(w.player.hp, hp0, "nenhum golpe inimigo chega");
  assert.ok(!ofType(evs, "swing").some((x) => x.who === w.player.id), "não é um corte comum");
}
{
  // cedo demais: sai o corte comum
  const w = sandbox(["soldado"], { dist: 1.9 });
  const e = w.actors.find((a) => a.team === "enemy");
  e.hp = 999;
  forceSwing(e, 0.45);
  const evs = run(w, 0.3, (_, i) => (i === 0 ? press("light") : emptyInput()));
  assert.ok(!ofType(evs, "issen").length && ofType(evs, "swing").some((x) => x.move === "L1"), "cedo demais = corte comum");
  // o bruto não morre: perde a postura (pronto para a execução)
  const w2 = sandbox(["bruto"], { dist: 2.2 });
  const b = w2.actors.find((a) => a.team === "enemy");
  forceSwing(b, 0.08, b.F.attacks.findIndex((a) => !a.red));
  run(w2, 0.6, (_, i) => (i === 0 ? press("light") : emptyInput()));
  assert.ok(b.alive && b.state === "broken", "bruto: Clarão quebra a postura: " + b.state);
}
{
  // L1 sem direção: abaixa debaixo do golpe; logo depois □ = corte ascendente
  const w = sandbox(["soldado"], { dist: 1.9 });
  const e = w.actors.find((a) => a.team === "enemy");
  e.hp = 999;
  forceSwing(e, 0.12);
  const hp0 = w.player.hp;
  const evs = run(w, 0.9, (_, i) => (i === 0 ? press("dodge") : i === 20 ? press("light") : emptyInput()));
  assert.ok(ofType(evs, "duck").length === 1, "abaixa");
  assert.equal(w.player.hp, hp0, "o golpe passa por cima");
  assert.ok(ofType(evs, "perfectDodge").some((x) => x.duck), "abaixou na hora");
  assert.ok(ofType(evs, "hit").some((x) => x.move === "U"), "□ depois de abaixar = corte ascendente");
  // △ depois de abaixar = estocada que atravessa os dois em fila
  const w2 = sandbox(["soldado", "soldado"], { dist: 2.0 });
  const two = w2.actors.filter((a) => a.team === "enemy");
  two[0].x = 0; two[0].z = 1.9; two[1].x = 0.2; two[1].z = 3.1;
  for (const f of two) f.hp = 999;
  const ev2 = run(w2, 1.0, (_, i) => (i === 0 ? press("dodge") : i === 14 ? press("heavy") : emptyInput()));
  const th = ofType(ev2, "hit").filter((x) => x.move === "T");
  log(`abaixar: o golpe passa por cima; □ = corte ascendente (${ofType(evs, "hit").find((x) => x.move === "U").dmg}), △ = estocada em ${th.length} em fila (${th.map((x) => x.dmg).join("/")})`);
  assert.equal(th.length, 2, "a estocada atravessa os dois em fila");
  // rasteira (golpe baixo) pega quem está abaixado
  const w3 = sandbox(["bruto"], { dist: 2.2 });
  const b = w3.actors.find((a) => a.team === "enemy");
  const low = b.F.attacks.findIndex((a) => a.low);
  forceSwing(b, 0.1, low);
  const h0 = w3.player.hp;
  run(w3, 0.4, (_, i) => (i === 0 ? press("dodge") : emptyInput()));
  assert.ok(w3.player.hp < h0, "abaixado não escapa da rasteira");
}

// ---------------------------------------------------------------- 20. chefe: Espadachim da Névoa
{
  const DT2 = DT;
  /** confronto pronto: chefe já em posição, a `dist` m na frente do jogador */
  function arena(dist = 3.2, opts = {}) {
    const w = createWorld({ seed: opts.seed ?? 11, difficulty: "normal", waves: NEVOA_WAVES });
    w.waveT = 0;
    step(w, DT2);
    const b = w.actors.find((a) => a.type === "nevoa");
    const p = w.player;
    p.x = 0; p.z = 0; p.yaw = 0;
    b.x = 0; b.z = dist; b.yaw = Math.PI;
    b.state = "circle"; b.st = 0;
    step(w, DT2);
    b.nv.thinkT = 99;
    for (const k in b.nv.cd) b.nv.cd[k] = 99;
    return { w, b, p };
  }
  const hurtBy = (evs) => evs.filter((x) => x.type === "hurt");

  // início do confronto: entra, fica parado com o cutelo cravado, a barra de chefe aparece
  {
    const w = createWorld({ seed: 2, waves: NEVOA_WAVES });
    const evs = run(w, 6);
    const b = w.actors.find((a) => a.type === "nevoa");
    assert.ok(ofType(evs, "wave").some((x) => x.boss), "onda do chefe anunciada");
    assert.equal(ofType(evs, "nvIntro").length, 1, "entrada com pose parada");
    assert.ok(b.F.boss && b.maxHp === NEVOA.hp, "vida da configuração central");
  }

  // 1. combo: 4 golpes, cada um acerta uma vez só; o golpe pesado derruba
  {
    const { w, b, p } = arena(3.0);
    p.hp = p.maxHp = 9999;
    forceNevoa(w, b, "combo");
    const first = b.move.clip;
    const evs = run(w, 4.2);
    const swings = [first, ...ofType(evs, "enemySwing").map((x) => x.clip)];
    const hurts = hurtBy(evs);
    log(`névoa: combo ${swings.join(" → ")}; ${hurts.length} acertos (${hurts.map((x) => x.dmg).join("/")})`);
    assert.deepEqual(swings, ["nvRise", "nvSweepR", "nvSweepL", "nvCrash"], "sequência do combo");
    assert.equal(hurts.length, 4, "cada golpe acerta uma vez");
    assert.ok(hurts[3].heavy, "o golpe pesado final derruba");
  }

  // acompanhamento limitado: depois da preparação ele não gira atrás de quem sai de lado
  {
    const { w, b, p } = arena(3.0);
    forceNevoa(w, b, "combo");
    run(w, NEVOA.combo[0].track + 0.02);
    const yaw0 = b.yaw;
    p.x = 3; // pula de lado
    run(w, 0.15);
    const turned = Math.abs(yaw0 - b.yaw);
    assert.ok(turned < 0.05, "não persegue o alvo depois de comprometido: " + turned.toFixed(3));
    log(`névoa: giro depois de comprometido ${(turned * 57.3).toFixed(1)}°`);
  }

  // esquiva na hora: sem dano e esquiva perfeita; abaixar não serve contra a rasteira giratória
  {
    const { w, b, p } = arena(3.0);
    forceNevoa(w, b, "combo");
    const hp0 = p.hp;
    const hit = NEVOA.combo[0].wind;
    const evs = run(w, 0.7, (w2, i) => (Math.abs(i * DT2 - (hit - 0.06)) < DT2 / 2 ? press("dodge", { mx: 1 }) : emptyInput()));
    assert.equal(p.hp, hp0, "esquivou do corte ascendente");
    assert.ok(ofType(evs, "perfectDodge").length === 1, "esquiva perfeita");
  }

  // 2. avanço + corte amplo contra o arqueiro distante; para em colunas (colisão)
  {
    const { w, b, p } = arena(11);
    p.weapon = "bow";
    forceNevoa(w, b, "dash");
    const evs = run(w, 2.0);
    const cut = ofType(evs, "enemySwing").find((x) => x.clip === "nvDashCut");
    assert.ok(cut && ofType(evs, "nvDash").length === 1, "avança e corta");
    assert.ok(hurtBy(evs).length === 1, "o corte amplo acerta uma vez");
    log(`névoa: avanço de 11 m e corte (${hurtBy(evs)[0].dmg})`);
    // coluna no caminho: ele para nela, nunca dentro
    const o = w.map.obstacles.find((x) => x.kind === "pillar");
    const q = arena(2);
    const ang = Math.atan2(o.x, o.z);
    q.p.x = o.x + Math.sin(ang) * 4; q.p.z = o.z + Math.cos(ang) * 4;
    q.b.x = o.x - Math.sin(ang) * 4; q.b.z = o.z - Math.cos(ang) * 4;
    q.b.yaw = ang;
    forceNevoa(q.w, q.b, "dash");
    let inside = 0;
    run(q.w, 1.6, (w2) => {
      for (const ob of w2.map.obstacles) if (ob.h === undefined && Math.hypot(q.b.x - ob.x, q.b.z - ob.z) < ob.r + q.b.radius - 0.02) inside++;
      return emptyInput();
    });
    assert.equal(inside, 0, "o avanço respeita as colunas");
  }

  // 3. névoa: baixa a visão, ele some (sem mira travada), contorna com passos e avisa antes do ataque
  {
    const { w, b, p } = arena(4);
    w.lock = b.id;
    forceNevoa(w, b, "mist");
    const evs = run(w, 6);
    const wind = ofType(evs, "nvWindup")[0];
    const swing = ofType(evs, "enemySwing").find((x) => x.t >= (wind?.t ?? 0));
    assert.ok(ofType(evs, "nvMist").length === 1 && w.mist.k > 0.9, "névoa densa");
    assert.ok(ofType(evs, "nvStep").length >= 2, "passos audíveis enquanto contorna");
    assert.ok(wind && wind.t >= 0.6, "preparação anunciada: " + (wind && wind.t));
    const hitEv = hurtBy(evs)[0] ?? ofType(evs, "enemyWhiff")[0];
    assert.ok(hitEv && hitEv.t - wind.t >= 0.6, "tempo para reagir entre o aviso e o golpe");
    // ataque pelo lado: ângulo entre a frente do jogador e o chefe no momento do aviso
    log(`névoa: ${ofType(evs, "nvStep").length} passos, aviso ${(hitEv.t - wind.t).toFixed(2)} s antes do golpe; visão ${w.mist.k.toFixed(2)}`);
    void swing;
    // longe na névoa: escondido e sem mira
    b.x = p.x + 8; b.z = p.z; b.state = "circle";
    run(w, 0.05);
    assert.ok(b.hidden && w.lock !== b.id, "escondido longe na névoa (sem mira travada)");
    const evEnd = run(w, NEVOA.mist.dur);
    assert.ok(ofType(evEnd, "nvMistEnd").length === 1 && w.mist.k === 0, "a névoa acaba");
  }

  // 4. clone de água: ataca de forma simples e estoura com um golpe (sem almas, sem contar abate)
  {
    const { w, b, p } = arena(4);
    p.hp = p.maxHp = 9999;
    forceNevoa(w, b, "clone");
    let evs = run(w, 1.0);
    const c = w.actors.find((a) => a.type === "nevoaClone");
    assert.ok(c && c.alive && ofType(evs, "nvClone").length === 1, "clone criado");
    b.x = 12; b.z = 12; // tira o chefe do caminho
    evs = run(w, 4);
    assert.ok(hurtBy(evs).some((x) => x.by === c.id), "o clone ataca");
    const kills = w.stats.kills, souls = w.souls.length;
    c.x = p.x; c.z = p.z + 1.6; c.state = "circle"; c.cooldown = 9;
    p.yaw = 0; p.state = "idle";
    evs = run(w, 0.5, (_, i) => (i === 0 ? press("light") : emptyInput()));
    assert.ok(!c.alive && ofType(evs, "cloneBurst").length === 1, "estoura ao ser atingido");
    assert.equal(w.stats.kills, kills, "não conta como abate");
    assert.equal(w.souls.length, souls, "não solta almas");
  }

  // 5. água à distância: trajetória marcada antes de sair, acerta uma vez, pula-se a onda, para na coluna
  {
    const { w, b, p } = arena(9);
    forceNevoa(w, b, "water");
    const evs = run(w, 2.6);
    const aim = ofType(evs, "nvWaterAim")[0], fire = ofType(evs, "nvWater")[0];
    assert.ok(aim && fire && fire.t - aim.t >= 0.5, "caminho mostrado antes de a água sair");
    assert.equal(hurtBy(evs).length, 1, "o dragão acerta uma vez");
    // onda baixa: pulando no instante certo passa por cima
    const q = arena(9);
    q.b.nv.phase = 2;
    q.w.rand = () => 0.1; // força a onda
    forceNevoa(q.w, q.b, "water");
    const hp0 = q.p.hp;
    let jumped = false;
    const ev2 = run(q.w, 3, (w2) => {
      const s = w2.waters[0];
      if (s && !jumped) {
        const along = (q.p.x - s.x) * Math.sin(s.yaw) + (q.p.z - s.z) * Math.cos(s.yaw);
        if (along < 2.0) { jumped = true; return press("jump"); }
      }
      return emptyInput();
    });
    assert.ok(ofType(ev2, "nvWater")[0]?.kind === "wave", "onda");
    assert.equal(q.p.hp, hp0, "pulou por cima da onda");
    // dragão contra uma coluna: para nela
    const o = w.map.obstacles.find((x) => x.kind === "pillar");
    const r = arena(2);
    const ang = Math.atan2(o.x, o.z);
    r.p.x = o.x + Math.sin(ang) * 3; r.p.z = o.z + Math.cos(ang) * 3;
    r.b.x = o.x - Math.sin(ang) * 5; r.b.z = o.z - Math.cos(ang) * 5;
    r.b.yaw = ang;
    const h1 = r.p.hp;
    forceNevoa(r.w, r.b, "water");
    const ev3 = run(r.w, 3);
    assert.equal(r.p.hp, h1, "a coluna bloqueia o dragão");
    assert.ok(ofType(ev3, "nvWaterEnd").length === 1, "a água se desfaz na coluna");
    log(`névoa: água — aviso ${(fire.t - aim.t).toFixed(2)} s, dragão acerta 1×, onda pulada, coluna bloqueia`);
  }

  // segunda fase: abaixo de 50% ruge, traz a névoa e o clone; golpes mais rápidos
  {
    const { w, b } = arena(4);
    b.hp = Math.floor(b.maxHp * 0.49);
    b.nv.thinkT = 0;
    const evs = run(w, 4);
    assert.equal(ofType(evs, "nvPhase2").length, 1, "entra na fase 2 uma vez");
    assert.ok(ofType(evs, "nvMist").length === 1 && ofType(evs, "nvClone").length >= 1, "névoa e clone juntos");
    assert.equal(b.nv.phase, 2);
    log(`névoa: fase 2 aos 49% — névoa + ${ofType(evs, "nvClone").length} clone(s)`);
  }

  // derrota: Fim do Duelo tira 15% (não mata de uma vez); morte = recompensa única, clones estouram
  {
    const { w, b, p } = arena(2.4);
    b.state = "broken"; b.st = 0;
    p.yaw = 0;
    const hp0 = b.hp;
    run(w, 1.4, (_, i) => (i === 0 ? press("light") : emptyInput()));
    assert.ok(b.alive && hp0 - b.hp === Math.round(b.maxHp * NEVOA.finisherDmg), "o Fim do Duelo tira 15%: " + (hp0 - b.hp));
    forceNevoa(w, b, "clone");
    run(w, 1);
    p.hp = 50;
    b.hp = 5;
    b.state = "circle";
    b.x = 0; b.z = 2.2; p.x = 0; p.z = 0; p.yaw = 0;
    const evs = run(w, 6, (_, i) => (i % 12 === 0 ? press("light") : emptyInput()));
    assert.ok(!b.alive, "derrotado com a espada comum");
    assert.equal(ofType(evs, "bossReward").length, 1, "recompensa entregue uma vez");
    assert.ok(p.hp >= p.maxHp - 1, "vida restaurada");
    assert.ok(w.actors.filter((a) => a.F?.clone).every((c) => !c.alive), "clones estouram com ele");
    assert.equal(w.state, "win", "confronto vencido");
    // reinício do confronto: mundo novo, tudo zerado
    const w2 = createWorld({ seed: 4, waves: NEVOA_WAVES });
    assert.ok(w2.mist.dur === 0 && !w2.waters.length && !Object.keys(w2.rewarded).length, "reinício limpo");
    const ev2 = run(w2, 5);
    assert.ok(ofType(ev2, "nvIntro").length === 1 && w2.actors.find((a) => a.type === "nevoa").hp === NEVOA.hp, "o confronto recomeça do zero");
  }

  // vencível com espada (robô) e com arco
  {
    const res = [];
    for (const seed of [1, 2, 3]) {
      const w = createWorld({ seed, difficulty: "normal", waves: NEVOA_WAVES });
      run(w, 300, (w2) => bot(w2));
      res.push(`${w.state} ${w.t.toFixed(0)} s (${w.stats.damageTaken} de dano)`);
    }
    log(`névoa × robô da espada: ${res.join("; ")}`);
    assert.ok(res.filter((r) => r.startsWith("win")).length >= 2, "o robô da espada vence o chefe");
  }
}

// ---------------------------------------------------------------- 21. chefe: Guardião das Dunas
{
  function dunes(dist = 4, opts = {}) {
    const w = createWorld({ seed: opts.seed ?? 12, difficulty: "normal", waves: DUNAS_WAVES });
    w.waveT = 0;
    step(w, DT);
    const b = w.actors.find((a) => a.type === "dunas");
    const p = w.player;
    p.x = 0; p.z = 0; p.yaw = 0;
    b.x = 0; b.z = dist; b.yaw = Math.PI;
    b.state = "circle"; b.st = 0;
    step(w, DT);
    b.du.thinkT = 99;
    for (const k in b.du.cd) b.du.cd[k] = 99;
    return { w, b, p };
  }
  const arrowAt = (w, x, z, vx, vz, y = 1.3) => w.arrows.push({ id: w.nextArrow++, kind: "quick", x, y, z, vx, vy: 0, vz, t: 0, dmg: 20, post: 10, pierce: false, blast: false, power: 0, hits: new Set(), alive: true });
  const bossHits = (evs, b) => evs.filter((x) => (x.type === "hit" || x.type === "arrowHit") && x.who === b.id && x.dmg > 0);

  // início: entra calmo, uma pose de entrada, vida da configuração central
  {
    const w = createWorld({ seed: 2, waves: DUNAS_WAVES });
    const evs = run(w, 7);
    const b = w.actors.find((a) => a.type === "dunas");
    assert.equal(ofType(evs, "duIntro").length, 1, "entrada do guardião");
    assert.ok(b.F.boss && b.maxHp === DUNAS.hp, "vida da configuração central");
  }

  // 1. escudo: barra golpe e flecha pela frente; não cobre as costas; cai de cima para baixo e o deixa exposto
  {
    const { w, b, p } = dunes(1.9);
    const hp0 = b.hp;
    forceDunas(w, b, "shield");
    let evs = run(w, 0.3);
    arrowAt(w, 0, 0.6, 0, 40);
    evs = evs.concat(run(w, 0.5, (_, i) => (i === 0 ? press("light") : emptyInput())));
    const blocks = ofType(evs, "duShieldHit");
    assert.ok(blocks.some((x) => x.arrow) && blocks.some((x) => !x.arrow), "a parede intercepta a espada e a flecha: " + blocks.length);
    assert.equal(b.hp, hp0, "nada passa pela parede");
    // pelas costas a parede não cobre (com a defesa automática esgotada, para ver só a parede)
    b.du.guard.v = 0; b.du.guard.t = 9;
    p.x = 0; p.z = b.z + 1.6; p.yaw = Math.PI; p.state = "idle"; p.st = 0;
    const back = run(w, 0.35, (_, i) => (i === 0 ? press("light") : emptyInput()));
    assert.ok(bossHits(back, b).length >= 1, "o setor é só o da frente");
    const rest = run(w, 1.2);
    const fall = ofType(rest, "duShieldFall")[0], end = ofType(rest, "duShieldEnd")[0];
    assert.ok(fall && end && end.t > fall.t, "desmorona e some");
    assert.equal(b.state, "recover", "depois do escudo, a recuperação");
    p.x = 0; p.z = b.z - 1.6; p.yaw = 0; p.state = "idle"; p.st = 0;
    const open = run(w, 0.35, (_, i) => (i === 0 ? press("light") : emptyInput()));
    assert.ok(bossHits(open, b).length >= 1, "exposto depois que a parede cai");
    log(`dunas: escudo barrou ${blocks.length} (espada e flecha); costas e abertura acertam`);
  }

  // defesa automática: a areia barra espada e flecha de qualquer lado, gasta areia, esgota e abre
  {
    const { w, b, p } = dunes(1.9);
    p.hp = p.maxHp = 9999;
    const hp0 = b.hp;
    let evs = run(w, 0.5, (_, i) => (i === 0 ? press("light") : emptyInput()));
    arrowAt(w, b.x, b.z + 4, 0, -40); // pelas costas
    evs = evs.concat(run(w, 0.3));
    const g = ofType(evs, "duAutoGuard");
    assert.ok(g.length >= 2 && g.some((x) => x.kind === "arrow"), "a areia sobe sozinha contra golpe e flecha: " + g.length);
    assert.equal(b.hp, hp0, "nada passa enquanto há areia");
    // martelando: a areia esgota, ele cambaleia e fica aberto
    const evs2 = run(w, 6, (w2, i) => {
      if (w2.player.state === "idle" || w2.player.state === "move") { w2.player.x = b.x; w2.player.z = b.z - 1.6; w2.player.yaw = 0; }
      return i % 14 === 0 ? press("light") : emptyInput();
    });
    const br = ofType(evs2, "duGuardBreak")[0];
    assert.ok(br, "a defesa esgota com golpes seguidos");
    assert.ok(bossHits(evs2, b).some((x) => x.t > br.t), "aberto depois que a areia cai");
    const evs3 = run(w, DUNAS.guard.breakT + 0.5);
    assert.ok(ofType(evs2.concat(evs3), "duGuardReform").length >= 1, "a areia volta depois");
    log(`dunas: defesa automática barrou ${g.length + ofType(evs2, "duAutoGuard").length}, esgotou aos ${br.t.toFixed(1)} s e abriu`);
  }
  {
    // na recuperação depois de um ataque a areia não protege
    const { w, b, p } = dunes(1.9);
    b.state = "recover"; b.st = 0; b.recoverT = 2;
    const evs = run(w, 0.4, (_, i) => (i === 0 ? press("light") : emptyInput()));
    assert.ok(!ofType(evs, "duAutoGuard").length && bossHits(evs, b).length >= 1, "recuperação = abertura");
  }

  // ataque normal: pequena onda de areia até o oponente; parado leva, saindo de lado no fim escapa
  {
    const { w, b, p } = dunes(8);
    p.hp = p.maxHp = 9999;
    forceDunas(w, b, "surge");
    const evs = run(w, 2.5, () => ((b.du.thinkT = 99), emptyInput()));
    const go = ofType(evs, "duSurge")[0];
    assert.ok(go && Math.abs(go.t - DUNAS.surge.wind) < 0.1, "preparação curta");
    assert.equal(ofType(evs, "hurt").length, 1, "parado: a onda passa por cima e acerta uma vez");
    const d2 = dunes(8, { seed: 9 });
    d2.p.hp = d2.p.maxHp = 9999;
    forceDunas(d2.w, d2.b, "surge");
    let side = false;
    const ev2 = run(d2.w, 2.5, (w2) => {
      d2.b.du.thinkT = 99;
      const s = w2.sand.waves[0];
      if (s && Math.hypot(s.x - w2.player.x, s.z - w2.player.z) < 5.0) side = true; // 4,4 → 5,0 m: arranque mais pesado (accel 34 → 26, sensacao-combate.md #16)
      return { ...emptyInput(), mx: side ? 1 : 0, mz: 0 };
    });
    assert.equal(ofType(ev2, "hurt").length, 0, "saindo de lado quando ela chega perto, escapa");
    // ou rolando através dela na hora certa
    const d3 = dunes(8, { seed: 10 });
    d3.p.hp = d3.p.maxHp = 9999;
    forceDunas(d3.w, d3.b, "surge");
    let rolled = false;
    const ev3 = run(d3.w, 2.5, (w2) => {
      d3.b.du.thinkT = 99;
      const s = w2.sand.waves[0];
      if (!rolled && s && Math.hypot(s.x - w2.player.x, s.z - w2.player.z) < 1.4) {
        rolled = true;
        return { ...press("dodge"), mx: 0, mz: 1 };
      }
      return emptyInput();
    });
    assert.equal(ofType(ev3, "hurt").length, 0, "a esquiva atravessa a onda");
    log(`dunas: onda normal sai aos ${go.t.toFixed(2)} s; parado leva, de lado escapa`);
  }
  // de perto ele luta no básico (onda + areia protetora); as técnicas ficam para a distância
  {
    const mix = (D) => {
      const { w, b, p } = dunes(D, { seed: 21 });
      p.hp = p.maxHp = 99999;
      b.du.thinkT = 0.5;
      for (const k in b.du.cd) b.du.cd[k] = 0;
      const evs = run(w, 30, (w2) => {
        p.x = b.x; p.z = b.z - D; p.vx = p.vz = 0;
        if (w2.capture) w2.capture.t = 99;
        return emptyInput();
      });
      const tech = ["duBlastWind", "duCoffinWind", "duTsunamiWind", "duCloneForm", "duShieldForm"].reduce((n, t) => n + ofType(evs, t).length, 0);
      return { surge: ofType(evs, "duSurge").length, tech };
    };
    const near = mix(2.5), far = mix(10);
    assert.ok(near.surge >= 8 && near.tech <= 2, `perto: básico (${near.surge} ondas, ${near.tech} técnicas)`);
    assert.ok(far.tech >= 4 && far.tech > near.tech * 2, `longe: técnicas (${far.surge} ondas, ${far.tech} técnicas)`);
    log(`dunas: 30 s perto = ${near.surge} ondas e ${near.tech} técnicas; longe = ${far.surge} ondas e ${far.tech} técnicas`);
  }


  // 2. rajada: 6 esferas, 3 pares (0,25 s), cada par mira onde o jogador está; reta fixa; um acerto por esfera
  {
    const { w, b, p } = dunes(8);
    p.hp = p.maxHp = 9999;
    forceDunas(w, b, "blast");
    let vel = null, velLater = null;
    const evs = run(w, 3, (w2) => {
      const s = w2.sand.shots[0];
      if (s && !vel) vel = [s.vx, s.vz, s.id];
      if (s && vel && s.id === vel[2] && w2.t > 1.1) velLater = [s.vx, s.vz];
      return emptyInput();
    });
    const fires = ofType(evs, "duBlastFire");
    const times = [...new Set(fires.map((x) => x.t.toFixed(3)))].map(Number);
    assert.equal(fires.length, 6, "seis projéteis");
    assert.equal(times.length, 3, "disparados em três pares");
    assert.ok(Math.abs(times[0] - (DUNAS.blast.wind + 2 * DT)) < 0.06, "preparação de 0,9 s: " + times[0]);
    assert.ok(Math.abs(times[1] - times[0] - DUNAS.blast.gap) < 0.04, "intervalo entre pares");
    assert.ok(velLater && vel[0] === velLater[0] && vel[1] === velLater[1], "a trajetória não muda depois do disparo");
    const hurts = ofType(evs, "hurt");
    assert.ok(hurts.length >= 1 && hurts.length <= 6, "acerta parado, no máximo uma vez por esfera: " + hurts.length);
    // correndo de lado depois de cada par, escapa de quase tudo
    const d2 = dunes(8, { seed: 5 });
    d2.p.hp = d2.p.maxHp = 9999;
    forceDunas(d2.w, d2.b, "blast");
    // troca de lado a cada 0,5 s (era 0,33 s: com accel 26/decel 22 a virada leva mais; sensacao-combate.md #16)
    const evs2 = run(d2.w, 3, (w2, i) => ({ ...emptyInput(), mx: Math.floor(i / 30) % 2 ? 1 : -1, mz: 0 }));
    const h2 = ofType(evs2, "hurt").length;
    assert.ok(h2 < hurts.length, `esquivável: ${h2} acertos correndo × ${hurts.length} parado`);
    log(`dunas: rajada em pares a ${times.map((t) => t.toFixed(2)).join("/")} s; ${hurts.length} acertos parado, ${h2} correndo`);
  }

  // 3. caixão: sair de lado antes de fechar escapa; capturado → funeral com dano definido, sem matar; controles voltam
  {
    const { w, b, p } = dunes(6);
    forceDunas(w, b, "coffin");
    const evs = run(w, 3, (w2) => ({ ...emptyInput(), mx: w2.t > 1.05 ? 1 : 0, mz: 0 }));
    assert.ok(ofType(evs, "duHandsMiss").length === 1 && !ofType(evs, "duCapture").length, "escapou antes das mãos fecharem");
    assert.notEqual(p.state, "captured");
    assert.equal(b.state, "recover", "fechou no vazio: recuperação");
  }
  {
    const { w, b, p } = dunes(6);
    p.hp = 10;
    forceDunas(w, b, "coffin");
    const evs = run(w, 2.4);
    assert.equal(ofType(evs, "duCapture").length, 1, "parado, é capturado");
    assert.equal(p.state, "captured");
    const x0 = p.x, z0 = p.z;
    const evs2 = run(w, 2.0, (_, i) => ({ ...emptyInput(), mx: 1, mz: 0, light: i % 10 === 0, dodge: i % 15 === 0 }));
    const fun = ofType(evs2, "duFuneral")[0];
    assert.ok(fun, "funeral depois da captura");
    assert.ok(Math.abs(p.x - x0) < 0.05 && Math.abs(p.z - z0) < 0.05, "preso não anda");
    assert.ok(p.alive && p.hp >= 1, "dano definido, sem morte automática: " + p.hp);
    const capT = evs.find((x) => x.type === "duCapture").t;
    assert.ok(!evs2.some((x) => x.type === "hurt" && x.t < fun.t) && !ofType(evs2, "duBlastFire").length, "nada mais ataca durante a captura");
    assert.ok(ofType(evs2, "duRelease").length === 1 && p.state !== "captured", "racha e solta");
    const after = run(w, 2.5, () => ({ ...emptyInput(), mx: 1, mz: 0 }));
    void after;
    assert.ok(p.x > x0 + 1, "controles de volta");
    log(`dunas: casulo aos ${capT.toFixed(2)} s, funeral ${fun.dmg} de dano (vida ${p.hp}), solto e andando`);
  }
  {
    // interrompido no meio: o casulo solta na hora
    const { w, b, p } = dunes(6);
    forceDunas(w, b, "coffin");
    run(w, 2.4);
    assert.equal(p.state, "captured");
    b.state = "stagger"; b.st = 0;
    run(w, 0.1);
    assert.ok(!w.capture && p.state !== "captured", "chefe interrompido: jogador solto");
  }

  // 4. tsunami: 1,8 s de preparação; a direção trava antes; parado leva; correndo de lado escapa
  {
    const { w, b, p } = dunes(9);
    p.hp = p.maxHp = 9999;
    forceDunas(w, b, "tsunami");
    let yawHalf = null;
    const evs = run(w, 4.5, (w2) => {
      if (yawHalf === null && w2.t > DUNAS.tsunami.wind * 0.5 + 0.05) yawHalf = b.yaw;
      // depois da metade o jogador se mexe um pouco, mas a onda não o segue
      return { ...emptyInput(), mx: w2.t > 1.0 && w2.t < 1.4 ? 1 : 0, mz: 0 };
    });
    const go = ofType(evs, "duTsunami")[0];
    assert.ok(go && Math.abs(go.t - DUNAS.tsunami.wind) < 0.1, "preparação de 1,8 s");
    assert.ok(Math.abs(go.yaw - yawHalf) < 1e-9, "direção definida antes de avançar");
    assert.equal(ofType(evs, "hurt").length, 1, "parado na faixa: um acerto");
  }
  {
    const { w, p } = dunes(9, { seed: 7 });
    p.hp = p.maxHp = 9999;
    forceDunas(w, w.actors.find((a) => a.type === "dunas"), "tsunami");
    const evs = run(w, 4.5, (w2) => ({ ...emptyInput(), mx: w2.t > 1.0 ? 1 : 0, mz: 0 }));
    assert.equal(ofType(evs, "hurt").length, 0, "saída lateral alcançável");
    log(`dunas: tsunami sai aos ${DUNAS.tsunami.wind} s; parado leva, de lado escapa`);
  }

  // 5. clone: um por vez; ataca com preparação; flecha ou espada desfaz; sem alma
  {
    const { w, b, p } = dunes(6);
    p.hp = p.maxHp = 9999;
    b.du.thinkT = 0;
    let most = 0;
    const evs = run(w, 16, (w2) => {
      b.du.cd.clone = 0; b.du.cd.any = 0;
      most = Math.max(most, w2.actors.filter((a) => a.alive && a.type === "dunasClone").length);
      return emptyInput();
    });
    assert.equal(most, 1, "um clone por vez");
    const sw = ofType(evs, "enemySwing").filter((x) => x.clip === "duCloneStrike");
    assert.ok(sw.length >= 1, "o clone ataca");
    const cl = w.actors.filter((a) => a.type === "dunasClone");
    assert.ok(evs.some((x) => x.type === "hurt" && cl.some((c) => c.id === x.by)), "o golpe do clone acerta");
  }
  {
    const { w, b, p } = dunes(6);
    forceDunas(w, b, "clone");
    run(w, DUNAS.clone.form + 0.1);
    const c = w.actors.find((a) => a.type === "dunasClone" && a.alive);
    assert.ok(c && c.state !== "form", "formado em ~1 s");
    const kills = w.stats.kills;
    arrowAt(w, c.x, c.z - 3, 0, 40);
    const evs = run(w, 0.3);
    const burst = ofType(evs, "cloneBurst")[0];
    assert.ok(burst && burst.kind === "sand" && !c.alive, "a flecha desfaz o clone de areia");
    assert.equal(w.stats.kills, kills, "clone não conta como morte");
    forceDunas(w, b, "clone");
    run(w, DUNAS.clone.form + 0.1);
    const c2 = w.actors.find((a) => a.type === "dunasClone" && a.alive);
    p.x = c2.x; p.z = c2.z - 1.6; p.yaw = 0; p.state = "idle"; p.st = 0;
    const evs2 = run(w, 0.5, (_, i) => (i === 0 ? press("light") : emptyInput()));
    assert.ok(ofType(evs2, "cloneBurst").length === 1 && !c2.alive, "a espada também desfaz");
  }

  // morte: desliga projéteis, clones, mãos e casulo; recompensa uma vez; reinício limpo
  {
    const { w, b, p } = dunes(7);
    p.hp = p.maxHp = 9999;
    forceDunas(w, b, "clone");
    run(w, 1.2);
    forceDunas(w, b, "blast");
    run(w, 1.2);
    assert.ok(w.sand.shots.length > 0, "projéteis no ar");
    b.state = "recover"; b.st = 0; b.recoverT = 9;
    b.hp = 1;
    p.x = b.x; p.z = b.z - 1.5; p.yaw = 0; p.state = "idle"; p.st = 0; p.iframes = 9;
    const evs = run(w, 3, (_, i) => (i % 12 === 0 ? press("light") : emptyInput()));
    assert.ok(!b.alive, "derrotado");
    assert.ok(!w.sand.shots.length && !w.sand.waves.length && !w.sand.hands && !w.capture, "nada de areia ativa depois da morte");
    assert.ok(w.actors.filter((a) => a.type === "dunasClone").every((c) => !c.alive), "clones desfeitos");
    assert.equal(ofType(evs, "bossReward").length, 1, "recompensa uma vez");
    assert.equal(w.state, "win");
    const w2 = createWorld({ seed: 4, waves: DUNAS_WAVES });
    assert.ok(!w2.sand.shots.length && !w2.capture && !w2.sand.hands, "reinício limpo");
    const ev2 = run(w2, 7);
    assert.equal(ofType(ev2, "duIntro").length, 1, "o confronto recomeça do zero");
  }

  // vencível com espada (robô)
  {
    const res = [];
    for (const seed of [1, 2, 3]) {
      const w = createWorld({ seed, difficulty: "normal", waves: DUNAS_WAVES });
      run(w, 300, (w2) => bot(w2));
      res.push(`${w.state} ${w.t.toFixed(0)} s (${w.stats.damageTaken} de dano)`);
    }
    log(`dunas × robô da espada: ${res.join("; ")}`);
    assert.ok(res.filter((r) => r.startsWith("win")).length >= 2, "o robô da espada vence o guardião");
  }
}

// ---------------------------------------------------------------- 22. golpes com pulo do herói
{
  const M = TUNING.moves;
  const onlyFoe = (dist) => {
    const w = sandbox(["soldado"], { dist });
    const e = w.actors.find((a) => a.team === "enemy");
    e.F = { ...e.F, guard: 0, evade: 0 };
    e.hp = e.maxHp = 999;
    return { w, e, p: w.player };
  };
  // Salto Fendente: correndo + △ salta até o alvo e o corte cai no pouso
  {
    const { w, e, p } = onlyFoe(7.5);
    let top = 0, i = 0;
    const evs = run(w, 1.4, () => {
      top = Math.max(top, p.y);
      i++;
      return i < 22 ? { ...emptyInput(), mz: 1, sprint: true, heavy: i === 21 } : emptyInput();
    });
    const land = evs.find((x) => x.type === "leapLand" && x.move === "JF");
    const hit = evs.find((x) => x.type === "hit" && x.move === "JF");
    assert.ok(land && hit && Math.abs(hit.t - land.t) < 0.02, "Salto Fendente: o impacto é no pouso");
    assert.ok(top > 0.8 && top < 1.1, "Salto Fendente: altura do salto " + top.toFixed(2));
    assert.equal(hit.dmg, M.JF.dmg);
    log(`Salto Fendente: sobe ${top.toFixed(2)} m, pousa e corta ${(land.t - evs.find((x) => x.type === "leap").t).toFixed(2)} s depois do impulso, ${hit.dmg} de dano`);
  }
  // com o alvo travado a meia distância também sai (△ empurrando para ele); parado e perto é o forte normal
  {
    const { w, e, p } = onlyFoe(5);
    w.lock = e.id;
    const evs = run(w, 0.4, (_, i) => ({ ...emptyInput(), mz: 1, heavy: i === 2 }));
    assert.ok(evs.some((x) => x.type === "swing" && x.move === "JF"), "travado a 5 m: △ = Salto Fendente");
    const { w: w2 } = onlyFoe(2);
    const ev2 = run(w2, 0.3, (_, i) => (i === 1 ? press("heavy", { heavyHeld: true }) : { ...emptyInput(), heavyHeld: true }));
    assert.ok(!ev2.some((x) => x.move === "JF"), "parado e perto: △ continua sendo o forte");
  }
  // corte, ✕ = Salto Ascendente (sobe cortando e fica no ar), △ no ar = Giro Aéreo (2 acertos)
  {
    const { w, e, p } = onlyFoe(1.8);
    let top = 0;
    const evs = run(w, 2.2, (_, i) => {
      top = Math.max(top, p.y);
      return i === 0 ? press("light") : i === 17 ? press("jump") : i === 44 ? press("heavy") : emptyInput();
    });
    const seq = evs.filter((x) => x.type === "hit").map((x) => x.move).join(",");
    assert.equal(seq, "L1,JA,JG,JG", "corte → Salto Ascendente → Giro Aéreo (2 acertos): " + seq);
    assert.ok(top > 1.2, "o Salto Ascendente leva ao alto");
    assert.ok(p.state === "idle" && p.y === 0, `termina no chão (${p.state} ${p.y})`);
    log(`Salto Ascendente + Giro Aéreo: ${seq.replace(/,/g, " ")}, até ${top.toFixed(2)} m`);
    // giro só uma vez por pulo; depois, □ no ar ainda é a Queda do Falcão
    const { w: w3, p: p3 } = onlyFoe(2.4);
    const ev3 = run(w3, 1.2, (_, i) => (i === 0 ? press("jump") : i === 8 ? press("heavy") : emptyInput()));
    assert.ok(ev3.some((x) => x.type === "swing" && x.move === "JG") && p3.y === 0, "✕ e no ar △ = Giro Aéreo");
  }
}

// ---------------------------------------------------------------- 23. chefe: General Silencioso
{
  const N = GENERAL;
  function gen(dist = 4, opts = {}) {
    const w = createWorld({ seed: opts.seed ?? 5, difficulty: "normal", waves: GENERAL_WAVES });
    w.waveT = 0;
    step(w, DT);
    const b = w.actors.find((a) => a.type === "general");
    const p = w.player;
    p.x = 0; p.z = 0; p.yaw = 0;
    b.x = 0; b.z = dist; b.yaw = Math.PI;
    b.state = "circle"; b.st = 0;
    step(w, DT);
    b.gn.thinkT = 99;
    for (const k in b.gn.cd) b.gn.cd[k] = 99;
    return { w, b, p };
  }
  const arrowAt = (w, x, z, vx, vz, y = 1.3) => w.arrows.push({ id: w.nextArrow++, kind: "quick", x, y, z, vx, vy: 0, vz, t: 0, dmg: 20, post: 10, pierce: false, blast: false, power: 0, hits: new Set(), alive: true });
  // mantém o general só na ação forçada (sem pensar em outra coisa depois)
  const calm = (b, f = () => emptyInput()) => (w2, i) => {
    b.gn.thinkT = 99;
    for (const k in b.gn.cd) b.gn.cd[k] = 99;
    return f(w2, i);
  };
  const hurtsBy = (evs, b) => evs.filter((x) => x.type === "hurt" && x.by === b.id);

  // entrada: uma pose calma de entrada, sem provocações; vida da configuração
  {
    const w = createWorld({ seed: 3, difficulty: "normal", waves: GENERAL_WAVES });
    const evs = run(w, 9);
    const b = w.actors.find((a) => a.type === "general");
    assert.ok(b && b.maxHp === FOES.general.hp, "vida do general");
    assert.equal(ofType(evs, "gnIntro").length, 1, "uma entrada");
    assert.ok(!evs.some((x) => x.type === "taunt" && x.who === b.id), "o general não fala");
    log(`general: ${b.maxHp} de vida, ${b.maxPosture} de postura, entrada em ${ofType(evs, "gnIntro")[0].t.toFixed(1)} s`);
  }

  // postura de saque: quem entra na zona leva o saque antes de bater; pelas costas, o golpe entra e ele salta
  {
    const { w, b, p } = gen(5);
    p.hp = p.maxHp = 9999;
    forceGeneral(w, b, "stance");
    run(w, 0.3);
    assert.equal(b.state, "stance");
    const evs = run(w, 1.6, () => ({ ...emptyInput(), mz: 1 }));
    const c = ofType(evs, "gnCounter")[0];
    assert.ok(c && c.zone, "entrou na zona: contra-saque");
    assert.ok(hurtsBy(evs, b).length === 1, "o saque acerta quem avança de frente");
    log(`general: contra-saque ao entrar na zona (${N.stance.zone} m da borda), acerta quem avança de frente`);
  }
  {
    const { w, b, p } = gen(5);
    forceGeneral(w, b, "stance");
    run(w, 0.3);
    p.x = 0; p.z = b.z + 1.7; p.yaw = Math.PI; b.yaw = Math.PI;
    const hp = b.hp;
    const evs = run(w, 1.0, (_, i) => (i === 0 ? press("light") : emptyInput()));
    assert.ok(!ofType(evs, "gnCounter").length, "pelas costas não há contra-saque");
    assert.ok(b.hp < hp, "o golpe pelas costas entra");
    assert.ok(evs.some((x) => x.type === "gnBackleap" || x.type === "gnLeap") || b.state === "backleap", "e ele salta para longe: " + b.state);
  }

  // aparo com a lâmina: parte dos cortes leves é aparada e às vezes ele devolve; o chute abre a guarda
  {
    let deflects = 0, hits = 0, counters = 0;
    const { w, b, p } = gen(1.9);
    p.hp = p.maxHp = 9999;
    b.hp = b.maxHp = 99999;
    for (let k = 0; k < 12; k++) {
      b.state = "circle"; b.st = 0; b.x = 0; b.z = 1.9; b.yaw = Math.PI; b.vx = b.vz = 0; b.posture = 0; b.gn.thinkT = 99; b.gn.read = 0;
      p.x = 0; p.z = 0; p.yaw = 0; p.state = "idle"; p.st = 0;
      const evs = run(w, 0.6, (_, i) => (i === 0 ? press("light") : emptyInput()));
      deflects += ofType(evs, "gnDeflect").length;
      hits += evs.filter((x) => x.type === "hit" && x.who === b.id).length;
      counters += ofType(evs, "gnCounter").length;
    }
    assert.ok(deflects >= 1 && hits >= 1, `apara alguns, não todos (${deflects} aparos, ${hits} acertos)`);
    log(`general: 12 cortes leves de frente → ${deflects} aparados (${counters} devolvidos), ${hits} entram`);
  }
  {
    const { w, b, p } = gen(1.9);
    const evs = run(w, 0.5, (_, i) => (i === 0 ? press("kick") : emptyInput()));
    assert.equal(ofType(evs, "gnGuardKicked").length, 1, "o chute abre a guarda");
    assert.ok(!ofType(evs, "gnDeflect").length);
    assert.ok(b.state === "stagger" || b.state === "circle", "cambaleia: " + b.state);
  }

  // flechas: de frente ele corta algumas no ar; pelas costas, entram
  {
    const { w, b, p } = gen(6);
    let cuts = 0, hitsF = 0;
    for (let k = 0; k < 6; k++) {
      b.state = "circle"; b.st = 0; b.yaw = Math.PI; b.x = 0; b.z = 6;
      arrowAt(w, 0, 1.0, 0, 40);
      const evs = run(w, 0.7);
      cuts += ofType(evs, "gnArrowCut").length;
      hitsF += ofType(evs, "arrowHit").filter((x) => x.who === b.id).length;
    }
    assert.ok(cuts >= 1, "corta flechas de frente: " + cuts);
    const { w: w2, b: b2 } = gen(6);
    arrowAt(w2, 0, 11, 0, -40);
    const ev2 = run(w2, 0.5);
    assert.ok(!ofType(ev2, "gnArrowCut").length && ofType(ev2, "arrowHit").some((x) => x.who === b2.id), "pelas costas a flecha entra");
    log(`general: 6 flechas de frente → ${cuts} cortadas no ar, ${hitsF} acertam`);
  }

  // iai (travessia): parado, fica marcado e o dano só vem no clique da bainha; esquivando na hora certa, escapa
  {
    const { w, b, p } = gen(7);
    p.hp = p.maxHp = 9999;
    forceGeneral(w, b, "iai");
    const evs = run(w, 4, calm(b));
    const mark = ofType(evs, "gnMarked")[0];
    const lands = ofType(evs, "gnCutLands")[0];
    const hurt = hurtsBy(evs, b)[0];
    assert.ok(mark && lands && hurt, "marcado e depois o corte aparece");
    assert.ok(hurt.t - mark.t > 0.4, "o dano vem no clique, não na passagem");
    assert.ok(Math.abs(hurt.t - lands.t) < 0.02);
    assert.equal(hurtsBy(evs, b).length, 1);
    assert.ok(b.z < p.z - 1, `termina do outro lado (${b.z.toFixed(1)})`);
    log(`general: iai — passa a ${N.iai.speed} m/s, marca em ${mark.t.toFixed(2)} s, o corte aparece ${(hurt.t - mark.t).toFixed(2)} s depois (${hurt.dmg} de dano)`);
  }
  {
    const { w, b, p } = gen(7);
    forceGeneral(w, b, "iai");
    let did = false;
    const evs = run(w, 4, calm(b, () => {
      if (!did && b.iai?.phase === "wind" && b.st >= N.iai.wind - 0.1) {
        did = true;
        return { ...emptyInput(), dodge: true, mx: 1 };
      }
      return emptyInput();
    }));
    assert.ok(did);
    assert.ok(!ofType(evs, "gnMarked").length && !hurtsBy(evs, b).length, "esquiva na hora certa: escapa da travessia");
  }

  // corte à distância: parado leva; bloqueando segura
  {
    const { w, b, p } = gen(8);
    p.hp = p.maxHp = 9999;
    forceGeneral(w, b, "flash");
    const evs = run(w, 2.5, calm(b));
    assert.equal(ofType(evs, "gnFlash").length, 1);
    assert.equal(hurtsBy(evs, b).length, 1, "o arco acerta quem fica parado");
    const { w: w2, b: b2, p: p2 } = gen(8);
    p2.hp = p2.maxHp = 9999;
    forceGeneral(w2, b2, "flash");
    const ev2 = run(w2, 2.5, calm(b2, () => ({ ...emptyInput(), block: true })));
    assert.ok(!hurtsBy(ev2, b2).length && ev2.some((x) => x.type === "block" || x.type === "parry"), "bloqueado");
  }

  // salto: sobe e corta no pouso
  {
    const { w, b, p } = gen(6);
    p.hp = p.maxHp = 9999;
    forceGeneral(w, b, "leap");
    let top = 0;
    const evs = run(w, 2.5, calm(b, () => {
      top = Math.max(top, b.y);
      return emptyInput();
    }));
    const land = ofType(evs, "gnLand")[0];
    assert.ok(land && top > 1.5, "salta alto: " + top.toFixed(2));
    assert.ok(hurtsBy(evs, b).length === 1, "o corte do pouso acerta");
    assert.equal(b.y, 0);
    log(`general: salto até ${top.toFixed(2)} m, corte no pouso`);
  }

  // fase 2 e corte final: três travessias, as marcas somam e explodem juntas no clique
  {
    const { w, b, p } = gen(6);
    p.hp = p.maxHp = 9999;
    b.hp = b.maxHp * 0.45;
    const ev0 = run(w, 0.2);
    assert.ok(ofType(ev0, "gnPhase2").length === 1 && b.state === "phase", "metade da vida: fase 2");
    run(w, N.phase2.pose + 0.1);
    b.gn.thinkT = 99;
    forceGeneral(w, b, "final");
    const evs = run(w, 6, calm(b));
    const dashes = ofType(evs, "gnDash").length;
    const marks = ofType(evs, "gnMarked").length;
    const hurts = hurtsBy(evs, b);
    assert.ok(dashes >= N.final.passes, "três travessias: " + dashes);
    assert.ok(marks >= 2 && hurts.length >= 1, `marcas ${marks}, golpes ${hurts.length}`);
    const last = ofType(evs, "gnMarked").at(-1);
    assert.ok(hurts[0].t > last.t + 0.3, "tudo cai no clique");
    log(`general: corte final — ${dashes} travessias, ${marks} marcas, ${hurts.reduce((s, x) => s + x.dmg, 0)} de dano no clique`);
  }

  // morte: arcos se desfazem; recompensa uma vez
  {
    const { w, b, p } = gen(8);
    p.hp = p.maxHp = 9999;
    forceGeneral(w, b, "flash");
    run(w, N.flash.wind + 0.05);
    assert.ok(w.gnWaves.length > 0, "arco no ar");
    b.state = "recover"; b.st = 0; b.recoverT = 9; b.hp = 1;
    p.x = b.x; p.z = b.z - 1.5; p.yaw = 0; p.state = "idle"; p.st = 0; p.iframes = 9;
    const evs = run(w, 3, (_, i) => (i % 12 === 0 ? press("kick") : emptyInput()));
    assert.ok(!b.alive, "derrotado");
    assert.ok(!w.gnWaves.length, "sem arcos depois da morte");
    assert.equal(ofType(evs, "bossReward").length, 1);
    assert.equal(w.state, "win");
  }

  // vencível com espada (robô)
  {
    const res = [];
    for (const seed of [1, 2, 3]) {
      const w = createWorld({ seed, difficulty: "normal", waves: GENERAL_WAVES });
      run(w, 300, (w2) => bot(w2));
      res.push(`${w.state} ${w.t.toFixed(0)} s (${w.stats.damageTaken} de dano)`);
    }
    log(`general × robô da espada: ${res.join("; ")}`);
    assert.ok(res.filter((r) => r.startsWith("win")).length >= 2, "o robô da espada vence o general");
  }
}

// ---------------------------------------------------------------- cadeias novas e finalizações por direção
// (design/gdd/golpes-combos.md: HH △△, RH correndo □△, DL esquiva + □; FC costas, FL lado, FN lança)
{
  const semTecnicas = (w) => {
    w.rules = { tecnicas: true, golpesDe: () => new Set(["L1", "H", "K"]) };
    w.player.inv = { tecnicas: new Set(), ervas: 0 };
  };
  const swings = (evs) => evs.filter((e) => e.type === "swing").map((e) => e.move);
  const tank = (w) => {
    for (const e of w.actors) if (e.team === "enemy") { e.hp = e.maxHp = 9999; e.maxPosture = 9999; e.F = { ...e.F, guard: 0, evade: 0 }; }
  };
  // △△ = Lua Partida (e o id do golpe fica no ator durante o golpe)
  const lua = (gate) => {
    const w = sandbox(["bruto"]);
    tank(w);
    if (gate) semTecnicas(w);
    let i = 0, durante = null;
    const evs = run(w, 2.0, (w2) => {
      if (w2.player.state === "attack" && w2.player.move?.key === "HH") durante = w2.player.golpe;
      const k = i++;
      return k === 0 || k === 40 ? press("heavy") : emptyInput();
    });
    return { w, evs, durante };
  };
  const a = lua(false);
  const hh = a.evs.filter((e) => e.type === "hit" && e.move === "HH");
  assert.deepEqual(swings(a.evs).slice(0, 2), ["H", "HH"], "△△ = forte + Lua Partida: " + swings(a.evs));
  assert.ok(hh.length === 1 && hh[0].dmg === 34, "Lua Partida acerta com 34");
  assert.equal(a.durante, "HH", "p.golpe = HH durante o golpe");
  assert.equal(a.w.player.golpe, null, "p.golpe volta a null");
  const a2 = lua(true);
  assert.ok(!swings(a2.evs).includes("HH"), "sem a técnica, △△ não sai Lua Partida");
  // correndo □ e △ = Investida e Presa do Tigre
  {
    const w = sandbox(["soldado"], { dist: 12 });
    tank(w);
    let i = 0;
    const evs = run(w, 2.0, () => {
      const k = i++;
      if (k < 40) return { ...emptyInput(), mz: 1, sprint: true, light: k === 39 };
      return k === 40 + 28 ? press("heavy") : emptyInput();
    });
    assert.deepEqual(swings(evs).slice(0, 2), ["R", "RH"], "correndo □△ = Investida + Presa do Tigre: " + swings(evs));
  }
  // esquiva com direção e □ = Vento Cruzado; abaixar e □ continua sendo o Corte Ascendente
  const vento = (mx, gate) => {
    const w = sandbox(["soldado"], { dist: 3 });
    tank(w);
    if (gate) semTecnicas(w);
    let i = 0;
    const evs = run(w, 1.2, () => {
      const k = i++;
      if (k === 0) return { ...press("dodge"), mx };
      return k === 22 ? press("light") : emptyInput();
    });
    return swings(evs)[0];
  };
  assert.equal(vento(1, false), "DL", "esquiva + □ = Vento Cruzado");
  assert.equal(vento(0, false), "U", "abaixar + □ = Corte Ascendente");
  assert.equal(vento(1, true), "L1", "sem a técnica, esquiva + □ = corte");
  // finalizações: o herói em volta de um quebrado escolhe pela direção
  const fim = (foe, px, pz, gate) => {
    const w = sandbox([foe]);
    const e = w.actors.find((x) => x.team === "enemy");
    if (gate) semTecnicas(w);
    e.state = "broken";
    e.st = 0;
    w.player.x = px;
    w.player.z = pz;
    let i = 0;
    const evs = run(w, 1.4, () => (i++ === 0 ? press("light") : emptyInput()));
    const st = evs.find((x) => x.type === "finisherStart"), f = evs.find((x) => x.type === "finisher");
    return { kind: st?.kind, fk: f?.kind, dt: f && st ? f.t - st.t : null, alive: e.alive };
  };
  const frente = fim("soldado", 0, 0.6), costas = fim("soldado", 0, 3.9), lado = fim("soldado", 1.9, 2.4), lanca = fim("lanceiro", 0, 0.6), semT = fim("soldado", 1.9, 2.4, true);
  log(`finalizações: frente ${frente.kind} ${frente.dt?.toFixed(2)} s, costas ${costas.kind} ${costas.dt?.toFixed(2)} s, lado ${lado.kind} ${lado.dt?.toFixed(2)} s, lança ${lanca.kind} ${lanca.dt?.toFixed(2)} s`);
  assert.equal(frente.kind, "FF", "de frente: Fim do Duelo");
  assert.equal(costas.kind, "FC", "pelas costas: Sombra Atrás");
  assert.equal(lado.kind, "FL", "pelo lado: Corte do Vau");
  assert.equal(lanca.kind, "FN", "lanceiro de frente: Quebra-Haste");
  assert.equal(semT.kind, "FF", "sem a técnica: Fim do Duelo");
  for (const r of [frente, costas, lado, lanca]) assert.ok(r.fk === r.kind && !r.alive, "a finalização mata: " + r.kind);
  assert.ok(costas.dt < 0.4 && costas.dt < frente.dt, "pelas costas é mais rápida");
}

console.log("Duelo OK");
