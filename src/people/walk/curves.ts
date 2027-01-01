export interface Spring {
  x: number;
  v: number;
}
export type Knot = [at: number, value: number, weight: number, level: number];

export const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const wrap01 = (x: number): number => x - Math.floor(x);
export const wrapAngle = (x: number): number => x - 2 * Math.PI * Math.round(x / (2 * Math.PI));
export function smooth(t: number): number {
  t = clamp(t, 0, 1);
  return t * t * t * (t * (6 * t - 15) + 10);
}

export function through(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length,
    d: number[] = [],
    m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 0; i < n; i++) {
    if (i === 0) m.push(d[0]);
    else if (i === n - 1) m.push(d[n - 2]);
    else m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  }
  return (x: number): number => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i],
      t = (x - xs[i]) / h,
      a = 1 - t;
    return (
      a * a * (1 + 2 * t) * ys[i] + t * a * a * h * m[i] + t * t * (3 - 2 * t) * ys[i + 1] - t * t * a * h * m[i + 1]
    );
  };
}

export function quintic(
  t: number,
  h: number,
  p0: number,
  v0: number,
  a0: number,
  p1: number,
  v1: number,
  a1: number,
): number {
  const t2 = t * t,
    t3 = t2 * t,
    t4 = t3 * t,
    t5 = t4 * t;
  return (
    p0 * (1 - 10 * t3 + 15 * t4 - 6 * t5) +
    h * v0 * (t - 6 * t3 + 8 * t4 - 3 * t5) +
    h * h * a0 * 0.5 * (t2 - 3 * t3 + 3 * t4 - t5) +
    p1 * (10 * t3 - 15 * t4 + 6 * t5) +
    h * v1 * (-4 * t3 + 7 * t4 - 3 * t5) +
    h * h * a1 * 0.5 * (t3 - 2 * t4 + t5)
  );
}

const MAX = 3 * 4,
  START = 6;
const K = new Float64Array(36),
  A = new Float64Array(MAX * MAX),
  B = new Float64Array(MAX);
function energy(h: number) {
  const h2 = h * h,
    h3 = h2 * h,
    h4 = h3 * h,
    q = 1 / (h4 * h);
  const v = [
    720,
    360 * h,
    60 * h2,
    -720,
    360 * h,
    -60 * h2,
    192 * h2,
    36 * h3,
    -360 * h,
    168 * h2,
    -24 * h3,
    9 * h4,
    -60 * h2,
    24 * h3,
    -3 * h4,
    720,
    -360 * h,
    60 * h2,
    192 * h2,
    -36 * h3,
    9 * h4,
  ];
  for (let r = 0, n = 0; r < 6; r++) for (let c = r; c < 6; c++) K[r * 6 + c] = K[c * 6 + r] = v[n++] * q;
}
export function smoothest(
  s: number,
  p0: number,
  v0: number,
  a0: number,
  p1: number,
  v1: number,
  via: Knot[] = [],
): number {
  const m = via.length,
    n = 3 * m + 2;
  A.fill(0);
  B.fill(0);
  const known = [p0, v0, p1, v1];
  const slot = (knot: number, k: number) => {
    if (knot === 0) return k === 2 ? n - 1 : -1 - k;
    if (knot === m + 1) return k === 2 ? n - 2 : -3 - k;
    return 3 * (knot - 1) + k;
  };
  const at = (knot: number) => (knot === 0 ? 0 : knot === m + 1 ? 1 : via[knot - 1][0]);
  for (let g = 0; g <= m; g++) {
    energy(at(g + 1) - at(g));
    for (let r = 0; r < 6; r++) {
      const i = slot(g + (r > 2 ? 1 : 0), r % 3);
      if (i < 0) continue;
      for (let c = 0; c < 6; c++) {
        const j = slot(g + (c > 2 ? 1 : 0), c % 3);
        if (j < 0) B[i] -= K[r * 6 + c] * known[-1 - j];
        else A[i * n + j] += K[r * 6 + c];
      }
    }
  }
  for (let k = 0; k < m; k++) {
    A[3 * k * n + 3 * k] += via[k][2];
    B[3 * k] += via[k][2] * via[k][1];
    A[(3 * k + 1) * n + 3 * k + 1] += via[k][3];
  }
  A[n * n - 1] += START;
  B[n - 1] += START * a0;
  for (let k = 0; k < n; k++)
    for (let i = k + 1; i < n; i++) {
      const f = A[i * n + k] / A[k * n + k];
      if (f === 0) continue;
      for (let j = k; j < n; j++) A[i * n + j] -= f * A[k * n + j];
      B[i] -= f * B[k];
    }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) B[i] -= A[i * n + j] * B[j];
    B[i] /= A[i * n + i];
  }
  let g = 0;
  while (g < m && s > via[g][0]) g++;
  const value = (knot: number, k: number) => {
    const i = slot(knot, k);
    return i < 0 ? known[-1 - i] : B[i];
  };
  const from = at(g),
    h = at(g + 1) - from;
  return quintic(
    (s - from) / h,
    h,
    value(g, 0),
    value(g, 1),
    value(g, 2),
    value(g + 1, 0),
    value(g + 1, 1),
    value(g + 1, 2),
  );
}

export function softPlus(x: number, width: number): number {
  if (x <= -width) return 0;
  if (x >= width) return x;
  const t = x + width;
  return (t * t) / (4 * width);
}

export function follow(state: Spring, target: number, dt: number, tau: number): number {
  const w = 1 / tau,
    e = Math.exp(-w * dt),
    d = state.x - target,
    c = (state.v + w * d) * dt;
  state.x = target + (d + c) * e;
  state.v = (state.v - w * c) * e;
  return state.x;
}
