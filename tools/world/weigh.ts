import { readFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import type { RocksInfo } from '../../src/world/rocks.ts';
import type { Rgb } from '../../src/world/types.ts';
import type { ViewShots } from './view.ts';
const here = new URL('../../public/world/', import.meta.url),
  file = (name: string): Buffer => readFileSync(new URL(name, here)),
  cut = (b: Buffer): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const g = openGround({
    top: cut(file('top.bin')),
    info: JSON.parse(String(file('top.json'))) as GroundInfo,
  }),
  { rocks } = JSON.parse(String(file('rocks.json'))) as RocksInfo,
  { X, Y, Z, S, K, count } = g.stones,
  R = Float32Array.from({ length: count }, (_, i) => S[i] * 1.25);
const shots = JSON.parse(String(readFileSync(new URL('far.json', import.meta.url)))) as ViewShots,
  args = process.argv.slice(2),
  wrong = +(args.find((a) => a.startsWith('error='))?.slice(6) ?? 1.8);
for (const name of args.filter((a) => !a.includes('='))) {
  const { from, to, fov } = shots[name],
    ey = g.height(from[0], from[2]) + from[1],
    ty = g.height(to[0], to[2]) + to[1],
    w: Rgb = [to[0] - from[0], ty - ey, to[2] - from[2]],
    l = Math.hypot(...w),
    scale = 360 / Math.tan((fov! * Math.PI) / 360),
    sum: Record<string, [times: number, triangles: number]> = {};
  let all = 0;
  const worst: [triangles: number, r: number, far: number, kind: number][] = [];
  for (let i = 0; i < count; i++) {
    const a = X[i] - from[0],
      b = Y[i] - ey,
      c = Z[i] - from[2],
      far = Math.hypot(a, b, c),
      along = (a * w[0] + b * w[1] + c * w[2]) / l;
    if (
      along < -R[i] ||
      Math.sqrt(Math.max(0, far * far - along * along)) > along * 1.25 * Math.tan((fov! * Math.PI) / 360) * 1.6 + R[i]
    )
      continue;
    const px = scale / Math.max(0.05, far - R[i]);
    if (R[i] * px < 1) continue;
    const { lods, scale: own } = rocks[K[i]],
      e = (S[i] / own) * px,
      level = lods[3].error * e < wrong ? 3 : lods[2].error * e < wrong ? 2 : lods[1].error * e < wrong ? 1 : 0,
      t = lods[level].indices / 3;
    const k = `${K[i]}/${level}`;
    sum[k] ??= [0, 0];
    sum[k][0]++;
    sum[k][1] += t;
    all += t;
    worst.push([t, R[i], far, K[i]]);
  }
  console.log(
    name,
    (all / 1e6).toFixed(2),
    'M',
    Object.entries(sum)
      .sort((p, q) => q[1][1] - p[1][1])
      .slice(0, 9)
      .map(([k, [n, t]]) => `${k}: ${n} = ${(t / 1e6).toFixed(2)}`)
      .join('  '),
  );
}
