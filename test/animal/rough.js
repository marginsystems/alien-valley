// Stand-in ground for tests: hills, ledges and stones, no files needed.
export function rough(strength = 1) {
  const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b - .5 }
  const stone = (x, z) => { // round stones, one per cell
    let top = 0
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) for (let j = Math.floor(z) - 1; j <= Math.floor(z) + 1; j++) {
      if (hash(i + 91, j) > .4) continue
      const cx = i + hash(i, j + 7), cz = j + hash(i + 13, j), r = .15 + .3 * hash(i + 5, j + 5), d = Math.hypot(x - cx, z - cz) / r
      if (d < 1) top = Math.max(top, r * .55 * Math.sqrt(1 - d * d))
    }
    return top
  }
  return {
    half: 1e4,
    height: (x, z) => strength * (2.4 * noise(x / 17, z / 17) + .7 * noise(x / 4.3 + 9, z / 4.3) + .16 * noise(x / 1.1, z / 1.1 + 4) + stone(x * .8, z * .8))
  }
}
export const flat = {half: 1e4, height: () => 0}
