import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Matrix4, Vector3 } from 'three';
import { buildModel, SHEET, M, LAMPS, LOOSE } from '../../src/pod/model.ts';
import { buildTool } from '../../src/tool/shape.ts';
import { buildGlove } from './glove.ts';
import { DOOR, FLOOR, HULL, LEG, LEGS, PANE, RAMP, strut } from '../../src/pod/plan.ts';
import type { Model, Packed } from '../../src/pod/shape.ts';

type Cloth = Pick<Packed, 'position' | 'normal' | 'index' | 'tag'>;

interface Part<B = Packed> {
  name: string;
  m: Matrix4;
  bin: B;
}

interface Soup {
  P: Float32Array;
  A: Float32Array;
}

interface Tree {
  boxes: Float32Array;
  links: Int32Array;
  tri: Float32Array;
  alb: Float32Array;
}

interface Hit {
  t: number;
  i: number;
}

type Trace = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => Hit;

interface Job {
  trees: Tree[];
  texels: Float32Array;
  out: Float32Array;
  rays: number;
  air: boolean;
}

interface Picture {
  webp(options: { nearLossless: boolean; quality: number; effort: number }): Picture;
  toBuffer(): Promise<Buffer>;
}

type Sharp = (data: Buffer, options: { raw: { width: number; height: number; channels: number } }) => Picture;

const ALBEDO: Record<keyof typeof M, number> = {
  hull: 0.48,
  dark: 0.06,
  signal: 0.2,
  metal: 0.35,
  rod: 0.55,
  rubber: 0.03,
  liner: 0.36,
  cloth: 0.06,
  plastic: 0.03,
  tread: 0.22,
  nozzle: 0.15,
  lamp: 0.7,
  strap: 0.08,
  olive: 0.09,
  gas: 0.15,
  cable: 0.03,
  pad: 0.2,
  paper: 0.6,
};
const albedo = Object.fromEntries(Object.entries(M).map(([k, v]) => [v, ALBEDO[k as keyof typeof M]])) as Record<
  number,
  number
>;

function scene(model: Model, angle: number): Part[] {
  const parts: [string, Matrix4][] = [],
    id = new Matrix4(),
    put = (name: string, m = id) => parts.push([name, m]),
    T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z),
    R = (a: number) => new Matrix4().makeRotationX(a);
  put('hull');
  put('cabin');
  put('ramp', T(0, RAMP.sill.y, RAMP.sill.z).multiply(R(0.375)));
  for (const n of ['door', 'doorMarks']) put(n, T(0, DOOR.hinge.y, DOOR.hinge.z).multiply(R(-angle)));
  put('marks');
  put('bulb', T(LOOSE.bulb.x, LOOSE.bulb.y, LOOSE.bulb.z));
  put('tag', T(LOOSE.tag.x, LOOSE.tag.y, LOOSE.tag.z));
  const h = LOOSE.strap[0];
  put('strap', T(h.x, h.y, h.z));
  const s = strut(angle);
  for (const i of [1, -1]) {
    put('sleeve', T(i * DOOR.strut.x, DOOR.strut.foot.y, DOOR.strut.foot.z).multiply(R(s.lean)));
    put('rod', T(i * DOOR.strut.x, s.y, s.z).multiply(R(s.lean)));
  }
  for (const [i, k] of LEGS) {
    put('foot', T(i * LEG.foot.x, LEG.foot.y, k * LEG.foot.z).multiply(new Matrix4().makeScale(i, 1, k)));
    put('pad', T(i * LEG.foot.x, LEG.foot.y, k * LEG.foot.z));
  }
  return parts.map(([name, m]) => ({ name, m, bin: model.bins[name] }));
}
function triangles(parts: Part<Cloth>[], dots: Map<string, Uint8Array>): Soup {
  const P: number[] = [],
    A: number[] = [],
    v = new Vector3();
  for (const { name, m, bin } of parts) {
    if (/marks|bulb|tag|strap/i.test(name)) continue;
    const n = bin.position.length / 3,
      w = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromArray(bin.position, i * 3).applyMatrix4(m);
      v.toArray(w, i * 3);
    }
    const skip = dots.get(name)!;
    for (let i = 0; i < bin.index.length; i += 3) {
      const a = bin.index[i];
      if (skip[a]) continue;
      for (let k = 0; k < 3; k++) {
        const j = bin.index[i + k] * 3;
        P.push(w[j], w[j + 1], w[j + 2]);
      }
      const mat = bin.tag[a * 4],
        tone = bin.tag[a * 4 + 2] / 255;
      A.push(
        mat === M.lamp
          ? tone < 0.15
            ? 10
            : tone < 0.5
              ? 11
              : 12
          : albedo[mat] * (0.86 + 0.28 * tone) + (bin.tag[a * 4 + 3] > 127 ? 0 : 20),
      );
    }
  }
  return { P: new Float32Array(P), A: new Float32Array(A) };
}
function tree({ P, A }: Soup): Tree {
  const n = A.length,
    order = Uint32Array.from({ length: n }, (_, i) => i),
    C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) C[i * 3 + k] = (P[i * 9 + k] + P[i * 9 + 3 + k] + P[i * 9 + 6 + k]) / 3;
  const box: number[][] = [],
    kids: [number, number][] = [];
  const make = (a: number, b: number): number => {
    const id = kids.length;
    kids.push([a, b]);
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9],
      cl = [1e9, 1e9, 1e9],
      ch = [-1e9, -1e9, -1e9];
    for (let i = a; i < b; i++) {
      const t = order[i];
      for (let k = 0; k < 3; k++) {
        for (let j = 0; j < 9; j += 3) {
          const x = P[t * 9 + j + k];
          if (x < lo[k]) lo[k] = x;
          if (x > hi[k]) hi[k] = x;
        }
        const c = C[t * 3 + k];
        if (c < cl[k]) cl[k] = c;
        if (c > ch[k]) ch[k] = c;
      }
    }
    box[id] = [...lo, ...hi];
    if (b - a <= 4) return id;
    let ax = 0;
    if (ch[1] - cl[1] > ch[ax] - cl[ax]) ax = 1;
    if (ch[2] - cl[2] > ch[ax] - cl[ax]) ax = 2;
    const w = ch[ax] - cl[ax];
    if (w < 1e-7) return id;
    const K = 12,
      cnt = new Array<number>(K).fill(0),
      bl = Array.from({ length: K }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    for (let i = a; i < b; i++) {
      const t = order[i],
        q = Math.min(K - 1, Math.floor(((C[t * 3 + ax] - cl[ax]) / w) * K)),
        B = bl[q];
      cnt[q]++;
      for (let j = 0; j < 9; j += 3)
        for (let k = 0; k < 3; k++) {
          const x = P[t * 9 + j + k];
          if (x < B[k]) B[k] = x;
          if (x > B[k + 3]) B[k + 3] = x;
        }
    }
    const area = (B: number[]) => {
        const x = B[3] - B[0],
          y = B[4] - B[1],
          z = B[5] - B[2];
        return x < 0 ? 0 : x * y + y * z + z * x;
      },
      join = (A2: number[], B: number[]) => {
        for (let k = 0; k < 3; k++) {
          A2[k] = Math.min(A2[k], B[k]);
          A2[k + 3] = Math.max(A2[k + 3], B[k + 3]);
        }
        return A2;
      };
    let best = 1e18,
      cut = 0;
    for (let q = 1; q < K; q++) {
      const L = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9],
        R = [...L];
      let nl = 0,
        nr = 0;
      for (let j = 0; j < q; j++) {
        join(L, bl[j]);
        nl += cnt[j];
      }
      for (let j = q; j < K; j++) {
        join(R, bl[j]);
        nr += cnt[j];
      }
      const cost = nl && nr ? area(L) * nl + area(R) * nr : 1e17;
      if (cost < best) {
        best = cost;
        cut = q;
      }
    }
    const lim = cut;
    let i = a,
      j = b - 1;
    while (i <= j) {
      const t = order[i],
        q = Math.min(K - 1, Math.floor(((C[t * 3 + ax] - cl[ax]) / w) * K));
      if (q < lim) i++;
      else {
        order[i] = order[j];
        order[j] = t;
        j--;
      }
    }
    if (i === a || i === b) i = (a + b) >> 1;
    const L = make(a, i),
      R = make(i, b);
    kids[id] = [-L, R];
    return id;
  };
  make(0, n);
  const N = kids.length,
    boxes = new Float32Array(new SharedArrayBuffer(N * 24)),
    links = new Int32Array(new SharedArrayBuffer(N * 8)),
    tri = new Float32Array(new SharedArrayBuffer(n * 36)),
    alb = new Float32Array(new SharedArrayBuffer(n * 4));
  for (let i = 0; i < N; i++) {
    boxes.set(box[i], i * 6);
    if (kids[i][0] < 0 || (kids[i][0] === 0 && false)) links.set(kids[i], i * 2);
    else links.set([kids[i][0], -(kids[i][1] - kids[i][0])], i * 2);
  }
  for (let i = 0; i < n; i++) {
    const t = order[i],
      o = i * 9,
      p = t * 9;
    for (let k = 0; k < 3; k++) {
      tri[o + k] = P[p + k];
      tri[o + 3 + k] = P[p + 3 + k] - P[p + k];
      tri[o + 6 + k] = P[p + 6 + k] - P[p + k];
    }
    alb[i] = A[t];
  }
  return { boxes, links, tri, alb };
}
function tracer({ boxes, links, tri }: Tree): Trace {
  const stack = new Int32Array(96),
    hit: Hit = { t: 0, i: -1 };
  return (ox, oy, oz, dx, dy, dz) => {
    const ix = 1 / dx,
      iy = 1 / dy,
      iz = 1 / dz;
    let best = 1e9,
      who = -1,
      sp = 0;
    stack[sp++] = 0;
    while (sp) {
      const n = stack[--sp],
        b = n * 6;
      let a = (boxes[b] - ox) * ix,
        c = (boxes[b + 3] - ox) * ix,
        lo = a < c ? a : c,
        hi = a < c ? c : a;
      a = (boxes[b + 1] - oy) * iy;
      c = (boxes[b + 4] - oy) * iy;
      if (a > c) {
        const t = a;
        a = c;
        c = t;
      }
      if (a > lo) lo = a;
      if (c < hi) hi = c;
      a = (boxes[b + 2] - oz) * iz;
      c = (boxes[b + 5] - oz) * iz;
      if (a > c) {
        const t = a;
        a = c;
        c = t;
      }
      if (a > lo) lo = a;
      if (c < hi) hi = c;
      if (hi < 0 || lo > hi || lo > best) continue;
      const l = links[n * 2],
        r = links[n * 2 + 1];
      if (r > 0) {
        const L = -l;
        const m = L * 6,
          k = r * 6;
        const dl =
            (boxes[m] + boxes[m + 3] - 2 * ox) * dx +
            (boxes[m + 1] + boxes[m + 4] - 2 * oy) * dy +
            (boxes[m + 2] + boxes[m + 5] - 2 * oz) * dz,
          dr =
            (boxes[k] + boxes[k + 3] - 2 * ox) * dx +
            (boxes[k + 1] + boxes[k + 4] - 2 * oy) * dy +
            (boxes[k + 2] + boxes[k + 5] - 2 * oz) * dz;
        if (dl < dr) {
          stack[sp++] = r;
          stack[sp++] = L;
        } else {
          stack[sp++] = L;
          stack[sp++] = r;
        }
        continue;
      }
      for (let i = l, e = l - r; i < e; i++) {
        const o = i * 9,
          e1x = tri[o + 3],
          e1y = tri[o + 4],
          e1z = tri[o + 5],
          e2x = tri[o + 6],
          e2y = tri[o + 7],
          e2z = tri[o + 8],
          px = dy * e2z - dz * e2y,
          py = dz * e2x - dx * e2z,
          pz = dx * e2y - dy * e2x,
          det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det,
          tx = ox - tri[o],
          ty = oy - tri[o + 1],
          tz = oz - tri[o + 2],
          u = (tx * px + ty * py + tz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y,
          qy = tz * e1x - tx * e1z,
          qz = tx * e1y - ty * e1x,
          v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t > 1e-5 && t < best) {
          best = t;
          who = i;
        }
      }
    }
    hit.t = best;
    hit.i = who;
    return hit;
  };
}

if (!isMainThread) {
  const { trees, texels, out, rays, air } = workerData as Job,
    trace = trees.map(tracer);
  let seed = 1;
  const luck = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const lift = air ? 0.0005 : 0.002,
    root = Math.max(1, Math.round(Math.sqrt(rays)));
  const around = (nx: number, ny: number, nz: number, a: number, b: number, d: number[]) => {
    const r = Math.sqrt(a),
      f = b * 6.2831853,
      x = r * Math.cos(f),
      y = r * Math.sin(f),
      z = Math.sqrt(Math.max(0, 1 - a)),
      s = nz < 0 ? -1 : 1,
      k = -1 / (s + nz),
      m = nx * ny * k;
    d[0] = x * (1 + s * nx * nx * k) + y * m + z * nx;
    d[1] = x * s * m + y * (s + ny * ny * k) + z * ny;
    d[2] = -x * s * nx - y * ny + z * nz;
  };
  const L = LAMPS.ceiling,
    gates = [
      [
        0,
        (PANE.low + PANE.high) / 2,
        -HULL.deep + 0.03,
        PANE.half - 0.03,
        0,
        (PANE.high - PANE.low) / 2 - 0.03,
        0,
        0,
        1,
      ],
      [
        0,
        (DOOR.low + DOOR.high) / 2,
        HULL.deep + 0.02,
        DOOR.half - 0.01,
        0,
        (DOOR.high - DOOR.low) / 2 - 0.01,
        0,
        0,
        -1,
      ],
      [L.x, L.y - 0.022, L.z, L.w / 2, L.d / 2, 0, 0, -1, 0],
    ];
  const ask = (
    sum: number[],
    shoot: Trace,
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    w: number,
  ) => {
    for (let k = 0; k < 3; k++) {
      const g = gates[k],
        u = luck() * 2 - 1,
        v = luck() * 2 - 1;
      let a = g[0] + g[3] * u - x,
        b = g[1] + g[5] * v - y,
        c = g[2] + g[4] * v - z;
      const l2 = a * a + b * b + c * c,
        l = Math.sqrt(l2);
      a /= l;
      b /= l;
      c /= l;
      const cn = a * nx + b * ny + c * nz,
        cg = -(a * g[6] + b * g[7] + c * g[8]);
      if (cn <= 0 || cg <= 0) continue;
      const area = 4 * g[3] * (g[4] || g[5]);
      const h = shoot(x, y, z, a, b, c);
      if (h.t < l - 0.004) continue;
      sum[k] += w * Math.min(1, (cn * cg * area) / (Math.PI * l2 + 0.002));
    }
  };
  const inPod = (x: number, y: number, z: number) => Math.abs(x) < HULL.half && Math.abs(z) < HULL.deep && y > 0.75,
    d = [0, 0, 0];
  parentPort!.on('message', ([a, b]: [number, number]) => {
    for (let i = a; i < b; i++) {
      const o = i * 8,
        inside = texels[o + 6] > 0.5,
        shoot = trace[texels[o + 7]],
        tr = trees[texels[o + 7]],
        sum = [0, 0, 0, 0];
      seed = i * 7919;
      const side = inside ? Math.max(2, Math.round(root * 0.7)) : root,
        many = side * side;
      for (let s = 0; s < many; s++) {
        let x = texels[o],
          y = texels[o + 1],
          z = texels[o + 2];
        const nx = texels[o + 3],
          ny = texels[o + 4],
          nz = texels[o + 5];
        let w = 1;
        around(nx, ny, nz, ((s % side) + luck()) / side, (Math.floor(s / side) + luck()) / side, d);
        x += nx * lift;
        y += ny * lift;
        z += nz * lift;
        if (inside) ask(sum, shoot, x, y, z, nx, ny, nz, 1);
        for (let bounce = 0; bounce < 5; bounce++) {
          const h = shoot(x, y, z, d[0], d[1], d[2]);
          if (h.i < 0) {
            if (inside) break;
            if (d[1] > 0) sum[0] += w;
            else if (air) sum[1] += w;
            else {
              const t = -y / d[1],
                gx = x + d[0] * t,
                gz = z + d[2] * t,
                under = Math.max(0, Math.min(1, (Math.hypot(gx, gz) - 1.1) / 1.2));
              sum[1] += w * (0.22 + 0.78 * under);
            }
            break;
          }
          let al = tr.alb[h.i];
          if (al >= 20) al -= 20;
          if (al >= 10) {
            if (al === 11 && !inside) sum[2] += w;
            break;
          }
          x += d[0] * h.t;
          y += d[1] * h.t;
          z += d[2] * h.t;
          const q = h.i * 9,
            T = tr.tri;
          let ax = T[q + 4] * T[q + 8] - T[q + 5] * T[q + 7],
            ay = T[q + 5] * T[q + 6] - T[q + 3] * T[q + 8],
            az = T[q + 3] * T[q + 7] - T[q + 4] * T[q + 6];
          const l = Math.hypot(ax, ay, az) || 1;
          ax /= l;
          ay /= l;
          az /= l;
          if (ax * d[0] + ay * d[1] + az * d[2] > 0) {
            ax = -ax;
            ay = -ay;
            az = -az;
          }
          if (inside && ay > 0.9 && y < FLOOR + 0.06 && inPod(x, y + 0.01, z)) sum[3] += w;
          w *= al;
          if (w < 0.012) break;
          x += ax * 0.001;
          y += ay * 0.001;
          z += az * 0.001;
          if (inside) ask(sum, shoot, x, y, z, ax, ay, az, w);
          around(ax, ay, az, luck(), luck(), d);
        }
      }
      for (let k = 0; k < 4; k++) out[i * 4 + k] = sum[k] / many;
    }
    parentPort!.postMessage(0);
  });
  parentPort!.postMessage(0);
} else {
  const rays = +(process.argv[2] ?? 24),
    hand = process.argv[3] === 'tool',
    name0 = hand ? 'scanner' : 'light',
    t0 = Date.now(),
    model = hand ? buildTool() : buildModel(SHEET),
    size = model.size,
    held = hand ? buildGlove(+(process.argv[4] ?? 0.0019)) : null,
    dots = new Map(Object.entries(model.bins).map(([n, b]) => [n, new Uint8Array(b.position.length / 3)]));
  for (const d of model.dots) dots.get(d.bin)!.fill(1, d.from, d.to);
  const id = new Matrix4(),
    cloth = held && {
      position: held.position,
      normal: held.normal,
      index: held.index,
      tag: new Uint8Array((held.position.length / 3) * 4).map((_, i) => (i % 4 ? 0 : M.cloth)),
    };
  if (held) dots.set('glove', new Uint8Array(held.position.length / 3));
  const open: Part[] = hand ? [{ name: 'tool', m: id, bin: model.bins.tool }] : scene(model, DOOR.angle),
    shut: Part[] = hand ? [] : scene(model, 0),
    trees = [tree(triangles(hand ? [...open, { name: 'glove', m: id, bin: cloth! }] : open, dots))];
  if (!hand) trees.push(tree(triangles(shut, dots)));
  console.log('scene', trees[0].alb.length, 'triangles,', Date.now() - t0, 'ms');
  const texel = new Float32Array(size * size * 8),
    near = new Float32Array(size * size).fill(9),
    v = new Vector3(),
    n = new Vector3(),
    done = new Set<string>();
  for (const parts of [open, shut])
    for (const { name, m, bin } of parts) {
      if (done.has(name) || /^door/.test(name) !== (parts === shut)) continue;
      done.add(name);
      const W = new Float32Array(bin.position.length),
        N = new Float32Array(bin.normal.length);
      for (let i = 0; i < W.length; i += 3) {
        v.fromArray(bin.position, i).applyMatrix4(m).toArray(W, i);
        n.fromArray(bin.normal, i).transformDirection(m).toArray(N, i);
      }
      const skip = dots.get(name)!,
        at = (i: number, k: number) => bin.uv2[i * 2 + k] * size - 0.5;
      for (let q = 0; q < bin.index.length; q += 3) {
        const [a, b, c] = [bin.index[q], bin.index[q + 1], bin.index[q + 2]];
        if (skip[a]) continue;
        const ax = at(a, 0),
          ay = at(a, 1),
          bx = at(b, 0) - ax,
          by = at(b, 1) - ay,
          cx = at(c, 0) - ax,
          cy = at(c, 1) - ay,
          det = bx * cy - by * cx,
          x0 = Math.floor(Math.min(0, bx, cx) + ax - 0.8),
          x1 = Math.ceil(Math.max(0, bx, cx) + ax + 0.8),
          y0 = Math.floor(Math.min(0, by, cy) + ay - 0.8),
          y1 = Math.ceil(Math.max(0, by, cy) + ay + 0.8);
        for (let y = Math.max(0, y0); y <= Math.min(size - 1, y1); y++)
          for (let x = Math.max(0, x0); x <= Math.min(size - 1, x1); x++) {
            const px = x - ax,
              py = y - ay;
            let u: number, w: number;
            if (Math.abs(det) > 1e-9) {
              u = (px * cy - py * cx) / det;
              w = (bx * py - by * px) / det;
            } else {
              const l = bx * bx + by * by || 1e-9;
              u = (px * bx + py * by) / l;
              w = 0;
            }
            u = Math.max(0, u);
            w = Math.max(0, w);
            if (u + w > 1) {
              const s = u + w;
              u /= s;
              w /= s;
            }
            const off = Math.hypot(u * bx + w * cx - px, u * by + w * cy - py),
              k = y * size + x;
            if (off > 0.95 || off >= near[k]) continue;
            near[k] = off;
            const t = 1 - u - w,
              o = k * 8;
            for (let j = 0; j < 3; j++) {
              texel[o + j] = W[a * 3 + j] * t + W[b * 3 + j] * u + W[c * 3 + j] * w;
              texel[o + 3 + j] = N[a * 3 + j] * t + N[b * 3 + j] * u + N[c * 3 + j] * w;
            }
            const l = Math.hypot(texel[o + 3], texel[o + 4], texel[o + 5]) || 1;
            for (let j = 3; j < 6; j++) texel[o + j] /= l;
            texel[o + 6] = bin.tag[a * 4 + 3] / 255;
            texel[o + 7] = parts === shut ? 1 : 0;
          }
      }
      for (const d of model.dots)
        if (d.bin === name) {
          v.fromArray(d.at).applyMatrix4(m);
          n.fromArray(d.normal).transformDirection(m);
          v.addScaledVector(n, 0.003);
          for (let j = -2; j <= 2; j++)
            for (let i = -2; i <= 2; i++) {
              const x = Math.floor(d.x) + i,
                y = Math.floor(d.y) + j;
              if (x < 0 || y < 0 || x >= size || y >= size) continue;
              const k = y * size + x;
              if (near[k] < 1) continue;
              near[k] = 0;
              texel.set([v.x, v.y, v.z, n.x, n.y, n.z, d.inside, parts === shut ? 1 : 0], k * 8);
            }
        }
    }
  const ids: number[] = [];
  for (let k = 0; k < near.length; k++) if (near[k] < 2) ids.push(k);
  const skin = held ? held.position.length / 3 : 0,
    many = ids.length + skin,
    texels = new Float32Array(new SharedArrayBuffer(many * 32)),
    out = new Float32Array(new SharedArrayBuffer(many * 16));
  ids.forEach((k, i) => texels.set(texel.subarray(k * 8, k * 8 + 8), i * 8));
  for (let i = 0; i < skin; i++)
    texels.set(
      [...held!.position.subarray(i * 3, i * 3 + 3), ...held!.normal.subarray(i * 3, i * 3 + 3), 0, 0],
      (ids.length + i) * 8,
    );
  console.log(many, 'points of', size * size, Date.now() - t0, 'ms');
  let next = 0;
  const step = 4096;
  await Promise.all(
    Array.from(
      { length: availableParallelism() },
      () =>
        new Promise<void>((ok, no) => {
          const w = new Worker(new URL(import.meta.url), { workerData: { trees, texels, out, rays, air: hand } });
          w.on('error', no);
          w.on('message', () => {
            if (next >= many) {
              void w.terminate();
              ok();
              return;
            }
            const a = next;
            next = Math.min(many, next + step);
            w.postMessage([a, next]);
          });
        }),
    ),
  );
  console.log('traced', ((Date.now() - t0) / 1000).toFixed(0), 's');
  let img = new Float32Array(size * size * 4);
  const ok = new Uint8Array(size * size);
  ids.forEach((k, i) => {
    ok[k] = 1;
    img.set(out.subarray(i * 4, i * 4 + 4), k * 4);
  });
  const far = 2.6 / model.dense;
  for (const hop of rays < 200 ? [1, 2] : [1]) {
    const to = img.slice();
    for (const k of ids) {
      const x = k % size,
        y = (k - x) / size,
        o = k * 8,
        s = [0, 0, 0, 0];
      let sum = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const X = x + i * hop,
            Y = y + j * hop,
            q = Y * size + X;
          if (X < 0 || Y < 0 || X >= size || Y >= size || !ok[q]) continue;
          const p = q * 8,
            e = Math.hypot(texel[o] - texel[p], texel[o + 1] - texel[p + 1], texel[o + 2] - texel[p + 2]),
            c = texel[o + 3] * texel[p + 3] + texel[o + 4] * texel[p + 4] + texel[o + 5] * texel[p + 5];
          if (e > far * hop * 1.6 || c < 0.9 || texel[o + 6] !== texel[p + 6]) continue;
          const w = (2 - Math.abs(i)) * (2 - Math.abs(j));
          sum += w;
          for (let c2 = 0; c2 < 4; c2++) s[c2] += img[q * 4 + c2] * w;
        }
      for (let c = 0; c < 4; c++) to[k * 4 + c] = s[c] / sum;
    }
    img = to;
  }
  for (let r = 0; r < 4; r++) {
    const was = ok.slice(),
      src = img.slice();
    for (let k = 0; k < was.length; k++) {
      if (was[k]) continue;
      const x = k % size,
        y = (k - x) / size;
      let n = 0;
      const s = [0, 0, 0, 0];
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const X = x + i,
          Y = y + j,
          q = Y * size + X;
        if (X < 0 || Y < 0 || X >= size || Y >= size || !was[q]) continue;
        n++;
        for (let c = 0; c < 4; c++) s[c] += src[q * 4 + c];
      }
      if (n) {
        ok[k] = 1;
        for (let c = 0; c < 4; c++) img[k * 4 + c] = s[c] / n;
      }
    }
  }
  const deep = hand ? 1 : 2,
    grey = Buffer.alloc(size * size * deep * 2),
    code = (x: number) => Math.round(Math.min(1, Math.cbrt(Math.max(0, x))) * 255),
    high = [0, 0, 0, 0];
  for (let k = 0; k < size * size; k++)
    for (let c = 0; c < deep * 2; c++) {
      const x = k % size,
        y = (k - x) / size;
      grey[(y + (c >> 1) * size) * size * 2 + x + (c % 2) * size] = code(img[k * 4 + c]);
      high[c] = Math.max(high[c], img[k * 4 + c]);
    }
  const sharp = createRequire('/tmp/sharp/')('sharp') as Sharp;
  mkdirSync('public/pod', { recursive: true });
  const file = await sharp(grey, { raw: { width: size * 2, height: size * deep, channels: 1 } })
    .webp({ nearLossless: true, quality: 80, effort: 5 })
    .toBuffer();
  writeFileSync(`public/pod/${name0}.webp`, file);
  writeFileSync(`public/pod/${name0}.json`, JSON.stringify({ size, rays, mark: model.mark }));
  console.log(
    'highest',
    high.map((x) => x.toFixed(2)).join(' '),
    (file.length / 1e6).toFixed(2),
    'MB',
    ((Date.now() - t0) / 1000).toFixed(0),
    's',
  );
  if (held) {
    const n = skin,
      f = held.index.length,
      b = new ArrayBuffer(8 + n * 16 + f * 4),
      head = new Uint32Array(b, 0, 2);
    head[0] = n;
    head[1] = f;
    const p = new Int16Array(b, 8, n * 4),
      N = new Int8Array(b, 8 + n * 8, n * 4);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        p[i * 4 + k] = Math.round(held.position[i * 3 + k] * 60000);
        N[i * 4 + k] = Math.round(held.normal[i * 3 + k] * 127);
      }
    const t = new Uint8Array(b, 8 + n * 12, n * 4),
      o = ids.length * 4;
    for (let i = 0; i < n; i++) {
      const dark = 1 - (0.55 * held.tag[i * 4 + 2]) / 128;
      t[i * 4] = held.tag[i * 4];
      t[i * 4 + 1] = held.tag[i * 4 + 1];
      t[i * 4 + 2] = code(out[o + i * 4] * dark);
      t[i * 4 + 3] = code(out[o + i * 4 + 1] * dark);
    }
    new Uint32Array(b, 8 + n * 16, f).set(held.index);
    writeFileSync('public/pod/glove.bin', new Uint8Array(b));
    console.log('glove', n, 'points', f / 3, 'triangles', (b.byteLength / 1e6).toFixed(2), 'MB');
  }
}
