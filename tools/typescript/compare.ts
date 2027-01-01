import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HASHED = /-[\w-]{8}\.(js|css|woff2|webp|hdr|bin|png|jpg|wav|json)\b/g;
const TEXT = /\.(js|css|html|json|svg)$/;
const GLOB_KEY = /(["`]\.\/)(\w+|\$\{\w+\})\/index\.(js|ts)(["`])/g;

export const normalized = (text: string): string =>
  text.replace(HASHED, '-HASH.$1').replace(GLOB_KEY, '$1$2/index.SOURCE$4');

function filesIn(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(join(folder, f)).isFile());
}

function contents(folder: string): Map<string, string[]> {
  const all = new Map<string, string[]>();
  for (const file of filesIn(folder)) {
    const key = normalized(file);
    const bytes = readFileSync(join(folder, file));
    const list = all.get(key) ?? [];
    list.push(TEXT.test(file) ? normalized(bytes.toString('utf8')) : bytes.toString('latin1'));
    all.set(key, list.sort());
  }
  return all;
}

export function differences(reference: string, built: string): string[] {
  const [a, b] = [contents(reference), contents(built)];
  const found: string[] = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const [one, two] = [a.get(key), b.get(key)];
    if (!one) found.push(`only in the new build: ${key}`);
    else if (!two) found.push(`only in the reference: ${key}`);
    else if (one.length !== two.length) found.push(`${key}: ${one.length} files, now ${two.length}`);
    else
      one.forEach((text, i) => {
        const other = two[i] ?? '';
        if (text === other) return;
        const at = [...text].findIndex((c, k) => c !== other[k]);
        found.push(`${key}\n  was ${text.slice(at - 60, at + 100)}\n  now ${other.slice(at - 60, at + 100)}`);
      });
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [reference, built = 'dist'] = process.argv.slice(2);
  if (!reference) throw new Error('usage: node tools/typescript/compare.ts <reference dist> [dist]');
  const found = differences(reference, built);
  for (const line of found) console.log(line);
  console.log(`${filesIn(built).length} files compared, ${found.length} differ`);
  process.exitCode = found.length ? 1 : 0;
}
