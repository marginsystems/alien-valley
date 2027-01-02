import * as THREE from 'three';
import { gone, thrift } from '../animal/thrift.ts';
import { FILES } from './files.ts';

const coming = new Map<string, Promise<ArrayBuffer>>();

type Tell = (n: number) => void;

export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

export interface SurfaceOptions {
  srgb?: boolean;
  repeat?: boolean;
  mips?: boolean;
  anisotropy?: number;
}

export function begin(at: string, tell: Tell): void {
  line = thrift.on ? Promise.resolve() : null;
  const all = Object.values(FILES).reduce((a, b) => a + b);
  let got = 0;
  for (const name of Object.keys(FILES)) {
    const p = fetched(at + name, (n) => tell(Math.min(1, (got += n) / all)));
    p.catch(() => {});
    coming.set(at + name, p);
  }
}

export function bytes(url: string): Promise<ArrayBuffer> {
  const p = coming.get(url);
  coming.delete(url);
  return p ?? fetched(url);
}

async function fetched(url: string, tell?: Tell): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!tell || !r.body) return r.arrayBuffer();
  const reader = r.body.getReader(),
    parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    tell(value.length);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    whole.set(p, at);
    at += p.length;
  }
  return whole.buffer;
}

export const json = async <T>(url: string): Promise<T> => JSON.parse(new TextDecoder().decode(await bytes(url))) as T;

export function pixels(url: string, most = 0): Promise<Pixels> {
  return bytes(url).then((data) => decode(data, url, most));
}
export function decode(data: ArrayBuffer, url: string, most = 0): Promise<Pixels> {
  if (!line) return opened(data, url, most);
  const mine = line.then(() => opened(data, url, most));
  line = mine.catch(() => {});
  return mine;
}
let line: Promise<Pixels | void> | null = null;
async function opened(raw: ArrayBuffer, url: string, most: number): Promise<Pixels> {
  const blob = new Blob([raw], { type: url.endsWith('.avif') ? 'image/avif' : 'image/webp' });
  let image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  if (most && image.width > most) {
    const whole = image,
      resizeWidth = most,
      resizeHeight = (image.height * most) / image.width;
    image = await createImageBitmap(whole, {
      resizeWidth,
      resizeHeight,
      resizeQuality: 'medium',
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    whole.close();
  }
  const canvas = new OffscreenCanvas(image.width, image.height);
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.drawImage(image, 0, 0);
  const { width, height } = image;
  image.close();
  const { data } = pen.getImageData(0, 0, width, height);
  canvas.width = canvas.height = 1;
  return { width, height, data };
}

export function surface<T extends THREE.Texture>(
  texture: T,
  { srgb = false, repeat = false, mips = true, anisotropy = 1 }: SurfaceOptions = {},
): T {
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  texture.generateMipmaps = mips;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

export const layers = (p: Pixels, options?: SurfaceOptions): THREE.DataArrayTexture =>
  gone(
    surface(
      new THREE.DataArrayTexture(
        new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength),
        p.width,
        p.width,
        p.height / p.width,
      ),
      options,
    ),
  );

export function noiseMap(): THREE.DataTexture {
  const S = 256,
    data = new Uint8Array(S * S);
  let seed = 41;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) | 0;
    data[i] = (seed >>> 16) & 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RedFormat);
  return surface(t, { repeat: true, mips: false });
}
