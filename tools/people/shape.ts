import { Matrix4, Quaternion as Q, Vector3 as V } from 'three';
import { AT, BIND, BONE, SOLE } from '../../src/people/plan.ts';
import { J, REST } from '../../src/people/body.ts';
import { HAND, WRIST_AT } from '../../src/people/hold.ts';
import { glove, type Feel } from '../pod/glove.ts';

export type Triple = [x: number, y: number, z: number];
export interface Mark {
  mat: number;
  paint: number;
  seam: number;
  toe?: number;
  shaft?: number;
}
export type Solid = (x: number, y: number, z: number, o?: Mark) => number;
type Shares = [bone: number, share: number][];
type Carry = (x: number, y: number, z: number) => Shares;
type Steps = [at: number, value: number][];
interface Extra {
  twin?: boolean;
  soft?: boolean;
  keep?: boolean;
  rough?: boolean;
  hides?: boolean;
  least?: (x: number, y: number, z: number) => number;
}
export interface Part extends Extra {
  name: string;
  band: number;
  mat: number;
  lo: Triple;
  hi: Triple;
  step: number;
  tris: Triple;
  d: Solid;
  bones: Carry;
}
type Frame = ReturnType<typeof frame>;
interface Finger {
  p: Triple[];
  r: number;
}
interface Tip {
  tip: number;
}

export const M = {
  cloth: 0,
  hard: 1,
  dark: 2,
  rubber: 3,
  metal: 4,
  glass: 5,
  strap: 6,
  lamp: 7,
  screen: 8,
  olive: 9,
  glove: 10,
};
const { abs, min, max, hypot, sqrt, cos, sin, exp, PI, atan2, floor } = Math;
const clamp = (x: number, a = 0, b = 1) => min(b, max(a, x)),
  smooth = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const melt = (a: number, b: number, k: number) => {
    const h = max(k - abs(a - b), 0) / k;
    return min(a, b) - h * h * k * 0.25;
  },
  cut = (a: number, b: number, k: number) => -melt(-a, b, k);
const box = (x: number, y: number, z: number, a: number, b: number, c: number, r: number) => {
  const i = abs(x) - a + r,
    j = abs(y) - b + r,
    k = abs(z) - c + r;
  return hypot(max(i, 0), max(j, 0), max(k, 0)) + min(max(i, j, k), 0) - r;
};
const flat = (x: number, y: number, a: number, b: number, r: number) => {
  const i = abs(x) - a + r,
    j = abs(y) - b + r;
  return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - r;
};
const egg = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k = hypot(x / a, y / b, z / c),
    m = hypot(x / a / a, y / b / b, z / c / c);
  return m < 1e-9 ? -min(a, b, c) : (k * (k - 1)) / m;
};
const tube = (r: number, h: number, R: number, H: number, e = 0.003) => {
  const i = r - R + e,
    j = abs(h) - H + e;
  return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - e;
};
const ring = (r: number, h: number, R: number, wide: number, thick: number, e = 0.002) => {
  const i = abs(r - R) - thick + e,
    j = abs(h) - wide + e;
  return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - e;
};
const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number, z: number) => {
  const X = floor(x),
    Y = floor(y),
    Z = floor(z),
    f = (t: number) => t * t * (3 - 2 * t),
    a = f(x - X),
    b = f(y - Y),
    c = f(z - Z);
  return lerp(
    lerp(lerp(hash(X, Y, Z), hash(X + 1, Y, Z), a), lerp(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), a), b),
    lerp(
      lerp(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), a),
      lerp(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), a),
      b,
    ),
    c,
  );
};
const strip = (d: number, e: number, t: number, r = 0.0028) => {
  const i = abs(d) - t + r,
    j = e + r;
  return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - r;
};
const seams = (...l: number[]) => {
  let m = 9,
    s = 1;
  for (const v of l) {
    m = min(m, abs(v));
    if (v < 0) s = -s;
  }
  return m * s;
};
const ridge = (v: number) => {
  const r = 1 - abs(2 * v - 1);
  return r * r * (3 - 2 * r);
};
const frame = (joint: V, along: V, front: V, by = 0) => {
  const y = along.clone().normalize(),
    z = front.clone().addScaledVector(y, -front.dot(y)).normalize(),
    x = new V().crossVectors(y, z),
    o = joint.clone().addScaledVector(y, by);
  return {
    o,
    x,
    y,
    z,
    in(p: number, q: number, r: number, out: Triple) {
      p -= o.x;
      q -= o.y;
      r -= o.z;
      out[0] = p * x.x + q * x.y + r * x.z;
      out[1] = p * y.x + q * y.y + r * y.z;
      out[2] = p * z.x + q * z.y + r * z.z;
      return out;
    },
  };
};
const L: Triple = [0, 0, 0],
  K: Triple = [0, 0, 0],
  at = (n: string) => AT[J[n]],
  ahead = new V(0, 0, 1);
const turned = (n: string, x: number, y: number, z: number) => new V(x, y, z).applyQuaternion(BIND.q[J[n]]);
const UP = frame(at('upperarm_l'), at('lowerarm_l').clone().sub(at('upperarm_l')), turned('upperarm_l', 0, 0, 1)),
  LOW = frame(at('lowerarm_l'), at('hand_l').clone().sub(at('lowerarm_l')), turned('lowerarm_l', 0, 0, 1));
const THIGH = frame(at('thigh_l'), at('calf_l').clone().sub(at('thigh_l')), ahead),
  SHIN = frame(at('calf_l'), at('foot_l').clone().sub(at('calf_l')), ahead);
const longU = at('upperarm_l').distanceTo(at('lowerarm_l')),
  longL = at('lowerarm_l').distanceTo(at('hand_l')),
  longT = at('thigh_l').distanceTo(at('calf_l')),
  longS = at('calf_l').distanceTo(at('foot_l'));
if (UP.x.x < 0 || THIGH.x.x < 0) for (const f of [UP, LOW, THIGH, SHIN]) if (f.x.x < 0) f.x.negate();

const along = (list: Steps) => (s: number) => {
  if (s <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++)
    if (s < list[i][0]) {
      const t = (s - list[i - 1][0]) / (list[i][0] - list[i - 1][0]);
      return lerp(list[i - 1][1], list[i][1], t * t * (3 - 2 * t));
    }
  return list.at(-1)![1];
};
const folds = (c: number, n: number, s: number, seed: number, tight = 1) => {
  const w = 0.022 * (noise(c * 1.3 + seed, n * 1.3, s * 9) - 0.5),
    a = ridge(noise(c * 1.15 + seed, n * 1.15 + 3, (s + w + 0.02 * c) * 21 * tight)),
    b = ridge(noise(c * 2.3 + seed + 7, n * 2.3, (s - w) * 41 * tight + c));
  return (a - 0.42) * 0.72 + (b - 0.42) * 0.28;
};
const slack = (c: number, n: number, s: number, seed: number) => noise(c * 1.7 + seed, n * 1.7 + 11, s * 11) - 0.5;

const thighR = along([
    [-0.05, 0.112],
    [0.04, 0.11],
    [0.16, 0.099],
    [0.3, 0.086],
    [0.4, 0.08],
    [0.47, 0.079],
  ]),
  shinR = along([
    [-0.06, 0.084],
    [0.03, 0.082],
    [0.1, 0.083],
    [0.2, 0.078],
    [0.3, 0.07],
    [0.38, 0.072],
    [0.46, 0.07],
  ]);
function leg(x: number, y: number, z: number, o?: Mark) {
  THIGH.in(x, y, z, L);
  const s = L[1],
    r = hypot(L[0], L[2]),
    c = L[0] / (r + 1e-6),
    n = L[2] / (r + 1e-6);
  SHIN.in(x, y, z, K);
  const t = K[1],
    R = hypot(K[0], K[2]),
    C = K[0] / (R + 1e-6),
    N = K[2] / (R + 1e-6);
  const knee = exp(-(((s - longT) / 0.085) ** 2)),
    kneeB = exp(-((t / 0.085) ** 2)),
    hip = exp(-(((s - 0.03) / 0.1) ** 2)),
    low = smooth(0.2, 0.36, t);
  let a = r - thighR(s) - 0.01 * smooth(-0.2, 0.8, n) * smooth(0.3, 0.1, s);
  if (a < 0.05)
    a -= (0.0085 + 0.015 * knee * (1 - 0.8 * n) + 0.014 * hip) * folds(c, n, s, 3) + 0.012 * slack(c, n, s, 5);
  a += 0.1 * smooth(1.06, 1.4, y) + 0.3 * smooth(1.3, 1.44, y);
  let b = R - shinR(t) - 0.008 * smooth(0.2, -0.9, N) * exp(-(((t - 0.12) / 0.09) ** 2));
  if (b < 0.05)
    b -= (0.0075 + 0.015 * kneeB * (1 - 0.8 * N) + 0.015 * low) * folds(C, N, t + 0.5, 4) + 0.01 * slack(C, N, t, 8);
  a = max(a, s - longT - 0.03);
  b = max(b, -t - 0.03);
  b = max(b, t - longS + 0.055);
  if (o) o.seam = s < longT ? L[2] : K[2];
  return melt(a, b, 0.03);
}
const girth = (y: number) => {
    const t = smooth(1.16, 1.42, y);
    return [lerp(0.152, 0.176, t), lerp(0.117, 0.132, t)];
  },
  rim = (x: number, y: number, z: number) => {
    const [w, deep] = girth(y);
    return flat(x, z + 0.016, w, deep, 0.08);
  };
function trunk(x: number, y: number, z: number, o?: Mark) {
  const hip = egg(x, y - 1.005, z + 0.045, 0.172, 0.145, 0.136),
    belly = egg(x, y - 1.13, z + 0.024, 0.176, 0.2, 0.132),
    chest = egg(x, y - 1.35, z + 0.018, 0.15, 0.185, 0.116);
  let d = melt(melt(hip, belly, 0.06), chest, 0.06);
  const l = leg(abs(x), y, z, o);
  if (d < 0.06) {
    const a = atan2(x, z + 0.02),
      c = cos(a),
      n = sin(a);
    d -=
      (0.01 + 0.014 * exp(-(((y - 1.1) / 0.07) ** 2))) * folds(c * 2.1, n * 2.1, y + 0.3, 21, 0.8) +
      0.012 * slack(c * 1.6, n * 1.6, y, 2);
  }
  d = melt(d, l, 0.05);
  if (y > 1.02 && y < 1.44)
    d = -melt(-d, -(rim(x, y, z) + 0.008 - 0.7 * max(0, 1.205 - y) - 1.5 * max(0, y - 1.34)), 0.02);
  if (o && y > 0.94) o.seam = z + 0.045;
  return d;
}
const upR = along([
    [-0.04, 0.07],
    [0.05, 0.069],
    [0.14, 0.062],
    [0.25, 0.058],
  ]),
  lowR = along([
    [-0.03, 0.058],
    [0.06, 0.058],
    [0.14, 0.053],
    [0.21, 0.046],
    [0.27, 0.044],
  ]);
function arm(x: number, y: number, z: number, o?: Mark) {
  UP.in(x, y, z, L);
  const s = L[1],
    r = hypot(L[0], L[2]),
    c = L[0] / (r + 1e-6),
    n = L[2] / (r + 1e-6);
  LOW.in(x, y, z, K);
  const t = K[1],
    R = hypot(K[0], K[2]),
    C = K[0] / (R + 1e-6),
    N = K[2] / (R + 1e-6);
  const elbow = exp(-(((s - longU) / 0.075) ** 2)),
    elbowB = exp(-((t / 0.075) ** 2));
  let a = r - upR(s);
  if (a < 0.04) a -= (0.007 + 0.012 * elbow * (1 + 0.8 * n)) * folds(c, n, s, 31, 1.25) + 0.009 * slack(c, n, s, 33);
  a = max(a, -s - 0.02, s - longU - 0.025);
  let b = R - lowR(t);
  if (b < 0.04)
    b -=
      (0.0065 + 0.012 * elbowB * (1 + 0.8 * N) + 0.005 * smooth(0.12, 0.2, t)) * folds(C, N, t + 0.5, 35, 1.25) +
      0.008 * slack(C, N, t, 37);
  b = max(b, -t - 0.025, t - longL + 0.03);
  if (o) {
    o.seam = s < longU ? L[2] : K[2];
    o.paint = s - 0.155;
  }
  return melt(a, b, 0.025);
}

const blend = (list: Shares): Shares => {
  const m = new Map<number, number>();
  let sum = 0;
  for (const [b, w] of list)
    if (w > 0.002) {
      m.set(b, (m.get(b) ?? 0) + w);
      sum += w;
    }
  return [...m]
    .map(([b, w]): Shares[number] => [b, w / sum])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
};
const joint = (s: number, wide: number, a: number, half: number, b: number, k = 1): Shares => {
  const w0 = 1 - smooth(-wide, 0, s),
    w1 = smooth(0, wide, s);
  return [
    [a, w0 * k],
    [half, (1 - w0 - w1) * k],
    [b, w1 * k],
  ];
};
const spine = (y: number): Shares => {
  const h = [
    [J.pelvis, 0.98],
    [J.spine_01, 1.115],
    [J.spine_02, 1.215],
    [J.spine_03, 1.33],
  ];
  for (let i = 1; i < 4; i++)
    if (y < h[i][1]) {
      const t = smooth(h[i - 1][1], h[i][1], y);
      return [
        [h[i - 1][0], 1 - t],
        [h[i][0], t],
      ];
    }
  return [[J.spine_03, 1]];
};
const only = (b: number) => {
    const l: Shares = [[b, 1]];
    return () => l;
  },
  side = (x: number, n: string) => BONE[n + (x < 0 ? '_r' : '_l')];
function legBones(x: number, y: number, z: number): Shares {
  const X = abs(x),
    S = SHIN.in(X, y, z, K)[1],
    T = THIGH.in(X, y, z, L)[1];
  if (S > longS - 0.16) return blend(joint(S - longS + 0.02, 0.07, side(x, 'calf'), side(x, 'ankle'), side(x, 'foot')));
  if (T > longT - 0.16)
    return blend(joint((T - longT + S) / 2, 0.085, side(x, 'thigh'), side(x, 'knee'), side(x, 'calf')));
  const middle = 1 - smooth(0.005, 0.06, X),
    s = T - 0.05 * middle - 0.02,
    leg = joint(s, 0.11, J.pelvis, side(x, 'hip'), side(x, 'thigh')),
    k = middle * (1 - smooth(0.1, 0.2, T)) * 0.8;
  return blend([
    ...leg.map(([b, w]): Shares[number] => [b, w * (1 - k)]),
    ...(y > 1.0 ? spine(y) : ([[J.pelvis, 1]] as Shares)).map(([b, w]): Shares[number] => [b, w * (k + 1e-3)]),
  ]);
}
const trunkBones = (x: number, y: number, z: number): Shares => {
  const t = smooth(0.97, 1.06, y);
  if (t <= 0) return legBones(x, y, z);
  const s = spine(y);
  if (t >= 1) {
    const u = smooth(1.1, 1.185, y);
    return blend([...s.map(([b, w]): Shares[number] => [b, w * (1 - u)]), [J.spine_03, u]]);
  }
  return blend([
    ...legBones(x, y, z).map(([b, w]): Shares[number] => [b, w * (1 - t)]),
    ...s.map(([b, w]): Shares[number] => [b, w * t]),
  ]);
};
function armBones(x: number, y: number, z: number): Shares {
  const X = abs(x),
    s = UP.in(X, y, z, L)[1],
    t = LOW.in(X, y, z, K)[1];
  if (s > longU - 0.14)
    return blend(joint((s - longU + t) / 2, 0.075, side(x, 'upperarm'), side(x, 'elbow'), side(x, 'lowerarm')));
  return blend(joint(s - 0.015, 0.07, side(x, 'clavicle'), side(x, 'shoulder'), side(x, 'upperarm')));
}

const BAND: Record<string, number> = {
  sleeve: 0.017,
  chest: 0.012,
  helmet: 0.0205,
  shoulder: 0.0085,
  forearm: 0.0065,
  shin: 0.007,
  pack: 0.014,
};
const parts: Part[] = [],
  part = (
    name: string,
    mat: number,
    lo: Triple,
    hi: Triple,
    step: number,
    tris: Triple,
    d: Solid,
    bones: number | Carry,
    more: Extra = {},
  ) =>
    parts.push({
      name,
      band: BAND[name] ?? 0,
      mat,
      lo,
      hi,
      step,
      tris,
      d,
      bones: Array.isArray(bones) || typeof bones === 'number' ? only(bones as number) : bones,
      ...more,
    });
const near = (f: Pick<Frame, 'o'>, r: number): [lo: Triple, hi: Triple] => {
  const o = f.o;
  return [
    [o.x - r, o.y - r, o.z - r],
    [o.x + r, o.y + r, o.z + r],
  ];
};
part(
  'trousers and waist',
  M.cloth,
  [-0.27, 0.13, -0.24],
  [0.27, 1.56, 0.18],
  0.0044,
  [10500, 3000, 700],
  trunk,
  trunkBones,
  { soft: true, least: (x, y, z) => 0.46 * smooth(0.02, -0.07, z) * smooth(0.9, 0.99, y) },
);
part('sleeve', M.cloth, [0.13, 0.96, -0.18], [0.5, 1.6, 0.14], 0.0038, [3900, 1100, 260], arm, armBones, {
  twin: true,
  soft: true,
  keep: true,
});

const chestBox = (x: number, y: number, z: number) => {
  const [w, deep] = girth(y),
    top = smooth(1.42, 1.6, y);
  return box(x, y - 1.365, z + 0.016, w - 0.055 * top * top, 0.2, deep - 0.035 * top, 0.085);
};
part(
  'chest',
  M.hard,
  [-0.22, 1.12, -0.19],
  [0.22, 1.6, 0.16],
  0.0036,
  [4200, 1300, 260],
  (x, y, z, o) => {
    let d = chestBox(x, y, z);
    const X = abs(x);
    {
      const e = hypot(X - 0.055 - 0.3 * max(0, 1.43 - y) * 0.2, 0) - 0.0;
      d -=
        0.006 * smooth(0.012, 0.0, abs(e) - 0.01) * smooth(1.5, 1.44, y) * smooth(1.18, 1.22, y) * smooth(0.0, 0.05, z);
    }
    {
      const i = abs(rim(x, y, z) - 0.001) - 0.0045,
        j = abs(y - 1.197) - 0.009;
      d = melt(d, hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - 0.003, 0.008);
    }
    UP.in(X, y, z, L);
    d = cut(d, hypot(L[0], L[2]) - 0.078, 0.01);
    d = cut(d, max(hypot(x, z + 0.012) - 0.098, 1.5 - y), 0.008);
    if (o) {
      o.seam = y - 1.262;
      o.paint = y - 1.225;
    }
    return d;
  },
  J.spine_03,
);
const HEAD = new V(0, 1.735, 0.004),
  neckY = 1.572;
part(
  'neck ring',
  M.metal,
  [-0.16, 1.53, -0.17],
  [0.16, 1.62, 0.15],
  0.0026,
  [1500, 420, 90],
  (x, y, z) => {
    const r = hypot(x, z + 0.01),
      h = y - neckY - 0.1 * -(z + 0.01) * 0.5;
    let d = ring(r, h, 0.124, 0.015, 0.0095);
    d = min(d, ring(r, h + 0.01, 0.131, 0.0055, 0.0085));
    const a = atan2(x, z),
      k = abs(((((a / (PI / 6)) % 1) + 1.5) % 1) - 0.5) * (PI / 6) * r;
    return min(d, box(k, h - 0.002, r - 0.137, 0.009, 0.0075, 0.006, 0.002));
  },
  J.spine_03,
);
part(
  'neck cloth',
  M.rubber,
  [-0.15, 1.5, -0.16],
  [0.15, 1.66, 0.15],
  0.0036,
  [700, 200, 0],
  (x, y, z) => {
    const r = hypot(x, z + 0.008);
    return max(abs(r - 0.11 - 0.003 * cos(((y - 1.57) / 0.014) * PI * 2)) - 0.005, abs(y - 1.585) - 0.055);
  },
  'neck' in BONE ? BONE.neck : J.neck_01,
);
const shell = (x: number, y: number, z: number) => {
  const Y = y - HEAD.y,
    Z = z - HEAD.z,
    low = smooth(-0.05, -0.16, Y);
  return melt(egg(x, Y, Z, 0.149, 0.166, 0.168), egg(x, Y + 0.1, Z + 0.004, 0.136, 0.075, 0.148), 0.05) + low * 0.002;
};
const opening = (x: number, y: number, z: number) => {
  const X = abs(x),
    Y = y - HEAD.y,
    Z = z - HEAD.z,
    a = atan2(X, Z + 0.02),
    b = atan2(Y, hypot(X, Z + 0.02));
  return flat(a * 0.165, (b + 0.02 + 0.06 * a * a) * 0.165, 0.212, 0.098 - 0.012 * a, 0.07);
};
part(
  'helmet',
  M.hard,
  [-0.18, 1.55, -0.19],
  [0.18, 1.92, 0.2],
  0.003,
  [5200, 1500, 260],
  (x, y, z, o) => {
    const e = opening(x, y, z);
    let d = shell(x, y, z);
    d -= 0.01 * smooth(0.024, 0.006, abs(e - 0.004)) * (y > HEAD.y + 0.02 ? 1.35 : 0.8);
    d = max(d, -(shell(x, y, z) + 0.012));
    d = cut(d, max(e, -(z - HEAD.z + 0.02)), 0.005);
    d = max(d, neckY + 0.006 - y);
    {
      const X = abs(x),
        r = max(egg(x, y - HEAD.y, z - HEAD.z, 0.157, 0.1755, 0.178), X - 0.026, 0.035 - (y - HEAD.y), z - 0.07);
      d = melt(d, r, 0.01);
    }
    if (o) {
      o.paint = x;
      o.seam = seams(z + 0.055 + (y - HEAD.y) * 0.2, y - HEAD.y + 0.112);
    }
    return d;
  },
  J.Head,
);
part(
  'visor rim',
  M.rubber,
  [-0.18, 1.6, -0.06],
  [0.18, 1.88, 0.2],
  0.0027,
  [1300, 380, 0],
  (x, y, z) => {
    const e = opening(x, y, z),
      d = shell(x, y, z);
    return z < HEAD.z - 0.05 ? 0.05 : hypot(e + 0.002, d - 0.0035) - 0.0056;
  },
  J.Head,
);
part(
  'visor',
  M.glass,
  [-0.18, 1.59, -0.06],
  [0.18, 1.88, 0.2],
  0.0042,
  [2200, 700, 160],
  (x, y, z) => {
    const Y = y - HEAD.y,
      Z = z - HEAD.z;
    return max(egg(x, Y, Z, 0.1475, 0.1645, 0.169), opening(x, y, z) - 0.008, 0.01 - Z);
  },
  J.Head,
);
part(
  'ear',
  M.dark,
  [0.11, 1.67, -0.1],
  [0.2, 1.82, 0.06],
  0.0024,
  [900, 260, 40],
  (x, y, z) => {
    const Y = y - HEAD.y + 0.004,
      Z = z + 0.03;
    let d = tube(hypot(Y, Z), x - 0.148, 0.038, 0.02, 0.006);
    d = cut(d, tube(hypot(Y, Z), x - 0.172, 0.022, 0.008, 0.002), 0.002);
    d = min(d, box(x - 0.15, Y - 0.055, Z - 0.022, 0.013, 0.017, 0.034, 0.006));
    return d;
  },
  J.Head,
  { twin: true },
);
part(
  'lamp',
  M.lamp,
  [0.12, 1.75, -0.01],
  [0.18, 1.82, 0.05],
  0.0022,
  [220, 60, 0],
  (x, y, z) => {
    const Y = y - HEAD.y - 0.051,
      Z = z + 0.008 - 0.034;
    return tube(hypot(x - 0.15, Y), Z + 0.012, 0.01, 0.014, 0.002);
  },
  J.Head,
  { twin: true },
);
part(
  'shoulder',
  M.hard,
  [0.1, 1.36, -0.19],
  [0.34, 1.64, 0.1],
  0.0028,
  [2200, 640, 120],
  (x, y, z, o) => {
    UP.in(x, y, z, L);
    const s = L[1],
      q = egg(L[0] - 0.002, s - 0.03, L[2], 0.094, 0.116, 0.094);
    let d = max(abs(q) - 0.0055, s - 0.098 - (0.012 * L[0]) / 0.1, -(L[0] + 0.03 + 0.55 * s));
    d = cut(d, x - 0.118, 0.004);
    if (o) {
      o.paint = s - 0.066;
      o.seam = s - 0.046;
    }
    return d - 0.0012;
  },
  () => [[BONE.shoulder_l, 1]],
  { twin: true },
);
part(
  'shoulder lining',
  M.rubber,
  [0.08, 1.36, -0.18],
  [0.34, 1.62, 0.1],
  0.004,
  [900, 260, 60],
  (x, y, z) => {
    UP.in(x, y, z, L);
    const s = L[1];
    return max(
      egg(L[0] - 0.002, s - 0.026, L[2], 0.0865, 0.106, 0.0865),
      s - 0.08 - 0.0025 * cos((hypot(L[0], L[2]) / 0.011) * PI * 2),
      0.118 - x,
    );
  },
  () => [[BONE.shoulder_l, 1]],
  { twin: true, soft: true, keep: true },
);
part(
  'shoulder bellows',
  M.rubber,
  [0.08, 1.34, -0.17],
  [0.3, 1.62, 0.08],
  0.0034,
  [1300, 360, 60],
  (x, y, z) => {
    UP.in(x, y, z, L);
    const s = L[1],
      r = hypot(L[0], L[2]);
    return max(abs(r - 0.076 - 0.0042 * cos((s / 0.0165) * PI * 2)) - 0.006, abs(s - 0.02) - 0.052, 0.122 - x);
  },
  armBones,
  { twin: true, soft: true, keep: true },
);
part(
  'arm ring',
  M.metal,
  [0.17, 1.28, -0.16],
  [0.36, 1.46, 0.07],
  0.0025,
  [900, 240, 0],
  (x, y, z) => {
    UP.in(x, y, z, L);
    const s = L[1] - 0.108,
      r = hypot(L[0], L[2]);
    return min(ring(r, s, 0.0675, 0.0065, 0.0055), ring(r, s, 0.0705, 0.0025, 0.005));
  },
  only(BONE.upperarm_l),
  { twin: true, keep: true },
);
part(
  'elbow',
  M.hard,
  [0.22, 1.14, -0.2],
  [0.44, 1.4, 0.06],
  0.0028,
  [1000, 300, 60],
  (x, y, z, o) => {
    UP.in(x, y, z, L);
    LOW.in(x, y, z, K);
    const s = (L[1] - longU + K[1]) / 2,
      u = (L[0] + K[0]) / 2,
      v = -(L[2] + K[2]) / 2,
      q = egg(u - 0.002, s, v - 0.004, 0.066, 0.08, 0.072);
    const d = max(abs(q) - 0.005, 0.022 - v + 6 * s * s, abs(s) - 0.058);
    if (o) {
      o.seam = abs(s) - 0.036;
    }
    return d - 0.001;
  },
  () => [[BONE.elbow_l, 1]],
  { twin: true },
);
part(
  'forearm',
  M.hard,
  [0.28, 1.0, -0.16],
  [0.5, 1.26, 0.08],
  0.0027,
  [1500, 430, 90],
  (x, y, z, o) => {
    LOW.in(x, y, z, K);
    const s = K[1] - 0.152,
      r = hypot(K[0], K[2]),
      R = 0.0565 - 0.03 * s;
    let d = max(abs(r - R) - 0.005, abs(s) - 0.052 + 0.01 * smooth(0.2, -1, K[0] / r));
    d = min(d, box(K[0] - 0.061, s, K[2], 0.007, 0.036, 0.024, 0.005));
    if (o) {
      o.paint = s + 0.03;
      o.seam = K[2];
    }
    return d;
  },
  J.lowerarm_l,
  { twin: true },
);
part(
  'wrist ring',
  M.metal,
  [0.36, 0.98, -0.14],
  [0.5, 1.12, 0.06],
  0.0022,
  [900, 260, 40],
  (x, y, z) => {
    LOW.in(x, y, z, K);
    const s = K[1] - longL + 0.03,
      r = hypot(K[0], K[2]);
    const d = min(ring(r, s, 0.046, 0.013, 0.0062), ring(r, s - 0.002, 0.05, 0.0055, 0.005));
    const a = atan2(K[0], K[2]),
      k = abs(((((a / (PI / 3)) % 1) + 1.5) % 1) - 0.5) * (PI / 3) * r;
    return min(d, box(k, s + 0.006, r - 0.053, 0.008, 0.004, 0.004, 0.0015));
  },
  J.lowerarm_l,
  { twin: true },
);
const HOME = new Q().copy(BIND.q[J.hand_r]),
  toRest = HOME.clone().invert(),
  HR = at('hand_r'),
  T = new Matrix4()
    .compose(WRIST_AT, HAND.clone().multiply(toRest), new V(1, 1, 1))
    .multiply(new Matrix4().makeTranslation(-HR.x, -HR.y, -HR.z)),
  E = T.elements,
  back = T.clone().invert();
const tool = (x: number, y: number, z: number, o: Triple) => {
  o[0] = E[0] * x + E[4] * y + E[8] * z + E[12];
  o[1] = E[1] * x + E[5] * y + E[9] * z + E[13];
  o[2] = E[2] * x + E[6] * y + E[10] * z + E[14];
  return o;
};
const spread = (lo: Triple, hi: Triple): [lo: Triple, hi: Triple] => {
  const a: Triple = [9, 9, 9],
    b: Triple = [-9, -9, -9],
    v = new V();
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? lo[0] : hi[0], i & 2 ? lo[1] : hi[1], i & 4 ? lo[2] : hi[2]).applyMatrix4(back);
    v.toArray().forEach((c, k) => {
      a[k] = min(a[k], c - 0.004);
      b[k] = max(b[k], c + 0.004);
    });
  }
  return [a, b];
};
{
  const [lo, hi] = spread([-0.056, -0.215, -0.072], [0.118, -0.056, 0.134]),
    g = {} as Feel,
    p: Triple = [0, 0, 0];
  part(
    'right glove',
    M.glove,
    lo,
    hi,
    0.0026,
    [4200, 1000, 180],
    (x, y, z, o) => {
      tool(x, y, z, p);
      if (!o) return glove(p);
      const d = glove(p, g);
      o.seam = 0.05;
      o.mat = g.rubber > 0.5 ? M.rubber : g.strap > 0.5 ? M.strap : M.glove;
      return d;
    },
    J.hand_r,
    { rough: true },
  );
}
{
  const H = frame(at('hand_l'), turned('hand_l', 1, 0, 0), turned('hand_l', 0, 0, 1));
  if (H.x.x < 0) H.x.negate();
  const F = [
    [0.034, 0.0135, 0.98],
    [0.01, 0.014, 1.05],
    [-0.014, 0.0135, 0.98],
    [-0.037, 0.0122, 0.82],
  ].map(([z, r, l], i) => {
    const p: Triple[] = [[0.003, 0.088 - 0.004 * i * (i > 1 ? 1 : 0), z]],
      bend = [0.3 + 0.05 * i, 0.78 + 0.06 * i, 1.2 + 0.06 * i],
      seg = [0.04, 0.029, 0.024];
    for (let k = 0; k < 3; k++) {
      const a = bend[k],
        q = p[k];
      p.push([q[0] - sin(a) * seg[k] * l, q[1] + cos(a) * seg[k] * l, q[2] * (1 - 0.05 * k)]);
    }
    return { p, r };
  });
  const TH: Finger = {
    p: [
      [-0.004, 0.02, 0.03],
      [-0.018, 0.052, 0.052],
      [-0.03, 0.08, 0.058],
      [-0.038, 0.102, 0.052],
    ],
    r: 0.015,
  };
  const chain = (x: number, y: number, z: number, f: Finger, o: Tip) => {
    let best = 9;
    f.p.slice(1).forEach((b, i) => {
      const a = f.p[i],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2],
        l2 = dx * dx + dy * dy + dz * dz,
        t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2),
        r = f.r * (1.05 - 0.05 * (i + t)),
        e = hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - r;
      if (e < best) {
        o.tip = i + t;
      }
      best = i ? melt(best, e, 0.005) : e;
    });
    const j = o.tip % 1;
    return (
      best + 0.0011 * cos(o.tip * PI * 5) * smooth(0.35, 0.0, min(j, 1 - j)) * (o.tip > 0.5 && o.tip < 2.6 ? 1 : 0)
    );
  };
  const t = {} as Tip;
  part(
    'left glove',
    M.glove,
    ...near({ o: H.o.clone().addScaledVector(H.y, 0.075) }, 0.125),
    0.0025,
    [3600, 900, 170],
    (x, y, z, o) => {
      H.in(x, y, z, L);
      const [a, s, c] = L;
      let d = box(a - 0.001, s - 0.052, c, 0.0215, 0.05, 0.049 - 0.06 * max(0, 0.04 - s), 0.02),
        tip = 0;
      d = melt(d, hypot(a / 0.8, c) - 0.04 - 0.002 * cos(s * 500) + 5 * max(0, abs(s - 0.002) - 0.024), 0.016);
      for (const f of F) {
        const e = chain(a, s, c, f, t);
        if (e < d + 0.002 && t.tip > 2.25) tip = 1;
        d = melt(d, e, 0.005);
      }
      {
        const e = chain(a, s, c, TH, t);
        if (e < d + 0.002 && t.tip > 2.2) tip = 1;
        d = melt(d, e, 0.012);
      }
      const guard = box(a - 0.024, s - 0.082, c + 0.001, 0.006, 0.017, 0.047, 0.005);
      d = min(d, guard);
      if (abs(d) < 0.02) d += 0.0024 * (noise(x * 62, y * 62, z * 62) - 0.5) * (tip ? 0.2 : 1);
      if (o) {
        o.seam = 0.05;
        o.mat =
          tip || guard < 0.002 || (a < -0.017 && s > 0.03) ? M.rubber : abs(s - 0.012) < 0.009 ? M.strap : M.glove;
      }
      return d;
    },
    J.hand_l,
    { rough: true },
  );
}
{
  const p: Triple = [0, 0, 0],
    [lo, hi] = spread([-0.09, -0.2, -0.115], [0.09, 0.085, 0.055]);
  part(
    'scanner',
    M.olive,
    lo,
    hi,
    0.0026,
    [3000, 700, 130],
    (x, y, z, o) => {
      const [a, b, c] = tool(x, y, z, p);
      let m = M.olive,
        d = box(a, b, c + 0.004, 0.0765, 0.0575, 0.0335, 0.01);
      const t = (e: number, k: number) => {
        if (e < d) {
          d = e;
          m = k;
        }
      };
      t(box(abs(a) - 0.067, abs(b) - 0.048, c + 0.004, 0.0125, 0.0125, 0.0365, 0.006), M.rubber);
      d = cut(d, box(a, b - 0.008, c - 0.036, 0.0535, 0.0355, 0.012, 0.002), 0.001);
      if (box(a, b - 0.008, c - 0.024, 0.054, 0.036, 0.0035, 0.001) < 0.002) m = M.screen;
      t(
        max(
          box(a, b - 0.01, c - 0.037, 0.066, 0.047, 0.012, 0.006),
          -box(a, b - 0.006, c - 0.037, 0.062, 0.043, 0.02, 0.004),
        ),
        M.dark,
      );
      t(
        max(
          tube(hypot(a - 0.026, b - 0.012), c + 0.07, 0.0285, 0.036),
          -tube(hypot(a - 0.026, b - 0.012), c + 0.105, 0.0225, 0.018),
        ),
        M.dark,
      );
      if (hypot(a - 0.026, b - 0.012) < 0.0215 && c < -0.075) m = M.screen;
      t(tube(hypot(a + 0.034, b - 0.018), c + 0.048, 0.0155, 0.016), M.dark);
      t(box(a + 0.012, b - 0.062, c + 0.018, 0.03, 0.006, 0.0085, 0.002), M.metal);
      t(tube(hypot(a - 0.052, c + 0.022), b - 0.066, 0.0068, 0.011), M.dark);
      {
        const g = [0, -0.054, -0.008],
          h = [0, -0.176, 0.022],
          s = clamp(((b - g[1]) * (h[1] - g[1]) + (c - g[2]) * (h[2] - g[2])) / 0.015784),
          yy = g[1] + (h[1] - g[1]) * s,
          zz = g[2] + (h[2] - g[2]) * s;
        t(hypot(max(flat(a, c - zz, 0.0165, 0.0225, 0.01), 0), max(abs(b - yy) - 0.004, 0)) - 0.0005, M.rubber);
      }
      if (o) {
        o.mat = m;
        o.seam = c;
      }
      return d;
    },
    BONE.tool,
    { rough: true },
  );
}
part(
  'belt',
  M.strap,
  [-0.29, 1.0, -0.25],
  [0.29, 1.09, 0.18],
  0.003,
  [1700, 460, 90],
  (x, y, z) => {
    const d = trunk(x, y, z),
      h = y - 1.046;
    return hypot(max(abs(d - 0.003) - 0.0028, 0), max(abs(h) - 0.019, 0)) - 0.0012;
  },
  trunkBones,
  { soft: true },
);
part(
  'buckle',
  M.metal,
  [-0.05, 1.01, 0.02],
  [0.05, 1.09, 0.16],
  0.0022,
  [300, 90, 0],
  (x, y, z) => {
    const d = trunk(x, y, z);
    return max(
      abs(d - 0.006) - 0.0048,
      flat(x, y - 1.046, 0.029, 0.023, 0.005),
      0.002 - flat(x, y - 1.046, 0.017, 0.012, 0.003),
      -z,
    );
  },
  trunkBones,
);
part(
  'pouch',
  M.cloth,
  [0.14, 0.9, -0.15],
  [0.3, 1.08, 0.06],
  0.003,
  [1100, 320, 70],
  (x, y, z, o) => {
    const u = x - 0.222,
      c = z + 0.045;
    let d = box(u, y - 0.985, c, 0.028, 0.058, 0.056, 0.014) - 0.003 * (noise(x * 40, y * 40, z * 40) - 0.5);
    d = min(d, box(u - 0.003, y - 1.022, c, 0.027, 0.024, 0.058, 0.01));
    if (o) o.seam = seams(y - 0.998, abs(c) - 0.046);
    return d;
  },
  (x, y, z) => trunkBones(0.175, y, z),
  { twin: true },
);
part(
  'knee',
  M.hard,
  [0.02, 0.42, -0.03],
  [0.23, 0.72, 0.13],
  0.0029,
  [1500, 430, 90],
  (x, y, z, o) => {
    SHIN.in(x, y, z, K);
    THIGH.in(x, y, z, L);
    const s = K[1] * 0.6 + (L[1] - longT) * 0.4,
      u = K[0],
      v = K[2];
    const q = egg(u, s, v - 0.01, 0.084, 0.108, 0.102);
    const d = max(abs(q) - 0.006, 0.03 - v + 1.6 * s * s, abs(s) - 0.088);
    if (o) {
      o.seam = abs(s) - 0.062;
    }
    return d - 0.001;
  },
  () => [[BONE.knee_l, 1]],
  { twin: true },
);
part(
  'knee cushion',
  M.cloth,
  [0.02, 0.42, -0.05],
  [0.23, 0.72, 0.13],
  0.004,
  [500, 150, 30],
  (x, y, z) => {
    SHIN.in(x, y, z, K);
    THIGH.in(x, y, z, L);
    const s = K[1] * 0.6 + (L[1] - longT) * 0.4,
      u = K[0],
      v = K[2];
    return max(
      egg(u, s, v - 0.01, 0.084, 0.108, 0.102) + 0.004,
      -melt(0.092 - abs(s), v + 0.012, 0.03) - 0.003 * cos((s / 0.03) * PI * 2),
    );
  },
  () => [[BONE.knee_l, 1]],
  { twin: true, soft: true, keep: true, least: () => 0.45 },
);
part(
  'knee pad',
  M.rubber,
  [0.05, 0.46, 0.02],
  [0.19, 0.67, 0.13],
  0.0024,
  [900, 240, 40],
  (x, y, z) => {
    SHIN.in(x, y, z, K);
    THIGH.in(x, y, z, L);
    const s = K[1] * 0.6 + (L[1] - longT) * 0.4,
      u = K[0],
      v = K[2],
      q = egg(u, s, v - 0.01, 0.084, 0.108, 0.102),
      rib = smooth(-0.5, 0.3, cos((s / 0.0165) * PI * 2));
    return max(
      abs(q - 0.006) - 0.0045 - 0.003 * rib,
      flat(u, s, 0.037 - 0.01 * smooth(0.02, 0.05, abs(s)), 0.05, 0.014),
      -v,
    );
  },
  () => [[BONE.knee_l, 1]],
  { twin: true },
);
part(
  'shin',
  M.hard,
  [0.02, 0.2, -0.06],
  [0.23, 0.47, 0.12],
  0.0029,
  [1500, 430, 90],
  (x, y, z, o) => {
    SHIN.in(x, y, z, K);
    const s = K[1] - 0.225,
      r = hypot(K[0], K[2] * 1.0),
      R = 0.0885 - 0.055 * s;
    const d = max(
      abs(r - R - 0.004 * smooth(0.02, 0.0, abs(K[0]) - 0.008)) - 0.0052,
      abs(s) - 0.098 + (0.5 * K[0] * K[0]) / 0.1,
      0.014 - K[2],
    );
    if (o) {
      o.paint = s + 0.07;
      o.seam = s - 0.055;
    }
    return d;
  },
  J.calf_l,
  { twin: true },
);
part(
  'leg straps',
  M.strap,
  [0.01, 0.24, -0.16],
  [0.24, 0.7, 0.09],
  0.0032,
  [900, 260, 0],
  (x, y, z) => {
    const d = leg(x, y, z),
      s = K[1];
    return hypot(max(abs(d - 0.002) - 0.0022, 0), max(min(abs(s - 0.172), abs(s - 0.278)) - 0.0095, 0)) - 0.001;
  },
  J.calf_l,
  { twin: true, soft: true },
);
const FOOT = at('foot_l'),
  HX = FOOT.x,
  FY = FOOT.y - REST[J.foot_l].y,
  soleW = (z: number) => {
    const t = z;
    return t < 0.02
      ? lerp(0.046, 0.05, smooth(-0.09, 0.02, t)) * (t < -0.045 ? sqrt(max(0, 1 - ((-0.045 - t) / 0.054) ** 2)) : 1)
      : t < 0.15
        ? lerp(0.05, 0.058, smooth(0.02, 0.14, t))
        : 0.058 * sqrt(max(0.0, 1 - ((t - 0.15) / 0.1) ** 2));
  };
const footBones = (x: number, y: number, z: number) => {
  const t = smooth(0.1, 0.185, z - FOOT.z + 0.25 * max(0, y - 0.02));
  return blend([
    [J.foot_l, 1 - t],
    [J.ball_l, t],
  ]);
};
const under = (z: number) => -0.022 + 0.034 * smooth(-0.052, -0.096, z) + 0.03 * smooth(0.185, 0.256, z);
part(
  'sole',
  M.rubber,
  [0.03, -0.04, -0.2],
  [0.21, 0.1, 0.2],
  0.0028,
  [2200, 520, 120],
  (x, y, z) => {
    y -= FY;
    const u = x - HX,
      c = z - FOOT.z,
      w = soleW(c),
      e = max(abs(u - 0.004 * smooth(0.05, 0.15, c)) - w, c - 0.249, -0.097 - c),
      low = under(c),
      lug =
        0.006 *
        (smooth(-0.1, 0.5, cos((c / 0.031) * PI * 2)) * smooth(-0.6, 0, cos((u / 0.034) * PI * 2))) *
        smooth(0.012, 0.004, abs(y - low));
    const d = max(e, low - y, y - 0.012 - 0.012 * smooth(0.02, -0.05, c) - 0.01 * smooth(0.19, 0.25, c));
    return max(d, low + 0.006 - lug - y);
  },
  footBones,
  { twin: true },
);
part(
  'boot',
  M.rubber,
  [0.02, -0.01, -0.21],
  [0.22, 0.32, 0.2],
  0.0029,
  [3000, 850, 170],
  (x, y, z, o) => {
    SHIN.in(x, y, z, K);
    y -= FY;
    const u = x - HX - 0.003,
      c = z - FOOT.z,
      toe = egg(u, y - 0.018, c - 0.165, 0.058, 0.072, 0.08),
      mid = egg(u, y - 0.035, c - 0.08, 0.053, 0.085, 0.11),
      heel = egg(u, y - 0.055, c + 0.022, 0.05, 0.088, 0.068),
      s = K[1] - longS,
      r = hypot(K[0], K[2] + 0.002);
    const shaft = max(
      r - 0.0665 + 0.013 * smooth(-0.06, -0.085, s) + 0.0035 * smooth(-0.02, 0.02, s) - 0.004 * smooth(-0.09, -0.13, s),
      -s - 0.175,
      s,
    );
    let d = melt(melt(toe, mid, 0.05), heel, 0.045);
    d = melt(d, shaft, 0.045);
    d = max(d, 0.0 - y);
    if (abs(d) < 0.02)
      d -= 0.0035 * folds(u * 18, c * 18, y + 0.4, 51, 1.6) * smooth(0.03, 0.08, y) * smooth(0.24, 0.12, y);
    if (o) {
      o.seam = seams(c + 0.04 - 0.25 * y, y - 0.03);
      o.toe = toe;
      o.shaft = s;
    }
    return d;
  },
  (x, y, z) => {
    SHIN.in(x, y, z, K);
    const s = K[1] - longS;
    return s < -0.02 ? blend(joint(s + 0.055, 0.05, J.calf_l, BONE.ankle_l, J.foot_l)) : footBones(x, y, z);
  },
  { twin: true, soft: true },
);
const boot = parts.at(-1)!,
  bo = {} as Mark;
part(
  'toe cap',
  M.rubber,
  [0.03, -0.01, -0.01],
  [0.21, 0.09, 0.2],
  0.0022,
  [1700, 360, 60],
  (x, y, z) => {
    const d = boot.d(x, y, z, bo),
      c = z - FOOT.z;
    y -= FY;
    return strip(d, max(0.156 - c + 0.55 * y, y - 0.066), 0.0052);
  },
  footBones,
  { twin: true },
);
part(
  'boot straps',
  M.strap,
  [0.02, 0.02, -0.18],
  [0.22, 0.3, 0.1],
  0.0024,
  [2000, 460, 80],
  (x, y, z) => {
    const d = boot.d(x, y, z, bo),
      c = z - FOOT.z,
      s = bo.shaft!,
      a = strip(d - 0.001, max(abs((y - 0.075) * 0.62 + (c - 0.052) * 0.78) - 0.013, 0.02 - y + FY), 0.0044),
      b = strip(d - 0.001, abs(s + 0.05) - 0.013, 0.0044);
    return min(a, b);
  },
  boot.bones,
  { twin: true },
);
const PZ = -0.25;
part(
  'pack',
  M.hard,
  [-0.24, 1.03, -0.37],
  [0.24, 1.66, -0.12],
  0.004,
  [4200, 1250, 260],
  (x, y, z, o) => {
    const Y = y - 1.355,
      c = z - PZ;
    let d = box(x, Y, c, 0.182, 0.262, 0.088, 0.04);
    d = melt(d, box(x, Y - 0.215, c - 0.025, 0.118, 0.065, 0.06, 0.025), 0.02);
    d -= 0.007 * smooth(0.005, -0.001, flat(x, Y + 0.03, 0.12, 0.165, 0.025)) * (c < 0 ? 1 : 0);
    d = cut(d, max(flat(x, Y - 0.205, 0.085, 0.022, 0.01), abs(c + 0.097) - 0.012), 0.003);
    d = cut(d, max(abs(Y + 0.225) - 0.004, -(abs(x) - 0.176)), 0.004);
    if (o) {
      o.seam = seams(c - 0.015, flat(x, Y + 0.03, 0.128, 0.173, 0.028), Y - 0.15);
      o.paint = Y - 0.178;
    }
    return d;
  },
  J.spine_03,
);
part(
  'pack frame',
  M.metal,
  [-0.26, 1.02, -0.39],
  [0.26, 1.7, -0.12],
  0.0032,
  [1500, 420, 0],
  (x, y, z) => {
    const X = abs(x),
      Y = y - 1.355,
      c = z - PZ,
      bend = flat(X, Y, 0.196, 0.272, 0.045);
    let d = hypot(bend, c + 0.03) - 0.0068;
    d = min(d, max(hypot(Y - 0.18, c + 0.03) - 0.006, X - 0.196, 0.17 - X));
    return d;
  },
  J.spine_03,
);
part(
  'bottle',
  M.dark,
  [0.02, 1.02, -0.37],
  [0.18, 1.14, -0.13],
  0.003,
  [900, 260, 50],
  (x, y, z, o) => {
    const u = x - 0.092,
      h = y - 1.083,
      c = z + 0.262,
      r = hypot(h, c),
      e = max(abs(u) - 0.052, 0);
    let d = hypot(max(r - 0.0, 0), e) - 0.04;
    d = min(d, tube(r, u - 0.0, 0.0425, 0.008), tube(r, abs(u) - 0.04, 0.0418, 0.0035));
    if (o) o.mat = abs(u) < 0.0085 ? M.strap : M.metal;
    return d;
  },
  J.spine_03,
  { twin: true },
);
part(
  'pack bits',
  M.dark,
  [-0.22, 1.36, -0.4],
  [0.22, 1.86, -0.16],
  0.0028,
  [1100, 300, 0],
  (x, y, z, o) => {
    let d = box(x, y - 1.56, z + 0.338, 0.08, 0.018, 0.012, 0.004),
      m = M.dark;
    const t = (e: number, k: number) => {
      if (e < d) {
        d = e;
        m = k;
      }
    };
    t(tube(hypot(x + 0.148, z + 0.262), y - 1.632, 0.011, 0.026), M.rubber);
    t(tube(hypot(x + 0.148, z + 0.262), y - 1.75, 0.0032, 0.1, 0.001), M.dark);
    t(tube(hypot(x + 0.148, z + 0.262), y - 1.85, 0.0052, 0.007), M.metal);
    t(tube(hypot(x - 0.14, z + 0.262), y - 1.63, 0.019, 0.014), M.metal);
    t(tube(hypot(x - 0.14, z + 0.262), y - 1.65, 0.0145, 0.014, 0.005), M.lamp);
    for (const k of [-1, 0, 1]) t(tube(hypot(x - k * 0.042, y - 1.56), z + 0.35, 0.0095, 0.01, 0.002), M.metal);
    if (o) o.mat = m;
    return d;
  },
  J.spine_03,
);
const curve = (list: Triple[], n = 40) => {
  const v = list.map((p) => new V(...p)),
    out: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * (v.length - 1),
      k = min(v.length - 2, floor(t)),
      u = t - k,
      p = [v[max(0, k - 1)], v[k], v[k + 1], v[min(v.length - 1, k + 2)]];
    out.push(
      [0, 1, 2].map((c) => {
        const [a, b, d, e] = p.map((q) => q.getComponent(c));
        return 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u);
      }),
    );
  }
  return out;
};
const wire = (x: number, y: number, z: number, pts: number[][], r: number, ribs: boolean) => {
  let best = 9,
    s = 0,
    w = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      l = hypot(dx, dy, dz),
      t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l / l),
      e = hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t);
    if (e < best) {
      best = e;
      w = s + l * t;
    }
    s += l;
  }
  return best - r - (ribs ? 0.0011 * cos((w / 0.0075) * PI * 2) : 0);
};
const H1 = curve([
    [0.07, 1.353, 0.148],
    [0.088, 1.322, 0.172],
    [0.128, 1.262, 0.142],
    [0.158, 1.226, 0.055],
    [0.165, 1.222, -0.05],
    [0.164, 1.232, -0.15],
    [0.15, 1.25, -0.2],
  ]),
  H2 = curve(
    [
      [0.112, 1.6, -0.255],
      [0.14, 1.655, -0.225],
      [0.15, 1.668, -0.15],
      [0.14, 1.63, -0.085],
      [0.126, 1.585, -0.05],
    ],
    28,
  );
part(
  'hoses',
  M.rubber,
  [0.05, 1.27, -0.3],
  [0.23, 1.7, 0.19],
  0.003,
  [2600, 640, 130],
  (x, y, z) => min(wire(x, y, z, H1, 0.0125, true), wire(x, y, z, H2, 0.0105, true)),
  J.spine_03,
  { twin: true },
);
part(
  'hose ends',
  M.metal,
  [0.04, 1.31, 0.09],
  [0.1, 1.4, 0.175],
  0.0022,
  [600, 160, 0],
  (x, y, z) => {
    const r = hypot(x - 0.07, y - 1.353);
    return min(tube(r, z - 0.128, 0.0195, 0.01), tube(r, z - 0.144, 0.0165, 0.01), tube(r, z - 0.118, 0.023, 0.004));
  },
  J.spine_03,
  { twin: true },
);
part(
  'chest unit',
  M.dark,
  [-0.13, 1.36, 0.07],
  [0.13, 1.5, 0.19],
  0.0024,
  [2000, 520, 100],
  (x, y, z, o) => {
    const Y = y - 1.432,
      c = z - 0.124;
    let d = box(x, Y, c, 0.078, 0.04, 0.026, 0.008),
      m = M.dark;
    const t = (e: number, k: number) => {
      if (e < d) {
        d = e;
        m = k;
      }
    };
    t(box(x + 0.03, Y - 0.006, c - 0.024, 0.034, 0.022, 0.006, 0.003), M.rubber);
    d = cut(d, box(x + 0.03, Y - 0.006, c - 0.03, 0.029, 0.017, 0.004, 0.001), 0.001);
    if (abs(x + 0.03) < 0.029 && abs(Y - 0.006) < 0.017 && c > 0.02) m = M.screen;
    for (const k of [0, 1])
      t(tube(hypot(x - 0.03 - k * 0.028, Y - 0.012), c - 0.03, 0.0092, 0.011, 0.002), k ? M.metal : M.rubber);
    t(box(x - 0.044, Y + 0.022, c - 0.027, 0.024, 0.006, 0.005, 0.002), M.strap);
    if (o) {
      o.mat = m;
      o.seam = c - 0.004;
    }
    return d;
  },
  J.spine_03,
);
{
  const S1 = curve(
    [
      [0.094, 1.17, 0.085],
      [0.096, 1.28, 0.118],
      [0.096, 1.4, 0.121],
      [0.094, 1.5, 0.085],
      [0.09, 1.565, 0.01],
      [0.09, 1.56, -0.085],
      [0.092, 1.5, -0.15],
    ],
    46,
  );
  part(
    'harness',
    M.strap,
    [0.06, 1.14, -0.19],
    [0.16, 1.62, 0.15],
    0.003,
    [1300, 380, 0],
    (x, y, z, o) => {
      let best = 9,
        k = 0;
      for (let i = 0; i < S1.length; i++) {
        const e = (y - S1[i][1]) ** 2 + (z - S1[i][2]) ** 2;
        if (e < best) {
          best = e;
          k = i;
        }
      }
      const c = chestBox(x, y, z);
      let d = hypot(max(abs(c - 0.003) - 0.0022, 0), max(abs(x - S1[k][0]) - 0.0165, 0), max(1.195 - y, 0)) - 0.0012,
        m = M.strap;
      if (z < -0.12) d = max(d, -0.12 - z);
      const b = max(abs(c - 0.006) - 0.006, abs(x - 0.102) - 0.021, abs(y - 1.292) - 0.014);
      if (b < d) {
        d = b;
        m = M.metal;
      }
      if (o) o.mat = m;
      return d;
    },
    J.spine_03,
    { twin: true },
  );
}
for (const p of parts)
  p.hides = ['chest', 'helmet', 'chest unit', 'boot', 'sole', 'toe cap', 'neck ring', 'visor'].includes(p.name);
export { parts, SOLE, REST };
