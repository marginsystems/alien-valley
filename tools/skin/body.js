// A stand-in animal for looking at skin: capsules melted together, meshed, skinned, with every attribute
// the contract asks for. Only for the skin bench, the real animals grow in src/animal/.
import * as T from 'three'

const V = (x, y, z) => new T.Vector3(x, y, z)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

function bones() {
  const list = [], add = (name, parent, at) => { list.push({name, parent, at}); return list.length - 1 }
  const root = add('root', -1, V(0, 1.15, -.55)), chest = add('chest', root, V(0, 1.2, .15)), neck = add('neck', chest, V(0, 1.3, .66)), head = add('head', neck, V(0, 1.58, 1.08))
  const tail = add('tail', root, V(0, 1.12, -.82)), tail2 = add('tail2', tail, V(0, .93, -1.35)), legs = []
  for (const s of [1, -1]) for (const [z, up] of [[.42, chest], [-.55, root]]) {
    const hip = add('hip', up, V(.21 * s, 1.03, z)), knee = add('knee', hip, V(.27 * s, .6, z + .08)), ankle = add('ankle', knee, V(.26 * s, .23, z - .06))
    legs.push({hip, knee, ankle, s, z})
  }
  return {list, root, chest, neck, head, tail, tail2, legs}
}

export function standIn(skin, eyeMaterial, h = .013) {
  const B = bones(), at = i => B.list[i].at, solids = []
  const add = (a, b, ra, rb, bone, more = {}) => solids.push({a, b, ra, rb, bone, k: .07, ...more})
  add(V(0, 1.13, -.62), V(0, 1.16, -.1), .27, .33, B.root, {body: 1}); add(V(0, 1.16, -.1), V(0, 1.2, .45), .34, .27, B.chest, {body: 1})
  add(V(0, 1.24, .55), at(B.head), .2, .135, B.neck, {body: 1}); add(at(B.head), V(0, 1.5, 1.44), .145, .085, B.head, {body: 1, k: .05}); add(V(0, 1.49, 1.1), V(0, 1.42, 1.38), .09, .06, B.head, {body: 1, k: .03})
  add(V(0, 1.13, -.7), at(B.tail2), .19, .085, B.tail, {body: 1}); add(at(B.tail2), V(0, .84, -1.95), .085, .018, B.tail2, {body: 1})
  add(V(0, 1.2, .62), V(0, 1.36, .95), .1, .06, B.neck, {body: 1, soft: 1, k: .06})
  for (const l of B.legs) {
    add(at(l.hip), at(l.knee), .165, .088, l.hip, {leg: [1, .62]}); add(at(l.knee), at(l.ankle), .09, .06, l.knee, {leg: [.62, .3], k: .045}); add(at(l.ankle), V(.27 * l.s, .06, l.z + .06), .064, .062, l.ankle, {leg: [.3, 0], k: .04})
    for (const t of [-1, 0, 1]) { const foot = V(.27 * l.s + t * .045, .045, l.z + .1 - Math.abs(t) * .015); add(foot, foot.clone().add(V(t * .012, -.005, .045)), .034, .028, l.ankle, {leg: [.02, 0], k: .02}); add(foot.clone().add(V(t * .014, .004, .06)), foot.clone().add(V(t * .022, -.036, .125)), .02, .003, l.ankle, {leg: [0, 0], horn: 1, k: .006}) }
  }
  for (const s of [1, -1]) {
    const p = [V(.075 * s, 1.69, 1.08), V(.15 * s, 1.8, 1.0), V(.22 * s, 1.94, 1.0), V(.24 * s, 2.06, 1.09)], r = [.045, .036, .023, .004]
    for (let i = 0; i < 3; i++) add(p[i], p[i + 1], r[i], r[i + 1], B.head, {horn: 1, k: i ? .012 : .014})
    solids.push({ear: true, a: V(.13 * s, 1.52, .98), n: V(.42 * s, -.1, .9).normalize(), up: V(.8 * s, .5, -.3).normalize(), bone: B.neck, k: .03, thin: 1, ra: .17, rb: .009})
  }
  const eyes = [1, -1].map(s => ({at: V(.108 * s, 1.612, 1.2), out: V(.86 * s, .24, .42).normalize(), r: .034}))
  for (const s of solids) if (s.ear) { s.side = new T.Vector3().crossVectors(s.up, s.n).normalize(); s.up.crossVectors(s.n, s.side); s.c = s.a.clone().addScaledVector(s.up, .12) }

  const ab = V(), pa = V()
  function distance(s, x, y, z) {
    if (s.ear) {
      const dx = x - s.c.x, dy = y - s.c.y, dz = z - s.c.z, u = (dx * s.up.x + dy * s.up.y + dz * s.up.z) / 1.05, v = (dx * s.side.x + dy * s.side.y + dz * s.side.z) * 1.35, w = dx * s.n.x + dy * s.n.y + dz * s.n.z - .22 * v * v * 4 + .02
      const q = Math.hypot(u, v) - s.ra; return Math.hypot(Math.max(q, 0), Math.max(Math.abs(w) - .004, 0)) + Math.min(Math.max(q, Math.abs(w) - .004), 0) - s.rb
    }
    ab.subVectors(s.b, s.a); pa.set(x - s.a.x, y - s.a.y, z - s.a.z)
    const t = Math.min(1, Math.max(0, pa.dot(ab) / ab.lengthSq()))
    s.t = t
    return pa.addScaledVector(ab, -t).length() - (s.ra + (s.rb - s.ra) * t)
  }
  const lo = V(-.55, -.02, -2.05), nx = Math.ceil(1.12 / h), ny = Math.ceil(2.18 / h), nz = Math.ceil(3.69 / h), field = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k)
  const reach = (s, f) => { const r = s.ear ? .3 : Math.max(s.ra, s.rb), a = s.ear ? s.c : s.a, b = s.ear ? s.c : s.b, m = r + .09; const lim = (v, o, n) => Math.min(n, Math.max(0, Math.floor((v - o) / h))); for (let k = lim(Math.min(a.z, b.z) - m, lo.z, nz), k1 = lim(Math.max(a.z, b.z) + m, lo.z, nz); k < k1; k++) for (let j = lim(Math.min(a.y, b.y) - m, lo.y, ny), j1 = lim(Math.max(a.y, b.y) + m, lo.y, ny); j < j1; j++) for (let i = lim(Math.min(a.x, b.x) - m, lo.x, nx), i1 = lim(Math.max(a.x, b.x) + m, lo.x, nx); i < i1; i++) f(id(i, j, k), lo.x + i * h, lo.y + j * h, lo.z + k * h) }
  for (const s of solids) reach(s, (n, x, y, z) => { const d = distance(s, x, y, z), o = field[n], m = Math.max(s.k - Math.abs(d - o), 0) / s.k; field[n] = Math.min(d, o) - m * m * m * s.k / 6 })
  // Lids: a swelling around the eye with an opening cut out of it.
  for (const e of eyes) reach({a: e.at, b: e.at, ra: .06, rb: .06}, (n, x, y, z) => {
    const dx = x - e.at.x, dy = y - e.at.y, dz = z - e.at.z, d = Math.hypot(dx, dy * 1.12, dz) - .048, o = field[n], m = Math.max(.03 - Math.abs(d - o), 0) / .03
    const out = dx * e.out.x + dy * e.out.y + dz * e.out.z, off = Math.hypot(dx - e.out.x * out, (dy - e.out.y * out) * 1.5, dz - e.out.z * out)
    field[n] = Math.max(Math.min(d, o) - m * m * m * .005, Math.min(.03 - Math.hypot(dx, dy, dz), 0) + (out > 0 ? .026 - off : -1), .0325 - Math.hypot(dx, dy, dz) - (out > 0 ? 0 : .02))
  })

  // Surface nets.
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], index = [], corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = id(i, j, k), sign = field[o] < 0
    if (field[o + 1] < 0 === sign && field[o + nx] < 0 === sign && field[o + nx + 1] < 0 === sign && field[o + nx * ny] < 0 === sign && field[o + nx * ny + 1] < 0 === sign && field[o + nx * ny + nx] < 0 === sign && field[o + nx * ny + nx + 1] < 0 === sign) continue
    const v = corners.map(([a, b, c]) => field[id(i + a, j + b, k + c)])
    let x = 0, y = 0, z = 0, n = 0
    for (const [a, b] of edges) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += corners[a][0] + (corners[b][0] - corners[a][0]) * t; y += corners[a][1] + (corners[b][1] - corners[a][1]) * t; z += corners[a][2] + (corners[b][2] - corners[a][2]) * t; n++ }
    cell[id(i, j, k)] = pos.length / 3; pos.push(lo.x + (i + x / n) * h, lo.y + (j + y / n) * h, lo.z + (k + z / n) * h)
  }
  const quad = (a, b, c, d, flip) => flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d)
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = field[id(i, j, k)] < 0
    if (o !== field[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !o)
    if (o !== field[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !o)
    if (o !== field[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !o)
  }
  const count = pos.length / 3, normal = new Float32Array(count * 3), tone = new Float32Array(count * 4), part = new Float32Array(count * 4), grain = new Float32Array(count * 3), skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4)
  const f = (x, y, z) => { const a = Math.min(nx - 2, Math.max(0, (x - lo.x) / h)), b = Math.min(ny - 2, Math.max(0, (y - lo.y) / h)), c = Math.min(nz - 2, Math.max(0, (z - lo.z) / h)), i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, g = (p, q, r) => field[id(i + p, j + q, k + r)], m = (p, q, t) => p + (q - p) * t; return m(m(m(g(0, 0, 0), g(1, 0, 0), u), m(g(0, 1, 0), g(1, 1, 0), u), v), m(m(g(0, 0, 1), g(1, 0, 1), u), m(g(0, 1, 1), g(1, 1, 1), u), v), w) }
  const joints = B.legs.flatMap(l => [[at(l.hip), .1, .5], [at(l.knee), .1, 1], [at(l.ankle), .07, .8]])
  joints.push([V(0, 1.24, .6), .22, .6], [V(0, 1.12, -.78), .15, .4], [V(0, 1.5, 1.0), .12, .6])
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], e = h * 1.1, n = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize()
    n.toArray(normal, i * 3)
    const share = new Map(), g = V(); let horn = 0, thin = 0, soft = 0, body = 0, leg = 0, sum = 0, first = 9
    const ds = solids.map(s => distance(s, x, y, z)); first = Math.min(...ds)
    solids.forEach((s, m) => {
      const w = Math.exp(-(ds[m] - first) / .018); if (w < .002) return
      distance(s, x, y, z); sum += w
      share.set(s.bone, (share.get(s.bone) || 0) + Math.exp(-(ds[m] - first) / (s.horn ? .004 : .035)))
      if (s.horn) horn += w; if (s.thin) thin += w; if (s.soft) soft += w; if (s.body) body += w
      leg += w * (s.leg ? s.leg[0] + (s.leg[1] - s.leg[0]) * (s.t ?? 0) : 1)
      if (s.ear) g.addScaledVector(s.up, w); else g.addScaledVector(V().subVectors(s.b, s.a).normalize().multiplyScalar(s.bone === B.neck || s.bone === B.head || s.bone === B.chest || s.bone === B.root ? s.horn ? 1 : -1 : 1), w)
    })
    g.addScaledVector(n, -g.dot(n)).normalize().toArray(grain, i * 3)
    let occ = 0; for (const [d, w] of [[.02, .25], [.05, .3], [.11, .25], [.22, .2]]) occ += w * Math.max(0, d - f(x + n.x * d, y + n.y * d, z + n.z * d)) / d
    let crease = 0; for (const [p, r, a] of joints) crease = Math.max(crease, a * smooth(r * 1.5, r * .5, p.distanceTo(V(x, y, z))))
    let wet = 0; for (const q of eyes) wet = Math.max(wet, smooth(.043, .035, q.at.distanceTo(V(x, y, z)))); wet = Math.max(wet, smooth(.03, .012, V(x, y, z).distanceTo(V(Math.sign(x) * .032, 1.53, 1.52))))
    tone.set([1 - .85 * occ, smooth(-.75, .85, n.y) * (body / sum) + (1 - body / sum) * (.45 + .2 * Math.abs(n.x)), crease, leg / sum], i * 4)
    part.set([smooth(.35, .75, horn / sum), wet, thin / sum * 1, Math.min(1, soft / sum + smooth(.35, -.6, n.y) * body / sum * smooth(-.7, -.2, z) * smooth(.6, .1, z) * .8)], i * 4)
    const top = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((m, s) => m + s[1], 0)
    top.forEach(([b, w], k) => { skinIndex[i * 4 + k] = b; skinWeight[i * 4 + k] = w / all })
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(index), 1))
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  for (const [name, a, n] of [['normal', normal, 3], ['tone', tone, 4], ['part', part, 4], ['grain', grain, 3], ['skinIndex', skinIndex, 4], ['skinWeight', skinWeight, 4]]) geometry.setAttribute(name, new T.BufferAttribute(a, n))
  if (!skin) return {geometry}
  const mesh = new T.SkinnedMesh(geometry, skin.material), rig = B.list.map(b => { const o = new T.Bone(); o.name = b.name; return o })
  B.list.forEach((b, i) => { if (b.parent >= 0) { rig[b.parent].add(rig[i]); rig[i].position.subVectors(b.at, at(b.parent)) } else { mesh.add(rig[i]); rig[i].position.copy(b.at) } })
  mesh.updateMatrixWorld(true); mesh.bind(new T.Skeleton(rig)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
  const balls = eyes.map(e => { const ball = new T.Mesh(new T.SphereGeometry(1, 64, 48), eyeMaterial); ball.scale.setScalar(e.r); ball.position.subVectors(e.at, at(B.head)); ball.quaternion.setFromUnitVectors(V(0, 0, 1), e.out); ball.receiveShadow = true; rig[B.head].add(ball); return ball })
  return {mesh, rig, legs: B.legs, B, eyes, balls}
}

// One eye between its lids, 8 cm of head around it, to judge the eyeball in close-up.
export function eyeStudy(skin) {
  const across = 160, deep = 60, n = (across + 1) * (deep + 1), pos = [], tone = [], part = [], index = []
  for (let j = 0; j <= deep; j++) for (let i = 0; i <= across; i++) {
    const a = i / across * Math.PI * 2, t = j / deep, c = Math.cos(a), s = Math.sin(a), corner = Math.pow(Math.abs(c), 5)
    // The opening is an almond, higher on top than below; from its rim the lid rolls outwards.
    const ox = .86 * c * (1 + .1 * corner), oy = (s > 0 ? .56 : .43) * s * (1 - .25 * corner), lip = Math.min(1, t / .1), out = Math.max(0, (t - .1) / .9), r = 1 + out * (1.9 - .25 * Math.abs(s))
    const x = ox * r + c * lip * .05, y = oy * r + s * lip * .05 + out * s * .55, ball = Math.sqrt(Math.max(0, 1 - Math.min(.98, x * x + y * y)))
    const fold = .05 * Math.exp(-(((out - .3) / .05) ** 2)) * (s > 0 ? 1 : .5), z = (t < .1 ? ball * 1.0 + .13 * Math.sin(lip * Math.PI / 2) : (ball + .13) * Math.exp(-out * out * 3.2) + .25 * (1 - Math.exp(-out * out * 3.2)) - out * out * .6) - fold
    pos.push(x * .02, y * .02, z * .02); tone.push(1 - .5 * Math.exp(-t * 14) - .25 * Math.exp(-(((out - .3) / .06) ** 2)), .62, .25 * Math.exp(-(((out - .3) / .1) ** 2)), 1); part.push(0, t < .1 ? 1 : Math.max(0, 1 - out / .06), 0, 0)
  }
  for (let j = 0; j < deep; j++) for (let i = 0; i < across; i++) { const a = j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1; index.push(a, c, b, b, c, d) }
  const g = new T.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
  const normal = g.attributes.normal; for (let j = 0; j <= deep; j++) { const a = j * (across + 1), b = a + across, m = [0, 1, 2].map(k => normal.array[a * 3 + k] + normal.array[b * 3 + k]), l = Math.hypot(...m); for (const v of [a, b]) normal.setXYZ(v, m[0] / l, m[1] / l, m[2] / l) }
  const grain = new Float32Array(n * 3); for (let i = 0; i < n; i++) grain[i * 3] = -1
  g.setAttribute('tone', new T.Float32BufferAttribute(tone, 4)); g.setAttribute('part', new T.Float32BufferAttribute(part, 4)); g.setAttribute('grain', new T.BufferAttribute(grain, 3))
  const group = new T.Group(), lids = new T.Mesh(g, skin.material), ball = new T.Mesh(new T.SphereGeometry(1, 96, 64), skin.eye); ball.scale.setScalar(.02); lids.castShadow = lids.receiveShadow = ball.receiveShadow = true
  group.add(lids, ball); return {group, lids, ball}
}
