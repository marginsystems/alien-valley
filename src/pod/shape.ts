import { ShapeUtils, Vector2, Matrix4, Vector3 } from 'three';

export type Pair = [number, number];
export type Triple = [number, number, number];
export type Six = [number, number, number, number, number, number];
export type Knee = Pair & { edge?: boolean };

export interface Sheet {
  around: number;
  marks: number[];
  cuts: [number[], number[]];
  mirror: boolean;
  top: number;
  map(s: number, v: number, d: number, a: number, b: number, c: number, o: Six): void;
}
export interface Rounding {
  half: number;
  deep: number;
  corner: number;
  wall: number;
  shoulder: number;
}
export interface Look {
  mat: number;
  tone: number;
  inside: number;
  dense: number;
}
export interface Bin {
  name: string;
  pos: number[];
  nrm: number[];
  uv: number[];
  tag: number[];
  idx: number[];
  spans: number[];
}
export interface Chart {
  bin: Bin;
  from: number;
  to: number;
  dense: number;
  tone: number;
  dot?: boolean;
  turned: boolean;
  x0: number;
  y0: number;
  w: number;
  h: number;
  px: number;
  py: number;
}
export interface Packed {
  position: Float32Array<ArrayBuffer>;
  normal: Float32Array<ArrayBuffer>;
  uv: Float32Array<ArrayBuffer>;
  uv2: Float32Array<ArrayBuffer>;
  tag: Uint8Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
  small: Uint32Array<ArrayBuffer>;
}
export interface Dot {
  bin: string;
  x: number;
  y: number;
  at: number[];
  normal: number[];
  from: number;
  to: number;
  inside: number;
}
export interface Model {
  bins: Record<string, Packed>;
  dots: Dot[];
  size: number;
  dense: number;
  mark: number;
}
export interface SlabOptions {
  holes?: Pair[][];
  thick?: number;
  bevel?: number;
  seg?: number;
  rim?: number;
  sheet?: Sheet;
  base?: number;
  sides?: boolean;
  back?: boolean;
  front?: boolean;
}
export interface BoxOptions {
  bevel?: number;
  r?: number;
  seg?: number;
  holes?: Pair[][];
}
export interface LatheOptions {
  seg?: number;
  bevel?: number;
  from?: number;
  to?: number;
  smooth?: number;
  rim?: number;
  y?: number;
}
export interface TubeOptions {
  bend?: number;
  seg?: number;
  closed?: boolean;
  caps?: boolean;
  ribs?: number;
  deep?: number;
  step?: number;
}
export interface BoltOptions {
  turn?: number;
  washer?: boolean;
}

const TAU = Math.PI * 2,
  clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function rounded(points: Pair[], r: number | number[], n = 5): Pair[] {
  const out: Pair[] = [],
    N = points.length;
  points.forEach((p, i) => {
    const a = points[(i + N - 1) % N],
      b = points[(i + 1) % N],
      R = Array.isArray(r) ? r[i] : r;
    let ux = a[0] - p[0],
      uy = a[1] - p[1],
      vx = b[0] - p[0],
      vy = b[1] - p[1];
    const lu = Math.hypot(ux, uy),
      lv = Math.hypot(vx, vy);
    ux /= lu;
    uy /= lu;
    vx /= lv;
    vy /= lv;
    const half = Math.acos(clamp(ux * vx + uy * vy, -1, 1)) / 2,
      cut = Math.min(R / Math.tan(half), lu * 0.499, lv * 0.499),
      rr = cut * Math.tan(half);
    if (R <= 0 || half > 1.55) {
      out.push([p[0], p[1]]);
      return;
    }
    const mx = ux + vx,
      my = uy + vy,
      ml = Math.hypot(mx, my),
      d = rr / Math.sin(half),
      cx = p[0] + (mx / ml) * d,
      cy = p[1] + (my / ml) * d;
    const a0 = Math.atan2(p[1] + uy * cut - cy, p[0] + ux * cut - cx);
    let a1 = Math.atan2(p[1] + vy * cut - cy, p[0] + vx * cut - cx) - a0;
    while (a1 > Math.PI) a1 -= TAU;
    while (a1 < -Math.PI) a1 += TAU;
    for (let k = 0; k <= n; k++) {
      const t = a0 + (a1 * k) / n;
      out.push([cx + Math.cos(t) * rr, cy + Math.sin(t) * rr]);
    }
  });
  return out;
}
export const rect = (x0: number, y0: number, x1: number, y1: number, r = 0.01, n = 4): Pair[] =>
  rounded(
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    r,
    n,
  );
export const disc = (x: number, y: number, r: number, n = 24): Pair[] =>
  Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r]);

export function hullSheet({ half, deep, corner: R, wall, shoulder }: Rounding, inwards = false): Sheet {
  const fx = half - R,
    fz = deep - R,
    arc = (R * Math.PI) / 2,
    marks = [
      fx,
      fx + arc,
      fx + arc + 2 * fz,
      fx + 2 * arc + 2 * fz,
      3 * fx + 2 * arc + 2 * fz,
      3 * fx + 3 * arc + 2 * fz,
      3 * fx + 3 * arc + 4 * fz,
      3 * fx + 4 * arc + 4 * fz,
    ],
    around = 4 * fx + 4 * fz + 4 * arc;
  const plan = (s: number): [number, number, number, number] => {
    s = ((s % around) + around) % around;
    if (s <= marks[0]) return [s, deep, 0, 1];
    if (s <= marks[1]) {
      const a = (s - marks[0]) / R;
      return [fx + Math.sin(a) * R, fz + Math.cos(a) * R, Math.sin(a), Math.cos(a)];
    }
    if (s <= marks[2]) return [half, fz - (s - marks[1]), 1, 0];
    if (s <= marks[3]) {
      const a = (s - marks[2]) / R;
      return [fx + Math.cos(a) * R, -fz - Math.sin(a) * R, Math.cos(a), -Math.sin(a)];
    }
    if (s <= marks[4]) return [fx - (s - marks[3]), -deep, 0, -1];
    if (s <= marks[5]) {
      const a = (s - marks[4]) / R;
      return [-fx - Math.sin(a) * R, -fz - Math.cos(a) * R, -Math.sin(a), -Math.cos(a)];
    }
    if (s <= marks[6]) return [-half, -fz + (s - marks[5]), -1, 0];
    if (s <= marks[7]) {
      const a = (s - marks[6]) / R;
      return [-fx - Math.cos(a) * R, fz + Math.sin(a) * R, -Math.cos(a), Math.sin(a)];
    }
    return [s - around, deep, 0, 1];
  };
  const sign = inwards ? -1 : 1,
    cuts: number[] = [],
    ups: number[] = [];
  for (let turn = -1; turn <= 1; turn++)
    for (const m of [0, 2, 4, 6]) for (let i = 0; i <= 10; i++) cuts.push(marks[m] + (arc * i) / 10 + turn * around);
  for (let i = 0; i <= 7; i++) ups.push(wall + (((shoulder * Math.PI) / 2) * i) / 7);
  return {
    around,
    marks,
    cuts: [cuts, ups],
    mirror: inwards,
    top: wall + (shoulder * Math.PI) / 2,
    map(s, v, d, a, b, c, o) {
      const [x, z, nx, nz] = plan(s),
        f = v > wall ? (v - wall) / shoulder : 0,
        sf = Math.sin(f),
        cf = Math.cos(f),
        inset = shoulder * (1 - cf),
        y = v > wall ? wall + shoulder * sf : v;
      const ox = nx * cf,
        oy = sf,
        oz = nz * cf;
      d *= sign;
      c *= sign;
      o[0] = x - nx * inset + ox * d;
      o[1] = y + oy * d;
      o[2] = z - nz * inset + oz * d;
      o[3] = nz * a - nx * sf * b + ox * c;
      o[4] = cf * b + oy * c;
      o[5] = -nx * a - nz * sf * b + oz * c;
    },
  };
}

export class Shop {
  declare bins: Map<string, Bin>;
  declare charts: Chart[];
  declare m: Matrix4;
  declare stack: Matrix4[];
  declare look: Look;
  declare bin: Bin;
  constructor() {
    this.bins = new Map();
    this.charts = [];
    this.m = new Matrix4();
    this.stack = [];
    this.look = { mat: 0, tone: 0.5, inside: 0, dense: 1 };
    this.into('hull');
  }
  into(name: string): this {
    if (!this.bins.has(name)) this.bins.set(name, { name, pos: [], nrm: [], uv: [], tag: [], idx: [], spans: [] });
    this.bin = this.bins.get(name)!;
    return this;
  }
  use(mat: number, more?: Partial<Look>): this {
    this.look = { ...this.look, tone: 0.5, dense: 1, ...more, mat };
    return this;
  }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    this.stack.push(this.m.clone());
    const m = new Matrix4().makeTranslation(x, y, z);
    if (ry) m.multiply(new Matrix4().makeRotationY(ry));
    if (rx) m.multiply(new Matrix4().makeRotationX(rx));
    if (rz) m.multiply(new Matrix4().makeRotationZ(rz));
    this.m.multiply(m);
    return this;
  }
  frame(m: Matrix4): this {
    this.stack.push(this.m.clone());
    this.m.multiply(m);
    return this;
  }
  face(x: number, y: number, z: number, nx: number, ny: number, nz: number, up?: Triple): this {
    const m = new Matrix4(),
      Z = new Vector3(nx, ny, nz).normalize(),
      Y = up ? new Vector3(...up) : Math.abs(Z.y) > 0.9 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0),
      X = Y.clone().cross(Z).normalize();
    Y.copy(Z).cross(X);
    m.makeBasis(X, Y, Z).setPosition(x, y, z);
    return this.frame(m);
  }
  flip(x = -1, y = 1, z = 1): this {
    this.stack.push(this.m.clone());
    this.m.multiply(new Matrix4().makeScale(x, y, z));
    return this;
  }
  done(n = 1): this {
    while (n--) this.m = this.stack.pop()!;
    return this;
  }

  chart(dense = 1): Chart {
    const c = {
      bin: this.bin,
      from: this.bin.pos.length / 3,
      dense: this.look.dense * dense,
      tone: this.look.tone,
    } as Chart;
    this.charts.push(c);
    return c;
  }
  vert(p: readonly number[], n: readonly number[], u: number, v: number, edge = 1): number {
    const b = this.bin,
      e = this.m.elements,
      k = b.pos.length / 3;
    b.pos.push(
      e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12],
      e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13],
      e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14],
    );
    const x = e[0] * n[0] + e[4] * n[1] + e[8] * n[2],
      y = e[1] * n[0] + e[5] * n[1] + e[9] * n[2],
      z = e[2] * n[0] + e[6] * n[1] + e[10] * n[2],
      l = 1 / (Math.hypot(x, y, z) || 1);
    b.nrm.push(x * l, y * l, z * l);
    b.uv.push(u, v);
    b.tag.push(this.look.mat, clamp(edge, 0, 1) * 255, this.look.tone * 255, this.look.inside * 255);
    return k;
  }
  tri(a: number, b: number, c: number): void {
    const { pos: p, nrm: n, idx } = this.bin;
    a *= 3;
    b *= 3;
    c *= 3;
    const ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2],
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    if (x * x + y * y + z * z < 1e-18) return;
    const s = x * (n[a] + n[b] + n[c]) + y * (n[a + 1] + n[b + 1] + n[c + 1]) + z * (n[a + 2] + n[b + 2] + n[c + 2]);
    if (s >= 0) idx.push(a / 3, b / 3, c / 3);
    else idx.push(a / 3, c / 3, b / 3);
  }
  strip(A: number[], B: number[], closed = true): void {
    const n = A.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      this.tri(A[i], A[j], B[j]);
      this.tri(A[i], B[j], B[i]);
    }
  }

  slab(
    outline: Pair[],
    {
      holes = [],
      thick = 0.02,
      bevel = 0.003,
      seg = 2,
      rim = 0.022,
      sheet,
      base = 0,
      sides = true,
      back = false,
      front = true,
    }: SlabOptions = {},
  ): this {
    const loops = [outline, ...holes].map((l, i) => {
        l = area(l) > 0 === (i === 0) ? l : [...l].reverse();
        return sheet ? cutLoop(l, sheet.cuts) : l;
      }),
      o: Six = [0, 0, 0, 0, 0, 0],
      put = (x: number, y: number, d: number, a: number, b: number, c: number, u: number, v: number, e: number) => {
        if (sheet) {
          sheet.map(x, y, d, a, b, c, o);
          return this.vert(o, [o[3], o[4], o[5]], u, v, e);
        }
        return this.vert([x, y, d], [a, b, c], u, v, e);
      };
    const box = bounds(outline),
      thin = Math.min(box[2] - box[0], box[3] - box[1]);
    bevel = Math.min(bevel, thin * 0.24, thick * 0.48);
    rim = Math.min(rim, thin * 0.3 - bevel * 0.5);
    for (const h of holes) rim = Math.min(rim, Math.max(0.002, gapBetween(outline, h) * 0.42 - bevel));
    rim = Math.max(rim, 0.0008);
    for (const face of [front && 1, back && -1]) {
      if (!face) continue;
      this.chart();
      const inner: Pair[][] = [],
        Z = (d: number) => base + (face > 0 ? d : thick - d);
      for (const loop of loops) {
        const N = normals(loop),
          rows: number[][] = [],
          arc = (bevel * Math.PI) / 2,
          ring = (off: number, d: number, a: number, c: number, far: number, e: number) =>
            rows.push(
              loop.map((p, i) => {
                const [nx, ny, m] = N[i],
                  q = bevel,
                  bx = p[0] - nx * q * m,
                  by = p[1] - ny * q * m,
                  ux = bx + nx * far * m,
                  uy = by + ny * far * m;
                return put(p[0] - nx * off * m, p[1] - ny * off * m, Z(d), nx * a, ny * a, c * face, ux, uy, e);
              }),
            );
        if (sides && face > 0) {
          ring(0, back ? bevel : 0, 1, 0, arc + thick - bevel, Math.min(1, (thick / rim) * 0.5));
          if (thick > rim * 3) ring(0, thick - bevel - rim, 1, 0, arc + rim, 1);
        }
        for (let k = 0; k <= seg; k++) {
          const f = ((Math.PI / 2) * k) / seg;
          ring(
            bevel * (1 - Math.cos(f)),
            thick - bevel + bevel * Math.sin(f),
            Math.cos(f),
            Math.sin(f),
            arc * (1 - k / seg),
            0,
          );
        }
        ring(bevel + rim, thick, 0, 1, -rim, 1);
        for (let k = 0; k + 1 < rows.length; k++) this.strip(rows[k], rows[k + 1]);
        inner.push(
          loop.map((p, i): Pair => {
            const [nx, ny, m] = N[i],
              off = (bevel + rim) * m;
            return [p[0] - nx * off, p[1] - ny * off];
          }),
        );
      }
      const contour = inner[0].map((p) => new Vector2(p[0], p[1])),
        gaps = inner.slice(1).map((h) => h.map((p) => new Vector2(p[0], p[1]))),
        all = inner.flat(),
        faces = ShapeUtils.triangulateShape(contour, gaps),
        seen = new Map<string, number>();
      const point = (x: number, y: number) => {
        const key = `${x.toFixed(5)},${y.toFixed(5)}`;
        let k = seen.get(key);
        if (k === undefined) {
          k = put(x, y, Z(thick), 0, 0, face, x, y, 1);
          seen.set(key, k);
        }
        return k;
      };
      for (const f of faces) {
        let polys = [f.map((i) => all[i])];
        if (sheet) for (const axis of [0, 1] as const) polys = polys.flatMap((p) => slice(p, axis, sheet.cuts[axis]));
        for (const p of polys)
          for (let i = 1; i + 1 < p.length; i++) this.tri(point(...p[0]), point(...p[i]), point(...p[i + 1]));
      }
    }
    return this;
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    { bevel = 0.004, r = 0.006, seg = 2, holes }: BoxOptions = {},
  ): this {
    return this.at(x, y, z)
      .slab(rect(-w / 2, -h / 2, w / 2, h / 2, Math.min(r, w * 0.45, h * 0.45), 3), {
        thick: d,
        base: -d / 2,
        bevel,
        seg,
        back: true,
        holes,
      })
      .done();
  }
  lathe(
    profile: Pair[],
    { seg = 24, bevel = 0.002, from = 0, to = 1, smooth = 0.5, rim = 0.02, y = 0 }: LatheOptions = {},
  ): this {
    let P: Knee[] = profile.map((p) => [...p]);
    if (bevel > 0) P = breakCorners(P, bevel, smooth);
    const n = P.length,
      dir: Pair[] = [],
      len = [0];
    for (let i = 0; i + 1 < n; i++) {
      const dx = P[i + 1][0] - P[i][0],
        dy = P[i + 1][1] - P[i][1],
        l = Math.hypot(dx, dy) || 1e-9;
      dir.push([dy / l, -dx / l]);
      len.push(len[i] + l);
    }
    const big = Math.max(...P.map((p) => p[0])),
      _full = to - from >= 0.999,
      span = big * TAU * (to - from);
    this.chart();
    const row = (i: number, nx: number, ny: number, u: number, e: number) => {
      const r: number[] = [];
      for (let k = 0; k <= seg; k++) {
        const a = (from + ((to - from) * k) / seg) * TAU,
          c = Math.cos(a),
          s = Math.sin(a);
        r.push(this.vert([P[i][0] * c, P[i][1] + y, P[i][0] * s], [nx * c, ny, nx * s], (k / seg) * span, u, e));
      }
      return r;
    };
    let last: number[] | null = null;
    for (let i = 0; i + 1 < n; i++) {
      const [ax, ay] = dir[i],
        before = i ? dir[i - 1] : null,
        after = i + 2 < n ? dir[i + 1] : null,
        soft = (d: Pair | null, e: Pair) => d && d[0] * e[0] + d[1] * e[1] > Math.cos(smooth);
      const L = len[i + 1] - len[i],
        short = L < bevel * 2.2,
        e0 = P[i].edge ? 0 : 1,
        e1 = P[i + 1].edge ? 0 : 1;
      const n0 = soft(before, dir[i]) ? norm(before![0] + ax, before![1] + ay) : [ax, ay],
        n1 = soft(after, dir[i]) ? norm(after![0] + ax, after![1] + ay) : [ax, ay];
      const A: number[] = last && soft(before, dir[i]) ? last : row(i, n0[0], n0[1], len[i], e0),
        B = row(i + 1, n1[0], n1[1], len[i + 1], e1);
      if (!short && L > rim * 2.5 && (e0 === 0 || e1 === 0)) {
        const mid = (t: number, nn: Pair) => {
          const r: number[] = [];
          for (let k = 0; k <= seg; k++) {
            const a = (from + ((to - from) * k) / seg) * TAU,
              c = Math.cos(a),
              s = Math.sin(a),
              R = P[i][0] + (P[i + 1][0] - P[i][0]) * t,
              H = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
            r.push(
              this.vert([R * c, H + y, R * s], [nn[0] * c, nn[1], nn[0] * s], (k / seg) * span, len[i] + L * t, 1),
            );
          }
          return r;
        };
        const lerp = (t: number) => norm(n0[0] + (n1[0] - n0[0]) * t, n0[1] + (n1[1] - n0[1]) * t),
          M = mid(rim / L, lerp(rim / L)),
          N = mid(1 - rim / L, lerp(1 - rim / L));
        this.strip(A, M, false);
        this.strip(M, N, false);
        this.strip(N, B, false);
      } else this.strip(A, B, false);
      last = B;
    }
    return this;
  }
  tube(
    points: Triple[],
    r: number,
    { bend = r * 3, seg = 10, closed = false, caps = true, ribs = 0, deep = 0.12, step = 0 }: TubeOptions = {},
  ): this {
    let path = closed
      ? points.map((p) => new Vector3(...p))
      : fillet(
          points.map((p) => new Vector3(...p)),
          bend,
        );
    if (step) path = resample(path, step, closed);
    const n = path.length,
      T = path.map((p, i) => {
        const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
          b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
        return b.clone().sub(a).normalize();
      });
    const N = Math.abs(T[0].y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    N.addScaledVector(T[0], -N.dot(T[0])).normalize();
    this.chart(0.7);
    let along = 0,
      last: number[] | null = null;
    const rows: number[][] = [],
      B = new Vector3();
    for (let i = 0; i < (closed ? n + 1 : n); i++) {
      const j = i % n;
      if (i) {
        along += path[j].distanceTo(path[(j + n - 1) % n]);
        N.addScaledVector(T[j], -N.dot(T[j])).normalize();
      }
      B.crossVectors(T[j], N);
      const R = ribs ? r * (1 - deep * (0.5 + 0.5 * Math.cos((along / ribs) * TAU))) : r,
        row: number[] = [];
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * TAU,
          c = Math.cos(a),
          s = Math.sin(a),
          d = [N.x * c + B.x * s, N.y * c + B.y * s, N.z * c + B.z * s];
        row.push(
          this.vert(
            [path[j].x + d[0] * R, path[j].y + d[1] * R, path[j].z + d[2] * R],
            d,
            (k / seg) * TAU * r,
            along,
            1,
          ),
        );
      }
      if (last) this.strip(last, row, false);
      last = row;
      rows.push(row);
    }
    if (!closed && caps)
      for (const [i, s] of [
        [0, -1],
        [n - 1, 1],
      ]) {
        const t = T[i],
          c = this.vert([path[i].x, path[i].y, path[i].z], [t.x * s, t.y * s, t.z * s], 0, 0, 1),
          ring = rows[i].map((v) => {
            const e = this.bin.pos;
            return this.raw([e[v * 3], e[v * 3 + 1], e[v * 3 + 2]], t, s);
          });
        for (let k = 0; k < seg; k++) this.tri(c, ring[k], ring[k + 1]);
      }
    return this;
  }
  raw(p: Triple, t: Vector3, s: number): number {
    const b = this.bin,
      k = b.pos.length / 3,
      e = this.m.elements;
    b.pos.push(...p);
    const x = e[0] * t.x + e[4] * t.y + e[8] * t.z,
      y = e[1] * t.x + e[5] * t.y + e[9] * t.z,
      z = e[2] * t.x + e[6] * t.y + e[10] * t.z;
    b.nrm.push(x * s, y * s, z * s);
    b.uv.push(0, 0);
    b.tag.push(this.look.mat, 255, this.look.tone * 255, this.look.inside * 255);
    return k;
  }
  dot(fn: () => void): this {
    const c = this.chart();
    c.dot = true;
    const many = this.charts.length;
    fn();
    this.charts.length = many;
    return this;
  }
  bolt(x: number, y: number, z = 0, s = 0.008, { turn = 0, washer = true }: BoltOptions = {}): this {
    return this.at(x, y, z, Math.PI / 2, 0, 0)
      .dot(() => {
        if (washer)
          this.lathe(
            (
              [
                [0, 0.0],
                [s * 1.35, 0],
                [s * 1.35, s * 0.28],
                [0, s * 0.28],
              ] as Pair[]
            ).slice(1),
            { seg: 14, bevel: s * 0.06 },
          );
        this.at(0, 0, 0, 0, turn)
          .lathe(
            [
              [s * 1.02, s * 0.2],
              [s * 1.02, s * 0.85],
              [s * 0.86, s * 1.02],
              [0, s * 1.02],
            ],
            { seg: 6, bevel: 0, smooth: 0.1 },
          )
          .done();
      })
      .done();
  }
  screw(x: number, y: number, z = 0, s = 0.006): this {
    return this.at(x, y, z, Math.PI / 2, 0, 0)
      .dot(() =>
        this.lathe(
          [
            [s, -s * 0.1],
            [s * 0.92, s * 0.2],
            [s * 0.55, s * 0.26],
            [s * 0.5, s * 0.05],
            [0, s * 0.05],
          ],
          { seg: 10, bevel: 0, smooth: 0.4 },
        ),
      )
      .done();
  }

  pack(size: number, pad = 2): Model {
    const list = this.charts;
    for (let i = 0; i < list.length; i++) {
      const c = list[i],
        next = list.slice(i + 1).find((o) => o.bin === c.bin);
      c.to = next ? next.from : c.bin.pos.length / 3;
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      const uv = c.bin.uv;
      for (let k = c.from; k < c.to; k++) {
        x0 = Math.min(x0, uv[k * 2]);
        x1 = Math.max(x1, uv[k * 2]);
        y0 = Math.min(y0, uv[k * 2 + 1]);
        y1 = Math.max(y1, uv[k * 2 + 1]);
      }
      if (c.dot) ((x1 = x0), (y1 = y0));
      const even = (v: number) => Math.round(v * 1e5) / 1e5;
      Object.assign(c, { x0, y0, w: even(x1 - x0), h: even(y1 - y0), turned: false });
    }
    const order = list.filter((c) => c.to > c.from).sort((a, b) => b.h * b.dense - a.h * a.dense);
    const lay = (d: number) => {
      let x = 0,
        y = 0,
        row = 0;
      for (const c of order) {
        const w = Math.ceil(c.w * d * c.dense - 1e-6) + 1 + 2 * pad,
          h = Math.ceil(c.h * d * c.dense - 1e-6) + 1 + 2 * pad;
        if (w > size) return false;
        if (x + w > size) {
          x = 0;
          y += row;
          row = 0;
        }
        c.px = x + pad + 0.5;
        c.py = y + pad + 0.5;
        x += w;
        row = Math.max(row, h);
        if (y + row > size) return false;
      }
      return true;
    };
    let lo = 10,
      hi = 4000;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (lay(m)) lo = m;
      else hi = m;
    }
    lay(lo);
    const bins: Record<string, Packed> = {};
    for (const b of this.bins.values())
      bins[b.name] = {
        position: new Float32Array(b.pos),
        normal: new Float32Array(b.nrm),
        uv: new Float32Array(b.uv),
        uv2: new Float32Array(b.uv.length),
        tag: new Uint8Array(b.tag),
        index: new Uint32Array(b.idx),
      } as Packed;
    for (const c of order) {
      const o = bins[c.bin.name],
        d = lo * c.dense,
        uv = c.bin.uv;
      for (let k = c.from; k < c.to; k++) {
        let u = c.dot ? 0 : uv[k * 2] - c.x0,
          v = c.dot ? 0 : uv[k * 2 + 1] - c.y0;
        if (c.turned) [u, v] = [v, u];
        o.uv2[k * 2] = (c.px + u * d) / size;
        o.uv2[k * 2 + 1] = (c.py + v * d) / size;
      }
    }
    for (const [i, c] of list.entries()) {
      const o = bins[c.bin.name],
        a = ((i * 0.7548777) % 1) * 4,
        b = ((i * 0.5698403) % 1) * 4;
      for (let k = c.from; k < c.to; k++) {
        o.uv[k * 2] += a;
        o.uv[k * 2 + 1] += b;
      }
    }
    const dots = order
      .filter((c) => c.dot)
      .map((c) => {
        const o = bins[c.bin.name];
        const _y = -1;
        let x = [0, 0, 0],
          n = [0, 0, 0];
        const _a = c.from * 3,
          z = (c.to - 1) * 3;
        x = [...o.position.subarray(z, z + 3)];
        n = [...o.normal.subarray(z, z + 3)];
        return {
          bin: c.bin.name,
          x: c.px,
          y: c.py,
          at: x,
          normal: n,
          from: c.from,
          to: c.to,
          inside: o.tag[c.from * 4 + 3] / 255,
        };
      });
    for (const b of this.bins.values()) {
      const is = new Uint8Array(b.pos.length / 3),
        o = bins[b.name],
        big: number[] = [],
        small: number[] = [];
      for (const c of order) if (c.dot && c.bin === b) is.fill(1, c.from, c.to);
      for (let i = 0; i < b.idx.length; i += 3) (is[b.idx[i]] ? small : big).push(b.idx[i], b.idx[i + 1], b.idx[i + 2]);
      o.index = new Uint32Array(big);
      o.small = new Uint32Array(small);
    }
    let mark = lo;
    for (const b of Object.values(bins)) mark = (mark * 31 + b.position.length + b.index.length) | 0;
    for (const c of order) mark = (mark * 31 + c.px * 2 + c.py * 4099 + Math.round(c.w * 1e3)) | 0;
    return { bins, dots, size, dense: lo, mark };
  }
}

function norm(x: number, y: number): Pair {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}
function area(l: Pair[]): number {
  let a = 0;
  for (let i = 0; i < l.length; i++) {
    const p = l[i],
      q = l[(i + 1) % l.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a;
}
function bounds(l: Pair[]): [number, number, number, number] {
  let a = Infinity,
    b = Infinity,
    c = -Infinity,
    d = -Infinity;
  for (const [x, y] of l) {
    a = Math.min(a, x);
    b = Math.min(b, y);
    c = Math.max(c, x);
    d = Math.max(d, y);
  }
  return [a, b, c, d];
}
function gapBetween(a: Pair[], b: Pair[]) {
  let m = Infinity;
  for (const p of b)
    for (let i = 0; i < a.length; i++) {
      const q = a[i],
        r = a[(i + 1) % a.length],
        dx = r[0] - q[0],
        dy = r[1] - q[1],
        l = dx * dx + dy * dy,
        t = l ? clamp(((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / l, 0, 1) : 0;
      m = Math.min(m, Math.hypot(p[0] - q[0] - dx * t, p[1] - q[1] - dy * t));
    }
  return m;
}
function normals(l: Pair[]) {
  const n = l.length;
  return l.map((p, i): Triple => {
    let a = l[(i + n - 1) % n],
      b = l[(i + 1) % n],
      k = 2;
    while (Math.hypot(p[0] - a[0], p[1] - a[1]) < 1e-7 && k < n) a = l[(i + n - k++) % n];
    k = 2;
    while (Math.hypot(b[0] - p[0], b[1] - p[1]) < 1e-7 && k < n) b = l[(i + k++) % n];
    const e = norm(p[1] - a[1], a[0] - p[0]),
      f = norm(b[1] - p[1], p[0] - b[0]),
      m = norm(e[0] + f[0], e[1] + f[1]);
    return [m[0], m[1], 1 / Math.max(0.5, m[0] * e[0] + m[1] * e[1])];
  });
}
function cutLoop(l: Pair[], cuts: [number[], number[]]) {
  for (const axis of [0, 1] as const) {
    const out: Pair[] = [];
    for (let i = 0; i < l.length; i++) {
      const p = l[i],
        q = l[(i + 1) % l.length],
        a = p[axis],
        b = q[axis];
      out.push(p);
      if (Math.abs(b - a) < 1e-6) continue;
      const at = cuts[axis].filter((c) => (c - a) * (c - b) < -1e-9).sort((x, y) => (x - y) * Math.sign(b - a));
      let last = a;
      for (const c of at) {
        if (Math.abs(c - last) < 1e-5) continue;
        last = c;
        const t = (c - a) / (b - a);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    l = out;
  }
  return l;
}
function slice(poly: Pair[], axis: 0 | 1, cuts: number[]) {
  let parts = [poly];
  let lo = Infinity,
    hi = -Infinity;
  for (const p of poly) {
    lo = Math.min(lo, p[axis]);
    hi = Math.max(hi, p[axis]);
  }
  for (const c of cuts) {
    if (c <= lo + 1e-6 || c >= hi - 1e-6) continue;
    parts = parts.flatMap((P) => {
      const A: Pair[] = [],
        B: Pair[] = [];
      for (let i = 0; i < P.length; i++) {
        const p = P[i],
          q = P[(i + 1) % P.length],
          a = p[axis] - c,
          b = q[axis] - c;
        if (a <= 1e-9) A.push(p);
        if (a >= -1e-9) B.push(p);
        if (a * b < 0 && Math.abs(a) > 1e-9 && Math.abs(b) > 1e-9) {
          const t = a / (a - b),
            m: Pair = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
          m[axis] = c;
          A.push(m);
          B.push(m);
        }
      }
      return [A, B].filter((x) => x.length > 2);
    });
  }
  return parts;
}
function breakCorners(P: Knee[], b: number, smooth: number) {
  const out: Knee[] = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i],
      a = P[i - 1],
      c = P[i + 1];
    if (!a || !c) {
      out.push(p);
      continue;
    }
    const u = norm(a[0] - p[0], a[1] - p[1]),
      v = norm(c[0] - p[0], c[1] - p[1]);
    if (u[0] * v[0] + u[1] * v[1] < -Math.cos(smooth)) {
      out.push(p);
      continue;
    }
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]),
      lc = Math.hypot(c[0] - p[0], c[1] - p[1]),
      d = Math.min(b, la * 0.4, lc * 0.4),
      A: Knee = [p[0] + u[0] * d, p[1] + u[1] * d],
      C: Knee = [p[0] + v[0] * d, p[1] + v[1] * d],
      M: Knee = [((A[0] + C[0]) / 2) * 0.6 + p[0] * 0.4, ((A[1] + C[1]) / 2) * 0.6 + p[1] * 0.4];
    for (const q of [A, M, C]) q.edge = true;
    out.push(A, M, C);
  }
  return out;
}
function fillet(P: Vector3[], bend: number) {
  const out = [P[0]];
  for (let i = 1; i + 1 < P.length; i++) {
    const p = P[i],
      u = P[i - 1].clone().sub(p),
      v = P[i + 1].clone().sub(p),
      lu = u.length(),
      lv = v.length();
    u.divideScalar(lu);
    v.divideScalar(lv);
    const half = Math.acos(clamp(u.dot(v), -1, 1)) / 2;
    if (half > 1.54) {
      out.push(p);
      continue;
    }
    const cut = Math.min(bend / Math.tan(half), lu * 0.48, lv * 0.48),
      r = cut * Math.tan(half),
      c = u
        .clone()
        .add(v)
        .normalize()
        .multiplyScalar(r / Math.sin(half))
        .add(p),
      a = p.clone().addScaledVector(u, cut).sub(c),
      b = p.clone().addScaledVector(v, cut).sub(c),
      total = a.angleTo(b),
      n = Math.max(2, Math.ceil(total / 0.28)),
      axis = a.clone().cross(b).normalize();
    for (let k = 0; k <= n; k++)
      out.push(
        a
          .clone()
          .applyAxisAngle(axis, (total * k) / n)
          .add(c),
      );
  }
  out.push(P[P.length - 1]);
  return out;
}
function resample(P: Vector3[], step: number, closed: boolean) {
  const out: Vector3[] = [];
  const Q = closed ? [...P, P[0]] : P;
  for (let i = 0; i + 1 < Q.length; i++) {
    const l = Q[i].distanceTo(Q[i + 1]),
      n = Math.max(1, Math.round(l / step));
    for (let k = 0; k < n; k++) out.push(Q[i].clone().lerp(Q[i + 1], k / n));
  }
  if (!closed) out.push(Q[Q.length - 1]);
  return out;
}
export { bounds, area };
