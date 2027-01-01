import assert from 'node:assert/strict';
import test from 'node:test';
import { converted, proseOf, resolver } from '../../tools/typescript/convert.ts';

const renamed = converted(['src/ride/drive.js', 'src/world/sun.js', 'tools/film/reel.mjs', 'index.html']);

test('every script gets the ending of TypeScript', () => {
  assert.deepEqual([...renamed.values()], ['src/ride/drive.ts', 'src/world/sun.ts', 'tools/film/reel.ts']);
});

test('a path is followed from the file it stands in', () => {
  const resolve = resolver('src/world/index.js', renamed);
  assert.equal(resolve('./sun.js'), './sun.ts');
  assert.equal(resolve('../ride/drive.js'), '../ride/drive.ts');
  assert.equal(resolve('/src/world/sun.js'), '/src/world/sun.ts');
  assert.equal(resolve('./gone.js'), null);
  assert.equal(resolve('three/addons/lights/SunLight.js'), null);
});

test('documents and shell scripts get the new names, everything else in them stays', () => {
  const prose = proseOf(renamed);
  assert.equal(prose('node tools/film/reel.mjs out, see `drive.js`'), 'node tools/film/reel.ts out, see `drive.ts`');
  assert.equal(prose('src/world/{sun,glsl}.js:12'), 'src/world/{sun,glsl}.ts:12');
  assert.equal(prose('src/{pod,world}/sun.js'), 'src/{pod,world}/sun.ts');
  assert.equal(prose("node --test 'test/skin/*.test.js'"), "node --test 'test/skin/*.test.ts'");
  assert.equal(prose('"$root/tools/film/reel.mjs" ../world/sun.js'), '"$root/tools/film/reel.ts" ../world/sun.ts');
  for (const other of ['Three.js and private/people/index.js', 'node_modules/sun/drive.js', 'their/drive.js'])
    assert.equal(prose(other), other);
});
