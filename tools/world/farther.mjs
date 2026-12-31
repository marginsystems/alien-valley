// Adds a fourth level of detail to every scanned rock in public/world/rocks.bin, for stones that are a few pixels wide: the land around
// the middle shows tens of thousands at once. The three levels that were there stay as they are, byte for byte.
// Run once after rocks.mjs: node tools/world/farther.mjs (needs `npm i` in tools/world)
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const at = name => new URL(`../../public/world/${name}`, import.meta.url), meta = JSON.parse(readFileSync(at('rocks.json'))), bin = readFileSync(at('rocks.bin'));
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const chunks = [bin]; let bytes = bin.length;
const push = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), from = bytes, pad = -b.length & 3; chunks.push(b, Buffer.alloc(pad)); bytes += b.length + pad; return from; };
const part = (T, from, n) => new T(bin.buffer.slice(bin.byteOffset + from, bin.byteOffset + from + n * T.BYTES_PER_ELEMENT));
for (const rock of meta.rocks) {
  if (rock.lods.length > 3) throw new Error('has its fourth level already');
  const l = rock.lods[2], n = l.vertices, P = part(Int16Array, l.position, n * 4), N = part(Int8Array, l.normal, n * 4), U = part(Uint16Array, l.uv, n * 2), index = Uint32Array.from(part(Uint16Array, l.index, l.indices));
  const position = new Float32Array(n * 3), more = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { position[i * 3 + k] = P[i * 4 + k] / 32767; more[i * 5 + k] = N[i * 4 + k] / 127; } more[i * 5 + 3] = U[i * 2] / 65535; more[i * 5 + 4] = U[i * 2 + 1] / 65535; }
  // Seams of the picture may close here: at this size nobody sees them.
  const want = Math.max(20, Math.round(l.indices / 3 * .17)) * 3;
  let [simple, error] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, more, 5, [.2, .2, .2, .1, .1], null, want, 1, ['ErrorAbsolute']);
  if (simple.length > want * 1.5) [simple, error] = MeshoptSimplifier.simplifySloppy(index, position, 3, null, want, 1);
  const [remap, unique] = MeshoptEncoder.reorderMesh(simple = Uint32Array.from(simple), true, true), p = new Int16Array(unique * 4), m = new Int8Array(unique * 4), u = new Uint16Array(unique * 2);
  for (let i = 0; i < n; i++) { const o = remap[i]; if (o === 0xffffffff) continue; p.set(P.subarray(i * 4, i * 4 + 4), o * 4); m.set(N.subarray(i * 4, i * 4 + 4), o * 4); u.set(U.subarray(i * 2, i * 2 + 2), o * 2); }
  rock.lods.push({ vertices: unique, indices: simple.length, error: +(l.error + error * rock.scale).toFixed(5), position: push(p), normal: push(m), uv: push(u), index: push(Uint16Array.from(simple)) });
  console.log(rock.name, rock.lods.map(v => `${v.indices / 3} (${v.error})`).join(' '), 'half size', rock.scale.toFixed(3));
}
writeFileSync(at('rocks.bin'), Buffer.concat(chunks)); writeFileSync(at('rocks.json'), JSON.stringify(meta));
console.log('rocks.bin', bin.length, '->', bytes);
