// Exporta o cenário da jornada (A Floresta dos Antigos) do navegador para o Godot.
//
// 1) Abre coroas/exportar-cenario.html num Chromium (Playwright, WebGL por SwiftShader), servido por
//    um Vite já rodando (padrão http://127.0.0.1:5182):
//        cd coroas && npx vite --host 127.0.0.1 --port 5182 --strictPort
// 2) A página monta a região como o jogo e manda os arquivos por window.__salvar → pasta de trabalho.
// 3) Pós-processa e instala:
//    - data/floresta/{regiao.json, altura.f32, bloqueio.u8, agua.f32, cenario.json, ambiente.json}
//    - assets/cenario/{construcoes,vegetacao,agua}/*.glb com as texturas FORA do GLB, em
//      assets/cenario/texturas/*.png (URI relativa; o Godot carrega cada PNG uma vez só e todas as
//      peças compartilham), sem duplicatas;
//    - assets/cenario/terreno/: texturas do chão (PNG), pesos/ruídos/controle/cor (ver FORMATO-DADOS.md).
// Uso: node tools/exportar-cenario.cjs [--url http://127.0.0.1:5182] [--trabalho DIR] [--sem-capturas]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const RAIZ = path.resolve(__dirname, '..');
const COROAS = path.resolve(RAIZ, '../coroas');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const URL_BASE = arg('--url', 'http://127.0.0.1:5182');
const TRAB = path.resolve(arg('--trabalho', path.join(require('node:os').tmpdir(), 'exportar-cenario')));
const CAPTURAR = !process.argv.includes('--sem-capturas');
const req = (m) => require(require.resolve(m, { paths: [COROAS, __dirname] }));
const imp = (m) => import(pathToFileURL(require.resolve(m, { paths: [COROAS] })).href);

const TEX_CAP = { kit: 512, veg: 1024, atlas: 2048, terreno: 1024, miudo: 256 };
// materiais de peças pequenas (metal, laca, cerâmica, cinza, brasa…): 256 px bastam no celular
const MIUDOS = /^kit_(lacquer|bronze|iron|steel|ceramic|clay|ash|ember|ridge)_/;
const capDe = (nome) => (MIUDOS.test(nome) ? TEX_CAP.miudo : nome.startsWith('kit_') ? TEX_CAP.kit : /^veg_(foliage|atlas)_/.test(nome) ? TEX_CAP.atlas : TEX_CAP.veg);
// texturas idênticas a uma do terreno: o GLB aponta para a do terreno
const COMPARTILHADAS = { veg_rock_cor: '../terreno/rocha.png' };

async function exportarDoNavegador() {
  const { chromium } = require('playwright');
  fs.rmSync(TRAB, { recursive: true, force: true });
  fs.mkdirSync(TRAB, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=6144'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { const t = m.text(); if (!/THREE\.WebGLRenderer|GPU stall/.test(t)) console.log('  [página]', t.slice(0, 300)); });
  page.on('pageerror', (e) => console.error('  [erro na página]', e.message));
  await page.exposeFunction('__salvar', (rel, b64, k) => {
    const f = path.join(TRAB, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const buf = Buffer.from(b64, 'base64');
    if (k === 0) fs.writeFileSync(f, buf); else fs.appendFileSync(f, buf);
  });
  await page.goto(`${URL_BASE}/exportar-cenario.html`, { timeout: 120000 });
  await page.waitForFunction(() => window.__pronto === true, null, { timeout: 180000 });
  const r = await page.evaluate((c) => window.__exportar({ capturar: c }), CAPTURAR);
  console.log('navegador:', r);
  await browser.close();
}

// ------------------------------------------------------------------------------- GLB
function patchGLB(u8, fn) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const jlen = dv.getUint32(12, true);
  const json = JSON.parse(Buffer.from(u8.subarray(20, 20 + jlen)).toString('utf8'));
  const rest = u8.subarray(20 + jlen);
  fn(json);
  const jb = Buffer.from(JSON.stringify(json), 'utf8');
  const pad = (4 - (jb.length % 4)) % 4;
  const jp = Buffer.concat([jb, Buffer.alloc(pad, 0x20)]);
  const out = Buffer.alloc(20 + jp.length + rest.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jp.length, 12); out.writeUInt32LE(0x4e4f534a, 16);
  jp.copy(out, 20); Buffer.from(rest).copy(out, 20 + jp.length);
  return out;
}

async function instalarGLBs(cenario) {
  const sharp = req('sharp');
  const { NodeIO } = await imp('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await imp('@gltf-transform/extensions');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const destTex = path.join(RAIZ, 'assets/cenario/texturas');
  fs.mkdirSync(destTex, { recursive: true });
  const brutas = new Map();
  const dBrutas = path.join(TRAB, 'brutas');
  if (fs.existsSync(dBrutas)) for (const f of fs.readdirSync(dBrutas)) {
    const m = f.match(/^(.*)\.(\d+)x(\d+)\.rgba$/);
    if (m) brutas.set(m[1], { f: path.join(dBrutas, f), w: +m[2], h: +m[3] });
  }
  const feitas = new Map(); // nome → hash
  const porHash = new Map(); // hash do PNG original → nome final
  const relat = { texturas: {}, glb: {} };
  const mats = cenario.materiais;
  const glbs = [];
  for (const sub of ['construcoes', 'vegetacao', 'agua']) {
    const d = path.join(TRAB, 'assets/cenario', sub);
    if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (f.endsWith('.glb')) glbs.push([sub, f]);
  }
  for (const [sub, f] of glbs) {
    const doc = await io.read(path.join(TRAB, 'assets/cenario', sub, f));
    const nomes = new Map();
    for (const m of doc.getRoot().listMaterials()) {
      const reg = mats[m.getName()] ?? {};
      if (m.getBaseColorTexture() && reg.map) nomes.set(m.getBaseColorTexture(), reg.map);
      if (m.getNormalTexture() && reg.normal) nomes.set(m.getNormalTexture(), reg.normal);
      if (m.getEmissiveTexture() && reg.emissao) nomes.set(m.getEmissiveTexture(), reg.emissao);
    }
    const uris = [];
    for (const t of doc.getRoot().listTextures()) {
      const img = Buffer.from(t.getImage());
      const h = crypto.createHash('sha1').update(img).digest('hex');
      let nome = nomes.get(t) ?? 'tex_' + h.slice(0, 10);
      if (COMPARTILHADAS[nome]) {
        t.setImage(null);
        uris.push(COMPARTILHADAS[nome]);
        continue;
      }
      if (porHash.has(h)) nome = porHash.get(h);
      else {
        // nome já usado por outro conteúdo → sufixo
        let n = nome, k = 2;
        while (feitas.has(n) && feitas.get(n) !== h) n = `${nome}_${k++}`;
        nome = n;
        if (!feitas.has(nome)) {
          const cap = capDe(nome);
          const out = path.join(destTex, nome + '.png');
          let s;
          const b = brutas.get(nome) ?? brutas.get(nomes.get(t));
          if (b) s = sharp(fs.readFileSync(b.f), { raw: { width: b.w, height: b.h, channels: 4 } });
          else s = sharp(img);
          const meta = await s.metadata();
          const W = meta.width ?? b?.w, H = meta.height ?? b?.h;
          if (Math.max(W, H) > cap) s = s.resize({ width: Math.round(W * cap / Math.max(W, H)), height: Math.round(H * cap / Math.max(W, H)) });
          // sem alfa útil → RGB (menor)
          const st = await sharp(img).stats();
          if (!b && st.isOpaque) s = s.removeAlpha();
          await s.png({ compressionLevel: 9, effort: 10 }).toFile(out);
          feitas.set(nome, h);
          relat.texturas[nome] = { bytes: fs.statSync(out).size, w: Math.min(W, cap), h: Math.min(H, cap), bruta: !!b };
        }
        porHash.set(h, nome);
      }
      t.setImage(null);
      uris.push(`../texturas/${nome}.png`);
    }
    let out = Buffer.from(await io.writeBinary(doc));
    out = patchGLB(out, (j) => {
      (j.images ?? []).forEach((im, i) => { im.uri = uris[i]; delete im.bufferView; });
    });
    const dst = path.join(RAIZ, 'assets/cenario', sub, f);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, out);
    relat.glb[`${sub}/${f}`] = out.length;
  }
  return relat;
}

// ------------------------------------------------------------------------------- terreno
async function instalarTerreno(rel) {
  const sharp = req('sharp');
  const dst = path.join(RAIZ, 'assets/cenario/terreno');
  fs.mkdirSync(dst, { recursive: true });
  const T = rel.terreno;
  const src = path.join(TRAB, 'terreno');
  const out = {};
  const raw = async (f, w, h, ch, nome, tirarAlfa) => {
    let s = sharp(fs.readFileSync(path.join(src, f)), { raw: { width: w, height: h, channels: 4 } });
    if (tirarAlfa) s = s.removeAlpha();
    await s.png({ compressionLevel: 9 }).toFile(path.join(dst, nome));
    out[nome] = fs.statSync(path.join(dst, nome)).size;
  };
  await raw('pesos.rgba', T.grade.nx, T.grade.nz, 4, 'pesos.png', false);
  await raw('t3d_cor.rgba', T.t3d.w, T.t3d.h, 4, 't3d_cor.png', false);
  fs.copyFileSync(path.join(src, 't3d_controle.u32'), path.join(dst, 't3d_controle.u32'));
  out['t3d_controle.u32'] = fs.statSync(path.join(dst, 't3d_controle.u32')).size;
  // texturas do chão (as mesmas do shader do terreno em cena.js), em PNG ≤ 1024
  for (const [n, f] of [['capim', 'terrain_grass_albedo'], ['floresta', 'terrain_forest_albedo'], ['trilha', 'terrain_path_albedo'], ['rocha', 'terrain_rock_albedo']]) {
    const s = sharp(path.join(COROAS, 'public/textures', f + '.webp'));
    const m = await s.metadata();
    let t = s;
    if (Math.max(m.width, m.height) > TEX_CAP.terreno) t = t.resize(TEX_CAP.terreno, TEX_CAP.terreno);
    // o alfa destas texturas não é usado pelo shader do navegador → RGB
    await t.removeAlpha().png({ compressionLevel: 9 }).toFile(path.join(dst, n + '.png'));
    out[n + '.png'] = fs.statSync(path.join(dst, n + '.png')).size;
  }
  // restos de exportações antigas (o ruído do terreno passou a ser calculado no shader)
  for (const f of ['ruido.png', 'ruido.png.import']) fs.rmSync(path.join(dst, f), { force: true });
  return out;
}

// texturas da água: normal (water_normal.webp do jogo web) e o ruído procedural de agua.js (RGBA linear)
async function instalarAguaTex() {
  const sharp = req('sharp');
  const dst = path.join(RAIZ, 'assets/cenario/agua');
  fs.mkdirSync(dst, { recursive: true });
  const out = {};
  const bruto = fs.readdirSync(path.join(TRAB, 'agua')).find((f) => /^ruido\.\d+x\d+\.rgba$/.test(f));
  const [, w, h] = bruto.match(/(\d+)x(\d+)/).map(Number);
  await sharp(fs.readFileSync(path.join(TRAB, 'agua', bruto)), { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(dst, 'ruido.png'));
  out['agua/ruido.png'] = fs.statSync(path.join(dst, 'ruido.png')).size;
  await sharp(path.join(COROAS, 'public/textures/water_normal.webp')).removeAlpha().png({ compressionLevel: 9 }).toFile(path.join(dst, 'normal.png'));
  out['agua/normal.png'] = fs.statSync(path.join(dst, 'normal.png')).size;
  return out;
}

function copiar(rel, dst) {
  const s = path.join(TRAB, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(s, dst);
  return fs.statSync(dst).size;
}

(async () => {
  if (!process.argv.includes('--so-instalar')) await exportarDoNavegador();
  const rel = JSON.parse(fs.readFileSync(path.join(TRAB, 'exportacao.json'), 'utf8'));
  const cenario = JSON.parse(fs.readFileSync(path.join(TRAB, 'data/floresta/cenario.json'), 'utf8'));
  // as peças antigas saem (o conjunto inteiro é refeito)
  for (const sub of ['construcoes', 'vegetacao', 'agua', 'texturas']) fs.rmSync(path.join(RAIZ, 'assets/cenario', sub), { recursive: true, force: true });
  const tam = {};
  for (const f of ['regiao.json', 'altura.f32', 'bloqueio.u8', 'agua.f32', 'ambiente.json']) tam[f] = copiar(`data/floresta/${f}`, path.join(RAIZ, 'data/floresta', f));
  // cenario.json sem o manifesto interno de texturas (fica só o "extras" de cada material)
  const mats = {};
  for (const [k, v] of Object.entries(cenario.materiais)) mats[k] = v.extras;
  cenario.materiais = mats;
  fs.writeFileSync(path.join(RAIZ, 'data/floresta/cenario.json'), JSON.stringify(cenario));
  tam['cenario.json'] = fs.statSync(path.join(RAIZ, 'data/floresta/cenario.json')).size;
  const g = await instalarGLBs(JSON.parse(fs.readFileSync(path.join(TRAB, 'data/floresta/cenario.json'), 'utf8')));
  const t = await instalarTerreno(rel);
  Object.assign(g.texturas, await instalarAguaTex());
  const soma = (o) => Object.values(o).reduce((a, b) => a + (typeof b === 'number' ? b : b.bytes), 0);
  const resumo = { data: tam, glb: soma(g.glb), texturas: soma(g.texturas), terreno: soma(t), nGLB: Object.keys(g.glb).length, nTex: Object.keys(g.texturas).length };
  fs.writeFileSync(path.join(TRAB, 'instalacao.json'), JSON.stringify({ resumo, glb: g.glb, texturas: g.texturas, terreno: t }, null, 1));
  console.log(JSON.stringify(resumo, null, 1));
  console.log('regiao:', JSON.stringify(rel.regiao));
  console.log('contagem:', JSON.stringify(rel.contagem));
})().catch((e) => { console.error(e); process.exit(1); });
