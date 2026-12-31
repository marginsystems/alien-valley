// How the scanner is carried: springs with weight. It lags behind turns, sways with steps, comes up when it is raised.
// All in the frame of the eye: x right, y up, z back, metres and radians.
//
// Where it is held is given in the picture: `x`, `y` are the middle of its display from the middle of the picture (1 is
// the edge), `far` its distance. So it stays in the same place of every screen, and on a narrow one moves in and away
// until it fits.
import {LCD} from './shape.js'
export const HELD = {low: {x: .44, y: -.67, far: .415, pitch: -.32, yaw: -.16, roll: -.09}, high: {x: .32, y: -.49, far: .308, pitch: -.14, yaw: -.20, roll: -.02}}
const mix = (a, b, k) => a + (b - a) * k, KEYS = ['x', 'y', 'z', 'pitch', 'yaw', 'roll'], STEP = 1 / 240, WIDE = .094

// Where its origin has to be so that the display's middle is there. `tall` is the tangent of half the view's height.
export function held(h, tall, aspect, out = {}, room) {
  const slim = Math.min(1, Math.max(0, (1.25 - aspect) / .7)), far = Math.max(h.far + .09 * slim, WIDE * 1.06 / (tall * aspect)), half = tall * aspect * far
  const top = tall * far
  // Let the thumb pads sit beside the glass in landscape and below it
  // in portrait. Allow for the rolled corner and the sway of a stride.
  const right = room?.right < 1 ? room.right * half - LCD.w * .75 : half - WIDE
  const bottom = room?.bottom < 1 ? -room.bottom * top + LCD.h * .78 : -top
  const x = Math.min(h.x * top * Math.min(aspect, 1.9), half - WIDE, right), y = Math.max(h.y * top, bottom)
  const cp = Math.cos(h.pitch), sp = Math.sin(h.pitch), cw = Math.cos(h.yaw), sw = Math.sin(h.yaw), b = LCD.y * cp - LCD.z * sp, c = LCD.y * sp + LCD.z * cp
  out.x = x - c * sw; out.y = y - b; out.z = -far - c * cw; out.pitch = h.pitch; out.yaw = h.yaw; out.roll = h.roll; return out
}
export function createMotion() {
  const low = held(HELD.low, .6249, 1.78), high = held(HELD.high, .6249, 1.78), at = {...low}, v = Object.fromEntries(KEYS.map(k => [k, 0])), turn = {x: 0, y: 0}, want = {...low}
  let walk = 0, time = 0, rest = 0, pace = 0, down = 0, shake = 0, tall0 = .6249, wide0 = 1.78, room0
  return {
    at,
    // The picture has another shape now: be there at once, the picture itself has jumped too.
    fit(tall, aspect, room) {
      const jump = Math.abs(aspect - wide0) >= 1e-3 || room !== room0
      if (!jump && Math.abs(tall - tall0) < 1e-4) return
      const was = KEYS.map(k => [low[k], high[k]])
      held(HELD.low, tall, aspect, low, room); held(HELD.high, tall, aspect, high, room)
      tall0 = tall; wide0 = aspect; room0 = room
      KEYS.forEach((k, i) => { const d = jump ? mix(low[k] - was[i][0], high[k] - was[i][1], this.raise ?? 0) : 0; at[k] += d })
    },
    raise: 0,
    update(dt, {speed = 0, crouch = 0, turn: t = turn, raise = 0, storm = 0} = {}) {
      rest += Math.min(.1, dt); this.raise = raise
      while (rest >= STEP) {
        rest -= STEP; time += STEP
        pace += (Math.min(1.6, speed / 3) - pace) * STEP * 6; down += (crouch - down) * STEP * 7; shake += (storm - shake) * STEP * 3
        walk += STEP * (speed > .1 ? 3.4 + 1.55 * speed : 0) // radians, two steps in one round
        const calm = 1 - .72 * Math.min(1, raise), side = Math.sin(walk), step = Math.abs(Math.sin(walk)), breath = Math.sin(time * 1.45)
        for (const k of KEYS) want[k] = mix(low[k], high[k], raise)
        want.x += pace * calm * .013 * side; want.y += -pace * calm * .017 * step + .0022 * breath - down * .012 * (1 - raise) + shake * .003 * Math.sin(time * 23)
        want.z += pace * calm * .008 * Math.cos(walk * 2); want.roll += pace * calm * .035 * side; want.pitch += pace * calm * .03 * Math.cos(walk * 2 + .6) + .006 * breath + shake * .008 * Math.sin(time * 19.3); want.yaw += .004 * Math.sin(time * .9) + shake * .007 * Math.sin(time * 16.1)
        // Turning leaves it behind: the hand comes after.
        const tx = Math.max(-6, Math.min(6, t.x || 0)), ty = Math.max(-5, Math.min(5, t.y || 0))
        want.x += tx * .009; want.y -= ty * .008; want.yaw += tx * .035; want.pitch -= ty * .03; want.roll += tx * .02
        for (const k of KEYS) { const s = k === 'x' || k === 'y' || k === 'z' ? 130 : 155, c = 2 * .82 * Math.sqrt(s); v[k] += (s * (want[k] - at[k]) - c * v[k]) * STEP; at[k] += v[k] * STEP }
      }
    }
  }
}
