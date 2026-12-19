// Gera os arquivos de DADOS do porte em GDScript (lamina-godot/sim/) a partir dos módulos JS do jogo
// do navegador (coroas/src/lamina/...), para que tabelas de golpes, inimigos, chefes, armas e
// equipamentos fiquem iguais nos dois lados. Só dados: a lógica é portada à mão.
// Uso: node lamina-godot/tools/trace-gerar-dados.mjs
// Todos os números saem como float (como no JS); onde a simulação precisa de inteiro, ela converte.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { TUNING, FOES, WAVES, NEVOA_WAVES, DUNAS_WAVES, GENERAL_WAVES, DIFFICULTY } from '../../coroas/src/lamina/sim.js';
import { NEVOA } from '../../coroas/src/lamina/nevoa/config.js';
import { DUNAS } from '../../coroas/src/lamina/dunas/config.js';
import { GENERAL } from '../../coroas/src/lamina/general/config.js';
import { ARMAS, ESPECIAIS, GOLPES_DUAS, RARIDADE, TIPOS } from '../../coroas/src/lamina/jornada/dados/armas.js';
import { ARMADURAS, TECNICAS, OUTROS } from '../../coroas/src/lamina/jornada/dados/equipamentos.js';
import { INIMIGOS, TITULOS } from '../../coroas/src/lamina/jornada/dados/inimigos.js';
import { BALANCO, FOLEGO } from '../../coroas/src/lamina/jornada/equipamento.js';

const SIM = resolve(new URL('../sim', import.meta.url).pathname);

function num(n) {
  if (!Number.isFinite(n)) return n > 0 ? 'INF' : n < 0 ? '-INF' : 'NAN';
  const s = String(n);
  return /[.eE]/.test(s) ? s : s + '.0';
}
/** valor JS → literal GDScript (dicionários com chaves "string", números float) */
function gd(v, ind = '') {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return num(v);
  if (typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'function') throw new Error('função nos dados');
  const i2 = ind + '\t';
  if (Array.isArray(v)) {
    const flat = v.every((x) => x === null || typeof x !== 'object');
    if (flat) return '[' + v.map((x) => gd(x)).join(', ') + ']';
    return '[\n' + v.map((x) => i2 + gd(x, i2)).join(',\n') + '\n' + ind + ']';
  }
  const ks = Object.keys(v).filter((k) => v[k] !== undefined);
  const flat = ks.every((k) => v[k] === null || typeof v[k] !== 'object' || (Array.isArray(v[k]) && v[k].every((x) => x === null || typeof x !== 'object')));
  if (flat && ks.length <= 24) return '{' + ks.map((k) => JSON.stringify(k) + ': ' + gd(v[k])).join(', ') + '}';
  return '{\n' + ks.map((k) => i2 + JSON.stringify(k) + ': ' + gd(v[k], i2)).join(',\n') + '\n' + ind + '}';
}
const head = (fonte) => `# GERADO por lamina-godot/tools/trace-gerar-dados.mjs a partir de ${fonte}. Não edite à mão:\n# mude o JS e rode o gerador de novo.\nextends RefCounted\n\n`;
const sv = (nome, v) => `static var ${nome} = ${gd(v)}\n\n`;
function escrever(rel, txt) {
  const f = resolve(SIM, rel);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, txt.replace(/\n+$/, '\n'));
  console.log('escreveu', rel);
}

const BASE = Object.fromEntries(['soldado', 'lanceiro', 'bruto', 'capitao'].map((k) => [k, FOES[k]]));
escrever('sim_dados.gd', head('coroas/src/lamina/sim.js') + sv('TUNING', TUNING) + sv('FOES_BASE', BASE) + sv('WAVES', WAVES) + sv('NEVOA_WAVES', NEVOA_WAVES) + sv('DUNAS_WAVES', DUNAS_WAVES) + sv('GENERAL_WAVES', GENERAL_WAVES) + sv('DIFFICULTY', DIFFICULTY));
escrever('nevoa_dados.gd', head('coroas/src/lamina/nevoa/config.js') + sv('NEVOA', NEVOA));
escrever('dunas_dados.gd', head('coroas/src/lamina/dunas/config.js') + sv('DUNAS', DUNAS));
escrever('general_dados.gd', head('coroas/src/lamina/general/config.js') + sv('GENERAL', GENERAL));
escrever('jornada/dados/armas.gd', head('coroas/src/lamina/jornada/dados/armas.js') + sv('RARIDADE', RARIDADE) + sv('TIPOS', TIPOS) + sv('ARMAS', ARMAS) + sv('ESPECIAIS', ESPECIAIS) + sv('GOLPES_DUAS', GOLPES_DUAS));
escrever('jornada/dados/equipamentos.gd', head('coroas/src/lamina/jornada/dados/equipamentos.js') + sv('ARMADURAS', ARMADURAS) + sv('TECNICAS', TECNICAS) + sv('OUTROS', OUTROS));
escrever('jornada/dados/inimigos.gd', head('coroas/src/lamina/jornada/dados/inimigos.js') + sv('INIMIGOS', INIMIGOS) + sv('TITULOS', TITULOS));
escrever('jornada/dados/balanco.gd', head('coroas/src/lamina/jornada/equipamento.js (BALANCO, FOLEGO)') + sv('BALANCO', BALANCO) + sv('FOLEGO', FOLEGO));
