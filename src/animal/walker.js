// How an animal of any build moves.
//
// A foot that stands is a fixed point in the world. It never moves until it lifts. Everything above it follows
// from physics that hold for a mouse and a dinosaur alike:
//  - stride, cadence and the share of time a foot stands come from the Froude number v² / (g · leg),
//  - the push of each standing leg follows Alexander's force curve (two humps walking, one hump running),
//    and the trunk above each pair of legs is a mass on that push, so weight is computed and not drawn,
//  - times scale with sqrt(leg / g). That is why a giant looks slow and a small one busy.
import {Vector3} from 'three'
import {G} from './genome.js'
import {seeded, clamp, lerp, smooth} from './random.js'

const V = () => new Vector3()
const frac = v => v - Math.floor(v)
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const UP = new Vector3(0, 1, 0)
const STEP = 1 / 120

export class Walker {
  constructor(plan, ground, {x = 0, z = 0, heading = 0} = {}) {
    this.plan = plan; this.ground = ground
    const H = plan.height, leg = plan.leg
    this.T = Math.sqrt(leg / G)
    this.x = x; this.z = z; this.yaw = heading
    this.v = 0; this.a = 0; this.w = 0; this.bend = 0
    this.want = {speed: 0, turn: 0, gaze: null, low: 0, call: 0} // gaze: a point it looks at, low 0..1: nose to the ground, call 0..1: mouth open
    this.clock = 0; this.rate = 0; this.duty = .7; this.moving = 0; this.gallop = 0; this.effort = 0
    this.time = 0; this.events = []
    this.random = seeded(plan.seed ^ 0x51ed)

    // Trunk: points along the spine from the root of the tail to the root of the neck.
    const last = plan.girdles[plan.pairs - 1]
    this.z0 = plan.girdles[0].z - plan.rear; this.z1 = last.z + plan.front
    this.parts = [0, 5, 6, 8, 9][plan.pairs]
    this.spine = Array.from({length: this.parts + 1}, (_, i) => ({p: V(), side: V(), z: lerp(this.z0, this.z1, i / this.parts)}))
    this.span = Math.max(.001, last.z - plan.girdles[0].z)

    this.girdles = plan.girdles.map(g => ({
      ...g, ride: H + g.hipDrop, y: 0, vy: 0, sway: 0, vs: 0, roll: 0, vr: 0, turn: 0, vt: 0, load: 1, base: 0, p: V(), side: V(), up: V(), fwd: V()
    }))
    this.pitch = plan.tilt; this.vp = 0; this.arch = 0

    this.legs = []
    this.girdles.forEach((g, pair) => {
      for (const side of [1, -1]) {
        const reach = g.bone[0] + g.bone[1] + g.bone[2]
        this.legs.push({
          pair, side, g, reach, offset: 0, stands: true, u: 1, load: 1, yaw: heading, out: side * (plan.stance === 'sprawl' ? .5 : plan.stance === 'arch' ? 1.1 : .06),
          plant: V(), normal: new Vector3(0, 1, 0), from: V(), to: V(), toNormal: new Vector3(0, 1, 0), aside: [0, 0], peak: 0, foot: V(), n: new Vector3(0, 1, 0),
          hip: V(), knee: V(), ankle: V(), ball: V(), tip: V(), hinge: V(), across: V(), give: 0, since: 9, back: 0
        })
      }
    })
    this.legs.forEach(l => { l.offset = this.offsetOf(l, 0) })

    const {neck, tail} = plan
    this.neck = Array.from({length: neck.n + 1}, V); this.neckRest = Array.from({length: neck.n + 1}, V)
    this.head = {dx: 0, dz: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, vyaw: 0, pitch: 0, vpitch: 0, base: V(), dir: V(), side: V(), up: V(), look: 0, lookPitch: 0, until: 1, blink: 0, nextBlink: 2, eye: 0, jaw: 0}
    this.tail = Array.from({length: tail.n + 1}, () => ({p: V(), v: V(), t: V(), was: V()}))
    this.tailSide = V()
    this.breath = 0; this.lungs = 0
    this.jiggle = V(); this.vj = V(); this.lastVy = 0
    this.place(x, z, heading)
  }

  // Stand still at a spot, feet under the hips.
  place(x, z, heading) {
    this.x = x; this.z = z; this.yaw = heading; this.v = this.w = this.a = this.bend = 0
    for (const l of this.legs) {
      l.aside[0] = l.aside[1] = 0
      this.neutral(l, x, z, heading, 0, l.plant); this.footing(l.plant, l.normal)
      l.foot.copy(l.plant); l.n.copy(l.normal); l.from.copy(l.plant); l.to.copy(l.plant); l.stands = true; l.yaw = heading; l.u = 1
    }
    this.feel()
    for (const g of this.girdles) { g.y = g.base + g.ride; g.vy = g.sway = g.vs = g.vr = g.turn = g.vt = 0; g.roll = this.slopeRoll(g) }
    this.shape()
    this.head.yaw = heading; this.head.pitch = -this.plan.head.tilt; this.settleHead(true)
    this.hangTail(0, true)
    this.pose()
  }

  // ---- where a foot belongs ----
  neutral(l, x, z, yaw, bend, out) {
    const g = l.g, run = this.plan.stance === 'upright' ? clamp(this.v * this.v / (G * this.plan.leg) / 3, 0, 1) : 0
    const a = bend * g.z, sx = l.side * g.footOut * (1 - run * (this.plan.pairs === 1 ? .55 : this.plan.pairs > 2 ? 0 : g.kind === 'fore' ? .38 : -.12)) // hind feet pass outside the front ones
    const lx = bend * g.z * g.z / 2 + sx * Math.cos(a) + g.footZ * Math.sin(a), lz = g.z - sx * Math.sin(a) + g.footZ * Math.cos(a)
    const c = Math.cos(yaw), s = Math.sin(yaw)
    return out.set(x + lx * c + lz * s, 0, z - lx * s + lz * c)
  }

  // Height and tilt of the ground under a foot of this size. A foot rests on the high spots.
  footing(p, normal) {
    const r = this.plan.height * .055, h = this.ground
    const a = h.height(p.x, p.z), b = h.height(p.x + r, p.z), c = h.height(p.x - r, p.z), d = h.height(p.x, p.z + r), e = h.height(p.x, p.z - r)
    normal.set((c - b) / (2 * r), 1, (e - d) / (2 * r)); normal.normalize()
    if (normal.y < .75) { const k = Math.sqrt((1 - .75 * .75) / Math.max(1e-6, normal.x * normal.x + normal.z * normal.z)); normal.x *= k; normal.z *= k; normal.y = .75 }
    p.y = a
    return Math.max(a, b, c, d, e) - Math.min(a, b, c, d, e)
  }

  // Real animals look where they step: a few places around the wanted one, the flat and free one wins.
  chooseSpot(l) {
    const r = this.plan.height * (this.plan.stance === 'column' ? .1 : .13), p = this.tmpA ??= V(), n = this.tmpN ??= V()
    const H = this.plan.height, level = this.moving > 0 || l.g.base ? l.g.base : null
    let best = 1e9, bx = 0, bz = 0
    // Only where all of these are too far down or up, at the edge of a ledge, does it look further.
    for (let i = 0; i < (best > 1.5 ? 21 : 9); i++) {
      const a = i * 2.4, k = i ? r * (i < 5 ? .55 : i < 9 ? 1 : i < 15 ? 1.7 : 2.5) : 0, dx = Math.cos(a) * k, dz = Math.sin(a) * k
      p.set(l.to.x + dx, 0, l.to.z + dz)
      const rough = this.footing(p, n) / (this.plan.height * .1)
      let cost = k / r * .32 + (1 - n.y) * 5 + rough * .7 + (level === null ? 0 : Math.max(0, Math.abs(p.y - level) / H - .26) * 14)
      for (const o of this.legs) if (o !== l && o.stands) { const d = Math.hypot(o.plant.x - p.x, o.plant.z - p.z) / (this.plan.height * .2); if (d < 1) cost += (1 - d) * 4 }
      if (cost < best) { best = cost; bx = dx; bz = dz }
    }
    l.aside[0] = bx; l.aside[1] = bz
  }

  // Where the body will be in t seconds, with the speed it is about to have.
  ahead(t) {
    const o = this.future ??= {x: 0, z: 0, yaw: 0}
    let {x, z, yaw, v, w} = this
    const n = 5, dt = t / n, goal = this.goalSpeed(), up = this.pull(goal), turn = this.goalTurn()
    for (let i = 0; i < n; i++) {
      v += clamp(goal - v, -up * dt, up * dt); w += clamp(turn - w, -this.twist * dt, this.twist * dt)
      yaw += w * dt * .5; x += Math.sin(yaw) * v * dt; z += Math.cos(yaw) * v * dt; yaw += w * dt * .5
    }
    o.x = x; o.z = z; o.yaw = yaw
    return o
  }
  goalSpeed() { return clamp(this.want.speed, 0, this.plan.top) * (1 - .85 * clamp(this.near ?? 0, 0, 1)) } // `near`: something big close ahead
  pull(goal) { return G * (this.plan.giant ? .07 : .22) * (goal < this.v ? 1.35 : 1) }
  get twist() { return (this.plan.giant ? .22 : .7) / (this.T * this.T) * .32 }
  goalTurn() {
    const grip = this.plan.giant ? .1 : this.plan.stance === 'arch' ? .35 : .42, most = Math.min((this.plan.giant ? .2 : .5) / this.T, grip * G / Math.max(.1, this.v))
    return clamp(this.want.turn, -1, 1) * most
  }

  // ---- rhythm ----
  // How much later than the left hind foot this foot lands, in strides. One rule for any number of legs:
  // each pair follows the pair behind it, a quarter of a stride later when walking, half a stride when running.
  offsetOf(l, froude) {
    const {pairs, stance} = this.plan
    if (this.gallop > .5) return [[0, .13], [.44, .57]][l.pair][l.side > 0 ? 0 : 1]
    const slow = pairs === 2 ? (stance === 'sprawl' ? .4 : .25) : pairs === 3 ? .34 : .28
    const lag = stance === 'column' ? .25 : lerp(slow, .5, smooth(.3, .75, froude))
    return frac(l.pair * lag + (l.side > 0 ? 0 : .5))
  }

  step(dt) {
    const {plan, T} = this, h = plan.leg, H = plan.height
    this.time += dt

    // Drive.
    const goal = this.goalSpeed(), pull = this.pull(goal), aim = clamp((goal - this.v) / (.35 * T), -pull, pull)
    this.a += clamp(aim - this.a, -pull * dt / (.5 * T), pull * dt / (.5 * T))
    this.v = Math.max(0, this.v + this.a * dt)
    if (goal === 0 && this.v < .004 * Math.sqrt(G * h)) { this.v = 0; if (this.a < 0) this.a = 0 }
    this.w += clamp(this.goalTurn() - this.w, -this.twist * dt, this.twist * dt)
    this.yaw += this.w * dt * .5
    this.x += Math.sin(this.yaw) * this.v * dt; this.z += Math.cos(this.yaw) * this.v * dt
    this.yaw += this.w * dt * .5
    const most = (plan.stance === 'sprawl' ? .55 : plan.stance === 'arch' ? .1 : .3) / Math.max(H, this.span)
    const bend = clamp(this.w / Math.max(this.v, .5 * Math.sqrt(G * h)), -most, most)
    this.bend += (bend - this.bend) * (1 - Math.exp(-dt / (.6 * T)))

    // Stride.
    const r = this.span / 2 + this.girdles[0].footOut, foot = Math.max(this.v, Math.abs(this.w) * r * .8), froude = foot * foot / (G * h)
    if (plan.agile) { if (froude > 2.7) this.gallop = 1; else if (froude < 1.9) this.gallop = 0 }
    let stride = h * Math.max(.55, 2.3 * Math.pow(froude, .3))
    const room = plan.pairs > 2 && plan.stance !== 'column' ? Math.min(1.1 * h, plan.gap * (plan.stance === 'arch' ? 1.7 : .92)) : (plan.stance === 'column' ? .46 : 1.12) * h
    const least = plan.pairs === 1 ? .36 : plan.pairs === 2 ? (this.gallop ? .27 : plan.stance === 'column' ? .64 : .36) : plan.stance === 'column' ? .64 : plan.pairs === 3 ? .42 : .46
    stride = Math.min(stride, room / least)
    let duty = clamp(.53 * Math.pow(Math.max(froude, .01), -.14), least, .8)
    duty = Math.max(least, Math.min(duty, room / stride))
    this.duty += (duty - this.duty) * (1 - Math.exp(-dt / (.8 * T)))
    this.travel = this.duty * stride
    const calm = .32 / T, pace = foot / stride
    this.moving += ((foot > .06 * Math.sqrt(G * h) ? 1 : 0) - this.moving) * (1 - Math.exp(-dt / (.5 * T)))
    let restless = false
    const tol = .075 * h, resting = !goal && !this.want.turn
    for (const l of this.legs) {
      if (!l.stands) { restless = true; continue }
      const n = this.neutral(l, this.x, this.z, this.yaw, this.bend, this.tmpB ??= V())
      // The flat patch chosen beside a rock is the intended landing.
      // At rest, trying to correct that offset just lifts the same foot forever.
      l.error = resting
        ? Math.hypot(n.x + l.aside[0] - l.plant.x, n.z + l.aside[1] - l.plant.z)
        : Math.hypot(n.x - l.plant.x, n.z - l.plant.z)
      if (l.error > tol) restless = true
    }
    const rate = Math.max(pace, restless ? calm : 0)
    this.rate += (rate - this.rate) * (1 - Math.exp(-dt / (.25 * T)))
    this.clock += this.rate * dt
    this.froude = froude

    // Feet.
    const beta = this.duty, swing = Math.max(this.rate, calm * .8) / (1 - beta)
    let flying = 0; for (const l of this.legs) if (!l.stands) flying++
    for (const l of this.legs) {
      // A new gait is taken up in the air. A standing foot may only be told to leave earlier, never to wait.
      const shift = (frac(this.offsetOf(l, froude) - l.offset + .5) - .5) * (1 - Math.exp(-dt * this.rate * (l.stands ? 1.5 : 4)))
      l.offset = frac(l.offset + (l.stands ? Math.min(0, shift) : shift))
      const p = frac(this.clock - l.offset); l.phase = p; l.since += dt
      if (l.stands) {
        const due = p >= beta && p < beta + (1 - beta) * .6 && l.since > .35 * beta / Math.max(this.rate, calm)
        const late = l.back > this.travel * .5 * 1.3 + .06 * h && foot > .1 * Math.sqrt(G * h) && l.since > .1 * T, far = l.stretch > .985 && l.since > .12 * T && l.back > 0 && this.v > .1 * Math.sqrt(G * h)
        if ((due && (foot > .08 * Math.sqrt(G * h) || l.error > tol * .6)) || late || (far && (flying < this.legs.length / 2 || (l.stretch > 1.02 && plan.pairs === 2)))) { this.lift(l); flying++ }
      } else {
        const goal = p < beta ? 1 : (p - beta) / (1 - beta)
        l.u += dt * swing * (1 + clamp(3 * (goal - l.u), -.4, .8))
        this.fly(l, Math.min(1, l.u))
        if (l.u >= 1) this.land(l)
      }
    }
    this.feel()
    this.carry(dt)
    this.shape()
    this.settleHead(false, dt)
    this.hangTail(dt)
    this.live(dt)
  }

  lift(l) {
    l.stands = false; l.u = 0; l.from.copy(l.foot); l.fromYaw = l.yaw; l.fromNormal = (l.fromNormal ??= V()).copy(l.normal)
    this.aimFoot(l); this.chooseSpot(l); l.to.x += l.aside[0]; l.to.z += l.aside[1]
    l.away = l.fold ?? 0
  }
  aimFoot(l) {
    const left = (1 - l.u) * (1 - this.duty) / Math.max(this.rate, .26 / this.T), half = this.duty / (2 * Math.max(this.rate, 1e-3))
    const lead = this.v > 0 || Math.abs(this.w) > .01 ? Math.min(half, this.travel / 2 / Math.max(this.v, .05)) : 0
    const f = this.ahead(left + lead)
    this.neutral(l, f.x, f.z, f.yaw, this.bend, l.to); l.toYaw = f.yaw
    return l.to
  }
  fly(l, u) {
    const {plan} = this, H = plan.height, h = plan.leg
    if (u < .72) { const x = l.to.x, z = l.to.z; this.aimFoot(l); l.to.x += l.aside[0]; l.to.z += l.aside[1]; if (u > .02) { const k = .35; l.to.x = lerp(x, l.to.x, k); l.to.z = lerp(z, l.to.z, k) } }
    this.footing(l.to, l.toNormal)
    // Leaves gently, crosses fast, is at rest over the ground when it lands.
    const s = u * u * u * (u * (u * 6 - 15) + 10), k = lerp(u * u * (3 - 2 * u), s, .35)
    const f = l.foot
    f.x = lerp(l.from.x, l.to.x, k); f.z = lerp(l.from.z, l.to.z, k)
    const bow = Math.sin(Math.PI * u) * H * (plan.pairs === 1 ? .035 : .02) * l.side
    f.x += Math.cos(this.yaw) * bow; f.z -= Math.sin(this.yaw) * bow
    const run = clamp(this.froude, 0, 2), high = h * (plan.giant ? .075 : plan.stance === 'arch' ? .16 : .085) * (1 + run * .7) * (plan.stance === 'sprawl' ? .7 : 1)
    const bump = Math.pow(u, 1.15) * Math.pow(1 - u, 1.65) / .1373
    const line = lerp(l.from.y, l.to.y, k)
    f.y = line + high * bump
    // Never through a stone on the way.
    const under = this.ground.height(f.x, f.z) + high * .35 * Math.min(1, bump * 1.4)
    l.peak = Math.max(0, under - f.y, l.peak * .93)
    f.y += l.peak * Math.min(1, 6 * u * (1 - u) * 1.4)
    l.n.copy(l.fromNormal).lerp(l.toNormal, smooth(.2, .9, u)).normalize()
    l.yaw = l.fromYaw + wrap(l.toYaw - l.fromYaw) * k
  }
  land(l) {
    l.stands = true; l.u = 1; l.since = 0; l.peak = 0; l.plant.copy(l.to); l.foot.copy(l.to); l.normal.copy(l.toNormal); l.n.copy(l.toNormal); l.yaw = l.toYaw
    this.events.push({x: l.plant.x, y: l.plant.y, z: l.plant.z, normal: l.normal, heading: l.yaw + l.out, radius: this.plan.height * .06, force: clamp(.25 + .35 * this.froude, .2, 1), leg: this.legs.indexOf(l), toes: l.g.toes, toe: l.g.toe, side: l.side})
  }

  // Ground under each pair of legs, and how hard each leg pushes.
  feel() {
    const beta = this.duty, q = .42 * (1 - smooth(.25, .8, this.froude ?? 0)), mean = 2 / Math.PI * (1 + q / 3)
    for (const g of this.girdles) { g.sum = 0; g.base = 0; g.cop = 0; g.spread = 0; g.left = g.right = 0; g.most = 1e9 }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    for (const l of this.legs) {
      const g = l.g
      if (l.stands) { const t = clamp((l.phase ?? 0) / beta, 0, 1) - .5; l.load = lerp(1, Math.max(0, (Math.cos(Math.PI * t) - q * Math.cos(3 * Math.PI * t)) / mean), this.moving) } else l.load = 0
      const dx = l.foot.x - this.x, dz = l.foot.z - this.z
      l.lx = dx * c - dz * s; l.lz = dx * s + dz * c // in the animal's own frame
      l.back = g.z + g.footZ - l.lz
      g.sum += l.load; g.cop += l.load * l.lx
      const at = l.stands ? l.plant.y : lerp(l.from.y, l.to.y, smooth(0, 1, l.u))
      g.base += at / 2
      if (l.side > 0) { g.left = l.load; g.hl = at; g.zl = l.lz } else { g.right = l.load; g.hr = at; g.zr = l.lz }
    }
  }
  slopeRoll(g) { return Math.atan2(g.hl - g.hr, 2 * g.footOut) * (this.plan.stance === 'sprawl' ? .75 : this.plan.stance === 'arch' ? .6 : .3) }

  // The trunk is a mass carried by the legs.
  carry(dt) {
    const {plan, T} = this, H = plan.height, h = plan.leg, n = this.girdles.length, arch = plan.stance === 'arch', sprawl = plan.stance === 'sprawl'
    const lean = clamp(Math.atan2(this.v * this.w, G), -.4, .4) * (arch ? .25 : sprawl ? .4 : .75)
    // Legs swing wide at speed, so the trunk rides a little lower.
    const half = this.travel / 2 * this.moving, w0 = 1.9 / T
    for (const g of this.girdles) {
      const pad = plan.stance === 'column' ? g.sole : 0, l = this.legs[this.girdles.indexOf(g) * 2], out = g.footOut - g.hipOut, long = l.reach * (pad ? lerp(.985, .95, smooth(.08, .35, this.froude ?? 0)) : .955)
      const ride = Math.min(g.ride, Math.sqrt(Math.max(.2 * H * H, long * long - half * half - out * out)) + g.hipDrop + pad) - (this.moving * (pad ? .004 : .015) * H)
      const push = lerp(1, g.sum / (2 * this.duty), this.moving)
      g.load = push
      g.bias = (g.bias ?? 0) + (push - 1 - (g.bias ?? 0)) * Math.min(1, dt / (2.2 * T))
      let target = g.base + ride + (n > 1 ? g.z * clamp(this.a / G, -.3, .3) * .3 : 0)
      // The belly clears what lies under it and what is coming, not only the ground between its own two feet.
      const free = plan.depth * .7 + g.hipDrop * .3, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), ahead = this.v * .9 * T
      for (const z of n > 1 ? [0, -.5, .5, .5 + ahead / plan.gap] : [0]) target = Math.max(target, this.ground.height(g.p.x + sy * z * plan.gap, g.p.z + cy * z * plan.gap) + free)
      // Bend for a low landing before it comes.
      for (const side of [0, 1]) {
        const leg = this.legs[this.girdles.indexOf(g) * 2 + side]; if (leg.stands || leg.u < .15) continue
        const top = leg.to.y + Math.sqrt(Math.max(.05, (.96 * leg.reach) ** 2 - half * half - out * out)) + g.hipDrop + pad
        if (top < target) target = lerp(target, top, smooth(.15, .8, leg.u))
      }
      const off = (g.y - target) / (.1 * H)
      let force = G * (push - 1 - g.bias) * (arch ? .7 : this.gallop ? .8 : 1) - w0 * w0 * (g.y - target) * (1 + Math.min(6, off * off * .5)) - 1.5 * w0 * g.vy
      if (n > 2) for (const o of this.girdles) if (Math.abs(o.z - g.z) < plan.gap * 1.2 && o !== g) force += ((o.y - g.y) - ((o.base + o.ride) - (g.base + g.ride))) * w0 * w0 * 1.6
      // Legs push, they cannot pull: nothing comes down much faster than it falls.
      g.vy += clamp(force, -1.8 * G, 6 * G) * dt; g.y += g.vy * dt
      // A leg is only so long.
      for (const side of [0, 1]) {
        const leg = this.legs[this.girdles.indexOf(g) * 2 + side]; if (!leg.stands) continue
        const flat = Math.hypot(leg.foot.x - leg.hip.x, leg.foot.z - leg.hip.z), top = leg.foot.y + Math.sqrt(Math.max(0, (.985 * leg.reach) ** 2 - flat * flat)) + g.hipDrop + pad
        const over = g.y - top
        if (over > 0) { g.y -= Math.min(over * Math.min(1, dt * 9 / T), 1.1 * Math.sqrt(G * H) * dt); if (g.vy > 0) g.vy *= 1 - Math.min(1, dt * 8 / T) }
      }
      // Over the standing foot, and into the curve.
      const cop = g.sum > .05 ? g.cop / g.sum - this.bend * g.z * g.z / 2 : 0, shift = lerp(0, cop, this.moving) * (n === 1 ? .34 : plan.stance === 'column' ? .22 : arch ? .05 : sprawl ? .1 : .16) + Math.tan(lean) * H * .55
      const ws = 1.6 / T; g.vs += (ws * ws * (shift - g.sway) - 1.6 * ws * g.vs) * dt; g.sway += g.vs * dt
      const tip = this.slopeRoll(g) - lean + (g.left - g.right) * .5 * this.moving * (n === 1 ? .085 : arch ? .02 : sprawl ? .05 : plan.stance === 'column' ? .035 : .055) * (g.kind === 'fore' ? .6 : 1)
      const wr = 3.2 / T; g.vr += (wr * wr * (tip - g.roll) - 1.4 * wr * g.vr) * dt; g.roll += g.vr * dt
      const reach = -(g.zl - g.zr) / (2 * Math.max(g.footOut, .3 * H)) * (sprawl ? .42 : arch ? .06 : .16) * this.moving
      const wt = 5 / T; g.vt += (wt * wt * (reach - g.turn) - 1.6 * wt * g.vt) * dt; g.turn += g.vt * dt
    }
    if (n === 1) {
      const run = clamp(this.froude / 2.5, 0, 1), goal = plan.tilt * (1 - .45 * run) + clamp(this.a / G, -.3, .3) * .5 + (this.girdles[0].load - 1) * .035
      const wp = 2.4 / T; this.vp += (wp * wp * (goal - this.pitch) - 1.6 * wp * this.vp) * dt; this.pitch += this.vp * dt
    }
    // Hind feet forward and front feet back: the back curls. Stretched out: it opens.
    if (n === 2 && !sprawl) {
      const back = this.girdles[0], front = this.girdles[1], curl = ((back.zl + back.zr) / 2 - back.z - ((front.zl + front.zr) / 2 - front.z)) / h
      const goal = clamp(curl * (this.gallop ? .085 : plan.giant ? .01 : .03), -.09, .11) * H
      this.arch += (goal - this.arch) * (1 - Math.exp(-dt / (.12 * T)))
    }
  }

  // Curves through the pairs of legs.
  at(z, key) {
    const g = this.girdles, n = g.length
    if (n === 1) return key === 'y' ? g[0].y + Math.sin(this.pitch) * z : g[0][key]
    if (z <= g[0].z) return g[0][key] + (z - g[0].z) * (g[1][key] - g[0][key]) / (g[1].z - g[0].z) * (key === 'y' ? .85 : .3)
    if (z >= g[n - 1].z) return g[n - 1][key] + (z - g[n - 1].z) * (g[n - 1][key] - g[n - 2][key]) / (g[n - 1].z - g[n - 2].z) * (key === 'y' ? .85 : .3)
    let i = 0; while (z > g[i + 1].z) i++
    const a = g[i], b = g[i + 1], d = b.z - a.z, t = (z - a.z) / d
    const ma = i > 0 ? (b[key] - g[i - 1][key]) / (b.z - g[i - 1].z) * d : b[key] - a[key], mb = i < n - 2 ? (g[i + 2][key] - a[key]) / (g[i + 2].z - a.z) * d : b[key] - a[key]
    const t2 = t * t, t3 = t2 * t
    return a[key] * (2 * t3 - 3 * t2 + 1) + ma * (t3 - 2 * t2 + t) + b[key] * (3 * t2 - 2 * t3) + mb * (t3 - t2)
  }
  lateral(z) { // sideways offset: the curve of the path, the sway, and the S of a crawling back
    const g = this.girdles, n = g.length, base = this.bend * z * z / 2
    if (n === 1) return base + g[0].sway + g[0].turn * z
    if (z <= g[0].z) return base + g[0].sway + g[0].turn * (z - g[0].z)
    if (z >= g[n - 1].z) return base + g[n - 1].sway + g[n - 1].turn * (z - g[n - 1].z)
    let i = 0; while (z > g[i + 1].z) i++
    const a = g[i], b = g[i + 1], d = b.z - a.z, t = (z - a.z) / d, t2 = t * t, t3 = t2 * t
    return base + a.sway * (2 * t3 - 3 * t2 + 1) + a.turn * d * (t3 - 2 * t2 + t) + b.sway * (3 * t2 - 2 * t3) + b.turn * d * (t3 - t2)
  }
  heading(z) { const e = this.plan.height * .05; return this.yaw + Math.atan2(this.lateral(z + e) - this.lateral(z - e), 2 * e) }
  line(z, out) { // a point of the spine in the world
    const n = this.girdles.length, slope = n === 1 ? Math.sin(this.pitch) : (this.girdles[n - 1].y - this.girdles[0].y) / this.span
    const k = n === 1 ? Math.cos(this.pitch) : 1 / Math.sqrt(1 + slope * slope), x = this.lateral(z), zz = z * k, s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    const w = 2 * z / this.span
    return out.set(this.x + x * c + zz * s, this.at(z, 'y') + (n === 2 ? this.arch * (1 - Math.min(w * w, 4)) : 0) + this.rise(z), this.z - x * s + zz * c)
  }
  rise(z) { // the back at rest: withers a little up, croup a little down
    const d = this.plan.depth, f = this.girdles[this.girdles.length - 1].z, b = this.girdles[0].z
    return z > f ? (z - f) / (this.z1 - f) * d * (this.plan.stance === 'arch' ? .02 : .13) : z < b ? -((b - z) / (b - this.z0)) * d * .1 : 0
  }
  shape() {
    for (const s of this.spine) { this.line(s.z, s.p); const a = this.heading(s.z), r = this.at(s.z, 'roll'); s.side.set(Math.cos(a) * Math.cos(r), Math.sin(r), -Math.sin(a) * Math.cos(r)); s.yaw = a }
    const e = this.plan.height * .06, a = this.tmpC ??= V(), b = this.tmpD ??= V()
    for (const g of this.girdles) {
      this.line(g.z, g.p); this.line(g.z + e, a); this.line(g.z - e, b); g.fwd.subVectors(a, b).normalize()
      const y = this.heading(g.z), r = g.roll; g.side.set(Math.cos(y) * Math.cos(r), Math.sin(r), -Math.sin(y) * Math.cos(r)); g.side.addScaledVector(g.fwd, -g.side.dot(g.fwd)).normalize(); g.up.crossVectors(g.fwd, g.side)
      g.yaw = y
    }
    for (const l of this.legs) this.hip(l)
  }
  hip(l) {
    const g = l.g, up = this.plan.stance === 'upright'
    // The shoulder blade slides on the ribs, the hip hardly.
    const slide = clamp((l.lz ?? g.z) - g.z - g.footZ, -this.plan.leg * .6, this.plan.leg * .6) * (up ? (g.kind === 'fore' ? .13 : .04) : .03)
    l.hip.copy(g.p).addScaledVector(g.side, l.side * g.hipOut).addScaledVector(g.up, -g.hipDrop).addScaledVector(g.fwd, slide)
    l.stretch = l.hip.distanceTo(l.foot) / l.reach
  }

  // ---- neck, head, tail ----
  settleHead(now, dt = 0) {
    const {plan, T, head} = this, neck = plan.neck, end = this.spine[this.parts], root = end.p
    const yaw = end.yaw, slope = plan.pairs === 1 ? this.pitch - plan.tilt : Math.atan2(end.p.y - this.spine[0].p.y, this.z1 - this.z0)
    // The neck at rest: up from the shoulders, then over.
    const seg = neck.length / neck.n, run = clamp(this.froude ?? 0, 0, 2.5) / 2.5 * (plan.giant ? 0 : 1)
    let y = 0, z = 0
    // Nose to the ground: as far down as the neck reaches.
    const low = head.low ?? 0, down = low ? -Math.asin(clamp((root.y - this.ground.height(root.x + Math.sin(yaw) * neck.length * .7, root.z + Math.cos(yaw) * neck.length * .7) - plan.head.length * .62) / neck.length, -.2, .97)) : 0
    this.neckRest[0].set(0, 0, 0)
    for (let i = 0; i < neck.n; i++) {
      const t = (i + .5) / neck.n, up = (neck.rise * (1 - .35 * run) + slope * .25) * lerp(.72, 1.2, Math.sin(t * Math.PI * .72)) * (t > .75 ? .8 : 1), a = low ? lerp(up, down * lerp(.55, 1.15, t), low) : up
      y += Math.sin(a) * seg; z += Math.cos(a) * seg; this.neckRest[i + 1].set(0, y, z)
    }
    const nod = plan.pairs > 1 && plan.stance !== 'arch' ? -(this.girdles[plan.pairs - 1].load - 1) * .035 * plan.height * this.moving : 0
    const lookYaw = head.lookNow ?? 0
    if (now) { head.dx = 0; head.dz = z; head.y = root.y + y; head.vx = head.vy = head.vz = 0; head.lookNow = 0 } else {
      const wx = 3.2 / T, wy = 2.6 / T
      const tx = Math.sin(lookYaw * .55) * z, tz = Math.cos(lookYaw * .55) * z
      head.vx += (wx * wx * (tx - head.dx) - 1.7 * wx * head.vx) * dt; head.dx += head.vx * dt
      head.vz += (wx * wx * (tz - head.dz) - 1.7 * wx * head.vz) * dt; head.dz += head.vz * dt
      // Level through the bounce of the body: the eyes need a steady picture.
      head.vy += (wy * wy * (root.y + y + nod - head.y) - 1.7 * wy * (head.vy - (root.y - (head.root ?? root.y)) / Math.max(dt, 1e-4) * .55)) * dt; head.y += head.vy * dt
    }
    head.root = root.y
    const c = Math.cos(yaw), s = Math.sin(yaw), goal = head.base.set(root.x + head.dx * c + head.dz * s, head.y, root.z - head.dx * s + head.dz * c)
    // Bend the rest shape until it reaches the head.
    const N = this.neck, n = neck.n
    for (let i = 0; i <= n; i++) { const p = this.neckRest[i]; N[i].set(root.x + p.z * s, root.y + p.y, root.z + p.z * c) }
    const max = neck.length * .995, d = this.tmpC ??= V()
    d.subVectors(goal, root); if (d.length() > max) goal.copy(root).addScaledVector(d.normalize(), max)
    for (let k = 0; k < 5; k++) {
      N[n].copy(goal); for (let i = n - 1; i >= 0; i--) { d.subVectors(N[i], N[i + 1]).setLength(seg); N[i].copy(N[i + 1]).add(d) }
      N[0].copy(root); for (let i = 1; i <= n; i++) { d.subVectors(N[i], N[i - 1]).setLength(seg); N[i].copy(N[i - 1]).add(d) }
    }
    head.base.copy(N[n])
    const wantYaw = yaw + lookYaw, wantPitch = lerp(-plan.head.tilt + (head.pitchNow ?? 0) + run * .12 + slope * .35, Math.min(-.75, down * .8), low)
    if (now) { head.yaw = wantYaw; head.pitch = wantPitch; head.vyaw = head.vpitch = 0 } else {
      const wh = 4.5 / T
      head.vyaw += (wh * wh * wrap(wantYaw - head.yaw) - 1.8 * wh * (head.vyaw - this.w)) * dt; head.yaw += head.vyaw * dt
      head.vpitch += (wh * wh * (wantPitch - head.pitch) - 1.8 * wh * head.vpitch) * dt; head.pitch += head.vpitch * dt
    }
    const cp = Math.cos(head.pitch), roll = end.side.y * .35
    head.dir.set(Math.sin(head.yaw) * cp, Math.sin(head.pitch), Math.cos(head.yaw) * cp)
    head.side.set(Math.cos(head.yaw), roll, -Math.sin(head.yaw)).addScaledVector(head.dir, -head.dir.y * roll).normalize()
    head.up.crossVectors(head.dir, head.side)
  }

  // Each piece of the tail wants its place in the rest curve and is late for it, the tip most of all.
  hangTail(dt, now = false) {
    const {plan, T} = this, tail = plan.tail, n = tail.n; if (!n) return
    const a = this.spine[0], b = this.spine[1], seg = tail.length / n, dir = this.tmpC ??= V(), side = this.tailSide.copy(a.side), rest = this.tmpE ??= V(), off = this.tmpD ??= V()
    dir.subVectors(a.p, b.p).normalize(); this.tail[0].p.copy(a.p); off.set(0, 0, 0)
    const run = clamp(this.froude ?? 0, 0, 3) / 3, lift = tail.lift + run * (tail.heavy ? .06 : .5), long = plan.stance === 'sprawl'
    const vy = now || !dt ? 0 : clamp((a.p.y - (this.tailY ?? a.p.y)) / dt, -4, 4), jolt = vy - (this.tailVy ?? vy); this.tailY = a.p.y; this.tailVy = vy
    for (let i = 0; i < n; i++) {
      const s = this.tail[i + 1], from = this.tail[i], t = i / n
      // `side` points left and the tail points back: a positive turn about it lifts the tail.
      const curl = tail.heavy ? (i === 0 ? lift : long ? (i < 4 ? -.05 : .055) : i < n * .4 ? -.03 : .05) : i < 4 ? lift * [.34, .3, .21, .15][i] : -.03
      dir.applyAxisAngle(side, curl)
      rest.copy(dir).addScaledVector(off, tail.heavy ? .82 : .9).normalize()
      if (now || !dt) { s.v.set(0, 0, 0); s.t.copy(rest) } else {
        const w = tail.heavy ? lerp(8.5, 3, Math.pow(t, .8)) / T * .8 : lerp(9, 5.5, t) / T, calm = tail.heavy ? 1.05 : 1.7
        s.v.addScaledVector(s.t, -w * w * dt).addScaledVector(rest, w * w * dt).multiplyScalar(Math.max(0, 1 - calm * w * dt)); s.v.y -= jolt * (tail.heavy ? .1 : .035) * t / plan.height
        s.t.addScaledVector(s.v, dt).normalize()
        // A tail is a curve and never a zigzag: each piece may only leave the bend it has at rest by so much, counted from the piece before.
        // The first one turns deep inside the rump, where lagging would show as a step, so it goes with the body.
        const own = (this.tmpF ??= V()).copy(i ? from.t : dir); if (i) own.applyAxisAngle(side, curl)
        const most = tail.heavy ? (i ? .16 : .1) : [.04, .08][i] ?? .13, turn = Math.acos(clamp(own.dot(s.t), -1, 1)); if (turn > most) s.t.lerp(own, 1 - most / turn).normalize()
      }
      s.p.copy(from.p).addScaledVector(s.t, seg)
      const floor = this.ground.height(s.p.x, s.p.z) + tail.thick * lerp(.6, .14, t)
      if (s.p.y < floor) { s.p.y = floor; s.t.subVectors(s.p, from.p).normalize(); s.p.copy(from.p).addScaledVector(s.t, seg); if (s.v.y < 0) s.v.y *= .5 }
      off.subVectors(s.t, dir)
    }
  }

  // Breath, blinks, glances, and flesh that arrives a moment later than the bones.
  live(dt) {
    const {T, head, plan} = this, r = this.random, k = T / .32
    this.effort += (clamp(this.froude / 2, 0, 1) - this.effort) * (1 - Math.exp(-dt / (this.froude > .8 ? 4 : 9)))
    this.breath += dt * lerp(.28, 1.3, this.effort) / k; this.lungs = Math.sin(this.breath * Math.PI * 2) * lerp(.6, 1, this.effort)
    head.until -= dt
    if (head.until < 0) { const still = 1 - this.moving * .75; head.until = r.range(1.2, 4) * Math.sqrt(k); head.look = r.range(-.75, .75) * still; head.lookPitch = r.range(-.25, .2) * still }
    const into = clamp(this.w * T * 1.1, -.5, .5), g = this.want.gaze
    let look = head.look * (1 - .8 * this.moving) + into, pitch = head.lookPitch, eye = look
    if (g) { // the eyes reach it first, the head follows as far as the neck goes
      const dx = g.x - head.base.x, dz = g.z - head.base.z, far = Math.hypot(dx, dz), at = wrap(Math.atan2(dx, dz) - this.spine[this.parts].yaw)
      eye = at; look = Math.abs(at) > 2.5 ? look : clamp(at, -1.25, 1.25); pitch = clamp(Math.atan2(g.y - head.base.y, Math.max(far, .3)) * .8 + plan.head.tilt * .6, -.7, .6)
    }
    head.low = (head.low ?? 0) + ((this.want.low ?? 0) - (head.low ?? 0)) * (1 - Math.exp(-dt / (1.1 * T)))
    head.lookNow = (head.lookNow ?? 0) + (look - (head.lookNow ?? 0)) * (1 - Math.exp(-dt / ((g ? .4 : .55) * T)))
    head.pitchNow = (head.pitchNow ?? 0) + (pitch - (head.pitchNow ?? 0)) * (1 - Math.exp(-dt / (.8 * T)))
    head.eye = clamp(eye - head.lookNow, -.35, .35)
    head.nextBlink -= dt; if (head.nextBlink < 0) { head.blink = 1; head.nextBlink = r.range(1.8, 6.5) }
    head.blink = Math.max(0, head.blink - dt / (.2 * Math.sqrt(k)))
    const chew = head.low > .6 ? .5 + .5 * Math.sin(this.time * 7.5 / Math.sqrt(k)) : 0
    head.jaw = Math.max(-.004 + this.effort * .13 * (.6 + .4 * Math.sin(this.breath * Math.PI * 2)) + .05 * chew * head.low, (this.want.call ?? 0) * .34)
    let vy = 0; for (const g of this.girdles) vy += g.vy / this.girdles.length
    const w = 15 / k, push = (vy - this.lastVy) / Math.max(dt, 1e-4); this.lastVy = vy
    this.vj.y += (-w * w * this.jiggle.y - .5 * w * this.vj.y - push) * dt; this.jiggle.y = clamp(this.jiggle.y + this.vj.y * dt, -.05 * plan.height, .05 * plan.height)
    const vx = this.girdles[0].vs; this.vj.x += (-w * w * this.jiggle.x - .5 * w * this.vj.x - (vx - (this.lastVx ?? 0)) / Math.max(dt, 1e-4)) * dt; this.lastVx = vx
    this.jiggle.x = clamp(this.jiggle.x + this.vj.x * dt, -.04 * plan.height, .04 * plan.height)
  }

  update(dt) {
    dt = Math.min(dt, .1)
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n
    for (let i = 0; i < n; i++) if (h > 0) this.step(h)
    this.pose(dt)
  }

  // ---- bones of the legs ----
  pose(dt = 0) { for (const l of this.legs) this.solve(l, dt) }
  // A joint has mass below it: it follows its goal on a stiff spring and never turns faster than a tendon can pull.
  follow(l, key, goal, dt) {
    const o = l[key] ??= {x: goal, v: 0}; if (!dt) { o.x = goal; o.v = 0; return goal }
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, w = 15 / this.T, most = 7.5 / this.T
    for (let i = 0; i < n; i++) { o.v = clamp(o.v + (w * w * (goal - o.x) - 1.8 * w * o.v) * h, -most, most); o.x += o.v * h }
    return o.x
  }
  solve(l, dt) {
    const {plan} = this, g = l.g, [a, b, c] = g.bone, stance = plan.stance
    const F = this.f1 ??= V(), S = this.f2 ??= V(), D = this.f3 ??= V(), M = this.f4 ??= V(), P = this.f5 ??= V(), K = this.f6 ??= V()
    F.set(Math.sin(g.yaw), 0, Math.cos(g.yaw)); S.set(Math.cos(g.yaw), 0, -Math.sin(g.yaw))
    this.hip(l)
    const hip = l.hip, ball = l.ball.copy(l.foot).addScaledVector(l.n, g.sole)
    D.subVectors(hip, ball)
    const forth = D.dot(F), over = D.dot(S), high = Math.max(D.y, .05 * plan.height), theta = Math.atan2(forth, high)
    // `air` is how much of the swing is felt in the lower leg: 0 on the ground at both ends, 1 in between.
    const u = l.stands ? 0 : clamp(l.u, 0, 1), air = l.stands ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(u, .82)), 1.35)
    let toe = 0
    if (stance === 'upright' || stance === 'column') {
      // The foot bone: heel low when the foot lands, rising as the body passes over, folded in the air.
      const soft = .5 * (theta + Math.sqrt(theta * theta + .012)), back = theta - soft
      const planted = -g.lean + (g.kind === 'fore' ? 1.0 : 1.25) * soft + (g.kind === 'fore' ? .9 : .4) * back
      const folded = theta + (stance === 'column' ? (g.kind === 'fore' ? .3 : .2) : g.kind === 'fore' ? 1.15 : .62)
      const alpha = this.follow(l, 'heel', lerp(planted, folded, air), dt)
      M.copy(UP).multiplyScalar(Math.cos(alpha)).addScaledVector(F, Math.sin(alpha)).addScaledVector(S, clamp(over / high, -.6, .6) * .85).normalize()
      toe = air * (stance === 'column' ? .18 : .95) - (l.stands ? 0 : .16 * smooth(.6, .85, u) * (1 - smooth(.9, 1, u)))
    } else if (stance === 'sprawl') {
      M.copy(UP).multiplyScalar(.8).addScaledVector(S, -l.side * .1).addScaledVector(F, this.follow(l, 'heel', -.62 + 1.1 * Math.max(0, theta) + air * .8, dt)).normalize()
      toe = air * .6
    } else {
      // Arched legs stand on their tips, the last bone steep, the knee above the back.
      M.set(D.x, 0, D.z).normalize().multiplyScalar(-.18 + air * .25); M.y = 1; M.normalize()
      M.addScaledVector(S, l.side * .12).normalize()
      toe = .5
    }
    const ankle = l.ankle.copy(ball).addScaledVector(M, c), long = a + b
    const need = ankle.distanceTo(hip), soft = long * (stance === 'column' ? .95 : .86), most = long * .985; let kink = 0
    if (need > soft) { // straighten the foot bone towards the hip, early and little by little
      const goal = soft + (most - soft) * (1 - Math.exp(-(need - soft) / (most - soft)))
      K.copy(D).normalize(); let k = 0
      for (let s = .5; s > .002; s /= 2) { P.w = 0; const q = this.f7 ??= V(); q.copy(M).lerp(K, k + s).normalize(); if (ankle.copy(ball).addScaledVector(q, c).distanceTo(hip) > goal) k += s }
      kink = Math.min(1, k + .002)
    } else K.copy(D).normalize()
    kink = this.follow(l, 'kink', kink, dt)
    if (kink > .001) ankle.copy(ball).addScaledVector((this.f7 ??= V()).copy(M).lerp(K, Math.min(1, kink)).normalize(), c)
    D.subVectors(ankle, hip); let d = D.length(); D.divideScalar(d)
    // Close to straight the knee would snap. It approaches instead, and the hip gives the rest.
    const from = long * .95, eff = d > from ? from + (long * .998 - from) * (1 - Math.exp(-(d - from) / (long * .998 - from))) : Math.max(d, Math.abs(a - b) * 1.02, long * .28)
    l.give = d - eff; hip.addScaledVector(D, d - eff); d = eff
    const along = (a * a - b * b + d * d) / (2 * d), rise = Math.sqrt(Math.max(0, a * a - along * along)), upright = stance === 'upright' || stance === 'column'
    // The side the knee bends to is the leg turned by a quarter, so it can never flip when the leg folds up.
    if (upright) P.crossVectors(D, S).multiplyScalar(g.knee).addScaledVector(S, l.side * (g.kind === 'fore' ? .18 : .14))
    else { P.crossVectors(F, D).multiplyScalar(l.side); P.addScaledVector(F, stance === 'arch' ? 0 : l.pair === plan.pairs - 1 ? -.35 : .35) }
    P.addScaledVector(D, -P.dot(D)).normalize()
    l.knee.copy(hip).addScaledVector(D, along).addScaledVector(P, rise)
    l.hinge.crossVectors(P, D).normalize(); if (upright && g.knee < 0) l.hinge.negate()
    // Toes lie on the ground and trail in the air.
    const y = l.yaw + l.out, t = l.tip.set(Math.sin(y), 0, Math.cos(y)); t.addScaledVector(l.n, -t.dot(l.n)).normalize()
    l.across.crossVectors(l.n, t).normalize()
    toe = this.follow(l, 'toes', toe, dt); if (toe) t.applyAxisAngle(l.across, toe)
    t.multiplyScalar(g.toe).add(ball)
    l.fold = toe
  }
}
