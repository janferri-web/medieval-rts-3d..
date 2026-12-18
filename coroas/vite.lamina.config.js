// Build do jogo Lâmina (separado das Três Coroas para não mudar o build/offline existente).
import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: { outDir: "dist-lamina", emptyOutDir: true, rollupOptions: { input: "lamina.html" } },
});
