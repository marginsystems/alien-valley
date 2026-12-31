// The measures of the crawler. The machine is CR-07 of our own game Caldera Run; its drawings are in Caldera metres (C), and
// one of those is K metres here. Axes: Y up, Z forward, X to the left. The origin of the hull hangs REST above the ground.
export const K = .7

export const TYRE = 1.56, SQUASH = .10, WHEEL = {x: 3.44, z: 6.10, half: .62, rest: -2.02, top: -1.60, low: -3.16}
export const BELT = {x: 2.06, z: 2.10, half: .45, rest: -2.99, top: -1.95, low: -4.45, r: .50, span: .86, sprocket: .44}
export const REST = (TYRE - SQUASH - WHEEL.rest) * K           // hull origin over flat ground, in metres
export const HULL = {half: 1.95, front: 8.05, back: -8.1, floor: .08, roof: 2.05}
// The swing axle hangs from the differential under the belly and carries the hub on its end.
export const AXLE = {x: .68, y: -1.96, long: Math.hypot(3.44 - .68, .10), tilt: Math.atan2(.10, 3.44 - .68)}

// Order everywhere: front left, front right, belts front left, front right, back left, back right, rear left, rear right.
export const UNITS = [
  {wheel: true, side: 1, end: 1}, {wheel: true, side: -1, end: 1}, {wheel: false, side: 1, end: 1}, {wheel: false, side: -1, end: 1},
  {wheel: false, side: 1, end: -1}, {wheel: false, side: -1, end: -1}, {wheel: true, side: 1, end: -1}, {wheel: true, side: -1, end: -1}
].map((u, i) => { const p = u.wheel ? WHEEL : BELT; return {...u, i, x: u.side * p.x, z: u.end * p.z, rest: p.rest, top: p.top, low: p.low, share: u.wheel ? .16 : .09} })

export const STEER = {front: .50, rear: -.30}                  // full lock, radians
export const PACE = {top: 12.6, boost: 15.3, back: 5.2}        // metres a second: 45 and 55 km/h, backwards 19

// How far a hub that stands at height y (C, in the hull) has swung, and where that puts it sideways.
export const swing = y => Math.asin(Math.max(-1, Math.min(1, (y - AXLE.y) / AXLE.long))) - AXLE.tilt
export const hubX = y => AXLE.x + Math.sqrt(Math.max(0, AXLE.long ** 2 - (y - AXLE.y) ** 2))

// Eyes in the cabin (C, hull axes): the driver in front on the left, a second one beside, two behind them.
export const SEATS = [[.62, 1.72, 4.68], [-.62, 1.72, 4.68], [.62, 1.72, 3.05], [-.62, 1.72, 3.05]]
export const DOOR = {x: 4.6, z: 0}                              // where one stands who climbs in or out, to either side
