// Where the pictures are taken from, in the pod's frame (door +Z, left +X). `soil`: y counts from the ground there.
const scan = {mode: 'scan', name: 'Ridge grazer', share: .62, far: 7.4, legs: 4, height: 1.3}
export const VIEWS = {
  far: {from: [7.5, 1.7, 13], to: [0, 1.4, 0], soil: true, fov: 60, open: 1},
  far_shut: {from: [-9, 1.7, 12], to: [0, 1.4, 0], soil: true, fov: 60, open: 0},
  back: {from: [-6, 1.7, -8], to: [0, 1.5, 0], soil: true, fov: 60, open: 0},
  door: {from: [1.6, 1.7, 5.2], to: [0, 1.7, 1], soil: true, open: 1},
  door_shut: {from: [-1.1, 1.7, 4.2], to: [0, 1.7, 1], soil: true, open: 0},
  side: {from: [4.6, 1.7, 1.2], to: [.6, 1.2, .6], soil: true, open: 1},
  leg: {from: [3.2, 1.2, 3.2], to: [1.6, .5, 1.5], soil: true, fov: 50, open: 1},
  sill: {from: [.1, 2.5, 2.3], to: [0, 1.7, -1], fov: 68, open: 1},
  room: {from: [.35, 2.5, .75], to: [-.35, 1.75, -1.2], fov: 70, open: 1},
  room_shut: {from: [.35, 2.5, .75], to: [-.35, 1.75, -1.2], fov: 70, open: 0},
  left: {from: [-.55, 2.5, .3], to: [1.3, 1.7, -.1], fov: 70, open: 0},
  right: {from: [.6, 2.5, .3], to: [-1.3, 1.7, -.1], fov: 70, open: 0},
  exit: {from: [0, 2.5, -.5], to: [0, 1.9, 2], fov: 70, open: .45},
  exit_open: {from: [0, 2.5, -.5], to: [0, 1.7, 3], fov: 70, open: 1},
  window: {from: [0, 2.5, -.62], to: [0, 2.35, -3], fov: 68, open: 0},
  desk: {from: [.1, 2.5, -.55], to: [.2, 1.72, -1.15], fov: 60, open: 0},
  low: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 65, open: 1, hand: {raise: 0}, radius: 9},
  raised: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 65, open: 1, hand: {raise: 1}, show: scan, radius: 9},
  close: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 30, open: 1, hand: {raise: 1}, show: scan, radius: 9},
  low_in: {from: [0, 2.5, -.3], to: [0, 2.0, -3], fov: 65, open: 0, hand: {raise: 0}, show: {mode: 'warn', far: 3}}
}
