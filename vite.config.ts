import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'LinkedArtValidator',
      formats: ['es', 'umd'],
      fileName: (format) =>
        format === 'es' ? 'linked-art-validator.js' : 'linked-art-validator.umd.cjs',
    },
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
  },
});
