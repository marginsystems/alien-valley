import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

type Triple = [number, number, number];
type RawPiece = [points: number, pointCount: number, faces: number, faceCount: number];

interface Raw {
  parts: Record<string, Record<string, RawPiece>>;
  plan: unknown;
}

interface Points {
  position: number[];
  normal: number[];
  tag: number[];
}

const CREASE = Math.cos(T.MathUtils.degToRad(33));
const SMOOTH = Math.cos(T.MathUtils.degToRad(20));
const SHADE_REACH = 0.11;
const LONGEST_EDGE = 0.024;
const CHAMFER_WIDTH = 0.0034;
const ARMOUR_RADIUS = 0.2;
const SKY_RAYS = 64;
const GONE_FAR_AWAY = new Set(['Bolt', 'Copper', 'Heat', 'Scan', 'Tail', 'Lens']);
const SHADED_TOGETHER: Record<string, string[]> = { ball: ['ball', 'iris'], iris: ['ball', 'iris'] };

const [from, out] = process.argv.slice(2);
if (!from || !out) throw new Error('node tools/drone/pack.ts <raw> <out>');
mkdirSync(out, { recursive: true });
await MeshoptSimplifier.ready;

const raw = JSON.parse(readFileSync(`${from}/raw.json`, 'utf8')) as Raw;
const rawBytes = new Uint8Array(readFileSync(`${from}/raw.bin`)).buffer;
const materials = [...new Set(Object.values(raw.parts).flatMap((part) => Object.keys(part)))].sort();

interface Loose {
  corners: number[];
  chamfers: boolean[];
}

const placeOf = (values: ArrayLike<number>, i: number): string =>
  [values[i]!, values[i + 1]!, values[i + 2]!].map((value) => Math.round(value * 5e4)).join();

function chamferFaces(corners: number[]): boolean[] {
  const faces = corners.length / 9;
  const normals: T.Vector3[] = [];
  const areas: number[] = [];
  const edges = new Map<string, { faces: number[]; length: number }>();
  for (let face = 0; face < faces; face++) {
    const points = [0, 1, 2].map((k) => new T.Vector3().fromArray(corners, face * 9 + k * 3));
    const [a, b, c] = points as [T.Vector3, T.Vector3, T.Vector3];
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    areas.push(normal.length() / 2);
    normals.push(normal.normalize());
    for (let k = 0; k < 3; k++) {
      const next = (k + 1) % 3;
      const key = [placeOf(corners, face * 9 + k * 3), placeOf(corners, face * 9 + next * 3)].sort().join('|');
      const edge = edges.get(key) ?? { faces: [], length: points[k]!.distanceTo(points[next]!) };
      edge.faces.push(face);
      edges.set(key, edge);
    }
  }
  const region = Int32Array.from({ length: faces }, (_, face) => face);
  const rootOf = (face: number): number => {
    let root = face;
    while (region[root] !== root) root = region[root] = region[region[root]!]!;
    return root;
  };
  const isSmooth = ([a, b, ...others]: number[]): boolean =>
    a !== undefined && b !== undefined && !others.length && normals[a]!.dot(normals[b]!) > SMOOTH;
  for (const { faces: beside } of edges.values()) if (isSmooth(beside)) region[rootOf(beside[0]!)] = rootOf(beside[1]!);
  const area = new Float64Array(faces);
  const border = new Float64Array(faces);
  areas.forEach((size, face) => (area[rootOf(face)]! += size));
  for (const { faces: beside, length } of edges.values()) {
    if (!isSmooth(beside)) for (const face of beside) border[rootOf(face)]! += length;
  }
  return areas.map((_, face) => {
    const root = rootOf(face);
    return border[root]! > 0 && (2 * area[root]!) / border[root]! < CHAMFER_WIDTH;
  });
}

function loosen([points, pointCount, faces, faceCount]: RawPiece, longest: number): Loose {
  const position = new Float32Array(rawBytes, points, pointCount * 3);
  const index = new Uint32Array(rawBytes, faces, faceCount * 3);
  const whole = [...index].flatMap((point) => [...position.subarray(point * 3, point * 3 + 3)]);
  const isChamfer = chamferFaces(whole);
  const loose: Loose = { corners: [], chamfers: [] };
  const a = new T.Vector3();
  const b = new T.Vector3();
  const length = (p: Triple, q: Triple): number => a.fromArray(p).distanceTo(b.fromArray(q));
  const cut = (triangle: [Triple, Triple, Triple], chamfer: boolean, depth: number): void => {
    const [p, q, r] = triangle;
    const lengths = [length(p, q), length(q, r), length(r, p)];
    const widest = lengths.indexOf(Math.max(...lengths));
    if (lengths[widest]! < longest || depth > 9) {
      loose.corners.push(...p, ...q, ...r);
      loose.chamfers.push(chamfer);
      return;
    }
    const x = triangle[widest]!;
    const y = triangle[(widest + 1) % 3]!;
    const z = triangle[(widest + 2) % 3]!;
    const middle = x.map((value, axis) => (value + y[axis]!) / 2) as Triple;
    cut([x, middle, z], chamfer, depth + 1);
    cut([middle, y, z], chamfer, depth + 1);
  };
  const corner = (i: number): Triple => whole.slice(i * 3, i * 3 + 3) as Triple;
  isChamfer.forEach((chamfer, face) => cut([corner(face * 3), corner(face * 3 + 1), corner(face * 3 + 2)], chamfer, 0));
  return loose;
}

function creasedNormals(corners: number[]): number[] {
  const faces = corners.length / 9;
  const faceNormals: T.Vector3[] = [];
  const angles: number[] = [];
  const cornersAt = new Map<string, number[]>();
  const u = new T.Vector3();
  const v = new T.Vector3();
  for (let face = 0; face < faces; face++) {
    const triangle = [0, 1, 2].map((k) => new T.Vector3().fromArray(corners, face * 9 + k * 3));
    const [p, q, r] = triangle as [T.Vector3, T.Vector3, T.Vector3];
    faceNormals.push(u.subVectors(q, p).cross(v.subVectors(r, p)).clone().normalize());
    for (let k = 0; k < 3; k++) {
      u.subVectors(triangle[(k + 1) % 3]!, triangle[k]!);
      v.subVectors(triangle[(k + 2) % 3]!, triangle[k]!);
      angles.push(u.angleTo(v) || 0);
      const key = placeOf(corners, face * 9 + k * 3);
      const together = cornersAt.get(key);
      if (together) together.push(face * 3 + k);
      else cornersAt.set(key, [face * 3 + k]);
    }
  }
  const normals: number[] = [];
  for (let corner = 0; corner < faces * 3; corner++) {
    const own = faceNormals[Math.floor(corner / 3)]!;
    u.set(0, 0, 0);
    for (const other of cornersAt.get(placeOf(corners, corner * 3))!) {
      const normal = faceNormals[Math.floor(other / 3)]!;
      if (own.dot(normal) > CREASE) u.addScaledVector(normal, angles[other]!);
    }
    u.normalize();
    if (!(u.lengthSq() > 0.5)) u.copy(own);
    normals.push(u.x, u.y, u.z);
  }
  return normals;
}

const skyRays = Array.from({ length: SKY_RAYS }, (_, i): Triple => {
  const share = (i + 0.5) / SKY_RAYS;
  const angle = i * 2.399963;
  return [Math.sqrt(share) * Math.cos(angle), Math.sqrt(share) * Math.sin(angle), Math.sqrt(1 - share)];
});

function openSky(shape: MeshBVH, point: T.Vector3, normal: T.Vector3): number {
  const ray = new T.Ray();
  const flat = Math.abs(normal.x) < 0.8;
  const tangent = new T.Vector3(flat ? 1 : 0, flat ? 0 : 1, 0).cross(normal).normalize();
  const bitangent = new T.Vector3().crossVectors(normal, tangent);
  const open = skyRays.reduce((sum, [a, b, c]) => {
    ray.direction.copy(tangent).multiplyScalar(a).addScaledVector(bitangent, b).addScaledVector(normal, c).normalize();
    ray.origin.copy(point).addScaledVector(normal, 0.0009).addScaledVector(ray.direction, 0.0004);
    const hit = shape.raycastFirst(ray, T.DoubleSide);
    return sum + (hit && hit.distance < SHADE_REACH ? (hit.distance / SHADE_REACH) ** 1.4 : 1);
  }, 0);
  return open / SKY_RAYS;
}

class Weld {
  readonly points: Points = { position: [], normal: [], tag: [] };
  private readonly seats = new Map<string, number>();

  add(position: T.Vector3, normal: T.Vector3, material: number, chamfer: number, sky = 0): number {
    const key = [
      ...position.toArray().map((value) => Math.round(value * 5e4)),
      ...normal.toArray().map((value) => Math.round(value * 60)),
      chamfer,
      material,
    ].join();
    const known = this.seats.get(key);
    if (known !== undefined) return known;
    const seat = this.points.position.length / 3;
    this.seats.set(key, seat);
    this.points.position.push(...position.toArray());
    this.points.normal.push(...normal.toArray());
    this.points.tag.push(material, sky, chamfer);
    return seat;
  }

  shade(shape: MeshBVH, material: number): void {
    const { position, normal, tag } = this.points;
    const point = new T.Vector3();
    const direction = new T.Vector3();
    for (let i = 0; i < position.length / 3; i++) {
      if (tag[i * 3] !== material || tag[i * 3 + 1]) continue;
      const sky = openSky(shape, point.fromArray(position, i * 3), direction.fromArray(normal, i * 3));
      tag[i * 3 + 1] = Math.max(1, Math.round(255 * sky));
    }
  }

  simplifier(): (index: number[], share: number, error: number, weight: number) => number[] {
    const position = Float32Array.from(this.points.position);
    const attributes = new Float32Array((position.length / 3) * 4);
    for (let i = 0; i < position.length / 3; i++) {
      attributes.set(this.points.normal.slice(i * 3, i * 3 + 3), i * 4);
      attributes[i * 4 + 3] = this.points.tag[i * 3 + 1]! / 255;
    }
    return (index, share, error, weight) => {
      if (index.length < 36) return index;
      const [simplified] = MeshoptSimplifier.simplifyWithAttributes(
        Uint32Array.from(index),
        position,
        3,
        attributes,
        4,
        [weight, weight, weight, weight * 0.8],
        null,
        Math.max(12, Math.floor((index.length * share) / 3) * 3),
        error,
        ['Permissive', 'Prune', 'ErrorAbsolute'],
      );
      return [...simplified];
    };
  }
}

function squareToArmour(position: T.Vector3, normal: T.Vector3): void {
  const outward = position.clone().normalize();
  if (Math.abs(position.length() - ARMOUR_RADIUS) < 0.0002 && normal.dot(outward) > 0.97) normal.copy(outward);
}

function withTrueNormals(weld: Weld, index: number[], isArmour: boolean): number[] {
  const { position, tag } = weld.points;
  const corners = index.flatMap((point) => position.slice(point * 3, point * 3 + 3));
  const normals = creasedNormals(corners);
  const place = new T.Vector3();
  const normal = new T.Vector3();
  return index.map((point, i) => {
    place.fromArray(corners, i * 3);
    normal.fromArray(normals, i * 3);
    if (isArmour) squareToArmour(place, normal);
    return weld.add(place, normal, tag[point * 3]!, tag[point * 3 + 2]!, tag[point * 3 + 1]);
  });
}

class Shelf {
  size = 0;
  private readonly chunks: Buffer[] = [];

  put(data: Uint8Array | Int8Array | Uint16Array | Uint32Array): number {
    const at = this.size;
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const padding = -bytes.length & 3;
    this.chunks.push(bytes, Buffer.alloc(padding));
    this.size += bytes.length + padding;
    return at;
  }

  get bytes(): Buffer {
    return Buffer.concat(this.chunks);
  }
}

const withoutSlivers = (index: number[]): number[] => {
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    if (a !== b && b !== c && a !== c) kept.push(a, b, c);
  }
  return kept;
};

const loose = Object.fromEntries(
  Object.entries(raw.parts).map(([part, pieces]) => [
    part,
    Object.fromEntries(
      Object.entries(pieces).map(([material, piece]) => [
        material,
        loosen(piece, material === 'Bolt' ? 1 : LONGEST_EDGE),
      ]),
    ),
  ]),
);

function shapeOf(parts: string[]): MeshBVH {
  const position = parts.flatMap((part) => Object.values(loose[part]!).flatMap((piece) => piece.corners));
  return new MeshBVH(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(position, 3)));
}

function buildPart(name: string, pieces: Record<string, Loose>) {
  const shape = shapeOf(SHADED_TOGETHER[name] ?? [name]);
  const weld = new Weld();
  const lists = { full: [] as number[], mid: [] as number[], low: [] as number[] };
  const position = new T.Vector3();
  const normal = new T.Vector3();
  for (const [material, { corners, chamfers }] of Object.entries(pieces)) {
    const id = materials.indexOf(material);
    const isArmour = material === 'Shell' && name === 'ball';
    const normals = creasedNormals(corners);
    const index = Array.from({ length: corners.length / 3 }, (_, i) => {
      position.fromArray(corners, i * 3);
      normal.fromArray(normals, i * 3);
      if (isArmour) squareToArmour(position, normal);
      return weld.add(position, normal, id, chamfers[Math.floor(i / 3)] && material !== 'Bolt' ? 255 : 0);
    });
    weld.shade(shape, id);
    const fewer = weld.simplifier();
    const full = fewer(withoutSlivers(index), 0.02, material === 'Eye' ? 0.00015 : 0.0006, 0.0035);
    const mid = material === 'Bolt' ? [] : fewer(full, 0.2, 0.003, 0.004);
    const low = GONE_FAR_AWAY.has(material) ? [] : fewer(mid, 0.22, 0.01, 0.002);
    lists.full.push(...withTrueNormals(weld, full, isArmour));
    lists.mid.push(...withTrueNormals(weld, mid, isArmour));
    lists.low.push(...withTrueNormals(weld, low, isArmour));
  }
  return { points: weld.points, lists };
}

function storePart(shelf: Shelf, { points, lists }: ReturnType<typeof buildPart>) {
  const seats = new Int32Array(points.position.length / 3).fill(-1);
  let count = 0;
  for (const list of Object.values(lists)) for (const point of list) if (seats[point]! < 0) seats[point] = count++;
  const along = (axis: number): number[] => points.position.filter((_, i) => i % 3 === axis);
  const lowest = [0, 1, 2].map((axis) => along(axis).reduce((a, b) => Math.min(a, b), 1e9));
  const highest = [0, 1, 2].map((axis) => along(axis).reduce((a, b) => Math.max(a, b), -1e9));
  const scale = Math.max(...highest.map((value, axis) => value - lowest[axis]!)) || 1;
  const position = new Uint16Array(count * 3);
  const normal = new Int8Array(count * 3);
  const tag = new Uint8Array(count * 3);
  seats.forEach((seat, point) => {
    if (seat < 0) return;
    for (let axis = 0; axis < 3; axis++) {
      const offset = points.position[point * 3 + axis]! - lowest[axis]!;
      position[seat * 3 + axis] = Math.round((offset / scale) * 65535);
      normal[seat * 3 + axis] = Math.round(points.normal[point * 3 + axis]! * 127);
      tag[seat * 3 + axis] = points.tag[point * 3 + axis]!;
    }
  });
  const wide = count > 65535;
  const store = (list: number[]): [offset: number, length: number] => {
    const index = wide ? new Uint32Array(list.length) : new Uint16Array(list.length);
    list.forEach((point, i) => (index[i] = seats[point]!));
    return [shelf.put(index), index.length];
  };
  return {
    n: count,
    lo: lowest.map((value) => Number(value.toFixed(6))),
    s: Number(scale.toFixed(7)),
    wide,
    pos: shelf.put(position),
    nor: shelf.put(normal),
    tag: shelf.put(tag),
    full: store(lists.full),
    mid: store(lists.mid),
    low: store(lists.low),
  };
}

const shelf = new Shelf();
const parts = Object.fromEntries(
  Object.entries(loose).map(([name, pieces]) => {
    const part = buildPart(name, pieces);
    const faces = Object.values(part.lists).map((list) => list.length / 3);
    console.log(name.padEnd(6), 'faces', ...faces);
    return [name, storePart(shelf, part)];
  }),
);
writeFileSync(`${out}/drone.bin`, shelf.bytes);
writeFileSync(`${out}/drone.json`, JSON.stringify({ mats: materials, plan: raw.plan, parts }));
console.log('bytes', shelf.size, materials.join(' '));
