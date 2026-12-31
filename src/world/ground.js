// The ground as numbers: no page, no renderer, also runs in Node.
//
//   openGround({top, info})   top: public/world/top.bin as an ArrayBuffer, info: public/world/top.json parsed
//
// Four height grids lie inside each other (0.0625, 0.5, 2 and 8 m between points). The finest one covers the
// playable square. On top of it, half metre blocks hold how far the scanned rocks stand above the soil.

// Undoes `rice` in tools/world/bake.py: values foretold from three neighbours, in groups of 32.
function unpack(bytes, at, length, total, stride, out, mul, add) {
  const row = new Int32Array(stride);          // the row above, overwritten as we go
  const end = at + length;
  let word = 0, have = 0, p = at, left = 0, corner = 0, k = 0, first = true;
  for (let i = 0, x = 0; i < total; i++) {
    while (have <= 24) { word |= (p < end ? bytes[p] : 0) << have; p++; have += 8; }
    if ((i & 31) === 0) {
      k = word & 15; word >>>= 4; have -= 4;
      while (have <= 24) { word |= (p < end ? bytes[p] : 0) << have; p++; have += 8; }
    }
    let q = 0;
    while (q < 20 && word & 1) { word >>>= 1; have--; q++; }
    let r;
    if (q < 20) { word >>>= 1; have--; }
    while (have <= 24) { word |= (p < end ? bytes[p] : 0) << have; p++; have += 8; }
    if (q < 20) { r = (q << k) | (word & ((1 << k) - 1)); word >>>= k; have -= k; }
    else { r = word & 0xfffff; word >>>= 20; have -= 20; }
    const d = r & 1 ? -((r + 1) >> 1) : r >> 1;
    const up = row[x];
    const v = d + (first ? (x ? left : 0) : x ? left + up - corner : up);
    corner = up; row[x] = v; left = v;
    out[i] = v * mul + add;
    if (++x === stride) { x = 0; first = false; }
  }
  return out;
}

export function openGround({ top, info }) {
  const bytes = new Uint8Array(top.buffer ?? top, top.byteOffset ?? 0, top.byteLength);
  const grids = info.grids.map(g => ({
    n: g.n, cell: g.cell, data: unpack(bytes, g.at, g.bytes, g.n * g.n, g.n, new Float32Array(g.n * g.n), g.step, g.min),
  }));
  const [A, B, C, D] = grids.map(g => g.data);

  // Rocks: which tile a block holds, 0 for none.
  const R = info.rocks, across = R.n / R.block, S = R.block;
  const which = new Uint16Array((across + 1) * (across + 1));
  let count = 0;
  for (let i = 0; i < across * across; i++) {
    if (bytes[R.map + (i >> 3)] >> (i & 7) & 1) which[Math.floor(i / across) * (across + 1) + i % across] = ++count;
  }
  const rock = new Uint16Array((R.count + 1) * S * S), step = R.step;     // in steps of a millimetre
  unpack(bytes, R.at, R.bytes, R.count * S * S, S, rock.subarray(S * S), 1, 0);

  function grid(h, n, inv, x, z) {
    let fx = x * inv + n / 2, fz = z * inv + n / 2;
    fx = fx > 0 ? fx < n - 1.001 ? fx : n - 1.001 : 0;       // also turns NaN into 0
    fz = fz > 0 ? fz < n - 1.001 ? fz : n - 1.001 : 0;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + n] * (1 - u) + h[k + n + 1] * u) * v;
  }

  // The finest grid as the page draws it: two flat triangles in every cell, so a foot meets the picture exactly.
  function fine(x, z) {
    const fx = x * 16 + 1024, fz = z * 16 + 1024, i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * 2048 + i;
    if (u + v < 1) return A[k] + (A[k + 1] - A[k]) * u + (A[k + 2048] - A[k]) * v;
    const c = A[k + 2049];
    return c + (A[k + 2048] - c) * (1 - u) + (A[k + 1] - c) * (1 - v);
  }

  // The soil, without rocks: what the ground mesh draws. Near its rim each grid hands over to the next.
  function base(x, z) {
    if (x > -63 && x < 63 && z > -63 && z < 63) return fine(x, z);
    const ax = x < 0 ? -x : x, az = z < 0 ? -z : z, m = ax > az ? ax : az;
    if (m < 230) return grid(B, 1024, 2, x, z);
    if (m < 250) { const t = (m - 230) / 20; return grid(B, 1024, 2, x, z) * (1 - t) + grid(C, 1024, .5, x, z) * t; }
    if (m < 920) return grid(C, 1024, .5, x, z);
    if (m < 1000) { const t = (m - 920) / 80; return grid(C, 1024, .5, x, z) * (1 - t) + grid(D, 1024, .125, x, z) * t; }
    return grid(D, 1024, .125, x, z);
  }

  function rockAt(i, j) {
    const t = which[(j >> 5) * (across + 1) + (i >> 5)];
    return t === 0 ? 0 : rock[t * 1024 + (j & 31) * 32 + (i & 31)];
  }

  // How far a scanned rock stands above the soil here, 0 without one.
  function stone(x, z) {
    if (!(x > -63.9 && x < 63.9 && z > -63.9 && z < 63.9)) return 0;
    const fx = x * 64 + 4096, fz = z * 64 + 4096, i = fx | 0, j = fz | 0;
    if (which[(j >> 5) * (across + 1) + (i >> 5)] === 0 && (i & 31) !== 31 && (j & 31) !== 31) return 0;
    const u = fx - i, v = fz - j;
    return step * ((rockAt(i, j) * (1 - u) + rockAt(i + 1, j) * u) * (1 - v) + (rockAt(i, j + 1) * (1 - u) + rockAt(i + 1, j + 1) * u) * v);
  }

  const height = (x, z) => base(x, z) + stone(x, z);

  const path = info.path, P = path.length;
  return {
    half: info.half,
    starts: info.starts,
    dip: info.dip,
    grids,
    height,
    base,
    stone,

    // Unit normal of what a foot stands on, averaged over `radius`.
    normal(x, z, out, radius = .05) {
      const r = radius > .04 ? radius : .04, d = r * .7071;
      const e = height(x + r, z), w = height(x - r, z), s = height(x, z + r), n = height(x, z - r);
      const es = height(x + d, z + d), en = height(x + d, z - d), ws = height(x - d, z + d), wn = height(x - d, z - d);
      // Slope of the plane that fits the ring best.
      const gx = ((e - w) * r + (es + en - ws - wn) * d) / (4 * r * r), gz = ((s - n) * r + (es - en + ws - wn) * d) / (4 * r * r);
      const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
      out.x = -gx * l; out.y = l; out.z = -gz * l;
      return out;
    },

    // The closed walk, k 0..1 (wraps around).
    path(k, out = { x: 0, z: 0 }) {
      const f = (k - Math.floor(k)) * P, i = Math.floor(f) % P, t = f - Math.floor(f);
      const p0 = path[(i + P - 1) % P], p1 = path[i], p2 = path[(i + 1) % P], p3 = path[(i + 2) % P];
      const at = n => .5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t * t * t);
      out.x = at(0); out.z = at(1);
      return out;
    },
  };
}
