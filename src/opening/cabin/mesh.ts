import * as T from 'three';
import { once } from '../../animal/thrift.ts';
import type { Pivots } from './controls.ts';
import { GROUPS, kindIndex } from './names.ts';

type Span = [start: number, bytes: number];

interface MeshEntry {
  points: number;
  pos: Span;
  nor: Span;
  uv: Span;
  tint: Span;
  tag: Span;
  light?: Span;
  lit?: Span;
  index: [start: number, bytes: number, count: number];
}

interface Header {
  joints: Pivots;
  meshes: Record<string, MeshEntry>;
  top: number[];
  unit: number;
  uv: number;
  grid: { at: number[]; step: number[]; n: number[] };
  hinge: number[];
  probes: Span;
}

export interface ProbeGrid {
  at: T.Vector3;
  step: T.Vector3;
  size: T.Vector3;
  values: Float32Array[];
}

export interface CabinData {
  joints: Pivots;
  geometry: Map<string, T.BufferGeometry>;
  top: number[];
  hinge: { at: T.Vector3; along: T.Vector3; up: T.Vector3 };
  probes: ProbeGrid;
}

const PROBE_VALUES = 4;

export async function unzip(response: Response): Promise<ArrayBuffer> {
  if (!response.ok || !response.body) throw new Error(`The cabin did not load: ${response.url} ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const packed = bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!packed) return bytes.buffer;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

function joinBytes(bytes: Uint8Array, count: number): Uint16Array {
  const out = new Uint16Array(count);
  for (let i = 0; i < count; i++) out[i] = bytes[i] | (bytes[count + i] << 8);
  return out;
}

function runningSum(values: Uint16Array, width: number): Uint16Array {
  const points = values.length / width;
  for (let column = 0; column < width; column++) {
    const start = column * points;
    for (let i = 1; i < points; i++) values[start + i] += values[start + i - 1];
  }
  return values;
}

function interleave<A extends Float32Array | Int16Array | Uint16Array | Uint8Array>(
  columns: ArrayLike<number>,
  points: number,
  width: number,
  out: A,
  convert: (value: number) => number,
  stride = width,
): A {
  for (let column = 0; column < width; column++) {
    const start = column * points;
    for (let i = 0; i < points; i++) out[i * stride + column] = convert(columns[start + i]);
  }
  return out;
}

const signed = (value: number): number => (value << 16) >> 16;
const same = (value: number): number => value;

function readNormals(columns: Uint16Array, points: number): Int16Array {
  const out = new Int16Array(points * 4);
  for (let i = 0; i < points; i++) {
    const a = signed(columns[i]) / 32767;
    const b = signed(columns[points + i]) / 32767;
    const z = 1 - Math.abs(a) - Math.abs(b);
    const fold = Math.max(-z, 0);
    const x = a + (a >= 0 ? -fold : fold);
    const y = b + (b >= 0 ? -fold : fold);
    const scale = 32767 / Math.hypot(x, y, z);
    out[i * 4] = Math.round(x * scale);
    out[i * 4 + 1] = Math.round(y * scale);
    out[i * 4 + 2] = Math.round(z * scale);
  }
  return out;
}

function readIndex(bytes: Uint8Array, count: number, points: number): Uint16Array | Uint32Array {
  const out = points > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  let last = 0;
  for (let i = 0; i < count; i++) {
    const step = bytes[i] | (bytes[count + i] << 8) | (bytes[2 * count + i] << 16) | (bytes[3 * count + i] << 24);
    last += (step >>> 1) ^ -(step & 1);
    out[i] = last;
  }
  return out;
}

const FINE_UV: ReadonlySet<number> = new Set([kindIndex('prop'), kindIndex('screen'), kindIndex('decal')]);
const FINE_STEPS = 8;

function readGeometry(blob: Uint8Array, entry: MeshEntry, unit: number, uvUnit: number): T.BufferGeometry {
  const { points } = entry;
  const part = ([start, bytes]: readonly number[]): Uint8Array => blob.subarray(start, start + bytes);
  const geometry = new T.BufferGeometry();

  const position = runningSum(joinBytes(part(entry.pos), points * 3), 3);
  const positions = interleave(position, points, 3, new Float32Array(points * 3), (value) => signed(value) * unit);
  geometry.setAttribute('position', once(new T.BufferAttribute(positions, 3)));
  geometry.setAttribute(
    'normal',
    once(new T.BufferAttribute(readNormals(joinBytes(part(entry.nor), points * 2), points), 4, true)),
  );

  const tag = interleave(part(entry.tag), points, 4, new Uint8Array(points * 4), same);
  geometry.setAttribute('tag', once(new T.BufferAttribute(tag, 4)));

  const scan = runningSum(joinBytes(part(entry.uv), points * 2), 2);
  const scanUv = interleave(scan, points, 2, new Float32Array(points * 2), (value) => value * uvUnit);
  for (let i = 0; i < points; i++) {
    if (!FINE_UV.has(tag[i * 4])) continue;
    scanUv[i * 2] /= FINE_STEPS;
    scanUv[i * 2 + 1] /= FINE_STEPS;
  }
  geometry.setAttribute('uv', once(new T.BufferAttribute(scanUv, 2)));

  const tint = interleave(part(entry.tint), points, 4, new Uint8Array(points * 4), same);
  geometry.setAttribute('tint', once(new T.BufferAttribute(tint, 4, true)));

  if (entry.light) {
    const light = runningSum(joinBytes(part(entry.light), points * 2), 2);
    const lightUv = interleave(light, points, 2, new Uint16Array(points * 2), same);
    geometry.setAttribute('lightUv', once(new T.BufferAttribute(lightUv, 2, true)));
  }
  if (entry.lit) {
    const lit = part(entry.lit);
    for (let set = 0; set < 3; set++) {
      const columns = lit.subarray(set * 3 * points, (set + 1) * 3 * points);
      const values = interleave(columns, points, 3, new Uint8Array(points * 4), same, 4);
      geometry.setAttribute(`lit${set}`, once(new T.BufferAttribute(values, 4, true)));
    }
  }
  geometry.setIndex(once(new T.BufferAttribute(readIndex(part(entry.index), entry.index[2], points), 1)));
  geometry.computeBoundingSphere();
  return geometry;
}

function readProbes(blob: Uint8Array, header: Header): ProbeGrid {
  const [start, bytes] = header.probes;
  const half = new Uint16Array(blob.slice(start, start + bytes).buffer);
  const points = header.grid.n[0] * header.grid.n[1] * header.grid.n[2];
  const values = GROUPS.map((_, group) => {
    const from = group * points * PROBE_VALUES;
    return Float32Array.from(half.subarray(from, from + points * PROBE_VALUES), (value) =>
      T.DataUtils.fromHalfFloat(value),
    );
  });
  return {
    at: new T.Vector3().fromArray(header.grid.at),
    step: new T.Vector3().fromArray(header.grid.step),
    size: new T.Vector3().fromArray(header.grid.n),
    values,
  };
}

export function readCabin(buffer: ArrayBuffer): CabinData {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Header;
  const blob = new Uint8Array(buffer, 4 + length);
  const geometry = new Map<string, T.BufferGeometry>();
  for (const [name, entry] of Object.entries(header.meshes)) {
    geometry.set(name, readGeometry(blob, entry, header.unit, header.uv));
  }
  const [x, y, z, ax, ay, az, ux, uy, uz] = header.hinge;
  return {
    joints: header.joints,
    geometry,
    top: header.top,
    hinge: { at: new T.Vector3(x, y, z), along: new T.Vector3(ax, ay, az), up: new T.Vector3(ux, uy, uz) },
    probes: readProbes(blob, header),
  };
}
