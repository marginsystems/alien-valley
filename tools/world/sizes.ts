import { readdirSync, statSync, writeFileSync } from 'node:fs';
const at = new URL('../../public/world/', import.meta.url),
  own = readdirSync(at)
    .filter((n) => !/^(\.|day|land_)/.test(n))
    .sort();
writeFileSync(
  new URL('../../src/world/files.ts', import.meta.url),
  `export const FILES = {\n${own.map((n) => `  '${n}': ${statSync(new URL(n, at)).size},\n`).join('')}};\n`,
);
