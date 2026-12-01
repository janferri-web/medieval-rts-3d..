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
console.log(out);
