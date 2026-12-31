// A pelagic shape in the air. Closed rings run from root to tip, with a single
// vertex at each pole. Everything shares the same six bones and material.
import {Vector3} from 'three'
import {seeded, smooth, lerp} from './random.js'

// The same flock in one valley, a different plumage across the divide.
const plumage = [
  ['#13647a', '#0f3043', '#f0d19b', '#ce591e', '#c98926'],
  ['#b24a1a', '#552518', '#e9c99b', '#158a89', '#d69231'],
  ['#667322', '#22331f', '#f1d8a3', '#df8017', '#b54915'],
  ['#223951', '#131b28', '#e6d6b4', '#c63216', '#f0b749']
]

// A dark wrist and a matching band across the flight feathers interrupt
// the pale lining. Use the lower surface only, leaving the mantle intact.
function lining(c, dark) {
  return .5 + .4 * c + .73 * dark * smooth(.17, .85, -c)
}

export function makeFlier(seed) {
  const r = seeded(seed), span = r.range(1.83, 1.98), sweep = r.range(.22, .34)
  const crest = r.range(.09, .15), stream = r.range(.85, 1.14)
  const [base, back, belly, display, eye] = plumage[(seed - 1) & 3]
  const plan = {
    // The veil uses walk and top as its two speed thresholds.
    seed, form: 'flier', name: 'Seyra', height: .4, walk: 8, top: 14, head: {length: .33, broad: .55, beak: true},
    skin: {kind: 'scales', surface: 'feathers', base, back, belly, display, eye,
      mark: '#101c23', horn: '#302018',
      pattern: 'stripes', motif: 'rings', patternScale: r.range(.24, .33),
      contrast: .9, grain: .034, dust: .016, seed: r.int(1, 1e6)}
  }
  const points = [], grain = [], tone = [], part = [], bone = [], weight = [], index = [], eyes = []
  // s is the wing side, or zero on the body. The arm carries the wrist.
  function loft(rows, sides, s, shape) {
    const start = points.length
    const at = (i, j) => start + (i === 0 ? 0 : i === rows ? (rows - 1) * sides + 1 : 1 + (i - 1) * sides + j % sides)
    for (let i = 0; i <= rows; i++) {
      const pole = i === 0 || i === rows, t = i / rows, arch = pole ? 0 : Math.sin(t * Math.PI) ** .64
      for (let j = 0; j < (pole ? 1 : sides); j++) {
        const a = j * Math.PI * 2 / sides
        const [x, y, z, back, thin = 0, horn = 0, wet = 0, sky = 1] = shape(t, arch, pole ? 0 : Math.cos(a), Math.sin(a))
        points.push(new Vector3(x, y, z))
        tone.push(sky, back, (1 - sky) * .4, 1)
        part.push(horn, wet, thin, 0)
        if (s) {
          const arm = smooth(.08, .25, Math.abs(x)), hand = smooth(.8, 1.1, Math.abs(x))
          bone.push(0, s > 0 ? 1 : 3, s > 0 ? 2 : 4, 0)
          weight.push(1 - arm, arm - hand, hand, 0)
        } else {
          const tail = smooth(.34, .54, -z)
          bone.push(0, 5, 0, 0)
          weight.push(1 - tail, tail, 0, 0)
        }
      }
    }
    const along = new Vector3()
    for (let i = 0; i <= rows; i++) for (let j = 0; j < sides; j++) {
      const a = at(i, j), b = at(i, j + 1)
      if (i < rows) {
        const c = at(i + 1, j), d = at(i + 1, j + 1)
        if (a !== b) index.push(a, c, b)
        if (c !== d) index.push(b, c, d)
      }
      if (!j || (i && i < rows)) {
        along.subVectors(points[at(Math.min(i + 1, rows), j)], points[at(Math.max(i - 1, 0), j)]).normalize()
        grain.push(along.x, along.y, along.z)
      }
    }
  }

  // Breast, neck and crown. Looking along +Z, sin goes to the animal's left.
  loft(30, 24, 0, (t, g, c, h) => {
    const neck = smooth(.69, .93, t)
    return [h * g * (.174 - .067 * neck), .055 * neck + g * (.128 * c - .014),
      -.53 + t * 1.01, .49 + .44 * c]
  })
  loft(20, 20, 0, (t, g, c, h) => [.091 * g * h, .071 + .011 * g - .041 * t * t + .095 * g * c,
    .315 + .28 * t, .5 + .41 * c])
  for (const upper of [true, false]) loft(14, 14, 0, (t, g, c, h) => {
    const taper = g * (1 - .78 * t), height = (upper ? .074 : .048) * (upper === (c > 0) ? 1 : .25)
    return [(upper ? .082 : .071) * h * taper, (upper ? .049 - .075 * t ** 3 : .027 - .044 * t * t) + height * c * taper,
      .506 + (upper ? .202 : .17) * t, .55, 0, 1, .08]
  })
  for (const s of [1, -1]) {
    eyes.push({x: s * .077, y: .092, z: .499, radius: .022})
    loft(10, 10, 0, (t, g, c, h) => [s * (.054 + .028 * g) + .013 * g * h,
      .093 + .025 * g + .011 * g * c, .425 + .12 * t, .71, .21, 0, .38, .8])
    loft(16, 10, 0, (t, g, c, h) => [s * (.016 + .05 * t) - .018 * g * h,
      .12 + crest * t + g * (.048 * c + .029), .468 - .34 * t, .67, .86 * g])

    // Cambered airfoil. A thick rounded leading edge falls to a scalloped membrane.
    loft(40, 26, s, (t, g, c, h) => {
      const q = s * h, edge = smooth(.53, 1, q), rib = Math.cos(10 * Math.PI * t) ** 6
      const width = (.411 - .162 * t) * smooth(0, .083, t) ** .5 * (1 - smooth(.78, 1, t)) ** .5
      const z = -.052 + .092 * g - sweep * t * t - width * (q - .041 * edge * (1 - rib))
      const y = .058 * g - .042 * t + width * (.105 * c * c + .21 * (1 - .56 * t) * (1 - .63 * q) * c)
      const wrist = smooth(.43, .52, t + q * .058) * (1 - smooth(.6, .72, t + q * .058))
      return [s * (.018 + 1.54 * t), y, z, lining(c, wrist), .11 + edge * (.54 - .24 * rib),
        0, 0, .7 + .3 * smooth(.06, .2, t)]
    })
    // Secondaries emerge from inside the arm. Each has a convex upper
    // surface, and the neighbouring quill covers its leading side.
    for (let i = 0; i < 7; i++) {
      const x0 = .19 + i * .127, u = (x0 - .018) / 1.54
      const arch = Math.sin(u * Math.PI) ** .64, chord = .411 - .162 * u
      const z0 = -.052 + .092 * arch - sweep * u * u - .41 * chord
      const y0 = .058 * arch - .042 * u + .087 * chord
      const length = .358 + .062 * Math.sin(i * .51) + .057 * u
      loft(10, 8, s, (t, g, c, h) => {
        const width = .102 * g * (1 + .27 * t), x = x0 + (.09 + .16 * u) * t
        return [s * x - h * width, y0 - .071 * t + .036 * t * t + .018 * g * c + s * .011 * g * h,
          z0 - length * t - s * .045 * h * g, lining(c, smooth(.59, .73, t) * (1 - smooth(.76, .94, t))), .09 + .32 * smooth(.69, 1, t)]
      })
    }

    // Slotted primaries and a pair of spoon-tipped streamers.
    for (let i = 0; i < 5; i++) {
      const f = i / 4, root = 1.16 - .19 * f, u = (root - .018) / 1.54, q = lerp(-.62, .68, f)
      const arch = Math.sin(Math.PI * u) ** .64, chord = .411 - .162 * u
      const z0 = -.052 + .092 * arch - sweep * u * u - q * chord
      const y0 = .058 * arch - .042 * u + chord * .105 * (1 - q * q)
      loft(14, 10, s, (t, g, c, h) => {
        const x = lerp(root, span - .49 * f * f, t)
        const z = lerp(z0, -.19 - .58 * f - (sweep - .28), t ** 1.36)
        return [s * x, y0 + (.105 - .061 * f) * t * t + .018 * g * c,
          z - s * .096 * g * h, lining(c, smooth(.43, .59, t) * (1 - smooth(.65, .8, t))), .19 + .54 * smooth(.58, .9, t), .24 * t]
      })
    }
    loft(22, 14, 0, (t, g, c, h) => {
      const paddle = smooth(.62, .88, t), wide = .101 * (1 - smooth(.15, .57, t)) + .017 + .091 * paddle
      return [s * (.021 + .263 * t ** 1.37) - wide * g * h, .016 - .093 * t + .071 * g + .024 * g * c,
        -.34 - stream * t, .5 + .35 * c, .12 + .68 * paddle]
    })
  }
  const normals = points.map(() => new Vector3()), ab = new Vector3(), ac = new Vector3()
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2]
    ab.subVectors(points[b], points[a]).cross(ac.subVectors(points[c], points[a]))
    normals[a].add(ab); normals[b].add(ab); normals[c].add(ab)
  }
  const position = new Float32Array(points.length * 3), normal = new Float32Array(position.length)
  points.forEach((p, i) => { p.toArray(position, i * 3); normals[i].normalize().toArray(normal, i * 3) })
  const body = {position, normal, grain: Float32Array.from(grain), tone: Float32Array.from(tone),
    part: Float32Array.from(part), bone: Uint8Array.from(bone), weight: Float32Array.from(weight),
    index: Uint32Array.from(index)}
  const e = eyes[0], l = plan.head.length
  const face = {
    frame: [.06, .32, 1, 0],
    orbits: [[e.x / l, (e.y - .06) / l, (e.z - .32) / l, e.radius / l]],
    nose: [0, 0, 1]
  }
  return {plan, body, eyes, face}
}
