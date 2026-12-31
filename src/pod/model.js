// The pod, part by part, as somebody would build it: a skin of plates on a frame, a door on two hinges with a strut on
// each side, legs with sleeve and rod, and a cabin with a seat, a store, a desk and a window. Metres, the pod's frame.
import {Shop, hullSheet, rect, rounded, disc} from './shape.js'
import {HULL, FLOOR, CEILING, ROOM, DOOR, PANE, RAMP, RAIL, LEG, strut} from './plan.js'

// What parts are made of; paint.js gives each its look.
export const M = {hull: 0, dark: 1, signal: 2, metal: 3, rod: 4, rubber: 5, liner: 6, cloth: 7, plastic: 8, tread: 9, nozzle: 10, lamp: 11, strap: 12, olive: 13, gas: 14, cable: 15, pad: 16, paper: 17}
export const DESK = {screen: {x: .30, y: FLOOR + .86, z: -1.075, w: .54, h: .3375, lean: -.62}}
// What hangs loose in the cabin, by the point it hangs from.
export const LOOSE = {bulb: {x: 1.02, y: CEILING - .012, z: .62, long: .34}, bulb2: {x: .37, y: CEILING - .02, z: -1.05, long: .34}, // the second one hangs in the upper corner of the view out of the window
  tag: {x: -.56, y: PANE.high - .008, z: -1.185, long: .17}, strap: [{x: -.62, y: CEILING - .085, z: .30, long: .20}, {x: .42, y: CEILING - .085, z: .52, long: .20}]}
export const LAMPS = {ceiling: {x: 0, y: CEILING - .045, z: .12, w: .66, d: .20}, door: {x: 0, y: 3.150, z: 1.262}, mast: {x: -.98, y: 4.05, z: -.72}}

const {half: A, deep: B, low: LOW, wall: WALL, shoulder: SH, roof: ROOF, thick: TH} = HULL, D = DOOR, P = PANE, PI = Math.PI
const IN = {half: A - TH, deep: B - TH, corner: HULL.corner - TH, wall: 2.80, shoulder: .2}

export const SHEET = 2048 // points along the sheet of baked light
export function buildModel(size = SHEET) {
  const S = new Shop(), out = hullSheet(HULL), inn = hullSheet(IN, true), back = out.around / 2, front = 0
  const edgeBolts = (x0, y0, x1, y1, step, put) => { const nx = Math.max(1, Math.round((x1 - x0) / step)), ny = Math.max(1, Math.round((y1 - y0) / step)); for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; put(x, y0); put(x, y1) } for (let i = 1; i < ny; i++) { const y = y0 + (y1 - y0) * i / ny; put(x0, y); put(x1, y) } }
  // Something small at a place of the hull, its z axis out of the wall.
  const o = [0, 0, 0, 0, 0, 0], on = (sheet, s, v, d, fn) => { sheet.map(s, v, d, 0, 0, 1, o); S.face(o[0], o[1], o[2], o[3], o[4], o[5]); fn(); S.done() }

  // ---- outside ----
  S.into('hull').use(M.dark, {inside: 0})
  { // the frame under the plates, seen only in the joints
    const door = rect(-D.half - .03, .70, D.half + .03, D.high + .03, .12), pane = rect(back - P.half - .03, P.low - .03, back + P.half + .03, P.high + .03, .16), seam = back / 2
    S.use(M.dark, {tone: .25, dense: .5}).slab(rect(-seam, LOW, seam, out.top, 0), {holes: [door], thick: .03, base: -.032, bevel: .001, sheet: out, sides: false}); S.slab(rect(seam, LOW, out.around - seam, out.top, 0), {holes: [pane], thick: .03, base: -.032, bevel: .001, sheet: out, sides: false})
  }
  const plate = (s0, v0, s1, v1, {t = .011, mat = M.hull, tone = .5, r = .014, step = .15, screws = true, holes} = {}) => {
    const g = .0045; S.use(mat, {tone}).slab(rect(s0 + g, v0 + g, s1 - g, v1 - g, r, 3), {thick: t, bevel: .0028, sheet: out, holes})
    if (screws) { S.use(M.metal, {tone: .4}); edgeBolts(s0 + .026, v0 + .026, s1 - .026, v1 - .026, step, (s, v) => on(out, s, v, t, () => S.screw(0, 0, 0, .0062))) }
  }
  const c1 = out.marks[0], side0 = out.marks[1], side1 = out.marks[2], tones = [.46, .54, .5, .58, .43, .52]
  for (const i of [1, -1]) { // left and right half
    const p = (a, b, c, d, more) => i > 0 ? plate(a, b, c, d, more) : plate(-c, b, -a, d, more), k = i > 0 ? 0 : 3
    p(.735, .985, 1.62, 1.72, {tone: tones[k]}); p(.735, 1.72, 1.62, 2.40, {tone: tones[k + 1]}); p(.735, 2.40, 1.62, 2.90, {tone: tones[k + 2]})
    p(1.62, .985, 2.665, 1.55, {tone: tones[(k + 2) % 6]}); p(2.665, .985, 3.71, 1.55, {tone: tones[(k + 4) % 6]}); p(1.62, 1.55, 3.71, 2.40, {tone: tones[(k + 1) % 6]}); p(1.62, 2.40, 2.665, 2.90, {tone: tones[(k + 5) % 6]}); p(2.665, 2.40, 3.71, 2.90, {tone: tones[(k + 3) % 6]})
    p(3.71, .985, 4.265, 1.72, {tone: tones[(k + 1) % 6]}); p(3.71, 1.72, 4.265, 2.40, {tone: tones[(k + 4) % 6]}); p(3.71, 2.40, 4.265, 2.90, {tone: tones[k]})
    p(4.265, .985, back, 1.585, {tone: tones[(k + 2) % 6]})
    // The shoulder in long bent plates.
    p(.735, 2.90, 1.62, out.top, {tone: tones[(k + 3) % 6], step: .2}); p(1.62, 2.90, 3.71, out.top, {tone: tones[k], step: .2}); p(3.71, 2.90, 4.265, out.top, {tone: tones[(k + 2) % 6], step: .2})
    // A heavy band below takes the legs.
    p(.735, LOW, 1.62, .985, {t: .024, mat: M.dark, tone: .5, step: .11}); p(1.62, LOW, 3.71, .985, {t: .024, mat: M.dark, tone: .56, step: .13}); p(3.71, LOW, back, .985, {t: .024, mat: M.dark, tone: .47, step: .13})
  }
  plate(-.735, 2.985, .735, out.top, {tone: .5, step: .2}); plate(4.265, 2.955, out.around - 4.265, out.top, {tone: .55, step: .2})
  S.use(M.hull, {tone: .52}).at(0, ROOF, 0, -PI / 2).slab(rounded([[-A + SH, -B + SH], [A - SH, -B + SH], [A - SH, B - SH], [-A + SH, B - SH]], HULL.corner - SH, 8), {thick: .012, base: -.006, bevel: .003}).done()

  // Door frame: a deep ring; its inner side is the doorway.
  const gate = rect(-D.half, D.low, D.half, D.high, D.corner, 7)
  S.use(M.dark, {tone: .55, dense: 1.2}).at(0, 0, B).slab(rounded([[-.73, .70], [.73, .70], [.73, 2.975], [-.73, 2.975]], .07, 5), {holes: [gate], thick: .205, base: -.175, bevel: .006, seg: 3}).done()
  S.use(M.metal, {tone: .5}); for (const y of [.86, 1.15, 1.45, 1.75, 2.05, 2.35, 2.62]) for (const i of [1, -1]) S.at(0, 0, B + .03).bolt(i * .672, y, 0, .0085, {turn: y * 7 + i}).done()
  for (const x of [-.5, -.25, 0, .25, .5]) S.at(0, 0, B + .03).bolt(x, .738, 0, .0085, {turn: x * 9}).done()
  { const r = .024, h = D.half + r, l = D.low - r, t = D.high + r, k = rect(-h, l, h, t, D.corner + r, 8); S.use(M.rubber, {tone: .4}).tube(k.map(p => [p[0], p[1], B + .034]), .013, {closed: true, seg: 8}); S.tube(k.map(p => [p[0] * 1.03, 1.78 + (p[1] - 1.78) * 1.013, B + .031]), .008, {closed: true, seg: 6}) }
  S.use(M.metal, {tone: .42}).box(0, FLOOR - .002, B - .06, 1.0, .012, .23, {bevel: .004}) // sill plate, polished by boots

  // Window frame, bolted like a pressure window.
  S.at(0, 0, -B, 0, PI)
  const hole = rect(-P.half, P.low, P.half, P.high, P.corner, 8)
  S.use(M.dark, {tone: .5, dense: 1.2}).slab(rounded([[-1.06, 1.59], [1.06, 1.59], [1.06, 2.95], [-1.06, 2.95]], .25, 8), {holes: [hole], thick: .21, base: -.175, bevel: .007, seg: 3})
  S.use(M.metal, {tone: .5}); { const ring = rounded([[-.992, 1.655], [.992, 1.655], [.992, 2.885], [-.992, 2.885]], .205, 6), L = []; let sum = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; L.push(sum); sum += Math.hypot(q[0] - p[0], q[1] - p[1]) }); const n = 44; for (let k = 0; k < n; k++) { const at = sum * k / n; let i = L.findLastIndex(v => v <= at); const p = ring[i], q = ring[(i + 1) % ring.length], t = (at - L[i]) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1); S.bolt(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, .035, .0092, {turn: k * 1.7}) } }
  S.use(M.rubber, {tone: .35}); for (const [r, z] of [[.012, -.028], [.012, -.075]]) S.tube(rect(-P.half + r * .4, P.low + r * .4, P.half - r * .4, P.high - r * .4, P.corner, 8).map(p => [p[0], p[1], z]), r, {closed: true, seg: 8})
  // A wiper of the simplest kind and a rail to hold on to while cleaning.
  S.use(M.signal, {tone: .5}).tube([[-.86, 1.50, .012], [-.86, 1.50, .085], [-.30, 1.50, .085], [-.30, 1.50, .012]], .013, {bend: .035}); S.use(M.dark, {tone: .5}); for (const x of [-.86, -.30]) S.at(x, 1.50, .012, PI / 2).lathe([[.03, 0], [.03, .008], [.016, .012]], {seg: 16}).done()
  S.done()

  // Hinges: two lugs on the hull, a knuckle on the door between them, one pin.
  for (const x of [-.36, .36]) {
    S.use(M.dark, {tone: .6}).at(x, 0, B + .028)
    S.box(0, D.hinge.y + .03, .012, .20, .15, .024, {bevel: .004, r: .012})
    for (const i of [-1, 1]) { S.at(i * .066, 0, 0, 0, PI / 2).slab(rounded([[.01, D.hinge.y - .055], [.01, D.hinge.y + .085], [-.055, D.hinge.y + .04], [-.095, D.hinge.y], [-.055, D.hinge.y - .045]], [.004, .004, .03, .036, .03], 5), {thick: .02, base: -.01, bevel: .003, back: true}).done() }
    S.use(M.metal, {tone: .45}); for (const i of [-1, 1]) for (const y of [-.018, .078]) S.bolt(i * .088, D.hinge.y + y, .024, .0085, {turn: x + y * 40})
    S.at(-.088, D.hinge.y, D.hinge.z - B - .028, 0, 0, -PI / 2).lathe([[0, 0], [.021, 0], [.021, .012], [.0145, .014], [.0145, .162], [.021, .164], [.021, .176], [0, .176]], {seg: 18, bevel: .002}).done(); S.done()
  }
  // Where the struts stand.
  for (const i of [1, -1]) { const f = D.strut.foot, x = i * D.strut.x; S.use(M.dark, {tone: .6}).at(x, f.y, B + .03).box(0, -.005, .008, .115, .17, .016, {bevel: .003, r: .012}); for (const k of [-1, 1]) S.at(k * .036, 0, 0, 0, PI / 2).slab(rounded([[-.01, -.05], [-.01, .05], [-.065, .028], [-.095, 0], [-.065, -.03]], [.003, .003, .02, .03, .02], 5), {thick: .014, base: -.007, bevel: .002, back: true}).done(); S.use(M.metal); for (const k of [-1, 1]) for (const y of [-.068, .058]) S.bolt(k * .038, y, .016, .0075, {turn: y * 30}); S.at(-.052, 0, f.z - B - .03, 0, 0, -PI / 2).lathe([[0, 0], [.017, 0], [.017, .1], [0, .1]], {seg: 14}).done(); S.done() }
  // Hand rails left and right of the door.
  for (const i of [1, -1]) { S.use(M.signal, {tone: .55}).tube([[i * .845, 1.38, B + .005], [i * .845, 1.38, B + .085], [i * .845, 2.12, B + .085], [i * .845, 2.12, B + .005]], .0155, {bend: .04, seg: 12}); S.use(M.dark, {tone: .55}); for (const y of [1.38, 2.12]) S.at(i * .845, y, B + .009, PI / 2).lathe([[.036, 0], [.036, .009], [.02, .014]], {seg: 18}).done() }
  // Lamp over the door in a guard.
  { const l = LAMPS.door; S.use(M.dark, {tone: .5}).at(l.x, l.y, l.z, .30); for (const x of [-.11, .11]) S.at(x, 0, 0, 0, PI / 2).slab(rounded([[.05, -.10], [.05, .02], [-.05, .02], [-.075, -.075]], .012, 4), {thick: .012, base: -.006, bevel: .002, back: true}).done(); S.box(0, 0, 0, .34, .10, .12, {bevel: .008, r: .02}); S.use(M.lamp, {tone: .2}).box(0, 0, .063, .27, .062, .014, {bevel: .004, r: .012}); S.use(M.metal, {tone: .4}); for (const x of [-.09, 0, .09]) S.tube([[x, -.052, .05], [x, -.045, .088], [x, .045, .088], [x, .052, .05]], .0032, {bend: .012, seg: 6}); S.tube([[-.15, 0, .05], [-.145, 0, .088], [.145, 0, .088], [.15, 0, .05]], .0032, {bend: .012, seg: 6}); S.done() }

  // Left side (+X): a service hatch, two gas bottles, a cable duct.
  S.at(A + .011, 0, 0, 0, PI / 2) // here x runs to -Z, y up, z out of the wall
  S.use(M.hull, {tone: .62}).slab(rect(-.05, 1.66, .62, 2.30, .05, 5), {thick: .014, bevel: .004}); S.use(M.rubber, {tone: .4}).tube(rect(-.058, 1.652, .628, 2.308, .055, 5).map(p => [p[0], p[1], .003]), .005, {closed: true, seg: 6})
  S.use(M.metal, {tone: .45}); for (const y of [1.80, 2.16]) { S.at(-.048, y, .012).box(0, 0, .006, .05, .075, .012, {bevel: .002}).done(); S.at(-.062, y - .045, .018).lathe([[0, 0], [.011, 0], [.011, .09], [0, .09]], {seg: 12}).done() }
  for (const y of [1.84, 2.12]) { S.use(M.dark, {tone: .4}).at(.55, y, .014, PI / 2).lathe([[.036, 0], [.036, .004], [.03, .006], [0, .006]], {seg: 20}).done(); S.use(M.metal, {tone: .5}).box(.55, y, .026, .013, .054, .012, {bevel: .002}) }
  for (let k = 0; k < 7; k++) S.use(M.dark, {tone: .45}).at(.24, 1.86 + k * .045, .014, .45).box(0, 0, .002, .30, .036, .004, {bevel: .0015}).done()
  for (const [x, t] of [[-.30, .5], [-.52, .42]]) { // bottles
    S.use(M.gas, {tone: t}).at(x, 1.09, .105).lathe([[0, 0], [.055, .004], [.088, .035], [.093, .075], [.093, .72], [.082, .79], [.05, .835], [.03, .85], [.03, .875], [0, .875]], {seg: 28, bevel: .001, smooth: .7}).done()
    S.use(M.metal, {tone: .45}).at(x, 1.965, .105).lathe([[.017, 0], [.017, .05], [.026, .052], [.026, .066], [0, .066]], {seg: 14}).done(); S.use(M.signal, {tone: .4}).at(x, 2.033, .105).lathe([[.004, 0], [.032, .002], [.034, .012], [.028, .018], [0, .018]], {seg: 10, bevel: .002}).done()
    S.use(M.rubber, {tone: .5}).tube([[x, 1.99, .13], [x, 1.99, .19], [x + .02, 2.12, .16], [x + .03, 2.22, .05], [x + .03, 2.22, .0]], .009, {bend: .05})
  }
  for (const y of [1.24, 1.68]) { S.use(M.metal, {tone: .4}); S.tube([[-.655, y, .0], [-.655, y, .10], [-.60, y, .203], [-.22, y, .203], [-.165, y, .10], [-.165, y, .0]], .0095, {bend: .05, seg: 6}); S.box(-.41, y, .204, .06, .035, .014, {bevel: .002}); for (const x of [-.655, -.165]) S.bolt(x, y - .028, .001, .007) }
  S.use(M.dark, {tone: .5}).box(-.41, 1.055, .10, .50, .025, .205, {bevel: .003}); for (const x of [-.62, -.2]) S.at(x, 1.0, .09, 0, PI / 2).slab([[-.09, -.0], [.09, .045], [-.09, .045]].map(p => [p[0], p[1]]), {thick: .012, base: -.006, bevel: .002, back: true}).done()
  S.done()

  // Right side (-X): a radiator with fins, a ladder of three rungs to the roof.
  S.at(-A - .011, 0, 0, 0, -PI / 2)
  S.use(M.dark, {tone: .55}).box(-.10, 1.98, .02, .96, .62, .026, {bevel: .004, r: .02}); S.use(M.metal, {tone: .62, dense: .6}); for (let k = 0; k < 24; k++) S.box(-.10 - .43 + k * .0374, 1.98, .052, .0035, .56, .045, {bevel: .001, r: .001, seg: 1})
  S.use(M.dark, {tone: .5}); for (const x of [-.565, .365]) S.box(x, 1.98, .05, .026, .62, .07, {bevel: .003}); for (const x of [-.565, .365]) for (const y of [1.72, 2.24]) { S.use(M.metal); S.bolt(x, y, .085, .008) }
  S.use(M.rubber, {tone: .45}); for (const x of [.24, .29]) S.tube([[x, 1.69, .045], [x, 1.52, .05], [x + .03, 1.32, .035], [x + .03, 1.12, .035], [x + .03, 1.02, .0]], .013, {bend: .06}); S.use(M.metal, {tone: .4}); for (const y of [1.18, 1.40]) S.box(.295, y, .035, .12, .02, .04, {bevel: .003})
  for (const y of [1.18, 1.52, 1.86, 2.20, 2.54]) { S.use(M.signal, {tone: .5}).tube([[.52, y, .0], [.52, y, .11], [.86, y, .11], [.86, y, .0]], .0135, {bend: .03, seg: 10}); S.use(M.dark, {tone: .5}); for (const x of [.52, .86]) S.at(x, y, .0, PI / 2).lathe([[.03, 0], [.03, .007], [.017, .011]], {seg: 14}).done() }
  S.done()

  // Roof: ribs, a hatch, an antenna, a mast lamp, thruster blocks.
  S.use(M.dark, {tone: .52}); for (const x of [-.55, .55]) S.box(x, ROOF + .025, 0, .07, .045, 1.9, {bevel: .006})
  S.use(M.hull, {tone: .56}).at(.05, ROOF + .006, -.1).lathe([[.36, 0], [.36, .035], [.33, .045], [.30, .075], [0, .085]], {seg: 40, bevel: .005}).done(); S.use(M.metal); for (let k = 0; k < 12; k++) S.at(.05 + Math.cos(k * PI / 6) * .343, ROOF + .045, -.1 + Math.sin(k * PI / 6) * .343, -PI / 2).bolt(0, 0, 0, .008, {turn: k}).done()
  { const l = LAMPS.mast; S.use(M.dark, {tone: .5}).at(l.x, ROOF, l.z).lathe([[.07, 0], [.07, .02], [.03, .035], [.022, .06], [.022, .5], [.016, .51], [.016, .86], [0, .86]], {seg: 18}).done(); S.use(M.dark).at(l.x, l.y - .075, l.z).lathe([[0, 0], [.045, .002], [.05, .02], [.05, .035]], {seg: 20}).done(); S.use(M.lamp, {tone: .8}).at(l.x, l.y - .042, l.z).lathe([[.043, 0], [.044, .05], [.03, .075], [0, .083]], {seg: 20, bevel: 0, smooth: 1}).done(); S.use(M.metal); S.tube([[l.x + .3, ROOF, l.z + .1], [l.x + .012, ROOF + .42, l.z + .005]], .004, {seg: 6}); S.tube([[l.x + .02, ROOF, l.z + .32], [l.x + .003, ROOF + .42, l.z + .012]], .004, {seg: 6}) }
  S.use(M.dark, {tone: .4}).at(.92, ROOF, -.78).lathe([[.05, 0], [.05, .03], [.012, .06], [.008, .5], [.004, 1.25], [0, 1.25]], {seg: 10}).done()
  S.use(M.hull, {tone: .6}).at(.62, ROOF + .04, .55, 0, .5).box(0, .06, 0, .34, .14, .26, {bevel: .012, r: .03}); S.use(M.plastic, {tone: .5}).box(0, .06, .134, .22, .07, .01, {bevel: .003}); S.done()
  for (const [x, z] of [[1.02, .92], [-1.02, .92], [1.02, -.92], [-1.02, -.92]]) { const a = Math.atan2(x, z); S.at(x, ROOF - .02, z, 0, a); S.use(M.dark, {tone: .58}).box(0, .045, .02, .20, .15, .16, {bevel: .01, r: .02}); S.use(M.nozzle, {tone: .5}); for (const [ry, dx, dz] of [[PI / 2, .1, 0], [-PI / 2, -.1, 0], [0, 0, .1]]) S.at(dx, .05, .02 + dz * 1.0, 0, ry).at(0, 0, 0, PI / 2).lathe([[.018, 0], [.02, .015], [.034, .06], [.036, .062], [.031, .058], [.012, .008]], {seg: 18, bevel: 0, smooth: 1}).done(2); S.done() }

  // Under the floor: beams, tanks, four small engines, pipes.
  S.use(M.dark, {tone: .4, dense: .6}); S.at(0, LOW + .02, 0, PI / 2).slab(rounded([[-A + .03, -B + .03], [A - .03, -B + .03], [A - .03, B - .03], [-A + .03, B - .03]], .46, 8), {thick: .02, bevel: .002}).done()
  for (const x of [-.72, 0, .72]) S.box(x, LOW - .035, 0, .09, .09, 2.5, {bevel: .008}); for (const z of [-.82, .82]) S.box(0, LOW - .03, z, 2.7, .08, .09, {bevel: .008})
  for (const z of [-.36, .36]) S.use(M.metal, {tone: .55, dense: .6}).at(-.36, LOW - .05, z, 0, 0, 0).at(0, 0, 0, 0, 0, -PI / 2).lathe([[0, -.30], [.08, -.29], [.13, -.24], [.14, -.18], [.14, .18], [.13, .24], [.08, .29], [0, .30]], {seg: 26, bevel: 0, smooth: 1}).done(2)
  for (const x of [-1, 1]) for (const z of [-1, 1]) { S.at(x * .98, LOW, z * .56); S.use(M.nozzle, {tone: .5, dense: .7}).lathe([[.03, -.05], [.06, -.10], [.10, -.198], [.108, -.202], [.105, -.20], [.075, -.12], [.045, -.05], [.05, .0]], {seg: 28, bevel: 0, smooth: 1}); S.use(M.metal, {tone: .4}).lathe([[.052, -.03], [.07, -.025], [.07, .01]], {seg: 20}); S.done() }
  S.use(M.cable, {tone: .5}); S.tube([[-.9, LOW - .03, .2], [-.4, LOW - .07, .02], [.4, LOW - .05, -.05], [.95, LOW - .03, -.3]], .014, {bend: .1}); S.tube([[.3, LOW - .03, .9], [.3, LOW - .08, .3], [.5, LOW - .06, -.7]], .02, {bend: .1})

  // Legs: what is fixed to the frame. The rods and pads are their own parts.
  { const t = LEG.top, f = LEG.foot, dx = f.x - t.x, dy = f.y - t.y, dz = f.z - t.z, l = Math.hypot(dx, dy, dz), n = [dx / l, dy / l, dz / l], at = k => [t.x + n[0] * k, t.y + n[1] * k, t.z + n[2] * k]
    for (const i of [1, -1]) for (const k of [1, -1]) {
      S.flip(i, 1, k); S.use(M.dark, {tone: .55})
      const yaw = Math.atan2(1, 1) // the corner looks out at 45 degrees
      S.at(1.30, 0, 1.18, 0, yaw); S.slab(rounded([[-.17, .66], [.17, .66], [.17, 1.36], [.10, 1.50], [-.10, 1.50], [-.17, 1.36]], .03, 4), {thick: .05, base: .055, bevel: .006, seg: 3}); for (const x of [-.105, .105]) S.at(x, 0, .10, 0, PI / 2).slab(rounded([[.0, .72], [.0, 1.44], [-.075, 1.42], [-.13, 1.33], [-.09, 1.18], [-.03, .74]], [.004, .004, .05, .05, .06, .02], 5), {thick: .018, base: -.009, bevel: .003, back: true}).done(); S.use(M.metal); for (const y of [.71, .86, 1.02, 1.18, 1.34]) for (const x of [-.145, .145]) S.bolt(x, y, .105, .0095, {turn: y * 20 + x}); S.done()
      // Sleeve with its collars, pin at the top.
      S.face(t.x, t.y, t.z, ...n); S.at(0, 0, 0, PI / 2); S.use(M.dark, {tone: .62}).lathe([[0, -.055], [.045, -.05], [.058, -.02], [.058, .10], [.066, .105], [.066, .14], [.058, .145], [.058, .68], [.069, .685], [.069, .76], [.05, .765], [.047, .74]], {seg: 28, bevel: .003}); S.use(M.metal, {tone: .4}).lathe([[.0705, .70], [.0705, .705], [.0705, .74], [.0705, .745]], {seg: 28, bevel: 0}); S.done(2)
      S.at(t.x, t.y, t.z, 0, yaw).at(-.125, 0, 0, 0, 0, -PI / 2).use(M.metal, {tone: .45}).lathe([[0, 0], [.03, 0], [.03, .014], [.021, .016], [.021, .234], [.03, .236], [.03, .25], [0, .25]], {seg: 18}).done(2)
      // Two braces to the frame, a hydraulic line.
      const c = at(.72); S.use(M.metal, {tone: .5}); for (const [x, y, z] of [[1.0, .70, B + .01], [A + .01, .70, .86]]) { S.tube([[x, y, z], c], .017, {seg: 12}); S.face(x, y, z, z > B ? 0 : 1, 0, z > B ? 1 : 0).box(0, 0, .01, .09, .08, .02, {bevel: .003, r: .01}).done() }
      S.use(M.rubber, {tone: .5}).tube([[1.18, .92, B - .02], [1.24, .98, B + .10], [at(.40)[0] - .02, at(.40)[1], at(.40)[2] + .075], [at(.62)[0], at(.62)[1], at(.62)[2] + .07]], .0085, {bend: .08}); S.done()
    }
    // One rod with its pad: made about the ball joint, with the rod pointing back up the leg.
    S.into('foot'); const m = [-n[0], -n[1], -n[2]]; S.face(0, 0, 0, ...m); S.at(0, 0, 0, PI / 2); S.use(M.rod, {tone: .5}).lathe([[.036, .06], [.036, .70], [.036, 1.05]], {seg: 28, bevel: 0}); S.use(M.metal, {tone: .4}).lathe([[.0, -.02], [.040, .0], [.046, .035], [.046, .085], [.036, .09]], {seg: 24}); S.done(2)
    S.into('pad').use(M.metal, {tone: .4}).lathe([[.055, -.085], [.06, -.05], [.052, -.02], [.043, .012]], {seg: 24, bevel: .003})
    S.use(M.dark, {tone: .5}).lathe([[0, -.134], [.20, -.132], [.24, -.122], [.24, -.108], [.225, -.098], [.185, -.092], [.09, -.075], [.05, -.06]], {seg: 40, bevel: .004}); for (let k = 0; k < 8; k++) S.at(0, 0, 0, 0, k * PI / 4).at(.055, 0, 0).slab([[0, -.078], [.155, -.094], [.155, -.086], [.0, -.03]], {thick: .009, base: -.0045, bevel: .0015, back: true}).done(2)
    S.use(M.metal); for (let k = 0; k < 8; k++) S.at(Math.cos((k + .5) * PI / 4) * .115, -.079, Math.sin((k + .5) * PI / 4) * .115, -PI / 2).bolt(0, 0, 0, .0085, {turn: k}).done()
  }
  // Ramp, about its hinge at the sill, lying along +Z.
  S.into('ramp'); { const h = RAMP.half, L = RAMP.long
    S.use(M.tread, {tone: .5}).at(0, 0, 0, -PI / 2).slab(rect(-h + .04, -L + .02, h - .04, -.03, .01, 2).map(p => [p[0], p[1]]), {thick: .006, base: -.006, bevel: .0015}).done()
    S.use(M.dark, {tone: .55}); for (const x of [-h + .02, h - .02]) S.box(x, -.022, L / 2 + .01, .04, .085, L - .02, {bevel: .005, r: .008}); for (let k = 0; k < 6; k++) S.box(0, -.032, .10 + k * (L - .2) / 5, 2 * h - .07, .045, .03, {bevel: .003})
    S.use(M.metal, {tone: .5}); for (let k = 0; k < 14; k++) S.box(0, .004, .13 + k * (L - .24) / 13, 2 * h - .14, .009, .016, {bevel: .003, r: .002, seg: 1})
    S.use(M.metal, {tone: .42}).at(0, -.012, L - .035, .10).box(0, 0, 0, 2 * h, .012, .11, {bevel: .003}).done()
    for (const x of [-.44, -.15, .15, .44]) S.at(x - .06, -.012, 0, 0, 0, -PI / 2).lathe([[0, 0], [.022, 0], [.022, .12], [0, .12]], {seg: 16}).done()
    for (const i of [1, -1]) { const x = i * RAIL.x, a = .16, b = RAIL.to - RAMP.sill.z + .06; S.use(M.signal, {tone: .5}).tube([[x, .0, a], [x, RAIL.high, a], [x, RAIL.high, b - .22], [x, RAIL.high * .52, b], [x, -.01, b]], .017, {bend: .11, seg: 12}); S.tube([[x, RAIL.high * .5, a], [x, RAIL.high * .5, b - .01]], .011, {seg: 10}); S.use(M.dark, {tone: .5}); for (const z of [a, b]) { S.box(i * (h + .012), -.02, z, .028, .075, .09, {bevel: .003}); S.use(M.metal); for (const k of [-1, 1]) S.at(i * (h + .026), -.02, z + k * .03, 0, i * PI / 2).bolt(0, 0, 0, .0065).done(); S.use(M.dark, {tone: .5}) } }
  }
  // Struts: sleeve from the hull upwards, rod from the door downwards.
  S.into('sleeve').use(M.dark, {tone: .55}).lathe([[0, -.022], [.022, -.02], [.026, .0], [.026, .035], [.030, .06], [.034, .065], [.034, .90], [.038, .905], [.038, .955], [.022, .96], [.021, .94]], {seg: 24, bevel: .002}); S.use(M.metal, {tone: .4}).lathe([[.0392, .915], [.0392, .945]], {seg: 24, bevel: 0}); S.at(0, .10, .034, PI / 2).lathe([[.012, -.01], [.012, .02], [.016, .021], [.016, .032], [0, .032]], {seg: 12}).done()
  S.into('rod').use(M.rod, {tone: .5}).lathe([[.0175, -1.08], [.0175, -.06]], {seg: 20, bevel: 0}); S.use(M.metal, {tone: .45}).lathe([[.0175, -.075], [.026, -.065], [.026, -.02], [.024, .0], [.018, .02], [0, .026]], {seg: 20, bevel: .002})

  // ---- the door, about its hinge: it hangs down along -y, z points out ----
  S.into('door'); { const l = D.leaf, w = l.half, H = l.drop, face = .07
    const port = disc(0, -.66, .135, 36), leaf = rounded([[-w, -H], [w, -H], [w, -.075], [-w, -.075]], [.15, .15, .06, .06], 7)
    S.use(M.hull, {tone: .5, dense: 1.3}).slab(leaf, {holes: [port], thick: face - .012, base: .012, bevel: .010, seg: 3, rim: .028})
    // Raised field with a rib around it, as pressed sheet has.
    S.use(M.hull, {tone: .47}).slab(rect(-w + .10, -H + .12, w - .10, -.98, .07, 6), {thick: .010, base: face - .001, bevel: .005}); S.slab(rounded([[-w + .10, -.90], [w - .10, -.90], [w - .10, -.40], [-w + .10, -.40]], .07, 6), {holes: [disc(0, -.66, .19, 36)], thick: .010, base: face - .001, bevel: .005})
    // Porthole: ring, bolts, rubber.
    S.use(M.dark, {tone: .55}).slab(disc(0, -.66, .185, 40), {holes: [port], thick: .022, base: face - .002, bevel: .004}); S.use(M.metal); for (let k = 0; k < 10; k++) S.bolt(Math.cos(k * PI / 5) * .16, -.66 + Math.sin(k * PI / 5) * .16, face + .02, .0072, {turn: k})
    S.use(M.rubber, {tone: .4}).tube(disc(0, -.66, .131, 32).map(p => [p[0], p[1], .045]), .008, {closed: true, seg: 8})
    // Handle: a lever in a dish.
    S.use(M.dark, {tone: .45}).at(.30, -1.20, face + .009, PI / 2).lathe([[.085, 0], [.085, .008], [.075, .012], [.03, .010], [.028, .03], [0, .03]], {seg: 32, bevel: .002}).done(); S.use(M.signal, {tone: .45}).at(.30, -1.20, face + .052, 0, 0, .0).slab(rounded([[-.24, -.018], [-.02, -.032], [.03, -.032], [.03, .032], [-.02, .032], [-.24, .018]], .014, 4), {thick: .016, base: -.008, bevel: .004, back: true, seg: 3}).done(); S.use(M.metal).bolt(.30, -1.20, face + .06, .013)
    // A grab bar, bumpers at the lower corners, ears for the struts, arms to the hinges.
    S.use(M.signal, {tone: .5}).tube([[-.30, -1.55, face], [-.30, -1.55, face + .07], [.30, -1.55, face + .07], [.30, -1.55, face]], .0145, {bend: .035, seg: 12}); S.use(M.dark, {tone: .5}); for (const x of [-.30, .30]) S.at(x, -1.55, face + .009, PI / 2).lathe([[.032, 0], [.032, .008], [.018, .012]], {seg: 16}).done()
    S.use(M.rubber, {tone: .45}); for (const x of [-.43, .43]) S.box(x, -H + .065, face + .012, .15, .06, .03, {bevel: .008, r: .012})
    for (const i of [1, -1]) { const e = D.strut; S.use(M.dark, {tone: .58}); S.box(i * (w - .045), -e.along, face + .008, .09, .22, .016, {bevel: .003, r: .012}); S.box(i * (w + .004), -e.along, face * .5 + .03, .016, .22, .11, {bevel: .003}); for (const x of [.032, .098]) S.at(i * (w + x - .02), -e.along, 0, 0, PI / 2).slab(rounded([[-.05, -.09], [-.05, .09], [-.135, .045], [-e.out - .03, 0], [-.135, -.045]], [.004, .004, .025, .028, .025], 5), {thick: .012, base: -.006, bevel: .002, back: true}).done(); S.use(M.metal, {tone: .45}); for (const y of [-.075, .075]) S.bolt(i * (w - .055), -e.along + y, face + .016, .0085, {turn: y * 9}); S.at(i * e.x - .05, -e.along, e.out, 0, 0, -PI / 2).lathe([[0, 0], [.017, 0], [.017, .1], [0, .1]], {seg: 14}).done() }
    for (const x of [-.36, .36]) { S.use(M.dark, {tone: .6}).box(x, -.20, face + .011, .105, .30, .022, {bevel: .004, r: .014}); S.at(x, 0, 0, 0, PI / 2).slab(rounded([[-face - .02, -.20], [-face + .02, -.20], [.034, -.03], [.034, .034], [-.034, .034], [-face - .02, -.04]], [.004, .02, .03, .034, .034, .04], 5), {thick: .104, base: -.052, bevel: .004, back: true}).done(); S.use(M.metal); for (const y of [-.31, -.22, -.13]) for (const k of [-1, 1]) S.bolt(x + k * .032, y, face + .022, .0095, {turn: y * 30 + k}) }
    // Inside: the plug, its rubber, ribs, latches moved by one bar.
    const inside = {inside: .7, dense: 1.3}; const g = D.half - .012, top = D.high - D.hinge.y - .012, bottom = D.low - D.hinge.y + .012
    S.at(0, 0, -.012, 0, PI); S.use(M.liner, {tone: .5, ...inside}).slab(rounded([[-g, bottom], [g, bottom], [g, top], [-g, top]], D.corner - .012, 7), {holes: [port], thick: l.plug - .012, bevel: .012, seg: 3, rim: .025}); S.use(M.rubber, {tone: .4, ...inside}).tube(rounded([[-g - .022, bottom - .022], [g + .022, bottom - .022], [g + .022, top + .022], [-g - .022, top + .022]], D.corner + .01, 7).map(p => [p[0], p[1], .006]), .014, {closed: true, seg: 8})
    const q = l.plug - .012; S.use(M.dark, {tone: .6, ...inside}); for (const x of [-.27, .27]) S.box(x, -1.36, q + .010, .055, 1.08, .022, {bevel: .004}); for (const y of [-1.02, -1.88]) S.box(0, y, q + .011, .86, .055, .022, {bevel: .004}); S.slab(disc(0, -.66, .185, 40), {holes: [port], thick: .02, base: q, bevel: .004}); S.use(M.metal, inside); for (let k = 0; k < 10; k++) S.bolt(Math.cos(k * PI / 5 + .3) * .16, -.66 + Math.sin(k * PI / 5 + .3) * .16, q + .02, .0072, {turn: k})
    S.use(M.rod, {tone: .5, ...inside}); for (const x of [-.40, .40]) S.tube([[x, -.36, q + .03], [x, -1.86, q + .03]], .011, {seg: 12}); S.use(M.metal, {tone: .45, ...inside}); for (const x of [-.40, .40]) for (const y of [-.42, -1.12, -1.80]) { S.box(x, y, q + .022, .05, .07, .04, {bevel: .004}); S.box(x + Math.sign(x) * .05, y, q + .02, .07, .032, .026, {bevel: .004}) }
    S.use(M.dark, {tone: .5, ...inside}).at(0, -1.20, q, PI / 2).lathe([[.06, 0], [.06, .03], [.045, .036], [.022, .038], [.022, .075], [0, .075]], {seg: 28}).done(); S.use(M.signal, {tone: .5, ...inside}).tube(disc(0, -1.20, .135, 36).map(p => [p[0], p[1], q + .068]), .013, {closed: true, seg: 10}); S.use(M.metal, inside); for (let k = 0; k < 3; k++) { const a = k * PI * 2 / 3 + .4; S.tube([[Math.cos(a) * .018, -1.20 + Math.sin(a) * .018, q + .066], [Math.cos(a) * .13, -1.20 + Math.sin(a) * .13, q + .068]], .009, {seg: 8}) } for (const x of [-1, 1]) S.tube([[x * .055, -1.20, q + .02], [x * .39, -1.20, q + .03]], .008, {seg: 8})
    S.done()
  }

  // ---- inside ----
  S.into('cabin'); cabin(S, inn)

  // ---- what is written on it, a tenth of a millimetre above the paint (marks.js draws the words) ----
  S.into('marks')
  const write = (cell, w, h, put, inside = 0) => { const nx = Math.max(1, Math.ceil(w / .06)), rows = []; S.use(cell, {inside, dense: .6}); S.chart(); for (let j = 0; j < 2; j++) { const row = []; for (let i = 0; i <= nx; i++) { const u = i / nx, x = (u - .5) * w, y = (j - .5) * h, k = put(x, y); row.push(S.vert(k, [k[3], k[4], k[5]], x, y, u)); const t = S.bin.tag; t[t.length - 2] = j * 255 } rows.push(row) } S.strip(rows[0], rows[1], false) }
  const onHull = (s, v, d = .0112) => (x, y) => { const q = [0, 0, 0, 0, 0, 0]; out.map(s + x, v + y, d, 0, 0, 1, q); return q }, flat = (x, y) => [x, y, 0, 0, 0, 1]
  write(0, .66, .165, onHull(1.22, 2.655)); write(1, .80, .20, onHull(2.13, 2.655)); write(0, .92, .23, onHull(-2.2, 2.665)); write(0, .84, .21, onHull(back, 1.38))
  write(2, .30, .075, onHull(1.22, 1.62)); write(6, .28, .07, onHull(1.18, .80, .0252)); write(6, .28, .07, onHull(-1.18, .80, .0252)); write(11, .20, .10, onHull(-1.0, 1.52)); write(7, .34, .085, onHull(-3.25, 1.45)); write(14, .26, .065, onHull(3.07, 1.12))
  S.at(A + .0255, 0, 0, 0, PI / 2); S.at(.17, 2.235, 0); write(13, .24, .06, flat); S.done(2)
  S.at(0, DOOR.hinge.y, DOOR.hinge.z); S.done(); S.into('doorMarks'); S.at(.02, -1.05, D.leaf.half > 0 ? .0793 : 0); write(5, .34, .085, flat); S.done(); S.at(0, -1.86, .0793); write(4, .74, .055, flat); S.done(); S.at(-.18, -1.32, .0793); write(12, .20, .05, flat); S.done()
  S.into('marks'); S.at(-.80, 0, 1.216 - .0941, 0, PI); S.at(0, 1.845, 0); write(8, .12, .03, flat, 1); S.done(2)
  { const s = DESK.screen; S.at(0, s.y, s.z, s.lean).at(-.55, 0, .0046); S.at(-.196, -.133, 0); write(9, .44, .055, flat, 1); S.done(); S.at(-.25, .105, 0); write(10, .40, .05, flat, 1); S.done(); S.done(2) }
  { S.at(1.338, 0, -.02, 0, -PI / 2).at(.69, 0, .3435); S.at(-.07, FLOOR + 1.02, 0, 0, 0, -.03); write(16, .24, .17, flat, 1); S.done(); S.at(.02, FLOOR + .22, 0); write(17, .30, .075, flat, 1); S.done(3) }
  S.at(1.318, 2.40, -.02 , 0, -PI / 2).at(0, 0, .1848); write(15, .30, .075, flat, 1); S.done(2)
  S.at(0, 0, 1.23, 0, PI).at(0, 2.79, .0205); write(3, .34, .034, flat, 1); S.done(2)
  return S.pack(size)
}

function cabin(S, inn) {
  const use = (m, tone = .5, dense = 1.3) => S.use(m, {tone, dense, inside: 1}), PI = Math.PI, back = inn.around / 2, o = [0, 0, 0, 0, 0, 0]
  const on = (s, v, d, fn) => { inn.map(s, v, d, 0, 0, 1, o); S.face(o[0], o[1], o[2], o[3], o[4], o[5]); fn(); S.done() }
  // Behind everything a closed skin, so no light comes through a joint.
  { const door = rect(-D.half - .02, .72, D.half + .02, D.high + .02, .12), pane = rect(back - P.half - .02, P.low - .02, back + P.half + .02, P.high + .02, .15), seam = back / 2; use(M.dark, .3, .5); S.slab(rect(-seam, .70, seam, inn.top, 0), {holes: [door], thick: .02, base: -.022, bevel: .001, sheet: inn, sides: false}); S.slab(rect(seam, .70, inn.around - seam, inn.top, 0), {holes: [pane], thick: .02, base: -.022, bevel: .001, sheet: inn, sides: false}) }
  const panel = (s0, v0, s1, v1, {m = M.liner, tone = .5, t = .012, screws = true, bevel = .003} = {}) => { use(m, tone).slab(rect(s0 + .003, v0 + .003, s1 - .003, v1 - .003, .012, 3), {thick: t, bevel, sheet: inn}); if (screws) { use(M.metal, .4); const f = .022; for (const s of [s0 + f, (s0 + s1) / 2, s1 - f]) for (const v of [v0 + f, v1 - f]) on(s, v, t, () => S.screw(0, 0, 0, .0058)) } }
  const rows = [[.80, 1.16, M.dark, .55], [1.16, 1.98, M.liner, .5], [1.98, 2.72, M.liner, .55], [2.72, inn.top, M.liner, .47]]
  const stops = [.60, 1.45, 2.15, 2.85, 3.62], soft = (i, k, j) => k === 2 && (i > 0 || j === 0)
  for (const i of [1, -1]) for (const [k, [v0, v1, m, tone]] of rows.entries()) for (let j = 0; j + 1 < stops.length; j++) { const a = stops[j], b = stops[j + 1]; if (soft(i, k, j)) { use(M.pad, .5 + .04 * j, 1); quilt(S, inn, i > 0 ? a : -b, v0, i > 0 ? b : -a, v1); continue } i > 0 ? panel(a, v0, b, v1, {m, tone: tone + .03 * ((j + k) % 3 - 1)}) : panel(-b, v0, -a, v1, {m, tone: tone + .03 * ((j + k + 1) % 3 - 1)}) }
  panel(-.60, 2.80, .60, inn.top, {}); panel(3.62, 2.86, inn.around - 3.62, inn.top, {}); panel(3.62, .80, inn.around - 3.62, 1.68, {m: M.dark})
  // Trim around door and window, soft where a head might meet it.
  S.at(0, 0, 1.23, 0, PI); use(M.dark, .6).slab(rect(-.60, .80, .60, 2.80, .05, 4), {holes: [rect(-D.half, D.low - .1, D.half, D.high, D.corner, 7)], thick: .022, base: -.002, bevel: .006, seg: 3}); use(M.metal, .45); for (const y of [.95, 1.35, 1.75, 2.15, 2.55]) for (const x of [-.56, .56]) S.bolt(x, y, .02, .0075, {turn: y * 9}); S.done()
  const trim = S.bin?.pos.length ?? 0;
  S.at(0, 0, -1.23); use(M.dark, .55).slab(rounded([[-1.02, 1.665], [1.02, 1.665], [1.02, 2.875], [-1.02, 2.875]], .19, 7), {holes: [rect(-P.half, P.low, P.half, P.high, P.corner, 8)], thick: .03, base: -.002, bevel: .008, seg: 3})
  { // Its hole is the frame's own hole, and the two reach into each other: 4 mm further out it lies hidden behind the frame instead of fighting with it. Moved here, so that the baked light still fits.
    const e = S.bin.pos, mid = (P.low + P.high) / 2, r = P.corner; for (let k = trim; k < e.length; k += 3) { const x = Math.abs(e[k]) - P.half + r, y = Math.abs(e[k + 1] - mid) - (P.high - P.low) / 2 + r, u = Math.max(x, 0), v = Math.max(y, 0), l = Math.hypot(u, v), d = l + Math.min(Math.max(x, y), 0) - r; if (d < .012) { const n = l > 1e-6 ? [u / l, v / l] : x > y ? [1, 0] : [0, 1]; e[k] += Math.sign(e[k]) * n[0] * .004; e[k + 1] += Math.sign(e[k + 1] - mid) * n[1] * .004 } }
  }
  use(M.rubber, .5).tube(rect(-P.half - .012, P.low - .012, P.half + .012, P.high + .012, P.corner + .01, 8).map(p => [p[0], p[1], .03]), .016, {closed: true, seg: 10}); use(M.metal, .45); for (let k = 0; k < 14; k++) for (const y of [1.692, 2.852]) S.bolt(-.80 + k * 1.6 / 13, y, .028, .0062, {turn: k + y, washer: false}); S.done()

  // Floor: plates on a frame, a rubber mat where one stands.
  use(M.tread, .5).at(0, FLOOR, 0, -PI / 2).slab(rounded([[-1.35, -1.23], [1.35, -1.23], [1.35, 1.23], [-1.35, 1.23]], .35, 6), {thick: .02, base: -.02, bevel: .002}).done(); use(M.rubber, .55).at(0, FLOOR, .08, -PI / 2).slab(rect(-.50, -.62, .50, .52, .04, 4), {thick: .009, bevel: .003}).done()
  for (const [x, z] of [[-.7, .95], [.7, .95], [-.62, -.6], [.62, -.6]]) { use(M.metal, .4).at(x, FLOOR + .001, z, -PI / 2).screw(0, 0, 0, .012).done() }
  // Ceiling with its lamp, a duct and two rails.
  use(M.liner, .55).at(0, CEILING, 0, PI / 2).slab(rounded([[-1.15, -1.03], [1.15, -1.03], [1.15, 1.03], [-1.15, 1.03]], .15, 5), {thick: .014, base: -.006, bevel: .003}).done()
  { const l = LAMPS.ceiling; use(M.dark, .55).box(l.x, CEILING - .027, l.z, l.w + .09, .04, l.d + .08, {bevel: .008, r: .02}); use(M.lamp, .1).box(l.x, l.y - .008, l.z, l.w, .016, l.d, {bevel: .005, r: .015}); use(M.metal, .5); for (const x of [-.25, -.085, .085, .25]) S.tube([[x, l.y + .005, l.z - .13], [x, l.y - .035, l.z - .12], [x, l.y - .035, l.z + .12], [x, l.y + .005, l.z + .13]], .0028, {bend: .012, seg: 6}) }
  use(M.dark, .5).box(-.88, CEILING - .075, -.05, .26, .13, 1.7, {bevel: .012, r: .03}); use(M.plastic, .4); for (const z of [-.6, -.05, .5]) for (let k = 0; k < 5; k++) S.at(-.752, CEILING - .105 + k * .014, z, 0, PI / 2).box(0, 0, .002, .22, .005, .006, {bevel: .001, seg: 1}).done()
  use(M.signal, .5); for (const x of [.42, -.62]) { S.tube([[x, CEILING - .005, -.80], [x, CEILING - .085, -.80], [x, CEILING - .085, .85], [x, CEILING - .005, .85]], .014, {bend: .04, seg: 12}) }
  use(M.cable, .4); for (const [x, r] of [[.72, .014], [.755, .010], [.785, .012]]) S.tube([[x, CEILING - .022, -1.0], [x, CEILING - .022, .3], [x + .05, CEILING - .024, .9]], r, {bend: .1, seg: 8}); use(M.metal, .4); for (const z of [-.75, -.2, .3]) S.box(.753, CEILING - .024, z, .13, .036, .018, {bevel: .003})

  // Left (+X): a folding seat with belts, a net box above, a bottle and a mask.
  S.at(1.338, 0, -.02, 0, -PI / 2) // x runs to +Z, z into the room
  use(M.dark, .55).box(0, 1.19, .025, .50, .08, .05, {bevel: .006}); use(M.dark, .5); for (const x of [-.22, .22]) S.at(x, 0, 0, 0, PI / 2).slab(rounded([[-.02, 1.13], [-.02, 1.23], [-.31, 1.235], [-.33, 1.20], [-.31, 1.18]], [.01, .01, .012, .012, .012], 3), {thick: .022, base: -.011, bevel: .003, back: true}).done()
  use(M.cloth, .5, 1.6); cushion(S, 0, 1.262, .185, .46, .30, .062, 0); S.at(0, 1.60, .06, -PI / 2 + .06); cushion(S, 0, 0, 0, .44, .50, .058, 0); S.done(); S.at(0, 2.02, .062, -PI / 2 + .04); cushion(S, 0, 0, 0, .28, .17, .055, 0); S.done()
  use(M.metal, .5); for (const x of [-.24, .24]) { S.tube([[x, 1.22, .012], [x, 2.10, .012]], .012, {seg: 10}) }
  for (const i of [-1, 1]) { use(M.strap, .5, 1); belt(S, [[i * .10, 1.92, .088], [i * .105, 1.80, .097], [i * .095, 1.62, .099], [i * .07, 1.45, .10], [i * .06, 1.34, .13], [i * .05, 1.297, .16]], .045); use(M.metal, .45).at(i * .10, 1.75, .102, .04).box(0, 0, 0, .062, .05, .008, {bevel: .002}).done(); use(M.strap, .5, 1); belt(S, [[i * .235, 1.27, .06], [i * .20, 1.302, .10], [i * .12, 1.30, .17], [i * .05, 1.30, .20]], .045) }
  use(M.metal, .4).at(0, 1.303, .19, -PI / 2).box(0, 0, .008, .075, .06, .02, {bevel: .005, r: .01}).done(); use(M.signal, .5).at(0, 1.303, .19, -PI / 2).box(0, 0, .021, .03, .03, .008, {bevel: .003}).done()
  use(M.liner, .6).box(0, 2.40, .10, .62, .30, .19, {bevel: .012, r: .03}); use(M.dark, .5).slab(rect(-.27, 2.28, .27, 2.52, .02, 4), {thick: .01, base: .194, bevel: .003}); use(M.metal, .45); for (const x of [-.19, .19]) S.box(x, 2.29, .212, .05, .05, .016, {bevel: .003})
  S.done()
  // Beside the seat a locker with two doors, behind it on the wall the supply box with its fuses and leads.
  S.at(1.338, 0, -.02, 0, -PI / 2); { const x = .69, w = .50, y0 = FLOOR, h = 1.52, d = .325
    use(M.liner, .38).box(x, y0 + h / 2, d / 2 + .005, w, h, d, {bevel: .006, r: .014}); for (const [a, b, t] of [[y0 + .05, y0 + .74, .46], [y0 + .77, y0 + 1.47, .52]]) { use(M.liner, t).slab(rect(x - w / 2 + .022, a, x + w / 2 - .022, b, .018, 4), {thick: .016, base: d + .002, bevel: .004, seg: 3}); use(M.dark, .5); for (let k = 0; k < 6; k++) S.at(x + .02, b - .10 - k * .026, d + .018, .5).box(0, 0, .001, .22, .020, .003, {bevel: .001, seg: 1}).done()
      use(M.plastic, .5).box(x + w / 2 - .062, (a + b) / 2 - .06, d + .022, .038, .10, .012, {bevel: .003}); use(M.metal, .5).tube([[x + w / 2 - .062, (a + b) / 2 - .10, d + .026], [x + w / 2 - .062, (a + b) / 2 - .10, d + .05], [x + w / 2 - .062, (a + b) / 2 - .02, d + .05], [x + w / 2 - .062, (a + b) / 2 - .02, d + .026]], .0055, {bend: .012, seg: 8}); use(M.metal, .4); for (const y of [a + .09, b - .09]) S.at(x - w / 2 + .016, y - .03, d + .012).lathe([[0, 0], [.0075, 0], [.0075, .06], [0, .06]], {seg: 10}).done() }
    use(M.cloth, .4, 1); S.at(x - .02, y0 + h + .002, .16); cushion(S, 0, .045, 0, .40, .24, .09, 0); S.done(); use(M.strap, .5, 1); for (const e of [-.10, .11]) belt(S, [[x - .02 + e, y0 + h + .004, .288], [x - .02 + e, y0 + h + .06, .284], [x - .02 + e, y0 + h + .092, .24]], .026)
    const X = -.74; use(M.dark, .6).box(X, 2.36, .065, .33, .50, .13, {bevel: .006, r: .014}); use(M.liner, .3).slab(rect(X - .145, 2.13, X + .145, 2.59, .01, 3), {thick: .004, base: .13, bevel: .0012}); for (let r2 = 0; r2 < 3; r2++) for (let k = 0; k < 6; k++) { use(M.plastic, .5).box(X - .105 + k * .042, 2.50 - r2 * .10, .140, .030, .062, .014, {bevel: .002}); use((k * 5 + r2) % 7 ? M.plastic : M.signal, .8).at(X - .105 + k * .042, 2.50 - r2 * .10 + ((k + r2 * 2) % 5 ? .010 : -.010), .150, (k + r2 * 2) % 5 ? -.5 : .5).box(0, 0, 0, .012, .018, .016, {bevel: .002}).done() }
    use(M.gas, .3).at(X - .09, 2.18, .134, PI / 2).lathe([[.016, 0], [.016, .006], [.012, .009], [0, .010]], {seg: 16}).done(); use(M.metal, .5); for (const k of [0, 1, 2]) S.at(X - .10 + k * .10, 2.11, .07, 0, 0, PI).lathe([[.018, 0], [.018, .012], [.014, .014], [.014, .030], [0, .030]], {seg: 18}).done()
    use(M.cable, .5); for (const [k, r2, sag] of [[0, .010, .30], [1, .008, .42], [2, .012, .24]]) S.tube([[X - .10 + k * .10, 2.085, .07], [X - .10 + k * .10, 2.085 - sag * .55, .075], [X - .20 - .03 * k, 1.78 - .05 * k, .06 + .02 * k], [X - .235, 1.68, .07 + .03 * k]], r2, {bend: .08, seg: 8}); for (const [k, r2] of [[-.10, .011], [-.06, .008], [-.02, .009], [.05, .013]]) S.tube([[X + k, 2.60, .06], [X + k, 2.74, .035], [X + k * .8 + .02, 2.90, .10], [X + k * .6 + .10, 2.965, .34], [X + k + .5, 2.968, .50 + k]], r2, {bend: .09, seg: 8}); use(M.metal, .4); S.box(X - .02, 2.70, .034, .20, .018, .05, {bevel: .003})
  } S.done()
  // A coil of rope on a hook at the store, a fold of net over the upper shelf.
  use(M.metal, .5).tube([[-1.0, 2.50, 1.16], [-.985, 2.50, 1.10], [-.985, 2.53, 1.075]], .006, {bend: .02, seg: 8}); use(M.signal, .6, 1); for (let k = 0; k < 6; k++) { const a = .075 + .006 * (k % 3), b = .15 + .012 * ((k * 5) % 4), z = 1.092 + .0115 * (k - 2.5), l = []; for (let q = 0; q < 26; q++) { const t = q / 26 * PI * 2; l.push([-.985 + Math.sin(t) * a * (1 + .12 * Math.sin(k * 2 + t)), 2.355 + Math.cos(t) * b - .01 * (k % 2), z + .008 * Math.sin(t * 2 + k)]) } S.tube(l, .0058, {closed: true, seg: 7}) }
  // Front corners: extinguisher left of the door, a control box and first aid right of it.
  use(M.signal, .25).at(1.02, FLOOR + .32, 1.10).lathe([[0, 0], [.05, .003], [.064, .02], [.066, .05], [.066, .36], [.055, .41], [.026, .435], [.02, .45], [0, .45]], {seg: 24, bevel: .001, smooth: .8}).done(); use(M.plastic, .4).box(1.02, FLOOR + .80, 1.10, .035, .06, .035, {bevel: .005}); S.at(1.02, FLOOR + .84, 1.09, .25).box(0, 0, -.03, .022, .014, .12, {bevel: .004}).done(); use(M.rubber, .4).tube([[1.02, FLOOR + .79, 1.08], [.95, FLOOR + .74, 1.05], [.935, FLOOR + .56, 1.07], [.95, FLOOR + .45, 1.09]], .009, {bend: .06}); use(M.metal, .45); for (const y of [.42, .66]) S.at(1.02, FLOOR + y, 1.10).lathe([[.0675, -.012], [.069, -.012], [.069, .012], [.0675, .012]], {seg: 24, bevel: 0}).done()
  S.at(-.80, 0, 1.216, 0, PI); use(M.dark, .6).box(0, 1.92, .045, .20, .34, .09, {bevel: .008, r: .015}); use(M.metal, .5).slab(rect(-.08, 1.78, .08, 2.06, .01, 3), {thick: .003, base: .09, bevel: .001}); use(M.signal, .3).at(0, 1.99, .093, PI / 2).lathe([[.022, 0], [.022, .012], [.032, .014], [.034, .026], [.026, .034], [0, .036]], {seg: 24, bevel: .001, smooth: .7}).done(); use(M.gas, .8).at(0, 1.89, .093, PI / 2).lathe([[.026, 0], [.026, .014], [.02, .018], [0, .018]], {seg: 24}).done(); use(M.metal, .45); for (const x of [-.066, .066]) for (const y of [1.795, 2.045]) S.screw(x, y, .093, .005); use(M.cable, .5).tube([[0, 2.09, .04], [0, 2.4, .02], [.05, 2.7, .02]], .012, {bend: .1}); S.done()

  // Right (-X): the store. Uprights, shelves, strapped cases, rolled mats.
  S.at(-1.338, 0, -.08, 0, PI / 2) // x runs to -Z, z into the room
  use(M.dark, .55); for (const x of [-.78, 0, .78]) for (const z of [.03, .36]) S.box(x, 1.64, z, .03, 1.66, .03, {bevel: .004}); for (const y of [.88, 1.42, 1.94, 2.46]) { S.box(0, y, .195, 1.59, .022, .36, {bevel: .004}); S.box(0, y + .03, .372, 1.56, .012, .012, {bevel: .003}) }
  const box = (x, y, w, h, d, m, tone) => { // a case: two shells, a joint, latches, a handle
    use(m, tone); S.box(x, y + h * .31, .20, w, h * .62, d, {bevel: .012, r: .022, seg: 3}); S.box(x, y + h * .82, .20, w, h * .35, d, {bevel: .012, r: .022, seg: 3}); use(M.rubber, .4).box(x, y + h * .632, .20, w - .012, .012, d - .012, {bevel: .002}); use(M.plastic, .5); for (const i of [-1, 1]) { S.box(x + i * w * .3, y + h * .64, .20 + d / 2 + .005, .042, .066, .013, {bevel: .003}) } S.tube([[x - .06, y + h * .42, .20 + d / 2], [x - .06, y + h * .42, .20 + d / 2 + .028], [x + .06, y + h * .42, .20 + d / 2 + .028], [x + .06, y + h * .42, .20 + d / 2]], .008, {bend: .016, seg: 8})
    use(M.liner, .75).slab(rect(x - w * .2, y + h * .1, x + w * .2, y + h * .27, .004, 2), {thick: .0015, base: .20 + d / 2 - .0005, bevel: .0005})
  }
  box(-.40, .893, .68, .36, .30, M.olive, .5); box(.36, .893, .60, .34, .30, M.olive, .42); box(-.55, 1.433, .40, .27, .28, M.signal, .55); box(-.16, 1.433, .30, .25, .27, M.olive, .55); box(.41, 1.433, .66, .32, .30, M.liner, .4); box(-.46, 1.953, .56, .30, .29, M.olive, .46); box(.17, 1.953, .30, .26, .27, M.liner, .55)
  use(M.cloth, .35, 1.2); for (const [x, y, r] of [[.56, 2.035, .078], [.60, 2.555, .075], [-.30, 2.56, .082]]) S.at(x, y, .03, PI / 2).lathe([[0, 0], [r * .3, .0], [r * .35, .012], [r * .55, .0], [r * .6, .012], [r * .92, .0], [r, .02], [r, .31], [r * .92, .33], [0, .33]], {seg: 22, bevel: .003, smooth: .6}).done(); use(M.strap, .5, 1); for (const [x, y, r] of [[.56, 2.035, .080], [.60, 2.555, .077], [-.30, 2.56, .084]]) for (const z of [.10, .26]) S.at(x, y, z, PI / 2).lathe([[r, -.014], [r + .002, -.014], [r + .002, .014], [r, .014]], {seg: 22, bevel: 0}).done()
  use(M.strap, .5, 1); for (const [x, y0, y1, d] of [[-.40, .90, 1.41, .358], [.36, .90, 1.41, .358], [.41, 1.44, 1.93, .358], [-.46, 1.96, 2.45, .355]]) { belt(S, [[x + .12, y0, d - .004], [x + .12, y0 + .1, d], [x + .12, y1 - .12, d], [x + .12, y1 - .005, d - .012]], .03) }
  S.done()

  // Under the window: the desk, with the screen, switches, two dials and a rail to hold.
  use(M.dark, .55).box(0, FLOOR + .36, -1.085, 2.36, .72, .27, {bevel: .008, r: .02}); use(M.liner, .45); for (const x of [-.76, 0, .76]) S.slab(rect(x - .35, FLOOR + .10, x + .35, FLOOR + .64, .02, 4), {thick: .008, base: -.951, bevel: .003}); use(M.metal, .4); for (const x of [-.76, 0, .76]) for (const i of [-1, 1]) for (const y of [.13, .61]) S.at(0, 0, -.943).screw(x + i * .32, FLOOR + y, 0, .0065).done()
  { const s = DESK.screen, L = s.lean // the sloping top
    use(M.dark, .62); S.at(0, s.y, s.z, L).box(0, 0, -.022, 2.30, .42, .04, {bevel: .008, r: .02}); use(M.dark, .5); for (const x of [-1.14, 1.14]) S.box(x, -.05, -.10, .02, .30, .20, {bevel: .004})
    use(M.plastic, .5).at(s.x, 0, 0).slab(rect(-s.w / 2 - .035, -s.h / 2 - .035, s.w / 2 + .035, s.h / 2 + .035, .02, 5), {holes: [rect(-s.w / 2, -s.h / 2, s.w / 2, s.h / 2, .006, 2)], thick: .020, base: -.002, bevel: .005, seg: 3}).done(); use(M.metal, .5); for (const i of [-1, 1]) for (const k of [-1, 1]) S.screw(s.x + i * (s.w / 2 + .02), k * (s.h / 2 + .02), .018, .0048)
    // Switch panel.
    use(M.liner, .3).slab(rect(-.98, -.17, -.12, .17, .012, 3), {thick: .006, base: -.002, bevel: .002}); use(M.metal, .4); for (const x of [-.965, -.55, -.135]) for (const y of [-.155, .155]) S.screw(x, y, .004, .0048)
    for (let k = 0; k < 7; k++) { const x = -.92 + k * .058; use(M.metal, .5).at(x, -.09, .004, PI / 2).lathe([[.013, 0], [.013, .004], [.008, .006], [.0065, .012], [0, .012]], {seg: 12, bevel: .0005}).done(); S.at(x, -.09, .014, (k * 7 % 3 ? 1 : -1) * .42).at(0, 0, 0, PI / 2).lathe([[.0028, 0], [.0045, .022], [.003, .026], [0, .027]], {seg: 10, bevel: 0, smooth: 1}).done(2) }
    for (let k = 0; k < 3; k++) { const x = -.90 + k * .10; use(M.plastic, .55).at(x, .05, .004, PI / 2).lathe([[.034, 0], [.034, .004], [.024, .006], [.022, .026], [.018, .030], [0, .030]], {seg: 24, bevel: .001}).done(); use(M.liner, .9).at(x, .05, .034, 0, 0, k * 1.1 - .8).box(0, .013, .0, .003, .014, .001, {bevel: .0002, seg: 1}).done() }
    for (const x of [-.50, -.30]) { use(M.plastic, .45).at(x, .02, .004, PI / 2).lathe([[.084, 0], [.084, .012], [.078, .018], [.070, .018], [.068, .006]], {seg: 36, bevel: .001}).done(); use(M.liner, .95).at(x, .02, .010, PI / 2).lathe([[.069, 0], [0, 0]], {seg: 30, bevel: 0}).done(); use(M.plastic, .3); for (let k = 0; k < 11; k++) { const a = -.8 + k * (PI + 1.6) / 10; S.at(x + Math.cos(a) * .058, .02 + Math.sin(a) * .058, .0108, 0, 0, a).box(0, 0, 0, .014, .0022, .0006, {bevel: .0001, seg: 1}).done() } const a = x < -.4 ? 2.1 : .9; use(M.signal, .2).at(x, .02, .013, 0, 0, a).box(.020, 0, 0, .062, .0032, .0014, {bevel: .0003, seg: 1}).done(); use(M.plastic, .4).at(x, .02, .010, PI / 2).lathe([[.008, 0], [.008, .006], [0, .007]], {seg: 12, bevel: .0005}).done() }
    for (let k = 0; k < 4; k++) use([M.gas, M.liner, M.liner, M.signal][k], .7).at(-.52 + k * .045, -.115, .004, PI / 2).lathe([[.012, 0], [.012, .005], [.009, .008], [0, .009]], {seg: 14, bevel: .0005}).done()
    // The scanner's cradle at the left end.
    use(M.plastic, .5).at(.82, 0, 0).slab(rect(-.13, -.12, .13, .12, .02, 4), {thick: .02, base: -.002, bevel: .005}); S.slab(rect(-.105, -.09, .105, .095, .015, 4), {holes: [rect(-.088, -.073, .088, .078, .012, 4)], thick: .022, base: .016, bevel: .004}); use(M.metal, .45); for (let k = 0; k < 5; k++) S.box(-.03 + k * .015, -.05, .0195, .007, .018, .003, {bevel: .0008, seg: 1}); S.done()
    S.done()
    use(M.signal, .5).tube([[-1.0, FLOOR + .70, -.945], [-1.0, FLOOR + .725, -.90], [1.0, FLOOR + .725, -.90], [1.0, FLOOR + .70, -.945]], .0145, {bend: .03, seg: 12}); use(M.metal, .45); for (const x of [-.5, .0, .5]) S.tube([[x, FLOOR + .725, -.902], [x, FLOOR + .69, -.95]], .008, {seg: 8})
  }
  { // Loose things, each about the point it hangs from.
    const keep = S.bin.name; S.into('bulb'); const l = LOOSE.bulb.long; use(M.cable, .4).tube([[0, .004, 0], [0, -l + .10, 0]], .0042, {seg: 8}); use(M.metal, .5).at(0, -.012, 0).lathe([[0, 0], [.012, 0], [.024, .008], [.026, .016], [0, .016]], {seg: 20}).done(); use(M.dark, .55).at(0, -l + .05, 0).lathe([[.052, -.004], [.054, .0], [.046, .020], [.020, .036], [.012, .050], [.007, .062], [0, .062]], {seg: 40, bevel: .001, smooth: .7}).done(); use(M.liner, .95).at(0, -l + .05, 0).lathe([[0, .042], [.013, .040], [.042, .016], [.0495, -.001], [.052, -.004]], {seg: 40, bevel: 0, smooth: .9}).done(); /* white enamel inside the shade */ use(M.lamp, .1).at(0, -l + .05, 0).lathe([[0, -.056], [.016, -.053], [.027, -.042], [.031, -.028], [.028, -.010], [.022, .0], [.018, .014]], {seg: 34, bevel: 0, smooth: 1.2}).done(); use(M.metal, .5); for (let k = 0; k < 4; k++) { const a = k * PI / 4 + .2, c = Math.cos(a) * .042, n = Math.sin(a) * .042; S.tube([[c, -l + .048, n], [c, -l - .004, n], [0, -l - .020, 0], [-c, -l - .004, -n], [-c, -l + .048, -n]], .0018, {bend: .018, seg: 6}) } S.tube(disc(0, 0, .0425, 26).map(p => [p[0], -l + .022, p[1]]), .0018, {closed: true, seg: 6})
    S.into('tag'); use(M.strap, .5, 1); belt(S, [[0, 0, .004], [.001, -.03, .005], [0, -.062, .004]], .014); use(M.metal, .6).tube([[0, -.058, .004], [.010, -.064, .004], [.011, -.092, .004], [0, -.100, .004], [-.011, -.092, .004], [-.010, -.064, .004]], .0021, {closed: true, seg: 7}); use(M.metal, .45).at(.001, -.128, .005, 0, 0, .08).slab(rounded([[-.016, -.026], [.016, -.026], [.016, .026], [-.016, .026]], .012, 6), {holes: [disc(0, .019, .0035, 12)], thick: .0022, base: -.0011, bevel: .0006, back: true}).done(); use(M.signal, .5).at(-.006, -.122, .0085, 0, 0, -.16).slab(rounded([[-.012, -.021], [.012, -.021], [.012, .021], [-.012, .021]], .006, 5), {thick: .003, base: -.0015, bevel: .0008, back: true}).done()
    S.into('strap'); use(M.strap, .55, 1); belt(S, [[0, .016, 0], [.0, 0, .016], [0, -.05, .010], [0, -.115, .004]], .026); belt(S, [[0, .016, -.001], [.0, 0, -.017], [0, -.05, -.008], [0, -.115, .001]], .026); use(M.metal, .5).box(0, -.052, .002, .036, .024, .022, {bevel: .002}); use(M.rubber, .5).tube([[0, -.112, .002], [.018, -.120, .002], [.056, -.186, .002], [-.056, -.186, .002], [-.018, -.120, .002]].slice(0), .0082, {closed: true, seg: 9}); S.into(keep) }
  // Pipes in the back corners.
  use(M.metal, .5); for (const [x, r] of [[1.20, .016], [1.245, .011], [-1.22, .014]]) S.tube([[x, FLOOR + .70, -1.12], [x, 2.62, -1.12], [x * .93, 2.86, -1.02]], r, {bend: .09, seg: 10}); use(M.plastic, .5); for (const y of [1.75, 2.25]) { S.box(1.222, y, -1.135, .12, .022, .05, {bevel: .003}); S.box(-1.22, y, -1.135, .06, .022, .05, {bevel: .003}) }
}

// Upholstery: a plate that swells in the middle, with a seam around it. It lies in x and z, y is up.
function cushion(S, x, y, z, w, d, h) {
  const n = 14, rows = []; S.at(x, y, z); S.chart(1.2)
  const f = (u, v) => { const a = Math.max(0, 1 - Math.abs(u) ** 5), b = Math.max(0, 1 - Math.abs(v) ** 5), puff = Math.pow(a * b, .32), tuck = .10 * Math.exp(-Math.pow(Math.abs(v) - .36, 2) / .0016) * a; return [u * w / 2 * (1 - .012 * v * v), h / 2 * puff * (1 + .12 * (1 - u * u) * (1 - v * v)) - h * tuck, v * d / 2] }
  const spread = i => { const t = i / n * 2 - 1; return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.7)) }
  for (const side of [1, -1]) { const g = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n * 2; j++) { const u = spread(i), t = j / (n * 2) * 2 - 1, v = Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.35)), e = .004, p = f(u, v), a = f(Math.min(1, u + e), v), a2 = f(Math.max(-1, u - e), v), b = f(u, Math.min(1, v + e)), b2 = f(u, Math.max(-1, v - e)); const tx = [a[0] - a2[0], a[1] - a2[1], a[2] - a2[2]], tz = [b[0] - b2[0], b[1] - b2[1], b[2] - b2[2]], N = [tz[1] * tx[2] - tz[2] * tx[1], tz[2] * tx[0] - tz[0] * tx[2], tz[0] * tx[1] - tz[1] * tx[0]], q = side * (N[1] < 0 ? -1 : 1), edge = Math.min(1, (1 - Math.max(Math.abs(u), Math.abs(v))) * 12); const l = Math.hypot(...N) || 1, m = Math.max(Math.abs(u), Math.abs(v)) > .999 ? [Math.abs(u) > Math.abs(v) ? Math.sign(u) : 0, .3 * side, Math.abs(u) > Math.abs(v) ? 0 : Math.sign(v)] : [N[0] / l * q, side * Math.abs(N[1]) / l, N[2] / l * q]; if (side < 0) { m[0] = Math.abs(m[0]) * Math.sign(p[0]); m[2] = Math.abs(m[2]) * Math.sign(p[2]) } g.push(S.vert([p[0], p[1] * side, p[2]], m, p[0] + (side < 0 ? w + .02 : 0), p[2], edge)) }
    const W = n * 2 + 1; for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) { const a = g[i * W + j], b = g[(i + 1) * W + j], c = g[(i + 1) * W + j + 1], d2 = g[i * W + j + 1]; S.tri(a, b, c); S.tri(a, c, d2) } }
  S.tube(rect(-w / 2, -d / 2, w / 2, d / 2, .02, 4).map(p => [p[0], 0, p[1]]), .0055, {closed: true, seg: 6}); S.done()
}
// Padding: a sheet sewn down in squares, soft in between.
function quilt(S, sheet, s0, v0, s1, v1) {
  const nx = Math.max(1, Math.round((s1 - s0) / .15)), ny = Math.max(1, Math.round((v1 - v0) / .15)), k = 7, g = .006, o = [0, 0, 0, 0, 0, 0], a = s0 + g, b = v0 + g, w = s1 - s0 - 2 * g, h = v1 - v0 - 2 * g, wave = t => Math.pow(Math.abs(Math.sin(t * Math.PI)), .55)
  const high = (x, y) => { const e = Math.min(x * w, (1 - x) * w, y * h, (1 - y) * h) / .02; return .008 * Math.min(1, Math.max(0, e)) ** .5 + .021 * wave(x * nx) * wave(y * ny) * (1 + .10 * Math.sin(x * 23 + y * 17 + s0 * 5)) }
  S.chart(.8); const spread = i => { const c = Math.floor(i / k), t = (i - c * k) / k; return c + (t - Math.sin(t * Math.PI * 2) * .085) }, rows = []
  for (let j = 0; j <= ny * k; j++) { const row = []; for (let i = 0; i <= nx * k; i++) { const x = spread(i) / nx, y = spread(j) / ny, e = .0025, d = high(x, y), dx = (high(Math.min(1, x + e), y) - high(Math.max(0, x - e), y)) / (2 * e * w), dy = (high(x, Math.min(1, y + e)) - high(x, Math.max(0, y - e))) / (2 * e * h), l = Math.hypot(dx, dy, 1); sheet.map(a + x * w, b + y * h, d, -dx / l, -dy / l, 1 / l, o); row.push(S.vert(o, [o[3], o[4], o[5]], a + x * w, b + y * h, Math.min(1, wave(x * nx) * wave(y * ny) * 1.6))) } rows.push(row) }
  for (let j = 0; j + 1 < rows.length; j++) S.strip(rows[j], rows[j + 1], false)
}
// Webbing along points, flat side to +z.
function belt(S, P, w) {
  S.chart(1); let along = 0, last = null; const n = P.length, fine = []
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < 5; k++) { const t = k / 5, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)]; fine.push([0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))) } fine.push(P[n - 1])
  for (let i = 0; i < fine.length; i++) { const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t); if (i) along += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1], fine[i][2] - fine[i - 1][2]); let nx = 0, ny = t[2] / l, nz = -t[1] / l; if (nz < 0 || (Math.abs(nz) < .02 && ny < 0)) { ny = -ny; nz = -nz } const p = fine[i], h = .0012, row = [[-w / 2, -h, 0], [-w / 2, h, 0], [-w * .25, h * 1.4, 1], [w * .25, h * 1.4, 1], [w / 2, h, 0], [w / 2, -h, 0]].map(([x, d, e], k) => S.vert([p[0] + x, p[1] + ny * d, p[2] + nz * d], k === 0 ? [-1, 0, 0] : k === 5 ? [1, 0, 0] : [x * 4, ny, nz], x, along, e)); if (last) S.strip(last, row, false); last = row }
}
