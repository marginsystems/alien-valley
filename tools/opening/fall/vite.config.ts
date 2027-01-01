import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  publicDir: here('../../../public/opening/fall'),
  base: './',
  build: { target: 'es2022', outDir: here('../../../dist/fall'), emptyOutDir: true, chunkSizeWarningLimit: 3000 },
});
