// Lâmina — simulação do combate (sem dependência de renderização; testável em Node).
//
// Unidades: metros, segundos, graus só nas tabelas. Ângulo `yaw` em radianos: 0 = +Z, cresce
// para +X (yaw = atan2(dx, dz)). Tudo determinístico a partir da semente.
//
// Tempos de referência (medidos quadro a quadro nos vídeos de referência e ajustados ao toque):
//  - corte leve: impacto ~0,15 s depois do aperto, sequência de 4 cortes em ~1,7 s;
//  - golpe forte: impacto ~0,4 s, empurra 2,5 m e abre a guarda;
//  - esquiva: ~4 m em 0,38 s, invulnerável nos primeiros 0,24 s;
//  - aparo perfeito: defesa apertada até 0,16 s antes do impacto inimigo;
//  - pausa de impacto 50–180 ms e câmera lenta no aparo, na esquiva perfeita e na execução;
//  - pulo: ~1,1 m de altura, 0,6 s no ar; escalada com a mão na borda em ~0,45 s;
//  - almas: vermelhas curam, azuis enchem o foco; flutuam ~0,9 s e voam para o herói.

export const TUNING = {
  player: {
    hp: 220,
    posture: 100,
    radius: 0.42,
    run: 5.2, // m/s com o direcional todo
    sprint: 7.2,
    strafe: 3.4, // com alvo travado
    accel: 34,
    decel: 26,
    turn: 16, // rad/s
    postureRegen: 22,
    focusMax: 3,
    focusPerHit: 0.07,
    healFrac: 0.32,
  },
  // ações do jogador: dur = duração total; hit = instante do impacto; cancel = a partir de quando
  // aceita o próximo comando; lunge = avanço (m) entre lungeT[0] e lungeT[1]
  moves: {
    // combinações (estilo controle de PS2): □ = corte, △ = forte. `next` = o que sai apertando □ de
    // novo na janela; `nextH` = o que sai apertando △. □□ = corte + chute, □□□ = revés,
    // □□□□ = golpe final, □△ = corte duplo, □□△ = redemoinho, △□ = forte + revés.
    L1: { dur: 0.42, hit: 0.15, cancel: 0.25, dmg: 12, post: 9, range: 2.35, arc: 120, push: 0.45, lunge: 1.1, lungeT: [0.03, 0.15], stop: 0.05, clip: 'klAtk1', next: 'K1', nextH: 'H2' },
    K1: { dur: 0.5, hit: 0.18, cancel: 0.3, dmg: 6, post: 30, range: 2.1, arc: 100, push: 2.0, lunge: 0.8, lungeT: [0.03, 0.18], stop: 0.04, clip: 'blKick', guardBreak: true, kick: true, next: 'L3', nextH: 'HC' },
    H2: { dur: 0.76, hit: 0.3, cancel: 0.52, dmg: 28, post: 30, range: 2.8, arc: 160, push: 2.4, lunge: 1.2, lungeT: [0.1, 0.3], stop: 0.1, clip: 'blHeavy', heavy: true, guardBreak: true, next: 'L3', nextH: null },
    L2: { dur: 0.42, hit: 0.15, cancel: 0.25, dmg: 13, post: 10, range: 2.35, arc: 120, push: 0.45, lunge: 1.0, lungeT: [0.03, 0.15], stop: 0.05, clip: 'klAtk2', next: 'L3' },
    L3: { dur: 0.46, hit: 0.16, cancel: 0.28, dmg: 14, post: 11, range: 2.4, arc: 140, push: 0.55, lunge: 1.0, lungeT: [0.03, 0.16], stop: 0.06, clip: 'blCutL3', next: 'L4', nextH: 'HC' },
    L4: { dur: 0.8, hit: 0.32, cancel: 0.56, dmg: 26, post: 24, range: 2.7, arc: 170, push: 2.2, lunge: 1.5, lungeT: [0.1, 0.32], stop: 0.1, clip: 'klAtk3', heavy: true, next: null },
    H: { dur: 0.84, hit: 0.4, cancel: 0.6, dmg: 30, post: 34, range: 2.8, arc: 160, push: 2.6, lunge: 1.4, lungeT: [0.18, 0.4], stop: 0.1, clip: 'blHeavy', heavy: true, guardBreak: true, next: 'L3' },
    HC: { dur: 0.9, hit: 0.3, cancel: 0.62, dmg: 56, post: 70, range: 3.3, arc: 360, push: 3.4, lunge: 0.6, lungeT: [0.1, 0.3], stop: 0.16, clip: 'blSpin', heavy: true, guardBreak: true, unblockable: true, next: null },
    K: { dur: 0.52, hit: 0.2, cancel: 0.36, dmg: 4, post: 30, range: 2.0, arc: 90, push: 2.4, lunge: 0.7, lungeT: [0.05, 0.2], stop: 0.04, clip: 'blKick', guardBreak: true, kick: true, next: null },
    // investida: correndo + corte = estocada longa que atravessa a guarda
    R: { dur: 0.66, hit: 0.22, cancel: 0.44, dmg: 22, post: 28, range: 2.6, arc: 80, push: 1.8, lunge: 2.6, lungeT: [0.0, 0.22], stop: 0.1, clip: 'klDashHit', heavy: true, guardBreak: true, next: 'L2' },
    // ataque aéreo: desce cravando a lâmina; o impacto é no pouso (área em volta)
    P: { dur: 0.42, hit: 0, cancel: 0.26, dmg: 34, post: 40, range: 2.6, arc: 360, push: 2.2, lunge: 0, lungeT: [0, 0.01], stop: 0.1, clip: 'blPlunge', heavy: true, guardBreak: true, unblockable: true, next: null },
    C: { dur: 0.5, hit: 0.13, cancel: 0.3, dmg: 26, post: 40, range: 2.7, arc: 150, push: 1.6, lunge: 1.8, lungeT: [0.0, 0.13], stop: 0.12, clip: 'klDashHit', heavy: true, guardBreak: true, next: 'L2' },
  },
  jump: { v0: 7.2, g: 24, airAccel: 9, land: 0.14, landHard: 0.3, plungeG: 60, plungeHang: 0.12 },
  vault: { dur: 0.46, durAir: 0.34, reach: 0.65, minH: 0.35, maxH: 1.75, catch: 1.15 },
  souls: { delay: 0.9, red: 0.02, blue: 0.1 },
  chargeMin: 0.42, // segurar o forte além disso carrega o giro
  dodge: { dur: 0.38, dist: 4.0, iframes: 0.24, perfect: 0.16, cancel: 0.28, cooldown: 0.12, counterWindow: 0.9 },
  parryWindow: 0.16,
  blockChip: 0.12, // fração do dano que passa pela guarda
  blockPost: 0.85, // dano de postura no jogador por ponto de dano defendido
  finisher: { range: 2.8, dur: 1.3, kill: 0.62, heal: 0.1, fear: 4.5 },
  heal: { dur: 1.0, at: 0.55 },
  hitstop: { light: 0.05, heavy: 0.09, parry: 0.12, finisher: 0.18, block: 0.04 },
  comboReset: 2.6,
  // inimigos: passo para trás (esquiva), defesa por reação e o ritmo dos passos curtos medindo distância
  foeEvade: { dur: 0.36, dist: 2.2 },
  foeGuard: 0.75,
  foeStep: { every: [0.55, 1.4], speed: 2.6 },
  arena: 17.5,
};

// Inimigos. Ataques: windup = antes do impacto (telegrafado), hit = instante do impacto,
// dur = total, red = imbloqueável (brilho vermelho), knock = derruba o jogador.
export const FOES = {
  soldado: {
    name: 'Soldado', model: 'espadachim', hp: 70, posture: 70, radius: 0.45, run: 4.3, walk: 1.7, regen: 14, scale: 1,
    guard: 0.35, evade: 0.18, riposte: 0.25, armor: 0, flinch: true, souls: 2,
    attacks: [
      { clip: 'swAttackH', dur: 1.05, hit: 0.6, dmg: 14, range: 2.3, arc: 100, lunge: 1.0, chain: 1 },
      { clip: 'swAttackV', dur: 0.95, hit: 0.5, dmg: 13, range: 2.2, arc: 70, lunge: 0.8 },
    ],
  },
  lanceiro: {
    name: 'Lanceiro', model: 'lanceiro', hp: 60, posture: 60, radius: 0.45, run: 4.5, walk: 1.8, regen: 14, scale: 1,
    guard: 0.15, evade: 0.4, riposte: 0.2, armor: 0, flinch: true, souls: 2,
    attacks: [
      { clip: 'spThrust', dur: 1.1, hit: 0.66, dmg: 15, range: 3.3, arc: 40, lunge: 1.4 },
      { clip: 'spThrust', dur: 1.35, hit: 0.9, dmg: 26, range: 3.8, arc: 36, lunge: 2.4, red: true, weight: 0.35 },
    ],
  },
  bruto: {
    name: 'Bruto', model: 'pirata_veterano', hp: 260, posture: 180, radius: 0.62, run: 3.6, walk: 1.4, regen: 9, scale: 1.22,
    guard: 0, evade: 0, riposte: 0, armor: 1, flinch: false, souls: 5,
    attacks: [
      { clip: 'swAttackV', dur: 1.6, hit: 0.98, dmg: 30, range: 2.9, arc: 110, lunge: 1.0, knock: true },
      { clip: 'swAttackH', dur: 1.75, hit: 1.1, dmg: 34, range: 3.5, arc: 220, lunge: 0.6, red: true, knock: true, low: true, weight: 0.4 },
    ],
  },
  capitao: {
    name: 'Capitão Vermelho', model: 'pirata_capitao', hp: 560, posture: 240, radius: 0.5, run: 4.8, walk: 2.0, regen: 16, scale: 1.08,
    guard: 0.5, evade: 0.25, riposte: 0.5, armor: 0.5, flinch: false, boss: true, souls: 8,
    attacks: [
      { clip: 'swAttackH', dur: 0.85, hit: 0.42, dmg: 16, range: 2.5, arc: 110, lunge: 1.2, chain: 1 },
      { clip: 'swAttackV', dur: 0.8, hit: 0.4, dmg: 16, range: 2.4, arc: 80, lunge: 1.0, chain: 1 },
      { clip: 'swAttackH', dur: 1.05, hit: 0.55, dmg: 24, range: 2.7, arc: 140, lunge: 1.6 },
      { clip: 'blThrust', dur: 1.25, hit: 0.85, dmg: 34, range: 5.2, arc: 50, lunge: 4.2, red: true, knock: true, weight: 0.4 },
    ],
  },
};

export const WAVES = [
  { name: 'Primeira onda', foes: ['soldado', 'soldado', 'soldado', 'soldado'] },
  { name: 'Segunda onda', foes: ['soldado', 'soldado', 'lanceiro', 'lanceiro', 'soldado'] },
  { name: 'Terceira onda', foes: ['bruto', 'soldado', 'lanceiro', 'soldado', 'lanceiro'] },
  { name: 'O Capitão', foes: ['capitao', 'soldado', 'soldado'] },
];

export const DIFFICULTY = {
  facil: { tokens: 1, dmg: 0.6, cooldown: [2.0, 3.6], react: 0.6 },
  normal: { tokens: 2, dmg: 1, cooldown: [1.3, 2.6], react: 0.85 },
  dificil: { tokens: 3, dmg: 1.35, cooldown: [0.8, 1.8], react: 1 },
};

const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const smooth = (u) => u * u * (3 - 2 * u);

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** Mapa pequeno: pátio circular com colunas, poço e muretas. */
export function arenaLayout() {
  const obstacles = [];
  // colunas em anel interno (algumas quebradas)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    obstacles.push({ x: Math.sin(a) * 10.5, z: Math.cos(a) * 10.5, r: 0.75, kind: i % 3 === 1 ? 'broken' : 'pillar' });
  }
  obstacles.push({ x: 0, z: -4.2, r: 1.35, kind: 'well' });
  // `h` = dá para subir (altura do topo em metros); sem `h` é parede
  obstacles.push({ x: 6.2, z: 5.8, r: 0.9, h: 1.0, kind: 'crates' });
  obstacles.push({ x: -7.4, z: 3.6, r: 0.8, h: 0.85, kind: 'rock' });
  obstacles.push({ x: -9.4, z: -7.4, r: 2.0, h: 1.15, kind: 'dais' });
  // portões de onde chegam os inimigos
  const gates = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    return { x: Math.sin(a) * 16.2, z: Math.cos(a) * 16.2, yaw: wrap(a + Math.PI) };
  });
  return { radius: TUNING.arena, obstacles, gates };
}

export function createWorld({ seed = 1, difficulty = 'normal', waves = WAVES } = {}) {
  const w = {
    t: 0,
    rand: rng(seed),
    diff: DIFFICULTY[difficulty] ?? DIFFICULTY.normal,
    difficulty,
    map: arenaLayout(),
    actors: [],
    events: [],
    nextId: 1,
    hitstop: 0,
    slow: { t: 0, scale: 1 },
    combo: { n: 0, t: 0, best: 0 },
    waves,
    wave: -1,
    waveT: 1.2,
    state: 'play', // play | win | lose
    stats: { hits: 0, parries: 0, perfectDodges: 0, finishers: 0, kills: 0, damageTaken: 0, bestCombo: 0, time: 0 },
    lock: null,
    souls: [],
  };
  const P = TUNING.player;
  w.player = addActor(w, {
    team: 'player', type: 'kael', x: 0, z: 6, yaw: Math.PI, hp: P.hp, maxHp: P.hp, posture: 0, maxPosture: P.posture, radius: P.radius, focus: 1,
  });
  return w;
}

function addActor(w, o) {
  const a = {
    id: w.nextId++, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, state: 'idle', st: 0, move: null, moveT: 0, hitDone: new Set(),
    buffer: null, bufferT: 0, iframes: 0, blockT: -1, posture: 0, postureDelay: 0, alive: true, speed: 0,
    flinches: 0, flinchT: 0, cooldown: 1, token: false, circleDir: 1, circleT: 0, chain: 0, red: false, glint: false,
    ...o,
  };
  w.actors.push(a);
  return a;
}

function spawnWave(w) {
  w.wave++;
  const def = w.waves[w.wave];
  const gates = w.map.gates;
  def.foes.forEach((type, i) => {
    const F = FOES[type];
    const g = gates[(i + w.wave) % gates.length];
    const side = (Math.floor(i / gates.length) - 0.5) * 1.6;
    const a = addActor(w, {
      team: 'enemy', type, x: g.x + Math.cos(g.yaw) * side, z: g.z - Math.sin(g.yaw) * side, yaw: g.yaw,
      hp: F.hp, maxHp: F.hp, maxPosture: F.posture, radius: F.radius * F.scale, F,
      state: 'enter', cooldown: 1.4 + w.rand() * 1.5 + i * 0.35, circleDir: w.rand() < 0.5 ? -1 : 1,
    });
    a.enterT = 0.9 + i * 0.25;
  });
  w.events.push({ type: 'wave', index: w.wave, name: def.name, count: def.foes.length, boss: def.foes.includes('capitao') });
}

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

function setState(a, s) {
  a.state = s;
  a.st = 0;
}

function startMove(w, a, key, def) {
  a.move = { key, ...def };
  a.moveT = 0;
  a.hitDone = new Set();
  a.lungeDone = 0;
  setState(a, 'attack');
}

/** Escolhe o alvo do golpe: o mais perto na direção pedida (ímã de alvo). */
function pickTarget(w, a, dirYaw, maxD = 5.5) {
  let best = null, bs = Infinity;
  for (const e of w.actors) {
    if (e.team === a.team || !e.alive || e.state === 'enter') continue;
    const d = Math.sqrt(dist2(a, e));
    if (d > maxD) continue;
    const da = Math.abs(wrap(yawTo(a, e) - dirYaw));
    if (da > 1.4 && d > 2.2) continue;
    const s = d + da * 2.2 + (e.state === 'broken' ? -3 : 0);
    if (s < bs) {
      bs = s;
      best = e;
    }
  }
  return best;
}

/** Entrada do jogador (um quadro). Botões *Pressed são bordas; *Held são estados. */
export function emptyInput() {
  return { mx: 0, mz: 0, sprint: false, light: false, heavy: false, heavyHeld: false, dodge: false, block: false, blockPressed: false, kick: false, heal: false, lock: false, jump: false };
}

export function step(w, rdt, input = emptyInput()) {
  w.events.length = 0;
  if (w.state !== 'play') {
    w.t += rdt;
    // os corpos continuam caindo
    for (const a of w.actors) a.st += rdt;
    return;
  }
  // entradas do quadro ficam guardadas mesmo durante a pausa de impacto
  bufferInput(w, input);
  if (w.hitstop > 0) {
    w.hitstop -= rdt;
    return;
  }
  if (w.slow.t > 0) {
    w.slow.t -= rdt;
    if (w.slow.t <= 0) w.slow.scale = 1;
  }
  const dt = rdt * (w.slow.t > 0 ? w.slow.scale : 1);
  w.t += dt;
  w.stats.time += rdt;

  // ondas
  const foes = w.actors.filter((a) => a.team === 'enemy' && a.alive);
  if (!foes.length) {
    if (w.wave >= w.waves.length - 1) {
      if (w.wave >= 0 && !w.souls.length) {
        w.state = 'win';
        w.events.push({ type: 'win' });
        return;
      }
    }
    w.waveT -= rdt;
    if (w.waveT <= 0) {
      spawnWave(w);
      w.waveT = 2.6;
    }
  }

  if (w.combo.n && (w.combo.t += rdt) > TUNING.comboReset) w.combo.n = 0;
  if (w.lock) {
    const l = w.actors.find((a) => a.id === w.lock);
    if (!l || !l.alive || dist2(l, w.player) > 26 * 26) w.lock = null;
  }

  updatePlayer(w, dt, input);
  assignTokens(w);
  for (const a of w.actors) if (a.team === 'enemy') updateEnemy(w, a, dt);
  physics(w, dt);
  updateSouls(w, dt);
  if (w.player.hp <= 0 && w.state === 'play') {
    w.state = 'lose';
    w.events.push({ type: 'lose' });
  }
}

function bufferInput(w, inp) {
  const p = w.player;
  const press = inp.light ? 'light' : inp.heavy ? 'heavy' : inp.kick ? 'kick' : inp.dodge ? 'dodge' : inp.jump ? 'jump' : inp.heal ? 'heal' : null;
  if (press) {
    p.buffer = press;
    p.bufferT = 0;
    p.bufferDir = moveYaw(inp, p.yaw);
  }
  if (inp.blockPressed) p.blockPress = w.t;
  if (inp.lock) {
    if (w.lock) w.lock = null;
    else {
      const t = pickTarget(w, p, p.yaw, 18);
      w.lock = t ? t.id : null;
    }
  }
}

function moveYaw(inp, fallback) {
  return Math.hypot(inp.mx, inp.mz) > 0.2 ? Math.atan2(inp.mx, inp.mz) : fallback;
}

// ------------------------------------------------------------------------------- jogador
function updatePlayer(w, dt, inp) {
  const p = w.player;
  const P = TUNING.player;
  p.st += dt;
  p.bufferT += dt;
  if (p.bufferT > 0.35) p.buffer = null;
  if (p.iframes > 0) p.iframes -= dt;
  if (p.dodgeCd > 0) p.dodgeCd -= dt;
  if (p.counterT > 0) p.counterT -= dt;
  p.postureDelay -= dt;
  if (p.postureDelay <= 0 && p.state !== 'block') p.posture = Math.max(0, p.posture - P.postureRegen * dt);
  if (!p.alive) return;

  const mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
  const lockT = w.lock ? w.actors.find((a) => a.id === w.lock) : null;
  const free = p.state === 'idle' || p.state === 'move' || p.state === 'block';

  // no ar: controle reduzido; corte ou forte vira o ataque aéreo
  if (p.state === 'air') {
    const J = TUNING.jump;
    const b = p.buffer;
    if ((b === 'light' || b === 'heavy') && p.y - groundAt(w, p.x, p.z) > 0.3) {
      p.buffer = null;
      startPlunge(w, p, lockT);
      return;
    }
    if (mag > 0.1) {
      const my = Math.atan2(inp.mx, inp.mz);
      const s = Math.max(p.airSpeed ?? 0, P.run * mag);
      accelerate(p, Math.sin(my) * s, Math.cos(my) * s, J.airAccel, dt);
      p.yaw = turnTo(p.yaw, lockT ? yawTo(p, lockT) : my, 5 * dt);
    }
    return;
  }
  if (p.state === 'plunge') {
    runPlunge(w, p, dt);
    if (!(p.plungeLand >= 0 && p.st - p.plungeLand >= TUNING.moves.P.cancel && p.buffer)) return;
  }
  if (p.state === 'vault') {
    runVault(w, p, dt);
    return;
  }

  // carga do golpe forte (segurar)
  if (p.state === 'charge') {
    p.yaw = turnTo(p.yaw, lockT ? yawTo(p, lockT) : moveYaw(inp, p.yaw), 6 * dt);
    if (!inp.heavyHeld || p.st > 0.95) startMove(w, p, p.st >= TUNING.chargeMin ? 'HC' : 'H', TUNING.moves[p.st >= TUNING.chargeMin ? 'HC' : 'H']);
    if (p.state === 'attack') {
      aimMove(w, p, p.yaw);
      w.events.push({ type: 'swing', who: p.id, move: p.move.key });
      foesReact(w, p);
    }
    damp(p, dt, P.decel);
    return;
  }

  // ação pronta para ser trocada? (livre ou na janela de cancelamento)
  const cancelable =
    free ||
    (p.state === 'attack' && p.moveT >= p.move.cancel) ||
    (p.state === 'dodge' && p.st >= TUNING.dodge.cancel) ||
    p.state === 'land' ||
    p.state === 'plunge' ||
    (p.state === 'hit' && p.st > 0.32 && p.buffer === 'dodge');
  if (cancelable && p.buffer) {
    const b = p.buffer;
    const dirYaw = p.bufferDir ?? p.yaw;
    if (b === 'jump') {
      p.buffer = null;
      startJump(w, p, inp, dirYaw);
      return;
    }
    if (b === 'dodge' && !(p.dodgeCd > 0)) {
      p.buffer = null;
      const yaw = Math.hypot(inp.mx, inp.mz) > 0.2 ? Math.atan2(inp.mx, inp.mz) : p.yaw + Math.PI;
      p.dodgeYaw = yaw;
      p.dodgeRel = wrap(yaw - p.yaw);
      p.dodgeFrom = { x: p.x, z: p.z };
      p.perfectChecked = false;
      setState(p, 'dodge');
      p.iframes = TUNING.dodge.iframes;
      w.events.push({ type: 'dodge', who: p.id, rel: p.dodgeRel });
    } else if (b === 'light' || b === 'heavy' || b === 'kick') {
      p.buffer = null;
      // execução: alvo com a postura quebrada ao alcance
      const broken = w.actors.find((e) => e.team === 'enemy' && e.alive && e.state === 'broken' && dist2(p, e) < TUNING.finisher.range ** 2);
      if (b === 'light' && broken) {
        startFinisher(w, p, broken);
        return;
      }
      let key;
      if (b === 'light') {
        if (p.counterT > 0) key = 'C';
        else if (p.state === 'move' && p.sprinting && p.speed > 5.5) key = 'R';
        else if (p.state === 'attack' && p.move.next) key = p.move.next;
        else key = 'L1';
        p.counterT = 0;
      } else if (b === 'kick') key = 'K';
      else if (p.state === 'attack' && p.move.nextH) key = p.move.nextH;
      else {
        // forte: segurar carrega
        setState(p, 'charge');
        p.move = null;
        w.events.push({ type: 'charge', who: p.id });
        return;
      }
      startMove(w, p, key, TUNING.moves[key]);
      aimMove(w, p, lockT ? yawTo(p, lockT) : dirYaw);
      w.events.push({ type: 'swing', who: p.id, move: key });
      foesReact(w, p);
    } else if (b === 'heal' && p.focus >= 1 && p.hp < p.maxHp) {
      p.buffer = null;
      setState(p, 'heal');
      p.healed = false;
      w.events.push({ type: 'healStart', who: p.id });
    }
  }

  switch (p.state) {
    case 'idle':
    case 'move':
    case 'block': {
      const blocking = inp.block;
      if (blocking && p.state !== 'block') {
        setState(p, 'block');
        if (p.blockPress === undefined || w.t - p.blockPress > 0.05) p.blockPress = w.t;
      } else if (!blocking && p.state === 'block') setState(p, mag > 0.1 ? 'move' : 'idle');
      const blk = p.state === 'block';
      let speed = 0, yawWant = p.yaw;
      if (mag > 0.1) {
        const my = Math.atan2(inp.mx, inp.mz);
        speed = blk ? 1.8 * mag : lockT ? P.strafe * mag : inp.sprint ? P.sprint : P.run * Math.max(0.4, mag);
        if (lockT && !inp.sprint) yawWant = yawTo(p, lockT);
        else yawWant = blk && lockT ? yawTo(p, lockT) : my;
        accelerate(p, Math.sin(my) * speed, Math.cos(my) * speed, P.accel, dt);
        if (!blk) p.state = 'move';
      } else {
        if (lockT) yawWant = yawTo(p, lockT);
        damp(p, dt, P.decel);
        if (!blk && p.state === 'move' && Math.hypot(p.vx, p.vz) < 0.3) p.state = 'idle';
      }
      p.sprinting = inp.sprint && !lockT && mag > 0.1;
      p.yaw = turnTo(p.yaw, yawWant, P.turn * dt);
      break;
    }
    case 'attack':
      p.moveT += dt;
      runLunge(w, p, dt);
      if (p.moveT >= p.move.hit && !p.hitDone.has(-1)) {
        p.hitDone.add(-1);
        resolveSwing(w, p);
      }
      if (p.moveT >= p.move.dur) {
        p.move = null;
        setState(p, 'idle');
      }
      break;
    case 'dodge': {
      const D = TUNING.dodge;
      const u0 = clamp((p.st - dt) / D.dur, 0, 1), u1 = clamp(p.st / D.dur, 0, 1);
      // curva de deslocamento: arranque forte, frenagem no fim
      const f = (u) => 1 - (1 - u) ** 2.4;
      const d = (f(u1) - f(u0)) * D.dist;
      p.vx = p.vz = 0;
      slide(w, p, Math.sin(p.dodgeYaw) * d, Math.cos(p.dodgeYaw) * d);
      if (p.st >= D.dur) {
        setState(p, 'idle');
        p.dodgeCd = D.cooldown;
      }
      break;
    }
    case 'heal':
      damp(p, dt, P.decel);
      if (!p.healed && p.st >= TUNING.heal.at) {
        p.healed = true;
        p.focus -= 1;
        const amt = Math.round(p.maxHp * P.healFrac);
        p.hp = Math.min(p.maxHp, p.hp + amt);
        w.events.push({ type: 'heal', who: p.id, amount: amt });
      }
      if (p.st >= TUNING.heal.dur) setState(p, 'idle');
      break;
    case 'hit':
      damp(p, dt, 14);
      if (p.st >= p.hitDur) setState(p, 'idle');
      break;
    case 'land':
      damp(p, dt, P.decel * (p.hardLand ? 1 : 0.4));
      if (p.st >= (p.hardLand ? TUNING.jump.landHard : TUNING.jump.land)) setState(p, mag > 0.1 ? 'move' : 'idle');
      break;
    case 'plunge':
      setState(p, 'idle');
      break;
    case 'guardBroken':
      damp(p, dt, 10);
      if (p.st >= 1.1) setState(p, 'idle');
      break;
    case 'down':
      damp(p, dt, 8);
      if (p.st >= 1.05) {
        setState(p, 'getup');
        p.iframes = 0.75;
      }
      break;
    case 'getup':
      if (p.st >= 0.7) setState(p, 'idle');
      break;
    case 'finisher':
      runFinisher(w, p, dt);
      break;
  }
}

// ------------------------------------------------------------------------------- pulo e escalada
/** Altura do chão sob um ponto (topo de pedra, caixotes, estrado). */
export function groundAt(w, x, z) {
  let g = 0;
  for (const o of w.map.obstacles) {
    if (o.h === undefined || o.h <= g) continue;
    if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r) g = o.h;
  }
  return g;
}

/** Borda alcançável à frente (para subir com a mão). */
function findLedge(w, p, yaw) {
  const V = TUNING.vault;
  let best = null, bd = Infinity;
  for (const o of w.map.obstacles) {
    if (o.h === undefined) continue;
    const dh = o.h - p.y;
    if (dh < V.minH || dh > V.maxH) continue;
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    const gap = d - o.r - p.radius;
    if (gap > V.reach) continue;
    if (Math.abs(wrap(Math.atan2(o.x - p.x, o.z - p.z) - yaw)) > 1.15 && gap > 0.05) continue;
    if (gap < bd) {
      bd = gap;
      best = o;
    }
  }
  return best;
}

function startJump(w, p, inp, dirYaw) {
  const ledge = findLedge(w, p, dirYaw);
  if (ledge) return startVault(w, p, ledge, false);
  setState(p, 'air');
  p.move = null;
  p.vy = TUNING.jump.v0;
  p.airSpeed = Math.hypot(p.vx, p.vz);
  p.jumpFrom = p.y;
  w.events.push({ type: 'jump', who: p.id, x: p.x, z: p.z });
}

function startVault(w, p, o, fromAir) {
  const V = TUNING.vault;
  const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1;
  const inset = Math.max(0, o.r - 0.6);
  setState(p, 'vault');
  p.move = null;
  p.vaultDur = fromAir ? V.durAir : V.dur;
  p.vFrom = { x: p.x, y: p.y, z: p.z };
  p.vTo = { x: o.x + (dx / l) * inset, y: o.h, z: o.z + (dz / l) * inset };
  p.yaw = Math.atan2(-dx, -dz);
  p.vx = p.vz = p.vy = p.kx = p.kz = 0;
  w.events.push({ type: 'vault', who: p.id, x: p.x, z: p.z, h: o.h, air: fromAir });
}

function runVault(w, p, dt) {
  const u = clamp(p.st / p.vaultDur, 0, 1);
  const a = p.vFrom, b = p.vTo;
  // primeiro sobe (mão na borda, puxa o corpo), depois passa a perna e avança
  const uy = smooth(clamp(u / 0.62, 0, 1));
  const ux = smooth(clamp((u - 0.22) / 0.78, 0, 1));
  p.y = a.y + (b.y - a.y) * uy + Math.sin(Math.PI * clamp(u / 0.8, 0, 1)) * 0.18;
  p.x = a.x + (b.x - a.x) * ux;
  p.z = a.z + (b.z - a.z) * ux;
  p.vx = p.vz = p.vy = 0;
  if (u >= 1) {
    p.y = b.y;
    p.hardLand = false;
    setState(p, 'land');
  }
}

function startPlunge(w, p, lockT) {
  setState(p, 'plunge');
  const t = lockT ?? pickTarget(w, p, p.yaw, 4.5);
  p.target = t ? t.id : null;
  if (t) p.yaw = yawTo(p, t);
  p.move = { key: 'P', ...TUNING.moves.P };
  p.plungeLand = -1;
  p.vy = 2.2;
  w.events.push({ type: 'swing', who: p.id, move: 'P' });
}

/** Queda do ataque aéreo: procura o alvo embaixo; o golpe sai ao tocar o chão. */
function runPlunge(w, p, dt) {
  if (p.plungeLand >= 0) {
    damp(p, dt, 30);
    if (p.st - p.plungeLand >= TUNING.moves.P.dur) {
      p.move = null;
      setState(p, 'idle');
    }
    return;
  }
  const t = p.target && w.actors.find((e) => e.id === p.target && e.alive);
  if (t) {
    const d = Math.sqrt(dist2(p, t));
    const want = Math.max(0, d - t.radius - 0.7);
    const s = Math.min(want / 0.2, 7);
    accelerate(p, Math.sin(yawTo(p, t)) * s, Math.cos(yawTo(p, t)) * s, 40, dt);
    p.yaw = turnTo(p.yaw, yawTo(p, t), 10 * dt);
  } else damp(p, dt, 6);
}

/** Chamado pela física quando o jogador toca o chão. */
function landed(w, p, vy) {
  if (p.state === 'plunge' && p.plungeLand < 0) {
    p.plungeLand = p.st;
    p.vx = p.vz = 0;
    const m = p.move;
    let n = 0;
    for (const e of w.actors) {
      if (e.team === p.team || !e.alive || e.state === 'enter' || e.state === 'executed') continue;
      if (Math.abs(e.y - p.y) > 1.4) continue;
      if (Math.sqrt(dist2(p, e)) - e.radius > m.range) continue;
      n++;
      hitEnemy(w, p, e, m);
    }
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.heavy);
    w.events.push({ type: 'plunge', who: p.id, x: p.x, z: p.z, hits: n });
    return;
  }
  if (p.state === 'air') {
    p.hardLand = vy < -10;
    setState(p, 'land');
    p.vx *= 0.5;
    p.vz *= 0.5;
    w.events.push({ type: 'land', who: p.id, x: p.x, z: p.z, hard: p.hardLand });
  }
}

function aimMove(w, p, dirYaw) {
  const t = pickTarget(w, p, dirYaw, p.move.key === 'C' ? 7 : 5.5);
  p.target = t ? t.id : null;
  // giro imediato para o alvo (ímã); sem alvo, para onde o jogador aponta
  p.yaw = t ? yawTo(p, t) : dirYaw;
  // avanço limitado: para a ~1,3 m do alvo, nunca o atravessa
  if (t) {
    const d = Math.sqrt(dist2(p, t)) - p.radius - t.radius;
    p.lungeLen = clamp(d - 0.55, 0, Math.max(p.move.lunge, d > 3 ? p.move.lunge * 2.2 : p.move.lunge));
  } else p.lungeLen = p.move.lunge * 0.6;
}

function runLunge(w, a, dt) {
  const m = a.move;
  const [t0, t1] = m.lungeT;
  const u0 = clamp((a.moveT - dt - t0) / (t1 - t0), 0, 1), u1 = clamp((a.moveT - t0) / (t1 - t0), 0, 1);
  const d = (smooth(u1) - smooth(u0)) * (a.lungeLen ?? m.lunge);
  a.vx = a.vz = 0;
  if (d > 0) {
    // acompanha o alvo enquanto avança (corrige o rumo até o impacto)
    const t = a.target && w.actors.find((e) => e.id === a.target);
    if (t && a.moveT < m.hit) a.yaw = turnTo(a.yaw, yawTo(a, t), 12 * dt);
    slide(w, a, Math.sin(a.yaw) * d, Math.cos(a.yaw) * d);
  }
}

/** Aplica o golpe do jogador em todos os inimigos dentro do arco. */
function resolveSwing(w, p) {
  const m = p.move;
  let any = false;
  for (const e of w.actors) {
    if (e.team === p.team || !e.alive || e.state === 'enter' || e.state === 'executed') continue;
    if (Math.abs(e.y - p.y) > 1.4) continue;
    const d = Math.sqrt(dist2(p, e)) - e.radius;
    if (d > m.range) continue;
    const da = Math.abs(wrap(yawTo(p, e) - p.yaw));
    if (da > (m.arc / 2) * D2R && d > 0.6) continue;
    any = true;
    hitEnemy(w, p, e, m);
  }
  if (!any) w.events.push({ type: 'whiff', who: p.id, move: m.key });
}

function hitEnemy(w, p, e, m) {
  const F = e.F;
  const dirYaw = yawTo(p, e);
  const front = Math.abs(wrap(e.yaw - (dirYaw + Math.PI))) < 1.2;
  // guarda do inimigo (escudo/espada): defende cortes leves de frente
  const guarding = front && (e.state === 'guard' || ((e.state === 'circle' || e.state === 'idle' || e.state === 'recover') && w.rand() < F.guard * 0.5));
  if (guarding && !m.guardBreak && !m.unblockable) {
    e.posture += m.post * 0.5;
    e.postureDelay = 1.2;
    setState(e, 'guard');
    e.guardHits = (e.guardHits ?? 0) + 1;
    e.yaw = dirYaw + Math.PI;
    knock(e, dirYaw, 0.35);
    // rebote: o jogador recua
    knock(p, dirYaw + Math.PI, 0.35);
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.block);
    w.events.push({ type: 'deflect', who: e.id, by: p.id, x: (p.x + e.x) / 2, z: (p.z + e.z) / 2 });
    if (e.posture >= e.maxPosture) breakPosture(w, e, dirYaw);
    else if (e.guardHits >= 3 || (m.key !== 'L1' && w.rand() < (F.riposte ?? 0) * w.diff.react)) {
      // contra-ataque: depois de defender três vezes, ou na hora (quem tem riposta)
      e.guardHits = 0;
      enemyAttack(w, e, 0, true);
      w.events.push({ type: 'riposte', who: e.id });
    }
    return;
  }
  const counter = m.key === 'C';
  const dmg = Math.round(m.dmg * (e.state === 'broken' ? 1.5 : 1) * (e.state === 'attack' && !m.heavy ? 1.15 : 1));
  e.hp -= dmg;
  e.posture += m.post * (e.state === 'attack' ? 1.25 : 1) * (counter ? 1.4 : 1);
  e.postureDelay = 1.6;
  w.stats.hits++;
  w.combo.n++;
  w.combo.t = 0;
  w.combo.best = Math.max(w.combo.best, w.combo.n);
  w.stats.bestCombo = w.combo.best;
  p.focus = Math.min(TUNING.player.focusMax, p.focus + TUNING.player.focusPerHit * (m.heavy ? 2 : 1));
  const heavy = !!m.heavy;
  w.hitstop = Math.max(w.hitstop, heavy ? TUNING.hitstop.heavy : TUNING.hitstop.light);
  w.events.push({ type: 'hit', who: e.id, by: p.id, dmg, heavy, move: m.key, kick: !!m.kick, dir: dirYaw, x: e.x, z: e.z, combo: w.combo.n });
  if (e.hp <= 0) return kill(w, e, dirYaw, heavy ? 3.2 : 1.6);
  if (e.posture >= e.maxPosture) return breakPosture(w, e, dirYaw);
  // reação: armadura (bruto/capitão) só cede a golpes pesados
  const armored = F.armor >= 1 ? !m.guardBreak : F.armor > 0 ? !heavy && e.state === 'attack' : false;
  if (armored) {
    knock(e, dirYaw, m.push * 0.2);
    return;
  }
  // golpes seguidos: depois de 4 reações em 2 s, o inimigo aguenta e devolve
  e.flinches = e.flinchT > 0 ? e.flinches + 1 : 1;
  e.flinchT = 2;
  if (e.flinches >= 5 && !heavy) {
    e.flinches = 0;
    knock(e, dirYaw, m.push * 0.4);
    enemyAttack(w, e, 0, true);
    return;
  }
  knock(e, dirYaw, m.push);
  setState(e, heavy && m.push > 2 ? 'stagger' : 'hit');
  e.hitHeavy = heavy;
  e.move = null;
  e.red = e.glint = false;
  e.yaw = dirYaw + Math.PI;
}

function breakPosture(w, e, dirYaw) {
  setState(e, 'broken');
  e.move = null;
  e.red = e.glint = false;
  e.posture = e.maxPosture;
  e.yaw = dirYaw + Math.PI;
  knock(e, dirYaw, 0.8);
  w.hitstop = Math.max(w.hitstop, TUNING.hitstop.heavy);
  w.events.push({ type: 'postureBreak', who: e.id, x: e.x, z: e.z });
}

function kill(w, e, dirYaw, push) {
  e.alive = false;
  e.hp = 0;
  setState(e, 'dead');
  e.move = null;
  e.red = e.glint = false;
  e.yaw = dirYaw + Math.PI;
  knock(e, dirYaw, push);
  w.stats.kills++;
  if (w.lock === e.id) w.lock = null;
  w.events.push({ type: 'death', who: e.id, x: e.x, z: e.z, dir: dirYaw });
  // almas: vermelhas (vida) e azuis (foco); execuções soltam mais azuis
  const finisher = w.player.state === 'finisher';
  const red = e.F.souls ?? 2;
  const blue = (finisher ? 2 : 0) + (w.rand() < 0.4 ? 1 : 0) + (e.F.boss ? 3 : 0);
  for (let i = 0; i < red + blue; i++) {
    const a = w.rand() * Math.PI * 2, s = 1 + w.rand() * 1.6;
    w.souls.push({
      kind: i < red ? 'red' : 'blue', x: e.x, y: 1.0 + w.rand() * 0.4, z: e.z,
      vx: Math.sin(a) * s, vy: 1.6 + w.rand() * 1.4, vz: Math.cos(a) * s, t: -i * 0.04,
    });
  }
}

function updateSouls(w, dt) {
  const p = w.player;
  const S = TUNING.souls;
  for (let i = w.souls.length - 1; i >= 0; i--) {
    const s = w.souls[i];
    s.t += dt;
    if (s.t < S.delay) {
      // flutua e se espalha, desacelerando
      const k = Math.exp(-3 * dt);
      s.vx *= k;
      s.vz *= k;
      s.vy = s.vy * k + Math.sin(s.t * 9 + i) * 0.4 * dt;
    } else {
      // voa para o peito do herói, cada vez mais rápido
      const tx = p.x - s.x, ty = p.y + 1.15 - s.y, tz = p.z - s.z;
      const l = Math.hypot(tx, ty, tz) || 1;
      const sp = 4 + (s.t - S.delay) * 30;
      const k = Math.min(1, 10 * dt);
      s.vx += ((tx / l) * sp - s.vx) * k;
      s.vy += ((ty / l) * sp - s.vy) * k;
      s.vz += ((tz / l) * sp - s.vz) * k;
      if (l < 0.4 || s.t > S.delay + 1.6) {
        w.souls.splice(i, 1);
        if (!p.alive) continue;
        if (s.kind === 'red') p.hp = Math.min(p.maxHp, p.hp + Math.max(1, Math.round(p.maxHp * S.red)));
        else p.focus = Math.min(TUNING.player.focusMax, p.focus + S.blue);
        w.events.push({ type: 'soul', kind: s.kind });
        continue;
      }
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;
  }
}

function startFinisher(w, p, e) {
  setState(p, 'finisher');
  p.move = null;
  p.target = e.id;
  p.iframes = TUNING.finisher.dur + 0.3;
  p.yaw = yawTo(p, e);
  p.vx = p.vz = 0;
  setState(e, 'executed');
  e.yaw = p.yaw + Math.PI;
  e.vx = e.vz = 0;
  // o alvo fica à distância certa da estocada
  const d = Math.sqrt(dist2(p, e));
  const want = 1.15 + e.radius * 0.5;
  p.fromX = p.x;
  p.fromZ = p.z;
  p.toX = e.x - Math.sin(p.yaw) * want;
  p.toZ = e.z - Math.cos(p.yaw) * want;
  if (d < want) {
    p.toX = p.x;
    p.toZ = p.z;
  }
  w.slow = { t: 0.9, scale: 0.45 };
  w.events.push({ type: 'finisherStart', who: e.id, by: p.id, x: e.x, z: e.z });
}

function runFinisher(w, p, dt) {
  const F = TUNING.finisher;
  const e = w.actors.find((a) => a.id === p.target);
  const u = clamp(p.st / 0.22, 0, 1);
  p.x = p.fromX + (p.toX - p.fromX) * smooth(u);
  p.z = p.fromZ + (p.toZ - p.fromZ) * smooth(u);
  if (e && e.alive && p.st >= F.kill) {
    const dirYaw = p.yaw;
    w.stats.finishers++;
    kill(w, e, dirYaw, 1.2);
    w.events.push({ type: 'finisher', who: e.id, by: p.id, x: e.x, z: e.z, dir: dirYaw });
    w.hitstop = TUNING.hitstop.finisher;
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * F.heal));
    p.focus = Math.min(TUNING.player.focusMax, p.focus + 1);
    w.combo.n += 3;
    w.combo.t = 0;
    w.combo.best = Math.max(w.combo.best, w.combo.n);
    w.stats.bestCombo = w.combo.best;
    // os outros recuam com medo
    for (const o of w.actors) {
      if (o.team !== 'enemy' || !o.alive || o.F.boss) continue;
      if (dist2(o, p) < F.fear ** 2 && (o.state === 'circle' || o.state === 'approach' || o.state === 'idle')) {
        setState(o, 'feared');
        o.fearT = 1.4 + w.rand() * 0.6;
      }
    }
  }
  if (p.st >= F.dur) setState(p, 'idle');
}

/** Golpe inimigo chega ao jogador. */
function enemyHitsPlayer(w, e, atk) {
  const p = w.player;
  const D = w.diff;
  const dirYaw = yawTo(e, p);
  if (!p.alive) return;
  // esquiva: invulnerável; perfeita se o golpe chega no começo da esquiva
  if (p.iframes > 0) {
    if (p.state === 'dodge' && p.st <= TUNING.dodge.perfect && !p.perfectChecked) {
      p.perfectChecked = true;
      p.counterT = TUNING.dodge.counterWindow;
      w.stats.perfectDodges++;
      w.slow = { t: 0.55, scale: 0.25 };
      w.events.push({ type: 'perfectDodge', who: p.id, by: e.id, x: p.x, z: p.z });
    }
    return;
  }
  const dmg = Math.round(atk.dmg * D.dmg);
  const facing = Math.abs(wrap(p.yaw - (dirYaw + Math.PI))) < 1.35;
  if (p.state === 'block' && facing && !atk.red) {
    const sincePress = w.t - (p.blockPress ?? -9);
    if (sincePress <= TUNING.parryWindow) {
      // aparo perfeito
      w.stats.parries++;
      e.posture += 38 * (e.F.boss ? 0.8 : 1);
      e.postureDelay = 2;
      p.focus = Math.min(TUNING.player.focusMax, p.focus + 0.25);
      w.hitstop = TUNING.hitstop.parry;
      w.slow = { t: 0.35, scale: 0.35 };
      w.events.push({ type: 'parry', who: e.id, by: p.id, x: (p.x + e.x) / 2, z: (p.z + e.z) / 2, dir: dirYaw });
      knock(e, dirYaw + Math.PI, 0.9);
      if (e.posture >= e.maxPosture) breakPosture(w, e, dirYaw + Math.PI);
      else {
        setState(e, 'parried');
        e.move = null;
        e.red = e.glint = false;
      }
      p.counterT = 0.6;
      return;
    }
    // defesa comum: passa um pouco de dano, enche a postura do jogador
    const chip = Math.max(1, Math.round(dmg * TUNING.blockChip));
    p.hp -= chip;
    w.stats.damageTaken += chip;
    p.posture += dmg * TUNING.blockPost;
    p.postureDelay = 1.2;
    knock(p, dirYaw, atk.knock ? 1.2 : 0.55);
    w.hitstop = Math.max(w.hitstop, TUNING.hitstop.block);
    if (p.posture >= p.maxPosture) {
      p.posture = p.maxPosture * 0.5;
      setState(p, 'guardBroken');
      w.events.push({ type: 'guardBreak', who: p.id, x: p.x, z: p.z });
    } else w.events.push({ type: 'block', who: p.id, by: e.id, x: (p.x + e.x) / 2, z: (p.z + e.z) / 2, dir: dirYaw });
    return;
  }
  p.hp -= dmg;
  w.stats.damageTaken += dmg;
  w.combo.n = 0;
  p.move = null;
  p.buffer = null;
  knock(p, dirYaw, atk.knock ? 2.6 : 1.0);
  w.hitstop = Math.max(w.hitstop, atk.knock ? TUNING.hitstop.heavy : TUNING.hitstop.light);
  if (atk.knock) {
    setState(p, 'down');
    p.iframes = 1.2;
  } else {
    setState(p, 'hit');
    p.hitDur = 0.42;
    p.iframes = 0.18;
  }
  p.yaw = dirYaw + Math.PI;
  w.events.push({ type: 'hurt', who: p.id, by: e.id, dmg, heavy: !!atk.knock, red: !!atk.red, x: p.x, z: p.z, dir: dirYaw });
  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    setState(p, 'dead');
  }
}

// ------------------------------------------------------------------------------- inimigos
function assignTokens(w) {
  const max = w.diff.tokens;
  const busy = w.actors.filter((a) => a.team === 'enemy' && a.alive && (a.state === 'attack' || a.state === 'approach'));
  let free = max - busy.length;
  if (free <= 0) return;
  const p = w.player;
  const ready = w.actors
    .filter((a) => a.team === 'enemy' && a.alive && a.state === 'circle' && a.cooldown <= 0)
    .sort((a, b) => dist2(a, p) - dist2(b, p));
  for (const a of ready) {
    if (free-- <= 0) break;
    setState(a, 'approach');
  }
}

/**
 * O adversário vê o golpe saindo: levanta a guarda (cortes leves) ou dá um passo para trás
 * (golpes pesados e às vezes os leves). Só reage quem está de frente, livre e ao alcance.
 */
function foesReact(w, p) {
  const m = p.move;
  for (const e of w.actors) {
    if (e.team !== 'enemy' || !e.alive) continue;
    if (!(e.state === 'circle' || e.state === 'idle' || e.state === 'recover' || e.state === 'approach' || e.state === 'guard')) continue;
    const d = Math.sqrt(dist2(p, e));
    if (d > m.range + (p.lungeLen ?? 0) + e.radius + 0.6) continue;
    if (Math.abs(wrap(yawTo(p, e) - p.yaw)) > (m.arc / 2) * D2R + 0.3) continue;
    const facing = Math.abs(wrap(yawTo(e, p) - e.yaw)) < 1.1;
    if (!facing) continue;
    const F = e.F;
    const k = w.diff.react * (e.id === p.target ? 1 : 0.5);
    const r = w.rand();
    const heavy = m.guardBreak || m.unblockable;
    const pg = heavy ? 0 : F.guard * k;
    const pe = (F.evade ?? 0) * k * (heavy ? 1.5 : 1);
    if (r < pg) {
      if (e.state !== 'guard') setState(e, 'guard');
      e.guardT = TUNING.foeGuard;
      e.yaw = yawTo(e, p);
      e.vx = e.vz = 0;
      w.events.push({ type: 'foeGuard', who: e.id });
    } else if (r < pg + pe) {
      setState(e, 'evade');
      e.evadeYaw = yawTo(p, e) + (w.rand() - 0.5) * 0.8;
      e.yaw = yawTo(e, p);
      e.vx = e.vz = 0;
      w.events.push({ type: 'foeEvade', who: e.id, x: e.x, z: e.z });
    }
  }
}

function enemyAttack(w, e, chainIdx, forced = false) {
  const F = e.F;
  let atk;
  if (chainIdx > 0 && e.lastAtk?.chain) atk = F.attacks[(F.attacks.indexOf(e.lastAtk) + 1) % F.attacks.length];
  else {
    // sorteio ponderado; o vermelho fica mais provável com o jogador defendendo muito
    const p = w.player;
    const weights = F.attacks.map((a) => (a.weight ?? 1) * (a.red && p.state === 'block' ? 2 : 1));
    let r = w.rand() * weights.reduce((s, x) => s + x, 0);
    atk = F.attacks.find((_, i) => (r -= weights[i]) <= 0) ?? F.attacks[0];
    if (forced) atk = F.attacks.find((a) => !a.red) ?? atk;
  }
  // fase 2 do chefe: mais rápido
  const fast = F.boss && e.hp < e.maxHp * 0.5 ? 0.82 : 1;
  e.move = { ...atk, dur: atk.dur * fast, hit: atk.hit * fast, lungeT: [Math.max(0, atk.hit * fast - 0.32), atk.hit * fast] };
  e.lastAtk = atk;
  e.moveT = 0;
  e.hitDone = new Set();
  e.chain = chainIdx;
  e.red = !!atk.red;
  e.glint = false;
  const p = w.player;
  e.yaw = yawTo(e, p);
  e.target = p.id;
  const d = Math.sqrt(dist2(e, p)) - p.radius - e.radius;
  e.lungeLen = clamp(d - 0.7, 0, atk.lunge);
  setState(e, 'attack');
  w.events.push({ type: 'enemySwing', who: e.id, red: e.red, clip: atk.clip });
}

function updateEnemy(w, e, dt) {
  const p = w.player;
  const F = e.F;
  e.st += dt;
  if (e.flinchT > 0) e.flinchT -= dt;
  e.postureDelay -= dt;
  if (!e.alive) {
    damp(e, dt, 5);
    return;
  }
  if (e.postureDelay <= 0 && e.state !== 'broken') e.posture = Math.max(0, e.posture - F.regen * dt * (e.hp / e.maxHp < 0.3 ? 0.5 : 1));
  if (e.cooldown > 0 && e.state !== 'attack') e.cooldown -= dt;
  const d = Math.sqrt(dist2(e, p));
  const toP = yawTo(e, p);
  const ring = 4.4 + (e.id % 3) * 0.7;

  switch (e.state) {
    case 'enter': {
      // entram pelo portão andando até o anel de combate
      e.yaw = turnTo(e.yaw, toP, 4 * dt);
      const s = F.run * 0.8;
      accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 20, dt);
      if (e.st > e.enterT || d < ring + 2) setState(e, 'circle');
      break;
    }
    case 'idle':
    case 'circle': {
      e.yaw = turnTo(e.yaw, toP, 6 * dt);
      if ((e.circleT -= dt) <= 0) {
        e.circleT = 1.2 + w.rand() * 2;
        e.circleDir = w.rand() < 0.5 ? -1 : 1;
      }
      // mede a distância: deriva devagar no anel e, de tempos em tempos, um passo curto e rápido
      // (para dentro, para trás ou de lado), sempre de frente, na postura
      const radial = clamp((d - ring) * 1.2, -1, 1);
      const tx = Math.sin(toP) * radial + Math.cos(toP) * e.circleDir * 0.45;
      const tz = Math.cos(toP) * radial - Math.sin(toP) * e.circleDir * 0.45;
      const l = Math.hypot(tx, tz) || 1;
      const s = F.walk * Math.min(1, l) * 0.7;
      accelerate(e, (tx / l) * s, (tz / l) * s, 9, dt);
      if ((e.stepT = (e.stepT ?? w.rand()) - dt) <= 0 && d < 8 && p.alive) {
        const S = TUNING.foeStep;
        e.stepT = S.every[0] + w.rand() * (S.every[1] - S.every[0]);
        const r = w.rand();
        let dir;
        if (d < ring - 0.9) dir = toP + Math.PI;
        else if (d > ring + 0.9) dir = toP;
        else dir = r < 0.3 ? toP : r < 0.5 ? toP + Math.PI : toP + (r < 0.75 ? 1 : -1) * Math.PI / 2;
        e.vx += Math.sin(dir) * S.speed;
        e.vz += Math.cos(dir) * S.speed;
        w.events.push({ type: 'foeStep', who: e.id });
      }
      if (!p.alive) damp(e, dt, 10);
      break;
    }
    case 'approach': {
      const atkRange = Math.min(...F.attacks.map((a) => a.range)) + e.radius + p.radius - 0.4;
      e.yaw = turnTo(e.yaw, toP, 9 * dt);
      if (d <= atkRange + (F.boss ? 1.5 : 0.6)) {
        enemyAttack(w, e, 0);
      } else {
        const s = d > 6 ? F.run : F.run * 0.75;
        accelerate(e, Math.sin(toP) * s, Math.cos(toP) * s, 24, dt);
        if (e.st > 4) {
          setState(e, 'circle');
          e.cooldown = 0.8;
        }
      }
      break;
    }
    case 'attack': {
      const m = e.move;
      e.moveT += dt;
      // acompanha o jogador até pouco antes do impacto (depois fica comprometido)
      if (e.moveT < m.hit - 0.28) e.yaw = turnTo(e.yaw, toP, 5 * dt * w.diff.react);
      runLunge(w, e, dt);
      if (!e.glint && !e.red && e.moveT >= m.hit - 0.36) {
        e.glint = true;
        w.events.push({ type: 'glint', who: e.id });
      }
      if (e.moveT >= m.hit && !e.hitDone.has(-1)) {
        e.hitDone.add(-1);
        e.red = false;
        const reach = m.range + p.radius;
        const da = Math.abs(wrap(toP - e.yaw));
        const dy = p.y - e.y;
        const over = m.low ? dy > 0.5 : Math.abs(dy) > 1.3;
        if (!over && d <= reach && (da <= (m.arc / 2) * D2R || d < 0.9)) enemyHitsPlayer(w, e, m);
        else w.events.push({ type: 'enemyWhiff', who: e.id, jumped: over });
      }
      if (e.state === 'attack' && e.moveT >= m.dur) {
        if (m.chain && e.chain === 0 && d < m.range + 2 && p.alive) enemyAttack(w, e, 1);
        else {
          setState(e, 'recover');
          e.move = null;
          const [a, b] = w.diff.cooldown;
          e.cooldown = (a + w.rand() * (b - a)) * (F.boss ? 0.6 : 1);
        }
      }
      break;
    }
    case 'recover':
      damp(e, dt, 12);
      e.yaw = turnTo(e.yaw, toP, 3 * dt);
      if (e.st > 0.35) setState(e, 'circle');
      break;
    case 'guard':
      damp(e, dt, 12);
      e.yaw = turnTo(e.yaw, toP, 8 * dt);
      if (e.st > (e.guardT ?? 0.7)) {
        e.guardT = 0.7;
        setState(e, 'circle');
      }
      break;
    case 'evade': {
      // passo para trás rápido; quem tem alcance (lança) devolve logo em seguida
      const E = TUNING.foeEvade;
      const u0 = clamp((e.st - dt) / E.dur, 0, 1), u1 = clamp(e.st / E.dur, 0, 1);
      const f = (u) => 1 - (1 - u) ** 2.2;
      const dd = (f(u1) - f(u0)) * E.dist;
      e.vx = e.vz = 0;
      slide(w, e, Math.sin(e.evadeYaw) * dd, Math.cos(e.evadeYaw) * dd);
      e.yaw = turnTo(e.yaw, toP, 10 * dt);
      if (e.st >= E.dur) {
        const reach = Math.max(...F.attacks.map((a) => a.range)) + p.radius + e.radius;
        if (p.alive && d < reach && w.rand() < (F.riposte ?? 0) * 1.6 * w.diff.react) {
          enemyAttack(w, e, 0, true);
          w.events.push({ type: 'riposte', who: e.id });
        } else setState(e, 'circle');
      }
      break;
    }
    case 'hit':
      damp(e, dt, 9);
      if (e.st > (e.hitHeavy ? 0.6 : 0.42)) setState(e, 'circle');
      break;
    case 'stagger':
      damp(e, dt, 6);
      if (e.st > 0.95) setState(e, 'circle');
      break;
    case 'parried':
      damp(e, dt, 9);
      if (e.st > 0.95) setState(e, 'circle');
      break;
    case 'broken':
      damp(e, dt, 8);
      if (e.st > (F.boss ? 2.0 : 2.6)) {
        e.posture = e.maxPosture * 0.4;
        setState(e, 'circle');
      }
      break;
    case 'feared':
      e.yaw = turnTo(e.yaw, toP, 5 * dt);
      accelerate(e, -Math.sin(toP) * F.walk, -Math.cos(toP) * F.walk, 10, dt);
      if (e.st > e.fearT) setState(e, 'circle');
      break;
    case 'executed':
      damp(e, dt, 20);
      break;
  }
}

// ------------------------------------------------------------------------------- física
function accelerate(a, tx, tz, acc, dt) {
  const dx = tx - a.vx, dz = tz - a.vz;
  const l = Math.hypot(dx, dz);
  const m = acc * dt;
  if (l <= m) {
    a.vx = tx;
    a.vz = tz;
  } else {
    a.vx += (dx / l) * m;
    a.vz += (dz / l) * m;
  }
}
function damp(a, dt, dec) {
  const l = Math.hypot(a.vx, a.vz);
  if (l < 1e-4) {
    a.vx = a.vz = 0;
    return;
  }
  const k = Math.max(0, l - dec * dt) / l;
  a.vx *= k;
  a.vz *= k;
}
function turnTo(yaw, want, max) {
  if (want === undefined) return undefined;
  const d = wrap(want - yaw);
  return wrap(yaw + clamp(d, -max, max));
}
/** Empurrão (recuo): velocidade que decai, percorrendo ~`dist` metros. */
function knock(a, yaw, dist) {
  // decaimento exponencial k=7/s: distância total = v0 / 7
  const v = dist * 7;
  a.kx = Math.sin(yaw) * v;
  a.kz = Math.cos(yaw) * v;
}

/** Move com colisão contra obstáculos e o limite da arena (desliza ao longo deles). */
function slide(w, a, dx, dz) {
  a.x += dx;
  a.z += dz;
  collideStatic(w, a);
}

function collideStatic(w, a) {
  for (const o of w.map.obstacles) {
    // por cima de algo que dá para subir: não bloqueia (degrau de até 0,3 m)
    if (o.h !== undefined && a.y >= o.h - 0.3) continue;
    const ox = a.x - o.x, oz = a.z - o.z;
    const r = o.r + a.radius;
    const l2 = ox * ox + oz * oz;
    if (l2 < r * r) {
      const l = Math.sqrt(l2) || 1e-3;
      a.x = o.x + (ox / l) * r;
      a.z = o.z + (oz / l) * r;
      // no ar contra uma borda baixa: agarra e sobe
      if (a.team === 'player' && a.state === 'air' && o.h !== undefined && o.h - a.y < TUNING.vault.catch && o.h - a.y > 0) a.ledge = o;
    }
  }
  const R = w.map.radius - a.radius;
  const l = Math.hypot(a.x, a.z);
  // os que entram pelos portões podem estar fora do círculo até chegarem
  if (l > R && a.state !== 'enter') {
    a.x *= R / l;
    a.z *= R / l;
  }
}

function physics(w, dt) {
  const kd = Math.exp(-7 * dt);
  for (const a of w.actors) {
    if (a.state === 'vault' || (a.state === 'finisher' && a.team === 'player')) {
      a.kx = a.kz = 0;
      continue;
    }
    let dx = a.vx * dt, dz = a.vz * dt;
    // recuo (o integral de v·e^{-7t} é exato por quadro)
    dx += (a.kx * (1 - kd)) / 7;
    dz += (a.kz * (1 - kd)) / 7;
    a.kx *= kd;
    a.kz *= kd;
    a.x += dx;
    a.z += dz;
    a.speed = Math.hypot(a.vx, a.vz);
  }
  // separação entre corpos vivos (ninguém se empilha)
  const live = w.actors.filter((a) => a.alive && a.state !== 'executed');
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (a.state === 'finisher' || b.state === 'finisher' || a.state === 'vault' || b.state === 'vault') continue;
      if (Math.abs(a.y - b.y) > 0.9) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const r = a.radius + b.radius;
      const l2 = dx * dx + dz * dz;
      if (l2 < r * r && l2 > 1e-8) {
        const l = Math.sqrt(l2);
        const push = (r - l) / 2;
        // o jogador em esquiva atravessa (só os outros são empurrados)
        const ka = a.team === 'player' && a.state === 'dodge' ? 0 : 1, kb = b.team === 'player' && b.state === 'dodge' ? 0 : 1;
        if (!ka && !kb) continue;
        const sa = ka / (ka + kb) * 2, sb = kb / (ka + kb) * 2;
        a.x -= (dx / l) * push * sa;
        a.z -= (dz / l) * push * sa;
        b.x += (dx / l) * push * sb;
        b.z += (dz / l) * push * sb;
      }
    }
  for (const a of w.actors) {
    if (a.state === 'vault') continue;
    collideStatic(w, a);
    gravity(w, a, dt);
  }
}

const AIRBORNE_OK = new Set(['air', 'plunge', 'vault', 'dead']);
/** Altura: pulo, queda das bordas e pouso. */
function gravity(w, a, dt) {
  const g = groundAt(w, a.x, a.z);
  if (a.y <= g + 1e-3 && a.vy <= 0) {
    a.y = g;
    a.vy = 0;
    return;
  }
  if (a.team === 'player' && a.ledge && a.state === 'air' && a.vy < 3) {
    const o = a.ledge;
    a.ledge = null;
    return startVault(w, a, o, true);
  }
  a.ledge = null;
  const J = TUNING.jump;
  const plunging = a.state === 'plunge' && a.st > J.plungeHang;
  if (plunging) a.vy = Math.min(a.vy, -2) - J.plungeG * dt;
  else a.vy -= J.g * dt;
  a.y += a.vy * dt;
  if (a.team === 'player' && !AIRBORNE_OK.has(a.state) && (a.state === 'idle' || a.state === 'move' || a.state === 'block' || a.state === 'land')) {
    setState(a, 'air');
    a.airSpeed = Math.hypot(a.vx, a.vz);
  }
  if (a.y <= g) {
    const vy = a.vy;
    a.y = g;
    a.vy = 0;
    if (a.team === 'player') landed(w, a, vy);
  }
}

/** Progresso normalizado da ação para a animação (alinha o impacto do clipe ao da simulação). */
export function actionPhase(t, dur, hit, clipImpact) {
  if (t <= hit) return (t / hit) * clipImpact;
  return clipImpact + ((t - hit) / Math.max(1e-3, dur - hit)) * (1 - clipImpact);
}
