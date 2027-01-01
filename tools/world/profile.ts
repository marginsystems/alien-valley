import { readFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
const file = (name: string): Buffer => readFileSync(new URL(`../../public/world/${name}`, import.meta.url)),
  cut = (b: Buffer): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const ground = openGround({
    top: cut(file('top.bin')),
    info: JSON.parse(String(file('top.json'))) as GroundInfo,
  }),
  [a, b, c, d, step = 1] = process.argv.slice(2).map(Number),
  l = Math.hypot(c - a, d - b);
console.log(
  Array.from({ length: Math.floor(l / step) + 1 }, (_, i) =>
    ground.base(a + ((c - a) * i * step) / l, b + ((d - b) * i * step) / l).toFixed(2),
  ).join(' '),
);
