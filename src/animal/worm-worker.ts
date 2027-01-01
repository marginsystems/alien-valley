import { makeWorm } from './worm-form.ts';
import { spray } from './sand-spray.ts';
import type { WorkerScope } from './types.ts';

self.onmessage = ({ data: seed }: MessageEvent<number>) => {
  const grown = makeWorm(seed),
    drops = spray(seed);
  const buffers = Object.values(grown.body).map((a) => a.buffer);
  (self as WorkerScope).postMessage({ ...grown, drops }, [
    ...buffers,
    grown.laid.data.buffer,
    ...Object.values(drops).map((a) => a.buffer),
  ]);
};
