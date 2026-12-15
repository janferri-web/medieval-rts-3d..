// O deslocamento e o contato vêm da simulação. O mixer só escolhe a pose.
// Direção visual (bloco B): a preparação assenta o peso devagar, o golpe
// acelera nos últimos 35% da janela, a pose de impacto segura um instante e a
// recuperação desacelera até a guarda. O contato continua no mesmo instante.
const easeOut = (x) => 1 - (1 - x) * (1 - x);
const easeIn = (x) => x * x * x;
export function strikeCurve(x, coil = 0.5, snap = 0.65) {
  const k = Math.max(0, Math.min(1, x));
  if (k < snap) return coil * easeOut(k / snap);
  return coil + (1 - coil) * easeIn((k - snap) / (1 - snap));
}
export function settleCurve(x) {
  const k = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - k, 2.2);
}
export function attackPhase(age, windup, contact, recovery) {
  if (age < windup)
    return contact * strikeCurve(Math.max(0, age) / windup, 0.46, 0.62);
  const after = age - windup,
    hold = Math.min(0.05, recovery * 0.18);
  if (after < hold) return contact;
  return Math.min(
    1,
    contact + (1 - contact) * settleCurve((after - hold) / (recovery - hold)),
  );
}
const unit = (x) => Math.max(0, Math.min(x, 1));
export function gait(a, speed, dt, archer = false) {
  const slow = archer ? "arWalk" : "crownWalk",
    fast = archer ? "arRun" : "crownRun";
  const rate = Math.max(0.01, speed);
  const walk = a.clipSpeed(slow) * 1.15;
  const run = a.clipSpeed(fast) * 1.15;
  const t = unit((rate - walk) / (run - walk));
  const blend = t * t * (3 - 2 * t);
  const stride =
    (1 - blend) * walk * a.clipDuration(slow) +
    blend * run * a.clipDuration(fast);
  a.locomote(
    [
      [slow, 1 - blend],
      [fast, blend],
    ],
    Math.max(0.35, rate / stride),
    dt ? 0.115 : 0.001,
  );
}

// O jogador muda de rumo de imediato. O peito antecipa a curva e o peso
// volta ao centro depois, sem alterar o ponto de contato com o terreno.
export function bodyMotion(a, speed, angle, dt) {
  const body = (a.torso ??= { pitch: 0, roll: 0, yaw: 0 });
  const drive = unit(speed / 7.8);
  const turn = Math.max(-1, Math.min(1, angle * 1.75));
  const smooth = 1 - Math.exp(-18 * dt);
  a.effort ??= 0;
  const accel = drive - a.effort;
  a.effort += accel * (1 - Math.exp(-9 * dt));
  body.pitch += (0.17 * accel - body.pitch) * smooth;
  body.roll += (-0.19 * turn * drive - body.roll) * smooth;
  body.yaw += (0.27 * turn * drive - body.yaw) * smooth;
  return body;
}

// Abaixe apenas a resolução 3D após lentidão contínua. A interface e o
// tamanho na tela permanecem fixos. Exija folga por mais tempo para subir.
export function adaptiveScale(renderer) {
  const base = renderer.getPixelRatio();
  const floor = Math.min(base, 1);
  let frames = 0,
    seconds = 0,
    fast = 0;
  return (dt, active) => {
    const scale = renderer.getPixelRatio();
    if (!active) {
      if (scale !== base) renderer.setPixelRatio(base);
      frames = seconds = fast = 0;
      return;
    }
    if (base === floor || !(dt > 0) || dt > 0.25) return;
    seconds += Math.min(0.1, dt);
    if (++frames < 36) return;
    const avg = seconds / frames;
    frames = seconds = 0;
    fast = avg < 0.021 ? fast + 1 : 0;
    if (avg > 0.036 && scale > floor) {
      renderer.setPixelRatio(Math.max(floor, scale - 0.18));
    } else if (fast >= 6 && scale < base) {
      renderer.setPixelRatio(Math.min(base, scale + 0.18));
      fast = 0;
    }
  };
}
