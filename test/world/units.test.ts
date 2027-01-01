import test from 'node:test';
import assert from 'node:assert/strict';
import { ShaderLib } from 'three';
import { HEIGHT } from '../../src/world/glsl.ts';
import { createPrints } from '../../src/world/prints.ts';
import { createTerrain } from '../../src/world/terrain.ts';
import type { Ground, Look, Uniforms, WorldUniforms } from '../../src/world/types.ts';

interface Shader {
  vertexShader: string;
  fragmentShader: string;
  uniforms: Uniforms;
}

const MOST = 16,
  FROM_THREE = ['sunShadowMap', 'envMap', 'dfgLUT'];

function switchedOn(code: string): string {
  let skip = 0;
  return code
    .split('\n')
    .filter((line) => {
      const was = skip;
      if (/^\s*#\s*endif/.test(line)) skip -= +(skip > 0);
      else if (skip ? /^\s*#\s*if/.test(line) : /^\s*#\s*ifdef\s+USE_/.test(line)) skip++;
      return !was && !skip;
    })
    .join('\n');
}

function samplers(code: string): string[] {
  const plain = switchedOn(code.replace(/\/\/.*$/gm, ''));
  return [...plain.matchAll(/uniform\s+(?:(?:low|medium|high)p\s+)?[iu]?sampler\w+\s+([^;]+);/g)].flatMap(([, names]) =>
    names.split(',').map((name) => name.trim()),
  );
}

test('the ground stays within 16 textures, both of its shaders together', () => {
  const ground = { base: () => 0, dip: [1, 0] } as unknown as Ground,
    look = { side: 2, reach: [1, 1, 1], slide: 0.8, defines: {} } as unknown as Look,
    { material } = createTerrain(ground, {} as WorldUniforms, look),
    { vertexShader, fragmentShader } = ShaderLib.physical,
    shader: Shader = { vertexShader, fragmentShader, uniforms: {} };
  (material.onBeforeCompile as (shader: Shader) => void)(shader);
  const names = new Set([...samplers(shader.vertexShader), ...samplers(shader.fragmentShader), ...FROM_THREE]);
  for (const name of samplers(HEIGHT)) assert.ok(names.has(name));
  assert.ok(names.size > 10 && names.size <= MOST, `${names.size}: ${[...names].join(', ')}`);
});

test('wiping the prints leaves the pieces of the land under them', () => {
  const prints = createPrints(),
    { data } = prints.texture.image as { data: Float32Array },
    pieces = Float32Array.from({ length: 256 * 256 * 4 }, (_, i) => i + 1),
    from = data.length - pieces.length;
  prints.lay(pieces);
  prints.add(3, 3, 0, 0.2, 1, 1, { toes: 5, side: 1 });
  assert.ok(data.subarray(0, from).some((v) => v > 0));
  prints.clear();
  assert.ok(data.subarray(0, from).every((v) => v === 0));
  assert.deepEqual(data.subarray(from), pieces);
  const sent = new Uint8Array(data.length);
  for (const { start, count } of prints.texture.updateRanges) sent.fill(1, start, start + count);
  assert.ok(sent.every((v) => v === 1));
});
