// Robô que atravessa a região: segue uma rota de objetivos (ir, pegar, descansar), anda pelo
// caminho da grade de navegação, luta com o robô de combate da arena contra quem acordou,
// defende flechas e kunai, esquiva a lâmina fantasma e o golpe no chão, cura com ervas.
// Usado nos testes de ponta a ponta (Node) e na demonstração do navegador.
import { emptyInput, equiparItem } from '../sim.js';
import { bot } from '../bot.js';

/** Rota padrão da Floresta dos Antigos: todos os encontros, itens importantes e santuários. */
export function rotaFloresta() {
  const R = [];
  const ir = (x, z, extra = {}) => R.push({ tipo: 'ir', x, z, ...extra });
  const pegar = (id) => R.push({ tipo: 'pegar', id });
  const luta = (id) => R.push({ tipo: 'luta', id });
  const descansar = (id) => R.push({ tipo: 'descansar', id });
  const equipar = (id) => R.push({ tipo: 'equipar', id });
  pegar('ervasEntrada');
  luta('lobosCedros');
  luta('ronin');
  pegar('rec_ronin');
  equipar('salgueiro');
  pegar('ervasPonte');
  descansar('santuarioPonte');
  luta('riacho');
  luta('templo');
  pegar('rec_templo');
  pegar('raiz');
  descansar('santuarioClareira');
  luta('clareira');
  luta('bambu');
  pegar('redemoinho');
  pegar('ervasBambu');
  pegar('manto');
  luta('gruta');
  pegar('rec_gruta');
  descansar('santuarioAldeia');
  luta('aldeia');
  pegar('wakizashiAldeia');
  pegar('moedas1');
  luta('acampamentoFora');
  luta('acampamento');
  pegar('rec_acampamento');
  pegar('couro');
  pegar('falcao');
  descansar('santuarioEscadaria');
  luta('escadaria');
  pegar('ervasEscadaria');
  descansar('santuarioDojo');
  luta('dojo');
  pegar('rec_dojo');
  void ir;
  return R;
}

export function criarBotJornada(w, rota = rotaFloresta(), { log = null } = {}) {
  const J = w.jornada;
  const st = { i: 0, path: null, pi: 0, pathT: -9, goalKey: '', stuckT: 0, lx: 0, lz: 0, blockHeld: false, toggle: 0, log: [], objetivoT: 0, falhas: [] };
  const say = (s) => {
    st.log.push(`[${w.t.toFixed(1)}] ${s}`);
    if (log) log(`[${w.t.toFixed(1)}] ${s}`);
  };

  function alvoDo(g) {
    if (g.tipo === 'ir') return [g.x, g.z];
    if (g.tipo === 'pegar') {
      const it = J.itens.find((k) => k.id === g.id);
      if (!it) return null;
      if (it.pego) return 'feito';
      return [it.x, it.z];
    }
    if (g.tipo === 'descansar') {
      const s = J.santuarios.find((k) => k.id === g.id);
      return s ? [s.x + Math.sin(s.rot ?? 0) * 1.4, s.z + Math.cos(s.rot ?? 0) * 1.4] : null;
    }
    if (g.tipo === 'luta') {
      const E = J.encontros.find((k) => k.def.id === g.id);
      if (!E) return null;
      if (E.vencido) return 'feito';
      // vai até o inimigo vivo mais perto do grupo (ou o centro)
      const p = w.player;
      let best = null, bd = Infinity;
      for (const a of w.actors) {
        if (a.enc !== g.id || !a.alive) continue;
        const d = Math.hypot(a.x - p.x, a.z - p.z);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
      return best ? [best.x, best.z] : [E.def.x, E.def.z];
    }
    return null;
  }

  function defesaProjeteis(p, inp) {
    for (const pr of J.projeteis) {
      const dx = p.x - pr.x, dz = p.z - pr.z, d = Math.hypot(dx, dz);
      if (d > 9 || pr.passou) continue;
      const vind = (dx * Math.sin(pr.yaw) + dz * Math.cos(pr.yaw)) / (d || 1);
      if (vind < 0.75) continue;
      const tti = d / pr.vel;
      if (pr.red) {
        if (tti < 0.22 && p.state !== 'dodge') return { ...inp, dodge: true, mx: Math.cos(pr.yaw), mz: -Math.sin(pr.yaw) };
      } else if (tti < 0.3) {
        // de frente para a flecha e guarda erguida (às vezes no tempo do aparo)
        const first = !st.blockHeld;
        st.blockHeld = true;
        return { ...inp, block: true, blockPressed: first, mx: -dx / d * 0.01, mz: -dz / d * 0.01 };
      }
    }
    return null;
  }

  function perigoArea(p, inp) {
    for (const e of w.actors) {
      if (!e.alive || e.team !== 'enemy') continue;
      if (e.state === 'golpeChao' && e.F.golpeChao) {
        const G = e.F.golpeChao;
        const cx = e.x + Math.sin(e.yaw) * G.frente, cz = e.z + Math.cos(e.yaw) * G.frente;
        const d = Math.hypot(p.x - cx, p.z - cz);
        if (d < G.raio + 1.2 && G.mira - e.st < 0.32 && p.state !== 'dodge') {
          const l = d || 1;
          return { ...inp, dodge: true, mx: (p.x - cx) / l, mz: (p.z - cz) / l };
        }
        if (d < G.raio + 2) {
          const l = d || 1;
          return { ...inp, mx: (p.x - cx) / l, mz: (p.z - cz) / l, sprint: true };
        }
      }
    }
    return null;
  }

  return function passo() {
    const p = w.player;
    const inp = emptyInput();
    if (!p.alive) return inp;
    st.toggle++;
    // combate: quem está acordado e perto
    const perto = w.actors.filter((a) => a.team === 'enemy' && a.alive && !a.dormente && !a.voltando && !a.hidden && !a.separado && Math.hypot(a.x - p.x, a.z - p.z) < (a.F.tiro ? 26 : 15));
    const prj = defesaProjeteis(p, inp);
    if (prj) return prj;
    const area = perigoArea(p, inp);
    if (area) return area;
    if (st.blockHeld && !perto.some((e) => e.state === 'attack')) st.blockHeld = false;
    if (perto.length) {
      // arqueiro de longe: vai em cima dele
      const r = bot(w, perto);
      st.objetivoT = 0;
      return r;
    }
    // cura fora de combate
    if (p.hp < p.maxHp * 0.55 && (p.focus >= 1 || p.inv.ervas > 0) && p.state !== 'heal' && st.toggle % 20 === 0) return { ...inp, heal: true };

    // objetivo atual
    let g = rota[st.i];
    while (g) {
      if (g.tipo === 'equipar') {
        const it = p.inv.itens.find((k) => k.id === g.id);
        if (it && equiparItem(w, g.id)) {
          say('equipou ' + g.id);
        } else say('não tem para equipar: ' + g.id);
        st.i++;
        g = rota[st.i];
        continue;
      }
      const a = alvoDo(g);
      if (a === 'feito' || (g.tipo === 'descansar' && g.feito)) {
        say(`ok ${g.tipo} ${g.id ?? ''}`);
        st.i++;
        st.path = null;
        st.objetivoT = 0;
        g = rota[st.i];
        continue;
      }
      if (!a) {
        say('objetivo inválido ' + JSON.stringify(g));
        st.falhas.push(g);
        st.i++;
        g = rota[st.i];
        continue;
      }
      break;
    }
    if (!g) return inp;
    st.objetivoT += 1 / 60;
    if (st.objetivoT > 150) {
      say('desistiu de ' + (g.id ?? g.tipo));
      st.falhas.push(g);
      st.i++;
      st.objetivoT = 0;
      return inp;
    }
    const [tx, tz] = alvoDo(g);
    const dGoal = Math.hypot(tx - p.x, tz - p.z);
    if ((g.tipo === 'pegar' && dGoal < 1.2) || (g.tipo === 'descansar' && dGoal < 1.0)) {
      if (J.prompt && !J.prompt.bloqueado && st.toggle % 10 === 0) {
        if (g.tipo === 'descansar') g.feito = true;
        return { ...inp, interact: true };
      }
      return inp;
    }
    // caminho
    const key = g.tipo + (g.id ?? '') + Math.round(tx / 3) + ',' + Math.round(tz / 3);
    if (!st.path || st.goalKey !== key || w.t - st.pathT > 4) {
      st.path = J.nav.caminho(p.x, p.z, tx, tz);
      st.pi = 0;
      st.pathT = w.t;
      st.goalKey = key;
      if (!st.path) {
        st.path = [[tx, tz]];
        if (st.toggle % 120 === 0) say('sem caminho para ' + (g.id ?? '') + ` (${tx.toFixed(0)},${tz.toFixed(0)})`);
      }
    }
    let [wx, wz] = st.path[st.pi];
    while (st.pi < st.path.length - 1 && Math.hypot(wx - p.x, wz - p.z) < 0.8) [wx, wz] = st.path[++st.pi];
    const l = Math.hypot(wx - p.x, wz - p.z) || 1;
    // preso: recalcula e tenta pular
    if (st.toggle % 60 === 0) {
      const mv = Math.hypot(p.x - st.lx, p.z - st.lz);
      st.lx = p.x;
      st.lz = p.z;
      if (mv < 0.5) {
        st.stuckT++;
        st.path = null;
        if (st.stuckT > 2) return { ...inp, jump: true, mx: (wx - p.x) / l, mz: (wz - p.z) / l };
      } else st.stuckT = 0;
    }
    const sprint = dGoal > 10 && p.stamina > 30;
    return { ...inp, mx: (wx - p.x) / l, mz: (wz - p.z) / l, sprint };
  };
}
