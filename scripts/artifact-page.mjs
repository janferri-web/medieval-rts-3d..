// Gera dist/artifact.html: a página do build sem o esqueleto <html>/<head>/<body>,
// para publicação como Artifact (o host envolve o conteúdo no próprio esqueleto).
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync('dist/index.html', 'utf8');
const css = [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map((m) => m[1]);
const js = [...html.matchAll(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g)].map((m) => m[1]);
const out = `<title>Alasca · Mapa RTS</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="theme-color" content="#1b2421">
${css.map((h) => `<link rel="stylesheet" href="${h}">`).join('\n')}
<div id="app"></div>
${js.map((s) => `<script type="module" crossorigin src="${s}"></script>`).join('\n')}
`;
writeFileSync('dist/artifact.html', out);
// versão de teste: todos os edifícios construídos e recursos infinitos
writeFileSync('dist/artifact-teste.html', out.replace('<title>Alasca · Mapa RTS</title>', '<title>Reino · Modo de teste</title>').replace('<div id="app"></div>', '<script>window.__SANDBOX = true;</script>\n<div id="app"></div>'));
// estúdio de personagens (vista de perto, câmera livre, todos os clipes)
const sh = readFileSync('dist/tools/studio.html', 'utf8');
const scss = [...sh.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map((m) => m[1].replace(/^\.\.\//, ''));
const sjs = [...sh.matchAll(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g)].map((m) => m[1].replace(/^\.\.\//, ''));
const spre = [...sh.matchAll(/<link rel="modulepreload"[^>]*href="([^"]+)"[^>]*>/g)].map((m) => m[1].replace(/^\.\.\//, ''));
writeFileSync(
  'dist/artifact-studio.html',
  `<title>Estúdio de personagens</title>
<meta name="theme-color" content="#1b2421">
${scss.map((h) => `<link rel="stylesheet" href="${h}">`).join('\n')}
${spre.map((h) => `<link rel="modulepreload" crossorigin href="${h}">`).join('\n')}
<div id="app"></div>
${sjs.map((s) => `<script type="module" crossorigin src="${s}"></script>`).join('\n')}
`,
);
console.log(out);
