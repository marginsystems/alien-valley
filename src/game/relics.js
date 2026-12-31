// What animals leave behind: horns, spines, plates, eggs, shells, claws. Each is grown from the body plan of the kind it
// belongs to, in its colours. Metres; the root or the broken end is at the origin and the thing grows along +Y.
import * as T from 'three'
import {clamp, lerp, seeded} from '../animal/random.js'
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], rgb = c => { const q = new T.Color(c); return [q.r, q.g, q.b] }, step = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }
const BONE = rgb('#cbbb99'), IVORY = rgb('#c6b48d'), SOIL = rgb('#8a5f3e')

// A mesh in the making: corners with a colour and three numbers for the surface: streaks along it, speckles, gloss.
class Sheet {
  constructor() { this.position = []; this.color = []; this.uv = []; this.feel = []; this.index = [] }
  corner(p, c, u, v, feel) { this.position.push(...p); this.color.push(...c); this.uv.push(u, v); this.feel.push(...feel); return this.position.length / 3 - 1 }
  // Rows of equal length, joined; `flip` turns the outside in.
  weave(first, rows, across, flip = false) { for (let i = 0; i < rows - 1; i++) for (let j = 0; j < across - 1; j++) { const a = first + i * across + j, b = a + across; if (flip) this.index.push(a, b, a + 1, b, b + 1, a + 1); else this.index.push(a, a + 1, b, b, a + 1, b + 1) } }
  done(seam = 0) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2)); g.setAttribute('feel', new T.Float32BufferAttribute(this.feel, 3)); g.setIndex(this.index); g.computeVertexNormals()
    // Where a tube closes, both edges share one normal.
    if (seam) { const n = g.attributes.normal, v = new T.Vector3(), w = new T.Vector3(); for (let i = 0; i < seam.rows; i++) { const a = seam.first + i * seam.across, b = a + seam.across - 1; v.fromBufferAttribute(n, a); w.fromBufferAttribute(n, b); v.add(w).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z) } }
    g.computeBoundingBox(); g.computeBoundingSphere(); return g
  }
}

// A bent, tapering thing with a broken end: `bend` in radians over its length, `r(t, a)` its thickness.
function tube({long, bend, twist = 0, flat = 1, r, tone, feel, rows = 110, across = 33, seed}) {
  const s = new Sheet(), q = seeded(seed), chips = Array.from({length: across - 1}, () => q.range(-1, 1)), way = [[0, 0, 0]], dirs = []
  for (let i = 0; i < rows; i++) { const a = bend * Math.pow(i / (rows - 1), 1.15), d = [Math.sin(twist * i / rows) * .35, Math.cos(a), Math.sin(a)], l = Math.hypot(...d); dirs.push(d.map(v => v / l)); if (i) { const p = way[i - 1], h = long / (rows - 1); way.push([p[0] + dirs[i][0] * h, p[1] + dirs[i][1] * h, p[2] + dirs[i][2] * h]) } }
  for (let i = 0; i < rows; i++) { const t = i / (rows - 1), d = dirs[i], u = [1 - d[0] * d[0], -d[0] * d[1], -d[0] * d[2]], ul = Math.hypot(...u), U = u.map(v => v / ul), V = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]]
    for (let j = 0; j < across; j++) { const a = j / (across - 1) * Math.PI * 2, R = r(t, a), c = Math.cos(a) * R * flat, e = Math.sin(a) * R, chip = i < 3 ? chips[j % (across - 1)] * r(0, 0) * .16 * (1 - i / 3) : 0; s.corner([0, 1, 2].map(k => way[i][k] + U[k] * c + V[k] * e + d[k] * chip), tone(t, a), j / (across - 1), t, feel(t, a)) } }
  s.weave(0, rows, across)
  // The end where it broke: it dips in and shows what is inside.
  const lid = s.position.length / 3; for (let k = 0; k < 6; k++) for (let j = 0; j < across; j++) { const w = 1 - k / 5, p = s.position.slice(j * 3, j * 3 + 3), deep = r(0, 0) * .55 * (1 - w * w); s.corner([p[0] * w, p[1] * w + deep, p[2] * w], mix(BONE, SOIL, .25 + .55 * (1 - w)), j / (across - 1), k * .02, [.1, .9, 0]) }
  s.weave(lid, 6, across, true)
  return s.done({first: 0, rows, across})
}
// A shell or plate: a dome over an oval, with an inside, a keel, ribs and knobs along its rim.
function dome({wide, long, high, keel = 0, ribs = 0, knobs = 0, tone, seed, thick = .0035}) {
  const s = new Sheet(), q = seeded(seed), rows = 46, across = 97, wob = [q.range(0, 6), q.range(0, 6), q.range(0, 6)]
  const at = (t, a) => { const rim = 1 + knobs * .5 * Math.pow(Math.abs(Math.cos(a * 7)), 3) * step(.72, 1, t) + .025 * Math.sin(a * 3 + wob[0]) + .015 * Math.sin(a * 7 + wob[1]), x = Math.sin(a) * t * wide / 2 * rim, z = Math.cos(a) * t * long / 2 * rim
    const h = high * Math.pow(Math.max(0, 1 - t * t), .62) + keel * Math.exp(-((x / (wide * .06)) ** 2)) * (1 - t * t) + ribs * Math.pow(.5 + .5 * Math.cos(a * 14), 3) * step(.12, .5, t) * (1 - step(.92, 1, t)) + high * .05 * Math.sin(t * 34 + Math.sin(a * 2)) * step(.2, .9, t) * .35; return [x, h, z] }
  for (const inside of [0, 1]) { const first = s.position.length / 3; for (let i = 0; i < rows; i++) { const t = Math.max(.001, Math.pow(i / (rows - 1), .8)); for (let j = 0; j < across; j++) { const a = j / (across - 1) * Math.PI * 2, p = at(t, a); if (inside) p[1] = p[1] * .985 - thick * (1 - Math.pow(t, 12)); s.corner(p, inside ? mix(BONE, SOIL, .2 + .2 * t) : tone(t, a), j / (across - 1), t, inside ? [.1, .5, .35] : [.35, .55, .25]) } } s.weave(first, rows, across, !inside) }
  return s.done({first: 0, rows, across})
}
// An egg somebody has hatched from: open at the top, with a jagged edge and an inside.
function egg({high, tone, seed}) {
  const s = new Sheet(), q = seeded(seed), rows = 52, across = 73, jag = Array.from({length: across - 1}, (_, j) => .70 + .06 * Math.sin(j * .35 + 1) + q.range(-.045, .045)), R = high * .37
  for (const inside of [0, 1]) { const first = s.position.length / 3; for (let i = 0; i < rows; i++) for (let j = 0; j < across; j++) { const top = jag[j % (across - 1)], v = i / (rows - 1) * top, f = v * Math.PI, a = j / (across - 1) * Math.PI * 2, r = R * Math.sin(f) * (1 - .10 * Math.cos(f) * -1) - inside * high * .012, y = high * .5 * (1 - Math.cos(f)); s.corner([Math.cos(a) * Math.max(0, r), y + inside * high * .012 * (1 - v), Math.sin(a) * Math.max(0, r)], inside ? mix(IVORY, SOIL, .12) : tone(v, a), j / (across - 1), v, inside ? [0, .15, .3] : [0, 1, .3]) } s.weave(first, rows, across, !inside) }
  // The edge between outside and inside.
  const o = (rows - 1) * across, n = rows * across + o; for (let j = 0; j < across - 1; j++) s.index.push(o + j, n + j, o + j + 1, o + j + 1, n + j, n + j + 1)
  return s.done({first: 0, rows, across})
}

const MAKE = {
  horn(p, seed) { const c = p.skin, L = clamp(p.extras.hornLength || p.height * .3, .26, .40), R = L * .125, dark = mix(rgb(c.horn), BONE, .16), pale = mix(rgb(c.horn), BONE, .5); return {name: 'Shed horn', geometry: tube({seed, long: L, bend: .95 + seed % 7 * .11, twist: .5 + seed % 5 * .2, flat: .88, rows: 170, r: (t, a) => R * (Math.pow(1 - t, .74) + .012) * (1 + .075 * Math.pow(Math.abs(Math.sin(t * 58 + .3 * Math.sin(a))), .6) * (1 - step(.55, .8, t)) - .03 + .012 * Math.sin(a * 11 + t * 4)), tone: (t, a) => mix(mix(pale, dark, step(.05, .75, t)), SOIL, .35 * (1 - step(0, .18, t))), feel: t => [1, .25, .15 + .5 * step(.4, .95, t)]})} },
  spine(p, seed) { const c = p.skin, L = clamp(p.extras.ridgeHeight || p.height * .15, .22, .34), R = L * .115, dark = mix(rgb(c.horn), BONE, .12), pale = mix(rgb(c.horn), BONE, .55); return {name: 'Back spine', geometry: tube({seed, long: L, bend: .5, flat: .68, r: (t, a) => R * (Math.pow(1 - t, .8) + .014) * (1 + .55 * Math.exp(-((t / .07) ** 2)) + .035 * Math.sin(a * 9) * (1 - t)), tone: t => mix(mix(pale, dark, step(.1, .5, t)), SOIL, .4 * (1 - step(0, .12, t))), feel: t => [1, .3, .3]})} },
  plate(p, seed) { const c = p.skin, L = clamp(p.extras.ridgeHeight || p.height * .15, .22, .34), dark = mix(rgb(c.horn), BONE, .22), pale = mix(rgb(c.mark), BONE, .45); return {name: 'Back plate', geometry: tube({seed, long: L, bend: .28, flat: .13, across: 49, r: (t, a) => L * .30 * (Math.pow(Math.sin(Math.PI * clamp(.14 + t * .85, 0, 1)), .85) + .02) * (1 + .03 * Math.sin(t * 46) * Math.abs(Math.sin(a))), tone: (t, a) => mix(mix(pale, dark, .35 + .6 * Math.abs(Math.sin(a))), SOIL, .4 * (1 - step(0, .15, t))), feel: () => [.8, .5, .25]})} },
  tusk(p, seed) { const L = clamp(p.head.length * .5, .22, .34), R = L * .095; return {name: 'Milk tusk', geometry: tube({seed, long: L, bend: 1.0, flat: .85, r: (t, a) => R * (Math.pow(1 - t, .62) + .02) * (1 + .012 * Math.sin(a * 7 + 2)), tone: t => mix(IVORY, SOIL, .75 * (1 - step(.02, .3, t))), feel: t => [.7, .1, .75]})} },
  claw(p, seed) { const c = p.skin, L = p.giant ? .32 : clamp(p.height * .11, .15, .22), R = L * .19, dark = mix(rgb(c.horn), BONE, .08), pale = mix(rgb(c.horn), BONE, .42); return {name: 'Broken claw', geometry: tube({seed, long: L, bend: 1.55, flat: .62, r: (t, a) => R * (Math.pow(1 - t, .58) + .012) * (1 - .10 * Math.exp(-((Math.sin(a) + 1) ** 2) * 9) * (1 - t)), tone: t => mix(mix(pale, dark, step(.0, .5, t)), SOIL, .4 * (1 - step(0, .15, t))), feel: t => [1, .15, .55]})} },
  egg(p, seed) { const c = p.skin, pale = mix(rgb(c.belly), IVORY, .55); return {name: 'Hatched egg', geometry: egg({seed, high: clamp(p.height * .17, .16, .23), tone: () => pale}), speck: mix(rgb(c.mark), SOIL, .3)} },
  shell(p, seed) { const c = p.skin, base = rgb(c.base), mark = rgb(c.mark), back = rgb(c.back); return {name: 'Shed shell', geometry: dome({seed, wide: .30, long: .26, high: .078, ribs: .0045, knobs: .10, tone: (t, a) => mix(mix(back, base, step(.1, .8, t)), mark, .75 * step(.38, .62, .5 + .5 * Math.sin(a * 7 + Math.sin(t * 9) * 1.2)) * step(.25, .6, t))})} },
  scale(p, seed) { const c = p.skin, base = rgb(c.base), back = rgb(c.back); return {name: 'Loose scale', geometry: dome({seed, wide: .17, long: .24, high: .032, keel: .02, ribs: .0025, tone: (t, a) => mix(mix(back, base, step(.2, .9, t)), BONE, .25 * step(.8, 1, t))})} }
}
// What a kind may leave behind, best first. As long as there is a choice, no two kinds of a valley leave the same.
export function relicOf(plan, used = new Map()) {
  const x = plan.extras, list = []
  if (plan.stance === 'arch') list.push('shell'); if (plan.stance === 'sprawl') list.push('scale'); if (plan.pairs === 1) list.push('egg')
  if (x.ridge === 'spines') list.push('spine'); if (x.ridge === 'plates') list.push('plate'); if (x.horns && x.horns !== 'none' && x.horns !== 'crest') list.push('horn'); if (plan.head.tusks) list.push('tusk'); if (plan.giant) list.unshift('claw')
  list.push('claw', 'egg', 'scale'); return list.find(k => (used.get(k) ?? 0) < 1) ?? list[0]
}
export function relic(plan, type, seed) { const made = MAKE[type](plan, seed); made.type = type; return made }

// One surface for all of them: grain, streaks along the growth, speckles, and pores deep enough to catch the sun.
export function surface() {
  const m = new T.MeshStandardMaterial({vertexColors: true, roughness: .8, metalness: 0, side: T.DoubleSide}); m.name = 'relic'
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 feel; varying vec3 vFeel, vOwn; varying vec2 vWay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFeel = feel; vOwn = position; vWay = uv;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vFeel, vOwn; varying vec2 vWay;
      float rHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float rNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(rHash(i), rHash(i + vec3(1, 0, 0)), f.x), mix(rHash(i + vec3(0, 1, 0)), rHash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rHash(i + vec3(0, 0, 1)), rHash(i + vec3(1, 0, 1)), f.x), mix(rHash(i + vec3(0, 1, 1)), rHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      float rFade(float size) { return 1. - smoothstep(.25, .8, length(fwidth(vOwn)) / size); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      float rTurn = vWay.x * 6.28318, rStreak = rNoise(vec3(cos(rTurn) * 7., sin(rTurn) * 7., vWay.y * 5.)) * .6 + rNoise(vec3(cos(rTurn) * 19., sin(rTurn) * 19., vWay.y * 9.)) * .4;
      float rCloud = rNoise(vOwn * 34.), rFine = rNoise(vOwn * 420.) * rFade(.0024), rSpeck = smoothstep(.66, .74, rNoise(vOwn * 230.) * .65 + rNoise(vOwn * 90. + 7.) * .35);
      diffuseColor.rgb *= mix(1., .55 + .9 * rStreak, vFeel.x * .55) * (.86 + .28 * rCloud) * (1. - .10 * rFine);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.36, .27, .20), rSpeck * smoothstep(.6, 1., vFeel.y));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(.92, .34, vFeel.z) + (rCloud - .5) * .22 + (rStreak - .5) * .16, .22, 1.);')
      .replace('#include <normal_fragment_maps>', /* glsl */`{ float h = rStreak * vFeel.x * .00055 + rNoise(vOwn * 420.) * .00016 * rFade(.0024) + smoothstep(.55, .8, rNoise(vOwn * 150.)) * -.0005 * (.3 + .7 * vFeel.y) * rFade(.0066);
        vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }`)
  }
  m.customProgramCacheKey = () => 'relic'; return m
}
