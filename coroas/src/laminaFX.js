// 2.1 • Combate de Lâmina: o "peso" de cada corte na tela.
// Nada aqui muda regras: só lê s.slashes, o herói e o relógio real.
//  • pausa de impacto (alguns quadros quase parados a cada acerto);
//  • câmera lenta curta na esquiva perfeita e no aparar;
//  • tremor leve de câmera no 3º corte e no contra-golpe;
//  • arcos crescentes do corte, faíscas, sangue, choque de lâminas,
//    rastro da esquiva e estrelas de desequilíbrio (camada 2D).
import { LAMINA } from "./config/melhorias.js";
import { BALANCE } from "./config/balance.ts";

const I = LAMINA.impacto;
const TAU = Math.PI * 2;
const H = BALANCE.charScale; // ~2 m de escala; o herói mede ~4,9 unidades.

let session = null,
  seen = -Infinity,
  perfectSeen = -Infinity,
  freezeUntil = 0,
  slowUntil = 0,
  shakeUntil = 0,
  shakeAmp = 0,
  flashUntil = 0,
  flashTone = "";
const ghosts = [];

function rand(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// Escala do tempo da simulação para este quadro (1 = normal).
// realNow em ms (requestAnimationFrame). hero = herói pilotado ou null.
export function feel(s, realNow, hero) {
  if (session !== s) {
    session = s;
    seen = (s.slashes?.at(-1)?.at ?? -1) + 0;
    perfectSeen = hero?.perfectAt ?? -Infinity;
    freezeUntil = slowUntil = shakeUntil = flashUntil = 0;
    ghosts.length = 0;
  }
  if (!hero) return 1;
  let last = seen;
  for (const e of s.slashes || []) {
    if (e.at <= seen) continue;
    last = Math.max(last, e.at);
    if (e.team !== hero.team) continue;
    if (e.kind === "hit") {
      const heavy = e.cut >= 3;
      freezeUntil = Math.max(
        freezeUntil,
        realNow + 1000 * (heavy ? I.pausaFinal : I.pausa),
      );
      if (heavy) {
        shakeUntil = realNow + 190;
        shakeAmp = e.cut === 4 ? 0.34 : 0.26;
      }
    } else if (e.kind === "parry") {
      freezeUntil = Math.max(freezeUntil, realNow + 1000 * I.pausaFinal);
      slowUntil = realNow + 1000 * (I.pausaFinal + I.lentoDur);
      shakeUntil = realNow + 160;
      shakeAmp = 0.22;
      flashUntil = realNow + 260;
      flashTone = "#d8f6ff";
    } else if (e.kind === "block") {
      freezeUntil = Math.max(freezeUntil, realNow + 1000 * I.pausa * 0.6);
    }
  }
  seen = last;
  if (hero.perfectAt != null && hero.perfectAt > perfectSeen) {
    perfectSeen = hero.perfectAt;
    slowUntil = realNow + 1000 * I.lentoDur;
    flashUntil = realNow + 300;
    flashTone = "#9ffcff";
  }
  if (realNow < freezeUntil) return 0.07;
  if (realNow < slowUntil) return I.lento;
  return 1;
}

// Deslocamento da câmera (unidades do mundo) para o tremor.
export function shake(realNow) {
  if (realNow >= shakeUntil) return null;
  const k = (shakeUntil - realNow) / 190;
  const a = shakeAmp * k;
  return {
    x: a * Math.sin(realNow * 0.093),
    y: a * 0.6 * Math.sin(realNow * 0.121 + 1),
    z: a * Math.cos(realNow * 0.087),
  };
}

// Brilho de tela inteira no aparar e na esquiva perfeita (0..1).
export function flash(realNow) {
  return realNow < flashUntil
    ? { k: (flashUntil - realNow) / 300, tone: flashTone }
    : null;
}

function poly(ctx, pts) {
  ctx.beginPath();
  for (const p of pts) ctx.lineTo(p.x, p.z);
  ctx.closePath();
}

// Arco crescente que acompanha o golpe do herói.
function crescent(ctx, project, h, t) {
  if (!(h.contact > 0) || !h.slashCut) return;
  const age = t - h.contact;
  if (age < -0.05 || age > 0.24) return;
  const cut = h.slashCut,
    wide = cut >= 3,
    red = wide;
  const R = H * (wide ? 2.5 : 2.0),
    span = wide ? 3.6 : 2.3,
    dir = cut === 2 ? -1 : 1;
  const grow = Math.min(1, (age + 0.05) / 0.09);
  const fade = age < 0.06 ? 1 : Math.max(0, 1 - (age - 0.06) / 0.18);
  const start = h.angle - (dir * span) / 2,
    head = start + dir * span * grow;
  const n = 18,
    outer = [],
    inner = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n,
      a = start + (head - start) * k;
    // Mais grosso na ponta da lâmina, afinando na cauda.
    const thick = R * (wide ? 0.34 : 0.26) * Math.sin(Math.PI * (0.15 + 0.85 * k) * 0.92);
    const lift = H * (wide ? 0.95 : 1.15) - (cut === 1 ? 0.25 : 0) * H * (k - 0.5);
    outer.push(
      project({ x: h.x + R * Math.sin(a), z: h.z + R * Math.cos(a) }, lift),
    );
    inner.push(
      project(
        { x: h.x + (R - thick) * Math.sin(a), z: h.z + (R - thick) * Math.cos(a) },
        lift,
      ),
    );
  }
  if (!outer.some((p) => p.visible)) return;
  const shape = [...outer, ...inner.reverse()];
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.55 * fade;
  ctx.fillStyle = red ? "#ff2a1e" : "#9fd8ff";
  ctx.lineJoin = "round";
  ctx.lineWidth = wide ? 9 : 6;
  ctx.strokeStyle = ctx.fillStyle;
  poly(ctx, shape);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 0.95 * fade;
  ctx.fillStyle = red ? "#ffd2b8" : "#ffffff";
  // Núcleo: faixa estreita junto à borda externa.
  const core = [];
  for (let i = 0; i <= n; i++)
    core.push({
      x: outer[i].x + (inner[n - i].x - outer[i].x) * 0.35,
      z: outer[i].z + (inner[n - i].z - outer[i].z) * 0.35,
    });
  poly(ctx, [...outer, ...core.reverse()]);
  ctx.fill();
  ctx.restore();
}

// Faíscas, gotas e o risco do corte sobre o alvo.
function burst(ctx, project, e, t, local) {
  const age = t - e.at;
  if (age < 0 || age > 0.45) return;
  const lift = H * (e.hero ? 1.2 : 1.0);
  const p = project(e, lift);
  if (!p.visible) return;
  const dx = e.x - e.ax,
    dz = e.z - e.az,
    d = Math.hypot(dx, dz) || 1;
  const away = project({ x: e.x + (dx / d) * 2, z: e.z + (dz / d) * 2 }, lift);
  const ux = (away.x - p.x) / (Math.hypot(away.x - p.x, away.z - p.z) || 1),
    uz = (away.z - p.z) / (Math.hypot(away.x - p.x, away.z - p.z) || 1);
  const k = age / 0.45,
    heavy = e.cut >= 3,
    seed = e.at * 7.31 + e.x;
  ctx.save();
  ctx.lineCap = "round";
  if (e.kind === "hit") {
    // Clarão do impacto.
    if (age < 0.09) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 1 - age / 0.09;
      ctx.fillStyle = heavy ? "#ff9a6a" : "#fff4d6";
      ctx.beginPath();
      ctx.arc(p.x, p.z, (heavy ? 22 : 15) * (0.6 + age / 0.09), 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
    // Risco do corte atravessando o alvo.
    if (local && age < 0.22) {
      const r = (heavy ? 34 : 24) * Math.min(1, age / 0.05);
      const tilt = (e.cut === 2 ? -0.6 : 0.6) + (e.cut === 4 ? 0.9 : 0);
      const cx = Math.cos(tilt),
        cz = Math.sin(tilt);
      ctx.globalAlpha = 1 - age / 0.22;
      ctx.strokeStyle = heavy ? "#ff3a2a" : "#ffffff";
      ctx.lineWidth = heavy ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x - cx * r, p.z - cz * r);
      ctx.lineTo(p.x + cx * r, p.z + cz * r);
      ctx.stroke();
      if (e.cut === 4) {
        ctx.beginPath();
        ctx.moveTo(p.x - cz * r, p.z + cx * r);
        ctx.lineTo(p.x + cz * r, p.z - cx * r);
        ctx.stroke();
      }
    }
    // Faíscas (riscos rápidos) e gotas (caem).
    const sparks = heavy ? 9 : 6,
      drops = heavy ? 10 : 6;
    for (let i = 0; i < sparks; i++) {
      const a = Math.atan2(uz, ux) + (rand(seed + i) - 0.5) * 2.2;
      const v = 60 + 120 * rand(seed + i * 3.1);
      const r0 = v * age,
        r1 = v * Math.max(0, age - 0.035);
      ctx.globalAlpha = Math.max(0, 1 - k * 2.2);
      ctx.strokeStyle = i % 2 ? "#ffe27a" : "#fffdf0";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * r1, p.z + Math.sin(a) * r1);
      ctx.lineTo(p.x + Math.cos(a) * r0, p.z + Math.sin(a) * r0);
      ctx.stroke();
    }
    for (let i = 0; i < drops; i++) {
      const a = Math.atan2(uz, ux) + (rand(seed + 40 + i) - 0.5) * 1.6;
      const v = 40 + 70 * rand(seed + 9 + i);
      const x = p.x + Math.cos(a) * v * age,
        z = p.z + Math.sin(a) * v * age + 160 * age * age;
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.fillStyle = i % 3 ? "#a4101a" : "#d4202a";
      ctx.beginPath();
      ctx.arc(x, z, (heavy ? 3.2 : 2.4) * (1 - k * 0.5), 0, TAU);
      ctx.fill();
    }
  } else {
    // Choque de lâminas: estrela azulada + anel (aparar) ou faíscas curtas (guarda).
    const parry = e.kind === "parry";
    const mid = project(
      { x: (e.x + e.ax) / 2, z: (e.z + e.az) / 2 },
      H * 1.2,
    );
    const r = (parry ? 34 : 18) * (0.4 + k);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.max(0, 1 - k * 1.4);
    ctx.strokeStyle = parry ? "#bdf3ff" : "#ffe6a0";
    ctx.lineWidth = parry ? 3 : 2;
    for (let i = 0; i < (parry ? 8 : 5); i++) {
      const a = (TAU * i) / (parry ? 8 : 5) + seed;
      ctx.beginPath();
      ctx.moveTo(mid.x + Math.cos(a) * r * 0.25, mid.z + Math.sin(a) * r * 0.25);
      ctx.lineTo(mid.x + Math.cos(a) * r, mid.z + Math.sin(a) * r);
      ctx.stroke();
    }
    if (parry) {
      ctx.beginPath();
      ctx.arc(mid.x, mid.z, r * 1.2, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Rastro da esquiva: imagens-fantasma ao longo do caminho e poeira na saída.
// Usa o relógio do jogo: na câmera lenta o rastro dura mais.
const LIFE = 0.32;
function dodgeTrail(ctx, project, h, t) {
  const r = h.roll;
  if (r && t >= r.at) {
    const last = ghosts.at(-1);
    if (!last || t - last.t > 0.03 || t < last.t)
      ghosts.push({ x: h.x, z: h.z, t, perfect: h.perfectAt === r.at, from: { x: r.x, z: r.z } });
  }
  while (ghosts.length && (t - ghosts[0].t > LIFE || t < ghosts[0].t)) ghosts.shift();
  if (!ghosts.length) return;
  ctx.save();
  ctx.lineCap = "round";
  for (const g of ghosts) {
    // O fantasma colado ao corpo só cobriria o herói.
    if (Math.hypot(g.x - h.x, g.z - h.z) < 0.9) continue;
    const k = (t - g.t) / LIFE;
    const foot = project(g, 0.25),
      head = project(g, H * 2.1);
    if (!foot.visible) continue;
    ctx.globalAlpha = 0.42 * (1 - k);
    ctx.strokeStyle = g.perfect ? "#7ff8ff" : "#cfe9ff";
    ctx.lineWidth = 16 * (1 - k * 0.4);
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.z);
    ctx.lineTo(head.x, head.z);
    ctx.stroke();
  }
  // Poeira levantada no ponto de partida.
  const g0 = ghosts[0],
    age = Math.min(1, (t - g0.t) / LIFE);
  const base = project(g0.from, 0.2);
  if (base.visible)
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i - 2) * 0.45;
      ctx.globalAlpha = 0.35 * (1 - age);
      ctx.fillStyle = "#c9b58e";
      ctx.beginPath();
      ctx.arc(
        base.x + Math.cos(a) * 18 * age * (1 + i * 0.2),
        base.z - 6 * age + Math.sin(a) * 4,
        5 + 8 * age,
        0,
        TAU,
      );
      ctx.fill();
    }
  ctx.restore();
}

// Estrelas girando sobre quem ficou desequilibrado.
function dazed(ctx, project, u, t) {
  if (!(u.staggered != null && u.stun > t && t - u.staggered < 1.2)) return;
  const top = project(u, H * (u.kind === "hero" ? 2.6 : 2.25));
  if (!top.visible) return;
  ctx.save();
  ctx.fillStyle = "#ffe36b";
  ctx.strokeStyle = "#3a2a08";
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const a = t * 6 + (TAU * i) / 3;
    const x = top.x + Math.cos(a) * 11,
      z = top.z + Math.sin(a) * 3.5;
    ctx.beginPath();
    for (let j = 0; j < 10; j++) {
      const r = j % 2 ? 1.6 : 4;
      ctx.lineTo(x + Math.cos((j * Math.PI) / 5) * r, z + Math.sin((j * Math.PI) / 5) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// Camada 2D completa (chamada pela view depois dos efeitos de magia).
export function drawBlade(ctx, project, s, t, hero, seen, realNow) {
  for (const e of s.slashes || []) {
    const local = hero && e.team === hero.team;
    if (!local && !seen(e)) continue;
    burst(ctx, project, e, t, local);
  }
  if (hero) {
    dodgeTrail(ctx, project, hero, t);
    crescent(ctx, project, hero, t);
  }
  for (const u of s.units)
    if (u.hp > 0 && u.staggered != null && seen(u)) dazed(ctx, project, u, t);
}

// Rótulo da série de acertos (null quando some).
export function chainLabel(f, t) {
  const c = f?.chain;
  if (!c || c.n < 2 || t - c.at > LAMINA.serie.janela) return null;
  let title = "";
  for (const [n, name] of LAMINA.serie.titulos) if (c.n >= n) title = name;
  return { n: c.n, title, fresh: t - c.at < 0.2 };
}
