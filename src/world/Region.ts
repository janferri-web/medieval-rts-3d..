/**
 * Regiões do jogo: cada uma é um mapa próprio, gerado e carregado sozinho (memória do Android).
 * - `home`: o reino (aldeia, lago, floresta, Andes, Chapada, Areias, Mar do Falcão).
 * - `falcao`: o Reino do Falcão, do outro lado do mar (capítulo "Do Outro Lado do Mar").
 *
 * A região é decidida uma única vez, antes de qualquer módulo do mapa: `?regiao=falcao|casa` na URL
 * ou, sem ele, a marca gravada no aparelho na passagem de capítulo (uma por jogo salvo).
 */
export type RegionId = 'home' | 'falcao';

const KEY = 'rts-medieval.region';

/** sufixo do jogo salvo (o teste da travessia tem salvamento próprio; o modo de teste não usa região) */
function slot(q: URLSearchParams) {
  return q.has('travessia') ? '.travessia' : '';
}

function detect(): RegionId {
  try {
    const q = new URLSearchParams(location.search);
    const r = q.get('regiao');
    if (r === 'falcao') return 'falcao';
    if (r === 'casa' || q.has('teste')) return 'home';
    return localStorage.getItem(KEY + slot(q)) === 'falcao' ? 'falcao' : 'home';
  } catch {
    return 'home';
  }
}

export const REGION: RegionId = typeof location === 'undefined' ? 'home' : detect();
/** o jogo está no Reino do Falcão */
export const IN_FALCON = REGION === 'falcao';

/**
 * Troca de região: grava a marca do jogo salvo atual e recarrega a página na região pedida (o
 * mundo é gerado de novo; nada da região anterior fica na memória).
 */
export function travelTo(r: RegionId, delayMs = 0) {
  const q = new URLSearchParams(location.search);
  try {
    if (r === 'falcao') localStorage.setItem(KEY + slot(q), 'falcao');
    else localStorage.removeItem(KEY + slot(q));
  } catch {
    /* sem armazenamento: a URL basta nesta sessão */
  }
  q.delete('regiao');
  q.delete('papel');
  q.delete('campanha');
  if (r === 'falcao') q.set('regiao', 'falcao');
  const s = q.toString().replace(/=(&|$)/g, '$1');
  setTimeout(() => location.replace(location.pathname + (s ? '?' + s : '')), delayMs);
}
