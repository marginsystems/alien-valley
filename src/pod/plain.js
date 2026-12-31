// The pod in plain boxes: right in size and in how it moves, nothing more.
import * as T from 'three'
import {HULL, FLOOR, CEILING, ROOM, DOOR, PANE, RAMP, RAIL, LEG, strut} from './plan.js'

export function buildPlain(spot, board) {
  const group = new T.Group(), hull = new T.Group(), feet = new T.Group(); group.add(hull, feet)
  const paint = new T.MeshStandardMaterial({color: 0xa8a294, roughness: .6}), dark = new T.MeshStandardMaterial({color: 0x3a3b3a, roughness: .7}), steel = new T.MeshStandardMaterial({color: 0x9a9a98, roughness: .35, metalness: 1}), glass = new T.MeshStandardMaterial({color: 0x223038, roughness: .05, transparent: true, opacity: .16, depthWrite: false})
  const box = (to, m, x0, x1, y0, y1, z0, z1) => { const b = new T.Mesh(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); b.castShadow = b.receiveShadow = true; to.add(b); return b }
  const {half: a, deep: b, low, roof, thick: t} = HULL, D = DOOR, P = PANE
  box(hull, paint, -a, -a + t, low, roof, -b, b); box(hull, paint, a - t, a, low, roof, -b, b); box(hull, paint, -a, a, CEILING, roof, -b, b); box(hull, dark, -a, a, low, FLOOR, -b, b)
  box(hull, paint, -a, -D.half, low, roof, b - t, b); box(hull, paint, D.half, a, low, roof, b - t, b); box(hull, paint, -D.half, D.half, D.high, roof, b - t, b)
  box(hull, paint, -a, -P.half, low, roof, -b, -b + t); box(hull, paint, P.half, a, low, roof, -b, -b + t); box(hull, paint, -P.half, P.half, low, P.low, -b, -b + t); box(hull, paint, -P.half, P.half, P.high, roof, -b, -b + t)
  box(hull, dark, ROOM.left, a - t, FLOOR, FLOOR + .5, -.4, .4); box(hull, dark, -a + t, ROOM.right, FLOOR, FLOOR + 1.7, -.8, .8); box(hull, dark, -a + t, a - t, FLOOR, FLOOR + .8, -b + t, ROOM.back)
  const pane = box(hull, glass, -P.half, P.half, P.low, P.high, -b + .05, -b + .07); pane.castShadow = false
  const screen = new T.Mesh(new T.PlaneGeometry(.56, .35), new T.MeshBasicMaterial({map: board.uniforms.uSheetA.value})); screen.position.set(.3, FLOOR + .95, ROOM.back - .12); screen.rotation.x = -.7; hull.add(screen)
  const hinge = new T.Group(); hinge.position.set(0, D.hinge.y, D.hinge.z); hull.add(hinge)
  box(hinge, paint, -D.leaf.half, D.leaf.half, -D.leaf.drop, 0, -D.leaf.plug, D.leaf.out)
  const rods = []
  for (const i of [1, -1]) { const sleeve = new T.Mesh(new T.CylinderGeometry(.035, .035, 1, 16).translate(0, .5, 0), dark), rod = new T.Mesh(new T.CylinderGeometry(.02, .02, 1, 16).translate(0, -.5, 0), steel); sleeve.scale.y = .8; rod.scale.y = .95; sleeve.castShadow = rod.castShadow = true; hull.add(sleeve, rod); rods.push({i, sleeve, rod}) }
  const ramp = new T.Group(); ramp.position.set(0, RAMP.sill.y, RAMP.sill.z); ramp.rotation.x = -spot.ramp.lean; feet.add(ramp); box(ramp, dark, -RAMP.half, RAMP.half, -RAMP.thick, 0, 0, RAMP.long)
  for (const i of [1, -1]) box(ramp, steel, i * RAIL.x - .025, i * RAIL.x + .025, RAIL.high - .05, RAIL.high, .12, 1.4)
  const up = new T.Vector3(0, 1, 0), v = new T.Vector3()
  for (const l of spot.legs) {
    const from = new T.Vector3(l.side * LEG.top.x, LEG.top.y, l.end * LEG.top.z), to = new T.Vector3(l.x, l.y, l.z), leg = new T.Mesh(new T.CylinderGeometry(.06, .05, from.distanceTo(to), 16), steel); leg.position.lerpVectors(from, to, .5); leg.quaternion.setFromUnitVectors(up, v.copy(from).sub(to).normalize()); leg.castShadow = true; feet.add(leg)
    const pad = new T.Mesh(new T.CylinderGeometry(.16, LEG.pad, .08, 24), dark); pad.position.set(l.x, l.y - .09, l.z); pad.quaternion.setFromUnitVectors(up, v.copy(l.normal)); pad.castShadow = pad.receiveShadow = true; feet.add(pad)
  }
  const s = {}
  return {
    group, hull,
    pose(angle) { hinge.rotation.x = -angle; strut(angle, s); for (const r of rods) { r.sleeve.position.set(r.i * D.strut.x, D.strut.foot.y, D.strut.foot.z); r.rod.position.set(r.i * D.strut.x, s.y, s.z); r.sleeve.rotation.x = r.rod.rotation.x = s.lean } },
    update() { screen.material.map = board.uniforms.uTurn.value > .5 ? board.uniforms.uSheetB.value : board.uniforms.uSheetA.value },
    dispose() { group.traverse(o => o.geometry?.dispose()); for (const m of [paint, dark, steel, glass, screen.material]) m.dispose() }
  }
}
