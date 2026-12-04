/**
 * Converte capturas de movimento (BVH da base CMU, conversão cgspeed) em ciclos de locomoção
 * no formato de pose de alto nível do jogo (src/anim/Pose.ts), já ajustados às proporções do
 * esqueleto de destino (retargeting por comprimento de perna e por direções dos ossos).
 *
 *   npx tsx scripts/anim/mocapToPose.ts <bvh> <início?> --report      (lista passos/ciclos)
 *   npx tsx scripts/anim/mocapToPose.ts            (gera src/anim/mocap/kaelLoco.ts)
 *
 * Para cada ciclo (dois passos, do apoio do calcanhar esquerdo ao seguinte):
 * - referencial móvel com velocidade constante (média do ciclo): pé de apoio fica fixo no mundo
 *   quando o personagem anda à mesma velocidade — sem deslizar;
 * - tornozelos (posição), polo dos joelhos, inclinação do pé e dobra dos dedos;
 * - quadris (centro das articulações do quadril + rotação), coluna, pescoço, cabeça;
 * - braços por direções no espaço do peito (independem do comprimento do braço), clavícula;
 * - mão direita relativa ao ombro (camada da espada: o jogo soma o desvio amortecido à guarda);
 * - suavização gaussiana leve e correção de deriva para o laço fechar sem salto.
 * Origem dos dados e licença: docs/ASSETS.md (CMU Graphics Lab Motion Capture Database).
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';

interface Joint {
  name: string;
  offset: THREE.Vector3;
  channels: string[];
  children: Joint[];
  parent: Joint | null;
  ci: number; // índice do primeiro canal no quadro
}

function parseBVH(src: string) {
  const tok = src.split(/\s+/).filter(Boolean);
  let i = 0;
  const joints: Joint[] = [];
  let nch = 0;
  const readJoint = (parent: Joint | null): Joint => {
    const name = tok[i++];
    if (tok[i++] !== '{') throw new Error('BVH: { esperado');
    const j: Joint = { name, offset: new THREE.Vector3(), channels: [], children: [], parent, ci: 0 };
    joints.push(j);
    for (;;) {
      const t = tok[i++];
      if (t === 'OFFSET') j.offset.set(+tok[i++], +tok[i++], +tok[i++]);
      else if (t === 'CHANNELS') {
        const n = +tok[i++];
        j.ci = nch;
        for (let k = 0; k < n; k++) j.channels.push(tok[i++]);
        nch += n;
      } else if (t === 'JOINT') j.children.push(readJoint(j));
      else if (t === 'End') {
        i++; // Site
        i++; // {
        const e: Joint = { name: name + '_end', offset: new THREE.Vector3(), channels: [], children: [], parent: j, ci: 0 };
        i++; // OFFSET
        e.offset.set(+tok[i++], +tok[i++], +tok[i++]);
        i++; // }
        j.children.push(e);
        joints.push(e);
      } else if (t === '}') break;
      else throw new Error('BVH: token inesperado ' + t);
    }
    return j;
  };
  if (tok[i++] !== 'HIERARCHY' || tok[i++] !== 'ROOT') throw new Error('BVH inválido');
  readJoint(null);
  if (tok[i++] !== 'MOTION') throw new Error('BVH: MOTION');
  i++; // Frames:
  const nf = +tok[i++];
  i += 2; // Frame Time:
  const dt = +tok[i++];
  const frames: Float64Array[] = [];
  for (let f = 0; f < nf; f++) {
    const a = new Float64Array(nch);
    for (let k = 0; k < nch; k++) a[k] = +tok[i++];
    frames.push(a);
  }
  return { joints, frames, dt };
}

type FK = Map<string, { p: THREE.Vector3; q: THREE.Quaternion }>;
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const AX: Record<string, THREE.Vector3> = { X: new THREE.Vector3(1, 0, 0), Y: new THREE.Vector3(0, 1, 0), Z: new THREE.Vector3(0, 0, 1) };

function fk(joints: Joint[], fr: Float64Array): FK {
  const out: FK = new Map();
  const tq = new THREE.Quaternion();
  for (const j of joints) {
    const q = new THREE.Quaternion();
    const lp = j.offset.clone();
    j.channels.forEach((c, k) => {
      const v = fr[j.ci + k];
      if (c.endsWith('position')) lp.setComponent('XYZ'.indexOf(c[0]), v);
      else q.multiply(tq.setFromAxisAngle(AX[c[0]], v * D2R));
    });
    if (!j.parent) out.set(j.name, { p: lp, q });
    else {
      const pp = out.get(j.parent.name)!;
      out.set(j.name, { p: pp.p.clone().add(lp.applyQuaternion(pp.q)), q: pp.q.clone().multiply(q) });
    }
  }
  return out;
}

// ------------------------------------------------------------------ esqueleto de destino (Kael)
/** Dimensões do esqueleto de destino no espaço de referência (1,80 m; ver Pose.ts). */
export interface TargetRig {
  scale: number; // altura do rig / 1,80
  hips: [number, number, number]; // repouso do osso dos quadris (m, modelo)
  hipJoint: [number, number, number]; // articulação do quadril esquerda (m, modelo)
  thigh: number;
  shin: number;
  ankleY: number; // altura do tornozelo com o pé plano (m)
}
const KAEL: TargetRig = { scale: 1.898229 / 1.8, hips: [0, 1.0514, -0.0589], hipJoint: [0.1179, 1.0573, -0.0036], thigh: 0.491, shin: 0.495, ankleY: 0.0804 };

interface Cycle {
  file: string;
  from: number; // quadro do apoio esquerdo
  to: number; // apoio esquerdo seguinte
}

const n3 = (v: THREE.Vector3, d = 4) => [+v.x.toFixed(d), +v.y.toFixed(d), +v.z.toFixed(d)];

/** Eventos de apoio (calcanhar) de um pé: início dos intervalos com o pé quase parado e baixo. */
function strikes(F: FK[], foot: string, dt: number) {
  const sp: number[] = [], h: number[] = [];
  for (let f = 0; f < F.length; f++) {
    const a = F[f].get(foot)!.p, b = F[Math.min(F.length - 1, f + 1)].get(foot)!.p;
    sp.push(Math.hypot(b.x - a.x, b.z - a.z) / dt);
    h.push(a.y);
  }
  const hmin = Math.min(...h);
  const vmax = Math.max(...sp);
  const st = sp.map((v, f) => v < vmax * 0.22 && h[f] < hmin + 2.2);
  const out: number[] = [];
  for (let f = 1; f < st.length; f++) if (st[f] && !st[f - 1]) out.push(f);
  return { out, hmin };
}

function analyse(file: string) {
  const { joints, frames, dt } = parseBVH(fs.readFileSync(file, 'utf8'));
  const F = frames.map((fr) => fk(joints, fr));
  return { joints, F, dt };
}

function report(file: string) {
  const { F, dt } = analyse(file);
  const L = strikes(F, 'LeftFoot', dt), R = strikes(F, 'RightFoot', dt);
  console.log(file, 'quadros', F.length, 'dt', dt);
  console.log(' apoios E', L.out.join(','), ' D', R.out.join(','));
  for (let k = 0; k + 1 < L.out.length; k++) {
    const a = L.out[k], b = L.out[k + 1];
    const pa = F[a].get('Hips')!.p, pb = F[b].get('Hips')!.p;
    const d = Math.hypot(pb.x - pa.x, pb.z - pa.z);
    console.log(`  ciclo ${a}-${b}: ${((b - a) * dt).toFixed(3)} s, ${d.toFixed(2)} un, ${(d / ((b - a) * dt)).toFixed(2)} un/s`);
  }
}

// ------------------------------------------------------------------ conversão de um ciclo
interface Sample {
  [k: string]: number[];
}

function convert(c: Cycle, rig: TargetRig, N: number) {
  const { joints, F, dt } = analyse(c.file);
  const legM = (n: string) => joints.find((j) => j.name === n)!.offset.length();
  const mLeg = legM('LeftLeg') + legM('LeftFoot');
  const k = (rig.thigh + rig.shin) / rig.scale / mLeg; // unidades de captura → referência 1,80 m
  const S = rig.scale;
  const hipsRest = new THREE.Vector3(...rig.hips).divideScalar(S);
  const hjMid = new THREE.Vector3(0, rig.hipJoint[1], rig.hipJoint[2]).divideScalar(S).sub(hipsRest);
  const ankleRest = rig.ankleY / S;

  // referencial móvel: direção e velocidade médias do ciclo
  const a = c.from, b = c.to;
  const T = (b - a) * dt;
  const pa = F[a].get('Hips')!.p, pb = F[b].get('Hips')!.p;
  const D = new THREE.Vector3(pb.x - pa.x, 0, pb.z - pa.z);
  const dist = D.length();
  D.normalize();
  const psi = Math.atan2(D.x, D.z);
  const qInv = new THREE.Quaternion().setFromAxisAngle(AX.Y, -psi);
  const mean = new THREE.Vector3();
  for (let f = a; f < b; f++) mean.add(F[f].get('Hips')!.p);
  mean.divideScalar(b - a);
  // solo: altura do tornozelo com o pé plano (média dos mínimos dos dois pés)
  const lo = (n: string) => Math.min(...F.slice(a, b + 1).map((x) => x.get(n)!.p.y));
  const floorAnkle = (lo('LeftFoot') + lo('RightFoot')) / 2;
  const midF = (a + b) / 2;
  const toLocal = (p: THREE.Vector3, f: number) => {
    const o = mean.clone().addScaledVector(D, ((f - midF) / (b - a)) * dist);
    const v = p.clone().sub(o);
    v.y = p.y - floorAnkle;
    v.applyQuaternion(qInv);
    return v.multiplyScalar(k).add(new THREE.Vector3(0, ankleRest, 0));
  };
  const rotLocal = (q: THREE.Quaternion) => qInv.clone().multiply(q);
  const eul = (q: THREE.Quaternion) => {
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    return [e.x * R2D, e.y * R2D, -e.z * R2D]; // pitch, yaw, roll (convenção de Pose.ts)
  };
  const eulerQuat = (pyr: number[], s = 1) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pyr[0] * D2R * s, pyr[1] * D2R * s, -pyr[2] * D2R * s, 'YXZ'));
  const restFoot = joints.find((j) => j.name === 'LeftToeBase')!.offset.clone();
  const restFootR = joints.find((j) => j.name === 'RightToeBase')!.offset.clone();
  const elev = (v: THREE.Vector3) => Math.atan2(v.y, Math.hypot(v.x, v.z)) * R2D;
  const head = (v: THREE.Vector3) => Math.atan2(v.x, v.z) * R2D;

  const rows: Sample[] = [];
  for (let f = a; f <= b; f++) {
    const J = F[f];
    const P = (n: string) => toLocal(J.get(n)!.p, f);
    const Q = (n: string) => rotLocal(J.get(n)!.q);
    const s: Sample = {};
    // quadris
    const qh = Q('Hips');
    const hipE = eul(qh);
    const mid = P('LeftUpLeg').add(P('RightUpLeg')).multiplyScalar(0.5);
    const hipsPos = mid.clone().sub(hjMid.clone().applyQuaternion(eulerQuat(hipE)));
    s.hips = [hipsPos.x - hipsRest.x, hipsPos.y - hipsRest.y, hipsPos.z - hipsRest.z, ...hipE];
    // coluna (o jogo reparte em três ossos), pescoço e cabeça
    const qc = Q('Spine1');
    const spE = eul(qh.clone().invert().multiply(qc));
    s.spine = spE;
    s.neck = eul(qc.clone().invert().multiply(Q('Neck1')));
    s.head = eul(Q('Neck1').invert().multiply(Q('Head')));
    // referencial do peito como o jogo o reconstrói (quadris × coluna em 0,3/0,35/0,35)
    const chestQ = eulerQuat(hipE).multiply(eulerQuat(spE, 0.3)).multiply(eulerQuat(spE, 0.35)).multiply(eulerQuat(spE, 0.35));
    const toChest = chestQ.clone().invert();
    for (const [side, pre] of [['L', 'Left'], ['R', 'Right']] as const) {
      const sg = side === 'L' ? 1 : -1;
      // pernas
      const hip = P(pre + 'UpLeg'), knee = P(pre + 'Leg'), ank = P(pre + 'Foot'), toe = P(pre + 'ToeBase'), tip = P(pre + 'ToeBase_end');
      const axis = ank.clone().sub(hip).normalize();
      const pole = knee.clone().sub(hip);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const fv = toe.clone().sub(ank), tv = tip.clone().sub(toe);
      const rf = side === 'L' ? restFoot : restFootR;
      const pitch = elev(fv) - elev(rf);
      const toes = elev(tv) - elev(fv) - (0 - elev(rf));
      // abertura pelo eixo calcanhar→ponta (estável mesmo com o pé quase vertical no impulso)
      const tipV = tip.clone().sub(ank);
      const rtip = rf.clone().add(joints.find((j) => j.name === pre + 'ToeBase_end')!.offset);
      let dyaw = head(tipV) - head(rtip);
      dyaw = ((((dyaw + 180) % 360) + 360) % 360) - 180;
      const yaw = Math.max(-25, Math.min(25, dyaw * sg));
      s['leg' + side] = [...n3(ank), ...n3(pole), pitch, Math.max(0, toes), yaw];
      // braços: direções no espaço do peito
      const sh = P(pre + 'Arm'), el = P(pre + 'ForeArm'), wr = P(pre + 'Hand');
      const up = el.clone().sub(sh).normalize().applyQuaternion(toChest);
      const fo = wr.clone().sub(el).normalize().applyQuaternion(toChest);
      // clavícula: elevação/projeção relativa ao peito
      const qcl = Q('Spine1').invert().multiply(Q(pre + 'Shoulder'));
      const ce = new THREE.Euler().setFromQuaternion(qcl, 'XYZ');
      const shrug = ce.z * R2D * sg, reach = -ce.y * R2D * sg;
      // mão relativa ao ombro, no espaço do peito, em comprimentos de braço
      const armLen = sh.distanceTo(el) + el.distanceTo(wr);
      const hand = wr.clone().sub(sh).applyQuaternion(toChest).divideScalar(armLen);
      s['arm' + side] = [...n3(up), ...n3(fo), shrug, reach, ...n3(hand)];
    }
    rows.push(s);
  }
  // suavização gaussiana (σ ≈ 2 quadros a 120 Hz) com borda cíclica
  const keysS = Object.keys(rows[0]);
  const n = rows.length - 1; // último = primeiro do próximo ciclo
  const sm: Sample[] = [];
  const w = [1, 4, 7, 4, 1].map((x) => x / 17);
  for (let f = 0; f <= n; f++) {
    const o: Sample = {};
    for (const key of keysS) {
      const len = rows[0][key].length;
      o[key] = new Array(len).fill(0);
      for (let d = -2; d <= 2; d++) {
        let g = f + d;
        // extensão cíclica: compensa a deriva acumulada no ciclo
        let off = 0;
        if (g < 0) {
          g += n;
          off = -1;
        } else if (g > n) {
          g -= n;
          off = 1;
        }
        for (let c2 = 0; c2 < len; c2++) o[key][c2] += w[d + 2] * (rows[g][key][c2] - off * (rows[n][key][c2] - rows[0][key][c2]));
      }
    }
    sm.push(o);
  }
  // correção de deriva: o fim do ciclo volta exatamente ao início
  for (let f = 0; f <= n; f++) {
    const t = f / n;
    for (const key of keysS) for (let c2 = 0; c2 < sm[f][key].length; c2++) sm[f][key][c2] -= t * (sm[n][key][c2] - sm[0][key][c2]);
  }
  // centro lateral: média dos dois tornozelos (o sujeito capturado não é simétrico)
  let cx = 0;
  for (let f = 0; f < n; f++) cx += (sm[f].legL[0] + sm[f].legR[0]) / (2 * n);
  for (let f = 0; f <= n; f++) {
    sm[f].legL[0] -= cx;
    sm[f].legR[0] -= cx;
    sm[f].hips[0] -= cx;
  }
  // fase: u = 0 no contato do calcanhar esquerdo (tornozelo esquerdo mais à frente)
  let f0i = 0;
  for (let f = 1; f < n; f++) if (sm[f].legL[2] > sm[f0i].legL[2]) f0i = f;
  const rot = sm.slice(f0i, n).concat(sm.slice(0, f0i));
  rot.push(rot[0]);
  sm.splice(0, sm.length, ...rot);
  // reamostragem uniforme (N amostras por ciclo)
  const out: Record<string, number[]> = {};
  for (const key of keysS) out[key] = [];
  for (let i = 0; i < N; i++) {
    const x = (i / N) * n;
    const f0 = Math.floor(x), u = x - f0;
    for (const key of keysS) for (let c2 = 0; c2 < sm[0][key].length; c2++) out[key].push(+(sm[f0][key][c2] * (1 - u) + sm[Math.min(n, f0 + 1)][key][c2] * u).toFixed(4));
  }
  // velocidade no referencial do jogo (referência 1,80 m; o construtor multiplica pela escala do rig)
  return { duration: +T.toFixed(4), speed: +((dist * k) / T).toFixed(4), n: N, ch: out };
}

// ------------------------------------------------------------------ principal
const MOCAP = process.env.MOCAP ?? path.resolve(process.env.HOME ?? '.', 'mocap');
const args = process.argv.slice(2);
if (args.includes('--report')) {
  for (const f of args.filter((x) => !x.startsWith('--'))) report(f);
} else {
  const cyc = (env: string, def: Cycle): Cycle => {
    const v = process.env[env];
    if (!v) return def;
    const [file, from, to] = v.split(':');
    return { file, from: +from, to: +to };
  };
  const walk = cyc('WALK', { file: path.join(MOCAP, 'data/035/35_01.bvh'), from: 0, to: 0 });
  const run = cyc('RUN', { file: path.join(MOCAP, 'data/016/16_35.bvh'), from: 0, to: 0 });
  const W = convert(walk, KAEL, 48);
  const R = convert(run, KAEL, 32);
  const txt =
    `/* Gerado por scripts/anim/mocapToPose.ts — não editar à mão.\n` +
    ` * Ciclos de locomoção da CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu),\n` +
    ` * reajustados ao esqueleto de Kael. Fontes: ${path.basename(walk.file)} ${walk.from}-${walk.to}, ${path.basename(run.file)} ${run.from}-${run.to}. */\n` +
    `import type { MocapCycle } from '../MocapCycle';\n` +
    `export const KAEL_WALK: MocapCycle = ${JSON.stringify(W)};\n` +
    `export const KAEL_RUN: MocapCycle = ${JSON.stringify(R)};\n`;
  const outF = path.resolve('src/anim/mocap/kaelLoco.ts');
  fs.mkdirSync(path.dirname(outF), { recursive: true });
  fs.writeFileSync(outF, txt);
  console.log('ok', outF, 'walk', W.duration, 's', W.speed, 'm/s ref; run', R.duration, 's', R.speed, 'm/s ref');
}
