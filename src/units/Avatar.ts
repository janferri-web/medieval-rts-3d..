import * as THREE from 'three';
import { BALANCE } from '../config/balance';
import { CharacterAssets, CharacterInstance, CharacterVariant, Tints } from './CharacterAssets';
import { BowRig, EquipmentMaterials, ToolKind, createTool } from './Equipment';
import { RigInfo } from '../anim/Rig';
import { clipsFor } from '../anim/ClipBuilder';
import { CLIPS } from '../anim/ClipLibrary';
import { MILITARY_CLIPS, ARCHER_CLIPS } from '../anim/MilitaryClips';
import { FARM_CLIPS } from '../anim/FarmClips';
import { BUILD_CLIPS } from '../anim/BuildClips';
import { MOUNTED_CLIPS } from '../anim/MountedClips';
import { STORM_CLIPS } from '../anim/StormClips';
import { HERO_CLIPS } from '../anim/HeroClips';

/** Como a ferramenta é segurada. */
type Grip =
  | 'twoHandHeadR' // eixo +Y = mão direita - mão esquerda (machado, picareta)
  | 'twoHandLtoR' // eixo +Y = mão esquerda - mão direita (pá, lança)
  | 'rightFist' // espada
  | 'leftArm' // escudo
  | 'back' // nas costas
  | 'shoulder' // carga sobre o ombro direito
  | 'basket' // recipiente entre as duas mãos
  | 'head' // elmo
  | 'chest' // peitoral (osso do peito)
  | 'cloak' // capa: presa ao peito, mas pende pela gravidade (só parte da inclinação do tronco)
  | 'hip'; // na cintura

const rigCache = new Map<string, { rig: RigInfo; clips: Map<string, THREE.AnimationClip> }>();

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _inv = new THREE.Matrix4();
const _q2 = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qc = new THREE.Quaternion();
const _qd = new THREE.Quaternion();
const _eul = new THREE.Euler();

interface Slot {
  obj: THREE.Object3D;
  grip: Grip;
}

/**
 * Personagem visível: malha com LOD, mixer de animação com transições suaves,
 * eventos de clipe sincronizados (impactos, pegar, soltar) e equipamentos ligados ao esqueleto.
 */
export class Avatar {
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
  /** passo de atualização reduzido para personagens distantes */
  private accum = 0;
  updateInterval = 0;
  private readonly bone: (n: string) => THREE.Bone;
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
      rc = { rig, clips: clipsFor(mounted ? { rig, mounted: true } : rig, rig, mounted ? MOUNTED_CLIPS : { ...CLIPS, ...MILITARY_CLIPS, ...ARCHER_CLIPS, ...FARM_CLIPS, ...BUILD_CLIPS, ...STORM_CLIPS, ...(variant === 'kael' ? HERO_CLIPS : {}) }) };
      rigCache.set(key, rc);
    }
    this.rig = rc.rig;
    this.clips = rc.clips;
    this.mixer = new THREE.AnimationMixer(this.inst.root);
    this.mixer.addEventListener('finished', (e) => this.onFinished?.((e.action as THREE.AnimationAction).getClip().name));
    this.bone = (n: string) => this.inst.bones.get(n)!;
  }

  clip(name: string) {
    return this.clips.get(name);
  }

  /** Velocidade natural (m/s) do clipe de locomoção. */
  clipSpeed(name: string): number {
    // o personagem é ampliado: a passada (e a velocidade natural do clipe) cresce junto
    return ((this.clips.get(name)?.userData.speed as number | undefined) ?? 0) * BALANCE.charScale;
  }

  play(name: string, opts: { fade?: number; timeScale?: number; restart?: boolean } = {}) {
    const clip = this.clips.get(name);
    if (!clip) throw new Error('clipe inexistente: ' + name);
    const loop = clip.userData.loop as boolean;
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

  update(dt: number, distToCamera: number) {
    // LOD e atualização reduzida à distância
    const lod = distToCamera < 38 ? 0 : distToCamera < 85 ? 1 : 2;
    if (lod !== this.lod) {
      this.lod = lod;
      this.inst.setLod(lod);
      // à distância: sem sombras de equipamentos e sem itens pequenos (menos draw calls)
      for (const [name, s] of this.slots) {
        // LOD1: some o que é pequeno (bainha, ferramenta nas costas); LOD2: só a carga e o escudo (silhueta)
        s.obj.visible = lod === 0 || (lod === 1 ? !(name === 'scabbard' || name === 'back' || name === 'bag' || name === 'quiver') : name === 'carry' || name === 'shield' || name === 'carrySack' || name === 'sheaf' || name === 'cloak' || name === 'plate');
        s.obj.traverse((o) => ((o as THREE.Mesh).castShadow = lod === 0));
      }
      for (const m of this.inst.lods) m.castShadow = lod < 2;
      if (this.bow) this.bow.lod = lod;
    }
    this.updateInterval = distToCamera < 60 ? 0 : distToCamera < 110 ? 1 / 30 : 1 / 15;
    this.accum += dt;
    if (this.accum < this.updateInterval) return;
    const step = this.accum;
    this.accum = 0;
    this.mixer.update(step);
    this.post?.();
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
    if (this.slots.size || this.bow) this.placeEquipment();
  }

  /**
   * Inclina o tronco (rad) no espaço do modelo — frente (+pitch) e lado (+roll = para a direita),
   * repartido entre a lombar e o peito; os quadris e as pernas (pés plantados) não mudam.
   */
  bendSpine(pitch: number, roll: number) {
    this.inst.root.updateMatrixWorld(true);
    const rootQ = this.inst.root.getWorldQuaternion(_q2);
    for (const [name, k] of [['spineLow', 0.6], ['chest', 0.4]] as const) {
      const b = this.inst.bones.get(name);
      if (!b || !b.parent) continue;
      _qa.setFromEuler(_eul.set(pitch * k, 0, roll * k, 'XZY'));
      // rotação no espaço do modelo → espaço do mundo → espaço local do pai
      const qw = _qb.copy(rootQ).multiply(_qa).multiply(_qc.copy(rootQ).invert());
      const qp = b.parent.getWorldQuaternion(_qc);
      const ql = _qd.copy(qp).invert().multiply(qw).multiply(qp);
      b.quaternion.premultiply(ql);
      b.updateMatrixWorld(true);
    }
  }

  /** Equipa um arco (rig especial entre as mãos). */
  equipBow() {
    if (this.bow) return this.bow;
    this.bow = new BowRig(this.eq);
    this.root.add(this.bow.obj);
    return this.bow;
  }

  /** Ponta da flecha encaixada (mundo), para lançar o projétil exatamente do arco. */
  arrowTip(out = new THREE.Vector3()) {
    if (!this.bow) return out.setFromMatrixPosition(this.bone('grip_L').matrixWorld);
    return out.setFromMatrixPosition(this.bow.obj.matrixWorld);
  }

  /** Posiciona equipamentos a partir dos pontos de empunhadura (contato exato com as mãos). */
  private placeEquipment() {
    this.root.updateMatrixWorld(true);
    _inv.copy(this.root.matrixWorld).invert();
    const gR = this.bone('grip_R');
    const gL = this.bone('grip_L');
    if (this.bow) {
      const l = new THREE.Vector3().setFromMatrixPosition(gL.matrixWorld).applyMatrix4(_inv);
      const r = new THREE.Vector3().setFromMatrixPosition(gR.matrixWorld).applyMatrix4(_inv);
      this.bow.update(l, r, new THREE.Vector3(0, 0, 1), this.nocked, this.fireArrow);
    }
    for (const { obj, grip } of this.slots.values()) {
      if (grip === 'twoHandHeadR' || grip === 'twoHandLtoR') {
        const r = _a.setFromMatrixPosition(gR.matrixWorld).applyMatrix4(_inv);
        const l = _b.setFromMatrixPosition(gL.matrixWorld).applyMatrix4(_inv);
        const y = grip === 'twoHandHeadR' ? r.clone().sub(l).normalize() : l.clone().sub(r).normalize();
        // fio/face voltados para longe do corpo (direção do golpe)
        const chest = _c.setFromMatrixPosition(this.bone('chest').matrixWorld).applyMatrix4(_inv);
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
        const bone = grip === 'rightFist' ? gR : grip === 'leftArm' ? this.bone('hand_L') : grip === 'back' ? this.bone('back') : grip === 'shoulder' ? this.bone('carryShoulder') : grip === 'head' ? this.bone('head') : grip === 'chest' || grip === 'cloak' ? this.bone('chest') : this.bone('hipLeft');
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
        if (grip === 'head') obj.position.add(new THREE.Vector3(0, 0.112 * (this.rig.height / 1.94), 0.012).applyQuaternion(obj.quaternion));
        if (grip === 'leftArm') {
          const off = new THREE.Vector3(0, 0, 0).applyQuaternion(obj.quaternion);
          obj.position.add(off);
          obj.position.add(this.shieldOffset().applyQuaternion(obj.quaternion));
        }
      }
    }
  }

  private shieldOffset() {
    return new THREE.Vector3(0.1, 0.02, 0.07);
  }
}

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
    basis.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.3, 0.2, -1).normalize(), new THREE.Vector3(1, 0, 0));
  } else {
    // cintura: bainha inclinada para trás
    basis.makeRotationX(-0.35);
  }
  q = new THREE.Quaternion().setFromRotationMatrix(basis);
  m.set(grip, q);
  return q;
}
