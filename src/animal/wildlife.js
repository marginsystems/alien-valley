// Above and below the walking herds. The heat camera sees the same bodies as
// the daylight camera. These animals have no scanner, guide or herd slot.
import {clamp} from './random.js'

// Free-run between snapshots. Nudge the phase to absorb ordinary relay jitter,
// but acquire the shared time immediately on joining or after a suspension.
export function valleyClock() {
  let seconds = 0, stamp = null, turn
  return (dt, room) => {
    seconds += dt
    const at = room?.clock
    if (!room?.live) { stamp = null; return seconds }
    if (!Number.isFinite(at)) return seconds
    if (stamp === null || room.turn !== turn) {
      turn = room.turn
      seconds = stamp = at
    } else if (at > stamp) {
      const error = at - seconds, limit = Math.min(.11 * (at - stamp), dt * .9)
      seconds = error > .65 ? at : seconds + clamp(error * .28, -limit, limit)
      stamp = at
    }
    return seconds
  }
}

const flock = options => import('./flight.js').then(m => m.createFlock(options))
const burrow = options => import('./worm.js').then(m => m.createWorms(options))

// No work on the path to the first frame. Each worker can finish independently,
// including when a player has already moved to another valley.
export function startWildlife({valley, world, renderer, scene, camera}, factories = [flock, burrow]) {
  const clock = valleyClock(), animals = [], live = [], controller = new AbortController()
  const options = {seed: valley.number, world, renderer, scene, camera, signal: controller.signal}
  let seconds = 0
  const ready = Promise.all(factories.map(async (make, i) => {
    let group
    try {
      group = await make(options)
      if (options.signal.aborted) { group.dispose(); return }
      group.at(seconds)
      live[i] = group
      animals.length = 0
      for (const g of live) if (g) animals.push(...g.animals)
    } catch (e) {
      // A blocked worker must leave the walking herds playable.
      group?.dispose()
      if (!options.signal.aborted) console.warn('Could not grow valley wildlife', e)
    }
  }))
  return {
    animals, ready,
    update(dt, room) {
      seconds = clock(dt, room)
      for (const group of live) group?.at(seconds)
    },
    dispose() {
      controller.abort()
      for (const group of live) group?.dispose()
      live.length = animals.length = 0
    }
  }
}
