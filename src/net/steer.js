// An animal that another computer moves. Here its own legs walk it to where it is said to be: feet stay on the ground, nothing slides.
import {clamp} from '../animal/random.js'
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
export const FEED = 1, LOOK = 2, ANGRY = 3, STAY = 4

// What the one who moves it tells the others about what it is doing.
export const doing = m => { const w = m.w.want; return m.do === 'stay' ? STAY : m.anger > 0 ? ANGRY : w.low > .7 ? FEED : w.gaze ? LOOK : 0 }

// `goal`: {x, z, yaw, speed, what}, `age`: seconds since that was true. `gaze`: what it looks at if it looks at something.
// Gives back how many metres it is off.
export function steer(w, goal, age, gaze) {
  const {plan, want} = w, on = Math.min(age, .7), s = Math.sin(goal.yaw), c = Math.cos(goal.yaw), x = goal.x + s * goal.speed * on, z = goal.z + c * goal.speed * on, dx = x - w.x, dz = z - w.z, far = Math.hypot(dx, dz)
  want.gaze = goal.what === LOOK || goal.what === ANGRY ? gaze : null; want.low = [0, 1, 0, .3, .55][goal.what] ?? 0; w.near = 0; w.free = true
  const lazy = .45 + plan.height * .22 // so close is close enough for one that stands
  if (goal.speed < .08 && far < (w.v > .05 || w.late ? lazy * .5 : lazy)) {
    w.late = false; want.speed = 0
    const off = wrap(goal.yaw - w.yaw)
    w.round = Math.abs(off) > (w.round ? .12 : .5)
    want.turn = w.round ? clamp(off * 2.4, -1, 1) * (plan.giant ? 1 : .5) : 0
    return far
  }
  // To a point on the way ahead of it, so that it comes in along the same line. If it stands there already: straight to the spot.
  const lead = goal.speed < .08 ? 0 : clamp(plan.height * 1.3 + goal.speed * .9, 1, 9) * clamp(1.4 - far / 12, .15, 1), way = Math.atan2(dx + s * lead, dz + c * lead), off = wrap(way - w.yaw), ahead = dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw)
  w.late = goal.speed < .08; w.round = false
  const most = far > 5 ? plan.top : Math.max(plan.trot, goal.speed * 1.35); want.turn = clamp(off * 2, -1, 1)
  if (w.late) {
    // A standing animal is a point target. Brake inside the turn radius
    // instead of orbiting it at a minimum walking speed.
    want.speed = Math.min(plan.trot, far * (plan.giant ? .34 : .9)) * clamp(1.4 - Math.abs(off), 0, 1)
  } else want.speed = clamp(goal.speed + clamp(ahead * .7, -goal.speed * .6, 4), 0, most) * (Math.abs(off) > 1.2 ? .5 : 1)
  return far
}
