// Seed the whole burst once. Each puff is timed relative to a mouth
// crossing the surface. The last ones ride up the flanks of the tail.
// A late observer sees the same sand already falling as everyone else.
import {seeded} from './random.js'

export function spray(seed) {
  const r = seeded(seed ^ 0xc503e), origin = [], speed = [], look = []
  for (const exit of [0, 1]) {
    // Emit in local coordinates with +z along the line between the holes.
    function toss(t, ring, along, up, out, life, radius, alpha, kind) {
      const a = r.next() * Math.PI * 2, x = Math.cos(a), z = Math.sin(a)
      origin.push(x * ring, z * ring + along, t, exit)
      speed.push(x * out, up, z * out + (exit ? 1.2 : .6), life)
      look.push(radius, alpha, kind, r.next())
    }
    if (!exit) {
      // Seams of sand shift before the animal is visible.
      for (let i = 0; i < 112; i++) {
        const t = r.range(-2.86, -.24)
        toss(t, r.range(.8, 2.8), (t + .24) * 12, r.range(1.15, 5.4), r.range(.8, 4.6),
          r.range(1.6, 3.7), r.range(2.2, 5), r.range(.31, .57), 0)
      }
    }
    for (let i = 0; i < 310; i++) {
      const wave = i < 120, t = wave ? r.range(-.48, .69) : r.range(.38, 7.32)
      const power = wave ? 1 : r.range(.15, .48), ring = wave ? r.range(2, 6.4) : r.range(4.3, 6.5)
      toss(t, ring, 0, power * r.range(6, exit ? 22 : 27), power * r.range(3, 12),
        r.range(2.3, wave ? 5.6 : 4.2), r.range(2.6, wave ? 7.4 : 5.2), r.range(.35, .77), 0)
    }
    // The displaced air pushes a second, lower cloud out over the ground.
    for (let i = 0; i < 46; i++) {
      toss(r.range(-.11, .36), r.range(3.8, 7.1), 0, r.range(.2, 2.1), r.range(9, 23),
        r.range(3.2, 6.4), r.range(4, 7), r.range(.18, .43), 0)
    }
    // A few clods against the sky and a finer curtain falling back down.
    for (let i = 0; i < 2150; i++) {
      const wave = i < 920, t = wave ? r.range(-.46, .62) : r.range(.18, 7.24)
      const power = wave ? 1 : r.range(.28, .82), size = .026 + .17 * r.next() ** 4
      const up = power * r.range(4, exit ? 18 : 25)
      toss(t, r.range(4, 6.3), 0, up, power * r.range(1.5, 11), up / 4.905 + .25, size, .93, 1)
    }
  }
  // Small streams of sand fall off both sides of the emerging armour.
  // Each ledge starts shedding only when the shoulders have reached it.
  for (let i = 0; i < 84; i++) {
    const ledge = r.range(0, 5), side = r.chance(.5) ? 1 : -1
    const start = .45 + r.next() ** 1.43 * 3.43, width = r.range(6.08, 6.94)
    const along = r.range(-1.3, 1.5), out = r.range(.26, 1.8), drift = r.range(.6, 3)
    for (let j = 0; j < 30; j++) {
      const mist = j < 4
      origin.push(side * (width + r.range(-.26, .26)), along + r.range(-.5, .5), start + r.range(0, .69), 2 + ledge)
      speed.push(side * (out + r.range(-.23, .38)), r.range(.5, 3.7), drift + r.range(-.5, .5), mist ? 2.26 : 3.53)
      look.push(mist ? r.range(1.45, 2.63) : r.range(.031, .118), mist ? .34 : .89, mist ? 0 : 1, r.next())
    }
  }
  return {origin: Float32Array.from(origin), speed: Float32Array.from(speed), look: Float32Array.from(look)}
}
