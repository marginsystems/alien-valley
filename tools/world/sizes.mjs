// Writes src/world/files.js: what there is to load, so the start screen can tell how far it is. Run it after a bake.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
const at = new URL('../../public/world/', import.meta.url), own = readdirSync(at).filter(n => !/^(\.|day|land_)/.test(n)).sort();
writeFileSync(new URL('../../src/world/files.js', import.meta.url), `// Bytes of every file in public/world that the first hour needs. Written by tools/world/sizes.mjs.
export const FILES = {\n${own.map(n => `  '${n}': ${statSync(new URL(n, at)).size},\n`).join('')}};\n`);
