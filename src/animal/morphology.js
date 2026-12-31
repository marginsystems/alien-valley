// A different silhouette for each family. All the new surfaces belong to the existing
// skinned mesh, including the far views, the shadow and the heat image.
import {Vector3} from 'three'
import {lerp, seeded, smooth} from './random.js'

// Grow from a root (u = 0) to a rim (u = 1), with v running across. The normal
// follows the actual folds. A membrane has two faces meeting at its thin edge.
function panel(out, bone, rows, cols, thickness, sample) {
  const points = [], stride = cols + 1
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) points.push(sample(i / rows, j / cols))
  const along = new Vector3(), across = new Vector3(), normal = new Vector3()
  for (const side of thickness ? [1, -1] : [1]) {
    const base = out.position.length / 3
    if (thickness) (out.sheets ??= []).push(base)
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const k = i * stride + j, {p, sky, back, fold, horn, thin} = points[k]
      along.subVectors(points[i < rows ? k + stride : k].p, points[i ? k - stride : k].p).normalize()
      across.subVectors(points[j < cols ? k + 1 : k].p, points[j ? k - 1 : k].p)
      normal.crossVectors(along, across).normalize().multiplyScalar(side)
      const h = thickness * (1 - i / rows) * (1 - (2 * j / cols - 1) ** 6)
      out.position.push(p.x + h * normal.x, p.y + h * normal.y, p.z + h * normal.z)
      out.normal.push(normal.x, normal.y, normal.z)
      out.grain.push(along.x, along.y, along.z)
      out.tone.push(sky, back, fold, 1)
      out.part.push(horn, 0, thin, 0)
      out.bone.push(bone, 0, 0, 0)
      out.weight.push(1, 0, 0, 0)
      if (!i || !j) continue
      const a = base + k - stride - 1, b = a + stride
      if (side > 0) out.index.push(a, b, a + 1, b, b + 1, a + 1)
      else out.index.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
}

// One overlapping scute per vertebra. The lip of each slides over the next
// as the back bends. Its ends and sides disappear into the flesh.
function shell(plan, walker, ids, out, r) {
  const crab = plan.form === 'crab', W = plan.width / 2, D = plan.depth
  const dome = r.range(.22, .31) * (crab ? 1 : .72)
  for (let i = 1; i < walker.parts - 1; i++) {
    const a = walker.spine[i].p, b = walker.spine[i + 1].p
    const size = Math.sin(Math.PI * (i + .5) / walker.parts)
    panel(out, ids.spine[i], 9, 24, 0, (u, v) => {
      const x = 2 * v - 1, angle = x * 1.45
      const arch = Math.cos(angle), keel = Math.cos(angle * 8) ** 6
      const lip = smooth(0, .26, u) * (1 - smooth(.24, 1, u))
      const cap = lip * (.62 + .38 * size) * (1 - x ** 8)
      const z = (u - .5) * 1.42 + .5 + .24 * (1 - arch) - .08 * keel * lip
      const p = a.clone().lerp(b, z)
      p.x += W * Math.sin(angle) * (.68 + (crab ? .64 : .54) * cap)
      p.y += D * (arch * (.14 + cap * (.14 + dome + .035 * keel)) - .08 * x ** 6)
      return {p, sky: .52 + .48 * lip, back: .43 + .39 * arch, fold: .28 * (1 - lip),
        horn: .24 + .3 * (1 - lip) + .14 * keel, thin: 0}
    })
  }
}

// The rays bend back behind the ears and clear even the rear pair of eyes.
function frill(plan, {out, ids, P}, r) {
  const {length, skull, broad} = plan.head, small = plan.form === 'skink'
  const span = small ? r.range(.45, .58) : r.range(.64, .85)
  const rays = r.int(5, 8), start = plan.extras.ears || plan.extras.horns === 'swept' ? .66 : .31
  for (const side of [1, -1]) panel(out, ids.head, 9, rays * 6, length * .009, (u, v) => {
    const a = lerp(start, small ? 2.28 : 2.48, v)
    const rib = Math.cos(v * rays * Math.PI) ** 6
    const scallop = 1 - .115 * (1 - rib) * u ** 3
    const reach = span * u * scallop * (.68 + .32 * Math.sin(v * Math.PI))
    const x = (broad * .22 + reach) * Math.sin(a)
    const y = (skull * .19 + reach * (small ? .62 : .86)) * Math.cos(a)
    const z = .035 - reach * (.59 + .26 * u) + reach * (.055 * rib + .06 * Math.cos(a * 3))
    return {p: P(side * x, y, z), sky: .48 + .52 * u, back: .67 - .36 * v,
      fold: .27 * (1 - rib), horn: .38 * rib, thin: smooth(.12, .64, u) * (1 - .76 * rib)}
  })
}

function tail(plan, {walker, ids, out, bothSides}, r) {
  const {n, length, heavy} = plan.tail, bone = ids.tail[n - 1]
  const a = walker.tail[n - 1].p, b = walker.tail[n].p, root = a.clone().lerp(b, plan.form === 'strider' ? .66 : .84)
  const axis = b.clone().sub(a).normalize(), up = new Vector3(0, -axis.z, axis.y)
  const size = Math.min(plan.depth * r.range(.65, .94), length * .52)
  const point = (x, y, z) => root.clone().addScaledVector(axis, z * size).addScaledVector(up, y * size).setX(x * size)
  if (plan.form === 'crawler') {
    // A forked paddle, with each lobe flattened across the bend.
    bothSides([point(0, 0, 0), point(.14, .13, .28), point(.29, .35, .7), point(.52, .52, 1)],
      t => size * (.045 * (1 - t) + .14 * Math.sin(t * Math.PI) ** 1.3 + .003),
      {bone, side: up, flat: .32, long: size, rings: 16, sides: 12, horn: .22, thin: .58})
  } else {
    // A cupped tail fan. On a short hanging tail the rays open more upwards.
    const ribs = r.int(6, 10), lift = heavy ? .32 : .92
    // A short tail can hang almost vertically. Turn its fan back at the
    // last link so even the middle ray rises away from the floor.
    const angle = .12 - Math.atan(lift)
    if (Math.atan2(axis.y, -axis.z) < angle) {
      axis.set(0, Math.sin(angle), -Math.cos(angle))
      up.set(0, -axis.z, axis.y)
    }
    panel(out, bone, 10, ribs * 6, size * .009, (u, v) => {
      const x = 2 * v - 1, rib = Math.cos(v * ribs * Math.PI) ** 4
      const reach = u * (1 - .23 * x * x - .11 * (1 - rib) * u ** 3)
      const p = point(x * (.025 + .87 * reach), lift * reach + (.17 * x * x + .045 * rib) * u, reach)
      return {p, sky: .5 + .5 * u, back: .64 - .25 * u, fold: .16 * (1 - rib),
        horn: .34 * rib, thin: smooth(.16, .6, u) * (1 - .78 * rib)}
    })
  }
}

export function display(plan, context) {
  const {form, head} = plan, {walker, ids, out, P, hard, bothSides} = context
  const r = seeded(plan.seed ^ 0x6f724e), L = head.length
  if (form === 'crab' || form === 'strand') shell(plan, walker, ids, out, r)
  if (form === 'hexer' || form === 'skink') frill(plan, context, r)
  if (form === 'crawler' || form === 'strider') tail(plan, context, r)
  if (form === 'giant') {
    // A ringed feeding trunk hanging from the lower jaw, curling up to a damp tip.
    // Keep it behind the nose: the skin finds the face from the foremost point.
    const d = r.range(.92, 1.18)
    hard([P(0, -.055, .64), P(0, -.155, .74), P(0, -.31, .84), P(0, -.46, .89),
      P(0, -.69 * d, .86), P(0, -.95 * d, .84), P(0, -1.11 * d, .94),
      P(0, -1.12 * d, 1.04), P(0, -1.04 * d, 1.09)],
    t => L * (.113 - .071 * t) * (.09 + .91 * smooth(0, .235, t))
      * (1 + .065 * Math.sin(32 * Math.PI * t)) * (1 - .98 * smooth(.956, 1, t)),
    {bone: ids.jaw, rings: 64, sides: 16, flat: .94, long: L * d, horn: 0, wet: t => smooth(.77, .98, t)})
  }
  if (form === 'grazer' || form === 'runner') {
    // Grazers feel around the muzzle. Runners have backswept vanes on the cheeks.
    const runner = form === 'runner', count = runner ? 3 : r.int(4, 6)
    const width = runner ? head.broad : head.snoutWide, span = r.range(.42, .62)
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1), z = runner ? .21 - .09 * f : .82 - .13 * f
      const y = runner ? .012 - .093 * f : -.042 + .036 * f + .017 * Math.sin(i * 2.4)
      const reach = span * (1 - .43 * f), back = runner ? .67 - .13 * f : .06 + .34 * f
      const tip = y + (runner ? .18 : .08 + .075 * Math.sin(i * 2.9)) - f * .32
      bothSides([P(width * (runner ? .15 : .22), y, z), P(width * (runner ? .49 : .53) + reach * .25, y - .025, z - back * .1),
        P(width * .53 + reach * .82, lerp(y, tip, .54), z - back * .56), P(width * .5 + reach, tip, z - back)],
      t => L * (runner ? .0015 + .041 * (.78 + .58 * Math.sin(Math.PI * t)) * (1 - t) ** .68
        : .00045 + .0058 * (1 - t) ** .81 + .004 * Math.exp(-((t - .16) ** 2) * 130)),
      {bone: ids.head, side: walker.head.dir, long: L * reach, flat: runner ? .38 : 1,
        rings: 12, sides: runner ? 10 : 7, horn: runner ? .17 : .87, thin: runner ? .64 : 0})
    }
  }
}
