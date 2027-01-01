import * as THREE from 'three';
import { once } from '../../animal/thrift.ts';
import { DEBRIS } from './debris.ts';
import { TRENCH_HEADING, TRENCH_LENGTH, fromTrench } from './frames.ts';
import type { Part } from './load.ts';
import { dice } from './noise.ts';
import { trenchHalf } from './trench.ts';
import type { Ground } from './trench.ts';

interface Placing {
  part: Part;
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  scale: number;
}

function kept(array: THREE.TypedArray, size: number, normalized = false): THREE.BufferAttribute {
  const attribute = new THREE.BufferAttribute(array, size, normalized);
  once(attribute);
  return attribute;
}

export function partGeometry(part: Part): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const facing = new THREE.InterleavedBuffer(part.normal, 4);
  once(facing);
  geometry.setAttribute('position', kept(part.position, 3));
  geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(facing, 3, 0, true));
  geometry.setAttribute('tone', new THREE.InterleavedBufferAttribute(facing, 1, 3, true));
  geometry.setAttribute('place', kept(part.place, 2, true));
  geometry.setAttribute('tag', kept(part.tag, 4, true));
  geometry.setIndex(kept(part.index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function turned(heading: number, tip: number, roll: number): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(tip, heading, roll, 'YXZ'));
}

const CRUMBS = ['crumb1', 'crumb1', 'crumb1', 'crumb2', 'crumb1', 'crumb2', 'crumb1', 'crumb0'];

function largePieces(parts: Map<string, Part>, ground: Ground): Placing[] {
  return DEBRIS.map((piece) => {
    const part = parts.get(piece.name);
    if (!part) throw new Error(`No shape for ${piece.name}`);
    const [x, z] = fromTrench(piece.u, piece.v);
    return {
      part,
      at: new THREE.Vector3(x, ground.base(x, z) - piece.sunk, z),
      turn: turned(TRENCH_HEADING + piece.turn, piece.tip, piece.roll),
      scale: piece.scale ?? 1,
    };
  });
}

function crumbs(parts: Map<string, Part>, ground: Ground, count: number): Placing[] {
  const shapes = CRUMBS.map((name) => parts.get(name)).filter((part) => part !== undefined);
  const luck = dice(4711);
  const placings: Placing[] = [];
  while (placings.length < count) {
    const nearShip = luck() < 0.55;
    const u = nearShip ? 25 + luck() * 9 : 2 + luck() * 30;
    const side = luck() < 0.6 ? 1 : -1;
    const v = side * (nearShip ? 0.6 + 5.5 * luck() ** 1.5 : trenchHalf(u, side) * 1.5 * luck());
    const [x, z] = fromTrench(u, v);
    placings.push({
      part: shapes[Math.floor(luck() * shapes.length)],
      at: new THREE.Vector3(x, ground.base(x, z) - 0.002, z),
      turn: turned(luck() * 6.28, (luck() - 0.5) * 0.9, (luck() - 0.5) * 0.9),
      scale: 0.5 + 1.5 * luck() ** 2,
    });
  }
  return placings;
}

function merged(placings: Placing[]): THREE.BufferGeometry {
  const points = placings.reduce((sum, { part }) => sum + part.position.length / 3, 0);
  const corners = placings.reduce((sum, { part }) => sum + part.index.length, 0);
  const position = new Float32Array(points * 3);
  const local = new Float32Array(points * 3);
  const normal = new Int16Array(points * 4);
  const localNormal = new Int16Array(points * 4);
  const turn = new Int16Array(points * 4);
  const place = new Uint16Array(points * 2);
  const tag = new Uint8Array(points * 4);
  const index = new Uint32Array(corners);
  const point = new THREE.Vector3();
  let base = 0;
  let corner = 0;
  for (const { part, at, turn: q, scale } of placings) {
    const size = part.position.length / 3;
    local.set(part.position, base * 3);
    localNormal.set(part.normal, base * 4);
    place.set(part.place, base * 2);
    tag.set(part.tag, base * 4);
    for (let i = 0; i < size; i++) {
      point
        .fromArray(part.position, i * 3)
        .multiplyScalar(scale)
        .applyQuaternion(q)
        .add(at);
      point.toArray(position, (base + i) * 3);
      point.fromArray(part.normal, i * 4).applyQuaternion(q);
      normal.set(
        [Math.round(point.x), Math.round(point.y), Math.round(point.z), part.normal[i * 4 + 3]],
        (base + i) * 4,
      );
      turn.set([q.x * 32767, q.y * 32767, q.z * 32767, q.w * 32767], (base + i) * 4);
    }
    for (let i = 0; i < part.index.length; i++) index[corner + i] = part.index[i] + base;
    base += size;
    corner += part.index.length;
  }
  const geometry = partGeometry({ position, normal, place, tag, index, coarse: corners });
  geometry.setAttribute('local', kept(local, 3));
  geometry.setAttribute('localNormal', kept(localNormal, 4, true));
  geometry.setAttribute('turn', kept(turn, 4, true));
  return geometry;
}

export function debrisGeometry(parts: Map<string, Part>, ground: Ground, quality: number): THREE.BufferGeometry {
  return merged([...largePieces(parts, ground), ...crumbs(parts, ground, quality ? 130 : 60)]);
}

export interface ClodPlacing {
  matrices: Float32Array;
  count: number;
}

export function clodPlacing(ground: Ground, count: number): ClodPlacing {
  const luck = dice(77);
  const matrices = new Float32Array(count * 16);
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const at = new THREE.Vector3();
  let made = 0;
  while (made < count) {
    const u = 1 + luck() * (TRENCH_LENGTH + 2);
    const side = luck() < 0.5 ? 1 : -1;
    const atNose = u > 35.5;
    const wayOut = side > 0 && u > 31.5 && !atNose;
    if (wayOut) continue;
    const off = (luck() + luck() + luck() - 1.5) * 1.5;
    const v = atNose ? (luck() - 0.5) * 5.5 : side * (trenchHalf(Math.min(u, 30), side) + 0.5 + off);
    if (atNose && v > 1.3 && u < 39) continue;
    const [x, z] = fromTrench(u, v);
    const radius = 0.007 + 0.03 * luck() ** 2 + (luck() < 0.06 ? 0.05 * luck() : 0);
    at.set(x, ground.base(x, z) + radius * 0.12, z);
    size.set(radius * (0.8 + 0.6 * luck()), radius * (0.55 + 0.4 * luck()), radius * (0.8 + 0.6 * luck()));
    matrix.compose(at, turned(luck() * 6.28, luck() * 0.8, luck() * 0.8), size);
    matrix.toArray(matrices, made * 16);
    made++;
  }
  return { matrices, count };
}
