// The door as a heavy thing on a motor: it breaks its seal slowly, swings, brakes before the stop and gives a little
// there. Closing ends with a slow pull into the rubber. It can turn back at any moment, but never at once.
import {DOOR} from './plan.js'

const UP = .545, DOWN = .523, PULL = 1.9, SEAL = .02, CREEP = .085, STEP = 1 / 240

export function createDoor(open = false) {
  let x = open ? 1 : 0, v = 0, want = x, rest = 0, sag = 0, sagging = 0, last = 0
  const events = []
  function step() {
    const e = want - x, way = Math.sign(e), far = Math.abs(e)
    // Fast in the open, slow in the seal, and only as fast as it can still brake.
    let top = Math.min(way > 0 ? UP : DOWN, Math.sqrt(2 * PULL * .5 * far) + .012)
    if (x < SEAL) top = Math.min(top, CREEP); else if (want === 0) top = Math.min(top, CREEP + Math.sqrt(2 * PULL * .62 * (x - SEAL)))
    const wish = far < 2e-4 ? 0 : way * top, was = v
    v += Math.max(-PULL * STEP, Math.min(PULL * STEP, wish - v))
    const next = x + v * STEP
    if (want === 0 && x > 0 && next <= 1e-4) { events.push({name: 'shut'}); x = 0; v = 0 }
    else if (want === 1 && x < 1 && next >= 1 - 1e-4) { events.push({name: 'up'}); x = 1; v = 0 }
    else x = Math.min(1, Math.max(0, next))
    if (want === 0 && last >= SEAL && x < SEAL) events.push({name: 'seal'})
    if (want === 1 && last < SEAL && x >= SEAL) events.push({name: 'free'})
    last = x
    // The slab is not quite stiff in its hinges: it lags when the motor pulls and rings out at the stop.
    const pull = (v - was) / STEP, k = 420, c = 9
    sagging += (-k * sag - c * sagging - pull * 2.2) * STEP; sag += sagging * STEP
  }
  return {
    get open() { return x }, get speed() { return v }, get want() { return want }, events,
    // Radians, what the hinge shows.
    get angle() { return Math.max(0, x * DOOR.angle + sag * Math.min(1, x * 12)) },
    get busy() { return x !== want || Math.abs(sag) + Math.abs(sagging) > 1e-4 },
    ask(on) { const w = on ? 1 : 0; if (w === want) return; want = w; events.push({name: w ? 'open' : 'close'}) },
    slam() { if (x > 0 || want) events.push({name: 'shut'}); x = v = want = sag = sagging = last = 0 },
    update(dt) { rest += Math.min(.25, dt); while (rest >= STEP) { rest -= STEP; step() } }
  }
}
