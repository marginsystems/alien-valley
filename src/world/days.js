// The day moves on: other hours of the same valley. Each has its own sky photo, its own sun and its own baked shade; the open
// sky each place sees stays. An hour is fetched and unpacked long before it is needed, beside the page, and it is
// put in place in small pieces, one per frame, while the dust of a storm hides everything it changes.
import * as THREE from 'three';
import { bytes, json, surface } from './load.js';
import { thrift } from '../animal/thrift.js';

export const HOURS = 3;
const FILM = [1.20, .97, .68, .7];                   // how the late morning holds the glare around its sun, see glsl.js
const PIECE = 2 ** 21;                               // bytes handed to the graphics card in one frame

// Unpacks a picture: all four channels, or the first alone, or the first of two pictures side by side; `side` makes it another size.
// It stands alone, because a worker gets it as text.
async function unpack(file, one, other, side) {
  const read = async f => {
    const image = await createImageBitmap(f, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), width = side || image.width, height = side || image.height;
    const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    pen.drawImage(image, 0, 0, width, height); image.close();
    return new Uint8Array(pen.getImageData(0, 0, width, height).data.buffer);
  };
  const all = await read(file);
  if (!one) return all;
  const more = other ? await read(other) : null, n = all.length / 4, out = new Uint8Array(more ? n * 2 : n);
  if (more) for (let i = 0; i < n; i++) { out[i * 2] = all[i * 4]; out[i * 2 + 1] = more[i * 4]; }
  else for (let i = 0; i < n; i++) out[i] = all[i * 4];
  return out;
}
// Beside the page where it allows a worker, in it where not.
export function unpacker() {
  const asked = new Map();
  let worker, id = 0;
  const here = a => unpack(a.file, a.one, a.other, a.side).then(a.yes, a.no);
  const give = () => { const all = [...asked.values()]; asked.clear(); worker?.terminate(); worker = null; all.forEach(here); };
  function hire() {
    const url = URL.createObjectURL(new Blob([`const unpack = ${unpack}; onmessage = ({ data: { file, one, other, side, id } }) => unpack(file, one, other, side).then(data => postMessage({ id, data }, [data.buffer]), () => postMessage({ id }));`], { type: 'text/javascript' }));
    try { worker = new Worker(url); } catch { worker = null; return; }
    worker.onmessage = ({ data: { id, data } }) => { const a = asked.get(id); asked.delete(id); if (a) data ? a.yes(data) : here(a); };
    worker.onerror = e => { e.preventDefault?.(); give(); };
  }
  return {
    ask: (file, one = false, other = null, side = 0) => new Promise((yes, no) => {
      const a = { file, one, other, side, yes, no };
      if (worker === undefined) hire();
      if (!worker) return here(a);
      asked.set(++id, a); worker.postMessage({ file, one, other, side, id });
    }),
    rest() { if (!asked.size) { worker?.terminate(); worker = undefined; } },   // until the next picture
    close() { worker?.terminate(); worker = null; },
  };
}

export const towards = ({ azimuth, elevation }) => new THREE.Vector3(Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth));

// All light of an hour, from what was measured in its photo. soil: what the sun leaves of a mean patch of ground.
export function lightOf(info, soil, density) {
  const sun = info.sun.irradiance, sky = info.skyIrradiance, strength = Math.max(...sun), up = Math.sin(info.sun.elevation);
  return {
    sun: new THREE.Color(...sun), sky: new THREE.Color(...sky.map(v => v / Math.PI)), haze: new THREE.Color(...info.horizon), density: info.haze ?? density, film: new THREE.Vector4(...(info.film ?? FILM)), grains: info.grains ?? 0,
    ground: new THREE.Color(...soil.map((a, i) => a / Math.PI * (sun[i] * up * .92 + sky[i]))), lamp: new THREE.Color(...sun.map(v => v / strength)), strength,
  };
}

// Where the pieces of a picture go: rows of one layer, no more than `most` bytes each.
export function pieces(width, height, layers = 1, most = PIECE) {
  const rows = Math.max(1, Math.floor(most / (width * 4))), out = [];
  for (let layer = 0; layer < layers; layer++) for (let y = 0; y < height; y += rows) out.push({ layer, y, rows: Math.min(rows, height - y) });
  out[out.length - 1].last = true;
  return out;
}

// first: the hour the valley was opened with. turn(hour): puts its numbers in place, everything that is not a large picture.
export function createDays({ renderer, assets, soil, density, first, land, rocks, skyDetail, environment, turn }) {
  const hands = unpacker(), ready = [first], coming = [Promise.resolve(first)], work = [], at = new THREE.Vector3();
  let today = 0;

  async function open(step) {
    const name = `${assets}day${step}`, file = async n => new Blob([await bytes(name + n)], { type: 'image/webp' });
    const [info, base, detail, near, far, stones] = await Promise.all([
      json(`${name}.json`), bytes(`${name}_sky.bin`), file('_sky.webp').then(f => hands.ask(f)), file('_near.webp').then(f => hands.ask(f, true)),
      file('_far.webp').then(f => hands.ask(f, true)), bytes(`${name}_stones.bin`)]);
    const hour = { info, direction: towards(info.sun), ...lightOf(info, soil, density), detail, near, far, stones: new Uint8Array(stones), smooth: smoothSky(info, base) };
    hour.target = environment(hour.smooth, hour.direction, hour.ground);
    ready[step] = hour; if (thrift.on) hands.rest();
    return hour;
  }

  // Rows of `texture` anew, from its own numbers.
  function send(texture, { layer, y, rows, last }) {
    const { width, height, data } = texture.image, from = (layer * height + y) * width * 4;
    const part = new THREE.DataTexture(data.subarray(from, from + rows * width * 4), width, rows);
    texture.generateMipmaps = !!last;
    renderer.copyTextureToTexture(part, texture, null, at.set(0, y, layer));
  }
  function shade(texture, sun, piece) {
    const { width, height, data } = texture.image;
    for (let i = (piece.layer * height + piece.y) * width, end = i + piece.rows * width; i < end; i++) data[i * 4 + 2] = sun[i];
    send(texture, piece);
  }

  const days = {
    get today() { return today; },
    prepare(step) {
      if (!(step >= 0 && step < HOURS)) return Promise.reject(new Error(`There is no hour ${step}`));
      return (coming[step] ??= open(step).catch(error => { coming[step] = null; throw error; }));
    },
    // True once the hour is there. at once: all in this frame, otherwise a piece per frame.
    set(step, atOnce) {
      if (step === today) { if (atOnce) while (work.length) work.shift()(); return true; }
      const hour = ready[step];
      if (!hour) { days.prepare(step).catch(() => {}); return false; }
      const was = today; today = step; work.length = 0;
      turn(hour, step, atOnce); rocks.shade(hour.stones);
      skyDetail.image.data = hour.detail;
      const near = land.uLandNear.value, far = land.uLandFar.value;
      for (const p of pieces(near.image.width, near.image.height)) work.push(() => shade(near, hour.near, p));
      for (const p of pieces(far.image.width, far.image.height, far.image.depth)) work.push(() => shade(far, hour.far, p));
      for (const p of pieces(skyDetail.image.width, skyDetail.image.height)) work.push(() => send(skyDetail, p));
      if (atOnce) while (work.length) work.shift()();
      // The day does not go back by itself: an hour that has passed is let go, it can be fetched again.
      if (was && was !== step) { const old = ready[was]; ready[was] = coming[was] = null; old.target.dispose(); old.smooth.dispose(); }
      return true;
    },
    update() { work.shift()?.(); },
    dispose() { hands.close(); for (const h of ready) if (h && h !== first) { h.target.dispose(); h.smooth.dispose(); } },
  };
  return days;
}

export function smoothSky(info, base) {
  const [w, h] = info.base, rgb = new Uint16Array(base), rgba = new Uint16Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 0x3c00; }
  const t = surface(new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.HalfFloatType), { mips: false });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
