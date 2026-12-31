// Fetching and unpacking what tools/world has baked.
import * as THREE from 'three';
import { gone, thrift } from '../animal/thrift.js';
import { FILES } from './files.js';

const coming = new Map();

// Starts all downloads at once and calls `tell` with the share of bytes that have come in, 0..1.
export function begin(at, tell) {
  line = thrift.on ? Promise.resolve() : null;
  const all = Object.values(FILES).reduce((a, b) => a + b);
  let got = 0;
  for (const name of Object.keys(FILES)) {
    const p = fetched(at + name, n => tell(Math.min(1, (got += n) / all)));
    p.catch(() => {});                               // whoever asks for the file gets the error
    coming.set(at + name, p);
  }
}

export function bytes(url) {
  const p = coming.get(url);
  coming.delete(url);
  return p ?? fetched(url);
}

async function fetched(url, tell) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!tell || !r.body) return r.arrayBuffer();
  const reader = r.body.getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); size += value.length; tell(value.length);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { whole.set(p, at); at += p.length; }
  return whole.buffer;
}

export const json = async url => JSON.parse(new TextDecoder().decode(await bytes(url)));

// A picture as raw RGBA, exactly as stored: no colour management, no alpha games.
// A phone gets the scans at half their size: layers one above the other, so only the width decides.
export function pixels(url, most = 0) {
  if (!line) return opened(url, most);
  const mine = line.then(() => opened(url, most));
  line = mine.catch(() => {});
  return mine;
}
let line = null;                                     // set on a phone: one picture is unpacked after the other
async function opened(url, most) {
  const blob = new Blob([await bytes(url)], { type: url.endsWith('.avif') ? 'image/avif' : 'image/webp' });
  let image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  if (most && image.width > most) {
    const whole = image, resizeWidth = most, resizeHeight = image.height * most / image.width;
    image = await createImageBitmap(whole, { resizeWidth, resizeHeight, resizeQuality: 'medium', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    whole.close();
  }
  const canvas = new OffscreenCanvas(image.width, image.height);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  const { width, height } = image;
  image.close();
  const { data } = pen.getImageData(0, 0, width, height);
  canvas.width = canvas.height = 1;                  // gives the canvas back now and not some time later
  return { width, height, data };
}

export function surface(texture, { srgb = false, repeat = false, mips = true, anisotropy = 1 } = {}) {
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  texture.generateMipmaps = mips;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

// Square layers stacked in one picture become the layers of a texture array.
export const layers = (p, options) =>
  gone(surface(new THREE.DataArrayTexture(new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength), p.width, p.width, p.height / p.width), options));

// Random values to read smooth noise from.
export function noiseMap() {
  const S = 256, data = new Uint8Array(S * S);
  let seed = 41;
  for (let i = 0; i < data.length; i++) { seed = (seed * 1664525 + 1013904223) | 0; data[i] = seed >>> 16 & 255; }
  const t = new THREE.DataTexture(data, S, S, THREE.RedFormat);
  return surface(t, { repeat: true, mips: false });
}
