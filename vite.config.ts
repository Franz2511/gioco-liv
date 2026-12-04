import { defineConfig } from 'vite';

// base './': percorsi relativi, così la build funziona sia su GitHub Pages
// (in una sottocartella) sia su itch.io.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  test: { globals: true, environment: 'node', include: ['test/**/*.test.ts'] },
});
