import * as THREE from 'three';
import { bytes, surface } from './load.ts';
import { unpacker } from './days.ts';
import type { Quality } from './types.ts';

const ACROSS = 4;

interface FineOptions {
  renderer: THREE.WebGLRenderer;
  assets: string;
  quality: Quality;
  anisotropy: number;
}

export interface FineLand {
  texture: THREE.DataTexture;
  share: THREE.IUniform<number>;
  readonly settled: boolean;
  prepare(step: number): Promise<void>;
  show(step: number, atOnce?: boolean): void;
  update(dt: number): void;
  dispose(): void;
}

interface FinePiece {
  i: number;
  data: Uint8Array;
  last: boolean;
  step: number;
}

export function createFine({ renderer, assets, quality, anisotropy }: FineOptions): FineLand {
  const size = quality > 0 && renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048,
    side = size / ACROSS;
  const texture = surface(new THREE.DataTexture(null, size, size, THREE.RGFormat), {
    anisotropy: Math.min(8, anisotropy),
  });
  texture.source.dataReady = false;
  const share = { value: 0 },
    hands = unpacker(),
    files = new Map<string, Promise<Blob[]>>(),
    queue: FinePiece[] = [],
    at = new THREE.Vector3();
  let want = -1,
    shown = -1,
    busy = false,
    ended = false;

  function file(name: string) {
    if (!files.has(name)) {
      const p = bytes(`${assets}land_${name}.bin`).then((all) => {
        const sizes = new Uint32Array(all, 0, ACROSS * ACROSS),
          out: Blob[] = [];
        let from = sizes.byteLength;
        for (const n of sizes) {
          out.push(new Blob([new Uint8Array(all, from, n)], { type: 'image/webp' }));
          from += n;
        }
        return out;
      });
      p.catch(() => files.delete(name));
      files.set(name, p);
    }
    return files.get(name)!;
  }
  async function open(step: number) {
    busy = true;
    try {
      const [sun, sky] = await Promise.all([file(`sun${step}`), file('open')]);
      for (let i = 0; i < sun.length && !ended; i++)
        queue.push({ i, data: await hands.ask(sun[i], true, sky[i], side), last: i === sun.length - 1, step });
      files.delete(`sun${step}`);
    } catch (e) {
      console.warn('The fine light of the land did not load', e);
      busy = false;
      wait = 5;
    }
    hands.rest();
  }
  let wait = 0;
  return {
    texture,
    share,
    get settled() {
      return shown === want && share.value === 1;
    },
    prepare: (step) =>
      file(`sun${step}`).then(
        () => {},
        () => {},
      ),
    show(step, atOnce) {
      if (step === want) return;
      want = step;
      wait = 0;
      if (atOnce) share.value = 0;
    },
    update(dt) {
      if (queue.length) {
        const { i, data, last, step } = queue.shift()!,
          part = new THREE.DataTexture(data, side, side, THREE.RGFormat);
        texture.generateMipmaps = last;
        renderer.copyTextureToTexture(
          part,
          texture,
          null,
          at.set((i % ACROSS) * side, Math.floor(i / ACROSS) * side, 0),
        );
        part.dispose();
        if (last) {
          shown = step;
          busy = false;
        }
      }
      wait -= dt;
      if (shown === want && !busy) share.value = Math.min(1, share.value + dt / 1.2);
      else if (share.value > 0) share.value = Math.max(0, share.value - dt / 0.4);
      else if (!busy && want >= 0 && wait <= 0) void open(want);
    },
    dispose() {
      ended = true;
      queue.length = 0;
      hands.close();
      texture.dispose();
    },
  };
}
