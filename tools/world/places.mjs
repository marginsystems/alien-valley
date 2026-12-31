// Turns the shapes of the places (tools/world/cache/places_raw.*, from far.py) into levels of detail. The two coarse ones load with the
// valley (places.bin), the two fine ones after the first picture (land_places.bin). Run: node tools/world/places.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const here = new URL('.', import.meta.url).pathname, out = `${here}../../public/world/`;
const raw = readFileSync(`${here}cache/places_raw.bin`), shapes = JSON.parse(readFileSync(`${here}cache/places_raw.json`));
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const files = [[], []], bytes = [0, 0];
const push = (f, a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = bytes[f], pad = -b.length & 3; files[f].push(b, Buffer.alloc(pad)); bytes[f] += b.length + pad; return at; };
// Triangles at the finest level, by what there is to see from close by.
const most = { 'rock arch': 30000, 'balanced rock': 15000, 'standing stones': 42000, bones: 52000 }, share = [1, .28, .065, .014];
const places = shapes.map(s => {
  const part = (T, at, n) => new T(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + n * T.BYTES_PER_ELEMENT));
  const n = s.vertices, position = part(Float32Array, s.position, n * 3), normal = part(Float32Array, s.normal, n * 3), light = part(Uint8Array, s.light, n * 4);
  let half = 0; for (const v of position) half = Math.max(half, Math.abs(v));
  // The edge of a shadow is worth a triangle too.
  const more = new Float32Array(n * 7); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) more[i * 7 + k] = normal[i * 3 + k]; for (let k = 0; k < 4; k++) more[i * 7 + 3 + k] = light[i * 4 + k] / 255; }
  let index = part(Uint32Array, s.index, s.indices);
  const lods = share.map((part_, level) => {
    let [simple, error] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, more, 7, [.10, .10, .10, .05, .05, .05, .03], null, Math.round(most[s.name] * part_) * 3, 100, ['ErrorAbsolute', ...(level ? ['Prune'] : [])]);
    index = simple;
    const [remap, unique] = MeshoptEncoder.reorderMesh(simple = Uint32Array.from(simple), true, true), P = new Int16Array(unique * 4), N = new Int8Array(unique * 4), L = new Uint8Array(unique * 4), f = level < 2 ? 1 : 0;
    if (unique > 65535) throw new Error(`${s.name}: ${unique} points do not fit`);
    for (let i = 0; i < n; i++) { const o = remap[i]; if (o === 0xffffffff) continue; for (let k = 0; k < 3; k++) { P[o * 4 + k] = Math.round(position[i * 3 + k] / half * 32767); N[o * 4 + k] = Math.round(normal[i * 3 + k] * 127); } L.set(light.subarray(i * 4, i * 4 + 4), o * 4); }
    return { file: f, vertices: unique, indices: simple.length, error: +error.toFixed(4), position: push(f, P), normal: push(f, N), light: push(f, L), index: push(f, Uint16Array.from(simple)) };
  });
  console.log(s.name, 'half', half.toFixed(1), lods.map(l => `${l.indices / 3} triangles (${l.error} m)`).join(', '));
  return { name: s.name, centre: s.centre, half: +half.toFixed(5), lods };
});
writeFileSync(`${out}places.json`, JSON.stringify(places));
writeFileSync(`${out}places.bin`, Buffer.concat(files[0])); writeFileSync(`${out}land_places.bin`, Buffer.concat(files[1]));
console.log('places.bin', bytes[0], 'land_places.bin', bytes[1]);
