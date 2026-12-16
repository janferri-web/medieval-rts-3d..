import { combatUnits } from "./pirates.js";
// Marcas projetadas a partir das posições da simulação. As mesmas medidas
// alimentam o teste de acerto, a mira e o aviso de esquiva para o oponente.
const TAU = 2 * Math.PI;
const colors = ["#ffcd5c", "#ff9b58", "#83e6ff"];
const polar = (p, r, a) => ({
  x: p.x + Math.cos(a) * r,
  z: p.z + Math.sin(a) * r,
});
// Mira com alvo (Dragão d'água e Mão do deserto): só uma pequena seta sobre
// o inimigo escolhido, na cor do elemento. Sem círculos no chão.
const lockTone = { dragao: "#5fdcff", mao: "#f3b45a" };
function drawLock(ctx, project, s, fx, t) {
  const target =
    combatUnits(s).find((u) => u.id === fx.lock && u.hp > 0) ||
    s.events?.map((e) => e.guard).find((g) => g?.id === fx.lock && g.hp > 0);
  if (!target) return;
  const tall = target.kind === "dragon" ? 7 : ["lc", "hc", "ha"].includes(target.kind) ? 3.6 : 2.7;
  const q = project(target, tall + 0.25 * Math.sin(t * 6));
  if (!q || !Number.isFinite(q.x)) return;
  const c = lockTone[fx.key] || "#fff0c0";
  ctx.save();
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(q.x - 9, q.z - 12);
  ctx.lineTo(q.x + 9, q.z - 12);
  ctx.lineTo(q.x, q.z);
  ctx.closePath();
  ctx.fillStyle = c;
  ctx.strokeStyle = "#1b120c";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
// 1.18 • Mira no chão (Modo Herói): nada de anel fixo. O próprio elemento
// mostra onde a técnica vai cair — ondulações de água, grãos de areia girando
// ou pequenas descargas — e some quando a mira é desfeita. Vermelho = fora de alcance.
const aimTone = { dragao: "#7fe3ff", duplo: "#7fe3ff", mao: "#f0c27a", sepulcro: "#f0c27a", investida: "#bfe9ff", raio: "#d9f2ff" };
const element = { dragao: "agua", duplo: "agua", mao: "areia", sepulcro: "areia", investida: "raio", raio: "raio" };
// ruído determinista por índice (o desenho não pisca de quadro em quadro)
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
function drawAim(ctx, project, fx, t) {
  const c = fx.error ? "#ff8a6e" : aimTone[fx.key] || "#fff0c0",
    kind = element[fx.key],
    r = Math.max(fx.r || 0, 1.2),
    at = fx.end;
  const P = (p, y = 0.15) => project(p, y);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = ctx.fillStyle = c;
  // rastro curto do herói até o ponto: poucos pontos esparsos (sem linha cheia)
  const n = Math.max(3, Math.round(fx.distance / 2.2));
  for (let i = 1; i < n; i++) {
    const k = i / n,
      q = P({ x: fx.start.x + (at.x - fx.start.x) * k, z: fx.start.z + (at.z - fx.start.z) * k });
    ctx.globalAlpha = 0.18 + 0.3 * k;
    ctx.beginPath();
    ctx.arc(q.x, q.z, 1.6, 0, TAU);
    ctx.fill();
  }
  if (fx.line) {
    // Investida: faíscas ao longo do corredor
    for (let i = 0; i < 18; i++) {
      const k = hash(i) * fx.distance,
        side = (hash(i + 40) * 2 - 1) * r,
        life = (t * 3 + hash(i + 7)) % 1;
      const a = P({ x: fx.start.x + fx.dx * k - fx.dz * side, z: fx.start.z + fx.dz * k + fx.dx * side }, 0.4);
      ctx.globalAlpha = 0.7 * (1 - life);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.z);
      ctx.lineTo(a.x + (hash(i + 3) - 0.5) * 9, a.z - 4 - hash(i + 5) * 6);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (kind === "agua") {
    // três ondulações que nascem no centro, crescem até o raio e somem
    for (let j = 0; j < 3; j++) {
      const life = (t * 0.7 + j / 3) % 1,
        rr = r * (0.2 + 0.85 * life);
      ctx.globalAlpha = 0.55 * (1 - life) * (1 - life);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const q = P(polar(at, rr * (1 + 0.04 * Math.sin(i * 1.7 + t * 3)), (TAU * i) / 40));
        i ? ctx.lineTo(q.x, q.z) : ctx.moveTo(q.x, q.z);
      }
      ctx.stroke();
    }
  } else if (kind === "areia") {
    // grãos girando devagar dentro da área, mais densos na borda
    for (let i = 0; i < 46; i++) {
      const band = Math.sqrt(hash(i)) * r,
        a = hash(i + 90) * TAU + t * (0.6 + hash(i + 3) * 0.6) * (i % 2 ? 1 : -1),
        q = P(polar(at, band, a), 0.12 + 0.25 * hash(i + 11) * (0.5 + 0.5 * Math.sin(t * 2 + i)));
      const size = 1 + hash(i + 17) * 1.3;
      // sombra escura sob cada grão: lê sobre estrada de terra e areia
      ctx.globalAlpha = 0.3 + 0.35 * (band / r);
      ctx.fillStyle = "#2a1606";
      ctx.beginPath();
      ctx.arc(q.x + 0.6, q.z + 0.8, size + 0.9, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.45 + 0.5 * (band / r);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(q.x, q.z, size, 0, TAU);
      ctx.fill();
    }
  } else {
    // pequenas descargas: arcos curtos que acendem e apagam em pontos da área
    for (let i = 0; i < 9; i++) {
      const slot = Math.floor(t * 6 + hash(i) * 5),
        life = (t * 6 + hash(i) * 5) % 1;
      if (life > 0.55) continue;
      const a = hash(slot * 13 + i) * TAU,
        d = (0.35 + 0.65 * hash(slot * 7 + i)) * r,
        q = P(polar(at, d, a), 0.2);
      ctx.globalAlpha = 0.85 * (1 - life / 0.55);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let x = q.x,
        y = q.z;
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (hash(slot + k * 3 + i) - 0.5) * 12;
        y -= 3 + hash(slot + k * 5 + i) * 5;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}
export function drawMagic(ctx, project, vision, s, t, preview) {
  for (const fx of [...(s.magic || []), preview]) {
    if (fx && fx === preview && fx.sealMode && fx.lock != null && !fx.error)
      drawLock(ctx, project, s, fx, t);
    else if (fx && fx === preview && fx.sealMode && fx.end && fx.key !== "duplo")
      drawAim(ctx, project, fx, t);
    if (!fx || fx.sealMode) continue;
    const guide = fx === preview,
      enemy = fx.team !== s.player;
    if (enemy && !vision.visible(fx.start) && !vision.visible(fx.end)) continue;
    const { key, start, end, r, dx, dz, distance, at } = fx;
    const tone =
      fx.sealMode && fx.team === 0 && !fx.error
        ? "#36dafa"
        : fx.echo
          ? "#ffcc90"
          : fx.error || (enemy && !fx.done)
            ? "#ff7056"
            : colors[fx.team];
    const k = guide ? 0 : Math.max(0, Math.min(1, (t - fx.born) / fx.delay)),
      age = t - at;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const stroke = (pts, color, width = 2, fill = null, close = false) => {
      ctx.beginPath();
      for (const p of pts) {
        const q = project(p, p.y ?? 0.18);
        ctx.lineTo(q.x, q.z);
      }
      if (close) ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    const ring = (p, radius, c, width = 1.5, fill) =>
      stroke(
        Array.from({ length: 65 }, (_, i) => polar(p, radius, (TAU * i) / 64)),
        c,
        width,
        fill,
        true,
      );
    const spot = (l, w = 0, y = 0.2) => ({
      x: start.x + dx * l - dz * w,
      z: start.z + dz * l + dx * w,
      y,
    });
    if (guide) {
      ctx.setLineDash([6, 5]);
      ring(start, fx.range, "#ffeab8aa");
      ctx.setLineDash([]);
    }
    if (guide || age < 0) {
      if (fx.line) {
        stroke(
          [spot(0, -r), spot(distance, -r), spot(distance, r), spot(0, r)],
          tone,
          1.6,
          tone + "30",
          true,
        );
        stroke([start, end], tone + "bb", 1.4);
        stroke(
          [spot(distance - 1.7, -1), end, spot(distance - 1.7, 1)],
          tone,
          2.8,
        );
        if (guide) ring(fx.landing, 1.1, "#fffadb", 1.5, tone + "44");
      } else {
        ring(end, r, tone, 2, tone + "25");
        ring(end, r * 0.91, tone + "aa", 1);
        if (!guide) ring(end, r * k, tone, 2, tone + "33");
        for (let i = 0; i < 8; i++)
          stroke(
            [
              polar(end, r * 0.84, (TAU * i) / 8),
              polar(end, r * 1.06, (TAU * i) / 8),
            ],
            tone,
            2.2,
          );
        if (guide) {
          ctx.setLineDash([3, 5]);
          stroke([start, end], tone, 1.2);
          ctx.setLineDash([]);
        }
      }
    }
    if (!guide) {
      ctx.globalAlpha = Math.min(1, Math.max(0, 1 - age * 1.25));
      ctx.shadowBlur = 9;
      ctx.shadowColor = tone;
      if (fx.line) {
        const head =
          distance *
          (key === "arrow" && !fx.sealMode ? Math.max(0, k * 2 - 1) : k);
        for (let j = -3; j <= 3; j++) {
          const a = j * 0.38;
          stroke(
            Array.from({ length: 9 }, (_, i) =>
              spot(
                Math.max(0, head - (8 - i) * 0.63 - Math.abs(j) * 0.32),
                a * (1.5 - i * 0.07),
                1 + Math.sin(i * 0.4 + j) * 0.25,
              ),
            ),
            j ? tone + "aa" : "#fffbe5",
            j ? 1.5 : 3,
          );
        }
        if (fx.sealMode && key === "rush") {
          for (let n = 0; n < 3; n++) {
            stroke(
              Array.from({ length: 24 }, (_, i) => {
                const a = i * 0.24 + t * 16 + n * 2.09;
                return spot(
                  head + 0.9 * Math.sin(a + n),
                  1.75 * Math.cos(a),
                  1.85 + 1.55 * Math.sin(a),
                );
              }),
              n ? "#ffe684" : "#fffadb",
              2.1,
            );
          }
        }
        if (fx.sealMode && key === "blade") {
          for (let i = 0; i < 22; i++) {
            const d = (distance * i) / 22;
            const a = i * 2.39,
              p = spot(d, r * Math.sin(a), 0);
            const y =
              (fx.echo ? 2.95 : 1.55) * Math.max(0, 1 - Math.abs(head - d) / 7);
            stroke(
              [
                p,
                spot(d + 0.25, r * Math.sin(a) * 0.7, y),
                spot(d + 0.85, r * Math.sin(a), 0),
              ],
              "#ffe3a5",
              1.1,
              "#b5763ac0",
              true,
            );
          }
          const sign = fx.echo ? -1 : 1;
          stroke(
            Array.from({ length: 23 }, (_, j) =>
              spot(
                head - 2 + 2 * Math.sin((j * Math.PI) / 22),
                sign * (j / 11 - 1) * r,
                0.5 + (2.6 * j) / 22,
              ),
            ),
            fx.echo ? "#ffdea7" : "#fffcd7",
            3,
          );
        }
        if (fx.sealMode && key === "arrow" && head > 0) {
          stroke(
            Array.from({ length: 22 }, (_, j) =>
              spot(
                (head * j) / 21,
                0.46 * Math.sin(j * 4 + k * 12),
                1.45 + 0.54 * Math.sin(j * 2),
              ),
            ),
            "#a6faff",
            2.6,
          );
        }
        if (key !== "arrow")
          stroke(
            Array.from({ length: 20 }, (_, i) =>
              spot(
                head - Math.pow((i - 10) / 10, 2) * 1.8,
                (i - 10) * r * 0.11,
                1.1,
              ),
            ),
            "#fff6d1",
            2.4,
          );
      } else {
        if (fx.sealMode) {
          // O selo acompanha o alcance real da técnica.
          for (const direction of [-1, 1]) {
            const n = key === "storm" ? 3 : key === "sun" ? 8 : 4;
            const r0 = r * (direction === 1 ? 0.78 : 0.5);
            const points = Array.from({ length: 2 * n }, (_, j) =>
              polar(
                end,
                j % 2 ? r0 * 0.58 : r0,
                direction * t * 1.8 + (j * Math.PI) / n,
              ),
            );
            stroke(points, tone + "be", 1.7, tone + "10", true);
          }
        }
        for (let i = 0; i < (fx.sealMode ? 18 : 32); i++) {
          const a = i * 2.39996;
          const R = r * Math.sqrt((i + 0.3) / 32);
          const p = polar(end, R, a);
          if (fx.sealMode && key === "sun") {
            if (i < 10) {
              stroke(
                Array.from({ length: 17 }, (_, j) => ({
                  ...polar(
                    end,
                    r * (0.4 + 0.52 * k) + Math.sin(j * 0.6) * 0.48,
                    a + j * 0.085 + t * 2.7,
                  ),
                  y: 0.25 + Math.sin(j * 0.2) * (0.4 + 1.85 * k),
                })),
                i % 2 ? "#93fbff" : "#2bbce6",
                2.5,
              );
            }
          } else if (key === "storm") {
            const z = t * 3 + a;
            stroke(
              Array.from({ length: 12 }, (_, j) => ({
                ...polar(end, R, z + j * 0.09),
                y: 0.4 + (i % 6) * 0.6 + j * 0.065,
              })),
              i % 2 ? tone + "99" : "#fff0a9b0",
              1.8,
            );
          } else if (fx.sealMode && key === "rain") {
            if (i < 4 && k > 0.86 && age < 0.4) {
              const P = i === 0 ? end : p,
                low = Math.max(0, (1 - k) * 38 - i * 0.3);
              const path = Array.from({ length: 13 }, (_, j) => ({
                x:
                  P.x +
                  j * 0.24 +
                  (j === 0
                    ? 0
                    : Math.sin(i * 6 + j * 3.8 + Math.floor(t * 17)) * 0.85),
                z: P.z + Math.sin(i + j) * 0.37,
                y: low + 1.4 * j,
              }));
              stroke(path, "#139fffbb", 4);
              stroke(path, "#efffff", 1.8);
              if (age >= 0) ring(P, age * 4.7, "#d1ffff", 1.7);
            }
          } else if (key === "rain") {
            const y = (1 - k) * 16 + (i % 6) * 0.63 - Math.max(0, age) * 9;
            if (y >= 0)
              stroke(
                [
                  { ...p, y },
                  { ...p, y: y + 3, x: p.x + 1.1 },
                ],
                "#c4faff",
                1.9,
              );
            else ring(p, Math.min(0.85, -y * 0.2), tone, 1.1);
          } else {
            const height = ((i % 4) + 1) * k * 2.8;
            stroke(
              [p, { ...p, y: height }],
              i % 3 === 0 ? "#fff4aabc" : tone + "7d",
              1.8,
            );
          }
        }
        if (age >= 0) {
          ring(
            end,
            r * (1 + age * 0.22),
            tone,
            fx.evolved ? 3 : 2,
            tone + "18",
          );
          ring(end, r * (0.3 + age), "#fff3ca", 2);
        }
      }
    }
    ctx.restore();
  }
}
// Ritmo das técnicas (bloco B, referência de ação dos jogos de anime): o corpo
// carrega a energia na pose de preparação (0 a 0,55 do clipe), sustenta a
// carga com um leve tremor, dispara nos últimos ~28% da janela até o impacto
// (0,72, mesmo instante da simulação), segura a pose de impacto por 0,06 s e
// recupera desacelerando. Sempre crescente e encerrado em 0,26 s.
const CHARGE = {
  arShoot: [0.5, 0.7],
  tideCut: [0.5, 0.72],
  tideDragon: [0.6, 0.76],
  sandGrip: [0.5, 0.68],
  voltRush: [0.56, 0.64],
  tideCall: [0.55, 0.7],
  sandLift: [0.52, 0.66],
  sandBind: [0.56, 0.74],
  voltDrive: [0.58, 0.72],
  falconCall: [0.55, 0.7],
};
export function techniquePhase(motion, k, after) {
  if (after >= 0) {
    if (after < 0.06) return 0.72;
    const x = Math.min(1, (after - 0.06) / 0.2);
    return 0.72 + 0.28 * (1 - (1 - x) * (1 - x));
  }
  const [coil, snap] = CHARGE[motion] || [0.5, 0.7];
  const c = Math.max(0, Math.min(1, k));
  if (c < snap) {
    const x = c / snap;
    return coil * (1 - (1 - x) * (1 - x) * (1 - x));
  }
  const x = (c - snap) / (1 - snap);
  return coil + (0.72 - coil) * x * x * x;
}
export function heroPose(u, t) {
  if (u.kind !== "hero" || u.hp <= 0) return;
  const age = t - u.motionAt,
    after = t - u.casting;
  if (!(age >= 0 && after <= 0.26) || u.hit > u.motionAt) return;
  if (after >= 0 && u.mode === "walk") return;
  const k = Math.min(1, age / (u.casting - u.motionAt));
  if (
    [
      "arShoot",
      "tideCut",
      "tideDragon",
      "sandGrip",
      "voltRush",
      "tideCall",
      "sandLift",
      "sandBind",
      "voltDrive",
      "falconCall",
    ].includes(u.motion)
  )
    return [u.motion, techniquePhase(u.motion, k, after)];
  if (u.team === 2) return ["arShoot", k * 0.82 + Math.max(0, after) * 0.65];
  if (u.motion === "rush")
    return k < 0.64
      ? ["klDashRun", k * 1.5]
      : ["klDashHit", (k - 0.64) * 1.3 + Math.max(0, after) * 2];
  if (u.motion === "blade")
    return ["klAtk2", k * 0.51 + Math.max(0, after) * 1.85];
  return k < 0.8
    ? ["klUltCharge", k * 1.24]
    : ["klUltStrike", (k - 0.8) * 1.1 + Math.max(0, after) * 2.4];
}
export function drawHit(ctx, u, top, t, occupied) {
  if (!u.lastDamage || t - u.damageAt >= 0.78 || !(t >= u.damageAt)) return;
  const k = (t - u.damageAt) / 0.78;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - k) * 2);
  ctx.font = "bold " + (u.magicHit ? 17 : 13) + "px system-ui";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#171315d0";
  ctx.fillStyle = u.finisher
    ? "#ff8844"
    : u.magicHit
      ? "#ffe584"
      : u.block
        ? "#91edff"
        : "#fff6e6";
  const text = (u.finisher ? "✦ −" : "−") + Math.round(u.lastDamage),
    x = top.x + 8 * Math.cos(u.id),
    w = ctx.measureText(text).width / 2;
  let y = top.z - (u.kind === "hero" ? 30 : 16) - 28 * k;
  for (let n = 0; n < 6; n++) {
    if (
      !occupied.some(
        (p) => Math.abs(x - p.x) < w + p.w + 3 && Math.abs(y - p.y) < 19,
      )
    )
      break;
    y -= 20;
  }
  occupied.push({ x, y, w });
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
  ctx.restore();
}

// A chamada acontece depois do teste de visibilidade de cada unidade.
// orbit = false no Modo Herói: sem arcos girando em volta do corpo (o nível
// aparece no selo da barra), preservando o aviso de subida e a coroa.
export function drawRank(ctx, u, t, pos, top, r, orbit = true) {
  const grade = u.level ? Math.floor(u.level / 5) : u.rank || 0,
    color = colors[u.team],
    age = t - u.triumph,
    k = t - u.ascended;
  if (!grade && !(age >= 0 && age < 1.35)) return;
  ctx.save();
  ctx.translate(pos.x, pos.z);
  ctx.strokeStyle = color;
  ctx.fillStyle = "#fff2b6";
  ctx.shadowBlur = 5;
  ctx.shadowColor = color;
  for (let i = 0; i < (orbit ? grade : 0); i++) {
    const a = t * 0.95 + (i * TAU) / grade,
      R = Math.max(r * 1.35, 12);
    ctx.beginPath();
    ctx.ellipse(0, 0, R, R * 0.62, 0, a - 0.62, a);
    ctx.stroke();
    ctx.save();
    ctx.translate(R * Math.cos(a), R * 0.62 * Math.sin(a));
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }
  if (k >= 0 && k < 1) {
    ctx.globalAlpha = 1 - k;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14 + 30 * k, 7 + 15 * k, 0, 0, TAU);
    ctx.stroke();
  }
  if (age >= 0 && age < 1.35) {
    ctx.globalAlpha = Math.min(1, 2 * (1.35 - age));
    const a = 1 - Math.pow(Math.max(0, 1 - age), 3);
    ctx.lineWidth = 2;
    for (let j = 0; j < 16; j++) {
      const th = (j * TAU) / 16;
      ctx.beginPath();
      ctx.moveTo(Math.cos(th) * a * 29, Math.sin(th) * a * 29 - 16);
      ctx.lineTo(
        Math.cos(th) * a * (j % 2 ? 36 : 45),
        Math.sin(th) * a * (j % 2 ? 36 : 45) - 16,
      );
      ctx.stroke();
    }
    ctx.font = "bold 26px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("♛", 0, top.z - pos.z - 22 - 19 * a);
  }
  ctx.restore();
  if (grade && orbit) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 10px system-ui";
    ctx.fillStyle = "#081c26";
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(top.x + 39, top.z - 11, 8, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(grade, top.x + 39, top.z - 7.5);
    ctx.restore();
  }
}
