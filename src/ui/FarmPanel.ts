import { CROPS, CROP_IDS, CropId } from '../farm/CropTypes';
import type { Field } from '../farm/Field';
import { STAGE_LABEL } from '../farm/Field';

/**
 * Painel "Campo e rebanho" (recolhível): criar lavouras com pré-visualização, área de pastoreio,
 * velocidade de simulação para testes e ficha do campo selecionado.
 */
export class FarmPanel {
  readonly el: HTMLDivElement;
  private body: HTMLDivElement;
  private status: HTMLDivElement;
  private info: HTMLDivElement;
  private confirmRow: HTMLDivElement;
  private speedBtns: HTMLButtonElement[] = [];
  mode: { kind: 'crop'; crop: CropId } | { kind: 'pasture' } | null = null;
  onConfirm?: () => void;
  onCancel?: () => void;
  onDemo?: () => void;
  onSpeed?: (s: number) => void;
  onMode?: () => void;

  constructor() {
    const el = (this.el = document.createElement('div'));
    el.className = 'navpanel farmpanel';
    const head = document.createElement('button');
    head.className = 'navtoggle';
    head.textContent = '🌾 Campo e rebanho';
    this.body = document.createElement('div');
    this.body.className = 'navbody';
    this.body.hidden = true;
    head.onclick = () => {
      this.body.hidden = !this.body.hidden;
      el.classList.toggle('open', !this.body.hidden);
    };
    el.append(head, this.body);
    const row = (...b: HTMLElement[]) => {
      const r = document.createElement('div');
      r.className = 'navrow';
      r.append(...b);
      this.body.appendChild(r);
      return r;
    };
    const btn = (label: string, fn: () => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      return b;
    };
    const cropBtns = CROP_IDS.map((c) => btn(CROPS[c].name, () => this.setMode({ kind: 'crop', crop: c })));
    row(...cropBtns);
    row(btn('🐑 Área de pastoreio', () => this.setMode({ kind: 'pasture' })));
    this.confirmRow = row(btn('✔ Confirmar', () => this.onConfirm?.()), btn('✖ Cancelar', () => this.setMode(null)));
    this.confirmRow.hidden = true;
    const sp = [1, 4, 16].map((v) => btn(`${v}×`, () => this.setSpeed(v)));
    this.speedBtns = sp;
    row(document.createTextNode('Velocidade:') as unknown as HTMLElement, ...sp);
    row(btn('▶ Demonstração (lavouras + rebanho)', () => this.onDemo?.()));
    this.status = document.createElement('div');
    this.status.className = 'navstatus';
    this.info = document.createElement('div');
    this.info.className = 'navship';
    this.body.append(this.status, this.info);
    document.body.appendChild(el);
    this.setStatus('Escolha uma cultura e toque no terreno para posicionar o campo.');
  }

  setMode(m: FarmPanel['mode']) {
    this.mode = m;
    this.confirmRow.hidden = !m;
    if (!m) {
      this.onCancel?.();
      this.setStatus('Escolha uma cultura e toque no terreno para posicionar o campo.');
    } else if (m.kind === 'crop') this.setStatus(`${CROPS[m.crop].name}: toque no terreno para ver a área do campo.`);
    else this.setStatus('Pastoreio: toque numa área aberta de pasto para o rebanho.');
    this.onMode?.();
  }

  setSpeed(v: number) {
    this.speedBtns.forEach((b, i) => b.classList.toggle('active', [1, 4, 16][i] === v));
    this.onSpeed?.(v);
  }

  setStatus(html: string) {
    this.status.innerHTML = html;
  }

  showField(f: Field | null, extra = '') {
    if (!f) {
      this.info.innerHTML = extra;
      return;
    }
    const planted = f.plants.filter((p) => p.plantedAt >= 0).length;
    this.info.innerHTML = `<b>Campo de ${f.crop.name.toLowerCase()}</b> · ${STAGE_LABEL[f.stage]}<br>${f.plants.length} plantas em ${f.rows.length} fileiras · ${f.area} m²<br>plantadas ${planted} · trabalhadores ${f.workers.size} · colhido ${f.harvestedFood}${extra ? '<br>' + extra : ''}`;
  }
}
