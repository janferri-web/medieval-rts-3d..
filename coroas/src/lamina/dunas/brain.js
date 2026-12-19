/**
 * Guardião das Dunas — lógica (IA) do chefe e do clone de areia. Não sabe nada de malhas: a vista
 * (view.js) desenha a areia a partir do estado guardado aqui (escudo, projéteis, mãos, casulo,
 * onda). Estados do chefe:
 *   enter → intro → circle (posicionamento calmo) · glide (desliza na areia para outro ponto)
 *   shield (forma → sustenta → desaba) · blast (prepara → 3 pares) · coffin (prepara → mãos → fecha
 *   → [captura → casulo → pausa → funeral → solta]) · tsunami (prepara → onda) · conjure (clone)
 *   · surge (ataque normal: pequena onda de areia até o oponente)
 *   · recover (abertura depois de cada habilidade)
 * Defesa automática (autoGuard): a areia intercepta golpes e flechas enquanto houver areia no
 * medidor e ele não estiver numa recuperação.
 * Reações (hit, stagger, broken, frozen, ...) ficam com a simulação comum (devolve false).
 */
import { DUNAS as N } from './config.js';
import { startStrike, runStrike, burstClone } from '../nevoa/brain.js';

const D2R = Math.PI / 180;
const ABILITY_STATES = new Set(['shield', 'blast', 'coffin', 'tsunami', 'conjure', 'surge']);
/** estados em que a areia não o protege (a abertura depois dos ataques e as reações) */
const OPEN_STATES = new Set(['recover', 'stagger', 'hit', 'broken', 'executed', 'issenHeld', 'frozen', 'shocked', 'parried', 'dead']);
const MY_STATES = new Set(['enter', 'intro', 'circle', 'idle', 'approach', 'glide', 'recover', ...ABILITY_STATES]);
const pickRange = (w, [a, b]) => a + w.rand() * (b - a);

function init(w, e) {
  e.du = {
    cd: { shield: 1, blast: 2.5, coffin: 6, tsunami: 9, clone: 7, surge: 0.5, any: N.think.firstDelay },
    thinkT: N.think.firstDelay, seenArrows: new Set(),
    guard: { v: N.guard.max, t: 0, broken: 0 },
  };
}
const cdK = (e) => (e.hp < e.maxHp * N.lowHp.at ? N.lowHp.cdK : 1);
function useCd(e, k) {
  e.du.cd[k] = N[k].cd * cdK(e);
  e.du.cd.any = N[k].any ?? N.globalCd;
}

// ------------------------------------------------------------------------------- defesa automática
/** A areia está de prontidão (pode interceptar agora)? */
export function guardReady(e) {
  const g = e.du?.guard;
  return !!g && e.alive && g.broken <= 0 && g.v > 0 && !OPEN_STATES.has(e.state);
}
/**
 * Golpe ou flecha chegando no chefe: a areia intercepta? Gasta areia; esgotada, ela cai, ele
 * cambaleia e fica aberto. Devolve true se bloqueou (o golpe não causa dano).
 */
export function autoGuard(w, e, kind, dirYaw, y, api) {
  if (!e.du) init(w, e);
  if (!guardReady(e)) return false;
  const G = N.guard, g = e.du.guard;
  g.v -= G.cost[kind] ?? G.cost.light;
  g.t = G.delay;
  const ang = dirYaw + Math.PI; // de onde veio o golpe (visto do chefe)
  const x = e.x + Math.sin(ang) * 0.85, z = e.z + Math.cos(ang) * 0.85;
  w.events.push({ type: 'duAutoGuard', who: e.id, x, y, z, dir: dirYaw, ang, kind, k: Math.max(0, g.v) / G.max });
  if (g.v <= 0) {
    g.v = 0;
    g.broken = G.breakT;
    cancelAbility(w, e, api);
    api.setState(e, 'stagger');
    e.hitHeavy = true;
    api.knock(e, dirYaw, 0.8);
    w.events.push({ type: 'duGuardBreak', who: e.id, x: e.x, z: e.z, t: G.breakT });
  }
  return true;
}
function guardTick(w, e, dt) {
  const G = N.guard, g = e.du.guard;
  if (g.broken > 0) {
    g.broken -= dt;
    if (g.broken <= 0) {
      g.v = G.max * G.refill;
      w.events.push({ type: 'duGuardReform', who: e.id, x: e.x, z: e.z });
    }
    return;
  }
  if (g.t > 0) g.t -= dt;
  else g.v = Math.min(G.max, g.v + G.regen * dt);
}

// ------------------------------------------------------------------------------- ataque normal
function startSurge(w, e, api) {
  useCd(e, 'surge');
  api.setState(e, 'surge');
  e.vx = e.vz = 0;
  e.surge = { launched: false };
  w.events.push({ type: 'duSurgeWind', who: e.id, x: e.x, z: e.z, t: N.surge.wind });
}
function launchSurge(w, e) {
  const S = N.surge, p = w.player;
  const d = Math.hypot(p.x - e.x, p.z - e.z);
  const s = {
    id: w.nextArrow++, owner: e.id, kind: 'surge', x: e.x + Math.sin(e.yaw) * 0.7, z: e.z + Math.cos(e.yaw) * 0.7, yaw: e.yaw,
    width: S.width, speed: S.speed, len: Math.min(S.len, d + 4), height: S.height, travel: 0, t: 0, hit: false, dmg: S.dmg,
    turn: S.turn * D2R, trackUntil: S.trackUntil, depth: 0.9,
  };
  w.sand.waves.push(s);
  e.surge.launched = true;
  w.events.push({ type: 'duSurge', who: e.id, id: s.id, x: s.x, z: s.z, yaw: s.yaw, width: s.width });
}
function recover(w, e, api, t) {
  api.setState(e, 'recover');
  e.recoverT = t;
  e.du.thinkT = pickRange(w, N.think.every) * 0.5;
}

// ------------------------------------------------------------------------------- escudo
function startShield(w, e, api) {
  useCd(e, 'shield');
  api.setState(e, 'shield');
  e.vx = e.vz = 0;
  e.yaw = api.yawTo(e, w.player);
  e.shield = { yaw: e.yaw, phase: 'form', t: 0, k: 0, hits: 0, obs: [] };
  w.events.push({ type: 'duShieldForm', who: e.id, x: e.x, z: e.z, yaw: e.yaw });
}
/** Ângulo (a partir do chefe) dentro do setor da parede erguida? */
export function shieldCovers(e, ang) {
  const s = e.shield;
  if (!s || !e.shieldUp) return false;
  let d = ang - s.yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) <= (N.shield.arc / 2) * D2R;
}
/** Ponto da parede no ângulo dado (para o impacto aparecer na superfície). */
export function shieldPoint(e, ang) {
  return { x: e.x + Math.sin(ang) * N.shield.dist, z: e.z + Math.cos(ang) * N.shield.dist };
}
function shieldObstacles(w, e, on) {
  const s = e.shield;
  if (!s) return;
  if (on && !s.obs.length) {
    // a parede também barra o corpo: três colunas invisíveis ao longo do arco
    for (const k of [-0.36, 0, 0.36]) {
      const a = s.yaw + k * (N.shield.arc * D2R);
      const o = { x: e.x + Math.sin(a) * N.shield.dist, z: e.z + Math.cos(a) * N.shield.dist, r: 0.5, kind: 'sandWall', temp: e.id };
      w.map.obstacles.push(o);
      s.obs.push(o);
    }
  } else if (!on && s.obs.length) {
    w.map.obstacles = w.map.obstacles.filter((o) => !s.obs.includes(o));
    s.obs.length = 0;
  }
}
function endShield(w, e) {
  if (!e.shield) return;
  shieldObstacles(w, e, false);
  e.shieldUp = false;
  e.shield = null;
  w.events.push({ type: 'duShieldEnd', who: e.id });
}

// ------------------------------------------------------------------------------- rajada
function startBlast(w, e, api) {
  useCd(e, 'blast');
  api.setState(e, 'blast');
  e.vx = e.vz = 0;
  e.blast = { fired: 0 };
  w.events.push({ type: 'duBlastWind', who: e.id, x: e.x, z: e.z, t: N.blast.wind });
}
/** Onde cada um dos 6 projéteis espera, em arco atrás dos ombros (espaço do chefe). */
export function blastSlot(i) {
  const a = (-70 + (i * 140) / 5) * D2R;
  return { lx: Math.sin(a) * 1.05, ly: 1.75 + Math.cos(a) * 0.55, lz: -0.45 };
}
function slotWorld(e, i) {
  const s = blastSlot(i);
  const c = Math.cos(e.yaw), sn = Math.sin(e.yaw);
  return { x: e.x + s.lx * c + s.lz * sn, y: (e.y ?? 0) + s.ly * (e.F.scale ?? 1), z: e.z - s.lx * sn + s.lz * c };
}
function firePair(w, e, k) {
  const B = N.blast;
  const p = w.player;
  // pares de fora para dentro: (0,5), (1,4), (2,3)
  for (const i of [k, 5 - k]) {
    const o = slotWorld(e, i);
    const side = i < 3 ? 1 : -1;
    // mira onde o jogador está agora, um de cada lado dele
    const tx = p.x + Math.cos(api0.yawTo(e, p)) * side * B.spread * 0.5, tz = p.z - Math.sin(api0.yawTo(e, p)) * side * B.spread * 0.5;
    const ty = (p.y ?? 0) + 1.0;
    const dx = tx - o.x, dy = ty - o.y, dz = tz - o.z, l = Math.hypot(dx, dy, dz) || 1;
    const s = { id: w.nextArrow++, owner: e.id, x: o.x, y: o.y, z: o.z, vx: (dx / l) * B.speed, vy: (dy / l) * B.speed, vz: (dz / l) * B.speed, r: B.radius, dmg: B.dmg, travel: 0, slot: i };
    w.sand.shots.push(s);
    w.events.push({ type: 'duBlastFire', who: e.id, id: s.id, slot: i, x: o.x, y: o.y, z: o.z });
  }
}
let api0 = null;

// ------------------------------------------------------------------------------- caixão
function startCoffin(w, e, api) {
  useCd(e, 'coffin');
  api.setState(e, 'coffin');
  e.vx = e.vz = 0;
  e.coffin = { phase: 'wind' };
  w.events.push({ type: 'duCoffinWind', who: e.id, x: e.x, z: e.z, t: N.coffin.wind });
}
function launchHands(w, e) {
  const p = w.player;
  const C = N.coffin;
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
  const sx = Math.cos(e.yaw), sz = -Math.sin(e.yaw);
  e.coffin = {
    phase: 'travel', t: 0, tx: p.x, tz: p.z,
    from: [-1, 1].map((sd) => ({ x: e.x + fx * 0.8 + sx * sd * 0.7, z: e.z + fz * 0.8 + sz * sd * 0.7 })),
    dur: Math.max(0.5, Math.hypot(p.x - e.x, p.z - e.z) / C.speed),
  };
  w.sand.hands = { owner: e.id, ...handsPose(e), closed: 0, k: 0 };
  w.events.push({ type: 'duHands', who: e.id, x: p.x, z: p.z });
}
/** Posição das duas mãos (e o ponto alvo) conforme a fase do caixão. */
function handsPose(e) {
  const c = e.coffin;
  const C = N.coffin;
  const dx = c.tx - e.x, dz = c.tz - e.z, l = Math.hypot(dx, dz) || 1;
  const sx = dz / l, sz = -dx / l; // lado
  const u = c.phase === 'travel' ? Math.min(1, c.t / c.dur) : 1;
  const close = c.phase === 'close' ? Math.min(1, c.t / C.close) : c.phase === 'travel' ? 0 : 1;
  const out = [];
  [-1, 1].forEach((sd, i) => {
    const S = c.from[i];
    const off = 1.0 - 0.75 * close; // de cada lado do alvo, fechando
    const E = { x: c.tx + sx * sd * off, z: c.tz + sz * sd * off };
    const M = { x: (S.x + E.x) / 2 + sx * sd * 2.4, z: (S.z + E.z) / 2 + sz * sd * 2.4 };
    const q = 1 - u;
    out.push({ x: q * q * S.x + 2 * q * u * M.x + u * u * E.x, z: q * q * S.z + 2 * q * u * M.z + u * u * E.z, sx: S.x, sz: S.z, mx: M.x, mz: M.z, u });
  });
  return { hands: out, tx: c.tx, tz: c.tz, closed: close };
}
function capture(w, e, api) {
  const p = w.player;
  const C = N.coffin;
  setPlayer(p, api, 'captured');
  p.vx = p.vz = p.kx = p.kz = 0;
  p.move = null;
  p.buffer = null;
  w.capture = { owner: e.id, x: p.x, z: p.z, t: 0, phase: 'wrap', k: 0, crushed: false };
  e.coffin.phase = 'hold';
  e.coffin.t = 0;
  w.events.push({ type: 'duCapture', who: e.id, x: p.x, z: p.z });
  void C;
}
function setPlayer(p, api, s) {
  api.setState(p, s);
}
/** Solta o jogador do casulo (fim normal, chefe interrompido, morte ou reinício). */
export function releaseCapture(w, api, crushed) {
  const c = w.capture;
  if (!c) return;
  const p = w.player;
  w.capture = null;
  if (p.state === 'captured') {
    if (p.alive) {
      api.setState(p, crushed ? 'down' : 'idle');
      p.iframes = crushed ? 1.2 : 0.4;
    }
  }
  w.events.push({ type: 'duRelease', x: c.x, z: c.z, crushed: !!crushed });
}
function endHands(w, e, miss) {
  if (w.sand.hands && w.sand.hands.owner === e.id) {
    const h = w.sand.hands;
    w.sand.hands = null;
    w.events.push({ type: miss ? 'duHandsMiss' : 'duHandsEnd', who: e.id, x: h.tx, z: h.tz });
  }
}

// ------------------------------------------------------------------------------- tsunami
function startTsunami(w, e, api) {
  useCd(e, 'tsunami');
  api.setState(e, 'tsunami');
  e.vx = e.vz = 0;
  e.tsunami = { launched: false };
  w.events.push({ type: 'duTsunamiWind', who: e.id, x: e.x, z: e.z, yaw: e.yaw, t: N.tsunami.wind, width: N.tsunami.width });
}
function launchTsunami(w, e) {
  const T = N.tsunami;
  const s = { id: w.nextArrow++, owner: e.id, x: e.x + Math.sin(e.yaw) * 1.4, z: e.z + Math.cos(e.yaw) * 1.4, yaw: e.yaw, width: T.width, speed: T.speed, len: T.len, height: T.height, travel: 0, t: 0, hit: false, dmg: T.dmg };
  w.sand.waves.push(s);
  e.tsunami.launched = true;
  w.events.push({ type: 'duTsunami', who: e.id, id: s.id, x: s.x, z: s.z, yaw: s.yaw, width: s.width });
}

// ------------------------------------------------------------------------------- clone
function clonesOf(w, e) {
  return w.actors.filter((a) => a.alive && a.F?.clone && a.owner === e.id);
}
function startConjure(w, e, api) {
  useCd(e, 'clone');
  api.setState(e, 'conjure');
  e.vx = e.vz = 0;
  const F = api.FOES.dunasClone;
  const p = w.player;
  const toP = api.yawTo(e, p);
  const side = w.rand() < 0.5 ? -1 : 1;
  const x = e.x + Math.sin(toP) * 1.6 + Math.cos(toP) * side * N.clone.side, z = e.z + Math.cos(toP) * 1.6 - Math.sin(toP) * side * N.clone.side;
  const c = api.addActor(w, {
    team: 'enemy', type: 'dunasClone', x, z, yaw: toP, hp: F.hp, maxHp: F.hp, maxPosture: F.posture, radius: F.radius * F.scale, F,
    state: 'form', cooldown: 0.4, circleDir: side, owner: e.id, lifeT: N.clone.life,
  });
  api.collideStatic(w, c);
  // o verdadeiro desliza para o outro lado enquanto o clone se forma
  e.glideTo = { x: e.x - Math.cos(toP) * side * N.clone.slide, z: e.z + Math.sin(toP) * side * N.clone.slide };
  w.events.push({ type: 'duCloneForm', who: c.id, owner: e.id, x: c.x, z: c.z, t: N.clone.form });
}

// ------------------------------------------------------------------------------- deslizar
function startGlide(w, e, api, away = true) {
  const p = w.player;
  const from = api.yawTo(p, e) + (w.rand() - 0.5) * 1.4 * (away ? 1 : 2);
  const r = N.think.ring;
  let x = p.x + Math.sin(from) * r, z = p.z + Math.cos(from) * r;
  const R = w.map.radius - 2;
  const l = Math.hypot(x, z);
  if (l > R) {
    x *= R / l;
    z *= R / l;
  }
  e.glideTo = { x, z };
  api.setState(e, 'glide');
  w.events.push({ type: 'duGlide', who: e.id, x: e.x, z: e.z });
}
function runGlide(w, e, dt, api, speed) {
  const g = e.glideTo;
  if (!g) return true;
  const dx = g.x - e.x, dz = g.z - e.z, l = Math.hypot(dx, dz);
  if (l < 0.4) {
    api.damp(e, dt, 20);
    return true;
  }
  const s = Math.min(speed, l * 4);
  api.accelerate(e, (dx / l) * s, (dz / l) * s, 30, dt);
  return false;
}

// ------------------------------------------------------------------------------- decisão
function think(w, e, d, api) {
  const p = w.player;
  const cd = e.du.cd;
  const ready = (k) => cd[k] <= 0 && cd.any <= 0;
  const opts = [];
  const far = d >= N.think.far;
  if (d < N.think.near) opts.push(['glide', 0.8]);
  else opts.push(['wait', far ? 0.8 : 0.2]);
  // ataque normal (onda rápida): de perto é praticamente só ele; de longe entra no meio das técnicas
  if (ready('surge')) opts.push(['surge', far ? 1.4 : 6]);
  // técnicas: principalmente com distância
  if (ready('blast') && d >= N.blast.minDist) opts.push(['blast', p.weapon === 'bow' ? 3.2 : 2.6]);
  if (ready('coffin') && d >= N.coffin.minDist && d <= N.coffin.maxDist) opts.push(['coffin', 2.6]);
  if (ready('tsunami') && d >= N.tsunami.minDist) opts.push(['tsunami', 1.5]);
  if (ready('clone') && !clonesOf(w, e).length) opts.push(['clone', far ? 1.5 : 0.25]);
  if (d > 14) opts.push(['approach', 2]);
  let r = w.rand() * opts.reduce((s, o) => s + o[1], 0);
  const pick = (opts.find((o) => (r -= o[1]) <= 0) ?? opts[0])[0];
  if (pick === 'glide') startGlide(w, e, api);
  else if (pick === 'surge') startSurge(w, e, api);
  else if (pick === 'blast') startBlast(w, e, api);
  else if (pick === 'coffin') startCoffin(w, e, api);
  else if (pick === 'tsunami') startTsunami(w, e, api);
  else if (pick === 'clone') startConjure(w, e, api);
  else if (pick === 'approach') api.setState(e, 'approach');
}

/** Escudo por reação: o jogador chegando perto (ou atacando), ou uma flecha vindo. */
function wantsShield(w, e, d) {
  if (e.du.cd.shield > 0) return false;
  const p = w.player;
  if (d < N.shield.trigger && (p.state === 'attack' || p.state === 'charge' || p.speed > 3 || p.state === 'dodge')) return true;
  for (const a of w.arrows) {
    if (e.du.seenArrows.has(a.id)) continue;
    const dx = e.x - a.x, dz = e.z - a.z, l = Math.hypot(dx, dz);
    if (l > 9 || l < 2) continue;
    const v = Math.hypot(a.vx, a.vz) || 1;
    if ((dx * a.vx + dz * a.vz) / (l * v) < 0.9) continue;
    e.du.seenArrows.add(a.id);
    if (w.rand() < N.shield.arrowChance) return true;
  }
  return false;
}

/** Cancela o que estava no meio quando uma reação comum (golpe forte, quebra...) interrompe. */
function cancelAbility(w, e, api) {
  if (e.shield) endShield(w, e);
  if (e.blast) {
    e.blast = null;
    w.events.push({ type: 'duBlastCancel', who: e.id });
  }
  if (e.coffin) {
    e.coffin = null;
    endHands(w, e, true);
    if (w.capture?.owner === e.id) releaseCapture(w, api, false);
  }
  if (e.tsunami) {
    if (!e.tsunami.launched) w.events.push({ type: 'duTsunamiCancel', who: e.id });
    e.tsunami = null;
  }
  e.surge = null;
}

export function dunasBrain(w, e, dt, api, d, toP) {
  api0 = api;
  if (!e.du) init(w, e);
  const du = e.du;
  const p = w.player;
  for (const k in du.cd) if (du.cd[k] > 0) du.cd[k] -= dt;
  guardTick(w, e, dt);
  if (du.thinkT > 0) du.thinkT -= dt;
  if (!ABILITY_STATES.has(e.state)) cancelAbility(w, e, api);
  if (!MY_STATES.has(e.state)) return false;

  switch (e.state) {
    case 'enter': {
      e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
      api.accelerate(e, Math.sin(toP) * N.walk * 1.2, Math.cos(toP) * N.walk * 1.2, 10, dt);
      if (e.st > e.enterT || d < N.think.ring + 3) {
        api.setState(e, 'intro');
        w.events.push({ type: 'duIntro', who: e.id, x: e.x, z: e.z });
      }
      break;
    }
    case 'intro':
      api.damp(e, dt, 8);
      e.yaw = api.turnTo(e.yaw, toP, 2 * dt);
      if (e.st >= N.intro) api.setState(e, 'circle');
      break;
    case 'idle':
    case 'circle': {
      // posicionamento calmo: mantém a distância, de frente, sem pressa
      e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
      if ((e.circleT -= dt) <= 0) {
        e.circleT = 2 + w.rand() * 2;
        e.circleDir = w.rand() < 0.5 ? -1 : 1;
      }
      const radial = api.clamp((d - N.think.ring) * 0.8, -0.3, 1); // de perto quase não recua: troca golpes
      const tx = Math.sin(toP) * radial + Math.cos(toP) * e.circleDir * 0.4;
      const tz = Math.cos(toP) * radial - Math.sin(toP) * e.circleDir * 0.4;
      const l = Math.hypot(tx, tz) || 1;
      api.accelerate(e, (tx / l) * N.walk * Math.min(1, l), (tz / l) * N.walk * Math.min(1, l), 6, dt);
      if (!p.alive || w.capture) {
        api.damp(e, dt, 10);
        break;
      }
      if (wantsShield(w, e, d)) startShield(w, e, api);
      else if (du.thinkT <= 0) {
        du.thinkT = pickRange(w, d < N.think.far ? N.think.everyNear : N.think.every);
        think(w, e, d, api);
      }
      break;
    }
    case 'approach':
      e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
      api.accelerate(e, Math.sin(toP) * N.walk * 1.6, Math.cos(toP) * N.walk * 1.6, 8, dt);
      if (d < N.think.ring + 1 || e.st > 4) api.setState(e, 'circle');
      break;
    case 'glide':
      if (runGlide(w, e, dt, api, N.glide) || e.st > 1.6) {
        e.glideTo = null;
        api.setState(e, 'circle');
      }
      e.yaw = api.turnTo(e.yaw, toP, 5 * dt);
      break;
    case 'recover':
      api.damp(e, dt, 12);
      e.yaw = api.turnTo(e.yaw, toP, 2 * dt);
      if (e.st >= (e.recoverT ?? 0.5)) api.setState(e, 'circle');
      break;

    case 'shield': {
      const S = N.shield, s = e.shield;
      api.damp(e, dt, 20);
      s.t += dt;
      if (s.phase === 'form') {
        s.k = Math.min(1, s.t / S.form);
        // intercepta a partir de meia altura
        if (s.t >= S.form * 0.5 && !e.shieldUp) {
          e.shieldUp = true;
          shieldObstacles(w, e, true);
        }
        if (s.t >= S.form) Object.assign(s, { phase: 'hold', t: 0 });
      } else if (s.phase === 'hold') {
        s.k = 1;
        if (s.t >= S.hold) {
          Object.assign(s, { phase: 'fall', t: 0 });
          w.events.push({ type: 'duShieldFall', who: e.id });
        }
      } else {
        s.k = Math.max(0, 1 - s.t / S.fall);
        if (s.k < 0.5 && e.shieldUp) {
          e.shieldUp = false;
          shieldObstacles(w, e, false);
        }
        if (s.t >= S.fall) {
          endShield(w, e);
          recover(w, e, api, S.recover);
        }
      }
      break;
    }

    case 'blast': {
      const B = N.blast;
      api.damp(e, dt, 20);
      if (e.st < B.wind) e.yaw = api.turnTo(e.yaw, toP, 3 * dt);
      const due = e.st < B.wind ? 0 : Math.min(3, 1 + Math.floor((e.st - B.wind) / B.gap));
      while (e.blast.fired < due) {
        // cada par vira para o jogador e mira onde ele está agora
        e.yaw = toP;
        firePair(w, e, e.blast.fired++);
      }
      if (e.st >= B.wind + 2 * B.gap + 0.2) {
        e.blast = null;
        recover(w, e, api, B.recover);
      }
      break;
    }

    case 'coffin': {
      const C = N.coffin, c = e.coffin;
      api.damp(e, dt, 20);
      if (c.phase === 'wind') {
        e.yaw = api.turnTo(e.yaw, toP, 3 * dt);
        if (e.st >= C.wind) launchHands(w, e);
        break;
      }
      c.t += dt;
      if (c.phase === 'travel') {
        // o alvo acompanha o jogador devagar (dá para sair andando de lado)
        const dx = p.x - c.tx, dz = p.z - c.tz, l = Math.hypot(dx, dz);
        if (l > 1e-3) {
          const m = Math.min(l, C.track * dt);
          c.tx += (dx / l) * m;
          c.tz += (dz / l) * m;
        }
        if (c.t >= c.dur) {
          c.phase = 'close';
          c.t = 0;
          w.events.push({ type: 'duHandsClose', who: e.id, x: c.tx, z: c.tz });
        }
      } else if (c.phase === 'close') {
        if (c.t >= C.close) {
          // fechou: só captura quem ainda está entre as mãos, no chão e sem estar esquivando
          const inside = Math.hypot(p.x - c.tx, p.z - c.tz) < C.catchR + p.radius * 0.5;
          if (p.alive && inside && p.y < 0.6 && !(p.iframes > 0) && p.state !== 'captured') {
            capture(w, e, api);
            w.sand.hands.closed = 1;
          } else {
            endHands(w, e, true);
            e.coffin = null;
            w.events.push({ type: 'enemyWhiff', who: e.id });
            recover(w, e, api, C.missRecover);
          }
        }
      } else if (c.phase === 'hold') {
        // casulo sobe (wrap), pausa com a mão aberta, fecha o punho: funeral; racha e solta
        const cap = w.capture;
        if (!cap) {
          endHands(w, e, false);
          e.coffin = null;
          recover(w, e, api, C.recover);
          break;
        }
        cap.t += dt;
        if (cap.phase === 'wrap') {
          cap.k = Math.min(1, cap.t / C.wrap);
          if (cap.t >= C.wrap) Object.assign(cap, { phase: 'pause', t: 0 });
        } else if (cap.phase === 'pause') {
          if (cap.t >= C.pause) {
            Object.assign(cap, { phase: 'crush', t: 0, crushed: true });
            const dmg = Math.round(C.dmg * w.diff.dmg);
            // dano definido, sem morte automática: sobra pelo menos 1 de vida
            const real = Math.min(dmg, Math.max(0, p.hp - 1));
            p.hp -= real;
            w.stats.damageTaken += real;
            w.combo.n = 0;
            w.events.push({ type: 'duFuneral', who: e.id, x: cap.x, z: cap.z, dmg: real });
            w.events.push({ type: 'hurt', who: p.id, by: e.id, dmg: real, heavy: true, red: false, x: p.x, z: p.z, dir: e.yaw });
          }
        } else if (cap.t >= C.crush) {
          releaseCapture(w, api, true);
          endHands(w, e, false);
          e.coffin = null;
          recover(w, e, api, C.recover);
        }
      }
      if (w.sand.hands && e.coffin && e.coffin.phase !== 'hold') Object.assign(w.sand.hands, handsPose(e));
      break;
    }

    case 'tsunami': {
      const T = N.tsunami;
      api.damp(e, dt, 20);
      // direção definida antes de a onda sair: gira só na primeira metade da preparação
      if (e.st < T.wind * 0.5) e.yaw = api.turnTo(e.yaw, toP, 2.5 * dt);
      if (!e.tsunami.launched && e.st >= T.wind) {
        launchTsunami(w, e);
        e.tsunami = null;
        recover(w, e, api, T.recover);
      }
      break;
    }

    case 'surge': {
      const S = N.surge;
      api.damp(e, dt, 20);
      if (e.st < S.wind * 0.8) e.yaw = api.turnTo(e.yaw, toP, 5 * dt);
      if (!e.surge.launched && e.st >= S.wind) {
        launchSurge(w, e);
        e.surge = null;
        recover(w, e, api, S.recover);
      }
      break;
    }

    case 'conjure':
      // o clone se forma; o verdadeiro desliza para o lado
      runGlide(w, e, dt, api, N.glide * 0.8);
      e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
      if (e.st >= N.clone.form) {
        e.glideTo = null;
        recover(w, e, api, 0.3);
      }
      break;
  }
  return true;
}

/** Clone de areia: forma-se, avança, um golpe de braço com preparação visível; some com o tempo. */
export function sandCloneBrain(w, e, dt, api, d, toP) {
  const p = w.player;
  const C = N.clone;
  e.lifeT -= dt;
  const owner = w.actors.find((a) => a.id === e.owner);
  if (e.lifeT <= 0 || !owner || !owner.alive) {
    burstClone(w, e, toP);
    return true;
  }
  switch (e.state) {
    case 'form':
      api.damp(e, dt, 10);
      e.yaw = api.turnTo(e.yaw, toP, 3 * dt);
      if (e.st >= C.form) api.setState(e, 'approach');
      return true;
    case 'idle':
    case 'circle':
      e.yaw = api.turnTo(e.yaw, toP, 5 * dt);
      api.damp(e, dt, 6);
      if (e.cooldown <= 0 && p.alive && !w.capture) api.setState(e, 'approach');
      return true;
    case 'approach':
      e.yaw = api.turnTo(e.yaw, toP, 6 * dt);
      if (w.capture) {
        api.setState(e, 'circle');
        return true;
      }
      if (d <= C.attack.range + p.radius + e.radius - 0.5) startStrike(w, e, C.attack, api);
      else {
        api.accelerate(e, Math.sin(toP) * C.run, Math.cos(toP) * C.run, 14, dt);
        if (e.st > 5) api.setState(e, 'circle');
      }
      return true;
    case 'attack':
      if (runStrike(w, e, dt, api) && e.state === 'attack') {
        api.setState(e, 'recover');
        e.recoverT = 0.6;
        e.move = null;
        e.red = e.glint = false;
        e.cooldown = pickRange(w, C.every);
      }
      return true;
    case 'recover':
      api.damp(e, dt, 12);
      if (e.st > (e.recoverT ?? 0.5)) api.setState(e, 'circle');
      return true;
  }
  return false;
}

// ------------------------------------------------------------------------------- mundo
export function dunasWorld(w, dt, api) {
  const p = w.player;
  const S = w.sand;
  // projéteis da rajada: reta definida no disparo; desmancham ao bater
  for (let i = S.shots.length - 1; i >= 0; i--) {
    const s = S.shots[i];
    const px = s.x, py = s.y, pz = s.z;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
    s.travel += Math.hypot(s.vx, s.vy, s.vz) * dt;
    let end = s.travel > N.blast.range || s.y < 0.05 || Math.hypot(s.x, s.z) > w.map.radius;
    for (const o of w.map.obstacles) {
      if (o.temp === s.owner) continue;
      if ((o.h === undefined || s.y < o.h) && Math.hypot(s.x - o.x, s.z - o.z) < o.r + s.r) end = true;
    }
    // acerto: o segmento deste quadro passa pelo corpo do jogador (uma vez)
    if (!end && p.alive && p.state !== 'captured') {
      const vx = s.x - px, vz = s.z - pz, l2 = vx * vx + vz * vz || 1e-6;
      const u = Math.max(0, Math.min(1, ((p.x - px) * vx + (p.z - pz) * vz) / l2));
      const cx = px + vx * u, cz = pz + vz * u, cy = py + (s.y - py) * u;
      if (Math.hypot(p.x - cx, p.z - cz) < p.radius + s.r && cy > p.y - 0.1 && cy < p.y + 1.9) {
        const owner = w.actors.find((a) => a.id === s.owner) ?? { id: s.owner, F: {} };
        api.enemyHitsPlayer(w, { id: owner.id, F: owner.F, x: p.x - s.vx * 0.05, z: p.z - s.vz * 0.05 }, { dmg: s.dmg });
        end = true;
      }
    }
    if (end) {
      S.shots.splice(i, 1);
      w.events.push({ type: 'duShotEnd', id: s.id, x: s.x, y: Math.max(0.1, s.y), z: s.z });
    }
  }
  // tsunami: a frente larga varre a arena; acerta uma vez quem estiver na faixa
  for (let i = S.waves.length - 1; i >= 0; i--) {
    const s = S.waves[i];
    s.t += dt;
    // onda pequena: de longe vira um pouco na direção do jogador (giro limitado); perto segue reta
    if (s.turn && p.alive) {
      const rx = p.x - s.x, rz = p.z - s.z;
      if (Math.hypot(rx, rz) > s.trackUntil) {
        let da = Math.atan2(rx, rz) - s.yaw;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        s.yaw += Math.max(-s.turn * dt, Math.min(s.turn * dt, da));
      } else s.turn = 0;
    }
    const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
    const px = s.x, pz = s.z;
    const step = s.speed * dt;
    s.x += dx * step;
    s.z += dz * step;
    s.travel += step;
    if (!s.hit && p.alive && p.state !== 'captured') {
      const rx = p.x - px, rz = p.z - pz;
      const along = rx * dx + rz * dz;
      const lat = Math.abs(rx * dz - rz * dx);
      if (along >= -0.6 && along <= step + 0.6 && lat <= s.width / 2 + p.radius) {
        s.hit = true;
        if (p.y < s.height) {
          const owner = w.actors.find((a) => a.id === s.owner) ?? { id: s.owner, F: {} };
          api.enemyHitsPlayer(w, { id: owner.id, F: owner.F, x: p.x - dx, z: p.z - dz }, { dmg: s.dmg, red: true, knock: s.kind !== 'surge' }); // a onda básica só empurra; o tsunami derruba
        }
      }
    }
    if (s.travel >= s.len || Math.hypot(s.x, s.z) > w.map.radius + 1) {
      S.waves.splice(i, 1);
      w.events.push({ type: s.kind === 'surge' ? 'duSurgeEnd' : 'duTsunamiEnd', id: s.id, x: s.x, z: s.z, yaw: s.yaw, width: s.width });
    }
  }
  // casulo sem dono em ação (chefe interrompido ou morto): solta na hora
  const cap = w.capture;
  if (cap) {
    const o = w.actors.find((a) => a.id === cap.owner);
    if (!o || !o.alive || o.state !== 'coffin') {
      releaseCapture(w, api, cap.crushed);
      if (o) endHands(w, o, false);
    }
  }
}

/** O chefe caiu: desfaz escudo, projéteis, mãos, casulo, ondas e clones. */
export function dunasDeath(w, e, api) {
  cancelAbility(w, e, api);
  for (const c of w.actors) if (c.alive && c.F?.clone && c.owner === e.id) burstClone(w, c);
  for (const s of w.sand.shots.filter((x) => x.owner === e.id)) w.events.push({ type: 'duShotEnd', id: s.id, x: s.x, y: s.y, z: s.z });
  w.sand.shots = w.sand.shots.filter((s) => s.owner !== e.id);
  for (const s of w.sand.waves.filter((x) => x.owner === e.id)) w.events.push({ type: 'duTsunamiEnd', id: s.id, x: s.x, z: s.z, yaw: s.yaw, width: s.width });
  w.sand.waves = w.sand.waves.filter((s) => s.owner !== e.id);
  if (w.capture?.owner === e.id) releaseCapture(w, api, false);
  endHands(w, e, false);
}

/** Força uma ação (testes e depuração): shield, blast, coffin, tsunami, clone, glide. */
export function dunasAction(w, e, kind, api) {
  api0 = api;
  if (!e.du) init(w, e);
  e.du.thinkT = 99;
  cancelAbility(w, e, api);
  if (kind === 'shield') return startShield(w, e, api);
  if (kind === 'blast') return startBlast(w, e, api);
  if (kind === 'coffin') return startCoffin(w, e, api);
  if (kind === 'tsunami') return startTsunami(w, e, api);
  if (kind === 'clone') return startConjure(w, e, api);
  if (kind === 'glide') return startGlide(w, e, api);
  if (kind === 'surge') return startSurge(w, e, api);
}
