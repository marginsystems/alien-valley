import type { Listener, OpeningSound } from '../../../src/opening/sound/index.ts';
import { CRAWLER, POD, SHIP } from '../../../src/opening/plan.ts';
import type { Vec3 } from '../../../src/opening/plan.ts';
import { beat, BLACK_OUT, CUES, DOWN, LINES, RAMP, TOUCH, WAKE } from '../../../src/opening/story.ts';
import type { StoryCue } from '../../../src/opening/story.ts';

export type Sequence = Pick<OpeningSound, 'cue' | 'set' | 'say' | 'still' | 'quiet'>;
type Point = [time: number, value: number];
type Event = [time: number, act: (sound: Sequence) => unknown];

export const TIMELINE_SECS = 113;

const POD_LAMP: Vec3 = [POD.x, 3, POD.z];
const FLARE: Vec3 = [POD.x + 60, 60, POD.z + 160];
const CRAWLER_HORN: Vec3 = [CRAWLER.x, 2, CRAWLER.z];
const CALLS = [59, 61.7, 64.4, 67.1, 69.8];

function curve(time: number, ...points: Point[]): number {
  let value = points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [from, start] = points[i - 1];
    const [to, end] = points[i];
    if (time >= from) value = start + (end - start) * Math.min(1, (time - from) / (to - from));
  }
  return value;
}

function jolt(time: number): number {
  return 0.5 + 0.5 * Math.sin(time * 7.3) * Math.sin(time * 2.9 + 1);
}

function playStoryCue(sound: Sequence, cue: StoryCue): void {
  sound.cue(cue === 'pod away' || cue === 'crawler away' ? 'release' : cue);
}

const EVENTS: Event[] = [
  ...CUES.map(([time, cue]): Event => [time, (s) => playStoryCue(s, cue)]),
  ...LINES.map(([time, line]): Event => [time, (s) => s.say(line)]),
  [4.7, (s) => s.cue('pen', { pan: 0.4 })],
  [TOUCH, (s) => s.cue('touch')],
  [46, (s) => s.cue('step')],
  [51, (s) => s.cue('flare', { at: FLARE })],
  [53, (s) => s.say('pod')],
  ...CALLS.map((time): Event => [time, (s) => s.cue('beacon', { at: POD_LAMP })]),
  [60.1, (s) => s.say('left', { fresh: 1 })],
  [62.8, (s) => s.say('right', { fresh: 1 })],
  [65.4, (s) => s.say('behind', { fresh: 1 })],
  [68, (s) => s.say('near')],
  [70.4, (s) => s.say('slow')],
  [74, (s) => s.say('home')],
  [78.6, (s) => s.cue('unlock')],
  [79.6, (s) => s.say('scan')],
  [84.4, (s) => s.cue('chirp', { at: CRAWLER_HORN })],
  [85.6, (s) => s.say('crawler')],
  [91.4, (s) => s.say('beside')],
  [96, (s) => s.say('wreck')],
  [98.4, (s) => s.say('drive')],
  [103.2, (s) => s.say('end')],
  [105.4, (s) => s.cue('done')],
  [111, (s) => s.quiet(1.5)],
];

function followStory(time: number, sound: Sequence): void {
  const now = beat(time);
  for (const name of ['hum', 'engine', 'wind', 'alarm', 'music'] as const) sound.set(name, now[name]);
  sound.set('shake', Math.min(1, now.shake));
  sound.set('fire', time > BLACK_OUT ? curve(time, [BLACK_OUT, 0.6], [71, 0.6], [77, 0]) : 0);
  sound.set('drip', curve(time, [WAKE, 0], [WAKE + 2, 0.8], [45, 0.8], [51, 0.2], [55, 0]));
  sound.set(
    'inside',
    curve(time, [RAMP, 1], [DOWN, 0.5], [45.5, 0.5], [47, 0], [72, 0], [73.6, 1], [82, 1], [83.6, 0]),
  );
}

function playEvents(events: Event[], time: number, before: number, sound: Sequence): void {
  for (const [at, act] of events) if (at > before && at <= time) act(sound);
}

const PREVIEW_CRASH_ENDS = 16.1;

const PREVIEW_EVENTS: Event[] = [
  [0.2, (s) => s.cue('chime')],
  [1.9, (s) => s.say('wake')],
  [6.2, (s) => s.cue('bang', { pan: -0.3 })],
  [6.7, (s) => s.cue('spark', { pan: -0.6 })],
  [7.2, (s) => s.cue('panel', { pan: 0.5 })],
  [8.3, (s) => s.say('bang')],
  [10.9, (s) => s.say('count')],
  [13, (s) => s.cue('touch')],
  [13.6, (s) => s.cue('impact')],
  [PREVIEW_CRASH_ENDS, (s) => s.still(0.02)],
  [PREVIEW_CRASH_ENDS, (s) => s.cue('ring')],
  [17.6, (s) => s.say('alive')],
  [20.9, (s) => s.cue('buckle')],
  [22.8, (s) => s.cue('hiss')],
  [23.8, (s) => s.cue('ramp')],
  [23.8, (s) => s.set('music', 1)],
  [28, (s) => s.cue('step')],
  [31.4, (s) => s.say('soft')],
  [35.2, (s) => s.cue('beacon', { at: POD_LAMP })],
  [36.6, (s) => s.say('left')],
  [38.4, (s) => s.quiet(1.6)],
];

export const PREVIEW_SECS = 40;

export function playPreview(time: number, before: number, sound: Sequence): void {
  playEvents(PREVIEW_EVENTS, time, before, sound);
  if (time < PREVIEW_CRASH_ENDS) {
    sound.set('hum', curve(time, [0, 0.5], [1, 0.8]));
    sound.set('engine', curve(time, [0, 0.2], [6.1, 0.6], [6.3, 0.4], [13.4, 0.9]));
    sound.set('wind', curve(time, [1, 0.1], [6, 0.7], [13.4, 1]));
    sound.set('shake', curve(time, [3, 0], [6.1, 0.4], [6.2, 1], [8, 0.5], [13.5, 1]) * (0.45 + 0.55 * jolt(time)));
    sound.set('alarm', time > 7.6 ? 0.8 : 0);
  } else if (time < 38.4) {
    sound.set('drip', curve(time, [17, 0], [18, 0.8], [30, 0.3]));
    sound.set('fire', curve(time, [17, 0], [19, 0.6]));
    sound.set('inside', curve(time, [25, 1], [27.5, 0.5], [30, 0]));
  }
}

export function previewListener(time: number): Listener {
  return listenerAt(time < 28 ? 40 : 45.5 + (time - 28));
}

export function playTimeline(time: number, before: number, sound: Sequence): void {
  playEvents(EVENTS, time, before, sound);
  if (time < 110.9) followStory(time, sound);
}

export function listenerAt(time: number): Listener {
  const out = curve(time, [45.5, 0], [49, 1]);
  const way = curve(time, [57, 0], [73, 1]);
  const fromX = SHIP.x + 0.1 - 7 * out;
  const fromZ = SHIP.z + 5 * out;
  const x = fromX + (POD.x + 2 - fromX) * way;
  const z = fromZ + (POD.z - 3 - fromZ) * way;
  const toPod = Math.atan2(POD.x - x, POD.z - z);
  const look = curve(
    time,
    [84, 0],
    [86, -0.9],
    [88.6, -0.9],
    [89.4, 0.9],
    [91.2, 0.9],
    [92, 3.1],
    [93.8, 3.1],
    [94.6, 0],
  );
  return { x, y: 1.7, z, heading: time < 45.5 ? SHIP.heading : toPod + look };
}
