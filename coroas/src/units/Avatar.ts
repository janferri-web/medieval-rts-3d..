import { SEAL_CLIPS } from "../anim/SealClips";
import * as THREE from 'three';
import { BALANCE } from '../config/balance';
import { CharacterAssets, CharacterInstance, CharacterVariant, Tints } from './CharacterAssets';
import { BowRig, EquipmentMaterials, ToolKind, createTool } from './Equipment';
import { RigInfo } from '../anim/Rig';
import { twoBone } from '../anim/Pose';
import { clipsFor } from '../anim/ClipBuilder';
import { CLIPS } from '../anim/ClipLibrary';
import { MILITARY_CLIPS, ARCHER_CLIPS } from '../anim/MilitaryClips';
import { FARM_CLIPS } from '../anim/FarmClips';
import { BUILD_CLIPS } from '../anim/BuildClips';
import { MOUNTED_CLIPS } from '../anim/MountedClips';
import { STORM_CLIPS } from '../anim/StormClips';
import { HERO_CLIPS, CROWN_CLIPS } from '../anim/HeroClips';

/** Como a ferramenta é segurada. */
type Grip =
  | 'twoHandHeadR' // eixo +Y = mão direita - mão esquerda (machado, picareta)
  | 'twoHandLtoR' // eixo +Y = mão esquerda - mão direita (pá, lança)
  | 'lance' // lança de cavaleiro: em pé no punho direito no repouso; em riste (esquerda→direita) na carga
  | 'rightFist' // espada
  | 'leftArm' // escudo
  | 'back' // nas costas
  | 'shoulder' // carga sobre o ombro direito
  | 'basket' // recipiente entre as duas mãos
  | 'head' // elmo
  | 'chest' // peitoral (osso do peito)
  | 'cloak' // capa: presa ao peito, mas pende pela gravidade (só parte da inclinação do tronco)
  | 'hip' // na cintura
  | 'sheath' // espada embainhada na cintura (lâmina para baixo, dentro da bainha)
  | 'backFlat' // escudo às costas (face para trás)
  | 'bound'; // peça calibrada na pose de repouso (elmo, armadura, botas): segue o osso com a matriz completa

const rigCache = new Map<string, { rig: RigInfo; clips: Map<string, THREE.AnimationClip> }>();

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _inv = new THREE.Matrix4();
const _q2 = new THREE.Quaternion();
const _ikA = new THREE.Vector3(), _ikB = new THREE.Vector3(), _ikC = new THREE.Vector3();
const _ikQ1 = new THREE.Quaternion(), _ikQ2 = new THREE.Quaternion(), _ikQ3 = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qc = new THREE.Quaternion();
const _qd = new THREE.Quaternion();
const _eul = new THREE.Euler();

interface Slot {
  obj: THREE.Object3D;
  grip: Grip;
  /** grip 'bound': osso e matriz local (osso em repouso → peça) */
  bone?: string;
  local?: THREE.Matrix4;
}
/** matrizes de repouso dos ossos (relativas a `root`) por variante, capturadas antes de animar */
const restCache = new Map<string, Map<string, THREE.Matrix4>>();
const boxCache = new Map<string, THREE.Box3>();

/**
 * Personagem visível: malha com LOD, mixer de animação com transições suaves,
 * eventos de clipe sincronizados (impactos, pegar, soltar) e equipamentos ligados ao esqueleto.
 */
export class Avatar {
  /** orçamento dos personagens (vem do perfil de qualidade: `Game` define ao iniciar) */
  /**
   * multidão: com muitos personagens na tela, os que não estão perto animam a uma taxa menor
   * (1 = normal; o `UnitManager` ajusta pela contagem de visíveis do quadro anterior)
   */
  static crowdK = 1;
  /** clipes extras por variante (jogos que usam o Avatar fora das Três Coroas, como Lâmina) */
  static extraClips: Record<string, Record<string, import('../anim/ClipLibrary').ClipDef>> = {};
  static lodCfg = { lod: [42, 88] as [number, number], anim: [60, 110] as [number, number], shadowLod: 1, detail: 0.55 };
  readonly root = new THREE.Group();
  readonly inst: CharacterInstance;
  readonly rig: RigInfo;
  readonly mixer: THREE.AnimationMixer;
  private clips: Map<string, THREE.AnimationClip>;
  private current: THREE.AnimationAction | null = null;
  currentName = '';
  private lastTime = 0;
  private slots = new Map<string, Slot>();
  onEvent?: (name: string, clip: string) => void;
  onFinished?: (clip: string) => void;
  /** ajuste procedural depois da amostragem dos clipes (inclinação do herói) */
  post?: () => void;
  // A correção é visual. Restaure a pose antes do mixer, inclusive na pausa.
  torso?: { pitch: number; roll: number; yaw: number };
  private unbent?: [THREE.Object3D, THREE.Quaternion][];
  /** passo de atualização reduzido para personagens distantes */
  private accum = 0;
  updateInterval = 0;
  /** setor descarregado (streaming): pose a ~4 Hz, sem pós-processo nem equipamentos; eventos seguem */
  dormant = false;
  readonly bone: (n: string) => THREE.Bone;
  private lod = -1;
  bow: BowRig | null = null;
  /** materiais compartilhados de equipamentos */
  get equipment() {
    return this.eq;
  }
  /** flecha encaixada (visível na corda) e se é incendiária */
  nocked = false;
  fireArrow = false;

  constructor(
    assets: CharacterAssets,
    readonly variant: CharacterVariant,
    tints: Tints,
    private eq: EquipmentMaterials,
    /** cavaleiro: conjunto de clipes montados (mesmos nomes, metade inferior na sela) */
    readonly mounted = false,
  ) {
    this.inst = assets.instantiate(variant, tints);
    this.root.add(this.inst.root);
    this.root.scale.setScalar(BALANCE.charScale);
    const key = mounted ? variant + '#montado' : variant;
    let rc = rigCache.get(key);
    if (!rc) {
      const rig = mounted ? rigCache.get(variant)?.rig ?? new RigInfo(this.inst.root) : new RigInfo(this.inst.root);
      rc = { rig, clips: clipsFor(mounted ? { rig, mounted: true } : rig, rig, mounted ? MOUNTED_CLIPS : { ...CLIPS, ...MILITARY_CLIPS, ...ARCHER_CLIPS, ...FARM_CLIPS, ...BUILD_CLIPS, ...STORM_CLIPS, ...(['kael','branor','cc_marinheira'].includes(variant) ? {...CROWN_CLIPS,...SEAL_CLIPS} : {}), ...((variant === 'kael'||variant === 'branor') ? HERO_CLIPS : { klClimb: HERO_CLIPS.klClimb, klDodgeB: HERO_CLIPS.klDodgeB }), ...(Avatar.extraClips[variant] ?? {}) }) };
      rigCache.set(key, rc);
    }
    this.rig = rc.rig;
    this.clips = rc.clips;
    // a animação escreve só quaternions: sem recalcular o Euler (`rotation`) de cada osso a cada
    // escrita — ninguém o lê, e com centenas de personagens isso pesava ~10% da simulação
    const noop = () => {};
    for (const b of this.inst.bones.values()) (b.quaternion as unknown as { _onChange(f: () => void): void })._onChange(noop);
    this.mixer = new THREE.AnimationMixer(this.inst.root);
    this.mixer.addEventListener('finished', (e) => this.onFinished?.((e.action as THREE.AnimationAction).getClip().name));
    this.bone = (n: string) => this.inst.bones.get(n)!;
    if (!restCache.has(variant)) {
      // pose de repouso (antes do mixer): base dos encaixes calibrados
      this.root.updateMatrixWorld(true);
      const inv = this.root.matrixWorld.clone().invert();
      const m = new Map<string, THREE.Matrix4>();
      for (const [n, b] of this.inst.bones) m.set(n, inv.clone().multiply(b.matrixWorld));
      restCache.set(variant, m);
    }
  }

  /** matriz de repouso de um osso, no espaço de `root` */
  restMatrix(bone: string) {
    return restCache.get(this.variant)?.get(bone) ?? null;
  }

  /**
   * Caixa (espaço de `root`, pose de repouso) dos vértices cuja influência somada
   * dos ossos dados passa de `minWeight` — medida real da cabeça, do tronco, dos pés.
   */
  restBox(bones: string[], minWeight = 0.5) {
    const key = this.variant + '|' + bones.join(',') + '|' + minWeight;
    const hit = boxCache.get(key);
    if (hit) return hit;
    const box = new THREE.Box3();
    const mesh = this.inst.lods[0];
    this.root.updateMatrixWorld(true);
    const rootInv = this.root.matrixWorld.clone().invert();
    // Pose de repouso pelo mesmo caminho do skinning: as posições podem vir
    // quantizadas (−1…1) e a conversão para metros mora nas matrizes inversas
    // de ligação. Em repouso, Σ w·(osso·inversa) é igual para todos os ossos.
    const sk = mesh.skeleton;
    const b0 = sk.bones.findIndex((b) => this.restMatrix(b.name));
    const D = new THREE.Matrix4()
      .multiplyMatrices(this.root.matrixWorld, this.restMatrix(sk.bones[b0].name)!)
      .multiply(sk.boneInverses[b0]);
    const toRoot = rootInv.multiply(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(D).multiply(mesh.bindMatrix);
    const g = mesh.geometry;
    const pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    const want = new Set(bones.map((n) => sk.bones.findIndex((b) => b.name === n)).filter((i) => i >= 0));
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (want.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
      if (w < minWeight) continue;
      box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(toRoot));
    }
    boxCache.set(key, box);
    return box;
  }

  /**
   * Prende uma peça calibrada: `placement` é onde ela fica (espaço de `root`) com o
   * personagem em repouso; daí em diante segue o osso, inclusive em rotação e escala.
   */
  attachBound(slot: string, obj: THREE.Object3D, bone: string, placement: THREE.Matrix4) {
    const rest = this.restMatrix(bone);
    if (!rest || !this.inst.bones.has(bone)) return false;
    const old = this.slots.get(slot);
    if (old && old.obj !== obj) old.obj.removeFromParent();
    obj.matrixAutoUpdate = true;
    this.slots.set(slot, { obj, grip: 'bound', bone, local: rest.clone().invert().multiply(placement) });
    this.lod = -1;
    this.root.add(obj);
    return true;
  }

  /** remove o que estiver num encaixe */
  unequip(slot: string) {
    const old = this.slots.get(slot);
    if (old) old.obj.removeFromParent();
    this.slots.delete(slot);
  }

  clip(name: string) {
    return this.clips.get(name);
  }

  /** Duração (s) de um clipe (0 se não existir). */
  clipDuration(name: string): number {
    return this.clips.get(name)?.duration ?? 0;
  }

  /** Velocidade natural (m/s) do clipe de locomoção. */
  clipSpeed(name: string): number {
    // o personagem é ampliado: a passada (e a velocidade natural do clipe) cresce junto
    return ((this.clips.get(name)?.userData.speed as number | undefined) ?? 0) * BALANCE.charScale;
  }

  /**
   * Mistura de locomoção ("blend space"): vários ciclos tocam com a MESMA fase normalizada
   * (u = 0 = contato do pé esquerdo em todos), com pesos dados pelo chamador (velocidade e
   * direção) e cadência `rate` (ciclos/s). Os pesos convergem suavemente (mudança de direção e
   * de andar para correr sem saltos); a entrada e a saída da mistura são transições cruzadas.
   */
  private restartPhase = 0;
  private strideEnd = -Infinity;
  locomote(nodes: [string, number][], rate: number, fade = 0.25) {
    let b = this.blend;
    if (!b) {
      b = this.blend = { acts: new Map(), target: new Map(), phase: 0, rate, group: 1, fadeT: fade };
      const prev = this.current;
      const prevLoco = prev && prev.getClip().userData.speed ? prev : null;
      // Trocas rápidas de direção e retomadas mantêm o pé de apoio.
      if (this.mixer.time - this.strideEnd < .28) b.phase = this.restartPhase;
      if (prevLoco) b.phase = prevLoco.time / prevLoco.getClip().duration;
      if (prev) {
        // o clipe anterior sai enquanto a mistura entra (pesos somam 1)
        if (!nodes.some(([n]) => this.clips.get(n) === prev.getClip())) {
          prev.setEffectiveWeight(prev.getEffectiveWeight()).fadeOut(fade);
          b.group = 0;
        } else b.acts.set(prev.getClip().name, prev);
      }
      this.currentName = '~loco';
    }
    b.rate = rate;
    b.fadeT = fade;
    for (const k of b.target.keys()) b.target.set(k, 0);
    for (const [n, w] of nodes) {
      b.target.set(n, w);
      if (!b.acts.has(n)) {
        const clip = this.clips.get(n);
        if (!clip) throw new Error('clipe inexistente: ' + n);
        const a = this.mixer.clipAction(clip);
        a.stopFading();
        a.reset();
        a.setLoop(THREE.LoopRepeat, Infinity);
        a.enabled = true;
        a.timeScale = 0;
        a.setEffectiveWeight(0);
        a.time = b.phase * clip.duration;
        a.play();
        b.acts.set(n, a);
      }
    }
  }
  private blend: { acts: Map<string, THREE.AnimationAction>; target: Map<string, number>; phase: number; rate: number; group: number; fadeT: number } | null = null;
  /** fase normalizada da locomoção misturada (ou −1 fora dela) */
  get locoPhase() {
    return this.blend ? this.blend.phase : -1;
  }

  private updateBlend(step: number) {
    const b = this.blend!;
    b.phase = (b.phase + b.rate * step) % 1;
    const oldGroup = b.group;
    b.group = Math.min(1, b.group + step / Math.max(0.05, b.fadeT));
    let best: THREE.AnimationAction | null = null, bw = -1, sum = 0;
    const k = 1 - Math.exp(-9 * step);
    const ws = new Map<string, number>();
    for (const [n, a] of b.acts) {
      const w = a.getEffectiveWeight() / Math.max(1e-3, oldGroup);
      const t = b.target.get(n) ?? 0;
      const nw = Math.abs(t - w) < 0.005 ? t : w + (t - w) * k;
      ws.set(n, nw);
      sum += nw;
    }
    for (const [n, a] of b.acts) {
      const w = sum > 1e-4 ? ws.get(n)! / sum : 0;
      a.time = b.phase * a.getClip().duration;
      a.setEffectiveWeight(w * b.group);
      if (w > bw) {
        bw = w;
        best = a;
      }
    }
    if (best && best !== this.current) {
      this.current = best;
      this.lastTime = best.time;
    }
  }

  private leaveBlend(fade: number) {
    const b = this.blend;
    if (!b) return;
    this.restartPhase = b.phase;
    this.strideEnd = this.mixer.time;
    this.blend = null;
    for (const a of b.acts.values()) {
      // continuam andando enquanto somem
      a.timeScale = b.rate * a.getClip().duration;
      if (a.getEffectiveWeight() > 0) a.fadeOut(fade);
      else a.stop();
    }
    this.current = null;
  }

  play(name: string, opts: { fade?: number; timeScale?: number; restart?: boolean } = {}) {
    const clip = this.clips.get(name);
    if (!clip) throw new Error('clipe inexistente: ' + name);
    const loop = clip.userData.loop as boolean;
    if (this.blend) {
      const b = this.blend;
      // fase da mistura passa para o novo ciclo de locomoção (não troca o pé)
      const phase = b.phase;
      const fade = opts.fade ?? 0.25;
      const keep = b.acts.get(name);
      this.leaveBlend(fade);
      this.currentName = '';
      const action = keep ?? this.mixer.clipAction(clip);
      action.stopFading();
      if (!keep) action.reset();
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = !loop;
      action.timeScale = opts.timeScale ?? 1;
      action.enabled = true;
      if (clip.userData.speed) action.time = phase * clip.duration;
      // já presente na mistura: assume o peso todo (o mixer normaliza a soma enquanto os outros somem)
      action.setEffectiveWeight(1);
      if (!keep) action.fadeIn(fade);
      action.play();
      this.current = action;
      this.currentName = name;
      this.lastTime = action.time;
      return;
    }
    if (this.currentName === name && !opts.restart) {
      if (opts.timeScale !== undefined && this.current) this.current.timeScale = opts.timeScale;
      return;
    }
    const action = this.mixer.clipAction(clip);
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = !loop;
    action.timeScale = opts.timeScale ?? 1;
    action.enabled = true;
    action.setEffectiveWeight(1);
    const fade = opts.fade ?? 0.25;
    if (this.current && this.current !== action) {
      // sincroniza fases entre ciclos de locomoção para não "trocar o pé"
      const prev = this.current;
      const pl = prev.getClip().userData.speed && clip.userData.speed;
      if (pl) action.time = (prev.time / prev.getClip().duration) * clip.duration;
      action.play();
      prev.crossFadeTo(action, fade, false);
    } else action.play();
    this.current = action;
    this.currentName = name;
    this.lastTime = action.time;
  }

  setTimeScale(s: number) {
    if (this.current) this.current.timeScale = s;
  }

  /** Equipa um objeto em um encaixe nomeado. */
  equip(slot: string, kind: ToolKind | null, grip: Grip) {
    const old = this.slots.get(slot);
    if (old) old.obj.removeFromParent();
    this.slots.delete(slot);
    if (!kind) return null;
    const obj = createTool(kind, this.eq);
    obj.userData.kind = kind;
    this.slots.set(slot, { obj, grip });
    this.lod = -1;
    this.root.add(obj);
    return obj;
  }

  attachObject(slot: string, obj: THREE.Object3D, grip: Grip) {
    const old = this.slots.get(slot);
    if (old && old.obj !== obj) old.obj.removeFromParent();
    this.slots.set(slot, { obj, grip });
    this.root.add(obj);
  }

  getSlot(slot: string) {
    return this.slots.get(slot)?.obj ?? null;
  }

  sample(fraction:number) {
    if(!this.current)return
    this.current.timeScale=0
    this.current.time=Math.max(0,Math.min(.9999,fraction))*this.current.getClip().duration
  }
  update(dt: number, distToCamera: number, priority = false, detail = false) {
    // LOD e atualização reduzida à distância. Heróis, trabalhadores e a escolta
    // (detail/priority) mantêm a malha completa até ~1,8× mais longe: a câmera do
    // Modo Herói fica a 40–66 m, além do limite comum do LOD0.
    const C = Avatar.lodCfg;
    const far = priority || detail ? distToCamera * C.detail : distToCamera;
    const lod = far < C.lod[0] ? 0 : far < C.lod[1] ? 1 : 2;
    if (lod !== this.lod) {
      this.lod = lod;
      this.inst.setLod(lod);
      // à distância: sem sombras de equipamentos e sem itens pequenos (menos draw calls)
      for (const [name, s] of this.slots) {
        // LOD1: some o que é pequeno (bainha, ferramenta nas costas); LOD2: só a carga e o escudo (silhueta)
        s.obj.visible = lod === 0 || (lod === 1 ? !(name === 'scabbard' || name === 'back' || name === 'bag' || name === 'quiver' || name === 'gearAmulet') : name === 'carry' || name === 'shield' || name === 'carrySack' || name === 'sheaf' || name === 'cloak' || name === 'plate' || name === 'gearHelm' || name === 'gearArmor');
        s.obj.traverse((o) => ((o as THREE.Mesh).castShadow = lod === 0));
      }
      for (const m of this.inst.lods) m.castShadow = lod <= C.shadowLod;
      if (this.bow) this.bow.lod = lod;
    }
    // fora da tela (recortado/escondido): como os dormentes, a animação segue a 4 Hz para os eventos
    // do clipe (extração, entregas) e os encaixes — sem IK e sem matrizes do esqueleto a cada passo
    const unseen = this.dormant || !this.root.visible;
    const k = Avatar.crowdK;
    this.updateInterval = unseen ? 0.25 : priority ? 0 : distToCamera < C.anim[0] ? 0 : distToCamera < C.anim[1] ? k / 30 : k / 15;
    this.accum += dt;
    if (dt>0 && this.accum < this.updateInterval) return;
    const step = this.accum;
    this.accum = 0;
    if (this.blend) this.updateBlend(step);
    if (this.unbent) {
      for (const [bone, q] of this.unbent) bone.quaternion.copy(q);
      if (!this.torso) this.unbent = undefined;
    }
    this.mixer.update(step);
    if (!unseen && this.torso) {
      this.unbent ??= ['spineLow', 'chest'].map(name => [this.inst.bones.get(name)!, new THREE.Quaternion()] as [THREE.Object3D, THREE.Quaternion]);
      for (const [bone, q] of this.unbent) q.copy(bone.quaternion);
      this.bendSpine(this.torso.pitch, this.torso.roll, this.torso.yaw);
    }
    if (!unseen) this.post?.();
    // eventos do clipe atual
    if (this.current && this.onEvent) {
      const clip = this.current.getClip();
      const t = this.current.time;
      const events = clip.userData.events as { name: string; u: number }[];
      const prev = this.lastTime;
      for (const e of events) {
        const et = e.u * clip.duration;
        const crossed = t >= prev ? et > prev && et <= t : et > prev || et <= t;
        if (crossed && this.current.getEffectiveWeight() > 0.5) this.onEvent(e.name, clip.name);
      }
      this.lastTime = t;
    }
    this.lanceDt = step;
    // encaixes sempre (fora da tela no mesmo ritmo reduzido): um objeto recém-preso à mão guarda a
    // posição antiga como deslocamento local até ser reposicionado — e a lógica lê a posição dele
    if (this.slots.size || this.bow) this.placeEquipment();
  }

  /**
   * Inclina o tronco (rad) no espaço do modelo — frente (+pitch) e lado (+roll = para a direita),
   * repartido entre a lombar e o peito; os quadris e as pernas (pés plantados) não mudam.
   */
  bendSpine(pitch: number, roll: number, yaw = 0) {
    this.inst.root.updateMatrixWorld(true);
    const rootQ = this.inst.root.getWorldQuaternion(_q2);
    for (const [name, k] of [['spineLow', 0.6], ['chest', 0.4]] as const) {
      const b = this.inst.bones.get(name);
      if (!b || !b.parent) continue;
      _qa.setFromEuler(_eul.set(pitch * k, yaw * k, roll * k, 'XZY'));
      // rotação no espaço do modelo → espaço do mundo → espaço local do pai
      const qw = _qb.copy(rootQ).multiply(_qa).multiply(_qc.copy(rootQ).invert());
      const qp = b.parent.getWorldQuaternion(_qc);
      const ql = _qd.copy(qp).invert().multiply(qw).multiply(qp);
      b.quaternion.premultiply(ql);
      b.updateMatrixWorld(true);
    }
  }

  /**
   * IK dos pés no relevo (depois da amostragem): a pelve desce o necessário para o pé do lado
   * mais baixo alcançar o chão, cada perna é resolvida (dois ossos, joelho no mesmo plano do
   * clipe) até a altura real do terreno sob o pé, e o pé de apoio acompanha a inclinação.
   * `ground(x, z)` = altura do terreno; o personagem está apoiado na altura do centro.
   */
  footIK(ground: (x: number, z: number) => number) {
    const root = this.inst.root;
    root.updateMatrixWorld(true);
    const base = this.root.getWorldPosition(_ikA).y;
    const sc = BALANCE.charScale;
    const hips = this.inst.bones.get('hips');
    if (!hips) return;
    const d: number[] = [], feet: THREE.Vector3[] = [], lift: number[] = [];
    for (const s of ['_L', '_R']) {
      const f = this.inst.bones.get('foot' + s)!.getWorldPosition(new THREE.Vector3());
      feet.push(f);
      d.push(Math.max(-0.45, Math.min(0.45, ground(f.x, f.z) - base)));
      lift.push(f.y - base);
    }
    if (Math.abs(d[0]) + Math.abs(d[1]) < 0.01) return;
    // pelve: desce pelo pé mais baixo
    const drop = Math.min(0, d[0], d[1]);
    if (drop < 0 && hips.parent) {
      const p = hips.getWorldPosition(_ikB);
      p.y += drop;
      hips.parent.worldToLocal(p);
      hips.position.copy(p);
      hips.updateMatrixWorld(true);
    }
    ['_L', '_R'].forEach((s, i) => {
      const th = this.inst.bones.get('thigh' + s)!, sh = this.inst.bones.get('shin' + s)!, ft = this.inst.bones.get('foot' + s)!;
      const footQ = ft.getWorldQuaternion(new THREE.Quaternion());
      const H = th.getWorldPosition(new THREE.Vector3()), K = sh.getWorldPosition(new THREE.Vector3()), F = ft.getWorldPosition(new THREE.Vector3());
      const T = feet[i].clone();
      T.y += d[i];
      const l1 = K.distanceTo(H), l2 = F.distanceTo(K);
      const axis = F.clone().sub(H).normalize();
      const pole = K.clone().sub(H);
      pole.addScaledVector(axis, -pole.dot(axis));
      if (pole.lengthSq() < 1e-8) pole.copy(this.root.getWorldDirection(_ikC));
      const [u, l] = twoBone(H, T, l1, l2, pole.normalize());
      const rotate = (b: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3) => {
        const wq = b.getWorldQuaternion(_ikQ1);
        const dq = _ikQ2.setFromUnitVectors(from.normalize(), to);
        const nq = dq.multiply(wq);
        const pq = b.parent!.getWorldQuaternion(_ikQ3);
        b.quaternion.copy(pq.invert().multiply(nq));
        b.updateMatrixWorld(true);
      };
      rotate(th, K.clone().sub(H), u);
      const K2 = sh.getWorldPosition(new THREE.Vector3()), F2 = ft.getWorldPosition(new THREE.Vector3());
      rotate(sh, F2.sub(K2), l);
      // pé: mantém a orientação do clipe e, apoiado, deita-se no declive
      const e = 0.35;
      const nx = ground(T.x - e, T.z) - ground(T.x + e, T.z), nz = ground(T.x, T.z - e) - ground(T.x, T.z + e);
      const n = _ikC.set(nx, 2 * e, nz).normalize();
      const w = Math.max(0, Math.min(1, 1 - (lift[i] - 0.1 * sc) / (0.12 * sc)));
      const tilt = _ikQ2.setFromUnitVectors(_ikB.set(0, 1, 0), n);
      _ikQ1.identity().slerp(tilt, w);
      const want = _ikQ1.multiply(footQ);
      const pq = sh.getWorldQuaternion(_ikQ3);
      ft.quaternion.copy(pq.invert().multiply(want));
      ft.updateMatrixWorld(true);
    });
  }

  /** Equipa um arco (rig especial entre as mãos). */
  /** arco guardado às costas (Arven com a espada na mão) */
  bowStowed = false;
  /** tira o arco (troca de arma) */
  unequipBow() {
    this.bow?.obj.removeFromParent();
    this.bow = null;
    this.nocked = false;
  }
  equipBow() {
    if (this.bow) return this.bow;
    this.bow = new BowRig(this.eq);
    this.root.add(this.bow.obj);
    return this.bow;
  }

  /** Ponta da flecha encaixada (mundo), para lançar o projétil exatamente do arco. */
  arrowTip(out = new THREE.Vector3()) {
    // fora da tela as matrizes não são atualizadas a cada passo: recalcula a cadeia até a raiz
    const o = this.bow ? this.bow.obj : this.bone('grip_L');
    if (!this.root.visible || this.dormant) o.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(o.matrixWorld);
  }

  /** Posiciona equipamentos a partir dos pontos de empunhadura (contato exato com as mãos). */
  /** osso de topo do esqueleto (para atualizar só as matrizes dos ossos, não as malhas/LODs) */
  /** carimbo por osso: cada consulta atualiza só a cadeia raiz → osso pedido, uma vez por passo */
  private wStamp = 1;
  private wSeen = new Map<THREE.Object3D, number>();
  private updateBones() {
    this.wStamp++;
    this.root.updateWorldMatrix(true, false);
    this.wSeen.set(this.root, this.wStamp);
  }
  /** osso com matrixWorld atualizada (ancestrais primeiro, sem descer aos filhos) */
  private wb(n: string): THREE.Bone {
    const b = this.inst.bones.get(n)!;
    this.fresh(b);
    return b;
  }
  private fresh(o: THREE.Object3D) {
    if (this.wSeen.get(o) === this.wStamp) return;
    const p = o.parent;
    if (p) this.fresh(p);
    if (o.matrixAutoUpdate) o.updateMatrix();
    if (p) o.matrixWorld.multiplyMatrices(p.matrixWorld, o.matrix);
    else o.matrixWorld.copy(o.matrix);
    this.wSeen.set(o, this.wStamp);
  }
  private placeEquipment() {
    // só a cadeia raiz → ossos (as malhas dos 3 LODs e os equipamentos são atualizados no render)
    this.updateBones();
    _inv.copy(this.root.matrixWorld).invert();
    const gR = this.wb('grip_R');
    const gL = this.wb('grip_L');
    if (this.bow && this.bowStowed) {
      // atravessado nas costas, corda junto ao corpo, por fora da aljava
      const bone = this.wb('back');
      bone.matrixWorld.decompose(this.bow.obj.position, _q, _c);
      this.bow.obj.position.applyMatrix4(_inv);
      const rootQ = new THREE.Quaternion().setFromRotationMatrix(_inv);
      this.bow.obj.quaternion.copy(rootQ.multiply(_q)).multiply(_qBowBack);
      this.bow.obj.position.add(_a.set(0, 0.02, 0.2).applyQuaternion(this.bow.obj.quaternion));
      this.bow.rest();
    } else if (this.bow) {
      const l = new THREE.Vector3().setFromMatrixPosition(gL.matrixWorld).applyMatrix4(_inv);
      const r = new THREE.Vector3().setFromMatrixPosition(gR.matrixWorld).applyMatrix4(_inv);
      this.bow.update(l, r, new THREE.Vector3(0, 0, 1), this.nocked, this.fireArrow);
    }
    for (const { obj, grip, bone: boneName, local } of this.slots.values()) {
      if (grip === 'bound') {
        _m.multiplyMatrices(_inv, this.wb(boneName!).matrixWorld).multiply(local!);
        _m.decompose(obj.position, obj.quaternion, obj.scale);
      } else if (grip === 'lance') {
        // transição suave entre "em pé" (punho direito) e "em riste" (eixo entre as mãos)
        const couched = /^(spRun|spCombat|spThrust)/.test(this.current?.getClip().name ?? '');
        this.lanceK += ((couched ? 1 : 0) - this.lanceK) * Math.min(1, this.lanceDt * 6);
        const r = _a.setFromMatrixPosition(gR.matrixWorld).applyMatrix4(_inv);
        const l = _b.setFromMatrixPosition(gL.matrixWorld).applyMatrix4(_inv);
        const yC = l.clone().sub(r).normalize();
        const yU = new THREE.Vector3(0, 1, 0.1).normalize();
        const y = yU.lerp(yC, this.lanceK).normalize();
        const x = new THREE.Vector3(1, 0, 0);
        x.addScaledVector(y, -x.dot(y)).normalize();
        const z = new THREE.Vector3().crossVectors(x, y);
        _m.makeBasis(x, y, z);
        obj.quaternion.setFromRotationMatrix(_m);
        obj.position.copy(r);
      } else if (grip === 'twoHandHeadR' || grip === 'twoHandLtoR') {
        const r = _a.setFromMatrixPosition(gR.matrixWorld).applyMatrix4(_inv);
        const l = _b.setFromMatrixPosition(gL.matrixWorld).applyMatrix4(_inv);
        const y = grip === 'twoHandHeadR' ? r.clone().sub(l).normalize() : l.clone().sub(r).normalize();
        // fio/face voltados para longe do corpo (direção do golpe)
        const chest = _c.setFromMatrixPosition(this.wb('chest').matrixWorld).applyMatrix4(_inv);
        const away = r.clone().addScaledVector(y, 0.5).sub(chest);
        let x = away.addScaledVector(y, -away.dot(y));
        if (grip === 'twoHandLtoR') x = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0);
        if (x.lengthSq() < 1e-6) x.set(0, 0, 1);
        x.addScaledVector(y, -x.dot(y)).normalize();
        const z = new THREE.Vector3().crossVectors(x, y);
        _m.makeBasis(x, y, z);
        obj.quaternion.setFromRotationMatrix(_m);
        obj.position.copy(r);
      } else if (grip === 'basket') {
        const r = _a.setFromMatrixPosition(gR.matrixWorld).applyMatrix4(_inv);
        const l = _b.setFromMatrixPosition(gL.matrixWorld).applyMatrix4(_inv);
        obj.position.copy(r).add(l).multiplyScalar(0.5);
        obj.position.y += 0.03;
        const side = l.clone().sub(r);
        obj.rotation.set(0, Math.atan2(-side.z, side.x), 0);
      } else {
        const bone = grip === 'rightFist' ? gR : grip === 'leftArm' ? this.wb('hand_L') : grip === 'back' || grip === 'backFlat' ? this.wb('back') : grip === 'shoulder' ? this.wb('carryShoulder') : grip === 'head' ? this.wb('head') : grip === 'chest' || grip === 'cloak' ? this.wb('chest') : this.wb('hipLeft');
        bone.matrixWorld.decompose(obj.position, _q, _c);
        obj.position.applyMatrix4(_inv);
        const rootQ = new THREE.Quaternion().setFromRotationMatrix(_inv);
        obj.quaternion.copy(rootQ.multiply(_q)).multiply(gripOffset(grip, this.rig));
        if (grip === 'cloak') {
          // mantém o rumo do tronco, mas só 35% da inclinação/rolagem: o pano continua caindo
          const f = _a.set(0, 0, 1).applyQuaternion(obj.quaternion);
          const upright = _q.setFromAxisAngle(_b.set(0, 1, 0), Math.atan2(f.x, f.z));
          obj.quaternion.copy(upright.slerp(obj.quaternion, 0.35));
        }
        if (grip === 'shoulder') obj.position.add(new THREE.Vector3(0, 0.07, -0.02));
        // costas: encosta no corpo (eixo Y local do objeto aponta para trás)
        if (grip === 'back') obj.position.add(new THREE.Vector3(0, -0.075, 0).applyQuaternion(obj.quaternion));
        // ferramentas de cabo (+Y) nas costas: cabo ao longo da coluna, cabeça junto ao ombro
        if (grip === 'back' && obj.userData.kind !== 'quiver') obj.quaternion.multiply(_qBackTool);
        if (grip === 'backFlat') obj.position.add(new THREE.Vector3(0, 0.03, 0.1).applyQuaternion(obj.quaternion));
        if (grip === 'head') obj.position.add(new THREE.Vector3(0, 0.112 * (this.rig.height / 1.94), 0.012).applyQuaternion(obj.quaternion));
        if (grip === 'leftArm') {
          const off = new THREE.Vector3(0, 0, 0).applyQuaternion(obj.quaternion);
          obj.position.add(off);
          obj.position.add(this.shieldOffset().applyQuaternion(obj.quaternion));
        }
      }
    }
  }

  private lanceK = 0;
  private lanceDt = 0;

  private shieldOffset() {
    // modelos importados volumosos (manga grossa, casaco largo): escudo mais afastado do antebraço
    if (this.variant.startsWith('pirata_')) {
      const depth = this.variant === 'pirata_capitao' ? 0.232 : this.variant === 'pirata_saqueador' ? 0.217 : 0.203;
      return new THREE.Vector3(0.1, 0.02, depth);
    }
    return new THREE.Vector3(0.1, 0.02, this.variant === 'barb_guerreiro' ? 0.15 : 0.07);
  }
}

/** arco nas costas: braços (+Y) em diagonal sobre a coluna, dorso (+Z) para trás */
const _qBowBack = (() => {
  const y = new THREE.Vector3(0.42, 1, 0).normalize();
  const z = new THREE.Vector3(0, 0, -1);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
})();
const _qBackTool = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
const offsetCache = new WeakMap<RigInfo, Map<Grip, THREE.Quaternion>>();
/** Orientação local fixa do objeto em relação ao osso de encaixe (calculada do referencial da mão em repouso). */
function gripOffset(grip: Grip, rig: RigInfo): THREE.Quaternion {
  let m = offsetCache.get(rig);
  if (!m) offsetCache.set(rig, (m = new Map()));
  let q = m.get(grip);
  if (q) return q;
  const basis = new THREE.Matrix4();
  if (grip === 'rightFist') {
    const h = rig.hand.get('hand_R')!;
    const y = new THREE.Vector3().crossVectors(h.f, h.n).normalize(); // eixo do punho (consistente com MilitaryClips.swordArm)
    const x = h.f.clone().addScaledVector(y, -h.f.dot(y)).normalize();
    basis.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
  } else if (grip === 'leftArm') {
    // escudo preso à mão esquerda: face voltada para o dorso da mão, topo perpendicular aos dedos
    const h = rig.hand.get('hand_L')!;
    const z = h.n.clone().negate();
    const y = new THREE.Vector3().crossVectors(h.f, z).normalize();
    basis.makeBasis(new THREE.Vector3().crossVectors(y, z), y, z);
  } else if (grip === 'head' || grip === 'chest' || grip === 'cloak') {
    basis.identity();
  } else if (grip === 'shoulder') {
    // toras (ao longo de X na geometria) apontando para frente, levemente inclinadas
    basis.makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(0.18));
  } else if (grip === 'back') {
    // eixo X do objeto ao longo das costas, topo inclinado para o ombro direito (−X), face para trás.
    // (a base antiga era espelhada — determinante −1 — e virava a aljava para trás, na horizontal)
    const x = new THREE.Vector3(-0.32, 1, -0.12).normalize();
    const y = new THREE.Vector3(0, 0, -1);
    y.addScaledVector(x, -y.dot(x)).normalize();
    basis.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
  } else if (grip === 'backFlat') {
    // escudo: face (+Z) para trás, topo para cima
    basis.makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1));
  } else if (grip === 'sheath') {
    // espada dentro da bainha: mesma inclinação, lâmina para baixo
    basis.makeRotationX(-0.35).multiply(new THREE.Matrix4().makeRotationZ(Math.PI));
  } else {
    // cintura: bainha inclinada para trás
    basis.makeRotationX(-0.35);
  }
  q = new THREE.Quaternion().setFromRotationMatrix(basis);
  m.set(grip, q);
  return q;
}
