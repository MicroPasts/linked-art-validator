import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  root: resolve(__dirname, 'demo'),
  base: './',
  build: {
    outDir: resolve(__dirname, 'demo/dist'),
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'demo/index.html'),
        workbench: resolve(__dirname, 'demo/workbench.html'),
        docs: resolve(__dirname, 'demo/docs.html'),
      },
    },
  },
  resolve: {
    alias: {
      '@micropasts/linked-art-validator': resolve(__dirname, 'src/index.ts'),
    },
  },
});
