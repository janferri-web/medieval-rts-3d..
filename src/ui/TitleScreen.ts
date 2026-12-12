import type { Game } from '../core/Game';
import { el, icon } from './KingdomUI';
import { pushBack, dropBack } from './BackStack';

/**
 * Tela inicial: Nova partida → escolha do papel (Rei ou Guerreiro) → no Guerreiro, a seleção do
 * personagem (Arven em 3D, com a câmera girando em volta dele). "Continuar" carrega o jogo salvo
 * (papel, posição e progresso). A simulação fica parada atrás da tela.
 */
export class TitleScreen {
  private root = el('div', 'title');
  private sel: HTMLElement | null = null;
  private scale = 1;

  constructor(private g: Game) {
    this.scale = g.timeScale;
    g.timeScale = 0;
    document.body.classList.add('titled');
    document.body.appendChild(this.root);
    for (const t of ['pointerdown', 'pointerup', 'click', 'wheel']) this.root.addEventListener(t, (e) => e.stopPropagation());
    this.main();
  }

  private btn(label: string, fn: () => void, cls = '') {
    const b = el('button', 'tbtn ' + cls, label) as HTMLButtonElement;
    b.onclick = (e) => {
      e.stopPropagation();
      fn();
    };
    return b;
  }
  private main() {
    const has = this.g.saves.hasSave();
    this.root.className = 'title';
    this.root.innerHTML = `<div class="tbox"><div class="tcrest">${icon('crown')}</div><h1>Reino do Lago</h1><p class="tsub">Estratégia medieval em tempo real</p><div class="tcol"></div></div>`;
    const col = this.root.querySelector('.tcol')!;
    const cont = this.btn('Continuar', () => this.g.saves.load());
    cont.disabled = !has;
    col.append(this.btn('Nova partida', () => this.roles(), 'primary'), cont);
  }
  private roles() {
    this.root.innerHTML = `<div class="tbox wide"><h2>Nova partida</h2><p class="tsub">Escolha como jogar esta partida</p><div class="troles"></div><div class="tcol row"></div></div>`;
    const roles = this.root.querySelector('.troles')!;
    const card = (ic: Parameters<typeof icon>[0], title: string, text: string, fn: () => void) => {
      const c = el('button', 'trole', `<i>${icon(ic)}</i><b>${title}</b><span>${text}</span>`);
      c.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      roles.appendChild(c);
    };
    card('crown', 'JOGAR COMO REI', 'Construa seu reino do zero enquanto a Aldeia da Areia e o Reino do Falcão crescem, se armam e disputam o mapa — inclusive contra você.', () => this.rivalModes());
    card('gear', 'TESTES', 'Missões e campanhas pausadas, o jogo livre sem rivais e o modo Guerreiro, para testes.', () => this.kingModes());
    const back = () => this.main();
    this.root.querySelector('.tcol')!.append(this.btn('Voltar', back));
  }
  /** Reinos Rivais: escolha da dificuldade */
  private rivalModes() {
    this.root.innerHTML = `<div class="tbox wide"><h2>Reinos Rivais</h2><p class="tsub">Escolha a dificuldade dos reinos rivais</p><div class="troles"></div><div class="tcol row"></div></div>`;
    const roles = this.root.querySelector('.troles')!;
    const card = (ic: Parameters<typeof icon>[0], title: string, text: string, d: 'facil' | 'normal' | 'dificil') => {
      const c = el('button', 'trole', `<i>${icon(ic)}</i><b>${title}</b><span>${text}</span>`);
      c.onclick = (e) => {
        e.stopPropagation();
        this.close();
        this.g.campaign.startFreeFog();
        void this.g.startRivals(d);
      };
      roles.appendChild(c);
    };
    card('shield', 'FÁCIL', 'Trégua de 20 minutos, rivais mais lentos e levas pequenas.', 'facil');
    card('sword', 'NORMAL', 'Trégua de 15 minutos; os rivais crescem no seu ritmo e atacam com força crescente.', 'normal');
    card('fort', 'DIFÍCIL', 'Trégua de 10 minutos, economia rival acelerada e exércitos grandes.', 'dificil');
    this.root.querySelector('.tcol')!.append(this.btn('Voltar', () => this.roles()));
  }
  /** Testes (missões pausadas): jogo livre sem rivais, campanha, guerreiro e missões prontas */
  private kingModes() {
    this.root.innerHTML = `<div class="tbox wide"><h2>Testes</h2><p class="tsub">Missões pausadas — só para testes</p><div class="troles"></div><div class="tcol row"></div></div>`;
    const roles = this.root.querySelector('.troles')!;
    const card = (ic: Parameters<typeof icon>[0], title: string, text: string, fn: () => void, img?: string) => {
      const c = el('button', 'trole' + (img ? ' timg' : ''), `${img ? `<img src="${img}" alt="">` : ''}<i>${icon(ic)}</i><b>${title}</b><span>${text}</span>`);
      c.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      roles.appendChild(c);
    };
    card('crown', 'JOGO LIVRE', 'A aldeia, a economia e o exército sem rivais nem roteiro. O mapa se revela conforme suas unidades avançam.', () => {
      this.close();
      this.g.campaign.startFreeFog();
    });
    card('scroll', 'CAMPANHA: A COROA DA SERRA', 'Funde a aldeia, receba a carta de Branor e cruze o lago para devolver a coroa aos Vardanos. O mapa se revela conforme suas unidades avançam.', () => {
      this.close();
      this.g.campaign.startNew();
    }, 'campaign/rp_m01_a_outra_margem.jpg');
    card('sword', 'JOGAR COMO GUERREIRO', 'Explore o reino em terceira pessoa, cumpra as missões do rei e conquiste armas e equipamentos.', () => this.pickHero());
    card('gear', 'TESTAR MISSÕES', 'Comece direto numa missão já preparada (salvamento à parte, o seu jogo não é tocado).', () => this.tests());
    this.root.querySelector('.tcol')!.append(this.btn('Voltar', () => this.roles()));
  }
  /** testes: cada missão começa pronta para ser jogada, com salvamento próprio */
  private tests() {
    this.root.innerHTML = `<div class="tbox wide"><h2>Testar missões</h2><p class="tsub">Cada teste começa do zero, com salvamento próprio</p><div class="troles"></div><div class="tcol row"></div></div>`;
    const roles = this.root.querySelector('.troles')!;
    const card = (ic: Parameters<typeof icon>[0], title: string, text: string, fn: () => void) => {
      const c = el('button', 'trole', `<i>${icon(ic)}</i><b>${title}</b><span>${text}</span>`);
      c.onclick = (e) => {
        e.stopPropagation();
        fn();
      };
      roles.appendChild(c);
    };
    // campanha com a aldeia pronta, direto na travessia do lago (salvamento separado)
    card('ship', 'A COROA DA SERRA: TRAVESSIA', 'Aldeia já desenvolvida, tropas e barcos prontos: falta só cruzar o lago até a Praia Norte.', () => {
      location.href = location.pathname + '?travessia';
    });
    // Reino do Falcão: frota de guerra e exército veterano embarcados, chegando pelo mar
    card('cannon', 'INVASÃO DA ILHA DO FALCÃO', 'A frota de guerra chega à ilha com o exército veterano a bordo (infantaria, arqueiros e cavalaria). A marinha do falcão resiste e a guarnição defende a ilha.', () => {
      try {
        for (const k of ['rts-medieval.save.v1.invasao', 'rts-medieval.save.v1.invasao.falcao']) localStorage.removeItem(k);
      } catch {
        /* sem armazenamento */
      }
      location.href = location.pathname + '?regiao=falcao&invasao';
    });
    this.root.querySelector('.tcol')!.append(this.btn('Voltar', () => this.kingModes()));
  }
  /** seleção do personagem: o jogo aparece atrás, com Arven no Porto */
  private pickHero() {
    const g = this.g;
    this.root.remove();
    g.adventure.beginWarrior(undefined, true);
    g.timeScale = this.scale;
    const s = el('div', 'tsel');
    s.innerHTML = `<div class="tcard"><small>Guerreiro do rei</small><h2>ARVEN</h2><p>Soldado da guarda do Porto. Parte com o que a milícia lhe deu e ganha o resto servindo ao reino.</p><ul><li>${icon('sword')}<span>Espada simples</span></li><li>${icon('gBow')}<span>Arco simples</span></li><li>${icon('gShield')}<span>Escudo de madeira</span></li></ul></div>`;
    const go = this.btn('Jogar com Arven', () => {
      dropBack(back);
      s.remove();
      this.sel = null;
      document.body.classList.remove('titled');
      g.adventure.play();
    }, 'primary');
    s.querySelector('.tcard')!.appendChild(go);
    // Voltar (Android) na seleção: recomeça da tela inicial
    const back = () => location.reload();
    pushBack(back);
    for (const t of ['pointerdown', 'pointerup', 'click']) s.querySelector('.tcard')!.addEventListener(t, (e) => e.stopPropagation());
    document.body.appendChild(s);
    this.sel = s;
  }
  private close() {
    this.root.remove();
    this.sel?.remove();
    document.body.classList.remove('titled');
    this.g.timeScale = this.scale;
  }
}
