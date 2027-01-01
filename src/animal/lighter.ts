import type { Plan } from './types.ts';

export interface Surface {
  position: ArrayLike<number>;
  index: ArrayLike<number>;
  sheets?: number[];
}

export function lighter({ position, index, sheets }: Surface, size: number): Uint32Array<ArrayBuffer> {
  const count = position.length / 3,
    inv = 1 / size,
    ids = new Uint32Array(count),
    cubes = new Map<number, number>();
  let cap = 1 << 14,
    sums = new Float64Array(cap * 4),
    n = 0;
  let sheet = 0,
    split = sheets?.[0] ?? count;
  for (let i = 0; i < count; i++) {
    if (i === split) {
      cubes.clear();
      split = sheets![++sheet] ?? count;
    }
    const x = position[i * 3],
      y = position[i * 3 + 1],
      z = position[i * 3 + 2];
    const key =
      (Math.floor(x * inv) + 1024) * 4194304 + (Math.floor(y * inv) + 1024) * 2048 + Math.floor(z * inv) + 1024;
    let id = cubes.get(key);
    if (id === undefined) {
      id = n++;
      cubes.set(key, id);
      if (n > cap) {
        const more = new Float64Array(cap * 8);
        more.set(sums);
        sums = more;
        cap *= 2;
      }
    }
    ids[i] = id;
    sums[id * 4] += x;
    sums[id * 4 + 1] += y;
    sums[id * 4 + 2] += z;
    sums[id * 4 + 3]++;
  }
  const chosen = new Uint32Array(n),
    near = new Float64Array(n).fill(1e9);
  for (let i = 0; i < count; i++) {
    const id = ids[i],
      k = 1 / sums[id * 4 + 3],
      d =
        (position[i * 3] - sums[id * 4] * k) ** 2 +
        (position[i * 3 + 1] - sums[id * 4 + 1] * k) ** 2 +
        (position[i * 3 + 2] - sums[id * 4 + 2] * k) ** 2;
    if (d < near[id]) {
      near[id] = d;
      chosen[id] = i;
    }
  }
  const out = new Uint32Array(index.length);
  let m = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = ids[index[i]],
      b = ids[index[i + 1]],
      c = ids[index[i + 2]];
    if (a !== b && b !== c && a !== c) {
      out[m++] = chosen[a];
      out[m++] = chosen[b];
      out[m++] = chosen[c];
    }
  }
  return out.slice(0, m);
}
export const steps = (plan: Pick<Plan, 'height' | 'stance'>): number[] => {
  const cell = plan.height * (plan.stance === 'sprawl' ? 0.0165 : 0.0115);
  return [cell * 1.8, cell * 3.4, cell * 6.8];
};
