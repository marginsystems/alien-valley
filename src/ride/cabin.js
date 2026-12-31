// The cabin as one sees it from inside: posts and frames of the windows, the nose in front of them, a worn dashboard, four seats.
// Lengths in Caldera metres in the axes of the hull (one is 0.7 m): the floor is the bottom of the hull, the roof is 1.5 m above it, a little higher than the shell, so that a driver sees the sky.
// From outside none of this is drawn; from inside the shell of the hull around it is left out (see CABIN in model.js).
import * as T from 'three'
import {BRACE, HELM, LADDER, PEDAL, SEATS} from './plan.js'

export const DASH = {y: 1.055, z: 5.995, tilt: .36}, DIALS = [[.822, 1.24], [.418, 1.24]], FEET = -.156
export const panel = (x, y, z = 0) => m4(0, DASH.y, DASH.z, DASH.tilt).multiply(m4(x, y - 1.02, -.025 - z))
// The windows, corners from below at the left on round: what is behind the wipers, and what never gets wiped.
const SILL = .90, TOP = 2.17, FRONT = {low: 7.03, high: 6.42}
export const WINDOWS = [
  ...[1, -1].map(s => ({wiped: true, at: [[s * .05, SILL, FRONT.low], [s * 1.50, SILL, FRONT.low], [s * 1.40, TOP, FRONT.high], [s * .05, TOP, FRONT.high]]})),
  ...[1, -1].map(s => ({wiped: false, at: [[s * 1.69, .52, 6.95], [s * 1.69, .52, 3.95], [s * 1.47, TOP, 3.95], [s * 1.47, TOP, 6.42]]}))
]

const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1))
const A = new T.Vector3(), B = new T.Vector3(), D = new T.Vector3()
// A padded body: a box with round edges, `n` steps around each, two on phones.
let most = 4
export function pillow(w, h, d, r, n = 4) {
  n = Math.min(n, most)
  const g = new T.BoxGeometry(1, 1, 1, 2 * n + 1, 2 * n + 1, 2 * n + 1), p = g.attributes.position, q = g.attributes.normal, half = [w / 2 - r, h / 2 - r, d / 2 - r], v = new T.Vector3()
  const bend = c => { const i = Math.round((c + .5) * (2 * n + 1)); return i <= n ? [-1, i / n - 1] : [1, (i - n - 1) / n] }
  for (let i = 0; i < p.count; i++) { const a = [bend(p.getX(i)), bend(p.getY(i)), bend(p.getZ(i))]; v.set(...a.map(b => Math.sin(b[1] * Math.PI / 4) / Math.SQRT1_2)).normalize(); p.setXYZ(i, ...a.map((b, k) => b[0] * half[k] + v.getComponent(k) * r)); q.setXYZ(i, v.x, v.y, v.z) } return g
}
// An outline of [z, y] drawn out along x.
function rail(list, w, c = .02) { const s = new T.Shape(list.map(([z, y]) => new T.Vector2(-z, y))); return new T.ExtrudeGeometry(s, {depth: w - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 3, curveSegments: 1}).translate(0, 0, -w / 2 + c).rotateY(Math.PI / 2) }

export function cabin(block, tube, turned, fine = true) {
  most = fine ? 4 : 2
  const list = [], add = (g, look, m, open = 170) => list.push([g, look, m, open])
  const along = (a, b, up) => { A.set(...a); B.set(...b); D.subVectors(B, A); const l = D.length(), y = D.divideScalar(l).clone(), x = new T.Vector3().crossVectors(y, new T.Vector3(...up)).normalize(), z = new T.Vector3().crossVectors(x, y); return [l, new T.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(.5))] }
  // A beam or a pipe from one point to another.
  const beam = (a, b, w, d, look, open, up = [0, 0, 1], soft) => { const [l, m] = along(a, b, up); add(soft ? pillow(w, l, d, Math.min(w, d) * .42, 3) : block(w, l, d, Math.min(w, d) * .16), look, m, open) }
  const pipe = (a, b, r, look, open) => { const [l, m] = along(a, b, Math.abs(a[2] - b[2]) > Math.abs(a[0] - b[0]) ? [1, 0, 0] : [0, 0, 1]); add(tube(r, l, 14), look, m, open) }
  const screws = (a, b, n, face, open) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n, q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.set(...face).normalize()); add(tube(.013, .014, 6), 'BoltsChrome', new T.Matrix4().compose(new T.Vector3(...a).lerp(B.set(...b), t), q, new T.Vector3(1, 1, 1)), open) } }
  const zl = FRONT.low, zt = FRONT.high, back = 1.95

  // --- frames: windscreen in two halves, a big window at each side that reaches down to the knees, so that one sees the wheel
  for (const s of [-1, 1]) {
    beam([s * 1.53, SILL - .12, zl + .05], [s * 1.45, TOP + .05, zt - .02], .14, .12, 'Liner', 200, [0, 0, 1], true); beam([s * 1.63, .30, 6.99], [s * 1.63, SILL + .02, 6.99], .14, .12, 'Liner', 150, [0, 0, 1], true); screws([s * 1.455, SILL + .05, zl - .03], [s * 1.385, TOP - .06, zt - .08], 7, [-s * .9, 0, -1], 210)
    beam([s * 1.72, .34, 3.93], [s * 1.52, TOP + .02, 3.93], .13, .20, 'Liner', 150, [0, 0, 1], true); beam([s * 1.70, .48, 7.0], [s * 1.70, .48, 3.9], .16, .11, 'Liner', 180, [0, 1, 0], true); beam([s * 1.52, TOP + .02, 6.55], [s * 1.52, TOP + .02, back], .14, .13, 'Liner', 140, [0, 1, 0], true)
    beam([s * 1.70, .50, 5.55], [s * 1.52, TOP, 5.55], .055, .075, 'HullDarkSteel', 170); pipe([s * 1.60, .90, 6.98], [s * 1.60, .90, 5.55], .022, 'HullDarkSteel', 190); screws([s * 1.625, .56, 6.8], [s * 1.625, .56, 4.05], 14, [-s, .3, 0], 200)
    add(block(.06, .40, 3.1, .015), 'HullArmorMid', m4(s * 1.75, .26, 5.45), 120); add(block(.08, 2.1, 1.98, .02), 'Liner', m4(s * 1.62, 1.18, 2.94, 0, 0, s * .105), 150); for (const y of [.5, 1.0, 1.5, 2.0]) add(pillow(.07, .44, 1.72, .03), 'Quilt', m4(s * (1.655 - (y - .5) * .105), y + .06, 2.94, 0, 0, s * .105), 160)
    // Grips, worn by hands, and a cable that runs along the roof.
    pipe([s * 1.33, 2.08, 6.02], [s * 1.33, 2.08, 5.70], .020, 'Rubber', 190); for (const z of [6.02, 5.70]) pipe([s * 1.33, 2.08, z], [s * 1.42, 2.17, z], .016, 'HullDarkSteel', 160); pipe([s * 1.36, 2.17, 6.2], [s * 1.36, 2.17, 2.1], .016, 'Rubber', 130); for (const z of [5.9, 5.1, 4.3, 3.5, 2.7]) add(block(.06, .02, .05, .005), 'Alloy', m4(s * 1.36, 2.185, z), 140)
    // A wiper on each half, parked.
    pipe([s * .78, SILL - .02, zl + .05], [s * 1.36, SILL + .045, zl + .03], .010, 'Graphite', 240); beam([s * .62, SILL + .055, zl + .012], [s * 1.40, SILL + .055, zl + .012], .016, .012, 'Rubber', 240, [0, 1, 0]); add(tube(.026, .05, 14).rotateX(Math.PI / 2 - .47), 'Graphite', m4(s * .78, SILL - .02, zl + .05), 240)
  }
  beam([0, SILL - .08, zl + .04], [0, TOP + .03, zt + .01], .07, .10, 'Liner', 210, [0, 0, 1], true); beam([-1.56, SILL - .05, zl + .04], [1.56, SILL - .05, zl + .04], .10, .12, 'Liner', 210, [0, 1, 0], true); beam([-1.54, TOP + .05, zt - .02], [1.54, TOP + .05, zt - .02], .15, .15, 'Liner', 160, [0, 1, 0], true); screws([-1.4, TOP - .005, zt - .09], [1.4, TOP - .005, zt - .09], 16, [0, -.6, -1], 170)
  for (const s of [-1, 1]) { beam([s * .045, SILL + .015, zl - .005], [s * 1.47, SILL + .015, zl - .005], .024, .03, 'Rubber', 200, [0, 1, 0]); beam([s * .045, TOP - .03, zt + .015], [s * 1.40, TOP - .03, zt + .015], .024, .03, 'Rubber', 180, [0, 1, 0]); beam([s * .048, SILL, zl - .005], [s * .048, TOP - .02, zt + .012], .02, .03, 'Rubber', 200); beam([s * 1.468, SILL, zl - .005], [s * 1.39, TOP - .02, zt + .012], .02, .03, 'Rubber', 200) }
  // The roof: quilted mats between ribs, a panel of switches over the windscreen, two flat lamps.
  add(block(3.0, .05, 4.7, .01), 'Liner', m4(0, 2.30, 4.2), 150); for (const [z, d] of [[5.86, .86], [4.88, .86], [3.90, .86], [2.92, .86]]) { for (const x of [-1.0, 0, 1.0]) add(pillow(.93, .09, d, .04, 4), 'Quilt', m4(x, 2.245, z), 235); beam([-1.45, 2.225, z - .49], [1.45, 2.225, z - .49], .07, .07, 'Liner', 140, [0, 1, 0]) } for (const z of [4.88, 2.92]) { add(block(.34, .03, .13, .008), 'Alloy', m4(0, 2.192, z), 150); add(block(.29, .02, .085, .006), 'Screen', m4(0, 2.180, z), 150) }
  add(pillow(1.02, .13, .40, .03), 'Graphite', m4(0, 2.16, 6.00, .28), 150); for (let i = 0; i < 9; i++) { const x = -.40 + i * .10; add(turned([[.0, 0], [.026, 0], [.026, .012], [.018, .02], [0, .02]], 14).rotateX(Math.PI), 'Alloy', m4(x, 2.099, 5.94, .28), 170); add(tube(.008, .05, 8), i === 3 ? 'Signal' : 'BoltsChrome', m4(x, 2.072, 5.94, .28 + (i % 3 ? .35 : -.35)), 190); add(block(.05, .012, .03, .004), i % 4 ? 'Ceramic' : 'Screen', m4(x, 2.083, 6.04, .28), 180) }

  // --- the nose, lower than the real one, so that the ground is seen earlier
  add(block(2.96, .06, 1.02, .02), 'HullArmorLight', m4(0, .74, 7.60, .16), 245); for (const s of [-1, 1]) { add(block(.10, .09, 1.06, .02), 'HullArmorSlate', m4(s * 1.45, .765, 7.60, .16), 245); add(block(.46, .05, .40, .015), 'HullArmorMid', m4(s * .74, .785, 7.55, .16), 245); for (const dx of [-.18, .18]) for (const dz of [-.15, .15]) add(tube(.018, .02, 8), 'BoltsChrome', m4(s * .74 + dx, .815 - dz * .16, 7.55 + dz, .16), 245); pipe([s * 1.05, .74, 8.02], [s * 1.05, .90, 8.02], .022, 'HullDarkSteel', 245) }
  for (let i = 0; i < 7; i++) add(block(.34, .02, .05, .006), 'Graphite', m4(0, .800 - i * .010, 7.36 + i * .075, .16 + .5), 230); pipe([-1.05, .90, 8.02], [1.05, .90, 8.02], .026, 'HullDarkSteel', 245); add(block(3.0, .34, .10, .02), 'HullArmorSlate', m4(0, .52, 8.12, -.1), 230)

  // --- dashboard: a soft top that falls towards the windscreen, a leaning panel under it, a binnacle before the driver
  add(rail([[7.02, .84], [6.10, .975], [5.98, .98], [5.93, .955], [5.95, .915], [6.05, .90], [7.02, .72]], 3.02, .02), 'Pad', null, 215); add(rail([[7.0, .80], [6.06, .925], [6.17, .66], [6.10, .62], [6.10, .56], [6.42, .30], [7.0, .30]], 2.98, .012), 'HullDarkSteel', null, 140); screws([-1.4, .605, 6.09], [1.4, .605, 6.09], 14, [0, 0, -1], 130)
  const face = panel
  add(pillow(.914, .515, .30, .044), 'Graphite', face(.62, 1.18, -.145), 195)
  add(pillow(.867, .36, .020, .009), 'HullDarkSteel', face(.62, 1.24, -.004), 190)
  add(pillow(.97, .049, .40, .019), 'Pad', face(.62, 1.445, -.125), 210)
  for (const s of [-1, 1]) for (const d of [-1, 1]) add(tube(.011, .009, 6).rotateX(Math.PI / 2), 'Alloy', face(.62 + s * .398, 1.24 + d * .145, .009), 190)
  for (const [x, y] of DIALS) {
    add(turned([[.14, -.014], [.16, -.012], [.165, .008], [.162, .026], [.147, .039], [.142, .03], [.142, -.012]], 56).rotateX(-Math.PI / 2), 'Alloy', face(x, y), 215)
    add(new T.TorusGeometry(.142, .005, 8, 56), 'Rubber', face(x, y, .022), 180)
    add(tube(.145, .009, 48).rotateX(Math.PI / 2), 'Ink', face(x, y, .009), 190)
  }
  // The feet: two rows of slots with a slider each, front on top. Beside it switches, a radio, paper.
  add(pillow(.44, .36, .12, .025), 'Graphite', face(FEET, 1.10, -.055), 190); for (let i = 0; i < 8; i++) { const x = FEET + (i % 4 - 1.5) * .085, y = 1.10 + (i < 4 ? .078 : -.078); add(block(.028, .135, .006, .002), 'Ink', face(x, y, .008), 190); add(block(.056, .0035, .004, .001), 'Screen', face(x, y, .010), 180) }
  add(pillow(.62, .27, .10, .02), 'HullArmorSlate', face(-.86, 1.05, -.045), 180); add(block(.27, .10, .012, .004), 'Ink', face(-1.0, 1.10, .010), 180); for (let i = 0; i < 4; i++) add(block(.045 + i % 3 * .02, .008, .004, .001), 'Screen', face(-1.06 + i % 2 * .10, 1.125 - (i >> 1) * .035, .018), 180); for (const [x, y, r] of [[-.78, 1.10, .034], [-.66, 1.10, .026]]) { add(tube(r, .05, 24).rotateX(Math.PI / 2), 'Alloy', face(x, y, .03), 200); add(block(.006, r * .8, .006, .001), 'Ceramic', face(x, y + r * .4, .056), 200) }
  for (let i = 0; i < 10; i++) add(pillow(.034, .030, .03, .008, 2), i % 4 === 1 ? 'Signal' : i % 3 ? 'Ceramic' : 'Graphite', face(-1.10 + i * .053, .985, .016), 200)
  for (const x of [1.24, -1.36]) { add(turned([[.075, -.02], [.088, -.01], [.088, .015], [.072, .02]], 28).rotateX(-Math.PI / 2), 'Graphite', face(x, 1.0), 190); for (let i = 0; i < 4; i++) add(block(.135 - Math.abs(i - 1.5) * .02, .006, .03, .002), 'Graphite', face(x, 1.0 + (i - 1.5) * .034, 0).multiply(m4(0, 0, 0, .6)), 170) }
  pipe([-1.20, .74, 5.98], [-.52, .74, 5.98], .024, 'Rubber', 190); for (const x of [-1.20, -.52]) pipe([x, .74, 5.98], [x, .74, 6.14], .018, 'Alloy', 160)
  add(block(.34, .012, .46, .004), 'Alloy', m4(-.72, .962, 6.42, .147, .22), 225); add(block(.30, .006, .41, .001), 'Paper', m4(-.72, .972, 6.42, .147, .22), 235); add(block(.10, .02, .04, .005), 'BoltsChrome', m4(-.765, .955, 6.61, .147, .22), 225)
  // Electric steering column, dust boot, clamp and indicator stalks. The
  // angled hub, the spring bellows and the driver's two grips share an axis.
  const axis = (x, y, z) => m4(...HELM.at, HELM.tilt).multiply(m4(x, y, z))
  const at = (x, y, z) => new T.Vector3().setFromMatrixPosition(axis(x, y, z)).toArray()
  pipe(at(0, 0, .02), at(0, 0, .40), .046, 'Alloy', 170)
  add(pillow(.19, .174, .285, .042), 'Graphite', axis(0, 0, .31), 170)
  for (let i = 0; i < 5; i++) add(new T.TorusGeometry(.06 + .005 * i, .014, 8, 24), 'Rubber', axis(0, 0, .072 + .023 * i), 130)
  pipe(at(0, -.02, .38), [.62, .62, 6.16], .085, 'HullDarkSteel', 145)
  for (const s of [-1, 1]) {
    pipe(at(s * .07, .015, .217), at(s * .285, .095, .142), .012, 'Alloy', 195)
    add(pillow(.112, .04, .045, .018, 3), 'Graphite', axis(.294 * s, .095, .142), 195)
    add(block(.009, .034, .046, .003), 'Ceramic', axis(.323 * s, .095, .142), 190)
  }
  for (const [x, w] of PEDAL.pads) {
    const pad = m4(x, PEDAL.y, PEDAL.z, PEDAL.tilt)
    pipe([x, PEDAL.y, PEDAL.z + .012], [x, .603, 6.21], .022, 'HullDarkSteel', 125)
    add(pillow(w, 2 * PEDAL.half, 2 * PEDAL.depth, .015, 3), 'Rubber', pad, 125)
    for (let i = -3; i <= 3; i++) add(block(w - .02, .012, .012, .003), 'Graphite', pad.clone().multiply(m4(0, .024 * i, -.019)), 140)
  }
  // Bolted console, selector gaiter, mechanical hand brake.
  add(pillow(.354, .394, 1.372, .04), 'HullArmorSlate', m4(0, .375, 4.825), 150)
  add(pillow(.334, .037, 1.305, .017), 'Graphite', m4(0, .583, 4.825), 170)
  add(pillow(.322, .13, .57, .05), 'Pad', m4(0, .644, 4.49), 185)
  add(pillow(.237, .025, .366, .011), 'Alloy', m4(-.024, .611, 5.22), 205)
  add(pillow(.158, .018, .304, .009), 'Rubber', m4(-.024, .623, 5.22), 150)
  for (let i = 0; i < 4; i++) add(new T.TorusGeometry(.066 - .01 * i, .012, 7, 24).rotateX(Math.PI / 2), 'Graphite', m4(-.024, .64 + .018 * i, 5.22), 155)
  pipe([-.024, .627, 5.22], [-.024, .853, 5.169], .017, 'BoltsChrome', 205)
  add(pillow(.102, .088, .134, .039), 'Rubber', m4(-.024, .875, 5.164, -.17), 190)
  add(pillow(.068, .019, .089, .009), 'Signal', m4(-.024, .914, 5.158, -.17), 210)
  pipe([.129, .60, 4.85], [.129, .72, 5.13], .021, 'Alloy', 150)
  pipe([.129, .662, 4.994], [.129, .742, 5.18], .032, 'Rubber', 180)
  // Raised deck closes the open gap to the running boards.
  add(block(3.52, .15, 5.26, .011), 'HullArmorSlate', m4(0, .108, 4.48), 130)
  for (let i = 0; i < 30; i++) add(block(3.41, .009, .028, .003), 'HullDarkSteel', m4(0, .186, 2 + i * .163), 145)
  for (const [x, , z] of SEATS) {
    add(block(.918, .016, .922, .005), 'Rubber', m4(x, .195, z + .804), 135)
    for (let j = -5; j <= 5; j++) add(block(.015, .009, .825, .003), 'Graphite', m4(x + j * .078, .205, z + .804), 146)
  }
  add(block(3.3, 2.2, .06, .02), 'Liner', m4(0, 1.2, back), 140); add(pillow(.90, 1.52, .06, .025), 'HullArmorMid', m4(0, .92, back + .05), 150); add(new T.TorusGeometry(.14, .016, 10, 32), 'Signal', m4(0, .98, back + .13), 120); for (const a of [0, 1.05, 2.1]) add(tube(.010, .27, 8), 'Alloy', m4(0, .98, back + .13, 0, 0, a), 110); add(turned([[0, 0], [.075, .01], [.08, .04], [.08, .40], [.05, .47], [.025, .49], [.025, .54], [0, .54]], 24), 'Signal', m4(1.18, .55, back + .16), 110); add(tube(.083, .03, 24), 'Alloy', m4(1.18, .82, back + .16), 110)

  // --- seats: a frame, a cushion and a back of sewn rolls, belts over them
  for (const [x, , z] of SEATS) {
    const at = (g, look, m, open) => add(g, look, m4(x, 0, z).multiply(m), open)
    at(pillow(.551, .205, .434, .025, 2), 'HullDarkSteel', m4(0, .301, -.112), 107)
    for (const q of [-1, 1]) {
      if (x !== SEATS[0][0] || z !== SEATS[0][2]) {
        const {half, y, reach} = BRACE, a = q * half
        at(block(.065, .16, .60, .018), 'HullArmorSlate', m4(a, .592, .184), 144)
        at(pillow(.093, .099, .51, .031), 'Pad', m4(a, .699, .175), 171)
        at(tube(.021, y - .47, 18), 'Alloy', m4(a, (y + .47) / 2 + .106, reach), 179)
        at(tube(.029, .19, 18), 'Rubber', m4(a, y, reach), 204)
        for (const end of [-1, 1]) at(tube(.031, .015, 18), 'Signal', m4(a, y + end * .099, reach), 192)
      }
      at(block(.067, .08, .724), 'Alloy', m4(q * .263, .237, -.017), 137)
      at(block(.055, .212, .464), 'Graphite', m4(q * .261, .353, -.081), 126)
      for (const end of [-.30, .302]) at(tube(.018, .012, 6), 'BoltsChrome', m4(q * .263, .279, end), 160)
      at(pillow(.085, .24, .091, .023, 3), 'Graphite', m4(q * .379, .563, -.03, -.16), 163)
      at(pillow(.067, .027, .051, .012, 2), 'Signal', m4(q * .379, .679, -.049, -.16), 199)
    }
    at(pillow(.64, .10, .62, .04), 'Graphite', m4(0, .44, .06, -.10), 110); for (let i = 0; i < 5; i++) at(pillow(.50, .12, .15, .05), 'Seat', m4(0, .515 + (i - 2) * .013, -.20 + i * .125, -.10), 150)
    at(pillow(.62, .98, .10, .04), 'HullArmorSlate', m4(0, .96, -.40, -.14), 180); at(pillow(.46, .34, .05, .02), 'Seat', m4(0, .74, -.44, -.14), 170); at(pillow(.47, .05, .06, .02), 'Harness', m4(0, .92, -.47, -.14), 170); for (let i = 0; i < 6; i++) at(pillow(.48, .165, .13, .055), 'Seat', m4(0, .62 + i * .145, -.27 - i * .0205, -.14), 160); at(pillow(.36, .22, .13, .055), 'Seat', m4(0, 1.60, -.43, -.14), 170); for (const q of [-.09, .09]) at(tube(.012, .2, 10), 'BoltsChrome', m4(q, 1.46, -.42, -.14), 150)
    for (const s of [-1, 1]) { at(pillow(.12, .17, .58, .055), 'Seat', m4(s * .295, .53, .06, -.10), 150); at(pillow(.12, .80, .19, .055), 'Seat', m4(s * .285, .94, -.29, -.14), 150); at(pillow(.052, .84, .014, .006, 2), 'Harness', m4(s * .13, 1.02, -.232, -.14), 170); at(pillow(.075, .05, .02, .006, 2), 'Alloy', m4(s * .13, 1.12, -.232, -.14), 180) }
  }
  return list
}
// What moves in it, each in the axes of its own bone.
export function wheel(tube, block) {
  const r = HELM.radius
  const list = [
    [new T.TorusGeometry(r, .026, 18, 88), 'Rubber'],
    [new T.TorusGeometry(r - .016, .003, 6, 88), 'Harness', m4(0, 0, -.02)],
    [tube(.074, .09, 32).rotateX(Math.PI / 2), 'HullDarkSteel', m4(0, 0, .037)],
    [pillow(.207, .154, .09, .041), 'Pad', m4(0, -.005, 0)],
    [tube(.044, .012, 32).rotateX(Math.PI / 2), 'Alloy', m4(0, 0, -.045)],
    [tube(.037, .015, 32).rotateX(Math.PI / 2), 'Graphite', m4(0, 0, -.047)]
  ]
  for (const a of [-1.83, 1.83, Math.PI]) {
    const at = (x, y, z) => m4(0, 0, 0, 0, 0, a).multiply(m4(x, y, z))
    list.push([pillow(.063, .191, .033, .014, 3), 'Graphite', at(0, .149, .005)],
      [pillow(.043, .129, .013, .006, 2), 'Alloy', at(0, .15, -.011)],
      [pillow(.019, .084, .013, .006, 2), 'Rubber', at(0, .154, -.013)])
  }
  for (let i = -1; i <= 1; i++) list.push([block(.008, .037 - .016 * Math.abs(i), .004, .001), 'Ceramic', m4(i * .013, 0, -.055, 0, 0, -.31)])
  list.push([new T.TorusGeometry(r, .027, 14, 8, .149), 'Signal', m4(0, 0, 0, 0, 0, Math.PI / 2 - .0745)])
  return list.map(([g, l, m]) => [g, l, m, 222])
}
// Through the full droop and steering envelope the tracks stop at ±.74,
// leaving a clear lane to both hatches. Rungs meet the vertical hand rails.
export function ladders(tube, block) {
  const {x, half, low, high, pitch} = LADDER, list = []
  for (const side of [1, -1]) {
    for (const z of [-half, half]) {
      list.push([tube(.0285, high - low + .05, 14), 'HullTitanium', m4(side * x, (high + low) / 2, z)])
      for (const y of [.21, 1.473]) list.push([tube(.028, .54, 14).rotateZ(Math.PI / 2), 'HullGunmetal', m4(side * (x - .267), y, z)])
      for (const y of [low + .18, -.24, 1.235]) list.push([tube(.033, .126, 14), 'HullSignalRed', m4(side * x, y, z)])
    }
    for (let y = low; y < .29; y += pitch) {
      list.push([block(.128, .064, half * 2 + .045, .01), 'HullGunmetal', m4(side * x, y, 0)])
      for (const z of [-.248, .248]) list.push([block(.015, .046, .13, .006), 'HullHazardYel', m4(side * (x + .062), y, z)])
    }
  }
  return list
}
export const needle = block => [[block(.011, .139, .005, .002), 'Screen', m4(0, .046, 0), 230], [new T.CylinderGeometry(.016, .016, .012, 16).rotateX(Math.PI / 2), 'Graphite', null, 220]]
export const slider = block => [[block(.044, .020, .016, .004), 'Screen', null, 220]]
// The panes from inside: dust on them, which the wipers have pushed aside. `at` is the place in the pane in metres, z 1 where wiped.
export function film() {
  const pos = [], at = [], idx = []; for (const {wiped, at: c} of WINDOWS) { const n = pos.length / 3, w = Math.hypot(c[1][0] - c[0][0], c[1][2] - c[0][2]), h = Math.hypot(c[3][1] - c[0][1], c[3][2] - c[0][2]); c.forEach((p, i) => { pos.push(...p); at.push(i === 1 || i === 2 ? w : 0, i > 1 ? h : 0, wiped ? 1 : 0) }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new T.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g
}
