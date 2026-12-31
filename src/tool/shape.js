// The scanner, part by part: a two-shell housing with rubber corners, a hooded display, a lens barrel in front, a grip
// with a trigger, a coiled lead. Metres, the middle of the display's plane is the origin, +z looks at the reader.
import {Shop, rect, rounded, disc} from '../pod/shape.js'
import {M} from '../pod/model.js'
export const LCD = {w: .1080, h: .0720, y: .008, z: .0262}
export const GRIP = {top: [0, -.054, -.008], low: [0, -.176, .022], half: .0165, deep: .0225}
export const WRIST = {at: [.0630, -.1475, .1235], along: [.30, -.45, .84]} // the ring between glove and sleeve and where the arm goes
export const SLEEVE = {rows: 74, columns: 96} // final strip of glove.bin
export const SHEET = 1024

export function buildTool(size = SHEET) {
  const S = new Shop(), PI = Math.PI, W = .076, H = .057 // half sizes of the housing
  S.into('tool').use(M.olive, {tone: .55})
  // Back shell (towards the animal) and front shell (towards the reader), rubber between them.
  S.slab(rect(-W, -H, W, H, .015, 6), {thick: .034, base: -.0365, bevel: .0045, seg: 3, back: true, rim: .008})
  S.use(M.rubber, {tone: .45}).slab(rect(-W + .0006, -H + .0006, W - .0006, H - .0006, .0145, 6), {thick: .003, base: -.003, bevel: .0004, seg: 1, front: false})
  const hole = rect(-LCD.w / 2 - .005, LCD.y - LCD.h / 2 - .005, LCD.w / 2 + .005, LCD.y + LCD.h / 2 + .005, .006, 5)
  S.use(M.olive, {tone: .5}).slab(rect(-W, -H, W, H, .015, 6), {holes: [hole], thick: .029, base: 0, bevel: .0042, seg: 3, rim: .007})
  // Display: a dark frame set into the shell, slightly below its face.
  S.use(M.plastic, {tone: .4}).slab(rect(-LCD.w / 2 - .0053, LCD.y - LCD.h / 2 - .0053, LCD.w / 2 + .0053, LCD.y + LCD.h / 2 + .0053, .006, 5), {holes: [rect(-LCD.w / 2, LCD.y - LCD.h / 2, LCD.w / 2, LCD.y + LCD.h / 2, .002, 3)], thick: .012, base: .0155, bevel: .0009, sides: false, rim: .0008})
  // Hood against the sun: a bent plate over the top and halfway down the sides, on small screws.
  { const y1 = LCD.y + LCD.h / 2 + .0085, x1 = LCD.w / 2 + .0085, t = .0022, U = [[-x1, LCD.y - .006], [-x1, y1 - .007], [-x1 + .007, y1], [x1 - .007, y1], [x1, y1 - .007], [x1, LCD.y - .006], [x1 - t, LCD.y - .006], [x1 - t, y1 - .007], [x1 - .007, y1 - t], [-x1 + .007, y1 - t], [-x1 + t, y1 - .007], [-x1 + t, LCD.y - .006]]
    S.use(M.plastic, {tone: .6}).slab(U, {thick: .020, base: .0285, bevel: .0006, seg: 2, rim: .0002}); const f = .0042; S.slab([[-x1 - f, LCD.y - .006], [-x1 - f, y1 - .005], [-x1 + .005, y1 + f], [x1 - .005, y1 + f], [x1 + f, y1 - .005], [x1 + f, LCD.y - .006], [x1 - t, LCD.y - .006], [x1 - t, y1 - .007], [x1 - .007, y1 - t], [-x1 + .007, y1 - t], [-x1 + t, y1 - .007], [-x1 + t, LCD.y - .006]], {thick: .0024, base: .0286, bevel: .0006, rim: .0010})
  }
  S.use(M.metal, {tone: .4}); for (const i of [1, -1]) { S.screw(i * (W - .0075), H - .0075, .029, .0026); S.screw(i * (W - .0075), -H + .0075, .029, .0026) }
  // Keys: three of rubber, one of them worn pale, and a wheel at the right.
  S.use(M.plastic, {tone: .45}).slab(rect(-.052, -.0515, .020, -.0365, .004, 4), {thick: .0012, base: .0288, bevel: .0005}); for (const [k, m, t] of [[0, M.rubber, .5], [1, M.rubber, .85], [2, M.signal, .5]]) S.use(m, {tone: t}).slab(rect(-.048 + k * .0225, -.0485, -.029 + k * .0225, -.0395, .0036, 5), {thick: .0044, base: .0292, bevel: .0014, seg: 3})
  S.use(M.plastic, {tone: .55}).at(.044, -.0445, .0288, PI / 2); S.lathe([[.0105, 0], [.0105, .0016], [.0088, .0024], [.0082, .0110], [.0070, .0124], [0, .0124]], {seg: 28, bevel: .0004}); S.use(M.rubber, {tone: .55}); for (let k = 0; k < 14; k++) S.at(0, .0068, 0, 0, k * PI / 7).box(.0084, 0, 0, .0012, .0074, .0013, {bevel: .0003, seg: 1, r: .0003}).done(); S.done(); S.use(M.liner, {tone: .95}).box(.044, -.0400, .0414, .0011, .0052, .0004, {bevel: .0001, seg: 1})
  S.use(M.lamp, {tone: .3}).at(.064, -.0445, .0288, PI / 2).lathe([[.0030, 0], [.0030, .0008], [.0021, .0016], [0, .0020]], {seg: 14, bevel: 0, smooth: 1}).done(); S.use(M.metal, {tone: .5}).at(.064, -.0445, .0288, PI / 2).lathe([[.0043, 0], [.0043, .0009], [.0031, .0011]], {seg: 16, bevel: .0002}).done()
  // Boots of rubber on the corners.
  S.use(M.rubber, {tone: .5}); for (const i of [1, -1]) for (const k of [1, -1]) { const a = W + .0028, b = H + .0028, o = [[W - .021, k * b], [a, k * b], [a, H - .021 ? k * (H - .021) : 0], [a - .0056, k * (H - .021)], [a - .0056, k * (H - .009)], [W - .009, k * (b - .0056)], [W - .021, k * (b - .0056)]].map(([x, y]) => [i * x, y]); S.slab(rounded(o, [.0012, .0165, .0012, .0012, .006, .006, .0012], 6), {thick: .0705, base: -.0390, bevel: .0016, seg: 2, back: true, rim: .003}) ; for (const z of [-.028, -.014, .010, .022]) S.box(i * (W - .010), k * (b + .0002), z, .017, .0014, .0055, {bevel: .0005, seg: 1}) }
  // Lens barrel and a finder on the far side, seen from above when the arm hangs.
  S.at(.026, .012, -.0365, -PI / 2); S.use(M.plastic, {tone: .5}).lathe([[.030, 0], [.030, .006], [.0265, .009], [.0265, .036], [.0285, .038], [.0285, .060], [.0262, .063], [.0262, .070], [.0232, .070], [.0215, .052]], {seg: 48, bevel: .0008}); S.use(M.rubber, {tone: .5}); for (let k = 0; k < 40; k++) S.at(0, .049, 0, 0, k * PI / 20).box(.0288, 0, 0, .0014, .0185, .0021, {bevel: .0004, seg: 1, r: .0004}).done(); S.use(M.signal, {tone: .5}).lathe([[.0267, .0300], [.0270, .0300], [.0270, .0322], [.0267, .0322]], {seg: 40, bevel: 0}); S.use(M.gas, {tone: .1}).lathe([[.0216, .054], [.014, .0565], [0, .0575]], {seg: 28, bevel: 0, smooth: 1}); S.done()
  S.at(-.034, .018, -.0365, -PI / 2).use(M.plastic, {tone: .45}).lathe([[.0165, 0], [.0165, .010], [.0140, .012], [.0140, .026], [.0118, .026], [.011, .018], [0, .019]], {seg: 32, bevel: .0006}).done(); S.use(M.metal, {tone: .5}); for (const [x, y] of [[-.056, -.012], [-.010, -.040], [.060, -.030]]) S.at(x, y, -.0365, PI).screw(0, 0, 0, .0032).done()
  // On top: a rail with a level, a stub aerial, a lug for the lanyard.
  S.use(M.metal, {tone: .45}).at(-.012, H, -.018, -PI / 2).slab(rect(-.030, -.0085, .030, .0085, .002, 3), {thick: .0022, bevel: .0006}).slab(rect(-.030, -.0068, .030, .0068, .001, 2), {thick: .0062, base: .0004, bevel: .0008}).done(); S.use(M.plastic, {tone: .3}); for (let k = 0; k < 7; k++) S.box(-.012 - .0255 + k * .0085, H + .0066, -.018, .0030, .0010, .0128, {bevel: .0003, seg: 1, r: .0003})
  S.at(.052, H, -.022).use(M.plastic, {tone: .5}).lathe([[.0085, 0], [.0085, .004], [.0066, .0055], [.0062, .014], [.0052, .017], [0, .0178]], {seg: 22, bevel: .0005, smooth: .4}); S.use(M.metal, {tone: .4}).lathe([[.0098, 0], [.0098, .0024], [.0086, .0028]], {seg: 6, bevel: .0003, smooth: .1}); S.done()
  // A knob at the right side, a socket with its lead at the left.
  S.at(W, .016, -.018, 0, 0, -PI / 2).use(M.plastic, {tone: .5}).lathe([[.0125, 0], [.0125, .002], [.0112, .003], [.0112, .0095], [.0098, .0112], [0, .0112]], {seg: 30, bevel: .0005}).done()
  S.at(-W, -.030, -.018, 0, 0, PI / 2).use(M.metal, {tone: .45}).lathe([[.0095, 0], [.0095, .003], [.0082, .0034], [.0082, .012], [.0062, .0135], [.0062, .018]], {seg: 26, bevel: .0005}); S.use(M.rubber, {tone: .5}).lathe([[.0064, .0165], [.0064, .021], [.0050, .032], [.0034, .038]], {seg: 18, bevel: .0004, smooth: .6}); S.done()
  { // The coil hangs in a bow from the socket to the sleeve.
    const A = [-W - .038, -.030, -.018], B = [-.118, -.105, .014], C = [-.02, -.262, .10], E = [.105, -.275, .165], q = [], n = 300, turns = 26, at = t => { const s = 1 - t; return [0, 1, 2].map(k => s * s * s * A[k] + 3 * s * s * t * B[k] + 3 * s * t * t * C[k] + t * t * t * E[k]) }
    for (let i = 0; i <= n; i++) { const t = i / n, p = at(t), a = at(Math.max(0, t - .01)), b = at(Math.min(1, t + .01)), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); const T = d.map(v => v / l), u = [T[1], -T[0], 0], ul = Math.hypot(...u); u.forEach((v, k) => u[k] = v / ul); const w = [T[1] * u[2] - T[2] * u[1], T[2] * u[0] - T[0] * u[2], T[0] * u[1] - T[1] * u[0]], k = Math.min(1, Math.max(0, (t - .10) / .06)) * Math.min(1, Math.max(0, (.97 - t) / .05)), R = .0062 * k * k * (3 - 2 * k), f = t * turns * 2 * PI; q.push([0, 1, 2].map(j => p[j] + (u[j] * Math.cos(f) + w[j] * Math.sin(f)) * R)) }
    S.use(M.cable, {tone: .5, dense: .5}).tube(q, .0021, {bend: .0005, seg: 6}) }
  // Grip: a leaning stock with a cap, the trigger in front, a guard around it.
  { const [t, l] = [GRIP.top, GRIP.low], lean = Math.atan2(l[2] - t[2], t[1] - l[1]), long = Math.hypot(l[1] - t[1], l[2] - t[2]); S.at(0, t[1], t[2], -lean)
    S.use(M.rubber, {tone: .55}).at(0, 0, 0, PI / 2).slab(rounded([[-GRIP.half, -GRIP.deep], [GRIP.half, -GRIP.deep], [GRIP.half, GRIP.deep], [-GRIP.half, GRIP.deep]], [.012, .012, .010, .010], 7), {thick: long + .004, base: -.004, bevel: .003, back: true}).done()
    S.use(M.plastic, {tone: .5}).at(0, -long, 0, PI / 2).slab(rounded([[-GRIP.half - .002, -GRIP.deep - .002], [GRIP.half + .002, -GRIP.deep - .002], [GRIP.half + .002, GRIP.deep + .002], [-GRIP.half - .002, GRIP.deep + .002]], .012, 7), {thick: .012, base: -.004, bevel: .002, back: true}).done()
    S.use(M.signal, {tone: .45}).box(0, -.026, -GRIP.deep - .006, .011, .026, .012, {bevel: .002, r: .003}); S.done()
    S.use(M.plastic, {tone: .5}).at(0, 0, 0, 0, PI / 2).tube([[.028, -H + .002, 0], [.058, -H - .004, 0], [.056, -.098, 0], [.024, -.104, 0]].map(p => [p[0], p[1], 0]), .0034, {bend: .014, seg: 10}).done() }
  // The ring on which glove and sleeve lock.
  { const [x, y, z] = WRIST.at; S.face(x, y, z, ...WRIST.along).at(0, 0, 0, PI / 2); S.use(M.metal, {tone: .5}).lathe([[.0445, -.013], [.0470, -.012], [.0470, -.004], [.0452, -.003], [.0452, .002], [.0486, .003], [.0486, .012], [.0466, .014], [.0445, .014]], {seg: 60, bevel: .0010}); S.use(M.signal, {tone: .5}).lathe([[.0453, -.0022], [.0455, -.0022], [.0455, .0012], [.0453, .0012]], {seg: 60, bevel: 0})
    S.use(M.metal, {tone: .45}); for (let k = 0; k < 6; k++) S.at(0, .0075, 0, 0, k * PI / 3 + .35).at(.0486, 0, 0, 0, 0, -PI / 2).box(0, .0012, 0, .0066, .0036, .0150, {bevel: .0008}).done(2); S.done(2) }
  return S.pack(size)
}
