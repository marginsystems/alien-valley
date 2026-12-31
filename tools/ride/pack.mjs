// Packs the crawler CR-07 of our own game Caldera Run (MIT) into public/ride: one file with every part of it, one picture
// with the baked shade, and the sounds. Run by tools/ride/pack.sh.
//   node tools/ride/pack.mjs <caldera-run> <out>
// A part keeps its own axes and its size in Caldera metres (Y up, Z forward). Per point: place, normal, where it is in the
// shade picture, and a tag: what it is made of, how much sky it sees (cast here), whether it is a chamfer or another thin
// face (paint goes there first). Three index lists: everything, the same shape with fewer faces, and a coarse one for shadows.
import {readFileSync, writeFileSync, copyFileSync, mkdirSync} from 'node:fs'
import {MeshoptEncoder, MeshoptSimplifier} from 'meshoptimizer'
import sharp from 'sharp'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'

const [from, out] = process.argv.slice(2); mkdirSync(out, {recursive: true})
await MeshoptEncoder.ready; await MeshoptSimplifier.ready

// Colours that the source wrote per point, by the name of what they are.
const NAMED = {
  '65,78,85': 'Steel', '130,137,136': 'Alloy', '12,16,20': 'Graphite', '191,25,6': 'Signal', '184,181,157': 'Ceramic', '16,108,135': 'Lens',
  '108,121,126': 'RamGun', '31,40,45': 'RamDark', '200,85,30': 'RamSeal', '179,191,193': 'RamRod', '167,175,184': 'Spring',
  '188,128,63': 'Brass', '142,151,146': 'Alloy', '63,66,65': 'Graphite', '98,108,110': 'Steel', '226,94,24': 'Signal', '193,58,27': 'Harness', '29,33,37': 'Rubber', '205,211,203': 'Bright', '24,60,76': 'Lens', '16,39,48': 'Lens', '225,206,163': 'Beam', '255,247,211': 'Beam', '63,218,214': 'Screen'
}
const SIZE = {5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4]}, WIDE = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4}

// Every triangle of a GLB as loose corners: {p, n, uv, mat} per material name.
function read(file, only) {
  const b = readFileSync(`${from}/public/models/${file}.glb`), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), bin = 28 + jl
  const get = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], [Kind, w] = SIZE[a.componentType], k = WIDE[a.type], step = v.byteStride ?? w * k, at = bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), o = new Kind(a.count * k)
    for (let e = 0; e < a.count; e++) { const s = b.buffer.slice(b.byteOffset + at + e * step, b.byteOffset + at + e * step + w * k); o.set(new Kind(s), e * k) }
    return {o, k, n: a.count}
  }
  const found = {}
  const up = new Map(); j.nodes.forEach((n, i) => { for (const c of n.children ?? []) up.set(c, i) })
  const own = n => new T.Matrix4().compose(new T.Vector3(...(n.translation ?? [0, 0, 0])), new T.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new T.Vector3(...(n.scale ?? [1, 1, 1])))
  const world = i => up.has(i) ? world(up.get(i)).multiply(own(j.nodes[i])) : own(j.nodes[i])
  for (const [i, node] of j.nodes.entries()) {
    if (node.mesh == null || only && node.name !== only) continue
    const m = world(i), nm = new T.Matrix3().getNormalMatrix(m)
    for (const p of j.meshes[node.mesh].primitives) {
      const pos = get(p.attributes.POSITION), nor = p.attributes.NORMAL != null && get(p.attributes.NORMAL), uv = p.attributes.TEXCOORD_0 != null && get(p.attributes.TEXCOORD_0), col = p.attributes.COLOR_0 != null && get(p.attributes.COLOR_0), idx = p.indices != null ? get(p.indices).o : Uint32Array.from({length: pos.n}, (_, i) => i), name = p.material != null ? j.materials[p.material].name : null, v = new T.Vector3()
      for (let t = 0; t < idx.length; t += 3) {
        const c = col ? [...col.o.subarray(idx[t] * col.k, idx[t] * col.k + 3)].join() : '', mat = name && !col ? name : NAMED[c]; if (!mat) throw new Error(`${file}: no name for the colour ${c}`)
        const part = found[mat] ??= {p: [], n: nor ? [] : null, uv: uv ? [] : null}
        for (let k = 0; k < 3; k++) {
          const i = idx[t + k]; v.fromArray(pos.o, i * 3).applyMatrix4(m); part.p.push(v.x, v.y, v.z)
          if (nor) { v.fromArray(nor.o, i * 3).applyMatrix3(nm).normalize(); part.n.push(v.x, v.y, v.z) }; if (uv) part.uv.push(uv.o[i * 2], uv.o[i * 2 + 1])
        }
      }
    }
  }
  return found
}
// Normals for what came without: smooth where faces meet flatter than 38 degrees.
function crease(p) {
  const n = p.length / 9, face = [], at = new Map(), key = i => `${Math.round(p[i] * 2e4)},${Math.round(p[i + 1] * 2e4)},${Math.round(p[i + 2] * 2e4)}`, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), o = []
  for (let f = 0; f < n; f++) { a.fromArray(p, f * 9); b.fromArray(p, f * 9 + 3).sub(a); c.fromArray(p, f * 9 + 6).sub(a); face.push(b.clone().cross(c)); for (let k = 0; k < 3; k++) { const q = key(f * 9 + k * 3); at.has(q) ? at.get(q).push(f) : at.set(q, [f]) } }
  const unit = face.map(v => v.clone().normalize()), cos = Math.cos(38 / 57.2958)
  for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) { a.set(0, 0, 0); for (const g of at.get(key(f * 9 + k * 3))) if (unit[f].dot(unit[g]) > cos) a.add(face[g]); a.normalize(); if (!(a.lengthSq() > .5)) a.copy(unit[f]); o.push(a.x, a.y, a.z) }
  return o
}
// Thin faces between two others: chamfers, rims, bolt heads.
function thin(p, width) { const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), o = []; for (let f = 0; f < p.length; f += 9) { a.fromArray(p, f); b.fromArray(p, f + 3); c.fromArray(p, f + 6); const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), high = b.clone().sub(a).cross(c.clone().sub(a)).length() / (long || 1); const w = high < width ? 255 : 0; o.push(w, w, w) } return o }

// Where each baked picture lies in the one we ship, in parts of 2048.
const SHEET = 2048, PLACE = {hero_hull: [0, 0, 1024], hero_wheel: [1024, 0, 1024], hero_bogie: [0, 1024, 1024], hero_portal: [1024, 1024, 512], hero_swing_axle: [1536, 1024, 512], hero_dish_parabola: [1024, 1536, 512], hero_solar_panel: [1536, 1536, 500]} // the last 12 pixels are white, for parts without a picture
const PARTS = [
  // name, file, node, thin faces below this width, share of faces kept for the middle one, and for the shadow
  ['hull', 'hero_hull', null, .05, .4, .10], ['service', 'hero_service', null, .04, .3, .05], ['optics', 'recovery', 'Optics', .03, .25, .05], ['beam', 'recovery', 'Beam', 0, .3, .04],
  ['wheel', 'hero_wheel', null, .035, .5, .11], ['portal', 'hero_portal', null, .03, .5, .14], ['swing', 'hero_swing_axle', null, .03, .5, .12], ['bogie', 'hero_bogie', null, .03, .45, .10],
  ['sprocket', 'hero_bogie_sprocket', null, .02, .4, .1], ['roller', 'hero_bogie_roller', null, .015, .4, .1], ['carrier', 'hero_bogie_carrier', null, .015, .5, .2], ['cleat', 'hero_cleat', null, .02, .4, .15],
  ['upper', 'hero_coilover_upper', null, .02, .4, .12], ['lower', 'hero_coilover_lower', null, .02, .4, .12],
  ['dish', 'hero_dish_parabola', null, .02, .4, .1], ['dishYoke', 'hero_dish_yoke', null, .02, .4, .1], ['solar', 'hero_solar_panel', null, .02, .6, .1], ['solarYoke', 'hero_solar_yoke', null, .02, .4, .1],
  ['mast', 'hero_lidar_mast', null, .02, .4, .1], ['spinner', 'hero_lidar_spinner', null, .015, .5, .1], ['cups', 'hero_anemometer', null, .01, .5, .1], ['fan', 'hero_hull_fan', null, .015, .5, .1], ['louver', 'hero_radiator_louver', null, .012, .6, .3],
  ...Array.from({length: 8}, (_, i) => [`sleeve${i}`, 'track_ram', `Sleeve${i}`, .012, i ? .5 : .4, .06]), ['saddle', 'track_ram', 'Saddle', .012, .5, .2], ['ramSeat', 'track_ram', 'Seat', .012, .25, .06]
]
const FULL = {sleeve0: .5, sleeve1: .5, sleeve2: .5, sleeve3: .5, sleeve4: .5, sleeve5: .5, sleeve6: .5, sleeve7: .5, ramSeat: .35, optics: .55, beam: .3, service: .75} // these come finer than anybody can see

const mats = [], shelf = new Map(), chunks = []; let size = 0
const put = a => { const at = size, b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = -b.length & 3; chunks.push(b, Buffer.alloc(pad)); size += b.length + pad; return at }
const corners = found => Object.values(found).flatMap(x => x.p)
const tree = p => new MeshBVH(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)))
const raw = PARTS.map(([name, file, node]) => [name, read(file, node)]), fixed = tree(raw.filter(([n]) => ['hull', 'service', 'optics'].includes(n)).flatMap(([, f]) => corners(f)))
// Rays over the half sphere above a point, the same ones for all, thicker towards the normal.
const RAYS = Array.from({length: 40}, (_, i) => { const u = (i + .5) / 40, a = i * 2.399963, r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)] }), ray = new T.Ray(), tx = new T.Vector3(), ty = new T.Vector3()
function sky(bvh, p, n, far) { let open = 0; tx.set(Math.abs(n.x) < .8 ? 1 : 0, Math.abs(n.x) < .8 ? 0 : 1, 0).cross(n).normalize(); ty.crossVectors(n, tx); for (const [a, b, c] of RAYS) { ray.direction.copy(tx).multiplyScalar(a).addScaledVector(ty, b).addScaledVector(n, c).normalize(); ray.origin.copy(p).addScaledVector(n, .004).addScaledVector(ray.direction, .002); const h = bvh.raycastFirst(ray, T.DoubleSide); open += h && h.distance < far ? (h.distance / far) ** 1.5 : 1 } return open / RAYS.length }

for (const [i, [name, file, , width, midShare, lowShare]] of PARTS.entries()) {
  const found = raw[i][1], bvh = ['hull', 'service', 'optics', 'beam'].includes(name) ? fixed : tree(corners(found)), place = PLACE[file]
  const pos = [], nor = [], uv = [], tag = [], full = [], mid = [], known = new Map()
  for (const [mat, m] of Object.entries(found)) {
    let id = mats.indexOf(mat); if (id < 0) id = mats.push(mat) - 1
    const n = m.n ?? crease(m.p), edge = thin(m.p, width), list = []
    for (let v = 0; v < m.p.length / 3; v++) {
      const p = m.p.slice(v * 3, v * 3 + 3), q = n.slice(v * 3, v * 3 + 3), l = Math.hypot(...q) || 1, u = place && m.uv ? [m.uv[v * 2], m.uv[v * 2 + 1]] : null
      const key = [...p.map(x => Math.round(x * 1e4)), ...q.map(x => Math.round(x / l * 100)), ...(u ? u.map(x => Math.round(x * 4096)) : []), id, edge[v]].join()
      let at = known.get(key); if (at == null) { at = pos.length / 3; known.set(key, at); pos.push(...p); nor.push(...q.map(x => x / l)); if (u) uv.push((place[0] + .5 + Math.min(1, Math.max(0, u[0])) * (place[2] - 1)) / SHEET, (place[1] + .5 + Math.min(1, Math.max(0, u[1])) * (place[2] - 1)) / SHEET); else uv.push(1 - 2 / SHEET, 1 - 2 / SHEET); tag.push(id, 255, edge[v]) }
      list.push(at)
    }
    const f = Float32Array.from(pos), nf = Float32Array.from(nor), clean = []; for (let t = 0; t < list.length; t += 3) if (list[t] !== list[t + 1] && list[t + 1] !== list[t + 2] && list[t] !== list[t + 2]) clean.push(list[t], list[t + 1], list[t + 2])
    const fewer = (l, share, error) => Array.from(MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(l), f, 3, nf, 3, [.25, .25, .25], null, Math.max(12, Math.floor(l.length * share / 3) * 3), error, ['Permissive', 'Prune', 'ErrorAbsolute'])[0])
    const best = FULL[name] ? fewer(clean, FULL[name], .004) : clean; full.push(...best); mid.push(...fewer(best, midShare / (FULL[name] ?? 1) > 1 ? 1 : midShare / (FULL[name] ?? 1), .02))
  }
  let low = Array.from(MeshoptSimplifier.simplify(Uint32Array.from(full), Float32Array.from(pos), 3, Math.max(24, Math.floor(full.length * lowShare / 3) * 3), .06, ['Permissive', 'Prune', 'ErrorAbsolute'])[0])
  // Drop points nobody uses, put the rest in the order in which they are drawn.
  const map = new Int32Array(pos.length / 3).fill(-1); let n = 0; for (const l of [full, mid, low]) for (const v of l) if (map[v] < 0) map[v] = n++
  const lo = [0, 1, 2].map(k => { let m = 1e9; for (let v = k; v < pos.length; v += 3) m = Math.min(m, pos[v]); return m }), hi = [0, 1, 2].map(k => { let m = -1e9; for (let v = k; v < pos.length; v += 3) m = Math.max(m, pos[v]); return m }), s = Math.max(...hi.map((h, k) => h - lo[k])) || 1
  const P = new Uint16Array(n * 3), N = new Int8Array(n * 3), U = new Uint16Array(n * 2), G = new Uint8Array(n * 3), at = new T.Vector3(), up = new T.Vector3()
  for (let v = 0; v < map.length; v++) {
    const w = map[v]; if (w < 0) continue
    for (let k = 0; k < 3; k++) { P[w * 3 + k] = Math.round((pos[v * 3 + k] - lo[k]) / s * 65535); N[w * 3 + k] = Math.round(nor[v * 3 + k] * 127); G[w * 3 + k] = tag[v * 3 + k] }
    U[w * 2] = uv[v * 2] * 65535; U[w * 2 + 1] = uv[v * 2 + 1] * 65535
    G[w * 3 + 1] = Math.round(255 * sky(bvh, at.fromArray(pos, v * 3), up.fromArray(nor, v * 3), bvh === fixed ? .9 : .35))
  }
  const list = l => { const a = n > 65535 ? new Uint32Array(l.length) : new Uint16Array(l.length); l.forEach((v, k) => a[k] = map[v]); return [put(a), a.length] }
  shelf.set(name, {n, lo: lo.map(x => +x.toFixed(5)), s: +s.toFixed(6), wide: n > 65535, pos: put(P), nor: put(N), uv: put(U), tag: put(G), full: list(full), mid: list(mid), low: list(low)})
  console.log(name.padEnd(12), 'points', String(n).padStart(6), 'faces', full.length / 3, mid.length / 3, low.length / 3)
}
writeFileSync(`${out}/crawler.bin`, Buffer.concat(chunks)); writeFileSync(`${out}/crawler.json`, JSON.stringify({mats, parts: Object.fromEntries(shelf)}))
// The shade pictures, one beside the other. A white corner is for everything that has none.
const tiles = await Promise.all(Object.entries(PLACE).map(async ([file, [x, y, w]]) => ({input: await sharp(`${from}/public/textures/${file}_ao.png`).resize(w, w).removeAlpha().greyscale().toColourspace('srgb').png().toBuffer(), left: x, top: y})))
tiles.push({input: {create: {width: 12, height: 12, channels: 3, background: '#fff'}}, left: SHEET - 12, top: SHEET - 12})
const sheet = await sharp({create: {width: SHEET, height: SHEET, channels: 3, background: '#fff'}}).composite(tiles).png().toBuffer()
await sharp(sheet).webp({quality: 84, smartSubsample: true}).toFile(`${out}/shade.webp`); await sharp(sheet).resize(1024, 1024).webp({quality: 80}).toFile(`${out}/shade-low.webp`)
for (const s of ['idle', 'drive', 'chain', 'rock', 'ram', 'brake', 'latch']) copyFileSync(`${from}/public/audio/${s}.wav`, `${out}/${s}.wav`)
console.log('bytes', size, mats.join(' '))
