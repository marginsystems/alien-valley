import * as T from 'three';
import { once } from '../animal/thrift.ts';

export const SURFACE = {
  paint: 0,
  machine: 1,
  metal: 2,
  bolt: 3,
  copper: 4,
  rubber: 5,
  lens: 6,
  eye: 7,
  scan: 8,
  beacon: 9,
  tail: 10,
  heat: 11,
} as const;

export type Surface = keyof typeof SURFACE;

export const BONE = { frame: 0, yoke: 1, ball: 2, iris: 3, pod: 4, fan: 8, count: 12 } as const;

type Detail = 'full' | 'mid' | 'low';
type Triple = [number, number, number];
type Range = [offset: number, length: number];

interface Finish {
  colour: string;
  roughness: number;
  metalness: number;
  surface: Surface;
}

interface PackedPart extends Record<Detail, Range> {
  n: number;
  lo: Triple;
  s: number;
  wide: boolean;
  pos: number;
  nor: number;
  tag: number;
}

export interface Plan {
  unit: number;
  pivots: { pod: Triple[]; fan: Triple; eye: Triple };
  limits: { tilt: [number, number]; swing: number };
}

interface Drawing {
  mats: string[];
  plan: Plan;
  parts: Record<string, PackedPart>;
}

interface Placement {
  part: string;
  bone: number;
}

const FINISHES: Record<string, Finish> = {
  Shell: { colour: '#c3bba8', roughness: 0.56, metalness: 0, surface: 'paint' },
  Slate: { colour: '#4a4e4f', roughness: 0.55, metalness: 0, surface: 'paint' },
  Signal: { colour: '#a5602a', roughness: 0.54, metalness: 0, surface: 'paint' },
  Machine: { colour: '#33373a', roughness: 0.5, metalness: 0.22, surface: 'machine' },
  Alloy: { colour: '#97978f', roughness: 0.38, metalness: 0.92, surface: 'metal' },
  Bolt: { colour: '#a4a49f', roughness: 0.36, metalness: 1, surface: 'bolt' },
  Copper: { colour: '#a4622f', roughness: 0.4, metalness: 0.95, surface: 'copper' },
  Rubber: { colour: '#1d1e1f', roughness: 0.84, metalness: 0, surface: 'rubber' },
  Lens: { colour: '#07090b', roughness: 0.07, metalness: 0, surface: 'lens' },
  Eye: { colour: '#06080a', roughness: 0.05, metalness: 0, surface: 'eye' },
  Scan: { colour: '#20242a', roughness: 0.12, metalness: 0, surface: 'scan' },
  Beacon: { colour: '#5a2412', roughness: 0.18, metalness: 0, surface: 'beacon' },
  Tail: { colour: '#4c0f0a', roughness: 0.2, metalness: 0, surface: 'tail' },
  Heat: { colour: '#2a1c14', roughness: 0.6, metalness: 0.5, surface: 'heat' },
};

const PLACEMENTS: readonly Placement[] = [
  { part: 'frame', bone: BONE.frame },
  { part: 'yoke', bone: BONE.yoke },
  { part: 'ball', bone: BONE.ball },
  { part: 'iris', bone: BONE.iris },
  ...[0, 1, 2, 3].flatMap((i) => [
    { part: 'pod', bone: BONE.pod + i },
    { part: 'fan', bone: BONE.fan + i },
  ]),
];

export const BOUNDING_RADIUS = 0.62;
const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

function usedPoints(indices: Uint16Array | Uint32Array, total: number): { seats: Int32Array; count: number } {
  const seats = new Int32Array(total).fill(-1);
  let count = 0;
  for (const index of indices) if (seats[index] === -1) seats[index] = count++;
  return { seats, count };
}

function finishBytes(name: string): { tint: number[]; surface: number; metalness: number } {
  const finish = FINISHES[name];
  if (!finish) throw new Error(`The drawing uses ${name}, which has no finish`);
  const { r, g, b } = new T.Color(finish.colour);
  return {
    tint: [Math.sqrt(r) * 255, Math.sqrt(g) * 255, Math.sqrt(b) * 255, finish.roughness * 255],
    surface: SURFACE[finish.surface],
    metalness: finish.metalness * 255,
  };
}

function assemble(drawing: Drawing, buffer: ArrayBuffer, detail: Detail): T.BufferGeometry {
  const finishes = drawing.mats.map(finishBytes);
  const pieces = PLACEMENTS.map(({ part, bone }) => {
    const packed = drawing.parts[part];
    if (!packed) throw new Error(`The drawing has no part called ${part}`);
    const [offset, length] = packed[detail];
    const indices = packed.wide ? new Uint32Array(buffer, offset, length) : new Uint16Array(buffer, offset, length);
    return { packed, bone, indices, ...usedPoints(indices, packed.n) };
  });
  const points = pieces.reduce((sum, piece) => sum + piece.count, 0);
  const corners = pieces.reduce((sum, piece) => sum + piece.indices.length, 0);
  const position = new Float32Array(points * 3);
  const normal = new Int8Array(points * 4);
  const tint = new Uint8Array(points * 4);
  const tag = new Uint8Array(points * 4);
  const skinIndex = new Uint8Array(points * 4);
  const skinWeight = new Uint8Array(points * 4);
  const index = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  let firstPoint = 0;
  let nextCorner = 0;
  for (const { packed, bone, indices, seats, count } of pieces) {
    const positions = new Uint16Array(buffer, packed.pos, packed.n * 3);
    const normals = new Int8Array(buffer, packed.nor, packed.n * 3);
    const tags = new Uint8Array(buffer, packed.tag, packed.n * 3);
    for (let i = 0; i < packed.n; i++) {
      const seat = seats[i]!;
      if (seat < 0) continue;
      const point = firstPoint + seat;
      const finish = finishes[tags[i * 3]!]!;
      for (const axis of [0, 1, 2] as const) {
        position[point * 3 + axis] = packed.lo[axis] + (positions[i * 3 + axis]! / 65535) * packed.s;
        normal[point * 4 + axis] = normals[i * 3 + axis]!;
      }
      tint.set(finish.tint, point * 4);
      tag.set([finish.surface, tags[i * 3 + 1]!, tags[i * 3 + 2]!, finish.metalness], point * 4);
      skinIndex[point * 4] = bone;
      skinWeight[point * 4] = 255;
    }
    for (const corner of indices) index[nextCorner++] = firstPoint + seats[corner]!;
    firstPoint += count;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', once(new T.BufferAttribute(position, 3)));
  geometry.setAttribute('normal', once(new T.BufferAttribute(normal, 4, true)));
  geometry.setAttribute('tint', once(new T.BufferAttribute(tint, 4, true)));
  geometry.setAttribute('tag', once(new T.BufferAttribute(tag, 4)));
  geometry.setAttribute('skinIndex', once(new T.BufferAttribute(skinIndex, 4)));
  geometry.setAttribute('skinWeight', once(new T.BufferAttribute(skinWeight, 4, true)));
  geometry.setIndex(once(new T.BufferAttribute(index, 1)));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), BOUNDING_RADIUS);
  geometry.userData = { points, faces: corners / 3 };
  return geometry;
}

export interface BodyModel {
  near: T.BufferGeometry;
  mid: T.BufferGeometry;
  far: T.BufferGeometry;
  plan: Plan;
  dispose(): void;
}

export async function loadBodyModel(folder: string, quality: number): Promise<BodyModel> {
  const [drawing, buffer] = await Promise.all([
    fetchOk(`${folder}drone.json`).then((response): Promise<Drawing> => response.json()),
    fetchOk(`${folder}drone.bin`).then((response) => response.arrayBuffer()),
  ]);
  await nextTask();
  const mid = assemble(drawing, buffer, 'mid');
  await nextTask();
  const far = assemble(drawing, buffer, 'low');
  await nextTask();
  const near = quality ? assemble(drawing, buffer, 'full') : mid;
  return {
    near,
    mid,
    far,
    plan: drawing.plan,
    dispose() {
      for (const geometry of new Set([near, mid, far])) geometry.dispose();
    },
  };
}
