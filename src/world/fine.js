// Sun and open sky of the land outside the middle, every 12.5 cm: the shade of its stones and ribs of rock. It loads after the first picture,
// one hour at a time, is unpacked beside the page and handed over a square per frame; until it is there the land has the light of its half
// metre grid, and then the finer one comes in within a second. Another hour goes the same way, out first and then in.
import * as THREE from 'three';
import { bytes, surface } from './load.js';
import { unpacker } from './days.js';

const ACROSS = 4;                                    // squares along a side of the 512 m

export function createFine({ renderer, assets, quality, anisotropy }) {
  const size = quality > 0 && renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048, side = size / ACROSS;
  const texture = surface(new THREE.DataTexture(null, size, size, THREE.RGFormat), { anisotropy: Math.min(8, anisotropy) });
  texture.source.dataReady = false;                  // room on the graphics card, filled square by square
  const share = { value: 0 }, hands = unpacker(), files = new Map(), queue = [], at = new THREE.Vector3();
  let want = -1, shown = -1, busy = false, ended = false;

  function file(name) {
    if (!files.has(name)) {
      const p = bytes(`${assets}land_${name}.bin`).then(all => {
        const sizes = new Uint32Array(all, 0, ACROSS * ACROSS), out = [];
        let from = sizes.byteLength;
        for (const n of sizes) { out.push(new Blob([new Uint8Array(all, from, n)], { type: 'image/webp' })); from += n; }
        return out;
      });
      p.catch(() => files.delete(name));             // asked for again later
      files.set(name, p);
    }
    return files.get(name);
  }
  async function open(step) {
    busy = true;
    try {
      const [sun, sky] = await Promise.all([file(`sun${step}`), file('open')]);
      for (let i = 0; i < sun.length && !ended; i++) queue.push({ i, data: await hands.ask(sun[i], true, sky[i], side), last: i === sun.length - 1, step });
      files.delete(`sun${step}`);
    } catch (e) { console.warn('The fine light of the land did not load', e); busy = false; wait = 5; }
    hands.rest();
  }
  let wait = 0;
  return {
    texture, share,
    get settled() { return shown === want && share.value === 1; },
    prepare: step => file(`sun${step}`).then(() => {}, () => {}),
    show(step, atOnce) { if (step === want) return; want = step; wait = 0; if (atOnce) share.value = 0; },
    update(dt) {
      if (queue.length) {
        const { i, data, last, step } = queue.shift(), part = new THREE.DataTexture(data, side, side, THREE.RGFormat);
        texture.generateMipmaps = last;
        renderer.copyTextureToTexture(part, texture, null, at.set(i % ACROSS * side, Math.floor(i / ACROSS) * side, 0));
        part.dispose();
        if (last) { shown = step; busy = false; }
      }
      wait -= dt;
      if (shown === want && !busy) share.value = Math.min(1, share.value + dt / 1.2);
      else if (share.value > 0) share.value = Math.max(0, share.value - dt / .4);
      else if (!busy && want >= 0 && wait <= 0) open(want);
    },
    dispose() { ended = true; queue.length = 0; hands.close(); texture.dispose(); },
  };
}
