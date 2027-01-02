import * as T from 'three';
import { once } from './thrift.ts';
import type { Hull, Wear } from './types.ts';

export interface Shared {
  geometry: T.BufferGeometry;
  wear: Wear;
  shadowFor(mesh: T.SkinnedMesh, skin: { depth: T.Material }): T.SkinnedMesh;
  dispose(): void;
}

export async function growShared<G>(worker: Worker, seed: number, signal?: AbortSignal): Promise<G> {
  let cancel: (() => void) | undefined;
  try {
    return await new Promise<G>((resolve, reject) => {
      cancel = () => reject(signal!.reason as unknown);
      if (signal?.aborted) {
        cancel();
        return;
      }
      signal?.addEventListener('abort', cancel, { once: true });
      worker.onmessage = (e: MessageEvent<G>) => resolve(e.data);
      worker.onerror = (e) => reject(new Error(e.message));
      worker.onmessageerror = () => reject(new Error('Could not read the animal body'));
      worker.postMessage(seed);
    });
  } finally {
    signal?.removeEventListener('abort', cancel!);
    worker.terminate();
  }
}

export function sharedBody(body: Hull): Shared {
  const geometry = new T.BufferGeometry();
  for (const [key, size] of Object.entries({
    position: 3,
    normal: 3,
    grain: 3,
    tone: 4,
    part: 4,
    bone: 4,
    weight: 4,
  })) {
    const name = key === 'bone' ? 'skinIndex' : key === 'weight' ? 'skinWeight' : key;
    geometry.setAttribute(name, once(new T.BufferAttribute(body[key as keyof Hull], size)));
  }
  geometry.setIndex(once(new T.BufferAttribute(body.index, 1)));
  const shadow = new T.BufferGeometry(),
    hidden = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const [name, a] of Object.entries(geometry.attributes)) shadow.setAttribute(name, a);
  shadow.setIndex(geometry.index);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  shadow.boundingSphere = geometry.boundingSphere;
  const { min, max } = geometry.boundingBox!;
  const wear: Wear = { looks: [geometry], shades: [shadow], span: [min.z, max.z] };
  function shadowFor(mesh: T.SkinnedMesh, skin: { depth: T.Material }) {
    const shade = new T.SkinnedMesh(shadow, hidden);
    shade.bind(mesh.skeleton, mesh.bindMatrix);
    shade.boundingSphere = mesh.boundingSphere;
    shade.castShadow = true;
    shade.customDepthMaterial = skin.depth;
    shade.onBeforeShadow = () => shadow.setDrawRange(0, Infinity);
    mesh.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? 0 : Infinity);
    shade.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? Infinity : 0);
    mesh.add(shade);
    return shade;
  }
  function dispose() {
    geometry.dispose();
    shadow.dispose();
    hidden.dispose();
  }
  return { geometry, wear, shadowFor, dispose };
}
