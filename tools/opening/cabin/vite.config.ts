import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: here,
  base: './',
  publicDir: fileURLToPath(new URL('../../../public', import.meta.url)),
  build: {
    target: 'es2022',
    outDir: fileURLToPath(new URL('../../../dist-cabin', import.meta.url)),
    emptyOutDir: true,
  },
  server: { fs: { allow: [fileURLToPath(new URL('../../..', import.meta.url))] } },
});
