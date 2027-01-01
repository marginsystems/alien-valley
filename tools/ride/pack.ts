// Packs the crawler CR-07 of our own game Caldera Run (MIT).
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp, { type Layer } from 'sharp';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Triple } from '../../src/ride/plan.ts';

interface Store extends ArrayLike<number>, Iterable<number> {
  set(from: ArrayLike<number>, at?: number): void;
  subarray(from: number, to: number): Store;
}
interface StoreKind {
  new (size: number): Store;
  new (from: ArrayBufferLike): Store;
}
interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}
interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
  translation?: Triple;
  rotation?: [number, number, number, number];
  scale?: Triple;
}
interface Primitive {
  attributes: { POSITION: number; NORMAL?: number; TEXCOORD_0?: number; COLOR_0?: number };
  indices?: number;
  material?: number;
}
interface Gltf {
  accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  nodes: GltfNode[];
  meshes: { primitives: Primitive[] }[];
  materials: { name: string }[];
}
interface Surface {
  p: number[];
  n: number[] | null;
  uv: number[] | null;
}
type Found = Record<string, Surface>;
type Span = [at: number, n: number];
interface Piece {
  n: number;
  lo: number[];
  s: number;
  wide: boolean;
  pos: number;
  nor: number;
  uv: number;
  tag: number;
  full: Span;
  mid: Span;
  low: Span;
}
type PartPlan = [name: string, file: string, node: string | null, width: number, midShare: number, lowShare: number];

const [from, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const NAMED: Record<string, string> = {
  '65,78,85': 'Steel',
  '130,137,136': 'Alloy',
  '12,16,20': 'Graphite',
  '191,25,6': 'Signal',
  '184,181,157': 'Ceramic',
  '16,108,135': 'Lens',
  '108,121,126': 'RamGun',
  '31,40,45': 'RamDark',
  '200,85,30': 'RamSeal',
  '179,191,193': 'RamRod',
  '167,175,184': 'Spring',
  '188,128,63': 'Brass',
  '142,151,146': 'Alloy',
  '63,66,65': 'Graphite',
  '98,108,110': 'Steel',
  '226,94,24': 'Signal',
  '193,58,27': 'Harness',
  '29,33,37': 'Rubber',
  '205,211,203': 'Bright',
  '24,60,76': 'Lens',
  '16,39,48': 'Lens',
  '225,206,163': 'Beam',
  '255,247,211': 'Beam',
  '63,218,214': 'Screen',
};
const SIZE: Record<number, [kind: StoreKind, width: number]> = {
    5120: [Int8Array, 1],
    5121: [Uint8Array, 1],
    5122: [Int16Array, 2],
    5123: [Uint16Array, 2],
    5125: [Uint32Array, 4],
    5126: [Float32Array, 4],
  },
  WIDE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function read(file: string, only: string | null): Found {
  const b = readFileSync(`${from}/public/models/${file}.glb`),
    jl = b.readUInt32LE(12),
    j = JSON.parse(String(b.subarray(20, 20 + jl))) as Gltf,
    bin = 28 + jl;
  const get = (i: number) => {
    const a = j.accessors[i],
      v = j.bufferViews[a.bufferView],
      [Kind, w] = SIZE[a.componentType],
      k = WIDE[a.type],
      step = v.byteStride ?? w * k,
      at = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      o = new Kind(a.count * k);
    for (let e = 0; e < a.count; e++) {
      const s = b.buffer.slice(b.byteOffset + at + e * step, b.byteOffset + at + e * step + w * k);
      o.set(new Kind(s), e * k);
    }
    return { o, k, n: a.count };
  };
  const found: Found = {};
  const up = new Map<number, number>();
  j.nodes.forEach((n, i) => {
    for (const c of n.children ?? []) up.set(c, i);
  });
  const own = (n: GltfNode) =>
    new T.Matrix4().compose(
      new T.Vector3(...(n.translation ?? [0, 0, 0])),
      new T.Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
      new T.Vector3(...(n.scale ?? [1, 1, 1])),
    );
  const world = (i: number): T.Matrix4 => (up.has(i) ? world(up.get(i)!).multiply(own(j.nodes[i])) : own(j.nodes[i]));
  for (const [i, node] of j.nodes.entries()) {
    if (node.mesh == null || (only && node.name !== only)) continue;
    const m = world(i),
      nm = new T.Matrix3().getNormalMatrix(m);
    for (const p of j.meshes[node.mesh].primitives) {
      const pos = get(p.attributes.POSITION),
        nor = p.attributes.NORMAL != null && get(p.attributes.NORMAL),
        uv = p.attributes.TEXCOORD_0 != null && get(p.attributes.TEXCOORD_0),
        col = p.attributes.COLOR_0 != null && get(p.attributes.COLOR_0),
        idx: ArrayLike<number> =
          p.indices != null ? get(p.indices).o : Uint32Array.from({ length: pos.n }, (_, i) => i),
        name = p.material != null ? j.materials[p.material].name : null,
        v = new T.Vector3();
      for (let t = 0; t < idx.length; t += 3) {
        const c = col ? [...col.o.subarray(idx[t] * col.k, idx[t] * col.k + 3)].join() : '',
          mat = name && !col ? name : NAMED[c];
        if (!mat) throw new Error(`${file}: no name for the colour ${c}`);
        const part = (found[mat] ??= { p: [], n: nor ? [] : null, uv: uv ? [] : null });
        for (let k = 0; k < 3; k++) {
          const i = idx[t + k];
          v.fromArray(pos.o, i * 3).applyMatrix4(m);
          part.p.push(v.x, v.y, v.z);
          if (nor) {
            v.fromArray(nor.o, i * 3)
              .applyMatrix3(nm)
              .normalize();
            part.n!.push(v.x, v.y, v.z);
          }
          if (uv) part.uv!.push(uv.o[i * 2], uv.o[i * 2 + 1]);
        }
      }
    }
  }
  return found;
}
function crease(p: number[]): number[] {
  const n = p.length / 9,
    face: T.Vector3[] = [],
    at = new Map<string, number[]>(),
    key = (i: number) => `${Math.round(p[i] * 2e4)},${Math.round(p[i + 1] * 2e4)},${Math.round(p[i + 2] * 2e4)}`,
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    o: number[] = [];
  for (let f = 0; f < n; f++) {
    a.fromArray(p, f * 9);
    b.fromArray(p, f * 9 + 3).sub(a);
    c.fromArray(p, f * 9 + 6).sub(a);
    face.push(b.clone().cross(c));
    for (let k = 0; k < 3; k++) {
      const q = key(f * 9 + k * 3);
      at.has(q) ? at.get(q)!.push(f) : at.set(q, [f]);
    }
  }
  const unit = face.map((v) => v.clone().normalize()),
    cos = Math.cos(38 / 57.2958);
  for (let f = 0; f < n; f++)
    for (let k = 0; k < 3; k++) {
      a.set(0, 0, 0);
      for (const g of at.get(key(f * 9 + k * 3))!) if (unit[f].dot(unit[g]) > cos) a.add(face[g]);
      a.normalize();
      if (!(a.lengthSq() > 0.5)) a.copy(unit[f]);
      o.push(a.x, a.y, a.z);
    }
  return o;
}
function thin(p: number[], width: number): number[] {
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    o: number[] = [];
  for (let f = 0; f < p.length; f += 9) {
    a.fromArray(p, f);
    b.fromArray(p, f + 3);
    c.fromArray(p, f + 6);
    const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)),
      high = b.clone().sub(a).cross(c.clone().sub(a)).length() / (long || 1);
    const w = high < width ? 255 : 0;
    o.push(w, w, w);
  }
  return o;
}

const SHEET = 2048,
  PLACE: Record<string, Triple> = {
    hero_hull: [0, 0, 1024],
    hero_wheel: [1024, 0, 1024],
    hero_bogie: [0, 1024, 1024],
    hero_portal: [1024, 1024, 512],
    hero_swing_axle: [1536, 1024, 512],
    hero_dish_parabola: [1024, 1536, 512],
    hero_solar_panel: [1536, 1536, 500],
  };
const PARTS: PartPlan[] = [
  ['hull', 'hero_hull', null, 0.05, 0.4, 0.1],
  ['service', 'hero_service', null, 0.04, 0.3, 0.05],
  ['optics', 'recovery', 'Optics', 0.03, 0.25, 0.05],
  ['beam', 'recovery', 'Beam', 0, 0.3, 0.04],
  ['wheel', 'hero_wheel', null, 0.035, 0.5, 0.11],
  ['portal', 'hero_portal', null, 0.03, 0.5, 0.14],
  ['swing', 'hero_swing_axle', null, 0.03, 0.5, 0.12],
  ['bogie', 'hero_bogie', null, 0.03, 0.45, 0.1],
  ['sprocket', 'hero_bogie_sprocket', null, 0.02, 0.4, 0.1],
  ['roller', 'hero_bogie_roller', null, 0.015, 0.4, 0.1],
  ['carrier', 'hero_bogie_carrier', null, 0.015, 0.5, 0.2],
  ['cleat', 'hero_cleat', null, 0.02, 0.4, 0.15],
  ['upper', 'hero_coilover_upper', null, 0.02, 0.4, 0.12],
  ['lower', 'hero_coilover_lower', null, 0.02, 0.4, 0.12],
  ['dish', 'hero_dish_parabola', null, 0.02, 0.4, 0.1],
  ['dishYoke', 'hero_dish_yoke', null, 0.02, 0.4, 0.1],
  ['solar', 'hero_solar_panel', null, 0.02, 0.6, 0.1],
  ['solarYoke', 'hero_solar_yoke', null, 0.02, 0.4, 0.1],
  ['mast', 'hero_lidar_mast', null, 0.02, 0.4, 0.1],
  ['spinner', 'hero_lidar_spinner', null, 0.015, 0.5, 0.1],
  ['cups', 'hero_anemometer', null, 0.01, 0.5, 0.1],
  ['fan', 'hero_hull_fan', null, 0.015, 0.5, 0.1],
  ['louver', 'hero_radiator_louver', null, 0.012, 0.6, 0.3],
  ...Array.from({ length: 8 }, (_, i): PartPlan => [
    `sleeve${i}`,
    'track_ram',
    `Sleeve${i}`,
    0.012,
    i ? 0.5 : 0.4,
    0.06,
  ]),
  ['saddle', 'track_ram', 'Saddle', 0.012, 0.5, 0.2],
  ['ramSeat', 'track_ram', 'Seat', 0.012, 0.25, 0.06],
];
const FULL: Record<string, number> = {
  sleeve0: 0.5,
  sleeve1: 0.5,
  sleeve2: 0.5,
  sleeve3: 0.5,
  sleeve4: 0.5,
  sleeve5: 0.5,
  sleeve6: 0.5,
  sleeve7: 0.5,
  ramSeat: 0.35,
  optics: 0.55,
  beam: 0.3,
  service: 0.75,
};

const mats: string[] = [],
  shelf = new Map<string, Piece>(),
  chunks: Buffer[] = [];
let size = 0;
const put = (a: ArrayBufferView) => {
  const at = size,
    b = Buffer.from(a.buffer, a.byteOffset, a.byteLength),
    pad = -b.length & 3;
  chunks.push(b, Buffer.alloc(pad));
  size += b.length + pad;
  return at;
};
const corners = (found: Found) => Object.values(found).flatMap((x) => x.p);
const tree = (p: number[]) =>
  new MeshBVH(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)));
const raw = PARTS.map(([name, file, node]): [string, Found] => [name, read(file, node)]),
  fixed = tree(raw.filter(([n]) => ['hull', 'service', 'optics'].includes(n)).flatMap(([, f]) => corners(f)));
const RAYS = Array.from({ length: 40 }, (_, i) => {
    const u = (i + 0.5) / 40,
      a = i * 2.399963,
      r = Math.sqrt(u);
    return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)];
  }),
  ray = new T.Ray(),
  tx = new T.Vector3(),
  ty = new T.Vector3();
function sky(bvh: MeshBVH, p: T.Vector3, n: T.Vector3, far: number): number {
  let open = 0;
  tx.set(Math.abs(n.x) < 0.8 ? 1 : 0, Math.abs(n.x) < 0.8 ? 0 : 1, 0)
    .cross(n)
    .normalize();
  ty.crossVectors(n, tx);
  for (const [a, b, c] of RAYS) {
    ray.direction.copy(tx).multiplyScalar(a).addScaledVector(ty, b).addScaledVector(n, c).normalize();
    ray.origin.copy(p).addScaledVector(n, 0.004).addScaledVector(ray.direction, 0.002);
    const h = bvh.raycastFirst(ray, T.DoubleSide);
    open += h && h.distance < far ? (h.distance / far) ** 1.5 : 1;
  }
  return open / RAYS.length;
}

for (const [i, [name, file, , width, midShare, lowShare]] of PARTS.entries()) {
  const found = raw[i][1],
    bvh = ['hull', 'service', 'optics', 'beam'].includes(name) ? fixed : tree(corners(found)),
    place: Triple | undefined = PLACE[file];
  const pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    tag: number[] = [],
    full: number[] = [],
    mid: number[] = [],
    known = new Map<string, number>();
  for (const [mat, m] of Object.entries(found)) {
    let id = mats.indexOf(mat);
    if (id < 0) id = mats.push(mat) - 1;
    const n = m.n ?? crease(m.p),
      edge = thin(m.p, width),
      list: number[] = [];
    for (let v = 0; v < m.p.length / 3; v++) {
      const p = m.p.slice(v * 3, v * 3 + 3),
        q = n.slice(v * 3, v * 3 + 3),
        l = Math.hypot(...q) || 1,
        u = place && m.uv ? [m.uv[v * 2], m.uv[v * 2 + 1]] : null;
      const key = [
        ...p.map((x) => Math.round(x * 1e4)),
        ...q.map((x) => Math.round((x / l) * 100)),
        ...(u ? u.map((x) => Math.round(x * 4096)) : []),
        id,
        edge[v],
      ].join();
      let at = known.get(key);
      if (at == null) {
        at = pos.length / 3;
        known.set(key, at);
        pos.push(...p);
        nor.push(...q.map((x) => x / l));
        if (u)
          uv.push(
            (place![0] + 0.5 + Math.min(1, Math.max(0, u[0])) * (place![2] - 1)) / SHEET,
            (place![1] + 0.5 + Math.min(1, Math.max(0, u[1])) * (place![2] - 1)) / SHEET,
          );
        else uv.push(1 - 2 / SHEET, 1 - 2 / SHEET);
        tag.push(id, 255, edge[v]);
      }
      list.push(at);
    }
    const f = Float32Array.from(pos),
      nf = Float32Array.from(nor),
      clean: number[] = [];
    for (let t = 0; t < list.length; t += 3)
      if (list[t] !== list[t + 1] && list[t + 1] !== list[t + 2] && list[t] !== list[t + 2])
        clean.push(list[t], list[t + 1], list[t + 2]);
    const fewer = (l: number[], share: number, error: number) =>
      Array.from(
        MeshoptSimplifier.simplifyWithAttributes(
          Uint32Array.from(l),
          f,
          3,
          nf,
          3,
          [0.25, 0.25, 0.25],
          null,
          Math.max(12, Math.floor((l.length * share) / 3) * 3),
          error,
          ['Permissive', 'Prune', 'ErrorAbsolute'],
        )[0],
      );
    const best = FULL[name] ? fewer(clean, FULL[name], 0.004) : clean;
    full.push(...best);
    mid.push(...fewer(best, midShare / (FULL[name] ?? 1) > 1 ? 1 : midShare / (FULL[name] ?? 1), 0.02));
  }
  const low = Array.from(
    MeshoptSimplifier.simplify(
      Uint32Array.from(full),
      Float32Array.from(pos),
      3,
      Math.max(24, Math.floor((full.length * lowShare) / 3) * 3),
      0.06,
      ['Permissive', 'Prune', 'ErrorAbsolute'],
    )[0],
  );
  const map = new Int32Array(pos.length / 3).fill(-1);
  let n = 0;
  for (const l of [full, mid, low]) for (const v of l) if (map[v] < 0) map[v] = n++;
  const lo = [0, 1, 2].map((k) => {
      let m = 1e9;
      for (let v = k; v < pos.length; v += 3) m = Math.min(m, pos[v]);
      return m;
    }),
    hi = [0, 1, 2].map((k) => {
      let m = -1e9;
      for (let v = k; v < pos.length; v += 3) m = Math.max(m, pos[v]);
      return m;
    }),
    s = Math.max(...hi.map((h, k) => h - lo[k])) || 1;
  const P = new Uint16Array(n * 3),
    N = new Int8Array(n * 3),
    U = new Uint16Array(n * 2),
    G = new Uint8Array(n * 3),
    at = new T.Vector3(),
    up = new T.Vector3();
  for (let v = 0; v < map.length; v++) {
    const w = map[v];
    if (w < 0) continue;
    for (let k = 0; k < 3; k++) {
      P[w * 3 + k] = Math.round(((pos[v * 3 + k] - lo[k]) / s) * 65535);
      N[w * 3 + k] = Math.round(nor[v * 3 + k] * 127);
      G[w * 3 + k] = tag[v * 3 + k];
    }
    U[w * 2] = uv[v * 2] * 65535;
    U[w * 2 + 1] = uv[v * 2 + 1] * 65535;
    G[w * 3 + 1] = Math.round(
      255 * sky(bvh, at.fromArray(pos, v * 3), up.fromArray(nor, v * 3), bvh === fixed ? 0.9 : 0.35),
    );
  }
  const list = (l: number[]): Span => {
    const a = n > 65535 ? new Uint32Array(l.length) : new Uint16Array(l.length);
    l.forEach((v, k) => (a[k] = map[v]));
    return [put(a), a.length];
  };
  shelf.set(name, {
    n,
    lo: lo.map((x) => +x.toFixed(5)),
    s: +s.toFixed(6),
    wide: n > 65535,
    pos: put(P),
    nor: put(N),
    uv: put(U),
    tag: put(G),
    full: list(full),
    mid: list(mid),
    low: list(low),
  });
  console.log(
    name.padEnd(12),
    'points',
    String(n).padStart(6),
    'faces',
    full.length / 3,
    mid.length / 3,
    low.length / 3,
  );
}
writeFileSync(`${out}/crawler.bin`, Buffer.concat(chunks));
writeFileSync(`${out}/crawler.json`, JSON.stringify({ mats, parts: Object.fromEntries(shelf) }));
const tiles = await Promise.all(
  Object.entries(PLACE).map(async ([file, [x, y, w]]): Promise<Layer> => ({
    input: await sharp(`${from}/public/textures/${file}_ao.png`)
      .resize(w, w)
      .removeAlpha()
      .greyscale()
      .toColourspace('srgb')
      .png()
      .toBuffer(),
    left: x,
    top: y,
  })),
);
tiles.push({
  input: { create: { width: 12, height: 12, channels: 3, background: '#fff' } },
  left: SHEET - 12,
  top: SHEET - 12,
});
const sheet = await sharp({ create: { width: SHEET, height: SHEET, channels: 3, background: '#fff' } })
  .composite(tiles)
  .png()
  .toBuffer();
await sharp(sheet).webp({ quality: 84, smartSubsample: true }).toFile(`${out}/shade.webp`);
await sharp(sheet).resize(1024, 1024).webp({ quality: 80 }).toFile(`${out}/shade-low.webp`);
for (const s of ['idle', 'drive', 'chain', 'rock', 'ram', 'brake', 'latch'])
  copyFileSync(`${from}/public/audio/${s}.wav`, `${out}/${s}.wav`);
console.log('bytes', size, mats.join(' '));
