// What travels between the computers in one valley. Whole numbers only: centimetres, thousandths of a radian.
//
// Everybody sends about ten times a second:   [flags, x, y, z, yaw, pitch, vx, vz, low]
// Who sits at the wheel of a crawler adds:    [which, n, ...n numbers of ride.pack()]
// Who moves the animals adds:                 [storm (9), parked machines, animals]
// The flags say which of these follow.
import {clamp} from '../animal/random.js'
const TAU = Math.PI * 2, wrap = a => a - TAU * Math.round(a / TAU), n = Math.round
export const AWAKE = 1, OUT = 2, AIR = 4, SCAN = 8, HEAT = 16, SHUT = 32, DOWN = 64, DRIVES = 128, KEEPS = 256, SEAT = 512 // SEAT: from here on 5 bits: 0 on foot, else 1 + ride * 4 + seat
export const HEAD = 9, SKY = 9, EACH = 3, WIDE = 16384

export function packBody(b) {
  const flags = (b.awake ? AWAKE : 0) | (b.out ? OUT : 0) | (b.air ? AIR : 0) | (b.scan ? SCAN : 0) | (b.heat ? HEAT : 0) | (b.shut ? SHUT : 0) | (b.down ? DOWN : 0) | (b.seat ? SEAT * (1 + b.seat.ride * 4 + b.seat.place) : 0)
  return [flags, n(b.x * 100), n(b.y * 100), n(b.z * 100), n(wrap(b.yaw) * 1000), n(b.pitch * 1000), n(b.vx * 100), n(b.vz * 100), n(clamp(b.crouch, 0, 1) * 100)]
}
export function openBody(s) {
  const f = s[0], seat = Math.floor(f / SEAT)
  return {awake: !!(f & AWAKE), out: !!(f & OUT), air: !!(f & AIR), scan: !!(f & SCAN), heat: !!(f & HEAT), shut: !!(f & SHUT), down: !!(f & DOWN), drives: !!(f & DRIVES), keeps: !!(f & KEEPS), seat: seat ? {ride: seat - 1 >> 2, place: seat - 1 & 3} : null, x: s[1] / 100, y: s[2] / 100, z: s[3] / 100, yaw: s[4] / 1000, pitch: s[5] / 1000, vx: s[6] / 100, vz: s[7] / 100, crouch: s[8] / 100}
}

// Three numbers an animal: who it is, where it stands (to four centimetres, 327 m each way), and how it moves.
// id 0..4095, kind 0..15, speed to a tenth of a metre a second, what: 0 nothing, 1 feeds, 2 looks at who is near, 3 angry, 4 keeps its head down
// Beyond the edge of the packet the coordinate would stay pinned while
// the animal walked on. There, let an onlooker finish its exit locally.
export function fitsAnimal({x, z}) {
  return Math.max(Math.abs(n(x * 25)), Math.abs(n(z * 25))) < WIDE / 2
}
export function packAnimal(a) {
  const x = clamp(n(a.x * 25) + WIDE / 2, 0, WIDE - 1), z = clamp(n(a.z * 25) + WIDE / 2, 0, WIDE - 1), yaw = n((wrap(a.yaw) / TAU + .5) * 511) & 511
  return [a.id * 64 + a.kind * 4 + (a.young ? 1 : 0) + (a.passer ? 2 : 0), x * WIDE + z, yaw * 2048 + clamp(n(a.speed * 10), 0, 255) * 8 + a.what]
}
export function openAnimal(s, i) {
  const [p, q, r] = [s[i], s[i + 1], s[i + 2]]
  return {id: Math.floor(p / 64), kind: p >> 2 & 15, young: !!(p & 1), passer: !!(p & 2), x: (Math.floor(q / WIDE) - WIDE / 2) / 25, z: (q % WIDE - WIDE / 2) / 25, yaw: ((r >> 11) / 511 - .5) * TAU, speed: (r >> 3 & 255) / 10, what: r & 7}
}

// The storm: where it is in its course, so that somebody who comes in the middle of it sees the same. `beat` counts on with every
// packet: the relay passes on only what has changed, and silence has to mean that somebody is gone.
export const packSky = s => [s.wave * 4 + (s.trouble ? 1 : 0) + (s.called ? 2 : 0), s.storms, n(s.from * 1000), n(s.since * 100), n(s.next * 10), s.day, s.open ? 1 : 0, s.count, s.beat & 255]
export const openSky = (s, i) => ({wave: s[i] >> 2, trouble: !!(s[i] & 1), called: !!(s[i] & 2), storms: s[i + 1], from: s[i + 2] / 1000, since: s[i + 3] / 100, next: s[i + 4] / 10, day: s[i + 5], open: !!s[i + 6], count: s[i + 7], beat: s[i + 8]})

// A whole state. `drive`: {ride, pack}, `keep`: {sky, parked: [{ride, pack}], animals}
export function pack(body, drive = null, keep = null) {
  const s = packBody(body)
  if (drive) { s[0] += DRIVES; s.push(drive.ride, drive.pack.length, ...drive.pack) }
  if (keep) { s[0] += KEEPS; s.push(...packSky(keep.sky), keep.parked.length); for (const r of keep.parked) s.push(r.ride, r.pack.length, ...r.pack); for (const a of keep.animals) s.push(...packAnimal(a)) }
  return s
}
// Anything may come over a wire: what does not add up is null. Every number has its bounds here, and only here.
const within = (v, from, to) => v >= from && v <= to
const sane = {
  body: b => within(b.x, -400, 400) && within(b.y, -400, 400) && within(b.z, -400, 400) && within(b.vx, -60, 60) && within(b.vz, -60, 60) && within(b.yaw, -7, 7) && within(b.pitch, -7, 7) && within(b.crouch, 0, 1),
  sky: (k, s, i) => within(s[i], 0, 11) && within(k.storms, 0, 1e6) && within(k.from, -7, 7) && within(k.since, 0, 9999) && within(k.next, 0, 9999) && within(k.day, 0, 2) && within(s[i + 6], 0, 1) && within(k.count, 0, 1e6) && within(k.beat, 0, 255), // more than any storm of ours takes
  animal: (s, i) => within(s[i], 0, 4096 * 64 - 1) && within(s[i + 1], 0, WIDE * WIDE - 1) && within(s[i + 2], 0, 512 * 2048 - 1) && (s[i + 2] & 7) < 5,
}
export function open(s) {
  if (!Array.isArray(s) || s.length < HEAD || !s.every(Number.isSafeInteger) || !within(s[0], 0, SEAT * 17 - 1)) return null // four machines with four seats
  const body = openBody(s); let i = HEAD, drive = null, keep = null
  const ride = () => { const which = s[i], many = s[i + 1]; if (!(which >= 0 && which < 4 && many >= 0 && many <= 12) || i + 2 + many > s.length) return null; const r = {ride: which, pack: s.slice(i + 2, i + 2 + many)}; i += 2 + many; return r }
  if (body.drives && !(drive = ride())) return null
  if (body.keeps) {
    if (i + SKY + 1 > s.length) return null
    const sky = openSky(s, i), parked = []; i += SKY; if (!sane.sky(sky, s, i - SKY)) return null
    let many = s[i++]; if (!(many >= 0 && many < 5)) return null
    while (many--) { const r = ride(); if (!r) return null; parked.push(r) }
    if ((s.length - i) % EACH) return null; const animals = []; for (; i < s.length; i += EACH) { if (!sane.animal(s, i)) return null; animals.push(openAnimal(s, i)) } keep = {sky, parked, animals}
  }
  return sane.body(body) ? {body, drive, keep} : null
}
