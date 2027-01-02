import * as T from 'three';
import { once } from '../animal/thrift.ts';
import { BIND, BONE, AT, COUNT } from './plan.ts';
import { J } from './body.ts';

export const PATCH = { arm: 0.034, back: 0.074 };
const lapParts = new Set([
  'trousers and waist',
  'belt',
  'buckle',
  'pouch',
  'knee',
  'knee cushion',
  'knee pad',
  'shin',
  'leg straps',
  'sole',
  'boot',
  'toe cap',
  'boot straps',
]);
const sleeveParts = new Set(['sleeve', 'arm ring', 'elbow', 'forearm', 'wrist ring']);
const other = (() => {
  const m = Uint8Array.from({ length: COUNT }, (_, i) => i);
  for (const k in BONE)
    if (k.endsWith('_l')) {
      const r = BONE[k.slice(0, -1) + 'r'];
      m[BONE[k]] = r;
      m[r] = BONE[k];
    }
  return m;
})();
interface SuitPart {
  name: string;
  at: number;
  points: number;
  twin: number;
  band: number;
  lods: [from: number, count: number][];
}
interface SuitHead {
  points: number;
  corners: number;
  parts: SuitPart[];
}
interface Packed<A> {
  new (buffer: ArrayBuffer, from: number, count: number): A;
  BYTES_PER_ELEMENT: number;
}

interface Stretch {
  start: number;
  count: number;
}
export interface Suit {
  geometry: T.BufferGeometry;
  levels: Stretch[];
  seated: { legs: number; left: number; both: number };
}

export function unpack(buffer: ArrayBuffer): Suit {
  const size = new DataView(buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))) as SuitHead,
    { points: N, corners: I, parts } = head;
  let o = 4 + size;
  const take = <A>(A: Packed<A>, n: number) => {
      const a = new A(buffer, o, n);
      o += n * A.BYTES_PER_ELEMENT;
      return a;
    },
    at = take(Uint16Array, N * 3),
    normal = take(Int16Array, N * 3),
    line = take(Int16Array, N * 2),
    index = take(Uint16Array, I),
    mark = take(Uint8Array, N * 3),
    bone = take(Uint8Array, N * 4),
    weight = take(Uint8Array, N * 4);
  const all = parts.reduce((s, p) => s + p.points * (1 + p.twin), 0),
    P = new Float32Array(all * 3),
    R = new Int16Array(all * 4),
    K = new Uint8Array(all * 4),
    S = new Int16Array(all * 4),
    Q = new Int16Array(all * 2),
    B = new Uint8Array(all * 4),
    W = new Uint8Array(all * 4),
    lists: number[][] = [[], [], []],
    lap: number[][] = [[], [], []];
  let v = 0;
  const arm = new T.Vector3().subVectors(AT[J.lowerarm_l], AT[J.upperarm_l]).normalize(),
    front = new T.Vector3(0, 0, 1).applyQuaternion(BIND.q[J.upperarm_l]),
    top = AT[J.upperarm_l],
    q = new T.Vector3();
  for (const p of parts)
    for (let k = 0; k <= p.twin; k++) {
      const side = k ? -1 : 1;
      for (let i = 0; i < p.points; i++) {
        const a = p.at + i,
          b = v + i,
          x = (at[a * 3] / 65535) * 2.1 - 0.7,
          y = ((at[a * 3 + 1] - 1500) / 65535) * 2.1,
          z = (at[a * 3 + 2] / 65535) * 2.1 - 0.7;
        P[b * 3] = x * side;
        P[b * 3 + 1] = y;
        P[b * 3 + 2] = z;
        R[b * 4] = normal[a * 3] * side;
        R[b * 4 + 1] = normal[a * 3 + 1];
        R[b * 4 + 2] = normal[a * 3 + 2];
        K[b * 4] = mark[a * 3];
        K[b * 4 + 1] = mark[a * 3 + 1];
        K[b * 4 + 2] = p.band * 5000;
        Q[b * 2] = line[a * 2];
        Q[b * 2 + 1] = line[a * 2 + 1];
        for (let j = 0; j < 4; j++) {
          const n = bone[a * 4 + j];
          B[b * 4 + j] = k ? other[n] : n;
          W[b * 4 + j] = weight[a * 4 + j];
        }
        let u = 4,
          w = 4;
        if (p.name === 'shoulder') {
          q.set(x, y, z).sub(top);
          u = (-q.dot(front) / PATCH.arm) * side;
          w = (0.014 - q.dot(arm)) / PATCH.arm;
        } else if (p.name === 'pack') {
          u = -x / PATCH.back;
          w = (y - 1.33) / PATCH.back;
          if (normal[a * 3 + 2] >= -9000) {
            u = u < 0 ? -4 : 4;
            w = w < 0 ? -4 : 4;
          }
        }
        S[b * 4] = (mark[a * 3 + 2] / 255) * 32767;
        S[b * 4 + 1] = (Math.max(-4, Math.min(4, u)) / 4) * 32767;
        S[b * 4 + 2] = (Math.max(-4, Math.min(4, w)) / 4) * 32767;
      }
      p.lods.forEach(([from, n], l) => {
        const out =
          l === 0 && lapParts.has(p.name) ? lap[0] : l === 0 && sleeveParts.has(p.name) ? lap[1 + k] : lists[l];
        for (let i = 0; i < n; i += 3)
          k
            ? out.push(v + index[from + i], v + index[from + i + 2], v + index[from + i + 1])
            : out.push(v + index[from + i], v + index[from + i + 1], v + index[from + i + 2]);
      });
      v += p.points;
    }
  const g = new T.BufferGeometry(),
    put = (n: string, a: T.TypedArray, s: number, norm?: boolean) =>
      g.setAttribute(n, once(new T.BufferAttribute(a, s, norm)));
  put('position', P, 3);
  put('normal', R, 4, true);
  put('mark', K, 4);
  put('shade', S, 4, true);
  put('line', Q, 2, true);
  put('skinIndex', B, 4);
  put('skinWeight', W, 4, true);
  const legs = lap[0].length,
    left = legs + lap[1].length,
    both = left + lap[2].length;
  lists[0] = [...lap[0], ...lap[1], ...lap[2], ...lists[0]];
  const levels: Stretch[] = [];
  let c = 0;
  for (const l of lists) {
    levels.push({ start: c, count: l.length });
    c += l.length;
  }
  g.setIndex(
    once(new T.BufferAttribute(all > 65535 ? Uint32Array.from(lists.flat()) : Uint16Array.from(lists.flat()), 1)),
  );
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.95, 0), 1.3);
  g.boundingBox = new T.Box3(new T.Vector3(-1, -0.1, -1), new T.Vector3(1, 2, 1));
  return { geometry: g, levels, seated: { legs, left, both } };
}
