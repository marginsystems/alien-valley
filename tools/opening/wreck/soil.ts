import { readFileSync, writeFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../../src/world/ground.ts';
import { shapeGround } from '../../../src/opening/wreck/trench.ts';
import type { Ground } from '../../../src/opening/wreck/trench.ts';

const COLUMNS = 433;
const ROWS = 193;

const world = (name: string): URL => new URL(`../../../public/world/${name}`, import.meta.url);

const top = readFileSync(world('top.bin'));
const info = JSON.parse(readFileSync(world('top.json'), 'utf8')) as GroundInfo;
const ground = openGround({
  top: top.buffer.slice(top.byteOffset, top.byteOffset + top.byteLength),
  info,
}) as unknown as Ground;
shapeGround(ground);

const heights = new Float32Array(COLUMNS * ROWS);
for (let j = 0; j < ROWS; j++) {
  for (let i = 0; i < COLUMNS; i++) heights[j * COLUMNS + i] = ground.base(50 + i / 8, -20 + j / 8);
}

const target = process.argv[2];
if (!target) throw new Error('usage: node tools/opening/wreck/soil.ts <out.bin>');
writeFileSync(target, Buffer.from(heights.buffer));
