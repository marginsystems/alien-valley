// In a desert, the upper lid carries a short fringe. Find the actual rim in
// the sculpted half mesh. A bristle follows its root through the entire blink.
import {Vector3} from 'three'
import {seeded} from './random.js'

export function lashes(plan, f, ids, out, weights, bones, bothSides) {
  if (plan.stance !== 'upright' && plan.stance !== 'column') return
  const random = seeded(plan.seed ^ 0x5e7ae)
  const delta = new Vector3()
  for (const [e, eye] of f.eyes.entries()) {
    const lid = ids.lids[e * 2], count = e ? 7 : 11, slots = Array(count)
    for (let i = 0; i < f.total; i++) {
      const w = weights[i * bones + lid]
      if (w < .76) continue
      delta.fromArray(f.pos, i * 3).sub(eye.p).divideScalar(eye.r)
      const c = delta.dot(eye.along), a = delta.dot(eye.out), b = delta.dot(eye.up)
      if (a < .53 || b < .19 || Math.abs(c) > .81) continue
      const s = (c + .81) * count / 1.62, j = Math.min(count - 1, Math.floor(s))
      const score = Math.abs(b - (.66 - .38 * c * c - .12 * c)) + .04 * Math.abs(s - j - .5) - .3 * a
      if (!slots[j] || score < slots[j].score) slots[j] = {score, i, c, w}
    }
    for (const root of slots) {
      if (!root) continue
      const {i, c, w} = root
      const length = eye.r * random.range(.35, .56) * (1 - .29 * c)
      const lean = c * .47 + random.range(-.47, -.19)
      const point = (a, b) => new Vector3().fromArray(f.pos, i * 3)
        .addScaledVector(eye.out, length * a).addScaledVector(eye.up, length * b)
        .addScaledVector(eye.along, length * a * lean)
      const follow = id => () => [[id, w], [ids.head, 1 - w]]
      // Separate from the lid when simplifying the distant mesh. Bristles
      // thinner than one cell collapse to a line and disappear by themselves.
      ;(out.sheets ??= []).push(out.position.length / 3)
      bothSides([point(-.08, 0), point(.44, .02), point(.93, .34)],
        t => eye.r * (.029 - .026 * t), {weights: follow(lid), side: eye.up, long: length, rings: 5, sides: 5},
        {weights: follow(ids.lids[e * 2 + 1])})
    }
  }
}
