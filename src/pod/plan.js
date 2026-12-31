// Every measure of the pod, in metres. Its own frame: the door faces +Z, left is +X, Y is up and 0 is level ground.
// The picture, the walls a body meets, the door's travel and the tests all read these numbers.

export const HULL = {half: 1.5, deep: 1.38, corner: .5, low: .62, wall: 2.86, shoulder: .26, roof: 3.12, thick: .15}
export const FLOOR = .80, CEILING = 3.0

// What is free to stand in between seat (left), store (right) and desk (under the window).
export const ROOM = {left: .98, right: -.95, front: 1.23, back: -.93}

export const DOOR = {
  half: .52, low: FLOOR, high: 2.76, corner: .13,      // the opening
  hinge: {y: 2.86, z: 1.46}, angle: 1.745,             // hung at the top, swings out and up to 100 degrees
  leaf: {half: .575, drop: 2.09, out: .10, plug: .08}, // the slab: how far it hangs down, stands out, reaches in
  strut: {x: .645, foot: {y: 1.25, z: 1.475}, along: .5, out: .16}, // from the wall to an ear on the slab
  time: 2.4
}
export const PANE = {half: .92, low: 1.72, high: 2.82, corner: .16}

export const RAMP = {half: .66, sill: {y: .785, z: 1.5}, long: 2.12, thick: .06}
export const RAIL = {x: .70, from: 1.60, to: 2.85, thick: .03, high: .92}

// Legs: a sleeve fixed to the frame, a rod that slides in it, a pad on a ball joint.
export const LEG = {top: {x: 1.36, y: 1.32, z: 1.24}, foot: {x: 1.76, y: .13, z: 1.62}, in: .30, out: .46, pad: .24, ball: .13}
export const LEGS = [[1, 1], [-1, 1], [1, -1], [-1, -1]]

export const MAN = {tall: 1.85}

// Where a strut's two ends are when the door stands at `angle`.
export function strut(angle, out = {}) {
  const {hinge: h, strut: s} = DOOR, c = Math.cos(angle), n = Math.sin(angle)
  out.y = h.y - s.along * c + s.out * n; out.z = h.z + s.along * n + s.out * c
  out.length = Math.hypot(out.y - s.foot.y, out.z - s.foot.z); out.lean = Math.atan2(out.z - s.foot.z, out.y - s.foot.y)
  return out
}
