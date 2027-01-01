import test from 'node:test';
import assert from 'node:assert/strict';
import { startWildlife, valleyClock, type Wilds } from '../../src/animal/wildlife.ts';
import { growShared } from '../../src/animal/shared.ts';
import type { WildGroup } from '../../src/animal/types.ts';

interface StubWorker {
  postMessage(seed: number): void;
  terminate(): void;
  onmessage?(event: { data: number }): void;
  onerror?(event: { message: string }): void;
}
interface StubGroup {
  animals: { number: number }[];
  calls: number[];
  stopped: number;
  at(seconds: number): void;
  dispose(): void;
}

test('an offline valley advances by simulation time, a visitor acquires the current relay clock', () => {
  const here = valleyClock(),
    join = valleyClock(),
    room = { live: false, clock: 92, turn: 1 };
  assert.equal(here(0.125), 0.125);
  assert.equal(here(0.125, room), 0.25);
  room.live = true;
  assert.equal(here(1 / 60, room), 92);
  const dt = 1 / 60;
  for (let f = 1; f <= 600; f++) {
    if (f % 6 === 0) room.clock = 92 + f / 60;
    const t = here(dt, room);
    if (f >= 144) assert.ok(Math.abs(t - join(dt, room)) < 1e-9);
  }
  room.turn++;
  room.clock = 1813472100.5;
  assert.equal(here(dt, room), room.clock);
  room.live = false;
  assert.equal(here(0.25, room), room.clock + 0.25);
  room.live = true;
  room.clock = 104;
  assert.equal(here(dt, room), 104);
});

test('repeated and old snapshots cannot reverse flight, a backgrounded tab catches up', () => {
  const advance = valleyClock(),
    room = { live: true, turn: 4, clock: 43 };
  let last = advance(0.016, room);
  for (const at of [43, 43, 43.1, 43, 43.2, NaN, 42.2, 43.33, 43.43, 43.53]) {
    room.clock = at;
    const t = advance(0.05, room);
    assert.ok(t > last);
    last = t;
  }
  for (let i = 0; i < 36; i++) last = advance(0.05, room);
  room.clock += 0.1;
  assert.ok(advance(0.05, room) > last);
  room.clock = 97;
  assert.equal(advance(0.02, room), 97);
});

test('a late worker joins the current frame, independent of worker order or starting time', async () => {
  const make = (number: number): StubGroup => ({
    animals: [{ number }],
    calls: [],
    stopped: 0,
    at(seconds) {
      this.calls.push(seconds);
    },
    dispose() {
      this.stopped++;
    },
  });
  const first = make(1),
    second = make(2);
  let complete!: (group: WildGroup) => void;
  const a = startWildlife({ valley: { number: 8 } } as Wilds, [
    ({ seed }) =>
      new Promise((resolve) => {
        assert.equal(seed, 8);
        complete = resolve;
      }),
    () => second as unknown as WildGroup,
  ]);
  await Promise.resolve();
  assert.deepEqual(a.animals, second.animals);
  a.update(0.01, { live: true, clock: 32 });
  complete(first as unknown as WildGroup);
  await a.ready;
  assert.deepEqual(a.animals, [...first.animals, ...second.animals]);
  assert.deepEqual(first.calls, [32]);
  a.update(0.125);
  assert.deepEqual(second.calls, [0, 32, 32.125]);
  a.dispose();
  a.dispose();
  a.update(1);
  assert.deepEqual(a.animals, []);
  assert.equal(first.stopped, 1);
  assert.equal(second.stopped, 1);
  assert.deepEqual(first.calls, [32, 32.125]);
});

test('leaving cancels pending work and disposes any group that missed the signal', async () => {
  let stopped = 0,
    disposed = 0,
    added = false;
  const worker: StubWorker = {
    postMessage(seed) {
      assert.equal(seed, 232);
    },
    terminate() {
      stopped++;
    },
  };
  const group = {
    animals: [{}],
    at() {
      added = true;
    },
    dispose() {
      disposed++;
    },
  };
  const a = startWildlife({ valley: { number: 232 } } as Wilds, [
    ({ signal, seed }) => growShared<WildGroup>(worker as unknown as Worker, seed, signal),
    () => Promise.resolve(group as unknown as WildGroup),
  ]);
  a.dispose();
  await a.ready;
  assert.equal(stopped, 1);
  assert.equal(disposed, 1);
  assert.equal(added, false);
  assert.equal(a.animals.length, 0);
});

test('a finished or failed worker always releases its thread', async () => {
  let stopped = 0;
  const worker: StubWorker = {
    postMessage() {
      this.onmessage!({ data: 15 });
    },
    terminate() {
      stopped++;
    },
  };
  assert.equal(await growShared<number>(worker as unknown as Worker, 1), 15);
  worker.postMessage = () => worker.onerror!({ message: 'blocked' });
  await assert.rejects(growShared(worker as unknown as Worker, 1), /blocked/);
  assert.equal(stopped, 2);
});
