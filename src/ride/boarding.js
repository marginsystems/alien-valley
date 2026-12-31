// A cut either side of the sealed hatch keeps the eye entirely outside
// the hull or at the seat. Only the traverse on the ladder is continuous.
import * as T from 'three'
import {smooth} from '../animal/random.js'
import {grips, onRails} from './hands.js'
import {K, LADDER} from './plan.js'

const BEGIN = .12, TOP = 1.68, END = 1.92
const down = new T.Euler(0, 0, 0, 'YXZ')
export class Boarding {
  constructor(ride, side, inward, camera) {
    this.ride = ride
    this.side = side
    this.inward = inward
    this.time = inward ? 0 : TOP - .001
    this.hands = grips()
    this.start = camera.position.clone()
    this.facing = camera.quaternion.clone()
  }
  step(dt) {
    this.time += this.inward ? dt : -dt
    return this.time < 0 || this.time > END
  }
  get atSeat() { return this.time >= TOP }
  get ladder() { return this.time >= BEGIN && this.time < TOP }
  get shutter() {
    return Math.max(1 - smooth(.023, .12, Math.abs(this.time - BEGIN)),
      1 - smooth(.046, .21, Math.abs(this.time - TOP)))
  }
  pose(camera) {
    if (!this.ladder) {
      if (this.inward && this.time < BEGIN) {
        camera.position.copy(this.start)
        camera.quaternion.copy(this.facing)
        camera.updateMatrixWorld()
      }
      return
    }
    const {side, ride} = this
    const t = (this.time - BEGIN) / (TOP - BEGIN), phase = Math.PI * (5.4 * t + .2)
    const lift = -.97 + 2.55 * t - .043 * Math.sin(phase * 2)
    // Both handrails should fit on a narrow phone.
    const span = 2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect
    const away = LADDER.x + Math.max(.636, Math.min(1.64, 1.02 / span)) + .041 * Math.cos(phase * 2)
    camera.position.set(side * away * K, lift * K, .036 * Math.sin(phase)).applyMatrix4(ride.group.matrixWorld)
    const pitch = (this.inward ? .09 - .32 * t : -.55 + .36 * t) + .021 * Math.sin(2 * phase)
    down.set(pitch, Math.PI - side * Math.PI / 2 + .032 * Math.cos(phase), .035 * Math.sin(phase))
    camera.quaternion.setFromEuler(down).premultiply(ride.group.quaternion)
    camera.updateMatrixWorld()
    onRails(this.hands, side, t)
  }
}
