// The crawler as one body with stiff bones: every part of the drawing (public/ride, packed by tools/ride/pack.mjs) and what is
// made here goes into one mesh, so the whole machine is one draw. Three of them share the bones: the near one, a lighter one for
// far away, and a coarse one that only throws the shadow. The glass is a fourth, it is left out for whoever sits inside.
//
// Everything is drawn in Caldera metres (C) in the axes of its part. A bone carries K, so what comes out is hull axes in metres.
import * as T from 'three'
import {once} from '../animal/thrift.js'
import {cabin, film, ladders, needle, slider, wheel} from './cabin.js'
import {K, UNITS} from './plan.js'

// How a surface behaves, see paint.js.
export const KIND = {paint: 0, machine: 1, metal: 2, rod: 3, tyre: 4, spring: 5, lens: 6, lamp: 7, roof: 8, tail: 9, screen: 10, solar: 11, rubber: 12, cleat: 13, bolt: 14, cloth: 15, soot: 16, plain: 17, inside: 18}
// Colour as on a chart, roughness, metalness, behaviour. The names are those of the drawing.
export const LOOKS = {
  HullArmorLight: ['#c6bfae', .55, 0, 'paint'], HullArmorMid: ['#a19c8e', .56, 0, 'paint'], HullArmorSlate: ['#646966', .55, 0, 'paint'], HullTeal: ['#5b6660', .55, 0, 'paint'], HullSignalRed: ['#96371c', .52, 0, 'paint'], HullHazardYel: ['#9a7a2c', .55, 0, 'paint'],
  HullDarkSteel: ['#2f3235', .58, .1, 'machine'], HullGunmetal: ['#5d6266', .46, .35, 'machine'], HullTitanium: ['#8f908c', .42, .9, 'metal'], HullChrome: ['#b9b9b6', .3, 1, 'bolt'], HullArmoredGlass: ['#0b0e10', .08, 0, 'lens'], HullCabinGlow: ['#1c1a17', .5, 0, 'screen'], HullHeadlight: ['#d9d3c4', .3, 0, 'lamp'], HullTaillight: ['#5a120c', .35, 0, 'tail'],
  Graphite: ['#25282b', .6, .1, 'machine'], Steel: ['#5a6064', .48, .3, 'machine'], Ceramic: ['#a8a28f', .58, 0, 'paint'], Signal: ['#9a3b1c', .54, 0, 'paint'], Alloy: ['#8a8c89', .45, .8, 'metal'], Lens: ['#101a1f', .1, 0, 'lens'], Rubber: ['#1c1d1f', .86, 0, 'rubber'], Bright: ['#b3b4b1', .34, 1, 'bolt'], Brass: ['#8b6a3c', .42, .9, 'metal'], Beam: ['#efe6cf', .3, 0, 'lamp'], Harness: ['#6e2b1e', .9, 0, 'cloth'], Screen: ['#0a0f10', .3, 0, 'screen'],
  TireRubber: ['#2b2a28', .9, 0, 'tyre'], TireTreadDust: ['#3a352e', .95, 0, 'tyre'], RimTitanium: ['#7d807f', .46, .7, 'machine'], HubDarkSteel: ['#3b4043', .52, .2, 'machine'], BrakeRotor: ['#6d6a66', .4, .95, 'metal'], AccentRed: ['#96371c', .52, 0, 'paint'], BoltsChrome: ['#a9aaa7', .36, 1, 'bolt'],
  PortalGun: ['#5f6569', .46, .35, 'machine'], PortalDark: ['#303437', .56, .1, 'machine'], PortalRed: ['#96371c', .52, 0, 'paint'], PortalChrome: ['#b3b4b1', .3, 1, 'bolt'],
  BogieGun: ['#646a6d', .46, .4, 'machine'], BogieDark: ['#2f3336', .56, .15, 'machine'], BogieTi: ['#8a8b87', .42, .9, 'metal'], BogieBronze: ['#7c5f3c', .44, .9, 'metal'], BogieChrome: ['#b3b4b1', .3, 1, 'bolt'], BogieRed: ['#96371c', .52, 0, 'paint'], CleatSteel: ['#565451', .5, .85, 'cleat'],
  StrutDark: ['#2f3336', .5, .15, 'machine'], StrutRed: ['#96371c', .52, 0, 'paint'], StrutChrome: ['#c6c6c3', .16, 1, 'rod'], SolarBusGold: ['#8a7444', .4, .9, 'metal'], ResearchCyanGlow: ['#12181a', .3, 0, 'lens'], ArmBronze: ['#7c5f3c', .44, .9, 'metal'], SolarCellBlue: ['#10141d', .22, .2, 'solar'],
  RamDark: ['#2b2f32', .52, .15, 'machine'], RamSeal: ['#8f3d1e', .6, 0, 'paint'], RamGun: ['#5f666a', .44, .4, 'machine'], RamRod: ['#b9bab7', .2, 1, 'rod'], Spring: ['#6d3a1f', .5, 0, 'spring'], Soot: ['#17140f', .85, .3, 'soot'], Roof: ['#d9d3c4', .3, 0, 'roof'], Liner: ['#8d8b80', .66, 0, 'inside'], Pad: ['#33322f', .94, 0, 'cloth'], Seat: ['#6b5f49', .95, 0, 'cloth'], Quilt: ['#a3abad', .96, 0, 'cloth'], Ink: ['#0b0c0c', .55, 0, 'plain'], Paper: ['#d6cdb6', .9, 0, 'plain']
}
const names = Object.keys(LOOKS), idOf = n => { const i = names.indexOf(n); if (i < 0) throw new Error(`no look for ${n}`); return i }

// --- bones: one number for every part that moves by itself
export const CLEATS = 30, SLEEVES = 8
export const BONE = (() => {
  let n = 0; const take = k => { const a = n; n += k; return a }
  const b = {hull: take(1), spinner: take(1), cups: take(1), fan: take(4), wheel: take(4), portal: take(4), swing: take(4), press: take(4), upper: take(8), lower: take(8), springTop: take(8), springLow: take(8), rodA: take(4), rodB: take(4), bogie: take(4), sprocket: take(8), roller: take(12), carrier: take(8), cleat: take(4 * CLEATS), sleeve: take(8 * SLEEVES), saddle: take(8), seatLow: take(8), seatTop: take(8), yoke: take(1), needle: take(2), slider: take(8)}
  b.count = n; return b
})()

const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(s, s, s))
// --- parts made here, in the same form as the packed ones
function made(list) { // [geometry, look, matrix, how open it lies, 0 to 255]
  const pos = [], nor = [], tag = [], idx = []; for (const [g, look, m, open = 255] of list) { const h = m ? g.applyMatrix4(m) : g, p = h.attributes.position, q = h.attributes.normal, at = pos.length / 3, id = idOf(look); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); tag.push(id, open, 0) } const ix = h.index ? h.index.array : Uint32Array.from({length: p.count}, (_, i) => i); for (const i of ix) idx.push(at + i) }
  const n = pos.length / 3; return {n, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: new Float32Array(n * 2).fill(1 - 2 / 2048), tag: Uint8Array.from(tag), full: Uint32Array.from(idx), mid: Uint32Array.from(idx), low: Uint32Array.from(idx)}
}
export const tube = (r, h, seg = 20, open = false) => new T.CylinderGeometry(r, r, h, seg, 1, open), turned = (list, seg = 24) => new T.LatheGeometry(list.map(p => new T.Vector2(...p)), seg)
// A box whose edges are cut, so that light finds them.
export function block(w, h, d, c = .012) {
  const s = new T.Shape(), a = w / 2 - c, b = h / 2 - c; s.moveTo(-a, -b - c); s.lineTo(a, -b - c); s.lineTo(a + c, -b); s.lineTo(a + c, b); s.lineTo(a, b + c); s.lineTo(-a, b + c); s.lineTo(-a - c, b); s.lineTo(-a - c, -b); s.closePath()
  return new T.ExtrudeGeometry(s, {depth: Math.max(.001, d - 2 * c), bevelEnabled: true, bevelThickness: c, bevelSize: c * .7, bevelOffset: -c * .7, bevelSegments: 1, curveSegments: 1}).translate(0, 0, -d / 2 + c)
}
// A round lamp that looks along +Z: housing, rim, glass.
const lamp = (r, look) => [[turned([[0, -.75 * r], [.45 * r, -.72 * r], [.8 * r, -.45 * r], [r, 0], [1.08 * r, .02 * r], [1.08 * r, .22 * r], [.96 * r, .22 * r], [.93 * r, .06 * r]], 22).rotateX(Math.PI / 2), 'Graphite'], [new T.SphereGeometry(r * 1.6, 18, 6, 0, Math.PI * 2, 0, .62).rotateX(Math.PI / 2).translate(0, 0, -1.6 * r * .814 + .02 * r), look]]
const moved = (list, m) => list.map(([g, look, n]) => [g, look, n ? m.clone().multiply(n) : m])

function extras() {
  const list = ladders(tube, block)
  // Two exhaust stacks behind the cabin roof, sooty at the top.
  for (const s of [-1, 1]) list.push([turned([[.20, 0], [.21, .05], [.21, .62], [.19, .66]], 24), 'HullDarkSteel', m4(s * .68, 1.52, -7.22)], [turned([[.165, .5], [.165, .92], [.18, .94], [.18, 1.02], [.15, 1.02], [.145, .55]], 24), 'Soot', m4(s * .68, 1.52, -7.22)], ...Array.from({length: 12}, (_, i) => { const a = i / 12 * Math.PI * 2; return [block(.03, .5, .02, .004), 'HullTitanium', m4(s * .68 + Math.sin(a) * .222, 1.84, -7.22 + Math.cos(a) * .222, 0, a)] }))
  // The lamp bar over the front of the roof: a tube on three feet with six lamps.
  const y = 2.52, z = 5.32; list.push([tube(.045, 2.5, 16).rotateZ(Math.PI / 2), 'HullDarkSteel', m4(0, y - .16, z - .06)]); for (const x of [-1.05, 0, 1.05]) list.push([tube(.035, .46, 12), 'HullDarkSteel', m4(x, y - .34, z - .06)], [block(.16, .05, .16, .01), 'Steel', m4(x, 2.06, z - .06)])
  for (const x of [-1.1, -.72, -.34, .34, .72, 1.1]) list.push(...moved(lamp(.145, 'Roof'), m4(x, y + .03, z, .10, x * .10)), [block(.05, .16, .05, .006), 'Steel', m4(x, y - .12, z - .05)])
  return made(list)
}
// The arm that pulls a wheel's axle along: an eye at each end, a forged beam between. `end` says to which eye a point belongs.
function arm() { const p = made([[tube(.17, .22, 24).rotateZ(Math.PI / 2), 'HullGunmetal'], [tube(.09, .27, 18).rotateZ(Math.PI / 2), 'BoltsChrome'], [block(.13, .17, 1, .025), 'HullGunmetal', m4(0, 0, .5)], [block(.15, .06, .8, .012), 'HullDarkSteel', m4(0, 0, .5)], [tube(.15, .22, 24).rotateZ(Math.PI / 2), 'HullGunmetal', m4(0, 0, 1)], [tube(.08, .27, 18).rotateZ(Math.PI / 2), 'BoltsChrome', m4(0, 0, 1)]]); p.end = Float32Array.from({length: p.n}, (_, i) => p.pos[i * 3 + 2] > .5 ? 1 : 0); for (let i = 0; i < p.n; i++) if (p.end[i]) p.pos[i * 3 + 2] -= 1; return p }
// The two legs of a belt as one plain pole, for shadows and from far.
function pole() { const p = made([[new T.CylinderGeometry(.075, .095, 1, 8), 'StrutChrome']]); p.end = Float32Array.from({length: p.n}, (_, i) => p.pos[i * 3 + 1] > 0 ? 1 : 0); for (let i = 0; i < p.n; i++) p.pos[i * 3 + 1] = 0; return p }
// A coil spring. Every ring keeps its shape: only how far it lies between its two seats is stored.
function coil(turns, r, wire, around = 14, sides = 8) {
  const n = Math.round(turns * around), pos = [], nor = [], idx = [], end = []; for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = Math.min(1, Math.max(0, (t * turns - .75) / (turns - 1.5))); for (let j = 0; j < sides; j++) { const b = j / sides * Math.PI * 2, u = Math.cos(b), v = Math.sin(b); pos.push(c * (r + wire * u), wire * v + (e <= 0 ? wire * (1 + .4 * (t * turns)) : e >= 1 ? -wire * (1 + .4 * (1 - t) * turns) : 0), -s * (r + wire * u)); nor.push(c * u, v, -s * u); end.push(e); if (i < n) { const p = i * sides + j, q = i * sides + (j + 1) % sides; idx.push(p, q, p + sides, q, q + sides, p + sides) } } }
  const m = pos.length / 3, tag = new Uint8Array(m * 3); for (let i = 0; i < m; i++) tag.set([idOf('Spring'), 220, 0], i * 3)
  const few = []; for (let i = 0; i < n; i += 2) for (let j = 0; j < sides; j += 2) { const p = i * sides + j, q = i * sides + (j + 2) % sides, o = Math.min(2, n - i) * sides; few.push(p, q, p + o, q, q + o, p + o) }
  return {n: m, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: new Float32Array(m * 2).fill(1 - 2 / 2048), tag, full: Uint32Array.from(idx), mid: Uint32Array.from(few), low: Uint32Array.from(few), end: Float32Array.from(end)}
}

async function open(at) {
  const [about, bin] = await Promise.all([fetch(`${at}crawler.json`).then(r => { if (!r.ok) throw new Error('crawler.json ' + r.status); return r.json() }), fetch(`${at}crawler.bin`).then(r => { if (!r.ok) throw new Error('crawler.bin ' + r.status); return r.arrayBuffer() })]), map = about.mats.map(idOf), parts = {}
  for (const [name, p] of Object.entries(about.parts)) {
    const P = new Uint16Array(bin, p.pos, p.n * 3), N = new Int8Array(bin, p.nor, p.n * 3), U = new Uint16Array(bin, p.uv, p.n * 2), G = new Uint8Array(bin, p.tag, p.n * 3), pos = new Float32Array(p.n * 3), nor = new Float32Array(p.n * 3), uv = new Float32Array(p.n * 2), tag = new Uint8Array(G), Wide = p.wide ? Uint32Array : Uint16Array
    for (let i = 0; i < p.n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = p.lo[k] + P[i * 3 + k] / 65535 * p.s; nor[i * 3 + k] = N[i * 3 + k] / 127 } uv[i * 2] = U[i * 2] / 65535; uv[i * 2 + 1] = U[i * 2 + 1] / 65535; tag[i * 3] = map[tag[i * 3]] }
    parts[name] = {n: p.n, pos, nor, uv, tag, full: new Wide(bin, ...p.full), mid: new Wide(bin, ...p.mid), low: new Wide(bin, ...p.low)}
  }
  return parts
}

// Where every part goes: [part, bone, matrix in the axes of that bone, second bone for its far end, slot for the press of a tyre].
function plan() {
  const list = [], hull = (p, m) => list.push([p, BONE.hull, m]), H = 2.02
  for (const p of ['hull', 'service', 'optics', 'beam', 'extras']) hull(p)
  for (const s of [-1, 1]) { hull('solarYoke', m4(s * 1.04, H, -4.65, 0, s * .1)); hull('solar', m4(s * 1.04, H + .68, -4.65, -.30, s * .1)) }
  hull('dishYoke', m4(-.82, H, 2.95, 0, 2.5)); hull('dish', m4(-.82, H + .72, 2.95, 0, 2.5).multiply(m4(0, 0, 0, -.62))); hull('mast', m4(.82, H, 4.55)); for (let i = 0; i < 5; i++) hull('louver', m4(0, 2.08, -5.75 - i * .2, .34))
  list.push(['spinner', BONE.spinner], ['cups', BONE.cups]); for (let i = 0; i < 4; i++) list.push(['fan', BONE.fan + i])
  const flip = m4(0, 0, 0, 0, Math.PI); let w = 0, b = 0
  for (const u of UNITS) {
    if (u.wheel) {
      const f = u.side < 0 ? flip : null, i = w++; list.push(['wheel', BONE.wheel + i, f, null, BONE.press + i], ['portal', BONE.portal + i, f], ['swing', BONE.swing + i, f], ['arm', BONE.rodA + i, null, BONE.rodB + i])
      for (let k = 0; k < 2; k++) { const c = i * 2 + k; list.push(['upper', BONE.upper + c], ['lower', BONE.lower + c], ['rod', BONE.lower + c], ['shock', BONE.springLow + c, null, BONE.springTop + c]) }
    } else {
      const i = b++, f = u.side < 0 ? flip : null; list.push(['bogie', BONE.bogie + i, f]); for (let k = 0; k < 2; k++) list.push(['sprocket', BONE.sprocket + i * 2 + k, f], ['carrier', BONE.carrier + i * 2 + k, f]); for (let k = 0; k < 3; k++) list.push(['roller', BONE.roller + i * 3 + k, f])
      for (let k = 0; k < CLEATS; k++) list.push(['cleat', BONE.cleat + i * CLEATS + k])
      for (let k = 0; k < 2; k++) { const c = i * 2 + k; for (let q = 0; q < SLEEVES; q++) list.push([`sleeve${q}`, BONE.sleeve + c * SLEEVES + q]); list.push(['pole', BONE.seatLow + c, null, BONE.seatTop + c], ['saddle', BONE.saddle + c], ['ramSeat', BONE.seatLow + c], ['ramSeat', BONE.seatTop + c, m4(0, 0, 0, Math.PI)], ['ramCoil', BONE.seatLow + c, null, BONE.seatTop + c]) }
    }
  }
  return list
}

// Puts the parts together. `take` says which list of faces of a part, or null to leave it out.
function join(parts, list, take, only) {
  const jobs = []; let points = 0, faces = 0
  for (const [name, bone, matrix, second, slot] of list) {
    const p = parts[name], which = take(name); if (!which) continue; const key = `${which}${only ? only.key : ''}`, cut = (p.cut ??= {})[key] ??= (() => { let idx = p[which]; if (only) { const keep = []; for (let i = 0; i < idx.length; i += 3) if (only(p.tag[idx[i] * 3])) keep.push(idx[i], idx[i + 1], idx[i + 2]); idx = keep } const map = new Int32Array(p.n).fill(-1), used = []; for (const i of idx) if (map[i] < 0) { map[i] = used.length; used.push(i) } return {used, idx: Uint32Array.from(idx, i => map[i])} })()
    if (cut.idx.length) { jobs.push([p, cut, bone, matrix, second, slot]); points += cut.used.length; faces += cut.idx.length }
  }
  const pos = new Float32Array(points * 3), nor = new Int8Array(points * 4), uv = new Uint16Array(points * 2), tint = new Uint8Array(points * 4), tag = new Uint8Array(points * 4), bone = new Uint16Array(points * 4), weight = new Uint8Array(points * 4), idx = new Uint32Array(faces), C = new T.Color(), v = new T.Vector3(), turn = new T.Matrix3()
  const looks = names.map(n => { const [hex, rough, metal, kind] = LOOKS[n]; C.set(hex); return [Math.sqrt(C.r) * 255, Math.sqrt(C.g) * 255, Math.sqrt(C.b) * 255, rough * 255, KIND[kind], metal * 255] }); let at = 0, f = 0
  for (const [p, cut, b, m, second, slot] of jobs) {
    if (m) turn.setFromMatrix4(m); const from = at
    for (const i of cut.used) {
      v.fromArray(p.pos, i * 3); if (m) v.applyMatrix4(m); v.toArray(pos, at * 3); v.fromArray(p.nor, i * 3); if (m) v.applyMatrix3(turn).normalize(); nor[at * 4] = v.x * 127; nor[at * 4 + 1] = v.y * 127; nor[at * 4 + 2] = v.z * 127
      uv[at * 2] = p.uv[i * 2] * 65535; uv[at * 2 + 1] = p.uv[i * 2 + 1] * 65535; const l = looks[p.tag[i * 3]]; tint.set([l[0], l[1], l[2], l[3]], at * 4); tag.set([l[4], p.tag[i * 3 + 1], p.tag[i * 3 + 2], l[5]], at * 4)
      const e = second != null ? Math.round(p.end[i] * 255) : 0; bone.set([b, second ?? b, slot ?? 0, slot ? 1 : 0], at * 4); weight.set([255 - e, e, 0, 0], at * 4); at++
    }
    for (const i of cut.idx) idx[f++] = from + i
  }
  const g = new T.BufferGeometry(), put = (n, a, k, norm) => g.setAttribute(n, once(new T.BufferAttribute(a, k, norm))); put('position', pos, 3); put('normal', nor, 4, true); put('shade', uv, 2, true); put('tint', tint, 4, true); put('tag', tag, 4); put('skinIndex', bone, 4); put('skinWeight', weight, 4, true); g.setIndex(once(new T.BufferAttribute(points > 65535 ? idx : Uint16Array.from(idx), 1)))
  g.boundingSphere = new T.Sphere(new T.Vector3(0, -.6, 0), 7.4); g.userData = {points, faces: faces / 3}; return g
}

// The hull around the cabin, in Caldera metres: from inside these faces are left out.
const CABIN = {x: 2.7, low: .02, high: 9, from: 1.9, to: 8.4}
function without(g) {
  const p = g.attributes.position, b = g.attributes.skinIndex, idx = g.index.array, keep = []
  // The longitudinal chassis members span the whole hull. Testing the
  // centre of those triangles leaves half a steel beam across the deck.
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], c = idx[i + 1], e = idx[i + 2]
    if (b.getX(a) === BONE.hull &&
        Math.min(p.getX(a), p.getX(c), p.getX(e)) < CABIN.x && Math.max(p.getX(a), p.getX(c), p.getX(e)) > -CABIN.x &&
        Math.min(p.getY(a), p.getY(c), p.getY(e)) < CABIN.high && Math.max(p.getY(a), p.getY(c), p.getY(e)) > CABIN.low &&
        Math.min(p.getZ(a), p.getZ(c), p.getZ(e)) < CABIN.to && Math.max(p.getZ(a), p.getZ(c), p.getZ(e)) > CABIN.from) continue
    keep.push(a, c, e)
  }
  const o = new T.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) o.setAttribute(n, a); o.setIndex(once(new T.BufferAttribute(idx.constructor.from(keep), 1))); o.boundingSphere = g.boundingSphere; o.userData = {faces: keep.length / 3}; return o
}

const breath = () => new Promise(r => setTimeout(r))              // so that a page still draws while this is put together
export async function loadModel({at = './ride/', quality = 1} = {}) {
  const parts = await open(at); parts.extras = extras(); parts.arm = arm(); parts.shock = coil(6.5, .165, .026); parts.ramCoil = coil(9, .118, .0135, 12, 6)
  parts.pole = pole(); parts.rod = made([[tube(.105, 1.22, 24).translate(0, .95, 0), 'StrutChrome']])
  const list = plan(), glass = id => names[id] === 'HullArmoredGlass'; glass.key = 'glass'; const solid = id => !glass(id); solid.key = 'solid'
  const tiny = new Set(['cleat', 'optics', 'beam', 'ramSeat', 'cups', 'spinner', 'mast', 'dishYoke', 'solarYoke']), inner = n => n.startsWith('sleeve')
  // From inside: the cabin of cabin.js in the place of the shell around it. The same points, fewer faces.
  const near = join(parts, list, n => n === 'pole' ? null : quality ? 'full' : tiny.has(n) || /^sleeve[2-7]/.test(n) ? 'low' : 'mid', solid); await breath(); const far = join(parts, list, n => n === 'cleat' ? 'low' : inner(n) || n === 'ramCoil' ? null : n === 'hull' || n === 'wheel' ? 'mid' : 'low', solid)
  await breath(); const shade = join(parts, list, n => inner(n) || n === 'ramCoil' || n === 'beam' || n === 'cups' ? null : 'low', solid), panes = join(parts, [list[0]], () => 'full', glass)
  parts.cabin = made(cabin(block, tube, turned, quality > 0)); parts.yoke = made(wheel(tube, block)); parts.needle = made(needle(block)); parts.slider = made(slider(block))
  await breath(); const room = join(parts, [['cabin', BONE.hull], ['yoke', BONE.yoke], ['needle', BONE.needle], ['needle', BONE.needle + 1], ...Array.from({length: 8}, (_, i) => ['slider', BONE.slider + i])], () => 'full'), inside = without(near)
  for (const p of Object.values(parts)) p.cut = null
  const dusty = film(); return {near, far, shade, panes, room, inside, dusty, dispose() { for (const g of [near, far, shade, panes, room, inside, dusty]) g.dispose() }}
}
