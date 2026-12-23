import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Segundo paquete: el Urban Crossbody, en su propio archivo para no tocar el de la correa.
export default defineConfig({
  build: {
    outDir: resolve(__dirname, '../assets'),
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/kyn-crossbody.ts'),
      name: 'KYNCROSS',
      formats: ['iife'],
      fileName: () => 'kyn-crossbody.js',
    },
    target: 'es2019',
    minify: 'esbuild',
    sourcemap: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
