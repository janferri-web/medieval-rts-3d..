/**
 * Pilha de painéis abertos que o botão Voltar do Android (e a tecla Esc) fecha, um por vez:
 * cada painel aberto empilha uma entrada no histórico do navegador; "voltar" fecha o do topo.
 */
const stack: (() => void)[] = [];
let skip = 0;
/** entradas que este módulo pôs no histórico e ainda estão lá: nunca voltar além delas (sairia do jogo) */
let depth = 0;
/**
 * recuos pedidos e ainda não feitos: o recuo é adiado para o fim do toque, porque history.back() é
 * assíncrono e um pushState logo em seguida (fechar um diálogo e abrir o próximo) faria o navegador
 * voltar para a entrada errada — e o próximo "fechar" sairia da página. Um painel aberto no mesmo
 * toque reaproveita a entrada do que fechou.
 */
let pending = 0;
let timer = 0;
function back() {
  if (depth - pending <= 0) return;
  pending++;
  if (!timer) timer = window.setTimeout(flush, 0);
}
function flush() {
  timer = 0;
  if (pending <= 0) return;
  const n = pending;
  pending = 0;
  depth -= n;
  skip++;
  try {
    history.go(-n);
  } catch {
    skip--;
  }
}

/** registra um painel aberto; `close` é chamado pelo Voltar/Esc */
export function pushBack(close: () => void) {
  stack.push(close);
  if (pending > 0) {
    // reaproveita a entrada de um painel fechado neste mesmo toque
    pending--;
    return;
  }
  try {
    history.pushState({ ov: stack.length }, '');
    depth++;
  } catch {
    /* sem histórico (arquivo local): o X e o Esc continuam valendo */
  }
}
/** o painel foi fechado pela própria interface (X): tira-o da pilha e desfaz a entrada do histórico */
export function dropBack(close: () => void) {
  const i = stack.lastIndexOf(close);
  if (i < 0) return;
  stack.splice(i, 1);
  back();
}
/** fecha o painel do topo (Esc); verdadeiro se havia algum */
export function closeTop() {
  const c = stack.pop();
  if (!c) return false;
  back();
  c();
  return true;
}
export const backDepth = () => stack.length;

window.addEventListener('popstate', () => {
  if (skip > 0) {
    skip--;
    return;
  }
  if (depth > 0) depth--;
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
