// Exporta a Floresta dos Antigos SEM o kit visual (colisores aproximados das construções), direto
// do código da simulação em Node. Serve aos testes de paridade JS × GDScript.
// Uso: node tools/exportar-regiao-node.mjs [pasta]   (padrão: data/floresta-node)
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { criarFloresta, aguaEm } from '../../coroas/src/lamina/jornada/regioes/floresta.js';
import { serializarRegiao } from '../../coroas/src/lamina/jornada/exportar.js';

const out = resolve(process.argv[2] ?? new URL('../data/floresta-node', import.meta.url).pathname);
mkdirSync(out, { recursive: true });
const R = criarFloresta();
const { json, altura, bloqueio } = serializarRegiao(R);
// água: nível da superfície por metro (NaN = seco), mesma grade do relevo
const T = R.terreno;
const agua = new Float32Array(T.nx * T.nz).fill(NaN);
for (let j = 0; j < T.nz; j++) for (let i = 0; i < T.nx; i++) {
  const w = aguaEm(T.x0 + i, T.z0 + j);
  if (w) agua[j * T.nx + i] = w.y;
}
json.terreno.agua = 'agua.f32';
writeFileSync(resolve(out, 'regiao.json'), JSON.stringify(json));
writeFileSync(resolve(out, 'altura.f32'), Buffer.from(altura.buffer, altura.byteOffset, altura.byteLength));
writeFileSync(resolve(out, 'bloqueio.u8'), Buffer.from(bloqueio.buffer, bloqueio.byteOffset, bloqueio.byteLength));
writeFileSync(resolve(out, 'agua.f32'), Buffer.from(agua.buffer));
console.log(`regiao → ${out}: ${T.nx}×${T.nz} relevo, ${json.terreno.obstaculos.length} obstáculos, ${json.terreno.paredes.length} paredes, ${json.terreno.superficies.length} superfícies`);
