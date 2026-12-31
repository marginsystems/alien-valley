// The film, shot by shot. Places are metres in the valley, headings radians, camera sides radians from the animal's way.
// tools/film/lanes.mjs finds the lanes: open floor, the sun on the face, the striped cliffs behind.
const A = {x: -13, z: -38.5, heading: 1.1}, B = {x: -29.5, z: 21.5, heading: 1.1}, C = {x: -35.5, z: -8.5, heading: 1.1}, D = {x: -5.5, z: -32.5, heading: 1.1}, wide = {x: -14.5, z: -37, heading: 1.1}
const one = (lane, seed, form, pace, rest = {}) => ({seed, form, ...lane, pace, ...rest})

export const list = {
  first: {secs: 5, title: 'Two legs', cast: [one(C, 12, 'strider', 'walk')], camera: {side: [.7, 1.25], far: [2.3, 2.9], up: [.0, .1], fov: 30}},
  strider: {secs: 4, cast: [one(A, 12, 'strider', 'top')], camera: {side: [1.05, 1.6], far: [3.4, 2.9], up: .08, fov: 26, even: true}},
  grazer: {secs: 4.5, title: 'Four legs', cast: [one(B, 24, 'grazer', 'walk')], camera: {side: [.95, 1.45], far: [2.6, 2.8], up: .08, fov: 28}},
  feet: {secs: 3.5, cast: [one(C, 24, 'grazer', 'walk')], camera: {on: 'feet', side: 1.25, far: 1.5, up: .1, fov: 26}},
  gallop: {secs: 5, cast: [one(A, 5, 'runner', 'top')], camera: {side: [.95, 1.7], far: [3.6, 3.0], up: .06, fov: 24, even: true}},
  crawler: {secs: 4, cast: [one(C, 3, 'crawler', 'trot')], camera: {side: [.6, 1.25], far: [2.5, 2.8], up: [.1, .28], fov: 28}},
  hexer: {secs: 5, title: 'Six legs', cast: [one(D, 2, 'hexer', 'trot')], camera: {side: [.9, 1.55], far: [2.8, 3.0], up: .08, fov: 28}},
  strand: {secs: 5, title: 'Eight legs', cast: [one(B, 8, 'strand', 'walk')], camera: {side: [.75, 1.4], far: [2.7, 2.9], up: .08, fov: 28}},
  crab: {secs: 5, cast: [one(C, 4, 'crab', 'walk')], camera: {side: [.45, 1.15], far: [2.8, 3.1], up: [.08, .3], fov: 28}},
  face: {secs: 4.5, cast: [one(A, 9, 'grazer', 'walk', {act: [[0, 'walk'], [1.2, 0]]})], camera: {on: 'head', side: [.75, .95], far: [4.2, 3.4], up: .12, fov: 24}},
  giant: {secs: 8, title: 'And one of 60 tonnes', cast: [one(wide, 1, 'giant', 'walk'), {seed: 24, form: 'grazer', x: -6, z: -25, heading: 1.1, pace: 'walk'}], camera: {side: [.85, 1.25], far: [1.8, 2.2], up: [-.12, 0], fov: 34}},
  under: {secs: 5, cast: [one(wide, 1, 'giant', 'walk')], camera: {on: 'feet', side: 1.05, far: .9, up: .06, fov: 34}}
}
