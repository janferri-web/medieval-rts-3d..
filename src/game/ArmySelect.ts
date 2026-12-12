import { CLASSES, classOf as clsOf } from '../config/counters';
import { CLASS_ICON } from '../ui/CounterUI';
import * as THREE from 'three';
import type { KingdomController } from './KingdomController';
import type { Game } from '../core/Game';
import type { Soldier } from '../units/Soldier';
import type { Unit } from '../units/Unit';
import type { RecruitKind } from './Recruit';
import { el, icon } from '../ui/KingdomUI';

/** Classe militar de uma unidade (cavaleiros pela montaria, infantaria pelo tipo). */
export function classOf(u: Unit): RecruitKind {
  return ((u as unknown as { mkind?: RecruitKind }).mkind ?? u.kind) as RecruitKind;
}

/** ordem de exibição das classes na barra */
const CLASS_ORDER: RecruitKind[] = ['spearman', 'swordsman', 'archer', 'lightCav', 'heavyCav', 'horseArcher'];
const SQUADS = 3;
const MAX_RINGS = 240;
const LONG_PRESS = 450;
const DOUBLE_TAP = 320;

/**
 * Seleção militar pensada para toque em paisagem:
 * - botão de seleção circular: com ele ativo, pressionar o terreno e arrastar abre um círculo; ao soltar,
 *   todas as tropas do reino dentro dele ficam selecionadas e o modo termina sozinho (dois dedos cancelam);
 * - anéis verdes discretos sob os selecionados;
 * - barra inferior com retratos das classes (toque = só a classe; "Todos" = grupo inteiro de novo);
 * - três esquadrões: toque seleciona, toque duplo centraliza a câmera, toque longo salva/modifica.
 * Trabalhadores, animais e edifícios nunca entram na seleção.
 */
export class ArmySelect {
  /** modo de seleção circular ligado (o próximo arrasto de um dedo desenha o círculo) */
  active = false;
  /** grupo completo da última seleção (para "Todos") */
  private all: Soldier[] = [];
  /** filtro de classe atual (null = todos) */
  private only: RecruitKind | null = null;
  readonly squads: Soldier[][] = Array.from({ length: SQUADS }, () => []);

  private circle: { c: THREE.Vector3; r: number; sx: number; sy: number; moved: boolean } | null = null;
  private preview: Soldier[] = [];
  private fill: THREE.Mesh;
  private edge: THREE.Mesh;
  private rings: THREE.InstancedMesh;
  private mark: THREE.Mesh;
  private markT = 0;
  private focusGoal: THREE.Vector3 | null = null;
  private lastFrame = performance.now();
  private barSig = '';
  private stormBtn: HTMLButtonElement | null = null;
  private refreshT = 0;

  // interface
  private col = el('div', 'acol');
  private selBtn: HTMLButtonElement;
  private sqBtns: HTMLButtonElement[] = [];
  private bar = el('div', 'abar');
  private pop = el('div', 'apop');

  constructor(
    private k: KingdomController,
    private g: Game,
  ) {
    // círculo de seleção: disco translúcido + borda, ambos acompanhando o relevo
    const SEG = 48, RINGS = 6;
    const fillGeo = new THREE.BufferGeometry();
    fillGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((1 + SEG * RINGS) * 3), 3));
    const idx: number[] = [];
    for (let s = 0; s < SEG; s++) idx.push(0, 1 + ((s + 1) % SEG), 1 + s);
    for (let r = 1; r < RINGS; r++)
      for (let s = 0; s < SEG; s++) {
        const a = 1 + (r - 1) * SEG + s, b = 1 + (r - 1) * SEG + ((s + 1) % SEG);
        const c = 1 + r * SEG + s, d = 1 + r * SEG + ((s + 1) % SEG);
        idx.push(a, b, c, b, d, c);
      }
    fillGeo.setIndex(idx);
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 2 * 3), 3));
    const eidx: number[] = [];
    for (let s = 0; s < SEG; s++) {
      const a = s * 2, b = ((s + 1) % SEG) * 2;
      eidx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    edgeGeo.setIndex(eidx);
    const mat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
    this.fill = new THREE.Mesh(fillGeo, mat(0xcfe8b8, 0.2));
    this.edge = new THREE.Mesh(edgeGeo, mat(0xf2e2a0, 0.85));
    for (const m of [this.fill, this.edge]) {
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 9;
      g.scene.add(m);
    }
    // anéis verdes sob os soldados selecionados
    const rg = new THREE.RingGeometry(0.5, 0.62, 28).rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0x74d86a, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false }), MAX_RINGS);
    this.rings.count = 0;
    this.rings.frustumCulled = false;
    this.rings.renderOrder = 7;
    g.scene.add(this.rings);
    // marca do destino da ordem de movimento (anel que se fecha e some)
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9ee88a, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    this.mark.renderOrder = 7;
    this.mark.visible = false;
    g.scene.add(this.mark);

    // coluna à esquerda: seleção circular + três esquadrões
    this.selBtn = el('button', 'abtn asel', icon('lasso')) as HTMLButtonElement;
    this.selBtn.title = 'Seleção militar';
    this.selBtn.onclick = (e) => {
      e.stopPropagation();
      this.setActive(!this.active);
    };
    this.col.appendChild(this.selBtn);
    // todo o exército em terra de uma vez (depois filtra por classe na barra ou salva em esquadrão)
    const allBtn = el('button', 'abtn aarmy', icon('formation')) as HTMLButtonElement;
    allBtn.title = 'Todo o exército';
    allBtn.onclick = (e) => {
      e.stopPropagation();
      this.selectArmy();
    };
    this.col.appendChild(allBtn);
    for (let i = 0; i < SQUADS; i++) {
      const b = el('button', 'abtn asq') as HTMLButtonElement;
      this.bindSquad(b, i);
      this.sqBtns.push(b);
      this.col.appendChild(b);
    }
    this.col.hidden = true;
    this.bar.hidden = true;
    this.pop.hidden = true;
    document.body.append(this.col, this.bar, this.pop);
    // toque fora do menu do esquadrão fecha o menu
    addEventListener('pointerdown', (e) => {
      if (!this.pop.hidden && !this.pop.contains(e.target as Node) && !this.col.contains(e.target as Node)) this.pop.hidden = true;
    }, true);
  }

  // ------------------------------------------------------------------ modo circular
  setActive(on: boolean) {
    if (on && this.k.mode) return;
    this.active = on;
    this.selBtn.classList.toggle('on', on);
    this.pop.hidden = true;
    if (!on) this.cancel();
    else this.k.toasts.say('Arraste no terreno para abrir o círculo', 'formation');
  }

  /** início do gesto (um dedo, modo ativo) */
  start(ndc: THREE.Vector2, sx: number, sy: number) {
    const p = this.g.groundPick(ndc);
    if (!p) return;
    this.circle = { c: p, r: 0, sx, sy, moved: false };
    this.preview = [];
  }
  move(ndc: THREE.Vector2, sx: number, sy: number) {
    const c = this.circle;
    if (!c) return;
    if (!c.moved && Math.hypot(sx - c.sx, sy - c.sy) < 10) return;
    c.moved = true;
    const p = this.g.groundPick(ndc) ?? this.g.rts.groundPoint(ndc);
    if (!p) return;
    c.r = Math.min(120, Math.hypot(p.x - c.c.x, p.z - c.c.z));
    this.drawCircle();
    this.preview = this.inside(c.c, c.r);
  }
  /** fim do gesto: seleciona e encerra o modo. Retorna false se foi só um toque (o toque segue normal). */
  end(): boolean {
    const c = this.circle;
    if (!c || !c.moved || c.r < 1) {
      this.cancel();
      this.setActive(false);
      return false;
    }
    const list = this.inside(c.c, c.r);
    this.cancel();
    this.setActive(false);
    if (list.length) this.select(list);
    else this.k.toasts.say('Nenhuma tropa no círculo', 'soldier');
    return true;
  }
  /** cancela o círculo em andamento (dois dedos, perda do ponteiro); o modo continua ligado */
  cancel() {
    this.circle = null;
    this.preview = [];
    this.fill.visible = this.edge.visible = false;
  }

  private inside(c: THREE.Vector3, r: number) {
    return this.k.recruit.army().filter((u) => Math.hypot(u.pos.x - c.x, u.pos.z - c.z) <= r + 0.6);
  }

  private drawCircle() {
    const c = this.circle!;
    const W = this.g.world;
    const SEG = 48, RINGS = 6;
    const lift = 0.15;
    const fp = this.fill.geometry.attributes.position as THREE.BufferAttribute;
    fp.setXYZ(0, c.c.x, W.heightAt(c.c.x, c.c.z) + lift, c.c.z);
    for (let r = 1; r <= RINGS; r++)
      for (let s = 0; s < SEG; s++) {
        const a = (s / SEG) * Math.PI * 2, rr = (c.r * r) / RINGS;
        const x = c.c.x + Math.cos(a) * rr, z = c.c.z + Math.sin(a) * rr;
        fp.setXYZ(1 + (r - 1) * SEG + s, x, W.heightAt(x, z) + lift, z);
      }
    fp.needsUpdate = true;
    const ep = this.edge.geometry.attributes.position as THREE.BufferAttribute;
    const w = Math.max(0.25, c.r * 0.035);
    for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let k = 0; k < 2; k++) {
        const rr = Math.max(0, c.r - k * w);
        const x = c.c.x + ca * rr, z = c.c.z + sa * rr;
        ep.setXYZ(s * 2 + k, x, W.heightAt(x, z) + lift + 0.02, z);
      }
    }
    ep.needsUpdate = true;
    this.fill.visible = this.edge.visible = true;
  }

  // ------------------------------------------------------------------ seleção
  /** Seleciona um grupo de tropas (substitui a seleção atual) e mostra a barra de classes. */
  select(list: Soldier[], keepAll = false) {
    const k = this.k;
    k.clearSel();
    if (!keepAll) {
      this.all = [...list];
      this.only = null;
    }
    k.sel = { kind: 'army', list } as never;
    this.barSig = '';
    this.renderBar();
  }
  /** seleção atual de tropas (grupo ou soldado individual) */
  current(): Soldier[] {
    const s = this.k.sel;
    if (s?.kind === 'army') return s.list.filter((u) => !u.dead);
    if (s?.kind === 'unit' && s.u.kind !== 'worker' && s.u.faction === 'kingdom') return [s.u as Soldier];
    return [];
  }
  hideBar() {
    this.bar.hidden = true;
    this.barSig = '';
  }

  private renderBar() {
    const s = this.k.sel;
    if (s?.kind !== 'army') return this.hideBar();
    this.all = this.all.filter((u) => !u.dead);
    const counts = new Map<RecruitKind, number>();
    for (const u of this.all) counts.set(classOf(u), (counts.get(classOf(u)) ?? 0) + 1);
    const storm = this.g.storm;
    const trained = storm ? storm.trained(s.list).length : 0;
    const sig = `${this.only}|${s.list.length}|${[...counts].join(',')}|${trained}`;
    if (sig === this.barSig) return;
    this.barSig = sig;
    this.bar.innerHTML = '';
    const R = this.k.recruit;
    const all = el('button', `aport aall${this.only ? '' : ' on'}`, `${icon('formation')}<b>${this.all.length}</b>`) as HTMLButtonElement;
    all.title = 'Todos';
    all.onclick = () => {
      this.only = null;
      this.select(this.all.filter((u) => !u.dead), true);
    };
    this.bar.appendChild(all);
    for (const c of CLASS_ORDER) {
      const n = counts.get(c);
      if (!n) continue;
      const b = el('button', `aport${this.only === c ? ' on' : ''}`, `<img src="${R.unitThumb(c, true)}" alt=""><b>${n}</b>`) as HTMLButtonElement;
      const one = this.all.find((u) => classOf(u) === c)!;
      const vc = CLASSES[clsOf(one)];
      b.title = `${R.labelOf(one)} — forte contra: ${vc.strong.map((x) => CLASSES[x].name).join(', ')}; fraco contra: ${vc.weak.map((x) => CLASSES[x].name).join(', ')}`;
      // indicador de vantagens no retrato (mesmo da barra de recrutamento): ícones do que vence e do que teme
      b.insertAdjacentHTML('beforeend', `<s class="avs">${vc.strong.slice(0, 2).map((x) => icon(CLASS_ICON[x])).join('')}</s>`);
      b.onclick = () => {
        this.only = c;
        this.select(this.all.filter((u) => !u.dead && classOf(u) === c), true);
      };
      this.bar.appendChild(b);
    }
    this.bar.appendChild(el('i', 'asep'));
    const ord = (ic: 'defend' | 'retreat', fn: () => void, title: string) => {
      const b = el('button', 'aord', icon(ic)) as HTMLButtonElement;
      b.title = title;
      b.onclick = fn;
      this.bar.appendChild(b);
    };
    ord('defend', () => R.orderDefend(this.current()), 'Defender');
    ord('retreat', () => R.orderRetreat(this.current()), 'Recuar');
    // Lâmina da Tempestade (espadachins treinados): botão do raio com indicador de duração/recarga
    this.stormBtn = null;
    if (storm && trained) {
      const b = el('button', 'aord astorm', `${icon('bolt')}<i class="sg"></i><b>${trained}</b>`) as HTMLButtonElement;
      b.title = 'Lâmina da Tempestade';
      b.onclick = () => storm.activate(this.current());
      this.bar.appendChild(b);
      this.stormBtn = b;
    }
    const x = el('button', 'aord', icon('close')) as HTMLButtonElement;
    x.title = 'Desmarcar';
    x.onclick = () => this.k.clearSel();
    this.bar.appendChild(x);
    this.bar.hidden = false;
  }

  // ------------------------------------------------------------------ esquadrões
  private bindSquad(b: HTMLButtonElement, i: number) {
    let timer = 0, long = false, lastTap = 0, downAt = 0;
    b.onpointerdown = (e) => {
      e.stopPropagation();
      long = false;
      downAt = performance.now();
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        long = true;
        this.openPop(i);
      }, LONG_PRESS);
    };
    const stop = () => {
      clearTimeout(timer);
      downAt = 0;
    };
    b.onpointerleave = stop;
    b.onpointercancel = stop;
    b.onpointerup = (e) => {
      e.stopPropagation();
      clearTimeout(timer);
      const now = performance.now();
      // toque longo medido também na soltura (o temporizador pode atrasar em aparelhos lentos)
      if (!long && downAt && now - downAt >= LONG_PRESS) {
        long = true;
        this.openPop(i);
      }
      downAt = 0;
      if (long) return;
      if (now - lastTap < DOUBLE_TAP) {
        lastTap = 0;
        this.focusSquad(i);
      } else {
        lastTap = now;
        this.selectSquad(i);
      }
    };
    b.oncontextmenu = (e) => e.preventDefault();
  }
  private alive(i: number) {
    return (this.squads[i] = this.squads[i].filter((u) => !u.dead));
  }
  /** todas as tropas do reino em terra (fora navios, heróis e figurantes de missão) */
  selectArmy() {
    const list = this.g.units.units.filter(
      (u) => !u.dead && u.faction === 'kingdom' && u.kind !== 'worker' && !u.carrier && !u.transfer && !(u as unknown as { isChampion?: boolean }).isChampion && !(u as unknown as { quest?: boolean }).quest,
    ) as Soldier[];
    if (!list.length) return this.g.kc.toasts.say('Nenhuma tropa em terra', 'soldier');
    this.only = null;
    this.select(list);
    this.setActive(false);
  }
  selectSquad(i: number) {
    this.pop.hidden = true;
    const s = this.alive(i);
    if (!s.length) return this.k.toasts.say(`Esquadrão ${i + 1} vazio · segure para salvar`, 'formation');
    this.select(s);
  }
  focusSquad(i: number) {
    const s = this.alive(i);
    if (!s.length) return;
    if (this.k.sel?.kind !== 'army') this.select(s);
    const c = s.reduce((a, u) => a.add(u.pos), new THREE.Vector3()).multiplyScalar(1 / s.length);
    this.focusGoal = c;
  }
  saveSquad(i: number, add: boolean) {
    const cur = this.current();
    this.squads[i] = add ? [...new Set([...this.alive(i), ...cur])] : [...cur];
    this.k.toasts.say(`Esquadrão ${i + 1}: ${this.squads[i].length} tropas`, 'formation');
    this.refreshSquads();
  }

  private openPop(i: number) {
    const s = this.alive(i);
    const cur = this.current();
    const R = this.k.recruit;
    const counts = new Map<RecruitKind, number>();
    for (const u of s) counts.set(classOf(u), (counts.get(classOf(u)) ?? 0) + 1);
    this.pop.innerHTML = `<div class="aph"><b>${i + 1}</b>${icon('formation')}<span>${s.length}</span></div>` +
      `<div class="apc">${s.length ? CLASS_ORDER.filter((c) => counts.get(c)).map((c) => `<span><img src="${R.unitThumb(c, true)}" alt=""><b>${counts.get(c)}</b></span>`).join('') : '<em>vazio</em>'}</div>`;
    const acts = el('div', 'apa');
    const act = (ic: 'save' | 'plus' | 'close', label: string, fn: () => void, dis: boolean) => {
      const b = el('button', 'apb', `${icon(ic)}<small>${label}</small>`) as HTMLButtonElement;
      b.disabled = dis;
      b.onclick = (e) => {
        e.stopPropagation();
        fn();
        this.pop.hidden = true;
      };
      acts.appendChild(b);
    };
    act('save', cur.length ? `Salvar ${cur.length}` : 'Salvar', () => this.saveSquad(i, false), !cur.length);
    act('plus', 'Somar', () => this.saveSquad(i, true), !cur.length || !s.length);
    act('close', 'Limpar', () => {
      this.squads[i] = [];
      this.refreshSquads();
    }, !s.length);
    this.pop.appendChild(acts);
    if (!cur.length) this.pop.appendChild(el('div', 'aphint', `${icon('lasso')}selecione tropas para salvar`));
    const r = this.sqBtns[i].getBoundingClientRect();
    this.pop.style.left = `${r.right + 8}px`;
    this.pop.style.top = `${Math.max(6, Math.min(innerHeight - 150, r.top - 30))}px`;
    this.pop.hidden = false;
  }

  private refreshSquads() {
    const R = this.k.recruit;
    this.sqBtns.forEach((b, i) => {
      const s = this.alive(i);
      const counts = new Map<RecruitKind, number>();
      for (const u of s) counts.set(classOf(u), (counts.get(classOf(u)) ?? 0) + 1);
      const top = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
      const sig = `${i}|${s.length}|${top}`;
      if (b.dataset.sig === sig) return;
      b.dataset.sig = sig;
      b.classList.toggle('empty', !s.length);
      b.innerHTML = s.length ? `<img src="${R.unitThumb(top!, true)}" alt=""><b>${s.length}</b><i>${i + 1}</i>` : `<i>${i + 1}</i>`;
    });
  }

  /** marca o destino de uma ordem de movimento */
  marker(p: THREE.Vector3) {
    this.mark.position.set(p.x, this.g.world.heightAt(p.x, p.z) + 0.12, p.z);
    this.markT = 0.9;
    this.mark.visible = true;
  }

  // ------------------------------------------------------------------ por quadro
  frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.markT > 0) {
      this.markT -= dt;
      const f = Math.max(0, this.markT / 0.9);
      this.mark.scale.setScalar(0.6 + f * 1.6);
      (this.mark.material as THREE.MeshBasicMaterial).opacity = 0.8 * f;
      if (this.markT <= 0) this.mark.visible = false;
    }
    if (this.stormBtn && !this.bar.hidden && this.g.storm) {
      const gg = this.g.storm.gauge(this.current());
      this.stormBtn.style.setProperty('--g', `${Math.round(gg.k * 100)}%`);
      this.stormBtn.dataset.state = gg.state;
    }
    const k = this.k;
    const hasArmy = k.recruit.army().length > 0 || this.squads.some((s) => s.length);
    this.col.hidden = !hasArmy || !!k.mode;
    if (k.mode && this.active) this.setActive(false);
    // anéis verdes: seleção atual (ou prévia do círculo durante o gesto)
    const list = this.circle?.moved ? this.preview : k.sel?.kind === 'army' ? k.sel.list : [];
    let n = 0;
    const m = new THREE.Matrix4();
    for (const u of list) {
      if (u.dead || n >= MAX_RINGS) continue;
      const big = classOf(u) === 'lightCav' || classOf(u) === 'heavyCav' || classOf(u) === 'horseArcher';
      const sc = big ? 1.9 : 1.05;
      m.makeScale(sc, 1, sc).setPosition(u.pos.x, u.pos.y + 0.08, u.pos.z);
      this.rings.setMatrixAt(n++, m);
    }
    this.rings.count = n;
    this.rings.instanceMatrix.needsUpdate = true;
    (this.rings.material as THREE.MeshBasicMaterial).opacity = this.circle?.moved ? 0.4 : 0.6;
    // a seleção perde quem morreu; a barra acompanha
    this.refreshT -= dt;
    if (this.refreshT <= 0) {
      this.refreshT = 0.4;
      if (k.sel?.kind === 'army') {
        const alive = k.sel.list.filter((u) => !u.dead);
        if (!alive.length) k.clearSel();
        else if (alive.length !== k.sel.list.length) k.sel = { kind: 'army', list: alive } as never;
        this.renderBar();
      } else if (!this.bar.hidden) this.hideBar();
      if (!this.col.hidden) this.refreshSquads();
    }
    // centralizar a câmera (toque duplo no esquadrão), interrompido se o jogador arrastar
    if (this.focusGoal) {
      const t = this.g.rts.target;
      if (this.g.input.dragging) this.focusGoal = null;
      else {
        const a = 1 - Math.exp(-6 * dt);
        t.x += (this.focusGoal.x - t.x) * a;
        t.z += (this.focusGoal.z - t.z) * a;
        if (Math.hypot(this.focusGoal.x - t.x, this.focusGoal.z - t.z) < 0.3) this.focusGoal = null;
      }
    }
  }
}
