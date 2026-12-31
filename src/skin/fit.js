// What the skin has to know about one grown body, worked out once from its rest pose. No Three.js, no DOM.
//
// 1. `along`: metres travelled along the grain, one number per vertex. Its slope follows the grain as well as
//    a single number can, so folds, stripes and the rings of a horn run across the body wherever it bends.
// 2. Scales: every scale has its own place on the surface. They grow outwards from the back in rows that
//    follow the grain, change size with the place on the body, and settle against their neighbours. The
//    shader finds them through a perfect hash: a small cell of space knows the (at most eight) scales in it.

const clamp = (x, a, b) => x < a ? a : x > b ? b : x
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export function seeded(seed) {
  let a = (seed * 2654435761 >>> 0) || 1
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}

// Vertices in the same place count as one, so a split seam does not cut the body.
function weld(position) {
  const count = position.length / 3, to = new Int32Array(count), size = 1 << Math.ceil(Math.log2(count * 2 + 16)), table = new Int32Array(size).fill(-1)
  let welded = 0
  const first = new Int32Array(count)
  for (let i = 0; i < count; i++) {
    const x = Math.round(position[i * 3] * 2e4), y = Math.round(position[i * 3 + 1] * 2e4), z = Math.round(position[i * 3 + 2] * 2e4)
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & size - 1
    for (;; h = h + 1 & size - 1) {
      const j = table[h]
      if (j < 0) { table[h] = i; first[welded] = i; to[i] = welded++; break }
      if (Math.round(position[j * 3] * 2e4) === x && Math.round(position[j * 3 + 1] * 2e4) === y && Math.round(position[j * 3 + 2] * 2e4) === z) { to[i] = to[j]; break }
    }
  }
  return {to, count: welded, first: first.subarray(0, welded)}
}

// Head, muzzle, eyes and feet are finer pieces of mesh that overlap the rest without touching it. Every vertex on such an
// edge is tied to the nearest vertex of another piece, so that the way along the body, the face and the legs go on there.
// Pairs of vertices. A sheet that only stands on the skin, like a sail, is not tied.
function link(mesh) {
  const {count, tris, position: P, horn} = mesh, up = Int32Array.from({length: count}, (_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  // Around a vertex inside the skin every neighbour is once the next and once the last one. At an edge they do not cancel out.
  const turn = new Int32Array(count), mark = i => Math.imul(i + 1, 0x9e3779b1); let long = 0
  for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) {
    const i = tris[t + k], j = tris[t + (k + 1) % 3], l = tris[t + (k + 2) % 3], a = top(i), b = top(j); if (a !== b) up[a] = b
    turn[i] = turn[i] + mark(j) - mark(l) | 0; if (k === 0) long += Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2])
  }
  const cell = long / (tris.length / 3 || 1) * 3.5, size = 1 << Math.ceil(Math.log2(count + 16)), first = new Int32Array(size).fill(-1), next = new Int32Array(count).fill(-1)
  const slot = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & size - 1, at = i => [Math.floor(P[i * 3] / cell), Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell)]
  for (let i = 0; i < count; i++) if (horn[i] < .5) { const h = slot(...at(i)); next[i] = first[h]; first[h] = i }
  const edges = new Map(), found = []
  for (let i = 0; i < count; i++) {
    if (!turn[i] || horn[i] >= .5) continue
    const own = top(i), [x, y, z] = at(i), e = edges.get(own) ?? edges.set(own, {all: 0, tied: 0}).get(own); let best = cell * cell, to = -1; e.all++
    for (let c = 0; c < 27; c++) for (let j = first[slot(x + c % 3 - 1, y + (c / 3 | 0) % 3 - 1, z + (c / 9 | 0) - 1)]; j >= 0; j = next[j]) { const a = P[i * 3] - P[j * 3], b = P[i * 3 + 1] - P[j * 3 + 1], d = P[i * 3 + 2] - P[j * 3 + 2], q = a * a + b * b + d * d; if (q < best && top(j) !== own) { best = q; to = j } }
    if (to >= 0) { e.tied++; found.push(i, to) }
  }
  const pairs = []; for (let k = 0; k < found.length; k += 2) { const a = edges.get(top(found[k])); if (a.tied > a.all * .8) pairs.push(found[k], found[k + 1]) }
  return pairs
}

// Least squares: how far along the grain is each vertex? Conjugate gradients from a walk over the mesh.
function measure(mesh, rounds) {
  const {count, tris, position, grain} = mesh, n = tris.length, s = new Float64Array(count), b = new Float64Array(count), degree = new Float64Array(count)
  const want = (i, j) => .5 * ((position[j * 3] - position[i * 3]) * (grain[i * 3] + grain[j * 3]) + (position[j * 3 + 1] - position[i * 3 + 1]) * (grain[i * 3 + 1] + grain[j * 3 + 1]) + (position[j * 3 + 2] - position[i * 3 + 2]) * (grain[i * 3 + 2] + grain[j * 3 + 2]))
  const start = new Int32Array(count + 1)
  const ties = mesh.ties ?? [], m = ties.length
  for (let i = 0; i < n; i++) start[tris[i] + 1] += 2
  for (let i = 0; i < m; i++) start[ties[i] + 1]++
  for (let i = 0; i < count; i++) start[i + 1] += start[i]
  const near = new Int32Array(n * 2 + m), at = start.slice()
  for (let t = 0; t < n; t += 3) for (let k = 0; k < 3; k++) {
    const i = tris[t + k], j = tris[t + (k + 1) % 3], w = want(i, j)
    near[at[i]++] = j; near[at[j]++] = i
    b[i] -= w; b[j] += w; degree[i]++; degree[j]++
  }
  for (let t = 0; t < m; t += 2) { const i = ties[t], j = ties[t + 1], w = want(i, j); near[at[i]++] = j; near[at[j]++] = i; b[i] -= w; b[j] += w; degree[i]++; degree[j]++ }
  const part = new Int32Array(count).fill(-1), queue = new Int32Array(count)
  let parts = 0
  for (let root = 0; root < count; root++) {
    if (part[root] >= 0) continue
    let head = 0, tail = 0
    queue[tail++] = root; part[root] = parts
    while (head < tail) {
      const i = queue[head++]
      for (let e = start[i]; e < start[i + 1]; e++) { const j = near[e]; if (part[j] < 0) { part[j] = parts; s[j] = s[i] + want(i, j); queue[tail++] = j } }
    }
    parts++
  }
  const r = new Float64Array(count), p = new Float64Array(count), q = new Float64Array(count)
  const apply = (x, y) => { y.fill(0); for (let t = 0; t < n; t += 3) { const i = tris[t], j = tris[t + 1], k = tris[t + 2], ij = x[i] - x[j], jk = x[j] - x[k], ki = x[k] - x[i]; y[i] += ij - ki; y[j] += jk - ij; y[k] += ki - jk } for (let t = 0; t < m; t += 2) { const i = ties[t], j = ties[t + 1], d = x[i] - x[j]; y[i] += d; y[j] -= d } }
  apply(s, q)
  let rz = 0
  for (let i = 0; i < count; i++) { r[i] = b[i] - q[i]; p[i] = r[i] / (degree[i] || 1); rz += r[i] * p[i] }
  for (let round = 0; round < rounds && rz > 1e-12; round++) {
    apply(p, q)
    let pq = 0
    for (let i = 0; i < count; i++) pq += p[i] * q[i]
    if (!(pq > 0)) break
    const a = rz / pq
    let next = 0
    for (let i = 0; i < count; i++) { s[i] += a * p[i]; r[i] -= a * q[i]; next += r[i] * r[i] / (degree[i] || 1) }
    const beta = next / rz
    rz = next
    for (let i = 0; i < count; i++) p[i] = r[i] / (degree[i] || 1) + beta * p[i]
  }
  return {s, part, parts, start, near}
}

// 0 where a horn or claw leaves the skin, 1 at its tip.
function horns(mesh, along, start, near) {
  const {count, tone, horn} = mesh, tip = new Float32Array(count), seen = new Uint8Array(count), queue = new Int32Array(count)
  for (let root = 0; root < count; root++) {
    if (seen[root] || horn[root] < .5) continue
    let head = 0, tail = 0, low = Infinity, high = -Infinity, edge = 0, edges = 0
    queue[tail++] = root; seen[root] = 1
    while (head < tail) {
      const i = queue[head++]
      low = Math.min(low, along[i]); high = Math.max(high, along[i])
      for (let e = start[i]; e < start[i + 1]; e++) { const j = near[e]; if (horn[j] < .5) { edge += along[i]; edges++ } else if (!seen[j]) { seen[j] = 1; queue[tail++] = j } }
    }
    const span = Math.max(high - low, 1e-5), turned = edges > 0 && edge / edges > (low + high) / 2
    for (let k = 0; k < tail; k++) { const i = queue[k], t = (along[i] - low) / span; tip[i] = turned ? 1 - t : t }
  }
  return tip
}

// 1 at the toes, 0 where the leg meets the body: the way over the skin to the nearest toe.
function limbs(mesh, length, start, near) {
  const {count, position: P, tone} = mesh, far = new Float32Array(count).fill(Infinity), heap = [], limb = new Float32Array(count)
  const push = (i, d) => { let k = heap.length; heap.push(i); far[i] = d; while (k > 0) { const up = k - 1 >> 1; if (far[heap[up]] <= d) break; heap[k] = heap[up]; k = up } heap[k] = i }
  for (let i = 0; i < count; i++) if (tone[i * 4 + 3] < .04) push(i, 0)
  while (heap.length) {
    const i = heap[0], last = heap.pop(), d = far[i], n = heap.length
    if (n) { let k = 0; for (;;) { let c = k * 2 + 1; if (c >= n) break; if (c + 1 < n && far[heap[c + 1]] < far[heap[c]]) c++; if (far[heap[c]] >= far[last]) break; heap[k] = heap[c]; k = c } heap[k] = last }
    if (limb[i] || d > length) continue
    limb[i] = 1 - d / length + 1e-6
    for (let e = start[i]; e < start[i + 1]; e++) { const j = near[e], l = d + Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]); if (l < far[j] - 1e-7) push(j, l) }
  }
  return limb
}

// Skin is loose around a joint, not only in it: the creases, evened out over the flesh around them.
function loosen(mesh) {
  const {count, position: P, tone, horn} = mesh, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < count * 3; i++) { low[i % 3] = Math.min(low[i % 3], P[i]); high[i % 3] = Math.max(high[i % 3], P[i]) }
  const cell = Math.max(1e-4, (high[1] - low[1]) * .028), X = Math.ceil((high[0] - low[0]) / cell) + 3, Y = Math.ceil((high[1] - low[1]) / cell) + 3, Z = Math.ceil((high[2] - low[2]) / cell) + 3
  let sum = new Float32Array(X * Y * Z), many = new Float32Array(X * Y * Z)
  const at = i => [0, 1, 2].map(m => (P[i * 3 + m] - low[m]) / cell + 1)
  for (let i = 0; i < count; i++) if (horn[i] < .5) { const [x, y, z] = at(i).map(Math.round), c = x + X * (y + Y * z); sum[c] += tone[i * 4 + 2]; many[c]++ }
  // Every cell counts once, however fine the mesh is there.
  for (let c = 0; c < sum.length; c++) if (many[c]) { sum[c] /= many[c]; many[c] = 1 }
  for (let pass = 0; pass < 3; pass++) for (const step of [1, X, X * Y]) for (const [name, a] of [['sum', sum], ['many', many]]) { const b = a.slice(); for (let c = step; c < a.length - step; c++) b[c] = (a[c - step] + a[c] * 2 + a[c + step]) * .25; name === 'sum' ? sum = b : many = b }
  const loose = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const p = at(i), o = p.map(Math.floor), f = p.map((v, m) => v - o[m]); let s = 0, n = 0
    for (let k = 0; k < 8; k++) { const w = (k & 1 ? f[0] : 1 - f[0]) * (k & 2 ? f[1] : 1 - f[1]) * (k & 4 ? f[2] : 1 - f[2]), c = o[0] + (k & 1) + X * (o[1] + (k >> 1 & 1) + Y * (o[2] + (k >> 2))); s += w * sum[c]; n += w * many[c] }
    loose[i] = n > 1e-6 ? Math.min(1, s / n) : 0
  }
  return loose
}

// How big a scale is here, as a multiple of `plan.skin.grain`, and what it looks like.
export function scaleKind(back, leg, crease, wet, face, style) {
  const belly = 1 - smooth(.1, .34, back), foot = 1 - smooth(.05, .7, leg), joint = smooth(.25, .8, crease)
  let size = 1 + belly * style.belly + smooth(.45, .95, back) * style.ridge
  size *= 1 - .42 * foot; size *= 1 - .42 * joint; size *= 1 - .45 * smooth(.2, .8, wet); size *= 1 - .52 * face
  return {
    size: clamp(size, .36, 2.4),
    lap: clamp(style.lap * (1 - joint * .8) * (1 - .35 * belly) * (1 - foot * .25), 0, 1),
    keel: clamp(style.keel * smooth(.4, .85, back) * (1 - joint), 0, 1),
    square: clamp(belly * .85 + style.square * (1 - belly), 0, 1)
  }
}

// An arched leg is much longer than its hip is high, so its bones count.
export const legLength = plan => Math.max(0, ...(plan.girdles || []).map(g => (g.bone || []).reduce((sum, b) => sum + b, 0))) || plan.leg

// For a worker: everything `createSkin` would work out in the first frame. The result may be posted, its big
// arrays are listed in `buffers`.
export function layOut(plan, body) {
  const laid = fitBody(body, {...plan.skin, face: plan.head?.length, leg: legLength(plan)}), s = laid.scales
  laid.buffers = [laid.data, s?.spots, s?.lists, s?.shift].filter(Boolean).map(a => a.buffer)
  if (s) delete s.size
  return laid
}

export const SPOTS = 256, CELLS = 1024, REACH = 1.12
const mix32 = k => { k ^= k >>> 16; k = Math.imul(k, 0x7feb352d); k ^= k >>> 15; k = Math.imul(k, 0x846ca68b); return (k ^ k >>> 16) >>> 0 }

export function fitBody({position, normal, index, tone, part, grain}, skin, {scales = skin.kind === 'scales', most = 60000, rounds = 90} = {}) {
  const vertices = position.length / 3, w = weld(position), count = w.count
  const mesh = {count, position: new Float64Array(count * 3), normal: new Float64Array(count * 3), grain: new Float64Array(count * 3), tone: new Float64Array(count * 4), horn: new Float64Array(count), wet: new Float64Array(count)}
  for (let i = 0; i < count; i++) {
    const v = w.first[i]
    let nx = normal[v * 3], ny = normal[v * 3 + 1], nz = normal[v * 3 + 2], l = Math.hypot(nx, ny, nz) || 1
    nx /= l; ny /= l; nz /= l
    let gx = grain ? grain[v * 3] : 0, gy = grain ? grain[v * 3 + 1] : 0, gz = grain ? grain[v * 3 + 2] : 1
    const d = gx * nx + gy * ny + gz * nz
    gx -= d * nx; gy -= d * ny; gz -= d * nz; l = Math.hypot(gx, gy, gz)
    if (l < 1e-4) { gx = 1 - nx * nx; gy = -nx * ny; gz = -nx * nz; l = Math.hypot(gx, gy, gz) || 1 }
    const {position: P, normal: N, grain: G, tone: T} = mesh, o = i * 3
    P[o] = position[v * 3]; P[o + 1] = position[v * 3 + 1]; P[o + 2] = position[v * 3 + 2]; N[o] = nx; N[o + 1] = ny; N[o + 2] = nz; G[o] = gx / l; G[o + 1] = gy / l; G[o + 2] = gz / l
    if (tone) for (let q = 0; q < 4; q++) T[i * 4 + q] = tone[v * 4 + q]; else T.set([1, .5, 0, 1], i * 4)
    mesh.horn[i] = part ? part[v * 4] : 0; mesh.wet[i] = part ? part[v * 4 + 1] : 0
  }
  const from = index || Uint32Array.from({length: vertices}, (_, i) => i), tris = new Int32Array(from.length)
  let used = 0
  for (let t = 0; t + 2 < from.length; t += 3) { const a = w.to[from[t]], b = w.to[from[t + 1]], c = w.to[from[t + 2]]; if (a !== b && b !== c && c !== a) { tris[used++] = a; tris[used++] = b; tris[used++] = c } }
  mesh.tris = tris.subarray(0, used); mesh.ties = link(mesh)
  const {s, start, near} = measure(mesh, rounds), tip = horns(mesh, s, start, near)
  // The face: what lies within a head's length of the nose, the foremost point between the two halves of the body.
  const face = mesh.face = new Float32Array(count)
  if (skin.face) {
    let nose = -1; for (let i = 0; i < count; i++) if (mesh.horn[i] < .5 && Math.abs(mesh.position[i * 3]) < skin.face * .12 && (nose < 0 || mesh.position[i * 3 + 2] > mesh.position[nose * 3 + 2])) nose = i
    if (nose >= 0) for (let i = 0; i < count; i++) {
      const x = mesh.position[i * 3] - mesh.position[nose * 3], y = mesh.position[i * 3 + 1] - mesh.position[nose * 3 + 1], z = mesh.position[i * 3 + 2] - mesh.position[nose * 3 + 2]
      if (mesh.horn[i] < .5 && x * x + y * y + z * z < (skin.face * 1.16) ** 2) face[i] = 1 - smooth(.35, 1.15, Math.hypot(x, y, z) / skin.face) // further away it is nothing
    }
  }

  const limb = skin.leg ? limbs(mesh, skin.leg, start, near) : null

  const laid = scales ? placeScales(mesh, skin, most) : null, loose = laid ? null : loosen(mesh)
  const data = new Float32Array(vertices * 4)
  for (let v = 0; v < vertices; v++) { const i = w.to[v]; data[v * 4] = s[i]; data[v * 4 + 1] = mesh.horn[i] < .5 && limb ? limb[i] : tip[i]; data[v * 4 + 2] = laid ? laid.size[i] : loose[i]; data[v * 4 + 3] = face[i] }
  return {vertices, data, scales: laid}
}

function placeScales(mesh, skin, most) {
  const {count, position: P, normal: N, grain: G, tone, horn, wet, face: near1, tris} = mesh, random = seeded((skin.seed | 0) + 77), faces = tris.length / 3
  const style = styleOf(skin)
  // Sizes first, and never more scales than the tables hold: a giant gets larger scales instead.
  const wave = Array.from({length: 5}, () => { const l = skin.grain * (7 + 16 * random()), z = random() * 2 - 1, a = random() * 6.283, r = Math.sqrt(1 - z * z); return [r * Math.cos(a) / l, r * Math.sin(a) / l, z / l, random() * 6.283] })
  const uneven = (x, y, z) => { let v = 0; for (const [a, b, c, d] of wave) v += Math.sin(a * x * 6.283 + b * y * 6.283 + c * z * 6.283 + d); return Math.exp(.085 * v) }
  // The rows wander a little too.
  for (let i = 0; i < count; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let v = 0; for (const [a, b, c, d] of wave) v += Math.cos((a * z + b * x + c * y) * 4.1 + d)
    v *= .09; const g0 = G[i * 3], g1 = G[i * 3 + 1], g2 = G[i * 3 + 2], n0 = N[i * 3], n1 = N[i * 3 + 1], n2 = N[i * 3 + 2], c = Math.cos(v), d = Math.sin(v)
    G[i * 3] = g0 * c + (n1 * g2 - n2 * g1) * d; G[i * 3 + 1] = g1 * c + (n2 * g0 - n0 * g2) * d; G[i * 3 + 2] = g2 * c + (n0 * g1 - n1 * g0) * d
  }
  const size = new Float32Array(count)
  for (let i = 0; i < count; i++) size[i] = skin.grain * scaleKind(tone[i * 4 + 1], tone[i * 4 + 3], tone[i * 4 + 2], wet[i], near1[i], style).size * uneven(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])
  let need = 0
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const area = .5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), m = (size[tris[t]] + size[tris[t + 1]] + size[tris[t + 2]]) / 3
    need += area / (m * m * .866)
  }
  const grow = Math.max(1, Math.sqrt(need / (most * .82)))
  if (grow > 1) for (let i = 0; i < count; i++) size[i] *= grow

  // Which triangle lies across each edge.
  const across = new Int32Array(faces * 3).fill(-1), slots = 1 << Math.ceil(Math.log2(faces * 3 + 16)), table = new Int32Array(slots).fill(-1)
  for (let f = 0; f < faces; f++) for (let k = 0; k < 3; k++) {
    const a = tris[f * 3 + k], b = tris[f * 3 + (k + 1) % 3], lo = Math.min(a, b), hi = Math.max(a, b)
    let h = mix32(Math.imul(lo, 73856093) ^ Math.imul(hi, 19349663)) & slots - 1
    for (;; h = h + 1 & slots - 1) {
      const e = table[h]
      if (e === -1) { table[h] = f * 3 + k; break }
      if (e >= 0) {
        const g = e / 3 | 0, c = tris[e], d = tris[g * 3 + (e % 3 + 1) % 3]
        if (Math.min(c, d) === lo && Math.max(c, d) === hi) { across[f * 3 + k] = g; across[e] = f; table[h] = -2; break }
      }
    }
  }

  // Walk over the surface: `walk` starts in triangle `face` and goes `dx, dy, dz`, turning with the surface.
  // For every triangle its normal, for every edge the direction out of the triangle.
  const flat = new Float64Array(faces * 3), outward = new Float64Array(faces * 9)
  for (let f = 0; f < faces; f++) {
    const a = tris[f * 3] * 3, b = tris[f * 3 + 1] * 3, c = tris[f * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
    flat[f * 3] = nx; flat[f * 3 + 1] = ny; flat[f * 3 + 2] = nz
    for (let k = 0; k < 3; k++) { const i = tris[f * 3 + k] * 3, j = tris[f * 3 + (k + 1) % 3] * 3, ex = P[j] - P[i], ey = P[j + 1] - P[i + 1], ez = P[j + 2] - P[i + 2], o = (f * 3 + k) * 3; outward[o] = ey * nz - ez * ny; outward[o + 1] = ez * nx - ex * nz; outward[o + 2] = ex * ny - ey * nx }
  }
  const walk = {face: 0, x: 0, y: 0, z: 0}
  function stride(face, x, y, z, dx, dy, dz) {
    let left = Math.sqrt(dx * dx + dy * dy + dz * dz)
    for (let hop = 0; hop < 24 && left > 0; hop++) {
      const t = face * 3, nx = flat[t], ny = flat[t + 1], nz = flat[t + 2], d = dx * nx + dy * ny + dz * nz
      dx -= d * nx; dy -= d * ny; dz -= d * nz
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (l < 1e-9) return false
      dx /= l; dy /= l; dz /= l
      let best = left, out = -1
      for (let k = 0; k < 3; k++) {
        const o = (t + k) * 3, ox = outward[o], oy = outward[o + 1], oz = outward[o + 2], speed = dx * ox + dy * oy + dz * oz
        if (speed <= 1e-12) continue
        const i = tris[t + k] * 3, when = Math.max(0, (P[i] - x) * ox + (P[i + 1] - y) * oy + (P[i + 2] - z) * oz) / speed
        if (when < best) { best = when; out = k }
      }
      x += dx * best; y += dy * best; z += dz * best; left -= best
      if (out < 0) break
      face = across[t + out]
      if (face < 0) return false
    }
    walk.face = face; walk.x = x; walk.y = y; walk.z = z
    return true
  }

  // Everything a scale takes from the triangle it lies on.
  const here = {n: [0, 0, 0], g: [0, 0, 0], size: 0, odd: 1, face: 0, back: 0, leg: 0, crease: 0, horn: 0, wet: 0}
  function look(face, x, y, z) {
    const i = tris[face * 3], j = tris[face * 3 + 1], k = tris[face * 3 + 2], a = i * 3, b = j * 3, c = k * 3
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], px = x - P[a], py = y - P[a + 1], pz = z - P[a + 2]
    const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, pu = px * ux + py * uy + pz * uz, pv = px * vx + py * vy + pz * vz, det = uu * vv - uv * uv || 1e-20
    let q = clamp((vv * pu - uv * pv) / det, 0, 1), r = clamp((uu * pv - uv * pu) / det, 0, 1)
    if (q + r > 1) { const l = q + r; q /= l; r /= l }
    const o = 1 - q - r
    let l = 0, d = 0
    for (let m = 0; m < 3; m++) { here.n[m] = o * N[a + m] + q * N[b + m] + r * N[c + m]; l += here.n[m] ** 2 }
    l = Math.sqrt(l) || 1
    for (let m = 0; m < 3; m++) { here.n[m] /= l; here.g[m] = o * G[a + m] + q * G[b + m] + r * G[c + m]; d += here.g[m] * here.n[m] }
    l = 0
    for (let m = 0; m < 3; m++) { here.g[m] -= d * here.n[m]; l += here.g[m] ** 2 }
    l = Math.sqrt(l)
    if (l < 1e-4) { here.g[0] = G[a]; here.g[1] = G[a + 1]; here.g[2] = G[a + 2] } else for (let m = 0; m < 3; m++) here.g[m] /= l
    here.size = o * size[i] + q * size[j] + r * size[k]
    here.back = o * tone[i * 4 + 1] + q * tone[j * 4 + 1] + r * tone[k * 4 + 1]
    here.crease = o * tone[i * 4 + 2] + q * tone[j * 4 + 2] + r * tone[k * 4 + 2]
    here.leg = o * tone[i * 4 + 3] + q * tone[j * 4 + 3] + r * tone[k * 4 + 3]
    here.horn = o * horn[i] + q * horn[j] + r * horn[k]
    here.wet = o * wet[i] + q * wet[j] + r * wet[k]; here.face = o * near1[i] + q * near1[j] + r * near1[k]
  }

  // The scales so far.
  let many = 0
  const C = new Float32Array(most * 3), CN = new Float32Array(most * 3), CG = new Float32Array(most * 3), CS = new Float32Array(most), face = new Int32Array(most), about = new Float32Array(most * 5), odd = new Float32Array(most)
  let largest = 0, smallest = Infinity
  for (let i = 0; i < count; i++) { largest = Math.max(largest, size[i]); smallest = Math.min(smallest, size[i]) }
  const pace = largest * 1.05, bins = 1 << Math.ceil(Math.log2(most * 1.5)), head = new Int32Array(bins).fill(-1), next = new Int32Array(most)
  // Each bin remembers its largest scale and the cube of space it holds, so that a bin too far away is not looked through.
  // Several cubes can share a bin: such a one (`mixed`) is always looked through.
  const widest = new Float32Array(bins), cube = new Int32Array(bins * 3), mixed = new Uint8Array(bins)
  const beyond = (h, i, j, k, x, y, z, s, reach) => {
    if (mixed[h] || cube[h * 3] !== i || cube[h * 3 + 1] !== j || cube[h * 3 + 2] !== k) return false
    const dx = Math.max(i * pace - x, x - (i + 1) * pace, 0), dy = Math.max(j * pace - y, y - (j + 1) * pace, 0), dz = Math.max(k * pace - z, z - (k + 1) * pace, 0), far = (s + widest[h]) * reach
    return dx * dx + dy * dy + dz * dz > far * far
  }
  const bin = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0 & bins - 1
  function free(x, y, z, s, room, but) {
    const cx = Math.floor(x / pace), cy = Math.floor(y / pace), cz = Math.floor(z / pace), n0 = here.n[0], n1 = here.n[1], n2 = here.n[2], reach = room * .5001
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (let k = cz - 1; k <= cz + 1; k++) {
      const h = bin(i, j, k); let e = head[h]; if (e < 0 || beyond(h, i, j, k, x, y, z, s, reach)) continue
      for (; e >= 0; e = next[e]) {
        if (e === but) continue
        const dx = C[e * 3] - x, dy = C[e * 3 + 1] - y, dz = C[e * 3 + 2] - z, m = (s + CS[e]) * .5 * room
        if (dx * dx + dy * dy + dz * dz < m * m && CN[e * 3] * n0 + CN[e * 3 + 1] * n1 + CN[e * 3 + 2] * n2 > -.2) return false
      }
    }
    return true
  }
  // A quick look before the walk: is there a scale right where this one would go?
  function taken(x, y, z, near) {
    const cx = Math.floor(x / pace), cy = Math.floor(y / pace), cz = Math.floor(z / pace), n = near * near
    for (let e = head[bin(cx, cy, cz)]; e >= 0; e = next[e]) { const dx = C[e * 3] - x, dy = C[e * 3 + 1] - y, dz = C[e * 3 + 2] - z; if (dx * dx + dy * dy + dz * dz < n) return true }
    return false
  }
  let shrink = 1
  const put = (e, f, x, y, z) => {
    const o = e * 3, {n, g} = here
    C[o] = x; C[o + 1] = y; C[o + 2] = z; CN[o] = n[0]; CN[o + 1] = n[1]; CN[o + 2] = n[2]; CG[o] = g[0]; CG[o + 1] = g[1]; CG[o + 2] = g[2]; CS[e] = here.size; face[e] = f
    about[e * 5] = here.back; about[e * 5 + 1] = here.leg; about[e * 5 + 2] = here.crease; about[e * 5 + 3] = here.wet; about[e * 5 + 4] = here.face; odd[e] = here.odd
  }
  const link = e => {
    const i = Math.floor(C[e * 3] / pace), j = Math.floor(C[e * 3 + 1] / pace), k = Math.floor(C[e * 3 + 2] / pace), h = bin(i, j, k)
    if (head[h] < 0) { cube[h * 3] = i; cube[h * 3 + 1] = j; cube[h * 3 + 2] = k; mixed[h] = 0; widest[h] = CS[e] } else { if (cube[h * 3] !== i || cube[h * 3 + 1] !== j || cube[h * 3 + 2] !== k) mixed[h] = 1; if (CS[e] > widest[h]) widest[h] = CS[e] }
    next[e] = head[h]; head[h] = e
  }
  function add(f, x, y, z, room) {
    if (many >= most) return false
    look(f, x, y, z); here.odd = shrink * (.86 + .28 * random()); here.size *= here.odd
    if (here.horn > .55 || here.wet > .85 || !free(x, y, z, here.size, room, -1)) return false
    put(many, f, x, y, z); link(many); many++
    return true
  }
  // Six neighbours of a scale: beside it, and in the rows before and behind it, half a scale over.
  const LONG = .866, WAYS = [[0, 1], [0, -1], [LONG, .5], [LONG, -.5], [-LONG, .5], [-LONG, -.5]]
  function spread(from, room) {
    for (let e = from; e < many; e++) {
      const n0 = CN[e * 3], n1 = CN[e * 3 + 1], n2 = CN[e * 3 + 2], g0 = CG[e * 3], g1 = CG[e * 3 + 1], g2 = CG[e * 3 + 2], b0 = n1 * g2 - n2 * g1, b1 = n2 * g0 - n0 * g2, b2 = n0 * g1 - n1 * g0, s = CS[e]
      for (let k = 0; k < 6; k++) {
        const a = WAYS[k][0] * s, b = WAYS[k][1] * s, dx = g0 * a + b0 * b, dy = g1 * a + b1 * b, dz = g2 * a + b2 * b, x = C[e * 3], y = C[e * 3 + 1], z = C[e * 3 + 2]
        if (!taken(x + dx, y + dy, z + dz, s * room * room * .8) && stride(face[e], x, y, z, dx, dy, dz)) add(walk.face, walk.x, walk.y, walk.z, room)
      }
    }
  }
  // Start on the back in the middle, then wherever the first growth did not reach.
  const order = [], middle = [0, 0, 0]
  for (let i = 0; i < count; i++) for (let m = 0; m < 3; m++) middle[m] += P[i * 3 + m] / count
  let first = 0, score = -Infinity
  for (let f = 0; f < faces; f++) { const i = tris[f * 3], v = tone[i * 4 + 1] - Math.abs(P[i * 3 + 2] - middle[2]) * .5 - Math.abs(P[i * 3] - middle[0]); if (v > score) { score = v; first = f } }
  order.push(first)
  const centre = f => { const a = tris[f * 3] * 3, b = tris[f * 3 + 1] * 3, c = tris[f * 3 + 2] * 3; return [(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3] }
  function fill(room, all) {
    for (let k = 0; k < (all ? faces : 1); k++) { const f = all ? k : first, had = many; if (add(f, ...centre(f), room)) spread(had, room) }
  }
  fill(.74, false); fill(.8, true)

  // Settle: each scale moves towards where its neighbours' rows want it.
  const relink = () => { head.fill(-1); for (let e = 0; e < many; e++) link(e) }
  const push = new Float32Array(most * 3)
  // What is asked for every pair of neighbours lies side by side, bin after bin, in the order of the lists.
  const begin = new Int32Array(bins + 1), row = new Float32Array(most * 4), who = new Int32Array(most)
  const pack = () => { let at = 0; for (let h = 0; h < bins; h++) { begin[h] = at; for (let e = head[h]; e >= 0; e = next[e], at++) { who[at] = e; row[at * 4] = C[e * 3]; row[at * 4 + 1] = C[e * 3 + 1]; row[at * 4 + 2] = C[e * 3 + 2]; row[at * 4 + 3] = CS[e] } } begin[bins] = at }
  for (let round = 0; round < 4; round++) {
    pack()
    for (let e = 0; e < many; e++) {
      const x = C[e * 3], y = C[e * 3 + 1], z = C[e * 3 + 2], n0 = CN[e * 3], n1 = CN[e * 3 + 1], n2 = CN[e * 3 + 2], g0 = CG[e * 3], g1 = CG[e * 3 + 1], g2 = CG[e * 3 + 2], b0 = n1 * g2 - n2 * g1, b1 = n2 * g0 - n0 * g2, b2 = n0 * g1 - n1 * g0
      const cx = Math.floor(x / pace), cy = Math.floor(y / pace), cz = Math.floor(z / pace)
      let pa = 0, pb = 0, sum = 0
      const own = CS[e]
      for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (let k = cz - 1; k <= cz + 1; k++) { const h = bin(i, j, k), end = begin[h + 1]; let u = begin[h]; if (u === end || beyond(h, i, j, k, x, y, z, own, .7075)) continue; for (; u < end; u++) {
        const dx = row[u * 4] - x, dy = row[u * 4 + 1] - y, dz = row[u * 4 + 2] - z, s = (own + row[u * 4 + 3]) * .5, far = (dx * dx + dy * dy + dz * dz) / (s * s)
        if (far > 2) continue; const o = who[u]; if (o === e || CN[o * 3] * n0 + CN[o * 3 + 1] * n1 + CN[o * 3 + 2] * n2 < 0) continue
        const a = (dx * g0 + dy * g1 + dz * g2) / s, b = (dx * b0 + dy * b1 + dz * b2) / s
        let near = Infinity, wa = 0, wb = 0
        for (let m = 0; m < 6; m++) { const u = WAYS[m][0], v = WAYS[m][1], d = (a - u) * (a - u) + (b - v) * (b - v); if (d < near) { near = d; wa = u; wb = v } }
        const w = Math.max(0, 1.6 - far) * (near < .2 ? 1 : .35)
        pa += (a - wa) * s * w; pb += (b - wb) * s * w; sum += w
      } }
      if (sum > 0) { pa *= .62 / sum; pb *= .62 / sum }
      push[e * 3] = g0 * pa + b0 * pb; push[e * 3 + 1] = g1 * pa + b1 * pb; push[e * 3 + 2] = g2 * pa + b2 * pb
    }
    for (let e = 0; e < many; e++) if (stride(face[e], C[e * 3], C[e * 3 + 1], C[e * 3 + 2], push[e * 3], push[e * 3 + 1], push[e * 3 + 2])) { look(walk.face, walk.x, walk.y, walk.z); here.odd = odd[e]; here.size *= here.odd; if (here.horn < .6) put(e, walk.face, walk.x, walk.y, walk.z) }
    relink()
  }
  // Two that ended up in one place become one; a hole that opened gets a new one.
  let kept = 0
  head.fill(-1)
  for (let e = 0; e < many; e++) {
    here.n[0] = CN[e * 3]; here.n[1] = CN[e * 3 + 1]; here.n[2] = CN[e * 3 + 2]
    if (!free(C[e * 3], C[e * 3 + 1], C[e * 3 + 2], CS[e], .6, -1)) continue
    if (kept !== e) { C.copyWithin(kept * 3, e * 3, e * 3 + 3); CN.copyWithin(kept * 3, e * 3, e * 3 + 3); CG.copyWithin(kept * 3, e * 3, e * 3 + 3); CS[kept] = CS[e]; face[kept] = face[e]; about.copyWithin(kept * 5, e * 5, e * 5 + 5); odd[kept] = odd[e] }
    link(kept); kept++
  }
  many = kept
  fill(.78, true); spread(0, .78)
  // Small ones settle in the gaps where rows meet and where large scales border on small ones.
  shrink = .6; const whole = many; spread(0, .8); shrink = 1

  // Where rows drifted apart, scales grow until they touch again.
  const six = new Float64Array(6), grown = new Float32Array(many); pack()
  for (let e = 0; e < many; e++) {
    six.fill(1.45); const x = C[e * 3], y = C[e * 3 + 1], z = C[e * 3 + 2], s = CS[e], cx = Math.floor(x / pace), cy = Math.floor(y / pace), cz = Math.floor(z / pace)
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (let k = cz - 1; k <= cz + 1; k++) { const h = bin(i, j, k), end = begin[h + 1]; let u = begin[h]; if (u === end || beyond(h, i, j, k, x, y, z, s, .7255)) continue; for (; u < end; u++) {
      const dx = row[u * 4] - x, dy = row[u * 4 + 1] - y, dz = row[u * 4 + 2] - z, d = 2 * Math.sqrt(dx * dx + dy * dy + dz * dz) / (s + row[u * 4 + 3]); if (d >= six[5] || who[u] === e) continue
      let q = 5; while (q > 0 && six[q - 1] > d) { six[q] = six[q - 1]; q-- } six[q] = d
    } }
    grown[e] = s * clamp(.1 * (six[0] + six[1] + six[2] + six[3]) + .15 * six[4] + .45 * six[5], 1, 1.3)
  }
  CS.set(grown)

  return {size, many, small: many - whole, grow, style, ...tables({C, CN, CG, CS, about, many, random, style})}
}

export function styleOf(skin) {
  if (skin.surface === 'feathers') return {name: 'feathers', lap: .97, keel: .36, square: 0, ridge: .42, belly: -.25}
  if (skin.surface === 'shell') return {name: 'shell', lap: .27, keel: .42, square: .74, ridge: .86, belly: -.26}
  const random = seeded((skin.seed | 0) * 31 + 5), pick = random()
  // Small beads as on a monitor lizard, pointed keeled shingles, or broad plates as on a crocodile.
  return pick < .34 ? {name: 'beads', lap: .12 + .2 * random(), keel: .1 * random(), square: .15, ridge: .45, belly: -.22}
    : pick < .7 ? {name: 'shingles', lap: .75 + .25 * random(), keel: .35 + .65 * random(), square: 0, ridge: .5, belly: -.15}
      : {name: 'plates', lap: .3 + .2 * random(), keel: .5 + .5 * random(), square: .55, ridge: 1.1, belly: .25}
}

// How far a scale reaches from its middle, in its own size: to the front, to the back edge, to the side.
export const shapeOf = lap => ({front: .56 + .42 * lap, back: .52 + .36 * lap, side: .53 + .06 * lap})

function tables({C, CN, CG, CS, about, many, random, style}) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  let big = 0
  for (let e = 0; e < many; e++) { for (let m = 0; m < 3; m++) { low[m] = Math.min(low[m], C[e * 3 + m]); high[m] = Math.max(high[m], C[e * 3 + m]) } big = Math.max(big, CS[e]) }
  for (let m = 0; m < 3; m++) { low[m] -= big * 2; high[m] += big * 2 }
  const sorted = Float32Array.from(CS.subarray(0, many)).sort(), cell = (sorted[many * .3 | 0] || big || .01) * (.96 - .36 * style.lap)
  const nx = Math.ceil((high[0] - low[0]) / cell) + 1, ny = Math.ceil((high[1] - low[1]) / cell) + 1, nz = Math.ceil((high[2] - low[2]) / cell) + 1

  // One texel per scale: place 16 bits each, size, pigment and shape.
  const rows = Math.max(1, Math.ceil(many / SPOTS)), spots = new Uint32Array(SPOTS * rows * 4), span = [high[0] - low[0], high[1] - low[1], high[2] - low[2]]
  const q = (x, m) => clamp(Math.round((x - low[m]) / span[m] * 65535), 0, 65535), byte = x => clamp(Math.round(x * 255), 0, 255)
  const lap = new Float32Array(many)
  for (let e = 0; e < many; e++) {
    const k = scaleKind(about[e * 5], about[e * 5 + 1], about[e * 5 + 2], about[e * 5 + 3], about[e * 5 + 4], style)
    lap[e] = k.lap
    spots[e * 4] = q(C[e * 3], 0) << 16 | q(C[e * 3 + 1], 1)
    spots[e * 4 + 1] = q(C[e * 3 + 2], 2) << 16 | clamp(Math.round(CS[e] / big * 65535), 0, 65535)
    spots[e * 4 + 2] = byte(random()) << 24 | byte(k.lap) << 16 | byte(k.keel) << 8 | byte(k.square)
    spots[e * 4 + 3] = byte(random()) << 24 | byte(about[e * 5]) << 16 | byte(random()) << 8 | byte(random())
  }

  // Which scales does each small cell of space touch?
  let guess = 0
  for (let e = 0; e < many; e++) guess += 2.2 * (CS[e] / cell + 1) ** 2
  const size = 1 << Math.ceil(Math.log2(Math.min(guess, nx * ny * nz) * 1.6 + 64)), keys = new Int32Array(size).fill(-1), lists = new Int32Array(size)
  let cells = 0, roomy = Math.max(1024, many * 8), ids = new Uint16Array(roomy * 8).fill(65535), far = new Float32Array(roomy * 8).fill(Infinity), key = new Int32Array(roomy)
  let lost = 0
  for (let e = 0; e < many; e++) {
    const s = CS[e], shape = shapeOf(lap[e]), x = C[e * 3], y = C[e * 3 + 1], z = C[e * 3 + 2], n0 = CN[e * 3], n1 = CN[e * 3 + 1], n2 = CN[e * 3 + 2], g0 = CG[e * 3], g1 = CG[e * 3 + 1], g2 = CG[e * 3 + 2], b0 = n1 * g2 - n2 * g1, b1 = n2 * g0 - n0 * g2, b2 = n0 * g1 - n1 * g0
    const r = Math.max(shape.front, shape.back) * s * REACH, half = cell * .5, corner = cell * .78, deep = corner + s * .22
    const x0 = Math.max(0, Math.floor((x - r - low[0]) / cell)), x1 = Math.min(nx - 1, Math.floor((x + r - low[0]) / cell)), y0 = Math.max(0, Math.floor((y - r - low[1]) / cell)), y1 = Math.min(ny - 1, Math.floor((y + r - low[1]) / cell)), z0 = Math.max(0, Math.floor((z - r - low[2]) / cell)), z1 = Math.min(nz - 1, Math.floor((z + r - low[2]) / cell))
    for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = low[0] + i * cell + half - x, dy = low[1] + j * cell + half - y, dz = low[2] + k * cell + half - z, up = dx * n0 + dy * n1 + dz * n2
      if (up > deep || up < -deep) continue
      const a = dx * g0 + dy * g1 + dz * g2, b = dx * b0 + dy * b1 + dz * b2, la = (a > 0 ? shape.back : shape.front) * s * REACH + corner, lb = shape.side * s * REACH + corner
      const m = (a / la) ** 2 + (b / lb) ** 2
      if (m > 1) continue
      const id = i + nx * (j + ny * k)
      let h = mix32(id) & size - 1
      while (keys[h] !== -1 && keys[h] !== id) h = h + 1 & size - 1
      if (keys[h] === -1) {
        if (cells === roomy) { roomy *= 2; const i2 = new Uint16Array(roomy * 8).fill(65535), f2 = new Float32Array(roomy * 8).fill(Infinity), k2 = new Int32Array(roomy); i2.set(ids); f2.set(far); k2.set(key); ids = i2; far = f2; key = k2 }
        if (cells > size * .9) throw new Error('Too many cells for the scales')
        keys[h] = id; lists[h] = cells; key[cells++] = id
      }
      const at = lists[h] * 8, d = m + Math.abs(up) / deep * .15
      let slot = 7
      if (far[at + 7] !== Infinity) lost++
      if (d >= far[at + 7]) continue
      while (slot > 0 && far[at + slot - 1] > d) { far[at + slot] = far[at + slot - 1]; ids[at + slot] = ids[at + slot - 1]; slot-- }
      far[at + slot] = d; ids[at + slot] = e
    }
  }
  return {low, high, cell, big, dims: [nx, ny, nz], spots, rows, cells, lost, ...hash(key, ids, cells)}
}

// Hash and displace: every cell gets a slot of its own, found with two reads.
function hash(key, ids, cells) {
  let slots = Math.max(CELLS, Math.ceil(cells / .8)), shifts = Math.max(1, Math.ceil(cells / 3.2))
  for (let attempt = 0; attempt < 6; attempt++, slots = Math.ceil(slots * 1.15)) {
    slots = Math.ceil(slots / CELLS) * CELLS
    const heads = new Int32Array(shifts).fill(-1), next = new Int32Array(cells), sizes = new Int32Array(shifts), all = slots >>> 0
    let most = 0
    for (let i = 0; i < cells; i++) { const b = mix32(key[i]) % shifts; next[i] = heads[b]; heads[b] = i; most = Math.max(most, ++sizes[b]) }
    const bySize = Array.from({length: most + 1}, () => [])
    for (let b = 0; b < shifts; b++) if (sizes[b]) bySize[sizes[b]].push(b)
    const taken = new Uint8Array(slots), shift = new Uint32Array(Math.ceil(shifts / CELLS) * CELLS), out = new Uint32Array(slots * 4).fill(0xffffffff), spot = new Int32Array(most)
    let ok = true
    for (let n = most; n > 0 && ok; n--) for (const b of bySize[n]) {
      let d = 0
      for (; d < 65536; d++) {
        let k = 0, fits = true
        for (let i = heads[b]; i >= 0; i = next[i]) {
          const p = (mix32(key[i] + Math.imul(d + 1, 0x9e3779b9) | 0) >>> 0) % all
          if (taken[p]) { fits = false; break }
          let twice = false
          for (let j = 0; j < k; j++) if (spot[j] === p) twice = true
          if (twice) { fits = false; break }
          spot[k++] = p
        }
        if (fits) break
      }
      if (d === 65536) { ok = false; break }
      shift[b] = d
      let k = 0
      for (let i = heads[b]; i >= 0; i = next[i]) { const p = spot[k++]; taken[p] = 1; for (let m = 0; m < 4; m++) out[p * 4 + m] = ids[i * 8 + m * 2] | ids[i * 8 + m * 2 + 1] << 16 }
    }
    if (ok) return {slots, shifts, shift, lists: out}
  }
  throw new Error('The scales found no table')
}

// The same lookup as in the shader, for tests.
export function scalesAt(laid, x, y, z) {
  const [nx, ny, nz] = laid.dims, i = Math.floor((x - laid.low[0]) / laid.cell), j = Math.floor((y - laid.low[1]) / laid.cell), k = Math.floor((z - laid.low[2]) / laid.cell)
  if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return []
  const id = i + nx * (j + ny * k), p = mix32(id + Math.imul(laid.shift[mix32(id) % laid.shifts] + 1, 0x9e3779b9) | 0) % laid.slots, out = []
  for (let m = 0; m < 4; m++) for (const e of [laid.lists[p * 4 + m] & 65535, laid.lists[p * 4 + m] >>> 16]) if (e !== 65535) out.push(e)
  return out
}
export function scale(laid, e) {
  const s = laid.spots, un = (v, m) => laid.low[m] + v / 65535 * (laid.high[m] - laid.low[m])
  return {x: un(s[e * 4] >>> 16, 0), y: un(s[e * 4] & 65535, 1), z: un(s[e * 4 + 1] >>> 16, 2), size: (s[e * 4 + 1] & 65535) / 65535 * laid.big, lap: (s[e * 4 + 2] >>> 16 & 255) / 255}
}
