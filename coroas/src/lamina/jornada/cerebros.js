// Cérebros dos inimigos da jornada. Mesmo contrato dos chefes da arena (sim.js / BRAINS):
//   brain(w, e, dt, api, d, toP) → true quando cuidou do quadro; false deixa o comportamento comum
//   (círculo, aproximação, golpe, reações a dano) seguir.
import { lancar } from './mundo.js';

const entre = (w, [a, b]) => a + w.rand() * (b - a);

/** Quem tem cérebro próprio não recebe a vez de atacar do sorteio comum: decide aqui (no máx. `max` juntos). */
function investir(w, e, api, d, max = 2) {
  if (e.cooldown > 0 || d > 10 || !w.player.alive || e.separado) return false;
  let n = 0;
  for (const a of w.actors) if (a !== e && a.alive && a.team === 'enemy' && a.F.brain && (a.state === 'approach' || a.state === 'attack')) n++;
  if (n >= max) return false;
  api.setState(e, 'approach');
  return true;
}

/** Arqueiro: mantém distância, mira (telegrafado com brilho) e atira; de perto, chuta e recua. */
function arqueiroJ(w, e, dt, api, d, toP) {
  const F = e.F, T = F.tiro, p = w.player;
  switch (e.state) {
    case 'mira': {
      api.damp(e, dt, 12);
      e.yaw = api.turnTo(e.yaw, toP, 5 * dt);
      if (!e.glint && e.st >= T.mira - T.brilho) {
        e.glint = true;
        w.events.push({ type: 'glint', who: e.id });
      }
      if (e.st >= T.mira) {
        // antecipa um pouco o movimento do alvo
        const tt = d / T.vel;
        const ax = p.x + p.vx * tt * 0.55, az = p.z + p.vz * tt * 0.55;
        lancar(w, e, { tipo: 'flecha', yaw: Math.atan2(ax - e.x, az - e.z), vel: T.vel, dmg: T.dmg, alcance: T.alcance, y: 1.45 });
        e.glint = false;
        api.setState(e, 'disparo');
        e.cooldown = entre(w, T.cd);
      }
      return true;
    }
    case 'disparo':
      api.damp(e, dt, 12);
      if (e.st > 0.4) api.setState(e, 'circle');
      return true;
    case 'enter':
    case 'idle':
    case 'circle':
    case 'approach': {
      if (!p.alive) {
        api.damp(e, dt, 10);
        return true;
      }
      if (e.state === 'enter' && e.st < 0.25) return false;
      e.yaw = api.turnTo(e.yaw, toP, 7 * dt);
      // perto demais: golpe curto (chute) ou recua
      if (d < 2.6 && e.cooldown <= 0.8) {
        api.enemyAttack(w, e, 0);
        return true;
      }
      const [a, b] = T.dist;
      if ((e.circleT -= dt) <= 0) {
        e.circleT = 1.4 + w.rand() * 2;
        e.circleDir = w.rand() < 0.5 ? -1 : 1;
      }
      const radial = d < a ? -1 : d > b ? 1 : 0;
      const tx = Math.sin(toP) * radial + Math.cos(toP) * e.circleDir * 0.5;
      const tz = Math.cos(toP) * radial - Math.sin(toP) * e.circleDir * 0.5;
      const l = Math.hypot(tx, tz) || 1;
      const s = radial < 0 && d < a - 3 ? F.run * 0.9 : radial > 0 && d > b + 6 ? F.run : F.walk;
      api.accelerate(e, (tx / l) * s, (tz / l) * s, 12, dt);
      if (e.cooldown <= 0 && d > 3.5 && d < T.alcance && !e.separado) {
        api.setState(e, 'mira');
        e.glint = false;
      } else if (e.state !== 'circle') api.setState(e, 'circle');
      return true;
    }
  }
  return false;
}

/** Some na fumaça e reaparece nas costas do jogador, já golpeando. */
function sumir(w, e, api) {
  const S = e.F.fumaca;
  api.setState(e, 'fumaca');
  e.hidden = true;
  e.move = null;
  e.red = e.glint = false;
  e.vx = e.vz = e.kx = e.kz = 0;
  e.fumacaCd = entre(w, S.cd);
  if (w.lock === e.id) w.lock = null;
  w.events.push({ type: 'fumaca', who: e.id, x: e.x, z: e.z, fantasma: !!e.F.fantasma });
}

function reaparecer(w, e, api) {
  const S = e.F.fumaca, p = w.player, T = w.map.terreno;
  // atrás do jogador (ou de lado, se atrás for parede/penhasco)
  const tries = [Math.PI, Math.PI * 0.7, -Math.PI * 0.7, Math.PI / 2, -Math.PI / 2, 0];
  for (const k of tries) {
    const yaw = p.yaw + k;
    const x = p.x + Math.sin(yaw) * S.atras, z = p.z + Math.cos(yaw) * S.atras;
    if (!T || !T.bloqueado(x, z)) {
      e.x = x;
      e.z = z;
      e.okx = x;
      e.okz = z;
      break;
    }
  }
  e.hidden = false;
  e.yaw = api.yawTo(e, p);
  w.events.push({ type: 'reaparece', who: e.id, x: e.x, z: e.z, fantasma: !!e.F.fantasma });
  if (p.alive) {
    api.enemyAttack(w, e, 0, true);
    // um instante de leitura: o golpe pelas costas sai um pouco mais lento
    e.move.dur += 0.12;
    e.move.hit += 0.12;
    e.move.lungeT = [Math.max(0, e.move.hit - 0.32), e.move.hit];
  } else api.setState(e, 'circle');
}

/** Shinobi: kunai à distância, fumaça e golpe pelas costas; muito rápido. */
function shinobi(w, e, dt, api, d, toP) {
  const F = e.F, K = F.kunai, p = w.player;
  e.kunaiCd = (e.kunaiCd ?? 1 + w.rand() * 2) - dt;
  e.fumacaCd = (e.fumacaCd ?? 2 + w.rand() * 3) - dt;
  switch (e.state) {
    case 'kunai':
      api.damp(e, dt, 14);
      e.yaw = api.turnTo(e.yaw, toP, 8 * dt);
      if (!e.glint && e.st >= K.mira - 0.22) {
        e.glint = true;
        w.events.push({ type: 'glint', who: e.id });
      }
      if (e.st >= K.mira) {
        for (let i = 0; i < K.n; i++) {
          const off = (i - (K.n - 1) / 2) * K.abre;
          lancar(w, e, { tipo: 'kunai', yaw: toP + off, vel: K.vel, dmg: K.dmg, alcance: 22, y: 1.25 });
        }
        e.glint = false;
        api.setState(e, 'disparo');
      }
      return true;
    case 'disparo':
      api.damp(e, dt, 12);
      if (e.st > 0.3) api.setState(e, 'circle');
      return true;
    case 'fumaca':
      e.vx = e.vz = 0;
      if (e.st >= F.fumaca.some) reaparecer(w, e, api);
      return true;
    case 'hit':
      // ferido: às vezes some antes de levar o próximo
      if (e.st > 0.12 && e.fumacaCd <= 0 && w.rand() < 0.5) {
        sumir(w, e, api);
        return true;
      }
      return false;
    case 'circle':
    case 'idle':
      if (!p.alive) return false;
      if (e.kunaiCd <= 0 && d > K.dist[0] && d < K.dist[1] && !e.separado) {
        api.setState(e, 'kunai');
        e.glint = false;
        e.kunaiCd = entre(w, K.cd);
        return true;
      }
      if (e.fumacaCd <= 0 && d < 7 && w.rand() < 0.6 * dt) {
        sumir(w, e, api);
        return true;
      }
      investir(w, e, api, d, 2);
      return false;
  }
  return false;
}

/** Mestre Ancestral: espírito; some e reaparece, e solta a lâmina fantasma (onda vermelha) à distância. */
function mestre(w, e, dt, api, d, toP) {
  const F = e.F, O = F.onda, p = w.player;
  e.ondaCd = (e.ondaCd ?? 3) - dt;
  e.fumacaCd = (e.fumacaCd ?? 4) - dt;
  // abaixo da metade da vida: mais agressivo
  const fase2 = e.hp < e.maxHp * 0.5;
  switch (e.state) {
    case 'onda':
      api.damp(e, dt, 14);
      e.yaw = api.turnTo(e.yaw, toP, (e.st < O.mira - 0.3 ? 6 : 1) * dt);
      e.red = true;
      if (e.st >= O.mira) {
        lancar(w, e, { tipo: 'onda', yaw: e.yaw, vel: O.vel, dmg: O.dmg, alcance: 24, red: true, largura: O.largura, y: 1.0, knock: true });
        if (fase2) for (const k of [-0.35, 0.35]) lancar(w, e, { tipo: 'onda', yaw: e.yaw + k, vel: O.vel * 0.9, dmg: O.dmg * 0.8, alcance: 20, red: true, largura: O.largura, y: 1.0 });
        e.red = false;
        api.setState(e, 'disparo');
        e.ondaCd = entre(w, O.cd) * (fase2 ? 0.7 : 1);
      }
      return true;
    case 'disparo':
      api.damp(e, dt, 12);
      if (e.st > 0.5) api.setState(e, 'circle');
      return true;
    case 'fumaca':
      e.vx = e.vz = 0;
      if (e.st >= F.fumaca.some) reaparecer(w, e, api);
      return true;
    case 'parried':
    case 'hit':
      if (e.st > 0.2 && e.fumacaCd <= 0 && w.rand() < 0.4) {
        sumir(w, e, api);
        return true;
      }
      return false;
    case 'enter':
      // acaba de acordar e o jogador ainda está longe: abre com a lâmina fantasma
      if (e.st < 0.3 || d < O.dist[0] || e.ondaCd > 1.5 || e.separado) return false;
      e.ondaCd = 0;
    // falls through
    case 'circle':
    case 'idle':
    case 'approach':
      if (!p.alive) return false;
      if (e.ondaCd <= 0 && d > O.dist[0] && d < O.dist[1] && !e.separado) {
        api.setState(e, 'onda');
        w.events.push({ type: 'enemySwing', who: e.id, red: true, clip: 'onda' });
        return true;
      }
      if (e.fumacaCd <= 0 && (d > 9 || w.rand() < 0.5 * dt)) {
        sumir(w, e, api);
        return true;
      }
      if (e.state !== 'approach') investir(w, e, api, d, 3);
      return false;
  }
  return false;
}

/** Comandante Kurogane: armadura pesada; golpe no chão em área (vermelho: pule ou esquive) e reforços. */
function comandante(w, e, dt, api, d, toP) {
  const F = e.F, G = F.golpeChao, p = w.player;
  e.chaoCd = (e.chaoCd ?? 4) - dt;
  if (!e.chamou && e.hp < e.maxHp * F.reforcos.em && e.state !== 'golpeChao') {
    e.chamou = true;
    api.setState(e, 'grito');
    e.vx = e.vz = 0;
    w.events.push({ type: 'grito', who: e.id, x: e.x, z: e.z });
    return true;
  }
  switch (e.state) {
    case 'grito':
      api.damp(e, dt, 14);
      if (e.st >= 0.5 && !e.reforcou) {
        e.reforcou = true;
        F.reforcos.tipos.forEach((t, i) => {
          const a = e.yaw + Math.PI + (i - 0.5) * 1.4;
          api.reforco(w, e, t, e.x + Math.sin(a) * 5, e.z + Math.cos(a) * 5);
        });
      }
      if (e.st >= 1.4) api.setState(e, 'circle');
      return true;
    case 'golpeChao': {
      api.damp(e, dt, 14);
      if (e.st < G.mira - 0.35) e.yaw = api.turnTo(e.yaw, toP, 4 * dt);
      e.red = e.st < G.mira;
      if (e.st >= G.mira && !e.bateu) {
        e.bateu = true;
        e.red = false;
        const cx = e.x + Math.sin(e.yaw) * G.frente, cz = e.z + Math.cos(e.yaw) * G.frente;
        w.events.push({ type: 'golpeChao', who: e.id, x: cx, z: cz, r: G.raio });
        w.hitstop = Math.max(w.hitstop, 0.05);
        const dd = Math.hypot(p.x - cx, p.z - cz);
        if (dd < G.raio + p.radius && p.y < 0.5) api.enemyHitsPlayer(w, e, { dmg: G.dmg, red: true, knock: true, low: true });
      }
      if (e.st >= G.mira + 0.9) {
        api.setState(e, 'recover');
        e.cooldown = 1.2;
        e.chaoCd = entre(w, G.cd);
      }
      return true;
    }
    case 'circle':
    case 'approach':
      if (p.alive && e.chaoCd <= 0 && d < G.raio + 1.5 && !e.separado) {
        api.setState(e, 'golpeChao');
        e.bateu = false;
        w.events.push({ type: 'enemySwing', who: e.id, red: true, clip: 'golpeChao' });
        return true;
      }
      if (e.state === 'circle') investir(w, e, api, d, 3);
      return false;
  }
  return false;
}

export const BRAINS_J = { arqueiroJ, shinobi, mestre, comandante };
