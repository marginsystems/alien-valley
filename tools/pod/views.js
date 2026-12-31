// Where the pictures are taken from, in the pod's frame (door +Z, left +X). `soil`: y counts from the ground there.
const scan = {mode: 'scan', name: 'Ridge grazer', share: .62, far: 7.4, legs: 4, height: 1.3}
const stored = {mode: 'done', name: 'Nokzanrus', far: 11, legs: 6, height: 2.1, note: 'Stored'}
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
  low: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 64, open: 1, hand: {raise: 0}, radius: 9},
  raised: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 64, open: 1, hand: {raise: 1}, show: scan, radius: 9},
  close: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 64, open: 1, hand: {raise: 1}, show: scan, radius: 9, crop: [.5, .52, .36, .48]},
  phone: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 64, open: 1, hand: {raise: 1}, show: scan, radius: 9, size: [390, 844]},
  phone_low: {from: [2, 1.7, 7], to: [6, 1.5, 14], soil: true, fov: 64, open: 1, hand: {raise: 0}, radius: 9, size: [390, 844]},
  sunny: {from: [2, 1.7, 7], to: [-6, 1.2, 14], soil: true, fov: 64, open: 1, hand: {raise: 1}, show: {mode: 'done', name: 'Long giant', far: 31, legs: 4, height: 6.4}, radius: 9},
  stand: {from: [0, 2.5, -.62], to: [0, 2.44, -3], fov: 64, open: 0, hand: {raise: 0}, show: {mode: 'warn', far: 0}},
  turn: {from: [0, 2.5, -.62], to: [.12, 2.2, 3], fov: 64, open: 0},
  turn_left: {from: [-.2, 2.5, -.5], to: [1.5, 2.15, .55], fov: 64, open: 0},
  gale: {from: [0, 2.5, -.62], to: [0, 2.44, -3], fov: 64, open: 0, hand: {raise: 0}, real: 16},
  gale_room: {from: [-.55, 2.5, .55], to: [.75, 2.05, -1.3], fov: 64, open: 0, real: 17},
  gale_turn: {from: [0, 2.5, -.62], to: [.12, 2.2, 3], fov: 64, open: 0, real: 19},
  gale_near: {from: [2.5, 1.7, 8], to: [0, 2.2, 0], soil: true, fov: 64, open: 1, real: 16},
  gale_far: {from: [6, 1.7, 19], to: [0, 2.6, 0], soil: true, fov: 64, open: 1, real: 18},
  skin: {from: [2.75, 2.1, 1.9], to: [1.2, 2.0, .9], fov: 64, open: 0},
  sill_near: {from: [.35, 2.45, 2.9], to: [-.1, 1.0, 1.2], fov: 64, open: 1},
  half: {from: [2.6, 1.7, 5.2], to: [0, 1.9, 1.0], soil: true, fov: 64, open: .45},
  store: {from: [-.25, 2.5, .25], to: [-1.2, 1.75, -.35], fov: 64, open: 0},
  up: {from: [0, 2.5, -.3], to: [.3, 3.0, .6], fov: 64, open: 0},
  sixty: {from: [28, 1.7, 53], to: [0, 1.4, 0], soil: true, fov: 64, open: 1},
  low_in: {from: [0, 2.5, -.3], to: [0, 2.0, -3], fov: 65, open: 0, hand: {raise: 0}, show: {mode: 'warn', far: 3}}
}
// The scanner's display at eight headings to the sun, 0 looks towards it.
for (let a = 0; a < 360; a += 45) VIEWS[`sun${a}`] = {from: [2, 1.7, 9], to: [0, 0, 0], about: a, soil: true, fov: 64, open: 1, hand: {raise: 1}, show: stored, radius: 9}
for (const [n, about, nod] of [['sun165', 165, -.05], ['sun195', 195, -.05], ['sun180_down', 180, -.35], ['sun180_up', 180, .2]]) VIEWS[n] = {...VIEWS.sun180, about, nod}
VIEWS.sun0_low = {...VIEWS.sun0, hand: {raise: 0}}
