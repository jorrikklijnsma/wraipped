import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained HTML file: the Claude plugin's template. Fonts, code and the player are inlined,
// so the page makes no network requests and works when opened straight from disk.
export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: '../dist/standalone', emptyOutDir: true, assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 4000 },
});
