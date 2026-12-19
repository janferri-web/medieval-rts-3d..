/**
 * General Silencioso — lógica (IA) do chefe. Só decide e move; a aparência fica em view.js e nos
 * clipes `gn*`. Usa os sistemas comuns da simulação através de `api`.
 *
 * Estados próprios:
 *   enter → intro → circle (passos calmos, a mão no cabo) ⇄ approach → attack (saque → cortes)
 *   stance (postura de saque: espera e corta quem entra na zona) · sheath (devolve a lâmina: aberto)
 *   deflect (apara com a lâmina e volta, ou devolve na hora) · iai / final (saque que atravessa)
 *   flash (corte à distância) · leap / backleap (saltos) · phase (entrada da fase 2) · recover
 * As reações comuns (hit, stagger, parried, broken, frozen, shocked, issenHeld, executed, dead)
 * ficam com a simulação: o cérebro devolve `false` nelas.
 */
import { GENERAL as N } from './config.js';
import { startStrike, runStrike } from '../nevoa/brain.js';

const D2R = Math.PI / 180;
const MY_STATES = new Set(['enter', 'intro', 'circle', 'idle', 'approach', 'attack', 'stance', 'sheath', 'deflect', 'iai', 'final', 'flash', 'leap', 'backleap', 'phase', 'recover']);
/** de onde ele apara/corta flechas (livre e de frente) */
const GUARD_STATES = new Set(['circle', 'idle', 'approach', 'recover', 'stance', 'deflect', 'phase']);

const pickRange = (w, [a, b]) => a + w.rand() * (b - a);
const speedK = (e) => (e.gn?.phase === 2 ? N.phase2.speed : 1);

function init(w, e) {
  e.gn = {
    phase: 1,
    cd: { stance: 1.0, iai: 3.0, flash: 2.0, leap: 4.0, final: 4.0, any: N.think.firstDelay },
    thinkT: N.think.firstDelay,
    read: 0,
    readT: 0,
    cutT: 0, // última flecha cortada
    lastHp: e.hp,
    prev: e.state,
    hits: [],
    waves: 0,
  };
}

function useCd(e, k, scale = 1) {
  const C = { stance: N.stance.cd, iai: N.iai.cd, flash: N.flash.cd, leap: N.leap.cd, final: N.final.cd }[k];
  e.gn.cd[k] = C * scale;
  e.gn.cd.any = N.globalCd;
}

/** leitura do adversário: sobe a cada choque */
function readUp(w, e, n = 1) {
  const g = e.gn;
  const before = g.read;
  g.read = Math.min(N.read.max, g.read + n);
  g.readT = N.read.decay;
  if (before < N.read.max && g.read >= N.read.max) w.events.push({ type: 'gnRead', who: e.id, x: e.x, z: e.z });
}

const front = (e, dirYaw, arcDeg) => Math.abs(wrapA(e.yaw - (dirYaw + Math.PI))) < arcDeg * D2R;
function wrapA(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ------------------------------------------------------------------------------- defesa
/**
 * Golpe do jogador chegando nele (chamado pela simulação antes do dano). Devolve true quando a
 * lâmina aparou (sem dano). Postura de saque: apara de frente e devolve o saque na hora.
 */
export function swordGuard(w, e, m, dirYaw, api) {
  if (!e.gn) init(w, e);
  const G = N.guard, g = e.gn;
  const p = w.player;
  const isFront = front(e, dirYaw, G.arc);
  if (!GUARD_STATES.has(e.state)) return false;
  if (!isFront) {
    // pego pelas costas na postura: o golpe entra e ele salta para longe (o cérebro cuida disso)
    if (e.state === 'stance') g.exposed = true;
    return false;
  }
  if (m.unblockable) return false;
  // chute (fora da postura): abre a guarda dele — cambaleia (o dano e a postura do chute seguem)
  if (m.kick && e.state !== 'stance') {
    api.setState(e, 'stagger');
    e.hitHeavy = true;
    e.move = null;
    e.red = e.glint = false;
    w.events.push({ type: 'gnGuardKicked', who: e.id, x: e.x, z: e.z });
    return false;
  }
  const heavy = !!(m.heavy || m.guardBreak);
  let chance;
  if (e.state === 'stance' || e.state === 'phase') chance = 1;
  else if (heavy) chance = G.heavy + g.read * 0.08;
  else chance = G.light + g.read * G.perRead;
  if (w.rand() >= chance * w.diff.react) return false;
  // aparou: a lâmina sai da bainha, choca e volta; a postura dele sente um pouco (mais nos pesados)
  e.posture += (m.post ?? 10) * (heavy ? G.heavyPost : G.post);
  e.postureDelay = 1.0;
  e.yaw = dirYaw + Math.PI;
  api.knock(e, dirYaw, heavy ? 0.6 : 0.25);
  api.knock(p, dirYaw + Math.PI, heavy ? 0.6 : 0.4);
  w.hitstop = Math.max(w.hitstop, 0.06);
  const fromStance = e.state === 'stance' || e.state === 'phase';
  w.events.push({ type: 'gnDeflect', who: e.id, by: p.id, x: (p.x + e.x) / 2, y: 1.2, z: (p.z + e.z) / 2, dir: dirYaw, heavy, stance: fromStance });
  readUp(w, e);
  if (e.posture >= e.maxPosture) {
    e.posture = e.maxPosture - 1;
    api.setState(e, 'stagger');
    e.hitHeavy = true;
    return true;
  }
  const riposte = fromStance || (g.deflects ?? 0) >= 1 || w.rand() < (G.riposte + g.read * G.riposteRead) * w.diff.react;
  g.deflects = e.state === 'deflect' ? (g.deflects ?? 0) + 1 : 1;
  api.setState(e, 'deflect');
  e.move = null;
  e.red = e.glint = false;
  e.vx = e.vz = 0;
  g.riposte = riposte ? (fromStance ? 'counter' : 'riposte') : null;
  return true;
}

/** Flecha chegando de frente: corta no ar (com intervalo; na postura, sempre). */
export function cutArrow(w, e, a, dirYaw, strong, api) {
  if (!e.gn) init(w, e);
  const C = N.arrowCut, g = e.gn;
  if (!GUARD_STATES.has(e.state) || !front(e, dirYaw, C.arc)) return false;
  if (w.t - g.cutT < C.gap) return false;
  const stance = e.state === 'stance';
  if (!stance && w.rand() >= (C.chance + g.read * 0.1) * w.diff.react) return false;
  g.cutT = w.t;
  if (strong) {
    e.posture += a.post * 0.6;
    e.postureDelay = 1.0;
  }
  w.events.push({ type: 'gnArrowCut', who: e.id, id: a.id, x: a.x, y: a.y, z: a.z, dir: dirYaw, strong });
  if (!stance) {
    api.setState(e, 'deflect');
    e.move = null;
    e.vx = e.vz = 0;
    g.riposte = null;
  }
  e.yaw = dirYaw + Math.PI;
  return true;
}

// ------------------------------------------------------------------------------- ataques
function startCombo(w, e, api) {
  const g = e.gn;
  const opts = N.combos.map((c, i) => [c, i === 3 ? (g.read >= 1 || g.phase === 2 ? 1.2 : 0.2) : i === 2 ? 1.2 : 2]);
  let r = w.rand() * opts.reduce((s, o) => s + o[1], 0);
  const keys = (opts.find((o) => (r -= o[1]) <= 0) ?? opts[0])[0];
  e.combo = keys.map((k) => N.strikes[k]);
  e.comboIdx = 0;
  startStrike(w, e, e.combo[0], api, { speed: speedK(e), combo: true });
}

function nextStrike(w, e, api) {
  let def = e.combo[e.comboIdx];
  // às vezes segura o último golpe um instante (finta)
  if (e.comboIdx === e.combo.length - 1 && e.combo.length > 1 && w.rand() < N.feint) def = { ...def, wind: def.wind + 0.25 };
  startStrike(w, e, def, api, { speed: speedK(e), combo: true });
}

function sheathe(w, e, api, dur = N.sheath.dur) {
  api.setState(e, 'sheath');
  e.sheathT = dur;
  e.clicked = false;
  e.move = null;
  e.combo = null;
  e.red = e.glint = false;
  w.events.push({ type: 'gnSheath', who: e.id, dur });
}

function startStance(w, e, api) {
  useCd(e, 'stance');
  api.setState(e, 'stance');
  e.stanceT = pickRange(w, N.stance.hold) * (e.gn.phase === 2 ? N.phase2.stanceK : 1);
  e.vx = e.vz = 0;
  e.move = null;
  e.red = e.glint = false;
  w.events.push({ type: 'gnStance', who: e.id, x: e.x, z: e.z, zone: N.stance.zone });
}

function startFlash(w, e, api) {
  useCd(e, 'flash');
  api.setState(e, 'flash');
  e.flash = { fired: false };
  e.vx = e.vz = 0;
  w.events.push({ type: 'gnFlashWind', who: e.id, x: e.x, z: e.z, t: N.flash.wind });
}

function fireFlash(w, e) {
  const F = N.flash;
  const n = e.gn.phase === 2 ? 3 : 1;
  w.gnWaves ??= [];
  for (let i = 0; i < n; i++) {
    const yaw = e.yaw + (i - (n - 1) / 2) * F.fan * D2R;
    const s = { id: w.nextArrow++, owner: e.id, x: e.x + Math.sin(yaw) * 0.9, z: e.z + Math.cos(yaw) * 0.9, yaw, speed: F.speed, width: F.width, len: F.len, dmg: F.dmg, travel: 0, hit: false, t: 0 };
    w.gnWaves.push(s);
    w.events.push({ type: 'gnFlash', who: e.id, id: s.id, x: s.x, z: s.z, yaw });
  }
}

/** Saque que atravessa (um passe) ou o Saque Final (vários, em zigue-zague). */
function startIai(w, e, api, final = false) {
  useCd(e, final ? 'final' : 'iai');
  if (final) e.gn.cd.iai = Math.max(e.gn.cd.iai, 3);
  api.setState(e, final ? 'final' : 'iai');
  const wind = (final ? N.final.wind : N.iai.wind) * speedK(e);
  e.iai = { phase: 'wind', windT: wind, passes: final ? N.final.passes : 1, i: 0, marks: 0, checked: false, final };
  e.vx = e.vz = 0;
  e.move = null;
  e.red = true;
  w.events.push({ type: final ? 'gnFinalWind' : 'gnIaiWind', who: e.id, x: e.x, z: e.z, t: wind });
}

function beginPass(w, e, api) {
  const k = e.iai, p = w.player;
  // Saque Final: cada travessia entra de um ângulo diferente (zigue-zague)
  const zig = k.final ? (k.i % 2 ? -1 : 1) * 22 * D2R * (k.i > 0 ? 1 : 0) : 0;
  const yaw = api.yawTo(e, p) + zig;
  const d = Math.sqrt(api.dist2(e, p));
  k.yaw = yaw;
  k.left = Math.min(N.iai.maxDist, d) + N.iai.past;
  k.checked = false;
  k.phase = 'dash';
  e.yaw = yaw;
  e.ghost = true;
  w.events.push({ type: 'gnDash', who: e.id, x: e.x, z: e.z, yaw, n: k.i, final: k.final });
}

/** distância do ponto P ao segmento AB (no chão) */
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function runIai(w, e, dt, api) {
  const k = e.iai, p = w.player, I = N.iai;
  if (k.phase === 'wind') {
    api.damp(e, dt, 16);
    if (e.st < k.windT * 0.8) e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 10 * dt);
    if (e.st >= k.windT) beginPass(w, e, api);
    return;
  }
  if (k.phase === 'dash') {
    const step = Math.min(k.left, I.speed * dt);
    const ax = e.x, az = e.z;
    api.slide(w, e, Math.sin(k.yaw) * step, Math.cos(k.yaw) * step);
    const moved = Math.hypot(e.x - ax, e.z - az);
    k.left -= step;
    e.vx = e.vz = 0;
    // passou pelo adversário: o corte fica marcado (chega no clique); esquiva/abaixar escapam
    if (!k.checked && p.alive && segDist(p.x, p.z, ax, az, e.x, e.z) <= I.width + p.radius) {
      k.checked = true;
      if (p.y - e.y > 0.9) w.events.push({ type: 'enemyWhiff', who: e.id, jumped: true });
      else if (p.iframes > 0) api.enemyHitsPlayer(w, e, { dmg: I.dmg, red: true });
      else {
        k.marks++;
        w.events.push({ type: 'gnMarked', who: p.id, by: e.id, x: p.x, y: 1.1, z: p.z, yaw: k.yaw, n: k.marks });
      }
    }
    if (k.left <= 1e-4 || moved < step * 0.3) {
      if (!k.checked) w.events.push({ type: 'enemyWhiff', who: e.id });
      k.i++;
      e.ghost = false;
      if (k.i < k.passes) {
        k.phase = 'turn';
        k.turnT = N.final.gap;
      } else {
        k.phase = 'after';
        k.afterT = I.after;
        w.events.push({ type: 'gnPassEnd', who: e.id, x: e.x, z: e.z, yaw: k.yaw });
      }
      e.st = 0;
    }
    return;
  }
  if (k.phase === 'turn') {
    api.damp(e, dt, 20);
    e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 18 * dt);
    if (e.st >= k.turnT) {
      e.st = 0;
      beginPass(w, e, api);
    }
    return;
  }
  if (k.phase === 'after') {
    // parado de costas, lâmina ainda fora (resíduo do corte)
    api.damp(e, dt, 18);
    if (e.st >= k.afterT) {
      k.phase = 'sheath';
      e.st = 0;
      e.red = false;
      w.events.push({ type: 'gnSheath', who: e.id, dur: k.final ? N.final.sheath : I.sheath });
    }
    return;
  }
  if (k.phase === 'sheath') {
    api.damp(e, dt, 18);
    const dur = k.final ? N.final.sheath : I.sheath;
    if (e.st >= dur) {
      w.events.push({ type: 'gnClick', who: e.id, x: e.x, z: e.z, marks: k.marks, final: k.final });
      if (k.marks && p.alive) {
        const dmg = k.final ? N.final.dmg * k.marks : I.dmg;
        w.events.push({ type: 'gnCutLands', who: p.id, by: e.id, x: p.x, z: p.z, n: k.marks, final: k.final });
        api.enemyHitsPlayer(w, e, { dmg, red: true, knock: true, sure: true });
      }
      e.iai = null;
      api.setState(e, 'recover');
      e.recoverT = 0.45;
      e.gn.thinkT = pickRange(w, N.think.every) * 0.5;
    }
  }
}

function startLeap(w, e, api, back = false) {
  if (!back) useCd(e, 'leap');
  api.setState(e, back ? 'backleap' : 'leap');
  const p = w.player;
  const L = N.leap;
  let tx, tz;
  if (back) {
    const a = api.yawTo(p, e) + (w.rand() - 0.5) * 0.7;
    tx = e.x + Math.sin(a) * L.back.dist;
    tz = e.z + Math.cos(a) * L.back.dist;
  } else {
    // cai logo à frente do adversário
    const a = api.yawTo(e, p);
    const d = Math.sqrt(api.dist2(e, p));
    const l = Math.max(0, d - 1.1);
    tx = e.x + Math.sin(a) * l;
    tz = e.z + Math.cos(a) * l;
  }
  e.leap = { phase: back ? 'air' : 'wind', x0: e.x, z0: e.z, tx, tz, air: back ? L.back.air : L.air, h: back ? L.back.h : L.h, back, done: false };
  e.vx = e.vz = 0;
  e.move = null;
  e.red = e.glint = false;
  e.airborne = true;
  w.events.push({ type: back ? 'gnBackleap' : 'gnLeapWind', who: e.id, x: e.x, z: e.z });
}

function runLeap(w, e, dt, api) {
  const k = e.leap, p = w.player, L = N.leap;
  if (k.phase === 'wind') {
    api.damp(e, dt, 18);
    e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 10 * dt);
    if (e.st >= L.wind) {
      // mira de novo na saída (o salto é rápido)
      const a = api.yawTo(e, p);
      const d = Math.sqrt(api.dist2(e, p));
      const l = Math.min(L.maxDist, Math.max(0, d - 1.1));
      k.x0 = e.x; k.z0 = e.z;
      k.tx = e.x + Math.sin(a) * l;
      k.tz = e.z + Math.cos(a) * l;
      k.phase = 'air';
      e.st = 0;
      w.events.push({ type: 'gnLeap', who: e.id, x: e.x, z: e.z });
    }
    return;
  }
  if (k.phase === 'air') {
    const u = Math.min(1, e.st / k.air);
    const ux = k.x0 + (k.tx - k.x0) * u, uz = k.z0 + (k.tz - k.z0) * u;
    api.slide(w, e, ux - e.x, uz - e.z);
    e.y = 4 * k.h * u * (1 - u);
    e.vx = e.vz = 0;
    if (!k.back) e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 4 * dt);
    else e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 8 * dt);
    if (u >= 1) {
      e.y = 0;
      e.airborne = false;
      w.events.push({ type: 'gnLand', who: e.id, x: e.x, z: e.z, back: k.back });
      if (k.back) {
        e.leap = null;
        afterBackleap(w, e, api);
        return;
      }
      k.phase = 'cut';
      e.st = 0;
      // corte da descida: área à frente do pouso
      const ix = e.x + Math.sin(e.yaw) * 0.9, iz = e.z + Math.cos(e.yaw) * 0.9;
      const dp = Math.hypot(p.x - ix, p.z - iz);
      const rel = Math.abs(wrapA(api.yawTo(e, p) - e.yaw)) / D2R;
      w.events.push({ type: 'gnLeapCut', who: e.id, x: ix, z: iz, r: L.r });
      if (p.alive && dp <= L.r + p.radius && (rel <= L.arc / 2 || dp < 1.2) && p.y < 1.0) api.enemyHitsPlayer(w, e, { dmg: L.dmg, knock: true });
      else w.events.push({ type: 'enemyWhiff', who: e.id, jumped: p.y >= 1.0 });
    }
    return;
  }
  // cut: recuperação do pouso, lâmina fora
  api.damp(e, dt, 14);
  if (e.st >= L.recover) {
    e.leap = null;
    sheathe(w, e, api, 0.45);
  }
}

/** pousou do salto para trás: espera na postura, atravessa com o saque ou corta à distância */
function afterBackleap(w, e, api) {
  const p = w.player, A = N.afterBackleap;
  const d = Math.sqrt(api.dist2(e, p));
  const opts = [['stance', A.stance]];
  if (e.gn.cd.iai <= 0 && d >= N.iai.minDist && d <= N.iai.maxDist) opts.push(['iai', A.iai]);
  if (e.gn.cd.flash <= 0 && d >= N.flash.minDist - 1) opts.push(['flash', A.flash]);
  if (e.gn.cd.leap <= 0 && d >= 3) opts.push(['leap', A.leap]);
  let r = w.rand() * opts.reduce((s, o) => s + o[1], 0);
  const pick = (opts.find((o) => (r -= o[1]) <= 0) ?? opts[0])[0];
  if (pick === 'iai') startIai(w, e, api);
  else if (pick === 'flash') startFlash(w, e, api);
  else if (pick === 'leap') startLeap(w, e, api);
  else {
    startStance(w, e, api);
    e.gn.cd.stance = N.stance.cd;
  }
}

function startPhase2(w, e, api) {
  e.gn.phase = 2;
  e.gn.cd.final = 1.5;
  api.setState(e, 'phase');
  e.vx = e.vz = 0;
  e.move = null;
  e.combo = null;
  e.red = e.glint = false;
  w.events.push({ type: 'gnPhase2', who: e.id, x: e.x, z: e.z });
}

// ------------------------------------------------------------------------------- decisão
function think(w, e, d, api) {
  const p = w.player;
  const T = N.think;
  const g = e.gn;
  const cd = g.cd;
  const ready = (k) => cd[k] <= 0 && cd.any <= 0;
  const archer = p.weapon === 'bow';
  const reach = T.near + p.radius + e.radius;
  const opts = [];
  if (d <= reach) {
    opts.push(['combo', 4]);
    if (ready('stance')) opts.push(['stance', 1.8]);
    opts.push(['backleap', 0.9 + 0.3 * g.read]);
  } else if (d <= T.far) {
    opts.push(['approach', 2.2]);
    if (ready('stance') && d >= N.stance.minDist) opts.push(['stance', archer ? 0.8 : 3]);
    if (ready('iai') && d >= N.iai.minDist) opts.push(['iai', archer ? 3.5 : 2.4]);
    if (ready('leap') && d >= N.leap.minDist && d <= N.leap.maxDist) opts.push(['leap', 1.4]);
    if (ready('flash') && d >= N.flash.minDist) opts.push(['flash', archer ? 3 : 1.2]);
  } else {
    opts.push(['approach', 2]);
    if (ready('flash')) opts.push(['flash', archer ? 4 : 3]);
    if (ready('iai') && d <= N.iai.maxDist) opts.push(['iai', 2]);
  }
  if (g.phase === 2 && ready('final') && d >= N.final.minDist && d <= N.final.maxDist) opts.push(['final', 2.6]);
  let r = w.rand() * opts.reduce((s, o) => s + o[1], 0);
  const pick = (opts.find((o) => (r -= o[1]) <= 0) ?? opts[0])[0];
  switch (pick) {
    case 'combo':
      startCombo(w, e, api);
      break;
    case 'approach':
      api.setState(e, 'approach');
      break;
    case 'stance':
      startStance(w, e, api);
      break;
    case 'backleap':
      startLeap(w, e, api, true);
      break;
    case 'iai':
      startIai(w, e, api);
      break;
    case 'final':
      startIai(w, e, api, true);
      break;
    case 'leap':
      startLeap(w, e, api);
      break;
    case 'flash':
      startFlash(w, e, api);
      break;
  }
}

// ------------------------------------------------------------------------------- cérebro
export function generalBrain(w, e, dt, api, d, toP) {
  if (!e.gn) init(w, e);
  const p = w.player;
  const g = e.gn;
  for (const k in g.cd) if (g.cd[k] > 0) g.cd[k] -= dt;
  if (g.thinkT > 0) g.thinkT -= dt;
  if (g.readT > 0 && (g.readT -= dt) <= 0 && g.read > 0) {
    g.read--;
    g.readT = N.read.decay;
  }
  // golpe pesado limpo ou postura quebrada: a leitura cai (o adversário o surpreendeu)
  const took = e.hp < g.lastHp;
  if (took) g.hits.push(w.t);
  if (took && (e.state === 'stagger' || e.state === 'broken' || (e.state === 'hit' && e.hitHeavy)) && g.read > 0 && w.t - (g.readDropT ?? -9) > 1.5) {
    g.read--;
    g.readDropT = w.t;
  }
  g.lastHp = e.hp;
  g.hits = g.hits.filter((t) => w.t - t < 1.8);
  const prev = g.prev;
  g.prev = e.state;
  // aparado pelo adversário: aprende o ritmo dele
  if (e.state === 'parried' && prev !== 'parried') readUp(w, e);
  // estados de reação ao ser atingido: a espada volta à bainha sozinha (fica com a simulação)
  if (!MY_STATES.has(e.state)) {
    e.ghost = false;
    e.airborne = false;
    if (e.y > 0 && e.state !== 'dead') e.y = Math.max(0, e.y - dt * 6);
    e.iai = e.leap = e.flash = null;
    return false;
  }
  // voltou de um golpe pesado: às vezes salta para trás e retoma a postura (calma)
  if (e.state === 'circle' && (prev === 'hit' || prev === 'stagger') && p.alive) {
    if (w.rand() < N.hurt.backhop) {
      startLeap(w, e, api, true);
      return true;
    }
    g.thinkT = Math.min(g.thinkT, 0.2);
  }
  // fase 2: assim que estiver livre
  if (g.phase === 1 && e.hp <= e.maxHp * N.phase2.at && (e.state === 'circle' || e.state === 'recover' || e.state === 'approach' || e.state === 'stance')) {
    startPhase2(w, e, api);
    return true;
  }

  switch (e.state) {
    case 'enter': {
      e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
      const s = N.walk * 1.2;
      api.accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 14, dt);
      if (e.st > e.enterT || d < N.think.ring + 4) {
        api.setState(e, 'intro');
        w.events.push({ type: 'gnIntro', who: e.id, x: e.x, z: e.z });
      }
      break;
    }
    case 'intro':
      api.damp(e, dt, 10);
      e.yaw = api.turnTo(e.yaw, toP, 3 * dt);
      if (e.st >= N.intro) api.setState(e, 'circle');
      break;
    case 'idle':
    case 'circle': {
      e.yaw = api.turnTo(e.yaw, toP, 6 * dt);
      if ((e.circleT -= dt) <= 0) {
        e.circleT = 1.6 + w.rand() * 1.8;
        e.circleDir = w.rand() < 0.5 ? -1 : 1;
      }
      const ring = N.think.ring;
      const radial = api.clamp((d - ring) * 0.9, -0.6, 1);
      const tx = Math.sin(toP) * radial + Math.cos(toP) * e.circleDir * 0.5;
      const tz = Math.cos(toP) * radial - Math.sin(toP) * e.circleDir * 0.5;
      const l = Math.hypot(tx, tz) || 1;
      const s = N.walk * Math.min(1, l) * 0.85;
      api.accelerate(e, (tx / l) * s, (tz / l) * s, 8, dt);
      if (!p.alive) api.damp(e, dt, 10);
      else if (g.thinkT <= 0) {
        g.thinkT = pickRange(w, d < N.think.far ? N.think.everyNear : N.think.every);
        think(w, e, d, api);
      }
      break;
    }
    case 'approach': {
      e.yaw = api.turnTo(e.yaw, toP, 9 * dt);
      const reach = N.think.near + p.radius + e.radius;
      if (d <= reach) startCombo(w, e, api);
      else {
        // passos firmes; de longe, corrida curta e baixa
        const s = d > 6 ? N.run : N.walk * 1.9;
        api.accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 20, dt);
        if (e.st > 3.2) {
          api.setState(e, 'circle');
          g.thinkT = 0.2;
        }
      }
      break;
    }
    case 'attack': {
      const done = runStrike(w, e, dt, api);
      if (e.state !== 'attack') break;
      if (done) {
        const c = e.combo;
        if (c && e.comboIdx < c.length - 1 && p.alive && d < e.move.range + 1.8 + p.radius) {
          e.comboIdx++;
          nextStrike(w, e, api);
        } else sheathe(w, e, api);
      }
      break;
    }
    case 'sheath':
      api.damp(e, dt, 12);
      e.yaw = api.turnTo(e.yaw, toP, 2.5 * dt);
      if (!e.clicked && e.st >= e.sheathT * N.sheath.click / N.sheath.dur) {
        e.clicked = true;
        w.events.push({ type: 'gnClick', who: e.id, x: e.x, z: e.z, marks: 0 });
      }
      if (e.st >= e.sheathT) {
        if (p.alive && d < N.think.near + p.radius + e.radius && w.rand() < N.sheathHop) {
          startLeap(w, e, api, true);
          break;
        }
        api.setState(e, 'circle');
        g.thinkT = Math.min(g.thinkT, pickRange(w, N.think.everyNear));
      }
      break;
    case 'deflect':
      api.damp(e, dt, 16);
      e.yaw = api.turnTo(e.yaw, toP, 8 * dt);
      if (g.riposte && e.st >= 0.08) {
        const kind = g.riposte;
        g.riposte = null;
        g.deflects = 0;
        startStrike(w, e, kind === 'counter' ? N.counter : N.strikes.riposte, api, { speed: speedK(e) });
        w.events.push({ type: 'gnCounter', who: e.id, x: e.x, z: e.z });
      } else if (e.st >= N.guard.dur) {
        g.deflects = 0;
        sheathe(w, e, api, 0.32);
      }
      break;
    case 'stance': {
      api.damp(e, dt, 14);
      // gira devagar: rodear rápido chega às costas dele
      e.yaw = api.turnTo(e.yaw, toP, N.stance.turn * dt);
      if (g.exposed) {
        g.exposed = false;
        startLeap(w, e, api, true);
        break;
      }
      const gap = d - p.radius - e.radius;
      const facing = Math.abs(wrapA(toP - e.yaw)) < N.stance.arc * D2R;
      if (p.alive && gap <= N.stance.zone && facing && p.y < 1.4) {
        // entrou na zona: o saque sai antes do golpe dele
        startStrike(w, e, N.counter, api, { speed: speedK(e) });
        w.events.push({ type: 'gnCounter', who: e.id, x: e.x, z: e.z, zone: true });
        break;
      }
      if (e.st >= e.stanceT) {
        const ready = (k) => g.cd[k] <= 0;
        if (ready('final') && g.phase === 2 && d >= N.final.minDist && d <= N.final.maxDist) startIai(w, e, api, true);
        else if (ready('iai') && d >= N.iai.minDist && d <= N.iai.maxDist) startIai(w, e, api);
        else if (ready('flash') && d >= N.flash.minDist) startFlash(w, e, api);
        else {
          api.setState(e, 'approach');
        }
      }
      break;
    }
    case 'iai':
    case 'final':
      runIai(w, e, dt, api);
      break;
    case 'flash': {
      const F = N.flash;
      api.damp(e, dt, 16);
      const wind = F.wind * speedK(e);
      if (e.st < wind * 0.8) e.yaw = api.turnTo(e.yaw, toP, 8 * dt);
      if (!e.flash.fired && e.st >= wind) {
        e.flash.fired = true;
        fireFlash(w, e);
      }
      if (e.st >= wind + F.recover) {
        e.flash = null;
        sheathe(w, e, api, 0.45);
      }
      break;
    }
    case 'leap':
    case 'backleap':
      runLeap(w, e, dt, api);
      break;
    case 'phase':
      api.damp(e, dt, 12);
      e.yaw = api.turnTo(e.yaw, toP, 2 * dt);
      if (e.st >= N.phase2.pose) {
        api.setState(e, 'circle');
        g.thinkT = 0.2;
      }
      break;
    case 'recover':
      api.damp(e, dt, 12);
      e.yaw = api.turnTo(e.yaw, toP, 3 * dt);
      if (e.st > (e.recoverT ?? 0.35)) api.setState(e, 'circle');
      break;
  }
  return true;
}

// ------------------------------------------------------------------------------- mundo
/** Arcos de ar do corte à distância. Chamado uma vez por passo. */
export function generalWorld(w, dt, api) {
  const list = w.gnWaves;
  if (!list?.length) return;
  const p = w.player;
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    s.t += dt;
    const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
    const px = s.x, pz = s.z;
    const step = s.speed * dt;
    s.x += dx * step;
    s.z += dz * step;
    s.travel += step;
    let end = s.travel >= s.len || Math.hypot(s.x, s.z) > w.map.radius - 0.3;
    for (const o of w.map.obstacles) {
      if (o.h !== undefined && o.h < 1.0) continue;
      if (Math.hypot(s.x - o.x, s.z - o.z) < o.r + 0.3) end = true;
    }
    if (!s.hit && p.alive) {
      const rx = p.x - px, rz = p.z - pz;
      const along = rx * dx + rz * dz;
      const lat = Math.abs(rx * dz - rz * dx);
      if (along >= -0.5 && along <= step + 0.5 && lat <= s.width / 2 + p.radius) {
        s.hit = true;
        const owner = w.actors.find((a) => a.id === s.owner) ?? { id: s.owner, F: {}, posture: 0 };
        if (p.y > 1.7) w.events.push({ type: 'enemyWhiff', who: owner.id, jumped: true });
        else {
          const src = { id: owner.id, F: owner.F, x: p.x - dx, z: p.z - dz, posture: 0 };
          api.enemyHitsPlayer(w, src, { dmg: s.dmg, proj: true });
          w.events.push({ type: 'gnFlashHit', who: p.id, x: p.x, z: p.z, dir: s.yaw, id: s.id });
          end = true;
        }
      }
    }
    if (end) {
      list.splice(i, 1);
      w.events.push({ type: 'gnFlashEnd', id: s.id, x: s.x, z: s.z, yaw: s.yaw });
    }
  }
}

/** O chefe caiu: os arcos em voo se desfazem. */
export function generalDeath(w, e) {
  if (w.gnWaves) w.gnWaves = w.gnWaves.filter((s) => s.owner !== e.id);
  e.ghost = false;
  e.airborne = false;
}

/** Força uma ação (testes e depuração): combo, stance, iai, final, flash, leap, backleap, phase2. */
export function generalAction(w, e, kind, api) {
  if (!e.gn) init(w, e);
  e.gn.thinkT = 99;
  if (kind === 'combo') return startCombo(w, e, api);
  if (kind === 'stance') return startStance(w, e, api);
  if (kind === 'iai') return startIai(w, e, api);
  if (kind === 'final') {
    e.gn.phase = 2;
    return startIai(w, e, api, true);
  }
  if (kind === 'flash') return startFlash(w, e, api);
  if (kind === 'leap') return startLeap(w, e, api);
  if (kind === 'backleap') return startLeap(w, e, api, true);
  if (kind === 'phase2') return startPhase2(w, e, api);
}
