// How the scanner is carried: springs with weight. It lags behind turns, sways with steps, comes up when it is raised.
// All in the frame of the eye: x right, y up, z back, metres and radians.
const LOW = {x: .205, y: -.205, z: -.47, pitch: -.42, yaw: .34, roll: -.10}, HIGH = {x: .075, y: -.115, z: -.40, pitch: -.06, yaw: .10, roll: -.02}
const mix = (a, b, k) => a + (b - a) * k, KEYS = ['x', 'y', 'z', 'pitch', 'yaw', 'roll'], STEP = 1 / 240

export function createMotion() {
  const at = {...LOW}, v = Object.fromEntries(KEYS.map(k => [k, 0])), turn = {x: 0, y: 0}, want = {...LOW}
  let walk = 0, time = 0, rest = 0, pace = 0, low = 0, shake = 0
  return {
    at,
    update(dt, {speed = 0, crouch = 0, turn: t = turn, raise = 0, storm = 0} = {}) {
      rest += Math.min(.1, dt)
      while (rest >= STEP) {
        rest -= STEP; time += STEP
        pace += (Math.min(1.6, speed / 3) - pace) * STEP * 6; low += (crouch - low) * STEP * 7; shake += (storm - shake) * STEP * 3
        walk += STEP * (speed > .1 ? 3.4 + 1.55 * speed : 0) // radians, two steps in one round
        const calm = 1 - .72 * raise, side = Math.sin(walk), step = Math.abs(Math.sin(walk)), breath = Math.sin(time * 1.45)
        for (const k of KEYS) want[k] = mix(LOW[k], HIGH[k], raise)
        want.x += pace * calm * .013 * side; want.y += -pace * calm * .017 * step + .0022 * breath - low * .012 * (1 - raise) + shake * .003 * Math.sin(time * 23)
        want.z += pace * calm * .008 * Math.cos(walk * 2); want.roll += pace * calm * .035 * side; want.pitch += pace * calm * .03 * Math.cos(walk * 2 + .6) + .006 * breath + shake * .008 * Math.sin(time * 19.3); want.yaw += .004 * Math.sin(time * .9) + shake * .007 * Math.sin(time * 16.1)
        // Turning leaves it behind: the hand comes after.
        const tx = Math.max(-6, Math.min(6, t.x || 0)), ty = Math.max(-5, Math.min(5, t.y || 0))
        want.x += tx * .009; want.y -= ty * .008; want.yaw += tx * .035; want.pitch -= ty * .03; want.roll += tx * .02
        for (const k of KEYS) { const s = k === 'x' || k === 'y' || k === 'z' ? 130 : 155, c = 2 * .82 * Math.sqrt(s); v[k] += (s * (want[k] - at[k]) - c * v[k]) * STEP; at[k] += v[k] * STEP }
      }
    }
  }
}
