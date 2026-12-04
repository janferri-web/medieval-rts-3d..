import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

// base relativa: o mesmo build funciona no Capacitor (file://), em subpastas e em hospedagem estática.
export default defineConfig({
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    // estúdio de personagens (avaliação de modelos e animações) publicado junto com o jogo
    rollupOptions: { input: { main: 'index.html', studio: 'tools/studio.html' } },
  },
});
