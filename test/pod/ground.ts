import { readFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import type { Ground } from '../../src/world/types.ts';

export interface Plain {
  half: number;
  height(x: number, z: number): number;
}

export const flat: Plain = { half: 60, height: () => 0 };
export const slope = (gx: number, gz: number): Plain => ({ half: 60, height: (x, z) => gx * x + gz * z });
let real: Ground | undefined;
export function valley(): Ground {
  if (!real) {
    const b = readFileSync('public/world/top.bin');
    real = openGround({
      top: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      info: JSON.parse(String(readFileSync('public/world/top.json'))) as GroundInfo,
    });
  }
  return real;
}
export function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
