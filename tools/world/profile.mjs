// Heights along a line, to check a shape without a picture: node tools/world/profile.mjs x0 z0 x1 z1 [step]
import { readFileSync } from 'node:fs';
import { openGround } from '../../src/world/ground.js';
const file = name => readFileSync(new URL(`../../public/world/${name}`, import.meta.url)), cut = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const ground = openGround({ top: cut(file('top.bin')), info: JSON.parse(file('top.json')) }), [a, b, c, d, step = 1] = process.argv.slice(2).map(Number), l = Math.hypot(c - a, d - b);
console.log(Array.from({ length: Math.floor(l / step) + 1 }, (_, i) => ground.base(a + (c - a) * i * step / l, b + (d - b) * i * step / l).toFixed(2)).join(' '));
