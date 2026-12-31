// Flesh on the bones. Muscles are round cones and ellipsoids that melt into one another, and the skin is the
// surface of that field. One closed skin, finer at the head and the feet, with its own shading data and weights.
import {Vector3, CatmullRomCurve3} from 'three'
import {seeded, clamp, lerp, smooth} from './random.js'
import {relief} from './relief.js'

const KEY = 14 // numbers per shape

export function sculpt(plan, walker, rig) {
  const H = plan.height, D = plan.depth, W = plan.width / 2, r = seeded(plan.seed ^ 0x77aa), head = plan.head, L = head.length
  const upright = plan.stance === 'upright', column = plan.stance === 'column', sprawl = plan.stance === 'sprawl', arch = plan.stance === 'arch'
  const shapes = [], info = [], near1 = sx => sx < 1 ? 2 * sx / (1 + sx) : 1 // a flattened shape is nearer than its field says
  // kind 0: round cone a -> b, radii ra rb, squeezed sideways by sx. kind 1: ellipsoid. kind 2: trunk. kind 3: a chain of points.
  const cone = (a, b, ra, rb, k = .5, o = {}) => { shapes.push([0, a.x, a.y, a.z, b.x, b.y, b.z, ra, rb, k * Math.min(ra, rb) * 2, o.sx ?? 1, near1(o.sx ?? 1), 0, 0]); info.push(o) }
  const egg = (c, rx, ry, rz, k = .5, o = {}) => { shapes.push([1, c.x, c.y, c.z, rx, ry, rz, 0, 0, k * Math.min(rx, ry, rz) * 2, o.tilt ?? 0, 1, 0, 0]); info.push(o) }
  const chains = [], chain = (points, radii, k, o = {}) => { { const w = points.map((p, i) => points[Math.min(points.length - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize()); chains.push({n: points.length, p: Float32Array.from(points.flatMap(p => [p.x, p.y, p.z])), w: Float32Array.from(w.flatMap(p => [p.x, p.y, p.z])), r: Float32Array.from(radii), sx: o.sx ?? 1}) }; shapes.push([3, chains.length - 1, 0, 0, 0, 0, 0, 0, 0, k, 0, near1(o.sx ?? 1), 0, 0]); info.push(o) }
  // A smooth way through a few joints.
  const round = (points, m) => { const c = new CatmullRomCurve3(points, false, 'centripetal'); return Array.from({length: m + 1}, (_, i) => c.getPoint(i / m)) }
  const at = (x, y, z) => new Vector3(x, y, z), mix = (a, b, t) => a.clone().lerp(b, t), off = (p, x, y, z) => at(p.x + x, p.y + y, p.z + z)

  // ---- trunk ----
  const spine = walker.spine.map(s => s.p), z0 = spine[0].z, z1 = spine[spine.length - 1].z, first = walker.girdles[0], last = walker.girdles[walker.girdles.length - 1]
  const tailR = Math.max(plan.tail.thick / 2, D * .07), neckR = plan.neck.thick * .62
  const lean = plan.agile && plan.stout < .45
  let marks
  if (plan.pairs === 1) {
    const f = z1, b = z0
    marks = [[b, tailR * .95, tailR * 1.05, tailR * .85], [lerp(b, 0, .5), D * .2, D * .34, W * .62], [0, D * .26, D * .46, W * .92], [f * .38, D * .25, D * .6, W * 1.0], [f * .66, D * .24, D * .66, W * .92], [f * .87, D * .2, D * .46, W * .68], [f, neckR * .85, neckR * 1.05, neckR * .72]]
  } else {
    const zh = first.z, zf = last.z, d = zf - zh
    marks = [[z0, tailR * .95, tailR * 1.1, tailR * .85], [lerp(z0, zh, .5), D * .2, D * .4, W * .66], [zh, D * .25, D * (column ? .7 : lean ? .5 : sprawl ? .43 : arch ? .48 : .62), W * .94]]
    const belly = column ? .74 : lean ? .56 : sprawl ? .42 : arch ? .5 : lerp(.66, .78, plan.stout)
    for (let i = 1; i <= 3; i++) { const t = i / 4; const legs4 = !sprawl && !arch, k = i - 1; marks.push([zh + d * t, D * (legs4 ? [.24, .232, .268][k] : lerp(.25, .27, t)), D * (legs4 ? belly + (lean ? [-.03, .08, .16] : column ? [.0, .06, .06] : [-.07, .055, .065])[k] : belly + (sprawl ? [.02, .1, .07][k] : .05 * t)), W * (sprawl ? [.98, 1.16, 1.08][k] : legs4 ? [.93, 1.05, 1.0][k] : lerp(1.02, .98, t)) * (lean ? .93 : 1)]) }
    marks.push([zf, D * (sprawl || arch ? .29 : .31), D * (sprawl || arch ? .46 : lean ? .74 : .78), W * (sprawl || arch ? .95 : .9)], [lerp(zf, z1, .5), D * .25, D * (sprawl || arch ? .42 : .68), W * (upright || column ? .78 : .88)], [z1, neckR * 1.05, neckR * 1.5, neckR * .92])
  }
  const N = 96, table = new Float32Array((N + 1) * 4)
  for (let i = 0; i <= N; i++) {
    const z = lerp(z0, z1, i / N); let k = 0; while (k < marks.length - 2 && z > marks[k + 1][0]) k++
    const a = marks[k], b = marks[k + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1)
    // Smooth through the marks without overshoot.
    const slope = (m, j) => { const p = marks[m - 1], q = marks[m], n = marks[m + 1]; if (!p || !n) return 0; const u = (q[j] - p[j]) / (q[0] - p[0]), v = (n[j] - q[j]) / (n[0] - q[0]); return u * v <= 0 ? 0 : 2 * u * v / (u + v) }
    const h = b[0] - a[0], t2 = t * t, t3 = t2 * t, y = k < marks.length ? 0 : 0
    for (let j = 1; j <= 3; j++) table[i * 4 + j] = a[j] * (2 * t3 - 3 * t2 + 1) + slope(k, j) * h * (t3 - 2 * t2 + t) + b[j] * (3 * t2 - 2 * t3) + slope(k + 1, j) * h * (t3 - t2) + y
    let s = 0; while (s < spine.length - 2 && z > spine[s + 1].z) s++
    table[i * 4] = lerp(spine[s].y, spine[s + 1].y, (z - spine[s].z) / (spine[s + 1].z - spine[s].z))
  }
  shapes.push([2, 0, 0, 0, 0, 0, 0, 0, 0, D * .3, 0, 1, 0, 0]); info.push({body: true})

  // ---- legs, left side only: the right side is its mirror ----
  const claws = [], toes = [], legs = walker.legs.filter(l => l.side > 0)
  for (const l of legs) {
    const g = l.g, {hip, knee, ankle, ball, tip} = l, T = g.thigh, S = g.shank, B = g.bony, [a, b] = g.bone, id = {leg: walker.legs.indexOf(l)}
    const spineY = g.p.y, o = {...id, limb: true}
    if (upright || column) {
      const fat = column ? 1.05 : 1, inn = hip.x * .8
      if (g.kind === 'hind') {
        const mid = plan.pairs > 2 && l.g !== walker.girdles[0], rump = at(inn * .95, Math.min(spineY - D * .02, spineY + D * .2 - T * (mid ? 1.5 : 1.3)), hip.z - D * .1), sit = at(inn * .95, hip.y + D * .02, hip.z - a * (column ? .3 : .42))
        cone(off(hip, -hip.x * .08, D * .06, 0), knee, T * (column ? 1.36 : 1.6), S * (column ? 1.1 : 1.2 * fat), .8, o)            // thigh
        cone(rump, mix(hip, knee, .55), T * 1.45, T * 1.1, .7, o)                                        // glutes
        cone(sit, off(mix(knee, ankle, .16), 0, 0, -S * .55), T * 1.15 * fat, S * .62, .7, o)             // hamstrings, down to the back of the shin
        cone(off(hip, 0, 0, a * .22), off(knee, 0, S * .25, S * .3), T * 1.0, S * .72, .6, o)             // front of the thigh
        cone(off(knee, -hip.x * .1, T * .5, T * .1), at(inn * .9, spineY - D * .42, hip.z + D * .5), T * .62, T * .5, 1.3, o)   // the fold from the knee to the belly
        cone(knee, ankle, S * 1.06, B * (column ? 1.02 : .86), .5, o)                                                     // shin
        cone(off(mix(knee, ankle, .08), 0, 0, -S * .45), off(mix(knee, ankle, .58), 0, 0, -B * .42), S * .84, B * .72, .7, o) // calf
        cone(off(mix(knee, ankle, .5), 0, 0, -B * .5), off(ankle, 0, B * .1, -B * .62), B * .5, B * .62, .6, o)              // tendon and heel
        egg(off(knee, 0, 0, S * .42), S * .72, S * .82, S * .62, .5, o)                                   // kneecap
      } else {
        const blade = at(inn * .92, spineY + D * .12, hip.z - D * .16)
        cone(blade, off(hip, 0, 0, T * .2), T * 1.15, T * 1.4 * fat, .8, o)                               // shoulder blade
        cone(off(hip, 0, 0, T * .15), knee, T * 1.42 * fat, S * 1.12 * fat, .55, o)                       // upper arm
        cone(off(blade, 0, -D * .2, -D * .16), off(knee, 0, S * .15, -S * .15), T * 1.08, S * .86, .9, o)  // triceps
        cone(knee, ankle, S * 1.02, B * (column ? .98 : .84), .5, o)                                                       // forearm
        cone(off(mix(knee, ankle, .06), 0, 0, S * .3), off(mix(knee, ankle, .5), 0, 0, B * .2), S * .82, B * .7, .7, o)
        cone(at(hip.x * .25, hip.y - D * .1, hip.z + T * .8), off(hip, -hip.x * .1, -T * .4, T * .5), T * 1.05, T * 1.0, .8, o) // breast
        if (!column) egg(off(ankle, 0, 0, B * .1), B * .92, B * 1.25, B * .86, .25, o)                                                    // wrist
      }
      if (column) cone(ankle, off(ball, 0, 0, -B * .1), B * .9, B * .86, .15, o)
      else chain([0, .22, .5, .78, 1].map(t => off(mix(ankle, ball, t), 0, 0, -B * .1 * t)), [.8, .76, .72, .76, .86].map(q => B * q), B * .55, {...o, sx: .86}) // deeper than wide, and thinnest in the middle
      if (!column) egg(off(ball, 0, g.sole * .1, 0), B * 1.0, B * .95, B * 1.05, .35, o)
    } else if (sprawl) {
      const root = at(hip.x * .45, hip.y + T * .1, hip.z)
      cone(root, hip, T * 1.35, T * 1.25, .8, o); cone(hip, knee, T * 1.2, S * 1.0, .6, o)
      cone(off(hip, 0, 0, -T * .5), off(mix(hip, knee, .7), 0, 0, -S * .3), T * .85, S * .7, .7, o)
      cone(knee, ankle, S * 1.02, B * .95, .5, o); cone(off(mix(knee, ankle, .1), S * .1, 0, -S * .25), mix(knee, ankle, .6), S * .75, B * .7, .7, o)
      cone(ankle, ball, B * .95, B * .85, .6, o); egg(off(ball, 0, 0, 0), B * 1.15, g.sole * 1.05, B * 1.15, .6, o)
    } else {
      const root = at(hip.x * .35, hip.y + T * .05, hip.z * .9)
      cone(root, hip, T * 1.3, T * 1.25, .8, o)
      const bow = (p, q, k) => { const m = mix(p, q, .5), d = q.clone().sub(p); return m.addScaledVector(at(-d.y * Math.sign(d.x || 1), Math.abs(d.x), 0).normalize(), d.length() * k) }
      chain(round([hip, bow(hip, knee, .05), knee], 8), Array.from({length: 9}, (_, i) => lerp(T * 1.12, S * .8, i / 8) * (1 + .16 * Math.sin(i / 8 * Math.PI))), T * .5, o); egg(knee, S * 1.02, S * 1.02, S * 1.02, .6, o)
      chain(round([knee, bow(knee, ankle, .045), ankle], 8), Array.from({length: 9}, (_, i) => lerp(S * .84, B * .82, i / 8) * (1 + .13 * Math.sin(i / 8 * Math.PI))), S * .5, o); egg(ankle, B * 1.05, B * 1.05, B * 1.05, .6, o)
      cone(ankle, mix(ball, ankle, .3), B * .84, g.sole * 1.15, .5, o)
    }
    // Toes. They fan out, press flat and end in claws, or there is one hoof.
    const fwd = tip.clone().sub(ball).setY(0).normalize(), out = at(fwd.z, 0, -fwd.x), long = g.toe, toe = {...o, toe: true}
    if (arch) claws.push({points: [mix(ball, ankle, .36), off(mix(ball, ankle, .15), fwd.x * g.sole * .35, 0, fwd.z * g.sole * .35), at(ball.x + fwd.x * g.sole * .1, 0, ball.z + fwd.z * g.sole * .1)], r: g.sole * 1.18, leg: id.leg, seg: 2})
    else if (g.hoof) {
      // A cloven hoof: two horn shoes, parts of their own, below a pastern with its two small claws behind.
      const top1 = Math.max(g.sole * 1.5, B * 1.5), y = q => at(ball.x + fwd.x * long * q[0], q[1], ball.z + fwd.z * long * q[0])
      cone(off(ball, 0, top1 * .95, 0), y([.13, top1 * .8]), B * .92, B * .86, .6, toe)
      for (const e of [-1, 1]) {
        const o1 = p => p.addScaledVector(out, e * B * .47); egg(o1(y([-.26, top1 * .95])), B * .3, B * .36, B * .3, .3, toe)
        claws.push({points: [o1(y([.08, top1 * .98])), o1(y([.24, top1 * .5])), o1(y([.36, 0]))], r: B * .74, leg: id.leg, seg: 3, nail: true, side: out.clone()})
      }
    } else if (column) {
      // A pad under a pillar, and a row of nails round its front.
      const R = B * 1.04, cx = ball.x + fwd.x * R * .12, cz = ball.z + fwd.z * R * .12
      cone(at(cx, g.sole * 1.6, cz), at(cx + fwd.x * R * .06, R * .8, cz + fwd.z * R * .06), R * .84, R * .98, .15, {...toe, floor: true})
      for (let i = 0; i < g.toes; i++) { const q = (i - (g.toes - 1) / 2) * .5, d = fwd.clone().multiplyScalar(Math.cos(q)).addScaledVector(out, Math.sin(q)), w = R * (g.toes > 4 ? .19 : .23); const px = cx + fwd.x * R * .06, pz = cz + fwd.z * R * .06, s = q => at(px + d.x * R * q[0], R * q[1], pz + d.z * R * q[0]); egg(s([.93, .36]), w * 1.12, R * .36, w * 1.05, .35, toe); claws.push({points: [s([.93, .58]), s([1.04, .36]), s([1.11, .04])], r: w * 1.0, leg: id.leg, seg: 3, nail: true, side: out.clone()}) }
    } else {
      const n = g.toes, wide = sprawl ? .62 : n === 2 ? .3 : .42, thin = g.sole * (n > 3 ? .8 : .95)
      cone(off(ball, 0, g.sole * .25, 0), at(ball.x + fwd.x * long * .3, g.sole * .82, ball.z + fwd.z * long * .3), B * .92, B * .82, .7, toe)
      for (let i = 0; i < n; i++) {
        const q = n === 1 ? 0 : (i / (n - 1) - .5) * 2 * wide, d = fwd.clone().multiplyScalar(Math.cos(q)).addScaledVector(out, Math.sin(q)), m = long * (1 - Math.abs(q) * .28), s = B * .42 * Math.sign(q || 1) * (n === 1 ? 0 : Math.abs(q) / wide)
        const p0 = at(ball.x + out.x * s, g.sole * .6, ball.z + out.z * s), p1 = at(p0.x + d.x * m * .55, thin * .98, p0.z + d.z * m * .55), p2 = at(p0.x + d.x * m * .94, thin * .74, p0.z + d.z * m * .94)
        cone(p0, p1, thin * .84, thin * .84, .28, toe); cone(p1, p2, thin * .84, thin * .7, .4, toe)
        egg(off(p1, 0, thin * .12, 0), thin * .92, thin * .96, thin * .98, .3, toe) // knuckle
        cone(at(p2.x - d.x * thin * .55, thin * 1.0, p2.z - d.z * thin * .55), at(p2.x + d.x * thin * .22, thin * .98, p2.z + d.z * thin * .22), thin * .72, thin * .7, .4, toe) // the skin the claw grows from
        if (i) { const e = q - wide / Math.max(1, n - 1), h = fwd.clone().multiplyScalar(Math.cos(e)).addScaledVector(out, Math.sin(e)); toes.push([at(ball.x + h.x * long * .12, 0, ball.z + h.z * long * .12), at(ball.x + h.x * long * .85, 0, ball.z + h.z * long * .85), thin * .42, thin * .42]) }
        const c = thin * (sprawl ? 1.9 : 1.55); claws.push({points: [at(p2.x - d.x * thin * .2, thin * .9, p2.z - d.z * thin * .2), at(p2.x + d.x * c * .62, thin * .98, p2.z + d.z * c * .62), at(p2.x + d.x * c * 1.25, thin * .12, p2.z + d.z * c * 1.25)], r: thin * .62, leg: id.leg, seg: 3})
      }
    }
  }

  // ---- neck ----
  const neck = walker.neck, n = plan.neck.n, H0 = walker.head.base, dir = walker.head.dir.clone(), up = walker.head.up.clone()
  const skullR = L * head.skull * .5, neckEnd = Math.min(neckR * .82, skullR * .92)
  const way = round([spine[spine.length - 2].clone().lerp(neck[0], .5), ...neck.map(p => p.clone())], n * 4), thickAt = t => lerp(neckR * (sprawl || arch ? 1.05 : 1.32), neckEnd, Math.pow(clamp(t, 0, 1), .6) * smooth(-.06, .34, t))
  chain(way, way.map((p, i) => thickAt((i / way.length - .12) / .88)), neckR * .7, {neck: true, sx: .8})
  // Muscle along the nape and the throat.
  chain(way.map((p, i) => { const q = way[Math.min(way.length - 1, i + 1)].clone().sub(way[Math.max(0, i - 1)]).normalize(); return p.clone().add(at(0, q.z, -q.y).multiplyScalar(thickAt(i / way.length) * .42)) }), way.map((p, i) => thickAt(i / way.length) * lerp(.78, .7, i / way.length)), neckR * .5, {neck: true, sx: .72})
  if (plan.extras.dewlap && !arch) { const m = plan.extras.dewlap * D; for (let i = 0; i < n; i++) cone(off(neck[i], 0, -neckR * (.8 - i / n * .3) - m * .25, neckR * .2), off(neck[i + 1], 0, -neckR * .62 - m * lerp(.3, .1, (i + 1) / n), 0), m * .42, m * .34, 1, {neck: true, sx: .42, soft: true}) }

  // ---- head, in its own frame: x left, y up, z to the nose, all in lengths of the head ----
  const P = (x, y, z) => at(0, 0, 0).copy(H0).addScaledVector(up, y * L).addScaledVector(dir, z * L).setX(x * L)
  const hs = head.skull, hb = head.broad, sn = head.snout, sw = head.snoutWide / head.snout, face = {head: true}, long = upright || column
  const gapeAt = head.gape, pr = head.profile, bill = head.face === 'bill', broad = head.face === 'broad'
  const top = z => lerp(hs * .1, -.04, smooth(.2, .9, z)) + pr * Math.sin(Math.PI * clamp((z - .3) / .62, 0, 1))     // bridge of the nose
  cone(P(0, .0, .06), P(0, hs * .08, .3), L * hs * .48, L * hs * .45, .5, {...face, sx: hb / hs})                       // skull
  {
    const z = [.26, .4, .55, .7, .82, .93], end = sn * .5, rad = q => lerp(hs * .4, end, smooth(.2, .82, q)) * (q > .85 ? .8 : 1)
    const wide = q => lerp(hb / hs, sw, smooth(.3, .72, q)); void wide
    chain(z.map(q => P(0, top(q) - rad(q) * .12, q)), z.map(q => L * rad(q)), L * hs * .3, {...face, sx: clamp(sw * .82, .55, 1)})
    if (sw > 1) for (const e of [.5, 1]) cone(P(0, -.0, .42), P(end * (sw - 1) * e, top(.86) - end * .15, bill ? .9 : .84), L * hs * .3, L * end * .92, .8, face) // broad mouths
  }
  if (!bill) { egg(P(0, top(.9) - sn * .12, .9), L * sn * .44 * Math.max(1, sw * .92), L * sn * .36, L * .085, .6, face) }  // nose pad
  chain([P(0, -hs * .36, .1), P(0, -hs * .36, .34), P(0, -.05 - sn * .46, .6), P(0, -.05 - sn * .42, .84)], [L * hs * .19, L * hs * .17, L * sn * .25, L * sn * .2], L * hs * .2, {...face, jaw: true, sx: clamp(hb / hs * 1.1, .8, 1)})
  if (sw > 1.2) cone(P(hb * .22, -hs * .34, .3), P(sn * .5 * (sw - .8), -.05 - sn * .4, .82), L * hs * .15, L * sn * .2, .8, {...face, jaw: true})
  cone(P(hb * .3, -hs * .16, .1), P(hb * .29, -hs * .3, .36), L * hs * .22, L * hs * .14, .7, face)                      // jaw muscle
  cone(P(hb * .24, -hs * .16, .28), P(sn * Math.min(sw, 1.2) * .2, -.045, Math.min(.72, gapeAt + .06)), L * hs * .24, L * sn * .3, 1, face)  // cheek
  cone(P(hb * .34, hs * .0, .22), P(sn * sw * .34, top(.7) - sn * .22, .68), L * hs * .11, L * sn * .13, .7, face)        // cheekbone
  cone(P(hb * .3, hs * .28, head.eyeAt - .13), P(hb * .23 + sn * sw * .07, hs * .23 + pr * .3, head.eyeAt + .15), L * lerp(.035, .06, head.brow), L * .022, 1.1, face) // brow
  if (head.beak) { cone(P(0, top(.7) - sn * .2, .7), P(0, -.1, 1.02), L * sn * .5, L * sn * .1, .35, {...face, sx: .7, horn: true}); if (sw > 1) for (const e of [.5, 1]) cone(P(0, top(.7) - sn * .2, .7), P(sn * .5 * (sw - 1) * e, -.08, .95), L * sn * .46, L * sn * .22, .4, {...face, horn: true}) }

  const x = plan.extras
  if (x.horns === 'crest') { // a casque: a keel that rises from the nose and leans back
    const t = clamp(x.hornLength / L, .35, .8), keel = [[.6, hs * .16 + pr], [.38, hs * .42 + t * .1], [.14, hs * .46 + t * .3], [-.1 - t * .12, hs * .42 + t * .46], [-.26 - t * .28, hs * .3 + t * .52]], foot = [[.6, hs * .1 + pr], [.38, hs * .3], [.16, hs * .36], [.02, hs * .3], [-.06, hs * .2]], R = [.03, .1, .15, .12, .045]
    for (const u of [0, .34, .67, 1]) chain(keel.map((k, i) => P(0, lerp(foot[i][1], k[1], u), lerp(foot[i][0], k[0], u))), R.map(v => L * v * lerp(1.1, 1, u)), L * .09, {...face, sx: lerp(.5, .3, u)})
  }
  // Horns and ears grow out of the skull: bone and skin rise around them.
  const sleeve = (a, b, ra, rb, k = .7) => cone(a, b, L * ra, L * rb, k, face), hl = x.hornLength / L
  if (x.horns === 'swept') { const q = seeded(plan.seed ^ 0x1234); for (let k = 0; k < x.hornPairs; k++) { const s = 1 - k * .35, y = q.range(.1, .7), o = q.range(.15, .5), a = P(hb * .2, hs * .28, .2 - k * .1), b = P(hb * .34 + hl * o * .35 * s, hs * .5 + hl * .28 * s, .1 - k * .12 - hl * .12); void y; sleeve(a, mix(a, b, .52), .088 * s, .07 * s) } }
  if (x.horns === 'brow') { const a = P(hb * .3, hs * .2, .36), b = P(hb * .42, hs * .52, .37); sleeve(a, mix(a, b, .5), .07, .052) }
  if (x.horns === 'nose') { const a = P(0, .02, .74), b = P(0, .12 + hl * .3, .77); sleeve(a, mix(a, b, .62), .1, .078) }
  if (x.ears) { const e = x.ears, a = P(hb * .26, hs * .2, .1), b = P(hb * .4, hs * .31, .1); sleeve(a, b, e * .22, e * .115, 1.2) }
  // On two legs the body is thin behind the hips: there (i counts from the tail) the knobs follow it down.
  if (x.ridge === 'knobs') { const zs = z0 + D * .2, n = Math.round(clamp((z1 - zs) / (D * .16), 6, 18)); for (let i = 0; i < n; i++) for (const row of [0, 1, 2]) { const z = lerp(zs, z1 - D * .1, (i + (row & 1) * .5) / n), a = [.0, .55, 1.0][row], k = clamp(Math.round((z - z0) / (z1 - z0) * N), 0, N) * 4, slim = plan.pairs === 1 && i < n * .5; let s = 0; while (s < spine.length - 2 && z > spine[s + 1].z) s++; const cy = lerp(spine[s].y, spine[s + 1].y, (z - spine[s].z) / (spine[s + 1].z - spine[s].z)), m = D * lerp(.05, .035, row / 2) * r.range(.8, 1.2); egg(at(Math.sin(a) * (slim ? Math.min(W * .82, table[k + 3] * .82) : W * .82), cy + Math.cos(a) * (slim ? Math.min(D * .255, table[k + 1]) : D * .255), z), m, m * .8, m * 1.35, .35, {knob: true}) } }

  // ---- tail ----
  const tail = walker.tail
  if (plan.tail.n) {
    // The field rounds the midline by .012 H. Even a flattened tail must
    // remain several samples wide where the rays of the fan attach.
    const tip = plan.form === 'strider' ? .026 : sprawl ? .022 : .012
    const pts = round([spine[1].clone().lerp(tail[0].p, .6), ...tail.map(q => q.p.clone())], plan.tail.n * 3), f = t => Math.max(tailR * (plan.tail.heavy ? Math.pow(1 - t, .85) * .95 + .05 : lerp(1, .42, t)), H * tip, plan.extras.club ? D * .07 * t : 0)
    chain(pts, pts.map((p, i) => f(clamp((i / (pts.length - 1) - .06) / .94, 0, 1))), tailR * .8, {tail: true, sx: plan.tail.heavy ? .82 : 1})
  }
  if (plan.extras.club && plan.tail.n) { const t = tail[plan.tail.n].p; egg(t, D * .2, D * .15, D * .24, .4, {tail: true, horn: true}); egg(off(t, D * .13, 0, 0), D * .12, D * .1, D * .13, .4, {tail: true, horn: true}) }

  // ---- the field ----
  const count = shapes.length, data = new Float32Array(count * KEY); shapes.forEach((s, i) => data.set(s, i * KEY))
  const soft = H * .012, dz = (z1 - z0) / N
  function one(i, x, y, z) {
    const o = i * KEY
    if (data[o] === 0) {
      const ax = data[o + 1], ay = data[o + 2], az = data[o + 3], bx = data[o + 4] - ax, by = data[o + 5] - ay, bz = data[o + 6] - az, px = x - ax, py = y - ay, pz = z - az
      let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t
      const sx = data[o + 10], qx = (px - bx * t) / sx, qy = py - by * t, qz = pz - bz * t, d = Math.sqrt(qx * qx + qy * qy + qz * qz) - (data[o + 7] + (data[o + 8] - data[o + 7]) * t)
      return sx < 1 ? d * lerp(1, sx, .5) : d
    }
    if (data[o] === 1) {
      const rx = data[o + 4], ry = data[o + 5], rz = data[o + 6], qx = (x - data[o + 1]) / rx, qy = (y - data[o + 2]) / ry, qz = (z - data[o + 3]) / rz
      const a = Math.sqrt(qx * qx + qy * qy + qz * qz), b = Math.sqrt(qx * qx / (rx * rx) + qy * qy / (ry * ry) + qz * qz / (rz * rz)); return a < 1e-6 ? -Math.min(rx, ry, rz) : a * (a - 1) / b
    }
    if (data[o] === 3) {
      const {n, p, w, r, sx} = chains[data[o + 1]]; let best = 1e9, own = 0
      for (let i = 0; i < n - 1; i++) {
        const q = i * 3, bx = p[q + 3] - p[q], by = p[q + 4] - p[q + 1], bz = p[q + 5] - p[q + 2], px = x - p[q], py = y - p[q + 1], pz = z - p[q + 2]
        let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t
        const qx = (px - bx * t) / sx, qy = py - by * t, qz = pz - bz * t, d = qx * qx + qy * qy + qz * qz; if (d < best) { best = d; own = i }
      }
      // Between two joints the way is measured from the planes that halve their bends, so no joint shows as a ring.
      { let q = own * 3, d0 = (x - p[q]) * w[q] + (y - p[q + 1]) * w[q + 1] + (z - p[q + 2]) * w[q + 2]
        if (d0 < 0) while (d0 < 0 && own > 0) { own--; q -= 3; d0 = (x - p[q]) * w[q] + (y - p[q + 1]) * w[q + 1] + (z - p[q + 2]) * w[q + 2] }
        else while (own < n - 2 && (p[q + 3] - x) * w[q + 3] + (p[q + 4] - y) * w[q + 4] + (p[q + 5] - z) * w[q + 5] < 0) { own++; q += 3; d0 = (x - p[q]) * w[q] + (y - p[q + 1]) * w[q + 1] + (z - p[q + 2]) * w[q + 2] }
        const d1 = (p[q + 3] - x) * w[q + 3] + (p[q + 4] - y) * w[q + 4] + (p[q + 5] - z) * w[q + 5], all1 = d0 + d1
        if (all1 > 1e-9) { let t = d0 / all1; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = (x - p[q] - (p[q + 3] - p[q]) * t) / sx, qy = y - p[q + 1] - (p[q + 4] - p[q + 1]) * t, qz = z - p[q + 2] - (p[q + 5] - p[q + 2]) * t; best = Math.sqrt(qx * qx + qy * qy + qz * qz) - (r[own] + (r[own + 1] - r[own]) * t) } else best = Math.sqrt(best) - r[own] }
      return sx < 1 ? best * (1 + sx) * .5 : best
    }
    const c = clamp(z, z0, z1), f = (c - z0) / dz, i0 = Math.min(N - 1, f | 0), t = f - i0, j = i0 * 4, k = j + 4
    const cy = table[j] + (table[k] - table[j]) * t, dy = y - cy, h = dy > 0 ? table[j + 1] + (table[k + 1] - table[j + 1]) * t : table[j + 2] + (table[k + 2] - table[j + 2]) * t, w = table[j + 3] + (table[k + 3] - table[j + 3]) * t
    // Flat flanks: a little squarer than an ellipse.
    const qx = Math.pow(Math.abs(x) / w, 2.25), qy = Math.pow(Math.abs(dy) / h, 2.1), a = Math.pow(qx + qy, 1 / 2.17), m = Math.sqrt(x * x + dy * dy), d = a < 1e-5 ? -Math.min(w, h) : m * (1 - 1 / a)
    const past = Math.abs(z - c), over = z > c ? past : past * past / (past + D * .22); return over ? Math.sqrt(Math.max(d, 0) ** 2 + over * over) + Math.min(d, 0) : d
  }
  // Details cut into the union: mouth, nostrils, lids, ribs, folds.
  const eyes = []
  const face01 = o => smooth(-.42, -.18, o[2]) * smooth(.85, .6, Math.abs(o[1])) * smooth(1.0, .7, o[0])
  const inHead = (x, y, z, o) => { const ry = y - H0.y, rz = z - H0.z; o[0] = x / L; o[1] = (ry * up.y + rz * up.z) / L; o[2] = (ry * dir.y + rz * dir.z) / L; return o }
  let lines = null // what shows through the skin, see relief.js
  let far = H * .05, wide = 2.6 // details reach no farther from the plain shape, and lids no farther from the eye (in radii)
  const crest = plan.extras.ridge === 'spines' || plan.extras.ridge === 'plates' || plan.extras.ridge === 'sail'
  const h3 = [0, 0, 0], ribs = column ? .3 : upright && !lean ? lerp(1.1, .3, plan.stout) : 1, folds = plan.skin.kind === 'hide' ? 1 : plan.skin.kind === 'smooth' ? .35 : .15
  const chestZ = plan.pairs === 1 ? z1 * .5 : lerp(first.z, last.z, .68), front = sn * Math.max(.6, sw), // The line of the mouth. In front it rises to a cleft under the nose and falls to the sides.
    mouthLine = (z, x = 1) => lerp(-hs * .33, -.05 - sn * .24, smooth(head.gape - .05, .88, z)) - .02 * smooth(.14, 0, z - head.gape) + (head.beak || bill ? 0 : (.2 * sn * Math.exp(-((x / (front * .17)) ** 2)) - .05 * sn) * smooth(.82, .96, z)), gape = head.gape
  const nostril = bill ? [sn * sw * .2, top(.86) + sn * .16, .72] : [sn * Math.max(1, sw * .92) * .25, top(.9) + sn * .02 + .02, .98]
  function detail(d, x, y, z) {
    if (d > far || d < -far) return d
    inHead(x, y, z, h3); const hx = h3[0], hy = h3[1], hz = h3[2], atHead = hz > -.15 && Math.abs(hy) < .6 && hx < .7
    if (!atHead && (d > H * .036 || d < -H * .036)) return d
    if (lines) d -= lines.at(x, y, z)
    if (atHead) {
      const e = (hy - mouthLine(hz, hx)) * lerp(.66, 1, smooth(.66, .8, hz)), tip = smooth(.8, .93, hz)
      d += L * (head.beak ? .01 : .017) * Math.exp(-((e / .011) ** 2)) * smooth(gape - .06, gape + .05, hz)      // mouth
      if (!head.beak || hz < .8) d -= L * lerp(.007, .0035, tip) * Math.exp(-(((Math.abs(e) - .026) / .018) ** 2)) * smooth(gape, gape + .12, hz) // lips
      if (!head.beak && !bill && e > 0) d += L * .011 * Math.exp(-((hx / .007) ** 2)) * smooth(.88, .96, hz) * smooth(sn * .5, sn * .3, e) // the cleft from nose to lip
      const hole = bill ? 1 : clamp(Math.sqrt(sn * sn * 26 * Math.max(1, sw * .8)), 1, 1.7), nx = hx - nostril[0], ny = hy - nostril[1] + .02, nz = hz - nostril[2] + .03, nu = nx * .86 + ny * .5, nv = ny * .86 - nx * .5, q = (bill ? nx * nx + ny * ny * 2.2 + nz * nz * .8 : (nu * nu * .75 + nv * nv * 2.6) / (hole * hole) + nz * nz * .55) / .0011
      d += L * .046 * hole * Math.exp(-q * q * .6 - q * .4) - L * .012 * Math.exp(-(((Math.sqrt(q) - 1.7) / .7) ** 2))                    // nostril and its rim
      for (const o of eyes) {
        const ex = x - o.p.x, ey = y - o.p.y, ez = z - o.p.z, s = Math.sqrt(ex * ex + ey * ey + ez * ez)
        if (s > o.r * wide) continue
        const lid = s - o.r * 1.17, k = o.r * o.blend, h = Math.max(k - Math.abs(d - lid), 0) / k; d = Math.min(d, lid) - h * h * k * .25
        // The opening is an almond that lies along the head.
        const a = (ex * o.out.x + ey * o.out.y + ez * o.out.z) / o.r, b = (ex * o.up.x + ey * o.up.y + ez * o.up.z) / o.r, c = (ex * o.along.x + ey * o.along.y + ez * o.along.z) / o.r
        const cc = Math.min(1, c * c), u = Math.sqrt(((b - .04 + c * .12) / (o.high * (1 - (c > 0 ? .42 : .3) * cc))) ** 2 + (c / (c > 0 ? 1.1 : .98)) ** 2), cut = a < -.1 ? 9 : (1 - u) * o.r * .62, kk = o.r * .1
        const g = Math.max(kk - Math.abs(d - cut), 0) / kk; if (a > -.1) d = Math.max(d, cut) + g * g * kk * .25
        if (a > 0) d -= o.r * .055 * Math.exp(-(((u - 1.17) / .13) ** 2)) // the lids have an edge
      }
    }
    const free = 1 - face01(h3)
    if (free > 0 && z > z0 && z < z1) {
      const f = clamp((z - z0) / dz, 0, N - .001), j = (f | 0) * 4, cy = table[j], dy = (y - cy) / D, flank = smooth(-.62, -.3, dy) * (1 - smooth(-.02, .2, dy)) * smooth(W * .45, W * .75, x)
      const chest = Math.exp(-(((z - chestZ) / (D * .85)) ** 2))
      if (flank > 0) d -= free * D * .0075 * ribs * chest * flank * (.5 + .5 * Math.sin((z + dy * D * .35) / (D * .085) * 2 + .7 * Math.sin(z / D * 5.3 + 1.3) + .9 * Math.sin(dy * 4.1 + z / D * 2.1))) * (.7 + .3 * Math.sin(z / D * 8.7 + dy * 3)) // ribs
      if (crest) d -= free * D * .036 * Math.exp(-((x / (D * .055)) ** 2)) * smooth(.12, .22, dy) * smooth(z0, z0 + D * .35, z) * smooth(z1, z1 - D * .3, z) // what stands on the back grows from a low ridge
      d -= free * D * .011 * Math.exp(-((x / (D * .035)) ** 2)) * smooth(.12, .22, dy) * (.55 + .45 * Math.sin(z / (D * .1) * 2)) * (plan.stout < .7 ? 1 : .5) // spine
      if (folds > .3 && !sprawl) d += free * D * .004 * folds * Math.exp(-(((z - z1 + D * .1) / (D * .3)) ** 2)) * Math.sin(z / (D * .07) + dy * 3.5) * smooth(.15, -.25, dy) // neck folds
    }
    return d
  }
  // The field is asked millions of times. So lists name a shape with the pieces of its chain that can be the nearest one there
  // (three numbers each: shape, first piece, end), and what a shape needs again and again is worked out here once.
  const kind = Uint8Array.from(shapes, s => s[0]), melt = Float64Array.from(shapes, (s, i) => data[i * KEY + 9]), C = new Float64Array(count * 11), from = new Int32Array(count + 1)
  shapes.forEach((s, i) => {
    from[i + 1] = from[i] + (kind[i] === 3 ? chains[s[1]].n - 1 : 0); if (kind[i]) return
    const o = i * KEY, ax = data[o + 1], ay = data[o + 2], az = data[o + 3], bx = data[o + 4] - ax, by = data[o + 5] - ay, bz = data[o + 6] - az, sx = data[o + 10]
    C.set([ax, ay, az, bx, by, bz, bx * bx + by * by + bz * bz, data[o + 7], data[o + 8] - data[o + 7], sx, sx < 1 ? lerp(1, sx, .5) : 1], i * 11)
  })
  const PIECE = 18, S = new Float64Array(from[count] * PIECE), flatness = new Float64Array(count)
  shapes.forEach((s, i) => {
    if (kind[i] !== 3) return
    const {n, p, w, r, sx} = chains[s[1]]; flatness[i] = sx
    for (let k = 0; k < n - 1; k++) {
      const q = k * 3, bx = p[q + 3] - p[q], by = p[q + 4] - p[q + 1], bz = p[q + 5] - p[q + 2]
      S.set([p[q], p[q + 1], p[q + 2], bx, by, bz, bx * bx + by * by + bz * bz, r[k], r[k + 1] - r[k], w[q], w[q + 1], w[q + 2], p[q + 3], p[q + 4], p[q + 5], w[q + 3], w[q + 4], w[q + 5]], (from[i] + k) * PIECE)
    }
  })
  const all = new Int32Array(count * 3); for (let i = 0; i < count; i++) { all[i * 3] = i; all[i * 3 + 1] = from[i]; all[i * 3 + 2] = from[i + 1] }
  // Distance to one shape of a list at q.
  function dist1(list, q, x, y, z) {
    const i = list[q]
    if (kind[i] === 0) {
      const o = i * 11, px = x - C[o], py = y - C[o + 1], pz = z - C[o + 2], bx = C[o + 3], by = C[o + 4], bz = C[o + 5]
      let t = (px * bx + py * by + pz * bz) / C[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t
      const sx = C[o + 9], qx = (px - bx * t) / sx, qy = py - by * t, qz = pz - bz * t, d = Math.sqrt(qx * qx + qy * qy + qz * qz) - (C[o + 7] + C[o + 8] * t)
      return sx < 1 ? d * C[o + 10] : d
    }
    if (kind[i] === 3) {
      const sx = flatness[i], first = from[i] * PIECE, end = list[q + 2] * PIECE; let best = 1e9, o = first
      for (let e = list[q + 1] * PIECE; e < end; e += PIECE) {
        const px = x - S[e], py = y - S[e + 1], pz = z - S[e + 2], bx = S[e + 3], by = S[e + 4], bz = S[e + 5]
        let t = (px * bx + py * by + pz * bz) / S[e + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t
        const qx = (px - bx * t) / sx, qy = py - by * t, qz = pz - bz * t, d = qx * qx + qy * qy + qz * qz; if (d < best) { best = d; o = e }
      }
      // From here on as in `one`: the planes that halve the bends.
      let d0 = (x - S[o]) * S[o + 9] + (y - S[o + 1]) * S[o + 10] + (z - S[o + 2]) * S[o + 11]
      if (d0 < 0) while (d0 < 0 && o > first) { o -= PIECE; d0 = (x - S[o]) * S[o + 9] + (y - S[o + 1]) * S[o + 10] + (z - S[o + 2]) * S[o + 11] }
      else { const last = (from[i + 1] - 1) * PIECE; while (o < last && (S[o + 12] - x) * S[o + 15] + (S[o + 13] - y) * S[o + 16] + (S[o + 14] - z) * S[o + 17] < 0) { o += PIECE; d0 = (x - S[o]) * S[o + 9] + (y - S[o + 1]) * S[o + 10] + (z - S[o + 2]) * S[o + 11] } }
      const all1 = d0 + ((S[o + 12] - x) * S[o + 15] + (S[o + 13] - y) * S[o + 16] + (S[o + 14] - z) * S[o + 17])
      if (all1 > 1e-9) { let t = d0 / all1; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = (x - S[o] - S[o + 3] * t) / sx, qy = y - S[o + 1] - S[o + 4] * t, qz = z - S[o + 2] - S[o + 5] * t; best = Math.sqrt(qx * qx + qy * qy + qz * qz) - (S[o + 7] + S[o + 8] * t) } else best = Math.sqrt(best) - S[o + 7]
      return sx < 1 ? best * (1 + sx) * .5 : best
    }
    return one(i, x, y, z)
  }
  // The pieces of the chain at q that can be the nearest one somewhere within R of a place. Goes into `out` at o.
  const away = new Float64Array(1024)
  function narrow(list, q, x, y, z, R, out, o) {
    const i = list[q], a = list[q + 1], b = list[q + 2]; out[o] = i; out[o + 1] = a; out[o + 2] = b
    if (kind[i] !== 3 || b - a < 3) return
    const sx = flatness[i], reach = Math.max(1, 1 / sx) * R * 2.002 + 1e-6; let top = Infinity
    for (let k = a; k < b; k++) {
      const c = k * PIECE, px = x - S[c], py = y - S[c + 1], pz = z - S[c + 2], bx = S[c + 3], by = S[c + 4], bz = S[c + 5]; let t = (px * bx + py * by + pz * bz) / S[c + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t
      const qx = (px - bx * t) / sx, qy = py - by * t, qz = pz - bz * t, d = away[k - a] = Math.sqrt(qx * qx + qy * qy + qz * qz); if (d < top) top = d
    }
    let lo = a, hi = b; while (away[lo - a] > top + reach) lo++; while (away[hi - 1 - a] > top + reach) hi--
    out[o + 1] = lo; out[o + 2] = hi
  }
  // A list for all places within R of this one, out of numbers of shapes.
  const listed = (c, x, y, z, R) => { const l = new Int32Array(c.length * 3); for (let q = 0; q < c.length; q++) narrow(all, c[q] * 3, x, y, z, R + soft, l, q * 3); return l }
  function field(x, y, z, list, m) {
    x = Math.sqrt(x * x + soft * soft) - soft * .15
    let d = 1e9
    for (let q = 0; q < m * 3; q += 3) {
      const e = dist1(list, q, x, y, z)
      if (d > 1e8) { d = e; continue }
      const k = melt[list[q]], g = k - Math.abs(d - e)
      d = (e < d ? e : d) - (g > 0 ? g * g / k * .25 : 0)
    }
    return d
  }
  // The nostrils lie in the skin: from in front of the nose (or above a bill) the way goes in until it is met.
  if (!head.beak) {
    const p = at(0, 0, 0), s = bill ? up.clone().negate() : dir.clone().negate(); p.copy(P(nostril[0], nostril[1] - .02, nostril[2] - .03)).addScaledVector(s, -L * .4); let t = 0
    for (let i = 0; i < 60; i++) { const d = field(p.x + s.x * t, p.y + s.y * t, p.z + s.z * t, all, count); if (d < L * .0015) break; t += Math.max(d * .7, L * .001); if (t > L * .9) break }
    if (t < L * .9) { const o = [0, 0, 0]; inHead(nostril[0] * L, p.y + s.y * t, p.z + s.z * t, o); nostril[1] = o[1] + .02; nostril[2] = o[2] + .03 }
  }
  const flatFeet = []; info.forEach((o, i) => { if (o.floor) flatFeet.push(i) })
  const full = (x, y, z, list = all, m = count) => { let d = detail(field(x, y, z, list, m), Math.abs(x), y, z); if (y < H * .02) d = Math.max(d, -y) * 1; return d } // soles are flat

  const cell = H * (column ? .0108 : sprawl ? .017 : arch ? .013 : .0107) * (plan.pairs > 2 ? 1.1 : 1)
  // ---- eyes, set where the skin of the bare skull is ----
  for (let e = 0; e < head.eyes; e++) {
    const rad = L * head.eye * (e ? .72 : 1), ez = head.eyeAt - e * .15 + (sprawl ? .02 : 0); let ey = hs * (long ? .2 : .26) + e * .04, t = 0
    const out = at(.93, 0, 0).addScaledVector(up, long ? .16 : .32).addScaledVector(dir, .3).normalize(), s = out.clone(), sink = rad * lerp(.64, .84, smooth(.058, .074, rad / L)); let p
    // On a narrow skull it slides down the side until both sockets have room.
    for (let tries = 0; tries < 8; tries++, ey -= hs * .055) {
      p = P(.0, ey, ez); t = L * .8; for (let i = 0; i < 80; i++) { const d = field(p.x + s.x * t, p.y + s.y * t, p.z + s.z * t, all, count); if (d < L * .002) break; t -= Math.max(d * .7, L * .001); if (t < 0) break }
      if ((t - sink) * s.x > rad * 1.3 || ey - hs * .055 < mouthLine(ez) + rad / L * 2.3) break
    }
    const c = p.clone().addScaledVector(s, Math.max(t, rad * 1.3 / s.x + sink) - sink), along = dir.clone().addScaledVector(out, -dir.dot(out)).normalize(), eUp = new Vector3().crossVectors(along, out).multiplyScalar(-1); if (eUp.y < 0) eUp.negate()
    eyes.push({p: c, r: rad, blend: lerp(1, 1.7, smooth(.06, .074, rad / L)), out, up: eUp, along, high: sprawl || arch ? .66 : .56})
  }

  if (eyes[0].r > H * .06) { far = eyes[0].r * 1.25; wide = 2.95 } // a large eye in a large head sits deeper than that
  lines = relief(plan, walker, {field: (x, y, z) => field(x, y, z, all, count), P, up, dir, eyes, nostril: head.beak ? null : nostril, mouthLine, neckR, chestZ, cell, toes})

  // ---- surface ----
  const low = at(0, 0, 0), high = at(0, 0, 0)
  low.set(0, 1e9, 1e9); high.set(-1e9, -1e9, -1e9)
  for (const c of chains) for (let i = 0; i < c.n; i++) { const [a, b, q] = c.p.subarray(i * 3, i * 3 + 3), R = c.r[i]; high.x = Math.max(high.x, a + R); low.y = Math.min(low.y, b - R); high.y = Math.max(high.y, b + R); low.z = Math.min(low.z, q - R); high.z = Math.max(high.z, q + R) }
  for (const s of shapes) { if (s[0] > 1) continue; const R = s[0] ? 0 : Math.max(s[7], s[8]) * Math.max(1, s[10])
    for (const q of s[0] ? [[s[1] - s[4], s[2] - s[5], s[3] - s[6]], [s[1] + s[4], s[2] + s[5], s[3] + s[6]]] : [[s[1], s[2], s[3]], [s[4], s[5], s[6]]]) { low.y = Math.min(low.y, q[1] - R); low.z = Math.min(low.z, q[2] - R); high.x = Math.max(high.x, q[0] + R); high.y = Math.max(high.y, q[1] + R); high.z = Math.max(high.z, q[2] + R) } }
  low.z = Math.min(low.z, z0 - D * .2); high.z = Math.max(high.z, z1); high.y = Math.max(high.y, spine[0].y + D * .5); low.y = Math.max(low.y, -.02 * H)
  low.subScalar(cell * 3); high.addScalar(cell * 3); low.x = 0; low.y = Math.max(low.y, -.03 * H)
  const boxes = []
  // The opening of the eye and the muzzle are finer than the head they sit in.
  for (const o of eyes) { const R = o.r * 2; boxes.push({above: L * .05, below: o.r * 1.6, low: at(o.p.x - R, o.p.y - R, o.p.z - R), high: at(o.p.x + R, o.p.y + R, o.p.z + R), cell: Math.max(L * .0045, o.r * (o === eyes[0] ? .082 : .1)), fine: true, inner: true}) }
  { const wide = L * Math.max(.2, sn * Math.max(1, sw) * .75 + .06), q = [P(0, -.05 - sn * .95, .74), P(0, top(.8) + sn * .75, .74), P(0, -.05 - sn * .95, 1.09), P(0, top(.8) + sn * .75, 1.09)]; boxes.push({above: L * .045, below: L * .1, low: at(0, Math.min(...q.map(v => v.y)), Math.min(...q.map(v => v.z))), high: at(wide, Math.max(...q.map(v => v.y)), Math.max(...q.map(v => v.z))), cell: L * .0062, fine: true, inner: true}) }
  { // head: one third of the cell size, a box that holds it
    const tall = x.horns === 'crest' ? .75 + clamp(x.hornLength / L, .35, .8) * .6 : .5, q = [P(0, -.42, -.12), P(0, tall, -.12 - (tall > .5 ? .5 : 0)), P(0, -.42, 1.12), P(0, tall, 1.12)], a = at(0, Math.min(...q.map(v => v.y)), Math.min(...q.map(v => v.z))), b = at(L * Math.max(.62, hb * .95), Math.max(...q.map(v => v.y)), Math.max(...q.map(v => v.z)))
    boxes.push({above: L * .05, below: L * .11, low: a, high: b, cell: L * .009, fine: true})
  }
  if (!arch) for (const l of legs) { const R = l.g.toe * (column ? 1.6 : 1.25) + l.g.bony * 1.5, c = l.ball.clone().add(l.tip).multiplyScalar(.5); boxes.push({above: H * .014, below: H * .016, low: at(c.x - R, -.03 * H, c.z - R), high: at(c.x + R, l.ball.y + l.g.bony * 1.6, c.z + R), cell: cell * (column ? .62 : sprawl ? .42 : .5), fine: true}) }
  // Boxes of neighbouring feet must not overlap.
  const mesh = {position: [], index: []}
  const inside = (b, x, y, z, m) => x < b.high.x - m && (b.low.x <= 0 || x > b.low.x + m) && y < b.high.y - m && (y > b.low.y + m || b.low.y < 0) && z > b.low.z + m && z < b.high.z - m
  function region(box) {
    const c = box.cell, sx = Math.max(0, box.low.x), centre = sx === 0, x0 = centre ? -.5 * c : sx, nx = Math.ceil((box.high.x - x0) / c) + 2, ny = Math.ceil((box.high.y - box.low.y) / c) + 2, nz = Math.ceil((box.high.z - box.low.z) / c) + 2, y0 = box.low.y, zz = box.low.z
    const above = box.above ?? H * .026, below = box.below ?? H * .036 // how far details may stand out or go in
    const val = new Float32Array(nx * ny * nz).fill(1), dist = new Float32Array(count)
    // The finer patch owns the interior. A sample can move any of its eight neighbouring
    // cell vertices, so leave one extra cell inside the border used by keep() below.
    const covers = boxes.filter(b => !box.fine || b.rank < box.rank)
    const border = b => !box.fine ? cell * 1.6 : b.inner ? c * 2.4 : b.cell
    // Coarse blocks first, then finer ones with only the shapes that reach them.
    const visit = (bx, by, bz, Q, from, m0) => {
      const half = Q * c * .5 * 1.7321, cx = Math.abs(x0 + (bx + Q / 2) * c), cy = y0 + (by + Q / 2) * c, cz = zz + (bz + Q / 2) * c
      let near = 1e9; for (let q = 0; q < m0; q++) { let d = dist1(from, q * 3, cx, cy, cz); if (d > 0) d *= data[from[q * 3] * KEY + 11]; dist[q] = d; if (d < near) near = d }
      if (near > half * 1.35 + H * .048) return
      const list = new Int32Array(m0 * 3); let m = 0; for (let q = 0; q < m0; q++) if (dist[q] < Math.max(near, -half) + half * 2.4 + data[from[q * 3] * KEY + 9]) narrow(from, q * 3, cx, cy, cz, half + soft, list, m++ * 3)
      const ex = Math.min(nx, bx + Q), ey = Math.min(ny, by + Q), ez = Math.min(nz, bz + Q), mid = field(cx, cy, cz, list, m); if (mid > half * 1.2 + above) return // nothing in here reaches the surface
      if (mid < -half * 1.35 - below) { for (let k = bz; k < ez; k++) for (let j = by; j < ey; j++) val.fill(-1, bx + nx * (j + ny * k), ex + nx * (j + ny * k)); return }
      if (Q > 6) { const h = Q / 2; for (let k = bz; k < ez; k += h) for (let j = by; j < ey; j += h) for (let i = bx; i < ex; i += h) visit(i, j, k, h, list, m); return }
      for (const b of covers) if (inside(b, cx, cy, cz, border(b) + c * (Q / 2 + 1.01))) return
      for (let k = bz; k < ez; k++) for (let j = by; j < ey; j++) {
        const y = y0 + j * c, z = zz + k * c, o = nx * (j + ny * k); if (y < H * .02) { for (let i = bx; i < ex; i++) val[o + i] = full(x0 + i * c, y, z, list, m); continue }
        for (let i = bx; i < ex; i++) { const x = x0 + i * c; val[o + i] = detail(field(x, y, z, list, m), Math.abs(x), y, z) }
      }
    }
    for (let k = 0; k < nz; k += 40) for (let j = 0; j < ny; j += 40) for (let i = 0; i < nx; i += 40) visit(i, j, k, 40, all, count)
    // Surface nets.
    const id = new Int32Array(nx * ny * nz).fill(-1), base = mesh.position.length / 3, corner = new Float32Array(8), layer = nx * ny
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0, next = 0, o = nx * (j + ny * k), now = (val[o] < 0) + (val[o + nx] < 0) + (val[o + layer] < 0) + (val[o + layer + nx] < 0); i < nx - 1; i++, o++, now = next) {
      // Four corners are new, the other four belonged to the cell before. Nearly all cells are wholly in or out.
      next = (val[o + 1] < 0) + (val[o + nx + 1] < 0) + (val[o + layer + 1] < 0) + (val[o + layer + nx + 1] < 0); if (now + next === 0 || now + next === 8) continue
      let mask = 0
      corner[0] = val[o]; corner[1] = val[o + 1]; corner[2] = val[o + nx]; corner[3] = val[o + nx + 1]; const p = o + nx * ny; corner[4] = val[p]; corner[5] = val[p + 1]; corner[6] = val[p + nx]; corner[7] = val[p + nx + 1]
      for (let q = 0; q < 8; q++) if (corner[q] < 0) mask |= 1 << q
      if (mask === 0 || mask === 255) continue
      let sX = 0, sY = 0, sZ = 0, e = 0
      const edge = (u, v) => { const a = corner[u], b = corner[v]; if (a < 0 === b < 0) return; const t = a / (a - b); sX += (u & 1) + ((v & 1) - (u & 1)) * t; sY += (u >> 1 & 1) + ((v >> 1 & 1) - (u >> 1 & 1)) * t; sZ += (u >> 2) + ((v >> 2) - (u >> 2)) * t; e++ }
      edge(0, 1); edge(2, 3); edge(4, 5); edge(6, 7); edge(0, 2); edge(1, 3); edge(4, 6); edge(5, 7); edge(0, 4); edge(1, 5); edge(2, 6); edge(3, 7)
      id[o] = mesh.position.length / 3
      mesh.position.push(centre && i === 0 ? 0 : x0 + (i + sX / e) * c, y0 + (j + sY / e) * c, zz + (k + sZ / e) * c)
    }
    const keep = (o1, o2, o3, o4) => {
      for (const v of [o1, o2, o3, o4]) { const x = mesh.position[v * 3], y = mesh.position[v * 3 + 1], z = mesh.position[v * 3 + 2]
        if (box.fine && !inside(box, x, y, z, c * .5)) return false
        for (const b of covers) if (inside(b, x, y, z, border(b))) return false }
      return true
    }
    const quad = (a, b, d, e, flip) => { const p = id[a], q = id[b], s = id[d], t = id[e]; if (p < 0 || q < 0 || s < 0 || t < 0 || !keep(p, q, s, t)) return; if (flip) mesh.index.push(p, s, q, q, s, t); else mesh.index.push(p, q, s, q, t, s) }
    const X = 1, Y = nx, Z = nx * ny
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = i + nx * (j + ny * k), v = val[o] < 0
      if (v !== val[o + X] < 0) quad(o - Y - Z, o - Z, o - Y, o, !v)
      if (v !== val[o + Y] < 0) quad(o - X - Z, o - X, o - Z, o, !v)
      if (v !== val[o + Z] < 0) quad(o - X - Y, o - Y, o - X, o, !v)
    }
    return base
  }
  boxes.forEach((b, i) => { b.rank = i }); const main = {low, high, cell}
  for (const b of [main, ...boxes]) region(b)

  // Drop unused points.
  const used = new Int32Array(mesh.position.length / 3).fill(-1); let total = 0
  for (const i of mesh.index) if (used[i] < 0) used[i] = total++
  const pos = new Float32Array(total * 3); used.forEach((v, i) => { if (v >= 0) for (let q = 0; q < 3; q++) pos[v * 3 + q] = mesh.position[i * 3 + q] })
  const index = mesh.index.map(i => used[i])
  return {pos, index, total, lines, eyes, claws, info, shapes, one, dist1, listed, field, full, all, count, data, P, table, N, dz, z0, z1, dir, up, H0, neckR, tailR, chestZ, inHead, mouthLine, nostril, flatFeet, cell, r}
}
