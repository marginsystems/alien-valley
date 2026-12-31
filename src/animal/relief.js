// What lies under the skin and shows through: ridges of bone, hollows, the edges of muscles, sinews, folds.
// Each is a line on the surface that lifts or sinks it. The body itself stays as flesh.js made it.
import {Vector3, CatmullRomCurve3} from 'three'
import {seeded, clamp, lerp, smooth} from './random.js'

// ---- lines and how they are found again ----
// Number per piece: a (3), b - a (3), 1 / length², 1 / width², height at a, height at b, group, kind.
const KEY = 12
export class Lines {
  constructor(cell) { this.cell = cell; this.list = []; this.groups = 0; this.grid = null; this.gain = 1 }
  // `high` above 0 lifts, below 0 sinks; it runs out at both ends. `fold`: a sharp crease between two soft lips.
  // `gain`: how much of it shows, set per part of the body.
  line(points, wide, high, {fold = false, from = .25, to = .25} = {}) {
    const all = points.length; points = points.filter(Boolean); if (points.length < Math.min(2, all)) return
    if (points.length === 1) points = [points[0], points[0].clone().addScalar(1e-4)], from = to = 0
    if (points.length > 2) { const c = new CatmullRomCurve3(points, false, 'centripetal'), m = (points.length - 1) * 3; points = Array.from({length: m + 1}, (_, i) => c.getPoint(i / m)) }
    // A line that jumps to another limb ends there.
    for (let i = 2; i < points.length; i++) if (Math.abs(points[i].x - points[i - 1].x) > 2 * (points[i].distanceTo(points[i - 1]) - Math.abs(points[i].x - points[i - 1].x)) + wide * 2) { points.length = i; break }
    const g = this.groups++, n = points.length - 1, full = high * (fold ? lerp(1, this.gain, .35) : this.gain), at = t => full * (from ? smooth(0, from, t) : 1) * (to ? smooth(0, to, 1 - t) : 1)
    // Short pieces, so that a line that fades still has its full height in the middle.
    const parts = Math.max(1, Math.ceil(5 / n))
    for (let i = 0; i < n; i++) for (let k = 0; k < parts; k++) {
      const a = points[i], b = points[i + 1], u = k / parts, w = (k + 1) / parts, p = a.clone().lerp(b, u), q = a.clone().lerp(b, w).sub(p)
      this.list.push([p.x, p.y, p.z, q.x, q.y, q.z, 1 / Math.max(q.lengthSq(), 1e-12), 1 / (wide * wide), at((i + u) / n), at((i + w) / n), g, fold ? 1 : 0])
    }
  }
  dot(point, wide, high) { this.line([point], wide, high) }
  done() {
    const {list, cell} = this, low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9], reach = s => 2.3 / Math.sqrt(s[7]) * (s[11] ? 1.25 : 1)
    for (const s of list) for (let q = 0; q < 3; q++) { const R = reach(s); low[q] = Math.min(low[q], s[q] - R, s[q] + s[q + 3] - R); high[q] = Math.max(high[q], s[q] + R, s[q] + s[q + 3] + R) }
    const n = low.map((v, q) => Math.max(1, Math.ceil((high[q] - v) / cell))), many = new Int32Array(n[0] * n[1] * n[2] + 1), pairs = []
    list.forEach((s, i) => {
      const R = reach(s), a = [0, 1, 2].map(q => Math.max(0, Math.floor((Math.min(s[q], s[q] + s[q + 3]) - R - low[q]) / cell))), b = [0, 1, 2].map(q => Math.min(n[q] - 1, Math.floor((Math.max(s[q], s[q] + s[q + 3]) + R - low[q]) / cell)))
      for (let z = a[2]; z <= b[2]; z++) for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) {
        const cx = low[0] + (x + .5) * cell - s[0], cy = low[1] + (y + .5) * cell - s[1], cz = low[2] + (z + .5) * cell - s[2], t = clamp((cx * s[3] + cy * s[4] + cz * s[5]) * s[6], 0, 1), d = Math.hypot(cx - s[3] * t, cy - s[4] * t, cz - s[5] * t)
        if (d < R + cell * .87) { const c = x + n[0] * (y + n[1] * z); many[c + 1]++; pairs.push(c, i) }
      }
    })
    for (let c = 1; c < many.length; c++) many[c] += many[c - 1]
    const next = many.slice(), who = new Int32Array(pairs.length / 2); for (let p = 0; p < pairs.length; p += 2) who[next[pairs[p]]++] = pairs[p + 1]
    this.grid = {low, n, start: many, who}; this.data = new Float64Array(list.length * KEY); list.forEach((s, i) => this.data.set(s, i * KEY)); return this
  }
  // How far the skin is lifted here.
  at(x, y, z) {
    const {low, n, start, who} = this.grid, inv = 1 / this.cell, i = Math.floor((x - low[0]) * inv), j = Math.floor((y - low[1]) * inv), k = Math.floor((z - low[2]) * inv)
    if (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2]) return 0
    const c = i + n[0] * (j + n[1] * k), D = this.data; let sum = 0, group = -1, best = 9, h = 0, kind = 0
    for (let e = start[c], end = start[c + 1]; e < end; e++) {
      const o = who[e] * KEY
      if (D[o + 10] !== group) { if (best < 6) sum += shape(best, h, kind); group = D[o + 10]; best = 9 }
      const px = x - D[o], py = y - D[o + 1], pz = z - D[o + 2]; let t = (px * D[o + 3] + py * D[o + 4] + pz * D[o + 5]) * D[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t
      const dx = px - D[o + 3] * t, dy = py - D[o + 4] * t, dz = pz - D[o + 5] * t, q = (dx * dx + dy * dy + dz * dz) * D[o + 7]
      if (q < best) { best = q; h = D[o + 8] + (D[o + 9] - D[o + 8]) * t; kind = D[o + 11] }
    }
    return best < 6 ? sum + shape(best, h, kind) : sum
  }
}
const shape = (q, h, kind) => { if (!kind) return h * Math.exp(-q); const s = Math.sqrt(q) - 1.15; return h * (Math.exp(-q * 2.6) - .5 * Math.exp(-s * s * 5)) }

// ---- the anatomy ----
// `field(x, y, z)` is the bare flesh, `P(x, y, z)` a place in the head (left, up, to the nose, in head lengths).
export function relief(plan, walker, {field, P, up, dir, eyes, nostril, mouthLine, neckR, chestZ, cell, toes = []}) {
  const H = plan.height, D = plan.depth, W = plan.width / 2, head = plan.head, L = head.length, r = seeded(plan.seed ^ 0x51ee), v = (x, y, z) => new Vector3(x, y, z)
  const upright = plan.stance === 'upright', column = plan.stance === 'column', sprawl = plan.stance === 'sprawl', arch = plan.stance === 'arch', soft = plan.skin.kind !== 'scales', lean = clamp(1.15 - plan.stout, .35, 1)
  const out = new Lines(H * .06), X = v(-1, 0, 0)
  // From `far` outside along `way` until the skin is met.
  const skin = (p, way, far) => {
    const s = p.clone().addScaledVector(way, -far); let t = 0
    if (field(s.x, s.y, s.z) < 0) return null
    for (let i = 0; i < 50 && t < far * 1.7; i++) { const d = field(s.x + way.x * t, s.y + way.y * t, s.z + way.z * t); if (d < H * .0008) { const e = H * .004; s.addScaledVector(way, t); return field(s.x - way.x * e, s.y - way.y * e, s.z - way.z * e) > e * .3 ? s : null } // not where the line would only graze it
      t += Math.max(d * .85, H * .0008) }
    return null
  }

  // ---- body ----
  out.gain = column ? 1.25 : 1.5
  const flank = (y, z) => skin(v(0, y, z), X, W * 2.2), spine = walker.spine, girdles = walker.girdles
  const legs = walker.legs.filter(l => l.side > 0)
  for (const l of legs) {
    const g = l.g, {hip, knee, ankle, ball} = l, T = g.thigh, S = g.shank, B = g.bony, sy = g.p.y, z = hip.z, fine = cell * 1.25
    if (upright || column) {
      const big = column ? .8 : 1
      if (g.kind === 'hind') {
        out.line([flank(sy + D * .08, z + D * .36), flank(sy + D * .15, z + D * .16), flank(sy + D * .17, z - D * .1)], D * .065, D * .017 * lean * big)                     // crest of the hip bone
        out.dot(flank(sy + D * .07, z + D * .36), D * .075, D * .016 * lean * big)                                                                                          // its corner
        out.line([flank(sy + D * .02, z + D * .6), flank(sy - D * .13, z + D * .6)], D * .15, -D * .034 * lerp(.6, 1, lean) * big, {from: 0, to: 0})                         // hollow of the flank
        out.line([flank(sy + D * .02, z + D * .08), flank(lerp(sy, knee.y, .45), z + D * .05), flank(lerp(sy, knee.y, .85), lerp(z, knee.z, .75))], D * .045, -D * .016 * big)  // between the muscles of the thigh
        out.line([flank(sy + D * .04, z - D * .2), flank(lerp(sy, knee.y, .4), z - D * .3), flank(lerp(sy, knee.y, .95), knee.z - S * 1.1)], D * .04, -D * .015 * big)
        out.dot(flank(sy - D * .05, z - D * .44), D * .07, D * .013 * lean)                                                                                                // sit bone
        if (plan.pairs > 1) for (let i = 0; i < 3; i++) { const e = i * .055 * D; out.line([flank(knee.y + S * .6 + e, knee.z + S * 1.0 + e * .4), flank(knee.y + S * 1.6 + e * 1.5, knee.z + S * 2.0 + e), flank(knee.y + S * 2.4 + e * 2.1, knee.z + S * 3.2 + e * 1.4)], Math.max(fine, D * .022), -D * .009, {fold: true}) } // folds in the groin
      } else {
        const x1 = z - D * .2
        out.line([flank(sy + D * .16, x1), flank(lerp(sy, hip.y, .5), lerp(x1, z + T * .5, .5)), flank(hip.y + D * .02, z + T * .5)], D * .05, D * .02 * lean * big)          // spine of the shoulder blade
        out.line([flank(sy + D * .12, z - D * .44), flank(lerp(sy, hip.y, .7), z - D * .5), flank(hip.y - D * .12, z - D * .46)], D * .095, -D * .021 * big, {from: .55, to: .55})                  // behind it
        out.line([flank(sy + D * .1, z + D * .12), flank(lerp(sy, hip.y, .6), z + D * .26), flank(hip.y - D * .03, z + D * .36)], D * .06, -D * .02 * big)                    // in front of it
        out.dot(flank(hip.y - D * .02, z + T * .8), D * .075, D * .018 * lean)                                                                                              // point of the shoulder
        out.line([flank(hip.y + D * .03, z - D * .1), flank(lerp(hip.y, knee.y, .5), z - D * .14), flank(lerp(hip.y, knee.y, .95), knee.z - S * .2)], D * .038, -D * .014 * big)  // between the heads of the upper arm
        const elbow = skin(knee.clone().add(v(S * .15, S * .2, 0)), v(-.35, 0, .94), S * 3); if (elbow) out.dot(elbow, S * .6, S * .24)
        for (let i = 0; i < 3; i++) out.line([flank(knee.y + S * (.5 + i * .7), knee.z - S * (1.3 + i * .1)), flank(knee.y + S * (1.0 + i * .85), knee.z - S * 2.3), flank(knee.y + S * (1.2 + i * 1.1), knee.z - S * 3.6)], Math.max(fine, D * .022), -D * .009, {fold: true})  // folds behind the elbow
      }
      // Sinews: a groove on each side between the bone and the cord behind it.
      for (const side of [1, -1]) for (const [a, b, ra, rb, deep] of [[knee, ankle, S, B, .13], [ankle, ball, B, B, .17]]) {
        const w = v(-side, 0, 0), points = [.1, .32, .55, .78, .95].map(t => { const R = lerp(ra, rb, t), p = a.clone().lerp(b, t); p.z -= R * .34; const q = skin(p, w, Math.min(R * 2.6, side < 0 ? Math.max(0, p.x - 1e-3) : 9)); return q })
        out.line(points, Math.max(fine, lerp(ra, rb, .6) * .32), -lerp(ra, rb, .6) * deep * (column ? .5 : 1), {from: .2, to: .2})
      }
      if (column || plan.stout > .6) for (const [c, R] of [[knee, S], [ankle, B]]) for (let i = 0; i < 4; i++) { // heavy legs crease around the joint
        const y = c.y + R * (.75 - i * .5) + R * r.range(-.1, .1), q = r.range(-.5, .4), a = [-1.1, -.5, 0, .5, 1.1].map(k => { const h = q + k * r.range(.7, 1), way = v(-Math.cos(h), 0, -Math.sin(h)); return skin(v(c.x, y + R * .12 * Math.sin(k * 2 + i), c.z), way, R * 2.6) })
        out.line(a, Math.max(fine, R * .12), -R * .065, {fold: true})
      }
    } else {
      if (sprawl && l !== legs[legs.length - 1]) { // the skin of the flank hangs in long folds from leg to leg
        const next = legs[legs.indexOf(l) + 1], za = hip.z + T * 1.4, zb = next.hip.z - T * 1.5
        for (const [y0, sag, wide, high] of [[-.02, .06, .05, .016], [-.13, .08, .045, .018], [-.21, .05, .035, -.012], [.09, .03, .04, -.01]]) out.line([0, .25, .5, .75, 1].map(t => flank(sy + D * (y0 - sag * Math.sin(Math.PI * t) + r.range(-.012, .012)), lerp(za, zb, t))), D * wide, D * high, {from: .3, to: .3})
      }
      // Sprawling and arched legs: cords along the shin and the foot bone, folds around the knee.
      for (const [a, b, ra, rb] of [[hip, knee, T, S], [knee, ankle, S, B], [ankle, ball, B, B]]) for (const q of [-.7, .9]) {
        const n = b.clone().sub(a).normalize(), side = v(-n.z, 0, n.x).normalize(), over = v(0, 0, 0).crossVectors(n, side); if (over.y < 0) over.negate()
        const w = side.multiplyScalar(q > 0 ? 1 : -1).multiplyScalar(Math.cos(q)).addScaledVector(over, Math.sin(Math.abs(q)) * (q > 0 ? 1 : -.6)).normalize().negate()
        out.line([.12, .35, .6, .86].map(t => skin(a.clone().lerp(b, t), w, lerp(ra, rb, t) * 2.6)), Math.max(cell * 1.2, lerp(ra, rb, .5) * .3), -lerp(ra, rb, .5) * .12)
      }
    }
  }
  if ((upright || column) && plan.pairs > 1) { // the arch of the last ribs, where the chest ends and the belly begins
    const last = girdles[girdles.length - 1], near = girdles[girdles.length - 2], a = last.z - near.z, y = last.p.y
    out.line([flank(y - D * .52, last.z - a * .28), flank(y - D * .36, last.z - a * .42), flank(y - D * .16, last.z - a * .56), flank(y - D * .0, last.z - a * .6)], D * .06, D * .014 * lean)
    out.line([flank(y - D * .54, last.z - a * .42), flank(y - D * .38, last.z - a * .56), flank(y - D * .18, last.z - a * .68)], D * .07, -D * .016 * lean)
  }
  if (plan.pairs === 1) { // two legs: the breastbone's edge and the hollow behind the ribs
    const s = spine[spine.length - 1].p, m = spine[Math.floor(spine.length / 2)].p
    out.line([flank(s.y - D * .3, s.z - D * .25), flank(lerp(s.y, m.y, .5) - D * .24, lerp(s.z, m.z, .6)), flank(m.y - D * .08, m.z)], D * .06, D * .013)
    out.line([flank(s.y + D * .02, s.z - D * .1), flank(s.y - D * .16, s.z - D * .02)], D * .06, -D * .02)
  }

  for (const [a, b, wide, deep] of toes) out.line([a, a.clone().lerp(b, .5), b].map(p => skin(p, v(0, -1, 0), H * .2)), wide, -deep, {from: .6, to: .1})

  // ---- neck ----
  out.gain = 1.55
  const neck = walker.neck, n = plan.neck.n, along = t => { const k = Math.min(n - 1, Math.floor(t * n)); return neck[k].clone().lerp(neck[k + 1], t * n - k) }
  const ring = (t, a) => { const c = along(t), q = along(Math.min(1, t + .05)).sub(along(Math.max(0, t - .05))).normalize(), nape = v(0, q.z, -q.y), way = v(-Math.cos(a), 0, 0).addScaledVector(nape, -Math.sin(a)); return skin(c, way, neckR * 2.6) } // a: 0 at the side, up to the nape
  if (!arch) {
    out.line([.08, .28, .5, .72, .92].map(t => ring(t, -.62 + .25 * t)), neckR * .15, -neckR * .075)
    out.line([.05, .25, .48, .7, .9].map(t => ring(t, -.12 + .1 * t)), neckR * .2, neckR * .05)
    out.line([.0, .2, .42, .64].map(t => ring(t, .62)), neckR * .15, -neckR * .05)
  }
  if (soft || sprawl) for (let i = 0, m = column ? 6 : 4; i < m; i++) { // folds round the base of the neck, open towards the nape
    const t = .02 + i * (column ? .07 : .085) + r.range(-.02, .02), a0 = r.range(-1.5, -.75), a1 = a0 + r.range(.9, 1.7), way = r.range(-.045, .055), deep = r.range(.45, 1.15)
    out.line([0, .25, .5, .75, 1].map(u => ring(clamp(t + way * u + .012 * Math.sin(u * 5 + i), 0, 1), lerp(a0, a1, u))), Math.max(cell * 1.3, neckR * .075), -neckR * .05 * deep * (soft ? 1 : .6), {fold: true, from: r.range(.1, .35), to: r.range(.3, .5)})
  }
  if (soft) for (let i = 0; i < 3; i++) { const t = .8 + i * .07 + r.range(-.025, .025), a0 = r.range(-1.5, -.9), a1 = a0 + r.range(.8, 1.5); out.line([0, .33, .66, 1].map(u => ring(Math.min(1, t - .03 * u), lerp(a0, a1, u))), Math.max(cell * 1.3, neckR * .07), -neckR * .024, {fold: true, from: .3, to: .5}) } // and under the jaw

  // ---- head ----
  out.gain = 1.35
  const hs = head.skull, sn = head.snout, back = dir.clone().negate(), down = up.clone().negate(), eye = eyes[0], cheek = (y, z) => skin(P(0, y, z), X, L * .85), crown = (x, z) => skin(P(x, 0, z), down, L * .9), under = (x, z) => skin(P(x, 0, z), up, L * .9)
  if (eye) {
    const q = eye.p.clone().sub(P(0, 0, 0)), ey = q.dot(up) / L, ez = q.dot(dir) / L, R = eye.r, e = R / L, calm = clamp((.08 - e) / .02, .15, 1) // large eyes fill their sockets
    // Arcs round the opening. Angle 0 points to the nose, a quarter turn up to the brow.
    const rim = (k, a, b, m = 6) => Array.from({length: m + 1}, (_, i) => { const w = lerp(a, b, i / m), p = eye.p.clone().addScaledVector(eye.along, Math.cos(w) * k * R).addScaledVector(eye.up, Math.sin(w) * k * R * .86); return skin(p, eye.out.clone().negate(), R * 3) })
    out.line(rim(2.0, .3, 2.6), R * .5, R * .12, {from: .45, to: .45})                                              // the bone above the eye
    out.line([cheek(ey + e * .9, ez - e * 2.3), cheek(ey - e * .2, ez - e * 3)], R * 1.5, -R * .3 * calm, {from: 0, to: 0})   // temple
    out.line([cheek(ey - e * 1.0, ez + e * 1.75), cheek(ey - e * 2.2, ez + e * 3.0)], R * .6, -R * .16 * calm, {from: 0, to: 0}) // where tears run
    for (const [k, a, b, h] of [[1.62, .5, 2.75, .085], [1.92, .9, 2.4, .05], [1.55, -2.6, -.55, .07], [1.85, -2.4, -.7, .055], [2.2, -2.1, -.9, .04]]) out.line(rim(k, a + r.range(-.1, .1), b + r.range(-.1, .1)), Math.max(cell * .4, R * .1), -R * h * (soft ? 1 : .5), {fold: true})
    for (let i = 0; i < 4; i++) { const a = Math.PI + r.range(-.12, .12) + (i - 1.5) * .3, k = r.range(1.45, 1.6); out.line([0, .5, 1].map(u => { const w = a + .1 * u, m = lerp(k, k + r.range(.6, 1.1), u); return skin(eye.p.clone().addScaledVector(eye.along, Math.cos(w) * m * R).addScaledVector(eye.up, Math.sin(w) * m * R), eye.out.clone().negate(), R * 3) }), R * .09, -R * .05 * (soft ? 1 : .4), {fold: true}) } // crow's feet
    const crest = -.05 - sn * .02
    out.line([cheek(ey - e * 2.1, ez - .3 * hs), cheek(ey - e * 2.0, ez - .08), cheek(ey - e * 2.0, ez + .05), cheek(lerp(ey - e * 2, crest, .6), lerp(ez, .7, .5)), cheek(crest, .68)], L * .036, L * .011)  // cheek bone, from the ear to the nose
    out.line([cheek(ey - e * 3.4, ez + .06), cheek(lerp(-.05 - sn * .2, ey - e * 3.4, .4), lerp(ez, .7, .55)), cheek(-.06 - sn * .12, .7)], L * .05, -L * .011)                                                 // hollow below it
    out.line([cheek(ey - e * 3.0, ez - .0), cheek(-hs * .22, ez + .045), cheek(-hs * .38, ez + .02)], L * .034, -L * .006)                                                                          // front edge of the jaw muscle
    out.line([cheek(-hs * .1, .02), cheek(-hs * .3, .06), cheek(-hs * .42, .16)], L * .04, L * .008)                                                                                               // its back edge
    out.dot(crown(0, ez + .02), L * .055, -L * .013); out.line([crown(hs * .06, ez + .08), crown(sn * .16, .6), crown(sn * .17, .78)], L * .024, L * .007)                                        // hollow of the brow, nose bones
    out.line([crown(0, ez + .16), crown(0, .62), crown(0, .8)], L * .022, -L * .005)
  }
  out.line([under(0, .2), under(0, .42), under(0, .62)], L * .05, -L * .02)                       // between the branches of the jaw
  if (!head.beak) {
    const g = head.gape, my = z => mouthLine(z, .5), side = z => cheek(my(z), z)
    const c = side(g + .015), fine = Math.max(L * .0125, 0); if (c) { // the corner of the mouth: a pit, and the skin that bunches behind it
      out.dot(c, L * .017, -L * .016); out.line([cheek(my(g) + .045, g + .05), cheek(my(g) + .03, g - .015), cheek(my(g) - .02, g - .035), cheek(my(g) - .06, g - .005)], fine, -L * .006, {fold: true, from: .4, to: .4})
      out.line([cheek(my(g) + .075, g + .04), cheek(my(g) + .045, g - .04), cheek(my(g) - .03, g - .07), cheek(my(g) - .085, g - .02)], fine * 1.1, -L * .0035, {fold: true, from: .45, to: .45})
    }
    if (nostril && head.face !== 'bill') { // the wing of the nostril and the wrinkles behind it
      const ny = nostril[1], nz = nostril[2], w = nostril[0], near = (y, z) => cheek(y, z)
      out.line([near(ny + sn * .22, nz - .06), near(ny + sn * .12, nz - .11), near(ny - sn * .1, nz - .12)], L * .016, -L * .009)
      for (let i = 0; i < 6; i++) { const z = nz - .14 - i * .03 + r.range(-.014, .014), y0 = ny + sn * r.range(-.1, .32), y1 = my(z) + r.range(.012, .06), b = r.range(-.02, .02); out.line([near(y0, z + r.range(.005, .035)), near(lerp(y0, y1, .5), z - .012 + b), near(y1, z + r.range(-.01, .03))], L * r.range(.0075, .011), -L * r.range(.0016, .0042) * (soft ? 1 : .4), {fold: true, from: r.range(.2, .5), to: r.range(.2, .5)}) }
      for (let i = 0; i < 4; i++) { const z = .87 - i * .042 + r.range(-.01, .01), a = sn * r.range(.2, .42); out.line([crown(0, z), crown(a * .5, z - r.range(.0, .012)), crown(a, z + r.range(-.008, .012))], L * .009, -L * r.range(.0012, .003) * (soft ? 1 : .4), {fold: true, from: 0, to: .7}) }
      void w; void back
    }
    // Upright creases in the lips.
    for (let i = 0; i < 9; i++) { const z = lerp(Math.max(.77, g + .06), .95, (i + r.range(.1, .9)) / 9), s = i & 1 ? 1 : -1; out.line([cheek(my(z) + s * .012, z), cheek(my(z) + s * r.range(.03, .048), z + r.range(-.01, .01))], L * .0075, -L * .0032, {from: 0, to: .6}) }
  }
  return out.done()
}
