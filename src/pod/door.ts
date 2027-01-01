import { DOOR } from './plan.ts';

const UP = 0.545,
  DOWN = 0.523,
  PULL = 1.9,
  SEAL = 0.02,
  CREEP = 0.085,
  STEP = 1 / 240;

export type DoorEvent = 'open' | 'close' | 'free' | 'seal' | 'up' | 'shut';

export interface Door {
  readonly open: number;
  readonly speed: number;
  readonly want: number;
  readonly angle: number;
  readonly busy: boolean;
  events: { name: DoorEvent }[];
  ask(on: boolean): void;
  slam(): void;
  update(dt: number): void;
}

export function createDoor(open = false): Door {
  let x = open ? 1 : 0,
    v = 0,
    want = x,
    rest = 0,
    sag = 0,
    sagging = 0,
    last = 0;
  const events: Door['events'] = [];
  function step() {
    const e = want - x,
      way = Math.sign(e),
      far = Math.abs(e);
    let top = Math.min(way > 0 ? UP : DOWN, Math.sqrt(2 * PULL * 0.5 * far) + 0.012);
    if (x < SEAL) top = Math.min(top, CREEP);
    else if (want === 0) top = Math.min(top, CREEP + Math.sqrt(2 * PULL * 0.62 * (x - SEAL)));
    const wish = far < 2e-4 ? 0 : way * top,
      was = v;
    v += Math.max(-PULL * STEP, Math.min(PULL * STEP, wish - v));
    const next = x + v * STEP;
    if (want === 0 && x > 0 && next <= 1e-4) {
      events.push({ name: 'shut' });
      x = 0;
      v = 0;
    } else if (want === 1 && x < 1 && next >= 1 - 1e-4) {
      events.push({ name: 'up' });
      x = 1;
      v = 0;
    } else x = Math.min(1, Math.max(0, next));
    if (want === 0 && last >= SEAL && x < SEAL) events.push({ name: 'seal' });
    if (want === 1 && last < SEAL && x >= SEAL) events.push({ name: 'free' });
    last = x;
    const pull = (v - was) / STEP,
      k = 420,
      c = 9;
    sagging += (-k * sag - c * sagging - pull * 2.2) * STEP;
    sag += sagging * STEP;
  }
  return {
    get open() {
      return x;
    },
    get speed() {
      return v;
    },
    get want() {
      return want;
    },
    events,
    get angle() {
      return Math.max(0, x * DOOR.angle + sag * Math.min(1, x * 12));
    },
    get busy() {
      return x !== want || Math.abs(sag) + Math.abs(sagging) > 1e-4;
    },
    ask(on) {
      const w = on ? 1 : 0;
      if (w === want) return;
      want = w;
      events.push({ name: w ? 'open' : 'close' });
    },
    slam() {
      if (x > 0 || want) events.push({ name: 'shut' });
      x = v = want = sag = sagging = last = 0;
    },
    update(dt) {
      rest += Math.min(0.25, dt);
      while (rest >= STEP) {
        rest -= STEP;
        step();
      }
    },
  };
}
