export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

export function smooth(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash(i: number, j: number, seed: number): number {
  const mixed = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177)) | 0;
  const stirred = Math.imul(mixed ^ (mixed >>> 13), 1103515245);
  return ((stirred ^ (stirred >>> 16)) >>> 0) / 2147483648 - 1;
}

export function noise(x: number, y: number, seed = 0): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const p = u * u * (3 - 2 * u);
  const q = v * v * (3 - 2 * v);
  const near = mix(hash(i, j, seed), hash(i + 1, j, seed), p);
  const far = mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), p);
  return mix(near, far, q);
}

export function dice(seed: number): () => number {
  let state = (seed * 48271 + 11) % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
