import type { Circle, Ground, NamedPlace, Point, Point3, Quat, Start, Stones, Way } from './types.ts';

interface Packed {
  at: number;
  bytes: number;
}

interface GridInfo extends Packed {
  name?: string;
  n: number;
  cell: number;
  min: number;
  step: number;
}

interface TopInfo extends Packed {
  n: number;
  reach: number;
}

export interface StonesInfo {
  count: number;
  cells: number;
  per: number;
  at: number;
  yaws: number;
  size: [number, number];
  deep: [number, number];
  poses: Quat[];
  wide: number;
  step: number;
  low: number;
  tops: TopInfo[];
}

export interface GroundInfo {
  half: number;
  grids: GridInfo[];
  dip: [number, number];
  places: NamedPlace[];
  solids: [number, number, number][];
  roads: [number, number][][];
  roam: [number, number][];
  rocks: Packed & { block: number; cell: number; n: number; step: number; count: number; map: number };
  pieces: { n: number; at: number };
  stones: StonesInfo;
  path: [number, number][];
  starts: Start[];
}

export interface GroundFile {
  buffer?: ArrayBufferLike;
  byteOffset?: number;
  byteLength: number;
}

interface WordArray<A> {
  new (buffer: ArrayBuffer): A;
  BYTES_PER_ELEMENT: number;
}
type Words = <A>(at: number, n: number, T: WordArray<A>) => A;

interface Stand extends Circle {
  all: Circle[];
}

function unpack<A extends Float32Array | Uint16Array>(
  bytes: Uint8Array,
  at: number,
  length: number,
  total: number,
  stride: number,
  out: A,
  mul: number,
  add: number,
): A {
  const row = new Int32Array(stride);
  const end = at + length;
  let word = 0,
    have = 0,
    p = at,
    left = 0,
    corner = 0,
    k = 0,
    first = true;
  for (let i = 0, x = 0; i < total; i++) {
    while (have <= 24) {
      word |= (p < end ? bytes[p] : 0) << have;
      p++;
      have += 8;
    }
    if ((i & 31) === 0) {
      k = word & 15;
      word >>>= 4;
      have -= 4;
      while (have <= 24) {
        word |= (p < end ? bytes[p] : 0) << have;
        p++;
        have += 8;
      }
    }
    let q = 0;
    while (q < 20 && word & 1) {
      word >>>= 1;
      have--;
      q++;
    }
    let r: number;
    if (q < 20) {
      word >>>= 1;
      have--;
    }
    while (have <= 24) {
      word |= (p < end ? bytes[p] : 0) << have;
      p++;
      have += 8;
    }
    if (q < 20) {
      r = (q << k) | (word & ((1 << k) - 1));
      word >>>= k;
      have -= k;
    } else {
      r = word & 0xfffff;
      word >>>= 20;
      have -= 20;
    }
    const d = r & 1 ? -((r + 1) >> 1) : r >> 1;
    const up = row[x];
    const v = d + (first ? (x ? left : 0) : x ? left + up - corner : up);
    corner = up;
    row[x] = v;
    left = v;
    out[i] = v * mul + add;
    if (++x === stride) {
      x = 0;
      first = false;
    }
  }
  return out;
}

const MID = 63,
  FAR = 250;
export const PIECES = 64;
const PIECE = 128,
  RIM = 16;
const SHARE = Float64Array.from({ length: 33 }, (_, k) => {
  const f = k / 32;
  return f * f * (3 - 2 * f);
});
const CURVE = new Float64Array(32);
for (let k = 0; k < 8; k++) {
  const f = k / 8;
  CURVE.set(
    [
      f * (-0.5 + f * (1 - 0.5 * f)),
      1 + f * f * (1.5 * f - 2.5),
      f * (0.5 + f * (2 - 1.5 * f)),
      f * f * (0.5 * f - 0.5),
    ],
    k * 4,
  );
}

export function openGround({ top, info }: { top: GroundFile; info: GroundInfo }): Ground {
  const bytes = new Uint8Array((top.buffer ?? top) as ArrayBuffer, top.byteOffset ?? 0, top.byteLength);
  const grids = info.grids.map((g) => ({
    n: g.n,
    cell: g.cell,
    data: unpack(bytes, g.at, g.bytes, g.n * g.n, g.n, new Float32Array(g.n * g.n), g.step, g.min),
  }));
  const [A, B, C, D] = grids.map((g) => g.data),
    words: Words = (at, n, T) => new T(bytes.slice(at, at + n * T.BYTES_PER_ELEMENT).buffer);

  const R = info.rocks,
    across = R.n / R.block,
    S = R.block;
  const which = new Uint16Array((across + 1) * (across + 1));
  let count = 0;
  for (let i = 0; i < across * across; i++) {
    if ((bytes[R.map + (i >> 3)] >> (i & 7)) & 1) which[Math.floor(i / across) * (across + 1) + (i % across)] = ++count;
  }
  const rock = new Uint16Array((R.count + 1) * S * S),
    step = R.step;
  unpack(bytes, R.at, R.bytes, R.count * S * S, S, rock.subarray(S * S), 1, 0);

  const shift = words(info.pieces.at, PIECES * PIECES * 2, Int16Array);
  const FINE = 1 / 4000,
    relief = finer();
  function finer() {
    const out = new Int16Array(2048 * 2048),
      rows = new Float64Array(2048 * 4),
      line = new Float64Array(2048);
    let have = -9;
    const across = (row: number, to: number) => {
      for (let i = 0; i < 2048; i++) {
        const k = row * 1024 + 384 + (i >> 3),
          w = (i & 7) * 4;
        rows[to * 2048 + i] =
          B[k - 1] * CURVE[w] + B[k] * CURVE[w + 1] + B[k + 1] * CURVE[w + 2] + B[k + 2] * CURVE[w + 3];
      }
    };
    for (let j = 0; j < 2048; j++) {
      const row = 384 + (j >> 3),
        w = (j & 7) * 4;
      if (row !== have) {
        if (have < 0) for (let q = -1; q < 2; q++) across(row + q, (row + q) & 3);
        across(row + 2, (row + 2) & 3);
        have = row;
      }
      const a = ((row - 1) & 3) * 2048,
        b = (row & 3) * 2048,
        c = ((row + 1) & 3) * 2048,
        d = ((row + 2) & 3) * 2048;
      for (let i = 0; i < 2048; i++)
        line[i] =
          rows[a + i] * CURVE[w] + rows[b + i] * CURVE[w + 1] + rows[c + i] * CURVE[w + 2] + rows[d + i] * CURVE[w + 3];
      for (let i = 0, k = j * 2048; i < 2048; i++, k++) out[k] = Math.round((A[k] - line[i]) * 4000);
    }
    return out;
  }

  function grid(h: Float32Array, n: number, inv: number, x: number, z: number) {
    let fx = x * inv + n / 2,
      fz = z * inv + n / 2;
    fx = fx > 0 ? (fx < n - 1.001 ? fx : n - 1.001) : 0;
    fz = fz > 0 ? (fz < n - 1.001 ? fz : n - 1.001) : 0;
    const i = fx | 0,
      j = fz | 0,
      u = fx - i,
      v = fz - j,
      k = j * n + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v;
  }

  function fine(x: number, z: number) {
    const fx = x * 16 + 1024,
      fz = z * 16 + 1024,
      i = fx | 0,
      j = fz | 0,
      u = fx - i,
      v = fz - j,
      k = j * 2048 + i;
    if (u + v < 1) return A[k] + (A[k + 1] - A[k]) * u + (A[k + 2048] - A[k]) * v;
    const c = A[k + 2049];
    return c + (A[k + 2048] - c) * (1 - u) + (A[k + 1] - c) * (1 - v);
  }

  const laid = (piece: number, i: number, j: number) =>
    relief[(j + shift[piece * 2 + 1]) * 2048 + i + shift[piece * 2]];
  function point(i: number, j: number) {
    const a = i >> 3,
      b = (j >> 3) * 1024,
      u = (i & 7) * 4,
      v = (j & 7) * 4;
    const u0 = CURVE[u],
      u1 = CURVE[u + 1],
      u2 = CURVE[u + 2],
      u3 = CURVE[u + 3];
    let k = b - 1024 + a,
      h = (B[k - 1] * u0 + B[k] * u1 + B[k + 1] * u2 + B[k + 2] * u3) * CURVE[v];
    k += 1024;
    h += (B[k - 1] * u0 + B[k] * u1 + B[k + 1] * u2 + B[k + 2] * u3) * CURVE[v + 1];
    k += 1024;
    h += (B[k - 1] * u0 + B[k] * u1 + B[k + 1] * u2 + B[k + 2] * u3) * CURVE[v + 2];
    k += 1024;
    h += (B[k - 1] * u0 + B[k] * u1 + B[k + 1] * u2 + B[k + 2] * u3) * CURVE[v + 3];

    const own = (j >> 7) * PIECES + (i >> 7),
      fi = i & 127,
      fj = j & 127;
    let r = laid(own, i, j),
      side = 0,
      down = 0,
      wx = 1,
      wz = 1;
    if (fi < RIM) {
      side = -1;
      wx = SHARE[RIM + fi];
    } else if (fi > PIECE - RIM) {
      side = 1;
      wx = 1 - SHARE[fi - PIECE + RIM];
    }
    if (fj < RIM) {
      down = -PIECES;
      wz = SHARE[RIM + fj];
    } else if (fj > PIECE - RIM) {
      down = PIECES;
      wz = 1 - SHARE[fj - PIECE + RIM];
    }
    if (side !== 0) r = r * wx + laid(own + side, i, j) * (1 - wx);
    if (down !== 0) {
      let q = laid(own + down, i, j);
      if (side !== 0) q = q * wx + laid(own + down + side, i, j) * (1 - wx);
      r = r * wz + q * (1 - wz);
    }
    const x = i > 4096 ? i - 4096 : 4096 - i,
      z = j > 4096 ? j - 4096 : 4096 - j,
      m = (x > z ? x : z) / 16;
    if (m < 230) return h + r * FINE;
    if (m < 248) h += r * FINE * (m < 240 ? 1 : (248 - m) / 8);
    const t = m < FAR ? (m - 230) / 20 : 1;
    return h * (1 - t) + grid(C, 1024, 0.5, (i - 4096) / 16, (j - 4096) / 16) * t;
  }
  function outside(x: number, z: number) {
    const fx = x * 16 + 4096,
      fz = z * 16 + 4096,
      i = fx | 0,
      j = fz | 0,
      u = fx - i,
      v = fz - j;
    const a = point(i + 1, j),
      b = point(i, j + 1);
    if (u + v < 1) {
      const o = point(i, j);
      return o + (a - o) * u + (b - o) * v;
    }
    const c = point(i + 1, j + 1);
    return c + (b - c) * (1 - u) + (a - c) * (1 - v);
  }

  function base(x: number, z: number) {
    if (x > -MID && x < MID && z > -MID && z < MID) return fine(x, z);
    const ax = x < 0 ? -x : x,
      az = z < 0 ? -z : z,
      m = ax > az ? ax : az;
    if (m < FAR && ax + az < 1e3) return outside(x, z);
    if (m < 920) return grid(C, 1024, 0.5, x, z);
    if (m < 1000) {
      const t = (m - 920) / 80;
      return grid(C, 1024, 0.5, x, z) * (1 - t) + grid(D, 1024, 0.125, x, z) * t;
    }
    return grid(D, 1024, 0.125, x, z);
  }

  function rockAt(i: number, j: number) {
    const t = which[(j >> 5) * (across + 1) + (i >> 5)];
    return t === 0 ? 0 : rock[t * 1024 + (j & 31) * 32 + (i & 31)];
  }
  function middleStone(x: number, z: number) {
    if (!(x > -63.9 && x < 63.9 && z > -63.9 && z < 63.9)) return 0;
    const fx = x * 64 + 4096,
      fz = z * 64 + 4096,
      i = fx | 0,
      j = fz | 0;
    if (which[(j >> 5) * (across + 1) + (i >> 5)] === 0 && (i & 31) !== 31 && (j & 31) !== 31) return 0;
    const u = fx - i,
      v = fz - j;
    return (
      step *
      ((rockAt(i, j) * (1 - u) + rockAt(i + 1, j) * u) * (1 - v) +
        (rockAt(i, j + 1) * (1 - u) + rockAt(i + 1, j + 1) * u) * v)
    );
  }

  const stones = openStones(info.stones, bytes, words, base);
  function over(x: number, z: number, soil: number) {
    if (x > -60 && x < 60 && z > -60 && z < 60) return middleStone(x, z);
    const a = middleStone(x, z),
      b = stones.above(x, z, soil);
    return a > b ? a : b;
  }
  const stone = (x: number, z: number) => over(x, z, x > -60 && x < 60 && z > -60 && z < 60 ? 0 : base(x, z));
  const height = (x: number, z: number) => {
    const h = base(x, z);
    return h + over(x, z, h);
  };

  const way = (points: [number, number][]): Way => {
    const P = points.length;
    return (k, out = { x: 0, z: 0 }) => {
      const f = (k - Math.floor(k)) * P,
        i = Math.floor(f) % P,
        t = f - Math.floor(f);
      const p0 = points[(i + P - 1) % P],
        p1 = points[i],
        p2 = points[(i + 1) % P],
        p3 = points[(i + 2) % P];
      const at = (n: 0 | 1) =>
        0.5 *
        (2 * p1[n] +
          (p2[n] - p0[n]) * t +
          (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t +
          (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t * t * t);
      out.x = at(0);
      out.z = at(1);
      return out;
    };
  };
  const half = info.half,
    solids = info.solids.map(([x, z, r]) => ({ x, z, r }));
  const stands: Stand[] = [];
  for (const s of solids) {
    let g = stands.find((g) => Math.hypot(g.x - s.x, g.z - s.z) < 45);
    if (!g) stands.push((g = { x: s.x, z: s.z, r: 0, all: [] }));
    g.all.push(s);
    g.r = Math.max(g.r, Math.hypot(g.x - s.x, g.z - s.z) + s.r);
  }
  const room = (x: number, z: number) => {
    let best = 20;
    for (const g of stands) {
      if ((x - g.x) ** 2 + (z - g.z) ** 2 > (g.r + best) ** 2) continue;
      for (const s of g.all) {
        const d = Math.sqrt((x - s.x) ** 2 + (z - s.z) ** 2) - s.r;
        if (d < best) best = d;
      }
    }
    return best;
  };
  return {
    half,
    starts: info.starts,
    dip: info.dip,
    grids,
    pieces: { shift, relief, step: FINE },
    stones,
    height,
    base,
    stone,

    normal<P extends Point3>(x: number, z: number, out: P, radius = 0.05): P {
      const r = radius > 0.04 ? radius : 0.04,
        d = r * 0.7071;
      const e = height(x + r, z),
        w = height(x - r, z),
        s = height(x, z + r),
        n = height(x, z - r);
      const es = height(x + d, z + d),
        en = height(x + d, z - d),
        ws = height(x - d, z + d),
        wn = height(x - d, z - d);
      const gx = ((e - w) * r + (es + en - ws - wn) * d) / (4 * r * r),
        gz = ((s - n) * r + (es - en + ws - wn) * d) / (4 * r * r);
      const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
      out.x = -gx * l;
      out.y = l;
      out.z = -gz * l;
      return out;
    },

    path: way(info.path),
    roam: way(info.roam),
    places: info.places,
    solids,
    roads: info.roads.map((r) => r.map(([x, z]) => ({ x, z }))),
    push(p: Point, radius = 0.3) {
      let hit = false;
      for (let turn = 0, again = true; again && turn < 12; turn++) {
        again = false;
        for (const g of stands) {
          if ((p.x - g.x) ** 2 + (p.z - g.z) ** 2 > (g.r + radius) ** 2) continue;
          for (const s of g.all) {
            const dx = p.x - s.x,
              dz = p.z - s.z,
              r = s.r + radius,
              d = dx * dx + dz * dz;
            if (d >= r * r - 1e-6) continue;
            const l = Math.sqrt(d);
            hit = again = true;
            if (l > 1e-6) {
              p.x = s.x + (dx / l) * r;
              p.z = s.z + (dz / l) * r;
            } else p.x = s.x + r;
          }
        }
      }
      return hit;
    },
    room,
    free(p: Point, radius = 0.3) {
      if (room(p.x, p.z) >= radius) return false;
      const { x, z } = p;
      for (let d = 0.25; d < 60; d += 0.25)
        for (let i = 0; i < 32; i++) {
          const u = x + Math.sin(i * 0.19635) * d,
            v = z + Math.cos(i * 0.19635) * d;
          if (Math.max(Math.abs(u), Math.abs(v)) < half - 2 && room(u, v) >= radius) {
            p.x = u;
            p.z = v;
            return true;
          }
        }
      return false;
    },

    end(x: number, z: number, margin = 0) {
      const m = Math.max(Math.abs(x), Math.abs(z)) - (half - margin - 10);
      return m > 0 ? (m < 10 ? m / 10 : 1) : 0;
    },
    hold(p: Point, margin = 0) {
      const e = half - margin,
        x = p.x,
        z = p.z;
      p.x = Math.min(e, Math.max(-e, x));
      p.z = Math.min(e, Math.max(-e, z));
      return p.x !== x || p.z !== z;
    },
  };
}

function openStones(info: StonesInfo, bytes: Uint8Array, words: Words, base: (x: number, z: number) => number): Stones {
  const { count, cells, yaws, poses, wide } = info,
    per = words(info.per, cells * cells, Uint16Array),
    file = words(info.at, count * 3, Uint16Array);
  const X = new Float32Array(count),
    Y = new Float32Array(count),
    Z = new Float32Array(count),
    S = new Float32Array(count),
    K = new Uint8Array(count),
    W = new Uint8Array(count),
    T = new Uint8Array(count);
  const tops = info.tops.map((t) => ({
    n: t.n,
    reach: t.reach,
    data: unpack(bytes, t.at, t.bytes, t.n * t.n, t.n, new Uint16Array(t.n * t.n), 1, 0),
  }));
  const cos = Float64Array.from(
      { length: yaws },
      (_, i) => Math.round(Math.cos((i * 2 * Math.PI) / yaws) * 32768) / 32768,
    ),
    sin = Float64Array.from({ length: yaws }, (_, i) => Math.round(Math.sin((i * 2 * Math.PI) / yaws) * 32768) / 32768);
  const size = new Float64Array(256);
  size[0] = info.size[0];
  for (let i = 1; i < 256; i++) size[i] = size[i - 1] * info.size[1];
  for (let c = 0, i = 0; c < cells * cells; c++)
    for (let n = per[c]; n > 0; n--, i++) {
      const a = file[i * 3],
        b = file[i * 3 + 1],
        d = file[i * 3 + 2];
      X[i] = (c % cells) * 8 - 256 + (a & 1023) / 128;
      Z[i] = Math.floor(c / cells) * 8 - 256 + (b & 1023) / 128;
      W[i] = a >> 10;
      T[i] = ((b >> 10) & 3) + (b >> 12) * 4;
      K[i] = b >> 12;
      S[i] = size[d & 255];
      Y[i] = base(X[i], Z[i]) + S[i] * (((d >> 8) / 255) * info.deep[1] + info.deep[0]);
    }
  const N = 256,
    from = new Uint32Array(N * N + 1);
  const squares = (i: number, f: (k: number) => void) => {
    const r = tops[T[i]].reach * S[i],
      x0 = Math.max(0, Math.floor((X[i] - r) / 2) + N / 2),
      x1 = Math.min(N - 1, Math.floor((X[i] + r) / 2) + N / 2),
      z1 = Math.min(N - 1, Math.floor((Z[i] + r) / 2) + N / 2);
    for (let z = Math.max(0, Math.floor((Z[i] - r) / 2) + N / 2); z <= z1; z++)
      for (let x = x0; x <= x1; x++) f(z * N + x);
  };
  for (let i = 0; i < count; i++)
    squares(i, (k) => {
      from[k + 1]++;
    });
  for (let k = 0; k < N * N; k++) from[k + 1] += from[k];
  const ids = new Uint32Array(from[N * N]),
    at = from.slice(0, N * N);
  for (let i = 0; i < count; i++)
    squares(i, (k) => {
      ids[at[k]++] = i;
    });

  return {
    count,
    X,
    Y,
    Z,
    S,
    K,
    turn(i: number, out: number[]) {
      const [x, y, z, w] = poses[T[i] & 3],
        a = (W[i] * Math.PI) / yaws,
        s = Math.sin(a),
        c = Math.cos(a);
      out[0] = c * x + s * z;
      out[1] = c * y + s * w;
      out[2] = c * z - s * x;
      out[3] = c * w - s * y;
      return out;
    },
    above(x: number, z: number, soil: number) {
      if (!(x > -256 && x < 256 && z > -256 && z < 256)) return 0;
      const k = ((z + 256) >> 1) * N + ((x + 256) >> 1);
      let high = 0;
      for (let e = from[k], end = from[k + 1]; e < end; e++) {
        const i = ids[e],
          t = tops[T[i]],
          s = S[i],
          dx = x - X[i],
          dz = z - Z[i],
          r = t.reach * s;
        if (dx * dx + dz * dz > r * r) continue;
        const n = t.n,
          f = n / (2 * wide * s),
          c = cos[W[i]],
          q = sin[W[i]],
          u = (dx * c - dz * q) * f + n / 2,
          v = (dx * q + dz * c) * f + n / 2;
        if (!(u >= 0 && v >= 0 && u < n - 1 && v < n - 1)) continue;
        const a = u | 0,
          b = v | 0,
          g = u - a,
          h = v - b,
          o = b * n + a,
          d = t.data;
        const y =
          Y[i] +
          s *
            (((d[o] * (1 - g) + d[o + 1] * g) * (1 - h) + (d[o + n] * (1 - g) + d[o + n + 1] * g) * h) * info.step +
              info.low) -
          soil;
        if (y > high) high = y;
      }
      return high;
    },
  };
}
