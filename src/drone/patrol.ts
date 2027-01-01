import { TAU, clamp, flatDistance, lerp, smoothstep } from './math.ts';
import { seeded } from '../animal/random.ts';
import { FLIGHT } from './tuning.ts';
import type { Flat, Ground, Home, Point, Valley, Way } from './types.ts';

const SAMPLES = 240;
const GLANCES = [-1, 0.8, -0.2, 1, -0.75, 0.3] as const;
const SWEPT_PER_GLANCE = 0.34;
const STEP_BACK = 0.5;

interface TrackPoint extends Point {
  travelled: number;
}

export interface Stop {
  travelled: number;
  yaw: number;
  sweepAngle: number;
  firstSide: 1 | -1;
  seconds: number;
  nearest: number;
  farthest: number;
}

export interface PatrolPose extends Point {
  yaw: number;
  scan: number;
  lookYaw: number;
  lookDistance: number;
  stop: Stop | null;
}

type Leg =
  | { kind: 'fly'; from: number; to: number; begins: number; seconds: number }
  | { kind: 'hover'; stop: Stop; begins: number; seconds: number };

interface Sweep {
  turn: number;
  distance: number;
  light: number;
}

export interface PatrolOptions {
  ground: Ground;
  way: Way;
  from?: number;
  share?: number;
  stops?: number;
  seed?: number;
  homes?: readonly Home[];
  shift?: number;
}

export function highestAround(ground: Ground, x: number, z: number, radius: number): number {
  let highest = ground.height(x, z);
  for (let i = 0; i < 6; i++) {
    const angle = (i * TAU) / 6;
    highest = Math.max(highest, ground.height(x + Math.sin(angle) * radius, z + Math.cos(angle) * radius));
  }
  return highest;
}

export function sweepAt(stop: Stop, seconds: number): Sweep {
  const look = Math.floor(seconds / FLIGHT.glanceSeconds);
  const share = seconds / FLIGHT.glanceSeconds - look;
  const glance = GLANCES[look % GLANCES.length]!;
  const along = (look % 2 ? 1 : -1) * SWEPT_PER_GLANCE * (1 - 2 * smoothstep(0.3, 1, share));
  const outward = (look * 0.38 + 0.25) % 1;
  return {
    turn: stop.firstSide * (glance * stop.sweepAngle + along),
    distance: lerp(stop.nearest, stop.farthest, outward + (1 - outward) * 0.5 * smoothstep(0.3, 1, share)),
    light: smoothstep(0.5, 1.7, seconds) * smoothstep(stop.seconds - 0.2, stop.seconds - 1.3, seconds),
  };
}

interface Dart {
  travelled: number;
  glance: number;
}

export function dartAt(seconds: number, whole: number): Dart {
  const darts = Math.max(1, Math.round(whole / FLIGHT.dartSeconds));
  const now = clamp(seconds / whole, 0, 1) * darts;
  const dart = Math.min(darts - 1, Math.floor(now));
  const share = now - dart;
  const moved = smoothstep(0, 1, clamp(share / FLIGHT.dartShare, 0, 1) ** 0.8);
  const resting = clamp((share - FLIGHT.dartShare) / (1 - FLIGHT.dartShare), 0, 1);
  const looksAside = dart < darts - 1 && resting > 0.02 && resting < 0.66;
  return {
    travelled: (dart + moved) / darts,
    glance: looksAside ? (dart % 2 ? 1 : -1) * (0.95 + 0.25 * (dart % 3)) : 0,
  };
}

const stepBackAt = (seconds: number, whole: number): number => {
  const darts = Math.max(1, Math.round(whole / FLIGHT.dartSeconds));
  const share = (clamp(seconds / whole, 0, 1) * darts) % 1;
  return seconds < whole * (1 - 1 / darts) ? STEP_BACK * Math.sin(Math.PI * smoothstep(0.86, 1, share)) : 0;
};

export function keepAwayFromHomes(point: Flat, homes: readonly Home[]): void {
  for (const home of homes) {
    const distance = flatDistance(point, home);
    if (distance >= FLIGHT.homeDistance) continue;
    const awayX = distance > 0 ? (point.x - home.x) / distance : 1;
    const awayZ = distance > 0 ? (point.z - home.z) / distance : 0;
    point.x = home.x + awayX * FLIGHT.homeDistance;
    point.z = home.z + awayZ * FLIGHT.homeDistance;
  }
}

export function keepAwayFromObstacles(point: Flat, ground: Ground): void {
  const probe = 0.6;
  for (let i = 0; i < 5; i++) {
    const room = ground.room(point.x, point.z);
    if (room > 3) return;
    const alongX = ground.room(point.x + probe, point.z) - ground.room(point.x - probe, point.z);
    const alongZ = ground.room(point.x, point.z + probe) - ground.room(point.x, point.z - probe);
    const length = Math.hypot(alongX, alongZ);
    const awayX = length > 1e-6 ? alongX / length : 1;
    const awayZ = length > 1e-6 ? alongZ / length : 0;
    point.x += awayX * (3.2 - room);
    point.z += awayZ * (3.2 - room);
  }
}

function moveToClearPlace(point: Flat, ground: Ground, homes: readonly Home[]): void {
  const isClear = (place: Flat): boolean =>
    ground.room(place.x, place.z) > 3 && homes.every((home) => flatDistance(place, home) > FLIGHT.homeDistance - 1e-6);
  if (isClear(point)) return;
  for (let away = 0.5; away <= 40; away += 0.5) {
    for (let i = 0; i < 24; i++) {
      const angle = (i * TAU) / 24;
      const place = { x: point.x + Math.sin(angle) * away, z: point.z + Math.cos(angle) * away };
      if (!isClear(place)) continue;
      Object.assign(point, place);
      return;
    }
  }
}

export class Patrol {
  declare readonly track: TrackPoint[];
  declare readonly stops: Stop[];
  declare readonly period: number;
  declare private readonly closed: boolean;
  declare private readonly length: number;
  private readonly legs: Leg[] = [];
  declare private readonly shift: number;

  constructor(options: PatrolOptions) {
    const { ground, way, from = 0, share = 1, stops = 5, seed = 1, homes = [], shift = 0 } = options;
    this.shift = shift;
    this.closed = share >= 1;
    this.track = this.layTrack(ground, way, from, share, homes);
    this.length = this.track[SAMPLES]!.travelled;
    this.stops = this.chooseStops(ground, Math.max(1, stops), seed);
    this.period = this.writeTimetable();
  }

  at<Out extends Point>(travelled: number, out: Out): Out {
    const place = this.closed
      ? ((travelled % this.length) + this.length) % this.length
      : clamp(travelled, 0, this.length);
    let low = 0;
    let high = SAMPLES;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.track[middle]!.travelled <= place) low = middle;
      else high = middle;
    }
    const a = this.track[low]!;
    const b = this.track[high]!;
    const share = (place - a.travelled) / Math.max(1e-6, b.travelled - a.travelled);
    out.x = lerp(a.x, b.x, share);
    out.y = lerp(a.y, b.y, share);
    out.z = lerp(a.z, b.z, share);
    return out;
  }

  poseAt(clock: number): PatrolPose {
    const now = (((clock + this.shift) % this.period) + this.period) % this.period;
    const leg = this.legs.findLast((candidate) => now >= candidate.begins) ?? this.legs[0]!;
    const seconds = now - leg.begins;
    return leg.kind === 'fly' ? this.flying(leg, seconds) : this.hovering(leg.stop, seconds);
  }

  startOf(stop: Stop): number {
    const leg = this.legs.find((candidate) => candidate.kind === 'hover' && candidate.stop === stop);
    return (leg?.begins ?? 0) - this.shift;
  }

  private flying(leg: Extract<Leg, { kind: 'fly' }>, seconds: number): PatrolPose {
    const direction = Math.sign(leg.to - leg.from) || 1;
    const dart = dartAt(seconds, leg.seconds);
    const travelled = lerp(leg.from, leg.to, dart.travelled) - direction * stepBackAt(seconds, leg.seconds);
    const place = this.at(travelled, { x: 0, y: 0, z: 0 });
    const ahead = this.at(travelled + direction * 2.5, { x: 0, y: 0, z: 0 });
    const behind = this.at(travelled - direction * 2.5, { x: 0, y: 0, z: 0 });
    const along = Math.atan2(ahead.x - behind.x, ahead.z - behind.z);
    return {
      ...place,
      yaw: along + dart.glance * 0.65,
      scan: 0,
      lookYaw: along + dart.glance,
      lookDistance: dart.glance ? 9 : 12,
      stop: null,
    };
  }

  private hovering(stop: Stop, seconds: number): PatrolPose {
    const sweep = sweepAt(stop, seconds);
    return {
      ...this.at(stop.travelled, { x: 0, y: 0, z: 0 }),
      yaw: stop.yaw + sweep.turn * 0.7,
      scan: sweep.light,
      lookYaw: stop.yaw + sweep.turn,
      lookDistance: sweep.distance,
      stop,
    };
  }

  private index(i: number): number {
    return this.closed ? ((i % SAMPLES) + SAMPLES) % SAMPLES : clamp(i, 0, SAMPLES);
  }

  private layTrack(ground: Ground, way: Way, from: number, share: number, homes: readonly Home[]): TrackPoint[] {
    const track = Array.from({ length: SAMPLES + 1 }, (_, i): TrackPoint => {
      const point = { x: 0, y: 0, z: 0, travelled: 0 };
      way(from + (share * i) / SAMPLES, point);
      keepAwayFromHomes(point, homes);
      keepAwayFromObstacles(point, ground);
      return point;
    });
    if (this.closed) Object.assign(track[SAMPLES]!, track[0]);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < SAMPLES; i++) {
        const point = track[i]!;
        point.x = lerp(point.x, (track[i - 1]!.x + track[i + 1]!.x) / 2, 0.5);
        point.z = lerp(point.z, (track[i - 1]!.z + track[i + 1]!.z) / 2, 0.5);
      }
    }
    for (const point of track) {
      keepAwayFromObstacles(point, ground);
      keepAwayFromHomes(point, homes);
      moveToClearPlace(point, ground, homes);
    }
    for (let i = 1; i <= SAMPLES; i++)
      track[i]!.travelled = track[i - 1]!.travelled + flatDistance(track[i]!, track[i - 1]!);
    this.liftOver(ground, track);
    return track;
  }

  private liftOver(ground: Ground, track: TrackPoint[]): void {
    const tops = track.map((point) => highestAround(ground, point.x, point.z, 2.2));
    const peaks = tops.map((_, i) => {
      let peak = -Infinity;
      for (let k = -3; k <= 3; k++) peak = Math.max(peak, tops[this.index(i + k)]!);
      return peak;
    });
    track.forEach((point, i) => {
      let sum = 0;
      let weights = 0;
      for (let k = -6; k <= 6; k++) {
        const weight = 7 - Math.abs(k);
        sum += weight * peaks[this.index(i + k)]!;
        weights += weight;
      }
      point.y = Math.max(sum / weights + FLIGHT.cruiseHeight, peaks[i]! + FLIGHT.leastHeight);
    });
  }

  private chooseStops(ground: Ground, count: number, seed: number): Stop[] {
    const random = seeded(seed);
    const place = { x: 0, y: 0, z: 0 };
    const next = { x: 0, y: 0, z: 0 };
    return Array.from({ length: count }, (_, i): Stop => {
      const share = this.closed
        ? (i + random.range(0.15, 0.85)) / count
        : count === 1
          ? 0.5
          : (i + 0.5 + random.range(-0.25, 0.25)) / count;
      const travelled = this.length * share;
      this.at(travelled, place);
      this.at(travelled + 2, next);
      const along = Math.atan2(next.x - place.x, next.z - place.z);
      let best = { open: -1, yaw: along };
      for (let k = 0; k < 10; k++) {
        const yaw = along + random.range(-2.2, 2.2);
        const open = openGroundAhead(ground, place, yaw);
        if (open > best.open) best = { open, yaw };
      }
      return {
        travelled,
        yaw: best.yaw,
        sweepAngle: random.range(0.62, 0.95),
        firstSide: random.chance(0.5) ? 1 : -1,
        seconds: random.range(13, 19),
        nearest: random.range(6.5, 8.5),
        farthest: random.range(13, 18),
      };
    });
  }

  private writeTimetable(): number {
    let clock = 0;
    const hover = (stop: Stop): void => {
      this.legs.push({ kind: 'hover', stop, begins: clock, seconds: stop.seconds });
      clock += stop.seconds;
    };
    const travel = (from: number, to: number, stop: Stop): void => {
      const seconds = Math.abs(to - from) / FLIGHT.pace + 3;
      this.legs.push({ kind: 'fly', from, to, begins: clock, seconds });
      clock += seconds;
      hover(stop);
    };
    const { stops } = this;
    if (this.closed) {
      stops.forEach((stop, i) => {
        const last = i + 1 === stops.length;
        const next = stops[last ? 0 : i + 1]!;
        travel(stop.travelled, next.travelled + (last ? this.length : 0), next);
      });
    } else if (stops.length === 1) {
      hover(stops[0]!);
    } else {
      for (let i = 1; i < stops.length; i++) travel(stops[i - 1]!.travelled, stops[i]!.travelled, stops[i]!);
      for (let i = stops.length - 2; i >= 0; i--) travel(stops[i + 1]!.travelled, stops[i]!.travelled, stops[i]!);
    }
    return clock;
  }
}

function openGroundAhead(ground: Ground, place: Point, yaw: number): number {
  let open = 0;
  for (const distance of [6, 11, 16, 21]) {
    for (const turn of [-0.6, 0, 0.6]) {
      const x = place.x + Math.sin(yaw + turn) * distance;
      const z = place.z + Math.cos(yaw + turn) * distance;
      const drop = place.y - ground.height(x, z);
      if (drop > 1.5 && drop < 9) open++;
    }
  }
  return open;
}

export function patrolsOf(valley: Valley, number: number, homes: readonly Home[], few = false): Patrol[] {
  const random = seeded(number * 6151 + 77);
  const start = random.next();
  const middle =
    (offset: number): Way =>
    (share, out) =>
      valley.path(offset + share, out);
  const seed = number * 31;
  const inner = [
    new Patrol({ ground: valley, way: middle(start), share: 0.46, stops: 4, seed: seed + 1, homes }),
    new Patrol({ ground: valley, way: middle(start + 0.5), share: 0.46, stops: 4, seed: seed + 2, homes, shift: 40 }),
  ];
  const outer = Array.from(
    { length: few ? 2 : 3 },
    (_, i) =>
      new Patrol({
        ground: valley,
        way: valley.roam,
        from: random.range(0, 0.1) + i / 3,
        share: 0.3,
        stops: 5,
        seed: seed + 3 + i,
        homes,
        shift: i * 61,
      }),
  );
  return [...inner, ...outer];
}
