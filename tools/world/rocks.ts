import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp, { type SharpOptions } from 'sharp';
import type { Rock, RockLevel } from '../../src/world/rocks.ts';
import type { Rgb } from '../../src/world/types.ts';

interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: 5123 | 5125 | 5126;
  count: number;
  type: 'SCALAR' | 'VEC2' | 'VEC3';
}

interface GltfFile {
  accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  buffers: { uri: string }[];
  meshes: {
    name: string;
    primitives: { attributes: { POSITION: number; NORMAL: number; TEXCOORD_0: number }; indices: number }[];
  }[];
}

const here = new URL('.', import.meta.url).pathname;
const out = `${here}../../public/world/`;
mkdirSync(out, { recursive: true });
await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

const scans = [
  'namaqualand_boulder_03',
  'namaqualand_boulder_04',
  'namaqualand_boulder_05',
  'namaqualand_boulder_06',
  'namaqualand_boulders_01',
  'namaqualand_rocks_01',
  'namaqualand_stones_01',
];
const budget = [12000, 12000, 9000, 9000, 5000, 2600, 1300];

const chunks: Buffer[] = [];
let bytes = 0;
const push = (array: NodeJS.TypedArray): number => {
  const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const at = bytes;
  chunks.push(b);
  bytes += b.length;
  if (bytes % 4) {
    chunks.push(Buffer.alloc(4 - (bytes % 4)));
    bytes += 4 - (bytes % 4);
  }
  return at;
};
const rocks: Rock[] = [];

scans.forEach((scan, layer) => {
  const dir = `${here}cache/${scan}/`;
  const doc = JSON.parse(String(readFileSync(`${dir}model.gltf`))) as GltfFile;
  const bin = readFileSync(dir + doc.buffers[0].uri);
  const read = (i: number): Uint16Array | Uint32Array | Float32Array => {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const T = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (v.byteStride && v.byteStride !== size * T.BYTES_PER_ELEMENT) throw Error('interleaved');
    return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + a.count * size * T.BYTES_PER_ELEMENT));
  };
  for (const mesh of doc.meshes) {
    const p = mesh.primitives[0];
    const position = read(p.attributes.POSITION) as Float32Array,
      normal = read(p.attributes.NORMAL) as Float32Array,
      uv = read(p.attributes.TEXCOORD_0) as Float32Array;
    const index = Uint32Array.from(read(p.indices));
    const n = position.length / 3;
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < position.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], position[i]);
      hi[i % 3] = Math.max(hi[i % 3], position[i]);
    }
    const c = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
    for (let i = 0; i < position.length; i++) position[i] -= c[i % 3];
    const half = Math.max((hi[0] - lo[0]) / 2, (hi[2] - lo[2]) / 2, hi[1] - lo[1]);
    const attributes = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) {
      attributes.set(normal.subarray(i * 3, i * 3 + 3), i * 5);
      attributes.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3);
    }
    const lods: RockLevel[] = [];
    let from: Uint32Array = index;
    for (const share of [1, 0.26, 0.07]) {
      const target = Math.max(90, Math.round(budget[layer] * share)) * 3;
      let [simple, error] = MeshoptSimplifier.simplifyWithAttributes(
        from,
        position,
        3,
        attributes,
        5,
        [0.35, 0.35, 0.35, 0.6, 0.6],
        null,
        target,
        1,
        ['ErrorAbsolute'],
      );
      from = simple;
      const [remap, unique] = MeshoptEncoder.reorderMesh((simple = Uint32Array.from(simple)), true, true);
      const P = new Int16Array(unique * 4),
        N = new Int8Array(unique * 4),
        U = new Uint16Array(unique * 2);
      for (let i = 0; i < n; i++) {
        const o = remap[i];
        if (o === 0xffffffff) continue;
        for (let k = 0; k < 3; k++) {
          P[o * 4 + k] = Math.round((position[i * 3 + k] / half) * 32767);
          N[o * 4 + k] = Math.round(normal[i * 3 + k] * 127);
        }
        U[o * 2] = Math.round(Math.min(1, Math.max(0, uv[i * 2])) * 65535);
        U[o * 2 + 1] = Math.round(Math.min(1, Math.max(0, uv[i * 2 + 1])) * 65535);
      }
      lods.push({
        vertices: unique,
        indices: simple.length,
        error: +error.toFixed(5),
        position: push(P),
        normal: push(N),
        uv: push(U),
        index: push(Uint16Array.from(simple)),
      });
    }
    rocks.push({
      name: mesh.name,
      scan,
      layer,
      scale: half,
      size: hi.map((h, k) => +(h - lo[k]).toFixed(4)) as Rgb,
      lods,
    });
    console.log(
      scan,
      rocks.at(-1)!.size,
      lods.map((l) => `${l.indices / 3} tris ${l.vertices} verts err ${l.error}`).join(' | '),
    );
  }
});
writeFileSync(`${out}rocks.bin`, Buffer.concat(chunks));
writeFileSync(`${out}rocks.json`, JSON.stringify({ scans, rocks }));

const S = 1024;
const colour = Buffer.alloc(S * S * scans.length * 3),
  relief = Buffer.alloc(S * S * scans.length * 3);
for (const [layer, scan] of scans.entries()) {
  const raw = (role: string): Promise<Buffer> =>
    sharp(`${here}cache/${scan}/textures/${scan}_${role}_1k.jpg`).removeAlpha().raw().toBuffer();
  const [d, n, a] = await Promise.all([raw('diff'), raw('nor_gl'), raw('arm')]);
  const at = layer * S * S * 3;
  for (let i = 0; i < S * S; i++) {
    const ao = Math.pow(a[i * 3] / 255, 0.6);
    for (let k = 0; k < 3; k++) colour[at + i * 3 + k] = d[i * 3 + k] * (0.45 + 0.55 * ao);
    relief[at + i * 3] = n[i * 3];
    relief[at + i * 3 + 1] = n[i * 3 + 1];
    relief[at + i * 3 + 2] = a[i * 3 + 1];
  }
}
const raw: SharpOptions = { raw: { width: S, height: S * scans.length, channels: 3 } };
const c = await sharp(colour, raw)
  .webp({ quality: 80, effort: 5, smartSubsample: true })
  .toFile(`${out}rocks_colour.webp`);
const r = await sharp(relief, raw)
  .avif({ quality: 55, effort: 2, chromaSubsampling: '4:4:4' })
  .toFile(`${out}rocks_relief.avif`);
console.log('bin', bytes, 'colour', c.size, 'relief', r.size);
