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
/**
 * recuo em andamento: history.go() só termina no popstate (assíncrono). Um pushState feito antes disso
 * faria o recuo pendente cair na entrada errada, e o fechamento seguinte sairia da página (no Android,
 * fecharia o jogo) — as entradas novas esperam o recuo terminar (`queued`).
 */
let inflight = false;
let inflightT = 0;
let queued = 0;
function back() {
  // um painel aberto durante o recuo ainda nem pôs a entrada: basta não pô-la
  if (queued > 0) {
    queued--;
    return;
  }
  if (depth - pending <= 0) return;
  pending++;
  if (!timer) timer = window.setTimeout(flush, 0);
}
function flush() {
  timer = 0;
  if (pending <= 0 || inflight) return;
  const n = pending;
  pending = 0;
  depth -= n;
  skip++;
  inflight = true;
  // sem popstate (navegador que não o entrega): libera depois de um instante
  clearTimeout(inflightT);
  inflightT = window.setTimeout(settle, 600);
  try {
    history.go(-n);
  } catch {
    skip--;
    settle();
  }
}
/** o recuo terminou: põe as entradas que esperavam e faz o próximo recuo pedido */
function settle() {
  clearTimeout(inflightT);
  if (!inflight) return;
  inflight = false;
  while (queued > 0) {
    queued--;
    push();
  }
  if (pending > 0) flush();
}
function push() {
  try {
    history.pushState({ ov: stack.length }, '');
    depth++;
  } catch {
    /* sem histórico (arquivo local): o X e o Esc continuam valendo */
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
  if (inflight) {
    queued++;
    return;
  }
  push();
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
    if (skip === 0) settle();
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
