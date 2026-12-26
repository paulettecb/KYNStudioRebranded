import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Tercer paquete: la escena del paseo (snippets/paseo-3d.liquid).
export default defineConfig({
  build: {
    outDir: resolve(__dirname, '../assets'),
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/paseo/kyn-paseo.ts'),
      name: 'KYNPASEO',
      formats: ['iife'],
      fileName: () => 'kyn-paseo.js',
    },
    target: 'es2019',
    minify: 'esbuild',
    sourcemap: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
