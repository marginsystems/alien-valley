import { makeFlier } from './flight-form.ts';
import { layOut } from '../skin/fit.ts';
import type { WorkerScope } from './types.ts';

self.onmessage = ({ data: seed }: MessageEvent<number>) => {
  const grown = makeFlier(seed);
  const laid = layOut(grown.plan, grown.body);
  const buffers = new Set(laid.buffers);
  for (const a of Object.values(grown.body)) if (ArrayBuffer.isView(a)) buffers.add(a.buffer);
  delete laid.buffers;
  (self as WorkerScope).postMessage({ ...grown, laid }, [...buffers]);
};
