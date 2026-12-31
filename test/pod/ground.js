import {readFileSync} from 'node:fs'
import {openGround} from '../../src/world/ground.js'
export const flat = {half: 60, height: () => 0}
export const slope = (gx, gz) => ({half: 60, height: (x, z) => gx * x + gz * z})
let real
export function valley() {
  if (!real) { const b = readFileSync('public/world/top.bin'); real = openGround({top: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), info: JSON.parse(readFileSync('public/world/top.json'))}) }
  return real
}
export function dice(seed) { let s = seed >>> 0; return () => { s = s + 0x6d2b79f5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
