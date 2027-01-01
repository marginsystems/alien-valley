import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier, type Flags } from 'meshoptimizer';
import type { PlaceLevel, PlaceShape } from '../../src/world/places.ts';
import type { Rgb } from '../../src/world/types.ts';

interface RawShape {
  name: string;
  centre: Rgb;
  vertices: number;
  indices: number;
  position: number;
  normal: number;
  light: number;
  index: number;
}

interface Numbers<A> {
  new (buffer: ArrayBufferLike): A;
  readonly BYTES_PER_ELEMENT: number;
}

const here = new URL('.', import.meta.url).pathname,
  out = `${here}../../public/world/`;
const raw = readFileSync(`${here}cache/places_raw.bin`),
  shapes = JSON.parse(String(readFileSync(`${here}cache/places_raw.json`))) as RawShape[];
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const files: [Buffer[], Buffer[]] = [[], []],
  bytes = [0, 0];
const push = (f: number, a: NodeJS.TypedArray): number => {
  const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength),
    at = bytes[f],
    pad = -b.length & 3;
  files[f].push(b, Buffer.alloc(pad));
  bytes[f] += b.length + pad;
  return at;
};
const most: Record<string, number> = {
    'rock arch': 30000,
    'balanced rock': 15000,
    'standing stones': 42000,
    bones: 52000,
  },
  share = [1, 0.28, 0.065, 0.014];
const places = shapes.map((s): PlaceShape => {
  const part = <A>(T: Numbers<A>, at: number, n: number): A =>
    new T(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + n * T.BYTES_PER_ELEMENT));
  const n = s.vertices,
    position = part(Float32Array, s.position, n * 3),
    normal = part(Float32Array, s.normal, n * 3),
    light = part(Uint8Array, s.light, n * 4);
  let half = 0;
  for (const v of position) half = Math.max(half, Math.abs(v));
  const more = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) more[i * 7 + k] = normal[i * 3 + k];
    for (let k = 0; k < 4; k++) more[i * 7 + 3 + k] = light[i * 4 + k] / 255;
  }
  let index: Uint32Array = part(Uint32Array, s.index, s.indices);
  const lods = share.map((part_, level): PlaceLevel => {
    let [simple, error] = MeshoptSimplifier.simplifyWithAttributes(
      index,
      position,
      3,
      more,
      7,
      [0.1, 0.1, 0.1, 0.05, 0.05, 0.05, 0.03],
      null,
      Math.round(most[s.name] * part_) * 3,
      100,
      ['ErrorAbsolute', ...((level ? ['Prune'] : []) as Flags[])],
    );
    index = simple;
    const [remap, unique] = MeshoptEncoder.reorderMesh((simple = Uint32Array.from(simple)), true, true),
      P = new Int16Array(unique * 4),
      N = new Int8Array(unique * 4),
      L = new Uint8Array(unique * 4),
      f = level < 2 ? 1 : 0;
    if (unique > 65535) throw new Error(`${s.name}: ${unique} points do not fit`);
    for (let i = 0; i < n; i++) {
      const o = remap[i];
      if (o === 0xffffffff) continue;
      for (let k = 0; k < 3; k++) {
        P[o * 4 + k] = Math.round((position[i * 3 + k] / half) * 32767);
        N[o * 4 + k] = Math.round(normal[i * 3 + k] * 127);
      }
      L.set(light.subarray(i * 4, i * 4 + 4), o * 4);
    }
    return {
      file: f,
      vertices: unique,
      indices: simple.length,
      error: +error.toFixed(4),
      position: push(f, P),
      normal: push(f, N),
      light: push(f, L),
      index: push(f, Uint16Array.from(simple)),
    };
  });
  console.log(s.name, 'half', half.toFixed(1), lods.map((l) => `${l.indices / 3} triangles (${l.error} m)`).join(', '));
  return { name: s.name, centre: s.centre, half: +half.toFixed(5), lods };
});
writeFileSync(`${out}places.json`, JSON.stringify(places));
writeFileSync(`${out}places.bin`, Buffer.concat(files[0]));
writeFileSync(`${out}land_places.bin`, Buffer.concat(files[1]));
console.log('places.bin', bytes[0], 'land_places.bin', bytes[1]);
