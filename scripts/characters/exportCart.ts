/**
 * Carroça de duas rodas do conjunto "cavalo de tração + carroça" (Blender): exporta só a carroça
 * (caixa e banco, rodas com pivôs, varais/tirantes e os encaixes `SOCKET_*`) para o jogo. O cavalo,
 * a cabeçada e a coleira saem (o cavalo vai pelo `prepDraftHorse.ts` + `importHorse.ts`).
 * Texturas em WebP; o referencial do conjunto é mantido (o jogo põe o cavalo no lugar de origem).
 *
 *   npx tsx scripts/characters/exportCart.ts <conjunto.glb> [saida.glb]
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';

async function main() {
  const [inp, out = 'public/carts/carroca_tracao.glb'] = process.argv.slice(2);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(inp);
  const drop = ['CAVALO_TRACAO_ROOT', 'ARREIO_ROOT'];
  for (const n of doc.getRoot().listNodes()) if (drop.includes(n.getName())) n.dispose();
  await doc.transform(prune({ keepLeaves: true }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88 }));
  const names = doc.getRoot().listNodes().map((n) => n.getName());
  console.log('nós:', names.join(', '));
  await io.write(out, doc);
}
main();
