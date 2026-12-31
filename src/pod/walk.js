// What a body meets, seen from above: walls, desk, seat, store, rails, legs and the moving door. In the pod's frame.
import {HULL, FLOOR, ROOM, DOOR, RAMP, RAIL, LEG, MAN} from './plan.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// How far in the slab reaches at the height of a body whose feet are on the floor: the furthest its middle may stand out.
function reach(angle, r) {
  const {hinge: h, leaf: l} = DOOR, c = Math.cos(angle), s = Math.sin(angle), edge = h.y - l.drop * c - l.plug * s, head = FLOOR + MAN.tall
  if (edge > head) return Infinity
  return h.z - l.plug * c + s * clamp((h.y - l.plug * s - head) / Math.max(c, 1e-3), 0, l.drop) - r
}
// Which stretch of z the door leaves to nobody's middle, for a body as wide as `r`: {lo, hi} or null. It opens up from
// nothing before the slab comes down to a head and grows no faster than somebody can step aside, so nobody is thrown.
const HURRY = 4.3 // metres per radian of the door, about 4 m/s at its fastest
export function sweep(angle, r, feet, out = {}) {
  const {hinge: h, leaf: l} = DOOR, c = Math.cos(angle), s = Math.sin(angle)
  const inZ = h.z + l.drop * s - l.plug * c, outY = h.y - l.drop * c + l.out * s, outZ = h.z + l.drop * s + l.out * c, mid = (inZ + outZ) / 2, wide = r + Math.abs(outZ - inZ) / 2
  let lo = reach(angle, r); for (let i = 0; i < 32; i++) { const a = angle * i / 32; lo = Math.min(lo, reach(a, r) + HURRY * (angle - a)) }
  const low = Math.min(outY, h.y - l.drop * c - l.plug * s), near = clamp(1 - (low - feet(mid + wide) - MAN.tall) / .5, 0, 1)
  out.lo = Math.min(lo, mid); out.hi = mid + wide * near
  return out.hi - out.lo > 1e-6 ? out : null
}

export function createWalk({spot, angle}) {
  const cosine = Math.cos(spot.ramp.lean), slope = Math.tan(spot.ramp.lean)
  const wide = DOOR.half, inner = ROOM.front, face = HULL.deep
  // Height of ramp and floor along z, in the pod's frame.
  const ramp = z => RAMP.sill.y + (z - RAMP.sill.z) * slope
  const feet = z => z < RAMP.sill.z ? FLOOR : z < spot.ramp.end ? Math.min(FLOOR, ramp(z)) : spot.at(0, z) - spot.y
  const legs = spot.legs.map(l => ({ax: l.side * (LEG.top.x - .06), az: l.end * (LEG.top.z - .06), bx: l.x, bz: l.z, r: .13}))
  const rails = [1, -1].map(i => ({ax: i * RAIL.x, az: RAIL.from, bx: i * RAIL.x, bz: Math.min(RAIL.to, spot.ramp.end - .2), r: RAIL.thick}))
  const pads = spot.legs.map(l => ({ax: l.x, az: l.z, bx: l.x, bz: l.z, r: LEG.pad}))
  const things = [...legs, ...rails, ...pads], gap = {}

  function away(q, x, z, r) { // out of a round corner
    const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz)
    if (d < r) { if (d < 1e-6) { q.z += r } else { q.x = x + dx / d * r; q.z = z + dz / d * r } return true }
    return false
  }
  // Distance to the hull's outline and the way out of it.
  function hull(q, r) {
    const R = HULL.corner, ax = Math.abs(q.x) - (HULL.half - R), az = Math.abs(q.z) - (face - R), sx = q.x < 0 ? -1 : 1, sz = q.z < 0 ? -1 : 1
    if (ax > 0 && az > 0) { const d = Math.hypot(ax, az); if (d < R + r) { const k = (R + r) / Math.max(d, 1e-6); q.x = sx * (HULL.half - R + ax * k); q.z = sz * (face - R + az * k) } }
    else if (ax > az) q.x = sx * Math.max(Math.abs(q.x), HULL.half + r); else q.z = sz * Math.max(Math.abs(q.z), face + r)
  }
  const outside = (x, z) => { const R = HULL.corner, ax = Math.abs(x) - (HULL.half - R), az = Math.abs(z) - (face - R); return Math.hypot(Math.max(ax, 0), Math.max(az, 0)) + Math.min(Math.max(ax, az), 0) - R }

  // Pushed in by the door: slide along the slab, past the corner of the doorway.
  function aside(q, r) { const d = Math.max(0, inner - q.z, q.z - face); if (d < r && Math.abs(q.x) < wide + r) q.x = Math.sign(q.x) * Math.min(Math.abs(q.x), Math.max(.02, wide - Math.sqrt(r * r - d * d) - 1e-4)) }

  function walls(q, r) {
    const gate = Math.max(.02, wide - r), side = q.x < 0 ? -1 : 1
    if (outside(q.x, q.z) >= 0) { // outdoors
      if (q.z > face - .01 && Math.abs(q.x) < wide) { away(q, side * wide, face, r); return }
      if (outside(q.x, q.z) < r) hull(q, r)
      return
    }
    const inRoom = q.x > ROOM.right && q.x < ROOM.left && q.z > ROOM.back && q.z < inner
    if (!inRoom && !(Math.abs(q.x) < wide && q.z >= inner)) {
      // Deep in a wall: the nearest free place, room, doorway or outdoors.
      const room = {x: clamp(q.x, ROOM.right + r, ROOM.left - r), z: clamp(q.z, ROOM.back + r, inner - r)}, way = {x: clamp(q.x, -gate, gate), z: clamp(q.z, inner - r, face)}, free = {x: q.x, z: q.z}; hull(free, r)
      let best = null, near = Infinity; for (const c of [room, way, free]) { const d = Math.hypot(c.x - q.x, c.z - q.z); if (d < near) { near = d; best = c } }
      q.x = best.x; q.z = best.z; return
    }
    if (inRoom) {
      q.x = clamp(q.x, ROOM.right + r, ROOM.left - r); q.z = Math.max(q.z, ROOM.back + r)
      if (q.z > inner - r) { if (Math.abs(q.x) < wide) { const s = q.x < 0 ? -1 : 1; if (!away(q, s * wide, inner, r)) return } else q.z = inner - r }
      return
    }
    q.x = clamp(q.x, -gate, gate) // in the doorway
  }

  return {
    // Moves q (in the pod's frame) out of everything solid. Returns the height to stand on, or null.
    solve(q, r = .3) {
      for (let n = 0; n < 6; n++) {
        const x = q.x, z = q.z
        for (const t of things) {
          const dx = t.bx - t.ax, dz = t.bz - t.az, l = dx * dx + dz * dz, k = l ? clamp(((q.x - t.ax) * dx + (q.z - t.az) * dz) / l, 0, 1) : 0
          away(q, t.ax + dx * k, t.az + dz * k, r + t.r)
        }
        if (Math.abs(q.x) < DOOR.leaf.half + r * .8 && q.z > .6) { const g = sweep(angle(), r, feet, gap); if (g && q.z > g.lo && q.z < g.hi) { q.z = q.z * 2 < g.lo + g.hi ? g.lo : g.hi; if (q.z === g.lo) aside(q, r) } }
        walls(q, r)
        if (Math.abs(q.x - x) + Math.abs(q.z - z) < 1e-5) break
      }
      return this.height(q)
    },
    height(q) {
      if (outside(q.x, q.z) < 0 || (Math.abs(q.x) < wide && q.z > 0 && q.z < RAMP.sill.z)) return FLOOR
      const side = Math.abs(q.x) - RAMP.half, soil = spot.at(q.x, q.z) - spot.y
      if (q.z < face || q.z > spot.ramp.end + .25 || side > .25) return null
      // Beside the plate and past its toe the step is taken gradually, as a foot does.
      const on = Math.min(FLOOR, ramp(Math.min(q.z, spot.ramp.end))), k = (1 - smooth(-.02, .25, side)) * (1 - smooth(-.02, .25, q.z - spot.ramp.end))
      return on > soil ? soil + (on - soil) * k : null
    },
    inside(q) { return outside(q.x, q.z) > .25 || q.y < FLOOR - .6 || q.y > CEIL ? 0 : 1 - smooth(inner - .03, face + .17, q.z) },
    outside, feet, things, cosine
  }
}
const CEIL = 3.2
