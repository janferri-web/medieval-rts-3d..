#!/usr/bin/env node
// Exporta os personagens e as armas do Lâmina (navegador, three.js) para glTF binário que o Godot importa.
//
// Uso (com o servidor do Vite de coroas/ rodando):
//   cd coroas && npx vite --host 127.0.0.1 --port 5181 --strictPort
//   node lamina-godot/tools/exportar-personagens.cjs [--url http://127.0.0.1:5181] [--so heroi,bandido] [--sem-armas] [--ref pasta] [--todos]
//   --todos: exporta todos os clipes do Avatar (sem a lista do jogo; ver manterClipes)
//   --monstros [--so lobo,javali]: só os monstros procedurais (src/lamina/exportar/monstros.js) →
//     assets/personagens/monstros/<id>.glb, monstros/texturas/ e monstros/clipes.json
//
// A página coroas/exportar-godot.html (src/lamina/exportar/personagens.js) monta cada visual como o jogo
// monta (createView em main.js) e devolve o GLB cru + os metadados. Aqui:
//  - gltf-transform: dedup + prune + resample (tira quadros-chave redundantes das animações, sem perda visível);
//  - as imagens saem do GLB para assets/personagens/texturas/ (PNG, nome estável; iguais são compartilhadas
//    entre os GLBs — normal e ORM da variante, texturas dos trajes), e o GLB as referencia por URI relativa;
//  - grava assets/personagens/<look>.glb, assets/armas/<id>.glb, assets/icones/<id>.png e
//    assets/personagens/clipes.json.
//  - com --ref <pasta>: imagens de referência do navegador (mesmas câmeras do teste no Godot).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const COROAS = path.join(ROOT, 'coroas');
const OUT = path.join(ROOT, 'lamina-godot', 'assets');
const req = (m) => require(require.resolve(m, { paths: [COROAS, __dirname] }));

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const URL = opt('--url', 'http://127.0.0.1:5181');
const ONLY = opt('--so', null)?.split(',');
const REF = opt('--ref', null);
const SEM_ARMAS = args.includes('--sem-armas');
const TODOS = args.includes('--todos');
const MONSTROS = args.includes('--monstros');

/**
 * Lista dos clipes que o jogo toca (reproduzível): todo literal entre aspas nas fontes do Lâmina
 * (todo .js em coroas/src/lamina/, menos exportar/) e do porte (todo .gd em lamina-godot/, menos assets/, addons/ e tools/),
 * mais os nomes montados em main.js: P(s) = "sw"/"sp" + Walk|Run|Retreat|StrafeL|StrafeR|Hit|Death
 * (AR_CLIP/DUAS_CLIP são literais), walk(set) = set + F|B|L|R para bwRdyW/bwAimW e "bwShotW" + F|B|L|R.
 * Na página, também ficam todos os extraClips da variante (golpes do Lâmina). O resto (lavoura, obra,
 * trabalho, coroa/maré/areia/tempestade do RTS) sai; cada visual grava os descartados.
 */
function manterClipes() {
  const toks = new Set();
  const walk = (dir, ext, skip) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!skip.includes(e.name) && !e.name.startsWith('.')) walk(f, ext, skip);
      } else if (e.name.endsWith(ext)) {
        for (const m of fs.readFileSync(f, 'utf8').matchAll(/["'`]([A-Za-z][A-Za-z0-9_]*)["'`]/g)) toks.add(m[1]);
      }
    }
  };
  walk(path.join(COROAS, 'src', 'lamina'), '.js', ['exportar']);
  walk(path.join(ROOT, 'lamina-godot'), '.gd', ['assets', 'addons', 'tools']);
  for (const p of ['sw', 'sp']) for (const s of ['Walk', 'Run', 'Retreat', 'StrafeL', 'StrafeR', 'Hit', 'Death']) toks.add(p + s);
  for (const set of ['bwRdyW', 'bwAimW', 'bwShotW']) for (const d of 'FBLR') toks.add(set + d);
  return [...toks].sort();
}
const REGRAS_CLIPES = {
  fonte: 'tools/exportar-personagens.cjs manterClipes(): literais entre aspas em coroas/src/lamina/**/*.js (menos exportar/) e lamina-godot/**/*.gd (menos assets/, addons/, tools/), + nomes montados de main.js: "sw"/"sp" + Walk|Run|Retreat|StrafeL|StrafeR|Hit|Death; bwRdyW/bwAimW/bwShotW + F|B|L|R',
  pagina: 'personagens.js exportLook({manter}): fica o clipe que está na lista ou nos Avatar.extraClips da variante (golpes do Lâmina)',
  descartados: 'por visual em visuais.<id>.clipesDescartados (e a união em formato.clipesDescartados)',
  todos: 'node lamina-godot/tools/exportar-personagens.cjs --todos exporta todos os clipes do Avatar',
};

let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = req('playwright');
}

// ------------------------------------------------------------------------------ GLB: imagens para fora
function parseGlb(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('não é GLB');
  let o = 12, json = null, bin = null;
  while (o < buf.byteLength) {
    const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
    const chunk = buf.subarray(o + 8, o + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(Buffer.from(chunk).toString('utf8'));
    else if (type === 0x004e4942) bin = Buffer.from(chunk);
    o += 8 + len;
  }
  return { json, bin };
}
function writeGlb(json, bin) {
  const js = Buffer.from(JSON.stringify(json), 'utf8');
  const jl = Math.ceil(js.length / 4) * 4, bl = Math.ceil(bin.length / 4) * 4;
  const out = Buffer.alloc(12 + 8 + jl + (bl ? 8 + bl : 0));
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jl, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  out.fill(0x20, 20, 20 + jl);
  js.copy(out, 20);
  if (bl) {
    out.writeUInt32LE(bl, 20 + jl);
    out.writeUInt32LE(0x004e4942, 24 + jl);
    bin.copy(out, 28 + jl);
  }
  return out;
}

const texNames = new Map(); // hash → nome do arquivo (compartilhado entre GLBs)
const usedTexNames = new Set();
/** tira as imagens do BIN (vão para `texDir`), refaz os bufferViews e devolve o GLB menor */
function externalizeImages(glb, texDir, relFromGlb) {
  const { json, bin } = parseGlb(glb);
  if (!json.images?.length) return glb;
  fs.mkdirSync(texDir, { recursive: true });
  const imgView = new Set();
  json.images.forEach((img, i) => {
    if (img.bufferView === undefined) return;
    const bv = json.bufferViews[img.bufferView];
    const bytes = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    const hash = crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 10);
    const key = texDir + '|' + hash;
    let file = texNames.get(key);
    if (!file) {
      const tex = (json.textures ?? []).find((t) => t.source === i);
      const ext = img.mimeType === 'image/jpeg' ? 'jpg' : img.mimeType === 'image/webp' ? 'webp' : 'png';
      let base = (tex?.name || img.name || 'tex_' + hash).replace(/[^A-Za-z0-9_]/g, '_');
      if (!tex?.name && !img.name) base = materialTexName(json, i) ?? base;
      let name = `${base}.${ext}`;
      if (usedTexNames.has(texDir + '|' + name)) name = `${base}_${hash.slice(0, 6)}.${ext}`;
      usedTexNames.add(texDir + '|' + name);
      fs.writeFileSync(path.join(texDir, name), bytes);
      writeTexImport(path.join(texDir, name));
      file = name;
      texNames.set(key, file);
    }
    imgView.add(img.bufferView);
    delete img.bufferView;
    img.uri = relFromGlb + '/' + file;
    // o mimeType só vale para bufferView
    delete img.mimeType;
  });
  // refaz o BIN sem as imagens
  const remap = new Map();
  const parts = [];
  let off = 0;
  const views = [];
  json.bufferViews.forEach((bv, i) => {
    if (imgView.has(i)) return;
    const src = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    const pad = (4 - (off % 4)) % 4;
    if (pad) parts.push(Buffer.alloc(pad)), (off += pad);
    remap.set(i, views.length);
    views.push({ ...bv, byteOffset: off });
    parts.push(src);
    off += src.length;
  });
  json.bufferViews = views;
  const fix = (o, k) => {
    if (o && o[k] !== undefined) o[k] = remap.get(o[k]);
  };
  for (const a of json.accessors ?? []) {
    fix(a, 'bufferView');
    if (a.sparse) {
      fix(a.sparse.indices, 'bufferView');
      fix(a.sparse.values, 'bufferView');
    }
  }
  const nb = Buffer.concat(parts);
  json.buffers = [{ byteLength: nb.length }];
  return writeGlb(json, nb);
}
function materialTexName(json, imageIndex) {
  const ti = (json.textures ?? []).findIndex((t) => t.source === imageIndex);
  for (const m of json.materials ?? []) {
    const slots = { cor: m.pbrMetallicRoughness?.baseColorTexture, mr: m.pbrMetallicRoughness?.metallicRoughnessTexture, normal: m.normalTexture, emissao: m.emissiveTexture };
    for (const [k, s] of Object.entries(slots)) if (s?.index === ti) return `${(m.name || 'mat').replace(/[^A-Za-z0-9_]/g, '_')}_${k}`;
  }
  return null;
}

/** o GLTFExporter põe o nome na textura, não na imagem: copia para a imagem (o gltf-transform só guarda o da imagem) */
function nameImages(glb) {
  const { json, bin } = parseGlb(glb);
  for (const t of json.textures ?? []) if (t.name && json.images?.[t.source] && !json.images[t.source].name) json.images[t.source].name = t.name;
  return writeGlb(json, bin);
}

// ------------------------------------------------------------------------------ .import do Godot
/** mantém o uid de um .import já gerado pelo Godot */
function keepUid(file) {
  if (!fs.existsSync(file)) return '';
  const m = fs.readFileSync(file, 'utf8').match(/^uid="[^"]+"$/m);
  return m ? m[0] + '\n' : '';
}
/** textura de personagem: VRAM (ETC2/ASTC no Android), mipmaps; mapas normais como normal map */
function writeTexImport(png) {
  const f = png + '.import';
  const normal = /normal/i.test(path.basename(png));
  fs.writeFileSync(f, `[remap]\n\nimporter="texture"\ntype="CompressedTexture2D"\n${keepUid(f)}\n[params]\n\ncompress/mode=2\ncompress/high_quality=false\ncompress/lossy_quality=0.7\ncompress/normal_map=${normal ? 1 : 2}\nmipmaps/generate=true\nroughness/mode=0\nprocess/fix_alpha_border=true\nprocess/normal_map_invert_y=false\ndetect_3d/compress_to=0\n`);
}
/** cena: o script de pós-importação põe os laços (clipes.json) e comprime as animações */
function writeSceneImport(glb, clips, script = clips ? 'res://assets/personagens/importar_personagem.gd' : '') {
  const f = glb + '.import';
  fs.writeFileSync(f, `[remap]\n\nimporter="scene"\nimporter_version=1\ntype="PackedScene"\n${keepUid(f)}\n[params]\n\nnodes/apply_root_scale=true\nnodes/root_scale=1.0\nmeshes/ensure_tangents=true\nmeshes/generate_lods=true\nmeshes/create_shadow_meshes=true\nmeshes/light_baking=1\nskins/use_named_skins=true\nanimation/import=true\nanimation/fps=30\nanimation/trimming=false\nanimation/remove_immutable_tracks=true\nanimation/import_rest_as_RESET=${clips ? 'true' : 'false'}\nimport_script/path="${script}"\ngltf/naming_version=2\ngltf/embedded_image_handling=1\n_subresources={}\n`);
}

// ------------------------------------------------------------------------------ gltf-transform
let GT = null;
async function gt() {
  if (GT) return GT;
  const core = await import(require.resolve('@gltf-transform/core', { paths: [COROAS] }));
  const ext = await import(require.resolve('@gltf-transform/extensions', { paths: [COROAS] }));
  const fn = await import(require.resolve('@gltf-transform/functions', { paths: [COROAS] }));
  const io = new core.NodeIO().registerExtensions(ext.ALL_EXTENSIONS);
  GT = { core, fn, io };
  return GT;
}
async function optimize(glb) {
  const { fn, io } = await gt();
  const doc = await io.readBinary(new Uint8Array(glb));
  await doc.transform(fn.dedup(), fn.resample({ tolerance: 1e-4 }), fn.prune({ keepLeaves: true, keepAttributes: true }));
  return Buffer.from(await io.writeBinary(doc));
}

// ------------------------------------------------------------------------------ principal
const b64 = (s) => Buffer.from(s, 'base64');
const kb = (n) => (n / 1024).toFixed(0) + ' KB';

(async () => {
  const browser = await playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('[página]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text().slice(0, 400)));
  await page.goto(URL + '/exportar-godot.html');
  await page.waitForFunction(() => window.__exportarPronto, null, { timeout: 180000 });
  if (MONSTROS) return exportarMonstros(page, browser);
  await page.evaluate(() => window.__exportar.init());
  // ArrayBuffer → base64 dentro da página (rápido o bastante para GLBs de alguns MB)
  await page.evaluate(() => {
    window.__b64 = (buf) => {
      const u = new Uint8Array(buf);
      let s = '';
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return btoa(s);
    };
  });
  const looks = await page.evaluate(() => window.__exportar.LOOKS);
  const persDir = path.join(OUT, 'personagens');
  const texDir = path.join(persDir, 'texturas');
  fs.mkdirSync(persDir, { recursive: true });
  const metaPath = path.join(persDir, 'clipes.json');
  const clipes = fs.existsSync(metaPath) && ONLY ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : { formato: null, visuais: {}, armas: {} };
  let total = 0;
  const MANTER = TODOS ? null : manterClipes();
  for (const l of looks) {
    if (ONLY && !ONLY.includes(l.id)) continue;
    const t0 = Date.now();
    const r = await page.evaluate(async ({ id, manter }) => {
      const { glb, meta } = await window.__exportar.exportLook(id, manter ? { manter } : {});
      return { glb: window.__b64(glb), meta };
    }, { id: l.id, manter: MANTER });
    const raw = b64(r.glb);
    const otim = await optimize(nameImages(raw));
    const fin = externalizeImages(otim, texDir, 'texturas');
    fs.writeFileSync(path.join(persDir, `${l.id}.glb`), fin);
    writeSceneImport(path.join(persDir, `${l.id}.glb`), r.meta.clipes);
    r.meta.arquivo = `res://assets/personagens/${l.id}.glb`;
    r.meta.bytes = fin.length;
    clipes.visuais[l.id] = r.meta;
    total += fin.length;
    console.log(`${l.id}: ${Object.keys(r.meta.clipes).length} clipes (${r.meta.clipesDescartados.length} fora), cru ${kb(raw.length)} → ${kb(fin.length)} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
  if (!SEM_ARMAS) {
    const armasDir = path.join(OUT, 'armas');
    fs.mkdirSync(armasDir, { recursive: true });
    const armas = await page.evaluate(() => window.__exportar.ARMAS);
    for (const A of armas) {
      if (ONLY && !ONLY.includes(A.id)) continue;
      const r = await page.evaluate(async (id) => {
        const { glb, meta } = await window.__exportar.exportArma(id);
        return { glb: window.__b64(glb), meta };
      }, A.id);
      const fin = externalizeImages(await optimize(nameImages(b64(r.glb))), path.join(armasDir, 'texturas'), 'texturas');
      fs.writeFileSync(path.join(armasDir, `${A.id}.glb`), fin);
      writeSceneImport(path.join(armasDir, `${A.id}.glb`), null);
      r.meta.arquivo = `res://assets/armas/${A.id}.glb`;
      r.meta.bytes = fin.length;
      clipes.armas[A.id] = r.meta;
      console.log(`arma ${A.id}: ${kb(fin.length)}`);
    }
    const icDir = path.join(OUT, 'icones');
    fs.mkdirSync(icDir, { recursive: true });
    const icones = await page.evaluate(() => window.__exportar.iconesArmas(256));
    for (const ic of icones) {
      fs.writeFileSync(path.join(icDir, `${ic.id}.png`), b64(ic.png.split(',')[1]));
      if (clipes.armas[ic.id]) clipes.armas[ic.id].icone = `res://assets/icones/${ic.id}.png`;
    }
    console.log(`ícones: ${icones.length}`);
  }
  if (REF) {
    fs.mkdirSync(REF, { recursive: true });
    const poses = DEFAULT_POSES;
    for (const l of looks) {
      if (ONLY && !ONLY.includes(l.id)) continue;
      for (const [clip, u, view] of poses(l.id)) {
        const png = await page.evaluate(({ id, clip, u, view }) => window.__exportar.referencia(id, clip, u, view), { id: l.id, clip, u, view });
        fs.writeFileSync(path.join(REF, `${l.id}__${clip ?? 'repouso'}_${Math.round(u * 100)}_${view}.png`), b64(png.split(',')[1]));
      }
    }
    console.log('referências →', REF);
  }
  const mantidos = new Set(), descartados = new Set();
  for (const v of Object.values(clipes.visuais)) {
    for (const n of Object.keys(v.clipes)) mantidos.add(n);
    for (const n of v.clipesDescartados ?? []) descartados.add(n);
  }
  for (const n of mantidos) descartados.delete(n);
  clipes.formato = { ...FORMATO, clipesRegras: TODOS ? { ...REGRAS_CLIPES, exportadoCom: '--todos' } : REGRAS_CLIPES, clipesMantidos: [...mantidos].sort(), clipesDescartados: [...descartados].sort() };
  clipes.godot = GODOT;
  fs.writeFileSync(metaPath, JSON.stringify(clipes, null, 1));
  console.log(`total dos GLBs de personagens: ${(total / 1048576).toFixed(1)} MB`);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

/** --monstros: carrega src/lamina/exportar/monstros.js na mesma página e grava assets/personagens/monstros/ */
async function exportarMonstros(page, browser) {
  await page.evaluate(() => import('/src/lamina/exportar/monstros.js'));
  await page.waitForFunction(() => window.__monstrosPronto, null, { timeout: 60000 });
  await page.evaluate(() => {
    window.__b64 = (buf) => {
      const u = new Uint8Array(buf);
      let s = '';
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return btoa(s);
    };
  });
  const dir = path.join(OUT, 'personagens', 'monstros');
  fs.mkdirSync(dir, { recursive: true });
  const metaPath = path.join(dir, 'clipes.json');
  const meta = fs.existsSync(metaPath) && ONLY ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : { visuais: {} };
  for (const m of await page.evaluate(() => window.__monstros.MONSTROS)) {
    if (ONLY && !ONLY.includes(m.id)) continue;
    const r = await page.evaluate(async (id) => {
      const { glb, meta } = await window.__monstros.exportarMonstro(id);
      return { glb: window.__b64(glb), meta };
    }, m.id);
    const fin = externalizeImages(await optimize(nameImages(b64(r.glb))), path.join(dir, 'texturas'), 'texturas');
    const f = path.join(dir, `${m.id}.glb`);
    fs.writeFileSync(f, fin);
    writeSceneImport(f, r.meta.clipes, 'res://assets/personagens/monstros/importar_monstro.gd');
    r.meta.arquivo = `res://assets/personagens/monstros/${m.id}.glb`;
    r.meta.bytes = fin.length;
    meta.visuais[m.id] = r.meta;
    console.log(`${m.id}: ${r.meta.triangulos} triângulos, ${Object.keys(r.meta.clipes).length} clipes, ${kb(fin.length)}`);
  }
  meta.formato = {
    descricao: 'Monstros procedurais da Missão 1 (coroas/src/lamina/exportar/monstros.js), exportados com tools/exportar-personagens.cjs --monstros',
    convencoes: 'metros; olha para +Z; origem no chão; escala 1; clipes no lugar (a sim desloca o ator); velocidadeModelo = velocidade da passada (m/s; negativa = para trás); lateral: +1 = anda para +X',
    clipes: '{ <nome>: { duracao (s), loop, velocidadeModelo?, eventos [{nome, u, t}], impacto (u do evento "impact" ou null), alcance? (m), nota? } }',
    posImportacao: 'monstros/importar_monstro.gd: loop_mode pelo campo loop; Animation.compress; animation/import_rest_as_RESET=true',
  };
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
  await browser.close();
}

/** poses das imagens de referência: [clipe, fase 0..1, câmera] */
function DEFAULT_POSES(id) {
  const hero = id === 'heroi' || id === 'kael';
  if (hero) return [[null, 0, 'frente'], ['klIdle', 0.3, 'frente'], ['klRun', 0.25, 'lado'], ['klAtk1', 0.45, 'frente'], ['klDodgeL', 0.4, 'frente'], ['blHeavy', 0.5, 'frente'], ['bwDraw', 0.9, 'lado'], ['klIdle', 0.3, 'costas']];
  return [[null, 0, 'frente'], ['swIdle', 0.3, 'frente'], ['swRun', 0.25, 'lado'], ['swAttackH', 0.5, 'frente'], ['blHeavy', 0.5, 'frente'], ['swIdle', 0.3, 'costas']];
}

const GODOT = {
  validado: 'Godot 4.8, renderizador Compatibility (gl_compatibility / GLES3): todos os GLBs importam; clipes, ossos e anexos conferidos; poses comparadas com o navegador',
  ossos: 'os nomes dos ossos no Skeleton3D são iguais aos de "ossos" (nenhum renomeado)',
  caminhos: 'instância do GLB: <id> (raiz) / <id> (nó com a escala) / modelo / <nó do esqueleto> / Skeleton3D; malha = Skeleton3D/corpo; cada peça = Skeleton3D/<osso>(BoneAttachment3D)/<no>. Use find_child(no) em vez de caminhos fixos.',
  laços: 'o glTF não guarda laço: assets/personagens/importar_personagem.gd (import_script do .import) põe loop_mode pelo campo "loop" e comprime as animações (Animation.compress)',
  reset: 'animation/import_rest_as_RESET=true: há um clipe "RESET" com a pose de repouso',
  texturas: 'assets/personagens/texturas/*.png referenciadas pelos GLBs (VRAM: ETC2 no Android; normal maps como normal map), compartilhadas entre visuais',
};

const FORMATO = {
  descricao: 'Metadados dos personagens exportados do navegador (coroas/src/lamina/exportar/personagens.js).',
  visuais: {
    '<id>': {
      arquivo: 'res:// do GLB',
      variante: 'malha base (coroas/public/characters/<variante>.gltf.json)',
      tipoVista: 'kael | sw | sp | ar | nv | du | gn — o ramo de createView/animateView que anima este visual',
      escala: 'escala do nó raiz do GLB (já aplicada): 1,82 m × foe.scale (× 1,02 no Kael) / alturaEsqueleto',
      altura: 'altura do personagem no jogo (m)',
      ossos: 'nomes dos ossos (iguais no Skeleton3D importado pelo Godot)',
      anexos: '[{ slot (nome no Avatar), no (nome do nó no GLB/Godot), osso, encaixe (grip do Avatar), animado (tem trilhas próprias nos clipes), local {t,q(x,y,z,w),s} = inverse(osso.matrixWorld) × peça.matrixWorld no repouso, nosAnimados }]',
      main: 'arma principal (slot "main"): nó e osso (grip_R) — uma arma de assets/armas/*.glb vira filha deste nó (ou de um BoneAttachment3D do osso com a transformação local)',
      maoEsquerda: 'mão de apoio: escudo/arco ou só o osso grip_L',
      clipes: '{ <nome>: { duracao (s), loop, velocidadeModelo (m/s no espaço do esqueleto), velocidade (m/s no jogo, = velocidadeModelo × escala: natSpeed de main.js), eventos [{nome, u (0..1), t (s)}], impacto (u do evento "impact" — clipImpact; o jogo amostra o golpe com actionPhase(t, dur, hit, impacto)) } }',
      notas: 'materiais especiais e o que é procedural no navegador (a fazer no Godot)',
    },
    armas: { '<id>': 'eixo +Y do cabo para a ponta, origem na empunhadura; bladeBase/bladeTip (pontos locais do rastro da lâmina), icone' },
  },
};
