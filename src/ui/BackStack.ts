/**
 * Pilha de painéis abertos que o botão Voltar do Android (e a tecla Esc) fecha, um por vez:
 * cada painel aberto empilha uma entrada no histórico do navegador; "voltar" fecha o do topo.
 */
const stack: (() => void)[] = [];
let skip = 0;

/** registra um painel aberto; `close` é chamado pelo Voltar/Esc */
export function pushBack(close: () => void) {
  stack.push(close);
  try {
    history.pushState({ ov: stack.length }, '');
  } catch {
    /* sem histórico (arquivo local): o X e o Esc continuam valendo */
  }
}
/** o painel foi fechado pela própria interface (X): tira-o da pilha e desfaz a entrada do histórico */
export function dropBack(close: () => void) {
  const i = stack.lastIndexOf(close);
  if (i < 0) return;
  stack.splice(i, 1);
  skip++;
  try {
    history.back();
  } catch {
    skip--;
  }
}
/** fecha o painel do topo (Esc); verdadeiro se havia algum */
export function closeTop() {
  const c = stack.pop();
  if (!c) return false;
  skip++;
  try {
    history.back();
  } catch {
    skip--;
  }
  c();
  return true;
}
export const backDepth = () => stack.length;

window.addEventListener('popstate', () => {
  if (skip > 0) {
    skip--;
    return;
  }
  const c = stack.pop();
  if (c) {
    // o fechamento chama dropBack: a entrada já saiu da pilha, então não mexe de novo no histórico
    c();
  }
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) {
    e.stopImmediatePropagation();
    e.preventDefault();
    closeTop();
  }
}, true);
