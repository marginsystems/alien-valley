import { raise } from './raise.ts';
import type { Seedling, WorkerScope } from './types.ts';
self.onmessage = ({ data }: MessageEvent<Seedling & { id: number }>) => {
  const { plan, body, laid } = raise(data),
    own = (['position', 'normal', 'tone', 'part', 'grain', 'bone', 'weight', 'index'] as const)
      .map((k) => body[k].buffer)
      .concat(body.light!.map((a) => a.buffer));
  if (laid) {
    for (const b of laid.buffers!) if (!own.includes(b)) own.push(b);
    delete laid.buffers;
  }
  (self as WorkerScope).postMessage({ id: data.id, plan, body, laid }, own);
};
