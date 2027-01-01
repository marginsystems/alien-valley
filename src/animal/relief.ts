import { Vector3, CatmullRomCurve3 } from 'three';
import { seeded, clamp, lerp, smooth } from './random.ts';
import type { EyeSocket, ToeGap } from './flesh.ts';
import type { Plan } from './types.ts';
import type { Walker } from './walker.ts';

interface LineOptions {
  fold?: boolean;
  from?: number;
  to?: number;
}

interface LineGrid {
  low: number[];
  n: number[];
  start: Int32Array;
  who: Int32Array;
}

export interface ReliefContext {
  field: (x: number, y: number, z: number) => number;
  P: (x: number, y: number, z: number) => Vector3;
  up: Vector3;
  dir: Vector3;
  eyes: EyeSocket[];
  nostril: number[] | null;
  mouthLine: (z: number, x?: number) => number;
  neckR: number;
  chestZ: number;
  cell: number;
  toes?: ToeGap[];
}

const KEY = 12;
export class Lines {
  declare cell: number;
  declare list: number[][];
  declare groups: number;
  declare grid: LineGrid | null;
  declare gain: number;
  declare data: Float64Array;

  constructor(cell: number) {
    this.cell = cell;
    this.list = [];
    this.groups = 0;
    this.grid = null;
    this.gain = 1;
  }
  line(points: (Vector3 | null)[], wide: number, high: number, options?: LineOptions): void;
  line(
    points: Vector3[],
    wide: number,
    high: number,
    { fold = false, from = 0.25, to = 0.25 }: LineOptions = {},
  ): void {
    const all = points.length;
    points = points.filter(Boolean);
    if (points.length < Math.min(2, all)) return;
    if (points.length === 1) ((points = [points[0], points[0].clone().addScalar(1e-4)]), (from = to = 0));
    if (points.length > 2) {
      const c = new CatmullRomCurve3(points, false, 'centripetal'),
        m = (points.length - 1) * 3;
      points = Array.from({ length: m + 1 }, (_, i) => c.getPoint(i / m));
    }
    for (let i = 2; i < points.length; i++)
      if (
        Math.abs(points[i].x - points[i - 1].x) >
        2 * (points[i].distanceTo(points[i - 1]) - Math.abs(points[i].x - points[i - 1].x)) + wide * 2
      ) {
        points.length = i;
        break;
      }
    const g = this.groups++,
      n = points.length - 1,
      full = high * (fold ? lerp(1, this.gain, 0.35) : this.gain),
      at = (t: number) => full * (from ? smooth(0, from, t) : 1) * (to ? smooth(0, to, 1 - t) : 1);
    const parts = Math.max(1, Math.ceil(5 / n));
    for (let i = 0; i < n; i++)
      for (let k = 0; k < parts; k++) {
        const a = points[i],
          b = points[i + 1],
          u = k / parts,
          w = (k + 1) / parts,
          p = a.clone().lerp(b, u),
          q = a.clone().lerp(b, w).sub(p);
        this.list.push([
          p.x,
          p.y,
          p.z,
          q.x,
          q.y,
          q.z,
          1 / Math.max(q.lengthSq(), 1e-12),
          1 / (wide * wide),
          at((i + u) / n),
          at((i + w) / n),
          g,
          fold ? 1 : 0,
        ]);
      }
  }
  dot(point: Vector3 | null, wide: number, high: number): void {
    this.line([point], wide, high);
  }
  done(): this {
    const { list, cell } = this,
      low = [1e9, 1e9, 1e9],
      high = [-1e9, -1e9, -1e9],
      reach = (s: number[]) => (2.3 / Math.sqrt(s[7])) * (s[11] ? 1.25 : 1);
    for (const s of list)
      for (let q = 0; q < 3; q++) {
        const R = reach(s);
        low[q] = Math.min(low[q], s[q] - R, s[q] + s[q + 3] - R);
        high[q] = Math.max(high[q], s[q] + R, s[q] + s[q + 3] + R);
      }
    const n = low.map((v, q) => Math.max(1, Math.ceil((high[q] - v) / cell))),
      many = new Int32Array(n[0] * n[1] * n[2] + 1),
      pairs: number[] = [];
    list.forEach((s, i) => {
      const R = reach(s),
        a = [0, 1, 2].map((q) => Math.max(0, Math.floor((Math.min(s[q], s[q] + s[q + 3]) - R - low[q]) / cell))),
        b = [0, 1, 2].map((q) => Math.min(n[q] - 1, Math.floor((Math.max(s[q], s[q] + s[q + 3]) + R - low[q]) / cell)));
      for (let z = a[2]; z <= b[2]; z++)
        for (let y = a[1]; y <= b[1]; y++)
          for (let x = a[0]; x <= b[0]; x++) {
            const cx = low[0] + (x + 0.5) * cell - s[0],
              cy = low[1] + (y + 0.5) * cell - s[1],
              cz = low[2] + (z + 0.5) * cell - s[2],
              t = clamp((cx * s[3] + cy * s[4] + cz * s[5]) * s[6], 0, 1),
              d = Math.hypot(cx - s[3] * t, cy - s[4] * t, cz - s[5] * t);
            if (d < R + cell * 0.87) {
              const c = x + n[0] * (y + n[1] * z);
              many[c + 1]++;
              pairs.push(c, i);
            }
          }
    });
    for (let c = 1; c < many.length; c++) many[c] += many[c - 1];
    const next = many.slice(),
      who = new Int32Array(pairs.length / 2);
    for (let p = 0; p < pairs.length; p += 2) who[next[pairs[p]]++] = pairs[p + 1];
    this.grid = { low, n, start: many, who };
    this.data = new Float64Array(list.length * KEY);
    list.forEach((s, i) => this.data.set(s, i * KEY));
    return this;
  }
  at(x: number, y: number, z: number): number {
    const { low, n, start, who } = this.grid!,
      inv = 1 / this.cell,
      i = Math.floor((x - low[0]) * inv),
      j = Math.floor((y - low[1]) * inv),
      k = Math.floor((z - low[2]) * inv);
    if (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2]) return 0;
    const c = i + n[0] * (j + n[1] * k),
      D = this.data;
    let sum = 0,
      group = -1,
      best = 9,
      h = 0,
      kind = 0;
    for (let e = start[c], end = start[c + 1]; e < end; e++) {
      const o = who[e] * KEY;
      if (D[o + 10] !== group) {
        if (best < 6) sum += shape(best, h, kind);
        group = D[o + 10];
        best = 9;
      }
      const px = x - D[o],
        py = y - D[o + 1],
        pz = z - D[o + 2];
      let t = (px * D[o + 3] + py * D[o + 4] + pz * D[o + 5]) * D[o + 6];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - D[o + 3] * t,
        dy = py - D[o + 4] * t,
        dz = pz - D[o + 5] * t,
        q = (dx * dx + dy * dy + dz * dz) * D[o + 7];
      if (q < best) {
        best = q;
        h = D[o + 8] + (D[o + 9] - D[o + 8]) * t;
        kind = D[o + 11];
      }
    }
    return best < 6 ? sum + shape(best, h, kind) : sum;
  }
}
const shape = (q: number, h: number, kind: number) => {
  if (!kind) return h * Math.exp(-q);
  const s = Math.sqrt(q) - 1.15;
  return h * (Math.exp(-q * 2.6) - 0.5 * Math.exp(-s * s * 5));
};

export function relief(
  plan: Plan,
  walker: Walker,
  { field, P, up, dir, eyes, nostril, mouthLine, neckR, chestZ: _chestZ, cell, toes = [] }: ReliefContext,
): Lines {
  const H = plan.height,
    D = plan.depth,
    W = plan.width / 2,
    head = plan.head,
    L = head.length,
    r = seeded(plan.seed ^ 0x51ee),
    v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const upright = plan.stance === 'upright',
    column = plan.stance === 'column',
    sprawl = plan.stance === 'sprawl',
    arch = plan.stance === 'arch',
    soft = plan.skin.kind !== 'scales',
    lean = clamp(1.15 - plan.stout, 0.35, 1);
  const out = new Lines(H * 0.06),
    X = v(-1, 0, 0);
  const skin = (p: Vector3, way: Vector3, far: number) => {
    const s = p.clone().addScaledVector(way, -far);
    let t = 0;
    if (field(s.x, s.y, s.z) < 0) return null;
    for (let i = 0; i < 50 && t < far * 1.7; i++) {
      const d = field(s.x + way.x * t, s.y + way.y * t, s.z + way.z * t);
      if (d < H * 0.0008) {
        const e = H * 0.004;
        s.addScaledVector(way, t);
        return field(s.x - way.x * e, s.y - way.y * e, s.z - way.z * e) > e * 0.3 ? s : null;
      }
      t += Math.max(d * 0.85, H * 0.0008);
    }
    return null;
  };

  out.gain = column ? 1.25 : 1.5;
  const flank = (y: number, z: number) => skin(v(0, y, z), X, W * 2.2),
    spine = walker.spine,
    girdles = walker.girdles;
  const legs = walker.legs.filter((l) => l.side > 0);
  for (const l of legs) {
    const g = l.g,
      { hip, knee, ankle, ball } = l,
      T = g.thigh,
      S = g.shank,
      B = g.bony,
      sy = g.p.y,
      z = hip.z,
      fine = cell * 1.25;
    if (upright || column) {
      const big = column ? 0.8 : 1;
      if (g.kind === 'hind') {
        out.line(
          [flank(sy + D * 0.08, z + D * 0.36), flank(sy + D * 0.15, z + D * 0.16), flank(sy + D * 0.17, z - D * 0.1)],
          D * 0.065,
          D * 0.017 * lean * big,
        );
        out.dot(flank(sy + D * 0.07, z + D * 0.36), D * 0.075, D * 0.016 * lean * big);
        out.line(
          [flank(sy + D * 0.02, z + D * 0.6), flank(sy - D * 0.13, z + D * 0.6)],
          D * 0.15,
          -D * 0.034 * lerp(0.6, 1, lean) * big,
          { from: 0, to: 0 },
        );
        out.line(
          [
            flank(sy + D * 0.02, z + D * 0.08),
            flank(lerp(sy, knee.y, 0.45), z + D * 0.05),
            flank(lerp(sy, knee.y, 0.85), lerp(z, knee.z, 0.75)),
          ],
          D * 0.045,
          -D * 0.016 * big,
        );
        out.line(
          [
            flank(sy + D * 0.04, z - D * 0.2),
            flank(lerp(sy, knee.y, 0.4), z - D * 0.3),
            flank(lerp(sy, knee.y, 0.95), knee.z - S * 1.1),
          ],
          D * 0.04,
          -D * 0.015 * big,
        );
        out.dot(flank(sy - D * 0.05, z - D * 0.44), D * 0.07, D * 0.013 * lean);
        if (plan.pairs > 1)
          for (let i = 0; i < 3; i++) {
            const e = i * 0.055 * D;
            out.line(
              [
                flank(knee.y + S * 0.6 + e, knee.z + S * 1.0 + e * 0.4),
                flank(knee.y + S * 1.6 + e * 1.5, knee.z + S * 2.0 + e),
                flank(knee.y + S * 2.4 + e * 2.1, knee.z + S * 3.2 + e * 1.4),
              ],
              Math.max(fine, D * 0.022),
              -D * 0.009,
              { fold: true },
            );
          }
      } else {
        const x1 = z - D * 0.2;
        out.line(
          [
            flank(sy + D * 0.16, x1),
            flank(lerp(sy, hip.y, 0.5), lerp(x1, z + T * 0.5, 0.5)),
            flank(hip.y + D * 0.02, z + T * 0.5),
          ],
          D * 0.05,
          D * 0.02 * lean * big,
        );
        out.line(
          [
            flank(sy + D * 0.12, z - D * 0.44),
            flank(lerp(sy, hip.y, 0.7), z - D * 0.5),
            flank(hip.y - D * 0.12, z - D * 0.46),
          ],
          D * 0.095,
          -D * 0.021 * big,
          { from: 0.55, to: 0.55 },
        );
        out.line(
          [
            flank(sy + D * 0.1, z + D * 0.12),
            flank(lerp(sy, hip.y, 0.6), z + D * 0.26),
            flank(hip.y - D * 0.03, z + D * 0.36),
          ],
          D * 0.06,
          -D * 0.02 * big,
        );
        out.dot(flank(hip.y - D * 0.02, z + T * 0.8), D * 0.075, D * 0.018 * lean);
        out.line(
          [
            flank(hip.y + D * 0.03, z - D * 0.1),
            flank(lerp(hip.y, knee.y, 0.5), z - D * 0.14),
            flank(lerp(hip.y, knee.y, 0.95), knee.z - S * 0.2),
          ],
          D * 0.038,
          -D * 0.014 * big,
        );
        const elbow = skin(knee.clone().add(v(S * 0.15, S * 0.2, 0)), v(-0.35, 0, 0.94), S * 3);
        if (elbow) out.dot(elbow, S * 0.6, S * 0.24);
        for (let i = 0; i < 3; i++)
          out.line(
            [
              flank(knee.y + S * (0.5 + i * 0.7), knee.z - S * (1.3 + i * 0.1)),
              flank(knee.y + S * (1.0 + i * 0.85), knee.z - S * 2.3),
              flank(knee.y + S * (1.2 + i * 1.1), knee.z - S * 3.6),
            ],
            Math.max(fine, D * 0.022),
            -D * 0.009,
            { fold: true },
          );
      }
      for (const side of [1, -1])
        for (const [a, b, ra, rb, deep] of [
          [knee, ankle, S, B, 0.13],
          [ankle, ball, B, B, 0.17],
        ] as const) {
          const w = v(-side, 0, 0),
            points = [0.1, 0.32, 0.55, 0.78, 0.95].map((t) => {
              const R = lerp(ra, rb, t),
                p = a.clone().lerp(b, t);
              p.z -= R * 0.34;
              const q = skin(p, w, Math.min(R * 2.6, side < 0 ? Math.max(0, p.x - 1e-3) : 9));
              return q;
            });
          out.line(points, Math.max(fine, lerp(ra, rb, 0.6) * 0.32), -lerp(ra, rb, 0.6) * deep * (column ? 0.5 : 1), {
            from: 0.2,
            to: 0.2,
          });
        }
      if (column || plan.stout > 0.6)
        for (const [c, R] of [
          [knee, S],
          [ankle, B],
        ] as const)
          for (let i = 0; i < 4; i++) {
            const y = c.y + R * (0.75 - i * 0.5) + R * r.range(-0.1, 0.1),
              q = r.range(-0.5, 0.4),
              a = [-1.1, -0.5, 0, 0.5, 1.1].map((k) => {
                const h = q + k * r.range(0.7, 1),
                  way = v(-Math.cos(h), 0, -Math.sin(h));
                return skin(v(c.x, y + R * 0.12 * Math.sin(k * 2 + i), c.z), way, R * 2.6);
              });
            out.line(a, Math.max(fine, R * 0.12), -R * 0.065, { fold: true });
          }
    } else {
      if (sprawl && l !== legs[legs.length - 1]) {
        const next = legs[legs.indexOf(l) + 1],
          za = hip.z + T * 1.4,
          zb = next.hip.z - T * 1.5;
        for (const [y0, sag, wide, high] of [
          [-0.02, 0.06, 0.05, 0.016],
          [-0.13, 0.08, 0.045, 0.018],
          [-0.21, 0.05, 0.035, -0.012],
          [0.09, 0.03, 0.04, -0.01],
        ])
          out.line(
            [0, 0.25, 0.5, 0.75, 1].map((t) =>
              flank(sy + D * (y0 - sag * Math.sin(Math.PI * t) + r.range(-0.012, 0.012)), lerp(za, zb, t)),
            ),
            D * wide,
            D * high,
            { from: 0.3, to: 0.3 },
          );
      }
      for (const [a, b, ra, rb] of [
        [hip, knee, T, S],
        [knee, ankle, S, B],
        [ankle, ball, B, B],
      ] as const)
        for (const q of [-0.7, 0.9]) {
          const n = b.clone().sub(a).normalize(),
            side = v(-n.z, 0, n.x).normalize(),
            over = v(0, 0, 0).crossVectors(n, side);
          if (over.y < 0) over.negate();
          const w = side
            .multiplyScalar(q > 0 ? 1 : -1)
            .multiplyScalar(Math.cos(q))
            .addScaledVector(over, Math.sin(Math.abs(q)) * (q > 0 ? 1 : -0.6))
            .normalize()
            .negate();
          out.line(
            [0.12, 0.35, 0.6, 0.86].map((t) => skin(a.clone().lerp(b, t), w, lerp(ra, rb, t) * 2.6)),
            Math.max(cell * 1.2, lerp(ra, rb, 0.5) * 0.3),
            -lerp(ra, rb, 0.5) * 0.12,
          );
        }
    }
  }
  if ((upright || column) && plan.pairs > 1) {
    const last = girdles[girdles.length - 1],
      near = girdles[girdles.length - 2],
      a = last.z - near.z,
      y = last.p.y;
    out.line(
      [
        flank(y - D * 0.52, last.z - a * 0.28),
        flank(y - D * 0.36, last.z - a * 0.42),
        flank(y - D * 0.16, last.z - a * 0.56),
        flank(y - D * 0.0, last.z - a * 0.6),
      ],
      D * 0.06,
      D * 0.014 * lean,
    );
    out.line(
      [
        flank(y - D * 0.54, last.z - a * 0.42),
        flank(y - D * 0.38, last.z - a * 0.56),
        flank(y - D * 0.18, last.z - a * 0.68),
      ],
      D * 0.07,
      -D * 0.016 * lean,
    );
  }
  if (plan.pairs === 1) {
    const s = spine[spine.length - 1].p,
      m = spine[Math.floor(spine.length / 2)].p;
    out.line(
      [
        flank(s.y - D * 0.3, s.z - D * 0.25),
        flank(lerp(s.y, m.y, 0.5) - D * 0.24, lerp(s.z, m.z, 0.6)),
        flank(m.y - D * 0.08, m.z),
      ],
      D * 0.06,
      D * 0.013,
    );
    out.line([flank(s.y + D * 0.02, s.z - D * 0.1), flank(s.y - D * 0.16, s.z - D * 0.02)], D * 0.06, -D * 0.02);
  }

  for (const [a, b, wide, deep] of toes)
    out.line(
      [a, a.clone().lerp(b, 0.5), b].map((p) => skin(p, v(0, -1, 0), H * 0.2)),
      wide,
      -deep,
      { from: 0.6, to: 0.1 },
    );

  out.gain = 1.55;
  const neck = walker.neck,
    n = plan.neck.n,
    along = (t: number) => {
      const k = Math.min(n - 1, Math.floor(t * n));
      return neck[k].clone().lerp(neck[k + 1], t * n - k);
    };
  const ring = (t: number, a: number) => {
    const c = along(t),
      q = along(Math.min(1, t + 0.05))
        .sub(along(Math.max(0, t - 0.05)))
        .normalize(),
      nape = v(0, q.z, -q.y),
      way = v(-Math.cos(a), 0, 0).addScaledVector(nape, -Math.sin(a));
    return skin(c, way, neckR * 2.6);
  };
  if (!arch) {
    out.line(
      [0.08, 0.28, 0.5, 0.72, 0.92].map((t) => ring(t, -0.62 + 0.25 * t)),
      neckR * 0.15,
      -neckR * 0.075,
    );
    out.line(
      [0.05, 0.25, 0.48, 0.7, 0.9].map((t) => ring(t, -0.12 + 0.1 * t)),
      neckR * 0.2,
      neckR * 0.05,
    );
    out.line(
      [0.0, 0.2, 0.42, 0.64].map((t) => ring(t, 0.62)),
      neckR * 0.15,
      -neckR * 0.05,
    );
  }
  if (soft || sprawl)
    for (let i = 0, m = column ? 6 : 4; i < m; i++) {
      const t = 0.02 + i * (column ? 0.07 : 0.085) + r.range(-0.02, 0.02),
        a0 = r.range(-1.5, -0.75),
        a1 = a0 + r.range(0.9, 1.7),
        way = r.range(-0.045, 0.055),
        deep = r.range(0.45, 1.15);
      out.line(
        [0, 0.25, 0.5, 0.75, 1].map((u) =>
          ring(clamp(t + way * u + 0.012 * Math.sin(u * 5 + i), 0, 1), lerp(a0, a1, u)),
        ),
        Math.max(cell * 1.3, neckR * 0.075),
        -neckR * 0.05 * deep * (soft ? 1 : 0.6),
        { fold: true, from: r.range(0.1, 0.35), to: r.range(0.3, 0.5) },
      );
    }
  if (soft)
    for (let i = 0; i < 3; i++) {
      const t = 0.8 + i * 0.07 + r.range(-0.025, 0.025),
        a0 = r.range(-1.5, -0.9),
        a1 = a0 + r.range(0.8, 1.5);
      out.line(
        [0, 0.33, 0.66, 1].map((u) => ring(Math.min(1, t - 0.03 * u), lerp(a0, a1, u))),
        Math.max(cell * 1.3, neckR * 0.07),
        -neckR * 0.024,
        { fold: true, from: 0.3, to: 0.5 },
      );
    }

  out.gain = 1.35;
  const hs = head.skull,
    sn = head.snout,
    back = dir.clone().negate(),
    down = up.clone().negate(),
    eye = eyes[0],
    cheek = (y: number, z: number) => skin(P(0, y, z), X, L * 0.85),
    crown = (x: number, z: number) => skin(P(x, 0, z), down, L * 0.9),
    under = (x: number, z: number) => skin(P(x, 0, z), up, L * 0.9);
  if (eye) {
    const q = eye.p.clone().sub(P(0, 0, 0)),
      ey = q.dot(up) / L,
      ez = q.dot(dir) / L,
      R = eye.r,
      e = R / L,
      calm = clamp((0.08 - e) / 0.02, 0.15, 1);
    const rim = (k: number, a: number, b: number, m = 6) =>
      Array.from({ length: m + 1 }, (_, i) => {
        const w = lerp(a, b, i / m),
          p = eye.p
            .clone()
            .addScaledVector(eye.along, Math.cos(w) * k * R)
            .addScaledVector(eye.up, Math.sin(w) * k * R * 0.86);
        return skin(p, eye.out.clone().negate(), R * 3);
      });
    out.line(rim(2.0, 0.3, 2.6), R * 0.5, R * 0.12, { from: 0.45, to: 0.45 });
    out.line([cheek(ey + e * 0.9, ez - e * 2.3), cheek(ey - e * 0.2, ez - e * 3)], R * 1.5, -R * 0.3 * calm, {
      from: 0,
      to: 0,
    });
    out.line([cheek(ey - e * 1.0, ez + e * 1.75), cheek(ey - e * 2.2, ez + e * 3.0)], R * 0.6, -R * 0.16 * calm, {
      from: 0,
      to: 0,
    });
    for (const [k, a, b, h] of [
      [1.62, 0.5, 2.75, 0.085],
      [1.92, 0.9, 2.4, 0.05],
      [1.55, -2.6, -0.55, 0.07],
      [1.85, -2.4, -0.7, 0.055],
      [2.2, -2.1, -0.9, 0.04],
    ])
      out.line(
        rim(k, a + r.range(-0.1, 0.1), b + r.range(-0.1, 0.1)),
        Math.max(cell * 0.4, R * 0.1),
        -R * h * (soft ? 1 : 0.5),
        { fold: true },
      );
    for (let i = 0; i < 4; i++) {
      const a = Math.PI + r.range(-0.12, 0.12) + (i - 1.5) * 0.3,
        k = r.range(1.45, 1.6);
      out.line(
        [0, 0.5, 1].map((u) => {
          const w = a + 0.1 * u,
            m = lerp(k, k + r.range(0.6, 1.1), u);
          return skin(
            eye.p
              .clone()
              .addScaledVector(eye.along, Math.cos(w) * m * R)
              .addScaledVector(eye.up, Math.sin(w) * m * R),
            eye.out.clone().negate(),
            R * 3,
          );
        }),
        R * 0.09,
        -R * 0.05 * (soft ? 1 : 0.4),
        { fold: true },
      );
    }
    const crest = -0.05 - sn * 0.02;
    out.line(
      [
        cheek(ey - e * 2.1, ez - 0.3 * hs),
        cheek(ey - e * 2.0, ez - 0.08),
        cheek(ey - e * 2.0, ez + 0.05),
        cheek(lerp(ey - e * 2, crest, 0.6), lerp(ez, 0.7, 0.5)),
        cheek(crest, 0.68),
      ],
      L * 0.036,
      L * 0.011,
    );
    out.line(
      [
        cheek(ey - e * 3.4, ez + 0.06),
        cheek(lerp(-0.05 - sn * 0.2, ey - e * 3.4, 0.4), lerp(ez, 0.7, 0.55)),
        cheek(-0.06 - sn * 0.12, 0.7),
      ],
      L * 0.05,
      -L * 0.011,
    );
    out.line(
      [cheek(ey - e * 3.0, ez - 0.0), cheek(-hs * 0.22, ez + 0.045), cheek(-hs * 0.38, ez + 0.02)],
      L * 0.034,
      -L * 0.006,
    );
    out.line([cheek(-hs * 0.1, 0.02), cheek(-hs * 0.3, 0.06), cheek(-hs * 0.42, 0.16)], L * 0.04, L * 0.008);
    out.dot(crown(0, ez + 0.02), L * 0.055, -L * 0.013);
    out.line([crown(hs * 0.06, ez + 0.08), crown(sn * 0.16, 0.6), crown(sn * 0.17, 0.78)], L * 0.024, L * 0.007);
    out.line([crown(0, ez + 0.16), crown(0, 0.62), crown(0, 0.8)], L * 0.022, -L * 0.005);
  }
  out.line([under(0, 0.2), under(0, 0.42), under(0, 0.62)], L * 0.05, -L * 0.02);
  if (!head.beak) {
    const g = head.gape,
      my = (z: number) => mouthLine(z, 0.5),
      side = (z: number) => cheek(my(z), z);
    const c = side(g + 0.015),
      fine = Math.max(L * 0.0125, 0);
    if (c) {
      out.dot(c, L * 0.017, -L * 0.016);
      out.line(
        [
          cheek(my(g) + 0.045, g + 0.05),
          cheek(my(g) + 0.03, g - 0.015),
          cheek(my(g) - 0.02, g - 0.035),
          cheek(my(g) - 0.06, g - 0.005),
        ],
        fine,
        -L * 0.006,
        { fold: true, from: 0.4, to: 0.4 },
      );
      out.line(
        [
          cheek(my(g) + 0.075, g + 0.04),
          cheek(my(g) + 0.045, g - 0.04),
          cheek(my(g) - 0.03, g - 0.07),
          cheek(my(g) - 0.085, g - 0.02),
        ],
        fine * 1.1,
        -L * 0.0035,
        { fold: true, from: 0.45, to: 0.45 },
      );
    }
    if (nostril && head.face !== 'bill') {
      const ny = nostril[1],
        nz = nostril[2],
        w = nostril[0],
        near = (y: number, z: number) => cheek(y, z);
      out.line(
        [near(ny + sn * 0.22, nz - 0.06), near(ny + sn * 0.12, nz - 0.11), near(ny - sn * 0.1, nz - 0.12)],
        L * 0.016,
        -L * 0.009,
      );
      for (let i = 0; i < 6; i++) {
        const z = nz - 0.14 - i * 0.03 + r.range(-0.014, 0.014),
          y0 = ny + sn * r.range(-0.1, 0.32),
          y1 = my(z) + r.range(0.012, 0.06),
          b = r.range(-0.02, 0.02);
        out.line(
          [
            near(y0, z + r.range(0.005, 0.035)),
            near(lerp(y0, y1, 0.5), z - 0.012 + b),
            near(y1, z + r.range(-0.01, 0.03)),
          ],
          L * r.range(0.0075, 0.011),
          -L * r.range(0.0016, 0.0042) * (soft ? 1 : 0.4),
          { fold: true, from: r.range(0.2, 0.5), to: r.range(0.2, 0.5) },
        );
      }
      for (let i = 0; i < 4; i++) {
        const z = 0.87 - i * 0.042 + r.range(-0.01, 0.01),
          a = sn * r.range(0.2, 0.42);
        out.line(
          [crown(0, z), crown(a * 0.5, z - r.range(0.0, 0.012)), crown(a, z + r.range(-0.008, 0.012))],
          L * 0.009,
          -L * r.range(0.0012, 0.003) * (soft ? 1 : 0.4),
          { fold: true, from: 0, to: 0.7 },
        );
      }
      void w;
      void back;
    }
    for (let i = 0; i < 9; i++) {
      const z = lerp(Math.max(0.77, g + 0.06), 0.95, (i + r.range(0.1, 0.9)) / 9),
        s = i & 1 ? 1 : -1;
      out.line(
        [cheek(my(z) + s * 0.012, z), cheek(my(z) + s * r.range(0.03, 0.048), z + r.range(-0.01, 0.01))],
        L * 0.0075,
        -L * 0.0032,
        { from: 0, to: 0.6 },
      );
    }
  }
  return out.done();
}
