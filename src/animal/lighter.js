// Lighter versions of a body for animals further away and for shadows. The vertices stay as they are, only the list of
// triangles gets shorter: all vertices in a small cube are drawn together to the one nearest their middle.
export function lighter({position, index, sheets}, size) {
  const count = position.length / 3, inv = 1 / size, ids = new Uint32Array(count), cubes = new Map()
  let cap = 1 << 14, sums = new Float64Array(cap * 4), n = 0
  // A fan or frill ends in two coincident rims with opposite normals. Its
  // faces must never borrow a representative from each other or the head.
  let sheet = 0, split = sheets?.[0] ?? count
  for (let i = 0; i < count; i++) {
    if (i === split) { cubes.clear(); split = sheets[++sheet] ?? count }
    const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2]
    const key = (Math.floor(x * inv) + 1024) * 4194304 + (Math.floor(y * inv) + 1024) * 2048 + Math.floor(z * inv) + 1024
    let id = cubes.get(key); if (id === undefined) { id = n++; cubes.set(key, id); if (n > cap) { const more = new Float64Array(cap * 8); more.set(sums); sums = more; cap *= 2 } }
    ids[i] = id; sums[id * 4] += x; sums[id * 4 + 1] += y; sums[id * 4 + 2] += z; sums[id * 4 + 3]++
  }
  const chosen = new Uint32Array(n), near = new Float64Array(n).fill(1e9)
  for (let i = 0; i < count; i++) {
    const id = ids[i], k = 1 / sums[id * 4 + 3], d = (position[i * 3] - sums[id * 4] * k) ** 2 + (position[i * 3 + 1] - sums[id * 4 + 1] * k) ** 2 + (position[i * 3 + 2] - sums[id * 4 + 2] * k) ** 2
    if (d < near[id]) { near[id] = d; chosen[id] = i }
  }
  const out = new Uint32Array(index.length); let m = 0
  for (let i = 0; i < index.length; i += 3) {
    const a = ids[index[i]], b = ids[index[i + 1]], c = ids[index[i + 2]]
    if (a !== b && b !== c && a !== c) { out[m++] = chosen[a]; out[m++] = chosen[b]; out[m++] = chosen[c] }
  }
  return out.slice(0, m)
}
// One cube edge for each version, in metres. A picture of 1080 lines at 65 degrees shows 1.2 mm per metre of distance.
export const steps = plan => { const cell = plan.height * (plan.stance === 'sprawl' ? .0165 : .0115); return [cell * 1.8, cell * 3.4, cell * 6.8] }
