import { GRIP, WRIST, SLEEVE } from '../../src/tool/shape.ts';
import type { Triple } from '../../src/pod/shape.ts';

export interface Feel {
  rubber: number;
  strap: number;
  crease: number;
}

export interface Glove {
  position: Float32Array<ArrayBuffer>;
  normal: Float32Array<ArrayBuffer>;
  tag: Uint8Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
}

interface Along {
  q: Triple;
  d: Triple;
  along: number;
  whole: number;
  part: number;
}

type Field = (p: Triple) => number;

const sub = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a: Triple, b: Triple, k = 1): Triple => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a: Triple) => Math.hypot(...a),
  unit = (a: Triple) => {
    const l = len(a);
    return a.map((v) => v / l) as Triple;
  },
  clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  smooth = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const down = unit(sub(GRIP.low, GRIP.top)),
  ahead: Triple = [0, down[2] * -1, down[1]],
  P = (a: number, b: number, c: number): Triple => [
    b,
    GRIP.top[1] + down[1] * a + ahead[1] * c,
    GRIP.top[2] + down[2] * a + ahead[2] * c,
  ];
const local = (p: Triple): Triple => {
  const q = sub(p, GRIP.top);
  return [dot(q, down), q[0], dot(q, ahead)];
};
const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number, z: number) => {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    f = (t: number) => t * t * (3 - 2 * t),
    a = f(x - X),
    b = f(y - Y),
    c = f(z - Z),
    m = (p: number, q: number, t: number) => p + (q - p) * t;
  return m(
    m(m(hash(X, Y, Z), hash(X + 1, Y, Z), a), m(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), a), b),
    m(m(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), a), m(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), a), b),
    c,
  );
};

const fingers = [0, 1, 2, 3].map((i) => {
  const a = 0.03 + 0.0262 * i,
    r = [0.0138, 0.014, 0.0136, 0.0126][i],
    k = P(a - 0.001, 0.0425 - 0.001 * i, -0.014 - 0.002 * i);
  return i === 0
    ? { r, points: [k, P(a - 0.001, 0.0375, 0.031), P(a, 0.0055, 0.0505), P(a + 0.001, -0.0195, 0.043)] }
    : {
        r,
        points: [k, P(a, 0.0355 - 0.0005 * i, 0.0275), P(a + 0.001, 0.0005, 0.0385), P(a + 0.001, -0.0275, 0.0215)],
      };
});
const thumb = {
  r: 0.015,
  points: [P(0.06, 0.034, -0.066), P(0.03, 0.009, -0.0435), P(0.0235, -0.0265, -0.0245), P(0.0215, -0.0315, 0.0075)],
  radii: [0.0205, 0.0172, 0.0156, 0.0138],
};
const wrist = add(WRIST.at, unit(WRIST.along), -0.03),
  heel = [P(0.036, 0.03, -0.036), P(0.098, 0.036, -0.052)];
const cuff = [add(WRIST.at, unit(WRIST.along), -0.062), add(WRIST.at, unit(WRIST.along), 0.004)];
function chain(p: Triple, points: Triple[], radii: number[], more?: Along) {
  let best = 1e9,
    along = 0,
    whole = 0,
    part = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i],
      d = sub(points[i + 1], a),
      l = len(d),
      t = clamp(dot(sub(p, a), d) / (l * l)),
      q = add(a, d, t),
      r = radii[i] + (radii[i + 1] - radii[i]) * t,
      e = len(sub(p, q)) - r;
    if (e < best) {
      along = whole + t * l;
      part = i;
      more && ((more.q = q), (more.d = d.map((v) => v / l) as Triple));
    }
    best = i ? melt(best, e, 0.005) : e;
    whole += l;
  }
  if (more) {
    more.along = along;
    more.whole = whole;
    more.part = part;
  }
  return best;
}
export function glove(p: Triple, o?: Feel): number {
  const q = local(p),
    m = {} as Along;
  let rubber = 0,
    crease = 0,
    d = 1e9;
  for (const [i, f] of fingers.entries()) {
    let e = chain(p, f.points, [f.r * 1.06, f.r, f.r * 0.96, f.r * 0.9], m);
    if (e > 0.03) {
      d = Math.min(d, e);
      continue;
    }
    let joint = 9,
      at = 0;
    for (let k = 0; k + 1 < f.points.length; k++) {
      if (k) joint = Math.min(joint, Math.abs(m.along - at));
      at += len(sub(f.points[k + 1], f.points[k]));
    }
    const back = dot(unit(sub(p, m.q)), unit(sub(m.q, P(q[0], 0, -0.004)))),
      fold = smooth(0.017, 0.006, joint) * smooth(-0.4, 0.4, back),
      w = 0.5 + 0.5 * Math.cos((m.along / 0.0056) * 6.2832);
    e += fold * (0.0014 * (1 - w) - 0.0004);
    crease = Math.max(crease, fold * (1 - w) * smooth(0.004, 0, Math.abs(e)));
    const tip = smooth(m.whole - 0.0225, m.whole - 0.0205, m.along);
    if (tip) {
      e -= 0.0011 * tip;
      if (Math.abs(e) < 0.004) rubber = Math.max(rubber, tip);
    }
    e -= 0.0006 * smooth(0.16, 0.05, Math.abs(back + 0.12)) * (1 - tip);
    d = i ? melt(d, e, i === 1 ? 0.0035 : 0.0025) : e;
  }
  let h = 1e9;
  for (const [i, f] of fingers.entries())
    h = melt(
      h,
      chain(
        p,
        [f.points[0], add(wrist, P(0.0095 * (i - 1.5), 0, 0), 1).map((v, k) => v - P(0, 0, 0)[k]) as Triple],
        [0.0152, 0.0215],
      ),
      0.014,
    );
  h = melt(h, chain(p, heel, [0.017, 0.019]), 0.016);
  h = melt(h, chain(p, cuff, [0.027, 0.0445]), 0.02);
  d = melt(d, h, 0.008);
  const t = {} as Along;
  let e = chain(p, thumb.points, thumb.radii, t);
  {
    let at = 0,
      joint = 9;
    for (let k = 0; k < 2; k++) {
      at += len(sub(thumb.points[k + 1], thumb.points[k]));
      joint = Math.min(joint, Math.abs(t.along - at));
    }
    const back = dot(unit(sub(p, t.q)), unit(sub(t.q, P(0.05, 0, 0)))),
      fold = smooth(0.018, 0.006, joint) * smooth(-0.5, 0.3, back),
      w = 0.5 + 0.5 * Math.cos((t.along / 0.006) * 6.2832);
    e += fold * (0.0015 * (1 - w) - 0.0004);
    if (Math.abs(e) < 0.004) crease = Math.max(crease, fold * (1 - w));
    const tip = smooth(t.whole - 0.0275, t.whole - 0.0253, t.along);
    e -= 0.0012 * tip;
    if (Math.abs(e) < 0.004) rubber = Math.max(rubber, tip);
    e -= 0.0006 * smooth(0.16, 0.05, Math.abs(back + 0.05)) * (1 - tip);
  }
  d = melt(d, e, 0.01);
  if (Math.abs(d) < 0.02) {
    const s = 62,
      n = noise(p[0] * s + 9, p[1] * s * 0.55, p[2] * s),
      n2 = noise(p[0] * 150, p[1] * 90, p[2] * 150 + 4),
      calm = 1 - 0.8 * rubber,
      near = smooth(-0.01, -0.06, q[2]);
    d += calm * (0.0032 * (n - 0.5) * (0.35 + 0.65 * near) + 0.0009 * (n2 - 0.5));
  }
  {
    const c = P(0.066, 0.046, -0.026),
      u = sub(p, c),
      a = dot(u, down),
      b = u[0],
      f = dot(u, ahead),
      edge = Math.hypot(Math.max(Math.abs(a) - 0.034, 0), Math.max(Math.abs(f) - 0.01, 0)) - 0.009;
    if (b > -0.02 && edge < 0.004) {
      const over = smooth(0.0018, -0.0014, edge),
        ribs = 0.0007 * smooth(-0.2, 0.5, Math.cos((a / 0.0262) * 6.2832));
      d -= over * (0.0024 + ribs);
      if (Math.abs(d) < 0.005) rubber = Math.max(rubber, over);
    }
  }
  {
    const inner = Math.max(Math.abs(q[1]) - GRIP.half, Math.abs(q[2]) - GRIP.deep);
    rubber = Math.max(rubber, smooth(0.0085, 0.006, inner));
  }
  let strap = 0;
  {
    const u = sub(p, add(WRIST.at, unit(WRIST.along), -0.043)),
      s = dot(u, unit(WRIST.along)),
      over = smooth(0.0126, 0.0098, Math.abs(s));
    if (over) {
      d -= 0.0021 * over;
      strap = over;
    }
  }
  {
    const r = 0.01,
      x = Math.abs(q[1]) - GRIP.half + r,
      z = Math.abs(q[2]) - GRIP.deep + r,
      stock = Math.hypot(Math.max(x, 0), Math.max(z, 0)) + Math.min(Math.max(x, z), 0) - r;
    d = Math.max(d, -stock - 0.0008);
  }
  d = Math.max(d, dot(sub(p, WRIST.at), unit(WRIST.along)) - 0.004);
  d = Math.max(d, p[1] + 0.0585);
  if (o) {
    o.rubber = rubber;
    o.strap = strap;
    o.crease = crease;
  }
  return d;
}
function nets(f: Field, lo: Triple, hi: Triple, step: number) {
  const n = lo.map((v, k) => Math.ceil((hi[k] - v) / step) + 1),
    [X, Y, Z] = n,
    v = new Float32Array(X * Y * Z),
    id = new Int32Array(X * Y * Z).fill(-1),
    at = (x: number, y: number, z: number) => (z * Y + y) * X + x,
    pos: number[] = [],
    idx: number[] = [];
  const B = 6;
  for (let z = 0; z < Z; z += B)
    for (let y = 0; y < Y; y += B)
      for (let x = 0; x < X; x += B) {
        const c = f([lo[0] + (x + B / 2) * step, lo[1] + (y + B / 2) * step, lo[2] + (z + B / 2) * step]),
          far = Math.abs(c) > step * B * 1.25 + 0.006;
        for (let k = z; k < Math.min(Z, z + B); k++)
          for (let j = y; j < Math.min(Y, y + B); j++)
            for (let i = x; i < Math.min(X, x + B); i++)
              v[at(i, j, k)] = far ? c : f([lo[0] + i * step, lo[1] + j * step, lo[2] + k * step]);
      }
  for (let z = 0; z + 1 < Z; z++)
    for (let y = 0; y + 1 < Y; y++)
      for (let x = 0; x + 1 < X; x++) {
        const c: number[] = [];
        for (let i = 0; i < 8; i++) c.push(v[at(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))]);
        const s = c.filter((q) => q < 0).length;
        if (!s || s === 8) continue;
        let px = 0,
          py = 0,
          pz = 0,
          m = 0;
        for (const [a, b] of [
          [0, 1],
          [2, 3],
          [4, 5],
          [6, 7],
          [0, 2],
          [1, 3],
          [4, 6],
          [5, 7],
          [0, 4],
          [1, 5],
          [2, 6],
          [3, 7],
        ]) {
          if (c[a] < 0 === c[b] < 0) continue;
          const t = c[a] / (c[a] - c[b]);
          px += (a & 1) + ((b & 1) - (a & 1)) * t;
          py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          m++;
        }
        id[at(x, y, z)] = pos.length / 3;
        pos.push(lo[0] + (x + px / m) * step, lo[1] + (y + py / m) * step, lo[2] + (z + pz / m) * step);
      }
  for (let z = 1; z + 1 < Z; z++)
    for (let y = 1; y + 1 < Y; y++)
      for (let x = 1; x + 1 < X; x++) {
        const a = v[at(x, y, z)] < 0;
        for (const [i, j, k, u, w] of [
          [1, 0, 0, [0, 1, 0], [0, 0, 1]],
          [0, 1, 0, [0, 0, 1], [1, 0, 0]],
          [0, 0, 1, [1, 0, 0], [0, 1, 0]],
        ] as const) {
          if (a === v[at(x + i, y + j, z + k)] < 0) continue;
          const g = (p: number, q: number) =>
              id[at(x - u[0] * p - w[0] * q, y - u[1] * p - w[1] * q, z - u[2] * p - w[2] * q)],
            A = g(0, 0),
            B2 = g(1, 0),
            C = g(1, 1),
            D = g(0, 1);
          if (Math.min(A, B2, C, D) < 0) continue;
          if (a) idx.push(A, B2, C, A, C, D);
          else idx.push(A, C, B2, A, D, C);
        }
      }
  return { pos, idx };
}
const slope = (f: Field, p: Triple, e = 0.0006) =>
  unit(
    [0, 1, 2].map((k) => {
      const a: Triple = [...p],
        b: Triple = [...p];
      a[k] += e;
      b[k] -= e;
      return f(a) - f(b);
    }) as Triple,
  );
export function buildGlove(step = 0.0017): Glove {
  const { pos, idx } = nets(glove, [-0.056, -0.215, -0.072], [0.118, -0.056, 0.134], step),
    N = pos.length / 3,
    normal = new Float32Array(N * 3),
    tag = new Uint8Array(N * 4),
    o = {} as Feel;
  for (let i = 0; i < N; i++) {
    let p: Triple = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    for (let k = 0; k < 2; k++) {
      const d = glove(p),
        g = slope(glove, p);
      p = add(p, g, -clamp(d, -step, step) * 0.8);
    }
    pos[i * 3] = p[0];
    pos[i * 3 + 1] = p[1];
    pos[i * 3 + 2] = p[2];
    const g = slope(glove, p);
    normal.set(g, i * 3);
    glove(p, o);
    tag[i * 4] = o.rubber * 255;
    tag[i * 4 + 1] = o.strap * 255;
    tag[i * 4 + 2] = clamp(o.crease * 0.5) * 255;
  }
  const a = unit(WRIST.along),
    u = unit([a[1], -a[0], 0]),
    w: Triple = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]],
    S = SLEEVE.rows,
    R = SLEEVE.columns,
    long = 0.34,
    from = pos.length / 3,
    P2 = [...pos],
    I = [...idx];
  const cloth = (s: number, t: number) => {
    const c = Math.cos(t),
      n = Math.sin(t),
      wide = 0.0455 + 0.0135 * smooth(0, 0.05, s) + 0.012 * smooth(0.05, 0.3, s),
      f1 = noise(c * 1.6 + 5, n * 1.6 + 5, s * 34),
      f2 = noise(c * 3.1 + 9, n * 3.1, s * 70 + c * 1.5),
      ridge = 1 - Math.abs(f1 * 2 - 1),
      grow = smooth(0, 0.03, s),
      r = wide + grow * (0.0105 * (Math.pow(ridge, 2) - 0.35) + 0.0035 * (f2 - 0.5));
    return add(add(add(WRIST.at, a, 0.01 + s), u, c * r), w, n * r - 0.02 * s);
  };
  const cn: number[] = [],
    ct: number[] = [];
  for (let i = 0; i <= S; i++)
    for (let j = 0; j <= R; j++) {
      const s = (long * i) / S,
        t = (j / R) * Math.PI * 2,
        e = 0.0012,
        p = cloth(s, t),
        x = sub(cloth(s + e, t), cloth(Math.max(0, s - e), t)),
        y = sub(cloth(s, t + 0.02), cloth(s, t - 0.02)),
        n = unit([y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]]),
        o2 = sub(p, add(add(WRIST.at, a, 0.01 + s), w, -0.02 * s));
      const k = dot(n, o2) < 0 ? -1 : 1;
      P2.push(...p);
      cn.push(n[0] * k, n[1] * k, n[2] * k);
      ct.push(0, 0, 0, 0);
    }
  for (let i = 0; i < S; i++)
    for (let j = 0; j < R; j++) {
      const k = from + i * (R + 1) + j;
      I.push(k, k + 1, k + R + 2, k, k + R + 2, k + R + 1);
    }
  const out = {
    position: new Float32Array(P2),
    normal: new Float32Array([...normal, ...cn]),
    tag: new Uint8Array([...tag, ...ct]),
    index: new Uint32Array(I),
  };
  for (let i = 0; i < out.index.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map((k) => out.index[i + k] * 3),
      A = out.position,
      n = out.normal,
      g = (k: number, j: number) => A[k + j];
    const ux = g(y, 0) - g(x, 0),
      uy = g(y, 1) - g(x, 1),
      uz = g(y, 2) - g(x, 2),
      vx = g(z, 0) - g(x, 0),
      vy = g(z, 1) - g(x, 1),
      vz = g(z, 2) - g(x, 2);
    if ((uy * vz - uz * vy) * n[x] + (uz * vx - ux * vz) * n[x + 1] + (ux * vy - uy * vx) * n[x + 2] < 0) {
      const s = out.index[i + 1];
      out.index[i + 1] = out.index[i + 2];
      out.index[i + 2] = s;
    }
  }
  return out;
}
