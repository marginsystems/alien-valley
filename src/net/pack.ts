import { clamp } from '../animal/random.ts';
import type { AnimalState, BodyState, Keep, Packet, RideState, Sky } from './types.ts';
const TAU = Math.PI * 2,
  wrap = (a: number) => a - TAU * Math.round(a / TAU),
  n = Math.round;
export const AWAKE = 1,
  OUT = 2,
  AIR = 4,
  SCAN = 8,
  HEAT = 16,
  SHUT = 32,
  DOWN = 64,
  DRIVES = 128,
  KEEPS = 256,
  SEAT = 512;
export const HEAD = 9,
  SKY = 9,
  EACH = 3,
  WIDE = 16384;

export function packBody(b: BodyState): number[] {
  const flags =
    (b.awake ? AWAKE : 0) |
    (b.out ? OUT : 0) |
    (b.air ? AIR : 0) |
    (b.scan ? SCAN : 0) |
    (b.heat ? HEAT : 0) |
    (b.shut ? SHUT : 0) |
    (b.down ? DOWN : 0) |
    (b.seat ? SEAT * (1 + b.seat.ride * 4 + b.seat.place) : 0);
  return [
    flags,
    n(b.x * 100),
    n(b.y * 100),
    n(b.z * 100),
    n(wrap(b.yaw) * 1000),
    n(b.pitch * 1000),
    n(b.vx * 100),
    n(b.vz * 100),
    n(clamp(b.crouch, 0, 1) * 100),
  ];
}
export function openBody(s: number[]): BodyState {
  const f = s[0],
    seat = Math.floor(f / SEAT);
  return {
    awake: !!(f & AWAKE),
    out: !!(f & OUT),
    air: !!(f & AIR),
    scan: !!(f & SCAN),
    heat: !!(f & HEAT),
    shut: !!(f & SHUT),
    down: !!(f & DOWN),
    drives: !!(f & DRIVES),
    keeps: !!(f & KEEPS),
    seat: seat ? { ride: (seat - 1) >> 2, place: (seat - 1) & 3 } : null,
    x: s[1] / 100,
    y: s[2] / 100,
    z: s[3] / 100,
    yaw: s[4] / 1000,
    pitch: s[5] / 1000,
    vx: s[6] / 100,
    vz: s[7] / 100,
    crouch: s[8] / 100,
  };
}

export function fitsAnimal({ x, z }: { x: number; z: number }): boolean {
  return Math.max(Math.abs(n(x * 25)), Math.abs(n(z * 25))) < WIDE / 2;
}
export function packAnimal(a: AnimalState): number[] {
  const x = clamp(n(a.x * 25) + WIDE / 2, 0, WIDE - 1),
    z = clamp(n(a.z * 25) + WIDE / 2, 0, WIDE - 1),
    yaw = n((wrap(a.yaw) / TAU + 0.5) * 511) & 511;
  return [
    a.id * 64 + a.kind * 4 + (a.young ? 1 : 0) + (a.passer ? 2 : 0),
    x * WIDE + z,
    yaw * 2048 + clamp(n(a.speed * 10), 0, 255) * 8 + a.what,
  ];
}
export function openAnimal(s: number[], i: number): AnimalState {
  const [p, q, r] = [s[i], s[i + 1], s[i + 2]];
  return {
    id: Math.floor(p / 64),
    kind: (p >> 2) & 15,
    young: !!(p & 1),
    passer: !!(p & 2),
    x: (Math.floor(q / WIDE) - WIDE / 2) / 25,
    z: ((q % WIDE) - WIDE / 2) / 25,
    yaw: ((r >> 11) / 511 - 0.5) * TAU,
    speed: ((r >> 3) & 255) / 10,
    what: r & 7,
  };
}

export const packSky = (s: Sky): number[] => [
  s.wave * 4 + (s.trouble ? 1 : 0) + (s.called ? 2 : 0),
  s.storms,
  n(s.from * 1000),
  n(s.since * 100),
  n(s.next * 10),
  s.day,
  s.open ? 1 : 0,
  s.count,
  s.beat & 255,
];
export const openSky = (s: number[], i: number): Sky => ({
  wave: s[i] >> 2,
  trouble: !!(s[i] & 1),
  called: !!(s[i] & 2),
  storms: s[i + 1],
  from: s[i + 2] / 1000,
  since: s[i + 3] / 100,
  next: s[i + 4] / 10,
  day: s[i + 5],
  open: !!s[i + 6],
  count: s[i + 7],
  beat: s[i + 8],
});

export function pack(body: BodyState, drive: RideState | null = null, keep: Keep | null = null): number[] {
  const s = packBody(body);
  if (drive) {
    s[0] += DRIVES;
    s.push(drive.ride, drive.pack.length, ...drive.pack);
  }
  if (keep) {
    s[0] += KEEPS;
    s.push(...packSky(keep.sky), keep.parked.length);
    for (const r of keep.parked) s.push(r.ride, r.pack.length, ...r.pack);
    for (const a of keep.animals) s.push(...packAnimal(a));
  }
  return s;
}
const within = (v: number, from: number, to: number) => v >= from && v <= to;
const sane = {
  body: (b: BodyState) =>
    within(b.x, -400, 400) &&
    within(b.y, -400, 400) &&
    within(b.z, -400, 400) &&
    within(b.vx, -60, 60) &&
    within(b.vz, -60, 60) &&
    within(b.yaw, -7, 7) &&
    within(b.pitch, -7, 7) &&
    within(b.crouch, 0, 1),
  sky: (k: Sky, s: number[], i: number) =>
    within(s[i], 0, 11) &&
    within(k.storms, 0, 1e6) &&
    within(k.from, -7, 7) &&
    within(k.since, 0, 9999) &&
    within(k.next, 0, 9999) &&
    within(k.day, 0, 2) &&
    within(s[i + 6], 0, 1) &&
    within(k.count, 0, 1e6) &&
    within(k.beat, 0, 255),
  animal: (s: number[], i: number) =>
    within(s[i], 0, 4096 * 64 - 1) &&
    within(s[i + 1], 0, WIDE * WIDE - 1) &&
    within(s[i + 2], 0, 512 * 2048 - 1) &&
    (s[i + 2] & 7) < 5,
};
type Whole = (v: unknown) => v is number;
export function open(s: unknown): Packet | null {
  if (
    !Array.isArray(s) ||
    s.length < HEAD ||
    !s.every(Number.isSafeInteger as Whole) ||
    !within(s[0], 0, SEAT * 17 - 1)
  )
    return null;
  const body = openBody(s);
  let i = HEAD,
    drive: RideState | null = null,
    keep: Keep | null = null;
  const ride = (): RideState | null => {
    const which = s[i],
      many = s[i + 1];
    if (!(which >= 0 && which < 4 && many >= 0 && many <= 12) || i + 2 + many > s.length) return null;
    const r = { ride: which, pack: s.slice(i + 2, i + 2 + many) };
    i += 2 + many;
    return r;
  };
  if (body.drives && !(drive = ride())) return null;
  if (body.keeps) {
    if (i + SKY + 1 > s.length) return null;
    const sky = openSky(s, i),
      parked: RideState[] = [];
    i += SKY;
    if (!sane.sky(sky, s, i - SKY)) return null;
    let many = s[i++];
    if (!(many >= 0 && many < 5)) return null;
    while (many--) {
      const r = ride();
      if (!r) return null;
      parked.push(r);
    }
    if ((s.length - i) % EACH) return null;
    const animals: AnimalState[] = [];
    for (; i < s.length; i += EACH) {
      if (!sane.animal(s, i)) return null;
      animals.push(openAnimal(s, i));
    }
    keep = { sky, parked, animals };
  }
  return sane.body(body) ? { body, drive, keep } : null;
}
