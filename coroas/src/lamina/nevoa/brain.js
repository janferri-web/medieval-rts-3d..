/**
 * Espadachim da Névoa — lógica (IA) do chefe e do clone de água.
 *
 * Só decide e move; não sabe nada de malhas nem de animação (isso fica em view.js e nos clipes
 * `nv*`). Usa os sistemas comuns da simulação através de `api` (dano no jogador, física, giro,
 * avanço do golpe), sem duplicá-los. Estados do chefe:
 *   enter → intro → circle (posicionamento) ⇄ approach → attack (preparação → golpe → recuperação)
 *   seal (selo: névoa, clone, água, rugido da fase 2) · dash (preparação → avanço → corte amplo)
 *   lurk (escondido na névoa, contornando para atacar de lado) · recover
 * As reações (hit, stagger, parried, broken, frozen, shocked, issenHeld, executed, dead) são as do
 * sistema comum: o cérebro devolve `false` e a simulação cuida delas.
 */
import { NEVOA as N, moveDef } from './config.js';

const D2R = Math.PI / 180;
const MY_STATES = new Set(['enter', 'intro', 'circle', 'idle', 'approach', 'attack', 'recover', 'seal', 'dash', 'lurk']);

function nvInit(w, e) {
  e.nv = {
    phase: 1,
    cd: { dash: 2.5, mist: 7, clone: 10, water: 3.5, any: N.think.firstDelay },
    thinkT: N.think.firstDelay,
    ambushLeft: 0,
    stepT: 0,
    queue: null,
    flank: 1,
  };
}

const speedK = (e) => (e.nv?.phase === 2 ? N.phase2.speed : 1);
const pickRange = (w, [a, b]) => a + w.rand() * (b - a);

/** Começa um golpe (preparação → janela ativa → recuperação). */
export function startStrike(w, e, def, api, opts = {}) {
  const p = w.player;
  const m = moveDef(def, opts.speed ?? 1);
  e.move = { ...m, key: 'nv', ambush: !!opts.ambush };
  if (!opts.combo) e.combo = null;
  e.moveT = 0;
  e.hitDone = new Set();
  e.red = !!def.red;
  e.glint = false;
  e.target = null; // o golpe não persegue o alvo sozinho: só gira até `track`
  if (!opts.keepYaw) e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 70 * D2R);
  const d = Math.sqrt(api.dist2(e, p)) - p.radius - e.radius;
  e.lungeLen = api.clamp(d - 0.9, 0, def.lunge);
  api.setState(e, 'attack');
  w.events.push({ type: 'enemySwing', who: e.id, red: e.red, clip: def.clip });
  if (opts.ambush) w.events.push({ type: 'nvWindup', who: e.id, x: e.x, z: e.z, t: m.hit });
}

/**
 * Golpe em andamento. A lâmina varre de sweep[0] a sweep[1] graus durante a janela ativa; o jogador
 * é atingido (uma vez só) quando o arco varrido neste quadro passa por onde ele está, no alcance e na
 * altura certa (rasteira: pular por cima; o resto: abaixar não basta se for baixo).
 * Devolve true quando o golpe terminou.
 */
export function runStrike(w, e, dt, api) {
  const m = e.move;
  const p = w.player;
  e.moveT += dt;
  const toP = api.yawTo(e, p);
  const d = Math.sqrt(api.dist2(e, p));
  if (e.moveT < m.track) e.yaw = api.turnTo(e.yaw, toP, 6 * dt * w.diff.react);
  api.runLunge(w, e, dt);
  if (!e.glint && !e.red && e.moveT >= m.hit - 0.36) {
    e.glint = true;
    w.events.push({ type: 'glint', who: e.id });
  }
  if (e.moveT >= m.hit && !e.hitDone.has(p.id) && !e.hitDone.has(-1)) {
    const act = Math.max(1e-3, m.hitEnd - m.hit);
    const u0 = api.clamp((e.moveT - dt - m.hit) / act, 0, 1), u1 = api.clamp((e.moveT - m.hit) / act, 0, 1);
    const a0 = m.sweep[0] + (m.sweep[1] - m.sweep[0]) * u0, a1 = m.sweep[0] + (m.sweep[1] - m.sweep[0]) * u1;
    const rel = api.wrap(toP - e.yaw) / D2R;
    const pad = Math.atan2(p.radius + 0.15, Math.max(0.3, d)) / D2R;
    const lo = Math.min(a0, a1) - pad, hi = Math.max(a0, a1) + pad;
    let covered = d < 0.9;
    for (let k = -1; k <= 1 && !covered; k++) covered = rel + 360 * k >= lo && rel + 360 * k <= hi;
    const dy = p.y - e.y;
    const over = m.low ? dy > 0.5 : Math.abs(dy) > 1.3;
    let inReach = d <= m.range + p.radius;
    // golpe pesado de cima: a onda de choque pega quem está perto do ponto de impacto
    if (m.shock && u1 > 0) {
      const ix = e.x + Math.sin(e.yaw) * m.range * 0.75, iz = e.z + Math.cos(e.yaw) * m.range * 0.75;
      if (Math.hypot(p.x - ix, p.z - iz) < m.shock + p.radius) covered = inReach = true;
    }
    if (covered && inReach && !over && p.alive) {
      e.hitDone.add(p.id);
      api.enemyHitsPlayer(w, e, m);
      if (e.state !== 'attack') return true; // aparado: o sistema comum já trocou o estado
    } else if (e.moveT >= m.hitEnd) {
      e.hitDone.add(-1);
      w.events.push({ type: 'enemyWhiff', who: e.id, jumped: over });
    }
  }
  if (m.shock && !m.shockDone && e.moveT >= m.hit) {
    m.shockDone = true;
    const ix = e.x + Math.sin(e.yaw) * m.range * 0.75, iz = e.z + Math.cos(e.yaw) * m.range * 0.75;
    w.events.push({ type: 'nvSlam', who: e.id, x: ix, z: iz, r: m.shock });
  }
  return e.moveT >= m.dur;
}

function comboList(e) {
  const c = N.combo.slice();
  if (e.nv.phase === 2) c.splice(3, 0, N.comboP2Extra);
  return c;
}
function startCombo(w, e, api) {
  e.combo = comboList(e);
  e.comboIdx = 0;
  startStrike(w, e, e.combo[0], api, { speed: speedK(e), combo: true });
}

function startSeal(w, e, kind, api) {
  api.setState(e, 'seal');
  e.seal = { kind, dur: kind === 'mist' ? N.mist.seal : kind === 'clone' ? N.clone.seal : kind === 'water' ? N.water.seal : N.phase2.roar, fired: false };
  e.vx = e.vz = 0;
  e.move = null;
  e.red = e.glint = false;
  w.events.push({ type: 'nvSeal', who: e.id, kind, x: e.x, z: e.z, dur: e.seal.dur });
}

function startDash(w, e, api) {
  api.setState(e, 'dash');
  e.dashPhase = 'wind';
  e.dashDist = 0;
  e.move = null;
  e.red = true; // brilho vermelho: o corte do avanço não se defende (esquive ou pule para o lado)
  w.events.push({ type: 'nvDashWind', who: e.id, x: e.x, z: e.z });
}

function useCd(e, k) {
  const C = { dash: N.dash.cd, mist: N.mist.cd * (e.nv.phase === 2 ? N.phase2.mistCd : 1), clone: N.clone.cd * (e.nv.phase === 2 ? N.phase2.cloneCd : 1), water: N.water.cd }[k];
  e.nv.cd[k] = C;
  e.nv.cd.any = N.globalCd;
}

function clonesOf(w, e) {
  return w.actors.filter((a) => a.alive && a.F?.clone && a.owner === e.id);
}

function spawnClone(w, e, api, side) {
  const F = api.FOES.nevoaClone;
  const p = w.player;
  const toP = api.yawTo(e, p);
  const s = N.clone.side * side;
  const x = e.x + Math.cos(toP) * s, z = e.z - Math.sin(toP) * s;
  const c = api.addActor(w, {
    team: 'enemy', type: 'nevoaClone', x, z, yaw: toP, hp: F.hp, maxHp: F.hp, maxPosture: F.posture, radius: F.radius * F.scale, F,
    state: 'rise', cooldown: 0.6 + w.rand() * 0.6, circleDir: side, owner: e.id, lifeT: N.clone.life,
  });
  api.collideStatic(w, c);
  // a borda ou um obstáculo empurrou o clone para cima de alguém: tenta o outro lado e depois as costas
  const ocupado = () => w.actors.some((o) => o !== c && o.alive && Math.hypot(c.x - o.x, c.z - o.z) < c.radius + o.radius);
  if (ocupado()) {
    const x0 = c.x, z0 = c.z, d = N.clone.side;
    const opcoes = [[-Math.cos(toP) * s, Math.sin(toP) * s, -side], [-Math.sin(toP) * d, -Math.cos(toP) * d, side]];
    let achou = false;
    for (const [ox, oz, dir] of opcoes) {
      c.x = e.x + ox;
      c.z = e.z + oz;
      api.collideStatic(w, c);
      if (!ocupado()) {
        c.circleDir = dir;
        achou = true;
        break;
      }
    }
    if (!achou) {
      c.x = x0;
      c.z = z0;
    }
  }
  w.events.push({ type: 'nvClone', who: c.id, owner: e.id, x: c.x, z: c.z });
  return c;
}

/** Estoura um clone em água (atingido, fim da vida, ou o chefe caiu). */
export function burstClone(w, c, dirYaw = 0) {
  c.alive = false;
  c.hp = 0;
  c.state = 'dead';
  c.st = 0;
  c.gone = true;
  c.move = null;
  c.red = c.glint = false;
  c.vx = c.vz = c.kx = c.kz = 0;
  if (w.lock === c.id) w.lock = null;
  w.events.push({ type: 'cloneBurst', who: c.id, x: c.x, z: c.z, dir: dirYaw, kind: c.F.cloneKind ?? 'water' });
}

function startMist(w) {
  const M = w.mist;
  // se já havia névoa, só renova o tempo (sem piscar)
  if (M.dur > 0 && M.t < M.dur - N.mist.fadeOut) M.t = Math.min(M.t, N.mist.fadeIn);
  else {
    M.t = 0;
  }
  M.dur = N.mist.dur;
  w.events.push({ type: 'nvMist', dur: M.dur });
}

function think(w, e, d, api) {
  const p = w.player;
  const T = N.think;
  const cd = e.nv.cd;
  const ready = (k) => cd[k] <= 0 && cd.any <= 0;
  const archer = p.weapon === 'bow';
  const mistOn = w.mist.dur > 0;
  const opts = [];
  if (d <= T.near + p.radius + e.radius) opts.push(['combo', 5], ['backstep', 1.3]);
  else opts.push(['approach', d > T.far ? 1.5 : 3]);
  if (ready('dash') && d >= N.dash.minDist) opts.push(['dash', (archer ? 4.5 : 2) + (d > T.far ? 3 : 0)]);
  if (ready('water') && d >= N.water.minDist) opts.push(['water', archer ? 2.6 : 1.6]);
  if (ready('mist') && !mistOn) opts.push(['mist', e.nv.phase === 2 ? 2.6 : 1.2]);
  if (ready('clone') && clonesOf(w, e).length < (e.nv.phase === 2 ? N.clone.maxP2 : N.clone.max)) opts.push(['clone', e.nv.phase === 2 ? 2.2 : 1]);
  let r = w.rand() * opts.reduce((s, o) => s + o[1], 0);
  const pick = (opts.find((o) => (r -= o[1]) <= 0) ?? opts[0])[0];
  switch (pick) {
    case 'combo':
      startCombo(w, e, api);
      break;
    case 'approach':
      api.setState(e, 'approach');
      break;
    case 'backstep':
      // salto para trás: abre distância (depois vem água, avanço ou a volta ao anel)
      api.setState(e, 'evade');
      e.evadeYaw = api.yawTo(p, e) + (w.rand() - 0.5) * 0.6;
      e.vx = e.vz = 0;
      w.events.push({ type: 'foeEvade', who: e.id, x: e.x, z: e.z });
      break;
    case 'dash':
      useCd(e, 'dash');
      startDash(w, e, api);
      break;
    case 'water':
      useCd(e, 'water');
      startSeal(w, e, 'water', api);
      break;
    case 'mist':
      useCd(e, 'mist');
      // na fase 2 a névoa vem quase sempre com um clone
      if (e.nv.phase === 2 && cd.clone <= 1.5 && clonesOf(w, e).length < N.clone.maxP2) e.nv.queue = 'clone';
      startSeal(w, e, 'mist', api);
      break;
    case 'clone':
      useCd(e, 'clone');
      startSeal(w, e, 'clone', api);
      break;
  }
}

function startLurk(w, e, api) {
  api.setState(e, 'lurk');
  e.nv.flank = w.rand() < 0.5 ? -1 : 1;
  e.nv.stepT = 0;
  e.move = null;
  e.red = e.glint = false;
}

/** Depois de um golpe/selo: o que vem a seguir. */
function afterAction(w, e, api, recoverT) {
  api.setState(e, 'recover');
  e.recoverT = recoverT;
  e.move = null;
  e.red = e.glint = false;
  e.nv.thinkT = pickRange(w, N.think.every) * 0.6;
}

/** Cérebro do chefe. Devolve false para deixar a simulação comum tratar o estado. */
export function nevoaBrain(w, e, dt, api, d, toP) {
  if (!e.nv) nvInit(w, e);
  const p = w.player;
  const nv = e.nv;
  for (const k in nv.cd) if (nv.cd[k] > 0) nv.cd[k] -= dt;
  if (nv.thinkT > 0) nv.thinkT -= dt;
  // escondido na névoa: longe demais para ser visto (nem mira travada nem ímã de alvo)
  e.hidden = w.mist.k > 0.55 && d > N.mist.hideDist;
  if (e.hidden && w.lock === e.id) w.lock = null;

  // fase 2: abaixo de 50%, assim que estiver livre: rugido → névoa (+ clone)
  if (nv.phase === 1 && e.hp <= e.maxHp * N.phase2.at && (e.state === 'circle' || e.state === 'recover' || e.state === 'approach')) {
    nv.phase = 2;
    nv.cd.mist = 0;
    nv.cd.clone = 0;
    nv.queue = 'mist';
    w.events.push({ type: 'nvPhase2', who: e.id, x: e.x, z: e.z });
    startSeal(w, e, 'roar', api);
    return true;
  }
  // contra-golpe a quem fica martelando: conta os golpes recebidos numa janela curta
  if (e.hp < (nv.lastHp ?? e.hp)) (nv.hits ??= []).push(w.t);
  nv.lastHp = e.hp;
  if (nv.hits?.length) nv.hits = nv.hits.filter((t) => w.t - t < N.punish.window);
  if ((nv.hits?.length ?? 0) >= N.punish.hits && nv.cd.punish === undefined) nv.cd.punish = 0;
  if ((nv.hits?.length ?? 0) >= N.punish.hits && nv.cd.punish <= 0 && d < N.punish.strike.range + 1.2 && ['circle', 'recover', 'hit', 'approach', 'seal'].includes(e.state)) {
    nv.hits.length = 0;
    nv.cd.punish = N.punish.cd;
    e.combo = null;
    startStrike(w, e, N.punish.strike, api);
    return true;
  }
  if (!MY_STATES.has(e.state)) return false;

  switch (e.state) {
    case 'enter': {
      e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
      const s = N.walk * 1.1;
      api.accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 14, dt);
      if (e.st > e.enterT || d < N.think.ring + 4) {
        api.setState(e, 'intro');
        w.events.push({ type: 'nvIntro', who: e.id, x: e.x, z: e.z });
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
      // posicionamento: mede a distância no anel, de frente, girando devagar em volta
      e.yaw = api.turnTo(e.yaw, toP, 6 * dt);
      if ((e.circleT -= dt) <= 0) {
        e.circleT = 1.4 + w.rand() * 1.6;
        e.circleDir = w.rand() < 0.5 ? -1 : 1;
      }
      const ring = N.think.ring;
      const radial = api.clamp((d - ring) * 1.1, -1, 1);
      const tx = Math.sin(toP) * radial + Math.cos(toP) * e.circleDir * 0.55;
      const tz = Math.cos(toP) * radial - Math.sin(toP) * e.circleDir * 0.55;
      const l = Math.hypot(tx, tz) || 1;
      const s = N.walk * Math.min(1, l) * 0.8;
      api.accelerate(e, (tx / l) * s, (tz / l) * s, 9, dt);
      if (!p.alive) api.damp(e, dt, 10);
      else if (nv.queue) {
        const q = nv.queue;
        nv.queue = null;
        if (q === 'mist') {
          useCd(e, 'mist');
          nv.queue = 'clone';
          startSeal(w, e, 'mist', api);
        } else if (q === 'clone') {
          useCd(e, 'clone');
          startSeal(w, e, 'clone', api);
        }
      } else if (nv.thinkT <= 0) {
        nv.thinkT = pickRange(w, N.think.every);
        think(w, e, d, api);
      }
      break;
    }
    case 'approach': {
      e.yaw = api.turnTo(e.yaw, toP, 9 * dt);
      const reach = N.think.near + p.radius + e.radius;
      if (d <= reach) startCombo(w, e, api);
      else {
        const s = d > 6 ? N.run : N.run * 0.8;
        api.accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 22, dt);
        if (e.st > 3.2) {
          // não alcança (arqueiro correndo): avança de uma vez se puder; senão repensa
          if (nv.cd.dash <= 0) {
            useCd(e, 'dash');
            startDash(w, e, api);
          } else {
            api.setState(e, 'circle');
            nv.thinkT = 0.3;
          }
        }
      }
      break;
    }
    case 'attack': {
      const done = runStrike(w, e, dt, api);
      if (e.state !== 'attack') break;
      if (done) {
        const c = e.combo;
        const m = e.move;
        if (m.ambush) {
          // depois do ataque na névoa: outro contorno, se ainda houver névoa e fôlego
          if (nv.ambushLeft > 0 && w.mist.dur - w.mist.t > 2.5) {
            nv.ambushLeft--;
            startLurk(w, e, api);
          } else afterAction(w, e, api, N.recover.end);
        } else if (c && m.key === 'nv' && e.comboIdx < c.length - 1 && p.alive && d < m.range + N.comboBreak + p.radius) {
          e.comboIdx++;
          startStrike(w, e, c[e.comboIdx], api, { speed: speedK(e), combo: true });
        } else {
          e.combo = null;
          afterAction(w, e, api, c && m.key === 'nv' && e.comboIdx === c.length - 1 ? N.recover.end : N.recover.combo);
        }
      }
      break;
    }
    case 'recover':
      api.damp(e, dt, 12);
      e.yaw = api.turnTo(e.yaw, toP, 3 * dt);
      if (e.st > (e.recoverT ?? 0.35)) api.setState(e, 'circle');
      break;
    case 'seal': {
      const S = e.seal;
      api.damp(e, dt, 14);
      if (S.kind === 'water') {
        // mira só até travar; depois o caminho fica fixo (e desenhado no chão)
        if (e.st < N.water.aimLock) e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
        else if (!S.aimed) {
          S.aimed = true;
          S.yaw = e.yaw;
          S.kind2 = nv.phase === 2 && w.rand() < 0.5 ? 'wave' : 'dragon';
          const W = N.water[S.kind2];
          w.events.push({ type: 'nvWaterAim', who: e.id, x: e.x, z: e.z, yaw: S.yaw, len: W.len, width: W.width, kind: S.kind2, t: S.dur - N.water.aimLock });
        }
      } else e.yaw = api.turnTo(e.yaw, toP, 2.5 * dt);
      if (!S.fired && e.st >= S.dur * (S.kind === 'water' ? 1 : 0.65)) {
        S.fired = true;
        if (S.kind === 'mist') startMist(w);
        else if (S.kind === 'clone') {
          const n = Math.min(nv.phase === 2 ? 2 : 1, (nv.phase === 2 ? N.clone.maxP2 : N.clone.max) - clonesOf(w, e).length);
          // um de cada lado (nunca dois no mesmo ponto)
          const first = w.rand() < 0.5 ? -1 : 1;
          const taken = clonesOf(w, e).map((c) => c.circleDir);
          const sides = [first, -first].filter((sd) => !taken.includes(sd)).concat([first, -first]);
          for (let i = 0; i < n; i++) spawnClone(w, e, api, sides[i]);
        } else if (S.kind === 'water') fireWater(w, e, S.yaw, S.kind2);
      }
      if (e.st >= S.dur) {
        if (S.kind === 'roar') {
          api.setState(e, 'circle');
          nv.thinkT = 0;
        } else if (S.kind === 'mist' || (S.kind === 'clone' && w.mist.dur > 0 && w.mist.t < 2.5)) {
          if (nv.queue === 'clone') {
            nv.queue = null;
            useCd(e, 'clone');
            startSeal(w, e, 'clone', api);
          } else {
            nv.ambushLeft = nv.phase === 2 ? N.mist.ambushP2 - 1 : 0;
            startLurk(w, e, api);
          }
        } else afterAction(w, e, api, S.kind === 'water' ? 0.5 : 0.3);
      }
      break;
    }
    case 'lurk': {
      // some na névoa: abre distância e contorna até o lado (ou as costas) do jogador; passos audíveis
      const M = N.mist;
      const side = nv.flank;
      const ang = p.yaw + side * (nv.ambushLeft > 0 || nv.phase === 1 ? M.flankAngle : 180 - 30) * D2R;
      const r = e.st < M.lurkMin * 0.55 ? 7 : M.flankR;
      const tx = p.x + Math.sin(ang) * r, tz = p.z + Math.cos(ang) * r;
      const dx = tx - e.x, dz = tz - e.z, dl = Math.hypot(dx, dz) || 1;
      const s = N.run * 0.9 * Math.min(1, dl / 1.2);
      api.accelerate(e, (dx / dl) * s, (dz / dl) * s, 18, dt);
      if (e.speed > 0.6) e.yaw = api.turnTo(e.yaw, Math.atan2(e.vx, e.vz), 8 * dt);
      if ((nv.stepT -= dt) <= 0 && e.speed > 0.8) {
        nv.stepT = M.stepEvery;
        w.events.push({ type: 'nvStep', who: e.id, x: e.x, z: e.z });
      }
      if ((e.st >= M.lurkMin && dl < 0.8) || e.st >= M.lurkMax || w.mist.dur <= 0) {
        e.vx *= 0.3;
        e.vz *= 0.3;
        startStrike(w, e, M.strike, api, { speed: speedK(e), ambush: true });
      }
      break;
    }
    case 'dash': {
      const D = N.dash;
      if (e.dashPhase === 'wind') {
        api.damp(e, dt, 16);
        e.yaw = api.turnTo(e.yaw, toP, 10 * dt);
        if (e.st >= D.wind * speedK(e)) {
          e.dashPhase = 'rush';
          e.dashYaw = e.yaw;
          e.dashT = 0;
          e.dashPrev = { x: e.x, z: e.z };
          w.events.push({ type: 'nvDash', who: e.id, x: e.x, z: e.z, yaw: e.dashYaw });
        }
        break;
      }
      // avanço: rumo quase travado (corrige pouco), para no obstáculo, a ~2,6 m do alvo ou no limite
      e.dashT += dt;
      const moved = Math.hypot(e.x - e.dashPrev.x, e.z - e.dashPrev.z);
      e.dashDist += moved;
      const blocked = e.dashT > 0.12 && moved < D.speed * dt * 0.35;
      e.dashPrev = { x: e.x, z: e.z };
      e.dashYaw = api.turnTo(e.dashYaw, toP, D.steer * dt);
      e.yaw = e.dashYaw;
      e.vx = Math.sin(e.dashYaw) * D.speed;
      e.vz = Math.cos(e.dashYaw) * D.speed;
      if (d <= D.stop + p.radius || e.dashDist >= D.maxDist || e.dashT >= D.maxT || blocked) {
        e.vx *= 0.15;
        e.vz *= 0.15;
        startStrike(w, e, D.cut, api, { speed: 1, keepYaw: true });
      }
      break;
    }
  }
  return true;
}

/** Cérebro do clone: aproxima, um golpe simples com preparação longa, recua; some com o tempo. */
export function cloneBrain(w, e, dt, api, d, toP) {
  const p = w.player;
  e.lifeT -= dt;
  const owner = w.actors.find((a) => a.id === e.owner);
  e.hidden = w.mist.k > 0.55 && d > N.mist.hideDist;
  if (e.hidden && w.lock === e.id) w.lock = null;
  if (e.lifeT <= 0 || !owner || !owner.alive) {
    burstClone(w, e, toP);
    return true;
  }
  const C = N.clone;
  switch (e.state) {
    case 'rise':
      api.damp(e, dt, 10);
      e.yaw = api.turnTo(e.yaw, toP, 5 * dt);
      if (e.st >= 0.5) api.setState(e, 'circle');
      return true;
    case 'idle':
    case 'circle': {
      e.yaw = api.turnTo(e.yaw, toP, 6 * dt);
      const radial = api.clamp((d - 3.4) * 1.2, -1, 1);
      const tx = Math.sin(toP) * radial + Math.cos(toP) * e.circleDir * 0.5;
      const tz = Math.cos(toP) * radial - Math.sin(toP) * e.circleDir * 0.5;
      const l = Math.hypot(tx, tz) || 1;
      api.accelerate(e, (tx / l) * C.walk, (tz / l) * C.walk, 9, dt);
      if (e.cooldown <= 0 && p.alive) api.setState(e, 'approach');
      return true;
    }
    case 'approach': {
      e.yaw = api.turnTo(e.yaw, toP, 8 * dt);
      if (d <= C.attack.range + p.radius + e.radius - 0.5) startStrike(w, e, C.attack, api);
      else {
        api.accelerate(e, Math.sin(toP) * C.run, Math.cos(toP) * C.run, 20, dt);
        if (e.st > 4) api.setState(e, 'circle');
      }
      return true;
    }
    case 'attack':
      if (runStrike(w, e, dt, api) && e.state === 'attack') {
        api.setState(e, 'recover');
        e.recoverT = 0.5;
        e.move = null;
        e.red = e.glint = false;
        e.cooldown = pickRange(w, C.every);
      }
      return true;
    case 'recover':
      api.damp(e, dt, 12);
      if (e.st > (e.recoverT ?? 0.4)) api.setState(e, 'circle');
      return true;
  }
  return false;
}

// ------------------------------------------------------------------------- mundo: névoa e água
function fireWater(w, e, yaw, kind) {
  const W = N.water[kind];
  const s = { id: w.nextArrow++, owner: e.id, kind, x: e.x + Math.sin(yaw) * 0.9, z: e.z + Math.cos(yaw) * 0.9, yaw, speed: W.speed, width: W.width, len: W.len, dmg: W.dmg, height: W.height, low: !!W.low, travel: 0, hit: false, t: 0 };
  w.waters.push(s);
  w.events.push({ type: 'nvWater', who: e.id, id: s.id, kind, x: s.x, z: s.z, yaw });
}

/** Atualiza a névoa (entra, fica, sai) e os ataques de água. Chamado uma vez por passo. */
export function nevoaWorld(w, dt, api) {
  const M = w.mist;
  if (M.dur > 0) {
    M.t += dt;
    const F = N.mist;
    M.k = M.t < F.fadeIn ? M.t / F.fadeIn : M.t > M.dur - F.fadeOut ? Math.max(0, (M.dur - M.t) / F.fadeOut) : 1;
    if (M.t >= M.dur) {
      M.dur = M.t = M.k = 0;
      w.events.push({ type: 'nvMistEnd' });
    }
  }
  const p = w.player;
  for (let i = w.waters.length - 1; i >= 0; i--) {
    const s = w.waters[i];
    s.t += dt;
    const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
    const px = s.x, pz = s.z;
    const step = s.speed * dt;
    s.x += dx * step;
    s.z += dz * step;
    s.travel += step;
    let end = s.travel >= s.len || Math.hypot(s.x, s.z) > w.map.radius - 0.3;
    // o dragão para em colunas, muros e caixotes; a onda, larga e baixa, passa por cima do que é baixo
    for (const o of w.map.obstacles) {
      if (s.kind === 'wave' && o.h !== undefined && o.h <= s.height + 0.6) continue;
      if (Math.hypot(s.x - o.x, s.z - o.z) < o.r + (s.kind === 'wave' ? 0.2 : 0.35)) end = true;
    }
    // acerto: só quando a frente passa pelo jogador (uma vez); pular passa por cima da onda
    if (!s.hit && p.alive) {
      const rx = p.x - px, rz = p.z - pz;
      const along = rx * dx + rz * dz;
      const lat = Math.abs(rx * dz - rz * dx);
      if (along >= -0.5 && along <= step + 0.5 && lat <= s.width / 2 + p.radius) {
        s.hit = true;
        const owner = w.actors.find((a) => a.id === s.owner) ?? { id: s.owner, F: {} };
        const over = s.low ? p.y > s.height - 0.1 : p.y > s.height;
        if (!over) {
          const src = { id: owner.id, F: owner.F, x: p.x - dx, z: p.z - dz };
          api.enemyHitsPlayer(w, src, { dmg: s.dmg, red: true, knock: true, low: s.low });
          w.events.push({ type: 'nvWaterHit', who: p.id, x: p.x, z: p.z, kind: s.kind, dir: s.yaw });
          if (s.kind === 'dragon') end = true;
        } else w.events.push({ type: 'enemyWhiff', who: owner.id, jumped: true });
      }
    }
    if (end) {
      w.waters.splice(i, 1);
      w.events.push({ type: 'nvWaterEnd', id: s.id, kind: s.kind, x: s.x, z: s.z, yaw: s.yaw });
    }
  }
}

/** O chefe caiu: clones estouram, a névoa se desfaz, água some. */
export function nevoaDeath(w, e) {
  for (const c of w.actors) if (c.alive && c.F?.clone && c.owner === e.id) burstClone(w, c);
  if (w.mist.dur > 0) w.mist.t = Math.max(w.mist.t, w.mist.dur - N.mist.fadeOut);
  w.waters = w.waters.filter((s) => s.owner !== e.id);
}

/** Força uma ação (testes e depuração): combo, dash, mist, clone, water. */
export function nevoaAction(w, e, kind, api) {
  if (!e.nv) nvInit(w, e);
  e.nv.thinkT = 99;
  if (kind === 'combo') return startCombo(w, e, api);
  useCd(e, kind);
  if (kind === 'dash') return startDash(w, e, api);
  return startSeal(w, e, kind, api);
}
