import { readFileSync, writeFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import type { Ground } from '../../src/world/types.ts';

interface Place {
  x: number;
  z: number;
  heading: number;
  cost: number;
  bend: number;
  lean: number;
}

const at = (n: string) => new URL(`../../public/world/${n}`, import.meta.url),
  b = readFileSync(at('top.bin')),
  info = JSON.parse(readFileSync(at('top.json'), 'utf8')) as GroundInfo;
const g: Ground = openGround({ top: b, info }),
  all: Place[] = [],
  HOME = [3, 32];
for (let x = -56; x <= 56; x++)
  for (let z = -56; z <= 56; z++) {
    if (g.room(x, z) < 8 || Math.hypot(x - HOME[0], z - HOME[1]) < 13) continue;
    let wet = 0,
      stone = 0,
      bend = 0;
    const mid = g.height(x, z);
    let sx = 0,
      sz = 0,
      xx = 0,
      n = 0,
      sum = 0;
    const list: [number, number, number][] = [];
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++)
        if (i * i + j * j <= 36) {
          const h = g.height(x + i, z + j) - mid;
          list.push([i, j, h]);
          sx += i * h;
          sz += j * h;
          xx += i * i;
          sum += h;
          n++;
          wet = Math.max(wet, g.deep(x + i, z + j));
          stone = Math.max(stone, g.stone(x + i, z + j));
        }
    if (wet > 0 || stone > 0.1) continue;
    const a = sx / xx,
      c = sz / xx,
      m = sum / n;
    for (const [i, j, h] of list) bend = Math.max(bend, Math.abs(h - m - a * i - c * j));
    let best = { worst: Infinity, w: 0 };
    for (let k = 0; k < 16; k++) {
      const w = (k / 16) * 6.2832;
      let worst = 0,
        y = mid;
      for (let d = 0.5; d <= 48; d += 0.5) {
        const u = x + Math.sin(w) * d,
          v = z + Math.cos(w) * d,
          h = g.height(u, v);
        worst = Math.max(
          worst,
          Math.abs(h - y),
          g.deep(u, v) * 3,
          g.room(u, v) < 6 ? 9 : 0,
          g.stone(u, v) > 0.35 ? 2 : 0,
        );
        y = h;
      }
      if (worst < best.worst) best = { worst, w };
    }
    if (best.worst > 1) continue;
    all.push({
      x,
      z,
      heading: +best.w.toFixed(3),
      cost: bend + Math.hypot(a, c) * 1.5 + best.worst * 0.5,
      bend,
      lean: Math.hypot(a, c),
    });
  }
all.sort((p, q) => p.cost - q.cost);
const taken: Place[] = [];
for (const s of all) {
  if (taken.length === 6) break;
  if (taken.every((t) => Math.hypot(t.x - s.x, t.z - s.z) > 20)) taken.push(s);
}
console.log(
  all.length,
  'places',
  taken.map((s) => `${s.x} ${s.z} bend ${s.bend.toFixed(2)} lean ${s.lean.toFixed(3)}`).join('; '),
);
if (taken.length < 6) throw new Error('Not enough open places');
info.starts = taken.map(({ x, z, heading }) => ({ x, z, heading }));
writeFileSync(at('top.json'), JSON.stringify(info));
