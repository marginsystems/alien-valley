import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { differences } from '../../tools/typescript/compare.ts';

function build(files: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), 'alien-valley-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
  return folder;
}

test('names with other hashes are the same build', () => {
  const a = build({ 'pod-abcdEF12.js': 'import"./sun-11111111.js";let a={"./pod/index.js":1}' });
  const b = build({ 'pod-ZZZZZZ99.js': 'import"./sun-22222222.js";let a={"./pod/index.ts":1}' });
  assert.deepEqual(differences(a, b), []);
});

test('one other byte, a missing file and a new file are reported', () => {
  const a = build({ 'pod-abcdEF12.js': 'let a=1', 'old.bin': 'x' });
  const b = build({ 'pod-abcdEF12.js': 'let a=2', 'new.bin': 'x' });
  assert.equal(differences(a, b).length, 3);
});
