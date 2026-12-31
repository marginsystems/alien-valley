// How the pod stands on rough ground: its body stays level, each leg slides out as far as the ground needs, and the
// ramp turns about the sill until its toe lies on the ground.
import {HULL, LEG, LEGS, RAMP} from './plan.js'

export function stand(ground, {x, z, heading = 0}) {
  const s = Math.sin(heading), c = Math.cos(heading)
  const wx = (a, b) => x + a * c + b * s, wz = (a, b) => z - a * s + b * c
  const at = (a, b) => ground.height(wx(a, b), wz(a, b))
  // The highest ground under a pad carries it.
  const under = (a, b, r) => { let h = at(a, b); for (let i = 0; i < 8; i++) h = Math.max(h, at(a + r * Math.sin(i * .7854), b + r * Math.cos(i * .7854)) - .03); return h }
  const {top, foot} = LEG, fall = top.y - foot.y, sx = (foot.x - top.x) / fall, sz = (foot.z - top.z) / fall
  let most = -Infinity, belly = -Infinity
  for (const [i, k] of LEGS) most = Math.max(most, under(i * foot.x, k * foot.z, LEG.pad * .7))
  let mean = 0; for (const [i, k] of LEGS) mean += under(i * foot.x, k * foot.z, LEG.pad * .7) / 4
  for (let i = -6; i <= 6; i++) for (let k = -6; k <= 6; k++) belly = Math.max(belly, at(i * HULL.half / 6, k * HULL.deep / 6))
  // As low as it may sit: no leg pushed in further than it can go, and air under the belly.
  const y = Math.max(mean, most - LEG.in, belly - .26)
  const legs = LEGS.map(([i, k]) => {
    let fy = foot.y, fx = i * foot.x, fz = k * foot.z
    for (let n = 0; n < 8; n++) { const h = under(fx, fz, LEG.pad * .7) - y + LEG.ball; fy = Math.min(foot.y + LEG.in, Math.max(foot.y - LEG.out, h)); fx = i * (top.x + sx * (top.y - fy)); fz = k * (top.z + sz * (top.y - fy)) }
    const n = {x: 0, y: 1, z: 0}, r = LEG.pad; // the pad lies on what is under it
    const gx = (at(fx + r, fz) - at(fx - r, fz)) / (2 * r), gz = (at(fx, fz + r) - at(fx, fz - r)) / (2 * r), m = Math.min(1, .38 / Math.max(1e-6, Math.hypot(gx, gz))), l = 1 / Math.hypot(gx * m, gz * m, 1)
    n.x = -gx * m * l; n.y = l; n.z = -gz * m * l
    return {x: fx, y: fy, z: fz, side: i, end: k, normal: n, slide: foot.y - fy, gap: under(fx, fz, r * .7) - y + LEG.ball - fy}
  })
  // The toe comes down on the highest point under it.
  let lean = 0
  for (let n = 0; n < 24; n++) {
    let need = -1
    for (const u of [.8, .9, 1]) { const zz = RAMP.sill.z + Math.cos(lean) * RAMP.long * u; let h = -Infinity; for (let i = -3; i <= 3; i++) h = Math.max(h, at(i * RAMP.half / 3, zz)); need = Math.max(need, (h - y - RAMP.sill.y + .012) / (RAMP.long * u)) }
    const a = Math.asin(Math.max(-.62, Math.min(.05, need))); lean += (a - lean) * .6
  }
  return {x, z, y, heading, legs, ramp: {lean, end: RAMP.sill.z + Math.cos(lean) * RAMP.long, toe: RAMP.sill.y + Math.sin(lean) * RAMP.long}, at,
    out: p => ({x: wx(p.x, p.z), y: y + (p.y ?? 0), z: wz(p.x, p.z)}),
    local(p, o = {}) { const dx = p.x - x, dz = p.z - z; o.x = dx * c - dz * s; o.z = dx * s + dz * c; o.y = (p.y ?? y) - y; return o }}
}
