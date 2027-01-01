export type Key = readonly [at: number, value: number];

const ease = (k: number): number => k * k * (3 - 2 * k);

export function curve(keys: readonly Key[]): (time: number) => number {
  return (time) => {
    if (time <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [end, to] = keys[i];
      if (time > end) continue;
      const [start, from] = keys[i - 1];
      return from + (to - from) * ease((time - start) / (end - start));
    }
    return keys[keys.length - 1][1];
  };
}

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export const mix = (from: number, to: number, k: number): number => from + (to - from) * k;

export const smooth = (low: number, high: number, value: number): number =>
  ease(clamp((value - low) / (high - low), 0, 1));

export function rumble(time: number, rate: number, seed: number): number {
  const at = time * rate;
  const a = Math.sin(at * 6.283 + seed * 1.7);
  const b = Math.sin(at * 10.166 + seed * 4.1);
  const c = Math.sin(at * 16.449 + seed * 2.3);
  const d = Math.sin(at * 2.718 + seed * 5.9);
  return (a * 0.4 + b * 0.3 + c * 0.2) * (0.72 + 0.28 * d);
}
