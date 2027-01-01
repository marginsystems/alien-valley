export interface SayOptions {
  late?: number;
  fresh?: number;
}

export interface Voice<Id> {
  readonly id: Id | null;
  readonly from: number;
  readonly until: number;
  readonly busy: boolean;
  readonly left: number;
}

export interface QueueParts<Id> {
  now: () => number;
  start: (id: Id) => number;
  stop: () => void;
  gap?: number;
}

export interface Queue<Id> {
  voice: Voice<Id>;
  step: () => void;
  say: (id: Id, options?: SayOptions) => Promise<boolean>;
  clear: () => void;
}

interface Entry<Id> {
  id: Id;
  notBefore: number;
  notAfter: number;
  promise: Promise<boolean>;
  finish: (whole: boolean) => void;
}

function entry<Id>(id: Id, notBefore: number, notAfter: number): Entry<Id> {
  let finish: (whole: boolean) => void = () => {};
  const promise = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  return { id, notBefore, notAfter, promise, finish };
}

export function createQueue<Id>({ now, start, stop, gap = 0.35 }: QueueParts<Id>): Queue<Id> {
  const waiting: Entry<Id>[] = [];
  let current: Entry<Id> | null = null;
  let from = 0;
  let until = 0;
  let freeAt = -Infinity;

  const voice: Voice<Id> = {
    get id() {
      return current?.id ?? null;
    },
    get from() {
      return from;
    },
    get until() {
      return until;
    },
    get busy() {
      return current !== null || waiting.length > 0;
    },
    get left() {
      return current ? Math.max(0, until - now()) : 0;
    },
  };

  function finishCurrent(time: number): void {
    if (!current || time < until) return;
    const done = current;
    current = null;
    freeAt = until + gap;
    done.finish(true);
  }

  function step(): void {
    const time = now();
    finishCurrent(time);
    while (!current && time >= freeAt) {
      const index = waiting.findIndex((one) => time >= one.notBefore);
      if (index < 0) return;
      const [next] = waiting.splice(index, 1);
      if (time > next.notAfter) {
        next.finish(false);
        continue;
      }
      current = next;
      from = time;
      until = time + start(next.id);
    }
  }

  function say(id: Id, { late = 0, fresh = Infinity }: SayOptions = {}): Promise<boolean> {
    const known = current?.id === id ? current : waiting.find((one) => one.id === id);
    if (known) return known.promise;
    const notBefore = now() + late;
    const next = entry(id, notBefore, notBefore + fresh);
    waiting.push(next);
    step();
    return next.promise;
  }

  function clear(): void {
    const all = current ? [current, ...waiting] : [...waiting];
    if (current) stop();
    current = null;
    waiting.length = 0;
    until = now();
    freeAt = -Infinity;
    for (const one of all) one.finish(false);
  }

  return { voice, step, say, clear };
}
