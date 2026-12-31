// The glove that holds the scanner and the sleeve behind it: a thick work glove of a suit, woven back, rubber where it
// grips, a guard over the knuckles, a strap at the wrist. Made of distances (capsules melted into each other), then
// turned into a mesh. tools/pod/bake.mjs calls this and stores the result with its baked light in public/pod/glove.bin.
import {GRIP, WRIST, SLEEVE} from '../../src/tool/shape.js'
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), unit = a => { const l = len(a); return a.map(v => v / l) }, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25 }
// Points are given along the grip (down), to the right and forward (away from the reader).
const down = unit(sub(GRIP.low, GRIP.top)), ahead = [0, down[2] * -1, down[1]], P = (a, b, c) => [b, GRIP.top[1] + down[1] * a + ahead[1] * c, GRIP.top[2] + down[2] * a + ahead[2] * c]
const local = p => { const q = sub(p, GRIP.top); return [dot(q, down), q[0], dot(q, ahead)] }
// Value noise for folds.
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const noise = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), m = (p, q, t) => p + (q - p) * t; return m(m(m(hash(X, Y, Z), hash(X + 1, Y, Z), a), m(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), a), b), m(m(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), a), m(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), a), b), c) }

const fingers = [0, 1, 2, 3].map(i => {
  const a = .030 + .0262 * i, r = [.0138, .0140, .0136, .0126][i], k = P(a - .001, .0425 - .001 * i, -.014 - .002 * i)
  return i === 0 ? {r, points: [k, P(a - .001, .0375, .031), P(a, .0055, .0505), P(a + .001, -.0195, .0430)]} : {r, points: [k, P(a, .0355 - .0005 * i, .0275), P(a + .001, .0005, .0385), P(a + .001, -.0275, .0215)]}
})
const thumb = {r: .0150, points: [P(.060, .034, -.066), P(.030, .009, -.0435), P(.0235, -.0265, -.0245), P(.0215, -.0315, .0075)], radii: [.0205, .0172, .0156, .0138]}
const wrist = add(WRIST.at, unit(WRIST.along), -.030), heel = [P(.036, .030, -.036), P(.098, .036, -.052)]
const cuff = [add(WRIST.at, unit(WRIST.along), -.062), add(WRIST.at, unit(WRIST.along), .004)]
function chain(p, points, radii, more) { // distance to a chain of capsules, where along it, and the nearest part
  let best = 1e9, along = 0, whole = 0, part = 0
  for (let i = 0; i + 1 < points.length; i++) { const a = points[i], d = sub(points[i + 1], a), l = len(d), t = clamp(dot(sub(p, a), d) / (l * l)), q = add(a, d, t), r = radii[i] + (radii[i + 1] - radii[i]) * t, e = len(sub(p, q)) - r; if (e < best) { along = whole + t * l; part = i; more && (more.q = q, more.d = d.map(v => v / l)) } best = i ? melt(best, e, .005) : e; whole += l }
  if (more) { more.along = along; more.whole = whole; more.part = part } return best
}
// Distance to the glove, and into `o`: how much rubber, strap, how dark the crease.
export function glove(p, o) {
  const q = local(p), m = {}; let rubber = 0, crease = 0, d = 1e9
  // Four fingers with cloth bellows over the joints.
  for (const [i, f] of fingers.entries()) {
    let e = chain(p, f.points, [f.r * 1.06, f.r, f.r * .96, f.r * .90], m); if (e > .03) { d = Math.min(d, e); continue }
    let joint = 9, at = 0; for (let k = 0; k + 1 < f.points.length; k++) { if (k) joint = Math.min(joint, Math.abs(m.along - at)); at += len(sub(f.points[k + 1], f.points[k])) }
    const back = dot(unit(sub(p, m.q)), unit(sub(m.q, P(q[0], 0, -.004)))), fold = smooth(.017, .006, joint) * smooth(-.4, .4, back), w = .5 + .5 * Math.cos(m.along / .0056 * 6.2832); e += fold * (.0014 * (1 - w) - .0004); crease = Math.max(crease, fold * (1 - w) * smooth(.004, 0, Math.abs(e)))
    // A stitched seam runs along both sides, the tip has a rubber cap with a lip.
    const tip = smooth(m.whole - .0225, m.whole - .0205, m.along); if (tip) { e -= .0011 * tip; if (Math.abs(e) < .004) rubber = Math.max(rubber, tip) }
    e -= .0006 * smooth(.16, .05, Math.abs(back + .12)) * (1 - tip); d = i ? melt(d, e, i === 1 ? .0035 : .0025) : e
  }
  // Hand: bones to the wrist, the heel against the grip.
  let h = 1e9; for (const [i, f] of fingers.entries()) h = melt(h, chain(p, [f.points[0], add(wrist, P(.0095 * (i - 1.5), 0, 0), 1).map((v, k) => v - P(0, 0, 0)[k])], [.0152, .0215]), .014)
  h = melt(h, chain(p, heel, [.0170, .0190]), .016); h = melt(h, chain(p, cuff, [.0270, .0445]), .020); d = melt(d, h, .008)
  const t = {}; let e = chain(p, thumb.points, thumb.radii, t); { let at = 0, joint = 9; for (let k = 0; k < 2; k++) { at += len(sub(thumb.points[k + 1], thumb.points[k])); joint = Math.min(joint, Math.abs(t.along - at)) } const back = dot(unit(sub(p, t.q)), unit(sub(t.q, P(.05, 0, 0)))), fold = smooth(.018, .006, joint) * smooth(-.5, .3, back), w = .5 + .5 * Math.cos(t.along / .0060 * 6.2832); e += fold * (.0015 * (1 - w) - .0004); if (Math.abs(e) < .004) crease = Math.max(crease, fold * (1 - w)); const tip = smooth(t.whole - .0275, t.whole - .0253, t.along); e -= .0012 * tip; if (Math.abs(e) < .004) rubber = Math.max(rubber, tip); e -= .0006 * smooth(.16, .05, Math.abs(back + .05)) * (1 - tip) }
  d = melt(d, e, .010)
  // Cloth folds: broad ones where the thumb pulls, small ones everywhere.
  if (Math.abs(d) < .02) { const s = 62, n = noise(p[0] * s + 9, p[1] * s * .55, p[2] * s), n2 = noise(p[0] * 150, p[1] * 90, p[2] * 150 + 4), calm = 1 - .8 * rubber, near = smooth(-.01, -.06, q[2]); d += calm * (.0032 * (n - .5) * (.35 + .65 * near) + .0009 * (n2 - .5)) }
  // Guard over the knuckles: a thick rubber plate that follows the hand.
  { const c = P(.066, .046, -.026), u = sub(p, c), a = dot(u, down), b = u[0], f = dot(u, ahead), edge = Math.hypot(Math.max(Math.abs(a) - .034, 0), Math.max(Math.abs(f) - .010, 0)) - .009; if (b > -.02 && edge < .004) { const over = smooth(.0018, -.0014, edge), ribs = .0007 * smooth(-.2, .5, Math.cos(a / .0262 * 6.2832)); d -= over * (.0024 + ribs); if (Math.abs(d) < .005) rubber = Math.max(rubber, over) } }
  // Palm and the inside of the fingers are rubber too.
  { const inner = Math.max(Math.abs(q[1]) - GRIP.half, Math.abs(q[2]) - GRIP.deep); rubber = Math.max(rubber, smooth(.0085, .0060, inner)) }
  let strap = 0; { const u = sub(p, add(WRIST.at, unit(WRIST.along), -.043)), s = dot(u, unit(WRIST.along)), over = smooth(.0126, .0098, Math.abs(s)); if (over) { d -= .0021 * over; strap = over } }
  // Never into the stock.
  { const r = .010, x = Math.abs(q[1]) - GRIP.half + r, z = Math.abs(q[2]) - GRIP.deep + r, stock = Math.hypot(Math.max(x, 0), Math.max(z, 0)) + Math.min(Math.max(x, z), 0) - r; d = Math.max(d, -stock - .0008) }
  // Under the housing, inside the ring.
  d = Math.max(d, dot(sub(p, WRIST.at), unit(WRIST.along)) - .004); d = Math.max(d, p[1] + .0585)
  if (o) { o.rubber = rubber; o.strap = strap; o.crease = crease }
  return d
}
// A mesh through the zero of a distance: one vertex per cell the surface crosses, then drawn onto it.
function nets(f, lo, hi, step) {
  const n = lo.map((v, k) => Math.ceil((hi[k] - v) / step) + 1), [X, Y, Z] = n, v = new Float32Array(X * Y * Z), id = new Int32Array(X * Y * Z).fill(-1), at = (x, y, z) => (z * Y + y) * X + x, pos = [], idx = []
  const B = 6; for (let z = 0; z < Z; z += B) for (let y = 0; y < Y; y += B) for (let x = 0; x < X; x += B) { const c = f([lo[0] + (x + B / 2) * step, lo[1] + (y + B / 2) * step, lo[2] + (z + B / 2) * step]), far = Math.abs(c) > step * B * 1.25 + .006; for (let k = z; k < Math.min(Z, z + B); k++) for (let j = y; j < Math.min(Y, y + B); j++) for (let i = x; i < Math.min(X, x + B); i++) v[at(i, j, k)] = far ? c : f([lo[0] + i * step, lo[1] + j * step, lo[2] + k * step]) }
  for (let z = 0; z + 1 < Z; z++) for (let y = 0; y + 1 < Y; y++) for (let x = 0; x + 1 < X; x++) {
    const c = []; for (let i = 0; i < 8; i++) c.push(v[at(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2))]); const s = c.filter(q => q < 0).length; if (!s || s === 8) continue
    let px = 0, py = 0, pz = 0, m = 0; for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) { if (c[a] < 0 === c[b] < 0) continue; const t = c[a] / (c[a] - c[b]); px += (a & 1) + ((b & 1) - (a & 1)) * t; py += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++ }
    id[at(x, y, z)] = pos.length / 3; pos.push(lo[0] + (x + px / m) * step, lo[1] + (y + py / m) * step, lo[2] + (z + pz / m) * step)
  }
  for (let z = 1; z + 1 < Z; z++) for (let y = 1; y + 1 < Y; y++) for (let x = 1; x + 1 < X; x++) { const a = v[at(x, y, z)] < 0; for (const [i, j, k, u, w] of [[1, 0, 0, [0, 1, 0], [0, 0, 1]], [0, 1, 0, [0, 0, 1], [1, 0, 0]], [0, 0, 1, [1, 0, 0], [0, 1, 0]]]) { if (a === v[at(x + i, y + j, z + k)] < 0) continue; const g = (p, q) => id[at(x - u[0] * p - w[0] * q, y - u[1] * p - w[1] * q, z - u[2] * p - w[2] * q)], A = g(0, 0), B2 = g(1, 0), C = g(1, 1), D = g(0, 1); if (Math.min(A, B2, C, D) < 0) continue; if (a) idx.push(A, B2, C, A, C, D); else idx.push(A, C, B2, A, D, C) } }
  return {pos, idx}
}
const slope = (f, p, e = .0006) => unit([0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return f(a) - f(b) }))
export function buildGlove(step = .0017) {
  const {pos, idx} = nets(glove, [-.056, -.215, -.072], [.118, -.056, .134], step), N = pos.length / 3, normal = new Float32Array(N * 3), tag = new Uint8Array(N * 4), o = {}
  for (let i = 0; i < N; i++) { let p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; for (let k = 0; k < 2; k++) { const d = glove(p), g = slope(glove, p); p = add(p, g, -clamp(d, -step, step) * .8) } pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; const g = slope(glove, p); normal.set(g, i * 3); glove(p, o); tag[i * 4] = o.rubber * 255; tag[i * 4 + 1] = o.strap * 255; tag[i * 4 + 2] = clamp(o.crease * .5) * 255 }
  // The sleeve: a tube of heavy cloth that hangs in folds, thrown wider above the elbow.
  const a = unit(WRIST.along), u = unit([a[1], -a[0], 0]), w = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], S = SLEEVE.rows, R = SLEEVE.columns, long = .34, from = pos.length / 3, P2 = [...pos], I = [...idx]
  const cloth = (s, t) => { const c = Math.cos(t), n = Math.sin(t), wide = .0455 + .0135 * smooth(0, .05, s) + .012 * smooth(.05, .3, s), f1 = noise(c * 1.6 + 5, n * 1.6 + 5, s * 34), f2 = noise(c * 3.1 + 9, n * 3.1, s * 70 + c * 1.5), ridge = 1 - Math.abs(f1 * 2 - 1), grow = smooth(0, .03, s), r = wide + grow * (.0105 * (Math.pow(ridge, 2) - .35) + .0035 * (f2 - .5)); return add(add(add(WRIST.at, a, .010 + s), u, c * r), w, n * r - .02 * s) }
  const cn = [], ct = []; for (let i = 0; i <= S; i++) for (let j = 0; j <= R; j++) { const s = long * i / S, t = j / R * Math.PI * 2, e = .0012, p = cloth(s, t), x = sub(cloth(s + e, t), cloth(Math.max(0, s - e), t)), y = sub(cloth(s, t + .02), cloth(s, t - .02)), n = unit([y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]]), o2 = sub(p, add(add(WRIST.at, a, .010 + s), w, -.02 * s)); const k = dot(n, o2) < 0 ? -1 : 1; P2.push(...p); cn.push(n[0] * k, n[1] * k, n[2] * k); ct.push(0, 0, 0, 0) }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const k = from + i * (R + 1) + j; I.push(k, k + 1, k + R + 2, k, k + R + 2, k + R + 1) }
  const out = {position: new Float32Array(P2), normal: new Float32Array([...normal, ...cn]), tag: new Uint8Array([...tag, ...ct]), index: new Uint32Array(I)}
  for (let i = 0; i < out.index.length; i += 3) { const [x, y, z] = [0, 1, 2].map(k => out.index[i + k] * 3), A = out.position, n = out.normal, g = (k, j) => A[k + j]; const ux = g(y, 0) - g(x, 0), uy = g(y, 1) - g(x, 1), uz = g(y, 2) - g(x, 2), vx = g(z, 0) - g(x, 0), vy = g(z, 1) - g(x, 1), vz = g(z, 2) - g(x, 2); if ((uy * vz - uz * vy) * n[x] + (uz * vx - ux * vz) * n[x + 1] + (ux * vy - uy * vx) * n[x + 2] < 0) { const s = out.index[i + 1]; out.index[i + 1] = out.index[i + 2]; out.index[i + 2] = s } }
  return out
}
