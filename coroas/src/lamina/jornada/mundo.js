// Jornada: o mundo semiaberto rodando sobre a mesma simulação de combate da arena.
//   - terreno da região (colisão com troncos, pedras, paredes e células bloqueadas por declive/água);
//   - encontros: inimigos dormentes em casa, acordam com a aproximação (o grupo todo), voltam se
//     o jogador foge para longe e recuperam a vida; quem for pego dormindo pelas costas é assassinado;
//   - mini chefes e chefe com recompensa que cai no chão (pegar à mão), itens espalhados,
//     santuários de descanso (cura, ponto de retorno, inimigos não vencidos voltam ao lugar),
//     descoberta de locais, morte → volta ao último santuário;
//   - projéteis dos inimigos (flecha, kunai, lâmina fantasma).
// A altura `y` da simulação continua relativa ao chão local; o terreno dá a altura absoluta.
import { TECNICAS } from './dados/equipamentos.js';
import { TITULOS } from './dados/inimigos.js';
import { novoInventario, guardar, itemDef } from './equipamento.js';
import { segDist } from './terreno.js';
import { criarNavegacao } from './navegacao.js';

const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// ------------------------------------------------------------------------------- técnicas
const _golpes = new Map();
/** Golpes liberados pelas técnicas aprendidas (pergaminhos). */
export function golpesDe(inv) {
  const k = [...inv.tecnicas].sort().join(',');
  let s = _golpes.get(k);
  if (!s) {
    s = new Set();
    for (const id of inv.tecnicas) for (const g of TECNICAS[id]?.golpes ?? []) s.add(g);
    s.add('S');
    _golpes.set(k, s);
  }
  return s;
}

// ------------------------------------------------------------------------------- montagem
/**
 * Prepara o mundo `w` (já criado por createWorld) para a jornada na região `R` (criarFloresta()).
 * `api` = funções internas da simulação (addActor, setState, FOES...).
 */
export function iniciarJornada(w, R, api) {
  const T = R.terreno;
  w.map = { radius: Infinity, obstacles: [], gates: [], terreno: T };
  w.waves = [];
  w.rules = { folego: true, tecnicas: true, golpesDe };
  const J = (w.jornada = {
    regiao: R,
    T,
    encontros: [],
    itens: R.itens.map((i) => ({ ...i, qtd: i.qtd ?? 1, pego: false })),
    santuarios: R.santuarios.map((s) => ({ ...s, aceso: s.id === R.inicio.santuario })),
    checkpoint: R.inicio.santuario,
    descobertos: new Set(),
    local: null,
    projeteis: [],
    prompt: null,
    morteT: -1,
    mortes: 0,
    chefe: null,
    proxProj: 1,
    vencidos: [],
    nav: R.nav ?? (R.nav = criarNavegacao(T)),
  });
  const p = w.player;
  p.x = R.inicio.x;
  p.z = R.inicio.z;
  p.yaw = R.inicio.yaw;
  p.okx = p.x;
  p.okz = p.z;
  p.inv = novoInventario();
  for (const enc of R.encontros) J.encontros.push({ def: enc, vencido: false, acordado: false, anunciado: false });
  for (const E of J.encontros) povoar(w, E, api);
  return J;
}

/** Procura um ponto livre perto de (x, z) (o terreno pode bloquear a posição pedida). */
function livre(T, x, z) {
  if (!T.bloqueado(x, z)) return [x, z];
  for (let r = 0.5; r < 6; r += 0.5)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (!T.bloqueado(px, pz)) return [px, pz];
    }
  return [x, z];
}

function criarInimigo(w, tipo, x, z, yaw, api, extra) {
  const F = api.FOES[tipo];
  if (!F) throw new Error('inimigo desconhecido: ' + tipo);
  [x, z] = livre(w.jornada.T, x, z);
  return api.addActor(w, {
    team: 'enemy', type: tipo, x, z, yaw, hp: F.hp, maxHp: F.hp, maxPosture: F.posture, radius: F.radius * F.scale, F,
    state: 'idle', cooldown: 1 + w.rand() * 1.5, circleDir: w.rand() < 0.5 ? -1 : 1, okx: x, okz: z,
    casa: { x, z, yaw }, ...extra,
  });
}

function povoar(w, E, api) {
  const d = E.def;
  E.ids = [];
  E.acordado = false;
  d.inimigos.forEach(([tipo, dx, dz, yaw], i) => {
    const a = criarInimigo(w, tipo, d.x + dx, d.z + dz, yaw ?? (w.rand() - 0.5) * Math.PI * 2, api, { dormente: true, enc: d.id, ordem: i });
    E.ids.push(a.id);
  });
}

/** Reforço chamado no meio da luta (já acordado). */
export function reforco(w, e, tipo, x, z, api) {
  const a = criarInimigo(w, tipo, x, z, api.yawTo({ x, z }, w.player), api, { enc: e.enc, reforco: true });
  api.setState(a, 'enter');
  a.enterT = 0.6;
  const E = w.jornada.encontros.find((k) => k.def.id === e.enc);
  if (E) E.ids.push(a.id);
  w.events.push({ type: 'reforco', who: a.id, x: a.x, z: a.z });
  return a;
}

const membros = (w, E) => w.actors.filter((a) => a.enc === E.def.id && a.team === 'enemy');

function acordar(w, E, api) {
  if (E.acordado) return;
  E.acordado = true;
  let i = 0;
  for (const a of membros(w, E)) {
    if (!a.alive) continue;
    a.dormente = false;
    a.voltando = false;
    if (a.state === 'idle' || a.state === 'circle') {
      api.setState(a, 'enter');
      a.enterT = 0.45 + i++ * 0.3;
    }
    a.cooldown = Math.max(a.cooldown, 0.6 + w.rand());
    if (a.F.boss) {
      w.jornada.chefe = a.id;
      if (!E.anunciado) {
        E.anunciado = true;
        w.events.push({ type: 'chefe', who: a.id, nome: TITULOS[a.type] ?? a.F.name, mini: !!a.F.mini, regiao: E.def.chefe === 'regiao' });
      }
    }
  }
  w.events.push({ type: 'encontro', id: E.def.id, nome: E.def.nome });
}

function voltar(w, E) {
  if (!E.acordado) return;
  E.acordado = false;
  for (const a of membros(w, E)) {
    if (!a.alive) continue;
    a.voltando = true;
    a.move = null;
    a.red = a.glint = false;
    a.hidden = false;
  }
  if (w.jornada.chefe && membros(w, E).some((a) => a.id === w.jornada.chefe)) w.jornada.chefe = null;
  w.events.push({ type: 'desistem', id: E.def.id });
}

/** Repõe os encontros não vencidos (descanso no santuário ou morte); some com os corpos. */
function reporEncontros(w, api) {
  const J = w.jornada;
  const fora = new Set();
  for (const E of J.encontros) {
    if (E.vencido) continue;
    for (const a of membros(w, E)) fora.add(a.id);
  }
  for (const a of w.actors) if (a.team === 'enemy' && !a.alive) fora.add(a.id);
  if (fora.size) {
    w.actors = w.actors.filter((a) => !fora.has(a.id));
    w.events.push({ type: 'removidos', ids: [...fora] });
  }
  for (const E of J.encontros) if (!E.vencido) povoar(w, E, api);
  J.chefe = null;
  J.projeteis.length = 0;
  w.lock = null;
}

// ------------------------------------------------------------------------------- por inimigo
/**
 * Segue o caminho da grade até (tx, tz) quando a linha reta está fechada (árvore, casa, rio).
 * true = está contornando (o quadro foi resolvido aqui).
 */
function contornar(w, e, tx, tz, vel, dt, api) {
  const nav = w.jornada.nav;
  if (nav.linha(e.x, e.z, tx, tz)) {
    e.rota = null;
    return false;
  }
  let r = e.rota;
  if (!r || w.t - r.t > 0.8 || Math.hypot(r.tx - tx, r.tz - tz) > 2.5) {
    const pts = nav.caminho(e.x, e.z, tx, tz, 60000);
    r = e.rota = pts ? { pts, i: 0, t: w.t, tx, tz } : null;
    if (!r) return false;
  }
  let [x, z] = r.pts[r.i];
  while (r.i < r.pts.length - 1 && (Math.hypot(x - e.x, z - e.z) < 0.6 || nav.linha(e.x, e.z, ...r.pts[r.i + 1]))) [x, z] = r.pts[++r.i];
  const yaw = Math.atan2(x - e.x, z - e.z);
  api.accelerate(e, Math.sin(yaw) * vel, Math.cos(yaw) * vel, 20, dt);
  e.yaw = api.turnTo(e.yaw, yaw, 8 * dt);
  return true;
}
const PERSEGUE = new Set(['enter', 'approach', 'circle', 'idle']);

const RAIO_ACORDA = { arqueiro: 1.3, shinobi: 1.1 };
/**
 * Até onde quem dorme percebe o jogador: à frente (cone de ~70° para cada lado) vê de longe;
 * pelas costas só ouve quem corre ou chega muito perto — andando devagar dá para chegar e
 * assassinar com um golpe.
 */
function raioPercepcao(a, p, rEnc) {
  const r = rEnc * 0.72 * (RAIO_ACORDA[a.type] ?? 1);
  const ang = Math.abs(wrap(Math.atan2(p.x - a.x, p.z - a.z) - a.yaw));
  if (ang < 1.2) return r * (p.sprinting ? 1.25 : 1);
  const v = Math.hypot(p.vx, p.vz);
  return p.sprinting ? r * 0.6 : v > 2.6 ? Math.min(r * 0.35, 4) : 1.1;
}

/** Chamado antes do cérebro/estado comum. true = este quadro já foi resolvido aqui. */
export function jornadaInimigo(w, e, dt, api) {
  const p = w.player, T = w.jornada.T;
  // penhasco entre os dois: não alcança (nem acerta) através dele
  e.separado = separados(T, e, p);
  if (e.dormente) {
    api.damp(e, dt, 10);
    // de vigia: olha devagar para os lados (dá para chegar por trás, mas não é garantido)
    e.yaw = api.turnTo(e.yaw, e.casa.yaw + Math.sin(w.t * 0.28 + e.id * 1.7) * 1.3, 0.5 * dt);
    if (e.state !== 'idle' && e.state !== 'circle') return false;
    return true;
  }
  if (e.voltando) {
    const dx = e.casa.x - e.x, dz = e.casa.z - e.z, d = Math.hypot(dx, dz);
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.3 * dt);
    e.posture = Math.max(0, e.posture - e.maxPosture * 0.5 * dt);
    if (d < 0.8) {
      e.voltando = false;
      e.dormente = true;
      e.hp = e.maxHp;
      e.posture = 0;
      e.vx = e.vz = 0;
      if (e.state !== 'idle') api.setState(e, 'idle');
      return true;
    }
    const yaw = Math.atan2(dx, dz);
    const s = Math.min(e.F.run * 0.75, d * 2);
    if (!contornar(w, e, e.casa.x, e.casa.z, s, dt, api)) {
      api.accelerate(e, Math.sin(yaw) * s, Math.cos(yaw) * s, 18, dt);
      e.yaw = api.turnTo(e.yaw, yaw, 6 * dt);
    }
    if (e.state !== 'enter') api.setState(e, 'enter');
    e.st = 0;
    return true;
  }
  // perseguindo atrás de um obstáculo: contorna pelo caminho (perto, o combate comum decide)
  // (no círculo só contorna de longe: de perto, numa sala apertada, o cérebro e o círculo comum decidem)
  const lim = e.state === 'circle' || e.state === 'idle' ? 7 : 2.2;
  if (p.alive && PERSEGUE.has(e.state) && !e.hidden && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 > lim * lim && !e.F.tiro) {
    if (contornar(w, e, p.x, p.z, e.F.run * 0.85, dt, api)) {
      if (e.state === 'idle') api.setState(e, 'enter');
      return true;
    }
  }
  return false;
}

/** Existe um desnível intransponível (penhasco) entre os dois? */
export function separados(T, a, b) {
  if (!T) return false;
  const d = Math.hypot(a.x - b.x, a.z - b.z);
  return Math.abs(T.alturaEm(a.x, a.z) - T.alturaEm(b.x, b.z)) > 0.95 * d + 0.9;
}

/** Antes de um golpe do jogador acertar: assassinato furtivo, e o grupo acorda. */
export function antesDoGolpe(w, p, e, m, api) {
  const J = w.jornada;
  if (!e.dormente && !e.voltando) return m;
  const E = J.encontros.find((k) => k.def.id === e.enc);
  const costas = Math.abs(wrap(e.yaw - api.yawTo(p, e))) < 1.25;
  const dormia = e.dormente;
  if (E) acordar(w, E, api);
  if (dormia && costas && !e.F.boss) {
    w.events.push({ type: 'assassinato', who: e.id, by: p.id, x: e.x, z: e.z });
    w.stats.assassinatos = (w.stats.assassinatos ?? 0) + 1;
    return { ...m, dmg: 9999, post: 9999 };
  }
  return { ...m, dmg: m.dmg * 1.5 };
}

// ------------------------------------------------------------------------------- projéteis
/** Lança um projétil inimigo (flecha, kunai, lâmina fantasma). */
export function lancar(w, e, o) {
  const J = w.jornada;
  if (!J) return null;
  const pr = {
    id: J.proxProj++, dono: e.id, tipo: o.tipo, x: e.x + Math.sin(o.yaw) * 0.6, z: e.z + Math.cos(o.yaw) * 0.6, y: o.y ?? 1.3,
    yaw: o.yaw, vel: o.vel, dmg: o.dmg, red: !!o.red, knock: !!o.knock, largura: o.largura ?? 0.12, alcance: o.alcance ?? 30, dist: 0, t: 0,
    y0: (e.y ?? 0) + J.T.alturaEm(e.x, e.z),
  };
  J.projeteis.push(pr);
  w.events.push({ type: 'projetil', id: pr.id, tipo: pr.tipo, who: e.id, x: pr.x, z: pr.z, yaw: pr.yaw });
  return pr;
}

const _perto = { o: [], s: [] };
function atualizarProjeteis(w, dt, api) {
  const J = w.jornada, T = J.T, p = w.player;
  const fora = [];
  for (const pr of J.projeteis) {
    const px = pr.x, pz = pr.z;
    const step = pr.vel * dt;
    pr.x += Math.sin(pr.yaw) * step;
    pr.z += Math.cos(pr.yaw) * step;
    pr.dist += step;
    pr.t += dt;
    let fim = pr.dist > pr.alcance;
    // bate em troncos, pedras altas e paredes; a lâmina fantasma atravessa
    if (!fim && pr.tipo !== 'onda') {
      T.perto(pr.x, pr.z, _perto);
      for (const o of _perto.o) if ((o.h === undefined || o.h > 1.2) && (pr.x - o.x) ** 2 + (pr.z - o.z) ** 2 < o.r * o.r) fim = true;
      for (const s of _perto.s) if (segDist(pr.x, pr.z, s.x1, s.z1, s.x2, s.z2).d < s.r) fim = true;
      // o chão subiu acima da flecha (colina no caminho)
      if (T.alturaEm(pr.x, pr.z) > pr.y0 + pr.y + 0.2) fim = true;
      if (fim) w.events.push({ type: 'projetilBate', id: pr.id, tipo: pr.tipo, x: pr.x, z: pr.z });
    }
    if (!fim && p.alive && !pr.passou) {
      const dd = segDist(p.x, p.z, px, pz, pr.x, pr.z).d;
      const alto = pr.tipo === 'onda' ? p.y > 1.1 : p.y > 0.9;
      if (dd < p.radius + pr.largura && !alto && !separados(T, p, pr)) {
        const from = { id: pr.dono, x: p.x - Math.sin(pr.yaw) * 2, z: p.z - Math.cos(pr.yaw) * 2, F: { boss: false }, posture: 0 };
        const hp0 = p.hp, st0 = p.state;
        api.enemyHitsPlayer(w, from, { dmg: pr.dmg, proj: true, red: pr.red, knock: pr.knock });
        // esquivou (invulnerável): o projétil passa; acertou ou foi defendido: acaba
        if (p.hp === hp0 && p.state === st0 && p.iframes > 0) pr.passou = true;
        else fim = true;
        w.events.push({ type: 'projetilAcerta', id: pr.id, tipo: pr.tipo, x: pr.x, z: pr.z, defendido: st0 === 'block' && (p.state === 'block' || p.state === 'guardBroken') });
      }
    }
    if (fim) fora.push(pr);
  }
  if (fora.length) J.projeteis = J.projeteis.filter((pr) => !fora.includes(pr));
}

// ------------------------------------------------------------------------------- por quadro
const LIVRE = new Set(['idle', 'move', 'block']);

export function jornadaMundo(w, dt, api, input) {
  const J = w.jornada, p = w.player;
  atualizarProjeteis(w, dt, api);

  // encontros: acordar, desistir, vencer
  for (const E of J.encontros) {
    if (E.vencido) continue;
    const d = E.def;
    const ms = membros(w, E);
    const vivos = ms.filter((a) => a.alive);
    if (!vivos.length && ms.length) {
      E.vencido = true;
      E.acordado = false;
      J.vencidos.push(d.id);
      if (ms.some((a) => a.id === J.chefe)) J.chefe = null;
      w.events.push({ type: 'encontroVencido', id: d.id, nome: d.nome, chefe: d.chefe ?? null });
      if (d.recompensa) {
        const b = ms.find((a) => a.F.boss) ?? ms[ms.length - 1];
        const it = { id: 'rec_' + d.id, item: d.recompensa, qtd: 1, x: b.x, z: b.z, pego: false, recompensa: true };
        J.itens.push(it);
        w.events.push({ type: 'recompensa', item: d.recompensa, nome: itemDef(d.recompensa)?.nome, x: b.x, z: b.z });
      }
      if (d.chefe === 'regiao') w.events.push({ type: 'regiaoVencida', nome: J.regiao.nome });
      continue;
    }
    if (!p.alive) {
      voltar(w, E);
      continue;
    }
    const dc = Math.hypot(p.x - d.x, p.z - d.z);
    if (!E.acordado) {
      for (const a of vivos) {
        if (!a.dormente) continue;
        const da = Math.hypot(p.x - a.x, p.z - a.z);
        // ferido (flecha, golpe) ou percebeu o jogador
        if (a.hp < a.maxHp || (da < raioPercepcao(a, p, d.r) && !separados(J.T, a, p))) {
          acordar(w, E, api);
          break;
        }
      }
    } else if (dc > d.r + (d.chefe ? 30 : 38)) voltar(w, E);
  }

  // morte → volta ao santuário
  if (!p.alive) {
    if (J.morteT < 0) {
      J.morteT = 0;
      J.mortes++;
      w.events.push({ type: 'morte' });
    }
    J.morteT += dt;
    if (J.morteT > 4) renascer(w, api);
    return;
  }

  // locais descobertos
  let local = null;
  for (const L of J.regiao.locais) {
    if ((p.x - L.x) ** 2 + (p.z - L.z) ** 2 < L.r * L.r) {
      local = L;
      if (!J.descobertos.has(L.n)) {
        J.descobertos.add(L.n);
        w.events.push({ type: 'local', n: L.n, nome: L.nome });
      }
    }
  }
  J.local = local ? local.nome : null;

  // interação: o mais perto entre itens e santuários
  let alvo = null, bd = Infinity;
  for (const it of J.itens) {
    if (it.pego) continue;
    const dd = Math.hypot(p.x - it.x, p.z - it.z);
    if (dd < 1.8 && dd < bd) {
      bd = dd;
      const def = itemDef(it.item);
      alvo = { tipo: 'item', ref: it, texto: (def?.kind === 'tecnica' ? 'Ler pergaminho: ' : 'Pegar ') + (def?.nome ?? it.item) };
    }
  }
  for (const s of J.santuarios) {
    const dd = Math.hypot(p.x - s.x, p.z - s.z);
    if (dd < 2.6 && dd < bd) {
      bd = dd;
      alvo = { tipo: 'santuario', ref: s, texto: s.aceso ? 'Descansar no santuário' : 'Acender o santuário' };
    }
  }
  const emCombate = J.encontros.some((E) => E.acordado);
  if (alvo?.tipo === 'santuario' && emCombate) alvo = { ...alvo, bloqueado: true, texto: 'Inimigos por perto' };
  J.prompt = alvo ? { tipo: alvo.tipo, texto: alvo.texto, id: alvo.ref.id, bloqueado: !!alvo.bloqueado } : null;
  if (input?.interact && alvo && !alvo.bloqueado && LIVRE.has(p.state)) {
    if (alvo.tipo === 'item') pegar(w, alvo.ref, api);
    else descansar(w, alvo.ref, api);
  }
}

function pegar(w, it, api) {
  const p = w.player;
  it.pego = true;
  const def = guardar(p.inv, it.item, it.qtd);
  api.setState(p, 'pegar');
  p.vx = p.vz = 0;
  w.events.push({ type: 'pegou', item: it.item, qtd: it.qtd, nome: def?.nome, kind: def?.kind, raridade: def?.raridade, recompensa: !!it.recompensa, x: it.x, z: it.z });
  if (def?.kind === 'tecnica') w.events.push({ type: 'aprendeu', id: it.item, nome: def.nome, descricao: def.descricao });
}

function descansar(w, s, api) {
  const J = w.jornada, p = w.player;
  const novo = !s.aceso;
  s.aceso = true;
  J.checkpoint = s.id;
  p.hp = p.maxHp;
  p.posture = 0;
  p.stamina = p.maxStamina ?? p.stamina;
  p.focus = Math.max(p.focus, 1);
  p.poison = null;
  api.setState(p, 'descanso');
  p.vx = p.vz = 0;
  reporEncontros(w, api);
  w.events.push({ type: 'descanso', id: s.id, novo, x: s.x, z: s.z });
}

function renascer(w, api) {
  const J = w.jornada, p = w.player;
  const s = J.santuarios.find((k) => k.id === J.checkpoint) ?? J.santuarios[0];
  const a = (s.rot ?? 0) + 0;
  const [x, z] = livre(J.T, s.x + Math.sin(a) * 2.2, s.z + Math.cos(a) * 2.2);
  Object.assign(p, {
    x, z, y: 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, okx: x, okz: z, yaw: a,
    hp: p.maxHp, alive: true, posture: 0, stamina: p.maxStamina ?? p.stamina, focus: Math.max(p.focus, 1), iframes: 1.2,
    move: null, buffer: null, poison: null, ghost: false,
  });
  api.setState(p, 'idle');
  J.morteT = -1;
  reporEncontros(w, api);
  w.events.push({ type: 'renascer', id: s.id, x, z });
}

/** Testes/depuração: pula para um local ou encontro. */
export function teleportar(w, x, z, yaw = 0) {
  const p = w.player;
  const [px, pz] = livre(w.jornada.T, x, z);
  Object.assign(p, { x: px, z: pz, okx: px, okz: pz, yaw, vx: 0, vz: 0, kx: 0, kz: 0, y: 0, vy: 0 });
}

export { acordar as _acordar };
