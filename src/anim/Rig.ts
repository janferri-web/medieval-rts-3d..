import * as THREE from 'three';

/**
 * Informações de repouso do esqueleto de jogo (todos os ossos com rotação identidade no repouso,
 * logo os eixos locais coincidem com os do modelo: +Z frente, +X esquerda do personagem, +Y cima).
 */
export class RigInfo {
  readonly rest = new Map<string, THREE.Vector3>(); // posição modelo da cabeça do osso
  readonly parent = new Map<string, string | null>();
  readonly order: string[] = []; // ordem hierárquica (pais antes dos filhos)
  readonly len = new Map<string, number>();
  /** direção de repouso do osso (cabeça -> próximo osso da cadeia) */
  readonly dir = new Map<string, THREE.Vector3>();
  /** referencial da mão em repouso: frente (punho->dedos), palma (normal), lado (indicador->mínimo) */
  readonly hand = new Map<string, { f: THREE.Vector3; n: THREE.Vector3; a: THREE.Vector3 }>();
  readonly fingerHinge = new Map<string, THREE.Vector3>();
  readonly height: number;

  constructor(root: THREE.Object3D) {
    const bones: THREE.Bone[] = [];
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone);
    });
    const byName = new Map(bones.map((b) => [b.name, b]));
    const visit = (b: THREE.Bone, acc: THREE.Vector3) => {
      const p = acc.clone().add(b.position);
      this.rest.set(b.name, p);
      this.parent.set(b.name, (b.parent as THREE.Bone)?.isBone ? b.parent!.name : null);
      this.order.push(b.name);
      for (const c of b.children) if ((c as THREE.Bone).isBone) visit(c as THREE.Bone, p);
    };
    const rootBone = bones.find((b) => !(b.parent as THREE.Bone)?.isBone)!;
    visit(rootBone, new THREE.Vector3());
    const P = (n: string) => this.rest.get(n)!;
    const chain: [string, string][] = [];
    for (const s of ['_L', '_R']) {
      chain.push(['clavicle' + s, 'upperarm' + s], ['upperarm' + s, 'forearm' + s], ['forearm' + s, 'hand' + s], ['hand' + s, 'middle1' + s]);
      chain.push(['thigh' + s, 'shin' + s], ['shin' + s, 'foot' + s], ['foot' + s, 'toes' + s]);
      for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) chain.push([f + '1' + s, f + '2' + s], [f + '2' + s, f + '3' + s]);
    }
    chain.push(['hips', 'spineLow'], ['spineLow', 'spineMid'], ['spineMid', 'chest'], ['chest', 'neck'], ['neck', 'head']);
    for (const [a, b] of chain) {
      const d = P(b).clone().sub(P(a));
      this.len.set(a, d.length());
      this.dir.set(a, d.normalize());
    }
    for (const s of ['_L', '_R']) {
      for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
        this.dir.set(f + '3' + s, this.dir.get(f + '2' + s)!.clone());
        this.len.set(f + '3' + s, this.len.get(f + '2' + s)! * 0.8);
      }
      this.dir.set('toes' + s, new THREE.Vector3(0, 0, 1));
      const f = P('middle1' + s).clone().sub(P('hand' + s)).normalize();
      const a = P('pinky1' + s).clone().sub(P('index1' + s)).normalize();
      let n = new THREE.Vector3().crossVectors(f, a).normalize();
      // a palma fica do lado do polegar (palmar): orienta n
      const th = P('thumb2' + s).clone().sub(P('hand' + s));
      const aa = a.clone().sub(f.clone().multiplyScalar(a.dot(f))).normalize();
      n = new THREE.Vector3().crossVectors(aa, f).normalize();
      if (th.dot(n) < 0) n.negate();
      this.hand.set('hand' + s, { f, n, a: aa });
      for (const fg of ['index', 'middle', 'ring', 'pinky']) {
        const fd = this.dir.get(fg + '1' + s)!;
        this.fingerHinge.set(fg + s, new THREE.Vector3().crossVectors(fd, n).normalize());
      }
      const td = this.dir.get('thumb1' + s)!;
      // a componente ao longo da mão precisa trocar de sinal no lado esquerdo (espelhamento de eixo de rotação)
      this.fingerHinge.set('thumb' + s, new THREE.Vector3().crossVectors(td, n).normalize().lerp(s === '_R' ? f.clone().negate() : f.clone(), 0.4).normalize());
    }
    this.height = Math.max(...[...this.rest.values()].map((v) => v.y)) + 0.12;
    void byName;
  }
}
