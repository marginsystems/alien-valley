import { Vector3, CatmullRomCurve3 } from 'three';
import { seeded, clamp, lerp, smooth } from './random.ts';
import { relief } from './relief.ts';
import type { Lines } from './relief.ts';
import type { Rig } from './rig.ts';
import type { Floats, Plan, Random } from './types.ts';
import type { Walker } from './walker.ts';

export interface ShapeInfo {
  sx?: number;
  tilt?: number;
  leg?: number;
  limb?: boolean;
  toe?: boolean;
  floor?: boolean;
  neck?: boolean;
  head?: boolean;
  jaw?: boolean;
  tail?: boolean;
  body?: boolean;
  knob?: boolean;
  horn?: boolean;
  soft?: boolean;
}

interface Chain {
  n: number;
  p: Float32Array;
  w: Float32Array;
  r: Float32Array;
  sx: number;
}

export interface Claw {
  points: Vector3[];
  r: number;
  leg: number;
  seg: number;
  nail?: boolean;
  side?: Vector3;
}

export interface EyeSocket {
  p: Vector3;
  r: number;
  blend: number;
  out: Vector3;
  up: Vector3;
  along: Vector3;
  high: number;
}

export type ToeGap = [Vector3, Vector3, number, number];

interface Box {
  low: Vector3;
  high: Vector3;
  cell: number;
  above?: number;
  below?: number;
  fine?: boolean;
  inner?: boolean;
  rank?: number;
}

export interface Flesh {
  pos: Floats;
  index: number[];
  total: number;
  lines: Lines;
  eyes: EyeSocket[];
  claws: Claw[];
  info: ShapeInfo[];
  shapes: number[][];
  one: (i: number, x: number, y: number, z: number) => number;
  dist1: (list: Int32Array, q: number, x: number, y: number, z: number) => number;
  listed: (c: number[], x: number, y: number, z: number, R: number) => Int32Array<ArrayBuffer>;
  field: (x: number, y: number, z: number, list: Int32Array, m: number) => number;
  full: (x: number, y: number, z: number, list?: Int32Array, m?: number) => number;
  all: Int32Array<ArrayBuffer>;
  count: number;
  data: Floats;
  P: (x: number, y: number, z: number) => Vector3;
  table: Floats;
  N: number;
  dz: number;
  z0: number;
  z1: number;
  dir: Vector3;
  up: Vector3;
  H0: Vector3;
  neckR: number;
  tailR: number;
  chestZ: number;
  inHead: (x: number, y: number, z: number, o: number[]) => number[];
  mouthLine: (z: number, x?: number) => number;
  nostril: number[];
  flatFeet: number[];
  cell: number;
  r: Random;
}

const KEY = 14;

export function sculpt(plan: Plan, walker: Walker, _rig: Rig): Flesh {
  const H = plan.height,
    D = plan.depth,
    W = plan.width / 2,
    r = seeded(plan.seed ^ 0x77aa),
    head = plan.head,
    L = head.length;
  const upright = plan.stance === 'upright',
    column = plan.stance === 'column',
    sprawl = plan.stance === 'sprawl',
    arch = plan.stance === 'arch';
  const shapes: number[][] = [],
    info: ShapeInfo[] = [],
    near1 = (sx: number) => (sx < 1 ? (2 * sx) / (1 + sx) : 1);
  const cone = (a: Vector3, b: Vector3, ra: number, rb: number, k = 0.5, o: ShapeInfo = {}) => {
    shapes.push([0, a.x, a.y, a.z, b.x, b.y, b.z, ra, rb, k * Math.min(ra, rb) * 2, o.sx ?? 1, near1(o.sx ?? 1), 0, 0]);
    info.push(o);
  };
  const egg = (c: Vector3, rx: number, ry: number, rz: number, k = 0.5, o: ShapeInfo = {}) => {
    shapes.push([1, c.x, c.y, c.z, rx, ry, rz, 0, 0, k * Math.min(rx, ry, rz) * 2, o.tilt ?? 0, 1, 0, 0]);
    info.push(o);
  };
  const chains: Chain[] = [],
    chain = (points: Vector3[], radii: number[], k: number, o: ShapeInfo = {}) => {
      {
        const w = points.map((p, i) =>
          points[Math.min(points.length - 1, i + 1)]
            .clone()
            .sub(points[Math.max(0, i - 1)])
            .normalize(),
        );
        chains.push({
          n: points.length,
          p: Float32Array.from(points.flatMap((p) => [p.x, p.y, p.z])),
          w: Float32Array.from(w.flatMap((p) => [p.x, p.y, p.z])),
          r: Float32Array.from(radii),
          sx: o.sx ?? 1,
        });
      }
      shapes.push([3, chains.length - 1, 0, 0, 0, 0, 0, 0, 0, k, 0, near1(o.sx ?? 1), 0, 0]);
      info.push(o);
    };
  const round = (points: Vector3[], m: number) => {
    const c = new CatmullRomCurve3(points, false, 'centripetal');
    return Array.from({ length: m + 1 }, (_, i) => c.getPoint(i / m));
  };
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z),
    mix = (a: Vector3, b: Vector3, t: number) => a.clone().lerp(b, t),
    off = (p: Vector3, x: number, y: number, z: number) => at(p.x + x, p.y + y, p.z + z);

  const spine = walker.spine.map((s) => s.p),
    z0 = spine[0].z,
    z1 = spine[spine.length - 1].z,
    first = walker.girdles[0],
    last = walker.girdles[walker.girdles.length - 1];
  const tailR = Math.max(plan.tail.thick / 2, D * 0.07),
    neckR = plan.neck.thick * 0.62;
  const lean = plan.agile && plan.stout < 0.45;
  let marks: number[][];
  if (plan.pairs === 1) {
    const f = z1,
      b = z0;
    marks = [
      [b, tailR * 0.95, tailR * 1.05, tailR * 0.85],
      [lerp(b, 0, 0.5), D * 0.2, D * 0.34, W * 0.62],
      [0, D * 0.26, D * 0.46, W * 0.92],
      [f * 0.38, D * 0.25, D * 0.6, W * 1.0],
      [f * 0.66, D * 0.24, D * 0.66, W * 0.92],
      [f * 0.87, D * 0.2, D * 0.46, W * 0.68],
      [f, neckR * 0.85, neckR * 1.05, neckR * 0.72],
    ];
  } else {
    const zh = first.z,
      zf = last.z,
      d = zf - zh;
    marks = [
      [z0, tailR * 0.95, tailR * 1.1, tailR * 0.85],
      [lerp(z0, zh, 0.5), D * 0.2, D * 0.4, W * 0.66],
      [zh, D * 0.25, D * (column ? 0.7 : lean ? 0.5 : sprawl ? 0.43 : arch ? 0.48 : 0.62), W * 0.94],
    ];
    const belly = column ? 0.74 : lean ? 0.56 : sprawl ? 0.42 : arch ? 0.5 : lerp(0.66, 0.78, plan.stout);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const legs4 = !sprawl && !arch,
        k = i - 1;
      marks.push([
        zh + d * t,
        D * (legs4 ? [0.24, 0.232, 0.268][k] : lerp(0.25, 0.27, t)),
        D *
          (legs4
            ? belly + (lean ? [-0.03, 0.08, 0.16] : column ? [0.0, 0.06, 0.06] : [-0.07, 0.055, 0.065])[k]
            : belly + (sprawl ? [0.02, 0.1, 0.07][k] : 0.05 * t)),
        W * (sprawl ? [0.98, 1.16, 1.08][k] : legs4 ? [0.93, 1.05, 1.0][k] : lerp(1.02, 0.98, t)) * (lean ? 0.93 : 1),
      ]);
    }
    marks.push(
      [
        zf,
        D * (sprawl || arch ? 0.29 : 0.31),
        D * (sprawl || arch ? 0.46 : lean ? 0.74 : 0.78),
        W * (sprawl || arch ? 0.95 : 0.9),
      ],
      [lerp(zf, z1, 0.5), D * 0.25, D * (sprawl || arch ? 0.42 : 0.68), W * (upright || column ? 0.78 : 0.88)],
      [z1, neckR * 1.05, neckR * 1.5, neckR * 0.92],
    );
  }
  const N = 96,
    table = new Float32Array((N + 1) * 4);
  for (let i = 0; i <= N; i++) {
    const z = lerp(z0, z1, i / N);
    let k = 0;
    while (k < marks.length - 2 && z > marks[k + 1][0]) k++;
    const a = marks[k],
      b = marks[k + 1],
      t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    const slope = (m: number, j: number) => {
      const p = marks[m - 1],
        q = marks[m],
        n = marks[m + 1];
      if (!p || !n) return 0;
      const u = (q[j] - p[j]) / (q[0] - p[0]),
        v = (n[j] - q[j]) / (n[0] - q[0]);
      return u * v <= 0 ? 0 : (2 * u * v) / (u + v);
    };
    const h = b[0] - a[0],
      t2 = t * t,
      t3 = t2 * t,
      y = k < marks.length ? 0 : 0;
    for (let j = 1; j <= 3; j++)
      table[i * 4 + j] =
        a[j] * (2 * t3 - 3 * t2 + 1) +
        slope(k, j) * h * (t3 - 2 * t2 + t) +
        b[j] * (3 * t2 - 2 * t3) +
        slope(k + 1, j) * h * (t3 - t2) +
        y;
    let s = 0;
    while (s < spine.length - 2 && z > spine[s + 1].z) s++;
    table[i * 4] = lerp(spine[s].y, spine[s + 1].y, (z - spine[s].z) / (spine[s + 1].z - spine[s].z));
  }
  shapes.push([2, 0, 0, 0, 0, 0, 0, 0, 0, D * 0.3, 0, 1, 0, 0]);
  info.push({ body: true });

  const claws: Claw[] = [],
    toes: ToeGap[] = [],
    legs = walker.legs.filter((l) => l.side > 0);
  for (const l of legs) {
    const g = l.g,
      { hip, knee, ankle, ball, tip } = l,
      T = g.thigh,
      S = g.shank,
      B = g.bony,
      [a, _b] = g.bone,
      id = { leg: walker.legs.indexOf(l) };
    const spineY = g.p.y,
      o = { ...id, limb: true };
    if (upright || column) {
      const fat = column ? 1.05 : 1,
        inn = hip.x * 0.8;
      if (g.kind === 'hind') {
        const mid = plan.pairs > 2 && l.g !== walker.girdles[0],
          rump = at(inn * 0.95, Math.min(spineY - D * 0.02, spineY + D * 0.2 - T * (mid ? 1.5 : 1.3)), hip.z - D * 0.1),
          sit = at(inn * 0.95, hip.y + D * 0.02, hip.z - a * (column ? 0.3 : 0.42));
        cone(
          off(hip, -hip.x * 0.08, D * 0.06, 0),
          knee,
          T * (column ? 1.36 : 1.6),
          S * (column ? 1.1 : 1.2 * fat),
          0.8,
          o,
        );
        cone(rump, mix(hip, knee, 0.55), T * 1.45, T * 1.1, 0.7, o);
        cone(sit, off(mix(knee, ankle, 0.16), 0, 0, -S * 0.55), T * 1.15 * fat, S * 0.62, 0.7, o);
        cone(off(hip, 0, 0, a * 0.22), off(knee, 0, S * 0.25, S * 0.3), T * 1.0, S * 0.72, 0.6, o);
        cone(
          off(knee, -hip.x * 0.1, T * 0.5, T * 0.1),
          at(inn * 0.9, spineY - D * 0.42, hip.z + D * 0.5),
          T * 0.62,
          T * 0.5,
          1.3,
          o,
        );
        cone(knee, ankle, S * 1.06, B * (column ? 1.02 : 0.86), 0.5, o);
        cone(
          off(mix(knee, ankle, 0.08), 0, 0, -S * 0.45),
          off(mix(knee, ankle, 0.58), 0, 0, -B * 0.42),
          S * 0.84,
          B * 0.72,
          0.7,
          o,
        );
        cone(off(mix(knee, ankle, 0.5), 0, 0, -B * 0.5), off(ankle, 0, B * 0.1, -B * 0.62), B * 0.5, B * 0.62, 0.6, o);
        egg(off(knee, 0, 0, S * 0.42), S * 0.72, S * 0.82, S * 0.62, 0.5, o);
      } else {
        const blade = at(inn * 0.92, spineY + D * 0.12, hip.z - D * 0.16);
        cone(blade, off(hip, 0, 0, T * 0.2), T * 1.15, T * 1.4 * fat, 0.8, o);
        cone(off(hip, 0, 0, T * 0.15), knee, T * 1.42 * fat, S * 1.12 * fat, 0.55, o);
        cone(off(blade, 0, -D * 0.2, -D * 0.16), off(knee, 0, S * 0.15, -S * 0.15), T * 1.08, S * 0.86, 0.9, o);
        cone(knee, ankle, S * 1.02, B * (column ? 0.98 : 0.84), 0.5, o);
        cone(
          off(mix(knee, ankle, 0.06), 0, 0, S * 0.3),
          off(mix(knee, ankle, 0.5), 0, 0, B * 0.2),
          S * 0.82,
          B * 0.7,
          0.7,
          o,
        );
        cone(
          at(hip.x * 0.25, hip.y - D * 0.1, hip.z + T * 0.8),
          off(hip, -hip.x * 0.1, -T * 0.4, T * 0.5),
          T * 1.05,
          T * 1.0,
          0.8,
          o,
        );
        if (!column) egg(off(ankle, 0, 0, B * 0.1), B * 0.92, B * 1.25, B * 0.86, 0.25, o);
      }
      if (column) cone(ankle, off(ball, 0, 0, -B * 0.1), B * 0.9, B * 0.86, 0.15, o);
      else
        chain(
          [0, 0.22, 0.5, 0.78, 1].map((t) => off(mix(ankle, ball, t), 0, 0, -B * 0.1 * t)),
          [0.8, 0.76, 0.72, 0.76, 0.86].map((q) => B * q),
          B * 0.55,
          { ...o, sx: 0.86 },
        );
      if (!column) egg(off(ball, 0, g.sole * 0.1, 0), B * 1.0, B * 0.95, B * 1.05, 0.35, o);
    } else if (sprawl) {
      const root = at(hip.x * 0.45, hip.y + T * 0.1, hip.z);
      cone(root, hip, T * 1.35, T * 1.25, 0.8, o);
      cone(hip, knee, T * 1.2, S * 1.0, 0.6, o);
      cone(off(hip, 0, 0, -T * 0.5), off(mix(hip, knee, 0.7), 0, 0, -S * 0.3), T * 0.85, S * 0.7, 0.7, o);
      cone(knee, ankle, S * 1.02, B * 0.95, 0.5, o);
      cone(off(mix(knee, ankle, 0.1), S * 0.1, 0, -S * 0.25), mix(knee, ankle, 0.6), S * 0.75, B * 0.7, 0.7, o);
      cone(ankle, ball, B * 0.95, B * 0.85, 0.6, o);
      egg(off(ball, 0, 0, 0), B * 1.15, g.sole * 1.05, B * 1.15, 0.6, o);
    } else {
      const root = at(hip.x * 0.35, hip.y + T * 0.05, hip.z * 0.9);
      cone(root, hip, T * 1.3, T * 1.25, 0.8, o);
      const bow = (p: Vector3, q: Vector3, k: number) => {
        const m = mix(p, q, 0.5),
          d = q.clone().sub(p);
        return m.addScaledVector(at(-d.y * Math.sign(d.x || 1), Math.abs(d.x), 0).normalize(), d.length() * k);
      };
      chain(
        round([hip, bow(hip, knee, 0.05), knee], 8),
        Array.from({ length: 9 }, (_, i) => lerp(T * 1.12, S * 0.8, i / 8) * (1 + 0.16 * Math.sin((i / 8) * Math.PI))),
        T * 0.5,
        o,
      );
      egg(knee, S * 1.02, S * 1.02, S * 1.02, 0.6, o);
      chain(
        round([knee, bow(knee, ankle, 0.045), ankle], 8),
        Array.from({ length: 9 }, (_, i) => lerp(S * 0.84, B * 0.82, i / 8) * (1 + 0.13 * Math.sin((i / 8) * Math.PI))),
        S * 0.5,
        o,
      );
      egg(ankle, B * 1.05, B * 1.05, B * 1.05, 0.6, o);
      cone(ankle, mix(ball, ankle, 0.3), B * 0.84, g.sole * 1.15, 0.5, o);
    }
    const fwd = tip.clone().sub(ball).setY(0).normalize(),
      out = at(fwd.z, 0, -fwd.x),
      long = g.toe,
      toe = { ...o, toe: true };
    if (arch)
      claws.push({
        points: [
          mix(ball, ankle, 0.36),
          off(mix(ball, ankle, 0.15), fwd.x * g.sole * 0.35, 0, fwd.z * g.sole * 0.35),
          at(ball.x + fwd.x * g.sole * 0.1, 0, ball.z + fwd.z * g.sole * 0.1),
        ],
        r: g.sole * 1.18,
        leg: id.leg,
        seg: 2,
      });
    else if (g.hoof) {
      const top1 = Math.max(g.sole * 1.5, B * 1.5),
        y = (q: number[]) => at(ball.x + fwd.x * long * q[0], q[1], ball.z + fwd.z * long * q[0]);
      cone(off(ball, 0, top1 * 0.95, 0), y([0.13, top1 * 0.8]), B * 0.92, B * 0.86, 0.6, toe);
      for (const e of [-1, 1]) {
        const o1 = (p: Vector3) => p.addScaledVector(out, e * B * 0.47);
        egg(o1(y([-0.26, top1 * 0.95])), B * 0.3, B * 0.36, B * 0.3, 0.3, toe);
        claws.push({
          points: [o1(y([0.08, top1 * 0.98])), o1(y([0.24, top1 * 0.5])), o1(y([0.36, 0]))],
          r: B * 0.74,
          leg: id.leg,
          seg: 3,
          nail: true,
          side: out.clone(),
        });
      }
    } else if (column) {
      const R = B * 1.04,
        cx = ball.x + fwd.x * R * 0.12,
        cz = ball.z + fwd.z * R * 0.12;
      cone(
        at(cx, g.sole * 1.6, cz),
        at(cx + fwd.x * R * 0.06, R * 0.8, cz + fwd.z * R * 0.06),
        R * 0.84,
        R * 0.98,
        0.15,
        { ...toe, floor: true },
      );
      for (let i = 0; i < g.toes; i++) {
        const q = (i - (g.toes - 1) / 2) * 0.5,
          d = fwd.clone().multiplyScalar(Math.cos(q)).addScaledVector(out, Math.sin(q)),
          w = R * (g.toes > 4 ? 0.19 : 0.23);
        const px = cx + fwd.x * R * 0.06,
          pz = cz + fwd.z * R * 0.06,
          s = (q: number[]) => at(px + d.x * R * q[0], R * q[1], pz + d.z * R * q[0]);
        egg(s([0.93, 0.36]), w * 1.12, R * 0.36, w * 1.05, 0.35, toe);
        claws.push({
          points: [s([0.93, 0.58]), s([1.04, 0.36]), s([1.11, 0.04])],
          r: w * 1.0,
          leg: id.leg,
          seg: 3,
          nail: true,
          side: out.clone(),
        });
      }
    } else {
      const n = g.toes,
        wide = sprawl ? 0.62 : n === 2 ? 0.3 : 0.42,
        thin = g.sole * (n > 3 ? 0.8 : 0.95);
      cone(
        off(ball, 0, g.sole * 0.25, 0),
        at(ball.x + fwd.x * long * 0.3, g.sole * 0.82, ball.z + fwd.z * long * 0.3),
        B * 0.92,
        B * 0.82,
        0.7,
        toe,
      );
      for (let i = 0; i < n; i++) {
        const q = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * wide,
          d = fwd.clone().multiplyScalar(Math.cos(q)).addScaledVector(out, Math.sin(q)),
          m = long * (1 - Math.abs(q) * 0.28),
          s = B * 0.42 * Math.sign(q || 1) * (n === 1 ? 0 : Math.abs(q) / wide);
        const p0 = at(ball.x + out.x * s, g.sole * 0.6, ball.z + out.z * s),
          p1 = at(p0.x + d.x * m * 0.55, thin * 0.98, p0.z + d.z * m * 0.55),
          p2 = at(p0.x + d.x * m * 0.94, thin * 0.74, p0.z + d.z * m * 0.94);
        cone(p0, p1, thin * 0.84, thin * 0.84, 0.28, toe);
        cone(p1, p2, thin * 0.84, thin * 0.7, 0.4, toe);
        egg(off(p1, 0, thin * 0.12, 0), thin * 0.92, thin * 0.96, thin * 0.98, 0.3, toe);
        cone(
          at(p2.x - d.x * thin * 0.55, thin * 1.0, p2.z - d.z * thin * 0.55),
          at(p2.x + d.x * thin * 0.22, thin * 0.98, p2.z + d.z * thin * 0.22),
          thin * 0.72,
          thin * 0.7,
          0.4,
          toe,
        );
        if (i) {
          const e = q - wide / Math.max(1, n - 1),
            h = fwd.clone().multiplyScalar(Math.cos(e)).addScaledVector(out, Math.sin(e));
          toes.push([
            at(ball.x + h.x * long * 0.12, 0, ball.z + h.z * long * 0.12),
            at(ball.x + h.x * long * 0.85, 0, ball.z + h.z * long * 0.85),
            thin * 0.42,
            thin * 0.42,
          ]);
        }
        const c = thin * (sprawl ? 1.9 : 1.55);
        claws.push({
          points: [
            at(p2.x - d.x * thin * 0.2, thin * 0.9, p2.z - d.z * thin * 0.2),
            at(p2.x + d.x * c * 0.62, thin * 0.98, p2.z + d.z * c * 0.62),
            at(p2.x + d.x * c * 1.25, thin * 0.12, p2.z + d.z * c * 1.25),
          ],
          r: thin * 0.62,
          leg: id.leg,
          seg: 3,
        });
      }
    }
  }

  const neck = walker.neck,
    n = plan.neck.n,
    H0 = walker.head.base,
    dir = walker.head.dir.clone(),
    up = walker.head.up.clone();
  const skullR = L * head.skull * 0.5,
    neckEnd = Math.min(neckR * 0.82, skullR * 0.92);
  const way = round([spine[spine.length - 2].clone().lerp(neck[0], 0.5), ...neck.map((p) => p.clone())], n * 4),
    thickAt = (t: number) =>
      lerp(neckR * (sprawl || arch ? 1.05 : 1.32), neckEnd, Math.pow(clamp(t, 0, 1), 0.6) * smooth(-0.06, 0.34, t));
  chain(
    way,
    way.map((p, i) => thickAt((i / way.length - 0.12) / 0.88)),
    neckR * 0.7,
    { neck: true, sx: 0.8 },
  );
  chain(
    way.map((p, i) => {
      const q = way[Math.min(way.length - 1, i + 1)]
        .clone()
        .sub(way[Math.max(0, i - 1)])
        .normalize();
      return p.clone().add(at(0, q.z, -q.y).multiplyScalar(thickAt(i / way.length) * 0.42));
    }),
    way.map((p, i) => thickAt(i / way.length) * lerp(0.78, 0.7, i / way.length)),
    neckR * 0.5,
    { neck: true, sx: 0.72 },
  );
  if (plan.extras.dewlap && !arch) {
    const m = plan.extras.dewlap * D;
    for (let i = 0; i < n; i++)
      cone(
        off(neck[i], 0, -neckR * (0.8 - (i / n) * 0.3) - m * 0.25, neckR * 0.2),
        off(neck[i + 1], 0, -neckR * 0.62 - m * lerp(0.3, 0.1, (i + 1) / n), 0),
        m * 0.42,
        m * 0.34,
        1,
        { neck: true, sx: 0.42, soft: true },
      );
  }

  const P = (x: number, y: number, z: number) =>
    at(0, 0, 0)
      .copy(H0)
      .addScaledVector(up, y * L)
      .addScaledVector(dir, z * L)
      .setX(x * L);
  const hs = head.skull,
    hb = head.broad,
    sn = head.snout,
    sw = head.snoutWide / head.snout,
    face = { head: true },
    long = upright || column;
  const gapeAt = head.gape,
    pr = head.profile,
    bill = head.face === 'bill',
    _broad = head.face === 'broad';
  const top = (z: number) =>
    lerp(hs * 0.1, -0.04, smooth(0.2, 0.9, z)) + pr * Math.sin(Math.PI * clamp((z - 0.3) / 0.62, 0, 1));
  cone(P(0, 0.0, 0.06), P(0, hs * 0.08, 0.3), L * hs * 0.48, L * hs * 0.45, 0.5, { ...face, sx: hb / hs });
  {
    const z = [0.26, 0.4, 0.55, 0.7, 0.82, 0.93],
      end = sn * 0.5,
      rad = (q: number) => lerp(hs * 0.4, end, smooth(0.2, 0.82, q)) * (q > 0.85 ? 0.8 : 1);
    const wide = (q: number) => lerp(hb / hs, sw, smooth(0.3, 0.72, q));
    void wide;
    chain(
      z.map((q) => P(0, top(q) - rad(q) * 0.12, q)),
      z.map((q) => L * rad(q)),
      L * hs * 0.3,
      { ...face, sx: clamp(sw * 0.82, 0.55, 1) },
    );
    if (sw > 1)
      for (const e of [0.5, 1])
        cone(
          P(0, -0.0, 0.42),
          P(end * (sw - 1) * e, top(0.86) - end * 0.15, bill ? 0.9 : 0.84),
          L * hs * 0.3,
          L * end * 0.92,
          0.8,
          face,
        );
  }
  if (!bill) {
    egg(P(0, top(0.9) - sn * 0.12, 0.9), L * sn * 0.44 * Math.max(1, sw * 0.92), L * sn * 0.36, L * 0.085, 0.6, face);
  }
  chain(
    [P(0, -hs * 0.36, 0.1), P(0, -hs * 0.36, 0.34), P(0, -0.05 - sn * 0.46, 0.6), P(0, -0.05 - sn * 0.42, 0.84)],
    [L * hs * 0.19, L * hs * 0.17, L * sn * 0.25, L * sn * 0.2],
    L * hs * 0.2,
    { ...face, jaw: true, sx: clamp((hb / hs) * 1.1, 0.8, 1) },
  );
  if (sw > 1.2)
    cone(
      P(hb * 0.22, -hs * 0.34, 0.3),
      P(sn * 0.5 * (sw - 0.8), -0.05 - sn * 0.4, 0.82),
      L * hs * 0.15,
      L * sn * 0.2,
      0.8,
      { ...face, jaw: true },
    );
  cone(P(hb * 0.3, -hs * 0.16, 0.1), P(hb * 0.29, -hs * 0.3, 0.36), L * hs * 0.22, L * hs * 0.14, 0.7, face);
  cone(
    P(hb * 0.24, -hs * 0.16, 0.28),
    P(sn * Math.min(sw, 1.2) * 0.2, -0.045, Math.min(0.72, gapeAt + 0.06)),
    L * hs * 0.24,
    L * sn * 0.3,
    1,
    face,
  );
  cone(
    P(hb * 0.34, hs * 0.0, 0.22),
    P(sn * sw * 0.34, top(0.7) - sn * 0.22, 0.68),
    L * hs * 0.11,
    L * sn * 0.13,
    0.7,
    face,
  );
  cone(
    P(hb * 0.3, hs * 0.28, head.eyeAt - 0.13),
    P(hb * 0.23 + sn * sw * 0.07, hs * 0.23 + pr * 0.3, head.eyeAt + 0.15),
    L * lerp(0.035, 0.06, head.brow),
    L * 0.022,
    1.1,
    face,
  );
  if (head.beak) {
    cone(P(0, top(0.7) - sn * 0.2, 0.7), P(0, -0.1, 1.02), L * sn * 0.5, L * sn * 0.1, 0.35, {
      ...face,
      sx: 0.7,
      horn: true,
    });
    if (sw > 1)
      for (const e of [0.5, 1])
        cone(
          P(0, top(0.7) - sn * 0.2, 0.7),
          P(sn * 0.5 * (sw - 1) * e, -0.08, 0.95),
          L * sn * 0.46,
          L * sn * 0.22,
          0.4,
          { ...face, horn: true },
        );
  }

  const x = plan.extras;
  if (x.horns === 'crest') {
    const t = clamp(x.hornLength / L, 0.35, 0.8),
      keel = [
        [0.6, hs * 0.16 + pr],
        [0.38, hs * 0.42 + t * 0.1],
        [0.14, hs * 0.46 + t * 0.3],
        [-0.1 - t * 0.12, hs * 0.42 + t * 0.46],
        [-0.26 - t * 0.28, hs * 0.3 + t * 0.52],
      ],
      foot = [
        [0.6, hs * 0.1 + pr],
        [0.38, hs * 0.3],
        [0.16, hs * 0.36],
        [0.02, hs * 0.3],
        [-0.06, hs * 0.2],
      ],
      R = [0.03, 0.1, 0.15, 0.12, 0.045];
    for (const u of [0, 0.34, 0.67, 1])
      chain(
        keel.map((k, i) => P(0, lerp(foot[i][1], k[1], u), lerp(foot[i][0], k[0], u))),
        R.map((v) => L * v * lerp(1.1, 1, u)),
        L * 0.09,
        { ...face, sx: lerp(0.5, 0.3, u) },
      );
  }
  const sleeve = (a: Vector3, b: Vector3, ra: number, rb: number, k = 0.7) => cone(a, b, L * ra, L * rb, k, face),
    hl = x.hornLength / L;
  if (x.horns === 'swept') {
    const q = seeded(plan.seed ^ 0x1234);
    for (let k = 0; k < x.hornPairs; k++) {
      const s = 1 - k * 0.35,
        y = q.range(0.1, 0.7),
        o = q.range(0.15, 0.5),
        a = P(hb * 0.2, hs * 0.28, 0.2 - k * 0.1),
        b = P(hb * 0.34 + hl * o * 0.35 * s, hs * 0.5 + hl * 0.28 * s, 0.1 - k * 0.12 - hl * 0.12);
      void y;
      sleeve(a, mix(a, b, 0.52), 0.088 * s, 0.07 * s);
    }
  }
  if (x.horns === 'brow') {
    const a = P(hb * 0.3, hs * 0.2, 0.36),
      b = P(hb * 0.42, hs * 0.52, 0.37);
    sleeve(a, mix(a, b, 0.5), 0.07, 0.052);
  }
  if (x.horns === 'nose') {
    const a = P(0, 0.02, 0.74),
      b = P(0, 0.12 + hl * 0.3, 0.77);
    sleeve(a, mix(a, b, 0.62), 0.1, 0.078);
  }
  if (x.ears) {
    const e = x.ears,
      a = P(hb * 0.26, hs * 0.2, 0.1),
      b = P(hb * 0.4, hs * 0.31, 0.1);
    sleeve(a, b, e * 0.22, e * 0.115, 1.2);
  }
  if (x.ridge === 'knobs') {
    const zs = z0 + D * 0.2,
      n = Math.round(clamp((z1 - zs) / (D * 0.16), 6, 18));
    for (let i = 0; i < n; i++)
      for (const row of [0, 1, 2]) {
        const z = lerp(zs, z1 - D * 0.1, (i + (row & 1) * 0.5) / n),
          a = [0.0, 0.55, 1.0][row],
          k = clamp(Math.round(((z - z0) / (z1 - z0)) * N), 0, N) * 4,
          slim = plan.pairs === 1 && i < n * 0.5;
        let s = 0;
        while (s < spine.length - 2 && z > spine[s + 1].z) s++;
        const cy = lerp(spine[s].y, spine[s + 1].y, (z - spine[s].z) / (spine[s + 1].z - spine[s].z)),
          m = D * lerp(0.05, 0.035, row / 2) * r.range(0.8, 1.2);
        egg(
          at(
            Math.sin(a) * (slim ? Math.min(W * 0.82, table[k + 3] * 0.82) : W * 0.82),
            cy + Math.cos(a) * (slim ? Math.min(D * 0.255, table[k + 1]) : D * 0.255),
            z,
          ),
          m,
          m * 0.8,
          m * 1.35,
          0.35,
          { knob: true },
        );
      }
  }

  const tail = walker.tail;
  if (plan.tail.n) {
    const tip = plan.form === 'strider' ? 0.026 : sprawl ? 0.022 : 0.012;
    const pts = round([spine[1].clone().lerp(tail[0].p, 0.6), ...tail.map((q) => q.p.clone())], plan.tail.n * 3),
      f = (t: number) =>
        Math.max(
          tailR * (plan.tail.heavy ? Math.pow(1 - t, 0.85) * 0.95 + 0.05 : lerp(1, 0.42, t)),
          H * tip,
          plan.extras.club ? D * 0.07 * t : 0,
        );
    chain(
      pts,
      pts.map((p, i) => f(clamp((i / (pts.length - 1) - 0.06) / 0.94, 0, 1))),
      tailR * 0.8,
      { tail: true, sx: plan.tail.heavy ? 0.82 : 1 },
    );
  }
  if (plan.extras.club && plan.tail.n) {
    const t = tail[plan.tail.n].p;
    egg(t, D * 0.2, D * 0.15, D * 0.24, 0.4, { tail: true, horn: true });
    egg(off(t, D * 0.13, 0, 0), D * 0.12, D * 0.1, D * 0.13, 0.4, { tail: true, horn: true });
  }

  const count = shapes.length,
    data = new Float32Array(count * KEY);
  shapes.forEach((s, i) => data.set(s, i * KEY));
  const soft = H * 0.012,
    dz = (z1 - z0) / N;
  function one(i: number, x: number, y: number, z: number) {
    const o = i * KEY;
    if (data[o] === 0) {
      const ax = data[o + 1],
        ay = data[o + 2],
        az = data[o + 3],
        bx = data[o + 4] - ax,
        by = data[o + 5] - ay,
        bz = data[o + 6] - az,
        px = x - ax,
        py = y - ay,
        pz = z - az;
      let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const sx = data[o + 10],
        qx = (px - bx * t) / sx,
        qy = py - by * t,
        qz = pz - bz * t,
        d = Math.sqrt(qx * qx + qy * qy + qz * qz) - (data[o + 7] + (data[o + 8] - data[o + 7]) * t);
      return sx < 1 ? d * lerp(1, sx, 0.5) : d;
    }
    if (data[o] === 1) {
      const rx = data[o + 4],
        ry = data[o + 5],
        rz = data[o + 6],
        qx = (x - data[o + 1]) / rx,
        qy = (y - data[o + 2]) / ry,
        qz = (z - data[o + 3]) / rz;
      const a = Math.sqrt(qx * qx + qy * qy + qz * qz),
        b = Math.sqrt((qx * qx) / (rx * rx) + (qy * qy) / (ry * ry) + (qz * qz) / (rz * rz));
      return a < 1e-6 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
    }
    if (data[o] === 3) {
      const { n, p, w, r, sx } = chains[data[o + 1]];
      let best = 1e9,
        own = 0;
      for (let i = 0; i < n - 1; i++) {
        const q = i * 3,
          bx = p[q + 3] - p[q],
          by = p[q + 4] - p[q + 1],
          bz = p[q + 5] - p[q + 2],
          px = x - p[q],
          py = y - p[q + 1],
          pz = z - p[q + 2];
        let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = (px - bx * t) / sx,
          qy = py - by * t,
          qz = pz - bz * t,
          d = qx * qx + qy * qy + qz * qz;
        if (d < best) {
          best = d;
          own = i;
        }
      }
      {
        let q = own * 3,
          d0 = (x - p[q]) * w[q] + (y - p[q + 1]) * w[q + 1] + (z - p[q + 2]) * w[q + 2];
        if (d0 < 0)
          while (d0 < 0 && own > 0) {
            own--;
            q -= 3;
            d0 = (x - p[q]) * w[q] + (y - p[q + 1]) * w[q + 1] + (z - p[q + 2]) * w[q + 2];
          }
        else
          while (own < n - 2 && (p[q + 3] - x) * w[q + 3] + (p[q + 4] - y) * w[q + 4] + (p[q + 5] - z) * w[q + 5] < 0) {
            own++;
            q += 3;
            d0 = (x - p[q]) * w[q] + (y - p[q + 1]) * w[q + 1] + (z - p[q + 2]) * w[q + 2];
          }
        const d1 = (p[q + 3] - x) * w[q + 3] + (p[q + 4] - y) * w[q + 4] + (p[q + 5] - z) * w[q + 5],
          all1 = d0 + d1;
        if (all1 > 1e-9) {
          let t = d0 / all1;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = (x - p[q] - (p[q + 3] - p[q]) * t) / sx,
            qy = y - p[q + 1] - (p[q + 4] - p[q + 1]) * t,
            qz = z - p[q + 2] - (p[q + 5] - p[q + 2]) * t;
          best = Math.sqrt(qx * qx + qy * qy + qz * qz) - (r[own] + (r[own + 1] - r[own]) * t);
        } else best = Math.sqrt(best) - r[own];
      }
      return sx < 1 ? best * (1 + sx) * 0.5 : best;
    }
    const c = clamp(z, z0, z1),
      f = (c - z0) / dz,
      i0 = Math.min(N - 1, f | 0),
      t = f - i0,
      j = i0 * 4,
      k = j + 4;
    const cy = table[j] + (table[k] - table[j]) * t,
      dy = y - cy,
      h = dy > 0 ? table[j + 1] + (table[k + 1] - table[j + 1]) * t : table[j + 2] + (table[k + 2] - table[j + 2]) * t,
      w = table[j + 3] + (table[k + 3] - table[j + 3]) * t;
    const qx = Math.pow(Math.abs(x) / w, 2.25),
      qy = Math.pow(Math.abs(dy) / h, 2.1),
      a = Math.pow(qx + qy, 1 / 2.17),
      m = Math.sqrt(x * x + dy * dy),
      d = a < 1e-5 ? -Math.min(w, h) : m * (1 - 1 / a);
    const past = Math.abs(z - c),
      over = z > c ? past : (past * past) / (past + D * 0.22);
    return over ? Math.sqrt(Math.max(d, 0) ** 2 + over * over) + Math.min(d, 0) : d;
  }
  const eyes: EyeSocket[] = [];
  const face01 = (o: number[]) =>
    smooth(-0.42, -0.18, o[2]) * smooth(0.85, 0.6, Math.abs(o[1])) * smooth(1.0, 0.7, o[0]);
  const inHead = (x: number, y: number, z: number, o: number[]) => {
    const ry = y - H0.y,
      rz = z - H0.z;
    o[0] = x / L;
    o[1] = (ry * up.y + rz * up.z) / L;
    o[2] = (ry * dir.y + rz * dir.z) / L;
    return o;
  };
  let lines: Lines | null = null;
  let far = H * 0.05,
    wide = 2.6;
  const crest = plan.extras.ridge === 'spines' || plan.extras.ridge === 'plates' || plan.extras.ridge === 'sail';
  const h3 = [0, 0, 0],
    ribs = column ? 0.3 : upright && !lean ? lerp(1.1, 0.3, plan.stout) : 1,
    folds = plan.skin.kind === 'hide' ? 1 : plan.skin.kind === 'smooth' ? 0.35 : 0.15;
  const chestZ = plan.pairs === 1 ? z1 * 0.5 : lerp(first.z, last.z, 0.68),
    front = sn * Math.max(0.6, sw),
    mouthLine = (z: number, x = 1) =>
      lerp(-hs * 0.33, -0.05 - sn * 0.24, smooth(head.gape - 0.05, 0.88, z)) -
      0.02 * smooth(0.14, 0, z - head.gape) +
      (head.beak || bill ? 0 : (0.2 * sn * Math.exp(-((x / (front * 0.17)) ** 2)) - 0.05 * sn) * smooth(0.82, 0.96, z)),
    gape = head.gape;
  const nostril = bill
    ? [sn * sw * 0.2, top(0.86) + sn * 0.16, 0.72]
    : [sn * Math.max(1, sw * 0.92) * 0.25, top(0.9) + sn * 0.02 + 0.02, 0.98];
  function detail(d: number, x: number, y: number, z: number) {
    if (d > far || d < -far) return d;
    inHead(x, y, z, h3);
    const hx = h3[0],
      hy = h3[1],
      hz = h3[2],
      atHead = hz > -0.15 && Math.abs(hy) < 0.6 && hx < 0.7;
    if (!atHead && (d > H * 0.036 || d < -H * 0.036)) return d;
    if (lines) d -= lines.at(x, y, z);
    if (atHead) {
      const e = (hy - mouthLine(hz, hx)) * lerp(0.66, 1, smooth(0.66, 0.8, hz)),
        tip = smooth(0.8, 0.93, hz);
      d += L * (head.beak ? 0.01 : 0.017) * Math.exp(-((e / 0.011) ** 2)) * smooth(gape - 0.06, gape + 0.05, hz);
      if (!head.beak || hz < 0.8)
        d -=
          L *
          lerp(0.007, 0.0035, tip) *
          Math.exp(-(((Math.abs(e) - 0.026) / 0.018) ** 2)) *
          smooth(gape, gape + 0.12, hz);
      if (!head.beak && !bill && e > 0)
        d += L * 0.011 * Math.exp(-((hx / 0.007) ** 2)) * smooth(0.88, 0.96, hz) * smooth(sn * 0.5, sn * 0.3, e);
      const hole = bill ? 1 : clamp(Math.sqrt(sn * sn * 26 * Math.max(1, sw * 0.8)), 1, 1.7),
        nx = hx - nostril[0],
        ny = hy - nostril[1] + 0.02,
        nz = hz - nostril[2] + 0.03,
        nu = nx * 0.86 + ny * 0.5,
        nv = ny * 0.86 - nx * 0.5,
        q =
          (bill
            ? nx * nx + ny * ny * 2.2 + nz * nz * 0.8
            : (nu * nu * 0.75 + nv * nv * 2.6) / (hole * hole) + nz * nz * 0.55) / 0.0011;
      d +=
        L * 0.046 * hole * Math.exp(-q * q * 0.6 - q * 0.4) -
        L * 0.012 * Math.exp(-(((Math.sqrt(q) - 1.7) / 0.7) ** 2));
      for (const o of eyes) {
        const ex = x - o.p.x,
          ey = y - o.p.y,
          ez = z - o.p.z,
          s = Math.sqrt(ex * ex + ey * ey + ez * ez);
        if (s > o.r * wide) continue;
        const lid = s - o.r * 1.17,
          k = o.r * o.blend,
          h = Math.max(k - Math.abs(d - lid), 0) / k;
        d = Math.min(d, lid) - h * h * k * 0.25;
        const a = (ex * o.out.x + ey * o.out.y + ez * o.out.z) / o.r,
          b = (ex * o.up.x + ey * o.up.y + ez * o.up.z) / o.r,
          c = (ex * o.along.x + ey * o.along.y + ez * o.along.z) / o.r;
        const cc = Math.min(1, c * c),
          u = Math.sqrt(
            ((b - 0.04 + c * 0.12) / (o.high * (1 - (c > 0 ? 0.42 : 0.3) * cc))) ** 2 + (c / (c > 0 ? 1.1 : 0.98)) ** 2,
          ),
          cut = a < -0.1 ? 9 : (1 - u) * o.r * 0.62,
          kk = o.r * 0.1;
        const g = Math.max(kk - Math.abs(d - cut), 0) / kk;
        if (a > -0.1) d = Math.max(d, cut) + g * g * kk * 0.25;
        if (a > 0) d -= o.r * 0.055 * Math.exp(-(((u - 1.17) / 0.13) ** 2));
      }
    }
    const free = 1 - face01(h3);
    if (free > 0 && z > z0 && z < z1) {
      const f = clamp((z - z0) / dz, 0, N - 0.001),
        j = (f | 0) * 4,
        cy = table[j],
        dy = (y - cy) / D,
        flank = smooth(-0.62, -0.3, dy) * (1 - smooth(-0.02, 0.2, dy)) * smooth(W * 0.45, W * 0.75, x);
      const chest = Math.exp(-(((z - chestZ) / (D * 0.85)) ** 2));
      if (flank > 0)
        d -=
          free *
          D *
          0.0075 *
          ribs *
          chest *
          flank *
          (0.5 +
            0.5 *
              Math.sin(
                ((z + dy * D * 0.35) / (D * 0.085)) * 2 +
                  0.7 * Math.sin((z / D) * 5.3 + 1.3) +
                  0.9 * Math.sin(dy * 4.1 + (z / D) * 2.1),
              )) *
          (0.7 + 0.3 * Math.sin((z / D) * 8.7 + dy * 3));
      if (crest)
        d -=
          free *
          D *
          0.036 *
          Math.exp(-((x / (D * 0.055)) ** 2)) *
          smooth(0.12, 0.22, dy) *
          smooth(z0, z0 + D * 0.35, z) *
          smooth(z1, z1 - D * 0.3, z);
      d -=
        free *
        D *
        0.011 *
        Math.exp(-((x / (D * 0.035)) ** 2)) *
        smooth(0.12, 0.22, dy) *
        (0.55 + 0.45 * Math.sin((z / (D * 0.1)) * 2)) *
        (plan.stout < 0.7 ? 1 : 0.5);
      if (folds > 0.3 && !sprawl)
        d +=
          free *
          D *
          0.004 *
          folds *
          Math.exp(-(((z - z1 + D * 0.1) / (D * 0.3)) ** 2)) *
          Math.sin(z / (D * 0.07) + dy * 3.5) *
          smooth(0.15, -0.25, dy);
    }
    return d;
  }
  const kind = Uint8Array.from(shapes, (s) => s[0]),
    melt = Float64Array.from(shapes, (s, i) => data[i * KEY + 9]),
    C = new Float64Array(count * 11),
    from = new Int32Array(count + 1);
  shapes.forEach((s, i) => {
    from[i + 1] = from[i] + (kind[i] === 3 ? chains[s[1]].n - 1 : 0);
    if (kind[i]) return;
    const o = i * KEY,
      ax = data[o + 1],
      ay = data[o + 2],
      az = data[o + 3],
      bx = data[o + 4] - ax,
      by = data[o + 5] - ay,
      bz = data[o + 6] - az,
      sx = data[o + 10];
    C.set(
      [
        ax,
        ay,
        az,
        bx,
        by,
        bz,
        bx * bx + by * by + bz * bz,
        data[o + 7],
        data[o + 8] - data[o + 7],
        sx,
        sx < 1 ? lerp(1, sx, 0.5) : 1,
      ],
      i * 11,
    );
  });
  const PIECE = 18,
    S = new Float64Array(from[count] * PIECE),
    flatness = new Float64Array(count);
  shapes.forEach((s, i) => {
    if (kind[i] !== 3) return;
    const { n, p, w, r, sx } = chains[s[1]];
    flatness[i] = sx;
    for (let k = 0; k < n - 1; k++) {
      const q = k * 3,
        bx = p[q + 3] - p[q],
        by = p[q + 4] - p[q + 1],
        bz = p[q + 5] - p[q + 2];
      S.set(
        [
          p[q],
          p[q + 1],
          p[q + 2],
          bx,
          by,
          bz,
          bx * bx + by * by + bz * bz,
          r[k],
          r[k + 1] - r[k],
          w[q],
          w[q + 1],
          w[q + 2],
          p[q + 3],
          p[q + 4],
          p[q + 5],
          w[q + 3],
          w[q + 4],
          w[q + 5],
        ],
        (from[i] + k) * PIECE,
      );
    }
  });
  const all = new Int32Array(count * 3);
  for (let i = 0; i < count; i++) {
    all[i * 3] = i;
    all[i * 3 + 1] = from[i];
    all[i * 3 + 2] = from[i + 1];
  }
  function dist1(list: Int32Array, q: number, x: number, y: number, z: number) {
    const i = list[q];
    if (kind[i] === 0) {
      const o = i * 11,
        px = x - C[o],
        py = y - C[o + 1],
        pz = z - C[o + 2],
        bx = C[o + 3],
        by = C[o + 4],
        bz = C[o + 5];
      let t = (px * bx + py * by + pz * bz) / C[o + 6];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const sx = C[o + 9],
        qx = (px - bx * t) / sx,
        qy = py - by * t,
        qz = pz - bz * t,
        d = Math.sqrt(qx * qx + qy * qy + qz * qz) - (C[o + 7] + C[o + 8] * t);
      return sx < 1 ? d * C[o + 10] : d;
    }
    if (kind[i] === 3) {
      const sx = flatness[i],
        first = from[i] * PIECE,
        end = list[q + 2] * PIECE;
      let best = 1e9,
        o = first;
      for (let e = list[q + 1] * PIECE; e < end; e += PIECE) {
        const px = x - S[e],
          py = y - S[e + 1],
          pz = z - S[e + 2],
          bx = S[e + 3],
          by = S[e + 4],
          bz = S[e + 5];
        let t = (px * bx + py * by + pz * bz) / S[e + 6];
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = (px - bx * t) / sx,
          qy = py - by * t,
          qz = pz - bz * t,
          d = qx * qx + qy * qy + qz * qz;
        if (d < best) {
          best = d;
          o = e;
        }
      }
      let d0 = (x - S[o]) * S[o + 9] + (y - S[o + 1]) * S[o + 10] + (z - S[o + 2]) * S[o + 11];
      if (d0 < 0)
        while (d0 < 0 && o > first) {
          o -= PIECE;
          d0 = (x - S[o]) * S[o + 9] + (y - S[o + 1]) * S[o + 10] + (z - S[o + 2]) * S[o + 11];
        }
      else {
        const last = (from[i + 1] - 1) * PIECE;
        while (
          o < last &&
          (S[o + 12] - x) * S[o + 15] + (S[o + 13] - y) * S[o + 16] + (S[o + 14] - z) * S[o + 17] < 0
        ) {
          o += PIECE;
          d0 = (x - S[o]) * S[o + 9] + (y - S[o + 1]) * S[o + 10] + (z - S[o + 2]) * S[o + 11];
        }
      }
      const all1 = d0 + ((S[o + 12] - x) * S[o + 15] + (S[o + 13] - y) * S[o + 16] + (S[o + 14] - z) * S[o + 17]);
      if (all1 > 1e-9) {
        let t = d0 / all1;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = (x - S[o] - S[o + 3] * t) / sx,
          qy = y - S[o + 1] - S[o + 4] * t,
          qz = z - S[o + 2] - S[o + 5] * t;
        best = Math.sqrt(qx * qx + qy * qy + qz * qz) - (S[o + 7] + S[o + 8] * t);
      } else best = Math.sqrt(best) - S[o + 7];
      return sx < 1 ? best * (1 + sx) * 0.5 : best;
    }
    return one(i, x, y, z);
  }
  const away = new Float64Array(1024);
  function narrow(list: Int32Array, q: number, x: number, y: number, z: number, R: number, out: Int32Array, o: number) {
    const i = list[q],
      a = list[q + 1],
      b = list[q + 2];
    out[o] = i;
    out[o + 1] = a;
    out[o + 2] = b;
    if (kind[i] !== 3 || b - a < 3) return;
    const sx = flatness[i],
      reach = Math.max(1, 1 / sx) * R * 2.002 + 1e-6;
    let top = Infinity;
    for (let k = a; k < b; k++) {
      const c = k * PIECE,
        px = x - S[c],
        py = y - S[c + 1],
        pz = z - S[c + 2],
        bx = S[c + 3],
        by = S[c + 4],
        bz = S[c + 5];
      let t = (px * bx + py * by + pz * bz) / S[c + 6];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = (px - bx * t) / sx,
        qy = py - by * t,
        qz = pz - bz * t,
        d = (away[k - a] = Math.sqrt(qx * qx + qy * qy + qz * qz));
      if (d < top) top = d;
    }
    let lo = a,
      hi = b;
    while (away[lo - a] > top + reach) lo++;
    while (away[hi - 1 - a] > top + reach) hi--;
    out[o + 1] = lo;
    out[o + 2] = hi;
  }
  const listed = (c: number[], x: number, y: number, z: number, R: number) => {
    const l = new Int32Array(c.length * 3);
    for (let q = 0; q < c.length; q++) narrow(all, c[q] * 3, x, y, z, R + soft, l, q * 3);
    return l;
  };
  function field(x: number, y: number, z: number, list: Int32Array, m: number) {
    x = Math.sqrt(x * x + soft * soft) - soft * 0.15;
    let d = 1e9;
    for (let q = 0; q < m * 3; q += 3) {
      const e = dist1(list, q, x, y, z);
      if (d > 1e8) {
        d = e;
        continue;
      }
      const k = melt[list[q]],
        g = k - Math.abs(d - e);
      d = (e < d ? e : d) - (g > 0 ? ((g * g) / k) * 0.25 : 0);
    }
    return d;
  }
  if (!head.beak) {
    const p = at(0, 0, 0),
      s = bill ? up.clone().negate() : dir.clone().negate();
    p.copy(P(nostril[0], nostril[1] - 0.02, nostril[2] - 0.03)).addScaledVector(s, -L * 0.4);
    let t = 0;
    for (let i = 0; i < 60; i++) {
      const d = field(p.x + s.x * t, p.y + s.y * t, p.z + s.z * t, all, count);
      if (d < L * 0.0015) break;
      t += Math.max(d * 0.7, L * 0.001);
      if (t > L * 0.9) break;
    }
    if (t < L * 0.9) {
      const o = [0, 0, 0];
      inHead(nostril[0] * L, p.y + s.y * t, p.z + s.z * t, o);
      nostril[1] = o[1] + 0.02;
      nostril[2] = o[2] + 0.03;
    }
  }
  const flatFeet: number[] = [];
  info.forEach((o, i) => {
    if (o.floor) flatFeet.push(i);
  });
  const full = (x: number, y: number, z: number, list: Int32Array = all, m = count) => {
    let d = detail(field(x, y, z, list, m), Math.abs(x), y, z);
    if (y < H * 0.02) d = Math.max(d, -y) * 1;
    return d;
  };

  const cell = H * (column ? 0.0108 : sprawl ? 0.017 : arch ? 0.013 : 0.0107) * (plan.pairs > 2 ? 1.1 : 1);
  for (let e = 0; e < head.eyes; e++) {
    const rad = L * head.eye * (e ? 0.72 : 1),
      ez = head.eyeAt - e * 0.15 + (sprawl ? 0.02 : 0);
    let ey = hs * (long ? 0.2 : 0.26) + e * 0.04,
      t = 0;
    const out = at(0.93, 0, 0)
        .addScaledVector(up, long ? 0.16 : 0.32)
        .addScaledVector(dir, 0.3)
        .normalize(),
      s = out.clone(),
      sink = rad * lerp(0.64, 0.84, smooth(0.058, 0.074, rad / L));
    let p!: Vector3;
    for (let tries = 0; tries < 8; tries++, ey -= hs * 0.055) {
      p = P(0.0, ey, ez);
      t = L * 0.8;
      for (let i = 0; i < 80; i++) {
        const d = field(p.x + s.x * t, p.y + s.y * t, p.z + s.z * t, all, count);
        if (d < L * 0.002) break;
        t -= Math.max(d * 0.7, L * 0.001);
        if (t < 0) break;
      }
      if ((t - sink) * s.x > rad * 1.3 || ey - hs * 0.055 < mouthLine(ez) + (rad / L) * 2.3) break;
    }
    const c = p.clone().addScaledVector(s, Math.max(t, (rad * 1.3) / s.x + sink) - sink),
      along = dir.clone().addScaledVector(out, -dir.dot(out)).normalize(),
      eUp = new Vector3().crossVectors(along, out).multiplyScalar(-1);
    if (eUp.y < 0) eUp.negate();
    eyes.push({
      p: c,
      r: rad,
      blend: lerp(1, 1.7, smooth(0.06, 0.074, rad / L)),
      out,
      up: eUp,
      along,
      high: sprawl || arch ? 0.66 : 0.56,
    });
  }

  if (eyes[0].r > H * 0.06) {
    far = eyes[0].r * 1.25;
    wide = 2.95;
  }
  lines = relief(plan, walker, {
    field: (x, y, z) => field(x, y, z, all, count),
    P,
    up,
    dir,
    eyes,
    nostril: head.beak ? null : nostril,
    mouthLine,
    neckR,
    chestZ,
    cell,
    toes,
  });

  const low = at(0, 0, 0),
    high = at(0, 0, 0);
  low.set(0, 1e9, 1e9);
  high.set(-1e9, -1e9, -1e9);
  for (const c of chains)
    for (let i = 0; i < c.n; i++) {
      const [a, b, q] = c.p.subarray(i * 3, i * 3 + 3),
        R = c.r[i];
      high.x = Math.max(high.x, a + R);
      low.y = Math.min(low.y, b - R);
      high.y = Math.max(high.y, b + R);
      low.z = Math.min(low.z, q - R);
      high.z = Math.max(high.z, q + R);
    }
  for (const s of shapes) {
    if (s[0] > 1) continue;
    const R = s[0] ? 0 : Math.max(s[7], s[8]) * Math.max(1, s[10]);
    for (const q of s[0]
      ? [
          [s[1] - s[4], s[2] - s[5], s[3] - s[6]],
          [s[1] + s[4], s[2] + s[5], s[3] + s[6]],
        ]
      : [
          [s[1], s[2], s[3]],
          [s[4], s[5], s[6]],
        ]) {
      low.y = Math.min(low.y, q[1] - R);
      low.z = Math.min(low.z, q[2] - R);
      high.x = Math.max(high.x, q[0] + R);
      high.y = Math.max(high.y, q[1] + R);
      high.z = Math.max(high.z, q[2] + R);
    }
  }
  low.z = Math.min(low.z, z0 - D * 0.2);
  high.z = Math.max(high.z, z1);
  high.y = Math.max(high.y, spine[0].y + D * 0.5);
  low.y = Math.max(low.y, -0.02 * H);
  low.subScalar(cell * 3);
  high.addScalar(cell * 3);
  low.x = 0;
  low.y = Math.max(low.y, -0.03 * H);
  const boxes: Box[] = [];
  for (const o of eyes) {
    const R = o.r * 2;
    boxes.push({
      above: L * 0.05,
      below: o.r * 1.6,
      low: at(o.p.x - R, o.p.y - R, o.p.z - R),
      high: at(o.p.x + R, o.p.y + R, o.p.z + R),
      cell: Math.max(L * 0.0045, o.r * (o === eyes[0] ? 0.082 : 0.1)),
      fine: true,
      inner: true,
    });
  }
  {
    const wide = L * Math.max(0.2, sn * Math.max(1, sw) * 0.75 + 0.06),
      q = [
        P(0, -0.05 - sn * 0.95, 0.74),
        P(0, top(0.8) + sn * 0.75, 0.74),
        P(0, -0.05 - sn * 0.95, 1.09),
        P(0, top(0.8) + sn * 0.75, 1.09),
      ];
    boxes.push({
      above: L * 0.045,
      below: L * 0.1,
      low: at(0, Math.min(...q.map((v) => v.y)), Math.min(...q.map((v) => v.z))),
      high: at(wide, Math.max(...q.map((v) => v.y)), Math.max(...q.map((v) => v.z))),
      cell: L * 0.0062,
      fine: true,
      inner: true,
    });
  }
  {
    const tall = x.horns === 'crest' ? 0.75 + clamp(x.hornLength / L, 0.35, 0.8) * 0.6 : 0.5,
      q = [P(0, -0.42, -0.12), P(0, tall, -0.12 - (tall > 0.5 ? 0.5 : 0)), P(0, -0.42, 1.12), P(0, tall, 1.12)],
      a = at(0, Math.min(...q.map((v) => v.y)), Math.min(...q.map((v) => v.z))),
      b = at(L * Math.max(0.62, hb * 0.95), Math.max(...q.map((v) => v.y)), Math.max(...q.map((v) => v.z)));
    boxes.push({ above: L * 0.05, below: L * 0.11, low: a, high: b, cell: L * 0.009, fine: true });
  }
  if (!arch)
    for (const l of legs) {
      const R = l.g.toe * (column ? 1.6 : 1.25) + l.g.bony * 1.5,
        c = l.ball.clone().add(l.tip).multiplyScalar(0.5);
      boxes.push({
        above: H * 0.014,
        below: H * 0.016,
        low: at(c.x - R, -0.03 * H, c.z - R),
        high: at(c.x + R, l.ball.y + l.g.bony * 1.6, c.z + R),
        cell: cell * (column ? 0.62 : sprawl ? 0.42 : 0.5),
        fine: true,
      });
    }
  const mesh: { position: number[]; index: number[] } = { position: [], index: [] };
  const inside = (b: Box, x: number, y: number, z: number, m: number) =>
    x < b.high.x - m &&
    (b.low.x <= 0 || x > b.low.x + m) &&
    y < b.high.y - m &&
    (y > b.low.y + m || b.low.y < 0) &&
    z > b.low.z + m &&
    z < b.high.z - m;
  function region(box: Box) {
    const c = box.cell,
      sx = Math.max(0, box.low.x),
      centre = sx === 0,
      x0 = centre ? -0.5 * c : sx,
      nx = Math.ceil((box.high.x - x0) / c) + 2,
      ny = Math.ceil((box.high.y - box.low.y) / c) + 2,
      nz = Math.ceil((box.high.z - box.low.z) / c) + 2,
      y0 = box.low.y,
      zz = box.low.z;
    const above = box.above ?? H * 0.026,
      below = box.below ?? H * 0.036;
    const val = new Float32Array(nx * ny * nz).fill(1),
      dist = new Float32Array(count);
    const covers = boxes.filter((b) => !box.fine || b.rank! < box.rank!);
    const border = (b: Box) => (!box.fine ? cell * 1.6 : b.inner ? c * 2.4 : b.cell);
    const visit = (bx: number, by: number, bz: number, Q: number, from: Int32Array, m0: number) => {
      const half = Q * c * 0.5 * 1.7321,
        cx = Math.abs(x0 + (bx + Q / 2) * c),
        cy = y0 + (by + Q / 2) * c,
        cz = zz + (bz + Q / 2) * c;
      let near = 1e9;
      for (let q = 0; q < m0; q++) {
        let d = dist1(from, q * 3, cx, cy, cz);
        if (d > 0) d *= data[from[q * 3] * KEY + 11];
        dist[q] = d;
        if (d < near) near = d;
      }
      if (near > half * 1.35 + H * 0.048) return;
      const list = new Int32Array(m0 * 3);
      let m = 0;
      for (let q = 0; q < m0; q++)
        if (dist[q] < Math.max(near, -half) + half * 2.4 + data[from[q * 3] * KEY + 9])
          narrow(from, q * 3, cx, cy, cz, half + soft, list, m++ * 3);
      const ex = Math.min(nx, bx + Q),
        ey = Math.min(ny, by + Q),
        ez = Math.min(nz, bz + Q),
        mid = field(cx, cy, cz, list, m);
      if (mid > half * 1.2 + above) return;
      if (mid < -half * 1.35 - below) {
        for (let k = bz; k < ez; k++)
          for (let j = by; j < ey; j++) val.fill(-1, bx + nx * (j + ny * k), ex + nx * (j + ny * k));
        return;
      }
      if (Q > 6) {
        const h = Q / 2;
        for (let k = bz; k < ez; k += h)
          for (let j = by; j < ey; j += h) for (let i = bx; i < ex; i += h) visit(i, j, k, h, list, m);
        return;
      }
      for (const b of covers) if (inside(b, cx, cy, cz, border(b) + c * (Q / 2 + 1.01))) return;
      for (let k = bz; k < ez; k++)
        for (let j = by; j < ey; j++) {
          const y = y0 + j * c,
            z = zz + k * c,
            o = nx * (j + ny * k);
          if (y < H * 0.02) {
            for (let i = bx; i < ex; i++) val[o + i] = full(x0 + i * c, y, z, list, m);
            continue;
          }
          for (let i = bx; i < ex; i++) {
            const x = x0 + i * c;
            val[o + i] = detail(field(x, y, z, list, m), Math.abs(x), y, z);
          }
        }
    };
    for (let k = 0; k < nz; k += 40)
      for (let j = 0; j < ny; j += 40) for (let i = 0; i < nx; i += 40) visit(i, j, k, 40, all, count);
    const id = new Int32Array(nx * ny * nz).fill(-1),
      base = mesh.position.length / 3,
      corner = new Float32Array(8),
      layer = nx * ny;
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (
          let i = 0,
            next = 0,
            o = nx * (j + ny * k),
            now =
              ((val[o] < 0) as unknown as number) +
              ((val[o + nx] < 0) as unknown as number) +
              ((val[o + layer] < 0) as unknown as number) +
              ((val[o + layer + nx] < 0) as unknown as number);
          i < nx - 1;
          i++, o++, now = next
        ) {
          next =
            ((val[o + 1] < 0) as unknown as number) +
            ((val[o + nx + 1] < 0) as unknown as number) +
            ((val[o + layer + 1] < 0) as unknown as number) +
            ((val[o + layer + nx + 1] < 0) as unknown as number);
          if (now + next === 0 || now + next === 8) continue;
          let mask = 0;
          corner[0] = val[o];
          corner[1] = val[o + 1];
          corner[2] = val[o + nx];
          corner[3] = val[o + nx + 1];
          const p = o + nx * ny;
          corner[4] = val[p];
          corner[5] = val[p + 1];
          corner[6] = val[p + nx];
          corner[7] = val[p + nx + 1];
          for (let q = 0; q < 8; q++) if (corner[q] < 0) mask |= 1 << q;
          if (mask === 0 || mask === 255) continue;
          let sX = 0,
            sY = 0,
            sZ = 0,
            e = 0;
          const edge = (u: number, v: number) => {
            const a = corner[u],
              b = corner[v];
            if (a < 0 === b < 0) return;
            const t = a / (a - b);
            sX += (u & 1) + ((v & 1) - (u & 1)) * t;
            sY += ((u >> 1) & 1) + (((v >> 1) & 1) - ((u >> 1) & 1)) * t;
            sZ += (u >> 2) + ((v >> 2) - (u >> 2)) * t;
            e++;
          };
          edge(0, 1);
          edge(2, 3);
          edge(4, 5);
          edge(6, 7);
          edge(0, 2);
          edge(1, 3);
          edge(4, 6);
          edge(5, 7);
          edge(0, 4);
          edge(1, 5);
          edge(2, 6);
          edge(3, 7);
          id[o] = mesh.position.length / 3;
          mesh.position.push(
            centre && i === 0 ? 0 : x0 + (i + sX / e) * c,
            y0 + (j + sY / e) * c,
            zz + (k + sZ / e) * c,
          );
        }
    const keep = (o1: number, o2: number, o3: number, o4: number) => {
      for (const v of [o1, o2, o3, o4]) {
        const x = mesh.position[v * 3],
          y = mesh.position[v * 3 + 1],
          z = mesh.position[v * 3 + 2];
        if (box.fine && !inside(box, x, y, z, c * 0.5)) return false;
        for (const b of covers) if (inside(b, x, y, z, border(b))) return false;
      }
      return true;
    };
    const quad = (a: number, b: number, d: number, e: number, flip: boolean) => {
      const p = id[a],
        q = id[b],
        s = id[d],
        t = id[e];
      if (p < 0 || q < 0 || s < 0 || t < 0 || !keep(p, q, s, t)) return;
      if (flip) mesh.index.push(p, s, q, q, s, t);
      else mesh.index.push(p, q, s, q, t, s);
    };
    const X = 1,
      Y = nx,
      Z = nx * ny;
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const o = i + nx * (j + ny * k),
            v = val[o] < 0;
          if (v !== val[o + X] < 0) quad(o - Y - Z, o - Z, o - Y, o, !v);
          if (v !== val[o + Y] < 0) quad(o - X - Z, o - X, o - Z, o, !v);
          if (v !== val[o + Z] < 0) quad(o - X - Y, o - Y, o - X, o, !v);
        }
    return base;
  }
  boxes.forEach((b, i) => {
    b.rank = i;
  });
  const main: Box = { low, high, cell };
  for (const b of [main, ...boxes]) region(b);

  const used = new Int32Array(mesh.position.length / 3).fill(-1);
  let total = 0;
  for (const i of mesh.index) if (used[i] < 0) used[i] = total++;
  const pos = new Float32Array(total * 3);
  used.forEach((v, i) => {
    if (v >= 0) for (let q = 0; q < 3; q++) pos[v * 3 + q] = mesh.position[i * 3 + q];
  });
  const index = mesh.index.map((i) => used[i]);
  return {
    pos,
    index,
    total,
    lines,
    eyes,
    claws,
    info,
    shapes,
    one,
    dist1,
    listed,
    field,
    full,
    all,
    count,
    data,
    P,
    table,
    N,
    dz,
    z0,
    z1,
    dir,
    up,
    H0,
    neckR,
    tailR,
    chestZ,
    inHead,
    mouthLine,
    nostril,
    flatFeet,
    cell,
    r,
  };
}
