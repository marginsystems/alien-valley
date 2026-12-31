// Ways to move, as a player would press the keys.
// [seconds, {x, z, run, crouch, jump}, {turn: radians a second, pitch, scan}]
export const PATHS = {
  stand: [[3, {}]], look: [[.6, {}], [.6, {}, {turn: 1.2}], [1.4, {}], [1, {}, {turn: -2.6}], [1.5, {}, {pitch: -.6}], [1.5, {}, {pitch: .5}]],
  walk: [[.5, {}], [5, {z: 1}], [1.5, {}]], run: [[.5, {}], [5, {z: 1, run: true}], [1.5, {}]], pace: [[.4, {}], [2, {z: 1}], [2.5, {z: 1, run: true}], [2, {z: 1}], [1, {}]],
  bend: [[.4, {}], [1.5, {z: 1}], [2, {z: 1}, {turn: 1.4}], [2, {z: 1}, {turn: -1.8}], [1, {}]], sharp: [[.4, {}], [1.6, {z: 1, run: true}], [.35, {z: 1, run: true}, {turn: 4.5}], [1.5, {z: 1, run: true}], [.7, {z: 1, run: true}, {turn: -4.5}], [1.5, {z: 1, run: true}], [1, {}]],
  sides: [[.4, {}], [2, {x: 1}], [2, {x: -1}], [2, {z: -1}], [2, {x: .7, z: .7}], [2, {x: -.7, z: -.7}], [1, {}]], crouch: [[.5, {}], [1, {crouch: true}], [3, {z: 1, crouch: true}], [1, {crouch: true}], [1, {}]],
  jump: [[.5, {}], [.1, {jump: true}], [1.6, {}], [1.2, {z: 1}], [.1, {z: 1, jump: true}], [1.6, {z: 1}], [1, {z: 1, run: true}], [.1, {z: 1, run: true, jump: true}], [1.8, {z: 1, run: true}], [1, {}]],
  scan: [[.5, {}], [1.5, {}, {scan: true, pitch: .1}], [2, {z: .4}, {scan: true, turn: .4}], [1, {}]], stops: Array.from({length: 12}, (_, i) => [.45, i % 2 ? {} : {z: 1, x: [0, 1, -1][i % 3]}])
}
