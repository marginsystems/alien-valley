// The pod as the renderer sees it: the shapes of model.js in as few draws as they allow, their baked light, the glass,
// the lamps and the parts that move.
import * as T from 'three'
import {buildModel, DESK, SHEET} from './model.js'
import {DOOR, PANE, HULL, RAMP, LEG, strut} from './plan.js'
import {createPaint} from './paint.js'
import {createOwnShadow} from './own.js'
import {createGlass, createScreen} from './glass.js'
import {drawMarks} from './marks.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (now, to, dt, k) => now + (to - now) * (1 - Math.exp(-dt * k))

function mesh(bin, material) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(bin.position, 3)); g.setAttribute('normal', new T.BufferAttribute(bin.normal, 3)); g.setAttribute('uv', new T.BufferAttribute(bin.uv, 2)); g.setAttribute('bakeUv', new T.BufferAttribute(bin.uv2, 2)); g.setAttribute('tag', new T.BufferAttribute(bin.tag, 4, true)); g.setIndex(new T.BufferAttribute(bin.index, 1))
  const m = new T.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m
}
// Several copies of a part, each where its matrix puts it, as one.
function gather(list) {
  const n = list.reduce((s, [b]) => s + b.position.length / 3, 0), e = list.reduce((s, [b]) => s + b.index.length, 0), out = {position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2), uv2: new Float32Array(n * 2), tag: new Uint8Array(n * 4), index: new Uint32Array(e)}, v = new T.Vector3(), N = new T.Matrix3(); let at = 0, to = 0
  for (const [b, m] of list) {
    const k = b.position.length / 3, turned = m.determinant() < 0; N.getNormalMatrix(m)
    for (let i = 0; i < k; i++) { v.fromArray(b.position, i * 3).applyMatrix4(m).toArray(out.position, (at + i) * 3); v.fromArray(b.normal, i * 3).applyMatrix3(N).normalize().toArray(out.normal, (at + i) * 3) }
    out.uv.set(b.uv, at * 2); out.uv2.set(b.uv2, at * 2); out.tag.set(b.tag, at * 4)
    for (let i = 0; i < b.index.length; i += 3) { out.index[to + i] = b.index[i] + at; out.index[to + i + 1] = b.index[i + (turned ? 2 : 1)] + at; out.index[to + i + 2] = b.index[i + (turned ? 1 : 2)] + at } at += k; to += b.index.length
  }
  return out
}
// The baked light lies in one picture twice as high as wide: three shares above, the fourth below.
async function readLight(url, mark) {
  try {
    const about = await (await fetch(`${url}light.json`)).json(), size = about.size, bitmap = await createImageBitmap(await (await fetch(`${url}light.webp`)).blob(), {colorSpaceConversion: 'none', premultiplyAlpha: 'none'})
    const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size * 2; const pen = canvas.getContext('2d', {willReadFrequently: true}); pen.drawImage(bitmap, 0, 0); bitmap.close()
    const a = pen.getImageData(0, 0, size, size).data, b = pen.getImageData(0, size, size, size).data; for (let i = 3; i < a.length; i += 4) a[i] = b[i - 3]; canvas.width = canvas.height = 1
    const t = new T.DataTexture(new Uint8Array(a.buffer), size, size); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.fits = about.mark === mark; if (!t.fits) console.warn('The baked light of the pod is older than its shape: run tools/pod/bake.sh'); return t
  } catch (e) { console.warn('No baked light for the pod', e.message); const t = new T.DataTexture(new Uint8Array([215, 140, 40, 60]), 1, 1); t.needsUpdate = true; return t }
}

export async function buildPod({renderer, world, spot, board, assets = `${import.meta.env?.BASE_URL ?? '/'}pod/`}) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()), model = buildModel(SHEET), {bins} = model, bake = await readLight(assets, model.mark), own = createOwnShadow({renderer, world}), marks = drawMarks(anisotropy), paint = createPaint({world, anisotropy, bake, own, marks}), U = paint.uniforms
  const group = new T.Group(), hull = new T.Group(), feet = new T.Group(); group.add(hull, feet)
  hull.add(mesh(bins.hull, paint.material))
  const hinge = new T.Group(); hinge.position.set(0, DOOR.hinge.y, DOOR.hinge.z); hinge.add(mesh(bins.door, paint.material)); hull.add(hinge)
  const ramp = mesh(bins.ramp, paint.material); ramp.position.set(0, RAMP.sill.y, RAMP.sill.z); ramp.rotation.x = -spot.ramp.lean; feet.add(ramp)
  const rods = [1, -1].map(i => { const sleeve = mesh(bins.sleeve, paint.material), rod = new T.Mesh(sleeve.geometry, paint.material); rod.geometry = mesh(bins.rod, paint.material).geometry; rod.castShadow = rod.receiveShadow = true; sleeve.position.set(i * DOOR.strut.x, DOOR.strut.foot.y, DOOR.strut.foot.z); rod.position.x = i * DOOR.strut.x; hull.add(sleeve, rod); return {sleeve, rod} })
  { // Rods and pads: each leg as long as its ground asks, each pad flat on it.
    const list = [], a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), was = new T.Vector3(LEG.top.x - LEG.foot.x, LEG.top.y - LEG.foot.y, LEG.top.z - LEG.foot.z).normalize()
    for (const l of spot.legs) {
      const flip = new T.Matrix4().makeScale(l.side, 1, l.end); a.set(was.x * l.side, was.y, was.z * l.end); b.set(l.side * LEG.top.x - l.x, LEG.top.y - l.y, l.end * LEG.top.z - l.z).normalize()
      list.push([bins.foot, new T.Matrix4().compose(new T.Vector3(l.x, l.y, l.z), q.setFromUnitVectors(a, b), one).multiply(flip)]); list.push([bins.pad, new T.Matrix4().compose(new T.Vector3(l.x, l.y, l.z), q.setFromUnitVectors(up, b.copy(l.normal)), one).multiply(new T.Matrix4().makeRotationY(l.side * .7 + l.end))])
    }
    feet.add(mesh(gather(list), paint.material))
  }
  const glass = createGlass({paint, own}); hull.add(glass.window); hinge.add(glass.port)
  const screen = createScreen({board, paint}); screen.mesh.position.set(DESK.screen.x, DESK.screen.y, DESK.screen.z); screen.mesh.rotation.x = DESK.screen.lean; hull.add(screen.mesh)

  const words = mesh(bins.marks, paint.words), doorWords = mesh(bins.doorMarks, paint.words); for (const [m, to] of [[words, hull], [doorWords, hinge]]) { m.castShadow = false; m.renderOrder = 1; to.add(m) }

  const s = {}, middle = new T.Vector3(), warm = new T.Color(1, .80, .56), amber = new T.Color(1, .46, .12), inverse = new T.Matrix4(); let drawn = 99, sunAt = new T.Vector3(), lit = .5, guide = 0, dip = 1, seed = 4211
  const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return {
    group, hull, model, bake, paint, own,
    pose(angle) { hinge.rotation.x = -angle; strut(angle, s); for (const r of rods) { r.rod.position.y = s.y; r.rod.position.z = s.z; r.sleeve.rotation.x = r.rod.rotation.x = s.lean } this.angle = angle },
    // Lamps follow the daylight; in a storm the supply dips now and then, and the lamp over the door leads home.
    update(dt, {open, storm, within, now}) {
      group.updateWorldMatrix(true, false); U.uPod.value.copy(group.matrixWorld).invert(); U.uDoor.value = open; U.uDust.value = ease(U.uDust.value, storm, dt, .4)
      const day = world.light.sunColor?.value, bright = day ? clamp((day.r + day.g + day.b) / 20, 0, 1) : 1
      if (dt && luck() < dt * storm * .9) dip = .35 + .4 * luck(); dip = ease(dip, 1, dt, 5.5); const tremble = 1 - storm * .05 * (Math.sin(now * 61) * Math.sin(now * 23.7))
      lit = ease(lit, .55 + .45 * (1 - bright), dt, 1.2); const k = lit * dip * tremble; U.uLampIn.value.copy(warm).multiplyScalar(34 * k)
      guide = ease(guide, clamp((1 - bright) * 1.4 + storm, 0, 1), dt, 1.1); U.uLampOut.value.copy(warm).multiplyScalar(.12 + 26 * guide * (.6 + .4 * dip))
      const beat = Math.pow(.5 + .5 * Math.sin(now * 2.6), 6); U.uLampMast.value.copy(amber).multiplyScalar(.10 + (1.5 + 32 * guide) * beat)
      glass.update(dt, storm, now); screen.update(k, within)
      // The own shadow is drawn again when the door has moved a tenth of a degree, or the sun has.
      const sun = world.light.sunDirection.value; if (Math.abs(this.angle - drawn) > .0018 || sunAt.distanceToSquared(sun) > 1e-6) { drawn = this.angle; sunAt.copy(sun); middle.set(0, 1.75, .55).applyMatrix4(group.matrixWorld); own.draw(group, middle) }
    },
    glow(p, k, win, toWin, room) {
      const L = world.light, g = L.groundColor.value, s = L.skyColor.value, h = L.hazeColor?.value ?? s, A = U.uAdapt.value; toWin.set(0, (PANE.low + PANE.high) / 2, -HULL.deep).applyMatrix4(group.matrixWorld).sub(p); const far = toWin.length(), size = 4 * PANE.half * (PANE.high - PANE.low) / 2; toWin.divideScalar(far || 1)
      for (const c of ['r', 'g', 'b']) { const through = g[c] * .5 + (s[c] * .45 + h[c] * .55) * .55; win[c] = k * A * through * size / (Math.PI * (far * far + .5)); room[c] = k * (A * through * .035 + U.uLampIn.value[c] * .028) } return k
    },
    dispose() { group.traverse(o => o.geometry?.dispose()); paint.dispose(); own.dispose(); bake.dispose(); marks.dispose(); glass.dispose(); screen.dispose() }
  }
}
