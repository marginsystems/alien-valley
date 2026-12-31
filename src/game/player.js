// Somebody on foot in a heavy suit: walks, runs, crouches, jumps, and never ends up inside a rock or a wall.
import * as T from 'three'
import {clamp, lerp} from '../animal/random.js'
const TALL = 1.7, LOW = 1.02, R = .3, WALK = 2.3, RUN = 5.4, SNEAK = 1.15, STEP = .42, G = 9.81

export class Player {
  constructor(ground, {x, z, heading}) {
    this.ground = ground; this.pos = new T.Vector3(x, ground.height(x, z), z); this.vel = new T.Vector3(); this.yaw = heading; this.pitch = 0; this.eye = new T.Vector3(); this.low = 0; this.vLow = 0
    this.air = false; this.vy = 0; this.walked = 0; this.sway = 0; this.dip = 0; this.vDip = 0; this.breath = 0; this.y = this.pos.y; this.vY = 0; this.shake = 0; this.time = 0; this.speed = 0; this.crouch = 0; this.down = 0; this.steps = []; this.foot = 1; this.lean = 0; this.turn = {x: 0, y: 0}; this.pod = null; this.solids = []; this.puff = 0
  }
  place({x, y, z, heading}, pitch = 0) { this.pos.set(x, y ?? this.stand(x, z, y ?? 1e3), z); this.y = this.pos.y; this.vel.set(0, 0, 0); this.vY = this.vy = 0; this.yaw = heading; this.pitch = pitch; this.air = false; this.look() }
  look(dx = 0, dy = 0) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.35, 1.35) }

  // What a boot stands on: the middle of a few points, so that a single stone does not throw the eye about.
  stand(x, z) {
    const g = this.ground, p = this.tmp ??= new T.Vector3(); p.set(x, this.pos.y, z)
    const floor = this.pod ? this.pod.walk(p, 0) : null; if (floor !== null && floor !== undefined) return floor
    let h = g.height(x, z) * 2, top = -1e9; for (let i = 0; i < 6; i++) { const q = g.height(x + Math.sin(i * 1.047) * .17, z + Math.cos(i * 1.047) * .17); h += q; top = Math.max(top, q) } return Math.max(h / 8, top - .14)
  }
  // Can somebody get from here to there? Too steep or too high stops, everything else is stepped over.
  free(x, z) { const h = this.stand(x, z), up = h - this.pos.y; return up < (this.air ? .1 : STEP) + (this.air ? 0 : .0) }

  // `want`: {x: right, z: forward, run, crouch, jump}, each -1..1 or true
  update(dt, want) {
    const n = Math.max(1, Math.ceil(dt * 70)); this.steps.length = 0; this.time += dt
    for (let i = 0; i < n; i++) this.tick(dt / n, want)
    this.look(); this.compose(dt)
  }
  tick(dt, want) {
    const {pos, vel} = this, l = Math.hypot(want.x, want.z), k = l > 1 ? 1 / l : 1, ok = this.down <= 0
    const goalLow = want.crouch || this.down > 0 ? 1 : 0; this.vLow += (130 * (goalLow - this.low) - 21 * this.vLow) * dt; this.low += this.vLow * dt; this.crouch = clamp(this.low, 0, 1); this.down = Math.max(0, this.down - dt)
    const top = (want.crouch ? SNEAK : want.run && want.z > .1 ? RUN : WALK) * (want.z < -.1 ? .75 : 1) * (this.slow ?? 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    const gx = ok ? (s * want.z - c * want.x) * k * top : 0, gz = ok ? (c * want.z + s * want.x) * k * top : 0
    // A body with a suit on takes a moment to get going and to stop.
    const grip = this.air ? 1.2 : l ? (top > 3 ? 5.5 : 8) : 9, m = 1 - Math.exp(-grip * dt); vel.x += (gx - vel.x) * m; vel.z += (gz - vel.z) * m
    if (this.push) { vel.x += this.push.x; vel.z += this.push.z; this.push = null }
    if (want.jump && !this.air && ok && !want.crouch) { this.vy = 3.7; this.air = true; this.steps.push({kind: 'jump'}) }
    // Where the straight way is blocked it slides along: the first direction to either side that is free.
    let dx = vel.x * dt, dz = vel.z * dt; const far = Math.hypot(dx, dz), ox = pos.x, oz = pos.z
    if (far > 1e-6) {
      const ux = dx / far, uz = dz / far, reach = far + R; let done = false
      for (const a of [0, .45, -.45, .9, -.9, 1.35, -1.35]) {
        const e = Math.sin(a), f = Math.cos(a), x = ux * f + uz * e, z = uz * f - ux * e
        if (!this.free(pos.x + x * reach, pos.z + z * reach) || !this.free(pos.x + x * far, pos.z + z * far)) continue
        pos.x += x * far * f; pos.z += z * far * f; done = true; break
      }
      if (!done) { vel.x *= .5; vel.z *= .5 }
    }
    // The edge of what the suit's air allows.
    const edge = this.ground.half - 1.5; this.edge = Math.max(Math.abs(pos.x), Math.abs(pos.z)) > edge - .05; pos.x = clamp(pos.x, -edge, edge); pos.z = clamp(pos.z, -edge, edge)
    for (const o of this.solids) { const x = pos.x - o.x, z = pos.z - o.z, d = Math.hypot(x, z), r = o.r + R; if (d < r && d > 1e-4) { pos.x = o.x + x / d * r; pos.z = o.z + z / d * r } }
    this.ground.push?.(pos, R) // what stands in the land and is no height
    if (this.pod) this.pod.walk(pos, R)
    const mx = (pos.x - ox) / dt, mz = (pos.z - oz) / dt, went = Math.hypot(mx, mz); if (went < Math.hypot(vel.x, vel.z)) { vel.x = lerp(vel.x, mx, .4); vel.z = lerp(vel.z, mz, .4) }
    this.speed = went
    const h = this.stand(pos.x, pos.z)
    if (this.air) { this.vy -= G * dt; pos.y += this.vy * dt; if (pos.y <= h && this.vy < 0) { const hard = -this.vy; pos.y = h; this.air = false; this.vDip -= hard * .32; this.steps.push({kind: 'land', x: pos.x, z: pos.z, force: clamp(hard / 5, .3, 1)}); this.vy = 0 } }
    else if (pos.y - h > .55) { this.air = true; this.vy = 0 } else pos.y = h
    // Steps: the longer the faster.
    if (!this.air && went > .25) {
      const long = lerp(.62, 1.16, clamp((went - 1) / 4.4, 0, 1)) * (this.crouch > .5 ? .8 : 1), was = this.walked; this.walked += went * dt / long
      if (Math.floor(was) !== Math.floor(this.walked)) { this.foot = -this.foot; const wx = mx / went, wz = mz / went; this.steps.push({kind: 'step', x: pos.x - wz * -this.foot * .11 + wx * .1, z: pos.z - wx * this.foot * .11 + wz * .1, side: this.foot, heading: Math.atan2(wx, wz), force: clamp(.3 + went * .09, .3, .8) * (this.crouch > .5 ? .45 : 1)}) }
    }
    const e = this.air ? 0 : 1; this.moving = lerp(this.moving ?? 0, clamp(went / WALK, 0, 1.6) * e, 1 - Math.exp(-7 * dt))
    this.puff = clamp(this.puff + (went > 3.6 ? dt * .12 : -dt * .07), 0, 1); this.breath += dt * lerp(.24, .62, this.puff)
    // The eye rides on a spring over the ground, so boots go over stones and the picture does not.
    const w = 13; this.vY += (w * w * (pos.y - this.y) - 1.9 * w * this.vY) * dt; this.y += this.vY * dt; if (this.air) { this.y = lerp(this.y, pos.y, .3); this.vY = this.vy }
    this.vDip += (-190 * this.dip - 17 * this.vDip) * dt; this.dip += this.vDip * dt; this.shake = Math.max(0, this.shake - dt * 1.4)
  }
  // Head and hand: a small sway with every step, breath, and what shakes the ground.
  compose(dt) {
    const m = this.moving ?? 0, p = this.walked * Math.PI, run = clamp((this.speed - 3) / 2, 0, 1), q = this.shake * this.shake, t = this.time
    this.bob = {x: Math.sin(p) * .017 * m * (1 + run * .5), y: -Math.abs(Math.sin(p)) * .03 * m * (1 + run * .4) + .015 * m}
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), tall = lerp(TALL, LOW, this.crouch) - (this.down > 0 ? .35 * clamp(this.down * 2, 0, 1) : 0)
    this.eye.set(this.pos.x - c * this.bob.x, this.y + tall + this.bob.y + this.dip + Math.sin(this.breath * Math.PI * 2) * .004 * (1 + this.puff * 2), this.pos.z + s * this.bob.x)
    this.roll = Math.sin(p) * .0035 * m + (Math.sin(t * 31) + Math.sin(t * 23.7)) * .012 * q + (this.down > 0 ? .22 * Math.sin(clamp(this.down / 1.6, 0, 1) * Math.PI) : 0)
    this.nod = (Math.sin(t * 27.1) + Math.sin(t * 37.3)) * .009 * q
  }
  aim(camera) {
    camera.position.copy(this.eye); camera.rotation.set(0, 0, 0); camera.rotation.order = 'YXZ'
    camera.rotation.y = this.yaw + Math.PI; camera.rotation.x = this.pitch + this.nod; camera.rotation.z = this.roll; camera.updateMatrixWorld()
  }
  get forward() { const c = Math.cos(this.pitch); return (this.dir ??= new T.Vector3()).set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c) }
}
