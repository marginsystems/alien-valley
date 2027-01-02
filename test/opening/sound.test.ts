import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { SHIP } from '../../src/opening/plan.ts';
import {
  FILE_CUES,
  FILE_LOOPS,
  forget,
  prepare,
  releaseFlight,
  seam,
  trimPrepared,
  type Library,
  type SoundName,
} from '../../src/opening/sound/files.ts';
import { createSound } from '../../src/opening/sound/index.ts';
import { LINES, LINE_IDS } from '../../src/opening/sound/lines.ts';
import { placed } from '../../src/opening/sound/place.ts';
import type { Listener } from '../../src/opening/sound/place.ts';
import { createQueue } from '../../src/opening/sound/queue.ts';
import {
  aboard,
  CUES,
  CUE_NAMES,
  DOOR_AT,
  EVERYWHERE,
  LOOPS,
  LOOP_NAMES,
  walls,
} from '../../src/opening/sound/table.ts';
import { ALARM_ROUND, cabinEcho, TONES, TONE_NAMES } from '../../src/opening/sound/tones.ts';

const FOLDER = 'public/opening/sound/';
const KBITS_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const KBITS_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

const at = (heading = 0, x = 0, z = 0): Listener => ({ x, y: 1.7, z, heading });

function near(actual: number, expected: number, slack = 1e-6): void {
  assert.ok(Math.abs(actual - expected) <= slack, `${actual} is not ${expected}`);
}

function mp3Secs(file: string): number {
  const bytes = readFileSync(file);
  const half = ((bytes[1] >> 3) & 3) !== 3;
  const rate = [44100, 48000, 32000][(bytes[2] >> 2) & 3] / (half ? 2 : 1);
  let frames = 0;
  for (let i = 0; i + 4 < bytes.length && bytes[i] === 255; frames++) {
    const kbit = (half ? KBITS_2 : KBITS_1)[bytes[i + 2] >> 4];
    i += Math.floor(((half ? 72 : 144) * kbit * 1000) / rate) + ((bytes[i + 2] >> 1) & 1);
  }
  return (frames * (half ? 576 : 1152)) / rate;
}

function clock() {
  const state = { time: 0, said: [] as [string, number][], cuts: 0 };
  const queue = createQueue<string>({
    now: () => state.time,
    start: (id) => {
      state.said.push([id, state.time]);
      return 2;
    },
    stop: () => {
      state.cuts++;
    },
    gap: 0.3,
  });
  function run(secs: number): void {
    for (const end = state.time + secs; state.time < end - 1e-9;) {
      state.time += 0.05;
      queue.step();
    }
  }
  return { state, queue, run };
}

test('every line has words, a length that fits them and a file', () => {
  assert.equal(LINE_IDS.length, 24);
  for (const id of LINE_IDS) {
    const { text, secs } = LINES[id];
    assert.match(text, /^[A-Z].*[.?!]$/, id);
    const pace = text.length / secs;
    assert.ok(pace > 8 && pace < 24, `${id}: ${pace.toFixed(1)} letters a second`);
    const long = mp3Secs(`${FOLDER}voice/${id}.mp3`);
    assert.ok(
      long >= secs - 0.03 && long < secs + 0.16,
      `${id}: ${long.toFixed(2)} s in the file, ${secs} in the table`,
    );
  }
});

test('every noise has its file, no file is left over, and all of it stays small', () => {
  for (const name of CUE_NAMES) assert.equal(name in TONES, CUES[name].tone ?? false, name);
  for (const name of [...FILE_CUES, ...FILE_LOOPS])
    assert.ok(existsSync(`${FOLDER}${name}.mp3`), `${name} has no file`);
  const all = readdirSync(FOLDER, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.mp3'));
  assert.equal(all.length, LINE_IDS.length + FILE_LOOPS.length + FILE_CUES.length);
  assert.ok(all.reduce((sum, file) => sum + statSync(FOLDER + file).size, 0) < 3e6);
});

test('tones are the same every time, neither faint nor too loud, and end in silence', () => {
  for (const name of TONE_NAMES) {
    const samples = TONES[name](24000);
    assert.deepEqual(samples, TONES[name](24000), name);
    const top = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
    assert.ok(top > 0.08 && top < 1, `${name} peaks at ${top}`);
    assert.ok(Math.abs(samples[samples.length - 1]) < 0.004, `${name} is cut off`);
  }
  near(TONES.alarm(48000).length / 48000, ALARM_ROUND, 1e-4);
  assert.ok(cabinEcho(24000).every(Number.isFinite));
});

test('left is left: +X for one who looks to +Z', () => {
  assert.ok(placed([5, 1.7, 0], at(), EVERYWHERE).pan < -0.7);
  assert.ok(placed([-5, 1.7, 0], at(), EVERYWHERE).pan > 0.7);
  near(placed([0, 1.7, 9], at(), EVERYWHERE).pan, 0);
  assert.ok(placed([5, 1.7, 0], at(Math.PI), EVERYWHERE).pan > 0.7);
  assert.ok(placed([0, 1.7, -5], at(Math.PI / 2), EVERYWHERE).pan < -0.7);
  for (let heading = -7; heading < 7; heading += 0.1) {
    const ahead = placed([9 * Math.sin(heading), 1.7, 9 * Math.cos(heading)], at(heading), EVERYWHERE);
    const left = placed([9 * Math.sin(heading + 0.6), 1.7, 9 * Math.cos(heading + 0.6)], at(heading), EVERYWHERE);
    near(ahead.pan, 0, 1e-9);
    assert.ok(left.pan < -0.4);
  }
});

test('behind is darker, far is softer, duller and later, and nothing jumps on the way', () => {
  const front = placed([0, 1.7, 8], at(), EVERYWHERE);
  const back = placed([0, 1.7, -8], at(), EVERYWHERE);
  assert.ok(back.hz < front.hz * 0.5);
  assert.ok(back.gain < front.gain && back.gain > front.gain * 0.75);
  let last = placed([0, 1.7, 0.01], at(), EVERYWHERE);
  for (let z = 0.05; z < 300; z += 0.05) {
    const next = placed([0, 1.7, z], at(), EVERYWHERE);
    assert.ok(next.gain <= last.gain + 1e-9 && next.hz <= last.hz + 1e-6 && next.late >= last.late);
    last = next;
  }
  last = placed([-3, 1.7, 0], at(), EVERYWHERE);
  for (let x = -3; x < 3; x += 0.02) {
    const next = placed([x, 1.7, 0], at(), EVERYWHERE);
    assert.ok(Math.abs(next.pan - last.pan) < 0.05, `the side jumps at ${x}`);
    last = next;
  }
});

test('the call of the pod is heard from the wreck', () => {
  const { reach = EVERYWHERE } = CUES.beacon;
  const call = placed([3, 2, 32], at(1.2, 60, -7), reach);
  assert.ok(call.gain > 0.25, `only ${call.gain}`);
});

test('levels rise with their value', () => {
  for (const name of LOOP_NAMES) {
    let last = LOOPS[name](0);
    assert.equal(last.gain, 0, name);
    for (let value = 0.02; value <= 1; value += 0.02) {
      const next = LOOPS[name](value);
      assert.ok(next.gain > last.gain && next.hz >= last.hz && next.rate >= last.rate, name);
      last = next;
    }
  }
  const inside = walls(1);
  const outside = walls(0);
  assert.ok(inside.roomGain > outside.roomGain && inside.worldGain < outside.worldGain && inside.worldHz < 2000);
});

test('a loop goes on where it ends', () => {
  const samples = Float32Array.from({ length: 4000 }, (_, i) => Math.sin(i * 0.05));
  const joined = seam(samples, 400);
  const loop = 3600;
  assert.equal(joined.length, samples.length);
  for (let i = 0; i < 3; i++) near(joined[i], joined[loop + i], 0.06);
  assert.ok(Math.abs(joined[loop - 1] - joined[0]) < 0.06);
});

test('one line after the other, never two at once', async () => {
  const { state, queue, run } = clock();
  const first = queue.say('a');
  const second = queue.say('b');
  assert.equal(queue.say('a'), first);
  assert.deepEqual(state.said, [['a', 0]]);
  assert.equal(queue.voice.id, 'a');
  near(queue.voice.until, 2);
  near(queue.voice.left, 2);
  run(5);
  assert.equal(await first, true);
  assert.equal(await second, true);
  assert.equal(state.said.length, 2);
  assert.ok(state.said[1][1] >= 2.3 - 1e-6 && state.said[1][1] < 2.4);
  assert.equal(queue.voice.busy, false);
});

test('a hint that comes too late is dropped, a line for later holds up nobody', async () => {
  const { state, queue, run } = clock();
  void queue.say('long');
  const hint = queue.say('left', { fresh: 1 });
  const later = queue.say('later', { late: 4 });
  const soon = queue.say('soon');
  run(9);
  assert.equal(await hint, false);
  assert.equal(await soon, true);
  assert.equal(await later, true);
  assert.deepEqual(
    state.said.map(([id]) => id),
    ['long', 'soon', 'later'],
  );
});

test('whoever waits for a line is told, also when it is cut', async () => {
  const { state, queue, run } = clock();
  const first = queue.say('a');
  const second = queue.say('b');
  queue.clear();
  assert.equal(await first, false);
  assert.equal(await second, false);
  assert.equal(state.cuts, 1);
  const again = queue.say('a');
  run(3);
  assert.equal(await again, true);
});

test('without a player the sequence runs with the same times', async () => {
  const sound = createSound(null, null);
  assert.deepEqual((await sound.load()).missing, []);
  sound.cue('bang', { at: [1, 2, 3] });
  sound.set('engine', 0.5);
  sound.set('alarm', 1);
  assert.ok(sound.phase >= 0);
  const said = sound.say('bang');
  near(sound.voice.left, LINES.bang.secs);
  for (let i = 0; i < 200; i++) sound.update(1 / 60, at());
  assert.equal(await said, true);
  near(sound.now, 200 / 60);
  sound.set('alarm', 0);
  assert.equal(sound.phase, -1);
  const cut = sound.say('wake');
  sound.quiet(1);
  assert.equal(await cut, false);
  sound.dispose();
  assert.equal(await sound.say('wake'), false);
});

test('places aboard turn with the ship', () => {
  const nose = aboard(0, 0, 10);
  near(Math.atan2(nose[0] - SHIP.x, nose[2] - SHIP.z), SHIP.heading);
  const fromSeat = placed(DOOR_AT, { x: SHIP.x, y: 1.2, z: SHIP.z, heading: SHIP.heading }, EVERYWHERE);
  assert.ok(fromSeat.pan < -0.3, 'the door is on the left');
});

test('releaseFlight drops voice lines and flight buffers while keeping ground wreck audio', async () => {
  const dummy = {} as AudioBuffer;
  const sounds = new Map<SoundName, AudioBuffer>([
    ['voice/wake', dummy],
    ['voice/pod', dummy],
    ['bang', dummy],
    ['impact', dummy],
    ['music', dummy],
    ['pen', dummy],
    ['panel', dummy],
    ['creak', dummy],
    ['tick', dummy],
    ['drop', dummy],
  ]);
  const loops = new Map([
    ['fire' as const, { buffer: dummy, secs: 1 }],
    ['hum' as const, { buffer: dummy, secs: 1 }],
    ['engine' as const, { buffer: dummy, secs: 1 }],
    ['wind' as const, { buffer: dummy, secs: 1 }],
    ['shake' as const, { buffer: dummy, secs: 1 }],
    ['alarm' as const, { buffer: dummy, secs: 1 }],
  ]);
  const library: Library = { sounds, loops, ready: Promise.resolve({ missing: [] }) };
  releaseFlight(library);
  await library.ready;
  assert.deepEqual([...sounds.keys()].sort(), ['creak', 'drop', 'panel', 'pen', 'tick']);
  assert.deepEqual([...loops.keys()].sort(), ['fire', 'hum']);
  const sound = createSound(null, null);
  sound.trim();
  sound.dispose();
  sound.trim();
});

test('trimmed prepare fetches only post-opening wreck cues and loops', async () => {
  const seen: string[] = [];
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  globalThis.fetch = ((input: string | URL | Request): Promise<Response> => {
    seen.push(String(input));
    return Promise.resolve(new Response(null, { status: 404 }));
  }) as typeof fetch;
  console.warn = () => {};
  try {
    const folder = './test-trimmed-opening/';
    const library = prepare(folder, true);
    await library.ready;
    assert.deepEqual(seen.sort(), [
      './test-trimmed-opening/creak.mp3',
      './test-trimmed-opening/drop.mp3',
      './test-trimmed-opening/fire.mp3',
      './test-trimmed-opening/hum.mp3',
      './test-trimmed-opening/panel.mp3',
      './test-trimmed-opening/pen.mp3',
      './test-trimmed-opening/tick.mp3',
    ]);
    trimPrepared(folder);
    forget(folder);
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
  }
});
