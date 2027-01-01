import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { M, parts, type Mark, type Triple } from './shape.ts';
import { BONE } from '../../src/people/plan.ts';

interface Work {
  quick?: boolean;
  simplifier: string;
}
interface Simplifier {
  ready: Promise<void>;
  simplifyWithAttributes(
    corners: Uint32Array,
    points: Float32Array,
    step: number,
    attributes: Float32Array,
    width: number,
    weights: number[],
    lock: Uint8Array | null,
    count: number,
    error: number,
    flags: string[],
  ): [corners: Uint32Array, error: number];
}
interface Baked {
  i: number;
  raw: number;
  position: Float32Array;
  normal: Float32Array;
  line: Int16Array;
  mark: Uint8Array;
  bone: Uint8Array;
  weight: Uint8Array;
  lods: Uint16Array[];
  ms: number;
}
interface Listed {
  name: string;
  at: number;
  points: number;
  twin: number;
  band: number;
  lods: [from: number, count: number][];
}
type Field = (x: number, y: number, z: number) => number;
type Slope = [x: number, y: number, z: number, steep: number];

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  quick = process.argv.includes('quick') || (workerData as Work | null)?.quick,
  SCALE = quick ? 1.6 : 1;

if (isMainThread) {
  const t0 = Date.now(),
    done: Baked[] = [],
    jobs = parts.map((p, i) => i).sort((a, b) => parts[b].tris[0] / parts[b].step - parts[a].tris[0] / parts[a].step);
  await Promise.all(
    Array.from(
      { length: availableParallelism() },
      () =>
        new Promise<void>((ok, no) => {
          const w = new Worker(new URL(import.meta.url), { workerData: { quick, simplifier: process.env.MESHOPT } });
          const next = () => {
            if (jobs.length) w.postMessage(jobs.shift());
            else {
              void w.terminate();
              ok();
            }
          };
          w.on('message', (m: Baked | { i?: undefined }) => {
            if (m.i !== undefined) {
              done[m.i] = m;
              console.log(
                parts[m.i].name.padEnd(20),
                String(m.raw).padStart(7),
                'raw',
                m.lods.map((l) => String(l.length / 3).padStart(6)).join(' '),
                ' points',
                m.position.length / 3,
                `${(m.ms / 1000).toFixed(1)} s`,
              );
            }
            next();
          });
          w.on('error', no);
        }),
    ),
  );
  const list: Listed[] = [],
    N = done.reduce((s, m) => s + m.position.length / 3, 0),
    I = done.reduce((s, m) => s + m.lods.reduce((a, l) => a + l.length, 0), 0),
    at = new Uint16Array(N * 3),
    normal = new Int16Array(N * 3),
    line = new Int16Array(N * 2),
    mark = new Uint8Array(N * 3),
    bone = new Uint8Array(N * 4),
    weight = new Uint8Array(N * 4),
    index = new Uint16Array(I);
  let v = 0,
    k = 0;
  const total = [0, 0, 0];
  done.forEach((m, i) => {
    const n = m.position.length / 3;
    for (let j = 0; j < n * 3; j++) {
      at[v * 3 + j] = Math.round(((m.position[j] + (j % 3 === 1 ? 0 : 0.7)) / 2.1) * 65535 + (j % 3 === 1 ? 1500 : 0));
      normal[v * 3 + j] = Math.round(clamp(m.normal[j], -1, 1) * 32767);
    }
    mark.set(m.mark, v * 3);
    line.set(m.line, v * 2);
    bone.set(m.bone, v * 4);
    weight.set(m.weight, v * 4);
    list.push({
      name: parts[i].name,
      at: v,
      points: n,
      twin: parts[i].twin ? 1 : 0,
      band: parts[i].band,
      lods: m.lods.map((l): [from: number, count: number] => {
        index.set(l, k);
        const r: [from: number, count: number] = [k, l.length];
        k += l.length;
        return r;
      }),
    });
    v += n;
    m.lods.forEach((l, j) => {
      total[j] += (l.length / 3) * (parts[i].twin ? 2 : 1);
    });
  });
  const head = Buffer.from(JSON.stringify({ points: N, corners: I, parts: list })),
    pad = Buffer.alloc((4 - ((head.length + 4) % 4)) % 4, 32),
    size = Buffer.alloc(4);
  size.writeUInt32LE(head.length + pad.length);
  const file = Buffer.concat([
    size,
    head,
    pad,
    ...[at, normal, line, index, mark, bone, weight].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)),
  ]);
  mkdirSync('public/people', { recursive: true });
  writeFileSync('public/people/suit.bin', file);
  console.log(
    `triangles on a person: ${total.join(', ')}; points stored ${N}; ${(file.length / 1024).toFixed(0)} KB; ${((Date.now() - t0) / 1000).toFixed(0)} s`,
  );
} else {
  const { MeshoptSimplifier: S } = (await import((workerData as Work).simplifier)) as { MeshoptSimplifier: Simplifier };
  await S.ready;
  parentPort!.on('message', (i: number) => parentPort!.postMessage(make(i, S)));
  parentPort!.postMessage({});
}

function world(x: number, y: number, z: number, but = -1, most = 0.3, hides = false) {
  let d = most;
  parts.forEach((p, i) => {
    if (i === but || (hides && !p.hides)) return;
    for (const s of p.twin ? [1, -1] : [1]) {
      const X = x * s,
        a = Math.max(p.lo[0] - X, X - p.hi[0], 0),
        b = Math.max(p.lo[1] - y, y - p.hi[1], 0),
        c = Math.max(p.lo[2] - z, z - p.hi[2], 0),
        far = Math.hypot(a, b, c);
      if (far >= d) continue;
      d = Math.min(d, far > 0.01 ? far + 0.004 : p.d(X, y, z));
    }
  });
  return d;
}
function nets(f: Field, lo: number[], hi: number[], step: number) {
  const [X, Y, Z] = lo.map((v, k) => Math.ceil((hi[k] - v) / step) + 1),
    v = new Float32Array(X * Y * Z),
    id = new Int32Array(X * Y * Z).fill(-1),
    at = (x: number, y: number, z: number) => (z * Y + y) * X + x,
    pos: number[] = [],
    idx: number[] = [],
    B = 6;
  for (let z = 0; z < Z; z += B)
    for (let y = 0; y < Y; y += B)
      for (let x = 0; x < X; x += B) {
        const c = f(lo[0] + (x + B / 2) * step, lo[1] + (y + B / 2) * step, lo[2] + (z + B / 2) * step),
          far = Math.abs(c) > step * B * 1.45 + 0.008;
        for (let k = z; k < Math.min(Z, z + B); k++)
          for (let j = y; j < Math.min(Y, y + B); j++)
            for (let i = x; i < Math.min(X, x + B); i++)
              v[at(i, j, k)] = far ? c : f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
      }
  for (let z = 0; z < Z; z++)
    for (let y = 0; y < Y; y++)
      for (let x = 0; x < X; x++)
        if (!x || !y || !z || x === X - 1 || y === Y - 1 || z === Z - 1)
          v[at(x, y, z)] = Math.max(v[at(x, y, z)], step * 0.5);
  const E = [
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
    ],
    c = new Float32Array(8);
  for (let z = 0; z + 1 < Z; z++)
    for (let y = 0; y + 1 < Y; y++)
      for (let x = 0; x + 1 < X; x++) {
        let s = 0;
        for (let i = 0; i < 8; i++) {
          c[i] = v[at(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))];
          if (c[i] < 0) s++;
        }
        if (!s || s === 8) continue;
        let px = 0,
          py = 0,
          pz = 0,
          m = 0;
        for (const [a, b] of E) {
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
            C = g(1, 0),
            D = g(1, 1),
            F = g(0, 1);
          if (Math.min(A, C, D, F) < 0) continue;
          if (a) idx.push(A, C, D, A, D, F);
          else idx.push(A, D, C, A, F, D);
        }
      }
  return { pos, idx };
}
function bent(f: Field, x: number, y: number, z: number, a: number, b: number, c: number, steep?: number): number;
function bent(f: Field, x: number, y: number, z: number, a: number, b: number, c: number): number {
  const l = Math.hypot(a, c),
    up = l > 0.1,
    ux = up ? c / l : 1,
    uz = up ? -a / l : 0,
    vx = b * uz,
    vy = c * ux - a * uz,
    vz = -b * ux,
    reach = 0.0065;
  let bend = 0;
  for (let q = 0; q < 8; q++) {
    const A = (q * Math.PI) / 4,
      C = Math.cos(A) * reach,
      D = Math.sin(A) * reach;
    bend += f(x + ux * C + vx * D, y + vy * D, z + uz * C + vz * D) / reach / 8;
  }
  return clamp(bend, -0.5, 0.5);
}
function make(i: number, S: Simplifier) {
  const t0 = Date.now(),
    p = parts[i],
    step = p.step * SCALE,
    f: Field = (x, y, z) => p.d(x, y, z),
    { pos, idx } = nets(
      f,
      p.lo.map((v) => v - step * 2),
      p.hi.map((v) => v + step * 2),
      step,
    ),
    N = pos.length / 3,
    normal = new Float32Array(N * 3),
    mats = new Float32Array(N),
    o = {} as Mark;
  const e = p.soft ? 0.0016 : 0.0007,
    slope = (x: number, y: number, z: number): Slope => {
      const a = f(x + e, y, z) - f(x - e, y, z),
        b = f(x, y + e, z) - f(x, y - e, z),
        c = f(x, y, z + e) - f(x, y, z - e),
        l = Math.hypot(a, b, c) || 1;
      return [a / l, b / l, c / l, l / (2 * e)];
    };
  const tell = new Float32Array(N * 3),
    hidden = new Uint8Array(N),
    deep = p.soft ? 0.011 : 0.004;
  for (let n = 0; n < N; n++) {
    let x = pos[n * 3],
      y = pos[n * 3 + 1],
      z = pos[n * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const d = f(x, y, z),
        g = slope(x, y, z),
        m = clamp(d / Math.max(0.4, g[3]), -step * 0.7, step * 0.7) * 0.85;
      x -= g[0] * m;
      y -= g[1] * m;
      z -= g[2] * m;
    }
    pos[n * 3] = x;
    pos[n * 3 + 1] = y;
    pos[n * 3 + 2] = z;
    const g = slope(x, y, z);
    normal[n * 3] = g[0];
    normal[n * 3 + 1] = g[1];
    normal[n * 3 + 2] = g[2];
    o.mat = p.mat;
    f(x, y, z);
    p.d(x, y, z, o);
    mats[n] = o.mat;
    hidden[n] = !p.keep && world(x, y, z, i, 0.02, true) < -deep ? 1 : 0;
    o.paint = 0;
    o.seam = 0.2;
    p.d(x, y, z, o);
    tell[n * 3] = clamp((Math.abs(o.paint) - p.band) / 0.02, -1, 1) * (p.band ? 1 : 0);
    tell[n * 3 + 1] = clamp(o.seam / 0.04, -1, 1);
    if (!p.soft) tell[n * 3 + 2] = bent(f, x, y, z, ...g);
  }
  const tri: number[] = [];
  for (let k = 0; k < idx.length; k += 3)
    if (!(hidden[idx[k]] && hidden[idx[k + 1]] && hidden[idx[k + 2]])) tri.push(idx[k], idx[k + 1], idx[k + 2]);
  const raw = tri.length / 3;
  const attr = new Float32Array(N * 7);
  for (let n = 0; n < N; n++) {
    attr.set(normal.subarray(n * 3, n * 3 + 3), n * 7);
    attr[n * 7 + 3] = mats[n] * 2;
    attr.set(tell.subarray(n * 3, n * 3 + 3), n * 7 + 4);
  }
  const P = new Float32Array(pos),
    size = Math.max(...p.hi.map((v, k) => v - p.lo[k])),
    lods: Uint32Array[] = [];
  let from: Uint32Array = new Uint32Array(tri);
  for (const [k, want] of p.tris.entries()) {
    if (!want) {
      lods.push(new Uint32Array(0));
      continue;
    }
    const goal = Math.min(from.length, Math.round(want * (quick ? 0.6 : 0.72)) * 3),
      w = size * [0.1, 0.08, 0.05][k];
    const [r] = S.simplifyWithAttributes(from, P, 3, attr, 7, [w, w, w, w, w, w * 0.3, w * 1.2], null, goal, 1, []);
    from = r;
    lods.push(r);
  }
  const id = new Int32Array(N).fill(-1),
    list: number[] = [];
  for (const n of lods[0])
    if (id[n] < 0) {
      id[n] = list.length;
      list.push(n);
    }
  for (const l of lods) for (let k = 0; k < l.length; k++) l[k] = id[l[k]];
  const n = list.length,
    out = {
      i,
      raw,
      position: new Float32Array(n * 3),
      normal: new Float32Array(n * 3),
      line: new Int16Array(n * 2),
      mark: new Uint8Array(n * 3),
      bone: new Uint8Array(n * 4),
      weight: new Uint8Array(n * 4),
      lods: lods.map((l) => Uint16Array.from(l)),
    } as Baked;
  if (n > 65535) throw Error(p.name + ' has too many points');
  const rays = Array.from({ length: quick ? 10 : 26 }, (_, k, m = quick ? 10 : 26): Triple => {
    const u = (k + 0.5) / m,
      a = k * 2.39996,
      r = Math.sqrt(u);
    return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)];
  });
  const bends = Float32Array.from(list, (s) =>
      bent(f, P[s * 3], P[s * 3 + 1], P[s * 3 + 2], normal[s * 3], normal[s * 3 + 1], normal[s * 3 + 2]),
    ),
    spots: [corners: number[], share: number[], bend: number, size: number][] = [];
  if (!p.soft) {
    const l = lods[0],
      w = [
        [0.6, 0.2, 0.2],
        [0.2, 0.6, 0.2],
        [0.2, 0.2, 0.6],
        [0.45, 0.45, 0.1],
        [0.1, 0.45, 0.45],
        [0.45, 0.1, 0.45],
        [0.333, 0.333, 0.334],
      ];
    for (let t = 0; t < l.length; t += 3) {
      const v = [l[t], l[t + 1], l[t + 2]],
        q = v.map((k) => list[k]),
        size =
          Math.sqrt(
            Math.hypot(...[0, 1, 2].map((a) => P[q[1] * 3 + a] - P[q[0] * 3 + a])) *
              Math.hypot(...[0, 1, 2].map((a) => P[q[2] * 3 + a] - P[q[0] * 3 + a])),
          ) + 0.001;
      for (const u of w) {
        const at = [0, 1, 2].map(
          (a) => u[0] * P[q[0] * 3 + a] + u[1] * P[q[1] * 3 + a] + u[2] * P[q[2] * 3 + a],
        ) as Triple;
        const d = f(...at),
          g = slope(...at);
        at.forEach((_, a) => {
          at[a] -= g[a] * clamp(d, -0.004, 0.004);
        });
        spots.push([v, u, bent(f, ...at, ...slope(...at)), size]);
      }
    }
    const top = new Float32Array(list.length),
      low = new Float32Array(list.length);
    for (let k = 0; k < 40; k++) {
      top.fill(0);
      low.fill(1e-6);
      for (const [v, u, b, s] of spots) {
        const e = b - (bends[v[0]] * u[0] + bends[v[1]] * u[1] + bends[v[2]] * u[2]);
        for (let j = 0; j < 3; j++) {
          top[v[j]] += e * u[j] * s;
          low[v[j]] += u[j] * s;
        }
      }
      for (let j = 0; j < list.length; j++) bends[j] = clamp(bends[j] + (top[j] / low[j]) * 1.2, -0.5, 0.5);
    }
  }
  list.forEach((s, k) => {
    const x = P[s * 3],
      y = P[s * 3 + 1],
      z = P[s * 3 + 2],
      a = normal[s * 3],
      b = normal[s * 3 + 1],
      c = normal[s * 3 + 2];
    out.position.set([x, y, z], k * 3);
    out.normal.set([a, b, c], k * 3);
    const l = Math.hypot(a, c) > 0.1 ? Math.hypot(a, c) : 1,
      ux = Math.hypot(a, c) > 0.1 ? c / l : 1,
      uy = 0,
      uz = Math.hypot(a, c) > 0.1 ? -a / l : 0,
      vx = b * uz - c * uy,
      vy = c * ux - a * uz,
      vz = a * uy - b * ux;
    let lift = 0.003;
    while (lift < 0.012 && world(x + a * lift, y + b * lift, z + c * lift, i, 0.02) < 0.002) lift += 0.0015;
    let light = 0;
    for (const [r, t, h] of rays) {
      const X = ux * r + vx * t + a * h,
        Y = uy * r + vy * t + b * h,
        Z = uz * r + vz * t + c * h;
      let far = 0.009,
        open = 1;
      for (let q = 0; q < 9 && far < 0.3; q++) {
        const d = world(x + a * lift + X * far, y + b * lift + Y * far, z + c * lift + Z * far);
        open = Math.min(open, clamp((d / far) * 5 + 0.1));
        if (open <= 0.1) {
          open = 0;
          break;
        }
        far += Math.max(0.008, d);
      }
      light += open;
    }
    light = Math.max(light / rays.length, p.least?.(x, y, z) ?? 0);
    const bend = bends[k];
    o.paint = 0;
    o.seam = 0.2;
    o.mat = p.mat;
    p.d(x, y, z, o);
    out.mark.set([Math.round(o.mat), Math.round(clamp(bend * 1.6 + 0.5) * 255), Math.round(clamp(light) * 255)], k * 3);
    out.line.set(
      [o.paint, o.seam].map((v) => Math.round(clamp(v / 0.25, -1, 1) * 32767)),
      k * 2,
    );
    let rest = 255;
    p.bones(x, y, z).forEach(([B, w], q, all) => {
      const W = q === all.length - 1 ? rest : Math.min(rest, Math.round(w * 255));
      rest -= W;
      out.bone[k * 4 + q] = typeof B === 'string' ? BONE[B] : B;
      out.weight[k * 4 + q] = W;
    });
  });
  out.ms = Date.now() - t0;
  return out;
}
export { M };
