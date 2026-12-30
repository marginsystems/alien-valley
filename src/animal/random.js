// Small seeded random source. The same seed always grows the same animal.
export function seeded(seed) {
  let a = (seed ^ 0x9e3779b9) >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = 0; i < 4; i++) next()
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    // Leans towards the middle, like most measures in nature.
    bell: (lo, hi) => lo + (hi - lo) * (next() + next() + next()) / 3,
    chance: p => next() < p,
    pick: list => list[Math.floor(next() * list.length) % list.length],
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1))
  }
}
export const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
