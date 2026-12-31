// The suit as distances, part by part: thick cloth over a body, hard plates, rings, boots, gloves, pack, helmet, scanner.
// Metres, in the bind pose of src/people/plan.js. bake.mjs turns it into public/people/suit.bin.
//
// A part: {name, mat, lo, hi, step, tris: [near, middle, far], d(x, y, z, o), bones(x, y, z), twin}. `d` may leave in `o`:
// paint: metres to the middle of the stripe in the trim colour, with a sign (`band` is half its width), seam: metres to the next seam, which changes its sign there
// (see `seams`), mat: another material.
import {Matrix4, Quaternion as Q, Vector3 as V} from 'three'
import {AT, BIND, BONE, SOLE} from '../../src/people/plan.js'
import {J, REST} from '../../src/people/body.js'
import {HAND, WRIST_AT} from '../../src/people/hold.js'
import {glove} from '../pod/glove.mjs'

export const M = {cloth: 0, hard: 1, dark: 2, rubber: 3, metal: 4, glass: 5, strap: 6, lamp: 7, screen: 8, olive: 9, glove: 10}
const {abs, min, max, hypot, sqrt, cos, sin, exp, PI, atan2, floor} = Math
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }, lerp = (a, b, t) => a + (b - a) * t
const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25 }, cut = (a, b, k) => -melt(-a, b, k) // a without b
const box = (x, y, z, a, b, c, r) => { const i = abs(x) - a + r, j = abs(y) - b + r, k = abs(z) - c + r; return hypot(max(i, 0), max(j, 0), max(k, 0)) + min(max(i, j, k), 0) - r }
const flat = (x, y, a, b, r) => { const i = abs(x) - a + r, j = abs(y) - b + r; return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - r }
const egg = (x, y, z, a, b, c) => { const k = hypot(x / a, y / b, z / c), m = hypot(x / a / a, y / b / b, z / c / c); return m < 1e-9 ? -min(a, b, c) : k * (k - 1) / m }
const tube = (r, h, R, H, e = .003) => { const i = r - R + e, j = abs(h) - H + e; return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - e }
const ring = (r, h, R, wide, thick, e = .002) => { const i = abs(r - R) - thick + e, j = abs(h) - wide + e; return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - e }
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const noise = (x, y, z) => { const X = floor(x), Y = floor(y), Z = floor(z), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z); return lerp(lerp(lerp(hash(X, Y, Z), hash(X + 1, Y, Z), a), lerp(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), a), b), lerp(lerp(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), a), lerp(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), a), b), c) }
// A strip of leather or rubber on a surface: `d` metres off the surface, `e` past its border, `t` thick, with round edges.
const strip = (d, e, t, r = .0028) => { const i = abs(d) - t + r, j = e + r; return hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - r }
// Several seams as one number that is continuous and zero exactly on each of them.
const seams = (...l) => { let m = 9, s = 1; for (const v of l) { m = min(m, abs(v)); if (v < 0) s = -s } return m * s }
const ridge = v => { const r = 1 - abs(2 * v - 1); return r * r * (3 - 2 * r) }
// A frame on a joint: local [out, along, front] of a point.
const frame = (joint, along, front, by = 0) => { const y = along.clone().normalize(), z = front.clone().addScaledVector(y, -front.dot(y)).normalize(), x = new V().crossVectors(y, z), o = joint.clone().addScaledVector(y, by); return {o, x, y, z, in(p, q, r, out) { p -= o.x; q -= o.y; r -= o.z; out[0] = p * x.x + q * x.y + r * x.z; out[1] = p * y.x + q * y.y + r * y.z; out[2] = p * z.x + q * z.y + r * z.z; return out }} }
const L = [0, 0, 0], K = [0, 0, 0], at = n => AT[J[n]], ahead = new V(0, 0, 1)
const turned = (n, x, y, z) => new V(x, y, z).applyQuaternion(BIND.q[J[n]])
const UP = frame(at('upperarm_l'), at('lowerarm_l').clone().sub(at('upperarm_l')), turned('upperarm_l', 0, 0, 1)), LOW = frame(at('lowerarm_l'), at('hand_l').clone().sub(at('lowerarm_l')), turned('lowerarm_l', 0, 0, 1))
const THIGH = frame(at('thigh_l'), at('calf_l').clone().sub(at('thigh_l')), ahead), SHIN = frame(at('calf_l'), at('foot_l').clone().sub(at('calf_l')), ahead)
const longU = at('upperarm_l').distanceTo(at('lowerarm_l')), longL = at('lowerarm_l').distanceTo(at('hand_l')), longT = at('thigh_l').distanceTo(at('calf_l')), longS = at('calf_l').distanceTo(at('foot_l'))
// In UP and LOW `x` points away from the body when the arm hangs; y runs to the hand. Check of the sign:
if (UP.x.x < 0 || THIGH.x.x < 0) for (const f of [UP, LOW, THIGH, SHIN]) if (f.x.x < 0) f.x.negate()

// Radius along a limb, from [[place, radius], ...]
const along = list => s => { if (s <= list[0][0]) return list[0][1]; for (let i = 1; i < list.length; i++) if (s < list[i][0]) { const t = (s - list[i - 1][0]) / (list[i][0] - list[i - 1][0]); return lerp(list[i - 1][1], list[i][1], t * t * (3 - 2 * t)) } return list.at(-1)[1] }
// Folds of heavy cloth on a tube: rings that wander and break, deeper on the side where the joint closes.
const folds = (c, n, s, seed, tight = 1) => { const w = .022 * (noise(c * 1.3 + seed, n * 1.3, s * 9) - .5), a = ridge(noise(c * 1.15 + seed, n * 1.15 + 3, (s + w + .02 * c) * 21 * tight)), b = ridge(noise(c * 2.3 + seed + 7, n * 2.3, (s - w) * 41 * tight + c)); return (a - .42) * .72 + (b - .42) * .28 }
const slack = (c, n, s, seed) => noise(c * 1.7 + seed, n * 1.7 + 11, s * 11) - .5 // the wide, soft shape of cloth that hangs

// ---- cloth ----
const thighR = along([[-.05, .112], [.04, .110], [.16, .099], [.30, .086], [.40, .080], [.47, .079]]), shinR = along([[-.06, .084], [.03, .082], [.10, .083], [.20, .078], [.30, .070], [.38, .072], [.46, .070]])
const LEG = {A: at('thigh_l'), B: at('calf_l')}
function leg(x, y, z, o) { // x already on the left side
  THIGH.in(x, y, z, L); const s = L[1], r = hypot(L[0], L[2]), c = L[0] / (r + 1e-6), n = L[2] / (r + 1e-6)
  SHIN.in(x, y, z, K); const t = K[1], R = hypot(K[0], K[2]), C = K[0] / (R + 1e-6), N = K[2] / (R + 1e-6)
  const knee = exp(-(((s - longT) / .085) ** 2)), kneeB = exp(-((t / .085) ** 2)), hip = exp(-(((s - .03) / .10) ** 2)), low = smooth(.20, .36, t)
  let a = r - thighR(s) - .010 * smooth(-.2, .8, n) * smooth(.3, .1, s); if (a < .05) a -= (.0085 + .015 * knee * (1 - .8 * n) + .014 * hip) * folds(c, n, s, 3) + .012 * slack(c, n, s, 5); a += .10 * smooth(1.06, 1.40, y) + .30 * smooth(1.30, 1.44, y) // the thigh ends in the waist
  let b = R - shinR(t) - .008 * smooth(.2, -.9, N) * exp(-(((t - .12) / .09) ** 2)); if (b < .05) b -= (.0075 + .015 * kneeB * (1 - .8 * N) + .015 * low) * folds(C, N, t + .5, 4) + .010 * slack(C, N, t, 8)
  a = max(a, s - longT - .03); b = max(b, -t - .03); b = max(b, t - longS + .055)
  if (o) o.seam = s < longT ? L[2] : K[2]; return melt(a, b, .03)
}
// The chest plate's outline at a height. The cloth goes in under its hem and swells out below.
const girth = y => { const t = smooth(1.16, 1.42, y); return [lerp(.152, .176, t), lerp(.117, .132, t)] }, rim = (x, y, z) => { const [w, deep] = girth(y); return flat(x, z + .016, w, deep, .080) }
function trunk(x, y, z, o) {
  const hip = egg(x, y - 1.005, z + .045, .172, .145, .136), belly = egg(x, y - 1.13, z + .024, .176, .20, .132), chest = egg(x, y - 1.35, z + .018, .150, .185, .116)
  let d = melt(melt(hip, belly, .06), chest, .06); const l = leg(abs(x), y, z, o); if (d < .06) { const a = atan2(x, z + .02), c = cos(a), n = sin(a); d -= (.010 + .014 * exp(-(((y - 1.10) / .07) ** 2))) * folds(c * 2.1, n * 2.1, y + .3, 21, .8) + .012 * slack(c * 1.6, n * 1.6, y, 2) }
  d = melt(d, l, .05)
  if (y > 1.02 && y < 1.44) d = -melt(-d, -(rim(x, y, z) + .008 - .7 * max(0, 1.205 - y) - 1.5 * max(0, y - 1.34)), .02); if (o && y > .94) o.seam = z + .045; return d
}
const upR = along([[-.04, .070], [.05, .069], [.14, .062], [.25, .058]]), lowR = along([[-.03, .058], [.06, .058], [.14, .053], [.21, .046], [.27, .044]])
function arm(x, y, z, o) {
  UP.in(x, y, z, L); const s = L[1], r = hypot(L[0], L[2]), c = L[0] / (r + 1e-6), n = L[2] / (r + 1e-6); LOW.in(x, y, z, K); const t = K[1], R = hypot(K[0], K[2]), C = K[0] / (R + 1e-6), N = K[2] / (R + 1e-6)
  const elbow = exp(-(((s - longU) / .075) ** 2)), elbowB = exp(-((t / .075) ** 2))
  let a = r - upR(s); if (a < .04) a -= (.0070 + .012 * elbow * (1 + .8 * n)) * folds(c, n, s, 31, 1.25) + .009 * slack(c, n, s, 33); a = max(a, -s - .02, s - longU - .025)
  let b = R - lowR(t); if (b < .04) b -= (.0065 + .012 * elbowB * (1 + .8 * N) + .005 * smooth(.12, .2, t)) * folds(C, N, t + .5, 35, 1.25) + .008 * slack(C, N, t, 37); b = max(b, -t - .025, t - longL + .030)
  if (o) { o.seam = s < longU ? L[2] : K[2]; o.paint = s - .155 } return melt(a, b, .025)
}

// ---- weights ----
const blend = (list) => { const m = new Map(); let sum = 0; for (const [b, w] of list) if (w > .002) { m.set(b, (m.get(b) ?? 0) + w); sum += w } return [...m].map(([b, w]) => [b, w / sum]).sort((a, b) => b[1] - a[1]).slice(0, 4) }
const joint = (s, wide, a, half, b, k = 1) => { const w0 = 1 - smooth(-wide, 0, s), w1 = smooth(0, wide, s); return [[a, w0 * k], [half, (1 - w0 - w1) * k], [b, w1 * k]] }
const spine = y => { const h = [[J.pelvis, .98], [J.spine_01, 1.115], [J.spine_02, 1.215], [J.spine_03, 1.33]]; for (let i = 1; i < 4; i++) if (y < h[i][1]) { const t = smooth(h[i - 1][1], h[i][1], y); return [[h[i - 1][0], 1 - t], [h[i][0], t]] } return [[J.spine_03, 1]] }
const only = b => { const l = [[b, 1]]; return () => l }, side = (x, n) => BONE[n + (x < 0 ? '_r' : '_l')]
function legBones(x, y, z) {
  const X = abs(x), S = SHIN.in(X, y, z, K)[1], T = THIGH.in(X, y, z, L)[1]
  if (S > longS - .16) return blend(joint(S - longS + .02, .07, side(x, 'calf'), side(x, 'ankle'), side(x, 'foot'))); if (T > longT - .16) return blend(joint((T - longT + S) / 2, .085, side(x, 'thigh'), side(x, 'knee'), side(x, 'calf')))
  const middle = 1 - smooth(.005, .06, X), s = T - .05 * middle - .02, leg = joint(s, .11, J.pelvis, side(x, 'hip'), side(x, 'thigh')), k = middle * (1 - smooth(.10, .20, T)) * .8
  return blend([...leg.map(([b, w]) => [b, w * (1 - k)]), ...(y > 1.0 ? spine(y) : [[J.pelvis, 1]]).map(([b, w]) => [b, w * (k + 1e-3)])])
}
// Under the hem the cloth goes with the plate, or a bent back would push it out over it.
const trunkBones = (x, y, z) => { const t = smooth(.97, 1.06, y); if (t <= 0) return legBones(x, y, z); const s = spine(y); if (t >= 1) { const u = smooth(1.10, 1.185, y); return blend([...s.map(([b, w]) => [b, w * (1 - u)]), [J.spine_03, u]]) } return blend([...legBones(x, y, z).map(([b, w]) => [b, w * (1 - t)]), ...s.map(([b, w]) => [b, w * t])]) }
function armBones(x, y, z) { const X = abs(x), s = UP.in(X, y, z, L)[1], t = LOW.in(X, y, z, K)[1]; if (s > longU - .14) return blend(joint((s - longU + t) / 2, .075, side(x, 'upperarm'), side(x, 'elbow'), side(x, 'lowerarm'))); return blend(joint(s - .015, .07, side(x, 'clavicle'), side(x, 'shoulder'), side(x, 'upperarm'))) }

const BAND = {sleeve: .017, chest: .012, helmet: .0205, shoulder: .0085, forearm: .0065, shin: .0070, pack: .014}
const parts = [], part = (name, mat, lo, hi, step, tris, d, bones, more = {}) => parts.push({name, band: BAND[name] ?? 0, mat, lo, hi, step, tris, d, bones: Array.isArray(bones) || typeof bones === 'number' ? only(bones) : bones, ...more})
const near = (f, r) => { const o = f.o; return [[o.x - r, o.y - r, o.z - r], [o.x + r, o.y + r, o.z + r]] }
part('trousers and waist', M.cloth, [-.27, .13, -.24], [.27, 1.56, .18], .0044, [10500, 3000, 700], trunk, trunkBones, {soft: true, least: (x, y, z) => .46 * smooth(.02, -.07, z) * smooth(.90, .99, y)}) // the pack moves away from the back when it bends, its shade must not stay behind
part('sleeve', M.cloth, [.13, .96, -.18], [.50, 1.60, .14], .0038, [3900, 1100, 260], arm, armBones, {twin: true, soft: true, keep: true})

// ---- the hard chest, with holes for neck and arms ----
const chestBox = (x, y, z) => { const [w, deep] = girth(y), top = smooth(1.42, 1.60, y); return (box(x, y - 1.365, z + .016, w - .055 * top * top, .200, deep - .035 * top, .085)) }
part('chest', M.hard, [-.22, 1.12, -.19], [.22, 1.60, .16], .0036, [4200, 1300, 260], (x, y, z, o) => {
  let d = chestBox(x, y, z); const X = abs(x)
  { const e = hypot(X - .055 - .3 * max(0, 1.43 - y) * .2, 0) - .0; d -= .006 * smooth(.012, .0, abs(e) - .010) * smooth(1.50, 1.44, y) * smooth(1.18, 1.22, y) * smooth(.0, .05, z) } // two ribs down the front
  { const i = abs(rim(x, y, z) - .001) - .0045, j = abs(y - 1.197) - .009; d = melt(d, hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - .003, .008) } // the hem
  UP.in(X, y, z, L); d = cut(d, hypot(L[0], L[2]) - .078, .010); d = cut(d, max(hypot(x, z + .012) - .098, 1.50 - y), .008)
  if (o) { o.seam = y - 1.262; o.paint = y - 1.225 } return d
}, J.spine_03)
// The ring at the neck, the helmet that turns on it.
const HEAD = new V(0, 1.735, .004), neckY = 1.572
part('neck ring', M.metal, [-.16, 1.53, -.17], [.16, 1.62, .15], .0026, [1500, 420, 90], (x, y, z) => { const r = hypot(x, z + .010), h = y - neckY - .10 * -(z + .01) * .5; let d = ring(r, h, .124, .0150, .0095); d = min(d, ring(r, h + .010, .131, .0055, .0085)); const a = atan2(x, z), k = abs(((a / (PI / 6)) % 1 + 1.5) % 1 - .5) * (PI / 6) * r; return min(d, box(k, h - .002, r - .137, .009, .0075, .006, .002)) }, J.spine_03)
part('neck cloth', M.rubber, [-.15, 1.50, -.16], [.15, 1.66, .15], .0036, [700, 200, 0], (x, y, z) => { const r = hypot(x, z + .008); return max(abs(r - .110 - .003 * cos((y - 1.57) / .014 * PI * 2)) - .005, abs(y - 1.585) - .055) }, 'neck' in BONE ? BONE.neck : J.neck_01)
const shell = (x, y, z) => { const Y = y - HEAD.y, Z = z - HEAD.z, low = smooth(-.05, -.16, Y); return melt(egg(x, Y, Z, .149, .166, .168), egg(x, Y + .10, Z + .004, .136, .075, .148), .05) + low * .002 }
// The opening of the visor, in angles around the head: metres to its rim on the shell, negative inside.
const opening = (x, y, z) => { const X = abs(x), Y = y - HEAD.y, Z = z - HEAD.z, a = atan2(X, Z + .02), b = atan2(Y, hypot(X, Z + .02)); return flat(a * .165, (b + .02 + .06 * a * a) * .165, .212, .098 - .012 * a, .070) }
part('helmet', M.hard, [-.18, 1.55, -.19], [.18, 1.92, .20], .0030, [5200, 1500, 260], (x, y, z, o) => {
  const e = opening(x, y, z); let d = shell(x, y, z); d -= .010 * smooth(.024, .006, abs(e - .004)) * (y > HEAD.y + .02 ? 1.35 : .8); d = max(d, -(shell(x, y, z) + .012)); d = cut(d, max(e, -(z - HEAD.z + .02)), .005); d = max(d, neckY + .006 - y)
  { const X = abs(x), r = max(egg(x, y - HEAD.y, z - HEAD.z, .157, .1755, .178), X - .026, .035 - (y - HEAD.y), z - .070); d = melt(d, r, .010) } // a low crest
  if (o) { o.paint = x; o.seam = seams(z + .055 + (y - HEAD.y) * .2, y - HEAD.y + .112) } return d
}, J.Head)
part('visor rim', M.rubber, [-.18, 1.60, -.06], [.18, 1.88, .20], .0027, [1300, 380, 0], (x, y, z) => { const e = opening(x, y, z), d = shell(x, y, z); return z < HEAD.z - .05 ? .05 : hypot(e + .002, d - .0035) - .0056 }, J.Head)
part('visor', M.glass, [-.18, 1.59, -.06], [.18, 1.88, .20], .0042, [2200, 700, 160], (x, y, z) => { const Y = y - HEAD.y, Z = z - HEAD.z; return max(egg(x, Y, Z, .1475, .1645, .1690), opening(x, y, z) - .008, .010 - Z) }, J.Head)
part('ear', M.dark, [.11, 1.67, -.10], [.20, 1.82, .06], .0024, [900, 260, 40], (x, y, z, o) => { const Y = y - HEAD.y + .004, Z = z + .030; let d = tube(hypot(Y, Z), x - .148, .038, .020, .006); d = cut(d, tube(hypot(Y, Z), x - .172, .022, .008, .002), .002); d = min(d, box(x - .150, Y - .055, Z - .022, .013, .017, .034, .006)); return d }, J.Head, {twin: true})
part('lamp', M.lamp, [.12, 1.75, -.01], [.18, 1.82, .05], .0022, [220, 60, 0], (x, y, z) => { const Y = y - HEAD.y - .051, Z = z + .008 - .034; return tube(hypot(x - .150, Y), Z + .012, .0100, .014, .002) }, J.Head, {twin: true})
// ---- shoulders, arms ----
part('shoulder', M.hard, [.10, 1.36, -.19], [.34, 1.64, .10], .0028, [2200, 640, 120], (x, y, z, o) => {
  UP.in(x, y, z, L); const s = L[1], q = egg(L[0] - .002, s - .030, L[2], .094, .116, .094); let d = max(abs(q) - .0055, s - .098 - .012 * L[0] / .1, -(L[0] + .030 + .55 * s)); d = cut(d, x - .118, .004)
  if (o) { o.paint = s - .066; o.seam = s - .046 } return d - .0012
}, () => [[BONE.shoulder_l, 1]], {twin: true})
part('shoulder lining', M.rubber, [.08, 1.36, -.18], [.34, 1.62, .10], .0040, [900, 260, 60], (x, y, z) => { UP.in(x, y, z, L); const s = L[1]; return max(egg(L[0] - .002, s - .026, L[2], .0865, .106, .0865), s - .080 - .0025 * cos(hypot(L[0], L[2]) / .011 * PI * 2), .118 - x) }, () => [[BONE.shoulder_l, 1]], {twin: true, soft: true, keep: true})
part('shoulder bellows', M.rubber, [.08, 1.34, -.17], [.30, 1.62, .08], .0034, [1300, 360, 60], (x, y, z) => { UP.in(x, y, z, L); const s = L[1], r = hypot(L[0], L[2]); return max(abs(r - .076 - .0042 * cos(s / .0165 * PI * 2)) - .006, abs(s - .020) - .052, .122 - x) }, armBones, {twin: true, soft: true, keep: true})
part('arm ring', M.metal, [.17, 1.28, -.16], [.36, 1.46, .07], .0025, [900, 240, 0], (x, y, z) => { UP.in(x, y, z, L); const s = L[1] - .108, r = hypot(L[0], L[2]); return min(ring(r, s, .0675, .0065, .0055), ring(r, s, .0705, .0025, .0050)) }, only(BONE.upperarm_l), {twin: true, keep: true})
part('elbow', M.hard, [.22, 1.14, -.20], [.44, 1.40, .06], .0028, [1000, 300, 60], (x, y, z, o) => { UP.in(x, y, z, L); LOW.in(x, y, z, K); const s = (L[1] - longU + K[1]) / 2, u = (L[0] + K[0]) / 2, v = -(L[2] + K[2]) / 2, q = egg(u - .002, s, v - .004, .066, .080, .072); let d = max(abs(q) - .0050, .022 - v + 6 * s * s, abs(s) - .058); if (o) { o.seam = abs(s) - .036 } return d - .001 }, () => [[BONE.elbow_l, 1]], {twin: true})
part('forearm', M.hard, [.28, 1.00, -.16], [.50, 1.26, .08], .0027, [1500, 430, 90], (x, y, z, o) => { LOW.in(x, y, z, K); const s = K[1] - .152, r = hypot(K[0], K[2]), R = .0565 - .03 * s; let d = max(abs(r - R) - .0050, abs(s) - .052 + .010 * smooth(.2, -1, K[0] / r)); d = min(d, box(K[0] - .061, s, K[2], .007, .036, .024, .005)); if (o) { o.paint = s + .030; o.seam = K[2] } return d }, J.lowerarm_l, {twin: true})
part('wrist ring', M.metal, [.36, .98, -.14], [.50, 1.12, .06], .0022, [900, 260, 40], (x, y, z) => { LOW.in(x, y, z, K); const s = K[1] - longL + .030, r = hypot(K[0], K[2]); let d = min(ring(r, s, .0460, .0130, .0062), ring(r, s - .002, .0500, .0055, .0050)); const a = atan2(K[0], K[2]), k = abs(((a / (PI / 3)) % 1 + 1.5) % 1 - .5) * (PI / 3) * r; return min(d, box(k, s + .006, r - .053, .008, .004, .004, .0015)) }, J.lowerarm_l, {twin: true})
// ---- gloves: the right one holds the scanner, the left one hangs loose ----
const HOME = new Q().copy(BIND.q[J.hand_r]), toRest = HOME.clone().invert(), HR = at('hand_r'), T = new Matrix4().compose(WRIST_AT, HAND.clone().multiply(toRest), new V(1, 1, 1)).multiply(new Matrix4().makeTranslation(-HR.x, -HR.y, -HR.z)), E = T.elements, back = T.clone().invert()
const tool = (x, y, z, o) => { o[0] = E[0] * x + E[4] * y + E[8] * z + E[12]; o[1] = E[1] * x + E[5] * y + E[9] * z + E[13]; o[2] = E[2] * x + E[6] * y + E[10] * z + E[14]; return o }
const spread = (lo, hi) => { const a = [9, 9, 9], b = [-9, -9, -9], v = new V(); for (let i = 0; i < 8; i++) { v.set(i & 1 ? lo[0] : hi[0], i & 2 ? lo[1] : hi[1], i & 4 ? lo[2] : hi[2]).applyMatrix4(back); v.toArray().forEach((c, k) => { a[k] = min(a[k], c - .004); b[k] = max(b[k], c + .004) }) } return [a, b] }
{ const [lo, hi] = spread([-.056, -.215, -.072], [.118, -.056, .134]), g = {}, p = [0, 0, 0]; part('right glove', M.glove, lo, hi, .0026, [4200, 1000, 180], (x, y, z, o) => { tool(x, y, z, p); if (!o) return glove(p); const d = glove(p, g); o.seam = .05; o.mat = g.rubber > .5 ? M.rubber : g.strap > .5 ? M.strap : M.glove; return d }, J.hand_r, {rough: true}) }
{ // Relaxed: fingers a little curled, the palm towards the thigh.
  const b = BIND.q[J.hand_l], H = frame(at('hand_l'), turned('hand_l', 1, 0, 0), turned('hand_l', 0, 0, 1)); if (H.x.x < 0) H.x.negate() // x: back of the hand, y: to the fingers, z: to the thumb
  const F = [[.034, .0135, .98], [.010, .0140, 1.05], [-.014, .0135, .98], [-.037, .0122, .82]].map(([z, r, l], i) => { const p = [[.003, .088 - .004 * i * (i > 1 ? 1 : 0), z]], bend = [.30 + .05 * i, .78 + .06 * i, 1.20 + .06 * i], seg = [.040, .029, .024]; for (let k = 0; k < 3; k++) { const a = bend[k], q = p[k]; p.push([q[0] - sin(a) * seg[k] * l, q[1] + cos(a) * seg[k] * l, q[2] * (1 - .05 * k)]) } return {p, r} })
  const TH = {p: [[-.004, .020, .030], [-.018, .052, .052], [-.030, .080, .058], [-.038, .102, .052]], r: .0150}
  const chain = (x, y, z, f, o) => { let best = 9, s = 0; f.p.slice(1).forEach((b, i) => { const a = f.p[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2), r = f.r * (1.05 - .05 * (i + t)), e = hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - r; if (e < best) { o.tip = i + t; s = i } best = i ? melt(best, e, .005) : e }); const j = o.tip % 1; return best + .0011 * cos(o.tip * PI * 5) * smooth(.35, .0, min(j, 1 - j)) * (o.tip > .5 && o.tip < 2.6 ? 1 : 0) }
  const t = {}; part('left glove', M.glove, ...near({o: H.o.clone().addScaledVector(H.y, .075)}, .125), .0025, [3600, 900, 170], (x, y, z, o) => {
    H.in(x, y, z, L); const [a, s, c] = L; let d = box(a - .001, s - .052, c, .0215, .050, .049 - .06 * max(0, .04 - s), .020), tip = 0; d = melt(d, hypot(a / .8, c) - .040 - .002 * cos(s * 500) + 5 * max(0, abs(s - .002) - .024), .016)
    for (const f of F) { const e = chain(a, s, c, f, t); if (e < d + .002 && t.tip > 2.25) tip = 1; d = melt(d, e, .005) } { const e = chain(a, s, c, TH, t); if (e < d + .002 && t.tip > 2.2) tip = 1; d = melt(d, e, .012) }
    const guard = box(a - .024, s - .082, c + .001, .006, .017, .047, .005); d = min(d, guard); if (abs(d) < .02) d += .0024 * (noise(x * 62, y * 62, z * 62) - .5) * (tip ? .2 : 1)
    if (o) { o.seam = .05; o.mat = tip || guard < .002 || a < -.017 && s > .03 ? M.rubber : abs(s - .012) < .009 ? M.strap : M.glove } return d
  }, J.hand_l, {rough: true})
}
// ---- the scanner, as others see it ----
{ const p = [0, 0, 0], [lo, hi] = spread([-.09, -.20, -.115], [.09, .085, .055]); part('scanner', M.olive, lo, hi, .0026, [3000, 700, 130], (x, y, z, o) => {
  const [a, b, c] = tool(x, y, z, p); let m = M.olive, d = box(a, b, c + .004, .0765, .0575, .0335, .010); const t = (e, k) => { if (e < d) { d = e; m = k } }
  t(box(abs(a) - .067, abs(b) - .048, c + .004, .0125, .0125, .0365, .006), M.rubber); d = cut(d, box(a, b - .008, c - .036, .0535, .0355, .012, .002), .001); if (box(a, b - .008, c - .024, .054, .036, .0035, .001) < .002) m = M.screen
  t(max(box(a, b - .010, c - .037, .066, .047, .012, .006), -box(a, b - .006, c - .037, .062, .043, .02, .004)), M.dark); t(max(tube(hypot(a - .026, b - .012), c + .070, .0285, .036), -tube(hypot(a - .026, b - .012), c + .105, .0225, .018)), M.dark); if (hypot(a - .026, b - .012) < .0215 && c < -.075) m = M.screen
  t(tube(hypot(a + .034, b - .018), c + .048, .0155, .016), M.dark); t(box(a + .012, b - .062, c + .018, .030, .006, .0085, .002), M.metal); t(tube(hypot(a - .052, c + .022), b - .066, .0068, .011), M.dark)
  { const g = [0, -.054, -.008], h = [0, -.176, .022], s = clamp(((b - g[1]) * (h[1] - g[1]) + (c - g[2]) * (h[2] - g[2])) / .015784), yy = g[1] + (h[1] - g[1]) * s, zz = g[2] + (h[2] - g[2]) * s; t(hypot(max(flat(a, c - zz, .0165, .0225, .010), 0), max(abs(b - yy) - .004, 0)) - .0005, M.rubber) }
  if (o) { o.mat = m; o.seam = c } return d
}, BONE.tool, {rough: true}) }
// ---- belt, knees, shins, boots ----
part('belt', M.strap, [-.29, 1.00, -.25], [.29, 1.09, .18], .0030, [1700, 460, 90], (x, y, z) => { const d = trunk(x, y, z), h = y - 1.046; return hypot(max(abs(d - .003) - .0028, 0), max(abs(h) - .019, 0)) - .0012 }, trunkBones, {soft: true})
part('buckle', M.metal, [-.05, 1.01, .02], [.05, 1.09, .16], .0022, [300, 90, 0], (x, y, z) => { const d = trunk(x, y, z); return max(abs(d - .006) - .0048, flat(x, y - 1.046, .029, .023, .005), .002 - flat(x, y - 1.046, .017, .012, .003), -z) }, trunkBones)
part('pouch', M.cloth, [.14, .90, -.15], [.30, 1.08, .06], .0030, [1100, 320, 70], (x, y, z, o) => { const u = x - .222, c = z + .045; let d = box(u, y - .985, c, .028, .058, .056, .014) - .003 * (noise(x * 40, y * 40, z * 40) - .5); d = min(d, box(u - .003, y - 1.022, c, .027, .024, .058, .010)); if (o) o.seam = seams(y - .998, abs(c) - .046); return d }, (x, y, z) => trunkBones(.175, y, z), {twin: true})
part('knee', M.hard, [.02, .42, -.03], [.23, .72, .13], .0029, [1500, 430, 90], (x, y, z, o) => { SHIN.in(x, y, z, K); THIGH.in(x, y, z, L); const s = K[1] * .6 + (L[1] - longT) * .4, u = K[0], v = K[2]; const q = egg(u, s, v - .010, .084, .108, .102); let d = max(abs(q) - .006, .030 - v + 1.6 * s * s, abs(s) - .088); if (o) { o.seam = abs(s) - .062 } return d - .001 }, () => [[BONE.knee_l, 1]], {twin: true})
// Padded behind: a bent knee opens the plate.
part('knee cushion', M.cloth, [.02, .42, -.05], [.23, .72, .13], .0040, [500, 150, 30], (x, y, z) => { SHIN.in(x, y, z, K); THIGH.in(x, y, z, L); const s = K[1] * .6 + (L[1] - longT) * .4, u = K[0], v = K[2]; return max(egg(u, s, v - .010, .084, .108, .102) + .004, -melt(.092 - abs(s), v + .012, .03) - .003 * cos(s / .030 * PI * 2)) }, () => [[BONE.knee_l, 1]], {twin: true, soft: true, keep: true, least: () => .45})
part('knee pad', M.rubber, [.05, .46, .02], [.19, .67, .13], .0024, [900, 240, 40], (x, y, z) => { SHIN.in(x, y, z, K); THIGH.in(x, y, z, L); const s = K[1] * .6 + (L[1] - longT) * .4, u = K[0], v = K[2], q = egg(u, s, v - .010, .084, .108, .102), rib = smooth(-.5, .3, cos(s / .0165 * PI * 2)); return max(abs(q - .006) - .0045 - .003 * rib, flat(u, s, .037 - .010 * smooth(.02, .05, abs(s)), .050, .014), -v) }, () => [[BONE.knee_l, 1]], {twin: true})
part('shin', M.hard, [.02, .20, -.06], [.23, .47, .12], .0029, [1500, 430, 90], (x, y, z, o) => { SHIN.in(x, y, z, K); const s = K[1] - .225, r = hypot(K[0], K[2] * 1.0), R = .0885 - .055 * s; let d = max(abs(r - R - .004 * smooth(.02, .0, abs(K[0]) - .008)) - .0052, abs(s) - .098 + .5 * K[0] * K[0] / .1, .014 - K[2]); if (o) { o.paint = s + .070; o.seam = s - .055 } return d }, J.calf_l, {twin: true})
part('leg straps', M.strap, [.01, .24, -.16], [.24, .70, .09], .0032, [900, 260, 0], (x, y, z) => { const d = leg(x, y, z), s = K[1]; return hypot(max(abs(d - .002) - .0022, 0), max(min(abs(s - .172), abs(s - .278)) - .0095, 0)) - .001 }, J.calf_l, {twin: true, soft: true})
const FOOT = at('foot_l'), HX = FOOT.x, FY = FOOT.y - REST[J.foot_l].y, // bent knees lift it a little
   soleW = z => { const t = z; return t < .02 ? lerp(.046, .050, smooth(-.09, .02, t)) * (t < -.045 ? sqrt(max(0, 1 - ((-.045 - t) / .054) ** 2)) : 1) : t < .15 ? lerp(.050, .058, smooth(.02, .14, t)) : .058 * sqrt(max(.0, 1 - ((t - .15) / .100) ** 2)) }
const footBones = (x, y, z) => { const t = smooth(.10, .185, z - FOOT.z + .25 * max(0, y - .02)); return blend([[J.foot_l, 1 - t], [J.ball_l, t]]) }
const under = z => -.022 + .034 * smooth(-.052, -.096, z) + .030 * smooth(.185, .256, z) // how high the sole starts
part('sole', M.rubber, [.03, -.04, -.20], [.21, .10, .20], .0028, [2200, 520, 120], (x, y, z) => { y -= FY; const u = x - HX, c = z - FOOT.z, w = soleW(c), e = max(abs(u - .004 * smooth(.05, .15, c)) - w, c - .249, -.097 - c), low = under(c), lug = .006 * (smooth(-.1, .5, cos(c / .031 * PI * 2)) * smooth(-.6, 0, cos(u / .034 * PI * 2))) * smooth(.012, .004, abs(y - low)); let d = max(e, low - y, y - .012 - .012 * smooth(.02, -.05, c) - .010 * smooth(.19, .25, c)); return max(d, low + .006 - lug - y) }, footBones, {twin: true})
part('boot', M.rubber, [.02, -.01, -.21], [.22, .32, .20], .0029, [3000, 850, 170], (x, y, z, o) => {
  SHIN.in(x, y, z, K); y -= FY; const u = x - HX - .003, c = z - FOOT.z, toe = egg(u, y - .018, c - .165, .058, .072, .080), mid = egg(u, y - .035, c - .080, .053, .085, .110), heel = egg(u, y - .055, c + .022, .050, .088, .068), s = K[1] - longS, r = hypot(K[0], K[2] + .002); const shaft = max(r - .0665 + .013 * smooth(-.060, -.085, s) + .0035 * smooth(-.02, .02, s) - .004 * smooth(-.09, -.13, s), -s - .175, s)
  let d = melt(melt(toe, mid, .05), heel, .045); d = melt(d, shaft, .045); d = max(d, .0 - y); if (abs(d) < .02) d -= .0035 * folds(u * 18, c * 18, y + .4, 51, 1.6) * smooth(.03, .08, y) * smooth(.24, .12, y)
  if (o) { o.seam = seams(c + .040 - .25 * y, y - .030); o.toe = toe; o.shaft = s } return d
}, (x, y, z) => { SHIN.in(x, y, z, K); const s = K[1] - longS; return s < -.02 ? blend(joint(s + .055, .05, J.calf_l, BONE.ankle_l, J.foot_l)) : footBones(x, y, z) }, {twin: true, soft: true})
const boot = parts.at(-1), bo = {}
part('toe cap', M.rubber, [.03, -.01, -.01], [.21, .09, .20], .0022, [1700, 360, 60], (x, y, z) => { const d = boot.d(x, y, z, bo), c = z - FOOT.z; y -= FY; return strip(d, max(.156 - c + .55 * y, y - .066), .0052) }, footBones, {twin: true})
part('boot straps', M.strap, [.02, .02, -.18], [.22, .30, .10], .0024, [2000, 460, 80], (x, y, z, o) => { const d = boot.d(x, y, z, bo), c = z - FOOT.z, s = bo.shaft, a = strip(d - .001, max(abs((y - .075) * .62 + (c - .052) * .78) - .0130, .020 - y + FY), .0044), b = strip(d - .001, abs(s + .050) - .0130, .0044); return min(a, b) }, boot.bones, {twin: true})
// ---- the pack and its hoses ----
const PZ = -.250
part('pack', M.hard, [-.24, 1.03, -.37], [.24, 1.66, -.12], .0040, [4200, 1250, 260], (x, y, z, o) => {
  const Y = y - 1.355, c = z - PZ; let d = box(x, Y, c, .182, .262, .088, .040); d = melt(d, box(x, Y - .215, c - .025, .118, .065, .060, .025), .020); d -= .007 * smooth(.005, -.001, flat(x, Y + .03, .120, .165, .025)) * (c < 0 ? 1 : 0); d = cut(d, max(flat(x, Y - .205, .085, .022, .010), abs(c + .097) - .012), .003); d = cut(d, max(abs(Y + .225) - .004, -(abs(x) - .176)), .004)
  if (o) { o.seam = seams(c - .015, flat(x, Y + .03, .128, .173, .028), Y - .150); o.paint = Y - .178 } return d
}, J.spine_03)
part('pack frame', M.metal, [-.26, 1.02, -.39], [.26, 1.70, -.12], .0032, [1500, 420, 0], (x, y, z) => { const X = abs(x), Y = y - 1.355, c = z - PZ, bend = flat(X, Y, .196, .272, .045); let d = hypot(bend, c + .030) - .0068; d = min(d, max(hypot(Y - .18, c + .030) - .0060, X - .196, .17 - X)); return d }, J.spine_03)
part('bottle', M.dark, [.02, 1.02, -.37], [.18, 1.14, -.13], .0030, [900, 260, 50], (x, y, z, o) => { const u = x - .092, h = y - 1.083, c = z + .262, r = hypot(h, c), e = max(abs(u) - .052, 0); let d = hypot(max(r - .0, 0), e) - .040; d = min(d, tube(r, u - .000, .0425, .008), tube(r, abs(u) - .040, .0418, .0035)); if (o) o.mat = abs(u) < .0085 ? M.strap : M.metal; return d }, J.spine_03, {twin: true})
part('pack bits', M.dark, [-.22, 1.36, -.40], [.22, 1.86, -.16], .0028, [1100, 300, 0], (x, y, z, o) => { let d = box(x, y - 1.560, z + .338, .080, .018, .012, .004), m = M.dark; const t = (e, k) => { if (e < d) { d = e; m = k } }; t(tube(hypot(x + .148, z + .262), y - 1.632, .0110, .026), M.rubber); t(tube(hypot(x + .148, z + .262), y - 1.75, .0032, .100, .001), M.dark); t(tube(hypot(x + .148, z + .262), y - 1.850, .0052, .007), M.metal); t(tube(hypot(x - .140, z + .262), y - 1.630, .0190, .014), M.metal); t(tube(hypot(x - .140, z + .262), y - 1.650, .0145, .014, .005), M.lamp); for (const k of [-1, 0, 1]) t(tube(hypot(x - k * .042, y - 1.560), z + .350, .0095, .010, .002), M.metal); if (o) o.mat = m; return d }, J.spine_03)
const curve = (list, n = 40) => { const v = list.map(p => new V(...p)), out = []; for (let i = 0; i <= n; i++) { const t = i / n * (v.length - 1), k = min(v.length - 2, floor(t)), u = t - k, p = [v[max(0, k - 1)], v[k], v[k + 1], v[min(v.length - 1, k + 2)]]; out.push([0, 1, 2].map(c => { const [a, b, d, e] = p.map(q => q.getComponent(c)); return .5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u) })) } return out }
const wire = (x, y, z, pts, r, ribs) => { let best = 9, s = 0, w = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz), t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l / l), e = hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); if (e < best) { best = e; w = s + l * t } s += l } return best - r - (ribs ? .0011 * cos(w / .0075 * PI * 2) : 0) }
const H1 = curve([[.070, 1.353, .148], [.088, 1.322, .172], [.128, 1.262, .142], [.158, 1.226, .055], [.165, 1.222, -.050], [.164, 1.232, -.150], [.150, 1.250, -.200]]), H2 = curve([[.112, 1.600, -.255], [.140, 1.655, -.225], [.150, 1.668, -.150], [.140, 1.630, -.085], [.126, 1.585, -.050]], 28)
part('hoses', M.rubber, [.05, 1.27, -.30], [.23, 1.70, .19], .0030, [2600, 640, 130], (x, y, z) => min(wire(x, y, z, H1, .0125, true), wire(x, y, z, H2, .0105, true)), J.spine_03, {twin: true})
part('hose ends', M.metal, [.04, 1.31, .09], [.10, 1.40, .175], .0022, [600, 160, 0], (x, y, z) => { const r = hypot(x - .070, y - 1.353); return min(tube(r, z - .128, .0195, .010), tube(r, z - .144, .0165, .010), tube(r, z - .118, .0230, .004)) }, J.spine_03, {twin: true})
part('chest unit', M.dark, [-.13, 1.36, .07], [.13, 1.50, .19], .0024, [2000, 520, 100], (x, y, z, o) => { const Y = y - 1.432, c = z - .124; let d = box(x, Y, c, .078, .040, .026, .008), m = M.dark; const t = (e, k) => { if (e < d) { d = e; m = k } }; t(box(x + .030, Y - .006, c - .024, .034, .022, .006, .003), M.rubber); d = cut(d, box(x + .030, Y - .006, c - .030, .029, .017, .004, .001), .001); if (abs(x + .030) < .029 && abs(Y - .006) < .017 && c > .02) m = M.screen; for (const k of [0, 1]) t(tube(hypot(x - .030 - k * .028, Y - .012), c - .030, .0092, .011, .002), k ? M.metal : M.rubber); t(box(x - .044, Y + .022, c - .027, .024, .006, .005, .002), M.strap); if (o) { o.mat = m; o.seam = c - .004 } return d }, J.spine_03)
{ const S1 = curve([[.094, 1.17, .085], [.096, 1.28, .118], [.096, 1.40, .121], [.094, 1.50, .085], [.090, 1.565, .010], [.090, 1.56, -.085], [.092, 1.50, -.150]], 46)
  part('harness', M.strap, [.06, 1.14, -.19], [.16, 1.62, .15], .0030, [1300, 380, 0], (x, y, z, o) => { let best = 9, k = 0; for (let i = 0; i < S1.length; i++) { const e = (y - S1[i][1]) ** 2 + (z - S1[i][2]) ** 2; if (e < best) { best = e; k = i } } const c = chestBox(x, y, z); let d = hypot(max(abs(c - .003) - .0022, 0), max(abs(x - S1[k][0]) - .0165, 0), max(1.195 - y, 0)) - .0012, m = M.strap; if (z < -.12) d = max(d, -.12 - z); const b = max(abs(c - .006) - .006, abs(x - .102) - .021, abs(y - 1.292) - .014); if (b < d) { d = b; m = M.metal } if (o) o.mat = m; return d }, J.spine_03, {twin: true}) }
// What covers others for good, whatever the pose: under these parts nothing has to be drawn.
for (const p of parts) p.hides = ['chest', 'helmet', 'chest unit', 'boot', 'sole', 'toe cap', 'neck ring', 'visor'].includes(p.name)
export {parts, SOLE, REST}
